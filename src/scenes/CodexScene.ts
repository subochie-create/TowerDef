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
    // scene instances are reused: plate objects from a previous visit were
    // destroyed with the scene — never touch them again
    this.plateObjects = [];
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

  private plateObjects: Phaser.GameObjects.GameObject[] = [];

  /** Full-screen plate viewer for discovered lore entries. */
  private openPlate(title: string, text: string, plateKey: string): void {
    this.closePlate();
    const objs: Phaser.GameObjects.GameObject[] = [];
    objs.push(
      this.add
        .rectangle(GAME_W / 2, GAME_H / 2, GAME_W, GAME_H, 0x000000, 0.82)
        .setDepth(70),
      // 640×400 source at 1.25× → 800×500, spanning y 50..550
      this.add.image(GAME_W / 2, 300, plateKey).setScale(1.25).setDepth(71),
      this.add
        .text(GAME_W / 2, 42, title, {
          fontFamily: 'monospace',
          fontSize: '22px',
          color: '#d9a441',
        })
        .setOrigin(0.5)
        .setDepth(71),
      this.add
        .text(GAME_W / 2, 578, text, {
          fontFamily: 'monospace',
          fontSize: '13px',
          color: '#aeb9d0',
          wordWrap: { width: 800 },
          align: 'center',
        })
        .setOrigin(0.5, 0)
        .setDepth(71),
    );
    const close = makeButton(this, GAME_W / 2, GAME_H - 34, 'Close', () => this.closePlate(), {
      width: 140,
      height: 38,
      fontSize: 15,
      depth: 72,
    });
    objs.push(close.bg, close.label);
    this.plateObjects = objs;
  }

  private closePlate(): void {
    for (const o of this.plateObjects) o.destroy();
    this.plateObjects = [];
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

    const card = this.add
      .rectangle(x + CARD_W / 2, y + CARD_H / 2, CARD_W, CARD_H, 0x1b2333, 1)
      .setStrokeStyle(1, unlocked ? color : 0x232c40, unlocked ? 0.8 : 0.6)
      .setDepth(1);

    // discovered lore entries open the illustrated plate overlay
    const plateKey =
      entry.category === 'lore' && unlocked ? `lore_${entry.id.slice('lore-'.length)}` : null;
    if (plateKey && this.textures.exists(plateKey)) {
      card.setInteractive({ useHandCursor: true });
      card.on('pointerdown', () => this.openPlate(entry.title, entry.text, plateKey));
      this.add
        .text(x + CARD_W - 10, y + CARD_H - 8, 'view plate ⧉', {
          fontFamily: 'monospace',
          fontSize: '9px',
          color: '#71809f',
        })
        .setOrigin(1, 1)
        .setDepth(2);
    }

    // character entries show their dialogue portrait on the right — only
    // once discovered (locked cards were wearing portraits before)
    const portraitKey =
      entry.category === 'character' && unlocked ? PORTRAIT_KEYS[entry.title] : undefined;
    const hasPortrait = !!portraitKey && this.textures.exists(portraitKey);
    const textW = hasPortrait ? CARD_W - 70 : CARD_W - 20;

    this.add
      .text(x + 10, y + 8, unlocked ? entry.title : '???', {
        fontFamily: 'monospace',
        fontSize: '14px',
        color: unlocked ? '#eaf6f6' : '#3a4664',
      })
      .setOrigin(0, 0)
      .setDepth(2);

    // body fits the card: shrink the font while it overflows the body area,
    // then clamp at a word boundary as a last resort (long bios used to run
    // out of the 78px card and paint over the row below)
    const maxH = CARD_H - 32;
    const body = this.add
      .text(x + 10, y + 28, unlocked ? entry.text : 'Keep fighting to discover this entry.', {
        fontFamily: 'monospace',
        fontSize: '10px',
        color: unlocked ? '#8292b0' : '#3d4a66',
        wordWrap: { width: textW },
      })
      .setOrigin(0, 0)
      .setDepth(2);
    let fs = 10;
    while (fs > 8 && body.height > maxH) {
      fs -= 1;
      body.setFontSize(fs);
    }
    if (unlocked && body.height > maxH) {
      const charsPerLine = Math.max(10, Math.floor(textW / (fs * 0.6)));
      const maxLines = Math.max(1, Math.floor(maxH / (fs * 1.2)));
      let cut = entry.text.slice(0, charsPerLine * maxLines - 1);
      const sp = cut.lastIndexOf(' ');
      if (sp > 20) cut = cut.slice(0, sp);
      body.setText(`${cut}…`);
    }

    if (hasPortrait) {
      // 112px source scaled to a 44px thumbnail, right-aligned in the card
      this.add
        .image(x + CARD_W - 32, y + CARD_H / 2, portraitKey!)
        .setScale(44 / 112)
        .setDepth(2);
    }
  }
}
