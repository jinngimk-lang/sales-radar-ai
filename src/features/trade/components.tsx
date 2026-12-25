import { useEffect, useRef, useState, ReactNode } from 'react'
import {
  Bookmark,
  Building2,
  Check,
  Copy,
  Facebook,
  Globe2,
  Instagram,
  Linkedin,
  MessagesSquare,
  X,
  Youtube,
} from 'lucide-react'
import { type Account, type Plan, sides, draft } from './planner'

export async function api<T>(path: string, body: unknown, signal?: AbortSignal): Promise<T> {
  const res = await fetch('/api/trade/' + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: signal || AbortSignal.timeout(24000),
  })
  const data = await res.json()
  if (!res.ok) throw new Error(data.error || '服务暂不可用')
  return data
}
export function read<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem('sr:' + key) || 'null') ?? fallback
  } catch {
    return fallback
  }
}
export function write(key: string, data: unknown) {
  try {
    localStorage.setItem('sr:' + key, JSON.stringify(data))
    return true
  } catch {
    return false
  }
}
export function Dialog({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog
      className="trade-modal"
      aria-label={title}
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div>
        <header>
          <b>{title}</b>
          <button type="button" aria-label="关闭" onClick={close}>
            <X size={20} />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  )
}
export function CopyButton({
  value,
  label = '复制',
  en = false,
}: {
  value: string
  label?: string
  en?: boolean
}) {
  const [status, set] = useState('')
  const [manual, showManual] = useState(false)
  return (
    <>
      <button
        type="button"
        className="tr-btn"
        disabled={!value}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value)
            set(en ? 'Copied' : '已复制')
          } catch {
            showManual(true)
          }
          setTimeout(() => set(''), 2000)
        }}
      >
        {status === '已复制' || status === 'Copied' ? <Check /> : <Copy />}
        {status || label}
      </button>
      {manual && (
        <Dialog title={en ? 'Copy manually' : '请手动复制'} close={() => showManual(false)}>
          <textarea
            aria-label={label}
            readOnly
            rows={4}
            value={value}
            onFocus={(e) => e.currentTarget.select()}
            autoFocus
          />
        </Dialog>
      )}
    </>
  )
}
export function Profile({
  label,
  url,
  full = false,
}: {
  label: string
  url: string
  full?: boolean
}) {
  const I =
    (
      { LinkedIn: Linkedin, Facebook, Instagram, YouTube: Youtube } as Record<string, typeof Globe2>
    )[label] || Globe2
  return (
    <a
      className={'profile ' + (full ? 'full' : '')}
      title={label + ' · ' + url}
      aria-label={label}
      target="_blank"
      href={url}
      rel="noreferrer"
    >
      <i data-platform={label}>
        {label === 'TikTok' ? '♪' : label === 'X' ? '𝕏' : <I size={15} strokeWidth={2.25} />}
      </i>
      {full && <>{label}</>}
    </a>
  )
}
function Mark({ a }: { a: Account }) {
  const [broken, set] = useState(false)
  return (
    <div className="mark">
      {a.image && !broken ? (
        <img src={a.image} alt="" onError={() => set(true)} />
      ) : a.provider === 'TED' ? (
        <Building2 />
      ) : (
        <Globe2 />
      )}
    </div>
  )
}
export const identity = (a: Account) => JSON.stringify([a.name, a.url])
type CardProps = { a: Account; saved: boolean; toggle: () => void }
function AccountHeading({ a, saved, toggle }: { a: Account; saved: boolean; toggle: () => void }) {
  return (
    <div className="account-head">
      <Mark a={a} />
      <div>
        <h3 title={a.name}>{a.name}</h3>
        <p>
          {a.country && (
            <>
              {a.country}
              <em>·</em>
            </>
          )}
          {a.sector}
        </p>
      </div>
      <button
        className={'save ' + (saved ? 'on' : '')}
        aria-label={saved ? '取消收藏' : '收藏 ' + a.name}
        title={saved ? '取消收藏' : '收藏'}
        onClick={toggle}
      >
        <Bookmark size={19} fill={saved ? 'currentColor' : 'none'} />
      </button>
    </div>
  )
}
export function AccountCard({
  a,
  saved,
  toggle,
  open,
  context,
}: { open: () => void; context?: string } & CardProps) {
  return (
    <article
      className="result"
      onClick={(e) => {
        if (!(e.target as Element).closest('button,a')) open()
      }}
    >
      {context && <div className="context">{context}</div>}
      <AccountHeading {...{ a, saved, toggle }} />
      <p className="abstract">{a.summary}</p>
      {a.deadline && (
        <div className="due">
          最早截止 {a.deadline} ·{' '}
          {a.deadline < new Date().toISOString().slice(0, 10) ? '已过期' : '请核实时区'}
        </div>
      )}
      <div className="card-bottom">
        <div>
          {a.provider === '企业官网' && <Profile url={a.url} label="官网" />}
          {a.profiles.map((p) => (
            <Profile key={p.url} {...p} />
          ))}
          {a.provider !== '企业官网' && (
            <span className="fine">
              {a.startDate
                ? a.provider + ' · 起始 ' + a.startDate
                : a.published
                  ? a.provider + ' · ' + a.published
                  : a.provider + ' · 待核实'}
            </span>
          )}
        </div>
        <button className="details" onClick={open}>
          查看详情
        </button>
      </div>
    </article>
  )
}
export function DetailBody({
  editorial = false,
  a,
  saved,
  toggle,
  p,
  room,
  explore,
  ask,
}: {
  editorial?: boolean
  ask: () => void
  p: Plan
  close: () => void
  room: () => void
  explore: () => void
} & CardProps) {
  const [en, setEn] = useState(true)
  const [text, setText] = useState(() => draft(a, p, true))
  const match = p.routes.find((x) => x.label === a.sector)
  return (
    <>
      <AccountHeading {...{ a, saved, toggle }} />
      <section className={editorial ? 'source-compact' : ''}>
        <h4>
          {a.provider} · {a.observed} 查阅
        </h4>
        <p>{a.summary}</p>
        {a.startDate && <p>合同起始日 {a.startDate} · 历史合同，当前意向未知</p>}
        {a.published && (
          <p>
            公告日期 {a.published}{' '}
            {a.deadline &&
              ' · 最早截止日 ' +
                a.deadline +
                (a.deadline < new Date().toISOString().slice(0, 10) ? '（已过）' : '')}
          </p>
        )}
        <a className="text-link" href={a.url} target="_blank" rel="noreferrer">
          查看原文 · {new URL(a.url).hostname}
        </a>
      </section>
      {!editorial && (
        <section>
          <h4>
            {p.product} · {sides[a.side]}
          </h4>
          <p>
            {match?.why || a.note || '建议先向对方核实业务范围。'} {match && a.note}
          </p>
          <p className="muted">需要确认{p.check}。当前采购意向未知。</p>
          {a.sector === '平台内容' && (
            <p className="fine">摘要来自公开帖。可复制下方草稿，在原平台核对作者并联系。</p>
          )}
          <div className="tr-row">
            <button className="text-link" onClick={explore}>
              查找同领域企业
            </button>
            <button className="text-link" onClick={ask}>
              让 Agent 分析
            </button>
          </div>
        </section>
      )}
      {!!a.profiles.length && (
        <section>
          <h4>{a.provider === '企业官网' ? '官网列出的账号' : '公开链接'}</h4>
          <div className="tr-row">
            {a.profiles.map((t) => (
              <Profile key={t.url} full {...t} />
            ))}
          </div>
        </section>
      )}
      {editorial && (
        <div className="tr-row compact-actions">
          <button className="tr-btn" onClick={ask}>
            让 Agent 分析
          </button>
          <button className="tr-btn" onClick={explore}>
            查找同领域企业
          </button>
        </div>
      )}
      <details className="contact-draft" open={editorial ? undefined : true}>
        <summary>首次联系草稿</summary>
        {editorial && <p className="fine">联系前先确认{p.check}。当前采购意向未知。</p>}
        <div className="tr-between">
          <button
            className="text-link"
            onClick={() => {
              setEn(!en)
              setText(draft(a, p, !en))
            }}
          >
            {en ? '生成中文' : '生成英文'}
          </button>
        </div>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={5}
          aria-label="首次联系草稿"
        />
        <p className="fine">请核对规格和称呼。复制或打开平台不会发送消息。</p>
        <div className="tr-row">
          <CopyButton value={text} label="复制草稿" />
          <button className="tr-btn blue" onClick={room}>
            <MessagesSquare />
            创建洽谈邀请
          </button>
        </div>
      </details>
    </>
  )
}
export function Detail(props: Parameters<typeof DetailBody>[0]) {
  return (
    <Dialog title="来源与联系" close={props.close}>
      <DetailBody {...props} />
    </Dialog>
  )
}
