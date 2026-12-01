# Evidencia — W1.6 — Mesa controlable, archivar y suspensión por incidente

- Ola: W1.6 — E1
- Contrato: `contracts/W1.6.md`
- Estado: **CLOSED**.

## 1 — Qué cambió

1. **Archivar en lugar de borrar.** `board.archiveItem` marca `archivedAt`/`archivedReason` y conserva la fila, el historial y los claims; `restoreItem` la devuelve. `remove` archiva: no queda un camino público que destruya el trabajo. `list` excluye archivados; `listArchived` los lee.
2. **Una tarjeta por trabajo, dentro de su Space.** `view/src/mesa.ts` descarta archivados y Spaces no legibles, agrupa por `businessKey` (o `idempotencyKey`, o id) **incluyendo el Space**, elige la más reciente viva y marca `spacePending` cuando no hay Space. `overview` y los remotos de archivar/restaurar usan la misma proyección.
3. **Suspensión propia, con historial, salida y re-suspensión.** `SUSPENDIDO` es un estado nuevo (no `ERROR_SIN_SALIDA`); `suspendForIncident` guarda una entrada por `incidentKey` y no reescribe una clave ya vista mientras el ítem sigue suspendido (K1→K2→K1 deja dos entradas y conserva el instante de K2 en el ítem y el de K1 en el historial). Tras liberar, la misma clave vuelve a suspender porque el incidente volvió a ocurrir. `releaseIncident` exige escritor humano, devuelve el ítem al estado previo a la primera suspensión (lo lee del historial, así que sobrevive al wire) y mantiene el historial. Mientras dura la suspensión, cualquier comando que intente escribir otro estado se rechaza con `ITEM_SUSPENDED`; el remoto marca leídos los avisos abiertos de ese ítem.
4. **Aviso sin «Contener», por ítem y para el dueño.** `notices.raiseIncident` deduplica por `(dueño, ítem, incidentKey)`, así dos ítems con la misma clave reciben su aviso; el aviso va al `ownerId` del ítem, no al actor que suspende, y expone solo `view-details` («Ver qué pasó»). `contain` no es representable. `view/src/incident.ts` levanta el aviso solo si el ítem quedó realmente suspendido; si la clave ya estaba resuelta, devuelve `notice: null`.
5. **Descartar sigue siendo una decisión.** `boardDiscard` conserva `DESCARTADO`, su razón y su evento; archivar es la acción recuperable y separada. El panel conserva «Descartar»; la lista de archivados y el botón «Restaurar» son la pieza de UI pendiente.

## 2 — Corridas

```text
corepack pnpm exec vitest run \
  packages/faberloom/board/tests \
  packages/faberloom/view/tests \
  packages/faberloom/notices/tests

Test Files  72 passed (72)
Tests       815 passed | 3 skipped (818)
```

- `board/tests/mesa-v22.spec.ts`: 15 pruebas; `board-effects.spec.ts` añade la conciliación rechazada durante la suspensión y `board-candidate.spec.ts` la asignación rechazada.
- `view/tests/archive-not-delete.spec.ts`: 4; `mesa-dedup.spec.ts`: 10; `incident-suspend.spec.ts`: 9.
- `notices/tests/notices.spec.ts`: 6.
- Regresión `board/tests/board-effects.spec.ts`, `view/tests/approvals.spec.ts` y el paquete cliente en verde.
- `tsc -b` de board, view, notices y client en 0; `pnpm run typecheck` en 0.

## 3 — Cómo se prueba

- `mesa-v22.spec.ts`: archivar oculta de `list` y conserva la fila; restaurar dos veces no escribe; archivar dos veces no escribe; suspender dos veces con la misma clave deja una suspensión; K1→K2→K1 no reescribe K1 (instante vigente de K2 e historial con ambas); la misma clave tras liberar suspende de nuevo; liberar desde `APROBADO` restaura `APROBADO` y desde el historial cuando el wire perdió el campo; `discard`, `requestData` y `fail` se rechazan durante la suspensión; `EJECUTADO`, `DESCARTADO` y `SUSTITUIDO` no se suspenden; archivar o suspender un ítem ajeno se deniega; `remove` archiva.
- `board-effects.spec.ts`: un efecto despachado antes de la suspensión no se concilia mientras dura (`ITEM_SUSPENDED`) y se concilia después de liberar. `board-candidate.spec.ts`: asignar a un Space un ítem suspendido se rechaza antes de tocar el par.
- `archive-not-delete.spec.ts`: archivar por la vista, restaurar, descartar conserva su decisión y no archiva, identidad de solo lectura rechazada, ítem ajeno denegado.
- `mesa-dedup.spec.ts`: dos ítems con la misma clave producen una tarjeta; el archivado no gana; sin Space se marca «por confirmar»; un ítem de otro Space no aparece; la misma clave en dos Spaces legibles o en dos empresas produce dos tarjetas.
- `incident-suspend.spec.ts`: misma clave → una suspensión y un aviso; clave distinta → otro; la misma clave en dos ítems → un aviso por ítem con su `itemId`; el aviso va al dueño del ítem aunque suspenda un actor cross-tenant; una clave ya resuelta no levanta aviso; el aviso trae `view-details` y no `contain`; el ítem sigue; clave vacía rechazada; el wiring de la vista reutiliza el aviso y lo resuelve al liberar.
- `notices.spec.ts`: publicación, aislamiento por dueño, `markRead`/`markAllRead` y dedupe; la reutilización del incidente se prueba en `incident-suspend.spec.ts`.

## 4 — Control negativo

- Archivar un ítem y comprobar que `list` no lo devuelve, que la fila sigue y que `restoreItem` lo devuelve.
- Dos `suspendForIncident` con la misma clave: una suspensión, un aviso, mismo `suspendedAt`; K1→K2→K1 no reescribe K1.
- Dos ítems con el mismo `businessKey` en Spaces distintos: dos tarjetas.
- El aviso de incidente solo ofrece «Ver qué pasó»; «Contener» no existe en el tipo ni en el texto.
- Un ítem ajeno: archivar, suspender o verlo se deniega.

## 5 — Límites

- La banda visual del incidente y la lista de archivados con «Restaurar» consumirán `boardIncidentNotices`, `boardArchivedItems` y `boardRestoreItem`; el cliente aún no las monta, y la captura de la Mesa queda pendiente de esa pieza.
- La clave de incidente se limita a 200 caracteres, el motivo a 2.000 y el historial a las 50 entradas más recientes; un incidente sin clave se rechaza en las tres capas.
- La liberación exige un escritor humano en el board; el actor de la vista es humano por proceso. Marca leídos todos los avisos de incidente abiertos de ese ítem y no hay barrido automático.
- El historial conserva las 50 entradas más recientes; una clave fuera de esa ventana puede volver a suspender mientras otro incidente está activo. Una fila suspendida antes de este corte no tiene snapshot ni historial: libera a `PENDIENTE_CRITERIO` y puede volver a suspenderse con la misma clave.
- El modo remoto `on` no se ejerce en estas pruebas; la liberación lee el estado previo del historial, no de un campo que el wire descarte.
- La dedup incluye empresa y Space: dos empresas o dos Spaces con la misma clave no colapsan; un lector cross-tenant ve una tarjeta por empresa.
- La suspensión no cancela una ejecución ya en curso; la detiene la barrera de pausa de W1.2. Si el ítem venía de `EJECUCION_PENDIENTE` y el barrido intenta despachar durante la suspensión, el mensaje se cancela y la reserva se libera; liberar no rearma ese efecto y la salida es declararlo fallido y reintentar. Un efecto despachado **antes** sigue siendo conciliable, pero `reconcile` se rechaza mientras dura y se registra al liberar; si el mensaje ya estaba reclamado, queda `DESPACHADO` sin desenlace hasta liberar y conciliar, sin doble envío.
- La suspensión congela el estado, no el contenido: `saveEdits`, `setSeverity`, `reclassify`, `setRoutine`, `resolveCandidate` y `archiveItem` siguen escribiendo. Editar un `APROBADO` o un `EJECUCION_PENDIENTE` suspendido sigue permitido y, al liberar, la aprobación queda `APPROVAL_UNVERIFIED`.
- Queda una ventana de concurrencia entre `assignWorkspace` y `suspendForIncident`: el cuerpo serializado re-chequea la suspensión, pero una suspensión que entre después de ese chequeo puede dejar un `pendingCandidate` en un par no sustituible; es del mismo dueño y se resuelve con `resolveCandidate`.
- Los archivados no se purgan; la retención es una decisión posterior. Un archivado no terminal sigue siendo dueño de su `businessKey` hasta que se restaure o cierre.
- `SUSPENDIDO` viaja como `state`; su `status` heredado es `needs_review`, así que un consumidor que solo mire `status` debe consultar `state` para distinguirlo de un pendiente normal.
- La suspensión congela el **estado**, no el contenido: `saveEdits`, `setSeverity`, `reclassify`, `setRoutine`, `resolveCandidate` y `archiveItem` siguen escribiendo. Una edición sobre un `APROBADO` suspendido invalida la aprobación al liberar (`APPROVAL_UNVERIFIED`).
- La idempotencia de la suspensión es por historial durable; dos llamadas concurrentes sobre el mismo `incidentKey` pueden competir en el `update` y una reporta el conflicto de fila, sin duplicar la suspensión.
- El catálogo generado (`api-catalog.ts` y `docs/subsystems/faberloom.md`) queda con la unión de estados anterior porque `gen-cordis-api`/`gen-cordis-catalog` siguen bloqueados por deuda de tipos ajena; dueño: mantenimiento del catálogo.

## 6 — Revisión

- Primera ronda: `NEEDS_WORK` de código y seguridad. Bloqueos: el descarte cambió de significado y quedó dividido entre vista y tool; la suspensión reescribía el instante con K1→K2→K1; el aviso se deduplicaba sin el ítem; la dedup fusionaba Spaces distintos; el aviso iba al actor y no al dueño; no había salida humana a `SUSPENDIDO`; faltaban pruebas exigidas y la evidencia afirmaba una banda de UI inexistente.
- Corregido: `boardDiscard` vuelve a su decisión `DESCARTADO` y archivar es un remoto aparte; historial de suspensiones y `releaseIncident`; aviso por dueño+ítem+clave y al dueño del ítem; dedup con Space; topes de clave y motivo; JSDoc de `deleteBoardItem`; pruebas de suspensión ajena, K1→K2→K1, liberación, mismo ítem/clave y dos Spaces; README de board y view actualizados; evidencia corregida.
- Segunda ronda: `NEEDS_WORK` por un test de K1→K2→K1 que comparaba el instante equivocado (fallaba bajo carga), por la re-suspensión tras liberar, el aviso que sobrevivía a la liberación, la liberación sin escritor humano y la dedup sin empresa. Corregido: la prueba mira el instante vigente y el historial; la misma clave vuelve a suspender tras liberar y el aviso solo se levanta si hubo suspensión; liberar marca leído el aviso y exige escritor humano; la clave de dedup incluye empresa; topes de historial; README y evidencia corregidos.
- Tercera ronda: `NEEDS_WORK` porque `toItem` quitaba `suspendedFrom` del payload remoto y la liberación en modo `on` perdía el estado previo; además, suspender un ítem cerrado lo devolvía a la mesa y bloqueaba su clave. Corregido: el historial guarda `from` por entrada y la liberación lo lee de la última entrada con estado previo; un ítem cerrado (`EJECUTADO`/`DESCARTADO`/`SUSTITUIDO`) no acepta incidente; prueba de liberar desde `APROBADO`; clave sin caracteres de control; JSDoc del remoto; aviso resuelto para todos los incidentes del ítem; test renombrado y sin mock muerto.
- Cuarta ronda: `NEEDS_WORK` por el estado escrito durante la suspensión en modo `on` (el wire no lo lleva). Corregido: la suspensión es dueña del estado y un comando que intente escribir otro estado mientras dura se rechaza con `ITEM_SUSPENDED`; el test de liberación desde `APROBADO` y el del historial sin campo interno lo cubren. Seguridad dio `PASS` con los límites de §5, incluido que liberar no rearma el efecto cancelado.
- Quinta ronda: `NEEDS_WORK` porque `reconcile` escribía el desenlace por `commitItem` directo y esquivaba el guard de la suspensión. Corregido: el guard vive en `applyCommand`, el paso que comparten `off` y `on`, con `suspend_incident`/`release_incident` como únicas excepciones; `reconcile` de un efecto despachado se rechaza mientras dura y se registra tras liberar (`board-effects.spec.ts`); `assignWorkspace`/rekey se rechazan antes de tocar el par (`board-candidate.spec.ts`); `ITEM_CLOSED` se comprueba también dentro del `transform`; `discard`/`requestData`/`fail` probados; README y contrato separan el despacho durante la suspensión del efecto despachado antes y declaran que la suspensión congela el estado, no el contenido.
- Cierre: `PASS` de código y de seguridad. El acta acepta los límites de §5: la suspensión congela el estado y no el contenido; `reconcile` espera a la liberación; un despacho reclamado queda `DESPACHADO` hasta liberar y conciliar; queda una ventana de concurrencia entre asignar y suspender; el historial retiene 50 entradas; las filas anteriores al corte liberan a `PENDIENTE_CRITERIO`. Firma del CEO.
