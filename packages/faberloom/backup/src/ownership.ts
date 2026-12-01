/**
 * Owner resolution for backup rows that do not carry their own `ownerId`
 * (W2.3). A per-owner table is captured only when its parent proves the owner;
 * a missing parent excludes the row instead of copying it into another
 * owner's snapshot.
 * @module @deepseek-ai/dsh-backup/src/ownership
 */

/** Tables whose rows belong to one owner but do not carry their own `ownerId`. */
export const PER_OWNER_UNRESOLVED: ReadonlySet<string> = new Set([
  'faberloom_spaces.files',
  'faberloom_routines.routine_versions',
  'faberloom_routines.effects',
  'faberloom_agents.selections',
  'faberloom_agents.outcomes',
])

/** Read the owner id of a parent record. */
function parentOwner(parent: unknown): string | undefined {
  if (parent === null || typeof parent !== 'object') return undefined
  const owner = (parent as Record<string, unknown>)['ownerId']
  return typeof owner === 'string' && owner.length > 0 ? owner : undefined
}

/**
 * Resolve the owner of a row that does not carry one, through its parent
 * record. The parent lookup is injected so the rule is testable without a
 * storage domain.
 * @param domain - declared domain name.
 * @param table - table inside the domain.
 * @param key - record key, used when the parent id is part of the key.
 * @param record - the stored record.
 * @param lookup - reads one parent record by table and key.
 * @returns the parent's owner, or undefined when the rule has no parent or the
 *   parent is absent.
 */
export function resolveOwner(
  domain: string,
  table: string,
  key: string,
  record: unknown,
  lookup: (table: string, key: string) => unknown,
): string | undefined {
  if (record === null || typeof record !== 'object') return undefined
  const data = record as Record<string, unknown>
  const field = (name: string): string | undefined => {
    const value = data[name]
    return typeof value === 'string' && value.length > 0 ? value : undefined
  }
  const fromParent = (parentTable: string, parentKey: string | undefined): string | undefined => {
    if (parentKey === undefined) return undefined
    return parentOwner(lookup(parentTable, parentKey))
  }
  if (domain === 'faberloom_spaces' && table === 'files') return fromParent('spaces', field('spaceId'))
  if (domain === 'faberloom_routines' && table === 'routine_versions') return fromParent('routines', field('routineId'))
  if (domain === 'faberloom_routines' && table === 'effects') {
    const separator = key.indexOf(':')
    return separator < 0 ? undefined : fromParent('executions', key.slice(0, separator))
  }
  if (domain === 'faberloom_agents' && (table === 'selections' || table === 'outcomes')) {
    return fromParent('agents', field('agentId'))
  }
  return undefined
}
