// Desgaste: cartón blanco a la vista en el borde y dobleces que lo cruzan, por detrás y por delante. Sin DOM ni IA; todo en el móvil.
// Se recorre el contorno de la carta y se mira hacia dentro. El blanco se saca de la bola del dorso o, de cerca y por delante, comparando con la imagen de catálogo.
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
/** Blanco de la escena según la imagen de catálogo: cuánta luz llega de cada color a lo que se ve de la carta. ref: { d: RGBA de 96×134, top: blanco de esa imagen }. */
function whiteBy(img, quad, ref) {
  const get = sampler(img, quad), t = [0, 0, 0], ch = [[], [], []]; for (let y = 8; y < 126; y += 4) for (let x = 6; x < 90; x += 4) { const o = (y * 96 + x) * 4; get((x + .5) / 96 * CARD, (y + .5) / 134 * H, t, 0); if (t[0] >= 0) for (let c = 0; c < 3; c++) if (ref.d[o + c] > 70) ch[c].push(t[c] / ref.d[o + c]); }
  return Math.min(...ch.map(a => a.length)) < 25 ? null : ch.map((a, c) => Math.max(40, med(a) * ref.top[c]));
}
/** Imagen de catálogo lista para comparar. En el dorso, su blanco es el de su propia bola. */
export function reference(d, back) {
  if (!back) return { d, top: [255, 255, 255] }; const ch = [[], [], []]; for (let y = 72; y < 83; y++) for (let x = 40; x < 57; x++) for (let c = 0; c < 3; c++) ch[c].push(d[(y * 96 + x) * 4 + c]); return { d, top: ch.map(a => a.sort((p, q) => p - q)[a.length * .7 | 0]) };
}
function unroll(img, quad, off, { ref, front } = {}) {
  const get = sampler(img, quad), S = new Float32Array(PATH.length * DEPTH * 3);
  PATH.forEach(([x, y, nx, ny], i) => { for (let j = 0; j < DEPTH; j++) { const t = j - OUT + .5 + (off ? off[i] : 0); get(x + nx * t, y + ny * t, S, (i * DEPTH + j) * 3); } });
  const t = [0, 0, 0], ch = [[], [], []]; for (let y = .54; y < .62; y += .01) for (let x = .42; x < .59; x += .01) { get(x * CARD, y * H, t, 0); if (t[0] >= 0) t.forEach((v, c) => ch[c].push(v)); }
  const own = () => ch.map(a => Math.max(40, a.sort((p, q) => p - q)[a.length * .7 | 0] || 0)), white = !front && ch[0].length > 80 ? own() : ref && whiteBy(img, quad, ref); return white && { S, white, front };
}
/** Color del borde en cada punto (mediana de los alrededores, a media profundidad) y si sirve para ver el blanco encima: azul en el dorso; en el frontal, liso y no muy claro, o blanco del todo entre tramos así (puede ser cartón a la vista). */
function border({ S, white, front }) {
  const n = PATH.length, step = 8, m = Math.ceil(n / step), raw = Array.from({ length: m }, (_, i) => [0, 1, 2].map(c => med((front ? [5, 7, 9, 11, 13] : [10, 12, 14, 16, 18]).map(j => S[(Math.min(n - 1, i * step) * DEPTH + OUT + j) * 3 + c] / white[c]))));
  return raw.map((_, i) => { const l = []; for (let k = -5; k <= 5; k++) l.push(raw[(i + k + m) % m]); const r = [0, 1, 2].map(c => med(l.map(v => v[c]))), own = raw[i]; if (front) return { r, pale: false, blue: Math.min(...r) >= 0 && Math.min(...r) < TOP && (Math.abs(own[0] - r[0]) + Math.abs(own[1] - r[1]) + Math.abs(own[2] - r[2]) < .3 || Math.min(...own) > .62 && Math.max(...own) - Math.min(...own) < .22) }; return { r, pale: Math.min(...own) > .35 && own[0] - own[2] < .25, blue: r[2] > r[0] + .1 && r[2] > r[1] + .04 && r[0] < .5 && Math.abs(own[0] - r[0]) + Math.abs(own[2] - r[2]) < .4 }; });
}
const TOP = .56;                                         // por encima de esta claridad (plateado, blanco) el cartón no se distingue
const refAt = (B, i) => B[Math.min(B.length - 1, Math.round(i / 8))];
/** Recta más votada: [distancia a lo largo, profundidad]. */
function vote(P, k, tol) {
  if (P.length < 15) return null; let best = null;
  for (let a = 0; a < 60; a++) { const p = P[(a * 37) % P.length], q = P[(a * 53 + (P.length >> 1)) % P.length]; if (Math.abs(p[0] - q[0]) < k * .3) continue; const m = (q[1] - p[1]) / (q[0] - p[0]); if (Math.abs(m) > (tol > 2 ? .09 : .05)) continue; const b = p[1] - m * p[0], v = P.filter(z => Math.abs(z[1] - m * z[0] - b) < tol); if (!best || v.length > best.n) best = { n: v.length, a: b + med(v.map(z => z[1] - m * z[0] - b)), m, k }; }
  return best && best.n > P.length * .35 ? { a: best.a, b: best.a + best.m * best.k } : null;
}
/** Dónde empieza el azul en cada lado, tramo a tramo. */
function edges({ S, white }, B) {
  return [0, 2, 4, 6].map(part => {
    const P = []; let k = 0; for (let i = 0; i < PATH.length; i++) { if (PATH[i][4] !== part) continue; k++; if (i % 6) continue; const { r, blue } = refAt(B, i); if (!blue) continue;
      for (let j = 0; j < DEPTH - 3; j++) { let ok = true; for (let z = 0; z < 3 && ok; z++) { const o = (i * DEPTH + j + z) * 3; ok = S[o] >= 0 && Math.abs(S[o] / white[0] - r[0]) + Math.abs(S[o + 1] / white[1] - r[1]) + Math.abs(S[o + 2] / white[2] - r[2]) < .3; } if (ok) { if (j) P.push([k, j - OUT]); break; } } }
    return vote(P, k, 1.6);
  });
}
/** Los lados salen algo curvados (objetivo del móvil, carta combada): cuánto se aparta el borde del marco en cada punto. En las esquinas se pasa de un lado al otro. */
function bend({ S, white }, B) {
  const n = PATH.length, off = new Float32Array(n), span = [0, 2, 4, 6].map(part => { const a = PATH.findIndex(p => p[4] === part); let b = a; while (b < n && PATH[b][4] === part) b++; return [a, b]; });
  const F = span.map(([a, b]) => {
    const P = []; for (let i = a; i < b; i += 4) { const { r, blue } = refAt(B, i); if (!blue) continue;
      for (let j = 1; j < DEPTH - 3; j++) { let ok = true; for (let z = 0; z < 3 && ok; z++) { const o = (i * DEPTH + j + z) * 3; ok = S[o] >= 0 && Math.abs(S[o] / white[0] - r[0]) + Math.abs(S[o + 1] / white[1] - r[1]) + Math.abs(S[o + 2] / white[2] - r[2]) < .3; } if (ok) { P.push([(i - a) / (b - a), j - OUT]); break; } } }
    if (P.length < 20) return [0, 0, 0]; let best = null; const m = P.length;
    for (let t = 0; t < 90; t++) {                        // parábola más votada: las mellas quedan fuera
      const [p, q, v] = [P[(t * 37) % m], P[(t * 53 + m / 3 | 0) % m], P[(t * 71 + m * 2 / 3 | 0) % m]], d = (p[0] - q[0]) * (p[0] - v[0]) * (q[0] - v[0]); if (Math.abs(d) < .02) continue;
      const c = (v[0] * (q[1] - p[1]) + q[0] * (p[1] - v[1]) + p[0] * (v[1] - q[1])) / d, l = (v[0] ** 2 * (p[1] - q[1]) + q[0] ** 2 * (v[1] - p[1]) + p[0] ** 2 * (q[1] - v[1])) / d, k = p[1] - c * p[0] ** 2 - l * p[0];
      if (Math.abs(c) > 32 || Math.abs(k) > 9 || Math.abs(k + l + c) > 9) continue; const e = P.map(z => z[1] - c * z[0] ** 2 - l * z[0] - k).filter(z => Math.abs(z) < 1.2); if (!best || e.length > best.n) best = { n: e.length, f: [c, l, k + med(e)] };
    }
    return best && best.n > m * .35 ? best.f : [0, 0, 0];
  });
  const val = (g, u) => F[g][0] * u * u + F[g][1] * u + F[g][2];
  span.forEach(([a, b], g) => { for (let i = a; i < b; i++) off[i] = val(g, (i - a) / (b - a)); const e = g < 3 ? span[g + 1][0] : n, x = val(g, 1), y = val((g + 1) % 4, 0); for (let i = b; i < e; i++) off[i] = x + (y - x) * (i - b + .5) / (e - b); });
  return off;
}
/** Color de lo que hay fuera de la carta en cada punto, sin que lo cambie una veta suelta. */
function outside({ S, white }) {
  const n = PATH.length, m = Math.ceil(n / 8), raw = Array.from({ length: m }, (_, i) => [0, 1, 2].map(c => med([3, 5, 7, 9].map(j => S[(Math.min(n - 1, i * 8) * DEPTH + j) * 3 + c] / white[c]))));
  return raw.map((_, i) => [0, 1, 2].map(c => med([-3, -2, -1, 0, 1, 2, 3].map(k => raw[(i + k + m) % m][c]))));
}
const cross = (a, b, c, d) => { const x1 = b[0] - a[0], y1 = b[1] - a[1], x2 = d[0] - c[0], y2 = d[1] - c[1], k = x1 * y2 - y1 * x2 || 1e-9, t = ((c[0] - a[0]) * y2 - (c[1] - a[1]) * x2) / k; return [a[0] + x1 * t, a[1] + y1 * t]; };
/** Desplaza los cuatro lados del marco lo que diga cada recta y recalcula las esquinas. */
function move(q, E) {
  const [T, D, L, I] = E.map(e => e || { a: 0, b: 0 }), M = homography(q), p = (x, y) => at(M, x / CARD, y / H);
  const lines = [[[R, T.a], [CARD - R, T.b]], [[CARD - D.a, R], [CARD - D.b, H - R]], [[CARD - R, H - L.a], [R, H - L.b]], [[I.a, H - R], [I.b, R]]], c = (a, b) => p(...cross(...lines[a], ...lines[b])); return [c(3, 0), c(0, 1), c(1, 2), c(2, 3)];
}
/** Primer encaje, con más recorrido (±4 mm): dónde se entra en el borde azul viniendo de fuera. */
function coarse(img, quad, opt) {
  const get = sampler(img, quad), white = unroll(img, quad, null, opt)?.white; if (!white) return quad; const t = [0, 0, 0], FAR = 40, P = [[], [], [], []], len = [0, 0, 0, 0];
  for (const [i, [x, y, nx, ny, part]] of PATH.entries()) {
    if (part & 1) continue; const g = part >> 1, k = ++len[g]; if (i % 8) continue; let run = 0;
    for (let j = -FAR; j < FAR; j++) { get(x + nx * j, y + ny * j, t, 0); const a = t[0] / white[0], b = t[2] / white[2]; if (t[0] >= 0 && a < .5 && b - a > .12 && b - t[1] / white[1] > .04) { if (++run === 8) { if (j - 7 > -FAR) P[g].push([k, j - 7]); break; } } else run = 0; }
  }
  const E = P.map((p, g) => vote(p, len[g], 3)); return E.filter(Boolean).length < 2 ? quad : move(quad, E);
}
/** Por delante el borde puede ser de cualquier color: el filo es el primer salto claro viniendo de fuera. */
function rim({ S, white }) {
  return [0, 2, 4, 6].map(part => {
    const P = []; let k = 0; for (let i = 0; i < PATH.length; i++) { if (PATH[i][4] !== part) continue; k++; if (i % 6) continue; const D = []; let top = 0; for (let j = 2; j < DEPTH - 2; j++) { const a = (i * DEPTH + j - 2) * 3, b = (i * DEPTH + j + 2) * 3; let d = 0; if (S[a] < 0 || S[b] < 0) d = 0; else for (let c = 0; c < 3; c++) d += Math.abs(S[b + c] - S[a + c]) / white[c]; D[j] = d; if (d > top) top = d; }
      if (top < .3) continue; for (let j = 3; j < DEPTH - 3; j++) if (D[j] > top * .6 && D[j] >= D[j - 1] && D[j] >= D[j + 1]) { P.push([k, j - OUT + .5]); break; } }
    return vote(P, k, 1.6);
  });
}
/** Encaja el marco con el borde real de la carta. */
function refine(img, quad, opt) {
  let q = opt.front ? quad : coarse(img, quad, opt), found = [];
  for (let t = 0; t < 2; t++) { const U = unroll(img, q, null, opt); if (!U) return null; const E = opt.front ? rim(U) : edges(U, border(U)); found = E.map(Boolean); if (found.filter(Boolean).length < (opt.part ? 1 : 2)) return null; const m = move(q, E), d = Math.max(...m.map((c, i) => Math.hypot(c[0] - q[i][0], c[1] - q[i][1]))); q = m; if (opt.ref && opt.front && d < Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]) * .004) break; }   // ya estaba bien puesto: no hace falta la segunda vuelta
  return { q, found };
}
/** Dobleces: líneas más claras que lo que tienen a ambos lados y que cruzan el borde azul entero. Las esquinas no se miran: su curva gastada engaña. Devuelve [posición en el filo, posición dentro]. */
const J0 = 3, SIDE = 12, OFF = R + 34;
const STRAIGHT = PATH.map(([x, y, , , k]) => k % 2 === 0 && (k % 4 === 0 ? x > OFF && x < CARD - OFF : y > OFF && y < H - OFF));
function creases({ S, white, front }, hid) {
  const n = PATH.length, ridge = new Uint8Array(n * DEPTH), at = (i, j) => { const o = (((i + n) % n) * DEPTH + OUT + j) * 3; return front ? Math.min(S[o] / white[0], S[o + 1] / white[1], S[o + 2] / white[2]) : S[o] / white[0]; }, J1 = front ? 15 : 21, step = front ? .13 : .09, w = SIDE * 2 + 3, out = [];
  for (let i = 0; i < n; i++) for (let j = J0; j <= J1; j++) if (at(i, j) - Math.max(at(i - 9, j), at(i - 12, j), at(i + 9, j), at(i + 12, j)) > step) ridge[i * DEPTH + j] = 1;
  let a = new Int8Array(w), b = new Int8Array(w), best = null;
  for (let i = 0; i < n; i++) {
    if (!STRAIGHT[i] || hid[i] || !(ridge[i * DEPTH + J0] || ridge[i * DEPTH + J0 + 1] || ridge[i * DEPTH + J0 + 2])) continue;
    a.fill(-99); a[SIDE + 1] = ridge[i * DEPTH + J0];
    for (let j = J0 + 1; j <= J1; j++) { b.fill(-99); for (let k = 1; k < w - 1; k++) { const m = Math.max(a[k - 1], a[k], a[k + 1]); if (m > -50) b[k] = m + ridge[((i + k - SIDE - 1 + n) % n) * DEPTH + j]; } [a, b] = [b, a]; }
    let k = 0; for (let z = 1; z < w; z++) if (a[z] > a[k]) k = z; const s = a[k] / (J1 - J0 + 1); if (s < .72) continue;
    if (best && i - best.i < 20) { if (s > best.s) Object.assign(best, { i, s, e: i + k - SIDE - 1 }); } else out.push(best = { i, s, e: i + k - SIDE - 1 });
  }
  return out.map(x => [x.i, x.e]);
}
/** El canto de una funda también se ve blanco, pero sigue por fuera de la carta casi con la misma fuerza y no llega al blanco del cartón, que se corta en el filo. Ahí no se sabe: ni gastado ni limpio. */
const sleeve = (v, w = 0) => { let top = 0; for (let j = 0; j < 9; j++) top = Math.max(top, v(j)); return w > 2 && top < GREY || top < .75 && Math.max(v(-4), v(-5)) > top * .55; }, GREY = .58;   // un filo de más de dos puntos que se queda en gris es plástico; uno más fino puede ser cartón emborronado
/** Puntos blancos pequeños (desde medio milímetro) en el mismo filo: más claros que el filo a ambos lados. Un reflejo suave aclara también a sus vecinos y no cuenta. Devuelve [posición, largo, fuerza]. */
const SAME = .3, RIM = .15;                                         // cuánto más claro que el interior del borde ha de ser el filo, por delante
const SPOT = { back: .09, front: .16, min: 3, max: 60 };
function spots({ S, white, front }, B, hid) {
  const n = PATH.length, e = new Float32Array(n).fill(-1), inn = new Float32Array(n), amb = new Uint8Array(n), out = [];
  for (let i = 0; i < n; i++) { if (hid[i] === 1) continue; const { r } = refAt(B, i), lo = Math.min(...r); if (lo < 0 || lo > .8) continue; let b = 0, g = 0; for (let j = 1; j < 9; j++) { const o = (i * DEPTH + OUT + j) * 3; if (S[o] < 0) { b = -1; break; } const a = Math.min(S[o] / white[0], S[o + 1] / white[1], S[o + 2] / white[2]); if (a > b) b = a; if (j > 3 && a > inn[i]) inn[i] = a; } if (b < 0) continue; for (const j of [3, 5, 7, 9]) { const o = (i * DEPTH + j) * 3; g = Math.max(g, Math.min(S[o] / white[0], S[o + 1] / white[1], S[o + 2] / white[2])); } e[i] = b; if (g > b - .05 || !front && sleeve(j => { const o = (i * DEPTH + OUT + j) * 3; return (Math.min(S[o] / white[0], S[o + 1] / white[1], S[o + 2] / white[2]) - lo) / (1 - lo); })) amb[i] = 1; if (front && b - med([12, 14, 16, 18, 20].map(j => { const o = (i * DEPTH + OUT + j) * 3; return Math.min(S[o] / white[0], S[o + 1] / white[1], S[o + 2] / white[2]); })) < RIM) amb[i] = 1; }   // si lo de fuera es igual de claro, puede ser el fondo asomando
  const base = new Float32Array(n); for (let i = 0; i < n; i += 4) { const L = [], R = []; for (let k = 10; k <= 58; k += 3) { const a = (i - k + n) % n, b = (i + k) % n; if (e[a] >= 0) L.push(inn[a]); if (e[b] >= 0) R.push(inn[b]); } const v = L.length > 8 && R.length > 8 ? Math.max(med(L), med(R)) : 9; for (let z = 0; z < 4 && i + z < n; z++) base[i + z] = v; }
  for (let i = 0, a = -1, f = 0; i <= n; i++) { const d = i < n && e[i] >= 0 && !amb[i] ? e[i] - base[i] : -1; if (d > (front ? SPOT.front : SPOT.back)) { if (a < 0) { a = i; f = 0; } f = Math.max(f, d); } else if (a >= 0) { const l = i - a; if (l >= SPOT.min && l <= SPOT.max) out.push([a + l / 2, l, f]); a = -1; } }
  const ok = new Uint8Array(n); for (let i = 0; i < n; i++) ok[i] = e[i] >= 0 && base[i] < 9 ? 1 : 0; return { out, ok };
}
/** Extremos (0-1 de la carta) de un doblez que cruza el borde. */
export const creaseLine = ([i, e]) => { const p = PATH[Math.round(i)], q = PATH[Math.min(PATH.length - 1, Math.max(0, Math.round(e)))]; return [[p[0] / CARD, p[1] / H], [(q[0] + q[2] * 26) / CARD, (q[1] + q[3] * 26) / H]]; };
/** Compara el frontal con la imagen de catálogo por cuartos: cuánto está corrida cada esquina del marco, en unidades. Un marco unos milímetros por dentro toma por dobleces las líneas del dibujo. */
const PAD = 7, grey = new WeakMap(), QUARTERS = [[0, 0], [1, 0], [1, 1], [0, 1]];
export function drift(img, quad, ref, wide = true) {
  const W = 96 + 2 * PAD, H2 = 134 + 2 * PAD, get = sampler(img, quad), G = new Float32Array(W * H2), t = [0, 0, 0]; let g = grey.get(ref); if (!g) { g = new Float32Array(96 * 134); for (let i = 0; i < g.length; i++) g[i] = ref.d[i * 4] * .3 + ref.d[i * 4 + 1] * .6 + ref.d[i * 4 + 2] * .1; grey.set(ref, g); }
  for (let y = 0; y < H2; y++) for (let x = 0; x < W; x++) { get((x - PAD + .5) / 96 * CARD, (y - PAD + .5) / 134 * H, t, 0); G[y * W + x] = t[0] < 0 ? -1 : t[0] * .3 + t[1] * .6 + t[2] * .1; }
  return QUARTERS.map(([qx, qy]) => {
    const x0 = qx * 44, y0 = qy * 62, near = (dx, dy) => { let n = 0, a = 0, b = 0, aa = 0, bb = 0, ab = 0; for (let y = y0; y < y0 + 72; y += 2) for (let x = x0 + (y >> 1 & 1); x < x0 + 52; x += 2) { const u = G[(y + PAD + dy) * W + x + PAD + dx]; if (u < 0) continue; const v = g[y * 96 + x]; n++; a += u; b += v; aa += u * u; bb += v * v; ab += u * v; } return n < 400 ? -1 : (ab - a * b / n) / Math.sqrt((aa - a * a / n) * (bb - b * b / n) + 1e-6); };
    let X = 0, Y = 0, v = near(0, 0); const go = (x, y) => { if (Math.abs(x) > PAD || Math.abs(y) > PAD) return; const s = near(x, y); if (s > v) { v = s; X = x; Y = y; } }; if (wide) for (let y = -PAD + 1; y < PAD; y += 2) for (let x = -PAD + 1; x < PAD; x += 2) go(x, y); for (let k = 0, a, b; k < 4; k++) { a = X; b = Y; for (let y = -1; y < 2; y++) for (let x = -1; x < 2; x++) if (x || y) go(a + x, b + y); if (a === X && b === Y) break; }
    const sub = (a, c) => { const k = a + c - 2 * v; return k < -1e-6 ? Math.max(-.5, Math.min(.5, (a - c) / (2 * k))) : 0; }; return [(X + (Math.abs(X) < PAD ? sub(near(X - 1, Y), near(X + 1, Y)) : 0)) / 96 * CARD, (Y + (Math.abs(Y) < PAD ? sub(near(X, Y - 1), near(X, Y + 1)) : 0)) / 134 * H, v];
  });
}
/** Mueve y agranda el marco según los cuartos que se parecen lo bastante; null si no hay de qué fiarse. */
const spread = d => {
  const seen = d.filter(c => c[2] > -1).length, ok = d.map(c => c[2] > SAME), n = ok.filter(Boolean).length; if (!n || n < seen * .75) return null;   // de cerca solo se ve algún cuarto: basta con que esos cuadren
  const mean = (k, i, s) => { const l = d.filter((_, j) => ok[j] && QUARTERS[j][i] === s); return l.length ? l.reduce((a, c) => a + c[k], 0) / l.length : null; }, pair = (a, b) => [a ?? b, b ?? a]; return [...pair(mean(0, 0, 0), mean(0, 0, 1)), ...pair(mean(1, 1, 0), mean(1, 1, 1))];   // izquierda, derecha, arriba, abajo
};
function settle(img, quad, ref) {
  for (let k = 0; k < 3; k++) { const s = spread(drift(img, quad, ref)); if (!s) return null; const gx = (s[1] - s[0]) * .68, gy = (s[3] - s[2]) * .73, mx = (s[0] + s[1]) / 2, my = (s[2] + s[3]) / 2; if (Math.max(Math.abs(gx), Math.abs(gy), Math.abs(mx), Math.abs(my)) < 4) break; const M = homography(quad); quad = QUARTERS.map(([x, y]) => at(M, x + (mx + (x ? gx : -gx)) / CARD, y + (my + (y ? gy : -gy)) / H)); }
  return quad;
}
/** Una mirada: por celda, blanco (grosor medio en unidades), -1 si ese trozo no se ve bien o -2 si está claro en todo su ancho (brillo o rotura). */
export function inspect(img, quad, opt = {}) {
  const plate = opt.front && opt.ref; if (plate) { quad = settle(img, quad, plate); if (!quad) return null; }
  const f = refine(img, quad, opt); if (!f) return null; if (plate) { const s = spread(drift(img, f.q, plate, false)); if (!s || Math.abs(s[1] - s[0]) > 16 || Math.abs(s[3] - s[2]) > 16 || Math.abs(s[0] + s[1]) > 44 || Math.abs(s[2] + s[3]) > 44) return null; }   // encajó en el dibujo y no en el cartón: esa mirada no vale
  const { q, found } = f, front = !!opt.front; let U = unroll(img, q, null, opt); if (!U) return null; let B = border(U); U = unroll(img, q, bend(U, B), opt); if (!U) return null; B = border(U); const O = outside(U), { S, white } = U, sum = new Float32Array(CELLS), veil = new Uint16Array(CELLS), seen = new Uint16Array(CELLS), V = new Float32Array(DEPTH), pale = new Uint16Array(CELLS);
  let light = 0; const n = PATH.length, hid = new Uint8Array(n); if (front) for (let i = 0; i < n; i++) if (!refAt(B, i).blue) for (let z = -20; z <= 20; z++) hid[(i + z + n) % n] = 2;   // un dibujo que cruza el borde no es un doblez
           // dedos: se descartan junto con un margen, porque su contorno parece blanco
  if (!front) for (let i = 0; i < n; i++) { let k = 0; for (let j = OUT; j < OUT + 12; j++) { const o = (i * DEPTH + j) * 3, a = S[o] / white[0], b = S[o + 2] / white[2]; if (a > .25 && a - b > .18) k++; } if (k > 2) for (let z = -14; z <= 14; z++) hid[(i + z + n) % n] = 1; }
  for (let i = 0; i < n; i++) {
    const { r, blue, pale: p } = refAt(B, i), lo = Math.min(...r), c = i / CELL | 0, g = PATH[i][4]; if (hid[i] === 1 || (g & 1 ? !(found[g >> 1] && found[(g + 1 >> 1) % 4]) : !found[g >> 1]) && (front || opt.part)) continue; if (!blue) { if (p) pale[c]++; continue; }
    const u = refAt(O, i), out = (Math.min(...u) - lo) / (1 - lo);
    for (let j = 0; j < DEPTH; j++) { const o = (i * DEPTH + j) * 3, a = S[o] / white[0], g = S[o + 1] / white[1], b = S[o + 2] / white[2]; V[j] = S[o] < 0 ? -1 : (Math.min(a, g, b) - lo) / (1 - lo); }
    if (V[OUT] < 0) continue; seen[c]++; if (out > .4) light++;
    const body = front ? med([12, 14, 16, 18, 20].map(j => V[OUT + j])) : -1;   // por delante, la luz sobre un borde plateado aclara todo su ancho; el cartón a la vista, solo el filo
    const bg = Math.max(V[OUT - 5], V[OUT - 7], V[OUT - 9], out), from = bg > .5 ? 2 : 0, T = from ? .3 : Math.max(front ? .42 : .3, bg + .1); let w = 0, gap = 0;   // con fondo blanco, el filo no se distingue del fondo
    for (let j = from; j < 18 && gap < 2; j++) { if (V[OUT + j] > T && !(front && V[OUT + j] - body < RIM)) { w++; gap = 0; } else gap++; }
    if (w > 1 && !front && sleeve(j => V[OUT + j], w)) { veil[c]++; continue; }
    if (w > 1) sum[c] += Math.min(w + from, 14);
  }
  return { quad: q, px: Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]), light: light / n, folds: creases(U, hid), spots: spots(U, B, hid), veil: Array.from(veil, (v, c) => v > seen[c] * .3), cells: Array.from(sum, (v, c) => seen[c] < CELL * .5 ? (pale[c] > CELL * .3 ? -2 : -1) : veil[c] < seen[c] ? v / (seen[c] - veil[c]) : 0) };
}
/** Acumula varias miradas: solo cuenta lo que se repite. Los brillos se mueven; el desgaste no. */
/** Lo que tapa una pegatina no se juzga: `z` = [x0, y0, x1, y1] en partes de la carta. Cambia y devuelve la misma mirada. */
export function uncover(r, z) {
  if (!r || !z) return r; const hid = i => { const p = PATH[Math.min(PATH.length - 1, Math.max(0, i | 0))], x = p[0] / CARD, y = p[1] / H; return x > z[0] && x < z[2] && y > z[1] && y < z[3]; };
  r.cells.forEach((v, c) => { if (hid((c + .5) * CELL)) r.cells[c] = -1; }); if (r.folds) r.folds = r.folds.filter(([i, e]) => !hid(i) && !hid(e)); if (r.spots) { r.spots.out = r.spots.out.filter(([i]) => !hid(i)); for (let i = 0; i < PATH.length; i++) if (hid(i)) r.spots.ok[i] = 0; } return r;
}
export class Wear {
  constructor(front) { this.front = front; this.n = 0; this.light = 0; this.hits = new Float32Array(CELLS); this.seen = new Float32Array(CELLS); this.looks = new Uint16Array(CELLS); this.size = new Float32Array(CELLS); this.pale = new Float32Array(CELLS); this.veil = new Float32Array(CELLS); this.folds = []; this.dots = []; this.eyes = new Uint16Array(CELLS); this.near = new Uint16Array(CELLS); }
  /** De cerca se ve mejor: esas miradas pesan más y mandan sobre lo que de lejos no se distinguía. */
  add(r) {
    this.n++; this.light += r.light; const w = Math.max(1, Math.min(4, (r.px / 900) ** 2 || 1)); for (const [i, e] of r.folds || []) { const f = this.folds.find(f => Math.abs(f.i / f.n - i) < 14 && f.last !== this.n); if (f) { f.n++; f.i += i; f.e += e; f.last = this.n; } else this.folds.push({ n: 1, i, e, last: this.n }); }
    const fine = !this.front || r.px >= 560;                 // medio milímetro por delante no se distingue desde lejos
    if (r.spots) for (let c = 0; c < CELLS; c++) { const v = r.spots.ok[Math.min(PATH.length - 1, c * CELL + 8)]; this.eyes[c] += v; if (fine) this.near[c] += v; } for (const [i, l, f] of fine && r.spots?.out || []) { const s = this.dots.find(s => Math.abs(s.i / s.n - i) < 9 && s.last !== this.n); if (s) { s.n++; s.i += i; s.l += l; s.f += f; s.last = this.n; } else this.dots.push({ n: 1, i, l, f, last: this.n }); }
    r.cells.forEach((v, c) => { if (v < 0) { if (v === -2) this.pale[c]++; return; } this.looks[c]++; this.seen[c] += w; if (r.veil?.[c]) this.veil[c] += w; else if (v > MIN) { this.hits[c] += w; this.size[c] += v * w; } }); return this; }
  result() {
    const ok = c => this.looks[c] >= 3, sure = Array.from({ length: CELLS }, (_, c) => this.looks[c] >= (this.front ? 5 : Math.max(3, Math.min(8, this.n * .25))) && this.hits[c] / this.seen[c] >= .6), foil = c => this.veil[c] > this.seen[c] * .3, wide = c => this.pale[c] >= 3 && this.pale[c] > this.n * .4, full = sure.slice(), marks = [];
    // claro en todo el ancho: solo es rotura si está entre dos tramos ya confirmados; suelto puede ser un brillo
    for (let c = 0; c < CELLS; c++) if (sure[c]) { let k = 1, no = 0; while (k < 14 && !sure[(c + k) % CELLS] && (wide((c + k) % CELLS) || ++no < 2)) k++; if (k - no > 1 && sure[(c + k) % CELLS]) for (let z = 1; z < k; z++) full[(c + z) % CELLS] = true; }
    // por delante, un lado blanco de punta a punta es el diseño de la carta, no un daño
    if (this.front) for (const k of [0, 2, 4, 6]) { const l = []; for (let c = 0; c < CELLS; c++) if (cellAt(c).part === k) l.push(c); if (l.filter(c => full[c] || ok(c) && this.hits[c] / this.seen[c] >= .5).length > l.length * .45) for (const c of l) full[c] = sure[c] = false; }
    const on = c => full[c], size = c => sure[c] ? this.size[c] / this.hits[c] : 14; let area = 0, view = 0;
    for (let c = 0; c < CELLS; c++) { if (ok(c) || on(c)) view++; if (on(c)) area += size(c); }
    for (let c = 0; c < CELLS; c++) if (on(c)) { const { part } = cellAt(c); let m = marks.find(x => x.part === part); if (!m) marks.push(m = { part, cells: [], size: 0 }); m.cells.push(c); m.size += size(c); }
    // un filo fino y suelto en un lado recto es el canto brillando con luz lateral, no desgaste: el de verdad es más grueso, está en varias zonas o en una esquina
    if (!this.front && marks.length && area < 6 && marks.every(m => m.part % 2 === 0 || m.size < 2)) { marks.length = 0; area = 0; }
    if (this.front && marks.length && area < 12) { marks.length = 0; area = 0; }   // por delante un brillo suelto engaña: hace falta algo más que una celda
    // puntos pequeños: valen si salen siempre en el mismo sitio. Por delante el dibujo y el foil engañan más: hace falta verlo más veces y que haya más de uno
    const need = this.front ? [6, .4, .2] : [3, .3, .16], cellOf = d => Math.min(CELLS - 1, d.i / d.n / CELL | 0), dots = this.dots.filter(d => { const e = this.near[cellOf(d)]; return e >= need[0] && d.n >= Math.max(3, e * need[1]) && d.f / d.n >= need[2] && !full[cellOf(d)] && !foil(cellOf(d)); }), long = dots.reduce((a, d) => a + d.l / d.n, 0); if (this.front && long < 24) dots.length = 0;
    for (const d of dots) { const c = cellOf(d), { part } = cellAt(c); let m = marks.find(x => x.part === part); if (!m) marks.push(m = { part, cells: [], size: 0, dot: true }); if (!m.cells.includes(c)) m.cells.push(c); m.size += Math.min(1.5, d.l / d.n / 16); }
    const many = this.front && dots.length > 3 && long > 70; view = 0; for (let c = 0; c < CELLS; c++) if (ok(c) || on(c) || this.eyes[c] > 2) view++;
    const pct = area / CELLS / 14 * 100, folds = this.folds.filter(f => f.n >= Math.max(this.front ? 5 : 3, (this.front ? this.n * .3 : 0), (this.looks[f.i / f.n / CELL | 0] || this.n) * .5)).map(f => { const at = [f.i / f.n, f.e / f.n]; return { part: PATH[Math.round(at[0])][4], at, cell: at[0] / CELL | 0 }; });
    let veil = 0; for (let c = 0; c < CELLS; c++) if (ok(c) && foil(c) && !on(c)) veil++; return { n: this.n, veil: veil > 5, ready: this.n >= (this.front ? 6 : 3) && view > CELLS * .4, view: view / CELLS, light: this.light / this.n > .5, marks: marks.sort((a, b) => b.size - a.size), pct, folds, level: Math.max(!marks.length ? 0 : pct < LIGHT ? (many ? 2 : 1) : pct < HEAVY ? 2 : 3, !folds.length ? 0 : this.front && marks.length < 2 ? 1 : 1 + Math.min(folds.length, 2)) };
  }
}
const MIN = .6, LIGHT = .8, HEAVY = 3;
