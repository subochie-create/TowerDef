/**
 * Pure-Node PNG toolkit (no deps): decode 8-bit PNGs, build labeled-order
 * contact-sheet montages for visual sprite identification, encode PNGs.
 *
 * Usage:
 *   node scripts/png-tools.mjs montage <dir> <out.png> [cols] [cell]
 *
 * Files are processed in sorted-filename order; montage cell i (row-major)
 * corresponds to the i-th file — the order the game mapping relies on.
 */
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import zlib from 'node:zlib';

// ---------------------------------------------------------------- CRC32
const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const t = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([t, data])));
  return Buffer.concat([len, t, data, crc]);
}

// ---------------------------------------------------------------- decode
/** Adam7 pass geometry: [xStart, yStart, xStep, yStep]. */
const ADAM7 = [
  [0, 0, 8, 8],
  [4, 0, 8, 8],
  [0, 4, 4, 8],
  [2, 0, 4, 4],
  [0, 2, 2, 4],
  [1, 0, 2, 2],
  [0, 1, 1, 2],
];

export function decodePNG(file) {
  const buf = readFileSync(file);
  let pos = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 8;
  let colorType = 6;
  let interlace = 0;
  let plte = null;
  const idat = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString('ascii', pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
      interlace = data[12];
    } else if (type === 'PLTE') plte = Buffer.from(data);
    else if (type === 'IDAT') idat.push(Buffer.from(data));
    else if (type === 'IEND') break;
    pos += 12 + len;
  }
  if (bitDepth !== 8) throw new Error(`${file}: bitDepth ${bitDepth} unsupported`);
  const channels = colorType === 6 ? 4 : colorType === 2 ? 3 : colorType === 0 ? 1 : colorType === 3 ? 1 : 0;
  if (!channels) throw new Error(`${file}: colorType ${colorType} unsupported`);

  const raw = zlib.inflateSync(Buffer.concat(idat));
  const out = Buffer.alloc(width * height * 4);

  /** Unfilter one scanline buffer in place (Paeth etc.). */
  const unfilterLine = (line, prev, filter, stride) => {
    for (let x = 0; x < stride; x++) {
      const a = x >= channels ? line[x - channels] : 0;
      const b = prev[x];
      const c = x >= channels ? prev[x - channels] : 0;
      let v = line[x];
      if (filter === 1) v += a;
      else if (filter === 2) v += b;
      else if (filter === 3) v += (a + b) >> 1;
      else if (filter === 4) {
        const pa = Math.abs(b - c);
        const pb = Math.abs(a - c);
        const pc = Math.abs(a + b - 2 * c);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      line[x] = v & 0xff;
    }
  };

  /** Expand one pass-local pixel (channel index) into out RGBA. */
  const putPixel = (ox, oy, src, si) => {
    const o = (oy * width + ox) * 4;
    if (colorType === 6) {
      out[o] = src[si];
      out[o + 1] = src[si + 1];
      out[o + 2] = src[si + 2];
      out[o + 3] = src[si + 3];
    } else if (colorType === 2) {
      out[o] = src[si];
      out[o + 1] = src[si + 1];
      out[o + 2] = src[si + 2];
      out[o + 3] = 255;
    } else if (colorType === 0) {
      out[o] = out[o + 1] = out[o + 2] = src[si];
      out[o + 3] = 255;
    } else {
      const idx = src[si];
      out[o] = plte[idx * 3];
      out[o + 1] = plte[idx * 3 + 1];
      out[o + 2] = plte[idx * 3 + 2];
      out[o + 3] = 255;
    }
  };

  let p = 0;
  if (interlace === 0) {
    const stride = width * channels;
    let prev = Buffer.alloc(stride);
    for (let y = 0; y < height; y++) {
      const filter = raw[p++];
      const line = Buffer.from(raw.subarray(p, p + stride));
      p += stride;
      unfilterLine(line, prev, filter, stride);
      for (let x = 0; x < width; x++) putPixel(x, y, line, x * channels);
      prev = line;
    }
  } else {
    for (const [xs, ys, xst, yst] of ADAM7) {
      const passW = Math.ceil((width - xs) / xst);
      const passH = Math.ceil((height - ys) / yst);
      if (passW <= 0 || passH <= 0) continue;
      const stride = passW * channels;
      let prev = Buffer.alloc(stride);
      for (let j = 0; j < passH; j++) {
        const filter = raw[p++];
        const line = Buffer.from(raw.subarray(p, p + stride));
        p += stride;
        unfilterLine(line, prev, filter, stride);
        const y = ys + j * yst;
        for (let i = 0; i < passW; i++) putPixel(xs + i * xst, y, line, i * channels);
        prev = line;
      }
    }
  }
  return { width, height, data: out };
}

// ---------------------------------------------------------------- encode
export function encodePNG(width, height, rgba) {
  const stride = width * 4;
  const raw = Buffer.alloc(height * (stride + 1));
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---------------------------------------------------------------- montage
export function montage(files, outPath, cols = 20, cell = 64) {
  const imgs = files.map(decodePNG);
  const rows = Math.ceil(imgs.length / cols);
  const pad = 2;
  const W = cols * (cell + pad) + pad;
  const H = rows * (cell + pad) + pad;
  const canvas = Buffer.alloc(W * H * 4);
  for (let i = 0; i < W * H; i++) {
    canvas[i * 4] = 0x1a;
    canvas[i * 4 + 1] = 0x1f;
    canvas[i * 4 + 2] = 0x30;
    canvas[i * 4 + 3] = 255;
  }
  imgs.forEach((img, idx) => {
    const cx = pad + (idx % cols) * (cell + pad);
    const cy = pad + Math.floor(idx / cols) * (cell + pad);
    const scale = Math.min(cell / img.width, cell / img.height, 1);
    const dw = Math.max(1, Math.round(img.width * scale));
    const dh = Math.max(1, Math.round(img.height * scale));
    const ox = cx + Math.floor((cell - dw) / 2);
    const oy = cy + Math.floor((cell - dh) / 2);
    for (let y = 0; y < dh; y++) {
      for (let x = 0; x < dw; x++) {
        const sx = Math.min(img.width - 1, Math.floor(x / scale));
        const sy = Math.min(img.height - 1, Math.floor(y / scale));
        const so = (sy * img.width + sx) * 4;
        const dO = ((oy + y) * W + (ox + x)) * 4;
        canvas[dO] = img.data[so];
        canvas[dO + 1] = img.data[so + 1];
        canvas[dO + 2] = img.data[so + 2];
        canvas[dO + 3] = img.data[so + 3];
      }
    }
  });
  writeFileSync(outPath, encodePNG(W, H, canvas));
  return { W, H, count: imgs.length };
}

// ---------------------------------------------------------------- CLI
const [cmd, dir, out, colsArg, cellArg] = process.argv.slice(2);
const runDirectly = !!process.argv[1] && process.argv[1].endsWith('png-tools.mjs');
if (cmd === 'montage' && dir && out) {
  const files = readdirSync(dir)
    .filter((f) => f.toLowerCase().endsWith('.png'))
    .sort()
    .map((f) => join(dir, f));
  const r = montage(files, out, Number(colsArg ?? 20), Number(cellArg ?? 64));
  console.log(`montage: ${r.count} files → ${out} (${r.W}x${r.H}, cols=${colsArg ?? 20})`);
  files.forEach((f, i) => console.log(`cell ${i} = ${f.split('/').pop()}`));
} else if (runDirectly) {
  console.error('usage: node scripts/png-tools.mjs montage <dir> <out.png> [cols] [cell]');
  process.exit(1);
}
