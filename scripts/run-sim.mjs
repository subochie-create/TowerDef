#!/usr/bin/env node
/**
 * Cross-platform runner for the full sim matrix. package.json scripts can't
 * set env vars portably (`SIM_FULL=1 ...` is POSIX-only), so the wrapper
 * spawns vitest through node directly — spawning `npx` would fail on Windows
 * (npx.cmd needs a shell), which is the portability bug we're replacing.
 *
 *   npm run sim
 */
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
// resolve vitest's bin entry through its package.json (no shell involved)
const vitestPkg = require.resolve('vitest/package.json');
const vitestBin = join(dirname(vitestPkg), 'vitest.mjs');

const res = spawnSync(process.execPath, [vitestBin, 'run', 'tests/sim.test.ts'], {
  stdio: 'inherit',
  env: { ...process.env, SIM_FULL: '1' },
});
process.exit(res.status ?? 1);