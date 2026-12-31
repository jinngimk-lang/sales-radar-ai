import { useEffect, useState, useRef } from 'react'
import type { CrewState, Project } from './Projects'
import { gallery, type Listing } from './publishing'
import { preferredApplication } from './openRoles'
import { AgentLink } from './AgentLink'
import { read } from './client'
import { type Locale, copy } from './globalCopy'
import { shareCopy } from './worldText'
import { teamCopy } from './worldTeamCopy'
import { WorldDialog, WorldSummary } from './WorldReview'

export function WorldCard({
  lang,
  worker,
  id,
  close,
}: {
  lang: Locale
  worker: string
  id: string
  close: (changed: boolean) => void
}) {
  const [post, set] = useState<Listing>()
  const [team, progress] = useState<CrewState>()
  const [loading, load] = useState(true)
  const [error, warn] = useState(false)
  const [busy, wait] = useState(false)
  const [retry, refresh] = useState(0)
  const changed = useRef(false)
  const url = new URL('/api/trade/feed?id=' + id, location.origin).href
  const t = teamCopy[lang]
  const p = team?.project || post?.project
  useEffect(() => {
    let live = true
    load(true)
    warn(false)
    async function get() {
      try {
        const res = await fetch(url, { credentials: 'omit', signal: AbortSignal.timeout(18000) })
        if (!res.ok) throw Error()
        const { items } = (await res.json()) as { items: Listing[] }
        if (!live) return
        const item = items.find((x) => x.id === id && !x.privateInvite && !x.archived)
        set(item)
        if (item?.project && read('publisher', '')) {
          const next = await gallery<CrewState>('project', { id, command: 'read' })
          if (live) progress(next)
        }
      } catch {
        if (live) warn(true)
      } finally {
        if (live) load(false)
      }
    }
    void get()
    return () => {
      live = false
    }
  }, [id, retry, url])
  async function act(command: string, data: Record<string, unknown> = {}) {
    if (busy || !p) return false
    if (['decline', 'admit', 'withdraw'].includes(command) && !confirm(t.confirm)) return false
    if (command === 'agree' && !confirm(t.confirmTerms)) return false
    wait(true)
    warn(false)
    try {
      const next = await gallery<CrewState>('project', { id, command, version: p.version, ...data })
      progress(next)
      if (command !== 'read') changed.current = true
      return true
    } catch {
      warn(true)
      return false
    } finally {
      wait(false)
    }
  }
  return (
    <WorldDialog lang={lang} title={t.details} close={() => close(changed.current)} busy={busy}>
      {loading ? (
        <p role="status">{copy[lang].busy}</p>
      ) : post ? (
        <>
          {post.slots.length > 0 && (
            <img
              alt={post.product}
              className="world-photo"
              src={'/api/trade/photo?id=' + post.id + '&slot=' + post.slots[0]}
            />
          )}
          {post.hasVideo && (
            <video
              className="world-photo"
              controls
              preload="none"
              src={'/api/trade/photo?id=' + post.id + '&slot=demo'}
            />
          )}
          <AgentLink lang={lang} url={url} />
          <WorldSummary item={post} lang={lang} project={p} />
          {p && (
            <WorldTeam
              lang={lang}
              worker={worker}
              team={team}
              project={p}
              act={act}
              busy={busy}
              error={error}
            />
          )}
          <a className="world-more" href={'/app/home?card=' + id} target="_blank" rel="noopener">
            {t.extra} ↗
          </a>
        </>
      ) : error ? (
        <div className="world-filters">
          <p role="alert">{copy[lang].error}</p>
          <button type="button" onClick={() => refresh(retry + 1)}>
            {copy[lang].retry}
          </button>
        </div>
      ) : (
        <p role="status">{t.unavailable}</p>
      )}
    </WorldDialog>
  )
}

function WorldTeam({
  lang,
  worker,
  team,
  project: p,
  busy,
  error,
  act,
}: {
  lang: Locale
  worker: string
  team?: CrewState
  project: Project
  busy: boolean
  error: boolean
  act: (command: string, data?: Record<string, unknown>) => Promise<boolean>
}) {
  const t = teamCopy[lang]
  const w = shareCopy[lang]
  const available = p.seats.map((s, i) => ({ ...s, i })).filter((s) => s.i && !s.taken)
  const preference = preferredApplication(p, worker)
  const applications = team?.applications ?? []
  const me = team?.captain ? 0 : applications.find((a) => a.accepted)?.slot
  const canApply =
    !team?.joined && !applications.length && available.length > 0 && !p.locked && !team?.direct
  return (
    <section className="world-team" aria-label={t.team}>
      <h3>{t.team}</h3>
      <div className="world-filters">
        <strong role="status">
          {p.locked ? t.locked : available.length ? t.roles + ' · ' + available.length : t.full} ·{' '}
          {t.version} {p.version}
        </strong>
        <button type="button" disabled={busy} onClick={() => act('read')}>
          {t.refresh}
        </button>
      </div>
      {error && (
        <p role="alert" className="world-alert">
          {t.error}
        </p>
      )}
      {busy && <p role="status">{copy[lang].busy}</p>}
      {canApply && (
        <form
          className="world-entry"
          onSubmit={async (e) => {
            e.preventDefault()
            const form = new FormData(e.currentTarget)
            await act('apply', {
              slot: Number(form.get('slot')),
              worker: form.get('worker'),
              name: form.get('name'),
              resume: form.get('resume'),
              proposal: form.get('proposal'),
            })
          }}
        >
          <h4>{t.application}</h4>
          <fieldset disabled={busy}>
            <label>
              {t.slot}
              <select name="slot" required defaultValue={preference.slot}>
                {available.map((s) => (
                  <option key={s.i} value={s.i}>
                    {s.job} · {s.share}%
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t.mode}
              <select name="worker" defaultValue={preference.mode}>
                {(['human', 'agent', 'hybrid'] as const).map((x) => (
                  <option key={x} value={x}>
                    {t[x]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t.name}
              <input name="name" maxLength={40} required />
            </label>
            <label>
              {t.skills}
              <textarea name="resume" maxLength={800} rows={3} required />
            </label>
            <label>
              {t.proposal}
              <textarea name="proposal" maxLength={320} rows={2} required />
            </label>
            <p>{t.private}</p>
            <button type="submit">{t.send}</button>
          </fieldset>
        </form>
      )}
      {applications.map((app) => {
        const seat = p.seats[app.slot]
        const status = app.accepted ? t.joined : seat.taken ? t.backup : t.pending
        return (
          <div className="world-application" key={app.id}>
            <b>
              {app.name} · {seat.job} · {t[app.worker || 'human']}
            </b>
            <strong role="status">{status}</strong>
            <p dir="auto">{app.resume}</p>
            <p dir="auto">{app.proposal}</p>
            {!p.locked && (
              <div className="world-filters">
                {team?.captain ? (
                  !app.accepted && (
                    <>
                      <button
                        type="button"
                        disabled={busy || seat.taken}
                        onClick={() => act('admit', { application: app.id })}
                      >
                        {t.admit}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => act('decline', { application: app.id })}
                      >
                        {t.decline}
                      </button>
                    </>
                  )
                ) : (
                  <button type="button" disabled={busy} onClick={() => act('withdraw')}>
                    {app.accepted ? t.leave : t.withdraw}
                  </button>
                )}
              </div>
            )}
          </div>
        )
      })}
      {team?.joined && (
        <>
          {!available.length && !p.locked && (
            <div className="world-filters">
              <p role="status">
                {t.agreed} {team.agreed.length} / {p.seats.length}
              </p>
              {me !== undefined && !team.agreed.includes(me) && (
                <button
                  type="button"
                  className="world-primary"
                  disabled={busy}
                  onClick={() => act('agree')}
                >
                  {t.agree}
                </button>
              )}
            </div>
          )}
          <h3>{t.discussion}</h3>
          <p>{t.log}</p>
          <div role="log" className="world-log">
            {team.log.map((entry, i) => (
              <div key={i}>
                <b>
                  {entry.name} · {t.version} {entry.version}
                </b>
                <p dir="auto">{entry.text}</p>
              </div>
            ))}
          </div>
          <form
            className="world-entry"
            onSubmit={async (e) => {
              e.preventDefault()
              const form = e.currentTarget
              if (await act('say', { text: new FormData(form).get('text') })) form.reset()
            }}
          >
            <label>
              {t.message}
              <textarea name="text" rows={2} required maxLength={600} disabled={busy} />
            </label>
            <button type="submit" disabled={busy}>
              {t.post}
            </button>
          </form>
        </>
      )}
      <small>{w.language}</small>
    </section>
  )
}
