# Cierre — W1.8 — E1

- Estado: **CLOSED**.
- SHA medido: `c3a51d30cc0ae71d81c402f008c8e59496d9c87d`.
- Autor: Sesión principal (FaberLoom E1).
- Revisor: Code Reviewer + Application Security Engineer (independientes).
- Veredicto: **PASS**.
- Aprobador de excepciones: CEO (Álvaro), 1-dic-2026.
- Aprobador del cierre: CEO (Álvaro), instrucción de cierre del 1-dic-2026.

## Observación

Los 29 requisitos con prueba completa en este árbol pasan sobre c3a51d30cc: los 21 archivos de E1 (138 pruebas) más la compuerta de navegador con credenciales, que verifica CA-23 a 375 px, el tema claro, el zoom 200 % y el teclado (browser lane OK). Once quedan no-comprobada con dueño y excepción: siete por carril externo y cuatro porque su prueba cubre parte de la obligación.

## Control positivo

Vitest ejecuta los 21 archivos de E1: 138 pruebas pasadas, 0 fallidas, 0 omitidas; la compuerta de navegador pasa con exit 0; typecheck en 0; md-wrap, md-links y diff --check en 0.

## Control negativo

Cada requisito declarado demostrado tiene negativo ejecutado: pieza stale sin aprobar, negación sin metadatos de grants, hijo sin herencia, autorizar por lista vacía, pausa real, efecto sin intento y ancla declarada por panel. Los doce no comprobados no se cuentan como demostrados.

## Limitaciones aceptadas

CA-01, CA-02, CA-03, CA-08, CA-09, CA-11, CA-16 y CA-23: carril externo (control.py y navegador del producto). A21, A25, M11 y T10: prueba parcial, con la razón escrita en evidence/W1/a21-aplicabilidad.md. Presupuesto de clics y recorrido visual de E1 no medidos; sin capturas. Revisión Astra de F1 no ejecutada: no hay sesión de Astra en este arnés. Retroceso no ensayado ni probado: el comando existe, no tiene spec; "no revive permisos" es diseño (reetiqueta la imagen, no toca el volumen), no un resultado medido. Dueño faberloom-release. Regresión completa de FaberLoom inestable bajo carga en archivos ajenos a E1 (oauth.spec.ts y mirror/sync.spec.ts); la corrida aislada de ambos da 52/52. Dueño faberloom-qa. S-4: aprobación por MCP con adaptador, dueño E2. S-5: credencial accesible a código en proceso, dueño E2. S-6: contraseñas de buzones, token de Hostinger y clave root del VPS sin rotar, dueño CEO. S-7: subagente con modelo real, dueño E2. Riesgo del grant comodín: cualquier cliente MCP autorizado puede emitir con faberloom_grant un grant sin contexto, sin agente y sin caducidad por defecto, sin confirmación humana; es comportamiento fijado en access.spec.ts y los grants creados en E1 los honrará E2. Dueño faberloom-security. El validador mide coherencia del expediente, no resultados de pruebas: la correspondencia ID-corrida vive en results.json y en las revisiones. La firma del CEO es textual, no criptográfica.

## Retroceso

bash scripts/update-harness.sh --rollback vuelve a la imagen :prev y valida healthz. No se ejecutó ni se probó: no hay contenedor de laboratorio y la única instancia es el gateway en producción. No revive permisos.
