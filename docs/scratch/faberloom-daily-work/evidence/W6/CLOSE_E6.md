# Acta — E6 — Conexiones entre espacios

- Entrega: E6.
- Olas: W6.1 (pedir, aprobar, revocar y ver procedencia), W6.2 (extracto y herencia) y W6.3 (referencia viva y copia).
- Commit medido: `86fede6a775102a45ae5d0ea712f9fa6fd930adf`.
- Fecha: 5-dic-2026.
- Autor: sesión principal de FaberLoom con los contratos `contracts/W6.1.md`, `W6.2.md` y `W6.3.md`.
- Agentes: `faberloom-mail` + `faberloom-ui` (W6.1), `faberloom-learning` (W6.2) y `faberloom-mail` (W6.3).
- Skills aplicadas: `security-and-hardening`, `api-and-interface-design`, `frontend-ui-engineering`, `faberloom-memory-gate`, `security-review`, `test-driven-development`, `deprecation-and-migration`.
- Revisor: pendiente de la sesión independiente.
- Veredicto: PENDIENTE.
- Estado: PENDIENTE.

## Qué se construyó

| Ola | Superficie | Cambio |
|---|---|---|
| W6.1 | `connections`, `access`, `view`, `ui-faberloom` | `requestConnection` congela origen, destino, forma, recursos, versiones, campos, finalidad, caso y vigencia con una huella. `decideConnection` exige la revisión y la huella que el dueño del origen vio, permite reducir y nunca ampliar, y rechaza a cualquier otro aprobador. `revokeConnection` es terminal, sube la revisión y marca recibos y copias. `deliverConnection` revalida conexión, recurso, versión y campos al entregar, escribe la traza antes de devolver valores y guarda procedencia sin contenido. `connectionHistory`/`connectionVersion` exponen cada revisión para que una versión vieja muestre su estado y lleve a la vigente. |
| W6.2 | `connections`, `spaces`, `context` | `registerCatalogResource` y `registerResourceValues` permiten que el origen declare recursos y valores de su proyección. `requestInheritance` solo crea una solicitud; `approveInheritance` exige al dueño del padre, la revisión y la huella, y un techo de 90 días. `effectiveContext`, `effectiveMemory` y `resolveContributions` consumen solo el padre directo y solo su material propio; una exclusión prevalece y un ciclo o un movimiento suspenden el vínculo anterior. El extracto entrega solo los campos aprobados y reporta los ausentes sin inventarlos. |
| W6.3 | `connections`, `storage` | `readReference` vuelve a validar conexión, recurso, versión y clasificación en cada lectura y escribe su propia traza. `copyConnection` exige la forma `copy`, mide bytes y sha256 sobre el contenido real y guarda una copia legible solo mientras la conexión siga vigente. `readCopy` rechaza una copia revocada. Ninguna forma se habilita por analogía con otra. |
| UI | `ui-faberloom` | La pantalla Conexiones suma «Entre espacios»: pedir conexión, registrar recursos exportables, aprobar, aprobar con menos campos, rechazar, revocar, ver versiones con su estado y consultar la procedencia de un caso. |

## Comandos ejecutados

```
corepack pnpm exec vitest run packages/faberloom/connections/tests packages/faberloom/spaces/tests packages/faberloom/view/tests/connection-flow.spec.ts packages/client/ui-faberloom/tests
→ 69 archivos, 819 pruebas, 0 fallidas, 0 omitidas, exit 0

corepack pnpm exec tsc -b tsconfig.host.json
→ exit 0

corepack pnpm exec tsc -b tsconfig.client.json
→ exit 0

corepack pnpm run build:lib:host
→ exit 0

corepack pnpm --filter @deepseek-ai/dsh-client-ui-faberloom bundle
→ exit 0

corepack pnpm run verify-client-ui-i18n
→ 718 archivos usan texto desde locales, exit 0
```

Las pruebas nuevas: 13 de flujo de conexión, 27 de entrega/referencia/copia, 14 de herencia aprobada, 5 del remoto y 3 de la pantalla. El resto son regresiones de los paquetes tocados.

## Matriz por forma

| Forma | Pedido y aprobación | Entrega o lectura | Revocación | Prueba |
|---|---|---|---|---|
| Extracto | revisión y huella exactas; campos de la proyección | solo campos aprobados de la versión exacta; traza antes de valores | la siguiente entrega devuelve `REVOKED`; el recibo queda revocado | `connection-flow.spec.ts`, `connection-delivery.spec.ts` |
| Referencia viva | misma puerta, forma `reference` | revalida en cada lectura; versión nueva devuelve `STALE_RESOURCE_VERSION` | `REVOKED`, sin valores | `connection-delivery.spec.ts` |
| Copia | misma puerta, forma `copy` y aprobación por elemento | bytes y sha256 exactos, versión exacta | `readCopy` devuelve `null` | `connection-delivery.spec.ts` |

## Controles negativos

- Aprobar con otra revisión devuelve `STALE_VERSION`; con otra huella, `FINGERPRINT_MISMATCH`.
- Aprobar con más campos o clases devuelve `SCOPE_WIDENED`.
- Un actor que no es dueño del origen recibe `NOT_ORIGIN_OWNER`.
- Un pedido con origen igual al destino o un campo fuera de la proyección se rechaza.
- Un campo comercial entre Marluvas y Tecmater no viaja aunque esté en el catálogo.
- Una entrega después de revocar devuelve `REVOKED`; la procedencia queda marcada.
- Dos entregas concurrentes con una revocación no entregan después de la revocación.
- El mismo `traceId` no duplica la traza; otro alcance con el mismo id devuelve `TRACE_CONFLICT`.
- Una conexión de uso único consume una sola entrega.
- La procedencia no contiene los valores entregados.
- `inheritContext:true` no activa herencia; sin aprobación, el contexto no aparece.
- El nieto no ve el contexto del abuelo sin aprobación directa.
- Una exclusión prevalece sobre una herencia aprobada.
- Un ciclo se rechaza; mover suspende la herencia anterior.
- Una herencia revocada o vencida no revive al apagar y encender.
- Una conexión de extracto no materializa una copia y una de copia no entrega un extracto.

## Límites y deudas declaradas

- **T04 y T06** (consulta libre al agente del origen) siguen fuera por diseño: no hay ejecución aislada ni contrato de salida.
- **Valores reales en producción**: el catálogo permite registrar recursos y valores, pero el producto todavía no tiene una superficie que los produzca automáticamente desde casos o documentos. Las pruebas usan fixtures sintéticos; la captura de producción muestra el flujo y su estado vacío, no una entrega con datos reales.
- **Aprobación visual del CEO**: es la auditoría de producto de §12.2 y queda como paso externo de aceptación, igual que en E3.
- **Cierre de caso**: no hay un hook del tablero que cierre conexiones o herencias al cerrar el caso. Toda solicitud congela una fecha dura (90 días si no se indica otra), así que nada queda indefinido; el cierre puede acortar la vigencia cuando el tablero lo publique.
- **Una instalación de un solo dueño**: la aprobación cross-owner no es alcanzable desde la UI; el servicio resuelve el dueño del origen y falla cerrado si no puede confirmarlo. La clave del registro sigue siendo el `ownerId` del producto, límite que se documenta en el README de `connections`.
- **N3**: sin distribuidor confirmado en el espacio destino, la proyección queda vacía y la conexión falla cerrada. No hay un caso de negocio N3 habilitado en esta entrega.
- **`recordConnectionEvent`**: sigue siendo la primitiva de registro de W2.2 para llamadores internos de confianza; la UI y el Remote usan `requestConnection`/`decideConnection`/`revokeConnection`. Está documentado como límite.
- **Pruebas ajenas inestables**: `mcp-server/tests/oauth.spec.ts` falla por `ECONNRESET` cuando corre junto con toda la suite y pasa aislada; `mirror/tests/sync.spec.ts` tiene una falla previa sobre enseñanzas. No son de E6.
- **Reparación de arnés**: `mcp-server/tests/containment.spec.ts` resolvía el servicio de espacios por propiedad y el código lo lee por `ctx.get`; se alineó el doble de prueba. No cambia producto.

## Retroceso

Revertir `08170991e0` y desplegar el commit anterior. Las tablas nuevas son aditivas (`connection_history`, `resource_values`, `delivery_traces`, `provenance`, `copies`, `inheritances`) y no cambian el esquema existente, así que el retroceso no migra datos ni borra filas.

## Cierre

- Estado: **PENDIENTE**.
- Cierra si la revisión independiente emite `PASS` y las cuatro actas de ola quedan firmadas.
