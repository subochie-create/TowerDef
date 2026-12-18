import Phaser from 'phaser';
import { bus } from '../core/bus';
import { saveManager } from '../core/SaveManager';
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
    // cast). This listener must outlive BootScene — scene.start() queues a
    // stop, so a shutdown unsubscribe here would remove the game's only
    // codex persistence at boot. The handler is idempotent, so re-registration
    // on a hypothetical restart is harmless.
    bus.on('codex:unlock', ({ entryId }) => {
      saveManager.update((save) => {
        if (!save.codex.includes(entryId)) save.codex.push(entryId);
      });
    });
    // Achievements listen on the same bus; init here so unlocks persist from
    // the first scene onwards.
    achievements.init();
    this.scene.start('PreloadScene');
  }
}
