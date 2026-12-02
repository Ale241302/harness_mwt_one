# Ficha · Confirmar espacios en revisión conjunta · W3.6

- Ola y entrega: E3 · W3.6. Lienzo: `SP_F18.dc.html`.
- Objetivo del usuario: corregir varias asignaciones de espacio con la señal de cada una visible.
- Dónde vive: aviso «212 sin espacio» de la Mesa, enlace «Confirmar espacios», y la lista de pedidos sin espacio.
- Autoridad: la confirmación es por fila; un choque de señales no se resuelve en lote. Aplicar no crea una regla futura: eso es una decisión aparte.
- Dependencia: la escritura de asignar espacio existe para un pedido (`boardAssignWorkspace`). Falta el lote con resultado por fila. Si no se construye, queda bloqueada con dueño `faberloom-learning`.

## Piel

- Tokens: superficie `-1` y `-2`; borde `-l4` para la fila elegida; `--dsw-alias-state-warn-primary` para la señal contradictoria; `--dsw-alias-label-tertiary` para la ayuda; `--dsw-alias-button-primary-fill` solo en Aplicar.
- Fila de 44 px; señal en monoespaciada, sin truncar.

## Estados

- Vacío: «no hay pedidos sin espacio», sin botón.
- Carga: «revisando señales» por fila.
- Error: la fila conserva su lugar y muestra el motivo; las demás siguen.
- Bloqueado: señales de Marluvas y Tecmater, candado, chip lavanda y «revisión específica»; no se aplica.
- Por verificar: ámbar por fila.
- Confirmado: verde por fila, solo con la versión del servidor.

## Copy

«Confirmar espacios en revisión conjunta», «Propuesta fila por fila con su señal», «Contradicciones: 2 con señales de Marluvas y Tecmater», «Aceptar / corregir / excluir por fila», «Aplicar 10 filas», «aplicado · en conflicto · bloqueado · por verificar, por fila». Sin guion largo.

## Interacción

- 2 gestos más `e`; la revisión de señales contradictorias añade sus gestos.
- Teclado: recorrido por filas, `Enter` acepta, `E` excluye, `Esc` vuelve a la Mesa.
- Teléfono: una fila a la vez, resumen fijo.

## Pruebas

- Aplicar diez filas con resultado por elemento.
- Negativos: un choque no se aplica; una fila ajena no aparece; un lote sin resultado por fila falla.

## Evidencia

- Captura de la lista con aplicado, en conflicto y bloqueado.
- Prueba de la denegación del servidor en el choque.
- Firma del dueño y estado de la ficha.
