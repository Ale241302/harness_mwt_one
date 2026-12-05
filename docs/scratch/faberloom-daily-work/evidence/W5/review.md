# Revisión independiente · E5 · W5.1–W5.4

## Veredicto final

`PASS` sobre el código `e098f3ec7d41e3a353145a50c0557c8d26fe9a18` (evidencia en `9646b3171ae4c6b4be81960c0abed29ca87ae4bd`). Revisor: sesión independiente de `Code Reviewer`; autor: sesión de trabajo de `faberloom-ui` + `faberloom-learning`. La revisión abrió en `NEEDS_WORK` cuatro veces y solo pasó cuando la cláusula de fallo de A26 quedó demostrada.

## Rondas

1. **NEEDS_WORK** — registro E5 con `revision: pending`, `containment.spec` en rojo, sombra contada por `health`/medidor, archivo no recuperable desde Documentos, pruebas A27/A28 inexistentes y guarda `.faberloom` evadible por caja.
2. **NEEDS_WORK** — digest con `ensure_ascii=True` (el arnés usa `False`), conversión desde la Mesa que reemplazaba el trabajo por `tablero:<id>`, y A26 sin fuente/fecha/fallo por tarjeta.
3. **NEEDS_WORK** — A26 con fuente/fecha pero el cero seguía visible junto al error en cinco tarjetas; CA-19/CA-25 sin la parte de estado recordado.
4. **PASS** — las nueve tarjetas ocultan el cuerpo vacío cuando hay error; la prueba exige el error y la ausencia del cero. CA-19 se sostiene con 44 px y la ida y vuelta a Configurar.

## Evidencia ejecutada

- `ui-faberloom`: 46 archivos, **585 pruebas, 0 fallan**.
- Matriz combinada: 120 archivos, **1324 pasan, 3 omitidas de plataforma, 0 fallan**.
- `mesa-panel.e2e.ts`: 11/11.
- `tsc` host y cliente: 0.
- `verify-client-ui-i18n`: 0.
- `check-v22`: 0, E1–E5 OK y toda prueba declarada existe.
- `control.digest_de(requirements.e5.json)` = `c1af351b813968067eb77d449bc7666144f2b0a8c03b05d219395a6f138e4987` = digest declarado.

## Límites aceptados

- **CA-25 genérico:** las anclas abren el panel o la sección correcta, no siempre el control concreto; el negativo «ancla genérica» se acepta como límite.
- **Correo sin prueba dedicada:** `routineFromEmail` no activa por código; no tiene test propio.
- **Catálogo:** `verify-cordis-catalog` sigue rojo por 114 tipos sin página de enlace, deuda previa; las cinco firmas nuevas se añadieron a mano y el generador no puede verificar frescura.
- **Capturas:** `captures/space-nine.png` y `space-configure.png` son del estado anterior a `e098f3e`; muestran las nueve secciones y Configurar, no las líneas de fuente ni el menú a 44 px.
- **`routineDetailError` global:** un éxito posterior de otra rutina puede limpiar el error de la destacada; no bloquea el veredicto.
- **Contratos:** W5.3 todavía prohíbe `packages/client/**` aunque W5.1 lo autoriza; inconsistencia documental.

## Firma

El autor no aprueba su propio cambio. El veredicto `PASS` es técnico; la aprobación de producto del CEO queda como puerta humana y el estado de las olas es `READY_FOR_CEO`.
