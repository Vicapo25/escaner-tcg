// Datos de cartas y precios. Única fuente: TCGdex (gratis, sin clave, CORS abierto),
// que republica la guía de precios diaria de Cardmarket. Lo que le falta o tiene cruzado va en data/prices.json (tools/build-prices.mjs).
import { kvGet, kvSet } from './db.js'; import { outer, copies, logo } from './fotos.js';
export const API = 'https://api.tcgdex.net/v2';
export const LANGS = ['en', 'es', 'ja'];
export const LANG_LABEL = { en: 'EN', es: 'ES', ja: 'JP' };
const index = {}; let art = {}, fixed = { p: {}, no: new Set() }, ids = {};                                    // lang -> { sets, byOfficial }

const arrange = d => { const by = new Map(); for (const s of d.sets) { s.m ??= new Map(s.c.map(c => [normNum(c[0]), c])); (by.get(s.o) || by.set(s.o, []).get(s.o)).push(s); } return { ...d, by }; };
export const normNum = n => String(n).toUpperCase().replace(/^0+(?=\d)/, '');

/** Colecciones y cartas aparecidas después de generar los índices grandes: las pone la tarea diaria (tools/refresh-cards.mjs). */
/** Dónde está la foto de las cartas que TCGdex no enlaza (tools/fotos.mjs explica los códigos). */
let fotos = {}, fotosAt; const loadFotos = () => fotosAt ??= fetch('data/fotos.json').then(r => r.json()).then(f => { fotos = f.s || {}; }).catch(() => {});
const code = (l, set, n) => { const o = fotos[`${l}|${set}`], v = o && (o[n] ?? o['*']); return v && v !== '-' ? v : ''; };
/* La copia de respaldo de cada foto, para cuando TCGdex no responde */
let spare = null; const loadSpare = () => spare ??= fetch('data/respaldo.json').then(r => r.json()).then(b => spare = b).catch(() => { spare = null; }), moved = new Map();
export const spares = () => spare?.s ? spare : loadSpare();
/** La dirección que sirve ahora mismo para una foto: la suya, o su copia si ya se ha visto que la suya no responde. */
export const working = u => moved.get(u) || u;
const TCGDEX = /^https:\/\/assets\.tcgdex\.net\/(\w+)\/[^/]+\/([^/]+)\/(?:([^/]+)\/(low|high)|logo)\.webp/;
/** Una foto de TCGdex que no ha llegado: pone su copia en otro sitio, o la siguiente si esa tampoco. Primero en su idioma; una española sin copia, con la inglesa. false = no queda ninguna. */
export function rescue(im) {
  if (!im.copias) {
    const m = TCGDEX.exec(im.src); if (!m || !spare?.s) return false; const [, l, set, n, size] = m, big = size === 'high', from = im.src, tw = l === 'ja' && art[set]?.[n]?.split('/');
    im.copias = n ? [...copies(spare, l, set, n).map(x => [x[+big], l]), ...(l === 'es' ? copies(spare, 'en', set, n) : tw ? copies(spare, 'en', tw[1], tw[2]) : []).map(x => [x[+big], 'en'])] : l === 'ja' ? [] : [logo(spare, set)].filter(Boolean).map(u => [u, l]);
    im.addEventListener('load', () => { moved.set(from, im.src); if (moved.size > 3000) moved.delete(moved.keys().next().value); }, { once: true }); im.propia = l;
  }
  const c = im.copias.shift(); if (!c) return false; im.removeAttribute('crossorigin'); im.referrerPolicy = 'no-referrer'; im.src = c[0]; if (c[1] !== im.propia) im.dispatchEvent(new CustomEvent('otra-edicion', { bubbles: true })); return true;
}
/** Vale para toda la página: cualquier foto de TCGdex que falle se cambia sola, y quien la pintó no se entera salvo que no quede ninguna. */
export const guard = () => document.addEventListener('error', e => { if (e.target.tagName === 'IMG' && rescue(e.target)) e.stopImmediatePropagation(); }, true);
let news; const added = () => news ??= fetch('data/nuevas.json').then(r => r.json()).catch(() => ({}));

export async function loadIndex(lang) {
  if (index[lang]) return index[lang];
  const d = await (await fetch(`data/index-${lang}.json`)).json(), extra = (await kvGet('extra-' + lang)) || [];
  loadSpare(); await loadFotos(); if (lang === 'ja') art = await fetch('data/art-ja.json').then(r => r.json()).catch(() => ({}));
  if (lang === 'en') fetch('data/tcg.json').then(r => r.json()).then(f => { ids = f; }).catch(() => {});
  if (lang === 'en') await fetch('data/prices.json').then(r => r.json()).then(f => { fixed = { ...f, no: new Set(f.no) }; }).catch(() => {});
  const m = await added(); if (lang === 'ja') for (const s in m.twin) art[s] = { ...art[s], ...m.twin[s] };
  const by = new Map(d.sets.map(s => [s.id, s])); for (const s of m.sets?.[lang] || []) by.set(s.id, s);
  for (const s of extra) if (!(by.get(s.id)?.c.length >= s.c.length)) by.set(s.id, s);                      // lo que bajó este móvil solo vale si trae más cartas
  d.sets = [...by.values()].sort((a, b) => b.d.localeCompare(a.d)); d.skip = [...(d.skip || []), ...(m.skip?.[lang] || [])];
  return index[lang] = arrange(d);
}
export const getIndex = lang => index[lang];
/** Euros por dólar según el BCE, o 0 si no se sabe. */
export const usdRate = () => fixed.usd || 0;

async function getJSON(u, ms = 12000) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), ms);
  try { const r = await fetch(u, { signal: c.signal }); if (!r.ok) throw Error('HTTP ' + r.status); return await r.json(); } finally { clearTimeout(t); }
}
const shape = (s, t) => { const img = s.cards.find(c => c.image)?.image; return { id: s.id, n: s.name, a: s.abbreviation?.official || '', o: s.cardCount?.official || 0, t, d: s.releaseDate || '', i: img ? img.slice(0, img.lastIndexOf('/')) : '', c: s.cards.map(c => c.image || !img ? [c.localId, c.name] : [c.localId, c.name, 0]) }; };

/** Una vez al día busca sets nuevos o ampliados y los añade, sin republicar la app. */
export async function refreshSets(lang) {
  const last = await kvGet('sets-at-' + lang); if (last && Date.now() - last < 864e5) return 0;
  const d = await loadIndex(lang), list = await getJSON(`${API}/${lang}/sets`);
  const have = new Map([...d.sets.map(s => [s.id, s.t]), ...(d.skip || [])]);
  const todo = list.filter(s => have.get(s.id) !== s.cardCount.total).slice(0, 25), fresh = [];
  for (const s of todo) { const f = await getJSON(`${API}/${lang}/sets/${encodeURIComponent(s.id)}`); if (f.cards?.length && f.serie?.id !== 'tcgp') fresh.push(shape(f, s.cardCount.total)); }
  if (fresh.length) {
    const ids = new Set(fresh.map(s => s.id)), old = (await kvGet('extra-' + lang)) || [];
    await kvSet('extra-' + lang, [...fresh, ...old.filter(s => !ids.has(s.id))].map(({ m, ...s }) => s));
    d.sets = [...fresh, ...d.sets.filter(s => !ids.has(s.id))]; index[lang] = arrange(d);
  }
  await kvSet('sets-at-' + lang, Date.now()); return fresh.length;
}

const esImg = (id, n) => { const s = index.es?.sets.find(x => x.id === id), c = s?.i && s.m.get(normNum(n)); return c && c[2] !== 0 ? `${s.i}/${c[0]}` : ''; };
/** img = imagen oficial; otra = la suya, de otra web: [pequeña, grande]; ref = misma ilustración en inglés, o en español, cuando falta la propia. */
export const cardRef = (lang, set, c, src = lang) => { const has = c[2] !== 0 && set.i, v = has ? '' : code(lang, set.id, c[0]); return { lang, src, set: set.id, setName: set.n, code: lang === 'ja' ? set.id : set.a, official: set.o, num: c[0], name: c[1], img: has ? `${set.i}/${c[0]}` : v[0] === 'd' ? `https://assets.tcgdex.net/${lang}/${v.slice(2)}/${c[0]}` : '', otra: v && v[0] !== 'd' ? outer(v, set.id, c[0]) : null, ref: lang === 'ja' ? art[set.id]?.[c[0]] ? 'https://assets.tcgdex.net/en/' + art[set.id][c[0]] : '' : lang === 'en' && (c[2] === 0 || !set.i) ? esImg(set.id, c[0]) : '', key: `${lang}|${set.id}|${c[0]}` }; };
export const numLabel = r => r.official && /^\d+$/.test(r.num) ? `${r.num.padStart(3, '0')}/${String(r.official).padStart(3, '0')}` : r.num;

const FOIL = { pokeball: 'Poké Ball', masterball: 'Master Ball', energy: 'Energía', friendball: 'Friend Ball', loveball: 'Love Ball', quickball: 'Quick Ball', duskball: 'Dusk Ball', 'team-rocket': 'Team Rocket', firework: 'Reverse', cosmos: 'Cosmos' };
const TYPE = { normal: 'Normal', 'básico': 'Normal', holo: 'Holo', reverse: 'Reverse', reversa: 'Reverse' };
function label(v) {
  const t = TYPE[v.type] || v.type || 'Normal', st = [].concat(v.stamp || []).map(s => s === '1st-edition' ? '1.ª ed.' : s);
  return [v.foil ? FOIL[v.foil] || v.foil : t, v.subtype && v.subtype !== 'unlimited' ? v.subtype : '', ...st, v.size && !/^(standard|estándar)$/.test(v.size) ? v.size : ''].filter(Boolean).join(' ');
}
/** Identificador de producto en TCGplayer: sirve para pedir las ventas graduadas exactas de esa versión. */
const tcgId = v => v?.thirdParty?.tcgplayer || Object.values(v?.pricing?.tcgplayer || {}).find(x => x?.productId)?.productId || null;
const pos = n => typeof n === 'number' && n > 0 ? n : null;
/** Lo que vale es lo que se paga: la cifra central entre la tendencia y las medias de venta de 7 y 30 días de Cardmarket. Un día raro o una tendencia rota (Shining Jirachi a 8,79 € vendiéndose a 24-41 €) no la mueven. `trend` es esa cifra; `tend`, la tendencia publicada; `raro`, si se aparta más de la mitad. */
export function sold(o) {
  if (!o?.trend || !o.avg7 || !o.avg30) return o; const v = [o.trend, o.avg7, o.avg30].sort((a, b) => a - b)[1], far = v >= 1 && Math.max(v / o.trend, o.trend / v) > 1.5; return { ...o, trend: v, tend: o.trend, ...far && { raro: o.trend } };
}
function price(cm, holo) {
  if (!cm) return null; const s = holo ? '-holo' : '', o = { low: pos(cm['low' + s]), trend: pos(cm['trend' + s]), avg1: pos(cm['avg1' + s]), avg7: pos(cm['avg7' + s]), avg30: pos(cm['avg30' + s]), at: cm.updated, idProduct: cm.idProduct };
  return o.trend || o.low ? sold(o) : null;
}
/** Devuelve [{label, price|null}]. Nunca inventa: si no hay dato, price = null. */
export function variantsOf(card) {
  const top = card.pricing?.cardmarket, list = card.variants_detailed || [];
  if (list.length < 2) return [{ label: list[0] ? label(list[0]) : 'Normal', price: price(top), tcg: tcgId(list[0]) || tcgId(card) }];
  const base = list.find(v => !/^rever/.test(v.type)), baseId = (base?.pricing?.cardmarket || top)?.idProduct, seen = new Set(), t0 = tcgId(base) || tcgId(card);
  return list.map(v => {
    const rev = /^rever/.test(v.type) && !v.foil, cm = v.pricing?.cardmarket;
    let p;
    if (rev) p = cm?.idProduct && cm.idProduct !== baseId ? price(cm) || price(cm, true) : price(cm, true);  // reverse comparte ficha: campos "-holo"
    else p = cm ? (pos(cm.trend) ? price(cm) : v.foil ? price(cm, true) : price(cm)) : v === base ? price(top) : null;
    const t = tcgId(v); return { label: label(v), price: p, tcg: t || (rev || v === base ? t0 : null), rev: rev && (!t || t === t0) };
  }).filter(v => !seen.has(v.label) && seen.add(v.label));
}

/** Identificador de TCGplayer de las cartas a las que TCGdex no se lo pone (tools/build-tcg.mjs): sin él no hay PSA 10. */
const named = (ref, vars) => { const id = ref.lang !== 'ja' && ids[ref.set + '/' + ref.num]; return id ? vars.map(v => v.tcg ? v : { ...v, tcg: id }) : vars; };
/** Aplica las correcciones comprobadas: precio propio con su fecha, o ninguno si el de TCGdex es de otra carta. */
function correct(ref, vars) {
  if (ref.lang === 'ja') return vars; const k = ref.set + '/' + ref.num, f = fixed.p[k]; if (fixed.no.has(k)) return vars.map(v => ({ ...v, price: null })); if (!f) return vars;
  const [idProduct, low, trend, avg1, avg7, avg30] = f.map(pos); return [{ label: 'Normal', tcg: null, ...vars.find(v => !v.rev), price: sold({ low, trend, avg1, avg7, avg30, at: fixed.at, idProduct, fijo: fixed.at }) }];
}
/** Precio del día; si no hay red usa el último guardado y lo marca como `viejo`. EN y ES comparten ficha y precio: se guarda uno solo, para que la carta no valga dos cosas a la vez. */
const asking = new Map(), same = ref => 'precio6-' + (ref.lang === 'ja' ? ref.key : `${ref.set}|${ref.num}`), day = v => v?.find(x => x.price?.at)?.price.at || '';
export function fetchPrice(ref) { const k = same(ref); if (!asking.has(k)) asking.set(k, getPrice(ref, k).finally(() => asking.delete(k))); return asking.get(k); }
async function getPrice(ref, k) {
  const saved = await kvGet(k);
  if (saved && Date.now() - saved.t < 36e5) return { variants: saved.v, t: saved.t };
  try {
    const lang = ref.src || ref.lang, ask = (l, ms) => getJSON(`${API}/${l}/cards/${encodeURIComponent(ref.set)}-${encodeURIComponent(ref.num)}`, ms), at = c => c?.pricing?.cardmarket?.updated || ''; let c = await ask(lang, 9000);
    if (lang !== 'ja' && at(c) && Date.now() - Date.parse(at(c)) > 432e5) { const o = await ask(lang === 'en' ? 'es' : 'en', 4000).catch(() => null); if (at(o) > at(c)) c = o; }   // copia de más de 12 h: la ficha en el otro idioma trae el mismo precio y puede ser la de hoy
    const n = named(ref, correct(ref, variantsOf(c))), t = Date.now(), v = saved && day(saved.v) > day(n) ? saved.v : n;   // TCGdex contesta a veces con la copia de ayer: nunca se vuelve atrás
    kvSet(k, { v, t }); return { variants: v, t };
  } catch (e) { if (saved) return { variants: saved.v, t: saved.t, viejo: true }; if (fixed.p[ref.set + '/' + ref.num] && ref.lang !== 'ja') return { variants: named(ref, correct(ref, [])), t: Date.now() }; throw e; }
}

async function askInvest(path, key) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), 8000);
  try { const r = await fetch('https://www.pokeinvest.io/api/' + path, { headers: { 'X-API-Key': key }, signal: c.signal }); if (r.status === 404) return null; if (!r.ok) throw Object.assign(Error('HTTP ' + r.status), { status: r.status }); return await r.json(); } finally { clearTimeout(t); }
}
/** Ventas reales en PSA 10 y PSA 9 (PokeInvest, clave gratuita de cada cual), las dos en la misma consulta. Sin `usd`: no se ha vendido ninguna. Se guarda una semana para gastar pocas consultas. */
export async function fetchPsa(v, key) {
  if (!v?.tcg) return { usd: null }; const k = `psa-${v.tcg}${v.rev ? '-r' : ''}`, saved = await kvGet(k); if (saved?.nine && Date.now() - saved.t < 6048e5) return saved;   // lo guardado antes de la v28 no traía el PSA 9
  let j = await askInvest('prices/' + v.tcg, key); if (j && v.rev && !/reverse/i.test(j.name)) { const o = (j.other_printings || []).find(x => /reverse/i.test(x.name)); j = o ? await askInvest('prices/' + encodeURIComponent(o.pokeinvest_id), key) : null; }   // la reverse comparte producto con la normal, pero no precio
  const sold = n => { const g = j?.graded?.find(x => x.grader === 'PSA' && String(x.grade) === n); return { usd: pos(g?.median_usd) || pos(g?.newest_sale?.usd), n: g?.sales || 0, days: g?.window_days || 0, last: g?.basis === 'last', date: g?.newest_sale?.date || '' }; };
  const q = j?.population, all = pos(q?.psa_total) || pos(q?.total), pop = all && q.psa_10 >= 0 && q.psa_10 !== null ? { all, ten: +q.psa_10, nine: q.psa_9 >= 0 && q.psa_9 !== null ? +q.psa_9 : null } : null;   // cuántas ha puntuado PSA: viene en la misma respuesta
  const out = { ...sold('10'), nine: sold('9'), pop, id: j ? j.pokeinvest_id || (v.rev ? '' : v.tcg) : '', url: /^https:\/\/www\.pokeinvest\.io\//.test(j?.page_url) ? j.page_url : '', t: Date.now() };
  kvSet(k, out); return out;
}
/** Cuántas copias ha puntuado PSA y cuántas han sacado un 10 y un 9. Gasta otra consulta: se pide solo al abrir el detalle, si la de precios no lo traía todo, y se guarda un mes. */
export async function fetchPop(id, key) {
  const k = 'pop-' + id, saved = await kvGet(k); if (saved && Date.now() - saved.t < 2592e6) return saved;
  const p = (await askInvest('population/' + encodeURIComponent(id), key))?.population, n = x => x > 0 ? +x : 0, out = { all: n(p?.total), ten: n(p?.psa_10), nine: n(p?.psa_9), t: Date.now() }; kvSet(k, out); return out;
}
/** Comprueba la clave con una carta conocida (gasta una consulta). */
export async function testPsa(key) { const r = await fetch('https://www.pokeinvest.io/api/prices/146698', { headers: { 'X-API-Key': key }, signal: AbortSignal.timeout(12000) }); if (!r.ok && r.status !== 404) throw Object.assign(Error('HTTP ' + r.status), { status: r.status }); }

let back;
/** Cartas japonesas sin imagen propia cuya ilustración es la de esta carta inglesa. */
export function jaTwins(set, num) {
  if (!back) { back = new Map(); for (const [js, m] of Object.entries(art)) for (const [n, p] of Object.entries(m)) { const k = p.split('/').slice(-2).join('/'); (back.get(k) || back.set(k, []).get(k)).push([js, n]); } }
  const ix = index.ja; if (!ix) return []; return (back.get(set + '/' + num) || []).map(([js, n]) => { const s = ix.sets.find(x => x.id === js), c = s?.m.get(normNum(n)); return c && cardRef('ja', s, c); }).filter(Boolean);
}
export const byId = (lang, set, num) => { const s = index[lang]?.sets.find(x => x.id === set), c = s?.m.get(normNum(num)); return c ? cardRef(lang, s, c) : lang === 'es' ? (r => r && { ...r, lang: 'es', src: 'en', key: `es|${r.set}|${r.num}` })(byId('en', set, num)) : null; };   // hay sets españoles que TCGdex solo tiene en inglés

const wordsOf = c => new Set([...(c.attacks || []), ...(c.abilities || [])].flatMap(a => [a.name, a.effect]).concat(c.effect, c.trainerType).filter(Boolean).join(' ').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().split(/[^A-Z]+/).filter(w => w.length > 4));
/** Palabras impresas que solo salen en la versión inglesa o solo en la española de una carta. */
export async function langWords(set, num) {
  const k = `txt-${set}|${num}`, saved = await kvGet(k); if (saved) return saved;
  const [en, es] = (await Promise.all(['en', 'es'].map(l => getJSON(`${API}/${l}/cards/${encodeURIComponent(set)}-${encodeURIComponent(num)}`, 9000)))).map(wordsOf), out = { en: [...en].filter(w => !es.has(w)).slice(0, 40), es: [...es].filter(w => !en.has(w)).slice(0, 40) };
  if (out.en.length && out.es.length) kvSet(k, out); return out;
}
