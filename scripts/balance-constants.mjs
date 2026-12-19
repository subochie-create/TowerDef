/**
 * Shared constants for the balance CLI (scripts/balance-sim.mjs) and its
 * drift test (tests/balance-sync.test.ts). Node can't import TS, so the
 * numbers live here once; the drift test pins them to DIFFICULTIES in
 * src/core/Difficulty.ts.
 */

/** Campaign map files, in campaign order. */
export const MAP_FILES = [
  '01-whistleworks',
  '02-foundry-floor',
  '03-aqueduct',
  '04-skybridge',
  '05-foundrykings',
  '06-bastion',
  '07-riverside',
  '08-spire',
];

/**
 * Starting purse. Must match PREP_GOLD in src/core/Balance.ts — the drift
 * test (tests/balance-sync.test.ts) pins them together (review R16).
 */
export const START_GOLD = 220;

/** Must match DIFFICULTIES in src/core/Difficulty.ts (drift test enforces). */
export const DIFFS = [
  { name: 'engineer', hpMult: 1, speedMult: 1, goldMult: 1 },
  { name: 'master', hpMult: 1.15, speedMult: 1.03, goldMult: 0.95 },
];