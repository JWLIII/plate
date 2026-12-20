// Generates the app icons and iOS launch screens as PNGs (no dependencies).
// Run: node scripts/make-icons.mjs
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';

const CRC = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (buf) => { let c = 0xffffffff; for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(w, h, rgb) {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 3 + 1)] = 0; rgb.copy(raw, y * (w * 3 + 1) + 1, y * w * 3, (y + 1) * w * 3); }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

/** Colour of the plate mark at (x, y) relative to centre, in units of the mark radius R. Returns null for background. */
function mark(dx, dy, dark) {
  const r = Math.hypot(dx, dy);
  const ang = (Math.atan2(dx, -dy) + 2 * Math.PI) % (2 * Math.PI); // 0 at top, clockwise
  if (r <= 1) {
    // ring track and a 3/4 progress arc, like a calm calorie ring
    if (r >= 0.62 && r <= 0.8) {
      const onArc = ang <= Math.PI * 1.5;
      const capA = (a) => { const cx = Math.sin(a) * 0.71, cy = -Math.cos(a) * 0.71; return Math.hypot(dx - cx, dy - cy) <= 0.09; };
      if (onArc || capA(Math.PI * 1.5)) return hex('#1f9d55');
      return dark ? hex('#2c3a31') : hex('#d6efe0');
    }
    return dark ? hex('#1c1c1e') : hex('#ffffff');
  }
  return null;
}

function render(w, h, bg, cx, cy, R, dark, markBg) {
  const out = Buffer.alloc(w * h * 3);
  const b = hex(bg);
  for (let i = 0; i < w * h; i++) { out[i * 3] = b[0]; out[i * 3 + 1] = b[1]; out[i * 3 + 2] = b[2]; }
  const x0 = Math.max(0, Math.floor(cx - R - 2)), x1 = Math.min(w, Math.ceil(cx + R + 2));
  const y0 = Math.max(0, Math.floor(cy - R - 2)), y1 = Math.min(h, Math.ceil(cy + R + 2));
  const S = 4;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    let r = 0, g = 0, bl = 0;
    for (let sy = 0; sy < S; sy++) for (let sx = 0; sx < S; sx++) {
      const c = mark((x + (sx + 0.5) / S - cx) / R, (y + (sy + 0.5) / S - cy) / R, dark) ?? (markBg ? hex(markBg) : b);
      r += c[0]; g += c[1]; bl += c[2];
    }
    const i = (y * w + x) * 3;
    out[i] = r / (S * S); out[i + 1] = g / (S * S); out[i + 2] = bl / (S * S);
  }
  return out;
}

mkdirSync('public/icons', { recursive: true });
mkdirSync('public/splash', { recursive: true });

// App icon: green field, white plate with ring. iOS rounds the corners itself.
for (const size of [180, 192, 512]) {
  const rgb = render(size, size, '#1f9d55', size / 2, size / 2, size * 0.36, false);
  writeFileSync(`public/icons/${size === 180 ? 'apple-touch-icon' : 'icon-' + size}.png`, png(size, size, rgb));
}

// Launch screens: [css width, css height, device pixel ratio]
const DEVICES = [[440, 956, 3], [402, 874, 3], [430, 932, 3], [393, 852, 3], [428, 926, 3], [390, 844, 3], [375, 812, 3], [414, 896, 2], [414, 896, 3], [375, 667, 2]];
const tags = [];
for (const [cw, ch, dpr] of DEVICES) {
  const w = cw * dpr, h = ch * dpr;
  for (const dark of [false, true]) {
    const name = `splash/${w}x${h}${dark ? '-dark' : ''}.png`;
    const rgb = render(w, h, dark ? '#000000' : '#f2f2f7', w / 2, h / 2 - h * 0.04, w * 0.13, dark);
    writeFileSync(`public/${name}`, png(w, h, rgb));
    tags.push(`<link rel="apple-touch-startup-image" href="${name}" media="(prefers-color-scheme: ${dark ? 'dark' : 'light'}) and (device-width: ${cw}px) and (device-height: ${ch}px) and (-webkit-device-pixel-ratio: ${dpr}) and (orientation: portrait)" />`);
  }
}
const html = readFileSync('index.html', 'utf8').replace(/<!--SPLASH-->[\s\S]*?<!--\/SPLASH-->|<!--SPLASH-->/, `<!--SPLASH-->\n    ${tags.join('\n    ')}\n    <!--/SPLASH-->`);
writeFileSync('index.html', html);
console.log('icons and', tags.length, 'launch screens written');
