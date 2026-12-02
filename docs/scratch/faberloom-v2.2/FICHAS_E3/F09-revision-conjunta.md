# Ficha · Revisar juntos · W3.6

- Ola y entrega: E3 · W3.6. Lienzos: `SP_F09.dc.html` y la vista «Revisar juntos» de `V3_08`.
- Objetivo del usuario: revisar varios pedidos parecidos sin volver a la lista después de cada uno, con resultado por fila.
- Dónde vive: selección explícita de pedidos en Lo mío o por espacio, y la vista «Revisar juntos · elegís pedidos y decidís fila por fila».
- Autoridad: cada fila conserva las reglas de su operación. No hay «Aprobar todo» y la revisión conjunta no crea un caso nuevo ni una autorización para todos.
- Dependencia: E3 W3.2 fija el contrato común de revisión conjunta. Si no está, la ficha queda bloqueada con dueño `faberloom-ui`.

## Piel

- Tokens: superficie `-1` y `-2`; borde `-l4` para la fila abierta; `--dsw-alias-state-warn-primary` para la advertencia con círculo a medio llenar; `--dsw-alias-label-tertiary` para el resumen; `--dsw-alias-button-primary-fill` en la acción de la fila abierta.
- Fila de 44 px; resumen «1 aprobado · 1 por verificar · 2 por revisar» con cifras tabulares.

## Estados

- Vacío: sin selección, «elegí pedidos para revisar», sin botón.
- Carga: la lista abre con las filas y «preparando».
- Error: la fila que falla conserva su lugar y muestra el motivo; las demás siguen.
- Bloqueado: una fila con corrida en curso o efecto incierto queda con candado y motivo; no se salta su regla.
- Por verificar: ámbar y «por confirmar» por fila.
- Confirmado: verde por fila, solo con la versión del servidor.

## Copy

«Revisar juntos», «Fila abierta embarque 3 · propuesta v1 · 1 advertencia», «☐ Confirmo el plazo del embarque 3», «Aprobar v1», «Aprobar y registrar v1», «Saltar», «Resultado por fila, sin Aprobar todo». Sin guion largo.

## Interacción

- 2n + suma(w): 1 apertura, n−1 Siguiente/desplegar, n decisiones; Saltar añade su gesto por fila saltada.
- Teclado: `Enter` abre la fila, `S` salta, `Esc` vuelve a la lista con el resumen y el foco en la primera fila revisada.
- Teléfono: una fila a la vez, resumen fijo arriba.

## Pruebas

- Resultado por fila y salto con su gesto.
- Negativos: «Aprobar todo» falla; una fila bloqueada no se aprueba; una advertencia no confirmada no pasa.

## Evidencia

- Captura de la lista con tres resultados distintos.
- Prueba de que no existe «Aprobar todo».
- Prueba de foco y de vuelta a la lista.
