# Agent Note: FaberLoom contains the three open doors

Status: implemented

## Problem

Three actions granted more than they promised. `createRoutineFromWork` created a routine and activated it in the same gesture. `setAgentPermission('automatico')` overwrote the declared level with no history, so nobody could tell who raised it or when. Sharing created real grants for named emails even though the deployment runs for one owner, and the screen was the only thing that hid it.

## Decision

`createRoutineFromWork` refuses before any write with a stable reason; it creates no routine and activates nothing. `setAgentPermission` keeps an append-only `agentPermissionHistory` on the Space record with the agent, level, instant, and author, added with a defaulted field so older records keep loading; no consumer reads `automatico` to execute or promote. The view has a `singleUserMode` setting, on unless a deployment sets it to `false`, and it denies `shareSpace`, `shareSpaceByWorkspace`, `setSpacePermissions`, `shareWorkflow`, `shareAgent`, and `shareSkill` on the server. `revokeShareGrant` and `unshareShare` stay available so existing access can still be removed.

## Consequences

Converting work into a routine now fails with a reason and leaves the catalog unchanged. Raising an agent to `automatico` is still recorded, but it grants no execution and no promotion; the history shows every level the owner declared and who declared it. In the default deployment no new share can be created from the view, MCP, or a remote call, while revoking a grant keeps working. A deployment that genuinely supports guests must say so with `singleUserMode: false`.

## Alternatives considered

Hiding the controls only in the client was rejected because MCP and remote callers reach the same service. Deleting the level instead of recording it was rejected because the plan asks for the declaration and its history, not for erasure. Blocking revocation as well was rejected because removing access is the safe direction. Adding a separate history table was rejected because the existing Space record already carries the declared map and a defaulted array keeps the same domain version.
