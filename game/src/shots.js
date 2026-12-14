// Screenshot scenes (?shot=cover|encounter|return|end). Each scene stages a
// real run of the game's own rules — same worldgen, same enemy turns — at
// the moment the brief asks to see: the quest panel, an ordinary encounter
// with a real choice, the changed pass on the way back, and the run's end.
import { MAP_W, MAP_H, regionAt } from './world.js';
import { act, tileAt, updateFov, say } from './game.js';
import { createEnemy } from './actors.js';

function exploreAll(state) {
  for (let y = 0; y < MAP_H; y += 1) {
    for (let x = 0; x < MAP_W; x += 1) state.explored.add(`${x},${y}`);
  }
}

function place(state, x, y) {
  state.player.x = x;
  state.player.y = y;
  updateFov(state);
}

function clearSpot(state, region, near = null) {
  let best = null;
  let bestScore = Infinity;
  for (let y = 1; y < MAP_H - 1; y += 1) {
    for (let x = 1; x < MAP_W - 1; x += 1) {
      if (regionAt(x, y) !== region) continue;
      if (!['.', ','].includes(tileAt(state, x, y))) continue;
      const score = near ? Math.abs(x - near.x) + Math.abs(y - near.y) : 0;
      if (score < bestScore) { bestScore = score; best = { x, y }; }
    }
  }
  return best;
}

function giveGear(state, gear) {
  for (const g of gear) {
    state.player.gear.add(g);
    if (state.world.caches[g]) state.world.caches[g].taken = true;
  }
}

/** Cover: the title card over the whole seeded pass, quest panel beside it. */
function cover(state) {
  exploreAll(state);
  state.phase = 'title';
  updateFov(state);
}

/**
 * Encounter: an ibex lines up its charge in the Scree Field while wolves
 * close to flank and a hexer charges a curse — sidestep, brace, throw a
 * stone, or break for the pines. Staged, then played forward with real turns.
 */
function encounter(state) {
  exploreAll(state);
  state.phase = 'play';
  giveGear(state, ['lantern', 'crampons', 'rope']);
  state.player.hp = 15;
  state.player.stones = 4;
  state.turn = 86;
  state.visitedRegions = new Set([1, 2, 3, 4]);

  // Find a straight run of open floor in region 4 for the charge lane.
  let lane = null;
  for (let y = 2; y < MAP_H - 2 && !lane; y += 1) {
    for (let x = 2; x < MAP_W - 10; x += 1) {
      if (regionAt(x, y) !== 4) continue;
      let open = true;
      for (let i = 0; i < 9; i += 1) {
        if (!['.', ',', '^'].includes(tileAt(state, x + i, y))) { open = false; break; }
      }
      if (open) { lane = { x, y }; break; }
    }
  }
  const spot = lane || clearSpot(state, 4);
  place(state, spot.x, spot.y);
  state.enemies = state.enemies.filter((e) => regionAt(e.x, e.y) > 5);
  const ibex = createEnemy('ibex', spot.x + 4, spot.y);
  const wolfA = createEnemy('wolf', spot.x + 2, spot.y + 2);
  const wolfB = createEnemy('wolf', spot.x - 1, spot.y + 2);
  const hexer = createEnemy('hexer', spot.x + 7, spot.y - 2);
  for (const e of [ibex, wolfA, wolfB, hexer]) { e.awake = true; state.enemies.push(e); }
  say(state, 'Scree Field, region 4. Something paws the ground ahead…');
  act(state, { type: 'wait' }); // ibex telegraphs, hexer charges, wolves close
  updateFov(state);
}

/**
 * Return: the quest is settled at the shrine, the pass changes, and the
 * adventurer stands on the Icefall above the new crack with wolves hunting.
 */
function returnHome(state) {
  exploreAll(state);
  state.phase = 'play';
  giveGear(state, ['lantern', 'crampons', 'rope', 'ember']);
  state.player.hp = 13;
  state.player.kills = 7;
  state.turn = 214;
  state.visitedRegions = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9]);

  // Settle the quest for real: step onto the shrine.
  const shrine = state.world.shrine;
  const beside = clearSpot(state, 9, shrine);
  place(state, beside.x, beside.y);
  act(state, { type: 'move', dx: Math.sign(shrine.x - beside.x), dy: Math.sign(shrine.y - beside.y) });
  if (!state.objectiveDone) { // beast seed: wound it past bearing instead
    const beast = state.enemies.find((e) => e.kind === 'beast');
    if (beast) { beast.hp = 3; act(state, { type: 'throw' }); }
  }

  // Now the road home: Icefall, above the crack, wolves closing in.
  const crackTop = state.world.crackTiles[0] || { x: 4, y: 16 };
  const spot = clearSpot(state, 6, { x: crackTop.x + 3, y: crackTop.y }) || crackTop;
  place(state, spot.x, spot.y);
  state.enemies = state.enemies.filter((e) => regionAt(e.x, e.y) >= 8);
  for (const [dx, dy] of [[4, -2], [5, 1], [-3, 3]]) {
    const wolf = createEnemy('wolf', spot.x + dx, spot.y + dy);
    if (['.', ',', '~'].includes(tileAt(state, wolf.x, wolf.y))) {
      wolf.awake = true;
      state.enemies.push(wolf);
    }
  }
  say(state, 'The Dark Hollow road is sealed. The crack is the way down — rope ready.');
  act(state, { type: 'wait' });
  updateFov(state);
}

/** End: home through the gate, outcome on screen. */
function end(state) {
  returnHome(state);
  const exit = state.world.exit;
  const beside = clearSpot(state, 1, exit);
  place(state, beside.x, beside.y);
  state.enemies = [];
  act(state, { type: 'move', dx: Math.sign(exit.x - beside.x), dy: Math.sign(exit.y - beside.y) });
  if (state.phase !== 'won') { // diagonal step may have landed beside the gate
    place(state, exit.x + 1, exit.y);
    act(state, { type: 'move', dx: -1, dy: 0 });
  }
  updateFov(state);
}

export function setupShot(state, shot) {
  if (shot === 'cover') cover(state);
  else if (shot === 'encounter') encounter(state);
  else if (shot === 'return') returnHome(state);
  else if (shot === 'end') end(state);
}
