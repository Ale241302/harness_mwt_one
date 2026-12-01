# Ficha · Envío pendiente o incierto · W3.5

- Ola y entrega: E3 · W3.5 (P13 completa y cierre de E3); el contrato de operación viene de W1.4b.
- Brief de referencia (V3) y lienzo: `V3_02` y `V3_09`; el detalle está en el lienzo `SP_F21.dc.html` (8 variantes).
- Estado: `APPROVED` por dirección de diseño el 1-dic-2026. La revisión de diseño independiente y las capturas de producto se hacen en la ola, como pide el §2.4 del plan.
- Objetivo del usuario: resolver un envío pendiente o un resultado incierto sin duplicarlo y sin dar por hecho lo que el sistema no confirmó.
- Estado inicial y datos (solo DATOS_EJEMPLO): «Registrar proforma v2 en MWT.ONE»; estado reservado, sale 10:41; motor Mesa; versión 2; gesto 1 y el servidor decide si el envío todavía es elegible.
- Dónde vive: el efecto del caso, la tira de avisos y la tarjeta; se abre desde Revertir, Verificar si se envió, Reintentar, Cancelar efecto, Reconciliar y Sí/No se envió. Vuelve al caso.
- Autoridad: cancelar una reserva no retira un mensaje entregado; reintentar es otra decisión con la autoridad vigente; corregir un efecto externo prepara una propuesta nueva.

## Piel

- Tokens usados (solo nombres): `--dsw-alias-bg-layer-2` para la fila del efecto, `--dsw-alias-border-l2` entre renglones, `--dsw-alias-label-primary` para el estado, `-secondary` para el plazo, `-tertiary` para el motor y la versión, `--dsw-alias-state-warn-primary` para «por verificar» y «pendiente de reconciliar», `--dsw-alias-state-success-primary` para «confirmado», `--dsw-alias-state-error-primary` para «falló», `--dsw-alias-button-primary-fill` para Cancelar envío pendiente.
- Mapa de roles a tokens: tabla del §2.5 del plan; sin hexadecimales.
- Tipografía y densidad: la hora del plazo va con cifras tabulares; el estado y el destinatario comparten fila sin truncarse; el botón mide 44 px.
- Componentes reutilizados: `Chip` para el estado, `Button` para Cancelar, Consultar y Reintentar, `Field` para el resultado de la consulta, `Tooltip` para la elegibilidad, `DisclosureRow` para la evidencia, `StateBlock` para «sin evidencia».
- Componentes nuevos y motivo: ninguno. Los estados y sus acciones ya existen; lo que se agrega es su lectura por destinatario dentro del panel.

## Estados

- Vacío: efecto sin resultado registrado: se muestra «sin resultado» y la acción de consultar, no un estado inventado.
- Carga: reservado y a la espera: hora de salida y plazo visibles; Cancelar habilitado solo si el servidor lo permite.
- Error: el motor falló al registrar: «falló» en rojo con el motivo y el reintento solo si el sistema confirmó que no salió.
- Bloqueado: reintento sobre un efecto sin resultado confirmado o motor sin capacidad: candado con motivo y sin botón activo. Es el caso de la variante «Reintentar un paso de corrida», que el lienzo declara bloqueada por el motor de rutinas.
- Por verificar: se envió y no hay confirmación: aviso con círculo a medio llenar, ámbar, y la acción de conciliar.
- Pendiente de reconciliar: el efecto se confirmó y el registro del resultado no: ámbar, se repara sin reenviar.
- Confirmado: resultado por destinatario con hora y prueba: verde, y sin acción de reintento.

## Interacción

- Acción principal (una): la que el estado habilita: Cancelar envío pendiente, o Conciliar cuando el estado es incierto.
- Menú ⋯: «Consultar evidencia», «Reintentar» y «Pedir corrección». Reintentar no aparece como acción principal.
- Teclado, foco y atajos: `Enter` ejecuta la acción habilitada; `e` abre la evidencia; `Esc` cierra sin actuar; el foco vuelve al efecto del caso.
- Teléfono y zoom 200 %: estado, plazo y acción en una columna; a 200 % el plazo no se corta y la acción queda al pie.
- Movimiento y reduced motion: el tiempo restante no anima ni pulsa; con `prefers-reduced-motion` no hay transición de estado.

## Copy

- Claves existentes: `mesa.effect.pending|pendingText|unknown|unknownText|failed|failedText`, `mesa.effect.action|destination|idempotency|revert|revertTitle|revertText`, `mesa.effect.reconcile|reconcileTitle|reconcileText|confirmReconcile|reconcileNoProbe`, `mesa.effect.retry|retryTitle|retryText|retryBlocked`, `mesa.effect.probe.*`, `mesa.effect.outcome.*`, `mesa.effect.correct`, `mesa.effect.remaining`, `mesa.effect.alert.late|orphan`.
- Claves nuevas: `mesa.effect.window`, `mesa.effect.eligible`, `mesa.effect.notEligible`, `mesa.effect.byDestination`, `mesa.effect.noResult`.
- Texto exacto del lienzo: «Estado reservado · sale 10:41», «Motor Mesa», «Versión 2», «Cancelar envío pendiente», «Consultar evidencia y conciliar», «Reintentar (solo si es elegible)», «Lo entregado no se deshace», «Reintentar aparece solo con resultado confirmado «no salió» y motor que evita duplicados; nunca por un timeout».
- Sin guion largo, sin claims, es-AR con «vos».

## Evidencia

- Capturas del lienzo: `capturas/F21-1440x900.png` y `capturas/F21-completo.png`.
- Capturas de la ola: reservado, incierto, confirmado, fallido y bloqueado por motor, en 1440 y 390.
- Auditoría de tokens: cero literales.
- Teclado y foco: recorrido de cancelar, conciliar y reintentar; consola y red limpias.
- N1–N10: N1 dentro del caso y de la tira de avisos; N2 tokens; N3 cifras tabulares; N4 cero componentes nuevos; N5 claves de `locales.ts`; N6 el servidor decide la elegibilidad y rechaza el reintento no elegible; N7 intento, resultado y agregado en el log real; N8 foco y 44 px; N9 se llega desde seis controles reales; N10 sin P13, el efecto sigue visible en la tarjeta.
- A1–A9: contraste, foco, teclado, 390, zoom, claro y oscuro, consola y red, `prefers-reduced-motion`, referencias sin cortar.
- Brecha medida en el lienzo: 11 controles del código llegan al lienzo (mesa 9, routines 2), 7 compatibles y 4 por ajustar; una variante está bloqueada por el motor de rutinas. Los ajustes están en `panels.tsx:6479` (cancelar efecto de una corrida no es la misma reserva con plazo), `panels.tsx:6491` (reconciliar solo marca `needs_review`), `panels.tsx:9129` y `panels.tsx:9445`.
