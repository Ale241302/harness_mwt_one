# v3 · piezas compartidas de E3

Estas piezas implementan la línea de `docs/scratch/faberloom-v2.2/LINEA_DE_DISENO.md` una sola vez, para que Mesa, Caso, Correo, Espacio, Configurar, Ctrl+K y Avisos no la reimplementen distinto.

| Pieza | Archivo | Qué garantiza |
|---|---|---|
| Caso P13 | `case-p13.tsx` | Seis zonas en marco fijo: encabezado, etapas, etapa actual, piezas que salen, panel de detalle con pestañas y Decidir al pie; un solo control relleno, desglose en línea y panel que no mueve Decidir |
| Caso P13 · datos | `case-p13-data.ts` | Adapta la proyección del tablero al modelo de la pantalla: conserva cada campo sin fuente como nulo con su brecha, imprime «no disponible» en vez de un cero, y devuelve `null` cuando no hay cadena de etapas o las seis zonas están vacías para que la Mesa conserve su detalle |
| Hoja | `sheet.tsx` | Diálogo portado al cuerpo, cierre visible, `Esc` que cierra, trampa de foco y foco devuelto al control que abrió; a 640 px o menos se ancla al borde inferior con asa |
| Recordatorio (F05) | `reminder-sheet.tsx` | Dos gestos desde el menú, fecha ya elegida, fila de fecha y hora de 44 px, ámbar «por confirmar» hasta la versión y verde solo con ella, suspendido bloqueado con candado, chip y motivo, `Esc` sin guardar |
| Revisar juntos (F09) | `review-together.tsx` | Estado y resultado por fila, advertencia que exige su casilla, bloqueada sin aprobar, salto con su gesto, resumen fijo, ningún «Aprobar todo», `Esc` vuelve a la lista con el foco en la primera fila revisada. La Mesa no ofrece la vista mientras el tablero no devuelva filas |
| Confirmar espacios (F18) | `confirm-spaces.tsx` | Fila por fila con su señal, destino por fila, «Aplicar N filas», resultado por fila, choque de señales bloqueado con candado, chip y «revisión específica» que no se envía, fila ajena ausente |
| Crear desde una entrada (F27) | `create-entry.tsx` | Origen con su referencia monoespaciada, destino pedido o espacio, «Falta fecha de entrega» visible, un solo «Crear», escritura una sola vez, espacio sin documentos ni permisos, `Esc` sin crear |
| Menú contextual | `menu.tsx` | Un disparador «⋯», popover de 320 px, etiqueta y conteo, filas bloqueadas con candado y motivo, teclado completo y foco de vuelta |
| Ctrl+K | `ctrl-k.tsx` | Diálogo de 760 px con las cinco agrupaciones, fila seleccionada elevada, fila bloqueada con candado, chip y motivo, recientes con autoridad, teclado completo y retorno de foco; solo navega |
| Banda de estado | `banner.tsx` | Una línea, icono más palabra, solo acciones válidas, acción bloqueada con candado, chip y motivo visible |
| Avisos abiertos | `notice-banners.tsx` | Una línea por aviso sobre la lista de la Mesa, la primera acción `[F]` rellena y ninguna más, bloqueo con candado, chip y motivo, y solo navegación: nunca envía |
| Marca de estado | `status.tsx` | Neutro para decisión registrada, verde solo para confirmado, ámbar para lo de la persona, medio círculo para «por verificar», candado y chip lavanda para bloqueado |
| Referencias | `reference.tsx` | Monoespaciadas, sin truncar, sin partirse; la línea envuelve solo entre referencias |
| Candado | `icons.tsx` | Un solo trazo para todo lo bloqueado |

## Reglas

- Sin colores literales: solo tokens `--dsw-*`.
- Sin texto suelto en las pantallas: el copy llega por `locales.ts`; estas piezas reciben las etiquetas ya localizadas o, como Ctrl+K, el traductor del namespace.
- Un solo botón relleno por elemento; el resto es contorno o enlace.
- 44 px de fila en puntero grueso y foco visible.
- Ninguna pieza ejecuta una acción por su cuenta: recibe `onSelect` o `onClick`.

## Pruebas

- `tests/case-p13.client.spec.tsx`
- `tests/reminder-v3.client.spec.tsx`
- `tests/review-together-v3.client.spec.tsx`
- `tests/confirm-spaces-v3.client.spec.tsx`
- `tests/create-entry-v3.client.spec.tsx`
- `tests/v3-menu.client.spec.tsx`
- `tests/v3-banner.client.spec.tsx`
- `tests/v3-marks.client.spec.tsx`
- `tests/notices-v3.client.spec.tsx`
- `tests/ctrl-k.client.spec.tsx`
