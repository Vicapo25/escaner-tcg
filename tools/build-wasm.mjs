// Compila tools/dots.wat e imprime el módulo en base64 para docs/js/art.js. Necesita `npm i wabt` (WABT=ruta si está en otra carpeta).
import fs from 'fs'; import { createRequire } from 'module';
const wabt = await createRequire(process.env.WABT || import.meta.url)('wabt')(), m = wabt.parseWat('dots.wat', fs.readFileSync(new URL('dots.wat', import.meta.url), 'utf8'), { simd: true }); m.validate(); console.log(Buffer.from(m.toBinary({}).buffer).toString('base64'));
