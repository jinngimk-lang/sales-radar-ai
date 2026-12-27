import { useState, useEffect } from 'react'
import { Heart, Share2, MessageCircle, PlayCircle } from 'lucide-react'
import { gallery, problem } from './publishing'

type PostReply = {
  id: string
  replyTo?: string
  name: string
  text: string
  author: boolean
  removable: boolean
}
type Engagement = { count: number; liked: boolean; comments: PostReply[] }
export function Conversation({
  id,
  title,
  url,
  invite,
}: {
  id: string
  title: string
  url: string
  invite?: () => void
}) {
  const [state, set] = useState<Engagement>()
  const [open, show] = useState(false)
  const [to, reply] = useState<PostReply>()
  const [msg, notify] = useState('')
  const [busy, wait] = useState(false)
  async function change(op: string, body: Record<string, unknown> = {}) {
    if (busy) return
    wait(true)
    notify('')
    try {
      const next = await gallery<Engagement>('social', { id, op, ...body })
      set(next)
      return true
    } catch (e) {
      notify(problem(e))
      return false
    } finally {
      wait(false)
    }
  }
  useEffect(() => {
    void change('read')
  }, [id])
  return (
    <div className="talk">
      <div className="tr-row">
        <button
          type="button"
          className="tr-btn"
          disabled={!state || busy}
          aria-pressed={!!state?.liked}
          onClick={() => void change(state?.liked ? 'unlike' : 'like')}
        >
          <Heart size={16} fill={state?.liked ? 'currentColor' : 'none'} />
          {state?.liked ? '已赞' : '点赞'} {state?.count ?? ''}
        </button>
        <button
          type="button"
          className="tr-btn"
          aria-expanded={open}
          onClick={() => {
            show(!open)
            if (!open) void change('read')
          }}
        >
          <MessageCircle size={16} />
          留言 {state?.comments.length ?? ''}
        </button>
        <button
          type="button"
          className="tr-btn"
          onClick={async () => {
            try {
              if (navigator.share) await navigator.share({ title, text: title, url })
              else {
                await navigator.clipboard.writeText(title + ' ' + url)
                notify('已复制标题和原卡链接，请选择分享对象。')
              }
            } catch (e) {
              if ((e as Error).name !== 'AbortError') notify('请使用上方的复制链接。')
            }
          }}
        >
          <Share2 size={16} />
          转发
        </button>
        {invite && (
          <button type="button" className="tr-btn blue" onClick={invite}>
            邀请组队
          </button>
        )}
      </div>
      {open && (
        <div>
          <p className="fine">公开讨论，请勿留客户姓名和电话。具体合作请用定向邀请。</p>
          {state?.comments.map((n) => (
            <div key={n.id} className="reply">
              <b>
                {n.name}
                {n.author ? ' · 作者' : ''}
              </b>
              {n.replyTo &&
                ' 回复 ' + (state?.comments.find((x) => x.id === n.replyTo)?.name || '已移除留言')}
              <p>{n.text}</p>
              <button className="text-link" onClick={() => reply(n)}>
                回复
              </button>
              {n.removable && (
                <button
                  className="text-link"
                  disabled={busy}
                  onClick={() => {
                    if (confirm('移除这条公开留言？')) void change('delete', { note: n.id })
                  }}
                >
                  移除
                </button>
              )}
            </div>
          ))}
          {to && (
            <button className="text-link" onClick={() => reply(undefined)}>
              回复 {to.name} · 取消回复
            </button>
          )}
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              const node = e.currentTarget
              if (
                await change('comment', {
                  ...Object.fromEntries(new FormData(node)),
                  replyTo: to?.id,
                })
              ) {
                node.reset()
                reply(undefined)
              }
            }}
          >
            <input
              required
              name="name"
              aria-label="留言称呼"
              placeholder="公开称呼"
              maxLength={32}
            />
            <textarea
              name="text"
              aria-label="公开留言"
              required
              placeholder="想了解哪个细节？"
              maxLength={400}
            />
            <button disabled={busy} className="tr-btn">
              发布留言
            </button>
          </form>
        </div>
      )}
      {msg && <p role="status">{msg}</p>}
    </div>
  )
}
export function Movie({ src }: { src: string }) {
  return (
    <div className="talk">
      <b>
        <PlayCircle size={16} /> 演示视频
      </b>
      <video
        style={{ width: '100%', maxHeight: 330 }}
        controls
        playsInline
        preload="metadata"
        src={src}
      />
    </div>
  )
}

export type Entry = {
  label: string
  proof: string
  revision: number
  currency: string
  paid: number
  cost: number
  refund: number
  net: number
  amounts: number[]
  acks: number[]
}
type Run = (command: string, input: Record<string, unknown>) => Promise<boolean>
export function Ledger({
  deal,
  prior,
  run,
  captain,
  busy,
  jobs,
  myRole,
}: {
  deal?: Entry
  prior: Entry[]
  run: Run
  captain: boolean
  busy: boolean
  jobs: string[]
  myRole: number
}) {
  const [edit, change] = useState(false)
  const [error, warn] = useState('')
  function money(d: Entry, n: number) {
    return d.currency + ' ' + (n / 100).toFixed(2)
  }
  const mine = captain ? 0 : myRole
  const format = (d: Entry) => (
    <div>
      <b>
        {d.label} · 对账第 {d.revision} 版
      </b>
      <p>
        到账 {money(d, d.paid)} − 退款 {money(d, d.refund)} − 约定成本 {money(d, d.cost)}
      </p>
      <p>
        可分 {money(d, d.net)} · {d.proof}
      </p>
      {d.amounts.map((n, i) => (
        <p key={i}>
          {jobs[i]} · {money(d, n)} · {d.acks.includes(i) ? '已核对' : '待核对'}
        </p>
      ))}
    </div>
  )
  return (
    <section className="team-brief">
      <b>团队对账 · 仅成员可见</b>
      <small>用于按净回款分成的单个试点，填写累计金额。修订后全员重新核对。这里不转账。</small>
      {deal && format(deal)}
      {deal && deal.acks.length === jobs.length ? (
        <b role="status">全员已核对 · 第 {deal.revision} 版</b>
      ) : deal && deal.acks.includes(mine) ? (
        <small>你已核对，等待其他成员</small>
      ) : (
        deal && (
          <button
            className="tr-btn"
            disabled={busy}
            onClick={() => void run('ack', { revision: deal.revision })}
          >
            核对第 {deal.revision} 版金额
          </button>
        )
      )}
      {prior.length > 0 && (
        <details>
          <summary>历史对账</summary>
          {prior.map((d) => (
            <div key={d.revision}>{format(d)}</div>
          ))}
        </details>
      )}
      {captain && (
        <button className="tr-btn" onClick={() => change(!edit)}>
          {edit ? '取消登记' : deal ? '修订累计回款' : '登记试点回款'}
        </button>
      )}
      {edit && (
        <form
          key={deal?.revision}
          onSubmit={async (e) => {
            e.preventDefault()
            const d = Object.fromEntries(new FormData(e.currentTarget))
            const amount = (v: FormDataEntryValue) =>
              Number(String(v).split('.')[0]) * 100 +
              Number((String(v).split('.')[1] || '').padEnd(2, '0'))
            if (amount(d.refund) + amount(d.cost) > amount(d.paid)) {
              warn('退款与成本合计超过回款。')
              return
            }
            warn('')
            if (
              await run('deal', {
                ...d,
                currency: deal?.currency || d.currency,
                revision: deal?.revision || 0,
                paid: amount(d.paid),
                cost: amount(d.cost),
                refund: amount(d.refund),
              })
            )
              change(false)
          }}
        >
          <label>
            商机代号
            <input
              name="label"
              readOnly={!!deal}
              required
              maxLength={80}
              defaultValue={deal?.label}
              placeholder="请使用脱敏代号"
            />
          </label>
          <label>
            币种
            <select name="currency" defaultValue={deal?.currency || 'CNY'} disabled={!!deal}>
              {['CNY', 'USD', 'EUR'].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          {(['paid', 'refund', 'cost'] as const).map((k, i) => (
            <label key={k}>
              {['累计实收', '累计退款', '已确认成本'][i]}
              <input
                name={k}
                type="text"
                inputMode="decimal"
                pattern="[0-9]{1,9}([.][0-9]{1,2})?"
                title="请输入非负金额，最多两位小数"
                required
                defaultValue={(deal?.[k] || 0) / 100}
              />
            </label>
          ))}
          <label>
            验收及回款凭据编号
            <input
              name="proof"
              defaultValue={deal?.proof}
              maxLength={180}
              required
              placeholder="不填账号、姓名、密码或客户名单"
            />
          </label>
          <button className="tr-btn blue" disabled={busy}>
            提交给队员核对
          </button>
          {error && <p role="alert">{error}</p>}
        </form>
      )}
    </section>
  )
}
