// render.js — draws Emberdeep into the DOM: title screen, map, combat, card
// rewards, rest and treasure rooms, victory and defeat. All art is CSS and
// inline SVG drawn by this file; no image files are loaded.

import { CARD_DEFS, describeEffect } from './cards.js';
import { intentLabel } from './enemies.js';
import { ROOM_KINDS, nodeById } from './mapgen.js';
import { sfx } from './audio.js';

const $ = (sel, root = document) => root.querySelector(sel);

export function mountGame(root, api) {
  root.innerHTML = `
    <div id="topbar">
      <div class="tb-left"><span class="game-mark">🔥 EMBERDEEP</span><span id="tb-floor"></span></div>
      <div class="tb-mid"><span id="tb-hp"></span><span id="tb-gold"></span><span id="tb-deck"></span></div>
      <div class="tb-right"><span id="tb-relics"></span><button id="btn-mute" title="Mute (M)">🔊</button></div>
    </div>
    <div id="stage"></div>
    <div id="logbar"></div>`;
  $('#btn-mute', root).addEventListener('click', () => api.toggleMute());
  return {
    stage: $('#stage', root),
    topbar: $('#topbar', root),
    logbar: $('#logbar', root),
  };
}

function esc(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

export function renderTopbar(run, els) {
  $('#tb-floor', els.topbar).textContent = run.phase === 'victory' || run.phase === 'defeat'
    ? 'Run over' : `Floor ${run.floor} / 12`;
  $('#tb-hp', els.topbar).innerHTML = `❤️ <b>${run.hp}</b> / ${run.maxHp} HP`;
  $('#tb-gold', els.topbar).innerHTML = `💰 <b>${run.gold}</b> gold`;
  $('#tb-deck', els.topbar).innerHTML = `🂠 Deck <b>${run.deck.length}</b>`;
  $('#tb-relics', els.topbar).textContent = run.relics.length
    ? '✦ ' + run.relics.map((r) => r.name).join(' · ') : 'No relics yet';
  const last = run.log[run.log.length - 1];
  els.logbar.textContent = last || 'Descend. Fight. Survive the deep.';
}

function cardHtml(card, opts = {}) {
  const def = CARD_DEFS[card.id];
  const text = describeEffect(def, card.upgraded);
  const cls = `card ${def.type.toLowerCase()}${card.upgraded ? ' upgraded' : ''}${opts.playable === false ? ' unplayable' : ''}${opts.selected ? ' selected' : ''}`;
  return `<div class="${cls}" data-uid="${card.uid}" data-id="${card.id}" title="${esc(def.name)} — ${esc(text)}">
    <div class="card-cost">${def.cost}</div>
    <div class="card-name">${esc(def.name)}${card.upgraded ? '+' : ''}</div>
    <div class="card-type">${def.type}</div>
    <div class="card-text">${esc(text)}</div>
  </div>`;
}

function enemyHtml(enemy) {
  const hpPct = Math.max(0, Math.round((enemy.hp / enemy.maxHp) * 100));
  const statuses = [];
  if (enemy.block > 0) statuses.push(`🛡 ${enemy.block}`);
  if (enemy.burn > 0) statuses.push(`🔥 ${enemy.burn}`);
  if (enemy.weak > 0) statuses.push(`☁ ${enemy.weak}`);
  if (enemy.strength > 0) statuses.push(`▲ ${enemy.strength}`);
  return `<div class="enemy${enemy.boss ? ' boss' : ''}${enemy.elite ? ' elite' : ''}" data-enemy="${esc(enemy.defId)}">
    <div class="enemy-glyph" style="color:${enemy.color};border-color:${enemy.color}">${enemy.glyph}</div>
    <div class="enemy-name">${esc(enemy.name)}${enemy.elite ? ' ★ELITE★' : ''}${enemy.boss ? ' ♛ BOSS ♛' : ''}</div>
    <div class="enemy-intent">${esc(intentLabel(enemy.intent))}</div>
    <div class="enemy-hpbar"><div class="enemy-hpfill" style="width:${hpPct}%"></div><span>${enemy.hp} / ${enemy.maxHp}</span></div>
    <div class="enemy-status">${statuses.join(' ')}</div>
    <div class="enemy-blurb">${esc(enemy.blurb)}</div>
  </div>`;
}

export function render(run, els, api) {
  renderTopbar(run, els);
  const stage = els.stage;
  if (run.phase === 'title') { renderTitle(stage, api); return; }
  if (run.phase === 'map') { renderMap(run, stage, api); return; }
  if (run.phase === 'combat') { renderCombat(run, stage, api); return; }
  if (run.phase === 'reward') { renderReward(run, stage, api); return; }
  if (run.phase === 'rest') { renderRest(run, stage, api); return; }
  if (run.phase === 'treasure') { renderTreasure(run, stage, api); return; }
  if (run.phase === 'victory') { renderEnd(run, stage, api, true); return; }
  if (run.phase === 'defeat') { renderEnd(run, stage, api, false); return; }
}

function renderTitle(stage, api) {
  stage.innerHTML = `
    <div class="title-screen">
      <div class="title-lantern">🔥</div>
      <h1>EMBERDEEP</h1>
      <p class="tagline">A lantern-lit roguelike deckbuilder</p>
      <p class="intro">You are <b>Wren, the Lantern Keeper</b>. Twelve floors below the old mine
      waits the Ember Tyrant — and between you and it, a deck of cards, a dwindling
      lantern, and everything the dark can throw at you.</p>
      <div class="howto">
        <div><b>⚔ Fight</b> — play cards, spend energy, read enemy intents.</div>
        <div><b>🗺 Choose</b> — pick your road through 12 rooms: fights, elites, rest fires, treasure.</div>
        <div><b>🂠 Build</b> — win cards, relics and gold; upgrade at campfires.</div>
        <div><b>♛ Survive</b> — slay the Ember Tyrant on floor 12 to win the run.</div>
      </div>
      <button class="big-btn" id="btn-start">🕯 Begin the Descent</button>
      <p class="keys">Click cards to play · <b>E</b> end turn · <b>M</b> mute · Click a map node to move</p>
    </div>`;
  $('#btn-start', stage).addEventListener('click', () => { sfx.click(); api.startRun(); });
}

function renderMap(run, stage, api) {
  const map = run.map;
  const W = 1180, H = 500, top = 36, gap = (H - 2 * top) / 11;
  let svg = `<svg class="map-svg" viewBox="0 0 ${W} ${H}">`;
  for (const floor of map.floors) {
    for (const node of floor) {
      for (const nextId of node.next) {
        const next = nodeById(map, nextId);
        const x1 = 60 + node.x * (W - 120), y1 = H - top - (node.floor - 1) * gap;
        const x2 = 60 + next.x * (W - 120), y2 = H - top - (next.floor - 1) * gap;
        svg += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="map-link${run.available.includes(node.id) ? ' open' : ''}"/>`;
      }
    }
  }
  svg += '</svg>';
  let nodes = '';
  for (const floor of map.floors) {
    for (const node of floor) {
      const kind = ROOM_KINDS[node.kind];
      const x = 60 + node.x * (W - 120), y = H - top - (node.floor - 1) * gap;
      const state = node.cleared ? 'cleared' : run.available.includes(node.id) ? 'available' : 'locked';
      nodes += `<button class="map-node ${state}" data-node="${node.id}" style="left:${x}px;top:${y}px"
        title="Floor ${node.floor} — ${kind.label}" ${state === 'available' ? '' : 'disabled'}>
        <span class="node-glyph" style="color:${kind.color}">${kind.glyph}</span>
        <span class="node-label">${node.floor === 12 ? 'BOSS' : kind.label}</span></button>`;
    }
  }
  stage.innerHTML = `
    <div class="map-screen">
      <h2>🗺 The Road Down — choose your next room</h2>
      <p class="map-hint">Glowing nodes are open. Floor 12 holds the Ember Tyrant. Rest fires heal, treasure holds relics.</p>
      <div class="map-wrap">${svg}${nodes}</div>
      <div class="deck-peek"><b>Your deck (${run.deck.length}):</b> ${run.deck.map((c) => CARD_DEFS[c.id].name + (c.upgraded ? '+' : '')).join(' · ')}</div>
    </div>`;
  stage.querySelectorAll('.map-node.available').forEach((btn) => {
    btn.addEventListener('click', () => { sfx.click(); api.enterNode(btn.dataset.node); });
  });
}

function renderCombat(run, stage, api) {
  const c = run.combat;
  const enemies = c.enemies.map(enemyHtml).join('');
  const hand = c.hand.map((card) => cardHtml(card, { playable: CARD_DEFS[card.id].cost <= c.energy })).join('');
  const floaters = c.floaters.splice(0).map((f) => `<div class="floater ${f.kind}">${esc(f.text)}</div>`).join('');
  stage.innerHTML = `
    <div class="combat-screen">
      <div class="enemies">${enemies}</div>
      <div class="combat-mid">
        <div class="player-panel">
          <div class="player-glyph">🕯</div>
          <div><b>Wren, Lantern Keeper</b><br>
          ❤️ ${run.hp}/${run.maxHp} ${c.block > 0 ? `· 🛡 ${c.block} Block` : ''}${c.thorns > 0 ? ` · 🌵 ${c.thorns} Thorns` : ''}${c.playerWeak > 0 ? ` · ☁ Weak ${c.playerWeak}` : ''}</div>
        </div>
        <div class="energy">⚡ <b>${c.energy}</b> / ${c.maxEnergy} Energy</div>
        <button class="end-turn" id="btn-end">End Turn ⏎ (E)</button>
      </div>
      <div class="piles"><span>🂠 Draw ${c.drawPile.length}</span><span>🗑 Discard ${c.discard.length}</span><span>Turn ${c.turn}</span></div>
      <div class="hand">${hand || '<p class="empty-hand">No cards in hand.</p>'}</div>
      <div class="floaters">${floaters}</div>
    </div>`;
  $('#btn-end', stage).addEventListener('click', () => { sfx.click(); api.endTurn(); });
  stage.querySelectorAll('.card').forEach((el) => {
    el.addEventListener('click', () => {
      const target = c.enemies[0];
      const res = api.playCard(el.dataset.uid, 0);
      if (res && res.ok) { sfx.playCard(); } else { sfx.block(); }
    });
  });
}

function renderReward(run, stage, api) {
  const choices = run.reward.choices.map((def) => {
    const fake = { uid: `reward-${def.id}`, id: def.id, upgraded: false };
    return `<div class="reward-card" data-card="${def.id}">${cardHtml(fake)}</div>`;
  }).join('');
  stage.innerHTML = `
    <div class="reward-screen">
      <h2>🏆 Victory! <span class="gold">+${run.reward.gold} gold</span></h2>
      <p>Choose a card to add to your deck — or skip and keep your deck lean.</p>
      <div class="reward-choices">${choices}</div>
      <button class="big-btn" id="btn-skip">Skip — keep my deck</button>
    </div>`;
  stage.querySelectorAll('.reward-card').forEach((el) => {
    el.addEventListener('click', () => { sfx.gold(); api.takeReward(el.dataset.card); });
  });
  $('#btn-skip', stage).addEventListener('click', () => { sfx.click(); api.takeReward(null); });
}

function renderRest(run, stage, api) {
  const upgradable = run.deck.filter((c) => !c.upgraded);
  const opts = upgradable.slice(0, 6).map((card) => {
    const def = CARD_DEFS[card.id];
    return `<button class="upgrade-opt" data-uid="${card.uid}">${esc(def.name)} → ${esc(def.name)}+<br><small>${esc(describeEffect(def, false))} ⇒ ${esc(describeEffect(def, true))}</small></button>`;
  }).join('');
  stage.innerHTML = `
    <div class="rest-screen">
      <h2>🔥 Campfire — Floor ${run.floor}</h2>
      <p>The fire is warm and the dark keeps its distance. Rest, or hone one card.</p>
      <div class="rest-actions">
        <button class="big-btn" id="btn-heal">😴 Rest — heal ${run.restOptions.heal} HP</button>
      </div>
      <h3>Or upgrade a card:</h3>
      <div class="upgrade-list">${opts || '<p>Every card is already upgraded.</p>'}</div>
    </div>`;
  $('#btn-heal', stage).addEventListener('click', () => { sfx.heal(); api.restHeal(); });
  stage.querySelectorAll('.upgrade-opt').forEach((el) => {
    el.addEventListener('click', () => { sfx.gold(); api.restUpgrade(el.dataset.uid); });
  });
}

function renderTreasure(run, stage, api) {
  const opts = run.treasureOptions.map((r) => `
    <button class="relic-opt" data-relic="${r.id}"><span class="relic-glyph">✦</span><b>${esc(r.name)}</b><br><small>${esc(r.text)}</small></button>`).join('');
  stage.innerHTML = `
    <div class="treasure-screen">
      <h2>💰 Treasure Room — +30 gold!</h2>
      <p>An old strongbox, untouched for a century. Take one relic.</p>
      <div class="relic-choices">${opts}</div>
    </div>`;
  stage.querySelectorAll('.relic-opt').forEach((el) => {
    el.addEventListener('click', () => { sfx.gold(); api.takeRelic(el.dataset.relic); });
  });
}

function renderEnd(run, stage, api, won) {
  stage.innerHTML = `
    <div class="end-screen ${won ? 'won' : 'lost'}">
      <div class="end-glyph">${won ? '👑' : '🕯'}</div>
      <h1>${won ? 'THE TYRANT FALLS — YOU WIN!' : 'THE LANTERN GOES OUT'}</h1>
      <p class="end-sub">${won
        ? 'Dawn breaks over Emberdeep. Wren walks out with the Tyrant’s crown and a deck full of stories.'
        : 'The deep keeps another keeper. Your deck is scattered on the cold stone — but the mine remembers.'}</p>
      <div class="end-stats">
        <div><b>${run.score}</b><span>Score</span></div>
        <div><b>${run.floor}</b><span>Floor reached</span></div>
        <div><b>${run.kills}</b><span>Enemies slain</span></div>
        <div><b>${run.gold}</b><span>Gold</span></div>
        <div><b>${run.deck.length}</b><span>Cards</span></div>
        <div><b>${run.turnsPlayed}</b><span>Turns played</span></div>
      </div>
      <button class="big-btn" id="btn-again">↻ Descend Again</button>
    </div>`;
  $('#btn-again', stage).addEventListener('click', () => { sfx.click(); api.restart(); });
  if (won) sfx.win(); else sfx.lose();
}
