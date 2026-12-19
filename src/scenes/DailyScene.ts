import Phaser from 'phaser';
import { drawBlueprintBackground } from '../ui/panel';
import { GAME_W, GAME_H } from '../core/types';
import { getDaily, todayKey } from '../core/Daily';
import { DIFFICULTIES } from '../core/Difficulty';
import { mapById, nodeById } from '../data';
import { saveManager } from '../core/SaveManager';
import { makeButton } from '../ui/Button';
import { computeModifiers } from '../core/Balance';

/**
 * Daily challenge briefing: today's seeded siege (map, difficulty,
 * modifiers) plus the local best, with a launch button. Same challenge
 * for every player on a given date.
 */
export class DailyScene extends Phaser.Scene {
  constructor() {
    super('DailyScene');
  }

  /** the day-key this briefing was rendered for (review R9) */
  private displayedKey = '';
  /** ~1 Hz accumulator for the midnight-rollover check */
  private dayCheckTimer = 0;

  create(): void {
    const challenge = getDaily(todayKey());
    this.displayedKey = challenge.key;
    this.dayCheckTimer = 0;
    const map = mapById.get(challenge.mapId)!;
    const diff = DIFFICULTIES[challenge.difficulty];
    const best = saveManager.load().dailyBest?.[challenge.key];

    drawBlueprintBackground(this);

    this.add
      .text(GAME_W / 2, 56, 'DAILY CHALLENGE', {
        fontFamily: 'monospace',
        fontSize: '30px',
        color: '#d9a441',
      })
      .setOrigin(0.5)
      .setDepth(1);
    this.add
      .text(GAME_W / 2, 92, `${challenge.key} — the same siege for every engineer`, {
        fontFamily: 'monospace',
        fontSize: '14px',
        color: '#8292b0',
      })
      .setOrigin(0.5)
      .setDepth(1);

    // briefing panel
    const panelW = 640;
    const panelH = 360;
    const cx = GAME_W / 2;
    const cy = 320;
    this.add
      .rectangle(cx, cy, panelW, panelH, 0x141a26, 0.8)
      .setStrokeStyle(1, 0x4a5878, 1)
      .setDepth(1);

    const rows: { label: string; value: string; color: string }[] = [
      { label: 'MAP', value: `${map.name} (Act ${map.act})`, color: '#eaf6f6' },
      { label: 'DIFFICULTY', value: diff.label, color: '#e8b451' },
    ];
    let y = cy - panelH / 2 + 44;
    for (const row of rows) {
      this.add
        .text(cx - panelW / 2 + 40, y, row.label, {
          fontFamily: 'monospace',
          fontSize: '13px',
          color: '#5a6884',
        })
        .setOrigin(0, 0.5)
        .setDepth(2);
      this.add
        .text(cx - panelW / 2 + 200, y, row.value, {
          fontFamily: 'monospace',
          fontSize: '17px',
          color: row.color,
        })
        .setOrigin(0, 0.5)
        .setDepth(2);
      y += 44;
    }

    // modifiers
    this.add
      .text(cx - panelW / 2 + 40, y, 'MODIFIERS', {
        fontFamily: 'monospace',
        fontSize: '13px',
        color: '#5a6884',
      })
      .setOrigin(0, 0.5)
      .setDepth(2);
    y += 26;
    for (const m of challenge.modifiers) {
      this.add
        .text(cx - panelW / 2 + 56, y, `⚙ ${m.name}`, {
          fontFamily: 'monospace',
          fontSize: '16px',
          color: '#5ad6ab',
        })
        .setOrigin(0, 0.5)
        .setDepth(2);
      this.add
        .text(cx - panelW / 2 + 320, y, m.desc, {
          fontFamily: 'monospace',
          fontSize: '14px',
          color: '#9aa6bd',
        })
        .setOrigin(0, 0.5)
        .setDepth(2);
      y += 30;
    }

    // best score
    y += 14;
    this.add
      .text(cx - panelW / 2 + 40, y, "TODAY'S BEST", {
        fontFamily: 'monospace',
        fontSize: '13px',
        color: '#5a6884',
      })
      .setOrigin(0, 0.5)
      .setDepth(2);
    this.add
      .text(cx - panelW / 2 + 200, y, best ? `Score ${best.score}${best.won ? ' — held the line' : ` — overrun (wave ${best.wavesCleared})`}` : 'No record yet — set one!', {
        fontFamily: 'monospace',
        fontSize: '15px',
        color: best ? '#d9a441' : '#8292b0',
      })
      .setOrigin(0, 0.5)
      .setDepth(2);

    makeButton(this, GAME_W / 2, GAME_H - 110, 'Start Siege', () => this.start(), {
      width: 240,
      height: 50,
      fontSize: 20,
    });
    makeButton(this, GAME_W / 2, GAME_H - 48, 'Back', () => this.scene.start('MainMenuScene'), {
      width: 140,
      height: 38,
      fontSize: 15,
    });
  }

  /**
   * Crossing UTC midnight while browsing must not leave the briefing stale:
   * re-check the day at ~1 Hz and re-render when it rolls over (review R9).
   */
  update(_time: number, delta: number): void {
    this.dayCheckTimer += delta;
    if (this.dayCheckTimer < 1000) return;
    this.dayCheckTimer = 0;
    if (todayKey() !== this.displayedKey) this.scene.restart();
  }

  /**
   * Launch today's siege with the player's current skill-tree build. The
   * challenge is re-derived at CLICK time so a midnight crossing mid-browse
   * launches (and records) today's challenge, not the stale briefing's
   * (review R9 — the update() rollover check keeps the display honest too).
   */
  private start(): void {
    const challenge = getDaily(todayKey());
    const save = saveManager.load();
    const mods = computeModifiers(
      save.tree.map((id) => nodeById.get(id)).filter((n) => n !== undefined),
    );
    this.scene.start('BattleScene', {
      mapId: challenge.mapId,
      difficulty: challenge.difficulty,
      challenge: challenge.mods,
      dailyKey: challenge.key,
      mods,
      unlockedSpells: save.unlockedSpells,
    });
  }
}