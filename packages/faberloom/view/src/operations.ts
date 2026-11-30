/**
 * The operation read model as the view exposes it over the remote boundary.
 * The ledger lives in the board; this module owns the transport types so the
 * generated client has one public subpath for them.
 * @module @deepseek-ai/dsh-faberloom-view/operations
 */

/** The seven states of one operation. */
export type OperationStatus =
  | 'POR_EJECUTAR' | 'EN_CURSO' | 'CONFIRMADA' | 'FALLIDA'
  | 'POR_VERIFICAR' | 'PENDIENTE_DE_RECONCILIAR' | 'CANCELADA'

/** The attempt row written before the effect. */
export interface OperationAttempt {
  /** ISO-8601 instant. */
  readonly at: string
  /** Acting identity. */
  readonly by: string
  /** What was attempted. */
  readonly detail: string
}

/** The result row written after the effect. */
export interface OperationResult {
  /** ISO-8601 instant. */
  readonly at: string
  /** Reported status. */
  readonly status: 'CONFIRMADA' | 'FALLIDA' | 'POR_VERIFICAR'
  /** Provider reference or system reading. */
  readonly proof: string | null
  /** Detail. */
  readonly detail: string | null
  /** System that answered. */
  readonly system: string | null
}

/** One operation row. */
export interface OperationRecord {
  /** Stable key. */
  readonly id: string
  /** Owning identity. */
  readonly ownerId: string
  /** Board item. */
  readonly itemId: string
  /** Stage. */
  readonly stage: string
  /** Approved item version. */
  readonly itemVersion: number
  /** Piece that acts. */
  readonly pieceId: string
  /** One recipient. */
  readonly recipient: string
  /** Action type. */
  readonly actionType: string
  /** Destination idempotency key. */
  readonly idempotencyKey: string
  /** Current state. */
  readonly status: OperationStatus
  /** Attempt row. */
  readonly attempt: OperationAttempt | null
  /** Result row. */
  readonly result: OperationResult | null
  /** Cancellation reason. */
  readonly reason: string | null
  /** ISO-8601 creation instant. */
  readonly createdAt: string
  /** ISO-8601 instant of the last change. */
  readonly updatedAt: string
}

/** One persisted stage aggregate. */
export interface OperationAggregate {
  /** Board item. */
  readonly itemId: string
  /** Stage. */
  readonly stage: string
  /** Approved version. */
  readonly itemVersion: number
  /** Operations in the group. */
  readonly total: number
  /** Operations approved and not started. */
  readonly toRun: number
  /** Confirmed operations. */
  readonly confirmed: number
  /** Failed operations. */
  readonly failed: number
  /** Operations waiting for verification. */
  readonly toVerify: number
  /** Operations with a written attempt and no result. */
  readonly inProgress: number
  /** Confirmed effects whose result could not be persisted. */
  readonly toReconcile: number
  /** Cancelled operations. */
  readonly cancelled: number
  /** ISO-8601 instant of the last change. */
  readonly updatedAt: string
}
