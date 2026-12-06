/**
 * Native product connections (`ctx.faberloomConnections`): the per-user IMAP,
 * SMTP, and knowledge-backup settings the owner enters. They are FaberLoom's
 * own data and never an MWT.ONE MCP operation: each identity keeps its own
 * rows, the password is stored but never returned, and `probe` checks the
 * configuration for real (an IMAP or SMTP login, or a writable backup
 * destination). `sendMail` delivers a message through the owner's SMTP row.
 * @module @deepseek-ai/dsh-faberloom-connections
 */

import { createHash, randomUUID } from 'node:crypto'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { connect as connectTcp, type Socket } from 'node:net'
import { connect as connectTls } from 'node:tls'
import { Context, Service } from '@deepseek-ai/cordis'
import { connectionsDomainSpec, type CatalogResourceRecord, type ConnectionRecord, type ConnectionRegistryRecord, type CopyRecordSchema, type DeliveryTraceRecord, type DraftRecord, type DraftRevisionRecord, type EmailPolicyRecord, type MailThreadRecord, type ProvenanceReceiptRecord, type ResourceContentRecord, type ResourceValuesRecord, type SendIntentRecord, type SignatureRecord } from './spec.ts'
import { DomainError, type Domain, type KvTable } from '@deepseek-ai/dsh-storage-domain'
import { catalogPage, classifyResource, projectableFields, type CatalogPage, type CatalogRequester, type CatalogResource, type CatalogResourceInput } from './catalog.ts'
import { applyRegistryEvent, type ConnectionRegistryEntry, type ConnectionRegistryInput } from './registry.ts'
import { connectionDecisionFact, connectionRequestFact, connectionRevocationFact, connectionStateAt, validateProjection, validateRequestScope, ConnectionFlowError, type ConnectionDecisionInput, type ConnectionRequestInput } from './flow.ts'
import { copyDigest, decideCopy, decideDelivery, singleUseConsumed, type CopyRecord, type DeliveryDecision, type DeliveryRequest, type DeliveryTrace, type ProvenanceRecord } from './delivery.ts'
import { probeSmtp, sendSmtp, SmtpDeliveryError } from './smtp.ts'
import { DRAFT_HTML_MAX_CHARS, messageHtml, plainTextFromHtml, sanitizeMailHtml } from './signature.ts'
import { assertEgressAllowed, checkEgress, egressPolicyFromEnv } from './egress.ts'
import { mwtServerName, requestMwtDeviceToken, signInMwtConsole } from './mwt-onboarding.ts'
import type { ConnectionInput, ConnectionProbe, DraftDelivery, EmailAutoPolicy, EmailAutoPolicyInput, EmailDraftInput, EmailSignatureInput, FaberLoomConnection, FaberLoomEmailDraft, FaberLoomEmailDraftRevision, FaberLoomEmailSignature, FaberLoomMailThreadState, FaberLoomSendIntent, MailThreadWrite, DraftAttachment, DraftRevisionWriteResult, ImapCredentials, OutgoingMail, RecordDraftRevisionInput, RestoreDraftRevisionResult, SentMail, SmtpCredentials } from './types.ts'

export type * from './types.ts'
export type * from './catalog.ts'
export type * from './registry.ts'
export * from './flow.ts'
export * from './delivery.ts'
export { draftHtml } from './signature.ts'
export * from './mwt-oauth.ts'
export * from './mwt-onboarding.ts'

declare module '@deepseek-ai/cordis' {
  interface Context {
    faberloomConnections: FaberLoomConnections
  }
}

/** Largest single file a draft may carry, in decoded bytes. */
const MAX_ATTACHMENT_BYTES = 15_000_000

/** Largest attachment set a draft may carry, in decoded bytes. */
const MAX_DRAFT_ATTACHMENT_BYTES = 30_000_000

/** Draft update and send failures the panel distinguishes. */
export type SendErrorCode =
  | 'DRAFT_CHANGED'
  | 'SNAPSHOT_CHANGED'
  | 'SEND_IN_FLIGHT'
  | 'SEND_RESULT_UNKNOWN'
  | 'NO_SENDER_FOR_ACCOUNT'
  | 'NOT_FOUND'
  | 'NOT_DRAFT'

/** A draft update or send refused or left unknown with a stable reason. */
export class FaberLoomSendError extends Error {
  /**
   * @param code - stable reason the panel maps to copy and a decision.
   * @param message - human-readable detail.
   */
  constructor(readonly code: SendErrorCode, message: string) {
    super(message)
    this.name = 'FaberLoomSendError'
  }
}

/** SHA-256 of one string, hex. */
function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex')
}

/** Project one stored thread state without its owner key. */
function threadState(record: MailThreadRecord): Omit<FaberLoomMailThreadState, 'account'> {
  return {
    threadKey: record.threadKey,
    messageKey: record.messageKey,
    status: record.status,
    draftId: record.draftId,
    reason: record.reason,
    updatedAt: record.updatedAt,
  }
}

/**
 * The exact restorable state one edit or approval covers: envelope, headers,
 * both bodies, file bytes, origin, Space, and AI baseline. Session binding stays
 * out.
 * @param record - the stored draft.
 * @returns the revision hash.
 */
function draftRevision(record: DraftRecord): string {
  return sha256(JSON.stringify({
    from: record.account,
    to: record.to,
    cc: record.cc,
    bcc: record.bcc,
    subject: record.subject,
    text: record.text,
    html: record.html,
    inReplyTo: record.inReplyTo,
    references: record.references,
    aiText: record.aiText,
    spaceId: record.spaceId,
    originUid: record.originUid,
    originMailbox: record.originMailbox,
    originReason: record.originReason,
    attachments: record.attachments.map(attachment => ({
      name: attachment.name,
      mediaType: attachment.mediaType,
      sha256: sha256(attachment.contentBase64),
    })),
  }))
}

/** Map one durable draft record to the consumer-facing draft. */
function toDraft(id: string, record: DraftRecord): FaberLoomEmailDraft {
  return {
    id,
    to: record.to,
    cc: record.cc,
    bcc: record.bcc,
    subject: record.subject,
    text: record.text,
    html: record.html,
    account: record.account ?? null,
    attachments: record.attachments,
    revision: draftRevision(record),
    status: record.status,
    aiText: record.aiText ?? null,
    inReplyTo: record.inReplyTo,
    references: record.references,
    spaceId: record.spaceId,
    originUid: record.originUid,
    originReason: record.originReason,
    originMailbox: record.originMailbox,
    agentSessionId: record.agentSessionId,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    sentAt: record.sentAt,
  }
}

/** Build a complete draft write, retaining fields whose input contract says omission preserves them. */
function buildDraftRecord(
  ownerId: string,
  input: EmailDraftInput,
  existing: DraftRecord | undefined,
  now: string,
): DraftRecord {
  // Omitted attachments keep the stored set; a provided list is the exact set
  // the reviewer sees. Bytes stay with the draft so the send uses what was read.
  const previous = existing?.attachments ?? []
  let attachments: readonly DraftAttachment[]
  if (input.attachments === undefined) {
    attachments = previous
  } else {
    const next: DraftAttachment[] = []
    for (const item of input.attachments) {
      if (item.contentBase64 === undefined) {
        const kept = previous.find(candidate => candidate.name === item.name)
        if (kept !== undefined) next.push(kept)
        continue
      }
      const size = Buffer.byteLength(item.contentBase64, 'base64')
      if (size > MAX_ATTACHMENT_BYTES) {
        throw new Error(`faberloom: el adjunto '${item.name}' supera el límite de 15 MB`)
      }
      next.push({ name: item.name, mediaType: item.mediaType, contentBase64: item.contentBase64, size })
    }
    const total = next.reduce((sum, attachment) => sum + attachment.size, 0)
    if (total > MAX_DRAFT_ATTACHMENT_BYTES) {
      throw new Error('faberloom: los adjuntos del borrador superan el límite de 30 MB')
    }
    attachments = next
  }
  // Omitted markup keeps the stored body; a provided value is the new authored
  // HTML. The ceiling applies to what the editor produced, before trimming, so
  // a pasted table above it is refused instead of silently cut.
  let html: string
  if (input.html === undefined) {
    html = existing?.html ?? ''
  } else {
    if (input.html.length > DRAFT_HTML_MAX_CHARS) {
      throw new Error('faberloom: el HTML del borrador supera el límite de 256 000 caracteres')
    }
    html = sanitizeMailHtml(input.html, DRAFT_HTML_MAX_CHARS)
  }
  // Markup alone is still a message: the plain-text part is derived from it so
  // clients without HTML and the reading side see the same body.
  const text = input.text.trim().length === 0 && html.length > 0 ? plainTextFromHtml(html) : input.text
  return {
    ownerId,
    to: [...input.to],
    cc: input.cc === undefined ? [] : [...input.cc],
    bcc: input.bcc === undefined ? [] : [...input.bcc],
    subject: input.subject,
    text,
    html,
    status: 'draft',
    account: input.account === undefined ? existing?.account ?? null : input.account,
    attachments: [...attachments],
    aiText: input.aiText ?? null,
    inReplyTo: input.inReplyTo ?? null,
    references: input.references === undefined ? existing?.references ?? [] : [...input.references],
    spaceId: input.spaceId === undefined ? existing?.spaceId ?? null : input.spaceId,
    originUid: input.originUid === undefined ? existing?.originUid ?? null : input.originUid,
    originReason: input.originReason === undefined ? existing?.originReason ?? null : input.originReason,
    originMailbox: input.originMailbox === undefined ? existing?.originMailbox ?? null : input.originMailbox,
    agentSessionId: existing?.agentSessionId ?? null,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
    sentAt: null,
  }
}

/** Copy every restorable draft field; the agent binding remains only on the draft. */
function snapshotOfDraft(draft: FaberLoomEmailDraft): DraftRevisionRecord['snapshot'] {
  return {
    to: [...draft.to],
    cc: [...draft.cc],
    bcc: [...draft.bcc],
    subject: draft.subject,
    text: draft.text,
    html: draft.html,
    account: draft.account,
    attachments: draft.attachments.map(attachment => ({ ...attachment })),
    aiText: draft.aiText,
    inReplyTo: draft.inReplyTo,
    references: [...draft.references],
    spaceId: draft.spaceId,
    originUid: draft.originUid,
    originReason: draft.originReason,
    originMailbox: draft.originMailbox,
  }
}

/** Map one durable record to the consumer-facing connection (secret omitted). */
function toConnection(id: string, record: ConnectionRecord): FaberLoomConnection {
  return {
    id,
    kind: record.kind,
    label: record.label,
    host: record.host,
    port: record.port,
    secure: record.secure,
    starttls: record.starttls === true,
    primary: record.primary === true,
    username: record.username,
    hasSecret: record.secret !== null && record.secret.length > 0,
    destination: record.destination,
    retentionDays: record.retentionDays,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  }
}

/** How one IMAP probe reaches the server. */
interface ImapTarget {
  readonly host: string
  readonly port: number
  /** Implicit TLS from the first byte (993). */
  readonly secure: boolean
  /** Upgrade a plaintext connection with STARTTLS after the greeting (143). */
  readonly starttls: boolean
  readonly user: string
  readonly password: string
}

/** Logs in over IMAP (implicit TLS, STARTTLS, or plaintext) and reports the outcome. */
async function probeImap(target: ImapTarget): Promise<ConnectionProbe> {
  const { host, port, secure, starttls, user, password } = target
  const insecure = !secure && !starttls
  return await new Promise<ConnectionProbe>((resolve) => {
    let settled = false
    let socket: Socket
    try {
      socket = secure
        ? connectTls({ host, port, servername: host, timeout: 8000 })
        : connectTcp({ host, port, timeout: 8000 })
    } catch (error) {
      resolve({ ok: false, detail: String(error) })
      return
    }
    const finish = (result: ConnectionProbe): void => {
      if (settled) return
      settled = true
      try { socket.destroy() } catch { /* the socket may already be gone */ }
      resolve(result)
    }
    let stage: 'greeting' | 'starttls' | 'login' = 'greeting'
    let buffer = ''
    const onData = (chunk: Buffer): void => {
      buffer += chunk.toString('utf8')
      if (stage === 'greeting' && /^\* OK/m.test(buffer)) {
        buffer = ''
        if (starttls) {
          stage = 'starttls'
          socket.write('a0 STARTTLS\r\n')
          return
        }
        stage = 'login'
        socket.write(`a1 LOGIN "${user}" "${password}"\r\n`)
        return
      }
      if (stage === 'starttls' && /^a0 (OK|NO|BAD)/m.test(buffer)) {
        if (!/^a0 OK/m.test(buffer)) {
          finish({ ok: false, detail: 'el servidor no aceptó STARTTLS' })
          return
        }
        buffer = ''
        // Stop reading the plaintext stream before handing the socket to TLS.
        socket.off('data', onData)
        const encrypted = connectTls({ socket, servername: host })
        encrypted.setTimeout(8000, () => { finish({ ok: false, detail: 'tiempo de espera agotado' }) })
        encrypted.on('error', (error: Error) => { finish({ ok: false, detail: error.message }) })
        encrypted.on('data', onData)
        socket = encrypted
        stage = 'login'
        socket.write(`a1 LOGIN "${user}" "${password}"\r\n`)
        return
      }
      if (stage === 'login' && /^a1 (OK|NO|BAD)/m.test(buffer)) {
        finish(/^a1 OK/m.test(buffer)
          ? { ok: true, detail: insecure ? 'inicio de sesión IMAP correcto (sin cifrado)' : 'inicio de sesión IMAP correcto' }
          : { ok: false, detail: 'el servidor rechazó las credenciales' })
      }
    }
    socket.setTimeout(8000, () => { finish({ ok: false, detail: 'tiempo de espera agotado' }) })
    socket.on('error', (error: Error) => { finish({ ok: false, detail: error.message }) })
    socket.on('data', onData)
  })
}

/** Verifies a backup destination is writable when it is a host path. */
async function probeBackup(destination: string): Promise<ConnectionProbe> {
  if (!destination.startsWith('/')) {
    return { ok: false, detail: 'un destino remoto (rclone) se comprueba desde el flujo de respaldo, no aquí' }
  }
  const probe = join(destination, `.faberloom-probe-${randomUUID().slice(0, 8)}`)
  try {
    await mkdir(destination, { recursive: true })
    await writeFile(probe, 'ok', 'utf8')
    await rm(probe, { force: true })
    return { ok: true, detail: 'destino escribible' }
  } catch (error) {
    return { ok: false, detail: `no se puede escribir en el destino: ${String(error)}` }
  }
}

/** One company a console sign-in connected. */
export interface MwtConnectedCompany {
  /** Console company key used in the MCP server name. */
  readonly key: string
  /** Company display name. */
  readonly name: string
}

/** Result of one MWT.ONE sign-in and device-token onboarding. */
export interface MwtConnectResult {
  /** Console account email. */
  readonly email: string
  /** Companies whose MCP servers were saved. */
  readonly companies: readonly MwtConnectedCompany[]
}

/** The MCP registry face the onboarding writes to. */
interface MwtMcpRegistry {
  list(ownerId: string): Promise<readonly { readonly name: string }[]>
  save(ownerId: string, input: {
    readonly name: string
    readonly transport: { readonly transport: 'streamable-http'; readonly url: string }
    readonly headers?: Readonly<Record<string, string>>
    readonly enabled?: boolean
  }): Promise<unknown>
  remove(ownerId: string, name: string): Promise<boolean>
}

/**
 * The product connections service: per-user integrations owned by FaberLoom.
 */
export class FaberLoomConnections extends Service {
  static inject = ['storageDomain']

  private domainPromise: Promise<Domain<typeof connectionsDomainSpec>> | undefined

  /**
   * @param ctx - Cordis context owning the service fiber.
   */
  /** Egress policy read once at load: the servers this deployment authorizes. */
  private readonly egress = egressPolicyFromEnv()

  constructor(ctx: Context) {
    super(ctx, 'faberloomConnections')
  }

  private domain(): Promise<Domain<typeof connectionsDomainSpec>> {
    this.domainPromise ??= (async () => {
      const domain = await this.ctx.storageDomain.open(connectionsDomainSpec)
      this.ctx.effect(() => () => domain.close(), 'faberloom.connectionsDomainClose')
      return domain
    })()
    return this.domainPromise
  }

  private async table(): Promise<KvTable<string, ConnectionRecord>> { return (await this.domain()).table('connections') }

  /** The owner's email-draft table handle. */
  private async draftTable(): Promise<KvTable<string, DraftRecord>> { return (await this.domain()).table('drafts') }

  /** The durable draft-history table handle. */
  private async draftRevisionTable(): Promise<KvTable<string, DraftRevisionRecord>> { return (await this.domain()).table('draft_revisions') }

  /** Per-service history tails; operations for different drafts remain independent. */
  private readonly draftHistoryChains = new Map<string, Promise<void>>()

  /** The send-intent table handle. */
  private async intentTable(): Promise<KvTable<string, SendIntentRecord>> { return (await this.domain()).table('send_intents') }

  /** Drafts with a live send in this process; a second click refuses. */
  private readonly sending = new Set<string>()

  /** The auto-send policy table handle. */
  private async policyTable(): Promise<KvTable<string, EmailPolicyRecord>> { return (await this.domain()).table('policies') }

  /** Stable policy key for one owner and optional space. */
  private policyKey(ownerId: string, spaceId: string | null): string {
    return `${ownerId}|${spaceId ?? ''}`
  }

  /**
   * Read the auto-send policy for one owner (and space, when scoped).
   * @param ownerId - the owning identity.
   * @param spaceId - the space, or null for the owner-wide policy.
   * @returns the policy, defaulting to disabled with a threshold of three.
   */
  async emailPolicy(ownerId: string, spaceId: string | null = null): Promise<EmailAutoPolicy> {
    const record = (await this.policyTable()).get(this.policyKey(ownerId, spaceId))
    if (record === undefined) return { enabled: false, threshold: 3, cleanSends: 0 }
    return { enabled: record.enabled, threshold: record.threshold, cleanSends: record.cleanSends }
  }

  /**
   * Save the auto-send policy, preserving the accumulated clean-send count.
   * @param ownerId - the owning identity.
   * @param input - the policy fields.
   * @returns the stored policy.
   */
  async saveEmailPolicy(ownerId: string, input: EmailAutoPolicyInput): Promise<EmailAutoPolicy> {
    const spaceId = input.spaceId ?? null
    const existing = (await this.policyTable()).get(this.policyKey(ownerId, spaceId))
    return await this.putPolicy(ownerId, spaceId, {
      enabled: input.enabled,
      threshold: input.threshold,
      cleanSends: existing?.cleanSends ?? 0,
    })
  }

  /** Write one policy record wholesale. */
  private async putPolicy(
    ownerId: string,
    spaceId: string | null,
    policy: EmailAutoPolicy,
  ): Promise<EmailAutoPolicy> {
    const key = this.policyKey(ownerId, spaceId)
    const record: EmailPolicyRecord = {
      ownerId,
      spaceId,
      enabled: policy.enabled,
      threshold: policy.threshold,
      cleanSends: policy.cleanSends,
      updatedAt: new Date().toISOString(),
    }
    const table = await this.policyTable()
    if (table.get(key) === undefined) await table.put(key, record)
    else await table.update(key, () => record)
    return { enabled: record.enabled, threshold: record.threshold, cleanSends: record.cleanSends }
  }

  /** The signature table handle. */
  private async signatureTable(): Promise<KvTable<string, SignatureRecord>> { return (await this.domain()).table('signatures') }
  /** The thread-state table handle. */
  private async mailThreadTable(): Promise<KvTable<string, MailThreadRecord>> { return (await this.domain()).table('mail_threads') }  /** Stable signature key for one owner and optional account. */
  private signatureKey(ownerId: string, account: string | null): string {
    return `${ownerId}|${account ?? ''}`
  }

  /**
   * List the owner's signatures, one per configured account.
   * @param ownerId - the owning identity.
   * @returns the signatures, newest change first.
   */
  async listSignatures(ownerId: string): Promise<FaberLoomEmailSignature[]> {
    const out: FaberLoomEmailSignature[] = []
    for (const [, record] of (await this.signatureTable()).entries()) {
      if (record.ownerId !== ownerId) continue
      out.push({ account: record.account, text: record.text, html: record.html, auto: record.auto, updatedAt: record.updatedAt })
    }
    out.sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))
    return out
  }

  /**
   * Save the signature of one outgoing account. An empty text and HTML deletes
   * it, so a cleared editor never leaves a stale signature behind. A body with
   * only HTML keeps a plain-text fallback derived from its markup.
   * @param ownerId - the owning identity.
   * @param input - account, both bodies, and whether it starts automatically.
   * @returns the stored signature, or null when the bodies were empty.
   */
  async saveSignature(ownerId: string, input: EmailSignatureInput): Promise<FaberLoomEmailSignature | null> {
    const account = input.account ?? null
    const key = this.signatureKey(ownerId, account)
    const table = await this.signatureTable()
    const html = sanitizeMailHtml(input.html ?? '')
    const text = input.text.trim().length === 0 ? plainTextFromHtml(html) : input.text.trim()
    if (text.length === 0 && html.length === 0) {
      await table.delete(key)
      return null
    }
    const record: SignatureRecord = {
      ownerId,
      account,
      text,
      html,
      auto: input.auto ?? true,
      updatedAt: new Date().toISOString(),
    }
    if (table.get(key) === undefined) await table.put(key, record)
    else await table.update(key, () => record)
    return { account: record.account, text: record.text, html: record.html, auto: record.auto, updatedAt: record.updatedAt }
  }

  /**
   * Remove one signature.
   * @param ownerId - the owning identity.
   * @param account - outgoing mailbox; null is the primary account.
   * @returns true when a signature existed.
   */
  async deleteSignature(ownerId: string, account: string | null): Promise<boolean> {
    return await (await this.signatureTable()).delete(this.signatureKey(ownerId, account))
  }

  /**
   * Resolve the signature a send from one account starts with: the account's
   * own signature, or the primary one when the account has none.
   * @param ownerId - the owning identity.
   * @param account - outgoing mailbox; null is the primary account.
   * @returns the signature text, or null when none applies.
   */
  async signatureFor(ownerId: string, account: string | null): Promise<string | null> {
    const table = await this.signatureTable()
    const own = table.get(this.signatureKey(ownerId, account))
    if (own !== undefined && own.auto) return own.text
    if (account === null) return null
    const primary = table.get(this.signatureKey(ownerId, null))
    return primary !== undefined && primary.auto ? primary.text : null
  }

  /**
   * Read both bodies of the signature that covers one account, without the
   * automatic flag: a draft already carries the text the owner approved, so the
   * HTML alternative only has to agree with it.
   * @param ownerId - the owning identity.
   * @param account - outgoing mailbox; null is the primary account.
   * @returns both bodies, or null when the account has none.
   */
  async signatureContent(ownerId: string, account: string | null): Promise<{ text: string; html: string } | null> {
    const table = await this.signatureTable()
    const own = table.get(this.signatureKey(ownerId, account))
    if (own !== undefined) return { text: own.text, html: own.html }
    if (account === null) return null
    const primary = table.get(this.signatureKey(ownerId, null))
    return primary === undefined ? null : { text: primary.text, html: primary.html }
  }

  /** Stable key of one owner's thread state for one outgoing mailbox. */
  private mailThreadKey(ownerId: string, account: string | null, threadKey: string): string {
    return `${ownerId}|${account ?? ''}|${threadKey}`
  }

  /**
   * Read what the agent remembers about one thread's reply.
   * @param ownerId - the owning identity.
   * @param account - outgoing mailbox, or null for the primary account.
   * @param threadKey - root `Message-ID` of the thread.
   * @returns the stored state, or null when the thread was never drafted.
   */
  async mailThread(ownerId: string, account: string | null, threadKey: string): Promise<FaberLoomMailThreadState | null> {
    const record = (await this.mailThreadTable()).get(this.mailThreadKey(ownerId, account, threadKey))
    if (record === undefined || record.ownerId !== ownerId) return null
    return { ...threadState(record), account: record.account.length === 0 ? null : record.account }
  }

  /**
   * Remember what happened to one thread's reply. The latest message answered
   * replaces the prior one, so a new reply in the thread authorizes a new draft.
   * @param ownerId - the owning identity.
   * @param input - thread, mailbox, answered message, outcome, and optional reason.
   * @returns the stored state.
   */
  async rememberMailThread(ownerId: string, input: MailThreadWrite): Promise<FaberLoomMailThreadState> {
    const key = this.mailThreadKey(ownerId, input.account, input.threadKey)
    const record: MailThreadRecord = {
      ownerId,
      account: input.account ?? '',
      threadKey: input.threadKey,
      messageKey: input.messageKey,
      status: input.status,
      draftId: input.draftId ?? null,
      reason: input.reason ?? null,
      updatedAt: new Date().toISOString(),
    }
    const table = await this.mailThreadTable()
    if (table.get(key) === undefined) await table.put(key, record)
    else await table.update(key, () => record)
    return { ...threadState(record), account: input.account }
  }

  /**
   * List one owner's email drafts, newest first.
   * @param ownerId - the owning identity.
   * @returns the drafts.
   */
  async listDrafts(ownerId: string): Promise<FaberLoomEmailDraft[]> {
    const out: FaberLoomEmailDraft[] = []
    for (const [id, record] of (await this.draftTable()).entries()) {
      if (record.ownerId === ownerId) out.push(toDraft(id, record))
    }
    out.sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))
    return out
  }

  /**
   * Read one draft only when it belongs to the owner.
   * @param ownerId - the owning identity.
   * @param id - the draft id.
   * @returns the draft, or null when it is absent or owned by another identity.
   */
  async getDraft(ownerId: string, id: string): Promise<FaberLoomEmailDraft | null> {
    const record = (await this.draftTable()).get(id)
    if (record === undefined || record.ownerId !== ownerId) return null
    return toDraft(id, record)
  }

  /**
   * Bind an agent session without changing the reviewed message or its update instant.
   * @param ownerId - the owning identity.
   * @param id - the draft id.
   * @param sessionId - agent session to associate with the draft.
   * @param expectedSessionId - binding the caller reviewed; null reserves the first binding.
   * @param expectedRevision - exact restorable state used to build the session context, when seeded.
   * @returns the draft with its new binding.
   * @throws when the draft is absent, settled, foreign, or either expectation is stale.
   */
  async bindDraftSession(
    ownerId: string, id: string, sessionId: string, expectedSessionId: string | null, expectedRevision?: string,
  ): Promise<FaberLoomEmailDraft> {
    const table = await this.draftTable()
    const record = table.get(id)
    if (record === undefined || record.ownerId !== ownerId) throw new Error(`faberloom: draft ${id} not found`)
    const next = await table.update(id, (current) => {
      if (current.ownerId !== ownerId) throw new Error(`faberloom: draft ${id} not found`)
      if (current.status !== 'draft') throw new FaberLoomSendError('NOT_DRAFT', `faberloom: draft ${id} is already ${current.status}`)
      if ((current.agentSessionId ?? null) !== expectedSessionId) {
        throw new Error('faberloom: DRAFT_SESSION_CHANGED: another session was bound; reopen the draft')
      }
      if (expectedRevision !== undefined && draftRevision(current) !== expectedRevision) {
        throw new FaberLoomSendError('DRAFT_CHANGED', 'faberloom: DRAFT_CHANGED: the draft changed while its session was prepared')
      }
      return { ...current, agentSessionId: sessionId }
    })
    return toDraft(id, next)
  }

  /**
   * Create one new email draft. Existing ids are refused so every replacement
   * goes through the CAS and history operation.
   * @param ownerId - the owning identity.
   * @param input - the draft fields; `id` reserves a new id when supplied.
   * @returns the stored draft.
   * @throws when the supplied id already exists or belongs to another owner.
   */
  async saveDraft(ownerId: string, input: EmailDraftInput): Promise<FaberLoomEmailDraft> {
    const table = await this.draftTable()
    const now = new Date().toISOString()
    const id = input.id ?? randomUUID()
    const existing = table.get(id)
    if (existing !== undefined && existing.ownerId !== ownerId) throw new Error('faberloom: draft belongs to another owner')
    if (existing !== undefined) {
      throw new Error(`faberloom: draft ${id} already exists; use updateDraft with expectedRevision`)
    }
    const record = buildDraftRecord(ownerId, input, undefined, now)
    await table.put(id, record)
    return toDraft(id, record)
  }

  /**
   * Update a draft by compare-and-swap on its exact message revision. Ownership,
   * lifecycle, and the expected hash are checked against the record current at
   * the write-chain slot, before the replacement is constructed.
   * @param ownerId - the owning identity.
   * @param id - the draft id.
   * @param expectedRevision - message hash read by the caller before editing.
   * @param input - replacement fields; `input.id` does not select another record.
   * @returns the updated draft.
   * @throws {FaberLoomSendError} `NOT_FOUND` for an absent or foreign draft,
   *   `NOT_DRAFT` for a settled draft, or `DRAFT_CHANGED` for a stale hash.
   */
  async updateDraft(
    ownerId: string,
    id: string,
    expectedRevision: string,
    input: EmailDraftInput,
  ): Promise<FaberLoomEmailDraft> {
    const table = await this.draftTable()
    try {
      const next = await table.update(id, (current) => {
        if (current.ownerId !== ownerId) throw new FaberLoomSendError('NOT_FOUND', `faberloom: draft ${id} not found`)
        if (current.status !== 'draft') throw new FaberLoomSendError('NOT_DRAFT', `faberloom: draft ${id} is already ${current.status}`)
        if (draftRevision(current) !== expectedRevision) {
          throw new FaberLoomSendError('DRAFT_CHANGED', 'faberloom: DRAFT_CHANGED — el borrador cambió desde que lo revisaste; vuelve a revisarlo')
        }
        return buildDraftRecord(ownerId, input, current, new Date().toISOString())
      })
      return toDraft(id, next)
    } catch (error) {
      if (error instanceof DomainError && error.code === 'missing-key') {
        throw new FaberLoomSendError('NOT_FOUND', `faberloom: draft ${id} not found`)
      }
      throw error
    }
  }

  /**
   * Update and capture one draft in the same per-draft history chain, preventing
   * another product write from interleaving between its CAS and history append.
   * @param ownerId - the owning identity.
   * @param id - the draft id.
   * @param expectedRevision - exact restorable state the caller reviewed.
   * @param input - replacement fields.
   * @param history - source and instruction for the appended snapshot.
   * @returns the write result and its appended revision.
   */
  async updateDraftAndRecord(
    ownerId: string,
    id: string,
    expectedRevision: string,
    input: EmailDraftInput,
    history: RecordDraftRevisionInput,
  ): Promise<DraftRevisionWriteResult> {
    return await this.serializeDraftHistory(id, async () => {
      const draft = await this.updateDraft(ownerId, id, expectedRevision, input)
      const revision = await this.appendDraftRevision(ownerId, draft, history)
      return { draft, revision }
    })
  }

  /**
   * Run history operations for one draft in call order so their numbers cannot overlap.
   * @param draftId - draft whose history is serialized.
   * @param operation - capture or restore to run after earlier history operations.
   * @returns the operation result.
   */
  private async serializeDraftHistory<T>(draftId: string, operation: () => Promise<T>): Promise<T> {
    const previous = this.draftHistoryChains.get(draftId) ?? Promise.resolve()
    const result = previous.then(operation)
    const tail = result.then(() => undefined, () => undefined)
    this.draftHistoryChains.set(draftId, tail)
    try {
      return await result
    } finally {
      if (this.draftHistoryChains.get(draftId) === tail) this.draftHistoryChains.delete(draftId)
    }
  }

  /** Append the supplied write result under the next owner-scoped history number. */
  private async appendDraftRevision(
    ownerId: string,
    draft: FaberLoomEmailDraft,
    input: RecordDraftRevisionInput,
  ): Promise<FaberLoomEmailDraftRevision> {
    const table = await this.draftRevisionTable()
    let revision = 1
    for (const [, existing] of table.entries()) {
      if (existing.ownerId === ownerId && existing.draftId === draft.id) revision = Math.max(revision, existing.revision + 1)
    }
    const record: DraftRevisionRecord = {
      draftId: draft.id,
      ownerId,
      revision,
      createdAt: new Date().toISOString(),
      source: input.source,
      instruction: input.instruction ?? null,
      snapshot: snapshotOfDraft(draft),
    }
    await table.put(JSON.stringify([ownerId, draft.id, revision]), record)
    return record
  }

  /**
   * Capture the exact draft returned by one write as the next durable revision.
   * @param ownerId - the owning identity.
   * @param draft - write result to snapshot; a later write never replaces this value.
   * @param input - source attribution and an optional instruction, stored as null when omitted.
   * @returns the appended revision.
   * @throws when the draft is absent or belongs to another owner.
   */
  async recordDraftRevision(
    ownerId: string,
    draft: FaberLoomEmailDraft,
    input: RecordDraftRevisionInput,
  ): Promise<FaberLoomEmailDraftRevision> {
    return await this.serializeDraftHistory(draft.id, async () => {
      const record = (await this.draftTable()).get(draft.id)
      if (record === undefined || record.ownerId !== ownerId) throw new Error(`faberloom: draft ${draft.id} not found`)
      return await this.appendDraftRevision(ownerId, draft, input)
    })
  }

  /**
   * List only the requested owner's revisions for one draft, oldest first.
   * @param ownerId - the owning identity.
   * @param draftId - the draft whose history is read.
   * @returns revisions in ascending numeric order, or an empty list when none are visible.
   */
  async listDraftRevisions(ownerId: string, draftId: string): Promise<FaberLoomEmailDraftRevision[]> {
    const out: FaberLoomEmailDraftRevision[] = []
    for (const [, record] of (await this.draftRevisionTable()).entries()) {
      if (record.ownerId === ownerId && record.draftId === draftId) out.push(record)
    }
    out.sort((left, right) => left.revision - right.revision)
    return out
  }

  /**
   * Restore a snapshot as a new `restore` revision, retaining all earlier entries and the current agent binding.
   * @param ownerId - the owning identity.
   * @param draftId - the draft to restore.
   * @param revision - existing revision number belonging to this owner and draft.
   * @param expectedRevision - current restorable-state hash read by the host; a stale value refuses the restore.
   * @param instruction - owner instruction retained with the restore, when supplied.
   * @returns the restored draft and its newly appended revision.
   * @throws {FaberLoomSendError} `NOT_FOUND`, `NOT_DRAFT`, or `DRAFT_CHANGED`
   *   when the atomic update rejects; also throws when the requested history entry is absent.
   */
  async restoreDraftRevision(
    ownerId: string,
    draftId: string,
    revision: number,
    expectedRevision: string,
    instruction?: string,
  ): Promise<RestoreDraftRevisionResult> {
    return await this.serializeDraftHistory(draftId, async () => {
      const revisions = await this.draftRevisionTable()
      let selected: DraftRevisionRecord | undefined
      for (const [, candidate] of revisions.entries()) {
        if (candidate.ownerId === ownerId && candidate.draftId === draftId && candidate.revision === revision) {
          selected = candidate
          break
        }
      }
      if (selected === undefined) throw new Error(`faberloom: draft revision ${revision} not found`)
      const snapshot = selected.snapshot
      const draft = await this.updateDraft(ownerId, draftId, expectedRevision, {
        to: snapshot.to,
        cc: snapshot.cc,
        bcc: snapshot.bcc,
        subject: snapshot.subject,
        text: snapshot.text,
        html: snapshot.html,
        account: snapshot.account,
        attachments: snapshot.attachments,
        aiText: snapshot.aiText,
        inReplyTo: snapshot.inReplyTo,
        references: snapshot.references,
        spaceId: snapshot.spaceId,
        originUid: snapshot.originUid,
        originReason: snapshot.originReason,
        originMailbox: snapshot.originMailbox,
      })
      const created = await this.appendDraftRevision(ownerId, draft, { source: 'restore', ...instruction === undefined ? {} : { instruction } })
      return { draft, revision: created }
    })
  }

  /**
   * Remove one draft the owner may discard.
   * @param ownerId - the owning identity.
   * @param id - the draft id.
   * @param reason - optional owner reason retained for the discard evidence.
   * @returns true when a record was removed.
   */
  async removeDraft(ownerId: string, id: string, reason?: string): Promise<boolean> {
    const table = await this.draftTable()
    const record = table.get(id)
    if (record === undefined || record.ownerId !== ownerId) return false
    const removed = await table.delete(id)
    // Discarding a reply is the owner saying this message needs no answer; the
    // next draft for the same message is refused until a newer one arrives.
    if (removed) await this.rememberThreadOutcome(ownerId, record, 'dismissed', null, reason ?? null)
    return removed
  }

  /** Record what happened to the thread a stored draft answers, when it names one. */
  private async rememberThreadOutcome(
    ownerId: string,
    record: DraftRecord,
    status: 'sent' | 'dismissed',
    draftId: string | null,
    reason: string | null,
  ): Promise<void> {
    const messageKey = record.inReplyTo
    const threadKey = record.references[0] ?? record.inReplyTo
    if (messageKey === null || threadKey === null) return
    await this.rememberMailThread(ownerId, {
      account: record.account,
      threadKey,
      messageKey,
      status,
      draftId,
      reason,
    })
  }

  /**
   * Send one draft and record the attempt.
   *
   * The approval covers the exact revision: any field, file byte or recipient
   * change makes `seenRevision` stale and refuses. The attempt is persisted
   * before transmission, so a crash or a lost reply leaves an `unknown` result
   * that a person resolves instead of a blind retry.
   * @param ownerId - the owning identity.
   * @param id - the draft id.
   * @param seenUpdatedAt - the `updatedAt` the person reviewed.
   * @param seenRevision - the revision hash the person approved; when omitted,
   *   only the timestamp guard applies.
   * @param delivery - transport to use instead of the owner's SMTP connection,
   *   which keeps the same approval, intent and status writes.
   * @returns the sent draft.
   * @throws {FaberLoomSendError} when the draft changed, another attempt is in
   *   flight, the result is unknown, or the named mailbox has no sender.
   */
  async sendDraft(
    ownerId: string,
    id: string,
    seenUpdatedAt: string,
    seenRevision?: string,
    delivery?: DraftDelivery,
  ): Promise<FaberLoomEmailDraft> {
    if (this.sending.has(id)) {
      throw new FaberLoomSendError('SEND_IN_FLIGHT', 'faberloom: ya hay un envío en curso para este borrador')
    }
    this.sending.add(id)
    try {
      const table = await this.draftTable()
      const record = table.get(id)
      if (record === undefined || record.ownerId !== ownerId) throw new Error(`faberloom: draft ${id} not found`)
      if (record.status !== 'draft') throw new FaberLoomSendError('NOT_DRAFT', `faberloom: draft ${id} is already ${record.status}`)
      if (seenUpdatedAt !== record.updatedAt) {
        throw new FaberLoomSendError('DRAFT_CHANGED', 'faberloom: DRAFT_CHANGED — el borrador cambió desde que lo revisaste; vuelve a revisarlo')
      }
      const revision = draftRevision(record)
      if (seenRevision !== undefined && seenRevision !== revision) {
        throw new FaberLoomSendError('SNAPSHOT_CHANGED', 'faberloom: SNAPSHOT_CHANGED — el contenido cambió desde la aprobación; vuelve a revisarlo')
      }
      // Authored markup is the message: the composer already carries the
      // signature block, so a send never re-derives it from the text.
      const authored = sanitizeMailHtml(record.html, DRAFT_HTML_MAX_CHARS)
      // The draft names the mailbox it leaves from. A named mailbox without an
      // outgoing row refuses instead of silently sending from another account.
      const sender = record.account === null ? undefined : await this.smtpIdForAccount(ownerId, record.account)
      if (record.account !== null && sender === undefined) {
        throw new FaberLoomSendError(
          'NO_SENDER_FOR_ACCOUNT',
          `faberloom: no hay un servidor de salida para la cuenta '${record.account}'; configúralo en Conexiones`,
        )
      }
      const intents = await this.intentTable()
      const previous = intents.get(id)
      if (previous !== undefined && (previous.status === 'sending' || previous.status === 'unknown')) {
        throw new FaberLoomSendError(
          'SEND_RESULT_UNKNOWN',
          `faberloom: el intento anterior sigue sin confirmarse (${previous.status}); decide si salió antes de reintentar`,
        )
      }
      const now = new Date().toISOString()
      const intent: SendIntentRecord = {
        ownerId,
        draftId: id,
        revision,
        status: 'prepared',
        from: record.account,
        to: record.to,
        cc: record.cc,
        bcc: record.bcc,
        subject: record.subject,
        textHash: sha256(record.text),
        htmlHash: sha256(authored),
        attachmentHashes: record.attachments.map(attachment => ({
          name: attachment.name,
          sha256: sha256(attachment.contentBase64),
        })),
        inReplyTo: record.inReplyTo,
        references: record.references,
        messageId: null,
        error: null,
        createdAt: previous?.createdAt ?? now,
        updatedAt: now,
      }
      await intents.put(id, intent)
      await intents.update(id, current => ({ ...current, status: 'sending', updatedAt: new Date().toISOString() }))
      try {
        // Authored markup is the alternative; otherwise it is built from the
        // same approved body and exists only while the text still ends with the
        // stored signature, so nothing the owner edited is contradicted.
        let html: string | null = authored.length === 0 ? null : authored
        if (html === null) {
          const signature = await this.signatureContent(ownerId, record.account)
          html = signature === null ? null : messageHtml(record.text, signature)
        }
        const outgoing: OutgoingMail = {
          to: record.to,
          cc: record.cc,
          bcc: record.bcc,
          subject: record.subject,
          text: record.text,
          ...html === null || html.length === 0 ? {} : { html },
          attachments: record.attachments.map(attachment => ({
            name: attachment.name,
            mediaType: attachment.mediaType,
            contentBase64: attachment.contentBase64,
          })),
          inReplyTo: record.inReplyTo,
          references: record.references,
        }
        const sent = delivery === undefined
          ? await this.sendMail(ownerId, outgoing, sender)
          : await delivery.deliver(outgoing)
        const sentAt = new Date().toISOString()
        await intents.update(id, current => ({
          ...current,
          status: 'sent',
          messageId: sent.messageId,
          updatedAt: sentAt,
        }))
        const next: DraftRecord = { ...record, status: 'sent', sentAt, updatedAt: sentAt }
        await table.update(id, () => next)
        await this.rememberThreadOutcome(ownerId, record, 'sent', id, null)
        // The message already left: a Sent-folder copy is best effort and never
        // turns a confirmed send into a failure.
        const inbound = this.ctx.get('faberloomInbound') as {
          appendSent?: (owner: string, raw: string, account?: string) => Promise<string | null>
        } | undefined
        if (inbound?.appendSent !== undefined && sent.raw !== undefined) {
          try {
            await inbound.appendSent(ownerId, sent.raw, record.account ?? undefined)
          } catch (error) {
            const detail = error instanceof Error ? error.message : String(error)
            this.ctx.logger.warn(`faberloom: sent copy failed for draft ${id}: ${detail}`)
          }
        }
        // The streak counters stay for the historical record; the pilot no
        // longer reads them to send anything automatically.
        if (record.aiText !== null) {
          const policy = await this.emailPolicy(ownerId, record.spaceId)
          const clean = record.aiText.trim() === record.text.trim()
          await this.putPolicy(ownerId, record.spaceId, { ...policy, cleanSends: clean ? policy.cleanSends + 1 : 0 })
        }
        return toDraft(id, next)
      } catch (error) {
        const detail = error instanceof Error ? error.message : String(error)
        const mayHaveSent = error instanceof SmtpDeliveryError && error.mayHaveSent
        await intents.update(id, current => ({
          ...current,
          status: mayHaveSent ? 'unknown' : 'failed',
          error: detail,
          updatedAt: new Date().toISOString(),
        }))
        if (mayHaveSent) {
          throw new FaberLoomSendError(
            'SEND_RESULT_UNKNOWN',
            `faberloom: el transporte no confirmó el envío (${detail}); decide si salió antes de reintentar`,
          )
        }
        throw error
      }
    } finally {
      this.sending.delete(id)
    }
  }

  /**
   * Record the owner's decision about an attempt whose result was lost.
   * `sent` settles the draft; `failed` lets the owner retry the same revision.
   * @param ownerId - the owning identity.
   * @param draftId - the draft whose attempt is open.
   * @param resolution - `sent` or `failed`.
   * @returns the updated attempt.
   * @throws {FaberLoomSendError} while the same process still has that transmission in flight.
   */
  async resolveSend(ownerId: string, draftId: string, resolution: 'sent' | 'failed'): Promise<FaberLoomSendIntent> {
    if (this.sending.has(draftId)) {
      throw new FaberLoomSendError('SEND_IN_FLIGHT', 'faberloom: el envío sigue activo; espera su resultado antes de conciliar')
    }
    const intents = await this.intentTable()
    const intent = intents.get(draftId)
    if (intent === undefined || intent.ownerId !== ownerId) throw new Error(`faberloom: no send attempt for draft ${draftId}`)
    if (intent.status !== 'unknown' && intent.status !== 'sending') {
      throw new Error(`faberloom: the attempt is already ${intent.status}`)
    }
    const now = new Date().toISOString()
    const next: SendIntentRecord = { ...intent, status: resolution, updatedAt: now }
    await intents.update(draftId, () => next)
    if (resolution === 'sent') {
      const table = await this.draftTable()
      const draft = table.get(draftId)
      if (draft !== undefined && draft.status === 'draft') {
        await table.update(draftId, () => ({ ...draft, status: 'sent', sentAt: now, updatedAt: now }))
      }
    }
    return {
      draftId,
      revision: next.revision,
      status: next.status,
      to: next.to,
      cc: next.cc,
      bcc: next.bcc,
      subject: next.subject,
      messageId: next.messageId,
      error: next.error,
      createdAt: next.createdAt,
      updatedAt: next.updatedAt,
    }
  }

  /**
   * List the owner's send attempts, newest first.
   * @param ownerId - the owning identity.
   * @param draftId - restrict to one draft.
   * @returns the attempts the panel reads for conciliation.
   */
  async listSendIntents(ownerId: string, draftId?: string): Promise<FaberLoomSendIntent[]> {
    const out: FaberLoomSendIntent[] = []
    for (const [, intent] of (await this.intentTable()).entries()) {
      if (intent.ownerId !== ownerId) continue
      if (draftId !== undefined && intent.draftId !== draftId) continue
      out.push({
        draftId: intent.draftId,
        revision: intent.revision,
        status: intent.status,
        to: intent.to,
        cc: intent.cc,
        bcc: intent.bcc,
        subject: intent.subject,
        messageId: intent.messageId,
        error: intent.error,
        createdAt: intent.createdAt,
        updatedAt: intent.updatedAt,
      })
    }
    out.sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))
    return out
  }

  /**
   * List one owner's connections.
   * @param ownerId - the owning identity.
   * @returns the connections, oldest first.
   */
  async list(ownerId: string): Promise<FaberLoomConnection[]> {
    const out: FaberLoomConnection[] = []
    for (const [id, record] of (await this.table()).entries()) {
      if (record.ownerId === ownerId) out.push(toConnection(id, record))
    }
    out.sort((left, right) => left.createdAt.localeCompare(right.createdAt))
    return out
  }

  /**
   * Create or replace one connection. An omitted secret keeps the stored one.
   * @param ownerId - the owning identity.
   * @param input - the configuration to store.
   * @returns the stored connection.
   */
  async save(ownerId: string, input: ConnectionInput): Promise<FaberLoomConnection> {
    const table = await this.table()
    const existing = input.id === undefined ? undefined : table.get(input.id)
    if (existing !== undefined && existing.ownerId !== ownerId) throw new Error('faberloom: connection belongs to another owner')
    const now = new Date().toISOString()
    const id = existing === undefined ? randomUUID() : input.id as string
    const record: ConnectionRecord = {
      ownerId,
      kind: input.kind,
      label: input.label,
      host: input.host === undefined ? existing?.host ?? null : input.host,
      port: input.port === undefined ? existing?.port ?? null : input.port,
      secure: input.secure === undefined ? existing?.secure ?? null : input.secure,
      starttls: input.starttls === undefined ? existing?.starttls ?? false : input.starttls === true,
      primary: input.primary === undefined ? existing?.primary ?? false : input.primary,
      username: input.username === undefined ? existing?.username ?? null : input.username,
      secret: input.secret === undefined || input.secret === null || input.secret.length === 0
        ? existing?.secret ?? null
        : input.secret,
      destination: input.destination === undefined ? existing?.destination ?? null : input.destination,
      retentionDays: input.retentionDays === undefined ? existing?.retentionDays ?? null : input.retentionDays,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    }
    await table.put(id, record)
    // Only one row per kind is the default: one mailbox feeds the inbound
    // receiver and one SMTP server carries outbound mail, so making this row
    // primary clears the flag only on the owner's rows of the same kind.
    if (record.primary === true) {
      for (const [otherId, other] of table.entries()) {
        if (otherId === id || other.ownerId !== ownerId || other.kind !== record.kind || other.primary !== true) continue
        await table.update(otherId, current => ({ ...current, primary: false, updatedAt: now }))
      }
    }
    return toConnection(id, record)
  }

  /**
   * Remove one connection.
   * @param ownerId - the owning identity.
   * @param id - connection id.
   * @returns true when it existed.
   */
  async remove(ownerId: string, id: string): Promise<boolean> {
    const table = await this.table()
    const record = table.get(id)
    if (record === undefined || record.ownerId !== ownerId) return false
    return await table.delete(id)
  }

  /**
   * Check one connection for real: an IMAP or SMTP login, or a writable backup destination.
   * @param ownerId - the owning identity.
   * @param id - connection id.
   * @returns the probe outcome.
   */
  async probe(ownerId: string, id: string): Promise<ConnectionProbe> {
    const record = (await this.table()).get(id)
    if (record === undefined || record.ownerId !== ownerId) return { ok: false, detail: 'conexión no encontrada' }
    // A probe opens a socket with the stored secret: it answers to the same
    // policy as a send, or the deny list is one button away from being bypassed.
    if (record.kind !== 'backup') {
      const decision = checkEgress(this.egress, record.host ?? '')
      if (!decision.allowed) return { ok: false, detail: `destino no autorizado (${decision.reason})` }
    }
    if (record.kind === 'imap') {
      if (record.host === null || record.port === null || record.username === null || record.secret === null) {
        return { ok: false, detail: 'faltan host, puerto, usuario o contraseña' }
      }
      return await probeImap({
        host: record.host,
        port: record.port,
        secure: record.secure === true,
        starttls: record.starttls === true,
        user: record.username,
        password: record.secret,
      })
    }
    if (record.kind === 'smtp') {
      const credentials = await this.smtp(ownerId, id)
      if (credentials === undefined) return { ok: false, detail: 'faltan host, puerto, usuario o contraseña' }
      return await probeSmtp(credentials)
    }
    if (record.destination === null) return { ok: false, detail: 'falta el destino del respaldo' }
    return await probeBackup(record.destination)
  }

  /**
   * Read one of the owner's outgoing-server credentials.
   *
   * Like {@link imap}, this accessor returns a stored secret and exists for
   * host-side consumers that send mail as the owner; the browser never sees it.
   * @param ownerId - the owning identity.
   * @param id - a specific connection, or undefined for the primary SMTP row
   *   (the owner's flagged one, otherwise the first complete row).
   * @returns the credentials, or undefined when the owner has no usable server.
   */
  async smtp(ownerId: string, id?: string): Promise<SmtpCredentials | undefined> {
    const picked = await this.smtpUnchecked(ownerId, id)
    if (picked === undefined) return undefined
    assertEgressAllowed(this.egress, picked.host, 'smtp')
    return picked
  }

  /**
   * Find the outgoing connection whose login matches a mailbox address.
   * @param ownerId - the owning identity.
   * @param account - the mailbox address stored on the draft.
   * @returns the SMTP connection id, or undefined when the deployment sends
   *   through its primary row.
   */
  private async smtpIdForAccount(ownerId: string, account: string): Promise<string | undefined> {
    for (const [id, record] of (await this.table()).entries()) {
      if (record.ownerId !== ownerId || record.kind !== 'smtp') continue
      if (record.username === account) return id
    }
    return undefined
  }

  /**
   * Read the owner's outgoing-server row without consulting the egress policy.
   * @param ownerId - the owning identity.
   * @param id - a specific connection, or undefined for the primary SMTP row.
   * @returns the credentials, or undefined when the owner has no usable server.
   */
  private async smtpUnchecked(ownerId: string, id?: string): Promise<SmtpCredentials | undefined> {
    const rows: { readonly credentials: SmtpCredentials; readonly primary: boolean }[] = []
    for (const [key, record] of (await this.table()).entries()) {
      if (record.ownerId !== ownerId || record.kind !== 'smtp') continue
      if (id !== undefined && key !== id) continue
      if (record.host === null || record.port === null || record.username === null || record.secret === null) continue
      rows.push({
        credentials: {
          id: key,
          label: record.label,
          host: record.host,
          port: record.port,
          secure: record.secure === true,
          starttls: record.starttls === true,
          username: record.username,
          password: record.secret,
        },
        primary: record.primary === true,
      })
    }
    const chosen = rows.find(row => row.primary) ?? rows.at(0)
    return chosen?.credentials
  }

  /**
   * Deliver one message through the owner's outgoing server.
   * @param ownerId - the owning identity.
   * @param mail - the message to send.
   * @param connectionId - a specific SMTP connection, or undefined for the
   *   primary (or first complete) one.
   * @returns the generated `Message-ID` and the accepted recipients.
   */
  async sendMail(ownerId: string, mail: OutgoingMail, connectionId?: string): Promise<SentMail> {
    if (mail.to.length === 0) throw new Error('faberloom: el mensaje no tiene destinatarios')
    const credentials = await this.smtp(ownerId, connectionId)
    if (credentials === undefined) throw new Error('faberloom: no hay un servidor SMTP configurado; añádelo en Conexiones')
    assertEgressAllowed(this.egress, credentials.host, 'smtp')
    const sent = await sendSmtp(credentials, mail)
    return { messageId: sent.messageId, accepted: sent.accepted, via: credentials.label, raw: sent.raw }
  }
  /**
   * Read one of the owner's mailbox credentials.
   *
   * This is the only accessor that returns a stored secret, and it exists for
   * the inbound receiver, which has to log in to the owner's mailbox. The
   * browser never sees it: the panel reads {@link list}, which omits the secret.
   * @param ownerId - the owning identity.
   * @param id - a specific connection, or undefined for the primary mailbox
   *   (the owner's flagged one, otherwise the first complete row).
   * @returns the credentials, or undefined when the owner has no usable mailbox.
   */
  /* jscpd:ignore-start -- the IMAP accessor mirrors the SMTP one; the two connection kinds are independently owned */
  async imap(ownerId: string, id?: string): Promise<ImapCredentials | undefined> {
    const picked = await this.imapUnchecked(ownerId, id)
    if (picked === undefined) return undefined
    assertEgressAllowed(this.egress, picked.host, 'imap')
    return picked
  }

  /**
   * Read the owner's mailbox row without consulting the egress policy.
   * @param ownerId - the owning identity.
   * @param id - a specific connection, or undefined for the primary mailbox.
   * @returns the credentials, or undefined when the owner has no usable mailbox.
   */
  private async imapUnchecked(ownerId: string, id?: string): Promise<ImapCredentials | undefined> {
    const rows: { readonly credentials: ImapCredentials; readonly primary: boolean }[] = []
    for (const [key, record] of (await this.table()).entries()) {
      if (record.ownerId !== ownerId || record.kind !== 'imap') continue
      if (id !== undefined && key !== id) continue
      if (record.host === null || record.port === null || record.username === null || record.secret === null) continue
      rows.push({
        credentials: {
          id: key,
          label: record.label,
          host: record.host,
          port: record.port,
          secure: record.secure === true,
          starttls: record.starttls === true,
          username: record.username,
          password: record.secret,
        },
        primary: record.primary === true,
      })
    }
    const chosen = rows.find(row => row.primary) ?? rows.at(0)
    return chosen?.credentials
  }
  /* jscpd:ignore-end */

  /**
   * Sign in to the MWT.ONE console and mount one MCP server per company the
   * account can reach. The console issues a device-bound token per company;
   * the password is used only for the console login and is never stored.
   * @param ownerId - the product owner whose MCP registry rows receive the servers.
   * @param usuario - console user or email.
   * @param password - console password from the host form.
   * @returns the console email and the companies that were mounted.
   * @throws when the console refuses the login, returns no MCP company, or the MCP registry is absent.
   */
  async connectMwt(ownerId: string, usuario: string, password: string): Promise<MwtConnectResult> {
    const registry = this.ctx.get('faberloomMcpRegistry') as MwtMcpRegistry | undefined
    if (registry === undefined) throw new Error('faberloom: the MCP registry is not mounted')
    const consolaBase = (process.env.CONSOLA_API_BASE ?? 'https://consola.mwt.one/api').trim()
    const session = await signInMwtConsole(fetch, consolaBase, usuario, password)
    const deviceId = await this.deviceId()
    const credentials = await requestMwtDeviceToken(fetch, consolaBase, session.token, deviceId)
    if (credentials.length === 0) {
      throw new Error('La consola no devolvió ninguna empresa con MCP para esta cuenta.')
    }
    for (const credential of credentials) {
      await registry.save(ownerId, {
        name: mwtServerName(credential.key),
        transport: { transport: 'streamable-http', url: credential.mcpUrl },
        headers: { Authorization: `DeviceToken ${credential.token}` },
        enabled: true,
      })
    }
    return {
      email: session.email,
      companies: credentials.map(credential => ({ key: credential.key, name: credential.name })),
    }
  }

  /**
   * Remove every MWT.ONE MCP server this installation mounted for the owner.
   * @param ownerId - the product owner whose rows are removed.
   * @returns how many server rows were removed.
   */
  async disconnectMwt(ownerId: string): Promise<number> {
    const registry = this.ctx.get('faberloomMcpRegistry') as MwtMcpRegistry | undefined
    if (registry === undefined) throw new Error('faberloom: the MCP registry is not mounted')
    let removed = 0
    for (const row of await registry.list(ownerId)) {
      if (!row.name.startsWith('mwt-')) continue
      if (await registry.remove(ownerId, row.name)) removed += 1
    }
    return removed
  }

  /** Stable device id this installation presents to the console. */
  private deviceIdPromise: Promise<string> | undefined

  /**
   * Read the installation's device id, creating it once.
   * @returns the stable id.
   */
  private async deviceId(): Promise<string> {
    this.deviceIdPromise ??= (async () => {
      const home = process.env.DSH_HOME?.trim() ?? join(homedir(), '.dsh')
      const path = join(home, 'device-id')
      try {
        const existing = (await readFile(path, 'utf8')).trim()
        if (existing.length > 0) return existing
      } catch {
        // A missing device id is the first run; the id is created below.
      }
      const created = randomUUID()
      await mkdir(home, { recursive: true })
      await writeFile(path, `${created}\n`, { mode: 0o600 })
      return created
    })()
    return this.deviceIdPromise
  }

  /** The exportable resource catalog table. */
  private async catalogTable(): Promise<KvTable<string, CatalogResourceRecord>> {
    return (await this.domain()).table('catalog_resources')
  }

  /** The connection registry table. */
  private async registryTable(): Promise<KvTable<string, ConnectionRegistryRecord>> {
    return (await this.domain()).table('registry')
  }

  /** Per-connection write chains, so an idempotent event cannot race another. */
  private readonly registryChains = new Map<string, Promise<unknown>>()

  /**
   * Run one registry operation after the earlier operations for the same
   * connection, so a duplicate delivery and a stale revision are decided
   * inside the same serialized slot.
   * @param key - the owner-and-connection key.
   * @param operation - the write to run.
   * @returns the operation result.
   */
  private async serializeRegistry<T>(key: string, operation: () => Promise<T>): Promise<T> {
    const previous = this.registryChains.get(key) ?? Promise.resolve()
    const result = previous.then(operation)
    const tail = result.then(() => undefined, () => undefined)
    this.registryChains.set(key, tail)
    try {
      return await result
    } finally {
      if (this.registryChains.get(key) === tail) this.registryChains.delete(key)
    }
  }

  /**
   * Register or replace one exportable resource. The classification is stored
   * as declared; an unclassified, unreviewed, mixed, or inherited resource is
   * not exportable until its owner reviews it. The revision only goes up.
   * @param ownerId - the owning identity.
   * @param input - the resource, its class and its published descriptor.
   * @returns the stored resource.
   */
  async registerCatalogResource(ownerId: string, input: CatalogResourceInput): Promise<CatalogResource> {
    const table = await this.catalogTable()
    const key = `${ownerId}|${input.id}`
    const existing = table.get(key)
    const now = new Date().toISOString()
    const record: CatalogResourceRecord = {
      ownerId,
      id: input.id,
      version: input.version,
      provenance: input.provenance,
      companyId: input.companyId,
      distributorId: input.distributorId ?? null,
      brandId: input.brandId ?? null,
      spaceId: input.spaceId,
      audiences: [...(input.audiences ?? [])],
      dataClass: input.dataClass ?? null,
      ceoOnly: input.ceoOnly === true,
      mixed: input.mixed === true,
      inherited: input.inherited === true,
      reviewed: input.reviewed === true,
      exportableFields: [...(input.exportableFields ?? [])],
      descriptor: input.descriptor === undefined || input.descriptor === null
        ? null
        : {
          alias: input.descriptor.alias,
          purpose: input.descriptor.purpose,
          audiences: [...input.descriptor.audiences],
        },
      revision: (existing?.revision ?? 0) + 1,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    }
    if (existing === undefined) await table.put(key, record)
    else await table.update(key, () => record)
    return record
  }

  /**
   * List the resources one actor may discover. The origin title, the hidden
   * resources, and their counts never leave the service: the page contains only
   * the descriptors published to the requester's audiences.
   * @param requester - the actor and company fixed by the server.
   * @returns the discoverable page.
   */
  async catalog(requester: CatalogRequester): Promise<CatalogPage> {
    const table = await this.catalogTable()
    const resources: CatalogResource[] = []
    for (const [, record] of table.entries()) {
      if (record.ownerId !== requester.ownerId) continue
      if (!(await this.mayDiscover(requester, record))) continue
      resources.push(record)
    }
    return catalogPage(resources, requester)
  }

  /**
   * Whether one actor may read the catalog of one origin space. The owner sees
   * its own catalog; another actor needs an active `connections.discover`
   * grant for that origin space. A missing access service refuses.
   * @param requester - the actor asking.
   * @param resource - the resource whose origin is checked.
   * @returns whether discovery is authorized.
   */
  private async mayDiscover(requester: CatalogRequester, resource: CatalogResource): Promise<boolean> {
    if (requester.actorId === resource.ownerId) return true
    const access = this.ctx.get('faberloomAccess') as {
      readonly check?: (request: {
        readonly ownerId: string
        readonly action: string
        readonly agentId?: string
        readonly context?: string
      }) => Promise<{ readonly allowed: boolean }>
    } | undefined
    if (access?.check === undefined) return false
    const decision = await access.check({
      ownerId: resource.ownerId,
      action: 'connections.discover',
      agentId: requester.actorId,
      context: resource.spaceId,
    })
    return decision.allowed
  }

  /**
   * Record one fact about one connection. The event id makes delivery
   * idempotent: the same fact twice leaves one row and the same revision. A
   * stale revision never lowers the stored one, and a revoked connection never
   * returns to an active state.
   * @param ownerId - the owning identity.
   * @param input - the fact, its state and its declared revision.
   * @returns the row kept after the write.
   */
  async recordConnectionEvent(ownerId: string, input: ConnectionRegistryInput): Promise<ConnectionRegistryEntry> {
    const key = `${ownerId}|${input.connectionId}`
    return await this.serializeRegistry(key, () => this.writeRegistryFact(ownerId, input))
  }

  /** The immutable history of every connection revision. */
  private async historyTable(): Promise<KvTable<string, ConnectionRegistryRecord>> {
    return (await this.domain()).table('connection_history')
  }

  /** Values the origin registered for one resource and version. */
  private async valuesTable(): Promise<KvTable<string, ResourceValuesRecord>> {
    return (await this.domain()).table('resource_values')
  }

  /** Exact content the origin registered for one resource and version. */
  private async contentsTable(): Promise<KvTable<string, ResourceContentRecord>> {
    return (await this.domain()).table('resource_contents')
  }

  /** Delivery traces, reserved before values leave. */
  private async traceTable(): Promise<KvTable<string, DeliveryTraceRecord>> {
    return (await this.domain()).table('delivery_traces')
  }

  /** Provenance receipts on destination lines. */
  private async provenanceTable(): Promise<KvTable<string, ProvenanceReceiptRecord>> {
    return (await this.domain()).table('provenance')
  }

  /** Materialized copies. */
  private async copyTable(): Promise<KvTable<string, CopyRecordSchema>> {
    return (await this.domain()).table('copies')
  }

  /**
   * Apply one registry fact and append its revision to the immutable history.
   * The caller owns the per-connection serialization slot.
   * @param ownerId - the owning identity.
   * @param input - the fact.
   * @returns the row kept after the write.
   */
  private async writeRegistryFact(ownerId: string, input: ConnectionRegistryInput): Promise<ConnectionRegistryEntry> {
    const table = await this.registryTable()
    const key = `${ownerId}|${input.connectionId}`
    const current = table.get(key)
    const decision = applyRegistryEvent(current, ownerId, input, new Date().toISOString())
    if (decision.accepted) {
      const entry: ConnectionRegistryRecord = {
        ...decision.entry,
        fields: [...decision.entry.fields],
        resourceIds: [...decision.entry.resourceIds],
        resourceVersions: { ...decision.entry.resourceVersions },
      }
      await table.put(key, entry)
      await (await this.historyTable()).put(`${key}|${String(entry.revision)}`, entry)
    }
    return decision.entry
  }

  /** One catalog resource as the origin stored it. */
  private async catalogRecord(ownerId: string, resourceId: string): Promise<CatalogResourceRecord | undefined> {
    return (await this.catalogTable()).get(`${ownerId}|${resourceId}`)
  }

  /**
   * The identity that owns the origin Space. The single-user installation still
   * resolves it through the spaces service when one is mounted; without it, the
   * product owner is the origin owner.
   * @param ownerId - the product owner.
   * @param originSpaceId - the origin Space.
   * @returns the identity allowed to approve.
   */
  private async originOwnerOf(ownerId: string, originSpaceId: string): Promise<string> {
    const spaces = this.ctx.get('faberloomSpaces') as {
      readonly get?: (actor: { id: string; role: string; companyId: undefined; readOnly: boolean }, id: string) => Promise<{ readonly ownerId?: string }>
    } | undefined
    if (spaces?.get === undefined) return ownerId
    // A mounted spaces service must resolve the origin owner. A transient
    // failure fails closed: it must never fall back to the requester.
    const space = await spaces.get({ id: ownerId, role: 'admin', companyId: undefined, readOnly: false }, originSpaceId)
    if (space?.ownerId === undefined || space.ownerId.length === 0) {
      throw new ConnectionFlowError('INVALID_SCOPE', 'the origin Space owner is not confirmed')
    }
    return space.ownerId
  }

  /**
   * The destination identity used for the cross-brand exclusions. The
   * destination Space fixes the company; a missing or unreadable destination
   * fails closed instead of falling back to the caller's company.
   * @param ownerId - the owning identity.
   * @param requester - the actor fixed by the server.
   * @param destinationSpaceId - the destination Space.
   * @returns the requester scoped to the destination Space.
   */
  private async destinationRequester(
    ownerId: string,
    requester: CatalogRequester,
    destinationSpaceId: string,
  ): Promise<CatalogRequester> {
    const spaces = this.ctx.get('faberloomSpaces') as {
      readonly get?: (actor: { id: string; role: string; companyId: undefined; readOnly: boolean }, id: string) => Promise<{ readonly companyId?: string | null } | undefined>
    } | undefined
    if (spaces?.get === undefined) return requester
    try {
      const space = await spaces.get({ id: ownerId, role: 'admin', companyId: undefined, readOnly: false }, destinationSpaceId)
      if (space === undefined || space.companyId === undefined || space.companyId === null || space.companyId.length === 0) {
        throw new Error('missing company')
      }
      return { ...requester, companyId: space.companyId, distributorId: null }
    } catch {
      throw new ConnectionFlowError('INVALID_SCOPE', 'the destination Space is not available')
    }
  }

  /** One stored connection or a stable refusal. */
  private async requireEntry(ownerId: string, connectionId: string): Promise<ConnectionRegistryEntry> {
    const entry = (await this.registryTable()).get(`${ownerId}|${connectionId}`)
    if (entry === undefined) throw new ConnectionFlowError('INVALID_SCOPE', `connection ${connectionId} was not found`)
    return entry
  }

  /**
   * The actor asking for a delivery must belong to the owner's installation.
   * The catalog uses the requester's company for the cross-brand exclusions, so
   * a forged requester could otherwise name a friendlier company.
   * @param ownerId - the owning identity.
   * @param requester - the actor fixed by the server.
   */
  private assertRequester(ownerId: string, requester: CatalogRequester): void {
    if (requester.ownerId !== ownerId) {
      throw new ConnectionFlowError('INVALID_SCOPE', 'requester owner mismatch')
    }
  }

  /**
   * Register the values the origin may export for one resource version. Values
   * outside the reviewed projection are discarded; the catalog stays metadata.
   * @param ownerId - the owning identity.
   * @param input - resource, version, and the named values.
   * @returns the stored row.
   */
  async registerResourceValues(
    ownerId: string,
    input: { readonly resourceId: string; readonly version: string; readonly values: Readonly<Record<string, string>> },
  ): Promise<ResourceValuesRecord> {
    const resource = await this.catalogRecord(ownerId, input.resourceId)
    if (resource === undefined) throw new ConnectionFlowError('INVALID_SCOPE', 'unknown resource')
    if (resource.version !== input.version) throw new ConnectionFlowError('INVALID_SCOPE', 'resource version mismatch')
    if (!classifyResource(resource).exportable) throw new ConnectionFlowError('INVALID_SCOPE', 'resource is not exportable')
    const allowed = new Set(resource.exportableFields)
    const values: Record<string, string> = {}
    for (const [field, value] of Object.entries(input.values)) {
      if (allowed.has(field)) values[field] = value
    }
    const table = await this.valuesTable()
    const key = `${ownerId}|${input.resourceId}|${input.version}`
    const record: ResourceValuesRecord = {
      ownerId,
      resourceId: input.resourceId,
      version: input.version,
      values,
      updatedAt: new Date().toISOString(),
    }
    const existing = table.get(key)
    if (existing === undefined) {
      await table.put(key, record)
      return record
    }
    // A version is immutable: a different body under the same id and version
    // would let an approval deliver content it never saw. Compare by sorted
    // key so the same values in another order remain idempotent.
    const canonical = (body: Readonly<Record<string, string>>): string => JSON.stringify(
      Object.keys(body).sort().map(key => [key, body[key]]),
    )
    if (canonical(existing.values) !== canonical(values)) {
      throw new ConnectionFlowError('INVALID_SCOPE', 'a resource version is immutable; register a new version')
    }
    return existing
  }

  /**
   * Register the exact content of one resource version for a copy. The content
   * is immutable per version; a later copy reads it from here, never from the
   * destination.
   * @param ownerId - the owning identity.
   * @param input - resource, version, and the content.
   * @returns the stored row.
   */
  async registerResourceContent(
    ownerId: string,
    input: { readonly resourceId: string; readonly version: string; readonly content: string },
  ): Promise<ResourceContentRecord> {
    const resource = await this.catalogRecord(ownerId, input.resourceId)
    if (resource === undefined) throw new ConnectionFlowError('INVALID_SCOPE', 'unknown resource')
    if (resource.version !== input.version) throw new ConnectionFlowError('INVALID_SCOPE', 'resource version mismatch')
    if (!classifyResource(resource).exportable) throw new ConnectionFlowError('INVALID_SCOPE', 'resource is not exportable')
    const table = await this.contentsTable()
    const key = `${ownerId}|${input.resourceId}|${input.version}`
    const record: ResourceContentRecord = {
      ownerId,
      resourceId: input.resourceId,
      version: input.version,
      content: input.content,
      updatedAt: new Date().toISOString(),
    }
    const existing = table.get(key)
    if (existing === undefined) {
      await table.put(key, record)
      return record
    }
    if (existing.content !== input.content) {
      throw new ConnectionFlowError('INVALID_SCOPE', 'a resource version is immutable; register a new version')
    }
    return existing
  }

  /**
   * Open one connection request with its exact scope. The request is inert: it
   * grants nothing until the origin owner approves the version it saw.
   * @param ownerId - the owning identity.
   * @param requester - the actor fixed by the server.
   * @param input - the requested scope.
   * @returns the stored request.
   */
  async requestConnection(
    ownerId: string,
    requester: CatalogRequester,
    input: ConnectionRequestInput,
  ): Promise<ConnectionRegistryEntry> {
    if (requester.ownerId !== ownerId) throw new ConnectionFlowError('INVALID_SCOPE', 'requester owner mismatch')
    const key = `${ownerId}|${input.connectionId}`
    return await this.serializeRegistry(key, async () => {
      if ((await this.registryTable()).get(key) !== undefined) {
        throw new ConnectionFlowError('ALREADY_EXISTS', input.connectionId)
      }
      const now = new Date().toISOString()
      const fact = connectionRequestFact({ ...input, requesterId: requester.actorId }, now)
      const scope = validateRequestScope({ ...input, requesterId: requester.actorId }, now)
      const destination = await this.destinationRequester(ownerId, requester, scope.destinationSpaceId)
      const projectable: Record<string, readonly string[]> = {}
      for (const resourceId of scope.resourceIds) {
        const resource = await this.catalogRecord(ownerId, resourceId)
        if (resource === undefined || resource.spaceId !== scope.originSpaceId) {
          throw new ConnectionFlowError('INVALID_SCOPE', `resource ${resourceId} is not in the origin`)
        }
        if (!classifyResource(resource).exportable) {
          throw new ConnectionFlowError('INVALID_SCOPE', `resource ${resourceId} is not exportable`)
        }
        if (resource.version !== scope.resourceVersions[resourceId]) {
          throw new ConnectionFlowError('INVALID_SCOPE', `resource ${resourceId} changed since the request`)
        }
        projectable[resourceId] = projectableFields(resource, destination)
      }
      validateProjection(scope, projectable)
      const originOwnerId = await this.originOwnerOf(ownerId, scope.originSpaceId)
      return await this.writeRegistryFact(ownerId, { ...fact.input, originOwnerId })
    })
  }

  /**
   * Approve, approve with less scope, or reject one request. Only the origin
   * owner may decide, and only against the exact revision and fingerprint seen.
   * @param ownerId - the owning identity.
   * @param approverId - the actor deciding.
   * @param connectionId - the request.
   * @param decision - the decision and the version it saw.
   * @returns the advanced row.
   */
  async decideConnection(
    ownerId: string,
    approverId: string,
    connectionId: string,
    decision: ConnectionDecisionInput,
  ): Promise<ConnectionRegistryEntry> {
    const key = `${ownerId}|${connectionId}`
    return await this.serializeRegistry(key, async () => {
      const current = (await this.registryTable()).get(key)
      if (current === undefined) throw new ConnectionFlowError('INVALID_SCOPE', `connection ${connectionId} was not found`)
      const originOwnerId = current.originOwnerId
      if (originOwnerId === null || approverId !== originOwnerId) {
        throw new ConnectionFlowError('NOT_ORIGIN_OWNER', 'only the origin owner approves')
      }
      const fact = connectionDecisionFact(current, decision, approverId, new Date().toISOString())
      if (fact.state === 'approved') {
        const requester: CatalogRequester = {
          ownerId,
          actorId: current.requesterId ?? ownerId,
          companyId: '',
          audiences: ['owner'],
        }
        const destination = await this.destinationRequester(ownerId, requester, current.destinationSpaceId)
        const projectable: Record<string, readonly string[]> = {}
        for (const resourceId of current.resourceIds) {
          const resource = await this.catalogRecord(ownerId, resourceId)
          if (resource === undefined) continue
          projectable[resourceId] = projectableFields(resource, destination)
        }
        validateProjection(validateRequestScope({
          connectionId,
          requesterId: current.requesterId ?? ownerId,
          originSpaceId: current.originSpaceId,
          destinationSpaceId: current.destinationSpaceId,
          form: current.form,
          fields: fact.fields,
          resourceIds: current.resourceIds,
          resourceVersions: current.resourceVersions,
          purpose: current.purpose,
          caseId: current.caseId,
          validUntil: fact.validUntil ?? null,
          singleUse: current.singleUse,
        }, new Date().toISOString()), projectable)
      }
      return await this.writeRegistryFact(ownerId, fact)
    })
  }

  /**
   * Revoke one connection. Revocation is terminal, advances the revision, and
   * marks every receipt and copy derived from it as revoked.
   * @param ownerId - the owning identity.
   * @param revokedBy - the actor revoking.
   * @param connectionId - the connection.
   * @returns the revoked row.
   */
  async revokeConnection(ownerId: string, revokedBy: string, connectionId: string): Promise<ConnectionRegistryEntry> {
    const key = `${ownerId}|${connectionId}`
    const entry = await this.serializeRegistry(key, async () => {
      const current = (await this.registryTable()).get(key)
      if (current === undefined) throw new ConnectionFlowError('INVALID_SCOPE', `connection ${connectionId} was not found`)
      const originOwnerId = current.originOwnerId
      if (originOwnerId === null || (revokedBy !== originOwnerId && revokedBy !== ownerId)) {
        throw new ConnectionFlowError('NOT_ORIGIN_OWNER', 'only the origin owner revokes')
      }
      return await this.writeRegistryFact(ownerId, connectionRevocationFact(current, revokedBy, new Date().toISOString()))
    })
    await this.markDerivatives(ownerId, connectionId)
    return entry
  }

  /** Mark every receipt and copy of one connection as revoked. */
  private async markDerivatives(ownerId: string, connectionId: string): Promise<void> {
    const provenance = await this.provenanceTable()
    for (const [key, record] of provenance.entries()) {
      if (record.ownerId !== ownerId || record.connectionId !== connectionId || record.state === 'revoked') continue
      await provenance.update(key, () => ({ ...record, state: 'revoked' }))
    }
    const copies = await this.copyTable()
    for (const [key, record] of copies.entries()) {
      if (record.ownerId !== ownerId || record.connectionId !== connectionId || record.state === 'revoked') continue
      await copies.update(key, () => ({ ...record, state: 'revoked' }))
    }
  }

  /**
   * List one revision and the current one, so a surface can show a stale
   * version's state and link to the live one.
   * @param ownerId - the owning identity.
   * @param connectionId - the connection.
   * @param revision - the revision asked for.
   * @returns the stored revision and the current row.
   */
  async connectionVersion(
    ownerId: string,
    connectionId: string,
    revision: number,
  ): Promise<{ readonly entry: ConnectionRegistryEntry; readonly current: ConnectionRegistryEntry; readonly isCurrent: boolean }> {
    const current = await this.requireEntry(ownerId, connectionId)
    const entry = (await this.historyTable()).get(`${ownerId}|${connectionId}|${String(revision)}`)
    if (entry === undefined) {
      throw new ConnectionFlowError('INVALID_SCOPE', `revision ${String(revision)} was not found`)
    }
    const now = new Date().toISOString()
    return {
      entry: { ...entry, state: connectionStateAt(entry, now) },
      current: { ...current, state: connectionStateAt(current, now) },
      isCurrent: entry.revision === current.revision,
    }
  }

  /**
   * List every stored revision of one connection, oldest first.
   * @param ownerId - the owning identity.
   * @param connectionId - the connection.
   * @returns the immutable revisions.
   */
  async connectionHistory(ownerId: string, connectionId: string): Promise<readonly ConnectionRegistryEntry[]> {
    const out: ConnectionRegistryEntry[] = []
    const now = new Date().toISOString()
    for (const [key, record] of (await this.historyTable()).entries()) {
      if (!key.startsWith(`${ownerId}|${connectionId}|`)) continue
      out.push({ ...record, state: connectionStateAt(record, now) })
    }
    out.sort((left, right) => left.revision - right.revision)
    return out
  }

  /**
   * List one owner's registered connections, oldest id first, with the state
   * computed at this instant (an approved connection past its date is expired).
   * @param ownerId - the owning identity.
   * @returns the registry rows.
   */
  async connectionRegistry(ownerId: string): Promise<readonly ConnectionRegistryEntry[]> {
    const now = new Date().toISOString()
    const out: ConnectionRegistryEntry[] = []
    for (const [, record] of (await this.registryTable()).entries()) {
      if (record.ownerId === ownerId) out.push({ ...record, state: connectionStateAt(record, now) })
    }
    out.sort((left, right) => left.connectionId.localeCompare(right.connectionId))
    return out
  }

  /** The requests still waiting for the origin owner. */
  async connectionRequests(ownerId: string): Promise<readonly ConnectionRegistryEntry[]> {
    return (await this.connectionRegistry(ownerId)).filter(entry => entry.state === 'requested')
  }

  /** The traces of one connection, oldest first. */
  private async tracesOf(ownerId: string, connectionId: string): Promise<DeliveryTrace[]> {
    const out: DeliveryTrace[] = []
    for (const [, record] of (await this.traceTable()).entries()) {
      if (record.ownerId !== ownerId || record.connectionId !== connectionId) continue
      out.push({
        traceId: record.traceId,
        reason: record.reason as DeliveryTrace['reason'],
        allowed: record.allowed,
        fields: record.fields,
        resourceId: record.resourceId,
        resourceVersion: record.resourceVersion,
        caseId: record.caseId,
        revision: record.revision,
        at: record.at,
      })
    }
    out.sort((left, right) => left.at.localeCompare(right.at) || left.traceId.localeCompare(right.traceId))
    return out
  }

  /**
   * Deliver the approved fields of one resource version. The trace is written
   * before any value is returned; a revoked, expired, stale, or out-of-scope
   * delivery is refused and still audited. The call is serialized with
   * revocation for the same connection.
   * @param ownerId - the owning identity.
   * @param requester - the actor fixed by the server.
   * @param connectionId - the connection.
   * @param request - trace, case, resource, version, and fields.
   * @returns the decision, values, missing fields, and trace.
   */
  async deliverConnection(
    ownerId: string,
    requester: CatalogRequester,
    connectionId: string,
    request: DeliveryRequest,
  ): Promise<{
    readonly decision: DeliveryDecision
    readonly values: Readonly<Record<string, string>>
    readonly missing: readonly string[]
    readonly trace: DeliveryTrace
  }> {
    this.assertRequester(ownerId, requester)
    const key = `${ownerId}|${connectionId}`
    return await this.serializeRegistry(key, async () => {
      const entry = await this.requireEntry(ownerId, connectionId)
      const resource = await this.catalogRecord(ownerId, request.resourceId) ?? null
      const traceTable = await this.traceTable()
      const traceKey = `${ownerId}|${request.traceId}`
      const priorRecord = traceTable.get(traceKey)
      if (priorRecord !== undefined && priorRecord.connectionId !== connectionId) {
        throw new ConnectionFlowError('ALREADY_DECIDED', 'trace id belongs to another connection')
      }
      const prior: DeliveryTrace | null = priorRecord === undefined ? null : {
        traceId: priorRecord.traceId,
        reason: priorRecord.reason as DeliveryTrace['reason'],
        allowed: priorRecord.allowed,
        fields: priorRecord.fields,
        resourceId: priorRecord.resourceId,
        resourceVersion: priorRecord.resourceVersion,
        caseId: priorRecord.caseId,
        revision: priorRecord.revision,
        at: priorRecord.at,
      }
      const destination = await this.destinationRequester(ownerId, requester, entry.destinationSpaceId)
      let decision = decideDelivery(entry, resource, request, destination, new Date().toISOString(), prior, 'extract')
      if (prior === null && entry.singleUse && singleUseConsumed(await this.tracesOf(ownerId, connectionId))) {
        decision = { allowed: false, reason: 'SINGLE_USE_CONSUMED', fields: [] }
      }
      const now = new Date().toISOString()
      const trace: DeliveryTrace = {
        traceId: request.traceId,
        reason: decision.reason,
        allowed: decision.allowed,
        fields: decision.fields,
        resourceId: request.resourceId,
        resourceVersion: request.resourceVersion,
        caseId: request.caseId,
        revision: entry.revision,
        at: now,
      }
      if (prior === null) await traceTable.put(traceKey, { ownerId, ...trace, connectionId, fields: [...request.fields] })
      if (!decision.allowed) return { decision, values: {}, missing: [], trace }
      const values = (await this.valuesTable()).get(`${ownerId}|${request.resourceId}|${request.resourceVersion}`)?.values ?? {}
      const delivered: Record<string, string> = {}
      const missing: string[] = []
      for (const field of decision.fields) {
        const value = values[field]
        if (value === undefined) missing.push(field)
        else delivered[field] = value
      }
      if (prior === null) {
        const receipt: ProvenanceRecord = {
          ownerId,
          receiptId: request.traceId,
          caseId: entry.caseId,
          connectionId: entry.connectionId,
          revision: entry.revision,
          originSpaceId: entry.originSpaceId,
          destinationSpaceId: entry.destinationSpaceId,
          resourceId: request.resourceId,
          resourceVersion: request.resourceVersion,
          fields: decision.fields,
          state: 'active',
          createdAt: now,
        }
        await (await this.provenanceTable()).put(`${ownerId}|${request.traceId}`, { ...receipt, fields: [...receipt.fields] })
      }
      return { decision, values: delivered, missing, trace }
    })
  }

  /**
   * Read one referenced value live. Every call revalidates the connection, the
   * resource, and its exact version, and writes its own trace; a revoked or
   * stale reference is refused even when an earlier read succeeded.
   * @param ownerId - the owning identity.
   * @param requester - the actor fixed by the server.
   * @param connectionId - the reference connection.
   * @param request - trace, case, resource, version, and fields.
   * @returns the decision, live values, and the receipt when it was delivered.
   */
  async readReference(
    ownerId: string,
    requester: CatalogRequester,
    connectionId: string,
    request: DeliveryRequest,
  ): Promise<{
    readonly decision: DeliveryDecision
    readonly values: Readonly<Record<string, string>>
    readonly missing: readonly string[]
    readonly receipt: ProvenanceRecord | null
  }> {
    this.assertRequester(ownerId, requester)
    const key = `${ownerId}|${connectionId}`
    return await this.serializeRegistry(key, async () => {
      const entry = await this.requireEntry(ownerId, connectionId)
      const resource = await this.catalogRecord(ownerId, request.resourceId) ?? null
      const traceTable = await this.traceTable()
      const priorRecord = traceTable.get(`${ownerId}|${request.traceId}`)
      if (priorRecord !== undefined && priorRecord.connectionId !== connectionId) {
        return {
          decision: { allowed: false, reason: 'TRACE_CONFLICT', fields: [] },
          values: {},
          missing: [],
          receipt: null,
        }
      }
      const prior: DeliveryTrace | null = priorRecord === undefined ? null : {
        traceId: priorRecord.traceId,
        reason: priorRecord.reason as DeliveryTrace['reason'],
        allowed: priorRecord.allowed,
        fields: priorRecord.fields,
        resourceId: priorRecord.resourceId,
        resourceVersion: priorRecord.resourceVersion,
        caseId: priorRecord.caseId,
        revision: priorRecord.revision,
        at: priorRecord.at,
      }
      const now = new Date().toISOString()
      const destination = await this.destinationRequester(ownerId, requester, entry.destinationSpaceId)
      let decision = decideDelivery(entry, resource, request, destination, now, prior, 'reference')
      if (prior === null && entry.singleUse && singleUseConsumed(await this.tracesOf(ownerId, connectionId))) {
        decision = { allowed: false, reason: 'SINGLE_USE_CONSUMED', fields: [] }
      }
      if (prior === null) {
        await traceTable.put(`${ownerId}|${request.traceId}`, {
          ownerId,
          traceId: request.traceId,
          connectionId: entry.connectionId,
          revision: entry.revision,
          reason: decision.reason,
          allowed: decision.allowed,
          fields: [...request.fields],
          resourceId: request.resourceId,
          resourceVersion: request.resourceVersion,
          caseId: request.caseId,
          at: now,
        })
      }
      if (!decision.allowed) return { decision, values: {}, missing: [], receipt: null }
      const storedReceipt = (await this.provenanceTable()).get(`${ownerId}|${request.traceId}`)
      if (storedReceipt !== undefined) {
        const values = (await this.valuesTable()).get(`${ownerId}|${request.resourceId}|${request.resourceVersion}`)?.values ?? {}
        const delivered: Record<string, string> = {}
        const missing: string[] = []
        for (const field of decision.fields) {
          const value = values[field]
          if (value === undefined) missing.push(field)
          else delivered[field] = value
        }
        return { decision, values: delivered, missing, receipt: storedReceipt }
      }
      const values = (await this.valuesTable()).get(`${ownerId}|${request.resourceId}|${request.resourceVersion}`)?.values ?? {}
      const delivered: Record<string, string> = {}
      const missing: string[] = []
      for (const field of decision.fields) {
        const value = values[field]
        if (value === undefined) missing.push(field)
        else delivered[field] = value
      }
      const receipt: ProvenanceRecord = {
        ownerId,
        receiptId: request.traceId,
        caseId: entry.caseId,
        connectionId: entry.connectionId,
        revision: entry.revision,
        originSpaceId: entry.originSpaceId,
        destinationSpaceId: entry.destinationSpaceId,
        resourceId: request.resourceId,
        resourceVersion: request.resourceVersion,
        fields: decision.fields,
        state: 'active',
        createdAt: now,
      }
      await (await this.provenanceTable()).put(`${ownerId}|${request.traceId}`, { ...receipt, fields: [...receipt.fields] })
      return { decision, values: delivered, missing, receipt }
    })
  }

  /**
   * Materialize one exact resource version as a copy. A copy has its own gate:
   * the connection must be of form `copy` and the content is hashed and sized
   * before it is stored.
   * @param ownerId - the owning identity.
   * @param requester - the actor fixed by the server.
   * @param connectionId - the copy connection.
   * @param input - trace, case, resource, version, fields, and copy id.
   * @returns the copy, including the origin's content.
   */
  async copyConnection(
    ownerId: string,
    requester: CatalogRequester,
    connectionId: string,
    input: DeliveryRequest & { readonly copyId: string },
  ): Promise<{ readonly decision: DeliveryDecision; readonly copy: CopyRecord | null }> {
    this.assertRequester(ownerId, requester)
    const key = `${ownerId}|${connectionId}`
    return await this.serializeRegistry(key, async () => {
      const entry = await this.requireEntry(ownerId, connectionId)
      const resource = await this.catalogRecord(ownerId, input.resourceId) ?? null
      const traceTable = await this.traceTable()
      const traceKey = `${ownerId}|${input.traceId}`
      const priorRecord = traceTable.get(traceKey)
      if (priorRecord !== undefined && priorRecord.connectionId !== connectionId) {
        return { decision: { allowed: false, reason: 'TRACE_CONFLICT' as const, fields: [] }, copy: null }
      }
      const prior: DeliveryTrace | null = priorRecord === undefined ? null : {
        traceId: priorRecord.traceId,
        reason: priorRecord.reason as DeliveryTrace['reason'],
        allowed: priorRecord.allowed,
        fields: priorRecord.fields,
        resourceId: priorRecord.resourceId,
        resourceVersion: priorRecord.resourceVersion,
        caseId: priorRecord.caseId,
        revision: priorRecord.revision,
        at: priorRecord.at,
      }
      const destination = await this.destinationRequester(ownerId, requester, entry.destinationSpaceId)
      let decision = decideCopy(entry, resource, input, destination, new Date().toISOString(), prior)
      if (prior === null && entry.singleUse && singleUseConsumed(await this.tracesOf(ownerId, connectionId))) {
        decision = { allowed: false, reason: 'SINGLE_USE_CONSUMED', fields: [] }
      }
      /** Persist the final decision once, before any content is returned. */
      const persistTrace = async (final: DeliveryDecision): Promise<void> => {
        if (prior !== null) return
        await traceTable.put(traceKey, {
          ownerId,
          traceId: input.traceId,
          connectionId,
          revision: entry.revision,
          reason: final.reason,
          allowed: final.allowed,
          fields: [...input.fields],
          resourceId: input.resourceId,
          resourceVersion: input.resourceVersion,
          caseId: input.caseId,
          at: new Date().toISOString(),
        })
      }
      if (!decision.allowed) {
        await persistTrace(decision)
        return { decision, copy: null }
      }
      const existing = (await this.copyTable()).get(`${ownerId}|${input.copyId}`)
      if (existing !== undefined) {
        // A copy id is not a shared handle: the same id under another
        // connection, resource, or version must not return the foreign copy.
        if (existing.connectionId !== connectionId
          || existing.resourceId !== input.resourceId
          || existing.resourceVersion !== input.resourceVersion) {
          throw new ConnectionFlowError('INVALID_SCOPE', 'copy id belongs to another element')
        }
        await persistTrace(decision)
        return { decision, copy: { ...existing } }
      }
      const originContent = (await this.contentsTable()).get(`${ownerId}|${input.resourceId}|${input.resourceVersion}`)
      if (originContent === undefined) {
        decision = { allowed: false, reason: 'COPY_NOT_APPROVED', fields: [] }
        await persistTrace(decision)
        return { decision, copy: null }
      }
      await persistTrace(decision)
      const digest = copyDigest(originContent.content)
      const copy: CopyRecord = {
        ownerId,
        copyId: input.copyId,
        connectionId,
        revision: entry.revision,
        caseId: entry.caseId,
        originSpaceId: entry.originSpaceId,
        destinationSpaceId: entry.destinationSpaceId,
        resourceId: input.resourceId,
        resourceVersion: input.resourceVersion,
        sha256: digest.sha256,
        bytes: digest.bytes,
        state: 'active',
        createdAt: new Date().toISOString(),
        content: originContent.content,
      }
      await (await this.copyTable()).put(`${ownerId}|${input.copyId}`, copy)
      await (await this.provenanceTable()).put(`${ownerId}|${input.traceId}`, {
        ownerId,
        receiptId: input.traceId,
        caseId: entry.caseId,
        connectionId,
        revision: entry.revision,
        originSpaceId: entry.originSpaceId,
        destinationSpaceId: entry.destinationSpaceId,
        resourceId: input.resourceId,
        resourceVersion: input.resourceVersion,
        fields: [...decision.fields],
        state: 'active',
        createdAt: copy.createdAt,
      })
      return { decision, copy }
    })
  }

  /**
   * Read one materialized copy. A copy whose connection was revoked is marked
   * and refused; the stored bytes and digest never change.
   * @param ownerId - the owning identity.
   * @param copyId - the copy.
   * @returns the copy, or null when it is not readable.
   */
  async readCopy(ownerId: string, copyId: string): Promise<CopyRecord | null> {
    const table = await this.copyTable()
    const record = table.get(`${ownerId}|${copyId}`)
    if (record === undefined) return null
    if (record.state === 'revoked') return null
    const entry = (await this.registryTable()).get(`${ownerId}|${record.connectionId}`)
    if (entry === undefined || connectionStateAt(entry, new Date().toISOString()) !== 'approved') {
      await table.update(`${ownerId}|${copyId}`, () => ({ ...record, state: 'revoked' }))
      return null
    }
    return { ...record }
  }

  /**
   * The provenance receipts of one case, oldest first. A line shows where its
   * value came from without opening the origin Space.
   * @param ownerId - the owning identity.
   * @param caseId - the case.
   * @returns the receipts.
   */
  async provenanceForCase(ownerId: string, caseId: string): Promise<readonly ProvenanceRecord[]> {
    const out: ProvenanceRecord[] = []
    const now = new Date().toISOString()
    const table = await this.provenanceTable()
    for (const [key, record] of table.entries()) {
      if (record.ownerId !== ownerId || record.caseId !== caseId) continue
      const live = await this.refreshReceipt(ownerId, key, record, now)
      out.push(live)
    }
    out.sort((left, right) => left.createdAt.localeCompare(right.createdAt))
    return out
  }

  /**
   * Recompute one receipt's state from the live connection. A revoked, expired,
   * or missing connection never leaves a receipt looking active, even when a
   * revocation failed halfway through marking its derivatives.
   * @param ownerId - the owning identity.
   * @param key - the receipt key.
   * @param record - the stored receipt.
   * @param now - the instant to evaluate.
   * @returns the live receipt.
   */
  private async refreshReceipt(
    ownerId: string,
    key: string,
    record: ProvenanceReceiptRecord,
    now: string,
  ): Promise<ProvenanceReceiptRecord> {
    if (record.state === 'revoked') return record
    const entry = (await this.registryTable()).get(`${ownerId}|${record.connectionId}`)
    if (entry !== undefined && connectionStateAt(entry, now) === 'approved') return record
    const revoked: ProvenanceReceiptRecord = { ...record, state: 'revoked' }
    await (await this.provenanceTable()).put(key, revoked)
    return revoked
  }

  /**
   * The provenance receipts of one connection.
   * @param ownerId - the owning identity.
   * @param connectionId - the connection.
   * @returns the receipts.
   */
  async provenanceForConnection(ownerId: string, connectionId: string): Promise<readonly ProvenanceRecord[]> {
    const out = (await this.allProvenance(ownerId)).filter(record => record.connectionId === connectionId)
    out.sort((left, right) => left.createdAt.localeCompare(right.createdAt))
    return out
  }

  /** Every provenance receipt of one owner. */
  private async allProvenance(ownerId: string): Promise<readonly ProvenanceRecord[]> {
    const out: ProvenanceRecord[] = []
    const now = new Date().toISOString()
    const table = await this.provenanceTable()
    for (const [key, record] of table.entries()) {
      if (record.ownerId === ownerId) out.push(await this.refreshReceipt(ownerId, key, record, now))
    }
    return out
  }
}

export default FaberLoomConnections
