import Phaser from 'phaser';
import { bus } from '../core/bus';
import { saveManager } from '../core/SaveManager';

/**
 * First scene in the pipeline. Installs global listeners (codex unlocks)
 * and forwards to PreloadScene.
 */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('BootScene');
  }

  create(): void {
    // Persist codex discoveries globally (towers built, enemies seen, spells cast).
    bus.on('codex:unlock', ({ entryId }) => {
      saveManager.update((save) => {
        if (!save.codex.includes(entryId)) save.codex.push(entryId);
      });
    });
    this.scene.start('PreloadScene');
  }
}
