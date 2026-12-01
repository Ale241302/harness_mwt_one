# Presupuesto de clics — E1

- Entorno: `https://faberloom.ai`, build `00ed0daaaf`, ventana de escritorio 1920 × 900.
- Método: se cuentan clics de puntero desde el inicio de sesión ya hecho hasta el resultado; no se cuentan desplazamientos, teclas ni esperas. Un menú que hay que abrir para ver la acción cuenta como un clic más.

## Recorridos medidos

| Recorrido | Clics | Detalle |
|---|---|---|
| Inicio → Mesa de trabajo | 2 | Trabajo, Mesa de trabajo |
| Mesa → detalle de una pieza | 1 | seleccionar la tarjeta |
| Detalle → aprobar | 1 | botón Aprobar visible al pie |
| Mesa → aprobar una pieza | 3 | 2 + 1 |
| Inicio → tablero de un Space | 2 | Espacios, Abrir tablero |
| Tablero → «¿Dónde quedó?» | 1 | Ver qué cambió |
| Tabla → control de autonomía | 1 | Abrir Permisos |
| Inicio → control de autonomía por la tabla | 5 | 2 + 1 + 1 + 1 |

## Presupuesto

- La acción de aprobar no supera **1 clic** desde la pieza seleccionada.
- El control que la tabla de E1 señala no supera **5 clics** desde el inicio, con la tabla como paso intermedio explícito.
- Las acciones de decisión son visibles: ningún recorrido exige abrir un menú para encontrar **Aprobar**.

## Excepciones

- Abrir una tarjeta desde el árbol de sesiones del menú lateral no se midió.
- El recorrido móvil (375 px) no se midió: no hay viewport móvil en este navegador.
- El conteo de una pieza concreta depende de que exista una en estado de decisión; la medición se hizo sobre `PO 505515 Sondel - Bloqueos pre-expediente`.
