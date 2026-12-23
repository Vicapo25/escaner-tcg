// Qué impresión es (idioma o edición) cuando varias comparten dibujo: se compara la carta con las imágenes de catálogo solo donde esas imágenes son distintas (textos, número, símbolo). Sin leer nada. Sin DOM.
import { align, grays, template } from './align.js'; import { warp } from './see.js';
export const PW = 480, PH = 670, BW = 32, BH = 14; const SX = 4, SY = 3, R = 7;
export const gray = (d, n) => { const g = new Float32Array(n); for (let i = 0, o = 0; i < n; i++, o += 4) g[i] = d[o] * .3 + d[o + 1] * .59 + d[o + 2] * .11; return g; };
/** Quita luz y color de fondo: queda el trazo, con contraste parecido en toda la carta. */
export function strokes(g, w = PW, h = PH) {
  const W = w + 1, A = new Float64Array(W * (h + 1)), B = new Float64Array(W * (h + 1)), o = new Float32Array(w * h);
  for (let y = 0; y < h; y++) { let a = 0, b = 0; for (let x = 0; x < w; x++) { const v = g[y * w + x]; a += v; b += v * v; const q = (y + 1) * W + x + 1; A[q] = A[q - W] + a; B[q] = B[q - W] + b; } }
  for (let y = 0; y < h; y++) { const y0 = Math.max(0, y - R) * W, y1 = Math.min(h, y + R + 1) * W; for (let x = 0; x < w; x++) { const x0 = Math.max(0, x - R), x1 = Math.min(w, x + R + 1), n = (y1 - y0) / W * (x1 - x0), m = (A[y1 + x1] - A[y0 + x1] - A[y1 + x0] + A[y0 + x0]) / n, s = (B[y1 + x1] - B[y0 + x1] - B[y1 + x0] + B[y0 + x0]) / n - m * m; o[y * w + x] = (g[y * w + x] - m) / (Math.sqrt(Math.max(0, s)) + 6); } }
  return o;
}
const FULL = (w, h) => [[0, 0], [w, 0], [w, h], [0, h]];
/** Imagen de catálogo preparada. d: RGBA de PW×PH. */
export const print = d => ({ d, s: strokes(gray(d, PW * PH)), T: template(warp(d, PW, PH, FULL(PW, PH), 96, 134)) });
/** Parecido de un bloque, con la carta movida (dx, dy). */
export function ncc(a, b, x, y, dx, dy) { let ab = 0, aa = 0, bb = 0, sa = 0, sb = 0; for (let j = 0; j < BH; j++) { let p = (y + j) * PW + x, q = (y + j + dy) * PW + x + dx; for (let i = 0; i < BW; i++, p++, q++) { const u = a[p], v = b[q]; ab += u * v; aa += u * u; bb += v * v; sa += u; sb += v; } } const n = BW * BH; return (ab - sa * sb / n) / Math.sqrt((aa - sa * sa / n + 8) * (bb - sb * sb / n + 8)); }
/** Bloques en los que dos impresiones se distinguen. */
function differ(P, Q) { const l = []; for (let y = 10; y + BH < PH - 8; y += BH) for (let x = 14; x + BW < PW - 14; x += BW) { let m = -1; for (let dy = -1; dy <= 1; dy++) for (let dx = -2; dx <= 2; dx++) m = Math.max(m, ncc(P.s, Q.s, x, y, dx, dy)); if (m < .5) l.push([x, y]); } return l; }
/** Bloques con dibujo de sobra en la ventana de la ilustración: los tienen igual todas las impresiones y dicen si la imagen de la cámara es nítida. */
function common(P, Q) { const l = []; for (let y = PH * .14 | 0; y + BH < PH * .44; y += BH * 2) for (let x = 50; x + BW < PW - 50; x += BW * 2) if (!Q || ncc(P.s, Q.s, x, y, 0, 0) > .7) l.push([x, y]); return l; }
/** Encaja la carta (img: RGBA; quad: sus esquinas) en cada impresión y las compara de dos en dos solo donde se distinguen.
 *  Devuelve { w: ancho en píxeles, base: parecido del dibujo común, pairs: [[i, j, bloques, parecido de i, parecido de j, ventaja de i en errores típicos]] } o null. */
export function compare(img, quad, prints) {
  const L = grays(img); let w = 0, ok = -1, top = .5; const C = prints.map((P, i) => { const r = align(L, quad, P.T, { from: 1, to: 2, turns: 7 }); if (!r || r.score < .5) return null; if (r.score > top) { top = r.score; ok = i; const q = r.quad; w = (Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]) + Math.hypot(q[2][0] - q[3][0], q[2][1] - q[3][1])) / 2; } return strokes(gray(warp(img.d, img.w, img.h, r.quad, PW, PH), PW * PH)); });
  if (ok < 0) return null; const memo = prints.map(() => new Map());
  const like = (i, x, y) => { const k = y * PW + x, m = memo[i]; if (m.has(k)) return m.get(k); let v = 0; if (C[i]) for (let dy = -SY; dy <= SY; dy++) for (let dx = -SX; dx <= SX; dx++) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X + BW <= PW && Y + BH <= PH) v = Math.max(v, ncc(prints[i].s, C[i], x, y, dx, dy)); } m.set(k, v); return v; };
  const mid = a => { a.sort((x, y) => x - y); return a[a.length >> 1] ?? 0; }, base = mid(common(prints[ok], prints[ok ? 0 : 1]).map(([x, y]) => like(ok, x, y))), pairs = [];
  for (let i = 0; i < prints.length; i++) for (let j = i + 1; j < prints.length; j++) { const B = differ(prints[i], prints[j]); let a = 0, b = 0, s = 0, z = 0; for (const [x, y] of B) { const u = like(i, x, y), v = like(j, x, y); a += u; b += v; s += u - v; z += (u - v) ** 2; } const n = B.length || 1, m = s / n; pairs.push([i, j, B.length, a / n, b / n, B.length < 3 ? 0 : m / Math.sqrt((Math.max(0, z / n - m * m) + .01) / n)]); }
  return { w, base, pairs };
}
