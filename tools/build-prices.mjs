// Precios que TCGdex no tiene o tiene cruzados con otra carta → docs/data/prices.json
// node tools/build-prices.mjs [carpeta de caché]
// Se comprueba cada carta inglesa contra el catálogo público de Cardmarket: el producto debe tener su nombre y sus ataques.
// Si no cuadra, se busca el correcto; si no hay uno solo posible, la carta se queda «sin precio».
import fs from 'fs'; import path from 'path';
const dir = process.argv[2] || '.cache-prices', root = path.dirname(new URL(import.meta.url).pathname) + '/..'; fs.mkdirSync(dir, { recursive: true });
const CM = 'https://downloads.s3.cardmarket.com/productCatalog/', file = (n, f) => { const p = path.join(dir, n); return fs.existsSync(p) && Date.now() - fs.statSync(p).mtimeMs < 72e6 ? JSON.parse(fs.readFileSync(p)) : f().then(d => { fs.writeFileSync(p, JSON.stringify(d)); return d; }); };
const get = u => fetch(u).then(r => { if (!r.ok) throw Error(u + ' ' + r.status); return r.json(); });
const products = (await file('products_singles_6.json', () => get(CM + 'productList/products_singles_6.json'))).products, guide = await file('price_guide_6.json', () => get(CM + 'priceGuide/price_guide_6.json'));
const cards = await file('cards.json', async () => {
  const jobs = JSON.parse(fs.readFileSync(root + '/docs/data/index-en.json')).sets.flatMap(s => s.c.map(c => [s.id, c[0], c[1]])), out = []; let k = 0;
  await Promise.all(Array.from({ length: 24 }, async () => { while (k < jobs.length) { const [s, n, name] = jobs[k++]; let d; for (let a = 0; a < 5 && !d; a++) try { const r = await fetch(`https://api.tcgdex.net/v2/en/cards/${encodeURIComponent(s)}-${encodeURIComponent(n)}`, { signal: AbortSignal.timeout(20000) }); if (r.status === 404) break; if (r.ok) d = await r.json(); } catch { /* otra vez */ }
    if (!d) { console.warn('sin respuesta', s, n); continue; } const l = [d.pricing?.cardmarket, ...(d.variants_detailed || []).map(v => v.pricing?.cardmarket)].filter(Boolean);
    out.push({ s, n, name, mon: d.category === 'Pokemon', ids: [...new Set(l.map(x => x.idProduct))], ok: l.some(x => x.trend || x.low), at: [...(d.attacks || []), ...(d.abilities || [])].map(x => x.name).filter(Boolean) }); } })); return out;
});
const N = s => (s || '').toLowerCase().replace(/é/g, 'e').replace(/♀/g, 'f').replace(/♂/g, 'm').replace(/★/g, 'star').replace(/δ|delta species|\blv\.\s*\w+/g, '').replace(/[^a-z0-9]/g, '');
const core = s => s.replace(/(legend|star|ex|gx|vmax|vstar|v|x)$/, '') || s;
const lev = (a, b) => { let p = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const q = [i]; for (let j = 1; j <= b.length; j++) q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] !== b[j - 1])); p = q; } return 1 - p[b.length] / Math.max(a.length, b.length, 1); };
const G = new Map(guide.priceGuides.map(x => [x.idProduct, x])), P = new Map(), byName = new Map(), priced = id => G.get(id)?.trend || G.get(id)?.low;
for (const p of products) { const [, n, a] = p.name.match(/^(.*?)(?:\s*\[(.*)\])?\s*$/), x = { id: p.idProduct, exp: p.idExpansion, name: p.name, n: N(n.replace(/\(.*?\)/g, '')), at: [...new Set((a || '').split('|').map(N).filter(Boolean))] }; P.set(x.id, x); (byName.get(x.n) || byName.set(x.n, []).get(x.n)).push(x); }
for (const c of cards) { c.k = c.s + '/' + c.n; c.cn = N(c.name); c.a = [...new Set(c.at.map(N))]; }
const overlap = (a, b) => { const i = a.filter(x => b.some(y => x === y || lev(x, y) > .8)).length; return i / (a.length + b.length - i); };
/** ¿El producto que da TCGdex es de verdad esta carta? */
function wrong(c) {
  const p = P.get(c.ids.find(i => P.has(i))); if (!p) return false; const a = core(c.cn), b = core(p.n), other = !a.includes(b) && !b.includes(a) && lev(a, b) < .6;
  if (!c.mon || !c.a.length || !p.at.length || /legend$/.test(p.n)) return other; return !c.a.some(x => p.at.some(y => lev(x, y) >= .7 || x.includes(y) || y.includes(x)));
}
const good = [], todo = []; for (const c of cards) (c.ok && !(c.bad = wrong(c)) ? good : todo).push(c);
const used = new Set(good.flatMap(c => c.ids)), tally = (m, k) => m.set(k, (m.get(k) || 0) + 1), top = m => [...m].sort((a, b) => b[1] - a[1])[0];
const cands = c => (byName.get(c.cn) || []).filter(p => !used.has(p.id) && (!c.mon || (c.a.length || p.at.length ? c.a.length && p.at.length && overlap(c.a, p.at) >= .5 : true)));
const found = new Map(), sets = new Map(); for (const c of todo) (sets.get(c.s) || sets.set(c.s, []).get(c.s)).push(c);
for (const [s, l] of sets) {
  const all = cards.filter(c => c.s === s).length, m = new Map(); let exp;
  if (l.length <= all / 2) { good.filter(c => c.s === s).forEach(c => c.ids.forEach(i => P.has(i) && tally(m, P.get(i).exp))); exp = top(m)?.[0]; }
  else { l.forEach(c => new Set(cands(c).map(p => p.exp)).forEach(e => tally(m, e))); const t = top(m); if (t && t[1] >= l.length * .6) exp = t[0]; }
  for (const c of l) { const k = cands(c).filter(p => p.exp === exp); if (exp && k.length === 1 && priced(k[0].id)) found.set(c.k, k[0].id); }
}
const seen = new Map(); for (const i of found.values()) tally(seen, i); for (const [k, i] of found) if (seen.get(i) > 1) found.delete(k);
// gemelas: mismo nombre y mismos ataques dentro del set (normal y holo o secreta). TCGdex las intercambia o les da a las dos la misma ficha.
const trend = i => G.get(i)?.trend || 0, idOf = c => found.get(c.k) || (c.bad ? 0 : c.ids[0] || 0), num = c => +c.n.replace(/\D/g, ''), hush = new Set(), twins = new Map(); let swapped = 0, split = 0;
for (const c of cards) if (c.mon && !/legend$/.test(c.cn)) { const k = [c.s, c.cn, ...c.a.slice().sort()].join('|'); (twins.get(k) || twins.set(k, []).get(k)).push(c); }
for (const l of twins.values()) {
  if (l.length > 2 && !/p$/.test(l[0].s)) { const same = new Map(); l.forEach(c => idOf(c) && tally(same, idOf(c))); for (const c of l) if (same.get(idOf(c)) > 1) hush.add(c.k); }
  if (l.length !== 2 || /p$/.test(l[0].s) || !idOf(l[0]) || !idOf(l[1])) continue; const [a, b] = l.sort((x, y) => num(x) - num(y)), ia = idOf(a), ib = idOf(b), special = { ecard2: /^H/, ecard3: /^H/, col1: /^SL/ }[a.s];
  const set = (x, y) => { found.set(a.k, x); found.set(b.k, y); };
  if (special) { const h = special.test(a.n) ? a : special.test(b.n) ? b : null, o = h === a ? b : a; if (!h || special.test(o.n)) continue; const cheap = trend(idOf(h)) < trend(idOf(o)); if (ia !== ib) { if (cheap) { set(ib, ia); swapped++; } continue; } }
  if (ia !== ib) continue; const exp = P.get(ia)?.exp, k = (byName.get(a.cn) || []).filter(p => p.exp === exp && p.at.length && overlap(a.a, p.at) >= .99 && priced(p.id)).map(p => p.id).sort((x, y) => trend(x) - trend(y)); if (k.length < 2) continue;
  if (k.length === 2 && special) { const h = special.test(a.n); set(k[h ? 1 : 0], k[h ? 0 : 1]); split++; }          // la holo, la cara
  else if (k.length === 2 && a.s === 'ecard1') { set(k[1], k[0]); split++; }                                         // Expedition: 1-32 holo, después las mismas sin holo
  else if (k.length === 2 && k[0] < k[1]) { set(k[0], k[1]); split++; }                                              // la secreta va detrás en número, en catálogo y en precio
  else { found.delete(a.k); found.delete(b.k); hush.add(a.k).add(b.k); }
}
const r = v => typeof v === 'number' && v > 0 ? v : 0, out = { at: guide.createdAt.slice(0, 10), p: {}, no: [] };
for (const c of cards) { const i = !hush.has(c.k) && found.get(c.k); if (i) { const g = G.get(i); out.p[c.k] = [i, r(g.low), r(g.trend), r(g.avg1), r(g.avg7), r(g.avg30)]; } else if (c.bad || hush.has(c.k)) out.no.push(c.k); }
fs.writeFileSync(root + '/docs/data/prices.json', JSON.stringify(out));
const bad = todo.filter(c => c.bad); console.log(`cartas ${cards.length} · bien ${good.length} · sin precio ${todo.length - bad.length} (recuperadas ${todo.filter(c => !c.bad && found.has(c.k)).length}) · cruzadas ${bad.length} (corregidas ${bad.filter(c => found.has(c.k)).length}, calladas ${bad.filter(c => !found.has(c.k)).length}) · gemelas: ${swapped} intercambiadas, ${split} separadas, ${hush.size} cartas calladas · ${fs.statSync(root + '/docs/data/prices.json').size} bytes`);
if (process.argv[3]) for (const c of bad) console.log(c.k, c.name, '|', P.get(c.ids.find(i => P.has(i))).name.slice(0, 60), G.get(c.ids[0])?.trend, '→', found.has(c.k) ? P.get(found.get(c.k)).name.slice(0, 60) + ' ' + G.get(found.get(c.k)).trend : 'sin precio');
