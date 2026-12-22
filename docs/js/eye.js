// Worker: recibe fotogramas pequeños y devuelve las cartas que ve, ya identificadas y seguidas.
import { SW, SH, setBank, integral, findArt, fit, twins, idOf, artSim } from './art.js';
import { findQuads, warp, homography, at, center, dist } from './see.js';

const OK = .62, GAP = .09, ART = .8, KEEP = .5;                // parecido mínimo, ventaja sobre la siguiente ilustración, interior del dibujo, y para seguirla
let tracks = [], next = 1, turn = 0;
const big = q => (dist(q[0], q[1]) + dist(q[2], q[3])) / 2;
const flip = q => [q[2], q[3], q[0], q[1]];
/** Marco real de la carta a partir del encuadre afinado. */
const refine = (q, f) => { const M = homography(q), a = .5 + f.dx - f.z / 2, b = .5 + f.dx + f.z / 2, c = .5 + f.dy - f.z / 2, d = .5 + f.dy + f.z / 2; return [at(M, a, c), at(M, b, c), at(M, b, d), at(M, a, d)]; };
const look = (F, q) => integral(warp(F.d, F.w, F.h, q, SW, SH));
const inside = (F, q) => q.every(p => p[0] > -F.w * .08 && p[0] < F.w * 1.08 && p[1] > -F.h * .08 && p[1] < F.h * 1.08);

function identify(F, q, wide) {
  let best = null;
  for (const [k, o] of (wide ? [q] : [q, flip(q)]).entries()) {
    const I = look(F, o), l = findArt(I, { wide }); if (!l.length) return null;
    const tw = new Set(twins(l[0].i).map(t => t.i)), rival = l.find(x => !tw.has(x.i)), r = { ...l[0], gap: l[0].sim - (rival?.sim ?? 0), quad: refine(o, l[0]), list: l, I };
    if (!best || r.sim > best.sim) best = r; if (k === 0 && r.sim > OK + .1) break;
  }
  best.good = best.sim > OK && artSim(best.I, best) > ART;
  // dos dibujos casi iguales: se aceptan ambos como candidatos y lo decide el texto
  best.also = best.good && best.gap <= GAP ? best.list.filter(x => best.sim - x.sim <= GAP && artSim(best.I, x) > ART) : []; if (best.good && best.gap <= GAP && best.also.length < 2) best.good = false; return best;
}
const same = (a, b) => { const s = big(a); return dist(center(a), center(b)) < s * .4 && big(b) / s > .6 && big(b) / s < 1.6; };

function setCard(t, r) {
  const tw = twins(r.i), sims = new Map(r.list.map(x => [x.i, x.sim]));
  for (const x of r.also) if (!tw.some(y => y.i === x.i)) tw.push({ i: x.i, same: x.sim });
  t.art = r.i; t.sim = r.sim; t.quad = r.quad; t.ids = tw.map(x => [...idOf(x.i), sims.get(x.i) ?? 0, x.same]).sort((a, b) => b[3] - a[3] || b[4] - a[4]); t.miss = 0;
}
function frame(F, max) {
  const t0 = performance.now(); turn++;
  // 1. las que ya conozco: basta con comprobar que siguen ahí
  const quads = findQuads(F.d, F.w, F.h).filter(q => inside(F, q)), t1 = performance.now();
  for (const t of tracks) {
    const near = quads.filter(q => same(t.quad, q)).sort((a, b) => dist(center(a), center(t.quad)) - dist(center(b), center(t.quad))), tries = [t.quad, ...near.slice(0, 2)]; let best = null;
    // orientación coherente con la que ya tenía
    for (let q of tries) { if (dist(q[0], t.quad[0]) > dist(q[2], t.quad[0])) q = flip(q); const I = look(F, q), f = fit(I, t.art); if (!best || f.sim > best.sim + .01) best = { ...f, I, quad: refine(q, f) }; }
    if (t.n === 1 && artSim(best.I, best) < ART) { t.miss = 9; continue; }   // debe confirmarse en un segundo fotograma
    if (best.sim > KEEP && inside(F, best.quad)) { t.quad = best.quad; t.sim = best.sim; t.miss = 0; t.n++; } else t.miss++;
  }
  tracks = tracks.filter(t => t.miss < 4);
  // 2. formas nuevas con aspecto de carta
  const fresh = quads.filter(q => !tracks.some(t => { const c = center(q), s = big(t.quad); return dist(c, center(t.quad)) < s * .5; })); let used = 0; const unknown = [];
  const byAge = fresh.map((q, i) => [q, (i + turn) % fresh.length]).sort((a, b) => fresh.length > max ? a[1] - b[1] : 0);
  for (const [q] of byAge) {
    if (used >= max) break; if (tracks.some(t => dist(center(q), center(t.quad)) < big(t.quad) * .5)) continue; used++;
    const r = identify(F, q); if (r?.good) { const t = { id: next++, n: 1 }; setCard(t, r); tracks.push(t); } else unknown.push(q);
  }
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
  if (m.bank) { try { const [j, b] = await Promise.all([fetch(m.bank + '.json').then(r => r.json()), fetch(m.bank + '.bin').then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); })]), ids = []; for (const [l, s, ns] of j) for (const n of ns) ids.push([l, s, n]); setBank(ids, b); postMessage({ ready: ids.length }); } catch { postMessage({ failed: true }); } return; }
  if (m.reset) { tracks = []; return; }
  try { postMessage({ seq: m.seq, ...frame({ d: new Uint8ClampedArray(m.buf), w: m.w, h: m.h }, m.max || 3) }); } catch (e) { postMessage({ seq: m.seq, cards: [], unknown: [], error: String(e) }); }
};
