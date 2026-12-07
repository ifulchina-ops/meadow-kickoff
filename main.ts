// Meadow Kickoff — entry program (Node 22, standard library only).
//
// The game itself is the static site under game/ (game/index.html plus its ES modules, no build
// step and no network request). This program hands the entry in: it copies game/ and
// screenshots/ from beside this file into /output and writes /output/dossier.json with
// buildDossier from the kit's vendored library, which is the summary the judge reads.
//
// Play it locally:  node serve.ts        then open http://localhost:8080
// Hand it in:       mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output. Both grader runs write the
// same bytes: the copy and the dossier depend only on the files beside this one.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps for this bounty. text_max_bytes shapes the dossier text; the rest mirror
// the gate's limits (at most 4 screenshots of 256 KiB, game/ within 993 entries and 48 MiB,
// every game/ path within 1000 bytes) so a local run refuses what the gate would refuse.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyIntoOutput(name: string): void {
  const from = join(here, name);
  if (!existsSync(from)) {
    throw new Error(`main.ts: ${name}/ is missing beside main.ts, so there is nothing to hand in`);
  }
  cpSync(from, join(out, name), { recursive: true });
}

mkdirSync(out, { recursive: true });
copyIntoOutput('game');
copyIntoOutput('screenshots');

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  const dossierBytes = Buffer.byteLength(dossier);
  console.log(`main.ts: wrote dossier.json (${dossierBytes.toLocaleString('en-US')} bytes) from game/ and screenshots/`);
  console.log(`main.ts: output holds game/, screenshots/ and dossier.json under ${out}`);
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`main.ts: no dossier.json written: ${err.message}`);
    console.error('main.ts: fix the named cap, then run again (the grader keeps its own run output, so this local run is where refusals show)');
    process.exitCode = 1;
  } else {
    throw err;
  }
}
