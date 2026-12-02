# Ficha · Recordarme un pedido · W3.6

- Ola y entrega: E3 · W3.6. Lienzo: `SP_F05.dc.html`.
- Objetivo del usuario: volver sobre un pedido en un momento elegido sin perder los demás del caso.
- Dónde vive: menú «⋯» de la tarjeta y del caso, opción «Recordarme mañana 8:00», «Recordarme en 3 días», «Elegir fecha y hora…». Vuelve al mismo lugar de la lista con el foco donde estaba.
- Autoridad: quien ve su Mesa ajusta su propio recordatorio. No aprueba efectos, no cambia permisos y no mueve el pedido de espacio.
- Dependencia: el tablero hoy acepta `dueAt` al crear, pero no tiene una escritura de recordatorio con versión. Sin esa capacidad, la ficha queda bloqueada con dueño `faberloom-learning` y no se dibuja un control muerto.

## Piel

- Tokens: `--dsw-alias-bg-layer-1` y `-2` para la fila y el selector; `--dsw-alias-border-l4` para la opción elegida; `--dsw-alias-label-primary` y `-secondary` para la hora y el día; `--dsw-alias-label-tertiary` para la ayuda; `--dsw-alias-state-warn-primary` para «por confirmar»; `--dsw-alias-state-success-primary` solo con confirmación del servidor; `--dsw-alias-button-primary-fill` para Guardar.
- Tipografía: escala del shell. Hora y fecha con cifras tabulares. Fila de 44 px.
- Componentes: `Chip`, `Field`, `Button`, `Menu`, `Toast`. Ninguno nuevo.

## Estados

- Vacío: «sin recordatorio», sin inventar una fecha.
- Carga: el selector abre con la fecha vigente y «calculando» si el servidor no respondió.
- Error: no guarda; el recordatorio anterior queda y el motivo se lee en la fila.
- Bloqueado: pedido suspendido o archivado, candado y «no se recuerda un pedido suspendido», sin abrir el selector.
- Por verificar: ámbar y «por confirmar».
- Confirmado: verde y «recordatorio guardado · aparece en Todo con su fecha» solo si el servidor devolvió la versión.
- Deshacer visible hasta salir de la pantalla; si cambió la versión, abre la comparación.

## Copy

«Mañana 8:00 · sáb 28-nov (hora CR)», «Esta tarde 15:00 · vie 27-nov», «Lunes 8:00 · 30-nov», «Elegir fecha y hora…», «recordatorio guardado · aparece en Todo con su fecha», «Deshacer», «Quitar recordatorio». Sin guion largo.

## Interacción

- 2 gestos; la fecha personalizada añade `e`.
- Teclado: flechas, Home/End, `Enter`, `Esc` cierra sin guardar; el foco vuelve al «⋯» de la tarjeta.
- Teléfono y zoom 200 %: hoja inferior, filas de 52 px, hora CR y hora del dispositivo visibles.

## Pruebas

- Recordar en 2 gestos y guardar con versión.
- Negativos: un pedido suspendido no abre el selector; un guardado sin confirmación no se pinta verde; un `Esc` no guarda.

## Evidencia

- Captura de la hoja abierta en escritorio y teléfono, claro y oscuro.
- Prueba de 2 gestos, de `Esc` y de la versión.
- Si queda bloqueada: dueño, motivo, denegación del servidor y firma.
