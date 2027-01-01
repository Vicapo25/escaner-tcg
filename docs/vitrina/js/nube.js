// Copia automática: tras cada cambio, la colección se guarda sola en un repositorio PRIVADO de GitHub de su dueño. Sin servidor nuestro.
// La llave vive aparte (localStorage.nube) y nunca entra en las copias. Ante la duda no se sube nada: se para y se pregunta.
import { items, binders, cfg, pack, emit, onChange } from './store.js';
const API = 'https://api.github.com', FILE = 'kartoteca.json', LS = 'nube', DAY = 864e5; export const REPO = 'kartoteca-copia';
export const NEW_REPO = `https://github.com/new?name=${REPO}&description=Copia+de+mi+Kartoteca&visibility=private`, NEW_KEY = `https://github.com/settings/personal-access-tokens/new?name=Kartoteca&description=Copia+de+mis+cartas&contents=write&expires_in=none`;
/** who = cuenta · sha = versión que conocemos · next = la que íbamos a dejar · rev = último cambio copiado · db = base de datos de la que salió · n, b = cartas y binders · err = por qué está parada */
export const state = () => { try { return JSON.parse(localStorage[LS] || '{}') || {}; } catch { return {}; } };
const save = o => { localStorage[LS] = JSON.stringify({ ...state(), ...o }); dispatchEvent(new Event('nube')); emit(); };
export const on = () => !!state().key;
export const WHY = { clave: 'GitHub ya no acepta la llave: se anuló o ha caducado. Crea otra y pégala.', permiso: 'La llave no puede escribir. Crea otra con el enlace del paso 2, sin cambiar los permisos.', almacen: `No encuentro «${REPO}» en tu cuenta, o la llave no tiene permiso para verlo.`, publico: `«${REPO}» es público y cualquiera vería tus cartas. Ponlo en privado en GitHub.`, otra: 'Hay una copia más nueva, hecha desde otro móvil o navegador.', elige: 'Ya había una copia guardada. Elige qué hacer con ella.', falta: 'En este móvil faltan las cartas que hay en la copia. No la he tocado.' };
const oops = (code, e) => Object.assign(new Error(code), { code, status: e?.status }), cards = l => l.reduce((a, i) => a + (i.qty || 0), 0);

async function call(path, { key = state().key, accept = 'application/vnd.github+json', ...o } = {}) {
  const r = await fetch(API + path, { cache: 'no-store', signal: AbortSignal.timeout(45000), ...o, headers: { Authorization: `Bearer ${key}`, Accept: accept, ...(o.body && { 'Content-Type': 'application/json' }) } });
  if (r.ok) return /raw/.test(accept) ? r.text() : r.json();
  const m = String((await r.json().catch(() => 0))?.message || ''); throw Object.assign(new Error(m || 'GitHub ' + r.status), { status: r.status, later: r.status === 429 || r.status >= 500 || /rate limit|abuse/i.test(m) });
}
const at = who => `/repos/${who}/${REPO}`, RAW = 'application/vnd.github.raw+json';
const shop = async (who, key) => { let r; try { r = await call(at(who), { key }); } catch (e) { throw e.status === 404 ? oops('almacen', e) : e; } if (!r.private) throw oops('publico'); };
/** La versión que hay ahora en el almacén, o null si aún no hay ninguna. */
const head = async (who, key) => { try { return (await call(`${at(who)}/contents/`, { key })).find(f => f.name === FILE)?.sha || null; } catch (e) { if (e.status === 404) return null; throw e; } };
const parse = t => { let j; try { j = JSON.parse(t); } catch { /* ilegible */ } return j?.app === 'vitrina' && Array.isArray(j.items) ? j : null; };
/** El mismo nombre que le pone git a un contenido: así sabemos si lo que hay allí es lo que subimos nosotros. */
const shaOf = async b => { const h = new TextEncoder().encode(`blob ${b.length}\0`), a = new Uint8Array(h.length + b.length); a.set(h); a.set(b, h.length); return [...new Uint8Array(await crypto.subtle.digest('SHA-1', a))].map(x => x.toString(16).padStart(2, '0')).join(''); };
const b64 = b => new Promise((ok, ko) => { const r = new FileReader(); r.onload = () => ok(r.result.slice(r.result.indexOf(',') + 1)); r.onerror = () => ko(r.error); r.readAsDataURL(new Blob([b])); });

let busy = null, timer = 0, due = 0, fails = 0, checked = false;
const behind = (s = state()) => cfg.rev !== s.rev, old = (s = state()) => items.size > 0 && Date.now() - (s.at || 0) > DAY;   // una al día aunque no cambie nada: lleva el historial de precios
const plan = ms => { const t = Date.now() + ms; if (timer && due <= t) return; clearTimeout(timer); due = t; timer = setTimeout(() => { timer = 0; upload().catch(() => {}); }, ms); };
/** Copia ahora. force = la persona lo ha pedido (lanza si no se puede). sure = ya ha dicho que vale lo de este móvil. */
export function upload(force, sure) { return busy ??= send(force, sure).finally(() => { busy = null; dispatchEvent(new Event('nube')); }); }
async function send(force, sure) {
  const s = state(); if (!s.key || s.err && !force) return false; clearTimeout(timer); timer = 0;
  try {
    if (!sure && s.n > 0 && (!items.size || s.db && s.db !== cfg.id)) throw oops('falta');
    if (!checked) { await shop(s.who); checked = true; }
    const rev = cfg.rev, n = cards([...items.values()]), b = binders.size, bytes = new TextEncoder().encode(JSON.stringify(await pack())), next = await shaOf(bytes), content = await b64(bytes);
    const put = sha => { localStorage[LS] = JSON.stringify({ ...state(), next }); return call(`${at(s.who)}/contents/${FILE}`, { method: 'PUT', body: JSON.stringify({ message: `${n} ${n === 1 ? 'carta' : 'cartas'} · ${b} ${b === 1 ? 'binder' : 'binders'}`, content, ...(sha && { sha }) }) }); };
    try { await put(s.sha); } catch (e) {
      if (e.status !== 409 && e.status !== 422) throw e; const h = await head(s.who);
      if (h === next) { /* ya estaba: se perdió la respuesta, no la copia */ } else if (!h || h === s.next) await put(h); else if (h === s.sha) { e.later = true; throw e; } else { localStorage[LS] = JSON.stringify({ ...state(), next: s.next }); throw oops('otra', e); }
    }
    if (state().key !== s.key) return false; fails = 0; save({ sha: next, rev, n, b, db: cfg.id, at: Date.now(), err: '' }); if (behind()) plan(2e4); return true;
  } catch (e) {
    if (state().key !== s.key) return false; const code = e.code || (e.later ? '' : e.status === 401 ? 'clave' : e.status === 403 ? 'permiso' : e.status === 404 ? 'almacen' : '');
    if (code) { checked = false; save({ err: code }); throw oops(code, e); } plan([6e4, 3e5, 9e5][Math.min(fails++, 2)]); if (force) throw e; return false;
  }
}

/** Días sin poder copiar cuando ya son demasiados (sin conexión, un bloqueador…), o 0. */
export const stuck = (s = state()) => { const d = Math.floor((Date.now() - (s.at || 0)) / DAY); return s.key && s.at && !s.err && behind(s) && d > 2 ? d : 0; };

/** Pone la llave. Devuelve la copia que ya hubiera (para preguntar antes de tocar nada) o null si ya ha copiado. */
export async function connect(key) {
  let who; try { who = (await call('/user', { key })).login; } catch (e) { throw e.status === 401 ? oops('clave', e) : e; } await shop(who, key); checked = true;
  const s = state(), h = await head(who, key), mine = h && s.who === who && (h === s.sha || h === s.next), j = h && !mine ? parse(await call(`${at(who)}/git/blobs/${h}`, { key, accept: RAW })) : null;
  if (j && (j.items.length || j.binders?.length)) { save({ key, who, sha: null, next: null, rev: null, n: cards(j.items), at: j.at, err: 'elige' }); return { ...j, sha: h }; }
  save({ key, who, sha: h, err: '', ...(!mine && { next: null, n: 0, rev: null, db: cfg.id }) }); await upload(true); return null;
}
/** La última copia del almacén, con su sha. */
export async function latest() { const { who } = state(), h = await head(who), j = h && parse(await call(`${at(who)}/git/blobs/${h}`, { accept: RAW })); return j ? { ...j, sha: h } : null; }
/** Ya se ha decidido qué hacer con lo que había (lo viejo queda en el historial del almacén): se sigue desde ahí. */
export const settle = sha => { save({ sha, next: null, err: '', rev: null, db: cfg.id }); return upload(true, true); };
export const versions = async () => { const l = await call(`${at(state().who)}/commits?path=${FILE}&per_page=60`); return l.map(c => ({ id: c.sha, at: Date.parse(c.commit.committer.date), t: c.commit.message.split('\n')[0] })); };
export const version = async id => parse(await call(`${at(state().who)}/contents/${FILE}?ref=${id}`, { accept: RAW }));
/** Quita la llave de este móvil. Lo copiado se queda en el almacén. */
export function leave() { clearTimeout(timer); timer = 0; checked = false; save({ key: '', err: '' }); }

export function start() {
  const look = ms => { const s = state(); if (s.key && !s.err && navigator.onLine && (behind(s) || old(s))) plan(ms); };
  onChange(() => { const s = state(); if (s.key && !s.err && behind(s)) plan(Math.max(2e4, (s.at || 0) + 12e4 - Date.now())); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) return look(3000); const s = state(); if (s.key && !s.err && behind(s) && navigator.onLine) upload().catch(() => {}); });
  addEventListener('online', () => look(2000)); addEventListener('storage', e => { if (e.key === LS) { dispatchEvent(new Event('nube')); emit(); } }); look(6000);
}
