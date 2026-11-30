# Agent Note: FaberLoom pause is a barrier

Status: implemented

## Problem

`pauseRoutine` only changed the routine status. `runSteps` never re-read it, so a run already in flight continued through every remaining step. `tick` resumed a waiting execution without checking whether its routine was paused. Reactivation was a plain `activateRoutine` call with no version, cause, correction, or identity check, so the screen, the API, and MCP could restart a paused routine without the gate the plan requires.

## Decision

`runSteps` re-reads the routine before admitting each step; a non-active routine parks the execution as `waiting` with `reason: PAUSED`, `waitingFor: null`, and no further step runs. `tick` skips executions whose routine is not active. `resumeRoutine(ownerId, id, { version, cause, correction, authority })` requires the paused state, the owner's exact identity in both the argument and the acting identity, the current version, and non-empty cause and correction; it reactivates the routine and continues executions parked between steps while leaving event waits to their own trigger. The view rejects `setRoutineActive(true)` on a paused routine and exposes `resumeRoutine` behind the same Space permission gate. MCP exposes `faberloom_routine_pause` and `faberloom_routine_resume` over the same service.

## Consequences

A pause issued during a step stops the next step. A waiting execution stays waiting until both its event and an active routine exist. A restart preserves the paused status because it is stored on the routine record. Resuming without the version, cause, correction, or exact authority fails with a stable reason instead of restarting. The plain activation path can no longer revive a paused routine, so a caller must present the reactivation evidence.

## Alternatives considered

Adding a `paused` execution status was rejected because `ExecutionStatus` is persisted and widening it would change the stored format and every consumer; the existing `waiting` status with a stable reason carries the same fact without a migration. Checking the routine only in the view was rejected because MCP and the dispatcher do not pass through the view. Making the cause and correction free-form without a minimum was rejected because a one-character string would satisfy the gate without saying anything.
