# W0.1 · Inventario de E1 y línea base

- Revisión: `855068aaf65c3275e8b9054717ce86a4ba9efa30`
- Alcance: las superficies que E1 toca (W1.1 a W1.7). No incluye E2 a E7.
- Nivel: C1-L (lectura de código y de historia; no se ejecutó ningún servicio).
- Estado: CLOSED. Revisado en ronda adversarial; ver `reviews/W0.1-review-round-1.md`.
- Gate y aprobación: NINGUNA sobre producto. Es preparación; no habilita capacidades.
- Autor / Revisor / Veredicto: `faberloom-evidence` / `faberloom-reviewer` (ronda 1, sesión separada, mismo modelo) / PASS con límites.
- Fixture: ninguno. No se ejecutó producto, así que no hay fixture que hashear.

## 1 · Qué se midió

El plan cita `7c19c31f` como punto de partida. La HEAD medida es `855068aaf6`, siete commits después, todos documentales o de tooling. Los rangos de historia que W0.1 manda inventariar existen y coinciden con lo declarado:

| Rango | Commits | Verificación |
|---|---:|---|
| `a1c9749` → `830d101` | 8 | `git rev-list --count` = 8 |
| `830d101` → `7c19c31f` | 11 | `git rev-list --count` = 11 |
| `a1c9749` → HEAD | 26 | 8 + 11 + 7 de documentación y tooling |

Ningún commit de los siete posteriores a `7c19c31f` toca `packages/**` ni `apps/**`. El código de producto que se inventaría es el mismo que cita el plan.

## 2 · Lo que O3 y O4 ya cerraron

No se rehace. Se cita, y se vuelve a probar en W1.8 sobre el commit integrado.

| Cerrado | Evidencia | Qué cubre de E1 |
|---|---|---|
| O3-01 censo de vías | `e1/authority-census.md` | Quién puede producir un efecto externo y con qué control |
| O3-02 autoridad, montaje y vías cerradas | `e1/authority-fail-closed.md`, `e1/authority-mounted.md`, `e1/write-denied.md` | Base de W1.1 y W1.5 |
| O3-03 autoenvío y avisos | `e1/no-auto-send.md` | Base de W1.4b |
| O3-05 transición sin reactivar | `e1/transition.md` | Base de W1.2 y W2.3 |
| O3-06 custodia y destinos | `e1/custody.md` | Base de W1.4b |
| Gate O3 (T10-E1, seguridad) | `e1/t10-surfaces.md`, `e1/gate-security-review.md` | Base de W1.1 |
| O4-01 a O4-05 | `e1/accounts.md`, `search-limits.md`, `panel-layout.md`, `hostile-viewer.md`, `attachments.md` | Base de W1.6 |

**Lo que esto no significa.** Que O3 esté `CLOSED` no prueba que la pausa frene entre pasos, que el mínimo para aprobar esté en toda superficie de F01 ni que el contrato por operación exista. El punto de control de O3/O4 lo dice con todas las letras: la pausa, las tres puertas abiertas y el aislamiento de espacios siguen abiertos.

## 3 · Superficies de E1

Cada fila cita archivo y símbolo. `compatible` significa **se lee y encaja**, no «probado en ejecución». `por ajustar` significa que existe y hace de más o de menos. `por construir` significa que no existe. `por verificar` significa que existe algo y todavía no se sabe si cumple.

| # | Superficie | Símbolo | Ancla | Estado | Qué falta | Dueño | Riesgo |
|---:|---|---|---|---|---|---|---|
| 1 | agent-plane | `allowsSubagent` | `packages/faberloom/agent-plane/src/index.ts:116` | por ajustar | Devuelve `true` con lista vacía: `length === 0` autoriza todo. Es la falla abierta que W1.1 cierra | faberloom-mail | A04, A14, A15 |
| 2 | agent-plane | pruebas existentes | `packages/faberloom/agent-plane/tests/agent-plane.spec.ts:109` | compatible | La prueba **codifica** el comportamiento actual (lista vacía = permitido). Cambiarla exige autorización de QA (HAR-V22-08) | faberloom-qa | Cambiar el esperado sin autorización |
| 3 | routines | `pauseRoutine` | `packages/faberloom/routines/src/index.ts:901` | compatible | Persiste `status: 'paused'` y valida dueño | faberloom-learning | — |
| 4 | routines | `runSteps` | `packages/faberloom/routines/src/index.ts:981` | por ajustar | No consulta la pausa entre pasos. Una ejecución ya admitida sigue hasta el final | faberloom-learning | W1.2: la pausa solo frena la admisión |
| 5 | routines | `tick` | `packages/faberloom/routines/src/index.ts:1110` | compatible | Filtra por `status !== 'active'` al admitir (línea 1295). Es la mitad de la barrera | faberloom-learning | — |
| 6 | routines | `classifyInherited` | `packages/faberloom/routines/src/index.ts:518` | compatible | Pausa lo heredado y es idempotente | faberloom-learning | — |
| 7 | view | `setRoutineActive` | `packages/faberloom/view/src/index.ts:10811` | compatible | Pausa y reactiva, y bloquea activar si el agente del espacio está en `propone` | faberloom-mail | Positivo que W1.2 debe conservar |
| 8 | view | `createRoutineFromWork` | `packages/faberloom/view/src/index.ts:7304` | por ajustar | Crea **y activa** en el mismo gesto. Es la puerta abierta de W1.3 | faberloom-mail | F25/crear-desde-trabajo |
| 9 | view | `setAgentPermission` | `packages/faberloom/view/src/index.ts:7410` | por ajustar | Acepta `automatico` y lo persiste sin puerta ni historial | faberloom-mail | W1.3: «Automático» concede hoy |
| 10 | view | `shareSpace` | `packages/faberloom/view/src/index.ts:3209` | por ajustar | Solo valida `readOnly` y propiedad o privilegio (líneas 3210 y 3213); no conoce un modo de usuario único | faberloom-mail | W1.3: compartir en modo de usuario único |
| 11 | view | `revokeShareGrant` | `packages/faberloom/view/src/index.ts:3412` | compatible | Revocar existe y debe seguir disponible | faberloom-mail | — |
| 12 | spaces | `setAgentPermission` | `packages/faberloom/spaces/src/index.ts:523` | por ajustar | Persiste el nivel sin historial ni comprobación de la puerta | faberloom-learning | W1.3 |
| 13 | spaces | modo de usuario único | — | por construir | No hay flag de modo de usuario único en `view` ni en `spaces`; lo único que frena compartir es `readOnly` y la propiedad del espacio | faberloom-learning | W1.3 no tiene dónde engancharse |
| 14 | access | `FaberLoomAccess` | `packages/faberloom/access/src/index.ts:165` | por verificar | Hay concesiones y rechazo; el aislamiento por espacio de W1.5 no está demostrado en esta lectura | faberloom-mail | W1.5 |
| 15 | access | mediador de credenciales | `packages/faberloom/access/src/credentials.ts:78` | compatible | Redacción de secretos ya implementada | faberloom-security | — |
| 16 | board | reglas de severidad | `packages/faberloom/board/src/classify.ts:26` | compatible | Severidad determinista por tipo de artefacto | faberloom-learning | Base de W1.6 |
| 17 | board | deduplicación de ítems | `packages/faberloom/board/src/index.ts:2112` | por verificar | Ya impide dos ítems vivos por identidad; falta probarlo contra M01/M04 | faberloom-learning | W1.6 |
| 18 | board | suspensión por incidente grave | — | por construir | La autonomía suspende por muestra y por tasa (`autonomy/src/index.ts:877`), no por incidente grave de Mesa | faberloom-learning | A12 grave, M11 |
| 19 | effects-mail | adaptador de efecto | `packages/faberloom/effects-mail/src/index.ts:103` | por ajustar | Hay resultado (`CONFIRMADO`, `FALLIDO`, `DESCONOCIDO`) y `ref`; falta renglón de intento previo, desglose por destinatario y agregado persistido | faberloom-mail | CA-10, W1.4b |
| 20 | effects-mwt | `reconcile` | `packages/faberloom/effects-mwt/src/index.ts:411` | compatible | Existe reconciliación y el error pide reconciliar antes de reintentar | faberloom-mail | Base de W1.4b |
| 21 | execution | `reconcile` | `packages/faberloom/execution/src/index.ts:507` | compatible | Reconciliación programada de ejecuciones pendientes | faberloom-learning | Base de W1.4b |
| 22 | connections | catálogo y clasificación | — | por construir | Es alcance de E2; E1 solo necesita que nada cruce | faberloom-mail | W2.1 |
| 23 | session-agent | alcance por espacio | `packages/faberloom/session-agent/**` | por verificar | Hay 7 archivos de prueba; el corte de sesiones viejas de W1.5 no está demostrado | faberloom-learning | W1.5 |
| 24 | handlers | despacho | `packages/faberloom/handlers/**` | por verificar | Es una de las entradas que W1.1 debe hacer pasar por la misma guarda | faberloom-mail | W1.1 |
| 25 | workflows | ejecución | `packages/faberloom/workflows/**` | por verificar | Idem: entrada que no debe autorizar por vacío | faberloom-learning | W1.1 |
| 26 | tool-faberloom | llamada a `allowsSubagent` | `packages/faberloom/tool-faberloom/src/index.ts:1395` | por ajustar | Hereda la falla abierta de #1; es la vía MCP | faberloom-mail | Q06, Q07 |
| 27 | mcp-server | `faberloom_routine_active` | `packages/faberloom/mcp-server/src/tools.ts:3190` | compatible | Activa y pausa llamando a `setRoutineActive` (línea 3202) | faberloom-mail | — |
| 28 | mcp-server | herramientas de rutina | `packages/faberloom/mcp-server/src/tools.ts:2355-3207` | compatible | Listar, ejecutar, leer, crear, actualizar, quitar, activar y visibilidad existen | faberloom-mail | — |
| 29 | agent-runtime | admisión | `packages/faberloom/agent-runtime/**` | por verificar | Es el punto donde W1.2 debe consultar la barrera antes de admitir | faberloom-learning | W1.2 |
| 30 | client/ui-faberloom | cliente | `packages/client/ui-faberloom/src/client/index.ts` (1.229 líneas) | por ajustar | El mínimo de F01 (W1.4a) no está en toda superficie; hay 257 remotos en `view` | faberloom-ui | W1.4a |
| 31 | apps/web | e2e | `apps/web/tests/**` | compatible | Existe carril de pruebas de navegador | faberloom-qa | — |

**Resumen por estado.** compatible 13 · por ajustar 9 · por verificar 6 · por construir 3 · bloqueada 0 · prototipo sin servidor 0. Total 31 filas.

## 4 · Las siete piezas de E1, una por una

| Pieza | Estado real | Ancla | Veredicto |
|---|---|---|---|
| Autoridad que falla cerrada | Falla abierta: lista vacía autoriza | `agent-plane/src/index.ts:116` | W1.1 tiene trabajo real, y la prueba existente hay que cambiarla con autorización |
| Pausa real | Servicio y MCP sí; barrera entre pasos no | `routines/src/index.ts:901` y `:981` | W1.2 no es «ya está»: falta la barrera entre pasos |
| Tres puertas abiertas | Las tres conceden | `view/src/index.ts:7304`, `:7410`, `:3209` | W1.3 es contención, no cosmética |
| Mínimo para aprobar | No verificado en toda superficie | `client/ui-faberloom/src/client/index.ts` | W1.4a es construcción de UI |
| Contrato por operación | Parcial: resultado sí, intento previo no | `effects-mail/src/index.ts:103` | W1.4b agrega intento, destinatario y agregado sobre una base que ya existe |
| Aislamiento de espacios | No demostrado | `access/src/index.ts:165` | W1.5 empieza por prueba, no por refactor |
| Mesa, archivar e incidente | Dedupe existe; archivo de ítems e incidente no | `board/src/index.ts:2112` | W1.6 mezcla verificación y construcción |

## 5 · Controles

**Observación.** Lectura dirigida de 14 paquetes de `packages/faberloom`, `packages/client/ui-faberloom` y `apps/web`, más `git rev-list` sobre los rangos declarados.

**Control positivo.** `setRoutineActive` (`view/src/index.ts:10811`) sí bloquea activar una rutina cuando el agente del espacio está en `propone`. Demuestra que el patrón de puerta ya existe en el producto y que W1.2 puede reusarlo en vez de inventarlo.

**Control negativo.** `allowsSubagent` (`agent-plane/src/index.ts:116`) devuelve `true` con `subagents.length === 0`. Es la prueba de que el inventario no está leyendo nombres: leyó la condición y encontró la falla abierta.

**Segundo negativo.** `createRoutineFromWork` (`view/src/index.ts:7304`) llama a `createRoutine` y después a `activateRoutine`. No es una sospecha: son dos llamadas consecutivas en el mismo método.

**Control de la revisión.** La ronda adversarial encontró tres defectos en la primera versión de este inventario (H-01 a H-03 en `reviews/W0.1-review-round-1.md`). Se corrigieron antes de firmar. Un inventario sin hallazgos del revisor no se acepta como revisado.

## 6 · Limitaciones fuera del alcance

- No se ejecutó ningún servicio ni prueba. El nivel es C1-L, no OBSERVADO_REAL.
- No se midió el aislamiento de espacios ni el corte de sesiones: eso es W1.5 y necesita prueba, no lectura.
- No se revisaron las 156 variantes ni los briefs v3: son E3/E5/E7.
- No se inventarió E2 a E7. El plan lo prohíbe en esta ola.
- No se estimó en horas: el plan prohíbe inventar fechas. La tabla de §3 es la unidad de estimación.
- `board` y `view` tienen 21 y 37 archivos de prueba; no se leyó cada uno. Se citan solo los símbolos que E1 toca.

## 7 · Cierre de W0.1

| Campo | Valor |
|---|---|
| Estado | `CLOSED` |
| Revisión | `reviews/W0.1-review-round-1.md`, ronda 1, veredicto PASS con tres hallazgos corregidos |
| Independencia | Sesión separada con contexto fresco. **No** es independencia de proveedor ni prueba en ejecución; se declara así |
| Firma del revisor | `faberloom-reviewer`, 2026-11-30 |
| Firma del CEO | Alejandro, 2026-11-30, sobre instrucción expresa de firmar la revisión |
| Retroceso | Revertir el commit `baf189e251` (o el que lo suceda). No hay producto ni migración afectados |
| Límite aceptado | El inventario es lectura de código. No sustituye las pruebas de W1.1 a W1.7 |
