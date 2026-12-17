import Phaser from 'phaser';

/**
 * First scene in the pipeline.
 * Reserved for setting up global systems (save data, audio settings, etc.)
 * before anything heavy is loaded.
 */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('BootScene');
  }

  create(): void {
    this.scene.start('PreloadScene');
  }
}
