import Phaser from 'phaser';
import { audio } from '../core/AudioManager';
import { GAME_W, GAME_H } from '../core/types';
import { saveManager, type SaveSettings } from '../core/SaveManager';
import { makeButton } from '../ui/Button';
import { drawBlueprintBackground } from '../ui/panel';

const QUALITY_ORDER: SaveSettings['quality'][] = ['low', 'medium', 'high'];

/** Audio/settings screen. Settings are persisted in the save. */
export class SettingsScene extends Phaser.Scene {
  constructor() {
    super('SettingsScene');
  }

  create(): void {
    drawBlueprintBackground(this);
    this.add
      .text(GAME_W / 2, 90, 'SETTINGS', {
        fontFamily: 'monospace',
        fontSize: '34px',
        color: '#d9a441',
      })
      .setOrigin(0.5)
      .setDepth(1);

    this.renderVolumeRow(170, 'Sound effects', audio.volume, (v) => {
      audio.setVolume(v);
      this.scene.restart();
    });

    this.renderVolumeRow(290, 'Music (looping theme)', audio.musicVolumeCurrent, (v) => {
      audio.setMusicVolume(v);
      this.scene.restart();
    });

    // particle quality (cycles low → medium → high)
    const quality = saveManager.load().settings.quality ?? 'high';
    this.add
      .text(GAME_W / 2, 410, 'Particle quality', {
        fontFamily: 'monospace',
        fontSize: '18px',
        color: '#eaf6f6',
      })
      .setOrigin(0.5)
      .setDepth(1);
    makeButton(
      this,
      GAME_W / 2,
      466,
      `Particles: ${quality[0].toUpperCase()}${quality.slice(1)}`,
      () => this.cycleQuality(),
      { width: 240, height: 48, fontSize: 16 },
    );

    this.add
      .text(GAME_W / 2, 524, 'Muted at 0%. Settings are saved automatically.', {
        fontFamily: 'monospace',
        fontSize: '13px',
        color: '#8292b0',
      })
      .setOrigin(0.5)
      .setDepth(1);

    // previews
    makeButton(this, GAME_W / 2 - 110, 570, 'Test sfx', () => audio.play('boom', { volume: 0.4 }), {
      width: 180,
      height: 40,
      fontSize: 15,
    });
    makeButton(this, GAME_W / 2 + 110, 570, 'Test music', () => audio.startMusic(), {
      width: 180,
      height: 40,
      fontSize: 15,
    });

    makeButton(this, GAME_W / 2, GAME_H - 56, 'Back', () => this.scene.start('MainMenuScene'), {
      width: 160,
      height: 44,
      fontSize: 17,
    });
  }

  private cycleQuality(): void {
    saveManager.update((d) => {
      const cur = QUALITY_ORDER.indexOf(d.settings.quality ?? 'high');
      d.settings.quality = QUALITY_ORDER[(cur + 1) % QUALITY_ORDER.length];
    });
    this.scene.restart();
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
