import Phaser from 'phaser';
import { GAME_W, PLAY_TOP, type WaveDef } from '../core/types';
import { enemyById } from '../data';
import { makeButton, type UiButton } from './Button';
import { BRASS, BRASS_DARK, drawBrassFrame } from './panel';

export interface HudCallbacks {
  onToggleSpeed(): void;
  onPause(): void;
  onNextWave(): void;
}

const GAUGE_X = 190;
const GAUGE_R = 17;

/** Top bar: gold, integrity gauge, wave counter, next-wave, speed, pause. */
export class Hud {
  private readonly scene: Phaser.Scene;
  private readonly bg: Phaser.GameObjects.Rectangle;
  private readonly frame: Phaser.GameObjects.Graphics;
  private readonly goldText: Phaser.GameObjects.Text;
  private readonly gaugeG: Phaser.GameObjects.Graphics;
  private readonly integrityText: Phaser.GameObjects.Text;
  private readonly waveText: Phaser.GameObjects.Text;
  private readonly nextBtn: UiButton;
  private readonly speedBtn: UiButton;
  private readonly pauseBtn: UiButton;
  /** incoming-wave preview strip (intermission/prep only) */
  private incomingObjs: Phaser.GameObjects.GameObject[] = [];
  private lastIncoming: WaveDef | null = null;
  private goldTarget = 0;
  private goldShown = 0;
  private destroyed = false;
  /** instrument-cluster plaque (generated ui_hud skin) + readout shift */
  private readonly plaque?: Phaser.GameObjects.Image;
  private readonly ox: number;

  constructor(scene: Phaser.Scene, cb: HudCallbacks) {
    this.scene = scene;
    this.bg = scene.add
      .rectangle(GAME_W / 2, PLAY_TOP / 2, GAME_W, PLAY_TOP, 0x11151f, 0.95)
      .setDepth(60);
    this.frame = drawBrassFrame(scene, GAME_W / 2, PLAY_TOP / 2, GAME_W, PLAY_TOP, 60, {
      rivets: false,
      rivetEvery: 64,
    });

    // the 960x320 instrument skin scales to the bar height at the left edge;
    // readouts shift right of it (cream dial faces carry no readable text)
    const hasPlaque = scene.textures.exists('ui_hud');
    this.ox = hasPlaque ? 212 : 0;
    if (hasPlaque) {
      this.plaque = scene.add
        .image(20 + 96, PLAY_TOP / 2, 'ui_hud')
        .setScale(0.2)
        .setDepth(60);
    }

    const style = { fontFamily: 'monospace', fontSize: '18px', color: '#eaf6f6' };
    this.goldText = scene.add
      .text(20 + this.ox, PLAY_TOP / 2, '⚙ 0', { ...style, color: '#ffd369' })
      .setOrigin(0, 0.5)
      .setDepth(61);
    this.gaugeG = scene.add.graphics().setDepth(61);
    this.integrityText = scene.add
      .text(GAUGE_X + this.ox + GAUGE_R + 10, PLAY_TOP / 2, '', { ...style, color: '#eb4d5b', fontSize: '15px' })
      .setOrigin(0, 0.5)
      .setDepth(61);
    this.waveText = scene.add
      .text(330 + this.ox, PLAY_TOP / 2, 'Wave 0/0', style)
      .setOrigin(0, 0.5)
      .setDepth(61);

    this.nextBtn = makeButton(scene, GAME_W - 420, PLAY_TOP / 2, 'Start Wave', cb.onNextWave, {
      width: 150,
      height: 40,
      fontSize: 16,
    });
    this.speedBtn = makeButton(scene, GAME_W - 260, PLAY_TOP / 2, 'Speed 1x', cb.onToggleSpeed, {
      width: 120,
      height: 40,
      fontSize: 16,
    });
    this.pauseBtn = makeButton(scene, GAME_W - 130, PLAY_TOP / 2, 'Pause', cb.onPause, {
      width: 110,
      height: 40,
      fontSize: 16,
    });
  }

  /** Gold counts up/down toward the target instead of snapping. */
  setGold(gold: number): void {
    this.goldTarget = gold;
  }

  /** Per-frame: animate the gold counter. */
  tick(dt: number): void {
    const diff = this.goldTarget - this.goldShown;
    if (Math.abs(diff) < 0.5) {
      if (this.goldShown !== this.goldTarget) {
        this.goldShown = this.goldTarget;
        this.goldText.setText(`⚙ ${Math.floor(this.goldShown)}`);
        this.goldText.setColor('#ffd369');
      }
      return;
    }
    const step = Math.max(24, Math.abs(diff) * 8) * dt;
    this.goldShown += Math.sign(diff) * Math.min(Math.abs(diff), step);
    this.goldText.setText(`⚙ ${Math.floor(this.goldShown)}`);
    this.goldText.setColor(diff > 0 ? '#b8e986' : '#eb9b5b');
  }

  /** Integrity as a pressure gauge: red/amber/green arc + needle. */
  setIntegrity(integrity: number, max: number): void {
    const ratio = max > 0 ? Phaser.Math.Clamp(integrity / max, 0, 1) : 0;
    const g = this.gaugeG;
    g.clear();
    const cx = GAUGE_X + this.ox;
    const cy = PLAY_TOP / 2;
    // dial
    g.fillStyle(0x1b2333, 1).fillCircle(cx, cy, GAUGE_R + 3);
    g.lineStyle(2, BRASS, 1).strokeCircle(cx, cy, GAUGE_R + 3);
    // zone arc: 270° sweep from 135°, red → amber → green
    const start = Math.PI * 0.75;
    const sweep = Math.PI * 1.5;
    const zones: [number, number, number][] = [
      [0, 0.3, 0xeb4d5b],
      [0.3, 0.7, BRASS],
      [0.7, 1, 0x6ab04c],
    ];
    for (const [z0, z1, color] of zones) {
      g.lineStyle(3.5, color, 0.9);
      g.beginPath();
      g.arc(cx, cy, GAUGE_R - 2, start + sweep * z0, start + sweep * z1);
      g.strokePath();
    }
    // needle
    const ang = start + sweep * ratio;
    g.lineStyle(2, 0xeaf6f6, 1).lineBetween(
      cx,
      cy,
      cx + Math.cos(ang) * (GAUGE_R - 4),
      cy + Math.sin(ang) * (GAUGE_R - 4),
    );
    g.fillStyle(BRASS_DARK, 1).fillCircle(cx, cy, 3);
    this.integrityText.setText(`${Math.max(0, Math.ceil(integrity))}/${max}`);
  }

  setWave(index: number, total: number): void {
    this.waveText.setText(`Wave ${Math.max(0, index)}/${total}`);
  }

  setSpeed(speed: number): void {
    this.speedBtn.setText(`Speed ${speed}x`);
  }

  /** null hides the wave button (between waves it shows a countdown). */
  setNextWave(label: string | null, enabled = true): void {
    if (label === null) {
      this.nextBtn.bg.setVisible(false);
      this.nextBtn.label.setVisible(false);
      return;
    }
    this.nextBtn.bg.setVisible(true);
    this.nextBtn.label.setVisible(true);
    this.nextBtn.setText(label);
    this.nextBtn.setEnabled(enabled);
  }

  /**
   * Incoming-wave preview: enemy sprite icons + counts, shown during the
   * intermission/prep phase so the player can plan counters. Pass null to
   * hide. Rebuilds only when the wave reference changes (called per frame).
   */
  setIncoming(wave: WaveDef | null): void {
    if (wave === this.lastIncoming) return;
    this.clearIncoming();
    this.lastIncoming = wave;
    if (!wave) return;

    // aggregate counts per enemy type across the wave's groups
    const counts = new Map<string, number>();
    for (const g of wave.groups) counts.set(g.enemy, (counts.get(g.enemy) ?? 0) + g.count);
    const entries = [...counts.entries()].filter(
      ([id]) => this.scene.textures.exists(`unit-${id}`) || this.scene.textures.exists(`enemy-${id}`),
    );
    if (entries.length === 0) return;

    const cy = PLAY_TOP + 19;
    const labelW = 78;
    const entryW = 56;
    const totalW = labelW + entries.length * entryW + 18;
    const x0 = GAME_W / 2 - totalW / 2;

    const objs: Phaser.GameObjects.GameObject[] = [];
    objs.push(
      this.scene.add
        .rectangle(GAME_W / 2, cy, totalW, 30, 0x0e131d, 0.9)
        .setStrokeStyle(1, BRASS_DARK, 0.9)
        .setDepth(62),
    );
    objs.push(
      this.scene.add
        .text(x0 + 11, cy, 'INCOMING', {
          fontFamily: 'monospace',
          fontSize: '11px',
          color: '#d9a441',
        })
        .setOrigin(0, 0.5)
        .setDepth(63),
    );

    let ex = x0 + labelW;
    for (const [id, count] of entries) {
      const key = this.scene.textures.exists(`unit-${id}`) ? `unit-${id}` : `enemy-${id}`;
      const srcW = this.scene.textures.get(key).getSourceImage().width || 64;
      const color = enemyById.get(id)?.color ?? 0xffffff;
      objs.push(
        this.scene.add
          .image(ex + 12, cy, key)
          .setScale(24 / srcW)
          .setTint(color)
          .setDepth(63),
      );
      objs.push(
        this.scene.add
          .text(ex + 27, cy, `×${count}`, {
            fontFamily: 'monospace',
            fontSize: '13px',
            color: '#eaf6f6',
          })
          .setOrigin(0, 0.5)
          .setDepth(63),
      );
      ex += entryW;
    }
    this.incomingObjs = objs;
  }

  private clearIncoming(): void {
    for (const o of this.incomingObjs) o.destroy();
    this.incomingObjs = [];
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.clearIncoming();
    this.lastIncoming = null;
    this.bg.destroy();
    this.frame.destroy();
    this.plaque?.destroy();
    this.goldText.destroy();
    this.gaugeG.destroy();
    this.integrityText.destroy();
    this.waveText.destroy();
    this.nextBtn.destroy();
    this.speedBtn.destroy();
    this.pauseBtn.destroy();
  }
}