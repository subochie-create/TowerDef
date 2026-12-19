import { describe, expect, it } from 'vitest';
import { DIFFICULTIES } from '../src/core/Difficulty';
import { PREP_GOLD } from '../src/core/Balance';
import { enemyById, MAPS, TOWERS } from '../src/data';

/**
 * Economy sanity guards (Phase 5 balance floor).
 *
 * These are not full balance simulations — they catch data regressions
 * that would make a map economically impossible (e.g. a wave table whose
 * total payout can't fund a minimal defense).
 */

const MIN_TOWERS = 4;

function totalKillGold(mapId: string): number {
  const map = MAPS.find((m) => m.id === mapId)!;
  let gold = 0;
  for (const wave of map.waves) {
    for (const group of wave.groups) {
      gold += (enemyById.get(group.enemy)?.gold ?? 0) * group.count;
    }
  }
  return gold;
}

function totalWaveGold(mapId: string): number {
  const map = MAPS.find((m) => m.id === mapId)!;
  return map.waves.reduce((sum, w) => sum + w.reward, 0);
}

describe('campaign economy floors', () => {
  for (const map of MAPS) {
    it(`map ${map.id}: payouts fund a minimal defense on every difficulty`, () => {
      const cheapestTower = Math.min(...TOWERS.map((t) => t.buildCost));
      const required = cheapestTower * MIN_TOWERS;

      for (const diff of Object.values(DIFFICULTIES)) {
        // PREP_GOLD is the single source (src/core/Balance.ts) — the drift
        // test in balance-sync pins the CLI copy to it (review R16)
        const startGold = Math.round(PREP_GOLD * diff.gold);
        const killGold = Math.round(totalKillGold(map.id) * diff.gold);
        const waveGold = Math.round(totalWaveGold(map.id) * diff.gold);
        const total = startGold + killGold + waveGold;
        expect(
          total,
          `${map.id} on ${diff.id}: ${total} < ${required}`,
        ).toBeGreaterThan(required);
      }
    });

    it(`map ${map.id}: wave gold alone covers at least two towers on normal`, () => {
      const cheapestTower = Math.min(...TOWERS.map((t) => t.buildCost));
      expect(totalWaveGold(map.id)).toBeGreaterThanOrEqual(cheapestTower * 2);
    });
  }
});

describe('difficulty scaling sanity', () => {
  it('harder modes are strictly meaner', () => {
    const e = DIFFICULTIES.engineer;
    const m = DIFFICULTIES.master;
    const a = DIFFICULTIES.artificer;
    expect(m.hp).toBeGreaterThan(e.hp);
    expect(m.speed).toBeGreaterThan(e.speed);
    expect(m.gold).toBeLessThan(e.gold);
    expect(m.integrity).toBeLessThan(e.integrity);
    expect(a.hp).toBeLessThan(e.hp);
    expect(a.gold).toBeGreaterThan(e.gold);
    expect(a.integrity).toBeGreaterThan(e.integrity);
  });

  it('ironman is master rules with a single point of integrity', () => {
    const i = DIFFICULTIES.ironman;
    const m = DIFFICULTIES.master;
    expect(i.hp).toBe(m.hp);
    expect(i.speed).toBe(m.speed);
    expect(i.gold).toBe(m.gold);
    expect(i.integrity).toBe(1);
    expect(i.ironman).toBe(true);
  });
});
