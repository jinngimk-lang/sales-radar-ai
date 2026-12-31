import { useState } from 'react'
import { Bot } from 'lucide-react'
import { copy, type Locale } from './globalCopy'

export function AgentLink({ url, lang }: { url: string; lang: Locale }) {
  const [ok, report] = useState<boolean>()
  const t = copy[lang]
  return (
    <div className="world-agent-link">
      <button
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(url)
            report(true)
          } catch {
            report(false)
          }
        }}
      >
        <Bot aria-hidden size={18} />
        {ok ? t.copied : t.copy}
      </button>
      {ok === false && (
        <input
          className="world-url"
          readOnly
          aria-label={t.fallback}
          value={url}
          onFocus={(e) => e.target.select()}
        />
      )}
    </div>
  )
}
