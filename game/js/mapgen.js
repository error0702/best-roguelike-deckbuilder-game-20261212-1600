// mapgen.js — builds the run's map: 12 floors of rooms, each floor holding
// 2-3 nodes, linked to the floor below so the player always has a road ahead.
// Floor 12 is the boss. Rest and treasure rooms break up the fights.

export const TOTAL_FLOORS = 12;

// Room kinds and the icon shown on the map.
export const ROOM_KINDS = {
  combat:   { label: 'Fight',    glyph: '⚔', color: '#e05d44' },
  elite:    { label: 'Elite',    glyph: '💀', color: '#c0392b' },
  rest:     { label: 'Rest',     glyph: '🔥', color: '#f39c12' },
  treasure: { label: 'Treasure', glyph: '💰', color: '#f1c40f' },
  boss:     { label: 'BOSS',     glyph: '♛', color: '#ff5a3c' },
};

function floorPlan(floor, rng) {
  // Returns the kinds on this floor, left to right.
  if (floor === TOTAL_FLOORS) return ['boss'];
  if (floor === 1) return ['combat'];
  if (floor === 4) return ['combat', 'rest'];
  if (floor === 7) return ['combat', 'treasure'];
  if (floor === 9) return ['elite', 'rest'];
  if (floor === 11) return ['combat', 'rest'];
  const r = rng.rand();
  if (r < 0.55) return ['combat', 'combat'];
  if (r < 0.8) return ['combat', 'elite'];
  return ['combat', 'combat', 'combat'];
}

export function buildMap(seed) {
  const rng = (function () {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  })();
  const shuffle = (arr) => {
    const out = arr.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  };

  const floors = [];
  for (let f = 1; f <= TOTAL_FLOORS; f++) {
    const kinds = floorPlan(f, { rand: rng });
    const nodes = kinds.map((kind, i) => ({
      id: `f${f}n${i}`, floor: f, index: i, kind,
      x: kinds.length === 1 ? 0.5 : 0.22 + (0.56 * i) / (kinds.length - 1),
      y: f, cleared: false, next: [],
    }));
    floors.push(nodes);
  }
  // Link each node to 1-2 nodes on the next floor (nearest by x, shuffled).
  for (let f = 0; f < floors.length - 1; f++) {
    for (const node of floors[f]) {
      const below = floors[f + 1].slice().sort((a, b) =>
        Math.abs(a.x - node.x) - Math.abs(b.x - node.x));
      const targets = shuffle(below).slice(0, below.length === 1 ? 1 : 2);
      node.next = targets.map((t) => t.id);
    }
    // Guarantee every node below is reachable from something above.
    for (const node of floors[f + 1]) {
      const reachable = floors[f].some((n) => n.next.includes(node.id));
      if (!reachable) {
        const nearest = floors[f].slice().sort((a, b) =>
          Math.abs(a.x - node.x) - Math.abs(b.x - node.x))[0];
        nearest.next.push(node.id);
      }
    }
  }
  return { floors, seed };
}

export function nodeById(map, id) {
  for (const floor of map.floors) {
    const found = floor.find((n) => n.id === id);
    if (found) return found;
  }
  return null;
}
