import type { Point } from '../core/types';

/**
 * Fixed-path movement: enemies track a distance along a polyline of
 * waypoints; position is derived from distance so slowing/poison/knockback
 * never desync from the path.
 */
export class WaypointPath {
  readonly points: Point[];
  readonly totalLength: number;
  private cumulative: number[];

  constructor(points: Point[]) {
    if (points.length < 2) throw new Error('A path needs at least 2 waypoints');
    this.points = points;
    this.cumulative = [0];
    let total = 0;
    for (let i = 1; i < points.length; i++) {
      total += dist(points[i - 1], points[i]);
      this.cumulative.push(total);
    }
    this.totalLength = total;
  }

  /** Position + heading at a distance along the path (clamped to ends). */
  positionAt(distance: number): { x: number; y: number; angle: number } {
    const d = Math.max(0, Math.min(distance, this.totalLength));
    let i = 1;
    while (i < this.cumulative.length && this.cumulative[i] < d) i++;
    const a = this.points[i - 1];
    const b = this.points[i];
    const segLen = this.cumulative[i] - this.cumulative[i - 1] || 1;
    const t = (d - this.cumulative[i - 1]) / segLen;
    return {
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t,
      angle: Math.atan2(b.y - a.y, b.x - a.x),
    };
  }

  /** Closest distance-along-path to a world point (used for "first" targeting). */
  distanceAt(x: number, y: number): number {
    let best = Infinity;
    let bestDist = 0;
    for (let i = 1; i < this.points.length; i++) {
      const a = this.points[i - 1];
      const b = this.points[i];
      const proj = projectOnSegment(x, y, a, b);
      if (proj.d < best) {
        best = proj.d;
        bestDist = this.cumulative[i - 1] + proj.t * dist(a, b);
      }
    }
    return bestDist;
  }

  /** True if a point is closer than `minDist` to any path segment. */
  isWithin(x: number, y: number, minDist: number): boolean {
    for (let i = 1; i < this.points.length; i++) {
      if (pointSegDistance(x, y, this.points[i - 1], this.points[i]) < minDist) return true;
    }
    return false;
  }
}

function dist(a: Point, b: Point): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

function projectOnSegment(
  px: number,
  py: number,
  a: Point,
  b: Point,
): { t: number; d: number } {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((px - a.x) * dx + (py - a.y) * dy) / lenSq));
  const cx = a.x + dx * t;
  const cy = a.y + dy * t;
  return { t, d: Math.hypot(px - cx, py - cy) };
}

function pointSegDistance(px: number, py: number, a: Point, b: Point): number {
  return projectOnSegment(px, py, a, b).d;
}
