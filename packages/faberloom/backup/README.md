---
description: "Native product module (ctx.faberloomBackup) for knowledge export, restore, integrity, and migrations in this DeepSeek Harness build."
kind: "package-reference"
---

# @deepseek-ai/dsh-faberloom-backup

English | [中文](README.zh.md)

## Summary

This package carries knowledge export, restore, integrity, and migrations. It registers the `ctx.faberloomBackup` host service, which snapshots the open FaberLoom storage domains into one durable, integrity-checked backup and restores them. A backup is a canonical, deterministic JSON payload plus a manifest of per-domain and per-table record counts and sha256 digests; the payload digest is the integrity anchor, and a restore refuses a payload that no longer matches.

## Table of Contents

- [Use this package](#use-this-package)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)
- [Dev Note](#dev-note)

-----

<a id="use-this-package"></a>
## Use this package

Mount this row in a composition to expose `ctx.faberloomBackup`. The service is an effect on the calling plugin's fiber, so disposing that fiber removes it.

-----

<a id="model-experience"></a>
## Model Experience

### Service registration

#### What the model sees

Nothing. `ctx.faberloomBackup` is a host-side service: it registers no tools, injects no prompt text, and writes no session events.

#### Token effect

Zero direct tokens on every request.

#### KV Cache effect

Independent of live requests: the registration never touches a request prefix.

### Restoring the daily state

`restoreBackup(ownerId, id)` always applies the daily restore plan before writing. Routines return `paused`, in-flight executions return `needs_review` with their wait cleared, and active lessons return as `candidate`; grants come back for inventory but the plan marks them for review. The result carries the plan with the field changes, separate counts, and `COPIES_NOT_REPLICATED`: a restore never creates or replicates another copy. `dryRun` reports the same plan without writing, so the operator can inspect it first.

The live store wins wherever the snapshot would revive authority. A connection the registry marks `revoked` stays revoked, a connection revision is never lowered, a revoked grant never returns, and an expired grant is not re-armed or extended; each case appears in `plan.preservations` with the field and reason, and the plan adds `AUTHORITY_PRESERVED` so the operator sees it. The decision is repeated inside the write chain, so a revoke that lands after the preview still wins. `previewRestore(ownerId, id)` returns the same per-record comparison (`write` or `keep-live`) without writing, which is the F31/previa screen. `prepareExport(ownerId, id, destination?)` writes an inert canonical artifact, excludes the MCP token domain, redacts credential-named fields, refuses to overwrite, and returns its sha256, byte count, and redaction count; it never publishes or transfers it (F32/exportar). A snapshot carries only rows whose owner is the backup owner, resolving per-owner tables through their parent; seeded agents and the model pool are deployment reference data and stay. CEO signatures, share grants, and the resource catalog are not captured, so a restore cannot revive them.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

- **Domain-level, not signal-level.** The snapshot reads every record of the declared domains open in the process. Encryption at rest and off-host retention are owned by the platform backup (gpg and rclone), not by this service; a snapshot stored on the harness volume is only as durable as that volume.
- **No UI or scheduled surface yet.** `ctx.faberloomBackup` is a host-side service: `createBackup`, `listBackups`, `verifyBackup`, and `restoreBackup` are called by a host consumer. Wiring the Conexiones surface and the recurring run arrives on a later slice.
- **Upsert restore with live authority.** Restore writes non-authority records back with `put` and skips a record whose live value carries a revocation, a higher revision, or a paused routine. It does not reconcile effects already produced against external systems, and it does not version the destination domains.

No invariant companion is published because this service exposes no independent observation that its unit specs do not already assert.

<a id="dev-note"></a>
### Dev Note

<details>
<summary>Working context for maintainers — click to expand</summary>

None.

</details>
