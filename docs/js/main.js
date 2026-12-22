import { canvas, CARD_RATIO, grayRegion } from './vision.js';
import { loadIndex, refreshSets, fetchPrice, getIndex, cardRef, numLabel, LANGS, LANG_LABEL, normNum } from './data.js';
import { initOCR, ocrFiles, ocrReady, ocr, readFrame, decide, textLang, TEXT_ZONES, Votes } from './reader.js';
import { search } from './match.js';
import { colAll, colPut, colDel, colPutAll } from './db.js';
import { analizadores } from './extras.js';

const $ = id => document.getElementById(id), LS = localStorage;
const eur = n => n == null ? '—' : n.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
const st = { west: LS.west === 'en' ? 'en' : 'es', lg: null, pct: Math.min(100, Math.max(1, +LS.pct || 80)), card: null, vars: [], vi: 0, ask: '', shot: '', busy: false, dismissed: null };
const video = $('video'), guide = $('guide'), votes = new Votes();
let track, guideBox;
const el = (t, p = {}, ...k) => { const e = Object.assign(document.createElement(t), p); e.append(...k); return e; };
const say = t => { if ($('status').textContent !== t) $('status').textContent = t; };
let tt; const toast = m => { $('toast').textContent = m; $('toast').classList.add('on'); clearTimeout(tt); tt = setTimeout(() => $('toast').classList.remove('on'), 2200); };
const sheetOpen = () => !!document.querySelector('.sheet:not([hidden])');

/* ---------- cámara y marco ---------- */
function layout() {
  const W = innerWidth, H = innerHeight, cs = getComputedStyle(document.documentElement), top = 64 + (parseFloat(getComputedStyle($('top')).top) - 8 || 0);
  const w = Math.min(W * .9, (H - top - 120) / CARD_RATIO, 520), h = w * CARD_RATIO, x = (W - w) / 2, y = top + Math.max(0, (H - top - 120 - h) / 2) * .4;
  guideBox = { x, y, w, h }; Object.assign(guide.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' });
  $('status').style.top = y + h + 12 + 'px';
}
addEventListener('resize', layout);

async function startCamera() {
  $('start').hidden = true;
  if (!navigator.mediaDevices?.getUserMedia) return say('Este navegador no da acceso a la cámara. Usa «Buscar a mano».');
  try {
    stopCamera();
    const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 2560 }, height: { ideal: 1440 } } });
    video.srcObject = s; track = s.getVideoTracks()[0]; track.onended = () => { $('start').hidden = document.hidden; }; await video.play();
    const c = track.getCapabilities?.() || {};
    $('bTorch').hidden = !c.torch; $('bZoom').hidden = !(c.zoom && c.zoom.max >= 2);
    track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {});
  } catch (e) {
    $('start').hidden = false; say(e.name === 'NotAllowedError' ? 'Da permiso a la cámara para escanear.' : 'No se pudo abrir la cámara.');
  }
}
const stopCamera = () => { video.srcObject?.getTracks().forEach(t => t.stop()); video.srcObject = null; };
document.addEventListener('visibilitychange', () => document.hidden ? stopCamera() : startCamera());

/** Recorta del vídeo una zona en coordenadas de pantalla. */
function grab(box, maxW) {
  const vw = video.videoWidth, vh = video.videoHeight; if (!vw) return null;
  const k = Math.max(innerWidth / vw, innerHeight / vh), ox = (innerWidth - vw * k) / 2, oy = (innerHeight - vh * k) / 2;
  const sw = box.w / k, sh = box.h / k, W = Math.min(maxW, sw), c = canvas(W, W * box.h / box.w), x = c.getContext('2d', { willReadFrequently: true });
  x.imageSmoothingQuality = 'high'; x.drawImage(video, (box.x - ox) / k, (box.y - oy) / k, sw, sh, 0, 0, c.width, c.height); return c;
}

/* ---------- bucle de lectura ---------- */
let prev, cycle = 0, lastPsa = '';
function isStill(card) {
  const { g } = grayRegion(card, [0, 0, 1, 1], 48); let d = 99;
  if (prev && prev.length === g.length) { d = 0; for (let i = 0; i < g.length; i++) d += Math.abs(g[i] - prev[i]); d /= g.length; }
  prev = g; return d < 7;
}
async function tick() {
  if (document.hidden || sheetOpen() || !ocrReady() || !video.videoWidth) return;
  if (st.lg) return refineLang();
  if (st.ask) return;
  const card = grab(guideBox, 1400); if (!card || !isStill(card)) { guide.className = ''; return; }
  const r = await readFrame(card);
  if (!r) { if (!st.card) { guide.className = ''; if (++cycle % 3 === 0) await readPsa(); } return; }
  if (sheetOpen() || st.ask) return;
  if (!st.card) guide.className = 'read';
  const v = votes.add(r); if (!v.ready) return;
  const id = r.num + '/' + r.den;
  if (st.card && normNum(st.card.num) + '/' + st.card.official === id) return;   // ya está en pantalla
  if (st.dismissed && st.dismissed.id === id && performance.now() - st.dismissed.t < 3000) return;
  const d = await decide(r.num, r.den, v.codes, card);
  if (d?.choose && v.n < 5) return;                            // antes de preguntar, unos fotogramas más
  votes.clear(); if (!d || sheetOpen() || st.ask) return;
  st.shot = shot(card); navigator.vibrate?.(40);
  if (d.card) { show(d.card); autoLang(d.card, card, d.text); } else choose(d.choose, card);
}
/* Inglés o español: la ficha y el precio son los mismos, así que el panel sale ya y el idioma se afina leyendo el texto. */
function autoLang(c, card, text) {
  if (c.lang === 'ja') return;
  st.lg = { en: Math.min(c.en, 2) * 1.5 + (text?.en || 0), es: Math.min(c.es, 2) * 1.5 + (text?.es || 0), n: text ? 1 : 0, first: card, look: prev, t: performance.now(), key: c.set + c.num };
  $('langs').dataset.auto = 'leyendo'; settle();
}
function settle(force) {
  const g = st.lg, d = g.es - g.en; if (Math.abs(d) < 2.5 && !force) return false;
  st.lg = null; $('langs').dataset.auto = 'ok'; const l = Math.abs(d) < 1 ? st.west : d > 0 ? 'es' : 'en'; if (l !== st.card.lang) swapLang(l); return true;
}
async function refineLang() {
  const g = st.lg; let card = g.first; g.first = null;
  if (!card) {                                                 // más fotogramas, solo si sigue la misma carta delante
    if (performance.now() - g.t > 9000 || g.n >= 5) return settle(true);
    card = grab(guideBox, 1400); if (!card) return; const still = isStill(card); let d = 0;
    if (g.look?.length === prev.length) { for (let i = 0; i < prev.length; i++) d += Math.abs(prev[i] - g.look[i]); d /= prev.length; }
    if (!still || d > 26) return;
  }
  const r = await textLang(card, TEXT_ZONES[g.n % 3 === 2 ? 2 : 0]); if (st.lg !== g) return;
  g.en += r.en; g.es += r.es; g.n++; settle();
}
/** Cambia EN↔ES sin tocar el precio ni lo que ya has escrito. */
function swapLang(l) {
  const same = getIndex(l)?.sets.find(s => s.id === st.card.set), k = same?.m.get(normNum(st.card.num)); if (!k) return false;
  st.card = cardRef(l, same, k); st.west = LS.west = l; header(); return true;
}
const shot = c => { const s = canvas(180, 180 * CARD_RATIO); const x = s.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, s.width, s.height); return s.toDataURL('image/jpeg', .72); };

/** Etiqueta de un slab PSA: banda alta de la imagen, 8-9 cifras repetidas dos veces. */
async function readPsa() {
  const c = grab({ x: guideBox.x - 8, y: Math.max(0, guideBox.y - 60), w: guideBox.w + 16, h: guideBox.h * .16 + 60 }, 1100); if (!c) return;
  const m = (await ocr(c, '11')).match(/\d+/g)?.filter(n => /^\d{8,9}$/.test(n)); if (!m?.length) return;
  if (m[0] === lastPsa) setPsa($('psa'), m[0]); lastPsa = m[0];
}
const setPsa = (a, n) => { a.href = 'https://www.psacard.com/cert/' + n; a.textContent = `Ver certificado PSA ${n}`; a.hidden = false; };

/* ---------- panel ---------- */
function header() {
  const c = st.card; $('pName').textContent = c.name; $('pMeta').textContent = [c.setName, numLabel(c), LANG_LABEL[c.lang]].join(' · ');
  $('pNote').textContent = c.lang === 'es' ? 'precio general, no específico del español' : ''; langUI(c.lang);
}
async function show(c) {
  const my = st.card = c; st.vars = []; st.vi = 0; st.ask = ''; guide.className = 'ok'; say('');
  st.lg = null; $('langs').dataset.auto = ''; header();
  $('pImg').onerror = null;
  $('pImg').src = c.img || !st.shot && c.ref ? (c.img || c.ref) + '/low.webp' : st.shot || 'icons/icon-192.png'; $('pImg').onerror = () => { $('pImg').onerror = null; $('pImg').src = st.shot || 'icons/icon-192.png'; };
  $('panel').hidden = false; $('nav').hidden = true; st.load = true; paint();
  try { const p = await fetchPrice(c); if (st.card?.set + st.card?.num !== my.set + my.num) return; st.vars = p.variants; st.old = p.viejo && p.t; } catch { if (st.card?.set + st.card?.num !== my.set + my.num) return; st.fail = true; }
  st.load = false; paint(); st.fail = false;
}
const price = () => st.vars[st.vi]?.price || null;
const askN = () => st.ask ? parseFloat(st.ask.replace(',', '.')) : NaN;
export const compensa = (piden, tendencia, pct) => Math.round(piden * 100) <= Math.floor(tendencia * pct + 1e-6);
function paint() {
  const p = price(), a = askN(), has = a > 0, t = p?.trend, V = $('verdict');
  $('pLow').textContent = st.load ? '…' : eur(p?.low); $('pTrend').textContent = st.load ? '…' : eur(t);
  $('pTrend').className = has && t ? (t > a ? 'up' : t < a ? 'down' : '') : '';
  $('pAsk').textContent = st.ask ? st.ask + ' €' : '';
  $('pAvg').textContent = st.load ? '' : p ? [`media 30 d ${eur(p.avg30)}`, `7 d ${eur(p.avg7)}`, `1 d ${eur(p.avg1)}`].join(' · ') + (st.old ? ` · sin conexión, precio del ${new Date(st.old).toLocaleDateString('es-ES')}` : '') : '';
  V.dataset.v = ''; V.textContent = '';
  if (!st.load) { if (st.fail) V.textContent = 'Sin conexión'; else if (!t) V.textContent = 'Sin precio'; else if (has) { const si = compensa(a, t, st.pct); V.dataset.v = si ? 'si' : 'no'; V.textContent = si ? 'COMPRAR' : 'NO COMPRAR'; } }
  $('pVars').replaceChildren(...(st.vars.length > 1 ? st.vars.map((v, i) => el('button', { textContent: v.label, className: i === st.vi ? 'on' : '', onclick: () => { st.vi = i; paint(); } })) : []));
}
function hide() {
  if (st.card) st.dismissed = { id: normNum(st.card.num) + '/' + st.card.official, t: performance.now() };
  st.card = null; st.lg = null; st.ask = ''; votes.clear(); $('panel').hidden = true; $('nav').hidden = false; $('psa').hidden = true; guide.className = ''; say('Coloca la carta en el marco');
}
for (const k of ['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0', '⌫']) $('keys').append(el('button', { textContent: k, ariaLabel: k === '⌫' ? 'Borrar' : k, onclick: () => {
  if (k === '⌫') st.ask = st.ask.slice(0, -1); else if (k === ',') { if (!st.ask.includes(',')) st.ask = (st.ask || '0') + ','; } else if (/,\d\d$/.test(st.ask) || st.ask.replace(/,.*/, '').length >= 6 && !st.ask.includes(',')) return; else st.ask = st.ask === '0' ? k : st.ask + k;
  paint();
} }));
$('pClose').onclick = hide;
$('bSave').onclick = async () => {
  const c = st.card, p = price(), a = askN();
  try {
    await colPut({ uid: Date.now().toString(36) + Math.random().toString(36).slice(2, 7), lang: c.lang, set: c.set, setName: c.setName, num: c.num, official: c.official, name: c.name, version: st.vars[st.vi]?.label || '', pagado: a > 0 ? a : null, mercado: p?.trend ?? null, fecha: new Date().toISOString(), img: c.img || (st.shot ? '' : c.ref), foto: st.shot });
    navigator.storage?.persist?.(); toast('Guardada en Mi colección'); hide();
  } catch { toast('No se pudo guardar'); }
};

/* ---------- idioma ---------- */
const langUI = l => document.querySelectorAll('#langs button').forEach(b => { b.classList.toggle('on', b.dataset.l === l); b.setAttribute('aria-pressed', b.dataset.l === l); });
$('langs').onclick = async e => {                              // corrección a mano
  const l = e.target.dataset.l, c = st.card; if (!l || !c) return; st.lg = null; $('langs').dataset.auto = 'ok'; if (l === c.lang) return;
  if (l !== 'ja' && c.lang !== 'ja') { if (!swapLang(l)) toast(`No hay ${numLabel(c)} en ${LANG_LABEL[l]}`); return; }
  const list = (getIndex(l)?.by.get(c.official) || []).filter(s => s.m.has(normNum(c.num))).map(s => cardRef(l, s, s.m.get(normNum(c.num))));
  list.length ? choose(list) : toast(`No hay ${numLabel(c)} en ${LANG_LABEL[l]}`);
};

/* ---------- hojas ---------- */
document.querySelectorAll('.sheet .close').forEach(b => b.onclick = () => { b.closest('.sheet').hidden = true; });
function results(box, list) {
  box.replaceChildren(...list.map(c => {
    const im = c.img || c.ref ? el('img', { loading: 'lazy', alt: '', src: (c.img || c.ref) + '/low.webp' }) : el('span', { className: 'ph' });
    return el('button', { onclick: () => { document.querySelectorAll('.sheet').forEach(s => s.hidden = true); const f = box.id === 'chooseList' && st.pick; st.pick = null; show(c); if (f) autoLang(c, f); } }, im, el('span', {}, c.name, el('small', { textContent: [c.setName, c.code, numLabel(c), c.lang === 'ja' ? 'JP' : 'EN/ES'].filter(Boolean).join(' · ') })));
  }));
}
function choose(list, card = null) { st.pick = card; results($('chooseList'), list); $('choose').hidden = false; }
$('bFind').onclick = () => { $('find').hidden = false; st.shot = ''; $('q').focus(); find(); };
const find = () => {
  const q = $('q').value.trim(), cert = /^\d{7,10}$/.test(q); $('qPsa').hidden = true; if (cert) setPsa($('qPsa'), q);
  const l = cert ? [] : search(q, st.west); results($('found'), l);
  if (q && !l.length && !cert) $('found').append(el('p', { className: 'empty', textContent: 'Nada encontrado. Prueba con el número y el total, por ejemplo 099/086.' }));
};
$('q').oninput = find;
$('bSet').onclick = () => { $('sPct').value = st.pct; $('sInfo').textContent = LANGS.map(l => getIndex(l) ? `${LANG_LABEL[l]}: ${getIndex(l).sets.length} sets` : '').filter(Boolean).join(' · '); $('set').hidden = false; };
$('sPct').oninput = () => { const v = Math.round(+$('sPct').value); if (v >= 1 && v <= 100) { st.pct = LS.pct = v; if (st.card) paint(); } };
$('start').onclick = startCamera;
$('bTorch').onclick = async () => { const on = !$('bTorch').classList.contains('on'); try { await track.applyConstraints({ advanced: [{ torch: on }] }); $('bTorch').classList.toggle('on', on); } catch { toast('Linterna no disponible'); } };
$('bZoom').onclick = async () => { const z = $('bZoom').textContent === '1×' ? 2 : 1; try { await track.applyConstraints({ advanced: [{ zoom: z }] }); $('bZoom').textContent = z + '×'; } catch { toast('Zoom no disponible'); } };

/* ---------- colección ---------- */
let colFil = '';
async function drawCol() {
  const all = (await colAll()).sort((a, b) => b.fecha.localeCompare(a.fecha)), l = all.filter(c => !colFil || c.lang === colFil), sum = k => l.reduce((a, c) => a + (c[k] || 0), 0);
  document.querySelectorAll('#colF button').forEach(b => b.classList.toggle('on', b.dataset.f === colFil));
  $('colSum').textContent = l.length ? `${l.length} · pagado ${eur(sum('pagado'))} · mercado ${eur(sum('mercado'))}` : '';
  $('grid').replaceChildren(...(l.length ? l.map(c => {
    const im = el('img', { alt: '', loading: 'lazy', src: c.foto || (c.img ? c.img + '/low.webp' : 'icons/icon-192.png') }); if (c.img && c.foto) { const o = new Image; o.onload = () => { im.src = o.src; }; o.src = c.img + '/low.webp'; }
    let sure = 0; const del = el('button', { textContent: '✕', ariaLabel: 'Borrar ' + c.name, onclick: async () => { if (!sure) { sure = 1; del.textContent = '¿?'; setTimeout(() => { sure = 0; del.textContent = '✕'; }, 2500); return; } await colDel(c.uid); drawCol(); } });
    return el('div', { className: 'it' }, im, del, el('b', { textContent: c.name }), el('small', { textContent: [numLabel(c), LANG_LABEL[c.lang], c.version].filter(Boolean).join(' · ') }), el('small', { textContent: `Pagado ${eur(c.pagado)}` }), el('small', { textContent: `Mercado ${eur(c.mercado)}` }), el('small', { textContent: new Date(c.fecha).toLocaleDateString('es-ES') }));
  }) : [el('p', { className: 'empty', textContent: 'Aún no has guardado cartas.' })]));
}
$('bCol').onclick = () => { $('col').hidden = false; drawCol(); };
$('colF').onclick = e => { if (e.target.dataset.f != null) { colFil = e.target.dataset.f; drawCol(); } };
$('bExp').onclick = async () => {
  const name = `coleccion-tcg-${new Date().toISOString().slice(0, 10)}.json`, f = new File([JSON.stringify({ app: 'escaner-tcg', v: 1, cartas: await colAll() }, null, 1)], name, { type: 'application/json' });
  if (navigator.canShare?.({ files: [f] }) && matchMedia('(pointer:coarse)').matches) { try { await navigator.share({ files: [f] }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  const u = URL.createObjectURL(f); el('a', { href: u, download: name }).click(); setTimeout(() => URL.revokeObjectURL(u), 9000);
};
$('bImp').onclick = () => $('fImp').click();
$('fImp').onchange = async () => {
  try {
    const d = JSON.parse(await $('fImp').files[0].text()), s = (v, n = 120) => typeof v === 'string' ? v.slice(0, n) : '', num = v => typeof v === 'number' && isFinite(v) && v >= 0 ? v : null;
    const l = d.cartas.filter(c => c && LANGS.includes(c.lang) && s(c.name) && s(c.uid) && !isNaN(Date.parse(c.fecha))).map(c => ({ uid: s(c.uid, 40), lang: c.lang, set: s(c.set), setName: s(c.setName), num: s(c.num), official: num(c.official) || 0, name: s(c.name), version: s(c.version), pagado: num(c.pagado), mercado: num(c.mercado), fecha: new Date(c.fecha).toISOString(), img: /^https:\/\/assets\.tcgdex\.net\//.test(c.img) ? s(c.img, 200) : '', foto: /^data:image\/jpeg;base64,/.test(c.foto) ? s(c.foto, 200000) : '' }));
    await colPutAll(l); toast(`${l.length} cartas importadas`); drawCol();
  } catch { toast('Ese archivo no es una copia válida'); }
  $('fImp').value = '';
};

/* ---------- arranque ---------- */
layout(); say('Preparando…');
startCamera();
(async () => {
  try {
    await Promise.all([...LANGS.map(loadIndex), initOCR(m => { if (m.status.startsWith('loading') && !st.card) say('Descargando lector (solo la primera vez)…'); })]);
    if (!st.card) say('Coloca la carta en el marco');
  } catch (e) { say('El lector no ha podido cargarse. Usa «Buscar a mano».'); }
  setTimeout(offline, 1500);
  LANGS.reduce((p, l) => p.then(() => refreshSets(l)).catch(() => {}), Promise.resolve());
  for (;;) { try { await tick(); } catch (e) { console.warn(e); } await new Promise(r => setTimeout(r, st.card ? 500 : 90)); }
})();
/** Copia para usar sin conexión: se hace cuando ya se puede escanear, para no frenar el arranque. */
async function offline() {
  if (!('serviceWorker' in navigator)) return;
  try {
    await navigator.serviceWorker.register('sw.js'); await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) await new Promise(r => { navigator.serviceWorker.addEventListener('controllerchange', r, { once: true }); setTimeout(r, 4000); });
    for (const u of ocrFiles()) await fetch(u);
    document.documentElement.dataset.offline = 'listo';
  } catch { /* sin copia: la app sigue funcionando con red */ }
}
void analizadores;                                             // reservado para los módulos futuros
