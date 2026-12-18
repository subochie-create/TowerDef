import { describe, expect, it } from 'vitest';
import { ACTS, renderAct } from '../scripts/gen-music.mjs';

/**
 * The generator's sanity guard (no NaN, no exact-zero runs > SR/8) only ran
 * when the CLI wrote files; this test executes renderAct for every act so a
 * synthesis regression fails CI instead of shipping silent dropouts
 * (review finding M11 / N-7).
 */
describe('gen-music sanity guard', () => {
  it('renders every act loop without tripping the guard', () => {
    for (const act of ACTS) {
      const { mix, seconds } = renderAct(act);
      expect(mix.length).toBeGreaterThan(0);
      expect(seconds).toBeGreaterThan(10);
    }
  });
});