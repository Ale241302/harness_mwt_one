/**
 * Model-facing Context tools (`faberloom_context_*`): list, create, edit,
 * read the versions of, restore, approve, reject, and remove the versioned
 * Workspace/Space context. Registered only when the deployment opts in with
 * `Config.contextTools`, because they add request schema.
 * @module @deepseek-ai/dsh-tool-faberloom/src/context
 */

import type { Context } from '@deepseek-ai/cordis'
import { defineTool, type ParameterSchemaSpec } from '@deepseek-ai/dsh-tools'
import type { SpaceActor } from '@deepseek-ai/dsh-faberloom-spaces'
import type { FaberLoomContext, FaberLoomContextEdit, FaberLoomContextEntry } from '@deepseek-ai/dsh-faberloom-context'

/** One argument value accepted by a context tool executor. */
type ContextArgs = Record<string, unknown>

/** Map one context entry to the tool-facing summary. */
function summarize(entry: FaberLoomContextEntry): Record<string, unknown> {
  return {
    entryId: entry.id,
    title: entry.title,
    spaceId: entry.spaceId ?? '',
    visibility: entry.visibility,
    version: entry.version,
    authorId: entry.authorId,
  }
}

/** Shared output: every context tool renders its entry or its list. */
const CONTEXT_OUTPUT = {
  schema: {
    type: 'object',
    additionalProperties: false,
    properties: {
      entryId: { type: 'string' },
      title: { type: 'string' },
      spaceId: { type: 'string' },
      visibility: { type: 'string' },
      version: { type: 'number' },
      authorId: { type: 'string' },
      count: { type: 'number' },
      entries: { type: 'array', items: { type: 'object', additionalProperties: true } },
      filename: { type: 'string' },
      content: { type: 'string' },
      created: { type: 'number' },
      skipped: { type: 'number' },
    },
  },
  render: (_args: unknown, value: Record<string, unknown>) => {
    if (typeof value['content'] === 'string') {
      return [{ type: 'text' as const, text: `Contexto exportado en ${asText(value['filename'])}:\n${value['content']}` }]
    }
    if (typeof value['created'] === 'number') {
      return [{ type: 'text' as const, text: `Contexto importado: ${String(value['created'])} creadas, ${asText(value['skipped'])} omitidas.` }]
    }
    if (Array.isArray(value['entries'])) {
      const entries = value['entries'] as readonly Record<string, unknown>[]
      if (entries.length === 0) return [{ type: 'text' as const, text: 'No context entries.' }]
      const lines = entries.map((entry) => {
        const space = asText(entry['spaceId'])
        return `- ${asText(entry['entryId'])} "${asText(entry['title'])}" v${asText(entry['version'])} (${asText(entry['visibility'])}${space.length === 0 ? '' : `, space ${space}`})`
      })
      return [{
        type: 'text' as const,
        text: `${String(entries.length)} context entr${entries.length === 1 ? 'y' : 'ies'}:\n${lines.join('\n')}`,
      }]
    }
    return [{
      type: 'text' as const,
      text: `Context entry ${asText(value['entryId'])} "${asText(value['title'])}" v${asText(value['version'])} · ${asText(value['visibility'])}.`,
    }]
  },
} as const

/** Render one unknown value as text, empty when it carries no string or number. */
function asText(value: unknown): string {
  return typeof value === 'string' ? value : typeof value === 'number' ? String(value) : ''
}

/** The calling session's Space scope, when it is bound to one. */
export interface ContextCallerScope {
  /** The Space the session resolved to. */
  readonly own: string | undefined
  /** Every Space the session may read; `undefined` on the owner surface. */
  readonly readable: ReadonlySet<string> | undefined
  /** Every Space the session may write; a read grant is excluded. */
  readonly writable: ReadonlySet<string> | undefined
}

/** One context tool declaration. */
interface ContextTool {
  readonly name: string
  readonly description: string
  readonly parameters: ParameterSchemaSpec
  readonly run: (
    service: FaberLoomContext, actor: SpaceActor, args: ContextArgs, scope?: ContextCallerScope,
  ) => Promise<Record<string, unknown>>
}

/** The Space ids a caller may touch, for reading or for writing. */
function allowedSpaces(scope: ContextCallerScope | undefined, mode: 'read' | 'write'): ReadonlySet<string> | undefined {
  const set = mode === 'read' ? scope?.readable : scope?.writable
  if (set !== undefined) return set
  return scope?.own === undefined ? undefined : new Set([scope.own])
}

/** Refuse one entry outside the caller's readable or writable Spaces. */
async function requireEntry(
  service: FaberLoomContext, actor: SpaceActor, entryId: string, scope: ContextCallerScope | undefined, mode: 'read' | 'write' = 'read',
): Promise<void> {
  const allowed = allowedSpaces(scope, mode)
  if (allowed === undefined) return
  const entry = (await service.list({ id: actor.id })).find(candidate => candidate.id === entryId)
  if (entry === undefined) return
  const spaceId = entry.spaceId ?? ''
  if (mode === 'write' && spaceId.length === 0
    && (scope?.own !== undefined || scope?.readable !== undefined || scope?.writable !== undefined)) {
    throw new Error('faberloom: el agente no puede escribir contexto personal; hacelo desde la sesión del dueño')
  }
  if (spaceId.length > 0 && !allowed.has(spaceId)) {
    throw new Error(mode === 'write'
      ? 'faberloom: el agente no puede escribir contexto de otro espacio'
      : 'faberloom: el agente no puede operar sobre contexto de otro espacio')
  }
}

/** Resolve the target Space, forcing a bound caller into its writable set. */
function scopedSpace(scope: ContextCallerScope | undefined, requested: unknown): string | null {
  const target = typeof requested === 'string' && requested.length > 0 ? requested : null
  if (scope?.own === undefined && scope?.readable === undefined && scope?.writable === undefined) return target
  if (target !== null) {
    const allowed = allowedSpaces(scope, 'write')
    if (allowed !== undefined && !allowed.has(target)) {
      throw new Error('faberloom: el agente no puede escribir contexto de otro espacio')
    }
    return target
  }
  if (scope?.own === undefined && (scope?.readable !== undefined || scope?.writable !== undefined)) {
    throw new Error('faberloom: no se pudo resolver el Space de la sesión; no se crea contexto')
  }
  return scope?.own ?? null
}

/** The context tools this package registers. */
const CONTEXT_TOOLS: readonly ContextTool[] = [
  {
    name: 'faberloom_context_list',
    description: 'List the context entries the user can see, newest first: id, title, version, visibility, and space.',
    parameters: {},
    run: async (service, actor, _args, scope) => {
      const entries = await service.list({ id: actor.id })
      const allowed = allowedSpaces(scope, 'read')
      const visible = allowed === undefined
        ? entries
        : entries.filter((entry) => {
          const spaceId = entry.spaceId ?? ''
          return spaceId.length === 0 || allowed.has(spaceId)
        })
      return { entries: visible.map(summarize), count: 0 }
    },
  },
  {
    name: 'faberloom_context_create',
    description: 'Create one context entry from the conversation: a fact, rule, or document the Space should remember. In a Space the owner indexes it directly; another member\'s entry starts pending for the owner to approve.',
    parameters: {
      title: { type: 'string', required: true, description: 'Short display title.' },
      body: { type: 'string', required: true, description: 'The context text.' },
      spaceId: { type: 'string', description: 'Space id to attach it to; omit for the personal scope.' },
    },
    run: async (service, actor, args, scope) => summarize(await service.create({ id: actor.id }, {
      title: asText(args.title),
      body: asText(args.body),
      spaceId: scopedSpace(scope, args.spaceId),
    })),
  },
  {
    name: 'faberloom_context_update',
    description: 'Edit one context entry (a new version is appended); a member\'s edit returns the entry to pending.',
    parameters: {
      entryId: { type: 'string', required: true, description: 'Entry id from faberloom_context_list.' },
      title: { type: 'string', description: 'New title.' },
      body: { type: 'string', description: 'New context text.' },
    },
    run: async (service, actor, args, scope) => {
      const edit: FaberLoomContextEdit = {
        ...args.title === undefined ? {} : { title: asText(args.title) },
        ...args.body === undefined ? {} : { body: asText(args.body) },
      }
      const entryId = String(args.entryId)
      await requireEntry(service, actor, entryId, scope, 'write')
      return summarize(await service.update({ id: actor.id }, entryId, edit))
    },
  },
  {
    name: 'faberloom_context_versions',
    description: 'List one context entry\'s version history, newest first.',
    parameters: { entryId: { type: 'string', required: true, description: 'Entry id.' } },
    run: async (service, actor, args, scope) => {
      const entryId = String(args.entryId)
      await requireEntry(service, actor, entryId, scope)
      return {
        entries: (await service.versions({ id: actor.id }, entryId)).map(version => ({
          entryId: args.entryId,
          title: version.title,
          version: version.version,
          visibility: `by ${version.authorId} at ${version.createdAt}`,
          authorId: version.authorId,
        })),
        count: 0,
      }
    },
  },
  {
    name: 'faberloom_context_restore',
    description: 'Restore one context entry to an earlier version (a fresh version is appended).',
    parameters: {
      entryId: { type: 'string', required: true, description: 'Entry id.' },
      version: { type: 'number', required: true, description: 'Version number to restore from faberloom_context_versions.' },
    },
    run: async (service, actor, args, scope) => {
      const entryId = String(args.entryId)
      await requireEntry(service, actor, entryId, scope, 'write')
      return summarize(await service.restore({ id: actor.id }, entryId, Number(args.version)))
    },
  },
  {
    name: 'faberloom_context_approve',
    description: 'Index one pending context entry into the Space\'s shared context (owner only).',
    parameters: { entryId: { type: 'string', required: true, description: 'Pending entry id.' } },
    run: async (service, actor, args, scope) => {
      const entryId = String(args.entryId)
      await requireEntry(service, actor, entryId, scope, 'write')
      return summarize(await service.approve({ id: actor.id }, entryId))
    },
  },
  {
    name: 'faberloom_context_reject',
    description: 'Keep one pending context entry private to its author (owner only).',
    parameters: { entryId: { type: 'string', required: true, description: 'Pending entry id.' } },
    run: async (service, actor, args, scope) => {
      const entryId = String(args.entryId)
      await requireEntry(service, actor, entryId, scope, 'write')
      return summarize(await service.reject({ id: actor.id }, entryId))
    },
  },
  {
    name: 'faberloom_context_remove',
    description: 'Remove one context entry and its history.',
    parameters: { entryId: { type: 'string', required: true, description: 'Entry id.' } },
    run: async (service, actor, args, scope) => {
      const entryId = String(args.entryId)
      await requireEntry(service, actor, entryId, scope, 'write')
      await service.remove({ id: actor.id }, entryId)
      return { entryId, title: '', version: 0, visibility: 'removed' }
    },
  },
  {
    name: 'faberloom_context_export',
    description: 'Export the workspace/space context record as JSON or Markdown, with every version. A Space session must name a readable Space; the owner session may omit it for the personal scope plus every Space.',
    parameters: {
      spaceId: { type: 'string', description: 'Space to export; omit for the personal scope plus every Space.' },
      format: { type: 'string', enum: ['json', 'markdown'], description: 'Output format; defaults to json.' },
    },
    run: async (service, actor, args, scope) => {
      const requested = typeof args.spaceId === 'string' && args.spaceId.length > 0 ? args.spaceId : undefined
      const allowed = allowedSpaces(scope, 'read')
      if (requested !== undefined && allowed !== undefined && !allowed.has(requested)) {
        throw new Error('faberloom: el agente no puede exportar contexto de otro espacio')
      }
      if (requested === undefined && scope?.readable !== undefined) {
        throw new Error('faberloom: especificá un Space que puedas leer para exportar su contexto')
      }
      const target = requested ?? scope?.own
      const exported = await service.export({ id: actor.id }, {
        ...target === undefined ? {} : { spaceId: target },
        ...args.format === 'markdown' ? { format: 'markdown' as const } : {},
      })
      return { filename: exported.filename, content: exported.content, count: exported.entries }
    },
  },
  {
    name: 'faberloom_context_import',
    description: 'Import a context record produced by faberloom_context_export. An entry whose title already exists in its Space is skipped, so importing twice is idempotent.',
    parameters: {
      payload: { type: 'string', required: true, description: 'The exported JSON body.' },
    },
    run: async (service, actor, args, scope) => {
      if (scope?.own !== undefined || scope?.readable !== undefined) {
        throw new Error('faberloom: importar contexto es una operación del dueño; un agente de espacio no puede importar')
      }
      const result = await service.import({ id: actor.id }, asText(args.payload))
      return { created: result.created, skipped: result.skipped }
    },
  },
]

/**
 * Register the Context tools on the calling agent's tool registry.
 * @param ctx - context carrying `tools` and the `faberloomContext` service.
 * @param actor - the acting identity, from the deployment config.
 * @param callerSpace - resolves the caller's bound Space and readable set.
 */
export function registerContextTools(
  ctx: Context,
  actor: SpaceActor,
  callerSpace?: (exec: unknown) => Promise<ContextCallerScope | undefined>,
): void {
  const service = (): FaberLoomContext => {
    const mounted = ctx.get('faberloomContext')
    if (mounted === undefined) throw new Error('faberloom: the context service is not mounted')
    return mounted
  }
  for (const tool of CONTEXT_TOOLS) {
    ctx.tools.register(defineTool({
      name: tool.name,
      description: tool.description,
      parameters: tool.parameters,
      output: CONTEXT_OUTPUT,
      execute: async (args: ContextArgs, exec: unknown) => {
        const scope = callerSpace === undefined ? undefined : await callerSpace(exec)
        return await tool.run(service(), actor, args, scope)
      },
      presentCall: (callArgs: ContextArgs) => ({ card: 'generic', title: tool.name, kind: 'other', rawInput: callArgs }),
    }))
  }
}
