// ¿Acierta idioma y edición cuando el mismo dibujo sale en varias? Descarga fotos de catálogo y las pasa por la cámara falsa.
// node tests/editions.mjs <carpeta> [url|-] [lang/set/num …]
import { ROOT } from './lib.mjs'; import { spawn } from 'child_process'; import fs from 'fs';
const [dir, base = '-', ...ask] = process.argv.slice(2), API = 'https://api.tcgdex.net/v2', list = ask.length ? ask : 'en/me03/015 en/me02.5/227 en/sv05/066 en/me06/030 en/30th/153 en/sv08/237 es/me03/015 es/me02.5/227 es/sv05/066 es/me06/030 es/30th/153 es/sv08/237'.split(' '); fs.mkdirSync(dir, { recursive: true }); let bad = 0, i = 0;
await Promise.all([0, 1, 2].map(async () => { while (i < list.length) {
  const k = list[i++], [l, s, n] = k.split('/'), f = `${dir}/${l}_${s}_${n}.webp`, c = await (await fetch(`${API}/${l}/cards/${s}-${n}`)).json(); if (!c.image) { console.log('SIN FOTO', k); continue; }
  if (!fs.existsSync(f)) fs.writeFileSync(f, Buffer.from(await (await fetch(c.image + '/high.webp')).arrayBuffer()));
  const out = await new Promise(ok => { let t = ''; const p = spawn('node', [ROOT + '/tests/e2e.mjs', f, l, '-', f.replace('.webp', '.png'), ...(base === '-' ? [] : [base])]); p.stdout.on('data', d => t += d); p.on('close', () => ok(t)); });
  const row = out.split('\n')[1] || '', got = row.trim().split(' | '), on = row.match(/\|\| ([A-Z]{2}) /)?.[1], good = got[0] === c.name && got[1]?.startsWith(n + '/') && on === l.toUpperCase().replace('JA', 'JP'); if (!good) bad++;
  console.log(good ? 'OK  ' : 'FALLA', k, c.name, '→', got.slice(0, 3).join(' | '), on, out.match(/idioma \+\d+ ms/)?.[0], /opciones: \S/.test(row) && !/opciones:  \|\|/.test(row) ? '(pregunta)' : '');
} }));
console.log(bad ? bad + ' fallos' : 'todo bien'); process.exit(bad ? 1 : 0);
