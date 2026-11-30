# Agent Note: Registro v2.2 y acta verificable en el arnés de FaberLoom

Status: implemented

## Problem

El arnés de `scripts/faberloom-daily/` verificaba la matriz de la etapa anterior: olas O0 a O11, casos T1 a T25, 35 reglas y 18 R2. El plan v2.2 introduce entregas E1 a E7 con otro vocabulario —pruebas A, aceptaciones de Mesa M, pruebas de conexiones T y Q, y casos de capas CA— y ninguno de esos IDs existía en un registro que una máquina pudiera leer. Un cierre de E1 se habría firmado sobre narrativa: el verificador no distinguía una prueba ausente de una prueba que nadie declaró, ni un acta de otro SHA de un acta del commit que se mergea.

## Decision

- El registro vive en `scripts/faberloom-daily/requirements.v22.json`, con una fila por requisito: entrega, ola, fuente, obligación, dueño, prueba, control negativo y estado. E1 declara 40 requisitos, tomados de `ANEXO_B_PRUEBAS_Y_CASOS_v2.2.md` y `ANEXO_C_CASOS_v0.6.md`.
- La validación vive en `scripts/faberloom-daily/v22.ts` y no crea un segundo motor: expone `validateV22Registry`, `validateV22Closure` y `digestMatches`, que se prueban en `v22.spec.ts`.
- Un requisito sin prueba, con la prueba marcada como omitida, sin control negativo o declarado demostrado sin evidencia es un defecto del expediente, no un pendiente.
- Un acta solo puede estar `CLOSED` con veredicto `PASS` de alguien distinto del autor, con observación, control positivo, control negativo, limitaciones y retroceso. Una revisión de otro SHA se rechaza como obsoleta.
- `scripts/faberloom-daily/check-v22.ts` es la entrada de línea de comandos y `pnpm run check:faberloom-v22` la corre. El job de CI la ejecuta después de las puertas estáticas del carril `node-24`.
- El registro crece por entrega: E2 a E7 agregan sus IDs en su propia orden, no antes. E1 exige exactamente su conjunto, así que quitar un ID o colar uno ajeno falla.

## Consequences

- El arnés detecta un ID ausente, una prueba omitida, un control negativo vacío, un duplicado, un estado inventado, una ola mal formada, una evidencia de otro SHA y un cierre sin veredicto independiente.
- Las mutaciones de producto —meter contenido de un espacio en otro, suprimir la aprobación humana, cortar después de confirmar, cambiar el esperado con la implementación— no se prueban aquí: pertenecen a W1.5, W1.4b, W1.6 y W1.8, que son las olas que poseen esa conducta. Este registro les da el chequeo de expediente, no la prueba de producto.
- El registro no declara ninguna capacidad: todas las filas de E1 están en `no-comprobada` hasta que su ola las demuestre.

## Alternatives considered

**Extender `check-plan.ts` en su misma estructura de olas O.** Se descartó porque obligaba a mezclar dos vocabularios en un archivo y a reescribir las aserciones de sus pruebas existentes, que cubren la etapa anterior y siguen vigentes.

**Dejar el registro dentro del plan en Markdown.** Se descartó porque un documento no falla: la primera prueba que faltara pasaría inadvertida y el cierre volvería a depender de que alguien lo lea con atención.
