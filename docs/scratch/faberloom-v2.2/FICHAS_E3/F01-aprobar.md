# Ficha · Aprobar una propuesta · W3.5

- Ola y entrega: E3 · W3.5 (P13 completa y cierre de E3); el mínimo ya se construyó en W1.4a.
- Brief de referencia (V3) y lienzo: `V3_02` (caso abierto); el detalle está en el lienzo `SP_F01.dc.html` (3 variantes).
- Estado: `APPROVED` por dirección de diseño el 1-dic-2026. La revisión de diseño independiente y las capturas de producto se hacen en la ola, como pide el §2.4 del plan.
- Objetivo del usuario: decidir sobre la propuesta abierta sabiendo exactamente qué va a pasar, sin salir del caso.
- Estado inicial y datos (solo DATOS_EJEMPLO): proforma de una OC de Eguisa, versión 2, huella `a91f…`; control de precio, SKU, total y separación Marluvas/Tecmater, los cuatro en verde; destino, expediente de Eguisa en MWT.ONE; la acción registra, no envía correo; gestos: 1 y el atajo `w`.
- Dónde vive: el detalle del caso, la tarjeta de «Lo mío», «Revisar juntos» y un correo con borrador. Cada control llega con su propio objeto. Vuelve al caso con el foco en el siguiente pedido; «Siguiente caso» es opcional.
- Autoridad: solo quien puede aprobar en ese espacio ve la acción; aprobar no ejecuta efectos por sí solo y el servidor vuelve a autorizar; una versión vieja no se aprueba.

## Piel

- Tokens usados (solo nombres): `--dsw-alias-bg-layer-1` y `-2` del panel Decidir, `--dsw-alias-border-l2` entre bloques, `--dsw-alias-label-primary` para el título de la pieza, `-secondary` para las etiquetas de cada efecto, `-tertiary` para la huella y la hora, `--dsw-alias-state-success-primary` solo en los controles que pasaron, `--dsw-alias-state-warn-primary` para «queda por verificar», `--dsw-alias-state-error-primary` para una lectura que bloquea, `--dsw-alias-button-primary-fill` para Aprobar.
- Mapa de roles a tokens: tabla del §2.5 del plan; sin hexadecimales.
- Tipografía y densidad: el resumen usa la escala del shell; la huella y las referencias van en monoespaciada, sin truncar y sin partirse; el panel Decidir mide 70 % del ancho útil y no se tapa.
- Componentes reutilizados: `Chip` para la etapa y la versión, `Block` para cada efecto, `Button` para Aprobar, `Field` para la confirmación, `DisclosureRow` para Historial y Dibujo, `RiskConfirmation` para la firma cuando el efecto la exige, `Tooltip` para la huella.
- Componentes nuevos y motivo: ninguno. El mínimo de W1.4a ya cubre etapa, versión, efectos, destinatarios, reversibilidad y «queda escrito»; W3.5 los viste con la disposición del lienzo.

## Estados

- Vacío: propuesta sin efectos enumerados: Aprobar queda deshabilitado con el motivo «no hay nada que aprobar»; no se muestra un resumen vacío como si estuviera completo.
- Carga: el panel abre con etapa y versión y una línea por efecto que todavía se resuelve; Aprobar espera.
- Error: una lectura que alimenta la pieza falló: Aprobar se bloquea con el motivo, el sistema y la hora, y una salida para reintentar la lectura o pedir datos.
- Bloqueado: versión vieja, huella cambiada o lectura que decide caída: candado con motivo visible, sin abrir un menú; el botón conserva su lugar.
- Por verificar: decisión recibida y registro reservado: «Cancelar envío pendiente» con el plazo del servidor, nunca «hecho».
- Pendiente de reconciliar: el efecto se confirmó y el resultado no: ámbar, se repara sin reenviar.
- Confirmado: decisión registrada y efecto confirmado: verde con la hora y el identificador; si el envío sigue reservado, sigue en ámbar hasta el plazo.

## Interacción

- Acción principal (una): «Aprobar versión 2». «Aprobar y registrar versión 2» es la misma acción con el efecto incluido; no se muestran las dos juntas.
- Menú ⋯: Historial, Dibujo, quitar un efecto y Pedir corrección. Nada que el lienzo no nombre.
- Teclado, foco y atajos: el foco entra en el panel Decidir al abrirlo; `w` lleva al panel; `Enter` confirma solo cuando la confirmación está marcada; `Esc` cierra sin decidir y devuelve el foco a la tarjeta.
- Teléfono y zoom 200 %: Decidir queda fijo al pie y se alcanza en un toque; a 200 % el resumen se pliega y los efectos siguen legibles sin desborde horizontal.
- Movimiento y reduced motion: sin animación de entrada; el único cambio animado es el del estado del efecto, y se apaga con `prefers-reduced-motion`.

## Copy

- Claves existentes: `mesa.approvePanel`, `mesa.confirmApprove`, `mesa.proposal.version`, `mesa.proposal.versions`, `mesa.proposal.blocked`, `mesa.proposal.approved`, `mesa.approveEffect.title|text|destination|window|confirm`, `mesa.signature.*`, `mesa.effect.pending|pendingText|unknown|unknownText`.
- Claves nuevas: `mesa.approve.what`, `mesa.approve.happens`, `mesa.approve.written`, `mesa.approve.undo`, `mesa.approve.fingerprint`, `mesa.approve.stale`.
- Texto exacto del lienzo: «Qué se aprueba», «Controles», «Qué va a pasar», «Destino», «registra la proforma en MWT.ONE · no envía correo», «Confirmo que las cantidades coinciden con la OC», «Aprobar versión 2», «decisión recibida», «registro reservado», «registrado · o · por verificar», «Cancelar envío pendiente».
- Sin guion largo, sin claims, es-AR con «vos».

## Evidencia

- Capturas del lienzo: `capturas/F01-1440x900.png` y `capturas/F01-completo.png`.
- Capturas de la ola: las seis variantes de pieza en 1440, 1024 y 390, claro y oscuro, con foco.
- Auditoría de tokens: cero literales; el panel no introduce colores propios.
- Teclado y foco: recorrido de la aprobación en un clic y de la confirmación con `w`; consola y red limpias.
- N1–N10: N1 dentro del caso y de `AppFrame`; N2 tokens; N3 escala y monoespaciada del shell; N4 cero componentes nuevos; N5 claves de `locales.ts`; N6 el servidor autoriza aunque la UI oculte; N7 intento, resultado y agregado en el log real; N8 foco y 44 px; N9 se llega desde cuatro entradas reales; N10 apagar P13 deja el mínimo de W1.4a.
- A1–A9: contraste, foco, teclado, 390, zoom, claro y oscuro, consola y red, `prefers-reduced-motion`, referencias sin cortar.
- Brecha medida en el lienzo: 6 controles del código llegan al lienzo (mesa 4, general 2), 2 compatibles y 2 por ajustar; una variante es prototipo y no acredita aprobación de servidor. Los puntos por ajustar están en `panels.tsx:9226` y `panels.tsx:9281`: hoy piden una confirmación aparte y dejan «Autorizar escritura» suelto.
