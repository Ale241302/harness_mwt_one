# Evals · E5

## Comandos y resultados

| Comando | Resultado |
|---|---|
| `corepack pnpm exec vitest run packages/client/ui-faberloom/tests` | 46 archivos, 583 pruebas, 0 fallan |
| `corepack pnpm exec vitest run packages/client/ui-faberloom/tests packages/faberloom/view/tests packages/faberloom/routines/tests packages/faberloom/execution/tests/liveness.spec.ts packages/faberloom/execution/tests/dispatcher.spec.ts packages/faberloom/workflows/tests packages/faberloom/harness-projection/tests` | 120 archivos, 1323 pasan, 3 omitidas de plataforma, 0 fallan |
| `DSH_SNAPSHOT=replay corepack pnpm exec vitest run --config vitest.web.config.ts apps/web/tests/mesa-panel.e2e.ts` | 11/11 |
| `corepack pnpm exec tsc -b tsconfig.host.json` | 0 |
| `corepack pnpm exec tsc -b tsconfig.client.json` | 0 |
| `corepack pnpm exec tsx scripts/verify-client-ui-i18n.ts` | 0; 717 archivos usan copy del diccionario |
| `corepack pnpm exec tsx scripts/faberloom-daily/check-v22.ts` | 0; E1–E5 OK y toda prueba declarada existe |

## Controles negativos ejecutados

- Editar una rutina activa mantiene `version` y `definition` y crea un borrador con hash.
- `testRoutineDraft` no llama al handler de efecto (el handler lanza si se llama).
- Una corrida sombra no llama al handler de efecto **ni al handler MCP no declarado como efecto**; no escribe `effects`, `countExecutionsAtVersion` sigue en 0 y `health().runs` tampoco se mueve.
- Un archivo existente en el destino de restaurar se rechaza y conserva sus bytes.
- Archivar `.faberloom/harness.json`, `.FABERLOOM/harness.json` y `../fuera.md` se rechaza.
- Una fila del inventario sin ancla ni motivo falla al cargar; las 239 filas se comparan con el CSV V1 por id y orden.
- Convertir desde el trabajo llama a `createRoutine` y nunca a `activateRoutine`; el correo tampoco activa.

## Límites medidos

- `pnpm run test:gui` conserva fallas preexistentes en `ui-theme` y `ui-reference` (corner-shape, elevación, `apply.client`, fixture de carpeta real). No son de este cambio.
- `pnpm run verify-cordis-catalog` queda rojo por 114 tipos sin página de enlace en el catálogo Cordis, deuda previa al cambio; las cinco violaciones de JSDoc que el commit había agregado se corrigieron. No se regeneró `api-catalog.ts` porque el generador se detiene en esa deuda previa.
- La aprobación visual del CEO no se simula.
