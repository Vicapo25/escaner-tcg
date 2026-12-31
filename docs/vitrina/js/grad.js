// Cartas gradeadas: por cuánto se han vendido de verdad en cada empresa y nota (PokeInvest, con la clave gratuita de cada cual, guardada solo en su móvil).
import { kvGet, kvSet, emit, items } from './store.js'; import { card, line, plain, gameOf } from './cat.js'; import { usdRate } from '../../js/data.js';
export const CO = ['PSA', 'BGS', 'CGC', 'SGC', 'TAG', 'ACE'], NOTE = ['10', '9.5', '9', '8.5', '8', '7', '6', '5', '4', '3', '2', '1'], WEEK = 6048e5;
export const myKey = () => localStorage.pokeinvest || '', setKey = k => { if (k) localStorage.pokeinvest = k; else delete localStorage.pokeinvest; bad = 0; };
let G = {}, bad = 0; export const loadGrad = async () => { G = await kvGet('grad') || {}; };
const firm = t => { const u = String(t || '').toUpperCase(); return /BECKETT|BGS|BVG/.test(u) ? 'BGS' : CO.find(c => new RegExp(`\\b${c}`).test(u)) || ''; }, mark = t => String(t ?? '').replace(',', '.').match(/\d+(\.\d+)?/)?.[0].replace(/\.0+$/, '') || '';
/** «PSA 10», «Beckett 9,5»… → { c, g }; vacío si no se entiende. */
export const parse = t => { const c = firm(t), g = mark(t); return c && g && +g >= 1 && +g <= 10 ? { c, g } : null; };
/** Producto exacto al que pedir las ventas: el de TCGplayer de esa versión. Las japonesas no lo tienen. */
const target = (key, lang, label) => { if (key.startsWith('op|')) return ['ja', 'ko', 'zh'].includes(lang) || key[3] === 'c' ? null : { id: key.slice(3) }; const r = line(key, label); return r?.[9] ? { id: String(r[9]), rev: !!r[10] } : null; }, slot = t => t.id + (t.rev ? '-r' : '');
/** Ventas que ya se saben: { t, l: [{ c, g, usd, eur, n, days, date }], pop: [gradeadas por PSA, dieces], url } · null si no hay de dónde · undefined si aún no se ha mirado. */
export function graded(key, lang, label) { const t = target(key, lang, label); if (!t) return line(key, label) || key.startsWith('op|') ? null : undefined; const s = G[slot(t)], k = usdRate(); return s && { ...s, l: k ? s.l.map(([c, g, usd, n, days, date]) => ({ c, g, usd, eur: usd * k, n, days, date })) : [] }; }
/** Lo que vale esta copia por su nota, en euros, o null si no hay ventas de esa nota. */
export function gradeWorth(it) { const p = it.grade && parse(it.grade); return p ? graded(it.key, it.lang, it.var)?.l.find(x => x.c === p.c && x.g === p.g)?.eur ?? null : null; }
const get = async path => { const r = await fetch('https://www.pokeinvest.io/api/' + path, { headers: { 'X-API-Key': myKey() }, signal: AbortSignal.timeout(9000) }); if (r.status === 404) return null; if (!r.ok) throw Object.assign(Error('HTTP ' + r.status), { status: r.status }); return r.json(); }, asking = new Map();
/** Pide las ventas si no las tiene de esta semana. Devuelve 'ok', 'clave', 'tope', 'red' o 'nada'. */
export function askGraded(key, lang, label) {
  const t = target(key, lang, label); if (!t) return Promise.resolve('nada'); const s = slot(t); if (G[s] && 'pop' in G[s] && Date.now() - G[s].t < WEEK) return Promise.resolve('ok'); if (!myKey()) return Promise.resolve('clave'); if (bad > Date.now() - 6e5) return Promise.resolve('tope'); if (asking.has(s)) return asking.get(s);
  const q = (async () => { try {
    let j = await get('prices/' + encodeURIComponent(t.id)); if (j && t.rev && !/reverse/i.test(j.name)) { const o = (j.other_printings || []).find(x => /reverse/i.test(x.name)); j = o ? await get('prices/' + encodeURIComponent(o.pokeinvest_id)) : null; }   // la reverse comparte producto con la normal, pero no precio
    if (j && gameOf(key) === 'op' && !plain(j.name || '').includes(plain(card(key)?.name || '').split(' ').at(-1))) j = null;   // solo si es de verdad esa carta
    const l = (j?.graded || []).map(x => { const p = parse(`${x.grader} ${x.grade}`), usd = x.median_usd > 0 ? +x.median_usd : +x.newest_sale?.usd || 0; return p && String(x.grade).trim().match(/^\d+(\.\d+)?$/) && usd > 0 ? [p.c, p.g, usd, x.sales || 0, x.window_days || 0, x.newest_sale?.date || ''] : null; }).filter(Boolean);
    const po = j?.population; G[s] = { t: Date.now(), l, pop: po?.psa_total > 0 && po.psa_10 >= 0 ? [po.psa_total, po.psa_10] : null, url: /^https:\/\/www\.pokeinvest\.io\//.test(j?.page_url) ? j.page_url : '' }; kvSet('grad', G); return 'ok';
  } catch (e) { if (e.status === 429) bad = Date.now(); return e.status === 401 || e.status === 403 ? 'clave' : e.status === 429 ? 'tope' : 'red'; } })().finally(() => asking.delete(s)); asking.set(s, q); return q;
}
/** Pone al día solo tus copias gradeadas: el resto se mira al abrir cada carta, para no gastar consultas. */
export async function refreshGraded() { if (!myKey()) return; let ch = false; for (const i of [...items.values()].filter(i => i.grade && parse(i.grade) && !(i.manual > 0))) { const t = target(i.key, i.lang, i.var), was = t && G[slot(t)]?.t; const r = await askGraded(i.key, i.lang, i.var); if (r === 'clave' || r === 'tope') break; if (t && G[slot(t)]?.t !== was) ch = true; } if (ch) emit(); }
