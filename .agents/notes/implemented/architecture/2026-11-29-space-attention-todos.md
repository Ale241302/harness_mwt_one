# Agent Note: La tira de atención del Space es una lista de pendientes reales

Status: implemented

## Problem

La cabecera del Space mostraba una sola tarjeta, y casi siempre la misma: los ítems de la Mesa sin Space registrado. Las otras dos tarjetas (documentos y autonomía) existían en el código con `alert: false`, así que la tira las descartaba aunque el Space no tuviera ni un archivo ni una corrida medida. El resultado contradecía el propósito de la sección: el dueño veía un aviso de calidad de datos en lugar de las cosas que puede hacer para que el Space funcione, y un Space vacío parecía tener un único pendiente.

## Decision

La tira se arma con tarjetas de pendientes y solo entran las que nombran algo por hacer:

1. **Mesa** — casos esperando tu decisión; si no hay, ítems de la Mesa sin Space.
2. **Rutinas** — sin rutinas, o todas en pausa.
3. **Documentos** — la carpeta del Space y sus ámbitos no tienen archivos.
4. **Agente y permisos** — sin agente responsable, en Propone, o autonomía sin medir (menos de 10 corridas).

Cada tarjeta lleva número, tono (`urgent` bloquea trabajo, `pending` solo espera) y una acción que lleva a la sección que la resuelve. El contador de la cabecera es el número de tarjetas, y si no queda ninguna se muestra el estado en calma. Todos los números salen del overview y del detalle ya leídos: no hay datos nuevos ni estimaciones.

## Alternatives considered

**Mantener una sola tarjeta y contar solo los ítems sin Space.** Se descartó porque oculta el resto del trabajo pendiente y convierte la cabecera en un aviso de calidad de datos.

**Mostrar las tarjetas sin número ni acción.** Se descartó porque la tira quedaría decorativa; el dueño necesita saber cuántos pendientes hay y desde dónde resolverlos.

## Consequences

Un Space vacío muestra sus tres o cuatro pendientes en vez de un solo aviso. El aviso de 1789 ítems sin Space deja de disfrazarse de "rutinas listas": vive en su propia tarjeta y su acción abre la Mesa. La regresión está en `packages/client/ui-faberloom/tests/registration.client.spec.tsx`.
