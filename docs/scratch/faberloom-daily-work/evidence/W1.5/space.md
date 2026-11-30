# Evidencia — W1.5 — Aislamiento de espacios

- Ola: W1.5 — E1
- Contrato: `contracts/W1.5.md`
- Estado: **CLOSED**.

## 1 — Qué cambió

1. **Procedencia durable de la sesión.** Al resolver su Space por primera vez, la sesión apunta `faberloom/session-scope` con `spaceId` y `agentId`. La proyección `faberloomSessionScope` lo pliega al reabrir y `resolveSpace` la lee **antes** que `cwd`. El primer evento gana: una repetición no mueve la sesión a otro Space. El evento está en el vocabulario persistente generado (`known-event-types.ts`, catálogo y esquema), con su acta en `docs/persistence-changes/2026-11-30-session-scope-event.md`.
2. **Cuarentena por procedencia contradictoria.** Si el Space registrado ya no existe, no es legible, o su workspace ya no es el `cwd`, la sesión no recibe ámbito, se borra la caché y un listener de servicio `tools/pre-execute` **deniega toda tool** de esa sesión, con cualquier rol. No hay repliegue al Space que hoy ocupa la carpeta.
3. **Consistencia Space-agente.** Un Space cuyo `agentId` apunta a un agente que pertenece a otro Space no compone esa persona, tools ni credencial; la sesión conserva la composición de despliegue y el conflicto se registra.
4. **Menciones confinadas al ámbito.** `@Agente` solo enruta si el agente pertenece a un Space legible por la sesión (propio, descendientes o concedido). Un agente de otro Space se ignora; un agente global sin `spaceId` sigue disponible.
5. **Lectura de Spaces acotada por sesión.** `readableSpaceIds(agent)` expone el conjunto legible; las tools `spaces_get`, `effective_context`, `list_files`, `read_file`, `reference`, `memory_list` y `remember` exigen que el id esté en el conjunto; `spaces_list`, `find` y `memory_list` sin id filtran por él. Una sesión fuera de todo Space conserva la superficie del propietario; una lectura de ámbito fallida devuelve conjunto vacío y cierra el dato.
6. **Borrador con Space.** Un borrador creado por el agente se estampa con `spaceIdFor(agent)`; un `updateDraft` que omite `spaceId` lo conserva (antes lo borraba y caía a la política del propietario).

## 2 — Corridas

```text
corepack pnpm exec vitest run \
  packages/faberloom/session-agent/tests \
  packages/faberloom/tool-faberloom/tests \
  packages/faberloom/spaces/tests \
  packages/faberloom/access/tests \
  packages/faberloom/connections/tests \
  packages/session/session-persistence/tests

Test Files  53 passed (53)
Tests       611 passed (611)
```

- `session-agent/tests`: 8 archivos, 145 pruebas (19 en `space-scope.spec.ts`).
- `access/tests/space-isolation-v22.spec.ts`: 7 pruebas.
- `spaces/tests/isolation-matrix.spec.ts`: 5 pruebas.
- `connections/tests/context-cut.spec.ts`: 4 pruebas.
- `tool-faberloom/tests/spaces-read-isolation.spec.ts`: 13 pruebas; `context-tools.spec.ts`: 8; `draft-tools.spec.ts`: 33; `deny-v22.spec.ts`: incluye mover bajo padre ajeno y crear agente ajeno sin agente responsable.
- `tsc -b` de session-agent, tool-faberloom, spaces, access y connections en 0.
- `verify-persistence-catalog` y `verify-persistence-changes`: 63 raíces contra 6 registros; el evento nuevo está declarado y el catálogo al día.
- La corrida completa se repitió dos veces con el mismo resultado.

Regresión de vecinos (session-agent, access, spaces, connections, context, mcp-server, view, board) medida antes de esta ronda: 1193 verdes y una falla de red en `mcp-server/tests/oauth.spec.ts` (`ECONNRESET`) que pasó al repetirla sola. No se repite aquí para no narrar una cifra no reproducible; la corrida de arriba es la del cambio.

## 3 — Cómo se prueba

- `space-scope.spec.ts`: registra la procedencia una vez; la lee antes que `cwd`; el Space registrado gana sobre otro que reclame la carpeta, aunque el otro aparezca primero en la lista; cuarentena por Space borrado y por carpeta cambiada; **la tool se deniega por el pipeline `tools/pre-execute`** y una sana pasa; una composición fallida se deniega también por el pipeline y una carpeta registrada sin Space conserva la superficie del propietario; una concesión de lectura entra en el conjunto legible pero no en el escribible; no registra procedencia fuera de todo Space; rechaza un agente de otro Space; mención del descendiente legible y del Space concedido enrutadas, la de otro Space ignorada; **el validador de persistencia acepta el log escrito** y sigue rechazando un tipo desconocido; el fold conserva el primer evento.
- `spaces-read-isolation.spec.ts`: las cuatro tools por id rechazan otro Space; lista, búsqueda y memoria sin id filtran (una entrada sin Space sigue visible); la sesión fuera de Space conserva la superficie del propietario; un ámbito vacío cierra la lectura; archivar, actualizar, adjuntar y recordar se deniegan sin depender del binding por `cwd`; **una concesión de lectura autoriza leer pero no escribir**; la memoria sin Space, una enseñanza global, la membresía y un Space raíz no se escriben desde una sesión ligada; un build mixto sin ámbito de escritura deniega; el catálogo de agentes se filtra y sus tools por id se deniegan; crear un agente global se deniega; instalar un harness, una skill global o un MCP se deniega; teachings y retrieve filtran y revocan por Space; borrar memoria de otro Space se deniega.
- `deny-v22.spec.ts`: mover un Space bajo un padre ajeno y crear un agente en un Space ajeno se deniegan aunque el Space del llamador no tenga agente responsable.
- `context-tools.spec.ts`: un contexto curado de otro Space no se lista, no se crea, no se actualiza y no se exporta; exportar sin Space desde una sesión ligada exige elegir uno legible; una concesión de lectura permite listar y exportar pero no crear, actualizar ni borrar; el contexto personal no se escribe desde una sesión de Space.
- `isolation-matrix.spec.ts`: matriz A1/A2/B1 sobre el servicio real (listar, leer por id, memoria, contexto, búsqueda), incluido A2 contra A1.
- `space-isolation-v22.spec.ts`: la concesión no cruza a otro Space del mismo dueño, a otro tenant, a otro agente ni a otra acción.
- `context-cut.spec.ts`: el borrador conserva su Space al actualizarse; un cambio explícito lo mueve; la política de A no autoriza un borrador de B; un borrador sin Space usa solo la política del propietario.
- `draft-tools.spec.ts`: la tool estampa el Space de la sesión, no lo inventa fuera de un Space, y leer o actualizar un borrador de otro Space se deniega.

## 4 — Matriz A1/A2/B1

| Superficie | A1 | A2 | B1 |
|---|---|---|---|
| `list` | solo A1 | solo A2 | solo B1 |
| `get` de A1 | A1 | denegado | denegado sin título ni contexto |
| `effectiveMemory` | memoria de A1 y su subárbol | — | solo memoria de B1 |
| `effectiveContext` de B1 | — | — | moneda USD; sin `margen` de A1 |
| `find` | solo A1 | solo A2 | solo B1 |
| Concesión de A1 | autoriza A1 | no | no |
| Herramienta por id desde una sesión de A | A1 | denegado | denegado |

## 5 — Límites

- Un solo propietario: la sesión es la frontera de confianza. La metadata multiusuario por persona sigue fuera de alcance; un segundo usuario exige sesiones propias y tokens con Space.
- La procedencia es por sesión y no se hereda a una sesión hija; una concesión de lectura vale para la sesión.
- Las sesiones anteriores resuelven por `cwd` una vez y registran la procedencia; no hay migración de eventos.
- La cuarentena deniega tools; no desmonta la sesión ni borra su historial.
- Una mención a un agente **global** (sin `spaceId`) de otro propietario no se distingue por dueño; en el despliegue de un solo dueño es inalcanzable.
- El índice de conocimiento cachea el corpus global del Knowledge Hub, no material de un Space; se invalida al reiniciar.
- `DurableOperationStore` y la deuda de cobertura de W1.4b no cambian aquí.
- Cobertura medida: `session-agent/src/index.ts` 97,6 % de líneas; lo no cubierto son ramas de credenciales y `describeSpace` anteriores a esta ola. `connections/src/index.ts` mide 72,8 % con su suite completa por caminos SMTP sin servidor. `test:coverage` sigue rojo por esas ramas; deuda con dueño (`faberloom-qa`).
- Un Space padre no edita por tool el agente de un hijo: `requireActingAgent` acepta el agente del Space exacto de la sesión, no el de un descendiente. Es fail-closed.
- Crear un agente en el propio Space cuando ese Space no tiene agente no aplica el chequeo de autoridad (`tools`, `webAccess`, política), como declara D-W1.5-3 para el camino sin agente.
- El mensaje de `agents_delegate`/`execute_tool` sobre un agente global dice que "se modifica" aunque solo lo usa; es redacción.
- `board`, `view` y la Mesa quedan en W1.6.

## 6 — Revisión

- Primera ronda: `NEEDS_WORK` de código y de seguridad. Bloqueos: el evento no estaba en el vocabulario persistente (el log no reabría); la cuarentena no tenía guardia desplegada; las tools que leen Spaces por id no consultaban el ámbito de sesión; el borrador del agente no llevaba Space.
- Corregido en esta ronda: catálogo y acta de persistencia con prueba de reapertura real; guardia de servicio independiente del rol y del `install`, probada por `tools/pre-execute`; `readableSpaceIds` y `spaceIdFor` aplicados a las tools y al borrador; errores de `spaces.get` registrados; `spaceId` vacío tratado como ausencia; agente global con prueba; README y Agent Note.
- Segunda ronda: `NEEDS_WORK` de seguridad. Bloqueos: un fallo de composición dejaba la sesión con la superficie del propietario; las tools de contexto curado y de teachings no consultaban el ámbito; `spaces_forget`; archivar/actualizar/adjuntar dependían del binding por `cwd`; los borradores por id no comprobaban su Space; el ámbito se re-derivaba por `cwd`. Corregido: `readableSpaceIds` devuelve conjunto vacío cuando la carpeta es workspace y la sesión aún no resolvió, la composición falló o la lectura del ámbito falló, y `denyForeignRead` también cierra; el conjunto sale de los registros de Space, no del texto recortado por `maxScopeSpaces`; las tools de contexto, teachings, revoke, forget, archivar, actualizar, adjuntar y previsualizar exigen el ámbito; los borradores por id lo comprueban; `readSpaceScope` recibe el Space vinculado; una entrada de memoria sin Space sigue visible; el fold ignora un `spaceId` vacío. Pruebas nuevas en las tres suites y mención de un Space concedido.
- Tercera ronda: `NEEDS_WORK` por una escalada: una concesión de lectura autorizaba escrituras (contexto curado, memoria, metadatos, borradores) y, con composición fallida, el guard de archivos no cortaba. Corregido: `writableSpaceIds` separa el subárbol propio de las concesiones y las mutaciones usan `requireSpaceWrite` (contexto, memoria, teachings, revoke, archivar, actualizar, adjuntar, crear bajo padre y borradores); el guard de servicio deniega también ante `scopeFailed`; una carpeta registrada sin Space se marca como resuelta fuera de todo Space y conserva la superficie del propietario; el contexto personal no se escribe desde una sesión de Space; el fold valida el tipo del `spaceId`; la mención tolera un fallo de storage. Workflows y rutinas quedan declarados como deuda de acotación por Space.
- Cuarta ronda: `NEEDS_WORK` por dos escrituras con el mismo patrón: mover un Space propio bajo un Space ajeno conocido y crear un agente con herramientas dentro de un Space ajeno cuando el Space del llamador no tiene agente. Corregido: `requireSpaceWrite` sobre el `parentId` de `spaces_update` y sobre el `spaceId` de `agents_create` (que además valida que el Space exista), y el contexto se niega a crear mientras el Space de la sesión no esté resuelto. Pruebas nuevas en `deny-v22.spec.ts` y `context-tools.spec.ts`.
- Quinta ronda: `NEEDS_WORK` de código y de seguridad. Código: el movimiento de Space bajo un padre ajeno (ya corregido en `0a963681fb`) y la asimetría de escrituras owner-wide. Seguridad: el catálogo de agentes sin ámbito (`agents_list`, `resolve_model`, `record_outcome`, `evidence`) y el borrador personal escribible desde una sesión de Space. Corregido: la memoria sin Space, una enseñanza global, la membresía y un Space raíz solo se escriben desde la sesión del dueño; un build mixto sin `writableSpaceIds` niega las escrituras de una sesión ligada; la sesión resuelta fuera de todo Space conserva la superficie del propietario; `agents_list` filtra por el ámbito, `resolve_model`/`evidence` exigen lectura del Space del agente y `record_outcome` exige escritura, `evidence` sin id y `agents_create` sin Space exigen al dueño; un borrador sin Space se lee pero solo el dueño lo escribe. Pruebas nuevas en `spaces-read-isolation.spec.ts`, `draft-tools.spec.ts` y `deny-v22.spec.ts`.
- Sexta ronda: `NEEDS_WORK` de código y de seguridad. Código: las tools de operador seguían abiertas a una sesión de Space (`harness_install` copiaba el harness de otro Space al home global y `mcp_add` ejecutaba programas; skills globales y modelos). Seguridad: el borrador personal se escribía desde un Space. Corregido: `harness_install` exige al dueño y confina el origen al workspace de la sesión; `skill_install` global, `mcp_add/remove/install` y `models_register` exigen al dueño; el catálogo de agentes ya filtraba; un borrador sin Space solo lo escribe el dueño. Pruebas nuevas.
- Séptima ronda: `NEEDS_WORK` de código por la escritura del catálogo de agentes (`agents_update`/`deactivate`/`duplicate` sobre un agente global o duplicando en otro Space). Corregido: `requireAgentWrite` en las tres, destino de la copia validado, `requireActingAgent` resuelve el Space de la sesión con `spaceIdFor` cuando no hay agente responsable; `mcp_list` y `models_sync_pool` exigen al dueño; `skill_install` comprueba el workspace antes de sondear la ruta. Seguridad mantuvo `PASS` y señaló una regresión Baja en el build mixto del borrador personal. Corregido con la comprobación por `readableSpaceIds` y una prueba.
- Cierre: `PASS` de código y de seguridad. El acta acepta los límites de §5 y las precisiones siguientes: un Space padre no edita por tool el agente de un hijo (fail-closed); crear un agente en el propio Space sin agente no aplica el chequeo de autoridad, como declara D-W1.5-3; el mensaje de `agents_delegate`/`execute_tool` sobre un global dice "se modifica" aunque no modifica. La firma es del CEO.
