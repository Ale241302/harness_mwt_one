# Agent Note: FaberLoom delegation fails closed

Status: implemented

## Problem

`FaberLoomAgentPlane.allowsSubagent` returned `true` when an agent's `subagents` list was empty, so a catalog agent with no explicit delegation grant could consult any other agent. The caller-side guard in `faberloom_spaces_ask` also fell open when the capability plane or the workspace registry was missing, and it never compared the caller's Space with the target's. `agents.delegate` resolved a named link without checking that the target was active or in the same Space.

## Decision

`subagentGranted(caller, targetAgentId, target?)` in `packages/faberloom/agents/src/index.ts` is the single delegation rule. An empty allowlist authorizes nothing; the target id must be explicitly listed; a resolved target must match the requested id, be active, and share the caller's Space when the caller belongs to one. A caller without a Space keeps its explicit named grant. `allowsSubagent` forwards to this rule for the list check, `faberloom_spaces_ask` and `faberloom_spaces_followup` call it with the resolved target, and `agents.delegate` calls it before resolving a model. The consultation tool now denies when a product deployment cannot resolve the caller's authority or Space, instead of delegating on an unverified identity. The agent action tools (`faberloom_agents_delegate`, `_execute_tool`, `_run_subagent`, `_update`, `_duplicate`, `_deactivate`) resolve the calling session's Space agent and confine it to its own Space; a session outside every mirrored Space may touch only detached agents it owns or the deployment's global agents. A Space agent cannot change another agent's authority fields; that edit requires the owner's session. A Space-scoped MCP token can mutate only agents of its own Space. The same boundary covers Space edits and duplication: a Space session cannot rewrite another Space's content, assign it a responsible agent from elsewhere, or duplicate an agent into it.

## Consequences

A catalog agent with no named subagents can no longer consult another Space's agent. A cross-Space or inactive target is denied even when the name is listed. The denial message names the caller and the target id but never the target's title, a fragment, or a count. Detached agents and single-Space local consultations keep working through their explicit grants. The negative path is executable: `subagent-authority.spec.ts` and `deny-v22.spec.ts` fail if a route reopens the empty-list or cross-Space authorization.

## Alternatives considered

Keeping the empty list as "unrestricted" was the status quo and the source of the defect; it makes the absence of a grant indistinguishable from a broad grant. Checking only in the UI was rejected because the MCP and routine routes reach the same tool without a rendered panel. Adding a required third parameter to the public `allowsSubagent` signature was rejected because the generated Cordis API catalog is freshness-gated and its generator is already failing on unrelated type-link debt; the shared rule lives in `subagentGranted` instead.

## Known limits

The Space data surface (`context_*`, `spaces_remember`, `spaces_attach_file`, `spaces_archive`, and reparenting through `spaces_create`/`spaces_update`) has no caller-binding guard, so a Space session can still write or inherit another Space's data. That is data-plane isolation, not delegation authority, and W1.5 owns it together with the strong session binding.
