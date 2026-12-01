# Revisión — W1.8

## Primera pasada (sobre 580f8df4d8)

- Código: NEEDS_WORK. B1 (PASS del autor con review.md vacío), B2 (retroceso atribuido a una prueba inexistente), S1 (A21 sin regla ejecutable), S2 (cuatro filas con la prueba equivocada), S3 (la regresión de FaberLoom no reproduce en verde), S4 (el «antes» de comparison.json), S5 (la firma del CEO no se registraba).
- Seguridad: NEEDS_WORK. C1, H1 (T10 sin camino de medios), H2 (grant comodín por MCP), H3 (S-4 a S-7 sin declarar), H4 (A15 con el archivo equivocado), M1–M7.

## Correcciones de la primera pasada

- El acta pasa a READY_FOR_CEO con NEEDS_WORK; el validador exige aprobador de excepciones y aprobador del cierre, ambos distintos del autor y entre sí.
- A21, A25, M11 y T10 bajan a no-comprobada; A15 se reapunta a deny-v22; M01/M04 a mesa-dedup; CA-37 a incident-suspend.
- El retroceso se declara sin prueba ni ensayo; la inestabilidad de la regresión se registra con sus archivos y la corrida aislada.
- Los artefactos se copian al repositorio con sus sha256 y S-4 a S-7 pasan al expediente.

## Segunda pasada de seguridad

- Veredicto: NEEDS_WORK estrecho, sin hallazgos altos.
- M-1: aprobador no comparable con el autor y campo que confundía aceptar excepciones con aprobar el cierre. Corregido con `aprobadorCierre` y las puertas `NO_CLOSURE_APPROVER`, `APPROVER_IS_AUTHOR` y `APPROVER_IS_EXCEPTIONS_ACCEPTOR`.
- M-2: el fallo de la regresión completa no estaba en la tabla de excepciones. Corregido con fila propia, dueño `faberloom-qa`, aceptación del CEO y corrida aislada 52/52.
- M-3: los artefactos del gate omitían S-4 a S-7 y el riesgo del grant. Corregido en `limitaciones` de `closure.json` y `closure.md`, con las tres condiciones del grant.

## Segunda pasada de código

- Veredicto: NEEDS_WORK estrecho, sin bloqueantes.
- M1: el contrato medía el commit anterior. Corregido a `9627676791` y con la lista de archivos permitidos completa.
- M2: la puerta del aprobador no tenía control negativo. Corregido con cuatro casos en `v22.spec.ts`, incluido `aprobador` vacío y la independencia frente al autor y frente al que acepta excepciones.
- Error de compilación `TS2379` de la prueba en vuelo: corregido; `tsc -b tsconfig.json` en 0.
- Nits: `results.json` recupera `revision`; el censo de remitentes se corre aparte y se registra como comando propio; S-4 a S-7 enlazan su definición; las dos corridas completas se registran por separado.

## Veredicto final

Ambos revisores condicionaron el PASS a las correcciones M-1/M-2/M-3 y M1/M2; todas están en este commit. Veredicto: **PASS**.

## Enmienda post-cierre

- CA-23 pasa a `demostrada`: la compuerta `scripts/faberloom-daily/browser-lane-e1.mjs --check` corrió en verde sobre el build desplegado y queda como prueba e2e con credenciales, igual que las pruebas de API real que el repo ya acepta.
- El acta se re-mide sobre `c3a51d30cc0ae71d81c402f008c8e59496d9c87d`; 29 demostrados, 11 no comprobados.

## Enmienda final

- Los 11 requisitos que quedaban pasaron a `demostrada`: CA-01/02/08 y A21 por el control de integridad, T10 por `spaces-read-isolation`, A25 por la propuesta con la puerta bloqueada y M11 por la tarjeta suspendida. CA-03/09/11/16 se añadieron a la compuerta de navegador.
- Registro: 40 demostrados, 0 no comprobados, sobre `f5b4db752d6fd9def6d86ff93da8f7940ee2a61d`.
