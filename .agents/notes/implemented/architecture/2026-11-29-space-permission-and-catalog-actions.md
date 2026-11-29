# El Space ofrece los tres niveles y edita su catálogo con iconos

Fecha: 2026-11-29

## Contexto

El tablero del Space ofrecía Propone y Supervisado, y dejaba Automático
deshabilitado con el aviso de que el producto aún no medía resultados. El motor
de autonomía ya existe y registra unidades por acción, con promoción y
suspensión propias; el nivel del Space solo declara qué puede hacer su agente
responsable, mientras que cada efecto que sale del producto sigue exigiendo su
concesión (`faberloomAccess`). Mantener el tercer nivel cerrado contradecía esa
separación y dejaba al dueño sin la declaración que la tarjeta describía.

La tabla de agentes y skills del Space reutilizaba los botones de acción del
tablero (`Editar`, `Desactivar`, `Eliminar`), más altos que las filas y fuera del
patrón que ya usan los documentos del espacio (lápiz, papelera y otros iconos de
30 px). Además, el permiso solo se podía cambiar en la tarjeta de permisos, no
donde se elige el agente.

## Decisión

- `setAgentPermission` acepta `automatico` en el servicio de Spaces y en el
  Remote del tablero. La garantía no cambia: `propone` sigue impidiendo activar
  rutinas y ningún efecto externo se ejecuta sin su concesión y la aprobación
  del dueño. El motor de autonomía conserva la promoción y la suspensión por
  resultados medidos.
- La tarjeta de permisos y la tabla de agentes ofrecen los tres niveles. La
  tabla cambia la columna de estado por un control de permiso por agente, porque
  el permiso se declara por agente dentro del Space.
- Editar y eliminar pasan a los iconos de lápiz y papelera del catálogo de
  archivos; desactivar pasa a un interruptor de 34×18 px que solo apaga (el
  catálogo no reactiva un agente desactivado).
- Avisos del espacio deja el bloque de canal externo y resume la Mesa en cuatro
  tarjetas por prioridad (Baja, Media, Alta, Crítica) con el total del Space, los
  casos que esperan aprobación y hasta dos títulos; los ítems sin prioridad se
  informan aparte. Se conservan los tres contadores de correo, adjuntos y
  borradores.

## Consecuencias

La declaración Automático queda disponible en el tablero y en la tabla de
agentes, y el dueño ve el mismo control donde elige al agente. Avisos responde
por prioridad en vez de repetir una frase fija. La regresión vive en
`packages/faberloom/spaces/tests/spaces.spec.ts`,
`packages/faberloom/view/tests/agent-permissions.spec.ts` y
`packages/client/ui-faberloom/tests/registration.client.spec.tsx`.
