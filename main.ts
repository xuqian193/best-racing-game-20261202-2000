// COPPERLINE RIDGE GP — submission program.
// Copies game/ and screenshots/ from this repository into the output
// directory and writes /output/dossier.json with buildDossier from
// vendor/makefun-game.ts. Node 22 standard library only.
//
// Safety: only the game/ and screenshots/ SUBDIRECTORIES inside the output
// directory are ever removed — never the output directory itself (the
// grader's /output is a mount point owned by someone else).
import { cp, mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

async function main() {
  await mkdir(outDir, { recursive: true });
  // Only ever remove the two subdirectories we own inside the output dir.
  await rm(join(outDir, 'game'), { recursive: true, force: true });
  await rm(join(outDir, 'screenshots'), { recursive: true, force: true });
  await cp(join(repoRoot, 'game'), join(outDir, 'game'), { recursive: true });
  await cp(join(repoRoot, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });
  const dossier = await buildDossier(outDir, { text_max_bytes: 163840 });
  await writeFile(join(outDir, 'dossier.json'), dossier);
  console.log('dossier written: ' + dossier.length + ' bytes');
}

main().catch((err) => {
  console.error('main.ts failed:');
  console.error(err);
  process.exit(1);
});
