// Worker: recibe fotogramas pequeños y devuelve las cartas que ve, ya identificadas y seguidas.
import { SW, SH, backId, loadBank, integral, findArt, fit, one, twins, across, idOf, artSim, sure } from './art.js';
import { findQuads, warp, homography, at, center, dist } from './see.js';
import { readable } from './fotos.js';
import { align, grays, template, templateFrom, TW, TH } from './align.js';

const OK = .62, GAP = .09, ART = .8, KEEP = .5;                // parecido mínimo, ventaja sobre la siguiente ilustración, interior del dibujo, y para seguirla (ver también sure)
let tracks = [], next = 1, turn = 0, tried = [], lost = [], hopes = [];
const big = q => (dist(q[0], q[1]) + dist(q[2], q[3])) / 2;
const flip = q => [q[2], q[3], q[0], q[1]];
/** Marco real de la carta a partir del encuadre afinado. */
const refine = (q, f) => { const M = homography(q), a = .5 + f.dx - f.z / 2, b = .5 + f.dx + f.z / 2, c = .5 + f.dy - f.z / 2, d = .5 + f.dy + f.z / 2; return [at(M, a, c), at(M, b, c), at(M, b, d), at(M, a, d)]; };
const look = (F, q) => integral(warp(F.d, F.w, F.h, q, SW, SH));
const inside = (F, q) => q.every(p => p[0] > -F.w * .08 && p[0] < F.w * 1.08 && p[1] > -F.h * .08 && p[1] < F.h * 1.08);

/** wide: true = busca en todo el cuadro; 'in' = la carta está algo más adentro (borde de funda, hueco de rejilla). */
function identify(F, q, wide, hole, tries = failed(q)?.n || 0) {
  let best = null; const all = [];
  for (const [k, o] of (wide === true ? [q] : [q, flip(q)]).entries()) {
    const I = look(F, o), l = findArt(I, { wide }); if (!l.length) return null;
    const tw = new Set(twins(l[0].i).map(t => t.i)), rival = l.find(x => !tw.has(x.i)), r = { ...l[0], gap: l[0].sim - (rival?.sim ?? 0), quad: refine(o, l[0]), list: l, I, from: o };
    all.push(r); if (!best || r.sim > best.sim) best = r; if (k === 0 && r.sim > OK + .1) break;
  }
  const art = artSim(best.I, best); best.good = hole ? best.sim > .7 && sure(best.sim, best.gap, art) || best.sim > .57 && best.gap > .1 && art > .88 : sure(best.sim, best.gap, art);   // entre cartas ya vistas basta con que el dibujo coincida, aunque un brillo tape el resto
  // dos dibujos casi iguales: se aceptan ambos como candidatos y lo decide el texto
  best.also = best.good && best.gap <= GAP ? best.list.filter(x => best.sim - x.sim <= GAP && artSim(best.I, x) > ART) : []; if (best.good && best.gap <= GAP && (best.also.length < 2 || best.sim < .75)) best.good = false;
  // primero las 4 más parecidas; si insiste, más. A las formas pequeñas, solo cuando se resisten y con pocas candidatas
  const s = big(q), deep = s > F.w * .36 ? Math.min(12, 4 + tries * 4) : s > F.w * .2 && tries > 1 ? 2 : 0;
  if (!best.good && deep) for (const r of all) { if (r.sim > .38 && verify(F, r, deep, wide === true ? 40 : r.from === q ? 120 : 60)) { r.good = true; return r; } if (r.wait) { best.wait = r.wait; if (s > F.w * .36) hopes.unshift({ r, deep, until: turn + 8 }); } } hopes.length = Math.min(hopes.length, 6); return best;
}
const same = (a, b) => { const s = big(a); return dist(center(a), center(b)) < s * .4 && big(b) / s > .6 && big(b) / s < 1.6; };

/* Fotos de catálogo: confirman las cartas dudosas (reflejos, funda, sombra) y permiten seguirlas de cerca. Se piden solo cuando hacen falta. */
let hint = -1, hintUrl = '', imgs = {}, spare = null, asked = [], fresh = 0; const refs = new Map();
async function load(id, urls) {
  for (const u of urls) try { const f = await fetch(u); if (!f.ok) continue; const b = await createImageBitmap(await f.blob()), c = new OffscreenCanvas(TW, TH), x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(b, 0, 0, TW, TH); return refs.set(id, template(x.getImageData(0, 0, TW, TH).data)); } catch { /* sin red o sin foto */ }
  refs.set(id, null); setTimeout(() => refs.delete(id), 30000);
}
/** Referencia de una carta: null si no hay, undefined si está de camino. */
function ref(i, cap = 240) {
  const [l, s, n] = idOf(i), id = l + '/' + s + '/' + n; if (refs.has(id)) return refs.get(id); if (typeof OffscreenCanvas === 'undefined') return null;
  const urls = l === 'dorso' ? [imgs['dorso' + s]].filter(Boolean) : [imgs[l + '/' + s], l === 'en' && imgs['es/' + s]].filter(Boolean).map(b => `${b}/${n}/low.webp`).concat(readable(spare, l, s, n)?.[0] || []), now = performance.now(); if (!urls.length) return null;
  asked = asked.filter(t => now - t < 60000); if (l !== 'dorso') { if (asked.length >= cap) return null; if (fresh >= 8) return undefined; fresh++; asked.push(now); } refs.set(id, undefined); load(id, urls); return undefined;   // tope por minuto (cap): que apuntar a cualquier cosa no gaste datos
}
const gray = F => F.L ??= grays(F);
/* Las ya reconocidas hace poco (la página de 9 antes de acercarse a una) son las sospechosas naturales: su foto se pide por adelantado y se prueban siempre. */
const known = new Map();
function remember(t) { if (idOf(t.art)[0] === 'dorso') return; known.delete(t.art); known.set(t.art, performance.now()); if (known.size > 40) known.delete(known.keys().next().value); if (refs.size < 400) ref(t.art); }
/** De las recordadas, las que encajan con esta forma aunque no estén entre las más parecidas de todo el índice. */
function recent(r) {
  const now = performance.now(), had = new Set(r.list.map(x => x.i)), pos = [r.z, r.dx, r.dy], out = r.list.filter(x => known.has(x.i)), more = [];
  for (const [i, t] of known) if (now - t > 240000) known.delete(i); else if (!had.has(i)) { const f = fit(r.I, i, pos); if (f.sim > .38) more.push(f); }
  return [...out, ...more].sort((a, b) => b.sim - a.sim).slice(0, 3);
}
/** Dudosa: se encaja cada candidata sobre la imagen. La buena destaca mucho; las demás se quedan en nada. */
function verify(F, r, deep, cap) {
  /* si una candidata destaca, su foto se pide siempre; si están todas empatadas, solo mientras sobre cupo */
  const tw0 = new Set(twins(r.list[0].i, .6).map(t => t.i)), apart = r.list[0].sim - (r.list.find(x => !tw0.has(x.i))?.sim ?? 0); cap = r.cap = r.cap || (apart > .06 ? 240 : cap);
  const t0 = performance.now(), near = recent(r), l = [...near, ...r.list.filter(x => !near.some(y => y.i === x.i) && x.sim > Math.max(.38, r.sim - .22)).slice(0, deep)], out = []; let wait = 0;
  for (const x of l) { const T = ref(x.i, cap); if (T === undefined) wait++; if (!T || performance.now() - t0 > 260) continue; const a = align(gray(F), refine(r.from, x), T); if (a && a.art > .42) out.push({ ...x, ...a }); }
  out.sort((a, b) => b.score - a.score); const a = out[0]; r.wait = wait; if (!a) return false; const tw = new Set(twins(a.i).map(t => t.i)), kin = out.filter(x => x !== a && !tw.has(x.i) && x.score > .6 && a.score - x.score < .15), gap = a.score - (out.find(x => !tw.has(x.i) && !kin.includes(x))?.score ?? .3);   // si otra también encaja, es el mismo dibujo en otra edición: lo decide el texto
  if (a.seen < .5 || !(a.score > .6 && gap > .12 || a.score > .5 && gap > .2)) return false; Object.assign(r, { i: a.i, gap, quad: a.quad, score: a.score, proved: true, also: kin.length ? [a, ...kin] : [] }); r.sim = Math.max(r.sim, .63); return true;
}
const vis = (F, q) => { let n = 0; const M = homography(q); for (let y = .05; y < 1; y += .1) for (let x = .05; x < 1; x += .1) { const p = at(M, x, y); if (p[0] >= 0 && p[1] >= 0 && p[0] < F.w && p[1] < F.h) n++; } return n / 100; };
/** Sospechas que esperaban su foto: en cuanto llega se comprueban donde se vieron, aunque ahora el borde no se distinga. */
function hoped(F) {
  hopes = hopes.filter(h => h.until > turn && !tracks.some(t => dist(center(t.quad), center(h.r.from)) < big(t.quad) * .5));
  for (const h of hopes) { const got = h.r.list.slice(0, h.deep).filter(x => ref(x.i, 0)).length; if (got <= (h.got || 0)) continue; h.got = got; if (verify(F, h.r, h.deep)) { hopes = hopes.filter(x => x !== h); tracks.push(setCard({ id: next++, n: 1 }, h.r)); return hoped(F); } }
}
/** Ajusta cada lado al filo que se ve a menos de un 5 %: la recta con más salto de color, y de varias parecidas, la de más afuera. */
function rim(F, q, S = .055) {
  const { d, w, h } = F, M = homography(q), n = 40, K = 26, px = (u, v, o) => { const [X, Y] = at(M, u, v), x = Math.round(X - .5), y = Math.round(Y - .5); if (x < 0 || y < 0 || x >= w || y >= h) return false; const p = (y * w + x) * 4; o[0] = d[p]; o[1] = d[p + 1]; o[2] = d[p + 2]; return true; }, a = [0, 0, 0], b = [0, 0, 0];
  const L = [[1, 0, 1], [0, 1, -1], [1, 1, -1], [0, 0, 1]].map(([flat, far, dir]) => {                // arriba, derecha, abajo, izquierda
    const G = []; for (let i = 0; i < n; i++) { const u = .08 + .84 * i / (n - 1), r = new Float32Array(2 * K + 1); for (let k = -K; k <= K; k++) { const e = far + dir * k / K * S * (flat ? 63 / 88 : 1), s = .012 * dir * (flat ? 63 / 88 : 1); if ((flat ? px(u, e - s, a) && px(u, e + s, b) : px(e - s, u, a) && px(e + s, u, b))) r[k + K] = Math.min(60, Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2])); } G.push(r); }
    const all = []; let top = 0; for (let m = -12; m <= 12; m++) for (let k = -K; k <= K; k++) { let s = 0; for (let i = 0; i < n; i++) { const z = Math.round(k + m * (i / (n - 1) - .5) * 2) + K; s += G[i][z] || 0; } s /= n; all.push([s, k, m]); if (s > top) top = s; }
    if (top < 18) return [far, far]; const m = all.filter(x => x[0] > top * .9).sort((x, y) => x[1] - y[1]), out = m[0][1], l = m.filter(x => x[1] < out + 5).sort((x, y) => y[0] - x[0])[0], e = z => far + dir * z / K * S * (flat ? 63 / 88 : 1), sl = l[2] / .84; return [e(l[1] - sl), e(l[1] + sl)];
  }), X = (H, V) => { const mh = L[H][1] - L[H][0], mv = L[V][1] - L[V][0], y = (L[H][0] + mh * L[V][0]) / (1 - mh * mv); return at(M, L[V][0] + mv * y, y); };
  return [X(0, 3), X(0, 1), X(2, 1), X(2, 3)];
}
/** Sin foto de catálogo (One Piece), el seguimiento se queda con el marco del primer encaje, que puede venir corrido: si se ve el filo de la carta y con él encaja igual de bien, vale el filo. */
function snug(F, t, near) {
  let q = t.quad, top = fit(look(F, q), t.art).sim - .07; for (let o of near) { if (dist(o[0], q[0]) > dist(o[2], q[0])) o = flip(o); const s = one(look(F, o), t.art); if (s > top) { top = s; t.quad = o; } }
  const a = polish(F, t.quad, t.art), r = rim(F, a.quad, .025); return t.quad = one(look(F, r), t.art) > a.sim - .03 ? r : a.quad;
}
/** El filo engaña cuando el borde es negro y el fondo también: antes se mueve el marco (sitio, ancho, alto, giro y esquinas) hasta donde el dibujo coincide mejor. Girar o torcer, solo si se gana bastante. */
const MOVES = [[1, 0, 1, 0, 1, 0, 1, 0], [0, 1, 0, 1, 0, 1, 0, 1], [-1, 0, 1, 0, 1, 0, -1, 0], [0, -1, 0, -1, 0, 1, 0, 1], [1, 0, 1, 0, -1, 0, -1, 0], [0, 1, 0, -1, 0, -1, 0, 1], [1, 0, -1, 0, 1, 0, -1, 0], [0, 1, 0, -1, 0, 1, 0, -1]];
function polish(F, q, art) {
  const w = big(q); let sim = one(look(F, q), art);
  for (const st of [.03, .015, .007]) for (let g = 0, go = 1; go && g < 4; g++) { go = 0; for (const [k, m] of MOVES.entries()) for (const d of [st * w, -st * w]) { const o = q.map((p, i) => [p[0] + m[i * 2] * d, p[1] + m[i * 2 + 1] * d]), s = one(look(F, o), art); if (s > sim + (k < 4 ? .001 : sim > .78 ? .004 : .012)) { sim = s; q = o; go = 1; break; } } }
  return { quad: q, sim };
}
/** Sigue una carta grande encajando su dibujo: vale aunque se salga del cuadro. */
function hold(F, t, near) {
  if (!t.T) { const T = ref(t.art); if (T) t.T = T; else if (T === null && t.n > 3 && !t.miss && t.sim > .62 && inside(F, t.quad)) t.T = templateFrom(F, t.quad = snug(F, t, near())); if (!t.T) return null; }
  const to = big(t.quad) > F.w * 1.3 ? 2 : 1; let a = align(gray(F), t.quad, t.T, { from: 1, to, turns: 5 });
  if (!a || a.score < .55) for (const q of [t.quad, ...(t.was ? [t.was] : []), ...near()]) { const b = align(gray(F), dist(q[0], t.quad[0]) > dist(q[2], t.quad[0]) ? flip(q) : q, t.T, { to }); if (b && (!a || b.score > a.score)) a = b; if (a?.score > .6) break; }
  return a && a.score > (t.score > .7 ? .5 : .42) && (a.seen < .9 || a.art > .3) && a.seen > .1 && big(a.quad) > F.w * .12 ? a : false;
}
/* Por dónde empezar a buscar una carta de la que solo se ve un trozo: [tamaño, punto de la carta que queda en el centro de la pantalla] */
const SPOTS = []; for (const k of [.9, 1.15, 1.45, 1.8, 2.3]) for (const u of [.12, .3, .5, .7, .88]) for (const v of [.08, .2, .32, .44, .56, .68, .8, .92]) SPOTS.push([k, u, v]); for (const u of [.3, .5, .7]) for (const v of [.3, .5, .7]) SPOTS.push([.65, u, v]);
/** Busca una carta conocida: tanteo rápido en muchos sitios y ajuste fino en los cuatro mejores que no sean el mismo. */
function seek(F, T, last, min = .62) {
  const L = gray(F), top = []; if (last) { const a = align(L, last, T); if (a && a.score > min && a.seen > .12) return a; }
  const l = SPOTS.map(([k, u, v]) => { const w = F.w * k, h = w * 88 / 63, x = F.w / 2 - u * w, y = F.h / 2 - v * h; return align(L, [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], T, { to: 0, turns: 5 }); });
  for (const c of l.filter(Boolean).sort((a, b) => b.score - a.score)) { if (top.length > 3) break; if (!top.some(q => dist(q[0], c.quad[0]) < 15)) top.push(c.quad); }
  let best = null; for (const q of top) { const a = align(L, q, T, { from: 1 }); if (a && a.score > min && a.seen > .12 && (a.seen < .9 || a.art > .42) && big(a.quad) > F.w * .3 && a.score > (best?.score || 0)) { best = a; if (a.score > .72) break; } } return best;
}
/** Una carta que se acaba de perder (acercar, alejar, un tirón) conserva todo lo que se sabía de ella. Sin nada a la vista, se prueba también si es un dorso de cerca. */
function recall(F) {
  const now = clock; lost = lost.filter(x => x.until > now); if (tracks.some(t => big(t.quad) > F.w * .45)) return;
  if (lost.length) { const x = lost[turn % lost.length], a = seek(F, x.t.T, x.t.quad); if (a && (a.seen > .33 || big(a.quad) > F.w * 1.1)) { if (apart(x.t.id, a.quad)) x.t = { ...x.t, id: next++, n: 1 }; Object.assign(x.t, { quad: a.quad, score: a.score, miss: 0 }); tracks.push(x.t); lost = lost.filter(y => y !== x); } return; }
  if (tracks.length) return;
  // la carta de la ficha se sigue buscando aunque solo se enseñe una esquina, y también los dorsos
  const i = turn % 2 && hint >= 0 ? hint : (ope ??= find(['dorso', 'op', ''])) >= 0 && turn % 3 === 0 ? ope : backId(turn % 4 > 1), T = i === hint && hintUrl ? refs.get('ficha') : ref(i), a = T && seek(F, T, null, i === hint ? .54 : .6); if (a) tracks.push({ id: next++, n: 1, art: i, sim: .7, score: a.score, gap: 1, quad: a.quad, proved: true, T, miss: 0, ids: [[...idOf(i), .7, 1]] });
}

/** Lo que no se reconoce se reintenta cada vez más espaciado: así el tiempo va para las cartas que faltan. */
let wideOf = 1e9;                                             // desde este ancho una forma es «la carta que se está enseñando»: se insiste siempre, porque la siguiente suele ponerse en el mismo sitio
const failed = q => { const c = center(q), s = big(q); return tried.find(x => dist(x.c, c) < s * .15 && Math.abs(x.s / s - 1) < .12); };
const waiting = q => failed(q)?.until > turn;
const fail = (q, soon) => { const top = wideOf < big(q) ? 2 : 16; const x = failed(q); if (x) { x.n++; x.c = center(q); x.s = big(q); x.until = turn + (soon ? 1 : Math.min(top, 2 ** x.n)); } else tried.push({ c: center(q), s: big(q), n: soon ? 0 : 1, until: turn + (soon ? 1 : 2) }); };

/** En una carpeta las cartas van en rejilla: desde las ya reconocidas se predice dónde están las vecinas sin bordes claros. */
function gaps(F) {
  const L = tracks.filter(t => t.n > 1 && !t.miss), out = []; if (L.length < 2) return out;
  for (const t of L) {
    const c = center(t.quad), q = t.quad, mid = (a, b, c, d) => [(b[0] - a[0] + c[0] - d[0]) / 2, (b[1] - a[1] + c[1] - d[1]) / 2], u = mid(q[0], q[1], q[2], q[3]), v = mid(q[0], q[3], q[2], q[1]), det = u[0] * v[1] - u[1] * v[0] || 1e-9; let U = null, V = null;
    for (const o of L) { if (o === t) continue; const e = center(o.quad), x = e[0] - c[0], y = e[1] - c[1], a = (x * v[1] - y * v[0]) / det, b = (u[0] * y - u[1] * x) / det; if (Math.abs(b) < .25 && Math.abs(a) > .95 && Math.abs(a) < 1.35) U = a > 0 ? [x, y] : [-x, -y]; if (Math.abs(a) < .25 && Math.abs(b) > .95 && Math.abs(b) < 1.3) V = b > 0 ? [x, y] : [-x, -y]; }
    if (!U && !V) continue; U ??= [u[0] * 1.09, u[1] * 1.09]; V ??= [v[0] * 1.07, v[1] * 1.07];
    for (const [x, y] of [U, [-U[0], -U[1]], V, [-V[0], -V[1]]]) { const g = q.map(p => [p[0] + x, p[1] + y]), e = center(g); if (inside(F, g) && !tracks.some(o => dist(center(o.quad), e) < big(o.quad) * .5) && !out.some(o => dist(center(o), e) < big(o) * .3)) out.push(g); }
  }
  return out;
}

/** Lo que ha corrido la imagen desde el fotograma anterior, en píxeles, y si está claro. Sirve para no confundir una carta con su copia de al lado al pasar de una a otra. */
let before = null, clock = 0, pace = null, step = null;   // pace: a qué velocidad iba la cámara, [x, y, cuándo]
function drift(F) {
  const l = gray(F).find(x => x.w <= 54), o = before; before = l; step = null; if (!l || o?.g.length !== l.g.length) return [0, 0, false];
  const { w, h } = l, N = Math.round(w * .36), cost = (u, v, k) => { let e = 0, n = 0; for (let y = Math.max(0, v), Y = Math.min(h, h + v); y < Y; y += k) for (let x = Math.max(0, u) + (y & 1), X = Math.min(w, w + u); x < X; x += k) { const d = l.g[y * w + x] - o.g[(y - v) * w + x - u]; e += d < 0 ? -d : d; n++; } return e / n; };
  const still = cost(0, 0, 1); if (still < 2.5) return [0, 0, true];
  /* ¿Y si se hubiera movido así? Lo mejor que encaja alrededor de un movimiento dado, aunque sea más largo de lo que se busca aquí abajo. */
  step = (m, r) => { const k = w / F.w, U = Math.round(m[0] * k), V = Math.round(m[1] * k), R = Math.ceil(r * k); let b = null; if (Math.abs(U) + R > w * .75 || Math.abs(V) + R > h * .75) return null; for (let v = V - R; v <= V + R; v++) for (let u = U - R; u <= U + R; u++) { const e = cost(u, v, 1); if (!b || e < b[0]) b = [e, u, v]; } return b && [b[1] / k, b[2] / k, b[0]]; };
  let b = [cost(0, 0, 2), 0, 0], sum = 0, n = 0;
  for (let v = -N; v <= N; v += 2) for (let u = -N; u <= N; u += 2) { const e = cost(u, v, 2); sum += e; n++; if (e < b[0]) b = [e, u, v]; } const [, U, V] = b; let f = [cost(U, V, 1), U, V]; for (let v = V - 2; v <= V + 2; v++) for (let u = U - 2; u <= U + 2; u++) { const e = cost(u, v, 1); if (e < f[0]) f = [e, u, v]; }
  return f[0] < still * .72 && f[0] < sum / n * .5 ? [f[1] * F.w / w, f[2] * F.w / w, true, f[0]] : [0, 0, still < sum / n * .3];
}
/** Dónde está cada carta de las ya vistas, aunque haya salido del cuadro: se mueven con la imagen. Así se sabe si la que aparece es otra copia o la misma que vuelve.
 *  Si la imagen da un tirón que no se entiende, o una falta de donde debería verse, se olvida: ante la duda, es la misma. */
let spots = []; const akin = (t, art) => { if (t.art === art) return true; const [l, s, n] = idOf(art); return t.ids.some(x => x[0] === l && x[1] === s && x[2] === n); };
/** La carta que se perdió está en otro sitio: la que se acaba de ver aquí es otra igual. */
const apart = (id, q) => { const s = spots.find(s => s.id === id); return !!s && dist(center(s.quad), center(q)) > big(q) * .8; };
/** Con cartas iguales en fila, avanzar casi una entera y retroceder un poco se ven igual. De los dos, el que sigue el movimiento que llevaba la cámara. */
function steady(F, d) {
  const dt = pace ? clock - pace[2] : 0, D = Math.hypot(d[0], d[1]); if (d[2] && dt > 0 && dt < 900 && d[0] * pace[0] + d[1] * pace[1] < -.8 * D * Math.hypot(pace[0], pace[1])) {
    const p = [pace[0] * dt, pace[1] * dt], off = c => Math.hypot(c[0] - p[0], c[1] - p[1]), L = [...tracks.filter(t => !t.miss), ...spots]; let b = d, e = off(d);
    for (const s of L) for (const o of L) { const w = big(s.quad); if (s === o || s.art !== o.art || D < w * .12 || Math.hypot(...p) < w * .15) continue; const a = center(s.quad), c = center(o.quad), g = dist(a, c); if (g < w * .9 || g > w * 1.8) continue; const v = [d[0] + c[0] - a[0], d[1] + c[1] - a[1], true], k = off(v); if (k < e * .9) { b = v; e = k; } }
    // la copia de al lado aún no se había visto: se prueba donde estaría en una fila, y vale si la imagen encaja igual de bien
    if (b === d && step) for (const s of tracks.filter(t => !t.miss && big(t.quad) > F.w * .3)) { const q = s.quad, w = big(q); if (D < w * .12 || Math.hypot(...p) < w * .15) continue; for (const [x, y] of [[(q[1][0] - q[0][0]) * 1.1, (q[1][1] - q[0][1]) * 1.1], [(q[3][0] - q[0][0]) * 1.07, (q[3][1] - q[0][1]) * 1.07]]) for (const z of [1, -1]) { const v = [d[0] + x * z, d[1] + y * z]; if (off(v) > e * .9) continue; const m = step(v, w * .09); if (m && m[2] < d[3] * 1.25 && off(m) < e * .9) { b = [m[0], m[1], true]; e = off(m); } } }
    d = b;
  }
  const w = Math.max(0, ...tracks.map(t => big(t.quad))); if (d[2] && D > w * .12 && (!pace || Math.hypot(pace[0], pace[1]) * dt < w * .15) && (w * 1.1 - D) / (dt || 1) < F.w * .0022) for (const s of spots) if (vis(F, s.quad) < .1) s.doubt = turn;   // arrancó parada y entre los dos fotogramas le dio tiempo a ir al otro lado: lo que asome puede ser una de las de antes
  pace = d[2] ? [dt > 0 ? d[0] / dt : 0, dt > 0 ? d[1] / dt : 0, clock] : null; return d;
}
function place(F) {
  const now = clock, on = t => !t.miss && t.n > 1, live = tracks.filter(on), D = live.map(t => { const s = spots.find(s => s.id === t.id); if (!s) return null; const a = center(s.quad), b = center(t.quad); return inside(F, t.quad) || vis(F, t.quad) > .5 ? [b[0] - a[0], b[1] - a[1]] : null; }).filter(Boolean), mid = k => { const l = D.map(d => d[k]).sort((a, b) => a - b); return l[l.length >> 1]; }, [sx, sy] = D.length ? [mid(0), mid(1)] : F.mv, ok = D.length || F.mv[2] && !(Math.hypot(sx, sy) > F.w * .08 && tracks.some(t => t.miss && vis(F, t.quad) > .5));   // si la carta no está donde la lleva el movimiento, el movimiento estaba mal medido
  spots = spots.filter(s => { if (live.some(t => t.id === s.id)) return true; if (!ok) return false; s.quad = s.quad.map(p => [p[0] + sx, p[1] + sy]); s.blind = D.length ? 0 : s.blind + now - s.t; s.t = now; if (vis(F, s.quad) > .5) { if (++s.gone > 3) return false; } else s.gone = 0; return s.blind < 1500; });
  for (const t of live) {
    let s = spots.find(s => s.id === t.id); if (!s) { const c = center(t.quad), w = big(t.quad), l = spots.filter(s => akin(t, s.art) && !live.some(o => o.id === s.id)).map(s => [turn - s.doubt < 4 ? 0 : dist(center(s.quad), c) / w, s]).sort((a, b) => a[0] - b[0])[0]; if (l && l[0] < .8) { spots = spots.filter(x => x !== l[1]); } spots.push(s = { id: t.id }); }   // entre medias y una carta no está claro: se da por la misma
    Object.assign(s, { art: t.art, quad: t.quad, t: now, blind: 0, gone: 0 }); t.copies = spots.filter(x => akin(t, x.art)).length;
  }
}
/** ¿Hay otra copia igual pegada a una que ya se sigue? Se busca en los cuatro bolsillos de al lado, aunque solo asome un tercio. */
function copies(F, moving) {
  if (!moving && turn % 3) return;
  for (const t of [...tracks]) {
    if (t.miss || t.n < 3 || big(t.quad) < F.w * .3 || idOf(t.art)[0] === 'dorso') continue; const T = t.T || ref(t.art) || (inside(F, t.quad) && t.sim > .62 ? t.T = templateFrom(F, t.quad) : null); if (!T) continue;
    const q = t.quad, h = [(q[1][0] - q[0][0] + q[2][0] - q[3][0]) / 2 * 1.1, (q[1][1] - q[0][1] + q[2][1] - q[3][1]) / 2 * 1.1], v = [(q[3][0] - q[0][0] + q[2][0] - q[1][0]) / 2 * 1.07, (q[3][1] - q[0][1] + q[2][1] - q[1][1]) / 2 * 1.07];
    for (const [x, y] of [h, [-h[0], -h[1]], v, [-v[0], -v[1]]]) {
      const g = q.map(p => [p[0] + x, p[1] + y]), c = center(g); if (vis(F, g) < .3 || tracks.some(o => dist(center(o.quad), c) < big(o.quad) * .5)) continue;
      const a = align(gray(F), g, T, { from: 1, turns: 7 }); if (!a || a.score < .62 || a.art < .5 || a.seen < .28 || Math.abs(big(a.quad) / big(q) - 1) > .15 || dist(center(a.quad), center(q)) < big(q) * .85 || dist(center(a.quad), c) > big(q) * .3) continue;
      tracks.push({ id: next++, n: 1, twin: true, art: t.art, sim: t.sim, score: a.score, gap: t.gap, quad: a.quad, proved: true, T, miss: 0, ids: t.ids });
    }
  }
}

let ope = null;                                             // dorso de One Piece, si su índice está cargado (Vitrina)
const pairs = new Map();
/** Con la carta entera no se ha encontrado su pareja en el otro mundo (japonesa ↔ occidental): se busca solo por el dibujo. Si ni así se parece bastante, vale la que señalen a la vez las dos formas de comparar (acierta 410 de 412 por su número de Pokédex). */
const other = i => { if (!pairs.has(i)) { if (pairs.size > 300) pairs.clear(); const ja = idOf(i)[0] === 'ja', l = across(i, .5), a = l.filter(x => x.same > .8).slice(0, 4), b = l[0] && twins(i, .5).filter(x => idOf(x.i)[0] !== 'dorso' && (idOf(x.i)[0] === 'ja') !== ja).sort((x, y) => y.same - x.same)[0]; pairs.set(i, a.length || b?.i !== l[0]?.i || !b || b.same + l[0].same < 1.28 ? a : [l[0]]); } return pairs.get(i); };
function setCard(t, r) {
  const tw = twins(r.i), sims = new Map(r.list.map(x => [x.i, x.sim]));
  for (const x of r.also) if (!tw.some(y => y.i === x.i)) tw.push({ i: x.i, same: x.sim });
  const ja = idOf(r.i)[0] === 'ja', near = x => (idOf(x.i)[0] === 'ja') !== ja && (sims.has(x.i) ? sims.get(x.i) >= r.sim - .14 : x.same >= .85); if (idOf(r.i)[0] !== 'dorso' && !tw.some(near)) for (const x of other(r.i)) { sims.delete(x.i); const y = tw.find(y => y.i === x.i); if (y) y.same = .9; else tw.push({ i: x.i, same: .9 }); }
  t.art = r.i; t.sim = r.sim; t.gap = r.gap; t.quad = r.quad; t.ids = tw.map(x => [...idOf(x.i), sims.get(x.i) ?? 0, x.same]).sort((a, b) => b[3] - a[3] || b[4] - a[4]); t.miss = 0; if (r.proved) { t.proved = true; t.score = r.score; } if (lost.some(x => x.t.art !== r.i)) { if (idOf(r.i)[0] !== 'dorso') lost = []; } const old = lost.find(x => x.t.art === r.i); if (old && !apart(old.t.id, r.quad)) { t.id = old.t.id; t.n = Math.max(t.n, 2); lost = lost.filter(x => x !== old); } return t;
}
const find = ([l, s, n]) => { for (let i = 0, N = backId(true) + 1; i < N; i++) { const x = idOf(i); if (x[0] === l && x[1] === s && x[2] === n) return i; } return -1; };
let mid = 0, waited = 0;
function frame(F, max, move, pairs) {
  const t0 = performance.now(); turn++; fresh = 0; wideOf = F.w * .45; const [sx, sy] = move ? [move[0] * F.w, move[1] * F.h] : F.mv = steady(F, drift(F));   // lo que se ha movido la imagen desde el fotograma anterior
  for (const t of tracks) t.was = null;
  if (sx || sy) { for (const t of tracks) { t.was = move ? null : t.quad; t.quad = t.quad.map(p => [p[0] + sx, p[1] + sy]); } for (const x of tried) x.c = [x.c[0] + sx, x.c[1] + sy]; for (const h of hopes) h.r.from = h.r.from.map(p => [p[0] + sx, p[1] + sy]); } tried = tried.filter(x => x.until > turn - 25);
  // 1. las que ya conozco: basta con comprobar que siguen ahí
  let quads = null; const shapes = () => quads ??= findQuads(F.d, F.w, F.h).filter(q => inside(F, q)), t1 = performance.now(); let calm = false;
  for (const t of tracks) {
    const near = () => shapes().filter(q => same(t.quad, q)).sort((a, b) => dist(center(a), center(t.quad)) - dist(center(b), center(t.quad))).slice(0, 2);
    if (big(t.quad) > F.w * .38 || t.T && !inside(F, t.quad)) { const a = hold(F, t, near); if (a) { t.quad = a.quad; t.score = a.score; t.miss = 0; t.n++; calm ||= a.score > .6 && big(a.quad) > F.w * .5; continue; } if (a === false) { t.miss += t.n === 1 ? 9 : 1; continue; } }
    let best = null;
    // orientación coherente con la que ya tenía
    for (let q of [t.quad, ...near()]) { if (dist(q[0], t.quad[0]) > dist(q[2], t.quad[0])) q = flip(q); const I = look(F, q), f = fit(I, t.art); if (!best || f.sim > best.sim + .01) best = { ...f, I, quad: refine(q, f) }; }
    if (t.n === 1 && !t.hole && !t.proved && !sure(best.sim, t.gap, artSim(best.I, best))) { t.miss = 9; continue; }   // debe confirmarse en un segundo fotograma
    if (best.sim > KEEP && inside(F, best.quad)) { t.quad = best.quad; t.sim = best.sim; t.miss = 0; t.n++; } else t.miss += best.sim < .35 ? 2 : 1;
  }
  for (const t of tracks) if (t.miss > 2 && t.miss < 9 && t.T && t.n > 3) lost.push({ t, until: clock + 3000 }); if (lost.length > 3) lost = lost.slice(-3);
  for (const t of tracks) if (t.n > 3 && !t.miss) remember(t);
  tracks = tracks.filter(t => t.miss < 3); if (pairs) copies(F, sx || sy); recall(F); hoped(F);
  if (calm && turn % 4) { if (pairs) place(F); return report(F, [], t0, t1); }        // una carta grande y bien encajada: no hace falta buscar otras en cada fotograma
  // 2. formas nuevas con aspecto de carta
  const novel = shapes().filter(q => !tracks.some(t => { const c = center(q), s = big(t.quad); return dist(c, center(t.quad)) < s * .5; })); let used = 0; const unknown = [];
  const todo = novel.filter(q => !waiting(q)); unknown.push(...novel.filter(waiting));
  const byAge = todo.map(q => [q, failed(q)?.n || 0]).sort((a, b) => a[1] - b[1] || big(b[0]) - big(a[0]));   // primero lo que aún no se ha mirado
  for (const [q] of byAge) {
    if (used >= max) break; if (tracks.some(t => dist(center(q), center(t.quad)) < big(t.quad) * .5)) continue; used++;
    const r = identify(F, q, (failed(q)?.n || 0) % 2 === 1 && 'in'); if (r?.good) { const t = { id: next++, n: 1 }; setCard(t, r); tracks.push(t); } else { fail(q, r?.wait); unknown.push(q); }
  }
  const holes = used < max || turn % 2 ? gaps(F).filter(q => !waiting(q)) : []; if (holes.length) { const q = holes[0], r = identify(F, q, (failed(q)?.n || 0) % 2 ? true : 'in', true); if (r?.good) { const t = { id: next++, n: 1, hole: true }; setCard(t, r); tracks.push(t); } else fail(q, r?.wait); }
  // 3. nada con bordes claros (en la mano, tapada…): se busca en el centro
  if (!tracks.length && (turn % 2 === 0 || !used)) {
    const zs = [.95, .78, .6, .42], z = zs[mid % zs.length], w = Math.min(F.w * z, F.h * z / 1.397), h = w * 88 / 63, x = (F.w - w) / 2, y = (F.h * .46 - h / 2);
    const r = identify(F, [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], true, false, mid >> 2); if (r?.good) tracks.push(setCard({ id: next++, n: 1 }, r)); if (!r?.wait || waited++ > 1) { mid++; waited = 0; }
  }
  // dos seguimientos no pueden ocupar el mismo sitio
  tracks = tracks.filter((t, i) => !tracks.some((o, j) => j < i && dist(center(o.quad), center(t.quad)) < big(t.quad) * .4));
  if (pairs) place(F); return report(F, unknown, t0, t1);
}
/** Nitidez de la carta: cuánto cambia de un píxel al siguiente frente a lo que cambia en cuatro. Hacia .25 está desenfocada; desde .4, nítida. */
function crisp(F, q) {
  const { g, w, h } = gray(F)[0], X = q.map(p => p[0]), Y = q.map(p => p[1]), x0 = Math.max(0, Math.min(...X) + 10 | 0), x1 = Math.min(w - 5, Math.max(...X) - 10 | 0), y0 = Math.max(0, Math.min(...Y) + 10 | 0), y1 = Math.min(h, Math.max(...Y) - 10 | 0); if (x1 - x0 < 60 || y1 - y0 < 60) return 0;
  const A = new Uint32Array(256), B = new Uint32Array(256); let n = 0; for (let y = y0; y < y1; y += 2) for (let x = x0, o = y * w + x0; x < x1; x++, o++) { A[Math.abs(g[o + 1] - g[o])]++; B[Math.abs(g[o + 4] - g[o])]++; n++; }
  const top = H => { let k = 255, s = 0; while (k && (s += H[k]) < n * .03) k--; return k; }, b = top(B); return b < 12 ? 0 : top(A) / b;
}
function report(F, unknown, t0, t1) {
  return { cards: tracks.map(t => ({ id: t.id, n: t.n, sim: t.sim, miss: t.miss, crisp: big(t.quad) > F.w * .4 ? crisp(F, t.quad) : 0, twin: !!t.twin, copies: t.copies || 1, part: inside(F, t.quad) ? 1 : vis(F, t.quad), quad: t.quad.map(p => [p[0] / F.w, p[1] / F.h]), ids: t.ids })), mv: F.mv, unknown: unknown.map(q => q.map(p => [p[0] / F.w, p[1] / F.h])), ms: [t1 - t0, performance.now() - t1] };
}
onmessage = async ({ data: m }) => {
  if (m.bank) { try { postMessage({ ready: await loadBank(m.bank, p => postMessage({ progress: p }), m.more) }); } catch { postMessage({ failed: true }); } return; }
  if (m.imgs) { imgs = m.imgs; return; } if (m.spare) { spare = m.spare; return; }   // spare: dónde hay copia si TCGdex no responde
  if ('hint' in m) { hint = m.hint ? find(m.hint) : -1; if (hintUrl !== (m.url || '')) { hintUrl = m.url || ''; refs.delete('ficha'); if (hintUrl) load('ficha', [hintUrl]); } return; }
  if (m.reset) { tracks = []; tried = []; lost = []; hopes = []; spots = []; before = pace = null; return; }
  clock = m.t ?? performance.now(); try { postMessage({ seq: m.seq, ...frame({ d: new Uint8ClampedArray(m.buf), w: m.w, h: m.h }, m.max || 3, m.move || (m.pairs ? null : [0, 0]), m.pairs) }); } catch (e) { postMessage({ seq: m.seq, cards: [], unknown: [], error: String(e) }); }
};
