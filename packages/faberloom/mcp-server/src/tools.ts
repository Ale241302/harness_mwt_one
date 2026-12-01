/**
 * The FaberLoom tools the MCP server exposes, and their execution over the
 * owner's own services. Every tool answers with JSON text, and every write goes
 * through the same product operation the panels use, so an external agent sees
 * the same validation, the same identity, and the same autonomy guard an
 * in-product caller does.
 * @module @deepseek-ai/dsh-faberloom-mcp-server/tools
 */

import type { Context } from '@deepseek-ai/cordis'
import { randomUUID } from 'node:crypto'
import type { FaberLoomRoutineId } from '@deepseek-ai/dsh-faberloom-routines'
import { classifyRoutine } from '@deepseek-ai/dsh-faberloom-routines'
import type { FaberLoomTeachingId, TeachingScope } from '@deepseek-ai/dsh-faberloom-learning'
import type { FaberLoomSpaceId, SpaceActor, SpaceSource } from '@deepseek-ai/dsh-faberloom-spaces'
import type { FaberLoomAgentId, FaberLoomModelId } from '@deepseek-ai/dsh-faberloom-agents'
import { buildApprovalPreview, approvalItemOf, type BoardStatus, type FaberLoomBoardItemId } from '@deepseek-ai/dsh-faberloom-board'
import type { ConnectionKind } from '@deepseek-ai/dsh-faberloom-connections'
import type {} from '@deepseek-ai/dsh-faberloom-access'
import type {} from '@deepseek-ai/dsh-faberloom-backup'
import type {} from '@deepseek-ai/dsh-faberloom-connections'
import type { FaberLoomMirror } from '@deepseek-ai/dsh-faberloom-mirror'
import type { McpToolDefinition, ToolHost, ToolResult } from './protocol.ts'
import { PUBLICATION_PUBLISH_TOOL, PUBLICATION_READ_TOOL, SPACES_PROPOSE_CHILDREN_TOOL, value } from './protocol.ts'
import { PROPOSAL_TOOL_DEFINITION, submitProposal } from './proposal.ts'
import { PUBLICATION_READ_TOOL_DEFINITION, readPublication } from './publication-reader.ts'
import type { PublicationRead, PublicationReceipt, PublicationRequest } from '@deepseek-ai/dsh-faberloom-publication'
/** Longest list a single tool result returns. */
const MAX_ROWS = 50

/** The view's whole-area read stops at this many entries (`SPACE_TREE_LIMIT`). */
const SPACE_TREE_READ_LIMIT = 5000

/** One tool of the catalogue. */
interface CatalogueEntry {
  readonly definition: McpToolDefinition
  readonly run: (
    context: Context,
    ownerId: string,
    args: Record<string, unknown>,
    companyId?: string,
    spaceId?: string,
    publication?: PublicationScope,
  ) => Promise<unknown>
}

/** Where one connection may read a publication, and at which fixed revision. */
export interface PublicationScope {
  /** Local Git work tree the reader serves. */
  readonly repo: string
  /** Commit id the work reference fixed, or null when the connection carries none. */
  readonly revision: string | null
  /** Work reference that fixed the revision, when any. */
  readonly referenceId?: string | null
}

/** The publication service as the tool surface sees it, without the host package. */
interface PublicationPort {
  /** Whether this deployment can publish and read. */
  readiness(): { readonly available: boolean }
  /** Durable stage of one publication commit. */
  status(revision: string): Promise<string>
  /** Read one published revision by its commit. */
  read(revision: string, path: string): Promise<PublicationRead>
  /** Read any committed file at a revision, to diff the next proposal. */
  readAt(revision: string, path: string): Promise<string>
  /** Publish one approved diff. */
  publish(request: PublicationRequest): Promise<PublicationReceipt>
}

/** Record one observed read without turning a bookkeeping failure into a read failure. */
async function noteObservedRead(
  context: Context,
  publication: PublicationScope | undefined,
  path: string,
): Promise<void> {
  if (publication?.referenceId === undefined || publication.referenceId === null || publication.revision === null) return
  const recorder = context.get('faberloomMcpServer') as {
    readonly noteReferenceLoad?: (id: string, revision: string, path: string) => Promise<boolean>
  } | undefined
  try {
    await recorder?.noteReferenceLoad?.(publication.referenceId, publication.revision, path)
  } catch {
    // The durable token/reference layer is unavailable; the read itself stands.
  }
}

/** Read one required string argument. */
function required(args: Record<string, unknown>, name: string): string {
  const raw = args[name]
  if (typeof raw !== 'string' || raw.trim().length === 0) throw new Error(`${name} is required`)
  return raw.trim()
}

/** Read one optional string argument. */
function optional(args: Record<string, unknown>, name: string): string | undefined {
  const raw = args[name]
  if (raw === undefined || raw === null) return undefined
  if (typeof raw !== 'string') throw new Error(`${name} must be a string`)
  return raw.trim().length === 0 ? undefined : raw.trim()
}

/** Read one optional bounded count. */
function limit(args: Record<string, unknown>): number {
  const raw = args['limit']
  if (raw === undefined) return 20
  if (typeof raw !== 'number' || !Number.isSafeInteger(raw) || raw < 1) throw new Error('limit must be a positive integer')
  return Math.min(raw, MAX_ROWS)
}

/** Read one optional string list. */
function strings(args: Record<string, unknown>, name: string): string[] | undefined {
  const raw = args[name]
  if (raw === undefined) return undefined
  if (!Array.isArray(raw) || raw.some(entry => typeof entry !== 'string')) throw new Error(`${name} must be an array of strings`)
  return raw as string[]
}

/** Read one optional string-to-string record. */
function record(args: Record<string, unknown>, name: string): Record<string, string> | undefined {
  const raw = args[name]
  if (raw === undefined) return undefined
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new Error(`${name} must be an object`)
  const out: Record<string, string> = {}
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof value !== 'string') throw new Error(`${name}.${key} must be a string`)
    out[key] = value
  }
  return out
}

/** Read one optional object, passed through to the product input. */
function object(args: Record<string, unknown>, name: string): Record<string, unknown> | undefined {
  const raw = args[name]
  if (raw === undefined) return undefined
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new Error(`${name} must be an object`)
  return raw as Record<string, unknown>
}

/** Read one optional boolean. */
function boolean(args: Record<string, unknown>, name: string): boolean | undefined {
  const raw = args[name]
  if (raw === undefined) return undefined
  if (typeof raw !== 'boolean') throw new Error(`${name} must be a boolean`)
  return raw
}

/** Read one optional finite number. */
function num(args: Record<string, unknown>, name: string): number | undefined {
  const raw = args[name]
  if (raw === undefined) return undefined
  if (typeof raw !== 'number' || !Number.isFinite(raw)) throw new Error(`${name} must be a number`)
  return raw
}

/** The acting product identity; the deployment injects the owner and, when known, the company. */
function actor(id: string, companyId?: string): SpaceActor {
  return { id, role: 'client_b2b', companyId, readOnly: false }
}

/** The board identity: owner plus the company the token was minted for. */
function boardActor(ownerId: string, companyId?: string): { id: string; companyId?: string | undefined } {
  return companyId === undefined ? { id: ownerId } : { id: ownerId, companyId }
}

/**
 * Build a full-file unified diff. A proposal carries the exact text the
 * approval will apply, so one hunk replaces the committed artifact.
 * @param path - repository-relative path.
 * @param before - committed text, or undefined when the file is new.
 * @param after - next text.
 * @returns the diff, or an empty string when the text is unchanged.
 */
function replacementDiff(path: string, before: string | undefined, after: string): string {
  if (before === after) return ''
  const beforeLines = before === undefined || before.length === 0 ? [] : before.replace(/\n$/u, '').split('\n')
  const afterLines = after.replace(/\n$/u, '').split('\n')
  const header = before === undefined
    ? `diff --git a/${path} b/${path}\n--- /dev/null\n+++ b/${path}\n`
    : `diff --git a/${path} b/${path}\n--- a/${path}\n+++ b/${path}\n`
  const range = before === undefined
    ? `@@ -0,0 +1,${String(afterLines.length)} @@`
    : `@@ -1,${String(beforeLines.length)} +1,${String(afterLines.length)} @@`
  const body = [...beforeLines.map(line => `-${line}`), ...afterLines.map(line => `+${line}`)].join('\n')
  return `${header}${range}\n${body}\n`
}

/** The mirror moves raw rows; a company-scoped token must not cross that boundary. */
function requireOwnerScoped(companyId?: string): void {
  if (companyId !== undefined) {
    throw new Error('faberloom: the mirror is owner-scoped; a company-scoped token cannot export or apply it')
  }
}

/** Resolve the mirror service, refusing a call when the row is not mounted. */
function requireMirror(context: Context): FaberLoomMirror {
  const mirror = context.get('faberloomMirror')
  if (mirror === undefined) throw new Error('the mirror is not mounted in this process; mount the faberloom-mirror row')
  return mirror
}

/** The workspace view surface the product panels use, read structurally. */
interface ViewFacade {
  skills(): Promise<readonly unknown[]>
  saveSkill(name: string, markdown: string): Promise<readonly unknown[]>
  removeSkill(name: string): Promise<readonly unknown[]>
  spaceMemory(spaceId?: string): Promise<readonly unknown[]>
  spaceTree(id: string): Promise<{ readonly entries: readonly { path: string; kind: string; bytes: number }[] }>
  writeSpaceFiles(id: string, files: readonly { path: string; content: string }[]): Promise<{
    readonly written: number
    readonly bytes: number
    readonly files: readonly { path: string; bytes: number; sha256: string }[]
  }>
  remember(text: string, spaceId?: string): Promise<unknown>
  editSpaceMemory(id: string, text: string, visibility?: string): Promise<readonly unknown[]>
  deleteSpaceMemory(id: string): Promise<readonly unknown[]>
  setMemoryVisibility(id: string, visibility: string): Promise<readonly unknown[]>
  contextEntries(): Promise<readonly unknown[]>
  createContext(title: string, body: string, spaceId?: string): Promise<readonly unknown[]>
  updateContext(id: string, title: string, body: string): Promise<readonly unknown[]>
  removeContext(id: string): Promise<readonly unknown[]>
  workflowOverview(): Promise<readonly unknown[]>
  workflowDetail(id: string): Promise<unknown>
  createWorkflow(name: string, spaceId?: string): Promise<readonly unknown[]>
  saveWorkflow(id: string, name: string): Promise<readonly unknown[]>
  setWorkflowVisibility(id: string, visibility: string): Promise<readonly unknown[]>
  setWorkflowStatus(id: string, status: string): Promise<unknown>
  setWorkflowConcurrency(id: string, maxConcurrency: number | null): Promise<unknown>
  deleteWorkflow(id: string): Promise<readonly unknown[]>
  addNode(id: string, kind: string, title: string, configJson: string, nodeId?: string): Promise<unknown>
  updateNode(id: string, nodeId: string, title: string, kind: string, configJson: string): Promise<unknown>
  removeNode(id: string, nodeId: string): Promise<unknown>
  connect(id: string, from: string, to: string, condition?: string): Promise<unknown>
  disconnect(id: string, edgeId: string): Promise<unknown>
  emailInbox(limit?: number): Promise<{ readonly rows: readonly unknown[]; readonly failures: readonly unknown[] }>
  emailRead(uid: string): Promise<unknown>
  spaceFromEmail(uid: string, name: string, agentId?: string, from?: string): Promise<unknown>
  mcpServers(): Promise<readonly unknown[]>
  saveMcpServer(input: Record<string, unknown>): Promise<readonly unknown[]>
  removeMcpServer(name: string): Promise<readonly unknown[]>
  probeMcpServer(input: Record<string, unknown>): Promise<unknown>
  routineDetail(id: string): Promise<unknown>
  createRoutine(name: string, intent: string, spaceId?: string, activate?: boolean): Promise<unknown>
  saveRoutine(id: string, input: Record<string, unknown>): Promise<unknown>
  removeRoutine(id: string): Promise<unknown>
  setRoutineActive(id: string, active: boolean): Promise<unknown>
  setRoutineVisibility(id: string, visibility: string): Promise<unknown>
  purgeAgent(id: string): Promise<unknown>
}

/** Resolve the workspace view service. */
function view(context: Context): ViewFacade {
  const service = (context as unknown as { get(name: string): unknown }).get('faberloomView')
  if (service === undefined) throw new Error('the workspace view is not mounted in this process')
  return service as ViewFacade
}

/** One workspace as the core registry projects it. */
interface WorkspaceRow {
  readonly id: string
  readonly path: string
  readonly title: string
  readonly sessionIds: readonly string[]
}

/** One chat session as the core controller lists it. */
interface SessionRow {
  readonly sessionId: string
  readonly cwd?: string
  readonly updatedAt: number
  readonly running: boolean
  readonly blank: boolean
}

/** The core workspace registry surface, read structurally. */
interface WorkspaceFacade {
  list(): readonly WorkspaceRow[]
  create(path: string, title?: string): Promise<WorkspaceRow>
}

/** The core session controller surface, read structurally. */
interface SessionFacade {
  create(request: { workspaceId?: string; cwd?: string; agentPreset?: string }): Promise<{ sessionId: string }>
  list(request: { cursor?: string }, signal: AbortSignal): Promise<{ items: readonly SessionRow[] }>
  prompt(request: {
    requestId: string
    sessionId: string
    mode: 'queue' | 'steer'
    content: readonly { type: 'text'; text: string }[]
  }, signal: AbortSignal): Promise<{ accepted: true }>
}

/** Resolve the core workspace registry. */
function workspaces(context: Context): WorkspaceFacade {
  const service = (context as unknown as { get(name: string): unknown }).get('workspaceRegistry')
  if (service === undefined) throw new Error('the workspace registry is not mounted in this process')
  return service as WorkspaceFacade
}

/** Compare one path with a workspace root after separator normalization. */
function isInside(path: string, root: string): boolean {
  const canonical = (value: string): string => {
    const trimmed = value.length > 1 && (value.endsWith('/') || value.endsWith('\\')) ? value.slice(0, -1) : value
    const slashed = trimmed.replaceAll('\\', '/')
    return process.platform === 'win32' ? slashed.toLowerCase() : slashed
  }
  const wanted = canonical(path)
  const base = canonical(root)
  return wanted === base || wanted.startsWith(`${base}/`)
}

/**
 * Resolve the one workspace a Space-scoped token may open or message. A token
 * without a Space scope keeps the owner's full surface; a token with one never
 * reaches another Space's working directory.
 */
async function scopedWorkspace(
  context: Context,
  ownerId: string,
  companyId: string | undefined,
  spaceId: string,
): Promise<WorkspaceRow> {
  const spaces = context.get('faberloomSpaces')
  if (spaces === undefined) throw new Error('the spaces service is not mounted in this process')
  const actor = { id: ownerId, role: 'client_b2b', companyId, readOnly: false }
  const space = (await spaces.list(actor)).find(entry => String(entry.id) === spaceId)
  if (space === undefined) throw new Error('the token is scoped to a Space this identity cannot read')
  const workspaceId = space.workspaceId
  if (workspaceId === undefined) throw new Error('the Space has no mirrored workspace; the session must be created from the owner surface')
  const workspace = workspaces(context).list().find(entry => entry.id === workspaceId)
  if (workspace === undefined) throw new Error('the Space workspace is not registered in this process')
  return workspace
}

/** Resolve the core session controller. */
function sessions(context: Context): SessionFacade {
  const service = (context as unknown as { get(name: string): unknown }).get('sessionController')
  if (service === undefined) throw new Error('the session controller is not mounted in this process')
  return service as SessionFacade
}

/** Read one optional JSON object argument, passed through to the product. */
function jsonObject(args: Record<string, unknown>, name: string): Record<string, unknown> {
  const raw = args[name]
  if (raw === undefined) return {}
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new Error(`${name} must be an object`)
  return raw as Record<string, unknown>
}

/** Build the product's MCP-server input from the tool arguments. */
function mcpServerInput(args: Record<string, unknown>): Record<string, unknown> {
  const input: Record<string, unknown> = {
    name: required(args, 'name'),
    transport: required(args, 'transport'),
  }
  const command = optional(args, 'command')
  const cwd = optional(args, 'cwd')
  const url = optional(args, 'url')
  const list = strings(args, 'args')
  const env = record(args, 'env')
  const headers = record(args, 'headers')
  const enabled = boolean(args, 'enabled')
  if (command !== undefined) input['command'] = command
  if (cwd !== undefined) input['cwd'] = cwd
  if (url !== undefined) input['url'] = url
  if (list !== undefined) input['args'] = list
  if (env !== undefined) input['env'] = env
  if (headers !== undefined) input['headers'] = headers
  if (enabled !== undefined) input['enabled'] = enabled
  return input
}

/** The catalogue, in the order a client lists it. */
const CATALOGUE: readonly CatalogueEntry[] = [
  {
    definition: {
      name: 'faberloom_overview',
      description: 'Resumen del espacio de trabajo del propietario: espacios, agentes, rutinas, mesa y las últimas ejecuciones.',
      inputSchema: { type: 'object', additionalProperties: false, properties: {} },
    },
    run: async (context, ownerId, _args, companyId) => {
      const [spaces, agents, routines, board, executions] = await Promise.all([
        context.faberloomSpaces.list(actor(ownerId)),
        context.faberloomAgents.listAgents(),
        context.faberloomRoutines.listRoutines(ownerId),
        context.faberloomBoard.list(boardActor(ownerId, companyId)),
        context.faberloomRoutines.listExecutions(),
      ])
      return {
        spaces: spaces.map(space => ({ id: String(space.id), title: space.title })),
        agents: agents.map(agent => ({ id: String(agent.id), name: agent.name, active: agent.active })),
        routines: routines.map(routine => ({
          id: String(routine.id), name: routine.name, status: routine.status, version: routine.version,
        })),
        board: board.map(item => ({ id: String(item.id), title: item.title, status: item.status })),
        executions: executions.length,
      }
    },
  },
  // ── Spaces ─────────────────────────────────────────────────────────
  {
    definition: {
      name: 'faberloom_spaces',
      description: 'Lista los espacios del propietario con jerarquía, herencia y audiencia.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        properties: { includeArchived: { type: 'boolean', description: 'Incluye espacios archivados.' } },
      },
    },
    run: async (context, ownerId, args, companyId) => {
      const includeArchived = boolean(args, 'includeArchived') ?? false
      return (await context.faberloomSpaces.list(actor(ownerId, companyId)))
        .filter(space => includeArchived || !space.archived)
        .map(space => ({
          id: String(space.id),
          title: space.title,
          parentId: space.parentId === undefined ? null : String(space.parentId),
          inheritContext: space.inheritContext,
          members: space.members,
          version: space.version,
        }))
    },
  },
  {
    definition: {
      name: 'faberloom_space_get',
      description: 'Lee un espacio con su contexto y sus fuentes comerciales.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['id'],
        properties: { id: { type: 'string', description: 'Identificador del espacio.' } },
      },
    },
    run: async (context, ownerId, args, companyId) => {
      const space = await context.faberloomSpaces.get(actor(ownerId, companyId), required(args, 'id') as FaberLoomSpaceId)
      return {
        id: String(space.id),
        title: space.title,
        parentId: space.parentId === undefined ? null : String(space.parentId),
        inheritContext: space.inheritContext,
        excluded: space.excluded.map(String),
        members: space.members,
        context: space.context,
        sources: space.sources,
        archived: space.archived,
        version: space.version,
      }
    },
  },
  {
    definition: {
      name: 'faberloom_space_create',
      description: 'Crea un espacio o subespacio. Puede existir sin conexión con MWT.ONE.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['title'],
        properties: {
          title: { type: 'string', description: 'Título visible del espacio.' },
          parentId: { type: 'string', description: 'Identificador del espacio padre.' },
        },
      },
    },
    run: async (context, ownerId, args, companyId) => {
      const parentId = optional(args, 'parentId')
      const space = await context.faberloomSpaces.create(actor(ownerId, companyId), {
        title: required(args, 'title'),
        ...parentId === undefined ? {} : { parentId: parentId as FaberLoomSpaceId },
      })
      try {
        const view = (context as unknown as {
          get(name: string): { openSpaceWorkspace(id: string): Promise<unknown> } | undefined
        }).get('faberloomView')
        await view?.openSpaceWorkspace(String(space.id))
      } catch (error: unknown) {
        context.logger.warn(`faberloom: no se pudo crear la carpeta del espacio ${String(space.id)}: ${String(error)}`)
      }
      return { id: String(space.id), title: space.title, version: space.version }
    },
  },
  {
    definition: {
      name: 'faberloom_space_update',
      description: 'Edita herencia, exclusiones, miembros, contexto o fuentes de un espacio.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['id'],
        properties: {
          id: { type: 'string', description: 'Identificador del espacio.' },
          title: { type: 'string' },
          parentId: { type: 'string', description: 'Espacio padre; vacío para convertirlo en raíz.' },
          inheritContext: { type: 'boolean' },
          excluded: { type: 'array', items: { type: 'string' } },
          members: { type: 'array', items: { type: 'string' } },
          context: { type: 'object' },
          sources: { type: 'array', items: { type: 'object' } },
        },
      },
    },
    run: async (context, ownerId, args, companyId) => {
      const patch: {
        title?: string
        parentId?: FaberLoomSpaceId
        inheritContext?: boolean
        excluded?: readonly FaberLoomSpaceId[]
        members?: readonly string[]
        context?: Record<string, string>
        sources?: readonly SpaceSource[]
      } = {}
      const title = optional(args, 'title')
      if (title !== undefined) patch.title = title
      const rawParent = args['parentId']
      if (rawParent !== undefined) {
        if (typeof rawParent !== 'string') throw new Error('parentId must be a string')
        const parentId = rawParent.trim()
        const view = (context as unknown as {
          get(name: string): { saveSpace(id: string, input: { parentId: string | null }): Promise<unknown> } | undefined
        }).get('faberloomView')
        if (view === undefined) {
          if (parentId.length > 0) patch.parentId = parentId as FaberLoomSpaceId
        } else {
          await view.saveSpace(required(args, 'id'), { parentId: parentId.length === 0 ? null : parentId })
        }
      }
      const inheritContext = boolean(args, 'inheritContext')
      if (inheritContext !== undefined) patch.inheritContext = inheritContext
      const excluded = strings(args, 'excluded')
      if (excluded !== undefined) patch.excluded = excluded as FaberLoomSpaceId[]
      const members = strings(args, 'members')
      if (members !== undefined) patch.members = members
      const contextValue = record(args, 'context')
      if (contextValue !== undefined) patch.context = contextValue
      const sources = args['sources']
      if (sources !== undefined) {
        if (!Array.isArray(sources)) throw new Error('sources must be an array')
        patch.sources = sources as SpaceSource[]
      }
      const space = await context.faberloomSpaces.update(actor(ownerId, companyId), required(args, 'id') as FaberLoomSpaceId, patch)
      return { id: String(space.id), version: space.version }
    },
  },
  {
    definition: {
      name: 'faberloom_space_archive',
      description: 'Archiva un espacio conservándolo fuera de la lista activa.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['id'],
        properties: { id: { type: 'string' } },
      },
    },
    run: async (context, ownerId, args, companyId) => {
      const space = await context.faberloomSpaces.archive(actor(ownerId, companyId), required(args, 'id') as FaberLoomSpaceId)
      return { id: String(space.id), archived: space.archived, version: space.version }
    },
  },
  {
    definition: {
      name: 'faberloom_space_context',
      description: 'Resuelve el contexto efectivo de un espacio con fuentes y conflictos.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['id'],
        properties: { id: { type: 'string' } },
      },
    },
    run: async (context, ownerId, args, companyId) =>
      context.faberloomSpaces.effectiveContext(actor(ownerId, companyId), required(args, 'id') as FaberLoomSpaceId),
  },
  {
    definition: {
      name: 'faberloom_space_preview_link',
      description: 'Previsualiza la audiencia y el material que cambiarían al vincular trabajo privado a un espacio.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['id'],
        properties: { id: { type: 'string' } },
      },
    },
    run: async (context, ownerId, args, companyId) =>
      context.faberloomSpaces.previewLink(actor(ownerId, companyId), required(args, 'id') as FaberLoomSpaceId),
  },
  {
    definition: {
      name: 'faberloom_space_files',
      description: 'Lista los archivos y carpetas del área de un Space, con su ruta relativa, tipo y tamaño. Devuelve hasta 5000 entradas: si el Space tiene más, el resultado dice que está truncado.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['spaceId'],
        properties: {
          spaceId: { type: 'string', description: 'Identificador del Space.' },
        },
      },
    },
    run: async (context, _ownerId, args) => {
      const tree = await view(context).spaceTree(required(args, 'spaceId'))
      return {
        count: tree.entries.length,
        truncated: tree.entries.length >= SPACE_TREE_READ_LIMIT,
        entries: tree.entries.map(entry => ({ path: entry.path, kind: entry.kind, bytes: entry.bytes })),
      }
    },
  },
  {
    definition: {
      name: 'faberloom_space_files_write',
      description: 'Escribe archivos de texto en el área de un Space y crea las carpetas que falten. La ruta es relativa al área y no puede salir de ella; un archivo existente se reemplaza, así que repetir la importación no duplica nada. Devuelve bytes y SHA-256 por archivo.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['spaceId', 'files'],
        properties: {
          spaceId: { type: 'string', description: 'Identificador del Space.' },
          files: {
            type: 'array',
            minItems: 1,
            maxItems: 50,
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['path', 'content'],
              properties: {
                path: { type: 'string', description: 'Ruta relativa al área del Space, con / como separador.' },
                content: { type: 'string', description: 'Texto completo del archivo.' },
              },
            },
          },
        },
      },
    },
    run: async (context, _ownerId, args) => {
      const spaceId = required(args, 'spaceId')
      const raw = args['files']
      if (!Array.isArray(raw) || raw.length === 0) throw new Error('faberloom: files needs at least one file')
      const files = raw.map((item, index) => {
        if (typeof item !== 'object' || item === null) throw new Error(`faberloom: file ${String(index)} is not an object`)
        const record = item as Record<string, unknown>
        const path = record['path']
        const content = record['content']
        if (typeof path !== 'string' || path.length === 0) {
          throw new Error(`faberloom: file ${String(index)} needs a path`)
        }
        if (typeof content !== 'string') throw new Error(`faberloom: file ${String(index)} needs text content`)
        return { path, content }
      })
      return await view(context).writeSpaceFiles(spaceId, files)
    },
  },
  // ── Agents and the model pool ──────────────────────────────────────
  {
    definition: {
      name: 'faberloom_agents',
      description: 'Lista el catálogo de agentes con su política de modelos y su versión.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        properties: { spaceId: { type: 'string', description: 'Filtra por espacio.' } },
      },
    },
    run: async (context, _ownerId, args) => {
      const spaceId = optional(args, 'spaceId')
      return (await context.faberloomAgents.listAgents())
        .filter(agent => spaceId === undefined || agent.spaceId === spaceId)
        .map(agent => ({
          id: String(agent.id),
          name: agent.name,
          responsibility: agent.responsibility,
          origin: agent.origin,
          spaceId: agent.spaceId ?? null,
          active: agent.active,
          version: agent.version,
          policy: {
            primary: agent.policy.primary === undefined ? null : String(agent.policy.primary),
            exclusive: agent.policy.exclusive,
            fallbacks: agent.policy.fallbacks.map(String),
          },
        }))
    },
  },
  {
    definition: {
      name: 'faberloom_agent_get',
      description: 'Lee un agente con responsabilidad, skills, herramientas, subagentes y política.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['id'],
        properties: { id: { type: 'string' } },
      },
    },
    run: async (context, _ownerId, args) => {
      const agent = await context.faberloomAgents.getAgent(required(args, 'id') as FaberLoomAgentId)
      return {
        id: String(agent.id),
        name: agent.name,
        responsibility: agent.responsibility,
        origin: agent.origin,
        originRef: agent.originRef ?? null,
        baseAgentId: agent.baseAgentId === undefined ? null : String(agent.baseAgentId),
        spaceId: agent.spaceId ?? null,
        skills: agent.skills,
        tools: agent.tools,
        lessons: agent.lessons,
        active: agent.active,
        version: agent.version,
        policy: agent.policy,
      }
    },
  },
  {
    definition: {
      name: 'faberloom_agent_create',
      description: 'Crea un agente desde cero, desde el pool o desde una tarea; conserva el origen declarado.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['name', 'responsibility'],
        properties: {
          name: { type: 'string' },
          responsibility: { type: 'string' },
          origin: { type: 'string', description: 'scratch, pool o task.' },
          originRef: { type: 'string', description: 'Referencia del origen (tarea, plantilla, conversación).' },
          spaceId: { type: 'string' },
          skills: { type: 'array', items: { type: 'string' } },
          tools: { type: 'array', items: { type: 'string' } },
        },
      },
    },
    run: async (context, _ownerId, args) => {
      const origin = optional(args, 'origin')
      const originRef = optional(args, 'originRef')
      const spaceId = optional(args, 'spaceId')
      const skills = strings(args, 'skills')
      const tools = strings(args, 'tools')
      const agent = await context.faberloomAgents.createAgent({
        name: required(args, 'name'),
        responsibility: required(args, 'responsibility'),
        ...origin === undefined ? {} : { origin: origin as 'scratch' | 'pool' | 'task' },
        ...originRef === undefined ? {} : { originRef },
        ...spaceId === undefined ? {} : { spaceId },
        ...skills === undefined ? {} : { skills },
        ...tools === undefined ? {} : { tools },
      })
      return { id: String(agent.id), name: agent.name, origin: agent.origin, version: agent.version }
    },
  },
  {
    definition: {
      name: 'faberloom_agent_update',
      description: 'Edita nombre, responsabilidad, skills, herramientas, subagentes o enseñanzas de un agente.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['id'],
        properties: {
          id: { type: 'string' },
          name: { type: 'string' },
          responsibility: { type: 'string' },
          skills: { type: 'array', items: { type: 'string' } },
          tools: { type: 'array', items: { type: 'string' } },
          lessons: { type: 'array', items: { type: 'string' } },
        },
      },
    },
    run: async (context, _ownerId, args) => {
      const patch: {
        name?: string
        responsibility?: string
        skills?: readonly string[]
        tools?: readonly string[]
        lessons?: readonly string[]
      } = {}
      const name = optional(args, 'name')
      if (name !== undefined) patch.name = name
      const responsibility = optional(args, 'responsibility')
      if (responsibility !== undefined) patch.responsibility = responsibility
      const skills = strings(args, 'skills')
      if (skills !== undefined) patch.skills = skills
      const tools = strings(args, 'tools')
      if (tools !== undefined) patch.tools = tools
      const lessons = strings(args, 'lessons')
      if (lessons !== undefined) patch.lessons = lessons
      const agent = await context.faberloomAgents.updateAgent(required(args, 'id') as FaberLoomAgentId, patch)
      return { id: String(agent.id), name: agent.name, version: agent.version }
    },
  },
  {
    definition: {
      name: 'faberloom_agent_policy',
      description: 'Fija la política de modelos del agente: principal, exclusividad, alternativas, escalamiento y presupuesto.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['id'],
        properties: {
          id: { type: 'string' },
          primary: { type: 'string', description: 'Id de modelo del pool, o cadena vacía para limpiarlo.' },
          exclusive: { type: 'boolean' },
          fallbacks: { type: 'array', items: { type: 'string' } },
          escalation: { type: 'object', description: 'Política de escalamiento completa.' },
          budget: { type: 'object', description: 'Presupuesto de ejecución completo.' },
        },
      },
    },
    run: async (context, _ownerId, args) => {
      const policy: Record<string, unknown> = {}
      const primary = args['primary']
      if (primary !== undefined) policy['primary'] = primary === '' || primary === null ? null : primary
      const exclusive = boolean(args, 'exclusive')
      if (exclusive !== undefined) policy['exclusive'] = exclusive
      const fallbacks = strings(args, 'fallbacks')
      if (fallbacks !== undefined) policy['fallbacks'] = fallbacks
      const escalation = object(args, 'escalation')
      if (escalation !== undefined) policy['escalation'] = escalation
      const budget = object(args, 'budget')
      if (budget !== undefined) policy['budget'] = budget
      const agent = await context.faberloomAgents.updateAgent(required(args, 'id') as FaberLoomAgentId, { policy })
      return { id: String(agent.id), version: agent.version, policy: agent.policy }
    },
  },
  {
    definition: {
      name: 'faberloom_agent_duplicate',
      description: 'Duplica un agente con enseñanzas elegidas explícitamente; no copia memoria privada ni confianza.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'name'],
        properties: {
          id: { type: 'string' },
          name: { type: 'string' },
          spaceId: { type: 'string' },
          lessons: { type: 'array', items: { type: 'string' } },
        },
      },
    },
    run: async (context, _ownerId, args) => {
      const spaceId = optional(args, 'spaceId')
      const lessons = strings(args, 'lessons')
      const agent = await context.faberloomAgents.duplicateAgent(required(args, 'id') as FaberLoomAgentId, {
        name: required(args, 'name'),
        ...spaceId === undefined ? {} : { spaceId },
        ...lessons === undefined ? {} : { lessons },
      })
      return { id: String(agent.id), name: agent.name, origin: agent.origin, version: agent.version }
    },
  },
  {
    definition: {
      name: 'faberloom_agent_deactivate',
      description: 'Desactiva un agente del catálogo.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['id'],
        properties: { id: { type: 'string' } },
      },
    },
    run: async (context, _ownerId, args) => {
      const agent = await context.faberloomAgents.deactivateAgent(required(args, 'id') as FaberLoomAgentId)
      return { id: String(agent.id), active: agent.active, version: agent.version }
    },
  },
  {
    definition: {
      name: 'faberloom_models',
      description: 'Lista el pool de modelos accesibles con capacidades, límites y tarifas.',
      inputSchema: { type: 'object', additionalProperties: false, properties: {} },
    },
    run: async (context, _ownerId) => (await context.faberloomAgents.listModels()).map(model => ({
      id: String(model.id),
      provider: model.provider,
      model: model.model,
      capabilities: model.capabilities,
      contextWindow: model.contextWindow ?? null,
      maxOutput: model.maxOutput ?? null,
      inputPerMillion: model.inputPerMillion ?? null,
      outputPerMillion: model.outputPerMillion ?? null,
      currency: model.currency ?? null,
      available: model.available,
    })),
  },
  {
    definition: {
      name: 'faberloom_model_register',
      description: 'Registra un modelo del pool con sus capacidades, límites y tarifas.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['provider', 'model'],
        properties: {
          provider: { type: 'string' },
          model: { type: 'string' },
          capabilities: { type: 'array', items: { type: 'string' } },
          contextWindow: { type: 'number' },
          maxOutput: { type: 'number' },
          inputPerMillion: { type: 'number' },
          outputPerMillion: { type: 'number' },
          currency: { type: 'string' },
        },
      },
    },
    run: async (context, _ownerId, args) => {
      const capabilities = strings(args, 'capabilities')
      const contextWindow = num(args, 'contextWindow')
      const maxOutput = num(args, 'maxOutput')
      const inputPerMillion = num(args, 'inputPerMillion')
      const outputPerMillion = num(args, 'outputPerMillion')
      const currency = optional(args, 'currency')
      const model = await context.faberloomAgents.registerModel({
        provider: required(args, 'provider'),
        model: required(args, 'model'),
        ...capabilities === undefined ? {} : { capabilities },
        ...contextWindow === undefined ? {} : { contextWindow },
        ...maxOutput === undefined ? {} : { maxOutput },
        ...inputPerMillion === undefined ? {} : { inputPerMillion },
        ...outputPerMillion === undefined ? {} : { outputPerMillion },
        ...currency === undefined ? {} : { currency },
      })
      return { id: String(model.id), provider: model.provider, model: model.model, available: model.available }
    },
  },
  {
    definition: {
      name: 'faberloom_agent_resolve_model',
      description: 'Resuelve el modelo efectivo de un agente para una tarea, respetando exclusividad, alternativas y presupuesto.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['agentId', 'task'],
        properties: {
          agentId: { type: 'string' },
          task: { type: 'string' },
          providerDown: { type: 'boolean' },
          condition: { type: 'string' },
          spent: { type: 'number' },
          attempted: { type: 'number' },
          escalated: { type: 'number' },
        },
      },
    },
    run: async (context, _ownerId, args) => {
      const providerDown = boolean(args, 'providerDown')
      const condition = optional(args, 'condition')
      const spent = num(args, 'spent')
      const attempted = num(args, 'attempted')
      const escalated = num(args, 'escalated')
      return context.faberloomAgents.resolveModel(required(args, 'agentId') as FaberLoomAgentId, {
        task: required(args, 'task'),
        ...providerDown === undefined ? {} : { providerDown },
        ...condition === undefined ? {} : { condition },
        ...spent === undefined ? {} : { spent },
        ...attempted === undefined ? {} : { attempted },
        ...escalated === undefined ? {} : { escalated },
      })
    },
  },
  {
    definition: {
      name: 'faberloom_agent_recommend_model',
      description: 'Recomienda un modelo de menor costo para una tarea, explicando evidencia e incertidumbre.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          capabilities: { type: 'array', items: { type: 'string' } },
          minContextWindow: { type: 'number' },
          task: { type: 'string' },
        },
      },
    },
    run: async (context, _ownerId, args) => {
      const capabilities = strings(args, 'capabilities')
      const minContextWindow = num(args, 'minContextWindow')
      const task = optional(args, 'task')
      return context.faberloomAgents.recommendModel({
        ...capabilities === undefined ? {} : { capabilities },
        ...minContextWindow === undefined ? {} : { minContextWindow },
        ...task === undefined ? {} : { task },
      })
    },
  },
  {
    definition: {
      name: 'faberloom_agent_record_outcome',
      description: 'Registra el resultado humano (aprobado o corregido) de un agente y modelo para una tarea.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['agentId', 'task', 'modelId', 'outcome'],
        properties: {
          agentId: { type: 'string' },
          task: { type: 'string' },
          modelId: { type: 'string' },
          outcome: { type: 'string', description: 'approved o corrected.' },
          cost: { type: 'number' },
        },
      },
    },
    run: async (context, _ownerId, args) => {
      const cost = num(args, 'cost')
      const outcome = await context.faberloomAgents.recordOutcome({
        agentId: required(args, 'agentId') as FaberLoomAgentId,
        task: required(args, 'task'),
        modelId: required(args, 'modelId') as FaberLoomModelId,
        outcome: required(args, 'outcome') === 'approved' ? 'approved' : 'corrected',
        ...cost === undefined ? {} : { cost },
      })
      return { id: outcome.id, outcome: outcome.outcome }
    },
  },
  {
    definition: {
      name: 'faberloom_costs',
      description: 'Resume el gasto registrado del propietario, agrupado por modelo, agente y tarea.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          agentId: { type: 'string', description: 'Limita el resumen a un agente.' },
          task: { type: 'string', description: 'Limita el resumen a una tarea.' },
          since: { type: 'string', description: 'Instante ISO-8601 mínimo, inclusive.' },
        },
      },
    },
    run: async (context, _ownerId, args) => {
      const agentId = optional(args, 'agentId')
      const task = optional(args, 'task')
      const since = optional(args, 'since')
      const summary = await context.faberloomAgents.costs({
        ...agentId === undefined ? {} : { agentId: agentId as FaberLoomAgentId },
        ...task === undefined ? {} : { task },
        ...since === undefined ? {} : { since },
      })
      return {
        currency: summary.currency ?? null,
        total: summary.total,
        records: summary.records,
        partial: summary.partial,
        since: summary.since ?? null,
        at: summary.at,
        byModel: summary.byModel,
        byAgent: summary.byAgent,
        byTask: summary.byTask,
      }
    },
  },
  // ── Board (mesa de trabajo) ────────────────────────────────────────
  {
    definition: {
      name: 'faberloom_board',
      description: 'Lista la mesa de trabajo: resultados y excepciones que requieren atención.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          status: { type: 'string', description: 'Filtra por estado.' },
          limit: { type: 'integer' },
        },
      },
    },
    run: async (context, ownerId, args, companyId) => {
      const status = optional(args, 'status')
      const rows = await context.faberloomBoard.list(
        boardActor(ownerId, companyId),
        status === undefined ? {} : { status: status as BoardStatus },
      )
      return rows.slice(-limit(args)).map(item => ({
        id: String(item.id),
        title: item.title,
        status: item.status,
        version: item.version,
        approvedRevision: item.approvedRevision,
        stale: item.stale,
      }))
    },
  },
  {
    definition: {
      name: 'faberloom_board_get',
      description: 'Lee un elemento de la mesa con sus revisiones, revisiones humanas y efectos.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['id'],
        properties: { id: { type: 'string' } },
      },
    },
    run: async (context, ownerId, args, companyId) => {
      const item = await context.faberloomBoard.get(
        boardActor(ownerId, companyId),
        required(args, 'id') as FaberLoomBoardItemId,
      )
      // N3/N4 content stays home in every surface, not only the panel (§8.4).
      if (item.dataClass !== 'N3' && item.dataClass !== 'N4') return item
      return {
        ...item,
        content: {},
        fieldOrigins: [],
        pendingCandidate: null,
        revisions: item.revisions.map(revision => ({ ...revision, summary: '', evidence: [], content: null })),
      }
    },
  },
  {
    definition: PUBLICATION_READ_TOOL_DEFINITION,
    run: async (context, _ownerId, args, _companyId, _spaceId, publication) => {
      if (publication === undefined || publication.revision === null) {
        throw new Error('faberloom: PUBLICATION_REFERENCE_REQUIRED — reading a publication needs an authorized work reference with a revision')
      }
      const path = required(args, 'path')
      const store = context.get('faberloomPublication') as PublicationPort | undefined
      let published = false
      if (store !== undefined && store.readiness().available) {
        try {
          await store.status(publication.revision)
          published = true
        } catch (error) {
          // A retired or untrusted revision must never fall back to raw Git.
          const refusal = String(error)
          const permanent = ['PUBLICATION_RETIRED', 'PUBLICATION_KEY_RETIRED', 'PUBLICATION_KEY_UNKNOWN',
            'PUBLICATION_PUBLISHER_UNTRUSTED', 'PUBLICATION_MANIFEST_INVALID', 'PUBLICATION_SIGNATURE_INVALID',
            'PUBLICATION_INCOMPLETE', 'PUBLICATION_STORE_UNAVAILABLE']
          if (permanent.some(code => refusal.includes(code))) throw error
          published = false
        }
      }
      if (published && store !== undefined) {
        const result = await store.read(publication.revision, path)
        await noteObservedRead(context, publication, path)
        return result
      }
      if (publication.repo.length === 0) {
        throw new Error('faberloom: PUBLICATION_UNAVAILABLE — no local publication repository is configured')
      }
      const result = readPublication({
        repo: publication.repo,
        revision: publication.revision,
        path,
      })
      await noteObservedRead(context, publication, path)
      return result
    },
  },
  {
    definition: {
      name: PUBLICATION_PUBLISH_TOOL,
      description: 'Publica en el almacén de objetos una propuesta de conocimiento ya aprobada: aplica su diff en Git, sube los bytes a una clave inmutable y activa la revisión.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['id'],
        properties: {
          id: { type: 'string', minLength: 1, description: 'Id del elemento aprobado de la Mesa.' },
        },
      },
    },
    run: async (context, ownerId, args, companyId) => {
      const store = context.get('faberloomPublication') as PublicationPort | undefined
      if (store === undefined || !store.readiness().available) {
        throw new Error('faberloom: PUBLICATION_UNAVAILABLE — this deployment has no publication service')
      }
      const item = await context.faberloomBoard.get(
        boardActor(ownerId, companyId),
        required(args, 'id') as FaberLoomBoardItemId,
      )
      if (item.state !== 'APROBADO' || item.artifactType !== 'propuesta-conocimiento' || item.approvedRevision === null) {
        throw new Error('faberloom: PUBLICATION_NOT_APPROVED — only an approved knowledge proposal can be published')
      }
      if (item.dataClass === 'N3' || item.dataClass === 'N4') {
        throw new Error('faberloom: PUBLICATION_INVENTORY — a restricted proposal is never published')
      }
      const content = item.content
      const text = (name: string): string => {
        const value = content[name]
        if (typeof value !== 'string' || value.trim().length === 0) {
          throw new Error(`faberloom: PUBLICATION_REQUEST_INVALID — ${name} is missing`)
        }
        return value
      }
      const rawEvidence = content['evidencia']
      const evidence = Array.isArray(rawEvidence)
        ? rawEvidence.filter((entry): entry is string => typeof entry === 'string' && entry.trim().length > 0)
        : []
      if (evidence.length === 0) {
        throw new Error('faberloom: PUBLICATION_REQUEST_INVALID — evidencia is missing')
      }
      return await store.publish({
        itemId: String(item.id),
        revision: text('versionBase'),
        path: text('archivo'),
        // The proposal parser trims every field; a unified diff still needs its
        // terminating newline for `git apply`.
        diff: text('cambio').endsWith('\n') ? text('cambio') : `${text('cambio')}\n`,
        motivo: text('motivo'),
        evidence,
        artifactHash: item.artifactHash ?? '',
      })
    },
  },
  {
    definition: {
      name: SPACES_PROPOSE_CHILDREN_TOOL,
      description: 'Abre una propuesta de nueva revisión para cada hijo afectado por un cambio del padre. No publica por sí solo: cada propuesta requiere aprobación humana. El artefacto incluye solo el contenido propio del hijo y deja el padre como referencia de revisión.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['parentId', 'revision', 'motivo', 'evidencia'],
        properties: {
          parentId: { type: 'string', minLength: 1, description: 'Id del Space padre cuyo cambio se propaga.' },
          revision: { type: 'string', minLength: 1, description: 'Commit base actual sobre el que se prepara cada propuesta.' },
          motivo: { type: 'string', minLength: 1, description: 'Por qué cambia la revisión hija.' },
          evidencia: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 18 },
          maxBytes: { type: 'integer', minimum: 1, description: 'Presupuesto de contexto para resolver cada hijo.' },
        },
      },
    },
    run: async (context, ownerId, args, companyId, spaceId) => {
      const store = context.get('faberloomPublication') as PublicationPort | undefined
      if (store === undefined || !store.readiness().available) {
        throw new Error('faberloom: PUBLICATION_UNAVAILABLE - proposing child revisions needs a publication repository')
      }
      const revision = required(args, 'revision')
      const motivo = required(args, 'motivo')
      const evidence = strings(args, 'evidencia') ?? []
      if (evidence.length === 0) throw new Error('faberloom: PROPOSAL_FIELD_REQUIRED - evidencia needs at least one reference')
      const maxBytes = num(args, 'maxBytes')
      const spaces = context.faberloomSpaces
      const acting = actor(ownerId, companyId)
      const impact = await spaces.parentChangeImpact(acting, required(args, 'parentId') as FaberLoomSpaceId)
      const children: {
        childId: string
        revision: string
        contributions: unknown[]
        issues: readonly unknown[]
      }[] = []
      const skipped: { childId: string; reason: string }[] = []
      for (const child of impact.children) {
        if (!child.permitted) continue
        const resolution = await spaces.resolveContributions(acting, child.id as FaberLoomSpaceId, maxBytes)
        const blocking = resolution.issues.find(issue => (
          issue.reason === 'dependency-missing'
          || issue.reason === 'dependency-cycle'
          || issue.reason === 'dependency-blocked'
          || issue.reason === 'context-budget'
        ))
        if (blocking !== undefined) {
          // A dependency or budget refusal keeps the last valid publication.
          skipped.push({ childId: child.id, reason: blocking.reason })
          continue
        }
        children.push({
          childId: child.id,
          revision: child.revision,
          contributions: resolution.contributions.filter(contribution => contribution.spaceId === child.id),
          issues: resolution.issues,
        })
      }
      const path = 'knowledge/spaces/revisions.json'
      if (children.length === 0) {
        return { parentId: impact.parentId, parentVersion: impact.parentVersion, proposals: [], skipped }
      }
      const artifact = `${JSON.stringify({
        schemaVersion: 1,
        parentId: impact.parentId,
        parentVersion: impact.parentVersion,
        children,
      }, null, 2)}\n`
      if (Buffer.byteLength(artifact, 'utf8') > 20_000) {
        throw new Error('faberloom: PROPOSAL_LIMIT - the parent change artifact exceeds the proposal limit')
      }
      let before: string | undefined
      try {
        before = await store.readAt(revision, path)
      } catch (error) {
        if (!String(error).includes('PUBLICATION_NOT_FOUND')) throw error
        before = undefined
      }
      const diff = replacementDiff(path, before, artifact)
      if (diff === '') {
        return { parentId: impact.parentId, parentVersion: impact.parentVersion, proposals: [], skipped: [...skipped, { childId: '(batch)', reason: 'unchanged' }] }
      }
      const receipt = await context.faberloomBoard.submitProposal(boardActor(ownerId, companyId), {
        archivo: path,
        versionBase: revision,
        cambio: diff,
        motivo,
        evidencia: [
          ...evidence,
          `parent:${impact.parentId}@${String(impact.parentVersion)}`,
        ],
        claveCliente: `parent-change:${impact.parentId}:${String(impact.parentVersion)}`,
        title: `Cambio del padre ${impact.parentId}`,
      }, spaceId ?? null)
      return {
        parentId: impact.parentId,
        parentVersion: impact.parentVersion,
        proposals: [{ proposalId: String(receipt.id), children: children.map(child => child.childId) }],
        skipped,
      }
    },
  },
  {
    definition: PROPOSAL_TOOL_DEFINITION,
    run: (context, ownerId, args, companyId, spaceId, publication) =>
      submitProposal(
        context,
        ownerId,
        companyId,
        spaceId,
        args,
        (publication?.repo ?? '').length === 0 ? null : publication?.revision ?? null,
      ),
  },
  {
    definition: {
      name: 'faberloom_board_submit_revision',
      description: 'Presenta una nueva revisión de un elemento para revisión humana.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'summary', 'evidence'],
        properties: {
          id: { type: 'string' },
          summary: { type: 'string' },
          evidence: { type: 'array', items: { type: 'string' } },
          documentRef: { type: 'string' },
        },
      },
    },
    run: async (context, ownerId, args, companyId) => {
      const documentRef = optional(args, 'documentRef')
      const item = await context.faberloomBoard.submitRevision(boardActor(ownerId, companyId), required(args, 'id') as FaberLoomBoardItemId, {
        summary: required(args, 'summary'),
        evidence: strings(args, 'evidence') ?? [],
        ...documentRef === undefined ? {} : { documentRef },
      })
      return { id: String(item.id), status: item.status, version: item.version }
    },
  },
  {
    definition: {
      name: 'faberloom_board_reopen',
      description: 'Reabre un elemento para corregirlo conservando su historia.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['id'],
        properties: { id: { type: 'string' } },
      },
    },
    run: async (context, ownerId, args, companyId) => {
      const item = await context.faberloomBoard.reopen(boardActor(ownerId, companyId), required(args, 'id') as FaberLoomBoardItemId)
      return { id: String(item.id), status: item.status, version: item.version }
    },
  },
  {
    definition: {
      name: 'faberloom_board_effect_policy',
      description: 'Política de efectos del despliegue: tipos aceptados, ventana de reversión y adaptadores montados. Un tipo aceptado sin adaptador no puede despachar.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        properties: {},
      },
    },
    run: context => Promise.resolve({
      ...context.faberloomBoard.effectPolicy(),
      adapters: context.faberloomBoard.effectAdapters(),
    }),
  },
  {
    definition: {
      name: 'faberloom_board_effect',
      description: 'Registra un efecto externo con su autorización explícita.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'ref'],
        properties: {
          id: { type: 'string' },
          ref: { type: 'string', description: 'Referencia externa creada.' },
          authorization: { type: 'string' },
          detail: { type: 'string' },
        },
      },
    },
    run: async (context, ownerId, args, companyId) => {
      const authorization = optional(args, 'authorization')
      const detail = optional(args, 'detail')
      const item = await context.faberloomBoard.recordEffect(boardActor(ownerId, companyId), required(args, 'id') as FaberLoomBoardItemId, {
        ref: required(args, 'ref'),
        ...authorization === undefined ? {} : { authorization },
        ...detail === undefined ? {} : { detail },
      })
      return { id: String(item.id), effects: item.effects.length, version: item.version }
    },
  },
  {
    definition: {
      name: 'faberloom_board_mark_stale',
      description: 'Marca un elemento como obsoleto y exige revalidación antes del efecto.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'reason'],
        properties: { id: { type: 'string' }, reason: { type: 'string' } },
      },
    },
    run: async (context, ownerId, args, companyId) => {
      const item = await context.faberloomBoard.markStale(boardActor(ownerId, companyId), required(args, 'id') as FaberLoomBoardItemId, required(args, 'reason'))
      return { id: String(item.id), stale: item.stale, version: item.version }
    },
  },
  {
    definition: {
      name: 'faberloom_board_revalidate',
      description: 'Revalida un elemento obsoleto indicando si su resultado cambió.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'changed'],
        properties: { id: { type: 'string' }, changed: { type: 'boolean' } },
      },
    },
    run: async (context, ownerId, args, companyId) => {
      const item = await context.faberloomBoard.revalidate(
        boardActor(ownerId, companyId),
        required(args, 'id') as FaberLoomBoardItemId,
        boolean(args, 'changed') ?? false,
      )
      return { id: String(item.id), stale: item.stale, version: item.version }
    },
  },
  {
    definition: {
      name: 'faberloom_board_submit',
      description: 'Crea un elemento desde una corrida: exige runId e idempotencyKey; la clave de negocio la deriva el servidor de sourceRef, businessKey o la primera evidencia, y una clave repetida devuelve el existente.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['runId', 'idempotencyKey', 'summary', 'evidence'],
        properties: {
          runId: { type: 'string' },
          idempotencyKey: { type: 'string' },
          sourceRef: { type: 'string', description: 'Referencia de origen que el servidor hashea: OC, hilo o pedido.' },
          businessKey: { type: 'string', description: 'Identidad antigua del productor; se lee como referencia de origen si falta sourceRef.' },
          title: { type: 'string' },
          summary: { type: 'string' },
          evidence: { type: 'array', items: { type: 'string' } },
          documentRef: { type: 'string', description: 'Clave del documento en el almacén (documento/...) o URL; la Mesa la abre desde el ítem.' },
          spaceId: { type: 'string' },
          accountRef: { type: 'string' },
          assigneeId: { type: 'string', description: 'Agente del catálogo responsable del ítem.' },
          actionType: { type: 'string', description: 'Tipo de acción que el ítem decide; por defecto mesa.decide.' },
          artifactType: { type: 'string' },
          valueAmount: { type: 'number' },
          valueCurrency: { type: 'string' },
          valueFxRate: { type: 'number', description: 'Tasa MWT ONE usada para convertir valueAmount a USD (D-3). Obligatoria si la moneda no es USD.' },
          valueFxSource: { type: 'string', description: 'Fuente de la tasa (D-3).' },
          valueFxDate: { type: 'string', description: 'Fecha de la tasa, ISO-8601 (D-3).' },
          dueAt: { type: 'string' },
          severity: { type: 'string' },
          severityConfidence: { type: 'number' },
        },
      },
    },
    run: async (context, ownerId, args, companyId) => {
      const spaceId = optional(args, 'spaceId')
      const accountRef = optional(args, 'accountRef')
      const artifactType = optional(args, 'artifactType')
      const assigneeId = optional(args, 'assigneeId')
      const actionType = optional(args, 'actionType')
      const title = optional(args, 'title')
      const valueAmount = num(args, 'valueAmount')
      const valueCurrency = optional(args, 'valueCurrency')
      const valueFxRate = num(args, 'valueFxRate')
      const valueFxSource = optional(args, 'valueFxSource')
      const valueFxDate = optional(args, 'valueFxDate')
      const dueAt = optional(args, 'dueAt')
      const severity = optional(args, 'severity')
      const severityConfidence = num(args, 'severityConfidence')
      const sourceRef = optional(args, 'sourceRef')
      const businessKey = optional(args, 'businessKey')
      const documentRef = optional(args, 'documentRef')
      const item = await context.faberloomBoard.submit(boardActor(ownerId, companyId), {
        runId: required(args, 'runId'),
        idempotencyKey: required(args, 'idempotencyKey'),
        summary: required(args, 'summary'),
        evidence: strings(args, 'evidence') ?? [],
        ...sourceRef === undefined ? {} : { sourceRef },
        ...businessKey === undefined ? {} : { businessKey },
        ...documentRef === undefined ? {} : { documentRef },
        ...title === undefined ? {} : { title },
        ...spaceId === undefined ? {} : { spaceId },
        ...accountRef === undefined ? {} : { accountRef },
        ...artifactType === undefined ? {} : { artifactType },
        ...assigneeId === undefined ? {} : { assigneeId },
        ...actionType === undefined ? {} : { actionType },
        ...valueAmount === undefined ? {} : { valueAmount },
        ...valueCurrency === undefined ? {} : { valueCurrency },
        ...valueFxRate === undefined ? {} : { valueFxRate },
        ...valueFxSource === undefined ? {} : { valueFxSource },
        ...valueFxDate === undefined ? {} : { valueFxDate },
        ...dueAt === undefined ? {} : { dueAt },
        ...severity === undefined ? {} : { severity: severity as never },
        ...severityConfidence === undefined ? {} : { severityConfidence },
      })
      return {
        id: String(item.id),
        state: item.state,
        column: item.column,
        version: item.version,
        rowVersion: item.rowVersion,
        dataClass: item.dataClass,
      }
    },
  },
  {
    definition: {
      name: 'faberloom_board_set_severity',
      description: 'Confirma o corrige la severidad de un elemento.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'rowVersion', 'severity'],
        properties: {
          id: { type: 'string' },
          rowVersion: { type: 'number' },
          severity: { type: 'string' },
          source: { type: 'string' },
          confidence: { type: 'number' },
        },
      },
    },
    run: async (context, ownerId, args, companyId) => {
      const source = optional(args, 'source')
      const confidence = num(args, 'confidence')
      const item = await context.faberloomBoard.setSeverity(
        boardActor(ownerId, companyId),
        required(args, 'id') as FaberLoomBoardItemId,
        required(args, 'severity') as never,
        source === 'RULE' || source === 'LLM' ? source : 'HUMAN',
        confidence ?? null,
        num(args, 'rowVersion'),
      )
      return { id: String(item.id), severity: item.severity, rowVersion: item.rowVersion }
    },
  },
  {
    definition: {
      name: 'faberloom_board_reclassify',
      description: 'Asienta la clase de datos definitiva de un elemento. Subirla invalida la caché de clasificación del tenant (W-94).',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'dataClass'],
        properties: {
          id: { type: 'string' },
          dataClass: { type: 'string', enum: ['N0', 'N1', 'N2', 'N3', 'N4'] },
        },
      },
    },
    run: async (context, ownerId, args, companyId) => {
      const item = await context.faberloomBoard.reclassify(
        boardActor(ownerId, companyId),
        required(args, 'id') as FaberLoomBoardItemId,
        required(args, 'dataClass') as never,
      )
      return { id: String(item.id), dataClass: item.dataClass, provisional: item.dataClassProvisional }
    },
  },
  {
    definition: {
      name: 'faberloom_board_save_edits',
      description: 'Guarda ediciones en línea como una versión nueva.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'rowVersion', 'baseVersion', 'changes'],
        properties: {
          id: { type: 'string' },
          rowVersion: { type: 'number' },
          baseVersion: { type: 'number' },
          changes: { type: 'object' },
        },
      },
    },
    run: async (context, ownerId, args, companyId) => {
      const item = await context.faberloomBoard.saveEdits(
        boardActor(ownerId, companyId),
        required(args, 'id') as FaberLoomBoardItemId,
        {
          expectedRowVersion: num(args, 'rowVersion') ?? 0,
          baseVersion: num(args, 'baseVersion') ?? 0,
          changes: object(args, 'changes') ?? {},
        },
      )
      return { id: String(item.id), version: item.version, rowVersion: item.rowVersion, artifactHash: item.artifactHash }
    },
  },
  {
    definition: {
      name: 'faberloom_board_approval_preview',
      description: 'Lee el mínimo de aprobación de una pieza F01: etapa, versión, efectos con destinatario, si se deshace, qué queda escrito, lecturas, huella, motivo de bloqueo y salidas. La huella es la que se envía al aprobar.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['id'],
        properties: {
          id: { type: 'string' },
        },
      },
    },
    run: async (context, ownerId, args, companyId) => {
      const item = await context.faberloomBoard.get(boardActor(ownerId, companyId), required(args, 'id') as FaberLoomBoardItemId)
      return buildApprovalPreview(approvalItemOf(item))
    },
  },
  {
    definition: {
      name: 'faberloom_board_approve',
      description: 'Aprueba la versión y el hash exactos. Aprobar no envía nada. Para una pieza declarada, enviá la huella de faberloom_board_approval_preview.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'rowVersion', 'artifactVersion', 'artifactHash'],
        properties: {
          id: { type: 'string' },
          rowVersion: { type: 'number' },
          artifactVersion: { type: 'number' },
          artifactHash: { type: 'string' },
          expectedFingerprint: { type: 'string', description: 'Huella de la pieza; obligatoria para una pieza declarada. Se obtiene con faberloom_board_approval_preview.' },
        },
      },
    },
    run: async (context, ownerId, args, companyId) => {
      const fingerprint = optional(args, 'expectedFingerprint')
      const item = await context.faberloomBoard.approve(
        boardActor(ownerId, companyId),
        required(args, 'id') as FaberLoomBoardItemId,
        {
          expectedRowVersion: num(args, 'rowVersion') ?? 0,
          expectedArtifactVersion: num(args, 'artifactVersion') ?? 0,
          expectedArtifactHash: required(args, 'artifactHash'),
          ...fingerprint === undefined ? {} : { expectedFingerprint: fingerprint },
        },
      )
      return { id: String(item.id), state: item.state, rowVersion: item.rowVersion }
    },
  },
  {
    definition: {
      name: 'faberloom_board_approve_bulk',
      description: 'Aprueba un lote LOW del mismo espacio, agente y tipo. Revalida cada ítem en el servidor y devuelve aprobados y rechazados con su razón (§6.4). Fuera del piloto (D-11): el tablero lo rechaza con BULK_DISABLED si el despliegue no lo habilitó.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['items'],
        properties: {
          items: {
            type: 'array',
            description: 'Ítems con la fila, la versión y el hash que el revisor vio.',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['id', 'rowVersion', 'artifactVersion', 'artifactHash'],
              properties: {
                id: { type: 'string' },
                rowVersion: { type: 'number' },
                artifactVersion: { type: 'number' },
                artifactHash: { type: 'string' },
                expectedFingerprint: { type: 'string', description: 'Huella de la pieza; obligatoria para una pieza declarada. Se obtiene con faberloom_board_approval_preview.' },
                confirmations: { type: 'array', description: 'Controles confirmados para este ítem.', items: { type: 'string' } },
              },
            },
          },
        },
      },
    },
    run: async (context, ownerId, args, companyId) => {
      const raw = args['items']
      if (!Array.isArray(raw) || raw.length === 0) throw new Error('items must be a non-empty array')
      const items = raw.map((entry) => {
        if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) throw new Error('each item must be an object')
        const row = entry as Record<string, unknown>
        const id = required(row, 'id')
        const rowVersion = num(row, 'rowVersion')
        const artifactVersion = num(row, 'artifactVersion')
        if (rowVersion === undefined || artifactVersion === undefined) throw new Error('each item needs rowVersion and artifactVersion')
        const confirmations = strings(row, 'confirmations')
        const fingerprint = optional(row, 'expectedFingerprint')
        return {
          id,
          expectedRowVersion: rowVersion,
          expectedArtifactVersion: artifactVersion,
          expectedArtifactHash: required(row, 'artifactHash'),
          ...fingerprint === undefined ? {} : { expectedFingerprint: fingerprint },
          ...confirmations === undefined ? {} : { confirmations },
        }
      })
      const result = await context.faberloomBoard.approveBulk(boardActor(ownerId, companyId), { items })
      return result
    },
  },
  {
    definition: {
      name: 'faberloom_board_classify',
      description: 'Clasifica los ítems que no tienen severidad. Pregunta primero al clasificador montado y cae a las reglas deterministas; un humano que corrige una severidad enseña la próxima. Repetir hasta que remaining sea 0.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          limit: { type: 'number', description: 'Cuántos ítems procesa esta pasada (1-200, por defecto 50).' },
        },
      },
    },
    run: async (context, ownerId, args, companyId) => {
      const limit = num(args, 'limit')
      return await context.faberloomBoard.classifyUnclassified(
        boardActor(ownerId, companyId),
        limit === undefined ? {} : { limit },
      )
    },
  },
  {
    definition: {
      name: 'faberloom_board_rekey_plan',
      description: 'Informa, sin escribir, qué referencia de origen puede derivarse de cada ítem legado (A-47). Propone solo una referencia inequívoca del documento o de la evidencia; el resto queda como “necesita humano”. Ejecútalo antes de faberloom_board_rekey.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        properties: {},
      },
    },
    run: async (context, ownerId, _args, companyId) => {
      const plan = await context.faberloomBoard.rekeyPlan(boardActor(ownerId, companyId))
      return {
        scanned: plan.scanned,
        withSource: plan.withSource,
        proposed: plan.proposed,
        needsHuman: plan.needsHuman,
        entries: plan.entries.map(entry => ({
          id: entry.id,
          from: entry.from,
          proposal: entry.proposal,
          reason: entry.reason,
        })),
      }
    },
  },
  {
    definition: {
      name: 'faberloom_board_rekey',
      description: 'Recalcula la business_key canónica de §2.1 en todos los ítems del tenant. dryRun informa sin escribir. Debe ejecutarlo la identidad dueña de todos los ítems; una colisión se resuelve por §2.3.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          dryRun: { type: 'boolean', description: 'Informa lo que haría sin escribir.' },
        },
      },
    },
    run: async (context, ownerId, args, companyId) => {
      const dryRun = boolean(args, 'dryRun')
      const report = await context.faberloomBoard.rekeyAll(
        boardActor(ownerId, companyId),
        dryRun === undefined ? {} : { dryRun },
      )
      return {
        scanned: report.scanned,
        rekeyed: report.rekeyed,
        unchanged: report.unchanged,
        collisions: report.collisions,
        skipped: report.skipped,
      }
    },
  },
  {
    definition: {
      name: 'faberloom_board_rekey_rollback',
      description: 'Revierte las claves canónicas escritas por una migración: libera la reserva y deja la fila sin clave, como estaba. Solo para reparar una migración hecha con una fuente que no era identidad.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        properties: {},
      },
    },
    run: async (context, ownerId, _args, companyId) => {
      return await context.faberloomBoard.rollbackRekey(boardActor(ownerId, companyId))
    },
  },
  {
    definition: {
      name: 'faberloom_board_rekey_restore',
      description: 'Restaura los ítems que una migración de claves cerró por colisión sin tener una referencia de origen real. Vuelven a PENDIENTE_CRITERIO y queda auditado. Solo debe ejecutarse tras revisar el reporte de rekey.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        properties: {},
      },
    },
    run: async (context, ownerId, _args, companyId) => {
      return await context.faberloomBoard.restoreRekeyCollisions(boardActor(ownerId, companyId))
    },
  },
  {
    definition: {
      name: 'faberloom_board_shadow_report',      description: 'Reporta la evaluación en sombra contra la severidad humana (W-63): coincidencias, abstenciones, errores y críticos rebajados. La sombra nunca cambia la severidad del ítem.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          from: { type: 'string', description: 'ISO-8601 inclusive.' },
          to: { type: 'string', description: 'ISO-8601 inclusive.' },
        },
      },
    },
    run: async (context, ownerId, args, companyId) => {
      const from = optional(args, 'from')
      const to = optional(args, 'to')
      return await context.faberloomBoard.shadowReport(boardActor(ownerId, companyId), {
        ...from === undefined ? {} : { from },
        ...to === undefined ? {} : { to },
      })
    },
  },
  {
    definition: {
      name: 'faberloom_board_approve_with_edits',
      description: 'Guarda ediciones y aprueba exactamente esa versión en una sola operación.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'rowVersion', 'baseVersion', 'artifactVersion', 'artifactHash', 'changes'],
        properties: {
          id: { type: 'string' },
          rowVersion: { type: 'number' },
          baseVersion: { type: 'number' },
          artifactVersion: { type: 'number' },
          artifactHash: { type: 'string' },
          expectedFingerprint: { type: 'string', description: 'Huella de la pieza; obligatoria para una pieza declarada. Se obtiene con faberloom_board_approval_preview.' },
          changes: { type: 'object' },
        },
      },
    },
    run: async (context, ownerId, args, companyId) => {
      const fingerprint = optional(args, 'expectedFingerprint')
      const item = await context.faberloomBoard.approveWithEdits(
        boardActor(ownerId, companyId),
        required(args, 'id') as FaberLoomBoardItemId,
        {
          expectedRowVersion: num(args, 'rowVersion') ?? 0,
          expectedArtifactVersion: num(args, 'artifactVersion') ?? 0,
          expectedArtifactHash: required(args, 'artifactHash'),
          baseVersion: num(args, 'baseVersion') ?? 0,
          changes: object(args, 'changes') ?? {},
          ...fingerprint === undefined ? {} : { expectedFingerprint: fingerprint },
        },
      )
      return { id: String(item.id), state: item.state, version: item.version, rowVersion: item.rowVersion }
    },
  },
  {
    definition: {
      name: 'faberloom_board_discard',
      description: 'Descarta un elemento con una razón de la lista cerrada.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'rowVersion', 'reason'],
        properties: {
          id: { type: 'string' },
          rowVersion: { type: 'number' },
          reason: { type: 'string' },
          note: { type: 'string' },
        },
      },
    },
    run: async (context, ownerId, args, companyId) => {
      const note = optional(args, 'note')
      const item = await context.faberloomBoard.discard(
        boardActor(ownerId, companyId),
        required(args, 'id') as FaberLoomBoardItemId,
        {
          expectedRowVersion: num(args, 'rowVersion') ?? 0,
          reason: required(args, 'reason'),
          ...note === undefined ? {} : { note },
        },
      )
      return { id: String(item.id), state: item.state, discardReason: item.discardReason }
    },
  },
  {
    definition: {
      name: 'faberloom_board_resolve_candidate',
      description: 'Adopta o mantiene la versión vigente frente a un candidato.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'candidateId', 'candidateHash', 'decision'],
        properties: {
          id: { type: 'string' },
          candidateId: { type: 'string' },
          candidateHash: { type: 'string' },
          decision: { type: 'string', description: 'adopt o keep.' },
        },
      },
    },
    run: async (context, ownerId, args, companyId) => {
      const item = await context.faberloomBoard.resolveCandidate(
        boardActor(ownerId, companyId),
        required(args, 'id') as FaberLoomBoardItemId,
        required(args, 'candidateId'),
        required(args, 'candidateHash'),
        required(args, 'decision') === 'adopt' ? 'adopt' : 'keep',
      )
      return { id: String(item.id), state: item.state, version: item.version, rowVersion: item.rowVersion }
    },
  },
  {
    definition: {
      name: 'faberloom_board_assign_workspace',
      description: 'Asigna un espacio a un elemento, resuelve colisiones de identidad y devuelve el elemento vigente.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'workspaceId'],
        properties: { id: { type: 'string' }, workspaceId: { type: 'string' } },
      },
    },
    run: async (context, ownerId, args, companyId) => {
      const assigned = await context.faberloomBoard.assignWorkspace(
        boardActor(ownerId, companyId),
        required(args, 'id') as FaberLoomBoardItemId,
        required(args, 'workspaceId'),
      )
      const item = assigned.item
      return { id: String(item.id), state: item.state, spaceId: item.spaceId, rowVersion: item.rowVersion }
    },
  },
  {
    definition: {
      name: 'faberloom_board_events',
      description: 'Lee el historial de auditoría de un elemento.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['id'],
        properties: { id: { type: 'string' } },
      },
    },
    run: async (context, ownerId, args, companyId) =>
      context.faberloomBoard.events(boardActor(ownerId, companyId), required(args, 'id') as FaberLoomBoardItemId),
  },
  // ── Iteración (E14) ────────────────────────────────────────────────
  {
    definition: {
      name: 'faberloom_board_iteration_context',
      description: 'Lee el contexto fijado de una iteración: ítem, cuenta, espacio, intento y el contenido que la clase de datos permite. No repitas el ítem al usuario.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['id'],
        properties: { id: { type: 'string' } },
      },
    },
    run: async (context, ownerId, args, companyId) =>
      context.faberloomBoard.iterationContext(boardActor(ownerId, companyId), required(args, 'id') as FaberLoomBoardItemId),
  },
  {
    definition: {
      name: 'faberloom_board_iteration_propose',
      description: 'Escribe el borrador de trabajo del intento vivo. Cada escritura lleva iterationId, generación y la sesión que lo sostiene; una escritura vieja se rechaza sin efectos.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'iterationId', 'generation', 'actorSession', 'baseVersion', 'summary'],
        properties: {
          id: { type: 'string' },
          iterationId: { type: 'string' },
          generation: { type: 'number' },
          actorSession: { type: 'string' },
          baseVersion: { type: 'number' },
          summary: { type: 'string' },
        },
      },
    },
    run: async (context, ownerId, args, companyId) =>
      context.faberloomBoard.saveIterationDraft(boardActor(ownerId, companyId), required(args, 'id') as FaberLoomBoardItemId, {
        iterationId: required(args, 'iterationId'),
        generation: num(args, 'generation') ?? 0,
        actorSession: required(args, 'actorSession'),
        baseVersion: num(args, 'baseVersion') ?? 0,
        summary: required(args, 'summary'),
      }),
  },
  // ── Ejecución externa (E15) ────────────────────────────────────────
  {
    definition: {
      name: 'faberloom_board_approve_with_execution',
      description: 'Aprueba la versión exacta y acepta una ejecución externa: reserva el efecto y encola el mensaje en la misma operación. Exige la firma configurada para el tipo de acción.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'rowVersion', 'artifactVersion', 'artifactHash', 'executionId', 'actionType', 'destination'],
        properties: {
          id: { type: 'string' },
          rowVersion: { type: 'number' },
          artifactVersion: { type: 'number' },
          artifactHash: { type: 'string' },
          expectedFingerprint: { type: 'string', description: 'Huella de la pieza; obligatoria para una pieza declarada. Se obtiene con faberloom_board_approval_preview.' },
          executionId: { type: 'string' },
          actionType: { type: 'string' },
          destination: { type: 'string' },
          authorization: { type: 'string' },
          confirmations: { type: 'array', items: { type: 'string' } },
        },
      },
    },
    run: async (context, ownerId, args, companyId) => {
      const authorization = optional(args, 'authorization')
      const confirmations = strings(args, 'confirmations')
      const fingerprint = optional(args, 'expectedFingerprint')
      const accepted = await context.faberloomBoard.approveWithExecution(boardActor(ownerId, companyId), required(args, 'id') as FaberLoomBoardItemId, {
        expectedRowVersion: num(args, 'rowVersion') ?? 0,
        expectedArtifactVersion: num(args, 'artifactVersion') ?? 0,
        expectedArtifactHash: required(args, 'artifactHash'),
        executionId: required(args, 'executionId'),
        actionType: required(args, 'actionType'),
        destination: required(args, 'destination'),
        ...fingerprint === undefined ? {} : { expectedFingerprint: fingerprint },
        ...authorization === undefined ? {} : { authorization },
        ...confirmations === undefined ? {} : { confirmations },
      })
      return {
        id: String(accepted.item.id),
        state: accepted.item.state,
        effectKey: accepted.reservation.effectKey,
        message: accepted.message.status,
      }
    },
  },
  {
    definition: {
      name: 'faberloom_board_revert',
      description: 'Revierte un ítem delegado antes del plazo: cancela el mensaje y libera la reserva. Después del plazo se rechaza.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['id'],
        properties: { id: { type: 'string' }, rowVersion: { type: 'number' }, reason: { type: 'string' } },
      },
    },
    run: async (context, ownerId, args, companyId) => {
      const rowVersion = num(args, 'rowVersion')
      const reason = optional(args, 'reason')
      const item = await context.faberloomBoard.revert(boardActor(ownerId, companyId), required(args, 'id') as FaberLoomBoardItemId, {
        ...rowVersion === undefined ? {} : { expectedRowVersion: rowVersion },
        ...reason === undefined ? {} : { reason },
      })
      return { id: String(item.id), state: item.state }
    },
  },
  {
    definition: {
      name: 'faberloom_board_reconcile',
      description: 'Registra lo que el destino respondió sobre un efecto en duda: CONFIRMADO, FALLIDO o DESCONOCIDO.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'outcome'],
        properties: {
          id: { type: 'string' },
          outcome: { type: 'string', enum: ['CONFIRMADO', 'FALLIDO', 'DESCONOCIDO'] },
          rowVersion: { type: 'number' },
          ref: { type: 'string' },
          detail: { type: 'string' },
        },
      },
    },
    run: async (context, ownerId, args, companyId) => {
      const rowVersion = num(args, 'rowVersion')
      const ref = optional(args, 'ref')
      const detail = optional(args, 'detail')
      const item = await context.faberloomBoard.reconcile(boardActor(ownerId, companyId), required(args, 'id') as FaberLoomBoardItemId, {
        outcome: required(args, 'outcome') as never,
        ...rowVersion === undefined ? {} : { expectedRowVersion: rowVersion },
        ...ref === undefined ? {} : { ref },
        ...detail === undefined ? {} : { detail },
      })
      return { id: String(item.id), state: item.state, outcome: item.executionOutcome }
    },
  },
  {
    definition: {
      name: 'faberloom_board_retry',
      description: 'Reintenta un efecto fallido conservando la ejecución y la clave de idempotencia. Con resultado DESCONOCIDO solo si el destino es idempotente.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['id'],
        properties: { id: { type: 'string' }, rowVersion: { type: 'number' } },
      },
    },
    run: async (context, ownerId, args, companyId) => {
      const rowVersion = num(args, 'rowVersion')
      const item = await context.faberloomBoard.retry(boardActor(ownerId, companyId), required(args, 'id') as FaberLoomBoardItemId, {
        ...rowVersion === undefined ? {} : { expectedRowVersion: rowVersion },
      })
      return { id: String(item.id), state: item.state }
    },
  },
  {
    definition: {
      name: 'faberloom_board_admin_close',
      description: 'Cierra un ítem con resultado desconocido. Solo propietario o administrador del tenant, con razón; la reserva sigue abierta.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'reason'],
        properties: { id: { type: 'string' }, reason: { type: 'string' }, rowVersion: { type: 'number' } },
      },
    },
    run: async (context, ownerId, args, companyId) => {
      const rowVersion = num(args, 'rowVersion')
      const closed = await context.faberloomBoard.adminClose(boardActor(ownerId, companyId), required(args, 'id') as FaberLoomBoardItemId, {
        reason: required(args, 'reason'),
        ...rowVersion === undefined ? {} : { expectedRowVersion: rowVersion },
      })
      return {
        id: String(closed.item.id),
        state: closed.item.state,
        candidateId: closed.created === null ? null : String(closed.created.id),
      }
    },
  },
  {
    definition: {
      name: 'faberloom_board_dispatch_effect',
      description: 'Pide al consumidor del outbox que emita un efecto pendiente de este tenant. Verifica reserva, autorización y controles antes de emitir.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['effectKey'],
        properties: { effectKey: { type: 'string' } },
      },
    },
    run: async (context, ownerId, args, companyId) => {
      const outcome = await context.faberloomBoard.dispatchEffect(
        boardActor(ownerId, companyId),
        required(args, 'effectKey'),
      )
      return { dispatched: outcome.dispatched, code: outcome.code, detail: outcome.detail }
    },
  },
  // ── Grants (autonomía) ─────────────────────────────────────────────
  {
    definition: {
      name: 'faberloom_grants',
      description: 'Lista las concesiones de autonomía del propietario.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        properties: { activeOnly: { type: 'boolean' } },
      },
    },
    run: async (context, ownerId, args) => {
      const activeOnly = boolean(args, 'activeOnly') ?? false
      return context.faberloomAccess.listGrants(ownerId, { activeOnly })
    },
  },
  {
    definition: {
      name: 'faberloom_grant',
      description: 'Concede autonomía explícita para una acción, con agente y contexto opcionales.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['action'],
        properties: {
          action: { type: 'string', description: 'Acción autorizada, p. ej. mail.send.' },
          agentId: { type: 'string' },
          context: { type: 'string' },
          note: { type: 'string' },
          expiresAt: { type: 'string', description: 'Expiración ISO-8601.' },
        },
      },
    },
    run: async (context, ownerId, args) => {
      const agentId = optional(args, 'agentId')
      const context2 = optional(args, 'context')
      const note = optional(args, 'note')
      const expiresAt = optional(args, 'expiresAt')
      const grant = await context.faberloomAccess.grant(ownerId, {
        action: required(args, 'action'),
        ...agentId === undefined ? {} : { agentId },
        ...context2 === undefined ? {} : { context: context2 },
        ...note === undefined ? {} : { note },
        ...expiresAt === undefined ? {} : { expiresAt },
      })
      return { id: grant.id, action: grant.action, revoked: grant.revoked }
    },
  },
  {
    definition: {
      name: 'faberloom_grant_revoke',
      description: 'Revoca una concesión; el próximo efecto se deniega.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['id'],
        properties: { id: { type: 'string' } },
      },
    },
    run: async (context, ownerId, args) => {
      const grant = await context.faberloomAccess.revokeGrant(ownerId, required(args, 'id'))
      return { id: grant.id, revoked: grant.revoked }
    },
  },
  // ── Backup ─────────────────────────────────────────────────────────
  {
    definition: {
      name: 'faberloom_backup_create',
      description: 'Captura un respaldo íntegro de los dominios de producto del propietario.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        properties: { note: { type: 'string' } },
      },
    },
    run: async (context, ownerId, args) => {
      const note = optional(args, 'note')
      return context.faberloomBackup.createBackup(ownerId, note === undefined ? {} : { note })
    },
  },
  {
    definition: {
      name: 'faberloom_backup_list',
      description: 'Lista los respaldos del propietario, del más reciente al más antiguo.',
      inputSchema: { type: 'object', additionalProperties: false, properties: {} },
    },
    run: async (context, ownerId) => context.faberloomBackup.listBackups(ownerId),
  },
  {
    definition: {
      name: 'faberloom_backup_verify',
      description: 'Verifica la integridad de un respaldo recalculando sus digests.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['id'],
        properties: { id: { type: 'string' } },
      },
    },
    run: async (context, ownerId, args) => context.faberloomBackup.verifyBackup(ownerId, required(args, 'id')),
  },
  {
    definition: {
      name: 'faberloom_backup_restore',
      description: 'Restaura un respaldo íntegro en los dominios abiertos; dryRun cuenta sin escribir.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['id'],
        properties: { id: { type: 'string' }, dryRun: { type: 'boolean' } },
      },
    },
    run: async (context, ownerId, args) =>
      context.faberloomBackup.restoreBackup(ownerId, required(args, 'id'), { dryRun: boolean(args, 'dryRun') ?? false }),
  },
  {
    definition: {
      name: 'faberloom_migrations_list',
      description: 'Lista las migraciones de datos del producto y si el propietario ya las aplicó.',
      inputSchema: { type: 'object', additionalProperties: false, properties: {} },
    },
    run: async (context, ownerId) => context.faberloomBackup.listMigrations(ownerId),
  },
  {
    definition: {
      name: 'faberloom_migrations_run',
      description: 'Aplica las migraciones de datos pendientes del propietario; es idempotente.',
      inputSchema: { type: 'object', additionalProperties: false, properties: {} },
    },
    run: async (context, ownerId) => context.faberloomBackup.runMigrations(ownerId),
  },
  // ── Mirror ─────────────────────────────────────────────────────────
  {
    definition: {
      name: 'faberloom_mirror_export',
      description: 'Lee los datos de producto de este equipo como un documento de espejo versionado: agentes, espacios, rutinas, mesa, memoria, contexto, flujos, conexiones, concesiones y skills.',
      inputSchema: { type: 'object', additionalProperties: false, properties: {} },
    },
    run: async (context, _ownerId, _args, companyId) => {
      requireOwnerScoped(companyId)
      const local = await requireMirror(context).exportDocument()
      return { document: local.document, skipped: local.skipped }
    },
  },
  {
    definition: {
      name: 'faberloom_mirror_apply',
      description: 'Aplica un documento de espejo versionado sobre los datos de producto de este equipo: escribe o borra filas por (dominio, tabla, clave) y escribe los archivos de skills que traiga.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['document'],
        properties: {
          document: {
            type: 'object',
            description: 'Documento de espejo: {version, platform, domains, skills}. La version debe ser la que este build habla.',
          },
        },
      },
    },
    run: async (context, _ownerId, args, companyId) => {
      requireOwnerScoped(companyId)
      return requireMirror(context).importDocument(args['document'])
    },
  },
  // ── Connections ────────────────────────────────────────────────────
  {
    definition: {
      name: 'faberloom_connections',
      description: 'Lista las conexiones configuradas (IMAP, SMTP y respaldo); nunca devuelve secretos.',
      inputSchema: { type: 'object', additionalProperties: false, properties: {} },
    },
    run: async (context, ownerId) => context.faberloomConnections.list(ownerId),
  },
  {
    definition: {
      name: 'faberloom_connection_catalog',
      description: 'Lista los recursos exportables que este actor puede descubrir; no revela nombres internos, conteos ni metadatos fuera de alcance.',
      inputSchema: { type: 'object', additionalProperties: false, properties: {} },
    },
    run: async (context, ownerId, _args, companyId, spaceId) => context.faberloomConnections.catalog({
      ownerId,
      actorId: ownerId,
      companyId: companyId ?? '',
      audiences: ['owner'],
      ...spaceId === undefined ? {} : { spaceId },
    }),
  },
  {
    definition: {
      name: 'faberloom_connection_save',
      description: 'Crea o actualiza una conexión IMAP, SMTP o de respaldo.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['kind', 'label'],
        properties: {
          id: { type: 'string' },
          kind: { type: 'string', description: 'imap, smtp o backup.' },
          label: { type: 'string' },
          host: { type: 'string' },
          port: { type: 'number' },
          secure: { type: 'boolean' },
          starttls: { type: 'boolean', description: 'Sube a TLS tras el saludo (puerto 143 IMAP, 587 SMTP).' },
          primary: { type: 'boolean', description: 'Marca esta fila como la predeterminada de su tipo (buzón que lee el receptor, o servidor que envía).' },
          username: { type: 'string' },
          secret: { type: 'string' },
          destination: { type: 'string' },
          retentionDays: { type: 'number' },
        },
      },
    },
    run: async (context, ownerId, args) => {
      const kind = required(args, 'kind') as ConnectionKind
      const id = optional(args, 'id')
      const host = optional(args, 'host')
      const port = num(args, 'port')
      const secure = boolean(args, 'secure')
      const starttls = boolean(args, 'starttls')
      const primary = boolean(args, 'primary')
      const username = optional(args, 'username')
      const secret = optional(args, 'secret')
      const destination = optional(args, 'destination')
      const retentionDays = num(args, 'retentionDays')
      const connection = await context.faberloomConnections.save(ownerId, {
        kind,
        label: required(args, 'label'),
        ...id === undefined ? {} : { id },
        ...host === undefined ? {} : { host },
        ...port === undefined ? {} : { port },
        ...secure === undefined ? {} : { secure },
        ...starttls === undefined ? {} : { starttls },
        ...primary === undefined ? {} : { primary },
        ...username === undefined ? {} : { username },
        ...secret === undefined ? {} : { secret },
        ...destination === undefined ? {} : { destination },
        ...retentionDays === undefined ? {} : { retentionDays },
      })
      return connection
    },
  },
  {
    definition: {
      name: 'faberloom_connection_remove',
      description: 'Elimina una conexión del propietario.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['id'],
        properties: { id: { type: 'string' } },
      },
    },
    run: async (context, ownerId, args) => ({ removed: await context.faberloomConnections.remove(ownerId, required(args, 'id')) }),
  },
  {
    definition: {
      name: 'faberloom_connection_probe',
      description: 'Prueba una conexión y reporta el resultado real.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['id'],
        properties: { id: { type: 'string' } },
      },
    },
    run: async (context, ownerId, args) => context.faberloomConnections.probe(ownerId, required(args, 'id')),
  },
  // ── Routines and executions ────────────────────────────────────────
  {
    definition: {
      name: 'faberloom_routines',
      description: 'Lista las rutinas con su estado y su perfil cloud (cloudReady, requiresPc, note). Repite esa conclusi\u00f3n al usuario.',
      inputSchema: { type: 'object', additionalProperties: false, properties: {} },
    },
    run: async (context, ownerId) => (await context.faberloomRoutines.listRoutines(ownerId)).map(routine => ({
      id: String(routine.id),
      name: routine.name,
      status: routine.status,
      version: routine.version,
      triggers: routine.definition.triggers.map(trigger => ({ kind: trigger.kind, match: trigger.match })),
      steps: routine.definition.steps.length,
      expectedResult: routine.definition.expectedResult,
      cloud: classifyRoutine(routine.definition),
    })),
  },
  {
    definition: {
      name: 'faberloom_executions',
      description: 'Lista las ejecuciones recientes: rutina, estado, motivo, espera y plazo.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          routineId: { type: 'string', description: 'Filtra por rutina.' },
          limit: { type: 'integer', description: 'Máximo de filas (por defecto 20).' },
        },
      },
    },
    run: async (context, ownerId, args) => {
      const routineId = optional(args, 'routineId')
      const rows = await context.faberloomRoutines.listExecutions(
        routineId === undefined ? {} : { routineId: routineId as FaberLoomRoutineId },
      )
      const names = new Map((await context.faberloomRoutines.listRoutines(ownerId)).map(routine => [String(routine.id), routine.name]))
      return rows.slice(-limit(args)).map(execution => ({
        id: String(execution.id),
        routine: names.get(String(execution.routineId)) ?? String(execution.routineId),
        status: execution.status,
        waitingFor: execution.waitingFor,
        deadlineAt: execution.deadlineAt,
        reason: execution.reason,
        updatedAt: execution.updatedAt,
      }))
    },
  },
  {
    definition: {
      name: 'faberloom_routine_run',
      description: 'Inicia una rutina con una clave de idempotencia. Los pasos con efecto siguen exigiendo una concesión vigente.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['routineId', 'idempotencyKey'],
        properties: {
          routineId: { type: 'string', description: 'Rutina a iniciar.' },
          idempotencyKey: { type: 'string', description: 'Clave estable: repetirla no duplica el caso.' },
        },
      },
    },
    run: async (context, ownerId, args) => {
      const started = await context.faberloomRoutines.startExecution({
        routineId: required(args, 'routineId') as FaberLoomRoutineId,
        idempotencyKey: required(args, 'idempotencyKey'),
        channel: `mcp:${ownerId}`,
      })
      return {
        executionId: String(started.execution.id),
        status: started.execution.status,
        reason: started.execution.reason,
        deduped: started.deduped,
      }
    },
  },
  {
    definition: {
      name: 'faberloom_routine_pause',
      description: 'Pausa una rutina. La pausa detiene la admisión, el paso siguiente y la espera; no se reanuda sola.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['routineId'],
        properties: {
          routineId: { type: 'string', description: 'Rutina a pausar.' },
        },
      },
    },
    run: async (context, ownerId, args) => {
      const routine = await context.faberloomRoutines.pauseRoutine(ownerId, required(args, 'routineId') as FaberLoomRoutineId)
      return { routineId: String(routine.id), status: routine.status, version: routine.version }
    },
  },
  {
    definition: {
      name: 'faberloom_routine_resume',
      description: 'Reanuda una rutina pausada con la versión vista, la causa, la corrección y la identidad exacta del propietario.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['routineId', 'version', 'cause', 'correction'],
        properties: {
          routineId: { type: 'string', description: 'Rutina a reanudar.' },
          version: { type: 'number', description: 'Versión de la rutina que el llamador revisó.' },
          cause: { type: 'string', description: 'Qué causó la pausa (A14).' },
          correction: { type: 'string', description: 'Qué cambia para que pueda volver a correr (A15).' },
        },
      },
    },
    run: async (context, ownerId, args) => {
      const version = args['version']
      if (typeof version !== 'number') throw new Error('version is required')
      const routine = await context.faberloomRoutines.resumeRoutine(ownerId, required(args, 'routineId') as FaberLoomRoutineId, {
        version,
        cause: required(args, 'cause'),
        correction: required(args, 'correction'),
        authority: ownerId,
      })
      return { routineId: String(routine.id), status: routine.status, version: routine.version }
    },
  },
  // ── Learning (memoria) ─────────────────────────────────────────────
  {
    definition: {
      name: 'faberloom_teachings',
      description: 'Lista las enseñanzas versionadas del propietario con su alcance, estado y procedencia.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          task: { type: 'string', description: 'Filtra por tipo de tarea.' },
          spaceId: { type: 'string', description: 'Filtra por espacio.' },
          agentId: { type: 'string', description: 'Filtra por agente.' },
          status: { type: 'string', description: 'Filtra por estado (candidate, active, superseded, revoked).' },
        },
      },
    },
    run: async (context, ownerId, args) => {
      const task = optional(args, 'task')
      const spaceId = optional(args, 'spaceId')
      const agentId = optional(args, 'agentId')
      const status = optional(args, 'status')
      return (await context.faberloomMemory.listTeachings(ownerId, {
        ...task === undefined ? {} : { task },
        ...spaceId === undefined ? {} : { spaceId },
        ...agentId === undefined ? {} : { agentId },
      }))
        .filter(teaching => status === undefined || teaching.status === status)
        .map(teaching => ({
          id: String(teaching.id),
          text: teaching.text,
          scope: teaching.scope,
          spaceId: teaching.spaceId,
          agentId: teaching.agentId,
          task: teaching.task,
          status: teaching.status,
          version: teaching.version,
          source: teaching.source,
          uses: teaching.uses.length,
        }))
    },
  },
  {
    definition: {
      name: 'faberloom_teaching_record',
      description: 'Registra una propuesta de enseñanza o corrección. Una persona la aprueba aparte; la propuesta no influye por sí sola.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['text'],
        properties: {
          text: { type: 'string', description: 'La enseñanza.' },
          scope: { type: 'string', description: 'Alcance: case, space, agent, skill o global.' },
          spaceId: { type: 'string', description: 'Espacio al que aplica.' },
          agentId: { type: 'string', description: 'Agente al que aplica.' },
          task: { type: 'string', description: 'Tipo de tarea al que aplica.' },
          source: { type: 'string', description: 'De dónde viene (referencia de caso, documento, usuario).' },
        },
      },
    },
    run: async (context, ownerId, args) => {
      if (args['active'] === true) {
        throw new Error('faberloom: ACTIVATION_NOT_ALLOWED — an MCP call records proposals, never approvals')
      }
      const spaceId = optional(args, 'spaceId')
      const agentId = optional(args, 'agentId')
      const task = optional(args, 'task')
      const teaching = await context.faberloomMemory.createTeaching(ownerId, {
        scope: (optional(args, 'scope') ?? 'global') as TeachingScope,
        text: required(args, 'text'),
        source: optional(args, 'source') ?? 'cliente MCP',
        author: ownerId,
        ...spaceId === undefined ? {} : { spaceId },
        ...agentId === undefined ? {} : { agentId },
        ...task === undefined ? {} : { task },
      })
      return { id: String(teaching.id), status: teaching.status, version: teaching.version }
    },
  },
  {
    definition: {
      name: 'faberloom_teaching_edit',
      description: 'Edita una enseñanza produciendo una nueva versión y conservando la anterior.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'text', 'reason'],
        properties: {
          id: { type: 'string' },
          text: { type: 'string' },
          reason: { type: 'string' },
        },
      },
    },
    run: async (context, ownerId, args) => {
      const teaching = await context.faberloomMemory.editTeaching(ownerId, required(args, 'id') as FaberLoomTeachingId, {
        text: required(args, 'text'),
        reason: required(args, 'reason'),
        author: ownerId,
      })
      return { id: String(teaching.id), status: teaching.status, version: teaching.version }
    },
  },
  {
    definition: {
      name: 'faberloom_teaching_revoke',
      description: 'Revoca una enseñanza para que ninguna decisión posterior la recupere.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['id'],
        properties: { id: { type: 'string', description: 'Identificador de la enseñanza.' } },
      },
    },
    run: async (context, ownerId, args) => {
      const teaching = await context.faberloomMemory.revokeTeaching(ownerId, required(args, 'id') as FaberLoomTeachingId)
      return { id: String(teaching.id), status: teaching.status }
    },
  },
  // ── Skills ─────────────────────────────────────────────────────────
  {
    definition: {
      name: 'faberloom_skills',
      description: 'Lista las skills instaladas del propietario, con su nombre y origen.',
      inputSchema: { type: 'object', additionalProperties: false, properties: {} },
    },
    run: async context => view(context).skills(),
  },
  {
    definition: {
      name: 'faberloom_skill_save',
      description: 'Crea o edita una skill escribiendo su SKILL.md completo, con frontmatter YAML que incluya name y description.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['name', 'markdown'],
        properties: {
          name: { type: 'string', description: 'Nombre del bundle (letras, números, guiones).' },
          markdown: { type: 'string', description: 'Contenido completo de SKILL.md, empezando por frontmatter YAML con name y description.' },
        },
      },
    },
    run: async (context, _ownerId, args) => view(context).saveSkill(required(args, 'name'), required(args, 'markdown')),
  },
  {
    definition: {
      name: 'faberloom_skill_remove',
      description: 'Elimina una skill instalada por nombre.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['name'],
        properties: { name: { type: 'string' } },
      },
    },
    run: async (context, _ownerId, args) => view(context).removeSkill(required(args, 'name')),
  },
  // ── Memory (space-scoped facts) ────────────────────────────────────
  {
    definition: {
      name: 'faberloom_memory',
      description: 'Lista la memoria del módulo, opcionalmente resuelta para un espacio (propias más heredadas).',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        properties: { spaceId: { type: 'string', description: 'Espacio a resolver.' } },
      },
    },
    run: async (context, _ownerId, args) => view(context).spaceMemory(optional(args, 'spaceId')),
  },
  {
    definition: {
      name: 'faberloom_memory_remember',
      description: 'Guarda un hecho en la memoria del módulo, opcionalmente ligado a un espacio.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['text'],
        properties: {
          text: { type: 'string', description: 'El hecho a recordar.' },
          spaceId: { type: 'string', description: 'Espacio al que pertenece.' },
        },
      },
    },
    run: async (context, _ownerId, args) => view(context).remember(required(args, 'text'), optional(args, 'spaceId')),
  },
  {
    definition: {
      name: 'faberloom_memory_update',
      description: 'Edita el texto o la visibilidad de una entrada de memoria existente.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['id'],
        properties: {
          id: { type: 'string', description: 'Identificador de la entrada.' },
          text: { type: 'string', description: 'Texto de reemplazo.' },
          visibility: { type: 'string', enum: ['shared', 'private'], description: 'Quién puede verla.' },
        },
      },
    },
    run: async (context, _ownerId, args) => {
      const id = required(args, 'id')
      const text = optional(args, 'text')
      const visibility = optional(args, 'visibility')
      if (text === undefined && visibility === undefined) throw new Error('text or visibility is required')
      const service = view(context)
      if (text !== undefined) return await service.editSpaceMemory(id, text, visibility)
      return await service.setMemoryVisibility(id, visibility as string)
    },
  },
  {
    definition: {
      name: 'faberloom_memory_forget',
      description: 'Elimina una entrada de memoria del módulo.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['id'],
        properties: { id: { type: 'string' } },
      },
    },
    run: async (context, _ownerId, args) => view(context).deleteSpaceMemory(required(args, 'id')),
  },
  // ── Context ────────────────────────────────────────────────────────
  {
    definition: {
      name: 'faberloom_context',
      description: 'Lista las entradas de contexto del propietario con su espacio y versión.',
      inputSchema: { type: 'object', additionalProperties: false, properties: {} },
    },
    run: async context => view(context).contextEntries(),
  },
  {
    definition: {
      name: 'faberloom_context_create',
      description: 'Crea una entrada de contexto, opcionalmente dentro de un espacio.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['title', 'body'],
        properties: {
          title: { type: 'string' },
          body: { type: 'string' },
          spaceId: { type: 'string' },
        },
      },
    },
    run: async (context, _ownerId, args) => view(context).createContext(
      required(args, 'title'), required(args, 'body'), optional(args, 'spaceId'),
    ),
  },
  {
    definition: {
      name: 'faberloom_context_update',
      description: 'Edita una entrada de contexto produciendo una nueva versión.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'title', 'body'],
        properties: {
          id: { type: 'string' },
          title: { type: 'string' },
          body: { type: 'string' },
        },
      },
    },
    run: async (context, _ownerId, args) => view(context).updateContext(
      required(args, 'id'), required(args, 'title'), required(args, 'body'),
    ),
  },
  {
    definition: {
      name: 'faberloom_context_remove',
      description: 'Elimina una entrada de contexto.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['id'],
        properties: { id: { type: 'string' } },
      },
    },
    run: async (context, _ownerId, args) => view(context).removeContext(required(args, 'id')),
  },
  // ── Workflows ──────────────────────────────────────────────────────
  {
    definition: {
      name: 'faberloom_workflows',
      description: 'Lista los flujos de trabajo con su espacio, estado, nodos y `cloud`: si corren en el VPS con la PC apagada (`cloudReady`) o qué pasos necesitan la PC (`requiresPc`, `localSteps`, `note`). Repite esa conclusión al usuario.',
      inputSchema: { type: 'object', additionalProperties: false, properties: {} },
    },
    run: async context => view(context).workflowOverview(),
  },
  {
    definition: {
      name: 'faberloom_workflow_get',
      description: 'Lee un flujo con sus nodos, conexiones y versiones.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['id'],
        properties: { id: { type: 'string' } },
      },
    },
    run: async (context, _ownerId, args) => view(context).workflowDetail(required(args, 'id')),
  },
  {
    definition: {
      name: 'faberloom_workflow_create',
      description: 'Crea un flujo de trabajo vacío, opcionalmente en un espacio.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['name'],
        properties: {
          name: { type: 'string' },
          spaceId: { type: 'string' },
        },
      },
    },
    run: async (context, _ownerId, args) => view(context).createWorkflow(required(args, 'name'), optional(args, 'spaceId')),
  },
  {
    definition: {
      name: 'faberloom_workflow_update',
      description: 'Cambia nombre, visibilidad, estado o concurrencia de un flujo.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['id'],
        properties: {
          id: { type: 'string' },
          name: { type: 'string' },
          visibility: { type: 'string', description: 'personal, space o shared.' },
          status: { type: 'string', description: 'draft, active, paused o archived.' },
          maxConcurrency: { type: ['number', 'null'], description: 'Tope de ejecuciones simultáneas, o null.' },
        },
      },
    },
    run: async (context, _ownerId, args) => {
      const id = required(args, 'id')
      const name = optional(args, 'name')
      const visibility = optional(args, 'visibility')
      const status = optional(args, 'status')
      const maxConcurrency = args['maxConcurrency']
      if (name === undefined && visibility === undefined && status === undefined && maxConcurrency === undefined) {
        throw new Error('name, visibility, status or maxConcurrency is required')
      }
      const service = view(context)
      if (name !== undefined) await service.saveWorkflow(id, name)
      if (visibility !== undefined) await service.setWorkflowVisibility(id, visibility)
      if (status !== undefined) await service.setWorkflowStatus(id, status)
      if (maxConcurrency !== undefined) {
        if (maxConcurrency !== null && (typeof maxConcurrency !== 'number' || !Number.isSafeInteger(maxConcurrency) || maxConcurrency < 1)) {
          throw new Error('maxConcurrency must be a positive integer or null')
        }
        await service.setWorkflowConcurrency(id, maxConcurrency)
      }
      return await service.workflowDetail(id)
    },
  },
  {
    definition: {
      name: 'faberloom_workflow_delete',
      description: 'Elimina un flujo de trabajo.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['id'],
        properties: { id: { type: 'string' } },
      },
    },
    run: async (context, _ownerId, args) => view(context).deleteWorkflow(required(args, 'id')),
  },
  {
    definition: {
      name: 'faberloom_workflow_node_add',
      description: 'Añade un nodo a un flujo; configJson lleva la configuración del nodo.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'kind', 'title'],
        properties: {
          id: { type: 'string' },
          kind: { type: 'string', description: 'Tipo de nodo (agent, tool, condition, etc.).' },
          title: { type: 'string' },
          configJson: { type: 'string', description: 'Configuración JSON del nodo.' },
          nodeId: { type: 'string', description: 'Identificador del nodo, si se quiere fijar.' },
        },
      },
    },
    run: async (context, _ownerId, args) => view(context).addNode(
      required(args, 'id'), required(args, 'kind'), required(args, 'title'), optional(args, 'configJson') ?? '{}', optional(args, 'nodeId'),
    ),
  },
  {
    definition: {
      name: 'faberloom_workflow_node_update',
      description: 'Edita un nodo existente de un flujo.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'nodeId', 'title', 'kind'],
        properties: {
          id: { type: 'string' },
          nodeId: { type: 'string' },
          title: { type: 'string' },
          kind: { type: 'string' },
          configJson: { type: 'string' },
        },
      },
    },
    run: async (context, _ownerId, args) => view(context).updateNode(
      required(args, 'id'), required(args, 'nodeId'), required(args, 'title'), required(args, 'kind'), optional(args, 'configJson') ?? '{}',
    ),
  },
  {
    definition: {
      name: 'faberloom_workflow_node_remove',
      description: 'Elimina un nodo de un flujo.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'nodeId'],
        properties: { id: { type: 'string' }, nodeId: { type: 'string' } },
      },
    },
    run: async (context, _ownerId, args) => view(context).removeNode(required(args, 'id'), required(args, 'nodeId')),
  },
  {
    definition: {
      name: 'faberloom_workflow_connect',
      description: 'Conecta dos nodos de un flujo, con condición opcional.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'from', 'to'],
        properties: {
          id: { type: 'string' },
          from: { type: 'string' },
          to: { type: 'string' },
          condition: { type: 'string' },
        },
      },
    },
    run: async (context, _ownerId, args) => view(context).connect(
      required(args, 'id'), required(args, 'from'), required(args, 'to'), optional(args, 'condition'),
    ),
  },
  {
    definition: {
      name: 'faberloom_workflow_disconnect',
      description: 'Elimina una conexión de un flujo.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'edgeId'],
        properties: { id: { type: 'string' }, edgeId: { type: 'string' } },
      },
    },
    run: async (context, _ownerId, args) => view(context).disconnect(required(args, 'id'), required(args, 'edgeId')),
  },
  // ── Email ──────────────────────────────────────────────────────────
  {
    definition: {
      name: 'faberloom_email_inbox',
      description: 'Lista el buzón IMAP configurado, con remitente, asunto y fecha.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        properties: { limit: { type: 'integer', description: 'Máximo de filas (por defecto 20).' } },
      },
    },
    run: async (context, _ownerId, args) => (await view(context).emailInbox()).rows.slice(0, limit(args)),
  },
  {
    definition: {
      name: 'faberloom_email_read',
      description: 'Lee un correo por su UID IMAP: cuerpo, remitente, destinatarios y adjuntos.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['uid'],
        properties: { uid: { type: 'string', description: 'UID del mensaje en el buzón.' } },
      },
    },
    run: async (context, _ownerId, args) => view(context).emailRead(required(args, 'uid')),
  },
  {
    definition: {
      name: 'faberloom_space_from_email',
      description: 'Crea un espacio a partir de un correo, con su contenido y adjuntos.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['uid', 'name'],
        properties: {
          uid: { type: 'string', description: 'UID del mensaje.' },
          name: { type: 'string', description: 'Título del espacio.' },
          agentId: { type: 'string', description: 'Agente que atenderá el espacio.' },
          from: { type: 'string', description: 'Remitente esperado, para verificar el mensaje.' },
        },
      },
    },
    run: async (context, _ownerId, args) => view(context).spaceFromEmail(
      required(args, 'uid'), required(args, 'name'), optional(args, 'agentId'), optional(args, 'from'),
    ),
  },
  // ── MCP connections ────────────────────────────────────────────────
  {
    definition: {
      name: 'faberloom_mcp_servers',
      description: 'Lista las conexiones MCP guardadas y si están montadas.',
      inputSchema: { type: 'object', additionalProperties: false, properties: {} },
    },
    run: async context => view(context).mcpServers(),
  },
  {
    definition: {
      name: 'faberloom_mcp_server_save',
      description: 'Crea o edita una conexión MCP (stdio o streamable-http) y la monta si enabled es true.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['name', 'transport'],
        properties: {
          name: { type: 'string', description: 'Namespace local de la conexión.' },
          transport: { type: 'string', enum: ['stdio', 'streamable-http'] },
          command: { type: 'string', description: 'Ejecutable para stdio.' },
          args: { type: 'array', items: { type: 'string' } },
          cwd: { type: 'string' },
          url: { type: 'string', description: 'Endpoint HTTPS para streamable-http.' },
          env: { type: 'object', additionalProperties: { type: 'string' }, description: 'Variables secretas para stdio.' },
          headers: { type: 'object', additionalProperties: { type: 'string' }, description: 'Cabeceras secretas para streamable-http.' },
          enabled: { type: 'boolean' },
        },
      },
    },
    run: async (context, _ownerId, args) => view(context).saveMcpServer(mcpServerInput(args)),
  },
  {
    definition: {
      name: 'faberloom_mcp_server_remove',
      description: 'Elimina una conexión MCP por nombre.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['name'],
        properties: { name: { type: 'string' } },
      },
    },
    run: async (context, _ownerId, args) => view(context).removeMcpServer(required(args, 'name')),
  },
  {
    definition: {
      name: 'faberloom_mcp_server_probe',
      description: 'Prueba una conexión MCP candidata y devuelve sus tools o el fallo real.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['name', 'transport'],
        properties: {
          name: { type: 'string' },
          transport: { type: 'string', enum: ['stdio', 'streamable-http'] },
          command: { type: 'string' },
          args: { type: 'array', items: { type: 'string' } },
          cwd: { type: 'string' },
          url: { type: 'string' },
          env: { type: 'object', additionalProperties: { type: 'string' } },
          headers: { type: 'object', additionalProperties: { type: 'string' } },
        },
      },
    },
    run: async (context, _ownerId, args) => view(context).probeMcpServer(mcpServerInput(args)),
  },
  // ── Workspaces and chat sessions ───────────────────────────────────
  {
    definition: {
      name: 'faberloom_workspaces',
      description: 'Lista los workspaces registrados con su ruta, título y número de sesiones.',
      inputSchema: { type: 'object', additionalProperties: false, properties: {} },
    },
    run: context => Promise.resolve(workspaces(context).list().map(workspace => ({
      id: workspace.id,
      path: workspace.path,
      title: workspace.title,
      sessions: workspace.sessionIds.length,
    }))),
  },
  {
    definition: {
      name: 'faberloom_workspace_create',
      description: 'Registra una carpeta existente como workspace.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['path'],
        properties: {
          path: { type: 'string', description: 'Ruta absoluta de una carpeta existente.' },
          title: { type: 'string', description: 'Título visible; por defecto el nombre de la carpeta.' },
        },
      },
    },
    run: async (context, _ownerId, args) => {
      const workspace = await workspaces(context).create(required(args, 'path'), optional(args, 'title'))
      return { id: workspace.id, path: workspace.path, title: workspace.title }
    },
  },
  {
    definition: {
      name: 'faberloom_sessions',
      description: 'Lista las sesiones de chat, opcionalmente las de un workspace.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          workspaceId: { type: 'string', description: 'Filtra por workspace.' },
          limit: { type: 'integer', description: 'Máximo de filas (por defecto 20).' },
        },
      },
    },
    run: async (context, _ownerId, args) => {
      const workspaceId = optional(args, 'workspaceId')
      const workspace = workspaceId === undefined
        ? undefined
        : workspaces(context).list().find(entry => entry.id === workspaceId)
      if (workspaceId !== undefined && workspace === undefined) throw new Error(`workspace ${workspaceId} not found`)
      const listed = await sessions(context).list({}, new AbortController().signal)
      return listed.items
        .filter(item => workspace === undefined || item.cwd === workspace.path)
        .slice(0, limit(args))
        .map(item => ({
          id: item.sessionId,
          cwd: item.cwd ?? null,
          running: item.running,
          blank: item.blank,
          updatedAt: item.updatedAt,
        }))
    },
  },
  {
    definition: {
      name: 'faberloom_session_create',
      description: 'Crea una sesión de chat en un workspace o en una carpeta, con un preset de agente opcional.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          workspaceId: { type: 'string', description: 'Workspace donde abrir la sesión.' },
          cwd: { type: 'string', description: 'Carpeta de trabajo, cuando no se usa un workspace.' },
          agentPreset: { type: 'string', description: 'Preset de agente para la sesión.' },
        },
      },
    },
    run: async (context, ownerId, args, companyId, spaceId) => {
      let workspaceId = optional(args, 'workspaceId')
      const cwd = optional(args, 'cwd')
      const agentPreset = optional(args, 'agentPreset')
      if (spaceId !== undefined) {
        const workspace = await scopedWorkspace(context, ownerId, companyId, spaceId)
        if (workspaceId !== undefined && workspaceId !== workspace.id) {
          throw new Error('the token is scoped to another Space')
        }
        if (cwd !== undefined && !isInside(cwd, workspace.path)) {
          throw new Error('the token is scoped to another Space')
        }
        workspaceId = workspace.id
      }
      if (workspaceId !== undefined && workspaces(context).list().every(entry => entry.id !== workspaceId)) {
        throw new Error(`workspace ${workspaceId} not found`)
      }
      const created = await sessions(context).create({
        ...workspaceId === undefined ? {} : { workspaceId },
        ...cwd === undefined ? {} : { cwd },
        ...agentPreset === undefined ? {} : { agentPreset },
      })
      return { sessionId: created.sessionId, workspaceId: workspaceId ?? null, cwd: cwd ?? null }
    },
  },
  {
    definition: {
      name: 'faberloom_session_send',
      description: 'Envía un mensaje a una sesión de chat y confirma que el agente lo aceptó.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['sessionId', 'text'],
        properties: {
          sessionId: { type: 'string' },
          text: { type: 'string' },
          mode: { type: 'string', enum: ['queue', 'steer'], description: 'Encolar o corregir el turno en curso.' },
        },
      },
    },
    run: async (context, ownerId, args, companyId, spaceId) => {
      const sessionId = required(args, 'sessionId')
      if (spaceId !== undefined) {
        const workspace = await scopedWorkspace(context, ownerId, companyId, spaceId)
        const listed = await sessions(context).list({}, new AbortController().signal)
        const target = listed.items.find(item => item.sessionId === sessionId)
        if (target === undefined || target.cwd === undefined || !isInside(target.cwd, workspace.path)) {
          throw new Error('the token is scoped to another Space')
        }
      }
      const mode = optional(args, 'mode') === 'steer' ? 'steer' : 'queue'
      const accepted = await sessions(context).prompt({
        requestId: randomUUID(),
        sessionId,
        mode,
        content: [{ type: 'text', text: required(args, 'text') }],
      }, new AbortController().signal)
      return { accepted: accepted.accepted, sessionId, mode }
    },
  },
  // ── Routines (full CRUD) ───────────────────────────────────────────
  {
    definition: {
      name: 'faberloom_routine_get',
      description: 'Lee una rutina con su definición, pasos, disparadores y ejecuciones recientes.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['id'],
        properties: { id: { type: 'string' } },
      },
    },
    run: async (context, _ownerId, args) => view(context).routineDetail(required(args, 'id')),
  },
  {
    definition: {
      name: 'faberloom_routine_create',
      description: 'Crea una rutina y la deja activa. Despu?s consulta faberloom_routine_get o faberloom_routines para leer su `cloud` y decir al usuario si corre en el VPS o necesita la PC.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['name', 'intent'],
        properties: {
          name: { type: 'string' },
          intent: { type: 'string', description: 'Qué debe lograr la rutina.' },
          spaceId: { type: 'string' },
        },
      },
    },
    run: async (context, _ownerId, args) => view(context).createRoutine(
      required(args, 'name'), required(args, 'intent'), optional(args, 'spaceId'), true,
    ),
  },
  {
    definition: {
      name: 'faberloom_routine_update',
      description: 'Edita una rutina con los campos de RoutineSaveInput (name, intent, triggers, steps, permisos, etc.).',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'input'],
        properties: {
          id: { type: 'string' },
          input: { type: 'object', description: 'Campos editables de la rutina.' },
        },
      },
    },
    run: async (context, _ownerId, args) => {
      const input = jsonObject(args, 'input')
      if (Object.keys(input).length === 0) throw new Error('input must name at least one editable field')
      return await view(context).saveRoutine(required(args, 'id'), input)
    },
  },
  {
    definition: {
      name: 'faberloom_routine_remove',
      description: 'Elimina una rutina; sus ejecuciones quedan como historial.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['id'],
        properties: { id: { type: 'string' } },
      },
    },
    run: async (context, _ownerId, args) => view(context).removeRoutine(required(args, 'id')),
  },
  {
    definition: {
      name: 'faberloom_routine_active',
      description: 'Activa o pausa una rutina.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'active'],
        properties: { id: { type: 'string' }, active: { type: 'boolean' } },
      },
    },
    run: async (context, _ownerId, args) => {
      const active = boolean(args, 'active')
      if (active === undefined) throw new Error('active is required')
      return await view(context).setRoutineActive(required(args, 'id'), active)
    },
  },
  {
    definition: {
      name: 'faberloom_routine_visibility',
      description: 'Cambia la visibilidad de una rutina (personal, space o shared).',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'visibility'],
        properties: { id: { type: 'string' }, visibility: { type: 'string' } },
      },
    },
    run: async (context, _ownerId, args) => view(context).setRoutineVisibility(required(args, 'id'), required(args, 'visibility')),
  },
  // ── Agents (definitive removal) ────────────────────────────────────
  {
    definition: {
      name: 'faberloom_agent_purge',
      description: 'Elimina definitivamente un agente y sus referencias; no se puede deshacer.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['id'],
        properties: { id: { type: 'string' } },
      },
    },
    run: async (context, _ownerId, args) => view(context).purgeAgent(required(args, 'id')),
  },
]

/** The product-side host a transport serves MCP calls from. */
export class FaberLoomToolHost implements ToolHost {
  /**
   * @param context - context carrying the owner's product services.
   * @param ownerId - the identity every call acts as.
   * @param scopes - tool names this client may use, or null for the full surface.
   * @param companyId - tenant the token confines this call to, when any.
   * @param spaceId - Space the token confines this call to, when any.
   * @param publication - local publication root and the revision this connection fixed, when any.
   */
  constructor(
    private readonly context: Context,
    private readonly ownerId: string,
    private readonly scopes: readonly string[] | null = null,
    private readonly companyId?: string,
    private readonly spaceId?: string,
    private readonly publication?: PublicationScope,
  ) {}

  /** @returns the advertised tools the client's scopes allow. */
  tools(): readonly McpToolDefinition[] {
    return CATALOGUE
      .filter(entry => this.offered(entry))
      .filter(entry => this.scopes === null || this.scopes.includes(entry.definition.name))
      .map(entry => entry.definition)
  }

  /** Whether this composition advertises one entry. The batch is absent while D-11 keeps it out of the pilot. */
  private offered(entry: CatalogueEntry): boolean {
    if (entry.definition.name === PUBLICATION_READ_TOOL
      || entry.definition.name === PUBLICATION_PUBLISH_TOOL
      || entry.definition.name === SPACES_PROPOSE_CHILDREN_TOOL) {
      const store = this.context.get('faberloomPublication') as PublicationPort | undefined
      if (entry.definition.name === PUBLICATION_PUBLISH_TOOL || entry.definition.name === SPACES_PROPOSE_CHILDREN_TOOL) {
        return store?.readiness().available === true
      }
      return (this.publication?.repo ?? '').length > 0 || store?.readiness().available === true
    }
    return entry.definition.name !== 'faberloom_board_approve_bulk'
      || this.context.faberloomBoard.bulkApprovalOffered()
  }

  /**
   * Agent mutations a Space-scoped token may apply only inside its own Space.
   * A token without a Space scope is the owner's and keeps the full surface.
   */
  private static readonly AGENT_MUTATIONS: ReadonlySet<string> = new Set([
    'faberloom_agent_create', 'faberloom_agent_update', 'faberloom_agent_policy',
    'faberloom_agent_duplicate', 'faberloom_agent_deactivate', 'faberloom_agent_purge',
  ])

  /**
   * Keep a Space-scoped token inside its Space for agent mutations. Creating or
   * duplicating an agent is forced into the token's Space; mutating one outside
   * it is denied.
   * @param name - tool being called.
   * @param args - caller arguments; a create or duplicate is narrowed in place.
   */
  private async guardAgentScope(name: string, args: Record<string, unknown>): Promise<void> {
    if (this.spaceId === undefined || !FaberLoomToolHost.AGENT_MUTATIONS.has(name)) return
    const authorityKeys = ['tools', 'webAccess', 'mwtMcp', 'sicopMcp', 'subagents', 'policy', 'primary', 'exclusive', 'fallbacks', 'escalation', 'budget']
    if (name === 'faberloom_agent_duplicate') {
      throw new Error('a Space-scoped token cannot duplicate an agent with its credentials')
    }
    if (name !== 'faberloom_agent_deactivate' && name !== 'faberloom_agent_purge'
      && authorityKeys.some(key => args[key] !== undefined)) {
      throw new Error('a Space-scoped token cannot change agent authority')
    }
    if (name === 'faberloom_agent_create') {
      if (args['spaceId'] !== undefined && args['spaceId'] !== this.spaceId) {
        throw new Error('the token is scoped to another Space')
      }
      args['spaceId'] = this.spaceId
      return
    }
    const id = args['id']
    if (typeof id !== 'string') return
    const fleet = (this.context as unknown as {
      faberloomAgents: { getAgent(id: string): Promise<{ readonly spaceId?: string }> }
    }).faberloomAgents
    const agent = await fleet.getAgent(id)
    if (agent.spaceId !== this.spaceId) throw new Error('the token is scoped to another Space')
  }

  /**
   * Run one tool.
   * @param name - tool name.
   * @param args - the caller's arguments.
   * @returns the MCP result.
   */
  async call(name: string, args: Record<string, unknown>): Promise<ToolResult> {
    if (this.scopes !== null && !this.scopes.includes(name)) {
      throw new Error(`the token in use is not scoped for ${name}`)
    }
    await this.guardAgentScope(name, args)
    const entry = CATALOGUE.find(candidate => candidate.definition.name === name)
    if (entry === undefined || !this.offered(entry)) throw new Error(`unknown tool: ${name}`)
    return value(await entry.run(this.context, this.ownerId, args, this.companyId, this.spaceId, this.publication))
  }
}

/**
 * List the tool names a token may be scoped to.
 * @returns the catalogue's tool names, in order.
 */
export function toolNames(): readonly string[] {
  return CATALOGUE.map(entry => entry.definition.name)
}
