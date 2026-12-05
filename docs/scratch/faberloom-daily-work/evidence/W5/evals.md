# Evals · E5

## Comandos y resultados

| Comando | Resultado |
|---|---|
| `corepack pnpm exec vitest run packages/client/ui-faberloom/tests` | 46 archivos, 583 pruebas, 0 fallan |
| `corepack pnpm exec vitest run packages/faberloom/view/tests/donde-quedo-e1.spec.ts packages/faberloom/view/tests/space-archive.spec.ts packages/faberloom/view/tests/propose-gate.spec.ts packages/faberloom/view/tests/email-actions.spec.ts packages/faberloom/view/tests/share-single-user.spec.ts packages/faberloom/routines/tests packages/faberloom/execution/tests/dispatcher.spec.ts packages/faberloom/workflows/tests/workflows.spec.ts packages/faberloom/harness-projection/tests packages/client/ui-faberloom/tests` | 61 archivos, 754 pruebas, 0 fallan |
| `DSH_SNAPSHOT=replay corepack pnpm exec vitest run --config vitest.web.config.ts apps/web/tests/mesa-panel.e2e.ts` | 11/11 |
| `corepack pnpm exec tsc -b tsconfig.host.json` | 0 |
| `corepack pnpm exec tsc -b tsconfig.client.json` | 0 |
| `corepack pnpm exec tsx scripts/verify-client-ui-i18n.ts` | 0; 717 archivos usan copy del diccionario |
| `corepack pnpm exec tsx scripts/faberloom-daily/check-v22.ts` | 0; E1–E5 OK |

## Controles negativos ejecutados

- Editar una rutina activa mantiene `version` y `definition` y crea un borrador con hash.
- `testRoutineDraft` no llama al handler de efecto (el handler lanza si se llama).
- Una corrida sombra no llama al handler de efecto **ni al handler MCP no declarado como efecto**; no escribe `effects` y `countExecutionsAtVersion` sigue en 0.
- Un archivo existente en el destino de restaurar se rechaza y conserva sus bytes.
- Archivar `.faberloom/harness.json` y `../fuera.md` se rechaza.
- Una fila del inventario sin ancla ni motivo falla al cargar.
- Convertir desde el trabajo llama a `createRoutine` y nunca a `activateRoutine`.

## Límites medidos

- `pnpm run test:gui` conserva fallas preexistentes en `ui-theme` y `ui-reference` (corner-shape, elevación, `apply.client`, fixture de carpeta real). No son de este cambio; se confirmaron con los archivos de E5 en stash en la línea base de W4.
- La aprobación visual del CEO no se simula.
