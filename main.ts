// When the Mountain Calls — hand-in program (Node 22, standard library only).
//
// The game itself is the static site under game/ (open game/index.html in a
// desktop browser; it makes no network request). This program copies game/
// and screenshots/ beside it into /output and writes /output/dossier.json
// with make.fun's vendored game library, exactly as the gate rebuilds it.
//
// Local check:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Play locally: node serve.ts   (then open http://localhost:8080)

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The gate's caps: dossier source text, screenshot count/size, game tree size.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  console.log(`handed in: game/ + screenshots/ + dossier.json (${dossier.length} bytes) -> ${out}`);
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`dossier refused: ${err.message}`);
    console.error('fix the named file, then run again: mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts');
    process.exitCode = 1;
  } else {
    throw err;
  }
}
