# Contratos pendientes de E1 · W1.4a a W1.8

- Estado: **PLANNED**. No se firman como `CLOSED`: la implementación no existe o no tiene todavía la evidencia que la ola exige.
- Autor: sesión principal, 30-nov-2026.
- Regla: un contrato no se cierra por narrativa. Cada fila dice qué falta y qué prueba lo demuestra.

## W1.4a · Mínimo para aprobar, huella de piezas y lectura que decide

- Estado: **CLOSED**.
- Contrato: `contracts/W1.4a.md`. Evidencia: `evidence/W1.4a/approval.md`.
- Implementado: `view/src/approval.ts`, los remotos `boardApprovalPreview`, `boardSetApprovalEffects`, `boardRemoveApprovalEffect` y `boardRecordDecisionRead`, y la guarda de `boardApprove`/`boardApproveWithEdits`.
- Pruebas: `approval-minimum.spec.ts`, `piece-fingerprint.spec.ts`, `decision-read.spec.ts`, regresión `approvals.spec.ts`; 18 pruebas.
- Pendiente de la entrega, no de la ola: la cáscara visual P13 (E3) consume este read model.

## W1.4b · Contrato por operación

- Estado: **CLOSED**.
- Contrato: `contracts/W1.4b.md`. Evidencia: `evidence/W1.4b/operation.md`.
- Implementado: `board/src/operations.ts` (ledger y dominio propio), `operationLedger()` en el board, `sendMailOperations` y `writeMwtOperation`, adaptadores de correo y MWT, y `boardOperations` en la vista.
- Pruebas: cinco escenarios de §9.3, tres del adaptador de correo, cuatro de MWT, dos de durabilidad y dos de lectura; 46 pruebas.
- Límites: no garantiza exactamente una vez; el panel de operaciones es E3; el modo remoto/espejo no se ejercita.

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
