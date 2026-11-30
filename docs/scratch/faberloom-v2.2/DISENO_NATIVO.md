# FaberLoom · contrato de diseño nativo

- Ola: W0.2 · Contrato de diseño nativo
- Revisión medida: `855068aaf65c3275e8b9054717ce86a4ba9efa30`
- Fuentes: `packages/client/ui-theme/src/theme-palettes.ts`, `packages/client/ui-theme/src/styles/{app-type-scale.css,corner-shape.css,design-platform.css}`, `packages/client/ui-layout/src/client/AppFrame.tsx`, `packages/client/ui-faberloom/src/client/**`, `04_P13_y_contratos/PATRONES.md` v3.6, `05_capas_v3/`.
- Estado: `READY_FOR_CEO`. Falta la firma de dirección de Álvaro.
- Autor: pase de diseño sobre el árbol real.

## 1 · La regla, en una frase

FaberLoom no es una aplicación aparte: es una capacidad del harness. Se abre dentro de `AppFrame`, con los tokens de `ui-theme`, la tipografía del shell y el mismo idioma, autoridad y rastro que el resto del producto.

## 2 · Anatomía del shell

El punto de montaje es `packages/client/ui-layout/src/client/AppFrame.tsx`. Una pantalla nueva no crea su propia raíz de React, su propio router ni su propio documento: se monta como una vista dentro de ese marco.

| Región | Qué vive ahí | Regla |
|---|---|---|
| Navegación | Mesa, Correo, Espacios y Configurar | Es la única entrada. Si una pantalla no se alcanza desde acá o desde `Ctrl+K`, no hace parte |
| Área de trabajo | La tarjeta, el caso, el hilo, la página del espacio | Ancho útil: 70 % del elemento cuando hay panel; el panel «Decidir» cuenta como parte del elemento |
| Panel lateral | Detalle, historial, dibujo | Un panel a la vista sin tapar «Decidir» |
| Barra de estado | Avisos por estado | El aviso muestra solo las acciones válidas |

**Lo que no se hace.** No se abre un `iframe`, no se crea un `createRoot` nuevo, no se agrega una ruta fuera del router del cliente y no se sirve un HTML independiente.

## 3 · Una sola piel

Las paletas viven en `theme-palettes.ts` y se aplican con variables con prefijo `--dsw-alias-*`. Las cinco paletas registradas son `light` (Paper), `dark`, `slate`, `mono` y `cloud` (Bond); `light` y `dark` son el par que resuelve la preferencia `system`.

**Prohibido en una pantalla de FaberLoom:** un valor `#RRGGBB`, un `rgba()`, un `font-family` suelto, un radio literal, una sombra inventada o una variable `--bg`/`--card` propia como las del prototipo v3.

**Cómo se demuestra.** Auditoría sobre el CSS y los estilos en línea de la pantalla: cero literales. Si un rol de color falta, se agrega una vez en `ui-theme`, con sus valores claro y oscuro, y se usa en todas partes.

## 4 · Mapa de roles a tokens

Los briefs v3 hablan de Faro. Faro es una referencia de color, no un segundo sistema: cada rol se resuelve con un campo de la paleta y su variable `--dsw-alias-*` equivalente.

| Rol en la interfaz | Campo de paleta | Variable | Uso |
|---|---|---|---|
| Fondo de la aplicación | `canvas` | `--dsw-alias-bg-base` | Lienzo |
| Superficie de tarjeta o panel | `surface`, `raised` | `--dsw-alias-bg-layer-1`, `-2` | Tarjeta, panel, modal |
| Texto principal y secundario | `textPrimary`, `textSecondary`, `textMuted` | `--dsw-alias-label-*` | Jerarquía de lectura |
| Separadores y bordes | `borderSubtle`, `borderDefault`, `borderStrong` | `--dsw-alias-border-l1` a `-l4` | Fila, tarjeta, foco |
| Acción principal | `coral`, `coralSurface` | `--dsw-alias-button-primary-*` | Una sola acción rellena por elemento |
| Confirmado por el sistema | `sage` | `--dsw-alias-*` de éxito | Verde solo con evidencia |
| Hecho según vos / pendiente de reconciliar | `amber` | `--dsw-alias-*` de aviso | Ámbar, nunca verde |
| Riesgo, error, descarte | `vino` | `--dsw-alias-*` de peligro | Falló, eliminado |
| Bloqueado, candado | `slate` | `--dsw-alias-*` neutro | Candado con chip lavanda y motivo |

**La regla que no se rompe.** Verde solo para lo confirmado por el sistema o por su evidencia. Lo que el usuario marcó como hecho es ámbar. Lo bloqueado conserva su lugar, con candado y una línea de motivo visible sin clic. El color nunca es la única señal: todo estado lleva texto, icono o forma.

## 5 · Tipografía y densidad

La escala es la del shell. No se importa Archivo, Commissioner ni Spline Sans Mono para una pantalla de FaberLoom.

| Rol | Token | Valor |
|---|---|---|
| Título de aplicación | `--dsw-font-app-title-*` | 28 px / 31 px, peso 500 |
| Título de pantalla | `--dsw-font-screen-title-*` | 20 px / 25 px, peso 600 |
| Etiqueta de panel | `--dsw-font-panel-label-*` | 15 px / 20 px, peso 600 |
| Cuerpo de interfaz | `--dsw-font-ui-body-*` | 14 px / 21 px, peso 400 |
| Control | `--dsw-font-control-*` | 14 px / 1, peso 500 |
| Objetivo táctil | `--dsw-control-hit-target` | 44 px |

Los montos, fechas y referencias usan cifras tabulares. Las referencias (Exp., PF, OC, AWB, NF, códigos TN-) van en monoespaciada y no se truncan ni se parten: son una unidad. Solo el separador ` · ` o ` - ` puede quedar al borde.

## 6 · Componentes

Se reutiliza lo que existe. El inventario base es `packages/client/ui-primitives` (iconos y markdown), los módulos CSS compartidos de `ui-theme` y los componentes de `ui-faberloom`. Un componente nuevo se justifica en la ficha; si hay más de dos, la ficha se rechaza.

**Regla de capas.** Una acción principal por elemento. El resto vive en el menú `⋯` del elemento, en el detalle, en Configurar o en `Ctrl+K`. No se agrega un botón que el brief no nombra.

## 7 · Copy

Todo el texto sale de `locales.ts` y de `t`. Es español rioplatense con «vos». Sin guion largo en la interfaz. Sin promesas: «por verificar» no es «enviado», y un dato sin confirmación no se pinta como confirmado.

## 8 · Teclado, foco y movimiento

- Foco visible siempre; nada se comunica solo por color.
- Orden de tabulación continuo; `Esc` cierra, `Enter` confirma, `Ctrl+K` lleva al control canónico.
- Los objetivos táctiles son de 44 px.
- El movimiento es de estado, no de entrada. Se respeta `prefers-reduced-motion`.
- El radio sigue `--dsw-corner-shape: superellipse(1.5)`; no se inventa un radio por pantalla.

## 9 · Responsive

Se prueba en 1440 × 900, 1024 × 768 y 390 × 844, más zoom 200 %. Sin desborde horizontal, sin controles perdidos y sin referencias partidas a 375 px.

## 10 · Las diez comprobaciones

| ID | Qué exige | Cómo se demuestra |
|---|---|---|
| N1 | Una sola aplicación | La vista se monta en `AppFrame`; sin `iframe` ni raíz nueva |
| N2 | Una sola piel | Auditoría de tokens: cero literales |
| N3 | Una tipografía y una densidad | Captura comparada con la pantalla vecina |
| N4 | Un juego de componentes | Inventario de reutilizados y nuevos en la ficha |
| N5 | Un idioma | Búsqueda de texto suelto; gate de i18n del cliente |
| N6 | Una autoridad | Denegación en UI, API y MCP; el servidor rechaza aunque la UI oculte |
| N7 | Un rastro | Operación con intento, resultado y agregado en el log real |
| N8 | Una interacción | Recorrido de teclado grabado y medición de objetivos |
| N9 | Pertenencia | Recorrido desde la navegación real, no por URL |
| N10 | Se puede quitar | Prueba de desmontaje: apagar la capacidad no rompe el resto |

## 11 · Fichas de referencia

**Mesa.** Objetivo: ver qué necesita atención hoy y resolver en un gesto. Una tarjeta por trabajo; una acción rellena; `⋯` arriba a la derecha; sin tarjetas flotantes ni sombras decorativas; el aviso grave es una banda, no un modal. Estados: vacío, carga, error, bloqueado con motivo, por verificar, pendiente de reconciliar, confirmado.

**Caso.** Objetivo: decidir con todo a la vista. Etapa y versión arriba; cada efecto con su destinatario y la opción de quitarlo; si se deshace y qué queda escrito; «Decidir» fijo al pie, sin que Historial o Dibujo lo tapen. Quitar un efecto crea la versión N+1 e invalida la N.

## 12 · Lo que este contrato no hace

- No importa la paleta literal de Faro ni los valores del prototipo v3: los roles se resuelven con tokens existentes.
- No convierte un brief de Stitch en especificación cerrada.
- No autoriza una segunda paleta, una fuente externa, un `iframe` ni una pantalla que solo se alcanza por URL.
- No reemplaza la aprobación visual de Álvaro ni la revisión de diseño de cada ola.

## 13 · Firma

| Rol | Quién | Fecha | Alcance |
|---|---|---|---|
| Dirección de diseño | Álvaro | 2026-11-30 | Aprueba la dirección de este contrato; cada pantalla se revisa igual en su ola |
| Autor | pase de diseño sobre `855068aaf6` | 2026-11-30 | Contrato y fichas de referencia |
