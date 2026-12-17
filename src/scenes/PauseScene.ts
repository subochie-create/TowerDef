import Phaser from 'phaser';
import { GAME_W, GAME_H } from '../core/types';
import { makeButton } from '../ui/Button';
import type { BattleData } from './BattleScene';

interface PauseData extends BattleData {}

/** Overlay launched on top of a paused BattleScene. */
export class PauseScene extends Phaser.Scene {
  constructor() {
    super('PauseScene');
  }

  create(data: PauseData): void {
    const battleData: BattleData = {
      mapId: data.mapId,
      difficulty: data.difficulty,
      mods: data.mods,
      unlockedSpells: data.unlockedSpells,
    };

    this.add
      .rectangle(GAME_W / 2, GAME_H / 2, GAME_W, GAME_H, 0x000000, 0.6)
      .setDepth(100);

    const panel = this.add
      .rectangle(GAME_W / 2, GAME_H / 2, 360, 300, 0x1b2333, 1)
      .setStrokeStyle(1, 0x4a5878, 1)
      .setDepth(101);
    void panel;

    this.add
      .text(GAME_W / 2, GAME_H / 2 - 100, 'PAUSED', {
        fontFamily: 'monospace',
        fontSize: '30px',
        color: '#d9a441',
      })
      .setOrigin(0.5)
      .setDepth(102);

    makeButton(
      this,
      GAME_W / 2,
      GAME_H / 2 - 30,
      'Resume',
      () => {
        this.scene.stop();
        this.scene.resume('BattleScene');
      },
      { width: 220, height: 44, fontSize: 18 },
    ).bg.setDepth(102);

    makeButton(
      this,
      GAME_W / 2,
      GAME_H / 2 + 30,
      'Restart Map',
      () => {
        // stop the paused battle first, then start a fresh one
        this.scene.stop('BattleScene');
        this.scene.start('BattleScene', battleData);
      },
      { width: 220, height: 44, fontSize: 18 },
    ).bg.setDepth(102);

    makeButton(
      this,
      GAME_W / 2,
      GAME_H / 2 + 90,
      'Quit to Map Select',
      () => {
        this.scene.stop('BattleScene');
        this.scene.start('MapSelectScene');
      },
      { width: 220, height: 44, fontSize: 18 },
    ).bg.setDepth(102);

    this.input.keyboard?.once('keydown-ESC', () => {
      this.scene.stop();
      this.scene.resume('BattleScene');
    });
  }
}
