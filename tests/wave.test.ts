import { describe, expect, it } from 'vitest';
import { WaveDirector } from '../src/waves/WaveDirector';
import { MAPS } from '../src/data';

const sampleWaves = [
  { reward: 10, groups: [{ enemy: 'a', count: 3, interval: 1, delay: 0 }] },
  {
    reward: 20,
    groups: [
      { enemy: 'b', count: 2, interval: 2, delay: 0 },
      { enemy: 'a', count: 2, interval: 1, delay: 5 },
    ],
  },
];

describe('WaveDirector', () => {
  it('starts in pre state and queues wave 1 on demand', () => {
    const d = new WaveDirector(sampleWaves, 1);
    expect(d.state).toBe('pre');
    expect(d.startNextWave()).toBe(true);
    expect(d.waveIndex).toBe(0);
    expect(d.state).toBe('spawning');
  });

  it('spawns a group of 3 over 3 seconds at 1s interval', () => {
    const d = new WaveDirector(sampleWaves, 1);
    d.startNextWave();
    const spawned: number[] = [];
    let t = 0;
    const step = 0.25;
    while (t < 5) {
      t += step;
      for (const s of d.update(step)) spawned.push(s.at);
    }
    expect(spawned).toEqual([0, 1, 2]);
    expect(d.state).toBe('active');
    expect(d.fieldClear).toBe(true);
  });

  it('wave completes only when spawned and field is clear', () => {
    const d = new WaveDirector(sampleWaves, 1);
    d.startNextWave();
    for (let t = 0; t < 5; t += 0.5) d.update(0.5);
    expect(d.isWaveComplete(1)).toBe(false);
    expect(d.isWaveComplete(0)).toBe(true);
  });

  it('handles multi-group waves with delays and entry cycling', () => {
    const d = new WaveDirector(sampleWaves, 3);
    d.startNextWave(); // wave 2 of sample? waveIndex 0 first... start twice
    d.update(10); // clear wave 1 spawns (not completed check needed)
    // simulate wave 1 done
    d.startNextWave();
    const spawns = d.update(100);
    // wave 2: b at 0,2 ; a at 5,6
    expect(spawns.map((s) => `${s.enemyId}@${s.at}`)).toEqual(['b@0', 'b@2', 'a@5', 'a@6']);
    // entries cycle across 3
    const entries = spawns.map((s) => s.entryIndex);
    expect(new Set(entries).size).toBeGreaterThan(1);
  });

  it('reports done after the final wave', () => {
    const d = new WaveDirector(sampleWaves, 1);
    d.startNextWave();
    d.startNextWave();
    expect(d.startNextWave()).toBe(false);
    expect(d.state).toBe('done');
  });

  it('intermission counts down', () => {
    const d = new WaveDirector(sampleWaves, 1);
    d.startIntermission(2);
    expect(d.state).toBe('intermission');
    expect(d.updateIntermission(1)).toBe(false);
    expect(d.updateIntermission(1.5)).toBe(true);
  });
});

describe('campaign wave data through the director', () => {
  for (const map of MAPS) {
    it(`map ${map.id}: all ${map.waves.length} waves schedule and complete`, () => {
      const entryCount =
        map.type === 'fixed' ? map.paths.length : map.grid!.entries.length;
      const d = new WaveDirector(map.waves, entryCount);
      let waves = 0;
      while (d.startNextWave()) {
        waves++;
        // run until field clear
        let guard = 0;
        while (!(d.fieldClear && d.state === 'active') && guard++ < 10000) {
          d.update(0.1);
        }
        expect(d.state, `wave ${waves}`).toBe('active');
        expect(d.isWaveComplete(0), `wave ${waves}`).toBe(true);
      }
      expect(waves).toBe(map.waves.length);
    });
  }
});
