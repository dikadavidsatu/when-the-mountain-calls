// The seeded mountain pass: nine connected regions in a 3x3 snake, one quest
// per seed, gear caches placed before the dangers they gate, and a pass that
// changes behind you once the quest is settled and you turn for home.
import { Rng } from './rng.js';

export const MAP_W = 57;
export const MAP_H = 33;
const REGION_W = 19;
const REGION_H = 11;

// Snake order: 1 bottom-left, across, up, back across, up to the summit.
// [col, row] of each region in the 3x3 grid, index 0 = region 1.
const SNAKE = [
  [0, 2], [1, 2], [2, 2],
  [2, 1], [1, 1], [0, 1],
  [0, 0], [1, 0], [2, 0],
];

export const REGION_NAMES = [
  'Foothill Gate', 'Pine Shelf', 'Goat Ledge',
  'Scree Field', 'Dark Hollow', 'Icefall',
  'Raven Roost', 'Sentinel Stair', 'Summit Shrine',
];

export const GEAR = {
  lantern: {
    glyph: '(', name: 'Storm Lantern',
    blurb: 'Pushes back the Dark Hollow; wolves keep their distance.',
  },
  crampons: {
    glyph: ']', name: 'Iron Crampons',
    blurb: 'Bite into ice: no sliding, no falls on the Icefall.',
  },
  rope: {
    glyph: '=', name: 'Rope & Pitons',
    blurb: 'Cross chasms and climb scree cracks the safe way.',
  },
  ember: {
    glyph: '&', name: 'Ember Charm',
    blurb: 'Warmth against curse-fire and the summit cold.',
  },
};

// Which region holds each cache, always before the danger it gates.
const CACHE_REGION = { lantern: 2, crampons: 3, rope: 4, ember: 7 };

const QUESTS = [
  {
    kind: 'relic', title: 'Recover the Sun Relic',
    goal: 'Take the Sun Relic from the Summit Shrine (region 9), then return to the Foothill Gate.',
    done: 'The Sun Relic is yours. Now get it home.',
  },
  {
    kind: 'curse', title: 'Break the Pass Curse',
    goal: 'Shatter the curse stone at the Summit Shrine (region 9), then return to the Foothill Gate.',
    done: 'The curse stone cracks. The mountain notices. Get home.',
  },
  {
    kind: 'beast', title: 'Drive Out the Beast',
    goal: 'Drive the great beast from the Summit Shrine (region 9), then return to the Foothill Gate.',
    done: 'The beast flees into the storm. Get home before it circles back.',
  },
];

export function regionAt(x, y) {
  const col = Math.min(2, Math.max(0, Math.floor(x / REGION_W)));
  const row = Math.min(2, Math.max(0, Math.floor(y / REGION_H)));
  return SNAKE.findIndex(([c, r]) => c === col && r === row) + 1;
}

function regionRect(region) {
  const [col, row] = SNAKE[region - 1];
  return { x0: col * REGION_W, y0: row * REGION_H, x1: col * REGION_W + REGION_W - 1, y1: row * REGION_H + REGION_H - 1 };
}

function regionCenter(region) {
  const r = regionRect(region);
  return { x: Math.floor((r.x0 + r.x1) / 2), y: Math.floor((r.y0 + r.y1) / 2) };
}

export function buildWorld(seed) {
  const rng = new Rng(seed);
  const tiles = Array.from({ length: MAP_H }, () => Array(MAP_W).fill('#'));
  const at = (x, y) => (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H ? '#' : tiles[y][x]);
  const set = (x, y, ch) => { if (x > 0 && y > 0 && x < MAP_W - 1 && y < MAP_H - 1) tiles[y][x] = ch; };

  // Carve each region as a rough clearing with themed scatter.
  for (let region = 1; region <= 9; region += 1) {
    const r = regionRect(region);
    const cx = (r.x0 + r.x1) / 2;
    const cy = (r.y0 + r.y1) / 2;
    for (let y = r.y0 + 1; y < r.y1; y += 1) {
      for (let x = r.x0 + 1; x < r.x1; x += 1) {
        const dx = (x - cx) / (REGION_W / 2);
        const dy = (y - cy) / (REGION_H / 2);
        const d = dx * dx + dy * dy + rng.next() * 0.55;
        if (d < 0.92) set(x, y, rng.chance(0.16) ? ',' : '.');
      }
    }
    // A second smaller clearing so regions are not simple blobs.
    const ox = rng.int(r.x0 + 3, r.x1 - 3);
    const oy = rng.int(r.y0 + 2, r.y1 - 2);
    for (let y = oy - 2; y <= oy + 2; y += 1) {
      for (let x = ox - 3; x <= ox + 3; x += 1) {
        if (rng.chance(0.8)) set(x, y, rng.chance(0.2) ? ',' : '.');
      }
    }
  }

  // Corridors along the snake, L-shaped with a jittered elbow.
  const carveCorridor = (a, b, ch = '.') => {
    const carved = [];
    let { x, y } = a;
    const step = () => { if (at(x, y) === '#') { set(x, y, ch); carved.push({ x, y }); } };
    step();
    while (x !== b.x) { x += Math.sign(b.x - x); step(); if (rng.chance(0.25)) { const j = y + rng.pick([-1, 1]); if (at(x, j) === '#') { set(x, j, ch); carved.push({ x, y: j }); } } }
    while (y !== b.y) { y += Math.sign(b.y - y); step(); if (rng.chance(0.25)) { const j = x + rng.pick([-1, 1]); if (at(j, y) === '#') { set(j, y, ch); carved.push({ x: j, y }); } } }
    return carved;
  };
  const corridorTiles = {};
  for (let region = 1; region < 9; region += 1) {
    corridorTiles[`${region}-${region + 1}`] = carveCorridor(regionCenter(region), regionCenter(region + 1));
  }
  // The cliff crack between Icefall and the Foothills starts sealed by
  // rubble; the return journey opens it as the only way down (changePass).
  const crackTiles = carveCorridor(
    { x: regionRect(6).x0 + 4, y: regionCenter(6).y },
    { x: regionRect(1).x0 + 4, y: regionCenter(1).y },
  );
  for (const t of crackTiles) set(t.x, t.y, 'R');

  // Themed terrain.
  const scatter = (region, ch, count, on = ['.', ',']) => {
    const r = regionRect(region);
    let placed = 0;
    for (let tries = 0; tries < count * 30 && placed < count; tries += 1) {
      const x = rng.int(r.x0 + 1, r.x1 - 1);
      const y = rng.int(r.y0 + 1, r.y1 - 1);
      if (on.includes(at(x, y))) { set(x, y, ch); placed += 1; }
    }
  };
  scatter(2, 'T', 16); scatter(5, 'T', 26); scatter(7, 'T', 10); scatter(1, 'T', 7);
  scatter(3, '^', 12); scatter(4, '^', 30); scatter(8, '^', 8);
  scatter(6, '~', 42); scatter(9, '~', 8); scatter(7, '^', 6);

  // The Icefall band: a sheet of ice across the 5->6 approach and region 6,
  // so crampons (region 3) are the intended answer, sliding the risky one.
  const iceRect = regionRect(6);
  for (let y = iceRect.y0 + 2; y < iceRect.y1 - 1; y += 1) {
    for (let x = iceRect.x0 + 4; x < iceRect.x1 - 2; x += 1) {
      if (['.', ','].includes(at(x, y)) && rng.chance(0.82)) set(x, y, '~');
    }
  }

  // The chasm on the Sentinel Stair: a crack across region 8 that only the
  // rope crosses; without it you walk the long stair past the sentinel.
  const chasmRect = regionRect(8);
  const chasmX = chasmRect.x0 + 9;
  for (let y = chasmRect.y0 + 1; y < chasmRect.y1; y += 1) {
    if (y !== chasmRect.y1 - 2 && at(chasmX, y) !== '#') set(chasmX, y, '%');
    if (y !== chasmRect.y1 - 2 && at(chasmX + 1, y) !== '#' && rng.chance(0.7)) set(chasmX + 1, y, '%');
  }

  // Key points.
  const start = { x: regionRect(1).x0 + 3, y: regionCenter(1).y };
  const exit = { x: start.x - 1, y: start.y };
  const cairn = { x: start.x + 2, y: start.y - 1 };
  const shrine = { x: regionRect(9).x1 - 4, y: regionCenter(9).y };
  for (const p of [start, exit, cairn, shrine]) {
    for (let y = p.y - 1; y <= p.y + 1; y += 1) for (let x = p.x - 1; x <= p.x + 1; x += 1) if (at(x, y) === '#') set(x, y, '.');
  }
  set(exit.x, exit.y, '>');
  set(cairn.x, cairn.y, '!');
  set(shrine.x, shrine.y, '*');
  // Curse braziers ring the shrine approach; the ember charm answers them.
  const braziers = [];
  for (const [dx, dy] of [[-3, -2], [-3, 2], [-2, 0], [1, -2], [1, 2]]) {
    const x = shrine.x + dx; const y = shrine.y + dy;
    if (at(x, y) !== '#') { set(x, y, '&'); braziers.push({ x, y }); }
  }

  // Gear caches on carved floor, off the region centre.
  const caches = {};
  for (const [gear, region] of Object.entries(CACHE_REGION)) {
    const r = regionRect(region);
    let spot = null;
    for (let tries = 0; tries < 400 && !spot; tries += 1) {
      const x = rng.int(r.x0 + 2, r.x1 - 2);
      const y = rng.int(r.y0 + 2, r.y1 - 2);
      if (['.', ','].includes(at(x, y))) spot = { x, y };
    }
    spot = spot || regionCenter(region);
    set(spot.x, spot.y, '+');
    caches[gear] = { ...spot, region, taken: false };
  }

  // Guarantee the main path: BFS from start over walkable-with-gear tiles;
  // carve straight links to anything key that is cut off.
  const passable = (x, y) => !['#', 'R'].includes(at(x, y));
  const reachable = () => {
    const seen = new Set([`${start.x},${start.y}`]);
    const queue = [start];
    while (queue.length) {
      const p = queue.pop();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const x = p.x + dx; const y = p.y + dy;
        const key = `${x},${y}`;
        if (!seen.has(key) && passable(x, y)) { seen.add(key); queue.push({ x, y }); }
      }
    }
    return seen;
  };
  let seen = reachable();
  const keyPoints = [shrine, ...Object.values(caches), regionCenter(5), regionCenter(7), regionCenter(9)];
  for (const p of keyPoints) {
    if (!seen.has(`${p.x},${p.y}`)) {
      carveCorridor(start, p);
      seen = reachable();
    }
  }
  // Restore markers a repair corridor may have overwritten.
  set(exit.x, exit.y, '>'); set(cairn.x, cairn.y, '!'); set(shrine.x, shrine.y, '*');
  for (const [gear, c] of Object.entries(caches)) set(c.x, c.y, '+');

  const quest = { ...QUESTS[Math.abs(Number(seed) || 0) % 3] };
  const clue = buildClue(quest, caches);

  // Enemy patrols, scaled by height. Positions on open floor.
  const spawns = [];
  const spawnIn = (region, kind, count) => {
    const r = regionRect(region);
    for (let i = 0; i < count; i += 1) {
      for (let tries = 0; tries < 200; tries += 1) {
        const x = rng.int(r.x0 + 2, r.x1 - 2);
        const y = rng.int(r.y0 + 2, r.y1 - 2);
        if (['.', ',', '^', '~'].includes(at(x, y)) && !spawns.some((s) => s.x === x && s.y === y)) {
          spawns.push({ kind, x, y, region });
          break;
        }
      }
    }
  };
  spawnIn(2, 'wolf', 2);
  spawnIn(3, 'ibex', 2); spawnIn(3, 'raven', 1);
  spawnIn(4, 'ibex', 2); spawnIn(4, 'raven', 2);
  spawnIn(5, 'wolf', 3); spawnIn(5, 'hexer', 1);
  spawnIn(6, 'wolf', 2); spawnIn(6, 'hexer', 1);
  spawnIn(7, 'raven', 3); spawnIn(7, 'hexer', 1);
  spawnIn(8, 'sentinel', 1); spawnIn(8, 'ibex', 1);
  spawnIn(9, 'hexer', 1); spawnIn(9, 'wolf', 2);
  if (quest.kind === 'beast') spawns.push({ kind: 'beast', x: shrine.x - 2, y: shrine.y, region: 9 });

  return {
    seed, tiles, quest, clue, start, exit, cairn, shrine, caches, braziers, spawns,
    sealTiles: corridorTiles['5-6'] || [],
    crackTiles,
    changed: false,
    rng,
  };
}

function buildClue(quest, caches) {
  const where = (gear) => `${GEAR[gear].name} waits in region ${caches[gear].region} (${REGION_NAMES[caches[gear].region - 1]})`;
  const lines = {
    relic: `The cairn is carved true: "${where('lantern')}; ${where('crampons')}. The relic rests at the Summit Shrine, past curse-fire the Ember Charm (region 7) can bear."`,
    curse: `The cairn is carved true: "${where('rope')}; ${where('ember')}. Only a warmed hand may shatter the curse stone at the summit."`,
    beast: `The cairn is carved true: "${where('lantern')}; ${where('rope')}. The beast fears light and hates a braced stance — drive it from the shrine."`,
  };
  return lines[quest.kind];
}

/**
 * The return journey: once the quest is settled the pass changes behind you.
 * Rockfall seals the 5-6 corridor, the scree crack opens as the new way,
 * and fresh wolves drop into the low regions to hunt the road home.
 */
export function changePass(world) {
  if (world.changed) return [];
  world.changed = true;
  const events = [];
  for (const t of world.sealTiles) {
    if (world.tiles[t.y][t.x] === '.') world.tiles[t.y][t.x] = 'R';
  }
  for (const t of world.crackTiles) {
    if (world.tiles[t.y][t.x] === 'R') world.tiles[t.y][t.x] = '^';
  }
  events.push('Rockfall seals the Dark Hollow road behind you.');
  events.push('A crack splits the Icefall cliff — a scree climb straight to the Foothills, if your footing holds.');
  events.push('Storm rises over the pass. Wolves are hunting the road home.');
  return events;
}
