# E3 · cierre de la deuda roja y evidencia medida

- Fecha: 2026-12-04
- Base: `6e75c25fbb` (main y `fork/main`)
- Alcance: los cuatro rojos declarados al cierre de E3, la medida de apariencia que faltaba y las seis variantes de pieza de P13.
- Nivel: pruebas ejecutadas en este checkout, capturas del arnés de página real y del navegador ensamblado.

## 1 · Los cuatro rojos

### 1.1 · `reminder-v3` (era un bug de producto, no una fecha de test)

La hoja de recordatorio recibía el preset "mañana" pero lo recalculaba con el reloj de la máquina (`new Date()`), no con el instante del menú. El test fallaba porque el reloj real (4-dic) y el fijo del test (2-dic) daban días distintos. La causa no era el test.

Cambio: `ReminderData.presetAt` lleva el instante que el menú resolvió; `openReminder` captura ese instante al hacer clic y `reminderDataOf(detail, preset, now)` lo calcula una vez; la hoja escribe ese instante. La lectura del detalle puede tardar; el día elegido no cambia con ella. Además de arreglar la prueba, quita la deriva de una hoja abierta pasada la medianoche.

Evidencia: `packages/client/ui-faberloom/tests/reminder-v3.client.spec.tsx` → 11/11.

### 1.2 · `effect-census`

La prueba exigía que `connections/src/index.ts` no mencionara `faberloomAccess`. E2 agregó el descubrimiento del catálogo (W2.1), que consulta la autoridad y niega por defecto. La prueba fijaba una regla anterior al catálogo.

Cambio: la prueba fija el contrato real, más preciso: el camino de envío (`sendMail`) no consulta la autoridad; no hay dependencia estática de `@deepseek-ai/dsh-faberloom-access`; toda mención de `faberloomAccess` vive dentro de `mayDiscover` y conserva la salida que falla cerrada. El censo (`e1/authority-census.md` §4) registra la excepción de E2.

Evidencia: `packages/faberloom/access/tests/effect-census.spec.ts` → 3/3.

### 1.3 · `verify-client-ui-i18n`

50 textos fijos en `panels.tsx` (la página del espacio heredada). Se movieron 48 claves: 44 nuevas por locale (`es`, `en`, `zh`) y 4 reutilizadas. No se cambió el texto visible en español ni la estructura.

Evidencia: `corepack pnpm run verify-client-ui-i18n` → 0 fijos, 714 archivos con copy propio; suite de `ui-faberloom` 550/550; `tsc -b tsconfig.client.json` en 0.

### 1.4 · `mesa-panel.e2e.ts`

La siembra fallaba porque este shell exporta `FABERLOOM_BOARD_REMOTE=on` con URL de producción: el escenario escribía contra el VPS en vez de su propio proceso. La composición de prueba ahora fija `remote.mode: off` explícito, que gana sobre el entorno.

El escenario además afirmaba la UI anterior (borrador, "③ Draft", aprobar genérico). Se reescribió contra la pantalla v3: lista, caso como pantalla propia, regreso, menú de tarjeta con foco, Vista sin desborde, aprobación real de una etapa ofrecida en un clic hasta `APROBADO`, Revisar juntos con la proyección real, creación desde la entrada y 390 px.

Evidencia: `apps/web/tests/mesa-panel.e2e.ts` sobre la app ensamblada: **8/8 en verde**, 2,5 minutos, con capturas de la app real en `captures/app-real-list.png`, `app-real-case.png` y `app-real-390.png`. El escenario prueba: lista con una tarjeta por trabajo, caso como pantalla propia y regreso, menú de tarjeta dentro del viewport con foco devuelto, Vista sin contenedor de scroll horizontal, aprobación de una etapa ofrecida con su único control relleno hasta `APROBADO` en el tablero, Revisar juntos con la proyección real, creación desde la entrada de la Mesa contra el tablero real, y 390 px sin desborde.

Las pruebas de iteración y despacho de efectos que afirmaba el archivo anterior viven en las suites del tablero (`board/tests/board-iteration.spec.ts`, `board-effects.spec.ts`). La pantalla P13 v3 no expone esos controles, así que el e2e ya no los maneja por una UI de la que se retiraron; la aprobación sí se prueba de punta a punta porque es el control que la pantalla conserva.

### 1.5 · La aprobación no llevaba la huella revisada

Al sembrar una pieza que declara efectos, el tablero rechazó la aprobación con `APPROVAL_FINGERPRINT_REQUIRED`: el tablero exige la huella de la pieza, el documento, los efectos y las lecturas que la persona revisó, y la pantalla solo enviaba versión y hash del artefacto. La proyección ahora expone `decision.fingerprint`, la pantalla la entrega al control y `boardApprove` la envía como `expectedFingerprint`. Sin ese dato, cualquier pieza con efectos declarados era imposible de aprobar desde la UI; el e2e lo demuestra ahora aprobando hasta `APROBADO`.

## 2 · Las seis variantes de pieza de P13

Dos suites nuevas, con datos sintéticos y la proyección real:

- `packages/faberloom/view/tests/case-p13-pieces.spec.ts` (13 pruebas): las seis variantes (`email`, `proforma`, `quote`, `awb`, `registry`, `notice`), cada una con título, hechos y adjunto declarados; negativo por variante sin título ni hechos; y la derivación desde `artifactType` solo cuando el contenido no declara variante.
- `packages/client/ui-faberloom/tests/case-p13-pieces.client.spec.tsx` (8 pruebas): cada proyección entra al `CaseP13` real y la zona de pieza declara `data-piece`, muestra título, hechos y adjunto, y conserva el archivo cuando la pieza solo tiene adjunto.

Bug encontrado y corregido: una pieza con adjunto pero sin hechos mostraba además "La pieza declarada no trae datos". El componente ya no dibuja ese motivo cuando hay título o adjunto (`case-p13.tsx`).

## 3 · Evidencia de apariencia medida (no captura sola)

Medido en la página real montada por `apps/web/prototype/mesa-real/capture.mjs`:

| Medida | Lista | Caso | Claro | Oscuro |
|---|---|---|---|---|
| Contraste WCAG (texto) | 0 fallos / 39 leídos | 0 fallos / 54 leídos | sí | sí (0/39 y 0/53) |
| Contraste en Vista | 0 fallos / 55 leídos | — | sí | — |
| Contraste en Revisar juntos | 0 fallos / 13 leídos | — | sí | — |
| Contraste en crear desde entrada | 0 fallos / 49 leídos | — | sí | — |
| Zoom 200 % (720 px) | sin scroll horizontal, 0 controles fuera | — | sí | — |
| Menú de tarjeta | entra en pantalla (right 1500 / viewport 1600), alto 574 | — | sí | — |
| Vista y filtro | sin scroll horizontal, ancho 454, right 1447 | — | sí | — |
| Teléfono 390 | sin scroll horizontal | barra fija 149 px; al final del documento `hiddenPx: 0` | sí | — |
| Caso vacío | 2 motivos de ausencia, 0 botones de aprobar | — | sí | — |
| Consola | `ERRORS []` | — | sí | sí |

Los 25 fallos de contraste iniciales (10 en lista, 15 en caso) y el de la hoja de creación se corrigieron en los módulos: `label-tertiary` a `label-secondary` en texto informativo, enlaces con tinta secundaria y subrayado. Los estados que antes se distinguían por color ámbar de texto ahora usan tinta secundaria más una marca no textual: punto ámbar en los conteos de alcance y en la fecha faltante, marcador hueco en la severidad sin clasificar, y borde discontinuo más superficie hundida en los controles bloqueados de E4.

## 4 · Cobertura por archivo de los componentes

La compuerta del repo excluye `packages/client/ui-faberloom/src/client/*` (necesita arnés de navegador). Se midió aparte, sin umbral, con un `vitest` temporal que quitó esa exclusión y limitó el informe a las pruebas de `ui-faberloom`:

| Archivo | Líneas | Sentencias | Funciones | Ramas |
|---|---|---|---|---|
| `mesa-queue.tsx` | 100 % | 100 % | 100 % | 100 % |
| `SinceLastVisit.tsx` | 100 % | 97,43 % | 100 % | 94,11 % |
| `v3/case-p13.tsx` | 95,83 % | 94,64 % | 92,3 % | 87,67 % |
| `surface-menu.tsx` | 91,85 % | 87,17 % | 87,09 % | 81,37 % |
| `v3/ctrl-k.tsx` | 85,61 % | 81,32 % | 75,67 % | 79,84 % |
| `v3/case-p13-data.ts` | 100 % | 97,95 % | 100 % | 82,5 % |

Con instrumentación activa, dos pruebas de foco de la suite completa se vuelven intermitentes por tiempo; sin instrumentación pasan. Es la razón declarada de la exención, no un fallo nuevo. `ctrl-k.tsx` y `surface-menu.tsx` son los que más ramas de navegador dejan sin cubrir (host del atajo, portal de la hoja); subirlos a la compuerta del 100 % exige instrumentar el carril e2e, que hoy no recolecta cobertura.

## 5 · Qué queda fuera de este cierre

- Astra y la aprobación visual del CEO: puertas humanas, no se firman desde el loop.
- Capturas con el tablero real de 1552 pedidos: el VPS pide credenciales en `/login`; la app ensamblada se ejercita con siembra real en su propio proceso.
- Alineación pantalla por pantalla de Correo, Espacio, Configurar, Ctrl+K, Avisos y teléfono contra V3_03 a V3_10: cada una necesita su ficha y su captura; no es deuda roja, es trabajo de ola.
- M02–M19, F07, F26 y N1: tienen dueño y ola en `PLAN_OLAS_v1.md` §9.2.

## 6 · Revisión independiente

Sobre `b613ea80bf`, un revisor read-only emitió `BLOCKED` con cuatro hallazgos funcionales y un apunte documental. Los cinco se corrigieron y se volvieron a medir:

1. El reloj del recordatorio se leía después de la lectura del detalle. `openReminder` ahora captura el instante del clic y lo pasa.
2. El e2e no probaba una decisión real: la siembra no declaraba efectos y solo se ejercía la rama bloqueada. Ahora siembra una pieza con `_approvalEffects` y la aprueba hasta `APROBADO`. Al hacerlo apareció un defecto mayor: `boardApprove` no enviaba la huella revisada, así que ninguna pieza con efectos declarados podía aprobarse desde la UI. La proyección expone `decision.fingerprint`, el adaptador cliente la conserva y el control la envía como `expectedFingerprint`.
3. El arreglo de contraste había borrado los estados de deshabilitado, aviso y sin clasificar. Se restauraron con marcas no textuales (borde discontinuo, punto ámbar, marcador hueco) y tinta secundaria.
4. La auditoría de contraste no abría Vista, Revisar juntos ni la hoja de creación. Ahora se auditan esos tres estados: 0 fallos en 55, 13 y 49 textos leídos.
5. El censo nombraba `connections.listCatalog`; el método es `connections.catalog`.

## 7 · Comandos y conteos de esta corrida

| Comando | Resultado |
|---|---|
| `vitest run packages/client/ui-faberloom/tests packages/faberloom/view/tests` | 101 archivos, 1115 pasan, 3 omitidas, 0 fallan |
| `vitest run --config vitest.web.config.ts apps/web/tests/mesa-panel.e2e.ts` | 8/8 en verde |
| `tsc -b tsconfig.client.json` | 0 |
| `tsc -b tsconfig.host.json` | 0 |
| `pnpm run verify-client-ui-i18n` | 0 textos fijos, 714 archivos |
| `vitest run access/tests/effect-census.spec.ts` | 3/3 |
| `vitest run tests/reminder-v3.client.spec.tsx` | 11/11 |
| `git diff --check` | limpio |

Capturas de la app ensamblada: `captures/app-real-list.png`, `app-real-case.png`, `app-real-390.png`, `app-real-review.png`. Capturas del arnés de página real: `mesa-real-list.png`, `mesa-real-list-dark.png`, `mesa-real-case.png`, `mesa-real-case-dark.png`, `mesa-real-case-empty.png`, `mesa-real-menu.png`, `mesa-real-vista.png`, `mesa-real-zoom200.png`, `mesa-real-390-case.png`, `mesa-real-390-case-bottom.png`.
