// Worker: recibe fotogramas pequeños y devuelve las cartas que ve, ya identificadas y seguidas.
import { SW, SH, loadBank, integral, findArt, fit, twins, idOf, artSim, sure } from './art.js';
import { findQuads, warp, homography, at, center, dist } from './see.js';

const OK = .62, GAP = .09, ART = .8, KEEP = .5;                // parecido mínimo, ventaja sobre la siguiente ilustración, interior del dibujo, y para seguirla (ver también sure)
let tracks = [], next = 1, turn = 0, tried = [];
const big = q => (dist(q[0], q[1]) + dist(q[2], q[3])) / 2;
const flip = q => [q[2], q[3], q[0], q[1]];
/** Marco real de la carta a partir del encuadre afinado. */
const refine = (q, f) => { const M = homography(q), a = .5 + f.dx - f.z / 2, b = .5 + f.dx + f.z / 2, c = .5 + f.dy - f.z / 2, d = .5 + f.dy + f.z / 2; return [at(M, a, c), at(M, b, c), at(M, b, d), at(M, a, d)]; };
const look = (F, q) => integral(warp(F.d, F.w, F.h, q, SW, SH));
const inside = (F, q) => q.every(p => p[0] > -F.w * .08 && p[0] < F.w * 1.08 && p[1] > -F.h * .08 && p[1] < F.h * 1.08);

/** wide: true = busca en todo el cuadro; 'in' = la carta está algo más adentro (borde de funda, hueco de rejilla). */
function identify(F, q, wide, hole) {
  let best = null;
  for (const [k, o] of (wide === true ? [q] : [q, flip(q)]).entries()) {
    const I = look(F, o), l = findArt(I, { wide }); if (!l.length) return null;
    const tw = new Set(twins(l[0].i).map(t => t.i)), rival = l.find(x => !tw.has(x.i)), r = { ...l[0], gap: l[0].sim - (rival?.sim ?? 0), quad: refine(o, l[0]), list: l, I };
    if (!best || r.sim > best.sim) best = r; if (k === 0 && r.sim > OK + .1) break;
  }
  const art = artSim(best.I, best); best.good = sure(best.sim, best.gap, art) || hole && best.sim > .57 && best.gap > .1 && art > .88;   // entre cartas ya vistas basta con que el dibujo coincida, aunque un brillo tape el resto
  // dos dibujos casi iguales: se aceptan ambos como candidatos y lo decide el texto
  best.also = best.good && best.gap <= GAP ? best.list.filter(x => best.sim - x.sim <= GAP && artSim(best.I, x) > ART) : []; if (best.good && best.gap <= GAP && (best.also.length < 2 || best.sim < .75)) best.good = false; return best;
}
const same = (a, b) => { const s = big(a); return dist(center(a), center(b)) < s * .4 && big(b) / s > .6 && big(b) / s < 1.6; };

/** Lo que no se reconoce se reintenta cada vez más espaciado: así el tiempo va para las cartas que faltan. */
const failed = q => { const c = center(q), s = big(q); return tried.find(x => dist(x.c, c) < s * .15 && Math.abs(x.s / s - 1) < .12); };
const waiting = q => failed(q)?.until > turn;
const fail = q => { const x = failed(q); if (x) { x.n++; x.c = center(q); x.s = big(q); x.until = turn + Math.min(24, 2 ** x.n); } else tried.push({ c: center(q), s: big(q), n: 1, until: turn + 2 }); };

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

function setCard(t, r) {
  const tw = twins(r.i), sims = new Map(r.list.map(x => [x.i, x.sim]));
  for (const x of r.also) if (!tw.some(y => y.i === x.i)) tw.push({ i: x.i, same: x.sim });
  t.art = r.i; t.sim = r.sim; t.gap = r.gap; t.quad = r.quad; t.ids = tw.map(x => [...idOf(x.i), sims.get(x.i) ?? 0, x.same]).sort((a, b) => b[3] - a[3] || b[4] - a[4]); t.miss = 0;
}
function frame(F, max, move) {
  const t0 = performance.now(); turn++; const sx = move[0] * F.w, sy = move[1] * F.h;   // lo que se ha movido la imagen desde el fotograma anterior
  if (sx || sy) { for (const t of tracks) t.quad = t.quad.map(p => [p[0] + sx, p[1] + sy]); for (const x of tried) x.c = [x.c[0] + sx, x.c[1] + sy]; } tried = tried.filter(x => x.until > turn - 25);
  // 1. las que ya conozco: basta con comprobar que siguen ahí
  const quads = findQuads(F.d, F.w, F.h).filter(q => inside(F, q)), t1 = performance.now();
  for (const t of tracks) {
    const near = quads.filter(q => same(t.quad, q)).sort((a, b) => dist(center(a), center(t.quad)) - dist(center(b), center(t.quad))), tries = [t.quad, ...near.slice(0, 2)]; let best = null;
    // orientación coherente con la que ya tenía
    for (let q of tries) { if (dist(q[0], t.quad[0]) > dist(q[2], t.quad[0])) q = flip(q); const I = look(F, q), f = fit(I, t.art); if (!best || f.sim > best.sim + .01) best = { ...f, I, quad: refine(q, f) }; }
    if (t.n === 1 && !t.hole && !sure(best.sim, t.gap, artSim(best.I, best))) { t.miss = 9; continue; }   // debe confirmarse en un segundo fotograma
    if (best.sim > KEEP && inside(F, best.quad)) { t.quad = best.quad; t.sim = best.sim; t.miss = 0; t.n++; } else t.miss++;
  }
  tracks = tracks.filter(t => t.miss < 4);
  // 2. formas nuevas con aspecto de carta
  const fresh = quads.filter(q => !tracks.some(t => { const c = center(q), s = big(t.quad); return dist(c, center(t.quad)) < s * .5; })); let used = 0; const unknown = [];
  const todo = fresh.filter(q => !waiting(q)); unknown.push(...fresh.filter(waiting));
  const byAge = todo.map(q => [q, failed(q)?.n || 0]).sort((a, b) => a[1] - b[1]);   // primero lo que aún no se ha mirado
  for (const [q] of byAge) {
    if (used >= max) break; if (tracks.some(t => dist(center(q), center(t.quad)) < big(t.quad) * .5)) continue; used++;
    const r = identify(F, q, (failed(q)?.n || 0) % 2 === 1 && 'in'); if (r?.good) { const t = { id: next++, n: 1 }; setCard(t, r); tracks.push(t); } else { fail(q); unknown.push(q); }
  }
  const holes = used < max || turn % 2 ? gaps(F).filter(q => !waiting(q)) : []; if (holes.length) { const q = holes[0], r = identify(F, q, (failed(q)?.n || 0) % 2 ? true : 'in', true); if (r?.good) { const t = { id: next++, n: 1, hole: true }; setCard(t, r); tracks.push(t); } else fail(q); }
  // 3. nada con bordes claros (en la mano, tapada…): se busca en el centro
  if (!tracks.length && turn % 2 === 0) {
    const zs = [.82, .6, .42], z = zs[(turn >> 1) % zs.length], w = Math.min(F.w * z, F.h * z / 1.397), h = w * 88 / 63, x = (F.w - w) / 2, y = (F.h * .46 - h / 2);
    const r = identify(F, [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], true); if (r?.good) { const t = { id: next++, n: 1 }; setCard(t, r); tracks.push(t); }
  }
  // dos seguimientos no pueden ocupar el mismo sitio
  tracks = tracks.filter((t, i) => !tracks.some((o, j) => j < i && dist(center(o.quad), center(t.quad)) < big(t.quad) * .4));
  return { cards: tracks.map(t => ({ id: t.id, n: t.n, sim: t.sim, miss: t.miss, quad: t.quad.map(p => [p[0] / F.w, p[1] / F.h]), ids: t.ids })), unknown: unknown.map(q => q.map(p => [p[0] / F.w, p[1] / F.h])), ms: [t1 - t0, performance.now() - t1] };
}
onmessage = async ({ data: m }) => {
  if (m.bank) { try { postMessage({ ready: await loadBank(m.bank, p => postMessage({ progress: p })) }); } catch { postMessage({ failed: true }); } return; }
  if (m.reset) { tracks = []; tried = []; return; }
  try { postMessage({ seq: m.seq, ...frame({ d: new Uint8ClampedArray(m.buf), w: m.w, h: m.h }, m.max || 3, m.move || [0, 0]) }); } catch (e) { postMessage({ seq: m.seq, cards: [], unknown: [], error: String(e) }); }
};
