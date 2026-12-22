import { createRequire } from 'module'; import http from 'http'; import fs from 'fs'; import path from 'path';
const require = createRequire(import.meta.url); export const { chromium } = require('playwright');
export const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.webp': 'image/webp', '.gz': 'application/gzip' };
export function serve(mounts) { // {'/': dir, '/img/': dir}
  const keys = Object.keys(mounts).sort((a, b) => b.length - a.length);
  const s = http.createServer((q, r) => {
    let u = decodeURIComponent(q.url.split('?')[0]); const k = keys.find(k => u.startsWith(k)); let f = path.join(mounts[k], u.slice(k.length));
    if (u.endsWith('/')) f = path.join(f, 'index.html');
    fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); r.end(b); });
  }).listen(0); return new Promise(ok => s.on('listening', () => ok({ s, port: s.address().port })));
}
