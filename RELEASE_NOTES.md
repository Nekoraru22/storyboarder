## Storyboarder 3.1.1 (fork)

### Arreglos

- **Curvas redondas con tableta gráfica, también en Windows.** En Windows, Chromium solo recibe las muestras del lápiz que lee antes de que el sistema las agrupe, así que en trazos rápidos siguen llegando pocos puntos. El motor trazaba una curva que pasa exactamente por cada punto (Catmull-Rom), y eso concentra la curvatura en las muestras y deja los "tramos". Ahora cada trazo a mano alzada pasa por un suavizado de curva (B-spline cuadrática entre puntos medios) que reparte la curvatura: con las mismas muestras, los picos de curvatura bajan de 2–2,6× a 1,1–1,25× la media. Con muchas muestras el resultado es prácticamente el mismo que antes.
- **Menús sin traducir** (`menu.file.title`, `menu.edit.title`…) en la primera ejecución tras instalar. Los idiomas se intentaban cargar antes de crear el fichero de configuración de idioma. Era un fallo heredado del proyecto original.

## Storyboarder 3.1.0 (fork)

### Novedades

- **Estabilizador de trazo ajustable** (tipo "lazy brush" / cuerda): suaviza el pulso para dibujar curvas limpias.
  - Intensidad de `~0` (desactivado) a `~100`, en la barra de herramientas junto al tamaño y la opacidad del pincel (arrastra el valor).
  - Atajos: `;` baja y `'` sube la intensidad (de 10 en 10). Se pueden cambiar en el keymap (`drawing:stabilizer:dec` / `drawing:stabilizer:inc`). También está en el menú **Tools**.
  - El trazo siempre termina en el punto real donde levantas el lápiz, y la presión también se suaviza.
  - Funciona con todos los pinceles, con el motor HQ activado o desactivado, y respeta las líneas rectas con `Shift`.
  - Opción **Preferences → Stabilize Eraser** para aplicarlo también a la goma (desactivada por defecto).
  - El valor se guarda en las preferencias.

### Arreglos

- Se usan todas las muestras del lápiz que Chromium agrupa en cada evento (`getCoalescedEvents`), en vez de solo una por frame.

### Notas

- El instalador **no está firmado**: Windows SmartScreen puede avisar al ejecutarlo ("Más información" → "Ejecutar de todas formas").
- Las actualizaciones automáticas buscan versiones nuevas en las releases de este fork. Para que funcionen, las releases deben usar tags tipo `v3.1.1`.
