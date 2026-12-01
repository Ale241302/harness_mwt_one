# Cierre — W1.8 — E1

- Estado: **READY_FOR_CEO** (la revisión independiente todavía no emitió PASS).
- SHA medido: `9627676791c45d250e14652cf1d40a2f7a17b3d1`.
- Autor: Sesión principal (FaberLoom E1).
- Revisor: Code Reviewer + Application Security Engineer (independientes).
- Veredicto vigente: **NEEDS_WORK**.

## Observación

Los 28 requisitos con prueba completa en este árbol pasan sobre 9627676791 en 21 archivos y 138 pruebas. Doce quedan no-comprobada: ocho por carril externo y cuatro porque su prueba cubre parte de la obligación. La regresión completa de packages/faberloom no es reproducible en verde bajo carga: dos corridas propias fallan en mcp-server/tests/oauth.spec.ts y la revisión independiente observó dos fallos en mirror/tests/sync.spec.ts; ambos pasan aislados y no pertenecen a E1.

## Control positivo

Vitest ejecuta los 21 archivos de E1: 138 pruebas pasadas, 0 fallidas, 0 omitidas; typecheck en 0; md-wrap, md-links y diff --check en 0.

## Control negativo

Cada requisito declarado demostrado tiene negativo ejecutado: pieza stale sin aprobar, negación sin metadatos de grants, hijo sin herencia, autorizar por lista vacía, pausa real, efecto sin intento y ancla declarada por panel. Los doce no comprobados no se cuentan como demostrados.

## Limitaciones aceptadas

CA-01/02/03/08/09/11/16/23: carril externo (control.py y navegador del producto). A21/A25/M11/T10: prueba parcial. Presupuesto de clics y recorrido visual no medidos. Revisión Astra no ejecutada. Retroceso no ensayado ni probado: el comando existe y no tiene spec. La regresión completa de FaberLoom es inestable bajo carga en archivos ajenos a E1. Artefactos locales y copia durable en evidence/W1/e1-close.

## Retroceso

bash scripts/update-harness.sh --rollback vuelve a la imagen :prev y valida healthz. No se ejecutó ni se probó: no hay contenedor de laboratorio y la única instancia es el gateway en producción. No revive permisos.
