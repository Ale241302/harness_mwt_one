# Punto de control — Ola O5 (E1: asignar, iterar, proponer)

- Contrato: C-FL-04 · Etapa E1
- Fecha: 2026-11-23
- Rama de trabajo: `feat/o5-close-e1` (sin publicar)
- Estado global: **O5 técnicamente completo, READY_FOR_CEO**. O5-01 a O5-05 entregados; O5-06A/B aprobados por revisión independiente; O5-07A/B/C y R2-18 entregados en laboratorio; O5-08 preparado. PC3 no se firma ni se declara `CLOSED`.

## 1. Contratos entregados antes de esta sesión

| Contrato | Expediente | Qué demuestra |
|---|---|---|
| O5-01 frontera de espacios | `space-boundary.md` | Un Space no presta memoria, referencias ni autoridad a otro |
| O5-02A/B/C reglas y gesto de asignación | `assignment-rules.md`, `assignment-gesture.md` | La regla visible no mueve ni envía |
| O5-03 conversación única | `iteration-conversation.md` | La iteración ocurre en una sola conversación |
| O5-04 tres entradas | `task-entries.md` | Las tres entradas de E1 comparten contrato |
| O5-05 filtro de experiencia | `experience-filter.md`, `evidence-O5-05-live.md`, `evidence-O5-05-session.md` | Abstención, citas, conflictos y faltantes; inspección con modelo real y sesión completa |

## 2. Lo que esta sesión agrega

| Contrato | Estado | Evidencia |
|---|---|---|
| O5-06A activación humana | **PASS** revisión independiente ronda 2 | `teaching-activation.md`; `learning/tests/activation.spec.ts`; `view/tests/teachings.spec.ts` |
| O5-06B ninguna ruta activa sola | **PASS** revisión independiente ronda 3 | `activation.spec.ts`; rechazo en tool, flujo y MCP; mirror y restore degradan a propuesta; el journal del mirror compara los bytes degradados y conserva la aprobación local frente al eco del par (`fb5a633db0`) |
| O5-07A restore seguro | **entregado en laboratorio** | `restore-daily-state.md`; `backup/tests/restore-daily-state.spec.ts` |
| O5-07B eventos, costos y topes | **entregado en laboratorio** | `execution/src/telemetry.ts`; `view/src/usage-report.ts`; `execution/tests/telemetry.spec.ts`; `view/tests/usage-report.spec.ts` |
| O5-07C e2e de copias, telemétrica y no reactivación | **entregado en laboratorio** | `backup/tests/restore-daily-e2e.e2e.ts` |
| R2-18 inventario y retirada de copias | **entregado para fixtures; procedimiento real escrito** | `scripts/audit-faberloom-copies.ts`; `scripts/audit-faberloom-copies.spec.ts` |
| O5-08 demos a–d y paquete PC3 | **READY_FOR_CEO** | `docs/e1/demos-a-d.md`; `docs/e1/pc3-package.md` |

## 3. Huecos reales que la ola encontró

| Hueco | Dónde estaba | Cómo quedó |
|---|---|---|
| MCP creaba la enseñanza activa sin persona | `mcp-server/src/tools.ts` | Registra propuesta y rechaza `active:true` |
| La tool ofrecía `active` y el flujo lo aceptaba | `tool-faberloom`, `handlers/src/steps.ts` | Ninguna ruta automática activa; prueba por ejecutor |
| El perfil de voz del correo leía propuestas y revocadas | `view/src/index.ts` (`emailVoice`, `emailDraftWithAi`) | Lee con `retrieve`, solo activas |
| Una copia restaurada devolvía lecciones activas | `backup/src/index.ts` | Plan diario siempre aplicado |
| El mirror replicaba lecciones activas | `mirror/src/sync.ts` | Llegan como propuesta |
| El journal del mirror comparaba la fila activa con la degradada | `mirror/src/index.ts` | El hash usa los mismos bytes degradados; una edición del par sí llega |
| La copia no incluía reglas de asignación, correcciones, propuestas ni cursores del tablero | `backup/src/spec.ts` | Se capturan; el outbox y las reservas de efecto no, para no reemitir un envío |
| Una regla de asignación restaurada volvía a clasificar sin persona | `backup/src/restore-plan.ts` | Se suspende con `revokedAt` en el restore y se informa `RULES_REQUIRE_APPROVAL` |
| `emailImage` no resolvía el host: un dominio público que resolvía a `127.0.0.1` pasaba | `view/src/index.ts` | Guardia compartida con `download.ts`: resuelve, rechaza cualquier respuesta privada, fija el socket y repite la comprobación en cada redirección |
| Copia de servidores MCP | **corregido en esta sesión** | `backup/src/spec.ts` declaraba `faberloom_mcp: ['tokens']`; el dominio real es `faberloom_mcp_registry.servers`. Prueba: `backup/tests/backup-secrets.spec.ts` |
| Contraseña del buzón en la copia | **corregido en esta sesión** | `ConnectionRecord.secret` viajaba en claro en el payload; ahora se redacta en el capture y en el restore, el dueño la reingresa y el plan lo avisa (`CONNECTION_SECRETS_REQUIRE_REENTRY`). Sin cambio de formato ni migración. |
| Los contadores de trabajo no sobrevivían ni tenían denominadores | — | `faberloom_telemetry` con una fila por hecho y reporte con denominadores separados |

## 4. Lo que falta, con dueño

| Pendiente | Dueño | Disparador |
|---|---|---|
| Observación del CEO sobre las demos a–d | CEO | Antes de PC3; `docs/e1/demos-a-d.md` |
| `AUTH-REAL-READ` y verificación real de solo lectura en ambos buzones | CEO + E1 | PC3 |
| Decisión `DC-4` (valor de E1, doble trabajo) | CEO | Con las demos y el período real |
| Decisión escrita sobre concesiones restauradas | CEO + E1 | Antes de PC3 |
| Retirada de las copias reales del piloto | OPS/CEO | Procedimiento en `docs/e1/pc3-package.md` §4 |

O5-08 no se puede cerrar por el agente: las demos y PC3 exigen al CEO y la autorización de lectura real. La parte técnica está en `READY_FOR_CEO`; ninguna de estas filas se marca como cumplida sin firma.
