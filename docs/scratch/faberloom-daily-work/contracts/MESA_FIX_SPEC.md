# Mesa de trabajo y navegación tarjeta → caso P13

Referencia de implementación medida. `Mesa.html` fija composición, densidad, copy y orden; `MesaCaso.html` y `SP_F01.html` fijan los destinos; V3 fija la reducción de acciones; `LINEA_DE_DISENO.md` fija los tokens Faro. No se copian hexadecimales, Inter, avisos de auditoría ni datos ilustrativos.

## 1. Marco y orden de la página

- Contenedor: `max-width: 1240px`, centrado, `padding: 24px 24px 32px`, bloques separados por `18px`. El contenido usa una sola columna.
- Orden DOM: cabecera; banda «Desde tu última visita»; bandas de estado que correspondan; filtros; encabezado «Lo mío»; tarjetas; pie de lista; grupo plegado «Avisos automáticos».
- Tarjetas: una columna, orden descendente por prioridad efectiva y `gap: 8px`. Los elementos sin puntaje conservan su tarjeta; la etiqueta `sin puntaje` no crea una tarjeta adicional ni una fila independiente.
- Radios y color: tarjeta y panel `12px`, control `8px`, chip `999px`; superficies, texto, bordes y estados usan tokens Faro. La banda «Ejemplos ilustrativos» del canvas no forma parte del producto.

## 2. Anatomía obligatoria de la tarjeta

```css
.case {
  display: grid;
  grid-template-columns: 52px 1fr auto;
  gap: 14px;
  align-items: center;
  padding: 12px 14px;
  border-radius: 12px;
}
```

- Fondo `--dsw-alias-bg-layer-1`; texto principal `--dsw-alias-label-primary`. La celda central lleva `min-width: 0` para permitir ajuste de línea.
- Celda 1, izquierda: un solo contenedor centrado con el SVG de certeza y su etiqueta o puntaje.
- Celda 2, centro: línea de espacio y título, fila de chips y línea de motivo, en ese orden DOM.
- Celda 3, derecha: acción principal rellena y botón «⋯», en ese orden DOM. El botón «⋯» se alinea arriba a la derecha dentro de esta celda.
- Borde izquierdo por tipo: `3px` con el acento Faro de acción para `Decidir`; `3px` con `--dsw-alias-state-error-primary` para `Aviso grave`; sin borde izquierdo para `Hacer`, `Esperando` y tipos neutros. El chip de verbo repite el estado, por lo que el color nunca es la única señal.
- **No puede existir una caja vacía con borde ni un número suelto encima o al lado del título.** Tampoco se agrega una cuarta celda, una cabecera interna o una fila independiente para la prioridad.

## 3. Celda izquierda: certeza y puntaje

- SVG visible: `width="40"`, `height="26"`, `viewBox="0 0 84 52"`. Conserva el arco `M8 46 A34 34 0 0 1 76 46`, `fill="none"`, `stroke-width="10"` y `stroke-linecap="round"`; el trazo usa el token de borde Faro, no el hexadecimal del canvas.
- Sin puntaje: debajo del SVG aparece exactamente `sin puntaje`, en `10px`, peso `400`, alineado al centro y con `--dsw-alias-label-tertiary`. No se inventa un cero, una aguja ni un porcentaje.
- Con puntaje: el número reemplaza a `sin puntaje` en esa misma posición, centrado, en `13px` y peso `700`. No se muestran simultáneamente dos números.
- Una prioridad de 1 a 10 se presenta como el entero de prioridad efectiva debajo del gauge: el ajuste del usuario manda si existe; si no, se usa el valor del sistema. Ejemplo de salida: `8`, con nombre accesible `Prioridad efectiva: 8 de 10`. El detalle «sistema 7 · tu ajuste 8» pertenece a P13, no a la tarjeta.
- La prioridad no se convierte en porcentaje ni genera una fila propia. Si falta el cálculo, se muestra `sin puntaje`; nunca una cifra inferida.

## 4. Celda central: lectura y enlaces

1. Línea `.t`: chip de espacio seguido del título, con peso `600`. El chip de espacio es informativo, no un botón. El título es siempre un enlace y abre P13 con el `item.id` de esa tarjeta; no abre F01 ni ejecuta la acción principal.
2. Fila `.chips`: `display: flex`, `flex-wrap: wrap`, `gap: 6px`, `margin-top: 4px`. Contiene chip de verbo, contexto del asunto cuando existe y fuente como icono más palabra. Los chips de la Mesa son informativos salvo que tengan un destino de objeto implementado.
3. Línea `.why`: `margin-top: 3px`, `12px`, `--dsw-font-caption`, `--dsw-alias-label-tertiary`; explica por qué está en la lista y quién sigue. No sustituye al título ni oculta la fuente.

El título y las referencias pueden ajustarse a varias líneas. Cada referencia `Exp.`, `PF`, `OC`, `AWB` o `NF` usa `--dsw-font-data` y permanece indivisible.

## 5. Celda derecha: una acción y menú

- **Regla de resolución:** cada tarjeta muestra exactamente una acción rellena y un botón icono «⋯»; toda segunda acción visible en `Mesa.html` se traslada al menú y no se duplica como botón de contorno.
- Ejemplos: «Revisar y enviar» deja «Iterar» en «⋯»; «Ver análisis» deja «Descartar»; «Subir» deja «Recordarme»; «Insistir» deja «Responder al cliente». En una tarjeta grave, «Ver qué pasó» deja «Pedir corrección» en el menú.
- Grupo `.acts`: flex, `gap: 6px`, `justify-content: flex-end`, `align-items: center`, `align-self: stretch`, `flex-wrap: wrap`; ocupa la celda derecha. La acción queda verticalmente centrada y «⋯» usa `align-self: flex-start` para conservar su alineación superior.
- Botón de texto: `min-height: 36px` en escritorio, `padding: 0 12px`, radio `8px`, `13px`, `white-space: nowrap`. «⋯» tiene nombre accesible `Más acciones de la tarea`. En puntero grueso, ambos objetivos miden al menos `44 × 44px`.
- La acción rellena usa `--dsw-alias-button-primary-fill`. Ninguna tarjeta tiene dos rellenos, dos contornos o un enlace adicional de acción.
- «⋯» abre un menú de `320px` anclado al botón. Las filas muestran etiqueta a la izquierda y conteo real de clics en gris a la derecha cuando ese dato existe. El menú incluye únicamente acciones V3 aplicables al elemento: recordatorios, fecha y hora, prioridad, mover, reasignar, archivar, guardar sin aprobar, pausar la rutina, recordar como regla, convertir en rutina y pedir a otro espacio.

## 6. Regiones fuera de la tarjeta

### Cabecera

- Flex con `flex-wrap: wrap`, `justify-content: space-between`, `align-items: flex-end`, `gap: 14px`.
- Izquierda: línea secundaria `Muito Work · FaberLoom`, en `13px`, y H1 `Mesa de trabajo` con `--dsw-font-screen-title`. La sección inferior conserva el nombre `Lo mío`.
- Derecha: `Vista: Por prioridad ▾`, etiqueta removible del filtro activo y botón de contorno `Conversar`. Las pestañas del canvas se sustituyen por ese selector de vista; no se renderizan dos sistemas de navegación.
- El selector abre un popover de `420px` con vistas, `Incluir resueltas` y filtros de espacio, cliente y prioridad. Solo se ofrecen vistas con destino o estado implementado.

### «Desde tu última visita» y estados

- Banda con `padding: 12px 16px`, `gap: 12px` y radio `12px`. Incluye fecha y hora, los tres conteos como enlaces y `Lectura completa` con su marca temporal cuando existe.
- Los enlaces de `nuevas`, `resueltas en la fuente` y `cambiaron de prioridad` aplican cada uno su conjunto filtrado; los valores proceden de datos, no del texto de ejemplo.
- Después aparecen, solo si existen, la banda `Grave` con `Ver qué pasó` y la banda neutra de pendientes de clasificación o espacio con `Clasificar` y `Confirmar espacios`. La contención grave es automática y no agrega un botón `Contener`.

### Filtros y sección

- Fila de filtros: flex, `flex-wrap: wrap`, `gap: 8px`, alineación centrada. Primer grupo `Lo que te piden:` con `Decidir`, `Hacer`, `Esperando vencido`, `Aviso grave`; segundo grupo `Espacio:` separado por `margin-left: 12px`, con `Todos` y los espacios disponibles.
- Los chips de filtro miden `13px`, `padding: 5px 11px`; son botones con `aria-pressed`, no `<span>` inertes. `Todos` limpia únicamente el filtro de espacio. El filtro activo aparece también como etiqueta removible en la cabecera.
- Encabezado `.sh`: flex, `justify-content: space-between`, `align-items: baseline`, `margin-top: 6px`. H2 `Lo mío` con `--dsw-font-panel-label`; a la derecha, la explicación del canvas en `12px`. La lista y su encabezado usan `gap: 8px`.

### Pie y avisos automáticos

- Después de la última tarjeta: `{visibles} de {total} pendientes` en texto apagado y enlace `Mostrar más`. El enlace agrega el siguiente bloque en el mismo orden y actualiza el conteo.
- Después del pie, nunca mezclado con las tarjetas: grupo separado, plegado por defecto, `padding: 14px`, radio `12px`, con `Avisos automáticos · {total} · {fuente A} {n} · {fuente B} {n}`. Su encabezado es un botón con `aria-expanded="false"` que expande y contrae ese grupo.

## 7. Contrato de interacción

| Control | Resultado obligatorio |
|---|---|
| Título de tarjeta | Llama al handler de apertura de caso con `item.id`; carga ese mismo asunto en P13. |
| `← Lo mío` en P13 | Vuelve a la Mesa conservando vista, filtros, posición de lectura y foco en el título de origen. |
| `Revisar` o `Revisar registro` | Abre F01, equivalente a `SP_F01.html#v-aprobar`, con propuesta, versión y huella del elemento. Navegar no aprueba ni registra. |
| Acción principal distinta de `Revisar` | Abre su flujo existente: `Subir` a carga, `Insistir` a respuesta, `Ver análisis` al análisis y `Ver qué pasó` al incidente. Si el flujo no existe, se omite el botón. |
| «⋯» | Abre o cierra el menú contextual de esa tarjeta; `Escape` cierra y devuelve el foco al mismo botón. |
| Opción de «⋯» | Ejecuta su handler real o abre su subflujo. Una opción sin implementación se elimina; no se deja como adorno ni como `TODO` invisible. |
| `Vista: Por prioridad ▾` | Abre el popover de vista y filtros; una selección cambia la vista real y el nombre del control. |
| Etiqueta de filtro `×` | Quita ese filtro, mantiene la vista y devuelve el foco a la tarjeta que corresponda. |
| Chip de filtro | Aplica o retira su filtro y actualiza lista, conteo y `aria-pressed`. |
| Conteo de «Desde tu última visita» | Filtra por la clase de cambio indicada; ningún conteo es texto con apariencia de enlace sin destino. |
| `Conversar` | Abre la conversación con el contexto actual de la Mesa. |
| `Ver qué pasó`, `Clasificar`, `Confirmar espacios` | Abren sus respectivos flujos de incidente, clasificación o confirmación de espacios. |
| `Mostrar más` | Añade pendientes sin reiniciar la lista ni perder el foco. |
| `Avisos automáticos` | Expande o contrae el grupo inferior sin alterar el orden de prioridad de «Lo mío». |

P13 conserva sus seis zonas. Desde F01, el regreso definido por `SP_F01.html` vuelve al caso y enfoca el siguiente pedido; no regresa directamente a una tarjeta distinta ni abre otra confirmación para la misma decisión.

Todos los controles admiten teclado, foco visible `2px` con `outline-offset: 1px`, `Enter` o `Space`, y cierre con `Escape` cuando abren una capa. La lista presenta estados de carga, vacío y error con texto y recuperación; no usa tarjetas vacías como esqueletos.

## 8. Comprobaciones de aceptación

1. La raíz de cada tarjeta es un grid con `grid-template-columns: 52px 1fr auto`, `gap: 14px` y exactamente tres celdas en orden gauge, contenido y acciones.
2. La tarjeta tiene `padding: 12px 14px`, radio `12px` y borde izquierdo de `3px` solo para `Decidir` o `Aviso grave`.
3. No existe ninguna caja vacía con borde, puntuación flotante ni fila de prioridad encima o al lado del título.
4. El gauge mide `40 × 26px`; sin valor muestra `sin puntaje` a `10px`, y con prioridad efectiva muestra un único entero a `13px/700` debajo del SVG.
5. La celda central contiene, en orden, espacio más título, chips y motivo; activar el título llama a la apertura de P13 con el `item.id` de la tarjeta.
6. La celda derecha contiene exactamente un botón relleno y un «⋯»; las segundas acciones del canvas aparecen solo dentro del menú.
7. `Revisar` abre F01 con el identificador, versión y huella correctos, sin llamar a la apertura de P13 ni producir una aprobación durante la navegación.
8. «⋯» tiene el nombre accesible requerido, abre un menú de `320px`, y `Escape` lo cierra devolviendo el foco al disparador.
9. La cabecera no muestra las pestañas antiguas; vista, filtro removible, `Conversar`, conteos y chips de filtro producen cada uno su cambio o navegación.
10. El orden final es tarjetas, pie con conteo y `Mostrar más`, y después `Avisos automáticos` plegado y separado.
11. Volver desde P13 restaura vista, filtros, scroll y foco de la Mesa; volver desde F01 llega al caso con foco en el siguiente pedido.
12. Una pasada por todos los controles no encuentra acciones muertas, y a `1440 × 900`, `1024 × 768`, `390 × 844` y zoom `200 %` no hay desborde horizontal; en puntero grueso todos los objetivos miden al menos `44 × 44px`.
