# Acta · E5 · Página del espacio, harness y cambios versionados

## Estado

`READY_FOR_CEO` mientras la aprobación humana no esté firmada. Las cuatro olas W5.1–W5.4 tienen contrato, prueba y evidencia ejecutada; no se declara `CLOSED` por narrativa.

## W5.1 · Página del espacio con nueve secciones y Configurar

- La página muestra nueve tarjetas: Rutinas, Contexto, Documentos, Controles antes de aprobar, Conexiones, Agente y skills, Permisos, Lo que aprendió y Cómo trabaja.
- Documentos es la novena sección (D7). Cada fila ofrece Abrir, Pedir cambios, Renombrar, Mover y Archivar recuperable; no hay borrado definitivo.
- Permisos es un resumen con enlace a Configurar › Espacios › Permisos (D8); editar permisos, compartir y ajustar el espacio vive solo en Configurar.
- La página no tiene botón relleno; la cabecera abre Mesa y Correo y el trabajo diario queda en esas superficies.

Pruebas: `packages/client/ui-faberloom/tests/registration.client.spec.tsx` (nueve secciones, sin botón relleno, enlace a Configurar, archivo de Documentos) y `packages/faberloom/view/tests/space-archive.spec.ts`.

## W5.2 · Dibujo del harness desde la definición real

- `routineDrawing` es una función pura de la definición y la versión. El mismo input da el mismo dibujo; un cambio de definición lo cambia; una corrida de otra versión no se superpone; cada paso conserva su handler, espera y efecto; una llamada observada no declarada se marca.
- La tarjeta «Cómo trabaja» pinta el dibujo y declara la ausencia de corrida cuando no hay datos.

Pruebas: `packages/client/ui-faberloom/tests/routine-drawing.client.spec.ts`.

## W5.3 · Cambios versionados, candidata y sombra sin efectos

- Editar una rutina activa guarda un borrador con hash; la versión que corre no cambia.
- `testRoutineDraft` simula sin llamar handlers ni escribir efectos.
- Una corrida `shadow` no llama ningún handler, no escribe el ledger y no cuenta corridas; un paso MCP mal declarado tampoco se ejecuta.
- Activar el borrador crea la versión siguiente, limpia el borrador y arranca el conteo en cero; los grants de la versión anterior no se heredan.
- La pantalla de Rutinas muestra el borrador separado, «Probar sin efectos», «Activar versión» y «Cerrar borrador».

Pruebas: `packages/faberloom/routines/tests/candidate-shadow.spec.ts`.

## W5.4 · «Convertir en rutina» inactivo, buzón por operación y «¿Dónde quedó?»

- Convertir desde el trabajo o desde un correo crea un borrador inactivo; no activa ni arranca.
- El buzón conserva lectura, papelera con Deshacer, restaurar y mover a carpeta por operación; el archivo de documentos es recuperable.
- «¿Dónde quedó?» sirve las 239 filas del inventario V1 con ancla o motivo, además de las filas de E1.

Pruebas: `packages/faberloom/view/tests/donde-quedo-e1.spec.ts`, `packages/faberloom/view/tests/space-archive.spec.ts`, `packages/faberloom/view/tests/propose-gate.spec.ts`, `packages/faberloom/view/tests/email-actions.spec.ts`.

## Medición

Sobre `e098f3ec7d41e3a353145a50c0557c8d26fe9a18`:

- 120 archivos de prueba, **1324 pasan**, **3 omitidas de plataforma**, **0 fallan**; incluye `ui-faberloom`, `view`, `routines`, `execution`, `workflows` y `harness-projection`.
- `mesa-panel.e2e.ts` **11/11**.
- `tsc` host y cliente **0**.
- `verify-client-ui-i18n` **0**.
- `check-v22` **0**, E1–E5 OK, y toda prueba declarada existe.

Los comandos completos están en `run.json`; los controles negativos, en `evals.md`.

Capturas locales sobre un Space sintético «Calzados Serra Alta»: `captures/space-nine.png` (las nueve tarjetas) y `captures/space-configure.png` (Configurar).

## Actas de ola

- `closure-W5.1.json` · `READY_FOR_CEO`
- `closure-W5.2.json` · `READY_FOR_CEO`
- `closure-W5.3.json` · `READY_FOR_CEO`
- `closure-W5.4.json` · `READY_FOR_CEO`
- Revisión independiente: `review.md` · `PASS` sobre `e098f3e`.

## Límites

- La aprobación visual del CEO sobre las nueve secciones y Configurar sigue siendo una puerta humana.
- `verify-cordis-catalog` queda rojo por 114 tipos sin página de enlace (deuda previa); las cinco violaciones de JSDoc que este cambio agregaba se corrigieron.
- El repo público del caso sigue pendiente de decisión de privacidad.
