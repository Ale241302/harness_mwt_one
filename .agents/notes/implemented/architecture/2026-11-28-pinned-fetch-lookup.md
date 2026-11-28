# El conector fijado responde las dos formas que pide Node

Fecha: 2026-11-28

## Contexto

El lector de correo no pintaba ninguna imagen remota. El síntoma se veía como
imágenes rotas en el HTML del mensaje, pero el fallo estaba antes: `sendPinned`
resolvía y comprobaba la dirección, y luego respondía al `lookup` de Node con la
forma de un solo resultado. Node 20 y posteriores piden las direcciones con
`all: true` mientras conecta y esperan un arreglo; al recibir una cadena se queda
sin dirección y la petición muere con `Invalid IP address: undefined` antes de
llegar al servidor. Ninguna imagen remota, ni ningún otro recurso traído por el
guarda, llegaba a su destino. Las pruebas no lo vieron porque inyectaban su
propio `send` y nunca ejercitaban el `lookup` por defecto.

## Decisión

`pinnedLookup` responde un arreglo cuando `options.all === true` y un solo
resultado en caso contrario. La conexión sigue fijada a la dirección ya
comprobada: se devuelve esa y no la lista completa del DNS.

## Consecuencias

Las imágenes del correo y las vistas previas de enlaces vuelven a cargar a través
del guarda, con las mismas comprobaciones de dirección privada y el mismo
presupuesto de bytes. La regresión queda cubierta por
`packages/faberloom/inbound/tests/net-guard.spec.ts`, que ejercita el conector
con y sin `all`.
