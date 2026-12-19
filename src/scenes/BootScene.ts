import Phaser from 'phaser';
import { bus } from '../core/bus';
import { saveManager } from '../core/SaveManager';
import { installCodexPersistence } from '../core/CodexPersistence';
import { achievements } from '../core/Achievements';

/**
 * First scene in the pipeline. Installs global listeners (codex unlocks)
 * and forwards to PreloadScene.
 */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('BootScene');
  }

  create(): void {
    // Persist codex discoveries globally (towers built, enemies seen, spells
    // cast). The installer keeps a session seen-set so repeat unlocks — every
    // enemy spawn, every dialogue line — cost zero storage I/O (review R3).
    // It must outlive BootScene: scene.start() queues a stop, so a shutdown
    // unsubscribe here would remove the game's only codex persistence at
    // boot. The save-side push is idempotent, so a hypothetical re-install
    // stays harmless.
    installCodexPersistence(bus, saveManager);
    // Achievements listen on the same bus; init here so unlocks persist from
    // the first scene onwards.
    achievements.init();
    this.scene.start('PreloadScene');
  }
}
