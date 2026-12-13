// cards.js — every card in Emberdeep, its cost, text and effect.
// Effects are pure data: { kind, value, times, target } so the combat engine
// can apply them without knowing card names. Burn ticks at the start of the
// afflicted creature's turn; Weak cuts attack damage by 25% (rounded down).

export const CARD_DEFS = {
  strike:      { id: 'strike',      name: 'Strike',       cost: 1, type: 'Attack', text: 'Deal 6 damage.',                 effect: { kind: 'damage', value: 6 } },
  emberSlash:  { id: 'emberSlash',  name: 'Ember Slash',  cost: 2, type: 'Attack', text: 'Deal 11 damage.',                effect: { kind: 'damage', value: 11 } },
  heavyBlow:   { id: 'heavyBlow',   name: 'Heavy Blow',   cost: 3, type: 'Attack', text: 'Deal 18 damage.',                effect: { kind: 'damage', value: 18 } },
  sparkVolley: { id: 'sparkVolley', name: 'Spark Volley', cost: 1, type: 'Attack', text: 'Deal 3 damage twice.',           effect: { kind: 'damage', value: 3, times: 2 } },
  lanternFlare:{ id: 'lanternFlare',name: 'Lantern Flare',cost: 1, type: 'Attack', text: 'Deal 4 damage. Apply 2 Burn.',   effect: { kind: 'damageBurn', value: 4, burn: 2 } },
  emberNova:   { id: 'emberNova',   name: 'Ember Nova',   cost: 2, type: 'Attack', text: 'Deal 8 damage. Apply 3 Burn.',   effect: { kind: 'damageBurn', value: 8, burn: 3 } },
  cinderBurst: { id: 'cinderBurst', name: 'Cinder Burst', cost: 2, type: 'Attack', text: 'Deal 5 damage to ALL enemies.',  effect: { kind: 'damageAll', value: 5 } },
  drain:       { id: 'drain',       name: 'Drain',        cost: 1, type: 'Attack', text: 'Deal 5 damage. Heal 3.',         effect: { kind: 'damageHeal', value: 5, heal: 3 } },
  guard:       { id: 'guard',       name: 'Guard',        cost: 1, type: 'Skill',  text: 'Gain 5 Block.',                  effect: { kind: 'block', value: 5 } },
  ironWall:    { id: 'ironWall',    name: 'Iron Wall',    cost: 2, type: 'Skill',  text: 'Gain 12 Block.',                 effect: { kind: 'block', value: 12 } },
  briarCoat:   { id: 'briarCoat',   name: 'Briar Coat',   cost: 1, type: 'Skill',  text: 'Gain 6 Block. Gain 3 Thorns.',    effect: { kind: 'blockThorns', value: 6, thorns: 3 } },
  kindling:    { id: 'kindling',    name: 'Kindling',     cost: 0, type: 'Skill',  text: 'Draw 2 cards.',                  effect: { kind: 'draw', value: 2 } },
  focus:       { id: 'focus',       name: 'Focus',        cost: 0, type: 'Skill',  text: 'Gain 1 Energy. Draw 1 card.',    effect: { kind: 'energyDraw', value: 1, draw: 1 } },
  mend:        { id: 'mend',        name: 'Mend',         cost: 1, type: 'Skill',  text: 'Heal 6. Draw 1 card.',           effect: { kind: 'healDraw', value: 6, draw: 1 } },
  smokeBomb:   { id: 'smokeBomb',   name: 'Smoke Bomb',   cost: 1, type: 'Skill',  text: 'Apply 2 Weak to an enemy.',      effect: { kind: 'weak', value: 2 } },
};

// The deck every run starts with.
export function starterDeck() {
  return ['strike', 'strike', 'strike', 'strike', 'strike',
          'guard', 'guard', 'guard', 'guard',
          'emberSlash', 'kindling'];
}

// Three cards offered as a combat reward (never the same card twice).
export function rewardChoices(rng, ownedIds) {
  const pool = Object.keys(CARD_DEFS).filter((id) => !ownedIds.includes(id) || id === 'strike' || id === 'guard');
  const shuffled = rng.shuffle(pool);
  return shuffled.slice(0, 3).map((id) => CARD_DEFS[id]);
}

// An upgraded copy: +3 damage, +3 block, +1 heal/draw where it applies.
export function upgradedEffect(def) {
  const e = { ...def.effect };
  if (e.value !== undefined && (e.kind.startsWith('damage') || e.kind === 'block' || e.kind === 'blockThorns')) e.value += 3;
  if (e.kind === 'healDraw') e.value += 2;
  if (e.kind === 'damageBurn' || e.kind === 'damageAll') e.value += 2;
  return e;
}

export function describeEffect(def, upgraded) {
  const e = upgraded ? upgradedEffect(def) : def.effect;
  switch (e.kind) {
    case 'damage': return `Deal ${e.value} damage.`;
    case 'damageBurn': return `Deal ${e.value} damage. Apply ${e.burn} Burn.`;
    case 'damageAll': return `Deal ${e.value} damage to ALL enemies.`;
    case 'damageHeal': return `Deal ${e.value} damage. Heal ${e.heal}.`;
    case 'block': return `Gain ${e.value} Block.`;
    case 'blockThorns': return `Gain ${e.value} Block. Gain ${e.thorns} Thorns.`;
    case 'draw': return `Draw ${e.value} cards.`;
    case 'energyDraw': return `Gain ${e.value} Energy. Draw ${e.draw} card.`;
    case 'healDraw': return `Heal ${e.value}. Draw ${e.draw} card.`;
    case 'weak': return `Apply ${e.value} Weak to an enemy.`;
    default: return def.text;
  }
}
