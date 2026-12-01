# Ficha · Iterar con el agente · W3.5

- Ola y entrega: E3 · W3.5 (P13 completa y cierre de E3); el mínimo de decisión viene de W1.4a.
- Brief de referencia (V3) y lienzo: `V3_02` (caso abierto) y `V3_09` para el estado «en curso»; el detalle está en el lienzo `SP_F03.dc.html` (5 variantes).
- Estado: `APPROVED` por dirección de diseño el 1-dic-2026. La revisión de diseño independiente y las capturas de producto se hacen en la ola, como pide el §2.4 del plan.
- Objetivo del usuario: pedir una nueva redacción, cálculo o búsqueda sobre este caso y volver a decidir con la versión resultante.
- Estado inicial y datos (solo DATOS_EJEMPLO): proforma versión 2, espacio Marluvas; pedido escrito «usá el flete del último pedido de Eguisa»; en curso, ronda 2 de 3; gestos: 3 y `e`; aprobar después añade F01.
- Dónde vive: «Iterar» en el caso o en la tarjeta, el asistente de correo, el chat del espacio y «Iterar con IA». Vuelve al caso con la versión aplicada para revisar.
- Autoridad: iterar no aprueba; la respuesta del agente no concede permisos ni crea efectos; el espacio se elige ahí si falta, y nunca se hereda de otro.

## Piel

- Tokens usados (solo nombres): `--dsw-alias-bg-layer-1` para el panel del pedido, `--dsw-alias-border-l1` para la separación, `--dsw-alias-label-primary` para el pedido, `-tertiary` para la ronda y el espacio, `--dsw-alias-state-warn-primary` para «en curso», `--dsw-alias-state-success-primary` para «listo para comparar», `--dsw-alias-button-primary-fill` para Enviar pedido.
- Mapa de roles a tokens: tabla del §2.5 del plan; sin hexadecimales.
- Tipografía y densidad: el pedido escrito usa `--dsw-font-ui-body-*`; el campo conserva 44 px; la ronda y el espacio van en `--dsw-font-control-*` y no se parten.
- Componentes reutilizados: `Field` para el pedido, `Chip` para espacio y ronda, `Button` para Enviar y Cancelar, `DiffBlock` para comparar la versión 3, `StateBlock` para el estado en curso, `RiskConfirmation` para aplicar sobre otra versión.
- Componentes nuevos y motivo: ninguno. La comparación y el estado ya existen; lo que cambia es su disposición dentro del caso.

## Estados

- Vacío: sin pedido escrito, Enviar queda deshabilitado y el campo dice qué espera; no se envía un pedido vacío.
- Carga: «en curso» con la ronda y el tiempo; el pedido y el borrador quedan visibles y Cancelar está disponible.
- Error: si el agente falla, el resultado dice qué falló y conserva el pedido; reintentar es una decisión, no un reintento automático.
- Bloqueado: sin espacio elegido, o con el espacio en pausa, el envío se bloquea con candado y motivo; «si falta, se elige aquí» es la salida.
- Por verificar: hubo respuesta y no se pudo aplicar: el resultado queda disponible para comparar y no se aplica solo.
- Pendiente de reconciliar: la versión cambió mientras el agente trabajaba: se compara y se elige, sin pisar la versión nueva.
- Confirmado: la versión 3 se aplicó y el caso queda «listo para revisar, sin aprobar»; verde solo cuando el servidor lo devolvió.

## Interacción

- Acción principal (una): «Enviar pedido».
- Menú ⋯: «Cancelar iteración» y «Comparar y aplicar versión 3», que el lienzo nombra.
- Teclado, foco y atajos: `e` entra al pedido; `Ctrl+Enter` envía; `Esc` cierra sin perder lo escrito; el foco vuelve al pedido o al botón Iterar según cómo se salió.
- Teléfono y zoom 200 %: el pedido ocupa el ancho y la ronda se muestra en la misma línea; a 200 % el botón Enviar sigue visible.
- Movimiento y reduced motion: el indicador de ronda no gira ni pulsa; si se anima, es solo opacidad y se apaga con `prefers-reduced-motion`.

## Copy

- Claves existentes: `mesa.iterate`, `mesa.iteration.live`, `mesa.iteration.remaining`, `mesa.iteration.minutes`, `mesa.iteration.roundLimit`, `mesa.iteration.draftHint`, `mesa.iteration.apply`, `mesa.iteration.applyTitle`, `mesa.iteration.applyText`, `mesa.iteration.candidateAsk`, `mesa.iteration.noSpaceChat`.
- Claves nuevas: `mesa.iterate.prompt`, `mesa.iterate.send`, `mesa.iterate.cancel`, `mesa.iterate.round`, `mesa.iterate.spaceMissing`, `mesa.iterate.applied`, `mesa.iterate.compare`.
- Texto exacto del lienzo: «Pedido al agente», «Estado en curso · ronda 2 de 3», «Espacio Marluvas (si falta, se elige aquí)», «Enviar pedido», «Cancelar iteración», «Comparar y aplicar versión 3», «aplicado: vuelve listo para revisar, sin aprobar», «El límite de rondas no se elude reiniciando silenciosamente el trabajo».
- Sin guion largo, sin claims, es-AR con «vos».

## Evidencia

- Capturas del lienzo: `capturas/F03-1440x900.png` y `capturas/F03-completo.png`.
- Capturas de la ola: pedido vacío, en curso, error, bloqueado por espacio y comparación, en 1440 y 390.
- Auditoría de tokens: cero literales.
- Teclado y foco: recorrido de `e`, envío, cancelación y retorno; consola y red limpias.
- N1–N10: N1 dentro del caso y del chat del espacio; N2 tokens; N3 escala del shell; N4 cero componentes nuevos; N5 claves de `locales.ts`; N6 el servidor exige espacio y autoridad, y el texto del agente no concede nada; N7 la ronda, el pedido y el resultado quedan en el log; N8 foco y 44 px; N9 se llega desde cuatro entradas reales; N10 sin iteración, el caso sigue aprobando con el mínimo.
- A1–A9: contraste, foco, teclado, 390, zoom, claro y oscuro, consola y red, `prefers-reduced-motion`, referencias sin cortar.
- Brecha medida en el lienzo: 39 controles del código llegan al lienzo (email 21, mesa 13, spaces 4, general 1) y 38 son compatibles; una variante es prototipo porque `onIterate` no acredita iteración persistente. La iteración existe; lo que falta es su superficie en el caso y el estado de ronda.
