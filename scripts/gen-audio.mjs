#!/usr/bin/env node
/**
 * Synthesizes the game's greybox SFX as 16-bit PCM WAV (mono, 22.05 kHz).
 * Zero dependencies — pure Node. Re-run any time to regenerate:
 *   node scripts/gen-audio.mjs
 *
 * These are deliberately simple "prototype" sounds; real packs can replace
 * the files in public/assets/audio/ later (see docs/CREDITS.md).
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SR = 22050;
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'assets', 'audio');
mkdirSync(OUT, { recursive: true });

function encodeWav(samples) {
  const n = samples.length;
  const buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + n * 2, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); // PCM
  buf.writeUInt16LE(1, 22); // mono
  buf.writeUInt32LE(SR, 24);
  buf.writeUInt32LE(SR * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) {
    const v = Math.max(-1, Math.min(1, samples[i]));
    buf.writeInt16LE(Math.round(v * 32767), 44 + i * 2);
  }
  return buf;
}

function tone(freq, dur, opts = {}) {
  const { type = 'square', vol = 0.5, decay = 2, attack = 0.005, glideTo = null } = opts;
  const n = Math.max(1, Math.round(dur * SR));
  const out = new Float32Array(n);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / n;
    const f = glideTo !== null ? freq + (glideTo - freq) * t : freq;
    phase += (2 * Math.PI * f) / SR;
    let s;
    switch (type) {
      case 'sine':
        s = Math.sin(phase);
        break;
      case 'saw':
        s = 2 * ((phase / (2 * Math.PI)) % 1) - 1;
        break;
      case 'noise':
        s = Math.random() * 2 - 1;
        break;
      default:
        s = Math.sin(phase) >= 0 ? 1 : -1;
    }
    const envA = Math.min(1, i / Math.max(1, attack * SR));
    const envD = Math.pow(1 - t, decay);
    out[i] = s * vol * envA * envD;
  }
  return out;
}

function gap(sec) {
  return new Float32Array(Math.max(0, Math.round(sec * SR)));
}

function cat(...parts) {
  const total = parts.reduce((sum, p) => sum + p.length, 0);
  const out = new Float32Array(total);
  let off = 0;
  for (const p of parts) {
    out.set(p, off);
    off += p.length;
  }
  return out;
}

const seq = (notes, dur, opts) =>
  cat(...notes.flatMap((f, i) => [tone(f, dur, opts), i < notes.length - 1 ? gap(0.015) : gap(0)]));

const SFX = {
  click: tone(1400, 0.03, { vol: 0.3, decay: 3 }),
  hit: tone(220, 0.05, { type: 'noise', vol: 0.3, decay: 3 }),
  boom: cat(
    tone(64, 0.45, { type: 'sine', vol: 0.85, decay: 3.5 }),
    tone(130, 0.3, { type: 'noise', vol: 0.4, decay: 5 }),
  ),
  // per-tower fire voices (stage D)
  fire_rivet: cat(
    tone(1150, 0.045, { glideTo: 480, vol: 0.34, decay: 3 }),
    tone(300, 0.03, { type: 'noise', vol: 0.18, decay: 4 }),
  ),
  fire_cannon: cat(
    tone(95, 0.22, { type: 'sine', vol: 0.7, decay: 4 }),
    tone(190, 0.1, { type: 'noise', vol: 0.3, decay: 5 }),
  ),
  fire_arc: cat(
    tone(1900, 0.08, { glideTo: 320, vol: 0.28, decay: 3 }),
    tone(2600, 0.04, { type: 'noise', vol: 0.16, decay: 5 }),
  ),
  fire_cryo: cat(
    tone(2300, 0.09, { glideTo: 1100, type: 'sine', vol: 0.16, decay: 3 }),
    tone(900, 0.14, { type: 'noise', vol: 0.12, decay: 4 }),
  ),
  fire_chem: cat(
    tone(520, 0.07, { glideTo: 940, type: 'saw', vol: 0.26, decay: 3 }),
    tone(310, 0.05, { type: 'sine', vol: 0.2, decay: 4 }),
  ),
  fire_longbarrel: cat(
    tone(2100, 0.045, { glideTo: 210, vol: 0.36, decay: 3 }),
    tone(120, 0.14, { type: 'sine', vol: 0.45, decay: 4 }),
  ),
  fire_flak: cat(
    tone(150, 0.1, { type: 'sine', vol: 0.55, decay: 3.5 }),
    tone(420, 0.05, { type: 'noise', vol: 0.25, decay: 4 }),
  ),
  // boss entrance sting (banner + slow-mo)
  boss: cat(
    tone(55, 0.5, { type: 'sine', vol: 0.8, decay: 2.5 }),
    tone(110, 0.35, { type: 'saw', vol: 0.35, decay: 3 }),
    gap(0.02),
    tone(82.4, 0.4, { type: 'saw', vol: 0.4, decay: 3 }),
  ),
  place: cat(tone(185, 0.05, { vol: 0.5 }), gap(0.03), tone(245, 0.07, { vol: 0.5, decay: 3 })),
  sell: tone(700, 0.12, { glideTo: 340, vol: 0.4 }),
  upgrade: seq([440, 554, 659, 880], 0.07, { vol: 0.4 }),
  leak: tone(118, 0.3, { type: 'saw', vol: 0.55, decay: 2 }),
  wave: tone(300, 0.28, { glideTo: 620, vol: 0.45, decay: 1.5 }),
  cast: cat(
    tone(200, 0.22, { type: 'sine', glideTo: 900, vol: 0.4 }),
    tone(400, 0.1, { type: 'noise', vol: 0.15, decay: 4 }),
  ),
  victory: seq([523, 659, 784], 0.11, { vol: 0.4 }),
  // make victory land with a held final note
  defeat: seq([392, 330, 262, 196], 0.16, { type: 'saw', vol: 0.4 }),
};
SFX.victory = cat(SFX.victory, gap(0.02), tone(1047, 0.3, { vol: 0.4, decay: 2.5 }));

for (const [name, samples] of Object.entries(SFX)) {
  const file = join(OUT, `${name}.wav`);
  writeFileSync(file, encodeWav(samples));
  console.log(`${name}.wav  ${(samples.length / SR * 1000).toFixed(0)}ms`);
}
console.log(`\nWrote ${Object.keys(SFX).length} SFX to public/assets/audio/`);
