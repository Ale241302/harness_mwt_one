# Ficha · Abrir fuente, continuar o actuar sobre el correo · W3.2

- Ola y entrega: E3 · W3.2 (menús ⋯ y navegación). Las escrituras del buzón por operación se cierran en W5.4; esta ficha cubre el menú de fila y el retorno.
- Brief de referencia (V3) y lienzo: `V3_03` (correo, menú de fila); el detalle está en el lienzo `SP_F29.dc.html` (7 variantes).
- Estado: `APPROVED` por dirección de diseño el 1-dic-2026. La revisión de diseño independiente y las capturas de producto se hacen en la ola, como pide el §2.4 del plan.
- Objetivo del usuario: abrir la fuente de un dato, continuar una sesión o actuar sobre un correo sin perder el lugar al que vuelve.
- Estado inicial y datos (solo DATOS_EJEMPLO): correo con la OC, página 1 del PDF; gesto 1, y marcar leído agrega una escritura independiente.
- Dónde vive: el menú de la fila de correo y del aviso, y los enlaces del panel de contexto. Se abre desde Abrir, Abrir documento, Ver memoria, Descargar, Abrir conversación y Nueva sesión. Vuelve al mismo lugar, con el foco donde estaba.
- Autoridad: abrir y descargar son lectura; marcar leído y mover a papelera son escrituras en el proveedor y siguen la autoridad de la cuenta; mover a papelera prepara una candidata de lección aparte y no la activa.

## Piel

- Tokens usados (solo nombres): `--dsw-alias-bg-layer-2` para la fila del menú, `--dsw-alias-border-l1` para la separación, `--dsw-alias-label-primary` para la acción, `-tertiary` para el detalle de la operación, `--dsw-alias-label-secondary` para «se escribe en la cuenta», `--dsw-alias-state-warn-primary` para una escritura sin confirmar, `--dsw-alias-state-error-primary` para un fallo del proveedor.
- Mapa de roles a tokens: tabla del §2.5 del plan; sin hexadecimales.
- Tipografía y densidad: el asunto, la cuenta y la carpeta comparten fila; las referencias van en monoespaciada; cada acción del menú mide 44 px.
- Componentes reutilizados: `Menu` para el menú de fila, `Button` para Descargar y Continuar, `ConnectionIndicator` para el estado de la cuenta, `Toast` para Deshacer, `FileTypeIcon` para el adjunto, `MarkdownText` para la memoria.
- Componentes nuevos y motivo: ninguno.

## Estados

- Vacío: fila sin adjunto ni documento: la opción de abrir documento no aparece; no se muestra deshabilitada sin motivo.
- Carga: al abrir una fuente o una sesión, el elemento dice que está abriendo y no bloquea el resto de la lista.
- Error: si el proveedor rechaza la escritura, la fila vuelve a su estado anterior y el motivo queda en la fila.
- Bloqueado: «Marcar aviso leído» sin capacidad acreditada, o una cuenta sin conexión: candado con motivo y sin escritura. Es la variante `por construir` del lienzo.
- Por verificar: la escritura se envió y el proveedor no confirmó: ámbar, con Deshacer y la acción de verificar.
- Pendiente de reconciliar: el correo cambió en otra sesión: se lee de nuevo antes de escribir y se avisa; no se pisa.
- Confirmado: la operación se registró en la cuenta: verde con hora y cuenta, y Deshacer visible hasta salir de la pantalla.

## Interacción

- Acción principal (una): «Abrir» la fuente. Descargar, Continuar, Marcar y Mover viven en el menú de la fila.
- Menú ⋯: Abrir, Abrir documento, Ver memoria, Descargar, Abrir conversación, Nueva sesión, Marcar leído, Mover a papelera, Restaurar. Las nueve las nombra el lienzo; no se agrega ninguna.
- Teclado, foco y atajos: el menú se abre con `Enter` o el botón de la fila; flechas recorren; `Esc` cierra y devuelve el foco a la fila; abrir una fuente devuelve el foco al mismo enlace al volver.
- Teléfono y zoom 200 %: el menú de fila se abre como hoja inferior y no tapa la fila de origen; a 200 % el asunto se corta con puntos suspensivos y el menú sigue completo.
- Movimiento y reduced motion: la hoja del menú no rebota; se apaga con `prefers-reduced-motion`.

## Copy

- Claves existentes: `mesa.document.open`, `mesa.document.link`, `mesa.evidence.mail`, `mesa.origin.mail`, `mesa.origin.mailbox`, `mesa.originContext`, `board.untitled`.
- Claves nuevas: `mail.row.open`, `mail.row.attachment`, `mail.row.memory`, `mail.row.download`, `mail.row.conversation`, `mail.row.newSession`, `mail.row.markRead`, `mail.row.trash`, `mail.row.restore`, `mail.row.writePending`, `mail.row.writeFailed`, `mail.row.restoreToInbox`.
- Texto exacto del lienzo: «Abrir fuente», «abre y vuelve al mismo lugar», «Descargar adjunto o archivo», «Abrir o continuar sesión», «Marcar correo leído / no leído», «Mover correo a papelera», «Restaurar correo», «vuelve a Recibidos (no a la carpeta anterior)».
- Sin guion largo, sin claims, es-AR con «vos».

## Evidencia

- Capturas del lienzo: `capturas/F29-1440x900.png` y `capturas/F29-completo.png`.
- Capturas de la ola: menú de fila, escritura confirmada, escritura por verificar y restaurar, en 1440 y 390.
- Auditoría de tokens: cero literales.
- Teclado y foco: recorrido del menú, apertura de fuente y retorno al mismo enlace; consola y red limpias.
- N1–N10: N1 dentro de Correo y de `AppFrame`; N2 tokens; N3 misma densidad que la lista; N4 cero componentes nuevos; N5 claves de `locales.ts`; N6 cada escritura la autoriza el servidor y el proveedor; N7 cuenta, carpeta, mensaje y resultado quedan en el log; N8 foco y 44 px; N9 se llega desde seis controles reales; N10 sin menú de fila, la lista sigue leyendo.
- A1–A9: contraste, foco, teclado, 390, zoom, claro y oscuro, consola y red, `prefers-reduced-motion`, referencias sin cortar.
- Brecha medida en el lienzo: 27 controles del código llegan al lienzo (spaces 11, email 7, sidebar 3, mesa 2, panel 2, memory 1, propose 1), 22 compatibles y 5 por ajustar; «Marcar aviso leído» es `por construir`. Los ajustes son tres escrituras del buzón: marcar leído, mover a papelera y restaurar.

## Límite declarado

Restaurar un correo lo devuelve a Recibidos, no a la carpeta de la que salió. El lienzo lo dice y D6 no lo promete: se implementa así y se escribe en «¿Dónde quedó?» como destino exacto. Si se quiere la carpeta original, necesita su propio campo y su prueba en W5.4.
