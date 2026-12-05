# Acta — E3 — Mesa que prioriza

- Entrega: E3.
- Olas: W3.1, W3.2, W3.3, W3.4, W3.5 y W3.6.
- Commit medido: `b6a66f39ceea00551967f8bd12448a20aa10d289`.
- Fecha: 2-dic-2026.
- Autor: sesión principal de FaberLoom, con los contratos `contracts/W3.1.md` a `W3.6.md`.
- Revisor: sesión Code Reviewer independiente, una por ola; todas empezaron en `NEEDS_WORK` y cerraron en `PASS` después de corregir.
- Aprobador de excepciones: CEO (Álvaro), reencuadre de W3.1 del 2-dic-2026.
- Aprobador del cierre: CEO (Álvaro), instrucción de cierre de E3.

## Qué se construyó

| Ola | Superficie | Cambio |
|---|---|---|
| W3.1 | `board`, `view`, `ui-faberloom` | Prioridad 1-10 calculada desde severidad, vencimiento y valor, con motivo, base y cobertura; ajuste humano separado y versionado; orden total por prioridad efectiva con declaración de orden incompleto; visita durable por dueño y empresa con tres listas y filtro por espacio. |
| W3.2 | `ui-faberloom`, `ui-layout` | Menú de tarjeta de 12 filas, menú de fila de correo de 8 con su nota D6, menú de espacio de 5; un solo botón «Vista» con popover de 420 px y siete vistas; barra lateral de 224 px plegable; cola de 60 en 60 sobre 2104; foco devuelto al disparador. |
| W3.3 | `access`, `view`, `ui-faberloom` | `FaberLoomSearch` autoriza sobre metadatos antes de materializar título, fragmento, conteo o reciente; `searchOpen` revalida y responde REVOKED; diálogo Ctrl+K de 760 px con cinco grupos, fila bloqueada con candado y motivo, y `Enter` que solo navega. |
| W3.4 | `notices`, `board`, `view`, `ui-faberloom` | 16 bandas de aviso con solo las acciones válidas, una rellena y la bloqueada con candado; «sí, mandalo» navega a Decidir y ningún camino envía; reasignación plana de 2 gestos, solo esa tarea y una vez por versión; «Conversar» revalida el espacio antes de reabrir. |
| W3.5 | `view`, `ui-faberloom` | P13 con seis zonas y seis variantes; etapas derivadas del registro de eventos; pieza, desglose 320/200/120 con su fuente y decisión desde `buildApprovalPreview`; Decidir fijo y aprobar en un gesto. |
| W3.6 | `board`, `view`, `ui-faberloom` | F05 recordatorio con versión, F09 revisión conjunta sin «Aprobar todo», F18 lote con resultado por fila, F27 crear una vez; F07, F26 y N1 firmadas como dependencia con dueño y ola. |

## Comandos ejecutados

```text
corepack pnpm exec vitest run packages/client/ui-faberloom/tests packages/client/ui-layout/tests packages/faberloom/view/tests packages/faberloom/board/tests packages/faberloom/access/tests
→ 1733 pruebas: 1729 pasan, 1 falla previa (effect-census), 3 omitidas

corepack pnpm exec tsc -b tsconfig.client.json
→ exit 0

corepack pnpm exec tsc -b tsconfig.host.json
→ exit 0

corepack pnpm run build:lib:host
→ exit 0

python scripts/faberloom-daily/control.py --registro scripts/faberloom-daily/requirements.e3.json --digest scripts/faberloom-daily/requirements.e3.digest --inventario docs/scratch/faberloom-daily-work/evidence/W3/aplicabilidad.md
→ control: inventario íntegro (CA-01, CA-02, CA-08)

corepack pnpm exec tsx scripts/faberloom-daily/check-v22.ts --closure evidence/W3/closure-W3.x.json
→ registro v2.2 E3: OK · acta v2.2: OK (las seis)
```

El único rojo es `packages/faberloom/access/tests/effect-census.spec.ts`, que falla en HEAD antes de E3: `connections/src/index.ts` contiene `faberloomAccess` y ni ese archivo ni su prueba cambian en esta entrega. Dueño del censo: `faberloom-security`.

## Registro v2.2 y compuertas

E3 tiene registro propio con 53 requisitos: **32 demostrados** y **21 no comprobados** con dueño y ola de cierre escritos.

- Los 21 no comprobados se reparten así: M02-M19 movidos por el reencuadre de W3.1 (15), CA-14 (cierra en E5), CA-30 (E7), CA-34 (E6) y F07, F26 y N1 (E6, E7 y E5).
- Los dos requisitos que el acta original no tenía: **CA-06** (aviso de falla → rutina en pausa con Reactivar) y **F08** («Archivados» construida, lista y reabre). Ambos son `demostrada` con prueba en `registration.client.spec.tsx`.
- La ola de cierre de los seis restos vive en el registro, no solo en la prosa; `control.py` valida que una fila `no-comprobada` no nombre una prueba inexistente.
- El digest está en `requirements.e3.digest`; las seis actas están en `evidence/W3/closure-W3.x.json`, todas con el mismo commit medido.
- `control.py` exige que cada no comprobado figure en `evidence/W3/aplicabilidad.md`; lo hace.

## Revisión independiente

| Ola | Rondas | Resultado |
|---|---|---|
| W3.1 | 2 | NEEDS_WORK (teclado del motivo, orden incompleto, tabla M02-M19) → PASS |
| W3.2 | 3 | NEEDS_WORK (encabezado del hilo, barra de 280, foco, 12/13 filas, Tab del menú v3) → PASS |
| W3.3 | 1 | PASS |
| W3.4 | 2 | NEEDS_WORK (Conversar sin revalidar) → PASS |
| W3.5 | 2 | NEEDS_WORK (aprobar en dos clics) → PASS |
| W3.6 | 2 | NEEDS_WORK (versión vieja en el segundo guardado) → PASS |

## Evidencia visual

En `evidence/W3/captures/`, 39 capturas: Mesa 1440 claro/oscuro, 1024, 390, zoom 200 %, menú, última visita, foco y popover de Vista; caso P13 en 1440 claro/oscuro, 1024, 390, cadena, Historial y Dibujo; Ctrl+K claro/oscuro; avisos claro/oscuro; menú de correo y de espacio; y las cuatro superficies de W3.6 con sus estados. Consola del navegador: cero errores en todas.

## Limitaciones

- Las capturas son del arnés de componentes sobre tokens Faro, no de la app ensamblada con un tablero real.
- La visita en modo `on` remoto es por proceso hasta que el tablero central exponga la fila.
- Las otras cinco variantes de pieza de P13 y la certeza real no tienen productor de contenido; se prueban por discriminante y hueco declarado.
- F07, F26 y N1 no se dibujan: son dependencias firmadas de E6, E7 y E5.
- `verify-client-ui-i18n` sigue rojo por copy anterior en `panels.tsx`, ajeno a E3.
- El catálogo Cordis no se regeneró; `cordis_inspect` no lista los remotes nuevos.
- No se corrieron cobertura por archivo, contraste medido ni la aprobación visual de Astra.

## Revisión del 5-dic-2026

- Se construyó «Archivados» (F08) y se cerraron CA-06 y el tramo E3 de CA-34; el detalle está en `MESA_FIX.md`, undécima iteración.
- El registro pasó a 53 requisitos: 32 demostrados y 21 no comprobados. Cada no comprobado declara su ola de cierre en el registro y el inventario dejó de sobre-reportar pendientes.
- `control.py` rechaza una prueba declarada inexistente también en `no-comprobada`; CA-06 y F08 entraron al conjunto exigido de E3.
- Sigue abierto: Astra y la aprobación visual del CEO, los 21 requisitos que viajan a E4–E7 con su dueño, y la medición formal del presupuesto de clics.

## Retroceso

`git revert 0d844808d8a298724940975b584128affe6491d1`. No hay migración de datos ni despliegue; las olas solo agregan campos opcionales y tablas nuevas en dominios de FaberLoom.
