# Acta · E4 · Autonomía medida

- Estado: `READY_FOR_CEO`; la revisión independiente dio `PASS` y falta la aprobación visual del CEO.
- Entrega: E4.
- Olas: W4.1, W4.2 y W4.3.
- SHA integrado: `8f27a85e97cac261f543675ba2508d44852492d0` (se reemplaza al cerrar el commit medido).
- Contratos: `evidence/W4/contracts/W4.1.md`, `W4.2.md` y `W4.3.md`.
- Evals: `evidence/W4/evals.md` y `evidence/W4/skills.md`.
- Registro: `scripts/faberloom-daily/requirements.e4.json` y su digest.
- Evidencia: `evidence/W4/aplicabilidad.md` y `evidence/W4/closure-W4.1.json` a `closure-W4.3.json`.

## Qué queda funcionando

**W4.1 · Resultados, certeza y costo.** La autonomía mide por rutina y versión con numerador, denominador, cobertura y período. Un evento repetido del mismo ítem no suma una segunda corrida. Una rutina, versión o empresa distinta no aporta al conteo, y una versión nueva arranca en cero. El puerto productivo del tablero liga cada resultado a su caso, espacio, agente, acción, rutina y versión. La certeza se calcula por sistema con una fórmula versionada (`certainty-v1`), se guarda una vez y no se recalcula al abrir; con 9 decisiones queda gris y con 10 se pinta. Mover la aguja conserva la estimación y el ajuste por separado, y calibra una propuesta posterior de la misma cohorte. El tablero registra uso por ejecución, paso, rutina, versión, espacio y fuente en cada efecto liquidado; como el destino todavía no reporta un importe, el costo se rotula «no disponible» o «parcial», nunca como cero. «Sin límite» y «costo no disponible» son estados distintos y el trabajo pendiente se conserva.

**W4.2 · Suspensión y corrección.** Un incidente grave suspende desde el primer caso, incluso con buena tasa, y la misma clave no duplica la suspensión ni el aviso. El camino de producción del tablero (`reconcile`) y el del incidente llaman a la autonomía, bajan el permiso del agente a «propone» y pausan sus rutinas activas; el aviso `routine-contained` se publica con el efecto. Con la política B, la tasa se evalúa solo desde 20 corridas: 1/5 y 2/12 no evalúan, 2/20 da 10 % y no cruza, 3/20 da 15 % y suspende. El muestreo del 10 % es trazable. Una versión nueva no hereda la autorización de la anterior. Archivar un ítem con efecto desconocido se rechaza con motivo y conserva su lugar. Las tres propuestas retenidas tras un incidente ofrecen «Pedir corrección»; pedirla registra una propuesta, no reanuda la rutina y no ejecuta nada.

**W4.3 · Cierre.** E4 no promovió ninguna unidad. La promoción automática sigue `DISABLED` y la puerta I1-04 no se abrió: diez corridas reales, 70 % sin cambios, A08/A12/A14/A15/A16/A25, autorización interna y aprobación expresa siguen siendo la condición. La decisión B de la ventana del 10 % quedó registrada y probada como regresión.

## Medido

- `ui-faberloom` más `autonomy`, `learning`, `board`, `view` y `notices`: **1709 pruebas pasan, 3 omitidas, 0 fallan, 157 archivos**.
- `mesa-panel.e2e.ts`: **10/10** sobre la app ensamblada.
- `tsc` cliente y host: **0**.
- `build:lib:host` y `build:lib:client`: **0**.
- `verify-client-ui-i18n`: **0 textos fijos**.
- `check-v22` y `control.py`: **OK** con el registro E4 y el inventario íntegro.
- Evidencia de la aguja: `packages/client/ui-faberloom/tests/case-p13.client.spec.tsx` y `packages/client/ui-faberloom/tests/a34-correction.client.spec.tsx`.
- Captura de la aguja en la app ensamblada: `evidence/W4/captures/aguja.png`.
- Captura del costo en produccion: `evidence/W4/captures/costo.png`; el Space muestra «Costo no disponible» y «Sin limite configurado» como estados distintos.
- Evidencia del costo y de los estados: `packages/faberloom/autonomy/tests/a16-cost.spec.ts`.

## Controles negativos ejecutados

- Un evento repetido del mismo ítem no suma una corrida.
- Otra rutina, versión o empresa no aporta al conteo; una versión nueva arranca en cero.
- Un costo ausente no se pinta como cero; sin límite no es lo mismo que costo no disponible; el pendiente se conserva.
- Con B, 1/5, 2/12 y 3/5 no evalúan la tasa; el incidente grave suspende desde el primero.
- El mismo incidente no duplica la suspensión ni el aviso.
- Pedir corrección no activa, no reanuda y no ejecuta.
- Archivar un efecto desconocido se rechaza; archivar uno confirmado sigue permitido.
- Un ajuste de certeza no cambia la estimación ni el nivel de autonomía.

## Límites aceptados

- La aprobación visual del CEO sobre la aguja, el costo y «Pedir corrección» es la aceptación humana externa; no se simula como prueba.
- La fórmula `certainty-v1` es la propuesta reproducible y versionada de esta implementación; no se presenta como ponderación firmada por el CEO.
- El productor de certeza se expone como remoto (`recordCaseCertainty`) y debe invocarse al preparar la propuesta; E4 no agregó un productor automático dentro del motor de rutinas.
- La captura de «Pedir corrección» se produce con datos sintéticos; el aviso real depende de que exista una rutina contenida en la Mesa.

## Revisión independiente

`PASS` en la revisión independiente. El revisor abrió en `NEEDS_WORK` y sus tres rondas de hallazgos están corregidas; la última verificación sobre el Space real con un ítem de un miembro dio `PASS` (2/2). El detalle está en `review.md`. Falta la aprobación visual del CEO para pasar a `CLOSED`.

## Retroceso

Revertir el commit de la ola. Las tablas `usage` y `certainty` son aditivas y no borran filas; las suspensiones y avisos ya escritos se conservan. No hay migración destructiva.
