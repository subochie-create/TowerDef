import Phaser from 'phaser';
import type { Enemy } from './Enemy';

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
    this.sprite = scene.add
      .image(x, y, 'circle')
      .setTint(spec.color)
      .setScale(spec.radius / 16)
      .setDepth(15);
  }

  /** Move; returns true when the projectile should be removed. */
  update(dt: number): boolean {
    if (this.target && this.target.alive) {
      const p = this.target.position;
      this.tx = p.x;
      this.ty = p.y;
    } else {
      this.target = null;
    }

    const dx = this.tx - this.sprite.x;
    const dy = this.ty - this.sprite.y;
    const dist = Math.hypot(dx, dy);
    const step = this.spec.speed * dt;

    if (dist <= Math.max(step, 6)) {
      this.sprite.setPosition(this.tx, this.ty);
      return true; // arrived — caller resolves the hit
    }
    this.sprite.setPosition(this.sprite.x + (dx / dist) * step, this.sprite.y + (dy / dist) * step);
    return false;
  }

  get x(): number {
    return this.sprite.x;
  }
  get y(): number {
    return this.sprite.y;
  }

  destroy(): void {
    this.sprite.destroy();
  }
}
