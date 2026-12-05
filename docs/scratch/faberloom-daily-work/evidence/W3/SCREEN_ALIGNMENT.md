# Alineación pantalla por pantalla contra V3_03–V3_10

- Fecha: 2026-12-04
- Base medida: la app ensamblada en producción (`https://faberloom.ai`) y el código de `packages/client/ui-faberloom`.
- Alcance: Correo (V3_03), Espacio (V3_04), Configurar (V3_05), Ctrl+K (V3_06), Avisos (V3_09) y teléfono (V3_10).

## Cómo se midió

`apps/web/prototype/real-board/capture.mjs` inicia sesión con la cuenta del operador (credenciales por entorno, nunca en el archivo), recorre las pantallas en la app real, mide carga, contraste WCAG, zoom al 200 % y el ancho de 390 px, y deja las capturas en `.artifacts/real-board/` (ignorado por git: llevan datos reales de clientes).

## Estado por pantalla

### Correo · V3_03

Lo que ya cumple: tres columnas, hilo al centro, fila sin botones de acción visibles (el “⋯” aparece al pasar el puntero o al seleccionar), menú de fila con sus ocho renglones y su nota, y bloqueo con candado y motivo solo cuando el estado del correo lo impide (sin espacio que coincida, sin otra carpeta, ya en papelera).

Lo que falta: las pestañas “Trabajo” y “Avisos automáticos”; la línea de referencias en monoespaciado, el chip de idioma y la etiqueta de espacio en cada fila; y el aviso de “Movido a la papelera · Confirmado” con Deshacer. La bandeja actual conserva la navegación por vistas de la app de correo (Bandeja, No leídos, Importantes…), que el brief no dibuja.

### Espacio · V3_04

Lo que ya cumple: el encabezado con el nombre, las acciones de conversación y Mesa, el menú “⋯” sin filas muertas, la tarjeta de Rutinas, la de Permisos y los avisos del espacio.

Lo que falta: la página actual es un tablero de atención (Necesita tu atención, Rutinas, Permisos, Avisos, Correos, Borradores), no la página de configuración de nueve tarjetas del brief. Faltan las tarjetas Documentos, Controles antes de aprobar, Conexiones, Agente y skills, Lo que aprendí y Cómo trabaja, los chips de fabricante e idioma, los dos botones de contorno “Mesa del espacio · 4” y “Correo del espacio · 12”, y la línea “Nunca comparte condiciones con Botas Andina”. Rehacerla es la W5.1 (E5), no un ajuste de copy.

Medido en la app real: el tablero pintaba su tinta crema sobre el fondo claro de la página (título a 1,01:1, breadcrumb a 2,46:1, intro a 1,88:1) y los botones de contorno dentro de sus tarjetas oscuras quedaban a 1,17:1. La página declara ahora su propio fondo oscuro —el que su diseño asume— y resuelve sobre él las alias de tinta, superficie, borde, enlace y error. La última medición deja 3 fallos: el logotipo “Faber” (3,73:1, es una marca) y “Recordar” y “Buscar”, que están deshabilitados (3,53:1, exentos por WCAG). La adaptación completa del Espacio a los temas claros sigue siendo W5.1 (E5).

### Configurar · V3_05

No existe como pantalla. La configuración vive en el diálogo Ajustes del shell y en las tarjetas del Espacio. “¿Dónde quedó?”, con su tabla de doce controles y sus destinos, no está construida. Dueña: W5.1/W5.4 (E5).

### Ctrl+K · V3_06

Cumple el brief: diálogo de 760 px sobre la Mesa atenuada, campo con icono y “Esc”, resultados agrupados por tipo con etiqueta en mayúsculas, fila bloqueada con candado, chip y motivo, y pie “↑↓ moverse · Enter abrir · Lleva al control; nunca ejecuta por su cuenta”. La captura local `real-board-ctrlk.png` lo muestra sobre los datos reales.

### Avisos · V3_09

La Mesa pinta los avisos vivos en una banda (V3_09) y el Espacio tiene su tarjeta de avisos. El aviso que nombra el ítem abre ese caso con su intención de Decidir, no la Mesa. El catálogo de dieciséis estados del brief no existe como pantalla; sus textos son ficción de diseño. Construirlo sin los productores de esos estados sería teatro. Dueña: E5/E6, con los productores de cada aviso.

### Archivados · F08

Cumple la ficha: la sexta vista de Vista lista lo archivado con su cuenta, espacio y fecha, reabre con un botón por fila y declara el vacío sin encabezados. Antes su cuerpo decía «Esta vista se construye en W3.6» con W3.6 ya cerrada. Medido en `registration.client.spec.tsx`; no hay captura de producción porque el tablero real no tenía filas archivadas al medir.

### Teléfono · V3_10

Cumple la Mesa a 390 (tarjetas, chips, sin scroll horizontal), el caso con su barra fija de Decidir sin tapar el final del documento (`hiddenPx: 0`), y el menú de la tarjeta como hoja inferior con asa, título del pedido y filas de 52 px. Falta la barra inferior de pestañas Mesa · Correo · Espacios · Más y la pantalla de caso con el desglose plegable exacto del brief. Dueña: W7.2 (E7).

## Lo que este documento no cierra

Las tarjetas y pantallas que faltan dependen de olas con servidor propio: la página de configuración del Espacio y Configurar son W5.1/W5.4 (E5); el catálogo de Avisos depende de los productores de E5/E6; la barra inferior del teléfono es W7.2 (E7). Ninguna se puede cerrar con copy ni con CSS: cada una pide su contrato, sus pruebas y sus datos.
