# Carril de navegador — E1 sobre `faberloom.ai`

- Entorno: `https://faberloom.ai`, build `00ed0daaafe9b36dbcb7f91267c0a2b79e381732` (verificado en `/healthz`).
- Sesión: identidad del CEO, tema oscuro, ventana de 1920 × 900; Chromium del navegador integrado.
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

## Lo que no se pudo verificar

- **CA-23 (referencias a 375 px):** este navegador no expone un cambio de viewport; la ventana es de escritorio y no hay carril móvil. Queda `no-comprobada` con dueño `faberloom-ui`.
- **Tema claro, teclado/foco y zoom 200 %:** no se recorrieron en esta sesión; la captura es de tema oscuro.
- **Aprobar una pieza real:** no se pulsó **Aprobar** para no producir un efecto de producto; la verificación es de superficie y de conteo de clics.
- **Archivar, suspender y aviso de incidente:** no había en la Mesa una pieza archivada ni un incidente grave que los mostrara; sus pruebas automatizadas son la evidencia de W1.6.

## Reproducción

1. Abrir `https://faberloom.ai`, iniciar sesión y comprobar `/healthz` → `build.forkSha = 00ed0daaaf…`.
2. Trabajo → Espacios → abrir el tablero de un Space → desplazarse a Configuración y acceso.
3. Pulsar **Ver qué cambió** y luego **Abrir Permisos**.
4. Trabajo → Mesa de trabajo → seleccionar una tarjeta → comprobar la fila de acciones al pie.

## Límites

Una sola observación por caso, un solo tema y una sola resolución de escritorio. La evidencia es reproducible a mano; no sustituye una prueba automatizada del carril de navegador del producto.
