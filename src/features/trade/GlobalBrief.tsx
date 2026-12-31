import { lazy, Suspense, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { fields, labels, makeBrief, type Draft } from './brief'
import { copy, type Locale } from './globalCopy'
import type { Role } from './planner'
import { GlobalTrials } from './GlobalTrials'
import type { Example } from './trialLinks'
import { trials } from './trialExamples'
import { read, write } from './client'
import { shareCopy } from './worldText'
import { blankTerms, composeProject, restoreBrief, type Offer } from './worldProject'
import { WorldReview, WorldTerms } from './WorldReview'

const draftKey = 'world-brief-v1'
const readDraft = () => restoreBrief(read(draftKey, null))
const empty = { title: '', offer: '', need: '', trial: '' }

const Editor = lazy(() => import('./BriefEditor'))

export function GlobalBrief({
  lang,
  feed,
  search,
  featured,
  suggest,
  done,
}: {
  lang: Locale
  feed: string
  search: string
  featured?: Example
  suggest?: boolean
  done: (id?: string) => void
}) {
  const details = useRef<HTMLDetailsElement>(null)
  const [input, update] = useState<Draft>(empty)
  const [as, role] = useState<Role>('buyer')
  const [output, result] = useState<{ text: string; ok: boolean }>()
  const [editing, edit] = useState(false)
  const [terms, setTerms] = useState(blankTerms)
  const [saved, setSaved] = useState(readDraft)
  const [savedId, setSavedId] = useState<number>()
  const [notice, inform] = useState('')
  const [review, preview] = useState<Offer>()
  const [setup, show] = useState(false)
  const termsArea = useRef<HTMLDivElement>(null)
  const t = labels[lang]
  const w = shareCopy[lang]
  const content = Object.values(input).some(Boolean) || Object.values(terms).some(Boolean)
  const dirty = as !== 'buyer' || content
  function save() {
    const old = readDraft()
    if (old && old.savedAt !== savedId && !confirm(w.replace)) return
    const next = { as, input, terms, savedAt: Date.now() }
    if (!write(draftKey, next)) return inform(w.storage)
    setSaved(next)
    setSavedId(next.savedAt)
    inform(w.saved)
  }
  function restore() {
    const latest = readDraft()
    setSaved(latest)
    if (!latest || (dirty && !confirm(w.resume))) return
    update(latest.input)
    setTerms(latest.terms)
    show(Object.values(latest.terms).some(Boolean))
    role(latest.as)
    setSavedId(latest.savedAt)
    inform('')
    result(undefined)
    focusDraft()
  }
  function forget() {
    if (!saved || !confirm(w.discard)) return
    if (readDraft()?.savedAt === saved.savedAt && !write(draftKey, null)) return inform(w.storage)
    setSaved(readDraft())
    inform('')
  }
  function finish(id?: string) {
    if (savedId && readDraft()?.savedAt === savedId) write(draftKey, null)
    setSaved(readDraft())
    setSavedId(undefined)
    update(empty)
    role('buyer')
    setTerms(blankTerms)
    show(false)
    preview(undefined)
    edit(false)
    result(undefined)
    inform('')
    if (details.current) details.current.open = false
    done(id)
  }
  const brief = makeBrief(input, as, lang, feed)
  const offer = brief && composeProject(brief, terms, lang)
  const keys = Object.keys(fields) as (keyof Draft)[]
  function startTrial(draft: Draft, asRole: Role = 'buyer') {
    if (content && !window.confirm(trials[lang].replace)) return
    update(draft)
    role(asRole)
    setTerms(blankTerms)
    show(false)
    setSavedId(undefined)
    inform('')
    result(undefined)
    focusDraft()
  }
  function focusDraft() {
    if (details.current) {
      details.current.open = true
      details.current.querySelector('input')?.focus({ preventScroll: true })
      details.current.scrollIntoView({ block: 'start' })
    }
  }
  return (
    <>
      {featured && <GlobalTrials lang={lang} featured={featured} onUse={startTrial} />}
      {saved && (
        <div className="world-filters world-local">
          <button type="button" onClick={restore}>
            {w.restore}
          </button>
          <button type="button" onClick={forget}>
            {w.forget}
          </button>
        </div>
      )}
      {suggest && !content && (
        <div className="world-filters world-starters" role="group" aria-label={t.role}>
          {(['buyer', 'seller', 'broker'] as const).map((key) => (
            <button
              type="button"
              key={key}
              onClick={() => {
                role(key)
                focusDraft()
              }}
            >
              {t[key]} ↗
            </button>
          ))}
        </div>
      )}
      {search && (
        <button
          type="button"
          className="world-from-search"
          onClick={() =>
            startTrial({
              ...empty,
              title: search.slice(0, 64).replace(/[\uD800-\uDBFF]$/, ''),
              need: search,
            })
          }
        >
          {w.start} ↗
        </button>
      )}
      <details id="start-project" className="world-brief" ref={details} onChange={() => inform('')}>
        <summary>{t.action}</summary>
        <p>{t.notice}</p>
        <div className="world-fields">
          <label>
            {t.role}
            <select value={as} onChange={(e) => role(e.target.value as Role)}>
              {(['buyer', 'seller', 'broker'] as const).map((key) => (
                <option key={key} value={key}>
                  {t[key]}
                </option>
              ))}
            </select>
          </label>
          {keys.map((k) => {
            const props = {
              name: k,
              value: input[k],
              required: true,
              maxLength: fields[k],
              onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
                update({ ...input, [k]: e.target.value }),
            }
            return (
              <label key={k}>
                {t[k]}
                {k === 'title' ? <input {...props} /> : <textarea rows={2} {...props} />}
              </label>
            )
          })}
        </div>
        {!brief && <p>{t.missing}</p>}
        {setup && (
          <div ref={termsArea} className="world-terms">
            <h3>{w.next}</h3>
            <WorldTerms lang={lang} terms={terms} change={setTerms} />
          </div>
        )}
        <div className="world-filters">
          {setup ? (
            <button type="button" disabled={!offer} onClick={() => offer && preview(offer)}>
              {w.preview}
            </button>
          ) : (
            <button
              type="button"
              disabled={!brief}
              onClick={() => {
                show(true)
                requestAnimationFrame(() => termsArea.current?.querySelector('input')?.focus())
              }}
            >
              {w.next}
            </button>
          )}
          <button type="button" disabled={!dirty} onClick={save}>
            {w.save}
          </button>
          <button
            type="button"
            disabled={!brief}
            onClick={async () => {
              if (!brief) return
              try {
                await navigator.clipboard.writeText(brief.text)
                result({ ok: true, text: brief.text })
              } catch {
                result({ ok: false, text: brief.text })
              }
            }}
          >
            {brief && output?.ok && output.text === brief.text ? t.copied : t.copy}
          </button>
          <button type="button" disabled={!brief} onClick={() => edit(true)}>
            {t.next} ↗
          </button>
        </div>
        {notice && <p role="status">{notice}</p>}
        {review && (
          <WorldReview
            lang={lang}
            offer={review}
            close={() => preview(undefined)}
            complete={finish}
          />
        )}
        {brief && output && !output.ok && output.text === brief.text && (
          <textarea
            readOnly
            aria-label={t.copy}
            rows={6}
            value={brief.text}
            onFocus={(e) => e.target.select()}
          />
        )}
        {editing &&
          brief &&
          createPortal(
            <Suspense fallback={<p>{copy[lang].busy}</p>}>
              <Editor brief={brief} terms={terms} close={() => edit(false)} done={finish} />
            </Suspense>,
            document.body,
          )}
      </details>
      {!featured && <GlobalTrials lang={lang} onUse={startTrial} />}
    </>
  )
}
