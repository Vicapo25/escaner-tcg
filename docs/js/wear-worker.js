import { inspect } from './wear.js';
onmessage = ({ data: m }) => { let r = null; try { r = inspect({ d: new Uint8ClampedArray(m.buf), w: m.w, h: m.h }, m.quad); } catch (e) { console.warn(e); } postMessage({ id: m.id, r: r && { cells: r.cells } }); };
