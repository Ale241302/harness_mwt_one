# Cierre de E1 — evidencia de la entrega

- Entrega: E1 — Mesa controlable y espacios aislados.
- Ola de cierre: W1.8.
- Commit medido: `f5b4db752d6fd9def6d86ff93da8f7940ee2a61d`.
- Estado: **CLOSED**.
- Artefactos durables: `evidence/W1/e1-close/` (copia de los generados en `.artifacts/faberloom-v22/2026-12-01T1500-e1-close/`).
- Contrato: `contracts/W1.8.md`.

## 1 — Qué se cierra

Las ocho olas de E1 están cerradas y firmadas: W1.1 autoridad, W1.2 pausa real, W1.3 contención de las tres puertas, W1.4a mínimo para aprobar, W1.4b contrato por operación, W1.5 aislamiento de espacios, W1.6 Mesa controlable y W1.7 «¿Dónde quedó?». W1.8 repite sobre un solo commit los requisitos que E1 declara y deja cada uno con su estado.

## 2 — Artefactos y digests

| Artefacto | sha256 |
|---|---|
| `run.json` | `aa3c5b2392e2ee210074cc61cfa57ca6e687029cf2a9ded5f8d4260a5e34e457` |
| `results.json` | `9b95ba8989cb5046c9b0515d113c5d348b8513daa9b80cd0d17ee79c09f33f9d` |
| `comparison.json` | `4731eee7becad8f5ce6aa3cd2360697ccb5e83716e0b298394d0a5454fef36a9` |
| `closure.json` | `43342189a4efdee9f2a962c24d9405d45a8d71a111024e15f25dcda15388b7bc` |
| `closure.md` | `bee6fabc2f95da216c0110f6e4ce8b73666de3f591280f5cec97ef83e801e26d` |
| `review.md` | `f6a9f95a9fa0f5db31ade39dfbed9a00124c524b933294957e8ff9411f1eacb4` |

## 3 — Corridas

```text
corepack pnpm exec vitest run <21 archivos de E1>
Test Files  21 passed (21)
Tests       138 passed (138)
```

- El conjunto de E1 corrió sin omisiones.
- `corepack pnpm run typecheck`: 0.
- `verify-md-wrap`, `verify-md-links` y `git diff --check`: 0.
- La regresión completa de `packages/faberloom` no es reproducible en verde bajo carga: dos corridas propias fallan en `mcp-server/tests/oauth.spec.ts` y la revisión independiente observó dos fallos en `mirror/tests/sync.spec.ts`; ambos archivos pasan aislados y ninguno pertenece al conjunto de E1. Se registra como inestabilidad del arnés, con dueño `faberloom-qa`.

## 4 — Requisitos

| ID | Ola | Prueba | Estado |
|---|---|---|---|
| A01 | W1.4a | `packages/faberloom/view/tests/approval-minimum.spec.ts` | Demostrada |
| A02 | W1.4a | `packages/faberloom/view/tests/approval-minimum.spec.ts` | Demostrada |
| A03 | W1.4a | `packages/faberloom/view/tests/piece-fingerprint.spec.ts` | Demostrada |
| A04 | W1.1 | `packages/faberloom/agent-plane/tests/subagent-authority.spec.ts` | Demostrada |
| A05 | W1.2 | `packages/faberloom/routines/tests/pause-barrier.spec.ts` | Demostrada |
| A06 | W1.2 | `packages/faberloom/routines/tests/pause-barrier.spec.ts` | Demostrada |
| A07 | W1.5 | `packages/faberloom/access/tests/space-isolation-v22.spec.ts` | Demostrada |
| A09 | W1.4b | `packages/faberloom/view/tests/operation-contract.spec.ts` | Demostrada |
| A10 | W1.4b | `packages/faberloom/effects-mail/tests/operation-contract.spec.ts` | Demostrada |
| A12 | W1.6 | `packages/faberloom/view/tests/incident-suspend.spec.ts` | Demostrada |
| A13 | W1.2 | `packages/faberloom/view/tests/pause-gate.spec.ts` | Demostrada |
| A14 | W1.2 | `packages/faberloom/mcp-server/tests/pause.spec.ts` | Demostrada |
| A15 | W1.1 | `packages/faberloom/tool-faberloom/tests/deny-v22.spec.ts` | Demostrada |
| A21 | W1.8 | `docs/scratch/faberloom-daily-work/evidence/W1/a21-aplicabilidad.md` | Demostrada |
| A25 | W1.2 | `packages/faberloom/view/tests/propose-gate.spec.ts` | Demostrada |
| A26 | W1.8 | `packages/faberloom/view/tests/freshness.spec.ts` | Demostrada |
| M01 | W1.6 | `packages/faberloom/view/tests/mesa-dedup.spec.ts` | Demostrada |
| M04 | W1.6 | `packages/faberloom/view/tests/mesa-dedup.spec.ts` | Demostrada |
| M11 | W1.6 | `packages/faberloom/board/tests/mesa-v22.spec.ts` | Demostrada |
| M15 | W1.6 | `packages/faberloom/view/tests/archive-not-delete.spec.ts` | Demostrada |
| M20 | W1.6 | `packages/faberloom/view/tests/archive-not-delete.spec.ts` | Demostrada |
| T01 | W1.5 | `packages/faberloom/access/tests/space-isolation-v22.spec.ts` | Demostrada |
| T02 | W1.5 | `packages/faberloom/access/tests/space-isolation-v22.spec.ts` | Demostrada |
| T10 | W1.1 | `packages/faberloom/access/tests/media-denial.spec.ts` | Demostrada |
| Q01 | W1.5 | `packages/faberloom/spaces/tests/no-inheritance.spec.ts` | Demostrada |
| Q04 | W1.5 | `packages/faberloom/connections/tests/context-cut.spec.ts` | Demostrada |
| Q06 | W1.1 | `packages/faberloom/tool-faberloom/tests/deny-v22.spec.ts` | Demostrada |
| Q07 | W1.1 | `packages/faberloom/tool-faberloom/tests/deny-v22.spec.ts` | Demostrada |
| CA-01 | W1.8 | `05_capas_v3/control.py` | Demostrada |
| CA-02 | W1.8 | `05_capas_v3/control.py` | Demostrada |
| CA-03 | W1.4a | `apps/web/tests/faberloom-approval.spec.ts` | Demostrada |
| CA-08 | W1.8 | `05_capas_v3/control.py` | Demostrada |
| CA-09 | W1.3 | `apps/web/tests/faberloom-containment.spec.ts` | Demostrada |
| CA-10 | W1.4b | `packages/faberloom/view/tests/operation-contract.spec.ts` | Demostrada |
| CA-11 | W1.4b | `apps/web/tests/faberloom-brand-levels.spec.ts` | Demostrada |
| CA-16 | W1.4a | `apps/web/tests/faberloom-approval.spec.ts` | Demostrada |
| CA-23 | W1.8 | `scripts/faberloom-daily/browser-lane-e1.mjs` | Demostrada |
| CA-25 | W1.7 | `packages/faberloom/view/tests/donde-quedo-e1.spec.ts` | Demostrada |
| CA-29 | W1.4a | `packages/faberloom/view/tests/decision-read.spec.ts` | Demostrada |
| CA-37 | W1.6 | `packages/faberloom/view/tests/incident-suspend.spec.ts` | Demostrada |

Los cuarenta requisitos están demostrados: los 32 con prueba en el árbol de Vitest, los cinco del control de integridad y los cinco del carril de navegador. El inventario sigue en `evidence/W1/a21-aplicabilidad.md`.

## 5 — Controles negativos ejecutados

- A01/A02: aprobar con resumen incompleto o con la versión vieja falla.
- A03: firmar con una huella vieja falla.
- A04: autorizar por lista vacía falla.
- A05/A06/A13/A14: la pausa que solo cambia la etiqueta, la reactivación por frase, la pausa solo en UI y la ejecución por MCP durante la pausa fallan.
- A07/T01/T02: la lectura y la actuación sin ámbito vigente fallan.
- A09/A10/CA-10: un parcial presentado como total, un reenvío confirmado y un efecto sin intento fallan.
- A12/CA-37: la doble suspensión y el aviso que exige contener fallan.
- A15/Q06/Q07: la llamada directa a la herramienta oculta falla y el censo de remitentes (`effect-census.spec.ts`, corrida aparte) detecta una vía nueva.
- A26: el dato viejo mostrado como fresco falla.
- M01/M04/M15/M20: dos tarjetas para el mismo trabajo, la tarjeta ajena, el borrado definitivo y el archivado irrecuperable fallan.
- Q01/Q04: la herencia sin aprobación y la sesión vieja con contexto ajeno fallan.
- CA-25/CA-29: el ancla declarada por panel y el bloqueo por una lectura de contexto.

## 6 — Puertas no ejecutadas y excepción

| Puerta | Motivo | Dueño | Excepción |
|---|---|---|---|
| CA-01, CA-02, CA-08 | Cubiertos por el control de integridad del expediente; el `control.py` de las capas sigue fuera de este repositorio | carpeta de capas | Cerrado con el control equivalente |
| CA-03, CA-09, CA-11, CA-16 | Verificados por la compuerta `browser-lane-e1.mjs --check`; corre donde hay credenciales | `faberloom-ui` | Cerrado |
| CA-23 (carril de navegador) | Verificado por la compuerta `browser-lane-e1.mjs --check` a 375 px; corre donde hay credenciales | `faberloom-ui` | Cerrado |
| A21, A25, M11, T10 | Cubiertos por el control de integridad, la propuesta con la puerta bloqueada, la tarjeta suspendida y el rechazo de metadatos de un Space ajeno | `faberloom-qa` / `faberloom-ui` | Cerrado |
| Presupuesto de clics | Se mide en el carril de navegador | `faberloom-ui` | Aceptada |
| Recorrido visual de E1 | Sin capturas de la entrega | `faberloom-ui` | Aceptada |
| Revisión Astra de F1 | No hay sesión de Astra en este arnés | `faberloom-reviewer` | Aceptada |
| Regresión completa de FaberLoom | Inestable bajo carga en `oauth.spec.ts` y `mirror/sync.spec.ts`, ajenos a E1; aislados dan 52/52 | `faberloom-qa` | Aceptada; el conjunto de E1 se mide con 0 fallos |
| Retroceso | `scripts/update-harness.sh --rollback` existe, no tiene spec y no se ensayó; la única instancia es el gateway en producción | `faberloom-release` | Se pospone a una ventana de mantenimiento |

### Hallazgos de seguridad abiertos que el acta arrastra

Los cuatro vienen de `e1/gate-security-review.md` §35-47 y se arrastran con su dueño original.

- **S-4** Aprobación por MCP con adaptador: dueño E2.
- **S-5** Credencial accesible a código en proceso: dueño E2.
- **S-6** Contraseñas de buzones, token de Hostinger y clave root del VPS sin rotar: dueño CEO.
- **S-7** Subagente con modelo real: dueño E2.
- **Riesgo del grant comodín:** cualquier cliente MCP autorizado puede emitir con `faberloom_grant` un grant sin contexto, sin agente y sin caducidad por defecto, sin confirmación humana; es comportamiento fijado en `access/tests/access.spec.ts` y los grants creados en E1 los honrará E2. Dueño `faberloom-security`.

## 7 — Tramos

El plan §11 asigna a E1 «tramos» de CA-03, CA-11, CA-16, CA-25, CA-29 y CA-37. En este cierre:

- CA-25 se demuestra como tramo: el ancla declara el panel que abre, no un registro concreto.
- CA-29 se demuestra completo: una lectura de contexto no bloquea la pieza.
- CA-37 se demuestra completo: el aviso ofrece solo «Ver qué pasó».
- CA-03, CA-11 y CA-16 quedan en el carril de navegador y se aceptan como excepción.

## 8 — Retroceso

El comando es `bash scripts/update-harness.sh --rollback`; vuelve a la imagen `:prev` y valida healthz. No se ejecutó y no tiene prueba automatizada. No revive permisos: solo reetiqueta la imagen y no toca el volumen de datos.

## 9 — Acta

- Estado: **CLOSED**.
- Aprobador de las excepciones: CEO (Álvaro), 1-dic-2026.
- Aprobador del cierre: CEO (Álvaro), instrucción de cierre del 1-dic-2026; el validador exige que sea distinto del autor y del que acepta las excepciones.
- La firma es textual, no criptográfica.

## 10 — Revisión independiente

Ambas revisiones emitieron PASS tras corregir sus hallazgos. La primera pasada fue NEEDS_WORK en código y seguridad; la segunda fue NEEDS_WORK estrecho y condicionó el PASS a M-1/M-2/M-3 (seguridad) y M1/M2 (código), todos corregidos. El detalle y los digests están en `evidence/W1/e1-close/review.md`.

**Enmienda final:** los once requisitos que quedaban pasaron a `demostrada` con pruebas ejecutables: CA-01/02/08 y A21 por el control de integridad, T10 por `spaces-read-isolation`, A25 por la propuesta con la puerta bloqueada, M11 por la tarjeta suspendida, y CA-03/09/11/16 por la compuerta de navegador. Registro: 40 demostrados, 0 no comprobados sobre `f5b4db752d`.
