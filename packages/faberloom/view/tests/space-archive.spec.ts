import { afterEach, describe, expect, it, vi } from 'vitest'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Context } from '@deepseek-ai/cordis'
import { FaberLoomViewService } from '../src/index.ts'

const OWNER = 'owner@muitowork.com'
const roots: string[] = []

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true })
})

function fixture(): string {
  const root = mkdtempSync(join(tmpdir(), 'faberloom-archive-'))
  roots.push(root)
  return root
}

/** The minimal service graph the archive gesture touches. */
function harness(options: { canManage?: (id: string) => boolean } = {}) {
  const area = fixture()
  const spaces = {
    get: vi.fn(async (_actor: unknown, id: string) => ({
      id,
      ownerId: OWNER,
      title: 'Espacio',
      parentId: null,
      workspaceId: 'w1',
    })),
    canManage: vi.fn(async (_actor: unknown, id: string) => options.canManage?.(id) ?? true),
  }
  const registry = {
    get: vi.fn((id: string) => ({
      id,
      path: area,
      title: 'Espacio',
      sessionIds: [] as string[],
    })),
    list: () => [{ id: 'w1', path: area, title: 'Espacio', sessionIds: [] as string[] }],
  }
  const ctx = {
    faberloomSpaces: spaces,
    provide: () => {},
    reflect: { provide: () => {} },
    effect: (run: () => unknown) => { run(); return () => {} },
    on: vi.fn(() => () => {}),
    logger: { warn: vi.fn(), info: vi.fn() },
    get: (name: string) => name === 'workspaceRegistry' ? registry : undefined,
  } as unknown as Context
  const view = new FaberLoomViewService(ctx, { ownerId: OWNER, role: 'admin', readOnly: false })
  return { view, area }
}

describe('archiveSpaceEntries', () => {
  it('moves a document into the recoverable archive and keeps its bytes', async () => {
    const { view, area } = harness()
    writeFileSync(join(area, 'PF_7512-2026.pdf'), 'proforma\n')

    const result = await view.archiveSpaceEntries('sp1', ['PF_7512-2026.pdf'])

    expect(result.archived).toEqual(['PF_7512-2026.pdf'])
    expect(result.archiveId.length).toBeGreaterThan(0)
    expect(existsSync(join(area, 'PF_7512-2026.pdf'))).toBe(false)
    expect(readFileSync(join(area, '.faberloom', 'archive', result.archiveId, 'PF_7512-2026.pdf'), 'utf8'))
      .toBe('proforma\n')
  })

  it('restores the archived document and refuses to replace a newer one', async () => {
    const { view, area } = harness()
    writeFileSync(join(area, 'uno.md'), 'viejo')
    const batch = await view.archiveSpaceEntries('sp1', ['uno.md'])

    await expect(view.restoreSpaceEntries('sp1', batch.archiveId, ['uno.md']))
      .resolves.toEqual({ restored: ['uno.md'] })
    expect(readFileSync(join(area, 'uno.md'), 'utf8')).toBe('viejo')

    const again = await view.archiveSpaceEntries('sp1', ['uno.md'])
    writeFileSync(join(area, 'uno.md'), 'nuevo')
    await expect(view.restoreSpaceEntries('sp1', again.archiveId, ['uno.md']))
      .rejects.toThrow(/ya existe/u)
    expect(readFileSync(join(area, 'uno.md'), 'utf8')).toBe('nuevo')
  })

  it('refuses to archive the service folder or leave the area', async () => {
    const { view } = harness()

    await expect(view.archiveSpaceEntries('sp1', ['.faberloom/harness.json']))
      .rejects.toThrow(/carpeta de servicio/u)
    await expect(view.archiveSpaceEntries('sp1', ['.FABERLOOM/harness.json']))
      .rejects.toThrow(/carpeta de servicio/u)
    await expect(view.archiveSpaceEntries('sp1', ['../fuera.md']))
      .rejects.toThrow(/fuera de la carpeta|ruta segura/u)
  })

  it('refuses a Space the identity cannot manage', async () => {
    const { view } = harness({ canManage: () => false })

    await expect(view.archiveSpaceEntries('sp1', ['uno.md']))
      .rejects.toThrow(/cannot manage/u)
  })
})
