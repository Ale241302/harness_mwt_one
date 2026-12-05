/**
 * Cross-Space connections (F34-F37): request one with an exact scope, decide it
 * against the version the approver saw, revoke it, inspect old revisions, and
 * read the provenance a case keeps. Every state comes from the server; this
 * surface never computes an approval on its own.
 */
import { useEffect, useState } from 'react'
import type {
  CatalogItem, CatalogResourceInput, ConnectionRegistryEntry, FaberLoomConnectionDecision,
  FaberLoomConnectionVersion, FaberLoomSpaceConnectionRequest, InheritanceRecord, ProvenanceRecord,
} from '@deepseek-ai/dsh-faberloom-view/types'
import type { FaberloomKey } from './locales.ts'
import { Block, Chip, Field, StateBlock } from './components.tsx'
import styles from './faberloom.module.css'

/** Shape of one client Remote result. */
type Result<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: { readonly message: string } }

/** One Space the owner may name in a request. */
export interface SpaceOption {
  /** Space id. */
  readonly id: string
  /** Display title. */
  readonly title: string
}

/** The server operations this surface reads. */
export interface SpaceConnectionsApi {
  readonly list: () => Promise<Result<readonly ConnectionRegistryEntry[]>>
  /** The origin's discoverable catalog, for the resource picker. */
  readonly catalog: () => Promise<Result<{ readonly items: readonly CatalogItem[]; readonly total: number }>>
  /** Register or replace one exportable resource. */
  readonly register: (input: CatalogResourceInput) => Promise<Result<CatalogResourceInput>>
  readonly request: (input: FaberLoomSpaceConnectionRequest) => Promise<Result<ConnectionRegistryEntry>>
  readonly decide: (id: string, decision: FaberLoomConnectionDecision) => Promise<Result<ConnectionRegistryEntry>>
  readonly revoke: (id: string) => Promise<Result<ConnectionRegistryEntry>>
  readonly history: (id: string) => Promise<Result<readonly ConnectionRegistryEntry[]>>
  readonly version: (id: string, revision: number) => Promise<Result<FaberLoomConnectionVersion>>
  readonly fingerprint: (id: string) => Promise<Result<string>>
  readonly provenance: (caseId: string) => Promise<Result<readonly ProvenanceRecord[]>>
  readonly inheritances: (spaceId?: string) => Promise<Result<readonly InheritanceRecord[]>>
  readonly inheritanceFingerprint: (id: string) => Promise<Result<{ readonly fingerprint: string; readonly entry: InheritanceRecord }>>
  readonly decideInheritance: (id: string, expectedRevision: number, expectedFingerprint: string) => Promise<Result<InheritanceRecord>>
  readonly revokeInheritance: (id: string) => Promise<Result<InheritanceRecord>>
}

/** Props of the cross-Space connections block. */
export interface SpaceConnectionsProps {
  /** Locale seat. */
  readonly t: (key: FaberloomKey, params?: Readonly<Record<string, string>>) => string
  /** Spaces the owner may name. */
  readonly spaces: readonly SpaceOption[]
  /** Server operations. */
  readonly api: SpaceConnectionsApi
}

/** Parse `id@version, id@version` into the request's resource maps. */
export function parseResources(text: string): { ids: string[]; versions: Record<string, string> } {
  const ids: string[] = []
  const versions: Record<string, string> = {}
  for (const part of text.split(',')) {
    const [rawId, rawVersion] = part.split('@')
    const id = (rawId ?? '').trim()
    const version = (rawVersion ?? '').trim()
    if (id.length === 0 || version.length === 0) continue
    if (!ids.includes(id)) ids.push(id)
    versions[id] = version
  }
  return { ids, versions }
}

/** Split a comma-separated field list. */
export function parseFields(text: string): string[] {
  return [...new Set(text.split(',').map(field => field.trim()).filter(field => field.length > 0))]
}

/** The state label of one connection. */
function stateKey(state: ConnectionRegistryEntry['state']): FaberloomKey {
  return `spaceConnections.state.${state}` as FaberloomKey
}

/** The form label of one connection. */
function formKey(form: ConnectionRegistryEntry['form']): FaberloomKey {
  return `spaceConnections.form.${form}` as FaberloomKey
}

/**
 * Render the cross-Space connections block.
 * @param props - locale, spaces, and server operations.
 * @returns the block.
 */
export function SpaceConnectionsSection({ t, spaces, api }: SpaceConnectionsProps) {
  const [rows, setRows] = useState<readonly ConnectionRegistryEntry[] | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [origin, setOrigin] = useState('')
  const [destination, setDestination] = useState('')
  const [form, setForm] = useState<'extract' | 'reference' | 'copy'>('extract')
  const [resources, setResources] = useState('')
  const [fields, setFields] = useState('')
  const [purpose, setPurpose] = useState('')
  const [caseId, setCaseId] = useState('')
  const [days, setDays] = useState('90')
  const [singleUse, setSingleUse] = useState(false)
  const [reduced, setReduced] = useState<Record<string, string>>({})
  const [versions, setVersions] = useState<{ id: string; rows: readonly ConnectionRegistryEntry[]; viewed: ConnectionRegistryEntry | null } | null>(null)
  const [provenanceFor, setProvenanceFor] = useState('')
  const [provenance, setProvenance] = useState<readonly ProvenanceRecord[] | null>(null)
  const [inheritances, setInheritances] = useState<readonly InheritanceRecord[] | null>(null)
  const [catalog, setCatalog] = useState<readonly CatalogItem[] | null>(null)
  const [resourceSpace, setResourceSpace] = useState('')
  const [resourceId, setResourceId] = useState('')
  const [resourceVersion, setResourceVersion] = useState('1')
  const [resourceClass, setResourceClass] = useState<'N0' | 'N1' | 'N2' | 'N3' | 'N4'>('N2')
  const [resourceFields, setResourceFields] = useState('')
  const [resourceAlias, setResourceAlias] = useState('')
  const [resourcePurpose, setResourcePurpose] = useState('')
  const [resourceReviewed, setResourceReviewed] = useState(true)

  const load = (): void => {
    void api.list().then((result) => {
      if (result.ok) {
        setRows(result.value)
        setReduced(Object.fromEntries(
          result.value.filter(row => row.state === 'requested').map(row => [row.connectionId, row.fields.join(', ')]),
        ))
      } else {
        setRows([])
        setMessage(result.error.message)
      }
    }).catch((cause: unknown) => { setRows([]); setMessage(String(cause)) })
  }

  const loadCatalog = (): void => {
    void api.catalog().then((result) => {
      if (result.ok) setCatalog(result.value.items)
      else setMessage(result.error.message)
    }).catch((cause: unknown) => { setMessage(String(cause)) })
  }

  useEffect(() => {
    load()
    loadCatalog()
    void api.inheritances().then((result) => {
      if (result.ok) setInheritances(result.value.filter(row => row.state === 'requested'))
      else setMessage(result.error.message)
    }).catch((cause: unknown) => { setMessage(String(cause)) })
  }, [api])

  const registerResource = (): void => {
    setMessage(null)
    const values = parseFields(resourceFields)
    if (resourceSpace.length === 0 || resourceId.trim().length === 0 || values.length === 0) {
      setMessage(t('spaceConnections.invalidResource'))
      return
    }
    void api.register({
      id: resourceId.trim(),
      version: resourceVersion.trim().length === 0 ? '1' : resourceVersion.trim(),
      provenance: 'space',
      companyId: '',
      spaceId: resourceSpace,
      audiences: ['owner'],
      dataClass: resourceClass,
      reviewed: resourceReviewed,
      exportableFields: values,
      descriptor: {
        alias: resourceAlias.trim().length === 0 ? resourceId.trim() : resourceAlias.trim(),
        purpose: resourcePurpose.trim().length === 0 ? t('spaceConnections.resourcePurpose') : resourcePurpose.trim(),
        audiences: ['owner'],
      },
    }).then((result) => {
      if (!result.ok) { setMessage(result.error.message); return }
      setMessage(t('spaceConnections.saved'))
      loadCatalog()
    }).catch((cause: unknown) => { setMessage(String(cause)) })
  }

  const applyRow = (result: Result<ConnectionRegistryEntry>): void => {
    if (!result.ok) { setMessage(result.error.message); return }
    setMessage(t('spaceConnections.saved'))
    load()
  }

  const submit = (): void => {
    setMessage(null)
    const parsed = parseResources(resources)
    const pickedFields = parseFields(fields)
    if (origin.length === 0 || destination.length === 0 || parsed.ids.length === 0 || pickedFields.length === 0) {
      setMessage(t('spaceConnections.invalid'))
      return
    }
    const validUntil = days.trim().length === 0
      ? null
      : new Date(Date.now() + Number(days) * 24 * 60 * 60 * 1000).toISOString()
    void api.request({
      originSpaceId: origin,
      destinationSpaceId: destination,
      form,
      fields: pickedFields,
      resourceIds: parsed.ids,
      resourceVersions: parsed.versions,
      purpose: purpose.trim(),
      caseId: caseId.trim(),
      validUntil,
      singleUse,
    }).then(applyRow).catch((cause: unknown) => { setMessage(String(cause)) })
  }

  const decide = (row: ConnectionRegistryEntry, kind: FaberLoomConnectionDecision['kind']): void => {
    setMessage(null)
    void api.fingerprint(row.connectionId).then((fingerprint) => {
      if (!fingerprint.ok) { setMessage(fingerprint.error.message); return }
      const fields = kind === 'approve-reduced' ? parseFields(reduced[row.connectionId] ?? '') : undefined
      return api.decide(row.connectionId, {
        kind,
        expectedRevision: row.revision,
        expectedFingerprint: fingerprint.value,
        ...(fields === undefined ? {} : { fields }),
        ...(kind === 'reject' ? { reason: t('spaceConnections.rejectedReason') } : {}),
      }).then(applyRow)
    }).catch((cause: unknown) => { setMessage(String(cause)) })
  }

  const revoke = (id: string): void => {
    setMessage(null)
    void api.revoke(id).then(applyRow).catch((cause: unknown) => { setMessage(String(cause)) })
  }

  const openVersions = (id: string): void => {
    setMessage(null)
    void api.history(id).then((result) => {
      if (!result.ok) { setMessage(result.error.message); return }
      setVersions({ id, rows: result.value, viewed: null })
    }).catch((cause: unknown) => { setMessage(String(cause)) })
  }

  const viewVersion = (id: string, revision: number): void => {
    void api.version(id, revision).then((result) => {
      if (!result.ok) { setMessage(result.error.message); return }
      setVersions(current => current === null ? null : { ...current, viewed: result.value.entry })
    }).catch((cause: unknown) => { setMessage(String(cause)) })
  }

  const loadProvenance = (): void => {
    if (provenanceFor.trim().length === 0) return
    void api.provenance(provenanceFor.trim()).then((result) => {
      if (result.ok) setProvenance(result.value)
      else setMessage(result.error.message)
    }).catch((cause: unknown) => { setMessage(String(cause)) })
  }

  const approveInheritance = (row: InheritanceRecord): void => {
    void api.inheritanceFingerprint(row.id).then((result) => {
      if (!result.ok) { setMessage(result.error.message); return }
      return api.decideInheritance(row.id, result.value.entry.revision, result.value.fingerprint).then((decided) => {
        if (!decided.ok) { setMessage(decided.error.message); return }
        setMessage(t('spaceConnections.saved'))
        setInheritances(current => (current ?? []).filter(item => item.id !== row.id))
      })
    }).catch((cause: unknown) => { setMessage(String(cause)) })
  }

  const revokeInheritance = (row: InheritanceRecord): void => {
    void api.revokeInheritance(row.id).then((result) => {
      if (!result.ok) { setMessage(result.error.message); return }
      setInheritances(current => (current ?? []).filter(item => item.id !== row.id))
    }).catch((cause: unknown) => { setMessage(String(cause)) })
  }

  const pending = (rows ?? []).filter(row => row.state === 'requested')
  const live = (rows ?? []).filter(row => row.state !== 'requested')

  return (
    <Block title={t('spaceConnections.title')} subtitle={t('spaceConnections.intro')}>
      {message === null ? null : <StateBlock kind="error" title={message} />}
      <details className={styles.spaceConnectionsForm}>
        <summary>{t('spaceConnections.request')}</summary>
        <div className={styles.spaceConnectionsGrid}>
          <Field label={t('spaceConnections.origin')}>
            <select value={origin} aria-label={t('spaceConnections.origin')} onChange={(event) => { setOrigin(event.target.value) }}>
              <option value="">{t('spaceConnections.pickSpace')}</option>
              {spaces.map(space => <option key={space.id} value={space.id}>{space.title}</option>)}
            </select>
          </Field>
          <Field label={t('spaceConnections.destination')}>
            <select value={destination} aria-label={t('spaceConnections.destination')} onChange={(event) => { setDestination(event.target.value) }}>
              <option value="">{t('spaceConnections.pickSpace')}</option>
              {spaces.map(space => <option key={space.id} value={space.id}>{space.title}</option>)}
            </select>
          </Field>
          <Field label={t('spaceConnections.formLabel')}>
            <select value={form} aria-label={t('spaceConnections.formLabel')} onChange={(event) => { setForm(event.target.value as typeof form) }}>
              <option value="extract">{t('spaceConnections.form.extract')}</option>
              <option value="reference">{t('spaceConnections.form.reference')}</option>
              <option value="copy">{t('spaceConnections.form.copy')}</option>
            </select>
          </Field>
          <Field label={t('spaceConnections.resources')} hint={t('spaceConnections.resourceHint')}>
            <input type="text" value={resources} placeholder={t('spaceConnections.resourcePlaceholder')} aria-label={t('spaceConnections.resources')} onChange={(event) => { setResources(event.target.value) }} />
          </Field>
          <Field label={t('spaceConnections.fields')}>
            <input type="text" value={fields} placeholder={t('spaceConnections.fieldsPlaceholder')} aria-label={t('spaceConnections.fields')} onChange={(event) => { setFields(event.target.value) }} />
          </Field>
          <Field label={t('spaceConnections.purpose')}>
            <input type="text" value={purpose} aria-label={t('spaceConnections.purpose')} onChange={(event) => { setPurpose(event.target.value) }} />
          </Field>
          <Field label={t('spaceConnections.case')}>
            <input type="text" value={caseId} aria-label={t('spaceConnections.case')} onChange={(event) => { setCaseId(event.target.value) }} />
          </Field>
          <Field label={t('spaceConnections.days')}>
            <input type="number" min="1" max="90" value={days} aria-label={t('spaceConnections.days')} onChange={(event) => { setDays(event.target.value) }} />
          </Field>
          <label className={styles.spaceConnectionsCheck}>
            <input type="checkbox" checked={singleUse} onChange={(event) => { setSingleUse(event.target.checked) }} />
            {t('spaceConnections.singleUse')}
          </label>
          <button className={styles.primary} type="button" onClick={submit}>{t('spaceConnections.requestAction')}</button>
        </div>
      </details>

      <details className={styles.spaceConnectionsForm}>
        <summary>{t('spaceConnections.resourcesTitle')}</summary>
        <div className={styles.spaceConnectionsGrid}>
          <Field label={t('spaceConnections.resourceSpace')}>
            <select value={resourceSpace} aria-label={t('spaceConnections.resourceSpace')} onChange={(event) => { setResourceSpace(event.target.value) }}>
              <option value="">{t('spaceConnections.pickSpace')}</option>
              {spaces.map(space => <option key={space.id} value={space.id}>{space.title}</option>)}
            </select>
          </Field>
          <Field label={t('spaceConnections.resourceId')}>
            <input type="text" value={resourceId} aria-label={t('spaceConnections.resourceId')} onChange={(event) => { setResourceId(event.target.value) }} />
          </Field>
          <Field label={t('spaceConnections.resourceVersion')}>
            <input type="text" value={resourceVersion} aria-label={t('spaceConnections.resourceVersion')} onChange={(event) => { setResourceVersion(event.target.value) }} />
          </Field>
          <Field label={t('spaceConnections.resourceClass')}>
            <select value={resourceClass} aria-label={t('spaceConnections.resourceClass')} onChange={(event) => { setResourceClass(event.target.value as typeof resourceClass) }}>
              {(['N0', 'N1', 'N2', 'N3', 'N4'] as const).map(item => <option key={item} value={item}>{item}</option>)}
            </select>
          </Field>
          <Field label={t('spaceConnections.resourceFields')}>
            <input type="text" value={resourceFields} placeholder={t('spaceConnections.fieldsPlaceholder')} aria-label={t('spaceConnections.resourceFields')} onChange={(event) => { setResourceFields(event.target.value) }} />
          </Field>
          <Field label={t('spaceConnections.resourceAlias')}>
            <input type="text" value={resourceAlias} aria-label={t('spaceConnections.resourceAlias')} onChange={(event) => { setResourceAlias(event.target.value) }} />
          </Field>
          <Field label={t('spaceConnections.resourcePurpose')}>
            <input type="text" value={resourcePurpose} aria-label={t('spaceConnections.resourcePurpose')} onChange={(event) => { setResourcePurpose(event.target.value) }} />
          </Field>
          <label className={styles.spaceConnectionsCheck}>
            <input type="checkbox" checked={resourceReviewed} onChange={(event) => { setResourceReviewed(event.target.checked) }} />
            {t('spaceConnections.resourceReviewed')}
          </label>
          <button className={styles.secondary} type="button" onClick={registerResource}>{t('spaceConnections.resourceRegister')}</button>
        </div>
        {catalog === null || catalog.length === 0
          ? <p className={styles.mesaHintLine}>{t('spaceConnections.catalogEmpty')}</p>
          : (
            <ul className={styles.spaceConnectionsProvenance}>
              {catalog.map(item => (
                <li key={`${item.id}@${item.version}`}>
                  <span>{`${item.id}@${item.version}`}</span>
                  <span>{item.alias}</span>
                  <span>{item.dataClass}</span>
                  <span>{item.fields.join(', ')}</span>
                </li>
              ))}
            </ul>
          )}
      </details>

      <h3 className={styles.spaceConnectionsHeading}>{t('spaceConnections.pending')}</h3>
      {pending.length === 0
        ? <p className={styles.mesaHintLine}>{t('spaceConnections.none')}</p>
        : pending.map(row => (
          <article key={row.connectionId} className={styles.spaceConnectionsRow}>
            <div className={styles.spaceConnectionsMeta}>
              <Chip tone="accent">{t(stateKey(row.state))}</Chip>
              <span>{t('spaceConnections.inheritanceLine', { ancestor: row.originSpaceId, descendant: row.destinationSpaceId })}</span>
              <span>{t(formKey(row.form))}</span>
              <span>{t('spaceConnections.revisionLine', { version: String(row.revision) })}</span>
            </div>
            <p className={styles.mesaHintLine}>{row.fields.join(', ')}</p>
            <div className={styles.spaceConnectionsActions}>
              <input
                type="text"
                aria-label={t('spaceConnections.reducedFields')}
                value={reduced[row.connectionId] ?? ''}
                onChange={(event) => { setReduced(current => ({ ...current, [row.connectionId]: event.target.value })) }}
              />
              <button className={styles.primary} type="button" onClick={() => { decide(row, 'approve') }}>{t('spaceConnections.approve')}</button>
              <button className={styles.secondary} type="button" onClick={() => { decide(row, 'approve-reduced') }}>{t('spaceConnections.approveReduced')}</button>
              <button className={styles.danger} type="button" onClick={() => { decide(row, 'reject') }}>{t('spaceConnections.reject')}</button>
            </div>
          </article>
        ))}

      <h3 className={styles.spaceConnectionsHeading}>{t('spaceConnections.active')}</h3>
      {live.length === 0
        ? <p className={styles.mesaHintLine}>{t('spaceConnections.none')}</p>
        : live.map(row => (
          <article key={row.connectionId} className={styles.spaceConnectionsRow}>
            <div className={styles.spaceConnectionsMeta}>
              <Chip tone={row.state === 'approved' ? 'accent' : 'muted'}>{t(stateKey(row.state))}</Chip>
              <span>{t('spaceConnections.inheritanceLine', { ancestor: row.originSpaceId, descendant: row.destinationSpaceId })}</span>
              <span>{t(formKey(row.form))}</span>
              <span>{t('spaceConnections.revisionLine', { version: String(row.revision) })}</span>
              {row.validUntil === null ? null : <span>{t('spaceConnections.expires', { at: row.validUntil })}</span>}
            </div>
            <p className={styles.mesaHintLine}>{row.fields.join(', ')}</p>
            <div className={styles.spaceConnectionsActions}>
              <button className={styles.secondary} type="button" onClick={() => { openVersions(row.connectionId) }}>{t('spaceConnections.versions')}</button>
              {row.state === 'approved' ? (
                <button className={styles.danger} type="button" onClick={() => { revoke(row.connectionId) }}>{t('spaceConnections.revoke')}</button>
              ) : null}
            </div>
          </article>
        ))}

      {versions === null ? null : (
        <section className={styles.spaceConnectionsVersions} aria-label={t('spaceConnections.versions')}>
          <h3 className={styles.spaceConnectionsHeading}>{t('spaceConnections.versions')}</h3>
          <ul>
            {versions.rows.map(row => (
              <li key={row.revision}>
                <button className={styles.secondary} type="button" onClick={() => { viewVersion(versions.id, row.revision) }}>
                  {t('spaceConnections.versionState', { version: String(row.revision), state: t(stateKey(row.state)) })}
                </button>
              </li>
            ))}
          </ul>
          {versions.viewed === null ? null : (
            <p className={styles.mesaHintLine}>
              {t('spaceConnections.versionState', {
                version: String(versions.viewed.revision),
                state: t(stateKey(versions.viewed.state)),
              })}
              {versions.viewed.revision === versions.rows[versions.rows.length - 1]?.revision
                ? t('spaceConnections.currentSuffix')
                : t('spaceConnections.oldSuffix')}
              {versions.viewed.revision === versions.rows[versions.rows.length - 1]?.revision ? null : (
                <button className={styles.ghost} type="button" onClick={() => {
                  const last = versions.rows[versions.rows.length - 1]
                  if (last !== undefined) viewVersion(versions.id, last.revision)
                }}>{t('spaceConnections.viewCurrent')}</button>
              )}
            </p>
          )}
        </section>
      )}

      {inheritances === null || inheritances.length === 0 ? null : (
        <>
          <h3 className={styles.spaceConnectionsHeading}>{t('spaceConnections.inheritances')}</h3>
          {inheritances.map(row => (
            <article key={row.id} className={styles.spaceConnectionsRow}>
              <div className={styles.spaceConnectionsMeta}>
                <Chip tone="accent">{t('spaceConnections.state.requested')}</Chip>
                <span>{t('spaceConnections.inheritanceLine', { ancestor: row.ancestorSpaceId, descendant: row.descendantSpaceId })}</span>
                <span>{row.kinds.join(', ')}</span>
                <span>{t('spaceConnections.revisionLine', { version: String(row.revision) })}</span>
              </div>
              <p className={styles.mesaHintLine}>{row.purpose}</p>
              <div className={styles.spaceConnectionsActions}>
                <button className={styles.primary} type="button" onClick={() => { approveInheritance(row) }}>{t('spaceConnections.approve')}</button>
                <button className={styles.danger} type="button" onClick={() => { revokeInheritance(row) }}>{t('spaceConnections.revoke')}</button>
              </div>
            </article>
          ))}
        </>
      )}

      <h3 className={styles.spaceConnectionsHeading}>{t('spaceConnections.provenance')}</h3>
      <div className={styles.spaceConnectionsActions}>
        <input type="text" value={provenanceFor} aria-label={t('spaceConnections.provenance')} placeholder={t('spaceConnections.case')} onChange={(event) => { setProvenanceFor(event.target.value) }} />
        <button className={styles.secondary} type="button" onClick={loadProvenance}>{t('spaceConnections.provenanceAction')}</button>
      </div>
      {provenance === null
        ? <p className={styles.mesaHintLine}>{t('spaceConnections.provenanceHint')}</p>
        : provenance.length === 0
          ? <p className={styles.mesaHintLine}>{t('spaceConnections.noProvenance')}</p>
          : (
            <ul className={styles.spaceConnectionsProvenance}>
              {provenance.map(receipt => (
                <li key={receipt.receiptId}>
                  <Chip tone={receipt.state === 'active' ? 'accent' : 'muted'}>{t(`spaceConnections.state.${receipt.state === 'active' ? 'approved' : 'revoked'}` as FaberloomKey)}</Chip>
                  <span>{t('spaceConnections.resourceAt', { resource: receipt.resourceId, version: receipt.resourceVersion })}</span>
                  <span>{receipt.fields.join(', ')}</span>
                  <span>{t('spaceConnections.connectionVersion', { connection: receipt.connectionId, version: String(receipt.revision) })}</span>
                </li>
              ))}
            </ul>
          )}
    </Block>
  )
}
