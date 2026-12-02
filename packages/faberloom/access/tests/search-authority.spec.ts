/**
 * W3.3 · `Ctrl+K` authorizes before it searches. A resource the requester cannot
 * open yields no title, no fragment, and no count; a blocked action keeps its
 * place with a lock and a reason; opening revalidates and answers `REVOKED`.
 */
import { describe, expect, it } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import Storage from '@deepseek-ai/dsh-storage'
import { DomainFacility } from '@deepseek-ai/dsh-storage-domain'
import { MemoryMediaPool, MemoryStorageBackend } from '../../../storage/storage-domain/tests/helpers/memory-backend.ts'
import FaberLoomAccess from '../src/index.ts'
import {
  FaberLoomSearch,
  sessionSearchCatalog,
  spaceFileCatalog,
  type SearchCatalog,
  type SearchGroup,
  type SearchGroupResult,
  type SearchRequester,
  type SearchResultRow,
  type SearchResults,
  type SearchScope,
} from '../src/index.ts'

const OWNER = 'alvaro@muitowork.com'
const COMPANY = 'mwt'
const SPACE_OWN = 'sp-propio'
const SPACE_FOREIGN = 'sp-ajeno'

/** Boot the access service over an in-memory domain and the search over it. */
async function harness(options: {
  readonly catalogs?: readonly SearchCatalog[]
  readonly groupLimit?: number
  readonly recentLimit?: number
} = {}): Promise<{ search: FaberLoomSearch; access: FaberLoomAccess }> {
  const ctx = new Context()
  await ctx.plugin(Storage)
  ctx.storage.backend.register('memory', new MemoryStorageBackend(new MemoryMediaPool()))
  const facility = new DomainFacility(ctx, { backend: 'memory', routes: {} })
  ctx.storage.mount('domain', facility)
  ctx.provide('storageDomain', facility)
  await ctx.plugin(FaberLoomAccess, {})
  return { search: new FaberLoomSearch({ grants: ctx.faberloomAccess, ...options }), access: ctx.faberloomAccess }
}

/** One requester; the owner acting directly over its own Space by default. */
function requester(overrides: Partial<SearchRequester> = {}): SearchRequester {
  return { ownerId: OWNER, companyId: COMPANY, spaces: [SPACE_OWN], agentId: null, admin: false, ...overrides }
}

/** One row a test catalog offers. */
interface RowSpec {
  readonly id: string
  readonly group: SearchGroup
  readonly scope: SearchScope
  readonly title?: string
  readonly fragment?: string
  readonly requiresGrant?: string
  readonly control?: string
  readonly label?: string
  readonly mode?: 'control' | 'view'
}

/** Build a catalog from row specs, reporting every materialized row. */
function catalogOf(id: string, specs: readonly RowSpec[], onRead?: (rowId: string) => void): SearchCatalog {
  return {
    id,
    list: () => specs.map(spec => ({
      id: spec.id,
      group: spec.group,
      scope: spec.scope,
      requiresGrant: spec.requiresGrant ?? null,
      destination: {
        mode: spec.mode ?? 'control',
        control: spec.control ?? 'P13',
        label: spec.label ?? 'Decidir',
        spaceId: spec.scope.spaceId ?? null,
        resourceId: spec.id,
      },
      materialize: () => {
        onRead?.(spec.id)
        return { title: spec.title ?? spec.id, ...spec.fragment === undefined ? {} : { fragment: spec.fragment } }
      },
    })),
  }
}

/** One result group, always present in a search answer. */
function groupOf(results: SearchResults, group: SearchGroup): SearchGroupResult {
  const found = results.groups.find(entry => entry.group === group)
  if (found === undefined) throw new Error(`group ${group} is missing`)
  return found
}

/** The only row of one group; fails the test when the group holds zero or several. */
function onlyRow(results: SearchResults, group: SearchGroup): SearchResultRow {
  const rows = groupOf(results, group).results
  expect(rows).toHaveLength(1)
  const row = rows[0]
  if (row === undefined) throw new Error(`group ${group} is empty`)
  return row
}

describe('W3.3 Ctrl+K authority', () => {
  it('finds the same phrase only in the own space across title, file, and session', async () => {
    const readRows: string[] = []
    const listedSpaces: string[] = []
    const readTitles: string[] = []
    const files = {
      async listFiles(spaceId: string) {
        listedSpaces.push(spaceId)
        return [{ id: `f-${spaceId}`, name: 'Proforma 7512.pdf' }]
      },
    }
    const sessions = {
      async listSessions() {
        return [
          { header: { id: 's-propia', cwd: '/espacios/propio', createdAt: 1 } },
          { header: { id: 's-ajena', cwd: '/espacios/ajeno', createdAt: 2 } },
        ]
      },
      async readTitle(sessionId: string) {
        readTitles.push(sessionId)
        return { title: sessionId === 's-propia' ? 'Proforma 7512 aprobada' : 'Proforma 7512 del otro espacio' }
      },
    }
    const { search } = await harness({
      catalogs: [
        catalogOf('board', [
          { id: 't-propia', group: 'TAREAS', scope: { spaceId: SPACE_OWN }, title: 'Proforma 7512', fragment: 'Marluvas' },
          { id: 't-ajena', group: 'TAREAS', scope: { spaceId: SPACE_FOREIGN }, title: 'Proforma 7512', fragment: 'Sonepar' },
        ], rowId => readRows.push(rowId)),
        spaceFileCatalog({ files }),
        sessionSearchCatalog({
          sessions,
          spaceOf: session => session.header.cwd === '/espacios/propio' ? SPACE_OWN : SPACE_FOREIGN,
        }),
      ],
    })

    const results = await search.search(requester(), 'proforma 7512')

    expect(groupOf(results, 'TAREAS').results.map(row => row.id)).toEqual(['t-propia'])
    expect(groupOf(results, 'TAREAS').count).toBe(1)
    expect(groupOf(results, 'ARCHIVOS').results.map(row => row.id)).toEqual([`file:f-${SPACE_OWN}`])
    expect(groupOf(results, 'ARCHIVOS').count).toBe(1)
    expect(groupOf(results, 'SESIONES').results.map(row => row.id)).toEqual(['session:s-propia'])
    expect(groupOf(results, 'SESIONES').count).toBe(1)
    // The foreign candidate never runs its accessor, so its phrase, fragment, and count are absent.
    expect(readRows).toEqual(['t-propia'])
    expect(listedSpaces).toEqual([SPACE_OWN])
    expect(readTitles).toEqual(['s-propia'])
  })

  it('gives a restricted agent no row it cannot open, even inside a visible space', async () => {
    const readRows: string[] = []
    const { search } = await harness({
      catalogs: [catalogOf('board', [
        { id: 't-agente-b', group: 'TAREAS', scope: { spaceId: SPACE_OWN, agentId: 'agente-b' }, title: 'Llamar a Sonepar' },
      ], rowId => readRows.push(rowId))],
    })

    const restricted = await search.search(requester({ agentId: 'agente-a' }), 'llamar')
    expect(groupOf(restricted, 'TAREAS').results).toEqual([])
    expect(groupOf(restricted, 'TAREAS').count).toBe(0)
    expect(readRows).toEqual([])

    const ownerRows = await search.search(requester(), 'llamar')
    expect(onlyRow(ownerRows, 'TAREAS').id).toBe('t-agente-b')
    expect(readRows).toEqual(['t-agente-b'])
  })

  it('keeps the administration separate: a non-admin does not see the row at all', async () => {
    const readRows: string[] = []
    const { search } = await harness({
      catalogs: [catalogOf('admin', [
        { id: 'cfg-usuarios', group: 'CONFIGURAR', scope: { adminOnly: true }, title: 'Usuarios y roles', mode: 'view', control: 'config-usuarios', label: 'Configurar' },
      ], rowId => readRows.push(rowId))],
    })

    const member = await search.search(requester(), 'usuarios y roles')
    expect(groupOf(member, 'CONFIGURAR').results).toEqual([])
    expect(groupOf(member, 'CONFIGURAR').count).toBe(0)
    expect(member.groups.flatMap(entry => entry.results).map(row => row.id)).toEqual([])
    expect(readRows).toEqual([])

    const admin = await search.search(requester({ admin: true }), 'usuarios y roles')
    expect(onlyRow(admin, 'CONFIGURAR').id).toBe('cfg-usuarios')
  })

  it('keeps a blocked action in place with a lock and a reason, and hides the foreign one', async () => {
    const readRows: string[] = []
    const action = 'faberloom.board.approve'
    const { search, access } = await harness({
      catalogs: [catalogOf('board', [
        { id: 'aprobar-propia', group: 'ACCIONES', scope: { spaceId: SPACE_OWN }, title: 'Aprobar proforma', requiresGrant: action },
        { id: 'aprobar-ajena', group: 'ACCIONES', scope: { spaceId: SPACE_FOREIGN }, title: 'Aprobar proforma', requiresGrant: action },
      ], rowId => readRows.push(rowId))],
    })
    const owner = requester()

    const blocked = onlyRow(await search.search(owner, 'aprobar proforma'), 'ACCIONES')
    expect(blocked.blocked?.reason).toBe(`Falta tu autorización para «${action}».`)
    expect(blocked.destination).toMatchObject({ mode: 'control', control: 'P13', label: 'Decidir' })
    expect(readRows).toEqual(['aprobar-propia'])

    expect(await search.open(owner, blocked)).toEqual({
      status: 'BLOCKED',
      reason: `Falta tu autorización para «${action}».`,
    })

    await access.grant(OWNER, { action, context: SPACE_OWN })
    const open = onlyRow(await search.search(owner, 'aprobar proforma'), 'ACCIONES')
    expect(open.blocked).toBeNull()
    expect(await search.open(owner, open)).toEqual({
      status: 'OPENED',
      destination: { mode: 'control', control: 'P13', label: 'Decidir', spaceId: SPACE_OWN, resourceId: 'aprobar-propia' },
    })
  })

  it('revalidates on open and drops the recent query after the space is withdrawn', async () => {
    const { search } = await harness({
      catalogs: [catalogOf('board', [
        { id: 't-7512', group: 'TAREAS', scope: { spaceId: SPACE_OWN }, title: 'Aprobar proforma 7512' },
      ])],
    })
    const owner = requester()
    const withAccess = onlyRow(await search.search(owner, 'aprobar proforma'), 'TAREAS')

    expect(await search.open(owner, withAccess)).toMatchObject({ status: 'OPENED' })
    expect(await search.recent(owner)).toHaveLength(1)

    const withdrawn = requester({ spaces: [] })
    expect(await search.open(withdrawn, withAccess)).toEqual({
      status: 'REVOKED',
      code: 'SEARCH_SPACE_FOREIGN',
      reason: 'Ese espacio no está a tu alcance.',
    })
    expect(await search.recent(withdrawn)).toEqual([])
    expect(await search.recent(owner)).toHaveLength(1)
  })

  it('locks an action again when its grant is revoked after the search', async () => {
    const action = 'mail.send'
    const { search, access } = await harness({
      catalogs: [catalogOf('mail', [
        { id: 'enviar', group: 'ACCIONES', scope: { spaceId: SPACE_OWN }, title: 'Enviar cotización', requiresGrant: action },
      ])],
    })
    const owner = requester()
    const grant = await access.grant(OWNER, { action, context: SPACE_OWN })
    const row = onlyRow(await search.search(owner, 'enviar cotización'), 'ACCIONES')
    expect(row.blocked).toBeNull()
    expect(await search.open(owner, row)).toMatchObject({ status: 'OPENED' })

    await access.revokeGrant(OWNER, grant.id)
    expect(await search.open(owner, row)).toEqual({
      status: 'BLOCKED',
      reason: `Se retiró tu autorización para «${action}».`,
    })
  })

  it('never reads a foreign candidate, so authorizing after materialization cannot pass', async () => {
    const readRows: string[] = []
    const { search } = await harness({
      catalogs: [catalogOf('mixed', [
        { id: 'mio', group: 'ARCHIVOS', scope: { spaceId: SPACE_OWN }, title: 'Contrato 7512.pdf' },
        { id: 'ajeno', group: 'ARCHIVOS', scope: { spaceId: SPACE_FOREIGN }, title: 'Contrato 7512.pdf' },
        { id: 'otra-empresa', group: 'TAREAS', scope: { companyId: 'sonepar' }, title: 'Contrato 7512' },
        { id: 'otro-agente', group: 'TAREAS', scope: { spaceId: SPACE_OWN, agentId: 'agente-b' }, title: 'Contrato 7512' },
      ], rowId => readRows.push(rowId))],
    })

    const results = await search.search(requester({ agentId: 'agente-a' }), 'contrato 7512')

    expect(results.groups.flatMap(entry => entry.results).map(row => row.id)).toEqual(['mio'])
    expect(readRows).toEqual(['mio'])
    expect(groupOf(results, 'ARCHIVOS').count).toBe(1)
    expect(groupOf(results, 'TAREAS').count).toBe(0)
  })

  it('opens the canonical control for the phrase and never an action of its own', async () => {
    const { search } = await harness({
      catalogs: [
        catalogOf('board', [
          { id: 'decidir-7512', group: 'ACCIONES', scope: { spaceId: SPACE_OWN }, title: 'Aprobar proforma 7512', control: 'P13', label: 'Decidir' },
        ]),
        catalogOf('routines', [
          { id: 'recordarme', group: 'ACCIONES', scope: {}, title: 'Recordarme', control: 'P03', label: 'Recordatorio' },
        ]),
        catalogOf('views', [
          { id: 'ver-mesa', group: 'TAREAS', scope: { spaceId: SPACE_OWN }, title: 'Proforma 7512 en la Mesa', mode: 'view', control: 'mesa', label: 'Ver la Mesa' },
        ]),
      ],
    })
    const owner = requester()

    const decide = await search.open(owner, onlyRow(await search.search(owner, 'aprobar proforma 7512'), 'ACCIONES'))
    expect(decide).toEqual({
      status: 'OPENED',
      destination: { mode: 'control', control: 'P13', label: 'Decidir', spaceId: SPACE_OWN, resourceId: 'decidir-7512' },
    })

    const remind = await search.open(owner, onlyRow(await search.search(owner, 'recordarme'), 'ACCIONES'))
    expect(remind).toMatchObject({ status: 'OPENED', destination: { control: 'P03' } })

    // A query that only matches a view opens the view: the seam returns a destination and runs nothing.
    const view = await search.open(owner, onlyRow(await search.search(owner, 'proforma 7512 mesa'), 'TAREAS'))
    expect(view).toMatchObject({ status: 'OPENED', destination: { mode: 'view', control: 'mesa' } })
  })

  it('finds every Ctrl+K and Configurar capability by name, only with access', async () => {
    const inventory: readonly RowSpec[] = [
      { id: 'aprobar-proforma', group: 'ACCIONES', scope: { spaceId: SPACE_OWN }, title: 'Aprobar proforma', control: 'P13', label: 'Decidir' },
      { id: 'recordarme', group: 'ACCIONES', scope: { spaceId: SPACE_OWN }, title: 'Recordarme', control: 'P03', label: 'Recordatorio' },
      { id: 'enviar-cotizacion', group: 'ACCIONES', scope: { spaceId: SPACE_OWN }, title: 'Enviar cotización', requiresGrant: 'mail.send', control: 'P13', label: 'Decidir' },
      { id: 'pausar-rutina', group: 'ACCIONES', scope: { spaceId: SPACE_OWN }, title: 'Pausar rutina', control: 'P11', label: 'Pausar' },
      { id: 'archivar-pedido', group: 'TAREAS', scope: { spaceId: SPACE_OWN }, title: 'Archivar pedido', control: 'P07', label: 'Archivar' },
      { id: 'compartir-espacio', group: 'ACCIONES', scope: { spaceId: SPACE_OWN }, title: 'Compartir espacio', control: 'P09', label: 'Compartir' },
      { id: 'exportar-contexto', group: 'ACCIONES', scope: { spaceId: SPACE_OWN }, title: 'Exportar contexto', control: 'P21', label: 'Exportar' },
      { id: 'conectar-correo', group: 'ACCIONES', scope: { spaceId: SPACE_OWN }, title: 'Conectar correo', control: 'P05', label: 'Conectar' },
      { id: 'importar-respaldo', group: 'ACCIONES', scope: { spaceId: SPACE_OWN }, title: 'Importar respaldo', control: 'P27', label: 'Importar' },
      { id: 'config-usuarios', group: 'CONFIGURAR', scope: { adminOnly: true }, title: 'Usuarios y roles', mode: 'view', control: 'config-usuarios', label: 'Configurar' },
      { id: 'config-empresas', group: 'CONFIGURAR', scope: { adminOnly: true }, title: 'Administración de empresas', mode: 'view', control: 'config-empresas', label: 'Configurar' },
      { id: 'config-credenciales', group: 'CONFIGURAR', scope: { adminOnly: true }, title: 'Credenciales', mode: 'view', control: 'config-credenciales', label: 'Configurar' },
      { id: 'config-autonomia', group: 'CONFIGURAR', scope: { adminOnly: true }, title: 'Reglas de autonomía', mode: 'view', control: 'config-autonomia', label: 'Configurar' },
    ]
    const { search } = await harness({ catalogs: [catalogOf('inventario', inventory)] })
    const entitled = requester({ admin: true })
    const unentitled = requester({ spaces: [] })

    for (const spec of inventory) {
      const name = spec.title ?? spec.id
      const found = await search.search(entitled, name)
      const row = found.groups.flatMap(entry => entry.results).find(entry => entry.id === spec.id)
      expect(row, `«${name}» must be reachable`).toBeDefined()
      expect(row?.group).toBe(spec.group)
      expect(row?.destination.control).toBe(spec.control)

      const hidden = await search.search(unentitled, name)
      expect(hidden.groups.flatMap(entry => entry.results).map(entry => entry.id)).not.toContain(spec.id)
    }
  })

  it('bounds the group rows, declares truncation, and mounts catalogs after construction', async () => {
    const { search } = await harness({ groupLimit: 1, recentLimit: 2 })
    const catalog = catalogOf('late', [
      { id: 'a', group: 'ARCHIVOS', scope: { spaceId: SPACE_OWN }, title: 'Contrato 1' },
      { id: 'b', group: 'ARCHIVOS', scope: { spaceId: SPACE_OWN }, title: 'Contrato 2' },
    ])
    const dispose = search.register(catalog)
    const owner = requester()

    const first = await search.search(owner, 'contrato')
    expect(groupOf(first, 'ARCHIVOS').count).toBe(1)
    expect(groupOf(first, 'ARCHIVOS').truncated).toBe(true)
    expect(groupOf(first, 'ARCHIVOS').results.map(row => row.id)).toEqual(['a'])

    dispose()
    expect((await search.search(owner, 'contrato')).groups.flatMap(entry => entry.results)).toEqual([])

    const keep = search.register(catalogOf('recent', [
      { id: 'r1', group: 'TAREAS', scope: { spaceId: SPACE_OWN }, title: 'Contrato 1' },
      { id: 'r2', group: 'TAREAS', scope: { spaceId: SPACE_OWN }, title: 'Contrato 2' },
      { id: 'r3', group: 'TAREAS', scope: { spaceId: SPACE_OWN }, title: 'Contrato 3' },
    ]))
    await search.search(owner, 'contrato 1')
    await search.search(owner, 'contrato 2')
    await search.search(owner, 'contrato 3')
    expect((await search.recent(owner)).map(entry => entry.query)).toEqual(['contrato 3', 'contrato 2'])
    keep()
  })
})
