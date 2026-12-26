// Everything done to a photo happens here, on this computer: resize, lift it off its background, read the colors.
import { COLORS } from '../lib/taxonomy.js';
import { call } from './dom.js';

const MAX = 1200;

export async function openPhoto(bytes) {
  const blob = new Blob([bytes]);
  try { return await createImageBitmap(blob); } catch { return createImageBitmap(new Blob([await call('convertPhoto', bytes)])); }
}

const draw = (img, w, h) => {
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
  c.getContext('2d', { willReadFrequently: true }).drawImage(img, 0, 0, w, h);
  return c;
};
export function shrink(img, max = MAX) {
  const k = Math.min(1, max / Math.max(img.width, img.height));
  return draw(img, Math.round(img.width * k), Math.round(img.height * k));
}

const rgb = c => new Uint8Array(c.getContext('2d').getImageData(0, 0, c.width, c.height).data.filter((_, i) => i % 4 < 3));

/** Guesses the type and pattern of what a photo shows. The model wants a small square, so the rest is filled with white. */
export async function lookAt(source) {
  const side = 224, k = side / Math.max(source.width, source.height), w = source.width * k, h = source.height * k;
  const c = Object.assign(document.createElement('canvas'), { width: side, height: side }), ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, side, side); ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, (side - w) / 2, (side - h) / 2, w, h);
  return call('recognize', rgb(c));
}

/** Lifts the thing in a photo off its backdrop. Returns null when nothing stands out. */
export async function cutOut(source) {
  const { width: w, height: h } = source, c = draw(source, w, h), ctx = c.getContext('2d'), img = ctx.getImageData(0, 0, w, h), d = img.data;
  let clear = 0;
  for (let p = 0; p < w * h; p++) if (d[p * 4 + 3] < 10) clear++;
  if (clear > w * h * 0.05) return trim(c, d, w, h);
  const side = 1024, found = await call('findCutOut', rgb(draw(source, side, side)));
  const small = new ImageData(side, side);
  for (let p = 0; p < side * side; p++) { small.data[p * 4] = found[p]; small.data[p * 4 + 3] = 255; }
  const m = Object.assign(document.createElement('canvas'), { width: side, height: side });
  m.getContext('2d').putImageData(small, 0, 0);
  const mask = draw(m, w, h).getContext('2d').getImageData(0, 0, w, h).data;
  let kept = 0;
  // The model is unsure along edges and in shadows, so only its surer half counts.
  for (let p = 0; p < w * h; p++) { const a = Math.min(1, Math.max(0, (mask[p * 4] / 255 - 0.5) / 0.2)); d[p * 4 + 3] = a * 255; kept += a; }
  if (kept < w * h * 0.01 || kept > w * h * 0.98) return null;
  dropSpecks(d, w, h, kept * 0.005);
  cleanEdge(d, w, h);
  ctx.putImageData(img, 0, 0);
  return trim(c, d, w, h);
}

/** Clears bits floating on their own that are smaller than `least` pixels. */
function dropSpecks(d, w, h, least) {
  const seen = new Uint8Array(w * h);
  for (let start = 0; start < w * h; start++) {
    if (seen[start] || !d[start * 4 + 3]) continue;
    const bit = [start]; seen[start] = 1;
    for (let n = 0; n < bit.length; n++) {
      const p = bit[n], x = p % w;
      for (const q of [x ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) if (q >= 0 && q < w * h && !seen[q] && d[q * 4 + 3]) { seen[q] = 1; bit.push(q); }
    }
    if (bit.length < least) for (const p of bit) d[p * 4 + 3] = 0;
  }
}

/** Pixels along the edge have some backdrop color mixed in, so they take the color of the pixels just inside. */
function cleanEdge(d, w, h) {
  const around = p => [p - 1, p + 1, p - w, p + w].filter(q => q >= 0 && q < w * h), edge = new Set();
  let rim = [];
  for (let p = 0; p < w * h; p++) if (d[p * 4 + 3] && around(p).some(q => !d[q * 4 + 3])) { edge.add(p); rim.push(p); }
  for (let n = 0; n < Math.max(w, h) / 400; n++) rim = rim.flatMap(p => around(p).filter(q => d[q * 4 + 3] && !edge.has(q) && edge.add(q)));
  for (let n = 0; n < 8 && edge.size; n++) {
    const next = [];
    for (const p of edge) {
      const inside = around(p).filter(q => d[q * 4 + 3] && !edge.has(q));
      if (inside.length) next.push([p, [0, 1, 2].map(k => inside.reduce((s, q) => s + d[q * 4 + k], 0) / inside.length)]);
    }
    for (const [p, color] of next) { edge.delete(p); color.forEach((v, k) => { d[p * 4 + k] = v; }); }
  }
}

function trim(c, d, w, h) {
  let x0 = w, x1 = 0, y0 = h, y1 = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 40) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  if (x1 <= x0 || y1 <= y0) return null;
  const out = Object.assign(document.createElement('canvas'), { width: x1 - x0 + 1, height: y1 - y0 + 1 });
  out.getContext('2d', { willReadFrequently: true }).drawImage(c, -x0, -y0);
  return out;
}

const lab = (r, g, b) => {
  const f = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const [R, G, B] = [f(r), f(g), f(b)], t = v => v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116;
  const X = t((0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047), Y = t(0.2126 * R + 0.7152 * G + 0.0722 * B), Z = t((0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883);
  return [116 * Y - 16, 500 * (X - Y), 200 * (Y - Z)];
};
const PALETTE = Object.entries(COLORS).map(([name, { hex }]) => [name, lab(...[1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)))]);

/** Names the main colors in a photo, strongest first. `isCut` says the backdrop is already gone. */
export function readColors(source, isCut) {
  const c = shrink(source, 160), { width: w, height: h } = c, d = c.getContext('2d').getImageData(0, 0, w, h).data, votes = {};
  let total = 0;
  const m = isCut ? 0 : 0.25;
  for (let y = Math.floor(h * m); y < h * (1 - m); y++) for (let x = Math.floor(w * m); x < w * (1 - m); x++) {
    const i = (y * w + x) * 4;
    if (d[i + 3] < 200) continue;
    const [L, a, b] = lab(d[i], d[i + 1], d[i + 2]);
    let name, low = Infinity;
    // Folds change lightness far more than hue, so lightness counts for less.
    for (const [n, p] of PALETTE) { const dist = ((L - p[0]) * 0.6) ** 2 + (a - p[1]) ** 2 + (b - p[2]) ** 2; if (dist < low) { low = dist; name = n; } }
    votes[name] = (votes[name] ?? 0) + 1; total++;
  }
  const ranked = Object.entries(votes).sort((a, b) => b[1] - a[1]);
  return ranked.filter(([, n], i) => i === 0 || n > total * 0.2).slice(0, 3).map(([n]) => n);
}

// Safari can't write WebP and falls back to PNG, which is right for cut-outs but huge for full photos.
export const forSaving = async (canvas, isCut) => { const b = await toBytes(canvas); return b[0] === 0x89 && !isCut ? toBytes(canvas, 'image/jpeg') : b; };
export const toBytes = async (canvas, type = 'image/webp', quality = 0.88) => new Uint8Array(await (await new Promise(r => canvas.toBlob(r, type, quality))).arrayBuffer());

/** Reads the words on a tag, turning the photo if it was taken sideways. */
export async function readTag(img) {
  let best = { text: '', score: -1 };
  for (const turn of [0, 90, 270, 180]) {
    const k = Math.min(3, 1800 / Math.max(img.width, img.height)), w = Math.round(img.width * k), h = Math.round(img.height * k);
    const c = Object.assign(document.createElement('canvas'), turn % 180 ? { width: h, height: w } : { width: w, height: h }), ctx = c.getContext('2d');
    ctx.filter = 'grayscale(1) contrast(1.4)';
    ctx.translate(c.width / 2, c.height / 2); ctx.rotate(turn * Math.PI / 180); ctx.drawImage(img, -w / 2, -h / 2, w, h);
    const { text, confidence } = await call('readText', await toBytes(c, 'image/png'));
    const words = text.match(/[A-Za-z]{3,}/g)?.length ?? 0, score = confidence * Math.min(words, 12);
    if (score > best.score) best = { text, score };
    if (confidence > 65 && words >= 4) break;
  }
  return best.text;
}
