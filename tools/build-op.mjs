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
sets.sort((a, b) => b.d.localeCompare(a.d) || a.id.localeCompare(b.id)); const total = sets.reduce((n, s) => n + s.c.length, 0), had = R('op.json')?.sets.reduce((n, s) => n + s.c.length, 0) || 0; if (total < had * .98) throw Error(`Ahora salen ${total} cartas y había ${had}`);

/* ---------- 2. euros ---------- */
const [prod, guide] = await Promise.all([get(CM + '/productList/products_singles_18.json'), get(CM + '/priceGuide/price_guide_18.json')]), G = new Map(guide.priceGuides.map(g => [g.idProduct, g])), ok = n => n > 0 ? n : null;
/** Lo que se paga: la cifra central entre la tendencia y las medias de 7 y 30 días. */
const eur = id => { const g = G.get(id); if (!g) return null; const v = [g.trend, g.avg7, g.avg30].filter(ok); return v.length ? med(v) : null; };
const X = new Map(); for (const p of prod.products) { const n = p.name.match(/\(((?:[A-Z]+\d*|P)-\d{3})\)/)?.[1]; let x = X.get(p.idExpansion); if (!x) X.set(p.idExpansion, x = { id: p.idExpansion, d: '9', by: new Map() }); if (p.dateAdded < x.d) x.d = p.dateAdded; if (n) (x.by.get(n) || x.by.set(n, []).get(n)).push(p.idProduct); }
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
}
const rate = R('prices.json')?.usd || 0, ne = Object.keys(e).length, prev = R('op-precios.json'); if (prev && ne < Object.keys(prev.e).length * .9) throw Error(`Solo ${ne} precios en euros y había ${Object.keys(prev.e).length}`);
W('op.json', JSON.stringify({ v: 1, sets: sets.map(s => ({ id: s.id, n: s.n, d: s.d, c: s.c.map(c => [c.id, c.num, c.name, c.v, c.r, c.k]) })) })); W('op-precios.json', JSON.stringify({ at: guide.createdAt, usd: rate, e, j, u }));

/* ---------- 3. huellas ---------- */
const old = R('op-art.json'), prints = new Map(); if (old) { const b = fs.readFileSync(new URL('op-art-0.bin', D)); let i = 0; for (const [, , l] of old.sets) for (const n of l) prints.set(n, b.subarray(i * BYTES, ++i * BYTES)); }
const all = sets.flatMap(s => s.c.filter(c => c.num !== 'DON!!').map(c => [s.id, String(c.id)])), miss = all.filter(x => !prints.has(x[1])); let made = 0;
await pool(miss, 8, async ([, id]) => { const f = `${local}/${id}.jpg`, b = local && fs.existsSync(f) ? fs.readFileSync(f) : await get(`https://tcgplayer-cdn.tcgplayer.com/product/${id}_200w.jpg`, 'arrayBuffer'); if (!b) return; try { const { data } = await sharp(Buffer.from(b)).ensureAlpha().resize(SW, SH, { fit: 'fill' }).raw().toBuffer({ resolveWithObject: true }); prints.set(id, Buffer.from(pack(vec(integral(data))))); made++; } catch { /* sin foto todavía */ } });
const bin = [], meta = []; for (const [s, id] of all) { const p = prints.get(id); if (!p) continue; bin.push(p); const l = meta.at(-1); l?.[1] === s ? l[2].push(id) : meta.push(['op', s, [id]]); }
if (made || !old?.v) { const B = Buffer.concat(bin); W('op-art-0.bin', B); W('op-art.json', JSON.stringify({ v: createHash('sha1').update(B).digest('hex').slice(0, 10), parts: 1, sets: meta })); }   // v va en la dirección del .bin: así el móvil nunca mezcla uno viejo con uno nuevo
console.log(`One Piece: ${total} cartas en ${sets.length} sets · euros: ${ne} inglesas y ${Object.keys(j).length} japonesas (${far} descartadas por no cuadrar) · solo dólares: ${Object.keys(u).filter(k => !e[k]).length} · sin precio: ${total - new Set([...Object.keys(u), ...Object.keys(e)]).size} · huellas: ${bin.length} (${made} nuevas)`);
