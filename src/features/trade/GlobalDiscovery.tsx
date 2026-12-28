import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ArrowUpRight, Bot, Captions, Globe2, Search, Timer, Video } from 'lucide-react'
import { copy, locale } from './globalCopy'
import type { Listing } from './publishing'
import { GlobalBrief } from './GlobalBrief'
import './global.css'

type Feed = {
  items: Listing[]
  more: boolean
  emptyReason?: 'no_public_posts' | 'no_match' | 'end_of_results'
}
const roles = ['buyer', 'seller', 'broker'] as const
const kinds = ['team', 'wish'] as const

export function GlobalDiscovery() {
  const [params, setParams] = useSearchParams()
  const lang = locale(params.get('lang') || navigator.language)
  const t = copy[lang]
  const q = (params.get('q') || '').trim().slice(0, 100)
  const role = roles.find((x) => x === params.get('role')) || ''
  const kind = kinds.find((x) => x === params.get('kind')) || ''
  const video = params.get('video') === 'true'
  const rawPage = Number(params.get('page'))
  const page = Number.isInteger(rawPage) && rawPage > 0 && rawPage <= 10000 ? rawPage : 0
  const query = new URLSearchParams()
  if (q) query.set('q', q)
  if (role) query.set('role', role)
  if (kind) query.set('kind', kind)
  if (video) query.set('video', 'true')
  if (page) query.set('page', String(page))
  const url = '/api/trade/feed' + (query.size ? '?' + query : '')
  const [data, setData] = useState<{ url: string; feed?: Feed }>()
  const [attempt, refresh] = useState(0)
  const [clipboard, message] = useState<{ url: string; ok: boolean }>()
  const [draft, edit] = useState(q)
  const feed = data?.url === url ? data.feed : undefined
  const busy = data?.url !== url
  function change(key: string, value: string) {
    const next = new URLSearchParams(query)
    next.set('lang', lang)
    if (key !== 'lang') next.delete('page')
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next)
  }
  useEffect(() => {
    edit(q)
  }, [q])
  useEffect(() => {
    const title = document.title
    const htmlLang = document.documentElement.lang
    document.title = 'TAKO — ' + t.explore
    document.documentElement.lang = lang
    return () => {
      document.title = title
      document.documentElement.lang = htmlLang
    }
  }, [lang, t])
  useEffect(() => {
    const controller = new AbortController()
    const timeout = window.setTimeout(() => controller.abort(), 18000)
    let active = true
    message(undefined)
    setData(undefined)
    fetch(url, { signal: controller.signal, credentials: 'omit' })
      .then((response) => {
        if (!response.ok) throw Error()
        return response.json() as Promise<Feed>
      })
      .then((feed) => {
        if (!Array.isArray(feed.items)) throw Error()
        if (active) setData({ url, feed })
      })
      .catch(() => {
        if (active) setData({ url })
      })
      .finally(() => clearTimeout(timeout))
    return () => {
      active = false
      clearTimeout(timeout)
      controller.abort()
    }
  }, [url, attempt])
  const absolute = new URL(url, location.origin).href
  return (
    <main className="tako-world" lang={lang}>
      <header>
        <a href="/app/home?lang=zh" aria-label={t.full}>
          <img src="/tako.png" alt="" />
          <img src="/tako-wordmark.svg" alt="TAKO" />
        </a>
        <label>
          <Globe2 size={18} />
          <select aria-label={t.lang} value={lang} onChange={(e) => change('lang', e.target.value)}>
            {Object.entries(copy).map(([key, v]) => (
              <option key={key} value={key} lang={key}>
                {v.language}
              </option>
            ))}
          </select>
        </label>
      </header>
      <section className="world-intro">
        <h1>{t.title}</h1>
        <p>{t.summary}</p>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            change('q', draft.trim())
          }}
        >
          <Search aria-hidden="true" />
          <input
            type="search"
            maxLength={100}
            value={draft}
            aria-label={t.label}
            placeholder={t.placeholder}
            onChange={(e) => edit(e.target.value)}
          />
          <button>{t.search}</button>
        </form>
        <div className="world-filters">
          <select aria-label={t.all} value={role} onChange={(e) => change('role', e.target.value)}>
            <option value="">{t.all}</option>
            {roles.map((key) => (
              <option key={key} value={key}>
                {t[key]}
              </option>
            ))}
          </select>
          <select aria-label={t.any} value={kind} onChange={(e) => change('kind', e.target.value)}>
            <option value="">{t.any}</option>
            {kinds.map((key) => (
              <option key={key} value={key}>
                {t[key]}
              </option>
            ))}
          </select>
          <button
            type="button"
            aria-pressed={video}
            onClick={() => change('video', video ? '' : 'true')}
          >
            <Video size={17} />
            {t.video}
          </button>
          {!!query.size && (
            <button
              type="button"
              onClick={() => {
                edit('')
                setParams({ lang })
              }}
            >
              {t.reset}
            </button>
          )}
        </div>
      </section>
      <section>
        <div className="world-listhead">
          <h2>{t.results}</h2>
          <button
            type="button"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(absolute)
                message({ url, ok: true })
              } catch {
                message({ url, ok: false })
              }
            }}
          >
            <Bot size={18} />
            {clipboard?.url === url && clipboard.ok ? t.copied : t.copy}
          </button>
        </div>
        {clipboard?.url === url && !clipboard.ok && (
          <input
            className="world-url"
            readOnly
            aria-label={t.fallback}
            value={absolute}
            onFocus={(e) => e.target.select()}
          />
        )}
        <div aria-live="polite" aria-busy={busy}>
          {busy ? (
            <p>{t.busy}</p>
          ) : !feed ? (
            <p>
              {t.error} <button onClick={() => refresh((a) => a + 1)}>{t.retry}</button>
            </p>
          ) : !feed.items.length ? (
            <p className="world-empty">
              {feed.emptyReason === 'no_public_posts' ? t.empty : t.noMatch}
            </p>
          ) : (
            <div className="world-list">
              {feed.items.map((item) => (
                <a key={item.id} href={'/app/home?card=' + encodeURIComponent(item.id)}>
                  <small>
                    {t[item.role]}
                    {item.project && ' / ' + t[item.project.kind]}
                    {item.hasVideo && ' / ' + t.film}
                  </small>
                  <h3 dir="auto">{item.title}</h3>
                  <p dir="auto">{item.resource || item.description || item.product}</p>
                  <span dir="auto">{item.byline}</span>
                  <ArrowUpRight size={18} />
                </a>
              ))}
            </div>
          )}
        </div>
        {(page > 0 || feed?.more) && (
          <nav>
            <button
              disabled={!page}
              onClick={() => change('page', page > 1 ? String(page - 1) : '')}
            >
              {t.prev}
            </button>
            <span>
              {t.page} {page + 1}
              {lang === 'zh' ? ' 页' : ''}
            </span>
            <button
              disabled={!feed?.more || page >= 10000}
              onClick={() => change('page', String(page + 1))}
            >
              {t.next}
            </button>
          </nav>
        )}
      </section>
      <GlobalBrief
        lang={lang}
        feed={absolute}
        done={() => {
          edit('')
          setParams({ lang })
          refresh((a) => a + 1)
        }}
      />
      <section className="world-demo">
        <h2>{t.examples}</h2>
        <div>
          <a href="/app/home?card=captions">
            <Captions />
            <strong>{t.subtitle}</strong>
            <span>{t.subtitleText}</span>
            <ArrowUpRight />
          </a>
          <a href="/app/home?card=cycle">
            <Timer />
            <strong>{t.robot}</strong>
            <span>{t.robotText}</span>
            <ArrowUpRight />
          </a>
        </div>
        <p>{t.note}</p>
      </section>
      <footer>
        <a href="/app/home?lang=zh">{t.full}</a>
        <a href="/tako-agent.json">{t.guide} ↗</a>
      </footer>
    </main>
  )
}
