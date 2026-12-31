import { useRef, useState } from 'react'
import { ArrowUp, Captions, ChevronDown, RotateCcw, Timer } from 'lucide-react'
import type { Draft } from './brief'
import { shareCopy } from './worldText'
import { copy, type Locale } from './globalCopy'
import {
  trials,
  trialDraft,
  captionRepeat,
  cycleEstimate,
  initialCycle,
  type TrialKind,
} from './trialExamples'

export function GlobalTrials({ lang, onUse }: { lang: Locale; onUse: (draft: Draft) => void }) {
  const c = copy[lang]
  const t = trials[lang]
  const [kind, select] = useState<TrialKind>()
  const [line, setLine] = useState<string>()
  const [times, change] = useState(initialCycle)
  const panel = useRef<HTMLDivElement>(null)
  const source = line ?? t.sample
  const repeat = captionRepeat(source)
  const estimate = cycleEstimate(times)
  const delta = estimate?.secondsSaved ?? 0
  const mins = Math.abs(delta) >= 60
  const duration = new Intl.NumberFormat(lang, {
    style: 'unit',
    unit: mins ? 'minute' : 'second',
    maximumFractionDigits: mins ? 2 : 3,
  }).format(Math.abs(delta) / (mins ? 60 : 1))
  const draft = kind && trialDraft(kind, lang, times)

  function toggle(next: TrialKind) {
    if (kind === next) return select(undefined)
    select(next)
    requestAnimationFrame(() => panel.current?.scrollIntoView({ block: 'nearest' }))
  }

  return (
    <section className="world-demo" id="try">
      <h2>{c.examples}</h2>
      <div className="world-trial-options">
        {(['captions', 'cycle'] as const).map((key) => (
          <button
            key={key}
            type="button"
            aria-expanded={kind === key}
            aria-controls="world-trial"
            onClick={() => toggle(key)}
          >
            {key === 'captions' ? <Captions aria-hidden /> : <Timer aria-hidden />}
            <strong>{key === 'captions' ? c.subtitle : c.robot}</strong>
            <span>{key === 'captions' ? c.subtitleText : c.robotText}</span>
            <ChevronDown aria-hidden />
          </button>
        ))}
      </div>
      <div id="world-trial" className="world-trial" ref={panel} hidden={!kind}>
        {kind === 'captions' && (
          <>
            <label>
              {t.captionLabel}
              <input
                dir="auto"
                maxLength={250}
                value={source}
                onChange={(e) => setLine(e.target.value)}
              />
            </label>
            <div className="world-estimate" role="status">
              {repeat ? (
                <>
                  {t.repeat} <strong dir="auto">{repeat.word}</strong>
                  <button type="button" onClick={() => setLine(repeat.suggestion)}>
                    {t.remove}
                  </button>
                </>
              ) : source.trim() ? (
                t.ok
              ) : (
                t.captionLabel
              )}
            </div>
          </>
        )}
        {kind === 'cycle' && (
          <>
            <div className="world-timings">
              {(['before', 'after', 'count'] as const).map((key) => (
                <label key={key}>
                  {t[key]}
                  <input
                    inputMode={key === 'count' ? 'numeric' : 'decimal'}
                    autoComplete="off"
                    maxLength={12}
                    value={times[key]}
                    onChange={(e) => change({ ...times, [key]: e.target.value })}
                  />
                </label>
              ))}
            </div>
            <div className="world-estimate" role="status">
              {!estimate ? (
                t.invalid
              ) : delta === 0 ? (
                t.same
              ) : (
                <>
                  {delta > 0 ? t.saved : t.added} <strong>{duration}</strong>
                </>
              )}
            </div>
            <p>{t.caveat}</p>
          </>
        )}
        <div className="world-filters">
          <button type="button" disabled={!draft} onClick={() => draft && onUse(draft)}>
            <ArrowUp size={16} aria-hidden />
            {t.start}
          </button>
          <button
            type="button"
            onClick={() => (kind === 'captions' ? setLine(undefined) : change(initialCycle))}
          >
            <RotateCcw size={15} aria-hidden />
            {t.reset}
          </button>
        </div>
      </div>
      <p>{shareCopy[lang].language}</p>
    </section>
  )
}
