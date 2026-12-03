# Corrección de la Mesa · 3-dic-2026

Trabajo posterior al cierre de E3, originado en una captura de producción: la cola corrida a la derecha, una caja vacía con un número suelto y «Revisar» sin efecto visible. Referencia: `FaberLoom_pantallas/tablero/Mesa.html` y `docs/scratch/faberloom-daily-work/contracts/MESA_FIX_SPEC.md`.

## Causas raíz medidas

| Defecto | Causa | Origen |
|---|---|---|
| Cola en la columna equivocada y detalle fuera de pantalla | `queueFor()` devolvía un fragmento con dos hermanos dentro de la grilla `.mesaFoco`: el aviso de orden ocupaba la celda 1, la cola caía en la celda 2 y el detalle envolvía debajo de toda la cola | `ffeeaf6fc2` |
| Caja bordeada casi vacía con el puntaje | `.mesaPriorityScore` era hijo directo de un flex en columna sin `align-items`, así que se estiraba a todo el ancho con un solo dígito | `f6aaa02d68` |
| «Revisar» y clic en la tarjeta sin efecto visible | `openItem()` solo cambiaba la selección. La primera fila ya viene seleccionada y el detalle actualizado quedaba fuera de pantalla por el defecto de grilla | `f6aaa02d68` |

## Cambios

- `mesa-queue.tsx`: la tarjeta es gauge | lectura | acciones. Nueva celda `leading`, `kindOf` para el borde por tipo y un solo grupo `.acts` con la acción y «⋯».
- `mesa-queue.module.css`: grilla `52px minmax(0,1fr) auto`, `gap: 14px`, `padding: 12px 14px`, borde izquierdo de 3 px solo para `decidir` y `grave`, `bodyButton` con `align-items: flex-start` para que ningún hijo se estire.
- `mesa-gauge.tsx` (nuevo): arco de certeza con el entero de prioridad efectiva debajo, o «sin puntaje». No existe más el puntaje como caja independiente.
- `panels.tsx`: `queueFor()` devuelve un solo elemento `.mesaRail` que envuelve aviso y cola. La tarjeta muestra chip de espacio, título, chips y motivo (`priority.reason`). Nueva `openCase(id, intent)`: abre el caso y le da foco; con `decide` cae en el bloque Decidir.
- `case-p13.tsx`: el bloque Decidir lleva `data-case-decide` y `tabIndex={-1}` para poder recibir ese foco.
- `locales.ts`: `mesa.gauge.empty`, `mesa.gauge.score`, `mesa.backToQueue` en es, en y zh.
- `faberloom.module.css`: la cola pasa de `clamp(280px, 22vw, 420px)` a `clamp(360px, 32vw, 560px)` y el título deja de cortarse con `-webkit-line-clamp`. El brief exige referencias sin truncar. Chip de espacio y título fluyen en la misma línea, como en el lienzo.

## Evidencia visual medida en navegador

`apps/web/prototype/mesa-real/` monta la **página real de la Mesa** (`FABERLOOM_SECTIONS`, el mismo componente que registra la app) con datos de prueba y los tokens del producto. No es el prototipo de E3, que tenía su propio HTML y por eso mentía.

Comandos: `corepack pnpm exec vite build --config prototype/mesa-real/vite.config.ts` y `node prototype/mesa-real/capture.mjs`.

Medido en Chromium:

| Medida | Resultado |
|---|---|
| Hijos de la grilla `.mesaFoco` | 2 (riel y detalle), el riel primero |
| `grid-template-columns` | `512px 988px` a 1600 px |
| Cajas de puntaje sueltas (`.mesaPriorityScore`) | 0 |
| Tarjetas / gauges | 5 / 5 |
| Clic en el cuerpo de la tarjeta | foco en `article[data-case-frame]` |
| Clic en «Revisar» | foco en `div[data-case-decide]` |
| Errores de consola | ninguno |

Capturas en `evidence/W3/captures/`: `mesa-real-list.png`, `mesa-real-case.png`, `mesa-real-decide.png`, `mesa-real-390.png`.

## Reparación del carril de pruebas ensamblado

`apps/web/tests/mesa-panel.overlay.yml` no deshabilitaba `ui-sidebar` y el shell actual declara el mismo slot `sidebar.brand.mark` que la columna FaberLoom, así que el arranque moría con `slot "sidebar.brand.mark" is already declared`. El bundle de producción sí lo deshabilita (`faberloom-app/cordis.patch.yml:294`). Se aplicó la misma exclusión al overlay y la app vuelve a arrancar en el carril.

## Deuda encontrada, no introducida por este cambio

- `apps/web/tests/mesa-panel.e2e.ts` falla hoy en la siembra (`board.setSeverity` → `BoardRemoteError NETWORK`) y su selector `Mesa de trabajo|Work bench` ya no coincide con la navegación plegable («Work» → «Mesa de trabajo»). Queda como deuda del carril e2e.
- `reminder-v3.client.spec.tsx` falla por una fecha calculada también en HEAD limpio (comprobado con `git stash`).
- A 390 px el bloque Decidir de P13, que es fijo, se superpone a la lista en la captura de página completa. Es comportamiento previo de P13, no de esta corrección.

## Lo que no cambió y por qué

La vista `prioridad` conserva cola y detalle juntos. Un primer intento de dejar la lista en una sola columna rompió 67 pruebas de `registration.client.spec.tsx` que documentan ese comportamiento; se revirtió y se corrigió la grilla en su lugar. El lienzo se cumple en anatomía de tarjeta y en navegación, no eliminando el detalle.

## Verificación

- `tsc -b tsconfig.client.json` y `tsc -b tsconfig.host.json`: 0.
- `packages/client/ui-faberloom/tests`: 527 pruebas, 526 pasan. La única roja es `reminder-v3.client.spec.tsx`, que falla también en HEAD limpio por una fecha calculada; se comprobó con `git stash` y no es de este cambio.
- Cinco pruebas nuevas en `case-p13.client.spec.tsx`: aviso dentro del riel y dos celdas de grilla, puntaje bajo el gauge sin caja independiente, «sin puntaje», apertura del caso desde el cuerpo de la tarjeta y llegada a Decidir desde «Revisar».
- `apps/web/tests/mesa-canvas.e2e.ts` (nuevo): la app ensamblada en Chromium, con capturas en `.artifacts/mesa-canvas-*.png`.
