;; Convolución con salida en grupos de 4 canales, para docs/js/tag.js. Se compila con: node tools/build-wasm.mjs conv
;; Suma en $a (O valores) cada entrada por su fila de pesos; al acabar el punto aplica ReLU y lo guarda.
(module (memory (export "m") 1)
  (func (export "conv") (param $d i32) (param $h i32) (param $w i32) (param $c i32) (param $K i32) (param $B i32) (param $o i32) (param $kh i32) (param $kw i32) (param $O i32) (param $s i32) (param $D i32) (param $pt i32) (param $pl i32) (param $H i32) (param $W i32) (param $dw i32) (param $relu i32)
    (local $y i32) (local $x i32) (local $j i32) (local $i i32) (local $yy i32) (local $xx i32) (local $p i32) (local $e i32) (local $k i32) (local $q i32) (local $end i32) (local $v f32) (local $V v128) (local $n i32) (local $Ob i32) (local $cb i32)
    (local.set $Ob (i32.shl (local.get $O) (i32.const 2))) (local.set $cb (i32.shl (local.get $c) (i32.const 2)))
    (loop $ly (local.set $x (i32.const 0))
      (loop $lx
        (memory.copy (local.get $o) (local.get $B) (local.get $Ob)) (local.set $end (i32.add (local.get $o) (local.get $Ob))) (local.set $j (i32.const 0))
        (loop $lj
          (local.set $yy (i32.add (i32.sub (i32.mul (local.get $y) (local.get $s)) (local.get $pt)) (i32.mul (local.get $j) (local.get $D))))
          (if (i32.lt_u (local.get $yy) (local.get $h)) (then (local.set $i (i32.const 0))
            (loop $li
              (local.set $xx (i32.add (i32.sub (i32.mul (local.get $x) (local.get $s)) (local.get $pl)) (i32.mul (local.get $i) (local.get $D))))
              (if (i32.lt_u (local.get $xx) (local.get $w)) (then
                (local.set $p (i32.add (local.get $d) (i32.mul (i32.add (i32.mul (local.get $yy) (local.get $w)) (local.get $xx)) (local.get $cb))))
                (local.set $n (i32.add (i32.mul (local.get $j) (local.get $kw)) (local.get $i)))
                (if (local.get $dw) (then
                  (local.set $k (i32.add (local.get $K) (i32.mul (local.get $n) (local.get $Ob)))) (local.set $q (local.get $o))
                  (loop $a (v128.store (local.get $q) (f32x4.add (v128.load (local.get $q)) (f32x4.mul (v128.load (local.get $p)) (v128.load (local.get $k)))))
                    (local.set $p (i32.add (local.get $p) (i32.const 16))) (local.set $k (i32.add (local.get $k) (i32.const 16))) (br_if $a (i32.lt_u (local.tee $q (i32.add (local.get $q) (i32.const 16))) (local.get $end)))))
                (else
                  (local.set $k (i32.add (local.get $K) (i32.mul (i32.mul (local.get $n) (local.get $c)) (local.get $Ob)))) (local.set $e (i32.add (local.get $p) (local.get $cb)))
                  (loop $m
                    (local.set $v (f32.load (local.get $p)))
                    (if (f32.eq (local.get $v) (f32.const 0)) (then (local.set $k (i32.add (local.get $k) (local.get $Ob))))
                    (else (local.set $V (f32x4.splat (local.get $v))) (local.set $q (local.get $o))
                      (loop $b (v128.store (local.get $q) (f32x4.add (v128.load (local.get $q)) (f32x4.mul (local.get $V) (v128.load (local.get $k)))))
                        (local.set $k (i32.add (local.get $k) (i32.const 16))) (br_if $b (i32.lt_u (local.tee $q (i32.add (local.get $q) (i32.const 16))) (local.get $end))))))
                    (br_if $m (i32.lt_u (local.tee $p (i32.add (local.get $p) (i32.const 4))) (local.get $e))))))))
              (br_if $li (i32.lt_u (local.tee $i (i32.add (local.get $i) (i32.const 1))) (local.get $kw))))))
          (br_if $lj (i32.lt_u (local.tee $j (i32.add (local.get $j) (i32.const 1))) (local.get $kh))))
        (if (local.get $relu) (then (local.set $q (local.get $o))
          (loop $r (v128.store (local.get $q) (f32x4.max (v128.load (local.get $q)) (v128.const f32x4 0 0 0 0))) (br_if $r (i32.lt_u (local.tee $q (i32.add (local.get $q) (i32.const 16))) (local.get $end))))))
        (local.set $o (local.get $end))
        (br_if $lx (i32.lt_u (local.tee $x (i32.add (local.get $x) (i32.const 1))) (local.get $W))))
      (br_if $ly (i32.lt_u (local.tee $y (i32.add (local.get $y) (i32.const 1))) (local.get $H))))))
