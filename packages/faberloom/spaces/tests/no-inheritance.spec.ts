/**
 * W1.8 (Q01): a sub-Space does not inherit its parent's context or memory just
 * by being its child. Inheritance needs the explicit `inheritContext` approval
 * and, for a member, access to the parent; the negative control is a child that
 * shows the parent's context without either.
 */
import { describe, expect, it } from 'vitest'
import {
  COMPANY_A,
  OWNER_A,
  OWNER_A2,
  bootBoard,
} from '../../board/tests/helpers/harness.ts'
import type { SpaceActor } from '../src/types.ts'
import { approvePendingInheritance } from './helpers/approve-inheritance.ts'

const OWNER: SpaceActor = { id: OWNER_A, role: 'admin', companyId: COMPANY_A, readOnly: false }
const MEMBER: SpaceActor = { id: OWNER_A2, role: 'client_b2b', companyId: COMPANY_A, readOnly: false }
const FOREIGN: SpaceActor = { id: 'ajeno@otra.example', role: 'client_b2b', companyId: 'co-otra', readOnly: false }

describe('W1.8 no inheritance without approval', () => {
  it('does not inherit the parent context or memory when the child opts out', async () => {
    const harness = await bootBoard()
    const parent = await harness.spaces.create(OWNER, { title: 'Padre' })
    await harness.spaces.update(OWNER, parent.id, { context: { 'regla-padre': 'valor del padre' } })
    await harness.spaces.remember(OWNER, 'memoria del padre', [parent.id])
    const child = await harness.spaces.create(OWNER, {
      title: 'Hijo', parentId: parent.id, inheritContext: false,
    })
    await harness.spaces.update(OWNER, child.id, { members: [OWNER_A2] })

    const context = await harness.spaces.effectiveContext(MEMBER, child.id)
    expect(context.resolved).not.toHaveProperty('regla-padre')
    expect(await harness.spaces.effectiveMemory(MEMBER, child.id)).toEqual([])
  })

  it('requests inheritance when turned on and activates only after the exact approval', async () => {
    const harness = await bootBoard()
    const parent = await harness.spaces.create(OWNER, { title: 'Padre' })
    await harness.spaces.update(OWNER, parent.id, {
      members: [OWNER_A2],
      context: { 'regla-padre': 'valor compartido' },
    })
    const child = await harness.spaces.create(OWNER, {
      title: 'Hijo', parentId: parent.id, inheritContext: false,
    })
    await harness.spaces.update(OWNER, child.id, { members: [OWNER_A2] })
    expect((await harness.spaces.effectiveContext(MEMBER, child.id)).resolved).toEqual({})

    // Turning inheritance on only requests: it does not approve the parent's
    // material, and the child still reads nothing.
    await harness.spaces.update(OWNER, child.id, { inheritContext: true })
    expect((await harness.spaces.effectiveContext(MEMBER, child.id)).resolved).toEqual({})

    await approvePendingInheritance(harness.spaces, OWNER, child.id, parent.id)
    expect((await harness.spaces.effectiveContext(MEMBER, child.id)).resolved['regla-padre'])
      .toBe('valor compartido')
  })

  it('reveals nothing to an actor outside the parent and the child', async () => {
    const harness = await bootBoard()
    const parent = await harness.spaces.create(OWNER, { title: 'Padre' })
    await harness.spaces.update(OWNER, parent.id, { context: { 'regla-padre': 'valor del padre' } })
    const child = await harness.spaces.create(OWNER, { title: 'Hijo', parentId: parent.id })

    await expect(harness.spaces.effectiveContext(FOREIGN, child.id)).rejects.toThrow()
    await expect(harness.spaces.effectiveMemory(FOREIGN, child.id)).rejects.toThrow()
    const visible = await harness.spaces.list(FOREIGN)
    expect(visible.map(space => space.id)).not.toContain(child.id)
    expect(visible.map(space => space.id)).not.toContain(parent.id)
  })
})
