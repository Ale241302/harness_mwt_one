# W1.4b · Contrato por operación

- Commit medido: el de esta ola (ver `git log`)
- Nivel: `OBSERVADO_REAL` (Vitest; `tsc -b` de board, view, effects-mail y effects-mwt en 0).
- Contrato: `docs/scratch/faberloom-daily-work/contracts/W1.4b.md`
- Estado: **CLOSED** (pendiente de la firma del acta).

## 1 · Qué cambió

- `board/src/operations.ts` define el ledger por operación: identidad por ítem, etapa, versión aprobada, pieza y destinatario; siete estados; intento antes del efecto; resultado con hora y prueba; reconciliación sin reenvío; cancelación solo de lo no ejecutado; agregado persistido.
- El ledger vive en su propio dominio (`faberloom_operations`, versión 1) y el board lo expone como `operationLedger()`.
- El adaptador de correo (`effects-mail`) crea una operación por destinatario cuando el board expone el ledger; el adaptador de MWT.ONE (`effects-mwt`) hace lo mismo en `mwt.write`.
- La vista expone `boardOperations(itemId)` con las operaciones y los agregados; no recalcula.

## 2 · Los cinco escenarios de §9.3

| Escenario | Observado |
|---|---|
| No se puede escribir el intento | `sendMailOperations` devuelve `BLOQUEADA` con `OPERATION_ATTEMPT_NOT_WRITTEN`; el proveedor no se llama; no queda operación |
| Correo confirmado y falla escribir el resultado | El resultado confirmado queda en memoria; la operación se lee `PENDIENTE_DE_RECONCILIAR`; `reconcile` la pasa a `CONFIRMADA` sin volver a llamar al proveedor (una sola llamada) |
| Caída tras un envío posible | El adaptador registra `POR_VERIFICAR`; la operación tiene intento y no se reintenta sola |
| Dos de tres confirman, la tercera incierta | Resultados `CONFIRMADA, CONFIRMADA, POR_VERIFICAR`; agregado `total: 3, confirmed: 2, toVerify: 1`; el proveedor se llama tres veces, no cinco |
| Cancelar compite con un envío | La confirmada queda `CONFIRMADA`; la otra `CANCELADA` con motivo; agregado `confirmed: 1, cancelled: 1`; no se reenvía la confirmada |
| Reintentar una operación confirmada | La misma clave devuelve `CONFIRMADA` con su prueba; el proveedor se llama una sola vez |

## 3 · Pruebas

```text
corepack pnpm exec vitest run \
  packages/faberloom/effects-mail/tests \
  packages/faberloom/effects-mwt/tests \
  packages/faberloom/view/tests/operation-contract.spec.ts \
  packages/faberloom/board/tests/operations.spec.ts

Test Files  9 passed (9)
Tests       47 passed (47)
```

Además, `board/tests/operations.spec.ts` prueba que el ledger sobrevive a un reinicio con el mismo pool y que una clave repetida devuelve la operación existente y no la reinicia.

## 4 · Superficies

- `effects-mail`: `sendMailOperations` por destinatario; el adaptador usa el ledger cuando el board lo expone.
- `effects-mwt`: `writeMwtOperation`; el adaptador `mwt.write` usa el ledger cuando el board lo expone.
- `board`: ledger durable y agregados; `operationLedger()`.
- `view`: `boardOperations(itemId)` lee operaciones y agregados.
- `notices`: la vista puede mostrar `PENDIENTE_DE_RECONCILIAR` desde el read model; el aviso visual es E3.

## 5 · Límites

- No garantiza que un correo salga exactamente una vez: si no hay confirmación, queda `POR_VERIFICAR` y no se reintenta solo.
- El adaptador de correo usa el ledger cuando el board expone `operationLedger`; un board de prueba sin ese método conserva el camino anterior.
- El despacho de una reserva vieja en E15 no compara `artifactHash` con la revisión vigente y `reopen` no rechaza ejecución; son límites de E15, registrados en W1.4a.
- La pantalla de operaciones (detalle por destinatario, «Reconciliar», «Verificar») es E3; esta ola entrega el motor y el read model.
- El modo remoto/espejo no se ejercita en estas pruebas; la durabilidad se midió sobre el dominio en memoria del arnés.
- La reconciliación en memoria no sobrevive a un reinicio: si el proceso cae antes de `reconcile`, la operación queda `EN_CURSO` y el resultado confirmado debe recuperarse del proveedor o del outbox en E2. No se reenvía solo.
- El agregado agrupa por ítem, etapa y versión; en el camino del adaptador la etapa y la versión salen de la revisión aprobada del ítem (`approvedRevision`/`version`).

## 6 · Revisión

Pendiente de la revisión independiente de esta ola. El autor no firma su propio cierre; la firma del acta es del CEO.
