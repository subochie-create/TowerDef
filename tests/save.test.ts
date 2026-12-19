import { describe, expect, it } from 'vitest';
import {
  CORRUPT_BACKUP_KEY,
  defaultSave,
  migrate,
  memoryStorage,
  SAVE_KEY,
  SAVE_VERSION,
  SaveManager,
  type StorageLike,
} from '../src/core/SaveManager';

describe('SaveManager', () => {
  it('returns defaults when nothing is stored', () => {
    const sm = new SaveManager(memoryStorage());
    expect(sm.load()).toEqual(defaultSave());
  });

  it('round-trips data', () => {
    const storage = memoryStorage();
    const sm = new SaveManager(storage);
    sm.update((d) => {
      d.bp = 42;
      d.stars['whistleworks'] = 3;
      d.tree.push('ord_1');
      d.unlockedSpells.push('vent');
      d.codex.push('char-wren');
      d.difficulty = 'master';
    });
    const loaded = sm.load();
    expect(loaded.bp).toBe(42);
    expect(loaded.stars['whistleworks']).toBe(3);
    expect(loaded.tree).toEqual(['ord_1']);
    expect(loaded.unlockedSpells).toEqual(['vent']);
    expect(loaded.difficulty).toBe('master');
  });

  it('survives corrupt JSON', () => {
    const storage = memoryStorage();
    storage.setItem(SAVE_KEY, '{not json!!');
    const sm = new SaveManager(storage);
    expect(sm.load()).toEqual(defaultSave());
  });

  it('keeps a recovery copy of a corrupt payload before falling back (R14)', () => {
    const storage = memoryStorage();
    const corrupt = '{"version":8,"bp":55,"stars":{"whistleworks":2} HALF-WRITTEN';
    storage.setItem(SAVE_KEY, corrupt);
    const sm = new SaveManager(storage);
    expect(sm.load()).toEqual(defaultSave());
    // the raw payload survives for diagnostics/recovery...
    expect(storage.getItem(CORRUPT_BACKUP_KEY)).toBe(corrupt);
    // ...and a subsequent save must not clobber the recovery copy
    sm.update((d) => {
      d.bp = 3;
    });
    expect(storage.getItem(CORRUPT_BACKUP_KEY)).toBe(corrupt);
    expect(sm.load().bp).toBe(3);
  });

  it('corrupt-backup write is best-effort when storage throws (R14)', () => {
    const base = memoryStorage();
    base.setItem(SAVE_KEY, '{not json!!');
    const hostile: StorageLike = {
      getItem: (k) => base.getItem(k),
      setItem: (k, v) => {
        if (k === CORRUPT_BACKUP_KEY) throw new Error('quota exceeded');
        base.setItem(k, v);
      },
      removeItem: (k) => base.removeItem(k),
    };
    const sm = new SaveManager(hostile);
    // load() must not throw even though the backup write itself throws
    expect(sm.load()).toEqual(defaultSave());
  });

  it('migrates older versions forward', () => {
    const old = { ...defaultSave(), version: 0, bp: 7 };
    const migrated = migrate(old);
    expect(migrated.version).toBe(SAVE_VERSION);
    expect(migrated.bp).toBe(7);
  });

  it('migrates v1 saves by adding default settings', () => {
    const v1 = {
      version: 1,
      bp: 12,
      stars: { a: 2 },
      tree: [],
      unlockedSpells: [],
      codex: [],
      seenStories: [],
      ironmanUnlocked: false,
      difficulty: 'engineer',
      completedMaps: ['a'],
    };
    const migrated = migrate(v1 as unknown as ReturnType<typeof defaultSave>);
    expect(migrated.version).toBe(SAVE_VERSION);
    expect(migrated.settings).toEqual({ sfx: 0.7, music: 0.5, quality: 'high', shake: true, flash: true, floaters: true, colorblind: false });
    expect(migrated.bp).toBe(12);
    expect(migrated.completedMaps).toEqual(['a']);
  });

  it('migrates v2 saves by adding the music volume', () => {
    const v2 = { ...defaultSave(), version: 2, settings: { sfx: 0.3 } };
    const migrated = migrate(v2 as ReturnType<typeof defaultSave>);
    expect(migrated.version).toBe(SAVE_VERSION);
    expect(migrated.settings).toEqual({ sfx: 0.3, music: 0.5, quality: 'high', shake: true, flash: true, floaters: true, colorblind: false });
  });

  it('migrates v3 saves by adding the quality setting', () => {
    const v3 = {
      ...defaultSave(),
      version: 3,
      settings: { sfx: 0.4, music: 0.6 } as ReturnType<typeof defaultSave>['settings'],
    };
    delete (v3.settings as Partial<ReturnType<typeof defaultSave>['settings']>).quality;
    const migrated = migrate(v3 as ReturnType<typeof defaultSave>);
    expect(migrated.version).toBe(SAVE_VERSION);
    expect(migrated.settings).toEqual({ sfx: 0.4, music: 0.6, quality: 'high', shake: true, flash: true, floaters: true, colorblind: false });
  });

  it('migrates v4 saves by adding the feel toggles', () => {
    const v4 = {
      ...defaultSave(),
      version: 4,
      settings: {
        sfx: 0.5,
        music: 0.4,
        quality: 'medium',
      } as ReturnType<typeof defaultSave>['settings'],
    };
    delete (v4.settings as Partial<ReturnType<typeof defaultSave>['settings']>).shake;
    const migrated = migrate(v4 as ReturnType<typeof defaultSave>);
    expect(migrated.version).toBe(SAVE_VERSION);
    expect(migrated.settings).toEqual({
      sfx: 0.5,
      music: 0.4,
      quality: 'medium',
      shake: true,
      flash: true,
      floaters: true,
      colorblind: false,
    });
  });

  it('migrates v5 saves by adding tutorials + endless bests', () => {
    const v5 = {
      ...defaultSave(),
      version: 5,
    } as ReturnType<typeof defaultSave>;
    delete (v5 as Partial<ReturnType<typeof defaultSave>>).tutorials;
    delete (v5 as Partial<ReturnType<typeof defaultSave>>).endlessBest;
    const migrated = migrate(v5);
    expect(migrated.version).toBe(SAVE_VERSION);
    expect(migrated.tutorials).toEqual([]);
    expect(migrated.endlessBest).toEqual({});
  });

  it('migrates v6 saves by adding the achievements list', () => {
    const v6 = {
      ...defaultSave(),
      version: 6,
    } as ReturnType<typeof defaultSave>;
    delete (v6 as Partial<ReturnType<typeof defaultSave>>).achievements;
    const migrated = migrate(v6);
    expect(migrated.version).toBe(SAVE_VERSION);
    expect(migrated.achievements).toEqual([]);
  });

  it('migrates v7 saves by adding daily bests', () => {
    const v7 = {
      ...defaultSave(),
      version: 7,
    } as ReturnType<typeof defaultSave>;
    delete (v7 as Partial<ReturnType<typeof defaultSave>>).dailyBest;
    const migrated = migrate(v7);
    expect(migrated.version).toBe(SAVE_VERSION);
    expect(migrated.dailyBest).toEqual({});
  });

  it('persists unlocked achievements', () => {
    const sm = new SaveManager(memoryStorage());
    sm.update((d) => {
      d.achievements.push('first-win', 'flawless');
    });
    expect(sm.load().achievements).toEqual(['first-win', 'flawless']);
  });

  it('repairs wrong-typed fields on a current-version save', () => {
    const storage = memoryStorage();
    storage.setItem(
      SAVE_KEY,
      JSON.stringify({ version: 8, settings: null, stars: 'nope', tree: 5, bp: NaN, dailyBest: { '2026-01-01': { won: 'yes' } } }),
    );
    const sm = new SaveManager(storage);
    const data = sm.load();
    expect(data.settings).toEqual(defaultSave().settings);
    expect(data.stars).toEqual({});
    expect(data.tree).toEqual([]);
    expect(data.bp).toBe(0);
    expect(data.dailyBest).toEqual({});
    expect(data.version).toBe(SAVE_VERSION);
  });

  it('clamps out-of-range numbers (R2: tamper/bit-rot hardening)', () => {
    // stars > 3 (or < 0) used to crash MapSelect's '★'.repeat / '☆'.repeat
    // with a RangeError; volumes/bests are unbounded without clamping.
    const storage = memoryStorage();
    storage.setItem(
      SAVE_KEY,
      JSON.stringify({
        version: SAVE_VERSION,
        bp: -10,
        stars: { foundry: 7, skybridge: -1, bastion: 2 },
        endlessBest: { foundry: -5, spire: 12 },
        settings: { sfx: 999, music: -3 },
        dailyBest: {
          '2026-12-19': { won: true, leaks: -2, stars: 9, wavesCleared: 4, score: 100 },
        },
      }),
    );
    const sm = new SaveManager(storage);
    const data = sm.load();
    expect(data.bp).toBe(0);
    expect(data.stars).toEqual({ foundry: 3, skybridge: 0, bastion: 2 });
    expect(data.endlessBest).toEqual({ foundry: 0, spire: 12 });
    expect(data.settings.sfx).toBe(1);
    expect(data.settings.music).toBe(0);
    expect(data.dailyBest['2026-12-19']).toEqual({
      won: true,
      leaks: 0,
      stars: 3,
      wavesCleared: 4,
      score: 100,
    });
  });

  it('migrates through load() for an old-versioned stored save', () => {
    const storage = memoryStorage();
    storage.setItem(
      SAVE_KEY,
      JSON.stringify({ version: 5, bp: 12, stars: { whistleworks: 2 }, settings: { sfx: 0.3, music: 0.1 } }),
    );
    const sm = new SaveManager(storage);
    const data = sm.load();
    expect(data.version).toBe(SAVE_VERSION);
    expect(data.bp).toBe(12);
    expect(data.tutorials).toEqual([]);
    expect(data.endlessBest).toEqual({});
    expect(data.achievements).toEqual([]);
    expect(data.dailyBest).toEqual({});
    expect(data.settings.sfx).toBe(0.3);
    expect(data.settings.music).toBe(0.1);
    expect(data.settings.shake).toBe(true);
  });

  it('migrate is idempotent and does not mutate its argument', () => {
    const v5 = {
      ...defaultSave(),
      version: 5,
    } as ReturnType<typeof defaultSave>;
    delete (v5 as Partial<ReturnType<typeof defaultSave>>).tutorials;
    const once = migrate(v5);
    const twice = migrate(once);
    expect(twice).toEqual(once);
    expect(v5.version).toBe(5); // caller's object untouched
  });

  it('survives a throwing setItem by promoting to memory storage', () => {
    const base = memoryStorage();
    const hostile: StorageLike = {
      getItem: (k) => base.getItem(k),
      setItem: () => {
        throw new Error('quota exceeded');
      },
      removeItem: (k) => base.removeItem(k),
    };
    const sm = new SaveManager(hostile);
    sm.update((d) => {
      d.bp = 7;
    });
    expect(sm.load().bp).toBe(7);
  });

  it('reset clears storage', () => {
    const sm = new SaveManager(memoryStorage());
    sm.update((d) => (d.bp = 5));
    sm.reset();
    expect(sm.load().bp).toBe(0);
  });

  it('totalStars sums best stars', () => {
    const sm = new SaveManager(memoryStorage());
    const data = sm.update((d) => {
      d.stars = { a: 3, b: 2, c: 1 };
    });
    expect(sm.totalStars(data)).toBe(6);
  });
});
