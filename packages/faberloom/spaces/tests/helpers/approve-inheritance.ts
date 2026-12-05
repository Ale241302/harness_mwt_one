/**
 * Test helper: approve the pending inheritance of one child under one parent,
 * using the exact revision and fingerprint the service stored. Creating a child
 * only requests; the tests that need active inheritance call this explicitly.
 */
import { inheritanceFingerprint } from '../../src/inheritance.ts'
import type FaberLoomSpaces from '../../src/index.ts'
import type { FaberLoomSpaceId, SpaceActor } from '../../src/types.ts'

/**
 * Approve the request already created for one parent→child pair.
 * @param spaces - the mounted spaces service.
 * @param actor - the parent owner.
 * @param childId - the child Space.
 * @param parentId - the parent Space.
 * @returns the approved inheritance.
 */
export async function approvePendingInheritance(
  spaces: FaberLoomSpaces,
  actor: SpaceActor,
  childId: FaberLoomSpaceId,
  parentId: FaberLoomSpaceId,
) {
  const rows = await spaces.inheritances(actor, childId)
  const pending = rows.find(row => (
    row.ancestorSpaceId === parentId
    && row.descendantSpaceId === childId
    && row.state === 'requested'
  ))
  if (pending === undefined) throw new Error('no pending inheritance to approve')
  return await spaces.approveInheritance(actor, pending.id, {
    kind: 'approve',
    expectedRevision: pending.revision,
    expectedFingerprint: inheritanceFingerprint(pending),
  })
}
