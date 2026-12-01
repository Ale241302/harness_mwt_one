# Revisión — W1.8

## Primera pasada (sobre 580f8df4d8)

- Revisión de código: **NEEDS_WORK**. Hallazgos B1 (el acta declaraba PASS de revisores cuyo artefacto decía pendiente), B2 (el retroceso se atribuía a una prueba que no existe), S1 (A21 sin regla ejecutable), S2 (cuatro filas apuntaban a un archivo que no prueba su obligación), S3 (la regresión de FaberLoom no reproduce en verde), S4 («antes» de comparison.json mal), S5 (la firma del CEO no se registraba).
- Revisión de seguridad: **NEEDS_WORK**. C1 (el PASS lo emitía el autor con review.md vacío), H1 (T10 sin camino de medios), H2 (grant comodín alcanzable por MCP; riesgo aceptado, dueño E2), H3 (cuatro hallazgos de seguridad abiertos sin declarar), H4 (A15 citaba el archivo equivocado), más M1–M7.

## Correcciones aplicadas

- El acta pasa a READY_FOR_CEO con veredicto NEEDS_WORK; el validador exige aprobador humano para CLOSED.
- A21, A25, M11 y T10 bajan a no-comprobada; A15 se reapunta a deny-v22; M01/M04 a mesa-dedup; CA-37 a incident-suspend.
- El retroceso se declara sin prueba ni ensayo.
- La inestabilidad de la regresión de FaberLoom se registra con los archivos observados.
- Los artefactos se copian al repositorio en evidence/W1/e1-close.
- Los hallazgos de seguridad S-4 a S-7 pasan al expediente de cierre.

## Segunda pasada

Pendiente sobre el commit de corrección.
