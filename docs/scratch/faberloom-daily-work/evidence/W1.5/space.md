# Evidencia — W1.5 — Aislamiento de espacios

- Ola: W1.5 — E1
- Contrato: `contracts/W1.5.md`
- Commit: pendiente de publicar.
- Estado: en revisión.

## 1 — Qué cambió

1. **Procedencia durable de la sesión.** Al resolver su Space por primera vez, la sesión apunta `faberloom/session-scope` con `spaceId` y `agentId`. La proyección `faberloomSessionScope` lo pliega al reabrir y `resolveSpace` la lee **antes** que `cwd`. El primer evento gana: un duplicado o una repetición no mueve la sesión a otro Space.
2. **Cuarentena por procedencia contradictoria.** Si el Space registrado ya no existe, no es legible, o su workspace ya no es el `cwd` de la sesión, la sesión no recibe ámbito, se registra el conflicto y toda tool de producto que lea rutas se deniega. No hay repliegue al Space que hoy ocupa la carpeta.
3. **Consistencia Space-agente.** Un Space cuyo `agentId` apunta a un agente que pertenece a otro Space no compone esa persona, tools ni credencial: la sesión conserva la composición de despliegue y el conflicto queda en el log.
4. **Menciones confinadas al ámbito.** `@Agente` solo enruta si el agente pertenece a un Space legible por la sesión (propio, descendientes o concedido). Un agente de otro Space se ignora; un agente global sin `spaceId` sigue disponible.
5. **Corte de contexto del borrador.** Un `updateDraft` que omite `spaceId` conserva el guardado; antes lo borraba y el borrador caía a la política del propietario. La política de autoenvío se lee por el Space del borrador.

## 2 — Cómo se prueba

- `session-agent/tests/space-scope.spec.ts` (nuevo, 9 pruebas): registra la procedencia una vez; la lee antes que `cwd`; el Space registrado gana sobre otro que reclame la misma carpeta; cuarentena por Space borrado y por carpeta cambiada, con tool denegada; no registra procedencia fuera de todo Space; rechaza un agente de otro Space; enruta la mención del descendiente legible e ignora la de otro Space; filtro puro acepta propio/descendiente/concedido y rechaza al hermano.
- `session-agent/tests/session-agent.spec.ts` (75 pruebas): la composición, el ámbito, los grants y el guard de credenciales siguen verdes con la proyección nueva.
- `spaces/tests/isolation-matrix.spec.ts` (nuevo, 5 pruebas): matriz A1/A2/B1; listar, leer por id, memoria, contexto efectivo y búsqueda solo devuelven lo legible; una lectura ajena no arrastra título, contexto ni memoria.
- `access/tests/space-isolation-v22.spec.ts` (extendida, 8 pruebas): una concesión no cruza a otro Space del mismo dueño, a otro tenant, a otro agente ni a otra acción.
- `connections/tests/context-cut.spec.ts` (nuevo, 4 pruebas): el borrador conserva su Space al actualizarse; un cambio explícito sí lo mueve; la política de A no autoriza un borrador de B; un borrador sin Space usa solo la política del propietario.

## 3 — Corrida

```text
corepack pnpm exec vitest run \
  packages/faberloom/session-agent/tests \
  packages/faberloom/access/tests \
  packages/faberloom/spaces/tests \
  packages/faberloom/connections/tests

Test Files  27 passed (27)
Tests       334 passed (334)
```

Regresión de vecinos (session-agent, access, spaces, connections, context, mcp-server, view, board):

```text
Test Files  1 failed | 106 passed (107)
Tests       1 failed | 1193 passed | 3 skipped (1197)
```

La única falla fue `mcp-server/tests/oauth.spec.ts` con `read ECONNRESET` en una prueba que consulta una revisión publicada; al repetirla sola pasó (19/19). Es una falla de red, no del cambio.

`tsc -b` de session-agent, access, spaces y connections en 0.

## 4 — Matriz A1/A2/B1

| Superficie | A1 | A2 | B1 |
|---|---|---|---|
| `list` | solo A1 | solo A2 | solo B1 |
| `get` de A1 | A1 | denegado | denegado sin título ni contexto |
| `effectiveMemory` | memoria de A1 y su subárbol | — | solo memoria de B1 |
| `effectiveContext` de B1 | — | — | moneda USD; sin `margen` de A1 |
| `find` | solo A1 | solo A2 | solo B1 |
| Concesión de A1 | autoriza A1 | no | no |

## 5 — Límites

- Un solo propietario: el dueño administra todos sus Spaces; el aislamiento es por sesión y por agente, no por persona. La metadata multiusuario sigue siendo la decisión de W1.1.
- La procedencia es por sesión; una concesión no se hereda a una sesión hija.
- Las sesiones anteriores resuelven por `cwd` una vez y registran la procedencia; no hay migración de eventos.
- La cuarentena deniega las tools de producto (rol restringido); no desmonta la sesión ni borra su historial.
- El índice de conocimiento cachea el corpus global del Knowledge Hub, no material de un Space.
- Cobertura medida: `session-agent/src/index.ts` 97,6 % de líneas; lo no cubierto son ramas de credenciales y de `describeSpace` anteriores a esta ola. `connections/src/index.ts` mide 72,8 % con su suite completa por caminos SMTP que no se ejercitan sin servidor. El gate `test:coverage` del repo sigue rojo por esas ramas, igual que en W1.4b; la deuda queda con dueño (`faberloom-qa`).
- `board`, `view` y la Mesa quedan en W1.6.

## 6 — Revisión

- Pendiente: revisión de código y de seguridad independientes. La firma del acta es del CEO; el autor no firma su propio cierre.
