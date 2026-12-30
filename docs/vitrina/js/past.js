// Cómo va la colección: un punto por cada día que se abre la app y lo que se mueve cada carta.
import { items, hist, putHist, kvGet, kvSet } from './store.js'; import { price, worth } from './cat.js'; import { sum } from './ui.js';
export const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10), r2 = n => Math.round(n * 100) / 100;
let ph = {}; export const loadHist = async () => { ph = await kvGet('phist') || {}; };
/** La misma One Piece vale distinto en inglés y en japonés; y cada versión de una carta, también. */
const hk = i => i.key + (i.key.startsWith('op|') && ['ja', 'ko', 'zh'].includes(i.lang) ? '|j' : '') + (i.var ? '|' + i.var : '');
export const priceHist = i => (ph[hk(i)] || []).map(([d, v]) => ({ d, v }));
export function record() {
  if (!items.size) return; const d = today(), s = sum([...items.values()]); if (s.none === s.n) return; const o = hist[d]; if (!o || o.v !== r2(s.v) || o.p !== r2(s.paid)) putHist(d, { v: r2(s.v), p: r2(s.paid) }); let ch = false;
  for (const i of items.values()) { const w = price(i.key, i.lang, i.var)?.v; if (!w) continue; const l = ph[hk(i)] ??= [], z = l.at(-1); if (z?.[0] === d) { if (z[1] !== w) { z[1] = w; ch = true; } } else if (!z || Math.abs(w / z[1] - 1) > .002) { l.push([d, w]); if (l.length > 400) l.shift(); ch = true; } } if (ch) kvSet('phist', ph);
}
/** Lo que han subido o bajado los precios desde el último día que abriste. Añadir cartas no cuenta. */
export function since() {
  const d = today(), day = Object.keys(hist).filter(x => x < d).sort().at(-1); if (!day) return null; let ch = 0, base = 0; for (const i of items.values()) { const w = !(i.manual > 0) && price(i.key, i.lang, i.var)?.v, z = w && ph[hk(i)]?.findLast(x => x[0] < d); if (!z) continue; ch += (w - z[1]) * i.qty; base += z[1] * i.qty; } if (!base) return null;
  const y = new Date(Date.now() - 864e5 - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10); return { d: r2(ch), pct: ch / base * 100, when: day === y ? 'desde ayer' : 'desde el ' + new Date(day + 'T12:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }) };
}
export const days = () => Object.keys(hist).sort().map(d => ({ d, ...hist[d] }));
/** Mientras no hay historial propio: la misma colección a la media del mes, a la de la semana y a hoy. */
export function rough() { let a = 0, b = 0, c = 0, real = 0; for (const i of items.values()) { const p = i.manual > 0 ? null : price(i.key, i.lang, i.var), w = worth(i); if (w == null) continue; if (p?.a30 > 0) real++; a += (ok(p?.a30, w) || w) * i.qty; b += (ok(p?.a7, w) || w) * i.qty; c += w * i.qty; } return real ? [a, b, c] : null; }
const ok = (x, v) => x > v / 4 && x < v * 4 ? x : 0;
/** Cuánto se separa una carta de su media de 30 días, en %. null si no se sabe o la media es un dato roto. */
export const drift = (key, lang, label) => { const p = price(key, lang, label); return p?.v > 0 && ok(p.a30, p.v) ? (p.v / p.a30 - 1) * 100 : null; };
export function movers(min = 1) { const seen = new Set(), l = []; for (const i of items.values()) { const k = hk(i) + i.lang; if (seen.has(k) || i.manual > 0) continue; seen.add(k); const w = price(i.key, i.lang, i.var)?.v, r = drift(i.key, i.lang, i.var); if (w >= min && r != null && Math.abs(r) >= 2) l.push({ i, w, r }); } return l.sort((a, b) => Math.abs(b.r) - Math.abs(a.r)); }
