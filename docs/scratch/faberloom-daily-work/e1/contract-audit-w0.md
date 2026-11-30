# Auditoría de contratos · Fase 0 (W0.1 a W0.7)

- Revisión: `855068aaf65c3275e8b9054717ce86a4ba9efa30`
- Alcance: las siete olas de preparación del plan `PLAN_OLAS_v1.md`, contrastadas con `.opencode/opencode.jsonc`, `.opencode/README.md`, `scripts/faberloom-daily/requirements.json` y el código.
- Nivel: C1-L (lectura de configuración y de registro; no se ejecutó ningún agente).
- Estado: IN_PROGRESS. La auditoría está escrita; falta revisión independiente.
- Gate y aprobación: NINGUNA. Todo cambio de permisos lo firma el CEO fuera del loop.
- Autor / Revisor / Veredicto: `faberloom-evidence` / pendiente / NEEDS_WORK por defecto.
- Fixture: `.opencode/opencode.jsonc` leído y parseado; sin secretos.

## 1 · Qué se verificó

Tres cosas distintas, que el plan mezcla en una tabla:

1. **Completitud del contrato.** Que cada ola tenga los 13 campos: entrega, objetivo, depende de, superficies, agente, skills, trabajo, pruebas, casos, evidencia, aprueba si, no cierra si, retroceso.
2. **Ejecutabilidad.** Que el agente citado exista, que sus skills estén en su allowlist y que las rutas que debe escribir estén en su permiso de `edit`.
3. **Trazabilidad.** Que los IDs de caso citados existan en un registro que el arnés pueda leer.

Completitud y ejecutabilidad no son lo mismo. Una ola puede estar perfectamente escrita y no poder ejecutarse.

## 2 · Completitud estructural

| Ola | Campos | Depende de | Evidencia declarada | Veredicto de forma |
|---|---|---|---|---|
| W0.1 | 13/13 | — | `e1/inventory-v22.md`, `baseline-v22.json` | Completa |
| W0.2 | 13/13 | — | `docs/scratch/faberloom-v2.2/DISENO_NATIVO.md` | Completa |
| W0.3 | 13/13 | W0.1 | Salida de 8 mutaciones, job de CI, deuda con dueño | Completa |
| W0.4 | 13/13 | W0.3 | `run.json`, `/healthz`, `RELEASES.tsv` | Completa |
| W0.5 | 13/13 | W0.2 | `CIERRE_RONDAS_capas_v07.md` | Completa |
| W0.6 | 13/13 | W0.1 | `evidence/W0.6/typert-prepush.md` | Completa |
| W0.7 | 13/13 | W0.1 | `evidence/W0.7/doc-baseline.md` | Completa |

**No falta ningún campo.** El grafo de dependencias no tiene ciclos: W0.1 y W0.2 son raíces; W0.3 cuelga de W0.1; W0.4 de W0.3; W0.5 de W0.2; W0.6 y W0.7 de W0.1.

## 3 · Matriz de ejecutabilidad

Fuente de verdad: `.opencode/opencode.jsonc`. Cada agente tiene `edit` con `*` denegado y una lista cerrada de rutas permitidas, y `skill` con `*` denegado y una lista cerrada de skills. Además, a nivel global: `subagent: deny`, `external_directory` solo para `FaberLoom_tarea_2026-11-16/*` y `DESIGN_MESA.md`, y `shell` denegado para `docker`, `ssh`, `scp`, `rsync`, `curl`, `wget`, `sudo`, `rm`, `git push`.

| Ola | Agente citado | Existe | Skills citadas que **no** puede cargar | Rutas citadas que **no** puede escribir | Veredicto |
|---|---|---|---|---|---|
| W0.1 | `faberloom-evidence` + `faberloom-architect` | Sí | `planning-and-task-breakdown` (ninguno de los dos) | Ninguna | **EJECUTABLE** con una skill menos |
| W0.2 | `UX Architect` + `UI Designer` (roles de harness), `faberloom-ui` consultado | Parcial | `ui-ux-pro-max`, `design-taste-frontend`, `impeccable`, `design-system`, `antislop-copywriting` | `docs/scratch/faberloom-v2.2/**`: `faberloom-ui` solo escribe `docs/scratch/faberloom-daily-work/**` | **BLOQUEADA** hasta el alta de `faberloom-design` |
| W0.3 | `faberloom-qa` + `faberloom-evidence` | Sí | `eval-harness` (solo `learning`), `verification-loop` (solo `reviewer`), `ci-cd-and-automation` (ninguno) | `scripts/faberloom-daily/check-plan.ts`, `scripts/run-gates.ts`, `package.json`, `.github/workflows` | **BLOQUEADA**: `qa` solo escribe `scripts/**/*.spec.ts` |
| W0.4 | `faberloom-release` | Sí | `shipping-and-launch` | `scripts/push-to-vps.ps1` | **BLOQUEADA en el ensayo**: `docker`, `ssh` y `curl` están denegados |
| W0.5 | `faberloom-architect` + `UX Architect` | Parcial | `planning-and-task-breakdown`, `source-driven-development` (no está en `architect`) | `05_capas_v3/` y `06_pantallas_v3/`: están fuera del repo y `external_directory` no los incluye | **BLOQUEADA** por directorio externo |
| W0.6 | `faberloom-release` + `faberloom-qa` | Sí | `dsh-pre-push-checks`, `verification-loop`, `ci-cd-and-automation` | `lefthook.yml`, `.agents/skills/**` | **HECHA FUERA DEL LOOP**; el contrato no es ejecutable |
| W0.7 | `faberloom-docs` + `faberloom-reviewer` | Sí | `verification-loop` (solo `reviewer`) | `.agents/notes/implemented/**`: `docs` solo escribe `docs/**` | **HECHA FUERA DEL LOOP**; el contrato no es ejecutable |

### El detalle que cambia el diagnóstico

- **`subagent: deny` global.** W0.2 pide «`UX Architect` + `UI Designer`». Ningún agente de FaberLoom puede lanzar subagentes. Los roles de diseño solo se alcanzan desde la sesión principal, no desde el loop.
- **`faberloom-qa` no escribe código de arnés.** Su allowlist es `packages/**/tests/**`, `apps/**/tests/**`, `scripts/**/*.spec.ts`, `scripts/**/*.test.mjs`, `deploy/faberloom-lab/**` y `docs/scratch/faberloom-daily-work/**`. W0.3 le pide `check-plan.ts` y `check-closure.ts`.
- **`faberloom-release` tampoco.** Su allowlist es `deploy/**`, `scripts/backup-*.sh`, `scripts/restore-*.sh`, `scripts/deploy-vps.sh`, `scripts/update-harness.sh`, `Dockerfile`, `docker-compose*.yml` y `docs/scratch/faberloom-daily-work/**`. **No incluye `scripts/faberloom-daily/**`**, aunque el README y el plan §3.1 dicen que sí.
- **`faberloom-docs` puede escribir `scripts/faberloom-daily/*.json`.** Es la única vía permitida para `requirements.v22.json`. No puede escribir el `.ts` que lo consume.

## 4 · Trazabilidad de casos

El registro vigente es `scripts/faberloom-daily/requirements.json`, revisión `0b01ca39`, con olas `O0` a `O11`. **Ningún ID de la v2.2 existe ahí**: se comprobó `A04`, `A14`, `A15`, `T01`, `T02`, `Q04`, `Q06`, `Q07`, `CA-01`, `CA-09`, `CA-10`, `M01`, `M04` y `M11`, y los catorce dan ausente.

Consecuencia directa: **W0.3 no es un formalismo, es la puerta de E1.** Hasta que exista `requirements.v22.json`, `check-closure.ts` no puede verificar ningún cierre de E1 y los «Casos» de W0.1 son declarativos. El plan ya ordena W1.1 después de W0.3; esta medición confirma por qué.

## 5 · Inconsistencias internas del plan

| # | Dónde | Qué dice | Qué pasa | Efecto |
|---|---|---|---|---|
| I-1 | §3.1 y `.opencode/README.md` | §3.1 dice «scripts» a secas y el README dice `scripts/faberloom-daily/**` | El JSONC no permite `scripts/faberloom-daily/**` | W0.3 no tiene dueño real |
| I-2 | W0.3 vs W0.7 | W0.3 registra `verify-md-wrap` rojo en notas de `.agents` | W0.7 lo deja verde (0 violaciones) | Si W0.3 corre después de W0.7, registra una deuda ya cerrada |
| I-3 | W0.2 | Agente `UX Architect` + `UI Designer` | `subagent: deny` | El rol de diseño no se alcanza desde el loop |
| I-4 | W0.5 | Superficies `05_capas_v3/` y `06_pantallas_v3/` | Fuera del repo y sin autorización de directorio | La ola no puede escribir su evidencia en su fuente |

Ninguna es una decisión de producto. Las cuatro son de contrato o de configuración.

## 6 · Lo que ya está hecho

| Ola | Estado real | Prueba |
|---|---|---|
| W0.6 | Ejecutada | `lefthook.yml:59` corre `corepack pnpm run typecheck`; evidencia en `evidence/W0.6/typert-prepush.md` |
| W0.7 | Ejecutada | `verify-md-wrap` 0 en 2.420 archivos; 574 notas conformes; evidencia en `evidence/W0.7/doc-baseline.md` |
| W0.1 | Ejecutada en esta sesión | `e1/inventory-v22.md` y `e1/baseline-v22.json` |

Las tres esperan lo mismo: **revisión independiente**. El autor no firma su propio trabajo.

## 7 · Veredicto por ola

| Ola | Se puede ejecutar hoy | Qué falta |
|---|---|---|
| W0.1 | Sí | Revisión independiente |
| W0.2 | No | Alta de `faberloom-design` (decisión del CEO) o autorización para que `faberloom-docs` escriba con revisión de diseño externa |
| W0.3 | No | Dueño con permiso sobre `scripts/faberloom-daily/**`, `package.json` y `.github/workflows`; skills `eval-harness`, `verification-loop`, `ci-cd-and-automation` |
| W0.4 | Parcial | El guion se escribe; el ensayo con `docker`/`ssh` lo corre una persona o requiere permiso explícito |
| W0.5 | No | Autorización de `external_directory` para el paquete fuente |
| W0.6 | Hecha | Revisión independiente |
| W0.7 | Hecha | Revisión independiente |

## 8 · Propuesta de corrección (no aplicada)

Ningún agente puede editar `.opencode`: está denegado para todos y el plan prohíbe la autoampliación. Por eso esto es una propuesta para el CEO, con el diff exacto y el motivo.

| Cambio propuesto | A quién | Por qué | Riesgo |
|---|---|---|---|
| `edit`: `scripts/faberloom-daily/**` | `faberloom-release` | W0.3 y el arnés no tienen dueño | Bajo: son scripts de verificación, no producto |
| `edit`: `.github/workflows/**` | `faberloom-release` | W0.3 pide el job de CI | Medio: un workflow puede publicar; se limita a `ci.yml` |
| `skill`: `eval-harness`, `verification-loop`, `ci-cd-and-automation`, `shipping-and-launch`, `dsh-pre-push-checks` | `faberloom-release` | Las olas 0.3, 0.4 y 0.6 las citan | Bajo |
| `edit`: `.agents/notes/**` | `faberloom-docs` | W0.7 escribe notas canónicas | Bajo |
| `external_directory`: `FaberLoom_implementacion_v2.2_2026-11-29/*` (solo lectura) | `faberloom-architect` | W0.5 lee y corrige capas y briefs | Medio: el paquete tiene datos reales; se autoriza lectura, no escritura |
| Alta de `faberloom-design` con `docs/scratch/faberloom-v2.2/**` y las skills de diseño | nuevo rol | W0.2 y todas las olas de UI | Medio: un rol nuevo amplía superficie; se limita a documentación |

**Alternativa sin tocar permisos.** Declarar la Fase 0 como **trabajo fuera del loop**: la ejecuta la sesión principal con revisión humana, y el loop de agentes empieza en W1.1, cuando ya existe `requirements.v22.json`. Es la opción con menos superficie de riesgo y la que menos retrasa E1.

## 9 · Limitaciones

- No se ejecutó ningún agente: la matriz se leyó de la configuración, no de una corrida. Un `allow` leído no prueba que la herramienta exista en runtime.
- No se verificó que las skills externas (`ui-ux-pro-max`, `impeccable`, `eval-harness`, etc.) estén instaladas en el entorno; solo se verificó que el agente tenga permiso para pedirlas.
- No se auditó E1 a E7. Solo Fase 0.
- No se propone bajar ningún control: la propuesta del §8 agrega permisos acotados, no quita denegaciones.
