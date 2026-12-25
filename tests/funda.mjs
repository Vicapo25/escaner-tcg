// Dorso limpio y dorso gastado, sin funda y dentro de una con el canto brillando. node tests/funda.mjs
import { createRequire } from 'module'; import { inspect, reference, Wear, NAMES } from '../docs/js/wear.js'; const sharp = createRequire(new URL('../tools/x.js', import.meta.url))('sharp'), f = new URL('../docs/data/dorso.webp', import.meta.url).pathname; let bad = 0;
const ref = reference(new Uint8ClampedArray(await sharp(f).ensureAlpha().resize(96, 134, { fit: 'fill' }).raw().toBuffer()), true), CW = 560, CH = Math.round(CW * 88 / 63), R = CW * .049, W = 760, H = 960, card = new Uint8ClampedArray(await sharp(f).ensureAlpha().resize(CW, CH, { fit: 'fill' }).raw().toBuffer());
function look(worn, sleeve, k) {
  const d = new Uint8ClampedArray(W * H * 4), X = 100 + k % 3 * 2, Y = 90 + k % 2 * 3; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const o = (y * W + x) * 4, u = x - X, v = y - Y, cx = Math.min(u, CW - 1 - u), cy = Math.min(v, CH - 1 - v), m = cx < R && cy < R ? R - Math.hypot(R - cx, R - cy) : Math.min(cx, cy); let c = [46 + (x * 7 + y * 3) % 9, 42 + (x * 5 + y) % 9, 40];
    if (m > 0) { const z = cx < R && cy < R ? [R | 0, 9] : [Math.max(5, Math.min(CW - 6, u)), Math.max(5, Math.min(CH - 6, v))], p = (z[1] * CW + z[0]) * 4;   // la imagen de catálogo trae las puntas blancas y el filo con motas claras
      c = [card[p], card[p + 1], card[p + 2]].map(z => z * .82); if (worn && (u < 90 && v < 90 && m < 7 || u > CW - 70 && v < 70 && m < 5 || v > CH - 30 && u > 200 && u < 260 && m < 4)) c = [214, 212, 206]; }
    else if (sleeve && Math.min(cx, cy) > -9) { const a = .42 + .14 * Math.sin((x + y) / 45 + k); c = c.map(z => z * (1 - a) + 200 * a); }
    if (sleeve && m > 0) c = c.map(z => z * .94 + 12); d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255; }
  return inspect({ d, w: W, h: H }, [[X, Y], [X + CW, Y], [X + CW, Y + CH], [X, Y + CH]], { front: false, ref });
}
for (const [n, worn, sleeve, ok] of [['limpia', 0, 0, l => !l], ['limpia en funda', 0, 1, l => !l], ['gastada', 1, 0, l => l > 0], ['gastada en funda', 1, 1, l => l > 0]]) { const w = new Wear(false); for (let k = 0; k < 8; k++) { const r = look(worn, sleeve, k); if (r) w.add(r); } const r = w.result(), v = r.ready && ok(r.level); bad += !v; console.log(v ? 'OK  ' : 'FALLA', n.padEnd(17), 'nivel', r.level, 'visto', r.view.toFixed(2), r.marks.map(m => NAMES[m.part] + ' ' + m.size.toFixed(1)).join(', ')); }
console.log(bad ? bad + ' fallos' : 'todo bien'); process.exit(bad ? 1 : 0);
