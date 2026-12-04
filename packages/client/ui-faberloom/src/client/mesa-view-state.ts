/**
 * The Mesa view and filter state: one record that survives the popover, the
 * route and a remount. The record is plain JSON so a later build can read it
 * without the component, and every field is validated on read so a stored
 * record from another build falls back field by field instead of breaking the
 * screen.
 */
import type { FaberloomKey } from './locales.ts'

/** The seven views the Vista control offers. */
export type MesaView = 'foco' | 'prioridad' | 'espacio' | 'kanban' | 'lista' | 'revisar' | 'archivados'

/** View order of the radio group. */
export const MESA_VIEWS: readonly MesaView[] = [
  'foco', 'prioridad', 'espacio', 'kanban', 'lista', 'revisar', 'archivados',
]

/** The three selectors of the filter group, plus the scope chips. */
export type MesaFilterId = 'space' | 'account' | 'severity' | 'unclassified' | 'overdue'

/** View plus filters, as the Mesa reads them. */
export interface MesaViewState {
  readonly view: MesaView
  readonly includeResolved: boolean
  readonly space: string
  readonly account: string
  readonly severity: string
  /** Keep only work with no score, the scope chip's filter. */
  readonly unclassified: boolean
  /** Keep only work whose due date already passed. */
  readonly overdue: boolean
}

/** What a Mesa shows before the reader changes anything. */
export const MESA_VIEW_DEFAULT: MesaViewState = {
  view: 'prioridad', includeResolved: false, space: '', account: '', severity: '',
  unclassified: false, overdue: false,
}

/** Locale key of each view name. */
export const MESA_VIEW_LABELS: Readonly<Record<MesaView, FaberloomKey>> = {
  foco: 'mesa.view.foco',
  prioridad: 'mesa.view.prioridad',
  espacio: 'mesa.view.espacio',
  kanban: 'mesa.view.kanban',
  lista: 'mesa.view.lista',
  revisar: 'mesa.view.revisar',
  archivados: 'mesa.view.archivados',
}

/** Locale key of the grey hint a view carries, when it has one. */
export const MESA_VIEW_HINTS: Readonly<Partial<Record<MesaView, FaberloomKey>>> = {
  foco: 'mesa.view.hint.foco',
  prioridad: 'mesa.view.hint.prioridad',
  kanban: 'mesa.view.hint.kanban',
  revisar: 'mesa.view.hint.revisar',
  archivados: 'mesa.view.hint.archivados',
}

/** Browser storage key of the record, one per browser tab origin. */
export const MESA_VIEW_STORAGE_KEY = 'faberloom.mesa.view'

/** The storage face the record needs; tests pass a plain object. */
export interface MesaViewStorage {
  /** Read one stored value. */
  getItem(key: string): string | null
  /** Write one value. */
  setItem(key: string, value: string): void
}

/** Narrow one stored view id. */
function viewOf(value: unknown): MesaView {
  return typeof value === 'string' && (MESA_VIEWS as readonly string[]).includes(value)
    ? value as MesaView
    : MESA_VIEW_DEFAULT.view
}

/** Read one trimmed string field, or the default. */
function textOf(value: unknown, fallback: string): string {
  return typeof value === 'string' ? value : fallback
}

/**
 * Parse one stored record. A missing or malformed record yields the defaults;
 * an unknown view or a non-boolean checkbox falls back on its own field.
 * @param raw - the stored string, or null.
 * @returns the validated record.
 */
export function parseMesaView(raw: string | null): MesaViewState {
  if (raw === null) return MESA_VIEW_DEFAULT
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    // A record another build left unreadable is the same as no record.
    return MESA_VIEW_DEFAULT
  }
  if (typeof parsed !== 'object' || parsed === null) return MESA_VIEW_DEFAULT
  const record = parsed as Record<string, unknown>
  return {
    view: viewOf(record['view']),
    includeResolved: typeof record['includeResolved'] === 'boolean'
      ? record['includeResolved']
      : MESA_VIEW_DEFAULT.includeResolved,
    space: textOf(record['space'], MESA_VIEW_DEFAULT.space),
    account: textOf(record['account'], MESA_VIEW_DEFAULT.account),
    severity: textOf(record['severity'], MESA_VIEW_DEFAULT.severity),
    unclassified: typeof record['unclassified'] === 'boolean'
      ? record['unclassified']
      : MESA_VIEW_DEFAULT.unclassified,
    overdue: typeof record['overdue'] === 'boolean'
      ? record['overdue']
      : MESA_VIEW_DEFAULT.overdue,
  }
}

/** Serialize one record for storage. */
export function serializeMesaView(state: MesaViewState): string {
  return JSON.stringify(state)
}

/** Read the record the browser tab kept, or the defaults. */
export function readMesaView(storage: MesaViewStorage | undefined): MesaViewState {
  return storage === undefined ? MESA_VIEW_DEFAULT : parseMesaView(storage.getItem(MESA_VIEW_STORAGE_KEY))
}

/** Store the record for the next mount. */
export function writeMesaView(storage: MesaViewStorage | undefined, state: MesaViewState): void {
  storage?.setItem(MESA_VIEW_STORAGE_KEY, serializeMesaView(state))
}

/** The filters the reader set, in the order the tags show them. */
export function mesaFilterIds(state: MesaViewState): readonly MesaFilterId[] {
  const ids: MesaFilterId[] = []
  if (state.space.length > 0) ids.push('space')
  if (state.account.length > 0) ids.push('account')
  if (state.severity.length > 0) ids.push('severity')
  if (state.unclassified) ids.push('unclassified')
  if (state.overdue) ids.push('overdue')
  return ids
}

/**
 * Drop one filter and keep the rest of the record.
 * @param state - the current record.
 * @param id - the filter to clear.
 * @returns the record with that filter empty.
 */
export function clearMesaFilter(state: MesaViewState, id: MesaFilterId): MesaViewState {
  switch (id) {
    case 'space': return { ...state, space: '' }
    case 'account': return { ...state, account: '' }
    case 'severity': return { ...state, severity: '' }
    case 'unclassified': return { ...state, unclassified: false }
    case 'overdue': return { ...state, overdue: false }
  }
}
