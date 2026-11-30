# Agent Note: FaberLoom writes the operation attempt before the effect

Status: implemented

## Problem

`BoardEffect` recorded an external effect after it happened: a reference, a detail, and the authorization. It had no row for the attempt that precedes the effect, no per-recipient state, no reconciliation for a confirmed effect whose result could not be written, and no persisted stage aggregate. A confirmed message could be resent because nothing tied the second attempt to the first decision, and an uncertain send had no state beyond the generic unknown.

## Decision

`OperationLedger` in `packages/faberloom/board/src/operations.ts` owns one row per operation, identified by item, stage, approved version, piece, and recipient. `plan` is idempotent by that key; `begin` writes the attempt before the provider is called and throws `OPERATION_ATTEMPT_NOT_WRITTEN` when the write fails, so the caller must not execute; `record` writes the result with time, status, proof, and system; `reconcile` retries a confirmed result write without calling the provider; `cancel` only stops `POR_EJECUTAR`. The seven states are `POR_EJECUTAR`, `EN_CURSO`, `CONFIRMADA`, `FALLIDA`, `POR_VERIFICAR`, `PENDIENTE_DE_RECONCILIAR`, and `CANCELADA`. The aggregate per item, stage, and version is written on each transition and read from its table. The ledger lives in its own `faberloom_operations` domain, so the board item domain is not migrated. `effects-mail` and `effects-mwt` call `sendWithOperation` per recipient when the board exposes the ledger; `boardOperations` reads the rows and aggregates for the view.

## Consequences

A provider is never called when the attempt row cannot be persisted. A confirmed effect whose result write fails is visible as `PENDIENTE_DE_RECONCILIAR` and is repaired by `reconcile` without a second send. An uncertain send is `POR_VERIFICAR` and is not retried automatically. The stage aggregate is durable and is not recomputed when the panel opens. A repeated key returns the existing operation, so a retry cannot create a second identity or repeat a confirmed one.

## Alternatives considered

Adding fields to `BoardEffect` would have kept a single table but would not give per-recipient rows, an attempt before the effect, or a reconciliation state; it would also require migrating the board's item domain. Reusing the effect outbox as the ledger would conflate the message identity with the operation identity and would not cover internal writes. Keeping the states in memory was rejected because a restart would lose the attempt and the aggregate. A separate domain costs one more table set and keeps the existing board records untouched.
