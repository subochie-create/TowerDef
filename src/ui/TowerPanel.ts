import Phaser from 'phaser';
import type { TowerDef } from '../core/types';
import { GAME_W, GAME_H } from '../core/types';
import { drawBrassFrame, drawGearIcon } from './panel';

export interface TowerPanelCallbacks {
  onSelect(towerId: string): void;
  onCancel(): void;
}

interface TowerButton {
  id: string;
  bg: Phaser.GameObjects.Rectangle;
  icon: Phaser.GameObjects.Rectangle;
  name: Phaser.GameObjects.Text;
  cost: Phaser.GameObjects.Text;
  hotkey: Phaser.GameObjects.Text;
}

/** Bottom bar with one button per tower type. */
export class TowerPanel {
  private readonly bg: Phaser.GameObjects.Rectangle;
  private readonly iconG: Phaser.GameObjects.Graphics;
  private readonly buttons = new Map<string, TowerButton>();
  private selectedId: string | null = null;
  private gold = 0;
  private costOf: (id: string) => number;

  constructor(
    scene: Phaser.Scene,
    towers: TowerDef[],
    cb: TowerPanelCallbacks,
    costOf: (id: string) => number,
  ) {
    this.costOf = costOf;
    const h = GAME_H - 640;
    this.bg = scene.add
      .rectangle(GAME_W / 2, 640 + h / 2, GAME_W, h, 0x11151f, 0.95)
      .setDepth(60);
    drawBrassFrame(scene, GAME_W / 2, 640 + h / 2, GAME_W, h, 60, {
      rivets: false,
      rivetEvery: 64,
    });

    // Layout: reserve a left strip for the SpellBar, then split the rest.
    const SPELL_STRIP = 180;
    const slotW = Math.floor((GAME_W - SPELL_STRIP) / towers.length);
    const startX = SPELL_STRIP + slotW / 2;

    // gear accent on every tower icon (one shared graphics, above the plates)
    const iconG = scene.add.graphics().setDepth(63);
    this.iconG = iconG;

    towers.forEach((def, i) => {
      const x = startX + i * slotW;
      const y = 640 + h / 2;

      const bg = scene.add
        .rectangle(x, y, slotW - 8, h - 16, 0x1b2333, 1)
        .setStrokeStyle(1, 0x3a4664, 1)
        .setDepth(61)
        .setInteractive({ useHandCursor: true });
      bg.on('pointerdown', () => cb.onSelect(def.id));

      const icon = scene.add
        .rectangle(x - slotW / 2 + 24, y, 20, 20, def.color, 1)
        .setDepth(62);
      drawGearIcon(iconG, x - slotW / 2 + 24, y, 7, 0x1b1410, 0.6);
      const name = scene.add
        .text(x - slotW / 2 + 40, y - 13, def.name, {
          fontFamily: 'monospace',
          fontSize: '11px',
          color: '#eaf6f6',
          wordWrap: { width: slotW - 52 },
        })
        .setOrigin(0, 0.5)
        .setDepth(62);
      const cost = scene.add
        .text(x - slotW / 2 + 40, y + 14, `⚙ ${costOf(def.id)}`, {
          fontFamily: 'monospace',
          fontSize: '12px',
          color: '#d9a441',
        })
        .setOrigin(0, 0.5)
        .setDepth(62);
      const hotkey = scene.add
        .text(x + slotW / 2 - 20, y + 14, `[${def.hotkey}]`, {
          fontFamily: 'monospace',
          fontSize: '10px',
          color: '#8292b0',
        })
        .setOrigin(0.5)
        .setDepth(62);

      this.buttons.set(def.id, { id: def.id, bg, icon, name, cost, hotkey });
    });
  }

  setSelected(id: string | null): void {
    this.selectedId = id;
    this.refreshStyles();
  }

  setGold(gold: number): void {
    this.gold = gold;
    this.refreshStyles();
  }

  /** Update displayed costs (tree/perk modifiers can change them). */
  refreshCosts(): void {
    for (const btn of this.buttons.values()) {
      btn.cost.setText(`⚙ ${this.costOf(btn.id)}`);
    }
    this.refreshStyles();
  }

  private refreshStyles(): void {
    for (const btn of this.buttons.values()) {
      const affordable = this.gold >= this.costOf(btn.id);
      const selected = this.selectedId === btn.id;
      btn.bg.setFillStyle(selected ? 0x2e4a3a : 0x1b2333, 1);
      btn.bg.setStrokeStyle(selected ? 2 : 1, selected ? 0x6ab04c : 0x3a4664, 1);
      const alpha = affordable ? 1 : 0.45;
      btn.icon.setAlpha(alpha);
      btn.name.setAlpha(alpha);
      btn.cost.setAlpha(alpha);
      btn.cost.setColor(affordable ? '#d9a441' : '#eb4d5b');
      btn.hotkey.setAlpha(alpha);
    }
  }

  destroy(): void {
    this.bg.destroy();
    this.iconG.destroy();
    for (const btn of this.buttons.values()) {
      btn.bg.destroy();
      btn.icon.destroy();
      btn.name.destroy();
      btn.cost.destroy();
      btn.hotkey.destroy();
    }
    this.buttons.clear();
  }
}
