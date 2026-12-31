import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ArrowUpRight, Globe2, Search, Video } from 'lucide-react'
import { copy, locale } from './globalCopy'
import { gallery, type Listing } from './publishing'
import { shareCopy } from './worldText'
import { AgentLink } from './AgentLink'
import { matchingRoles } from './worldProject'
import { teamCopy } from './worldTeamCopy'
import { labels } from './brief'
import { globalCard, safeCard, openings } from './worldProject'
import { WorldCard } from './WorldCard'
import { read } from './client'
import { GlobalBrief } from './GlobalBrief'
import './global.css'
import './world-panel.css'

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
  const w = shareCopy[lang]
  const u = teamCopy[lang]
  const card = safeCard(params.get('card'))
  const scope = params.get('scope')
  const personal = scope === 'own' || scope === 'join' ? scope : ''
  const identified = !!read('publisher', '')
  function view(id: string) {
    const next = new URLSearchParams(params)
    next.set('lang', lang)
    if (id) next.set('card', id)
    else next.delete('card')
    setParams(next, { replace: true, preventScrollReset: true })
  }
  const q = (params.get('q') || '').trim().slice(0, 100)
  const role = roles.find((x) => x === params.get('role')) || ''
  const kind = kinds.find((x) => x === params.get('kind')) || ''
  const worker = openings.find((m) => m === params.get('worker')) || ''
  const video = params.get('video') === 'true'
  const rawPage = Number(params.get('page'))
  const page = Number.isInteger(rawPage) && rawPage > 0 && rawPage <= 10000 ? rawPage : 0
  const query = new URLSearchParams()
  if (q) query.set('q', q)
  if (role) query.set('role', role)
  if (kind) query.set('kind', kind)
  if (worker) query.set('worker', worker)
  if (video) query.set('video', 'true')
  if (page) query.set('page', String(page))
  const url = '/api/trade/feed' + (query.size ? '?' + query : '')
  const source = personal ? personal + '|' + url : url
  const [data, setData] = useState<{ url: string; feed?: Feed }>()
  const [attempt, refresh] = useState(0)
  const [posted, success] = useState('')
  const [draft, edit] = useState(q)
  const feed = data?.url === source ? data.feed : undefined
  const busy = data?.url !== source
  function change(key: string, value: string) {
    const next = new URLSearchParams(key === 'scope' ? '' : query)
    next.set('lang', lang)
    if (personal && key !== 'scope') next.set('scope', personal)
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
    setData(undefined)
    const request = personal
      ? identified
        ? gallery<Feed>('list', {
            page,
            query: q,
            projects: true,
            role,
            kind,
            worker,
            video: video || undefined,
            mine: personal === 'own',
            participating: personal === 'join',
          })
        : Promise.resolve({ items: [], more: false } as Feed)
      : fetch(url, { signal: controller.signal, credentials: 'omit' }).then((response) => {
          if (!response.ok) throw Error()
          return response.json() as Promise<Feed>
        })
    request
      .then((feed) => {
        if (!Array.isArray(feed.items)) throw Error()
        if (active) setData({ url: source, feed })
      })
      .catch(() => {
        if (active) setData({ url: source })
      })
      .finally(() => clearTimeout(timeout))
    return () => {
      active = false
      clearTimeout(timeout)
      controller.abort()
    }
  }, [source, url, attempt, personal, identified, page, q, role, kind, worker, video])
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
          <select
            aria-label={u.allModes}
            value={worker}
            onChange={(e) => change('worker', e.target.value)}
          >
            <option value="">{u.allModes}</option>
            {openings.map((m) => (
              <option key={m} value={m}>
                {m === 'any' ? u.any : u.roles + ' · ' + (m === 'human' ? u.person : u[m])}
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
                setParams(personal ? { lang, scope: personal } : { lang })
              }}
            >
              {t.reset}
            </button>
          )}
        </div>
        <div className="world-shortcuts">
          <button
            type="button"
            onClick={() => {
              const brief = document.querySelector<HTMLDetailsElement>('#start-project')
              if (!brief) return
              brief.open = true
              brief.scrollIntoView({ block: 'start' })
              brief.querySelector('select')?.focus({ preventScroll: true })
            }}
          >
            {labels[lang].action} ↓
          </button>
          <a href="#try">{u.tryIt} ↓</a>
        </div>
      </section>
      {posted && (
        <p className="world-receipt" role="status">
          {shareCopy[lang].sent} · <a href={globalCard(lang, posted)}>{shareCopy[lang].view} ↗</a>
        </p>
      )}
      <section>
        {(identified || personal) && (
          <div className="world-filters world-scopes" role="group" aria-label={t.results}>
            {(['', 'own', 'join'] as const).map((key) => (
              <button
                key={key}
                type="button"
                aria-pressed={personal === key}
                onClick={() => change('scope', key)}
              >
                {key ? w[key] : w.all}
              </button>
            ))}
          </div>
        )}
        <div className="world-listhead">
          <h2>{personal ? w[personal] : t.results}</h2>
          {!personal && <AgentLink key={absolute} url={absolute} lang={lang} />}
        </div>
        <div aria-live="polite" aria-busy={busy}>
          {busy ? (
            <p>{t.busy}</p>
          ) : !feed ? (
            <p>
              {t.error} <button onClick={() => refresh((a) => a + 1)}>{t.retry}</button>
            </p>
          ) : !feed.items.length ? (
            <p className="world-empty">
              {personal && !query.size
                ? w.noMine
                : feed.emptyReason === 'no_public_posts'
                  ? t.empty
                  : t.noMatch}
            </p>
          ) : (
            <div className="world-list">
              {feed.items.map((item) => (
                <a
                  key={item.id}
                  href={
                    item.privateInvite || item.archived
                      ? '/app/home?card=' + item.id
                      : globalCard(lang, item.id)
                  }
                  onClick={(e) => {
                    if (
                      item.privateInvite ||
                      item.archived ||
                      e.ctrlKey ||
                      e.metaKey ||
                      e.shiftKey ||
                      e.altKey
                    )
                      return
                    e.preventDefault()
                    view(item.id)
                  }}
                >
                  <small>
                    {t[item.role]}
                    {item.project && ' / ' + t[item.project.kind]}
                    {item.hasVideo && ' / ' + t.film}
                    {item.automated && ' / Agent'}
                    {(item.privateInvite || item.archived) && ' / 中文'}
                  </small>
                  <h3 dir="auto">{item.title}</h3>
                  {item.project && <Vacancy item={item} lang={lang} worker={worker} />}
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
        feed={personal ? new URL('/api/trade/feed', location.origin).href : absolute}
        suggest={!personal && !query.size && !!feed && feed.items.length === 0}
        search={personal ? '' : q}
        done={(id) => {
          success(id || '')
          window.scrollTo(0, 0)
          edit('')
          setParams({ lang })
          refresh((a) => a + 1)
        }}
      />
      {card && (
        <WorldCard
          key={card}
          worker={worker}
          id={card}
          lang={lang}
          close={(changed) => {
            view('')
            if (changed) refresh((x) => x + 1)
          }}
        />
      )}
      <footer>
        <a href="/app/home?lang=zh">{t.full}</a>
        <a href="/tako-agent.json" target="_blank" rel="noopener">
          {t.guide} ↗
        </a>
      </footer>
    </main>
  )
}

function Vacancy({
  item,
  lang,
  worker,
}: {
  item: Listing
  lang: keyof typeof copy
  worker: string
}) {
  const p = item.project!
  const t = teamCopy[lang]
  const open = matchingRoles(p, worker)
  return (
    <strong className="world-vacancy">
      {p.locked ? (
        t.locked
      ) : open.length ? (
        <>
          {t.roles} · {open.length}
          <small dir="auto">{open.map((s) => s.job + ' ' + s.share + '%').join(' / ')}</small>
        </>
      ) : (
        t.full
      )}
    </strong>
  )
}
