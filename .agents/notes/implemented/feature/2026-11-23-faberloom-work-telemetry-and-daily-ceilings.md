# Agent Note: work telemetry, daily ceilings, and the usage report

Status: implemented

English | [中文](2026-11-23-faberloom-work-telemetry-and-daily-ceilings.zh.md)

## Problem

E1 had liveness counters but no durable facts: `health()` folded the executions open in the process, the alert ledger was the only state that survived a restart, and nothing separated what the autonomy did from what the experience filter proposed. The wave required reconstructible counters that survive a restart and a restore without double counting, independent denominators for experience and autonomy, observable costs and limits, a limit that stops the work and says so, and unknown reasons published as unknown instead of a zero nobody observed.

## Decision

### One durable row per observed fact

`faberloom_telemetry` (version 1, table `events`) stores rows keyed by `kind:ref`. `TelemetryStore.syncRuns` writes one `run` row per execution when a pass first sees it and rewrites the same key when the execution settles, so the execution is counted once across passes, processes, restores, and repeated copies. `experience` rows record what the filter did for one request, and a `limit` row records a closed day.

### A daily ceiling stops the work and reports it

The dispatcher accepts `maxRunsPerDay` and `maxCostPerDay` (deployment configuration through `FABERLOOM_MAX_RUNS_PER_DAY` and `FABERLOOM_MAX_COST_PER_DAY`). Before starting anything, a pass syncs the executions it already has and evaluates both ceilings over the UTC day. A closed ceiling starts nothing, returns `skipped: 'limit:<code>'`, records the `limit` row, and publishes one persistent internal notice (`faberloomNotices`, `kind: 'work-limit'`) with the used value, the ceiling, the reset instant, and the lever to change it. The pass still reconciles effects whose outcome stayed uncertain, because leaving them pending would be worse than the stop.

### A cost ceiling that cannot be observed also stops

The cost ceiling reads the durable selection records through `faberloomAgents.costs({ since })`. When no cost source is mounted, or when any considered selection carries no rate, the dispatcher stops with `COST_UNKNOWN` and tells the owner to record the rates or remove the ceiling. An unknown cost never contributes zero.

### Two denominators, never one

`buildUsageReport` in `dsh-faberloom-view` folds the stored rows into autonomy counters (runs, completed, failed, needs review, still in flight or unknown) and experience counters (proposed, resolved, omitted, unknown). The experience denominator is proposals plus omissions; a family with no rows in the day is published as `unknown` with its reason, not as zero. `resolved` has no producer in the pilot and is published as unknown for that reason. Cost comes from the agent selections, split into known and unknown, with the three groupings.

### The panel reads the report, the filter writes the experience rows

`usageReport` is the Remote the operations panel renders; it reports the UTC day and the ceilings the dispatcher actually enforces, because it reads them from the same service. `experienceFor` records `proposed` or `omitted` for the question it answered; a telemetry write that fails is logged and never withholds the answer.

## Alternatives considered

**Keep the counters in the process and publish them to the metrics file.** Rejected: the file is a snapshot for the gateway, not a source of truth, and a restart erased the denominators the wave has to report.

**Store aggregates per day instead of rows.** Rejected: an aggregate cannot be reconstructed after a restore and cannot explain which run produced which count; the row identity is what makes deduplication provable.

**Treat an unknown cost as zero so the ceiling always evaluates.** Rejected: it would let a day spend past the ceiling while reporting a number nobody measured. The agents catalog already stops on an unknown cost under a budget, and the dispatcher follows the same direction.

**Meter through a separate telemetry package.** Rejected for this slice: the dispatcher is the only producer of runs and it already owns the durable domain, so a second service row would add a lifecycle and a dependency without removing code.

## Consequences

Counters mean runs *started* in the UTC day, and an execution keeps its first row when it settles, so a run that spans midnight belongs to the day it started. The report covers today; historical periods are not exposed yet. A deployment that configures a ceiling but records no rates stops the autonomy instead of running blind, which is visible and reversible by removing the ceiling. A restored telemetry table keeps every key, so the next pass rewrites the same rows instead of appending duplicates.

## Testing

`corepack pnpm run typecheck` passes for both compiler faces. `vitest run packages/faberloom/execution` passes 53 tests, including 16 in `telemetry.spec.ts`: the UTC window; both ceilings independent; unknown cost stopping; a second pass and a restart keeping one row; a restored table keeping one row per execution; the dispatcher starting at most the remaining budget, publishing one notice per day, and not sending when closed. `vitest run packages/faberloom/view` passes 340 tests, including 14 in `usage-report.spec.ts`: every denominator, the unknown reasons, the cost split, the ceilings, and the Remote folding the dispatcher rows with the agent costs. The composition e2e (`backup/tests/restore-daily-e2e.e2e.ts`) passes 3 cases. `oxlint` reports no findings on the touched files.
