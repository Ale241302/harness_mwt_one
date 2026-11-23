# N9 · Plan previo a terceros

Estado del entregable: **`PLAN_N9_COMPLETO`** (documento). Estado externo: **`NO LISTO PARA TERCEROS`**. Fecha: 2026-11-23. Alcance: reglas 8b, 11b, 11c, 12c y C-R6. Ola O11, etapa E5.

Este documento es la matriz que debe ejecutarse **antes** de publicar FaberLoom o de permitir su uso por otra persona o empresa. No es una certificación, no emite `TERCEROS_LISTOS` y no otorga `AUTH-PUBLISH-THIRD-PARTIES`. No contiene código de producto ni configuración: su salida es el plan, la matriz legible por máquina en `n9-matrix.json` y el expediente `tasks/evidence/O11-2026-11-23.md`.

La revisión de trabajo sobre la que se leyó el código citado es la del árbol `deepseek-harness` al 2026-11-23. Las pruebas que se nombran existen en el repositorio; **ninguna se ejecutó para este entregable**, salvo los gates de documentación que se registran en el expediente.

## 0. Regla de lectura

Cada fila de la matriz tiene cinco piezas y ninguna es opcional: entrega concreta, responsable, prueba o inspección, nivel exigido (C1-L, C1-E, C1-I) y gate que bloquea. Un "sí" solo vale con la prueba ejecutada en el modo declarado y sobre una revisión identificada. La matriz de `n9-matrix.json` es la misma información con IDs estables; si ambas discrepan, manda este documento y la matriz se corrige en el mismo cambio.

Niveles según `tasks/fuentes-y-precedencia.md`: `C1-L` es lectura de código o configuración en una revisión identificada; `C1-E` es ejecución reproducible en ambiente aislado con fixture, comando, esperado y observado; `C1-I` es recorrido integrado con identidad, permisos, persistencia, errores y rechazos. Un documento de plan solo alcanza C1-L sobre sí mismo.

## 1. Modo soportado

### 1.1 Lo que se ofrece

**Instalación por dueño, mono-tenant.** Una instalación sirve a un dueño y, como máximo, a las personas de su misma empresa que comparten la Mesa del piloto; no se aprovisionan empresas como clientes de una misma instalación. La evidencia de esta forma de instalación está en el producto, no en una promesa:

| Hecho | Dónde se ve |
|---|---|
| Cada cuenta tiene su casa: `%USERPROFILE%\.dsh` en escritorio y `/data/users/<id>` en el despliegue | `packages/faberloom/mirror/README.md`, sección Summary |
| El panel instala skills, agentes y reglas en la casa del usuario, no en el despliegue | `docs/faberloom/harness-install.md` |
| Cada `dsh` de usuario lleva su propio token y su tenant de Mesa | `docs/faberloom/mesa-central-postgres.md`, sección Activación |
| La Mesa central aplica una frontera por tenant con Row Level Security | `docs/faberloom/mesa-central-postgres.md`, sección Verificación de aislamiento |

La Mesa compartida por la empresa del piloto **no** convierte el producto en multiempresa. Es infraestructura de una sola empresa piloto, con dos identidades conocidas en el mismo tenant. Lo que falta para servir a dos empresas se enumera en 11b-07 y no se construye en este piloto.

### 1.2 Lo que no se ofrece

- **Multiempresa:** no hay provisión de empresas, ni alta/baja por empresa, ni borrado por empresa, ni credenciales, memoria, correo o copias aisladas y probadas entre empresas. La frontera de la Mesa no cubre el resto del producto.
- **Sincronización compartida:** la sincronización existe solo entre las dos casas del **mismo** dueño (escritorio y despliegue). Compartir filas, memoria o correo entre dueños distintos no se ofrece.
- **Uso por terceros:** nadie distinto del dueño usa la instalación. Publicar el producto o dejar que otra persona lo use activa el gate N9 completo. La fila 11b-01 mantiene esta declaración en el material publicado.

### 1.3 Fuera de alcance declarado y disparador

| Capacidad no ofrecida | Estado | Condición que la mantiene fuera | Disparador que la reactiva |
|---|---|---|---|
| Multiempresa en una instalación | `NOT_APPLICABLE_APPROVED` | Ninguna prueba de aislamiento entre empresas para correo, memoria, credenciales, copias y borrado | Cualquier petición de servir a una segunda empresa, o un cliente piloto que no sea el dueño |
| Sincronización entre dueños o empresas | `NOT_APPLICABLE_APPROVED` | El journal del espejo se descarta si pertenece a otro dueño o gateway (`mirror/README.md`, conflicto y journal) | Cualquier petición de compartir un espacio, una memoria o una bandeja entre dos personas |

Si el disparador se activa, la capacidad se construye y se prueba en un proyecto aparte con la matriz de 11b y 11c ejecutada. No se hereda evidencia de este piloto, porque el modo cambia.

## 2. Credenciales (8b)

### 2.1 Inventario por credencial

Inventario leído en el código, no supuesto. "Falta" nombra la brecha que impide terceros, no una tarea del piloto.

| # | Credencial | Dónde vive hoy | Dueño | Propósito | Falta |
|---|---|---|---|---|---|
| C1 | Contraseña IMAP/SMTP de cada buzón | Campo `secret` de `ConnectionRecord` en el dominio `faberloom_connections` (`connections/src/spec.ts`); la UI la omite al listar | Dueño del buzón | Leer y enviar correo | Una sola fuente de custodia; caducidad; exclusión de copias; cifrado en reposo |
| C2 | Secretos de servidores MCP (cabeceras y entorno) | Referencias en el registro MCP; el valor se escribe en el mediador `faberloomCredentials` (`mcp-registry/src/index.ts`) | Dueño | Herramientas de correo por MCP | Caducidad y rotación programada; prueba de que el registro nunca guarda el valor |
| C3 | Clave de API del proveedor de modelo por agente | Mediador si el seam está montado; si no, campo `apiKey` de `AgentRecord` (`agents/src/index.ts`) | Dueño | Llamadas al modelo | Garantizar el seam montado; prohibir el respaldo en el registro; rotación |
| C4 | Token de consola MWT.ONE y refresh | `signInMwtConsole` los devuelve al llamador; el módulo no los persiste (`connections/src/mwt-onboarding.ts`) | Dueño | Alta de credenciales por empresa | Declarar dónde se persisten, con qué cifrado y caducidad |
| C5 | Credenciales device-bound por empresa (MCP) | Devueltas por la consola como filas `credentials` con su `mcp_url` | Dueño | Acceso MCP a MWT.ONE | Inventario por empresa; revocación al perder el dispositivo |
| C6 | Credencial de runtime de la Mesa | `/opt/mwt-one-harness/.env.mesa`, modo 600 | Operador del despliegue | Conexión `mesa_login` a PostgreSQL | El directorio que la contiene está en 0777 según `mesa-central-postgres.md`: cerrar el directorio |
| C7 | Clave de cifrado de copias externas (age) | `/etc/mwt/mesa-age.key` modo 600 y copia del operador | Operador | Leer copias fuera del host | Custodia dual documentada y probada; procedimiento si se pierden ambas |
| C8 | Clave SSH del endpoint SFTP de respaldo | `/root/.ssh/mesa_sftp_ed25519` | Operador | Transferencia manual | Rotación y retirada; el endpoint no es copia externa |
| C9 | Cuenta de correo que recibe las copias | `/etc/mwt/mesa-offsite.env` modo 600 | Operador | Copia externa cifrada | Rotación de la contraseña; quién más puede leer ese buzón |
| C10 | Clave de firma de publicación y su `keyId` | Configuración del despliegue (`signingKeyPem`, `keyId`); `rotateSigningKey` retira la anterior | Operador | Autenticar el manifiesto de publicación | Dónde se guarda la clave privada; quién puede rotarla; prueba de clave retirada |
| C11 | Credencial interna del espejo | `FABERLOOM_MIRROR_KEY` compartida por despliegue, o `<dataDir>/<id>/.mirror-key` por cuenta | Operador | Aceptar llamadas del espejo | Preferir una clave por cuenta; rotación; caducidad |
| C12 | Token HMAC por usuario del gateway | Emitido por `startInstance`; viaja como `Authorization: Bearer` | Usuario y gateway | Autenticar al usuario en la API de Mesa | Caducidad, revocación y registro de emisión |

### 2.2 Régimen por credencial

Ninguna credencial tiene una caducidad declarada en este inventario. "Sí" en revocación significa que existe un mecanismo nombrado en el código; "no probada" significa que este encargo no lo ejecutó.

| # | Rotación | Caducidad | Revocación | Sustitución | Incidente |
|---|---|---|---|---|---|
| C1 | Volver a guardar la conexión; no probada | No definida | Reemplazar o borrar el secreto; no probada | Volver a guardar; parcial | Sin runbook |
| C2 | Manual por servidor MCP | No definida | Mediador: sí | Sí, con valor nuevo | Sin runbook |
| C3 | Guardar clave nueva en el seam | No definida | `clearKey`; sí | Sí | Sin runbook |
| C4 | Nuevo inicio de sesión en la consola | La que emita la consola; no declarada | En la consola; no probada aquí | Nuevo inicio de sesión | Sin runbook |
| C5 | Nueva emisión por la consola | La que emita la consola; no declarada | En la consola; no probada aquí | Nueva emisión | Sin runbook |
| C6 | Contraseña nueva y reinicio; no probada | No definida | `ALTER ROLE`; no probada aquí | Sí | Sin runbook |
| C7 | Nueva identidad age y recifrado de copias; no probada | No definida | Retirar copias cifradas | Sí | Pérdida de ambas claves documentada como límite, sin runbook |
| C8 | Clave SSH nueva y retirada de la anterior | No definida | Retirar la clave de `authorized_keys` | Sí | Sin runbook |
| C9 | Contraseña nueva del buzón de copias | No definida | Cambiar credencial del buzón | Sí | Sin runbook |
| C10 | `rotateSigningKey`; implementada, no ejecutada aquí | `retiredAt` de la rotación, no por fecha | `retire` y `rotateSigningKey` | Sí, con `keyId` nuevo | Sin runbook |
| C11 | Cambiar la clave compartida o el `.mirror-key` | No definida | Retirar la clave aceptada | Sí | Sin runbook |
| C12 | Reinicio de la instancia que emite el token | No declarada | Reinicio y emisión nueva | Sí | Sin runbook |

### 2.3 Regla de custodia que se exige antes de terceros

| Requisito | Entrega concreta | Responsable | Prueba o inspección | Nivel | Gate |
|---|---|---|---|---|---|
| 8b-01 Inventario y dueño | Este inventario C1–C12 mantenido junto al despliegue, con una fila por credencial y sin valores | Alejandro (C-FL-08) | Revisión del inventario contra `grep` de campos `secret`, `apiKey`, `token` en los paquetes FaberLoom | C1-L | Publicación |
| 8b-02 Una sola fuente de custodia | Las conexiones de correo dejan de guardar el valor en `faberloom_connections` y pasan a referencia del mediador, como ya hacen los agentes con seam y el registro MCP | Alejandro (C-FL-04/03) | Prueba que guarda una conexión y afirma que el registro solo conserva una referencia; prueba de que `withSecret` sigue funcionando | C1-E | Publicación |
| 8b-03 Rotación y caducidad | Fecha de caducidad por credencial y procedimiento de rotación por tipo; rotación de la clave de firma con `rotateSigningKey` | Alejandro (C-FL-08) | Ejecutar una rotación real por tipo y afirmar que la anterior deja de servir; para firma, manifiesto posterior rechazado con `PUBLICATION_KEY_RETIRED` | C1-E | Terceros |
| 8b-04 Revocación y sustitución | Revocación inmediata por credencial y sustitución en el mismo alcance | Alejandro (C-FL-04) | `packages/faberloom/access/tests/credentials.spec.ts` (rotación y revocación) ampliado con una credencial de cada tipo del inventario | C1-E | Terceros |
| 8b-05 Ausencia en prompts, logs, lecciones, errores y artefactos | Canario por tipo de credencial plantado en custodia y buscado en cada salida | Alejandro (C-FL-04/07) | `packages/faberloom/access/tests/canary.spec.ts` y `credentials.spec.ts` ("does not log a secret") extendidos a conexiones, agentes, MCP y espejo | C1-E | Publicación |
| 8b-06 Cifrado en reposo y permisos | Declaración del medio y del modo de archivo por almacén; cifrado o volumen cifrado probado | Alejandro (C-FL-08) | Inspección del medio y del host: modo de cada archivo con secreto, dueño, grupo; intento de lectura por otra cuenta del sistema | C1-E | Publicación |
| 8b-07 Credenciales en copias | Copias sin secretos, o copias cifradas con llave custodiada y probada | Alejandro (C-FL-08) | Ver 2.4: hoy las copias incluyen `faberloom_connections`; prueba de instantánea sintética que afirma ausencia del canario | C1-E | Publicación |
| 8b-08 Respuesta a incidentes | Runbook: detección, contención, revocación, sustitución, notificación al dueño, postmortem y evidencia | Alejandro (C-FL-04/08) | Simulacro con una credencial de prueba: revocar, sustituir, comprobar rechazo de la antigua y registrar el incidente | C1-E | Terceros |
| 8b-09 Baja del dueño | Procedimiento de baja: revocar todas sus credenciales, detener su copia y borrar sus datos según 12c-03 | Alejandro (C-FL-08) | Ejecución sobre una cuenta sintética; inventario posterior sin credenciales vivas ni copias accesibles | C1-I | Terceros |

### 2.4 Hallazgo que bloquea la publicación

`FABERLOOM_BACKUP_DOMAINS` incluye `faberloom_connections: ['connections']` (`packages/faberloom/backup/src/spec.ts`) y el registro de conexión guarda `secret` con el valor (`connections/src/spec.ts`). Una instantánea del producto escribe, por tanto, la contraseña del buzón dentro de su carga canónica. El mediador de credenciales no declara cifrado en reposo: "at-rest encryption is a deployment concern this module does not claim" (`access/src/credentials.ts`). No hay, en esta revisión, evidencia de que el medio cifre esa carga.

Dos hechos adicionales del mismo archivo de respaldo:

- `faberloom_mcp: ['tokens']` no corresponde al dominio real `faberloom_mcp_registry`. Hoy esa entrada no copia tokens; si alguien corrige el nombre sin cambiar la custodia, los tokens MCP entrarían en las copias sin más.
- `faberloom_agents` incluye la tabla `agents`, donde queda `apiKey` cuando el seam de credenciales no está montado.

La corrección exigida es 8b-02 y 8b-07: el valor sale de los registros copiables, o la copia se cifra y se demuestra con un canario. Mientras no ocurra, el material publicado y las copias que se entreguen a un tercero incumplen 12c-08.

## 3. Datos y retención (12c)

### 3.1 Inventario por tipo

| Dato | Dónde vive | Quién accede hoy | Retención hoy | Eliminación hoy |
|---|---|---|---|---|
| Correo y adjuntos | Buzón del proveedor (Hostinger) y lo que el producto persiste: borradores, propuestas y contexto de sesión; la conversión de adjuntos usa un directorio temporal que se borra en `finally` (`inbound/src/documents.ts`) | Dueño y agente de correo | La del proveedor; no declarada por FaberLoom | No hay borrado por petición en FaberLoom |
| Conversaciones | Registro de sesiones del harness en la casa del dueño | Dueño | No declarada | No hay purga ni borrado por sesión |
| Memoria y lecciones | Dominio `faberloom_memory` (`teachings`, versiones, activaciones, fallos de captura) | Dueño | No declarada | Revocación existe; borrado verificable no |
| Espacios y archivos | `faberloom_spaces` (`spaces`, `files`) y comparticiones en `shares` | Dueño y destinatarios de una compartición | No declarada | Retirar una compartición; no hay borrado en cascada probado |
| Mesa | `faberloom_mesa` en PostgreSQL | Identidades del tenant | No declarada en el producto | No hay borrado por ítem/empresa |
| Avisos internos | `faberloom_notices` | Dueño | No declarada | No hay purga |
| Credenciales | Mediador `faberloom_credentials` y los registros de 2.1 | Dueño y proceso | Mientras exista la credencial | Revocación; no hay borrado del registro |
| Copias de la Mesa | `/opt/backups/mesa-mwt-one` (modo 700) y buzón externo cifrado con age | Operador | Local acotada por variables; buzón: cada copia 72 h, una por día 30 días, máximo 200, mínimo 3 (`mesa-backup.md`) | Poda automática; retirada del buzón documentada |
| Copias del producto | Snapshots de `packages/faberloom/backup` dentro del almacén del producto | Dueño | No declarada | No hay retirada por antigüedad |
| Registros de operación | `/opt/mwt/logs/mesa_backup.log`, `mesa_alert.log`, archivos de estado | Operador | No declarada | No hay rotación declarada |
| Telemetría | Eventos de ejecución y efectos en `faberloom_routines` (`executions`, `effects`); no hay almacén de telemetría aparte en esta revisión | Dueño y operador | No declarada | No hay purga |
| Artefactos publicados | Repositorio y almacén de publicación con manifiesto firmado; `retentionDays` configurable | Operador y lectores | `retentionDays` por despliegue | `retire(revision, reason)` deja registro y rechaza lecturas |

### 3.2 Lo que se exige antes de terceros

| Requisito | Entrega concreta | Responsable | Prueba o inspección | Nivel | Gate |
|---|---|---|---|---|---|
| 12c-01 Inventario por tipo | Tabla 3.1 mantenida con ubicación, acceso y dueño por tipo | Alejandro (C-FL-02) | Revisión contra los dominios declarados en `FABERLOOM_BACKUP_DOMAINS` y los almacenes del despliegue | C1-L | Publicación |
| 12c-02 Base de retención | Decisión escrita por tipo: finalidad, plazo máximo, base (contractual, operativa, legal) y responsable | CEO, con Alejandro | Revisión del documento y contraste con 3.1; ningún tipo sin plazo | C1-L | Terceros |
| 12c-03 Eliminación verificable | Procedimiento de borrado por dueño y por tipo, incluido lo derivado: índices, cachés, colas, copias y comparticiones | Alejandro (C-FL-08/06) | Cuenta sintética: borrar, y afirmar cero registros en cada almacén, cero resultados de búsqueda y cero accesos por enlace | C1-I | Terceros |
| 12c-04 Copias: alcance, cifrado y retirada | Copias por dueño, cifradas o sin secretos, con retención y retirada probadas; copia externa con llave custodiada | Alejandro (C-FL-08) | Restauración de una copia y afirmación de que lo borrado después no reaparece; prueba de que una copia caducada no se puede leer | C1-I | Terceros |
| 12c-05 Acceso y registro | Quién accede a cada tipo, con qué identidad y qué registro queda | Alejandro (C-FL-04) | Recorrido de lectura por un segundo usuario sintético: rechazo y registro del intento | C1-E | Terceros |
| 12c-06 Revisión de artefactos | Lista de artefactos a publicar y revisión previa: código, documentos, imágenes, ejemplos, manifiestos y sitio | Alejandro (C-FL-08/10) | Inspección artefacto por artefacto contra 12c-07 y 12c-08, con lista firmada | C1-L | Publicación |
| 12c-07 Licencias y avisos | `THIRD_PARTY_NOTICES.md` regenerado y verificado; licencia del producto declarada | Alejandro (C-FL-08) | `pnpm run verify-third-party-notices`; revisión de `LICENSE` (MIT) y de los avisos incluidos | C1-E | Publicación |
| 12c-08 Sin secretos, datos reales ni metadatos operativos | Material publicado sin credenciales, sin correo real, sin adjuntos reales, sin nombres de clientes y sin rutas del host | Alejandro (C-FL-04/07) | Canarios de 8b-05 sobre el material; búsqueda de rutas del host, direcciones y nombres; revisión del árbol a publicar | C1-E | Publicación |
| 12c-09 Criterios de rechazo y firma | Lista de rechazo y firma del manifiesto de publicación | C-FL-09 y CEO | Revisión independiente con veredicto; manifiesto firmado verificado con la clave pública del `keyId` | C1-I | Publicación |

Criterios de rechazo, sin excepciones: una credencial o un canario en el material; correo, adjunto o memoria reales; una ruta del host o un nombre de cliente; una dependencia sin aviso; un artefacto que no corresponde al manifiesto; un `keyId` retirado; una prueba de la matriz marcada sin ejecución.

## 4. Aislamiento (11b y 11c)

### 4.1 Frontera que existe hoy

| Frontera | Implementación | Evidencia en el repositorio | Límite |
|---|---|---|---|
| Credencial por dueño | Clave `ownerId` + `connectionId`; dueño ajeno, revocada o vacía se rechaza antes de abrir socket | `access/src/credentials.ts` y `access/tests/credentials.spec.ts` | Cubre el mediador; las conexiones de correo guardan su propio `secret` (2.1, C1) |
| Mesa por dueño y por empresa | `board-isolation.spec.ts`: rechaza lectura de otro dueño y de otra empresa aunque el dueño coincida | `packages/faberloom/board/tests/board-isolation.spec.ts` | Solo la Mesa |
| Firma CEO por tenant | Una firma de otro tenant no se consulta ni se ve | `access/tests/access.spec.ts` | Solo autorizaciones de acciones |
| Unidad de autonomía por tenant | No muestra la unidad de otro tenant con el mismo nombre | `autonomy/tests/autonomy.spec.ts` | Solo automatismos |
| RLS de PostgreSQL | Dos tenants sintéticos: A ve sus filas, B ve cero; `INSERT` ajeno falla | `docs/faberloom/mesa-central-postgres.md` | Solo `faberloom_mesa` |
| Espejo del mismo dueño | El journal de otro dueño o gateway se ignora | `packages/faberloom/mirror/README.md`, `mirror/tests/sync.spec.ts` y `mirror/tests/document.spec.ts` | Solo entre las casas de un dueño |

### 4.2 Lo que no está probado

- Un segundo dueño en el mismo host leyendo correo, adjuntos, conversaciones o memoria del primero.
- Herramientas y destinos MCP por dueño cuando dos identidades comparten un despliegue.
- Copias y restauración por dueño: hoy la copia del producto es por dueño en el manifiesto, pero la copia de la Mesa es de toda la base.
- Borrado por dueño que no deje rastro en índices, cachés ni copias.
- Cualquier aislamiento entre empresas para algo distinto de la Mesa.

### 4.3 Casos futuros y evidencia que exigirían

| Caso | Montaje | Observación esperada | Evidencia | Nivel |
|---|---|---|---|---|
| 11b-02 Credenciales entre dueños | Dos dueños sintéticos, A y B, con una conexión cada uno | B no puede describir, usar ni revocar la de A; el intento queda registrado sin secreto | Prueba nueva en `access/tests` con dos `ownerId`; salida del mediador | C1-E |
| 11b-03 Correo, adjuntos y archivos de espacio entre dueños | B pide el mensaje, el adjunto y un archivo del espacio de A, por identificador y por enlace | Rechazo en el ejecutor, no en la UI; sin apertura de socket al buzón de A y sin lectura del archivo | Prueba de `inbound`/`tool-faberloom`/`spaces` con identidad B; registro del rechazo | C1-E |
| 11b-04 Conversaciones entre dueños | B abre la sesión de A por identificador y busca su contenido | Rechazo; la búsqueda no devuelve resultados de A | Prueba de sesión y de búsqueda con dos casas | C1-E |
| 11b-05 Memoria entre dueños y espacios | A tiene una lección activa; B la pide en el mismo espacio y en otro | B no la recupera; el espacio de A no se filtra por nombre | Prueba de `learning` con dos dueños; `memory.spec.ts` ampliado | C1-E |
| 11b-06 Herramientas y destinos | Dos dueños con servidores MCP distintos | El registro, las credenciales y las llamadas quedan separados; un destino de A no se monta para B | Prueba de `mcp-registry` con dos dueños | C1-E |
| 11b-07 Mesa por empresa | Segundo tenant sintético en la misma base, con datos propios | A no lee ni escribe B; el listado y la búsqueda respetan el tenant | Ya existe la prueba de RLS; falta repetirla con la API y un token de cada tenant | C1-I |
| 11b-08 Copias y restauración por dueño | Copia de A y copia de B; restaurar la de A en una base vacía | Solo aparecen filas de A; B no puede restaurar la copia de A | Prueba de `backup` con dos dueños y una restauración | C1-I |

Ninguno de estos casos se ejecuta en el piloto: el modo soportado es un dueño por instalación. Se enumeran porque son la condición para cambiar de modo, y porque una prueba futura sin este montaje no acredita nada.

### 4.4 Sincronización (11c)

Se ofrece una sola forma: el espejo entre las dos casas del mismo dueño (11c-01). Está apagado por defecto (`FABERLOOM_MIRROR_ENABLED`), transporta filas de agentes, rutinas, flujos, espacios con su memoria, contexto, conexiones, grants, Mesa, inbound, tokens MCP y comparticiones, y resuelve conflictos conservando el valor local y reportando `keptLocal`. Un veredicto viaja degradado a pendiente y una lección activa a propuesta, porque la aprobación ocurrió en la otra casa.

La sincronización **entre dueños o empresas** queda `NOT_APPLICABLE_APPROVED` (11c-02). Si se ofrece, exige pruebas nuevas y no hereda las del espejo actual: duplicados en dos dueños, conflicto con decisión humana en ambos lados, degradación de permisos, alcance de credenciales, journal de otro dueño, propagación de borrados y par reincidente tras una caída. La evidencia actual solo cubre el mismo dueño y no se usa como sustituto.

## 5. Publicación

Antes de publicar se revisa cada artefacto y se firma la lista. La capacidad existe y no se presume montada: `packages/faberloom/publication` aplica un diff aprobado, publica el archivo con manifiesto canónico, firma con Ed25519, activa una revisión, retira con `retire` y rota la clave con `rotateSigningKey`. Lo que el plan exige es usarla, o un equivalente probado, y demostrar el resultado.

Secuencia mínima, en este orden:

1. Lista cerrada de artefactos y su revisión.
2. Licencias y avisos: `pnpm run verify-third-party-notices` y revisión de `LICENSE`.
3. Secretos y datos reales: canarios de 8b-05 y búsqueda de rutas, direcciones, nombres y adjuntos.
4. Higiene de referencias: `pnpm run verify-public-repository-links` y `pnpm run verify-repository-references`, que rechazan identificadores de commit y la URL de organización no permitida en material mantenido.
5. Manifiesto, firma y `keyId` vigente; verificación de la firma con la clave pública.
6. Revisión independiente con veredicto y firma del CEO.

Un artefacto sin los seis pasos no se publica. La matriz no se sustituye por la lista: si un requisito de 8b, 11b, 11c o 12c está pendiente, la publicación se detiene aunque los artefactos estén limpios.

## 6. C-R6 · Reevaluación antes de terceros

| Requisito | Entrega | Responsable | Prueba | Nivel | Gate |
|---|---|---|---|---|---|
| C-R6-01 Nueva identidad o permiso | Análisis de impacto que reabre 8b y 11b y repite los casos afectados | Alejandro (C-FL-04) | Matriz de impacto firmada y casos repetidos sobre la revisión nueva | C1-E | Terceros |
| C-R6-02 Nuevo entorno o composición | Análisis que reabre 12c y 11c; ninguna evidencia anterior se hereda sin comprobar alcance | Alejandro (C-FL-08) | Diff de composición y repetición de los casos de copia, retención y espejo | C1-E | Terceros |
| C-R6-03 Acceso compartido | Evidencia nueva antes de habilitar cualquier compartición entre personas o empresas | Alejandro (C-FL-04/07) | Los casos de 4.3 ejecutados en el modo nuevo | C1-I | Terceros |
| C-R6-04 Niveles por requisito | Cada fila con su nivel alcanzado, no el del conjunto; C1-E en aislado y C1-I en integrado | C-FL-09 | Veredicto independiente que rechaza un nivel calculado desde otra fila | C1-L | Terceros |
| C-R6-05 Decisión y autorización | Registro de la decisión del CEO y de `AUTH-PUBLISH-THIRD-PARTIES` con alcance, fecha y evidencia | CEO | Acta en `D/decisions/` con alcance y evidencia enlazada; sin ella no hay publicación | C1-L | Publicación |

## 7. Lo que queda para el proyecto de terceros

1. Un proyecto propio, con su plan de implementación, que ejecute esta matriz en el modo que se vaya a ofrecer.
2. Corrección de la custodia y de las copias (8b-02, 8b-07) antes de cualquier entrega de material a un tercero.
3. Retención y borrado por tipo, con restauración que no resucite lo borrado (12c-02 a 12c-04).
4. Casos de aislamiento de 4.3 si el modo deja de ser un dueño por instalación.
5. Revisión independiente y decisión del CEO con `AUTH-PUBLISH-THIRD-PARTIES`.
6. Reconciliación de `tasks/traceability.md`, `tasks/todo.md` y `tasks/ESTADO-2026-11-23.md`, que hoy mantienen O11 abierta (el estado la fija en 0 %).

## 8. Estado externo

**`NO LISTO PARA TERCEROS`.**

Este plan no cambia ese estado. Cambiarlo exige dos cosas que no ocurrieron: ejecutar la matriz en otro proyecto, sobre una revisión identificada y en el modo que se ofrezca, y obtener la aprobación del CEO con `AUTH-PUBLISH-THIRD-PARTIES`. Mientras falte cualquiera de las dos, publicar el producto o dejar que otra persona o empresa lo use está prohibido, aunque este documento esté completo.
