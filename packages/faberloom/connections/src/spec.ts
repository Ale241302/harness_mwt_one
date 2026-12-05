/**
 * The connections domain declaration: the per-user connection record schema and
 * the `defineDomain` spec the service opens.
 * @module @deepseek-ai/dsh-faberloom-connections/src/spec
 */

import { z } from 'zod'
import { defineDomain, domainTable } from '@deepseek-ai/dsh-storage-domain'

/** Durable connection record: one integration the owner configured. */
export const connectionRecord = z.object({
  ownerId: z.string(),
  kind: z.enum(['imap', 'smtp', 'backup']),
  label: z.string(),
  host: z.string().nullable(),
  port: z.number().nullable(),
  secure: z.boolean().nullable(),
  // Optional so rows written before the field existed still validate; every
  // write fills it in.
  starttls: z.boolean().optional(),
  // The mailbox the inbound receiver reads when the owner has several.
  primary: z.boolean().optional(),
  username: z.string().nullable(),
  secret: z.string().nullable(),
  destination: z.string().nullable(),
  retentionDays: z.number().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
})

/** One stored connection, inferred from {@link connectionRecord}. */
export type ConnectionRecord = z.infer<typeof connectionRecord>

/** Durable email draft: one message an agent prepared for owner approval. */
export const draftRecord = z.object({
  ownerId: z.string(),
  to: z.array(z.string()),
  cc: z.array(z.string()),
  bcc: z.array(z.string()).default([]),
  subject: z.string(),
  text: z.string(),
  // Authored HTML body; empty means the send derives the alternative from the
  // text and the account signature.
  html: z.string().default(''),
  status: z.enum(['draft', 'sent', 'rejected']),
  // Mailbox the draft will be sent from, as the owner sees it in the rail.
  // Legacy rows carry no account and resolve to the primary one on send.
  account: z.string().nullable().default(null),
  // The AI's original text, kept to capture the owner's correction on send.
  aiText: z.string().nullable().default(null),
  inReplyTo: z.string().nullable(),
  references: z.array(z.string()).default([]),
  // Files live with the draft so the approved message is the one transmitted:
  // the reviewer sees the bytes before the send.
  attachments: z.array(z.object({
    name: z.string(),
    mediaType: z.string(),
    contentBase64: z.string(),
    size: z.number(),
  })).default([]),
  spaceId: z.string().nullable(),
  // v1 rows predate origin and agent metadata; reads normalize it to null.
  originUid: z.string().nullable().default(null),
  originReason: z.string().nullable().default(null),
  originMailbox: z.string().nullable().default(null),
  agentSessionId: z.string().nullable().default(null),
  createdAt: z.string(),
  updatedAt: z.string(),
  sentAt: z.string().nullable(),
})

/** One stored draft, inferred from {@link draftRecord}. */
export type DraftRecord = z.infer<typeof draftRecord>

/** Complete restorable contents captured in a draft revision. */
export const draftSnapshotRecord = z.object({
  to: z.array(z.string()),
  cc: z.array(z.string()),
  bcc: z.array(z.string()),
  subject: z.string(),
  text: z.string(),
  html: z.string().default(''),
  account: z.string().nullable(),
  attachments: z.array(z.object({
    name: z.string(),
    mediaType: z.string(),
    contentBase64: z.string(),
    size: z.number(),
  })),
  aiText: z.string().nullable(),
  inReplyTo: z.string().nullable(),
  references: z.array(z.string()),
  spaceId: z.string().nullable(),
  originUid: z.string().nullable(),
  originReason: z.string().nullable(),
  originMailbox: z.string().nullable(),
})

/** One immutable snapshot in a draft's durable, owner-scoped history. */
export const draftRevisionRecord = z.object({
  draftId: z.string(),
  ownerId: z.string(),
  revision: z.number().int().positive(),
  createdAt: z.string(),
  source: z.enum(['initial', 'human', 'agent', 'restore']),
  instruction: z.string().nullable(),
  snapshot: draftSnapshotRecord,
})

/** One stored draft revision, inferred from {@link draftRevisionRecord}. */
export type DraftRevisionRecord = z.infer<typeof draftRevisionRecord>

/** One attempt to send one approved draft. */
export const sendIntentRecord = z.object({
  ownerId: z.string(),
  draftId: z.string(),
  /** SHA-256 of the exact message the owner reviewed: envelope, body and files. */
  revision: z.string(),
  status: z.enum(['prepared', 'sending', 'sent', 'failed', 'unknown']),
  /** Envelope sender the attempt used, or null while it resolves to primary. */
  from: z.string().nullable(),
  to: z.array(z.string()),
  cc: z.array(z.string()),
  bcc: z.array(z.string()),
  subject: z.string(),
  textHash: z.string(),
  /** SHA-256 of the sanitized authored markup; the hash of the empty string when the draft carried none. */
  htmlHash: z.string().default(''),
  attachmentHashes: z.array(z.object({ name: z.string(), sha256: z.string() })),
  inReplyTo: z.string().nullable(),
  references: z.array(z.string()),
  /** Transport `Message-ID`, once the server accepted the message. */
  messageId: z.string().nullable(),
  /** Failure text, when the attempt failed or stayed unknown. */
  error: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
})

/** One stored send attempt, inferred from {@link sendIntentRecord}. */
export type SendIntentRecord = z.infer<typeof sendIntentRecord>

/** Durable auto-send policy for one owner (and space, when scoped). */
export const emailPolicyRecord = z.object({
  ownerId: z.string(),
  spaceId: z.string().nullable(),
  enabled: z.boolean(),
  threshold: z.number(),
  // Consecutive AI drafts sent without owner edits.
  cleanSends: z.number(),
  updatedAt: z.string(),
})

/** One stored auto-send policy, inferred from {@link emailPolicyRecord}. */
export type EmailPolicyRecord = z.infer<typeof emailPolicyRecord>

/** One stored email signature, keyed by owner and outgoing account. */
export const signatureRecord = z.object({
  ownerId: z.string(),
  /** Mailbox the signature belongs to; null is the primary account. */
  account: z.string().nullable(),
  /** Plain-text signature body, as the owner wrote it. */
  text: z.string(),
  /** HTML signature body; empty sends no HTML part. */
  html: z.string().default(''),
  /** Whether a new mail starts with this signature. */
  auto: z.boolean(),
  updatedAt: z.string(),
})

/** One stored signature, inferred from {@link signatureRecord}. */
export type SignatureRecord = z.infer<typeof signatureRecord>

/** One stored reply state of a mail thread for one outgoing mailbox. */
export const mailThreadRecord = z.object({
  ownerId: z.string(),
  /** Outgoing mailbox; the empty string is the primary account. */
  account: z.string(),
  /** Root `Message-ID` of the thread, or the answered message when it has none. */
  threadKey: z.string(),
  /** `Message-ID` of the message the stored draft answers. */
  messageKey: z.string(),
  /** What happened to this thread's reply. */
  status: z.enum(['drafted', 'sent', 'dismissed']),
  /** Draft that represents the thread, or null once it left. */
  draftId: z.string().nullable(),
  /** Owner reason retained when the draft was discarded. */
  reason: z.string().nullable(),
  updatedAt: z.string(),
})

/** One stored mail-thread reply state, inferred from {@link mailThreadRecord}. */
export type MailThreadRecord = z.infer<typeof mailThreadRecord>

/** One discovery descriptor the owner published for one audience. */
export const catalogDescriptorRecord = z.object({
  alias: z.string(),
  purpose: z.string(),
  audiences: z.array(z.string()),
})

/** Durable catalog resource: class, projection, and published descriptor. */
export const catalogResourceRecord = z.object({
  ownerId: z.string(),
  id: z.string(),
  version: z.string(),
  provenance: z.string(),
  companyId: z.string(),
  distributorId: z.string().nullable().default(null),
  brandId: z.string().nullable().default(null),
  spaceId: z.string(),
  audiences: z.array(z.string()).default([]),
  dataClass: z.enum(['N0', 'N1', 'N2', 'N3', 'N4']).nullable().default(null),
  ceoOnly: z.boolean().default(false),
  mixed: z.boolean().default(false),
  inherited: z.boolean().default(false),
  reviewed: z.boolean().default(false),
  exportableFields: z.array(z.string()).default([]),
  descriptor: catalogDescriptorRecord.nullable().default(null),
  revision: z.number().int().nonnegative(),
  createdAt: z.string(),
  updatedAt: z.string(),
})

/** One stored catalog resource, inferred from {@link catalogResourceRecord}. */
export type CatalogResourceRecord = z.infer<typeof catalogResourceRecord>

/** What the origin approved, with the version and fingerprint it saw. */
export const connectionApprovalRecord = z.object({
  approvedBy: z.string(),
  approvedAt: z.string(),
  version: z.string(),
  fingerprint: z.string(),
})

/** Durable connection registry row: one connection with a monotonic revision. */
export const connectionRegistryRecord = z.object({
  ownerId: z.string(),
  connectionId: z.string(),
  originSpaceId: z.string(),
  destinationSpaceId: z.string(),
  form: z.enum(['extract', 'reference', 'copy']),
  fields: z.array(z.string()).default([]),
  resourceIds: z.array(z.string()).default([]),
  resourceVersions: z.record(z.string(), z.string()).default({}),
  purpose: z.string(),
  caseId: z.string(),
  validUntil: z.string().nullable().default(null),
  approval: connectionApprovalRecord.nullable().default(null),
  state: z.enum(['requested', 'approved', 'revoked', 'rejected', 'expired']),
  revision: z.number().int().nonnegative(),
  lastEventId: z.string(),
  revokedAt: z.string().nullable().default(null),
  revokedBy: z.string().nullable().default(null),
  singleUse: z.boolean().default(false),
  requesterId: z.string().nullable().default(null),
  originOwnerId: z.string().nullable().default(null),
  rejectedReason: z.string().nullable().default(null),
  updatedAt: z.string(),
})

/** One stored connection registry row, inferred from {@link connectionRegistryRecord}. */
export type ConnectionRegistryRecord = z.infer<typeof connectionRegistryRecord>

/** One immutable snapshot of a connection revision. */
export const connectionHistoryRecord = connectionRegistryRecord

/** Values the origin registered for one resource and version. */
export const resourceValuesRecord = z.object({
  ownerId: z.string(),
  resourceId: z.string(),
  version: z.string(),
  values: z.record(z.string(), z.string()).default({}),
  updatedAt: z.string(),
})

/** One stored resource value row, inferred from {@link resourceValuesRecord}. */
export type ResourceValuesRecord = z.infer<typeof resourceValuesRecord>

/** The exact content the origin registered for one resource and version. */
export const resourceContentRecord = z.object({
  ownerId: z.string(),
  resourceId: z.string(),
  version: z.string(),
  content: z.string(),
  updatedAt: z.string(),
})

/** One stored resource content row, inferred from {@link resourceContentRecord}. */
export type ResourceContentRecord = z.infer<typeof resourceContentRecord>

/** One delivery trace, reserved before values leave the origin. */
export const deliveryTraceRecord = z.object({
  ownerId: z.string(),
  traceId: z.string(),
  connectionId: z.string(),
  revision: z.number().int().nonnegative(),
  reason: z.string(),
  allowed: z.boolean(),
  fields: z.array(z.string()).default([]),
  resourceId: z.string(),
  resourceVersion: z.string(),
  caseId: z.string(),
  at: z.string(),
})

/** One stored delivery trace, inferred from {@link deliveryTraceRecord}. */
export type DeliveryTraceRecord = z.infer<typeof deliveryTraceRecord>

/** One provenance receipt on a destination line. */
export const provenanceReceiptRecord = z.object({
  ownerId: z.string(),
  receiptId: z.string(),
  caseId: z.string(),
  connectionId: z.string(),
  revision: z.number().int().nonnegative(),
  originSpaceId: z.string(),
  destinationSpaceId: z.string(),
  resourceId: z.string(),
  resourceVersion: z.string(),
  fields: z.array(z.string()).default([]),
  state: z.enum(['active', 'revoked']),
  createdAt: z.string(),
})

/** One stored provenance receipt, inferred from {@link provenanceReceiptRecord}. */
export type ProvenanceReceiptRecord = z.infer<typeof provenanceReceiptRecord>

/** One materialized copy of one resource version. */
export const copyRecordSchema = z.object({
  ownerId: z.string(),
  copyId: z.string(),
  connectionId: z.string(),
  revision: z.number().int().nonnegative(),
  caseId: z.string(),
  originSpaceId: z.string(),
  destinationSpaceId: z.string(),
  resourceId: z.string(),
  resourceVersion: z.string(),
  sha256: z.string(),
  bytes: z.number().int().nonnegative(),
  state: z.enum(['active', 'revoked']),
  createdAt: z.string(),
  content: z.string(),
})

/** One stored copy row, inferred from {@link copyRecordSchema}. */
export type CopyRecordSchema = z.infer<typeof copyRecordSchema>

/**
 * The connections domain spec: the `connections` table, the owner's email
 * drafts and revisions, send attempts and per-account signatures.
 *
 * The version stays 1. A new table is additive: the file unit creates an empty
 * map for a table the stored document lacks, so `draft_revisions` opens beside
 * the existing rows. Bumping the version would reject every stored unit, because
 * the storage backends compare the stored header with the descriptor and do not
 * read `compatibleVersions`.
 */
export const connectionsDomainSpec = defineDomain({
  name: 'faberloom_connections',
  version: 1,
  tables: {
    connections: domainTable<string, ConnectionRecord>(connectionRecord),
    drafts: domainTable<string, DraftRecord>(draftRecord),
    draft_revisions: domainTable<string, DraftRevisionRecord>(draftRevisionRecord),
    policies: domainTable<string, EmailPolicyRecord>(emailPolicyRecord),
    send_intents: domainTable<string, SendIntentRecord>(sendIntentRecord),
    signatures: domainTable<string, SignatureRecord>(signatureRecord),
    mail_threads: domainTable<string, MailThreadRecord>(mailThreadRecord),
    catalog_resources: domainTable<string, CatalogResourceRecord>(catalogResourceRecord),
    registry: domainTable<string, ConnectionRegistryRecord>(connectionRegistryRecord),
    connection_history: domainTable<string, ConnectionRegistryRecord>(connectionHistoryRecord),
    resource_values: domainTable<string, ResourceValuesRecord>(resourceValuesRecord),
    resource_contents: domainTable<string, ResourceContentRecord>(resourceContentRecord),
    delivery_traces: domainTable<string, DeliveryTraceRecord>(deliveryTraceRecord),
    provenance: domainTable<string, ProvenanceReceiptRecord>(provenanceReceiptRecord),
    copies: domainTable<string, CopyRecordSchema>(copyRecordSchema),
  },
})
