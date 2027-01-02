// Segunda fuente de las fotos de Pokémon, para cuando TCGdex no responde: docs/data/respaldo.json dice dónde está la copia de cada carta. No se guarda ninguna foto, solo dónde está.
// node tools/respaldo.mjs          lo que falte de los sets de los últimos meses (cada noche)
// node tools/respaldo.mjs --todo   todos los sets
// l: «idioma|set» → código en Limitless, o [código, las que no tiene] · s: «idioma|set» → códigos de tools/fotos.mjs; en «*», # es el número sin ceros
import fs from 'fs'; import { fotos, head, pool } from './fotos.mjs';
const DATA = new URL('../docs/data/', import.meta.url), read = f => JSON.parse(fs.readFileSync(new URL(f, DATA))), F = new URL('respaldo.json', DATA), was = fs.existsSync(F) ? read('respaldo.json') : { l: {}, s: {} }, all = process.argv.includes('--todo');
const nw = read('nuevas.json'), I = {}; for (const l of ['en', 'es', 'ja']) { const m = new Map(read(`index-${l}.json`).sets.map(s => [s.id, s])); for (const s of nw.sets?.[l] || []) m.set(s.id, s); I[l] = [...m.values()]; }
const since = new Date(Date.now() - 2e10).toISOString().slice(0, 10), due = (k, s, o) => all || s.d >= since || !(k in o);
/* Limitless llama a algunos sets de otra manera; en dos, con el mismo código hay otras cartas */
const CODE = { bw2: 'EPO', hgss3: 'UD', hgss4: 'TM', col1: 'CL', swshp: 'SP' }, NOT = new Set(['30th-c', 'dp1', 'cel25cc']), bare = n => String(n).replace(/^0+(?=\d)/, '');
/** El número tal como lo escribe Limitless: 001, TG1, y las promos sin letras. La app hace lo mismo (docs/js/data.js). */
const lim = n => { const m = String(n).match(/^(SWSH|SM|XY|BW)?0*(\d+)$/); return m ? m[2].padStart(3, '0') : String(n).replace(/^([A-Z]+)0+(?=\d)/, '$1'); };
const L = {}, big = {}; for (const l of ['en', 'es']) for (const s of I[l]) { const k = `${l}|${s.id}`, c = NOT.has(s.id) ? '' : CODE[s.id] || (s.a || '').split(':')[0]; if (c && !/^TK|^MCD|^P\d|^FUT/.test(c) && s.d >= '2009') if (due(k, s, was.l)) big[k] = [l, s, c]; else if (was.l[k]) L[k] = was.l[k]; }
await pool(Object.entries(big), 4, async ([k, [l, s, c]]) => { const no = []; let first = 0; await pool(s.c, 12, async x => { if (first > 12 && no.length === first) return; first++; if (!await head(`https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/tpci/${c}/${c}_${lim(x[0])}_R_${l.toUpperCase()}_SM.png`)) no.push(x[0]); }); if (first - no.length > s.c.length * .3) L[k] = no.length ? [c, ...no.sort()] : c; });
/* Inglesas: también en pokemontcg.io o TCGplayer, que dejan leer la foto (el escáner la compara). Japonesas: Limitless o TCGplayer. */
const open = {}; for (const l of ['en', 'ja']) for (const s of I[l]) { const o = was.s[`${l}|${s.id}`]; if (!o) continue; const t = open[`${l}|${s.id}`] = {}; for (const c of s.c) { const v = o[c[0]] ?? o['*']; if (v && v !== '-') t[c[0]] = v.replace('#', bare(c[0])); } }
const { out, count } = await fotos(open, all ? console.log : undefined, (l, s) => l !== 'es' && due(`${l}|${s.id}`, s, was.s)), S = {};
for (const l of ['en', 'ja']) for (const s of I[l]) { const o = out[`${l}|${s.id}`]; if (!o) continue; const t = {}, n = {}; for (const c of s.c) if (o[c[0]]) { const b = bare(c[0]), v = o[c[0]].endsWith('/' + b) ? o[c[0]].slice(0, -b.length) + '#' : o[c[0]]; t[c[0]] = v; n[v] = (n[v] || 0) + 1; } const top = Object.entries(n).sort((a, b) => b[1] - a[1])[0]; if (!top) continue; if (top[1] < 4) { S[`${l}|${s.id}`] = t; continue; } const r = { '*': top[0] }; for (const c of s.c) if (t[c[0]] !== top[0]) r[c[0]] = t[c[0]] || '-'; S[`${l}|${s.id}`] = r; }
const tot = { en: [0, 0], es: [0, 0], ja: [0, 0] }; for (const l in tot) for (const s of I[l]) { const a = L[`${l}|${s.id}`], no = new Set([].concat(a || []).slice(1)), o = S[`${l}|${s.id}`]; for (const c of s.c) { tot[l][1]++; if (a && !no.has(c[0]) || o && (o[c[0]] ?? o['*'] ?? '-') !== '-') tot[l][0]++; } }
const sum = o => Object.keys(o).length; if (sum(L) < sum(was.l) * .97 || sum(S) < sum(was.s) * .97) throw Error('salen muchos menos sets que antes: no se toca');
const sort = o => Object.fromEntries(Object.entries(o).sort((a, b) => a[0] < b[0] ? -1 : 1)), j = JSON.stringify({ v: 1, l: sort(L), s: sort(S) }); if (!fs.existsSync(F) || fs.readFileSync(F, 'utf8') !== j) fs.writeFileSync(F, j);
console.log('Copia de respaldo:', Object.entries(tot).map(([l, [a, b]]) => `${l} ${a} de ${b}`).join(' · '), '· nuevas', JSON.stringify(count));
