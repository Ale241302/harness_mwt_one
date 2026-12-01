# Agent Note: «¿Dónde quedó?» publishes the E1 control inventory

Status: implemented

## Problem

E1 moved or retired controls a person already knew: delegation, routine pause, the three W1.3 doors, approval, operation intent, Space scope, archive, incident suspension, and workflow pause. Each wave documented its own change, but a reader had no single place that answered what a control did before, what it does now, why it changed, and which panel opens it. The absence let the closing documents describe a product the code did not ship, because the claim lived in prose with no executable inventory behind it.

## Decision

`@deepseek-ai/dsh-faberloom-view/src/donde-quedo.ts` owns the inventory. `E1_WHERE_IT_WENT` is a frozen array of `DondeQuedoRow`: a stable `id`, the `wave` that moved the control, `control`, `before`, `now`, `happened`, and an `anchor` with a `kind` among `settings`, `permissions`, `spaces`, `routines`, and `board` plus the label the panel shows. The array, each row, and each anchor are frozen. `dondeQuedoProblems` validates unique ids, non-empty columns, a known anchor kind, a non-empty label, the presence of the `w1.7-pausar-flujo` row, and that this row anchors on `routines`; `assertDondeQuedo` runs at module load and throws with the full problem list, so an incomplete table fails before a panel reads it.

The remote `boardWhereItWent` returns the inventory unchanged. It takes no identity argument, carries no work data, and runs no command. The panel mounts a «¿Dónde quedó?» card as the first card under `#ajustes` in the Space tablero; the card opens a modal that prints each row as React children, with the three labels `Antes`, `Ahora`, and `Qué pasó`, and one anchor button. An anchor closes the modal and opens the matching panel or section: `routines` and `board` select their panels, `spaces` returns to the Space list, `settings` scrolls to `#ajustes`, and `permissions` scrolls to `#permisos`, where the autonomy levels live.

The workflow-pause row records current behavior instead of the target: the flow keeps its own pause, its anchor opens Routines, and the row states that unifying it with the routine's pause stays pending. The W1.3 `Automático` row exists beside `Convertir` and `Compartir`, so the autonomy-level door is not missing from the table.

## Consequences

One definition answers where each E1 control went, and the evidence cites the same rows the panel prints. A row without a destination, a repeated id, or a flow-pause row anchored outside Rutinas fails `dondeQuedoProblems` before the panel can show it. The table is historical: an anchor opens a panel, never a specific record, because the inventory does not know a work id. Row prose travels in Spanish as product content; the shell labels are locale-owned in es/en/zh. A failed read leaves the modal on an explicit error with a retry instead of an endless loading line.

The pause of a flow and the pause of its routine remain two controls until a later change links them; the inventory says so rather than claiming the unification.

## Alternatives considered

Deriving the table from per-wave documents was rejected: the panel cannot read scratch evidence in production, and the build would have no single list to validate. Storing rows in durable storage was rejected: the inventory is static product knowledge, not owner data, and storage would let one deployment's copy drift. Making each anchor open a specific record was rejected: the table is historical and the rows carry no work id. Hiding the workflow pause while it stays separate was rejected: the table exists to report the difference, not to repeat the plan.
