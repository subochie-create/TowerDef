#!/usr/bin/env node
/**
 * Synthesizes the game's looping music track: public/assets/audio/music.wav
 *
 * Style: industrial "chug" — A-minor march at 96 BPM, 8 bars (20.0s exactly,
 * seamless loop): square-wave bass chugs, detuned saw pads, a quiet arpeggio
 * sparkle, noise ticks and a periodic metallic clank. Fully deterministic
 * (seeded noise), zero dependencies.
 *
 * Re-run any time:  node scripts/gen-music.mjs
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SR = 22050;
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'assets', 'audio', 'music.wav');
mkdirSync(dirname(OUT), { recursive: true });

// ------------------------------------------------------------ wav encoder
// (duplicated from gen-audio.mjs on purpose: that script's committed output
// stays byte-identical to what was audited)
function encodeWav(samples) {
  const n = samples.length;
  const buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + n * 2, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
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

// ------------------------------------------------------------ seeded rng
function mulberry32(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(20261217);

// ------------------------------------------------------------ timeline
const BPM = 96;
const BEAT = 60 / BPM; // 0.625s
const BARS = 8;
const BAR = BEAT * 4; // 2.5s
const TOTAL = BARS * BAR; // 20.0s — exact loop length
const N = Math.round(TOTAL * SR);
const mix = new Float32Array(N);

function addAt(startSec, samples, vol = 1) {
  const off = Math.round(startSec * SR);
  for (let i = 0; i < samples.length && off + i < N; i++) {
    mix[off + i] += samples[i] * vol;
  }
}

function envAD(t, n, attackSec, decayTau) {
  // simple attack + exponential-style decay envelope over n samples
  const a = Math.max(1, Math.round(attackSec * SR));
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const atk = i < a ? i / a : 1;
    const dec = Math.exp(-3 * ((i - a) / Math.max(1, n - a)) / decayTau);
    out[i] = atk * dec;
  }
  return out;
}

function square(freq, durSec, detune = 0) {
  const n = Math.round(durSec * SR);
  const out = new Float32Array(n);
  let ph = 0;
  const f = freq * (1 + detune);
  for (let i = 0; i < n; i++) {
    ph += (2 * Math.PI * f) / SR;
    out[i] = (Math.sin(ph) >= 0 ? 1 : -1) * 0.6 + Math.sin(ph) * 0.4;
  }
  return out;
}

function saw(freq, durSec, detune = 0) {
  const n = Math.round(durSec * SR);
  const out = new Float32Array(n);
  let ph = 0;
  const f = freq * (1 + detune);
  for (let i = 0; i < n; i++) {
    ph = (ph + (2 * f) / SR) % 1;
    out[i] = 2 * ph - 1;
  }
  return out;
}

function noise(durSec) {
  const n = Math.round(durSec * SR);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = rand() * 2 - 1;
  return out;
}

// A-minor march: Am Am G G F F E E (dark Andalusian cadence)
const PROG = [
  [110.0, 130.81, 164.81], // Am
  [110.0, 130.81, 164.81],
  [98.0, 123.47, 146.83], // G
  [98.0, 123.47, 146.83],
  [87.31, 110.0, 130.81], // F
  [87.31, 110.0, 130.81],
  [82.41, 103.83, 123.47], // E
  [82.41, 103.83, 123.47],
];

const EIGHTH = BEAT / 2;

for (let bar = 0; bar < BARS; bar++) {
  const chord = PROG[bar];
  const barStart = bar * BAR;

  // --- bass chug: square eighths on the root (accented downbeats)
  for (let e = 0; e < 8; e++) {
    const accent = e % 2 === 0 ? 1 : 0.72;
    const tone = square(chord[0], EIGHTH * 0.9);
    const env = envAD(0, tone.length, 0.004, 0.5);
    const shaped = new Float32Array(tone.length);
    for (let i = 0; i < tone.length; i++) shaped[i] = tone[i] * env[i];
    addAt(barStart + e * EIGHTH, shaped, 0.2 * accent);
  }

  // --- pad: detuned saw triad, one per bar, ramps inside the bar (clean loop)
  const padDur = BAR - 0.02;
  for (const f of chord) {
    for (const det of [-0.0025, 0.0025]) {
      const s = saw(f * 2, padDur, det); // octave up = less muddy
      const ramp = Math.round(0.01 * SR);
      for (let i = 0; i < s.length; i++) {
        let a = 1;
        if (i < ramp) a = i / ramp;
        else if (i > s.length - ramp) a = (s.length - i) / ramp;
        s[i] *= a * 0.045;
      }
      addAt(barStart, s, 1);
    }
  }

  // --- sparkle: quiet square arpeggio on off-beat eighths
  for (let e = 1; e < 8; e += 2) {
    const f = chord[(e / 2) % 3] * 2;
    const tone = square(f, EIGHTH * 0.7);
    const env = envAD(0, tone.length, 0.003, 0.4);
    const shaped = new Float32Array(tone.length);
    for (let i = 0; i < tone.length; i++) shaped[i] = tone[i] * env[i];
    addAt(barStart + e * EIGHTH, shaped, 0.032);
  }

  // --- ticks: short noise on every beat
  for (let b = 0; b < 4; b++) {
    addAt(barStart + b * BEAT, noise(0.014), 0.055);
  }

  // --- clank: metallic accent on the first beat of even bars
  if (bar % 2 === 0) {
    addAt(barStart, square(720, 0.022), 0.085);
    addAt(barStart, noise(0.04), 0.06);
    addAt(barStart + BEAT * 2, square(540, 0.018), 0.05);
  }
}

// ------------------------------------------------------------ master
// soft-clip + peak-normalize to 0.85
let peak = 0;
for (let i = 0; i < N; i++) {
  mix[i] = Math.tanh(mix[i] * 1.15);
  peak = Math.max(peak, Math.abs(mix[i]));
}
const gain = peak > 0 ? 0.85 / peak : 1;
for (let i = 0; i < N; i++) mix[i] *= gain;

writeFileSync(OUT, encodeWav(mix));
console.log(`music.wav  ${(N / SR).toFixed(1)}s  ${(N * 2 + 44)} bytes  (96 BPM, ${BARS} bars, A minor)`);
