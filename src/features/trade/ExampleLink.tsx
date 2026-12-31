import './exampleLink.css'
import { useState } from 'react'
import { Link2 } from 'lucide-react'
import { copy, type Locale } from './globalCopy'
import { examplePath, invitations, type Example } from './trialLinks'

export function ExampleLink({ lang, kind }: { lang: Locale; kind: Example }) {
  const [state, report] = useState<{ url: string; ok: boolean }>()
  const url = new URL(examplePath(lang, kind), location.origin).href
  const result = state?.url === url ? state.ok : undefined
  const t = invitations[lang]
  return (
    <div className="world-share">
      <button
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(url)
            report({ url, ok: true })
          } catch {
            report({ url, ok: false })
          }
        }}
      >
        <Link2 size={16} aria-hidden />
        <span aria-live="polite">{result ? copy[lang].copied : t.share}</span>
      </button>
      {result === false && (
        <input
          aria-label={t.share}
          value={url}
          readOnly
          onFocus={(e) => e.currentTarget.select()}
        />
      )}
      <small>{t.privacy}</small>
    </div>
  )
}
