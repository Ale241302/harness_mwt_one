// @vitest-environment node
/**
 * The remote list is complete: the central API caps a page at 200 rows, so a
 * 1.500-row Mesa needs eight pages. Reading them one after another cost one
 * round trip per page and made the panel wait seconds; the adapter now reads a
 * window of pages together and stops at the first short page.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createBoardRemoteAdapter } from '../src/remote-adapter.ts'

const TOKEN = `${Buffer.from(JSON.stringify({
  email: 'owner@mwt.test',
  tenantId: 'tenant-1',
  role: 'owner',
})).toString('base64')}.sig`

/** One row as the central API serializes it. */
function row(id: string): Record<string, unknown> {
  return {
    id,
    tenantId: 'tenant-1',
    ownerId: 'owner@mwt.test',
    spaceId: null,
    businessKey: id,
    state: 'PENDIENTE_CRITERIO',
    rowVersion: 1,
    title: `Item ${id}`,
    evidence: [],
    payload: {},
    runId: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  }
}

/** A response the adapter can read, without a real socket. */
function answer(items: readonly Record<string, unknown>[]): Response {
  return {
    status: 200,
    ok: true,
    headers: new Headers(),
    text: async () => JSON.stringify({ items }),
  } as unknown as Response
}

/** Serve a board of `total` rows in pages of 200, recording concurrency. */
function paged(total: number): { fetch: typeof fetch; peak: () => number; offsets: number[] } {
  let inFlight = 0
  let highest = 0
  const offsets: number[] = []
  const serve: typeof fetch = async (input) => {
    inFlight += 1
    highest = Math.max(highest, inFlight)
    const url = new URL(String(input))
    const offset = Number(url.searchParams.get('offset') ?? '0')
    const limit = Math.min(200, Number(url.searchParams.get('limit') ?? '50'))
    offsets.push(offset)
    await new Promise((resolve) => { setTimeout(resolve, 1) })
    inFlight -= 1
    const items: Record<string, unknown>[] = []
    for (let index = offset; index < Math.min(total, offset + limit); index += 1) {
      items.push(row(`item-${String(index)}`))
    }
    return answer(items)
  }
  return { fetch: serve, peak: () => highest, offsets }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('remote adapter list', () => {
  it('reads a 1.500-row board in parallel windows and never truncates it', async () => {
    const pages = paged(1555)
    vi.stubGlobal('fetch', pages.fetch)
    const adapter = createBoardRemoteAdapter({ baseUrl: 'https://mesa.test', token: TOKEN })

    const items = await adapter.list(undefined as never)

    expect(items).toHaveLength(1555)
    expect(new Set(items.map(item => item.id)).size).toBe(1555)
    // The first window asks for several pages at once instead of one at a time.
    expect(pages.peak()).toBeGreaterThan(1)
    expect(pages.offsets).toContain(200)
    expect(pages.offsets).toContain(600)
  })

  it('collapses a row that a page shift repeats', async () => {
    const fetch = async (input: string | URL | Request): Promise<Response> => {
      const offset = Number(new URL(String(input)).searchParams.get('offset') ?? '0')
      if (offset === 0) {
        return answer(Array.from({ length: 200 }, (_, index) => row(`item-${String(index)}`)))
      }
      if (offset === 200) {
        // A row inserted at the head moved the window by one.
        return answer(Array.from({ length: 200 }, (_, index) => row(`item-${String(index + 199)}`)))
      }
      return answer([])
    }
    vi.stubGlobal('fetch', fetch)
    const adapter = createBoardRemoteAdapter({ baseUrl: 'https://mesa.test', token: TOKEN })

    const items = await adapter.list(undefined as never)

    expect(items).toHaveLength(399)
    expect(new Set(items.map(item => item.id)).size).toBe(399)
  })
})
