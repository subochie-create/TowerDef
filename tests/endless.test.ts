import { describe, expect, it } from 'vitest';
import {
  ENDLESS_TOTAL_WAVES,
  endlessHpMult,
  endlessReward,
  generateEndlessWaves,
} from '../src/waves/endless';
import { MAPS, enemyById } from '../src/data';
import { WaveDirector } from '../src/waves/WaveDirector';

describe('endless wave generation', () => {
  it('hp multiplier grows monotonically and stays sane', () => {
    let prev = 0;
    for (let g = 0; g < 100; g++) {
      const m = endlessHpMult(g);
      expect(m).toBeGreaterThan(prev);
      prev = m;
    }
    expect(endlessHpMult(0)).toBe(1);
    // late waves are brutal but finite
    expect(endlessHpMult(99)).toBeLessThan(200);
  });

  it('rewards grow linearly', () => {
    expect(endlessReward(0)).toBe(30);
    expect(endlessReward(10)).toBe(60);
  });

  for (const map of MAPS) {
    it(`map ${map.id}: campaign waves preserved, tail generated`, () => {
      const waves = generateEndlessWaves(map);
      expect(waves.length).toBe(ENDLESS_TOTAL_WAVES);
      // first N waves are the campaign's, byte-for-byte
      expect(waves.slice(0, map.waves.length)).toEqual(map.waves);
      // generated tail carries an hp multiplier and valid enemy ids
      for (const w of waves.slice(map.waves.length)) {
        expect(w.hpMult).toBeGreaterThan(1);
        expect(w.groups.length).toBeGreaterThan(0);
        for (const g of w.groups) {
          expect(enemyById.has(g.enemy), `unknown enemy ${g.enemy}`).toBe(true);
          expect(g.count).toBeGreaterThan(0);
        }
      }
    });

    it(`map ${map.id}: boss waves appear every 5 generated waves`, () => {
      const waves = generateEndlessWaves(map);
      const tail = waves.slice(map.waves.length);
      const bossIds = new Set(
        [...new Set(map.waves.flatMap((w) => w.groups.map((g) => g.enemy)))].filter((id) =>
          enemyById.get(id)?.boss,
        ),
      );
      let bossWaves = 0;
      tail.forEach((w, g) => {
        const hasBoss = w.groups.some((grp) => bossIds.has(grp.enemy));
        if (g % 5 === 4) {
          expect(hasBoss, `wave g=${g} should be a boss wave`).toBe(true);
          bossWaves++;
        }
      });
      expect(bossWaves).toBeGreaterThan(0);
    });
  }

  it('is deterministic across calls', () => {
    const a = generateEndlessWaves(MAPS[0]);
    const b = generateEndlessWaves(MAPS[0]);
    expect(a).toEqual(b);
  });

  it('the full list drives a WaveDirector without exhausting early', () => {
    const waves = generateEndlessWaves(MAPS[0]);
    const d = new WaveDirector(waves, 1);
    let started = 0;
    while (d.startNextWave()) started++;
    expect(started).toBe(waves.length);
  });
});