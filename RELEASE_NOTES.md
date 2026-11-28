## Storyboarder 3.1.0 (fork)

### Novedades

- **Estabilizador de trazo ajustable** (tipo "lazy brush" / cuerda): suaviza el pulso para dibujar curvas limpias.
  - Intensidad de `~0` (desactivado, comportamiento original) a `~100`, en la barra de herramientas junto al tamaño y la opacidad del pincel (arrastra el valor).
  - Atajos: `;` baja y `'` sube la intensidad (de 10 en 10). Se pueden cambiar en el keymap (`drawing:stabilizer:dec` / `drawing:stabilizer:inc`). También está en el menú **Tools**.
  - El trazo siempre termina en el punto real donde levantas el lápiz, y la presión también se suaviza.
  - Funciona con todos los pinceles, con el motor HQ activado o desactivado, y respeta las líneas rectas con `Shift`.
  - Opción **Preferences → Stabilize Eraser** para aplicarlo también a la goma (desactivada por defecto).
  - El valor se guarda en las preferencias.

### Arreglos

- **Curvas "a tramos" con tableta gráfica.** Chromium solo entrega un evento de puntero por frame y agrupa en él el resto de muestras de la tableta. Storyboarder solo usaba ese evento, así que las curvas rápidas se construían con muy pocos puntos y salían facetadas (más aún con el motor HQ, cuando bajan los fps). Ahora se usan todas las muestras (`getCoalescedEvents`), y las curvas salen redondas sin coste extra apreciable.

### Notas

- El instalador **no está firmado**: Windows SmartScreen puede avisar al ejecutarlo ("Más información" → "Ejecutar de todas formas").
- Las actualizaciones automáticas ahora buscan versiones nuevas en las releases de este fork (antes apuntaban al proyecto original de Wonder Unit).
