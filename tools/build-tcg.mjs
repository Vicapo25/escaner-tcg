// Identificadores de TCGplayer que TCGdex no trae (Shiny Vault, promos…) → docs/data/tcg.json. Sin ellos no se puede consultar el PSA 10.
// node tools/build-tcg.mjs    Solo se guarda si número y nombre coinciden con un único producto de su colección.
import fs from 'fs'; const root = new URL('..', import.meta.url).pathname, sets = JSON.parse(fs.readFileSync(root + 'docs/data/index-en.json')).sets;
const MAP = { sma: 2594, sm115: 2480, xyp: 1451, bwp: 1407, dpp: 1421, xya: 1938, mep: 24451, g1: 1728, ru1: 1433, dp5: 1390, ex15: 1411, ex14: 1395, ex13: 1379, ex11: 1429 };
const groups = new Map((await (await fetch('https://tcgcsv.com/tcgplayer/3/groups', { headers: { 'user-agent': 'card-index/1.0' } })).json()).results.map(g => [g.groupId, g.name]));
const N = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, 'and').replace(/δ|\(?delta species\)?/g, '').replace(/\s*[([].*$/, '').replace(/ - .*$/, '').replace(/[^a-z0-9]/g, ''), num = s => String(s).split('/')[0].toUpperCase().replace(/^([A-Z]*?)0*(\d+[A-Z]?)$/, '$1$2'), tail = s => s.replace(/^[A-Z]+(?=\d)/, '');
const has = d => (d.variants_detailed || []).some(v => v.thirdParty?.tcgplayer || Object.values(v.pricing?.tcgplayer || {}).some(x => x?.productId)) || Object.values(d.pricing?.tcgplayer || {}).some(x => x?.productId);
const out = {}; for (const [id, g] of Object.entries(MAP)) {
  const s = sets.find(x => x.id === id); if (!s) continue; const r = await fetch(`https://tcgcsv.com/tcgplayer/3/${g}/products`, { headers: { 'user-agent': 'card-index/1.0' } }); if (!r.ok) { console.warn(id, r.status); continue; }
  const P = (await r.json()).results.map(p => ({ id: p.productId, n: N(p.name), raw: p.name, k: num(p.extendedData?.find(e => e.name === 'Number')?.value || '') })).filter(p => p.k); let k = 0, miss = 0, ok = 0; const bad = [];
  await Promise.all(Array.from({ length: 16 }, async () => { while (k < s.c.length) { const c = s.c[k++]; let d; for (let t = 0; t < 4 && !d; t++) d = await fetch(`https://api.tcgdex.net/v2/en/cards/${encodeURIComponent(id)}-${encodeURIComponent(c[0])}`, { signal: AbortSignal.timeout(9000) }).then(r => r.ok ? r.json() : null).catch(() => null); if (!d || has(d)) continue; miss++;
    const l = P.filter(p => tail(p.k) === tail(num(c[0])) && p.n === N(c[1])); if (l.length === 1) { out[id + '/' + c[0]] = l[0].id; ok++; } else bad.push(c[0] + ' ' + c[1] + ' ×' + l.length); } }));
  console.log(id, '·', groups.get(g), '· faltan', miss, '· encontrados', ok, bad.slice(0, 6).join(', '));
}
fs.writeFileSync(root + 'docs/data/tcg.json', JSON.stringify(Object.fromEntries(Object.entries(out).sort()))); console.log(Object.keys(out).length, 'cartas', out['sma/SV50']);
