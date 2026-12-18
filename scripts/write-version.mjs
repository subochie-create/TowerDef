/**
 * Writes dist/version.json from package.json so the running game can detect
 * that a newer build was deployed (see MainMenuScene.checkForUpdate).
 * Runs as part of `npm run build`.
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const pkg = JSON.parse(readFileSync('./package.json', 'utf8'));
mkdirSync('dist', { recursive: true });
writeFileSync('dist/version.json', JSON.stringify({ version: pkg.version }));
console.log(`version.json → ${pkg.version}`);