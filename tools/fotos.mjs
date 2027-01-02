// Fotos que TCGdex no enlaza: docs/data/fotos.json dice de dónde sale cada una. No se guarda ninguna foto, solo dónde está.
// node tools/fotos.mjs           repasa todo lo que siga sin foto (cada noche; unos segundos)
// node tools/fotos.mjs --lista   además cuenta cómo casa cada set y qué sigue faltando
// Códigos: «d me/me01» TCGdex, en otra carpeta · «L» Limitless, edición japonesa · «p id/num» pokemontcg.io · «t123» TCGplayer. «*» vale para todo el set; «-» = ninguna.
import fs from 'fs'; import { pathToFileURL } from 'url';
const DATA = new URL('../docs/data/', import.meta.url), read = f => JSON.parse(fs.readFileSync(new URL(f, DATA))), wait = ms => new Promise(r => setTimeout(r, ms));
const LIM = 'https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/tpc/', RAW = 'https://raw.githubusercontent.com/PokemonTCG/pokemon-tcg-data/master/';
export const head = async u => { for (let t = 0; t < 4; t++) { const r = await fetch(u, { method: 'HEAD', signal: AbortSignal.timeout(20000) }).catch(() => 0); if (r && r.status < 500 && r.status !== 429) return r.ok; await wait(500 * 2 ** t); } throw Error('sin respuesta: ' + u); };
const json = async u => { for (let t = 0; t < 4; t++) { const r = await fetch(u, { headers: { 'user-agent': 'card-index/1.0' }, signal: AbortSignal.timeout(30000) }).catch(() => 0); if (r?.status === 404) return null; if (r?.ok) return r.json(); await wait(600 * 2 ** t); } throw Error('sin respuesta: ' + u); };
export const pool = async (l, n, f) => { const q = [...l]; await Promise.all(Array.from({ length: n }, async () => { while (q.length) await f(q.shift()); })); };
const flat = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/δ|delta species/g, ''), word = s => flat(s).replace(/[^a-z0-9]/g, ''), name = s => word(flat(s).replace(/\s*[([].*$/, '').replace(/ -\s?.*$/, '').replace(/^basic /, '')), num = s => String(s).split('/')[0].toUpperCase().replace(/^[A-Z-]*?0*(\d+[A-Z]?)$/, '$1');

/** pokemontcg.io contesta el dorso con un 404, y TCGplayer un «Image Coming Soon» que es siempre el mismo archivo: ninguno es una foto. */
const SOON = 'c128d4ebad212c06d5a7e36a0be8ba31', URLS = { p: c => `https://images.pokemontcg.io/${c.slice(2)}.png`, t: c => `https://tcgplayer-cdn.tcgplayer.com/product/${c.slice(1)}_200w.jpg` };
const real = async c => { for (let t = 0; t < 4; t++) { const r = await fetch(URLS[c[0]](c), { method: 'HEAD', signal: AbortSignal.timeout(20000) }).catch(() => 0); if (r && r.status < 500 && r.status !== 429) return r.ok && !r.headers.get('etag')?.includes(SOON); await wait(500 * 2 ** t); } throw Error('sin respuesta: ' + c); };
/** La foto pequeña de una carta a partir de su código. */
export const url = (l, set, n, v) => !v || v === '-' ? '' : v[0] === 'd' ? `https://assets.tcgdex.net/${l}/${v.slice(2)}/${n}/low.webp` : v === 'L' ? `${LIM}${set}/${set}_${String(n).replace(/^0+(?=\d)/, '')}_R_JP_SM.png` : URLS[v[0]](v);
/** Apunta solo las que de verdad tienen foto. */
const keep = async (L, put) => { let n = 0; await pool(L, 24, async ([l, s, c, v]) => { if (await real(v)) { put(l, s, c, v); n++; } }); return n; };

/* TCGdex guarda las galerías en la carpeta de su colección */
const DIR = { swsh12tg: 'swsh/swsh12', swsh11tg: 'swsh/swsh11', swsh10tg: 'swsh/swsh10', swsh9tg: 'swsh/swsh9', 'swsh12.5gg': 'swsh/swsh12.5', 'swsh4.5sv': 'swsh/swsh4.5', mep: 'me/mep', 'sm3.5': 'sm/sm3.5' };
const PTCG = { 'swsh12.5gg': 'swsh12pt5gg', 'swsh4.5sv': 'swsh45sv', cel25cc: 'cel25c', hgssp: 'hsp', bog: 'bp', '30th': 'me55', '30th-c': 'me55c', 'tk-ex-latia': 'tk1a', 'tk-ex-latio': 'tk1b', 'tk-ex-p': 'tk2a', 'tk-ex-m': 'tk2b', exu: 'ex10', 'swsh10.5': 'pgo', 'sv10.5b': 'zsv10pt5', 'sv10.5w': 'rsv10pt5', lc: 'base6' };
const TCGP = { '30th': 24722, '30th-c': 24837, mep: 24451, mee: 24461, '2024sv': 24163, mfb: 23330, '2023sv': 23306, sve: 24382, svp: 22872, swshp: 2545, '2018sm': 2364, '2017sm': 2148, 'tk-sm-r': 2069, '2015xy': 1694, '2014xy': 1692, xya: 1938, 'tk-hs-g': 1540, 'tk-hs-r': 1540, hgssp: 1453, 'tk-dp-m': 1541, 'tk-dp-l': 1541 };
const JAP = { BW8a: 23904, PMCG1: 23721, PMCG2: 23722, PMCG3: 23723, PMCG4: 23724, PMCG5: 23725, PMCG6: 23726, neo1: 23727, neo2: 23728, neo3: 23720, neo4: 23729, VS1: 24180, web1: 24141, E1: 23730, E2: 23731, E3: 23732, E4: 23733, E5: 23734, ADV1: 24129, PCG1: 24117, PCG2: 24114, PCG3: 24135, PCG4: 24103, PCG5: 24101, PCG6: 24085, PCG7: 24084, PCG8: 24099, PCG9: 24090 };
/** Neo: TCGdex trae los nombres mal traducidos («Ecogym», «pokedex nuevo»); estos son los que usa TCGplayer. */
const NEO = { neo1: { '073': 'Berry', '074': 'Super Rod', '075': 'Double Gust', '076': 'Pokemon March', '077': 'Moomoo Milk', '078': 'Professor Elm', '079': 'Gold Berry', '080': 'Card-Flip Game', '081': 'Miracle Berry', '082': 'New Pokedex', '083': 'Super Scoop Up', '084': "Bill's Teleporter", '085': 'Sprout Tower', '086': 'Ecogym', '087': 'Energy Charge', '088': 'Focus Band', '089': 'Mary', '090': 'Arcade Game', '091': 'Time Capsule', '092': 'Super Energy Retrieval', '093': 'PokeGear', '094': 'Darkness Energy', '095': 'Metal Energy', '096': 'Recycle Energy' },
  neo4: { '050': 'Unown L', '051': 'Unown S', '052': 'Unown T', '053': 'Unown V', '057': 'Unown C', '058': 'Unown P', '059': 'Unown Q', '060': 'Unown Z', '062': 'Unown G', '063': 'Unown H', '064': 'Unown W', '065': 'Unown X', '079': 'Dark Tyranitar', '082': 'Shining Tyranitar', '086': 'Porygon', '090': 'Light Wigglytuff', '091': 'Dark Wigglytuff', '097': 'Dark Porygon2', '099': 'Heal Powder', '100': 'Mail from Bill', '101': 'Energy Stadium', '102': 'Energy Amplifier', '103': 'Counterattack Claws', '104': 'Magnifier', '105': 'Pokemon Personality Test', '106': 'Lucky Stadium', '107': "Team Rocket's Evil Deeds", '108': 'Thought Wave Machine', '109': 'Exp. Share', '110': 'Broken Ground Gym', '111': "Impostor Professor Oak's Invention", '112': 'Radio Tower', '113': 'Miracle Energy' } };
const products = (cat, id) => json(`https://tcgcsv.com/tcgplayer/${cat}/${id}/products`).then(r => (r?.results || []).map(p => ({ id: p.productId, name: p.name, no: p.extendedData?.find(e => e.name === 'Number')?.value })));

/** Busca las que faltan. old: lo ya encontrado. copia: función que dice si una carta necesita copia de respaldo, aunque TCGdex la tenga (tools/respaldo.mjs); entonces TCGdex no se mira. */
export async function fotos(old = {}, log = () => {}, copia = null) {
  const out = structuredClone(old), I = { en: read('index-en.json'), es: read('index-es.json'), ja: read('index-ja.json') }, twin = read('art-ja.json'), dex = read('dex.json'), new_ = (() => { try { return read('nuevas.json'); } catch { return {}; } })();
  for (const l of ['en', 'es', 'ja']) { const more = new_.sets?.[l] || [], ids = new Set(more.map(s => s.id)); I[l] = [...more, ...I[l].sets.filter(s => !ids.has(s.id))]; } for (const s in new_.twin || {}) twin[s] = { ...twin[s], ...new_.twin[s] };
  const EN = new Map(I.en.map(s => [s.id, new Map(s.c.map(c => [c[0], c[1]]))])), miss = (l, s) => { const o = out[`${l}|${s.id}`] || {}; return s.c.filter(c => (copia ? copia(l, s, c) : !s.i || c[2] === 0) && !(o[c[0]] && o[c[0]] !== '-')); }, put = (l, s, c, v) => { (out[`${l}|${s}`] ||= {})[c[0]] = v; }, count = {};
  const got = (l, k, n) => { if (n) count[l + ' ' + k] = (count[l + ' ' + k] || 0) + n; }, each = l => I[l].filter(s => miss(l, s).length);
  /* 1. TCGdex, por si la foto está y solo falta el enlace */
  if (!copia) for (const l of ['en', 'es', 'ja']) { const todo = each(l).flatMap(s => { const d = s.i ? s.i.split('/').slice(-2).join('/') : DIR[s.id]; return d ? miss(l, s).map(c => [s, c, d]) : []; }); let n = 0; await pool(todo, 24, async ([s, c, d]) => { if (await head(`https://assets.tcgdex.net/${l}/${d}/${c[0]}/low.webp`)) { put(l, s.id, c, 'd ' + d); n++; } }); got(l, 'TCGdex', n); }
  /* 2. Japonesas en Limitless: su número es el oficial de la carta */
  { let n = 0; const todo = each('ja').filter(s => /^(M|SV|S|SM|CP|WCS)\d*/.test(s.id) && !/-P$/.test(s.id)).flatMap(s => miss('ja', s).map(c => [s, c])); await pool(todo, 24, async ([s, c]) => { if (await head(`${LIM}${s.id}/${s.id}_${String(c[0]).replace(/^0+(?=\d)/, '')}_R_JP_SM.png`)) { put('ja', s.id, c, 'L'); n++; } }); got('ja', 'Limitless', n); }
  /* 3. Inglesas en pokemontcg.io: mismo número y nombre, o nombre único en los dos lados */
  const only = (L, M, c) => { const a = L.filter(x => name(x.name) === name(c[1])); return a.length === 1 && M.filter(m => name(m[1]) === name(c[1])).length === 1 ? a[0] : null; };
  if (each('en').length) { const exist = new Set((await json(RAW + 'sets/en.json') || []).map(s => s.id)); for (const s of each('en')) { const M = miss('en', s), y = s.n.match(/^McDonald's Collection 20(\d\d)$/), id = (y ? ['mcd' + y[1]] : [PTCG[s.id], s.id.replace('.', ''), s.id.replace(/^([a-z]+)0+/, '$1').replace('.', 'pt')]).find(x => exist.has(x)); if (!id) continue; const L = (await json(`${RAW}cards/en/${id}.json`) || []).filter(x => x.images?.small); const l = []; for (const c of M) { const k = L.find(x => num(x.number) === num(c[0]) && word(x.name) === word(c[1])) || only(L, M, c), m = k?.images.small.match(/^https:\/\/images\.pokemontcg\.io\/(.+)\.png$/); if (m) l.push(['en', s.id, c, 'p ' + m[1]]); } got('en', 'pokemontcg.io', await keep(l, put)); } }
  /* 4. El número de TCGplayer que da la propia ficha de TCGdex */
  if (!copia) for (const l of ['en', 'ja']) { const T = []; await pool(each(l).flatMap(s => miss(l, s).map(c => [s, c])), 24, async ([s, c]) => { const x = await json(`https://api.tcgdex.net/v2/${l}/cards/${encodeURIComponent(s.id + '-' + c[0])}`), id = (x?.variants_detailed || []).map(v => v.thirdParty?.tcgplayer).find(Boolean); if (id) T.push([l, s.id, c, 't' + id]); }); got(l, 'ficha de TCGdex', await keep(T, put)); }
  /* 5. Inglesas en TCGplayer, por número y nombre */
  const gs = copia && each('en').length ? new Map((await json('https://tcgcsv.com/tcgplayer/3/groups')).results.filter(g => g.abbreviation && g.publishedOn >= '2025').map(g => [g.abbreviation, g.groupId])) : null;   // de copia, también los sets nuevos, que pokemontcg.io tarda en tener
  for (const s of each('en')) { const g = TCGP[s.id] || gs?.get(s.a); if (!g) continue; const M = miss('en', s), L = await products(3, g), l = []; for (const c of M) { const k = L.filter(p => p.no && num(p.no) === num(c[0]) && name(p.name) === name(c[1])).sort((a, b) => a.name.length - b.name.length)[0] || only(L, M, c); if (k) l.push(['en', s.id, c, 't' + k.id]); } got('en', 'TCGplayer', await keep(l, put)); }
  /* 6. Japonesas en TCGplayer, que las llama en inglés: el nombre sale de su gemela inglesa o de la especie. */
  const J = each('ja'); if (J.length) {
    const groups = (await json('https://tcgcsv.com/tcgplayer/85/groups')).results, G = new Map(groups.filter(g => g.abbreviation).map(g => [g.abbreviation.toLowerCase(), g.groupId]));
    const sp = (s, c) => { const v = dex.c['ja|' + s.id]; if (!v) return []; const [a, b] = v.split('|'), n = String(c[0]).replace(/^0+(?=\d)/, ''), x = (/^\d+$/.test(n) && a.split(',')[n - 1]) || b?.split(',').find(t => t.split(':')[0] === n)?.split(':')[1]; return x ? x.split('+').map(i => word([].concat(dex.n[i - 1]).at(-1)).replace(/^nidoran$/, 'nidoran')) : []; };
    for (const s of J) {
      const g = JAP[s.id] || G.get(s.id.toLowerCase().replace(/^(sm\d+)p$/, '$1+')); if (!g) continue; const L = await products(85, g), M = miss('ja', s), T = [];
      const eng = c => { const t = twin[s.id]?.[c[0]]; if (!t) return ''; const [, id, k] = t.split('/'); return name(EN.get(id)?.get(k) || ''); }, same = (p, c) => { const e = eng(c), z = sp(s, c); return z.length ? z.every(x => word(p.name).includes(x)) : e ? name(p.name) === e : null; };
      const numbered = L.filter(p => p.no).length > L.length * .6, by = new Map(); for (const p of L) if (p.no) { const k = num(p.no); (by.get(k) || by.set(k, []).get(k)).push(p); }
      if (numbered) { let ok = 0, ko = 0; for (const c of s.c) for (const p of (by.get(num(c[0])) || []).slice(0, 1)) { const v = same(p, c); if (v === true) ok++; else if (v === false) ko++; } const fits = ok > 4 && ok > ko * 12;
        for (const c of M) { const l = (by.get(num(c[0])) || []).filter(p => { const v = same(p, c); return v === true || v === null && fits; }).sort((a, b) => a.name.length - b.name.length); if (l.length) T.push(['ja', s.id, c, 't' + l[0].id]); } log(s.id, 'con número', ok, 'bien', ko, 'mal', fits ? '' : 'no encaja'); }
      else { // sin número impreso: solo si esa carta es la única con ese nombre en los dos lados
        const full = (p, c) => { const e = eng(c); return e ? name(p.name) === e : same(p, c); }; for (const c of M) { const w = NEO[s.id]?.[c[0]], l = L.filter(p => w ? name(p.name) === name(w) : full(p, c)); if (l.length !== 1) continue; if (w) { T.push(['ja', s.id, c, 't' + l[0].id]); continue; } if (s.c.filter(x => full(l[0], x)).length !== 1) continue; T.push(['ja', s.id, c, 't' + l[0].id]); } log(s.id, 'sin número', T.length, 'de', M.length); }
      got('ja', 'TCGplayer', await keep(T, put));
    }
  }
  const left = {}; for (const l of ['en', 'ja']) for (const s of I[l]) { const n = miss(l, s).length; if (n) left[`${l}|${s.id}`] = n; } return { out, count, left };
}
/** Por set: el código más repetido pasa a «*»; las que no tienen nada quedan con «-» para no heredarlo. */
export function pack(out, sets) { const r = {}; for (const k of Object.keys(out).sort()) { const o = out[k], t = {}; for (const c in o) t[o[c]] = (t[o[c]] || 0) + 1; const top = Object.entries(t).filter(x => !/^[pt-]/.test(x[0])).sort((a, b) => b[1] - a[1])[0]; if (!top || top[1] < 4) { r[k] = o; continue; } r[k] = { '*': top[0] }; for (const c of sets.get(k) || []) if (!o[c]) r[k][c] = '-'; for (const c in o) if (o[c] !== top[0]) r[k][c] = o[c]; } return r; }
export function unpack(r, sets) { const out = {}; for (const k in r) { const o = { ...r[k] }, all = o['*']; delete o['*']; if (all) for (const c of sets.get(k) || []) o[c] ??= all; for (const c in o) if (o[c] === '-') delete o[c]; out[k] = o; } return out; }
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const f = new URL('fotos.json', DATA), was = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f)) : { s: {} }, sets = new Map(); let new_ = {}; try { new_ = read('nuevas.json'); } catch { }
  for (const l of ['en', 'es', 'ja']) for (const s of [...(new_.sets?.[l] || []), ...read(`index-${l}.json`).sets]) if (!sets.has(`${l}|${s.id}`)) sets.set(`${l}|${s.id}`, s.c.filter(c => !s.i || c[2] === 0).map(c => c[0]));
  const all = process.argv.includes('--lista'), { out, count, left } = await fotos(unpack(was.s, sets), all ? console.log : undefined), s = pack(out, sets);
  if (JSON.stringify(s) !== JSON.stringify(was.s)) fs.writeFileSync(f, JSON.stringify({ v: 1, s }));
  console.log('Fotos nuevas:', JSON.stringify(count)); if (all) console.log('Siguen sin foto:', JSON.stringify(left));
}
