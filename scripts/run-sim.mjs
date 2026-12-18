#!/usr/bin/env node
/**
 * Cross-platform runner for the full sim matrix. package.json scripts can't
 * set env vars portably (`SIM_FULL=1 ...` is POSIX-only), so the wrapper
 * spawns vitest with the env baked in.
 *
 *   npm run sim
 */
import { spawnSync } from 'node:child_process';

const res = spawnSync('npx', ['vitest', 'run', 'tests/sim.test.ts'], {
  stdio: 'inherit',
  env: { ...process.env, SIM_FULL: '1' },
});
process.exit(res.status ?? 1);