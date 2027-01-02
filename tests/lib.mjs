import { createRequire } from 'module'; import http from 'http'; import fs from 'fs'; import path from 'path';
const require = createRequire(import.meta.url); export const { chromium } = require('playwright');
export const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.webp': 'image/webp', '.gz': 'application/gzip' };
export function serve(mounts) { // {'/': dir, '/img/': dir}
  
  const s = http.createServer((q, r) => {
    let u = decodeURIComponent(q.url.split('?')[0]); const k = Object.keys(mounts).sort((a, b) => b.length - a.length).find(k => u.startsWith(k)); let f = path.join(mounts[k], u.slice(k.length));
    if (u.endsWith('/')) f = path.join(f, 'index.html');
    fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); r.end(b); });
  }).listen(0); return new Promise(ok => s.on('listening', () => ok({ s, port: s.address().port })));
}
/** TCGdex caído: sirve en su lugar la copia de respaldo, para que las pruebas que dibujan cartas se puedan pasar igual. */
export async function suplente(ctx) {
  const fs = await import('fs'), { copies } = await import('../docs/js/fotos.js'), B = JSON.parse(fs.readFileSync(ROOT + '/docs/data/respaldo.json')), seen = new Map();
  await ctx.route('https://assets.tcgdex.net/**', async r => { const u = r.request().url(); if (!seen.has(u)) { const m = u.match(/net\/(\w+)\/[^/]+\/([^/]+)\/([^/]+)\/(low|high)\.webp/); let x = await fetch(u).catch(() => null); if (!x?.ok && m) for (const c of copies(B, m[1], m[2], m[3])) { x = await fetch(c[+(m[4] === 'high')]).catch(() => null); if (x?.ok) break; } seen.set(u, x?.ok ? { status: 200, contentType: x.headers.get('content-type'), headers: { 'access-control-allow-origin': '*' }, body: Buffer.from(await x.arrayBuffer()) } : { status: 404 }); } r.fulfill(seen.get(u)).catch(() => {}); });
}
