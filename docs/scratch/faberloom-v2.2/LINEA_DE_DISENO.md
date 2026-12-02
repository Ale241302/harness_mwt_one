# Línea de diseño v3 aplicada al shell

## Qué es este documento

La referencia visual son los 35 archivos `.dc.html` de `Propuesta de pantallas — FaberLoom-project` (el índice `Main.dc.html` y los 34 lienzos `SP_F01` a `SP_N1`) y los diez briefs de `06_pantallas_v3`. Este documento fija lo que se copia y lo que se resuelve con el shell, para que las seis olas de E3 midan igual.

## Regla de precedencia

El lienzo manda en composición, jerarquía, densidad, agrupación, copy de referencia y gestos. El shell manda en paleta, familia tipográfica, radios y tokens, como ya fijó el §2.5 del plan. La frase «idéntico» se cumple en lo medible: mismas columnas, mismos anchos, mismos altos de fila, mismos márgenes, mismos tamaños relativos y mismo orden de lectura. No se copian los hexadecimales del lienzo, ni Inter, ni su runtime, ni sus etiquetas de auditoría.

Los briefs V3 piden «Same Faro light tokens», así que la implementación usa el tema claro de Faro por defecto y el oscuro por token, sin una segunda paleta.

## Inventario medido de los 35 lienzos

Extraído de las hojas `<style>` de los 35 `.dc.html`: 139 usos de 13 px, 70 de 12 px, 69 de 15 px, 68 de 11 px, 35 de 14 px, 35 de 26 px y 35 de 16 px. Los valores repetidos en los 35 archivos son la plantilla común, no una decisión por pantalla.

| Medida | Valor del lienzo | Uso | Token o valor en el shell |
|---|---|---|---|
| Texto base | 15 px / 1.45 | Párrafo y fila | `--dsw-font-ui-body` (14/21) y `--dsw-font-panel-label` (15/20) para etiquetas |
| Texto secundario | 13 px | Metadatos, ayudas | `--dsw-font-caption` (12/17) o `--dsw-font-ui-body` según densidad |
| Texto apagado | 12 px | «why», procedencia | `--dsw-font-caption` |
| Etiqueta pequeña | 11 px | Chips, tags, overline | `--dsw-font-overline` (11/14) |
| Título de pantalla | 26 px | H1 del lienzo | `--dsw-font-screen-title` (20/25); el shell no usa 26 px |
| Título de panel | 16 px | H2/H3 | `--dsw-font-panel-label` (15/20) |
| Peso | 600 y 700 | Títulos y énfasis | `--dsw-font-panel-label-font-weight` y 700 solo en cifras |
| Ancho de contenido | 1240 px máximo | Marco del lienzo | Ancho completo del panel; el shell ya limita por columna |
| Padding de página | 24 px 24 px 48 px | Marco | 24 px lateral, 24 px superior, 32 px inferior |
| Gap de secciones | 18 px | Entre bloques | 18 px |
| Gap de panel | 10 px | Dentro de tarjeta | 10 px |
| Gap de chips | 6 px | Chips y acciones | 6 px |
| Padding de tarjeta | 12 px 14 px | Tarjeta de caso | 12 px 14 px |
| Padding de panel | 14 px 16 px | Panel de detalle | 14 px 16 px |
| Radio de tarjeta | 12 px | Tarjeta, panel | 12 px |
| Radio de control | 8 px | Botón, opción | 8 px |
| Radio de chip | 999 px | Chip, tag | 999 px, solo para chip |
| Alto de control | 36 px mínimo | Botón del lienzo | 44 px táctil, 36 px en escritorio con `min-height: 44px` en puntero grueso |
| Borde | 1 px `#4a443c` | Separador | `--dsw-alias-border-l2` a `-l4` |
| Columna de caso | 44 px + 1fr + auto | Fila con rango | 44 px + 1fr + auto |
| Dos columnas | 1.15fr 1fr, gap 18 px | Detalle y costado | `minmax(0, 1.15fr) minmax(0, 1fr)`, gap 18 px |

## Escala tipográfica aplicada

| Rol | Token | Dónde |
|---|---|---|
| Título de pantalla | `--dsw-font-screen-title` | «Mesa · Lo mío», «¿Dónde quedó?», «Menús ⋯ · catálogo» |
| Título de panel | `--dsw-font-panel-label` | «Ver», «Resolver», «Resultado», nombre de tarjeta |
| Cuerpo | `--dsw-font-ui-body` | Títulos de tarjeta, filas, texto de aviso |
| Control | `--dsw-font-control` | Botones y selectores |
| Caption | `--dsw-font-caption` | Motivo, procedencia, conteos, notas |
| Overline | `--dsw-font-overline` | Etiquetas de grupo de Ctrl+K, «ETAPA 3 · LO QUE SE DECIDE» |
| Dato | `--dsw-font-data` | Referencias, cifras, códigos |

Las referencias (Exp., PF, OC, AWB, NF, TN-) usan `--dsw-font-data`, `white-space: nowrap`, `overflow-wrap: normal` y `word-break: keep-all`. Un separador « · » o « - » puede quedar al borde; la referencia nunca se parte.

## Color por rol

Nunca se usa color como única señal. Todo estado lleva además texto, icono o forma.

| Rol | Token | Regla |
|---|---|---|
| Fondo | `--dsw-alias-bg-base` | Lienzo |
| Superficie | `--dsw-alias-bg-layer-1` y `-2` | Tarjeta, panel, selector |
| Texto principal | `--dsw-alias-label-primary` | Título y cifra |
| Texto secundario | `--dsw-alias-label-secondary` | Metadatos |
| Texto apagado | `--dsw-alias-label-tertiary` | Motivo y ayuda |
| Borde | `--dsw-alias-border-l1` a `-l4` | Separador; `-l4` para selección |
| Acción principal | `--dsw-alias-button-primary-fill` | Un solo botón relleno por elemento |
| Aviso | `--dsw-alias-state-warn-primary` | «Hecho según vos», «Pendiente de reconciliar» |
| Confirmado | `--dsw-alias-state-success-primary` | Solo lo que el sistema o su evidencia confirmó |
| Error | `--dsw-alias-state-error-primary` | Grave y fallo |
| Bloqueado | Neutro del tema, chip lavanda | Candado, chip y una línea de motivo visible sin clic |

La decisión registrada lleva check neutro, en el color del texto, nunca verde. «Por verificar» es aviso con círculo a medio llenar. «Confirmado» y «Hecha» son lo único verde, y solo con evidencia.

## Disposición por pantalla

### Mesa

- Cabecera: título «Mesa · Lo mío»; línea «Desde tu última visita (ayer 18:10): 4 nuevas · 2 resueltas en la fuente · 1 cambió de prioridad», con los tres conteos como enlaces; a la derecha, un solo botón «Vista: Por prioridad ▾»; al lado, chip removible «Calzados Serra Alta ×»; botón de contorno «Conversar».
- Avisos arriba de la lista, una línea cada uno, solo si el estado existe: banda grave con icono de triángulo, palabra «Grave», texto y «Ver qué pasó»; banda neutra «38 sin clasificar · 212 sin espacio» con «Clasificar» y «Confirmar espacios».
- Tarjetas en una sola columna, en orden de prioridad. Cada tarjeta: etiqueta de espacio, título, chip de verbo, línea de motivo, icono y palabra de fuente, UN botón relleno y un botón icono «⋯» arriba a la derecha con `aria-label` «Más acciones de la tarea». Nada más.
- Pie de lista: «5 de 48 pendientes» y enlace «Mostrar más».
- Grupo inferior plegado, separado de las tarjetas: «Avisos automáticos · 15 · Portal de Compras Públicas 12 · Banco Horizonte 3».
- Ancho de menú contextual: 320 px, anclado al botón, etiqueta a la izquierda y conteo de clics en gris a la derecha.

### Caso P13

- Seis zonas: encabezado, etapas, etapa actual, piezas que salen, panel de detalle con pestañas, y Decidir fijo al pie de la columna derecha.
- Encabezado: título, línea de referencias monoespaciadas, chips enlazados y un solo «⋯».
- Etapas en una fila, cinco pasos, con check neutro para la decisión registrada y verde solo para lo confirmado.
- Etapa actual con la pieza principal, enlaces «Ver completo» y «Pedir cambios al agente», y «⋯» para el resto. El desglose de cantidades se dibuja expandido, con tres filas enlazadas a su fuente.
- Panel derecho: pestañas «Respaldo» e «Historial», certeza en porcentaje y controles de afinado.
- Decidir: qué va a pasar, qué no se deshace, UN botón relleno «Aprobar la etapa 3» y enlace «Ver detalle de la decisión».

### Correo

- Tres columnas. La bandeja no tiene controles fijos por fila; cada fila conserva remitente, asunto, línea de referencias monoespaciadas, chip de idioma, adjuntos, hora y etiqueta de espacio.
- El menú «⋯» de la fila se abre a 320 px con etiqueta y conteo; debajo, una nota de que marcar, mover y papelera dejan «Deshacer».
- El hilo conserva su cabecera con «Responder» y «⋯».
- El aviso de papelera sale abajo a la izquierda, con check verde solo si el sistema confirmó.

### Espacio

- Encabezado con nombre, chips «Fabricante principal · Brasil» y «portugués», línea «Nunca comparte condiciones con Botas Andina.», dos botones de contorno y un «⋯».
- Nueve tarjetas en dos columnas: Rutinas, Contexto, Documentos, Controles antes de aprobar, Conexiones, Agente y skills, Permisos, Lo que aprendió, Cómo trabaja.
- Documentos con filas y «⋯»; sin borrar, solo archivar recuperable.
- Permisos con check neutro y enlace a Configurar.
- Sin botón relleno en la página.

### Configurar

- Barra lateral colapsada, solo iconos, con Configurar activo. Segunda columna de 260 px con las secciones del brief.
- Título «¿Dónde quedó?», texto de una línea, buscador y tabla de tres columnas: Antes, Ahora, Qué pasó. «cambió» en ámbar; el resto, chip neutro.

### Ctrl+K

- Diálogo centrado de 760 px sobre la Mesa atenuada, `aria-label` «Buscar y llegar».
- Resultados agrupados por tipo, etiqueta de grupo en overline, icono, etiqueta, destino en gris. La fila seleccionada se eleva. Lo bloqueado conserva su lugar con candado, chip lavanda y motivo.
- Pie: «↑↓ moverse · Enter abrir · Lleva al control; nunca ejecuta por su cuenta · Lo bloqueado muestra su motivo».

### Menús

- Catálogo en rejilla de menús abiertos, cada uno con título, una línea de dónde aparece, filas con etiqueta a la izquierda y conteo en gris a la derecha, y divisores donde el brief los marca.
- Un menú no ejecuta lo que envía o cambia algo fuera: eso pasa a Decidir. Toda operación deja «Deshacer» en un aviso.

### Vista y filtro

- Popover de 420 px anclado a «Vista: Por prioridad ▾». Grupo VISTA con radios y pista en gris: Foco, Por prioridad, Por espacio, Kanban, Lista, Revisar juntos, Archivados; casilla «Incluir resueltas». Grupo FILTROS con selects de espacio, cliente y prioridad.
- Al quitar filtros, la vista se mantiene y el foco vuelve a la tarjeta.

### Avisos

- Dos columnas de bandas de una línea. Cada una: icono, texto, línea gris de dónde aparece y botones válidos a la derecha. Solo el primero marcado `[F]` va relleno. Lo bloqueado muestra candado y motivo.

### Teléfono

- 390 × 844. Barra inferior en Mesa: Mesa activa, Correo, Espacios, Más.
- Mesa: barra superior con buscador, botón «Por prioridad ▾», línea «4 nuevas · 2 resueltas», banda grave con «Ver», tres tarjetas.
- Caso: barra superior con volver y referencia, chips, resumen de la etapa, desglose expandido y pie fijo «Decidir» con un solo botón relleno y «⋯».
- Menú: hoja inferior con asa, título y filas de 52 px.

## Reglas de interacción

- Un solo botón relleno por elemento. El resto vive en «⋯», en el detalle, en Configurar o en Ctrl+K.
- Ningún menú agrega una acción que el brief no nombre.
- El foco vuelve al control que abrió el menú, la vista o el diálogo.
- `Esc` cierra menús, diálogos y hojas. `Tab` recorre en orden visual. `Enter` y `Space` activan.
- Los controles miden al menos 44 px en puntero grueso y conservan foco visible con `outline: 2px` y `outline-offset: 1px`.
- 1440 × 900, 1024 × 768, 390 × 844 y zoom 200 %, sin desborde horizontal.
- `prefers-reduced-motion`: sin transición; el estado cambia igual.

## Aplicación

Cada ola de E3 usa esta línea como contrato visual. La ficha de pantalla del §2.3 sigue siendo obligatoria antes de programar. La comprobación es la prueba del vecino: la pantalla nueva se pone al lado de una ya aprobada, en el mismo tamaño y tema, y se comparan altura de fila, título, radio, borde, chip, botón, foco y densidad.
