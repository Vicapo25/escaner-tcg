// Segunda fuente de las fotos de Pokémon, por si TCGdex no responde. data/respaldo.json (tools/respaldo.mjs) dice dónde está la copia de cada carta.
const LIM = 'https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/', bare = n => String(n).replace(/^0+(?=\d)/, '');
/** El número como lo escribe Limitless: 001, TG1, y las promos sin letras. */
const lim = n => { const m = String(n).match(/^(SWSH|SM|XY|BW)?0*(\d+)$/); return m ? m[2].padStart(3, '0') : String(n).replace(/^([A-Z]+)0+(?=\d)/, '$1'); };
/** [pequeña, grande] a partir de un código de tools/fotos.mjs: «L» Limitless japonés, «p id/num» pokemontcg.io, «t123» TCGplayer. */
export const outer = (v, set, n) => { if (v === 'L') { const u = `${LIM}tpc/${set}/${set}_${bare(n)}_R_JP_`; return [u + 'SM.png', u + 'LG.png']; } const id = v.slice(1).trim(); return v[0] === 't' ? [`https://tcgplayer-cdn.tcgplayer.com/product/${id}_400w.jpg`, `https://tcgplayer-cdn.tcgplayer.com/product/${id}_in_1000x1000.jpg`] : v[0] === 'p' ? [`https://images.pokemontcg.io/${id}.png`, `https://images.pokemontcg.io/${id}_hires.png`] : null; };
/* TCGdex guarda las galerías en la carpeta de su colección; aquí van aparte */
const home = (B, l, set, n) => { const x = /^(TG|GG|SV)\d/.exec(n)?.[1].toLowerCase(), a = x && !set.endsWith(x) ? set + x : set; return `${l}|${a}`; };
/** Copia que se deja leer (la que necesita el escáner), o null. */
export function readable(B, l, set, n) { const o = B?.s?.[home(B, l, set, n)], v = o && (o[n] ?? o['*']); return v && v !== '-' && v !== 'L' ? outer(v.replace('#', bare(n)), set, n) : null; }
/** Todas las copias de una carta en ese idioma: [[pequeña, grande], …]. */
export function copies(B, l, set, n) {
  const out = [], k = home(B, l, set, n), a = B?.l?.[k]; if (a && !(Array.isArray(a) && a.indexOf(n) > 0)) { const c = [].concat(a)[0], u = `${LIM}tpci/${c}/${c}_${lim(n)}_R_${l.toUpperCase()}_`; out.push([u + 'SM.png', u + 'LG.png']); }
  const o = B?.s?.[k], v = o && (o[n] ?? o['*']); if (v && v !== '-') out.push(outer(v.replace('#', bare(n)), set, n)); return out;
}
/** El logo de un set occidental, en inglés. */
export const logo = (B, set) => { const o = B?.s?.['en|' + set] || {}, v = o['*'] || Object.values(o).find(x => x[0] === 'p'); return v?.[0] === 'p' ? `https://images.pokemontcg.io/${v.slice(2).split('/')[0]}/logo.png` : ''; };
