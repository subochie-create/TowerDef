import type Phaser from 'phaser';
import type { Enemy } from './Enemy';
import type { Tower } from './Tower';

export interface ProjectileSpec {
  speed: number;
  color: number;
  radius: number;
  damage: number;
  pierce?: number;
  splashRadius?: number;
  slow?: { factor: number; duration: number };
  poison?: { dps: number; duration: number };
  /** which enemy classes the splash may hit (mirrors the firing tower) */
  splashHitsAir: boolean;
  splashHitsGround: boolean;
  /** firing tower — for the results-screen damage breakdown */
  owner?: Tower;
  /** impact burst style */
  impact?: 'spark' | 'smoke' | 'frost' | 'acid' | 'tracer';
  /** visual loft height in px (0 = straight flight) */
  arc?: number;
}

/**
 * Homing projectile. Flies to the target's current position; if the
 * target dies mid-flight it continues to the last known position and
 * expires there (splash still detonates).
 */
export class Projectile {
  readonly sprite: Phaser.GameObjects.Image;
  alive = true;
  spec: ProjectileSpec;
  target: Enemy | null;
  private tx: number;
  private ty: number;
  /** base position (before visual arc offset) */
  private bx: number;
  private by: number;
  private age = 0;
  private readonly dist0: number;
  private readonly trail: { x: number; y: number }[] = [];

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    target: Enemy,
    spec: ProjectileSpec,
  ) {
    this.spec = spec;
    this.target = target;
    this.tx = target.position.x;
    this.ty = target.position.y;
    this.bx = x;
    this.by = y;
    this.dist0 = Math.max(1, Math.hypot(this.tx - x, this.ty - y));
    this.sprite = scene.add
      .image(x, y, 'circle')
      .setTint(spec.color)
      .setScale(spec.radius / 16)
      .setDepth(15);
  }

  /** Fading trail positions (newest last) for the renderer. */
  get trailPoints(): readonly { x: number; y: number }[] {
    return this.trail;
  }

  /** Move; returns true when the projectile should be removed. */
  update(dt: number): boolean {
    this.age += dt;
    if (this.target && this.target.alive) {
      const p = this.target.position;
      this.tx = p.x;
      this.ty = p.y;
    } else {
      this.target = null;
    }

    const dx = this.tx - this.bx;
    const dy = this.ty - this.by;
    const dist = Math.hypot(dx, dy);
    const step = this.spec.speed * dt;

    this.trail.push({ x: this.bx, y: this.by });
    if (this.trail.length > 7) this.trail.shift();

    if (dist <= Math.max(step, 6)) {
      this.bx = this.tx;
      this.by = this.ty;
      this.applyArc();
      return true; // arrived — caller resolves the hit
    }
    this.bx += (dx / dist) * step;
    this.by += (dy / dist) * step;
    this.applyArc();
    return false;
  }

  /** Lofted-shell visual offset (parabola over the flight). */
  private applyArc(): void {
    const arc = this.spec.arc ?? 0;
    const progress = Math.min(1, (this.age * this.spec.speed) / this.dist0);
    const lift = arc > 0 ? Math.sin(Math.PI * progress) * arc : 0;
    this.sprite.setPosition(this.bx, this.by - lift);
  }

  get x(): number {
    return this.bx;
  }
  get y(): number {
    return this.by;
  }

  destroy(): void {
    this.sprite.destroy();
  }
}
