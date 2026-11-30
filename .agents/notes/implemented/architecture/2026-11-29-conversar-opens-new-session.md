# Agent Note: Conversar abre la sesión nueva del host, no un formulario

Status: implemented

## Problem

El panel Conversar era una pantalla propia: un botón "Empezar conversación" seguido de la propuesta de trabajo (experiencia, selección de Space y creación de agente o rutina). El botón llamaba a `startConversation`, que solo cerraba el panel con `layout.selectPanel(null)`. La sesión nueva real del producto vive en otra acción: el botón "Nueva sesión" de la barra lateral llama a `uiWorkspace.startSession`, que resuelve el Workspace actual o el más reciente y abre su sesión en blanco. Las dos rutas no hacían lo mismo, y elegir "Conversar" dejaba al dueño en un formulario en vez del compositor que ya conoce.

## Decision

- `startConversation` llama a `ctx.uiWorkspace.startSession()`, la misma acción del botón "Nueva sesión".
- El panel Conversar ya no dibuja un formulario: al montarse pide esa sesión y devuelve `null`, así que el compositor del host toma el área principal.
- Se retiran con el formulario el bloque de experiencia y su tabla de orígenes. Los Remotes de propuesta (`proposeWork`, `experienceFor`, `createAgentFromWork`, `createRoutineFromWork`, `linkPreview`) siguen en el servicio; el panel dejó de consumirlos.

## Alternatives considered

**Mantener el formulario y agregarle un botón para abrir la sesión nueva.** Se descartó porque conserva dos entradas para la misma conversación y sigue dejando al dueño en una pantalla intermedia.

**Abrir una sesión nueva sin resolver el Workspace.** Se descartó porque la sesión del host necesita un Workspace de destino; `startSession` ya elige el actual o el más reciente.

## Consequences

"Conversar" y "Nueva sesión" abren la misma pantalla, con el mismo Workspace de destino y el mismo composer. La propuesta de trabajo deja de estar accesible desde la barra lateral. La regresión vive en `packages/client/ui-faberloom/tests/registration.client.spec.tsx`: el panel dispara `startSession` y no ofrece el botón del formulario anterior.
