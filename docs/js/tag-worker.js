import { unpack, price, TW, TH, UP, FILL } from './tag.js';
const net = fetch(new URL('../data/etq.bin', import.meta.url)).then(r => r.ok ? r.arrayBuffer() : Promise.reject(r.status)).then(unpack), W = TW * UP, H = TH * UP, x = new OffscreenCanvas(W, H).getContext('2d', { willReadFrequently: true });
net.catch(() => {});
onmessage = async ({ data: m }) => {
  let r = null; const t0 = performance.now(); try { const N = await net; if (m.bmp) { const { cx, cy, w, a } = m.at, k = FILL * W / w; x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = '#777'; x.fillRect(0, 0, W, H); x.translate(W / 2, H / 2); x.rotate(-a); x.scale(k, k); x.translate(-cx, -cy); x.imageSmoothingQuality = 'high'; x.drawImage(m.bmp, 0, 0); m.bmp.close(); r = price(N, x.getImageData(0, 0, W, H).data, m.lim); } } catch (e) { postMessage({ id: m.id, key: m.key, error: String(e) }); return; }
  postMessage({ id: m.id, key: m.key, r, ms: performance.now() - t0 });
};
