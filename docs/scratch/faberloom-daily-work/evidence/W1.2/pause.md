# W1.2 · Pausa real y reactivación con puerta

- Commit medido: `3f1d663a15`
- Nivel: `OBSERVADO_REAL` (Vitest sobre el árbol; `tsc -b` de `routines`, `view`, `mcp-server` en 0).
- Contrato: `docs/scratch/faberloom-daily-work/contracts/W1.2.md`
- Estado: **CLOSED**.

## 1 · Cambio

- `runSteps` relee el estado de la rutina antes de admitir cada paso. Si no está activa, deja la ejecución en `waiting` con `reason: PAUSED`, sin `waitingFor`, y no avanza.
- `tick` no reanuda una ejecución cuya rutina no está activa.
- `resumeRoutine` exige `version`, `cause`, `correction` y `authority` igual al dueño; reanuda las ejecuciones aparcadas entre pasos y respeta las que esperan su propio evento.
- La vista rechaza `setRoutineActive(true)` sobre una rutina pausada y expone `resumeRoutine` con la misma puerta de «Propone».
- MCP expone `faberloom_routine_pause` y `faberloom_routine_resume`; `faberloom_routine_active` sigue pasando por la vista y no puede saltar la puerta.

## 2 · Los cuatro casos de la barrera

| Caso | Observado |
|---|---|
| Antes de admitir | `startExecution` rechaza con `not active`; no se crea ejecución |
| Entre pasos | La pausa ocurre dentro del paso 1; el paso 1 queda `completed`, el paso 2 `pending`, la ejecución `waiting`/`PAUSED`, sin `waitingFor` |
| En espera | `tick` con el evento correcto devuelve `resumed: []`; la ejecución sigue `waiting` y el paso 2 `waiting` |
| Tras reinicio | La rutina vuelve `paused` desde el mismo pool; `startExecution` sigue rechazando |

## 3 · Reactivación

- Sin causa → `RESUME_CAUSE_REQUIRED`.
- Con versión vieja → `RESUME_VERSION_MISMATCH`.
- Con otra autoridad → `RESUME_AUTHORITY_MISMATCH`.
- Con versión, causa, corrección y autoridad correctas → la rutina vuelve `active` y la ejecución aparcada termina; la ejecución en espera sigue esperando su evento y luego completa con `tick`.
- La vista no deja reactivar una pausada por el control simple (`usá reanudar`); la prueba de MCP verifica que el transporte propaga ese rechazo.

## 4 · Pruebas

```text
corepack pnpm exec vitest run \
  packages/faberloom/routines/tests/pause-barrier.spec.ts \
  packages/faberloom/routines/tests/routines.spec.ts \
  packages/faberloom/view/tests/pause-gate.spec.ts \
  packages/faberloom/view/tests/agent-permissions.spec.ts \
  packages/faberloom/mcp-server/tests/pause.spec.ts

Test Files  5 passed (5)
Tests       43 passed (43)
```

## 5 · Límites

- No se agregó un estado `paused` a `ExecutionStatus`: se usa `waiting` con `reason: PAUSED` para no cambiar el formato persistido. La consecuencia es que una ejecución aparcada comparte el estado `waiting` con una que espera evento; se distinguen por `reason` y `waitingFor`.
- La pausa no interrumpe un handler ya en curso: detiene el paso siguiente. Es la semántica de la ola.
- La captura visual de «en pausa» y «reactivar» queda para la ola de UI que dibuja la superficie; el servidor y el transporte ya se comportan igual.
