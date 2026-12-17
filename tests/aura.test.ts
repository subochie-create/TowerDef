import { describe, expect, it } from 'vitest';
import { bestAura, type AuraSource } from '../src/entities/Auras';

const src = (x: number, y: number, radius: number, fr = 0.15, rg = 0.1): AuraSource => ({
  x,
  y,
  radius,
  fireRateBonus: fr,
  rangeBonus: rg,
});

describe('bestAura (support auras, non-stacking)', () => {
  it('returns zeros with no sources', () => {
    expect(bestAura([], { x: 0, y: 0 })).toEqual({ fireRate: 0, range: 0 });
  });

  it('applies bonus when inside the aura', () => {
    const bonus = bestAura([src(0, 0, 100)], { x: 50, y: 0 });
    expect(bonus).toEqual({ fireRate: 0.15, range: 0.1 });
  });

  it('ignores sources outside the radius', () => {
    expect(bestAura([src(0, 0, 100)], { x: 150, y: 0 })).toEqual({ fireRate: 0, range: 0 });
  });

  it('edge case: exactly on the radius counts', () => {
    expect(bestAura([src(0, 0, 100)], { x: 100, y: 0 }).fireRate).toBe(0.15);
  });

  it('best bonus wins, bonuses never stack', () => {
    const sources = [src(0, 0, 100, 0.15, 0.1), src(10, 0, 120, 0.22, 0.14)];
    const bonus = bestAura(sources, { x: 5, y: 0 });
    expect(bonus.fireRate).toBe(0.22);
    expect(bonus.range).toBe(0.14);
  });

  it('picks best per-stat independently', () => {
    const sources = [src(0, 0, 100, 0.3, 0.05), src(10, 0, 100, 0.1, 0.2)];
    const bonus = bestAura(sources, { x: 5, y: 0 });
    expect(bonus.fireRate).toBe(0.3);
    expect(bonus.range).toBe(0.2);
  });
});
