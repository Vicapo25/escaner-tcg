// Encaja una carta sobre su foto de referencia aunque haya sombras, reflejos o solo se vea un trozo. Sin DOM.
// Se compara el dibujo en gris con el contraste igualado por zonas, y se corrigen a la vez posición, giro, tamaño y perspectiva (Gauss-Newton).
import { homography, warp, dist } from './see.js';
const LV = [[24, 34, 3], [48, 67, 4], [96, 134, 5]];             // ancho, alto y radio del contraste local en cada nivel
const LOG = Float32Array.from({ length: 256 }, (_, i) => Math.log(i + 12) * 100);
const toGray = (d, n) => { const g = new Float32Array(n); for (let i = 0, o = 0; i < n; i++, o += 4) g[i] = LOG[Math.round(d[o] * .3 + d[o + 1] * .59 + d[o + 2] * .11)]; return g; };
/** Contraste local: media 0 y variación parecida en cada zona. Lo tapado (mask 0) no cuenta. */
const acc = [new Float64Array(100 * 140), new Float64Array(100 * 140), new Float64Array(100 * 140)];
function even(g, mask, w, h, r, out = new Float32Array(w * h)) {
  const W = w + 1, [A, B, C] = acc; A.fill(0, 0, W); B.fill(0, 0, W); C.fill(0, 0, W);
  for (let y = 0; y < h; y++) { let a = 0, b = 0, c = 0; const q = (y + 1) * W; A[q] = B[q] = C[q] = 0; for (let x = 0; x < w; x++) { const i = y * w + x; if (!mask || mask[i]) { const v = g[i]; a += v; b += v * v; c++; } A[q + x + 1] = A[q + x + 1 - W] + a; B[q + x + 1] = B[q + x + 1 - W] + b; C[q + x + 1] = C[q + x + 1 - W] + c; } }
  for (let y = 0; y < h; y++) { const y0 = Math.max(0, y - r) * W, y1 = Math.min(h, y + r + 1) * W; for (let x = 0; x < w; x++) { const i = y * w + x; if (mask && !mask[i]) { out[i] = 0; continue; } const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1), n = C[y1 + x1] - C[y0 + x1] - C[y1 + x0] + C[y0 + x0] || 1, m = (A[y1 + x1] - A[y0 + x1] - A[y1 + x0] + A[y0 + x0]) / n, s = (B[y1 + x1] - B[y0 + x1] - B[y1 + x0] + B[y0 + x0]) / n - m * m, v = (g[i] - m) / (Math.sqrt(Math.max(0, s)) + 5); out[i] = v > 2.5 ? 2.5 : v < -2.5 ? -2.5 : v; } }
  return out;
}
/** Referencia a partir de una carta ya enderezada (RGBA de 96×134) o de un encuadre en una imagen. */
export const TW = 96, TH = 134;
export function template(d) {
  let g = new Uint8ClampedArray(d), out = []; const src = { d: g, w: TW, h: TH };
  for (const [w, h, r] of LV) { const q = w === TW ? g : warp(src.d, TW, TH, [[0, 0], [TW, 0], [TW, TH], [0, TH]], w, h), y = toGray(q, w * h); out.push({ w, h, r, g: y }); } return out;
}
export const templateFrom = (F, quad) => template(warp(F.d, F.w, F.h, quad, TW, TH));
/** Grises de la imagen a varios tamaños. */
export function grays({ d, w, h }) {
  const L = []; let g = new Uint8ClampedArray(w * h); for (let i = 0, o = 0; i < g.length; i++, o += 4) g[i] = d[o] * .3 + d[o + 1] * .59 + d[o + 2] * .11; L.push({ g, w, h });
  while (Math.min(w, h) > 60 && L.length < 6) { const W = w >> 1, H = h >> 1, n = new Uint8ClampedArray(W * H); for (let y = 0; y < H; y++) for (let x = 0, p = y * 2 * w, q = y * W; x < W; x++, p += 2, q++) n[q] = (g[p] + g[p + 1] + g[p + w] + g[p + w + 1] + 2) >> 2; L.push({ g: n, w: W, h: H }); g = n; w = W; h = H; }
  return L;
}
const solve = (A, b, n) => { for (let i = 0; i < n; i++) { let p = i; for (let j = i + 1; j < n; j++) if (Math.abs(A[j][i]) > Math.abs(A[p][i])) p = j; if (Math.abs(A[p][i]) < 1e-9) return null; [A[i], A[p]] = [A[p], A[i]]; [b[i], b[p]] = [b[p], b[i]]; for (let j = i + 1; j < n; j++) { const f = A[j][i] / A[i][i]; if (!f) continue; for (let k = i; k < n; k++) A[j][k] -= f * A[i][k]; b[j] -= f * b[i]; } } const x = Array(n); for (let i = n - 1; i >= 0; i--) { let s = b[i]; for (let k = i + 1; k < n; k++) s -= A[i][k] * x[k]; x[i] = s / A[i][i]; } return x; };
const mul = (a, b) => [a[0] * b[0] + a[1] * b[3] + a[2] * b[6], a[0] * b[1] + a[1] * b[4] + a[2] * b[7], a[0] * b[2] + a[1] * b[5] + a[2] * b[8], a[3] * b[0] + a[4] * b[3] + a[5] * b[6], a[3] * b[1] + a[4] * b[4] + a[5] * b[7], a[3] * b[2] + a[4] * b[5] + a[5] * b[8], a[6] * b[0] + a[7] * b[3] + a[8] * b[6], a[6] * b[1] + a[7] * b[4] + a[8] * b[7], a[6] * b[2] + a[7] * b[5] + a[8] * b[8]];
/** Lee la carta a través de M (cuadrado centrado en 0, de -.5 a .5) con el tamaño de un nivel. */
function read(L, M, w, h, g, mask) {
  const px = Math.abs(Math.hypot(M[0], M[3]) / (M[8] || 1)) / w, k = Math.max(0, Math.min(L.length - 1, Math.round(Math.log2(Math.max(1, px)) - .2))), { g: G, w: W, h: H } = L[k], z = 1 / 2 ** k; let n = 0;
  for (let y = 0; y < h; y++) { const v = (y + .5) / h - .5; for (let x = 0; x < w; x++) { const u = (x + .5) / w - .5, i = y * w + x, t = z / (M[6] * u + M[7] * v + M[8]), X = (M[0] * u + M[1] * v + M[2]) * t - .5, Y = (M[3] * u + M[4] * v + M[5]) * t - .5; if (!(X >= 0 && Y >= 0 && X < W - 1 && Y < H - 1)) { mask[i] = 0; g[i] = 0; continue; } const a = X | 0, b = Y | 0, fx = X - a, fy = Y - b, o = b * W + a, s = (G[o] * (1 - fx) + G[o + 1] * fx) * (1 - fy) + (G[o + W] * (1 - fx) + G[o + W + 1] * fx) * fy, j = s | 0; g[i] = LOG[j] + (LOG[j < 255 ? j + 1 : 255] - LOG[j]) * (s - j); mask[i] = 1; n++; } }
  return n / (w * h);
}
/** Parecido solo de la ventana del dibujo: dos cartas distintas pueden compartir marco y plantilla. */
function inner(P, Q, mask, w, h) { let ab = 0, aa = 0, bb = 0; for (let y = h * .13 | 0; y < h * .46; y++) for (let x = w * .12 | 0; x < w * .88; x++) { const i = y * w + x; if (mask[i]) { ab += P[i] * Q[i]; aa += P[i] * P[i]; bb += Q[i] * Q[i]; } } return ab / (Math.sqrt(aa * bb) || 1); }
/** quad: por dónde empezar. Devuelve { quad, score (-1 a 1), seen (parte visible), art (parecido del dibujo) } o null si se pierde. from/to: niveles; el 2 es para mirar muy de cerca. */
export function align(L, quad, T, { from = 0, to = 1, turns = 9 } = {}) {
  const c = homography(quad), U = [1, 0, .5, 0, 1, .5, 0, 0, 1]; let M = mul([...c, 1], U), score = -1, seen = 0, art = 0; const M0 = M;
  for (let lv = from; lv <= to; lv++) {
    const { w, h, r, g: tg } = T[lv], N = w * h, g = new Float32Array(N), mask = new Uint8Array(N), P = new Float32Array(N), Q = new Float32Array(N); let last = -1, best = null;
    for (let it = 0; it <= turns; it++) {
      seen = read(L, M, w, h, g, mask); if (seen < .08) return null; even(g, mask, w, h, r, P); even(tg, seen < 1 ? mask : null, w, h, r, Q);
      let ab = 0, aa = 0, bb = 0; for (let i = 0; i < N; i++) if (mask[i]) { ab += P[i] * Q[i]; aa += P[i] * P[i]; bb += Q[i] * Q[i]; } score = ab / (Math.sqrt(aa * bb) || 1); if (!best || score > best.score) best = { M, score, seen, art: inner(P, Q, mask, w, h) }; if (it === turns || it > 2 && score < last + .002 && score < best.score + .001 && it > 4) break; last = score;
      const n = lv === 0 ? 4 : 8, A = Array.from({ length: n }, () => new Float64Array(n)), b = new Float64Array(n), J = new Float64Array(n), gain = Math.sqrt(bb / (aa || 1));
      for (let y = 1; y < h - 1; y++) { const v = (y + .5) / h - .5; for (let x = 1; x < w - 1; x++) { const i = y * w + x; if (!mask[i] || !mask[i - 1] || !mask[i + 1] || !mask[i - w] || !mask[i + w]) continue; const u = (x + .5) / w - .5, gx = (P[i + 1] - P[i - 1] + Q[i + 1] - Q[i - 1]) * w / 4, gy = (P[i + w] - P[i - w] + Q[i + w] - Q[i - w]) * h / 4, e = Q[i] - P[i] * gain, W = Math.abs(e) > 1 ? 1 / Math.abs(e) : 1;
        if (n === 4) { const as = h / w; J[0] = gx; J[1] = gy; J[2] = gx * u + gy * v; J[3] = -gx * v * 88 / 63 + gy * u * 63 / 88; } else { const s = gx * u + gy * v; J[0] = gx; J[1] = gy; J[2] = gx * u; J[3] = gx * v; J[4] = gy * u; J[5] = gy * v; J[6] = -s * u; J[7] = -s * v; }
        for (let a = 0; a < n; a++) { const k = J[a] * W; b[a] += k * e; for (let q = a; q < n; q++) A[a][q] += k * J[q]; } } }
      const tr = N * seen; for (let a = 0; a < n; a++) { for (let q = 0; q < a; q++) A[a][q] = A[q][a]; A[a][a] = A[a][a] * 1.01 + tr * (a > 5 ? 8 / seen : .05); } const d = solve(A, b, n); if (!d) break;
      const lim = lv ? .08 : .16; for (let a = 0; a < n; a++) d[a] = Math.max(-lim, Math.min(lim, d[a]));
      M = mul(M, n === 4 ? [1 + d[2], -d[3] * 88 / 63, d[0], d[3] * 63 / 88, 1 + d[2], d[1], 0, 0, 1] : [1 + d[2], d[3], d[0], d[4], 1 + d[5], d[1], d[6], d[7], 1]);
    }
    M = best.M; score = best.score; seen = best.seen; art = best.art;
  }
  const p = (u, v) => { const z = M[6] * u + M[7] * v + M[8]; return [(M[0] * u + M[1] * v + M[2]) / z, (M[3] * u + M[4] * v + M[5]) / z]; }, q = [p(-.5, -.5), p(.5, -.5), p(.5, .5), p(-.5, .5)];
  const a = dist(q[0], q[1]), b = dist(q[3], q[2]), e = dist(q[0], q[3]), f = dist(q[1], q[2]); if (!(a > 8 && b > 8) || Math.max(a, b) > 1.7 * Math.min(a, b) || Math.max(e, f) > 1.7 * Math.min(e, f) || (e + f) / (a + b) < 1 || (e + f) / (a + b) > 1.9) return null;
  return { quad: q, score, seen, art };
}
