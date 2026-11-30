# Agent Note: Tablero honesto y lector de correo compartido

Status: implemented

## Problem

El tablero del Space mostraba tres bloques que no salían de ningún dato: un aviso de WhatsApp a un número que no existe, una nota interna («por verificar si existe») publicada como interfaz, y un horario de silencio que ningún servicio implementa. El contador «Necesita tu atención» era la longitud de un arreglo fijo, así que siempre decía 3. El reloj de certeza dibujaba el mismo arco con una corrida o con diez. El modal de un correo del Space mostraba metadatos y texto plano, mientras Correo ya tenía lector con adjuntos, HTML aislado y acciones.

## Decision

- El lector de correo vive en un solo lugar: `useMailBody` resuelve cuerpo, imágenes en línea y remotas, y miniaturas de adjuntos; `MailBodyView` dibuja encabezado, adjuntos y cuerpo. Correo y el tablero lo comparten.
- El modal del tablero ofrece las acciones que funcionan desde ahí: marcar leído, papelera, abrir en Correo e iterar con IA. Se ocultan en correo MCP, que solo admite lo que su servidor declara.
- Avisos declara la verdad: no hay canal externo configurado y lo urgente espera en la Mesa, con el conteo real.
- «Necesita tu atención» cuenta solo las tarjetas con alerta; si no hay ninguna, muestra un estado tranquilo.
- El reloj de certeza es la fracción real de corridas medidas sobre las diez que exige la promoción.
- El chip de permiso de cada rutina lee el permiso declarado del agente dueño.
- El tablero muestra las unidades de autonomía del Space con su nivel real (`spaceAutonomy`), leídas del servicio que promueve y suspende, no de una decoración.
- Los textos nuevos entran al diccionario (`es`, `en`, `zh`).

## Alternatives considered

**Dejar los tres bloques y marcar la deuda con un aviso.** Se descartó porque la interfaz seguiría afirmando capacidades que ningún servicio sostiene.

**Mantener un lector de correo propio en el tablero.** Se descartó porque Correo ya tiene el lector con adjuntos y HTML aislado; duplicarlo agrega dos comportamientos que se separan.

## Consequences

El tablero no afirma nada que el producto no pueda sostener. Mostrar el estado de autonomía exige que el servicio esté montado; sin él, la lista queda vacía en vez de inventar un nivel. La copia preexistente del tablero todavía tiene literales en español fuera del diccionario; `verify-client-ui-i18n` sigue fallando por esa deuda anterior, no por este cambio.
