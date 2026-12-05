// Astral Survey — hand-in program (entrypoint).
// Copies game/ and screenshots/ from this repository into the output
// directory and writes /output/dossier.json with buildDossier from the
// kit's vendored library. Runs on Node 22+ with no install and no network.
//
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const REPO_ROOT = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = process.env.MAKEFUN_OUTPUT_DIR || '/output';

const DOSSIER_CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
};

function copyTreeSorted(srcDir: string, destDir: string): number {
  mkdirSync(destDir, { recursive: true });
  let count = 0;
  const entries = readdirSync(srcDir).sort();
  for (const name of entries) {
    const src = join(srcDir, name);
    const dest = join(destDir, name);
    const stat = statSync(src);
    if (stat.isDirectory()) {
      count += copyTreeSorted(src, dest);
    } else if (stat.isFile()) {
      cpSync(src, dest);
      count += 1;
    }
  }
  return count;
}

function main(): void {
  const gameDir = join(REPO_ROOT, 'game');
  const shotsDir = join(REPO_ROOT, 'screenshots');
  if (!existsSync(gameDir)) throw new Error(`no game/ directory in ${REPO_ROOT}`);
  if (!existsSync(shotsDir)) throw new Error(`no screenshots/ directory in ${REPO_ROOT}`);

  // Start from a clean output directory so both runs write the same bytes.
  rmSync(OUT_DIR, { recursive: true, force: true });
  mkdirSync(OUT_DIR, { recursive: true });

  const gameFiles = copyTreeSorted(gameDir, join(OUT_DIR, 'game'));
  const shotFiles = copyTreeSorted(shotsDir, join(OUT_DIR, 'screenshots'));

  const dossier = buildDossier(OUT_DIR, DOSSIER_CAPS);
  writeFileSync(join(OUT_DIR, 'dossier.json'), dossier);

  console.log(`astral-survey: copied ${gameFiles} game files, ${shotFiles} screenshots`);
  console.log(`astral-survey: dossier.json ${dossier.length} bytes -> ${OUT_DIR}`);
}

main();
