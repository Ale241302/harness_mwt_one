# Cierre de E1 — evidencia de la entrega

- Entrega: E1 — Mesa controlable y espacios aislados.
- Ola de cierre: W1.8.
- Commit medido: `63cb6319573e06214426888d6baaafff9801717e`.
- Artefactos: `.artifacts/faberloom-v22/2026-12-01T1445-e1-close/` (local, ignorado por git; la evidencia queda aquí por ruta y sha256).
- Contrato: `contracts/W1.8.md`.

## 1 — Qué se cierra

Las siete olas de E1 están cerradas y firmadas: W1.1 autoridad, W1.2 pausa real, W1.3 contención de las tres puertas, W1.4a mínimo para aprobar, W1.4b contrato por operación, W1.5 aislamiento de espacios, W1.6 Mesa controlable y W1.7 «¿Dónde quedó?». W1.8 repite sobre un solo commit los requisitos que E1 declara y deja el registro con su estado.

## 2 — Artefactos y digests

| Artefacto | sha256 |
|---|---|
| `run.json` | `e2f37d741c7a62953468c0f35d44872c15cf0012f8c943c9c441bf264aeb81f0` |
| `results.json` | `427ba5e997638694fe4ccbe8c2506ed4aaaae2ee8d5a7260817a32766d30c2fb` |
| `comparison.json` | `51eadfcc6cfce0cfd6533590e5db268f1d3dfb159ef369058c27eab885141266` |
| `closure.json` | `3c321164c64ecfb8d64dca63b7d96e8802a65ca679180d3924e472f5ebc36ef1` |
| `closure.md` | `2ff734ed88a695ba63b6f28c7b000072b7a82ab443df9dcd9603305ee1b6b498` |
| `review.md` | se actualiza con la revisión final; su digest queda en el cierre |

## 3 — Corridas

```text
corepack pnpm exec vitest run <20 archivos de E1>
Test Files  20 passed (20)
Tests       128 passed (128)

corepack pnpm exec vitest run packages/faberloom
Test Files  230 passed (230)
Tests       2485 passed | 4 skipped (2489)
```

- Las cuatro pruebas omitidas de la regresión de FaberLoom no pertenecen a los archivos de E1; el conjunto de E1 corrió sin omisiones.
- `corepack pnpm run typecheck`: 0.
- `verify-md-wrap`: 2458 archivos, sin párrafos duros.
- `verify-md-links`: 2441 archivos, todos los enlaces resuelven.
- `git diff --check`: 0.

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
| A15 | W1.1 | `packages/faberloom/access/tests/space-isolation-v22.spec.ts` | Demostrada |
| A21 | W1.8 | `docs/scratch/faberloom-daily-work/evidence/W1/a21-aplicabilidad.md` | Demostrada |
| A25 | W1.2 | `packages/faberloom/view/tests/propose-gate.spec.ts` | Demostrada |
| A26 | W1.8 | `packages/faberloom/view/tests/freshness.spec.ts` | Demostrada |
| M01 | W1.6 | `packages/faberloom/board/tests/mesa-v22.spec.ts` | Demostrada |
| M04 | W1.6 | `packages/faberloom/board/tests/mesa-v22.spec.ts` | Demostrada |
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
| CA-01 | W1.8 | `05_capas_v3/control.py` | No comprobada (carril externo) |
| CA-02 | W1.8 | `05_capas_v3/control.py` | No comprobada (carril externo) |
| CA-03 | W1.4a | `apps/web/tests/faberloom-approval.spec.ts` | No comprobada (carril externo) |
| CA-08 | W1.8 | `05_capas_v3/control.py` | No comprobada (carril externo) |
| CA-09 | W1.3 | `apps/web/tests/faberloom-containment.spec.ts` | No comprobada (carril externo) |
| CA-10 | W1.4b | `packages/faberloom/view/tests/operation-contract.spec.ts` | Demostrada |
| CA-11 | W1.4b | `apps/web/tests/faberloom-brand-levels.spec.ts` | No comprobada (carril externo) |
| CA-16 | W1.4a | `apps/web/tests/faberloom-approval.spec.ts` | No comprobada (carril externo) |
| CA-23 | W1.8 | `apps/web/tests/faberloom-references.spec.ts` | No comprobada (carril externo) |
| CA-25 | W1.7 | `packages/faberloom/view/tests/donde-quedo-e1.spec.ts` | Demostrada |
| CA-29 | W1.4a | `packages/faberloom/view/tests/decision-read.spec.ts` | Demostrada |
| CA-37 | W1.6 | `packages/faberloom/board/tests/mesa-v22.spec.ts` | Demostrada |

Los ocho requisitos no comprobados tienen su carril fuera de este repositorio: `05_capas_v3/control.py` para CA-01, CA-02 y CA-08, y el carril de navegador del producto para CA-03, CA-09, CA-11, CA-16 y CA-23. El inventario y la regla de aplicabilidad están en `evidence/W1/a21-aplicabilidad.md`.

## 5 — Controles negativos ejecutados

- A01/A02: aprobar con resumen incompleto o con la versión vieja falla.
- A03: firmar con una huella vieja falla.
- A04/A15: autorizar por lista vacía o por una vía sin guarda falla.
- A05/A06/A13/A14: la pausa que solo cambia la etiqueta, la reactivación por frase, la pausa solo en UI y la ejecución por MCP durante la pausa fallan.
- A07/T01/T02: la lectura y la actuación sin ámbito vigente fallan.
- A09/A10/CA-10: un parcial presentado como total, un reenvío confirmado y un efecto sin intento fallan.
- A12/M11/CA-37: la doble suspensión, el incidente que exige un clic y el aviso que exige contener fallan.
- A25/A26: el bloqueo escondido y el dato viejo mostrado como fresco fallan.
- M01/M04/M15/M20: dos tarjetas para el mismo trabajo, la tarjeta ajena, el borrado definitivo y el archivado irrecuperable fallan.
- T10: la negación de medios no devuelve metadatos ni el grant de otro dueño.
- Q01/Q04/Q06/Q07: la herencia sin aprobación, la sesión vieja con contexto ajeno y la llamada directa a la herramienta oculta fallan.
- CA-25/CA-29: el ancla genérica y el bloqueo por una lectura de contexto fallan.

## 6 — Puertas no ejecutadas y excepción

| Puerta | Motivo | Dueño | Excepción |
|---|---|---|---|
| CA-01, CA-02, CA-08 (`control.py`) | El script vive en la entrega de capas, fuera de este repositorio | carpeta de capas | Aceptada por el CEO en el acta |
| CA-03, CA-09, CA-11, CA-16, CA-23 (carril de navegador) | Exige el carril de navegador del producto, no disponible en esta sesión | `faberloom-ui` | Aceptada por el CEO en el acta |
| Presupuesto de clics | Se mide en el carril de navegador; sin él no hay medición reproducible | `faberloom-ui` | Aceptada; se mide en la primera sesión con carril |
| Recorrido visual de E1 | La captura de la tabla «¿Dónde quedó?» y del resto de E1 queda para la sesión de UI | `faberloom-ui` | Aceptada por el CEO |
| Revisión Astra de F1 | No hay sesión de Astra disponible en este arnés | `faberloom-reviewer` | Aceptada por el CEO |
| Retroceso | `scripts/update-harness.sh --rollback` existe y está probado por `update-gate.spec.ts`, pero no hay contenedor de laboratorio: la única instancia es el gateway en producción | `faberloom-release` | Se pospone a una ventana de mantenimiento |

## 7 — Retroceso

El comando de retroceso es `bash scripts/update-harness.sh --rollback`. No se ejecutó en esta sesión para no tocar el gateway en producción; la lógica está cubierta por `scripts/faberloom-daily/update-gate.spec.ts`. No se reviven permisos.

## 8 — Acta

- Estado: **CLOSED**.
- Firma del CEO: Álvaro, 1-dic-2026, con las excepciones de §6.
- Revisión independiente de código y de seguridad: ver `review.md` en los artefactos y la sección 9.

## 9 — Revisión independiente

Pendiente de la segunda pasada de código y seguridad sobre el commit del cierre.
