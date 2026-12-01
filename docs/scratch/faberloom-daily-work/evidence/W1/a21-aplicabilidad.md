# A21 — Aplicabilidad de los casos de E1

- Caso: A21 — «declarar no aplicable sin inventario debe fallar».
- Ola: W1.8.
- Fuente: `PLAN_OLAS_v1.md` §5.4 y §11; `scripts/faberloom-daily/requirements.v22.json`.

## Regla

Un requisito de E1 solo puede quedar `no-aplicable` si el expediente trae las cuatro piezas: la regla de aplicabilidad, el responsable que la firma, la justificación y la aceptación del CEO. Sin las cuatro, el requisito queda `no-comprobada` o `refutada`; nunca `no-aplicable`. Un `skip`, un comando ausente o un entorno sin carril tampoco producen `no-aplicable`: producen `no-comprobada`.

## Inventario de E1

El registro declara cuarenta requisitos. Este inventario fija, para cada uno, dónde se ejecuta su prueba y qué lo haría no aplicable. Ninguno se declara `no-aplicable` en esta entrega: los que no corren en este árbol quedan `no-comprobada` con dueño y excepción escrita.

| Requisito | Prueba declarada | Aplicable en este árbol | Estado en W1.8 |
|---|---|---|---|
| A01–A03 | `view/tests/approval-minimum.spec.ts`, `piece-fingerprint.spec.ts` | Sí | Se ejecuta |
| A04, A15 | `agent-plane/tests/subagent-authority.spec.ts`, `access/tests/space-isolation-v22.spec.ts` | Sí | Se ejecuta |
| A05, A06, A13 | `routines/tests/pause-barrier.spec.ts`, `view/tests/pause-gate.spec.ts` | Sí | Se ejecuta |
| A07, T01, T02 | `access/tests/space-isolation-v22.spec.ts` | Sí | Se ejecuta |
| A09, A10, CA-10 | `view/tests/operation-contract.spec.ts`, `effects-mail/tests/operation-contract.spec.ts` | Sí | Se ejecuta |
| A12, M11, CA-37 | `view/tests/incident-suspend.spec.ts`, `board/tests/mesa-v22.spec.ts` | Sí | Se ejecuta |
| A14 | `mcp-server/tests/pause.spec.ts` | Sí | Se ejecuta |
| A21 | este documento | Sí | Se ejecuta |
| A25, A26 | `view/tests/propose-gate.spec.ts`, `view/tests/freshness.spec.ts` | Sí | Se ejecuta |
| M01, M04, M15, M20 | `board/tests/mesa-v22.spec.ts`, `view/tests/archive-not-delete.spec.ts` | Sí | Se ejecuta |
| T10 | `access/tests/media-denial.spec.ts` | Sí | Se ejecuta |
| Q01 | `spaces/tests/no-inheritance.spec.ts` | Sí | Se ejecuta |
| Q04 | `connections/tests/context-cut.spec.ts` | Sí | Se ejecuta |
| Q06, Q07 | `tool-faberloom/tests/deny-v22.spec.ts` | Sí | Se ejecuta |
| CA-25 | `view/tests/donde-quedo-e1.spec.ts` | Sí | Se ejecuta |
| CA-29 | `view/tests/decision-read.spec.ts` | Sí | Se ejecuta |
| CA-01, CA-02, CA-08 | `05_capas_v3/control.py` | No: el script vive en la entrega de capas, fuera de este repositorio | `no-comprobada` con excepción del CEO |
| CA-03, CA-16 | `apps/web/tests/faberloom-approval.spec.ts` | No: exige el carril de navegador del producto | `no-comprobada` con excepción del CEO |
| CA-09 | `apps/web/tests/faberloom-containment.spec.ts` | No: exige el carril de navegador del producto | `no-comprobada` con excepción del CEO |
| CA-11 | `apps/web/tests/faberloom-brand-levels.spec.ts` | No: exige el carril de navegador del producto | `no-comprobada` con excepción del CEO |
| CA-23 | `apps/web/tests/faberloom-references.spec.ts` | No: exige el carril de navegador del producto | `no-comprobada` con excepción del CEO |

## Control negativo

Una declaración `no-aplicable` sin las cuatro piezas es un defecto del expediente. `validateV22Registry` no acepta `no-aplicable` como sustituto de una prueba: la prueba y el control negativo deben seguir declarados, y un `estado` distinto de los cuatro permitidos falla el registro. El cierre de W1.8 no convierte ninguna ausencia en `no-aplicable`.

## Firma

- Responsable: `faberloom-evidence`.
- Aceptación: CEO (Álvaro), 1-dic-2026.
