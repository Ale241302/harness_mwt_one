# T14 · progreso del merge real (2026-11-23)

- Rama `t14/merge-39163dd-20261123`, creada desde `main` `a92cf48701`, **sin commits**.
- Merge `--no-ff --no-commit` de `39163dd30f703a79079e2d2446545cff3c453738`, base `0d1f50007f`.
- Reiniciado limpio con `git merge --abort` tras un intento previo inválido (ver §4).
- `main` intacta. Sin push, sin despliegue. Candidato anterior a salvo en el stash
  `t14-candidate-dirty-20261123` y en `wip/t14-draft-agent`.

## 1. Recuento

| Clase | Archivos |
|---|---|
| Conflictos iniciales del merge | **886** |
| `UU` (ambos modificaron) | 808 |
| `UD` (el objetivo borró, el producto modificó) | 67 |
| `DU` (el producto borró, el objetivo modificó) | 10 |
| `AA`/`AU`/`UA`/`DD` | 0 |
| Binarios en conflicto | 0 |

3-way por contenido (`git merge-file -p ours base theirs` sobre las etapas del índice, para
cada `UU`):

| Resultado | Archivos |
|---|---|
| Fusionado sin marcador | **1** |
| Sigue con marcador | 808 |

El 3-way por contenido apenas aporta sobre el merge de git: git ya aplicó exactamente ese
algoritmo. El trabajo real son los 808.

## 2. Resuelto en esta iteración

| Regla | Archivos |
|---|---|
| `package.json` cuyo **único** cambio propio era la línea `version` → se toma el archivo del objetivo | **260** |

Justificación: el objetivo volvió a versionar todo el árbol (`0.2.2-rc.3`); el producto solo
había hecho su propio bump global (`0.1.8-alpha.1`). Ninguna capacidad depende del número
de versión y las dependencias internas son `workspace:*`. La regla se aplicó por archivo y
de forma verificable: se rechazaron 10 `package.json` donde el delta propio no era
únicamente la versión.

### Ronda 2026-11-23 (segunda)

Conflictos: **223 → 157**. Resuelto y preparado en el índice:

| Área | Archivos | Decisión |
|---|---|---|
| `packages/core` | — | ya estaba cerrado antes de esta ronda |
| `packages/client/ui-theme` | 12 | paletas del producto + grupo de fuentes del objetivo |
| `packages/client/locale` | 10 | 8 idiomas y puente nativo del objetivo; `LanguageRow` queda borrado (su superficie es la sección Idioma de ui-theme) |
| `packages/client/ui-primitives` | 10 | `Menu`/`Tooltip`/`ImageLightbox` del objetivo, conservando `SecretInput`, `LocaleFlag`, `FaberLoomMark` y los iconos FaberLoom; el lightbox mantiene el control de descarga |
| `packages/client/ui-sidebar-documentpreview` | 29 | versión del objetivo completa (`document/` + `PreviewFrame` + navegador de archivos) |
| `apps/web` raíz y `public` | 5 | marca Faberloom del producto; iconos PWA y `exclude` de e2e de ambos lados |

Detalles que no son obvios:

- `ui-theme`: se conserva la paleta del producto (`AppearanceRow` con familias claro/oscuro)
  y se adopta `FontSettingsGroup` (tamaños por rol + familias) más el sprite de iconos del
  objetivo. `LanguageSection` (Idioma) sigue en ui-theme; el paquete `locale` ya no registra
  su propia fila.
- `ui-theme/src/client/styles.ts` pasa a importar las hojas como recursos del bundle
  (mecanismo del objetivo) y publica `--dsh-hairline-width` según DPR; se conservan
  `fonts.css` y `app-type-scale.css` del producto.
- `locale`: `apply` es asíncrona y espera el puente `__DSH_LOCALE__`; `es` conserva la
  redacción del producto y se le añaden las claves nuevas del objetivo.
- `apps/web/index.html` apuntaba a `faberloom_appicon180.png`, que no existe: ahora usa
  `faberloom_appicon512.png` para el icono de iOS.

Nada compilado ni probado en esta ronda: el árbol sigue con marcadores.

## 3. Pendiente

**157 conflictos** tras la ronda del 2026-11-23 (eran 886 iniciales y 626 al empezar la
ronda). Por área:

| Área | Conflictos |
|---|---|
| `apps/web/tests` (e2e + fixtures `expected/**`) | 33 |
| `packages/llm/llm-deepseek` | 17 |
| `packages/api/session-controller` | 17 |
| `packages/client/ui-conversation` | 15 |
| `packages/client/ui-sidebar-files` | 14 |
| `packages/client/ui-sidebar` | 12 |
| `packages/client/ui-layout` | 10 |
| `packages/llm/llm` | 8 |
| `scripts` | 8 |
| `packages/api/workspace-files` | 7 |
| `packages/client/ui-chat` | 5 |
| `packages/client/ui-sidebar-terminal` | 4 |
| `packages/host/directory-picker-native` | 3 |
| `packages/client/ui-sidebar-right` | 3 |
| `packages/host/directory-picker` | 1 |

Los fixtures `apps/web/tests/expected/**` no se resuelven a mano: se toma la versión del
objetivo y se re-graban en una pasada `DSH_SNAPSHOT=refresh` después de que el árbol compile,
porque el resultado depende del cliente ya fusionado.

Orden de resolución acordado: `apps/web/tests` (código: `scaffold.ts`, `support.ts`) →
`ui-conversation`/`layout`/`chat`/`sidebar*` (59) → `api/session-controller`/`workspace-files`
(24) + `llm` (25) → `host` (4) → `scripts` (8) → fixtures de e2e.

Los casos especiales que exigen decisión propia y no pueden quedar como deuda:
- `UD` de `packages/preset/agent-presets/**` (9): el objetivo renombró el paquete a
  `agent-preset-registry`; hay además un `CONFLICT (file location)` sobre
  `tests/faberloom-preset.spec.ts` que debe moverse al paquete nuevo, no perderse.
- `UD` de `packages/llm/llm-deepseek/src/protocols/**` y `src/common/models.ts` (6): el
  producto los modificó y el objetivo los eliminó; decidir si el producto los importa.
- `UD` de `scripts/test-invariants.ts`, `snapshots/session/*.expected.*` (10).
- `DU` de `packages/client/ui-settings-models/src/client/welcome-*` y
  `ui-deliverables/ProducedFiles.*` (10): el producto retiró esas superficies.

## 4. Historial que no debe repetirse

Antes de este reinicio se intentó cerrar el merge con `git checkout --ours` masivo
(849 archivos) para dejar un commit de punto de control. Se revirtió con
`git merge --abort`; nada de eso está en el árbol ni en el historial. La auditoría queda en
`docs/t14/merge-ours-audit.md` solo como registro.

## 5. Compilación y pruebas

**Ninguna ejecutada.** Con 626 conflictos el árbol no compila y cualquier medición sería
falsa. `docs/t14/merge-conflicts.md` conserva el mapa por área del primer recuento.

## 6. Siguiente paso exacto

1. `packages/core` primero, con las recetas ya establecidas:
   `agent.ts` conserva `credentialRef` sobre la forma nueva del objetivo
   (`persisted`/`controls`/`selection`); `known-event-types.ts` se regenera con
   `pnpm run gen-persistence-catalog`; `gen-tool-catalog.spec.ts` se corrige ejecutando su
   prueba, no a mano.
2. Seguir el orden de §3, resolviendo por hunks. Un `--ours` por archivo solo con una línea
   de justificación y solo si el archivo es puramente propio.
3. Al quedar sin marcadores: `corepack pnpm install`, `tsc -b tsconfig.host.json`,
   `tsc -b tsconfig.client.json`, `pnpm run build`, suites focalizadas y los dos e2e.
4. Regenerar (nunca a mano): catálogos de persistencia y de herramientas, `README.i18n.yaml`,
   `docs/config-catalog*`, `module-graph*`, `capability-seams*`, `tool-catalog*`.

T14 no está cerrado. Revisión independiente en `NEEDS_WORK`.

## 3bis. Triaje P/N de los 626 conflictos

| Clase | Total | UU/AA/UA | UD | DU |
|---|---|---|---|---|
| **P · superficie del producto** | **241** | 227 | 11 | 3 |
| **N · no producto** | **385** | 325 | 55 | 5 |
| Total | 626 | 552 | 66 | 8 |

Nota: packages/faberloom/**, packages/client/ui-faberloom/**, skills-catalog/,
skills-shared/ y gents-shared/ **no aparecen** en la tabla porque entraron sin
conflicto (el objetivo no los toca). Ya están recuperados.

### Clase P por área (241)

| Área | Conflictos |
|---|---|
| packages/core | 9 |
| packages/client/ui-theme | 15 |
| packages/client/locale | 13 |
| packages/client/ui-primitives | 13 |
| ui-conversation / ui-layout / ui-chat / ui-sidebar* | 92 |
| packages/api/session-controller + workspace-files | 24 |
| packages/llm/llm + llm-deepseek | 25 (6 UD de protocolos que el objetivo eliminó) |
| packages/host/directory-picker* | 4 |
| pps/web | 38 (4 UD, 1 DU) |
| scripts / raíz | 8 (1 UD: 	est-invariants.ts) |

### Clase N por área (385)

| Área | Conflictos |
|---|---|
| snapshots/** de casos que el objetivo ya no tiene | 76 (8 UD) |
| Otros packages/** (experimental, desktop-*, liveshare, cua, sdk, storage, ...) | 213 (37 UD, 5 DU) |
| pps/desktop, pps/cli, etc. | 41 (10 UD) |
| docs/**, .agents/notes/** | 48 |
| Raíz (pnpm-lock, 	sconfig, itest.config, .gitignore, ...) | 7 |

### Reglas acordadas

- **P**: comportamiento del producto + estructura del objetivo, hunk a hunk. Nada de
  --ours en bloque.
- **N**: si el archivo no lo importa el producto (gate de actualización o g de imports),
  se toma la versión del objetivo y se registra «retirado: no es superficie del producto».
- **UD en P**: restaurar y adaptar. **UD en N**: aceptar el borrado y registrarlo.
- **DU en P**: recuperar la versión del objetivo. **DU en N**: mantener el borrado del
  producto y registrarlo.
- El gate de actualización es el árbitro final: un símbolo del producto que falte se
  reañade o se adapta; nunca se borra para compilar.

Listas completas: `%TEMP%\opencode\t14\triage-P.txt` y `triage-N.txt`.
