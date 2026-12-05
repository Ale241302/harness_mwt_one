# E6 · Aplicabilidad de pruebas

Entrega E6 · Conexiones entre espacios · commit medido `08170991e0080f7227da91d575b359dc5d8edccb`.

## Pruebas de conexiones cubiertas

| Prueba | Forma | Dónde se demuestra | Estado |
|---|---|---|---|
| T03 | extracto | `packages/faberloom/connections/tests/connection-flow.spec.ts` | demostrada |
| T05 | extracto | `packages/faberloom/connections/tests/connection-flow.spec.ts` | demostrada |
| T07 | extracto, referencia y copia | `packages/faberloom/connections/tests/connection-delivery.spec.ts` | demostrada |
| T08 | extracto y copia | `packages/faberloom/connections/tests/connection-delivery.spec.ts` | demostrada |
| T09 | entrega y reintento | `packages/faberloom/connections/tests/connection-delivery.spec.ts` | demostrada |
| T10 | revocación del material recibido | `packages/faberloom/connections/tests/connection-delivery.spec.ts` | demostrada |
| T12 | rastro, duplicados y uso único | `packages/faberloom/connections/tests/connection-delivery.spec.ts` | demostrada |
| Q01 | creación sin herencia activa | `packages/faberloom/spaces/tests/no-inheritance.spec.ts` | demostrada |
| Q02 | abuelo directo sin reexportación | `packages/faberloom/spaces/tests/inheritance-approval.spec.ts` | demostrada |
| Q03 | ciclo, mover y descendientes | `packages/faberloom/spaces/tests/inheritance-approval.spec.ts` | demostrada |
| Q06 | aprobación de la versión vista | `packages/faberloom/connections/tests/connection-flow.spec.ts` | demostrada |
| Q07 | autoridad del dueño del origen | `packages/faberloom/connections/tests/connection-flow.spec.ts` | demostrada |
| CA-12 | procedencia F37 | `packages/faberloom/connections/tests/connection-delivery.spec.ts` | demostrada |

## Fuera de alcance, con motivo

| Prueba | Motivo |
|---|---|
| T04, T06 | La consulta libre al agente del origen está pospuesta por el diseño acordado; no hay ejecución aislada ni contrato de salida. |
| Copia en producción | El producto todavía no registra valores de recurso para una entrega real; la copia y la referencia se demuestran con fixtures sintéticos en las pruebas. |
| Aprobación visual del CEO | Es la auditoría de producto de §12.2; no sustituye ni se sustituye por estas pruebas. |

## Controles negativos transversales

- Una conexión pedida no entrega nada hasta la aprobación exacta.
- Una aprobación con revisión o huella distintas no activa.
- Un campo fuera de la proyección no viaja.
- Una revocación concurrente con la entrega no entrega después de revocada.
- El mismo `traceId` no duplica el rastro.
- Un uso único se consume una vez.
- La procedencia no contiene los valores entregados.
- `inheritContext:true` no activa herencia.
- El nieto no ve el contexto del abuelo sin aprobación directa.
- Una exclusión prevalece.
- Una herencia revocada o vencida no revive.
- Una forma no se habilita por analogía con otra.
