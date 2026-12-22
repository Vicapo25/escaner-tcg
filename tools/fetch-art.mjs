// Descarga las miniaturas oficiales para build-art.mjs: node tools/fetch-art.mjs <carpeta>
// Después: node tools/build-art.mjs <carpeta>/urls.json <carpeta>/low
import fs from 'fs'; const D = process.argv[2], u = []; fs.mkdirSync(D + '/low', { recursive: true });
for (const g of ['en', 'ja']) for (const s of JSON.parse(fs.readFileSync(new URL(`../docs/data/index-${g}.json`, import.meta.url))).sets) if (s.i) for (const c of s.c) if (c[2] !== 0) u.push([g, s.id, c[0], `${s.i}/${c[0]}/low.webp`]);
// Cartas inglesas sin imagen inglesa (p. ej. Leyendas Luminosas): la ilustración es la misma en otro idioma
{ const have = new Set(u.map(x => x.slice(0, 3).join('/'))), sets = JSON.parse(fs.readFileSync(new URL('../docs/data/index-en.json', import.meta.url))).sets; let k = 0, n = 0;
  await Promise.all(Array.from({ length: 8 }, async () => { while (k < sets.length) { const s = sets[k++], miss = new Set(s.c.map(c => c[0]).filter(c => !have.has(`en/${s.id}/${c}`))); for (const l of ['es', 'de', 'fr', 'it', 'pt']) { if (!miss.size) break; const j = await fetch(`https://api.tcgdex.net/v2/${l}/sets/${encodeURIComponent(s.id)}`).then(r => r.ok ? r.json() : null).catch(() => null); for (const c of j?.cards || []) if (c.image && miss.delete(c.localId)) { u.push(['en', s.id, c.localId, c.image + '/low.webp']); n++; } } } }));
  console.log(n, 'ilustraciones tomadas de otros idiomas'); }
fs.writeFileSync(D + '/urls.json', JSON.stringify(u)); let i = 0, ok = 0, bad = 0;
await Promise.all(Array.from({ length: 24 }, async () => { while (i < u.length) { const k = i++, f = `${D}/low/${k}.webp`; if (fs.existsSync(f)) { ok++; continue; } for (let t = 0; ; t++) try { const r = await fetch(u[k][3]); if (r.status === 404) { bad++; break; } if (!r.ok) throw 0; fs.writeFileSync(f, Buffer.from(await r.arrayBuffer())); ok++; break; } catch { if (t > 4) { bad++; break; } await new Promise(s => setTimeout(s, 500 * 2 ** t)); } } }));
console.log(ok, 'descargadas,', bad, 'no disponibles');
