import { useRef, useState } from 'react'
import { ArrowDown, ArrowUp, Captions, ChevronDown, RotateCcw, Store, Timer } from 'lucide-react'
import { labels, type Draft } from './brief'
import type { Role } from './planner'
import { ExampleLink } from './ExampleLink'
import {
  contributions,
  examples,
  exampleTitle,
  idea,
  invitations,
  type Example,
} from './trialLinks'
import { shareCopy } from './worldText'
import { copy, type Locale } from './globalCopy'
import { trials, trialDraft, captionRepeat, cycleEstimate, initialCycle } from './trialExamples'

export function GlobalTrials({
  lang,
  onUse,
  featured,
}: {
  lang: Locale
  onUse: (draft: Draft, role?: Role) => void
  featured?: Example
}) {
  const c = copy[lang]
  const t = trials[lang]
  const [open, select] = useState<Example>()
  const kind = featured ?? open
  const [supply, choose] = useState<(typeof contributions)[number]>('site')
  const v = invitations[lang]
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
  const draft = kind === 'resource' ? idea(lang, supply) : kind && trialDraft(kind, lang, times)

  function toggle(next: Example) {
    if (kind === next) return select(undefined)
    select(next)
    requestAnimationFrame(() => panel.current?.scrollIntoView({ block: 'nearest' }))
  }

  return (
    <section className="world-demo" id="try">
      {!featured && (
        <>
          <h2>{c.examples}</h2>
          <div className="world-trial-options">
            {examples.map((key) => (
              <button
                key={key}
                type="button"
                aria-expanded={kind === key}
                aria-controls="world-trial"
                onClick={() => toggle(key)}
              >
                {key === 'captions' ? (
                  <Captions aria-hidden />
                ) : key === 'cycle' ? (
                  <Timer aria-hidden />
                ) : (
                  <Store aria-hidden />
                )}
                <strong>{exampleTitle(lang, key)}</strong>
                <span>
                  {key === 'captions' ? c.subtitleText : key === 'cycle' ? c.robotText : v.resource}
                </span>
                <ChevronDown aria-hidden />
              </button>
            ))}
          </div>
        </>
      )}
      <div id="world-trial" className="world-trial" ref={panel} hidden={!kind}>
        {kind === 'resource' && draft && (
          <>
            <fieldset className="world-resources">
              <legend>{v.pick}</legend>
              <div>
                {contributions.map((k) => (
                  <label key={k}>
                    <input
                      type="radio"
                      name="contribution"
                      value={k}
                      checked={supply === k}
                      onChange={() => choose(k)}
                    />
                    {v[k][0]}
                  </label>
                ))}
              </div>
            </fieldset>
            <section className="world-plan" aria-live="polite" aria-atomic="true">
              <h3>{draft.title}</h3>
              <dl>
                {(['offer', 'need', 'trial'] as const).map((k) => (
                  <div key={k}>
                    <dt>{labels[lang][k]}</dt>
                    <dd>{draft[k]}</dd>
                  </div>
                ))}
              </dl>
            </section>
          </>
        )}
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
          <button
            type="button"
            disabled={!draft}
            onClick={() => draft && onUse(draft, kind === 'resource' ? 'broker' : 'buyer')}
          >
            {featured ? <ArrowDown size={16} aria-hidden /> : <ArrowUp size={16} aria-hidden />}
            {t.start}
          </button>
          {kind !== 'resource' && (
            <button
              type="button"
              onClick={() => (kind === 'captions' ? setLine(undefined) : change(initialCycle))}
            >
              <RotateCcw size={15} aria-hidden />
              {t.reset}
            </button>
          )}
        </div>
        {kind && <ExampleLink lang={lang} kind={kind} />}
      </div>
      {!featured && <p>{shareCopy[lang].language}</p>}
    </section>
  )
}
