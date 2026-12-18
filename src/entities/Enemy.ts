import type Phaser from 'phaser';
import type { EnemyDef } from '../core/types';
import { WaypointPath } from '../pathing/WaypointPath';
import { computeDamage } from '../core/Balance';
import { ENEMY_ART } from '../art/config';
import { feelFlags } from '../core/flags';

/**
 * One enemy instance. Movement is distance-along-track, so slows,
 * stuns and knockback never desync from the path. Open-field re-routing
 * simply swaps in a new track starting at the current position.
 */
export class Enemy {
  readonly def: EnemyDef;
  readonly sprite: Phaser.GameObjects.Image;
  private readonly bar: Phaser.GameObjects.Graphics;
  /** scuttle legs (ground) / rotor blur (flyers), under the sprite */
  private readonly legs: Phaser.GameObjects.Graphics;

  track: WaypointPath;
  dist = 0;
  hp: number;
  readonly maxHp: number;

  private slowTimer = 0;
  private slowFactor = 1;
  private poisonTimer = 0;
  private poisonDps = 0;
  private stunTimer = 0;

  /** walk/hover animation phase + hit flash */
  private readonly phase = Math.random() * Math.PI * 2;
  private t = 0;
  private flashTimer = 0;
  /** accumulated gait phase (slows when badly damaged → limp) */
  private gaitAcc = 0;
  /** soft contact shadow seating the sprite on the ground plane */
  private shadow?: Phaser.GameObjects.Image;

  /** sprite art: generated clockwork-army sprite (graded) or procedural */
  private readonly hasArt: boolean;
  private readonly baseColor: number;

  dead = false;
  leaked = false;

  /** difficulty scaling applied at spawn (speed multiplier) */
  private readonly speedMul: number;

  constructor(
    scene: Phaser.Scene,
    def: EnemyDef,
    track: WaypointPath,
    hpMul = 1,
    speedMul = 1,
  ) {
    this.def = def;
    this.track = track;
    this.speedMul = speedMul;
    this.hp = this.maxHp = def.hp * hpMul;

    const art = ENEMY_ART[def.id];
    this.hasArt = !!art && scene.textures.exists(art.key);
    const texture = this.hasArt
      ? art!.key
      : scene.textures.exists(`enemy-${def.id}`)
        ? `enemy-${def.id}`
        : 'circle';
    // scale so the sprite's on-screen body matches its radius, whatever the
    // source frame size (generated packs vary 64–192px); the 3.4 factor
    // accounts for the painted margin inside each frame (visual overhaul:
    // +13% presence for readability at normal scale)
    const src = scene.textures.exists(texture)
      ? scene.textures.get(texture).getSourceImage().width
      : 64;
    const scale = this.hasArt ? ((def.radius * 3.4) / src) * art!.scale : def.radius / 12;
    this.baseColor = this.hasArt ? art!.base : def.color;

    this.sprite = scene.add.image(0, 0, texture).setScale(scale).setDepth(10);
    this.bar = scene.add.graphics().setDepth(11);
    this.legs = scene.add.graphics().setDepth(9);
    // contact shadow: flyers get a smaller, offset shadow as a height cue
    if (scene.textures.exists('shadow_soft')) {
      this.shadow = scene.add
        .image(0, 0, 'shadow_soft')
        .setDepth(8)
        .setAlpha(0.32)
        .setScale((def.radius * 2.4 * (def.flying ? 0.7 : 1)) / 64);
    }
    this.syncVisual();
  }

  get alive(): boolean {
    return !this.dead && !this.leaked;
  }

  get position(): { x: number; y: number; angle: number } {
    return this.track.positionAt(this.dist);
  }

  /** Advance timers and movement. Poison deaths are flagged here. */
  update(dt: number): void {
    this.t += dt;
    if (this.flashTimer > 0) this.flashTimer -= dt;
    if (this.stunTimer > 0) this.stunTimer -= dt;
    if (this.slowTimer > 0) {
      this.slowTimer -= dt;
      if (this.slowTimer <= 0) this.slowFactor = 1;
    }
    if (this.poisonTimer > 0) {
      this.poisonTimer -= dt;
      this.hp -= this.poisonDps * (1 - this.def.poisonResist) * dt;
      if (this.hp <= 0) {
        this.dead = true;
        this.syncVisual();
        return;
      }
    }

    const speed = this.stunTimer > 0 ? 0 : this.def.speed * this.speedMul * this.slowFactor;
    this.dist += speed * dt;
    // badly damaged units limp: the gait phase accumulates slower
    this.gaitAcc += speed * dt * (this.hp / this.maxHp < 0.4 ? 0.075 : 0.12);
    if (this.dist >= this.track.totalLength) this.leaked = true;
    this.syncVisual();
  }

  /** Apply a direct hit. Returns true if this killed the enemy. */
  applyHit(damage: number, pierce = 0): boolean {
    if (!this.alive) return false;
    this.hp -= computeDamage(damage, this.def.armor, pierce);
    this.flashTimer = 0.07;
    if (this.hp <= 0) this.dead = true;
    this.syncVisual();
    return this.dead;
  }

  applySlow(factor: number, duration: number): void {
    // slowResist shrinks the strength of the slow, never inverts it.
    const effective = 1 - (1 - factor) * (1 - this.def.slowResist);
    if (this.slowTimer <= 0 || effective < this.slowFactor) this.slowFactor = effective;
    this.slowTimer = Math.max(this.slowTimer, duration);
  }

  applyPoison(dps: number, duration: number): void {
    if (this.poisonTimer <= 0 || dps >= this.poisonDps) this.poisonDps = dps;
    this.poisonTimer = Math.max(this.poisonTimer, duration);
  }

  applyStun(duration: number): void {
    this.stunTimer = Math.max(this.stunTimer, duration);
  }

  applyKnockback(px: number): void {
    this.dist = Math.max(0, this.dist - px);
  }

  /** Swap to a new track (open-field re-pathing). Caller builds it from current pos. */
  retrack(track: WaypointPath): void {
    this.track = track;
    this.dist = 0;
    this.syncVisual();
  }

  private syncVisual(): void {
    const p = this.position;
    const bob = this.def.flying
      ? Math.sin(this.t * 3 + this.phase) * 3
      : Math.sin(this.gaitAcc + this.phase) * 1.2;
    const sy = p.y + bob;
    this.sprite.setPosition(p.x, sy);
    this.sprite.setTint(this.statusTint());
    // shadow stays on the ground plane (no bob); flyers drop it lower
    if (this.shadow) {
      this.shadow.setPosition(p.x, p.y + this.def.radius * 0.5 + (this.def.flying ? 8 : 0));
    }
    this.drawLimbs(p.x, sy, p.angle);

    const pct = Math.max(0, this.hp / this.maxHp);
    const w = this.def.boss ? this.def.radius * 3 : this.def.radius * 2.5;
    const h = this.def.boss ? 6 : 4;
    const y = sy - this.def.radius - 9;
    this.bar.clear();
    if (this.def.boss) {
      // gold ring marks bosses
      this.bar.lineStyle(2, 0xd9a441, 0.8).strokeCircle(p.x, sy, this.def.radius + 6);
    }
    if (pct < 1) {
      this.bar.fillStyle(0x11151f, 0.85).fillRect(p.x - w / 2 - 1, y - 1, w + 2, h + 2);
      const color = pct > 0.6 ? 0x6ab04c : pct > 0.3 ? 0xf6c744 : 0xeb4d5b;
      this.bar.fillStyle(color, 1).fillRect(p.x - w / 2, y, w * pct, h);
      // heavy armour plate pip: readable armour tier without new art
      if (this.def.armor >= 6) {
        this.bar.fillStyle(0x39415a, 0.95).fillRect(p.x - w / 2 - 8, y - 1, 5, h + 2);
        this.bar.lineStyle(1, 0x9aa4b8, 0.9).strokeRect(p.x - w / 2 - 8, y - 1, 5, h + 2);
      }
    }
    // accessibility: shape marker beside the bar (not colour-only)
    if (feelFlags.colorblind) this.drawStatusGlyph(p.x - w / 2 - 10, y + h / 2);
  }

  /** Poison = dot, slow = snowflake, stun = bolt (priority order). */
  private drawStatusGlyph(x: number, y: number): void {
    const g = this.bar;
    if (this.poisonTimer > 0) {
      g.fillStyle(0x9ee060, 0.95).fillCircle(x, y, 3.2);
    } else if (this.slowTimer > 0) {
      g.lineStyle(1.5, 0x7fd4e8, 0.95);
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI;
        g.lineBetween(
          x - Math.cos(a) * 3.5,
          y - Math.sin(a) * 3.5,
          x + Math.cos(a) * 3.5,
          y + Math.sin(a) * 3.5,
        );
      }
    } else if (this.stunTimer > 0) {
      g.lineStyle(1.5, 0xffffff, 0.95);
      g.beginPath();
      g.moveTo(x - 2, y - 4);
      g.lineTo(x + 1, y - 1);
      g.lineTo(x - 1, y + 1);
      g.lineTo(x + 2, y + 4);
      g.strokePath();
    }
  }

  /** Two-segment scuttle legs (ground) or a spinning rotor blur (flyers). */
  private drawLimbs(x: number, y: number, heading: number): void {
    const g = this.legs;
    g.clear();
    const r = this.def.radius;
    if (this.def.flying) {
      const spin = this.t * 14 + this.phase;
      g.lineStyle(1.5, 0x1b1410, 0.3);
      for (const off of [0, Math.PI / 2]) {
        const a = spin + off;
        g.lineBetween(
          x - Math.cos(a) * r * 1.15,
          y - Math.sin(a) * r * 1.15,
          x + Math.cos(a) * r * 1.15,
          y + Math.sin(a) * r * 1.15,
        );
      }
      return;
    }
    // gait follows accumulated phase, so stuns freeze the stride and
    // damaged units limp
    const gait = this.gaitAcc + this.phase;
    g.lineStyle(2, 0x14100c, 0.5);
    for (let i = 0; i < 4; i++) {
      const side = i < 2 ? -1 : 1;
      const fore = i % 2 === 0 ? 1 : -1;
      const swing = Math.sin(gait + (fore > 0 ? 0 : Math.PI) + (side > 0 ? Math.PI / 2 : 0)) * 0.35;
      const hipA = heading + side * 1.2 + fore * 0.55;
      const hx = x + Math.cos(hipA) * r * 0.5;
      const hy = y + Math.sin(hipA) * r * 0.5;
      const fx = x + Math.cos(hipA + swing) * r * 1.25;
      const fy = y + Math.sin(hipA + swing) * r * 1.25;
      const mx = (hx + fx) / 2 + Math.cos(hipA) * 2;
      const my = (hy + fy) / 2 + Math.sin(hipA) * 2;
      g.beginPath();
      g.moveTo(hx, hy);
      g.lineTo(mx, my);
      g.lineTo(fx, fy);
      g.strokePath();
    }
  }

  /** Blend the sprite color toward status colors; poison > slow > stun. */
  private statusTint(): number {
    if (this.flashTimer > 0) return 0xffffff; // hit flash
    if (this.stunTimer <= 0 && this.slowTimer <= 0 && this.poisonTimer <= 0) {
      // art sprites keep their painted colors; procedural ones take faction color
      return this.hasArt ? 0xffffff : this.def.color;
    }
    let color = this.baseColor;
    if (this.stunTimer > 0) color = mixColors(color, 0xffffff, 0.5);
    if (this.slowTimer > 0) color = mixColors(color, 0x7fd4e8, this.hasArt ? 0.35 : 0.5);
    if (this.poisonTimer > 0) color = mixColors(color, 0x9ee060, this.hasArt ? 0.4 : 0.55);
    return color;
  }

  destroy(): void {
    this.sprite.destroy();
    this.bar.destroy();
    this.legs.destroy();
    this.shadow?.destroy();
  }
}

/** Linear RGB mix, t=0 → a, t=1 → b. */
export function mixColors(a: number, b: number, t: number): number {
  const ar = (a >> 16) & 0xff;
  const ag = (a >> 8) & 0xff;
  const ab = a & 0xff;
  const br = (b >> 16) & 0xff;
  const bg = (b >> 8) & 0xff;
  const bb = b & 0xff;
  const r = Math.round(ar + (br - ar) * t);
  const g = Math.round(ag + (bg - ag) * t);
  const bl = Math.round(ab + (bb - ab) * t);
  return (r << 16) | (g << 8) | bl;
}
