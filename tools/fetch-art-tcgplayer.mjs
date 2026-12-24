// Últimos huecos ingleses (promos, energías, kits): imágenes del catálogo de TCGplayer vía tcgcsv.com, solo para calcular huellas.
// node tools/fetch-art-tcgplayer.mjs <carpeta de fetch-art.mjs>   después: build-art.mjs
import fs from 'fs'; const D = process.argv[2], u = JSON.parse(fs.readFileSync(D + '/urls.json')), wait = ms => new Promise(r => setTimeout(r, ms));
const get = async p => { for (let t = 0; t < 4; t++) { const r = await fetch('https://tcgcsv.com/tcgplayer/3/' + p, { headers: { 'user-agent': 'card-index/1.0' } }).catch(() => 0); if (r?.ok) return (await r.json()).results; await wait(600 * 2 ** t); } throw Error(p); };
const MAP = { '30th': 24722, '30th-c': 24837, mep: 24451, mee: 24461, '2024sv': 24163, mfb: 23330, '2023sv': 23306, sve: 24382, svp: 22872, swshp: 2545, '2018sm': 2364, '2017sm': 2148, 'tk-sm-r': 2069, '2015xy': 1694, '2014xy': 1692, xya: 1938, 'tk-hs-g': 1540, 'tk-hs-r': 1540, hgssp: 1453, 'tk-dp-m': 1541, 'tk-dp-l': 1541 };
const have = new Set(u.filter((x, i) => fs.existsSync(`${D}/low/${i}.webp`)).map(x => x.slice(0, 3).join('/'))), known = new Set(u.map(x => x.join())), left = []; let n = 0;
const name = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s*[([].*$/, '').replace(/ -\s?.*$/, '').replace(/^basic /, '').replace(/[^a-z0-9]/g, ''), num = s => String(s).split('/')[0].toUpperCase().replace(/^[A-Z]*?0*(\d+[A-Z]?)$/, '$1');
/** Numeración distinta o sin número: solo vale si ese nombre es único en ambos lados. */
const only = (L, miss, c) => { const a = L.filter(p => name(p.name) === name(c[1])); return a.length === 1 && miss.filter(m => name(m[1]) === name(c[1])).length === 1 ? a[0] : null; };
for (const s of JSON.parse(fs.readFileSync(new URL('../docs/data/index-en.json', import.meta.url))).sets) {
  const miss = s.c.filter(c => !have.has(`en/${s.id}/${c[0]}`)); if (!miss.length) continue; if (!MAP[s.id]) { left.push(`${s.n} ${miss.length}`); continue; }
  const L = (await get(MAP[s.id] + '/products')).map(p => ({ ...p, no: p.extendedData?.find(e => e.name === 'Number')?.value })).filter(p => p.imageUrl), bad = [];
  for (const c of miss) { const k = L.filter(p => p.no && num(p.no) === num(c[0]) && name(p.name) === name(c[1])).sort((a, b) => a.name.length - b.name.length)[0] || only(L, miss, c); if (!k) { bad.push(c.slice(0, 2).join(' ')); continue; } const row = ['en', s.id, c[0], k.imageUrl]; if (!known.has(row.join())) { u.push(row); n++; } }
  if (bad.length) left.push(`${s.n} ${bad.length} (${bad.slice(0, 4).join(', ')})`);
}
fs.writeFileSync(D + '/urls.json', JSON.stringify(u)); console.log(n, 'añadidas; siguen sin ilustración:\n ' + left.join('\n ')); console.log(new Set(u.slice(-n).map(x => new URL(x[3]).host)));
let i = 0, ok = 0; const news = u.map((x, k) => k).filter(k => /tcgplayer/.test(u[k][3]) && !fs.existsSync(`${D}/low/${k}.webp`)); await Promise.all(Array.from({ length: 8 }, async () => { while (i < news.length) { const k = news[i++], r = await fetch(u[k][3]).catch(() => 0); if (r?.ok) { fs.writeFileSync(`${D}/low/${k}.webp`, Buffer.from(await r.arrayBuffer())); ok++; } } })); console.log(ok, 'descargadas de', news.length);
