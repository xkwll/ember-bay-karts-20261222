// Ember Bay Karts — dossier packager.
// Stages the playable tree plus its cover shots into the output folder,
// then asks the vendored builder to seal everything into dossier.json.

import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = dirname(fileURLToPath(import.meta.url));
const destination = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The bounty gate, spelled out as literals so a reviewer sees every ceiling.
const gate = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
};

mkdirSync(destination, { recursive: true });

for (const folder of ['game', 'screenshots']) {
  cpSync(join(here, folder), join(destination, folder), { recursive: true });
}

const sealed = buildDossier(here, gate);
writeFileSync(join(destination, 'dossier.json'), sealed);

console.log(`dossier.json written (${sealed.length} bytes) -> ${destination}`);
