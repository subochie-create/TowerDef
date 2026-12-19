import type { EventBus } from './EventBus';
import type { SaveManager } from './SaveManager';
import type { GameEventMap } from './types';

/**
 * Codex discovery persistence (review R3).
 *
 * `codex:unlock` fires on EVERY enemy spawn (up to 44 per late campaign
 * wave), every dialogue line, and every tower/spell action. The old
 * BootScene handler answered each one with a full save round-trip
 * (load → parse → mutate → stringify → setItem) — synchronous localStorage
 * I/O on the main thread, linear in content. This installer keeps a
 * session-level seen-set and persists only genuinely NEW entry ids: repeat
 * unlocks cost zero I/O, first sightings still persist immediately.
 *
 * Lifecycle notes:
 * - The returned unsubscribe is intentionally NOT wired to any scene
 *   shutdown: the handler must outlive BootScene (scene.start() queues a
 *   stop; an unsubscribe there would remove the game's only codex
 *   persistence at boot).
 * - Re-installing creates a second handler with its own seen-set — still
 *   correct (the save-side push is idempotent), just redundant. The app
 *   installs exactly once, from BootScene.create().
 *
 * Accepted trade-off: the old per-event re-check accidentally self-healed a
 * save cleared externally mid-session (the next spawn re-persisted
 * previously-unlocked ids). With the seen-set, only newly unlocked ids
 * re-persist. Tamper-only territory; not a regression in normal play.
 */
export function installCodexPersistence(
  bus: Pick<EventBus<GameEventMap>, 'on'>,
  manager: SaveManager,
): () => void {
  const seen = new Set<string>(manager.load().codex);
  return bus.on('codex:unlock', ({ entryId }) => {
    if (seen.has(entryId)) return;
    seen.add(entryId);
    manager.update((save) => {
      if (!save.codex.includes(entryId)) save.codex.push(entryId);
    });
  });
}
