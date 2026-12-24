// Señales de carta falsa: la carta de la cámara contra la imagen oficial de la misma carta. Solo busca lo que no cuadra; que no salga nada no prueba que sea auténtica. Sin DOM.
import { align, grays } from './align.js'; import { warp } from './see.js'; import { strokes, gray, ncc, PW, PH, BW, BH } from './print.js';
const mid = a => { a.sort((x, y) => x - y); return a.length ? a[a.length >> 1] : null; };
/** Bloques con trazo de una zona [x0, y0, x1, y1] en partes de la carta: donde la imagen oficial está vacía no hay nada que comparar. */
function zone(P, [x0, y0, x1, y1], dx, dy) { const l = []; for (let y = y0 * PH | 0; y + BH <= y1 * PH; y += dy) for (let x = x0 * PW | 0; x + BW <= x1 * PW; x += dx) { let q = 0; for (let j = 0; j < BH; j++) for (let i = 0; i < BW; i++) q += P.s[(y + j) * PW + x + i] ** 2; if (q / (BW * BH) > .35) l.push([x, y]); } return l; }
/* Los PS van arriba a la derecha en todas las épocas; el nombre, a su izquierda, dice si esa franja se ve bien */
const HP = [.7, .03, .89, .088], NAME = [.17, .03, .6, .088], ART = [.12, .16, .88, .44];
/** P: imagen oficial ({ s: trazo, T: plantilla, d: RGBA de PW×PH }). Devuelve { w, art, name, hp, color, gold } o null si no encaja. */
export function check(img, quad, P, skip) {
  const r = align(grays(img), quad, P.T, { from: 1, to: 2, turns: 7 }); if (!r || r.score < .5 || r.seen < .97) return null;
  const q = r.quad, w = (Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]) + Math.hypot(q[2][0] - q[3][0], q[2][1] - q[3][1])) / 2, d = warp(img.d, img.w, img.h, q, PW, PH), C = strokes(gray(d, PW * PH));
  const like = ([x, y]) => { let v = -1; for (let j = -4; j <= 4; j++) for (let i = -5; i <= 5; i++) { const X = x + i, Y = y + j; if (X >= 0 && Y >= 0 && X + BW <= PW && Y + BH <= PH) v = Math.max(v, ncc(P.s, C, x, y, i, j)); } return v; };
  // lo que tapa una pegatina con el precio no cuenta; sobre los PS decide el fondo (`odd`), porque un número falso también parece un precio
  const hit = (a, b) => skip && a[0] < skip[2] && a[2] > skip[0] && a[1] < skip[3] && a[3] > skip[1], score = (z, a, b) => mid(zone(P, z, a, b).filter(([x, y]) => z === HP || !hit([x / PW, y / PH, (x + BW) / PW, (y + BH) / PH])).map(like));
  /* color: cuánto del color oficial se conserva (1 = todo, 0 = la carta es de un solo tono) y cuánto tira a dorado */
  const cells = (o) => { const l = []; for (let y = 0; y < 14; y++) for (let x = 0; x < 10; x++) { let R = 0, G = 0, B = 0, n = 0; for (let j = 4; j < 44; j += 5) for (let i = 4; i < 44; i += 5) { const p = ((y * 47 + j + 6) * PW + x * 47 + i + 5) * 4; R += o[p]; G += o[p + 1]; B += o[p + 2]; n++; } const s = (R + G + B) / 3 + n * 8; l.push([(R - G) / s, (B - G) / s, s / n]); } return l; };
  const a = cells(P.d), b = cells(d); let sab = 0, saa = 0, sbb = 0; const gold = mid(b.map(v => v[0] - v[1])); for (const k of [0, 1]) { const ma = mid(a.map(v => v[k])), mb = mid(b.map(v => v[k])); for (let i = 0; i < a.length; i++) { const u = a[i][k] - ma, v = b[i][k] - mb; sab += u * v; saa += u * u; sbb += v * v; } }
  // algo pegado sobre los PS (una etiqueta con el precio) cambia el fondo de esa esquina; un número falso, no
  const ch = [0, 1].map(k => mid(b.map((v, i) => v[k] - a[i][k]))), lum = mid(b.map((v, i) => v[2] / a[i][2])), odd = [7, 8, 17, 18].filter(i => Math.hypot(b[i][0] - a[i][0] - ch[0], b[i][1] - a[i][1] - ch[1]) > .16 || b[i][2] / a[i][2] > lum * 1.4 || b[i][2] / a[i][2] < lum / 1.8).length;
  return { w, art: score(ART, 48, 28), name: score(NAME, 24, 9), hp: odd > 2 ? null : score(HP, 12, 7), odd, rich: Math.sqrt(saa / a.length), color: sab / (saa || 1), hue: sab / Math.sqrt(saa * sbb || 1), gold };
}
/** Acumula miradas. Una sola no basta: un reflejo tapa los PS o tiñe la carta un momento. */
export class Doubt {
  constructor() { this.n = 0; this.hp = [0, 0]; this.metal = [0, 0]; }
  add(z) {
    if (!z || z.w < 330 || !(z.art > .62)) return this; this.n++;
    if (z.hp != null && z.name > .7) { this.hp[1]++; if (z.hp < .5 && z.hp < z.name * .55) this.hp[0]++; }
    if (z.rich > .1) { this.metal[1]++; if (z.color < .15 && z.hue < .3 && z.gold > .4) this.metal[0]++; }
    return this;
  }
  /** { ready, hp, metal }: ready cuando hay bastantes miradas; hp y metal, si esa señal se repite en casi todas. */
  result() { const sure = ([a, n]) => n >= 4 && a >= n * .75; return { ready: this.n >= 4, seen: [this.hp[1] >= 4, this.metal[1] >= 4], hp: sure(this.hp), metal: sure(this.metal) }; }
}
