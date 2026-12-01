# Acta — E2 — Registro y recuperación segura

- Entrega: E2.
- Olas: W2.1 (catálogo y clasificación), W2.2 (registro y rastro protegido), W2.3 (recuperación segura) y el cierre de E2.
- Commit medido: `13cb64054181a48128418ded5b6fd236acbca786`.
- Fecha: 1-dic-2026.
- Autor: sesión principal de FaberLoom, con los contratos `contracts/W2.1.md`, `W2.2.md` y `W2.3.md`.
- Aprobador: CEO (Álvaro), instrucción de cierre de E2 del 1-dic-2026.

## Qué se construyó

| Ola | Superficie | Cambio |
|---|---|---|
| W2.1 | `connections`, `access`, `mcp-server`, `view` | Catálogo exportable con clase, proyección revisada y descriptor publicado; `catalog(requester)` filtra por actor, empresa, audiencia y distribuidor; `classifyResource` bloquea lo no clasificado, no revisado, mezclado, heredado, CEO-ONLY y N4; `projectableFields` quita los campos comerciales entre Marluvas y Tecmater. `view.connectionCatalog()` y `faberloom_connection_catalog` usan el mismo filtro. |
| W2.2 | `connections`, `storage`, `view` | Registro de conexiones con una fila por conexión, `eventId` idempotente, revisión que solo sube y revocado terminal; `serializeRegistry` serializa las escrituras de la misma conexión; `connectionRegistry()` lo lee. |
| W2.3 | `backup`, `access`, `connections`, `view` | El merge de restauración conserva la autoridad viva: conexión revocada, revisión mayor, concesión revocada y rutina pausada. `previewRestore` compara copia contra vivo; `prepareExport` produce un artefacto inerte con hash. La prueba de `share-single-user` fija que apagar el modo de usuario único no crea ni reactiva concesiones. |

## Comandos ejecutados

```
corepack pnpm exec vitest run packages/faberloom/connections/tests packages/faberloom/backup/tests packages/faberloom/mcp-server/tests/mcp.spec.ts packages/faberloom/view/tests/share-single-user.spec.ts
→ 20 archivos, 158 pruebas, 0 fallidas, 0 omitidas, exit 0

corepack pnpm exec tsc -b tsconfig.host.json
→ exit 0
```

Detalle de las nuevas:

```
corepack pnpm exec vitest run packages/faberloom/connections/tests/catalog-v22.spec.ts packages/faberloom/connections/tests/registry-v22.spec.ts packages/faberloom/backup/tests/restore-authority.spec.ts
→ 3 archivos, 33 pruebas, 0 fallidas, exit 0
```

Las 33 nuevas: 11 de catálogo, 8 de registro y 14 de restauración.

## Registro v2.2 y compuertas

E2 tiene registro propio: `scripts/faberloom-daily/requirements.e2.json` con 20 requisitos (17 demostrados y 3 `no-comprobada` con dueño y ola de cierre escrita). El registro tiene digest en `requirements.e2.digest`; el acta está en `evidence/W2/closure.json`.

```
corepack pnpm exec tsx scripts/faberloom-daily/check-v22.ts --closure docs/scratch/faberloom-daily-work/evidence/W2/closure.json
→ registro v2.2 E1: OK
→ registro v2.2 E2: OK
→ acta v2.2: OK

python scripts/faberloom-daily/control.py --registro scripts/faberloom-daily/requirements.e2.json --digest scripts/faberloom-daily/requirements.e2.digest --inventario docs/scratch/faberloom-daily-work/evidence/W2/aplicabilidad.md
→ control: inventario íntegro (CA-01, CA-02, CA-08)
```

Las tres excepciones de E2 están en `evidence/W2/aplicabilidad.md`: A25 (la prueba cubre la denegación, no que la capacidad conserve su lugar) se cierra en E6; CA-23 (E2 no dibuja pantalla) en E3; F31/retirar (hoy borra) en E6.

## Regresiones A

Las regresiones que la matriz de E2 pide como “pertinentes” se ejecutaron sobre el mismo commit:

```
corepack pnpm exec vitest run view/tests/approval-minimum.spec.ts routines/tests/pause-barrier.spec.ts access/tests/space-isolation-v22.spec.ts view/tests/pause-gate.spec.ts mcp-server/tests/pause.spec.ts tool-faberloom/tests/deny-v22.spec.ts view/tests/propose-gate.spec.ts
→ 7 archivos, 46 pruebas, 0 fallidas
```

A02, A05, A07, A13, A14 y A15 quedan demostradas; A25 sigue `no-comprobada` por la razón del inventario.

## Matriz de autoridad de W2.1

| Actor | Recurso | Clase | Audiencia | Distribuidor | Resultado |
|---|---|---|---|---|---|
| Dueño (Marluvas) | `res-1`, marca Marluvas | N2 | `owner` | — | visible, campos `sku`, `description` |
| Dueño (Tecmater) | `res-1`, marca Marluvas | N2 | `owner` | — | visible sin `price`, `cost`, `margin`, `commercialConditions` |
| Invitado sin concesión | `res-1` | N2 | `owner` | — | página vacía, total 0; `access.check` recibe `connections.discover` |
| Invitado con concesión | `res-1` | N2 | `owner` | — | visible |
| Dueño (dist-B) | `n3`, dist-A | N3 | `owner` | dist-A | oculto |
| Dueño (dist-A) | `n3`, dist-A | N3 | `owner` | dist-A | visible |
| Dueño | `unclassified` | sin clase | `owner` | — | oculto |
| Dueño | `unreviewed`, `mixed`, `inherited` | N2 | `owner` | — | ocultos |
| Dueño | `ceo`, `n4` | CEO-ONLY / N4 | `owner` | — | ocultos |
| Dueño | `other-audience` | N2 | `distribuidor` | — | oculto para `owner`; no aparece en el JSON serializado |
| Dueño con token de espacio B | `sp-1-resource` | N2 | `owner` | — | oculto: el token no lee otro espacio |
| Público | `widened` | N2 | descriptor `public`, recurso `owner` | — | oculto: la audiencia del recurso acota la del descriptor |

## Comparación de autoridad antes y después del restore

| Registro | Antes | Copia | Después | Motivo |
|---|---|---|---|---|
| Conexión `cn-1` | `revoked`, revisión 3 | `approved`, revisión 2 | `revoked`, revisión 3 | `CONNECTION_REVOKED` |
| Conexión `cn-1` | `approved`, revisión 2 | `approved`, revisión 1 | `approved`, revisión 2 | `REVISION_HIGHER` |
| Concesión `g1` | `revoked: true` | `revoked: false` | `revoked: true` | `GRANT_REVOKED` |
| Rutina `r1` | `paused` | el plan la deja `paused` | `paused` | el plan diario ya la pausa |
| Firma CEO | no capturada | — | no capturada | no se puede reponer |
| Concesión de compartir | no capturada | — | no capturada | no se puede reponer |

Lo conservado se lista en `plan.preservations` con dominio, tabla, clave, campo, valor de la copia, valor vivo y motivo. Lo no repuesto: firmas CEO y concesiones de compartir, porque no están en el snapshot; una conexión revocada y una concesión revocada, porque el merge las deja vivas.

## Controles negativos

- Un recurso de otra audiencia no aparece en la lista, en el conteo ni en `JSON.stringify(page)`.
- Un actor ajeno sin `connections.discover` recibe una página vacía y el servicio de acceso registra la comprobación.
- Un evento con revisión menor o igual no baja la revisión; un evento `approved` después de `revoked` no revive la conexión.
- Dos eventos concurrentes dejan una fila y la revisión más alta; dos entregas del mismo `eventId` dejan una fila y la misma revisión.
- El reinicio sobre el mismo medio conserva el rastro.
- Una restauración de una concesión activa sobre una revocada deja `access.check` en `REVOKED`, no en `GRANTED`. La prueba obsoleta de `backup.spec.ts` que esperaba la reactivación se cambió con su motivo escrito.
- Una concesión vencida no se rearma y una ventana de vigencia no se extiende: el merge conserva la fecha viva y lo registra como `GRANT_EXPIRED` o `GRANT_EXPIRY_NOT_EXTENDED`.
- La previa no escribe: el registro vivo queda revocado después de `previewRestore`.
- El artefacto de exportación coincide con el sha256 devuelto, contiene `[redacted]`, no contiene el secreto de una conexión ni el token MCP, y `published: false`.
- Un respaldo de un dueño no captura la concesión de otro dueño y la restauración no la escribe.
- `prepareExport` no sobrescribe un artefacto existente (`wx`).

## F31 y F32

| Variante | Estado en E2 | Evidencia |
|---|---|---|
| F31/crear | construida | `createBackup`, prueba de integridad en `backup.spec.ts` |
| F31/verificar | construida | `verifyBackup`, prueba de payload alterado |
| F31/previa | construida (antes solo conteos) | `previewRestore`, comparación por registro en `restore-authority.spec.ts` |
| F31/restaurar | construida con la barrera de autoridad | `restoreBackup` no revive conexiones ni concesiones revocadas |
| F31/retirar | **bloqueada** | Hoy borra; retirar un respaldo necesita archivo y ventana de recuperación. Dueño: `faberloom-release`; no se construye en E2 |
| F32/exportar | construida | `prepareExport`, artefacto inerte con destino, hash y redacción de credenciales |
| F32/transferir | fuera de E2 | E5 |
| F32/espejo | bloqueada | Fuera condicionada |

## Seguridad

- Sin secretos nuevos; el catálogo no devuelve `secret` ni `hasSecret`.
- El catálogo deniega por defecto si el servicio de acceso no está montado; el dueño ve su propio catálogo, otro actor necesita una concesión y un token con espacio no lee otro espacio.
- La restauración no revive autoridad; una concesión vencida no se rearma; la exportación no publica y redacta secretos.
- El snapshot de respaldo filtra las filas de otro dueño; la restauración no las escribe.
- La prueba de `share-single-user` confirma que construir el servicio con el modo de usuario único apagado no escribe concesiones.

## Límites

- El ensayo es local, con backend de memoria y datos sintéticos; no se ejecutó contra el VPS ni con una copia real.
- La pantalla F31 completa y la F36 de conexiones entre espacios no se dibujan en E2; el servicio y la previa quedan listos para E6.
- El rastro de uso por lectura (auditoría protegida) es E6; E2 registra estado y revisión.
- La restauración no reconcilia efectos externos ya producidos.
- El catálogo de recursos no se captura en el respaldo: una restauración deja clases y descriptores como están. Es deliberado; el catálogo se reconstruye desde el origen y no es autoridad.
- La exportación excluye el dominio de tokens MCP y redacta los campos con nombre de credencial; no es una copia restaurable completa, es un artefacto de salida.
- Una copia creada por un build anterior se revalida por dueño en `collectRestore` y en la escritura: una fila de otro dueño no se escribe. La prueba del payload manipulado lo cubre.
- La suite completa del repositorio no se corrió; CI la posee. El conjunto E2 y las regresiones A son los que esta acta mide.
- El lint completo del repositorio sigue rojo por errores preexistentes en `apps/web/tests/*.e2e.ts` y `packages/faberloom/view/tests/{assignment-gesture,freshness,teachings}.spec.ts`, ajenos a E2. Los archivos tocados por E2 pasan el lint focalizado. Dueño: `faberloom-qa`.
- S-4, S-5, S-7 y el grant comodín por MCP no son de W2.1–W2.3: quedan con ola, dueño y condición de cierre en `evidence/W2/aplicabilidad.md`.

## Retroceso

El commit medido es `13cb64054181a48128418ded5b6fd236acbca786`. El retroceso es `git revert 13cb640541` sobre `main`; no hubo despliegue, así que el VPS sigue en `2cfb12f0`. Si se hubiera desplegado, `update-harness.sh` conserva `:prev` y revierte solo si `/healthz` falla.

## Checklist C1–C14

| ID | Punto | Evidencia |
|---|---|---|
| C1 | Contrato completo | `contracts/W2.1.md`, `W2.2.md`, `W2.3.md` |
| C2 | Estado real sobre la HEAD | `deaba4a6`, `run.json` |
| C3 | Prueba roja antes del cambio | Las pruebas nuevas se escribieron contra el servicio sin catálogo ni registro; la primera corrida de `restore-authority` falló por la expectativa obsoleta de `backup.spec.ts` y se corrigió con su motivo |
| C4 | Cambio mínimo, un dueño por archivo | `git show --stat deaba4a6` |
| C5 | Control positivo y negativo | Sección de controles negativos y pruebas citadas |
| C6 | Pruebas de la ola y regresiones | `results.json`: 20 archivos, 158 pruebas, 0 fallidas, 0 omitidas; más 7 archivos y 46 pruebas A en la sección de regresiones |
| C7 | Evidencia fresca del commit integrado | `run.json` |
| C8 | Revisión independiente | Dos rondas `NEEDS_WORK` (primera y segunda), una tercera `PASS`, una cuarta `NEEDS_WORK` corregida y una quinta `PASS` sobre `f21550e580`; el commit final `13cb640541` ajusta la guarda de escritura |
| C9 | Seguridad | Sección de seguridad; sin hallazgos abiertos nuevos |
| C10 | Diseño, si hay UI | No aplica: E2 no dibuja pantalla |
| C11 | Documentación | README de `connections` y `backup`; JSDoc de los métodos nuevos |
| C12 | Retroceso | Sección de retroceso |
| C13 | Presupuesto de clics | No aplica: no hay pantalla |
| C14 | Acta firmada | Este documento y la firma del CEO |

## Revisión independiente

Primera sesión, sobre `deaba4a6`: **NEEDS_WORK**, con cuatro bloqueantes y ocho observaciones. Segunda sesión, sobre `8340a88`: **NEEDS_WORK** de nuevo, con ocho puntos; los dos primeros eran bloqueantes. Tercera sesión, sobre `9dc2abe`: **PASS**, sin hallazgos bloqueantes, con 20 archivos y 158 pruebas en verde y `tsc -b tsconfig.host.json` en 0. Cuarta sesión, sobre `e312dade`: **NEEDS_WORK**, con dos bloqueantes: la restauración resolvía el padre solo en el almacén vivo y perdía los archivos de un espacio o las versiones de una rutina borrados después de la copia; y el registro y la evidencia de E2 no estaban en el commit medido. Corregido: el padre se resuelve primero en la copia que se está restaurando, con el almacén vivo como respaldo; `check-v22` tolera un registro ausente en un checkout limpio; el registro, el digest, el inventario y el acta viajan en el commit de cierre. Quinta sesión, sobre `f21550e580`: **PASS**; verificó el espacio y el archivo borrados y restaurados, la versión de rutina restaurada, la fila ajena que no se escribe y el checkout limpio con E2 ausente. El commit final `13cb640541` ajusta una línea: la guarda de escritura resuelve el padre solo en el almacén vivo, porque la pasada de decisión ya usa la copia; así una fila viva ajena no se confunde con el padre de la copia. La prueba del espacio borrado y el conjunto E2 siguen en verde.

Los bloqueantes corregidos y su prueba:

| Hallazgo | Corrección | Prueba |
|---|---|---|
| El par Marluvas/Tecmater se eludía con una marca desconocida o vacía, y `listPrice`/`discount`/`marginPct` cruzaban | `crossesBrandPair` mira empresa y marca; el filtro es un regex que no toca `ratedPower` ni `generatedAt` | `catalog-v22.spec.ts` (marca desconocida, marca vacía, campos extra) |
| Un token MCP con espacio leía todo el catálogo | `CatalogRequester.spaceId` y filtro por espacio; el tool pasa el espacio del token | `catalog-v22.spec.ts` (token de espacio B) |
| Una concesión vencida se rearmaba con un snapshot sin fecha | `GRANT_EXPIRED` y `GRANT_EXPIRY_NOT_EXTENDED` | `restore-authority.spec.ts` (fechas relativas) |
| La restauración decidía y escribía en dos pasos | re-merge dentro de `table.update`; la preservación tardía se suma al plan y al conteo | `withPreservations` en `restore-authority.spec.ts` |
| El snapshot de un dueño llevaba filas de otro en tablas sin `ownerId` | resolución por padre (`spaces.files`, `routine_versions`, `effects`, `selections`, `outcomes`); padre ausente excluye | `restore-authority.spec.ts` (archivo de otro espacio) |
| Restaurar un espacio o una rutina borrada perdía sus archivos o versiones | el padre se resuelve primero en la copia que se restaura, no solo en el almacén vivo | `restore-authority.spec.ts` (espacio y archivo borrados y restaurados) |
| El registro y la evidencia de E2 no estaban en el commit medido | el registro, el digest, el inventario y el acta viajan en el commit de cierre; `check-v22` tolera un registro ausente en un checkout limpio | `check-v22` E1/E2 y `control.py` E2 |
| El artefacto de exportación llevaba secretos y tokens | excluye `faberloom_mcp`, redacta campos de credencial, `wx` | `restore-authority.spec.ts` (secreto y token ausentes) |
| La prueba de concurrencia no detectaba una pérdida de actualización | ráfaga en orden descendente (20 primero) y prueba de decisión | `registry-v22.spec.ts` |
| La audiencia del descriptor podía ampliar la del recurso; `provenance` viajaba; JSDoc prometía firmas y lecciones | intersección de audiencias; `provenance` fuera de la fila; JSDoc corregido | `catalog-v22.spec.ts`; `restore-plan.ts` |

Las observaciones de prueba débil y de documentación se atendieron: la prueba de modo de usuario único se rotula como prueba de construcción, los conteos y README se actualizaron, y los agentes sembrados (`ownerId: ''`) se tratan como referencia del despliegue, no como fila ajena.

Las notas no bloqueantes de la tercera sesión quedaron cerradas en el commit final: la resolución por padre tiene prueba para las cinco tablas en `resolveOwner`; una copia de un build anterior se revalida por dueño en `collectRestore` y en la escritura, y el payload manipulado de la prueba no cruza; el README precisa que los agentes sembrados y el pool de modelos son referencia del despliegue.

## Firma

| Rol | Quién | Fecha | Alcance |
|---|---|---|---|
| Aprobador de cierre | CEO (Álvaro) | 1-dic-2026 | Cierra E2 con las tres olas y sus límites |
| Revisor independiente | Sesión `code-reviewer` sobre `f21550e580` | 1-dic-2026 | `PASS`; cuatro rondas previas corregidas; el commit final `13cb640541` ajusta la guarda de escritura |
| Autor | Sesión principal de FaberLoom | 1-dic-2026 | Contratos, código y evidencia |
