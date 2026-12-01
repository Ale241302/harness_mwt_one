# Ficha · Resolver una versión nueva que llegó · W3.5

- Ola y entrega: E3 · W3.5 (P13 completa y cierre de E3); la versión N+1 y la invalidación de la N vienen de W1.4a.
- Brief de referencia (V3) y lienzo: `V3_02`; el detalle está en el lienzo `SP_F22.dc.html` (2 variantes).
- Estado: `APPROVED` por dirección de diseño el 1-dic-2026. La revisión de diseño independiente y las capturas de producto se hacen en la ola, como pide el §2.4 del plan.
- Objetivo del usuario: decidir qué contenido revisar cuando llegó otra propuesta mientras trabajaba, sin perder su borrador ni el trabajo de otra pestaña.
- Estado inicial y datos (solo DATOS_EJEMPLO): proforma vigente v2, candidata v3 y borrador propio; diferencias en flete y total; el borrador se conserva; gestos: 2, y aprobar el efecto añade F01.
- Dónde vive: el aviso «llegó una versión nueva» en el caso o en el borrador. Vuelve al caso, y la decisión de aprobar sigue en F01.
- Autoridad: adoptar contenido no aprueba ni envía; no se ofrece un Deshacer que descarte trabajo más reciente de otra pestaña o persona.

## Piel

- Tokens usados (solo nombres): `--dsw-alias-bg-layer-2` para el bloque de diferencias, `--dsw-alias-border-l2` para la separación, `--dsw-alias-label-primary` para cada versión, `-tertiary` para los identificadores y el hash, `--dsw-alias-state-warn-primary` para «tu borrador se conserva», `--dsw-alias-button-primary-fill` para usar la versión nueva.
- Mapa de roles a tokens: tabla del §2.5 del plan; sin hexadecimales.
- Tipografía y densidad: el hash y la versión van en monoespaciada, sin truncar; la fila de diferencias mide 44 px y el total usa cifras tabulares.
- Componentes reutilizados: `DiffBlock` para las diferencias, `Chip` para la versión, `Button` para las dos salidas, `Tooltip` para el hash, `RiskConfirmation` para adoptar sobre un borrador con cambios propios.
- Componentes nuevos y motivo: ninguno. El aviso y la comparación ya existen; cambia su entrada en el caso.

## Estados

- Vacío: sin candidata, el aviso no aparece; no se muestra un aviso vacío ni un «0 diferencias».
- Carga: la candidata se compara contra la vigente y el borrador; mientras compara, las dos acciones esperan.
- Error: si la candidata no se puede leer, el aviso dice qué falta y deja seguir con la vigente.
- Bloqueado: la candidata está desactualizada o la versión vigente cambió otra vez: candado con motivo y la salida a la versión vigente.
- Por verificar: se adoptó el contenido y el servidor no confirmó: ámbar; aprobar sigue bloqueado hasta confirmar.
- Pendiente de reconciliar: el borrador propio y la candidata se tocaron a la vez: se muestran los dos y se elige, sin descartar ninguno.
- Confirmado: «adoptada» o «conservada», con la versión resultante; después se decide en F01.

## Interacción

- Acción principal (una): «Usar la versión nueva». «Quedarme con la actual» es la salida secundaria, con el mismo peso visual que un botón de borde.
- Menú ⋯: no aplica; el aviso tiene dos salidas y ninguna más.
- Teclado, foco y atajos: el foco entra en el aviso al aparecer; `Tab` recorre diferencias y salidas; `Enter` elige; `Esc` deja el aviso sin resolver y lo mantiene visible.
- Teléfono y zoom 200 %: las diferencias se apilan por campo y las dos salidas quedan al pie; a 200 % el hash se mantiene entero.
- Movimiento y reduced motion: el aviso no entra animado; si aparece, es un cambio de estado y se apaga con `prefers-reduced-motion`.

## Copy

- Claves existentes: `mesa.candidate`, `mesa.adopt`, `mesa.keep`, `mesa.foreignDraft`, `mesa.foreignDraftText`, `mesa.takeControl`, `mesa.iteration.otherTab`, `mesa.iteration.otherTabText`, `mesa.iteration.candidateAsk`, `mesa.proposal.versions`, `mesa.proposal.revision`.
- Claves nuevas: `mesa.candidate.diff`, `mesa.candidate.draftKept`, `mesa.candidate.after`, `mesa.candidate.stale`, `mesa.candidate.reconcile`.
- Texto exacto del lienzo: «Diferencias flete y total», «Tu borrador conservado», «Usar la versión nueva», «Quedarme con la actual», «adoptada o conservada · luego se decide en F01», «Sin Deshacer que borre trabajo de otra pestaña», «adoptar contenido no aprueba ni envía».
- Sin guion largo, sin claims, es-AR con «vos».

## Evidencia

- Capturas del lienzo: `capturas/F22-1440x900.png` y `capturas/F22-completo.png`.
- Capturas de la ola: aviso, diferencias, adoptada y conservada, en 1440 y 390.
- Auditoría de tokens: cero literales.
- Teclado y foco: recorrido del aviso y de las dos salidas, incluido `Esc` sin resolver; consola y red limpias.
- N1–N10: N1 dentro del caso; N2 tokens; N3 hash en monoespaciada; N4 cero componentes nuevos; N5 claves de `locales.ts`; N6 el servidor decide si la candidata sigue vigente; N7 la adopción queda en el historial de versiones; N8 foco y 44 px; N9 se llega desde el aviso del caso y del borrador; N10 sin aviso, la aprobación sigue en F01.
- A1–A9: contraste, foco, teclado, 390, zoom, claro y oscuro, consola y red, `prefers-reduced-motion`, referencias sin cortar.
- Brecha medida en el lienzo: 6 controles del código llegan al lienzo (mesa 4, general 2), 4 compatibles; una variante es prototipo y no acredita resolución persistente. La resolución existe en el dominio; falta su superficie en el caso.
