# Revisión independiente · E4

Revisor: `faberloom-reviewer` en otra sesión. Empieza en `NEEDS_WORK`. No edita producto.

## Ronda 1

Veredicto `NEEDS_WORK`. Hallazgos bloqueantes corregidos:

- Autonomía sin llamador de producción ni puerta antes del efecto: se agregó `enforceAutonomy` en `reconcile` y `dispatchOne`, con `ensureUnit`, registro de uso y suspensión.
- Certeza sin versión: la clave pasó a owner+proposal+version; v1 sobrevive a v2.
- `editSize` invertido: una edición grande ahora baja la certeza.
- `promote` evaluaba una ventana distinta: usa `evaluationPeriod({})`.
- A08 sin numerador/denominador/cobertura/período en la vista: se expusieron y se pintan.
- CA-34 sin productor de aviso: `routine-contained` se publica desde el incidente y desde `enforceAutonomy`.
- Aguja invertida e inventada sin registro: gradiente corregido, sin registro no se dibuja y `Tune` queda deshabilitado.
- Atribución mutable: `settledAt` usa el evento de cierre y `setRoutine` rechaza un ítem cerrado.
- Nivel sin rutina/versión: `autonomyLevelOf` los pasa.
- Presupuesto sin entradas y monedas mixtas: se corrigieron, con `CURRENCY_MISMATCH`.
- Muestreo duplicado: `planSample` deduplica por ítem.

## Ronda 2

Veredicto `NEEDS_WORK`. Hallazgos bloqueantes corregidos:

- `enforceAutonomy` usaba el actor del consumidor de efectos: ahora usa al dueño del ítem para `agentPermission`/`setAgentPermission`; no convierte una lectura fallida en `propone`.
- `dispatchOne` no llamaba a `enforceAutonomy`: se agregó.
- El aviso de incidente no ofrecía «Pedir corrección»: se publica `routine-contained` con `itemId`.
- Los remotos de autonomía no exigían gestión del Space: ahora `canManage`.
- El incidente pausaba las rutinas del actor: ahora las del dueño.
- Uso por paso colapsado: `stepId` por ítem y fuente derivada del origen.
- Reversión histórica: el `executionOutcome` actual prevalece.
- A08 no pintaba el período: ahora se pinta.
- «Solo míos» sin filtro: botón con `aria-pressed` y filtro por `ownerId`.

## Ronda 3

Veredicto `NEEDS_WORK` limitado a dos bloqueantes: actor del Space en el barrido automático y `canManage` en los remotos. `canManage` quedó cerrado en `8d29de36`. El actor del Space se cerró en `8f27a85e`: `enforceAutonomy` resuelve el Space y usa a su dueño para el permiso y las rutinas.

## Ronda 4

Veredicto `PASS` sobre el bloqueante restante. `board/tests/a12-enforce.spec.ts` 2/2: un Space real de `OWNER_A` con un ítem de `OWNER_A2` (miembro) deja el permiso en `propone` y pausa la rutina de `OWNER_A`.

## Cierre

La revisión final es `PASS` sobre los bloqueantes planteados. Un `skip`, un timeout o una prueba no ejecutada no cuentan como `PASS`. La aprobación visual del CEO sobre la aguja, el costo y «Pedir corrección» es la puerta humana externa.
