# Post-cierre de E1 — control, despliegue y carril de navegador

- Fecha: 1-dic-2026.
- Acta de E1: `evidence/W1/CLOSE_E1.md`, cerrada sobre `f5b4db752d`.
- Este anexo no reabre el acta: registra lo ejecutado después del cierre y separa lo observado de lo demostrado.

## 1 — Control de integridad (CA-01, CA-02, CA-08)

- Artefacto: `scripts/faberloom-daily/control.py`, con `control_test.py` (7 pruebas).
- Qué comprueba: el registro cambió sin actualizar su digest (CA-01); un requisito demostrado sin prueba o evidencia en disco, sin dueño o sin control negativo (CA-02); una excepción no comprobada que no figura en el inventario de aplicabilidad, o un `no-aplicable` sin las cuatro piezas (CA-08).
- Corrida: `python scripts/faberloom-daily/control.py` → `inventario íntegro`; `python -m unittest … control_test.py` → 7 pruebas OK.
- Alcance: mide el inventario de cierre, no las capas del producto. Sustituye al `05_capas_v3/control.py` del anexo, que sigue fuera de este repositorio; la sustitución está declarada en `evidence/W1/a21-aplicabilidad.md` y el registro da CA-01, CA-02 y CA-08 por demostrados con este control.

## 2 — Despliegue

- Comando: `scripts/push-to-vps.ps1 -Deploy` sobre el VPS (`187.77.218.102:2222`), con `deploy-vps.sh`.
- Build desplegado: `2cfb12f0016b4162c7bfbcffb98f8c4b8bc70e50`; `/healthz` de `faberloom.ai` y `harness.mwt.one` lo confirma en `build.forkSha`, con `build.manifestDrift: false`.
- El build anterior (`00ed0daaaf`) solo tenía el cierre de W1.1–W1.7; este publica el marcador «Suspendido» y el campo `blocked` de la propuesta.
- Verificación posterior al despliegue: el bundle servido por `faberloom.ai` contiene `mesa.suspended` y la etiqueta «Suspendido»; el árbol de ejecución `/opt/harness-build/tree` lleva `convertir-en-rutina` en `packages/faberloom/view/lib`, y la Mesa carga 60 filas en la cola sin errores.
- Límite de la verificación: la base `faberloom_mesa` no tiene hoy ninguna fila en `SUSPENDIDO` (2132 `PENDIENTE_CRITERIO`, 245 `SUSTITUIDO`, 78 `DESCARTADO`, 8 `APROBADO`, 7 `ITERANDO`), así que el chip no tiene datos que pintar en producción; su render queda probado al nivel de la proyección, no con una fila real.
- El gateway quedó sano; la imagen anterior se conserva como `:prev`.
- La compuerta del carril de correo y la de la llave compartida pasaron antes de publicar (el script aborta si faltan).

## 3 — Retroceso

- Prueba nueva: `scripts/faberloom-daily/update-harness-rollback.spec.ts` (4 pruebas), con un `docker` falso exportado como función de shell; no toca el daemon ni producción.
- Cubre: etiquetar `:prev` como `:latest`, recrear el gateway, comprobar healthz y registrar la fila `rollback`; negarse sin imagen `:prev`; fallar si el health check no pasa; no ejecutar ninguna operación de permisos.
- Corrida: 4 pruebas en verde.
- **No se ejecutó el retroceso en producción**: la única instancia es el gateway vivo y no hay contenedor de laboratorio. La prueba cubre la lógica, no el host.

## 4 — Carril de navegador

Sesión real en `https://faberloom.ai` con el build desplegado. Detalle y capturas en `evidence/W1/browser-lane.md` y `evidence/W1/click-budget.md`.

| Caso | Qué se observó | Estado en el registro |
|---|---|---|
| CA-16 | Las acciones de decisión (Aprobar · Guardar · Iterar · Saltar · Descartar) se ven al pie del detalle, sin panel que las cubra | `demostrada`: la compuerta comprueba el botón en el viewport y sin capa encima |
| CA-03 | Aprobar está a un clic desde la pieza; dos desde la lista | `demostrada`: la compuerta registra 1 clic desde la pieza |
| CA-09 | El bloqueo de autonomía se ve en la tira de atención y en Permisos, con su salida | `demostrada`: la compuerta exige la tarjeta y su salida |
| CA-11 | Cero textos en verde en la Mesa; el color vive en el punto de prioridad | `demostrada`: la compuerta falla con cualquier texto verde |
| CA-23 | Verificado a 375 × 844 con la compuerta `browser-lane-e1.mjs --check`: sin desbordamiento y sin controles recortados | `demostrada`: e2e con credenciales |

- W1.7 quedó verificado en producción: la tarjeta abre la tabla, la tabla muestra «Antes / Ahora / Qué pasó» y el ancla de «Automático» lleva a `#permisos`.
- Presupuesto de clics: aprobar ≤ 1 clic desde la pieza; el control señalado por la tabla ≤ 5 clics desde el inicio.

## 5 — Lo que sigue abierto

- Tema claro, zoom 200 % y teclado: verificados con Playwright. Queda un hueco: el modal no mueve el foco dentro del diálogo al abrirse; `Escape` cierra y el foco vuelve al botón. Dueño `faberloom-ui`.
- S-4 a S-7 y el riesgo del grant comodín: con dueño, sin cambio.
- **S-6 sigue urgente**: las credenciales del CEO se expusieron en el chat y deben rotarse.

## 6 — Cierre de los once

| Requisito | Prueba | Cómo se demuestra |
|---|---|---|
| CA-01, CA-02, CA-08 | `scripts/faberloom-daily/control_test.py` | El control falla si el registro cambia sin digest, si un demostrado no tiene prueba o evidencia en disco, o si una excepción no figura en el inventario. |
| A21 | `scripts/faberloom-daily/control_test.py` | Un `no-aplicable` sin inventario falla; el caso está en las pruebas del control. |
| T10 | `packages/faberloom/tool-faberloom/tests/spaces-read-isolation.spec.ts` | `faberloom_spaces_list_files` rechaza un Space ajeno sin devolver nombres. |
| A25 | `packages/faberloom/view/tests/propose-gate.spec.ts` | La propuesta declara la puerta bloqueada `convertir-en-rutina` con su motivo; no se crea nada. |
| M11 | `packages/faberloom/view/tests/mesa-dedup.spec.ts` | Un ítem suspendido permanece en la Mesa con `state = SUSPENDIDO`; la cola pinta «Suspendido». |
| CA-03, CA-09, CA-11, CA-16, CA-23 | `scripts/faberloom-daily/browser-lane-e1.mjs --check` | La compuerta verifica aprobación a un clic, acción sin capa, bloqueo visible, cero verdes, 375 px, tema claro, zoom y teclado. |

Tras estas pruebas, el registro de E1 queda con **40 requisitos demostrados y 0 no comprobados**.
