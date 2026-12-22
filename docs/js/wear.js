// Desgaste del dorso: cartón blanco a la vista en el borde azul. Sin DOM ni IA; todo en el móvil.
// Se recorre el contorno de la carta y se mira hacia dentro; la bola del centro sirve de referencia de blanco.
import { homography, at } from './see.js';
export const CARD = 640, H = CARD * 88 / 63;            // unidades: 640 = ancho de la carta
const R = CARD * .049, OUT = 14, IN = 22, DEPTH = OUT + IN, CELL = 16;
const PATH = (() => {                                    // contorno con esquinas redondeadas, en el sentido del reloj: [x, y, normal hacia dentro, tramo]
  const p = [], line = (x, y, dx, dy, n, nx, ny, k) => { for (let i = 0; i < n; i++) p.push([x + dx * (i + .5), y + dy * (i + .5), nx, ny, k]); };
  const arc = (cx, cy, a0, k) => { const n = Math.round(R * Math.PI / 2); for (let i = 0; i < n; i++) { const a = a0 + (i + .5) / n * Math.PI / 2, c = Math.cos(a), s = Math.sin(a); p.push([cx + R * c, cy + R * s, -c, -s, k]); } };
  const w = Math.round(CARD - 2 * R), h = Math.round(H - 2 * R);
  line(R, 0, 1, 0, w, 0, 1, 0); arc(CARD - R, R, -Math.PI / 2, 1); line(CARD, R, 0, 1, h, -1, 0, 2); arc(CARD - R, H - R, 0, 3);
  line(CARD - R, H, -1, 0, w, 0, -1, 4); arc(R, H - R, Math.PI / 2, 5); line(0, H - R, 0, -1, h, 1, 0, 6); arc(R, R, Math.PI, 7); return p;
})();
export const CELLS = Math.ceil(PATH.length / CELL), NAMES = ['borde superior', 'esquina sup. dcha.', 'borde derecho', 'esquina inf. dcha.', 'borde inferior', 'esquina inf. izda.', 'borde izquierdo', 'esquina sup. izda.'];
/** Posición (0-1 de la carta) y tramo de una celda del contorno. */
export const cellAt = (i, k = 0) => { const p = PATH[Math.min(PATH.length - 1, Math.max(0, (i + .5 + k) * CELL | 0))]; return { x: p[0] / CARD, y: p[1] / H, part: p[4] }; };
const med = a => { const s = Float32Array.from(a).sort(); return s[s.length >> 1] || 0; };

function sampler({ d, w, h }, quad) {
  const M = homography(quad);
  return (x, y, o, k) => { let [X, Y] = at(M, x / CARD, y / H); X -= .5; Y -= .5; if (X < 0 || Y < 0 || X > w - 1.001 || Y > h - 1.001) { o[k] = o[k + 1] = o[k + 2] = -1; return; } const xi = X | 0, yi = Y | 0, fx = X - xi, fy = Y - yi, p = (yi * w + xi) * 4, q = p + w * 4; for (let c = 0; c < 3; c++) o[k + c] = (d[p + c] * (1 - fx) + d[p + 4 + c] * fx) * (1 - fy) + (d[q + c] * (1 - fx) + d[q + 4 + c] * fx) * fy; };
}
function unroll(img, quad) {
  const get = sampler(img, quad), S = new Float32Array(PATH.length * DEPTH * 3);
  PATH.forEach(([x, y, nx, ny], i) => { for (let j = 0; j < DEPTH; j++) { const t = j - OUT + .5; get(x + nx * t, y + ny * t, S, (i * DEPTH + j) * 3); } });
  const t = [0, 0, 0], ch = [[], [], []]; for (let y = .54; y < .62; y += .01) for (let x = .42; x < .59; x += .01) { get(x * CARD, y * H, t, 0); if (t[0] >= 0) t.forEach((v, c) => ch[c].push(v)); }
  return { S, white: ch.map(a => Math.max(40, a.sort((p, q) => p - q)[a.length * .7 | 0] || 0)) };
}
/** Color del borde en cada punto (mediana de los alrededores, a media profundidad) y si se ve azul. */
function border({ S, white }) {
  const n = PATH.length, step = 8, m = Math.ceil(n / step), raw = Array.from({ length: m }, (_, i) => [0, 1, 2].map(c => med([10, 12, 14, 16, 18].map(j => S[(Math.min(n - 1, i * step) * DEPTH + OUT + j) * 3 + c] / white[c]))));
  return raw.map((_, i) => { const l = []; for (let k = -5; k <= 5; k++) l.push(raw[(i + k + m) % m]); const r = [0, 1, 2].map(c => med(l.map(v => v[c]))), own = raw[i]; return { r, pale: Math.min(...own) > .35 && own[0] - own[2] < .25, blue: r[2] > r[0] + .1 && r[2] > r[1] + .04 && r[0] < .5 && Math.abs(own[0] - r[0]) + Math.abs(own[2] - r[2]) < .4 }; });
}
const refAt = (B, i) => B[Math.min(B.length - 1, Math.round(i / 8))];
/** Recta más votada por los puntos donde empieza el azul, tramo a tramo. */
function edges({ S, white }, B) {
  return [0, 2, 4, 6].map(part => {
    const P = []; let k = 0; for (let i = 0; i < PATH.length; i++) { if (PATH[i][4] !== part) continue; k++; if (i % 6) continue; const { r, blue } = refAt(B, i); if (!blue) continue;
      for (let j = 0; j < DEPTH - 3; j++) { let ok = true; for (let z = 0; z < 3 && ok; z++) { const o = (i * DEPTH + j + z) * 3; ok = S[o] >= 0 && Math.abs(S[o] / white[0] - r[0]) + Math.abs(S[o + 1] / white[1] - r[1]) + Math.abs(S[o + 2] / white[2] - r[2]) < .3; } if (ok) { P.push([k, j - OUT]); break; } } }
    if (P.length < 15) return null; let best = null;
    for (let a = 0; a < 60; a++) { const p = P[(a * 37) % P.length], q = P[(a * 53 + (P.length >> 1)) % P.length]; if (Math.abs(p[0] - q[0]) < k * .3) continue; const m = (q[1] - p[1]) / (q[0] - p[0]); if (Math.abs(m) > .05) continue; const b = p[1] - m * p[0], v = P.filter(z => Math.abs(z[1] - m * z[0] - b) < 1.6); if (!best || v.length > best.n) best = { n: v.length, a: b + med(v.map(z => z[1] - m * z[0] - b)), m, k }; }
    return best && best.n > P.length * .35 ? { a: best.a, b: best.a + best.m * best.k } : null;
  });
}
const cross = (a, b, c, d) => { const x1 = b[0] - a[0], y1 = b[1] - a[1], x2 = d[0] - c[0], y2 = d[1] - c[1], k = x1 * y2 - y1 * x2 || 1e-9, t = ((c[0] - a[0]) * y2 - (c[1] - a[1]) * x2) / k; return [a[0] + x1 * t, a[1] + y1 * t]; };
/** Encaja el marco con el borde real de la carta. */
function refine(img, quad) {
  let q = quad;
  for (let t = 0; t < 2; t++) {
    const U = unroll(img, q), E = edges(U, border(U)), [T, D, L, I] = E.map(e => e || { a: 0, b: 0 }), M = homography(q), p = (x, y) => at(M, x / CARD, y / H); if (E.filter(Boolean).length < 2) return null;
    const lines = [[[R, T.a], [CARD - R, T.b]], [[CARD - D.a, R], [CARD - D.b, H - R]], [[CARD - R, H - L.a], [R, H - L.b]], [[I.a, H - R], [I.b, R]]], c = (a, b) => p(...cross(...lines[a], ...lines[b])); q = [c(3, 0), c(0, 1), c(1, 2), c(2, 3)];
  }
  return q;
}
/** Una mirada: por celda, blanco (grosor medio en unidades), -1 si ese trozo no se ve bien o -2 si está claro en todo su ancho (brillo o rotura). */
export function inspect(img, quad) {
  const q = refine(img, quad); if (!q) return null; const U = unroll(img, q), B = border(U), { S, white } = U, sum = new Float32Array(CELLS), seen = new Uint16Array(CELLS), V = new Float32Array(DEPTH), pale = new Uint16Array(CELLS);
  const n = PATH.length, hid = new Uint8Array(n);          // dedos: se descartan junto con un margen, porque su contorno parece blanco
  for (let i = 0; i < n; i++) { let k = 0; for (let j = OUT; j < OUT + 12; j++) { const o = (i * DEPTH + j) * 3, a = S[o] / white[0], b = S[o + 2] / white[2]; if (a > .25 && a - b > .18) k++; } if (k > 2) for (let z = -14; z <= 14; z++) hid[(i + z + n) % n] = 1; }
  for (let i = 0; i < n; i++) {
    const { r, blue, pale: p } = refAt(B, i), lo = Math.min(...r), c = i / CELL | 0; if (hid[i]) continue; if (!blue) { if (p) pale[c]++; continue; }
    for (let j = 0; j < DEPTH; j++) { const o = (i * DEPTH + j) * 3, a = S[o] / white[0], g = S[o + 1] / white[1], b = S[o + 2] / white[2]; V[j] = S[o] < 0 ? -1 : (Math.min(a, g, b) - lo) / (1 - lo); }
    if (V[OUT] < 0) continue; seen[c]++;
    const bg = Math.max(V[OUT - 5], V[OUT - 7], V[OUT - 9]), from = bg > .5 ? 2 : 0, T = from ? .3 : Math.max(.3, bg + .1); let w = 0, gap = 0;   // con fondo blanco, el filo no se distingue del fondo
    for (let j = from; j < 18 && gap < 2; j++) { if (V[OUT + j] > T) { w++; gap = 0; } else gap++; }
    if (w > 1) sum[c] += Math.min(w + from, 14);
  }
  return { quad: q, cells: Array.from(sum, (v, c) => seen[c] < CELL * .5 ? (pale[c] > CELL * .3 ? -2 : -1) : v / seen[c]) };
}
/** Acumula varias miradas: solo cuenta lo que se repite. Los brillos se mueven; el desgaste no. */
export class Wear {
  constructor() { this.n = 0; this.hits = new Float32Array(CELLS); this.seen = new Float32Array(CELLS); this.size = new Float32Array(CELLS); this.pale = new Float32Array(CELLS); }
  add(r) { this.n++; r.cells.forEach((v, c) => { if (v < 0) { if (v === -2) this.pale[c]++; return; } this.seen[c]++; if (v > MIN) { this.hits[c]++; this.size[c] += v; } }); return this; }
  result() {
    const ok = c => this.seen[c] >= 3, sure = Array.from({ length: CELLS }, (_, c) => ok(c) && this.hits[c] / this.seen[c] >= .6), wide = c => this.pale[c] >= 3 && this.pale[c] > this.n * .4, full = sure.slice(), marks = [];
    // claro en todo el ancho: solo es rotura si está entre dos tramos ya confirmados; suelto puede ser un brillo
    for (let c = 0; c < CELLS; c++) if (sure[c]) { let k = 1, no = 0; while (k < 14 && !sure[(c + k) % CELLS] && (wide((c + k) % CELLS) || ++no < 2)) k++; if (k - no > 1 && sure[(c + k) % CELLS]) for (let z = 1; z < k; z++) full[(c + z) % CELLS] = true; }
    const on = c => full[c], size = c => sure[c] ? this.size[c] / this.hits[c] : 14; let area = 0, view = 0;
    for (let c = 0; c < CELLS; c++) { if (ok(c) || on(c)) view++; if (on(c)) area += size(c); }
    for (let c = 0; c < CELLS; c++) if (on(c)) { const { part } = cellAt(c); let m = marks.find(x => x.part === part); if (!m) marks.push(m = { part, cells: [], size: 0 }); m.cells.push(c); m.size += size(c); }
    const pct = area / CELLS / 14 * 100;
    return { ready: this.n >= 5 && view > CELLS * .5, view: view / CELLS, marks: marks.sort((a, b) => b.size - a.size), pct, level: !marks.length ? 0 : pct < LIGHT ? 1 : pct < HEAVY ? 2 : 3 };
  }
}
const MIN = .6, LIGHT = .8, HEAVY = 3;
