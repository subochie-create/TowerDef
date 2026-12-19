import { describe, expect, it } from 'vitest';
import { EventBus } from '../src/core/EventBus';
import { memoryStorage, SaveManager, type StorageLike } from '../src/core/SaveManager';
import { installCodexPersistence } from '../src/core/CodexPersistence';
import type { GameEventMap } from '../src/core/types';

/** StorageLike wrapper that counts setItem calls (write-amplification probe). */
function countingStorage(base: StorageLike = memoryStorage()): {
  storage: StorageLike;
  writes: () => number;
} {
  let writes = 0;
  const storage: StorageLike = {
    getItem: (k) => base.getItem(k),
    setItem: (k, v) => {
      writes++;
      base.setItem(k, v);
    },
    removeItem: (k) => base.removeItem(k),
  };
  return { storage, writes: () => writes };
}

/**
 * R3: `codex:unlock` fires per enemy spawn / per dialogue line. The seen-set
 * installer must persist each new entry exactly once and let repeats cost
 * zero storage I/O (the old handler did a full save round-trip per event).
 */
describe('codex persistence (R3)', () => {
  it('persists each new entry once; repeat unlocks cost zero writes', () => {
    const { storage, writes } = countingStorage();
    const sm = new SaveManager(storage);
    const bus = new EventBus<GameEventMap>();
    installCodexPersistence(bus, sm);

    const w0 = writes();
    bus.emit('codex:unlock', { entryId: 'enemy-grunt' });
    expect(writes()).toBe(w0 + 1);
    // repeat spawns of an already-unlocked enemy: no I/O at all
    bus.emit('codex:unlock', { entryId: 'enemy-grunt' });
    bus.emit('codex:unlock', { entryId: 'enemy-grunt' });
    expect(writes()).toBe(w0 + 1);
    // a genuinely new entry persists
    bus.emit('codex:unlock', { entryId: 'tower-rivet' });
    expect(writes()).toBe(w0 + 2);
    expect(sm.load().codex).toEqual(['enemy-grunt', 'tower-rivet']);
  });

  it('seeds the seen-set from an existing save — known entries never rewrite', () => {
    const base = memoryStorage();
    const warm = new SaveManager(base);
    warm.update((d) => {
      d.codex.push('enemy-grunt');
    });
    const { storage, writes } = countingStorage(base);
    const sm = new SaveManager(storage);
    const bus = new EventBus<GameEventMap>();
    installCodexPersistence(bus, sm);

    const w0 = writes();
    bus.emit('codex:unlock', { entryId: 'enemy-grunt' }); // known at boot
    expect(writes()).toBe(w0);
    bus.emit('codex:unlock', { entryId: 'char-wren' }); // new
    expect(writes()).toBe(w0 + 1);
    expect(sm.load().codex).toEqual(['enemy-grunt', 'char-wren']);
  });

  it('a 40-spawn wave of one enemy type costs exactly one write', () => {
    const { storage, writes } = countingStorage();
    const sm = new SaveManager(storage);
    const bus = new EventBus<GameEventMap>();
    installCodexPersistence(bus, sm);
    const w0 = writes();
    for (let i = 0; i < 40; i++) {
      bus.emit('codex:unlock', { entryId: 'enemy-cogworker' });
    }
    expect(writes()).toBe(w0 + 1);
  });
});
