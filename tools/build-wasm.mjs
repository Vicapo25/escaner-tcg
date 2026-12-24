// Compila tools/dots.wat (docs/js/art.js) o, con el argumento `conv`, tools/conv.wat (docs/js/tag.js) e imprime el módulo en base64. Necesita `npm i wabt` (WABT=ruta si está en otra carpeta).
import fs from 'fs'; import { createRequire } from 'module';
const f = (process.argv[2] || 'dots') + '.wat', wabt = await createRequire(process.env.WABT || import.meta.url)('wabt')(), m = wabt.parseWat(f, fs.readFileSync(new URL(f, import.meta.url), 'utf8'), { simd: true, bulk_memory: true }); m.validate(); console.log(Buffer.from(m.toBinary({}).buffer).toString('base64'));
