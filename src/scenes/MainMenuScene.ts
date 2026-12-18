import Phaser from 'phaser';
import { drawBlueprintBackground } from '../ui/panel';
import { audio } from '../core/AudioManager';
import { GAME_W, GAME_H } from '../core/types';
import { saveManager } from '../core/SaveManager';
import { makeButton } from '../ui/Button';

export class MainMenuScene extends Phaser.Scene {
  constructor() {
    super('MainMenuScene');
  }

  create(): void {
    // Browsers require a gesture before audio can start — hook the first click.
    this.input.once('pointerdown', () => audio.startMusic());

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

    this.add
      .text(GAME_W / 2, 200, 'BRASSHOLD', {
        fontFamily: 'monospace',
        fontSize: '72px',
        color: '#d9a441',
      })
      .setOrigin(0.5)
      .setDepth(1);
    this.add
      .text(GAME_W / 2, 268, 'S I E G E', {
        fontFamily: 'monospace',
        fontSize: '40px',
        color: '#4ecca3',
      })
      .setOrigin(0.5)
      .setDepth(1);
    this.add
      .text(GAME_W / 2, 330, 'A steampunk tower defense', {
        fontFamily: 'monospace',
        fontSize: '16px',
        color: '#8292b0',
      })
      .setOrigin(0.5)
      .setDepth(1);

    const save = saveManager.load();
    makeButton(this, GAME_W / 2, 396, 'Campaign', () => {
      this.scene.start('MapSelectScene');
    }, { width: 260, height: 52, fontSize: 22 });

    makeButton(this, GAME_W / 2, 462, 'Skill Tree', () => {
      this.scene.start('SkillTreeScene');
    }, { width: 260, height: 44, fontSize: 18 });

    makeButton(this, GAME_W / 2, 522, 'Codex', () => {
      this.scene.start('CodexScene');
    }, { width: 260, height: 44, fontSize: 18 });

    makeButton(this, GAME_W / 2, 582, 'Settings', () => {
      this.scene.start('SettingsScene');
    }, { width: 260, height: 44, fontSize: 18 });

    if (save.bp > 0) {
      this.add
        .text(GAME_W / 2, 634, `Blueprint Points: ${save.bp}`, {
          fontFamily: 'monospace',
          fontSize: '15px',
          color: '#6fc3df',
        })
        .setOrigin(0.5)
        .setDepth(1);
    }

    this.add
      .text(GAME_W / 2, GAME_H - 24, `v${__APP_VERSION__} — full campaign, procedural art & audio`, {
        fontFamily: 'monospace',
        fontSize: '12px',
        color: '#4a5878',
      })
      .setOrigin(0.5)
      .setDepth(1);

    this.checkForUpdate();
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
