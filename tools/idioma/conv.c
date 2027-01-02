// El paso que más cuesta de las redes de idioma, con las instrucciones rápidas del procesador. Se compila con compilar.sh y va dentro de docs/js/red.js.
#include <wasm_simd128.h>
extern unsigned char __heap_base;
__attribute__((export_name("base"))) unsigned base(void) { return ((unsigned)&__heap_base + 15) & ~15u; }
// d: entrada c×h×w; K: O filtros de n4 números (c·k·k, rellenos con ceros hasta un múltiplo de 4); b: O sesgos; v: sitio para una ventana; r: salida O×Y×X
__attribute__((export_name("conv"))) void conv(const float *d, int c, int h, int w, int k, int st, int p, int O, const float *K, const float *b, float *v, float *r, int Y, int X) {
  const int n = c * k * k, n4 = (n + 3) & ~3, N = h * w, S = Y * X; for (int i = n; i < n4; i++) v[i] = 0;
  for (int y = 0; y < Y; y++) for (int x = 0; x < X; x++) {
    const int yy = y * st - p, xx = x * st - p; float *t = v;
    if (yy >= 0 && xx >= 0 && yy + k <= h && xx + k <= w) { for (int m = 0; m < c; m++) { const float *q = d + m * N + yy * w + xx; for (int j = 0; j < k; j++, q += w) for (int i = 0; i < k; i++) *t++ = q[i]; } }
    else for (int m = 0; m < c; m++) for (int j = 0; j < k; j++) for (int i = 0; i < k; i++) { const int a = yy + j, e = xx + i; *t++ = a < 0 || e < 0 || a >= h || e >= w ? 0 : d[m * N + a * w + e]; }
    const float *z = K; for (int o = 0; o < O; o++) { v128_t s = wasm_f32x4_splat(0), u = s; int i = 0; for (; i + 7 < n4; i += 8, z += 8) { s = wasm_f32x4_add(s, wasm_f32x4_mul(wasm_v128_load(v + i), wasm_v128_load(z))); u = wasm_f32x4_add(u, wasm_f32x4_mul(wasm_v128_load(v + i + 4), wasm_v128_load(z + 4))); } if (i < n4) { s = wasm_f32x4_add(s, wasm_f32x4_mul(wasm_v128_load(v + i), wasm_v128_load(z))); z += 4; } s = wasm_f32x4_add(s, u);
      float q = b[o] + wasm_f32x4_extract_lane(s, 0) + wasm_f32x4_extract_lane(s, 1) + wasm_f32x4_extract_lane(s, 2) + wasm_f32x4_extract_lane(s, 3); r[o * S + y * X + x] = q > 0 ? q : 0; }
  }
}
