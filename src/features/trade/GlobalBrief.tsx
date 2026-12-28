import { lazy, Suspense, useState } from 'react'
import { createPortal } from 'react-dom'
import { fields, labels, makeBrief, type Draft } from './brief'
import { copy, type Locale } from './globalCopy'
import type { Role } from './planner'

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
  const [input, update] = useState<Draft>({ title: '', offer: '', need: '', trial: '' })
  const [as, role] = useState<Role>('buyer')
  const [output, result] = useState<{ text: string; ok: boolean }>()
  const [editing, edit] = useState(false)
  const t = labels[lang]
  const brief = makeBrief(input, as, lang, feed)
  const keys = Object.keys(fields) as (keyof Draft)[]
  return (
    <details className="world-brief">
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
          {brief && output?.ok && output.text === brief.text ? copy[lang].copied : t.copy}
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
  )
}
