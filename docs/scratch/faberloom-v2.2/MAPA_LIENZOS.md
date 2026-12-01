# Mapa de los 34 lienzos · FaberLoom

- Ola: W0.8 · Referencia de pantallas y fichas de E3.
- Fecha: 1-dic-2026.
- Fuente: `Propuesta de pantallas — FaberLoom-project`, carpeta local junto al repositorio; índice `Main.dc.html`, lienzos `SP_F01.dc.html` a `SP_N1.dc.html`.
- Método: `extraer-lienzos.mjs` lee los 34 archivos y el índice; `capturar-lienzos.mjs` los abre en Chromium a 1440 × 900. Los dos comandos están en §3.
- Estado: `CLOSED`. Los 34 lienzos tienen destino y las diez fichas de E3 están aprobadas por dirección de diseño el 1-dic-2026. Los siete que el alcance original no tenía entran en W3.6.

## 1 · Qué es y qué no

Cada lienzo se lee como referencia de disposición, jerarquía, agrupación, densidad, estados y copy. No es especificación, no autoriza a programar y no aporta piel: su oscuro cálido, su fuente Inter y su runtime no entran al producto (§2.5 del plan de olas).

Un lienzo declara tres cosas que se usan tal cual: de dónde se abre, qué se ve antes de decidir y qué pasa después. También declara una cuarta que no se pinta: en qué estado está el control del código que llega ahí (`compatible`, `ajustar`, `por construir`, `bloqueada`, `prototipo`).

## 2 · Conteo medido

| Medida | Valor |
|---|---|
| Lienzos | 34 (F01 a F33 y N1) |
| Variantes declaradas en el índice | 144, y la suma del índice da 144 |
| Compatibles con el código | 41 |
| Por ajustar | 53 |
| Por construir | 31 |
| Bloqueadas | 15 |
| Prototipo sin servidor | 4 |

El plan hablaba de 156 variantes. La cifra medida es **144**: el índice del lienzo y la suma de sus filas coinciden, y el extractor la reproduce. Se corrige en el plan.

## 3 · Cómo se reproduce

```sh
node docs/scratch/faberloom-v2.2/extraer-lienzos.mjs "<carpeta de la propuesta>" lienzos-digest.json
node docs/scratch/faberloom-v2.2/capturar-lienzos.mjs "<carpeta de la propuesta>" docs/scratch/faberloom-v2.2/FICHAS_E3/capturas F01 F02 F03 F04 F06 F08 F19 F21 F22 F29
```

El extractor no escribe en la carpeta de la propuesta: lee y deja el digest donde se le indique. El digest no se commitea, porque F10, F17, F24 y N1 llevan una cuenta de correo real en su texto; el conteo se reproduce corriendo el comando, no copiando un archivo.

Las capturas son de los lienzos, no del producto: sirven para que la ficha y su referencia se puedan comparar sin abrir el export. El script sustituye cualquier correo que no termine en `.example` por `cuenta@ejemplo.test` antes de capturar; en los diez lienzos de E3 sustituyó cero y no hubo errores de consola.

## 4 · Los 34 con destino

«Estado» es el que el índice declara para las variantes de ese lienzo. «Ola» es la que lo usa; los siete que no estaban en el alcance original van a W3.6 (§6).

| Lienzo | Título | Variantes | Estado | Ola |
|---|---|---|---|---|
| F01 | Aprobar una propuesta | 3 | compatible 1, ajustar 1, prototipo 1 | W1.4a y W3.5 |
| F02 | Corregir y decidir | 3 | compatible 2, prototipo 1 | W1.4a y W3.5 |
| F03 | Iterar con el agente | 5 | compatible 4, prototipo 1 | W1.4a y W3.5 |
| F04 | Descartar una propuesta | 1 | ajustar 1 | W3.2 y W3.5 |
| F05 | Recordarme un pedido | 3 | por construir 3 | W3.6 |
| F06 | Cambiar prioridad | 5 | ajustar 2, por construir 3 | W3.1 |
| F07 | Mover de espacio | 2 | por construir 2 | W3.6 |
| F08 | Archivar o reabrir | 4 | por construir 4 | W1.6 y W3.2 |
| F09 | Revisar juntos | 1 | compatible 1 | W3.6 |
| F10 | Pedir por correo / responder | 6 | compatible 3, ajustar 3 | W5.4 |
| F11 | Afinar la certeza | 2 | por construir 2 | W4.1 |
| F12 | Lección: revisar, probar y aprobar | 7 | compatible 2, ajustar 4, bloqueada 1 | W5.3 |
| F13 | Proponer un cambio | 13 | compatible 2, ajustar 11 | W5.3 |
| F14 | Cargar y activar un documento | 3 | por construir 2, bloqueada 1 | W5.1 y W5.3 |
| F15 | Pausar y reactivar una rutina | 4 | ajustar 1, bloqueada 3 | W1.2 |
| F16 | Incidente grave | 2 | por construir 2 | W1.6 |
| F17 | Cambiar permiso o acceso | 8 | compatible 4, ajustar 3, bloqueada 1 | W5.1 y W6.1 |
| F18 | Confirmar espacios en revisión conjunta | 1 | por construir 1 | W3.6 |
| F19 | Desde tu última visita | 3 | por construir 3 | W3.1 |
| F20 | Ver estado de conexión o MCP | 1 | por construir 1 | W2.2 |
| F21 | Envío pendiente o incierto | 8 | compatible 4, ajustar 3, bloqueada 1 | W1.4b y W3.5 |
| F22 | Resolver una versión nueva que llegó | 2 | compatible 1, prototipo 1 | W1.4a y W3.5 |
| F23 | Ver corrida y dibujo | 2 | compatible 1, por construir 1 | W5.2 |
| F24 | Preparar, probar o retirar conexión | 9 | compatible 3, ajustar 6 | W6.1 y W6.3 |
| F25 | Crear o retirar rutina, espacio, agente o flujo | 13 | compatible 4, ajustar 8, bloqueada 1 | W5.4 |
| F26 | Memoria: no aplica o retirar uso | 6 | compatible 1, por construir 3, bloqueada 2 | W3.6 |
| F27 | Crear pedido o espacio desde una entrada | 3 | compatible 1, ajustar 2 | W3.6 |
| F28 | Renombrar o mover un documento | 4 | compatible 1, ajustar 3 | W5.1 |
| F29 | Abrir fuente, continuar o actuar sobre el correo | 7 | compatible 3, ajustar 3, por construir 1 | W3.2 y W5.4 |
| F30 | Costos y modelos (administración) | 1 | por construir 1 | W4.3 |
| F31 | Respaldos (administración) | 5 | compatible 2, ajustar 1, bloqueada 2 | W2.3 |
| F32 | Exportar o publicar (administración) | 3 | compatible 1, por construir 1, bloqueada 1 | Cierre de E2 |
| F33 | Resultados para autonomía | 2 | por construir 1, bloqueada 1 | W4.1 y W4.3 |
| N1 | Correr una rutina a mano (nuevo) | 2 | ajustar 1, bloqueada 1 | W3.6 |

Diez lienzos tocan olas ya cerradas de E1 (F01, F02, F03, F08, F15, F16, F17, F21, F22, F25): en E1 se aplicó el contrato a los controles existentes, no se rediseñó la pantalla. El lienzo sigue siendo la referencia para vestirlos en E3.

## 5 · Qué lee cada ola

| Ola | Lienzos |
|---|---|
| W1.2 | F15 |
| W1.4a | F01, F02, F03, F22 |
| W1.4b | F21 |
| W1.6 | F08, F16 |
| W2.2 | F20 |
| W2.3 | F31 |
| Cierre de E2 | F32 |
| W3.1 | F06, F19 |
| W3.2 | F04, F08, F29 |
| W3.5 | F01, F02, F03, F04, F21, F22 |
| W3.6 | F05, F07, F09, F18, F26, F27, N1 |
| W4.1 | F11, F33 |
| W4.3 | F30, F33 |
| W5.1 | F14, F17, F28 |
| W5.2 | F23 |
| W5.3 | F12, F13, F14 |
| W5.4 | F10, F25, F29 |
| W6.1 | F17, F24 |
| W6.3 | F24 |

**Las olas sin lienzo propio.** W1.3 (las tres puertas), W1.5 (aislamiento), W1.7 («¿Dónde quedó?»), W3.3 (`Ctrl+K`), W3.4 (avisos) y W7.2 (teléfono) no tienen lienzo en esta propuesta. Se diseñan con su brief, su ficha y las reglas de §2 del plan; la ausencia de lienzo se declara en la ficha, no se compensa inventando uno.

## 6 · Los siete en W3.6

Ninguno estaba en el alcance de E1–E7. Por decisión de Álvaro del 1-dic-2026 entran en E3 como **W3.6**, cada uno con su dependencia y su orden. Entrar en la ola no crea la capacidad: W3.6 cierra cada lienzo construido con su ficha o bloqueado con dueño y firma.

| Lienzo | Dependencia | Orden |
|---|---|---|
| F09 · Revisar juntos | Ficha propia; su único control es compatible | 1 |
| F18 · Confirmar espacios en revisión conjunta | El mismo contrato de F09 y el modo de usuario único | 2 |
| F27 · Crear pedido o espacio desde una entrada | Ficha propia; 2 de sus 3 variantes son ajustes y 1 compatible | 3 |
| F26 · Memoria: no aplica o retirar uso | Contrato de memoria y de su retirada; 2 de sus 6 variantes están bloqueadas | 4 |
| F05 · Recordarme un pedido | Capacidad de recordatorio y su aviso; sus 3 variantes son por construir | 5 |
| N1 · Correr una rutina a mano | Capacidad del motor de rutinas; 1 variante bloqueada lo declara | 6 |
| F07 · Mover de espacio | Traslado entre espacios; E6 regula la lectura entre espacios, no el traslado | último |

El orden no es una promesa de fecha: es el orden en que cada ficha puede escribirse sin inventar el servidor que la sostiene. F09 y F18 comparten un contrato; F05, F26, N1 y F07 esperan una capacidad o un contrato que hoy no existe.

## 7 · Hallazgos que cambian el plan

| Hallazgo | Qué se hace |
|---|---|
| 144 variantes, no 156 | Se corrige el §0 del plan; el número medido manda |
| W3.1 pide prioridad 1–10 y hoy el código tiene cuatro niveles (`Baja`, `Media`, `Alta`, `Crítica`) | La ola migra la escala y conserva el cálculo del sistema separado del ajuste de la persona, como muestra F06 |
| F06 y F19 son `por construir` casi enteros, con cero controles del código | W3.1 no ajusta una pantalla: construye la prioridad ajustable y la vista de última visita |
| F08 no tiene ningún control en el código | W3.2 construye archivar, reabrir y Deshacer; no hay nada que reutilizar |
| F09 y F18 son la misma conversación con dos lienzos | Entran juntas en W3.6 con un contrato común; se diseña una sola pantalla, no dos |
| F04 pide 2 gestos para descartar y D5 fijó 3 | Se implementa con 3 y la diferencia queda escrita en la ficha; si el CEO prefiere 2, se reabre D5 antes de W3.2 |
| F21 declara `Reintentar` bloqueado por el motor de rutinas | No se promete: el botón no se dibuja hasta que exista la capacidad |
| El lienzo no ejercita estados de producto | La ficha los declara con tokens y la ola los prueba; el lienzo no acredita confirmado, por verificar ni falló |

## 8 · Fichas de E3

Diez fichas, una por lienzo de W3.1 a W3.5, aprobadas el 1-dic-2026, en `docs/scratch/faberloom-v2.2/FICHAS_E3/`. W3.6 escribe las siete suyas al abrir su contrato: ninguna de esas siete se programa antes de tener ficha.

| Ficha | Lienzo | Ola |
|---|---|---|
| `F01-aprobar.md` | Aprobar una propuesta | W3.5 |
| `F02-corregir.md` | Corregir y decidir | W3.5 |
| `F03-iterar.md` | Iterar con el agente | W3.5 |
| `F04-descartar.md` | Descartar una propuesta | W3.2 y W3.5 |
| `F06-prioridad.md` | Cambiar prioridad | W3.1 |
| `F08-archivar.md` | Archivar o reabrir | W3.2 |
| `F19-ultima-visita.md` | Desde tu última visita | W3.1 |
| `F21-envio-incierto.md` | Envío pendiente o incierto | W3.5 |
| `F22-version-nueva.md` | Resolver una versión nueva que llegó | W3.5 |
| `F29-correo.md` | Abrir fuente, continuar o actuar sobre el correo | W3.2 |

**Evidencia de las fichas.** Cada una enlaza su captura en `FICHAS_E3/capturas/<id>-1440x900.png` y la completa en `-completo.png`, con `capturas.json` registrando tamaño, caracteres y errores de consola del lienzo (0 en las diez).

## 9 · Lo que este mapa no declara

- No declara que el producto se vea así: declara qué se dispone y con qué tokens se resuelve.
- No declara aprobada ninguna pantalla: cada una necesita su ficha firmada y su ola.
- No cuenta controles del código: cuenta variantes del lienzo y su estado declarado.
- No reemplaza la revisión de Astra ni la cuarta ronda en curso: un lienzo con ronda abierta no cierra una pantalla.

## 10 · Firma

| Rol | Quién | Fecha | Alcance |
|---|---|---|---|
| Dirección de diseño | Álvaro | 1-dic-2026 | Aprueba la dirección de las diez fichas de W3.1–W3.5 y decide que los siete lienzos fuera del alcance original entren en E3 como W3.6 |
| Autor | pase de mapas sobre los 34 lienzos | 1-dic-2026 | Mapa, conteo y fichas de E3 |
