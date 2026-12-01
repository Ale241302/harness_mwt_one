# E2 — Aplicabilidad y excepciones

- Entrega: E2.
- Registro: `scripts/faberloom-daily/requirements.e2.json`.
- Control: `python scripts/faberloom-daily/control.py --registro scripts/faberloom-daily/requirements.e2.json --digest scripts/faberloom-daily/requirements.e2.digest --inventario docs/scratch/faberloom-daily-work/evidence/W2/aplicabilidad.md`.

Este inventario fija qué requisito de E2 no se demuestra en este árbol y con qué dueño y ola se cierra. Ninguno se declara `no-aplicable`: los que no se prueban quedan `no-comprobada` con excepción escrita.

## Inventario de E2

| Requisito | Prueba declarada | Aplicable en este árbol | Estado en E2 | Se cierra en |
|---|---|---|---|---|
| A25 | `view/tests/propose-gate.spec.ts` | Parcial: prueba la denegación, no que la capacidad bloqueada conserve su lugar con su motivo | No comprobado | E6, cuando exista la pantalla de capacidad bloqueada; dueño `faberloom-learning` |
| CA-23 | `scripts/faberloom-daily/browser-lane-e1.mjs` | No: E2 no dibuja pantalla; no hay referencia visible que medir a 375 px | No comprobado | E3, con la primera pantalla de la Mesa; dueño `faberloom-ui` |
| F31/retirar | `docs/scratch/faberloom-daily-work/contracts/W2.3.md` | Sí, pero bloqueada: hoy `deleteBackup` borra; retirar exige archivo y ventana de recuperación | No comprobado | E6, con la pantalla F31 y su archivo; dueño `faberloom-release` |

## Hallazgos de seguridad que E2 no cierra

Estos hallazgos vienen del cierre de E1 con dueño E2. No son parte de W2.1–W2.3 y necesitan una ola concreta; quedan declarados para que no desaparezcan.

| Hallazgo | Qué falta | Se cierra en |
|---|---|---|
| S-4 · aprobación por MCP con adaptador montado | El adaptador de `mail.send` no se habilita hasta que la aprobación fije el cuerpo exacto y el firmante sea humano; el token MCP no sustituye esa firma | E6, al montar el efecto `mail.send`; dueño `faberloom-security` |
| S-5 · código de confianza con acceso a la credencial | Endurecer el transporte con `withSecret`; hoy el código en proceso lee la clave y la custodia solo impide que llegue al modelo, log, error o aviso | E6, con el adaptador de efectos; dueño `faberloom-security` |
| S-7 · subagente con modelo real | Un hijo que razone de verdad necesita proveedor y clave; el ejecutor hijo ya es el mismo y rechaza el envío | E7, con las pruebas de capacidad real; dueño `faberloom-security` |
| Grant comodín por MCP | Un cliente con el token del dueño puede emitir un grant sin contexto, agente ni caducidad; el comodín de firma CEO está apagado, pero el grant amplio sigue disponible | E6, con la aprobación de conexiones y el límite de alcance; dueño `faberloom-security` |
| S-6 · credenciales y copias expuestas | Rotar contraseñas de buzones, token de Hostinger, clave del proveedor y clave root del VPS | Fuera de E2; dueño CEO; es lo urgente y no bloquea código |
