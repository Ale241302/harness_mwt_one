# Agentes, skills y contratos de E4

| Ola | Agente | Skills cargadas | Qué gobiernan |
|---|---|---|---|
| W4.1 | `faberloom-learning` + `faberloom-ui` | `eval-harness`, `frontend-ui-engineering`, `observability-and-instrumentation` | Criterios observables de A08/A16/A19; la aguja y el costo como pantalla nativa; uso medido por ejecución, paso, rutina, versión, espacio y fuente |
| W4.2 | `faberloom-learning` | `loop-design-check`, `eval-harness`, `test-driven-development` | El loop de suspensión tiene objetivo decidible (tasa/incidente), borde (no reanudar), fallback (puerta humana) y juez independiente; la prueba va primero |
| W4.3 | `faberloom-qa`, `faberloom-reviewer`, `faberloom-security`, `faberloom-evidence` | `verification-loop`, `delivery-gate`, `code-review-and-quality`, `agent-self-evaluation` | Cierre con evidencia del commit integrado, revisión independiente y ningún requisito sin prueba |

## Reglas del loop

1. El objetivo de W4.2 es decidible: `rate > 0.10` con 20 corridas o un incidente grave. No es «que se comporte mejor».
2. El borde está escrito: pedir corrección no reanuda, no ejecuta y no cambia permisos; una promoción automática sigue apagada.
3. El juez no es el autor: W4.3 lo corre `faberloom-reviewer` en otra sesión, sobre el SHA integrado.
4. Fallback: si una propiedad falla dos veces, la ola se detiene y se divide; no hay «otra pasada» sin causa.
5. La decisión de la ventana (B, desde 20) la tomó el CEO y se prueba como regresión; la implementación no la reabre.

## Evals

La definición completa, con comandos y umbrales, está en `evals.md`. Un `skip`, un timeout, cero pruebas seleccionadas o un artefacto incompleto producen `no-comprobada`, nunca `demostrada`.
