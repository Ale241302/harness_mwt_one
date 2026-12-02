# Ficha · Crear pedido o espacio desde una entrada · W3.6

- Ola y entrega: E3 · W3.6. Lienzo: `SP_F27.dc.html`.
- Objetivo del usuario: convertir un correo, un aviso o una entrada manual en un pedido rastreable, una sola vez.
- Dónde vive: «Nueva tarea» de la Mesa, «Crear tarea» del correo y «Crear espacio desde correo».
- Autoridad: crear un espacio desde un correo no activa documentos, herencia ni permisos por interpretar el mensaje; esas decisiones siguen F25, F14 y F17. La identidad del gesto se guarda antes de enviar.
- Dependencia: la creación de pedido desde una fuente con referencia estable existe; la creación manual sin referencia y la creación de espacio desde correo necesitan ajuste. Si no se corrige, queda bloqueada con dueño `faberloom-mail`.

## Piel

- Tokens: superficie `-1` y `-2`; `--dsw-alias-label-tertiary` para el origen; `--dsw-alias-state-warn-primary` para «falta fecha de entrega»; `--dsw-alias-button-primary-fill` solo en Crear.
- Fila de 44 px; referencia del correo en monoespaciada, sin truncar.

## Estados

- Vacío: sin origen, «elegí un correo o escribí un título», sin botón.
- Carga: «creando», con la identidad del gesto ya guardada.
- Error: no crea dos veces; si se corta, se consulta antes de repetir.
- Bloqueado: origen ajeno o sin autoridad, candado y motivo.
- Por verificar: ámbar si el servidor no confirmó.
- Confirmado: verde y «creado una vez · enlazado al origen».

## Copy

«Crear pedido o espacio desde una entrada», «Origen: hilo de correo y PDF», «Espacio: Marluvas (confirmado)», «Falta fecha de entrega», «Qué se necesita: registrar la OC», «Crear», «creado una vez · enlazado al origen». Sin guion largo.

## Interacción

- 2 gestos más `e`; crear espacio o activar añade F25.
- Teclado: `Tab` por los campos, `Enter` crea, `Esc` cierra sin crear.
- Teléfono: formulario de una columna, botón fijo al pie.

## Pruebas

- Crear una vez con referencia estable.
- Negativos: doble envío no duplica; sin referencia no se inventa identidad; crear espacio no activa documentos ni permisos.

## Evidencia

- Captura del formulario con origen y falta visible.
- Prueba de doble envío y de identidad.
- Firma del dueño y estado de la ficha.
