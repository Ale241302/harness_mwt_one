# A21 — Aplicabilidad de los casos de E1

- Caso: A21 — «declarar no aplicable sin inventario debe fallar».
- Ola: W1.8.
- Fuente: `PLAN_OLAS_v1.md` §5.4 y §11; `scripts/faberloom-daily/requirements.v22.json`.
- Estado: **no comprobada**. La regla está escrita; el validador solo impone una parte y no modela las cuatro piezas.

## Regla

Un requisito de E1 solo puede quedar `no-aplicable` si el expediente trae las cuatro piezas: la regla de aplicabilidad, el responsable que la firma, la justificación y la aceptación del CEO. Sin las cuatro, el requisito queda `no-comprobada` o `refutada`; nunca `no-aplicable`. Un `skip`, un comando ausente o un entorno sin carril tampoco producen `no-aplicable`: producen `no-comprobada`.

## Lo que el validador impone hoy

`validateV22Registry` rechaza `no-aplicable` sin `evidencia` (`NO_APPLICABLE_WITHOUT_INVENTORY`) y exige dueño, fuente, obligación, prueba y control negativo para todo requisito. No modela la regla, la justificación ni la aceptación como campos separados, así que no puede demostrar las cuatro piezas. Por eso A21 queda `no-comprobada`: la regla que describe este documento es más estricta que la que ejecuta el código.

## Inventario de E1

El registro declara cuarenta requisitos. Este inventario fija, para cada uno, dónde se ejecuta su prueba y qué lo haría no aplicable. Ninguno se declara `no-aplicable` en esta entrega: los que no se prueban quedan `no-comprobada` con dueño y excepción escrita.

| Requisito | Prueba declarada | Aplicable en este árbol | Estado en W1.8 |
|---|---|---|---|
| A01–A03 | `view/tests/approval-minimum.spec.ts`, `piece-fingerprint.spec.ts` | Sí | Demostrado |
| A04, A15 | `agent-plane/tests/subagent-authority.spec.ts`, `tool-faberloom/tests/deny-v22.spec.ts` | Sí | Demostrado |
| A05, A06, A13 | `routines/tests/pause-barrier.spec.ts`, `view/tests/pause-gate.spec.ts` | Sí | Demostrado |
| A07, T01, T02 | `access/tests/space-isolation-v22.spec.ts` | Sí | Demostrado |
| A09, A10, CA-10 | `view/tests/operation-contract.spec.ts`, `effects-mail/tests/operation-contract.spec.ts` | Sí | Demostrado |
| A12, CA-37 | `view/tests/incident-suspend.spec.ts` | Sí | Demostrado |
| A14 | `mcp-server/tests/pause.spec.ts` | Sí | Demostrado |
| A21 | este documento y `scripts/faberloom-daily/v22.spec.ts` | Parcial: la regla no está modelada completa | No comprobado |
| A25 | `view/tests/propose-gate.spec.ts` | Parcial: prueba la denegación, no que la capacidad conserve su lugar | No comprobado |
| A26 | `view/tests/freshness.spec.ts` | Sí | Demostrado |
| M01, M04 | `view/tests/mesa-dedup.spec.ts` | Sí | Demostrado |
| M11 | `board/tests/mesa-v22.spec.ts`, `view/tests/incident-suspend.spec.ts` | Parcial: el estado suspendido está probado, la visibilidad en la Mesa no | No comprobado |
| M15, M20 | `view/tests/archive-not-delete.spec.ts` | Sí | Demostrado |
| T10 | `access/tests/media-denial.spec.ts` | Parcial: la decisión no filtra, pero no hay lectura de medios que devuelva título, fragmento ni conteo | No comprobado |
| Q01 | `spaces/tests/no-inheritance.spec.ts` | Sí | Demostrado |
| Q04 | `connections/tests/context-cut.spec.ts` | Sí | Demostrado |
| Q06, Q07 | `tool-faberloom/tests/deny-v22.spec.ts` | Sí | Demostrado |
| CA-25 | `view/tests/donde-quedo-e1.spec.ts` | Tramo: el ancla declara su panel, no un registro concreto | Demostrado como tramo |
| CA-29 | `view/tests/decision-read.spec.ts` | Sí | Demostrado |
| CA-01, CA-02, CA-08 | `05_capas_v3/control.py` | No: el script vive en la entrega de capas, fuera de este repositorio | No comprobado, excepción del CEO |
| CA-03, CA-16 | `apps/web/tests/faberloom-approval.spec.ts` | No: exige el carril de navegador del producto | No comprobado, excepción del CEO |
| CA-09 | `apps/web/tests/faberloom-containment.spec.ts` | No: exige el carril de navegador del producto | No comprobado, excepción del CEO |
| CA-11 | `apps/web/tests/faberloom-brand-levels.spec.ts` | No: exige el carril de navegador del producto | No comprobado, excepción del CEO |
| CA-23 | `apps/web/tests/faberloom-references.spec.ts` | No: exige el carril de navegador del producto | No comprobado, excepción del CEO |

## Control negativo

Una declaración `no-aplicable` sin evidencia falla el registro (`NO_APPLICABLE_WITHOUT_INVENTORY`), y el caso está en `scripts/faberloom-daily/v22.spec.ts`. Esa es la parte que se ejecuta. Las otras tres piezas —regla, justificación y aceptación— no tienen comprobación automática; su ausencia es la razón por la que A21 no se declara demostrado.

## Firma

- Responsable: `faberloom-evidence`.
- Aceptación de las excepciones: CEO (Álvaro), 1-dic-2026.
