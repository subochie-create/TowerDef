import Phaser from 'phaser';
import { audio, SFX_KEYS } from '../core/AudioManager';

/**
 * Generates the greybox texture set and loads sfx.
 * Real art/audio (Phase 6+) can replace these via this.load.* + atlases.
 */
export class PreloadScene extends Phaser.Scene {
  constructor() {
    super('PreloadScene');
  }

  create(): void {
    const g = this.make.graphics({ x: 0, y: 0 }, false);

    // white circle, radius 16 — tinted per enemy/projectile, scaled per radius
    g.fillStyle(0xffffff, 1);
    g.fillCircle(16, 16, 16);
    g.generateTexture('circle', 32, 32);

    // white square — tower bodies
    g.clear();
    g.fillStyle(0xffffff, 1);
    g.fillRect(0, 0, 32, 32);
    g.generateTexture('square', 32, 32);

    g.destroy();

    // greybox sfx (scripts/gen-audio.mjs)
    for (const key of SFX_KEYS) {
      this.load.audio(key, `assets/audio/${key}.wav`);
    }
    this.load.once(Phaser.Loader.Events.COMPLETE, () => {
      audio.init(this.sound, [...SFX_KEYS]);
      this.scene.start('MainMenuScene');
    });
    this.load.start();
  }
}
