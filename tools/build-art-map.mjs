// Enlaza cartas japonesas sin imagen con su equivalente inglesa (misma ilustración).
// Uso: node tools/build-art-map.mjs <copia de github.com/tcgdex/cards-database>
import fs from 'fs'; import path from 'path';
const root = process.argv[2], D = new URL('../docs/data/', import.meta.url), J = l => JSON.parse(fs.readFileSync(new URL(`index-${l}.json`, D)));
const one = (t, r) => t.match(r)?.[1]?.trim() ?? '';
const parse = f => { const t = fs.readFileSync(f, 'utf8'); return { ill: one(t, /illustrator:\s*"([^"]+)"/), dex: one(t, /dexId:\s*\[([^\]]+)\]/).replace(/\s/g, ''), hp: one(t, /\bhp:\s*(\d+)/), rar: one(t, /rarity:\s*"([^"]+)"/), cat: one(t, /category:\s*"([^"]+)"/), dmg: [...t.matchAll(/damage:\s*"?(\d+)/g)].map(m => m[1]).join(',') }; };
function* sets(base) { for (const serie of fs.readdirSync(base)) { const d = path.join(base, serie); if (!fs.statSync(d).isDirectory()) continue; for (const f of fs.readdirSync(d)) if (f.endsWith('.ts') && fs.existsSync(path.join(d, f.slice(0, -3)))) yield { id: one(fs.readFileSync(path.join(d, f), 'utf8'), /\bid:\s*["']([^"']+)/), dir: path.join(d, f.slice(0, -3)) }; } }
const en = new Map(J('en').sets.map(s => [s.id, s])), ja = new Map(J('ja').sets.map(s => [s.id, s])), by = new Map();
const key = c => c.ill && c.dex && c.hp ? [c.ill, c.dex, c.hp, c.rar === 'None' ? '' : c.rar, c.dmg].join('|') : '';
for (const s of sets(root + '/data')) { const ix = en.get(s.id); if (!ix?.i) continue; for (const f of fs.readdirSync(s.dir)) { const n = f.slice(0, -3), k = key(parse(path.join(s.dir, f))); if (k && ix.c.find(c => c[0] === n)?.[2] !== 0) (by.get(k) || by.set(k, []).get(k)).push({ d: ix.d, u: `${ix.i}/${n}` }); } }
const out = {}; let tot = 0, hit = 0;
for (const s of sets(root + '/data-asia')) {
  const ix = ja.get(s.id); if (!ix || ix.i || ix.d < '2016') continue; const m = {};
  for (const f of fs.readdirSync(s.dir)) { tot++; const n = f.slice(0, -3), k = key(parse(path.join(s.dir, f))); if (!k) continue;
    const near = (by.get(k) || []).filter(e => { const mo = (new Date(e.d) - new Date(ix.d)) / 2.63e9; return mo > -4 && mo < 14; });
    if (near.length === 1) { m[n] = near[0].u.replace('https://assets.tcgdex.net/en/', ''); hit++; } }
  if (Object.keys(m).length) { out[s.id] = m; if (/^(SV11|M\d|SV10)/.test(s.id)) console.log(s.id, Object.keys(m).length + '/' + ix.c.length); }
}
fs.writeFileSync(new URL('art-ja.json', D), JSON.stringify(out)); console.log('enlazadas', hit, 'de', tot, '· SV11B-103 →', out.SV11B?.['103']);
