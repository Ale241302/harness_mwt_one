# Agent Note: a product copy omits mailbox passwords and captures the MCP registry

Status: implemented

English | [中文](2026-11-23-faberloom-copy-secrets-and-mcp-registry.zh.md)

## Problem

Two verified defects in the same payload. `FABERLOOM_BACKUP_DOMAINS` declared `faberloom_mcp: ['tokens']`, a domain that does not exist; the registry writes `faberloom_mcp_registry.servers`, so a saved MCP server was never captured and a restore silently lost it. And `faberloom_connections.connections` holds `ConnectionRecord.secret` as a plain string, while the snapshot payload is canonical JSON that is stored, copied, and replicated: a mailbox password travelled inside every copy and would come back with a restore.

## Decision

### The declaration names the domain that exists

The backup list declares `faberloom_mcp_registry: ['servers']`. A server row (transport, credential references, enabled flag, timestamps) is captured and restored like any other product row, and a restored server stays disabled until its owner enables it.

### One module declares which fields never enter a copy

`backup/src/redaction.ts` owns the table of secret fields (`faberloom_connections.connections: ['secret']`). `createBackup` runs `redactRecord` over every captured record, so the stored payload carries `secret: null` while the rest of the row, including the mailbox, host, port, and username, still documents what existed. The canonical JSON keys and order are unchanged; only the value is replaced.

### The restore repeats the redaction for older copies

`planDailyRestore` runs `redactPayload` on the cloned payload before it plans anything else. A copy produced before this change, or by another path, cannot reintroduce a password. Every redacted field becomes a plan change with reason `CONNECTION_SECRETS_REQUIRE_REENTRY`, and `connectionsRestored` counts the connection rows the restore writes. The plan marks the state as degraded and its review list carries the reason, so the owner knows the credential must be retyped.

### The same slice captures the rest of the daily state

The payload now also carries `faberloom_assignment.rules`, `faberloom_memory.corrections` and `candidates`, and the board's `keys`, `drafts`, `iteration_drafts`, and `references`. The effect outbox and its reservations stay out: restoring a queued effect could emit a send that already happened.

## Alternatives considered

**Encrypt the secret inside the payload.** Rejected for this slice: it needs a key that itself has to be stored, rotated, and restored with the copy, and the pilot has no such key custody. Half-encrypted payloads were worse than omission.

**Store a credential reference instead of the value.** Rejected: the credential seam lives in the deployment that captured the copy, so a restore elsewhere would point at a reference that does not exist and fail later, at send time, instead of now.

**Keep the value and rely on the destination's access controls.** Rejected: the snapshot is copied and replicated by design, and the reported defect is exactly that the password left the product's own store.

**Bump the backup format version and migrate old payloads.** Rejected: the shape did not change, so a rewrite would add a generation with no reader benefit. Old copies are sanitized at restore, which is the boundary that matters.

## Consequences

A restored connection reports `hasSecret: false` and cannot authenticate until its owner retypes the password; the panel shows the row with its mailbox, host, and username so the re-entry is one field. Two captures of the same state produce the same manifest digest, because the redaction is deterministic and the manifest carries no capture instant in the payload. The restore result names the reason and the counts, so an operator does not discover the missing secret at the first send. No migration or version bump is required.

## Testing

`corepack pnpm run typecheck` passes for both compiler faces. `vitest run packages/faberloom/backup` passes 18 tests in 4 files, including the new `backup-secrets.spec.ts`: the payload does not contain the password, the row keeps its port and label, two captures share the digest, a restored connection reports `hasSecret: false`, an older payload with a secret is redacted with the review reason and change entry, and a saved MCP server is captured and restored disabled. `vitest run packages/faberloom/connections` passes 57 tests. The composition e2e passes 3 cases. `oxlint` reports no findings on the touched files.
