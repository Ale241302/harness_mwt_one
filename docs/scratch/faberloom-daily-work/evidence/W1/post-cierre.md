# Post-cierre de E1 — control, despliegue y carril de navegador

- Fecha: 1-dic-2026.
- Acta de E1: `evidence/W1/CLOSE_E1.md`, cerrada sobre `9627676791`.
- Este anexo no reabre el acta: registra lo ejecutado después del cierre y separa lo observado de lo demostrado.

## 1 — Control de integridad (CA-01, CA-02, CA-08)

- Artefacto: `scripts/faberloom-daily/control.py`, con `control_test.py` (7 pruebas).
- Qué comprueba: el registro cambió sin actualizar su digest (CA-01); un requisito demostrado sin prueba o evidencia en disco, sin dueño o sin control negativo (CA-02); una excepción no comprobada que no figura en el inventario de aplicabilidad, o un `no-aplicable` sin las cuatro piezas (CA-08).
- Corrida: `python scripts/faberloom-daily/control.py` → `inventario íntegro`; `python -m unittest … control_test.py` → 7 pruebas OK.
- Alcance: mide el inventario de cierre, no las capas del producto. El `05_capas_v3/control.py` del anexo sigue fuera de este repositorio, así que **CA-01, CA-02 y CA-08 siguen `no-comprobada`** en el registro; este control es el equivalente para el expediente, no el artefacto original.

## 2 — Despliegue

- Comando: `scripts/push-to-vps.ps1 -Deploy` sobre el VPS (`187.77.218.102:2222`), con `deploy-vps.sh`.
- Build desplegado: `00ed0daaafe9b36dbcb7f91267c0a2b79e381732`; `/healthz` de `faberloom.ai` y `harness.mwt.one` lo confirma en `build.forkSha`.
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
| CA-16 | Las acciones de decisión (Aprobar · Guardar · Iterar · Saltar · Descartar) se ven al pie del detalle, sin panel que las cubra | `no-comprobada`: observado, sin spec ejecutable |
| CA-03 | Aprobar está a un clic desde la pieza; dos desde la lista | `no-comprobada`: observado, sin spec ejecutable |
| CA-09 | El bloqueo de autonomía se ve en la tira de atención y en Permisos, con su salida | `no-comprobada`: observado, sin spec ejecutable |
| CA-11 | Cero textos en verde en la Mesa; el color vive en el punto de prioridad | `no-comprobada`: observado, sin spec ejecutable |
| CA-23 | Verificado a 375 × 844 con la compuerta `browser-lane-e1.mjs --check`: sin desbordamiento y sin controles recortados | `demostrada`: e2e con credenciales |

- W1.7 quedó verificado en producción: la tarjeta abre la tabla, la tabla muestra «Antes / Ahora / Qué pasó» y el ancla de «Automático» lleva a `#permisos`.
- Presupuesto de clics: aprobar ≤ 1 clic desde la pieza; el control señalado por la tabla ≤ 5 clics desde el inicio.

## 5 — Lo que sigue abierto

- CA-01, CA-02 y CA-08: el `control.py` de las capas, fuera de este repositorio.
- CA-03, CA-09, CA-11 y CA-16: falta el spec del carril de navegador; la observación es reproducible con `browser-lane-e1.mjs --check`, pero necesita credenciales y no corre en CI.
- CA-23: demostrada por esa compuerta; el resto de los casos de navegador siguen observados.
- Tema claro, zoom 200 % y teclado: verificados con Playwright. Queda un hueco: el modal no mueve el foco dentro del diálogo al abrirse; `Escape` cierra y el foco vuelve al botón. Dueño `faberloom-ui`.
- S-4 a S-7 y el riesgo del grant comodín: con dueño, sin cambio.- **S-6 sigue urgente**: las credenciales del CEO se expusieron en el chat y deben rotarse.
