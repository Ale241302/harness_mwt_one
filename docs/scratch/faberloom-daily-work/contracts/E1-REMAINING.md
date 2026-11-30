# Contratos pendientes de E1 · W1.4a a W1.8

- Estado: **PLANNED**. No se firman como `CLOSED`: la implementación no existe o no tiene todavía la evidencia que la ola exige.
- Autor: sesión principal, 30-nov-2026.
- Regla: un contrato no se cierra por narrativa. Cada fila dice qué falta y qué prueba lo demuestra.

## W1.4a · Mínimo para aprobar, huella de piezas y lectura que decide

- Superficies: `packages/faberloom/view/**` (aprobación), `packages/faberloom/board/**`, `packages/faberloom/effects-mail/**`, `packages/client/ui-faberloom/**`.
- Agente: `faberloom-mail` + `faberloom-ui`. Skills: `api-and-interface-design`, `test-driven-development`, `faberloom-effect-gate`, `frontend-ui-engineering`.
- Lo que ya existe: `board.approve` exige `expectedArtifactVersion` y `expectedArtifactHash`; `approveWithEdits` revalida contra la versión editada; `sendEmailDraft` exige `seenUpdatedAt` y `seenRevision`; las revisiones son versionadas.
- Lo que falta: un modelo de lectura de aprobación que enumere etapa, versión, efectos planificados y quitables, destinatarios, si se deshace y «Queda escrito»; la operación que quita un efecto y crea N+1; la huella que cubre todas las piezas; la lectura que alimenta la pieza como bloqueo de Aprobar con motivo y salidas; la lectura de contexto que permite aprobar con el error a la vista.
- Pruebas exigidas: `view/tests/approval-minimum.spec.ts` (S11.1 con tres efectos, S11.3, S18.2), `view/tests/piece-fingerprint.spec.ts`, `view/tests/decision-read.spec.ts`, regresión `approvals.spec.ts`.
- Bloqueo actual: la superficie F01 es una UI y un read model que no existen en este árbol; el board no guarda efectos planificados antes de ejecutar. No se cierra con una prueba de servicio aislada.
- Siguiente paso: diseñar el read model `approvalPreview(itemId)` y la operación `removeEffect(itemId, effectId, expectedVersion)` en board, con la ficha de pantalla antes de tocar la UI.

## W1.4b · Contrato por operación

- Superficies: `view`, `effects-mail`, `effects-mwt`, `board`, `notices`.
- Agente: `faberloom-mail` + `faberloom-learning`. Skills: `test-driven-development`, `error-handling`, `faberloom-effect-gate`, `observability-and-instrumentation`.
- Lo que ya existe: `BoardEffect` registra ref, detalle y autorización; los estados de efecto y la reconciliación están en el board (`executionOutcome`, `effectKey`, ventana de reversión).
- Lo que falta: renglón de intento antes del efecto (si no se puede anotar, no se ejecuta); renglón de resultado con estado, hora y prueba; los siete estados por destinatario; cancelar solo lo no ejecutado; agregado de etapa persistido; los cinco escenarios de ANATOMIA §9.3.
- Pruebas exigidas: `view/tests/operation-contract.spec.ts`, `effects-mail/tests/operation-contract.spec.ts`, `effects-mwt/tests/operation-contract.spec.ts` con doble de proveedor.
- Bloqueo actual: el ledger actual registra el efecto, no el intento previo por destinatario. Falta el modelo y la migración de estado.
- Siguiente paso: extender `BoardEffect` con intent por destinatario y un `OperationLedger` durable antes de tocar los adaptadores.

## W1.5 · Aislamiento de espacios

- Superficies: `access`, `connections`, `session-agent`, `context`, `knowledge-index`, `mcp-server`, `packages/api/session-controller`.
- Agente: `faberloom-mail` + `faberloom-learning`. Skills: `security-and-hardening`, `faberloom-memory-gate`, `security-review`.
- Lo que ya existe: `access.check` acota por agente y contexto; `connections` y `context` tienen pruebas de contenido externo; `board-isolation` y `board-tenant` existen.
- Lo que falta: contexto de ejecución confiable (persistir `spaceId`/`agentId` en la metadata de la sesión y validarlo al crearla), autorización de lectura común, corte de sesiones, cachés y material heredado sin procedencia, y el negativo de una ruta no acreditada que devuelve metadatos.
- Pruebas exigidas: `access/tests/space-isolation-v22.spec.ts` (extendida), `connections/tests/context-cut.spec.ts`, `session-agent/tests/space-scope.spec.ts`, regresión `access/tests/external-content.spec.ts`.
- Bloqueo actual: la identidad de W1.1 se deriva de `cwd`. Cerrarlo exige un cambio en la creación de sesiones y en el header, con su nota de persistencia.
- Siguiente paso: agregar `faberloomAgentId`/`faberloomSpaceId` al header de sesión al crearla desde una superficie autorizada y leerlo antes que `cwd`; prueba negativa de sesión creada con el `cwd` de otro Space.

## W1.6 · Mesa controlable, archivar y suspensión por incidente

- Superficies: `board`, `view`, `packages/client/ui-faberloom`, `notices`.
- Agente: `faberloom-learning` + `faberloom-ui`. Skills: `frontend-ui-engineering`, `antislop-ui`, `faberloom-appearance-gate`, `test-driven-development`.
- Lo que falta: deduplicación de tarjetas por trabajo, espacio correcto o «por confirmar», archivar en lugar de borrar con recuperación, suspensión automática e idempotente por incidente grave y aviso «Ver qué pasó» sin botón «Contener».
- Pruebas exigidas: `board/tests/mesa-v22.spec.ts`, `view/tests/archive-not-delete.spec.ts`, `view/tests/incident-suspend.spec.ts`, regresión `board/tests/board-effects.spec.ts`.
- Bloqueo actual: el board no tiene `archive` ni `suspend`; la Mesa es una proyección de UI que no existe en este árbol.
- Siguiente paso: operaciones `archiveItem`, `restoreItem` y `suspendForIncident` en board, idempotentes por clave de incidente, antes de la captura de Mesa.

## W1.7 · «¿Dónde quedó?» con las filas de E1

- Superficies: `view`, `packages/client/ui-faberloom`, `packages/client/ui-layout`.
- Agente: `faberloom-ui` + `faberloom-docs`. Skills: `frontend-ui-engineering`, `documentation-and-adrs`, `faberloom-appearance-gate`.
- Lo que falta: entrada en Configurar, tabla «Antes / Ahora / Qué pasó» con ancla por fila, y que el ancla abra el objeto y control correctos; «Pausar» de un flujo apunta a su rutina.
- Pruebas exigidas: `view/tests/donde-quedo-e1.spec.ts`, `control.py` sin fallas, recorrido de cada ancla.
- Bloqueo actual: no existe la tabla ni la entrada; depende de que W1.1–W1.6 fijen los controles que se mueven.
- Siguiente paso: inventario de filas de E1 y su ancla, antes de dibujar la tabla.

## W1.8 · Cierre de E1

- Superficies: todo el alcance de E1.
- Agente: `faberloom-qa` + `faberloom-reviewer` + `faberloom-security` + `faberloom-evidence`. Skills: `verification-loop`, `delivery-gate`, `code-review-and-quality`, `faberloom-close-wave`.
- Estado: **BLOCKED** por W1.4a, W1.4b, W1.5, W1.6 y W1.7. No se puede firmar el cierre de E1 con cinco olas abiertas.
- Lo que ya está: W1.1, W1.2 y W1.3 cerradas con evidencia y 408 pruebas verdes en el conjunto afectado.
- Siguiente paso: cerrar las cinco olas, repetir A01–A07, A09–A10, A13–A15, A12 grave, A25/A26, CA-09, CA-10 y los tramos de E1 sobre el commit integrado; después `CLOSE_E1.md`, acta y retroceso.
