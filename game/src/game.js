// Core rules: turns, terrain, gear gates, combat, the quest, the changed
// pass on the way home, and how a run ends. Rendering and input live apart.
import { buildWorld, changePass, regionAt, GEAR } from './world.js';
import { KINDS, createEnemy, resetEnemyIds, stepToward, chargeLine } from './actors.js';

export function newGame(seed) {
  resetEnemyIds();
  const world = buildWorld(seed);
  const state = {
    seed,
    world,
    player: {
      x: world.start.x, y: world.start.y,
      hp: 24, maxHp: 24, stones: 5, potions: 2,
      gear: new Set(), kills: 0, braced: false,
    },
    enemies: world.spawns.map((s) => createEnemy(s.kind, s.x, s.y)),
    turn: 0,
    phase: 'title', // title | play | won | dead
    objectiveDone: false,
    storm: false,
    log: [],
    explored: new Set(),
    visitedRegions: new Set([1]),
    cause: '',
    banner: '',
  };
  say(state, `Seed ${seed}. ${world.quest.title}.`);
  say(state, 'Read the cairn (!), then climb. Death ends the run.');
  updateFov(state);
  return state;
}

export function say(state, line) {
  state.log.push(line);
  if (state.log.length > 60) state.log.shift();
}

export function tileAt(state, x, y) {
  const { tiles } = state.world;
  if (y < 0 || y >= tiles.length || x < 0 || x >= tiles[0].length) return '#';
  return tiles[y][x];
}

export function enemyAt(state, x, y) {
  return state.enemies.find((e) => e.hp > 0 && e.x === x && e.y === y) || null;
}

function sightRadius(state) {
  const region = regionAt(state.player.x, state.player.y);
  if (region === 5 && !state.player.gear.has('lantern')) return 2;
  if (state.storm) return 5;
  return 7;
}

/** Line of sight: rock and pines block; the tile itself is always seen. */
export function hasLos(state, ax, ay, bx, by) {
  const steps = Math.max(Math.abs(bx - ax), Math.abs(by - ay));
  for (let i = 1; i < steps; i += 1) {
    const x = Math.round(ax + ((bx - ax) * i) / steps);
    const y = Math.round(ay + ((by - ay) * i) / steps);
    const tile = tileAt(state, x, y);
    if (tile === '#' || tile === 'T' || tile === 'R') return false;
  }
  return true;
}

export function updateFov(state) {
  const { player } = state;
  const radius = sightRadius(state);
  state.visible = new Set();
  for (let y = player.y - radius; y <= player.y + radius; y += 1) {
    for (let x = player.x - radius; x <= player.x + radius; x += 1) {
      const d = Math.max(Math.abs(x - player.x), Math.abs(y - player.y));
      if (d > radius) continue;
      if (d <= 1 || hasLos(state, player.x, player.y, x, y)) {
        const key = `${x},${y}`;
        state.visible.add(key);
        state.explored.add(key);
      }
    }
  }
  state.visitedRegions.add(regionAt(player.x, player.y));
}

function view(state) {
  return {
    tileAt: (x, y) => tileAt(state, x, y),
    player: state.player,
    playerHasLantern: state.player.gear.has('lantern'),
    blocked: (x, y, self) => {
      const tile = tileAt(state, x, y);
      if (tile === '#' || tile === 'R' || tile === '%') return true;
      if (x === state.player.x && y === state.player.y) return true;
      const other = enemyAt(state, x, y);
      return Boolean(other && other !== self);
    },
  };
}

function hurtPlayer(state, amount, cause) {
  const p = state.player;
  let dealt = amount;
  if (p.braced) dealt = Math.max(1, Math.ceil(amount / 2));
  p.hp -= dealt;
  if (p.hp <= 0 && state.phase === 'play') {
    p.hp = 0;
    state.phase = 'dead';
    state.cause = cause;
    say(state, `You die: ${cause}. The mountain keeps the pass.`);
  }
  return dealt;
}

function hurtEnemy(state, enemy, amount, how) {
  enemy.hp -= amount;
  enemy.awake = true;
  const def = KINDS[enemy.kind];
  if (enemy.hp <= 0) {
    state.player.kills += 1;
    say(state, `The ${def.name} falls (${how}).`);
    if (enemy.carrying === 'stone') { state.player.stones += 1; say(state, 'You recover your stone.'); }
    if (enemy.carrying === 'potion') { state.player.potions += 1; say(state, 'You recover your potion.'); }
    if (state.player.kills % 4 === 0) {
      state.player.maxHp += 2;
      state.player.hp = Math.min(state.player.maxHp, state.player.hp + 2);
      say(state, 'Grit: +2 max HP. The climb hardens you.');
    }
    if (enemy.kind === 'beast') settleQuest(state, 'The great beast is dead. The shrine is quiet.');
  } else if (enemy.kind === 'beast' && enemy.hp <= enemy.maxHp / 4 && !state.objectiveDone) {
    enemy.fleeing = 99;
    settleQuest(state, 'Wounded past bearing, the great beast flees the pass!');
  }
  state.enemies = state.enemies.filter((e) => e.hp > 0);
}

function settleQuest(state, line) {
  if (state.objectiveDone) return;
  state.objectiveDone = true;
  say(state, line);
  say(state, state.world.quest.done);
  const events = changePass(state.world);
  for (const event of events) say(state, event);
  state.banner = 'THE PASS HAS CHANGED — rockfall seals the Dark Hollow road; a crack splits the Icefall cliff. Get home to the Foothill Gate.';
  state.storm = true;
  // Fresh wolves drop into the high regions to hunt the road home.
  const rng = state.world.rng;
  for (const region of [7, 6, 6]) {
    const spot = findFloor(state, region, rng);
    if (spot) {
      const wolf = createEnemy('wolf', spot.x, spot.y);
      wolf.awake = true;
      state.enemies.push(wolf);
    }
  }
}

function findFloor(state, region, rng) {
  for (let tries = 0; tries < 300; tries += 1) {
    const x = rng.int(1, 55);
    const y = rng.int(1, 31);
    if (regionAt(x, y) === region && ['.', ','].includes(tileAt(state, x, y)) && !enemyAt(state, x, y)) {
      return { x, y };
    }
  }
  return null;
}

/** Player bump attack, with sentinel armour and stun bonuses. */
function attack(state, enemy, dx, dy) {
  const rng = state.world.rng;
  let dmg = rng.int(3, 5);
  let how = 'your blade';
  if (enemy.kind === 'sentinel') {
    const frontal = dx === -enemy.facing.dx && dy === -enemy.facing.dy;
    if (frontal) { dmg = 1; how = 'a clang off stone armour — strike its side!'; }
    else how = 'a blow into the sentinel\'s flank';
  }
  if (enemy.stunned > 0) { dmg += 3; how = 'a telling blow on the stunned beast'; }
  say(state, `You hit the ${KINDS[enemy.kind].name} for ${dmg} (${how}).`);
  hurtEnemy(state, enemy, dmg, how);
}

/** Terrain the player ends a move on: ice slides, scree slips, caches open. */
function landOn(state, dx, dy) {
  const p = state.player;
  const rng = state.world.rng;
  let tile = tileAt(state, p.x, p.y);
  if (tile === '~' && !p.gear.has('crampons') && !p.braced) {
    // Slide onward until the ice ends or something stops you.
    let slid = 0;
    while (tileAt(state, p.x, p.y) === '~') {
      const nx = p.x + dx;
      const ny = p.y + dy;
      const next = tileAt(state, nx, ny);
      if (next === '#' || next === 'R' || enemyAt(state, nx, ny)) {
        if (slid > 0) {
          const dealt = hurtPlayer(state, 1, 'a fall on the Icefall');
          say(state, `You slide and crash into rock (-${dealt} HP). Crampons would bite here.`);
        }
        break;
      }
      p.x = nx; p.y = ny; slid += 1;
      if (slid > 12) break;
    }
    if (slid > 0 && state.phase === 'play') say(state, 'The ice carries you, out of control.');
    tile = tileAt(state, p.x, p.y);
  }
  if (tile === '^' && !p.gear.has('rope') && rng.chance(0.3)) {
    const dealt = hurtPlayer(state, 1, 'a scree fall');
    say(state, `Scree shifts underfoot (-${dealt} HP). A rope would make this safe.`);
  }
  if (tile === '+') {
    for (const [gear, cache] of Object.entries(state.world.caches)) {
      if (!cache.taken && cache.x === p.x && cache.y === p.y) {
        cache.taken = true;
        p.gear.add(gear);
        state.world.tiles[p.y][p.x] = '.';
        say(state, `Cache opened: ${GEAR[gear].name}. ${GEAR[gear].blurb}`);
      }
    }
  }
  if (tile === '!' && !state.readCairn) {
    state.readCairn = true;
    say(state, state.world.clue);
  }
  if (tile === '*' && !state.objectiveDone) {
    const kind = state.world.quest.kind;
    if (kind === 'relic') settleQuest(state, 'You lift the Sun Relic from the shrine.');
    else if (kind === 'curse') {
      if (p.gear.has('ember')) settleQuest(state, 'Ember-warm hands shatter the curse stone.');
      else {
        const dealt = hurtPlayer(state, 4, 'curse-fire at the shrine');
        say(state, `Curse-fire sears your hands (-${dealt} HP). You need the Ember Charm (region 7).`);
      }
    } else say(state, 'The shrine is the beast\'s lair. Drive it out!');
  }
  if (tile === '>' && state.objectiveDone && state.phase === 'play') {
    state.phase = 'won';
    say(state, 'You step through the Foothill Gate. The pass lets you go — this time.');
  } else if (tile === '>' && !state.objectiveDone) {
    say(state, 'The gate home. Not yet: the quest is unsettled.');
  }
}

/**
 * One player action. Returns true when a turn was spent.
 * action: {type:'move',dx,dy} | {type:'wait'} | {type:'brace'} |
 *         {type:'throw'} | {type:'potion'}
 */
export function act(state, action) {
  if (state.phase === 'title') { state.phase = 'play'; return false; }
  if (state.phase !== 'play') return false;
  const p = state.player;
  const wasBraced = p.braced;
  p.braced = false;

  if (action.type === 'move') {
    const nx = p.x + action.dx;
    const ny = p.y + action.dy;
    const foe = enemyAt(state, nx, ny);
    if (foe) attack(state, foe, action.dx, action.dy);
    else {
      const tile = tileAt(state, nx, ny);
      if (tile === '#' || tile === 'R') { say(state, tile === 'R' ? 'Rubble blocks the way.' : 'Solid rock.'); p.braced = wasBraced; return false; }
      if (tile === '%' && !p.gear.has('rope')) { say(state, 'A chasm. Without rope & pitons (region 4) there is no crossing here.'); p.braced = wasBraced; return false; }
      if (tile === '%') say(state, 'You cross on your rope, hand over hand.');
      p.x = nx; p.y = ny;
      landOn(state, action.dx, action.dy);
    }
  } else if (action.type === 'brace') {
    p.braced = true;
    say(state, 'You brace: half damage, no knockback, no sliding, until you move.');
  } else if (action.type === 'wait') {
    say(state, 'You hold still and listen to the mountain.');
  } else if (action.type === 'potion') {
    if (p.potions <= 0) { say(state, 'No potions left.'); return false; }
    if (p.hp >= p.maxHp) { say(state, 'Already at full strength.'); return false; }
    p.potions -= 1;
    p.hp = Math.min(p.maxHp, p.hp + 8);
    say(state, `You drink a potion (+8 HP, ${p.potions} left).`);
  } else if (action.type === 'throw') {
    if (p.stones <= 0) { say(state, 'No stones left to throw.'); return false; }
    const target = nearestVisibleEnemy(state, 5);
    if (!target) { say(state, 'No enemy in sight within throwing range.'); return false; }
    p.stones -= 1;
    if (target.kind === 'hexer' && target.intent?.type === 'cast') {
      target.intent = null;
      target.cooldown = 2;
      say(state, 'Your stone cracks the hexer\'s focus — the curse fizzles!');
      hurtEnemy(state, target, 1, 'a thrown stone');
    } else if (target.kind === 'wolf') {
      target.distracted = { x: target.x + Math.sign(target.x - p.x) * 2, y: target.y + Math.sign(target.y - p.y) * 2, turns: 2 };
      say(state, 'The wolf breaks off to chase your stone.');
      hurtEnemy(state, target, 1, 'a thrown stone');
    } else {
      say(state, `Your stone strikes the ${KINDS[target.kind].name} for 2.`);
      hurtEnemy(state, target, 2, 'a thrown stone');
    }
  } else {
    return false;
  }

  if (state.phase === 'play') enemyPhase(state);
  if (state.phase === 'play') hazardPhase(state);
  state.turn += 1;
  updateFov(state);
  return true;
}

export function nearestVisibleEnemy(state, range) {
  const p = state.player;
  let best = null;
  let bestDist = Infinity;
  for (const e of state.enemies) {
    const d = Math.max(Math.abs(e.x - p.x), Math.abs(e.y - p.y));
    if (d <= range && d < bestDist && state.visible.has(`${e.x},${e.y}`)) {
      best = e; bestDist = d;
    }
  }
  return best;
}

function hazardPhase(state) {
  const p = state.player;
  // Curse braziers burn anyone close without the ember charm.
  if (!p.gear.has('ember')) {
    for (const b of state.world.braziers) {
      if (Math.max(Math.abs(b.x - p.x), Math.abs(b.y - p.y)) <= 1) {
        const dealt = hurtPlayer(state, 1, 'curse-fire');
        say(state, `Curse-fire licks at you (-${dealt} HP). The Ember Charm would ward this.`);
        break;
      }
    }
  }
  // Summit cold without the charm.
  const region = regionAt(p.x, p.y);
  if (region >= 8 && !p.gear.has('ember') && state.turn % 6 === 5) {
    const dealt = hurtPlayer(state, 1, 'the summit cold');
    say(state, `The summit cold bites (-${dealt} HP).`);
  }
}

function enemyPhase(state) {
  const p = state.player;
  const v = view(state);
  const rng = state.world.rng;
  for (const enemy of [...state.enemies]) {
    if (state.phase !== 'play') break;
    if (enemy.hp <= 0) continue;
    const def = KINDS[enemy.kind];
    const d = Math.max(Math.abs(enemy.x - p.x), Math.abs(enemy.y - p.y));
    if (d <= def.sight && hasLos(state, enemy.x, enemy.y, p.x, p.y)) enemy.awake = true;
    if (!enemy.awake && !enemy.intent) continue;
    if (enemy.stunned > 0) { enemy.stunned -= 1; continue; }
    if (enemy.cooldown > 0) enemy.cooldown -= 1;

    // Resolve telegraphed intents first: the player had a turn to answer.
    if (enemy.intent?.type === 'charge') {
      const { dx, dy } = enemy.intent;
      enemy.intent = null;
      enemy.cooldown = 2;
      let hitRock = false;
      for (let i = 0; i < 6; i += 1) {
        const nx = enemy.x + dx;
        const ny = enemy.y + dy;
        if (nx === p.x && ny === p.y) {
          const dealt = hurtPlayer(state, def.dmg, 'an ibex charge');
          say(state, p.braced
            ? `The ibex slams your braced stance (-${dealt} HP). You hold.`
            : `The ibex charge bowls you over (-${dealt} HP)! Sidestep or brace next time.`);
          if (!p.braced) {
            const kx = p.x + dx; const ky = p.y + dy;
            const kt = tileAt(state, kx, ky);
            if (kt !== '#' && kt !== 'R' && kt !== '%' && !enemyAt(state, kx, ky)) { p.x = kx; p.y = ky; landOn(state, dx, dy); }
          }
          break;
        }
        const tile = tileAt(state, nx, ny);
        if (tile === '#' || tile === 'R' || enemyAt(state, nx, ny)) { hitRock = true; break; }
        enemy.x = nx; enemy.y = ny;
      }
      if (hitRock) {
        enemy.stunned = 2;
        say(state, 'The ibex crashes into rock and stands stunned. Strike now (+3)!');
      }
      continue;
    }
    if (enemy.intent?.type === 'cast') {
      enemy.intent = null;
      enemy.cooldown = 2;
      if (hasLos(state, enemy.x, enemy.y, p.x, p.y) && d <= 7) {
        const dealt = hurtPlayer(state, def.dmg, 'a curse bolt');
        say(state, `A curse bolt strikes you (-${dealt} HP). Pines break its line.`);
      } else {
        say(state, 'The curse bolt shatters on stone where you stood.');
      }
      continue;
    }

    if (enemy.fleeing > 0) {
      enemy.fleeing -= 1;
      stepToward(enemy, p, v, true);
      if (enemy.kind === 'beast' && (enemy.x <= 1 || enemy.y <= 1 || enemy.x >= 55 || enemy.y >= 31)) {
        enemy.hp = 0;
        state.enemies = state.enemies.filter((e) => e.hp > 0);
      }
      continue;
    }
    if (enemy.distracted) {
      enemy.distracted.turns -= 1;
      stepToward(enemy, enemy.distracted, v);
      if (enemy.distracted.turns <= 0) enemy.distracted = null;
      continue;
    }

    const adjacent = d <= 1;
    switch (enemy.kind) {
      case 'wolf': {
        if (adjacent) {
          const flankers = state.enemies.filter((e) => e !== enemy && e.kind === 'wolf'
            && Math.max(Math.abs(e.x - p.x), Math.abs(e.y - p.y)) <= 1).length;
          const dmg = def.dmg + (flankers > 0 ? 2 : 0);
          const dealt = hurtPlayer(state, dmg, 'wolves');
          say(state, flankers > 0
            ? `The wolf lunges while its packmate flanks you (-${dealt} HP)!`
            : `The wolf snaps at you (-${dealt} HP).`);
        } else stepToward(enemy, p, v);
        break;
      }
      case 'ibex': {
        const line = enemy.cooldown === 0 ? chargeLine(enemy, p, v) : null;
        if (line && !adjacent) {
          enemy.intent = { type: 'charge', dx: line.dx, dy: line.dy };
          enemy.facing = { dx: line.dx, dy: line.dy };
          say(state, 'The ibex paws the ground, lining up a charge — sidestep, brace [b], or throw [f]!');
        } else if (adjacent) {
          const dealt = hurtPlayer(state, 3, 'an ibex butt');
          say(state, `The ibex butts you (-${dealt} HP).`);
        } else if (rng.chance(0.7)) stepToward(enemy, p, v);
        break;
      }
      case 'raven': {
        if (adjacent && !enemy.carrying && (p.stones > 0 || p.potions > 0)) {
          if (p.potions > 0 && rng.chance(0.5)) { p.potions -= 1; enemy.carrying = 'potion'; say(state, 'A raven snatches a potion from your pack!'); }
          else { p.stones -= 1; enemy.carrying = 'stone'; say(state, 'A raven snatches a throwing stone!'); }
          enemy.fleeing = 3;
        } else if (adjacent) {
          const dealt = hurtPlayer(state, 1, 'a raven\'s beak');
          say(state, `The raven pecks you (-${dealt} HP).`);
        } else stepToward(enemy, p, v);
        break;
      }
      case 'hexer': {
        if (d <= 6 && d >= 2 && enemy.cooldown === 0 && hasLos(state, enemy.x, enemy.y, p.x, p.y)) {
          enemy.intent = { type: 'cast' };
          say(state, 'The hexer raises both hands — a curse is coming. Break sight, throw [f], or brace [b]!');
        } else if (d < 3) stepToward(enemy, p, v, true);
        else if (d > 5) stepToward(enemy, p, v);
        break;
      }
      case 'sentinel': {
        if (adjacent) {
          const dealt = hurtPlayer(state, def.dmg, 'the sentinel\'s stone fist');
          say(state, `The sentinel's fist falls (-${dealt} HP).`);
        } else if (state.turn % 2 === 0) stepToward(enemy, p, v);
        break;
      }
      case 'beast': {
        if (adjacent) {
          const dealt = hurtPlayer(state, def.dmg, 'the great beast');
          say(state, `The great beast mauls you (-${dealt} HP)!`);
        } else if (!(p.gear.has('lantern') && d <= 3 && rng.chance(0.5))) {
          stepToward(enemy, p, v);
        } else say(state, 'The beast shies from your lantern light.');
        break;
      }
      default: break;
    }
  }
}

/** Visible threats for the encounter panel, nearest first. */
export function threats(state) {
  const p = state.player;
  return state.enemies
    .filter((e) => state.visible.has(`${e.x},${e.y}`))
    .map((e) => ({ enemy: e, dist: Math.max(Math.abs(e.x - p.x), Math.abs(e.y - p.y)) }))
    .filter((t) => t.dist <= 7)
    .sort((a, b) => a.dist - b.dist);
}

export function outcome(state) {
  const p = state.player;
  const gearCount = p.gear.size;
  if (state.phase === 'won') {
    return {
      title: 'THE PASS LETS YOU GO',
      lines: [
        `${state.world.quest.title} — settled, and home again.`,
        `Turns ${state.turn} · Kills ${p.kills} · Regions seen ${state.visitedRegions.size}/9 · Gear ${gearCount}/4 · HP left ${p.hp}/${p.maxHp}`,
        `Seed ${state.seed}. Press R for a new seed, or share ?seed=${state.seed} to replay this pass.`,
      ],
    };
  }
  return {
    title: 'THE MOUNTAIN KEEPS YOU',
    lines: [
      `Cause of death: ${state.cause || 'the pass itself'}.`,
      `${state.objectiveDone ? 'The quest was settled, but the road home claimed you.' : 'The quest died with you.'}`,
      `Turns ${state.turn} · Kills ${p.kills} · Regions seen ${state.visitedRegions.size}/9 · Gear ${gearCount}/4`,
      `Seed ${state.seed}. Press R to try a new pass.`,
    ],
  };
}
