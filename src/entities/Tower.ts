import type Phaser from 'phaser';
import type { TierStats, TowerDef, TreeModifiers } from '../core/types';
import { sellRefundRate, sellValue } from '../core/Balance';
import { mixColors } from './Enemy';
import type { Enemy } from './Enemy';

export type TargetingMode = 'first' | 'last' | 'closest' | 'strongest';

export const TARGETING_MODES: TargetingMode[] = ['first', 'last', 'closest', 'strongest'];

/** §19 component sheets: one paint scale for body/barrel/overlay frames. */
const COMP_FRAME_SCALE = 0.42;
/** foundation frame carries more painted margin: its own, smaller scale */
const COMP_FOUNDATION_SCALE = 46 / 170;
/** barrel pivot sits this many px ahead of the turret centre along the aim */
const BARREL_OFF = 8;
/** sheets whose frame 2 is a spare part, not a recoil barrel */
const NO_BARREL_IDS = new Set(['arc', 'workshop']);
/** barrel-tip distance (px) per tower id for the single-sprite fallback */
const FALLBACK_MUZZLE: Record<string, number> = {
  rivet: 16,
  cannon: 20,
  arc: 10,
  cryo: 14,
  chem: 14,
  longbarrel: 24,
  flak: 16,
  workshop: 0,
};
/** barrel-tip distance (px) per tower id in component mode */
const COMP_MUZZLE: Record<string, number> = {
  rivet: 40,
  cannon: 46,
  arc: 10,
  cryo: 40,
  chem: 40,
  longbarrel: 58,
  flak: 40,
  workshop: 0,
};

export interface TowerPerkMults {
  damage: number;
  fireRate: number;
  range: number;
}

/**
 * A placed tower. Pure logic + sprite; BattleScene owns firing,
 * projectiles and economy (gold checks happen there).
 */
export class Tower {
  readonly def: TowerDef;
  readonly x: number;
  readonly y: number;
  /** grid cell index for open maps, -1 for fixed maps */
  readonly cell: number;

  tier = 0;
  invested: number;
  /** Uniform sprite scale at construction; recoil pulses reset to this. */
  readonly baseScale: number = 1;
  targeting: TargetingMode = 'first';
  cooldown = 0;
  /** shots fired this battle — drives the battle-wear scorch mark */
  shotsFired = 0;

  overclockTimer = 0;
  overclockMult = 1;

  /** support-aura bonuses (set by BattleScene.refreshAuras) */
  auraFireRate = 0;
  auraRange = 0;

  readonly sprite: Phaser.GameObjects.Image;
  private readonly ring: Phaser.GameObjects.Graphics;
  private readonly deco: Phaser.GameObjects.Graphics;
  private readonly scorch: Phaser.GameObjects.Graphics;
  /** static mounting plate under the rotating turret sprite (fallback path) */
  private base?: Phaser.GameObjects.Graphics;
  /** §19 component layers: foundation / barrel / tier overlay */
  private foundation?: Phaser.GameObjects.Image;
  barrel?: Phaser.GameObjects.Image;
  private overlay?: Phaser.GameObjects.Image;
  /** true when the §19 component sheets drive this tower's rendering */
  readonly useComp: boolean;
  /** false for arc + workshop sheets (spare part instead of a barrel) */
  readonly hasBarrel: boolean;
  /** soft contact shadow seating the tower on the ground plane */
  private shadow?: Phaser.GameObjects.Image;

  private scorched = false;
  private spinAngle = 0;
  private rangeShown = false;
  /** true when using a grayscale procedural fallback (needs faction tint) */
  private readonly tinted: boolean;

  constructor(
    scene: Phaser.Scene,
    def: TowerDef,
    x: number,
    y: number,
    cell: number,
    private mods: TreeModifiers,
    private perks: TowerPerkMults = { damage: 1, fireRate: 1, range: 1 },
  ) {
    this.def = def;
    this.x = x;
    this.y = y;
    this.cell = cell;
    this.invested = def.buildCost;
    const texture = this.pickTexture(scene, 0);
    // generated art is full-color (no tint); procedural fallbacks are
    // grayscale and get tinted to the faction color
    this.tinted = !scene.textures.exists(`tower-${def.id}-t0`);
    // overhaul §19 component sheets: when present the tower is layered as
    // static foundation + rotating body + recoiling barrel instead of one
    // whole-sprite rotation; the single sheet stays the fallback
    const compKey = `towercomp_${def.id}`;
    this.useComp = scene.textures.exists(compKey);
    this.hasBarrel = this.useComp && !NO_BARREL_IDS.has(def.id);
    if (this.useComp) {
      this.baseScale = COMP_FRAME_SCALE;
      this.foundation = scene.add
        .image(x, y, compKey, 0)
        .setScale(COMP_FOUNDATION_SCALE)
        .setDepth(4);
      this.sprite = scene.add
        .image(x, y, compKey, 1)
        .setScale(this.baseScale)
        .setDepth(5)
        .setInteractive();
      this.hasBarrel = !NO_BARREL_IDS.has(def.id);
      if (this.hasBarrel) {
        this.barrel = scene.add
          .image(x + BARREL_OFF, y, compKey, 2)
          .setOrigin(0.25, 0.5)
          .setScale(this.baseScale)
          .setDepth(5.5);
      }
      if (scene.textures.exists(`upg_${def.id}`)) {
        this.overlay = scene.add
          .image(x, y, `upg_${def.id}`, 0)
          .setScale(this.baseScale)
          .setDepth(5.4)
          .setVisible(false);
      }
    } else {
      // visual overhaul: +35% on-screen presence (the painted sheets carry a
      // painted margin, and bodies stay under the 36px minimum placement
      // spacing, so plates never overlap)
      this.baseScale = 54 / scene.textures.get(texture).getSourceImage().width;
      this.sprite = scene.add
        .image(x, y, texture)
        .setTint(this.tinted ? def.color : 0xffffff)
        .setScale(this.baseScale)
        .setDepth(5)
        .setInteractive();
      // static mounting plate: the turret sprite rotates above it, so the
      // machine reads as bolted to the floor instead of spinning in space
      this.base = scene.add.graphics().setDepth(4);
      this.base.fillStyle(0x11151d, 0.55).fillCircle(x, y, 18);
      this.base.fillStyle(0x232c40, 0.9).fillCircle(x, y, 16);
      this.base.lineStyle(1.5, 0x39415a, 0.9).strokeCircle(x, y, 16);
      this.base.lineStyle(1, 0x8a6a3f, 0.5).strokeCircle(x, y, 12.5);
      for (const [ox, oy] of [
        [-11, -11],
        [11, -11],
        [-11, 11],
        [11, 11],
      ]) {
        this.base.fillStyle(0xd9a441, 0.55).fillCircle(x + ox, y + oy, 1.8);
      }
    }
    this.ring = scene.add.graphics().setDepth(4);
    this.deco = scene.add.graphics().setDepth(6);
    this.scorch = scene.add.graphics().setDepth(4);
    if (scene.textures.exists('shadow_soft')) {
      this.shadow = scene.add
        .image(x, y + 10, 'shadow_soft')
        .setDepth(3)
        .setAlpha(0.3)
        .setScale(46 / 64);
    }
    this.refreshDeco();
  }

  /** Newest tier texture that exists: generated art, then procedural, then plate. */
  private pickTexture(scene: Phaser.Scene, tier: number): string {
    const art = `tower-${this.def.id}-t${tier}`;
    if (scene.textures.exists(art)) return art;
    const proc = `towerproc-${this.def.id}-t${tier}`;
    if (scene.textures.exists(proc)) return proc;
    return 'square';
  }

  /** Rotate the turret toward a world point. */
  aimAt(x: number, y: number): void {
    const rot = Math.atan2(y - this.y, x - this.x);
    this.sprite.rotation = rot;
    if (this.overlay) this.overlay.rotation = rot;
    if (this.barrel) this.syncBarrel(rot);
  }

  /** Place the barrel at its rotated pivot offset. */
  private syncBarrel(rot: number): void {
    if (!this.barrel) return;
    this.barrel.setPosition(this.x + Math.cos(rot) * BARREL_OFF, this.y + Math.sin(rot) * BARREL_OFF);
    this.barrel.rotation = rot;
  }

  /**
   * Barrel recoil kick (component towers): the barrel slides back along the
   * aim line on firing and settles. BattleScene passes the kick vector.
   */
  recoilBarrel(kx: number, ky: number): void {
    if (!this.barrel) return;
    const scene = this.sprite.scene;
    scene.tweens.killTweensOf(this.barrel);
    const rot = this.sprite.rotation;
    const bx = this.x + Math.cos(rot) * BARREL_OFF;
    const by = this.y + Math.sin(rot) * BARREL_OFF;
    this.barrel.setPosition(bx + kx, by + ky);
    scene.tweens.add({
      targets: this.barrel,
      x: bx,
      y: by,
      duration: 90,
      ease: 'Quad.easeOut',
    });
  }

  /** Tier pips, upgrade machinery, tier-3 core glow, spinning workshop gear. */
  refreshDeco(): void {
    const g = this.deco;
    g.clear();
    for (let i = 0; i <= this.tier; i++) {
      g.fillStyle(0xd9a441, 0.9);
      g.fillCircle(this.x - 8 + i * 8, this.y + 20, 2.5);
    }
    // tier 2+: bolted corner armour studs — the upgrade reads on the
    // silhouette, not just in the stats panel
    if (this.tier >= 1) {
      for (const [ox, oy] of [
        [-15, -15],
        [15, -15],
        [-15, 15],
        [15, 15],
      ]) {
        g.fillStyle(0x39415a, 0.95).fillCircle(this.x + ox, this.y + oy, 3.5);
        g.fillStyle(0x8a6a3f, 0.9).fillCircle(this.x + ox, this.y + oy, 2.4);
        g.fillStyle(0xd9a441, 0.8).fillCircle(this.x + ox - 0.8, this.y + oy - 0.8, 1.1);
      }
    }
    if (this.tier === 2) {
      // elite: brass trim ring around the mount + energised core
      g.lineStyle(1.5, 0xd9a441, 0.55).strokeCircle(this.x, this.y, 20);
      g.fillStyle(this.def.color, 0.35);
      g.fillCircle(this.x, this.y, 7);
    }
    if (this.isSupport) {
      g.lineStyle(2, this.def.color, 0.8);
      for (let a = 0; a < 6; a++) {
        const ang = this.spinAngle + (a / 6) * Math.PI * 2;
        g.strokeCircle(this.x + Math.cos(ang) * 15, this.y + Math.sin(ang) * 15, 3);
      }
    }
  }

  /** Workshop gears turn while the aura is live. */
  spin(dt: number): void {
    if (!this.isSupport) return;
    this.spinAngle += dt * 1.5;
    this.refreshDeco();
  }

  get stats(): TierStats {
    return this.def.tiers[this.tier];
  }

  /** barrel-tip distance from the turret centre, for muzzle FX + spawns */
  get muzzleLen(): number {
    return this.useComp ? (COMP_MUZZLE[this.def.id] ?? 40) : (FALLBACK_MUZZLE[this.def.id] ?? 16);
  }

  get maxTier(): boolean {
    return this.tier >= this.def.tiers.length - 1;
  }

  get range(): number {
    return this.stats.range * (1 + this.mods.range) * (1 + this.auraRange) * this.perks.range;
  }

  get damage(): number {
    return this.stats.damage * (1 + this.mods.damage) * this.perks.damage;
  }

  get fireRate(): number {
    const oc = this.overclockTimer > 0 ? this.overclockMult : 1;
    return this.stats.fireRate * (1 + this.auraFireRate) * this.perks.fireRate * oc;
  }

  /** true for support towers (Clockwork Workshop): they don't attack. */
  get isSupport(): boolean {
    return this.def.tiers[0].support !== undefined;
  }

  get support() {
    return this.stats.support;
  }

  get splashRadius(): number {
    const base = this.stats.splashRadius ?? 0;
    return base * (1 + this.mods.splash);
  }

  get upgradeCost(): number | null {
    return this.stats.upgradeCost;
  }

  get refund(): number {
    return sellValue(this.invested, sellRefundRate(this.mods));
  }

  /** Called by BattleScene after a successful upgrade (gold already spent). */
  applyUpgrade(): void {
    const cost = this.stats.upgradeCost;
    if (cost === null) return;
    this.invested += cost;
    this.tier++;
    if (!this.useComp) {
      this.sprite.setTexture(this.pickTexture(this.sprite.scene, this.tier));
      if (this.tinted) {
        this.sprite.setTint(mixColors(this.def.color, 0xffffff, (this.tier * 12) / 100));
      }
    }
    this.refreshOverlay();
    this.refreshDeco();
  }

  /**
   * Tier overlays (§19.3): frame 0 is the tier-2 add-on, frame 1 the tier-3
   * add-on; hidden at tier 1. Drawn over the rotating body.
   */
  private refreshOverlay(): void {
    if (!this.overlay) return;
    if (this.tier === 0) {
      this.overlay.setVisible(false);
      return;
    }
    this.overlay.setFrame(this.tier - 1);
    this.overlay.setVisible(true);
  }

  /** Pick a target per targeting mode. `enemies` must be current & alive. */
  pickTarget(enemies: Enemy[]): Enemy | null {
    let best: Enemy | null = null;
    let bestScore = -Infinity;
    for (const e of enemies) {
      if (!e.alive) continue;
      if (e.def.flying && !this.def.targetsAir) continue;
      if (!e.def.flying && !this.def.targetsGround) continue;
      const d = Math.hypot(e.position.x - this.x, e.position.y - this.y);
      if (d > this.range + e.def.radius) continue;

      let score: number;
      switch (this.targeting) {
        case 'first':
          // remaining distance in px: normalized progress inverts the
          // comparison across tracks of different lengths
          score = -(e.track.totalLength - e.dist);
          break;
        case 'last':
          score = e.track.totalLength - e.dist;
          break;
        case 'closest':
          score = -d;
          break;
        case 'strongest':
          score = e.hp;
          break;
      }
      if (score > bestScore) {
        bestScore = score;
        best = e;
      }
    }
    return best;
  }

  /** Tick cooldown/overclock; returns a target when ready to fire. */
  update(dt: number, enemies: Enemy[]): Enemy | null {
    if (this.overclockTimer > 0) this.overclockTimer -= dt;
    this.cooldown -= dt;
    if (this.cooldown > 0) return null;
    const target = this.pickTarget(enemies);
    if (target) this.cooldown = 1 / this.fireRate;
    return target;
  }

  applyOverclock(mult: number, duration: number): void {
    this.overclockMult = Math.max(this.overclockMult, mult);
    this.overclockTimer = Math.max(this.overclockTimer, duration);
  }

  showRange(show: boolean): void {
    this.rangeShown = show;
    this.ring.clear();
    if (!show) return;
    this.drawRangeRing(0);
  }

  /** Rotating brass dashes; called every frame by BattleScene while selected. */
  tickRange(angle: number): void {
    if (this.rangeShown) this.drawRangeRing(angle);
  }

  private drawRangeRing(angle: number): void {
    const radius = this.isSupport ? (this.support?.auraRadius ?? 0) : this.range;
    const color = this.isSupport ? 0x9b7fc3 : 0xd9a441;
    const g = this.ring;
    g.fillStyle(color, 0.05).fillCircle(this.x, this.y, radius);
    g.lineStyle(2, color, 0.55);
    const dashes = 26;
    const step = (Math.PI * 2) / dashes;
    for (let i = 0; i < dashes; i++) {
      const a0 = angle + i * step;
      g.beginPath();
      g.arc(this.x, this.y, radius, a0, a0 + step * 0.55);
      g.strokePath();
    }
  }

  /** Battle wear: a permanent scorch mark after sustained fire. */
  markScorched(): void {
    if (this.scorched) return;
    this.scorched = true;
    const g = this.scorch;
    g.fillStyle(0x0d0a07, 0.35).fillEllipse(this.x, this.y + 12, 34, 14);
    g.fillStyle(0x0d0a07, 0.3);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.4;
      g.fillCircle(this.x + Math.cos(a) * 16, this.y + 10 + Math.sin(a) * 6, 1.5 + (i % 3));
    }
  }

  destroy(): void {
    this.sprite.destroy();
    this.ring.destroy();
    this.deco.destroy();
    this.scorch.destroy();
    this.base?.destroy();
    this.foundation?.destroy();
    this.barrel?.destroy();
    this.overlay?.destroy();
    this.shadow?.destroy();
  }
}
