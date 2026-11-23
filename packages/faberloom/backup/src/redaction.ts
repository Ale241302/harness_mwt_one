/**
 * Redaction of plaintext secrets before a copy is written.
 *
 * A connection row keeps the mailbox password in `secret`, and the snapshot
 * payload is canonical JSON that is stored, copied, and replicated. A copy must
 * never carry that value: both the capture and the restore drop it, and the
 * owner re-enters it after a restore. This module is the only place that knows
 * which fields must go.
 * @module @deepseek-ai/dsh-faberloom-backup/redaction
 */

/** The record fields a copy must never carry, per domain and table. */
const SECRET_FIELDS: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>> = {
  faberloom_connections: { connections: ['secret'] },
}

/** One redaction: which record field left the payload. */
export interface RedactionChange {
  /** Storage domain. */
  readonly domain: string
  /** Table inside the domain. */
  readonly table: string
  /** Record key. */
  readonly key: string
  /** Field that was redacted. */
  readonly field: string
}

/** One record after redaction. */
export interface RedactedRecord {
  /** The record to store in the payload. */
  readonly record: unknown
  /** Fields that were replaced with `null`, in declaration order. */
  readonly fields: readonly string[]
}

/**
 * Replace every declared secret field of one record with `null`.
 * @param domain - storage domain the record belongs to.
 * @param table - table inside the domain.
 * @param record - the record read from the live domain.
 * @returns the record to store and the fields that were redacted.
 */
export function redactRecord(domain: string, table: string, record: unknown): RedactedRecord {
  const fields = SECRET_FIELDS[domain]?.[table] ?? []
  if (fields.length === 0 || record === null || typeof record !== 'object') {
    return { record: record, fields: [] }
  }
  const source = record as Record<string, unknown>
  const redacted: string[] = []
  let copy: Record<string, unknown> | undefined
  for (const field of fields) {
    if (source[field] === null || source[field] === undefined) continue
    copy ??= { ...source }
    copy[field] = null
    redacted.push(field)
  }
  return { record: copy ?? record, fields: redacted }
}

/**
 * Redact every declared secret field of a whole payload, in place.
 * @param payload - `{ domain: { table: { key: record } } }`, as read from a copy.
 * @returns one change per field that carried a value.
 */
export function redactPayload(payload: Record<string, Record<string, Record<string, unknown>>>): RedactionChange[] {
  const changes: RedactionChange[] = []
  for (const [domain, tables] of Object.entries(payload)) {
    for (const [table, records] of Object.entries(tables)) {
      for (const [key, record] of Object.entries(records)) {
        const { record: safe, fields } = redactRecord(domain, table, record)
        if (fields.length === 0) continue
        records[key] = safe
        for (const field of fields) changes.push({ domain, table, key, field })
      }
    }
  }
  return changes
}
