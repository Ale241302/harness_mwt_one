# W1.1 · Autoridad que falla cerrada

- Commit medido: `105a85d19d` (el código de la ola; la evidencia se agrega después sobre ese árbol)
- Nivel: `OBSERVADO_REAL` para las pruebas unitarias ejecutadas en el árbol; `C1-L` para la lectura de canales no ejercitados.
- Contrato: `docs/scratch/faberloom-daily-work/contracts/W1.1.md`
- Estado: **CLOSED, sin límites abiertos**. Las dos decisiones de producto (sesión del dueño y Space como unidad de administración) quedan resueltas; los dos requisitos técnicos (metadata fuerte y superficie de datos) los cerró W1.5.

## 1 · Qué cambió

- `subagentGranted` es la regla única: lista vacía no autoriza; el destino debe estar listado, existir, estar activo y compartir el Space del llamador cuando el llamador tiene Space.
- `allowsSubagent` responde solo la pregunta de lista; las rutas runtime pasan el destino resuelto.
- `faberloom_spaces_ask` y `faberloom_spaces_followup` resuelven el agente destino antes de leer su contexto y deniegan si no pueden verificar el Space del llamador.
- Las tools de acción (`agents_delegate`, `_execute_tool`, `_run_subagent`, `_update`, `_duplicate`, `_deactivate`) confinan al llamador a su Space; un agente de Space no cambia campos de autoridad ni crea agentes con autoridad o en otro Space.
- `faberloom_spaces_update` no reasigna el agente responsable de otro Space ni acepta un agente que pertenece a otro Space; tampoco edita contenido (`title`, `context`, `sources`, `parentId`, `members`, `excluded`) de otro Space desde una sesión de Space.
- `faberloom_agents_duplicate` no escribe en otro Space: la copia queda en el Space del llamador.
- La consulta resuelve el Space del llamador aunque su agente sea detached (sembrado o global asignado al Space); no basta con que el destino esté en su lista.
- `spaces_ask` no sustituye el agente responsable de un Space que ya lo tiene.
- `resolveCallerAgentId` exige un único workspace (o el más profundo) y un único Space; normaliza separador final y mayúsculas en Windows.
- Un token MCP confinado a un Space solo muta agentes de ese Space.
- `delegate` deniega un enlace cuyo destino fue eliminado en vez de lanzar.

## 2 · Matriz actor × operación × canal

| Actor | Operación | Canal | Resultado observado |
|---|---|---|---|
| Agente del Space A | Consultarse a sí mismo | Tool / UI / API | Permitido (control positivo local) |
| Agente del Space A | Consultar un agente del Space A listado | Tool / UI / API | Permitido |
| Agente del Space A | Consultar un agente del Space A no listado | Tool / UI / API | `no tiene permitido consultar` |
| Agente del Space A | Consultar un agente del Space B | Tool / UI / API | `no puede actuar sobre un agente de otro espacio` / `no tiene permitido consultar` |
| Agente del Space A | Consultar un agente inactivo | Tool | `el agente destino está inactivo` |
| Sesión sin `cwd` o con `cwd` fuera de un área | Consultar cualquier agente | Tool / flujo / rutina | `no se pudo verificar el espacio del llamador` |
| Despliegue con Spaces y sin plano | Consultar | Tool | `no se pudo verificar la autoridad del llamador` |
| Agente del Space A | Mutar un agente del Space B | Tool | `no puede actuar sobre un agente de otro espacio` |
| Agente del Space A | Reasignar el responsable del Space B | Tool | `no puede modificar otro espacio` |
| Agente del Space A | Asignar al Space A un agente del Space B | Tool | `el agente indicado pertenece a otro espacio` |
| Agente del Space A | Crear un agente en B o con `webAccess`/`tools`/`policy` | Tool | `no puede crear agentes en otro espacio` / `no crea agentes con autoridad` |
| Agente detached asignado al Space A | Consultar un agente del Space B | Tool | `no tiene permitido consultar` |
| Agente de Space | Sustituir el responsable de un Space que ya lo tiene | Tool | `no se puede sustituir el agente responsable` |
| Agente del Space A | Duplicar un agente del Space A hacia el Space B | Tool | `no puede duplicar en otro espacio` |
| Agente del Space A | Editar título, contexto o padre del Space B | Tool | `no puede modificar otro espacio` |
| Agente de Space | Cambiar `tools`/`webAccess`/`mcp`/`subagents`/`policy` | Tool | `no cambia la autoridad de un agente` |
| Token MCP del Space A | Desactivar un agente del Space B | MCP | `the token is scoped to another Space` |
| Personal (sin Space) | Mutar un agente detached propio o global | Tool | Permitido |

MCP no expone `spaces_ask`; expone mutaciones de agentes, cubiertas por el alcance del token. Las rutinas y flujos llegan a `spaces_ask` desde el prompt del paso (`handlers/src/index.ts:210`), por la misma guarda.

## 3 · Pruebas ejecutadas

```text
corepack pnpm exec vitest run \
  packages/faberloom/tool-faberloom/tests packages/faberloom/agents/tests \
  packages/faberloom/mcp-server/tests packages/faberloom/view/tests/containment.spec.ts \
  packages/faberloom/view/tests/share-single-user.spec.ts packages/faberloom/view/tests/pause-gate.spec.ts \
  packages/faberloom/view/tests/agent-permissions.spec.ts packages/faberloom/spaces/tests \
  packages/faberloom/access/tests/space-isolation-v22.spec.ts packages/faberloom/agent-plane/tests

Tests  408 passed (408)
```

Foco de la ola: `agent-plane` (autoridad), `deny-v22`, `spaces-ask`, `agents.spec` y `space-isolation-v22`. `tsc -b` de `agent-plane`, `agents`, `tool-faberloom`, `access` y `mcp-server` terminó con código 0.

## 4 · Controles negativos

- Lista vacía: `agent-plane.spec.ts` espera `false`; la prueba nueva de lista vacía falla si se revierte.
- Destino de otro Space: `deny-v22` y `subagent-authority` fallan si se revierte la comparación de Space.
- Falta de identidad: `spaces-ask` espera la denegación; antes de la corrección la consulta arrancaba.
- Fuga de metadatos: el rechazo no contiene `Destino confidencial`.
- Consulta continuable revocada: `followup` revalida antes de enviar; sin identidad o con destino inactivo no llama a `sendMessage`.
- Agente inactivo como padre: `executeTool`, `runTemporarySubagent` y `delegate` deniegan.
- Enlace colgante: `delegate` devuelve `SUBAGENT_NOT_FOUND`.

## 5 · Decisiones de alcance y requisitos de multi-usuario

- **D-E1-1 · Despliegue de un solo dueño.** La sesión web del dueño y un token MCP sin Space son la autoridad del dueño. Un cliente externo recibe un token con Space; el modelo de tokens ya separa el proposal-only con Space del owner-wide. No hay clientes externos con token sin Space en este despliegue.
- **D-E1-2 · El Space es la unidad de administración.** Un agente puede desactivar, duplicar, ejecutar herramientas y editar `name`/`responsibility`/`skills`/`lessons` de un hermano de su mismo Space; la duplicación dentro del Space copia la credencial. Los campos de autoridad siguen siendo del dueño. Está fijado por `deny-v22` («allows same-Space administration»).
- **Superficie de datos cerrada.** `context_*`, `spaces_remember`, `spaces_attach_file`, `spaces_archive`, `spaces_create { parentId }` y `spaces_update { parentId }` respetan el binding del llamador; probado en `space-data-guard.spec.ts`. Un agente de Space no escribe, archiva, importa, exporta ni hereda datos de otro Space.
- **R-MU-1 · Requisito de multi-usuario.** Antes de habilitar un segundo usuario o un cliente externo con token sin Space, W1.5 debe persistir `spaceId`/`agentId` en la metadata de la sesión, validarla al crearla y cerrar la lectura de listados entre Spaces (`spaces_list`, `spaces_find`, `spaces_memory_list`). En el despliegue de un solo dueño, la frontera de confianza es la sesión del dueño.
- **Catálogo generado.** `api-catalog.ts` se sincronizó a mano porque `gen-cordis-api` falla por 30 violaciones de tipos ajenas. La deuda queda con dueño del catálogo.
- **Presupuesto y modelo del subagente temporal.** `spent` y `primary` siguen viniendo del llamador; es E4 (costo y autonomía), no autoridad de delegación.
- **Consistencia legada.** Un registro antiguo que apunte el `agentId` de un Space a un agente de otro Space permitiría la autoconsulta con el Space del registro. El tool ya impide crear la inconsistencia; la aserción queda en W1.5.


## 6 · Revisión independiente

- Revisor de código: `NEEDS_WORK` en la primera ronda (H-1 a H-7); segunda ronda sobre `dc3a386d6d` con R-1 a R-6. Se corrigieron R-1 (alcance por Space, no igualdad), R-2 (pruebas de padre inactivo, enlace colgante y `canonicalPath`), R-3 (negativos de `followup`), R-4 (subdirectorio y ambigüedad) y R-5/R-6 se registran como límites.
- Auditoría de seguridad: `NEEDS_WORK` en las rondas 1-4 (F1-F13, R1-R6, W-1-W-6, N-1, L-2), con hallazgos reales corregidos en cada ronda. La quinta ronda sobre `10ff6e33f3` da **PASS** en autoridad de delegación: «W1.1 cumple su objetivo observable». Los cuatro puntos aceptados quedan resueltos: la sesión del dueño y el Space como unidad de administración son decisiones de producto registradas; la metadata fuerte y la superficie de datos las cerró W1.5. Firma del acta: CEO (Álvaro), 30-nov-2026, por instrucción expresa.
