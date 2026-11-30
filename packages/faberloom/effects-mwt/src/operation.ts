/**
 * The MWT.ONE side of the operation contract (ANATOMIA §9.3): the write is one
 * operation keyed by the expediente, with its attempt written before the tool
 * call and its result written after. A confirmed write is never repeated.
 * @module @deepseek-ai/dsh-faberloom-effects-mwt/operation
 */

import { sendWithOperation, type OperationLedger, type OperationOutcome } from '@deepseek-ai/dsh-faberloom-board'

/** One MWT.ONE write under the operation contract. */
export interface MwtOperationInput {
  /** Operation ledger. */
  readonly ledger: OperationLedger
  /** Owning identity. */
  readonly ownerId: string
  /** Board item. */
  readonly itemId: string
  /** Stage. */
  readonly stage: string
  /** Approved item version. */
  readonly itemVersion: number
  /** Piece that writes. */
  readonly pieceId: string
  /** Destination, such as the expediente reference. */
  readonly recipient: string
  /** Tool call; an error is a deterministic refusal. */
  readonly write: () => Promise<{ readonly ref: string } | { readonly error: string }>
}

/**
 * Write once under the operation contract.
 * @param input - ledger, identity, destination, and the tool call.
 * @returns the outcome the caller must show.
 */
export async function writeMwtOperation(input: MwtOperationInput): Promise<OperationOutcome> {
  return await sendWithOperation(input.ledger, {
    ownerId: input.ownerId,
    itemId: input.itemId,
    stage: input.stage,
    itemVersion: input.itemVersion,
    pieceId: input.pieceId,
    recipient: input.recipient,
    actionType: 'mwt.write',
    send: async () => {
      const written = await input.write()
      return 'error' in written
        ? { status: 'FALLIDO', detail: written.error }
        : { status: 'CONFIRMADO', proof: written.ref, detail: `written to ${input.recipient}` }
    },
  })
}
