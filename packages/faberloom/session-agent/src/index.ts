/**
 * Space session composition (`ctx.faberloomSessionAgent`): a session whose
 * working directory is a registered workspace mirrored by a Space runs as that
 * Space's responsible agent. In the awaited `agent/created` window it installs,
 * for that session alone, the agent's persona (shadowing the deployment
 * persona), its tool mask for the sources the agent may not use, and a prompt
 * directive naming the agent's skills. A session outside a Space, or a Space
 * without a responsible agent, is left unchanged. The composition also carries
 * the agent's model route (provider, model, and the reference naming its API
 * key), which a session controller reads through {@link FaberLoomSessionAgent.routeFor}
 * and uses as the session's default route; an unrouted or unkeyed agent
 * contributes no route, so the deployment default applies.
 *
 * The same service makes a message that opens with `@Name` run its turn on that
 * catalog agent's route: an `agent/request` listener applies the named agent's
 * provider, model, and key reference to that turn alone, and restores the
 * session's own route on the next turn without a mention. An unknown name, a
 * missing catalog or plane, or an agent without a complete keyed route leaves
 * the request untouched, so nothing here fails a turn.
 *
 * Every Space session also carries its readable Space subtree: the Space its
 * folder belongs to and every sub-Space below it, with memory, curated context,
 * agents, skills, harness artifacts, and file paths, so a session in a parent
 * Space reads its children and a session in a child reads its own children.
 * Sibling and unrelated Spaces stay out until the session records a read grant
 * through {@link FaberLoomSessionAgent.grantRead}; the grant is one durable
 * session event and never widens the writable sandbox root.
 * @module @deepseek-ai/dsh-faberloom-session-agent
 */

import { resolve, sep } from 'node:path'
import { Context, Service } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import { z as zod } from 'zod'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type { FaberLoomAgentId } from '@deepseek-ai/dsh-faberloom-agents'
import { toolSourcesOf, type AgentToolSources } from '@deepseek-ai/dsh-faberloom-agent-plane'
import type { FaberLoomSpace, FaberLoomSpaceId, SpaceActor } from '@deepseek-ai/dsh-faberloom-spaces'
import { resolveDshHome } from '@deepseek-ai/dsh-home-paths'
import { launchEnvironmentOf } from '@deepseek-ai/dsh-launch-environment'
import type { LlmCallConfig, GenerateOptions, StreamChunk } from '@deepseek-ai/dsh-llm'
import { createUserMessage } from '@deepseek-ai/dsh-llm'
import type { CredentialRef } from '@deepseek-ai/dsh-credentials'
import type { Session, UserMessage } from '@deepseek-ai/dsh-session'
import type { ProjectionDefinition } from '@deepseek-ai/dsh-session-projection'
// Type-only: resolves the ctx.systemPrompt and ctx.tools declarations used in the
// inject window, and the optional ctx.faberloom* services read through ctx.get.
import type {} from '@deepseek-ai/dsh-system-prompt'
import type { ToolRestriction } from '@deepseek-ai/dsh-tools'
import { latestUserText, matchMentionedAgent } from './mention.ts'
import { appendInstructionExchange, instructionReply, type IterationInstructionBoard } from './instruction.ts'
import {
  DEFAULT_MAX_SCOPE_CHARS,
  DEFAULT_MAX_SCOPE_SPACES,
  isUnderFolder,
  readSpaceNode,
  readSpaceScope,
  type SpaceScope,
  type SpaceScopeAgents,
  type SpaceScopeContextEntries,
  type SpaceScopeNode,
  type SpaceScopeSpaces,
} from './scope.ts'
import type { SessionComposition, SessionAgentRoute } from './types.ts'
import {
  CONFIRM_INSTRUCTION,
  DEFAULT_OWN_KEY_PERSONA,
  DEFAULT_PRODUCT_PERSONA,
  DEFAULT_REFUSAL,
  DEFAULT_UNRESTRICTED_OWNERS_FILE,
  DEFAULT_UNVERIFIED_REFUSAL,
  KEY_SCOPE_EXEMPTION,
  PRODUCT_POLICY,
  PRODUCT_TOOL_PREFIXES,
  SHARED_CREDENTIAL_REFS,
  readUnrestrictedOwners,
  credentialFingerprint,
  deploymentCredentialFingerprints,
  humanTurns,
  isProductTool,
  latestHumanText,
  previousHumanText,
  refusalStream,
  scopeGate,
  type ScopeMemory,
  SCOPE_INSTRUCTION,
  buildScopeQuestion,
  parseScopeVerdict,
  type ScopeVerdict,
} from './policy.ts'

export type * from './types.ts'
export { renderSpaceNode, renderSpaceScope } from './scope.ts'
export type { SpaceScope, SpaceScopeNode } from './scope.ts'

declare module '@deepseek-ai/cordis' {
  interface Context {
    faberloomSessionAgent: FaberLoomSessionAgent
  }
}

declare module '@deepseek-ai/dsh-session/types' {
  interface SessionEventMap {
    /**
     * One Space was granted read access for this session — log-only (like
     * `sandbox/mode`; NOT a surface event, carries no `surfaceOp`). The event is
     * appended once per Space after the user approves the read through
     * `faberloom_spaces_open_read`, so the grant survives restart by replay and
     * never widens the session's writable sandbox root.
     */
    'faberloom/space-read-grant': { spaceId: string }
    /**
     * The session resolved its Space for the first time. Log-only, written once:
     * the durable provenance the scope reads before `cwd` on every reopen. A
     * recorded Space whose workspace is no longer the session's `cwd` puts the
     * session in quarantine instead of adopting the folder's new owner.
     */
    'faberloom/session-scope': { spaceId: string; agentId: string | null }
    /**
     * The session's key mode changed: `own` when the request authenticates with
     * the account's stored key, `shared` when the deployment supplies it.
     * Log-only (no `surfaceOp`): it records which policy text the model saw, so
     * a replay can reconstruct the prompt without the credential value.
     */
    'faberloom/usage-mode': { mode: 'own' | 'shared' }
  }
}

/** Read-grant state folded from the session log. */
interface SpaceReadGrantsState {
  /** Space ids granted read access, in grant order. */
  readonly spaces: readonly string[]
}

declare module '@deepseek-ai/dsh-session-projection/types' {
  interface SessionProjectionStateMap {
    /** Spaces this session may read outside its own subtree. */
    faberloomSpaceReads: SpaceReadGrantsState
    /** The Space and responsible agent this session resolved to, once. */
    faberloomSessionScope: SpaceScopeProvenance
  }
}

/** The durable provenance one session records when it first resolves its Space. */
export interface SpaceScopeProvenance {
  /** Space the session belongs to, or null before the first resolution. */
  readonly spaceId: string | null
  /** Responsible agent at first resolution, or null when the Space had none. */
  readonly agentId: string | null
}

const spaceReadGrantsStateSchema = zod.object({
  spaces: zod.array(zod.string()),
}) as unknown as zod.ZodType<SpaceReadGrantsState>

/** The durable read-grant fold: one unit shared by every session. */
const spaceReadGrantsProjection = {
  key: 'faberloomSpaceReads',
  stateVersion: 1,
  stateSchema: spaceReadGrantsStateSchema,
  init: (): SpaceReadGrantsState => ({ spaces: [] }),
  apply: (state: SpaceReadGrantsState, event): SpaceReadGrantsState => {
    if (event.type !== 'faberloom/space-read-grant') return state
    const spaceId = event.data.spaceId
    return state.spaces.includes(spaceId) ? state : { spaces: [...state.spaces, spaceId] }
  },
} satisfies ProjectionDefinition<'faberloomSpaceReads', SpaceReadGrantsState>

const spaceScopeStateSchema = zod.object({
  spaceId: zod.string().nullable(),
  agentId: zod.string().nullable(),
}) as unknown as zod.ZodType<SpaceScopeProvenance>

/**
 * The durable provenance fold: the first `faberloom/session-scope` event wins,
 * so a later replay or a forged duplicate cannot move a session to another
 * Space. It is read before `cwd` on every reopen.
 */
export const spaceScopeProjection = {
  key: 'faberloomSessionScope',
  stateVersion: 1,
  stateSchema: spaceScopeStateSchema,
  init: (): SpaceScopeProvenance => ({ spaceId: null, agentId: null }),
  apply: (state: SpaceScopeProvenance, event): SpaceScopeProvenance => {
    if (event.type !== 'faberloom/session-scope' || state.spaceId !== null) return state
    if (typeof event.data.spaceId !== 'string' || event.data.spaceId.length === 0) return state
    return { spaceId: event.data.spaceId, agentId: event.data.agentId }
  },
} satisfies ProjectionDefinition<'faberloomSessionScope', SpaceScopeProvenance>

/**
 * A credential fingerprint as the guard compares it: the lowercase hex SHA-256
 * digest, which is also what `credentialFingerprint` returns.
 */
const FINGERPRINT = /^[0-9a-f]{64}$/u

/** The acting identity the session composition resolves spaces with. */
export interface Config {
  /** Signed-in email; empty disables the composition. */
  ownerId?: string
  /** Console role. */
  role?: string
  /** The user's single company id, when they have one. */
  companyId?: string
  /** Whether the role is read-only. */
  readOnly?: boolean
  /** Ceiling on the rendered Space-scope text, in characters. */
  maxScopeChars?: number
  /** Ceiling on the Spaces one session scope lists, including sub-Spaces. */
  maxScopeSpaces?: number
  /**
   * Roles whose shared key is limited to product work. A Space without a
   * responsible agent still gets a product composition under these roles.
   */
  restrictedRoles?: string[]
  /** Whether the restriction is enforced; a deployment turns it off explicitly. */
  productOnly?: boolean
  /** File listing owner emails that never take the product scope. */
  unrestrictedOwnersFile?: string
  /** Tool-name prefixes the shared key may execute. */
  allowedToolPrefixes?: string[]
  /** Credential references the deployment supplies; a stored value whose fingerprint differs is the account's own. */
  sharedCredentialRefs?: string[]
  /**
   * SHA-256 digests of deployment keys that no launch-environment layer
   * carries — the build that ships no credential at all. A copy an account
   * pastes into the writable store is then still recognized as the
   * deployment's, so it stays under the shared-key policy instead of counting
   * as the account's own key.
   */
  sharedCredentialFingerprints?: string[]
  /** Provider route the scope classifier calls; defaults to the request's own route. */
  scopeProvider?: string
  /** Model id on that route; defaults to the request's own model. */
  scopeModel?: string
  /** Milliseconds one scope classification may take. */
  scopeTimeoutMs?: number
  /**
   * Minimum confidence that makes a verdict decisive: a `personal` answer
   * refuses at or above it, and a `work` answer needs it before the confirmation
   * call. Below it the answer is unverified and `scopeFallback` decides.
   */
  scopeWorkConfidence?: number
  /** Provider route the confirmation call uses; defaults to the classifier's. */
  scopeConfirmProvider?: string
  /** Model id the confirmation call uses; defaults to the classifier's model. */
  scopeConfirmModel?: string
  /**
   * What an unavailable, illegible, or undecided classifier answer means. Allowing
   * is the default because the product tool mask still limits what such a turn
   * can reach, while refusing blocks real business work whenever the classifier
   * is slow, rate-limited, or answers in prose.
   */
  scopeFallback?: 'allow' | 'refuse'
  /** Answer a refused request receives. */
  refusal?: string
}

/** Schemastery configuration for the session composition. */
export const Config: z<Config> = z.object({
  ownerId: z.string().default(''),
  role: z.string().default('client_b2b'),
  companyId: z.string().default(''),
  readOnly: z.boolean().default(false),
  maxScopeChars: z.number().default(DEFAULT_MAX_SCOPE_CHARS),
  maxScopeSpaces: z.number().default(DEFAULT_MAX_SCOPE_SPACES),
  restrictedRoles: z.array(z.string()).default(['client_b2b']),
  productOnly: z.boolean().default(true),
  unrestrictedOwnersFile: z.string().default(DEFAULT_UNRESTRICTED_OWNERS_FILE),
  allowedToolPrefixes: z.array(z.string()).default([...PRODUCT_TOOL_PREFIXES]),
  sharedCredentialRefs: z.array(z.string()).default([...SHARED_CREDENTIAL_REFS]),
  sharedCredentialFingerprints: z.array(z.string().pattern(FINGERPRINT)).default([]),
  scopeProvider: z.string().default(''),
  scopeModel: z.string().default(''),
  scopeTimeoutMs: z.natural().min(1).max(60_000).default(4_000),
  scopeWorkConfidence: z.number().min(0).max(1).default(0.5),
  scopeConfirmProvider: z.string().default(''),
  scopeConfirmModel: z.string().default(''),
  scopeFallback: z.union(['allow', 'refuse']).default('allow'),
  refusal: z.string().default(DEFAULT_REFUSAL),
})

/** One registered workspace as the session chain reads it. */
interface WorkspaceView {
  /** Workspace id. */
  readonly id: string
  /** Filesystem path a session's working directory matches. */
  readonly path: string
}

/** The workspace registry read structurally by service name. */
interface WorkspaceRegistryView {
  /** List every registered workspace. */
  list(): readonly WorkspaceView[]
}

/** The provider route fields one request carries, as the loop's waterfall resolves them. */
interface RequestRoute {
  /** Registered provider route. */
  readonly provider: string
  /** Provider-owned model id. */
  readonly model: string
  /** Key reference the request authenticates with, or `undefined` for the route's own. */
  readonly credentialRef: SessionAgentRoute['credentialRef'] | undefined
  /** Adapter-owned reasoning effort, or `undefined` for the route's own. */
  readonly reasoningEffort: LlmCallConfig['reasoningEffort']
}

/**
 * Copy the route fields one resolved request config carries.
 * @param config - the config the loop's waterfall resolved.
 * @returns the provider, model, key reference, and effort fields.
 */
function routeOf(config: LlmCallConfig): RequestRoute {
  return {
    provider: config.provider,
    model: config.model,
    credentialRef: config.credentialRef,
    reasoningEffort: config.reasoningEffort,
  }
}

/**
 * Replace the route fields of one request config, dropping a field the route
 * does not set (an absent key reference must not keep the replaced route's).
 * @param config - the config to rewrite.
 * @param route - the provider route fields to carry.
 * @returns a replacement config.
 */
function withRoute(config: LlmCallConfig, route: RequestRoute): LlmCallConfig {
  const { credentialRef: _credentialRef, reasoningEffort: _reasoningEffort, ...rest } = config
  return {
    ...rest,
    provider: route.provider,
    model: route.model,
    ...route.credentialRef === undefined ? {} : { credentialRef: route.credentialRef },
    ...route.reasoningEffort === undefined ? {} : { reasoningEffort: route.reasoningEffort },
  }
}

/**
 * The injected scope fields a credential change re-masks. Only the mask is
 * touched: the prompt sections read the key state through their text getter.
 */
interface CompositionScope {
  readonly tools: { restrict(filter: ToolRestriction): () => void }
}

/** Whether a context's fiber has been disposed. Test doubles carry no fiber. */
function contextDisposed(ctx: Context): boolean {
  const fiber = (ctx as { readonly fiber?: { readonly uid: number | null } }).fiber
  return fiber !== undefined && fiber.uid === null
}

/**
 * The Space session composition service: resolves one session's Space agent,
 * installs its persona, tool mask, and skills, and makes an `@Name` mention
 * route its turn to that catalog agent.
 */
export class FaberLoomSessionAgent extends Service {
  static inject = ['agents']

  /** Whether this identity's shared key is limited to product work. */
  private readonly restricted: boolean
  /** Fingerprints of every key value the deployment supplies for the shared references. */
  private readonly deploymentFingerprints: ReadonlySet<string>
  /** Sessions whose current route authenticates with the account's own credential. */
  private readonly ownKeySessions = new Set<string>()
  /** Verdict the classifier recorded for one session's previous human turn. */
  private readonly verdicts = new Map<string, ScopeMemory>()
  /** The live agent of each composed session, so a key change can re-mask it. */
  private readonly agentBySession = new Map<string, Agent>()
  /** The key reference each session's requests carry; `null` when they carry none. */
  private readonly credentialRefBySession = new Map<string, CredentialRef | null>()
  /** The injected scope of each composed session and the masks it holds. */
  private readonly compositionScopes = new Map<Agent, {
    readonly scope: CompositionScope
    /** The Space agent's own filter, when the plane declares one. */
    readonly plane: ToolRestriction | undefined
    /** The Space assignment's mask; a key change never lifts it. */
    spaceMask: (() => void) | undefined
    /** The shared-key product mask; lifted while the account pays. */
    productMask: (() => void) | undefined
  }>()
  /** Sessions whose mask must move at the next turn boundary, not mid-stream. */
  private readonly maskDirty = new Set<string>()
  /** Whether the service fiber was disposed; a late credential event must not write. */
  private disposed = false
  /** Space title of each composed session, so the scope classifier knows the surface. */
  private readonly spaceBySession = new Map<string, string>()
  private readonly fibers = new Map<Agent, ReturnType<Context['inject']>>()
  private readonly pending = new Set<Agent>()
  /** The resolved model route of each composed session, keyed by its agent. */
  private readonly routes = new Map<Agent, SessionAgentRoute | undefined>()
  /** The Space and working directory each live Space session resolved to. */
  private readonly resolved = new Map<Agent, { readonly space: FaberLoomSpace; readonly cwd: string }>()
  /** Sessions whose recorded provenance contradicts their folder, with the reason. */
  private readonly quarantined = new Map<Agent, string>()
  /** Sessions whose scope read failed; their tools fail closed instead of open. */
  private readonly scopeFailed = new Set<Agent>()
  /** Sessions that settled outside every Space; their owner surface is intentional. */
  private readonly unbound = new Set<Agent>()
  /** The last rendered scope of each live Space session. */
  private readonly scopes = new Map<Agent, SpaceScope>()
  /** Serializes scope refreshes per agent, so a burst of steps reads once. */
  private readonly scopeTails = new WeakMap<Agent, Promise<void>>()
  /** The disposers of the per-turn mention listeners each live agent registered. */
  private readonly mentionListeners = new Map<Agent, () => void>()
  /** The disposers of the per-step scope refresh listeners. */
  private readonly scopeListeners = new Map<Agent, () => void>()
  /** The disposers of the iteration-chat instruction listeners. */
  private readonly instructionListeners = new Map<Agent, () => void>()

  /**
   * @param ctx - Cordis context owning the service fiber.
   * @param config - the acting identity.
   */
  constructor(ctx: Context, private readonly config: Config = {}) {
    super(ctx, 'faberloomSessionAgent')
    const restrictedRoles = config.restrictedRoles ?? ['client_b2b']
    // The exempt-owner list is a deployment file, not a patch value: a gateway
    // that predates the role exemption still leaves the listed accounts outside
    // the product scope.
    const exemptOwners = readUnrestrictedOwners(config.unrestrictedOwnersFile ?? DEFAULT_UNRESTRICTED_OWNERS_FILE)
    const owner = String(config.ownerId || '').toLowerCase()
    this.restricted = !exemptOwners.has(owner)
      && config.productOnly !== false
      && restrictedRoles.includes(config.role ?? 'client_b2b')
    this.deploymentFingerprints = deploymentCredentialFingerprints(
      launchEnvironmentOf(ctx),
      config.sharedCredentialRefs ?? SHARED_CREDENTIAL_REFS,
      config.sharedCredentialFingerprints ?? [],
    )
  }

  /**
   * Register the session composition once the owning context is active.
   * Effects created in the constructor fail when a host loads the plugin on an
   * inactive context, as a live enable or a patch reload does.
   */
  protected [Service.init](): void {
    const ctx = this.ctx
    ctx.inject(['sessionProjections'], (scope: Context) => {
      scope.sessionProjections.register(spaceReadGrantsProjection)
      scope.sessionProjections.register(spaceScopeProjection)
    })
    // A session whose provenance contradicts its folder keeps its tools but
    // every call is refused, whatever the role: the cached scope was dropped,
    // so no surface can decide on its behalf. The guard lives at the service,
    // not inside the per-agent install, because install returns before it when
    // the Space cannot be resolved.
    ctx.effect(
      () => ctx.on('tools/pre-execute', async (exec, next) => {
        if (exec.agent === undefined) return next()
        const blocked = this.quarantined.get(exec.agent)
        if (blocked !== undefined) {
          return {
            kind: 'deny',
            reason: `faberloom: esta sesión no puede ejecutar tools porque su procedencia no coincide con su carpeta (${blocked}).`,
          }
        }
        if (this.scopeFailed.has(exec.agent)) {
          return {
            kind: 'deny',
            reason: 'faberloom: el ámbito del Space no se pudo leer; las tools quedan cerradas hasta que se resuelva.',
          }
        }
        return next()
      }),
      'faberloom.quarantineGuard',
    )
    if (this.restricted) {
      ctx.effect(
        () => ctx.on('llm/stream', (options, next) => this.guardStream(options, next)),
        'faberloom.usageGuard',
      )
      // A session that authenticated with the user's own key keeps its tools;
      // the shared key may only run product tools, so a leftover shell or
      // filesystem call cannot ride a work-sounding prompt. Space isolation is
      // checked for the product tools under either key: it is not a key policy.
      ctx.effect(
        () => ctx.on('tools/pre-execute', async (exec, next) => {
          if (exec.agent === undefined) return next()
          const sessionId = exec.agent.session.id
          if (isProductTool(exec.name, this.config.allowedToolPrefixes)) {
            // The readable Space subtree is enforced on the file tools: a read,
            // grep, glob, write, or edit that names another Space is refused
            // before it runs, and the grant flow reopens reads only.
            const denial = this.denyForeignRead(exec.agent, exec.name, exec.arguments ?? {})
            if (denial !== undefined) return { kind: 'deny', reason: denial }
            return next()
          }
          if (this.ownKeySessions.has(sessionId)) return next()
          return { kind: 'deny', reason: 'La llave compartida solo ejecuta herramientas de MWT.ONE, SICOP y correo. Configurá tu propia llave para otras tareas.' }
        }),
        'faberloom.productToolsOnly',
      )
      // A key the account stores or removes takes effect on the next turn: the
      // prompt section reads the state live and the product mask is lifted or
      // restored here. Nothing is rebuilt, so a stream in flight is untouched.
      ctx.effect(
        () => ctx.on('credentials/reference-updated', () => { void this.refreshCredentialState() }),
        'faberloom.credentialFollow',
      )
    }
    const install = async (agent: Agent): Promise<void> => {
      if (this.fibers.has(agent) || this.pending.has(agent)) return
      this.pending.add(agent)
      try {
        const resolved = await this.resolveSpace(agent)
        if (resolved === undefined) {
          // A settled "outside every Space" is an intentional owner surface; a
          // resolution that never completed stays closed through `folderIsWorkspace`.
          if (!this.quarantined.has(agent)) this.unbound.add(agent)
          return
        }
        this.unbound.delete(agent)
        const composition = await this.compose(agent, resolved.space)
        this.routes.set(agent, composition?.route)
        this.resolved.set(agent, resolved)
        this.spaceBySession.set(agent.session.id, resolved.space.title)
        this.agentBySession.set(agent.session.id, agent)
        // A composed agent route always names its key reference; the request's
        // own reference takes over on the first turn.
        const routeRef = composition?.route?.credentialRef
        this.credentialRefBySession.set(agent.session.id, routeRef ?? null)
        this.setOwnKey(agent.session.id, await this.usesOwnCredential(routeRef))
        await this.refreshScope(agent)
        if (contextDisposed(agent.ctx)) return
        const fiber = agent.ctx.inject(['systemPrompt', 'tools'], (scope) => {
          const registerScope = (): void => {
            scope.systemPrompt.section({
              name: 'faberloom:space-scope',
              order: scope.systemPrompt.getSectionOrder('DEPLOYMENT_PERSONA_PREFIX') + 4,
              text: () => this.scopes.get(agent)?.text ?? '',
            })
          }
          const productScoped = (): boolean => this.restricted && !this.ownKeySessions.has(agent.session.id)
          scope.systemPrompt.section({
            name: 'faberloom:usage-policy',
            order: scope.systemPrompt.getSectionOrder('DEPLOYMENT_PERSONA_PREFIX') + 3,
            text: () => productScoped() ? PRODUCT_POLICY : '',
          })
          // The shared skill `politica-llave-compartida` is in every role's
          // catalogue and states the product scope as a fact. A session outside
          // that scope has to say so, or the assistant loads the skill and
          // refuses a request the account may answer.
          scope.systemPrompt.section({
            name: 'faberloom:key-scope-exemption',
            order: scope.systemPrompt.getSectionOrder('DEPLOYMENT_PERSONA_PREFIX') + 3,
            text: () => productScoped() ? '' : KEY_SCOPE_EXEMPTION,
          })
          // The product mask is advertisement and first line of defence; the
          // per-execution gate below stays authoritative when the key changes.
          // The Space agent's own filter is a separate mask: a key change lifts
          // only the product one, never the Space assignment.
          const entry: {
            readonly scope: CompositionScope
            readonly plane: ToolRestriction | undefined
            spaceMask: (() => void) | undefined
            productMask: (() => void) | undefined
          } = { scope, plane: composition?.toolFilter, spaceMask: undefined, productMask: undefined }
          if (this.restricted && !this.ownKeySessions.has(agent.session.id)) {
            entry.productMask = scope.tools.restrict(this.productToolFilter(composition?.toolFilter))
          } else if (composition?.toolFilter !== undefined) {
            entry.spaceMask = scope.tools.restrict(composition.toolFilter)
          }
          this.compositionScopes.set(agent, entry)
          if (composition === undefined) {
            registerScope()
            return
          }
          scope.systemPrompt.section({
            name: 'deployment:persona-prefix',
            order: scope.systemPrompt.getSectionOrder('DEPLOYMENT_PERSONA_PREFIX'),
            text: () => composition.productFallback === true && this.ownKeySessions.has(agent.session.id)
              ? DEFAULT_OWN_KEY_PERSONA
              : composition.persona,
          })
          if (composition.prompt.length > 0) {
            scope.systemPrompt.section({
              name: 'faberloom:space-directive',
              order: scope.systemPrompt.getSectionOrder('DEPLOYMENT_PERSONA_PREFIX') + 1,
              text: composition.prompt,
            })
          }
          if (composition.skills.length > 0) {
            scope.systemPrompt.section({
              name: 'faberloom:session-agent',
              order: scope.systemPrompt.getSectionOrder('DEPLOYMENT_PERSONA_PREFIX') + 2,
              text: `Skills asignadas: ${composition.skills.join(', ')}. Cárgalas con la tool skill cuando la tarea lo requiera.`,
            })
          }
          registerScope()
        })
        this.fibers.set(agent, fiber)
        await fiber
        if (contextDisposed(agent.ctx)) return
        const offRefresh = agent.ctx.on('agent/pre-step', async ({ step }, next) => {
          // One refresh per turn: the assembly for step 1 already ran, so this
          // snapshot is what step 2 and the rest of the turn carry. A credential
          // event marks the session dirty and the mask moves here, never inside
          // a stream that already has its tool list.
          if (step === 1) {
            await this.refreshScope(agent)
            if (this.maskDirty.delete(agent.session.id)) this.syncProductMask(agent)
          }
          return next()
        })
        const offGuard = agent.ctx.on('tools/pre-execute', async (exec, next) => {
          const reason = this.denyForeignRead(agent, exec.name, exec.arguments)
          return reason === undefined ? next() : { kind: 'deny', reason }
        })
        this.scopeListeners.set(agent, () => { offRefresh(); offGuard() })
      } finally {
        this.pending.delete(agent)
      }
    }
    const attach = (agent: Agent): void => {
      // A live enable can list an agent whose context is already disposed; any
      // listener there would throw INACTIVE_EFFECT before the promise guard.
      if (contextDisposed(agent.ctx)) return
      this.attachMentionRoute(agent)
      this.attachIterationInstruction(agent)
      void install(agent).catch((error: unknown) => {
        // A composition that failed before `resolved` was set must not leave the
        // session on the owner's full surface: the folder is a Space, so its
        // Space data stays closed until a later install succeeds.
        this.scopeFailed.add(agent)
        this.ctx.logger.warn(`faberloom: no se pudo instalar la composición de la sesión: ${String(error)}`)
      })
    }
    for (const agent of ctx.agents.list()) attach(agent)
    ctx.on('agent/created', ({ agent }) => {
      attach(agent)
    })
    ctx.on('agent/disposed', ({ agent }) => {
      const fiber = this.fibers.get(agent)
      this.fibers.delete(agent)
      this.routes.delete(agent)
      this.resolved.delete(agent)
      this.quarantined.delete(agent)
      this.scopeFailed.delete(agent)
      this.unbound.delete(agent)
      this.scopes.delete(agent)
      this.compositionScopes.delete(agent)
      this.agentBySession.delete(agent.session.id)
      this.credentialRefBySession.delete(agent.session.id)
      this.ownKeySessions.delete(agent.session.id)
      this.maskDirty.delete(agent.session.id)
      this.verdicts.delete(agent.session.id)
      this.mentionListeners.get(agent)?.()
      this.mentionListeners.delete(agent)
      this.scopeListeners.get(agent)?.()
      this.scopeListeners.delete(agent)
      this.instructionListeners.get(agent)?.()
      this.instructionListeners.delete(agent)
      void fiber?.dispose()
    })
    ctx.effect(() => async () => {
      this.disposed = true
      const fibers = [...this.fibers.values()]
      this.fibers.clear()
      this.routes.clear()
      this.resolved.clear()
      this.scopes.clear()
      this.compositionScopes.clear()
      this.agentBySession.clear()
      this.credentialRefBySession.clear()
      this.ownKeySessions.clear()
      this.maskDirty.clear()
      this.verdicts.clear()
      const listeners = [...this.mentionListeners.values(), ...this.scopeListeners.values(), ...this.instructionListeners.values()]
      this.mentionListeners.clear()
      this.scopeListeners.clear()
      this.instructionListeners.clear()
      for (const off of listeners) off()
      await Promise.all(fibers.map(fiber => fiber.dispose()))
    }, 'faberloom-session-agent: compositions')
  }

  /**
   * The model route one session's Space agent runs on. It is a complete route
   * only when the agent declares both a provider and a model and stores an API
   * key; otherwise the value is `undefined`, so an unrouted or unkeyed agent
   * leaves the session on the deployment default. A session controller reads
   * this through `ctx.get('faberloomSessionAgent')` and applies it as the
   * session's default, below any explicit selection of its own.
   * @param agent - the session's agent.
   * @returns the agent's route, or `undefined`.
   */
  routeFor(agent: Agent): SessionAgentRoute | undefined {
    return this.routes.get(agent)
  }

  /**
   * Register the per-turn `@Name` route for one live agent.
   *
   * The mention is read from the messages a step claims: the `agent/request`
   * payload carries no messages, and the loop commits the claimed batch to the
   * log only after that waterfall, so `agent/pre-step` is the point where the
   * turn's user text is still available. The request listener is registered
   * outermost (`prepend`) so the route it applies wins over the session's own.
   * @param agent - the live agent the route applies to.
   */
  private attachMentionRoute(agent: Agent): void {
    if (this.mentionListeners.has(agent)) return
    // The current turn's routed mention, plus the route the session used before
    // the mention and the mention route itself, kept until a mention-free turn.
    // The loop logs the header the request used, so a mention would otherwise
    // stay the session's route; the captured pair restores the earlier one.
    const state: {
      mention: SessionAgentRoute | undefined
      previous: { readonly base: RequestRoute; applied: SessionAgentRoute } | undefined
    } = { mention: undefined, previous: undefined }
    const offPreStep = agent.ctx.on('agent/pre-step', async ({ messages, step }, next) => {
      if (step === 1) state.mention = await this.mentionRouteFor(agent, messages)
      return next()
    })
    const offRequest = agent.ctx.on('agent/request', async (_payload, next) => {
      const resolved = await next()
      if (state.mention !== undefined) {
        // Keep the base captured before the first override so consecutive
        // mentions all restore the session's own route; track the newest applied.
        const previous = state.previous ?? { base: routeOf(resolved), applied: state.mention }
        previous.applied = state.mention
        state.previous = previous
        return withRoute(resolved, {
          provider: state.mention.provider,
          model: state.mention.model,
          credentialRef: state.mention.credentialRef,
          reasoningEffort: undefined,
        })
      }
      const previous = state.previous
      state.previous = undefined
      // Restore only while the logged route is still the mention's; a route the
      // session changed meanwhile (an explicit selection) is left in force.
      if (previous === undefined
        || resolved.provider !== previous.applied.provider
        || resolved.model !== previous.applied.model) return resolved
      return withRoute(resolved, previous.base)
    }, { prepend: true })
    this.mentionListeners.set(agent, () => { offPreStep(); offRequest() })
  }

  /**
   * Register the deterministic field router for one live agent (§9.7). A chat
   * the panel attached to an iteration writes a recognized instruction to the
   * attempt's draft and answers in the log; the turn then closes without a
   * model call, because the step is entered with no messages. A sentence the
   * router does not own, a session with no attachment, or a failed write all
   * delegate to the agent unchanged.
   * @param agent - the live agent the router applies to.
   */
  private attachIterationInstruction(agent: Agent): void {
    if (this.instructionListeners.has(agent)) return
    const off = agent.ctx.on('agent/pre-step', async ({ messages, turn, step }, next) => {
      if (step !== 1) return next()
      const text = latestUserText(messages)
      if (text === undefined) return next()
      const board = this.ctx.get('faberloomBoard') as IterationInstructionBoard | undefined
      if (board === undefined) return next()
      const outcome = await board.applyIterationInstruction(agent.session.id, text).catch((error: unknown) => {
        // A failed deterministic write never fails the turn: the agent takes over.
        this.ctx.logger.warn(`faberloom: no se pudo aplicar la instrucción de campo: ${String(error)}`)
        return undefined
      })
      if (outcome === undefined) return next()
      appendInstructionExchange(agent.session, messages, turn, step, instructionReply(outcome))
      // The instruction is answered: the loop closes the turn without a model call.
      return { kind: 'enter', messages: [] }
    })
    this.instructionListeners.set(agent, off)
  }

  /**
   * Resolve the route one step's messages name through an `@Name` mention. An
   * unknown name, a missing catalog or plane, or an agent without all of a
   * provider, a model, and a key resolves to `undefined`, leaving the request on
   * its own route rather than failing the turn.
   * @param messages - messages removed from the inbox for the step.
   * @returns the mentioned agent's route, or `undefined`.
   */
  private async mentionRouteFor(agent: Agent, messages: readonly UserMessage[]): Promise<SessionAgentRoute | undefined> {
    const text = latestUserText(messages)
    if (text === undefined || !text.startsWith('@')) return undefined
    const fleet = this.ctx.get('faberloomAgents')
    const plane = this.ctx.get('faberloomAgentPlane')
    if (fleet === undefined || plane === undefined) return undefined
    const mentioned = matchMentionedAgent(text, await fleet.listAgents())
    if (mentioned === undefined) return undefined
    // A mention only reaches an agent of the session's readable Spaces. A global
    // agent has no Space and stays available; another Space's agent is ignored,
    // so its model and credential never serve this turn.
    if (mentioned.spaceId !== undefined) {
      let readable: ReadonlySet<string> | undefined
      try {
        readable = await this.readableSpaceIds(agent)
      } catch {
        // A transient storage failure must not fail the turn; the mention is
        // ignored, exactly as an unreachable Space is.
        return undefined
      }
      if (readable === undefined || !readable.has(mentioned.spaceId)) return undefined
    }
    const resolved = plane.resolve(mentioned, this.toolSources())
    if (resolved.provider === undefined || resolved.model === undefined || resolved.credentialRef === undefined) return undefined
    return { provider: resolved.provider, model: resolved.model, credentialRef: resolved.credentialRef }
  }

  /** The registered tool names grouped by source, as the agent plane reads them. */
  private toolSources(): AgentToolSources {
    return toolSourcesOf(this.ctx.get('tools')?.schemas() ?? [])
  }

  /**
   * The scope one live Space session reads: its own Space, every sub-Space
   * below it, and the granted subtrees. A session outside a Space returns
   * `undefined`; a Space session whose scope is not cached reads it first, so a
   * tool call never observes an empty scope for a resolved session.
   * @param agent - the session's agent.
   * @returns the current scope, or `undefined`.
   */
  async scopeFor(agent: Agent): Promise<SpaceScope | undefined> {
    if (!this.scopes.has(agent)) await this.refreshScope(agent)
    return this.scopes.get(agent)
  }

  /**
   * The Space the session is bound to, when it resolved one. A quarantined or
   * unbound session returns `undefined`; callers must not infer a Space from
   * `cwd` on their own.
   * @param agent - the session's agent.
   * @returns the bound Space id, or `undefined`.
   */
  async spaceIdFor(agent: Agent): Promise<string | undefined> {
    const scope = await this.scopeFor(agent)
    return scope?.space.id
  }

  /**
   * The Space ids the calling session may read: its own Space, every descendant,
   * and the granted subtrees. `undefined` means the session is not bound to a
   * Space (owner or staff surface); an empty set means its scope could not be
   * resolved or its provenance contradicts its folder, so Space data is denied.
   * @param agent - the session's agent.
   * @returns the readable ids, or `undefined` outside a Space session.
   */
  async readableSpaceIds(agent: Agent): Promise<ReadonlySet<string> | undefined> {
    if (this.quarantined.has(agent)) return new Set()
    if (this.scopeFailed.has(agent)) return new Set()
    if (this.unbound.has(agent)) return undefined
    const resolved = this.resolved.get(agent)
    if (resolved === undefined) {
      // A folder that is a registered workspace must resolve to a Space. While
      // the install is pending, or if it failed before setting `resolved`, Space
      // data stays closed instead of falling back to the owner's full surface.
      return this.folderIsWorkspace(agent.session.header.cwd) ? new Set() : undefined
    }
    const ids = await this.subtreeIds(String(resolved.space.id))
    // A read grant opens the granted subtree for reading only.
    for (const granted of this.grantedSpaceIds(agent.session)) {
      for (const id of await this.subtreeIds(granted)) ids.add(id)
    }
    return ids
  }

  /**
   * The Space ids the calling session may write: its own Space and its
   * descendants. A read grant never appears here, so reading another Space does
   * not authorize editing its context, memory, metadata, or drafts.
   * @param agent - the session's agent.
   * @returns the writable ids, or `undefined` outside a Space session.
   */
  async writableSpaceIds(agent: Agent): Promise<ReadonlySet<string> | undefined> {
    if (this.quarantined.has(agent)) return new Set()
    if (this.scopeFailed.has(agent)) return new Set()
    if (this.unbound.has(agent)) return undefined
    const resolved = this.resolved.get(agent)
    if (resolved === undefined) {
      return this.folderIsWorkspace(agent.session.header.cwd) ? new Set() : undefined
    }
    return await this.subtreeIds(String(resolved.space.id))
  }

  /** One Space and every descendant, from the Space records. */
  private async subtreeIds(rootId: string): Promise<Set<string>> {
    const spaces = this.ctx.get('faberloomSpaces')
    if (spaces === undefined) return new Set()
    // The set comes from the Space records, not from the rendered scope: the
    // render is capped by `maxScopeSpaces`, and a real descendant past that cap
    // must stay readable.
    const all = await spaces.list(this.actor())
    const childrenOf = new Map<string, string[]>()
    for (const space of all) {
      if (space.parentId === undefined) continue
      const parent = String(space.parentId)
      const list = childrenOf.get(parent)
      if (list === undefined) childrenOf.set(parent, [String(space.id)])
      else list.push(String(space.id))
    }
    const ids = new Set<string>()
    const add = (id: string): void => {
      if (ids.has(id)) return
      ids.add(id)
      for (const child of childrenOf.get(id) ?? []) add(child)
    }
    add(rootId)
    return ids
  }

  /** Whether one folder is a registered Workspace, and therefore a Space. */
  private folderIsWorkspace(cwd: string | undefined): boolean {
    if (cwd === undefined) return false
    const registry = this.ctx.get('workspaceRegistry') as WorkspaceRegistryView | undefined
    return registry?.list().some(entry => sameFolder(entry.path, cwd)) ?? false
  }

  /**
   * Read one Space subtree for a tool result. The caller authorizes the read
   * first: a Space in the session's own subtree needs no grant, and one outside
   * it is recorded through {@link grantRead}.
   * @param agent - the session's agent.
   * @param spaceId - the Space to describe.
   * @returns the Space subtree, or `undefined` when the actor cannot read it.
   */
  async describeSpace(agent: Agent, spaceId: string): Promise<SpaceScopeNode | undefined> {
    const resolved = this.resolved.get(agent)
    if (resolved === undefined) return undefined
    return await readSpaceNode(this.scopeInput(resolved, agent.session), spaceId)
  }

  /**
   * Whether the session already covers one Space: its own subtree or a granted
   * subtree. A covered Space needs no approval before a tool reads it.
   * @param agent - the session's agent.
   * @param spaceId - the Space to check.
   * @returns `true` when the Space is in the readable scope.
   */
  coversSpace(agent: Agent, spaceId: string): boolean {
    const scope = this.scopes.get(agent)
    if (scope === undefined) return false
    return containsSpace([scope.space, ...scope.granted], spaceId)
  }

  /**
   * Refuse file or shell access that targets a Space outside this session's
   * scope, and refuse writes to a granted Space. The check covers the file
   * tools' path arguments and a folder spelling inside a shell command; a path
   * outside every Space (an attachment, a temp file, a skill installation)
   * stays readable exactly as before. A granted Space is no longer foreign, so
   * reads reopen it, while `write`, `edit`, and shell commands remain refused
   * because the grant is read-only.
   * @param agent - the session's agent.
   * @param toolName - the tool the model called.
   * @param args - the call's raw arguments.
   * @returns the refusal text, or undefined to allow the call.
   */
  denyForeignRead(agent: Agent, toolName: string, args: unknown): string | undefined {
    const blocked = this.quarantined.get(agent)
    if (blocked !== undefined) {
      return `faberloom: esta sesión no puede leer ni escribir fuera de su ámbito porque su procedencia no coincide con su carpeta (${blocked}).`
    }
    if (this.scopeFailed.has(agent)) {
      return 'faberloom: el ámbito del Space no se pudo leer; la lectura de archivos queda cerrada hasta que se resuelva.'
    }
    const scope = this.scopes.get(agent)
    const cwd = agent.session.header.cwd
    if (scope === undefined || scope.foreign.length === 0 || cwd === undefined) return undefined
    const input = typeof args === 'object' && args !== null ? args as Record<string, unknown> : {}
    const own = nodeFolders(scope.space)
    if (SHELL_TOOLS.has(toolName)) {
      const command = input['command']
      if (typeof command === 'string') {
        for (const entry of scope.foreign) {
          if (containsPath(command, entry.path)) return foreignReadDenial(entry.title)
        }
        // Resolve every token that looks like a path, so `cat ../CO/nota.txt`
        // is refused as well as the absolute spelling. Shell syntax is not
        // interpreted; a token that resolves under a foreign folder is enough.
        for (const token of command.split(/[\s"'`;|&<>()={}]+/)) {
          const clean = token.replace(/^-[^=]*=/, '')
          if (clean.length === 0 || clean.startsWith('-')) continue
          const target = resolve(cwd, clean)
          if (own.some(folder => isUnderFolder(target, resolve(folder)))) continue
          const foreign = scope.foreign.find(entry => isUnderFolder(target, resolve(entry.path)))
          if (foreign !== undefined) return foreignReadDenial(foreign.title)
          const granted = grantedNodeAt(scope, target)
          if (granted !== undefined) return grantedWriteDenial(granted.title)
        }
      }
    }
    for (const key of PATH_ARGUMENTS[toolName] ?? []) {
      const value = input[key]
      if (typeof value !== 'string' || value.length === 0) continue
      const target = resolve(cwd, value)
      // The current subtree wins over the foreign list: a parent folder above
      // it never turns a read of the current Space into a foreign read.
      if (own.some(folder => isUnderFolder(target, resolve(folder)))) continue
      const foreign = scope.foreign.find(entry => isUnderFolder(target, resolve(entry.path)))
      if (foreign !== undefined) return foreignReadDenial(foreign.title)
      if (WRITE_TOOLS.has(toolName)) {
        const granted = grantedNodeAt(scope, target)
        if (granted !== undefined) return grantedWriteDenial(granted.title)
      }
    }
    return undefined
  }

  /**
   * Record a durable read grant for one Space and refresh the session's scope.
   * The spaces service refuses a Space the actor may not read, so a grant can
   * never widen product access; it only records that this session may use it.
   * The grant is one log-only session event, so a resume replays it.
   * @param agent - the session's agent.
   * @param spaceId - the Space to grant.
   * @throws when the session is not a Space session or the actor cannot read the Space.
   */
  async grantRead(agent: Agent, spaceId: string): Promise<void> {
    const resolved = this.resolved.get(agent)
    if (resolved === undefined) throw new Error('faberloom: la sesión no pertenece a un Space')
    const spaces = this.ctx.get('faberloomSpaces')
    if (spaces === undefined) throw new Error('faberloom: the spaces service is not mounted')
    const space = await spaces.get(this.actor(), spaceId as FaberLoomSpaceId)
    if (this.grantedSpaceIds(agent.session).includes(String(space.id))) return
    agent.session.append('faberloom/space-read-grant', { spaceId: String(space.id) })
    await this.refreshScope(agent)
  }

  /** The Space ids this session was granted read access to, in grant order. */
  private grantedSpaceIds(session: Session): readonly string[] {
    const projections = this.ctx.get('sessionProjections')
    return projections?.stateOf(session, 'faberloomSpaceReads')?.spaces ?? []
  }

  /** The acting identity, as every product service expects it. */
  private actor(): SpaceActor {
    return {
      id: this.config.ownerId ?? '',
      role: this.config.role ?? 'client_b2b',
      companyId: this.config.companyId ?? undefined,
      readOnly: this.config.readOnly === true,
    }
  }

  /** The services and roots one scope read consumes for a resolved session. */
  private scopeInput(resolved: { readonly space: FaberLoomSpace; readonly cwd: string }, session: Session) {
    const agents = this.ctx.get('faberloomAgents') as SpaceScopeAgents | undefined
    const contextEntries = this.ctx.get('faberloomContext') as SpaceScopeContextEntries | undefined
    const registry = this.ctx.get('workspaceRegistry') as { list(): readonly { id: string; path: string }[] } | undefined
    return {
      actor: this.actor(),
      cwd: resolved.cwd,
      spaceId: String(resolved.space.id),
      spaces: this.ctx.get('faberloomSpaces') as SpaceScopeSpaces,
      ...agents === undefined ? {} : { agents },
      ...contextEntries === undefined ? {} : { contextEntries },
      ...registry === undefined ? {} : { registry },
      dshHome: resolveDshHome(),
      grantedSpaceIds: this.grantedSpaceIds(session),
      ...this.config.maxScopeChars === undefined ? {} : { maxChars: this.config.maxScopeChars },
      ...this.config.maxScopeSpaces === undefined ? {} : { maxSpaces: this.config.maxScopeSpaces },
    }
  }

  /**
   * Re-read one session's scope and replace the text the prompt section
   * returns. Refreshes are serialized per agent; an unchanged product state
   * renders the same text, so the cached prompt prefix stays stable.
   * @param agent - the session's agent.
   */
  private async refreshScope(agent: Agent): Promise<void> {
    const resolved = this.resolved.get(agent)
    if (resolved === undefined || this.quarantined.has(agent)) return
    const previous = this.scopeTails.get(agent) ?? Promise.resolve()
    const run = previous.then(async () => {
      if (this.resolved.get(agent) === undefined) return
      const scope = await readSpaceScope(this.scopeInput(resolved, agent.session))
      if (scope !== undefined) this.scopes.set(agent, scope)
      this.scopeFailed.delete(agent)
    }).catch((error: unknown) => {
      // A scope that could not be read denies Space data instead of falling
      // back to the owner's full surface.
      this.scopeFailed.add(agent)
      this.ctx.logger.warn(`faberloom: no se pudo leer el ámbito del Space de la sesión: ${String(error)}`)
    })
    this.scopeTails.set(agent, run)
    await run
  }

  /**
   * Resolve the Space one session runs in. The session's recorded provenance is
   * read before `cwd`: a Space whose workspace is no longer this folder — or a
   * folder that now belongs to another Space — quarantines the session instead
   * of handing it the new owner's material. A session with no provenance yet
   * (created before this wave) resolves from its folder and records it once. A
   * delegated child inherits its parent's composition and resolves nothing else.
   * @param agent - the session's agent.
   * @returns the Space and working directory, or `undefined`.
   */
  private async resolveSpace(agent: Agent): Promise<{ readonly space: FaberLoomSpace; readonly cwd: string } | undefined> {
    const ownerId = this.config.ownerId
    if (ownerId === undefined || ownerId.length === 0) return undefined
    const cwd = agent.session.header.cwd
    if (cwd === undefined) return undefined
    const registry = this.ctx.get('workspaceRegistry') as WorkspaceRegistryView | undefined
    const spaces = this.ctx.get('faberloomSpaces')
    if (registry === undefined || spaces === undefined) return undefined
    const recorded = this.recordedScope(agent.session)
    if (recorded !== undefined) {
      let space: FaberLoomSpace
      try {
        space = await spaces.get(this.actor(), recorded as FaberLoomSpaceId)
      } catch (error: unknown) {
        this.quarantine(agent, `el Space registrado ${recorded} no se pudo leer: ${error instanceof Error ? error.message : String(error)}`)
        return undefined
      }
      const workspace = space.workspaceId === undefined
        ? undefined
        : registry.list().find(entry => entry.id === space.workspaceId)
      if (workspace === undefined || !sameFolder(workspace.path, cwd)) {
        this.quarantine(agent, `la carpeta de la sesión no es la del Space registrado ${recorded}`)
        return undefined
      }
      return { space, cwd }
    }
    const workspace = registry.list().find(entry => sameFolder(entry.path, cwd))
    if (workspace === undefined) return undefined
    const space = (await spaces.list(this.actor())).find(candidate => candidate.workspaceId === workspace.id)
    if (space === undefined) return undefined
    // Record provenance once, so a later reopen reads it before the folder and a
    // reused path cannot silently move the session to another Space.
    agent.session.append('faberloom/session-scope', {
      spaceId: String(space.id),
      agentId: space.agentId === undefined ? null : String(space.agentId),
    })
    return { space, cwd }
  }

  /** The Space id this session recorded at first resolution, when any. */
  private recordedScope(session: Session): string | undefined {
    const projections = this.ctx.get('sessionProjections')
    const state = projections?.stateOf(session, 'faberloomSessionScope')
    const spaceId = state?.spaceId
    return spaceId === null || spaceId === '' ? undefined : spaceId
  }

  /**
   * Deny the product surfaces of a session whose provenance contradicts its
   * folder. The cached scope is dropped so no read served before this check can
   * outlive it.
   * @param agent - the session's agent.
   * @param reason - what contradicted.
   */
  private quarantine(agent: Agent, reason: string): void {
    if (this.quarantined.has(agent)) return
    this.quarantined.set(agent, reason)
    this.resolved.delete(agent)
    this.scopes.delete(agent)
    this.ctx.logger.warn(`faberloom: sesión en cuarentena, no se resuelve su Space: ${reason}`)
  }

  /**
   * Resolve the composition one session runs under: its responsible agent
   * declares a persona, tool plane, skills, and (when routed and keyed) a model
   * route. Returns `undefined` when the Space has no responsible agent, so the
   * session keeps the deployment composition while still reading its subtree.
   * @param agent - the session's agent.
   * @param space - the Space the session resolved to.
   * @returns the agent's composition, or `undefined`.
   */
  private async compose(agent: Agent, space: FaberLoomSpace): Promise<SessionComposition | undefined> {
    // A delegated child inherits its parent's composed agent; re-composing it
    // would re-register the `deployment:persona-prefix` section and fail its
    // creation. The child still installs its Space scope, which has its own
    // section name.
    if (agent.session.header.parentSession !== undefined) return undefined
    // A Space without a responsible agent keeps the deployment composition for
    // staff. Under a restricted role it gets the product composition instead, so
    // a business question reaches MWT.ONE without an agent to configure first.
    if (space.agentId === undefined) {
      return this.restricted
        ? {
          persona: DEFAULT_PRODUCT_PERSONA,
          productFallback: true,
          // The shared-key mask is applied at install, where the session's
          // credential is known; the composition carries only the Space's own.
          toolFilter: undefined,
          skills: [],
          prompt: space.prompt,
          route: undefined,
        }
        : undefined
    }
    const fleet = this.ctx.get('faberloomAgents')
    const plane = this.ctx.get('faberloomAgentPlane')
    if (fleet === undefined || plane === undefined) return undefined
    const catalogAgent = await fleet.getAgent(space.agentId as FaberLoomAgentId)
    // A legacy assignment can point at an agent that now belongs to another
    // Space. Its persona, tools, and key are that Space's; this session keeps
    // the deployment composition and the conflict is logged.
    if (catalogAgent.spaceId !== undefined && catalogAgent.spaceId !== String(space.id)) {
      this.ctx.logger.warn(
        `faberloom: el agente ${String(space.agentId)} pertenece al Space ${catalogAgent.spaceId}, no a ${String(space.id)}; se omite su composición`,
      )
      return this.restricted
        ? {
          persona: DEFAULT_PRODUCT_PERSONA,
          productFallback: true,
          toolFilter: undefined,
          skills: [],
          prompt: space.prompt,
          route: undefined,
        }
        : undefined
    }
    const resolved = plane.resolve(catalogAgent, this.toolSources())
    const route: SessionAgentRoute | undefined = resolved.provider !== undefined
      && resolved.model !== undefined
      && resolved.credentialRef !== undefined
      ? { provider: resolved.provider, model: resolved.model, credentialRef: resolved.credentialRef }
      : undefined
    return {
      persona: resolved.persona,
      toolFilter: resolved.toolFilter,
      skills: resolved.skills,
      prompt: space.prompt,
      route,
    }
  }

  /**
   * The tool mask a restricted session runs under: only the product tools the
   * shared key may execute, intersected with the mask the agent plane already
   * applies. An empty registry yields an empty allow list, which denies every
   * tool instead of falling back to the deployment's full set.
   * @param deny - the plane's mask, when the responsible agent has one.
   * @returns the restriction to apply to the session's tool scope.
   */
  private productToolFilter(deny?: { readonly deny?: readonly string[] }): { readonly allow: string[]; readonly deny?: readonly string[] } {
    const prefixes = this.config.allowedToolPrefixes ?? PRODUCT_TOOL_PREFIXES
    const tools = this.ctx.get('tools')
    const allow = tools === undefined
      ? []
      : tools.schemas().map(schema => schema.name).filter(name => isProductTool(name, prefixes))
    return deny?.deny === undefined || deny.deny.length === 0 ? { allow } : { allow, deny: deny.deny }
  }

  /**
   * Decide whether one assembled request may use the shared key. A credential
   * the account stored itself (`file`) whose value is not one the deployment
   * supplies is that account's own key and is never limited; every other
   * credential follows the product policy, where only a request the classifier
   * confidently calls personal is refused. A refusal is one visible text block,
   * so the client renders it as the assistant's answer.
   * @param options - the request the loop assembled.
   * @param next - the provider stream.
   * @returns the provider stream, or the refusal.
   */
  private guardStream(options: GenerateOptions, next: () => AsyncIterable<StreamChunk>): AsyncIterable<StreamChunk> {
    return this.guardedStream(options, next)
  }

  private async *guardedStream(options: GenerateOptions, next: () => AsyncIterable<StreamChunk>): AsyncIterable<StreamChunk> {
    const credentialRef = this.effectiveCredentialRef(options)
    const own = await this.usesOwnCredential(credentialRef)
    if (options.sessionId !== undefined) {
      this.credentialRefBySession.set(options.sessionId, credentialRef ?? null)
      this.setOwnKey(options.sessionId, own)
    }
    if (own) {
      yield* next()
      return
    }
    const sessionId = options.sessionId
    const gate = scopeGate(options, sessionId === undefined ? undefined : this.verdicts.get(sessionId))
    if (gate.decide === 'allow') {
      yield* next()
      return
    }
    if (gate.decide === 'deny') {
      this.ctx.logger.info('faberloom: shared-key request refused without a human turn')
      yield* refusalStream(DEFAULT_UNVERIFIED_REFUSAL)
      return
    }
    const verdict = await this.classifyScope(options)
    if (verdict === undefined) {
      if (this.unverifiedAllows()) {
        yield* next()
        return
      }
      this.ctx.logger.info('faberloom: shared-key request refused because the scope could not be verified')
      yield* refusalStream(DEFAULT_UNVERIFIED_REFUSAL)
      return
    }
    // Only a confident `personal` answer refuses. A doubt is not a refusal: the
    // product tool mask already limits what the turn can reach, and refusing on
    // doubt blocked real business requests whenever the classifier hesitated.
    const floor = this.config.scopeWorkConfidence ?? 0.5
    if (verdict.scope === 'personal') {
      if (verdict.confidence >= floor) {
        this.ctx.logger.info('faberloom: shared-key request refused outside the product scope (%s)', verdict.confidence)
        yield* refusalStream(this.config.refusal ?? DEFAULT_REFUSAL)
        return
      }
      this.ctx.logger.info('faberloom: personal verdict below the confidence floor (%s < %s)', verdict.confidence, floor)
      if (this.unverifiedAllows()) yield* next()
      else yield* refusalStream(DEFAULT_UNVERIFIED_REFUSAL)
      return
    }
    if (verdict.confidence < floor) {
      this.ctx.logger.info('faberloom: work verdict below the confidence floor (%s < %s)', verdict.confidence, floor)
      if (!this.unverifiedAllows()) {
        yield* refusalStream(DEFAULT_UNVERIFIED_REFUSAL)
        return
      }
    } else {
      // A work verdict spends the deployment's key, so a second, independently
      // framed answer may still catch a personal task wearing business words.
      // Only a confident `personal` confirmation refuses: an unavailable or
      // unsure one no longer blocks the turn.
      const confirmation = await this.confirmScope(options)
      if (confirmation !== undefined && confirmation.scope === 'personal' && confirmation.confidence >= floor) {
        this.ctx.logger.info('faberloom: a work verdict was confirmed as personal (%s)', confirmation.confidence)
        yield* refusalStream(this.config.refusal ?? DEFAULT_REFUSAL)
        return
      }
    }
    if (sessionId !== undefined) {
      this.verdicts.set(sessionId, { kind: 'work', humanTurns: humanTurns(options.messages) })
    }
    yield* next()
  }

  /**
   * Whether a request the classifier could not decide goes through. The
   * deployment decides through `scopeFallback`; allowing is the default.
   * @returns true when an unverified turn may spend the shared key.
   */
  private unverifiedAllows(): boolean {
    return (this.config.scopeFallback ?? 'allow') === 'allow'
  }

  /**
   * Record whether one session currently authenticates with the account's own
   * key, log the mode change, and move its product mask with it. The prompt
   * section reads the same state through its text getter.
   * @param sessionId - the session whose key state changed.
   * @param own - whether the request authenticates with the account's key.
   * @param applyMask - whether to move the mask now; a credential event defers it to the next turn.
   */
  private setOwnKey(sessionId: string, own: boolean, applyMask = true): void {
    const previous = this.ownKeySessions.has(sessionId)
    if (own) this.ownKeySessions.add(sessionId)
    else this.ownKeySessions.delete(sessionId)
    if (previous === own) return
    const agent = this.agentBySession.get(sessionId)
    if (agent === undefined) return
    agent.session.append('faberloom/usage-mode', { mode: own ? 'own' : 'shared' })
    if (applyMask) this.syncProductMask(agent)
    else this.maskDirty.add(sessionId)
  }

  /**
   * Lift or restore the shared-key product mask of one composed session. The
   * Space agent's own filter is a separate mask and is never lifted here: that
   * mask is the Space assignment, not the shared-key policy.
   * @param agent - the composed session's agent.
   */
  private syncProductMask(agent: Agent): void {
    const entry = this.compositionScopes.get(agent)
    if (entry === undefined || !this.restricted) return
    if (this.ownKeySessions.has(agent.session.id)) {
      entry.productMask?.()
      entry.productMask = undefined
      if (entry.spaceMask === undefined && entry.plane !== undefined) {
        entry.spaceMask = entry.scope.tools.restrict(entry.plane)
      }
      return
    }
    if (entry.productMask !== undefined) return
    entry.productMask = entry.scope.tools.restrict(this.productToolFilter(entry.plane))
  }

  /**
   * Re-read the key state of every live session after the credential store
   * changed. A verdict recorded under the previous key no longer applies, so
   * the continuation memory is dropped too.
   */
  private async refreshCredentialState(): Promise<void> {
    if (this.disposed) return
    this.verdicts.clear()
    for (const sessionId of this.agentBySession.keys()) {
      try {
        const ref = this.credentialRefBySession.get(sessionId) ?? undefined
        this.setOwnKey(sessionId, await this.usesOwnCredential(ref), false)
      } catch (error: unknown) {
        this.ctx.logger.warn(`faberloom: no se pudo releer la credencial de la sesión: ${String(error)}`)
      }
    }
  }

  /**
   * Ask the deployment's model whether one turn belongs to the product's work
   * scope. The classifier call carries its own purpose, so it never re-enters
   * this guard, and it runs on the same route the session already uses unless
   * the deployment pins another one.
   * @param options - the request the loop assembled.
   * @returns the scope, or `undefined` when the classifier could not answer.
   */
  private async classifyScope(options: GenerateOptions): Promise<ScopeVerdict | undefined> {
    return this.askScope(options, SCOPE_INSTRUCTION, this.config.scopeProvider, this.config.scopeModel)
  }

  /**
   * Ask a second, independently framed question before a work verdict spends
   * the deployment's key. A different instruction and, when the deployment
   * configures one, a different route make the two answers independent enough
   * that a single wrong classification cannot authorize the request.
   * @param options - the request the loop assembled.
   * @returns the confirmation verdict, or `undefined` when it could not answer.
   */
  private async confirmScope(options: GenerateOptions): Promise<ScopeVerdict | undefined> {
    return this.askScope(options, CONFIRM_INSTRUCTION, this.config.scopeConfirmProvider, this.config.scopeConfirmModel)
  }

  /**
   * Run one scope question against the deployment's model. The call carries its
   * own purpose, so it never re-enters this guard. It reads the previous human
   * turn as well as the current one, so a fragment is judged in its conversation,
   * and its answer budget leaves room for a reasoning route's hidden tokens
   * before the JSON.
   * @param options - the request the loop assembled.
   * @param instruction - the system instruction for this question.
   * @param provider - route override, when the deployment pins one.
   * @param model - model override, when the deployment pins one.
   * @returns the parsed verdict, or `undefined` when the model could not answer.
   */
  private async askScope(
    options: GenerateOptions,
    instruction: string,
    provider: string | undefined,
    model: string | undefined,
  ): Promise<ScopeVerdict | undefined> {
    const llm = this.ctx.get('llm') as LlmView | undefined
    if (llm === undefined) return undefined
    const text = latestHumanText(options.messages)
    if (text === undefined) return undefined
    const signal = AbortSignal.timeout(this.config.scopeTimeoutMs ?? 4_000)
    let answer = ''
    try {
      for await (const chunk of llm.stream({
        provider: provider ?? options.provider,
        model: model ?? options.model,
        system: instruction,
        messages: [createUserMessage({
          content: [{
            type: 'text',
            text: buildScopeQuestion(
              text,
              this.spaceBySession.get(options.sessionId ?? ''),
              previousHumanText(options.messages),
            ),
          }],
          source: { kind: 'plugin', plugin: 'faberloom-session-agent' },
        })],
        maxTokens: 512,
        temperature: 0,
        purpose: 'scope-classification',
        signal,
      })) {
        if (chunk.type === 'text-delta') {
          answer += chunk.text
          if (answer.length > 2_048) return undefined
        }
      }
    } catch {
      return undefined
    }
    return parseScopeVerdict(answer)
  }

  /**
   * The reference one request authenticates with: the one it names, or the
   * route's configured reference. A route that resolves its key through
   * `apiKeyEnv` never puts it on the request, so the provider directory is the
   * only source for who pays.
   * @param options - the request's reference and provider fields.
   * @returns the effective reference, or undefined when neither names one.
   */
  private effectiveCredentialRef(
    options: Pick<GenerateOptions, 'credentialRef' | 'provider'>,
  ): CredentialRef | undefined {
    if (options.credentialRef !== undefined) return options.credentialRef
    return this.providerCredentialRef(options.provider)
  }

  /**
   * The credential reference a registered provider route authenticates with.
   * @param provider - the route key, when the request names one.
   * @returns the route's reference, or undefined.
   */
  private providerCredentialRef(provider: string | undefined): CredentialRef | undefined {
    if (provider === undefined) return undefined
    const llm = this.ctx.get('llm') as LlmView | undefined
    return llm?.listProviders?.().find(entry => entry.id === provider)?.credentialRef
  }

  /**
   * Whether one request authenticates with a credential the account stored.
   *
   * The reference must come from the request. Without one the route supplies
   * the credential, and on the desktop proxy route that is `CONSOLA_TOKEN` —
   * the deployment's key. A stored value the route does not use therefore says
   * nothing about who pays, and this method answers shared.
   *
   * The source alone is not enough either: a stored value could be a copy of
   * the deployment's own key, and the account would then get personal use on
   * the deployment's bill. The value is the account's only when it came from the
   * writable store (`file`) *and* its fingerprint is not one the deployment
   * supplies. Deployment layers are fingerprinted at construction, so a key an
   * operator adds to the environment later still counts by source.
   * @param ref - the key reference the request carries, when it carries one.
   * @returns true when the request is paid for by the account.
   */
  private async usesOwnCredential(ref: CredentialRef | undefined): Promise<boolean> {
    if (ref === undefined) return false
    const credentials = this.ctx.get('credentials') as CredentialsView | undefined
    if (credentials === undefined) return false
    const resolved = await credentials.resolve(ref)
    if (resolved === undefined) return false
    // An empty value authenticates nothing, and a credential store other than
    // `credentials-local` is not required to drop it, so the guard cannot read it
    // as the account paying.
    if (resolved.value.length === 0) return false
    if (this.deploymentFingerprints.has(credentialFingerprint(resolved.value))) return false
    // The writable credential store (`file`) is the account's own key; the
    // deployment defaults and the Harness-home `.env` layer are not.
    return resolved.source === 'file'
  }
}

/** The credential seam fields the usage guard reads. */
interface CredentialsView {
  resolve(ref: CredentialRef): Promise<{ readonly value: string; readonly source: string } | undefined>
}

/** The LLM seam fields the scope classifier reads. */
interface LlmView {
  stream(options: GenerateOptions): AsyncIterable<StreamChunk>
  /** Registered routes, so the guard can read the reference a route authenticates with. */
  listProviders?(): readonly { readonly id: string; readonly credentialRef?: CredentialRef }[]
}

/** The file-tool argument that names the path each tool reads or writes. */
const PATH_ARGUMENTS: Readonly<Record<string, readonly string[]>> = {
  read: ['file_path'],
  read_image: ['file_path'],
  write: ['file_path'],
  edit: ['file_path'],
  glob: ['path'],
  grep: ['path'],
}

/** Shell tools whose command text can name an absolute foreign folder. */
const SHELL_TOOLS: ReadonlySet<string> = new Set(['bash', 'pwsh'])

/** File tools that mutate their target rather than read it. */
const WRITE_TOOLS: ReadonlySet<string> = new Set(['write', 'edit'])

/**
 * The granted subtree containing one path, if any.
 * @param scope - the session scope.
 * @param target - absolute path to test.
 * @returns the matching granted node, or undefined.
 */
function grantedNodeAt(scope: SpaceScope, target: string): SpaceScopeNode | undefined {
  const walk = (nodes: readonly SpaceScopeNode[]): SpaceScopeNode | undefined => {
    for (const node of nodes) {
      if (isUnderFolder(target, resolve(node.path))) return node
      const child = walk(node.children)
      if (child !== undefined) return child
    }
    return undefined
  }
  return walk(scope.granted)
}

/**
 * Every folder in one readable scope node and its descendants.
 * @param node - subtree root.
 * @returns the folders, parents before children.
 */
function nodeFolders(node: SpaceScopeNode): string[] {
  const folders = [node.path]
  for (const child of node.children) folders.push(...nodeFolders(child))
  return folders
}

/**
 * Whether a shell command names one absolute folder.
 * @param command - the command text.
 * @param root - the absolute folder.
 * @returns `true` when the command carries the folder spelling.
 */
function containsPath(command: string, root: string): boolean {
  const normalize = (value: string): string => {
    const unified = value.replace(/[\\/]+/g, sep)
    return process.platform === 'win32' ? unified.toLowerCase() : unified
  }
  return normalize(command).includes(normalize(root))
}

/**
 * The model-facing refusal for a Space outside the session scope.
 * @param title - the Space title.
 * @returns the refusal text naming the read-grant tool.
 */
function foreignReadDenial(title: string): string {
  return `faberloom: «${title}» está fuera del ámbito de esta sesión. Pedí permiso de solo lectura con faberloom_spaces_open_read antes de leer su carpeta o sus archivos.`
}

/**
 * The refusal for a write or a shell command against a granted Space.
 * @param title - the Space title.
 * @returns the refusal text explaining the read-only grant.
 */
function grantedWriteDenial(title: string): string {
  return `faberloom: el permiso sobre «${title}» es de solo lectura en esta sesión; no se puede escribir ni ejecutar comandos sobre esa carpeta. Usá read, glob o grep para consultarla.`
}

/**
 * Whether one Space id appears anywhere in the readable trees.
 * @param nodes - root nodes to walk.
 * @param spaceId - the Space to find.
 * @returns `true` when the id is covered.
 */
function containsSpace(nodes: readonly SpaceScopeNode[], spaceId: string): boolean {
  for (const node of nodes) {
    if (node.id === spaceId) return true
    if (containsSpace(node.children, spaceId)) return true
  }
  return false
}

/**
 * Whether two folders name the same directory, under the host's filesystem
 * convention: a trailing separator, a `.` segment, or a case difference on
 * Windows must not read as a different Space.
 * @param left - one folder.
 * @param right - the other folder.
 * @returns `true` when both resolve to the same path.
 */
function sameFolder(left: string, right: string): boolean {
  const normalize = (value: string): string => {
    const unified = resolve(value).replace(/[\\/]+/g, sep)
    return process.platform === 'win32' ? unified.toLowerCase() : unified
  }
  return normalize(left) === normalize(right)
}

export default FaberLoomSessionAgent
