# Agent Note: the Mesa archives work and suspends it once per incident

Status: implemented

## Problem

The board could only delete an item: `remove` destroyed the row, its history, and its key claims, so a mistaken discard lost the work. The Mesa could show two cards for the same job, and an item without a Space was indistinguishable from one with a Space. A serious incident had no durable state on the item and no notice: the only way to stop the work was a manual discard, which deleted it, and nothing recorded that the stop was an incident rather than a person's decision.

## Decision

`archiveItem` marks the row with `archivedAt`/`archivedReason` and keeps the record, its history, and its key claims; `restoreItem` returns it to the queue. `remove` no longer deletes: it archives, so no public path destroys work. `list` excludes archived rows unless the caller asks for the archived side with `listArchived`.

`suspendForIncident` adds `SUSPENDIDO` as its own state, not a reuse of `ERROR_SIN_SALIDA` (that state means the agent cannot leave its own error; an incident is an external, serious stop waiting for a person). `stateOf` returns `SUSPENDIDO` while `incidentKey` and `suspendedAt` are present, so a command that writes another state cannot release the item by accident. The same `incidentKey` keeps the first `suspendedAt`, writes nothing, and emits no second event; a different key is a new incident. The four new record fields are nullable with defaults, so old rows parse and the domain stays at version 1.

The view owns one Mesa projection (`mesaCards`): it drops archived rows, drops rows from Spaces the reader cannot see, groups by `businessKey` (then `idempotencyKey`, then id), keeps the most recent live row, and marks a row with no Space as pending. `overview` and the archive/restore remotes use the same projection, so there is one definition of a card. `boardDiscard` keeps its contract but archives.

`notices.raiseIncident` reuses the unread notice of the same `dedupeKey`/incident key, stores `itemId` as the source, and derives the `incident` fields on read, so no durable schema change is needed. The notice carries only `view-details` («Ver qué pasó»); `contain` is not a representable action. `view/src/incident.ts` calls the board once and the notices once per key, with the board owning the idempotency of the suspension.

## Consequences

A discard is recoverable. Archived rows keep their business and idempotency claims, so a restore does not collide with a new item. The Mesa shows one card per job and never a card from an unreadable Space; a row without a Space is visible and labelled pending. An incident stops the work once, keeps the item, and leaves one notice that offers only the details. A repeated incident key returns the same suspension and the same unread notice. The incident band reads its unread notices from `boardIncidentNotices`; the visual band is the UI piece that consumes it.

## Alternatives considered

Reusing `ERROR_SIN_SALIDA` for suspension was rejected: it would report the wrong cause and let a later write release the item. Deleting on discard and keeping a copy elsewhere was rejected: it duplicates the item and splits the history. Returning every row and deduplicating in the UI was rejected: two screens would disagree and a foreign row could still reach the model. Adding new durable notice fields was rejected: the existing `dedupeKey` and `source` already carry the incident identity, and deriving the incident view keeps the domain at version 1.
