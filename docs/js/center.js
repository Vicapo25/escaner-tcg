// Centrado: cuánto se desvía la impresión respecto al corte de la carta. Sin DOM ni IA; todo en el móvil.
// Se encaja el dibujo sobre su imagen de catálogo (que está centrada) y se mira dónde cae de verdad cada filo.
import { homography, at } from './see.js';
import { align, grays } from './align.js';
export const MM = [63, 88];
const med = a => { const s = [...a].sort((p, q) => p - q), m = s.length >> 1; return s.length ? s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 : 0; };
const SIDES = [[0, 0, 1], [1, 0, -1], [0, 1, 1], [1, 1, -1]];    // izquierda, derecha, arriba, abajo: [lado lejano, eje, hacia dentro]

/* Desde 2011 el borde impreso mide lo mismo en todas las colecciones; medido en las imágenes de catálogo. Las anteriores son escaneos de cartas sueltas y no sirven de regla. */
const EDGE = 2.45, SHIFT = { cel25: .21, '30th': .22 };             // colecciones con la imagen de catálogo algo movida a la derecha (mm)
const CUT = { col1: 1.44, sm1: 1.44, sm2: 1.44, sm3: 1.44, sm4: 1.44, sm5: 1.44, sm6: 1.44, sm7: 1.44, smp: 1.44, sm9: 1.1 };   // imágenes inglesas recortadas: mm que les faltan por lado
/** Datos de la imagen de catálogo según su dirección, o null si con ella no se puede medir. Del dorso, el ancho real de cada borde. */
export function plan(url) {
  if (/dorso-op\.webp/.test(url)) return { cut: 0, back: true, f: [2.47, 2.47, 2.51, 2.51] };
  if (/dorso\.webp/.test(url)) return { cut: 0, back: true, f: [2.97, 3.06, 3.24, 3.04] };
  const m = /\/(en|es|ja)\/(bw|col|xy|sm|swsh|sv|me|S|SV)\/([^/]+)\//.exec(url); if (!m) return null; const [, l, , set] = m; if (l === 'en' && (set === 'sm8' || set === 'bwp')) return null;
  const k = SHIFT[set] || 0; return { cut: l === 'en' && CUT[set] || 0, f: [EDGE + k, EDGE - k, EDGE, EDGE] };
}

const RANGE = 2.3, STEP = .07, N = Math.round(2 * RANGE / STEP) + 1, ROWS = 64, MID = Math.round((RANGE - .3) / STEP);
/** Líneas candidatas a filo en un lado: [{ e: desvío en mm hacia dentro, n: apoyo }]. */
function lines({ d, w, h }, M, [far, ax, dir]) {
  const L = MM[ax], pts = [], C = [], V = new Float32Array(N * 3), G = new Float32Array(N);
  for (let r = 0; r < ROWS; r++) {
    const u = .12 + .76 * r / (ROWS - 1); let first = -1, last = -1;
    for (let k = 0; k < N; k++) { const e = -RANGE + k * STEP, s = far ? 1 - e / L : e / L; let [X, Y] = at(M, ax ? u : s, ax ? s : u); X -= .5; Y -= .5; if (!(X >= 0 && Y >= 0 && X < w - 1 && Y < h - 1)) { if (first < 0) continue; break; } if (first < 0) first = k; last = k; const a = X | 0, b = Y | 0, fx = X - a, fy = Y - b, o = (b * w + a) * 4, q = o + w * 4; for (let c = 0; c < 3; c++) V[k * 3 + c] = (d[o + c] * (1 - fx) + d[o + 4 + c] * fx) * (1 - fy) + (d[q + c] * (1 - fx) + d[q + 4 + c] * fx) * fy; }
    if (last < N - 1 || first > MID) continue; for (let k = 0; k < first * 3; k++) V[k] = V[first * 3 + k % 3];   // la carta casi llena la pantalla: lo que falta fuera se rellena liso
    G.fill(0);
    for (let k = 3; k < N - 3; k++) { let s = 0; for (let c = 0; c < 3; c++) s += Math.abs(V[(k + 1) * 3 + c] + V[(k + 2) * 3 + c] + V[(k + 3) * 3 + c] - V[(k - 1) * 3 + c] - V[(k - 2) * 3 + c] - V[(k - 3) * 3 + c]) / 3; G[k] = s; }
    const P = []; for (let k = 3; k < N - 3; k++) if (G[k] > 14 && G[k] >= G[k - 1] && G[k] > G[k + 1]) { const a = G[k - 1], b = G[k], c = G[k + 1], z = a - 2 * b + c; P.push([u - .5, -RANGE + (k + (z ? (a - c) / 2 / z : 0)) * STEP, b]); }
    P.sort((a, b) => b[2] - a[2]); pts.push(P.slice(0, 5));
    const A = new Float32Array((N + 1) * 3); for (let k = 0; k < N; k++) for (let c = 0; c < 3; c++) A[(k + 1) * 3 + c] = A[k * 3 + c] + V[k * 3 + c]; C.push([u - .5, A]);
  }
  if (pts.length < ROWS * .5) return []; const all = pts.flat(), out = [];
  for (let m = -.8; m <= .81; m += .1) { const H = new Float32Array(N); for (const [u, e] of all) { const k = Math.round((e - m * u + RANGE) / STEP); if (k >= 0 && k < N) H[k]++; } for (let k = 1; k < N - 1; k++) { const n = H[k - 1] + H[k] + H[k + 1]; if (n > pts.length * .4) out.push({ e: -RANGE + k * STEP, m, n }); } }
  out.sort((a, b) => b.n - a.n); const keep = [];
  for (const l of out) { if (keep.some(k => Math.abs(k.e - l.e) < .25)) continue; const I = all.filter(([u, e]) => Math.abs(e - l.m * u - l.e) < .15); if (!I.length) continue;
    let su = 0, se = 0, uu = 0, ue = 0; for (const [u, e] of I) { su += u; se += e; uu += u * u; ue += u * e; } const k = I.length, m = (k * ue - su * se) / (k * uu - su * su || 1); const e = (se - m * su) / k; keep.push({ e, m, n: Math.min(1, k / pts.length) * Math.min(1, step(C, e, m) / 26) }); if (keep.length > 5) break; }
  for (const l of soft(C)) if (!keep.some(k => Math.abs(k.e - l.e) < .3 && k.n > .3)) keep.push(l);
  return keep;
}
/** Filos poco marcados (borde gris sobre madera): se promedia a lo largo del lado, que borra la textura, y se busca dónde cambia el tono. */
function soft(C) {
  const out = [], W = 9, P = new Float32Array((N + 1) * 3);
  for (let m = -.4; m <= .41; m += .1) {
    P.fill(0); for (const [u, A] of C) { const z = Math.round(m * u / STEP); for (let k = 0; k <= N; k++) { const q = Math.max(0, Math.min(N, k + z)) * 3; for (let c = 0; c < 3; c++) P[k * 3 + c] += A[q + c] / C.length; } }
    const F = new Float32Array(N); for (let k = W + 4; k < N - W - 4; k++) { const d = [0, 1, 2].map(c => (P[(k + 1 + W) * 3 + c] - P[(k + 1) * 3 + c] - P[k * 3 + c] + P[(k - W) * 3 + c]) / W); F[k] = Math.abs(d[0] + d[1] + d[2]) * .25 + 1.6 * (Math.abs(d[0] - d[1]) + Math.abs(d[2] - d[1])); }
    for (let k = W + 5; k < N - W - 5; k++) if (F[k] > 16 && F[k] >= F[k - 1] && F[k] > F[k + 1]) out.push({ e: -RANGE + k * STEP, m, n: Math.min(.85, .35 + F[k] / 80), f: F[k], lim: Math.abs(m) > .35 });
  }
  out.sort((a, b) => b.f - a.f); const keep = []; for (const l of out) if (!keep.some(k => Math.abs(k.e - l.e) < .4)) keep.push(l); return keep.filter(l => !l.lim).slice(0, 3);   // una inclinación en el límite de la búsqueda no es un filo: es un renglón de texto o una veta

}
/** Cuánto cambia el color de un lado al otro de la línea, sin que cuenten vetas ni rayas: en un filo de verdad cambia. */
function step(C, e, m) {
  const D = [[], [], []]; for (const [u, A] of C) { const k = Math.round((e + m * u + RANGE) / STEP), a = Math.max(0, k - 13), b = k - 3, c = k + 4, d = Math.min(N, k + 14); if (b - a < 4 || d - c < 4) continue; for (let z = 0; z < 3; z++) D[z].push((A[d * 3 + z] - A[c * 3 + z]) / (d - c) - (A[b * 3 + z] - A[a * 3 + z]) / (b - a)); }
  return D[0].length < 20 ? 0 : D.reduce((s, x) => s + Math.abs(med(x)), 0);
}
/** De todas las parejas de líneas, la que mide lo que mide una carta: fundas y sombras no cumplen. Con dos posibles y empatadas, ninguna; en el dorso, un filo blanqueado da dos muy juntas y vale el punto medio. */
function pair(A, B, back) {
  const shut = (P, l) => Math.max(0, ...P.filter(x => x.e > l.e + .3 && x.e < l.e + 1.7).map(x => x.n)), rim = (P, l) => back ? 0 : Math.max(0, ...P.filter(x => x.n > .7 && x.e < l.e - .3 && x.e > l.e - 1.25).map(x => x.n > .9 ? x.n : (x.n - .7) * 4.5)), all = [];   // entre el filo y el dibujo no debería haber otra línea; y si hay una justo por fuera, esta es del dibujo
  for (const a of A) for (const b of B) { const over = Math.abs(a.e + b.e), off = (b.e - a.e) / 2; if (over > .6 || Math.abs(off) > 1.5 || Math.abs(a.m + b.m) > .9) continue; all.push({ s: a.n + b.n - over * .9 - Math.abs(off) * .45 - .15 * (shut(A, a) + shut(B, b)) - .4 * (rim(A, a) + rim(B, b)), off }); }
  all.sort((p, q) => q.s - p.s); const [x] = all, y = all.find(p => Math.abs(p.off - x.off) > .3); if (!x || x.s < .7) return null; const tie = y && y.s > x.s - .12;
  return !tie ? x.off : back && Math.abs(x.off - y.off) < .45 ? (x.off + y.off) / 2 : null;
}
/** Abajo, por delante, el renglón «©… Pokémon» parece un filo flojo: ahí solo vale una línea bien marcada. */
/** Una mirada: { h, v } en mm: cuánto está la impresión hacia la derecha y hacia abajo; null en lo que no se pueda medir. Sin la carta entera a la vista, null. */
export function look(img, quad, T, { cut, back }, L = grays(img)) {
  const a = align(L, quad, T, { from: 1, to: 2 }); if (!a || a.score < .55 || a.seen < .97) return null;
  let q = a.quad, M = homography(q); if (cut) { const x = cut / (MM[0] - 2 * cut), y = cut / (MM[1] - 2 * cut); q = [[-x, -y], [1 + x, -y], [1 + x, 1 + y], [-x, 1 + y]].map(p => at(M, ...p)); M = homography(q); }
  const [l, r, t, b0] = SIDES.map(s => lines(img, M, s)), b = back ? b0 : b0.filter(x => !(x.f && x.e > .65 && x.e < 1.3)), h = pair(l, r, back), v = pair(t, b, back); return { h, v, score: a.score, quad: q };
}
/** Reparto del margen en %: [izquierda, derecha] o [arriba, abajo]. */
export const split = (off, a, b) => { const p = 100 * Math.min(1, Math.max(0, (a + off) / (a + b))); return [p, 100 - p]; };
/** Acumula miradas de una misma cara y da la mediana cuando coinciden. */
export class Center {
  constructor(f) { this.f = f; this.n = this.tries = 0; this.h = []; this.v = []; }
  add(r) { this.tries++; if (r) this.n++; if (r?.h != null) this.h.push(r.h); if (r?.v != null) this.v.push(r.v); return this; }
  get done() { return this.tries >= 30 || this.n >= 14 || Math.min(this.h.length, this.v.length) >= 7; }
  result() {
    const one = (a, p, q) => { if (a.length < 4 || a.length < this.n * .4) return null; const g = a.map(m => a.filter(x => Math.abs(x - m) < .13)).sort((x, y) => y.length - x.length)[0]; return g.length >= 4 && g.length > a.length * .6 ? split(med(g), p, q) : null; }, [l, r, t, b] = this.f, h = one(this.h, l, r), v = one(this.v, t, b);
    return h || v ? { h, v, worst: Math.max(...[h, v].filter(Boolean).flat()) } : null;
  }
}
