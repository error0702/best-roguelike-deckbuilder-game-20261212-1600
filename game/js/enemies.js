// enemies.js — the creatures of Emberdeep. Each enemy has a small behaviour
// table: on its turn it picks an intent (attack / block / buff / debuff) and
// the intent is shown to the player before it acts, so every turn is a plan.
// Intents: { kind: 'attack', value } | { kind: 'block', value } |
//          { kind: 'strength', value } | { kind: 'weak', value }

export const ENEMY_DEFS = {
  glimmerMite: {
    id: 'glimmerMite', name: 'Glimmer Mite', hp: 16, maxHp: 16, gold: 6,
    color: '#8fd3ff', glyph: '✦', blurb: 'A skittering spark-bug. Nips, then hides.',
    moves: [
      { kind: 'attack', value: 5, weight: 3 },
      { kind: 'attack', value: 7, weight: 2 },
      { kind: 'block', value: 6, weight: 1 },
    ],
  },
  shardHound: {
    id: 'shardHound', name: 'Shard Hound', hp: 26, maxHp: 26, gold: 9,
    color: '#ffb454', glyph: '◆', blurb: 'Glass teeth, ember breath. It hunts in pairs.',
    moves: [
      { kind: 'attack', value: 8, weight: 3 },
      { kind: 'attack', value: 5, weight: 2 },
      { kind: 'strength', value: 2, weight: 1 },
    ],
  },
  gloomWisp: {
    id: 'gloomWisp', name: 'Gloom Wisp', hp: 20, maxHp: 20, gold: 8,
    color: '#c9a7ff', glyph: '◍', blurb: 'A cold flame that drinks your light.',
    moves: [
      { kind: 'attack', value: 6, weight: 2 },
      { kind: 'weak', value: 1, weight: 2 },
      { kind: 'block', value: 9, weight: 1 },
    ],
  },
  rustGolem: {
    id: 'rustGolem', name: 'Rust Golem', hp: 46, maxHp: 46, gold: 18, elite: true,
    color: '#d97b5f', glyph: '▣', blurb: 'Elite. An old mine-guard, still swinging.',
    moves: [
      { kind: 'attack', value: 12, weight: 3 },
      { kind: 'attack', value: 8, weight: 2 },
      { kind: 'strength', value: 3, weight: 1 },
      { kind: 'block', value: 12, weight: 1 },
    ],
  },
  emberTyrant: {
    id: 'emberTyrant', name: 'The Ember Tyrant', hp: 78, maxHp: 78, gold: 40, boss: true,
    color: '#ff5a3c', glyph: '♛', blurb: 'Boss. The hollow king of the deep, crowned in cinders.',
    moves: [
      { kind: 'attack', value: 14, weight: 3 },
      { kind: 'attack', value: 9, weight: 2 },
      { kind: 'strength', value: 3, weight: 2 },
      { kind: 'weak', value: 2, weight: 1 },
      { kind: 'block', value: 14, weight: 1 },
    ],
  },
};

// Build a live enemy instance from a def, scaled a little by floor.
export function makeEnemy(defId, rng, floor) {
  const def = ENEMY_DEFS[defId];
  const hpScale = 1 + Math.max(0, floor - 1) * 0.06;
  const hp = Math.round(def.hp * hpScale);
  return {
    defId, name: def.name, hp, maxHp: hp, gold: def.gold,
    color: def.color, glyph: def.glyph, blurb: def.blurb,
    elite: !!def.elite, boss: !!def.boss,
    block: 0, burn: 0, weak: 0, strength: 0, intent: null,
  };
}

// Pick the enemy's next intent, weighted, never repeating the same move twice.
export function chooseIntent(enemy, rng) {
  const def = ENEMY_DEFS[enemy.defId];
  let pool = def.moves.filter((m) => enemy.intent === null || m.kind !== enemy.intent.kind || m.value !== enemy.intent.value);
  if (pool.length === 0) pool = def.moves;
  const total = pool.reduce((s, m) => s + m.weight, 0);
  let roll = rng.rand() * total;
  for (const m of pool) {
    roll -= m.weight;
    if (roll <= 0) { enemy.intent = { kind: m.kind, value: m.value }; return; }
  }
  enemy.intent = { kind: pool[0].kind, value: pool[0].value };
}

export function intentLabel(intent) {
  if (!intent) return '';
  switch (intent.kind) {
    case 'attack': return `⚔ Attacks ${intent.value}`;
    case 'block': return `🛡 Blocks ${intent.value}`;
    case 'strength': return `▲ Gains ${intent.value} Strength`;
    case 'weak': return `☁ Weakens you ${intent.value}`;
    default: return '';
  }
}

// Which enemies can appear in a normal combat on this floor.
export function combatEncounter(rng, floor) {
  const roll = rng.rand();
  if (floor <= 2) {
    if (roll < 0.55) return ['glimmerMite'];
    if (roll < 0.85) return ['glimmerMite', 'glimmerMite'];
    return ['gloomWisp'];
  }
  if (floor <= 5) {
    if (roll < 0.3) return ['shardHound'];
    if (roll < 0.55) return ['glimmerMite', 'shardHound'];
    if (roll < 0.8) return ['gloomWisp', 'glimmerMite'];
    return ['gloomWisp', 'shardHound'];
  }
  if (roll < 0.3) return ['shardHound', 'shardHound'];
  if (roll < 0.55) return ['gloomWisp', 'shardHound'];
  if (roll < 0.8) return ['glimmerMite', 'gloomWisp', 'shardHound'];
  return ['shardHound', 'gloomWisp'];
}
