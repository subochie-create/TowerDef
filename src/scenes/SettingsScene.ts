import Phaser from 'phaser';
import { audio } from '../core/AudioManager';
import { GAME_W, GAME_H } from '../core/types';
import { makeButton } from '../ui/Button';

/** Audio/settings screen. Volumes are persisted in the save (settings.sfx/music). */
export class SettingsScene extends Phaser.Scene {
  constructor() {
    super('SettingsScene');
  }

  create(): void {
    this.add.rectangle(GAME_W / 2, GAME_H / 2, GAME_W, GAME_H, 0x0f1626).setDepth(0);
    this.add
      .text(GAME_W / 2, 90, 'SETTINGS', {
        fontFamily: 'monospace',
        fontSize: '34px',
        color: '#d9a441',
      })
      .setOrigin(0.5)
      .setDepth(1);

    this.renderVolumeRow(200, 'Sound effects', audio.volume, (v) => {
      audio.setVolume(v);
      this.scene.restart();
    });

    this.renderVolumeRow(340, 'Music (looping theme)', audio.musicVolumeCurrent, (v) => {
      audio.setMusicVolume(v);
      this.scene.restart();
    });

    this.add
      .text(GAME_W / 2, 452, 'Muted at 0%. Volumes are saved automatically.', {
        fontFamily: 'monospace',
        fontSize: '13px',
        color: '#8292b0',
      })
      .setOrigin(0.5)
      .setDepth(1);

    // previews
    makeButton(this, GAME_W / 2 - 110, 510, 'Test sfx', () => audio.play('boom', { volume: 0.4 }), {
      width: 180,
      height: 40,
      fontSize: 15,
    });
    makeButton(this, GAME_W / 2 + 110, 510, 'Test music', () => audio.startMusic(), {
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

  private renderVolumeRow(
    y: number,
    label: string,
    value: number,
    onChange: (v: number) => void,
  ): void {
    const pct = Math.round(value * 100);

    this.add
      .text(GAME_W / 2, y, label, {
        fontFamily: 'monospace',
        fontSize: '18px',
        color: '#eaf6f6',
      })
      .setOrigin(0.5)
      .setDepth(1);

    makeButton(
      this,
      GAME_W / 2 - 130,
      y + 56,
      '−',
      () => onChange(value - 0.1),
      { width: 52, height: 52, fontSize: 24 },
    );

    this.add
      .text(GAME_W / 2, y + 56, `${pct}%`, {
        fontFamily: 'monospace',
        fontSize: '24px',
        color: pct === 0 ? '#eb4d5b' : '#6fc3df',
      })
      .setOrigin(0.5)
      .setDepth(1);

    makeButton(
      this,
      GAME_W / 2 + 130,
      y + 56,
      '+',
      () => onChange(value + 0.1),
      { width: 52, height: 52, fontSize: 24 },
    );
  }
}
