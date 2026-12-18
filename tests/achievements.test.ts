import { describe, expect, it } from 'vitest';
import { achievements } from '../src/core/Achievements';
import { saveManager } from '../src/core/SaveManager';
import { bus } from '../src/core/bus';
import { CODEX } from '../src/data';

/**
 * Unit coverage for the achievements singleton (review finding m18). The
 * module runs against the saveManager singleton, which falls back to memory
 * storage in the node test environment; tests run sequentially in this file
 * and build on each other's persisted state.
 */
describe('Achievements', () => {
  it('dedupes unlocks, persists them, and guards unknown ids', () => {
    achievements.init();
    achievements.unlock('first-win', false);
    achievements.unlock('first-win', false);
    expect(achievements.isUnlocked('first-win')).toBe(true);
    expect(saveManager.load().achievements).toEqual(['first-win']);

    achievements.unlock('not-a-real-achievement', false);
    expect(achievements.isUnlocked('not-a-real-achievement')).toBe(false);
    expect(saveManager.load().achievements).not.toContain('not-a-real-achievement');
  });

  it('credits save-derived milestones on refresh', () => {
    saveManager.update((s) => {
      s.codex = CODEX.map((c) => c.id);
      s.endlessBest = { endlessmap: 40 };
      s.tree = ['ord_1'];
      s.stars = { whistleworks: 3 };
    });
    achievements.refresh(false);
    expect(achievements.isUnlocked('codex-scholar')).toBe(true);
    expect(achievements.isUnlocked('codex-master')).toBe(true);
    expect(achievements.isUnlocked('endless-20')).toBe(true);
    expect(achievements.isUnlocked('endless-40')).toBe(true);
    expect(achievements.isUnlocked('tree-first')).toBe(true);
    expect(achievements.isUnlocked('three-star')).toBe(true);
    // campaign needs every map completed; only stars were set
    expect(achievements.isUnlocked('campaign')).toBe(false);
  });

  it('maps game:over payloads to battle achievements', () => {
    bus.emit('game:over', { won: true, stars: 3, leaks: 0, difficulty: 'master' });
    expect(achievements.isUnlocked('flawless')).toBe(true);
    expect(achievements.isUnlocked('master-win')).toBe(true);

    bus.emit('game:over', { won: false, stars: 0, leaks: 3, difficulty: 'engineer' });
    expect(achievements.isUnlocked('ironman-win')).toBe(false);

    bus.emit('game:over', { won: true, stars: 1, leaks: 9, difficulty: 'ironman' });
    expect(achievements.isUnlocked('ironman-win')).toBe(true);
    // 9 leaks => not flawless-by-this-run (already unlocked earlier stays)
    expect(achievements.count()).toBeGreaterThan(0);
  });

  it('boss kills and gold hoards unlock through bus events', () => {
    bus.emit('enemy:killed', { enemyId: 'colossus', gold: 50 });
    expect(achievements.isUnlocked('boss-slayer')).toBe(true);
    saveManager.update((s) => {
      s.bp = 0;
    });
    // fortune fires on gold:changed >= 500
    bus.emit('gold:changed', { gold: 500, delta: 500 });
    expect(achievements.isUnlocked('fortune')).toBe(true);
  });
});