import Phaser from 'phaser';

/**
 * Generates the greybox texture set used by entities and effects.
 * Real art (Phase 6) will replace these via this.load.* + atlases.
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

    this.scene.start('MainMenuScene');
  }
}
