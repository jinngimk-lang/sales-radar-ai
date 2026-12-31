import { useEffect } from 'react'
import { ArrowUpRight, Globe2 } from 'lucide-react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { GlobalBrief } from './GlobalBrief'
import { copy } from './globalCopy'
import { examplePath, exampleRoute, exampleTitle, examples, invitations } from './trialLinks'
import { globalCard, safeCard } from './worldProject'
import './global.css'
import './world-panel.css'
import './trialPage.css'

export function TrialPage() {
  const { language, file } = useParams()
  const route = exampleRoute(language, file)
  const navigate = useNavigate()
  const lang = route?.lang || 'en'
  const kind = route?.kind || 'captions'
  const t = copy[lang]
  const title = exampleTitle(lang, kind)
  const back = '/app/global?lang=' + lang
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [kind])
  useEffect(() => {
    const previousLang = document.documentElement.lang
    const previousTitle = document.title
    document.documentElement.lang = lang
    document.title = title + ' · TAKO'
    // Keep the browser preview in sync when a visitor switches languages without reloading.
    const url = new URL(examplePath(lang, kind), location.origin).href
    const changes = [
      ['meta[property="og:title"]', 'content', document.title],
      ['meta[property="og:description"]', 'content', invitations[lang][kind]],
      ['meta[name="description"]', 'content', invitations[lang][kind]],
      ['meta[property="og:url"]', 'content', url],
      ['link[rel="canonical"]', 'href', url],
      ...Object.keys(copy).map((code) => [
        'link[hreflang="' + code + '"]',
        'href',
        new URL(examplePath(code as keyof typeof copy, kind), location.origin).href,
      ]),
    ].map(([selector, attr, value]) => {
      const element = document.head.querySelector(selector)
      const old = element?.getAttribute(attr)
      element?.setAttribute(attr, value)
      return () => {
        if (old != null) element?.setAttribute(attr, old)
      }
    })
    return () => {
      changes.forEach((restore) => restore())
      document.documentElement.lang = previousLang
      document.title = previousTitle
    }
  }, [lang, title, kind])
  if (!route) return <Navigate to="/app/global" replace />
  return (
    <main className={'tako-world world-landing ' + kind} lang={lang}>
      <header>
        <a href={back} aria-label={t.explore}>
          <img src="/tako.png" alt="" />
          <img src="/tako-wordmark.svg" alt="TAKO" />
        </a>
        <label>
          <Globe2 size={18} aria-hidden />
          <select
            aria-label={t.lang}
            value={lang}
            onChange={(e) => {
              const next = exampleRoute(e.target.value, file)
              if (next) navigate(examplePath(next.lang, kind))
            }}
          >
            {Object.entries(copy).map(([key, v]) => (
              <option key={key} value={key} lang={key}>
                {v.language}
              </option>
            ))}
          </select>
        </label>
      </header>
      <section className="world-landing-intro">
        <h1>{title}</h1>
        <p>{invitations[lang][kind]}</p>
      </section>
      <GlobalBrief
        lang={lang}
        featured={kind}
        feed={new URL('/api/trade/feed', location.origin).href}
        search=""
        done={(id) => {
          window.scrollTo(0, 0)
          navigate(id && safeCard(id) ? globalCard(lang, id) : back, { replace: true })
        }}
      />
      <nav aria-label={t.examples}>
        {examples
          .filter((k) => k !== kind)
          .map((k) => (
            <Link key={k} to={examplePath(lang, k)}>
              {exampleTitle(lang, k)} <ArrowUpRight size={16} aria-hidden />
            </Link>
          ))}
      </nav>
      <footer>
        <a href={back}>{t.explore} ↗</a>
        <a href="/tako-agent.json">{t.guide} ↗</a>
      </footer>
    </main>
  )
}
