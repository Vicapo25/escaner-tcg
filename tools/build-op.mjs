// One Piece: catálogo (docs/data/op.json), precios del día (docs/data/op-precios.json) y huellas para el escáner (docs/data/op-art.json y op-art-0.bin).
// node tools/build-op.mjs [--img <carpeta con id.jpg>]   (antes: npm ci --ignore-scripts --prefix tools)
// Cartas e imágenes: catálogo público de TCGplayer (tcgcsv.com, categoría 68). Euros: guía de precios que publica Cardmarket cada noche (juego 18).
// Cardmarket llama igual a todas las versiones de una carta (normal, arte alternativo, manga…): se emparejan por orden de precio dentro del mismo número y set,
// y lo que no cuadra se deja sin precio en euros. Nunca se inventa.
import fs from 'fs'; import { createHash } from 'crypto'; import sharp from 'sharp'; import { SW, SH, BYTES, integral, vec, pack } from '../docs/js/art.js';
const D = new URL('../docs/data/', import.meta.url), W = (f, x) => fs.writeFileSync(new URL(f, D), x), R = f => { try { return JSON.parse(fs.readFileSync(new URL(f, D))); } catch { return null; } };
const at = process.argv.indexOf('--img'), local = at > 0 ? process.argv[at + 1] : '', wait = ms => new Promise(r => setTimeout(r, ms)), CSV = 'https://tcgcsv.com/tcgplayer/68', CM = 'https://downloads.s3.cardmarket.com/productCatalog';
async function get(u, kind = 'json') { for (let t = 0; ; t++) try { const r = await fetch(u, { headers: { 'user-agent': 'card-index/1.0' }, signal: AbortSignal.timeout(40000) }); if ((r.status === 403 || r.status === 404) && kind !== 'json') return null; if (!r.ok) throw Error('HTTP ' + r.status); return await r[kind](); } catch (e) { if (t > 3) throw Error(u + ' ' + e.message); await wait(600 * 2 ** t); } }
const pool = async (list, n, f) => { let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < list.length) await f(list[i++]); })); };
const med = l => { const s = [...l].sort((a, b) => a - b); return s[s.length >> 1]; }, days = (a, b) => (Date.parse(a) - Date.parse(b)) / 864e5, r3 = x => x == null ? 0 : +x.toPrecision(x < 1 ? 2 : 4);

/* ---------- 1. catálogo ---------- */
const VAR = [[/\bmanga\b/i, 'Manga'], [/wanted poster/i, 'Cartel de Se busca'], [/\bSP\b/, 'SP'], [/red super alternate/i, 'Super alternativa roja'], [/super alternate/i, 'Super alternativa'], [/\bgold\b/i, 'Dorada'], [/\bsilver\b/i, 'Plateada'], [/alternate art|parallel/i, 'Arte alternativo'], [/full art/i, 'Arte completo'], [/box topper/i, 'Box Topper'], [/jolly roger foil/i, 'Foil Jolly Roger'], [/textured foil/i, 'Foil con textura'], [/reprint/i, 'Reimpresión'], [/pre-?release|release event/i, 'Presentación'], [/winner/i, 'Ganador'], [/judge/i, 'Juez'], [/championship|regional|treasure cup|tournament/i, 'Torneo'], [/anniversary/i, 'Aniversario'], [/dash pack/i, 'Dash Pack']];
/** «Monkey.D.Luffy (119) (Alternate Art) (Manga)» → nombre limpio y versión en castellano. */
function named(full, num, group) {
  const tags = [...full.matchAll(/\(([^()]*)\)|\[([^\]]*)\]/g)].map(m => (m[1] ?? m[2]).trim()).filter(t => t !== num && !/^\d{1,3}$/.test(t)), name = full.replace(/\s*[([][^()[\]]*[)\]]/g, '').replace(new RegExp(`\\s*-?\\s*${num}\\s*$`), '').trim();
  const l = new Set(); for (const t of tags) { const h = VAR.filter(([r]) => r.test(t)).map(x => x[1]); if (h.length) h.forEach(x => l.add(x)); else if (num) l.add(t); } if (/release event|PRE$|super pre/i.test(group)) l.add('Presentación'); if (l.has('Manga')) l.delete('Arte alternativo');
  return [name || full, [...l].join(' · ')];
}
const groups = (await get(CSV + '/groups')).results, sets = []; if (groups.length < 85) throw Error('TCGplayer solo da ' + groups.length + ' grupos');
await pool(groups, 5, async g => {
  const [P, Q] = await Promise.all(['products', 'prices'].map(k => get(`${CSV}/${g.groupId}/${k}`))), usd = {}; for (const q of Q.results) { const v = q.marketPrice ?? q.midPrice ?? q.lowPrice; if (v > 0) usd[q.productId] = Math.min(usd[q.productId] ?? 1e9, v); }
  const c = P.results.map(p => ({ p, e: Object.fromEntries((p.extendedData || []).map(e => [e.name, e.value])) })).filter(({ p, e }) => e.Number || e.Rarity === 'DON!!').map(({ p, e }) => { const num = (e.Number || 'DON!!').trim(), [name, v] = named(p.name, num, g.name); return { id: p.productId, num, name, v, r: e.Rarity === 'None' ? '' : e.Rarity || '', k: e.Color || '', usd: usd[p.productId] || 0 }; });
  if (c.length) sets.push({ id: g.abbreviation || String(g.groupId), n: g.name.replace(/^[A-Z]+-?\d*(-[A-Z]+\d+)?:\s*/, ''), d: g.publishedOn.slice(0, 10), c });
});
const ids = new Set(); for (const s of sets) { if (ids.has(s.id)) s.id += '-' + s.d; ids.add(s.id); s.c.sort((a, b) => a.num.localeCompare(b.num) || a.usd - b.usd || a.id - b.id); }
sets.sort((a, b) => b.d.localeCompare(a.d) || a.id.localeCompare(b.id)); const total = sets.reduce((n, s) => n + s.c.length, 0), had = R('op.json')?.sets.reduce((n, s) => n + (/-JP$/.test(s.id) ? 0 : s.c.length), 0) || 0; if (total < had * .98) throw Error(`Ahora salen ${total} cartas y había ${had}`);

/* ---------- 2. euros ---------- */
const [prod, guide] = await Promise.all([get(CM + '/productList/products_singles_18.json'), get(CM + '/priceGuide/price_guide_18.json')]), G = new Map(guide.priceGuides.map(g => [g.idProduct, g])), ok = n => n > 0 ? n : null;
/** Lo que se paga: la cifra central entre la tendencia y las medias de 7 y 30 días. */
const eur = id => { const g = G.get(id); if (!g) return null; const v = [g.trend, g.avg7, g.avg30].filter(ok); return v.length ? med(v) : null; };
const X = new Map(); for (const p of prod.products) { const n = p.name.match(/\(((?:[A-Z]+\d*|P)-\d{3})\)/)?.[1]; let x = X.get(p.idExpansion); if (!x) X.set(p.idExpansion, x = { id: p.idExpansion, d: '9', by: new Map() }); if (p.dateAdded < x.d) x.d = p.dateAdded; if (n) (x.by.get(n) || x.by.set(n, []).get(n)).push(p.idProduct); else if (/^DON!!/.test(p.name)) (x.don ??= []).push([p.idProduct, p.name.match(/\((.*)\)/)?.[1] || '']); }
/** Empareja las versiones de cada número por orden de precio y mide si las dos listas cuentan lo mismo. */
function pair(by, x) { const out = []; for (const [n, l] of by) { const a = l.filter(c => c.usd).sort((p, q) => p.usd - q.usd), all = x.by.get(n) || [], b = all.filter(eur).sort((p, q) => eur(p) - eur(q)); if (a.length && a.length === b.length && all.length === l.length) a.forEach((c, i) => out.push([c, b[i], Math.log(eur(b[i]) / c.usd)])); } if (!out.length) return null; const m = med(out.map(o => o[2])); return { x, out, m, mad: med(out.map(o => Math.abs(o[2] - m))), odd: out.filter(o => Math.abs(o[2] - m) > 1.1).length }; }
const west = new Map(), used = new Set(), numbers = s => { const by = new Map(); for (const c of s.c) if (c.num !== 'DON!!') (by.get(c.num) || by.set(c.num, []).get(c.num)).push(c); return by; };
for (const s of sets) {
  if (s.id === 'OP-PR') continue; const by = numbers(s), L = [...X.values()].filter(x => { let i = 0; for (const n of x.by.keys()) i += by.has(n); return i / (x.by.size + by.size - i) > .5; }).map(x => pair(by, x)).filter(p => p && Math.exp(p.m) > .28 && Math.exp(p.m) < 3.2), near = L.filter(p => { const d = days(p.x.d.slice(0, 10), s.d); return d > -40 && d < 31; });
  const best = (near.length ? near : L).sort((a, b) => a.mad + a.odd / a.out.length * 2 - b.mad - b.odd / b.out.length * 2)[0]; if (best) { west.set(s.id, best); used.add(best.x.id); }
}
const e = {}, j = {}, u = {}, row = id => { const g = G.get(id), m = eur(id), t = ok(g.trend) ? g.trend : m, odd = Math.max(m, t) >= 1 && Math.max(m / t, t / m) > 1.5; return [r3(odd ? m : t), r3(ok(g.low)), r3(ok(g.avg7)), r3(ok(g.avg30)), id, r3(ok(g.avg1)), ...odd ? [r3(t)] : []]; }; let far = 0;
for (const s of sets) {
  const by = numbers(s), w = west.get(s.id); for (const c of s.c) if (c.usd) u[c.id] = r3(c.usd);
  if (w) for (const [c, id, q] of w.out) if (Math.abs(q - w.m) < 1.7 || eur(id) < .35 && c.usd < .35) e[c.id] = row(id); else far++;
  // edición japonesa: el set gemelo de Cardmarket que contiene esas mismas cartas y no es ninguna de las inglesas
  if (/ (RE|PRE|ANN)$|^OP-(PR|DD|RP)$/.test(s.id)) continue; const J = [...X.values()].filter(x => !used.has(x.id) && x.by.size >= 9 && [...x.by.keys()].filter(n => by.has(n)).length / x.by.size > .9).sort((a, b) => b.by.size - a.by.size);
  for (const [n, l] of by) { const x = J.find(x => x.by.has(n)); if (!x) continue; const q = pair(new Map([[n, l]]), x), m = x.fit ??= pair(by, x)?.m ?? 0; if (q) for (const [c, id, r] of q.out) if (Math.abs(r - m) < 2.3 || eur(id) < .35) j[c.id] = row(id); }
  if (w) dons(s, [w.x], e); dons(s, J, j);
}
/* Sets japoneses que lo anterior deja sin ningún precio (docs/data/op-ja.json): EB04, que en inglés va repartido entre dos, y los mazos pequeños. Mismo criterio, con la lista de cartas japonesa. */
{ const C = new Map(sets.flatMap(s => s.c.map(c => [c.id, c]))); for (const s of R('op-ja.json')?.sets || []) {
  const c = s.c.map(id => C.get(id)).filter(Boolean); if (c.some(x => j[x.id])) continue; const by = numbers({ c }), taken = new Set(Object.values(j).map(r => r[4]));
  const x = [...X.values()].filter(x => !used.has(x.id) && x.by.size >= 5 && x.by.size > by.size * .7 && [...x.by.keys()].filter(n => by.has(n)).length / x.by.size > .85 && [...x.by.values()].flat().length < c.length * 1.3 && ![...x.by.values()].flat().some(p => taken.has(p))).sort((a, b) => b.by.size - a.by.size)[0], q = x && pair(by, x);
  if (q) for (const [k, id, r] of q.out) if (Math.abs(r - q.m) < 2.3 || eur(id) < .35) j[k.id] = row(id);
} }
/** Las DON!! no llevan número: valen las del mismo set de Cardmarket cuando no hay duda. Una sola, la corriente; si hay corriente y dorada, por orden de precio; con personaje en el nombre, por él. */
function dons(s, L, to) {
  const M = L.flatMap(x => x.don || []).filter(p => eur(p[0])), T = s.c.filter(c => c.num === 'DON!!' && c.usd && !/Pack Set|Card Pack/.test(c.v)); if (!M.length || !T.length) return;
  const gold = c => /Dorada|Foil/.test(c.v), bare = t => t.toLowerCase().replace(/monkey|gol\.?|[^a-z0-9]|captain/g, ''), put = (l, m) => { const a = l.filter(c => !gold(c)), b = l.filter(gold); m = m.map(p => p[0]).sort((p, q) => eur(p) - eur(q)); if (a.length !== 1 || b.length > 1) return; for (const [c, id] of [[a[0], m[0]], m.length > 1 && m.length < 4 && b[0] && [b[0], m.at(-1)]].filter(Boolean)) if (Math.abs(Math.log(eur(id) / c.usd)) < 2.3) to[c.id] = row(id); else far++; };
  const tag = new Map(); for (const p of M) { const k = bare(p[1].split(' - ')[1] || ''); (tag.get(k) || tag.set(k, []).get(k)).push(p); } if (tag.size === 1 && tag.has('')) return put(T, M); for (const [k, m] of tag) if (k) put(T.filter(c => bare(c.v.split(' · ')[0]) === k), m);
}
/* ---------- 2b. promos japonesas ---------- */
// TCGplayer solo cataloga la edición inglesa. Las promos japonesas salen de Cardmarket: una ficha por cada versión que allí se vende, con su mismo orden (V.1, V.2…).
// La lista oficial japonesa (packs 550901 y 550801, tomada de punk-records) dice qué fotos existen: si hay tantas como versiones, van una a una; si no, la foto es orientativa.
const JA = [[5511, 'P-JP', 'Promos japonesas'], [5510, 'PR-JP', 'Promos japonesas de otras colecciones']], NOTE = { 804768: 'Caja MONSTERS (guía y DVD)', 804825: 'Best Selection Vol. 3', 870417: 'Edición Asia (lleva «For Asia» impreso)', 847921: 'ONE PIECE DAY’25', 902504: 'Promo de 2026, sin confirmar cuál', 928349: 'Pack de la revista V Jump (oct. 2026)', 928350: 'Pack de la revista V Jump (oct. 2026)', 928351: 'Pack de la revista V Jump (oct. 2026)' };
const official = new Map(); for (const k of ['550901', '550801']) { const l = await get(`https://raw.githubusercontent.com/buhbbl/punk-records/main/japanese/data/${k}.json`).catch(e => (console.log('sin lista oficial japonesa:', e.message), [])); for (const c of Array.isArray(l) ? l : Object.values(l)) { const n = c.id.split('_')[0]; (official.get(n) || official.set(n, []).get(n)).push(c.id); } }
const twins = new Map(); for (const s of sets) for (const c of s.c) if (c.usd && (!twins.has(c.num) || s.id === 'OP-PR' && c.num.startsWith('P-'))) twins.set(c.num, c); const before = R('op.json');
if (official.size < 200 && before) for (const s of before.sets.filter(s => JA.some(x => x[1] === s.id))) sets.push({ ...s, ja: true, c: s.c.map(c => ({ id: c[0], num: c[1], name: c[2], v: c[3], r: c[4], k: c[5], more: c.slice(6) })) });
else for (const [ex, id, n] of JA) {
  const L = prod.products.filter(p => p.idExpansion === ex).sort((a, b) => a.idProduct - b.idProduct), by = new Map(), c = []; for (const p of L) { const m = p.name.match(/^(.*?)\s*\(((?:[A-Z]+\d*|P)-\d{3})\)/); if (m) (by.get(m[2]) || by.set(m[2], []).get(m[2])).push([p.idProduct, m[1].replace(/""/g, '"'), p.dateAdded.slice(0, 7)]); }
  for (const [num, l] of by) { const f = (official.get(num) || []).sort((a, b) => a.length - b.length || a.localeCompare(b)), t = twins.get(num); l.forEach(([p, name, alta], i) => { const same = f.length === l.length; c.push({ id: 'c' + p, num, name, v: NOTE[p] || (l.length > 1 ? `Versión ${i + 1} de ${l.length}` : ''), r: 'PR', k: t?.k || '', more: [(same ? f[i] : f[i] || f[0]) || '', t?.id || 0, same || l.length === 1 || NOTE[p] ? 0 : 1, null, alta] }); }); }
  if (c.length) sets.push({ id, n, d: L.at(-1).dateAdded.slice(0, 10), ja: true, c: c.sort((a, b) => a.num.localeCompare(b.num) || a.id.localeCompare(b.id)) });
}
/** Se venden pocas y la «Tendencia» da bandazos: vale la cifra central de todo lo que publica Cardmarket. */
for (const s of sets) if (s.ja) for (const c of s.c) { const g = G.get(+String(c.id).slice(1)); if (!g) continue; const l = [g.trend, g.avg, g.avg1, g.avg7, g.avg30].filter(ok); if (!l.length && !ok(g.low)) continue; const m = l.length ? med(l) : g.low, t = ok(g.trend) || m; j[c.id] = [r3(m), r3(ok(g.low)), r3(ok(g.avg7)), r3(ok(g.avg30)), g.idProduct, r3(ok(g.avg1)), ...Math.max(m / t, t / m) > 1.15 && m >= 1 ? [r3(t)] : []]; }
sets.sort((a, b) => b.d.localeCompare(a.d) || a.id.localeCompare(b.id));

const rate = R('prices.json')?.usd || 0, ne = Object.keys(e).length, prev = R('op-precios.json'); if (prev && ne < Object.keys(prev.e).length * .9) throw Error(`Solo ${ne} precios en euros y había ${Object.keys(prev.e).length}`);
const lim = R('op.json')?.lim || {}, catalog = () => W('op.json', JSON.stringify({ v: 1, lim, sets: sets.map(s => ({ id: s.id, n: s.n, d: s.d, c: s.c.map(c => [c.id, c.num, c.name, c.v, c.r, c.k, ...c.more || []]) })) })); catalog(); W('op-precios.json', JSON.stringify({ at: guide.createdAt, usd: rate, e, j, u }));

/* ---------- 3. huellas ---------- */
const old = R('op-art.json'), prints = new Map(); if (old) { const b = fs.readFileSync(new URL('op-art-0.bin', D)); let i = 0; for (const [, , l] of old.sets) for (const n of l) prints.set(n, b.subarray(i * BYTES, ++i * BYTES)); }
// la japonesa comparte dibujo con la inglesa: el escáner la reconoce por ella y luego ofrece las dos
const FJ = R('op-fotos.json') || {}, own = f => f && !/^[~=!]/.test(f), url = id => id[0] !== 'c' ? `https://tcgplayer-cdn.tcgplayer.com/product/${id}_200w.jpg` : FJ[id].startsWith('http') ? FJ[id] + '240.jpg' : `https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/one-piece/${FJ[id]}_JP.webp`;
/* Cuando TCGplayer no tiene la foto contesta con un error o con un cartel apaisado, «Image Coming Soon». El cartel no es la carta, y con esa huella cualquier cosa clara (un portátil) pasaba por ella.
   Esas cartas quedan en op.json, `lim`: { id: ruta de su foto en Limitless }, «~ruta» si puede ser de otra versión o «» si no hay. Cada día se mira si ya tienen la suya. */
{ const same = new Map(); for (const [id, p] of prints) { const k = p.toString('latin1'); (same.get(k) || same.set(k, []).get(k)).push(id); } for (const l of same.values()) if (l.length > 3) l.forEach(id => prints.delete(id)); }
const LIMEN = f => `https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/one-piece/${f}_EN.webp`, card = new Map(sets.flatMap(s => s.c.map(c => [String(c.id), [s, c]]))), sign = async b => { const m = await sharp(b).metadata(); return m.width > m.height; };
await pool(Object.keys(lim), 6, async id => { if (!card.has(id)) return delete lim[id]; const b = await get(url(id), 'arrayBuffer').catch(() => null); if (b && !await sign(Buffer.from(b)).catch(() => true)) { delete lim[id]; prints.delete(id); } });
/** La foto con la que se hace la huella; null si no hay ninguna que sea suya. */
async function photo(id) {
  const b = await get(url(id), 'arrayBuffer'), own = b && Buffer.from(b); if (id[0] === 'c' || own && !await sign(own)) return own;
  const [s, c] = card.get(id); if (c.num === 'DON!!') { lim[id] = ''; return null; } const f = `${c.num.split('-')[0]}/${c.num}`; const p = await get(LIMEN(f), 'arrayBuffer').catch(() => null), mine = !c.v && !/PR$|RP$/.test(s.id); lim[id] = p ? (mine ? '' : '~') + f : ''; return p && mine ? Buffer.from(p) : null;
}
const all = sets.filter(s => !s.ja).flatMap(s => s.c.map(c => [s.id, String(c.id)])).concat(sets.filter(s => s.ja).flatMap(s => s.c.filter(c => own(FJ[c.id])).map(c => [s.id, c.id])))   // y las promos japonesas con foto suya, que a veces llevan otro dibujo
  , miss = all.filter(x => !prints.has(x[1]) && !/^(~|$)/.test(lim[x[1]] ?? 'x')); let made = 0;
/** Algunas fotos de DON!! traen la carta pequeña sobre un fondo blanco: se recorta. */
const tight = async b => { const m = await sharp(b).metadata(), t = await sharp(b).trim({ background: '#fff', threshold: 25 }).toBuffer({ resolveWithObject: true }).catch(() => null); return t && t.info.width < m.width * .85 && t.info.height < m.height * .95 && Math.abs(t.info.width / t.info.height - 63 / 88) < .05 ? t.data : b; };
await pool(miss, 8, async ([, id]) => { const f = `${local}/${id}.jpg`, b = local && fs.existsSync(f) ? fs.readFileSync(f) : await photo(id); if (!b) return; try { const { data } = await sharp(card.get(id)?.[1].num === 'DON!!' ? await tight(b) : b).ensureAlpha().resize(SW, SH, { fit: 'fill' }).raw().toBuffer({ resolveWithObject: true }); prints.set(id, Buffer.from(pack(vec(integral(data))))); made++; } catch { /* sin foto todavía */ } });
/* cada promo japonesa sabe qué inglesas llevan su mismo dibujo (el número no basta: la Koala OP05-006 tiene cuatro). Si no se sabe su dibujo, no se dice nada */
{ const F = new Map(), un = id => { let v = id ? F.get(id) : null; if (v === undefined) { const b = prints.get(id); v = b ? new Float32Array(BYTES * 2) : null; if (b) { for (let k = 0; k < BYTES; k++) { v[k * 2] = (b[k] >> 4) - 8; v[k * 2 + 1] = (b[k] & 15) - 8; } const q = Math.hypot(...v) || 1; v = v.map(a => a / q); } F.set(id, v); } return v; }, by = new Map(); for (const s of sets) if (!s.ja) for (const c of s.c) (by.get(c.num) || by.set(c.num, []).get(c.num)).push(String(c.id));
  for (const s of sets) if (s.ja) for (const c of s.c) { const f = FJ[c.id] || '', v = un(own(f) ? c.id : f[0] === '=' ? f.slice(1) : ''); c.more = [...(c.more || []).slice(0, 3), null, c.more?.[4] || '']; if (f[0] === '!') c.more[3] = []; if (!v) continue; const l = (by.get(c.num) || []).map(id => { const w = un(id); let d = 0; if (w) for (let k = 0; k < v.length; k++) d += v[k] * w[k]; return [d, id]; }).filter(x => x[0] > .72).sort((a, b) => b[0] - a[0]); c.more[3] = l.map(x => +x[1]); if (l.length) c.more[1] = +l[0][1]; } }
catalog(); const bin = [], meta = []; for (const [s, id] of all) { const p = prints.get(id); if (!p) continue; bin.push(p); const l = meta.at(-1); l?.[1] === s ? l[2].push(id) : meta.push(['op', s, [id]]); }
{ const { data } = await sharp(fs.readFileSync(new URL('dorso-op.webp', D))).ensureAlpha().resize(SW, SH, { fit: 'fill' }).raw().toBuffer({ resolveWithObject: true }); bin.push(Buffer.from(pack(vec(integral(data))))); meta.push(['dorso', 'op', ['']]); }
const B = Buffer.concat(bin); if (!old?.v || createHash('sha1').update(B).digest('hex').slice(0, 10) !== old.v) { W('op-art-0.bin', B); W('op-art.json', JSON.stringify({ v: createHash('sha1').update(B).digest('hex').slice(0, 10), parts: 1, sets: meta })); }   // v va en la dirección del .bin: así el móvil nunca mezcla uno viejo con uno nuevo
console.log(`One Piece: ${total} cartas en ${sets.length} sets · euros: ${ne} inglesas y ${Object.keys(j).length} japonesas (${far} descartadas por no cuadrar) · solo dólares: ${Object.keys(u).filter(k => !e[k]).length} · sin precio: ${total - new Set([...Object.keys(u), ...Object.keys(e)]).size} · huellas: ${bin.length} (${made} nuevas) · sin foto en TCGplayer: ${Object.keys(lim).length}`);
