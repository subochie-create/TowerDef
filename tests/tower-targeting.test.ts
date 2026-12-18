import { describe, expect, it } from 'vitest';
import { Tower, type TargetingMode } from '../src/entities/Tower';
import type { Enemy } from '../src/entities/Enemy';
import type { TowerDef } from '../src/core/types';

/**
 * Regression guard for review finding m10: first/last targeting scored
 * normalized progress, which inverts comparisons across tracks of different
 * lengths (a 40%-along runner on a short track is closer to the goal than a
 * 50%-along runner on a long one). Scoring is now remaining distance in px.
 *
 * Tower/Enemy are fabricated via Object.create/casts: pickTarget only reads
 * plain fields, and the entity modules stay node-safe (no Phaser runtime).
 */
function makeTower(targeting: TargetingMode): Tower {
  const tower = Object.create(Tower.prototype) as Tower;
  Object.assign(tower, {
    x: 0,
    y: 0,
    targeting,
    def: { targetsAir: true, targetsGround: true } as TowerDef,
  });
  // range is a getter-only computed property; shadow it on the instance
  Object.defineProperty(tower, 'range', { value: 10_000 });
  return tower;
}

function makeEnemy(trackLength: number, dist: number): Enemy {
  return {
    alive: true,
    def: { flying: false, radius: 10 },
    position: { x: 0, y: 0 },
    hp: 100,
    track: { totalLength: trackLength },
    dist,
  } as unknown as Enemy;
}

describe('Tower first/last targeting', () => {
  it('first targets the enemy nearest the goal even across unequal tracks', () => {
    const tower = makeTower('first');
    const onShort = makeEnemy(1000, 400); // 40% along, 600px remaining
    const onLong = makeEnemy(2000, 1000); // 50% along, 1000px remaining
    // normalized progress would prefer onLong (0.5 > 0.4); remaining px must not
    expect(tower.pickTarget([onLong, onShort])).toBe(onShort);
  });

  it('last targets the enemy farthest from the goal across unequal tracks', () => {
    const tower = makeTower('last');
    const onShort = makeEnemy(1000, 400); // 600px remaining
    const onLong = makeEnemy(2000, 1000); // 1000px remaining
    expect(tower.pickTarget([onShort, onLong])).toBe(onLong);
  });

  it('single-track behavior is unchanged (progress order == remaining order)', () => {
    const tower = makeTower('first');
    const a = makeEnemy(1500, 1200); // 300px remaining
    const b = makeEnemy(1500, 600); // 900px remaining
    expect(tower.pickTarget([b, a])).toBe(a);
  });
});