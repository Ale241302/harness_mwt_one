# Ficha · Cambiar prioridad · W3.1

- Ola y entrega: E3 · W3.1 (prioridad 1–10 y «desde tu última visita»).
- Brief de referencia (V3) y lienzo: `V3_01` y `V3_08` cubren la Mesa y su menú; el detalle de la escala está en el lienzo `SP_F06.dc.html` (5 variantes).
- Estado: `APPROVED` por dirección de diseño el 1-dic-2026. La revisión de diseño independiente y las capturas de producto se hacen en la ola, como pide el §2.4 del plan.
- Objetivo del usuario: decir qué tan importante es este pedido sin perder el orden de la lista ni su lugar en ella.
- Estado inicial y datos (solo DATOS_EJEMPLO): pedido «Aprobar la proforma versión 2»; cálculo del sistema 7 con motivo «compromiso con cliente, vence en 3 días»; ajuste de la persona 8; motivo del ajuste opcional.
- Dónde vive: el puntaje del pedido, en la tarjeta y en el detalle del caso; reemplaza arrastrar en el tablero. Se abre en 2 gestos y el motivo añade `e`. Al guardar, vuelve al mismo lugar de la lista.
- Autoridad: quien ve la Mesa de su espacio ajusta su propia prioridad; el cálculo del sistema no se edita a mano; ajustar no aprueba efectos, no cambia permisos y no mueve el pedido de espacio.

## Piel

- Tokens usados (solo nombres): `--dsw-alias-bg-layer-1` y `-2` para la fila y el selector, `--dsw-alias-border-l4` para la selección, `--dsw-alias-label-primary` y `-secondary` para el número y su origen, `--dsw-alias-label-tertiary` para el motivo, `--dsw-alias-state-warn-primary` para el ajuste sin confirmar, `--dsw-alias-state-success-primary` solo cuando el servidor confirma, `--dsw-alias-button-primary-fill` para Guardar.
- Mapa de roles a tokens: se aplica la tabla del §2.5 del plan; esta ficha no escribe ningún hexadecimal.
- Tipografía y densidad: escala del shell; el número usa `--dsw-font-panel-label-*` con cifras tabulares; la fila mide 44 px; el rango 1–10 no se parte en dos líneas.
- Componentes reutilizados: `Chip` para el origen del cálculo, `Field` para el motivo, `Button` para Guardar y Quitar mi ajuste, `Menu` para el acceso desde la tarjeta, `Tooltip` para el motivo del cálculo, `Toast` para Deshacer.
- Componentes nuevos y motivo: uno solo, `PriorityScale`, que muestra el valor del sistema y el ajustado en la misma fila. No se crea un selector nuevo de cero: se envuelve el rango en el primitivo de control.

## Estados

- Vacío: sin cálculo del sistema, la escala arranca en el valor neutro y dice «sin cálculo»; no inventa un 7.
- Carga: el selector abre con el valor vigente y una línea «calculando» si el sistema todavía no respondió.
- Error: si el guardado falla, el ajuste vuelve al valor anterior y el motivo queda en la fila, no en un modal.
- Bloqueado: pedido suspendido o archivado: la escala se ve con candado y «no se ajusta un pedido suspendido», sin abrir el selector.
- Por verificar: el ajuste se guardó y el servidor no confirmó: ámbar y «por confirmar», nunca verde.
- Pendiente de reconciliar: dos pestañas ajustaron: se muestran ambos valores y se pide elegir, como en F02.
- Confirmado: el servidor devuelve el ajuste con su versión: verde y «ajuste guardado», con Deshacer visible hasta salir de la pantalla.

## Interacción

- Acción principal (una): Guardar el ajuste. Quitar mi ajuste y Deshacer son secundarias y viven en el mismo panel, sin relleno.
- Menú ⋯: solo «Quitar mi ajuste» y «Deshacer», que el lienzo nombra. No se agrega un tercero.
- Teclado, foco y atajos: la escala se recorre con flechas y Home/End; un dígito elige el valor; `e` abre el motivo; `Esc` cierra sin guardar; el foco vuelve al puntaje de la tarjeta.
- Teléfono y zoom 200 %: la escala pasa a una fila con desplazamiento horizontal y el valor elegido siempre visible; a 200 % no se parte el rango ni se pierde el botón.
- Movimiento y reduced motion: el número no anima; solo se mueve el indicador de selección, y con `prefers-reduced-motion` no hay transición.

## Copy

- Claves existentes: `mesa.severity` («Prioridad»), `mesa.severity.low|medium|high|critical` (hoy cuatro niveles), `mesa.card.drag`, `mesa.allSeverities`.
- Claves nuevas: `mesa.priority.system`, `mesa.priority.mine`, `mesa.priority.reason`, `mesa.priority.clear`, `mesa.priority.saved`, `mesa.priority.undo`, `mesa.priority.blocked`, `mesa.priority.reconcile`.
- Texto exacto del lienzo: «Sistema 7», «Tu ajuste 8», «Motivo (opcional)», «Quitar mi ajuste», «ajuste guardado · el caso se reubica sin perder tu lugar», «Deshacer queda visible hasta salir de la pantalla», «Vuelve a: Al mismo lugar de la lista».
- Sin guion largo, sin claims, es-AR con «vos».

## Evidencia

- Capturas del lienzo: `capturas/F06-1440x900.png` y `capturas/F06-completo.png`.
- Capturas de la ola: 1440 × 900, 1024 × 768, 390 × 844 y zoom 200 %, en claro y oscuro, con foco visible.
- Auditoría de tokens: cero literales en `PriorityScale` y en su CSS.
- Teclado y foco: recorrido grabado de la escala, del motivo y del retorno a la tarjeta; consola y red limpias.
- N1–N10: N1 se monta en la tarjeta y el detalle del caso, dentro de `AppFrame`; N2 tokens del apartado Piel; N3 escala del shell con cifras tabulares; N4 un componente nuevo y el resto reutilizado; N5 todo el texto por `locales.ts`; N6 el ajuste lo guarda el servidor y ocultar la escala no concede nada; N7 el ajuste queda en el log del pedido con valor anterior y nuevo; N8 foco visible y 44 px; N9 se llega desde la tarjeta y desde el caso; N10 apagar la prioridad ajustable deja la Mesa con el cálculo del sistema.
- A1–A9: contraste, foco, teclado, 390, zoom, claro y oscuro, consola y red, `prefers-reduced-motion`, referencias sin cortar.
- Brecha medida en el lienzo: 2 controles del código llegan a este lienzo y los dos están «ajustar»; 3 de sus 5 variantes son «por construir». Hoy el producto tiene cuatro niveles de severidad, no una escala de 1 a 10: la ola migra la escala y conserva el cálculo del sistema separado del ajuste de la persona.
