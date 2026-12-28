// Regroupe le code TypeScript en un seul fichier lisible par Apps Script.
import { build } from 'esbuild';
import { copyFileSync, readFileSync, rmSync } from 'node:fs';

const source = readFileSync('apps-script/src/main.ts', 'utf8');
// Apps Script ne voit que les fonctions globales : une par fonction exportée.
const noms = [...source.matchAll(/^export function (\w+)/gm)].map((m) => m[1]);

rmSync('apps-script/dist', { recursive: true, force: true });
await build({
  entryPoints: ['apps-script/src/main.ts'],
  outfile: 'apps-script/dist/Code.js',
  bundle: true,
  format: 'iife',
  globalName: 'RandoApi',
  target: 'es2020',
  charset: 'utf8',
  banner: { js: '// Fichier généré par « npm run build:api ». Ne pas modifier ici.' },
  footer: { js: noms.map((n) => `function ${n}(e) { return RandoApi.${n}(e); }`).join('\n') },
});
copyFileSync('apps-script/appsscript.json', 'apps-script/dist/appsscript.json');
console.log(`apps-script/dist prêt : ${noms.join(', ')}`);
