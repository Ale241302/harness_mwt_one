# Agent Note: the four W3.6 surfaces write only what they own

Status: implemented

## Problem

W3.6 opened seven lienzos that the E1–E7 scope did not train. Four of them had a server behind them and three did not: moving an order between Spaces (F07), retiring the use of a memory (F26), and running a routine by hand (N1) each need a capability that does not exist, so their contracts are signed dependencies with an owner and a wave. The other four had a server, but not the one their fichas describe. `dueAt` was written only at creation, so a reminder could not be saved with a version; `assignWorkspace` worked one item at a time, so a list of items without a Space could not be confirmed with a result per row; the panel had a «Revisar juntos» view but no common model that carried each row's state and its own decision; and creation accepted a source with a stable reference while the manual title and the Space-from-mail paths were missing. Drawing those four controls without the writes would have shipped exactly what the contract forbids: a control whose server does not exist.

## Decision

Four additive modules carry the rules and the host service adds four commands. Each command writes only its own field, and the projection names what the server confirmed.

`reminder.ts` owns F05. `setReminder(writer, id, at | null, expectedVersion)` writes `reminderAt` beside `dueAt` and nothing else: no deadline, severity, state, Space, approval, or effect. `reminderBlockOf` refuses a suspended or archived item with `REMINDER_BLOCKED`, `reminderInstantOf` normalises the instant to ISO-8601 UTC and refuses anything else with `REMINDER_INVALID`, and the required row version makes a moved item `STALE_ROW`. One `set_reminder` event records the previous value, the new one, and the actor. `reminderProjectionOf` reports `confirmed` only when the stored instant names the row version the commit wrote in `reminderWrittenVersion`, so a value a client painted before the answer stays "por confirmar".

`workspace-batch.ts` owns F18. `assignWorkspaceBatch(writer, rows)` answers one `WorkspaceBatchRow` per request: `applied`, `conflict`, `blocked`, `stale`, or `denied`, each with its typed block. `workspaceRowVerdictOf` compares the row's own `expectedVersion` first, then the state (`ITEM_SUSPENDED`, `ITEM_CLOSED`), then the client signal the item declares against the `mwt-client` sources the destination Space serves (`SPACE_SIGNAL_CONFLICT`, with both signals in the reason). The apply goes through `assignWorkspace`, which now accepts `{ expectedRowVersion }` so the version check happens inside the section that writes. A denied row appears in `rows` and in no count: `workspaceBatchSummary` counts applied, conflicted, blocked, and stale and has no denied counter. A row that applies writes `spaceId` and creates no rule, source, or future assignment.

`review-together.ts` owns F09. `reviewTogether(writer, ids)` builds rows with their own state — `blocked`, `warning`, `pending-verification`, `ready` — the doubt a warning row must confirm, its allow/skip decision, and the row version, artifact version, and hash an approval has to name. `decideReviewRow(writer, id, { decision, confirmWarning?, reason? })` decides one row and nothing else: an approval reuses `approve` with the versions the row carried, a blocked row is refused with `REVIEW_ROW_BLOCKED`, a warning is refused with `REVIEW_WARNING_UNCONFIRMED` until `confirmWarning` is true, and a skip writes one row in `review_results` and leaves the item untouched. The module exports no aggregate decision, and the model carries no field that could stand for one: `approveBulk` remains the separate §6.4 path behind `bulkApprovalEnabled`.

`create-from-entry.ts` owns F27. `createFromEntry(writer, input)` resolves the source to what it actually carries — a mail thread id, a notice id, or a manual title — and derives the gesture identity from an explicit `gestureId`, then the source reference, then the title. The identity is written to `entry_gestures` before the item or the Space exists, so a double submit reads it back and answers the first result with `created: false`; a stored row whose `itemId` and `spaceId` are both null refuses with `ENTRY_IN_PROGRESS` instead of writing a second one. A reference-less source records `origin.ref: null` and leaves `sourceRef` empty. A Space created from a mail passes `inheritContext: false` and nothing else, so no member, source, agent permission, or file is activated.

## Consequences

The four lienzos now have the writes their fichas describe, and each one proves its negative: a suspended item opens no reminder, a stale batch row does not apply, a contradictory row is blocked while the others apply, "approve all" does not exist in the review model, a double submit creates one row, and a reference-less source invents nothing. The reminder is not a deadline: `dueAt` keeps its own writer and the two never move together. Applying a Space row changes the item and stops there, so the batch cannot become a rule that assigns future items.

`entry_gestures` and `review_results` are new tables in the existing `faberloom_board` domain, added without a version bump because a declared table that a medium does not hold opens empty. Both grow with use and no sweeper deletes them: a skip is one row per actor and item, and a gesture row stays for the life of the tenant. The gesture section is keyed `entrada:<tenant>` rather than the tenant section, because `create` takes the tenant section and nesting the two would wait on the call already inside it.

The review model reads the row through the item projection, so a row another actor may read but not write reads as `ROW_NOT_VISIBLE` and only skips; the approval itself still runs the item's own rules, including the human-writer requirement and the declared controls. A skip is not a refusal: the person may still approve that row later, and the skip row stays as the record of what they did.

## The client half

The four surfaces ship as presentation components under `packages/client/ui-faberloom/src/client/v3/` with a shared sheet: `reminder-sheet.tsx` (F05), `review-together.tsx` (F09), `confirm-spaces.tsx` (F18), and `create-entry.tsx` (F27). Each takes an explicit model, its localized copy from the `w36.*` dictionary keys, and an actions face the caller implements, so the two-gesture reminder, the per-row review with no "Aprobar todo", the per-row Space verdict with the contradictory row unsent, and the create-once form are proven without a running board.

The client reaches these surfaces through the host Remote. `packages/faberloom/view` exposes `boardSetReminder`, `boardAssignWorkspaceBatch`, `boardSpaceLessRows`, `boardReviewTogether`, and `boardDecideReviewRow`, each naming the deployment's actor and none accepting an identity from the client; `boardDetail` projects `reminderAt` and `reminderConfirmed` beside the deadline. The three gestures the panel draws are wired: the card's reminder rows open F05 with the preset already chosen and save with the row version the detail returned; the `no-space` notice action opens F18 with the rows and destination signals the board returned, and a contradictory row stays locked and is never sent; the «Revisar juntos» view reviews the visible selection through F09, where each approval or skip names one row. F27 stays wired through `openTaskEntry` and `createSpace(..., inheritContext: false)`. The mapping between these projections and the surfaces' models lives in `w36-wiring.ts`, so a field the board did not return stays a visible gap instead of an invented value.

## Alternatives considered

**Reusing `dueAt` as the reminder.** Rejected: the deadline orders the queue and feeds the SLA and priority calculation, so a person's own "return to this tomorrow" would have moved the item in every list and changed what the Mesa says is late.

**Storing the reminder without the row version that wrote it.** Rejected: the ficha's "por confirmar" state needs a difference between a value the client painted and one the server stored, and a bare instant cannot express it.

**Returning one boolean from the batch.** Rejected by the ficha: ten rows need ten results, and a single answer cannot say which row was blocked by a signal and which row another gesture moved.

**Making the signal conflict a global batch refusal.** Rejected: a contradictory row is a review of its own, and stopping the other nine would make the person confirm the same list again after fixing one.

**Approving the selection in one command.** Rejected: the ficha forbids "Aprobar todo", and each row keeps the rules of its operation. `approveBulk` stays the separate §6.4 path behind its flag.

**Recording a skip by writing the item.** Rejected: a skip would move `rowVersion` and invalidate another reviewer's optimistic token for a decision nobody made, so the skip lives in its own table.

**Minting a reference for a source that has none.** Rejected by the ficha: a subject or a timestamp is not the identity of a thread, and an invented reference would dedupe two different entries or split one.

**Letting the Space-from-mail path keep the default `inheritContext: true`.** Rejected: reading a message decides no inheritance, membership, or permission, so the created Space starts with the defaults and those decisions stay with their own surfaces.
