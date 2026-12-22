// Ilustraciones que TCGdex no tiene en ningún idioma, tomadas de images.pokemontcg.io (solo para calcular huellas; no se publican).
// node tools/fetch-art-extra.mjs <carpeta de fetch-art.mjs>   → amplía urls.json; después se repite la descarga y build-art.mjs
import fs from 'fs'; const D = process.argv[2], u = JSON.parse(fs.readFileSync(D + '/urls.json')), RAW = 'https://raw.githubusercontent.com/PokemonTCG/pokemon-tcg-data/master/';
const have = new Set(u.filter((x, i) => fs.existsSync(`${D}/low/${i}.webp`)).map(x => x.slice(0, 3).join('/'))), known = new Set(u.map(x => x.join())), json = async p => { for (let t = 0; t < 4; t++) { const r = await fetch(RAW + p).catch(() => 0); if (r?.status === 404) return []; if (r?.ok) return r.json(); } throw Error(p); };
const MAP = { 'swsh12.5gg': 'swsh12pt5gg', 'swsh4.5sv': 'swsh45sv', cel25cc: 'cel25c', hgssp: 'hsp', bog: 'bp', '30th': 'me55', '30th-c': 'me55c', 'tk-ex-latia': 'tk1a', 'tk-ex-latio': 'tk1b', 'tk-ex-p': 'tk2a', 'tk-ex-m': 'tk2b', exu: 'ex10' }, name = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/δ|delta species/g, '').replace(/[^a-z0-9]/g, ''), num = s => decodeURIComponent(s).toUpperCase().replace(/([A-Z]*)0*(\d+.*)/, '$1$2');
const exist = new Set((await json('sets/en.json')).map(s => s.id)); let n = 0; const left = [];
for (const s of JSON.parse(fs.readFileSync(new URL('../docs/data/index-en.json', import.meta.url))).sets) {
  const miss = s.c.filter(c => !have.has(`en/${s.id}/${c[0]}`)); if (!miss.length) continue; const y = s.n.match(/^McDonald's Collection 20(\d\d)$/), id = y ? 'mcd' + y[1] : MAP[s.id] || s.id.replace('.', ''); if (!exist.has(id)) { left.push(`${s.n} ${miss.length}`); continue; }
  const L = await json(`cards/en/${id}.json`); let bad = 0;
  for (const c of miss) {                                       // mismo número y mismo nombre; si la numeración es otra, nombre único en el set
    const same = L.filter(x => name(x.name) === name(c[1])), k = same.find(x => num(x.number) === num(c[0])) || (same.length === 1 && miss.filter(m => name(m[1]) === name(c[1])).length === 1 ? same[0] : null);
    const url = k?.images?.small; if (!url) { bad++; continue; } const row = ['en', s.id, c[0], url]; if (!known.has(row.join())) { u.push(row); n++; }
  }
  if (bad) left.push(`${s.n} ${bad}`);
}
fs.writeFileSync(D + '/urls.json', JSON.stringify(u)); console.log(n, 'añadidas; siguen sin ilustración:', left.join(' | '));
let i = 0; await Promise.all(Array.from({ length: 16 }, async () => { while (i < u.length) { const k = i++, f = `${D}/low/${k}.webp`; if (fs.existsSync(f)) continue; const r = await fetch(u[k][3]).catch(() => 0); if (r?.ok) fs.writeFileSync(f, Buffer.from(await r.arrayBuffer())); } }));
