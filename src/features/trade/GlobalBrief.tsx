import { lazy, Suspense, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { fields, labels, makeBrief, type Draft } from './brief'
import { copy, type Locale } from './globalCopy'
import type { Role } from './planner'
import { GlobalTrials } from './GlobalTrials'
import { trials } from './trialExamples'

const Editor = lazy(() => import('./BriefEditor'))

export function GlobalBrief({
  lang,
  feed,
  done,
}: {
  lang: Locale
  feed: string
  done: () => void
}) {
  const details = useRef<HTMLDetailsElement>(null)
  const [input, update] = useState<Draft>({ title: '', offer: '', need: '', trial: '' })
  const [as, role] = useState<Role>('buyer')
  const [output, result] = useState<{ text: string; ok: boolean }>()
  const [editing, edit] = useState(false)
  const t = labels[lang]
  const brief = makeBrief(input, as, lang, feed)
  const keys = Object.keys(fields) as (keyof Draft)[]
  function startTrial(draft: Draft) {
    if (
      (as !== 'buyer' || Object.values(input).some(Boolean)) &&
      !window.confirm(trials[lang].replace)
    )
      return
    update(draft)
    role('buyer')
    result(undefined)
    if (details.current) {
      details.current.open = true
      details.current.querySelector('input')?.focus({ preventScroll: true })
      details.current.scrollIntoView({ block: 'start' })
    }
  }
  return (
    <>
      <details className="world-brief" ref={details}>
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
        <div className="world-filters">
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
              <Editor
                brief={brief}
                close={() => edit(false)}
                done={() => {
                  edit(false)
                  update({ title: '', offer: '', need: '', trial: '' })
                  result(undefined)
                  done()
                }}
              />
            </Suspense>,
            document.body,
          )}
      </details>
      <GlobalTrials lang={lang} onUse={startTrial} />
    </>
  )
}
