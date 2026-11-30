# W1.3 · Contención de las tres puertas abiertas

- Commit medido: `e11d33cc13` (más el ajuste de tipos del mismo cambio)
- Nivel: `OBSERVADO_REAL` (Vitest y `tsc -b` de `view`, `spaces`, `mcp-server` en 0).
- Contrato: `docs/scratch/faberloom-daily-work/contracts/W1.3.md`
- Estado: **CLOSED**.

## 1 · Las tres puertas

| Puerta | Antes | Ahora | Prueba |
|---|---|---|---|
| «Convertir en rutina» | Creaba y activaba una rutina | Rechaza antes de escribir, con motivo; no crea ni activa | `view/tests/containment.spec.ts` |
| Nivel «Automático» | Se guardaba sobrescribiendo el mapa | Se guarda con historial (`agentId`, `level`, `at`, `by`); no crea, activa ni pausa rutinas; ningún consumidor lo lee para ejecutar o promover | `containment.spec.ts`, `spaces/tests/spaces.spec.ts` |
| Compartir | Creaba concesiones reales | Denegado en el servidor en modo de usuario único para espacios, flujos, agentes y skills; revocar sigue disponible | `view/tests/share-single-user.spec.ts` |

## 2 · Historial de nivel

`setAgentPermission('agent-1', 'automatico')` sobre un Space con `supervisado` produce:

```text
agentPermissions: { 'agent-1': 'automatico' }
agentPermissionHistory:
  - { agentId: 'agent-1', level: 'supervisado', by: 'compras2@sondelsa.com', at: … }
  - { agentId: 'agent-1', level: 'automatico', by: 'compras2@sondelsa.com', at: … }
```

El campo es un arreglo con valor por defecto `[]`, así que los registros anteriores siguen cargando bajo la misma versión de dominio.

## 3 · Matriz por canal

| Operación | UI/API (vista) | MCP | Resultado |
|---|---|---|---|
| Convertir en rutina | Rechazo con motivo | No expuesta | No se crea nada |
| Declarar automático | Guarda con historial | No expuesta como nivel de agente | No ejecuta ni promueve |
| Compartir espacio/flujo/agente/skill | Rechazo | No expuesta | Sin concesión nueva |
| Revocar concesión | Disponible | No expuesta | Revoca |
| Mutar agente de otro Space con token de Space | — | Rechazo por alcance | Denegado |

## 4 · Pruebas

```text
corepack pnpm exec vitest run \
  packages/faberloom/view/tests/containment.spec.ts \
  packages/faberloom/view/tests/share-single-user.spec.ts \
  packages/faberloom/view/tests/space-sessions.spec.ts \
  packages/faberloom/view/tests/workflows.spec.ts \
  packages/faberloom/view/tests/workspace-board.spec.ts \
  packages/faberloom/spaces/tests/spaces.spec.ts \
  packages/faberloom/mcp-server/tests/containment.spec.ts

Tests  118 passed (118)
```

## 5 · Límites

- El candado visual completo (chip lavanda) pertenece a la superficie de UI que se dibuja en su ola; el servidor ya deniega sin depender de la UI.
- El modo de usuario único es el valor por defecto (`singleUserMode !== false`). Un despliegue con invitados debe declararlo explícitamente; los fixtures de compartir lo hacen.
- «Automático» queda declarado y auditado, pero la promoción real sigue bloqueada por I1-04 en E4.
