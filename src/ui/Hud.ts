import Phaser from 'phaser';
import { GAME_W, PLAY_TOP } from '../core/types';
import { makeButton, type UiButton } from './Button';

export interface HudCallbacks {
  onToggleSpeed(): void;
  onPause(): void;
  onNextWave(): void;
}

/** Top bar: gold, integrity, wave counter, next-wave, speed, pause. */
export class Hud {
  private readonly bg: Phaser.GameObjects.Rectangle;
  private readonly goldText: Phaser.GameObjects.Text;
  private readonly integrityText: Phaser.GameObjects.Text;
  private readonly waveText: Phaser.GameObjects.Text;
  private readonly nextBtn: UiButton;
  private readonly speedBtn: UiButton;
  private readonly pauseBtn: UiButton;
  private destroyed = false;

  constructor(scene: Phaser.Scene, cb: HudCallbacks) {
    this.bg = scene.add
      .rectangle(GAME_W / 2, PLAY_TOP / 2, GAME_W, PLAY_TOP, 0x11151f, 0.95)
      .setDepth(60);
    scene.add
      .rectangle(GAME_W / 2, PLAY_TOP - 1, GAME_W, 2, 0x4a5878, 1)
      .setDepth(60);

    const style = { fontFamily: 'monospace', fontSize: '18px', color: '#eaf6f6' };
    this.goldText = scene.add.text(20, PLAY_TOP / 2, '⚙ 0', style).setOrigin(0, 0.5).setDepth(61);
    this.integrityText = scene.add
      .text(170, PLAY_TOP / 2, '♥ 0', { ...style, color: '#eb4d5b' })
      .setOrigin(0, 0.5)
      .setDepth(61);
    this.waveText = scene.add
      .text(320, PLAY_TOP / 2, 'Wave 0/0', style)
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

  setGold(gold: number): void {
    this.goldText.setText(`⚙ ${Math.floor(gold)}`);
  }

  setIntegrity(integrity: number, max: number): void {
    this.integrityText.setText(`♥ ${Math.max(0, Math.ceil(integrity))}/${max}`);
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

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.bg.destroy();
    this.goldText.destroy();
    this.integrityText.destroy();
    this.waveText.destroy();
    this.nextBtn.destroy();
    this.speedBtn.destroy();
    this.pauseBtn.destroy();
  }
}
