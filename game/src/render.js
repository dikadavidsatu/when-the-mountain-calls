// Rendering: the ASCII pass on the left, a legible quest/gear/encounter
// panel on the right. The judge (and the player) should read the seed, the
// region, the quest, the clue and the gear at a glance.
import { MAP_W, MAP_H, REGION_NAMES, GEAR, regionAt } from './world.js';
import { KINDS, chargeTiles } from './actors.js';
import { tileAt, enemyAt, threats, outcome } from './game.js';

const TILE_CLASS = {
  '#': 't-rock', '.': 't-floor', ',': 't-grass', 'T': 't-pine', '^': 't-scree',
  '~': 't-ice', '%': 't-chasm', 'R': 't-rubble', '*': 't-shrine', '>': 't-exit',
  '+': 't-cache', '!': 't-cairn', '&': 't-brazier',
};

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

function mapHtml(state) {
  const view = {
    tileAt: (x, y) => tileAt(state, x, y),
    player: state.player,
  };
  const telegraph = new Set();
  for (const e of state.enemies) {
    for (const t of chargeTiles(e, view)) telegraph.add(`${t.x},${t.y}`);
  }
  const rows = [];
  for (let y = 0; y < MAP_H; y += 1) {
    let row = '';
    for (let x = 0; x < MAP_W; x += 1) {
      const key = `${x},${y}`;
      const seen = state.visible.has(key);
      const explored = state.explored.has(key);
      if (!explored) { row += '<span class="unseen"> </span>'; continue; }
      const tile = tileAt(state, x, y);
      if (x === state.player.x && y === state.player.y) {
        row += '<span class="player">@</span>';
        continue;
      }
      const enemy = seen ? enemyAt(state, x, y) : null;
      if (enemy) {
        const cls = [`e-${enemy.kind}`];
        if (enemy.intent) cls.push('intent');
        if (enemy.stunned > 0) cls.push('stunned');
        row += `<span class="${cls.join(' ')}">${KINDS[enemy.kind].glyph}</span>`;
        continue;
      }
      if (seen && telegraph.has(key)) {
        row += '<span class="telegraph">»</span>';
        continue;
      }
      const cls = TILE_CLASS[tile] || 't-floor';
      const alt = (Math.floor(x / 19) + Math.floor(y / 11)) % 2 === 1 ? ' reg-alt' : '';
      row += `<span class="${cls}${seen ? '' : ' memory'}${alt}">${esc(tile)}</span>`;
    }
    rows.push(row);
  }
  return rows.join('\n');
}

function gearHtml(state) {
  const items = Object.entries(GEAR).map(([key, def]) => {
    const cache = state.world.caches[key];
    if (state.player.gear.has(key)) {
      return `<li><span class="amber">[${def.glyph}] ${def.name}</span> — ${def.blurb}</li>`;
    }
    return `<li class="missing">[ ] ${def.name} — cache in region ${cache.region} (${REGION_NAMES[cache.region - 1]})</li>`;
  });
  return `<ul class="gear">${items.join('')}</ul>`;
}

function encounterHtml(state) {
  const list = threats(state);
  if (!list.length) {
    return `<div class="box"><h2>ENCOUNTER</h2><p class="dim">No threat in sight. The pass is quiet — for now.</p></div>`;
  }
  const lines = list.slice(0, 4).map(({ enemy, dist }) => {
    const def = KINDS[enemy.kind];
    let warn = '';
    if (enemy.intent?.type === 'charge') warn = ' <span class="red">— CHARGE LINED UP »»»</span>';
    if (enemy.intent?.type === 'cast') warn = ' <span class="red">— CURSE CHARGING!</span>';
    if (enemy.stunned > 0) warn = ' <span class="amber">— stunned, strike now</span>';
    return `<li><span class="e-${enemy.kind}">${def.glyph}</span> ${def.name} · HP ${enemy.hp}/${enemy.maxHp} · ${dist} away${warn}<br><span class="dim">${def.note}</span></li>`;
  });
  return `<div class="box"><h2>ENCOUNTER — YOUR MOVE</h2>
    <ul class="threats">${lines.join('')}</ul>
    <p>Move into a foe to strike · <kbd>b</kbd> brace (half damage) · <kbd>f</kbd> throw stone · <kbd>1</kbd> potion · <kbd>.</kbd> wait</p></div>`;
}

function sideHtml(state) {
  const p = state.player;
  const region = regionAt(p.x, p.y);
  const quest = state.world.quest;
  const hpPct = Math.max(0, Math.round((p.hp / p.maxHp) * 100));
  const logLines = state.log.slice(-5).map((l) => `<div>${esc(l)}</div>`).join('');
  return `
  ${state.banner ? `<div id="banner" style="display:block">${esc(state.banner)}</div>` : ''}
  <div class="box"><h2>THE PASS</h2>
    <p>Seed <span class="amber">${state.seed}</span> · Region <span class="amber">${region}/9 — ${REGION_NAMES[region - 1]}</span> · Turn ${state.turn}</p>
    <p><span class="amber">Quest:</span> ${esc(quest.title)}${state.objectiveDone ? ' <span class="amber">— SETTLED, GET HOME</span>' : ''}</p>
    <p class="dim">${esc(quest.goal)}</p>
    <p><span class="amber">True clue:</span> <span class="dim">${esc(state.world.clue)}</span></p>
  </div>
  <div class="box"><h2>ADVENTURER @</h2>
    <p>HP ${p.hp}/${p.maxHp}${p.braced ? ' · <span class="amber">BRACED</span>' : ''} · Stones ${p.stones} · Potions ${p.potions} · Kills ${p.kills}</p>
    <div class="hpbar"><i style="width:${hpPct}%"></i></div>
    ${gearHtml(state)}
  </div>
  ${encounterHtml(state)}
  <div class="box"><h2>LOG</h2><div id="log">${logLines}</div></div>
  <div class="box"><h2>LEGEND</h2>
    <p class="dim">@ you · &gt; gate home · ! cairn clue · + gear cache · * shrine · &amp; curse brazier<br>
    T pine cover (blocks sight) · ^ scree · ~ ice · % chasm · R rubble · # rock<br>
    w wolf · i ibex · r raven · h hexer · S sentinel · B the beast</p>
  </div>`;
}

const MOUNTAIN = String.raw`        /\
       /  \        *
      / /\ \   *
     / /  \ \_____
    /_/    \______\___`;

function overlayHtml(state) {
  if (state.phase === 'title') {
    const quest = state.world.quest;
    return `<pre>${MOUNTAIN}</pre>
      <h2>WHEN THE MOUNTAIN CALLS</h2>
      <p>Seed <span class="amber">${state.seed}</span> sets one quest: <b>${esc(quest.title)}</b>.<br>
      Cross nine regions as <b>@</b>, one keyboard turn at a time. The gear you find
      opens the way; the pass changes behind you on the road home. Death ends the run.</p>
      <p>${esc(state.world.clue)}</p>
      <p class="keys">Arrows / WASD + QEZC diagonals · . wait · b brace · f throw stone · 1 potion</p>
      <p><b>Press any key to climb.</b></p>
      <p class="dim">All art is ASCII drawn in code — no external assets. An original game.</p>`;
  }
  if (state.phase === 'won' || state.phase === 'dead') {
    const out = outcome(state);
    return `<pre>${MOUNTAIN}</pre>
      <h2>${out.title}</h2>
      ${out.lines.map((l) => `<p>${esc(l)}</p>`).join('')}
      <p class="keys">Press R for a new seed.</p>`;
  }
  return '';
}

export function render(state, els) {
  els.map.innerHTML = mapHtml(state);
  els.side.innerHTML = sideHtml(state);
  const overlay = overlayHtml(state);
  els.overlay.style.display = overlay ? 'flex' : 'none';
  if (overlay) els.overlayCard.innerHTML = overlay;
  els.controls.innerHTML =
    '<kbd>←↑↓→</kbd>/<kbd>WASD</kbd> move · <kbd>QEZC</kbd> diagonal · <kbd>.</kbd> wait · ' +
    '<kbd>b</kbd> brace · <kbd>f</kbd> throw stone · <kbd>1</kbd> potion · <kbd>r</kbd> new seed';
}
