import Phaser from 'phaser';

/**
 * Main gameplay scene — currently a stub that draws a build grid and a
 * couple of placeholder entities. This is where the game loop, enemy
 * waves, tower placement, and projectile logic will live.
 */
export class GameScene extends Phaser.Scene {
  private static readonly TILE = 64;

  constructor() {
    super('GameScene');
  }

  create(): void {
    const { width, height } = this.scale;

    // Buildable grid overlay.
    const grid = this.add.graphics();
    grid.lineStyle(1, 0xffffff, 0.08);
    for (let x = 0; x <= width; x += GameScene.TILE) {
      grid.lineBetween(x, 0, x, height);
    }
    for (let y = 0; y <= height; y += GameScene.TILE) {
      grid.lineBetween(0, y, width, y);
    }

    this.add.text(16, 16, 'GameScene — skeleton stub. Build the game loop here.', {
      fontFamily: 'monospace',
      fontSize: '18px',
      color: '#eaf6f6',
    });

    // Placeholder entities (textures generated in PreloadScene).
    this.add.image(200, height / 2, 'tower');
    this.add.image(width - 240, height / 2, 'enemy');
  }
}
