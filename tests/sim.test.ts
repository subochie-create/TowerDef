/**
 * Headless balance simulation (Stage A). The fast matrix (engineer ×
 * balanced) runs in normal CI; the full report matrix runs with
 * SIM_FULL=1 via `npm run sim`.
 */
import { describe, it, expect } from 'vitest';
import { runSim } from '../src/sim/BattleSim';
import { MAPS } from '../src/data';
import type { DifficultyId } from '../src/core/Difficulty';

const DIFFS: DifficultyId[] = ['artificer', 'engineer', 'master'];
const COMPS = ['basic', 'balanced', 'elite'];

function row(r: ReturnType<typeof runSim>): string {
  return [
    r.mapId.padEnd(13),
    r.difficulty.padEnd(10),
    r.comp.padEnd(9),
    r.won ? 'WIN ' : 'loss',
    `stars=${r.stars}`,
    `leaks=${String(r.leaks).padStart(2)}`,
    `waves=${String(r.waveReached).padStart(2)}`,
    `gold=${String(r.goldLeft).padStart(4)}`,
    `towers=${r.towersBuilt}`,
  ].join(' ');
}

describe('balance simulation (headless)', () => {
  it('engineer + balanced wins every map', () => {
    const fails: string[] = [];
    for (const map of MAPS) {
      const r = runSim({ mapId: map.id, difficulty: 'engineer', comp: 'balanced' });
      console.log(row(r));
      if (!r.won) fails.push(map.id);
    }
    expect(fails, `unwinnable on engineer: ${fails.join(', ')}`).toEqual([]);
  }, 120_000);

  it.runIf(!!process.env.SIM_FULL)('full matrix report', () => {
    const rows: string[] = [];
    const masterFails: string[] = [];
    for (const map of MAPS) {
      for (const diff of DIFFS) {
        for (const comp of COMPS) {
          const r = runSim({ mapId: map.id, difficulty: diff, comp });
          rows.push(row(r));
          if (diff === 'master' && comp === 'balanced' && !r.won) masterFails.push(map.id);
        }
      }
    }
    console.log(`\n=== BALANCE SIM REPORT ===\n${rows.join('\n')}`);
    expect(masterFails, `unwinnable on master: ${masterFails.join(', ')}`).toEqual([]);
  }, 600_000);
});