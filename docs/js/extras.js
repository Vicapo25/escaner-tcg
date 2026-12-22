// Estructura para lo que vendrá después. Nada de esto está activo.
// Cada analizador recibirá el canvas de la carta recortada y devolverá [{etiqueta, valor, confianza}].
export const analizadores = [
  { id: 'uv', nombre: 'Luz UV en slabs PSA', activo: false, analizar: null },
  { id: 'pregradeo', nombre: 'Pregradeo: centrado, esquinas y bordes', activo: false, analizar: null },
  { id: 'avisos', nombre: 'Posibles defectos o falsificaciones', activo: false, analizar: null },
];
