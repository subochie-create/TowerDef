import Phaser from 'phaser';
import { audio } from '../core/AudioManager';
import { GAME_W, GAME_H } from '../core/types';
import { makeButton } from '../ui/Button';

/** Audio/settings screen. SFX volume is persisted in the save (settings.sfx). */
export class SettingsScene extends Phaser.Scene {
  constructor() {
    super('SettingsScene');
  }

  create(): void {
    this.add.rectangle(GAME_W / 2, GAME_H / 2, GAME_W, GAME_H, 0x0f1626).setDepth(0);
    this.add
      .text(GAME_W / 2, 120, 'SETTINGS', {
        fontFamily: 'monospace',
        fontSize: '34px',
        color: '#d9a441',
      })
      .setOrigin(0.5)
      .setDepth(1);

    const vol = audio.volume;
    const pct = Math.round(vol * 100);

    this.add
      .text(GAME_W / 2, 240, 'Sound effects', {
        fontFamily: 'monospace',
        fontSize: '18px',
        color: '#eaf6f6',
      })
      .setOrigin(0.5)
      .setDepth(1);

    makeButton(this, GAME_W / 2 - 130, 300, '−', () => {
      audio.setVolume(audio.volume - 0.1);
      this.scene.restart();
    }, { width: 52, height: 52, fontSize: 24 });

    this.add
      .text(GAME_W / 2, 300, `${pct}%`, {
        fontFamily: 'monospace',
        fontSize: '24px',
        color: pct === 0 ? '#eb4d5b' : '#6fc3df',
      })
      .setOrigin(0.5)
      .setDepth(1);

    makeButton(this, GAME_W / 2 + 130, 300, '+', () => {
      audio.setVolume(audio.volume + 0.1);
      this.scene.restart();
    }, { width: 52, height: 52, fontSize: 24 });

    this.add
      .text(GAME_W / 2, 360, 'Muted at 0%. Volume is saved automatically.', {
        fontFamily: 'monospace',
        fontSize: '13px',
        color: '#8292b0',
      })
      .setOrigin(0.5)
      .setDepth(1);

    // preview the current sound
    makeButton(this, GAME_W / 2, 430, 'Test sound', () => audio.play('boom', { volume: 0.4 }), {
      width: 180,
      height: 40,
      fontSize: 15,
    });

    makeButton(this, GAME_W / 2, GAME_H - 60, 'Back', () => this.scene.start('MainMenuScene'), {
      width: 160,
      height: 44,
      fontSize: 17,
    });
  }
}
