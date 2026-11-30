# Evidencia — W1.6 — Mesa controlable, archivar y suspensión por incidente

- Ola: W1.6 — E1
- Contrato: `contracts/W1.6.md`
- Estado: en revisión.

## 1 — Qué cambió

1. **Archivar en lugar de borrar.** `board.archiveItem` marca `archivedAt`/`archivedReason` y conserva la fila, el historial y los claims de `businessKey`/`idempotencyKey`; `restoreItem` la devuelve. `remove` ya no destruye: archiva. `list` excluye archivados; `listArchived` los lee.
2. **Una tarjeta por trabajo.** La proyección `view/src/mesa.ts` descarta archivados y Spaces no legibles, agrupa por `businessKey` (o `idempotencyKey`, o id), elige la más reciente viva y marca `spacePending` cuando no hay Space. `overview` y los remotos de archivar/restaurar usan la misma proyección.
3. **Suspensión propia y idempotente.** `SUSPENDIDO` es un estado nuevo (no `ERROR_SIN_SALIDA`); `suspendForIncident` conserva el primer `suspendedAt` por `incidentKey` y no escribe una segunda vez. El ítem no se borra.
4. **Aviso sin «Contener».** `notices.raiseIncident` reutiliza el aviso no leído de la misma clave y expone solo la acción `view-details` («Ver qué pasó»); `contain` no es representable. `view/src/incident.ts` coordina la suspensión y el aviso una vez por clave; `boardSuspendForIncident` y `boardIncidentNotices` lo exponen.
5. **Descarte que archiva.** `boardDiscard` conserva su contrato y ahora archiva; el botón del panel dice «Archivar».

## 2 — Corridas

```text
corepack pnpm exec vitest run \
  packages/faberloom/board/tests \
  packages/faberloom/view/tests \
  packages/faberloom/notices/tests \
  packages/faberloom/mcp-server/tests

Test Files  81 passed (81)
Tests       871 passed | 3 skipped (874)
```

- `board/tests/mesa-v22.spec.ts`: 6 pruebas; el paquete board completo, 368.
- `view/tests/archive-not-delete.spec.ts`: 4; `mesa-dedup.spec.ts`: 8; `incident-suspend.spec.ts`: 6; el paquete view completo, 424 + 1 de wiring.
- `notices/tests/notices.spec.ts`: 6.
- `tsc -b` de board, view, notices y client en 0.
- Cliente: `registration.client.spec.tsx` se ajustó a la etiqueta «Archivar»; W-81 y W-90 verdes.

## 3 — Cómo se prueba

- `mesa-v22.spec.ts`: archivar oculta de `list` y conserva la fila; restaurar dos veces no rompe; suspender dos veces con la misma clave deja una suspensión y un instante; otra clave suspende de nuevo; un ítem ajeno se deniega; `remove` archiva.
- `archive-not-delete.spec.ts`: archivar por la vista, restaurar, descartar archiva, identidad de solo lectura rechazada, ítem ajeno denegado.
- `mesa-dedup.spec.ts`: dos ítems con la misma clave producen una tarjeta; el archivado no gana; sin Space se marca «por confirmar»; un ítem de otro Space no aparece; `overview()` usa la misma proyección.
- `incident-suspend.spec.ts`: misma clave → una suspensión y un aviso; clave distinta → otro; el aviso trae `view-details` y no `contain`; el ítem sigue; clave vacía rechazada; el wiring de la vista devuelve el mismo aviso al repetir.
- `notices.spec.ts`: los avisos previos conservan su forma y el incidente reutiliza el no leído.

## 4 — Control negativo

- Archivar un ítem y comprobar que `list` no lo devuelve, que la fila sigue y que `restoreItem` lo devuelve.
- Dos `suspendForIncident` con la misma clave: una suspensión, un aviso, mismo `suspendedAt`.
- Dos ítems con el mismo `businessKey`: una tarjeta.
- El aviso de incidente solo ofrece «Ver qué pasó»; «Contener» no existe en el tipo ni en el texto.
- Un ítem ajeno: archivar, suspender o verlo se deniega.

## 5 — Límites

- La banda visual del incidente consume `boardIncidentNotices`; la captura de la Mesa y de la banda se adjunta cuando la superficie de UI esté montada. El dato, la acción y el texto se prueban en el servicio.
- El agrupado no fusiona ítems de Spaces distintos: la clave agrupa dentro del ámbito legible.
- Un incidente sin `incidentKey` se rechaza; sin clave no hay idempotencia.
- La suspensión no cancela una ejecución ya en curso; la detiene la barrera de pausa de W1.2 en el siguiente paso.
- Los archivados no se purgan en esta ola; la retención es una decisión posterior.
- El catálogo generado (`api-catalog.ts` y `docs/subsystems/faberloom.md`) queda con la unión de estados anterior porque `gen-cordis-api`/`gen-cordis-catalog` siguen bloqueados por deuda de tipos ajena; dueño: mantenimiento del catálogo.

## 6 — Revisión

- Pendiente: revisión de código y de seguridad independientes. La firma del acta es del CEO; el autor no firma su propio cierre.
