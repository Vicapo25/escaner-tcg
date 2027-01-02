#!/bin/sh
# conv.c → texto para pegar en docs/js/red.js (const W). Hace falta clang con wasm-ld.
clang --target=wasm32 -O3 -msimd128 -fno-builtin -nostdlib -Wl,--no-entry -Wl,--export-memory -Wl,-z,stack-size=4096 -Wl,--strip-all -o "${1:-/tmp/conv.wasm}" "$(dirname "$0")/conv.c" && base64 -w0 "${1:-/tmp/conv.wasm}"
