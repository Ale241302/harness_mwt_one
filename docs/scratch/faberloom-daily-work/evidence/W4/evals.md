# Evals E4 · Autonomía medida

## Capacidad

| Eval | Criterio observable | Comando | Umbral |
|---|---|---|---|
| A08 | Resultados por rutina y versión con numerador, denominador, cobertura y período; eventos repetidos no duplican corridas; 9 no promueve, 7/10 es elegible, 6/10 no; otra rutina/versión/empresa no aporta | `corepack pnpm exec vitest run packages/faberloom/autonomy/tests/a08-outcomes.spec.ts packages/faberloom/board/tests/a08-outcome-port.spec.ts` | pass^1 = 100 % |
| A16 | Dos espacios no se suman; repetir la lectura no añade uso; costo ausente es «no disponible» o «parcial»; «sin límite» y «costo no disponible» son distintos; límite evaluado en dispatcher, inbound, manual y sombra | `corepack pnpm exec vitest run packages/faberloom/autonomy/tests/a16-cost.spec.ts` | pass^1 = 100 % |
| A19 | 9 decisiones gris; 10 pinta; mover la aguja conserva estimación y ajuste; la calibración de una propuesta posterior cambia; no toca permisos ni promoción | `corepack pnpm exec vitest run packages/faberloom/learning/tests/a19-certainty.spec.ts packages/faberloom/view/tests/a19-certainty-remote.spec.ts` | pass^1 = 100 % |
| A12 | Incidente grave suspende desde el primer caso; 1/5 y 2/12 no evalúan con B; 2/20 no cruza; 3/20 sí; muestreo trazable; versión nueva en cero | `corepack pnpm exec vitest run packages/faberloom/autonomy/tests/a12-suspension.spec.ts packages/faberloom/autonomy/tests/window-policy.spec.ts` | pass^1 = 100 % |
| CA-34 | Tres propuestas retenidas ofrecen «Pedir corrección»; pedirla no reanuda ni ejecuta | `corepack pnpm exec vitest run packages/faberloom/view/tests/a19-certainty-remote.spec.ts packages/client/ui-faberloom/tests/a34-correction.client.spec.tsx` | pass^1 = 100 % |
| M03 | Dos obligaciones del mismo caso y versión se conservan; aprobar una no resuelve la otra | `corepack pnpm exec vitest run packages/faberloom/board/tests/m03-obligation.spec.ts` | pass^1 = 100 % |
| M02 | Bandejas Decidir/Hacer/Esperando y «Lo mío» sin ajenos | `corepack pnpm exec vitest run packages/faberloom/board/tests/m02-bins.spec.ts` | pass^1 = 100 % |
| M16 | Archivar con efecto desconocido se rechaza con motivo y conserva el lugar | `corepack pnpm exec vitest run packages/faberloom/board/tests/m16-archive-unknown.spec.ts` | pass^1 = 100 % |

## Regresión

| Eval | Criterio | Comando |
|---|---|---|
| R-E4-1 | Las cuatro ventanas de la regla del 10 % con B activa: 1/5, 2/12, 2/20, 3/20 | `corepack pnpm exec vitest run packages/faberloom/autonomy/tests/window-policy.spec.ts` |
| R-E4-2 | A08/A12/A16/A19 no bajan ningún umbral | la suite E4 completa |
| R-E4-3 | `tsc` cliente y host en 0 | `corepack pnpm exec tsc -b tsconfig.client.json` y `tsconfig.host.json` |
| R-E4-4 | `check-v22` y `control.py` coherentes | los comandos de W4.3 |

## Cierre

`pass^1 = 100 %` en capacidad y regresión; `tsc` 0; build 0; e2e 10/10 + el escenario de corrección; capturas de aguja, costo y «Pedir corrección»; revisión independiente `PASS`; `CLOSE_E4.md`; ningún requisito `no-comprobada`.
