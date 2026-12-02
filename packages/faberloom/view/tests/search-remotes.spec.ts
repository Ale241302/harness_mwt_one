/**
 * W3.3 · the `Ctrl+K` projection behind the view Remote.
 *
 * The remote authorizes every candidate before it reads a title, so a resource
 * the requester cannot open contributes neither a row nor a count. `searchOpen`
 * resolves the row from the answer the search produced — never from a browser
 * echo — and revalidates it, so access withdrawn after the search answers
 * `REVOKED` with its typed code.
 */
import { describe, expect, it, vi } from 'vitest'
import type { SearchCatalog, SearchGrantChecker, SearchRequester } from '@deepseek-ai/dsh-faberloom-access'
import {
  boardCatalog, configCatalog, CtrlKSearch, mailCatalog, sessionCatalog, spaceFilesCatalog,
  type CtrlKBoardRow, type CtrlKFile,
} from '../src/ctrl-k.ts'
import type { FaberLoomSearchPage } from '../src/types.ts'

/** One board row, pending a decision unless the case says otherwise. */
function boardRow(overrides: Partial<CtrlKBoardRow> = {}): CtrlKBoardRow {
  return {
    id: 'item-1',
    title: 'Proforma PF 7512-2026 v2 · Distribuidora Pacífico',
    status: 'waiting_approval',
    spaceId: 'sp-own',
    companyId: 'co-1',
    assigneeId: null,
    archivedAt: null,
    actionType: 'mesa.decide',
    ...overrides,
  }
}

/** The requester of the good case: one own Space, no acting agent, no admin role. */
function requester(overrides: Partial<SearchRequester> = {}): SearchRequester {
  return {
    ownerId: 'alvaro@muitowork.com',
    companyId: 'co-1',
    spaces: ['sp-own'],
    agentId: null,
    admin: false,
    ...overrides,
  }
}

/** A grant check that always refuses, with the reason the dialog prints. */
function refusingGrants(): SearchGrantChecker {
  return { check: async () => ({ allowed: false, reason: 'NO_GRANT', grantId: null }) }
}

/** A grant check that always accepts. */
function allowingGrants(): SearchGrantChecker {
  return { check: async () => ({ allowed: true, reason: 'GRANTED', grantId: 'grant-1' }) }
}

/** The rows of one group, or an empty list when the group is absent. */
function rowsOf(page: FaberLoomSearchPage, group: FaberLoomSearchPage['groups'][number]['group']): readonly { id: string; title: string; where: string; blockedReason: string | null }[] {
  return page.groups.find(entry => entry.group === group)?.results ?? []
}

/** The requester's spaces plus the catalogs the requester may actually read. */
function catalogsFor(
  spaces: readonly { id: string; title: string }[],
  items: readonly CtrlKBoardRow[],
  readable: readonly { id: string; title: string }[] = spaces,
): {
  readonly catalogs: readonly SearchCatalog[]
  readonly asked: readonly string[]
} {
  const asked: string[] = []
  const listFiles = async (spaceId: string): Promise<readonly CtrlKFile[]> => {
    asked.push(spaceId)
    return spaceId === 'sp-own'
      ? [{ id: 'f-1', name: 'PF_7512-2026_v2.pdf' }]
      : [{ id: 'f-2', name: 'PF ajena 7512.pdf' }]
  }
  const titles = new Map(spaces.map(space => [space.id, space.title]))
  return {
    catalogs: [
      boardCatalog(items, titles),
      mailCatalog([]),
      spaceFilesCatalog(readable, listFiles),
      configCatalog(readable),
    ],
    asked,
  }
}

describe('search · authority before text', () => {
  it('returns no foreign row and no foreign count, and never reads a foreign file list', async () => {
    const own = boardRow()
    const foreign = boardRow({ id: 'item-2', title: 'Proforma 7512 de Botas Andina', spaceId: 'sp-foreign' })
    const { catalogs, asked } = catalogsFor(
      [{ id: 'sp-own', title: 'Calzados Serra Alta' }, { id: 'sp-foreign', title: 'Botas Andina' }],
      [own, foreign],
      [{ id: 'sp-own', title: 'Calzados Serra Alta' }],
    )
    const search = new CtrlKSearch({ grants: allowingGrants(), catalogs: () => catalogs })

    const page = await search.search(requester(), '7512')

    expect(rowsOf(page, 'ACCIONES').map(row => row.id)).toEqual(['action:item-1'])
    expect(rowsOf(page, 'TAREAS').map(row => row.id)).toEqual(['task:item-1'])
    expect(rowsOf(page, 'ARCHIVOS').map(row => row.title)).toEqual(['PF_7512-2026_v2.pdf'])
    // The count comes from the returned rows: the foreign item and file add nothing.
    for (const group of page.groups) expect(group.count).toBe(group.results.length)
    const titles = page.groups.flatMap(group => group.results.map(row => row.title))
    expect(titles.some(title => title.includes('Andina'))).toBe(false)
    // Only the Space the requester can open is asked for its files.
    expect(asked).toEqual(['sp-own'])
  })

  it('gives a restricted agent no row of another agent, while the owner sees it', async () => {
    const mine = boardRow({ id: 'item-a', title: 'Proforma del agente A', assigneeId: 'agent-a' })
    const other = boardRow({ id: 'item-b', title: 'Proforma del agente B', assigneeId: 'agent-b' })
    const { catalogs } = catalogsFor([{ id: 'sp-own', title: 'Calzados Serra Alta' }], [mine, other])
    const search = new CtrlKSearch({ grants: allowingGrants(), catalogs: () => catalogs })

    const scoped = await search.search(requester({ agentId: 'agent-a' }), 'proforma')
    expect(rowsOf(scoped, 'TAREAS').map(row => row.id)).toEqual(['task:item-a'])

    const owner = await search.search(requester(), 'proforma')
    expect(rowsOf(owner, 'TAREAS').map(row => row.id)).toEqual(['task:item-a', 'task:item-b'])
  })

  it('keeps an action whose grant is missing with its reason, and opens it only once granted', async () => {
    const { catalogs } = catalogsFor([{ id: 'sp-own', title: 'Calzados Serra Alta' }], [boardRow()])
    const refused = new CtrlKSearch({ grants: refusingGrants(), catalogs: () => catalogs })
    const page = await refused.search(requester(), 'proforma')

    const action = rowsOf(page, 'ACCIONES')[0]
    expect(action?.blockedReason).toContain('Falta tu autorización')
    await expect(refused.open(requester(), { id: 'action:item-1', group: 'ACCIONES' }))
      .resolves.toMatchObject({ status: 'BLOCKED', control: null })

    const allowed = new CtrlKSearch({ grants: allowingGrants(), catalogs: () => catalogs })
    await allowed.search(requester(), 'proforma')
    await expect(allowed.open(requester(), { id: 'action:item-1', group: 'ACCIONES' }))
      .resolves.toMatchObject({ status: 'OPENED', control: 'P13', mode: 'control', label: 'Abre el caso con Decidir' })
  })

  it('keeps administration rows away from a member and shows them to an administrator', async () => {
    const { catalogs } = catalogsFor([{ id: 'sp-own', title: 'Calzados Serra Alta' }], [])
    const search = new CtrlKSearch({ grants: allowingGrants(), catalogs: () => catalogs })

    const member = await search.search(requester(), 'conexiones')
    expect(rowsOf(member, 'CONFIGURAR').map(row => row.title)).toEqual([])

    const admin = await search.search(requester({ admin: true }), 'conexiones')
    expect(rowsOf(admin, 'CONFIGURAR').map(row => row.title)).toEqual(['Conexiones'])
  })

  it('finds a Configurar destination only through a Space the requester opens', async () => {
    const { catalogs } = catalogsFor([{ id: 'sp-own', title: 'Calzados Serra Alta' }], [])
    const search = new CtrlKSearch({ grants: allowingGrants(), catalogs: () => catalogs })

    const page = await search.search(requester(), 'plantilla de proforma')

    expect(rowsOf(page, 'CONFIGURAR').map(row => row.title)).toEqual(['Plantilla de proforma · Calzados Serra Alta'])
    expect(rowsOf(page, 'CONFIGURAR')[0]?.where).toBe('Configurar › Lo que sabe el espacio')
  })
})

describe('searchOpen · revalidation', () => {
  it('answers REVOKED with the typed code once the Space leaves the requester', async () => {
    const { catalogs } = catalogsFor([{ id: 'sp-own', title: 'Calzados Serra Alta' }], [boardRow()])
    const search = new CtrlKSearch({ grants: allowingGrants(), catalogs: () => catalogs })
    await search.search(requester(), 'proforma')

    const withdrawn = requester({ spaces: [] })
    await expect(search.open(withdrawn, { id: 'task:item-1', group: 'TAREAS' }))
      .resolves.toMatchObject({ status: 'REVOKED', code: 'SEARCH_SPACE_FOREIGN', reason: 'Ese espacio no está a tu alcance.' })
  })

  it('answers REVOKED for a row this service never authorized', async () => {
    const { catalogs } = catalogsFor([{ id: 'sp-own', title: 'Calzados Serra Alta' }], [boardRow()])
    const search = new CtrlKSearch({ grants: allowingGrants(), catalogs: () => catalogs })
    await search.search(requester(), 'proforma')

    await expect(search.open(requester(), { id: 'action:foreign', group: 'ACCIONES' }))
      .resolves.toMatchObject({ status: 'REVOKED', code: 'SEARCH_RESULT_EXPIRED' })
    await expect(search.open(requester(), { id: 'task:item-1', group: 'OTRO' }))
      .resolves.toMatchObject({ status: 'REVOKED', code: 'SEARCH_RESULT_EXPIRED' })
  })
})

describe('recent · current authority', () => {
  it('drops a recent phrase once its Space leaves the requester', async () => {
    const { catalogs } = catalogsFor([{ id: 'sp-own', title: 'Calzados Serra Alta' }], [boardRow()])
    const search = new CtrlKSearch({ grants: allowingGrants(), catalogs: () => catalogs })
    await search.search(requester(), 'proforma')

    const recent = await search.recent(requester())
    expect(recent.map(entry => entry.query)).toEqual(['proforma'])
    expect(recent[0]?.count).toBeGreaterThan(0)
    await expect(search.recent(requester({ spaces: [] }))).resolves.toEqual([])
  })
})

describe('session and mail catalogs', () => {
  it('scopes a Session to its Space and folds its title only after authority', async () => {
    const readTitle = vi.fn(async (sessionId: string) => ({ title: sessionId === 's-own' ? '«Ya pediste esto otras veces.»' : 'Título ajeno' }))
    const catalog = sessionCatalog(
      {
        listSessions: async () => [
          { header: { id: 's-own', cwd: '/spaces/own', createdAt: 1 } },
          { header: { id: 's-foreign', cwd: '/spaces/foreign', createdAt: 2 } },
        ],
        readTitle,
      },
      session => session.header.id === 's-own' ? 'sp-own' : null,
    )
    const search = new CtrlKSearch({ grants: allowingGrants(), catalogs: () => [catalog] })

    const page = await search.search(requester(), 'pediste')

    expect(rowsOf(page, 'SESIONES').map(row => row.id)).toEqual(['session:s-own'])
    expect(readTitle.mock.calls.map(call => call[0])).toEqual(['s-own'])
  })

  it('lists the owner inbox envelopes as TAREAS rows with their sender', async () => {
    const catalog = mailCatalog([{
      id: '1:42',
      connectionId: '1',
      account: 'ventas@muitowork.com',
      messageId: null,
      from: 'Lucía Prado',
      to: null,
      cc: null,
      subject: 'RE: OC 900412 CALZADOS SERRA ALTA',
      date: '2026-11-24T09:00:00Z',
      references: null,
      seen: true,
    }])
    const search = new CtrlKSearch({ grants: allowingGrants(), catalogs: () => [catalog] })

    const page = await search.search(requester(), 'oc 900412')

    expect(rowsOf(page, 'TAREAS')).toHaveLength(1)
    expect(rowsOf(page, 'TAREAS')[0]?.where).toContain('Correo · Lucía Prado')
  })
})
