// main.js — boots Emberdeep: owns the run object, wires the renderer, handles
// keyboard input, and stages deterministic scenes for screenshots.
//   ?shot=start  title screen (then the map is one click away)
//   ?shot=play   mid-combat on floor 2, turn 2, hand + energy + intents visible
//   ?shot=boss   the boss fight, turn 1
//   ?shot=end    a full autopilot run played to victory, on the end screen
//   ?shot=lose   a full autopilot run played to defeat, on the end screen
// Every staged scene is produced by playing the real game rules (the
// autopilot uses the same playCard/endTurn as a human). When the scene is
// fully rendered, window.__shotReady is set to true.

import { newRun, enterNode, playCard, endTurn, takeRewardCard, restHeal, restUpgrade, takeRelic, autoPlayRun } from './engine.js';
import { mountGame, render } from './render.js';
import { sfx, startDrone, toggleMute } from './audio.js';
import { nodeById } from './mapgen.js';
import { CARD_DEFS } from './cards.js';

const params = new URLSearchParams(location.search);
const seed = parseInt(params.get('seed') || '20261213', 10) || 20261213;

let run = null;
let els = null;

function draw() { render(run, els, api); }

const api = {
  startRun() {
    run = newRun(seed);
    run.phase = 'map';
    draw();
  },
  restart() { api.startRun(); },
  enterNode(nodeId) { if (enterNode(run, nodeId)) draw(); },
  playCard(uid, target) {
    const res = playCard(run, uid, target);
    draw();
    return res;
  },
  endTurn() { endTurn(run); draw(); },
  takeReward(cardId) { if (takeRewardCard(run, cardId)) draw(); },
  restHeal() { if (restHeal(run)) draw(); },
  restUpgrade(uid) { if (restUpgrade(run, uid)) draw(); },
  takeRelic(id) { if (takeRelic(run, id)) draw(); },
  toggleMute() {
    const muted = toggleMute();
    document.getElementById('btn-mute').textContent = muted ? '🔇' : '🔊';
  },
};

function boot() {
  els = mountGame(document.getElementById('app'), api);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'e' || e.key === 'E' || e.key === 'Enter') {
      if (run && run.phase === 'combat') { api.endTurn(); }
    }
    if (e.key === 'm' || e.key === 'M') api.toggleMute();
  });
  document.addEventListener('pointerdown', () => startDrone(), { once: true });

  const shot = params.get('shot');
  if (!shot) {
    run = { phase: 'title', hp: 62, maxHp: 62, gold: 0, deck: [], relics: [], floor: 1, log: [], available: [] };
    draw();
    window.__shotReady = true;
    return;
  }
  stageShot(shot);
}

function stageShot(shot) {
  if (shot === 'start') {
    run = newRun(seed);
    run.phase = 'map';
    draw();
    window.__shotReady = true;
    return;
  }
  if (shot === 'play') {
    // Floor 1 combat, then one full turn of real play, so the shot shows a
    // live hand, energy and enemy intents on turn 2.
    run = newRun(seed);
    enterNode(run, run.available[0]);
    autoTurnOnce(run);
    endTurn(run);
    draw();
    window.__shotReady = true;
    return;
  }
  if (shot === 'boss') {
    // Jump the run to the boss: walk the map with the autopilot until the
    // boss node, then show turn 1 of the Tyrant fight.
    run = newRun(seed);
    driveToBoss(run);
    draw();
    window.__shotReady = true;
    return;
  }
  if (shot === 'end' || shot === 'lose') {
    run = newRun(seed);
    const outcome = autoPlayRun(run);
    // If the autopilot did not reach the wanted ending, try nearby seeds.
    if ((shot === 'end' && outcome !== 'victory') || (shot === 'lose' && outcome !== 'defeat')) {
      for (let s = seed + 1; s < seed + 40 && run.phase !== (shot === 'end' ? 'victory' : 'defeat'); s++) {
        run = newRun(s);
        autoPlayRun(run);
      }
    }
    draw();
    window.__shotReady = true;
    return;
  }
  run = { phase: 'title', hp: 62, maxHp: 62, gold: 0, deck: [], relics: [], floor: 1, log: [], available: [] };
  draw();
  window.__shotReady = true;
}

// One greedy autopilot turn, using the same playCard as a human would.
function autoTurnOnce(run) {
  let guard = 0;
  while (guard++ < 30 && run.phase === 'combat') {
    const c = run.combat;
    const hand = c.hand;
    const alive = c.enemies;
    if (!alive.length) return;
    const incoming = alive.reduce((s, e) => (e.intent && e.intent.kind === 'attack' ? s + e.intent.value + e.strength : s), 0);
    const needBlock = Math.max(0, incoming - c.block);
    let card = hand.find((cd) => ['kindling', 'focus'].includes(cd.id) && CARD_DEFS[cd.id].cost <= c.energy);
    if (!card && needBlock > 0) card = hand.find((cd) => ['ironWall', 'briarCoat', 'guard'].includes(cd.id) && CARD_DEFS[cd.id].cost <= c.energy);
    if (!card) {
      const attacks = hand.filter((cd) => CARD_DEFS[cd.id].type === 'Attack' && CARD_DEFS[cd.id].cost <= c.energy);
      attacks.sort((a, b) => CARD_DEFS[a.id].cost - CARD_DEFS[b.id].cost);
      card = attacks[0] || null;
    }
    if (!card) card = hand.find((cd) => CARD_DEFS[cd.id].cost <= c.energy) || null;
    if (!card) return;
    const weakest = alive.indexOf(alive.slice().sort((a, b) => a.hp - b.hp)[0]);
    playCard(run, card.uid, weakest);
  }
}

// Walk the map with the autopilot until the boss room opens.
function driveToBoss(run) {
  let steps = 0;
  while (steps++ < 300) {
    if (run.phase === 'combat') {
      if (run.combat.enemies.some((e) => e.boss)) return; // boss fight is live
      autoTurnOnce(run);
      if (run.phase === 'combat') endTurn(run);
    } else if (run.phase === 'reward') {
      const pick = run.reward.choices.find((d) => d.type === 'Attack') || run.reward.choices[0];
      takeRewardCard(run, pick ? pick.id : null);
    } else if (run.phase === 'rest') {
      restHeal(run);
    } else if (run.phase === 'treasure') {
      takeRelic(run, run.treasureOptions[0].id);
    } else if (run.phase === 'map') {
      const bossNode = run.available.map((id) => nodeById(run.map, id)).find((n) => n.kind === 'boss');
      if (bossNode) { enterNode(run, bossNode.id); return; }
      const next = run.available.map((id) => nodeById(run.map, id));
      const rest = next.find((n) => n.kind === 'rest' && run.hp < run.maxHp * 0.6);
      enterNode(run, (rest || next[0]).id);
    } else {
      return;
    }
  }
}

boot();
