import { describe, expect, it } from 'vitest';
import { dailyScore, getDaily, isBetterDaily, todayKey } from '../src/core/Daily';
import { MAPS } from '../src/data';

describe('Daily challenge', () => {
  it('is deterministic for a given date', () => {
    const a = getDaily('2026-12-18');
    const b = getDaily('2026-12-18');
    expect(a).toEqual(b);
  });

  it('picks a real map, a known difficulty, and 1-2 modifiers', () => {
    for (let i = 0; i < 30; i++) {
      const key = todayKey(new Date(2026, 0, 1 + i));
      const c = getDaily(key);
      expect(MAPS.some((m) => m.id === c.mapId)).toBe(true);
      expect(['engineer', 'master']).toContain(c.difficulty);
      expect(c.modifiers.length).toBeGreaterThanOrEqual(1);
      expect(c.modifiers.length).toBeLessThanOrEqual(2);
      // combined mods must match the picked modifiers
      const hp = c.modifiers.reduce((acc, m) => acc * (m.mods.hp ?? 1), 1);
      expect(c.mods.hp ?? 1).toBeCloseTo(hp, 6);
      const speed = c.modifiers.reduce((acc, m) => acc * (m.mods.speed ?? 1), 1);
      expect(c.mods.speed ?? 1).toBeCloseTo(speed, 6);
      const integrity = c.modifiers.reduce((acc, m) => acc + (m.mods.integrity ?? 0), 0);
      expect(c.mods.integrity ?? 0).toBe(integrity);
      const gold = c.modifiers.reduce((acc, m) => acc * (m.mods.gold ?? 1), 1);
      expect(c.mods.gold ?? 1).toBeCloseTo(gold, 6);
    }
  });

  it('formats the UTC date as YYYY-MM-DD', () => {
    expect(todayKey(new Date(Date.UTC(2026, 11, 9, 13, 45)))).toBe('2026-12-09');
    expect(todayKey(new Date(Date.UTC(2026, 0, 25, 23, 59)))).toBe('2026-01-25');
    // same UTC day seen from different local offsets -> same key (parity)
    expect(todayKey(new Date('2026-12-09T23:59:00Z'))).toBe('2026-12-09');
    expect(todayKey(new Date('2026-12-10T00:01:00+09:00'))).toBe('2026-12-09');
    expect(todayKey(new Date('2026-12-09T12:00:00-05:00'))).toBe('2026-12-09');
  });

  it('pins golden challenges so the hash contract cannot drift silently', () => {
    const golden: Record<string, { mapId: string; difficulty: string; mods: string[]; gold?: number }> = {
      '2026-12-18': { mapId: 'aqueduct', difficulty: 'master', mods: ['siege'], gold: 0.9 },
      '2026-07-04': { mapId: 'foundry', difficulty: 'master', mods: ['swift'] },
      '2026-01-01': { mapId: 'foundrykings', difficulty: 'engineer', mods: ['heavy'] },
      '2026-03-31': { mapId: 'bastion', difficulty: 'engineer', mods: ['brutal'] },
    };
    for (const [key, expected] of Object.entries(golden)) {
      const c = getDaily(key);
      expect(c.mapId, key).toBe(expected.mapId);
      expect(c.difficulty, key).toBe(expected.difficulty);
      expect(c.modifiers.map((m) => m.id), key).toEqual(expected.mods);
      expect(c.mods.gold ?? 1, key).toBeCloseTo(expected.gold ?? 1, 6);
    }
  });

  it('scores wins above losses and rewards fewer leaks', () => {
    const win = dailyScore({ won: true, leaks: 0, stars: 3, wavesCleared: 12 });
    const lossClean = dailyScore({ won: false, leaks: 0, stars: 0, wavesCleared: 12 });
    const lossLeaky = dailyScore({ won: false, leaks: 5, stars: 0, wavesCleared: 8 });
    expect(win).toBeGreaterThan(lossClean);
    expect(lossClean).toBeGreaterThan(lossLeaky);
  });

  it('isBetterDaily accepts any first result, then only higher scores', () => {
    const base = { won: true, leaks: 1, stars: 2, wavesCleared: 10 };
    expect(isBetterDaily({ ...base, score: 100 })).toBe(true);
    expect(isBetterDaily({ ...base, score: 100 }, { ...base, score: 100 })).toBe(false);
    expect(isBetterDaily({ ...base, score: 99 }, { ...base, score: 100 })).toBe(false);
  });
});