/**
 * The Mesa mail effect adapter.
 *
 * The board owns when an effect leaves; it owns no mail client (E15). This row
 * is the `mail.send` provider: it reads the approved item, composes one
 * plain-text message from the revision the human approved, and sends it through
 * the owner's own SMTP connection. The destination is the normalised recipient
 * list the approval named.
 *
 * SMTP cannot dedupe, so the adapter declares `idempotent: false`: a retry of an
 * unknown outcome is not offered, and the operator reconciles it. Any throw
 * reaches the board as `DESCONOCIDO`, never as "sent" (W-22).
 * @module @deepseek-ai/dsh-faberloom-effects-mail
 */

import { Context } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import type { BoardEffectAdapter, BoardEffectDispatch, BoardEffectResult, FaberLoomBoardItem, FaberLoomBoardItemId, OperationLedger } from '@deepseek-ai/dsh-faberloom-board'
import { sendMailOperations } from './operation.ts'
// Type-only: resolves the ctx.faberloomConnections declaration this row sends through.
import type {} from '@deepseek-ai/dsh-faberloom-connections'
// Type-only: resolves ctx.faberloomAccess and ctx.faberloomCredentials; the send
// capability does not start without both services.
import type {} from '@deepseek-ai/dsh-faberloom-access'

/** Plugin name the Loader reports. */
export const name = 'faberloom-effects-mail'

/** Both services must be mounted: the board schedules, the connections send. */
export const inject = ['faberloomBoard', 'faberloomConnections', 'faberloomAccess', 'faberloomCredentials']

/** Deployment configuration of the mail adapter. */
export interface Config {
  /** Action type this row serves; the board's own set must accept it. */
  readonly actionType?: string
}

/** Validated configuration. */
export const Config: z<Config> = z.object({
  actionType: z.string().min(1).default('mail.send'),
})

/**
 * Read the approved revision of one dispatched item.
 * @param item - the board item the effect belongs to.
 * @returns the summary and evidence the human approved.
 */
export function approvedMailBody(item: FaberLoomBoardItem): { readonly subject: string; readonly text: string } {
  const revision = item.revisions.find(entry => entry.version === item.approvedRevision)
  if (revision === undefined) {
    throw new Error('faberloom: NO_APPROVED_REVISION — the item does not record the revision the effect was authorized for')
  }
  const evidence = revision.evidence.length === 0 ? '' : `\n\nEvidencia:\n${revision.evidence.map(ref => `- ${ref}`).join('\n')}`
  const document = revision.documentRef === null ? '' : `\nDocumento: ${revision.documentRef}`
  return {
    subject: item.title,
    text: `${revision.summary}${evidence}${document}`,
  }
}

/**
 * Build the adapter over one board and one connections service.
 * @param board - the board service, read for the approved revision.
 * @param connections - the owner's SMTP sender.
 * @param actionType - action type this adapter serves.
 * @returns the adapter the board registers.
 */
export function mailEffectAdapter(
  board: {
    get(actor: { id: string; companyId?: string | undefined }, id: FaberLoomBoardItemId): Promise<FaberLoomBoardItem>
    /** The operation ledger, when the board exposes it. */
    operationLedger?(): Promise<OperationLedger>
  },
  connections: {
    sendMail(ownerId: string, mail: { to: string[]; subject: string; text: string }): Promise<{ messageId: string }>
    /** Precondition read: whether the owner has a usable SMTP connection. */
    smtp?(ownerId: string): Promise<unknown>
  },
  actionType: string,
): BoardEffectAdapter {
  return {
    idempotent: false,
    async send(dispatch: BoardEffectDispatch, options: { readonly signal: AbortSignal }): Promise<BoardEffectResult> {
      // Everything below is decided before anything reaches the wire, so a
      // deterministic refusal is `FALLIDO`: the effect did not happen and may be
      // retried. A throw is reserved for the send itself, which may have left.
      if (options.signal.aborted) throw new Error('faberloom: EFFECT_ABORTED — the dispatch deadline expired')
      if (dispatch.actionType !== actionType) {
        return { status: 'FALLIDO', detail: `EFFECT_ACTION_MISMATCH: ${dispatch.actionType} is not ${actionType}` }
      }
      const to = dispatch.destination.split(/[,;\s]+/u).map(entry => entry.trim()).filter(entry => entry.length > 0)
      if (to.length === 0) return { status: 'FALLIDO', detail: 'EFFECT_DESTINATION_EMPTY' }
      if (connections.smtp !== undefined && await connections.smtp(dispatch.ownerId) === undefined) {
        return { status: 'FALLIDO', detail: 'EFFECT_SMTP_UNCONFIGURED: the owner has no SMTP connection' }
      }
      const actor = dispatch.companyId === null
        ? { id: dispatch.ownerId }
        : { id: dispatch.ownerId, companyId: dispatch.companyId }
      let body: { readonly subject: string; readonly text: string }
      let item: FaberLoomBoardItem
      try {
        item = await board.get(actor, dispatch.itemId as FaberLoomBoardItemId)
        body = approvedMailBody(item)
      } catch (error: unknown) {
        return { status: 'FALLIDO', detail: error instanceof Error ? error.message : String(error) }
      }
      if (body.text.trim().length === 0) return { status: 'FALLIDO', detail: 'EFFECT_BODY_EMPTY' }
      if (board.operationLedger !== undefined) {
        const ledger = await board.operationLedger()
        const outcomes = await sendMailOperations({
          ledger,
          ownerId: dispatch.ownerId,
          itemId: dispatch.itemId,
          stage: item.state,
          itemVersion: item.approvedRevision ?? item.version,
          pieceId: dispatch.effectKey,
          recipients: to,
          send: async (recipient) => {
            const sent = await connections.sendMail(dispatch.ownerId, { to: [recipient], subject: body.subject, text: body.text })
            return { messageId: sent.messageId }
          },
        })
        const confirmed = outcomes.filter(outcome => outcome.status === 'CONFIRMADA')
        const uncertain = outcomes.filter(outcome => outcome.status === 'POR_VERIFICAR' || outcome.status === 'PENDIENTE_DE_RECONCILIAR')
        if (uncertain.length > 0 || (confirmed.length > 0 && confirmed.length < outcomes.length)) {
          throw new Error(`faberloom: EFFECT_UNCERTAIN — ${outcomes.map(outcome => `${outcome.operationId}:${outcome.status}`).join(', ')}`)
        }
        if (confirmed.length === outcomes.length) {
          const proof = confirmed[0]?.proof
          return { status: 'CONFIRMADO', ...proof === undefined ? {} : { ref: proof }, detail: `sent to ${to.join(', ')}` }
        }
        return { status: 'FALLIDO', detail: outcomes.map(outcome => `${outcome.operationId}:${outcome.status}`).join(', ') }
      }
      const sent = await connections.sendMail(dispatch.ownerId, { to, subject: body.subject, text: body.text })
      return { status: 'CONFIRMADO', ref: sent.messageId, detail: `sent to ${to.join(', ')}` }
    },
  }
}

/**
 * Mount the mail adapter on the board's effect registry.
 * @param ctx - the plugin's Cordis context, with both services injected.
 * @param config - the action type this row serves.
 */
export function apply(ctx: Context, config: Config = {}): void {
  // Denial by default: the send capability does not start without the authority
  // and the credential mediator. A composition that mounts the board and the
  // connections but forgets access gets no adapter, not an unguarded one.
  const access = ctx.get('faberloomAccess')
  const credentials = ctx.get('faberloomCredentials')
  if (access === undefined || credentials === undefined) {
    ctx.logger.warn(
      'faberloom: mail.send stays unregistered because faberloomAccess and faberloomCredentials are not mounted',
    )
    return
  }
  const actionType = (config.actionType ?? 'mail.send').trim()
  // A deployment that did not accept the action type has execution off by
  // configuration (A-05); the row stays loaded but registers nothing, so an
  // empty `effectActionTypes` does not fail the process. A non-empty list that
  // lacks this type is a typo and fails at load.
  const accepted = ctx.faberloomBoard.effectPolicy().actionTypes
  if (!accepted.includes(actionType)) {
    if (accepted.length > 0) {
      throw new Error(`faberloom: EFFECT_ACTION_UNKNOWN — ${actionType} is not in ${accepted.join(', ')}`)
    }
    ctx.logger.warn(`faberloom: ${actionType} is not an accepted effect type; the mail adapter stays unregistered`)
    return
  }
  ctx.effect(
    () => ctx.faberloomBoard.registerEffectAdapter(
      actionType,
      mailEffectAdapter(ctx.faberloomBoard, ctx.faberloomConnections, actionType),
    ),
    `faberloom: effect adapter ${actionType}`,
  )
}
