// @vitest-environment jsdom
// SelectionPanel imports Phaser (UMD dist under vitest), so this needs jsdom.
import { describe, expect, it } from 'vitest';
import { isOverSelectionPanel, selectionPanelRect } from '../src/ui/SelectionPanel';

/**
 * R19: BattleScene.isOverUi must gate on the panel's REAL geometry. These
 * pins lock the exported rect against the panel constants (PANEL_W=250,
 * PANEL_H=268, PANEL_X=1143, PANEL_Y=214 → x∈[1018,1268], y∈[80,348]); the
 * old magic numbers had already drifted 4px below the panel bottom.
 */
describe('SelectionPanel geometry (R19)', () => {
  it('rect matches the panel constants (drift pin)', () => {
    expect(selectionPanelRect()).toEqual({ left: 1018, right: 1268, top: 80, bottom: 348 });
  });

  it('contains() flips at the rect edges (inclusive)', () => {
    expect(isOverSelectionPanel(1018, 80)).toBe(true); // top-left corner
    expect(isOverSelectionPanel(1268, 348)).toBe(true); // bottom-right corner
    expect(isOverSelectionPanel(1143, 214)).toBe(true); // centre
    expect(isOverSelectionPanel(1017, 214)).toBe(false); // 1px left of panel
    expect(isOverSelectionPanel(1269, 214)).toBe(false); // 1px right
    expect(isOverSelectionPanel(1143, 79)).toBe(false); // 1px above
    expect(isOverSelectionPanel(1143, 349)).toBe(false); // 1px below — the old gate over-blocked to 352
  });
});
