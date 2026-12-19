// @vitest-environment jsdom
// AudioManager imports Phaser (UMD dist under vitest), so this needs jsdom.
import { beforeEach, describe, expect, it } from 'vitest';
import { AudioManager, MUSIC_KEYS } from '../src/core/AudioManager';

/**
 * R7: music-key tracking. The requested act must survive muting (unmute
 * replays the REQUESTED track), track switches must stop the previous track
 * (no double-play), and a bare startMusic() must resume the last requested
 * act instead of double-playing act 1 over it.
 */

interface SoundStubState {
  playing: Set<string>;
  played: string[];
  stopped: string[];
  stopAllCalls: number;
}

function makeSoundStub(opts: { blockPlay?: boolean } = {}): {
  state: SoundStubState;
  manager: Parameters<AudioManager['init']>[0];
} {
  const state: SoundStubState = {
    playing: new Set(),
    played: [],
    stopped: [],
    stopAllCalls: 0,
  };
  const stub = {
    play: (key: string) => {
      if (opts.blockPlay) throw new Error('blocked by autoplay policy');
      state.played.push(key);
      state.playing.add(key);
      return {};
    },
    stopByKey: (key: string) => {
      state.stopped.push(key);
      state.playing.delete(key);
    },
    stopAll: () => {
      state.stopAllCalls++;
      state.playing.clear();
    },
    isPlaying: (key: string) => state.playing.has(key),
  };
  return { state, manager: stub as unknown as Parameters<AudioManager['init']>[0] };
}

/** fresh manager per test (the app singleton keeps state across tests) */
function freshManager(blockPlay = false): {
  audio: AudioManager;
  state: SoundStubState;
} {
  const { state, manager } = makeSoundStub({ blockPlay });
  const a = new AudioManager();
  a.init(manager, [], [...MUSIC_KEYS]);
  return { audio: a, state };
}

describe('AudioManager music tracking (R7)', () => {
  let audio: AudioManager;
  let state: SoundStubState;

  beforeEach(() => {
    // decouple from the app's saveManager singleton: AudioManager.init reads
    // settings.music/sfx from it (real localStorage under jsdom), so start
    // each test from defaults instead of whatever a previous test persisted
    localStorage.clear();
    ({ audio, state } = freshManager());
  });

  it('switching tracks stops the previously playing act (no double-play)', () => {
    audio.setMusicVolume(0.5);
    audio.startMusic('music_act1');
    audio.playMusic('music_act3');
    expect(state.stopped).toContain('music_act1');
    expect(state.played).toEqual(['music_act1', 'music_act3']); // act1 played once
    expect(state.playing.has('music_act3')).toBe(true);
    expect(state.playing.has('music_act1')).toBe(false);
  });

  it('a muted request is remembered; unmute plays the REQUESTED act', () => {
    audio.setMusicVolume(0.5);
    audio.startMusic('music_act1');
    audio.setMusicVolume(0); // mute mid-act-1
    audio.playMusic('music_act3'); // muted → request recorded, nothing plays
    expect(state.playing.size).toBe(0);
    audio.setMusicVolume(0.5); // unmute → the REQUESTED act, not stale act1
    expect(state.playing.has('music_act3')).toBe(true);
    expect(state.playing.has('music_act1')).toBe(false);
    expect(state.played.filter((k) => k === 'music_act3').length).toBe(1);
  });

  it('startMusic() with no args resumes the last requested act (menu gesture)', () => {
    audio.setMusicVolume(0.5);
    // setMusicVolume restarts the last requested track (existing behavior) —
    // clear the recording so this test observes only the gesture path
    state.played.length = 0;
    state.playing.clear();
    audio.playMusic('music_act2');
    // the act keeps playing across scenes (nothing stops it between maps);
    // a bare menu-gesture startMusic() must not double-play act 1 over it
    audio.startMusic();
    expect(state.played).toEqual(['music_act2']); // act2 played exactly once
    expect(state.playing.has('music_act2')).toBe(true);
  });

  it('a muted act request survives a bare startMusic() gesture', () => {
    audio.setMusicVolume(0);
    audio.playMusic('music_act4'); // muted → request recorded, nothing plays
    audio.startMusic(); // bare menu gesture while muted (old default: act1)
    audio.setMusicVolume(0.5); // unmute → the REQUESTED act, not act1
    expect(state.playing.has('music_act4')).toBe(true);
    expect(state.playing.has('music_act1')).toBe(false);
  });

  it('blocked audio never crashes and the request retries once unblocked', () => {
    const blocked = freshManager(true);
    blocked.audio.setMusicVolume(0.5);
    expect(() => blocked.audio.startMusic('music_act1')).not.toThrow();
    expect(blocked.state.playing.size).toBe(0);
    // re-init the same manager with a working stub: the next gesture retries
    const { state: state2, manager } = makeSoundStub();
    blocked.audio.init(manager, [], [...MUSIC_KEYS]);
    blocked.audio.startMusic('music_act1');
    expect(state2.playing.has('music_act1')).toBe(true);
  });

  it('re-requesting the playing track is a no-op (no stop churn)', () => {
    audio.setMusicVolume(0.5);
    audio.playMusic('music_act1');
    audio.playMusic('music_act1');
    expect(state.stopped).toEqual([]);
    expect(state.played.length).toBe(1);
  });
});
