import Phaser from 'phaser';

/** Title screen. Click anywhere on the prompt to start a game. */
export class MenuScene extends Phaser.Scene {
  constructor() {
    super('MenuScene');
  }

  create(): void {
    const { width, height } = this.scale;

    this.add
      .text(width / 2, height / 2 - 80, 'Tower Defense', {
        fontFamily: 'monospace',
        fontSize: '64px',
        color: '#4ecca3',
      })
      .setOrigin(0.5);

    const start = this.add
      .text(width / 2, height / 2 + 60, 'Click to Start', {
        fontFamily: 'monospace',
        fontSize: '28px',
        color: '#eaf6f6',
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });

    this.tweens.add({
      targets: start,
      alpha: 0.3,
      duration: 700,
      yoyo: true,
      repeat: -1,
    });

    start.on('pointerdown', () => this.scene.start('GameScene'));
  }
}
