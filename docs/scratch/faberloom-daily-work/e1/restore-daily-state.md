# O5-07A — Restauración segura del estado diario

- Contrato: C-FL-04 · Ola O5 · Etapa E1
- Estado: **entregado en laboratorio**: el plan de restauración, el inventario/retirada de copias y su prueba están en el repositorio; la retirada de las copias reales queda en OPS/CEO
- Depende de: O3-06 (custodia) y O5-06B (ninguna ruta activa lecciones sola)

## 1. Qué hace el plan

`planDailyRestore(payload)` en `packages/faberloom/backup/src/restore-plan.ts` recibe el payload verificado de una copia y devuelve:

1. Un payload nuevo, sin mutar el original.
2. Un plan con cada campo cambiado, su valor anterior, el nuevo y el motivo.
3. Contadores separados y el modo en que debe quedar el producto.

| Estado en la copia | Estado restaurado | Motivo |
|---|---|---|
| Rutina `active` | `paused` | `ROUTINES_PAUSED` |
| Ejecución `running` o `waiting` | `needs_review`, sin espera ni fecha límite | `EXECUTIONS_DETACHED` |
| Lección `active` | `candidate` | `TEACHINGS_REQUIRE_APPROVAL` |
| Regla de asignación sin revocar | Se conserva con `revokedAt` en el instante del restore | `RULES_REQUIRE_APPROVAL` |
| Contraseña de conexión en la copia | Se redacta a `null`; el dueño la reingresa | `CONNECTION_SECRETS_REQUIRE_REENTRY` |
| Concesión no revocada | Se conserva y se inventaría | `ACCESS_RESTORED` |
| Dominio `faberloom_backup` en el payload | Se retira | `COPIES_NOT_REPLICATED` |

`restoreBackup(ownerId, id)` aplica ese plan siempre antes de escribir; no hay una opción para restaurar lecciones activas sin aprobación. El resultado lleva `plan` con `degraded`, `mode: 'read-only-until-review'`, `review`, `changes` y `counts`. `dryRun` devuelve el mismo plan sin tocar el medio.

## 2. Qué conserva

Historia de versiones, pasos y evidencia de las ejecuciones, concesiones para inventario, textos y versiones de las lecciones, y los registros de rendimiento. Lo que no se conserva es la *efectividad*: nada arranca solo al restaurar.

## 3. Evidencia ejecutada

```
vitest backup                                               18 pruebas, 4 archivos
vitest --config vitest.e2e.config.ts backup/tests/restore-daily-e2e  3 pruebas
tsc -b backup                                               exit 0
```

| Prueba | Qué demuestra |
|---|---|
| `restore-daily-state.spec.ts` plan puro | Pausa rutinas, desengancha ejecuciones, propone lecciones, suspende reglas y retira el dominio de copias |
| `restore-daily-state.spec.ts` original intacto | El plan no muta el payload capturado |
| `restore-daily-state.spec.ts` restauración real | Una lección activa vuelve como propuesta y conserva su texto |
| `restore-daily-state.spec.ts` dry run | Informa el plan y no escribe |
| `backup-secrets.spec.ts` dominio MCP | Un servidor guardado en `faberloom_mcp_registry.servers` se captura y se restaura, y sigue deshabilitado |
| `backup-secrets.spec.ts` secreto | El payload no contiene la contraseña, el digest es estable entre dos capturas y la conexión restaurada queda con `hasSecret: false` |
| `backup-secrets.spec.ts` copia anterior | Una copia con secreto en claro se redacta al restaurar y el plan lo informa |
| `restore-daily-e2e.e2e.ts` estado diario | Copia, pérdida y restore de rutinas, ejecuciones, lección, activación, regla, cursor y filas de telemetría, sin reactivar ni enviar |
| `restore-daily-e2e.e2e.ts` telemetría | Una fila por ejecución tras el restore, un segundo restore y un reinicio |
| `audit-faberloom-copies.spec.ts` | Inventario, acceso desconocido, paro de réplica, retirada por secretos o retención, y negativa a aplicar sobre copias reales |

## 4. Lo que falta para cerrar O5-07A

- La retirada de las copias reales del piloto, que ejecuta OPS/CEO con el procedimiento de `docs/e1/pc3-package.md` §4.
- La decisión escrita sobre qué concesiones restauradas requieren re-aprobación del dueño. Hoy el restore las conserva para inventario y no las reactiva ni las revoca por sí solo.
- Las conversaciones (registros de sesión del harness) no forman parte del payload; esa continuidad pertenece a la capa de sesiones.

No se presenta como cerrado.
