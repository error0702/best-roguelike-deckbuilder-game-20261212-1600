// engine.js — the pure rules of Emberdeep: run state, combat turns, rewards,
// relics and the autopilot that plays real turns. No DOM here, so the same
// code runs in the browser and in a Node playtest.

import { makeShuffler } from './rng.js';
import { CARD_DEFS, starterDeck, rewardChoices, upgradedEffect } from './cards.js';
import { ENEMY_DEFS, makeEnemy, chooseIntent, combatEncounter } from './enemies.js';
import { buildMap, nodeById, TOTAL_FLOORS } from './mapgen.js';

export const RELICS = {
  brassLantern: { id: 'brassLantern', name: 'Brass Lantern', text: 'Gain +1 Energy on the first turn of each combat.' },
  crackedIdol:  { id: 'crackedIdol',  name: 'Cracked Idol',  text: '+8 Max HP when picked up.' },
  luckyCoin:    { id: 'luckyCoin',    name: 'Lucky Coin',    text: 'Gain +15 Gold after each combat.' },
  whetstone:    { id: 'whetstone',    name: 'Whetstone',     text: 'Your Strikes deal +2 damage.' },
};

let uidCounter = 1;
function newCardInstance(id, upgraded = false) {
  return { uid: `c${uidCounter++}`, id, upgraded };
}

export function newRun(seed) {
  const rng = makeShuffler(seed);
  const map = buildMap(seed ^ 0x9e3779b9);
  const run = {
    seed, rng, map,
    hp: 62, maxHp: 62, gold: 0, score: 0,
    deck: starterDeck().map((id) => newCardInstance(id)),
    relics: [],
    floor: 1,
    currentNodeId: null,
    available: map.floors[0].map((n) => n.id),
    phase: 'map', // map | combat | reward | rest | treasure | victory | defeat
    combat: null,
    reward: null,
    restOptions: null,
    treasureOptions: null,
    log: [],
    kills: 0, turnsPlayed: 0,
  };
  return run;
}

export function hasRelic(run, id) { return run.relics.some((r) => r.id === id); }

function log(run, msg) {
  run.log.push(msg);
  if (run.log.length > 40) run.log.shift();
}

// ---------- entering rooms ----------

export function enterNode(run, nodeId) {
  if (!run.available.includes(nodeId)) return false;
  const node = nodeById(run.map, nodeId);
  if (!node) return false;
  node.cleared = true;
  run.currentNodeId = nodeId;
  run.floor = node.floor;
  run.available = node.next;
  if (node.kind === 'combat' || node.kind === 'elite' || node.kind === 'boss') {
    startCombat(run, node.kind);
  } else if (node.kind === 'rest') {
    run.phase = 'rest';
    run.restOptions = { heal: Math.round(run.maxHp * 0.3) };
  } else if (node.kind === 'treasure') {
    run.phase = 'treasure';
    const pool = Object.values(RELICS).filter((r) => !hasRelic(run, r.id));
    run.treasureOptions = run.rng.shuffle(pool).slice(0, 2);
    run.gold += 30;
  }
  return true;
}

// ---------- combat ----------

function startCombat(run, kind) {
  let defIds;
  if (kind === 'boss') defIds = ['emberTyrant'];
  else if (kind === 'elite') defIds = run.rng.rand() < 0.5 ? ['rustGolem'] : ['rustGolem', 'glimmerMite'];
  else defIds = combatEncounter(run.rng, run.floor);
  const enemies = defIds.map((id) => makeEnemy(id, run.rng, run.floor));
  enemies.forEach((e) => chooseIntent(e, run.rng));
  const drawPile = run.rng.shuffle(run.deck.map((c) => ({ ...c })));
  run.combat = {
    kind, enemies, drawPile, hand: [], discard: [],
    energy: 0, maxEnergy: 3, turn: 0, block: 0, thorns: 0,
    playerWeak: 0, floaters: [],
  };
  run.phase = 'combat';
  startPlayerTurn(run);
  log(run, `Floor ${run.floor}: ${enemies.map((e) => e.name).join(', ')} appear!`);
}

function startPlayerTurn(run) {
  const c = run.combat;
  c.turn += 1;
  c.block = 0;
  c.energy = c.maxEnergy + (c.turn === 1 && hasRelic(run, 'brassLantern') ? 1 : 0);
  drawCards(run, 5);
}

export function drawCards(run, n) {
  const c = run.combat;
  for (let i = 0; i < n; i++) {
    if (c.drawPile.length === 0) {
      if (c.discard.length === 0) break;
      c.drawPile = run.rng.shuffle(c.discard);
      c.discard = [];
    }
    c.hand.push(c.drawPile.pop());
  }
  if (c.hand.length > 10) {
    const extra = c.hand.splice(10);
    c.discard.push(...extra);
  }
}

function cardDamage(run, def, upgraded) {
  let v = upgradedEffect(def).value;
  if (def.id === 'strike' && hasRelic(run, 'whetstone')) v += 2;
  if (run.combat.playerWeak > 0) v = Math.floor(v * 0.75);
  return v;
}

function dealDamageToEnemy(run, enemy, amount) {
  let dmg = amount;
  if (enemy.block > 0) {
    const absorbed = Math.min(enemy.block, dmg);
    enemy.block -= absorbed;
    dmg -= absorbed;
  }
  enemy.hp -= dmg;
  return dmg;
}

export function playCard(run, uid, targetIndex = 0) {
  const c = run.combat;
  if (!c || run.phase !== 'combat') return { ok: false, why: 'not in combat' };
  const handIdx = c.hand.findIndex((card) => card.uid === uid);
  if (handIdx < 0) return { ok: false, why: 'card not in hand' };
  const card = c.hand[handIdx];
  const def = CARD_DEFS[card.id];
  if (def.cost > c.energy) return { ok: false, why: 'not enough energy' };
  const eff = card.upgraded ? upgradedEffect(def) : def.effect;
  const targets = c.enemies.filter((e) => e.hp > 0);
  if (targets.length === 0) return { ok: false, why: 'no enemies' };
  const target = targets[Math.min(targetIndex, targets.length - 1)];

  c.energy -= def.cost;
  c.hand.splice(handIdx, 1);
  c.discard.push(card);
  const events = [];

  switch (eff.kind) {
    case 'damage': {
      const dmg = dealDamageToEnemy(run, target, cardDamage(run, def, card.upgraded));
      events.push({ type: 'damage', target, amount: dmg });
      break;
    }
    case 'damageBurn': {
      const dmg = dealDamageToEnemy(run, target, cardDamage(run, def, card.upgraded));
      target.burn += eff.burn;
      events.push({ type: 'damage', target, amount: dmg });
      events.push({ type: 'burn', target, amount: eff.burn });
      break;
    }
    case 'damageAll': {
      for (const e of targets) {
        const dmg = dealDamageToEnemy(run, e, cardDamage(run, def, card.upgraded));
        events.push({ type: 'damage', target: e, amount: dmg });
      }
      break;
    }
    case 'damageHeal': {
      const dmg = dealDamageToEnemy(run, target, cardDamage(run, def, card.upgraded));
      healPlayer(run, eff.heal);
      events.push({ type: 'damage', target, amount: dmg });
      events.push({ type: 'heal', amount: eff.heal });
      break;
    }
    case 'block':
      c.block += eff.value;
      events.push({ type: 'block', amount: eff.value });
      break;
    case 'blockThorns':
      c.block += eff.value;
      c.thorns += eff.thorns;
      events.push({ type: 'block', amount: eff.value });
      break;
    case 'draw':
      drawCards(run, eff.value);
      events.push({ type: 'draw', amount: eff.value });
      break;
    case 'energyDraw':
      c.energy += eff.value;
      drawCards(run, eff.draw);
      events.push({ type: 'draw', amount: eff.draw });
      break;
    case 'healDraw':
      healPlayer(run, eff.value);
      drawCards(run, eff.draw);
      events.push({ type: 'heal', amount: eff.value });
      break;
    case 'weak':
      target.weak += eff.value;
      events.push({ type: 'weak', target, amount: eff.value });
      break;
    default:
      break;
  }
  c.enemies = c.enemies.filter((e) => e.hp > 0);
  run.kills += targets.length - c.enemies.length;
  checkCombatEnd(run);
  return { ok: true, events };
}

function healPlayer(run, amount) {
  run.hp = Math.min(run.maxHp, run.hp + amount);
}

function damagePlayer(run, amount) {
  let dmg = amount;
  const c = run.combat;
  if (c.block > 0) {
    const absorbed = Math.min(c.block, dmg);
    c.block -= absorbed;
    dmg -= absorbed;
  }
  run.hp -= dmg;
  return dmg;
}

export function endTurn(run) {
  const c = run.combat;
  if (!c || run.phase !== 'combat') return;
  run.turnsPlayed += 1;
  // Enemies act.
  for (const enemy of [...c.enemies]) {
    if (enemy.hp <= 0) continue;
    // Burn ticks at the start of the enemy's turn.
    if (enemy.burn > 0) {
      enemy.hp -= enemy.burn;
      c.floaters.push({ target: enemy, text: `-${enemy.burn} burn`, kind: 'burn' });
      enemy.burn -= 1;
      if (enemy.hp <= 0) continue;
    }
    const intent = enemy.intent;
    if (!intent) continue;
    if (intent.kind === 'attack') {
      let dmg = intent.value + enemy.strength;
      if (enemy.weak > 0) dmg = Math.floor(dmg * 0.75);
      const dealt = damagePlayer(run, Math.max(0, dmg));
      c.floaters.push({ target: 'player', text: `-${dealt}`, kind: 'hurt' });
      if (c.thorns > 0 && dealt > 0) {
        enemy.hp -= c.thorns;
        c.floaters.push({ target: enemy, text: `-${c.thorns} thorns`, kind: 'thorns' });
      }
    } else if (intent.kind === 'block') {
      enemy.block += intent.value;
    } else if (intent.kind === 'strength') {
      enemy.strength += intent.value;
    } else if (intent.kind === 'weak') {
      run.combat.playerWeak += intent.value;
    }
    if (enemy.weak > 0) enemy.weak -= 1;
  }
  c.enemies = c.enemies.filter((e) => e.hp > 0);
  if (run.combat.playerWeak > 0) run.combat.playerWeak -= 1;
  // Discard hand, then a fresh turn — unless the fight or the run is over.
  c.discard.push(...c.hand);
  c.hand = [];
  if (checkCombatEnd(run)) return;
  for (const e of c.enemies) chooseIntent(e, run.rng);
  startPlayerTurn(run);
}

function checkCombatEnd(run) {
  const c = run.combat;
  if (!c) return false;
  if (run.hp <= 0) {
    run.hp = 0;
    run.phase = 'defeat';
    run.combat = null;
    log(run, 'The lantern goes out. The deep keeps you.');
    return true;
  }
  if (c.enemies.length === 0) {
    const gold = c.kind === 'boss' ? 40 : c.kind === 'elite' ? 18 : 8 + run.rng.int(0, 6);
    run.gold += gold;
    if (hasRelic(run, 'luckyCoin')) run.gold += 15;
    run.score += 10 + (c.kind === 'elite' ? 10 : 0) + (c.kind === 'boss' ? 30 : 0);
    run.combat = null;
    if (c.kind === 'boss') {
      run.phase = 'victory';
      run.score += run.hp + run.gold;
      log(run, 'The Ember Tyrant falls. Dawn breaks over Emberdeep.');
    } else {
      run.phase = 'reward';
      run.reward = { gold, choices: rewardChoices(run.rng, run.deck.map((d) => d.id)) };
      log(run, `Victory! +${gold} gold. Choose a card.`);
    }
    return true;
  }
  return false;
}

// ---------- rewards, rest, treasure ----------

export function takeRewardCard(run, cardId) {
  if (run.phase !== 'reward') return false;
  if (cardId) run.deck.push(newCardInstance(cardId));
  run.reward = null;
  run.phase = 'map';
  return true;
}

export function restHeal(run) {
  if (run.phase !== 'rest') return false;
  healPlayer(run, run.restOptions.heal);
  run.restOptions = null;
  run.phase = 'map';
  return true;
}

export function restUpgrade(run, uid) {
  if (run.phase !== 'rest') return false;
  const card = run.deck.find((d) => d.uid === uid && !d.upgraded);
  if (!card) return false;
  card.upgraded = true;
  run.restOptions = null;
  run.phase = 'map';
  return true;
}

export function takeRelic(run, relicId) {
  if (run.phase !== 'treasure') return false;
  const relic = RELICS[relicId];
  if (!relic) return false;
  run.relics.push(relic);
  if (relicId === 'crackedIdol') {
    run.maxHp += 8;
    run.hp += 8;
  }
  run.treasureOptions = null;
  run.phase = 'map';
  return true;
}

// ---------- autopilot: plays real turns with a simple greedy policy ----------

function autopilotPlayTurn(run) {
  const c = run.combat;
  let guard = 0;
  while (guard++ < 40) {
    if (run.phase !== 'combat' || !run.combat) return;
    const hand = run.combat.hand;
    const alive = run.combat.enemies;
    if (alive.length === 0) return;
    // Incoming damage this turn, after our block.
    const incoming = alive.reduce((s, e) => {
      if (e.intent && e.intent.kind === 'attack') {
        let d = e.intent.value + e.strength;
        if (e.weak > 0) d = Math.floor(d * 0.75);
        return s + d;
      }
      return s;
    }, 0);
    const needBlock = Math.max(0, incoming - run.combat.block);
    // 1) Draw / energy cards first (they enable everything else).
    let card = hand.find((cd) => ['kindling', 'focus'].includes(cd.id) && CARD_DEFS[cd.id].cost <= run.combat.energy);
    // 2) Block if we are about to eat a big hit.
    if (!card && needBlock > 0) {
      card = hand.find((cd) => (cd.id === 'ironWall' || cd.id === 'briarCoat' || cd.id === 'guard') && CARD_DEFS[cd.id].cost <= run.combat.energy);
    }
    // 3) Cheapest lethal-ish attack on the weakest enemy.
    if (!card) {
      const attacks = hand.filter((cd) => CARD_DEFS[cd.id].type === 'Attack' && CARD_DEFS[cd.id].cost <= run.combat.energy);
      attacks.sort((a, b) => CARD_DEFS[a.id].cost - CARD_DEFS[b.id].cost);
      card = attacks[0] || null;
    }
    // 4) Any other playable card.
    if (!card) card = hand.find((cd) => CARD_DEFS[cd.id].cost <= run.combat.energy) || null;
    if (!card) break;
    const weakest = alive.indexOf(alive.slice().sort((a, b) => a.hp - b.hp)[0]);
    playCard(run, card.uid, weakest);
  }
  if (run.phase === 'combat') endTurn(run);
}

// Plays a whole run with the autopilot. Returns 'victory' | 'defeat' | 'stalled'.
export function autoPlayRun(run, maxSteps = 400) {
  let steps = 0;
  while (steps++ < maxSteps) {
    if (run.phase === 'victory' || run.phase === 'defeat') return run.phase;
    if (run.phase === 'combat') {
      autopilotPlayTurn(run);
    } else if (run.phase === 'reward') {
      // Take the first attack card offered, else the first choice.
      const pick = run.reward.choices.find((d) => d.type === 'Attack') || run.reward.choices[0];
      takeRewardCard(run, pick ? pick.id : null);
    } else if (run.phase === 'rest') {
      const upgradable = run.deck.find((d) => !d.upgraded && (d.id === 'strike' || d.id === 'guard'));
      if (upgradable && run.hp > run.maxHp * 0.6) restUpgrade(run, upgradable.uid);
      else restHeal(run);
    } else if (run.phase === 'treasure') {
      takeRelic(run, run.treasureOptions[0].id);
    } else if (run.phase === 'map') {
      if (run.available.length === 0) return 'stalled';
      // Prefer rest when hurt, else the first available node.
      const rest = run.available.map((id) => nodeById(run.map, id)).find((n) => n.kind === 'rest' && run.hp < run.maxHp * 0.55);
      const pick = rest ? rest.id : run.available[0];
      enterNode(run, pick);
    } else {
      return 'stalled';
    }
  }
  return 'stalled';
}

export { TOTAL_FLOORS };
