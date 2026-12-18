/**
 * Generates the PWA icons from the menu key art: a square crop around the
 * brass gate + locomotive, resampled to 192/512/180 plus a maskable 512
 * variant (content at 70% on the brand background, per the safe-zone spec).
 *
 * Zero dependencies: hand-rolled PNG decode (zlib inflate + scanline
 * unfilter for 8-bit RGBA, non-interlaced) and encode (deflate + CRC32),
 * matching the project's other gen-*.mjs scripts.
 *
 * Run after changing the key art:  node scripts/gen-icons.mjs
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { inflateSync, deflateSync } from 'node:zlib';

// Square region of the 1280×720 key art: gate medallion + arriving locomotive.
const CROP = { x: 540, y: 0, size: 720 };
const BG = { r: 0x0f, g: 0x16, b: 0x26 }; // #0f1626, matches manifest background

// ---------------------------------------------------------------- decode

function decodePng(buf) {
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error('not a PNG');
  let pos = 8;
  const idat = [];
  let w = 0;
  let h = 0;
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString('ascii', pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    if (type === 'IHDR') {
      w = data.readUInt32BE(0);
      h = data.readUInt32BE(4);
      if (data[8] !== 8 || data[9] !== 6 || data[12] !== 0) {
        throw new Error('expected 8-bit RGBA, non-interlaced');
      }
    } else if (type === 'IDAT') {
      idat.push(data);
    } else if (type === 'IEND') {
      break;
    }
    pos += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const bpp = 4;
  const stride = w * bpp;
  const out = Buffer.alloc(h * stride);
  let rp = 0;
  for (let y = 0; y < h; y++) {
    const filter = raw[rp++];
    const row = y * stride;
    const prev = row - stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? out[row + x - bpp] : 0;
      const b = y > 0 ? out[prev + x] : 0;
      const c = x >= bpp && y > 0 ? out[prev + x - bpp] : 0;
      let v = raw[rp + x];
      switch (filter) {
        case 1:
          v += a;
          break;
        case 2:
          v += b;
          break;
        case 3:
          v += (a + b) >> 1;
          break;
        case 4: {
          const p = a + b - c;
          const pa = Math.abs(p - a);
          const pb = Math.abs(p - b);
          const pc = Math.abs(p - c);
          v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
          break;
        }
      }
      out[row + x] = v & 0xff;
    }
    rp += stride;
  }
  return { w, h, data: out };
}

// -------------------------------------------------------------- resample

/** Box-filter crop+scale: the CROP square of src → outSize×outSize RGBA. */
function resample(src, outSize) {
  const scale = CROP.size / outSize;
  const out = Buffer.alloc(outSize * outSize * 4);
  for (let oy = 0; oy < outSize; oy++) {
    const y0 = CROP.y + oy * scale;
    const y1 = CROP.y + (oy + 1) * scale;
    for (let ox = 0; ox < outSize; ox++) {
      const x0 = CROP.x + ox * scale;
      const x1 = CROP.x + (ox + 1) * scale;
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      let wsum = 0;
      for (let sy = Math.floor(y0); sy < Math.ceil(y1); sy++) {
        const fy = Math.min(y1, sy + 1) - Math.max(y0, sy);
        for (let sx = Math.floor(x0); sx < Math.ceil(x1); sx++) {
          const fx = Math.min(x1, sx + 1) - Math.max(x0, sx);
          const wgt = fx * fy;
          const si = (sy * src.w + sx) * 4;
          r += src.data[si] * wgt;
          g += src.data[si + 1] * wgt;
          b += src.data[si + 2] * wgt;
          a += src.data[si + 3] * wgt;
          wsum += wgt;
        }
      }
      const di = (oy * outSize + ox) * 4;
      out[di] = Math.round(r / wsum);
      out[di + 1] = Math.round(g / wsum);
      out[di + 2] = Math.round(b / wsum);
      out[di + 3] = Math.round(a / wsum);
    }
  }
  return out;
}

// --------------------------------------------------------------- encode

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
  let c = -1;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}

function chunk(type, data) {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4, 8), data])), 0);
  return Buffer.concat([head, data, crc]);
}

function encodePng(w, h, data) {
  const stride = w * 4;
  const raw = Buffer.alloc(h * (stride + 1));
  for (let y = 0; y < h; y++) {
    data.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ----------------------------------------------------------------- main

const src = decodePng(readFileSync('public/assets/art/menu_keyart.png'));
if (CROP.x + CROP.size > src.w || CROP.y + CROP.size > src.h) {
  throw new Error('crop does not fit the source art');
}
mkdirSync('public/icons', { recursive: true });
writeFileSync('public/icons/icon-192.png', encodePng(192, 192, resample(src, 192)));
writeFileSync('public/icons/icon-512.png', encodePng(512, 512, resample(src, 512)));
writeFileSync('public/icons/apple-touch-icon.png', encodePng(180, 180, resample(src, 180)));

// maskable: artwork at 70% centered on the brand background (safe zone)
const INNER = 360;
const inner = resample(src, INNER);
const mask = Buffer.alloc(512 * 512 * 4);
for (let i = 0; i < 512 * 512; i++) {
  mask[i * 4] = BG.r;
  mask[i * 4 + 1] = BG.g;
  mask[i * 4 + 2] = BG.b;
  mask[i * 4 + 3] = 255;
}
const off = (512 - INNER) / 2;
for (let y = 0; y < INNER; y++) {
  inner.copy(mask, ((y + off) * 512 + off) * 4, y * INNER * 4, (y + 1) * INNER * 4);
}
writeFileSync('public/icons/icon-maskable-512.png', encodePng(512, 512, mask));

console.log('icons → public/icons/ (192, 512, 180 apple, 512 maskable)');