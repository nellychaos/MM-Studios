// PNG read, write and compare for the regression net (no npm packages: node:zlib only). Reads the 8-bit RGB and RGBA PNGs that
// Chrome's Page.captureScreenshot writes (and this file writes), so baselines and diffs need nothing outside Node.
import zlib from 'node:zlib';

const SIG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = b => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };

// { width, height, data: Uint8Array RGBA }
export function decode(buf) {
  if (!buf.subarray(0, 8).equals(SIG)) throw new Error('not a PNG');
  let p = 8, w = 0, h = 0, depth = 0, type = 0, inter = 0; const idat = [];
  while (p < buf.length) { const len = buf.readUInt32BE(p), kind = buf.toString('latin1', p + 4, p + 8), d = buf.subarray(p + 8, p + 8 + len); p += 12 + len;
    if (kind === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); depth = d[8]; type = d[9]; inter = d[12]; }
    else if (kind === 'IDAT') idat.push(d); else if (kind === 'IEND') break; }
  if (depth !== 8 || (type !== 2 && type !== 6) || inter) throw new Error(`unsupported PNG (depth ${depth}, colour type ${type}, interlace ${inter})`);
  const bpp = type === 6 ? 4 : 3, stride = w * bpp, raw = zlib.inflateSync(Buffer.concat(idat)), px = new Uint8Array(stride * h), out = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) { const f = raw[y * (stride + 1)], src = y * (stride + 1) + 1, row = y * stride, up = row - stride;
    for (let x = 0; x < stride; x++) { const a = x >= bpp ? px[row + x - bpp] : 0, b = y ? px[up + x] : 0, c = y && x >= bpp ? px[up + x - bpp] : 0; let v = raw[src + x];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const pp = a + b - c, pa = Math.abs(pp - a), pb = Math.abs(pp - b), pc = Math.abs(pp - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      px[row + x] = v & 255; } }
  for (let i = 0, j = 0; i < w * h; i++, j += bpp) { out[i * 4] = px[j]; out[i * 4 + 1] = px[j + 1]; out[i * 4 + 2] = px[j + 2]; out[i * 4 + 3] = bpp === 4 ? px[j + 3] : 255; }
  return { width: w, height: h, data: out };
}

// RGB (the alpha is dropped: screenshots are opaque) with a filter chosen for each row (the least sum of absolute values, as libpng
// does), so a baseline is about a third smaller than Chrome's own PNG and the pixels are the same
export function encode({ width: w, height: h, data }) {
  const stride = w * 3, rgb = new Uint8Array(stride * h); for (let i = 0, j = 0; i < w * h; i++, j += 3) { rgb[j] = data[i * 4]; rgb[j + 1] = data[i * 4 + 1]; rgb[j + 2] = data[i * 4 + 2]; }
  const raw = Buffer.alloc((stride + 1) * h), cand = [0, 1, 2, 3, 4].map(() => new Uint8Array(stride));
  for (let y = 0; y < h; y++) { const row = y * stride, up = row - stride; let best = 0, bestSum = Infinity;
    for (let f = 0; f < 5; f++) { const o = cand[f]; let sum = 0;
      for (let x = 0; x < stride; x++) { const v = rgb[row + x], a = x >= 3 ? rgb[row + x - 3] : 0, b = y ? rgb[up + x] : 0, c = y && x >= 3 ? rgb[up + x - 3] : 0;
        let p = 0; if (f === 1) p = a; else if (f === 2) p = b; else if (f === 3) p = (a + b) >> 1; else if (f === 4) { const pp = a + b - c, pa = Math.abs(pp - a), pb = Math.abs(pp - b), pc = Math.abs(pp - c); p = pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
        const d = (v - p) & 255; o[x] = d; sum += d < 128 ? d : 256 - d; if (sum >= bestSum) break; }
      if (sum < bestSum) { bestSum = sum; best = f; } }
    raw[y * (stride + 1)] = best; Buffer.from(cand[best].buffer, 0, stride).copy(raw, y * (stride + 1) + 1); }
  const chunk = (kind, d) => { const len = Buffer.alloc(4), body = Buffer.concat([Buffer.from(kind, 'latin1'), d]), crc = Buffer.alloc(4); len.writeUInt32BE(d.length); crc.writeUInt32BE(crc32(body)); return Buffer.concat([len, body, crc]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([SIG, chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9, memLevel: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

// Compare two images. A pixel differs when any channel differs by more than `tol` (0-255). Two limits catch two kinds of change:
//   ratio:   the share of the frame that differs (a moved camera, a missing renderer, a changed menu)
//   cluster: the largest connected patch of different pixels, in pixels (a small object that should not be there: a ghost rabbit,
//            a card over the bowler). Scattered single pixels from GPU rounding never join into a large patch.
// Returns { same, ratio, cluster, at: [x, y] of the largest patch, diff: an RGBA image (the baseline dimmed, the changes in red) }.
export function compare(a, b, { tol = 40, ratio = 0.004, cluster = 160 } = {}) {
  if (a.width !== b.width || a.height !== b.height) return { same: false, ratio: 1, cluster: a.width * a.height, at: [0, 0], why: `size ${a.width}x${a.height} against ${b.width}x${b.height}`, diff: null };
  const w = a.width, h = a.height, n = w * h, bad = new Uint8Array(n), out = new Uint8Array(n * 4); let count = 0;
  for (let i = 0; i < n; i++) { const k = i * 4, d = Math.max(Math.abs(a.data[k] - b.data[k]), Math.abs(a.data[k + 1] - b.data[k + 1]), Math.abs(a.data[k + 2] - b.data[k + 2]));
    if (d > tol) { bad[i] = 1; count++; out[k] = 255; out[k + 1] = 0; out[k + 2] = 0; out[k + 3] = 255; }
    else { const g = (a.data[k] * 0.3 + a.data[k + 1] * 0.59 + a.data[k + 2] * 0.11) * 0.35; out[k] = out[k + 1] = out[k + 2] = g; out[k + 3] = 255; } }
  // the largest patch: 8-connected, by a flood fill over the different pixels
  let best = 0, at = [0, 0]; const seen = new Uint8Array(n), stack = new Int32Array(n);
  for (let i = 0; i < n; i++) { if (!bad[i] || seen[i]) continue; let top = 0, size = 0, minx = w, miny = h; stack[top++] = i; seen[i] = 1;
    while (top) { const j = stack[--top], x = j % w, y = (j - x) / w; size++; if (x < minx) minx = x; if (y < miny) miny = y;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue; const q = yy * w + xx; if (bad[q] && !seen[q]) { seen[q] = 1; stack[top++] = q; } } }
    if (size > best) { best = size; at = [minx, miny]; } }
  const r = count / n;
  return { same: r <= ratio && best <= cluster, ratio: r, cluster: best, at, diff: { width: w, height: h, data: out } };
}

// half size: the mean of each 2x2 block (desktop baselines are kept at 640x400, a quarter of the bytes in git)
export function half({ width: w, height: h, data }) {
  const W = w >> 1, H = h >> 1, out = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const o = (y * W + x) * 4, a = ((2 * y) * w + 2 * x) * 4, b = a + w * 4;
    for (let c = 0; c < 4; c++) out[o + c] = (data[a + c] + data[a + 4 + c] + data[b + c] + data[b + 4 + c] + 2) >> 2; }
  return { width: W, height: H, data: out };
}
