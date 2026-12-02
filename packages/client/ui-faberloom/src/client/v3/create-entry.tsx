/**
 * F27 · Crear desde una entrada. One form for the three entries the Mesa names:
 * a mail thread (with its monospace reference), a notice, or a manual title; one
 * target, an order or a Space; the visible missing delivery date; and a single
 * filled "Crear".
 *
 * The form writes once. The gesture is stored with the input before the first
 * submit, so a second click or a repeated Enter while the first write is in
 * flight does nothing; a Space created from a mail carries the title and nothing
 * else, so no document, inheritance or permission turns on by reading a message.
 * `Esc` closes without creating.
 */
import { useId, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import clsx from 'clsx'
import type { FaberloomKey } from '../locales.ts'
import { LockGlyph } from './icons.tsx'
import { V3Reference } from './reference.tsx'
import { V3Sheet } from './sheet.tsx'
import css from './create-entry.module.css'

/** Copy seat: every visible word comes from the locale dictionary. */
export type CreateCopy = (key: FaberloomKey, params?: Readonly<Record<string, string | number>>) => string

/** Where the entry comes from. */
export type EntryKind = 'email' | 'notice' | 'manual'

/** One origin, as the entry carries it. */
export interface EntryOrigin {
  readonly kind: EntryKind
  /** Stable reference, for example "mail:hilo-7766"; null for a manual title. */
  readonly ref: string | null
  /** What the origin says in its own words, for example the subject. */
  readonly label: string | null
}

/** What the form renders. */
export interface CreateEntryData {
  readonly origin: EntryOrigin | null
  /** Spaces offered as the order's Space. */
  readonly spaces: readonly { readonly id: string; readonly title: string }[]
  /** Title the entry already carries, or the empty string. */
  readonly title: string
  /** True when the entry names no delivery date. */
  readonly dueGap: boolean
  /** What the entry needs, for example "registrar la OC". */
  readonly needs: string | null
  /** Why the origin cannot create, or null. */
  readonly blocked: string | null
  /** Space the entry already points at, or null. */
  readonly spaceId?: string | null
}

/** What the form creates. */
export type CreateEntryTarget = 'order' | 'space'

/** The input one create names, and the whole of it. */
export interface CreateEntryInput {
  readonly target: CreateEntryTarget
  readonly kind: EntryKind
  /** Source reference, or null for a manual title. */
  readonly ref: string | null
  readonly title: string
  /** Space the order belongs to; null for a Space target. */
  readonly spaceId: string | null
}

/** What the caller's create answered. */
export interface CreateEntryResult {
  /** False when the entry already resolved to an earlier creation. */
  readonly created: boolean
  /** Id the platform created or reused, or null for a Space it cannot name. */
  readonly id: string | null
}

/** What the caller does when the reader acts. */
export interface CreateEntryActions {
  /**
   * Create the order or the Space once, from the entry.
   * @param input - the target, the origin and the title.
   * @returns the created or reused id; rejects with the server reason.
   */
  readonly create: (input: CreateEntryInput) => Promise<CreateEntryResult>
  /** Close the form without creating; focus returns to the opener. */
  readonly close: () => void
}

/** Props of the form. */
export interface CreateEntryProps {
  readonly t: CreateCopy
  readonly data: CreateEntryData
  readonly actions: CreateEntryActions
}

/** The write phase the footer shows. */
type Phase =
  | { readonly kind: 'idle' }
  | { readonly kind: 'creating' }
  | { readonly kind: 'created'; readonly created: boolean; readonly target: CreateEntryTarget }
  | { readonly kind: 'failed'; readonly reason: string }

/** The message a rejected create carries. */
function reasonOf(cause: unknown): string {
  if (cause instanceof Error && cause.message.length > 0) return cause.message
  return String(cause)
}

/**
 * Render the create-from-an-entry form.
 * @param props.t - the locale copy seat.
 * @param props.data - the origin, the entry's gaps and the Spaces it can use.
 * @param props.actions - the one create and the close.
 * @returns the form sheet.
 */
export function CreateEntry({ t, data, actions }: CreateEntryProps) {
  const uid = useId()
  const formId = `${uid}-form`
  const [title, setTitle] = useState(data.title)
  const [target, setTarget] = useState<CreateEntryTarget>('order')
  const [spaceId, setSpaceId] = useState<string | null>(data.spaceId ?? null)
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' })
  // The gesture identity: set before the first write, cleared only when the
  // write fails, so a double click or a repeated Enter creates once.
  const gesture = useRef<string | null>(null)

  const kind = data.origin?.kind ?? 'manual'
  const ref = data.origin?.ref ?? null
  const trimmed = title.trim()
  const empty = data.origin === null && trimmed.length === 0
  const blocked = data.blocked
  const canCreate = !empty && trimmed.length > 0 && blocked === null && phase.kind !== 'creating'

  const submit = (event?: FormEvent<HTMLFormElement>): void => {
    event?.preventDefault()
    if (!canCreate) return
    if (gesture.current !== null) return
    gesture.current = trimmed
    setPhase({ kind: 'creating' })
    void actions.create({
      target,
      kind,
      ref,
      title: trimmed,
      spaceId: target === 'order' ? spaceId : null,
    }).then((result) => {
      setPhase({ kind: 'created', created: result.created, target })
    }).catch((cause: unknown) => {
      gesture.current = null
      setPhase({ kind: 'failed', reason: reasonOf(cause) })
    })
  }

  return (
    <V3Sheet
      open
      title={t('w36.create.title')}
      closeLabel={t('w36.close')}
      onClose={actions.close}
      footer={empty ? undefined : (
        <button
          type="submit"
          form={formId}
          className={css.create}
          data-variant="filled"
          disabled={!canCreate}
        >
          {phase.kind === 'creating' ? t('w36.create.creating') : t('w36.create.create')}
        </button>
      )}
    >
      <form id={formId} className={css.form} onSubmit={submit} data-zone="form" aria-label={t('w36.create.title')}>
        <section className={css.block} aria-label={t('w36.create.origin')}>
          <p className={css.overline}>{t('w36.create.origin')}</p>
          {data.origin === null ? (
            <p className={css.originKind}>{t('w36.create.origin.manual')}</p>
          ) : (
            <p className={css.origin}>
              <span className={css.originKind}>
                {t(data.origin.kind === 'email'
                  ? 'w36.create.origin.email'
                  : data.origin.kind === 'notice' ? 'w36.create.origin.notice' : 'w36.create.origin.manual')}
              </span>
              {data.origin.label === null ? null : <span className={css.originLabel}>{data.origin.label}</span>}
              {data.origin.ref === null
                ? null
                : (
                  <>
                    <span aria-hidden="true">{t('w36.create.sep')}</span>
                    <V3Reference>{data.origin.ref}</V3Reference>
                  </>
                )}
            </p>
          )}
        </section>

        <label className={css.field}>
          <span>{t('w36.create.titleField')}</span>
          <input
            value={title}
            placeholder={data.origin === null ? t('w36.create.manualPlaceholder') : undefined}
            disabled={blocked !== null || phase.kind === 'created'}
            onChange={(event) => { setTitle(event.target.value) }}
          />
        </label>

        <fieldset className={css.targets} disabled={blocked !== null || phase.kind === 'created'}>
          <legend>{t('w36.create.target')}</legend>
          {(['order', 'space'] as const).map(id => (
            <label key={id} className={clsx(css.target, target === id && css.targetChosen)}>
              <input
                type="radio"
                name={`${uid}-target`}
                checked={target === id}
                onChange={() => { setTarget(id); setPhase({ kind: 'idle' }) }}
              />
              <span>{t(id === 'order' ? 'w36.create.target.order' : 'w36.create.target.space')}</span>
            </label>
          ))}
        </fieldset>

        {target === 'space' ? (
          <p className={css.quiet}>{t('w36.create.spaceQuiet')}</p>
        ) : (
          <label className={css.field}>
            <span>{t('w36.create.space')}</span>
            <select
              value={spaceId ?? ''}
              disabled={blocked !== null || phase.kind === 'created'}
              onChange={(event) => { setSpaceId(event.target.value.length === 0 ? null : event.target.value) }}
            >
              <option value="">{t('w36.spaces.choose')}</option>
              {data.spaces.map(space => (
                <option key={space.id} value={space.id}>{space.title}</option>
              ))}
            </select>
          </label>
        )}

        {data.dueGap ? (
          <p className={css.dueGap} data-gap="due">{t('w36.create.dueGap')}</p>
        ) : null}
        {data.needs === null ? null : (
          <p className={css.needs}>{t('w36.create.needs', { needs: data.needs })}</p>
        )}

        {empty ? <p className={css.empty} data-empty="true">{t('w36.create.empty')}</p> : null}

        {blocked === null ? null : (
          <p className={css.blocked} data-block="true">
            <LockGlyph className={css.lock} />
            <span>{blocked.length > 0 ? blocked : t('w36.create.blocked')}</span>
            <span className={css.chip}>{t('w36.locked')}</span>
          </p>
        )}

        {phase.kind === 'failed' ? (
          <p className={css.failure} role="alert">{t('w36.create.error', { reason: phase.reason })}</p>
        ) : null}

        {phase.kind === 'created' ? (
          <p className={css.created} role="status" data-created={phase.created ? 'true' : 'false'}>
            {phase.target === 'space'
              ? t('w36.create.spaceCreated')
              : phase.created ? t('w36.create.created') : t('w36.create.existing')}
          </p>
        ) : null}

        <p className={css.gesture}>{t('w36.create.gesture')}</p>
      </form>
    </V3Sheet>
  )
}
