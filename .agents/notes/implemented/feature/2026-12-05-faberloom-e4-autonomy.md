# Agent Note: E4 measures autonomy by routine, version, certainty and cost

Status: implemented

## Problem

E3 closed the Mesa but left autonomy as a level with no per-routine results, no certainty producer for P13 and no measured cost. A promotion could not be explained with a numerator, denominator, coverage or period, a repeated board event could look like two runs, and a routine that began to fail had no defined return to «propone». The certainty slot in P13 read a content key that no producer wrote.

## Decision

Autonomy outcomes now carry the routine and version, deduplicate by item, and group their report by routine and version. The board provides the production outcome port and a pure mapping from closed items to outcomes. The delegation window follows the signed policy B: the rate is evaluated only from the configured window, while a grave incident suspends from the first case. An incident suspension is idempotent by its key.

Certainty is a deterministic, versioned estimate (`certainty-v1`) computed from edit size, coverage and agreement, kept apart from a human adjustment. Fewer than ten decisions keep it grey with its calculation visible; a later proposal of the same cohort receives the bounded calibration of prior human adjustments. The estimate is stored once and read, never recomputed on open.

Usage is recorded per execution, step, routine, version, space and source. The report distinguishes measured, partial and unavailable cost, never turns an absent cost into zero, refuses to sum mixed currencies, and keeps «no limit» distinct from «cost unavailable». A configured limit returns a decision that preserves the pending work.

## Consequences

The autonomy package exposes the outcome report and the usage report; the board owns the production port and the obligation identity; the learning package owns the certainty formula and its adjustment; the view exposes the certainty and usage remotes, the correction request, and the merged P13 certainty. P13 reads the stored record and shows a five-position needle, with the human adjustment stored beside the system estimate.

E4 closes without promoting a unit. The I1-04 gate remains closed: ten real runs, 70 % without change, A08/A12/A14/A15/A16/A25, internal authorization and express approval. The CEO visual approval of the needle, the cost and «Pedir corrección» is the external human acceptance.

## Alternatives considered

Keeping the outcome port test-only was rejected: a measured autonomy level needs a production provider. Recomputing certainty on every open was rejected: it would change the number without a new proposal and break the audit. Summing costs across currencies was rejected: it produces a figure nobody can explain. Treating an absent cost as zero was rejected by F1.12. Evaluating the rate on the available window was rejected by I1-11 B, which the CEO signed.
