# Ficha · Desde tu última visita · W3.1

- Ola y entrega: E3 · W3.1 (prioridad 1–10 y «desde tu última visita»).
- Brief de referencia (V3) y lienzo: `V3_01` cubre la Mesa; el detalle del resumen está en el lienzo `SP_F19.dc.html` (3 variantes).
- Estado: `APPROVED` por dirección de diseño el 1-dic-2026. La revisión de diseño independiente y las capturas de producto se hacen en la ola, como pide el §2.4 del plan.
- Objetivo del usuario: orientarse al volver, sin reconstruir de memoria todo lo que cambió desde la visita anterior.
- Estado inicial y datos (solo DATOS_EJEMPLO): visita anterior 26-nov 18:10; N pedidos nuevos, M resueltos en la fuente que quedaron por archivar, K que cambiaron de prioridad.
- Dónde vive: el resumen al abrir la Mesa, arriba de la cola. Un gesto abre la lista filtrada en la vista Todo. Vuelve a «Lo mío».
- Autoridad: el resumen no decide nada y no cambia permisos; solo cuenta lo que la persona ya puede ver en su espacio.

## Piel

- Tokens usados (solo nombres): `--dsw-alias-bg-layer-1` para la banda del resumen, `--dsw-alias-border-l1` para su separación, `--dsw-alias-label-primary` para la cifra, `--dsw-alias-label-secondary` para la etiqueta de cada grupo, `--dsw-alias-label-tertiary` para la hora de la visita anterior, `--dsw-alias-state-warn-primary` para la fuente incompleta, `--dsw-alias-state-success-primary` solo para «resueltas» cuando la fuente lo confirma.
- Mapa de roles a tokens: tabla del §2.5 del plan; sin hexadecimales.
- Tipografía y densidad: tres grupos en una fila, con la cifra en `--dsw-font-panel-label-*` y cifras tabulares; la fila mide 44 px; a 1024 los tres grupos siguen en una fila.
- Componentes reutilizados: `Chip` para el estado de cada grupo, `Button` para «Ver», `Tooltip` para el alcance de la cobertura, `StateBlock` para el caso sin visita comparable.
- Componentes nuevos y motivo: uno solo, `SinceLastVisit`, que agrupa los tres conteos y su acceso. No se crea un panel nuevo: la banda va dentro de la Mesa.

## Estados

- Vacío: sin visita anterior, o sin cobertura suficiente, lo dice y no muestra ceros: «todavía no hay una visita con la que comparar».
- Carga: la banda muestra esqueletos por grupo y deja usar el resto de la Mesa; una fuente lenta no bloquea la cola.
- Error: si una fuente falla, ese grupo dice «no disponible» y los otros siguen; el error no se convierte en cero.
- Bloqueado: si la persona no tiene lectura del espacio, la banda no aparece; no se muestra un conteo vacío que insinúe datos.
- Por verificar: «resueltas en la fuente» es una lectura, no una confirmación del sistema: se marca como lectura con su hora y no como hecho.
- Pendiente de reconciliar: si la base de comparación cambió entre la carga y el clic, se avisa y se ofrece recalcular; no se abre una lista vieja.
- Confirmado: cada conteo confirmado por su fuente lleva su hora y su cobertura; el resto queda como lectura.

## Interacción

- Acción principal (una): «Ver las N nuevas». «Revisar para archivar» y «Ver las K» son secundarias.
- Menú ⋯: no aplica; la banda no lleva menú propio.
- Teclado, foco y atajos: un solo tab por grupo; `Enter` abre la lista; `Esc` vuelve a la banda con el foco en el grupo que se abrió; los conteos se anuncian con su etiqueta, no solo con la cifra.
- Teléfono y zoom 200 %: los tres grupos se apilan en una columna, cada uno con su botón; a 200 % no se corta la etiqueta ni se pierde el «Ver».
- Movimiento y reduced motion: la banda no anima al aparecer; el único movimiento es el del foco al volver de la lista.

## Copy

- Claves existentes: `mesa.queue`, `mesa.of`, `mesa.showMore`, `mesa.tab.lista`, `mesa.allSeverities`.
- Claves nuevas: `mesa.since.title`, `mesa.since.none`, `mesa.since.new`, `mesa.since.resolved`, `mesa.since.priority`, `mesa.since.see`, `mesa.since.review`, `mesa.since.partial`.
- Texto exacto del lienzo: «Nuevas N pedidos», «Resueltas en la fuente M por archivar», «Cambiaron de prioridad K», «Ver las N nuevas», «Revisar las M por archivar», «Consulta no cambia nada», «Sin visita comparable lo dice; no muestra ceros», «Una fuente lenta permite consultar el resto de la Mesa».
- Sin guion largo, sin claims, es-AR con «vos».

## Evidencia

- Capturas del lienzo: `capturas/F19-1440x900.png` y `capturas/F19-completo.png`.
- Capturas de la ola: 1440 × 900, 1024 × 768, 390 × 844 y zoom 200 %, en claro y oscuro.
- Auditoría de tokens: cero literales.
- Teclado y foco: recorrido de los tres grupos y vuelta con `Esc`; consola y red limpias.
- N1–N10: N1 dentro de la Mesa y de `AppFrame`; N2 tokens del apartado Piel; N3 misma escala y densidad que la cola; N4 un componente nuevo; N5 claves de `locales.ts`; N6 el conteo sale del servidor con la autoridad de la persona; N7 la consulta no deja rastro de operación porque no opera; N8 foco y 44 px; N9 se llega al abrir la Mesa; N10 apagar el resumen deja la cola intacta.
- A1–A9: contraste, foco, teclado, 390, zoom, claro y oscuro, consola y red, `prefers-reduced-motion`, referencias sin cortar.
- Brecha medida en el lienzo: 0 controles del código llegan a este lienzo y sus 3 variantes son «por construir». La banda y sus tres listas se construyen desde cero; lo único que se reutiliza es la vista Todo y su filtro.
