// Catálogo único de Pokémon y One Piece, buscador y precios. Claves: w|set|num (Pokémon occidental), ja|set|num (Pokémon japonés), op|producto (One Piece).
import { loadIndex, getIndex, byId, fetchPrice, normNum, numLabel, jaTwins, usdRate } from '../../js/data.js';
import { kvGet, kvSet, items, emit, extra } from './store.js'; import { gradeWorth, refreshGraded } from './grad.js';
export const LANGS = { es: 'Español', en: 'Inglés', ja: 'Japonés', fr: 'Francés', de: 'Alemán', it: 'Italiano', pt: 'Portugués', ko: 'Coreano', zh: 'Chino' };
export const COND = { M: 'Mint', NM: 'Near Mint', EX: 'Excellent', GD: 'Good', LP: 'Light Played', PL: 'Played', PO: 'Poor' };
export const GAME = { pk: 'Pokémon', op: 'One Piece' };
export const plain = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/['’´`.]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const tint = { Red: '#a3262b', Green: '#1f7a4d', Blue: '#22609e', Purple: '#6a3d92', Black: '#3b3d45', Yellow: '#a88416' };
let op = null, opJ = [], inJa = new Map(), opP = { e: {}, j: {}, u: {}, usd: 0 }, opBy = new Map(), P = {}, saveT = 0;
const TCG = id => 'https://tcgplayer-cdn.tcgplayer.com/product/' + id;
/** Unas pocas no tienen foto en TCGplayer, que manda un cartel de «Image Coming Soon»: esas (op.json, lim) salen de Limitless. */
const LIM = (f, l = 'JP') => { const u = `https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/one-piece/${f}_${l}.webp`; return { img: u, big: u }; }, enPic = id => op?.lim?.[id] != null ? op.lim[id] ? { ...LIM(op.lim[id].replace('~', ''), 'EN'), foto: op.lim[id][0] === '~' ? 'Foto orientativa: es otra versión con el mismo número.' : '' } : { img: '', big: '' } : ({ img: TCG(id) + '_400w.jpg', big: TCG(id) + '_in_1000x1000.jpg' }); let fotos = {};
/** Foto japonesa de una One Piece (docs/data/op-fotos.json). Si no hay la suya, la más parecida y foto dice cuál es, para que nadie la confunda. */
function fotoJa(id, c) { const f = fotos[id], en = id[0] === 'c' ? c[7] : id, alt = en ? enPic(en) : { img: '', big: '' }, INGLESA = 'Foto de la edición inglesa: de la japonesa no hay ninguna que pueda enseñar.'; if (!f) return { ...alt, foto: id[0] === 'c' ? 'Foto orientativa: puede ser otra versión con el mismo número.' : INGLESA }; if (f[0] === '!') return { img: '', big: '', foto: 'No tengo foto de esta versión. No es la misma carta que las otras con su número.' }; if (f[0] === '=') return { ...enPic(f.slice(1)), foto: INGLESA }; const F = f.replace('~', ''), r = F.startsWith('http') ? { img: F + '1600.jpg', big: F + '1600.jpg' } : LIM(F); return { ...r, alt: alt.img, foto: f[0] === '~' ? 'Foto orientativa: es otra versión con el mismo número.' : '' }; }
/** Promos japonesas de One Piece: «op|c» y su producto de Cardmarket. Solo existen en japonés. */
export const onlyJa = key => key.startsWith('ja|') || key.startsWith('op|c'); let twinJa = new Map(), artBy = new Map(), arts = [], artOf = null;

export async function loadCatalog() {
  const J = u => fetch(u).then(r => { if (!r.ok) throw Error(u); return r.json(); });
  const [, , , o, q, saved, ft, ar, oj] = await Promise.all([loadIndex('en'), loadIndex('es'), loadIndex('ja'), J('data/op.json'), J('data/op-precios.json').catch(() => null), kvGet('precios'), J('data/op-fotos.json').catch(() => null), J('data/artistas.json').catch(() => null), J('data/op-ja.json').catch(() => null)]); arts = ar?.a || []; artOf = null;
  op = o; fotos = ft || {}; if (q) opP = q; P = saved || {}; opBy = new Map(); for (const s of op.sets) for (const c of s.c) opBy.set(String(c[0]), [s, c]); opJ = (oj?.sets || []).map(s => ({ ...s, c: s.c.filter(id => opBy.has(String(id))) })); inJa = new Map(opJ.flatMap(s => s.c.map(id => ['op|' + id, s.id]))); twinJa = new Map(); for (const [id, [, c]] of opBy) if (id[0] === 'c') (twinJa.get(c[1]) || twinJa.set(c[1], []).get(c[1])).push('op|' + id);
  artBy = new Map(); for (const [id, f] of Object.entries(fotos)) if (id !== '_n' && id[0] !== 'c' && !/^[~=!]/.test(f)) (artBy.get(f) || artBy.set(f, []).get(f)).push('op|' + id);
  opP.usd ||= usdRate(); list = null;
}
export const usd = () => opP.usd || 0;
export const gameOf = key => key.startsWith('op|') ? 'op' : 'pk';
export const westKey = (set, num) => `w|${set}|${normNum(num)}`;
/** Todo lo que hace falta para pintar una carta. lang decide el nombre y la foto cuando existe esa edición. */
export function card(key, lang) {
  const [ed, a, b] = key.split('|');
  if (ed === 'op') { const h = opBy.get(a); if (!h) return null; const [s, c] = h, f = a[0] === 'c' || lang === 'ja' ? { ...fotoJa(a, c), ja: a[0] === 'c' } : enPic(a); return { key, g: 'op', ed, set: s.id, setName: s.n, code: s.id, num: c[1], label: c[1], name: c[2], v: [fotos._n?.[a], c[3]].filter(Boolean).join(' · '), r: c[4], color: c[5], tint: tint[c[5]?.split(/[;/ ]/)[0]] || '#2b2e36', ...f, date: s.d, alta: c[10] || '' }; }
  const r = ed === 'ja' ? byId('ja', a, b) : lang === 'es' ? byId('es', a, b) : byId('en', a, b) || byId('es', a, b); if (!r) return null;
  const two = x => x?.img ? [x.img + '/low.webp', x.img + '/high.webp'] : x?.otra, mine = two(r), pic = mine || (ed === 'w' && (two(byId('en', a, b)) || two(byId('es', a, b)))) || (r.ref ? [r.ref + '/low.webp', r.ref + '/high.webp'] : null); return { key, g: 'pk', ed, set: r.set, setName: r.setName, code: r.code || r.set, num: r.num, label: numLabel(r), name: r.name, v: '', r: '', tint: '#2b2e36', img: pic?.[0] || '', big: pic?.[1] || '', borrowed: !mine && !!pic, foto: ed === 'w' && lang === 'ja' ? 'Foto de la edición inglesa: la japonesa no está en el catálogo.' : !mine && pic ? 'Foto de otra edición: de esta no hay ninguna.' : '', ref: r };
}
/** ¿Tiene foto propia? Entonces también tiene huella, y el escáner la distingue por el dibujo. */
export const ownPhoto = key => { const f = fotos[key.slice(3)]; return !!f && !/^[~=!]/.test(f); };
/** La inglesa de la que es gemela una promo japonesa. */
export const enOf = key => { const c = key.startsWith('op|c') && opBy.get(key.slice(3))?.[1]; return c && c[7] && (!c[9] || c[9].length) ? 'op|' + c[7] : ''; };
/** ¿Llevan el mismo dibujo una promo japonesa y una inglesa? null si de la promo no se sabe cuál lleva. */
const drawn = (j, id) => { const l = opBy.get(j.slice(3))?.[1][9]; return l ? l.includes(+id) : null; };
/** La inglesa con el mismo dibujo que una promo japonesa, solo si es seguro. */
export const sameEn = key => { const c = key.startsWith('op|c') && opBy.get(key.slice(3))?.[1], l = c && c[9]; return l?.length ? 'op|' + (l.includes(+c[7]) ? c[7] : l[0]) : ''; };
/** Las otras inglesas con el mismo dibujo (reimpresiones): comparten la misma foto japonesa. */
export const sameArt = key => { const f = key.startsWith('op|') && fotos[key.slice(3)]; if (!f || /^[~=!]/.test(f)) return []; const n = card(key)?.num; return (artBy.get(f) || []).filter(k => k !== key && card(k)?.num === n); };
/** DON!!: ¿la de marco dorado o de brillo? Y la pareja: el mismo dibujo del mismo set con el otro marco. */
export const isDon = key => key.startsWith('op|') && opBy.get(key.slice(3))?.[1][1] === 'DON!!', goldDon = key => isDon(key) && /Dorada|Foil/.test(opBy.get(key.slice(3))[1][3]);
export const donKin = key => { const h = isDon(key) && opBy.get(key.slice(3)), bare = v => v.replace(/( · |^)(Dorada|Special Foil)$/, ''); return h ? h[0].c.filter(c => c[1] === 'DON!!' && c !== h[1] && bare(c[3]) === bare(h[1][3])).map(c => 'op|' + c[0]) : []; };
/** Lo que la cámara sabe revisar: Pokémon por las dos caras y One Piece por el dorso azul (el de líderes y DON!! es otro). */
export const checkable = c => c.g === 'pk' || c.g === 'op' && c.num !== 'DON!!' && !/^L/.test(c.r);
/** Las otras promos japonesas con el mismo número: cartas distintas, cada una con su precio. */
export const jaKin = key => key.startsWith('op|c') ? (twinJa.get(card(key)?.num) || []).filter(k => k !== key) : [];
/** Las tiradas japonesas de una carta de One Piece catalogada en inglés: las de su mismo dibujo y las que no se sabe cuál llevan. sure = solo las seguras. */
export const jaOf = (key, sure) => key.startsWith('op|') && key[3] !== 'c' ? (twinJa.get(card(key)?.num) || []).filter(j => { const d = drawn(j, key.slice(3)); return d || !sure && d === null; }) : [];
/** Ficha de una carta tuya: del catálogo o, si algún día faltara, de lo que se guardó con ella. */
export const cardOf = it => card(it.key, it.lang) || { ...it.snap, key: it.key, g: gameOf(it.key), tint: '#2b2e36', v: it.snap?.v || '' };
export const snap = c => ({ name: c.name, setName: c.setName, set: c.set, num: c.num, label: c.label, img: c.img, big: c.big, v: c.v, code: c.code });

/* ---------- artistas ---------- */
/** docs/data/artistas.json: [nombre, { 'w|set': 'números', 'ja|set': …, op: 'productos' }]. El nombre vacío son las que no acreditan a nadie. */
const each = (o, f) => { for (const [g, l] of Object.entries(o)) for (const n of l.split(' ')) f(`${g}|${n}`); };
const whoMap = () => { if (!artOf) { artOf = new Map(); arts.forEach(([, o], i) => each(o, k => artOf.set(k, i))); } return artOf; };
/** Quién ilustra una carta: su nombre, '' si la carta no lo dice o undefined si no consta. */
export const artistOf = key => arts[whoMap().get(key)]?.[0];
export const hasArtist = name => arts.some(a => a[0] === name);
/** Todas las cartas de un artista en los dos juegos, de la más nueva a la más antigua. */
export function byArtist(name) { const o = arts.find(a => a[0] === name)?.[1], l = []; if (o) each(o, k => { const c = card(k); if (c) l.push([c.date || c.ref?.date || '', k]); }); return l.sort((a, b) => b[0].localeCompare(a[0]) || a[1].localeCompare(b[1], 'es', { numeric: true })).map(x => x[1]); }
/** Artistas que responden a lo escrito, por cualquier palabra de su nombre: [[nombre, cuántas cartas]]. */
export function artists(q, max = 3) {
  const w = plain(q), W = w.split(' ').filter(Boolean); if (w.length < 3) return []; const out = [];
  for (const [n, o] of arts) { const p = plain(n), h = ' ' + p; if (!n || !W.every(t => h.includes(' ' + t))) continue; let c = 0; for (const l of Object.values(o)) c += l.split(' ').length; out.push([(p === w ? 4 : (h + ' ').includes(' ' + w + ' ') ? 2 : 0) + Math.min(1, c / 400), n, c]); }
  return out.sort((a, b) => b[0] - a[0]).slice(0, max).map(x => x.slice(1));
}

/* ---------- sets y búsqueda ---------- */
/** Un set de One Piece es «op» (inglés, o promos japonesas, con ja) u «opj»: el japonés, con las mismas claves de carta (docs/data/op-ja.json). Solo salen si se piden con both. */
export function sets(g, both) { if (g === 'op') { const l = (L, ed) => L.map(s => ({ g, ed, id: s.id, name: s.n, code: s.id, date: s.d, n: s.c.length, ja: ed === 'opj' || /-JP$/.test(s.id) })); return both ? [...l(op.sets, 'op'), ...l(opJ, 'opj')].sort((a, b) => b.date.localeCompare(a.date)) : l(op.sets, 'op'); } const es = new Map(getIndex('es').sets.map(s => [s.id, s])); return ['en', 'ja'].flatMap(l => getIndex(l).sets.map(s => ({ g: 'pk', ed: l === 'ja' ? 'ja' : 'w', id: s.id, name: l === 'en' && es.get(s.id)?.n || s.n, alt: s.n, code: s.a || s.id, date: s.d, n: s.c.length, logo: l === 'en' ? es.get(s.id)?.i || s.i || '' : '' }))).sort((a, b) => b.date.localeCompare(a.date)); }
export const setInfo = (ed, id) => sets(ed.startsWith('op') ? 'op' : 'pk', true).find(s => s.ed === ed && s.id === id);
export const keysOf = (ed, id) => ed === 'opj' ? (opJ.find(s => s.id === id)?.c || []).map(x => 'op|' + x) : ed === 'op' ? (op.sets.find(s => s.id === id)?.c || []).map(c => 'op|' + c[0]) : (getIndex(ed === 'ja' ? 'ja' : 'en').sets.find(s => s.id === id)?.c || []).map(c => `${ed}|${id}|${normNum(c[0])}`);
let list = null;
function build() {
  list = []; const es = new Map(getIndex('es').sets.map(s => [s.id, s])), twin = new Map();
  for (const s of getIndex('en').sets) { const E = es.get(s.id); for (const c of s.c) { const n = normNum(c[0]), e = E?.m.get(n)?.[1]; const nm = plain(c[1]), ne = e ? plain(e) : ''; list.push({ k: `w|${s.id}|${n}`, a: nm, b: ne !== nm ? ne : '', n: n.toLowerCase(), h: ` ${nm} ${ne} ${plain(s.n)} ${E ? plain(E.n) : ''} ${s.a.toLowerCase()} ${s.id} `, d: s.d, g: 'pk', o: !s.i || c[2] === 0 ? 1 : 0 }); for (const j of jaTwins(s.id, c[0])) twin.set(`ja|${j.set}|${normNum(j.num)}`, nm + ' ' + ne); } }
  for (const s of getIndex('ja').sets) for (const c of s.c) { const n = normNum(c[0]), k = `ja|${s.id}|${n}`, t = twin.get(k) || '', nm = plain(c[1]); list.push({ k, a: nm, b: t.split(' ')[0] || '', n: n.toLowerCase(), h: ` ${nm} ${t} ${plain(s.n)} ${s.id.toLowerCase()} japones `, d: s.d, g: 'pk', j: 1, o: !s.i || c[2] === 0 ? 1 : 0 }); }
  for (const s of op.sets) for (const c of s.c) { const nm = plain(c[2]); list.push({ k: 'op|' + c[0], a: nm, b: '', n: plain(c[1]).replace(' ', ''), h: ` ${nm} ${plain(c[1])} ${plain(c[1]).replace(' ', '')} ${plain(c[3])} ${plain(fotos._n?.[c[0]] || '')} ${plain(s.n)} ${s.id.toLowerCase()} one piece ${c.length > 6 ? 'japones japonesa promo ' : ''}`, d: s.d, g: 'op', v: c[3] ? 1 : 0 }); }
  const P2 = arts.map(a => a[0] ? ` ${plain(a[0])} ` : ''), W = whoMap(); for (const x of list) x.i = P2[W.get(x.k)] || '';
}
export const warm = () => { if (!list) build(); };
/** Todas las palabras tienen que estar; los números valen por el de la carta («charizard 199», «199/165», «op05 119»). También vale el artista, solo o con lo demás («egawa zoro»); art = false lo deja fuera. */
export function search(q, g, max = 120, art = true) {
  warm(); const frac = q.match(/(\d+)\s*\/\s*(\d+)/), w = plain(q.replace(/(\d+)\s*\/\s*\d+/, '$1')).split(' ').filter(Boolean); if (!w.length) return []; const full = w.join(' '), code = full.replace(/ /g, ''), out = [];
  for (const x of list) { if (g && x.g !== g) continue; let s = 0, ok = true; for (const t of w) { const num = /^\d+$/.test(t) && x.n === t.replace(/^0+(?=\d)/, ''); if (num) s += 5; else if (x.h.includes(' ' + t)) s += x.a.startsWith(t) || x.b.startsWith(t) ? 3 : 1; else if (art && t.length > 2 && x.i.includes(' ' + t)) s += .8; else if (t.length > 3 && x.h.includes(t)) s += .2; else { ok = false; break; } } if (!ok && x.g === 'op' && code.length > 4 && x.n.startsWith(code)) { ok = true; s = 9; } if (!ok) continue; if (x.a === full || x.b === full) s += 6; if (x.j) s -= 1.5; if (x.v) s -= .4; if (x.o) s -= 2.5; if (frac) { const c = card(x.k); if (c?.ref && String(c.ref.official) === String(+frac[2])) s += 8; } out.push([s, x]); }
  return out.sort((a, b) => b[0] - a[0] || b[1].d.localeCompare(a[1].d)).slice(0, max).map(x => x[1].k);
}
/** Todas las cartas de un personaje, de la más antigua a la más nueva. */
export function byName(q, g, ed) { warm(); const t = ' ' + plain(q) + ' '; return list.filter(x => x.g === g && (g === 'op' || (ed === 'ja' ? x.j : !x.j)) && ` ${x.a} ${x.b} `.includes(t)).sort((a, b) => a.d.localeCompare(b.d) || a.k.localeCompare(b.k, 'es', { numeric: true })).map(x => x.k); }

/* ---------- precios ---------- */
const jp = lang => lang === 'ja' || lang === 'ko' || lang === 'zh';
/** La cifra grande es la «Tendencia» que publica Cardmarket, la misma que se ve en su web. Solo si está rota (se aparta más de la mitad de lo que de verdad se paga: tendencia, media de 7 y de 30 días) vale la cifra central de las tres, y se avisa. */
const main = p => { const m = p?.trend || 0, t = p?.tend || m, odd = Math.max(m, t) >= 1 && m > 0 && Math.max(m / t, t / m) > 1.5; return [odd ? m : t, odd ? 1 : 0]; };
/** Fila guardada de una versión: [versión, precio, desde, media 7 d, media 30 d, producto de Cardmarket, tendencia, media 1 d, rota, producto de TCGplayer, reverse]. */
/** Nombres de versión de antes de la 19, por si una carta se guardó con ellos. */
const OLD = { friendball: 'Friend Ball', loveball: 'Love Ball', quickball: 'Quick Ball', duskball: 'Dusk Ball', 'team-rocket': 'Team Rocket', firework: 'Reverse' }; export const ver = v => OLD[v] || v || '';
export const line = (key, label) => { const l = P[key]?.l; return l && (label && l.find(x => ver(x[0]) === ver(label)) || l.find(x => x[1]) || l[0]); };
/** Precio que ya se sabe, sin pedir nada: { v, low, a1, a7, a30, tend, odd, src, label } o null si no hay; undefined si aún no se ha mirado. */
export function price(key, lang, label) {
  if (key.startsWith('op|')) { const id = key.slice(3); if (id[0] === 'c') lang = 'ja'; const r = jp(lang) ? opP.j[id] : opP.e[id]; if (r) return { v: r[0], low: r[1], a7: r[2], a30: r[3], a1: r[5] || 0, tend: r[6] || r[0], odd: !!r[6], src: (r[6] ? 'Media de ventas' : 'Tendencia') + ' de Cardmarket' + (jp(lang) ? ' · edición japonesa' : ''), at: opP.at, id: r[4] }; const u = opP.u[id]; if (jp(lang)) return null; return u && opP.usd ? { v: Math.round(u * opP.usd * 100) / 100, src: 'TCGplayer, pasado a euros', at: opP.at, usd: u } : null; }
  if (lang === 'ja' && key.startsWith('w|')) return null;   // japonesa que el catálogo solo conoce en inglés: el precio de la inglesa no vale
  const x = line(key, label); if (!P[key]) return undefined; return x?.[1] || x?.[2] ? { v: x[1] || x[2], low: x[2], a7: x[3], a30: x[4], a1: x[7] || 0, tend: x[6] || x[1], odd: !!x[8], label: x[0], src: !x[1] ? 'Desde, en Cardmarket' : x[8] ? 'Media de ventas de Cardmarket' : 'Tendencia de Cardmarket', at: P[key].at, id: x[5] } : null;
}
export const variants = key => key.startsWith('op|') ? [] : (P[key]?.l || []).map(x => ver(x[0]));
/** Vale lo guardado hoy; si la guía es de ayer, se vuelve a mirar cada 3 horas por si ya ha salido la nueva. */
const fresh = r => r && r.l[0]?.length > 10 && Date.now() - r.t < (r.at && Date.now() - Date.parse(r.at) > 936e5 ? 108e5 : 72e6);
const asking = new Map(), queue = []; let busy = 0;
const pump = () => { while (busy < 6 && queue.length) { const [f, ok] = queue.shift(); busy++; f().then(ok, () => ok(false)).finally(() => { busy--; pump(); }); } };
const store = () => { clearTimeout(saveT); saveT = setTimeout(() => kvSet('precios', P), 1200); };
/** Pide el precio de una carta de Pokémon si no lo tiene o es de ayer. first = delante de la cola. */
export function ask(key, first = true) {
  if (key.startsWith('op|')) return Promise.resolve(true); if (fresh(P[key])) return Promise.resolve(true); if (asking.has(key)) return asking.get(key);
  const [ed, a, b] = key.split('|'), ref = ed === 'ja' ? byId('ja', a, b) : byId('en', a, b) || byId('es', a, b); if (!ref) return Promise.resolve(false);
  const q = new Promise(ok => { queue[first ? 'unshift' : 'push']([async () => { const f = await fetchPrice(ref); P[key] = { t: f.viejo ? f.t : Date.now(), at: f.variants.find(v => v.price?.at)?.price.at || '', l: f.variants.map(v => { const [m, odd] = main(v.price); return [v.label, m, v.price?.low || 0, v.price?.avg7 || 0, v.price?.avg30 || 0, v.price?.idProduct || 0, v.price?.tend || v.price?.trend || 0, v.price?.avg1 || 0, odd, v.tcg || 0, v.rev ? 1 : 0]; }) }; store(); return true; }, ok]); pump(); }).finally(() => asking.delete(key)); asking.set(key, q); return q;
}
/** Lo que vale una copia: lo que pongas a mano; si está gradeada, lo que se paga por esa nota; si no, el precio de mercado. */
export const worth = it => it.manual > 0 ? it.manual : (it.grade ? gradeWorth(it) : null) ?? price(it.key, it.lang, it.var)?.v ?? null;
export const how = it => it.manual > 0 ? 'mano' : it.grade ? gradeWorth(it) != null ? 'nota' : 'suelta' : 'mercado';
/** Pone al día todo lo que tienes. onStep(hechas, total). */
export async function refresh(onStep = () => {}) {
  const l = [...new Set([...[...items.values()].map(i => i.key), ...Object.keys(extra.alerts).map(k => k.slice(0, k.lastIndexOf('|')))])].filter(k => !k.startsWith('op|') && !fresh(P[k])); let n = 0, bad = 0; onStep(0, l.length); await Promise.all(l.map(k => ask(k, false).then(ok => { if (!ok) bad++; onStep(++n, l.length); }))); if (l.length) emit(); await refreshGraded(); return { n: l.length, bad };
}
/** Cartas que tienes de cada clave. */
export function owned() { const m = new Map(); for (const i of items.values()) m.set(i.key, (m.get(i.key) || 0) + i.qty); return m; }
/** ¿Salió en un set japonés? */
export const inJaSet = key => inJa.has(key);
/** El set al que suma una copia tuya. La japonesa de One Piece, al suyo japonés; si allí no salió, al inglés, para que no desaparezca. */
const homeOf = i => { const j = i.lang === 'ja' && inJa.get(i.key); if (j) return 'opj|' + j; const c = card(i.key); return c ? `${c.ed}|${c.set}` : ''; };
/** Lo que llevas de cada set: «ed|set» → { clave: copias }. */
export function bySet() { const m = new Map(); for (const i of items.values()) { const h = homeOf(i); if (!h) continue; const s = m.get(h) || m.set(h, new Map()).get(h); s.set(i.key, (s.get(i.key) || 0) + i.qty); } return m; }
export { getIndex, normNum };
