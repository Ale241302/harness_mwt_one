# Ficha · Archivar o reabrir · W3.2

- Ola y entrega: E3 · W3.2 (menús y navegación). El archivo recuperable ya se cerró en W1.6; acá se viste con el menú y «Archivados».
- Brief de referencia (V3) y lienzo: `V3_01` y `V3_07`; el detalle está en el lienzo `SP_F08.dc.html` (4 variantes).
- Estado: `APPROVED` por dirección de diseño el 1-dic-2026. La revisión de diseño independiente y las capturas de producto se hacen en la ola, como pide el §2.4 del plan.
- Objetivo del usuario: sacar de pendientes una unidad terminada sin perder su historia, y volver a abrirla si vuelve el asunto.
- Estado inicial y datos (solo DATOS_EJEMPLO): caso «Proforma de una OC de Eguisa»; 2 pedidos abiertos que impiden archivar el caso; 0 envíos sin verificar; 0 candidatas; gestos: 1 por operación y no cierra hermanas.
- Dónde vive: «Archivar» en el pedido o el caso, y «Archivados». Vuelve al caso o a «Lo mío».
- Autoridad: archivar no borra, no ejecuta efectos y no restaura permisos; reabrir tampoco ejecuta nada.

## Piel

- Tokens usados (solo nombres): `--dsw-alias-bg-layer-2` para el bloqueo del caso, `--dsw-alias-border-l2` para la separación, `--dsw-alias-label-primary` para la operación, `-tertiary` para el motivo del bloqueo, `--dsw-alias-state-warn-primary` para «queda por verificar», `--dsw-alias-button-primary-fill` para Archivar.
- Mapa de roles a tokens: tabla del §2.5 del plan; sin hexadecimales.
- Tipografía y densidad: cada operación ocupa una fila de 44 px; el conteo de pendientes va con cifras tabulares y no se parte.
- Componentes reutilizados: `Menu` para la entrada, `Button` para Archivar, `Chip` para el estado, `Toast` para Deshacer, `StateBlock` para «Archivados» vacío, `DataTable` para la lista de archivados.
- Componentes nuevos y motivo: ninguno. «Archivados» es una vista filtrada de la lista existente.

## Estados

- Vacío: «Archivados» sin unidades: dice que no hay nada archivado y ofrece volver; no muestra una tabla vacía con encabezados.
- Carga: la lista de archivados carga con el resto de la vista y no bloquea «Lo mío».
- Error: si el archivo falla, la unidad sigue en pendientes y el motivo queda en la fila.
- Bloqueado: el caso con pedidos abiertos muestra «bloqueado: hay 2 pedidos abiertos» con candado y la salida a esos pedidos; no se ofrece archivar el caso completo.
- Por verificar: una unidad con envíos sin verificar no se archiva; el bloqueo nombra esos envíos.
- Pendiente de reconciliar: no aplica: archivar no toca efectos externos.
- Confirmado: «archivado · recuperable con su historia», con Deshacer visible hasta salir de la pantalla.

## Interacción

- Acción principal (una): Archivar la unidad terminada. Archivar el caso es la misma acción sobre el caso, y aparece bloqueada cuando hay pendientes.
- Menú ⋯: «Archivar» y, en «Archivados», «Reabrir». No se agrega nada más.
- Teclado, foco y atajos: `Enter` archiva la fila enfocada; `Esc` cancela; Deshacer se alcanza con `Ctrl+Z` mientras está visible; el foco vuelve a la unidad o a la siguiente de la lista.
- Teléfono y zoom 200 %: una operación por fila, sin menú flotante; a 200 % el botón Archivar no se pierde y la lista no desborda.
- Movimiento y reduced motion: la unidad sale de la lista sin animación de deslizamiento; si se anima, se apaga con `prefers-reduced-motion`.

## Copy

- Claves existentes: ninguna de archivo: el producto no tiene hoy «Archivar» ni «Archivados». Se reutilizan `mesa.queue`, `mesa.empty`, `mesa.showMore`, `mesa.railMore`.
- Claves nuevas: `mesa.archive.action`, `mesa.archive.case`, `mesa.archive.blockedOpen`, `mesa.archive.blockedPending`, `mesa.archive.done`, `mesa.archive.undo`, `mesa.archive.list`, `mesa.archive.reopen`, `mesa.archive.reopened`.
- Texto exacto del lienzo: «Pedidos abiertos 2 · impiden archivar el caso», «Envíos sin verificar 0», «Candidatas 0», «Archivar el caso completo — bloqueado: hay 2 pedidos abiertos», «archivado · recuperable con su historia», «Una novedad del mismo asunto lo reabre», «Reabrir no ejecuta acciones ni restaura permisos».
- Sin guion largo, sin claims, es-AR con «vos».

## Evidencia

- Capturas del lienzo: `capturas/F08-1440x900.png` y `capturas/F08-completo.png`.
- Capturas de la ola: archivar pedido, caso bloqueado, lista de archivados y reabrir, en 1440 y 390.
- Auditoría de tokens: cero literales.
- Teclado y foco: recorrido de archivar, deshacer y reabrir; consola y red limpias.
- N1–N10: N1 dentro de la Mesa; N2 tokens; N3 filas de 44 px; N4 cero componentes nuevos; N5 claves de `locales.ts`; N6 el servidor rechaza archivar con pendientes aunque la UI lo ofrezca; N7 archivar y reabrir quedan en el historial de la unidad; N8 foco y `Ctrl+Z`; N9 se llega desde el pedido, el caso y «Archivados»; N10 sin archivo, la Mesa sigue mostrando todo.
- A1–A9: contraste, foco, teclado, 390, zoom, claro y oscuro, consola y red, `prefers-reduced-motion`, referencias sin cortar.
- Brecha medida en el lienzo: 0 controles del código llegan al lienzo; sus 4 variantes son «por construir». W1.6 cerró el archivado recuperable en el dominio, pero la superficie del menú y la vista «Archivados» se construyen acá.
