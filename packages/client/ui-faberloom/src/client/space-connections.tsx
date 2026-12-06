/**
 * Cross-Space connections (F34-F37): request one with an exact scope, decide it
 * against the version the approver saw, revoke it, inspect old revisions, and
 * read the provenance a case keeps. Every state comes from the server; this
 * surface never computes an approval on its own.
 */
import { useEffect, useRef, useState } from 'react'
import type {
  CatalogItem, CatalogResourceInput, ConnectionRegistryEntry, FaberLoomConnectionDecision,
  FaberLoomConnectionVersion, FaberLoomSpaceConnectionRequest, InheritanceRecord, ProvenanceRecord,
} from '@deepseek-ai/dsh-faberloom-view/types'
import type { FaberloomKey } from './locales.ts'
import { Chip, Field, StateBlock } from './components.tsx'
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
  readonly catalog: () => Promise<Result<{ readonly items: readonly CatalogItem[]; readonly total: number }>>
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
  /** Whether the overview is still loading. */
  readonly spacesLoading?: boolean
  /** Why the overview could not be read, when it failed. */
  readonly spacesError?: string | null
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

/** One short date, localized by the browser. */
function shortDate(value: string): string {
  const parsed = new Date(value)
  const lang = typeof document === 'undefined' ? undefined : document.documentElement.lang || undefined
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleDateString(lang)
}

/**
 * Render the cross-Space connections block.
 * @param props - locale, spaces, and server operations.
 * @returns the block.
 */
export function SpaceConnectionsSection({ t, spaces, spacesLoading, spacesError, api }: SpaceConnectionsProps) {
  const [rows, setRows] = useState<readonly ConnectionRegistryEntry[] | null>(null)
  const [catalog, setCatalog] = useState<readonly CatalogItem[] | null>(null)
  const [inheritances, setInheritances] = useState<readonly InheritanceRecord[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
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
  const [confirming, setConfirming] = useState<string | null>(null)
  const [versions, setVersions] = useState<{ id: string; rows: readonly ConnectionRegistryEntry[]; currentRevision: number; viewed: ConnectionRegistryEntry | null } | null>(null)
  const versionsRef = useRef<HTMLElement>(null)
  const [provenanceFor, setProvenanceFor] = useState('')
  const [provenance, setProvenance] = useState<readonly ProvenanceRecord[] | null>(null)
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
        setReduced(current => {
          const next = { ...current }
          for (const row of result.value) {
            if (row.state === 'requested' && next[row.connectionId] === undefined) next[row.connectionId] = row.fields.join(', ')
          }
          return next
        })
      } else {
        setRows([])
        setError(result.error.message)
      }
    }).catch((cause: unknown) => { setRows([]); setError(String(cause)) })
  }

  const loadCatalog = (): void => {
    void api.catalog().then((result) => {
      if (result.ok) setCatalog(result.value.items)
      else { setCatalog([]); setError(result.error.message) }
    }).catch((cause: unknown) => { setCatalog([]); setError(String(cause)) })
  }

  useEffect(() => {
    load()
    loadCatalog()
    void api.inheritances().then((result) => {
      if (result.ok) setInheritances(result.value.filter(row => row.state === 'requested'))
      else { setInheritances([]); setError(result.error.message) }
    }).catch((cause: unknown) => { setInheritances([]); setError(String(cause)) })
  }, [api])

  useEffect(() => {
    if (versions === null) return
    versionsRef.current?.scrollIntoView?.({ block: 'nearest' })
  }, [versions])

  /** Run one write with the busy guard and the shared feedback. */
  const write = (operation: Promise<Result<unknown>>, done: (value: unknown) => void): void => {
    if (busy) return
    setBusy(true)
    setError(null)
    setNotice(null)
    setConfirming(null)
    void operation.then((result) => {
      if (!result.ok) { setError(result.error.message); return }
      setNotice(t('spaceConnections.saved'))
      done(result.value)
    }).catch((cause: unknown) => { setError(String(cause)) }).finally(() => { setBusy(false) })
  }

  const registerResource = (): void => {
    const values = parseFields(resourceFields)
    if (resourceSpace.length === 0 || resourceId.trim().length === 0 || values.length === 0) {
      setError(t('spaceConnections.invalidResource'))
      return
    }
    write(api.register({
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
        purpose: resourcePurpose.trim(),
        audiences: ['owner'],
      },
    }), loadCatalog)
  }

  const submit = (): void => {
    setConfirming(null)
    const parsed = parseResources(resources)
    const pickedFields = parseFields(fields)
    if (origin.length === 0 || destination.length === 0 || parsed.ids.length === 0
      || pickedFields.length === 0 || purpose.trim().length === 0 || caseId.trim().length === 0) {
      setError(t('spaceConnections.invalid'))
      return
    }
    const validUntil = days.trim().length === 0
      ? null
      : new Date(Date.now() + Number(days) * 24 * 60 * 60 * 1000).toISOString()
    write(api.request({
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
    }), () => { load() })
  }

  const decide = (row: ConnectionRegistryEntry, kind: FaberLoomConnectionDecision['kind']): void => {
    if (busy) return
    setBusy(true)
    setError(null)
    setNotice(null)
    setConfirming(null)
    void api.fingerprint(row.connectionId).then(async (fingerprint) => {
      if (!fingerprint.ok) { setError(fingerprint.error.message); return }
      const picked = kind === 'approve-reduced' ? parseFields(reduced[row.connectionId] ?? '') : undefined
      const result = await api.decide(row.connectionId, {
        kind,
        expectedRevision: row.revision,
        expectedFingerprint: fingerprint.value,
        ...(picked === undefined ? {} : { fields: picked }),
      })
      if (!result.ok) { setError(result.error.message); return }
      setNotice(t('spaceConnections.saved'))
      load()
    }).catch((cause: unknown) => { setError(String(cause)) }).finally(() => { setBusy(false) })
  }

  const revoke = (id: string): void => {
    write(api.revoke(id), () => { load() })
  }

  const openVersions = (id: string): void => {
    setConfirming(null)
    // The live row, not the last item of the history, decides which revision is
    // current: another tab may have advanced it after this panel loaded.
    void Promise.all([api.history(id), api.list()]).then(([history, live]) => {
      if (!history.ok) { setError(history.error.message); return }
      const liveRow = live.ok ? live.value.find(row => row.connectionId === id) : undefined
      setVersions({
        id,
        rows: history.value,
        currentRevision: liveRow?.revision ?? history.value[history.value.length - 1]?.revision ?? 1,
        viewed: null,
      })
    }).catch((cause: unknown) => { setError(String(cause)) })
  }

  const viewVersion = (id: string, revision: number): void => {
    void Promise.all([api.version(id, revision), api.list()]).then(([result, live]) => {
      if (!result.ok) { setError(result.error.message); return }
      setVersions(current => {
        if (current === null) return null
        const liveRow = live.ok ? live.value.find(row => row.connectionId === id) : undefined
        return {
          ...current,
          viewed: result.value.entry,
          currentRevision: liveRow?.revision ?? current.currentRevision,
        }
      })
    }).catch((cause: unknown) => { setError(String(cause)) })
  }

  const loadProvenance = (): void => {
    setConfirming(null)
    if (provenanceFor.trim().length === 0) return
    void api.provenance(provenanceFor.trim()).then((result) => {
      if (result.ok) setProvenance(result.value)
      else setError(result.error.message)
    }).catch((cause: unknown) => { setError(String(cause)) })
  }

  const approveInheritance = (row: InheritanceRecord): void => {
    if (busy) return
    setBusy(true)
    setError(null)
    setNotice(null)
    setConfirming(null)
    void api.inheritanceFingerprint(row.id).then(async (result) => {
      if (!result.ok) { setError(result.error.message); return }
      if (result.value.entry.revision !== row.revision) { setError(t('spaceConnections.stale')); return }
      const decided = await api.decideInheritance(row.id, row.revision, result.value.fingerprint)
      if (!decided.ok) { setError(decided.error.message); return }
      setNotice(t('spaceConnections.saved'))
      setInheritances(current => (current ?? []).filter(item => item.id !== row.id))
    }).catch((cause: unknown) => { setError(String(cause)) }).finally(() => { setBusy(false) })
  }

  const revokeInheritance = (row: InheritanceRecord): void => {
    write(api.revokeInheritance(row.id), () => {
      setInheritances(current => (current ?? []).filter(item => item.id !== row.id))
    })
  }

  const pending = (rows ?? []).filter(row => row.state === 'requested')
  const live = (rows ?? []).filter(row => row.state !== 'requested')

  /** A row's action name includes its id so two rows never share a button name. */
  const actionName = (key: FaberloomKey, id: string): string => t(key, { id })

  return (
    <section className={styles.spaceConnectionsSection}>
      <h2 className={styles.spaceConnectionsTitle}>{t('spaceConnections.title')}</h2>
      <p className={styles.spaceConnectionsIntro}>{t('spaceConnections.intro')}</p>
      {error === null ? null : (
        <StateBlock
          kind="error"
          title={t('spaceConnections.errorTitle')}
          text={error}
          action={<button className={styles.secondary} type="button" onClick={() => { setError(null); load(); loadCatalog() }}>{t('spaceConnections.retry')}</button>}
        />
      )}
      {notice === null ? null : <p className={styles.spaceConnectionsNotice} role="status">{notice}</p>}
      {spacesError !== undefined && spacesError !== null
        ? <StateBlock kind="error" title={t('spaceConnections.spacesErrorTitle')} text={spacesError} />
        : spacesLoading === true
          ? <StateBlock kind="loading" title={t('state.loading')} />
          : spaces.length === 0 ? <p className={styles.mesaHintLine}>{t('spaceConnections.noSpaces')}</p> : null}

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
          <button className={styles.primary} type="button" disabled={busy} onClick={submit}>{t('spaceConnections.requestAction')}</button>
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
          <button className={styles.secondary} type="button" disabled={busy} onClick={registerResource}>{t('spaceConnections.resourceRegister')}</button>
        </div>
        {catalog === null
          ? <StateBlock kind="loading" title={t('state.loading')} />
          : error !== null
            ? null
            : catalog.length === 0
              ? <p className={styles.mesaHintLine}>{t('spaceConnections.catalogNone')}</p>
              : (
                <>
                  <div className={styles.spaceConnectionsCatalogHead} aria-hidden="true">
                    <span>{t('spaceConnections.catalogResource')}</span>
                    <span>{t('spaceConnections.catalogAlias')}</span>
                    <span>{t('spaceConnections.catalogClass')}</span>
                    <span>{t('spaceConnections.catalogFields')}</span>
                  </div>
                  <ul className={styles.spaceConnectionsCatalog}>
                    {catalog.map(item => (
                      <li key={`${item.id}@${item.version}`}>
                        <button className={styles.ghost} type="button" aria-label={t('spaceConnections.useResource', { resource: `${item.id}@${item.version}` })} onClick={() => {
                          setResources(current => current.trim().length === 0 ? `${item.id}@${item.version}` : `${current}, ${item.id}@${item.version}`)
                          setFields(current => [...new Set([...parseFields(current), ...item.fields])].join(', '))
                          setNotice(t('spaceConnections.resourcePicked', { resource: `${item.id}@${item.version}` }))
                        }}>{`${item.id}@${item.version}`}</button>
                        <span>{item.alias}</span>
                        <span>{item.dataClass}</span>
                        <span>{item.fields.join(', ')}</span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
      </details>

      <h3 className={styles.spaceConnectionsHeading}>{t('spaceConnections.pending')}</h3>
      {rows === null
        ? <StateBlock kind="loading" title={t('state.loading')} />
        : pending.length === 0
          ? error === null ? <p className={styles.mesaHintLine}>{t('spaceConnections.pendingNone')}</p> : null
          : pending.map(row => (
              <article key={row.connectionId} className={styles.spaceConnectionsRow}>
                <div className={styles.spaceConnectionsMeta}>
                  <Chip tone="accent">{t(stateKey(row.state))}</Chip>
                  <span>{t('spaceConnections.inheritanceLine', { ancestor: row.originSpaceId, descendant: row.destinationSpaceId })}</span>
                  <span>{t(formKey(row.form))}</span>
                  <span>{t('spaceConnections.revisionLine', { version: String(row.revision) })}</span>
                  {row.singleUse ? <Chip tone="muted">{t('spaceConnections.singleUse')}</Chip> : null}
                  {row.validUntil === null ? null : <span>{t('spaceConnections.expires', { at: shortDate(row.validUntil) })}</span>}
                </div>
                <p className={styles.mesaHintLine}>{`${t('spaceConnections.fields')}: ${row.fields.join(', ')}`}</p>
                <p className={styles.mesaHintLine}>{`${t('spaceConnections.purpose')}: ${row.purpose}`}</p>
                <p className={styles.mesaHintLine}>{`${t('spaceConnections.case')}: ${row.caseId}`}</p>
                <p className={styles.mesaHintLine}>
                  {`${t('spaceConnections.resources')}: ${row.resourceIds.map(id => `${id}@${row.resourceVersions[id] ?? ''}`).join(', ')}`}
                </p>
                <div className={styles.spaceConnectionsActions}>
                  <Field label={t('spaceConnections.reducedFields')}>
                    <input
                      type="text"
                      aria-label={actionName('spaceConnections.reducedFieldsOf', row.connectionId)}
                      value={reduced[row.connectionId] ?? ''}
                      onChange={(event) => { setReduced(current => ({ ...current, [row.connectionId]: event.target.value })) }}
                    />
                  </Field>
                  <button className={styles.primary} type="button" disabled={busy} aria-label={actionName('spaceConnections.approveOf', row.connectionId)} onClick={() => { decide(row, 'approve') }}>{t('spaceConnections.approve')}</button>
                  <button className={styles.secondary} type="button" disabled={busy} aria-label={actionName('spaceConnections.approveReducedOf', row.connectionId)} onClick={() => { decide(row, 'approve-reduced') }}>{t('spaceConnections.approveReduced')}</button>
                  <button className={styles.danger} type="button" disabled={busy} aria-label={confirming === `reject:${row.connectionId}` ? actionName('spaceConnections.confirmOf', row.connectionId) : actionName('spaceConnections.rejectOf', row.connectionId)} onClick={() => {
                    if (confirming === `reject:${row.connectionId}`) decide(row, 'reject')
                    else setConfirming(`reject:${row.connectionId}`)
                  }}>{confirming === `reject:${row.connectionId}` ? t('spaceConnections.confirm') : t('spaceConnections.reject')}</button>
                </div>
              </article>
            ))}

      <h3 className={styles.spaceConnectionsHeading}>{t('spaceConnections.active')}</h3>
      {rows === null
        ? <StateBlock kind="loading" title={t('state.loading')} />
        : live.length === 0
          ? error === null ? <p className={styles.mesaHintLine}>{t('spaceConnections.activeNone')}</p> : null
          : live.map(row => (
              <article key={row.connectionId} className={styles.spaceConnectionsRow}>
                <div className={styles.spaceConnectionsMeta}>
                  <Chip tone={row.state === 'approved' ? 'accent' : 'muted'}>{t(stateKey(row.state))}</Chip>
                  <span>{t('spaceConnections.inheritanceLine', { ancestor: row.originSpaceId, descendant: row.destinationSpaceId })}</span>
                  <span>{t(formKey(row.form))}</span>
                  <span>{t('spaceConnections.revisionLine', { version: String(row.revision) })}</span>
                  {row.validUntil === null ? null : <span>{t('spaceConnections.expires', { at: shortDate(row.validUntil) })}</span>}
                </div>
                <p className={styles.mesaHintLine}>{row.fields.join(', ')}</p>
                <div className={styles.spaceConnectionsActions}>
                  <button className={styles.secondary} type="button" aria-label={actionName('spaceConnections.versionsOf', row.connectionId)} onClick={() => { openVersions(row.connectionId) }}>{t('spaceConnections.versions')}</button>
                  {row.state === 'approved' ? (
                    <button className={styles.danger} type="button" disabled={busy} aria-label={confirming === `revoke:${row.connectionId}` ? actionName('spaceConnections.confirmOf', row.connectionId) : actionName('spaceConnections.revokeOf', row.connectionId)} onClick={() => {
                      if (confirming === `revoke:${row.connectionId}`) revoke(row.connectionId)
                      else setConfirming(`revoke:${row.connectionId}`)
                    }}>{confirming === `revoke:${row.connectionId}` ? t('spaceConnections.confirm') : t('spaceConnections.revoke')}</button>
                  ) : null}
                </div>
              </article>
            ))}

      {versions === null ? null : (
        <section ref={versionsRef} className={styles.spaceConnectionsVersions} aria-label={t('spaceConnections.versions')}>
          <h3 className={styles.spaceConnectionsHeading}>
            {t('spaceConnections.versions')}
            <button className={styles.ghost} type="button" onClick={() => { setVersions(null) }}>{t('spaceConnections.closeVersions')}</button>
          </h3>
          <ul>
            {versions.rows.map(row => {
              const current = row.revision === versions.currentRevision
              return (
                <li key={row.revision}>
                  <button className={styles.secondary} type="button" onClick={() => { viewVersion(versions.id, row.revision) }}>
                    {t('spaceConnections.versionState', { version: String(row.revision), state: t(stateKey(row.state)) })}
                    {current ? t('spaceConnections.currentSuffix') : t('spaceConnections.oldSuffix')}
                  </button>
                </li>
              )
            })}
          </ul>
          {versions.viewed === null ? null : (
            <p className={styles.mesaHintLine}>
              {t('spaceConnections.versionState', {
                version: String(versions.viewed.revision),
                state: t(stateKey(versions.viewed.state)),
              })}
              {versions.viewed.revision === versions.currentRevision
                ? t('spaceConnections.currentSuffix')
                : t('spaceConnections.oldSuffix')}
            </p>
          )}
        </section>
      )}

      <h3 className={styles.spaceConnectionsHeading}>{t('spaceConnections.inheritances')}</h3>
      {inheritances === null
        ? <StateBlock kind="loading" title={t('state.loading')} />
        : inheritances.length === 0
          ? error === null ? <p className={styles.mesaHintLine}>{t('spaceConnections.inheritancesNone')}</p> : null
          : inheritances.map(row => (
            <article key={row.id} className={styles.spaceConnectionsRow}>
              <div className={styles.spaceConnectionsMeta}>
                <Chip tone="accent">{t(stateKey(row.state === 'requested' ? 'requested' : 'approved'))}</Chip>
                <span>{t('spaceConnections.inheritanceLine', { ancestor: row.ancestorSpaceId, descendant: row.descendantSpaceId })}</span>
                <span>{row.kinds.join(', ')}</span>
                <span>{t('spaceConnections.revisionLine', { version: String(row.revision) })}</span>
              </div>
              <p className={styles.mesaHintLine}>{row.purpose}</p>
              <div className={styles.spaceConnectionsActions}>
                <button className={styles.primary} type="button" disabled={busy} aria-label={actionName('spaceConnections.approveInheritanceOf', row.id)} onClick={() => { approveInheritance(row) }}>{t('spaceConnections.approve')}</button>
                <button className={styles.danger} type="button" disabled={busy} aria-label={confirming === `inh:${row.id}` ? actionName('spaceConnections.confirmInheritanceOf', row.id) : actionName('spaceConnections.revokeInheritanceOf', row.id)} onClick={() => {
                  if (confirming === `inh:${row.id}`) revokeInheritance(row)
                  else setConfirming(`inh:${row.id}`)
                }}>{confirming === `inh:${row.id}` ? t('spaceConnections.confirm') : t('spaceConnections.revoke')}</button>
              </div>
            </article>
          ))}

      <h3 className={styles.spaceConnectionsHeading}>{t('spaceConnections.provenance')}</h3>
      <div className={styles.spaceConnectionsActions}>
        <Field label={t('spaceConnections.provenance')}>
          <input type="text" value={provenanceFor} aria-label={t('spaceConnections.provenance')} onChange={(event) => { setProvenanceFor(event.target.value) }} />
        </Field>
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
    </section>
  )
}
