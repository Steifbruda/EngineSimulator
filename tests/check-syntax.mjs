// Syntaxprüfung aller eigenen Skripte (Module und klassische Skripte)
import { readdirSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { ROOT } from './helpers.mjs';

let failed = false;
for (const [dir, type] of [['js', 'commonjs'], ['js/engine3d', 'module'], ['tests', 'module']]) {
  for (const file of readdirSync(new URL(dir, ROOT)).filter((f) => /\.m?js$/.test(f))) {
    const input = readFileSync(new URL(`${dir}/${file}`, ROOT));
    const run = spawnSync(process.execPath, ['--check', `--input-type=${type}`, '-'], { input });
    if (run.status !== 0) {
      failed = true;
      console.error(`${dir}/${file}\n${run.stderr}`);
    }
  }
}
process.exit(failed ? 1 : 0);
