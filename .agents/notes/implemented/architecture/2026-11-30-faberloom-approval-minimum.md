# Agent Note: FaberLoom approval minimum is a declared contract

Status: implemented

## Problem

The board bound an approval to the artifact version and hash, but nothing required the surface to show what the person was approving. A piece could be approved without naming its effects, their recipients, whether they could be undone, or what would stay written. Removing an effect or changing a decision read did not have a first-class operation, and a failed read that fed the piece could not block the approval with a reason and exits.

## Decision

A piece that opts into the F01 contract declares its planned effects in `content._approvalEffects` and its decision reads in `content._decisionReads`. `buildApprovalPreview` returns stage, version, artifact, document reference, fingerprint, effects, recipients, reversibility, written text, reads, `canApprove`, the first blocking reason, and the exits. The fingerprint is SHA-256 over `{ artifactHash, documentRef, effects, reads }`. `board.approve`, `board.approveWithEdits`, `board.approveWithExecution`, and `board.approveBulk` require the minimum and the reviewed fingerprint whenever the piece declares the contract; `approveWithEdits` validates the edited result, not the version that was read. A piece without the contract keeps the existing path. A feeding read that failed blocks approval and names the system, time, and detail; a contextual read that failed stays visible without blocking; an unknown role or status is `invalid` and blocks. `boardSetApprovalEffects`, `boardRemoveApprovalEffect`, and `boardRecordDecisionRead` write the next version through `board.saveEdits`, and editing an already approved or executing item is refused.

## Consequences

No approval entry can approve a declared piece with an incomplete shell: the board operations enforce it, so the view, MCP tools, and bulk path inherit the same guard. Removing an effect or recording a read advances the piece to N+1; an approval that still names N fails with `APPROVAL_FINGERPRINT_STALE`. A legacy piece is unaffected until it declares the contract. The reserved content keys are part of the artifact, so the existing hash and the new fingerprint both change with them. A caller that edits the content in the same gesture as approval must first save it, preview the result, and then approve.

## Alternatives considered

Adding fields to the board record schema would have required a persistence change and every record literal to carry them; the revision content already flows through `saveEdits`, so the contract lives there. Enforcing the minimum in the view facade was rejected after review: `approveWithEdits` would validate the pre-edit shell, `approveWithExecution` and the MCP tools would bypass the facade, and the rule belongs in the operation that transitions. Requiring the fingerprint for every board item was rejected because the board also approves knowledge proposals and other legacy pieces that never declared effects; those keep their existing version/hash binding until they opt in.
