# W1.4b · Contrato por operación

- Commit medido: el de esta ola (ver `git log`)
- Nivel: `OBSERVADO_REAL` (Vitest; `tsc -b` de board, view, effects-mail y effects-mwt en 0).
- Contrato: `docs/scratch/faberloom-daily-work/contracts/W1.4b.md`
- Estado: **CLOSED** (pendiente de la firma del acta).

## 1 · Qué cambió

- `board/src/operations.ts` define el ledger por operación: identidad por ítem, etapa, versión aprobada, pieza y destinatario; siete estados; intento antes del efecto; resultado con hora y prueba; reconciliación sin reenvío; cancelación solo de lo no ejecutado; agregado persistido.
- El ledger vive en su propio dominio (`faberloom_operations`, versión 1) y el board lo expone como `operationLedger()`.
- El adaptador de correo (`effects-mail`) crea una operación por destinatario cuando el board expone el ledger; el adaptador de MWT.ONE (`effects-mwt`) hace lo mismo en `mwt.write`.
- La vista expone `boardOperations(itemId)` con las operaciones y los agregados; resuelve el ítem con la autoridad del actor antes de leer el ledger.
- `boardReconcileOperation` permite verificar o reconciliar una operación con un resultado, sin volver a llamar al proveedor.
- Los adaptadores fallan cerrado si el board no expone el ledger; `begin`, `record`, `reconcile` y `cancel` usan `update` atómico; `plan` comprueba el dueño y reabre una operación `FALLIDA` para el reintento explícito.
- El adaptador de correo deduplica destinatarios antes de planificar.
- Una fila `POR_VERIFICAR` se resuelve con `boardReconcileOperation`; el resultado del operador prevalece sobre un pendiente incierto.
- El adaptador de MWT rechaza una propuesta cuyo target no es el destino aprobado (`EFFECT_TARGET_MISMATCH`).
- `plan` usa creación condicional; `begin`, `record`, `reconcile` y `cancel` usan `update` atómico. El board pasa `onError` al logger.

## 2 · Los cinco escenarios de §9.3

| Escenario | Observado |
|---|---|
| No se puede escribir el intento | `sendMailOperations` devuelve `BLOQUEADA` con `OPERATION_ATTEMPT_NOT_WRITTEN`; el proveedor no se llama; no queda operación |
| Correo confirmado y falla escribir el resultado | El resultado confirmado queda en memoria; la operación se lee `PENDIENTE_DE_RECONCILIAR`; `reconcile` la pasa a `CONFIRMADA` sin volver a llamar al proveedor (una sola llamada) |
| Caída tras un envío posible | El adaptador registra `POR_VERIFICAR`; la operación tiene intento y no se reintenta sola |
| Dos de tres confirman, la tercera incierta | Resultados `CONFIRMADA, CONFIRMADA, POR_VERIFICAR`; agregado `total: 3, confirmed: 2, toVerify: 1`; el proveedor se llama tres veces, no cinco |
| Cancelar compite con un envío | La confirmada queda `CONFIRMADA`; la otra `CANCELADA` con motivo; agregado `confirmed: 1, cancelled: 1`; no se reenvía la confirmada |
| Reintentar una operación confirmada | La misma clave devuelve `CONFIRMADA` con su prueba; el proveedor se llama una sola vez |
| Reintentar una operación fallida | `plan` reabre `FALLIDA` a `POR_EJECUTAR`; el proveedor se llama de nuevo y la fila termina `CONFIRMADA` |
| Leer el ledger de un ítem ajeno | La vista resuelve el ítem con el actor; `NO_ACCESS` y el ledger no se lee |
| Board sin ledger | El adaptador devuelve `FALLIDO` con `OPERATION_LEDGER_UNAVAILABLE`; el proveedor no se llama |
| Verificar una operación Por verificar | `boardReconcileOperation` la pasa a `CONFIRMADA` con la prueba del operador; un pendiente incierto usa el resultado del operador |
| Propuesta MWT con otro target | El adaptador devuelve `FALLIDO` con `EFFECT_TARGET_MISMATCH`; no escribe |

## 3 · Pruebas

```text
corepack pnpm exec vitest run \
  packages/faberloom/effects-mail/tests \
  packages/faberloom/effects-mwt/tests \
  packages/faberloom/view/tests/operation-contract.spec.ts \
  packages/faberloom/board/tests/operations.spec.ts

Test Files  9 passed (9)
Tests       74 passed (74)
```

Además, `board/tests/operations.spec.ts` prueba que el ledger sobrevive a un reinicio con el mismo pool y que una clave repetida devuelve la operación existente y no la reinicia.

## 4 · Superficies

- `effects-mail`: `sendMailOperations` por destinatario; el adaptador exige el ledger y falla cerrado si no está.
- `effects-mwt`: `writeMwtOperation`; el adaptador `mwt.write` exige el ledger, consulta la operación antes de proponer y rechaza un target distinto del destino aprobado.
- `board`: ledger durable y agregados; `operationLedger()`.
- `view`: `boardOperations(itemId)` lee operaciones y agregados.
- `notices`: la vista puede mostrar `PENDIENTE_DE_RECONCILIAR` desde el read model; el aviso visual es E3.

## 5 · Límites

- No garantiza que un correo salga exactamente una vez: si no hay confirmación, queda `POR_VERIFICAR` y no se reintenta solo.
- El adaptador de correo usa el ledger cuando el board expone `operationLedger`; si no lo expone, devuelve `FALLIDO` y no envía.
- El despacho de una reserva vieja en E15 no compara `artifactHash` con la revisión vigente y `reopen` no rechaza ejecución; son límites de E15, registrados en W1.4a.
- La pantalla de operaciones (detalle por destinatario, «Reconciliar», «Verificar») es E3; esta ola entrega el motor y el read model.
- El modo remoto/espejo no se ejercita en estas pruebas; la durabilidad se midió sobre el dominio en memoria del arnés.
- La reconciliación en memoria no sobrevive a un reinicio: si el proceso cae antes de `reconcile`, la operación queda `EN_CURSO` y el resultado confirmado debe recuperarse del proveedor o del outbox en E2. `boardReconcileOperation` permite cerrarla con el resultado sin reenviar; no hay barrido automático.
- El agregado agrupa por ítem, etapa y versión; en el camino del adaptador la etapa es `EJECUCION` y la versión es la revisión aprobada. La escritura del agregado se serializa en el proceso, no entre procesos; un fallo del agregado se registra en el logger y la siguiente transición lo reescribe.
- La operación atribuye el intento al dueño del ítem (`ownerId`), no al actor humano que aprobó; el actor humano queda en `approvalEvidence` y en el log de la sesión.
- Una confirmación sin prueba se acepta para proveedores que no devuelven un identificador; el detalle de la operación es la evidencia disponible.
- La deduplicación del adaptador es exacta; el board normaliza el destino de correo en producción. Los campos de texto no tienen cota de longitud; la cáscara de E3 los renderiza como texto.
- Cobertura medida de `board/src/operations.ts`: 95,0 % de sentencias y 82,6 % de ramas con las suites de la ola. Las únicas líneas sin cubrir son las dos guardas de carrera (la fila cambió entre la lectura y el `update` atómico), que exigen dos instancias; todo lo demás, incluidos los brazos de error y recuperación, está probado. `test:coverage` no se usa como gate de E1 (igual que `doc-sync`); la deuda queda con dueño (`faberloom-qa`) para una ola de hardening.
- No hay migración de claves desde los commits intermedios de esta ola; no hubo despliegue con operaciones en vuelo. Si se despliega sobre una versión anterior con operaciones abiertas, hay que migrar la clave o declarar el corte. El esquema `faberloom_operations` sigue en versión 1 aunque el agregado ganó `toRun`: un agregado escrito por un commit anterior no valida contra el esquema nuevo y se recalcula en la siguiente transición.
- `plan` crea la fila de forma condicional en el proceso; entre procesos, la unicidad depende del claim del outbox del board, no del ledger.
- En MWT el destino de la operación es el `dispatch.destination` (el expediente aprobado); el adaptador rechaza una propuesta de otro expediente, pero no compara ni registra la colección del `proposal.target`. E3 muestra el target real de la propuesta.
- Un resultado definitivo que no se pudo escribir (`PENDIENTE_DE_RECONCILIAR`) se repara tal cual: la reconciliación no deja que el operador lo reescriba, porque el efecto ya ocurrió. Solo un pendiente incierto (`POR_VERIFICAR`) acepta el resultado del operador.

## 6 · Revisión

- Primera ronda de código y seguridad: `NEEDS_WORK`. Hallazgos corregidos: `boardOperations` autoriza el ítem con el actor; los adaptadores fallan cerrado sin ledger; `begin`/`record`/`cancel` usan `update` atómico; `plan` comprueba el dueño y reabre `FALLIDA` para el reintento; MWT consulta el ledger antes de la propuesta y falla cerrado si no puede leer el ítem; `boardReconcileOperation` cierra una operación en curso o pendiente sin reenviar; el adaptador deduplica destinatarios; el agregado se serializa y su fallo se registra.
- Segunda ronda: `NEEDS_WORK` por el estado `POR_VERIFICAR` sin salida, el target de MWT, `plan` no atómico, el `onError` ausente y la cobertura. Corregido: `reconcile` acepta `POR_VERIFICAR` y usa el resultado del operador; el adaptador MWT rechaza un target distinto del aprobado; `plan` usa creación condicional; el board pasa `onError` al logger; la reconciliación liga la operación al ítem; el agregado cuenta `toRun`. La cobertura de las ramas de carrera queda declarada como deuda de hardening.
- Tercera ronda: `NEEDS_WORK` por el resultado confirmado pendiente sin salida desde la vista (R1/A'), más el `create` durable no atómico y los nits de códigos de error y colección de MWT. Corregido: `reconcile` repara un pendiente definitivo tal cual (el resultado del operador no lo reescribe) y la vista cierra `PENDIENTE_DE_RECONCILIAR`; `begin` y `cancel` distinguen clave inexistente de fallo de escritura; se probaron los brazos de error/recuperación. Quedan dos guardas de carrera como deuda declarada y la colección de MWT como límite.
- Firma del acta: CEO. El autor no firma su propio cierre.
- Cuarta ronda: `PASS` de código y `PASS` de seguridad en `a2f40920be`. R1/A' cerrado (el pendiente definitivo se repara desde la vista sin reenviar); los códigos de error y la guarda de reconciliación quedaron corregidos. El acta acepta los límites de §5 tal cual.
