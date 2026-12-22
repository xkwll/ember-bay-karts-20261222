import { buildDossier } from './vendor/makefun-game.ts';
import { writeFileSync, mkdirSync, cpSync, existsSync } from 'node:fs';
const out = process.env.MAKEFUN_OUTPUT_DIR || '/output';
mkdirSync(out, { recursive: true });
if (existsSync('game')) cpSync('game', out + '/game', { recursive: true });
if (existsSync('screenshots')) cpSync('screenshots', out + '/screenshots', { recursive: true });
writeFileSync(out + '/dossier.json', buildDossier(out, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
}));
