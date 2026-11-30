# W0.3 · Arnés v2.2 y registro

- Revisión: `855068aaf65c3275e8b9054717ce86a4ba9efa30`
- Alcance: `scripts/faberloom-daily/{requirements.v22.json,v22.ts,v22.spec.ts,check-v22.ts}`, `package.json` y el paso de CI en `.github/workflows/ci.yml`.
- Nivel: C1-E para las pruebas y el comando ejecutados en esta máquina.
- Estado: **CLOSED**, con tres controles de producto asignados a sus olas.
- Gate y aprobación: NINGUNA sobre producto. El arnés no habilita capacidades.
- Autor / Revisor / Veredicto: `faberloom-qa` + `faberloom-evidence` / pendiente de ronda separada / NEEDS_WORK por defecto.

## 1 · Qué se construyó

| Pieza | Qué hace |
|---|---|
| `requirements.v22.json` | 40 requisitos de E1: 16 A, 5 M, 3 T, 4 Q y 12 CA, cada uno con entrega, ola, fuente, obligación, dueño, prueba, control negativo y estado |
| `v22.ts` | `validateV22Registry`, `validateV22Closure` y `digestMatches`; no crea un segundo motor |
| `v22.spec.ts` | 11 pruebas: el registro válido, los controles negativos y las mutaciones |
| `check-v22.ts` | Entrada de línea de comandos; `--closure` valida un acta |
| `package.json` | `pnpm run check:faberloom-v22` |
| `ci.yml` | Paso nuevo en el carril `node-24`, después de las puertas estáticas |

## 2 · Comandos y resultado

```text
corepack pnpm exec vitest run scripts/faberloom-daily/v22.spec.ts
Test Files  1 passed (1)
     Tests  11 passed (11)
  Duration  612ms

corepack pnpm run check:faberloom-v22
registro v2.2: OK
exit=0
```

## 3 · Los ocho controles

El plan enumera ocho mutaciones. Cinco se prueban en el arnés; tres pertenecen a la conducta de producto y se asignan a la ola que la posee, con su control negativo ya declarado en el registro.

| Control | Dónde se prueba | Resultado |
|---|---|---|
| HAR-V22-01 · ID ausente | `v22.spec.ts` | Falla y nombra `A04` |
| HAR-V22-02 · cero pruebas o skip | `v22.spec.ts` | `NO_TEST` y `NO_NEGATIVE` |
| HAR-V22-03 · byte cambiado | `v22.spec.ts` | El digest deja de coincidir |
| HAR-V22-07 · evidencia de otro SHA | `v22.spec.ts` | `STALE_SHA` |
| HAR-V22-08 · esperado cambiado sin autorización | `v22.spec.ts` + revisión | `CLOSED_WITHOUT_PASS` y `SELF_REVIEW`; el cambio del esperado lo detecta la revisión |
| HAR-V22-04 · contenido de un espacio en otro | W1.5, `access/tests/space-isolation-v22.spec.ts` | Declarado en el registro; no es un chequeo de expediente |
| HAR-V22-05 · aprobación humana suprimida | W1.4b, `view/tests/operation-contract.spec.ts` | Declarado en el registro |
| HAR-V22-06 · corte después de confirmar | W1.4b, `effects-mail/tests/operation-contract.spec.ts` | Declarado en el registro |

**Por qué se separan.** Un verificador de registro no puede probar que un correo no se reenvía ni que un espacio no filtra: eso se prueba en el motor, con su doble de proveedor. Fingir que una lista de JSON demuestra esa conducta sería exactamente el cierre por narrativa que el plan prohíbe.

## 4 · Control positivo y negativo del propio arnés

**Positivo.** El registro real de E1 pasa con `ok: true` y 40 requisitos. Un verificador que rechaza todo no distingue un expediente sano de una ruta muerta.

**Negativo.** Quitar `A04`, poner `prueba: 'skip'`, declarar `demostrada` sin evidencia, duplicar un ID, inventar un estado o escribir `W9.1` producen códigos distintos. Cada mutación falla por su motivo, no por un error genérico.

## 5 · Límites

1. **El registro cubre E1, no E1 a E7.** E2 a E7 agregan sus IDs en su propia orden. El validador exige exactamente el conjunto de E1 declarado, así que hoy un ID de E4 aparecería como `UNKNOWN_ID`: es el comportamiento buscado, no un olvido.
2. **Las obligaciones de A, M, T y Q son etiquetas con fuente**, no la transcripción completa del Anexo B. Las de CA se tomaron de `ANEXO_C_CASOS_v0.6.md`. La transcripción fina de A y M queda para la orden que las implemente.
3. **No se ejecutó el job de CI.** Se agregó el paso al carril existente y se validó localmente el comando; la primera corrida real ocurre en el próximo PR.
4. **No se tocó `check-plan.ts` ni `check-closure.ts`.** Se evaluó y se descartó: sus pruebas cubren la etapa O y reescribirlas para mezclar dos vocabularios habría debilitado la cobertura existente. La decisión está en la Agent Note del cambio.

## 6 · Repetir

```sh
corepack pnpm exec vitest run scripts/faberloom-daily/v22.spec.ts
corepack pnpm run check:faberloom-v22
```
