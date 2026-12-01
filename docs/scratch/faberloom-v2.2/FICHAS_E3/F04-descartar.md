# Ficha · Descartar una propuesta · W3.2 y W3.5

- Ola y entrega: E3 · W3.2 (menú de la tarjeta) y W3.5 (P13); el descarte ya existe con otro nombre desde E1.
- Brief de referencia (V3) y lienzo: `V3_02` y `V3_07` para el menú; el detalle está en el lienzo `SP_F04.dc.html` (1 variante).
- Estado: `APPROVED` por dirección de diseño el 1-dic-2026. La revisión de diseño independiente y las capturas de producto se hacen en la ola, como pide el §2.4 del plan.
- Objetivo del usuario: dejar constancia de por qué esta propuesta no seguirá, sin archivar el caso ni fingir que el trabajo quedó resuelto.
- Estado inicial y datos (solo DATOS_EJEMPLO): proforma versión 2; referente propuesta v1 del 25-nov de la misma OC; motivos cerrados: duplicado, cliente canceló, error en el origen, no me corresponde, se resolvió fuera de FaberLoom u otra razón con nota.
- Dónde vive: «Descartar» en el caso, la tarjeta, la propuesta y «Revisar juntos». Vuelve al caso; si no quedan pedidos, a «Lo mío».
- Autoridad: descartar no ejecuta efectos, no archiva el caso, no cumple otros pedidos y no demuestra por sí solo que el trabajo se resolvió fuera.

## Piel

- Tokens usados (solo nombres): `--dsw-alias-bg-layer-2` para el motivo elegido, `--dsw-alias-border-l2` para la lista de motivos, `--dsw-alias-label-primary` para el motivo sugerido, `-tertiary` para el referente, `--dsw-alias-state-error-primary` para «no se deshace», `--dsw-alias-button-primary-fill` para Descartar.
- Mapa de roles a tokens: tabla del §2.5 del plan; sin hexadecimales.
- Tipografía y densidad: los motivos son filas de 44 px con una línea cada uno; el referente va en monoespaciada y no se parte.
- Componentes reutilizados: `Menu` para «Descartar», `Pill` para el motivo sugerido, `Field` para la nota de «Otra razón», `Button` para confirmar, `ReferenceIcon` y `LinkIcon` para abrir el referente.
- Componentes nuevos y motivo: ninguno. La lista de motivos se resuelve con `Menu` o con el panel de decisión; no se crea un diálogo nuevo.

## Estados

- Vacío: sin motivo elegido, Descartar queda deshabilitado y dice «elegí un motivo»; no se descarta sin motivo.
- Carga: el referente se abre en paralelo y no bloquea la elección; si tarda, el motivo «duplicado» espera con su explicación.
- Error: si el descarte falla, la propuesta sigue abierta y el motivo queda elegido para reintentar.
- Bloqueado: motivo «duplicado» sin referente acreditado: la opción se ve con candado y «falta el referente»; no se ofrece como sugerencia.
- Por verificar: el descarte se registró y el log no confirmó: ámbar con la hora del intento.
- Pendiente de reconciliar: no aplica: el descarte es terminal y no tiene efecto externo.
- Confirmado: «descartada · queda en la historia», y el caso sigue con sus otros pedidos.

## Interacción

- Acción principal (una): Descartar con el motivo elegido.
- Menú ⋯: «Descartar» es la única acción que este lienzo agrega al menú del elemento.
- Teclado, foco y atajos: el menú se recorre con flechas; `Enter` elige motivo; `e` abre la nota de «Otra razón»; `Esc` vuelve sin descartar; el foco vuelve a la tarjeta.
- Teléfono y zoom 200 %: los motivos se apilan a ancho completo; a 200 % el botón de confirmar sigue visible y la lista se desplaza.
- Movimiento y reduced motion: sin animación; el descarte no se celebra ni se anima.

## Copy

- Claves existentes: `mesa.discardReason`, `mesa.discardNote`, `mesa.reason.duplicado`, `mesa.reason.cliente_cancelo`, `mesa.reason.error_origen`, `mesa.reason.no_corresponde`, `mesa.reason.resuelto_fuera`, `mesa.reason.otra`, `mesa.blocked.candidate`.
- Claves nuevas: `mesa.discard.referent`, `mesa.discard.referentMissing`, `mesa.discard.noUndo`, `mesa.discard.suggested`, `mesa.discard.history`.
- Texto exacto del lienzo: «solo esta propuesta; el caso y sus otros pedidos siguen», «Duplicado de la propuesta v1 del 25-nov», «sugerido · ver referente», «Otra razón (pide nota)», «descartada · queda en la historia», «Definitivo: no hay Deshacer», «Vuelve a: Al caso; si no quedan pedidos, a Lo mío».
- Sin guion largo, sin claims, es-AR con «vos».

## Evidencia

- Capturas del lienzo: `capturas/F04-1440x900.png` y `capturas/F04-completo.png`.
- Capturas de la ola: menú, motivo elegido, motivo bloqueado por falta de referente y resultado, en 1440 y 390.
- Auditoría de tokens: cero literales.
- Teclado y foco: recorrido del menú y de la nota; consola y red limpias.
- N1–N10: N1 dentro del caso y de la tarjeta; N2 tokens; N3 filas de 44 px; N4 cero componentes nuevos; N5 claves de `locales.ts`; N6 el servidor rechaza un duplicado sin referente aunque la UI lo ofrezca; N7 el motivo y el referente quedan en el historial; N8 foco y `Esc`; N9 se llega desde cuatro entradas; N10 sin descarte, el caso sigue aprobando.
- A1–A9: contraste, foco, teclado, 390, zoom, claro y oscuro, consola y red, `prefers-reduced-motion`, referencias sin cortar.
- Brecha medida en el lienzo: 3 controles del código llegan al lienzo, todos «ajustar»: hoy se llaman «Rechazar», abren un diálogo y ofrecen «Duplicado» sin exigir referente (`panels.tsx:6994`, `panels.tsx:9158`, `panels.tsx:9305`).

## Decisión de gestos

El lienzo pide 2 gestos para descartar; D5 fijó 3: menú, motivo y confirmar. Se implementa con **3**, decidido el 1-dic-2026. Descartar no tiene Deshacer, alimenta el historial y el tercer gesto es la confirmación: el costo de un descarte equivocado es mayor que un clic. La excepción queda registrada en D5 y el conteo de la ola usa 3.
