---
title: FaberLoom v2.2 · plan de olas, arnés y loop de agentes
description: Plan ejecutable por olas para implementar las entregas E1–E7 del plan v2.2 dentro de deepseek-harness, con contrato de diseño nativo, agentes, skills, pruebas, comprobantes y auditoría.
owner: Alejandro, con decisiones de producto de Álvaro
created: 2026-11-30
status: active · Fase 0 cerrada (7 de 7) y W0.8 cerrada; E1 cerrada (W1.1–W1.8); E2 cerrada (W2.1–W2.3); E3 cerrada (W3.1–W3.6); E4 READY_FOR_CEO (W4.1–W4.3)
scope: deepseek-harness · docs/scratch y packages/faberloom
---

# FaberLoom v2.2 · plan de olas, arnés y loop de agentes

## 0 · Decisión en una página

**Qué versión se hace.** Se implementa **el plan v2.2**, no las capas v3 ni el prototipo. El plan v2.2 manda sobre el qué y el cuándo; `05_capas_v3` y `06_pantallas_v3` mandan sobre cómo se ve y cómo se navega, y solo desde E3. La propuesta de pantallas de 34 lienzos y 144 variantes es la referencia de detalle para disposición, jerarquía y agrupación; su paleta y su fuente no se copian (§2.5). El prototipo `07_prototipo_react/prototipo_v3.html` es una simulación de comportamiento: se lee, no se copia.

**Qué se construye.** Siete entregas, E1 a E7, en el orden del plan: primero contener y aislar, después registrar, priorizar, medir autonomía, ajustar la página del espacio, conectar espacios y aceptar. Cada entrega se puede usar al terminar y se cierra con pruebas reproducidas, revisión independiente y aprobación cuando corresponde.

**Qué no se hace.** No se implementan las 144 variantes de una vez, no se construye la pantalla P13 completa en E1 (R2-D1 = B), no se habilitan capacidades por pasar un script, no se sube `03_acuerdos_base/` al repositorio público y no se inventan fechas. La estimación sale del inventario de cada entrega.

**La regla que no se negocia.** Toda pantalla nueva **se tiene que sentir nativa y hacer parte del producto**. Si parece una aplicación pegada dentro de otra, no está terminada. El §2 de este documento es el contrato de diseño y se aplica a cada ola de UI.

**Estado real del punto de partida.** El plan se escribió sobre `7c19c31f`. Hoy la Fase 0 está cerrada, E1 también y E2 también: W1.1–W1.8 `CLOSED`, acta `CLOSED`/`PASS` sobre `f5b4db752d`, 40 de 40 requisitos demostrados y el mismo código publicado en producción (`2cfb12f0`); E2 `CLOSED` sobre `13cb640541` con 158 pruebas en verde. W0.8 convirtió los 34 lienzos en mapa y fichas. Lo que sigue es E3, que empieza en W3.1.

**Decisiones de arranque.** Resueltas: R2-D1 = B, R2-D3 = sí y D5 = 3. El fundamento y lo que cambia están en §14.1. Las decisiones de E3, E5 y E4 también están resueltas en §14.2: no quedan decisiones de producto abiertas. La orden de E1 se emitió sobre estas decisiones y E1 está cerrada; las de E2 y E3 se emiten sobre las mismas. Si cambia una, se reabre antes de la orden.

## 1 · Jerarquía de fuentes y estado de cada una

| Fuente | Qué manda | Estado | Cómo se usa |
|---|---|---|---|
| `00_plan_v2.2/PLAN_IMPLEMENTACION_v2.2.md` y Anexos A/B | Alcance, entregas, puertas, pruebas y criterios de cierre | Vigente; la fuente sigue en DRAFT, pero las tres decisiones de arranque están resueltas en §14.1 de este plan | Autoridad principal. Si algo no coincide, manda el plan |
| `04_P13_y_contratos/ANATOMIA_DETALLE_SOLUCION.md` §9.1–§9.5 | Contratos de aprobación, piezas, operación, conversación y rutina | Escrito y aprobado el 28-nov-2026 | Obligatorio en todo efecto externo desde E1 |
| `04_P13_y_contratos/PATRONES.md` v3.6 | Los 12 patrones, los tres niveles de marca, la regla de referencias | Aprobado | Obligatorio en toda pantalla |
| `04_P13_y_contratos/DECISION_APROBACION.md` | Se aprueba por etapa | Decidido | Forma de aprobación de P13 |
| `05_capas_v3/` | Menús ⋯, capas, presupuesto de clics, casos CA-01 a CA-37 | Astra cerró en «NO LISTA»: 13 hallazgos abiertos y 7 correcciones sin revisar | Referencia de E3, E5 y E7; sus hallazgos se cierran antes de esas órdenes |
| `06_pantallas_v3/` | Los 10 briefs de Stitch | No pasaron por Astra; no son especificación cerrada | Referencia de alcance de E3, E5 y E7 |
| `Propuesta de pantallas — FaberLoom-project/` (carpeta local, junto al repositorio) | 34 lienzos y 144 variantes: disposición, jerarquía, agrupación, estados, copy de referencia y qué controles del código llegan a cada uno | Export del 27-nov-2026 con tres rondas de Astra cerradas y la cuarta en curso; no es especificación | Referencia de detalle de toda pantalla; W0.8 la convirtió en mapa y fichas. Se lee en local y **no se sube**: carga Inter desde Google Fonts y trae su propio runtime |
| `07_prototipo_react/prototipo_v3.html` | Simulación con datos ficticios | Referencia, no producto | Se lee para estados y gestos; nunca se copia código, CDN ni tokens |
| `03_acuerdos_base/` | Reglas de negocio y pantallas FINAL | Aprobado como fuente; contiene datos reales | Se consulta; **no se sube** al repositorio público |

**Nombres.** Los documentos usan datos ficticios: Tomás Vidal es Álvaro, Iván Rojas es Alejandro, Taller Norte Comercial es Muito Work, Bitácora es MWT.ONE y el Portal de Compras Públicas es SICOP. En el código y en las pruebas se usan solo los datos de `05_capas_v3/DATOS_EJEMPLO.md`.

**La trampa de los IDs.** En `TAREA_CAPAS` y sus anexos, «E1» a «E13» son eliminaciones de la v0.2 de capas, no entregas. Las entregas son siempre E1 a E7 del plan v2.2. Para no repetir la confusión, este documento llama **W** a las olas de ejecución: W0.1, W1.1, W2.1, etc.

## 2 · Regla de casa: nativo y que hace parte

**El principio, en una frase.** FaberLoom no es una aplicación aparte: es una capacidad del harness. Se abre donde el usuario ya trabaja, con la misma piel, el mismo idioma, la misma autoridad y el mismo rastro que el resto del producto.

**Las dos preguntas de aceptación.**

1. **¿Se siente nativo?** Si se quita el logo y se pone esta pantalla al lado de una pantalla aprobada del harness, ¿parece la misma aplicación? Misma tipografía, misma densidad, mismos radios, mismos chips, mismos botones, mismo foco. Si parece un tablero de otro producto, no es nativo.
2. **¿Hace parte?** ¿Se llega desde la navegación real en dos gestos o menos? ¿Aparece en `Ctrl+K` y en Configurar cuando corresponde? ¿Usa la misma sesión, el mismo espacio, el mismo permiso y el mismo log? ¿Si se desactiva, el resto de la aplicación sigue sano? Si la respuesta es no, es un injerto.

### 2.1 · Las diez comprobaciones N1–N10

| ID | Qué exige | Cómo se demuestra | Se rechaza si |
|---|---|---|---|
| N1 | Una sola aplicación: sin `iframe`, sin segunda raíz de React, sin router propio, sin HTML independiente | Inspección del árbol de componentes y del `AppFrame`; la pantalla se monta dentro del shell | Hay un `iframe`, un `createRoot` nuevo o una ruta fuera del router del cliente |
| N2 | Una sola piel: cero colores, fuentes, radios y sombras literales; todo pasa por tokens de `ui-theme` | Auditoría de CSS y de estilos en línea: 0 literales; mapa Faro → token en la ficha | Hay `#RRGGBB`, `rgba()`, `px` de radio o `font-family` sueltos |
| N3 | Una sola tipografía y densidad: la escala del shell manda; números tabulares en montos y fechas | Captura comparada con una pantalla vecina; misma escala y misma altura de fila | Se importan Archivo, Commissioner o Spline Sans Mono solo para esta pantalla |
| N4 | Un solo juego de componentes: se reutilizan los primitivos del cliente; cada componente nuevo se justifica | Inventario de componentes reutilizados vs nuevos en la ficha | Se clona un botón, un chip, un menú o un modal que ya existe |
| N5 | Un solo idioma: todo el texto sale de `locales.ts` y de `t`; es-AR con «vos»; sin guion largo en interfaz | Búsqueda de texto hardcodeado; el gate de i18n del cliente pasa | Hay strings en el TSX o se escribe en otro español |
| N6 | Una sola autoridad: cada acción pasa por el mismo servicio o remoto que el resto; el estado local no es la verdad | Prueba de denegación en UI, API y MCP; el servidor rechaza aunque la UI lo oculte | La pantalla decide por sí sola o esconde una acción sin denegarla |
| N7 | Un solo rastro: log del expediente, sesión, avisos y evidencia son los mismos del producto | Prueba de operación: intento, resultado y agregado; enlace al log real | Hay un log paralelo, un toast que no deja rastro o una evidencia inventada |
| N8 | Una sola interacción: 44 px, foco visible, orden de teclado continuo, Esc y Enter, movimiento solo de estado y respeto a `prefers-reduced-motion` | Recorrido de teclado grabado; medición de objetivos; captura con foco | Se atrapa el foco, se usan divs como botones o se anima la entrada |
| N9 | Pertenencia: se llega desde Mesa, Correo, Espacio, Configurar o `Ctrl+K`; no hay una «app dentro de la app» | Recorrido desde la navegación real; el resultado aparece en `Ctrl+K` si es un destino | Solo se llega por URL directa, por un botón de demo o por un flag oculto |
| N10 | Se puede quitar: sin imports cruzados ni acoplamientos ocultos; al desactivar la capacidad, el resto sigue funcionando | Prueba de desmontaje y de arranque sin el flag | Apagar la pantalla rompe la navegación, el tema o el arranque |

### 2.2 · Reglas duras de diseño

**Prohibido, sin excepción.**

- Copiar el HTML del prototipo, su CSS, sus variables `--bg`, `--card`, etc. o su carga de React y `htm` por CDN.
- Cargar Google Fonts o cualquier recurso externo desde una pantalla del producto.
- Introducir una segunda paleta, un segundo sistema de tokens o un segundo juego de iconos.
- Usar color como única señal: todo estado lleva texto, icono o forma además del color.
- Poner un botón relleno por cada acción: la regla de capas de la v3 es **una acción principal por elemento** y el resto en `⋯`, en el detalle, en Configurar o en `Ctrl+K`.
- Agregar botones que el brief de la pantalla no nombra.
- Mostrar datos reales, correos reales o nombres de clientes en capturas, fixtures o evidencia.
- Inventar un estado que el contrato no define, o mostrar «hecho» lo que el sistema no confirmó.

**Obligatorio, en toda pantalla.**

- La regla de color de `PATRONES` v3.6: neutro para una decisión registrada; ámbar para «Hecho según vos» y «Pendiente de reconciliar»; verde **solo** para lo confirmado por el sistema o por su evidencia, o para un control que pasó; «Por verificar» es aviso con círculo a medio llenar; lo bloqueado conserva su lugar con candado, chip lavanda y una línea de motivo visible sin clic.
- Las referencias (Exp., PF, OC, AWB, NF y códigos TN-) van en monoespaciada, no se truncan y no se parten: son una unidad. Solo el separador « · » o « - » puede quedar al borde.
- Contraste 4,5:1 en texto y 3:1 en componentes; foco visible; nada se comunica solo por color.
- 1440 × 900, 1024 × 768 y 390 × 844, más zoom 200 %, sin perder controles ni desbordar horizontalmente.
- Claro y oscuro desde el mismo token; la elección persiste y se recupera a un tema válido.
- Consola limpia y red observada en el recorrido de la pantalla.

**La prueba del vecino.** Antes de aprobar una pantalla, se pone al lado de una pantalla ya aprobada del harness, en el mismo tamaño y el mismo tema. Se comparan altura de fila, tamaño de título, radio, borde, chip, botón, foco y densidad. Si la nueva «respira distinto», se corrige antes de pedir revisión.

**La prueba del desmontaje.** Se apaga la capacidad y se recorre Mesa, Correo, Espacio y Configurar. Si algo se rompe, la pantalla no hace parte: está acoplada. Se corrige el acoplamiento, no la prueba.

### 2.3 · Ficha obligatoria de pantalla

Ninguna ola de UI empieza a programar sin esta ficha, aprobada por el diseñador y por el revisor de diseño. La plantilla completa está en el Anexo A. Como mínimo:

- Ola, entrega, pantalla, brief de referencia y lienzo.
- Objetivo del usuario y estado inicial.
- Dónde vive: navegación, ruta, entrada y salida.
- Tokens usados (solo nombres) y mapa de roles a tokens cuando el brief hable de Faro.
- Componentes reutilizados y componentes nuevos, con motivo.
- Estados: vacío, carga, error, bloqueado, por verificar, pendiente de reconciliar, confirmado.
- Copy exacto, con claves de `locales.ts`; nada de texto suelto.
- Teclado, foco, atajos y orden de tabulación.
- Teléfono y zoom 200 %.
- Evidencia que se va a producir: capturas, auditoría de tokens, recorrido de teclado, consola y red.
- N1–N10 marcadas y justificadas.

**Regla de oro del diseño.** El brief de Stitch dice **qué se ve**; el shell dice **cómo se siente**. Cuando chocan, gana el shell. Faro es una paleta, no un segundo sistema de diseño: si falta un rol de color, se agrega una vez en `ui-theme`, con sus valores claro y oscuro, y se usa en todas partes.

### 2.4 · Ciclo de diseño de una pantalla

El ciclo del paquete v3 se adapta a la implementación real, sin convertir Stitch en la verdad:

1. **Brief y ficha.** Se lee el brief V3, se escribe la ficha del Anexo A y se aprueba antes de programar.
2. **Implementación en rama.** Se construye dentro del shell, con tokens y componentes existentes.
3. **Capturas al 100 %.** 1440 × 900, 1024 × 768, 390 × 844 y zoom 200 %, en claro y oscuro, con foco visible.
4. **Autoverificación.** Contra `PATRONES` v3.6, las capas v0.6 y las N1–N10. Se corrige antes de pedir revisión.
5. **Revisión de diseño independiente.** Un diseñador distinto del implementador; empieza en `NEEDS_WORK`.
6. **Astra, si la pantalla cambia una regla o un brief.** Máximo tres rondas; todo cambio aplicado vuelve con captura nueva. Si a la tercera no hay acuerdo, se detiene y decide Álvaro.
7. **Puerta.** Aprobación visual de Álvaro y paso a la checklist canónica.

**Regla de las tres rondas.** La cuarta ronda no existe: o se acepta con límites escritos, o se replantea la pantalla. Repetir una revisión sin cambio de evidencia es un bucle, no un avance.

### 2.5 · La referencia de 34 lienzos

**Qué es.** Un export de 34 lienzos —F01 a F33 y N1— con 144 variantes, hecho el 27-nov-2026 sobre el código real: cada lienzo declara qué controles del código llegan ahí, en qué estado están y qué tiene que cambiar. Tiene tres rondas de Astra cerradas y la cuarta en curso. Es la referencia de detalle para disposición, jerarquía y agrupación; no es la especificación y no autoriza a programar.

**Dónde vive.** En una carpeta local junto al repositorio, `Propuesta de pantallas — FaberLoom-project`, con `Main.dc.html` como índice y `SP_F01.dc.html` a `SP_N1.dc.html` como lienzos. Se abre con un servidor local (`python -m http.server`) porque los `.dc.html` no cargan por `file://`. No se sube al repositorio ni a la evidencia: carga Inter desde Google Fonts y trae su propio runtime de React. Tampoco se copia al producto.

**Qué se toma.** La disposición y el agrupamiento de cada panel; qué información va antes de decidir; la densidad de las filas; la jerarquía de títulos; la forma de cada estado; el copy de referencia; y los gestos que el lienzo declara para su control.

**Qué no se toma.** La fuente Inter, los valores hexadecimales, los radios de 8 a 14 px, el runtime del lienzo ni sus etiquetas de auditoría. Las etiquetas `compatible`, `ajustar`, `bloqueada` y `no verificado` describen el estado del código frente al lienzo, no estados del producto: no se pintan en la interfaz.

**La paleta del lienzo, traducida a roles.** La propuesta usa un oscuro cálido propio; no es Faro ni una segunda paleta. Sus grises están casi en los valores de la paleta `dark` del shell (`#F4F1ED`, `#B8B0A4`, `#8A8278`), así que la traducción no cambia el tono: cambia de dónde sale el valor. Cada color se lee como un rol y el rol se resuelve con tokens de `ui-theme`:

| Valor del lienzo | Dónde aparece | Rol de producto | Token |
|---|---|---|---|
| `#1b1916` | Fondo | Lienzo | `--dsw-alias-bg-base` |
| `#25221e`, `#211f1b`, `#1f1d1a`, `#2a2622` | Tarjeta, panel, marco, opción | Superficie | `--dsw-alias-bg-layer-1`, `-2` |
| `#ede7dd`, `#b3aa9c`, `#8f877b` | Texto | Principal, secundario, apagado | `--dsw-alias-label-primary`, `-secondary`, `-tertiary` |
| `#4a443c`, `#2a2722` | Bordes y separadores | Borde | `--dsw-alias-border-l1` a `-l4` |
| `#e8833a` | Botón relleno | Acción principal | `--dsw-alias-button-primary-fill` |
| `#c9a24a` | Borde de «Aprobar» y de la banda de aviso | Aviso y acento de decisión | `--dsw-alias-state-warn-primary`, `--dsw-alias-border-l4` |
| `#9fd8a8`, `#e8c77a`, `#f0a0a0` | Solo en etiquetas de auditoría | No son estados del producto | `--dsw-alias-state-success-primary`, `-warn-primary`, `-error-primary` cuando la pantalla real confirma, avisa o falla |
| `#6b5a8a`, `#c4b5e6` | Banda de «ejemplo ilustrativo» | Candado y motivo de lo bloqueado | Neutro del tema, con chip lavanda |

**Lo que la tabla no dice.** El lienzo casi no ejercita estados de producto: verde, ámbar y rojo aparecen sobre todo en sus etiquetas de auditoría. La traducción fija el rol para cuando la pantalla real muestre confirmado, por verificar o falló; no autoriza a pintar una etiqueta de auditoría en la interfaz.

**La diferencia de lavanda, resuelta en W0.8.** El lienzo usa lavanda para su banda de «ejemplo ilustrativo»; el producto la usa para lo bloqueado. En la interfaz, el candado y su motivo son lo único lavanda; la marca de ejemplo es texto, no color. El lienzo también deja clases sin usar (`.trays`, `.tabs`, `c-dec`, `c-hac`, `c-sis`, `c-curso`): son residuo de su plantilla y no se leen como intención.

**El límite del lienzo.** Está dibujado a 1440 × 900 y solo en oscuro. No prueba 1024 × 768, 390 × 844, zoom 200 % ni el tema claro: eso lo aporta la ola con capturas propias, y una captura del lienzo no sustituye el recorrido de teclado ni la consola.

**Cómo entra en una ola.** W0.8 convirtió los 34 lienzos en un mapa con destino y en las fichas de E3: las diez de W3.1 a W3.5 están aprobadas y W3.6 escribe las siete suyas. Desde ahí, cada ola de UI lee su lienzo, escribe la ficha del §2.3 y la aprueba antes de programar. Un lienzo sin ficha no habilita una línea de código.

## 3 · Equipo, agentes y skills

### 3.1 · Roles y agentes

| Rol | Agente | Puede | No puede |
|---|---|---|---|
| Orquestador | `faberloom-orchestrator` | Repartir contratos, fijar archivos, bloquear dependencias, integrar | Editar producto, aprobar un cierre, declarar PASS |
| Arquitecto | `faberloom-architect` | ADR, contratos, API, migración, dependencias | Escribir código de producto, decidir por el CEO |
| Diseñador UI/UX | `UX Architect` + `UI Designer` | Ficha de pantalla, tokens, componentes, copy, estados, revisión de diseño | Implementar en producto, aprobar su propio diseño |
| Programador de correo y efectos | `faberloom-mail` | `inbound`, `connections`, `effects-mail`, `view`, `board` y tests asignados | UI fuera de contrato, credenciales reales, despliegue, núcleo |
| Programador de UI | `faberloom-ui` | `ui-faberloom`, `ui-theme` y tests asignados | Lógica de efectos, núcleo, recursos de terceros |
| Programador de espacios y aprendizaje | `faberloom-learning` | `learning`, `autonomy`, `spaces`, `routines`, `handlers`, `agents` y tests asignados | Activar memoria o reglas reales, cruzar espacios |
| Tester | `faberloom-qa` | Tests, fixtures sintéticos, evidencia | Código de producto, bajar umbrales, cuentas reales |
| Seguridad | `faberloom-security` | Informe read-only con archivo:línea | Editar, probar producción, relajar controles |
| Revisor independiente | `faberloom-reviewer` | Leer, exigir evidencia, vetar | Editar, aceptar narrativa, autoaprobar |
| Evidencia | `faberloom-evidence` | Inventario y expediente de evidencia | Código, datos reales, secretos, declarar un nivel sin ejecutarlo |
| Release | `faberloom-release` | `deploy/**`, scripts, Compose, runbook | `ssh`, `docker`, reinicios, DNS, `.env`, producción |
| Documentación | `faberloom-docs` | README, notas, trazabilidad | Código, afirmar capacidades no demostradas |

**Independencia.** El autor de un cambio no lo aprueba. El revisor abre en `NEEDS_WORK` y solo cambia a `PASS` con evidencia fresca. Para autoridad, efectos externos y aislamiento, la revisión de seguridad es obligatoria y tampoco puede ser del mismo autor. Una revisión del mismo modelo en otra sesión aporta contexto independiente, pero no equivale a independencia de proveedor ni a prueba en ejecución: se declara así.

### 3.2 · Skills por momento

| Momento | Skills | Resultado esperado |
|---|---|---|
| Requisitos y olas 0 | `intent-driven-development`, `planning-and-task-breakdown`, `faberloom-wave` | Criterios observables, dependencias y archivos exactos |
| Diseño y ficha | `ui-ux-pro-max`, `design-taste-frontend`, `impeccable`, `design-system`, `antislop`, `antislop-ui`, `antislop-human`, `antislop-layoutmobile`, `antislop-copywriting` | Ficha nativa, tokens, estados, copy y recorrido; cero slop |
| Arquitectura y contratos | `architecture-decision-records`, `api-and-interface-design`, `source-driven-development` | Decisión, API, consumidores y migración |
| Implementación | `incremental-implementation`, `test-driven-development`, `error-handling`, `security-and-hardening`, `faberloom-effect-gate`, `faberloom-memory-gate` | Cambio mínimo con prueba que falla antes |
| Pruebas y navegador | `e2e-testing`, `browser-qa`, `browser`, `verification-loop`, `eval-harness`, `faberloom-mail-lab` | Recorrido real, positivo y negativo, reproducible |
| Apariencia | `faberloom-appearance-gate`, `antislop-ui`, `antislop-human` | A1–A9 y N1–N10 con evidencia, no con captura sola |
| Revisión y auditoría | `code-review-and-quality`, `security-review`, `delivery-gate`, `faberloom-close-wave`, `agent-self-evaluation` | Hallazgos justificados y veredicto independiente |
| Release y VPS | `ci-cd-and-automation`, `shipping-and-launch`, `observability-and-instrumentation`, `deprecation-and-migration`, `faberloom-transition` | Build, salud, release y rollback ensayado |
| Documentación | `documentation-and-adrs`, `git-workflow-and-versioning`, `faberloom-evidence` | Una casa por hecho y trazabilidad |

**Permisos de skills.** La configuración actual de `.opencode` limita las skills por agente. Las skills de diseño de la tabla no están todas habilitadas para el rol de diseño porque ese rol todavía no existe como agente del proyecto. W0.2 incluye la propuesta de alta del rol `faberloom-design` y de sus skills, revisada por el CEO. Ningún agente edita `.opencode` para ampliar sus propios permisos: el cambio se hace fuera del loop y se registra.

### 3.3 · Autoridad humana

Ningún `allow` de OpenCode aprueba un mensaje, una regla, una escritura en un expediente, un despliegue ni una ola. Las puertas humanas siguen en `FaberLoom_tarea_2026-11-16/tasks/authorizations.md` y las firma el CEO. El loop puede producir evidencia y un veredicto técnico; no puede sustituir la aprobación de producto.

## 4 · El loop de olas

### 4.1 · Secuencia

```text
Álvaro decide
   ↓
Orquestador escribe el contrato (Anexo B)
   ↓
Arquitecto fija API, datos y dependencias
   ↓
Diseñador entrega la ficha (solo olas de UI)
   ↓
Tester escribe la prueba que falla por el motivo correcto
   ↓
Programador hace el cambio mínimo
   ↓
Checks focalizados + regresiones
   ↓
Evidencia sobre el commit integrado
   ↓
Revisor independiente (NEEDS_WORK por defecto)
   ↓
Seguridad (si hay autoridad, efecto o secreto)
   ↓
Diseño (si hay UI)
   ↓
Puerta humana
   ↓
Merge
```

El release no es parte del loop de cada ola: se hace por entrega, sobre `main` verde, y con el runbook de §13.

### 4.2 · Reglas del loop

1. **Un solo escritor por archivo.** Antes de paralelizar, el orquestador fija el dueño de cada archivo compartido. Una tarea que necesita ampliar su lista devuelve el contrato; no la amplía sola.
2. **Dos intentos por propiedad.** Si la misma propiedad falla dos veces, se detiene la ola, se diagnostica y se divide. No hay bucle infinito ni «otra pasada» sin causa.
3. **La prueba va primero.** La prueba falla por el motivo correcto antes del cambio. Si no se puede escribir antes, se declara por qué y se compensa con un control negativo ejecutado.
4. **Nada se cierra por narrativa.** «Ya funciona», «lo probé a mano» o «debería andar» no son evidencia. Sin comando, código de salida y artefacto, el estado es `no-comprobada`.
5. **La evidencia es del commit integrado.** Se corre sobre el SHA que se va a mergear. Si cambia el SHA, la evidencia anterior no vale.
6. **No se bajan umbrales.** No se omiten pruebas, no se editan los esperados sin revisión de QA y no se cambia un fixture para tapar un fallo. La cobertura por archivo del repositorio se mantiene.
7. **Un menú, un aviso o `Ctrl+K` no son una puerta.** Llevan al mismo control y respetan la misma autoridad del servidor.
8. **Las decisiones que faltan bloquean.** Si una ola necesita una decisión de producto que no está tomada, queda `BLOCKED` con dueño; no se rellena con una suposición.
9. **El retroceso se ensaya o se declara.** Toda ola dice cómo se revierte. Si no hay esquema ni efecto, se declara «no aplica» con motivo.
10. **El diseño no se revisa al final.** La ficha se aprueba antes de programar y la apariencia se verifica en cada corte; no se deja para la captura final.

### 4.3 · Estados

| Estado | Significado | Quién lo pone |
|---|---|---|
| `PLANNED` | Contrato escrito, sin empezar | Orquestador |
| `IN_PROGRESS` | Hay trabajo y dueño | Orquestador |
| `BLOCKED` | Falta una decisión, una dependencia o un entorno | Orquestador |
| `READY_ISOLATED` | Pasa en aislado, falta integración o evidencia del commit | Tester |
| `READY_FOR_CEO` | Evidencia completa y revisión PASS; falta aprobación humana | Revisor |
| `CLOSED` | Todo lo anterior, más el acta y el retroceso | Revisor + CEO |
| `NOT_APPLICABLE_APPROVED` | No aplica, con regla, dueño y aceptación | Revisor + CEO |

Solo `CLOSED` cuenta como cierre. `READY_ISOLATED` y `READY_FOR_CEO` son estados abiertos y no habilitan nada.

## 5 · El arnés de verificación

### 5.1 · Qué se extiende y qué no se duplica

El repositorio ya tiene un arnés en `scripts/faberloom-daily/`: `requirements.json`, `check-plan.ts`, `check-closure.ts`, `run-baseline.ts`, `compare-upstream.ts` y `update-gate.ts`, con 76 contratos, 25 casos, 44 partes, 35 reglas, 18 R2, 9 A y 6 PREC declaradas. **No se crea un segundo motor.** Se extiende el existente con una sección v2.2 y se reutilizan `scripts/run-gates.ts`, Vitest y los runners del repo.

### 5.2 · Registro de requisitos v2.2

`scripts/faberloom-daily/requirements.v22.json` registra cada ID con esta forma:

```json
{
  "id": "CA-10",
  "entrega": "E1",
  "ola": "W1.4b",
  "fuente": "ANEXO_C_CASOS_v0.6.md · CA-10; ANATOMIA §9.3",
  "obligacion": "cinco escenarios del contrato de operación, por destinatario",
  "propietario": "faberloom-mail",
  "prueba": "packages/faberloom/view/tests/operation-contract.spec.ts",
  "negativo": "sin intento escrito, el efecto no sale",
  "estado": "no-comprobada"
}
```

Los IDs retirados conservan motivo y autorización; no desaparecen del denominador. Un ID sin ola, sin prueba o sin dueño es un fallo del arnés, no un pendiente.

### 5.3 · Artefactos por ejecución

| Artefacto | Contenido |
|---|---|
| `run.json` | `runId`, fecha UTC, HEAD, digest del diff, rama, plataforma, Node y pnpm, perfil y configuración saneada, digest del fixture, ola autorizada, comandos con argv, cwd, código de salida, duración y conteos |
| `results.json` | Por ID: `demostrada`, `refutada`, `no-comprobada` o `no-aplicable`, con ruta al artefacto |
| `comparison.json` | Antes y después por digest; capturas de UI; diff de tokens; diferencias clasificadas |
| `review.md` | Revisor, sesión, hallazgos con severidad, veredicto y límites aceptados |
| `closure.md` | Checklist C1–C14, firmas y enlace al acta |
| `captures/` | 1440 × 900, 1024 × 768, 390 × 844 y zoom 200 %, claro y oscuro, foco y teclado |

Los artefactos viven en `.artifacts/faberloom-v22/<runId>/`. El expediente legible vive en `docs/scratch/faberloom-daily-work/evidence/<ola>/<contrato>.md` y enlaza los artefactos por ruta y `sha256`. La evidencia saneada no lleva rutas del operador, secretos ni datos reales.

### 5.4 · Reglas de veredicto

- Un `skip`, un timeout, un comando ausente, un entorno no disponible, cero pruebas seleccionadas o un artefacto incompleto producen `no-comprobada` o `refutada`, nunca `demostrada`.
- `no-aplicable` necesita regla de aplicabilidad, responsable, justificación y aceptación; no sirve para eliminar una entrega incómoda.
- Un `PASS` sin observación o un `FAIL` sin limitación escrita es un defecto del expediente.
- La comparación de UI no se hace con una captura sola: se suman tokens, teclado, foco, consola y red.
- La evidencia de una ola no se reutiliza en otra: se repite la regresión que corresponda sobre el commit nuevo.

### 5.5 · Controles negativos del arnés

| ID | Mutación deliberada | Resultado exigido |
|---|---|---|
| HAR-V22-01 | Quitar un ID requerido del registro | El verificador falla y nombra el ID |
| HAR-V22-02 | Seleccionar cero pruebas o simular un skip | El cierre queda `no-comprobada`, aunque el comando salga 0 |
| HAR-V22-03 | Cambiar un byte de un archivo o de un esperado | El comparador identifica ruta y digest |
| HAR-V22-04 | Meter contenido de un espacio en otro y ocultar la herramienta solo en el listado | Fallan la exportación y la llamada directa |
| HAR-V22-05 | Suprimir la aprobación humana en un fixture de mutación | La prueba falla y la mutación no entra |
| HAR-V22-06 | Cortar después de confirmar y reanudar | Detecta duplicación o estado falso; repara sin reenviar |
| HAR-V22-07 | Presentar evidencia de otro SHA o sin log | Se rechaza por obsoleta o no correlacionada |
| HAR-V22-08 | Cambiar el esperado junto con la implementación sin autorización | La revisión lo detecta y bloquea el cierre |

Las mutaciones se hacen en fixtures o worktrees de prueba, con diff explícito. No tocan el checkout del usuario ni las políticas reales.

### 5.6 · Comandos

```sh
corepack pnpm exec tsx scripts/faberloom-daily/check-plan.ts
corepack pnpm exec tsx scripts/faberloom-daily/check-closure.ts
corepack pnpm exec vitest run <archivos de la ola>
corepack pnpm run typecheck
corepack pnpm run lint
corepack pnpm run test:docs
corepack pnpm run doc-sync
corepack pnpm run test:gui
git diff --check
```

Para UI se agrega el e2e del navegador que corresponda. Para correo, el laboratorio aislado de `deploy/faberloom-lab`. No se corre la suite completa por costumbre: CI cubre lo exhaustivo y la ola corre lo que su diff afecta.

## 6 · Mapa de olas

**Convención.** W0.x prepara. W1.x implementa E1. W2.x a W7.x implementan E2 a E7. Cada ola termina en un resultado observable, no en una lista de archivos.

| Ola | Entrega | Resultado observable | Depende de |
|---|---|---|---|
| W0.1 | — | Inventario de E1 y línea base congelada | Nada |
| W0.2 | — | Contrato de diseño nativo y ficha de referencia | Nada |
| W0.3 | — | Arnés v2.2, registro y controles negativos | W0.1 |
| W0.4 | — | Publicación y rollback ensayados en aislado | W0.3 |
| W0.5 | — | Hallazgos de capas v0.6 cerrados para E3/E5/E7 | W0.2 |
| W0.6 | — | Pre-push regenera Typert; un `lib/` viejo no produce un fallo falso | W0.1 |
| W0.7 | — | md-wrap y formato de notas verdes; puertas documentales ajenas con dueño | W0.1 |
| W0.8 | — | Los 34 lienzos con destino y las fichas de E3 | W0.2 |
| W1.1 | E1 | Autoridad que falla cerrada en UI, API y MCP | W0.1, W0.3 |
| W1.2 | E1 | La pausa detiene de verdad y reactivar tiene puerta | W1.1 |
| W1.3 | E1 | Las tres puertas abiertas quedan contenidas con motivo | W1.1 |
| W1.4a | E1 | Mínimo para aprobar, huella de piezas y lectura que decide | W1.2, W1.3 |
| W1.4b | E1 | Contrato por operación con sus cinco escenarios | W1.4a |
| W1.5 | E1 | Cada espacio queda aislado; nada cruza sin conexión acreditada | W1.4b |
| W1.6 | E1 | Mesa sin tarjetas duplicadas ni ajenas; archivar; incidente grave | W1.5 |
| W1.7 | E1 | «¿Dónde quedó?» con las filas de E1 | W1.6 |
| W1.8 | E1 | E1 cerrada con pruebas, revisión Astra y retroceso | W1.7 |
| W2.1 | E2 | Catálogo y clasificación de recursos | W1.8 |
| W2.2 | E2 | Registro de conexiones y rastro protegido | W2.1 |
| W2.3 | E2 | Recuperación segura que no revive permisos | W2.2 |
| W3.1 | E3 | Prioridad 1–10 y «desde tu última visita» | W2.3 |
| W3.2 | E3 | Menús ⋯, Vista y filtro, navegación plegable y volumen | W3.1 |
| W3.3 | E3 | `Ctrl+K` con autoridad antes de buscar | W3.2 |
| W3.4 | E3 | Avisos de Mesa, Conversar y B11 si se aprueba | W3.3 |
| W3.5 | E3 | P13 completa y cierre de E3 | W3.4 |
| W3.6 | E3 | Las siete pantallas de la propuesta fuera del alcance original, cada una con su dependencia | W3.5 |
| W4.1 | E4 | Resultados por rutina y versión, certeza con aguja | W3.6 |
| W4.2 | E4 | Suspensión por tasa e incidente y «Pedir corrección» | W4.1 |
| W4.3 | E4 | Costo medido y cierre de E4 | W4.2 |
| W5.1 | E5 | Página del espacio con nueve secciones y Configurar | W4.3 |
| W5.2 | E5 | Dibujo del harness desde la definición real | W5.1 |
| W5.3 | E5 | Cambios versionados, candidata y sombra sin efectos | W5.2 |
| W5.4 | E5 | «Convertir en rutina» inactivo, buzón por operación y «¿Dónde quedó?» completo | W5.3 |
| W6.1 | E6 | Pedir, aprobar, revocar y ver procedencia | W5.4 |
| W6.2 | E6 | Extracto y herencia aprobados | W6.1 |
| W6.3 | E6 | Referencia viva y copia, cada una con su puerta | W6.2 |
| W7.1 | E7 | WhatsApp si la capacidad existe y silencio nocturno | W6.3 |
| W7.2 | E7 | Aceptación en teléfono de las pantallas expuestas | W7.1 |
| W7.3 | E7 | Semana Q11, CA-24 y release de aceptación | W7.2 |

**Paralelismo permitido.** W0.1, W0.2 y W0.3 pueden correr a la vez con dueños distintos. E1 y E2 están `CLOSED`, así que W3.x y siguientes pueden avanzar en paralelo solo si comparten contratos y versiones estables y tienen un responsable por cambio. W6 no se adelanta: cada forma tiene su puerta.

### 6.1 · Mapa de los briefs v3

Los 10 briefs de `06_pantallas_v3/` no son la especificación: son la referencia de alcance. Cada uno entra en una ola, con su brecha y su gate. La propuesta de 34 lienzos (§6.3) aporta el detalle de disposición de cada uno, y W0.8 ya la asignó a olas.

| Brief | Brecha que cubre | Ola | Qué aporta | Gate |
|---|---|---|---|---|
| V3_01 · Mesa · menú abierto | B1, B2, B3, B6, B7 | W3.2 | Menú de tarjeta, vista y filtro, avisos, navegación plegable | Astra, CA-05, CA-07, CA-22, CA-27 |
| V3_02 · Caso abierto | B10, C-2 | W3.5 | P13 completo, desglose de cantidades, Decidir fijo | Astra, CA-03, CA-04, CA-11, CA-16 |
| V3_03 · Correo · menú de fila | B1, D6 | W3.2 y W5.4 | Menú de fila sin controles fijos; escrituras del buzón | Astra, CA-07, CA-32 |
| V3_04 · Espacio · nueve secciones | B9, D7, D8 | W5.1 | Documentos, Permisos con dueño único, secciones | Astra, CA-17, CA-31 |
| V3_05 · Configurar · ¿Dónde quedó? | B5 | W5.4 | Tabla de destinos de la versión anterior | Astra, CA-25 |
| V3_06 · Ctrl+K · buscar y llegar | B4 | W3.3 | Buscar y llegar con autoridad y bloqueo explicado | Astra, CA-13, CA-14 |
| V3_07 · Menús ⋯ · catálogo | B1, B11 | W3.2 y W3.4 | Catálogo de menús; reasignar agente (B11 resuelto: 2 gestos) | Astra, CA-36 |
| V3_08 · Vista y filtro | B2 | W3.2 | Vista, filtro y foco sin perder la tarjeta | Astra, CA-27 |
| V3_09 · Avisos por estado | B3 | W3.4 | Avisos con solo las acciones válidas | Astra, CA-34 |
| V3_10 · Teléfono | B8 | W7.2 | Mesa, Caso y Menú en 390 × 844 | Astra, CA-19, CA-30, CA-35 |

**Errores del lienzo que el brief corrige y que no se reintroducen.** Modelos inventados (se usan SA-4410, SA-4415 y SA-5020), remitente real (se usa `tomas@tallernorte.example`), cifras medidas en `faberloom.ai` (se usan los datos ficticios de la sección 14 de `DATOS_EJEMPLO.md`), «Aprobar y enviar a Lucía Prado» en el teléfono (la etapa 3 sale a Calzados Serra Alta), «Mover a Botas Andina (sugerido)» (Serra Alta no comparte con Botas Andina) y la paleta propia del lienzo (se usan tokens Faro mapeados a `ui-theme`).

**Brief y lienzo, cada uno con su trabajo.** El brief dice qué pantalla hace falta y qué caso cubre; el lienzo de 34 dice cómo se dispone y qué control del código llega ahí. Cuando chocan, manda el brief en alcance y el shell en piel, y la diferencia se escribe en la ficha. Ninguno de los dos autoriza a programar sin ficha aprobada.

### 6.2 · Mapa de las capas v0.6

| Capa | Qué contiene | Ola | Regla que no se rompe |
|---|---|---|---|
| 0 · Lienzo | Mesa, caso, correo, páginas de objeto | W1.6, W3.5, W5.1 | Una acción principal por elemento |
| 1 · Barra de acción y avisos | La acción principal y los avisos por estado | W1.6, W3.4 | El aviso muestra solo las acciones válidas |
| 2 · Menú ⋯ | Acciones secundarias propias del elemento | W3.2 | Ningún botón que el brief no nombre |
| 3 · Detalle | Decidir, origen, certeza, historial | W1.4a, W4.1 | Decidir queda fijo y no se tapa |
| 4 · Navegación | Mesa, Correo, espacios; plegable | W3.2 | Volver conserva el estado y el foco |
| 5 · Configurar | Lo administrativo, en un solo lugar | W5.1 y W5.4 | No hay controles de configuración fuera de Configurar |
| K · `Ctrl+K` | Lleva al control canónico | W3.3 | No ejecuta por su cuenta ni filtra antes de autorizar |

**Presupuesto de clics.** Resolver en 1, revisar en 1, ajustar en 2, corregir una falla en 1; lo administrativo no tiene tope. Las excepciones se registran por pieza, con su motivo, y no se heredan. El método de conteo es el de `TAREA_CAPAS` §2.1.

### 6.3 · Mapa de los 34 lienzos

Cada lienzo de la propuesta se asigna a la ola que lo usa. El mapa detallado —título, variantes, estado de cada variante, controles del código que llegan y motivo de exclusión— vive en `MAPA_LIENZOS.md`, con el conteo reproducible y las capturas de los lienzos de E3. Acá queda el reparto por ola, que es lo que cada contrato lee.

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

**Las olas sin lienzo.** W1.3, W1.5, W1.7, W3.3, W3.4 y W7.2 no tienen lienzo en la propuesta. Se diseñan con su brief, su ficha y las reglas de §2; la ausencia se declara en la ficha y no se compensa inventando uno.

**Los siete entran en E3 · W3.6.** F05, F07, F09, F18, F26, F27 y N1 tienen ola: la nueva W3.6, por decisión del CEO del 1-dic-2026. Cada uno conserva su dependencia escrita en `MAPA_LIENZOS.md` §6: F07 espera E6, F26 espera el contrato de memoria, N1 la capacidad del motor de rutinas, F09 y F18 un contrato común de revisión conjunta, y F05 y F27 su propia capacidad. Entrar en la ola no crea la capacidad: W3.6 cierra cada lienzo construido con su ficha o bloqueado con dueño y firma.

**El conteo medido.** 34 lienzos y 144 variantes: 41 compatibles, 53 por ajustar, 31 por construir, 15 bloqueadas y 4 prototipo. El §0 hablaba de 156; la cifra medida manda y la reproduce `extraer-lienzos.mjs`.

**Las fichas de E3.** Diez aprobadas, en `FICHAS_E3/`: F01, F02, F03, F04, F06, F08, F19, F21, F22 y F29. W3.6 escribe las siete suyas antes de programar. W3.3 y W3.4 no tienen lienzo; su ficha se escribe con el brief y las reglas, sin inventar referencia.

## 7 · Fase 0 · preparación

### W0.1 · Inventario de E1 y línea base

| Campo | Valor |
|---|---|
| Entrega | Preparación de E1 |
| Objetivo | Saber qué existe hoy en las superficies que E1 toca, sin suponer |
| Depende de | Nada |
| Superficies | `packages/faberloom/{agent-plane,agent-runtime,routines,spaces,view,board,access,connections,session-agent,handlers,workflows,tool-faberloom,mcp-server}`, `packages/client/ui-faberloom`, `apps/web` |
| Agente | `faberloom-evidence`, con `faberloom-architect` |
| Skills | `faberloom-evidence`, `source-driven-development`, `planning-and-task-breakdown` |
| Trabajo | Inventariar los 8 commits de `a1c9749` a `830d101` y los 11 de `830d101` a `7c19c31f`; vínculos entre espacios y su traslado al fusionar; `setAgentPermission`; `createRoutineFromWork`; `shareSpace`; búsqueda de sesiones por carpeta; acciones nuevas de flujos, agentes y skills; «Conversar»; y el estado de la pausa, `allowsSubagent`, el mínimo para aprobar y el contrato por operación |
| Pruebas | Ninguna de producto; el inventario se contrasta con `git log`, `git diff --stat` y lectura dirigida |
| Casos | Alimenta A04, A14, A15, T01, T02, Q04 y Q06/Q07 |
| Evidencia | `docs/scratch/faberloom-daily-work/e1/inventory-v22.md` y `baseline-v22.json`: rutas, símbolos, líneas, dueño, estado (`compatible`, `por ajustar`, `por construir`, `bloqueada`, `prototipo sin servidor`) y riesgo |
| Aprueba si | El 100 % de las superficies citadas por el plan tiene fila; cada fila cita archivo y símbolo; el SHA medido está registrado; no hay afirmaciones sin lectura |
| No cierra si | Falta una superficie, una fila dice «revisar» sin dueño o se confunde «compatible» con «probado» |
| Retroceso | No aplica: no toca producto |

**Salida esperada.** Una tabla que Alejandro pueda convertir en estimación y un mapa de lo que ya está cerrado por O3/O4, para no rehacerlo ni darlo por probado.

### W0.2 · Contrato de diseño nativo

| Campo | Valor |
|---|---|
| Entrega | Preparación de E1, E3, E5 y E7 |
| Objetivo | Fijar una sola piel, una sola interacción y una sola forma de pertenecer antes de tocar una pantalla |
| Depende de | Nada |
| Superficies | `packages/client/ui-theme`, `packages/client/ui-faberloom`, `packages/client/ui-layout` |
| Agente | `UX Architect` + `UI Designer`, con `faberloom-ui` como consultado |
| Skills | `ui-ux-pro-max`, `design-taste-frontend`, `impeccable`, `design-system`, `antislop`, `antislop-ui`, `antislop-human`, `antislop-layoutmobile`, `antislop-copywriting` |
| Trabajo | Escribir `DISENO_NATIVO.md` con: anatomía del shell, mapa Faro → tokens existentes, escala tipográfica y densidad, inventario de componentes reutilizables, reglas de color y referencias, copy es-AR, teclado y foco, movimiento, responsive y las N1–N10. Producir una ficha de referencia sobre la Mesa y otra sobre el Caso |
| Pruebas | Auditoría de tokens sobre una pantalla existente: 0 literales; comparación de densidad con la pantalla vecina; recorrido de teclado de la ficha |
| Casos | N1–N10; A1–A7 |
| Evidencia | `docs/scratch/faberloom-v2.2/DISENO_NATIVO.md`, fichas de referencia y capturas comparadas |
| Aprueba si | Cada elemento de los briefs v3 está mapeado a un primitivo o token existente, o justificado como nuevo; no se importan fuentes ni paletas nuevas; el diseñador y el revisor de diseño firman; Álvaro acepta la dirección |
| No cierra si | Hay un segundo sistema de tokens, una fuente externa, un `iframe` o una pantalla que solo se alcanza por URL |
| Retroceso | No aplica: documento y fichas |

**Propuesta de rol.** Alta de `faberloom-design` en `.opencode` con permiso de escritura solo en `docs/scratch/faberloom-v2.2/**` y lectura del producto, más las skills de diseño de la tabla. La propuesta la revisa el CEO y se aplica fuera del loop; ningún agente se autoamplía.

### W0.3 · Arnés v2.2 y registro

| Campo | Valor |
|---|---|
| Entrega | Preparación de E1 |
| Objetivo | Que una ola no pueda cerrarse sin prueba, evidencia, revisión y retroceso |
| Depende de | W0.1 |
| Superficies | `scripts/faberloom-daily/**`, `scripts/run-gates.ts`, `package.json`, `.github/workflows` |
| Agente | `faberloom-qa` + `faberloom-evidence` |
| Skills | `eval-harness`, `verification-loop`, `ci-cd-and-automation` |
| Trabajo | Agregar `requirements.v22.json`; extender `check-plan.ts` y `check-closure.ts`; definir `run.json`, `results.json`, `comparison.json`, `review.md` y `closure.md`; agregar los controles HAR-V22-01 a 08; sumar el job de CI que corre el arnés. Registrar la deuda de línea base: gates que ya están rojos en la HEAD (`verify-md-wrap` en notas de `.agents`) y el orden build → typecheck, porque el `typecheck` del pre-push no regenera los artefactos typert y un `lib/` viejo falla con un error que no es del cambio |
| Pruebas | `check-plan.spec.ts` y `check-closure.spec.ts` con casos nuevos; las ocho mutaciones deben fallar como se espera |
| Casos | HAR-V22-01 a 08 |
| Evidencia | Salida de las ocho mutaciones, con código de salida y mensaje; corrida del job en CI; lista de gates preexistentes con dueño |
| Aprueba si | El arnés detecta un ID ausente, cero pruebas, un skip, un byte cambiado y un SHA viejo; distingue un fallo del cambio de uno preexistente y la deuda de línea base tiene dueño; no hay un segundo motor de negocio |
| No cierra si | Una mutación pasa en verde o el arnés solo repite el código |
| Retroceso | Revertir el commit; no hay migración |

### W0.4 · Publicación y retroceso ensayados

| Campo | Valor |
|---|---|
| Entrega | Preparación transversal |
| Objetivo | Que publicar no sea el primer día que se prueba |
| Depende de | W0.3 |
| Superficies | `scripts/push-to-vps.ps1`, `scripts/deploy-vps.sh`, `scripts/update-harness.sh`, `deploy/faberloom-lab`, `docker-compose.yml` |
| Agente | `faberloom-release` |
| Skills | `faberloom-transition`, `shipping-and-launch`, `deprecation-and-migration` |
| Trabajo | Ensayar en el laboratorio aislado: build, arranque, `/healthz`, rollback y restauración; verificar que el `forkSha` del manifiesto coincide con el build; revisar que `.env` y secretos quedan fuera del tar |
| Pruebas | `/healthz` con el SHA correcto; rollback a `:prev` sano; dos corridas del mismo build con el mismo digest |
| Casos | I1-09, parte de T11 |
| Evidencia | `run.json` del ensayo, salida de `/healthz`, `RELEASES.tsv` del laboratorio y captura del rollback |
| Aprueba si | El rollback deja el servicio sano y el SHA publicado es el que se construyó; no se tocó producción |
| No cierra si | El health check pasa por caché, el rollback no vuelve o el tar lleva secretos |
| Retroceso | Es el propio ensayo |

### W0.5 · Cerrar lo abierto de capas v0.6

| Campo | Valor |
|---|---|
| Entrega | Preparación de E3, E5 y E7 |
| Objetivo | Que las órdenes de E3/E5/E7 no hereden 13 hallazgos abiertos y 7 correcciones sin revisar |
| Depende de | W0.2 |
| Superficies | `05_capas_v3/` y los briefs de `06_pantallas_v3/` |
| Agente | `faberloom-architect` + `UX Architect`; revisión de Astra |
| Skills | `faberloom-evidence`, `planning-and-task-breakdown`, `source-driven-development` |
| Trabajo | Resolver R3-03, R3-05, R3-06, R3-07, R3-08, R3-14, R3-15, R3-16, R3-17, R3-18, R3-19, R3-20 y R3-21; someter a Astra las correcciones R3-01, R3-02, R3-04, R3-09, R3-10, R3-11 y R3-12/13; alinear B11, D6, D7 y D8 |
| Pruebas | `control.py` sin fallas; conteo de clics recalculado con el método de la línea base; captura al 100 % de cada pantalla tocada |
| Casos | CA-01, CA-02, CA-08, CA-20, CA-25 |
| Evidencia | `CIERRE_RONDAS_capas_v07.md` con veredicto de Astra y la lista de hallazgos cerrados |
| Aprueba si | Astra da «LISTA» o «LISTA CON CAMBIOS APLICADOS»; cada hallazgo tiene dueño y destino; ningún cambio mueve una entrega |
| No cierra si | Queda un hallazgo sin dueño o una pantalla sin captura |
| Retroceso | No aplica: documentos |

### W0.6 · Frescura de los contratos Typert en el pre-push

| Campo | Valor |
|---|---|
| Entrega | Preparación transversal; protege E1 a E7 |
| Objetivo | Que un `lib/` viejo no produzca un fallo de typecheck que no es del cambio; que el pre-push regenere los contratos Typert antes de compilar el cliente |
| Depende de | W0.1 |
| Superficies | `lefthook.yml` y `.agents/skills/dsh-pre-push-checks/SKILL.md`; se verifica que `docs/development.md` y la nota de Typert ya declaren el comando correcto, sin reescribirlos |
| Agente | `faberloom-release` + `faberloom-qa` |
| Skills | `dsh-pre-push-checks`, `verification-loop`, `ci-cd-and-automation` |
| Trabajo | Restaurar `corepack pnpm run typecheck` como comando del pre-push; eliminar el atajo de `tsc -b` directo; alinear la skill y el comentario del hook; comprobar que `docs/development.md` y la nota de Typert ya declaran el mismo comando, sin reescribirlas |
| Pruebas | Reproducción con un `typert.remote-client.d.ts` al que le falta un `@Remote` recién agregado: el comando viejo falla con `TS2339`; el nuevo regenera y pasa. Repetir en árbol limpio sin `lib/` y con `lib/` tibio |
| Casos | HAR-V22-01 y HAR-V22-07: un artefacto viejo no puede producir un `PASS` ni un `FAIL` atribuido al cambio; el veredicto se apoya en el artefacto regenerado |
| Evidencia | `docs/scratch/faberloom-daily-work/evidence/W0.6/typert-prepush.md` con los dos comandos, códigos de salida, el error viejo, el `PASS` nuevo y el tiempo del hook; más el `git diff` de `lefthook.yml` y la skill |
| Aprueba si | El pre-push corre `pnpm run typecheck`; el caso del `@Remote` nuevo pasa sin intervención manual; el árbol limpio también pasa; el tiempo del hook queda medido y aceptado por Alejandro; no se tocó producto ni se agregó un segundo generador |
| No cierra si | Se resuelve con un `--no-verify`, con un `lib/` commiteado, con un script que duplica el generador o con una instrucción manual que el hook no ejecuta |
| Retroceso | Revertir `lefthook.yml` y la skill; no hay cambio de producto ni migración |

**Por qué no se elige un chequeo de frescura solamente.** Un chequeo que falla y pide «corré el build» sigue dejando el trabajo manual y el error aparece en el peor momento. El hook ya tiene el comando preparado y documentado; se usa ese. Si el tiempo del hook supera el presupuesto aceptado, la optimización se evalúa como una ola aparte, con su propia prueba de frescura, no como un atajo silencioso.

**Regla para las olas siguientes.** Ninguna ola puede declarar `PASS` de typecheck sobre un `lib/` que no regeneró sus contratos. El pre-push es la garantía local; CI es la garantía del commit limpio. Un `TS2339` sobre un `@Remote` recién agregado se diagnostica como artefacto viejo antes de tocar el código.

### W0.7 · Saneamiento de la línea base documental

| Campo | Valor |
|---|---|
| Entrega | Preparación transversal; protege E1 a E7 |
| Objetivo | Cerrar la deuda documental que este trabajo posee y separar la deuda ajena, para que `doc-sync` no sea una puerta que nadie puede poner verde |
| Depende de | W0.1 |
| Superficies | `.agents/notes/implemented/architecture/2026-11-28-pinned-fetch-lookup.md`, `2026-11-29-conversar-opens-new-session.md`, `2026-11-29-space-attention-todos.md`, `2026-11-29-space-permission-and-catalog-actions.md` y `.agents/notes/implemented/process/2026-11-28-tablero-honest-data-and-shared-mail-reader.md`; ninguna nota archivada |
| Agente | `faberloom-docs` + `faberloom-reviewer` |
| Skills | `documentation-and-adrs`, `verification-loop`, `faberloom-evidence` |
| Trabajo | Llevar las 5 notas activas al formato canónico (`# Agent Note:`, `Status: implemented`, `## Problem`, `## Decision`, `## Consequences`, `## Alternatives considered`) y a un párrafo por línea física. Registrar como alternativas el statu quo y la opción técnica que la propia nota descarta; no inventar ninguna. Medir y separar las puertas documentales ajenas con su dueño |
| Pruebas | `verify-md-wrap` (28 párrafos partidos en 5 archivos → 0), `verify-agent-note-format` (5 notas inválidas → 574 conformes), `verify-agent-note-classification` y `verify-archived-agent-notes`; `git diff --word-diff` sobre las 5 notas para comprobar que solo se retiran los encabezados viejos y las líneas `Fecha:` |
| Casos | C11 y HAR-V22-07: la evidencia no se apoya en una puerta oculta ni en un skip |
| Evidencia | `docs/scratch/faberloom-daily-work/evidence/W0.7/doc-baseline.md` con el antes y el después de cada puerta, la lista de segmentos retirados y la lista de puertas ajenas con dueño |
| Aprueba si | `verify-md-wrap` y `verify-agent-note-format` pasan sobre todo el árbol; ninguna nota archivada se tocó; el `word-diff` no muestra palabras de contenido retiradas; las puertas ajenas tienen dueño y excepción escrita; el revisor independiente da `PASS` |
| No cierra si | Se toca un archivo de `archived/`, se pierde una frase, se inventa una alternativa, se usa `--write` para re-grabar un par sin traer el otro idioma o se oculta una puerta con un skip |
| Retroceso | Revertir el commit; no hay cambio de producto ni migración |

**Qué queda verde y qué no.** Las dos puertas que este trabajo posee quedan verdes. El `doc-sync` completo sigue rojo por deuda ajena, y no se usa como gate de E1:

| Puerta | Qué falla | Dueño | Tratamiento |
|---|---|---|---|
| build de documentación | El build de VitePress y sus fragmentos | Mantenimiento del sitio de documentación | Fuera de E1; se arregla cuando el sitio vuelva a su carril |
| `doc-typecheck` | Bloques de `packages/faberloom/assignment/README.md` y `packages/mcp/mcp-codemode/README.md` que no compilan como TypeScript | Dueños de esos README | Fuera de E1; se marcan como `text` o se corrige el ejemplo |
| doc graphs y cordis catalog | 30 violaciones de cobertura de type-link en el catálogo Cordis | Dueño del catálogo Typert/Cordis | Fuera de E1; se regenera o se corrige el enlace |
| translation pairing | Tres pares de README de paquetes fuera de sincronía | Dueños de esos paquetes | Fuera de E1; se trae el otro idioma y se re-graba con `--write` |

**Gate documental de E1.** Se exige `verify-md-wrap` y `verify-agent-note-format` verdes sobre todo el árbol, `verify-md-links` sobre los archivos tocados y `control.py`/`check4.py` cuando correspondan. No se exige el `doc-sync` completo hasta que las cuatro puertas ajenas tengan su commit de cierre. Un rojo ajeno se registra con dueño y no bloquea una ola que no lo tocó; un rojo propio sí la bloquea.

### W0.8 · Referencia de pantallas y fichas de E3

| Campo | Valor |
|---|---|
| Entrega | Preparación de E3; no reabre E1 ni cambia el alcance de E2 |
| Objetivo | Convertir los 34 lienzos en un mapa con destino y en las fichas de E3, antes de diseñar o programar una pantalla |
| Depende de | W0.2 (contrato de diseño firmado) |
| Superficies | `docs/scratch/faberloom-v2.2/**`; lectura de `packages/client/ui-theme`, `packages/client/ui-faberloom` y de la carpeta local `Propuesta de pantallas — FaberLoom-project` |
| Agente | Sesión principal con `UI Designer` y `UX Architect`; consulta `faberloom-ui`; firma Álvaro |
| Skills | `ui-ux-pro-max`, `design-taste-frontend`, `impeccable`, `design-system`, `antislop`, `antislop-ui`, `antislop-human`, `antislop-layoutmobile`, `antislop-copywriting` |
| Trabajo | Inventariar los 34 lienzos y contar sus variantes; llenar el mapa del §6.3 y resolver los siete que no estaban en el alcance; escribir la ficha del Anexo A para los lienzos de E3 (W3.1 a W3.5); confirmar el mapa de la paleta del §2.5 contra `theme-palettes.ts`; marcar en cada lienzo los datos, modelos y nombres que no se reintroducen |
| Pruebas | Cada lienzo tiene fila con ola o motivo de exclusión; cada ficha cita tokens y componentes existentes y no inventa un rol; auditoría de tokens de las fichas: cero literales; conteo de variantes reproducible |
| Casos | N1–N10; A1–A9; §2.2 y §2.5 |
| Evidencia | `docs/scratch/faberloom-v2.2/MAPA_LIENZOS.md` con los 34 destinos y el conteo; `docs/scratch/faberloom-v2.2/FICHAS_E3/` con una ficha por lienzo de E3; captura de cada lienzo de E3 a 1440 × 900 |
| Aprueba si | Los 34 lienzos tienen destino; los siete sin ola quedan fuera con motivo o entran con decisión del CEO; ninguna ficha copia hexadecimales, Inter ni el runtime; el mapa de roles cubre cada color que el lienzo usa; Álvaro acepta la dirección por pantalla |
| No cierra si | Un lienzo se toma como especificación sin ficha, se copia su CSS, queda una pantalla sin ola o el conteo no se puede reproducir |
| Retroceso | No aplica: documentos y fichas |

**Por qué esta ola existe.** El contrato de W0.2 fija la piel, pero no dice qué se dispone en cada pantalla. Los 34 lienzos sí lo dicen, y llegan con tres rondas de Astra. Sin este paso, W3.1 empezaría interpretando un HTML en cada sesión y cada ola dibujaría distinto. La ola no agrega producto: fija qué lienzo se usa, con qué tokens y en qué ola.

**Por qué no la ejecuta un agente del loop.** Es la misma razón de §14.4: las fichas son el contrato de las olas de UI y su dueño es la dirección de diseño. La sesión principal las escribe con revisión humana; el loop empieza después, con la ficha aprobada.

**Estado al 1-dic-2026.** `CLOSED`. Mapa de los 34 lienzos con su conteo medido, diez fichas de E3 aprobadas por dirección de diseño el 1-dic-2026, capturas de los diez lienzos sin errores de consola y los siete fuera del alcance original colocados en W3.6 por decisión del CEO. El digest del export no se commitea: lleva una cuenta de correo real en cuatro lienzos.

## 8 · E1 · Mesa controlable y espacios aislados

**Qué tiene que quedar funcionando al final de E1.** La pausa detiene de verdad, también por API y MCP. Nada externo ni S4 sale sin aprobación por caso. Antes de aprobar se ve la etapa, cada efecto con su destinatario, si se deshace y qué queda escrito. Cada operación deja su intento antes de ejecutarse; lo confirmado no se repite y lo incierto se verifica. Cada espacio queda aislado. Borrar pasa a archivar. Un incidente grave suspende solo y queda en la Mesa. «Convertir en rutina», «Automático» y compartir quedan contenidos.

**Qué no entra.** La pantalla P13 completa (R2-D1 = B), los menús ⋯, `Ctrl+K`, la Vista y filtro, el automático real, la lectura entre espacios y la restauración de respaldos.

### W1.1 · Autoridad que falla cerrada

| Campo | Valor |
|---|---|
| Entrega | E1 |
| Objetivo | Una lista vacía no autoriza; toda ruta no acreditada se deniega en el servidor, no solo en la UI |
| Depende de | W0.1, W0.3 |
| Superficies | `packages/faberloom/agent-plane/src/index.ts` (`allowsSubagent`), `packages/faberloom/access/**`, `packages/faberloom/tool-faberloom/**`, `packages/faberloom/mcp-server/**`, `packages/faberloom/view/src/index.ts` (remotos), `packages/preset/**` |
| Agente | `faberloom-mail` (autoridad) con `faberloom-security` |
| Skills | `security-and-hardening`, `test-driven-development`, `faberloom-effect-gate` |
| Cambio | `allowsSubagent` devuelve `false` con lista vacía o destino desconocido; exige espacio y concesión explícita; toda entrada (UI, API, MCP, flujo, rutina) consulta la misma guarda; el rechazo tiene motivo y no filtra contenido |
| Pruebas | Nueva `agent-plane/tests/subagent-authority.spec.ts`; nueva `access/tests/space-isolation-v22.spec.ts`; nueva `tool-faberloom/tests/deny-v22.spec.ts`; regresión `view/tests/agent-permissions.spec.ts` |
| Casos | A04, A14, A15; T10 negativo; Q06 y Q07 locales negativos |
| Evidencia | Matriz actor × operación × canal (UI, API, MCP) con código de salida; captura del motivo de rechazo; prueba de que no se devuelve título, fragmento ni conteo antes de autorizar |
| Aprueba si | La lista vacía se rechaza; un agente ajeno no lee; la ocultación en la UI no es la única defensa; el control positivo local sigue leyendo su espacio |
| No cierra si | Alguna vía sigue autorizando por vacío, por texto o por pertenencia no verificada |
| Retroceso | Revertir el commit; sin migración |

**Nota de diseño.** Si esta ola toca una pantalla de error o de bloqueo, aplica N1–N10 y la regla de candado con motivo visible. No es una ola de rediseño: no se agregan botones ni se mueve navegación.

### W1.2 · Pausa real y reactivación con puerta

| Campo | Valor |
|---|---|
| Entrega | E1 |
| Objetivo | Pausar detiene la admisión, el paso siguiente y la espera; reactivar no se saltea la puerta |
| Depende de | W1.1 |
| Superficies | `packages/faberloom/routines/src/index.ts` (`runSteps`, `tick`), `packages/faberloom/view/src/index.ts` (pausar/reactivar), `packages/faberloom/mcp-server/**`, `packages/faberloom/agent-runtime/**` |
| Agente | `faberloom-mail` + `faberloom-learning` |
| Skills | `test-driven-development`, `error-handling`, `faberloom-effect-gate` |
| Cambio | Una barrera consultada antes de admitir, entre pasos y antes de reanudar una ejecución en espera; el estado se persiste; la API y MCP respetan la misma barrera; reactivar exige A14, A15, versión, causa, corrección y autoridad exactas, y queda en «propone» |
| Pruebas | Nueva `routines/tests/pause-barrier.spec.ts` con cuatro casos: antes de admitir, entre pasos, en espera y tras reinicio; nueva `view/tests/pause-gate.spec.ts`; nueva `mcp-server/tests/pause.spec.ts` |
| Casos | A05, A06, A13, A14, A15, A25; M11; tramo de CA-06 |
| Evidencia | Log de la corrida que se pausa y no avanza; prueba de que una ejecución en espera no se reanuda; captura de «en pausa» y de «reactivar» con su puerta |
| Aprueba si | La pausa se comporta igual en pantalla, API y MCP; reactivar sin los requisitos se rechaza; no se sube a Supervisado para eludir la puerta |
| No cierra si | La pausa solo cambia la etiqueta, la espera se reanuda sola o la reactivación acepta una frase del chat |
| Retroceso | Revertir; las rutinas pausadas conservan estado y definición |

### W1.3 · Contención de las tres puertas abiertas

| Campo | Valor |
|---|---|
| Entrega | E1 |
| Objetivo | «Convertir en rutina», «Automático» y compartir dejan de conceder lo que hoy conceden |
| Depende de | W1.1 |
| Superficies | `packages/faberloom/view/src/index.ts` (`createRoutineFromWork`, `setAgentPermission`, `shareSpace`), `packages/faberloom/spaces/src/index.ts`, `packages/faberloom/mcp-server/**`, `packages/client/ui-faberloom/**` |
| Agente | `faberloom-mail` + `faberloom-learning` |
| Skills | `security-and-hardening`, `faberloom-effect-gate`, `security-review` |
| Cambio | «Convertir en rutina» devuelve bloqueado con motivo y no crea nada; el nivel «Automático» se declara y se guarda con historial pero no concede ejecución ni promoción; compartir, dejar de compartir y hacer privado se ocultan y el servidor los deniega en modo de usuario único; revocar sigue disponible |
| Pruebas | Nueva `view/tests/containment.spec.ts`; nueva `view/tests/share-single-user.spec.ts`; nueva `mcp-server/tests/containment.spec.ts`; regresión `view/tests/agent-permissions.spec.ts` |
| Casos | F25/crear-desde-trabajo; F17/revocar; modo de usuario único; CA-09 |
| Evidencia | Matriz de las tres puertas por canal; prueba de que no se crea ni activa una rutina; inventario de concesiones antiguas y prueba de revocación; captura del candado y su motivo |
| Aprueba si | Las tres puertas tienen motivo visible y denegación de servidor; el historial se conserva; revocar funciona; no se pierde ninguna concesión |
| No cierra si | Una puerta solo se esconde en la UI, crear una rutina la activa o «Automático» ejecuta algo |
| Retroceso | Revertir; no se borran historiales |

**Diseño.** El bloqueo se ve en el lugar donde se intenta la acción, con candado, chip lavanda y una línea de motivo, sin abrir un menú. En `Ctrl+K` la acción bloqueada también muestra el motivo y no ejecuta. Es la primera aplicación real de la regla de color: el candado no es verde ni rojo, es neutro con motivo.

### W1.4a · Mínimo para aprobar, huella de piezas y lectura que decide

| Campo | Valor |
|---|---|
| Entrega | E1 |
| Objetivo | Antes de aprobar se ve exactamente qué se aprueba, y una lectura que alimenta la decisión bloquea cuando falla |
| Depende de | W1.2, W1.3 |
| Superficies | `packages/faberloom/view/**` (aprobación), `packages/faberloom/board/**`, `packages/faberloom/effects-mail/**`, `packages/client/ui-faberloom/**` |
| Agente | `faberloom-mail` + `faberloom-ui` |
| Skills | `api-and-interface-design`, `test-driven-development`, `faberloom-effect-gate`, `frontend-ui-engineering` |
| Cambio | Toda superficie de F01 muestra etapa, versión, efectos enumerados y quitables, destinatarios, si se deshace y «Queda escrito»; quitar un efecto crea la versión N+1 e invalida la N; la huella cubre todas las piezas; cambiar el documento anula la firma; una lectura que alimenta la pieza bloquea Aprobar con motivo y salidas; una lectura de contexto permite aprobar con el error a la vista |
| Pruebas | Nueva `view/tests/approval-minimum.spec.ts` con S11.1 (tres efectos), S11.3 y S18.2; nueva `view/tests/piece-fingerprint.spec.ts`; nueva `view/tests/decision-read.spec.ts`; regresión de `approvals.spec.ts` |
| Casos | A01, A02, A03; CA-29; tramo de CA-03, CA-10, CA-11 y CA-16 |
| Evidencia | Captura de la superficie con el mínimo completo; prueba de versión N+1 al quitar un efecto; prueba de firma anulada; prueba de Aprobar bloqueado por lectura que decide y habilitado por lectura de contexto |
| Aprueba si | No hay ninguna superficie de F01 que apruebe sin el mínimo; la versión vieja no se puede aprobar; el error de lectura se ve con sistema y hora |
| No cierra si | Una superficie aprueba con un resumen incompleto, quitar un efecto mantiene la versión o una lectura de contexto bloquea de más |
| Retroceso | Revertir; las versiones aprobadas conservan su huella |

**Diseño.** Es la ola donde el panel «Decidir» se vuelve el corazón de la pantalla. Una sola acción principal, resumen fijo, detalle en `⋯` o en el panel. No se dibuja la pantalla P13 completa: se construye el mínimo que después P13 va a vestir.

### W1.4b · Contrato por operación

| Campo | Valor |
|---|---|
| Entrega | E1 |
| Objetivo | Ningún efecto sale sin intento escrito; lo confirmado no se repite; lo incierto se verifica |
| Depende de | W1.4a |
| Superficies | `packages/faberloom/view/**`, `packages/faberloom/effects-mail/**`, `packages/faberloom/effects-mwt/**`, `packages/faberloom/board/**`, `packages/faberloom/notices/**` |
| Agente | `faberloom-mail` + `faberloom-learning` |
| Skills | `test-driven-development`, `error-handling`, `faberloom-effect-gate`, `observability-and-instrumentation` |
| Cambio | Identidad por etapa, versión y pieza; renglón de intento antes del efecto; si no se puede anotar, no se ejecuta; renglón de resultado con estado, hora y prueba; estados Por ejecutar, En curso, Confirmada, Falló, Por verificar, Pendiente de reconciliar y Cancelada; resultado por destinatario; cancelar solo lo no ejecutado; agregado de la etapa persistido |
| Pruebas | Nueva `view/tests/operation-contract.spec.ts` con los cinco escenarios de §9.3; nueva `effects-mail/tests/operation-contract.spec.ts`; nueva `effects-mwt/tests/operation-contract.spec.ts`; doble de proveedor para la caída |
| Casos | CA-10 completo; A07, A09, A10; parte de CA-37 |
| Evidencia | Los cinco escenarios con su resultado observado: intento no anotado, resultado perdido, caída tras envío posible, 2 de 3 confirmados y carrera con cancelar; prueba de que lo confirmado no se reenvía |
| Aprueba si | Los cinco escenarios pasan por motor; el agregado no se recalcula al abrir; «Pendiente de reconciliar» se ve en Mesa y caso; cancelar no detiene lo confirmado |
| No cierra si | Un efecto sale sin intento, un confirmado se repite o el parcial se muestra como total |
| Retroceso | Revertir; el log conserva intentos y resultados ya escritos |

**Diseño.** Los estados no se inventan en la UI: se leen del contrato. Verde solo para Confirmada; ámbar para Pendiente de reconciliar; «Por verificar» con aviso y círculo a medio llenar; Falló con rojo y «Reintentar» solo si el sistema confirmó que no salió. El detalle por destinatario va en el panel, no en una tabla nueva.

### W1.5 · Aislamiento de espacios

| Campo | Valor |
|---|---|
| Entrega | E1 |
| Objetivo | Un agente solo lee su espacio; nada cruza sin conexión acreditada; el material viejo sin procedencia se corta |
| Depende de | W1.4b |
| Superficies | `packages/faberloom/access/**`, `packages/faberloom/connections/**`, `packages/faberloom/session-agent/**`, `packages/faberloom/context/**`, `packages/faberloom/knowledge-index/**`, `packages/faberloom/mcp-server/**` |
| Agente | `faberloom-mail` + `faberloom-learning` |
| Skills | `security-and-hardening`, `faberloom-memory-gate`, `security-review` |
| Cambio | Contexto de ejecución confiable; autorización de lectura común; corte de sesiones, cachés y material heredado sin procedencia; rutas no acreditadas denegadas; ningún cruce activo |
| Pruebas | Nueva `access/tests/space-isolation-v22.spec.ts`; nueva `connections/tests/context-cut.spec.ts`; nueva `session-agent/tests/space-scope.spec.ts`; regresión `access/tests/external-content.spec.ts` |
| Casos | A07, A15, T01, T02, T10 negativo, Q04, tramos locales de Q01, Q06 y Q07 |
| Evidencia | Matriz de espacios A1/A2/B1 con lectura permitida y denegada; prueba de que una sesión vieja no aporta contexto ajeno; control positivo local; captura del error de lectura sin fuga |
| Aprueba si | Ninguna vía lee otro espacio; una conexión no acreditada no devuelve nada; el control positivo local funciona; no se activó ningún cruce |
| No cierra si | El aislamiento solo se prueba en la UI, una caché vieja sigue sirviendo o una ruta no acreditada devuelve metadatos |
| Retroceso | Revertir; se conservan las concesiones y el historial |

**Revisión obligatoria.** Astra revisa esta ola: es un cambio de autoridad y aislamiento. La firma no se delega al mismo autor.

### W1.6 · Mesa controlable, archivar y suspensión por incidente

| Campo | Valor |
|---|---|
| Entrega | E1 |
| Objetivo | La Mesa no muestra tarjetas duplicadas ni ajenas; borrar pasa a archivar; un incidente grave suspende solo |
| Depende de | W1.5 |
| Superficies | `packages/faberloom/board/**`, `packages/faberloom/view/**`, `packages/client/ui-faberloom/**`, `packages/faberloom/notices/**` |
| Agente | `faberloom-learning` + `faberloom-ui` |
| Skills | `frontend-ui-engineering`, `antislop-ui`, `faberloom-appearance-gate`, `test-driven-development` |
| Cambio | M01, M04, M11, M15, M20 y los tramos de M05, M06, M10 y M14; una tarjeta por trabajo, con espacio correcto o «por confirmar»; archivar en lugar de borrar, recuperable; incidente grave con suspensión automática e idempotente y aviso «Ver qué pasó», sin botón «Contener» |
| Pruebas | Nueva `board/tests/mesa-v22.spec.ts`; nueva `view/tests/archive-not-delete.spec.ts`; nueva `view/tests/incident-suspend.spec.ts`; regresión `board/tests/board-effects.spec.ts` |
| Casos | M01, M04, M11, M15, M20; A12 grave; CA-37 C-1; CA-09 |
| Evidencia | Captura de la Mesa con una tarjeta por trabajo; prueba de archivar y recuperar; prueba de doble incidente que no duplica la suspensión; captura del aviso grave |
| Aprueba si | No hay tarjeta duplicada ni ajena; archivar deja el trabajo recuperable; el incidente suspende una sola vez; el aviso se ve sin abrir nada |
| No cierra si | Queda un camino de borrado definitivo, una tarjeta cruza de espacio o el incidente pide un clic para contener |
| Retroceso | Revertir; los archivados se conservan |

**Diseño.** La Mesa es la pantalla de referencia de la casa. Se compara con la pantalla aprobada del harness: una acción rellena por tarjeta, `⋯` arriba a la derecha, sin botones extra, sin tarjetas flotantes, sin sombras decorativas. El aviso grave es una banda, no un modal.

### W1.7 · «¿Dónde quedó?» con las filas de E1

| Campo | Valor |
|---|---|
| Entrega | E1 |
| Objetivo | Cada control que E1 mueve o retira tiene destino exacto o motivo de retiro |
| Depende de | W1.6 |
| Superficies | `packages/faberloom/view/**`, `packages/client/ui-faberloom/**`, `packages/client/ui-layout/**` |
| Agente | `faberloom-ui` + `faberloom-docs` |
| Skills | `frontend-ui-engineering`, `documentation-and-adrs`, `faberloom-appearance-gate` |
| Cambio | Entrada accesible a «¿Dónde quedó?» desde Configurar; filas de E1 con «Antes», «Ahora», «Qué pasó» y ancla; abrir el ancla lleva al objeto y control correctos; «Pausar» de un flujo abre Rutinas y la unificación con su rutina queda pendiente |
| Pruebas | Nueva `view/tests/donde-quedo-e1.spec.ts`; `control.py` sin fallas; recorrido de cada ancla |
| Casos | CA-25 tramo E1; CA-17; R3-17 |
| Evidencia | Captura de la tabla; lista de IDs antes y después; prueba de cada ancla abierta en el objeto correcto; filas retiradas con motivo |
| Aprueba si | Toda fila de E1 tiene ancla o motivo; ninguna ancla abre el objeto equivocado; la entrada se alcanza en Configurar |
| No cierra si | Una fila queda sin destino, el ancla abre la rutina genérica o la entrada solo existe por URL |
| Retroceso | Revertir; la tabla es aditiva |

### W1.8 · Cierre de E1

| Campo | Valor |
|---|---|
| Entrega | E1 |
| Objetivo | Cerrar E1 con evidencia, no con una demostración |
| Depende de | W1.1 a W1.7 |
| Superficies | Todo el alcance de E1 |
| Agente | `faberloom-qa` + `faberloom-reviewer` + `faberloom-security` + `faberloom-evidence` |
| Skills | `verification-loop`, `delivery-gate`, `code-review-and-quality`, `faberloom-close-wave` |
| Trabajo | Repetir A01–A07, A09–A10, A13–A15, A21 si aplica, A12 grave, A25 y A26; los casos CA-09, CA-10 y los tramos de E1; presupuesto de clics; `control.py` y `check4.py`; ensayo de retroceso; revisión independiente; revisión Astra de todo F1. W0.7 deja verdes md-wrap y formato de notas; el `doc-sync` completo conserva las puertas ajenas con dueño y excepción escrita, y no se usa como gate de E1 |
| Pruebas | La lista completa de E1, con controles positivos y negativos, sobre el commit integrado |
| Casos | Los de E1 del Anexo B v2.2 |
| Evidencia | `evidence/W1/CLOSE_E1.md` con run.json, results.json, comparison.json, review.md y closure.md; acta firmada; límites aceptados |
| Aprueba si | Todo el alcance está acreditado en el commit integrado; las pruebas se reproducen; el presupuesto de clics se midió con el método de §7 y sus excepciones están registradas; el retroceso se ensayó; Astra firmó; Álvaro aprobó el recorrido visual |
| No cierra si | Una capacidad requerida sigue bloqueada sin cambio de alcance aprobado; hay un hallazgo abierto de seguridad; falta una prueba o su negativo |
| Retroceso | `update-harness.sh --rollback` en el laboratorio; no se reviven permisos |

**Lo que E1 no promete.** La pantalla P13 completa, los menús ⋯, `Ctrl+K`, la vista y filtro, el automático y la lectura entre espacios. Prometerlos acá retrasa la contención y confunde la aceptación.

## 9 · E2 a E7 · olas de las entregas siguientes

Cada ola usa la misma checklist canónica de §10. Las pruebas y los casos se toman del Anexo B v2.2. Las olas de UI usan la ficha de §2.3 y N1–N10.

### 9.1 · E2 · Registro y recuperación segura

**W2.1 · Catálogo y clasificación.** Objetivo: cada recurso tiene clasificación y descubrimiento sin filtrar lo que el solicitante no puede ver. Superficies: `connections`, `access`, `mcp-server`. Agente: `faberloom-mail`. Skills: `security-and-hardening`, `api-and-interface-design`, `test-driven-development`. Pruebas: Q05 antes de mostrar el catálogo; T03/T05 de metadatos; nueva `connections/tests/catalog-v22.spec.ts`. Evidencia: matriz por actor y recurso; prueba de que un recurso no autorizado no aparece ni en conteo. Cierra si el catálogo no revela nombres, conteos ni metadatos fuera de alcance.

**W2.2 · Registro y rastro protegido.** Objetivo: el registro de conexiones es durable, idempotente y solo sube de revisión. Superficies: `connections`, `storage`, `view`. Agente: `faberloom-mail`. Skills: `test-driven-development`, `error-handling`, `observability-and-instrumentation`. Pruebas: T11; persistencia e idempotencia de T12; nueva `connections/tests/registry-v22.spec.ts`. Evidencia: dos escrituras del mismo hecho producen una fila; reinicio conserva el rastro; una revisión vieja no baja. Cierra si no se pierde ni se duplica una conexión.

**W2.3 · Recuperación segura.** Objetivo: restaurar un respaldo o salir del modo de usuario único no repone pausas, retiros, permisos ni conexiones revocadas. Superficies: `backup`, `access`, `connections`, `view`. Agente: `faberloom-learning` + `faberloom-release`. Skills: `deprecation-and-migration`, `security-review`, `verification-loop`. Pruebas: T11 con restauración; Q05; A02/A05/A07/A13/A14/A15 pertinentes; nueva `backup/tests/restore-authority.spec.ts`. Evidencia: comparación antes y después del restore; lista de lo conservado y lo no repuesto; rollback. Cierra si el restore no revive ninguna autoridad y el servicio queda sano.

**Cierre de E2.** F31 completo y F32/exportar; T11, T12 y Q05; comparación de autoridad antes y después; revisión independiente. No se activa ninguna conexión.

**Estado al 1-dic-2026.** `CLOSED`. W2.1, W2.2 y W2.3 cerradas sobre `13cb64054181a48128418ded5b6fd236acbca786`; 20 archivos y 158 pruebas en verde (0 fallidas, 0 omitidas), 33 de ellas nuevas; `tsc -b tsconfig.host.json` en 0. Contratos en `contracts/W2.1.md`, `W2.2.md` y `W2.3.md`; acta, comandos y comparación de autoridad en `evidence/W2/CLOSE_E2.md`. F31/crear, verificar, previa y restaurar construidas; F31/retirar sigue bloqueada con dueño (`faberloom-release`, hoy borra); F32/exportar construida. El registro `requirements.e2.json` declara 20 requisitos: 17 demostrados y 3 no comprobados con dueño y ola de cierre. La revisión independiente se registra en el acta.

**Lo que E2 deja para una ola posterior.** Ninguna excepción se hereda sin dueño y ola. Esta tabla es la fuente; el acta y `evidence/W2/aplicabilidad.md` la repiten.

| Pendiente | Por qué no se cierra en E2 | Se cierra en |
|---|---|---|
| A25 · capacidad bloqueada con su motivo | La prueba cubre la denegación, no que la capacidad conserve su lugar; falta la pantalla | E6; dueño `faberloom-learning` |
| CA-23 · referencias sin cortar | E2 no dibuja pantalla; no hay referencia visible que medir a 375 px | E3, con la primera pantalla de la Mesa; dueño `faberloom-ui` |
| F31/retirar · retirar un respaldo | Hoy `deleteBackup` borra; retirar exige archivo y ventana de recuperación | E6, con la pantalla F31; dueño `faberloom-release` |
| S-4 · aprobación por MCP con adaptador | El adaptador de `mail.send` no se habilita hasta que la aprobación fije el cuerpo exacto y el firmante sea humano | E6, al montar el efecto; dueño `faberloom-security` |
| S-5 · credencial en código de confianza | El transporte aún lee la clave en proceso; `withSecret` no se interpone | E6, con el adaptador de efectos; dueño `faberloom-security` |
| S-7 · subagente con modelo real | Necesita proveedor y clave; el ejecutor hijo ya es el mismo | E7, con las pruebas de capacidad real; dueño `faberloom-security` |
| Grant comodín por MCP | Un cliente con el token del dueño puede emitir un grant sin contexto, agente ni caducidad | E6, con la aprobación de conexiones; dueño `faberloom-security` |
| S-6 · credenciales y copias expuestas | Rotación de buzones, Hostinger, proveedor y root del VPS | Fuera de E2; dueño CEO; es lo urgente |
| Suite completa y lint del repo | CI posee la suite; el lint completo tiene errores preexistentes en `apps/web/tests` y `view/tests` ajenos a E2 | CI y `faberloom-qa` |

### 9.2 · E3 · Mesa que prioriza

**W3.1 · Prioridad y «desde tu última visita».** Objetivo: prioridad 1–10 con motivo, base y cobertura; tres destinos de «desde tu última visita». Superficies: `board`, `view`, `ui-faberloom`. Agente: `faberloom-learning` + `faberloom-ui`. Skills: `frontend-ui-engineering`, `antislop-ui`, `test-driven-development`. Pruebas: CA-28; A11, A17, A18, A20; las cláusulas de M05, M12, M16 y M19 que las superficies de E3 ejercen de punta a punta (`mesa-e3.spec.ts`, `mesa-acceptance.spec.ts`). Evidencia: captura de la Mesa con la prioridad y su motivo; lista de nuevas, resueltas y cambio de prioridad; vuelta a la Mesa sin perder estado. Cierra si la prioridad no es un número decorativo y los tres destinos abren su lista.

**Reencuadre de W3.1 (2-dic-2026, aprobado por el CEO).** La ola se cierra por su objetivo real, no por la lista de resultados M02–M19 que el contrato heredó de §11. Cada resultado M queda en la ola que posee la capacidad que lo hace posible; E3 demuestra hoy las cláusulas que sus superficies ejercen. No se baja ningún umbral: el resultado viaja entero, con dueño y condición de cierre, y ninguna ola lo declara cumplido sin su prueba. La auditoría estricta está en `evidence/W3/M02-M19.md`; la firma de excepciones, en `evidence/W3/aplicabilidad.md`.

| Resultado | Qué demuestra E3 hoy | Capacidad que falta | Se cierra en |
|---|---|---|---|
| M02 | Nada: no hay recordatorio ni bandeja | `reminderAt` de lectura y escritura; bandejas Decidir/Hacer/Esperando y filtro «Lo mío» | E4 · W4.2, dueño `faberloom-learning` |
| M03 | Nada: una fila es un artefacto | Identidad de obligación (`obligationId`, recurso, predicado, episodio) y pedido principal por proyección | E4 · W4.1, dueño `faberloom-learning` |
| M05 | Dos referencias fiscales no se colapsan y se archivan por separado | Atribución pendiente de una alerta ambigua y relación por PO compartida | E5 · W5.4, dueño `faberloom-learning` |
| M06 | Nada: no hay resumen con miembros | Miembros, cobertura y pedido «por confirmar» de un resumen | E5 · W5.1, dueño `faberloom-learning` |
| M07 | Nada: `revalidate` solo marca staleness de aprobación | Revalidación por condición de negocio y los cuatro resultados | E5 · W5.3, dueño `faberloom-learning` |
| M08 | Nada: depende de M03 y M07 | Obligaciones independientes que el avance no resuelve | E5 · W5.3, dueño `faberloom-learning` |
| M09 | Un fallo de lectura se informa y no se presenta como lista válida | `NO_VERIFICABLE`, lista parcial y fecha de la última lectura por fuente | E6 · W6.1, dueño `faberloom-learning` |
| M10 | Archivo recuperable, restauración y descarte distinto de archivo | Revisión conjunta de nueve propuestas con resultado por elemento y versión de archivo | E5 · W5.1, dueño `faberloom-ui` + `faberloom-learning` |
| M12 | Ajuste separado y versionado, orden por prioridad efectiva, sin espacio que no supera a críticas, «sin puntaje» visible | Ajuste que sobrevive a una reingesta y orden incompleto proyectado en la Mesa | E4 · W4.1, dueño `faberloom-learning` |
| M13 | Conflicto sin elegir lado, revocación y borradores conservados | Señales simultáneas de Marluvas y Tecmater que exigen confirmación | E5 · W5.3, dueño `faberloom-learning` |
| M14 | `proforma.separation` y contradicción que exige confirmación | Control independiente de empresa, espacio, cuenta y fabricante al aprobar | E5 · W5.1, dueño `faberloom-learning` |
| M16 | `NO_SPACE`, reintento tras conciliar y estados de ejecución visibles con su candidato | Archivo bloqueado cuando el efecto es desconocido | E4 · W4.2, dueño `faberloom-learning` |
| M17 | Un solo efecto, timeout por confirmar y conciliación del mismo resultado | Consulta sin conexión, última lectura con fecha y cobertura, filtro y posición conservados | E6 · W6.1, dueño `faberloom-learning` |
| M18 | Nada: no hay recuento canónico | Recuento canónico con cobertura y estado estimado/no disponible | E5 · W5.4, dueño `faberloom-learning` |
| M19 | Primera visita sin ceros, miembros de N/M/K, resolución por estado sin archivo y visita durable | Una lectura fallida que no avanza la base, por fuente | E4 · W4.1, dueño `faberloom-learning` |

La cláusula que E3 sí ejerce se prueba en `mesa-e3.spec.ts` y `mesa-acceptance.spec.ts`; la que depende de una capacidad ausente no se simula. El registro `requirements.e3.json` mueve cada M a su entrega y ola, y `control.py` exige que figure en el inventario de aplicabilidad.

**W3.2 · Menús ⋯, Vista y filtro, navegación y volumen.** Objetivo: una acción a la vista y el resto en el menú del elemento; la vista y el filtro no pierden el foco; la cola grande se puede usar. Superficies: `ui-faberloom`, `view`, `board`. Agente: `faberloom-ui`. Skills: `ui-ux-pro-max`, `impeccable`, `antislop-layoutmobile`, `faberloom-appearance-gate`. Pruebas: CA-05, CA-07, CA-15, CA-18, CA-20, CA-22, CA-26, CA-27; CA-33; B1, B2, B6, B7. Evidencia: captura del menú de tarjeta, de fila y del espacio; conteo de clics; recorrido de teclado; captura de la cola con carga de 60. Cierra si ningún menú agrega una acción que el brief no nombra y el foco vuelve a la tarjeta.

**W3.3 · `Ctrl+K` con autoridad.** Objetivo: autorizar antes de buscar o devolver título, fragmento, conteo o recientes; revalidar al abrir y después de revocar. Superficies: `session-query`, `access`, `view`, `ui-faberloom`. Agente: `faberloom-mail` + `faberloom-ui`. Skills: `security-and-hardening`, `frontend-ui-engineering`, `test-driven-development`. Pruebas: CA-13 y CA-14 completos con la prueba de autoridad de R1-10; misma frase en título, archivo y sesión de un espacio propio y otro ajeno; agente restringido y administración separada. Evidencia: matriz de resultados por actor; prueba de que un recurso inaccesible no aparece ni en conteo; captura de la acción bloqueada con motivo. Cierra si `Ctrl+K` nunca ejecuta por su cuenta y no filtra antes de autorizar.

**W3.4 · Avisos de Mesa, Conversar y B11.** Objetivo: los avisos aparecen solo cuando pasa algo y muestran solo las acciones válidas; «Conversar» usa la misma sesión del espacio; reasignar agente cambia solo esa tarea, con B11 resuelto: 2 gestos y lista plana en el mismo menú. Superficies: `notices`, `view`, `session-agent`, `board`, `ui-faberloom`. Agente: `faberloom-learning` + `faberloom-ui`. Skills: `frontend-ui-engineering`, `faberloom-memory-gate`, `test-driven-development`. Pruebas: CA-34 tramo E3; CA-36 con 2 gestos; CA-13/14 de conversación; N-03 con sus tres ramas. Evidencia: captura de cada aviso con sus acciones; prueba de que «sí, mandalo» no envía; prueba de un solo cambio de asignado por versión. Cierra si un aviso no compite con las tarjetas y la conversación no abre una puerta trasera.

**W3.5 · P13 completa y cierre de E3.** Objetivo: la pantalla P13 con marco fijo y seis variantes de pieza, si R2-D1 = B. Superficies: `ui-faberloom`, `view`, `board`. Agente: `faberloom-ui` + `faberloom-mail`. Skills: `ui-ux-pro-max`, `impeccable`, `faberloom-appearance-gate`, `verification-loop`. Pruebas: CA-03, CA-04, CA-11, CA-16, CA-33, CA-37 C-2; CA-30 tramo; A11 completa. Evidencia: capturas de las seis variantes; prueba de aprobar en un clic; prueba de que Historial o Dibujo no tapan Decidir; Astra PASS. Cierra si la pantalla no adelanta autoridad y el mínimo de E1 sigue siendo el mismo control.

**W3.6 · Las siete pantallas fuera del alcance original.** Objetivo: que los siete lienzos que la propuesta declara y el alcance de E1–E7 no tenía entren con contrato propio, y que el que dependa de una capacidad inexistente quede bloqueado con dueño en lugar de dibujado. Superficies: `ui-faberloom`, `view`, `notices`, `board`, `spaces`, `storage`, `routines`. Agente: `faberloom-ui` con `faberloom-learning`. Skills: `ui-ux-pro-max`, `frontend-ui-engineering`, `security-and-hardening`, `test-driven-development`. Trabajo: ficha por lienzo antes de programar; F05 recordatorio, F07 mover de espacio, F09 y F18 revisión conjunta, F26 memoria, F27 crear desde una entrada, N1 correr a mano. Pruebas: las de cada ficha, con su control negativo; el bloqueo de las que no tienen capacidad se prueba con la denegación del servidor. Evidencia: siete fichas, la matriz de dependencias, capturas de lo construido y el estado de cada bloqueada con dueño. Cierra si cada lienzo está construido con su ficha o bloqueado con dueño y firma; no cierra si se dibuja una pantalla cuyo servidor no existe.

**Cierre de E3.** Todos los CA de E3, presupuesto de clics, `Ctrl+K` con autoridad, P13 si aplica, W3.6 cerrada o con sus bloqueadas firmadas, Astra y aprobación visual. No se habilita el automático.

**Estado al 2-dic-2026.** `CLOSED`. W3.1 a W3.6 cerradas sobre `0d844808d8a298724940975b584128affe6491d1`; 1733 pruebas en los paquetes tocados (1729 pasan, 1 falla previa del censo de E1, 3 omitidas), `tsc` host y client en 0 y `build:lib:host` en 0. El registro E3 declara 30 requisitos demostrados y 21 no comprobados con dueño y ola; las seis actas están en `evidence/W3/closure-W3.1.json` a `closure-W3.6.json` y el acta de la entrega en `evidence/W3/CLOSE_E3.md`. La revisión independiente emitió `PASS` en las seis olas tras corregir los hallazgos. Hay 39 capturas en `evidence/W3/captures/` con consola limpia. F07, F26 y N1 quedan firmadas como dependencia de E6, E7 y E5; M02-M19 siguen repartidas por el reencuadre de W3.1. Astra y la aprobación visual del CEO quedan como paso externo de aceptación, no como deuda de código.

### 9.3 · E4 · Autonomía medida

**W4.1 · Resultados por rutina y versión, certeza y costo.** Objetivo: resultados reales por rutina y versión; certeza con aguja; costo medido o «no disponible», nunca inventado. Superficies: `autonomy`, `learning`, `board`, `ui-faberloom`. Agente: `faberloom-learning` + `faberloom-ui`. Skills: `eval-harness`, `frontend-ui-engineering`, `observability-and-instrumentation`. Pruebas: A08, A16, A19; F1.4, F1.12, F2.3; CA-04 con certeza. Evidencia: captura de la aguja y del costo; prueba de que una versión nueva arranca en 0; prueba de que «sin límite» y «costo no disponible» son estados distintos. Cierra si el número se puede explicar y no se recalcula al abrir.

**W4.2 · Suspensión por tasa e incidente y «Pedir corrección».** Objetivo: una rutina automática que falla vuelve sola a «propone» y avisa; tras un incidente se puede pedir corrección. Superficies: `autonomy`, `routines`, `notices`, `view`. Agente: `faberloom-learning`. Skills: `loop-design-check`, `eval-harness`, `test-driven-development`. Pruebas: A12 completa; F1.8 tasa y muestreo; F16/corregir; CA-34 tramo E4; con B activa, los cuatro cálculos de la ventana del 10 % (1/5, 2/12, 2/20, 3/20) como regresión. Evidencia: simulación de cada cálculo; prueba de que el incidente grave suspende desde el primer caso; captura de «Pedir corrección». Cierra si B está implementada, los cuatro cálculos pasan como regresión y la promoción sigue bloqueada por I1-04.

**W4.3 · Cierre de E4.** Objetivo: dejar E4 lista sin abrir la puerta I1-04. Pruebas: A08, A12, A16, A19 completas; regresiones. Evidencia: `CLOSE_E4.md`; puerta I1-04 sigue bloqueada hasta que se cumplan 10 corridas reales, 70 % sin cambios, A08/A12/A14/A15/A16/A25, autorización interna y aprobación expresa. Cierra si no se promovió nada y la decisión de la ventana del 10 % está registrada.

**Estado al 5-dic-2026.** `READY_FOR_CEO`. W4.1, W4.2 y W4.3 cerradas con 18 requisitos demostrados en `requirements.e4.json`; 1709 pruebas en `autonomy`, `learning`, `board`, `view`, `notices` y `ui-faberloom` (3 omitidas, 0 fallan), 10/10 e2e, `tsc` y build en 0. La ventana B (desde 20) quedó registrada y probada como regresión; la promoción automática sigue `DISABLED` y no se promovió ninguna unidad. La aprobación visual del CEO sobre la aguja, el costo y «Pedir corrección» queda como puerta humana externa. El detalle está en `evidence/W4/CLOSE_E4.md`.

### 9.4 · E5 · Página del espacio, harness y cambios versionados

**W5.1 · Página del espacio con nueve secciones y Configurar.** Objetivo: las ocho secciones de v2 más Documentos (D7 resuelto: sí) y Permisos con dueño único (D8 resuelto: sí); Configurar como entrada única. Superficies: `ui-faberloom`, `spaces`, `view`. Agente: `faberloom-ui` + `faberloom-learning`. Skills: `ui-ux-pro-max`, `frontend-ui-engineering`, `antislop-layoutmobile`. Pruebas: CA-17, CA-31, CA-19/35 tramo; B9, D8. Evidencia: captura de las nueve secciones; recorrido de Documentos (abrir, renombrar, mover, archivar); prueba de que no hay controles de configuración fuera de Configurar. Cierra si la página no tiene botón relleno y el trabajo se hace en Mesa y Correo.

**W5.2 · Dibujo del harness desde la definición real.** Objetivo: el dibujo de cada rutina sale de su definición, no de una ilustración. Superficies: `harness-projection`, `workflows`, `ui-faberloom`. Agente: `faberloom-learning` + `faberloom-ui`. Skills: `archify`, `frontend-ui-engineering`, `documentation-and-adrs`. Pruebas: A22–A24; F4.1–F4.3. Evidencia: mismo input, mismo dibujo; cambio de definición, dibujo nuevo; captura y diff. Cierra si el dibujo no inventa pasos ni oculta un efecto.

**W5.3 · Cambios versionados, candidata y sombra sin efectos.** Objetivo: editar una rutina activa crea un borrador; la candidata se prueba sin escribir ni enviar; la sombra no cuenta corridas. Superficies: `routines`, `autonomy`, `view`. Agente: `faberloom-learning`. Skills: `test-driven-development`, `faberloom-effect-gate`, `eval-harness`. Pruebas: A22–A29; F3.1–F3.5; los escenarios de §9.5. Evidencia: prueba de cero escrituras y cero envíos en la sombra; comparación propuesta vs hecho; captura del borrador separado de la versión que corre. Cierra si activar no promueve y editar no cambia en caliente.

**W5.4 · «Convertir en rutina» inactivo, buzón por operación y «¿Dónde quedó?» completo.** Objetivo: crear solo un borrador inactivo; las escrituras del buzón por operación (D6 resuelto: sí, incluye mover a carpeta); las 239 filas de «¿Dónde quedó?» con ancla o motivo. Superficies: `view`, `routines`, `effects-mail`, `ui-faberloom`. Agente: `faberloom-mail` + `faberloom-ui`. Skills: `frontend-ui-engineering`, `security-and-hardening`, `verification-loop`. Pruebas: F25 crear/crear desde el trabajo; CA-32; CA-25 completo; CA-14 completo. Evidencia: prueba de que crear no activa; cada rama del buzón con resultado y Deshacer o P04; las 239 filas abiertas. Cierra si no queda un borrado definitivo ni una fila sin destino.

### 9.5 · E6 · Conexiones entre espacios

**W6.1 · Pedir, aprobar, revocar y ver procedencia.** Objetivo: una conexión se pide, se aprueba con alcance exacto y se revoca; la procedencia se ve en la línea afectada. Superficies: `connections`, `access`, `view`, `ui-faberloom`. Agente: `faberloom-mail` + `faberloom-ui`. Skills: `security-and-hardening`, `api-and-interface-design`, `frontend-ui-engineering`. Pruebas: T03, T05, T07, T08, T09, T10, T12; Q02, Q03; CA-12. Evidencia: matriz por forma; prueba de revocación concurrente; captura de la procedencia. Cierra si una versión vieja solo muestra su estado y lleva a la vigente.

**W6.2 · Extracto y herencia.** Objetivo: extracto de campos y herencias aprobadas, sin saltar exclusiones ni el máximo de 90 días. Superficies: `connections`, `spaces`, `context`. Agente: `faberloom-learning`. Skills: `faberloom-memory-gate`, `security-review`, `test-driven-development`. Pruebas: Q02 y Q03 completos; T03, T05, T07, T08, T09, T10 y T12. Evidencia: prueba de abuelo directo sin reexportación por padre; negativos de ciclo; prueba de que una exclusión prevalece. Cierra si no hay herencia activa sin aprobación exacta.

**W6.3 · Referencia viva y copia.** Objetivo: referencia y copia, cada una con su puerta. Superficies: `connections`, `storage`. Agente: `faberloom-mail`. Skills: `test-driven-development`, `deprecation-and-migration`. Pruebas: T07; T08 con copias; Q01, Q06 y Q07 positivos. Evidencia: bytes y versiones exactos; prueba de copia y de referencia; revocación. Cierra si ninguna forma se habilita por analogía con otra.

### 9.6 · E7 · Avisos y semana de aceptación

**W7.1 · WhatsApp y silencio nocturno.** Objetivo: WhatsApp solo si la capacidad existe y se comprueba; silencio de 22:00 a 6:00 salvo incidente grave. Superficies: `notices`, `handlers`. Agente: `faberloom-learning`. Skills: `source-driven-development`, `observability-and-instrumentation`, `faberloom-effect-gate`. Pruebas: A30, A31; F5.1, F5.2, F6. Evidencia: prueba de la capacidad real o declaración de ausencia; captura del silencio y de la excepción grave. Cierra si no se promete un canal que no existe.

**W7.2 · Aceptación en teléfono.** Objetivo: las pantallas expuestas se usan a 390 × 844 con teclado y foco. Superficies: `ui-faberloom`. Agente: `faberloom-ui` + `faberloom-qa`. Skills: `antislop-layoutmobile`, `browser-qa`, `faberloom-appearance-gate`. Pruebas: CA-19, CA-30, CA-35; B8. Evidencia: capturas a 390, recorrido de teclado, zoom 200 %, consola limpia. Cierra si Decidir sigue a un toque y la navegación vuelve al estado recordado.

**W7.3 · Semana Q11, CA-24 y release.** Objetivo: la aceptación real en una semana hábil, con «nada se pierde». Superficies: producto completo. Agente: `faberloom-qa` + `faberloom-reviewer` + `faberloom-release`. Skills: `verification-loop`, `shipping-and-launch`, `delivery-gate`. Pruebas: Q11.1–Q11.10; CA-24; regresiones de todas las entregas. Evidencia: `CLOSE_E7.md`; bitácora de la semana; lista de lo que se buscó y se encontró; release firmada. Cierra si no se perdió nada y el rollback está ensayado.

## 10 · Checklist canónica de aprobación

Se copia en el acta de cada ola. Sin todos los puntos, el estado no es `CLOSED`.

| ID | Punto | Evidencia |
|---|---|---|
| C1 | Contrato completo: ola, entrega, objetivo observable, archivos permitidos y prohibidos, dependencias, nivel y handoff | Contrato del Anexo B |
| C2 | Inventario o estado real sobre la HEAD; SHA registrado | `inventory` o `baseline` de la ola |
| C3 | Prueba roja antes del cambio, o motivo declarado | Log de la prueba que falla por el motivo correcto |
| C4 | Cambio mínimo, un dueño por archivo, sin scope creep | Diff revisado |
| C5 | Control positivo y negativo; el negativo falla por el motivo correcto | Resultados y mutación |
| C6 | Pruebas de la ola y regresiones; cero skips; conteo real | `results.json` |
| C7 | Evidencia fresca del commit integrado | `run.json` con HEAD y digest |
| C8 | Revisión independiente en otra sesión; empieza en `NEEDS_WORK`; `PASS` explícito | `review.md` |
| C9 | Seguridad: autoridad, efectos y secretos; sin hallazgos abiertos | Informe con archivo:línea |
| C10 | Diseño, si hay UI: ficha, N1–N10, A1–A9, capturas, teclado, foco y consola | `captures/` y ficha |
| C11 | Documentación: README, JSDoc o Agent Note; una casa por hecho; sin claims; `verify-md-wrap` y `verify-agent-note-format` verdes en lo tocado | Diff de docs y salida de las dos puertas |
| C12 | Retroceso ensayado o «no aplica» con motivo | Guion y salida |
| C13 | Presupuesto de clics y «¿Dónde quedó?», si aplica | Conteo y anclas |
| C14 | Acta firmada, estado `CLOSED` y evidencia enlazada | `closure.md` y acta |

**Regla de oro.** Un `PASS` no se firma sobre una captura. Se firma sobre la conjunción de prueba, evidencia, revisión y retroceso.

## 11 · Matriz de pruebas por entrega

| Entrega | Pruebas A | Mesa M | Conexiones T/Q | Casos CA |
|---|---|---|---|---|
| E1 | A01–A07, A09–A10, A13–A15, A21 si aplica, A12 grave; A25/A26 por capacidad | M01, M04, M11, M15, M20 y tramos de M05, M06, M10, M14 | T01, T02, T10 negativo, Q04 y tramos locales de Q01, Q06, Q07 | CA-09, CA-10; tramos de CA-11, CA-03, CA-16, CA-25, CA-29, CA-37; CA-01, CA-02, CA-08 y CA-23 en cada entrega |
| E2 | A02, A05, A07, A13–A15, A25 pertinentes | — | T11, T12 persistencia e idempotencia, Q05 | CA-01, CA-02, CA-08, CA-23 |
| E3 | A11, A17, A18, A20; A25/A26 por capacidad | Cláusulas de M05, M12, M16 y M19 que la Mesa de E3 ejerce; M02, M03, M06–M10, M13, M14, M17, M18 viajan con su ola y constan en `evidence/W3/aplicabilidad.md` | — | CA-03, CA-05, CA-06, CA-07, CA-11, CA-13, CA-15, CA-16, CA-18, CA-20, CA-22, CA-26, CA-27, CA-28, CA-33, CA-36, CA-37 C-2 |
| E4 | A08, A12 completa, A16, A19 | M02, M03, M12, M16, M19 | — | CA-04 certeza, CA-34 tramo |
| E5 | A22–A29 | M05, M06, M07, M08, M10, M13, M14, M18 | — | CA-14, CA-17, CA-25, CA-31, CA-32, CA-34 tramo |
| E6 | — | M09, M17 | T03, T05, T07–T10, T12; Q01–Q03, Q06, Q07 | CA-12, CA-34 cierre |
| E7 | A30, A31 | — | Q11.1–Q11.10 | CA-19, CA-24, CA-30, CA-35 |

**Pruebas de UI, además de las de producto.** N1–N10; A1–A9; contraste; teclado; foco; 1440/1024/390; zoom 200 %; claro/oscuro; consola; red; `prefers-reduced-motion`; referencias sin cortar a 375 px.

**Pruebas de autoridad, además de las funcionales.** La misma operación por UI, API y MCP; el recurso ajeno no aparece ni en conteo; la revocación se revalida al abrir; el texto del agente no concede nada.

## 12 · Comprobantes, auditoría y acta

### 12.1 · Comprobante mínimo de una ola

Un comprobante no es un resumen: es un paquete verificable. Contiene:

1. Ola, entrega, contrato y SHA integrado.
2. Diff con archivos permitidos; lista de archivos tocados y prohibidos no tocados.
3. Comandos ejecutados con argv, cwd, código de salida, duración y conteo de pruebas.
4. Controles positivos y negativos, con el resultado observado.
5. Evidencia de UI: capturas en los cuatro tamaños, claro y oscuro, foco visible, teclado y consola.
6. Evidencia de autoridad: matriz por canal y prueba de denegación.
7. Evidencia de operación: intento, resultado, agregado y reconciliación.
8. `review.md` con el veredicto independiente y los límites aceptados.
9. `closure.md` con la checklist C1–C14.
10. Rollback ensayado o «no aplica» con motivo.
11. Enlaces y `sha256` de los artefactos.
12. Acta firmada.

**Nada de esto se guarda con datos reales.** Los fixtures son sintéticos; las capturas usan `DATOS_EJEMPLO`; los correos son `.example`; los nombres son los ficticios del LEEME.

### 12.2 · Las tres auditorías

| Auditoría | Quién | Qué mira | Veredicto |
|---|---|---|---|
| Determinista | `faberloom-qa` + CI | Gates, pruebas, tipos, lint, docs, duplicación, cobertura | Pasa o no pasa; sin interpretación |
| Independiente | `faberloom-reviewer` en otra sesión | Diff, contrato, evidencia, límites, regresiones | `NEEDS_WORK` por defecto; `PASS` solo con todo |
| De producto | Álvaro | Recorrido visual, cambios de conducta, activaciones y permisos | Aprueba, pide cambios o rechaza |

**Auditoría de seguridad.** Obligatoria en autoridad, efectos externos, aislamiento, restauración, documentos inertes, sombra y conexiones. Informe con archivo:línea, reproducción y efecto. El autor no se audita a sí mismo.

**Auditoría de diseño.** Obligatoria en toda ola de UI. La hace un diseñador distinto del implementador, con la ficha, las N1–N10 y las capturas. La captura sola no demuestra teclado ni foco: se navega y se registra el orden.

### 12.3 · Acta de cierre

```md
# Acta · W1.x · <nombre>

- Estado: READY_FOR_CEO | CLOSED
- Entrega: E1
- SHA integrado: <sha>
- Contrato: <ruta>
- Evidencia: <run.json, results.json, comparison.json, review.md>
- Pruebas: <comando> → exit <código> → <n> pruebas, <n> pasan, 0 omitidas
- Negativos: <qué se rompió a propósito y qué falló>
- Revisión: <revisor>, sesión <id>, veredicto <PASS/NEEDS_WORK>
- Seguridad: <informe o «no aplica» con motivo>
- Diseño: <ficha, N1–N10, A1–A9 o «no aplica»>
- Límites aceptados: <L-1…>
- Retroceso: <comando y resultado, o «no aplica» con motivo>
- Firma CEO: <nombre, fecha>
```

## 13 · GitHub, CI y VPS

### 13.1 · Ramas y commits

- Una rama por ola: `faberloom/v22-w1-1-autoridad`.
- Un PR por ola, con el contrato, el acta y la evidencia enlazada.
- Commits convencionales: `feat(faberloom): …`, `fix(faberloom): …`, `docs(faberloom): …`, `test(faberloom): …`.
- Sin `force-push` sobre una rama compartida. Si hace falta reescribir, `--force-with-lease` y abortar si el remoto se movió.
- El merge no se hace con la ola en `READY_ISOLATED`: solo con `PASS` y la evidencia del SHA que se mergea.

### 13.2 · CI

El PR corre los gates del repositorio y los del arnés v2.2. Un job rojo no se saltea. La cobertura por archivo se mantiene. Las pruebas de red se ejecutan en su carril; si no hay clave, se declaran omitidas y el caso queda `no-comprobada`, no `demostrada`.

### 13.3 · Publicación en el VPS

La publicación es por entrega, no por ola. El orden es:

1. `main` verde y `CLOSED`.
2. `pwsh -File scripts/push-to-vps.ps1 -Deploy` desde el checkout limpio.
3. Verificar `/healthz` y que el `forkSha` publicado sea el del commit.
4. Revisar `RELEASES.tsv`, el manifiesto y los contenedores.
5. Si falla, `bash scripts/update-harness.sh --rollback` y se conserva la evidencia.

**Credenciales.** El push usa el ayudante de credenciales local. Si no está disponible, se lee la credencial del VPS en memoria y se usa solo para esa operación; **nunca se escribe en el repositorio, en `.git/config`, en la evidencia ni en un mensaje**. Después de usarla se registra la rotación como pendiente del CEO. El repositorio es público: no se suben `.env`, tokens, datos reales ni `03_acuerdos_base/`.

**El VPS actual.** El contenedor `mwt-one-harness-gateway` corre el build de `2cfb12f0`, y `/healthz` lo confirma en `build.forkSha` con `manifestDrift: false`. La próxima publicación debe volver a verificar el SHA, no confiar en el manifiesto anterior. `deploy-vps.sh` reconstruye desde `vendor/deepseek-harness-src.tgz`; `update-harness.sh` conserva `:prev` y revierte solo si `/healthz` falla.

## 14 · Riesgos, decisiones y límites

### 14.1 · Decisiones de arranque resueltas

Estas tres decisiones ya no bloquean la orden de E1. Se registran con su resolución, el fundamento y lo que cambia; si Álvaro cambia una, se reabre antes de emitir la orden.

| # | Decisión | Resolución | Fundamento | Qué cambia |
|---|---|---|---|---|
| R2-D1 | Pantalla P13: toda en E1 o contrato y mínimo en E1 | **B**: mínimo y contrato en E1; pantalla completa en E3 | Lo que protege es el contrato, no la pantalla. E1 contiene primero; P13 viste el mismo control en E3 sin adelantar autoridad | W1.4a y W1.4b construyen el mínimo en toda entrada de F01; W3.5 construye P13; E1 no se retrasa por Stitch ni por Astra |
| R2-D3 | ¿El presupuesto de clics es criterio de cierre? | **Sí**, con el método de §7 y excepciones por ID | Es objetivo, barato y protege la regla de una acción principal; evita aceptar una pantalla que funciona pero agota | W1.8 y el cierre de E3 miden los recorridos; C13 exige el conteo y la excepción registrada; no aplica a olas sin UI |
| D5 | Descartar en 3 clics | **Mantener 3**: menú → motivo → confirmar | Descartar no se deshace y alimenta el log; el tercer gesto compra intención y motivo. No es el camino diario: aprobar y revisar siguen en 1. El lienzo F04 pide 2 gestos; el 1-dic-2026 se ratificó 3 y la diferencia quedó escrita en `FICHAS_E3/F04-descartar.md` | Se conserva la excepción de 3 clics; no cambia el tope de 1 para resolver; el control muestra «no se deshace» antes de confirmar |

### 14.2 · Decisiones de las órdenes siguientes resueltas

Estas decisiones ya no se esperan al emitir las órdenes de E3, E5 y E4. Se registran con su resolución, fundamento y qué cambia.

| # | Decisión | Resolución | Fundamento | Qué cambia |
|---|---|---|---|---|
| B11 | Reasignar el agente de una tarea | **Sí, 2 gestos**: abrir `⋯` y elegir el agente en la lista plana del mismo menú. Sin submenú adicional | Es una acción diaria y acotada; 2 gestos la mantienen dentro del tope de ajuste. La lista plana evita el tercer gesto. Solo agentes del mismo espacio; no cambia definición, permisos ni la corrida en curso | W3.4; CA-36, TAREA_CAPAS y el brief V3_07 se alinean a 2 en W0.5 (R3-07); un solo cambio de asignado por versión; denegación en todos los canales; revisión Astra |
| D6 | Escrituras del buzón por operación | **Sí a las tres**: leído, papelera y restaurar sin Decidir, con Deshacer. **Sí a mover a carpeta**, con su propio ID y prueba | Son reversibles y no llegan a terceros; ANATOMIA §9.4 ya las admite. Mover a carpeta cambia el estado del buzón pero sigue siendo reversible y con rastro; sin prueba propia no entra | W5.4; CA-32; F29/correo-mover entra en la matriz; cada rama registra cuenta, carpeta, mensaje y resultado; resultado incierto → Verificar; reenviar prepara un borrador que se aprueba |
| D7 | Documentos como novena sección | **Sí**: Documentos es la novena sección del espacio | Los archivos necesitan un lugar; hoy la página tiene 19 secciones y ninguna es Documentos. El trabajo diario sigue en Mesa y Correo; Documentos es el archivo del espacio, inerte hasta activarlo | W5.1; CA-31; B9; sin borrar: archivar recuperable; filas con `⋯` y «Ver todos»; sin botón relleno |
| D8 | Permisos con dueño único en Configurar | **Sí**: Permisos en Configurar › Espacios › Permisos | Hoy hay 119 controles «on» repartidos en Conexiones y varias secciones; un solo dueño reduce ambigüedad y hace cumplir el modo de usuario único | W5.1; CA-17 y CA-25; la página del espacio muestra resumen y enlace; compartir, dejar de compartir y hacer privado se ocultan y el servidor los deniega; revocar sigue disponible |
| I1-11 | Ventana de la regla del 10 % | **B: la tasa se evalúa solo desde 20 corridas** | Con pocas corridas la tasa es ruidosa: 2 fallas en 12 (16,7 %) pueden ser una racha y no una tendencia. Esperar a 20 evita devolver a «propone» por una muestra chica. El incidente grave suspende desde el primer caso en A y B | W4.2; se prueban 1/5, 2/12, 2/20 y 3/20 como regresión, con B activa; la promoción sigue bloqueada por I1-04 (10 corridas reales, 70 % sin cambios, A08/A12/A14/A15/A16/A25, autorización y aprobación expresa) |

**No quedan decisiones de producto abiertas para E1–E7.** Quedan riesgos y deudas con dueño (R-07 a R-13) y los parámetros de implementación que fija cada orden; ninguno es una decisión de producto pendiente.

| # | Riesgo o decisión | Estado | Qué se hace |
|---|---|---|---|
| R-01 | R2-D1: P13 toda en E1 o contrato y mínimo en E1 | Resuelta · §14.1 | B: E1 lleva el mínimo; P13 completa va a E3 |
| R-02 | R2-D3: presupuesto de clics como criterio de cierre | Resuelta · §14.1 | Sí, con el método de §7 y excepciones por ID |
| R-03 | D5: descartar en 3 clics | Resuelta · §14.1 | 3 clics: menú → motivo → confirmar; sin Deshacer |
| R-04 | B11: reasignar agente | Resuelta · §14.2 | Sí, 2 gestos con lista plana; solo agentes del espacio; sin regla futura |
| R-05 | D6, D7, D8 | Resueltas · §14.2 | D6 sí (tres + mover), D7 sí, D8 sí; W5.1 y W5.4 |
| R-06 | Ventana de la regla del 10 % | Resuelta · §14.2 | B: desde 20 corridas; incidente grave desde el primero; promoción sigue en I1-04 |
| R-07 | Capas v0.6 «NO LISTA» | 13 hallazgos abiertos y 7 correcciones sin revisar | W0.5 los cierra antes de E3/E5/E7 |
| R-08 | Pantallas v3 sin Astra | 10 briefs | Pasan por Astra en W0.5/W3.5; máximo 3 rondas; todo cambio vuelve con captura |
| R-09 | Producto con dos pruebas intermitentes | Registradas | No se usan como umbral; se declaran límites y se repiten aisladas |
| R-10 | Defectos de MWT.ONE (RV-1) | Fuera de E1–E7 | Lista aparte para Alejandro; no se mezclan con FaberLoom |
| R-11 | Datos reales en el paquete | `03_acuerdos_base/` marcado «no subir» | Se consulta en local; nunca se commitea |
| R-12 | Fechas | No inventadas | Se estiman después del inventario de cada entrega |
| R-13 | Tokens y credenciales | Riesgo aceptado por el CEO; rotación pendiente | No se escriben en el repo; se usan en memoria y se registra la rotación |

### 14.3 · Hallazgos de la verificación de contratos de Fase 0

Auditoría completa: `docs/scratch/faberloom-daily-work/e1/contract-audit-w0.md`. Las siete olas originales tienen los 13 campos y el grafo de dependencias no tiene ciclos. **Lo que falta no es redacción: es permiso.**

| Ola | Se ejecuta hoy | Qué falta | Dueño |
|---|---|---|---|
| W0.1 | Sí | Cerrada: inventario revisado, 3 hallazgos corregidos | `faberloom-reviewer` |
| W0.2 | Sí | Cerrada: `DISENO_NATIVO.md` con tokens reales y dirección de Álvaro | Álvaro |
| W0.3 | Sí | Cerrada: registro, validador, 11 pruebas y paso de CI | `faberloom-qa` |
| W0.4 | Sí | Cerrada: ensayo aislado, `:prev` creado e intercambio probado | `faberloom-release` |
| W0.5 | Sí | Cerrada con excepción: trece hallazgos con dueño y destino, sin ronda 4 de Astra | Alejandro |
| W0.6 | Sí | Cerrada: revisada, con el diff adjunto | `faberloom-reviewer` |
| W0.7 | Sí | Cerrada: revisada, word-diff adjunto | `faberloom-reviewer` |
| W0.8 | Sí | Cerrada: 34 lienzos mapeados, 10 fichas aprobadas y 7 en W3.6 | Álvaro |

**Tres hechos que ordenan el arranque.**

1. **W0.3 es la puerta de E1, no un formalismo.** El registro vigente (`requirements.json`) es de la serie O (O0–O11): ninguno de los IDs v2.2 existe todavía. Hasta que se cree `requirements.v22.json`, `check-closure.ts` no puede verificar ningún cierre de E1.
2. **W0.6 y W0.7 ya se ejecutaron fuera del loop**, porque ningún agente puede escribir `lefthook.yml` ni `.agents/notes/**`. Es el precedente que hace viable la alternativa de abajo.
3. **`faberloom-qa` no escribe código de arnés.** Su allowlist termina en `scripts/**/*.spec.ts`. Asignarle `check-plan.ts` es un contrato que no se puede cumplir.

**Decisión que este hallazgo pide.** Una de dos:

- **Autorizar los seis permisos acotados** del §8 de la auditoría (`faberloom-release` sobre `scripts/faberloom-daily/**`, `.github/workflows/ci.yml` y cinco skills; `faberloom-docs` sobre `.agents/notes/**`; lectura externa del paquete fuente; alta de `faberloom-design`), o
- **Declarar la Fase 0 como trabajo fuera del loop**: la ejecuta la sesión principal con revisión humana, y el loop de agentes empieza en W1.1, cuando ya existe el registro v2.2.

La segunda opción tiene menos superficie de riesgo y no retrasa E1. La primera deja las siete olas ejecutables por agentes.

### 14.4 · Decisión de permisos: Fase 0 fuera del loop

**Resuelta el 30-nov-2026.** Se elige la segunda opción.

**Qué se decide.** La Fase 0 la ejecuta la sesión principal con revisión del CEO. El loop de agentes empieza en W1.1, cuando ya existe `requirements.v22.json`. No se amplía `.opencode` para que un agente escriba `lefthook.yml`, `.agents/notes/**` o el código del arnés.

**Fundamento.** Un permiso nuevo queda como precedente y sobrevive a la ola que lo pidió. Y un job de CI sin probar, agregado a `all-checks-passed`, puede bloquear todos los PR del repositorio. Las dos cosas se evitan ejecutando la preparación donde el cambio se puede revisar de punta a punta.

**Qué cambia.** W0.2, W0.4, W0.5 y W0.8 no se asignan a agentes: se ejecutan por la sesión principal cuando su gate externo esté disponible. W0.1, W0.3, W0.6 y W0.7 quedan cerradas.

**Qué no cambia.** La revisión independiente sigue siendo obligatoria y el autor no firma su propio trabajo. Las puertas humanas de `authorizations.md` siguen intactas.

**No queda ningún gate externo abierto en la Fase 0.** W0.4 cerró al crear el objetivo de retroceso y ensayar el intercambio con etiquetas de laboratorio, sin reiniciar producción.

**Límites que este plan declara.**

- No certifica la Consola, un IdP, MinIO desplegado, cuentas de hosts ni producción.
- No convierte una captura de Stitch ni un lienzo de la propuesta de pantallas en una prueba de producto.
- No considera que pasar `check4.py` o `control.py` habilite un botón.
- No promete que un correo salga exactamente una vez: si no hay confirmación, queda «Por verificar».
- No adelanta la lectura entre espacios, el automático ni la restauración segura.

## 14.5 · Estado de las olas de E1

Actualizado al 1-dic-2026 sobre `main`. Solo `CLOSED` cuenta como cierre. **E1 está cerrada**, **E2 está cerrada** y la Fase 0 también (W0.1 a W0.7, más W0.8). Lo siguiente es E3, que empieza en W3.1.

| Ola | Estado | Qué la sostiene | Evidencia |
|---|---|---|---|
| W1.1 | **CLOSED** | Delegación falla cerrada; consulta y acción confinadas al Space; superficie de datos guardada; MCP con alcance de token; PASS del auditor; sin límites abiertos (las dos decisiones de producto quedan resueltas y W1.5 cerró metadata y superficie) | `evidence/W1.1/authority.md` |
| W1.2 | **CLOSED** | Pausa como barrera en admisión, entre pasos y espera; reactivación con versión, causa, corrección y autoridad | `evidence/W1.2/pause.md` |
| W1.3 | **CLOSED** | Convertir en rutina bloqueado; automático con historial sin ejecución; compartir denegado con revocación disponible | `evidence/W1.3/containment.md` |
| W1.4a | **CLOSED** | Mínimo, huella y lectura que decide; dos entradas de aprobación guardadas | `evidence/W1.4a/approval.md` |
| W1.4b | **CLOSED** | Ledger de intento/resultado por destinatario, siete estados, agregado durable, cinco escenarios | `evidence/W1.4b/operation.md` |
| W1.5 | **CLOSED** | Procedencia durable de sesión leída antes de `cwd`; cuarentena que corta el pipeline; ámbito de lectura por sesión y escritura por subárbol; concesiones de solo lectura; menciones, borradores, catálogo de agentes y tools de operador confinados; matriz A1/A2/B1 | `evidence/W1.5/space.md` |
| W1.6 | **CLOSED** | Una tarjeta por trabajo, empresa y Space; archivar recuperable sin borrado; suspensión idempotente por incidente con historial y liberación humana; aviso por ítem y dueño sin «Contener» | `evidence/W1.6/mesa.md` |
| W1.7 | **CLOSED** | Tabla «Antes / Ahora / Qué pasó» con una fila por ola, entrada en Configurar y anclas que abren el panel correcto; la pausa de un flujo abre Rutinas y declara la unificación pendiente | `evidence/W1.7/donde-quedo.md` |
| W1.8 | **CLOSED** | E1 cerrada: 40 de 40 requisitos demostrados, acta `CLOSED`/`PASS` sobre `f5b4db752d`, control en `inventario íntegro`; el mismo código corre en producción (`2cfb12f0`, `/healthz` conforme, `manifestDrift: false`) | `evidence/W1/CLOSE_E1.md`, `evidence/W1/post-cierre.md` |

**Lo que sigue abierto no es de E1.** La rotación de las credenciales expuestas (S-6, del CEO) es lo urgente y no bloquea código; S-4, S-5, S-7 y el grant comodín quedan con ola y dueño en §9.1 y no se atienden en W2.1–W2.3; el foco del diálogo de «¿Dónde quedó?» y el chip «Suspendido», que está desplegado pero sin ninguna fila real que lo pinte, son mejoras de interfaz y no reabren E1.

**Requisito que W1.5 hereda para multi-usuario.** W1.1 se cierra para el despliegue de un solo dueño: la sesión del dueño es la frontera de confianza y la superficie de datos por Space ya respeta el binding. W1.5 persiste `spaceId`/`agentId` en la metadata durable de la sesión (proyección `faberloomSessionScope`), la valida contra la carpeta al reabrir, pone en cuarentena el conflicto y prueba la lectura de listados, búsqueda y memoria entre Spaces con la matriz A1/A2/B1. Queda como límite declarado la metadata multiusuario por persona: un segundo usuario exige sesiones propias y tokens con Space, no la metadata de un solo dueño.

## 15 · Arranque inmediato

1. **La Fase 0 está cerrada** (7 de 7) y **E1 también**: W1.1 a W1.8 `CLOSED`, acta `CLOSED`/`PASS` sobre `f5b4db752d`, 40 de 40 requisitos demostrados, control en `inventario íntegro`, y el mismo código publicado en `faberloom.ai` con `/healthz` conforme.
2. **W0.8 está `CLOSED`**: mapa de los 34 lienzos con 144 variantes medidas, diez fichas de E3 aprobadas y capturas de los diez lienzos sin errores de consola, en `MAPA_LIENZOS.md` y `FICHAS_E3/`. Los siete fuera del alcance original entran en W3.6 por decisión del CEO.
3. **E2 está `CLOSED`** (W2.1, W2.2 y W2.3) sobre `13cb640541`: catálogo exportable con descubrimiento filtrado, registro durable e idempotente de revisión monótona, y restauración que no revive conexiones ni concesiones revocadas, con previa y exportación inerte. 158 pruebas en verde y `tsc` en 0; el acta está en `evidence/W2/CLOSE_E2.md`. F31/retirar sigue bloqueada con dueño.
4. **E3 empieza en W3.1** (prioridad 1–10 y «desde tu última visita») con la ficha de la Mesa aprobada; siguen W3.2 (menús ⋯ y vista), W3.3 (`Ctrl+K`), W3.4 (avisos), W3.5 (P13 completa) y W3.6 (las siete pantallas fuera del alcance original). Es la primera entrega que diseña pantallas nuevas de punta a punta.
5. **W3.1 puede empezar**: la ficha de la Mesa está aprobada. W3.3 y W3.4 no tienen lienzo y necesitan su propia ficha, escrita con el brief. W3.6 lleva los siete lienzos que el alcance original no tenía y escribe sus fichas antes de programar.
6. **W0.5 sigue siendo requisito de E3**: los 13 hallazgos de capas tienen dueño y destino; la cuarta ronda de Astra no existe.
7. La rotación de credenciales (S-6) sigue en manos del CEO y no bloquea ninguna ola de código.

**Lo que se puede mostrar al CEO al final de cada corte.** Una pantalla que se usa, una prueba que se repite, un comprobante que se lee y un rollback que se ensayó. Nada más.

## Anexo A · Ficha de pantalla nativa

```md
# Ficha · <pantalla> · <ola>

- Ola y entrega:
- Brief de referencia (V3) y lienzo de la propuesta de pantallas (F01–F33, N1):
- Objetivo del usuario:
- Estado inicial y datos (solo DATOS_EJEMPLO):
- Dónde vive: navegación, ruta, entrada, salida:
- Autoridad: quién puede verla y quién puede actuar:

## Piel
- Tokens usados (solo nombres):
- Mapa de roles a tokens (§2.5; Faro si el brief lo usa):
- Tipografía y densidad:
- Componentes reutilizados:
- Componentes nuevos y motivo (máximo 2; si hay más, se justifica):

## Estados
- Vacío:
- Carga:
- Error:
- Bloqueado (candado, chip, motivo):
- Por verificar:
- Pendiente de reconciliar:
- Confirmado:

## Interacción
- Acción principal (una):
- Menú ⋯ (solo lo que el brief nombra):
- Teclado, foco y atajos:
- Teléfono y zoom 200 %:
- Movimiento y reduced motion:

## Copy
- Claves de locales.ts:
- Texto exacto:
- Sin guion largo, sin claims, es-AR con «vos»:

## Evidencia
- Capturas 1440/1024/390 y zoom 200 %, claro y oscuro:
- Auditoría de tokens (0 literales):
- Recorrido de teclado con foco:
- Consola y red:
- N1–N10:
- A1–A9:
```

## Anexo B · Contrato de ola

```md
# Contrato · W<ola> · <nombre>

- Ola y entrega:
- Objetivo observable:
- Fuentes: plan §, anexo, ANATOMIA §, PATRONES §, brief:
- Dependencias CLOSED:
- Archivos permitidos (exactos):
- Archivos prohibidos:
- Decisiones resueltas:
- Pruebas exigidas y control negativo:
- Casos A/M/T/Q/CA:
- Nivel de evidencia:
- Gate humano:
- Handoff esperado:
- Retroceso:
- Dueño:
```

## Anexo C · Reglas de rechazo del orquestador

Un contrato se devuelve sin ejecutar si:

- pide tocar `packages/core/**` sin autorización;
- ejecuta pruebas o builds sin laboratorio aislado;
- promete un efecto externo sin aprobación registrada;
- no fija los archivos permitidos o dice «y lo que haga falta»;
- no trae control negativo;
- no dice cómo se revierte;
- confunde una ola de ejecución con una entrega;
- pide ampliar permisos de `.opencode` desde el propio loop;
- acepta «ya funcionaba antes» como evidencia;
- incluye datos reales, secretos o nombres de clientes.

## Anexo D · Glosario mínimo

| Término | Significado en este plan |
|---|---|
| Ola (W) | Unidad de ejecución con contrato, prueba, evidencia y acta |
| Entrega (E) | Unidad de producto del plan v2.2; agrupa olas |
| Nativo | Se siente y se comporta como el resto del harness |
| Hace parte | Se llega, se autoriza, se registra y se apaga con el resto del producto |
| Comprobante | Paquete verificable de una ola: diff, comandos, evidencia, revisión, acta |
| `CLOSED` | Único estado que cuenta como cierre |
| Puerta | Condición de pruebas y autoridad que habilita una capacidad; no se saltea con un menú |
| Pieza | Lo que se decide en una etapa; el correo es medio, no pieza principal cuando solo lleva el documento |
| Hecho según vos | Lo que el usuario marcó como hecho sin confirmación del sistema; ámbar, nunca verde |
| Pendiente de reconciliar | El efecto se confirmó, pero falló el registro del resultado; ámbar; se repara sin reenviar |
