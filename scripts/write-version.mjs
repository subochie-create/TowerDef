/**
 * Post-build step:
 *  - writes dist/version.json from package.json so the running game can
 *    detect that a newer build was deployed (MainMenuScene.checkForUpdate)
 *  - stamps dist/sw.js (template lives in public/): injects the app version
 *    and a precache list of every emitted file (minus the SW and
 *    version.json) so the game is fully playable offline after first visit
 *
 * Runs as part of `npm run build`.
 */
import { readFileSync, writeFileSync, mkdirSync, readdirSync, lstatSync } from 'node:fs';
import { join } from 'node:path';

const pkg = JSON.parse(readFileSync('./package.json', 'utf8'));
mkdirSync('dist', { recursive: true });
writeFileSync('dist/version.json', JSON.stringify({ version: pkg.version }));
console.log(`version.json → ${pkg.version}`);

const SKIP = new Set(['sw.js', 'version.json']);
const files = [];
(function walk(dir, prefix) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    // lstat: a directory symlink inside dist would otherwise recurse (or
    // escape it), and a file symlink would stamp a precache entry that 404s
    if (lstatSync(p).isDirectory()) walk(p, `${prefix}${name}/`);
    // source maps and placeholders earn their keep nowhere offline
    else if (!SKIP.has(name) && !name.endsWith('.map') && name !== '.gitkeep') {
      files.push(`./${prefix}${name}`);
    }
  }
})('dist', '');

const swPath = 'dist/sw.js';
const sw = readFileSync(swPath, 'utf8')
  // function form: replacement strings containing $& / $' would corrupt JSON
  .replaceAll('__BUILD_VERSION__', () => pkg.version)
  .replaceAll('__PRECACHE__', () => JSON.stringify(files));
writeFileSync(swPath, sw);
console.log(`sw.js stamped → ${pkg.version} (${files.length} precache entries)`);