import { useState } from 'react'
import type { ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { PriorityScale } from '../../../../packages/client/ui-faberloom/src/client/PriorityScale.tsx'
import { SinceLastVisit } from '../../../../packages/client/ui-faberloom/src/client/SinceLastVisit.tsx'
import { CaseP13 } from '../../../../packages/client/ui-faberloom/src/client/v3/case-p13.tsx'
import type { CaseP13Actions, CaseP13Copy } from '../../../../packages/client/ui-faberloom/src/client/v3/case-p13.tsx'
import { V3Menu } from '../../../../packages/client/ui-faberloom/src/client/v3/menu.tsx'
import { V3References } from '../../../../packages/client/ui-faberloom/src/client/v3/reference.tsx'
import { V3Status } from '../../../../packages/client/ui-faberloom/src/client/v3/status.tsx'
import { es } from '../../../../packages/client/ui-faberloom/src/client/locales.ts'
import { caseP13 } from './case-p13-example.ts'
import { ReminderSheet } from '../../../../packages/client/ui-faberloom/src/client/v3/reminder-sheet.tsx'
import type { ReminderCopy } from '../../../../packages/client/ui-faberloom/src/client/v3/reminder-sheet.tsx'
import { ReviewTogether } from '../../../../packages/client/ui-faberloom/src/client/v3/review-together.tsx'
import type { ReviewCopy } from '../../../../packages/client/ui-faberloom/src/client/v3/review-together.tsx'
import { ConfirmSpaces } from '../../../../packages/client/ui-faberloom/src/client/v3/confirm-spaces.tsx'
import type { ConfirmCopy, ConfirmSpaceResult } from '../../../../packages/client/ui-faberloom/src/client/v3/confirm-spaces.tsx'
import { CreateEntry } from '../../../../packages/client/ui-faberloom/src/client/v3/create-entry.tsx'
import type { CreateCopy } from '../../../../packages/client/ui-faberloom/src/client/v3/create-entry.tsx'
import { createExample, reminderExample, reviewExample, SPACES_DESTINATIONS, spacesExample } from './w36-examples.ts'
import { CtrlKDialog } from '../../../../packages/client/ui-faberloom/src/client/v3/ctrl-k.tsx'
import type { CtrlKSource } from '../../../../packages/client/ui-faberloom/src/client/v3/ctrl-k.tsx'
import { V3NoticeBanners } from '../../../../packages/client/ui-faberloom/src/client/v3/notice-banners.tsx'
import { MesaViewControl } from '../../../../packages/client/ui-faberloom/src/client/mesa-view.tsx'
import { MESA_VIEWS, MESA_VIEW_LABELS, MESA_VIEW_HINTS } from '../../../../packages/client/ui-faberloom/src/client/mesa-view-state.ts'
import { SurfaceMenu } from '../../../../packages/client/ui-faberloom/src/client/surface-menu.tsx'
import type { FaberLoomSearchRow } from '../../../../packages/faberloom/view/src/types.ts'
import { paletteById } from '../../../../packages/client/ui-theme/src/theme-palettes.ts'
import '../../../../packages/client/ui-theme/src/styles/fonts.css'
import '../../../../packages/client/ui-theme/src/styles/design-platform.css'
import '../../../../packages/client/ui-theme/src/styles/app-type-scale.css'
import '../../../../packages/client/ui-theme/src/styles/base.css'
import './e3.css'

const params = new URLSearchParams(window.location.search)
const caseRoute = params.get('case') === 'p13'
const w36Route = params.get('w36')
const palette = paletteById(params.get('theme') === 'dark' ? 'dark' : 'light') ?? paletteById('light')
if (palette !== undefined) {
  for (const [name, value] of Object.entries(palette.tokens)) document.body.style.setProperty(name, value)
  document.body.style.backgroundColor = palette.ground
  document.body.toggleAttribute('data-ds-dark-theme', palette.colorScheme === 'dark')
  document.documentElement.style.colorScheme = palette.colorScheme
}

/** Interpolate one locale key; the evidence page receives already-localized copy. */
function t(key: string, vars: Record<string, string | number> = {}): string {
  const raw = (es as unknown as Record<string, string>)[key] ?? key
  return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vars[name] ?? `{${name}}`))
}

interface Card {
  readonly id: string
  readonly space: string
  readonly title: string
  readonly chip: string
  readonly why: string
  readonly source: string
  readonly action: string
  readonly refs: readonly string[]
}

const cards: readonly Card[] = [
  {
    id: 'pf-7512',
    space: 'Calzados Serra Alta',
    title: 'Proforma PF 7512-2026 v2 · OC 900412 · Distribuidora Pacífico',
    chip: 'DECIDIR',
    why: '640 pares · USD 18.420 · controles en verde',
    source: 'Correo',
    action: 'Revisar',
    refs: ['Exp. 7412-2026', 'PF 7512-2026 v2', 'OC 900412'],
  },
  {
    id: 'pf-7518',
    space: 'Calzados Serra Alta',
    title: 'RES: FATURAMENTO // Orçamento frete Aéreo PF 7518-2026 B e PF 7519-2026 / Comercial Quetzal Guatemala',
    chip: 'DECIDIR',
    why: 'Flete aéreo cotizado USD 2.340 · 27 mensajes en el hilo',
    source: 'Correo',
    action: 'Revisar',
    refs: ['PF 7518-2026 B', 'PF 7519-2026'],
  },
  {
    id: 'awb',
    space: 'Botas Andina',
    title: 'Llegaron los documentos del embarque AWB 999-1042-7730',
    chip: 'DECIDIR',
    why: 'El agente propone registrar el expediente 7419-2026 en Bitácora',
    source: 'Correo',
    action: 'Revisar registro',
    refs: ['AWB 999-1042-7730', 'Exp. 7419-2026'],
  },
  {
    id: 'cierre',
    space: 'Taller Norte',
    title: 'Cierre del mes: falta el estado de cuenta de Banco Horizonte',
    chip: 'HACER',
    why: 'Bloquea el cierre de noviembre',
    source: 'Rutina',
    action: 'Subir',
    refs: [],
  },
  {
    id: 'oc-900398',
    space: 'Calzados Serra Alta',
    title: 'Distribuidora Pacífico pregunta por la fecha de despacho de OC 900398',
    chip: 'ESPERANDO · VENCIDO',
    why: 'Le pediste la fecha a Rumbo Carga el lunes; no respondió',
    source: 'Correo',
    action: 'Insistir',
    refs: ['OC 900398'],
  },
]

const counts = { new: 4, resolved: 2, priority: 1 }

/** One card follows the v3 layer rule: one filled action and a contextual menu. */
function CardView({ card, active, onOpen }: { readonly card: Card; readonly active: boolean; readonly onOpen: () => void }): ReactNode {
  return (
    <article className={active ? 'card cardActive' : 'card'} aria-current={active ? 'true' : undefined}>
      <div className="cardTop">
        <span className="space">{card.space}</span>
        <V3Menu
          label="Más acciones de la tarea"
          entries={[
            { id: 'tomorrow', label: 'Recordarme mañana 8:00', count: 2, onSelect: () => {} },
            { id: 'three', label: 'Recordarme en 3 días', count: 2, onSelect: () => {} },
            { id: 'pick', label: 'Elegir fecha y hora…', count: 5, onSelect: () => {} },
            { kind: 'divider', id: 'd1' },
            { id: 'priority', label: 'Prioridad ›', count: 2, onSelect: () => {} },
            { id: 'move', label: 'Mover a otro espacio…', count: 3, onSelect: () => {} },
            { id: 'agent', label: 'Reasignar agente ›', count: 2, onSelect: () => {} },
            { kind: 'divider', id: 'd2' },
            { id: 'archive', label: 'Archivar', count: 2, onSelect: () => {} },
            { id: 'save', label: 'Guardar sin aprobar', count: 2, onSelect: () => {} },
            { id: 'pause', label: 'Pausar la rutina que la creó', count: 2, onSelect: () => {} },
            { id: 'rule', label: 'Recordar como regla…', count: 3, onSelect: () => {} },
            { id: 'routine', label: 'Convertir en rutina', count: 2, onSelect: () => {} },
            { id: 'ask', label: 'Pedir a otro espacio…', count: 2, onSelect: () => {} },
          ]}
        />
      </div>
      <button type="button" className="cardBody" onClick={onOpen}>
        <span className="title">{card.title}</span>
        <span className="chips">
          <span className="chip">{card.chip}</span>
          <span className="why">{card.why}</span>
        </span>
        {card.refs.length === 0 ? null : <V3References values={card.refs} className="refs" />}
        <span className="source">{card.source}</span>
      </button>
      <div className="cardActions">
        <button type="button" className="filled">{card.action}</button>
      </div>
    </article>
  )
}

/** The shell the evidence pages share. */
function Sidebar(): ReactNode {
  return (
    <aside className="side" aria-label="Barra lateral">
      <div className="brand">FaberLoom</div>
      <nav className="nav">
        <span className="navItem active">Mesa</span>
        <span className="navItem">Correo</span>
        <span className="navItem">Espacios</span>
        <span className="navSub">Calzados Serra Alta</span>
        <span className="navSub">Botas Andina</span>
        <span className="navSub">Paso Firme</span>
        <span className="navSub">Taller Norte</span>
        <span className="navItem">Configurar</span>
      </nav>
      <div className="search">Buscar o ir a… Ctrl+K</div>
    </aside>
  )
}

/** The commands do nothing here: the page is an evidence capture, not a board. */
const evidenceActions: CaseP13Actions = {
  onOpenChip: () => {},
  onOpenChain: () => {},
  onOpenSource: () => {},
  onOpenFull: () => {},
  onAskChanges: () => {},
  onEditPiece: () => {},
  onRemovePiece: () => {},
  onOpenCertainty: () => {},
  onOpenDecisionDetail: () => {},
  onApprove: () => {},
}

/** The P13 case route: the six-zone frame over the product tokens. */
function CaseEvidence(): ReactNode {
  return (
    <div className="page">
      <Sidebar />
      <main className="main">
        <CaseP13 t={t as CaseP13Copy} data={caseP13} actions={evidenceActions} />
      </main>
    </div>
  )
}

/** A promise that settles after the capture has seen the pending state. */
function after(ms: number): Promise<void> {
  return new Promise((resolve) => { window.setTimeout(resolve, ms) })
}

/**
 * One W3.6 surface over the shared shell. The writes answer late on purpose, so
 * a capture can show the amber "por confirmar" before the green.
 * @param props.surface - which surface the route opened.
 * @param props.variant - the reminder state the route asked for.
 * @returns the surface over the Mesa shell.
 */
function W36Evidence({ surface, variant }: { readonly surface: string; readonly variant: string }): ReactNode {
  let body: ReactNode = null
  if (surface === 'reminder') {
    body = (
      <ReminderSheet
        t={t as ReminderCopy}
        data={reminderExample(variant === 'suspended' ? 'suspended' : variant === 'set' ? 'set' : 'empty')}
        actions={{
          save: async (at) => { await after(1400); return { at, version: 5 } },
          close: () => {},
        }}
      />
    )
  } else if (surface === 'review') {
    body = (
      <ReviewTogether
        t={t as ReviewCopy}
        rows={reviewExample()}
        actions={{
          approve: async () => { await after(1400); return { version: 'v2' } },
          skip: async () => { await after(600) },
          close: () => {},
        }}
      />
    )
  } else if (surface === 'spaces') {
    body = (
      <ConfirmSpaces
        t={t as ConfirmCopy}
        rows={spacesExample()}
        destinations={SPACES_DESTINATIONS}
        actions={{
          apply: async (rows) => {
            await after(1400)
            const answers: ConfirmSpaceResult[] = []
            for (const row of rows) {
              if (row.id === 'r4') {
                answers.push({ id: row.id, status: 'blocked', block: { code: 'ITEM_SUSPENDED', reason: 'El pedido está suspendido.' }, rowVersion: null })
              } else if (row.id === 'r6') {
                answers.push({ id: row.id, status: 'stale', block: null, rowVersion: null })
              } else if (row.id !== 'r5') {
                answers.push({ id: row.id, status: 'applied', block: null, rowVersion: 9 })
              }
            }
            return answers
          },
          close: () => {},
        }}
      />
    )
  } else if (surface === 'create') {
    body = (
      <CreateEntry
        t={t as CreateCopy}
        data={createExample()}
        actions={{
          create: async () => { await after(1400); return { created: true, id: 'item-9' } },
          close: () => {},
        }}
      />
    )
  }
  return (
    <div className="page">
      <Sidebar />
      <main className="main">
        <header className="header">
          <div>
            <h1>Mesa · Lo mío</h1>
            <p className="sub">W3.6 · superficie sobre la Mesa</p>
          </div>
        </header>
        <div className="grid">
          <section className="list" aria-label="Pendientes">
            {cards.map(card => (
              <CardView key={card.id} card={card} active={false} onOpen={() => {}} />
            ))}
          </section>
        </div>
      </main>
      {body}
    </div>
  )
}

/** The evidence page: real components, measured tokens, both themes. */
function Root(): ReactNode {
  const [active, setActive] = useState('pf-7512')
  const [list, setList] = useState<{ readonly kind: string; readonly resolve: () => void } | null>(null)
  const [saved, setSaved] = useState(false)

  const openList = (kind: string): Promise<void> => new Promise((resolve) => {
    setList({ kind, resolve })
  })

  return (
    <div className="page">
      <Sidebar />
      <main className="main">
        <header className="header">
          <div>
            <h1>Mesa · Lo mío</h1>
            <p className="sub">5 de 48 pendientes · Avisos automáticos · 15</p>
          </div>
          <div className="headerActions">
            <button type="button" className="outline">Vista: Por prioridad ▾</button>
            <span className="tag">Calzados Serra Alta ×</span>
            <button type="button" className="outline">Conversar</button>
          </div>
        </header>
        <SinceLastVisit at="2026-11-26T18:10:00.000Z" counts={counts} onOpen={openList} t={t as never} />
        <div className="grid">
          <section className="list" aria-label="Pendientes">
            {cards.map(card => (
              <CardView key={card.id} card={card} active={active === card.id} onOpen={() => { setActive(card.id) }} />
            ))}
            <p className="muted">5 de 48 pendientes · Mostrar más</p>
          </section>
          <aside className="detail" aria-label="Detalle del pedido">
            <p className="kicker">ETAPA 3 · LO QUE SE DECIDE</p>
            <h2>Pedido de Distribuidora Pacífico → proforma registrada</h2>
            <V3References values={['Expediente 7412-2026', 'PF 7512-2026 v2', 'OC 900412']} className="refs" />
            <PriorityScale
              system={7}
              coverage={{ gaps: [], complete: true }}
              base={{ used: ['severity', 'due'], severity: 'HIGH', dueInDays: 3, valueUsd: 18420, points: { severity: 6, due: 1, value: 0 } }}
              adjustment={{ value: 8, reason: 'compromiso con cliente', version: 4 }}
              blocked={null}
              onSave={async () => { setSaved(true); return { version: 5 } }}
              onClear={async () => ({ version: 6 })}
              t={t as never}
            />
            {saved ? <V3Status kind="confirmed">Ajuste guardado · versión 5</V3Status> : null}
            <div className="decision">
              <p><strong>Qué va a pasar:</strong> 1 correo a Calzados Serra Alta. Interno: 1 renglón en el log y 1 tarea.</p>
              <p className="muted">No se deshace: un correo que salió no se recupera.</p>
              <button type="button" className="filled wide">Aprobar la etapa 3</button>
            </div>
            <div className="blockedExample">
              <p className="kicker">PEDIDO SUSPENDIDO</p>
              <PriorityScale
                system={6}
                coverage={{ gaps: ['due'], complete: false }}
                base={{ used: ['severity'], severity: 'MEDIUM', dueInDays: null, valueUsd: null, points: { severity: 4, due: 0, value: 0 } }}
                adjustment={null}
                blocked="suspended"
                onSave={async () => null}
                onClear={async () => null}
                t={t as never}
              />
            </div>
          </aside>
        </div>
      </main>
      {list === null ? null : (
        <div className="overlay" role="dialog" aria-modal="true" aria-label={`Lista ${list.kind}`}>
          <div className="sheet">
            <h2>{list.kind === 'new' ? 'Nuevas' : list.kind === 'resolved' ? 'Resueltas en la fuente' : 'Cambiaron de prioridad'}</h2>
            <ul>
              {list.kind === 'new' ? (
                <>
                  <li>PF 7512-2026 v2 · Distribuidora Pacífico</li>
                  <li>AWB 999-1042-7730 · Botas Andina</li>
                  <li>Cierre del mes · Taller Norte</li>
                  <li>OC 900398 · Calzados Serra Alta</li>
                </>
              ) : list.kind === 'resolved' ? (
                <>
                  <li>PF 7509-2026 · confirmada en la fuente</li>
                  <li>OC 900377 · archivada</li>
                </>
              ) : (
                <li>PF 7512-2026 v2 · de 6 a 8</li>
              )}
            </ul>
            <button type="button" className="outline" onClick={() => { list.resolve(); setList(null) }}>Volver</button>
          </div>
        </div>
      )}
    </div>
  )
}

const root = document.getElementById('root')
if (root === null) throw new Error('missing root')
const surfaceRoute = params.get('surface')

/**
 * Static evidence for the surfaces the Mesa harness does not compose: the
 * Ctrl+K dialog, the state banners, the view popover and the mail/space menus.
 * It mounts the shipped components over product tokens with fixture rows.
 */
function SurfaceEvidence({ surface }: { surface: string }): ReactNode {
  const [view, setView] = useState<'foco' | 'prioridad' | 'espacio' | 'kanban' | 'lista' | 'revisar' | 'archivados'>('prioridad')
  const [resolved, setResolved] = useState(false)
  const viewOptions = MESA_VIEWS.map(id => ({
    id,
    label: t(MESA_VIEW_LABELS[id]),
    hint: MESA_VIEW_HINTS[id] === undefined ? undefined : t(MESA_VIEW_HINTS[id]),
  }))
  const viewControl = (
    <MesaViewControl
      label={t('mesa.view.button', { view: t(MESA_VIEW_LABELS.prioridad) })}
      view={view}
      options={viewOptions}
      onView={setView}
      includeResolved={resolved}
      includeLabel={t('mesa.view.includeResolved')}
      onIncludeResolved={setResolved}
      groupLabel={t('mesa.view.group')}
      filtersLabel={t('mesa.view.filters')}
      fields={[
        { id: 'space', label: t('mesa.space'), value: 'serra', options: [{ value: 'serra', label: 'Calzados Serra Alta' }, { value: '', label: t('mesa.allSpaces') as string }], onChange: () => {} },
        { id: 'account', label: t('mesa.account'), value: '', options: [{ value: '', label: t('mesa.filter.accountAll') }], onChange: () => {} },
        { id: 'severity', label: t('mesa.severity'), value: '', options: [{ value: '', label: t('mesa.allSeverities') }], onChange: () => {} },
      ]}
    />
  )
  if (surface === 'view') {
    return (
      <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'flex-start', padding: '24px', minHeight: '760px' }}>
        {viewControl}
      </div>
    )
  }
  if (surface === 'notices') {
    return (
      <V3NoticeBanners
        banners={[
          {
            state: 'incident',
            icon: 'grave',
            text: 'Se suspendió la rutina «Vigía de correo» · 3 propuestas retenidas sin enviar',
            where: 'Mesa, siempre visible · la contención es automática',
            actions: [{ id: 'why', label: 'Ver qué pasó', filled: true, blocked: null, destination: { kind: 'navigate', to: 'routine', decision: true } }],
          },
          {
            state: 'verify',
            icon: 'verify',
            text: 'El servidor no confirmó el envío a Camila Torres · PF 7521-2026',
            where: 'Caso y Mesa · el plazo de cancelar sigue abierto',
            actions: [
              { id: 'verify', label: 'Verificar si se envió', filled: true, blocked: null, destination: { kind: 'navigate', to: 'case', decision: true } },
              { id: 'cancel', label: 'Cancelar envío pendiente', filled: false, blocked: { lock: true, reason: 'se habilita al conciliar el envío' }, destination: { kind: 'navigate', to: 'case', decision: true } },
            ],
          },
          {
            state: 'repeat',
            icon: 'warning',
            text: '«Vigía de Bitácora» crea tareas repetidas',
            where: 'Mesa y página de la rutina · pausa habilitada',
            actions: [
              { id: 'pause', label: 'Pausar', filled: true, blocked: { lock: true, reason: 'se habilita al corregir la pausa' }, destination: { kind: 'navigate', to: 'routine', decision: true } },
              { id: 'where', label: 'Ver dónde falla', filled: false, blocked: null, destination: { kind: 'navigate', to: 'routine' } },
            ],
          },
        ]}
        labels={{ grave: 'Grave', verify: 'Por verificar', amber: 'Pendiente de reconciliar', blocked: 'Bloqueado', strip: 'Avisos' }}
        onChoose={() => {}}
      />
    )
  }
  if (surface === 'mail-menu') {
    return (
      <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'flex-start', padding: '24px', minHeight: '600px' }}>
        <SurfaceMenu
          label="Más acciones del correo"
          revealed
          note="Marcar, mover y papelera escriben en el buzón y dejan «Deshacer» (D6)"
          entries={[
            { id: 'read', label: 'Marcar como leído', count: 2, onSelect: () => {} },
            { id: 'assign', label: 'Asignar a Calzados Serra Alta (sugerido)', count: 2, onSelect: () => {} },
            { id: 'task', label: 'Crear tarea…', count: 3, onSelect: () => {} },
            { id: 'space', label: 'Crear o vincular espacio…', count: 3, onSelect: () => {} },
            { id: 'routine', label: 'Convertir en rutina', count: 2, onSelect: () => {} },
            { id: 'folder', label: 'Mover a carpeta…', count: 3, onSelect: () => {} },
            { id: 'forward', label: 'Reenviar…', count: '2 + aprobar', onSelect: () => {} },
            { kind: 'divider', id: 'd1' },
            { id: 'trash', label: 'Papelera', count: 2, onSelect: () => {} },
          ]}
        />
      </div>
    )
  }
  if (surface === 'space-menu') {
    return (
      <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'flex-start', padding: '24px', minHeight: '600px' }}>
        <SurfaceMenu
          label="Más acciones del espacio"
          revealed
          entries={[
            { id: 'talk', label: 'Conversar aquí', count: 2, onSelect: () => {} },
            { id: 'task', label: 'Nueva tarea en este espacio', count: 2, onSelect: () => {} },
            { id: 'rule', label: 'Recordar como regla…', count: 3, onSelect: () => {} },
            { id: 'config', label: 'Configurar este espacio', count: 2, onSelect: () => {} },
            { kind: 'divider', id: 'd1' },
            { id: 'archive', label: 'Archivar espacio…', count: 3, blockedReason: 'con Decidir', onSelect: () => {} },
          ]}
        />
      </div>
    )
  }
  const rows: FaberLoomSearchRow[] = [
    { id: 'approve', group: 'ACCIONES', title: 'Aprobar la etapa 3 · PF 7512-2026', fragment: null, where: 'abre el caso con Decidir', blockedReason: null },
    { id: 'remind', group: 'ACCIONES', title: 'Recordarme · PF 7512-2026', fragment: null, where: 'abre el control de recordatorio', blockedReason: null },
    { id: 'pause', group: 'ACCIONES', title: 'Pausar «Vigía de Bitácora»', fragment: null, where: 'abre la rutina', blockedReason: 'se habilita al corregir la pausa' },
    { id: 'task', group: 'TAREAS', title: 'Proforma PF 7512-2026 v2 · Distribuidora Pacífico', fragment: null, where: 'Mesa · Calzados Serra Alta', blockedReason: null },
    { id: 'mail', group: 'TAREAS', title: 'RE: OC 900412 CALZADOS SERRA ALTA · Distribuidora Pacífico', fragment: null, where: 'Correo · Lucía Prado · mar 24-nov', blockedReason: null },
    { id: 'file', group: 'ARCHIVOS', title: 'PF_7512-2026_v2.pdf', fragment: null, where: 'Calzados Serra Alta › Documentos', blockedReason: null },
    { id: 'session', group: 'SESIONES', title: '«Ya pediste esto otras veces.»', fragment: null, where: 'frase en la conversación del espacio · sáb 28-nov 10:49', blockedReason: null },
    { id: 'config', group: 'CONFIGURAR', title: 'Plantilla de proforma', fragment: null, where: 'Configurar › Lo que sabe el espacio', blockedReason: null },
  ]
  const groups = (['ACCIONES', 'TAREAS', 'ARCHIVOS', 'SESIONES', 'CONFIGURAR'] as const).map(group => ({
    group,
    label: group,
    count: rows.filter(row => row.group === group).length,
    truncated: false,
    results: rows.filter(row => row.group === group),
  }))
  const source: CtrlKSource = {
    search: async () => ({ query: 'proforma 7512', groups }),
    open: async () => ({ status: 'OPENED', control: 'case', mode: 'control', label: 'Decidir', resourceId: 'item-1', spaceId: 'sp-1', reason: null, code: null }),
    recent: async () => [{ query: 'proforma 7512', at: '2026-11-28T10:49:00.000Z', count: 3 }],
  }
  return (
    <CtrlKDialog
      open
      onClose={() => {}}
      source={source}
      onNavigate={() => {}}
      t={t as never}
    />
  )
}

createRoot(root).render(caseRoute ? <CaseEvidence /> : w36Route === null ? surfaceRoute === null ? <Root /> : <SurfaceEvidence surface={surfaceRoute} /> : <W36Evidence surface={w36Route} variant={params.get('state') ?? ''} />)
