import Phaser from 'phaser';
import { drawBlueprintBackground } from '../ui/panel';
import { audio } from '../core/AudioManager';
import { GAME_W, GAME_H } from '../core/types';
import { saveManager } from '../core/SaveManager';
import { makeButton } from '../ui/Button';
import { achievements } from '../core/Achievements';
import { bus } from '../core/bus';
import { showAchievementToast } from '../ui/toast';

export class MainMenuScene extends Phaser.Scene {
  constructor() {
    super('MainMenuScene');
  }

  create(): void {
    // Browsers require a gesture before audio can start — hook the first click.
    this.input.once('pointerdown', () => audio.startMusic());

    // surface achievement unlocks that happen while browsing menus
    const offToast = bus.on('achievement:unlocked', (e) => showAchievementToast(this, e.id));
    this.events.once('shutdown', offToast);

    // Full-bleed key art when present; otherwise the greybox blueprint fallback.
    const hasArt = this.textures.exists('menu_keyart');
    if (hasArt) {
      // 1280×720 source = exact native fit, no scaling needed
      this.add.image(GAME_W / 2, GAME_H / 2, 'menu_keyart').setDepth(0);
      this.drawMenuScrim();
    } else {
      drawBlueprintBackground(this);
      // decorative gear rings
      const deco = this.add.graphics().setDepth(0);
      deco.lineStyle(2, 0x2a3550, 0.6);
      for (const [x, y, r] of [
        [140, 560, 90],
        [1150, 140, 120],
        [1080, 620, 60],
      ] as const) {
        deco.strokeCircle(x, y, r);
        deco.strokeCircle(x, y, r * 0.6);
      }
    }

    // drop shadow keeps the title legible over the busy art
    const shadow: Phaser.Types.GameObjects.Text.TextShadow = {
      offsetX: 0,
      offsetY: 3,
      color: '#000000',
      blur: 8,
      fill: true,
      stroke: false,
    };

    this.add
      .text(GAME_W / 2, 200, 'BRASSHOLD', {
        fontFamily: 'monospace',
        fontSize: '72px',
        color: '#e8b451',
        shadow,
      })
      .setOrigin(0.5)
      .setDepth(2);
    this.add
      .text(GAME_W / 2, 268, 'S I E G E', {
        fontFamily: 'monospace',
        fontSize: '40px',
        color: '#5ad6ab',
        shadow,
      })
      .setOrigin(0.5)
      .setDepth(2);
    this.add
      .text(GAME_W / 2, 330, 'A steampunk tower defense', {
        fontFamily: 'monospace',
        fontSize: '16px',
        color: '#d3dae6',
        shadow,
      })
      .setOrigin(0.5)
      .setDepth(2);

    const save = saveManager.load();
    const achCount = `${achievements.count()}/${achievements.all().length}`;
    makeButton(this, GAME_W / 2, 376, 'Campaign', () => {
      this.scene.start('MapSelectScene');
    }, { width: 260, height: 48, fontSize: 21 });

    makeButton(this, GAME_W / 2, 428, 'Daily Challenge', () => {
      this.scene.start('DailyScene');
    }, { width: 260, height: 42, fontSize: 17 });

    makeButton(this, GAME_W / 2, 478, 'Skill Tree', () => {
      this.scene.start('SkillTreeScene');
    }, { width: 260, height: 42, fontSize: 17 });

    makeButton(this, GAME_W / 2, 528, 'Codex', () => {
      this.scene.start('CodexScene');
    }, { width: 260, height: 42, fontSize: 17 });

    makeButton(this, GAME_W / 2, 578, `Achievements  ${achCount}`, () => {
      this.scene.start('AchievementsScene');
    }, { width: 260, height: 42, fontSize: 17 });

    makeButton(this, GAME_W / 2, 628, 'Settings', () => {
      this.scene.start('SettingsScene');
    }, { width: 260, height: 42, fontSize: 17 });

    if (save.bp > 0) {
      this.add
        .text(GAME_W / 2, 668, `Blueprint Points: ${save.bp}`, {
          fontFamily: 'monospace',
          fontSize: '15px',
          color: '#8fd6ef',
          shadow,
        })
        .setOrigin(0.5)
        .setDepth(2);
    }

    this.add
      .text(GAME_W / 2, GAME_H - 24, `v${__APP_VERSION__} — full campaign, procedural art & audio`, {
        fontFamily: 'monospace',
        fontSize: '12px',
        color: '#9aa6bd',
        shadow,
      })
      .setOrigin(0.5)
      .setDepth(2);

    this.checkForUpdate();
  }

  /**
   * Readability scrim over the key art: a vertical gradient that darkens the
   * top (title) and bottom (buttons) while leaving the middle clearer so the
   * fortress and locomotive stay visible. Banded (36 rows) — smooth enough at
   * 720px and dependency-free.
   */
  private drawMenuScrim(): void {
    const g = this.add.graphics().setDepth(1);
    const bands = 36;
    const bh = GAME_H / bands;
    for (let i = 0; i < bands; i++) {
      const t = i / (bands - 1); // 0 top → 1 bottom
      // 0.28 through the centre, up to ~0.60 at the very top/bottom edges
      const a = 0.28 + 0.32 * Math.pow(Math.abs(t - 0.5) * 2, 1.4);
      g.fillStyle(0x0a0e14, a).fillRect(0, i * bh, GAME_W, bh + 1);
    }
  }

  /**
   * GitHub Pages caches index.html for up to 10 minutes, so a stale tab can
   * keep running an old bundle. Fetch version.json with no-store (bypasses
   * the HTTP cache) and offer a reload when a newer build is deployed.
   */
  private checkForUpdate(): void {
    fetch(`${import.meta.env.BASE_URL}version.json`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { version?: string } | null) => {
        if (!data?.version || data.version === __APP_VERSION__) return;
        // the player may have left this scene while the fetch was in flight;
        // adding buttons to a hibernated scene resurrects them on next visit
        if (!this.scene.isActive()) return;
        const btn = makeButton(
          this,
          GAME_W / 2,
          40,
          `New version ${data.version} deployed — reload`,
          () => window.location.reload(),
          { width: 400, height: 38, fontSize: 14 },
        );
        btn.bg.setDepth(90);
        btn.label.setDepth(91);
      })
      .catch(() => {
        // offline, file:// or CORS — nothing to check, stay quiet
      });
  }
}
