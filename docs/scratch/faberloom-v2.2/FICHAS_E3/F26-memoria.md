# Ficha · Memoria: no aplica o retirar uso · W3.6

- Ola y entrega: E3 · W3.6. Lienzo: `SP_F26.dc.html`.
- Objetivo del usuario: indicar que una memoria no sirve para este pedido, o detener su uso futuro.
- Dónde vive: página del espacio, «Lo que aprendió»; caso, «Casos parecidos»; y el «⋯» de una memoria.
- Autoridad: «No aplica en este pedido» solo afecta ese pedido y se puede quitar. «Retirar uso» exige consumidores acreditados y archivo. «Olvidar» que borra la fila queda bloqueado.
- Dependencia: E7 y el contrato de memoria. Hoy `forgetMemory` borra la fila. Queda bloqueada con dueño `faberloom-learning`; no se renombra el borrado como archivo.

## Piel

- Tokens: superficie `-1` y `-2`; `--dsw-alias-label-tertiary` para el origen; `--dsw-alias-border-l4` para la marca; candado y chip lavanda para lo bloqueado; `--dsw-alias-button-primary-fill` solo en la acción válida.
- Fila de 44 px; origen «sesión 12-nov» y uso «usada en esta propuesta» visibles.

## Estados

- Vacío: sin memoria, «este espacio no aprendió nada todavía», sin botón.
- Carga: «leyendo consumidores».
- Error: no cambia la marca; el motivo se lee.
- Bloqueado: «Retirar uso» y «Olvidar» con candado y motivo; el motivo se ve sin clic.
- Por verificar: ámbar y «por confirmar».
- Confirmado: verde solo con la versión del servidor.
- La exclusión puntual se quita en el mismo pedido.

## Copy

«Memoria: no aplica o retirar uso», «Origen: sesión 12-nov», «Usada en esta propuesta», «No aplica en este pedido», «Retirar uso · bloqueado», «Olvidar · bloqueado», «excluida de este pedido». Sin guion largo.

## Interacción

- 1 gesto para «No aplica»; 1 para quitar la marca.
- Teclado: `Enter` aplica, `Esc` cierra; el foco vuelve a la fila.
- Teléfono: hoja inferior con la memoria y su origen.

## Pruebas

- No aplica y quitar la marca con versión.
- Negativos: «Olvidar» no borra; una memoria retirada no se usa; un pedido ajeno no ve la memoria.

## Evidencia

- Captura de la memoria con sus dos bloqueos.
- Prueba de que el borrado no se ejecuta.
- Firma del dueño de E7 y estado de la ficha.
