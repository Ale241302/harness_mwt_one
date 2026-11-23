# PC3 · paquete de decisión de E1

Estado: **READY_FOR_CEO**. La parte técnica de O5 está cerrada y verificada en laboratorio; PC3 no se firma, no se declara `CLOSED` y ninguna lectura real se ejecutó en esta sesión.

## 1. Qué queda cerrado (técnico)

| Contrato | Qué demuestra | Evidencia |
|---|---|---|
| O5-01 | Un Space no presta memoria, referencias ni autoridad a otro | `docs/scratch/faberloom-daily-work/e1/space-boundary.md` |
| O5-02A/B/C | La regla visible del gesto de asignación solo clasifica; desmarcar no crea regla activa | `assignment-rules.md`, `assignment-gesture.md`, `assignment/tests/assignment-rules.spec.ts`, `apps/web/tests/assignment.e2e.ts` |
| O5-03 | La iteración ocurre en una sola conversación, con vínculo durable y recuperación | `iteration-conversation.md`, `board/tests/board-iteration.spec.ts`, `ui-faberloom/tests/task-chat.client.spec.ts` |
| O5-04 | Las tres entradas comparten contrato y producen un solo resultado | `task-entries.md`, `apps/web/tests/three-entries.e2e.ts` |
| O5-05 | Filtro de experiencia: cita, abstiene, marca conflictos y faltantes | `experience-filter.md`, `learning/tests/experience.spec.ts`, `evidence-O5-05-live.md` |
| O5-06A | Activación humana de una versión exacta; una propuesta no influye | `teaching-activation.md`, `learning/tests/activation.spec.ts` |
| O5-06B | Ninguna ruta (tool, flujo, MCP, espejo) activa sola; el restore degrada a propuesta | `learning/tests/activation-authority.spec.ts`, `mirror/tests/sync.spec.ts` |
| O5-07A | Copia y restore del estado diario sin reactivar nada | `restore-daily-state.md`, `backup/tests/restore-daily-state.spec.ts`, `backup/tests/backup-secrets.spec.ts` |
| O5-07B | Eventos durables, denominadores separados, costos y topes que detienen y avisan | `execution/src/telemetry.ts`, `view/src/usage-report.ts`, `execution/tests/telemetry.spec.ts`, `view/tests/usage-report.spec.ts` |
| O5-07C | e2e de copia/restore, telemetría sin duplicados y tope que detiene | `backup/tests/restore-daily-e2e.e2e.ts` |
| R2-18 | Inventario de copias, acceso, paro y retirada, con prueba | `scripts/audit-faberloom-copies.ts`, `scripts/audit-faberloom-copies.spec.ts`, `scripts/fixtures/faberloom-copies/pilot-synthetic.json` |
| Seguridad del correo | La imagen inline resuelve el host, rechaza cualquier respuesta privada y fija la conexión a la dirección comprobada | `connections/src/egress-address.ts`, `view/src/email-image.ts`, `view/tests/email-image.spec.ts` |

## 2. Qué se agregó en esta sesión

### 2.1 Eventos, costos y topes (O5-07B)

- El dominio `faberloom_telemetry` guarda una fila por hecho. La identidad de la fila es `kind:ref`, así que una pasada repetida, un reinicio o un restore reescriben la misma fila y no cuentan dos veces.
- Familias: `run` (una fila por ejecución, escrita al arrancar y reescrita con su desenlace), `experience` (propuesta u omisión del filtro) y `limit` (el día cerrado).
- `buildUsageReport` separa autonomía (ejecuciones, completadas, fallidas, en revisión, en curso) y experiencia (propuestas, resueltas, omitidas, desconocidas) con denominadores propios. Un contador que ningún productor observó se publica como `desconocido` con su motivo, nunca como cero.
- El costo se lee del catálogo de agentes (`faberloomAgents.costs`) y se reporta partido: conocido y desconocido. Un registro sin tarifa no aporta cero.
- Topes diarios (`maxRunsPerDay`, `maxCostPerDay`) se configuran por entorno (`FABERLOOM_MAX_RUNS_PER_DAY`, `FABERLOOM_MAX_COST_PER_DAY`). Un tope cerrado no inicia trabajo, deja las ejecuciones abiertas como estaban, publica un aviso interno persistente y devuelve `limit:<código>`. Un tope de gasto que no se puede comprobar (sin fuente de costo o con registros sin tarifa) **detiene** y lo dice; no cuenta lo desconocido como cero.
- Los avisos son internos (`faberloomNotices`, `kind: work-limit`); no hay correo automático.

### 2.2 Copias y restore (O5-07C, R2-18)

- El backup ahora captura también `faberloom_mcp_registry.servers` (antes declaraba un dominio `faberloom_mcp` con `tokens` que no existe, así que un servidor MCP guardado nunca entraba en la copia), `faberloom_assignment.rules`, `faberloom_memory.corrections`/`candidates`, y las propuestas del tablero (`board.drafts`, `board.iteration_drafts`, `board.keys`, `board.references`). El outbox y las reservas de efecto **no** se copian: restaurarlos podría reemitir un envío.
- La contraseña del buzón (`ConnectionRecord.secret`) ya no entra en el payload: el capture la redacta a `null` y el restore la vuelve a redactar por si la copia es anterior a este cambio. El formato canónico no cambia (mismas claves y orden), así que no hay migración; el digest es estable entre dos capturas del mismo estado. Consecuencia: una conexión restaurada queda con `hasSecret: false` y el dueño debe reingresar la contraseña antes de que el buzón vuelva a autenticar. El plan lo informa como `CONNECTION_SECRETS_REQUIRE_REENTRY` y cuenta las filas restauradas.
- El plan de restore suspende toda regla de asignación restaurada que no estaba revocada (`revokedAt` = instante del restore) y lo informa como `RULES_REQUIRE_APPROVAL`. La regla y su criterio quedan auditables; el dueño debe autorizarla otra vez.
- `scripts/audit-faberloom-copies.ts` lee un inventario (`id`, tipo, destino, registros, acceso, retención, secretos, réplicas), decide `keep` / `stop-replication` / `retire`, y solo aplica sobre un inventario sintético sin bloqueos. Una copia con lectores desconocidos bloquea el plan.

### 2.3 Guardia DNS de las imágenes del correo

`emailImage` ya no usa `fetch` con redirección automática. Resuelve el host, rechaza si **cualquier** respuesta es loopback, privada, link-local, CGNAT, multicast o reservada, rechaza literales privados sin resolver, fija el socket a la dirección comprobada (mismo `Host` y TLS), repite la comprobación en cada redirección y mantiene los topes de 4 MB y 8 s. La tabla de rangos vive en un solo módulo (`connections/src/egress-address.ts`), compartido con `tool-faberloom/src/download.ts`.

## 3. Qué falta para la firma

| Requisito | Dueño | Estado |
|---|---|---|
| Observación del CEO sobre los tramos a–d | CEO | **PENDIENTE** — no registrada; ver `docs/e1/demos-a-d.md` |
| `AUTH-REAL-READ`: conectar los dos buzones en solo lectura | CEO | **PENDIENTE** |
| Verificación real de solo lectura posterior a la conexión (ambos buzones, cero mutaciones) | CEO + E1 | **PENDIENTE** — sin ella E1 no cierra |
| `DC-4`: si E1 ahorra trabajo o lo duplica | CEO | **PENDIENTE** — se apoya en las demos y el período real |
| Decisión escrita sobre qué concesiones restauradas requieren re-aprobación | CEO + E1 | **PENDIENTE** — el restore conserva las concesiones para inventario; hoy no las reactiva ni las revoca por sí solo |
| Retirada de las copias reales del piloto | OPS/CEO | **PENDIENTE** — el procedimiento está abajo; esta sesión no tocó copias reales |

## 4. Procedimiento para las copias reales (R2-18)

El script solo aplica fixtures. Para las copias reales, en este orden y con testigo:

1. **Inventariar.** Completar un `inventory.json` con cada almacén real: tipo, destino, número de registros, quién accede, retención declarada y si contiene credenciales o tokens. `synthetic: false` en todos.
2. **Congelar.** Parar la replicación del espejo y cualquier copia programada antes de retirar nada; apuntar el instante del paro en el expediente.
3. **Rotar.** Si el almacén contiene secretos, rotar la credencial afectada antes de destruirlo y comprobar que la anterior ya no autentica.
4. **Retirar.** Borrar el almacén en su propio sistema (bucket, host, carpeta), no desde este script. Registrar quién borró, cuándo y con qué testigo.
5. **Verificar.** Confirmar que el destino ya no responde con la credencial rotada y que el almacén que se conserva para restore sigue íntegro (`verifyBackup`).
6. **Cerrar.** Guardar el inventario final y el journal de acciones junto al expediente; el script sirve para leer ese inventario y comprobar que no queda ningún `active` con secretos ni ninguna réplica viva.

Ningún paso de este procedimiento se ejecutó en esta sesión y ninguno debe ejecutarse sin el CEO.

## 5. Rollback

1. Volver al SHA anterior desplegado.
2. Restaurar la copia tomada antes de la ventana con `restoreBackup` (el plan degrada rutinas, ejecuciones, lecciones y reglas).
3. Revisar el aviso de restore en el panel y aprobar a mano lo que deba volver a estar vigente.
4. Comprobar que no hay envíos en curso y que ningún efecto quedó pendiente.

## 6. Criterio de parada

- Una diferencia entre lo aprobado y lo enviado, un destinatario no previsto o un fallo de copia en enviados devuelve `NEEDS_WORK`.
- Un tope que no detiene, un contador que cuenta dos veces tras un reinicio/restore, o un costo desconocido publicado como cero devuelve `NEEDS_WORK`.
- Una copia real con secretos que siga accesible, o una regla restaurada que vuelva a clasificar sin aprobación, devuelve `NEEDS_WORK`.
- Sin observación del CEO y sin `AUTH-REAL-READ`, PC3 queda en `READY_FOR_CEO`; no hay cierre.

## 7. Evidencia ejecutada en esta sesión

| Comando | Resultado |
|---|---|
| `tsc -b tsconfig.host.json` y `tsc -b tsconfig.client.json` | 0 errores |
| `vitest run` sobre `backup`, `execution`, `view`, `tool-faberloom`, `connections` y `scripts/audit-faberloom-copies.spec.ts` | 656 pruebas verdes (67 archivos) |
| `packages/faberloom/backup` | 18 pruebas (4 archivos) |
| `packages/faberloom/execution` | 53 pruebas (4 archivos) |
| `packages/faberloom/view` | 340 pruebas (32 archivos) |
| `packages/faberloom/tool-faberloom` | 179 pruebas (18 archivos) |
| `packages/faberloom/connections` | 57 pruebas (8 archivos) |
| `scripts/audit-faberloom-copies.spec.ts` | 9 pruebas |
| `vitest run --config vitest.e2e.config.ts packages/faberloom/backup/tests/restore-daily-e2e.e2e.ts` | 3 pruebas verdes |
| `vitest run packages/faberloom/view/tests/email-image.spec.ts packages/faberloom/tool-faberloom/tests/mail-download.spec.ts` | 25 pruebas verdes (2 archivos) |
| `oxlint` sobre los archivos tocados | 0 hallazgos |

Los números de las suites son los de esta sesión; al repetirlas pueden variar si otras olas agregan casos al mismo paquete.

## 8. Límite honesto

- Las suites de navegador (`apps/web/tests/*.e2e.ts`) no se volvieron a ejecutar aquí: requieren el build del frontend. Las demos se apoyan en sus suites de servicio y composición y en la evidencia previa citada.
- El reporte de uso es del día UTC y su sección de costo lee desde el inicio del día; no expone todavía períodos históricos.
- La aceptación de una propuesta de experiencia no tiene productor en el piloto: el informe la publica como `desconocido`, no como cero.
- Las conversaciones (registros de sesión del harness) no forman parte del payload de `faberloom_backup`; esa continuidad la posee la capa de sesiones, no este paquete.
