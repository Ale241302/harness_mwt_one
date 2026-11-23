# Demos a–d de E1: qué muestra cada tramo y qué no

- Contrato: C-FL-04 · Ola O5 · Etapa E1 (`R2-14`)
- Estado: **preparado para el CEO**; no hay observación del CEO registrada
- Regla: una demo no cuenta como aceptación. Solo el CEO acepta, y su observación se escribe aquí con fecha y texto.

## 1. Cómo se lee esta página

Cada tramo separa tres cosas: lo que **es real** en este repositorio, lo que se **simula** con fixtures sintéticos, y lo que **no demuestra**. Ningún tramo usa buzones reales, MWT.ONE, credenciales productivas ni despliegues: eso exige `AUTH-REAL-READ` y la firma del CEO.

Los tramos se recorren en el orden a → d. Los cuatro comparten la misma composición de servicios (`packages/bundle/faberloom-app/cordis.patch.yml`).

## 2. Resumen

| Tramo | Qué muestra | Real | Simulado | Evidencia |
|---|---|---|---|---|
| a · bandeja de dos cuentas | Dos buzones leídos en una sola bandeja, cada fila con su cuenta; lectura sin mutar el buzón | Adaptador IMAP por conexión, cursores durables, panel de correo | Las dos cuentas y los mensajes: fixtures | `apps/web/tests/email-panel.e2e.ts`, `inbound/tests/inbound.spec.ts`, `docs/scratch/faberloom-daily-work/e1/accounts.md` |
| b · flotante de iteración | Una sola conversación por origen: borrador, flotante/pantalla completa, reabrir, concurrencia y recuperación del vínculo | `board` + `ui-faberloom/task-chat`, vínculo durable por ítem/intento/versión | El caso y las instrucciones del dueño | `board/tests/board-iteration.spec.ts`, `ui-faberloom/tests/task-chat.client.spec.ts`, `docs/scratch/faberloom-daily-work/e1/iteration-conversation.md` |
| c · propuesta en Mesa sin despacho | La Mesa propone con fuentes y diferencias; aprobar no envía ni mueve nada sin el adaptador explícito | Ítem versionado, compuerta de efecto, outbox y alerta sin adaptador | El contenido del pedido y el artefacto | `board/tests/board-effects.spec.ts`, `apps/web/tests/mesa-panel.e2e.ts`, `docs/scratch/faberloom-daily-work/e1/no-auto-send.md` |
| d · ciclo de lección | Propuesta → aprobación humana exacta → uso → edición/revocación, con captura fallida visible | `learning` (versiones, activaciones, revocación), panel de memoria | El texto de la lección y el caso | `learning/tests/activation.spec.ts`, `view/tests/teachings.spec.ts`, `docs/scratch/faberloom-daily-work/e1/teaching-activation.md` |

## 3. Tramo a · bandeja de dos cuentas

**Recorrido.** El dueño abre Correo, ve una sola bandeja con las filas de sus dos cuentas y el rótulo de la cuenta en cada fila. Abre un mensaje, vuelve a la bandeja, y el cursor de cada cuenta quedó donde estaba. Nada se marca, mueve ni borra.

**Real.** El adaptador IMAP de `faberloomConnections`, los cursores durables de `faberloomInbound` (`faberloom_inbound.cursors`), y la lectura por UID con `uidValidity`. El cursor es lo que impide releer o perder mensajes.

**Simulado.** Las dos cuentas y sus mensajes. No se conecta a un buzón real.

**Qué no demuestra.** Que los dos buzones reales del CEO respondan y que el contenido productivo se lea correctamente. Eso es la verificación de solo lectura posterior a PC3, con `AUTH-REAL-READ`.

**Cómo se repite.** `pnpm exec vitest run --config vitest.web.config.ts apps/web/tests/email-panel.e2e.ts`, con el overlay de la suite.

## 4. Tramo b · flotante de iteración

**Recorrido.** Desde un correo o un ítem de la Mesa se abre una conversación. El dueño escribe una instrucción; el resultado aparece en la misma conversación. Cierra el flotante, cambia de pantalla, reabre: la conversación, la versión aplicada y el borrador siguen ahí. Dos pestañas no crean dos intentos.

**Real.** El vínculo durable conversación–ítem–intento–versión, la recuperación de un vínculo roto, y la ventana flotante/pantalla completa sobre el mismo estado.

**Simulado.** El caso, el artefacto y las instrucciones.

**Qué no demuestra.** Que el dueño prefiera el flotante a la pantalla completa, ni la utilidad del resultado; eso es observación del CEO y `DC-4`.

**Cómo se repite.** `pnpm exec vitest run packages/faberloom/board/tests/board-iteration.spec.ts packages/client/ui-faberloom/tests/task-chat.client.spec.ts`.

## 5. Tramo c · propuesta en Mesa sin despacho

**Recorrido.** La Mesa propone un resultado con sus fuentes, la versión y las diferencias. El dueño aprueba. Sin un adaptador de efecto declarado, la aprobación no envía, no mueve y no reserva nada: el ítem queda en su estado y la alerta dice que falta el adaptador.

**Real.** La compuerta de efecto del `board`, la reserva y el outbox, y la alerta `NO_TRANSPORT`. Un tipo de acción fuera de `FABERLOOM_EFFECT_ACTION_TYPES` no tiene adaptador y no emite.

**Simulado.** El contenido del pedido y el artefacto propuesto.

**Qué no demuestra.** El envío real. Ese es `AUTH-REAL-WRITE` en PC4, no este tramo; aquí el valor es justamente que no despacha.

**Cómo se repite.** `pnpm exec vitest run packages/faberloom/board/tests/board-effects.spec.ts` y `--config vitest.web.config.ts apps/web/tests/mesa-panel.e2e.ts`.

## 6. Tramo d · ciclo de lección

**Recorrido.** El dueño corrige un resultado. La corrección produce una propuesta, no una lección activa. El dueño lee la propuesta y la aprueba nombrando la versión exacta. A partir de ahí la lección se cita en las respuestas con su fuente. El dueño la edita (nueva versión) o la revoca; la versión anterior deja de influir y la revocación sobrevive al reinicio y al restore.

**Real.** `learning`: versiones, activaciones con `approvedBy`/`approvalRef`/`proposalVersion`, revocación persistente, captura fallida visible, y el filtro de experiencia que se abstiene sin base.

**Simulado.** El texto de la lección y el caso de origen.

**Qué no demuestra.** Que la lección sea útil en el mes real. Eso se mide en `T25`/PC6; aquí se demuestra que ninguna ruta activa sola y que la decisión humana queda registrada.

**Cómo se repite.** `pnpm exec vitest run packages/faberloom/learning/tests/activation.spec.ts packages/faberloom/view/tests/teachings.spec.ts`.

## 7. Observaciones del CEO

Sin registrar. Esta sesión no inventa observaciones. Cada tramo queda con la pregunta que el CEO debe responder al recorrerlo:

| Tramo | Pregunta al CEO | Observación |
|---|---|---|
| a | ¿La bandeja de dos cuentas se entiende sin explicación y se distingue de qué cuenta viene cada fila? | **PENDIENTE** |
| b | ¿La iteración en el flotante se siente una sola conversación, y el cierre/cambio de pantalla no pierde el hilo? | **PENDIENTE** |
| c | ¿La propuesta de la Mesa se lee como propuesta y no como algo ya hecho? | **PENDIENTE** |
| d | ¿Aprobar una lección se siente una decisión suya, separada de aprobar la respuesta que la originó? | **PENDIENTE** |

La decisión `DC-4` (si E1 ahorra trabajo o lo duplica) se apoya en estas cuatro observaciones más el período real; no se decide en esta página.

## 8. Límites honestos

- Los cuatro tramos se apoyan en suites de laboratorio ya existentes; esta sesión no volvió a ejecutar las suites de navegador (`apps/web/tests/*.e2e.ts`) porque requieren el build del frontend. Sí se ejecutaron las suites de servicio y de composición citadas en la sección 2 y en `docs/e1/pc3-package.md`.
- Nada de lo anterior autoriza leer correo real ni desplegar.
- Un tramo sin observación del CEO no se cuenta como aceptado.
