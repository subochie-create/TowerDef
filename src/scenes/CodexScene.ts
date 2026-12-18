import Phaser from 'phaser';
import { drawBlueprintBackground } from '../ui/panel';
import { GAME_W, GAME_H } from '../core/types';
import { CODEX } from '../data';
import { saveManager } from '../core/SaveManager';
import { makeButton } from '../ui/Button';
import { PORTRAIT_KEYS } from '../art/config';

const CATEGORY_ORDER = ['lore', 'character', 'tower', 'enemy', 'spell'] as const;

const CARD_W = 296;
const CARD_H = 78;
const COLS = 4;
/** 4 columns × 6 rows fits above the pager row with clearance. */
const PAGE_SIZE = COLS * 6;

/** Codex entries in display order (category groups, then data order). */
function orderedEntries(): typeof CODEX {
  return CATEGORY_ORDER.flatMap((category) => CODEX.filter((c) => c.category === category));
}

/** Codex browser: discovered entries in full, the rest as "???", paginated. */
export class CodexScene extends Phaser.Scene {
  constructor() {
    super('CodexScene');
  }

  create(data?: { page?: number }): void {
    const save = saveManager.load();
    const unlocked = new Set(save.codex);
    const pages = Math.max(1, Math.ceil(orderedEntries().length / PAGE_SIZE));
    const page = Math.min(Math.max(0, data?.page ?? 0), pages - 1);

    drawBlueprintBackground(this);
    this.add
      .text(GAME_W / 2, 34, 'CODEX', {
        fontFamily: 'monospace',
        fontSize: '28px',
        color: '#d9a441',
      })
      .setOrigin(0.5)
      .setDepth(1);

    const found = CODEX.filter((c) => unlocked.has(c.id)).length;
    this.add
      .text(GAME_W / 2, 66, `${found}/${CODEX.length} entries discovered`, {
        fontFamily: 'monospace',
        fontSize: '14px',
        color: '#8292b0',
      })
      .setOrigin(0.5)
      .setDepth(1);

    // flat grid, category-colored borders; order follows CATEGORY_ORDER
    const slice = orderedEntries().slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
    slice.forEach((entry, i) => {
      const col = i % COLS;
      const row = Math.floor(i / COLS);
      this.renderCard(entry, unlocked.has(entry.id), 24 + col * (CARD_W + 12), 96 + row * (CARD_H + 10));
    });

    if (pages > 1) {
      makeButton(this, GAME_W / 2 - 80, GAME_H - 30, '‹', () => this.scene.restart({ page: page - 1 }), {
        width: 44,
        height: 36,
        fontSize: 18,
      });
      this.add
        .text(GAME_W / 2, GAME_H - 30, `Page ${page + 1}/${pages}`, {
          fontFamily: 'monospace',
          fontSize: '14px',
          color: '#8292b0',
        })
        .setOrigin(0.5)
        .setDepth(2);
      makeButton(this, GAME_W / 2 + 80, GAME_H - 30, '›', () => this.scene.restart({ page: page + 1 }), {
        width: 44,
        height: 36,
        fontSize: 18,
      });
    }

    makeButton(this, GAME_W - 90, GAME_H - 30, 'Back', () => this.scene.start('MainMenuScene'), {
      width: 120,
      height: 36,
      fontSize: 15,
    });
  }

  private renderCard(
    entry: { id: string; title: string; text: string; category: string },
    unlocked: boolean,
    x: number,
    y: number,
  ): void {
    const categoryColors: Record<string, number> = {
      lore: 0x8292b0,
      character: 0x4ecca3,
      tower: 0xd9a441,
      enemy: 0xeb4d5b,
      spell: 0x6fc3df,
    };
    const color = categoryColors[entry.category] ?? 0x8292b0;

    this.add
      .rectangle(x + CARD_W / 2, y + CARD_H / 2, CARD_W, CARD_H, 0x1b2333, 1)
      .setStrokeStyle(1, unlocked ? color : 0x232c40, unlocked ? 0.8 : 0.6)
      .setDepth(1);

    // character entries show their dialogue portrait on the right
    const portraitKey = entry.category === 'character' ? PORTRAIT_KEYS[entry.title] : undefined;
    const hasPortrait = !!portraitKey && this.textures.exists(portraitKey);
    const textW = hasPortrait ? CARD_W - 92 : CARD_W - 20;

    this.add
      .text(x + 10, y + 8, unlocked ? entry.title : '???', {
        fontFamily: 'monospace',
        fontSize: '14px',
        color: unlocked ? '#eaf6f6' : '#3a4664',
      })
      .setOrigin(0, 0)
      .setDepth(2);

    this.add
      .text(x + 10, y + 30, unlocked ? entry.text : 'Keep fighting to discover this entry.', {
        fontFamily: 'monospace',
        fontSize: '10px',
        color: unlocked ? '#8292b0' : '#2a3550',
        wordWrap: { width: textW },
      })
      .setOrigin(0, 0)
      .setDepth(2);

    if (hasPortrait) {
      // 112px source scaled to a 62px thumbnail, right-aligned in the card
      this.add
        .image(x + CARD_W - 40, y + CARD_H / 2, portraitKey!)
        .setScale(62 / 112)
        .setDepth(2);
    }
  }
}
