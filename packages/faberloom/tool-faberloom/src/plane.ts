/**
 * Bridge between the live tool registry and the agent capability plane: group
 * the registered tool names the plane masks — the `mcp__<server>__<tool>`
 * registrations and the open-web tools — into the sources the plane service
 * reads. The names are the exact registered ones, so a `deny` mask never trips
 * `tools.restrict()`'s unknown-name check.
 * @module @deepseek-ai/dsh-tool-faberloom/src/plane
 */

import type { AgentPlane, AgentCredentialRef } from '@deepseek-ai/dsh-faberloom-agent-plane'
import type { SubagentProvider, SubagentStartRequest } from '@deepseek-ai/dsh-subagent'
import type { ToolRestriction } from '@deepseek-ai/dsh-tools'

/** The mutable plane fields before they are spread into a start request. */
interface PlaneStartFields {
  toolFilter?: ToolRestriction
  persona?: string
  agentOptions?: { provider: string; model: string; credentialRef?: AgentCredentialRef }
}

/** One Space as the caller-identity chain reads it. */
export interface CallerSpace {
  /** Space id, when the list exposes it. */
  readonly id?: string
  /** Mirrored workspace id, or `undefined`. */
  readonly workspaceId: string | undefined
  /** Responsible agent id, or `undefined`. */
  readonly agentId: string | undefined
}

/** One resolved caller: the catalog agent and the Space that binds it. */
export interface CallerBinding {
  /** Catalog agent responsible for the caller's Space. */
  readonly agentId: string
  /** Space id that binds the caller, when the list exposes it. */
  readonly spaceId: string | undefined
}

/** One registered workspace as the caller-identity chain reads it. */
export interface CallerWorkspace {
  /** Workspace id. */
  readonly id: string
  /** Filesystem path the session runs in. */
  readonly path: string
}

/**
 * Resolve the catalog agent responsible for the Space a caller session runs in.
 * The session's working directory is matched to exactly one registered
 * workspace, and that workspace to exactly one Space that mirrors it; the
 * Space's responsible agent is the caller. Zero matches, several matches, or a
 * Space without a responsible agent return `undefined`, so an ambiguous or
 * missing binding never authorizes.
 * @param spaces - the caller's readable spaces.
 * @param workspaces - the registered workspaces.
 * @param cwd - the caller session's working directory, when known.
 * @returns the caller's catalog agent id, or `undefined`.
 */
export function resolveCallerAgentId(
  spaces: readonly CallerSpace[],
  workspaces: readonly CallerWorkspace[],
  cwd: string | undefined,
): string | undefined {
  return resolveCallerBinding(spaces, workspaces, cwd)?.agentId
}

/**
 * Resolve the caller's catalog agent and the Space that binds it. The binding
 * carries the Space id so a caller whose agent record is detached (a seeded or
 * global agent assigned to a Space) still enforces the Space boundary.
 * @param spaces - the caller's readable spaces.
 * @param workspaces - the registered workspaces.
 * @param cwd - the caller session's working directory, when known.
 * @returns the binding, or `undefined` when it is missing or ambiguous.
 */
export function resolveCallerBinding(
  spaces: readonly CallerSpace[],
  workspaces: readonly CallerWorkspace[],
  cwd: string | undefined,
): CallerBinding | undefined {
  if (cwd === undefined) return undefined
  const wanted = canonicalPath(cwd)
  const matching = workspaces.filter(entry => isInside(wanted, canonicalPath(entry.path)))
  if (matching.length === 0) return undefined
  const deepest = Math.max(...matching.map(entry => canonicalPath(entry.path).length))
  const candidates = matching.filter(entry => canonicalPath(entry.path).length === deepest)
  if (candidates.length !== 1) return undefined
  const workspace = candidates[0]
  if (workspace === undefined) return undefined
  const mirrored = spaces.filter(space => space.workspaceId === workspace.id)
  if (mirrored.length !== 1) return undefined
  const space = mirrored[0]
  if (space?.agentId === undefined) return undefined
  return { agentId: space.agentId, spaceId: space.id }
}

/** Whether a session path is the workspace root or a descendant of it. */
function isInside(wanted: string, root: string): boolean {
  return wanted === root || wanted.startsWith(root.endsWith('/') ? root : `${root}/`)
}

/** Compare paths with one trailing separator removed, case-insensitive on Windows. */
function canonicalPath(path: string): string {
  const trimmed = path.length > 1 && (path.endsWith('/') || path.endsWith('\\')) ? path.slice(0, -1) : path
  return process.platform === 'win32' ? trimmed.replaceAll('\\', '/').toLowerCase() : trimmed
}

export { toolSourcesOf } from '@deepseek-ai/dsh-faberloom-agent-plane'

/**
 * Build the start-request fields the agent capability plane contributes to a
 * delegated child: the tool mask for the sources the agent may not use, its
 * persona, and its model route. The persona and model route are applied only
 * when the chosen provider advertises the matching capability; the tool mask
 * is mandatory, so a provider that cannot enforce it fails loud instead of
 * silently widening the child's plane. A keyed agent also contributes its
 * credential reference, so the consulted call authenticates on that agent's own
 * account; an unkeyed agent contributes the route alone.
 * @param plane - the agent's resolved plane.
 * @param capabilities - the chosen provider's advertised capabilities.
 * @returns the fields to spread into the subagent start request.
 * @throws when the plane masks tools and the provider cannot enforce the mask.
 */
export function planeStartFields(
  plane: AgentPlane,
  capabilities: SubagentProvider['capabilities'],
): Pick<SubagentStartRequest, 'toolFilter' | 'persona' | 'agentOptions'> {
  const fields: PlaneStartFields = {}
  if (plane.toolFilter !== undefined) {
    if (!capabilities.toolFilter) {
      throw new Error('faberloom: the subagent provider cannot enforce the agent capability plane (toolFilter)')
    }
    fields.toolFilter = plane.toolFilter
  }
  if (capabilities.persona && plane.persona.length > 0) fields.persona = plane.persona
  if (capabilities.agentOptions && plane.provider !== undefined && plane.model !== undefined) {
    fields.agentOptions = {
      provider: plane.provider,
      model: plane.model,
      ...plane.credentialRef === undefined ? {} : { credentialRef: plane.credentialRef },
    }
  }
  return fields
}
