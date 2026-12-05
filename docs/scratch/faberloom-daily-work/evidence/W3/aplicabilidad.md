# E3 — Aplicabilidad y excepciones

- Entrega: E3.
- Registro: `scripts/faberloom-daily/requirements.e3.json` (53 requisitos: 32 demostrados y 21 no comprobados).
- Control: `python scripts/faberloom-daily/control.py --registro scripts/faberloom-daily/requirements.e3.json --digest scripts/faberloom-daily/requirements.e3.digest --inventario docs/scratch/faberloom-daily-work/evidence/W3/aplicabilidad.md`.
- Decisión: reencuadre de W3.1 aprobado por el CEO el 2-dic-2026. La ola cierra por su objetivo; cada resultado M viaja con la ola que posee la capacidad que lo hace posible.

Ningún requisito se declara `no-aplicable`. Lo que E3 no demuestra queda `no-comprobada` con dueño y ola de cierre escritos en el registro. Este archivo es el inventario que `control.py` exige para cada `no-comprobada`.

## M02–M19 · movidas con su capacidad

La auditoría estricta está en `evidence/W3/M02-M19.md`. E3 demuestra las cláusulas que sus superficies ejercen; las demás no se simulan.

| Requisito | Qué demuestra E3 | Capacidad que falta | Se cierra en | Dueño |
|---|---|---|---|---|
| M02 | Recordatorio con versión (F05) y el filtro de la cola | Bandejas Decidir/Hacer/Esperando y filtro «Lo mío» sobre `reminderAt` | E4 · W4.2 | `faberloom-learning` |
| M03 | Nada | Identidad de obligación (`obligationId`, recurso, predicado, episodio) | E4 · W4.1 | `faberloom-learning` |
| M05 | Dos referencias fiscales no se colapsan y se archivan por separado | Atribución pendiente y relación por PO compartida | E5 · W5.4 | `faberloom-learning` |
| M06 | Nada | Miembros, cobertura y pedido «por confirmar» de un resumen | E5 · W5.1 | `faberloom-learning` |
| M07 | Nada | Revalidación por condición de negocio y sus cuatro resultados | E5 · W5.3 | `faberloom-learning` |
| M08 | Nada | Obligaciones independientes que el avance no resuelve | E5 · W5.3 | `faberloom-learning` |
| M09 | Un fallo de lectura se informa y no se presenta como lista válida | `NO_VERIFICABLE`, lista parcial y fecha de última lectura por fuente | E6 · W6.1 | `faberloom-learning` |
| M10 | Archivo recuperable, restauración y descarte distinto de archivo | Revisión conjunta con resultado por elemento y versión de archivo | E5 · W5.1 | `faberloom-learning` |
| M12 | Ajuste separado y versionado, orden por prioridad efectiva, sin espacio que no supera a críticas, «sin puntaje» visible | Ajuste que sobrevive a una reingesta y orden incompleto proyectado | E4 · W4.1 | `faberloom-learning` |
| M13 | Conflicto sin elegir lado, revocación y borradores conservados | Señales simultáneas de Marluvas y Tecmater | E5 · W5.3 | `faberloom-learning` |
| M14 | `proforma.separation` y contradicción que exige confirmación | Control independiente de empresa, espacio, cuenta y fabricante | E5 · W5.1 | `faberloom-learning` |
| M16 | `NO_SPACE`, reintento tras conciliar y estados de ejecución visibles | Archivo bloqueado cuando el efecto es desconocido | E4 · W4.2 | `faberloom-learning` |
| M17 | Un solo efecto, timeout por confirmar y conciliación | Consulta sin conexión, última lectura y posición conservada | E6 · W6.1 | `faberloom-learning` |
| M18 | Nada | Recuento canónico con cobertura y estado estimado/no disponible | E5 · W5.4 | `faberloom-learning` |
| M19 | Primera visita sin ceros, miembros de N/M/K, resolución sin archivo y visita durable | Una lectura fallida que no avanza la base, por fuente | E4 · W4.1 | `faberloom-learning` |

## Restos de olas · lo que E3 no alcanza

| Requisito | Ola que lo encontró | Qué falta | Se cierra en | Dueño |
|---|---|---|---|---|
| CA-14 | W3.3 | El catálogo completo de destinos de Configurar; E3 prueba los destinos que el producto declara y el catálogo real de nueve secciones llega con Configurar | E5 · W5.4 | `faberloom-mail` |
| CA-34 | W3.4 | El pedido de otro espacio que exige revisión; el aviso ya abre su caso con el ítem nombrado | E6 · W6.1 | `faberloom-ui` |
| CA-30 | W3.5 | La aceptación en teléfono de la barra fija con los efectos desplegados | E7 · W7.2 | `faberloom-ui` |
| F07 | W3.6 | Mover un pedido con autoridad de origen, destino y choque entre espacios | E6 · W6.1 | `faberloom-mail` |
| F26 | W3.6 | Retirar el uso de una memoria conservando la fila y exigiendo sus consumidores | E7 · W7.2 | `faberloom-learning` |
| N1 | W3.6 | Correr una rutina a mano con versión, actor, ámbito e identidad del gesto | E5 · W5.3 | `faberloom-learning` |

## Lo que E3 cerró

El registro tiene 32 requisitos `demostrada`. Además de los 30 del acta, E3 cerró **CA-06** (corregir una falla en un gesto: aviso → rutina en pausa con Reactivar, candado y motivo sin clic) y **F08** («Archivados» lista, reabre y no borra). Ambos tienen prueba y evidencia en disco; el registro es la fuente y este archivo no repite su conteo.

## Regla de cierre

Un requisito pasa a `demostrada` solo cuando su prueba declarada existe, su evidencia está en disco y la ola que lo posee cerró con revisión independiente. `control.py` rechaza una excepción que no figure en este inventario, un estado desconocido, un dueño fuera de `owners.json` y, desde esta revisión, una prueba declarada que no existe: una fila `no-comprobada` solo puede nombrar un archivo real o el hueco explícito «sin prueba en E3».
