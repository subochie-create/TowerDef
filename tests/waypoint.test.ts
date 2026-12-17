import { describe, expect, it } from 'vitest';
import { WaypointPath } from '../src/pathing/WaypointPath';

const straight = new WaypointPath([
  { x: 0, y: 0 },
  { x: 100, y: 0 },
  { x: 100, y: 100 },
]);

describe('WaypointPath', () => {
  it('computes total length', () => {
    expect(straight.totalLength).toBe(200);
  });

  it('positionAt interpolates along segments', () => {
    expect(straight.positionAt(0)).toMatchObject({ x: 0, y: 0 });
    expect(straight.positionAt(50)).toMatchObject({ x: 50, y: 0 });
    expect(straight.positionAt(150)).toMatchObject({ x: 100, y: 50 });
    expect(straight.positionAt(200)).toMatchObject({ x: 100, y: 100 });
  });

  it('clamps out-of-range distances', () => {
    expect(straight.positionAt(-10)).toMatchObject({ x: 0, y: 0 });
    expect(straight.positionAt(999)).toMatchObject({ x: 100, y: 100 });
  });

  it('reports heading angle', () => {
    expect(straight.positionAt(50).angle).toBeCloseTo(0);
    expect(straight.positionAt(150).angle).toBeCloseTo(Math.PI / 2);
  });

  it('distanceAt finds progress along path', () => {
    expect(straight.distanceAt(50, 0)).toBeCloseTo(50);
    expect(straight.distanceAt(100, 50)).toBeCloseTo(150);
  });

  it('isWithin detects proximity to segments', () => {
    expect(straight.isWithin(50, 5, 10)).toBe(true);
    expect(straight.isWithin(50, 50, 10)).toBe(false);
    expect(straight.isWithin(95, 50, 10)).toBe(true);
  });

  it('rejects degenerate paths', () => {
    expect(() => new WaypointPath([{ x: 0, y: 0 }])).toThrow();
  });
});
