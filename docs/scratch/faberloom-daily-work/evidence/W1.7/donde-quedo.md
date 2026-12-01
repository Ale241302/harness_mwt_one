# Evidencia — W1.7 — «¿Dónde quedó?»

- Ola: W1.7 — E1
- Contrato: `contracts/W1.7.md`
- Estado: **CLOSED**.

## 1 — Qué cambió

1. **Inventario de controles de E1.** `view/src/donde-quedo.ts` publica once filas tipadas (W1.1 a W1.7) con control, antes, ahora, qué pasó y ancla. W1.3 incluye sus tres puertas: `Convertir`, `Automático` y `Compartir`. `dondeQuedoProblems` rechaza ids repetidos, celdas vacías, anclas desconocidas, etiquetas vacías y una pausa de flujo ausente o no anclada en Rutinas; `assertDondeQuedo` corre al cargar el módulo y lanza con el detalle, así que una fila incompleta no se publica. El arreglo, cada fila y cada ancla se congelan.
2. **Remoto de lectura.** `boardWhereItWent` devuelve el inventario; no ejecuta comandos, no recibe identidad y no lleva datos de trabajo.
3. **Entrada en Configurar.** El tablero del Space muestra la tarjeta «¿Dónde quedó?» como primera tarjeta de `#ajustes` y abre una tabla con las filas; cada ancla abre Mesa, Rutinas, la lista de Spaces, `#ajustes` o `#permisos`, y cierra la tabla. Una lectura fallida o rechazada muestra un error con «Reintentar».
4. **Pausa de un flujo.** La fila `w1.7-pausar-flujo` declara que el flujo conserva su propia pausa, que su ancla abre Rutinas y que unificar la pausa del flujo con la de su rutina sigue pendiente. El validador exige la ancla en Rutinas y la evidencia no afirma la unión.
5. **Contrato del paquete y nota de arquitectura.** `packages/faberloom/view/README.md` y `README.zh.md` describen el remoto; la Agent Note `2026-12-01-faberloom-where-it-went.md` registra la decisión.

## 2 — Corridas

Foco de la ola:

```text
corepack pnpm exec vitest run \
  packages/faberloom/view/tests/donde-quedo-e1.spec.ts \
  packages/client/ui-faberloom/tests/registration.client.spec.tsx

Test Files  2 passed (2)
Tests       180 passed (180)
```

- `donde-quedo-e1.spec.ts`: 11 pruebas.
- `registration.client.spec.tsx`: 169 pruebas (regresión de la superficie; la entrada nueva no rompe el Space).

Cobertura por archivo de las cuatro métricas:

```text
corepack pnpm exec vitest run packages/faberloom/view/tests/donde-quedo-e1.spec.ts \
  --coverage.enabled \
  --coverage.include=packages/faberloom/view/src/donde-quedo.ts \
  --coverage.reporter=json-summary --coverage.reportsDirectory=.covtest

donde-quedo.ts: lines 20/20, statements 28/28, functions 4/4, branches 14/14 (100 %)
```

Regresión de vista y cliente: la corrida tranquila de referencia fue 74 archivos y 802 pruebas pasadas con 3 omitidas; el total varía entre corridas por dos pruebas de la Mesa que no tocan esta ola y que pasan solas. La cifra reproducida por los dos revisores fue 802–803 pasadas.

- `tsc -b` de view y client en 0; `pnpm run typecheck` en 0.

## 3 — Cómo se prueba

- Inventario completo: ids únicos, control/antes/ahora/qué pasó no vacíos, ancla conocida y etiqueta.
- Cobertura por ola: W1.1, W1.2, W1.3, W1.4a, W1.4b, W1.5, W1.6 y W1.7.
- Puertas de W1.3: los ids `w1.3-convertir`, `w1.3-automatico` y `w1.3-compartir` están presentes; «Automático» ancla en `permissions`, donde viven los niveles de autonomía.
- Anclas: solo `settings`, `permissions`, `spaces`, `routines` y `board`.
- Pausa del flujo: ancla `routines`, texto que declara la unificación pendiente y explicación que dice que todavía no son la misma.
- Ninguna fila sin destino: toda fila tiene etiqueta y explicación.
- El remoto devuelve exactamente el mismo inventario.

## 4 — Control negativo

Cada línea corresponde a una prueba que ejecuta el rechazo:

- Una fila con «Ahora» vacío devuelve problemas.
- Una fila repetida devuelve problemas.
- Un `anchor.kind` fuera de la lista (`mesa`) devuelve problemas.
- Una etiqueta de ancla vacía devuelve problemas.
- La fila de pausa ausente devuelve `missing w1.7-pausar-flujo`.
- La fila de pausa con ancla `board` devuelve `w1.7-pausar-flujo: its anchor must open the routine`.
- `assertDondeQuedo` lanza con el mensaje `E1 where-it-went inventory is incomplete: …`.

## 5 — Límites firmados

- `control.py` no existe en este repositorio; el control equivalente es Vitest, la cobertura por archivo y `tsc`.
- Los textos de las filas viajan en español como contenido del producto; la cáscara (título, columnas, botones) usa los diccionarios es/en/zh.
- Las anclas abren paneles o secciones, no un registro concreto: la tabla es histórica y no conoce un id de trabajo.
- La pausa de un flujo y la de su rutina siguen siendo dos controles; la fila declara la diferencia y no promete la unión. El requisito del plan §8 se ajustó y la unificación queda asignada, no hecha.
- Las filas cuyo panel propio es de E3 (operaciones, avisos) abren la Mesa; la etiqueta dice «Abrir la Mesa».
- La tabla es global y no se acota al Space donde se muestra; una ancla descarta un borrador no guardado de Configuración, sin confirmación.
- La tarjeta y el modal no tienen prueba de render porque la carpeta del cliente está excluida de la cobertura; el dato y la navegación se prueban en el servicio y la regresión de la superficie. La captura visual queda para la sesión de UI.
- `gen-cordis-catalog` no corre por 52 violaciones de enlace de tipo ajenas a esta ola, así que `docs/subsystems/faberloom.md` y su par zh no listan `boardWhereItWent`; la deuda queda asignada a la ola dueña del generador.
- Una fila incompleta impide importar el módulo de vista entero: es el fallo ruidoso buscado.
- La regresión completa es inestable bajo carga en dos pruebas de la Mesa que no tocan esta ola; la intermitencia no se atribuye a W1.7.

## 6 — Revisión y cierre

- Revisión de código: `NEEDS_WORK` en la primera pasada; `PASS` en la segunda, con hallazgos medios resueltos antes del cierre (ancla de «Automático», `@param` de `createRoutineFromWork`, recorte declarado en el acta).
- Revisión de seguridad: `NEEDS_WORK` en la primera pasada; `PASS` en la segunda, sin hallazgos altos ni medios.
- Firma del acta: CEO (Álvaro), 1-dic-2026.
