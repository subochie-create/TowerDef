import Phaser from 'phaser';
import { drawBlueprintBackground } from '../ui/panel';
import { GAME_W, GAME_H } from '../core/types';
import { achievements } from '../core/Achievements';
import { makeButton } from '../ui/Button';

const CARD_W = 296;
const CARD_H = 84;
const COLS = 4;

/** Achievements browser: earned entries lit in brass, the rest dimmed. */
export class AchievementsScene extends Phaser.Scene {
  constructor() {
    super('AchievementsScene');
  }

  create(): void {
    const defs = achievements.all();
    const count = achievements.count();

    drawBlueprintBackground(this);
    this.add
      .text(GAME_W / 2, 34, 'ACHIEVEMENTS', {
        fontFamily: 'monospace',
        fontSize: '28px',
        color: '#d9a441',
      })
      .setOrigin(0.5)
      .setDepth(1);
    this.add
      .text(GAME_W / 2, 66, `${count}/${defs.length} unlocked`, {
        fontFamily: 'monospace',
        fontSize: '14px',
        color: '#8292b0',
      })
      .setOrigin(0.5)
      .setDepth(1);

    defs.forEach((def, i) => {
      const col = i % COLS;
      const row = Math.floor(i / COLS);
      this.renderCard(
        def.title,
        def.description,
        achievements.isUnlocked(def.id),
        24 + col * (CARD_W + 12),
        96 + row * (CARD_H + 10),
      );
    });

    makeButton(this, GAME_W - 90, GAME_H - 30, 'Back', () => this.scene.start('MainMenuScene'), {
      width: 120,
      height: 36,
      fontSize: 15,
    });
  }

  private renderCard(
    title: string,
    description: string,
    unlocked: boolean,
    x: number,
    y: number,
  ): void {
    this.add
      .rectangle(x + CARD_W / 2, y + CARD_H / 2, CARD_W, CARD_H, unlocked ? 0x20283a : 0x161d2b, 1)
      .setStrokeStyle(1, unlocked ? 0xd9a441 : 0x232c40, unlocked ? 0.9 : 0.6)
      .setDepth(1);

    // status mark: generated trophy when available, emoji fallback
    if (unlocked && this.textures.exists('ui_trophy')) {
      this.add
        .image(x + 14, y + CARD_H / 2, 'ui_trophy')
        .setScale(28 / 64)
        .setDepth(2);
    } else {
      this.add
        .text(x + 14, y + CARD_H / 2, unlocked ? '🏆' : '🔒', {
          fontSize: unlocked ? '22px' : '18px',
        })
        .setOrigin(0.5)
        .setDepth(2)
        .setAlpha(unlocked ? 1 : 0.5);
    }

    this.add
      .text(x + 40, y + 12, title, {
        fontFamily: 'monospace',
        fontSize: '14px',
        color: unlocked ? '#e8b451' : '#5a6884',
      })
      .setOrigin(0, 0)
      .setDepth(2);

    this.add
      .text(x + 40, y + 34, description, {
        fontFamily: 'monospace',
        fontSize: '10px',
        color: unlocked ? '#9aa6bd' : '#39445e',
        wordWrap: { width: CARD_W - 54 },
      })
      .setOrigin(0, 0)
      .setDepth(2);
  }
}