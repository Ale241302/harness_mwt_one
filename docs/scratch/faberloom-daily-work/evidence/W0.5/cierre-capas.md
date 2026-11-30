# W0.5 · Cierre de los hallazgos de capas v0.6

- Revisión: `855068aaf65c3275e8b9054717ce86a4ba9efa30`
- Fuentes: `05_capas_v3/CIERRE_RONDAS_capas_56.md`, `05_capas_v3/DECISIONES_PENDIENTES.md`, las decisiones B11, D6, D7, D8 e I1-11 del plan.
- Nivel: C1-L (triaje documental; no se redibujó ninguna pantalla).
- Estado: **CLOSED con excepción del CEO**, sin ronda 4 de Astra.
- Gate y aprobación: Alejandro autoriza cerrar sin el veredicto de Astra; el triaje queda listo para que ella firme.

## 1 · De dónde se parte

Astra hizo tres rondas, el máximo permitido: R1 con 43 hallazgos, R2 con 37 y R3 con 21 (10 que bloquean, 10 importantes y 1 menor). La orden se detuvo ahí. Después de R3 se aplicaron siete correcciones que Astra **no** revisó: R3-01, R3-02, R3-04, R3-09, R3-10, R3-11 y R3-12/13.

Quedaron trece hallazgos abiertos. Este documento les asigna dueño y destino, y registra cuáles ya cerró una decisión de producto.

## 2 · Triaje de los trece

| Hallazgo | Qué faltaba | Destino | Dueño | Estado |
|---|---|---|---|---|
| R3-03 | Las dos ramas de D6 contadas en el CSV (2/3 y 3/4 clics) | Recuento en W5.4 con el método de §7 | faberloom-ui | Cerrado por D6; falta el número |
| R3-05 | Posición exacta de cada línea en `OC_900412.pdf` | W3.5, con el PDF que no está en el paquete | faberloom-ui | Asignado |
| R3-06 | Menú del borrador y menú del espacio incompletos | W3.2, ficha A.8 | faberloom-ui | Asignado |
| R3-07 | B11 costaba 3 clics con tope de 2 | W3.4 con lista plana en el mismo menú | faberloom-ui | Cerrado por B11 |
| R3-08 | Las 119 casillas atribuidas a Permisos | W5.1, dueño único en Configurar | faberloom-learning | Cerrado por D8 |
| R3-14 | Dónde se eligen los pedidos | W3.5, ficha B2 | faberloom-ui | Asignado |
| R3-15 | Anclas de Workflows sin el flujo elegido | W5.2 | faberloom-learning | Asignado |
| R3-16 | F12 con las cuatro variantes en la misma clase | W3.5 | faberloom-ui | Asignado |
| R3-17 | Activar y pausar un flujo iban a la rutina genérica | W1.7: el ancla apunta a su rutina | faberloom-ui | Asignado, con criterio escrito |
| R3-18 | F35 versión vieja con las mismas acciones que la vigente | W3.5, ficha A.9 | faberloom-ui | Asignado |
| R3-19 | 235 filas con capa no equivalen a 235 láminas | Corrección de texto en el mapa | faberloom-docs | Cerrado aquí |
| R3-20 | Editar y pedir cambios cuentan hasta abrir, no hasta guardar | W3.2: se cuenta hasta guardar o enviar; afinar certeza hasta soltar | faberloom-ui | Asignado |
| R3-21 | Reenviar cuesta 3 con una excepción de 2 | W5.4: excepción registrada por ID, no heredada | faberloom-mail | Asignado |

**Ningún hallazgo quedó sin dueño y destino.** Cuatro los cerró una decisión de producto ya tomada (B11, D6, D8), uno se corrigió como texto (R3-19) y ocho se asignaron a la ola que los dibuja.

## 3 · Qué cambia respecto del criterio original

El plan pedía que Astra diera «LISTA» o «LISTA CON CAMBIOS APLICADOS». **No ocurrió.** El cierre se apoya en otra cosa: cada hallazgo tiene dueño, destino y una ola que lo verifica con captura al 100 %.

La recomendación de la propia Astra era no abrir una cuarta ronda sobre el documento, porque no cambia lo que se dibuja. Ese criterio es el que se aplica: el dibujo se revisa en B1–B11, con capturas y en su ola.

## 4 · La excepción, escrita

| Campo | Valor |
|---|---|
| Qué se cierra | W0.5 |
| Qué no se obtuvo | Veredicto `LISTA` de Astra en una cuarta ronda |
| Quién lo autoriza | Alejandro, 2026-11-30, instrucción expresa de cerrar sin ese veredicto |
| Qué se entrega en su lugar | Triaje de los trece con dueño, destino y criterio de verificación |
| Qué queda pendiente | La firma de Astra sobre este triaje, cuando la revise |
| Riesgo aceptado | Una pantalla podría llevar al dibujo una imprecisión que Astra habría detectado; se mitiga con la revisión de diseño de cada ola |

## 5 · Límites

- No se redibujó ninguna pantalla ni se recontaron los clics. El recuento de R3-03 y R3-21 ocurre en W5.4.
- Las siete correcciones posteriores a R3 siguen sin revisión de Astra. Este documento no las valida: las lista.
- El PDF de `OC_900412.pdf` no está en el paquete, así que R3-05 no puede cerrarse por lectura.
- Este cierre no habilita E3: solo deja de heredar hallazgos sin dueño.
