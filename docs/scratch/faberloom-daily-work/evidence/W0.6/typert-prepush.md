# Evidencia · W0.6 · frescura de Typert en el pre-push

Contrato: W0.6 · `2026-11-30` · Alcance: `lefthook.yml` y `.agents/skills/dsh-pre-push-checks/SKILL.md`. No se tocó producto. Nivel: `C1-E` para el comando ejecutado en esta máquina.

## 1 · Qué se probó

El pre-push anterior ejecutaba `tsc -b tsconfig.host.json tsconfig.client.json` sin la fase Host de tsdown. Esa fase es la que genera `lib/typert.remote-client.d.ts`; sin ella, un `@Remote` nuevo en el Host y una llamada nueva en el cliente producen `TS2339` sobre un artefacto viejo. El pre-push nuevo ejecuta `corepack pnpm run typecheck`, que completa la fase Host y regenera los contratos antes del typecheck del cliente.

## 2 · Reproducción del fallo viejo

Se partió del artefacto correcto y se quitaron las dos líneas de `spaceAutonomy` de `packages/faberloom/view/lib/typert.remote-client.d.ts`, que es exactamente el estado que deja un `lib/` anterior al `@Remote`.

```text
node --max-old-space-size=4096 ./node_modules/typescript/bin/tsc -b --force tsconfig.host.json tsconfig.client.json
packages/client/ui-faberloom/src/client/index.ts(888,46): error TS2339:
Property 'spaceAutonomy' does not exist on type 'TypertRemoteNamespace$66616265726c6f6f6d56696577'.
exit=2
```

Se usó `--force` porque `tsc -b` no revalida un proyecto de cliente que su tsbuildinfo considera al día cuando solo cambió una declaración generada. El fallo real ocurrió con un cambio de fuente del cliente, que es el caso que el hook debe cubrir; `--force` reproduce ese cliente limpio sin editar producto.

## 3 · Resultado del comando nuevo

```text
corepack pnpm run typecheck
exit=0
segundos=44,4
spaceAutonomy en typert.remote-client.d.ts: 2 ocurrencias
```

El comando regeneró el artefacto y el typecheck del cliente pasó sin intervención manual. La medición es en esta máquina, con `tsbuildinfo` tibio; no se declara un tiempo de build frío.

Ejecución del hook completo, con el mismo comando que dispara el pre-push:

```text
lefthook run pre-push --force
typecheck (33.81 seconds)
exit=0
```

La corrida manual anterior había medido 44,4 s con la caché en otro estado. Las dos pasan y regeneran el artefacto; el presupuesto que importa es que el hook completo queda por debajo del minuto en caliente.

## 4 · Límites

- La prueba demuestra el caso de un `@Remote` nuevo con artefacto viejo; no recorre todos los paquetes con Remote.
- El tiempo de 44,4 s corresponde a esta corrida; el presupuesto del hook se acepta por Alejandro y no se convierte en umbral de CI.
- No se commiteó ningún `lib/`; los artefactos siguen siendo salida de build, no fuente.
- El hook sigue siendo un checkpoint local acotado: no corre tests, snapshots, documentación ni el build web.

## 5 · Repetir

```sh
# 1. guardar el artefacto correcto
cp packages/faberloom/view/lib/typert.remote-client.d.ts /tmp/typert.good.d.ts
# 2. quitar una propiedad de un @Remote del artefacto (simular lib viejo)
# 3. comprobar que el atajo viejo falla
node --max-old-space-size=4096 ./node_modules/typescript/bin/tsc -b --force tsconfig.host.json tsconfig.client.json
# 4. comprobar que el comando del hook regenera y pasa
corepack pnpm run typecheck
```
