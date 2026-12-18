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
    // cast). BootScene runs once per game load; the unsubscribe keeps a
    // hypothetical restart from double-writing.
    const offCodex = bus.on('codex:unlock', ({ entryId }) => {
      saveManager.update((save) => {
        if (!save.codex.includes(entryId)) save.codex.push(entryId);
      });
    });
    this.events.once('shutdown', offCodex);
    // Achievements listen on the same bus; init here so unlocks persist from
    // the first scene onwards.
    achievements.init();
    this.scene.start('PreloadScene');
  }
}
