import Phaser from 'phaser';

/**
 * Loads game assets. Right now there are no real art/audio files yet,
 * so placeholder textures are generated in code — swap the body of
 * `create()` with `this.load.*` calls once real assets land in
 * `public/assets/`.
 */
export class PreloadScene extends Phaser.Scene {
  constructor() {
    super('PreloadScene');
  }

  create(): void {
    // TODO: replace with real asset loading, e.g.
    // this.load.image('tower', 'assets/images/tower.png');
    // this.load.audio('shoot', 'assets/audio/shoot.ogg');

    const g = this.make.graphics({ x: 0, y: 0 }, false);

    g.fillStyle(0x4ecca3);
    g.fillRect(0, 0, 32, 32);
    g.generateTexture('tower', 32, 32);

    g.clear();
    g.fillStyle(0xe94560);
    g.fillCircle(12, 12, 12);
    g.generateTexture('enemy', 24, 24);

    g.clear();
    g.fillStyle(0xffd369);
    g.fillRect(0, 0, 8, 8);
    g.generateTexture('projectile', 8, 8);

    g.destroy();

    this.scene.start('MenuScene');
  }
}
