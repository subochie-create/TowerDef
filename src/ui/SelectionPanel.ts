import Phaser from 'phaser';
import type { Tower } from '../entities/Tower';
import { makeButton, type UiButton } from './Button';
import { drawBrassFrame } from './panel';

export interface SelectionPanelCallbacks {
  onUpgrade(): void;
  onSell(): void;
  onCycleTargeting(): void;
}

const PANEL_W = 250;
const PANEL_H = 268;
const PANEL_X = 1280 - PANEL_W / 2 - 12;
const PANEL_Y = 64 + 16 + PANEL_H / 2;
/** Button centres relative to PANEL_Y; 46px pitch keeps the 44px hit
 *  bands 2px clear of each other (stacked pads used to overlap). */
const BTN_Y_TARGETING = 6;
const BTN_Y_UPGRADE = 52;
const BTN_Y_SELL = 98;

/**
 * Panel rect in world coordinates — the single source of truth shared with
 * BattleScene.isOverUi (review R19: the input gate used to hardcode magic
 * numbers that had already drifted 4px off these constants, plus an
 * off-by-one at the panel's left edge).
 */
export function selectionPanelRect(): {
  left: number;
  right: number;
  top: number;
  bottom: number;
} {
  return {
    left: PANEL_X - PANEL_W / 2,
    right: PANEL_X + PANEL_W / 2,
    top: PANEL_Y - PANEL_H / 2,
    bottom: PANEL_Y + PANEL_H / 2,
  };
}

/** True when (x, y) falls inside the selection panel's rect (edges inclusive). */
export function isOverSelectionPanel(x: number, y: number): boolean {
  const r = selectionPanelRect();
  return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
}

/** Right-side panel for the selected tower: stats, upgrade, sell, targeting. */
export class SelectionPanel {
  private readonly bg: Phaser.GameObjects.Rectangle;
  private readonly frame: Phaser.GameObjects.Graphics | Phaser.GameObjects.NineSlice;
  private readonly title: Phaser.GameObjects.Text;
  private readonly tierText: Phaser.GameObjects.Text;
  private readonly stats: Phaser.GameObjects.Text;
  private readonly targetingBtn: UiButton;
  private readonly upgradeBtn: UiButton;
  private readonly sellBtn: UiButton;
  private tower: Tower | null = null;

  constructor(scene: Phaser.Scene, cb: SelectionPanelCallbacks) {
    this.bg = scene.add
      .rectangle(PANEL_X, PANEL_Y, PANEL_W, PANEL_H, 0x11151f, 0.95)
      .setDepth(60)
      .setVisible(false);
    this.frame = drawBrassFrame(scene, PANEL_X, PANEL_Y, PANEL_W, PANEL_H, 60);
    this.frame.setVisible(false);

    // name left + tier chip right: one 17px title line overflowed the panel
    // for "Workshop · Tier 3"
    this.title = scene.add
      .text(PANEL_X - PANEL_W / 2 + 14, PANEL_Y - PANEL_H / 2 + 22, '', {
        fontFamily: 'monospace',
        fontSize: '16px',
        color: '#eaf6f6',
      })
      .setOrigin(0, 0.5)
      .setDepth(61)
      .setVisible(false);
    this.tierText = scene.add
      .text(PANEL_X + PANEL_W / 2 - 14, PANEL_Y - PANEL_H / 2 + 22, '', {
        fontFamily: 'monospace',
        fontSize: '12px',
        color: '#8292b0',
      })
      .setOrigin(1, 0.5)
      .setDepth(61)
      .setVisible(false);

    this.stats = scene.add
      .text(PANEL_X - PANEL_W / 2 + 14, PANEL_Y - PANEL_H / 2 + 38, '', {
        fontFamily: 'monospace',
        fontSize: '13px',
        color: '#aeb9d0',
        lineSpacing: 4,
      })
      .setOrigin(0, 0)
      .setDepth(61)
      .setVisible(false);

    this.targetingBtn = makeButton(
      scene,
      PANEL_X,
      PANEL_Y + BTN_Y_TARGETING,
      'Targeting: first',
      cb.onCycleTargeting,
      { width: PANEL_W - 28, height: 34, fontSize: 14 },
    );
    this.upgradeBtn = makeButton(scene, PANEL_X, PANEL_Y + BTN_Y_UPGRADE, 'Upgrade', cb.onUpgrade, {
      width: PANEL_W - 28,
      height: 36,
      fontSize: 14,
    });
    this.sellBtn = makeButton(scene, PANEL_X, PANEL_Y + BTN_Y_SELL, 'Sell', cb.onSell, {
      width: PANEL_W - 28,
      height: 34,
      fontSize: 14,
      bg: 0x4a2a2a,
    });

    this.setButtonsVisible(false);
  }

  show(tower: Tower): void {
    this.tower = tower;
    this.bg.setVisible(true);
    this.frame.setVisible(true);
    this.title.setVisible(true);
    this.tierText.setVisible(true);
    this.stats.setVisible(true);
    this.setButtonsVisible(true);
    this.refresh();
  }

  hide(): void {
    this.tower = null;
    this.bg.setVisible(false);
    this.frame.setVisible(false);
    this.title.setVisible(false);
    this.tierText.setVisible(false);
    this.stats.setVisible(false);
    this.setButtonsVisible(false);
  }

  /** Re-render after gold changes / upgrades / overclock. */
  refresh(): void {
    const t = this.tower;
    if (!t) return;
    this.title.setText(t.def.name);
    this.tierText.setText(`T${t.tier + 1}`);

    if (t.isSupport && t.support) {
      this.stats.setText(
        [
          `aura radius  ${t.support.auraRadius}`,
          `+${Math.round(t.support.fireRateBonus * 100)}% fire rate`,
          `+${Math.round(t.support.rangeBonus * 100)}% range`,
          '',
          'does not attack',
        ].join('\n'),
      );
      this.targetingBtn.setText('Support aura (passive)');
      this.targetingBtn.setEnabled(false);
    } else {
      const extra: string[] = [];
      if (t.stats.splashRadius) extra.push(`splash ${Math.round(t.splashRadius)}`);
      if (t.stats.chainJumps) extra.push(`chain ×${t.stats.chainJumps}`);
      if (t.stats.slowFactor) extra.push(`slow ${Math.round((1 - t.stats.slowFactor) * 100)}%`);
      if (t.stats.poisonDps) extra.push(`poison ${t.stats.poisonDps}/s`);
      if (t.stats.armorPierce) extra.push(`pierce ${t.stats.armorPierce}`);
      this.stats.setText(
        [
          `damage   ${t.damage.toFixed(0)}`,
          `rate     ${t.fireRate.toFixed(2)}/s`,
          `range    ${t.range.toFixed(0)}`,
          extra.length ? extra.join('  ') : '',
          t.def.targetsAir && t.def.targetsGround
            ? 'hits air + ground'
            : t.def.targetsAir
              ? 'air only'
              : t.def.targetsGround
                ? 'ground only'
                : '',
        ]
          .filter(Boolean)
          .join('\n'),
      );
      this.targetingBtn.setText(`Targeting: ${t.targeting}`);
      this.targetingBtn.setEnabled(true);
    }

    if (t.maxTier) {
      this.upgradeBtn.setText('Max tier');
      this.upgradeBtn.setEnabled(false);
    } else {
      const cost = t.upgradeCost ?? 0;
      this.upgradeBtn.setText(`Upgrade ⚙${cost}`);
      this.upgradeBtn.setEnabled(true);
    }
    this.sellBtn.setText(`Sell ⚙${t.refund}`);
  }

  private setButtonsVisible(v: boolean): void {
    for (const b of [this.targetingBtn, this.upgradeBtn, this.sellBtn]) {
      b.bg.setVisible(v);
      b.label.setVisible(v);
    }
  }

  destroy(): void {
    this.bg.destroy();
    this.frame.destroy();
    this.title.destroy();
    this.tierText.destroy();
    this.stats.destroy();
    this.targetingBtn.destroy();
    this.upgradeBtn.destroy();
    this.sellBtn.destroy();
  }
}
