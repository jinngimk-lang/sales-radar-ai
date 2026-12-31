import { useEffect, useRef, useState, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { gallery, type Listing } from './publishing'
import type { Locale } from './globalCopy'
import type { Project } from './Projects'
import { type Offer, type Terms, partnerShare } from './worldProject'
import { shareCopy } from './worldText'
import { modes } from './worldProject'
import { teamCopy } from './worldTeamCopy'

export function WorldDialog({
  lang,
  title,
  close,
  children,
  busy,
}: {
  lang: Locale
  title: string
  close: () => void
  children: ReactNode
  busy?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      className="world-dialog"
      aria-label={title}
      lang={lang}
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) close()
      }}
    >
      <div className="world-listhead">
        <h2>{title}</h2>
        <button type="button" aria-label={shareCopy[lang].cancel} disabled={busy} onClick={close}>
          <X size={21} aria-hidden />
        </button>
      </div>
      {children}
    </dialog>
  )
}

export function WorldTerms({
  lang,
  terms,
  change,
}: {
  lang: Locale
  terms: Terms
  change: (next: Terms) => void
}) {
  const t = shareCopy[lang]
  const part = partnerShare(terms.share)
  const u = teamCopy[lang]
  function field(key: keyof Terms, maxLength: number) {
    return {
      name: key,
      required: true,
      maxLength,
      value: terms[key],
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
        change({ ...terms, [key]: e.target.value }),
    }
  }
  return (
    <>
      <div className="world-fields">
        <label>
          {t.byline}
          <input {...field('byline', 40)} />
        </label>
        <label>
          {t.partner}
          <input {...field('partner', 28)} />
        </label>
        <label>
          {u.preferred}
          <select
            name="preferred"
            value={terms.mode}
            onChange={(e) => change({ ...terms, mode: e.target.value })}
          >
            <option value="">{u.either}</option>
            {modes.map((m) => (
              <option key={m} value={m}>
                {m === 'human' ? u.person : u[m]}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t.share}
          <input
            {...field('share', 3)}
            autoComplete="off"
            inputMode="numeric"
            aria-describedby="split-hint"
            aria-invalid={!!terms.share && part === null}
          />
        </label>
        <div className="world-allocation" role="status">
          <strong>
            {t.ownShare} {part === null ? '—' : 100 - part + '%'}
          </strong>
          <small id="split-hint">{part === 0 || part === 100 ? t.zero : t.split}</small>
        </div>
        <label>
          {t.basis}
          <textarea rows={2} placeholder={t.example} {...field('basis', 220)} />
        </label>
      </div>
    </>
  )
}

type Summary = Pick<Listing, 'byline' | 'title' | 'product' | 'description' | 'resource' | 'note'>
export function WorldSummary({
  lang,
  item,
  project,
}: {
  lang: Locale
  item: Summary
  project?: Project
}) {
  const t = shareCopy[lang]
  const l = teamCopy[lang]
  return (
    <div className="world-summary">
      <h3 dir="auto">{item.title}</h3>
      <p dir="auto">{item.byline}</p>
      {item.product !== item.title && <p dir="auto">{item.product}</p>}
      {item.note && <p dir="auto">{item.note}</p>}
      <dl>
        {item.resource && (
          <>
            <dt>{l.offers}</dt>
            <dd dir="auto">{item.resource}</dd>
          </>
        )}
        {project && <dt>{l.seeks}</dt>}
        <dd dir="auto">{item.description}</dd>
        {project && (
          <>
            <dt>{t.verify}</dt>
            <dd dir="auto">{project.milestone}</dd>
            <dt>{project.locked ? l.fixed : t.terms}</dt>
            {project.seats.map((seat, i) => (
              <dd className="world-seat" key={i}>
                <span>{i === 0 ? t.lead : seat.taken ? t.filled : t.open}</span>
                <b dir="auto">
                  {seat.job}
                  {seat.mode ? ' · ' + (seat.mode === 'human' ? l.person : l[seat.mode]) : ''}
                </b>
                <strong>{seat.share}%</strong>
                {seat.task && <small dir="auto">{seat.task}</small>}
              </dd>
            ))}
            <dt>{t.basis}</dt>
            <dd dir="auto">{project.basis}</dd>
          </>
        )}
      </dl>
      {project && <p>{t.limits}</p>}
    </div>
  )
}

export function WorldReview({
  lang,
  offer,
  close,
  complete,
}: {
  lang: Locale
  offer: Offer
  close: () => void
  complete: (id: string) => void
}) {
  const t = shareCopy[lang]
  const [consent, allow] = useState(false)
  const [busy, wait] = useState(false)
  const [error, warn] = useState('')
  async function publish() {
    if (!consent || busy) return
    wait(true)
    warn('')
    try {
      const { id } = await gallery<{ id: string }>('publish', { ...offer, consent: true })
      complete(id)
    } catch (e) {
      const msg = e instanceof Error ? e.message : ''
      warn(
        msg.includes('同名')
          ? t.duplicate
          : msg.includes('上限') || msg.includes('频繁')
            ? t.quota
            : msg.includes('本机存储')
              ? t.storage
              : t.failed,
      )
      wait(false)
    }
  }
  return (
    <WorldDialog lang={lang} title={t.preview} close={close} busy={busy}>
      <WorldSummary lang={lang} item={offer} project={offer.project} />
      <div className="world-consent">
        <p>{t.public}</p>
        <label>
          <input
            type="checkbox"
            checked={consent}
            disabled={busy}
            onChange={(e) => allow(e.target.checked)}
          />
          {t.consent}
        </label>
      </div>
      {error && (
        <p className="world-alert" role="alert">
          {error}
        </p>
      )}
      <div className="world-filters">
        <button
          className="world-primary"
          type="button"
          disabled={busy || !consent}
          onClick={publish}
        >
          {busy ? t.wait : t.publish}
        </button>
        <button type="button" disabled={busy} onClick={close}>
          {t.edit}
        </button>
      </div>
    </WorldDialog>
  )
}
