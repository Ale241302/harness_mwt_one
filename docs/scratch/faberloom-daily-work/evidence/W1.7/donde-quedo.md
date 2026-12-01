# Evidencia — W1.7 — «¿Dónde quedó?»

- Ola: W1.7 — E1
- Contrato: `contracts/W1.7.md`
- Estado: en revisión.

## 1 — Qué cambió

1. **Inventario de controles de E1.** `view/src/donde-quedo.ts` publica diez filas tipadas (W1.1 a W1.7) con control, antes, ahora, qué pasó y ancla. `dondeQuedoProblems` rechaza ids repetidos, celdas vacías, anclas desconocidas y una pausa de flujo que no apunte a su rutina.
2. **Remoto de lectura.** `boardWhereItWent` devuelve el inventario; no ejecuta comandos ni lleva datos de trabajo.
3. **Entrada en Configurar.** El tablero del Space muestra la tarjeta «¿Dónde quedó?» y abre una tabla con las filas; cada ancla abre Mesa, Rutinas, la lista de Spaces o vuelve a la propia configuración, y cierra la tabla.
4. **Pausa de un flujo.** La fila `w1.7-pausar-flujo` declara que la pausa del flujo es la de su rutina y su ancla abre Rutinas; el validador lo exige.

## 2 — Corridas

```text
corepack pnpm exec vitest run \
  packages/faberloom/view/tests/donde-quedo-e1.spec.ts \
  packages/client/ui-faberloom/tests/registration.client.spec.tsx

Test Files  2 passed (2)
Tests       181 passed (181)
```

- `donde-quedo-e1.spec.ts`: 6 pruebas.
- `registration.client.spec.tsx`: 175 pruebas (regresión de la superficie; la entrada nueva no rompe el Space).
- `tsc -b` de view y client en 0; `pnpm run typecheck` en 0.

## 3 — Cómo se prueba

- Inventario completo: ids únicos, control/antes/ahora/qué pasó no vacíos, ancla conocida y etiqueta.
- Cobertura por ola: W1.1, W1.2, W1.3, W1.4a, W1.4b, W1.5, W1.6 y W1.7.
- Anclas: solo `settings`, `spaces`, `routines` y `board`.
- Pausa del flujo: ancla `routines` y texto que dice que es la misma pausa que la rutina.
- Ninguna fila sin destino: toda fila tiene etiqueta y explicación.
- El remoto devuelve exactamente el mismo inventario.

## 4 — Control negativo

- Una fila con «Ahora» vacío falla `dondeQuedoProblems`.
- La pausa del flujo con ancla `board` falla el validador.
- Un `anchor.kind` fuera de la lista falla.
- Una fila repetida falla.

## 5 — Límites

- `control.py` no existe en este repositorio; el control equivalente es Vitest y `tsc`.
- Los textos de las filas viajan en español como contenido del producto; la cáscara (título, columnas, botones) usa los diccionarios es/en/zh.
- Las anclas abren paneles, no un registro concreto: la tabla es histórica y no conoce un id de trabajo.
- La captura visual queda para la sesión de UI; el dato y la navegación se prueban en el servicio y el panel.

## 6 — Revisión

- Pendiente: revisión de código y de seguridad independientes. La firma del acta es del CEO; el autor no firma su propio cierre.
