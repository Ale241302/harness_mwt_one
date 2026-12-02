/**
 * W3.4 / CA-13 · "Conversar" uses the Space's own conversation area and the
 * same authority as every other Space read.
 *
 * Opening the conversation resolves the Space through `faberloomSpaces.get`,
 * the one rule that decides owner, member, admin, and grant. A user without the
 * Space gets no workspace and no session; a member whose grant was revoked
 * loses it at open, because the authority is checked again at that moment.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Context } from '@deepseek-ai/cordis'
import { FaberLoomViewService } from '../src/index.ts'

const spaces: string[] = []

afterEach(() => {
  for (const folder of spaces.splice(0)) rmSync(folder, { recursive: true, force: true })
})

/** A real folder the Space's area points at. */
function folder(name: string): string {
  const dir = join(mkdtempSync(join(tmpdir(), 'faberloom-conversation-')), name)
  mkdirSync(dir, { recursive: true })
  spaces.push(join(dir, '..'))
  return dir
}

/** The service graph `openSpaceWorkspace` and `spaceWorkspace` touch. */
function harness(options: {
  readonly reader: string
  readonly allowed: Set<string>
  readonly spaceFolder: string
  readonly ownerFolder: string
}) {
  const space = {
    id: 'sp-1',
    title: 'SICOP',
    ownerId: 'owner@muitowork.com',
    parentId: null,
    workspaceId: 'ws-space',
  }
  const spaceWorkspace = { id: 'ws-space', title: 'SICOP', path: options.spaceFolder, sessionIds: ['s-space'] }
  const ownerWorkspace = { id: 'ws-owner', title: 'Mi espacio', path: options.ownerFolder, sessionIds: ['s-owner'] }
  const get = vi.fn(async (actor: { readonly id: string }) => {
    if (!options.allowed.has(actor.id)) throw new Error('faberloom: space access denied')
    return space
  })
  const registry = {
    list: () => [ownerWorkspace, spaceWorkspace],
    get: (id: string) => [ownerWorkspace, spaceWorkspace].find(workspace => workspace.id === id),
    create: vi.fn(async (path: string, title?: string) => ({
      id: 'ws-new', title: title ?? path, path, sessionIds: [] as string[],
    })),
  }
  const ctx = {
    faberloomSpaces: { get, resolveWorkdir: vi.fn(async () => ({ ref: 'fw_sicop' })) },
    provide: () => {},
    reflect: { provide: () => {} },
    effect: (run: () => unknown) => { run(); return () => {} },
    on: vi.fn(() => () => {}),
    logger: { warn: vi.fn(), info: vi.fn() },
    get: (name: string) => name === 'workspaceRegistry' ? registry : undefined,
  } as unknown as Context
  const view = new FaberLoomViewService(ctx, {
    ownerId: options.reader,
    role: 'client_b2b',
    readOnly: false,
  })
  return { view, get, registry, spaceWorkspace, ownerWorkspace }
}

describe('W3.4 · Conversar uses the Space session and its authority', () => {
  it('opens the Space own area, not the reader personal workspace', async () => {
    const spaceFolder = folder('SICOP')
    const ownerFolder = folder('mi-espacio')
    const { view, get, registry, spaceWorkspace, ownerWorkspace } = harness({
      reader: 'member@muitowork.com',
      allowed: new Set(['member@muitowork.com']),
      spaceFolder,
      ownerFolder,
    })

    const opened = await view.openSpaceWorkspace('sp-1')

    expect(opened).toEqual({ registered: true, workspaceId: 'ws-space', title: 'SICOP', sessions: 1 })
    expect(opened.workspaceId).not.toBe('ws-owner')
    // The conversation is the Space's own session, not the reader's personal one.
    expect(spaceWorkspace.sessionIds).toEqual(['s-space'])
    expect(ownerWorkspace.sessionIds).toEqual(['s-owner'])
    expect(get).toHaveBeenCalledWith(expect.objectContaining({ id: 'member@muitowork.com' }), 'sp-1')
    expect(registry.create).not.toHaveBeenCalled()

    // The read path resolves the same area and the same session count.
    const read = await view.spaceWorkspace('sp-1')
    expect(read).toMatchObject({ registered: true, workspaceId: 'ws-space', sessions: 1 })
  })

  it('gives a user without the Space no workspace and no session', async () => {
    const { view, get, registry } = harness({
      reader: 'intruder@muitowork.com',
      allowed: new Set(['member@muitowork.com']),
      spaceFolder: folder('SICOP'),
      ownerFolder: folder('mi-espacio'),
    })

    await expect(view.openSpaceWorkspace('sp-1')).rejects.toThrow(/space access denied/u)
    await expect(view.spaceWorkspace('sp-1')).rejects.toThrow(/space access denied/u)
    expect(registry.create).not.toHaveBeenCalled()
    // The open and the read both asked the one authority; neither inferred a
    // Space from a folder or from the reader's own workspace.
    expect(get).toHaveBeenCalledTimes(2)
  })

  it('lets a revoked member read the Space before revocation and loses it at open afterwards', async () => {
    const allowed = new Set(['member@muitowork.com'])
    const { view, get, registry } = harness({
      reader: 'member@muitowork.com',
      allowed,
      spaceFolder: folder('SICOP'),
      ownerFolder: folder('mi-espacio'),
    })

    expect((await view.openSpaceWorkspace('sp-1')).workspaceId).toBe('ws-space')
    const callsBefore = get.mock.calls.length

    allowed.delete('member@muitowork.com')
    await expect(view.openSpaceWorkspace('sp-1')).rejects.toThrow(/space access denied/u)
    // The second open asked again instead of reusing the first answer.
    expect(get.mock.calls.length).toBe(callsBefore + 1)
    expect(registry.create).not.toHaveBeenCalled()
  })
})
