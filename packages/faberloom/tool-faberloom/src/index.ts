/**
 * Model-facing product tools over the native product services. The gateway
 * injects the authenticated user as `ownerId` in this plugin's config; every
 * call acts as that identity. The tool set grows with the domain slices.
 * @module @deepseek-ai/dsh-tool-faberloom
 */

import { existsSync, lstatSync, mkdirSync, writeFileSync } from 'node:fs'
import { basename, isAbsolute, join, resolve, sep } from 'node:path'
import type { Context } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import { defineTool } from '@deepseek-ai/dsh-tools'
import { downloadMailLink, safeDownloadName, writeUniqueFile } from './download.ts'
import { mailMcpFallback } from './mail-mcp.ts'
import { registerWorkflowTools } from './workflows.ts'
import { registerContextTools } from './context.ts'
import { registerWorkspaceTools } from './workspace.ts'
import { registerEmailDraftTools, mcpMessageArgs, mcpMessageAttachments, mcpMessageText, mcpOriginInvalid, mcpRegistry, parseMcpOrigin } from './drafts.ts'
import { registerMcpTools } from './mcp.ts'
import { planeStartFields, resolveCallerBinding, toolSourcesOf } from './plane.ts'
// Type-only: resolves the ctx.faberloomSpaces declaration used through ctx.get.
import type { FaberLoomSpaceId, FaberLoomSpaces, SpaceActor, SpaceContext, SpaceReference, SpaceSource } from '@deepseek-ai/dsh-faberloom-spaces'
// Type-only: resolves ctx.faberloomView so a created space materializes its folder.
import type {} from '@deepseek-ai/dsh-faberloom-view'
// Type-only: the agents service, read through ctx.get like the spaces service.
import { subagentGranted } from '@deepseek-ai/dsh-faberloom-agents'
import type { FaberLoomAgent, FaberLoomAgentId, FaberLoomAgents, FaberLoomModelId, PolicyPatch } from '@deepseek-ai/dsh-faberloom-agents'
// Type-only: resolves the ctx.faberloomAgentPlane declaration used through ctx.get.
import type {} from '@deepseek-ai/dsh-faberloom-agent-plane'
// Type-only: resolves the ctx.faberloomAgentRuntime declaration used through ctx.get.
import type {} from '@deepseek-ai/dsh-faberloom-agent-runtime'
// Type-only: the durable session id a continuable follow-up targets.
import type { SessionId } from '@deepseek-ai/dsh-session'
// Type-only: resolves the ctx.subagents declaration and the start-request type.
import type { SubagentStartRequest } from '@deepseek-ai/dsh-subagent'
// Type-only: the product memory service and its teaching vocabulary, read through ctx.get.
import type { FaberLoomMemory, FaberLoomTeaching, FaberLoomTeachingId, TeachingScope } from '@deepseek-ai/dsh-faberloom-learning'
// Type-only: the board service and its vocabulary, read through ctx.get.
import type { BoardStatus, FaberLoomBoard, FaberLoomBoardItemId } from '@deepseek-ai/dsh-faberloom-board'
import type {} from '@deepseek-ai/dsh-faberloom-access'
// Type-only: the incoming mail receiver used by the mailbox tools.
import type { FaberLoomInbound } from '@deepseek-ai/dsh-faberloom-inbound'
import { convertAttachments, resolveAnyDocBin, resolveOcrMode, type AttachmentSkipReason, type DocumentIngestOptions, type OcrMode } from '@deepseek-ai/dsh-faberloom-inbound'
// Type-only: the subprocess provider that runs the optional document converter.
import type {} from '@deepseek-ai/dsh-subprocess'
// Type-only: the system prompt registry, read through ctx.get like the product services.
import type {} from '@deepseek-ai/dsh-system-prompt'
// Type-only: the routines service and its vocabulary, also read through ctx.get.
import type {
  ExecutionStatus,
  FaberLoomExecutionId,
  FaberLoomRoutineId,
  FaberLoomRoutines,
  IngestEvent,
  RoutineDefinition,
  RoutineDefinitionInput,
  RoutineInput,
} from '@deepseek-ai/dsh-faberloom-routines'
import { classifyRoutine } from '@deepseek-ai/dsh-faberloom-routines'
// Type-only: the workspace view that owns the skill-install operation, read through ctx.get.
import type { FaberLoomViewService } from '@deepseek-ai/dsh-faberloom-view'
// The session composition that resolves this session's readable Space subtree.
import { renderSpaceNode, type FaberLoomSessionAgent, type SpaceScopeNode } from '@deepseek-ai/dsh-faberloom-session-agent'
// Type-only: resolves the ctx.approval declaration used by the read grant.
import type {} from '@deepseek-ai/dsh-user-approval'
// Type-only: resolves the standing sandbox mode a fully trusted session runs under.
import type {} from '@deepseek-ai/dsh-sandbox-policy'

export const name = 'tool-faberloom'
// `faberloomSpaces` is read through `ctx.get` when a call runs, not injected:
// the tool schemas must register even where the space service is not mounted
// (schema harvesters and compositions without the product modules).
export const inject = ['tools']

/** Deployment-supplied identity: the authenticated user this process acts for. */
export interface Config {
  /** The gateway injects the logged-in user's email here, per dsh process. */
  ownerId?: string
  /** The console role from the login response. */
  role?: string
  /** The user's single company id, when they have exactly one. */
  companyId?: string
  /** Every company the user belongs to (console `legal_entity_ids`); the tenant router queries them. */
  companyIds?: string[]
  /** Whether the console role is read-only. */
  readOnly?: boolean
  /** Internal MWT MCP URL, injected by the gateway so tools can validate sources. */
  mcpUrl?: string
  /** Shared gateway key for the internal MWT MCP, injected by the gateway. */
  mcpGatewayKey?: string
  /** Whether an attached document is converted to Markdown for `faberloom_mail_read`. */
  anydoc?: boolean
  /**
   * How attachments without a text layer are read: `off` skips them, `local`
   * runs Tesseract in this deployment, `hosted` leaves PDFs to Firecrawl Parse.
   * This is `FABERLOOM_OCR`; `anydocOcr` still names the same modes for the
   * gateway that forwards only that variable.
   */
  ocr?: OcrMode
  /** How the converter treats a scanned PDF: `reject` skips it, `hosted` sends it to Firecrawl Parse. */
  anydocOcr?: string
  /** Firecrawl API key for `hosted` OCR; empty defers to the converter's environment. */
  anydocApiKey?: string
  /** Subagent provider the space consultation delegates through; defaults to `spawn`. */
  askProvider?: string
  /** Register the space-memory and teaching tools; opt-in, because they add request schema. */
  memoryTools?: boolean
  /** Register the Work Flow graph tools; opt-in, because they add request schema. */
  workflowTools?: boolean
  /** Register the Context tools; opt-in, because they add request schema. */
  contextTools?: boolean
}

/** Schemastery configuration for the product tools. */
export const Config: z<Config> = z.object({
  ownerId: z.string(),
  role: z.string(),
  companyId: z.string(),
  companyIds: z.array(z.string()).default([]),
  readOnly: z.boolean(),
  mcpUrl: z.string(),
  mcpGatewayKey: z.string(),
  anydoc: z.boolean().default(false),
  ocr: z.union(['off', 'local', 'hosted']).default('off'),
  anydocOcr: z.string().default('reject'),
  anydocApiKey: z.string().default(''),
  askProvider: z.string().default('spawn'),
  memoryTools: z.boolean().default(false),
  workflowTools: z.boolean().default(false),
  contextTools: z.boolean().default(false),
})

/** Resolve the mounted board service at call time, or fail loud. */
function board(ctx: Context): FaberLoomBoard {
  const service = ctx.get('faberloomBoard')
  if (service === undefined) throw new Error('faberloom: the board service is not mounted')
  return service
}

/** Resolve the mounted routines service at call time, or fail loud. */
function routines(ctx: Context): FaberLoomRoutines {
  const service = ctx.get('faberloomRoutines')
  if (service === undefined) throw new Error('faberloom: the routines service is not mounted')
  return service
}

/** Build the routine create/update input the two routines tools share. */
function routineInputFromArgs(args: {
  readonly name: string
  readonly definition: unknown
  readonly spaceId?: string
}): RoutineInput {
  return {
    name: args.name,
    definition: args.definition as RoutineDefinitionInput,
    ...args.spaceId === undefined || args.spaceId.length === 0 ? {} : { spaceId: args.spaceId },
  }
}

/** Resolve the mounted agents service at call time, or fail loud. */
/** Classify a routine and turn its readonly lists into tool-output arrays. */
function routineCloud(definition: RoutineDefinition): {
  scope: string
  cloudReady: boolean
  requiresPc: boolean
  localSteps: string[]
  reasons: string[]
  note: string
} {
  const profile = classifyRoutine(definition)
  return {
    scope: profile.scope,
    cloudReady: profile.cloudReady,
    requiresPc: profile.requiresPc,
    localSteps: [...profile.localSteps],
    reasons: [...profile.reasons],
    note: profile.note,
  }
}

/** Resolve the mounted agents service at call time, or fail loud. */
function agents(ctx: Context): FaberLoomAgents {
  const service = ctx.get('faberloomAgents')
  if (service === undefined) throw new Error('faberloom: the agents service is not mounted')
  return service
}

/** Resolve the mounted inbound receiver at call time, or fail loud. */
function inbound(ctx: Context): FaberLoomInbound {
  const service = ctx.get('faberloomInbound')
  if (service === undefined) throw new Error('faberloom: the inbound receiver is not mounted')
  return service
}

/**
 * The document converter's options when this deployment enabled ingestion.
 * Absent when the feature is off, the subprocess provider is missing, or the
 * converter is not installed; the caller then returns the message without
 * extracted documents instead of failing.
 * @param ctx - the host context.
 * @param config - this plugin's deployment configuration.
 * @returns the conversion options, or undefined when ingestion is unavailable.
 */
function mailDocuments(ctx: Context, config: Config): DocumentIngestOptions | undefined {
  if (config.anydoc !== true) return undefined
  const runtime = ctx.get('subprocess')
  const bin = resolveAnyDocBin()
  if (runtime === undefined || bin === undefined) return undefined
  return { runtime, bin, ocr: resolveOcrMode(config.ocr, config.anydocOcr), apiKey: config.anydocApiKey ?? '' }
}

/** The model-facing reason one attachment carries no converted text. */
function skipNote(reason: AttachmentSkipReason): string {
  switch (reason) {
    case 'unsupported': return 'formato no soportado para conversión'
    case 'oversized': return 'supera el límite de tamaño para conversión'
    case 'timeout': return 'la conversión superó el tiempo límite'
    case 'failed': return 'la conversión falló'
    case 'empty': return 'la conversión no extrajo texto'
    case 'converter-missing': return 'la conversión no está configurada'
    case 'ocr-disabled': return 'es una imagen y el OCR no está activo en este despliegue'
    case 'ocr-failed': return 'el OCR no pudo leer la imagen'
    default: return 'la conversión no está configurada'
  }
}

/** Build a model-policy patch from the flat tool parameters, when any is present. */
function policyFromArgs(args: {
  primary?: string
  exclusive?: boolean
  fallbacks?: readonly string[]
  escalationAuthorized?: readonly string[]
  escalationConditions?: readonly string[]
  escalationMode?: string
  budgetPerExecution?: number
  budgetCurrency?: string
  budgetMaxAttempts?: number
  budgetMaxEscalations?: number
}): PolicyPatch | undefined {
  const patch: {
    primary?: FaberLoomModelId | null
    exclusive?: boolean
    fallbacks?: readonly FaberLoomModelId[]
    escalation?: { authorized: readonly FaberLoomModelId[]; conditions: readonly string[]; mode: 'auto' | 'manual' }
    budget?: { perExecution: number; currency: string; maxAttempts: number; maxEscalations: number }
  } = {}
  let present = false
  if (args.primary !== undefined) { patch.primary = args.primary === '' ? null : args.primary as FaberLoomModelId; present = true }
  if (args.exclusive !== undefined) { patch.exclusive = args.exclusive; present = true }
  if (args.fallbacks !== undefined) { patch.fallbacks = args.fallbacks as readonly FaberLoomModelId[]; present = true }
  if (args.escalationAuthorized !== undefined || args.escalationConditions !== undefined || args.escalationMode !== undefined) {
    patch.escalation = {
      authorized: (args.escalationAuthorized ?? []) as readonly FaberLoomModelId[],
      conditions: args.escalationConditions ?? [],
      mode: args.escalationMode === 'auto' ? 'auto' : 'manual',
    }
    present = true
  }
  if (args.budgetPerExecution !== undefined) {
    patch.budget = {
      perExecution: args.budgetPerExecution,
      currency: args.budgetCurrency ?? 'USD',
      maxAttempts: args.budgetMaxAttempts ?? 3,
      maxEscalations: args.budgetMaxEscalations ?? 1,
    }
    present = true
  }
  return present ? patch : undefined
}

/** The flat policy parameters shared by agent create and update. */
/** Download URLs worth surfacing from a mail body; stops at quotes, brackets, or whitespace. */
const DOWNLOAD_LINK = /https?:\/\/[^\s"'<>)\]]+/gi

const POLICY_PARAMS = {  primary: { type: 'string' as const, description: 'Primary model id; empty string clears it.' },
  exclusive: { type: 'boolean' as const, description: 'Use this model exclusively: never substitute.' },
  fallbacks: { type: 'array' as const, description: 'Ordered fallback model ids.', items: { type: 'string' as const } },
  escalationAuthorized: { type: 'array' as const, description: 'Model ids authorized for escalation.', items: { type: 'string' as const } },
  escalationConditions: { type: 'array' as const, description: 'Conditions that justify escalating.', items: { type: 'string' as const } },
  escalationMode: { type: 'string' as const, enum: ['auto', 'manual'], description: 'auto proceeds within limits; manual asks first.' },
  budgetPerExecution: { type: 'number' as const, description: 'Maximum estimated cost for the whole execution.' },
  budgetCurrency: { type: 'string' as const, description: 'Budget currency.' },
  budgetMaxAttempts: { type: 'integer' as const, description: 'Maximum provider attempts.' },
  budgetMaxEscalations: { type: 'integer' as const, description: 'Maximum escalations.' },
}

/** Resolve the mounted spaces service at call time, or fail loud. */
function spaces(ctx: Context): FaberLoomSpaces {
  const service = ctx.get('faberloomSpaces')
  if (service === undefined) throw new Error('faberloom: the spaces service is not mounted')
  return service
}

/** Resolve the mounted memory service at call time, or fail loud. */
function memory(ctx: Context): FaberLoomMemory {
  const service = ctx.get('faberloomMemory')
  if (service === undefined) throw new Error('faberloom: the memory service is not mounted')
  return service
}

/** Resolve the mounted workspace view at call time, or fail loud. */
function view(ctx: Context): FaberLoomViewService {
  const service = ctx.get('faberloomView')
  if (service === undefined) throw new Error('faberloom: the workspace view service is not mounted')
  return service
}

/** Resolve the mounted session composition at call time, or fail loud. */
function sessionAgent(ctx: Context): FaberLoomSessionAgent {
  const service = ctx.get('faberloomSessionAgent')
  if (service === undefined) throw new Error('faberloom: the session agent service is not mounted')
  return service
}

/** Flatten one Space subtree into the rows a read-scope tool returns. */
function flattenScope(nodes: readonly SpaceScopeNode[], granted: boolean): {
  id: string
  title: string
  parentId: string
  path: string
  current: boolean
  granted: boolean
}[] {
  const rows: {
    id: string
    title: string
    parentId: string
    path: string
    current: boolean
    granted: boolean
  }[] = []
  const walk = (node: SpaceScopeNode): void => {
    rows.push({
      id: node.id,
      title: node.title,
      parentId: node.parentId ?? '',
      path: node.path,
      current: node.current,
      granted,
    })
    for (const child of node.children) walk(child)
  }
  for (const node of nodes) walk(node)
  return rows
}

/** Build the acting identity from the injected config, or fail loud. */
function actor(config: Config): SpaceActor {
  const ownerId = config.ownerId
  if (ownerId === undefined || ownerId.length === 0) {
    throw new Error('faberloom: no authenticated identity (the gateway must inject tool-faberloom ownerId)')
  }
  const companyId = config.companyId
  return {
    id: ownerId,
    role: config.role ?? 'client_b2b',
    companyId: companyId === undefined || companyId.length === 0 ? undefined : companyId,
    readOnly: config.readOnly === true,
  }
}

/** Facts needed to query MWT.ONE as the acting identity. */
interface McpFacts {
  readonly url: string
  readonly gatewayKey: string
  readonly email: string
  readonly role: string
  readonly companyId: string | undefined
  /** Every company the identity belongs to; the tenant router may address each one. */
  readonly companyIds: readonly string[]
}

/** Build the MCP connection facts, or fail loud when the gateway did not inject them. */
function mcpFacts(config: Config, identity: SpaceActor): McpFacts {
  const url = config.mcpUrl
  const gatewayKey = config.mcpGatewayKey
  if (url === undefined || url.length === 0 || gatewayKey === undefined || gatewayKey.length === 0) {
    throw new Error('faberloom: MWT connection facts are not injected; cannot validate commercial sources')
  }
  return { url, gatewayKey, email: identity.id, role: identity.role, companyId: identity.companyId, companyIds: config.companyIds ?? [] }
}

/** One JSON-RPC tools/call against the MWT MCP as the acting identity. */
async function mcpCall(facts: McpFacts, name: string, args: Record<string, unknown>): Promise<unknown> {
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    accept: 'application/json, text/event-stream',
    'X-Forwarded-User-Email': facts.email,
    'X-MWT-Gateway-Key': facts.gatewayKey,
    Authorization: 'Bearer dsh-gateway',
  }
  if (facts.companyId !== undefined) headers['X-MWT-Client-ID'] = facts.companyId
  const post = async (body: unknown, sessionId?: string) => {
    const response = await fetch(facts.url, {
      method: 'POST',
      headers: sessionId === undefined ? headers : { ...headers, 'mcp-session-id': sessionId },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(20000),
    })
    const sid = response.headers.get('mcp-session-id') ?? sessionId
    const text = await response.text()
    let json: unknown
    try {
      if (text.trim().startsWith('{')) json = JSON.parse(text)
      else {
        const dataLine = text.split('\n').find(line => line.startsWith('data:'))
        json = dataLine === undefined ? undefined : JSON.parse(dataLine.slice(5).trim())
      }
    } catch {
      json = undefined
    }
    return { sid, json }
  }
  const init = await post({
    jsonrpc: '2.0',
    id: 1,
    method: 'initialize',
    params: { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'faberloom', version: '1' } },
  })
  await post({ jsonrpc: '2.0', method: 'notifications/initialized' }, init.sid)
  const call = await post({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name, arguments: args } }, init.sid)
  const content = (call.json as { result?: { content?: { type?: string; text?: string }[] } } | undefined)?.result?.content
  const textPart = Array.isArray(content) ? content.find(part => part.type === 'text') : undefined
  if (textPart?.text === undefined) return call.json
  try {
    return JSON.parse(textPart.text)
  } catch {
    return textPart.text
  }
}

/**
 * Resolve the tenant one call should address. An omitted company keeps the
 * session's active one; an explicit one must belong to the identity — the
 * router never lets a call leave the user's own `legal_entity_ids`.
 * @param facts - the identity's MCP connection facts.
 * @param company - the requested company id, or undefined for the active one.
 * @returns the tenant to send as `X-MWT-Client-ID`, or undefined for tenantless.
 */
function tenant(facts: McpFacts, company: string | undefined): string | undefined {
  if (company === undefined || company.trim().length === 0) return facts.companyId
  const wanted = company.trim().toLowerCase()
  const match = facts.companyIds.find(id => id.toLowerCase() === wanted)
  if (match === undefined) {
    throw new Error(`faberloom: ${company} no es una empresa de este usuario; las suyas: ${facts.companyIds.join(', ') || '(ninguna)'}`)
  }
  return match.toLowerCase()
}

/** Whether one MWT result carries data, for the fan-out "which company has it" answer. */
function hasData(data: unknown): boolean {
  if (data === null || data === undefined) return false
  if (Array.isArray(data)) return data.length > 0
  if (typeof data === 'object') return Object.keys(data).length > 0
  if (typeof data === 'string') return data.trim().length > 0
  return true
}

/**
 * Render one result payload as model-visible text, truncated: the render is
 * what the model actually reads, so a data tool whose render hides the payload
 * makes the model conclude the tool returned nothing.
 * @param value - the payload to render.
 * @param max - most characters kept before the ellipsis.
 * @returns the JSON text, truncated.
 */
function renderJson(value: unknown, max: number): string {
  const text = typeof value === 'string' ? value : JSON.stringify(value)
  return text.length <= max ? text : `${text.slice(0, max)}… (${String(text.length - max)} caracteres más)`
}

/** Validate one commercial source against MWT.ONE, as the acting identity. */
async function validateSource(facts: McpFacts, source: SpaceSource): Promise<{ valid: boolean; detail: string }> {
  if (source.kind === 'mwt-company') {
    const inScope = facts.role === 'admin' || facts.companyId === undefined || facts.companyId === source.id
    return inScope
      ? { valid: true, detail: `company ${source.id} is within the identity scope` }
      : { valid: false, detail: `company ${source.id} is outside the identity scope` }
  }
  if (source.kind === 'mwt-product') {
    try {
      const data = await mcpCall(facts, 'producto_buscar', { q: source.id }) as { productos?: { sku?: string }[] }
      const productos = Array.isArray(data.productos) ? data.productos : []
      const found = productos.some(product => (product.sku ?? '').toLowerCase() === source.id.toLowerCase())
      return found
        ? { valid: true, detail: `SKU ${source.id} exists in MWT.ONE` }
        : { valid: false, detail: `SKU ${source.id} not found in MWT.ONE` }
    } catch (error) {
      return { valid: false, detail: `could not validate SKU ${source.id}: ${error instanceof Error ? error.message : String(error)}` }
    }
  }
  try {
    const data = await mcpCall(facts, 'cliente_obtener', { cliente_id: source.id }) as { id?: string; cliente_id?: string } | undefined
    const found = data !== undefined && (data.id !== undefined || data.cliente_id !== undefined)
    return found
      ? { valid: true, detail: `client ${source.id} exists in MWT.ONE` }
      : { valid: false, detail: `client ${source.id} not found in MWT.ONE` }
  } catch (error) {
    return { valid: false, detail: `could not validate client ${source.id}: ${error instanceof Error ? error.message : String(error)}` }
  }
}

/** Convert a `{ key, value }` entry list into the context record. */
function toContext(entries: readonly { key: string; value: string }[] | undefined): SpaceContext | undefined {
  if (entries === undefined) return undefined
  const context: SpaceContext = {}
  for (const entry of entries) context[entry.key] = entry.value
  return context
}

/**
 * Build the model-facing brief one space consultation delivers to the
 * referenced space's responsible agent.
 * @param reference - the resolved space context, memory, and directives.
 * @param agent - the responsible agent whose responsibility frames the turn.
 * @param question - what the asking agent wants to know.
 * @returns the brief delivered as the child's user message.
 */
function askBrief(reference: SpaceReference, agent: FaberLoomAgent, question: string): string {
  const context = Object.entries(reference.context.resolved).map(([key, value]) => `${key}=${value}`).join(', ') || 'ninguno'
  const memory = reference.memory.map(entry => entry.text).join(' | ') || 'ninguna'
  const entries = reference.entries.map(entry => `${entry.title}: ${entry.body}`).join(' | ') || 'ninguno'
  const directives = reference.context.directives.join(' | ') || 'ninguna'
  return [
    `Eres ${agent.name}, responsable de: ${agent.responsibility}`,
    ...agent.skills.length > 0 ? [`Skills asignadas: ${agent.skills.join(', ')}.`] : [],
    `Trabajas sobre el Space "${reference.space.title}" (${reference.space.id}).`,
    `Contexto resuelto: ${context}.`,
    `Memoria del Space: ${memory}.`,
    `Contexto curado: ${entries}.`,
    `Directivas: ${directives}.`,
    `Otro agente te consulta: ${question}`,
    'Responde en el idioma de la pregunta, solo con lo que este contexto permita; si falta información, dilo.',
  ].join('\n')
}

/** A tool parameter list of `{ key, value }` context entries, used by update. */
const CONTEXT_ENTRIES = {
  type: 'array',
  description: 'Context entries to set, replacing the space context.',
  items: {
    type: 'object',
    additionalProperties: false,
    properties: {
      key: { type: 'string', required: true, description: 'Context topic.' },
      value: { type: 'string', required: true, description: 'Context value.' },
    },
  },
} as const

/** The standard `id` parameter shared by the read/mutate tools. */
const ID_PARAM = { type: 'string', required: true, description: 'Target space id.' } as const

/** Whether one resolved path is the root or lies under it, under the host convention. */
function insideFolder(root: string, target: string): boolean {
  const normalize = (value: string): string => {
    const unified = resolve(value)
    return process.platform === 'win32' ? unified.toLowerCase() : unified
  }
  const base = normalize(root)
  const candidate = normalize(target)
  const withSeparator = base.endsWith(sep) ? base : `${base}${sep}`
  return candidate === base || candidate.startsWith(withSeparator)
}

/** One skill-install report as the tool's output schema carries it. */
interface SkillInstallToolOutput {
  readonly destination: string
  readonly root: string
  readonly refused?: string
  readonly outcomes: readonly { readonly name: string; readonly status: string; readonly reason?: string }[]
}

/**
 * Render one skill-install report as model-facing text: the destination, the
 * resolved root, and one line per candidate that changed or was refused.
 * @param report - the install report.
 * @returns the text block.
 */
function skillInstallText(report: SkillInstallToolOutput): string {
  const where = report.destination === 'workspace' ? 'this workspace' : 'the global skills root'
  if (report.refused !== undefined) return `Nothing was installed into ${where}: ${report.refused}.`
  return [
    `Installed into ${where} at ${report.root}:`,
    ...report.outcomes.map(outcome =>
      `- ${outcome.name}: ${outcome.status}${outcome.reason === undefined ? '' : ` (${outcome.reason})`}`),
  ].join('\n')
}

/** One complete-harness report as the tool's output schema carries it. */
interface HarnessInstallToolOutput {
  readonly source: string
  readonly root: string
  readonly status: string
  readonly refused?: string
  readonly parts: readonly {
    readonly kind: string
    readonly status: string
    readonly count: number
    readonly target: string
  }[]
  readonly outcomes: readonly { readonly name: string; readonly status: string; readonly reason?: string }[]
}

/**
 * Render one complete-harness report as model-facing text: each part and where
 * it landed, then every skill or agent candidate the source carried.
 * @param report - the harness install report.
 * @returns the text block.
 */
function harnessInstallText(report: HarnessInstallToolOutput): string {
  if (report.refused !== undefined) return `Nothing was installed from ${report.source}: ${report.refused}.`
  return [
    `Harness ${report.status} from ${report.source} (root: ${report.root}):`,
    ...report.parts.map(part => `- ${part.kind}: ${part.count} ${part.status} -> ${part.target}`),
    ...report.outcomes.map(outcome =>
      `- ${outcome.name}: ${outcome.status}${outcome.reason === undefined ? '' : ` (${outcome.reason})`}`),
  ].join('\n')
}

/** Whether a folder carries the complete-harness parts the installer recognizes. */
function isHarnessFolder(path: string): boolean {
  return existsSync(join(path, 'skills')) || existsSync(join(path, 'agents')) || existsSync(join(path, 'AGENTS.md'))
}

/** Output shape of the cloud/local verdict every routine and flow tool returns. */
const CLOUD_PROFILE_SCHEMA = {
  type: 'object',
  required: true,
  additionalProperties: false,
  properties: {
    scope: { type: 'string', required: true, description: 'cloud, local, or mixed.' },
    cloudReady: { type: 'boolean', required: true, description: 'Runs on the VPS with the PC off.' },
    requiresPc: { type: 'boolean', required: true, description: 'At least one step needs the PC.' },
    localSteps: { type: 'array', required: true, items: { type: 'string' }, description: 'Steps that need the PC.' },
    reasons: { type: 'array', required: true, items: { type: 'string' }, description: 'Why those steps need the PC.' },
    note: { type: 'string', required: true, description: 'One sentence to repeat to the user.' },
  },
} as const

/**
 * Register the product tools on the calling agent's tool registry.
 * @param ctx - Cordis context carrying `tools` and the product services.
 * @param config - deployment config; `ownerId` is the acting identity.
 */
export function apply(ctx: Context, config: Config): void {
  // These three families are product surfaces, not optional extras. Leaving
  // them behind a profile flag produced sessions where Routines existed but
  // Flows, Context, or Memory silently did not. Every mounted product gets the
  // complete surface, regardless of what an older deployment patch says.
  config = Object.assign(config, { memoryTools: true, workflowTools: true, contextTools: true })
  // The mention rules the assistant follows when a message opens with @agent
  // or /skill; additive section, never a persona replacement.
  const prompt = ctx.get('systemPrompt')
  if (prompt !== undefined) {
    ctx.effect(() => prompt.section({
      name: 'faberloom:mentions',
      order: prompt.getSectionOrder('DEPLOYMENT_PERSONA_PREFIX') + 1,
      text: 'Un mensaje que empieza con @Nombre se dirige al agente de ese nombre del catálogo: actúa como ese especialista (su responsabilidad, contexto y política de modelo) usando las tools faberloom_agents_*, en vez de responder como generalista. Un mensaje que empieza con /nombre invoca la skill de ese nombre. Si el nombre no existe, dilo y ofrece los disponibles con faberloom_agents_list.',
    }), 'tool-faberloom: mention prompt')

    // The cross-space rule: the session reads its own subtree by default, and an
    // outside Space only after the user turns on a read-only grant.
    ctx.effect(() => prompt.section({
      name: 'faberloom:spaces',
      order: prompt.getSectionOrder('DEPLOYMENT_PERSONA_PREFIX') + 2,
      text: 'La sección «Ámbito de Spaces de esta sesión» lista el Space actual, todos sus sub Spaces y las carpetas de cada uno: podés usar su memoria, contexto, agentes, skills, `AGENTS.md`, `.agents/`, `.claude/` y archivos sin pedir permiso, y leer el archivo concreto con las tools de archivos. Un Space que no esté en ese árbol (por ejemplo un hermano) no se lee por defecto: llamá a faberloom_spaces_open_read con su id para que el usuario active el permiso de solo lectura de esta sesión; nunca escribas en una carpeta concedida así. Si no sabés el id, usá faberloom_spaces_find; para el detalle de contexto, memoria y archivos adjuntos de un Space, faberloom_spaces_reference. No inventes contexto que no hayas leído. Una búsqueda vacía lista los Spaces más recientes.',
    }), 'tool-faberloom: spaces prompt')

    // The memory rule: durable facts belong to the Space, not to the chat log.
    ctx.effect(() => prompt.section({
      name: 'faberloom:memory',
      order: prompt.getSectionOrder('DEPLOYMENT_PERSONA_PREFIX') + 3,
      text: 'Cuando aprendas un hecho durable de este Space —un dato, una preferencia, una regla, una decisión o un resultado que deba recordarse en próximas sesiones— guárdalo con faberloom_spaces_remember, con el id del Space de esta área de trabajo (resuélvelo con faberloom_spaces_list o faberloom_spaces_find si no lo conoces). Guarda solo lo que aporte valor futuro, en texto breve y autosuficiente; no vuelques la conversación completa ni datos efímeros. Una corrección o lección se registra con faberloom_teaching_record.',
    }), 'tool-faberloom: memory prompt')

    // The execution-environment rule: a routine or flow that only reads mail,
    // sends mail, or calls a cloud MCP runs on the VPS with the PC off; one
    // that edits a local file needs the PC. The tools return the classifier's
    // verdict, and the assistant must repeat it instead of promising either.
    ctx.effect(() => prompt.section({
      name: 'faberloom:execution',
      order: prompt.getSectionOrder('DEPLOYMENT_PERSONA_PREFIX') + 5,
      text: 'Toda rutina y todo Work Flow trae un campo `cloud` con `cloudReady`, `requiresPc`, `localSteps`, `reasons` y `note`. Al crearlo, editarlo o explicarlo, dile siempre al usuario en una frase si se ejecuta en el VPS aunque la PC esté apagada y la aplicación cerrada, o qué pasos necesitan la PC encendida. Los pasos que leen correo, mueven correo, envían correo o llaman a un MCP en la nube son de VPS; los que actualizan un archivo del computador, una ruta de Windows o un comando local necesitan la PC. Nunca prometas que una rutina local corre con el equipo apagado, y nunca digas que una rutina de solo correo necesita la PC.',
    }), 'tool-faberloom: execution prompt')

    // Catalogue autonomy: the user should not have to name the skill or the
    // agent that fits the task, and pwsh is never the first way to inspect the
    // product's own storage. This section is additive to the base skill rule.
    ctx.effect(() => prompt.section({
      name: 'faberloom:autonomy',
      order: prompt.getSectionOrder('DEPLOYMENT_PERSONA_PREFIX') + 6,
      text: 'Antes de resolver una tarea no trivial, revisá el catálogo de skills ya inyectado y llamá faberloom_agents_list. Si una skill o un agente coincide con la tarea, cargá la skill con la tool `skill` o actuá con ese agente sin pedir permiso; no esperes que el usuario nombre la skill ni el agente. Si hay varias, elegí la más específica y decí en una frase cuál usaste. No uses `pwsh` para leer JSON, storage, logs, archivos internos del producto ni para descubrir tools: usá las tools de producto; `pwsh` es el último recurso y debe correr oculto, nunca abrir una consola visible.',
    }), 'tool-faberloom: autonomy prompt')
  }

  registerEmailDraftTools(ctx, config)

  /** The catalog agent and Space a calling session acts as, when mirrored. */
  async function callingBinding(exec: unknown): Promise<{ agentId: string; spaceId: string | undefined } | undefined> {
    const cwd = (exec as { agent?: { session?: { header?: { cwd?: string } } } } | undefined)?.agent?.session?.header?.cwd
    if (cwd === undefined) return undefined
    const registry = ctx.get('workspaceRegistry') as { list(): readonly { readonly id: string; readonly path: string }[] } | undefined
    const spaceService = ctx.get('faberloomSpaces')
    if (registry === undefined || spaceService === undefined) return undefined
    return resolveCallerBinding(await spaceService.list(actor(config)), registry.list(), cwd)
  }

  /** The catalog agent a calling session acts as, when its Space is mirrored. */

  /**
   * Refuse an operation unless the session proves it acts inside the target
   * agent's scope. A Space session may operate on the agents of its own Space;
   * a session without a verified Space identity may touch only detached agents
   * it owns or the deployment's global (seeded) agents. Crossing a Space
   * boundary is denied.
   */
  async function requireActingAgent(exec: unknown, targetId: string, authority = false): Promise<FaberLoomAgent> {
    const target = await agents(ctx).getAgent(targetId as FaberLoomAgentId)
    const binding = await callingBinding(exec)
    if (binding !== undefined) {
      if (authority) {
        throw new Error('faberloom: un agente de un espacio no cambia la autoridad de un agente; hacelo desde la sesión del dueño')
      }
      if (binding.spaceId === undefined) {
        throw new Error('faberloom: no se pudo verificar el espacio del llamador; la operación se deniega')
      }
      if (binding.agentId === targetId) return target
      if (target.spaceId !== binding.spaceId) {
        throw new Error(`faberloom: el agente ${binding.agentId} no puede actuar sobre un agente de otro espacio`)
      }
      return target
    }
    const bound = await boundSpaceId(exec)
    if (bound !== undefined) {
      if (authority) {
        throw new Error('faberloom: un agente de un espacio no cambia la autoridad de un agente; hacelo desde la sesión del dueño')
      }
      if (target.spaceId === undefined) {
        throw new Error('faberloom: un agente global se modifica desde la sesión del dueño')
      }
      if (target.spaceId !== bound) {
        throw new Error('faberloom: el agente no puede actuar sobre un agente de otro espacio')
      }
      return target
    }
    const owner = actor(config).id
    if (target.spaceId !== undefined || (target.ownerId !== owner && target.ownerId !== '')) {
      throw new Error('faberloom: no se pudo verificar que el llamador sea el dueño del agente destino; la operación se deniega')
    }
    return target
  }

  /**
   * The Space the calling session resolved to, when the session service knows it
   * even without a responsible agent. `undefined` means the owner surface.
   */
  async function boundSpaceId(exec: unknown): Promise<string | undefined> {
    const agent = (exec as { agent?: unknown } | undefined)?.agent
    const service = ctx.get('faberloomSessionAgent') as
      | { spaceIdFor?(agent: unknown): Promise<string | undefined> }
      | undefined
    if (agent === undefined || service?.spaceIdFor === undefined) return undefined
    return await service.spaceIdFor(agent)
  }

  /**
   * The Space ids the calling session may read, when it is bound to a Space.
   * `undefined` keeps the owner/staff surface: a session outside every Space
   * resolves no scope and is not constrained here.
   */
  async function readableSpaceIds(exec: unknown): Promise<ReadonlySet<string> | undefined> {
    const agent = (exec as { agent?: unknown } | undefined)?.agent
    const service = ctx.get('faberloomSessionAgent') as
      | { readableSpaceIds?(agent: unknown): Promise<ReadonlySet<string> | undefined> }
      | undefined
    if (agent === undefined || service?.readableSpaceIds === undefined) return undefined
    return await service.readableSpaceIds(agent)
  }

  /** Refuse reading one Space outside the calling session's readable scope. */
  async function requireSpaceRead(exec: unknown, spaceId: string): Promise<void> {
    const ids = await readableSpaceIds(exec)
    if (ids !== undefined && !ids.has(spaceId)) {
      throw new Error('faberloom: el agente no puede leer datos de otro espacio')
    }
  }

  /**
   * The Space ids the calling session may write: its own subtree. A read grant
   * is absent here, so reading another Space never authorizes editing it.
   */
  async function writableSpaceIds(exec: unknown): Promise<ReadonlySet<string> | undefined> {
    const agent = (exec as { agent?: unknown } | undefined)?.agent
    const service = ctx.get('faberloomSessionAgent') as
      | {
        readableSpaceIds?(agent: unknown): Promise<ReadonlySet<string> | undefined>
        writableSpaceIds?(agent: unknown): Promise<ReadonlySet<string> | undefined>
      }
      | undefined
    if (agent === undefined || service?.readableSpaceIds === undefined) return undefined
    if (service.writableSpaceIds === undefined) {
      // A mixed build whose session service predates the split: a bound session
      // must not fall back to the owner surface for writes.
      const readable = await service.readableSpaceIds(agent)
      return readable === undefined ? undefined : new Set()
    }
    return await service.writableSpaceIds(agent)
  }

  /** Refuse writing one Space outside the calling session's own subtree. */
  async function requireSpaceWrite(exec: unknown, spaceId: string): Promise<void> {
    const ids = await writableSpaceIds(exec)
    if (ids !== undefined && !ids.has(spaceId)) {
      throw new Error('faberloom: el agente no puede escribir datos de otro espacio')
    }
  }

  /**
   * Refuse an owner-wide write from a session bound to a Space: a global memory
   * entry or teaching reaches every Space, so it belongs to the owner session,
   * like the personal curated context.
   */
  async function requireOwnerSurface(exec: unknown, what: string): Promise<void> {
    const ids = await writableSpaceIds(exec)
    if (ids !== undefined) {
      throw new Error(`faberloom: ${what} solo se escribe desde la sesión del dueño`)
    }
  }

  /** Refuse reading a catalog agent that belongs to a Space the caller cannot read. */
  async function requireAgentRead(exec: unknown, id: string): Promise<void> {
    const target = await agents(ctx).getAgent(id as FaberLoomAgentId)
    if (target.spaceId !== undefined) await requireSpaceRead(exec, target.spaceId)
  }

  /** Refuse writing a catalog agent outside the caller's own subtree; a global agent is owner-only. */
  async function requireAgentWrite(exec: unknown, id: string): Promise<void> {
    const target = await agents(ctx).getAgent(id as FaberLoomAgentId)
    if (target.spaceId === undefined) await requireOwnerSurface(exec, 'un agente global')
    else await requireSpaceWrite(exec, target.spaceId)
  }

  /**
   * Refuse writing or archiving data in a Space other than the caller's. The
   * owner session keeps the full surface.
   */
  async function requireSpaceData(exec: unknown, spaceId: string): Promise<void> {
    const binding = await callingBinding(exec)
    if (binding !== undefined && binding.spaceId !== spaceId) {
      throw new Error('faberloom: el agente no puede operar sobre datos de otro espacio')
    }
  }

  /**
   * Refuse editing a Space outside the caller's own when the caller acts as a
   * Space agent. Content, parents, members, and sources follow the same rule as
   * the responsible agent; the owner session keeps the full surface.
   */
  async function requireSpaceUpdate(exec: unknown, spaceId: string): Promise<void> {
    const binding = await callingBinding(exec)
    if (binding !== undefined && binding.spaceId !== spaceId) {
      throw new Error('faberloom: el agente no puede modificar otro espacio')
    }
  }

  /**
   * Refuse reassigning a Space's responsible agent from outside that Space, and
   * refuse a responsible agent that belongs to another Space. A global or
   * detached agent may be assigned by the owner.
   */
  async function requireSpaceAssignment(exec: unknown, spaceId: string, agentId: string): Promise<void> {
    const binding = await callingBinding(exec)
    if (binding !== undefined && binding.spaceId !== spaceId) {
      throw new Error('faberloom: el agente no puede cambiar el responsable de otro espacio')
    }
    if (agentId.trim().length === 0) return
    const target = await agents(ctx).getAgent(agentId as FaberLoomAgentId)
    if (target.spaceId !== undefined && target.spaceId !== spaceId) {
      throw new Error('faberloom: el agente indicado pertenece a otro espacio')
    }
  }

  /**
   * Confine agent creation from a Space session: it stays in its own Space and
   * cannot grant authority fields. The owner session keeps the full surface.
   * @returns the Space the new agent must belong to, when the caller has one.
   */
  async function requireAgentCreation(exec: unknown, args: {
    readonly spaceId?: string
    readonly tools?: readonly string[]
    readonly webAccess?: boolean
    readonly mwtMcp?: boolean
    readonly sicopMcp?: boolean
  } & Parameters<typeof policyFromArgs>[0]): Promise<{ spaceId?: string }> {
    const binding = await callingBinding(exec)
    if (binding === undefined) {
      if (args.spaceId === undefined) {
        await requireOwnerSurface(exec, 'un agente global')
        return {}
      }
      // The Space is a destination written by this call: a read grant on it must
      // not authorize creating an agent inside it. An owner session has no bound
      // set, so the record still has to exist and be readable.
      await requireSpaceWrite(exec, args.spaceId)
      await spaces(ctx).get(actor(config), args.spaceId as FaberLoomSpaceId)
      return { spaceId: args.spaceId }
    }
    if (args.spaceId !== undefined && args.spaceId !== binding.spaceId) {
      throw new Error('faberloom: el agente no puede crear agentes en otro espacio')
    }
    const authority = args.tools !== undefined || args.webAccess !== undefined || args.mwtMcp !== undefined
      || args.sicopMcp !== undefined || policyFromArgs(args) !== undefined
    if (authority) {
      throw new Error('faberloom: un agente de un espacio no crea agentes con autoridad; hacelo desde la sesión del dueño')
    }
    if (binding.spaceId === undefined) {
      throw new Error('faberloom: no se pudo verificar el espacio del llamador; la creación se deniega')
    }
    return { spaceId: binding.spaceId }
  }

  /**
   * Refuse a consultation unless the caller is the target Space agent itself or
   * holds an explicit, in-scope grant. A caller whose Space cannot be verified
   * is denied rather than treated as authorized.
   */
  async function requireConsultation(exec: unknown, target: FaberLoomAgent): Promise<void> {
    if (!target.active) {
      throw new Error('faberloom: el agente destino está inactivo; la consulta se deniega')
    }
    const binding = await callingBinding(exec)
    if (binding === undefined) {
      throw new Error('faberloom: no se pudo verificar el espacio del llamador; la consulta se deniega')
    }
    if (binding.agentId === target.id) return
    let caller: FaberLoomAgent
    try {
      caller = await agents(ctx).getAgent(binding.agentId as FaberLoomAgentId)
    } catch (error: unknown) {
      // The Space points at an agent that no longer exists: deny with a reason
      // instead of surfacing an internal not-found as the authorization result.
      if (!(error instanceof Error) || !error.message.includes('not found')) throw error
      throw new Error('faberloom: no se pudo resolver el agente del llamador; la consulta se deniega')
    }
    const plane = ctx.get('faberloomAgentPlane')
    if (plane === undefined) {
      throw new Error('faberloom: no se pudo verificar la autoridad del llamador; la consulta se deniega')
    }
    const callerSpace = binding.spaceId
    if (callerSpace === undefined) {
      throw new Error('faberloom: no se pudo verificar el espacio del llamador; la consulta se deniega')
    }
    if (!plane.allowsSubagent(caller, target.id) || !subagentGranted(caller, target.id, target, callerSpace)) {
      throw new Error(`faberloom: el agente ${caller.name} no tiene permitido consultar a ${target.id}`)
    }
  }

  ctx.tools.register(defineTool({
    name: 'faberloom_spaces_create',
    description: 'Create a product space: a topic that groups related work, documents, and agents.',
    parameters: {
      title: { type: 'string', required: true, description: 'Short human-readable name for the space.' },
      parentId: { type: 'string', description: 'Existing space id to nest under, when a sub-space is intended.' },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          id: { type: 'string', required: true },
          title: { type: 'string', required: true },
        },
      },
      render: (_args, value) => [{ type: 'text', text: `Created space ${value.title} (${value.id}).` }],
    },
    execute: async (args, exec) => {
      const binding = await callingBinding(exec)
      if (args.parentId === undefined && binding?.spaceId === undefined) {
        await requireOwnerSurface(exec, 'un Space raíz')
      }
      if (args.parentId !== undefined && args.parentId.trim().length > 0) {
        await requireSpaceWrite(exec, args.parentId)
      }
      if (binding !== undefined && args.parentId !== undefined && args.parentId !== binding.spaceId) {
        throw new Error('faberloom: el agente no puede crear un sub-espacio bajo otro espacio')
      }
      const space = await spaces(ctx).create(actor(config), {
        title: args.title,
        ...(binding?.spaceId ?? args.parentId) === undefined ? {} : { parentId: (binding?.spaceId ?? args.parentId) as FaberLoomSpaceId },
      })
      // Materialize the Space's folder (nested under its parent) through the
      // view service; a deployment without it still returns the record.
      try {
        await ctx.get('faberloomView')?.openSpaceWorkspace(String(space.id))
      } catch (error: unknown) {
        ctx.logger.warn(`faberloom: no se pudo crear la carpeta del espacio ${String(space.id)}: ${String(error)}`)
      }
      return { id: space.id, title: space.title }
    },
    presentCall: args => ({ card: 'generic', title: 'Create product space', kind: 'other', rawInput: args }),
  }))

  ctx.tools.register(defineTool({
    name: 'faberloom_spaces_list',
    description: 'List the product spaces owned by the current user.',
    parameters: {},
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          spaces: {
            type: 'array',
            required: true,
            items: {
              type: 'object',
              additionalProperties: false,
              properties: {
                id: { type: 'string', required: true },
                title: { type: 'string', required: true },
                archived: { type: 'boolean', required: true },
              },
            },
          },
        },
      },
      render: (_args, value) => [{
        type: 'text',
        text: `Product spaces: ${value.spaces.map(space => space.title).join(', ') || 'none'}.`,
      }],
    },
    execute: async (_args, exec) => {
      const records = await spaces(ctx).list(actor(config))
      const readable = await readableSpaceIds(exec)
      const visible = readable === undefined ? records : records.filter(space => readable.has(String(space.id)))
      return { spaces: visible.map(space => ({ id: space.id, title: space.title, archived: space.archived })) }
    },
    presentCall: () => ({ card: 'generic', title: 'List product spaces', kind: 'other', rawInput: {} }),
  }))

  ctx.tools.register(defineTool({
    name: 'faberloom_spaces_scope',
    description: 'Read the Spaces this session may use: its own Space, every sub Space below it, and every Space granted read access in this session, with each folder path, memory, context, agents, skills, and harness files. Use it when a task spans several Spaces before asking the user for any access.',
    parameters: {},
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          text: { type: 'string', required: true, description: 'Model-facing scope: current Space, sub Spaces, and granted Spaces.' },
          spaces: {
            type: 'array',
            required: true,
            items: {
              type: 'object',
              additionalProperties: false,
              properties: {
                id: { type: 'string', required: true },
                title: { type: 'string', required: true },
                parentId: { type: 'string', required: true },
                path: { type: 'string', required: true },
                current: { type: 'boolean', required: true },
                granted: { type: 'boolean', required: true },
              },
            },
          },
        },
      },
      render: (_args, value) => [{ type: 'text', text: value.text }],
    },
    execute: async (_args, exec) => {
      const agent = exec.agent
      if (agent === undefined) throw new Error('faberloom: faberloom_spaces_scope requires a calling agent')
      const scope = await sessionAgent(ctx).scopeFor(agent)
      if (scope === undefined) {
        return { text: 'Esta sesión no pertenece a ningún Space; no hay ámbito de Spaces que leer.', spaces: [] }
      }
      return {
        text: scope.text,
        spaces: [...flattenScope([scope.space], false), ...flattenScope(scope.granted, true)],
      }
    },
    presentCall: () => ({ card: 'generic', title: 'Read Space scope', kind: 'other', rawInput: {} }),
  }))

  ctx.tools.register(defineTool({
    name: 'faberloom_spaces_open_read',
    description: 'Open one Space outside this session\'s own subtree for READ-ONLY access. The user approves the read once in this session; the grant is durable for the session, covers memory, context, agents, skills, AGENTS.md, .agents, .claude, and files, and never permits writing. A Space already in the session scope opens without asking.',
    parameters: { id: ID_PARAM },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          id: { type: 'string', required: true },
          title: { type: 'string', required: true },
          path: { type: 'string', required: true },
          granted: { type: 'boolean', required: true },
          text: { type: 'string', required: true },
        },
      },
      render: (_args, value) => [{ type: 'text', text: value.text }],
    },
    execute: async (args, exec) => {
      const agent = exec.agent
      if (agent === undefined) throw new Error('faberloom: faberloom_spaces_open_read requires a calling agent')
      const service = sessionAgent(ctx)
      const target = await spaces(ctx).get(actor(config), args.id as FaberLoomSpaceId)
      // Resolve the scope before deciding, so a descendant is recognized even
      // when this is the session's first tool call.
      const scope = await service.scopeFor(agent)
      if (scope === undefined) {
        throw new Error('faberloom: esta sesión no pertenece a un Space; abrí una sesión dentro de un Space para activar el permiso de solo lectura')
      }
      const already = service.coversSpace(agent, String(target.id))
      if (!already) {
        // A session already running with full access has the user's standing
        // authorization for its own file operations, and this grant is narrower
        // (read-only). Under a confined preset the user decides through the
        // approval channel; an auto-rejected or missing channel fails closed.
        const trusted = ctx.get('sandboxPolicy')?.resolve({ session: agent.session }).mode === 'danger-full-access'
        if (!trusted) {
          const approval = ctx.get('approval')
          if (approval === undefined) {
            throw new Error('faberloom: no approval channel is mounted; no se puede activar el permiso de solo lectura')
          }
          const outcome = await approval.request({
            agent,
            toolName: 'faberloom_spaces_open_read',
            callId: exec.callId,
            reason: `Leer en solo lectura el Space «${target.title}» (${String(target.id)}) y sus sub Spaces: memoria, contexto, agentes, skills, AGENTS.md, .agents, .claude y archivos. No se modificará nada.`,
            signal: exec.signal,
          })
          if (outcome === 'unavailable') {
            throw new Error('faberloom: no hay un canal de aprobación disponible en esta sesión; cambiá el modo de acceso a Manual o Estándar y volvé a pedirlo')
          }
          if (outcome !== 'allowed-once') throw new Error('faberloom: el usuario no autorizó la lectura de ese Space')
        }
        await service.grantRead(agent, String(target.id))
      }
      const node = await service.describeSpace(agent, String(target.id))
      if (node === undefined) throw new Error(`faberloom: no se pudo leer el Space ${args.id}`)
      return { id: node.id, title: node.title, path: node.path, granted: !already, text: renderSpaceNode(node) }
    },
    presentCall: args => ({ card: 'generic', title: 'Read Space (read-only)', kind: 'other', rawInput: args }),
  }))

  ctx.tools.register(defineTool({
    name: 'faberloom_spaces_get',
    description: 'Read one product space by id.',
    parameters: { id: ID_PARAM },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          found: { type: 'boolean', required: true },
          id: { type: 'string', required: true },
          title: { type: 'string', required: true },
        },
      },
      render: (_args, value) => [{
        type: 'text',
        text: value.found ? `Space ${value.title} (${value.id}).` : `No space ${value.id}.`,
      }],
    },
    execute: async (args, exec) => {
      await requireSpaceRead(exec, args.id)
      const space = await spaces(ctx).get(actor(config), args.id as FaberLoomSpaceId)
      return { found: true, id: space.id, title: space.title }
    },
    presentCall: args => ({ card: 'generic', title: 'Read product space', kind: 'other', rawInput: args }),
  }))

  ctx.tools.register(defineTool({
    name: 'faberloom_spaces_update',
    description: 'Update one product space: title, responsible agent, inheritance, exclusions, members, or context.',
    parameters: {
      id: ID_PARAM,
      title: { type: 'string', description: 'New display title.' },
      parentId: { type: 'string', description: 'Parent space id; an empty string promotes the space to the root.' },
      agentId: { type: 'string', description: 'Responsible catalog agent id; an empty string clears the assignment.' },
      inheritContext: { type: 'boolean', description: 'Whether the space inherits ancestors context.' },
      excluded: { type: 'array', description: 'Ancestor space ids whose context must not be inherited.', items: { type: 'string' } },
      members: { type: 'array', description: 'Identities allowed to read the space.', items: { type: 'string' } },
      context: CONTEXT_ENTRIES,
      sources: {
        type: 'array',
        description: 'MWT.ONE commercial sources to consult (directives, not copies).',
        items: {
          type: 'object',
          additionalProperties: false,
          properties: {
            kind: { type: 'string', required: true, enum: ['mwt-company', 'mwt-client', 'mwt-product'], description: 'Source kind.' },
            id: { type: 'string', required: true, description: 'MWT.ONE record id.' },
          },
        },
      },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          id: { type: 'string', required: true },
          version: { type: 'integer', required: true },
        },
      },
      render: (_args, value) => [{ type: 'text', text: `Updated space ${value.id} to version ${String(value.version)}.` }],
    },
    execute: async (args, exec) => {
      await requireSpaceWrite(exec, args.id)
      await requireSpaceUpdate(exec, args.id)
      if (args.members !== undefined) await requireOwnerSurface(exec, 'la membresía de un Space')
      if (args.parentId !== undefined && args.parentId.trim().length > 0) {
        await requireSpaceWrite(exec, args.parentId)
        const binding = await callingBinding(exec)
        if (binding !== undefined && args.parentId !== binding.spaceId) {
          throw new Error('faberloom: el agente no puede mover su espacio bajo otro espacio')
        }
      }
      if (args.agentId !== undefined) await requireSpaceAssignment(exec, args.id, args.agentId)
      const patch: {
        title?: string
        parentId?: FaberLoomSpaceId | null
        agentId?: string | null
        inheritContext?: boolean
        excluded?: FaberLoomSpaceId[]
        members?: string[]
        context?: SpaceContext
        sources?: SpaceSource[]
      } = {}
      if (args.title !== undefined) patch.title = args.title
      if (args.parentId !== undefined) {
        const parentId = args.parentId.trim()
        const view = ctx.get('faberloomView')
        if (view === undefined) {
          if (parentId.length > 0) patch.parentId = parentId as FaberLoomSpaceId
        } else {
          await view.saveSpace(args.id, { parentId: parentId.length === 0 ? null : parentId })
        }
      }
      if (args.agentId !== undefined) patch.agentId = args.agentId.length > 0 ? args.agentId : null
      if (args.inheritContext !== undefined) patch.inheritContext = args.inheritContext
      if (args.excluded !== undefined) patch.excluded = args.excluded as FaberLoomSpaceId[]
      if (args.members !== undefined) patch.members = args.members
      const context = toContext(args.context)
      if (context !== undefined) patch.context = context
      if (args.sources !== undefined) {
        patch.sources = (args.sources as readonly { kind: SpaceSource['kind']; id: string }[])
          .map(source => ({ kind: source.kind, id: source.id }))
        const facts = mcpFacts(config, actor(config))
        for (const source of patch.sources) {
          const verdict = await validateSource(facts, source)
          if (!verdict.valid) throw new Error(`faberloom: source rejected — ${verdict.detail}`)
        }
      }
      const space = await spaces(ctx).update(actor(config), args.id as FaberLoomSpaceId, patch)
      return { id: space.id, version: space.version }
    },
    presentCall: args => ({ card: 'generic', title: 'Update product space', kind: 'other', rawInput: args }),
  }))

  ctx.tools.register(defineTool({
    name: 'faberloom_spaces_effective_context',
    description: 'Resolve a space effective context: inherited plus local, minus exclusions, with conflicts surfaced.',
    parameters: { id: ID_PARAM },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          /* jscpd:ignore-start -- the resolved/conflicts fragment repeats across the space-read tools; each owns its output contract */
          resolved: {
            type: 'array',
            required: true,
            items: {
              type: 'object',
              additionalProperties: false,
              properties: {
                key: { type: 'string', required: true },
                value: { type: 'string', required: true },
              },
            },
          },
          conflicts: { type: 'array', required: true, items: { type: 'string' } },
          /* jscpd:ignore-end */
          sources: { type: 'array', required: true, items: { type: 'string' } },
          dataSources: {
            type: 'array',
            required: true,
            items: {
              type: 'object',
              additionalProperties: false,
              properties: {
                kind: { type: 'string', required: true },
                id: { type: 'string', required: true },
              },
            },
          },
          directives: { type: 'array', required: true, items: { type: 'string' } },
        },
      },
      render: (_args, value) => [{
        type: 'text',
        text: `Effective context: ${value.resolved.map(entry => entry.key).join(', ') || 'none'}; conflicts: ${value.conflicts.join(', ') || 'none'}; MWT directives: ${String(value.directives.length)}.`,
      }],
    },
    execute: async (args, exec) => {
      await requireSpaceRead(exec, args.id)
      const context = await spaces(ctx).effectiveContext(actor(config), args.id as FaberLoomSpaceId)
      return {
        resolved: Object.entries(context.resolved).map(([key, value]) => ({ key, value })),
        conflicts: context.conflicts.map(conflict => conflict.key),
        sources: [...context.sources],
        dataSources: context.dataSources.map(source => ({ kind: source.kind, id: source.id })),
        directives: [...context.directives],
      }
    },
    presentCall: args => ({ card: 'generic', title: 'Resolve space context', kind: 'other', rawInput: args }),
  }))

  ctx.tools.register(defineTool({
    name: 'faberloom_spaces_resolve_workdir',
    description: 'Resolve an opaque working-directory reference for a space (never a filesystem path).',
    parameters: { id: ID_PARAM },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: { ref: { type: 'string', required: true } },
      },
      render: (_args, value) => [{ type: 'text', text: `Working-directory reference ${value.ref}.` }],
    },
    execute: async (args, exec) => {
      await requireSpaceRead(exec, args.id)
      const reference = await spaces(ctx).resolveWorkdir(actor(config), args.id as FaberLoomSpaceId)
      return { ref: reference.ref }
    },
    presentCall: args => ({ card: 'generic', title: 'Resolve space workdir', kind: 'other', rawInput: args }),
  }))

  ctx.tools.register(defineTool({
    name: 'faberloom_spaces_preview_link',
    description: 'Preview the audience and shared material before linking private work to a space.',
    parameters: { id: ID_PARAM },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          newlyVisibleTo: { type: 'array', required: true, items: { type: 'string' } },
          sharedContextKeys: { type: 'array', required: true, items: { type: 'string' } },
        },
      },
      render: (_args, value) => [{
        type: 'text',
        text: `Linking would show material to: ${value.newlyVisibleTo.join(', ') || 'no one'}.`,
      }],
    },
    execute: async (args, exec) => {
      await requireSpaceRead(exec, args.id)
      const preview = await spaces(ctx).previewLink(actor(config), args.id as FaberLoomSpaceId)
      return { newlyVisibleTo: [...preview.newlyVisibleTo], sharedContextKeys: [...preview.sharedContextKeys] }
    },
    presentCall: args => ({ card: 'generic', title: 'Preview space link', kind: 'other', rawInput: args }),
  }))

  ctx.tools.register(defineTool({
    name: 'faberloom_spaces_archive',
    description: 'Archive one product space the current user owns.',
    parameters: { id: ID_PARAM },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          id: { type: 'string', required: true },
          archived: { type: 'boolean', required: true },
        },
      },
      render: (_args, value) => [{ type: 'text', text: `Archived space ${value.id}.` }],
    },
    execute: async (args, exec) => {
      await requireSpaceWrite(exec, args.id)
      await requireSpaceData(exec, args.id)
      const space = await spaces(ctx).archive(actor(config), args.id as FaberLoomSpaceId)
      return { id: space.id, archived: space.archived }
    },
    presentCall: args => ({ card: 'generic', title: 'Archive product space', kind: 'other', rawInput: args }),
  }))

  ctx.tools.register(defineTool({
    name: 'faberloom_spaces_validate_source',
    description: 'Check that a commercial source (company, client, or SKU) exists in MWT.ONE for this user.',
    parameters: {
      kind: { type: 'string', required: true, enum: ['mwt-company', 'mwt-client', 'mwt-product'], description: 'Source kind.' },
      id: { type: 'string', required: true, description: 'MWT.ONE record id or SKU.' },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          valid: { type: 'boolean', required: true },
          detail: { type: 'string', required: true },
        },
      },
      render: (_args, value) => [{ type: 'text', text: value.detail }],
    },
    execute: async (args) => {
      const facts = mcpFacts(config, actor(config))
      const verdict = await validateSource(facts, { kind: args.kind, id: args.id })
      return { valid: verdict.valid, detail: verdict.detail }
    },
    presentCall: args => ({ card: 'generic', title: 'Validate MWT source', kind: 'other', rawInput: args }),
  }))

  ctx.tools.register(defineTool({
    name: 'faberloom_spaces_attach_file',
    description: 'Attach a small file (up to 1 MiB) to a product space the user manages.',
    parameters: {
      id: ID_PARAM,
      name: { type: 'string', required: true, description: 'Original file name.' },
      mediaType: { type: 'string', description: 'Media type; defaults to text/plain.' },
      contentBase64: { type: 'string', required: true, description: 'File bytes, base64-encoded.' },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          fileId: { type: 'string', required: true },
          size: { type: 'integer', required: true },
          sha256: { type: 'string', required: true },
        },
      },
      render: (_args, value) => [{ type: 'text', text: `Attached file ${value.fileId} (${String(value.size)} bytes).` }],
    },
    execute: async (args, exec) => {
      await requireSpaceWrite(exec, args.id)
      await requireSpaceData(exec, args.id)
      const file = await spaces(ctx).attachFile(actor(config), args.id as FaberLoomSpaceId, {
        name: args.name,
        mediaType: args.mediaType ?? 'text/plain',
        contentBase64: args.contentBase64,
      })
      return { fileId: file.id, size: file.size, sha256: file.sha256 }
    },
    presentCall: args => ({ card: 'generic', title: 'Attach file to space', kind: 'other', rawInput: args }),
  }))

  ctx.tools.register(defineTool({
    name: 'faberloom_spaces_list_files',
    description: 'List the files attached to a product space.',
    parameters: { id: ID_PARAM },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          files: {
            type: 'array',
            required: true,
            items: {
              type: 'object',
              additionalProperties: false,
              properties: {
                id: { type: 'string', required: true },
                name: { type: 'string', required: true },
                size: { type: 'integer', required: true },
              },
            },
          },
        },
      },
      render: (_args, value) => [{ type: 'text', text: `Files: ${value.files.map(file => file.name).join(', ') || 'none'}.` }],
    },
    execute: async (args, exec) => {
      await requireSpaceRead(exec, args.id)
      const files = await spaces(ctx).listFiles(actor(config), args.id as FaberLoomSpaceId)
      return { files: files.map(file => ({ id: file.id, name: file.name, size: file.size })) }
    },
    presentCall: args => ({ card: 'generic', title: 'List space files', kind: 'other', rawInput: args }),
  }))

  ctx.tools.register(defineTool({
    name: 'faberloom_spaces_read_file',
    description: 'Read one file attached to a product space.',
    parameters: { fileId: { type: 'string', required: true, description: 'Attached file id.' } },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          name: { type: 'string', required: true },
          mediaType: { type: 'string', required: true },
          contentBase64: { type: 'string', required: true },
        },
      },
      render: (_args, value) => [{
        type: 'text',
        text: `File ${value.name} (${value.mediaType}), ${String(Math.floor(value.contentBase64.length * 3 / 4))} bytes.`,
      }],
    },
    execute: async (args, exec) => {
      const file = await spaces(ctx).readFile(actor(config), args.fileId)
      await requireSpaceRead(exec, String(file.spaceId))
      return { name: file.name, mediaType: file.mediaType, contentBase64: file.contentBase64 }
    },
    presentCall: args => ({ card: 'generic', title: 'Read space file', kind: 'other', rawInput: args }),
  }))

  ctx.tools.register(defineTool({
    name: 'faberloom_spaces_find',
    description: 'Find product spaces by text: ranks the spaces this user may read by matching the query against their title, context, and memory. An empty query lists the most recently created readable spaces first.',
    parameters: {
      query: { type: 'string', required: true, description: 'Text to look for; an empty string lists the most recently created readable spaces.' },
      limit: { type: 'integer', description: 'Most results to return; defaults to 10.' },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          matches: {
            type: 'array',
            required: true,
            items: {
              type: 'object',
              additionalProperties: false,
              properties: {
                id: { type: 'string', required: true },
                title: { type: 'string', required: true },
                score: { type: 'integer', required: true },
                reasons: { type: 'array', required: true, items: { type: 'string' } },
              },
            },
          },
        },
      },
      render: (_args, value) => [{
        type: 'text',
        text: value.matches.length === 0
          ? 'No hay ningún Space que coincida con la búsqueda.'
          : `Spaces que coinciden: ${value.matches.map(match => `${match.title} (${match.id}, score ${String(match.score)})`).join('; ')}.`,
      }],
    },
    execute: async (args, exec) => {
      const matches = await spaces(ctx).find(actor(config), args.query, args.limit ?? 10)
      const readable = await readableSpaceIds(exec)
      const visible = readable === undefined ? matches : matches.filter(match => readable.has(String(match.id)))
      return { matches: visible.map(match => ({ id: match.id, title: match.title, score: match.score, reasons: [...match.reasons] })) }
    },
    presentCall: args => ({ card: 'generic', title: 'Find product spaces', kind: 'other', rawInput: args }),
  }))

  ctx.tools.register(defineTool({
    name: 'faberloom_spaces_reference',
    description: 'Resolve one product space by id: its effective context (inherited, minus exclusions, conflicts surfaced), its inherited memory, its attached-file metadata, its responsible agent, and the MWT directives to follow. Use it to pull another space\'s context into the current work.',
    parameters: { id: ID_PARAM },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          id: { type: 'string', required: true },
          title: { type: 'string', required: true },
          resolved: {
            type: 'array',
            required: true,
            items: {
              type: 'object',
              additionalProperties: false,
              properties: {
                key: { type: 'string', required: true },
                value: { type: 'string', required: true },
              },
            },
          },
          conflicts: { type: 'array', required: true, items: { type: 'string' } },
          memory: { type: 'array', required: true, items: { type: 'string' } },
          entries: {
            type: 'array',
            required: true,
            items: {
              type: 'object',
              additionalProperties: false,
              properties: {
                id: { type: 'string', required: true },
                title: { type: 'string', required: true },
                body: { type: 'string', required: true },
                version: { type: 'integer', required: true },
              },
            },
          },
          files: {
            type: 'array',
            required: true,
            items: {
              type: 'object',
              additionalProperties: false,
              properties: {
                name: { type: 'string', required: true },
                mediaType: { type: 'string', required: true },
                size: { type: 'integer', required: true },
              },
            },
          },
          agentId: { type: 'string', required: true },
          workspaceId: { type: 'string', required: true },
          directives: { type: 'array', required: true, items: { type: 'string' } },
        },
      },
      render: (_args, value) => [{
        type: 'text',
        text: [
          `Space ${value.title} (${value.id}).`,
          `Contexto: ${value.resolved.map(entry => `${entry.key}=${entry.value}`).join(', ') || 'ninguno'}.`,
          `Conflictos: ${value.conflicts.join(', ') || 'ninguno'}.`,
          `Memoria: ${value.memory.join(' | ') || 'ninguna'}.`,
          `Contexto curado: ${value.entries.map(entry => `${entry.title}: ${entry.body}`).join(' | ') || 'ninguno'}.`,
          `Archivos: ${value.files.map(file => `${file.name} (${file.mediaType}, ${String(file.size)} bytes)`).join(', ') || 'ninguno'}.`,
          `Agente responsable: ${value.agentId || 'ninguno'}. Workspace: ${value.workspaceId || 'ninguno'}.`,
          `Directivas: ${value.directives.join(' | ') || 'ninguna'}.`,
        ].join(' '),
      }],
    },
    execute: async (args, exec) => {
      await requireSpaceRead(exec, args.id)
      const reference = await spaces(ctx).reference(actor(config), args.id as FaberLoomSpaceId)
      return {
        id: reference.space.id,
        title: reference.space.title,
        resolved: Object.entries(reference.context.resolved).map(([key, value]) => ({ key, value })),
        conflicts: reference.context.conflicts.map(conflict => conflict.key),
        memory: reference.memory.map(entry => entry.text),
        entries: reference.entries.map(entry => ({ id: entry.id, title: entry.title, body: entry.body, version: entry.version })),
        files: reference.files.map(file => ({ name: file.name, mediaType: file.mediaType, size: file.size })),
        agentId: reference.agentId ?? '',
        workspaceId: reference.workspaceId ?? '',
        directives: [...reference.context.directives],
      }
    },
    presentCall: args => ({ card: 'generic', title: 'Reference product space', kind: 'other', rawInput: args }),
  }))

  ctx.tools.register(defineTool({
    name: 'faberloom_spaces_ask',
    description: 'Ask the agent responsible for a product space. Resolves the space context, briefs that space\'s catalog agent with its responsibility and context, runs one delegated turn, and returns the answer. One-shot by default.',
    parameters: {
      spaceId: { type: 'string', required: true, description: 'Target space id; resolve it with faberloom_spaces_find first when unknown.' },
      question: { type: 'string', required: true, description: 'What to ask the responsible agent.' },
      agentId: { type: 'string', description: 'Override the responsible agent; otherwise the space assigned agent answers.' },
      continuable: { type: 'boolean', description: 'When true, start a durable consultation and continue it later with faberloom_spaces_followup; when false (default) run one turn and return its answer.' },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          spaceId: { type: 'string', required: true },
          agentId: { type: 'string', required: true },
          answer: { type: 'string', required: true },
          childSessionId: { type: 'string', required: true },
          stopReason: { type: 'string', required: true },
        },
      },
      render: (_args, value) => [{
        type: 'text',
        text: `El agente ${value.agentId} del Space ${value.spaceId} respondió (${value.stopReason}): ${value.answer}`,
      }],
    },
    execute: async (args, exec) => {
      const parent = exec.agent
      if (parent === undefined) throw new Error('faberloom: faberloom_spaces_ask requires a calling agent')
      const runtime = ctx.get('subagents')
      if (runtime === undefined) throw new Error('faberloom: the subagents service is not mounted')
      const provider = config.askProvider ?? 'spawn'
      const providerHandle = runtime.getProvider(provider)
      if (providerHandle === undefined) {
        throw new Error(`faberloom: subagent provider "${provider}" is not registered`)
      }
      const spaceService = spaces(ctx)
      const targetSpace = await spaceService.get(actor(config), args.spaceId as FaberLoomSpaceId)
      const agentId = args.agentId ?? targetSpace.agentId
      if (agentId === undefined) {
        throw new Error('faberloom: este Space no tiene un agente responsable; asígnalo en Agentes antes de consultarlo')
      }
      const agent = await agents(ctx).getAgent(agentId as FaberLoomAgentId)
      // Authority is decided before the target's context is read: a caller that
      // cannot prove its Space, or lacks an explicit in-scope grant, is denied.
      await requireConsultation(exec, agent)
      if (args.agentId !== undefined && targetSpace.agentId !== undefined && args.agentId !== targetSpace.agentId) {
        throw new Error('faberloom: no se puede sustituir el agente responsable de un Space que ya lo tiene')
      }
      const reference = await spaceService.reference(actor(config), args.spaceId as FaberLoomSpaceId)
      const plane = ctx.get('faberloomAgentPlane')
      // The responsible agent's capability plane is enforced on the child: a
      // disabled source (MWT/SICOP MCP, open web) never reaches it.
      const planeFields = plane === undefined
        ? {}
        : planeStartFields(plane.resolve(agent, toolSourcesOf(ctx.get('tools')?.schemas() ?? [])), providerHandle.capabilities)
      const label = `Consulta al Space ${reference.space.title}`
      // A continuable consultation establishes a durable child and records it,
      // so a follow-up continues the same conversation; a one-shot run waits.
      if (args.continuable === true) {
        const started = await runtime.startContinuable({
          provider,
          label,
          request: { prompt: [{ type: 'text', text: askBrief(reference, agent, args.question) }], parent, ...planeFields },
          signal: exec.signal,
        })
        const agentRuntime = ctx.get('faberloomAgentRuntime')
        if (agentRuntime !== undefined) {
          await agentRuntime.record(actor(config).id, {
            spaceId: reference.space.id,
            callerSessionId: String(parent.session.id),
            childSessionId: String(started.childId),
            label,
          })
        }
        return {
          spaceId: reference.space.id,
          agentId,
          answer: 'Consulta continuable iniciada; continúala con faberloom_spaces_followup.',
          childSessionId: String(started.childId),
          stopReason: 'continuable',
        }
      }
      const run = await runtime.start(provider, {
        label,
        prompt: [{ type: 'text', text: askBrief(reference, agent, args.question) }],
        parent,
        signal: exec.signal,
        ...planeFields,
      } satisfies SubagentStartRequest)
      try {
        const result = await run.result
        // A run that did not complete (aborted, budget exhausted) is not an
        // answer: fail loud rather than present a partial turn as the response.
        if (result.stopReason !== 'completed') {
          throw new Error(`faberloom: el agente del Space no completó la respuesta (${result.stopReason})`)
        }
        const answer = result.output.flatMap(block => block.type === 'text' ? [block.text] : []).join('')
        return {
          spaceId: reference.space.id,
          agentId,
          answer,
          childSessionId: run.id,
          stopReason: result.stopReason,
        }
      } finally {
        await run.dispose()
      }
    },
    presentCall: args => ({ card: 'generic', title: 'Ask the space agent', kind: 'other', rawInput: args }),
  }))

  ctx.tools.register(defineTool({
    name: 'faberloom_spaces_followup',
    description: 'Continue a durable consultation with a product space agent that faberloom_spaces_ask started with continuable=true: send one more message to the same child session.',
    parameters: {
      spaceId: { type: 'string', required: true, description: 'Target space id.' },
      question: { type: 'string', required: true, description: 'What to ask next.' },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          spaceId: { type: 'string', required: true },
          childSessionId: { type: 'string', required: true },
          status: { type: 'string', required: true },
        },
      },
      render: (_args, value) => [{ type: 'text', text: `Consulta continuada con el Space ${value.spaceId} (${value.status}).` }],
    },
    execute: async (args, exec) => {
      const parent = exec.agent
      if (parent === undefined) throw new Error('faberloom: faberloom_spaces_followup requires a calling agent')
      const runtime = ctx.get('subagents')
      if (runtime === undefined) throw new Error('faberloom: the subagents service is not mounted')
      const agentRuntime = ctx.get('faberloomAgentRuntime')
      if (agentRuntime === undefined) throw new Error('faberloom: the agent runtime service is not mounted')
      const targetSpace = await spaces(ctx).get(actor(config), args.spaceId as FaberLoomSpaceId)
      if (targetSpace.agentId === undefined) {
        throw new Error('faberloom: este Space no tiene un agente responsable; asígnalo en Agentes antes de consultarlo')
      }
      const target = await agents(ctx).getAgent(targetSpace.agentId as FaberLoomAgentId)
      await requireConsultation(exec, target)
      const existing = await agentRuntime.consultation(actor(config).id, args.spaceId, String(parent.session.id))
      if (existing === undefined) {
        throw new Error('faberloom: no hay una consulta continuable con ese Space; usa faberloom_spaces_ask con continuable=true primero')
      }
      await runtime.sendMessage(parent, existing.childSessionId as SessionId, [{ type: 'text' as const, text: args.question }], { signal: exec.signal })
      return { spaceId: args.spaceId, childSessionId: existing.childSessionId, status: 'sent' }
    },
    presentCall: args => ({ card: 'generic', title: 'Follow up with the space agent', kind: 'other', rawInput: args }),
  }))

  // The explicit, versioned memory layer is opt-in: it adds permanent request
  // schema, and automatic episodic memory belongs to the external memory server.
  if (config.memoryTools === true) {
    const scopeParam = { type: 'string', enum: ['case', 'space', 'agent', 'skill', 'global'], description: 'Application scope.' } as const
    const filterParams = {
      scope: scopeParam,
      spaceId: { type: 'string', description: 'Filter by owning space id.' },
      agentId: { type: 'string', description: 'Filter by owning agent id.' },
      skill: { type: 'string', description: 'Filter by skill name.' },
      task: { type: 'string', description: 'Filter by task label.' },
    } as const
    const teachingRows = (list: readonly FaberLoomTeaching[]) => list.map(entry => ({
      id: entry.id,
      scope: entry.scope,
      text: entry.text,
      status: entry.status,
      version: entry.version,
      updatedAt: entry.updatedAt,
    }))
    const renderTeachingsText = (list: readonly { scope: string; text: string; status: string }[]): string =>
      list.length === 0 ? 'No teachings.' : list.map(entry => `${entry.scope}: ${entry.text} [${entry.status}]`).join(' | ')
    const filterOf = (args: {
      scope?: string
      spaceId?: string
      agentId?: string
      skill?: string
      task?: string
    }): { scope?: TeachingScope; spaceId?: string; agentId?: string; skill?: string; task?: string } => ({
      /* jscpd:ignore-start -- the optional filter spread repeats in the teaching create/retrieve calls */
      ...args.scope === undefined ? {} : { scope: args.scope as TeachingScope },
      ...args.spaceId === undefined ? {} : { spaceId: args.spaceId },
      ...args.agentId === undefined ? {} : { agentId: args.agentId },
      ...args.skill === undefined ? {} : { skill: args.skill },
      ...args.task === undefined ? {} : { task: args.task },
      /* jscpd:ignore-end */
    })

    ctx.tools.register(defineTool({
      name: 'faberloom_spaces_remember',
      description: 'Attach one memory entry to a product space. A sub-space with inheritance reads it too.',
      parameters: {
        id: { type: 'string', required: true, description: 'Target space id.' },
        text: { type: 'string', required: true, description: 'The remembered text.' },
      },
      output: {
        schema: {
          type: 'object',
          additionalProperties: false,
          properties: {
            id: { type: 'string', required: true },
            text: { type: 'string', required: true },
          },
        },
        render: (_args, value) => [{ type: 'text', text: `Remembered on ${value.id}: ${value.text}` }],
      },
      execute: async (args, exec) => {
        await requireSpaceWrite(exec, args.id)
        await requireSpaceData(exec, args.id)
        const entry = await spaces(ctx).remember(actor(config), args.text, [args.id as FaberLoomSpaceId])
        return { id: entry.id, text: entry.text }
      },
      presentCall: args => ({ card: 'generic', title: 'Remember on space', kind: 'other', rawInput: args }),
    }))

    ctx.tools.register(defineTool({
      name: 'faberloom_spaces_memory_list',
      description: 'List the space memory the user owns: one space\'s effective memory when id is given, otherwise every owned entry.',
      parameters: {
        id: { type: 'string', description: 'Space id; omit to list every owned entry.' },
      },
      output: {
        schema: {
          type: 'object',
          additionalProperties: false,
          properties: {
            entries: {
              type: 'array',
              required: true,
              items: {
                type: 'object',
                additionalProperties: false,
                properties: {
                  id: { type: 'string', required: true },
                  text: { type: 'string', required: true },
                  spaceIds: { type: 'array', required: true, items: { type: 'string' } },
                },
              },
            },
          },
        },
        render: (_args, value) => [{
          type: 'text',
          text: `Memory: ${value.entries.map(entry => entry.text).join(' | ') || 'none'}.`,
        }],
      },
      execute: async (args, exec) => {
        if (args.id !== undefined) await requireSpaceRead(exec, args.id)
        const readable = await readableSpaceIds(exec)
        const entries = args.id === undefined
          ? await spaces(ctx).listMemory(actor(config))
          : await spaces(ctx).effectiveMemory(actor(config), args.id as FaberLoomSpaceId)
        const visible = args.id !== undefined || readable === undefined
          ? entries
          : entries.filter(entry => entry.spaceIds.length === 0 || entry.spaceIds.some(id => readable.has(String(id))))
        return { entries: visible.map(entry => ({ id: entry.id, text: entry.text, spaceIds: [...entry.spaceIds] })) }
      },
      presentCall: args => ({ card: 'generic', title: 'List space memory', kind: 'other', rawInput: args }),
    }))

    ctx.tools.register(defineTool({
      name: 'faberloom_spaces_forget',
      description: 'Delete one space memory entry the user owns.',
      parameters: {
        memoryId: { type: 'string', required: true, description: 'Memory entry id.' },
      },
      output: {
        schema: { type: 'object', additionalProperties: false, properties: { removed: { type: 'boolean', required: true } } },
        render: (_args, value) => [{ type: 'text', text: value.removed ? 'Memory entry removed.' : 'Memory entry not found.' }],
      },
      execute: async (args, exec) => {
        const entry = (await spaces(ctx).listMemory(actor(config))).find(candidate => candidate.id === args.memoryId)
        if (entry !== undefined) {
          if (entry.spaceIds.length === 0) await requireOwnerSurface(exec, 'la memoria sin Space')
          for (const spaceId of entry.spaceIds) await requireSpaceWrite(exec, String(spaceId))
        }
        const removed = await spaces(ctx).forgetMemory(actor(config), args.memoryId)
        return { removed }
      },
      presentCall: args => ({ card: 'generic', title: 'Forget space memory', kind: 'other', rawInput: args }),
    }))

    ctx.tools.register(defineTool({
      name: 'faberloom_memory_teachings',
      description: 'List the user\'s versioned teachings, optionally filtered by scope, space, agent, skill, or task.',
      parameters: filterParams,
      /* jscpd:ignore-start -- the teaching-list output schema repeats between list and retrieve; both tools own their output contracts */
      output: {
        schema: {
          type: 'object',
          additionalProperties: false,
          properties: {
            teachings: {
              type: 'array',
              required: true,
              items: {
                type: 'object',
                additionalProperties: false,
                properties: {
                  id: { type: 'string', required: true },
                  scope: { type: 'string', required: true },
                  text: { type: 'string', required: true },
                  status: { type: 'string', required: true },
                  version: { type: 'integer', required: true },
                  updatedAt: { type: 'string', required: true },
                },
              },
            },
          },
        },
        render: (_args, value) => [{ type: 'text', text: renderTeachingsText(value.teachings) }],
      },
      /* jscpd:ignore-end */
      execute: async (args, exec) => {
        if (args.spaceId !== undefined) await requireSpaceRead(exec, args.spaceId)
        const readable = await readableSpaceIds(exec)
        const rows = await memory(ctx).listTeachings(actor(config).id, filterOf(args))
        const visible = args.spaceId !== undefined || readable === undefined
          ? rows
          : rows.filter(teaching => teaching.spaceId === null || readable.has(teaching.spaceId))
        return { teachings: teachingRows(visible) }
      },
      presentCall: args => ({ card: 'generic', title: 'List teachings', kind: 'other', rawInput: args }),
    }))

    ctx.tools.register(defineTool({
      name: 'faberloom_memory_teach',
      description: 'Record a teaching proposal. A person activates it separately; a proposal never influences a decision.',
      parameters: {
        scope: { type: 'string', required: true, enum: ['case', 'space', 'agent', 'skill', 'global'], description: 'Application scope.' },
        text: { type: 'string', required: true, description: 'The teaching text.' },
        source: { type: 'string', required: true, description: 'Where it came from: a case reference, the user, or a document.' },
        spaceId: { type: 'string', description: 'Owning space, when scoped.' },
        agentId: { type: 'string', description: 'Owning agent, when scoped.' },
        skill: { type: 'string', description: 'Owning skill, when scoped.' },
        task: { type: 'string', description: 'Task label, when scoped.' },
      },
      output: {
        schema: {
          type: 'object',
          additionalProperties: false,
          properties: {
            id: { type: 'string', required: true },
            status: { type: 'string', required: true },
            version: { type: 'integer', required: true },
          },
        },
        render: (_args, value) => [{ type: 'text', text: `Teaching ${value.id} (${value.status}, v${String(value.version)}).` }],
      },
      execute: async (args, exec) => {
        if (args.spaceId === undefined) await requireOwnerSurface(exec, 'una enseñanza global')
        else await requireSpaceWrite(exec, args.spaceId)
        // The route cannot activate, and an old client that still sends the
        // switch fails loud instead of believing it approved the lesson.
        if ((args as { active?: unknown }).active === true) {
          throw new Error('faberloom: ACTIVATION_NOT_ALLOWED — a tool call cannot activate a teaching')
        }
        const teaching = await memory(ctx).createTeaching(actor(config).id, {
          scope: args.scope,
          text: args.text,
          source: args.source,
          author: actor(config).id,
          ...args.spaceId === undefined ? {} : { spaceId: args.spaceId },
          ...args.agentId === undefined ? {} : { agentId: args.agentId },
          ...args.skill === undefined ? {} : { skill: args.skill },
          ...args.task === undefined ? {} : { task: args.task },
        })
        return { id: teaching.id, status: teaching.status, version: teaching.version }
      },
      presentCall: args => ({ card: 'generic', title: 'Record teaching', kind: 'other', rawInput: args }),
    }))

    ctx.tools.register(defineTool({
      name: 'faberloom_memory_revoke',
      description: 'Revoke one teaching so no later decision recovers it; its history stays.',
      parameters: {
        id: { type: 'string', required: true, description: 'Teaching id.' },
      },
      output: {
        schema: {
          type: 'object',
          additionalProperties: false,
          properties: {
            id: { type: 'string', required: true },
            status: { type: 'string', required: true },
          },
        },
        render: (_args, value) => [{ type: 'text', text: `Teaching ${value.id} is now ${value.status}.` }],
      },
      execute: async (args, exec) => {
        const teaching = await memory(ctx).getTeaching(args.id as FaberLoomTeachingId)
        if (teaching.ownerId !== actor(config).id) {
          throw new Error('faberloom: only the owner can revoke this teaching')
        }
        if (teaching.spaceId !== null) await requireSpaceWrite(exec, teaching.spaceId)
        else await requireOwnerSurface(exec, 'una enseñanza global')
        const revoked = await memory(ctx).revokeTeaching(actor(config).id, args.id as FaberLoomTeachingId)
        return { id: revoked.id, status: revoked.status }
      },
      presentCall: args => ({ card: 'generic', title: 'Revoke teaching', kind: 'other', rawInput: args }),
    }))

    ctx.tools.register(defineTool({
      name: 'faberloom_memory_retrieve',
      description: 'Recover the active teachings that apply to a context. A case reference records the use and returns the current version.',
      parameters: {
        ...filterParams,
        caseRef: { type: 'string', description: 'Case reference recorded as a use when the teachings are recovered.' },
      },
      output: {
        schema: {
          type: 'object',
          additionalProperties: false,
          properties: {
            teachings: {
              type: 'array',
              required: true,
              items: {
                type: 'object',
                additionalProperties: false,
                properties: {
                  id: { type: 'string', required: true },
                  scope: { type: 'string', required: true },
                  text: { type: 'string', required: true },
                  status: { type: 'string', required: true },
                  version: { type: 'integer', required: true },
                  updatedAt: { type: 'string', required: true },
                },
              },
            },
          },
        },
        render: (_args, value) => [{ type: 'text', text: renderTeachingsText(value.teachings) }],
      },
      execute: async (args, exec) => {
        if (args.spaceId !== undefined) await requireSpaceRead(exec, args.spaceId)
        const readable = await readableSpaceIds(exec)
        const rows = await memory(ctx).retrieve(actor(config).id, {
          ...filterOf(args),
          ...args.caseRef === undefined ? {} : { caseRef: args.caseRef },
        })
        const visible = args.spaceId !== undefined || readable === undefined
          ? rows
          : rows.filter(teaching => teaching.spaceId === null || readable.has(teaching.spaceId))
        return { teachings: teachingRows(visible) }
      },
      presentCall: args => ({ card: 'generic', title: 'Retrieve teachings', kind: 'other', rawInput: args }),
    }))
  }

  if (config.workflowTools === true) {
    if (prompt !== undefined) {
      ctx.effect(() => prompt.section({
        name: 'faberloom:workflows',
        order: prompt.getSectionOrder('DEPLOYMENT_PERSONA_PREFIX') + 3,
        text: 'Cuando pidan automatizar algo, constrúyelo como un grafo de Work Flow con las tools faberloom_workflows_*: crea el flujo, define el disparador con faberloom_workflows_set_trigger, añade nodos con faberloom_workflows_add_node, conéctalos con faberloom_workflows_connect, y valida con faberloom_workflows_validate antes de faberloom_workflows_activate. Usa faberloom_workflows_run_now para probarlo y faberloom_workflows_runs para leer sus ejecuciones. Además, sin que el usuario lo pida: cuando la conversación revele un flujo repetible que se pueda automatizar, propón un borrador con faberloom_workflows_propose (nombre, intent y una lista ordenada de pasos) y pídele al usuario que lo confirme; nunca actives un flujo por tu cuenta.',
      }), 'tool-faberloom: workflows prompt')
    }
    // Register the complete surface even in a bare composition; a call without
    // an injected owner still fails at execution, but the schema is visible.
    registerWorkflowTools(ctx, typeof config.ownerId === 'string' && config.ownerId.length > 0 ? actor(config) : { id: '' } as SpaceActor)
  }

  if (config.contextTools === true) {
    if (prompt !== undefined) {
      ctx.effect(() => prompt.section({
        name: 'faberloom:context',
        order: prompt.getSectionOrder('DEPLOYMENT_PERSONA_PREFIX') + 4,
        text: 'El contexto de un Workspace/Space es la memoria curada de hechos y reglas, aparte de la memoria episódica. Cuando una conversación fije un hecho, una regla o un documento que el Space deba recordar, guárdalo con faberloom_context_create (título, cuerpo y spaceId si aplica) sin que el usuario lo pida; consulta faberloom_context_list antes de duplicar, edita con faberloom_context_update, y revisa o restaura versiones con faberloom_context_versions y faberloom_context_restore. Como dueño del Space, indexa o deja privada una entrada pendiente con faberloom_context_approve o faberloom_context_reject.',
      }), 'tool-faberloom: context prompt')
    }
    registerContextTools(
      ctx,
      typeof config.ownerId === 'string' && config.ownerId.length > 0 ? actor(config) : { id: '' } as SpaceActor,
      async (exec) => {
        const agent = (exec as { agent?: unknown } | undefined)?.agent
        const service = ctx.get('faberloomSessionAgent') as
          | {
            spaceIdFor?(agent: unknown): Promise<string | undefined>
            readableSpaceIds?(agent: unknown): Promise<ReadonlySet<string> | undefined>
            writableSpaceIds?(agent: unknown): Promise<ReadonlySet<string> | undefined>
          }
          | undefined
        if (agent === undefined || service?.readableSpaceIds === undefined) {
          // A deployment without the session composition keeps the W1.1 binding
          // derived from the session's working directory.
          const binding = await callingBinding(exec)
          return binding?.spaceId === undefined
            ? undefined
            : { own: binding.spaceId, readable: undefined, writable: undefined }
        }
        return {
          own: await service.spaceIdFor?.(agent),
          readable: await service.readableSpaceIds(agent),
          writable: await service.writableSpaceIds?.(agent),
        }
      },
    )
  }

  // The workspace file tools are not opt-in: the workspace tree is core to the
  // product, and the model changes the same tree the Files panel does.
  registerWorkspaceTools(ctx)

  ctx.tools.register(defineTool({
    name: 'faberloom_models_register',
    description: 'Register an accessible model in the product model pool (provider, model, capabilities, limits, rates).',
    parameters: {
      provider: { type: 'string', required: true, description: 'Provider name.' },
      model: { type: 'string', required: true, description: 'Provider model id.' },
      capabilities: { type: 'array', description: 'Capability tags (text, vision, tools).', items: { type: 'string' } },
      contextWindow: { type: 'integer', description: 'Context window in tokens.' },
      inputPerMillion: { type: 'number', description: 'Input price per million tokens.' },
      outputPerMillion: { type: 'number', description: 'Output price per million tokens.' },
      currency: { type: 'string', description: 'Rate currency.' },
      available: { type: 'boolean', description: 'Whether the provider is reachable now.' },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: { id: { type: 'string', required: true }, provider: { type: 'string', required: true } },
      },
      render: (_args, value) => [{ type: 'text', text: `Registered model ${value.id} (${value.provider}).` }],
    },
    execute: async (args, exec) => {
      await requireOwnerSurface(exec, 'el catálogo global de modelos')
      const model = await agents(ctx).registerModel({
        provider: args.provider,
        model: args.model,
        ...args.capabilities === undefined ? {} : { capabilities: args.capabilities },
        ...args.contextWindow === undefined ? {} : { contextWindow: args.contextWindow },
        ...args.inputPerMillion === undefined ? {} : { inputPerMillion: args.inputPerMillion },
        ...args.outputPerMillion === undefined ? {} : { outputPerMillion: args.outputPerMillion },
        ...args.currency === undefined ? {} : { currency: args.currency },
        ...args.available === undefined ? {} : { available: args.available },
      })
      return { id: model.id, provider: model.provider }
    },
    presentCall: args => ({ card: 'generic', title: 'Register model', kind: 'other', rawInput: args }),
  }))

  ctx.tools.register(defineTool({
    name: 'faberloom_models_list',
    description: 'List the models in the product pool.',
    parameters: {},
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          models: {
            type: 'array',
            required: true,
            items: {
              type: 'object',
              additionalProperties: false,
              properties: {
                id: { type: 'string', required: true },
                provider: { type: 'string', required: true },
                model: { type: 'string', required: true },
                available: { type: 'boolean', required: true },
              },
            },
          },
        },
      },
      render: (_args, value) => [{ type: 'text', text: `Models: ${value.models.map(model => model.model).join(', ') || 'none'}.` }],
    },
    execute: async () => {
      const models = await agents(ctx).listModels()
      return { models: models.map(model => ({ id: model.id, provider: model.provider, model: model.model, available: model.available })) }
    },
    presentCall: () => ({ card: 'generic', title: 'List models', kind: 'other', rawInput: {} }),
  }))

  ctx.tools.register(defineTool({
    name: 'faberloom_agents_create',
    description: 'Create a product agent from scratch, from the pool, or from a task, with its model policy.',
    parameters: {
      name: { type: 'string', required: true, description: 'Agent name.' },
      responsibility: { type: 'string', required: true, description: 'What the agent is responsible for.' },
      origin: { type: 'string', enum: ['scratch', 'pool', 'task'], description: 'Creation route.' },
      spaceId: { type: 'string', description: 'Owning space id.' },
      skills: { type: 'array', description: 'Skill names.', items: { type: 'string' } },
      tools: { type: 'array', description: 'Tool names the agent may execute.', items: { type: 'string' } },
      webAccess: { type: 'boolean', description: 'Whether the agent may use the open web; defaults to false.' },
      mwtMcp: { type: 'boolean', description: 'Whether the agent may use the MWT.ONE MCP; defaults to true.' },
      sicopMcp: { type: 'boolean', description: 'Whether the agent may use the SICOP MCP; defaults to true.' },
      ...POLICY_PARAMS,
    },
    /* jscpd:ignore-start -- the id/version output schema repeats between agent create and update; each tool owns its render text */
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: { id: { type: 'string', required: true }, version: { type: 'integer', required: true } },
      },
      render: (_args, value) => [{ type: 'text', text: `Created agent ${value.id} (v${String(value.version)}).` }],
    },
    /* jscpd:ignore-end */
    execute: async (args, exec) => {
      const scoped = await requireAgentCreation(exec, args)
      const policy = policyFromArgs(args)
      const agent = await agents(ctx).createAgent({
        name: args.name,
        responsibility: args.responsibility,
        ...args.origin === undefined ? {} : { origin: args.origin },
        ...scoped.spaceId === undefined ? {} : { spaceId: scoped.spaceId },
        ...args.skills === undefined ? {} : { skills: args.skills },
        ...args.tools === undefined ? {} : { tools: args.tools },
        ...args.webAccess === undefined ? {} : { webAccess: args.webAccess },
        ...args.mwtMcp === undefined ? {} : { mwtMcp: args.mwtMcp },
        ...args.sicopMcp === undefined ? {} : { sicopMcp: args.sicopMcp },
        ...policy === undefined ? {} : { policy },
      })
      return { id: agent.id, version: agent.version }
    },
    presentCall: args => ({ card: 'generic', title: 'Create agent', kind: 'other', rawInput: args }),
  }))

  ctx.tools.register(defineTool({
    name: 'faberloom_agents_list',
    description: 'List the product agent catalog.',
    parameters: {},
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          agents: {
            type: 'array',
            required: true,
            items: {
              type: 'object',
              additionalProperties: false,
              properties: {
                id: { type: 'string', required: true },
                name: { type: 'string', required: true },
                active: { type: 'boolean', required: true },
                version: { type: 'integer', required: true },
              },
            },
          },
        },
      },
      render: (_args, value) => [{ type: 'text', text: `Agents: ${value.agents.map(agent => agent.name).join(', ') || 'none'}.` }],
    },
    execute: async (_args, exec) => {
      const list = await agents(ctx).listAgents()
      const readable = await readableSpaceIds(exec)
      const visible = readable === undefined
        ? list
        : list.filter(agent => agent.spaceId === undefined || readable.has(agent.spaceId))
      return { agents: visible.map(agent => ({ id: agent.id, name: agent.name, active: agent.active, version: agent.version })) }
    },
    presentCall: () => ({ card: 'generic', title: 'List agents', kind: 'other', rawInput: {} }),
  }))

  ctx.tools.register(defineTool({
    name: 'faberloom_agents_update',
    description: 'Edit a product agent: responsibility, skills, tools, subagents, lessons, and model policy.',
    parameters: {
      id: ID_PARAM,
      name: { type: 'string', description: 'New name.' },
      responsibility: { type: 'string', description: 'New responsibility.' },
      skills: { type: 'array', description: 'New skill names.', items: { type: 'string' } },
      tools: { type: 'array', description: 'New tool names.', items: { type: 'string' } },
      webAccess: { type: 'boolean', description: 'Whether the agent may use the open web.' },
      mwtMcp: { type: 'boolean', description: 'Whether the agent may use the MWT.ONE MCP.' },
      sicopMcp: { type: 'boolean', description: 'Whether the agent may use the SICOP MCP.' },
      lessons: { type: 'array', description: 'New portable teachings.', items: { type: 'string' } },
      subagents: {
        type: 'array',
        description: 'Named persistent subagents.',
        items: {
          type: 'object',
          additionalProperties: false,
          properties: {
            name: { type: 'string', required: true },
            agentId: { type: 'string', required: true },
          },
        },
      },
      ...POLICY_PARAMS,
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: { id: { type: 'string', required: true }, version: { type: 'integer', required: true } },
      },
      render: (_args, value) => [{ type: 'text', text: `Updated agent ${value.id} to v${String(value.version)}.` }],
    },
    execute: async (args, exec) => {
      await requireAgentWrite(exec, args.id)
      const authority = args.tools !== undefined || args.webAccess !== undefined || args.mwtMcp !== undefined
        || args.sicopMcp !== undefined || args.subagents !== undefined || policyFromArgs(args) !== undefined
      await requireActingAgent(exec, args.id, authority)
      const policy = policyFromArgs(args)
      const agent = await agents(ctx).updateAgent(args.id as FaberLoomAgentId, {
        ...args.name === undefined ? {} : { name: args.name },
        ...args.responsibility === undefined ? {} : { responsibility: args.responsibility },
        ...args.skills === undefined ? {} : { skills: args.skills },
        ...args.tools === undefined ? {} : { tools: args.tools },
        ...args.webAccess === undefined ? {} : { webAccess: args.webAccess },
        ...args.mwtMcp === undefined ? {} : { mwtMcp: args.mwtMcp },
        ...args.sicopMcp === undefined ? {} : { sicopMcp: args.sicopMcp },
        ...args.lessons === undefined ? {} : { lessons: args.lessons },
        ...args.subagents === undefined
          ? {}
          : { subagents: args.subagents.map(entry => ({ name: entry.name, agentId: entry.agentId as FaberLoomAgentId })) },
        ...policy === undefined ? {} : { policy },
      })
      return { id: agent.id, version: agent.version }
    },
    presentCall: args => ({ card: 'generic', title: 'Update agent', kind: 'other', rawInput: args }),
  }))

  ctx.tools.register(defineTool({
    name: 'faberloom_agents_duplicate',
    description: 'Duplicate a product agent: configuration plus explicitly selected lessons, never its confidence.',
    parameters: {
      id: ID_PARAM,
      name: { type: 'string', required: true, description: 'Name for the copy.' },
      spaceId: { type: 'string', description: 'Owning space id for the copy.' },
      lessons: { type: 'array', description: 'Portable teachings to copy.', items: { type: 'string' } },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: { id: { type: 'string', required: true } },
      },
      render: (_args, value) => [{ type: 'text', text: `Duplicated agent as ${value.id}.` }],
    },
    execute: async (args, exec) => {
      await requireAgentWrite(exec, args.id)
      await requireActingAgent(exec, args.id)
      const binding = await callingBinding(exec)
      if (binding === undefined) {
        if (args.spaceId === undefined) await requireOwnerSurface(exec, 'un agente global')
        else await requireSpaceWrite(exec, args.spaceId)
      }
      if (binding !== undefined) {
        if (args.spaceId !== undefined && args.spaceId !== binding.spaceId) {
          throw new Error('faberloom: el agente no puede duplicar en otro espacio')
        }
        if (binding.spaceId === undefined) {
          throw new Error('faberloom: no se pudo verificar el espacio del llamador; la duplicación se deniega')
        }
      }
      const spaceId = binding?.spaceId ?? args.spaceId
      const copy = await agents(ctx).duplicateAgent(args.id as FaberLoomAgentId, {
        name: args.name,
        ...spaceId === undefined ? {} : { spaceId },
        ...args.lessons === undefined ? {} : { lessons: args.lessons },
      })
      return { id: copy.id }
    },
    presentCall: args => ({ card: 'generic', title: 'Duplicate agent', kind: 'other', rawInput: args }),
  }))

  ctx.tools.register(defineTool({
    name: 'faberloom_agents_deactivate',
    description: 'Deactivate a product agent; the record stays in the catalog.',
    parameters: { id: ID_PARAM },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: { id: { type: 'string', required: true }, active: { type: 'boolean', required: true } },
      },
      render: (_args, value) => [{ type: 'text', text: `Agent ${value.id} active=${String(value.active)}.` }],
    },
    execute: async (args, exec) => {
      await requireAgentWrite(exec, args.id)
      await requireActingAgent(exec, args.id)
      const agent = await agents(ctx).deactivateAgent(args.id as FaberLoomAgentId)
      return { id: agent.id, active: agent.active }
    },
    presentCall: args => ({ card: 'generic', title: 'Deactivate agent', kind: 'other', rawInput: args }),
  }))

  ctx.tools.register(defineTool({
    name: 'faberloom_agents_resolve_model',
    description: 'Resolve the effective model for a task under the agent policy and shared budget.',
    parameters: {
      id: ID_PARAM,
      task: { type: 'string', required: true, description: 'Task label.' },
      providerDown: { type: 'boolean', description: 'Whether the primary provider is unavailable.' },
      condition: { type: 'string', description: 'A met escalation condition.' },
      spent: { type: 'number', description: 'Estimated cost already spent in the execution.' },
      attempted: { type: 'integer', description: 'Attempts already made.' },
      escalated: { type: 'integer', description: 'Escalations already used.' },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          status: { type: 'string', required: true },
          modelId: { type: 'string', required: true },
          reason: { type: 'string', required: true },
          policyVersion: { type: 'integer', required: true },
        },
      },
      render: (_args, value) => [{ type: 'text', text: `Resolve: ${value.status} (${value.reason}) model=${value.modelId}.` }],
    },
    execute: async (args, exec) => {
      await requireAgentRead(exec, args.id)
      const result = await agents(ctx).resolveModel(args.id as FaberLoomAgentId, {
        task: args.task,
        ...args.providerDown === undefined ? {} : { providerDown: args.providerDown },
        ...args.condition === undefined ? {} : { condition: args.condition },
        ...args.spent === undefined ? {} : { spent: args.spent },
        ...args.attempted === undefined ? {} : { attempted: args.attempted },
        ...args.escalated === undefined ? {} : { escalated: args.escalated },
      })
      return { status: result.status, modelId: result.modelId ?? '', reason: result.reason, policyVersion: result.policyVersion }
    },
    presentCall: args => ({ card: 'generic', title: 'Resolve model', kind: 'other', rawInput: args }),
  }))

  ctx.tools.register(defineTool({
    name: 'faberloom_agents_recommend_model',
    description: 'Recommend an accessible model by cost per useful result, with explicit uncertainty.',
    parameters: {
      capabilities: { type: 'array', description: 'Required capability tags.', items: { type: 'string' } },
      minContextWindow: { type: 'integer', description: 'Minimum context window.' },
      task: { type: 'string', description: 'Task label to weight evidence.' },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          recommended: { type: 'string', required: true },
          uncertainty: { type: 'array', required: true, items: { type: 'string' } },
        },
      },
      render: (_args, value) => [{
        type: 'text',
        text: `Recommended: ${value.recommended || 'none'}; uncertainty: ${String(value.uncertainty.length)}.`,
      }],
    },
    execute: async (args) => {
      const result = await agents(ctx).recommendModel({
        ...args.capabilities === undefined ? {} : { capabilities: args.capabilities },
        ...args.minContextWindow === undefined ? {} : { minContextWindow: args.minContextWindow },
        ...args.task === undefined ? {} : { task: args.task },
      })
      return { recommended: result.recommended ?? '', uncertainty: [...result.uncertainty] }
    },
    presentCall: args => ({ card: 'generic', title: 'Recommend model', kind: 'other', rawInput: args }),
  }))

  ctx.tools.register(defineTool({
    name: 'faberloom_agents_record_outcome',
    description: 'Record one human outcome (approved or corrected) for an agent/model/task.',
    parameters: {
      id: ID_PARAM,
      task: { type: 'string', required: true, description: 'Task label.' },
      modelId: { type: 'string', required: true, description: 'Model that produced the result.' },
      outcome: { type: 'string', required: true, enum: ['approved', 'corrected'], description: 'Approved unchanged or corrected.' },
      cost: { type: 'number', description: 'Real cost of the attempt, when known.' },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: { id: { type: 'string', required: true } },
      },
      render: (_args, value) => [{ type: 'text', text: `Recorded outcome ${value.id}.` }],
    },
    execute: async (args, exec) => {
      await requireAgentWrite(exec, args.id)
      const outcome = await agents(ctx).recordOutcome({
        agentId: args.id as FaberLoomAgentId,
        task: args.task,
        modelId: args.modelId as FaberLoomModelId,
        outcome: args.outcome,
        ...args.cost === undefined ? {} : { cost: args.cost },
      })
      return { id: outcome.id }
    },
    presentCall: args => ({ card: 'generic', title: 'Record outcome', kind: 'other', rawInput: args }),
  }))

  ctx.tools.register(defineTool({
    name: 'faberloom_agents_evidence',
    description: 'Read contextual performance (approvals, corrections, correction rate, cost per useful result).',
    parameters: {
      id: { type: 'string', description: 'Agent id filter.' },
      task: { type: 'string', description: 'Task filter.' },
      modelId: { type: 'string', description: 'Model filter.' },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          uses: { type: 'integer', required: true },
          approved: { type: 'integer', required: true },
          corrected: { type: 'integer', required: true },
        },
      },
      render: (_args, value) => [{
        type: 'text',
        text: `Evidence: ${String(value.approved)} approved, ${String(value.corrected)} corrected of ${String(value.uses)}.`,
      }],
    },
    execute: async (args, exec) => {
      if (args.id === undefined) await requireOwnerSurface(exec, 'la evidencia global')
      else await requireAgentRead(exec, args.id)
      const summary = await agents(ctx).evidence({
        ...args.id === undefined ? {} : { agentId: args.id as FaberLoomAgentId },
        ...args.task === undefined ? {} : { task: args.task },
        ...args.modelId === undefined ? {} : { modelId: args.modelId as FaberLoomModelId },
      })
      return { uses: summary.uses, approved: summary.approved, corrected: summary.corrected }
    },
    presentCall: args => ({ card: 'generic', title: 'Read evidence', kind: 'other', rawInput: args }),
  }))

  ctx.tools.register(defineTool({
    name: 'faberloom_agents_delegate',
    description: 'Delegate a task to a named subagent inside the parent shared budget.',
    parameters: {
      id: ID_PARAM,
      subagent: { type: 'string', required: true, description: 'Subagent name on the parent agent.' },
      task: { type: 'string', required: true, description: 'Task label.' },
      spent: { type: 'number', description: 'Estimated cost already spent by the execution.' },
      condition: { type: 'string', description: 'A met escalation condition.' },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          status: { type: 'string', required: true },
          modelId: { type: 'string', required: true },
          reason: { type: 'string', required: true },
        },
      },
      render: (_args, value) => [{ type: 'text', text: `Delegate: ${value.status} (${value.reason}) model=${value.modelId}.` }],
    },
    execute: async (args, exec) => {
      await requireActingAgent(exec, args.id)
      const result = await agents(ctx).delegate(args.id as FaberLoomAgentId, {
        subagent: args.subagent,
        task: args.task,
        ...args.spent === undefined ? {} : { spent: args.spent },
        ...args.condition === undefined ? {} : { condition: args.condition },
      })
      return { status: result.status, modelId: result.modelId ?? '', reason: result.reason }
    },
    presentCall: args => ({ card: 'generic', title: 'Delegate to subagent', kind: 'other', rawInput: args }),
  }))

  ctx.tools.register(defineTool({
    name: 'faberloom_models_sync_pool',
    description: 'Reconcile pool availability with the live harness provider routes.',
    parameters: {},
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: { checked: { type: 'integer', required: true }, available: { type: 'integer', required: true } },
      },
      render: (_args, value) => [{ type: 'text', text: `Pool: ${String(value.available)}/${String(value.checked)} available.` }],
    },
    execute: async (_args, exec) => {
      await requireOwnerSurface(exec, 'el pool global de modelos')
      return await agents(ctx).syncPool()
    },
    presentCall: () => ({ card: 'generic', title: 'Sync model pool', kind: 'other', rawInput: {} }),
  }))

  ctx.tools.register(defineTool({
    name: 'faberloom_agents_execute_tool',
    description: 'Execute a registered tool for an agent, enforcing its tool allowlist.',
    parameters: {
      id: ID_PARAM,
      tool: { type: 'string', required: true, description: 'Registered tool name.' },
      args: { type: 'json', description: 'Tool arguments.' },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: { toolName: { type: 'string', required: true }, result: { type: 'string', required: true } },
      },
      render: (_args, value) => [{ type: 'text', text: `Tool ${value.toolName} -> ${value.result}` }],
    },
    execute: async (args, exec) => {
      await requireActingAgent(exec, args.id)
      const executed = await agents(ctx).executeTool(args.id as FaberLoomAgentId, args.tool, args.args)
      return { toolName: executed.toolName, result: JSON.stringify(executed.result ?? null) }
    },
    presentCall: args => ({ card: 'generic', title: 'Execute agent tool', kind: 'other', rawInput: args }),
  }))

  ctx.tools.register(defineTool({
    name: 'faberloom_agents_run_subagent',
    description: 'Run a one-shot temporary subagent inside the parent budget and tool allowlist; not stored in the catalog.',
    parameters: {
      id: ID_PARAM,
      name: { type: 'string', required: true, description: 'Temporary subagent name.' },
      responsibility: { type: 'string', required: true, description: 'Responsibility for this run.' },
      primary: { type: 'string', required: true, description: 'Model the temporary subagent uses.' },
      task: { type: 'string', required: true, description: 'Task label.' },
      tool: { type: 'string', description: 'Executable tool to run, when the run performs an action.' },
      args: { type: 'json', description: 'Tool arguments.' },
      spent: { type: 'number', description: 'Estimated cost already spent by the parent execution.' },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          status: { type: 'string', required: true },
          reason: { type: 'string', required: true },
          modelId: { type: 'string', required: true },
        },
      },
      render: (_args, value) => [{ type: 'text', text: `Temporary subagent: ${value.status} (${value.reason}).` }],
    },
    execute: async (args, exec) => {
      await requireActingAgent(exec, args.id)
      const result = await agents(ctx).runTemporarySubagent(args.id as FaberLoomAgentId, {
        name: args.name,
        responsibility: args.responsibility,
        primary: args.primary as FaberLoomModelId,
        task: args.task,
        ...args.tool === undefined ? {} : { tool: args.tool },
        ...args.args === undefined ? {} : { args: args.args },
        ...args.spent === undefined ? {} : { spent: args.spent },
      })
      return { status: result.status, reason: result.reason, modelId: result.modelId ?? '' }
    },
    presentCall: args => ({ card: 'generic', title: 'Run temporary subagent', kind: 'other', rawInput: args }),
  }))

  ctx.tools.register(defineTool({
    name: 'faberloom_routines_create',
    description: 'Create a product routine (version 1) and activate it when its definition is valid; pass draft=true to keep it as a draft.',
    parameters: {
      name: { type: 'string', required: true, description: 'Routine name.' },
      definition: {
        type: 'json',
        required: true,
        description: 'RoutineDefinition: {intent, triggers:[{kind:"manual"|"email"|"recurrence"|"event"|"date", match?}], steps:[{id, instruction, handler:"agent"|"mcp"|"wait"|"email.send"|"email.followup"|"email.extract-spreadsheet-link"|"backup", dependsOn?:string[], effect?:boolean}], expectedResult, permissions?:string[], failurePolicy:"stop"|"continue"|"review"}. Use handler "agent" for a manual instruction; external writes need effect:true.',
      },
      spaceId: { type: 'string', description: 'Space (Workspace) the routine belongs to; omit for the personal scope.' },
      draft: { type: 'boolean', description: 'Keep the new routine as a draft instead of activating it.' },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          id: { type: 'string', required: true },
          version: { type: 'integer', required: true },
          status: { type: 'string', required: true },
          problem: { type: 'string' },
          cloud: CLOUD_PROFILE_SCHEMA,
        },
      },
      render: (_args, value) => [{
        type: 'text',
        text: `Routine ${value.id} v${String(value.version)} is ${value.status}${value.problem === undefined ? '' : ` (${value.problem})`}. ${value.cloud.note}`,
      }],
    },
    execute: async (args) => {
      const service = routines(ctx)
      const routine = await service.createRoutine(actor(config).id, routineInputFromArgs(args))
      const cloud = routineCloud(routine.definition)
      if (args.draft === true) return { id: routine.id, version: routine.version, status: routine.status, cloud }
      try {
        const active = await service.activateRoutine(actor(config).id, routine.id)
        return { id: routine.id, version: routine.version, status: active.status, cloud }
      } catch (error) {
        return {
          id: routine.id,
          version: routine.version,
          status: routine.status,
          problem: error instanceof Error ? error.message : String(error),
          cloud,
        }
      }
    },
    presentCall: args => ({ card: 'generic', title: 'Create routine', kind: 'other', rawInput: args }),
  }))

  ctx.tools.register(defineTool({
    name: 'faberloom_routines_update',
    description: 'Edit a product routine, producing a new version; running executions keep their version.',
    parameters: {
      id: ID_PARAM,
      name: { type: 'string', required: true, description: 'Routine name.' },
      definition: { type: 'json', required: true, description: 'The new RoutineDefinition.' },
      spaceId: { type: 'string', description: 'Space (Workspace) the routine belongs to; omit to keep the current one.' },
    },
    output: {
      schema: { type: 'object', additionalProperties: false, properties: { id: { type: 'string', required: true }, version: { type: 'integer', required: true }, cloud: CLOUD_PROFILE_SCHEMA } },
      render: (_args, value) => [{ type: 'text', text: `Routine ${value.id} now v${String(value.version)}. ${value.cloud.note}` }],
    },
    execute: async (args) => {
      const routine = await routines(ctx).updateRoutine(actor(config).id, args.id as FaberLoomRoutineId, routineInputFromArgs(args))
      return { id: routine.id, version: routine.version, cloud: routineCloud(routine.definition) }
    },
    presentCall: args => ({ card: 'generic', title: 'Update routine', kind: 'other', rawInput: args }),
  }))

  ctx.tools.register(defineTool({
    name: 'faberloom_routines_activate',
    description: 'Validate and activate a product routine.',
    parameters: { id: ID_PARAM },
    /* jscpd:ignore-start -- the id/status output schema repeats between routine activate and pause; each tool owns its execute body */
    output: {
      schema: { type: 'object', additionalProperties: false, properties: { id: { type: 'string', required: true }, status: { type: 'string', required: true } } },
      render: (_args, value) => [{ type: 'text', text: `Routine ${value.id} is ${value.status}.` }],
    },
    /* jscpd:ignore-end */
    execute: async (args) => {
      // Activation is authoring, not an external effect: the owner asked for a
      // routine and the engine still checks a grant before every effect step.
      const routine = await routines(ctx).activateRoutine(actor(config).id, args.id as FaberLoomRoutineId)
      return { id: routine.id, status: routine.status }
    },
    presentCall: args => ({ card: 'generic', title: 'Activate routine', kind: 'other', rawInput: args }),
  }))

  ctx.tools.register(defineTool({
    name: 'faberloom_routines_pause',
    description: 'Pause a product routine.',
    parameters: { id: ID_PARAM },
    output: {
      schema: { type: 'object', additionalProperties: false, properties: { id: { type: 'string', required: true }, status: { type: 'string', required: true } } },
      render: (_args, value) => [{ type: 'text', text: `Routine ${value.id} is ${value.status}.` }],
    },
    execute: async (args) => {
      const routine = await routines(ctx).pauseRoutine(actor(config).id, args.id as FaberLoomRoutineId)
      return { id: routine.id, status: routine.status }
    },
    presentCall: args => ({ card: 'generic', title: 'Pause routine', kind: 'other', rawInput: args }),
  }))

  ctx.tools.register(defineTool({
    name: 'faberloom_routines_list',
    description: 'List the current user product routines.',
    parameters: {},
    output: {
      schema: {
        type: 'object', additionalProperties: false,
        properties: {
          routines: {
            type: 'array', required: true,
            items: {
              type: 'object', additionalProperties: false,
              properties: {
                id: { type: 'string', required: true },
                name: { type: 'string', required: true },
                status: { type: 'string', required: true },
                version: { type: 'integer', required: true },
                cloud: CLOUD_PROFILE_SCHEMA,
              },
            },
          },
        },
      },
      render: (_args, value) => [{ type: 'text', text: `Routines: ${value.routines.map(routine => routine.name).join(', ') || 'none'}.` }],
    },
    execute: async () => {
      const list = await routines(ctx).listRoutines(actor(config).id)
      return {
        routines: list.map(routine => ({
          id: routine.id, name: routine.name, status: routine.status, version: routine.version,
          cloud: routineCloud(routine.definition),
        })),
      }
    },
    presentCall: () => ({ card: 'generic', title: 'List routines', kind: 'other', rawInput: {} }),
  }))

  ctx.tools.register(defineTool({
    name: 'faberloom_routines_version',
    description: 'Read one stored routine version definition.',
    parameters: {
      id: ID_PARAM,
      version: { type: 'integer', required: true, description: 'Routine version.' },
    },
    output: {
      schema: { type: 'object', additionalProperties: false, properties: { definition: { type: 'string', required: true } } },
      render: (_args, value) => [{ type: 'text', text: value.definition.slice(0, 200) }],
    },
    execute: async (args) => {
      const definition = await routines(ctx).getRoutineVersion(args.id as FaberLoomRoutineId, args.version)
      return { definition: JSON.stringify(definition) }
    },
    presentCall: args => ({ card: 'generic', title: 'Read routine version', kind: 'other', rawInput: args }),
  }))

  ctx.tools.register(defineTool({
    name: 'faberloom_executions_start',
    description: 'Start one execution of an active routine, deduping by idempotency key.',
    parameters: {
      routineId: { type: 'string', required: true, description: 'Active routine id.' },
      idempotencyKey: { type: 'string', required: true, description: 'Key that dedupes repeated starts.' },
      channel: { type: 'string', description: 'Starting channel label.' },
    },
    output: {
      schema: {
        type: 'object', additionalProperties: false,
        properties: {
          id: { type: 'string', required: true },
          status: { type: 'string', required: true },
          deduped: { type: 'boolean', required: true },
        },
      },
      render: (_args, value) => [{ type: 'text', text: `Execution ${value.id} ${value.status}${value.deduped ? ' (deduped)' : ''}.` }],
    },
    execute: async (args) => {
      // Starting is a trigger, not the effect itself: each effectful step still
      // checks its own grant before it is allowed to touch the outside world.
      const started = await routines(ctx).startExecution({
        routineId: args.routineId as FaberLoomRoutineId,
        idempotencyKey: args.idempotencyKey,
        channel: args.channel ?? 'mcp',
      })
      return { id: started.execution.id, status: started.execution.status, deduped: started.deduped }
    },
    presentCall: args => ({ card: 'generic', title: 'Start execution', kind: 'other', rawInput: args }),
  }))

  ctx.tools.register(defineTool({
    name: 'faberloom_executions_tick',
    description: 'Deliver events to waiting executions (persistent dispatcher tick).',
    parameters: { events: { type: 'json', required: true, description: 'Array of IngestEvent.' } },
    output: {
      schema: { type: 'object', additionalProperties: false, properties: { resumed: { type: 'array', required: true, items: { type: 'string' } } } },
      render: (_args, value) => [{ type: 'text', text: `Resumed ${String(value.resumed.length)} execution(s).` }],
    },
    execute: async (args) => {
      const result = await routines(ctx).tick({ events: args.events as unknown as IngestEvent[] })
      return { resumed: result.resumed.map(id => String(id)) }
    },
    presentCall: args => ({ card: 'generic', title: 'Tick dispatcher', kind: 'other', rawInput: args }),
  }))

  ctx.tools.register(defineTool({
    name: 'faberloom_executions_list',
    description: 'List executions, optionally by routine or status.',
    parameters: {
      routineId: { type: 'string', description: 'Routine filter.' },
      status: { type: 'string', description: 'Status filter.' },
    },
    output: {
      schema: {
        type: 'object', additionalProperties: false,
        properties: {
          executions: {
            type: 'array', required: true,
            items: {
              type: 'object', additionalProperties: false,
              properties: {
                id: { type: 'string', required: true },
                status: { type: 'string', required: true },
                routineVersion: { type: 'integer', required: true },
              },
            },
          },
        },
      },
      render: (_args, value) => [{ type: 'text', text: `Executions: ${String(value.executions.length)}.` }],
    },
    execute: async (args) => {
      const list = await routines(ctx).listExecutions({
        ...args.routineId === undefined ? {} : { routineId: args.routineId as FaberLoomRoutineId },
        ...args.status === undefined ? {} : { status: args.status as ExecutionStatus },
      })
      return {
        executions: list.map(execution => ({ id: execution.id, status: execution.status, routineVersion: execution.routineVersion })),
      }
    },
    presentCall: args => ({ card: 'generic', title: 'List executions', kind: 'other', rawInput: args }),
  }))

  ctx.tools.register(defineTool({
    name: 'faberloom_executions_get',
    description: 'Read one execution with its steps and evidence.',
    parameters: { id: ID_PARAM },
    output: {
      schema: { type: 'object', additionalProperties: false, properties: { status: { type: 'string', required: true }, reason: { type: 'string', required: true } } },
      render: (_args, value) => [{ type: 'text', text: `Execution ${value.status}${value.reason === '' ? '' : ` (${value.reason})`}.` }],
    },
    execute: async (args) => {
      const execution = await routines(ctx).getExecution(args.id as FaberLoomExecutionId)
      return { status: execution.status, reason: execution.reason ?? '' }
    },
    presentCall: args => ({ card: 'generic', title: 'Read execution', kind: 'other', rawInput: args }),
  }))

  ctx.tools.register(defineTool({
    name: 'faberloom_executions_reconcile',
    description: 'Reconcile an execution whose effect stayed pending.',
    parameters: { id: ID_PARAM },
    output: {
      schema: { type: 'object', additionalProperties: false, properties: { status: { type: 'string', required: true }, reason: { type: 'string', required: true } } },
      render: (_args, value) => [{ type: 'text', text: `Execution ${value.status} (${value.reason || 'ok'}).` }],
    },
    execute: async (args) => {
      const execution = await routines(ctx).reconcile(args.id as FaberLoomExecutionId)
      return { status: execution.status, reason: execution.reason ?? '' }
    },
    presentCall: args => ({ card: 'generic', title: 'Reconcile execution', kind: 'other', rawInput: args }),
  }))

  ctx.tools.register(defineTool({
    name: 'faberloom_executions_cancel_effect',
    description: 'Cancel a pending effect so an obsolete draft is not applied.',
    parameters: {
      id: ID_PARAM,
      stepId: { type: 'string', required: true, description: 'Step owning the effect.' },
    },
    output: {
      schema: { type: 'object', additionalProperties: false, properties: { cancelled: { type: 'boolean', required: true } } },
      render: (_args, value) => [{ type: 'text', text: `Effect cancelled: ${String(value.cancelled)}.` }],
    },
    execute: async args => ({ cancelled: await routines(ctx).cancelEffect(args.id as FaberLoomExecutionId, args.stepId) }),
    presentCall: args => ({ card: 'generic', title: 'Cancel execution effect', kind: 'other', rawInput: args }),
  }))

  ctx.tools.register(defineTool({
    name: 'faberloom_executions_migrate',
    description: 'Migrate an execution to a newer routine version, preserving completed steps.',
    parameters: {
      id: ID_PARAM,
      version: { type: 'integer', required: true, description: 'Target routine version.' },
      confirm: { type: 'boolean', description: 'Must be true to apply the migration.' },
    },
    output: {
      schema: {
        type: 'object', additionalProperties: false,
        properties: {
          routineVersion: { type: 'integer', required: true },
          preserved: { type: 'array', required: true, items: { type: 'string' } },
          added: { type: 'array', required: true, items: { type: 'string' } },
        },
      },
      render: (_args, value) => [{ type: 'text', text: `Migrated to v${String(value.routineVersion)} (+${String(value.added.length)} steps).` }],
    },
    execute: async (args) => {
      const plan = await routines(ctx).previewMigration(args.id as FaberLoomExecutionId, args.version)
      if (args.confirm !== true) return { routineVersion: plan.fromVersion, preserved: [...plan.preserved], added: [...plan.added] }
      const execution = await routines(ctx).migrate(args.id as FaberLoomExecutionId, args.version)
      return { routineVersion: execution.routineVersion, preserved: [...plan.preserved], added: [...plan.added] }
    },
    presentCall: args => ({ card: 'generic', title: 'Migrate execution', kind: 'other', rawInput: args }),
  }))

  ctx.tools.register(defineTool({
    name: 'faberloom_sources_register',
    description: 'Register a per-user event source and return its ingest token.',
    parameters: {
      kind: { type: 'string', required: true, enum: ['email', 'webhook'], description: 'Source kind.' },
      label: { type: 'string', required: true, description: 'Display label.' },
    },
    output: {
      schema: { type: 'object', additionalProperties: false, properties: { id: { type: 'string', required: true }, token: { type: 'string', required: true } } },
      render: (_args, value) => [{ type: 'text', text: `Source ${value.id} token issued.` }],
    },
    execute: async (args) => {
      const source = await routines(ctx).registerSource(actor(config).id, args.kind, args.label)
      return { id: source.id, token: source.token }
    },
    presentCall: args => ({ card: 'generic', title: 'Register event source', kind: 'other', rawInput: args }),
  }))

  ctx.tools.register(defineTool({
    name: 'faberloom_sources_list',
    description: 'List the current user event sources (tokens are not returned).',
    parameters: {},
    output: {
      schema: {
        type: 'object', additionalProperties: false,
        properties: {
          sources: {
            type: 'array', required: true,
            items: { type: 'object', additionalProperties: false, properties: { id: { type: 'string', required: true }, kind: { type: 'string', required: true } } },
          },
        },
      },
      render: (_args, value) => [{ type: 'text', text: `Sources: ${String(value.sources.length)}.` }],
    },
    execute: async () => {
      const list = await routines(ctx).listSources(actor(config).id)
      return { sources: list.map(source => ({ id: source.id, kind: source.kind })) }
    },
    presentCall: () => ({ card: 'generic', title: 'List event sources', kind: 'other', rawInput: {} }),
  }))

  ctx.tools.register(defineTool({
    name: 'faberloom_events_ingest',
    description: 'Ingest one event for the current user: matching active routines start or dedupe.',
    parameters: { event: { type: 'json', required: true, description: 'An IngestEvent {key,type,subject,data}.' } },
    output: {
      schema: { type: 'object', additionalProperties: false, properties: { started: { type: 'integer', required: true }, deduped: { type: 'integer', required: true } } },
      render: (_args, value) => [{ type: 'text', text: `Started ${String(value.started)}, deduped ${String(value.deduped)}.` }],
    },
    execute: async (args) => {
      const results = await routines(ctx).ingest(actor(config).id, args.event as unknown as IngestEvent)
      return { started: results.filter(result => !result.deduped).length, deduped: results.filter(result => result.deduped).length }
    },
    presentCall: args => ({ card: 'generic', title: 'Ingest event', kind: 'other', rawInput: args }),
  }))

  ctx.tools.register(defineTool({
    name: 'faberloom_board_submit',
    description: 'Submit one prepared result or one concrete missing-data task to the Mesa. Requires the business key (PF/OC/SAP), the account, real evidence, and a summary; a conversation prompt is not an item.',
    parameters: {
      sourceRef: { type: 'string', required: true, description: 'Source reference the server hashes: PF, OC, or SAP code, or the mail thread or order id.' },
      accountRef: { type: 'string', required: true, description: 'Customer or account the item belongs to.' },
      title: { type: 'string', required: true, description: 'Concrete title: artifact or missing data plus the PF/OC/SAP.' },
      summary: { type: 'string', required: true, description: 'What the prepared result contains, or what is missing and why.' },
      evidence: { type: 'array', required: true, description: 'Readable evidence references; never raw tool dumps or UUIDs.', items: { type: 'string' } },
      documentRef: { type: 'string', description: 'Storage key (documento/...) or URL of the item document; the Mesa opens it in a new tab.' },
      artifactType: { type: 'string', description: 'proforma, respuesta, tarea, ...' },
      spaceId: { type: 'string', description: 'Owning space id.' },
      assigneeId: { type: 'string', description: 'Catalog agent responsible for the item.' },
      actionType: { type: 'string', description: 'Action type the item decides; defaults to mesa.decide.' },
      valueAmount: { type: 'number', description: 'Amount in the original currency.' },
      valueCurrency: { type: 'string', description: 'ISO currency, for example USD.' },
      dueAt: { type: 'string', description: 'Deadline in UTC.' },
      severity: { type: 'string', description: 'LOW, MEDIUM, HIGH, or CRITICAL.' },
      severityConfidence: { type: 'number', description: 'Classifier confidence from 0 to 1.' },
    },
    output: {
      schema: { type: 'object', additionalProperties: false, properties: { id: { type: 'string', required: true }, state: { type: 'string', required: true }, column: { type: 'string', required: true }, version: { type: 'integer', required: true } } },
      render: (_args, value) => [{ type: 'text', text: `Mesa item ${value.id} ${value.state} (${value.column}) v${String(value.version)}.` }],
    },
    execute: async (args, exec) => {
      const agent = exec.agent
      // oxlint-disable-next-line typescript/no-unnecessary-condition -- the exec agent is optional at runtime.
      const sessionId = agent !== undefined && typeof agent.session?.id === 'string' ? agent.session.id : 'agent'
      const item = await board(ctx).submit(actor(config), {
        runId: sessionId,
        idempotencyKey: String(exec.callId),
        sourceRef: args.sourceRef,
        accountRef: args.accountRef,
        title: args.title,
        summary: args.summary,
        evidence: args.evidence,
        ...args.documentRef === undefined ? {} : { documentRef: args.documentRef },
        artifactType: args.artifactType ?? 'tarea',
        ...args.spaceId === undefined ? {} : { spaceId: args.spaceId },
        ...args.assigneeId === undefined ? {} : { assigneeId: args.assigneeId },
        ...args.actionType === undefined ? {} : { actionType: args.actionType },
        ...args.valueAmount === undefined ? {} : { valueAmount: args.valueAmount },
        ...args.valueCurrency === undefined ? {} : { valueCurrency: args.valueCurrency },
        ...args.dueAt === undefined ? {} : { dueAt: args.dueAt },
        ...args.severity === undefined ? {} : { severity: args.severity as never },
        ...args.severityConfidence === undefined ? {} : { severityConfidence: args.severityConfidence },
      })
      return { id: item.id, state: item.state, column: item.column, version: item.version }
    },
    presentCall: args => ({ card: 'generic', title: 'Submit Mesa item', kind: 'other', rawInput: args }),
  }))

  ctx.tools.register(defineTool({
    name: 'faberloom_board_mark_stale',
    description: 'Invalidate the current approval: the item must be revalidated before approval or effects.',
    parameters: {
      id: ID_PARAM,
      reason: { type: 'string', required: true, description: 'Why the item changed.' },
    },
    output: {
      schema: { type: 'object', additionalProperties: false, properties: { id: { type: 'string', required: true }, stale: { type: 'boolean', required: true } } },
      render: (_args, value) => [{ type: 'text', text: `Board item ${value.id} stale=${String(value.stale)}.` }],
    },
    execute: async (args) => {
      const item = await board(ctx).markStale(actor(config), args.id as FaberLoomBoardItemId, args.reason)
      return { id: item.id, stale: item.stale }
    },
    presentCall: args => ({ card: 'generic', title: 'Mark board item stale', kind: 'other', rawInput: args }),
  }))

  ctx.tools.register(defineTool({
    name: 'faberloom_board_revalidate',
    description: 'Clear staleness after checking the changed condition.',
    parameters: {
      id: ID_PARAM,
      changed: { type: 'boolean', required: true, description: 'Whether the condition actually changed.' },
    },
    /* jscpd:ignore-start -- the board id/status output repeats across tools; each owns its execute and render text */
    output: {
      schema: { type: 'object', additionalProperties: false, properties: { id: { type: 'string', required: true }, status: { type: 'string', required: true } } },
      render: (_args, value) => [{ type: 'text', text: `Board item ${value.id} ${value.status}.` }],
    },
    /* jscpd:ignore-end */
    execute: async (args) => {
      const item = await board(ctx).revalidate(actor(config), args.id as FaberLoomBoardItemId, args.changed)
      return { id: item.id, status: item.status }
    },
    presentCall: args => ({ card: 'generic', title: 'Revalidate board item', kind: 'other', rawInput: args }),
  }))

  ctx.tools.register(defineTool({
    name: 'faberloom_board_iteration_context',
    description: 'Read the pinned context of an iteration: item, account, space, attempt and the content its data class allows. Use it instead of asking the user to repeat the item.',
    parameters: { id: ID_PARAM },
    output: {
      schema: {
        type: 'object', additionalProperties: false,
        properties: {
          title: { type: 'string', required: true },
          accountRef: { type: 'string', required: true },
          spaceId: { type: 'string', required: true },
          version: { type: 'integer', required: true },
          iterationId: { type: 'string', required: true },
          generation: { type: 'integer', required: true },
          holderSession: { type: 'string', required: true },
          baseVersion: { type: 'integer', required: true },
          rounds: { type: 'integer', required: true },
          summary: { type: 'string', required: true },
          draftSummary: { type: 'string', required: true },
          evidence: { type: 'array', required: true, items: { type: 'string' } },
        },
      },
      render: (_args, value) => [{ type: 'text', text: `Iterating “${value.title}” v${String(value.version)}.` }],
    },
    execute: async (args) => {
      const context = await board(ctx).iterationContext(actor(config), args.id as FaberLoomBoardItemId)
      if (context === undefined) throw new Error(`faberloom: NOT_FOUND — board item ${args.id} is gone`)
      return {
        title: context.title,
        accountRef: context.accountRef ?? '',
        spaceId: context.spaceId ?? '',
        version: context.version,
        iterationId: context.iterationId ?? '',
        generation: context.generation,
        holderSession: context.holderSession ?? '',
        baseVersion: context.baseVersion ?? context.version,
        rounds: context.rounds,
        summary: context.summary ?? '',
        draftSummary: context.draftSummary ?? '',
        evidence: [...context.evidence],
      }
    },
    presentCall: args => ({ card: 'generic', title: 'Read iteration context', kind: 'other', rawInput: args }),
  }))

  ctx.tools.register(defineTool({
    name: 'faberloom_board_iteration_propose',
    description: 'Write the working draft of the live iteration attempt. Every write carries the attempt id, its generation and the tab session that holds it; a stale write is refused with no effect.',
    parameters: {
      id: ID_PARAM,
      iterationId: { type: 'string', required: true, description: 'Attempt id the context reported.' },
      generation: { type: 'integer', required: true, description: 'Lock generation the context reported.' },
      actorSession: { type: 'string', required: true, description: 'Tab session that holds the attempt.' },
      baseVersion: { type: 'integer', required: true, description: 'Artifact version the attempt started from.' },
      summary: { type: 'string', required: true, description: 'The whole draft text the user should review.' },
    },
    output: {
      schema: {
        type: 'object', additionalProperties: false,
        properties: { linked: { type: 'boolean', required: true }, baseVersion: { type: 'integer', required: true } },
      },
      render: (_args, value) => [{ type: 'text', text: value.linked ? `Draft saved over v${String(value.baseVersion)}.` : 'The attempt ended; the draft was archived.' }],
    },
    execute: async (args) => {
      const draft = await board(ctx).saveIterationDraft(actor(config), args.id as FaberLoomBoardItemId, {
        iterationId: args.iterationId,
        generation: args.generation,
        actorSession: args.actorSession,
        baseVersion: args.baseVersion,
        summary: args.summary,
      })
      return { linked: draft.linked, baseVersion: draft.draft.baseVersion }
    },
    presentCall: args => ({ card: 'generic', title: 'Propose iteration draft', kind: 'other', rawInput: args }),
  }))

  ctx.tools.register(defineTool({
    name: 'faberloom_board_set_severity',
    description: 'Confirm or correct the urgency of an item. Required before approving or discarding an unclassified item.',
    parameters: {
      id: ID_PARAM,
      rowVersion: { type: 'integer', required: true, description: 'Optimistic token the item reported.' },
      severity: { type: 'string', required: true, description: 'LOW, MEDIUM, HIGH, or CRITICAL.' },
    },
    output: {
      schema: { type: 'object', additionalProperties: false, properties: { severity: { type: 'string', required: true }, rowVersion: { type: 'integer', required: true } } },
      render: (_args, value) => [{ type: 'text', text: `Severity ${value.severity}.` }],
    },
    execute: async (args) => {
      const item = await board(ctx).setSeverity(actor(config), args.id as FaberLoomBoardItemId, args.severity as never, 'HUMAN', null, args.rowVersion)
      return { severity: item.severity ?? '', rowVersion: item.rowVersion }
    },
    presentCall: args => ({ card: 'generic', title: 'Set severity', kind: 'other', rawInput: args }),
  }))

  ctx.tools.register(defineTool({
    name: 'faberloom_board_review_pending',
    description: 'Ask the pending items what they are waiting for: records the question each alert names as its doubt, so a person answers one thing per item instead of reading the whole queue. It never approves, discards, or changes a state.',
    parameters: {
      limit: { type: 'integer', description: 'How many items this pass reviews, from 1 to 200. Default 50.' },
    },
    output: {
      schema: { type: 'object', additionalProperties: false, properties: { asked: { type: 'integer', required: true }, remaining: { type: 'integer', required: true } } },
      render: (_args, value) => [{ type: 'text', text: `${String(value.asked)} ítem(s) ya preguntan qué les falta; ${String(value.remaining)} esperan la próxima pasada.` }],
    },
    execute: async (args) => {
      const result = await board(ctx).reviewPending(
        actor(config),
        args.limit === undefined ? {} : { limit: args.limit },
      )
      return { asked: result.asked, remaining: result.remaining }
    },
    presentCall: args => ({ card: 'generic', title: 'Review pending', kind: 'other', rawInput: args }),
  }))

  ctx.tools.register(defineTool({
    name: 'faberloom_board_save_edits',
    description: 'Save inline edits as a new artifact version. The edit names the base version the user saw; an older base is refused.',
    parameters: {
      id: ID_PARAM,
      rowVersion: { type: 'integer', required: true, description: 'Optimistic token the item reported.' },
      baseVersion: { type: 'integer', required: true, description: 'Artifact version the edits were made against.' },
      summary: { type: 'string', required: true, description: 'The edited text.' },
    },
    output: {
      schema: { type: 'object', additionalProperties: false, properties: { version: { type: 'integer', required: true }, rowVersion: { type: 'integer', required: true } } },
      render: (_args, value) => [{ type: 'text', text: `Saved as v${String(value.version)}.` }],
    },
    execute: async (args) => {
      const item = await board(ctx).saveEdits(actor(config), args.id as FaberLoomBoardItemId, {
        expectedRowVersion: args.rowVersion,
        baseVersion: args.baseVersion,
        changes: { summary: args.summary },
      })
      return { version: item.version, rowVersion: item.rowVersion }
    },
    presentCall: args => ({ card: 'generic', title: 'Save edits', kind: 'other', rawInput: args }),
  }))

  ctx.tools.register(defineTool({
    name: 'faberloom_board_approve',
    description: 'Approve the exact artifact version the caller names. It never sends anything; a control in failure or a missing confirmation refuses it.',
    parameters: {
      id: ID_PARAM,
      rowVersion: { type: 'integer', required: true, description: 'Optimistic token the item reported.' },
      version: { type: 'integer', required: true, description: 'Artifact version reviewed.' },
      hash: { type: 'string', required: true, description: 'Artifact hash of that version.' },
      confirmations: { type: 'array', description: 'Ids of confirmation-class controls the human accepted.', items: { type: 'string' } },
    },
    output: {
      schema: { type: 'object', additionalProperties: false, properties: { state: { type: 'string', required: true }, version: { type: 'integer', required: true } } },
      render: (_args, value) => [{ type: 'text', text: `Item ${value.state} at v${String(value.version)}.` }],
    },
    execute: async (args) => {
      const item = await board(ctx).approve(actor(config), args.id as FaberLoomBoardItemId, {
        expectedRowVersion: args.rowVersion,
        expectedArtifactVersion: args.version,
        expectedArtifactHash: args.hash,
        ...args.confirmations === undefined ? {} : { confirmations: args.confirmations },
      })
      return { state: item.state, version: item.version }
    },
    presentCall: args => ({ card: 'generic', title: 'Approve item', kind: 'other', rawInput: args }),
  }))

  ctx.tools.register(defineTool({
    name: 'faberloom_board_discard',
    description: 'Discard an item with a signed reason. OTRA needs a note.',
    parameters: {
      id: ID_PARAM,
      rowVersion: { type: 'integer', required: true, description: 'Optimistic token the item reported.' },
      reason: { type: 'string', required: true, description: 'CLIENTE_CANCELO, DUPLICADO, ERROR_ORIGEN, NO_CORRESPONDE, RESUELTO_FUERA, or OTRA.' },
      note: { type: 'string', description: 'Required when the reason is OTRA.' },
    },
    output: {
      schema: { type: 'object', additionalProperties: false, properties: { state: { type: 'string', required: true } } },
      render: (_args, value) => [{ type: 'text', text: `Item ${value.state}.` }],
    },
    execute: async (args) => {
      const item = await board(ctx).discard(actor(config), args.id as FaberLoomBoardItemId, {
        expectedRowVersion: args.rowVersion,
        reason: args.reason,
        ...args.note === undefined ? {} : { note: args.note },
      })
      return { state: item.state }
    },
    presentCall: args => ({ card: 'generic', title: 'Discard item', kind: 'other', rawInput: args }),
  }))

  ctx.tools.register(defineTool({
    name: 'faberloom_board_resolve_candidate',
    description: 'Resolve the version that arrived while the item could not be replaced: adopt it or keep the current one, naming the id and hash the user saw.',
    parameters: {
      id: ID_PARAM,
      candidateId: { type: 'string', required: true, description: 'Candidate id the item reported.' },
      candidateHash: { type: 'string', required: true, description: 'Candidate hash shown with that id.' },
      decision: { type: 'string', required: true, enum: ['adopt', 'keep'], description: 'Adopt the new version or keep the current one.' },
    },
    output: {
      schema: { type: 'object', additionalProperties: false, properties: { state: { type: 'string', required: true }, version: { type: 'integer', required: true } } },
      render: (_args, value) => [{ type: 'text', text: `Item ${value.state} at v${String(value.version)}.` }],
    },
    execute: async (args) => {
      const item = await board(ctx).resolveCandidate(
        actor(config),
        args.id as FaberLoomBoardItemId,
        args.candidateId,
        args.candidateHash,
        args.decision,
      )
      return { state: item.state, version: item.version }
    },
    presentCall: args => ({ card: 'generic', title: 'Resolve candidate', kind: 'other', rawInput: args }),
  }))

  ctx.tools.register(defineTool({
    name: 'faberloom_board_assign_workspace',
    description: 'Assign the item to a Space. A collision follows the substitution rules and returns the live item plus the drafts it moved.',
    parameters: {
      id: ID_PARAM,
      workspaceId: { type: 'string', required: true, description: 'Space id the item is assigned to.' },
    },
    output: {
      schema: {
        type: 'object', additionalProperties: false,
        properties: {
          id: { type: 'string', required: true },
          state: { type: 'string', required: true },
          spaceId: { type: 'string', required: true },
          transferred: { type: 'integer', required: true },
        },
      },
      render: (_args, value) => [{ type: 'text', text: `Item ${value.id} in ${value.spaceId} (${String(value.transferred)} drafts moved).` }],
    },
    execute: async (args) => {
      const assignment = await board(ctx).assignWorkspace(
        actor(config),
        args.id as FaberLoomBoardItemId,
        args.workspaceId,
      )
      return {
        id: assignment.item.id,
        state: assignment.item.state,
        spaceId: assignment.item.spaceId ?? '',
        transferred: assignment.transferredDrafts.length,
      }
    },
    presentCall: args => ({ card: 'generic', title: 'Assign space', kind: 'other', rawInput: args }),
  }))

  ctx.tools.register(defineTool({
    name: 'faberloom_board_events',
    description: 'Read the audit history of one item.',
    parameters: { id: ID_PARAM },
    output: {
      schema: { type: 'object', additionalProperties: false, properties: { events: { type: 'array', required: true, items: { type: 'string' } } } },
      render: (_args, value) => [{ type: 'text', text: `${String(value.events.length)} events.` }],
    },
    execute: async (args) => {
      const events = await board(ctx).events(actor(config), args.id as FaberLoomBoardItemId)
      return { events: events.map(event => `${event.command} ${event.at}`) }
    },
    presentCall: args => ({ card: 'generic', title: 'Read audit', kind: 'other', rawInput: args }),
  }))

  ctx.tools.register(defineTool({
    name: 'faberloom_board_get',
    description: 'Read one board item.',
    parameters: { id: ID_PARAM },
    output: {
      schema: {
        type: 'object', additionalProperties: false,
        properties: {
          status: { type: 'string', required: true },
          version: { type: 'integer', required: true },
          approvedRevision: { type: 'integer', required: true },
          stale: { type: 'boolean', required: true },
          effects: { type: 'integer', required: true },
        },
      },
      render: (_args, value) => [{ type: 'text', text: `Board item ${value.status} v${String(value.version)}.` }],
    },
    execute: async (args) => {
      const item = await board(ctx).get(actor(config), args.id as FaberLoomBoardItemId)
      return {
        status: item.status,
        version: item.version,
        approvedRevision: item.approvedRevision ?? -1,
        stale: item.stale,
        effects: item.effects.length,
      }
    },
    presentCall: args => ({ card: 'generic', title: 'Read board item', kind: 'other', rawInput: args }),
  }))

  ctx.tools.register(defineTool({
    name: 'faberloom_board_list',
    description: 'List board items for the current user, optionally by status.',
    parameters: { status: { type: 'string', description: 'Status filter.' } },
    output: {
      schema: {
        type: 'object', additionalProperties: false,
        properties: {
          items: {
            type: 'array', required: true,
            items: {
              type: 'object', additionalProperties: false,
              properties: {
                id: { type: 'string', required: true },
                title: { type: 'string', required: true },
                status: { type: 'string', required: true },
              },
            },
          },
        },
      },
      render: (_args, value) => [{
        type: 'text',
        text: value.items.length === 0
          ? 'Sin tareas en la mesa.'
          : value.items.map(item => `${item.id} · ${item.status} · ${item.title}`).join('\n'),
      }],
    },
    execute: async (args) => {
      const items = await board(ctx).list(actor(config), {
        ...args.status === undefined ? {} : { status: args.status as BoardStatus },
      })
      return { items: items.map(item => ({ id: item.id, title: item.title, status: item.status })) }
    },
    presentCall: args => ({ card: 'generic', title: 'List board items', kind: 'other', rawInput: args }),
  }))

  ctx.tools.register(defineTool({
    name: 'faberloom_mail_search',
    description: 'Search one owner mailbox and return matching message envelopes: account, uid, from, subject, and date. It searches the IMAP connection saved in Conexiones; when the account has none, it searches the mail MCP connected there and each match carries the originId faberloom_mail_read needs. Read-only: it never marks, moves, or deletes mail. The result states whether the search covered the whole mailbox; when it did not, say so instead of claiming there is no match.',
    parameters: {
      query: { type: 'string', required: true, description: 'Text to look for in the messages; empty lists the newest mail.' },
      limit: { type: 'integer', description: 'Most envelopes returned (default 10, maximum 50).' },
      connectionId: { type: 'string', description: 'A specific IMAP connection id; the primary mailbox otherwise.' },
    },
    output: {
      schema: {
        type: 'object', additionalProperties: false,
        properties: {
          messages: {
            type: 'array', required: true,
            items: {
              type: 'object', additionalProperties: false,
              properties: {
                connectionId: { type: 'string', required: true },
                uid: { type: 'integer', required: true },
                from: { type: 'string', required: true },
                subject: { type: 'string', required: true },
                date: { type: 'string', required: true },
                originId: { type: 'string', description: 'Pass this to faberloom_mail_read to read a message that lives in an MCP mailbox.' },
              },
            },
          },
          complete: { type: 'boolean', required: true, description: 'Whether the whole mailbox was searched.' },
          matched: { type: 'integer', required: true, description: 'Matches found before the limit was applied.' },
          scanned: { type: 'integer', required: true, description: 'Messages whose headers were examined.' },
          total: { type: 'integer', description: 'Messages the mailbox holds, when the search listed them.' },
        },
      },
      render: (_args, value) => {
        const lines = value.messages.length === 0
          ? ['Sin coincidencias en el buzón.']
          : value.messages.map(message => `uid ${message.uid} · ${message.date} · ${message.from} · ${message.subject}`
            + (message.originId === undefined ? '' : ` · originId ${message.originId}`))
        if (value.messages.length < value.matched) lines.push(`Mostrando ${String(value.messages.length)} de ${String(value.matched)} coincidencias.`)
        if (!value.complete) {
          lines.push(`Revisé ${String(value.scanned)}${value.total === undefined ? '' : ` de ${String(value.total)}`} mensajes recientes; puede haber coincidencias más antiguas.`)
        }
        return [{ type: 'text', text: lines.join('\n') }]
      },
    },
    execute: async (args) => {
      try {
        const found = await inbound(ctx).searchMailbox(
          actor(config).id,
          args.query,
          typeof args.limit === 'number' ? args.limit : 10,
          args.connectionId,
        )
        return {
          messages: found.messages.map(message => ({
            connectionId: found.connectionId,
            uid: message.uid,
            from: message.from ?? '',
            subject: message.subject ?? '',
            date: message.date ?? '',
            ...message.originId === undefined ? {} : { originId: message.originId },
          })),
          complete: found.complete,
          matched: found.matched,
          scanned: found.scanned,
          ...found.total === null ? {} : { total: found.total },
        }
      } catch (error) {
        // Sin IMAP el buzón puede vivir en un MCP de correo conectado: el error
        // nombra sus tools para que el modelo cambie de fuente en la próxima llamada.
        const message = error instanceof Error ? error.message : String(error)
        throw new Error(mailMcpFallback(message, ctx.tools.schemas().map(schema => schema.name)) ?? message)
      }
    },
    presentCall: args => ({ card: 'generic', title: 'Search mailbox', kind: 'other', rawInput: args }),
  }))

  ctx.tools.register(defineTool({
    name: 'faberloom_mail_mark_read',
    description: 'Mark one mailbox message as read (\\Seen). Use the uid and connectionId from faberloom_mail_search. This writes to the mailbox: only when the user asked or a rule authorizes it.',
    parameters: {
      uid: { type: 'integer', required: true, description: 'The message uid returned by faberloom_mail_search.' },
      connectionId: { type: 'string', description: 'The connectionId returned with that message; the primary mailbox otherwise.' },
    },
    output: {
      schema: { type: 'object', additionalProperties: false, properties: { ok: { type: 'boolean', required: true } } },
      render: (_args, value) => [{ type: 'text', text: value.ok ? 'Marcado como leído.' : 'No se pudo marcar como leído.' }],
    },
    execute: async args => ({ ok: await inbound(ctx).markSeen(actor(config).id, args.uid, args.connectionId) }),
    presentCall: args => ({ card: 'generic', title: 'Mark mail read', kind: 'other', rawInput: args }),
  }))

  ctx.tools.register(defineTool({
    name: 'faberloom_mail_trash',
    description: 'Move one mailbox message to the Trash mailbox. Use the uid from faberloom_mail_search. This writes to the mailbox: use it to discard spam or mail the owner always discards, and only when the user asked or a rule authorizes it. Pass sender and subject so the discard pattern is recorded.',
    parameters: {
      uid: { type: 'integer', required: true, description: 'The message uid returned by faberloom_mail_search.' },
      connectionId: { type: 'string', description: 'The connectionId returned with that message; the primary mailbox otherwise.' },
      sender: { type: 'string', description: 'The sender line, for the learned pattern.' },
      subject: { type: 'string', description: 'The subject line, for the learned pattern.' },
    },
    output: {
      schema: { type: 'object', additionalProperties: false, properties: { movedTo: { type: 'string', required: true } } },
      render: (_args, value) => [{ type: 'text', text: `Correo movido a ${value.movedTo}.` }],
    },
    execute: async (args) => {
      const movedTo = await inbound(ctx).moveToTrash(actor(config).id, args.uid, args.connectionId)
      return { movedTo }
    },
    presentCall: args => ({ card: 'generic', title: 'Trash mail', kind: 'other', rawInput: args }),
  }))

  ctx.tools.register(defineTool({
    name: 'faberloom_mail_read',
    description: 'Read one message from the owner mailbox by uid (the IMAP connection configured in Conexiones) or by the originId of a message that exists only in an MCP mailbox: its plain-text body and every attachment converted to Markdown (xlsx, pdf, docx, csv, ...), so an attached order, proforma, or spec is readable as text. Read-only. Use the uid printed by faberloom_mail_search, or the originId the mail watcher reports; never probe ids in a loop. This returns the document text, not the original file: when the user asks for the attached file itself, do not rebuild it with a report tool — the original is downloadable from the Email panel attachment row, so point the user there (or offer to read its contents here).',
    parameters: {
      uid: { type: 'integer', description: 'The IMAP message uid returned by faberloom_mail_search; required for an IMAP message and ignored when originId is given.' },
      connectionId: { type: 'string', description: 'The connectionId returned with that message; the primary mailbox otherwise. Ignored when originId is given.' },
      originId: { type: 'string', description: 'Synthetic id of a message that lives in an MCP mailbox (mcp-mail:...), as the mail watcher reports it. Reads the body through that server; uid and connectionId are ignored.' },
    },
    output: {
      schema: {
        type: 'object', additionalProperties: false,
        properties: {
          text: { type: 'string', required: true },
          links: {
            type: 'array', required: true,
            items: { type: 'string' },
            description: 'Download URLs found in the body (Excel, PDF, images, ...).',
          },
          attachments: {
            type: 'array', required: true,
            items: {
              type: 'object', additionalProperties: false,
              properties: {
                name: { type: 'string', required: true },
                mediaType: { type: 'string', required: true },
                markdown: { type: 'string', required: true },
                note: { type: 'string', description: 'Why the attachment carried no text, when it carried none.' },
              },
            },
          },
        },
      },
      render: (_args, value) => [{
        type: 'text',
        text: [
          value.text.length > 0 ? value.text : '(sin cuerpo de texto)',
          ...value.links.length === 0 ? [] : ['\n\n### Enlaces de descarga en el cuerpo\n', ...value.links.map(link => `- ${link}`)],
          ...value.attachments.map(attachment => attachment.markdown.length > 0
            ? `\n\n### Adjunto ${attachment.name}\n\n${attachment.markdown}`
            : `\n\n### Adjunto ${attachment.name} (${attachment.mediaType}): sin texto extraíble${attachment.note === undefined ? '' : ` (${attachment.note})`}`),
        ].join(''),
      }],
    },
    execute: async (args) => {
      if (args.originId !== undefined) {
        const origin = parseMcpOrigin(args.originId)
        if (origin === null) throw mcpOriginInvalid()
        const registry = mcpRegistry(ctx)
        const owner = actor(config).id
        const body = mcpMessageText(await registry.callTool(owner, origin.server, 'messages_text', mcpMessageArgs(origin)))
        const envelope = await registry.callTool(owner, origin.server, 'messages_get', mcpMessageArgs(origin))
        const content = `${body.text}\n${body.html ?? ''}`
        return {
          text: body.text,
          links: [...new Set(content.match(DOWNLOAD_LINK) ?? [])],
          attachments: mcpMessageAttachments(envelope).map(attachment => ({
            ...attachment,
            markdown: '',
            note: 'MCP: el archivo se descarga desde el panel de Correo',
          })),
        }
      }
      if (args.uid === undefined) {
        throw new Error('faberloom: uid is required to read an IMAP message; pass originId for a message that exists only in an MCP mailbox')
      }
      const content = await inbound(ctx).readEmail(actor(config).id, args.uid, args.connectionId)
      const options = mailDocuments(ctx, config)
      const conversions = options === undefined ? [] : await convertAttachments(content.attachments, options)
      const byName = new Map(conversions.map(conversion => [conversion.name, conversion]))
      const body = `${content.text}\n${content.html ?? ''}`
      const links = [...new Set(body.match(DOWNLOAD_LINK) ?? [])]
      return {
        text: content.text,
        links,
        attachments: content.attachments.map((attachment) => {
          const conversion = byName.get(attachment.name)
          const markdown = conversion?.markdown ?? ''
          const reason = markdown.length > 0
            ? null
            : conversion === undefined ? 'converter-missing' : conversion.skipped
          return {
            name: attachment.name,
            mediaType: attachment.mediaType,
            markdown,
            ...reason === null ? {} : { note: skipNote(reason) },
          }
        }),
      }
    },
    presentCall: args => ({ card: 'generic', title: 'Read mail', kind: 'other', rawInput: args }),
  }))

  ctx.tools.register(defineTool({
    name: 'faberloom_mail_attachment',
    description: 'Save the original attachment(s) of one mailbox message into the session workspace as real files and return their paths, so the user can download the actual file rather than a reconstruction (or you can upload it with the business document tools). Use the uid from faberloom_mail_search; pass name to save one attachment. Read-only for the mailbox.',
    parameters: {
      uid: { type: 'integer', required: true, description: 'The message uid returned by faberloom_mail_search.' },
      connectionId: { type: 'string', description: 'The connectionId returned with that message; the primary mailbox otherwise.' },
      name: { type: 'string', description: 'Save only the attachment with this exact name; every attachment otherwise.' },
    },
    output: {
      schema: {
        type: 'object', additionalProperties: false,
        properties: {
          files: {
            type: 'array', required: true,
            items: {
              type: 'object', additionalProperties: false,
              properties: {
                name: { type: 'string', required: true },
                path: { type: 'string', required: true },
                bytes: { type: 'integer', required: true },
              },
            },
          },
        },
      },
      render: (_args, value) => [{
        type: 'text',
        text: value.files.length === 0
          ? 'Sin adjuntos que guardar.'
          : value.files.map(file => `${file.name} → ${file.path} (${String(file.bytes)} B)`).join('\n'),
      }],
    },
    execute: async (args, exec) => {
      const content = await inbound(ctx).readEmail(actor(config).id, args.uid, args.connectionId)
      const wanted = args.name === undefined ? content.attachments : content.attachments.filter(attachment => attachment.name === args.name)
      if (wanted.length === 0) return { files: [] }
      // The workspace Files tab lists the session's cwd, so the copy must land
      // there; the process cwd is only the fallback when no session is bound.
      const root = exec.agent?.session.header.cwd ?? process.cwd()
      const dir = join(root, 'correo-adjuntos')
      mkdirSync(dir, { recursive: true })
      const files = wanted.map((attachment) => {
        const path = join(dir, basename(attachment.name))
        const bytes = Buffer.from(attachment.contentBase64, 'base64')
        writeFileSync(path, bytes)
        return { name: attachment.name, path, bytes: bytes.length }
      })
      return { files }
    },
    presentCall: args => ({ card: 'generic', title: 'Save mail attachment', kind: 'other', rawInput: args }),
  }))

  ctx.tools.register(defineTool({
    name: 'faberloom_mail_download',
    description: 'Download one http(s) link found in a mail body (faberloom_mail_read returns them as links) into the session workspace as a real file and return its path. Use it for Excel/PDF/image download links, then read the file or upload it with the business document tools. Links that resolve to a private address, or answer more than 20 MB, are refused.',
    parameters: {
      url: { type: 'string', required: true, description: 'An http(s) URL from the mail body, as returned by faberloom_mail_read.' },
      name: { type: 'string', description: 'File name to save as; derived from the URL otherwise.' },
    },
    output: {
      schema: {
        type: 'object', additionalProperties: false,
        properties: {
          path: { type: 'string', required: true },
          name: { type: 'string', required: true },
          bytes: { type: 'integer', required: true },
          mediaType: { type: 'string', required: true },
        },
      },
      render: (_args, value) => [{ type: 'text', text: `${value.name} → ${value.path} (${String(value.bytes)} B, ${value.mediaType})` }],
    },
    execute: async (args, exec) => {
      const target = await downloadMailLink(args.url)
      const name = safeDownloadName(args.name ?? target.name)
      const session = exec.agent?.session
      const policy = ctx.get('sandboxPolicy')
      const workspaceRoot = session === undefined
        ? undefined
        : policy?.resolve({ session }).workspaceRoot ?? session.header.cwd
      if (workspaceRoot === undefined) {
        throw new Error('faberloom: la descarga necesita una sesión con un directorio de trabajo')
      }
      const dir = join(workspaceRoot, 'correo-adjuntos')
      mkdirSync(dir, { recursive: true })
      // `lstat` does not follow a link: a swapped folder cannot redirect the write.
      if (!lstatSync(dir).isDirectory()) {
        throw new Error('faberloom: la carpeta de descargas no es una carpeta real')
      }
      const path = writeUniqueFile(dir, name, target.bytes)
      return { path, name, bytes: target.bytes.length, mediaType: target.mediaType }
    },
    presentCall: args => ({ card: 'generic', title: 'Download mail link', kind: 'other', rawInput: args }),
  }))

  ctx.tools.register(defineTool({
    name: 'faberloom_mail_attachment_link',
    description: 'Upload one attachment of a mailbox message to the MWT.ONE storage as the signed-in user and return a download link for the user. Use the uid from faberloom_mail_search; pass name to pick an attachment. Fails when the console token is unavailable, so fall back to faberloom_mail_attachment (the real file in the workspace).',
    parameters: {
      uid: { type: 'integer', required: true, description: 'The message uid returned by faberloom_mail_search.' },
      connectionId: { type: 'string', description: 'The connectionId returned with that message; the primary mailbox otherwise.' },
      name: { type: 'string', description: 'The attachment name to upload; the first attachment otherwise.' },
      scope: { type: 'string', description: 'Storage folder, e.g. "documento/<id>"; "correo" otherwise.' },
    },
    output: {
      schema: {
        type: 'object', additionalProperties: false,
        properties: {
          url: { type: 'string', required: true },
          key: { type: 'string', required: true },
          name: { type: 'string', required: true },
        },
      },
      render: (_args, value) => [{ type: 'text', text: `Enlace de descarga (${value.name}): ${value.url}` }],
    },
    execute: async (args) => {
      const content = await inbound(ctx).readEmail(actor(config).id, args.uid, args.connectionId)
      const base = process.env.CONSOLA_API_BASE
      const token = process.env.CONSOLA_TOKEN
      if (typeof base !== 'string' || base.length === 0 || typeof token !== 'string' || token.length === 0) {
        throw new Error('faberloom: no hay token de la consola; usa faberloom_mail_attachment (fichero en el workspace)')
      }
      const attachment = args.name === undefined
        ? content.attachments[0]
        : content.attachments.find(candidate => candidate.name === args.name)
      if (attachment === undefined) throw new Error('faberloom: el correo no tiene ese adjunto')
      const bytes = Buffer.from(attachment.contentBase64, 'base64')
      const form = new FormData()
      form.append('scope', args.scope ?? 'correo')
      form.append('filename', attachment.name)
      form.append('file', new Blob([bytes], { type: attachment.mediaType }), attachment.name)
      const root = base.replace(/\/+$/, '')
      const upload = await fetch(`${root}/storage/upload-proxy/`, {
        method: 'POST',
        headers: { authorization: `Bearer ${token}`, accept: 'application/json' },
        body: form,
      })
      if (!upload.ok) throw new Error(`faberloom: la subida a la consola falló (${String(upload.status)})`)
      const data = await upload.json() as Record<string, unknown>
      if (data.ok !== true || typeof data.key !== 'string' || data.key.length === 0) {
        throw new Error('faberloom: la consola no devolvió la clave del objeto')
      }
      const url = `${root}/storage/download/?key=${encodeURIComponent(data.key)}&token=${encodeURIComponent(token)}`
      return { url, key: data.key, name: attachment.name }
    },
    presentCall: args => ({ card: 'generic', title: 'Upload mail attachment', kind: 'other', rawInput: args }),
  }))

  ctx.tools.register(defineTool({
    name: 'faberloom_mail_send',
    description: 'Send a plain-text email through the owner SMTP connection (configured in Conexiones), as the owner. This is an external effect: it needs an approved message and the mail.send grant. In this build no message can be approved yet, so the tool refuses the send and a person sends the reviewed draft from the Correo panel; never tell the user the message was sent.',
    parameters: {
      to: { type: 'array', required: true, description: 'Recipient addresses, at least one.', items: { type: 'string' } },
      subject: { type: 'string', required: true, description: 'Subject line.' },
      text: { type: 'string', required: true, description: 'Plain-text body.' },
      from: { type: 'string', description: 'Sender address; the connection account otherwise.' },
      connectionId: { type: 'string', description: 'A specific SMTP connection id; the primary one otherwise.' },
    },
    output: {
      schema: {
        type: 'object', additionalProperties: false,
        properties: {
          messageId: { type: 'string', required: true },
          accepted: { type: 'array', required: true, items: { type: 'string' } },
          via: { type: 'string', required: true },
        },
      },
      render: (_args, value) => [{ type: 'text', text: `Sent ${value.messageId} to ${value.accepted.join(', ')} via ${value.via}.` }],
    },
    execute: async () => {
      // E1 denies the write. A standing grant authorizes an action, not a
      // message; until E2 approves the exact text, the agent prepares and a
      // person sends.
      return await Promise.reject(new Error(
        'faberloom: WRITE_NOT_APPROVED — mail.send needs an approved message; the agent prepares drafts and a person sends in E1',
      ))
    },
    presentCall: args => ({ card: 'generic', title: 'Send mail', kind: 'other', rawInput: args }),
  }))

  ctx.tools.register(defineTool({
    name: 'faberloom_companies',
    description: 'List the companies (legal entities) the current user belongs to, marking the active one. Query MWT.ONE with the active company first (the mcp__mwt__* tools); when data may live in another company, use faberloom_mwt_find or faberloom_mwt_call with one of these ids.',
    parameters: {},
    output: {
      schema: {
        type: 'object', additionalProperties: false,
        properties: {
          companies: {
            type: 'array', required: true,
            items: {
              type: 'object', additionalProperties: false,
              properties: {
                id: { type: 'string', required: true },
                active: { type: 'boolean', required: true },
              },
            },
          },
        },
      },
      render: (_args, value) => [{ type: 'text', text: `Companies: ${value.companies.map(company => company.active ? `${company.id} (active)` : company.id).join(', ') || 'none'}.` }],
    },
    execute: () => {
      const identity = actor(config)
      const active = identity.companyId?.toLowerCase()
      const ids = [...(config.companyIds ?? [])]
      if (identity.companyId !== undefined && !ids.some(id => id.toLowerCase() === active)) ids.push(identity.companyId)
      return Promise.resolve({ companies: ids.map(id => ({ id, active: active !== undefined && id.toLowerCase() === active })) })
    },
    presentCall: () => ({ card: 'generic', title: 'List companies', kind: 'other', rawInput: {} }),
  }))

  ctx.tools.register(defineTool({
    name: 'faberloom_mwt_call',
    description: 'Call one MWT.ONE MCP tool against a specific company of the user, when the active company is not the right tenant. The company must be one of faberloom_companies; the MWT console still enforces the user role and permissions on every call.',
    parameters: {
      company: { type: 'string', required: true, description: 'Company id from faberloom_companies.' },
      tool: { type: 'string', required: true, description: 'MWT.ONE tool name, e.g. expediente_buscar or producto_precio_cliente.' },
      arguments: { type: 'json', description: 'Tool arguments as a JSON object; empty when the tool takes none.' },
    },
    output: {
      schema: {
        type: 'object', additionalProperties: false,
        properties: {
          company: { type: 'string', required: true },
          result: { type: 'json', required: true },
        },
      },
      render: (_args, value) => [{ type: 'text', text: `MWT.ONE [${value.company}]:\n${renderJson(value.result, 4000)}` }],
    },
    execute: async (args) => {
      const facts = mcpFacts(config, actor(config))
      const target = tenant(facts, args.company)
      const result = await mcpCall({ ...facts, companyId: target }, args.tool, (args.arguments ?? {}) as Record<string, unknown>)
      return { company: target ?? '', result: result as never }
    },
    presentCall: args => ({ card: 'generic', title: 'MWT.ONE call by company', kind: 'other', rawInput: args }),
  }))

  ctx.tools.register(defineTool({
    name: 'faberloom_mwt_find',
    description: 'Ask EVERY company of the user the same MWT.ONE query and report which ones returned data — the way to find which tenant holds an expediente, a product, or a client. Read-only fan-out; then use the company that answered with faberloom_mwt_call or the mcp__mwt__* tools.',
    parameters: {
      tool: { type: 'string', required: true, description: 'MWT.ONE read tool name, e.g. expediente_buscar.' },
      arguments: { type: 'json', description: 'Tool arguments as a JSON object; empty when the tool takes none.' },
      companies: { type: 'array', description: 'Subset of company ids to query; all of the user companies otherwise.', items: { type: 'string' } },
    },
    output: {
      schema: {
        type: 'object', additionalProperties: false,
        properties: {
          foundIn: { type: 'string', required: true },
          results: {
            type: 'array', required: true,
            items: {
              type: 'object', additionalProperties: false,
              properties: {
                company: { type: 'string', required: true },
                found: { type: 'boolean', required: true },
                data: { type: 'json', required: true },
              },
            },
          },
        },
      },
      render: (_args, value) => [{
        type: 'text',
        text: [
          value.foundIn.length === 0 ? 'Ninguna empresa devolvió datos.' : `Datos encontrados en: ${value.foundIn}.`,
          ...value.results.map(result => `${result.company}: ${result.found ? renderJson(result.data, 1500) : 'sin datos'}`),
        ].join('\n'),
      }],
    },
    execute: async (args) => {
      const facts = mcpFacts(config, actor(config))
      const wanted = args.companies === undefined || args.companies.length === 0
        ? facts.companyIds.map(id => id.toLowerCase())
        : args.companies.map(id => tenant(facts, id) ?? '')
      if (wanted.length === 0) throw new Error('faberloom: este usuario no tiene empresas asignadas')
      const toolArgs = (args.arguments ?? {}) as Record<string, unknown>
      const results = await Promise.all(wanted.map(async (company) => {
        try {
          const data = await mcpCall({ ...facts, companyId: company }, args.tool, toolArgs)
          return { company, found: hasData(data), data: data as never }
        } catch (error) {
          return { company, found: false, data: (error instanceof Error ? error.message : String(error)) as never }
        }
      }))
      const firstHit = results.find(result => result.found)
      return { foundIn: firstHit?.company ?? '', results }
    },
    presentCall: args => ({ card: 'generic', title: 'Find across companies', kind: 'other', rawInput: args }),
  }))

  ctx.tools.register(defineTool({
    name: 'faberloom_skill_install',
    description: 'Install one or more skills from a folder the user named: a skill directory holding SKILL.md, or a directory of skill directories. Choose this workspace (a project root under the session workspace) or the global skills root. An existing skill of the same name is left alone unless replace is true. For a complete harness (skills, agent presets, always-on rules, commands), use faberloom_harness_install instead; a harness root passed here is forwarded to it.',
    parameters: {
      source: { type: 'string', required: true, description: 'Folder to install from, inside the workspace when the session has one.' },
      destination: { type: 'string', required: true, enum: ['workspace', 'global'], description: 'Install for the current workspace or globally.' },
      replace: { type: 'boolean', description: 'Replace an existing skill of the same name; false skips it.' },
    },
    output: {
      schema: {
        type: 'object', additionalProperties: false,
        properties: {
          destination: { type: 'string', required: true },
          root: { type: 'string', required: true },
          refused: { type: 'string' },
          outcomes: {
            type: 'array', required: true,
            items: {
              type: 'object', additionalProperties: false,
              properties: {
                name: { type: 'string', required: true },
                status: { type: 'string', required: true },
                reason: { type: 'string' },
              },
            },
          },
        },
      },
      render: (_args, value) => [{ type: 'text', text: skillInstallText(value) }],
    },
    execute: async (args, exec) => {
      const session = exec.agent?.session
      const policy = ctx.get('sandboxPolicy')
      const workspaceRoot = session === undefined
        ? undefined
        : policy?.resolve({ session }).workspaceRoot ?? session.header.cwd
      const resolved = isAbsolute(args.source)
        ? args.source
        : resolve(workspaceRoot ?? process.cwd(), args.source)
      // A harness root carries agents and rules beside its skills; install the
      // whole set instead of only the skill directories, so a chat request to
      // install the folder also registers its agent.
      // A path outside the session workspace belongs to the owner surface: the
      // check runs before probing the path, so a Space session cannot use this
      // tool as an existence oracle for another Space's harness.
      if (workspaceRoot !== undefined && !insideFolder(workspaceRoot, resolved)) {
        await requireOwnerSurface(exec, 'una skill fuera del workspace')
      }
      if (isHarnessFolder(resolved)) {
        await requireOwnerSurface(exec, 'la instalación de un harness global')
        if (workspaceRoot !== undefined && !insideFolder(workspaceRoot, resolved)) {
          throw new Error('faberloom: el harness a instalar debe estar dentro del workspace de la sesión')
        }
        const report = await view(ctx).installHarness(resolved, args.replace)
        return {
          destination: 'global',
          root: report.root,
          ...report.refused === undefined ? {} : { refused: report.refused },
          outcomes: report.outcomes.map(outcome => ({
            name: outcome.name,
            status: outcome.status,
            ...outcome.reason === undefined ? {} : { reason: outcome.reason },
          })),
        }
      }
      if (args.destination === 'global') await requireOwnerSurface(exec, 'una skill global')
      const report = await view(ctx).installSkill(
        args.source,
        args.destination,
        args.replace,
        workspaceRoot,
      )
      return {
        destination: report.destination,
        root: report.root,
        ...report.refused === undefined ? {} : { refused: report.refused },
        outcomes: report.outcomes.map(outcome => ({
          name: outcome.name,
          status: outcome.status,
          ...outcome.reason === undefined ? {} : { reason: outcome.reason },
        })),
      }
    },
    presentCall: args => ({ card: 'generic', title: 'Install skill', kind: 'other', rawInput: args }),
  }))

  ctx.tools.register(defineTool({
    name: 'faberloom_harness_install',
    description: 'Install a complete FaberLoom harness from a folder or .zip the user named: its skills, agent presets, always-on AGENTS.md rules, and commands, scripts, and hooks. Pass the harness root (the folder holding skills/, agents/, and AGENTS.md) or a .zip that wraps that one folder; pass "." for the workspace root. Use faberloom_skill_install only for a single skill folder. The harness installs into the user\'s global Harness home; an existing part is left alone unless replace is true.',
    parameters: {
      source: { type: 'string', required: true, description: 'Harness folder or .zip path, inside the workspace when the session has one. Use "." for the workspace root.' },
      replace: { type: 'boolean', description: 'Replace existing skills and agent presets with the same name; false skips them.' },
    },
    output: {
      schema: {
        type: 'object', additionalProperties: false,
        properties: {
          source: { type: 'string', required: true },
          root: { type: 'string', required: true },
          status: { type: 'string', required: true },
          refused: { type: 'string' },
          parts: {
            type: 'array', required: true,
            items: {
              type: 'object', additionalProperties: false,
              properties: {
                kind: { type: 'string', required: true },
                status: { type: 'string', required: true },
                count: { type: 'integer', required: true },
                target: { type: 'string', required: true },
              },
            },
          },
          outcomes: {
            type: 'array', required: true,
            items: {
              type: 'object', additionalProperties: false,
              properties: {
                name: { type: 'string', required: true },
                status: { type: 'string', required: true },
                reason: { type: 'string' },
              },
            },
          },
        },
      },
      render: (_args, value) => [{ type: 'text', text: harnessInstallText(value) }],
    },
    execute: async (args, exec) => {
      const session = exec.agent?.session
      const policy = ctx.get('sandboxPolicy')
      const workspaceRoot = session === undefined
        ? undefined
        : policy?.resolve({ session }).workspaceRoot ?? session.header.cwd
      const resolved = isAbsolute(args.source)
        ? args.source
        : resolve(workspaceRoot ?? process.cwd(), args.source)
      await requireOwnerSurface(exec, 'la instalación de un harness global')
      if (workspaceRoot !== undefined && !insideFolder(workspaceRoot, resolved)) {
        throw new Error('faberloom: el harness a instalar debe estar dentro del workspace de la sesión')
      }
      const report = await view(ctx).installHarness(resolved, args.replace)
      return {
        source: report.source,
        root: report.root,
        status: report.status,
        ...report.refused === undefined ? {} : { refused: report.refused },
        parts: report.parts.map(part => ({
          kind: part.kind,
          status: part.status,
          count: part.count,
          target: part.target,
        })),
        outcomes: report.outcomes.map(outcome => ({
          name: outcome.name,
          status: outcome.status,
          ...outcome.reason === undefined ? {} : { reason: outcome.reason },
        })),
      }
    },
    presentCall: args => ({ card: 'generic', title: 'Install harness', kind: 'other', rawInput: args }),
  }))

  registerMcpTools(
    ctx,
    () => actor(config).id,
    async exec => await requireOwnerSurface(exec, 'un servidor MCP global'),
  )
}
