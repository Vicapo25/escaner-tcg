;; Producto de una huella (int16) por n huellas del índice (int8), de 16 en 16 valores. Se compila con: node tools/build-wasm.mjs
(module (memory (export "m") 1)
  (func (export "dots") (param $q i32) (param $b i32) (param $n i32) (param $k i32) (param $o i32)
    (local $s v128) (local $v v128) (local $p i32) (local $e i32)
    (loop $card
      (local.set $s (v128.const i32x4 0 0 0 0)) (local.set $p (local.get $q)) (local.set $e (local.get $k))
      (loop $part
        (local.set $v (v128.load (local.get $b)))
        (local.set $s (i32x4.add (local.get $s) (i32x4.add
          (i32x4.dot_i16x8_s (i16x8.extend_low_i8x16_s (local.get $v)) (v128.load (local.get $p)))
          (i32x4.dot_i16x8_s (i16x8.extend_high_i8x16_s (local.get $v)) (v128.load offset=16 (local.get $p))))))
        (local.set $b (i32.add (local.get $b) (i32.const 16))) (local.set $p (i32.add (local.get $p) (i32.const 32)))
        (br_if $part (local.tee $e (i32.sub (local.get $e) (i32.const 1)))))
      (i32.store (local.get $o) (i32.add (i32.add (i32x4.extract_lane 0 (local.get $s)) (i32x4.extract_lane 1 (local.get $s))) (i32.add (i32x4.extract_lane 2 (local.get $s)) (i32x4.extract_lane 3 (local.get $s)))))
      (local.set $o (i32.add (local.get $o) (i32.const 4)))
      (br_if $card (local.tee $n (i32.sub (local.get $n) (i32.const 1)))))))
