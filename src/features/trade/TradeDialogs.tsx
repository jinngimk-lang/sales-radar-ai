import { useState } from 'react'
import { ArrowUpRight, UsersRound } from 'lucide-react'
import { CopyButton, Dialog, identity } from './components'
import { accountsFor, counterparties, isTimely } from './connections'
import type { Account, Plan } from './planner'

export function PublicAccounts({
  profiles,
  open,
  close,
}: {
  profiles: ReturnType<typeof accountsFor>
  open: (owner: Account) => void
  close: () => void
}) {
  const [platform, set] = useState('')
  const labels = [...new Set(profiles.map((x) => x.label))]
  const visible = profiles.filter((x) => !platform || platform === x.label)
  return (
    <Dialog title={'公开账号 · ' + profiles.length} close={close}>
      <p className="muted">每个链接保留发现来源。账号归属及采购意向仍需向对方核实。</p>
      <div className="tr-guide channel-tabs">
        <div className="tr-row">
          {['', ...labels].map((label) => (
            <button key={label} aria-pressed={platform === label} onClick={() => set(label)}>
              {label || '全部'}{' '}
              {label ? profiles.filter((p) => p.label === label).length : profiles.length}
            </button>
          ))}
        </div>
      </div>
      {visible.map(({ label, url, owner }) => (
        <section className="channel-row" key={url}>
          <div>
            <strong>{owner.name}</strong>
            <span className="fine">{new URL(url).pathname.replace(/\/$/, '').split('/').pop()}</span>
            <button className="text-link" onClick={() => open(owner)}>
              {owner.provider === '企业官网'
                ? '企业官网列出'
                : owner.provider === 'TED'
                  ? '公告网站列出'
                  : '公开索引 · 待核实'}{' '}
              · 查看证据
            </button>
          </div>
          <a className="tr-btn" href={url} target="_blank" rel="noreferrer">
            {label}
            <ArrowUpRight size={14} />
          </a>
        </section>
      ))}
    </Dialog>
  )
}

export function Introduce({
  items,
  p,
  close,
  create,
}: {
  items: Account[]
  p: Plan
  close: () => void
  create: () => void
}) {
  const buyers = items
    .filter((a) => (a.side === 'buyer' || a.side === 'both') && counterparties(items, a).length)
    .sort(
      (a, b) =>
        Number(isTimely(b)) - Number(isTimely(a)) ||
        Number(a.side === 'both') - Number(b.side === 'both'),
    )
  const [need, setNeed] = useState('')
  const [offer, setOffer] = useState('')
  const buyer = buyers.find((a) => identity(a) === need) || buyers[0]
  const sellers = buyer ? counterparties(items, buyer) : []
  const seller = sellers.find((a) => identity(a) === offer) || sellers[0]
  const [side, setSide] = useState<'buyer' | 'seller'>('buyer')
  const [english, setEnglish] = useState(false)
  if (!buyer || !seller)
    return (
      <Dialog title="供需配对" close={close}>
        <p>
          当前产品还缺少可区分的供需双方。可切回综合检索或放宽地区范围，未核实角色的网页不会进入配对。
        </p>
      </Dialog>
    )
  const target = side === 'buyer' ? buyer : seller
  const text = english
    ? 'Hello ' +
      target.name +
      ' team,\n\nI am exploring a possible introduction for ' +
      p.term +
      '. ' +
      (side === 'buyer'
        ? 'Are you currently reviewing suppliers? Could you confirm specifications, volume and destination?'
        : 'Can you confirm available specifications, minimum order, lead time and sample terms?') +
      ' May I share your business name and agreed requirements with a potential counterparty after we confirm the scope of my role and any fees?'
    : '您好，' +
      target.name +
      ' 团队。\n\n我在了解' +
      p.product +
      '的供需情况。' +
      (side === 'buyer'
        ? '请问目前是否评估新供应商？方便确认规格、数量和交货地吗？'
        : '请问可否提供规格、起订量、样品条件和交期？') +
      '待双方明确引荐范围和费用安排后，是否同意我向潜在合作方披露贵司名称和经确认的条件？'
  return (
    <Dialog title={p.product + ' · 供需配对'} close={close}>
      <p className="muted">根据同一产品的公开记录整理。供需方向、规格和合作意愿需分别确认。</p>
      {(
        [
          ['需方', buyers, buyer],
          ['供方', sellers, seller],
        ] as const
      ).map(([title, options, selected]) => (
        <section key={title} className="match-side">
          <label>
            {title}候选
            <select
              value={identity(selected)}
              onChange={(e) => {
                if (title === '需方') {
                  setNeed(e.target.value)
                  setOffer('')
                } else setOffer(e.target.value)
              }}
            >
              {options.map((x) => (
                <option key={identity(x)} value={identity(x)}>
                  {x.name} {x.country && '· ' + x.country}
                </option>
              ))}
            </select>
          </label>
          <p>{selected.summary}</p>
          <a className="text-link" href={selected.url} target="_blank" rel="noreferrer">
            {selected.sector} · {selected.provider} <ArrowUpRight size={14} />
          </a>
        </section>
      ))}
      <section>
        <h4>分别征得同意</h4>
        <p>先核实{p.check}。草稿不包含另一方名称或底价。</p>
        <div className="tr-guide channel-tabs">
          <div className="tr-row">
            <button aria-pressed={side === 'buyer'} onClick={() => setSide('buyer')}>
              问需方
            </button>
            <button aria-pressed={side === 'seller'} onClick={() => setSide('seller')}>
              问供方
            </button>
            <button onClick={() => setEnglish(!english)}>{english ? '切换中文' : '切换英文'}</button>
          </div>
        </div>
        <textarea rows={5} aria-label="引荐前沟通草稿" value={text} readOnly />
        <div className="tr-row">
          <CopyButton value={text} label="复制草稿" />
          <button className="tr-btn blue" onClick={create}>
            <UsersRound />
            准备三方洽谈
          </button>
        </div>
        <p className="fine">只带入产品名和你的身份。不会代发消息、添加成员或公开候选名单。</p>
      </section>
    </Dialog>
  )
}
