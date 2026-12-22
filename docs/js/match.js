// Convierte texto de OCR en cartas que existen de verdad en el índice.
import { getIndex, LANGS, normNum, cardRef } from './data.js';

const exists = (num, den) => LANGS.some(l => getIndex(l)?.by.get(den)?.some(s => s.m.has(num)));

/** Texto de OCR → [{num, den, w}] válidos. La barra se lee a veces como 7, 1 o desaparece. */
export function parseNumber(txt) {
  const t = txt.replace(/[^\d/]/g, ''), out = new Map();
  const add = (a, b, w) => { const num = normNum(a), den = +b; if (+a > 0 && den > 9 && exists(num, den)) { const k = num + '/' + den; if (!out.has(k) || out.get(k).w < w) out.set(k, { num, den, w }); } };
  for (const m of t.matchAll(/(\d{1,3})\/(\d{2,3})(?!\d)/g)) add(m[1], m[2], m[1].length === 3 ? 1 : .8);
  for (const m of t.matchAll(/(\d{1,3})\/[17](\d{3})(?!\d)/g)) add(m[1], m[2], .6);
  if (!t.includes('/')) {
    const m3 = t.match(/^(\d{1,3})(\d{3})$/), mx = t.match(/^(\d{1,3})[17](\d{3})$/);
    if (m3) add(m3[1], m3[2], m3[1].length === 3 ? .7 : .35);
    if (mx) add(mx[1], mx[2], mx[1].length === 3 ? .6 : .35);
  }
  return [...out.values()].sort((a, b) => b.w - a.w);
}

const clean = s => s.toUpperCase().replace(/[^A-Z0-9]/g, '');
const SAME = [['0', 'O', 'D', 'Q'], ['1', 'I', 'L', 'J'], ['5', 'S'], ['8', 'B'], ['2', 'Z'], ['6', 'G'], ['9', 'P', 'Q'], ['V', 'Y'], ['7', 'T'], ['4', 'A'], ['K', 'X', 'R'], ['W', 'M', 'H'], ['C', 'G', 'O'], ['E', 'F']];
const cost = (a, b) => a === b ? 0 : SAME.some(g => g.includes(a) && g.includes(b)) ? .35 : 1;
/** 1 = el código aparece tal cual dentro del texto; 0 = nada que ver. */
export function codeScore(text, code) {
  const t = clean(text), c = clean(code); if (!t || c.length < 2) return 0;
  let prev = new Array(t.length + 1).fill(0);                  // subcadena libre en el texto
  for (let i = 1; i <= c.length; i++) { const cur = [i]; for (let j = 1; j <= t.length; j++) cur[j] = Math.min(prev[j - 1] + cost(c[i - 1], t[j - 1]), prev[j] + 1, cur[j - 1] + 1); prev = cur; }
  return Math.max(0, 1 - Math.min(...prev) / c.length);
}
/** Cuántas de estas palabras aparecen en el texto, aunque estén algo mal leídas. */
export const wordHits = (text, words) => { const t = text.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); return words.reduce((n, w) => n + (codeScore(t, w) >= (w.length > 6 ? .84 : .93)), 0); };
/** Idioma impreso junto al código ("BLK EN", "WHT ES"). */
export function langHint(text) {
  const w = text.toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim();
  if (/^.{2,}ES$|\bES\b/.test(w)) return 'es'; if (/^.{2,}EN$|\bEN\b/.test(w)) return 'en'; return null;
}

/** Cartas posibles para num/den, puntuadas con el código y el idioma leídos junto al número. */
export function candidates(num, den, codes = []) {
  const out = [], hints = codes.map(langHint).filter(Boolean), es = hints.filter(h => h === 'es').length, en = hints.length - es;
  for (const lang of LANGS) for (const s of getIndex(lang)?.by.get(den) || []) {
    const c = s.m.get(num); if (!c) continue;
    const r = cardRef(lang, s, c), code = Math.max(0, ...codes.map(t => codeScore(t, r.code)));
    let score = code;
    if (lang === 'es' && es > en) score += .5; if (lang === 'en' && en > es) score += .5;
    out.push({ ...r, codeS: code, en, es, score });
  }
  return out.sort((a, b) => b.score - a.score);
}

const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/** Búsqueda manual en los tres idiomas. EN y ES comparten carta: sale una sola vez, en `west`. */
export function search(q, west = 'es', max = 60) {
  const all = [...searchIn(q, west, max), ...searchIn(q, west === 'es' ? 'en' : 'es', max), ...searchIn(q, 'ja', max)], seen = new Set();
  return all.sort((a, b) => b[0] - a[0]).map(x => x[1]).filter(c => { const k = (c.lang === 'ja' ? 'ja|' : 'w|') + c.set + '|' + c.num; return !seen.has(k) && seen.add(k); }).slice(0, max);
}
/** Por ejemplo "099/086", "BLK 99", "larvesta", "SV11B 103". */
function searchIn(q, lang, max) {
  q = q.trim(); const ix = getIndex(lang); if (!ix || q.length < 1) return [];
  const nm = q.match(/([A-Za-z]{0,3}\d{1,3})\s*\/\s*[A-Za-z]{0,3}(\d{1,3})/), rest = plain(nm ? q.replace(nm[0], ' ') : q).split(/\s+/).filter(Boolean), out = [];
  for (const s of ix.sets) {
    if (nm && s.o !== +nm[2]) continue;
    const code = plain(lang === 'ja' ? s.id : s.a), sn = plain(s.n);
    for (const c of s.c) {
      if (nm && normNum(c[0]) !== normNum(nm[1])) continue;
      const name = plain(c[1]); let pts = 0;
      const ok = rest.every(t => { if (t === code || t === s.id.toLowerCase()) return pts += 3; if (!nm && /\d/.test(t) && normNum(c[0]) === normNum(t)) return pts += 2; if (name.startsWith(t)) return pts += 2; if (name.includes(t)) return pts += 1; return t.length > 2 && sn.includes(t) && (pts += .5); });
      if (ok) out.push([pts, cardRef(lang, s, c)]);
    }
  }
  return out.sort((a, b) => b[0] - a[0]).slice(0, max);
}
