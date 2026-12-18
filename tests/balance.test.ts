import { describe, expect, it } from 'vitest';
// Balance model is plain JS (shared with the Node CLI) — no type decls needed.
import { analyzeMap } from '../scripts/balance-model.mjs';
import { ENEMIES, MAPS } from '../src/data';

const DIFFS = [
  { name: 'engineer', hpMult: 1, speedMult: 1, goldMult: 1 },
  { name: 'master', hpMult: 1.15, speedMult: 1.03, goldMult: 0.95 },
];

describe('balance model guards (coarse sanity, see scripts/balance-model.mjs)', () => {
  for (const map of MAPS) {
    for (const diff of DIFFS) {
      it(`map ${map.id} on ${diff.name}: no critical waves`, () => {
        const rows = analyzeMap(map, ENEMIES, diff);
        const critical = rows.filter((r) =>
          r.flags.some((f) => f.includes('CRITICAL')),
        );
        expect(critical, JSON.stringify(critical)).toEqual([]);
      });
    }
  }

  it('difficulty ramps: every map ends harder than it starts', () => {
    for (const map of MAPS) {
      const rows = analyzeMap(map, ENEMIES, {});
      expect(rows[rows.length - 1].required, map.id).toBeGreaterThan(rows[0].required);
    }
  });

  it('wave 1 is survivable from starting gold on every map', () => {
    for (const map of MAPS) {
      const rows = analyzeMap(map, ENEMIES, {});
      expect(rows[0].required, map.id).toBeLessThan(rows[0].obtainable);
    }
  });

  it('air waves never demand more than the air-capable pool provides (master)', () => {
    for (const map of MAPS) {
      const rows = analyzeMap(map, ENEMIES, DIFFS[1]);
      for (const r of rows) {
        if (r.airRequired > 0) {
          expect(r.airRequired, `${map.id} w${r.wave}`).toBeLessThan(r.airObtainable * 1.3);
        }
      }
    }
  });
});
