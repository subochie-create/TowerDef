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

/** dial-face centres on screen when the instrument strip is present
 *  (strip left edge 20, scale 0.32; source centres 267.5/480/692.5) */
const DIAL_GOLD_X = 105.6;
const DIAL_INT_X = 173.6;
const DIAL_WAVE_X = 241.6;
/** ink colours for numerals written on the cream dial faces */
const DIAL_INK = '#2a2118';
const DIAL_GOLD_INK = '#6b4d0e';

/** Top bar: gold, integrity gauge, wave counter, next-wave, speed, pause. */
export class Hud {
  private readonly scene: Phaser.Scene;
  private readonly bg: Phaser.GameObjects.Rectangle;
  private readonly frame: Phaser.GameObjects.Graphics | Phaser.GameObjects.NineSlice;
  private readonly goldText: Phaser.GameObjects.Text;
  private readonly gaugeG: Phaser.GameObjects.Graphics;
  /** painted gauge face (ui_gauge) when the kit sheet is present */
  private readonly gaugeImg?: Phaser.GameObjects.Image;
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
  /** instrument-strip plaque (generated ui_hud skin, dial-band frame) */
  private readonly plaque?: Phaser.GameObjects.Image;
  /** campaign wave-progression gauge (brass fill in a dark slot) */
  private readonly waveG: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene, cb: HudCallbacks) {
    this.scene = scene;
    this.bg = scene.add
      .rectangle(GAME_W / 2, PLAY_TOP / 2, GAME_W, PLAY_TOP, 0x11151f, 0.95)
      .setDepth(60);
    this.frame = drawBrassFrame(scene, GAME_W / 2, PLAY_TOP / 2, GAME_W, PLAY_TOP, 60, {
      rivets: false,
      rivetEvery: 64,
    });

    // instrument strip: the ui_hud skin cropped to its dial band (derived
    // frame 'ui_hud_strip') scales to the exact bar height at the left edge;
    // the three readouts become ink numerals on the cream faces. The crop is
    // a FRAME of the ui_hud texture, not a texture of its own — checking
    // textures.exists() for it always missed and silently stranded the bar in
    // fallback layout. Derived lazily here: the loader-event derivation
    // proved unreliable in browsers (the frame never existed).
    const hudTex = scene.textures.exists('ui_hud') ? scene.textures.get('ui_hud') : null;
    const hudFrames = (hudTex?.frames ?? {}) as Record<string, Phaser.Textures.Frame>;
    if (hudTex && !hudFrames['ui_hud_strip']) {
      hudTex.add('ui_hud_strip', 0, 0, 60, 960, 200);
    }
    const hasStrip = !!hudTex && !!hudFrames['ui_hud_strip'];
    if (hasStrip) {
      this.plaque = scene.add
        .image(20 + 153.6, PLAY_TOP / 2, 'ui_hud', 'ui_hud_strip')
        .setScale(64 / 200)
        .setDepth(60);
    }

    const style = { fontFamily: 'monospace', fontSize: '18px', color: '#eaf6f6' };
    const dialStyle = { fontFamily: 'monospace', fontSize: '14px' };
    this.goldText = scene.add
      .text(
        hasStrip ? DIAL_GOLD_X : 20,
        PLAY_TOP / 2,
        hasStrip ? '0' : '⚙ 0',
        hasStrip ? { ...dialStyle, color: DIAL_GOLD_INK } : { ...style, color: '#ffd369' },
      )
      .setOrigin(hasStrip ? 0.5 : 0, 0.5)
      .setDepth(61);
    // painted gauge face beneath the procedural arcs + needle (created
    // first so the graphics layer draws on top of it); in strip mode the
    // middle cream dial of the instrument plaque already is the face
    if (!hasStrip && scene.textures.exists('ui_gauge')) {
      this.gaugeImg = scene.add
        .image(GAUGE_X, PLAY_TOP / 2, 'ui_gauge')
        .setScale(44 / 128)
        .setDepth(61);
    }
    this.gaugeG = scene.add.graphics().setDepth(61);
    this.integrityText = scene.add
      .text(
        hasStrip ? DIAL_INT_X : GAUGE_X + GAUGE_R + 10,
        PLAY_TOP / 2,
        '',
        hasStrip ? { ...dialStyle, color: DIAL_INK } : { ...style, color: '#eb4d5b', fontSize: '15px' },
      )
      .setOrigin(hasStrip ? 0.5 : 0, 0.5)
      .setDepth(61);
    this.waveText = scene.add
      .text(
        hasStrip ? DIAL_WAVE_X : 330,
        PLAY_TOP / 2,
        hasStrip ? '0/0' : 'Wave 0/0',
        hasStrip ? { ...dialStyle, color: DIAL_INK } : style,
      )
      .setOrigin(hasStrip ? 0.5 : 0, 0.5)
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

    // wave-progression gauge between the dials and the action buttons:
    // campaign progress at a glance without adding another number readout
    this.waveG = scene.add.graphics().setDepth(61);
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
        this.goldText.setText(this.goldLabel());
        this.goldText.setColor(this.goldInk(0));
      }
      return;
    }
    const step = Math.max(24, Math.abs(diff) * 8) * dt;
    this.goldShown += Math.sign(diff) * Math.min(Math.abs(diff), step);
    this.goldText.setText(this.goldLabel());
    this.goldText.setColor(this.goldInk(Math.sign(diff)));
  }

  /** gold readout: plain numeral on a dial face, gear glyph on the bar */
  private goldLabel(): string {
    const n = Math.floor(this.goldShown);
    return this.plaque ? `${n}` : `⚙ ${n}`;
  }

  /** ink palette per surface: dark on cream faces, light on the dark bar */
  private goldInk(delta: number): string {
    if (this.plaque) {
      return delta > 0 ? '#4a7a1c' : delta < 0 ? '#9c4a12' : DIAL_GOLD_INK;
    }
    return delta > 0 ? '#b8e986' : delta < 0 ? '#eb9b5b' : '#ffd369';
  }

  /** Integrity as a pressure gauge: red/amber/green arc + needle. */
  setIntegrity(integrity: number, max: number): void {
    const ratio = max > 0 ? Phaser.Math.Clamp(integrity / max, 0, 1) : 0;
    const g = this.gaugeG;
    g.clear();
    const cy = PLAY_TOP / 2;
    const start = Math.PI * 0.75;
    const sweep = Math.PI * 1.5;
    const zones: [number, number, number][] = [
      [0, 0.3, 0xeb4d5b],
      [0.3, 0.7, BRASS],
      [0.7, 1, 0x6ab04c],
    ];
    if (this.plaque) {
      // zone rim on the cream face; the numeral carries the exact value
      const cx = DIAL_INT_X;
      for (const [z0, z1, color] of zones) {
        g.lineStyle(2, color, 0.9);
        g.beginPath();
        g.arc(cx, cy, 21, start + sweep * z0, start + sweep * z1);
        g.strokePath();
      }
      const zoneInk = ratio < 0.3 ? '#8c2f3a' : ratio < 0.7 ? '#8a6a14' : '#3f6d1e';
      this.integrityText
        .setText(`${Math.max(0, Math.ceil(integrity))}/${max}`)
        .setColor(zoneInk);
      return;
    }
    const cx = GAUGE_X;
    if (!this.gaugeImg) {
      // dial (procedural face; the painted face replaces this entirely)
      g.fillStyle(0x1b2333, 1).fillCircle(cx, cy, GAUGE_R + 3);
      g.lineStyle(2, BRASS, 1).strokeCircle(cx, cy, GAUGE_R + 3);
    }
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
    const n = Math.max(0, index);
    this.waveText.setText(this.plaque ? `${n}/${total}` : `Wave ${n}/${total}`);
    // progression gauge: brass fill + a tick per wave in the campaign
    const g = this.waveG;
    g.clear();
    const x0 = 350;
    const x1 = GAME_W - 505;
    const y = PLAY_TOP / 2 + 12;
    const h = 6;
    const w = x1 - x0;
    g.fillStyle(0x0c1017, 0.9).fillRect(x0 - 1, y - 1, w + 2, h + 2);
    const f = total > 0 ? Phaser.Math.Clamp(n / total, 0, 1) : 0;
    g.fillStyle(BRASS, 0.85).fillRect(x0, y, w * f, h);
    g.lineStyle(1, BRASS_DARK, 0.8).strokeRect(x0 - 0.5, y - 0.5, w + 1, h + 1);
    if (total > 0 && total <= 24) {
      g.lineStyle(1, 0x0c1017, 0.6);
      for (let i = 1; i < total; i++) {
        const tx = x0 + (w * i) / total;
        g.lineBetween(tx, y, tx, y + h);
      }
    }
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
    this.gaugeImg?.destroy();
    this.integrityText.destroy();
    this.waveText.destroy();
    this.waveG.destroy();
    this.nextBtn.destroy();
    this.speedBtn.destroy();
    this.pauseBtn.destroy();
  }
}