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
- Las tools MCP de aprobación, lote, edición y ejecución aceptan `expectedFingerprint`; `faberloom_board_approval_preview` permite obtenerlo. Sin él, una pieza declarada falla cerrada; con un actor no humano, el board sigue exigiendo un humano.
- La huella viaja por el tipo público de la vista (`FaberLoomBoardApproveInput.expectedFingerprint`) y por el borde Typert; la ejecución la reenvía.
- `submitRevision` no corrige un ítem en ejecución; la aprobación de ejecución escribe `approvalEvidence`.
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
  packages/faberloom/board/tests/board.spec.ts \
  packages/faberloom/view/tests/approval-minimum.spec.ts \
  packages/faberloom/view/tests/piece-fingerprint.spec.ts \
  packages/faberloom/view/tests/decision-read.spec.ts \
  packages/faberloom/view/tests/approvals.spec.ts \
  packages/faberloom/mcp-server/tests

Test Files  15 passed (15)
Tests       120 passed (120)
```

`tsc -b` de `board`, `view` y `mcp-server` terminó con código 0; `pnpm run typecheck` con Typert también.

## 4 · Superficies de F01

Las operaciones que aprueban son `board.approve`, `board.approveWithEdits`, `board.approveWithExecution` y `board.approveBulk` (que delega en `approve`). Las cuatro llaman a `requireApprovalPreview` para una pieza declarada. La vista reenvía la huella por `boardApprove`, `boardApproveWithEdits` y `boardApproveWithExecution`; el borde Typert la conserva. Las tools MCP aceptan la huella y `faberloom_board_approval_preview` la devuelve; un actor MCP no humano sigue rechazado por `HUMAN_ACTION_REQUIRED`, así que MCP no es el camino de aprobación del producto. La cáscara visual P13 (E3) consume `boardApprovalPreview`; no cambia la autoridad.

## 5 · Límites

- El destino de ejecución (`actionType`/`destination`) lo teclea el diálogo de E15 y no se compara con `_approvalEffects[].recipient`; la huella cubre el artefacto, no el input de ejecución. Decisión de E15.
- La declaración es opt-in: una pieza sin las claves conserva el camino legado. `submitRevision` rechaza `APPROVAL_DECLARATION_DROPPED` si intenta quitar las claves; `resolveCandidate` y `applyIteration` todavía pueden dejarla legada al adoptar un candidato, y esa decisión pertenece a la ola de iteración.
- Las lecturas son atestación del autor de la pieza, no evidencia del sistema de origen; una identidad escribible puede reenviar una lectura con el mismo id.
- La huella no liga ítem ni versión por sí sola; el board sigue exigiendo `expectedArtifactVersion` y hash. El documento se cubre por `documentRef`, no por los bytes si el archivo se reescribe en la misma ruta.
- `remote-adapter.approve` conserva la firma del llamador y no se usa; deuda.
- La región generada `docs/subsystems/faberloom.md` no refleja las remotos nuevas porque `gen-cordis-catalog` sigue bloqueado. Dueño: mantenimiento del catálogo.
- `approveWithEdits` sobre una pieza declarada exige guardar, previsualizar y aprobar; el panel actual que edita y aprueba en un gesto debe cambiar en E3 o recibir un preview con ediciones.
- El panel actual (`packages/client/ui-faberloom`) reconstruye el payload sin `expectedFingerprint`; el borde Typert ya lo transporta, pero el panel debe cablear `boardApprovalPreview` → aprobar en E3. Es un límite de la ola de UI, no del servicio.
- En E15 quedan dos cruces que el acta debe aceptar: el despacho no compara `reservation.artifactHash` con la revisión vigente, y `reopen` no rechaza `EJECUCION_PENDIENTE`/`DELEGADO_EN_VENTANA`; un mensaje viejo podría despachar una revisión nueva. No aprueban bytes no revisados, pero son de E15.
- MCP acepta la huella para que el agente la muestre, pero un actor no humano sigue rechazado por `HUMAN_ACTION_REQUIRED`; MCP no es el camino de aprobación.
- La prueba del borde es del servicio, no del decode real del gateway; el artefacto Typert generado muestra los tres métodos con el campo. Falta una prueba de composición Typert, declarada como control pendiente.
- `_decisionReads` escalar (no arreglo) se ignora; solo las entradas inválidas de un arreglo bloquean. Es consistente con la declaración del autor, pero el acta lo registra.

## 6 · Revisión

- Primera ronda de código y seguridad: `NEEDS_WORK`. Hallazgos corregidos: la guarda se movió al board; `approveWithEdits` valida el resultado; `approveWithExecution`, el lote y las tools MCP quedan cubiertos; las escrituras del caparazón exigen identidad escribible; las lecturas inválidas bloquean; la huella incluye `documentRef`; editar después de aprobar se rechaza.
- Segunda ronda: `NEEDS_WORK` por el borde de la vista (la huella no viajaba) y por ramas sin prueba. Corregido: `expectedFingerprint` en `FaberLoomBoardApproveInput`; la ejecución lo reenvía; `submitRevision` no corrige en ejecución; `approvalEvidence` en la aprobación de ejecución; `faberloom_board_approval_preview`; pruebas de borde, preview, huella y ramas inválidas.
- Tercera ronda de seguridad: **PASS** en la transición de aprobación, con los límites de E15/opt-in/lecturas/huella/MCP declarados.
- Tercera ronda de código: `NEEDS_WORK` solo por cuatro ramas de cobertura; se agregaron las pruebas de `text(number)`, efecto no-objeto y `label || id` vacío, más el reenvío de `boardApproveWithEdits`.
- Cuarta ronda de código: **PASS**. Cobertura medida al 100 % en `board/src/approval.ts` y `view/src/approval.ts`; `boardApprovalPreview` y los tres reenvíos de huella tienen prueba; 15 archivos y 120 pruebas verdes. La firma del acta es del CEO; el autor no firma su propio cierre.
