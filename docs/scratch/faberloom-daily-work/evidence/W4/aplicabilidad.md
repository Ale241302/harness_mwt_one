# Aplicabilidad E4 · Autonomía medida

Todos los requisitos de E4 se demuestran en esta entrega. No queda una excepción heredada: las capacidades que E3 había asignado a E4 (M02, M03, M12, M16, M19) tienen ahora su prueba y su control negativo.

| Requisito | Ola | Prueba | Estado |
|---|---|---|---|
| A08 | W4.1 | `packages/faberloom/autonomy/tests/a08-outcomes.spec.ts` | demostrada |
| A12 | W4.2 | `packages/faberloom/autonomy/tests/a12-suspension.spec.ts` | demostrada |
| A16 | W4.1 | `packages/faberloom/autonomy/tests/a16-cost.spec.ts` | demostrada |
| A19 | W4.1 | `packages/faberloom/learning/tests/a19-certainty.spec.ts` | demostrada |
| F1.4 | W4.1 | `packages/faberloom/board/tests/a08-outcome-port.spec.ts` | demostrada |
| F1.8 | W4.2 | `packages/faberloom/autonomy/tests/window-policy.spec.ts` | demostrada |
| F1.12 | W4.1 | `packages/faberloom/autonomy/tests/a16-cost.spec.ts` | demostrada |
| F2.3 | W4.1 | `packages/faberloom/learning/tests/a19-certainty.spec.ts` | demostrada |
| M02 | W4.2 | `packages/faberloom/board/tests/m02-bins.spec.ts` | demostrada |
| M03 | W4.1 | `packages/faberloom/board/tests/m03-obligation.spec.ts` | demostrada |
| M12 | W4.1 | `packages/faberloom/view/tests/mesa-acceptance.spec.ts` | demostrada |
| M16 | W4.2 | `packages/faberloom/board/tests/m16-archive-unknown.spec.ts` | demostrada |
| M19 | W4.1 | `packages/faberloom/view/tests/mesa-acceptance.spec.ts` | demostrada |
| CA-04 | W4.1 | `packages/client/ui-faberloom/tests/case-p13.client.spec.tsx` | demostrada |
| CA-34 | W4.2 | `packages/faberloom/view/tests/a19-certainty-remote.spec.ts` | demostrada |
| F16/corregir | W4.2 | `packages/faberloom/view/tests/a19-certainty-remote.spec.ts` | demostrada |
| I1-04 | W4.3 | `packages/faberloom/autonomy/tests/autonomy.spec.ts` | demostrada |
| I1-11 | W4.3 | `packages/faberloom/autonomy/tests/window-policy.spec.ts` | demostrada |

## Lo que esta entrega no abre

La promoción automática sigue `DISABLED`. La puerta I1-04 no se abre: diez corridas reales, 70 % sin cambios, A08/A12/A14/A15/A16/A25, autorización interna y aprobación expresa siguen siendo la condición. E4 no promovió ninguna unidad.
