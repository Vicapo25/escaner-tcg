// Colecciones nuevas, sin tocar los ficheros grandes: lo que falte en index-*.json y art-*.bin va en docs/data/nuevas.json.
// node tools/refresh-cards.mjs [--todo]   (antes: npm ci --ignore-scripts --prefix tools)
// Cada día mira los sets recientes o que han crecido; los lunes, o con --todo, los repasa todos por si han aparecido fotos que no había.
import fs from 'fs'; import sharp from 'sharp'; import { SW, SH, BYTES, integral, vec, pack } from '../docs/js/art.js'; import { url } from './fotos.mjs';
const D = new URL('../docs/data/', import.meta.url), file = new URL('nuevas.json', D), J = f => JSON.parse(fs.readFileSync(new URL(f, D))), API = 'https://api.tcgdex.net/v2', LANGS = ['en', 'es', 'ja'];
const old = fs.existsSync(file) ? J('nuevas.json') : { sets: {}, skip: {}, ids: [], bin: '' }, today = new Date().toISOString().slice(0, 10), todo = process.argv.includes('--todo') || new Date().getUTCDay() === 1 || !old.at;
const since = new Date(Date.now() - 240 * 864e5).toISOString().slice(0, 10), wait = ms => new Promise(r => setTimeout(r, ms));
async function get(u, kind = 'json') {                        // null = no existe; si el servidor falla varias veces, se para todo sin guardar nada
  for (let t = 0; ; t++) try { const r = await fetch(u, { headers: { 'user-agent': 'card-index/1.0' }, signal: AbortSignal.timeout(30000) }); if (r.status === 404 || (r.status === 403 && kind !== 'json')) return null; if (!r.ok) throw Error('HTTP ' + r.status); return await r[kind](); } catch (e) { if (t > 3) throw Error(u + ' ' + e.message); await wait(600 * 2 ** t); }
}
const pool = async (list, n, f) => { let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < list.length) await f(list[i++]); })); };

/* ---------- 1. listas de cartas ---------- */
const out = { v: 1, at: today, sets: {}, skip: {}, twin: {}, ids: [], bin: '' }, all = {}, say = [];
const shape = (s, t) => { const img = s.cards.find(c => c.image)?.image; return { id: s.id, n: s.name, a: s.abbreviation?.official || '', o: s.cardCount?.official || 0, t, d: s.releaseDate || '', i: img ? img.slice(0, img.lastIndexOf('/')) : '', c: s.cards.map(c => c.image || !img ? [c.localId, c.name] : [c.localId, c.name, 0]) }; };
for (const l of LANGS) {
  const base = J(`index-${l}.json`), B = new Map(base.sets.map(s => [s.id, s])), known = new Map([...B, ...(old.sets[l] || []).map(s => [s.id, s])]), skip = new Map([...base.skip, ...(old.skip[l] || [])]), list = await get(`${API}/${l}/sets`);
  if (!(list?.length >= known.size)) throw Error(`TCGdex da ${list?.length} sets en ${l} y ya había ${known.size}`);
  await pool(list.filter(s => { const k = known.get(s.id); return todo || (k ? k.t !== s.cardCount.total || k.d >= since : skip.get(s.id) !== s.cardCount.total); }), 8, async s => {
    const f = await get(`${API}/${l}/sets/${encodeURIComponent(s.id)}`), k = known.get(s.id); if (!f?.cards?.length || f.serie?.id === 'tcgp') { if (!k) skip.set(s.id, s.cardCount.total); return; }
    const n = shape(f, s.cardCount.total); if (k && n.c.length < k.c.length) return say.push(`${l}/${s.id}: ahora trae ${n.c.length} cartas y había ${k.c.length}; se deja como estaba`);
    if (!k) say.push(`${l}/${s.id} ${n.n}: set nuevo, ${n.c.length} cartas`); else if (n.c.length > k.c.length) say.push(`${l}/${s.id} ${n.n}: ${n.c.length - k.c.length} cartas más`); known.set(s.id, n); skip.delete(s.id);
  });
  const S = s => JSON.stringify([s.id, s.n, s.a, s.o, s.t, s.d, s.i, s.c]); out.sets[l] = [...known.values()].filter(s => !B.has(s.id) || S(s) !== S(B.get(s.id))).sort((a, b) => b.d.localeCompare(a.d) || a.id.localeCompare(b.id));
  const was = new Map(base.skip); out.skip[l] = [...skip].filter(([k, v]) => was.get(k) !== v); all[l] = known;
}

/* ---------- 2. huellas de las cartas que no la tienen ---------- */
const big = J('art.json'), pos = new Map(big.sets.flatMap(([l, s, ns]) => ns.map(n => `${l}/${s}/${n}`)).map((k, i) => [k, i])), mas = J('mas-art.json').sets.flatMap(([l, s, ns]) => ns.map(n => `${l}/${s}/${n}`)), have = new Set([...pos.keys(), ...mas]), fotos = J('fotos.json').s, whole = Buffer.concat(Array.from({ length: big.parts }, (_, k) => fs.readFileSync(new URL(`art-${k}.bin`, D)))), bankAt = i => whole.subarray(i * BYTES, i * BYTES + BYTES);
const known = J('art-ja.json'), twin = {}, link = structuredClone(old.twin || {}), prints = new Map(), bin = Buffer.from(old.bin, 'base64'); let o = 0;
for (const m of [known, link]) for (const s in m) twin[s] = { ...twin[s], ...m[s] };
for (const [l, s, ns] of old.ids) for (const n of ns) { const k = `${l}/${s}/${n}`; if (!have.has(k)) prints.set(k, bin.subarray(o, o + BYTES)); o += BYTES; }
const print = async u => { const b = u && await get(u, 'arrayBuffer'); if (!b) return null; try { const { data } = await sharp(Buffer.from(b)).ensureAlpha().resize(SW, SH, { fit: 'fill' }).raw().toBuffer({ resolveWithObject: true }); return Buffer.from(pack(vec(integral(data)))); } catch { return null; } };
const open = p => { const v = new Float32Array(BYTES * 2); for (let i = 0; i < BYTES; i++) { v[i * 2] = (p[i] >> 4) - 8; v[i * 2 + 1] = (p[i] & 15) - 8; } return v; }, alike = (p, q) => { const a = open(p), b = open(q); let x = 0, y = 0, z = 0; for (let i = 0; i < a.length; i++) { x += a[i] * b[i]; y += a[i] * a[i]; z += b[i] * b[i]; } return x / Math.sqrt(y * z || 1); };
const name = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s*[([].*$/, '').replace(/ -\s?.*$/, '').replace(/^basic /, '').replace(/[^a-z0-9]/g, ''), num = s => String(s).split('/')[0].toUpperCase().replace(/^[A-Z]*?0*(\d+[A-Z]?)$/, '$1');
const groups = {}, shop = async (l, s) => {                   // catálogo público de TCGplayer (tcgcsv.com): 3 = inglés, 85 = japonés
  const cat = l === 'ja' ? 85 : 3, G = groups[l] ??= (await get(`https://tcgcsv.com/tcgplayer/${cat}/groups`)).results, id = s.id.toLowerCase(), hit = G.filter(g => l === 'ja' ? g.name.split(/:| Promotional/)[0].trim().toLowerCase() === id : name(g.name.replace(/^[^:]*:/, '')) === name(s.n) || (s.a && g.abbreviation === s.a)); if (hit.length !== 1) return null;
  return (await get(`https://tcgcsv.com/tcgplayer/${cat}/${hit[0].groupId}/products`)).results.map(p => ({ name: p.name, img: p.imageUrl, no: p.extendedData?.find(e => e.name === 'Number')?.value })).filter(p => p.img && p.no).sort((a, b) => a.name.length - b.name.length);
};
const left = [], added = [];
await pool([...all.en.values()].map(s => ['en', s]).concat([...all.ja.values()].map(s => ['ja', s])), 4, async ([l, s]) => {
  const miss = s.c.filter(c => { const k = `${l}/${s.id}/${c[0]}`; return !have.has(k) && !prints.has(k) && !(l === 'ja' && twin[s.id]?.[c[0]]); }); if (!miss.length || !(todo || s.d >= since)) return;
  const got = new Map(), take = async (c, u, src) => { const p = !got.has(c[0]) && await print(u); if (p) got.set(c[0], { p, name: c[1], src }); }, rest = () => miss.filter(c => !got.has(c[0]));
  if (s.i) await pool(miss.filter(c => c[2] !== 0), 6, c => take(c, `${s.i}/${c[0]}/low.webp`, 'propia'));
  if (l === 'en') for (const x of ['es', 'de', 'fr', 'it', 'pt']) { if (!rest().length) break; const j = await get(`${API}/${x}/sets/${encodeURIComponent(s.id)}`), m = new Map((j?.cards || []).filter(c => c.image).map(c => [c.localId, c.image])); await pool(rest(), 6, c => take(c, m.has(c[0]) && m.get(c[0]) + '/low.webp', x)); }
  { const o = fotos[`${l}|${s.id}`]; if (o) await pool(rest(), 6, c => take(c, url(l, s.id, c[0], o[c[0]] ?? o['*']), 'fotos.json')); }   // lo que encontró tools/fotos.mjs la noche anterior
  if (rest().length && (l === 'en' || s.d >= '2024')) {
    const L = await shop(l, s), find = c => L.find(p => num(p.no) === num(c[0]) && (l === 'ja' || name(p.name) === name(c[1])));
    if (L) {                                                  // en japonés no se puede comparar el nombre: se comprueba con cartas cuyo dibujo ya se conoce en inglés
      const E = [];
      for (const [n, ref] of Object.entries(twin[s.id] || {}).slice(0, 8)) { const i = pos.get('en/' + ref.split('/').slice(-2).join('/')), p = i >= 0 && find([n]) && await print(find([n]).img); if (p) E.push(alike(p, bankAt(i))); }
      E.sort((a, b) => a - b); if (E.length >= 4 && E[E.length >> 1] < .6) say.push(`${l}/${s.id}: el catálogo no casa (${E.map(x => x.toFixed(2)).join(' ')}); no se usa`); else await pool(rest(), 6, c => take(c, find(c)?.img, 'tcgplayer'));
    }
  }
  // «sin imagen» y dorsos: la misma foto repetida en cartas de nombre distinto
  const g = [...got]; for (const [n, x] of g) if (new Set(g.filter(([, y]) => alike(x.p, y.p) > .985).map(([, y]) => y.name)).size > 3) got.delete(n);
  for (const [n, x] of got) prints.set(`${l}/${s.id}/${n}`, x.p);
  if (got.size) { const by = {}; for (const x of got.values()) by[x.src] = (by[x.src] || 0) + 1; added.push(`${l}/${s.id} ${got.size} (${Object.entries(by).map(e => e.join(' ')).join(', ')})`); } if (rest().length) left.push(`${l}/${s.id} ${rest().length}`);
});

/* ---------- 3. japonesas con el mismo dibujo que una inglesa: se enlazan, no se duplican (dos huellas iguales solo traen dudas) ---------- */
const unit = p => { const v = open(p); let q = 0; for (const a of v) q += a * a; q = Math.sqrt(q) || 1; return v.map(a => a / q); }, EN = [];
for (const [k, i] of pos) if (k.startsWith('en/')) EN.push([k, bankAt(i)]); for (const [k, p] of prints) if (k.startsWith('en/')) EN.push([k, p]);
const mine = [...prints].filter(([k]) => k.startsWith('ja/')); if (mine.length) for (const e of EN) e.push(unit(e[1])); let linked = 0;
for (const [k, p] of mine) {
  const v = unit(p); let top = .88, hit = ''; for (const [e, , w] of EN) { let s = 0; for (let j = 0; j < v.length; j++) s += v[j] * w[j]; if (s > top) { top = s; hit = e; } }
  const [, s, n] = hit.split('/'), base = hit && all.en.get(s)?.i; if (!base) continue; const [, js, jn] = k.split('/'); (link[js] ??= {})[jn] = `${base.replace(/^.*\/en\//, '')}/${n}`; prints.delete(k); linked++;
}

/* ---------- 4. guardar ---------- */
out.twin = link; const keys = [...prints.keys()].map(k => k.split('/')).sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]) || a[2].localeCompare(b[2], 'en', { numeric: true })), bufs = [];
for (const [l, s, n] of keys) { const e = out.ids.at(-1); e && e[0] === l && e[1] === s ? e[2].push(n) : out.ids.push([l, s, [n]]); bufs.push(prints.get(`${l}/${s}/${n}`)); } out.bin = Buffer.concat(bufs).toString('base64');
const same = old.at && ['sets', 'skip', 'twin', 'ids', 'bin'].every(k => JSON.stringify(old[k]) === JSON.stringify(out[k]));
if (!same) fs.writeFileSync(file, JSON.stringify(out));
console.log([`${same ? 'nada nuevo' : 'guardado'}: ${keys.length} huellas propias y ${Object.values(link).reduce((a, m) => a + Object.keys(m).length, 0)} japonesas enlazadas a su inglesa (${linked} hoy), ${LANGS.map(l => `${out.sets[l].length} sets ${l}`).join(', ')}`, ...say, 'huellas nuevas: ' + (added.join(' · ') || 'ninguna'), 'siguen sin foto: ' + (left.join(' · ').slice(0, 900) || 'ninguna')].join('\n'));
