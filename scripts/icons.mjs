// Makes icon-192.png and icon-512.png from a critter sprite (no dependencies).
import fs from 'node:fs'; import zlib from 'node:zlib'; import path from 'node:path'; import url from 'node:url';
import { genome, sprite, SIZE } from '../js/critters.js';
const root = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '..');
const g = genome(31337, 0, 2, false, false, 3); g.ant = 'ears';
const px = sprite(g)[0];
function png(w, h, rgba) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 4 + 1)] = 0; rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4); }
  const chunk = (t, d) => { const len = Buffer.alloc(4); len.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(zlib.crc32(td) >>> 0); return Buffer.concat([len, td, c]); };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
// plain icons fill 60%; maskable ones keep the critter inside the 80% safe circle
for (const [S, fill, name] of [[192, .6, 'icon-192'], [512, .6, 'icon-512'], [192, .42, 'icon-maskable-192'], [512, .42, 'icon-maskable-512']]) {
  const out = Buffer.alloc(S * S * 4);
  const scale = Math.floor(S * fill / SIZE), off = Math.floor((S - SIZE * scale) / 2);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = (y * S + x) * 4;
    // dark CRT with scanlines and a cyan glow
    const dx = (x - S / 2) / S, dy = (y - S / 2) / S, d = Math.sqrt(dx * dx + dy * dy);
    const glow = Math.max(0, 0.45 - d) * 2.2;
    let r = 10 + glow * 20, gg = 16 + glow * 90, b = 22 + glow * 110;
    if (((y / Math.max(1, S / 96)) | 0) % 2) { r *= 0.8; gg *= 0.8; b *= 0.8; }
    const n = (Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1; const sn = Math.abs(n) * 26;
    out[i] = Math.min(255, r + sn); out[i + 1] = Math.min(255, gg + sn); out[i + 2] = Math.min(255, b + sn); out[i + 3] = 255;
    const sx = Math.floor((x - off) / scale), sy = Math.floor((y - off) / scale);
    if (sx >= 0 && sy >= 0 && sx < SIZE && sy < SIZE) { const j = (sy * SIZE + sx) * 4; if (px[j + 3]) { out[i] = px[j]; out[i + 1] = px[j + 1]; out[i + 2] = px[j + 2]; } }
  }
  fs.writeFileSync(path.join(root, `${name}.png`), png(S, S, out));
}
console.log('icons written');
