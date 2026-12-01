# Contratos pendientes de E1 · W1.4a a W1.8

- Estado: **W1.4a, W1.4b, W1.5 y W1.6 CLOSED**; **W1.7 PLANNED**; **W1.8 BLOCKED** por W1.7.
- Autor: sesión principal, 30-nov-2026; actualizado el 1-dic-2026.
- Regla: un contrato no se cierra por narrativa. Cada fila dice qué falta y qué prueba lo demuestra.

| Ola | Estado | Evidencia |
|---|---|---|
| W1.4a | **CLOSED** | `evidence/W1.4a/approval.md` |
| W1.4b | **CLOSED** | `evidence/W1.4b/operation.md` |
| W1.5 | **CLOSED** | `evidence/W1.5/space.md` |
| W1.6 | **CLOSED** | `evidence/W1.6/mesa.md` |
| W1.7 | PLANNED | contrato por escribir |
| W1.8 | BLOCKED | depende de W1.7 |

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
- Pruebas: cinco escenarios de §9.3, tres del adaptador de correo, cuatro de MWT, dos de durabilidad, la reconciliación y los bordes; 74 pruebas del foco en el cierre.
- Límites: no garantiza exactamente una vez; el panel de operaciones es E3; el modo remoto/espejo no se ejercita.

## W1.5 · Aislamiento de espacios

- Estado: **CLOSED**. Contrato: `contracts/W1.5.md`. Evidencia: `evidence/W1.5/space.md`.
- Superficies: `access`, `connections`, `session-agent`, `context`, `knowledge-index`, `mcp-server`, `packages/api/session-controller`.
- Implementado: procedencia durable de sesión leída antes de `cwd`, cuarentena que corta el pipeline de tools, ámbito de lectura por sesión y escritura por subárbol, concesiones de solo lectura, menciones y catálogo de agentes confinados, tools de operador con dueño, y matriz A1/A2/B1.
- Pruebas: `session-agent/tests/space-scope.spec.ts`, `access/tests/space-isolation-v22.spec.ts` (extendida), `connections/tests/context-cut.spec.ts`, `spaces/tests/isolation-matrix.spec.ts`, `tool-faberloom/tests/spaces-read-isolation.spec.ts` y la regresión de acceso.
- Límites: un solo propietario; procedencia por sesión; sesiones previas resuelven por `cwd` una vez; cuarentena y ámbito fallido deniegan tools; historial y caché global del Knowledge Hub; banda y lista de archivados son de la UI.

## W1.6 · Mesa controlable, archivar y suspensión por incidente

- Estado: **CLOSED**. Contrato: `contracts/W1.6.md`. Evidencia: `evidence/W1.6/mesa.md`.
- Superficies: `board`, `view`, `packages/client/ui-faberloom`, `notices`.
- Implementado: una tarjeta por trabajo dentro de empresa y Space, archivar recuperable sin borrado, suspensión idempotente por incidente con historial y liberación humana, y aviso por ítem y dueño con «Ver qué pasó» y sin «Contener».
- Pruebas: `board/tests/mesa-v22.spec.ts`, `view/tests/archive-not-delete.spec.ts`, `view/tests/mesa-dedup.spec.ts`, `view/tests/incident-suspend.spec.ts`, y la regresión `board/tests/board-effects.spec.ts` con la conciliación bloqueada durante la suspensión.
- Límites: la banda visual y la lista de archivados con «Restaurar» aún no están montadas en el cliente; la suspensión congela el estado, no el contenido; `reconcile` espera a la liberación; historial de 50 entradas; filas previas al corte liberan a criterio.

## W1.7 · «¿Dónde quedó?» con las filas de E1

- Superficies: `view`, `packages/client/ui-faberloom`, `packages/client/ui-layout`.
- Agente: `faberloom-ui` + `faberloom-docs`. Skills: `frontend-ui-engineering`, `documentation-and-adrs`, `faberloom-appearance-gate`.
- Lo que falta: entrada en Configurar, tabla «Antes / Ahora / Qué pasó» con ancla por fila, y que el ancla abra el objeto y control correctos; «Pausar» de un flujo apunta a su rutina.
- Pruebas exigidas: `view/tests/donde-quedo-e1.spec.ts`, `control.py` sin fallas, recorrido de cada ancla.
- Bloqueo actual: no existe la tabla ni la entrada; las dependencias W1.1–W1.6 ya están cerradas.
- Siguiente paso: inventario de filas de E1 y su ancla, contrato `contracts/W1.7.md`, y después la tabla.

## W1.8 · Cierre de E1

- Superficies: todo el alcance de E1.
- Agente: `faberloom-qa` + `faberloom-reviewer` + `faberloom-security` + `faberloom-evidence`. Skills: `verification-loop`, `delivery-gate`, `code-review-and-quality`, `faberloom-close-wave`.
- Estado: **BLOCKED** por W1.7. W1.1–W1.6 están cerradas y firmadas; falta la tabla «¿Dónde quedó?» y la repetición de casos.
- Lo que ya está: W1.1–W1.6 cerradas con evidencia, revisión independiente y firma del CEO; 815 pruebas en las suites de W1.6 y la regresión de E1 en verde.
- Siguiente paso: cerrar W1.7, repetir A01–A07, A09–A10, A13–A15, A12 grave, A25/A26, CA-09, CA-10 y los tramos de E1 sobre el commit integrado; después `CLOSE_E1.md`, acta y retroceso.
