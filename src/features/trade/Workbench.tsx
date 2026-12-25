import { useEffect, useRef, useState } from 'react'
import {
  Bot,
  X,
  Plus,
  ScanLine,
  Target,
  Settings2,
  Check,
  RefreshCw,
  Globe2,
  LoaderCircle,
} from 'lucide-react'
import { type Account, type Role, type Plan, roles, plan, shortlist } from './planner'
import { CopyButton, write } from './components'
import {
  type CommercialTarget,
  createCommercialTarget,
  listCommercialTargets,
  updateCommercialTarget,
} from '../../services/commercial-targets'
import type { CustomerType, MarketResearchSession } from '../../types'
import { gallery, problem } from './publishing'
import './workbench.css'

export const toolNames = {
  command: 'AI 工作台',
  targets: '商业目标',
  market: '市场雷达',
  account: '设置',
}
export type ToolName = keyof typeof toolNames
const symbols = { command: Bot, targets: Target, market: ScanLine, account: Settings2 }
const goals = {
  FIND_BUYERS: '找买家',
  FIND_SUPPLIERS: '找供应商',
  FIND_PARTNERS: '找合作伙伴',
  FIND_DISTRIBUTORS: '找渠道',
  RESEARCH_COMPETITORS: '研究竞品',
  EXPLORE_MARKET: '探索市场',
}
type Goal = keyof typeof goals
const purposes: Record<Role, Goal> = {
  seller: 'FIND_BUYERS',
  buyer: 'FIND_SUPPLIERS',
  broker: 'FIND_PARTNERS',
}
const roleFor = (goal: Goal) =>
  goal === 'FIND_SUPPLIERS'
    ? 'buyer'
    : goal === 'FIND_BUYERS' || goal === 'FIND_DISTRIBUTORS'
      ? 'seller'
      : 'broker'
const signals = {
  ALL: '全部变化',
  FACTORY_EXPANSION: '工厂扩张',
  INVESTMENT: '企业投资',
  DIGITAL_TRANSFORMATION: '数字化升级',
  HIRING_SIGNAL: '招聘变化',
  POLICY_CHANGE: '政策机会',
  INDUSTRY_TREND: '行业变化',
}
export const areaNames: Record<string, string> = {
  北美: 'North America',
  欧洲: 'Europe',
  东南亚: 'Southeast Asia',
  中东: 'Middle East',
  非洲: 'Africa',
  南美: 'South America',
  大洋洲: 'Oceania',
  东亚: 'East Asia',
  美国: 'United States',
  中国: 'China',
}
const oldRegions: Record<string, string> = {
  Europe: '欧洲',
  SoutheastAsia: '东南亚',
  USA: '美国',
  China: '中国',
  MiddleEast: '中东',
}
type Props = {
  tool: ToolName | ''
  setTool: (tool: ToolName) => void
  close: () => void
  context: Plan
  region: string
  regions: string[]
  defaultTarget: string
  sample: boolean
  model: string | null
  inArea: (a: Account, area: string) => boolean
  evidence: Account[]
  search: (product: string, role: Role, area: string) => void
  inspect: (a: Account, p: Plan) => void
  setRegion: (s: string) => void
}
type Turn = { role: 'user' | 'assistant'; content: string; references?: Account[] }
type Signal = { name: string; url: string; summary: string; provider: string; kind: string }
async function post<T>(url: string, body: unknown, timeout = 30000): Promise<T> {
  const res = await fetch('/api/' + url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeout),
  })
  const data = await res.json()
  if (!res.ok || !data.data)
    throw new Error(typeof data.error === 'string' ? data.error : '服务暂时不可用，请稍后重试。')
  return data.data
}
function Answer({ turn }: { turn: Turn }) {
  return (
    <p>
      {turn.content.split(/(\*\*[^*\n]+\*\*|\[\d+\])/g).map((part, i) => {
        if (part.startsWith('**') && part.endsWith('**') && part.length > 4)
          return <strong key={i}>{part.slice(2, -2)}</strong>
        const ref = /^\[\d+\]$/.test(part) && turn.references?.[Number(part.slice(1, -1)) - 1]
        if (!ref) return part
        return (
          <a
            key={i}
            className="citation"
            href={ref.url}
            title={ref.name}
            aria-label={'查看来源 ' + part + ' ' + ref.name}
            rel="noreferrer"
            target="_blank"
          >
            {part}
          </a>
        )
      })}
    </p>
  )
}
function hint(err: unknown) {
  return err instanceof Error && /[\u4e00-\u9fff]/.test(err.message)
    ? err.message
    : '连接超时或来源暂时不可用，请稍后重试。'
}
function sourceList(s: MarketResearchSession, keyword: string) {
  const seen = new Set<string>()
  const tokens = (v: string) =>
    v
      .toLowerCase()
      .match(/[\p{L}\p{N}]+/gu)
      ?.map((x) => x.replace(/ies$/, 'y').replace(/(?<!s)s$/, '')) || []
  return s.sources.flatMap((source) => {
    if (!/^https?:\/\//i.test(source.url) || !source.title) return []
    let u: URL
    try {
      u = new URL(source.url)
    } catch {
      return []
    }
    if (u.username || u.password) return []
    const key = u.hostname.replace(/^www\./, '') + u.pathname.replace(/\/$/, '')
    const raw = (source.title + ' ' + (source.summary || '')).toLowerCase()
    const terms = new Set(tokens(raw))
    if (
      seen.has(key) ||
      !tokens(keyword).every((t) => terms.has(t) || (/[\u4e00-\u9fff]/.test(t) && raw.includes(t)))
    )
      return []
    seen.add(key)
    return [
      {
        name: source.title,
        url: source.url,
        summary: (source.summary || source.title).replace(/&nbsp;/g, ' '),
        provider: u.hostname,
        kind: source.sourceType || 'other',
      },
    ]
  })
}
function asAccount(s: Signal): Account {
  return {
    name: s.name,
    url: s.url,
    summary: s.summary,
    provider: s.provider,
    sector: '市场来源',
    side: 'unknown',
    profiles: [],
    country: '',
    observed: new Date().toISOString().slice(0, 10),
    note: '网页摘要不证明主体身份或采购意向。',
  }
}
const suggestions = [
  '优先跟进哪些线索？请引用依据。',
  '还有哪些下游应用值得查？',
  '写一封英文首次联系邮件，先核实需求。',
]
export function Workbench(props: Props) {
  const { tool, close, setTool, context, region, regions, model } = props
  const ref = useRef<HTMLDialogElement>(null)
  const [product, setProduct] = useState('')
  const [area, setArea] = useState('')
  const [goal, setGoal] = useState<Goal>('FIND_BUYERS')
  const [name, setName] = useState('')
  const [focus, setFocus] = useState('ALL')
  const [industry, setIndustry] = useState('')
  const [customer, setCustomer] = useState('')
  const [targets, setTargets] = useState<CommercialTarget[]>([])
  const [message, setMessage] = useState('')
  const [threads, setThreads] = useState<Record<string, Turn[]>>({})
  const [busy, setBusy] = useState('')
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [reports, setReports] = useState<Record<string, Signal[]>>({})
  const [source, setSource] = useState<Signal>()
  const [status, setStatus] = useState('')
  const [agentCheck, checkAgent] = useState<string | null>(null)
  const [filter, selectFilter] = useState('')
  const prev = useRef(false)
  const linkTarget = useRef(props.defaultTarget)
  const role = roleFor(goal)
  const chosen = product.trim()
  const current = chosen === context.product && role === context.role ? context : plan(chosen, role)
  const refs = !chosen
    ? []
    : source
      ? [asAccount(source)]
      : (current === context && area === region
          ? props.evidence
          : shortlist(current).filter((a) => props.inArea(a, area))
        ).slice(0, 5)
  const key = JSON.stringify([
    chosen,
    goal,
    area,
    source?.url || '',
    refs.length === 1 ? refs[0].url : '',
  ])
  const turns = threads[key] || []
  const reportKey = JSON.stringify([chosen, goal, area, industry, customer, focus])
  const report = reports[reportKey]
  const requested = !!tool
  useEffect(() => {
    if (turns.length && tool === 'command')
      ref.current?.querySelector('.wb-speech:last-of-type')?.scrollIntoView({ block: 'nearest' })
  }, [turns.length, tool])
  function applyTarget(t: CommercialTarget) {
    setName(t.name)
    setProduct(t.product)
    setGoal(t.goal)
    setArea(t.area ?? oldRegions[t.region || ''] ?? '')
    setFocus(t.signalFocus)
    setIndustry(t.industry || '')
    setCustomer(t.customerType || '')
    setSource(undefined)
    selectFilter('')
  }
  useEffect(() => {
    if (!requested) {
      prev.current = false
      return
    }
    const dialog = ref.current!
    if (!prev.current) {
      setProduct(props.sample ? '' : context.product)
      setArea(region)
      setGoal(purposes[context.role])
      setName('')
      setSource(undefined)
      setFocus('ALL')
      setIndustry('')
      setCustomer('')
      selectFilter('')
      setMessage('')
      prev.current = true
    }
    dialog.showModal()
    const onClose = () => dialog.close()
    return onClose
  }, [requested])
  useEffect(() => {
    setError('')
    setNotice('')
    ref.current?.querySelector('.wb-content')?.scrollTo(0, 0)
    if (!tool) return
    let live = true
    listCommercialTargets()
      .then((list) => {
        if (!live) return
        setTargets(list)
        const target = list.find((t) => t.id === linkTarget.current)
        if (target) {
          applyTarget(target)
          linkTarget.current = ''
        }
      })
      .catch(() => {
        if (live) setError('无法读取本机商业目标')
      })
    return () => {
      live = false
    }
  }, [tool])
  async function refresh() {
    setStatus('正在检查…')
    try {
      const data = await fetch('/api/trade/health', {
        cache: 'no-store',
        signal: AbortSignal.timeout(15000),
      }).then((r) => r.json())
      checkAgent(data.agent?.model || '')
      setStatus(data.storage ? '共享数据库已连接' : '共享数据库暂不可用')
    } catch {
      setStatus('连接失败，请稍后重试')
    }
  }
  useEffect(() => {
    if (tool === 'account') void refresh()
  }, [tool])
  async function submitAgent() {
    if (!chosen || !message.trim() || busy || !model) return
    const question = message.trim()
    const history = turns.slice(-4).map((t) => ({ role: t.role, content: t.content.slice(0, 600) }))
    const evidence = refs.map(({ name, provider, summary, stage, country, deadline }) => ({
      name,
      provider,
      summary: summary.slice(0, 320),
      stage,
      country,
      deadline,
    }))
    setBusy('command')
    setError('')
    try {
      const response = await post<{ message: string }>(
        'assistant/agent',
        { message: question, term: chosen, role, region: area, evidence, history },
        94000,
      )
      if (!response.message) throw new Error('未收到完整回答')
      setThreads((old) => ({
        ...old,
        [key]: [
          ...turns,
          { role: 'user' as const, content: question },
          { role: 'assistant' as const, content: response.message, references: refs },
        ].slice(-12),
      }))
      setMessage('')
    } catch (e) {
      setError(hint(e))
    } finally {
      setBusy('')
    }
  }
  async function save() {
    if (chosen.length < 2 || busy) return
    const title = name.trim() || chosen + ' · ' + goals[goal]
    const existing = targets.find(
      (t) =>
        t.product.toLowerCase() === chosen.toLowerCase() &&
        t.goal === goal &&
        (t.industry || '') === industry.trim() &&
        (t.customerType || '') === customer &&
        t.signalFocus === focus &&
        (t.area ?? oldRegions[t.region || ''] ?? '') === area,
    )
    if (existing) {
      setNotice('已有相同条件的目标，未重复添加。')
      return
    }
    setBusy('targets')
    setError('')
    try {
      const t = await createCommercialTarget({
        name: title,
        product: chosen,
        area,
        customerType: (customer as CustomerType) || null,
        goal,
        industry,
        signalFocus: focus as CommercialTarget['signalFocus'],
      })
      setTargets([t, ...targets])
      setNotice('已保存到本机')
      setName('')
    } catch {
      setError('请检查名称长度或浏览器的存储权限。')
    } finally {
      setBusy('')
    }
  }
  async function scan() {
    if (!chosen || busy) return
    setBusy('market')
    setError('')
    selectFilter('')
    try {
      const data = await post<MarketResearchSession>(
        'market-signals/scan',
        {
          product: current.term,
          goal,
          industry: industry || undefined,
          customerType: customer || undefined,
          region: areaNames[area] || area || undefined,
          signalFocus: focus,
        },
        47000,
      )
      setReports((old) => ({ ...old, [reportKey]: sourceList(data, current.term) }))
    } catch (e) {
      setError(hint(e))
    } finally {
      setBusy('')
    }
  }
  if (!tool) return null
  const Icon = symbols[tool]
  const fields = (
    <div className="wb-fields">
      <label>
        产品或服务
        <input
          placeholder="输入你要围绕什么做研究"
          maxLength={100}
          value={product}
          disabled={!!busy}
          onChange={(e) => {
            setProduct(e.target.value)
            setSource(undefined)
            setNotice('')
            selectFilter('')
          }}
        />
      </label>
      <label>
        目标
        <select
          value={goal}
          disabled={!!busy}
          onChange={(e) => {
            setGoal(e.target.value as Goal)
            setSource(undefined)
            selectFilter('')
          }}
        >
          {Object.entries(goals).map(([v, t]) => (
            <option key={v} value={v}>
              {t}
            </option>
          ))}
        </select>
      </label>
      <label>
        地区
        <select
          value={area}
          disabled={!!busy}
          onChange={(e) => {
            setArea(e.target.value)
            setSource(undefined)
            selectFilter('')
          }}
        >
          <option value="">全球</option>
          {regions.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </label>
    </div>
  )
  const criteria = (
    <details className="wb-options">
      <summary>行业、对象与市场变化</summary>
      <div className="wb-fields">
        <label>
          行业
          <input
            value={industry}
            disabled={!!busy}
            maxLength={50}
            placeholder="例如 工业制造"
            onChange={(e) => {
              setIndustry(e.target.value)
              selectFilter('')
            }}
          />
        </label>
        <label>
          对象
          <select
            value={customer}
            disabled={!!busy}
            onChange={(e) => {
              setCustomer(e.target.value)
              selectFilter('')
            }}
          >
            <option value="">全部</option>
            <option value="Buyer">采购商</option>
            <option value="Agent">代理商</option>
            <option value="Company">企业</option>
            <option value="Individual">个人</option>
          </select>
        </label>
        <label>
          关注信号
          <select
            value={focus}
            disabled={!!busy}
            onChange={(e) => {
              setFocus(e.target.value)
              selectFilter('')
            }}
          >
            {Object.entries(signals).map(([v, t]) => (
              <option key={v} value={v}>
                {t}
              </option>
            ))}
          </select>
        </label>
      </div>
    </details>
  )
  return (
    <dialog
      className="wb"
      ref={ref}
      aria-label={toolNames[tool]}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="wb-inner">
        <div className="wb-title">
          <div>
            <Icon />
            <h2>{tool === 'account' ? '工作区设置' : '研究工作台'}</h2>
          </div>
          <button onClick={close} aria-label="关闭工作区">
            <X size={20} />
          </button>
        </div>
        {tool !== 'account' && (
          <div className="wb-tabs" aria-label="研究工具">
            {(['command', 'targets', 'market'] as const).map((k) => (
              <button
                key={k}
                aria-pressed={tool === k}
                disabled={!!busy}
                onClick={() => {
                  setSource(undefined)
                  setTool(k)
                }}
              >
                {toolNames[k]}
              </button>
            ))}
          </div>
        )}
        <div className="wb-content">
          {tool === 'command' && (
            <>
              <div className="wb-meta">
                <span className={model ? 'ready' : ''}>
                  {model
                    ? 'SkillRouter · ' + model
                    : model === null
                      ? '正在读取 Agent 配置'
                      : 'Agent 暂不可用'}
                </span>
                <button className="text-link" disabled={!!busy} onClick={() => setTool('account')}>
                  查看设置
                </button>
              </div>
              <p className="wb-intro">对照来源排跟进顺序、分析用途或起草联络信。</p>
              {!props.sample ? (
                <details className="wb-context">
                  <summary>
                    {chosen || '填写产品'} · {goals[goal]} · {area || '全球'}
                    <span>调整</span>
                  </summary>
                  {fields}
                </details>
              ) : (
                fields
              )}
              <div className="wb-block">
                <h3>
                  {roles[role]} · {refs.length ? '本轮参考资料 · ' + refs.length : '暂无相关资料'}
                </h3>
                {!refs.length && (
                  <p>
                    {chosen
                      ? '没有公开依据时，只提供研究建议。'
                      : '填写产品，或在首页搜索后带着结果来提问。'}
                  </p>
                )}
                {refs.map((a, i) => (
                  <button
                    className="wb-reference"
                    key={i}
                    disabled={!!busy}
                    onClick={() => props.inspect(a, current)}
                  >
                    <span>{i + 1}</span>
                    <b>{a.name}</b>
                    <small>{a.provider}</small>
                  </button>
                ))}
              </div>
              {turns.map((t, i) => (
                <article key={i} className={'wb-speech ' + t.role}>
                  <b>{t.role === 'assistant' ? 'Agent' : '我的问题'}</b>
                  {t.role === 'assistant' ? <Answer turn={t} /> : <p>{t.content}</p>}
                  {t.role === 'assistant' && (
                    <div className="tr-row">
                      <CopyButton
                        value={t.content.replace(/\*\*([^*\n]+)\*\*/g, '$1')}
                        label="复制回答"
                      />
                      {t.references?.map((a, j) => (
                        <a
                          key={j}
                          className="text-link"
                          href={a.url}
                          rel="noreferrer"
                          target="_blank"
                        >
                          来源 {j + 1}
                        </a>
                      ))}
                    </div>
                  )}
                </article>
              ))}
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  void submitAgent()
                }}
              >
                <div className="wb-suggestions">
                  {['排跟进顺序', '拓展用途', '写英文草稿'].map((x, i) => (
                    <button
                      type="button"
                      disabled={!!busy}
                      key={x}
                      onClick={() => setMessage(suggestions[i])}
                    >
                      {x}
                    </button>
                  ))}
                </div>
                <textarea
                  rows={4}
                  aria-label="询问 Agent"
                  maxLength={1200}
                  disabled={!!busy}
                  placeholder="例如，哪些买家值得优先联系？还需要核实什么？"
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                />
                <div className="wb-buttons">
                  <span className="fine">提交一次，使用一次模型额度</span>
                  <button
                    className="tr-btn blue"
                    disabled={!chosen || !model || !message.trim() || !!busy}
                  >
                    {busy === 'command' ? (
                      <>
                        <LoaderCircle className="spinning" />
                        正在分析
                      </>
                    ) : (
                      <>
                        <Bot />
                        询问 Agent
                      </>
                    )}
                  </button>
                </div>
                <p className="fine">
                  提交产品、角色、地区、公开摘要和本轮对话。不会读取洽谈消息或自动发送邮件。
                </p>
              </form>
            </>
          )}
          {tool === 'targets' && (
            <>
              <p className="wb-intro">把常用的产品、地区和目标存下来，后续可直接复用。</p>
              <label>
                目标名称
                <input
                  value={name}
                  maxLength={100}
                  placeholder="例如：欧洲工业机器人买家"
                  onChange={(e) => setName(e.target.value)}
                />
              </label>
              {fields}
              {criteria}
              <div className="wb-buttons">
                <button
                  className="tr-btn blue"
                  onClick={save}
                  disabled={chosen.length < 2 || !!busy}
                >
                  <Plus />
                  保存目标
                </button>
              </div>
              <h3>我的目标 · {targets.length}</h3>
              {targets.length === 0 && (
                <p className="muted">保存常用产品、方向和地区，下一次可以继续研究。</p>
              )}
              {targets.map((t) => (
                <article className="wb-block" key={t.id}>
                  <h4>{t.name}</h4>
                  <p>
                    {t.product} · {goals[t.goal]} · {t.area || oldRegions[t.region || ''] || '全球'}{' '}
                    {t.industry && ' · ' + t.industry}
                    {t.signalFocus !== 'ALL' && ' · ' + signals[t.signalFocus]}
                    {t.status === 'PAUSED' ? ' · 已暂停' : ''}
                  </p>
                  <div className="tr-row">
                    <button
                      className="tr-btn"
                      onClick={async () => {
                        try {
                          const updated = await updateCommercialTarget(t.id, {
                            status: t.status === 'PAUSED' ? 'ACTIVE' : 'PAUSED',
                          })
                          setTargets((old) => old.map((x) => (x.id === updated.id ? updated : x)))
                        } catch {
                          setError('未能保存变更')
                        }
                      }}
                    >
                      {t.status === 'PAUSED' ? '恢复' : '暂停'}
                    </button>
                    {t.status !== 'PAUSED' && (
                      <>
                        <button
                          className="tr-btn"
                          onClick={() =>
                            props.search(
                              t.product,
                              roleFor(t.goal),
                              t.area ?? oldRegions[t.region || ''] ?? '',
                            )
                          }
                        >
                          用此目标搜索
                        </button>
                        <button
                          className="tr-btn soft"
                          onClick={() => {
                            applyTarget(t)
                            setTool('market')
                          }}
                        >
                          去市场雷达
                        </button>
                      </>
                    )}
                  </div>
                </article>
              ))}
            </>
          )}
          {tool === 'market' && (
            <>
              {fields}
              {criteria}
              <div className="wb-buttons">
                <p className="fine">追踪公开报道中的市场变化</p>
                <button className="tr-btn blue" onClick={scan} disabled={!chosen || !!busy}>
                  <ScanLine />
                  {busy === 'market' ? '正在扫描' : '扫描市场'}
                </button>
              </div>
              <h3>公开市场来源 {report ? '· ' + report.length : ''}</h3>
              {report === undefined ? (
                <p>按产品和条件检索公开网页，核对市场变化和出处。</p>
              ) : !report.length ? (
                <p>暂未找到匹配的变化。可扩大地区范围，或更换关注信号。</p>
              ) : (
                <>
                  <label>
                    筛选来源
                    <select value={filter} onChange={(e) => selectFilter(e.target.value)}>
                      <option value="">全部网站</option>
                      {[...new Set(report.map((r) => r.provider))].map((h) => (
                        <option key={h}>{h}</option>
                      ))}
                    </select>
                  </label>
                  {report
                    .filter((x) => !filter || filter === x.provider)
                    .map((s) => (
                      <article key={s.url} className="wb-block">
                        <small>{s.provider}</small>
                        <h4>{s.name}</h4>
                        <p>{s.summary}</p>
                        <div className="tr-row">
                          <a className="text-link" href={s.url} target="_blank" rel="noreferrer">
                            查看原文
                          </a>
                          <button
                            className="text-link"
                            onClick={() => props.inspect(asAccount(s), current)}
                          >
                            查看详情
                          </button>
                          <button
                            className="text-link"
                            onClick={() => {
                              setSource(s)
                              setTool('command')
                            }}
                          >
                            让 Agent 分析
                          </button>
                        </div>
                      </article>
                    ))}
                </>
              )}
            </>
          )}
          {tool === 'account' && (
            <>
              <Delegation />
              <Delegation inquiry />
              <div className="wb-block">
                <h4>Agent 与行业规划</h4>
                <p className="wb-meta">
                  <span className={(agentCheck ?? model) ? 'ready' : ''}>
                    {(agentCheck ?? model)
                      ? 'SkillRouter · ' + (agentCheck ?? model)
                      : '暂时未取得模型配置'}
                  </span>
                </p>
                <p>
                  凭据由服务端管理。Agent 与首页 AI 扩展共用每日额度，按 UTC 日期计算，每个网络地址
                  6 次，全站 30 次。普通匹配不消耗模型额度。
                </p>
                <p>{status}</p>
                <button className="tr-btn" onClick={refresh}>
                  <RefreshCw />
                  重新检查连接
                </button>
              </div>
              <label>
                默认匹配地区
                <select
                  value={region}
                  onChange={(e) => {
                    props.setRegion(e.target.value)
                    setNotice(write('region', e.target.value) ? '已保存到本机' : '未能写入本机')
                  }}
                >
                  <option value="">全球</option>
                  {regions.map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
              <div className="wb-block">
                <h4>
                  <Globe2 size={16} /> 数据与隐私
                </h4>
                <p>
                  商业目标、收藏、历史和洽谈入口保存在当前浏览器。清除站点数据会失去访问入口。洽谈消息仅供持有相应席位凭证的成员查看。
                </p>
                <button className="tr-btn soft" onClick={() => setTool('command')}>
                  <Bot />
                  打开 AI 工作台
                </button>
              </div>
            </>
          )}
          {notice && (
            <p role="status" className="wb-note">
              <Check size={15} />
              {notice}
            </p>
          )}
          {error && <p role="alert">{error}</p>}
        </div>
      </div>
    </dialog>
  )
}
function Delegation({ inquiry = false }: { inquiry?: boolean }) {
  const purpose = inquiry ? '站内询问与报名' : '发布'
  const [duration, setDuration] = useState('30')
  const [expires, setExpires] = useState<string | null>()
  const [token, setToken] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  async function change(action: 'grant' | 'revoke' | 'grant_status') {
    if (
      action === 'grant' &&
      !confirm(
        `持有令牌的 Agent 可${duration === 'ongoing' ? '持续' : `在 ${duration} 天内`}${inquiry ? '自动向站内卡片发布者发起询问或提交组队报名' : '自动公开发帖'}，直至授权失效或撤销。旧令牌同时失效。确认授权？`,
      )
    )
      return
    setBusy(true)
    setErr('')
    try {
      const result = await gallery<{ expires?: string; token?: string }>(action, {
        consent: action === 'grant',
        scope: inquiry ? 'inquiry' : 'publish',
        duration,
      })
      setExpires(result.expires || null)
      setToken(result.token || '')
    } catch (e) {
      setErr(problem(e))
    } finally {
      setBusy(false)
    }
  }
  useEffect(() => {
    void change('grant_status')
  }, [])
  return (
    <section className="wb-block">
      <h4>{inquiry ? '允许 Agent 代发站内询问与组队报名' : '接入自己的 Agent'}</h4>
      {inquiry ? (
        <p>
          独立授权。每张卡片可询问一次，每 24 小时最多 30
          次。也可代表你向队长提交简历与分成建议。不能确认分成、读取私信、发帖或发送外部邮件。
        </p>
      ) : (
        <p>
          无需令牌即可浏览、找灵感和预览。一次授权后，Agent
          可在有效期内自主发布，无需逐帖确认。令牌不能用于查看洽谈、下架或修改授权。请保留此浏览器的站点数据，以便管理授权。
        </p>
      )}
      <div className="tr-row">
        <a className="text-link" href="/tako-agent.json" target="_blank" rel="noreferrer">
          接口说明
        </a>
        <CopyButton value={location.origin + '/tako-agent.json'} label="复制接入地址" />
      </div>
      <label>
        新令牌有效期{' '}
        <select
          aria-label={purpose + '新令牌有效期'}
          value={duration}
          onChange={(e) => setDuration(e.target.value)}
        >
          <option value="30">30 天</option>
          <option value="365">1 年</option>
          <option value="ongoing">长期，直到主动撤销</option>
        </select>
      </label>
      <p>
        {expires === 'ongoing'
          ? '当前授权长期有效，可随时撤销'
          : expires
            ? purpose + '授权有效至 ' + new Date(expires).toLocaleString()
            : expires === null
              ? '尚未授权自动' + purpose
              : ''}
      </p>
      {token && (
        <div>
          <p>令牌只显示一次，请保存在 Agent 的密钥设置中。</p>
          <input aria-label={purpose + '令牌'} type="password" readOnly value={token} />
          <CopyButton value={token} label={'复制' + purpose + '令牌'} />
        </div>
      )}
      <div className="wb-buttons">
        <button
          disabled={busy || expires === undefined}
          className="tr-btn"
          onClick={() => change('grant')}
        >
          {expires ? '更换令牌' : '授权自动' + purpose}
        </button>
        {expires && (
          <button className="tr-btn" disabled={busy} onClick={() => change('revoke')}>
            撤销授权
          </button>
        )}
      </div>
      {err && <p role="alert">{err}</p>}
    </section>
  )
}
