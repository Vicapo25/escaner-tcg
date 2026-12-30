// Catálogo único de Pokémon y One Piece, buscador y precios. Claves: w|set|num (Pokémon occidental), ja|set|num (Pokémon japonés), op|producto (One Piece).
import { loadIndex, getIndex, byId, fetchPrice, normNum, numLabel, jaTwins, usdRate } from '../../js/data.js';
import { kvGet, kvSet, items, emit } from './store.js';
export const LANGS = { es: 'Español', en: 'Inglés', ja: 'Japonés', fr: 'Francés', de: 'Alemán', it: 'Italiano', pt: 'Portugués', ko: 'Coreano', zh: 'Chino' };
export const COND = { M: 'Perfecta', NM: 'Casi nueva', EX: 'Excelente', GD: 'Buena', LP: 'Algo jugada', PL: 'Jugada', PO: 'Muy gastada' };
export const GAME = { pk: 'Pokémon', op: 'One Piece' };
export const plain = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/['’´`.]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const tint = { Red: '#a3262b', Green: '#1f7a4d', Blue: '#22609e', Purple: '#6a3d92', Black: '#3b3d45', Yellow: '#a88416' };
let op = null, opP = { e: {}, j: {}, u: {}, usd: 0 }, opBy = new Map(), P = {}, saveT = 0;
const TCG = id => 'https://tcgplayer-cdn.tcgplayer.com/product/' + id;

export async function loadCatalog() {
  const J = u => fetch(u).then(r => { if (!r.ok) throw Error(u); return r.json(); });
  const [, , , o, q, saved] = await Promise.all([loadIndex('en'), loadIndex('es'), loadIndex('ja'), J('data/op.json'), J('data/op-precios.json').catch(() => null), kvGet('precios')]);
  op = o; if (q) opP = q; P = saved || {}; opBy = new Map(); for (const s of op.sets) for (const c of s.c) opBy.set(String(c[0]), [s, c]);
  opP.usd ||= usdRate(); list = null;
}
export const gameOf = key => key.startsWith('op|') ? 'op' : 'pk';
export const westKey = (set, num) => `w|${set}|${normNum(num)}`;
/** Todo lo que hace falta para pintar una carta. lang decide el nombre y la foto cuando existe esa edición. */
export function card(key, lang) {
  const [ed, a, b] = key.split('|');
  if (ed === 'op') { const h = opBy.get(a); if (!h) return null; const [s, c] = h; return { key, g: 'op', ed, set: s.id, setName: s.n, code: s.id, num: c[1], label: c[1], name: c[2], v: c[3], r: c[4], tint: tint[c[5]?.split(/[;/ ]/)[0]] || '#2b2e36', img: TCG(a) + '_200w.jpg', big: TCG(a) + '_in_1000x1000.jpg', date: s.d }; }
  const r = ed === 'ja' ? byId('ja', a, b) : lang === 'es' ? byId('es', a, b) : byId('en', a, b) || byId('es', a, b); if (!r) return null;
  const pic = r.img || (ed === 'w' && (byId('en', a, b)?.img || byId('es', a, b)?.img)) || r.ref; return { key, g: 'pk', ed, set: r.set, setName: r.setName, code: r.code || r.set, num: r.num, label: numLabel(r), name: r.name, v: '', r: '', tint: '#2b2e36', img: pic ? pic + '/low.webp' : '', big: pic ? pic + '/high.webp' : '', borrowed: !r.img && !!pic, ref: r };
}
/** Ficha de una carta tuya: del catálogo o, si algún día faltara, de lo que se guardó con ella. */
export const cardOf = it => card(it.key, it.lang) || { ...it.snap, key: it.key, g: gameOf(it.key), tint: '#2b2e36', v: it.snap?.v || '' };
export const snap = c => ({ name: c.name, setName: c.setName, set: c.set, num: c.num, label: c.label, img: c.img, big: c.big, v: c.v, code: c.code });

/* ---------- sets y búsqueda ---------- */
export function sets(g) { if (g === 'op') return op.sets.map(s => ({ g, ed: 'op', id: s.id, name: s.n, code: s.id, date: s.d, n: s.c.length })); const es = new Map(getIndex('es').sets.map(s => [s.id, s])); return ['en', 'ja'].flatMap(l => getIndex(l).sets.map(s => ({ g: 'pk', ed: l === 'ja' ? 'ja' : 'w', id: s.id, name: l === 'en' && es.get(s.id)?.n || s.n, alt: s.n, code: s.a || s.id, date: s.d, n: s.c.length, logo: l === 'en' ? es.get(s.id)?.i || s.i || '' : '' }))).sort((a, b) => b.date.localeCompare(a.date)); }
export const setInfo = (ed, id) => sets(ed === 'op' ? 'op' : 'pk').find(s => s.ed === ed && s.id === id);
export const keysOf = (ed, id) => ed === 'op' ? (op.sets.find(s => s.id === id)?.c || []).map(c => 'op|' + c[0]) : (getIndex(ed === 'ja' ? 'ja' : 'en').sets.find(s => s.id === id)?.c || []).map(c => `${ed}|${id}|${normNum(c[0])}`);
let list = null;
function build() {
  list = []; const es = new Map(getIndex('es').sets.map(s => [s.id, s])), twin = new Map();
  for (const s of getIndex('en').sets) { const E = es.get(s.id); for (const c of s.c) { const n = normNum(c[0]), e = E?.m.get(n)?.[1]; const nm = plain(c[1]), ne = e ? plain(e) : ''; list.push({ k: `w|${s.id}|${n}`, a: nm, b: ne !== nm ? ne : '', n: n.toLowerCase(), h: ` ${nm} ${ne} ${plain(s.n)} ${E ? plain(E.n) : ''} ${s.a.toLowerCase()} ${s.id} `, d: s.d, g: 'pk', o: !s.i || c[2] === 0 ? 1 : 0 }); for (const j of jaTwins(s.id, c[0])) twin.set(`ja|${j.set}|${normNum(j.num)}`, nm + ' ' + ne); } }
  for (const s of getIndex('ja').sets) for (const c of s.c) { const n = normNum(c[0]), k = `ja|${s.id}|${n}`, t = twin.get(k) || '', nm = plain(c[1]); list.push({ k, a: nm, b: t.split(' ')[0] || '', n: n.toLowerCase(), h: ` ${nm} ${t} ${plain(s.n)} ${s.id.toLowerCase()} japones `, d: s.d, g: 'pk', j: 1, o: !s.i || c[2] === 0 ? 1 : 0 }); }
  for (const s of op.sets) for (const c of s.c) { const nm = plain(c[2]); list.push({ k: 'op|' + c[0], a: nm, b: '', n: plain(c[1]).replace(' ', ''), h: ` ${nm} ${plain(c[1])} ${plain(c[1]).replace(' ', '')} ${plain(c[3])} ${plain(s.n)} ${s.id.toLowerCase()} one piece `, d: s.d, g: 'op', v: c[3] ? 1 : 0 }); }
}
export const warm = () => { if (!list) build(); };
/** Todas las palabras tienen que estar; los números valen por el de la carta («charizard 199», «199/165», «op05 119»). */
export function search(q, g, max = 120) {
  warm(); const frac = q.match(/(\d+)\s*\/\s*(\d+)/), w = plain(q.replace(/(\d+)\s*\/\s*\d+/, '$1')).split(' ').filter(Boolean); if (!w.length) return []; const full = w.join(' '), code = full.replace(/ /g, ''), out = [];
  for (const x of list) { if (g && x.g !== g) continue; let s = 0, ok = true; for (const t of w) { const num = /^\d+$/.test(t) && x.n === t.replace(/^0+(?=\d)/, ''); if (num) s += 5; else if (x.h.includes(' ' + t)) s += x.a.startsWith(t) || x.b.startsWith(t) ? 3 : 1; else if (t.length > 3 && x.h.includes(t)) s += .2; else { ok = false; break; } } if (!ok && x.g === 'op' && code.length > 4 && x.n.startsWith(code)) { ok = true; s = 9; } if (!ok) continue; if (x.a === full || x.b === full) s += 6; if (x.j) s -= 1.5; if (x.v) s -= .4; if (x.o) s -= 2.5; if (frac) { const c = card(x.k); if (c?.ref && String(c.ref.official) === String(+frac[2])) s += 8; } out.push([s, x]); }
  return out.sort((a, b) => b[0] - a[0] || b[1].d.localeCompare(a[1].d)).slice(0, max).map(x => x[1].k);
}
/** Todas las cartas de un personaje, de la más antigua a la más nueva. */
export function byName(q, g, ed) { warm(); const t = ' ' + plain(q) + ' '; return list.filter(x => x.g === g && (g === 'op' || (ed === 'ja' ? x.j : !x.j)) && ` ${x.a} ${x.b} `.includes(t)).sort((a, b) => a.d.localeCompare(b.d) || a.k.localeCompare(b.k, 'es', { numeric: true })).map(x => x.k); }

/* ---------- precios ---------- */
const pk = (key, lang) => key, jp = lang => lang === 'ja' || lang === 'ko' || lang === 'zh';
/** Precio que ya se sabe, sin pedir nada: { v, low, a7, a30, src, label } o null si no hay; undefined si aún no se ha mirado. */
export function price(key, lang, label) {
  if (key.startsWith('op|')) { const id = key.slice(3), r = jp(lang) ? opP.j[id] : opP.e[id]; if (r) return { v: r[0], low: r[1], a7: r[2], a30: r[3], src: jp(lang) ? 'Cardmarket · edición japonesa' : 'Cardmarket', at: opP.at, id: r[4] }; const u = opP.u[id]; if (jp(lang)) return null; return u && opP.usd ? { v: Math.round(u * opP.usd * 100) / 100, src: 'TCGplayer, pasado a euros', at: opP.at, usd: u } : null; }
  const r = P[pk(key)]; if (!r) return undefined; const x = label && r.l.find(x => x[0] === label) || r.l.find(x => x[1]) || r.l[0]; return x?.[1] || x?.[2] ? { v: x[1] || x[2], low: x[2], a7: x[3], a30: x[4], label: x[0], src: x[1] ? 'Cardmarket' : 'Cardmarket, desde', at: r.at, id: x[5] } : null;
}
export const variants = key => key.startsWith('op|') ? [] : (P[key]?.l || []).map(x => x[0]);
const FRESH = 72e6, asking = new Map(), queue = []; let busy = 0;
const pump = () => { while (busy < 6 && queue.length) { const [f, ok] = queue.shift(); busy++; f().then(ok, () => ok(false)).finally(() => { busy--; pump(); }); } };
const store = () => { clearTimeout(saveT); saveT = setTimeout(() => kvSet('precios', P), 1200); };
/** Pide el precio de una carta de Pokémon si no lo tiene o es de ayer. first = delante de la cola. */
export function ask(key, first = true) {
  if (key.startsWith('op|')) return Promise.resolve(true); const r = P[key]; if (r && Date.now() - r.t < FRESH) return Promise.resolve(true); if (asking.has(key)) return asking.get(key);
  const [ed, a, b] = key.split('|'), ref = ed === 'ja' ? byId('ja', a, b) : byId('en', a, b) || byId('es', a, b); if (!ref) return Promise.resolve(false);
  const q = new Promise(ok => { queue[first ? 'unshift' : 'push']([async () => { const f = await fetchPrice(ref); P[key] = { t: f.viejo ? f.t : Date.now(), at: f.variants.find(v => v.price?.at)?.price.at || '', l: f.variants.map(v => [v.label, v.price?.trend || 0, v.price?.low || 0, v.price?.avg7 || 0, v.price?.avg30 || 0, v.price?.idProduct || 0]) }; store(); return true; }, ok]); pump(); }).finally(() => asking.delete(key)); asking.set(key, q); return q;
}
export const worth = it => it.manual > 0 ? it.manual : price(it.key, it.lang, it.var)?.v ?? null;
/** Pone al día todo lo que tienes. onStep(hechas, total). */
export async function refresh(onStep = () => {}) {
  const l = [...new Set([...items.values()].map(i => i.key))].filter(k => !k.startsWith('op|') && !(P[k] && Date.now() - P[k].t < FRESH)); let n = 0, bad = 0; onStep(0, l.length); await Promise.all(l.map(k => ask(k, false).then(ok => { if (!ok) bad++; onStep(++n, l.length); }))); if (l.length) emit(); return { n: l.length, bad };
}
/** Cartas que tienes de cada clave. */
export function owned() { const m = new Map(); for (const i of items.values()) m.set(i.key, (m.get(i.key) || 0) + i.qty); return m; }
export { getIndex, normNum };
