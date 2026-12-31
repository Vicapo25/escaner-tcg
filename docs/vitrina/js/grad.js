// Cartas gradeadas: por cuánto se han vendido de verdad en cada empresa y nota (PokeInvest, con la clave gratuita de cada cual, guardada solo en su móvil).
// One Piece va por otra dirección del mismo servicio y solo tiene la edición inglesa: en una japonesa se enseña la inglesa con el mismo dibujo, dicho bien claro, y nunca cuenta para el valor (ref).
import { kvGet, kvSet, emit, items } from './store.js'; import { card, line, plain, sameEn } from './cat.js'; import { usdRate } from '../../js/data.js';
export const CO = ['PSA', 'BGS', 'CGC', 'SGC', 'TAG', 'ACE'], NOTE = ['10', '9.5', '9', '8.5', '8', '7', '6', '5', '4', '3', '2', '1'], WEEK = 6048e5;
export const myKey = () => localStorage.pokeinvest || '', setKey = k => { if (k) localStorage.pokeinvest = k; else delete localStorage.pokeinvest; bad = 0; };
let G = {}, bad = 0; export const loadGrad = async () => { G = await kvGet('grad') || {}; };
const firm = t => { const u = String(t || '').toUpperCase(); return /BECKETT|BGS|BVG/.test(u) ? 'BGS' : CO.find(c => new RegExp(`\\b${c}`).test(u)) || ''; }, mark = t => String(t ?? '').replace(',', '.').match(/\d+(\.\d+)?/)?.[0].replace(/\.0+$/, '') || '';
/** «PSA 10», «Beckett 9,5»… → { c, g }; vacío si no se entiende. */
export const parse = t => { const c = firm(t), g = mark(t); return c && g && +g >= 1 && +g <= 10 ? { c, g } : null; };
/** Producto exacto al que pedir las ventas: el de TCGplayer de esa versión. Las japonesas no lo tienen: ref = es el de su gemela inglesa. */
const target = (key, lang, label) => { if (key.startsWith('op|')) { const en = key[3] === 'c' ? sameEn(key) : key; return en ? { id: en.slice(3), en, op: true, ref: en !== key || ['ja', 'ko', 'zh'].includes(lang) } : null; } const r = line(key, label); return r?.[9] ? { id: String(r[9]), rev: !!r[10] } : null; }, slot = t => (t.op ? 'op-' : '') + t.id + (t.rev ? '-r' : '');
/** Ventas que ya se saben: { t, l: [{ c, g, usd, eur, n, days, date }], pop: [gradeadas por PSA, dieces], url } · null si no hay de dónde · undefined si aún no se ha mirado. */
export function graded(key, lang, label) { const t = target(key, lang, label); if (!t) return line(key, label) || key.startsWith('op|') ? null : undefined; const s = G[slot(t)], k = usdRate(); return s && { ...s, ref: !!t.ref, l: k ? s.l.map(([c, g, usd, n, days, date]) => ({ c, g, usd, eur: usd * k, n, days, date })) : [] }; }
/** Lo que vale esta copia por su nota, en euros, o null si no hay ventas de esa nota. */
export function gradeWorth(it) { const p = it.grade && parse(it.grade), g = p && graded(it.key, it.lang, it.var); return g && !g.ref ? g.l.find(x => x.c === p.c && x.g === p.g)?.eur ?? null : null; }
/** Respuesta de One Piece → [[empresa, nota, dólares, ventas, días, fecha]]. Las cifras vienen en una tabla de notas y empresas, y repetidas por nombre («PSA 10»): se leen las dos y manda la tabla. Solo ventas cerradas. */
const opRows = j => {
  const m = new Map(), put = (name, usd, n, days, date) => { const p = /^\s*[a-z]+\s+\d+([.,]\d+)?\s*$/i.test(name) && parse(name); if (p && +usd > 0 && !m.has(p.c + p.g)) m.set(p.c + p.g, [p.c, p.g, +usd, n || 0, days || 0, date || '']); }, real = x => !x.source || /sold|sale/i.test(x.source);
  for (const r of j?.price_table?.rows || []) for (const x of r?.cells || []) if (x && real(x)) put(x.grade, x.price, x.sales, x.window_days, x.last_sold_at); for (const [k, x] of Object.entries(j?.card?.prices || j?.prices || {})) if (x && real(x)) put(k, x.price ?? x, x.sales, x.days);
  for (const x of j?.graded || []) put(`${x.grader} ${x.grade}`, x.median_usd > 0 ? x.median_usd : x.newest_sale?.usd, x.sales, x.window_days, x.newest_sale?.date); put('PSA 10', j?.psa_10_price); put('PSA 9', j?.psa_9_price); return [...m.values()];
};
/** Primero PokeInvest, con la clave; si no la hay o allí falla, OnePrice, que es de los mismos y deja mirar unas pocas al día sin clave. */
let shut = false; const askOp = async t => {
  let j, err = Object.assign(Error('clave'), { status: 401 }), one = false; if (myKey()) try { j = await get('onepiece/card/' + t.id); } catch (e) { err = e; }
  if ((j === undefined || j && !opRows(j).length) && !shut) try { const r = await fetch('https://oneprice.io/api/card/' + t.id, { signal: AbortSignal.timeout(9000) }), k = r.ok ? await r.json() : null; if (opRows(k).length) { j = k; one = true; } else if (r.status === 404 && j === undefined) j = null; } catch { shut = true; } if (j === undefined) throw err;
  const c = card(t.en), n = j?.number || j?.card?.number; if (j && c?.num !== 'DON!!' && (n ? plain(n) !== plain(c?.num || '') : j.name && !plain(j.name).includes(plain(c?.name || '').split(' ')[0]))) j = null;   // solo si es de verdad esa carta
  const u = j?.page_url || j?.card?.url || '', L = opRows(j); return { t: Date.now(), l: L, pop: j?.total_pop > 0 && j.psa_10_pop >= 0 ? [j.total_pop, j.psa_10_pop] : null, one, url: one ? /^\/[\w/.%-]+$/.test(u) ? 'https://oneprice.io' + u : '' : /^https:\/\/www\.pokeinvest\.io\//.test(u) ? u : '' };
};
const get = async path => { const r = await fetch('https://www.pokeinvest.io/api/' + path, { headers: { 'X-API-Key': myKey() }, signal: AbortSignal.timeout(9000) }); if (r.status === 404) return null; if (!r.ok) throw Object.assign(Error('HTTP ' + r.status), { status: r.status }); return r.json(); }, asking = new Map();
/** Pide las ventas si no las tiene de esta semana. Devuelve 'ok', 'clave', 'tope', 'red' o 'nada'. */
export function askGraded(key, lang, label) {
  const t = target(key, lang, label); if (!t) return Promise.resolve('nada'); const s = slot(t); if (G[s] && 'pop' in G[s] && Date.now() - G[s].t < WEEK) return Promise.resolve('ok'); if (!myKey() && (!t.op || shut)) return Promise.resolve('clave'); if (bad > Date.now() - 6e5) return Promise.resolve('tope'); if (asking.has(s)) return asking.get(s);
  const q = (async () => { try {
    if (t.op) { G[s] = await askOp(t); kvSet('grad', G); return 'ok'; }
    let j = await get('prices/' + encodeURIComponent(t.id)); if (j && t.rev && !/reverse/i.test(j.name)) { const o = (j.other_printings || []).find(x => /reverse/i.test(x.name)); j = o ? await get('prices/' + encodeURIComponent(o.pokeinvest_id)) : null; }   // la reverse comparte producto con la normal, pero no precio
    const l = (j?.graded || []).map(x => { const p = parse(`${x.grader} ${x.grade}`), usd = x.median_usd > 0 ? +x.median_usd : +x.newest_sale?.usd || 0; return p && String(x.grade).trim().match(/^\d+(\.\d+)?$/) && usd > 0 ? [p.c, p.g, usd, x.sales || 0, x.window_days || 0, x.newest_sale?.date || ''] : null; }).filter(Boolean);
    const po = j?.population; G[s] = { t: Date.now(), l, pop: po?.psa_total > 0 && po.psa_10 >= 0 ? [po.psa_total, po.psa_10] : null, url: /^https:\/\/www\.pokeinvest\.io\//.test(j?.page_url) ? j.page_url : '' }; kvSet('grad', G); return 'ok';
  } catch (e) { if (e.status === 429) bad = Date.now(); return e.status === 401 || e.status === 403 ? 'clave' : e.status === 429 ? 'tope' : 'red'; } })().finally(() => asking.delete(s)); asking.set(s, q); return q;
}
/** Pone al día solo tus copias gradeadas: el resto se mira al abrir cada carta, para no gastar consultas. */
export async function refreshGraded() { if (!myKey()) return; let ch = false; for (const i of [...items.values()].filter(i => i.grade && parse(i.grade) && !(i.manual > 0))) { const t = target(i.key, i.lang, i.var), was = t && G[slot(t)]?.t; if (t?.ref) continue; const r = await askGraded(i.key, i.lang, i.var); if (r === 'clave' || r === 'tope') break; if (t && G[slot(t)]?.t !== was) ch = true; } if (ch) emit(); }
