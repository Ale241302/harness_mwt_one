# Ficha · Corregir y decidir · W3.5

- Ola y entrega: E3 · W3.5 (P13 completa y cierre de E3); el mínimo de decisión viene de W1.4a.
- Brief de referencia (V3) y lienzo: `V3_02` (caso abierto); el detalle está en el lienzo `SP_F02.dc.html` (3 variantes).
- Estado: `APPROVED` por dirección de diseño el 1-dic-2026. La revisión de diseño independiente y las capturas de producto se hacen en la ola, como pide el §2.4 del plan.
- Objetivo del usuario: corregir el contenido y decidir sin salir del caso, sin pisar el trabajo de otra pestaña.
- Estado inicial y datos (solo DATOS_EJEMPLO): proforma versión 2, campo «Flete»; antes «flete estándar Marluvas», después «flete del último pedido de Eguisa»; total recalculado; borrador guardado en el servidor a las 10:22; gestos: `e`, 1 y `w`.
- Dónde vive: «Corregir aquí» en el caso, «Corregir» en un efecto y «Restaurar revisión» en un borrador de correo. Vuelve al caso con la versión nueva.
- Autoridad: corregir no aprueba; el guardado conserva la base y la versión; «Usar esto siempre» prepara una lección aparte y no la activa al corregir este caso.

## Piel

- Tokens usados (solo nombres): `--dsw-alias-bg-layer-2` para el campo editable, `--dsw-alias-border-l4` para el foco del campo, `--dsw-alias-label-primary` para el valor, `-tertiary` para la marca de «antes», `--dsw-alias-state-warn-primary` para «cambió la base», `--dsw-alias-state-success-primary` para «guardado en el servidor», `--dsw-alias-button-primary-fill` para Aprobar versión 3.
- Mapa de roles a tokens: tabla del §2.5 del plan; sin hexadecimales.
- Tipografía y densidad: el par antes/después usa cifras tabulares; el campo editable conserva la altura de fila de 44 px; la marca de hora va en `--dsw-font-control-*`.
- Componentes reutilizados: `Field` para el campo en su lugar, `DiffBlock` para antes/después, `Chip` para la versión, `Button` para Aprobar y para «Usar esto siempre», `Toast` para «borrador guardado».
- Componentes nuevos y motivo: ninguno. El campo en su lugar se resuelve con `Field` y el diff con `DiffBlock`; si el diff no alcanza, se justifica en la ola antes de crear otro.

## Estados

- Vacío: campo sin valor previo: se muestra vacío con «sin valor anterior», no con un cero ni con un ejemplo.
- Carga: al abrir, el borrador y la base se leen juntos; Aprobar espera a que la base esté fresca.
- Error: si el guardado falla, el valor vuelve al último guardado y el motivo queda junto al campo; la base se conserva.
- Bloqueado: la propuesta está aprobada o la versión cambió: el campo se ve con candado y «esta versión ya no se corrige», con la salida a la versión vigente.
- Por verificar: el borrador se guardó y la respuesta no llegó: «guardado por confirmar» con la hora del intento.
- Pendiente de reconciliar: otra pestaña cambió la base: se muestran los dos cambios, se elige y no se pierde ninguno.
- Confirmado: el servidor devuelve la versión nueva con base y hora: «borrador guardado» y la versión 3 disponible para aprobar.

## Interacción

- Acción principal (una): «Aprobar versión 3». «Usar esto siempre» es secundaria y no compite.
- Menú ⋯: «Restaurar revisión» y «Usar esto siempre»; no se agrega nada más.
- Teclado, foco y atajos: `e` entra al campo; `Enter` guarda y `Esc` cancela el campo sin perder el borrador; `w` lleva al panel de decisión; el foco vuelve al campo corregido.
- Teléfono y zoom 200 %: el par antes/después se apila y el campo ocupa el ancho; a 200 % el botón de aprobar sigue visible al pie.
- Movimiento y reduced motion: el recálculo del total no anima los números; solo se resalta el campo cambiado, y sin transición si la persona lo pidió.

## Copy

- Claves existentes: `mesa.draftSaved`, `mesa.iteration.draftHint`, `mesa.proposal.version`, `mesa.approvePanel`, `mesa.confirmApprove`, `mesa.iteration.otherTab`, `mesa.iteration.otherTabText`.
- Claves nuevas: `mesa.edit.before`, `mesa.edit.after`, `mesa.edit.recalculated`, `mesa.edit.baseChanged`, `mesa.edit.keepBoth`, `mesa.edit.useAlways`, `mesa.edit.savedAt`.
- Texto exacto del lienzo: «Antes», «Después», «Controles recalculados», «total actualizado», «borrador en servidor · 10:22», «Aprobar versión 3», «Usar esto siempre para Eguisa», «si otra pestaña cambió la base: ambos cambios a la vista», «prepara una lección aparte (F12); no la activa».
- Sin guion largo, sin claims, es-AR con «vos».

## Evidencia

- Capturas del lienzo: `capturas/F02-1440x900.png` y `capturas/F02-completo.png`.
- Capturas de la ola: campo, diff y conflicto de base en 1440, 1024 y 390, claro y oscuro.
- Auditoría de tokens: cero literales.
- Teclado y foco: recorrido de `e`, guardado, `Esc` y retorno; consola y red limpias.
- N1–N10: N1 dentro del caso; N2 tokens; N3 cifras tabulares; N4 ningún componente nuevo; N5 claves de `locales.ts`; N6 `boardSaveEdits` conserva la base y el servidor rechaza una base vieja; N7 el borrador y su versión quedan en el log; N8 foco y 44 px; N9 se llega desde el caso, el efecto y el correo; N10 sin corrección en su lugar, el mínimo de W1.4a sigue aprobando.
- A1–A9: contraste, foco, teclado, 390, zoom, claro y oscuro, consola y red, `prefers-reduced-motion`, referencias sin cortar.
- Brecha medida en el lienzo: 5 controles del código llegan al lienzo (general 2, mesa 2, email 1), 3 compatibles; una variante es prototipo. `boardSaveEdits` ya conserva la base y la versión; lo que falta es la superficie y el aviso de conflicto.
