# When the Mountain Calls — the ASCII roguelike

[![make.fun](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890.svg)](https://make.fun/c/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![rank](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/dikadavidsatu/when-the-mountain-calls/rank.svg)](https://make.fun/c/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![reward](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/dikadavidsatu/when-the-mountain-calls/reward.svg)](https://make.fun/c/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)

An original desktop-browser roguelike drawn in ASCII. One adventurer (`@`)
crosses a seeded mountain pass of **nine connected regions**, one keyboard
turn at a time. Each seed sets exactly one quest — recover the Sun Relic,
break the pass curse, or drive out the great beast — and a true clue on the
cairn names where the gear lies. The gear you find gates the danger ahead:
a storm lantern for the Dark Hollow, iron crampons for the Icefall, rope &
pitons for the chasm and the scree, an ember charm for curse-fire. Settle
the quest and the pass changes behind you: rockfall seals the road you came
by, a crack opens a new way down, and wolves hunt the road home. Death ends
the run, and the run reports its outcome.

## The tactical choice in an ordinary encounter

Every inhabitant fights differently, and each telegraphs its intent:

- **Cliff ibex** lines up a straight charge (`»»»` on the map). Sidestep it
  into rock to stun it for +3 damage, brace to halve the hit, or throw a
  stone to break its nerve.
- **Pass wolves** flank for +2 damage, fear lantern light, and chase thrown
  stones — spend a stone to break the pack.
- **Curse hexers** charge a bolt for one turn; pine cover breaks their line
  of sight, a stone interrupts, a brace halves.
- **Thief ravens** steal a stone or potion and flee; kill them to recover it.
- **Stone sentinels** are armoured from the front (1 damage) and soft from
  the flank — positioning is the weapon.

Terrain is a decision too: ice slides you out of control without crampons,
scree slips without rope, pines are cover, and the chasm only opens to rope.

## Play

Open `game/index.html` in a desktop browser (no network, no build step), or:

```sh
node serve.ts          # http://localhost:8080/?seed=6
```

- Move: arrows / WASD, diagonals QEZC (or HJKL + YU)
- `.` wait · `b` brace · `f` throw stone · `1` potion · `r` new seed
- Any seed replays exactly: `?seed=<n>`

## Layout

- `game/` — the game as static files (`index.html` + ES modules in `src/`,
  one job each: `rng`, `world`, `actors`, `game`, `render`, `input`,
  `shots`, `main`)
- `main.ts` — hand-in program: copies `game/` + `screenshots/` to `/output`
  and writes `dossier.json` with the vendored make.fun library
- `serve.ts` — tiny local static server for playtesting
- `shots.json` — the four screenshot scenes (`?shot=cover|encounter|return|end`)

All art is ASCII drawn in code; no external assets are used. An original
game, not a fork or port of any existing roguelike.
