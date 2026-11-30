# W1.4a · Mínimo para aprobar, huella y lectura que decide

- Commit medido: el de esta ola (ver `git log`)
- Nivel: `OBSERVADO_REAL` (Vitest y `tsc -b` de board, view y mcp-server en 0).
- Contrato: `docs/scratch/faberloom-daily-work/contracts/W1.4a.md`
- Estado: **CLOSED**, pendiente de la firma del acta por el CEO.

## 1 · Qué cambió

- `packages/faberloom/board/src/approval.ts` construye el mínimo: etapa, versión, artefacto, documento, huella, efectos, destinatarios, si se deshace, qué queda escrito, lecturas, `canApprove`, motivo y salidas.
- La pieza declara sus efectos en `content._approvalEffects` y sus lecturas en `content._decisionReads`.
- `board.approve`, `board.approveWithEdits`, `board.approveWithExecution` y el lote exigen el mínimo y la huella revisada cuando la pieza declara el contrato; una pieza legada conserva su camino.
- `approveWithEdits` valida el **resultado editado**, no la versión leída: cambiar el contenido con la huella anterior falla.
- La vista expone `boardApprovalPreview`, `boardSetApprovalEffects`, `boardRemoveApprovalEffect` y `boardRecordDecisionRead`; las tres escrituras exigen identidad escribible. Quitar un efecto o registrar una lectura crea N+1.
- Las tools MCP de aprobación, lote, edición y ejecución aceptan `expectedFingerprint`; sin él, una pieza declarada falla cerrada.
- Las lecturas con `role`/`status` desconocidos se marcan `invalid` y bloquean. La huella incluye `documentRef`. Editar un ítem ya aprobado o en ejecución se rechaza.

## 2 · Matriz de aceptación

| Caso | Observado |
|---|---|
| S11.1 con tres efectos | El preview enumera los tres, dos destinatarios únicos, tres «queda escrito»; `canApprove` verdadero |
| Quitar un efecto | `saveEdits` recibe `baseVersion: 1` y la lista sin el efecto; la pieza vuelve en versión 2 |
| Efecto sin destinatario | `canApprove` falso, motivo «no declara destinatario»; el board lanza `APPROVAL_MINIMUM` y no aprueba |
| Efecto sin «queda escrito» | `canApprove` falso, motivo «no declara qué queda escrito» |
| Sin efectos | `canApprove` falso, motivo «no declara ningún efecto» |
| Documento distinto (`documentRef`) | La huella cambia |
| Efecto distinto | La huella cambia |
| Lectura distinta | La huella cambia |
| Huella vieja | `APPROVAL_FINGERPRINT_STALE`, sin aprobar |
| Huella ausente en pieza declarada | `APPROVAL_FINGERPRINT_REQUIRED`, sin aprobar |
| Edición con huella previa | `board.approveWithEdits` valida el resultado y falla con `APPROVAL_FINGERPRINT_STALE`; el ítem no queda aprobado |
| Ejecución con lectura que alimenta y falló | `board.approveWithExecution` lanza `APPROVAL_MINIMUM` antes de reservar |
| Lectura que alimenta y falla | `canApprove` falso; el motivo nombra sistema, hora y detalle; salidas «Corregir la lectura» y «Reemplazar la pieza» |
| Lectura de contexto que falla | `canApprove` verdadero; la lectura queda visible con su error |
| Lectura con rol/estado inválido | `canApprove` falso; no degrada a contexto exitoso |
| Registrar una lectura | Escribe N+1 con `baseVersion` y la lectura |
| Identidad read-only | Las tres escrituras del caparazón se rechazan |

## 3 · Pruebas

```text
corepack pnpm exec vitest run \
  packages/faberloom/board/tests/approval-minimum.spec.ts \
  packages/faberloom/view/tests/approval-minimum.spec.ts \
  packages/faberloom/view/tests/piece-fingerprint.spec.ts \
  packages/faberloom/view/tests/decision-read.spec.ts \
  packages/faberloom/view/tests/approvals.spec.ts \
  packages/faberloom/board/tests/board.spec.ts

Test Files  6 passed (6)
Tests       45 passed (45)
```

`tsc -b` de `board`, `view` y `mcp-server` terminó con código 0.

## 4 · Superficies de F01

Las operaciones que aprueban son `board.approve`, `board.approveWithEdits`, `board.approveWithExecution` y `board.approveBulk` (que delega en `approve`). Las cuatro llaman a `requireApprovalPreview` para una pieza declarada. La vista y las tools MCP llaman a esas operaciones; no hay una fachada que pueda aprobar por fuera. La cáscara visual P13 (E3) consume `boardApprovalPreview`; no cambia la autoridad.

## 5 · Límites

- La región generada `docs/subsystems/faberloom.md` no refleja aún las cuatro remotos nuevas porque `gen-cordis-catalog` sigue fallando por deuda de tipos ajena. Dueño: mantenimiento del catálogo.
- El dibujo de la superficie (panel «Decidir», resumen fijo, detalle en `⋯`) es la ola de UI; este cambio entrega el read model y la denegación de servidor.
- Los efectos y lecturas se guardan en el contenido de la revisión para no migrar el esquema del board; el costo es que el contenido incluye las claves reservadas `_approvalEffects` y `_decisionReads`.
- La prueba de la vista usa un board stub para el guard y la escritura N+1; la creación de N+1 por `saveEdits` y la guarda de aprobación están cubiertas por la suite del board.

## 6 · Revisión

- Primera ronda de código y seguridad: `NEEDS_WORK`. Hallazgos corregidos: la guarda se movió al board; `approveWithEdits` valida el resultado; `approveWithExecution`, el lote y las tools MCP quedan cubiertos; las escrituras del caparazón exigen identidad escribible; las lecturas inválidas bloquean; la huella incluye `documentRef`; editar después de aprobar se rechaza.
- Segunda ronda: pendiente. La firma del acta es del CEO; el autor no firma su propio cierre.
