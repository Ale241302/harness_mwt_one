# Carril de navegador — E1 sobre `faberloom.ai`

- Entorno: `https://faberloom.ai`, build `00ed0daaafe9b36dbcb7f91267c0a2b79e381732` (verificado en `/healthz`).
- Sesión: identidad del CEO, tema oscuro y claro, ventanas de 1440 × 900 y 375 × 844; Chromium 149 vía Playwright.
- Fecha: 1-dic-2026.
- Capturas: `evidence/W1/browser/01-*.jpeg` a `10-*.jpeg`.

## Lo que se verificó

### W1.7 — «¿Dónde quedó?» en producción

- La tarjeta aparece como primera tarjeta de **Configuración y acceso** (`#ajustes`), con el subtítulo «Lo que E1 movió en FaberLoom, no solo en este Space» y el botón **Ver qué cambió** (`06-donde-quedo-card.jpeg`).
- El botón abre la tabla modal con las filas de E1; se leen «Antes», «Ahora» y «Qué pasó» y el número de ola en cada fila (`07-donde-quedo-modal.jpeg`).
- La ancla **Abrir Permisos** de la fila de «Automático» cierra la tabla y deja la sección `#permisos` en la parte superior, con los chips **Propone / Supervisado / Automático** (`08-donde-quedo-anchor-permisos.jpeg`).
- Recorrido: Inicio → Espacios (1) → Abrir tablero (2) → Ver qué cambió (3) → Abrir Permisos (4). Cuatro clics hasta el control.

### CA-16 — un panel no tapa las acciones de decisión

La pieza `PO 505515 Sondel - Bloqueos pre-expediente` muestra la fila de acciones **Aprobar · Guardar · Iterar · Saltar · Descartar** al pie del detalle, sin panel ni capa que las cubra (`10-aprobacion.jpeg`). El botón **Aprobar** es visible sin abrir un menú.

### CA-03 — aprobar cuesta un clic desde la pieza

Con la pieza seleccionada en la Mesa, **Aprobar** está a un clic; el recorrido completo desde la lista es seleccionar la tarjeta (1) y pulsar **Aprobar** (2). No hay asistente ni confirmación intermedia.

### CA-09 — el bloqueo se ve, no vive en un menú

- La tira **Necesita tu atención** del Space SICOP muestra la tarjeta «Analista SiCOP solo propone — Sube el permiso a Supervisado para que sus rutinas corran» con la salida **Ver permisos** (`05-space-e1.jpeg`).
- La sección de permisos repite el estado y los chips de autonomía; el motivo y la salida están en la superficie, no detrás de un menú.

### CA-11 — nada no confirmado se pinta de verde

- Barrido de estilos calculados sobre la Mesa: **cero** elementos de texto con color verde (criterio `g > 120`, `g > r + 40`, `g > b + 40`).
- Las etiquetas de prioridad (`Crítica`, `Alta`, `Sin cuenta`) usan texto neutro; el color vive en el punto de prioridad, no en una afirmación de confirmación.

## CA-23 — referencias a 375 px

Corrida con Playwright (Chromium 149) sobre la misma sesión, viewport 375 × 844:

- `document.documentElement.scrollWidth - innerWidth = 0`: sin desbordamiento horizontal.
- La tabla modal queda entre 24 y 351 px dentro de un viewport de 375: cabe entera.
- Cero enlaces o botones con texto recortado (`scrollWidth <= clientWidth + 1`), tanto en la sección de configuración como dentro de la tabla.
- Capturas: `run-e1/mobile-space-375.jpeg`, `run-e1/mobile-modal-375.jpeg`.

## Tema claro

- `emulateMedia({ colorScheme: 'light' })`: el fondo de la página pasa a `rgb(237, 232, 223)` y la tabla a fondo blanco con texto `rgb(31, 30, 28)`.
- Capturas: `run-e1/desktop-space-light.jpeg`, `run-e1/desktop-modal-light.jpeg`.

## Zoom 200 %

- Con `document.documentElement.style.zoom = '200%'`, el ancho de scroll no supera el viewport (`0` px de desbordamiento horizontal).
- Captura: `run-e1/desktop-zoom200.jpeg`.
- Método: zoom CSS sobre el documento; no es el zoom nativo del navegador, pero ejerce el mismo reflujo de la interfaz.

## Teclado y foco

- Foco en **Ver qué cambió** + `Enter`: abre la tabla con sus 11 filas.
- `Escape`: cierra la tabla y devuelve el foco al botón que la abrió.
- **Hallazgo:** al abrir, el foco no se mueve dentro del diálogo (`document.activeElement` sigue fuera). El primitivo de modal no mueve ni atrapa el foco; se declara como deuda del componente compartido, no de esta ola.
- Captura: `run-e1/desktop-modal-dark.jpeg`.

## Compuerta

`node scripts/faberloom-daily/browser-lane-e1.mjs <salida> --check` falla si hay desbordamiento a 375, un control recortado, la tabla fuera del viewport, el tema claro sin cambiar, o si `Escape` no cierra o el foco no vuelve. Corrida: `browser lane OK` (0).

### CA-03, CA-09, CA-11 y CA-16 en la compuerta

- **CA-09**: la tarjeta «Analista SiCOP solo propone» y su salida **Ver permisos** están visibles en el Space; la compuerta falla si no aparecen.
- **CA-16**: con una pieza seleccionada, el botón **Aprobar** está dentro del viewport y `document.elementFromPoint` devuelve el propio botón, no una capa que lo tape.
- **CA-03**: la compuerta registra 2 clics desde la lista (tarjeta + Aprobar) y 1 desde la pieza; falla si el botón no está a un clic de la pieza.
- **CA-11**: cero textos en verde en la Mesa; falla si aparece uno.
- Corrida con los cuatro: `browser lane OK`.
- **Aprobar una pieza real:** no se pulsó **Aprobar** para no producir un efecto de producto; la verificación es de superficie y de conteo de clics.
- **Archivar, suspender y aviso de incidente:** no había en la Mesa una pieza archivada ni un incidente grave que los mostrara; sus pruebas automatizadas son la evidencia de W1.6.

## Reproducción

1. Abrir `https://faberloom.ai`, iniciar sesión y comprobar `/healthz` → `build.forkSha = 00ed0daaaf…`.
2. Trabajo → Espacios → abrir el tablero de un Space → desplazarse a Configuración y acceso.
3. Pulsar **Ver qué cambió** y luego **Abrir Permisos**.
4. Trabajo → Mesa de trabajo → seleccionar una tarjeta → comprobar la fila de acciones al pie.

## Límites

Dos resoluciones (1440 × 900 y 375 × 844), tema oscuro y claro, y zoom CSS al 200 %; no se probó el zoom nativo del navegador ni un lector de pantalla. El foco no entra en el diálogo al abrirse. La aprobación real no se ejecutó para no producir un efecto de producto. El script necesita credenciales y no corre en CI.
