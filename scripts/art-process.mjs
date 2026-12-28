/**
 * AI-art post-processing toolkit (pure Node, reuses png-tools decode/encode).
 * Turns raw ChatGPT/DALL-E generations into game-ready sprites:
 *
 *   node scripts/art-process.mjs resize   <in> <out> <w> [h]
 *   node scripts/art-process.mjs crop     <in> <out> <x> <y> <w> <h>
 *   node scripts/art-process.mjs quantize <in> <out> [--palette f.json] [--keep N]
 *   node scripts/art-process.mjs keyout   <in> <out> [--color RRGGBB] [--tol N]
 *   node scripts/art-process.mjs sheet3   <in> <outPrefix>   // split a 3-up tower sheet
 *
 * quantize snaps every opaque pixel to the nearest colour of a locked palette
 * (the Brasshold palette in docs/history/ART_PROMPTS.md by default) — the single most
 * effective step for making mixed generations read as one hand. Alpha is
 * preserved; --keep limits the output to the N most-used palette colours.
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { decodePNG, encodePNG } from './png-tools.mjs';

// Locked Brasshold palette (docs/history/ART_PROMPTS.md §3). Override with --palette.
const DEFAULT_PALETTE = [
  0xd9a441, 0xffd369, 0x8a6a3f, // brass
  0xb06a3a, 0x6e4f2f, // copper / rust
  0x39415a, 0x6a7484, 0x9aa4b8, // iron / steel
  0x17110b, 0x241a12, // soot
  0x4f7a6a, 0x6ab04c, // patina / signal green
  0x2a3550, 0x8292b0, // smog
  0xff7a3c, 0x9be7ff, 0x9ee060, 0xeb4d5b, // accents
  0xeaf6f6, 0xcfd8e6, // paper
];

function arg(n) {
  return process.argv[2 + n];
}
function flag(name, dflt) {
  const i = process.argv.indexOf(`--${name}`);
  return i === -1 ? dflt : Number(process.argv[i + 1]);
}
function flagStr(name, dflt) {
  const i = process.argv.indexOf(`--${name}`);
  return i === -1 ? dflt : process.argv[i + 1];
}
function hexToRgb(h) {
  const n = typeof h === 'number' ? h : parseInt(String(h).replace('#', ''), 16);
  return [(n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff];
}

// ---------------------------------------------------------------- resize
function resize(img, w, h) {
  const out = Buffer.alloc(w * h * 4);
  const xRatio = img.width / w;
  const yRatio = img.height / h;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      // bilinear sample centre
      const sx = (x + 0.5) * xRatio - 0.5;
      const sy = (y + 0.5) * yRatio - 0.5;
      const x0 = Math.max(0, Math.min(img.width - 1, Math.floor(sx)));
      const y0 = Math.max(0, Math.min(img.height - 1, Math.floor(sy)));
      const x1 = Math.max(0, Math.min(img.width - 1, x0 + 1));
      const y1 = Math.max(0, Math.min(img.height - 1, y0 + 1));
      const fx = Math.max(0, Math.min(1, sx - x0));
      const fy = Math.max(0, Math.min(1, sy - y0));
      const o = (y * w + x) * 4;
      for (let c = 0; c < 4; c++) {
        const p00 = img.data[(y0 * img.width + x0) * 4 + c];
        const p10 = img.data[(y0 * img.width + x1) * 4 + c];
        const p01 = img.data[(y1 * img.width + x0) * 4 + c];
        const p11 = img.data[(y1 * img.width + x1) * 4 + c];
        const top = p00 + (p10 - p00) * fx;
        const bot = p01 + (p11 - p01) * fx;
        out[o + c] = Math.round(top + (bot - top) * fy);
      }
    }
  }
  return { width: w, height: h, data: out };
}

// ---------------------------------------------------------------- crop
function crop(img, x, y, w, h) {
  const cw = Math.min(w, img.width - x);
  const ch = Math.min(h, img.height - y);
  const out = Buffer.alloc(cw * ch * 4);
  for (let row = 0; row < ch; row++) {
    img.data.copy(
      out,
      row * cw * 4,
      ((y + row) * img.width + x) * 4,
      ((y + row) * img.width + x + cw) * 4,
    );
  }
  return { width: cw, height: ch, data: out };
}

// ---------------------------------------------------------------- quantize
function loadPalette() {
  const p = flagStr('palette', '');
  if (p && existsSync(p)) {
    const json = JSON.parse(readFileSync(p, 'utf8'));
    const list = Array.isArray(json) ? json : json.palette;
    return list.map(hexToRgb);
  }
  return DEFAULT_PALETTE.map(hexToRgb);
}

function quantize(img, keep) {
  const palette = loadPalette();
  const out = Buffer.from(img.data); // mutate in place, alpha preserved
  // optional: keep only the N most-used palette entries for this image
  let allowed = palette;
  if (keep && keep > 0 && keep < palette.length) {
    const counts = new Array(palette.length).fill(0);
    for (let i = 0; i < out.length; i += 4) {
      if (out[i + 3] < 8) continue;
      let best = 0;
      let bestD = Infinity;
      for (let p = 0; p < palette.length; p++) {
        const dr = out[i] - palette[p][0];
        const dg = out[i + 1] - palette[p][1];
        const db = out[i + 2] - palette[p][2];
        const d = dr * dr + dg * dg + db * db;
        if (d < bestD) {
          bestD = d;
          best = p;
        }
      }
      counts[best]++;
    }
    const order = counts
      .map((c, idx) => [c, idx])
      .sort((a, b) => b[0] - a[0])
      .slice(0, keep)
      .map(([, idx]) => idx);
    allowed = order.map((idx) => palette[idx]);
  }
  for (let i = 0; i < out.length; i += 4) {
    if (out[i + 3] < 8) continue; // leave transparent pixels untouched
    let best = allowed[0];
    let bestD = Infinity;
    for (const p of allowed) {
      const dr = out[i] - p[0];
      const dg = out[i + 1] - p[1];
      const db = out[i + 2] - p[2];
      const d = dr * dr + dg * dg + db * db;
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    out[i] = best[0];
    out[i + 1] = best[1];
    out[i + 2] = best[2];
  }
  return { width: img.width, height: img.height, data: out };
}

// ---------------------------------------------------------------- keyout
function keyout(img, colorHex, tol) {
  const [kr, kg, kb] = hexToRgb(colorHex);
  const t2 = tol * tol;
  const out = Buffer.from(img.data);
  for (let i = 0; i < out.length; i += 4) {
    const dr = out[i] - kr;
    const dg = out[i + 1] - kg;
    const db = out[i + 2] - kb;
    if (dr * dr + dg * dg + db * db <= t2) {
      out[i + 3] = 0; // fully transparent
    } else if (out[i + 3] > 0) {
      // despill: pull green down on near-key pixels to kill fringe
      const near = dr * dr + dg * dg + db * db <= t2 * 4;
      if (near && out[i + 1] > Math.max(out[i], out[i + 2])) {
        out[i + 1] = Math.max(out[i], out[i + 2]);
      }
    }
  }
  return { width: img.width, height: img.height, data: out };
}

// ---------------------------------------------------------------- dispatch
const cmd = arg(0);
const img = cmd && ['resize', 'crop', 'quantize', 'keyout'].includes(cmd) ? decodePNG(arg(1)) : null;

if (cmd === 'resize') {
  const w = Number(arg(3));
  const h = Number(arg(4)) || Math.round((img.height / img.width) * w);
  const r = resize(img, w, h);
  writeFileSync(arg(2), encodePNG(r.width, r.height, r.data));
  console.log(`resize → ${arg(2)} (${r.width}x${r.height})`);
} else if (cmd === 'crop') {
  const r = crop(img, Number(arg(3)), Number(arg(4)), Number(arg(5)), Number(arg(6)));
  writeFileSync(arg(2), encodePNG(r.width, r.height, r.data));
  console.log(`crop → ${arg(2)} (${r.width}x${r.height})`);
} else if (cmd === 'quantize') {
  const r = quantize(img, flag('keep', 0));
  writeFileSync(arg(2), encodePNG(r.width, r.height, r.data));
  console.log(`quantize → ${arg(2)} (${r.width}x${r.height})`);
} else if (cmd === 'keyout') {
  const r = keyout(img, flagStr('color', '00ff00'), flag('tol', 48));
  writeFileSync(arg(2), encodePNG(r.width, r.height, r.data));
  console.log(`keyout → ${arg(2)} (${r.width}x${r.height})`);
} else if (cmd === 'sheet3') {
  // split a 3-up tower sheet (base/upgraded/elite) into equal columns
  const prefix = arg(3);
  const cw = Math.floor(img.width / 3);
  for (let i = 0; i < 3; i++) {
    const r = crop(img, i * cw, 0, cw, img.height);
    const name = `${prefix}_t${i}.png`;
    writeFileSync(name, encodePNG(r.width, r.height, r.data));
    console.log(`sheet3 → ${name} (${r.width}x${r.height})`);
  }
} else {
  console.error(
    'usage: art-process.mjs resize|crop|quantize|keyout <in> <out> [...]\n' +
      '       art-process.mjs sheet3 <in> <outPrefix>',
  );
  process.exit(1);
}