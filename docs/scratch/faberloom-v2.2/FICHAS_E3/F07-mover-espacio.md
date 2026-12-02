# Ficha · Mover de espacio · W3.6

- Ola y entrega: E3 · W3.6. Lienzo: `SP_F07.dc.html`.
- Objetivo del usuario: corregir dónde se atenderá un pedido, con la señal de origen y destino a la vista.
- Dónde vive: menú «⋯» del pedido y de la tarjeta, opción «Mover a otro espacio…».
- Autoridad: mover cambia quién lo atiende y con qué contexto. No cambia dueño, empresa, permisos ni reglas. Un choque de señales Marluvas/Tecmater bloquea y pide revisión.
- Dependencia: E6. Hoy no existe la escritura de mover con autoridad de origen y destino. Queda bloqueada con dueño `faberloom-mail`; no se dibuja un selector que después falle.

## Piel

- Tokens: superficie `-1` y `-2`; borde `-l4` para el destino elegido; `--dsw-alias-label-tertiary` para la señal; `--dsw-alias-state-error-primary` para el choque, siempre con candado y texto; `--dsw-alias-button-primary-fill` solo en Guardar.
- Fila de 44 px; señales en monoespaciada y sin truncar.

## Estados

- Vacío: sin espacios destino, «no hay otro espacio disponible», sin botón.
- Carga: «revisando señales».
- Error: no mueve; el pedido queda donde estaba y el motivo se lee.
- Bloqueado: choque de señales, corrida en curso o resultado incierto; candado, chip lavanda y una línea de motivo visible sin clic.
- Por verificar: ámbar y «por confirmar» si el servidor no respondió.
- Confirmado: verde solo con la versión nueva.
- Deshacer solo en el movimiento simple; si alteró acceso, conducta o relaciones materiales, vuelve como propuesta revisada.

## Copy

«Marluvas · actual», «Muito Work lo atiende», «Tecmater choca: SKU de Marluvas · bloqueado», «Hacer lo mismo con parecidos crea una regla aparte», «movido», «Deshacer». Sin guion largo.

## Interacción

- 2 gestos; el choque exige revisión adicional.
- Teclado: flechas, `Enter`, `Esc`; el foco vuelve al «⋯».
- Teléfono: hoja inferior con el origen fijo arriba.

## Pruebas

- Movimiento simple con versión y Deshacer.
- Negativos: un choque Marluvas/Tecmater no se mueve; una corrida en curso bloquea; un destino de otro dueño no aparece.

## Evidencia

- Captura del selector y del choque.
- Prueba de bloqueo con la denegación del servidor.
- Firma del dueño de E6 y estado de la ficha.
