# Agent Note: FaberLoom binds a session to the Space it resolved to

Status: implemented

## Problem

The Space session derived its scope and its tool binding from the session's working directory on every reopen. Nothing durable said which Space a session belonged to, so a folder that changed hands — a Workspace re-pointed, a Space deleted and recreated over the same path — silently handed the session the new owner's memory, context, agents, and files. The product tools also authorized by owner alone: a session of one Space could read a sibling's memory, effective context, attached files, and responsible agent by id. Mentions resolved against the whole catalog, so `@Name` could run a turn on another Space's model and key. A draft lost its Space on any update that omitted it, dropping to the owner-wide auto-send policy.

## Decision

`faberloom/session-scope` is a log-only session event, written once by `resolveSpace` with the Space id and responsible agent and folded by the `faberloomSessionScope` projection. `resolveSpace` reads that projection **before** `cwd`; if the recorded Space no longer exists, is unreadable, or its workspace is not the session's folder, `quarantine` drops the resolved Space and the cached scope, and a service-wide `tools/pre-execute` listener denies every tool call for that agent, whatever its role. A session with no provenance yet (created before this event) resolves from its folder and records it once; the projection keeps the first event.

`readableSpaceIds(agent)` exposes the session's own Space, its descendants, and the subtrees granted for the session. The product tools (`faberloom_spaces_get`, `effective_context`, `list_files`, `read_file`, `reference`, `memory_list`, `remember`) require the id to be in that set; `list`, `find`, and memory without an id filter by it; `spaceIdFor(agent)` stamps an agent draft with the session's Space. `readableSpaceIds` returns `undefined` only for a session outside every Space, preserving the owner surface, and an empty set when the scope read failed, so the failure closes the Space data instead of opening it.

A mention is applied only when the named agent's `spaceId` is in the readable set or the agent is global. `compose` refuses a Space whose `agentId` belongs to another Space: the session keeps the deployment composition and the conflict is logged.

## Consequences

A reused folder cannot move a live session to another Space; the session is denied rather than silently adopted. A Space session reads only its own subtree plus explicit grants, through files and through the product tools, including listing and search. A draft keeps its provenance across edits and its policy follows its Space. A failed scope read denies Space data instead of falling back to the owner's full surface. The event is required on read, so a build that does not know it refuses a log carrying it; desktop and web ship together. Sessions outside every Space keep the deployment surface unchanged.

## Alternatives considered

Extending the immutable session header with `spaceId` was rejected: the creator (the API session controller) has no Space identity, and a client-supplied header field would be spoofable. Re-deriving the Space from `cwd` on each reopen was the defect. Storing the binding only in memory would not survive a restart, which is exactly when a reused folder reaches the session. Denying only the file tools was rejected: the product tools were the wider door, and the Space id arguments are the operation that makes the read decision.
