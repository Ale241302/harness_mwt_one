# Ficha · Correr una rutina a mano · W3.6

- Ola y entrega: E3 · W3.6. Lienzo: `SP_N1.dc.html` (nuevo).
- Objetivo del usuario: correr una rutina a mano, con su versión, su actor y su ámbito, sin repetir el resultado si se corta.
- Dónde vive: página de la rutina, acciones «Iniciar corrida» y, en administración, «Avanzar».
- Autoridad: la corrida conserva la identidad del gesto para consultar el resultado sin repetir. «Avanzar» es administración y no avanza todas las ejecuciones del dueño.
- Dependencia: E5 y la capacidad del motor de rutinas. Hoy el disparo manual no coteja versión ni actor y la clave cambia en cada toque. Queda bloqueada con dueño `faberloom-learning`; no se dibuja un botón que dispare sin identidad.

## Piel

- Tokens: superficie `-1` y `-2`; `--dsw-alias-label-tertiary` para versión y ámbito; `--dsw-alias-state-warn-primary` para «por verificar si se corta»; `--dsw-alias-button-primary-fill` solo en «Iniciar corrida»; candado y chip lavanda en «Avanzar».
- Fila de 44 px; versión y ámbito en monoespaciada.

## Estados

- Vacío: rutina sin versión ejecutable, «no hay versión para correr», sin botón.
- Carga: «iniciando», con la identidad del gesto guardada.
- Error: no repite; consulta el resultado antes de reintentar.
- Bloqueado: «Avanzar (administración)» con candado y motivo visible.
- Por verificar: ámbar si se corta.
- Confirmado: verde y «corrida iniciada · ver F23».

## Copy

«Correr una rutina a mano», «Cierre mensual · v2», «Actor y ámbito: alvaro@muitowork.com · Muito Work», «Qué hará: pasos y efectos de la v2», «Identidad del gesto: se conserva para consultar el resultado sin repetir», «Iniciar corrida», «Avanzar · bloqueado». Sin guion largo.

## Interacción

- Un gesto para iniciar; cancelar efectos reservados sigue F21.
- Teclado: `Enter` inicia, `Esc` cierra; el foco vuelve a la rutina.
- Teléfono: resumen y botón fijo al pie.

## Pruebas

- Corrida con versión, actor y ámbito; identidad estable.
- Negativos: dos toques no crean dos corridas; «Avanzar» no avanza todo el dueño; una rutina sin versión no corre.

## Evidencia

- Captura de la rutina con actor, ámbito y efectos.
- Prueba de identidad y de doble toque.
- Firma del dueño de E5 y estado de la ficha.
