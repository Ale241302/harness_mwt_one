# Evidencia · W0.7 · línea base documental

Contrato: W0.7 · `2026-11-30` · Alcance: cinco Agent Notes activas de FaberLoom ya escritas, sin tocar producto ni notas archivadas. Nivel: `C1-E` para las puertas ejecutadas en esta máquina.

## 1 · Antes

`verify-md-wrap` marcaba 28 párrafos partidos en cinco archivos, todos bajo `.agents/notes/implemented/` y ninguno archivado:

```text
8  .agents/notes/implemented/process/2026-11-28-tablero-honest-data-and-shared-mail-reader.md
7  .agents/notes/implemented/architecture/2026-11-29-space-permission-and-catalog-actions.md
5  .agents/notes/implemented/architecture/2026-11-29-space-attention-todos.md
5  .agents/notes/implemented/architecture/2026-11-29-conversar-opens-new-session.md
3  .agents/notes/implemented/architecture/2026-11-28-pinned-fetch-lookup.md
```

`verify-agent-note-format` marcaba las mismas cinco notas: no empezaban con `# Agent Note:`, no tenían `Status: implemented`, usaban `## Contexto`/`## Decisión`/`## Consecuencias` y no tenían `## Alternatives considered`.

`doc-sync` completo terminó en `exit=1` después de 190,7 s. Además de las dos puertas anteriores, fallaron el build de documentación, `doc-typecheck` en dos READMEs, `doc graphs` y `cordis catalog` con 30 violaciones de type-link, y `translation pairing` en tres READMEs de paquetes.

## 2 · Qué se hizo

- Se llevaron las cinco notas al formato canónico: `# Agent Note: <título>`, `Status: implemented`, `## Problem`, `## Decision`, `## Consequences` y `## Alternatives considered`.
- Se unió cada párrafo a una sola línea física, incluidos los ítems de lista y los párrafos de varias líneas.
- Se registraron como alternativas el statu quo y la opción técnica que la propia nota descarta. No se inventó una alternativa que la nota no sostenga.
- No se tocó ninguna nota de `archived/`, ningún archivo de producto ni ningún fixture.
- Las cinco notas no tenían `.zh.md` ni `.i18n.yaml`, así que no hubo par bilingüe que re-grabar.

## 3 · Después

```text
verify-md-wrap: 2419 file(s) checked, no hard-wrapped prose paragraphs.
verify-agent-note-format: 574 Agent Note(s) checked, all conform to .agents/notes/README.md § The file format.
verify-agent-note-classification: 574 Agent Note(s) checked, structure consistent.
verify-archived-agent-notes: 1896 frozen artifact(s) checked across 6 kind(s).
```

## 4 · Control de contenido

`git diff --word-diff=plain` sobre las cinco notas muestra que los únicos segmentos retirados son los encabezados viejos y las líneas de fecha:

```text
Contexto
Decisión
Consecuencias
Fecha: 2026-11-28
Fecha: 2026-11-29
```

No se retiró ninguna palabra de contenido. Las inserciones son los encabezados canónicos y las secciones de alternativas.

## 5 · Puertas ajenas que siguen rojas

| Puerta | Qué falla | Dueño | Tratamiento |
|---|---|---|---|
| build de documentación | VitePress y fragmentos del sitio | Mantenimiento del sitio de documentación | Fuera de E1; carril propio |
| `doc-typecheck` | Bloques de `packages/faberloom/assignment/README.md` y `packages/mcp/mcp-codemode/README.md` | Dueños de esos README | Fuera de E1; marcar como `text` o corregir el ejemplo |
| `doc graphs` y `cordis catalog` | 30 violaciones de cobertura de type-link | Dueño del catálogo Typert/Cordis | Fuera de E1; regenerar o corregir el enlace |
| `translation pairing` | Tres pares de README de paquetes fuera de sincronía | Dueños de esos paquetes | Fuera de E1; traer el otro idioma y re-grabar con `--write` |

Estas puertas no se ocultan: se registran con dueño y quedan fuera del gate de E1. El gate documental de E1 exige `verify-md-wrap` y `verify-agent-note-format` verdes sobre todo el árbol, `verify-md-links` sobre lo tocado y `control.py`/`check4.py` cuando correspondan.

## 6 · Límites

- La evidencia demuestra las cinco notas y las puertas de notas; no demuestra el `doc-sync` completo.
- Las alternativas añadidas describen el statu quo y la opción que la nota ya descartaba; no sustituyen una investigación que la nota no hizo.
- Las notas siguen en español y sin par bilingüe, como estaban; el gate de formato no exige traducción y el de pairing no las marca.

## 7 · Repetir

```sh
corepack pnpm exec tsx scripts/verify-md-wrap.ts
corepack pnpm exec tsx scripts/verify-agent-note-format.ts
corepack pnpm run verify-agent-note-classification
corepack pnpm run verify-archived-agent-notes
git diff --word-diff=plain -- .agents/notes/implemented
```
