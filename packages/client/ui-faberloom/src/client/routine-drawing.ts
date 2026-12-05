/**
 * The drawing one routine version projects. It is a pure function of the stored
 * definition and an optional run of that same version: no step is inferred, no
 * effect is dropped, and a run of another version is not painted over this map
 * (F4.1, A27).
 */

/** One step as the drawing paints it. */
export interface RoutineDrawingStep {
  /** Stable step id from the definition. */
  readonly id: string
  /** Instruction the definition declares. */
  readonly label: string
  /** Handler the definition declares. */
  readonly handler: string
  /** Whether the step performs an external effect. */
  readonly effect: boolean
  /** Wait key the step declares, or null. */
  readonly waitFor: string | null
  /** Status of this step in the selected run, or `not-run` without one. */
  readonly status: string
}

/** One version's drawing. */
export interface RoutineDrawing {
  /** Routine id. */
  readonly routineId: string
  /** Version the drawing belongs to. */
  readonly version: number
  /** Declared trigger kind. */
  readonly trigger: string
  /** Declared steps, in definition order. */
  readonly steps: readonly RoutineDrawingStep[]
  /** Status of the selected run, or `not-run` without one. */
  readonly runStatus: string
  /** True only when a run of this exact version supplied the overlays. */
  readonly hasRun: boolean
  /** Steps the run recorded that the definition does not declare. */
  readonly undeclared: readonly { readonly id: string; readonly status: string }[]
}

/** The definition fields the drawing reads. */
export interface RoutineDrawingDefinition {
  /** Routine id. */
  readonly id: string
  /** Version the definition belongs to. */
  readonly version: number
  /** Declared trigger kind. */
  readonly triggerKind: string
  /** Declared steps. */
  readonly steps: readonly {
    readonly id: string
    readonly instruction: string
    readonly handler: string
    readonly effect: boolean
    readonly waitFor: string | null
  }[]
}

/** The run fields the drawing overlays, when the versions match. */
export interface RoutineDrawingRun {
  /** Version the run started with. */
  readonly routineVersion: number
  /** Run status. */
  readonly status: string
  /** Per-step status. */
  readonly steps: readonly { readonly id: string; readonly status: string }[]
}

/**
 * Project one routine definition, optionally overlaying a run of the same
 * version. A run of another version is ignored, so an old execution keeps its
 * own map instead of being drawn over the new definition.
 * @param definition - the stored version.
 * @param run - a run of that routine, when one exists.
 * @returns the drawing.
 */
export function routineDrawing(definition: RoutineDrawingDefinition, run?: RoutineDrawingRun): RoutineDrawing {
  const overlay = run !== undefined && run.routineVersion === definition.version ? run : undefined
  return {
    routineId: definition.id,
    version: definition.version,
    trigger: definition.triggerKind,
    steps: definition.steps.map(step => ({
      id: step.id,
      label: step.instruction,
      handler: step.handler,
      effect: step.effect,
      waitFor: step.waitFor,
      status: overlay?.steps.find(entry => entry.id === step.id)?.status ?? 'not-run',
    })),
    runStatus: overlay?.status ?? 'not-run',
    hasRun: overlay !== undefined,
    undeclared: overlay === undefined
      ? []
      : overlay.steps
        .filter(entry => !definition.steps.some(step => step.id === entry.id))
        .map(entry => ({ id: entry.id, status: entry.status })),
  }
}
