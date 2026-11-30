/**
 * The mail side of the operation contract (ANATOMIA §9.3): one operation per
 * recipient, an attempt row written before the provider is called, and a result
 * row with the provider's proof. A confirmed message is never resent.
 * @module @deepseek-ai/dsh-faberloom-effects-mail/operation
 */

import { sendWithOperation, type OperationLedger, type OperationOutcome } from '@deepseek-ai/dsh-faberloom-board'

/** One mail send under the operation contract. */
export interface MailOperationInput {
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
  /** Piece that sends. */
  readonly pieceId: string
  /** Recipients; one operation per address. */
  readonly recipients: readonly string[]
  /** Provider call for one recipient; an error is a deterministic failure. */
  readonly send: (recipient: string) => Promise<{ readonly messageId: string } | { readonly error: string }>
}

/**
 * Send one message per recipient under the operation contract.
 * @param input - ledger, identity, recipients, and the provider call.
 * @returns one outcome per recipient.
 */
export async function sendMailOperations(input: MailOperationInput): Promise<readonly OperationOutcome[]> {
  return await Promise.all(input.recipients.map(async (recipient) => {
    return await sendWithOperation(input.ledger, {
      ownerId: input.ownerId,
      itemId: input.itemId,
      stage: input.stage,
      itemVersion: input.itemVersion,
      pieceId: input.pieceId,
      recipient,
      actionType: 'mail.send',
      send: async () => {
        const sent = await input.send(recipient)
        return 'error' in sent
          ? { status: 'FALLIDO', detail: sent.error }
          : { status: 'CONFIRMADO', proof: sent.messageId, detail: `sent to ${recipient}` }
      },
    })
  }))
}
