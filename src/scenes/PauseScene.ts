import Phaser from 'phaser';
import { GAME_W, GAME_H } from '../core/types';
import { makeButton, type UiButton } from '../ui/Button';
import { drawBrassFrame } from '../ui/panel';
import type { BattleData, RunStats } from './BattleScene';

/** Overlay launched on top of a paused BattleScene. */
export class PauseScene extends Phaser.Scene {
  constructor() {
    super('PauseScene');
  }

  create(data: BattleData): void {
    // Scene instances are reused: a previous pause can leave the abandon
    // confirm armed (its disarm timer dies with the scene), and one click
    // must never abandon a fresh run unconfirmed.
    this.abandonArmed = false;
    if (this.abandonTimer) {
      this.abandonTimer.remove(false);
      this.abandonTimer = undefined;
    }
    // restart must reproduce the exact run mode (endless/daily/challenge/
    // midBeatId), so forward everything except the pause snapshot
    const battleData: BattleData = { ...data };
    delete battleData.stats;

    this.add
      .rectangle(GAME_W / 2, GAME_H / 2, GAME_W, GAME_H, 0x000000, 0.6)
      .setDepth(100);

    this.add
      .rectangle(GAME_W / 2, GAME_H / 2, 440, 440, 0x1b2333, 1)
      .setStrokeStyle(1, 0x4a5878, 1)
      .setDepth(101);
    // brass frame so the pause panel matches the rest of the chrome
    drawBrassFrame(this, GAME_W / 2, GAME_H / 2, 440, 440, 101);

    this.add
      .text(GAME_W / 2, GAME_H / 2 - 160, 'PAUSED', {
        fontFamily: 'monospace',
        fontSize: '30px',
        color: '#d9a441',
      })
      .setOrigin(0.5)
      .setDepth(102);

    // ---- live run stats
    if (data.stats) this.renderStats(data.stats);

    // ---- buttons
    makeButton(
      this,
      GAME_W / 2,
      GAME_H / 2 + 45,
      'Resume',
      () => {
        this.scene.stop();
        this.scene.resume('BattleScene');
      },
      { width: 240, height: 44, fontSize: 18, depth: 102 },
    );

    makeButton(
      this,
      GAME_W / 2,
      GAME_H / 2 + 100,
      'Restart Map',
      () => {
        // stop the paused battle first, then start a fresh one
        this.deferredSwap('BattleScene', battleData);
      },
      { width: 240, height: 44, fontSize: 18, depth: 102 },
    );

    // quit is a two-step abandon confirm
    const quit = makeButton(
      this,
      GAME_W / 2,
      GAME_H / 2 + 155,
      'Abandon Run',
      () => this.confirmAbandon(quit),
      { width: 240, height: 44, fontSize: 18, depth: 102 },
    );

    this.input.keyboard?.once('keydown-ESC', () => {
      this.scene.stop();
      this.scene.resume('BattleScene');
    });
  }

  private renderStats(s: RunStats): void {
    const cx = GAME_W / 2;
    const top = GAME_H / 2 - 118;
    const rows: { label: string; value: string; color: string }[] = [
      { label: 'Wave', value: `${s.wave} / ${s.totalWaves}`, color: '#eaf6f6' },
      {
        label: 'Integrity',
        value: `${s.integrity} / ${s.maxIntegrity}`,
        color: s.integrity <= s.maxIntegrity * 0.34 ? '#eb4d5b' : '#6fc3df',
      },
      { label: 'Leaks', value: `${s.leaks}`, color: s.leaks ? '#eb4d5b' : '#6ab04c' },
      { label: 'Gold', value: `${s.gold}`, color: '#ffd369' },
      { label: 'Gold earned', value: `${s.goldEarned}`, color: '#8292b0' },
      { label: 'Towers built', value: `${s.towers}`, color: '#8292b0' },
    ];
    rows.forEach((r, i) => {
      const y = top + i * 22;
      this.add
        .text(cx - 150, y, r.label, {
          fontFamily: 'monospace',
          fontSize: '14px',
          color: '#8292b0',
        })
        .setOrigin(0, 0.5)
        .setDepth(102);
      this.add
        .text(cx + 150, y, r.value, {
          fontFamily: 'monospace',
          fontSize: '14px',
          color: r.color,
        })
        .setOrigin(1, 0.5)
        .setDepth(102);
    });
  }

  /**
   * Stop the paused battle and start `key` one tick later. Tearing a scene
   * down inside the pointer dispatch mutates display/input lists the input
   * manager may still be iterating; a throw there kills the RAF chain with
   * the tab alive (frozen canvas). Deferring one step keeps the swap out of
   * the event dispatch.
   */
  private deferredSwap(key: string, data?: BattleData): void {
    this.time.delayedCall(0, () => {
      this.scene.stop('BattleScene');
      this.scene.start(key, data);
    });
  }

  /** First click arms the confirm; second click abandons. */
  private abandonArmed = false;
  private abandonTimer?: Phaser.Time.TimerEvent;

  private confirmAbandon(button: UiButton): void {
    if (this.abandonArmed) {
      this.deferredSwap('MapSelectScene');
      return;
    }
    this.abandonArmed = true;
    button.label.setColor('#eb4d5b').setText('Sure? Click again');
    this.abandonTimer = this.time.delayedCall(2600, () => {
      if (!this.abandonArmed) return;
      this.abandonArmed = false;
      button.label.setColor('#eaf6f6').setText('Abandon Run');
    });
  }
}