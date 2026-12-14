// The pass's inhabitants. Every kind fights differently, so an ordinary
// encounter is a choice: sidestep the ibex charge or brace for it, break the
// hexer's line of sight behind pines, keep wolves from flanking, strike the
// sentinel from the side, guard your pack from ravens.

export const KINDS = {
  wolf: {
    glyph: 'w', name: 'Pass Wolf', hp: 6, dmg: 2, sight: 7,
    note: 'Pack hunter: +2 damage while another wolf flanks you. Fears lantern light; chases thrown stones.',
  },
  ibex: {
    glyph: 'i', name: 'Cliff Ibex', hp: 9, dmg: 5, sight: 6,
    note: 'Telegraphs a straight charge. Sidestep it into rock to stun it, or brace to take the hit.',
  },
  raven: {
    glyph: 'r', name: 'Thief Raven', hp: 4, dmg: 1, sight: 8,
    note: 'Steals a stone or potion, then flees. Kill it to get your gear back.',
  },
  hexer: {
    glyph: 'h', name: 'Curse Hexer', hp: 7, dmg: 3, sight: 7,
    note: 'Charges a curse bolt for one turn. Break line of sight, throw a stone, or brace.',
  },
  sentinel: {
    glyph: 'S', name: 'Stone Sentinel', hp: 16, dmg: 5, sight: 5,
    note: 'Armoured from the front (1 damage), soft from the side and back. Moves every other turn.',
  },
  beast: {
    glyph: 'B', name: 'The Great Beast', hp: 26, dmg: 6, sight: 9,
    note: 'The quest beast. Wound it below a quarter of its strength and it flees the pass.',
  },
};

let nextId = 1;

export function createEnemy(kind, x, y) {
  const def = KINDS[kind];
  return {
    id: nextId++, kind, x, y,
    hp: def.hp, maxHp: def.hp,
    facing: { dx: -1, dy: 0 },
    intent: null,        // {type:'charge',dx,dy} | {type:'cast'} | null
    cooldown: 0,
    stunned: 0,
    fleeing: 0,
    distracted: null,    // {x,y,turns} a thrown stone to chase
    carrying: null,      // stolen 'stone' | 'potion'
    awake: false,
  };
}

export function resetEnemyIds() {
  nextId = 1;
}

const dist = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

/**
 * One greedy step toward (or away from) a target. `view` is supplied by the
 * game: tileAt(x,y), blocked(x,y,enemy), and the player's position/gear.
 * Returns true if the enemy moved.
 */
export function stepToward(enemy, target, view, away = false) {
  const options = [];
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      if (dx === 0 && dy === 0) continue;
      const x = enemy.x + dx;
      const y = enemy.y + dy;
      if (view.blocked(x, y, enemy)) continue;
      const tile = view.tileAt(x, y);
      let score = dist({ x, y }, target) * 10;
      if (away) score = -score;
      if (tile === '~') score += 6;          // beasts dislike ice
      if (tile === '^') score += 2;          // scree is slow going
      if (tile === 'T') score -= 1;          // cover is nice
      if (enemy.kind === 'wolf' && view.playerHasLantern) {
        const d = dist({ x, y }, view.player);
        if (d <= 2) score += 25;             // lantern light holds wolves off
      }
      options.push({ x, y, dx, dy, score });
    }
  }
  if (!options.length) return false;
  options.sort((a, b) => a.score - b.score);
  const best = options[0];
  const current = dist(enemy, target) * 10 * (away ? -1 : 1);
  if (!away && best.score >= current + 10) return false; // no progress, hold
  enemy.x = best.x;
  enemy.y = best.y;
  enemy.facing = { dx: best.dx, dy: best.dy };
  return true;
}

/** Is the player in a straight line (row, column or diagonal) from the ibex? */
export function chargeLine(enemy, player, view) {
  const dx = Math.sign(player.x - enemy.x);
  const dy = Math.sign(player.y - enemy.y);
  const adx = Math.abs(player.x - enemy.x);
  const ady = Math.abs(player.y - enemy.y);
  if (!(dx === 0 || dy === 0 || adx === ady)) return null;
  const steps = Math.max(adx, ady);
  if (steps < 2 || steps > 5) return null;
  for (let i = 1; i < steps; i += 1) {
    const tile = view.tileAt(enemy.x + dx * i, enemy.y + dy * i);
    if (tile === '#' || tile === 'R' || tile === '%') return null;
  }
  return { dx, dy, steps };
}

/** Tiles an ibex charge will cross, for rendering the telegraph. */
export function chargeTiles(enemy, view) {
  if (!enemy.intent || enemy.intent.type !== 'charge') return [];
  const { dx, dy } = enemy.intent;
  const tiles = [];
  for (let i = 1; i <= 6; i += 1) {
    const x = enemy.x + dx * i;
    const y = enemy.y + dy * i;
    const tile = view.tileAt(x, y);
    if (tile === '#' || tile === 'R') break;
    tiles.push({ x, y });
    if (x === view.player.x && y === view.player.y) break;
  }
  return tiles;
}
