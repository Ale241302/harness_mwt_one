# W1.4a · Mínimo para aprobar, huella y lectura que decide

- Commit medido: el de esta ola (ver `git log`)
- Nivel: `OBSERVADO_REAL` (Vitest y `tsc -b` de view en 0).
- Contrato: `docs/scratch/faberloom-daily-work/contracts/W1.4a.md`
- Estado: **CLOSED**.

## 1 · Qué cambió

- `packages/faberloom/view/src/approval.ts` construye el mínimo: etapa, versión, artefacto, huella, efectos, destinatarios, si se deshace, qué queda escrito, lecturas, `canApprove`, motivo y salidas.
- La pieza declara sus efectos en `content._approvalEffects` y sus lecturas en `content._decisionReads`.
- `boardApprovalPreview` lee el mínimo; `boardSetApprovalEffects`, `boardRemoveApprovalEffect` y `boardRecordDecisionRead` escriben N+1 con `board.saveEdits`; `boardApprove` y `boardApproveWithEdits` exigen el mínimo y la huella revisada.
- Una pieza sin el contrato conserva el camino anterior; el mínimo se aplica en cuanto la pieza lo declara.

## 2 · Matriz de aceptación

| Caso | Observado |
|---|---|
| S11.1 con tres efectos | El preview enumera los tres, dos destinatarios únicos, tres «queda escrito»; `canApprove` verdadero |
| Quitar un efecto | `saveEdits` recibe `baseVersion: 1` y la lista sin el efecto; la pieza vuelve en versión 2; la huella de la versión 1 falla con `APPROVAL_FINGERPRINT_STALE` |
| Efecto sin destinatario | `canApprove` falso, motivo «no declara destinatario», Aprobar lanza `APPROVAL_MINIMUM` y no llama a `board.approve` |
| Efecto sin «queda escrito» | `canApprove` falso, motivo «no declara qué queda escrito» |
| Sin efectos | `canApprove` falso, motivo «no declara ningún efecto» |
| Documento distinto | La huella cambia |
| Efecto distinto | La huella cambia |
| Huella vieja | `APPROVAL_FINGERPRINT_STALE`, sin aprobar |
| Huella ausente en pieza declarada | `APPROVAL_FINGERPRINT_REQUIRED`, sin aprobar |
| Lectura que alimenta y falla | `canApprove` falso; el motivo nombra sistema, hora y detalle; salidas «Corregir la lectura» y «Reemplazar la pieza» |
| Lectura de contexto que falla | `canApprove` verdadero; la lectura queda visible con su error |
| Registrar una lectura | Escribe N+1 con `baseVersion` y la lectura; el preview la devuelve |

## 3 · Pruebas

```text
corepack pnpm exec vitest run \
  packages/faberloom/view/tests/approval-minimum.spec.ts \
  packages/faberloom/view/tests/piece-fingerprint.spec.ts \
  packages/faberloom/view/tests/decision-read.spec.ts \
  packages/faberloom/view/tests/approvals.spec.ts

Test Files  4 passed (4)
Tests       18 passed (18)
```

`tsc -b packages/faberloom/view/tsconfig.json` terminó con código 0.

## 4 · Superficies de F01

Las dos entradas de aprobación del producto (`boardApprove` y `boardApproveWithEdits`) llaman a `requireApprovalMinimum` antes de tocar el board. No hay una tercera entrada que apruebe un board item. La cáscara visual P13 (E3) consume `boardApprovalPreview`; no cambia la autoridad y no puede aprobar por fuera de estas dos entradas.

## 5 · Límites

- La prueba usa un board stub para el guard y la escritura N+1; la creación de N+1 por `saveEdits` está cubierta por la suite del board. La integración completa con el board real se repite en W1.8 sobre el commit integrado.
- El dibujo de la superficie (panel «Decidir», resumen fijo, detalle en `⋯`) es la ola de UI; este cambio entrega el read model y la denegación de servidor.
- Los efectos se guardan en el contenido de la revisión para no migrar el esquema del board; el costo es que el contenido de la pieza incluye las claves reservadas `_approvalEffects` y `_decisionReads`.

## 6 · Revisión

Pendiente de la revisión independiente de esta ola. El autor no firma su propio cierre; la firma del acta es del CEO.
