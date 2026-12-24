// Cartas inglesas sin huella: esas no las puede reconocer el visor. node tests/huellas.mjs
import fs from 'fs'; const J = f => JSON.parse(fs.readFileSync(new URL('../docs/data/' + f, import.meta.url))), n = J('nuevas.json'), have = new Set([...J('art.json').sets, ...n.ids].flatMap(([l, s, x]) => x.map(k => `${l}/${s}/${k}`)));
const sets = new Map([...J('index-en.json').sets, ...(n.sets.en || [])].map(s => [s.id, s])), all = [...sets.values()].flatMap(s => s.c.map(c => [`en/${s.id}/${c[0]}`, c[1]])), miss = all.filter(([k]) => !have.has(k));
console.log(all.length, 'cartas;', miss.length, 'sin huella:', miss.map(x => x.join(' ')).join(' · ')); const ok = have.has('en/svp/196') && miss.length < 60; console.log(ok ? 'OK' : 'MAL'); process.exit(ok ? 0 : 1);
