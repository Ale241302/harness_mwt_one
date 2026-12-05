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
| Ancho del riel a 1600 px | 1524 px, una sola columna |
| Radio de tarjeta | 4 px |
| Cajas de puntaje sueltas (`.mesaPriorityScore`) | 0 |
| Caso visible antes de abrir una tarjeta | no |
| Clic en el cuerpo de la tarjeta | abre el caso y foco en `article[data-case-frame]` |
| Clic en «Revisar» | abre el caso y foco en `div[data-case-decide]` |
| «← Lo mío» | vuelve a la cola |
| Desborde horizontal a 1600 px y a 390 px | no |
| Errores de consola | ninguno |

Capturas en `evidence/W3/captures/`: `mesa-real-list.png`, `mesa-real-case.png`, `mesa-real-decide.png`, `mesa-real-390.png`.

## Reparación del carril de pruebas ensamblado

`apps/web/tests/mesa-panel.overlay.yml` no deshabilitaba `ui-sidebar` y el shell actual declara el mismo slot `sidebar.brand.mark` que la columna FaberLoom, así que el arranque moría con `slot "sidebar.brand.mark" is already declared`. El bundle de producción sí lo deshabilita (`faberloom-app/cordis.patch.yml:294`). Se aplicó la misma exclusión al overlay y la app vuelve a arrancar en el carril.

## Revisión independiente y lo que obligó a corregir

La primera versión de esta segunda iteración quedó bloqueada por el revisor. Hallazgos y resolución:

| Hallazgo | Resolución |
|---|---|
| Las filas de menú «Prioridad» y «Reasignar agente» abrían una cola sin detalle, y el intento quedaba pisado por `case` | `openCase(id, intent)` acepta `decide`, `priority`, `agent` o `case`; esas filas lo llaman con su intento. Como la escala de prioridad y el campo de agente viven en el detalle completo, esos intentos abren ese detalle y no el marco P13 |
| Lista y Kanban abrían en dos gestos y perdían la vista de origen | `openItem()` delega en `openCase()`, que abre `foco` desde cualquier vista y siempre guarda `originView`. Las pruebas de W-79 volvieron a su contrato original: aprobar vuelve a la Lista con la fila seleccionada, revertir vuelve a Kanban |
| El intento de foco se perdía si el detalle o la proyección tardaban | El efecto conserva el intento mientras el detalle no existe o la lectura de la proyección no terminó, y lo cancela si salís del caso o se abre una capa |
| El foco podía caer detrás de un diálogo | Guarda `layerOpen` que cubre aprobar, descartar, revertir, reconciliar, reintentar, cerrar, salir de iteración, recordatorio, confirmar espacios, lista de visita y entrada nueva |
| Volver dejaba el foco en el `body` | `closeCase()` restaura la vista de origen y activa el retorno de foco. La fila de Lista seleccionada tiene `tabIndex={-1}` y la tarjeta Kanban seleccionada lleva `aria-current` |

## Tercera iteración: menú alcanzable, acción alineada y caso funcional

Sobre capturas de producción posteriores al despliegue:

- **El menú de la tarjeta no se veía completo.** `.menu` no tenía límite de alto. Ahora `max-height: min(70vh, 560px)` con `overflow-y: auto` y `overscroll-behavior: contain`. Medido en navegador: borde derecho 1500 sobre 1600 de viewport, las doce filas visibles con sus motivos.
- **«Revisar» colgaba del borde inferior.** La acción queda envuelta en `.actionSlot` con `margin-block: auto`: se centra en el espacio que deja el «⋯», que sigue arriba a la derecha como pide V3_01.
- **El caso ofrecía aprobar una decisión descartada y mostraba un hash crudo como referencia.** Trabajo funcional en `v3/case-p13.tsx` y en la proyección del view: aprobar solo se ofrece cuando la decisión está viva y trae una acción de aprobación; el hash del artefacto no es una referencia. Además, una zona sin datos muestra un solo estado vacío con su motivo, no un «no disponible» por campo.

Captura nueva: `mesa-real-menu.png`.

## Cuarta iteración: la pantalla del caso

- **La Vista abría scroll horizontal.** El popover tiene `overflow-x: clip` y los selectores de filtro elipsan con `min-width: 0` y `max-width: 100%`. Medido con nombres de cuenta de más de 100 caracteres: `horizontalOverflow: false`.
- **El caso quedaba envuelto en el marco de la Mesa.** Con un caso abierto ya no se dibujan el contador, «Desde tu última visita» ni las bandas de aviso: la pantalla es la del caso. El regreso es un enlace («← Lo mío»), no un botón en caja.
- **Densidad del prototipo en P13**: radio 4 px en paneles y etapas, cuerpo con contenido más una columna de decisión de 340 px, y etapas separadas por 6 px.

Capturas nuevas: `mesa-real-vista.png` y las del caso regeneradas.

## Quinta iteración: el menú de agentes y los contadores

- **Los contadores de alcance ahora filtran.** “Sin prioridad”, “Críticos” y “vencidos” son botones con `aria-pressed`; el mismo control aplica y quita su filtro. El filtro se guarda con la vista, aparece como etiqueta removible y sobrevive al remontaje. Medido en la app ensamblada: con un crítico sembrado, el chip deja una tarjeta y al volver a tocarlo restaura las tres.
- **Reasignar agente dejó de ser una lista plana de ~50 filas.** El agente actual y tres opciones comunes quedan a la vista; el resto vive en “Otros agentes” y los agentes revocados o de otro espacio en “No disponibles”, cada uno con su candado y su motivo. Las dos divulgaciones tienen flecha y `aria-expanded`, y el teclado las recorre con las flechas como al resto del menú. El `›` falso de la etiqueta del grupo se retiró.
- Medido en el arnés: el menú entra en pantalla (right 1500 / viewport 1600), alto 574 con scroll propio, 2 divulgaciones y 0 fallos de contraste en 64 textos.

Captura nueva: `captures/mesa-real-menu-agents.png`.

## Sexta iteración: la primera lectura y el menú que no promete lo que no hace

Dos reportes del tablero real de 1.555 pedidos: la Mesa mostraba “Nada espera tu criterio” durante unos cinco segundos antes de la cola, y el menú “⋯” de la tarjeta traía seis renglones bloqueados con candado y una nota de hoja de ruta.

**La demora tenía una causa concreta.** El adaptador remoto leía la cola completa en páginas de 200: 1.555 filas eran ocho pedidos HTTP en serie, uno detrás del otro, y cada lectura del resumen los repetía. Encima, el sondeo de la Mesa cada 5 segundos podía apilar una segunda lectura mientras la primera seguía en vuelo. El tiempo de espera era real, no solo percepción.

- **Páginas en paralelo.** `remote-adapter.ts` lee una ventana de cuatro páginas a la vez y se detiene en la primera página corta: 1.555 filas pasan de ocho viajes en serie a dos rondas. Una fila que un alta entre páginas repita se colapsa por id, así que la cola nunca muestra la misma tarjeta dos veces.
- **Una lectura en vuelo por vez.** `index.ts` ignora un `refresh()` mientras el anterior no terminó; el sondeo ya no apila lecturas completas de la misma cola.
- **La primera lectura ya no miente.** Mientras el resumen no llegó, la Mesa pinta tres tarjetas de esqueleto con `aria-busy` y la leyenda “Cargando la Mesa… · Leyendo los pendientes de tus espacios.” El estado vacío aparece solo cuando una lectura contestó vacía. Si la lectura falló, muestra el error con “Reintentar” en lugar de una cola vacía; si el tablero remoto falló, muestra ese motivo (`boardError`) con el mismo reintento.
- **El menú de la tarjeta dejó de ser una hoja de ruta.** Solo ofrece lo que este build puede ejecutar: recordatorios, prioridad, reasignar, archivar, “Pausar la rutina” cuando el pedido nombra su rutina y “Convertir en rutina”, que ahora crea la rutina con el título del pedido y abre Rutinas. Se retiraron “Mover a otro espacio…” y “Pedir a otro espacio…” (E6), “Guardar sin aprobar” (vive en el detalle) y “Recordar como regla…” (se escribe en Memoria). La desviación del listado de doce renglones de V3_01 es deliberada: un menú de trabajo no anuncia lo que no puede hacer.

Medido en el arnés: `FIRST READ { busy: true, emptyClaim: false, label: true }`, 0 fallos de contraste en 6 textos del esqueleto y 59 en el menú. La prueba nueva del adaptador siembra 1.555 filas y comprueba la ventana concurrente sin truncar la cola.

Captura nueva: `captures/mesa-real-loading.png`.

## Séptima iteración: los menús sin candados y la app medida

La regla de la sexta iteración se aplicó a los otros dos menús. El de Espacio ya no ofrece “Crear tarea”, “Recordar como regla” ni “Archivar” —viven en la Mesa, Memoria y Decidir— y conserva “Conversar aquí” y “Configurar este espacio”. El del hilo de correo ya no anuncia “Traducir todo”: la capacidad no existe.

- **Teléfono.** El menú de la tarjeta es ahora una hoja inferior: asa, título del pedido, filas de 52 px, velo sobre la Mesa y ancho exacto del viewport. Se portalea al `body` para que un ancestro transformado no convierta `fixed` en una posición relativa a la tarjeta; el ancho se corrigió con `box-sizing: border-box` (medía 416 px en un viewport de 390).
- **Contraste en la app ensamblada.** El 3,53:1 de los enlaces de “Desde tu última visita” se corrigió con tinta primaria y subrayado. Los títulos de grupo de la barra lateral (“Trabajo”, “Herramientas”, “Emails”, “Workspaces”) y sus conteos pasaron de tinta terciaria a secundaria. Queda fuera el logotipo “FaberLoom”, que es una marca.
- **Medición automatizada.** `mesa-panel.e2e.ts` suma un escenario que audita el contraste del panel, el zoom al 200 % (720 px) y la hoja inferior a 390 px en la app ensamblada; antes eso solo se medía en el arnés.

## Octava iteración: el menú sin la vista vacía, el ancho y el scroll

- **“Revisar juntos” salió del menú Vista.** La vista abría una hoja que en el tablero real no devuelve filas: el productor de F09 no escribe el modelo de revisión, así que el modo solo mostraba “preparando” y ninguna decisión. La pieza `v3/review-together.tsx` y el puente `w36-wiring.ts` siguen construidos y probados, pero la Mesa no ofrece el modo hasta que el tablero devuelva filas. El menú queda en seis vistas.
- **Por espacio ocupa el ancho.** El grupo tenía `max-width: 760px` y dejaba media pantalla vacía; ahora la tarjeta y su cola toman el ancho del contenedor.
- **La lista puede crecer y desplazarse en X.** La tabla del listado usa `min-width: max-content` dentro de su tarjeta: cada columna conserva su ancho de contenido, el título envuelve a 520 px y las columnas de texto se cortan a 460 px en vez de 280. Cuando las siete columnas no entran, el desplazamiento horizontal vive dentro de `.tableScroll` y la página no se ensancha.

Medido: `mesa-panel.e2e.ts` 10/10 con el escenario nuevo que comprueba que Vista no ofrece `revisar`, que a 1024 px la tabla se desplaza de verdad (`scrollWidth > clientWidth`, `scrollLeft > 0`) y que el documento no gana scroll horizontal. En la app real, el grupo por espacio mide 1156 px dentro de un contenedor de 1156 (100 %), la lista pasa de 814 a 1498 px de contenido y se desplaza a 684, y Vista ofrece seis modos sin `revisar`.

## Novena iteración: el caso se explica y se itera

- **Arriba del marco, los datos del pedido.** La pantalla del caso muestra cuenta, prioridad, vencimiento, monto, agente y origen —lo que el tablero sí declara— además de las referencias y la cadena de etapas.
- **Las secciones vacías se volvieron una línea con salida.** Cuando la etapa no declara pieza, efectos ni registros, el marco ya no dibuja tres encabezados vacíos: dice el motivo y ofrece “Iterar con el agente”.
- **Chat flotante del pedido.** El mismo botón flotante de Correo y Espacio abre la conversación flotante sembrada con lo que el tablero declara: cuenta, espacio, estado, etapa, origen, resumen, dudas y evidencia, y la instrucción de no inventar la pieza. Funciona sin espacio, se titula con el pedido, se reabre por ítem y limpia la tarjeta de correo que otra conversación hubiera dejado.
- **La semilla llega a la sesión.** `runTaskChat` leía la sesión recién creada antes de que el binding existiera; ahora refresca la lista antes de leerla, renombra la conversación con el título del pedido y limpia la tarjeta heredada.

Medido en la app real: `REAL CASE CHAT {"opened":true,"seeded":true,"staleMailCard":false}`; la conversación abre con la cuenta, el espacio, el estado, la etapa y el resumen que el tablero declara —los valores concretos del pedido no se copian a este documento— y con la instrucción de no inventar la pieza. `mesa-panel.e2e.ts` 10/10; `ui-faberloom/tests` 557/557; el contraste no cambia (solo el logotipo y los dos controles deshabilitados del Espacio).

## Décima iteración: el verbo y la pantalla correcta

- **Cada tarjeta dice lo que el pedido pide.** El verbo sale de las palabras del ítem —título y motivo de prioridad—: “Falta subir la OC/PO” → Subir; “Recepción y Registro de BL” → Revisar registro; “seguimiento” o “sin respuesta” → Insistir; el resto → Revisar. Medido en producción sobre 60 tarjetas de la cola.
- **El marco P13 es para propuestas preparadas.** Un ítem con etapas pero sin pieza, efectos ni secciones ya no dibuja el marco vacío: abre su detalle, con el resumen real del agente, su borrador, sus dudas, la prioridad explicada y Aprobar/Iterar/Saltar. El marco queda para lo que declara pieza o efectos.
- **La semilla del chat ya no se pierde.** La lista de sesiones puede tardar un tick en publicar la nueva; el gesto reintenta la lectura antes de sembrar, así la conversación nunca abre vacía.

Medido: `ui-faberloom/tests` 564/564; `mesa-panel.e2e.ts` 10/10; la captura real deja `REAL CASE CHAT {"opened":true,"seeded":true,"staleMailCard":false}`, la hoja del teléfono a 390/390 y el contraste con solo el logotipo y los dos controles deshabilitados del Espacio.

## Undécima iteración: lo que el acta dejó abierto

- **«Archivados» ya no promete una pantalla que no existe.** La sexta vista lee `boardArchivedItems`, lista lo archivado con su cuenta, espacio y fecha, y cada fila se reabre con `boardRestoreItem`; la lista vacía dice que no hay nada archivado y no dibuja encabezados. Antes caía en un bloque que decía «Esta vista se construye en W3.6», con W3.6 cerrada.
- **Una rutina en pausa se lee «En pausa» y ofrece Reactivar.** El inspector mostraba siempre Activar y Pausar juntos y el chip imprimía el token crudo. Ahora el estado se localiza y solo se ofrece la acción que corresponde: Pausar mientras corre, Reactivar mientras está en pausa (CA-06).
- **Un aviso que nombra el ítem abre ese caso.** La proyección del banner conserva `itemId` y el panel abre el caso con su intención de Decidir, en vez de dejar al lector en la Mesa. «Lleva a Decidir» ya lleva al pedido (CA-34, tramo E3).
- **El arnés dejó de aceptar promesas como pruebas.** `control.py` valida la ruta declarada también en `no-comprobada`; solo acepta el hueco explícito «sin prueba en E3». Los seis requisitos que se habían quedado con la ola que los encontró ahora declaran su ola de cierre; CA-06 y F08 entraron al conjunto exigido de E3, y la aplicabilidad dejó de listar como pendientes 19 requisitos que el registro ya daba por demostrados.

Medido: `ui-faberloom` + `view` + `board` + `notices` 1586 pruebas (3 omitidas, 0 fallan); `mesa-panel.e2e.ts` 10/10; `tsc` cliente y host 0; `build:lib:client` y `build:lib:host` 0; `check-v22` OK en los tres registros; `control.py` en `inventario íntegro` con el control negativo de una ruta inexistente.

## Revisión independiente del 5-dic-2026

Un revisor read-only empezó en `NEEDS_WORK` y encontró cinco defectos, todos corregidos:

- **Atajos sobre la lista archivada.** La lista reutilizaba la referencia de tarjeta, así que `a` o `d` podían aprobar o descartar el ítem que había quedado seleccionado detrás de la vista. Los atajos de tarjeta ahora no corren en `archivados`, con su prueba de regresión.
- **Estado crudo en la tabla de rutinas.** El inspector ya localizaba el estado pero la columna seguía imprimiendo `active`/`paused`; ahora la tabla usa la misma palabra localizada.
- **Barra de alcance y filtros sin efecto.** Archivados mostraba «Tu criterio», la visita y los filtros de la cola. La barra y la visita no se pintan en esa vista y el popover no ofrece filtros que no aplica.
- **Lectura fallida pintada como carga eterna.** Ya corregido antes de la revisión: la vista tiene estado de error propio, pagina de a 60 y la captura espera la respuesta.
- **Hueco del control.** `control.py` aceptaba una prueba vacía (la raíz existe) o un directorio, y el prefijo estaba fijo a E3. Ahora exige un archivo real salvo el hueco «sin prueba en E<entrega>», y `control_test.py` cubre los cuatro casos.

Además se corrigió la prueba del aviso: usa el estado que el host sí produce (`incident`) y comprueba que un aviso sin `itemId` no abre ningún caso.

La captura final en producción deja un solo fallo de contraste en la Mesa y el caso, el logotipo «Faber» a 3,73 (marca), y los dos controles deshabilitados del Espacio a 3,53 (exentos por WCAG). «Descartar» ya no aparece: el token de texto de error lo dejó por encima de 4,5.

## Deuda encontrada, no introducida por este cambio

- `apps/web/tests/mesa-panel.e2e.ts` falla hoy en la siembra (`board.setSeverity` → `BoardRemoteError NETWORK`) y su selector `Mesa de trabajo|Work bench` ya no coincide con la navegación plegable («Work» → «Mesa de trabajo»). Queda como deuda del carril e2e.
- `reminder-v3.client.spec.tsx` falla por una fecha calculada también en HEAD limpio (comprobado con `git stash`).
- “Archivados”, la sexta vista, sigue en el menú y su cuerpo dice “Esta vista se construye en W3.6”. Cae bajo la misma regla que sacó a “Revisar juntos”: o se construye con su productor o se retira del menú.
- A 390 px el bloque Decidir de P13, que es fijo, se superpone a la lista en la captura de página completa. Es comportamiento previo de P13, no de esta corrección.

## Segunda iteración: alineación con `prototipo_v3.html`

La primera iteración corrigió la grilla pero conservó la cola angosta con el detalle al costado y un gauge que v3 ya no dibuja. La referencia vigente es `07_prototipo_react/prototipo_v3.html`, y con ella la Mesa quedó así:

- **Una sola columna** a todo el ancho: la lista ya no comparte pantalla con el detalle.
- **Tarjeta v3**: fila meta (espacio en mayúsculas, chip de verbo, procedencia), título completo en peso 600 y línea de motivo. Columna derecha que atraviesa las tres filas, con «⋯» arriba y la única acción rellena abajo. Radio 4 px y `gap: 6px 12px`, como el prototipo.
- **Sin gauge en la tarjeta**: v3 lo quitó; la prioridad se lee en el orden y su detalle vive en P13. Se eliminaron `mesa-gauge.tsx`, las claves `mesa.gauge.*` y el CSS muerto (`.mesaFoco`, `.mesaPriorityScore`).
- **El caso es una pantalla propia**: abrir una tarjeta o «Revisar» lleva a `foco`, con «← Lo mío» para volver a la cola conservando la selección.

La migración de las pruebas que asumían el detalle junto a la cola forma parte del cambio: `case-p13.client.spec.tsx` abre el caso con el mismo gesto del lector, y `registration.client.spec.tsx` se migró con un helper que abre el ítem antes de afirmar el detalle.

## Verificación

- `tsc -b tsconfig.client.json` y `tsc -b tsconfig.host.json`: 0.
- `packages/client/ui-faberloom/tests`: 527 pruebas, 526 pasan. La única roja es `reminder-v3.client.spec.tsx`, que falla también en HEAD limpio por una fecha calculada; se comprobó con `git stash` y no es de este cambio.
- Cinco pruebas nuevas en `case-p13.client.spec.tsx`: aviso dentro del riel y dos celdas de grilla, puntaje bajo el gauge sin caja independiente, «sin puntaje», apertura del caso desde el cuerpo de la tarjeta y llegada a Decidir desde «Revisar».
- `apps/web/tests/mesa-canvas.e2e.ts` (nuevo): la app ensamblada en Chromium, con capturas en `.artifacts/mesa-canvas-*.png`.
