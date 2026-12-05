/**
 * The spaces domain declaration: record schema and the `defineDomain` spec the
 * service opens. The zod schema validates the shipped format at the durability
 * boundary.
 * @module @deepseek-ai/dsh-faberloom-spaces/src/spec
 */

import { z } from 'zod'
import { defineDomain, domainTable } from '@deepseek-ai/dsh-storage-domain'
import type { FaberLoomSpaceId } from './types.ts'

/** Permission levels a Space may declare for an agent, at the durability boundary. */
const agentPermission = z.enum(['propone', 'supervisado', 'automatico'])

/** Space id schema at the durable boundary; branding has no runtime representation. */
const spaceId = z.string().transform(value => value as FaberLoomSpaceId)

/** Durable commercial-source reference: a kind plus the MWT.ONE record id. */
const spaceSource = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('mwt-company'), id: z.string() }),
  z.object({ kind: z.literal('mwt-client'), id: z.string() }),
  z.object({ kind: z.literal('mwt-product'), id: z.string() }),
])

/**
 * Durable shape of one space record. `parentId` is `null` (not absent) for a
 * root space so the stored value stays JSON-faithful; timestamps are ISO-8601.
 */
export const spaceRecord = z.object({
  ownerId: z.string(),
  companyId: z.string().nullable(),
  title: z.string(),
  parentId: spaceId.nullable(),
  inheritContext: z.boolean(),
  excluded: z.array(spaceId),
  members: z.array(z.string()),
  context: z.record(z.string(), z.string()),
  // The owner's directive for this Space's agent; empty keeps the agent's own
  // persona. Defaulted so records written before the field keep loading under
  // the same domain version.
  prompt: z.string().default(''),
  sources: z.array(spaceSource).default([]),
  // The agent in charge of this space. Optional so records written before the
  // responsible-agent field keep loading under the same domain version.
  agentId: z.string().nullable().default(null),
  // The harness workspace this space mirrors when a Workspace is adopted as a
  // Space; null keeps the deterministic `<DSH_HOME>/spaces/<ref>` area. Defaulted
  // so records written before the anchor keep loading under the same version.
  workspaceId: z.string().nullable().default(null),
  // Declared permission per agent id. An absent agent means `propone`: the
  // Space asks before acting. Defaulted so records written before the field
  // keep loading under the same domain version.
  agentPermissions: z.record(z.string(), agentPermission).default({}),
  // Append-only declaration history: every accepted level change keeps its
  // author and instant. Defaulted so records written before the field keep
  // loading under the same domain version.
  agentPermissionHistory: z.array(z.object({
    agentId: z.string(),
    level: agentPermission,
    at: z.string(),
    by: z.string(),
  })).default([]),
  archived: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
  version: z.number(),
})

/** One stored space record, inferred from {@link spaceRecord}. */
export type SpaceRecord = z.infer<typeof spaceRecord>

/** Durable shape of one file attached to a space; bytes are base64 for this slice. */
export const spaceFileRecord = z.object({
  spaceId: spaceId,
  name: z.string(),
  mediaType: z.string(),
  size: z.number(),
  sha256: z.string(),
  contentBase64: z.string(),
  createdAt: z.string(),
})

/** One stored file record, inferred from {@link spaceFileRecord}. */
export type SpaceFileRecord = z.infer<typeof spaceFileRecord>

/**
 * Durable shape of one space-scoped memory entry: the owner, the spaces it is
 * attached to (one or more), its text, and its creation instant. `sessionId`
 * records the Session that captured the entry, so deleting that Session removes
 * the entry here and, through the shared-content catalog, on every member.
 */
export const spaceMemoryRecord = z.object({
  ownerId: z.string(),
  spaceIds: z.array(spaceId),
  text: z.string(),
  // Defaulted so entries captured before the Session link keep loading under
  // the same domain version.
  sessionId: z.string().nullable().default(null),
  // Who may see the entry. `private` keeps it to its owner: it is never
  // published to a shared Space and no other member, or their agent, reads it.
  // Defaulted so entries written before the field keep loading as `shared`.
  visibility: z.enum(['shared', 'private']).default('shared'),
  // Where the entry came from. Inherited data starts `legacy` and stays out of
  // the model's experience until a person approves it; defaulted so entries
  // written before the field keep loading as `live`.
  origin: z.enum(['live', 'legacy']).default('live'),
  // When a person moved an inherited entry into the experience, or null.
  approvedAt: z.string().nullable().default(null),
  createdAt: z.string(),
})

/** One stored memory entry, inferred from {@link spaceMemoryRecord}. */
export type SpaceMemoryRecord = z.infer<typeof spaceMemoryRecord>

/**
 * Durable shape of one link between two Spaces the same identity manages. The
 * pair is stored once, sorted by id, so a link is symmetric by construction and
 * both Spaces read the same record.
 */
export const spaceLinkRecord = z.object({
  ownerId: z.string(),
  spaceIds: z.tuple([spaceId, spaceId]),
  createdAt: z.string(),
})

/** One stored Space link, inferred from {@link spaceLinkRecord}. */
export type SpaceLinkRecord = z.infer<typeof spaceLinkRecord>

/** One approval the parent owner gave for one child's inheritance. */
export const inheritanceApprovalRecord = z.object({
  approvedBy: z.string(),
  approvedAt: z.string(),
  version: z.string(),
  fingerprint: z.string(),
})

/** Durable shape of one parent→child inheritance request and its approvals. */
export const inheritanceRecord = z.object({
  ownerId: z.string(),
  id: z.string(),
  ancestorSpaceId: spaceId,
  descendantSpaceId: spaceId,
  kinds: z.array(z.enum(['rule', 'document', 'skill', 'context', 'memory'])),
  fields: z.array(z.string()).default([]),
  purpose: z.string(),
  caseId: z.string().nullable().default(null),
  validUntil: z.string().nullable().default(null),
  state: z.enum(['requested', 'approved', 'revoked', 'rejected', 'expired']),
  revision: z.number().int().nonnegative(),
  approval: inheritanceApprovalRecord.nullable().default(null),
  requestedBy: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
  revokedAt: z.string().nullable().default(null),
  revokedBy: z.string().nullable().default(null),
})

/** One stored inheritance, inferred from {@link inheritanceRecord}. */
export type InheritanceRecordShape = z.infer<typeof inheritanceRecord>

/**
 * The spaces domain spec: one `spaces` table keyed by {@link FaberLoomSpaceId}.
 * The service opens this through `ctx.storageDomain`; the spec object is the
 * single source of the domain's identity, version, and schema.
 */
export const spacesDomainSpec = defineDomain({
  name: 'faberloom_spaces',
  // Single-layout units reject a version mismatch outright (they do not read
  // compatibleVersions), so the responsible-agent field stays an optional,
  // defaulted member of the same version.
  version: 1,
  tables: {
    spaces: domainTable<FaberLoomSpaceId, SpaceRecord>(spaceRecord),
    files: domainTable<string, SpaceFileRecord>(spaceFileRecord),
    memory: domainTable<string, SpaceMemoryRecord>(spaceMemoryRecord),
    links: domainTable<string, SpaceLinkRecord>(spaceLinkRecord),
    inheritances: domainTable<string, InheritanceRecordShape>(inheritanceRecord),
  },
})
