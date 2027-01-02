// Álbum pintado por el que pasea una cámara de mentira. Lo usan copias.mjs (la app entera, en directo) y ojo-copias.mjs (solo el reconocedor, fotograma a fotograma).
const T = 'https://assets.tcgdex.net', VEN = `${T}/es/sm/sm3.5/3`, LIT = `${T}/es/sv/sv10.5w/101`, LITEN = `${T}/en/sv/sv10.5w/101`, EIS = `${T}/en/sv/sv03/042`, GRE = `${T}/es/sv/sv06/198`, OGE = `${T}/es/sv/sv08.5/017`, LUC = `${T}/ja/S/S12a/226`, CHI = `${T}/en/sv/sv02/061`;
/* hoja: filas de cartas (null = bolsillo vacío). paseo: [segundos, columna, fila, zoom] a donde va la cámara; zoom = anchos de carta que caben en pantalla. mano: la carta se mueve y el fondo no. */
export const S = {
  pareja: { hoja: [[VEN, VEN]], paseo: [[1.6, 0, 0, 1.2], [.7, 1, 0, 1.2], [1.8, 1, 0, 1.2]], es: ['w|sm3.5|3/es×2'] },
  vuelve: { hoja: [[EIS, EIS]], paseo: [[1.6, 0, 0, 1.2], [.7, 1, 0, 1.2], [1.4, 1, 0, 1.2], [.7, 0, 0, 1.2], [1.4, 0, 0, 1.2], [.7, 1, 0, 1.2], [1, 1, 0, 1.2]], es: ['w|sv03|42/en×2'] },
  tres: { hoja: [[LIT, LIT, LIT]], paseo: [[1.6, 0, 0, 1.25], [.8, 1, 0, 1.25], [1.2, 1, 0, 1.25], [.8, 2, 0, 1.25], [1.6, 2, 0, 1.25]], es: ['w|sv10.5w|101/es×3'] },
  abajo: { hoja: [[CHI], [CHI]], paseo: [[1.6, 0, 0, 1.2], [.9, 0, 1, 1.2], [1.8, 0, 1, 1.2]], es: ['w|sv02|61/en×2'] },
  idiomas: { hoja: [[LIT, LITEN]], paseo: [[1.8, 0, 0, 1.2], [.8, 1, 0, 1.2], [2.4, 1, 0, 1.2]], es: ['w|sv10.5w|101/en×1', 'w|sv10.5w|101/es×1'] },
  vaiven: { hoja: [[LIT, LITEN]], paseo: [[1.6, 0, 0, 1.2], [.7, 1, 0, 1.2], [1.4, 1, 0, 1.2], [.7, 0, 0, 1.2], [1.4, 0, 0, 1.2], [.7, 1, 0, 1.2], [1, 1, 0, 1.2]], es: ['w|sv10.5w|101/en×1', 'w|sv10.5w|101/es×1'] },
  prisa: { hoja: [[LITEN, LIT]], paseo: [[1.1, 0, 0, 1.2], [.5, 1, 0, 1.2], [1.3, 1, 0, 1.2]], es: ['w|sv10.5w|101/en×1', 'w|sv10.5w|101/es×1'] },
  sola: { hoja: [[GRE, OGE]], paseo: [[1.6, 0, 0, 1.2], [.7, 1, 0, 1.2], [1.4, 1, 0, 1.2], [.7, 0, 0, 1.2], [1.4, 0, 0, 1.2]], es: ['w|sv06|198/es×1', 'w|sv08.5|17/es×1'], o: ['w|sv06|198/es×1', 'w|sv06|40/es×1'] },   // las dos Ogerpon son idénticas salvo el número
  lejos: { hoja: [[LIT, null, null, null]], paseo: [[1.6, 0, 0, 1.2], [.6, 3, 0, 1.2], [1.2, 3, 0, 1.2], [.6, 0, 0, 1.2], [1.4, 0, 0, 1.2]], es: ['w|sv10.5w|101/es×1'] },
  mano: { mano: EIS, paseo: [[1.5, 0, 0, 1.7], [.25, .55, .1, 1.7], [1, .55, .1, 1.7], [.2, -.3, 0, 1.7], [1, -.3, 0, 1.7], [.25, 1.6, 0, 1.7], [.6, 1.6, 0, 1.7], [.3, 0, 0, 1.7], [1.2, 0, 0, 1.7]], es: ['w|sv03|42/en×1'] },
  pagina: { hoja: [[LIT, LIT, EIS], [CHI, LIT, GRE], [OGE, CHI, VEN]], paseo: [[7, 1, 1, 3.5]], es: ['w|sm3.5|3/es×1', 'w|sv02|61/en×2', 'w|sv03|42/en×1', 'w|sv06|198/es×1', 'w|sv08.5|17/es×1', 'w|sv10.5w|101/es×3'] },
};
/** Va dentro de la página. Devuelve { total, en(ms) }: pinta en cv lo que ve la cámara en ese momento. */
export async function pintor({ hoja, paseo, mano }, cv) {
  const W = cv.width, H = cv.height, g = cv.getContext('2d'), get = u => new Promise((ok, ko) => { const i = new Image; i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = ko; i.src = u + '/high.webp'; });
  // las cartas, ya algo borrosas y apagadas, se preparan una vez: hacerlo en cada fotograma deja la cámara a tirones
  const w0 = W / paseo[0][3], ready = im => { const c = document.createElement('canvas'); c.width = Math.round(w0); c.height = Math.round(w0 * 88 / 63); const k = c.getContext('2d'); k.imageSmoothingQuality = 'high'; k.filter = `blur(${W / 1080}px) brightness(.85)`; k.drawImage(im, 0, 0, c.width, c.height); return c; }, I = await Promise.all((mano ? [[mano]] : hoja).map(r => Promise.all(r.map(async u => u && ready(await get(u))))));
  const grain = new OffscreenCanvas(W, H), q = grain.getContext('2d'); q.fillStyle = mano ? '#8a745e' : '#2c2f33'; q.fillRect(0, 0, W, H); let s = 7; const R = () => (s = s * 16807 % 2147483647) / 2147483647; for (let i = 0; i < 500; i++) { q.fillStyle = `rgba(${R() * 255 | 0},${R() * 200 | 0},${R() * 160 | 0},${mano ? .25 : .05})`; q.fillRect(R() * W, R() * H, (30 + R() * 160) * W / 1080, (4 + R() * 30) * W / 1080); }
  const draw = (x, y, z) => { const w = W / z, h = w * 88 / 63; if (mano) { g.drawImage(grain, 0, 0); g.drawImage(I[0][0], W / 2 - w / 2 + x * w, H * .42 - h / 2 + y * h, w, h); } else { const ox = W / 2 - w / 2 - x * w * 1.1, oy = H * .42 - h / 2 - y * h * 1.07; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) g.drawImage(grain, ((ox % W) + W) % W + i * W, ((oy % H) + H) % H + j * H); I.forEach((r, j) => r.forEach((im, i) => im && g.drawImage(im, ox + i * w * 1.1, oy + j * h * 1.07, w, h))); } };
  return { total: paseo.reduce((a, p) => a + p[0] * 1000, 0), en(t) { let [, X, Y, Z] = paseo[0], a = t; for (const [d, x, y, z] of paseo) { const k = Math.min(1, a / (d * 1000)), e = k * k * (3 - 2 * k); if (k < 1) { X += (x - X) * e; Y += (y - Y) * e; Z += (z - Z) * e; break; } a -= d * 1000; [X, Y, Z] = [x, y, z]; } draw(X + .004 * Math.sin(t / 300), Y + .004 * Math.cos(t / 230), Z); } };
}
