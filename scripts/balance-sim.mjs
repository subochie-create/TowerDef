#!/usr/bin/env node
/**
 * Balance report CLI: prints the required-vs-obtainable DPS curve for every
 * campaign map on Engineer and Master.
 *
 *   node scripts/balance-sim.mjs
 *
 * Exit code 1 if any wave is flagged CRITICAL/AIR-CRITICAL on either
 * difficulty (i.e. data regression that makes a wave mathematically unfair).
 */
import { readFileSync } from 'node:fs';
import { analyzeMap } from './balance-model.mjs';

// Plain JSON reads (Node can't consume the Vite-style TS/JSON imports).
const load = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const ENEMIES = load('../src/data/enemies.json');
const MAPS = [
  '01-whistleworks',
  '02-foundry-floor',
  '03-aqueduct',
  '04-skybridge',
  '05-foundrykings',
  '06-bastion',
]
  .map((m) => load(`../src/data/maps/${m}.json`))
  .sort((a, b) => a.order - b.order);

const DIFFS = [
  { name: 'engineer', hpMult: 1, speedMult: 1, goldMult: 1 },
  { name: 'master', hpMult: 1.3, speedMult: 1.1, goldMult: 0.8 },
];

let criticals = 0;

for (const map of MAPS) {
  console.log(`\n=== ${map.order}. ${map.name} (${map.type}, ${map.waves.length} waves) ===`);
  for (const diff of DIFFS) {
    const rows = analyzeMap(map, ENEMIES, diff);
    console.log(`  [${diff.name}]`);
    console.log(
      '    wave  required  obtainable   airReq  airObt   flags',
    );
    for (const r of rows) {
      const mark = r.flags.length ? `  ⚠ ${r.flags.join(',')}` : '';
      console.log(
        `    ${String(r.wave).padStart(4)}  ${String(r.required).padStart(8)}  ${String(r.obtainable).padStart(10)}   ${String(r.airRequired).padStart(6)}  ${String(r.airObtainable).padStart(7)}${mark}`,
      );
      if (r.flags.some((f) => f.includes('CRITICAL'))) criticals++;
    }
  }
}

console.log(
  criticals === 0
    ? '\n✓ No critical imbalance flags.'
    : `\n✗ ${criticals} critical flag(s) — tune enemy HP, wave composition, or rewards.`,
);
process.exit(criticals === 0 ? 0 : 1);
