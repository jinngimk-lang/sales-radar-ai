import { useState, useEffect, useRef } from 'react'
import { Bot } from 'lucide-react'
import { type Role } from './planner'
import { api } from './components'
import { Note } from './CardContent'
import { problem } from './publishing'

export const stages = [
  '环地轨道',
  '霓虹雨夜',
  '雪山列车',
  '雨林遗迹',
  '虚拟主播',
  '等第二杯',
  '猫店长',
  '海上列车',
  '沙海巨兽',
  '企鹅车队',
  '屋顶首映',
  '机器人工坊',
]
export const lines = [
  '出发去月球，只能带一样东西',
  '霓虹亮起，谁还在用老办法',
  '列车穿过雪山，早餐刚好送到',
  '探险队的最后一件装备',
  '主播把镜头留给了它',
  '雨停之前，留住第二杯的温度',
  '店长要亲自验货',
  '这个靠窗的位置，留给了行李',
  '谁把沙漠里的大家伙引来了',
  '最后一圈，维修站等它上场',
  '今晚的首映，主角是你的作品',
  '第一位试用者，自己也会组装',
]
export function localPick(s: string, r: Role) {
  const match = (
    [
      [/软件|应用|设计作品|视频|摄影|插画|SaaS|app\b|网站|助手|短片|独立开发/i, 10],
      [/智能硬件|人形机器人|机械臂|机器人|具身|传感器|电路板|robot|sensor/i, 11],
      [/咖啡|可可|饮品|coffee|cocoa/i, 5],
      [/食品|饼干|零食|宠物|抹茶|茶叶|cookie|snack/i, 6],
      [/车|轮胎|轴承|机械|齿轮|电机|bearing|motor/i, 9],
      [/香|护肤|美妆|perfume/i, 8],
      [/旅行|箱|背包|bag|case/i, 7],
      [/户外|水杯|帐篷|杯|运动|hiking|bottle/i, 3],
      [/电池|光伏|芯片|太阳|solar|battery/i, 0],
      [/耳机|音响|手机|灯|耳麦|headphone/i, 1],
    ] as [RegExp, number][]
  ).find(([pattern]) => pattern.test(s))
  return match?.[1] ?? (r === 'buyer' ? 6 : r === 'broker' ? 2 : 4)
}
// A small local sample gives layout/lighting cues. Never send the actual image.
function inspectPhoto(src: string, done: (text: string) => void) {
  const img = new Image()
  img.onload = () => {
    const sample = document.createElement('canvas')
    sample.width = sample.height = 32
    const ctx = sample.getContext('2d')
    if (!ctx) return
    ctx.drawImage(img, 0, 0, 32, 32)
    const { data } = ctx.getImageData(0, 0, 32, 32)
    let pixels = 0,
      light = 0,
      warmth = 0
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 100) continue
      pixels++
      light += data[i] * 0.21 + data[i + 1] * 0.72 + data[i + 2] * 0.07
      warmth += data[i] - data[i + 2]
    }
    if (!pixels) return done('图片全透明')
    const ratio = img.naturalWidth / img.naturalHeight
    done(
      [
        ratio > 1.15 ? '横图' : ratio < 0.87 ? '竖图' : '近方形',
        light / pixels > 180 ? '明亮' : light / pixels < 87 ? '深色' : '中间调',
        warmth / pixels > 22 ? '暖调' : warmth / pixels < -22 ? '冷调' : '中性调',
        pixels < 980 ? '带透明区域' : '有背景',
      ].join(' · '),
    )
  }
  img.src = src
  return () => {
    img.onload = null
  }
}
type Topic = {
  id: string
  category: string
  source: string
  url: string
  date: string
  title: string
}
type Brief = {
  checked: number
  available: string[]
  items: Topic[]
  scanId?: string
  checkedAt?: string
  missing?: string[]
}
type Suggestion = {
  stage: number
  title: string
  why: string
  note?: string
  description?: string
  headline?: string
  retained?: boolean
  scene?: string
  reference?: Topic
  jobs?: string[]
}
export function SceneCoach({
  product,
  role,
  cover,
  stage,
  apply,
  draft,
  channel,
  tone,
  projectKind,
  revision,
  hasMedia,
  onRender,
  rendering,
  blocked,
  onJobs,
  polish,
  onBusy,
  autoPolish,
  consume,
}: {
  autoPolish: boolean
  consume: () => void
  onBusy: (v: boolean) => void
  draft: { title: string; note: string; description: string }
  channel: string
  tone: string
  projectKind: string
  revision: number
  hasMedia: boolean
  onRender: (scene: string, market: string, pin: string) => void
  onJobs: (jobs: string[]) => void
  rendering: boolean
  blocked: boolean
  polish: (x: Suggestion) => void
  product: string
  role: Role
  cover?: string
  stage: number
  apply: (i: number, t?: string) => void
}) {
  const [photo, describe] = useState('')
  useEffect(() => {
    describe('')
    if (cover) return inspectPhoto(cover, describe)
  }, [cover])
  const [question, set] = useState('')
  const [history, record] = useState<{ q: string; answer: Suggestion }[]>([])
  const [busy, wait] = useState(false)
  const [err, alert] = useState('')
  const [market, setMarket] = useState('CN')
  const [audience, setAudience] = useState('')
  const [news, update] = useState<Brief>()
  const [visual, setVisual] = useState('')
  const handEdited = useRef(false)
  const [pin, setPin] = useState('')
  const [choice, pick] = useState('')
  const [tick, reload] = useState(0)
  const subject = product.trim() || (hasMedia ? '上传作品' : '')
  const scanKey = JSON.stringify([subject, market, tick, revision])
  const [newsFor, setNewsFor] = useState('')
  useEffect(() => {
    update(undefined)
    pick('')
    if (!handEdited.current) setVisual('')
    setPin('')
    if (!subject) return
    const stop = new AbortController()
    const timer = setTimeout(
      () => {
        api<Brief>(
          'inspiration',
          { term: subject, market },
          AbortSignal.any([stop.signal, AbortSignal.timeout(16000)]),
        )
          .then((r) => {
            if (!stop.signal.aborted) {
              update(r)
              setNewsFor(scanKey)
            }
          })
          .catch(() => {
            if (!stop.signal.aborted) {
              update({ checked: 0, available: [], items: [] })
              setNewsFor(scanKey)
            }
          })
      },
      cover && !product.trim() ? 0 : 440,
    )
    return () => {
      stop.abort()
      clearTimeout(timer)
    }
  }, [scanKey])
  const ready = !!news?.items.length && scanKey === newsFor
  const chosen = news?.items.find((t) => t.id === choice)
  const [context, save] = useState('')
  const scope = JSON.stringify([
    product,
    role,
    choice,
    channel,
    tone,
    projectKind,
    market,
    tick,
    revision,
    audience,
  ])
  const turns = context === scope ? history : []
  const signature = JSON.stringify([scope, draft, stage])
  const latest = useRef({ signature, cover })
  latest.current = { signature, cover }
  const [tip, notice] = useState('')
  const autoStarted = useRef(false)
  useEffect(() => {
    if (!autoPolish) autoStarted.current = false
  }, [autoPolish])
  useEffect(() => {
    if (!autoPolish || autoStarted.current || busy || !cover || !product.trim() || !news || !ready)
      return
    // Wait for the locally suggested draft and selected setting to settle.
    const timer = setTimeout(() => {
      if (autoStarted.current) return
      autoStarted.current = true
      consume()
      void ask()
    }, 450)
    return () => clearTimeout(timer)
  }, [autoPolish, cover, newsFor, signature, news, busy])
  async function ask() {
    if (!product.trim() || busy || !ready) return
    if (autoPolish) consume()
    const q = question.trim() || '结合产品、场景和相关报道，一次创作标题、图文随笔和合作说明'
    alert('')
    wait(true)
    onBusy(true)
    notice('')
    try {
      const suggestion = await api<Suggestion>(
        'creative',
        {
          role,
          term: product,
          inspiration: choice,
          live: true,
          market,
          audience,
          channel,
          tone,
          projectKind,
          draft,
          stage,
          photo,
          question: q,
          history: turns.slice(-2),
        },
        AbortSignal.timeout(94000),
      )
      record([...turns, { q, answer: suggestion }].slice(-4))
      save(scope)
      if (latest.current.signature === signature && latest.current.cover === cover) {
        if (!handEdited.current) setVisual(suggestion.scene || '')
        setPin(suggestion.reference?.id || '')
        if (suggestion.jobs) onJobs(suggestion.jobs)
        apply(suggestion.stage, suggestion.title)
        polish(suggestion)
        notice(
          suggestion.retained
            ? '已更新标题和随笔，合作说明保留原文或采用基础草稿。请核对后发布。'
            : '已更新标题、随笔和合作说明。可在发布文案处撤销。',
        )
      } else notice('草稿有新改动，已保留手写内容。')
      if (latest.current.signature === signature) set('')
    } catch (e) {
      alert(problem(e))
    } finally {
      wait(false)
      onBusy(false)
    }
  }
  return (
    <div className="coach">
      <b>
        <Bot size={18} />
        创作室
      </b>
      <p className="fine">换图重搜，创作前复核。检索只用公开话题。</p>
      <label>
        热点地区
        <select
          disabled={busy || rendering}
          value={market}
          onChange={(e) => setMarket(e.target.value)}
          aria-label="热点地区"
        >
          <option value="CN">中国大陆</option>
          <option value="HK">中国香港</option>
          <option value="JP">日本</option>
          <option value="US">美国</option>
        </select>
      </label>
      <label>
        希望打动谁
        <input
          maxLength={100}
          value={audience}
          onChange={(e) => setAudience(e.target.value)}
          placeholder="例如，有仓库改造项目的集成商，不填客户姓名"
        />
      </label>
      {photo && <p className="fine">本机分析 · {photo}</p>}
      {subject && (
        <div className="news-hooks">
          <div role="status">
            {newsFor !== scanKey || !news ? (
              '正在检索近 48 小时的报道…'
            ) : ready ? (
              <>
                查到 {news.checked} 条 ·{' '}
                {news.checkedAt && new Date(news.checkedAt).toLocaleString()} 更新
              </>
            ) : (
              '暂时没有可核验的话题。保留草稿，可手写或稍后重试。'
            )}
          </div>
          <button
            type="button"
            disabled={!news || busy || blocked}
            onClick={() => reload(tick + 1)}
          >
            重新检索
          </button>
          {news?.missing?.length ? <p>暂无有效结果或连接失败 · {news.missing.join('、')}</p> : null}
          {ready && (
            <details>
              <summary>灵感来源 · {chosen?.title || '交给 Agent 挑选'}</summary>
              <p className="fine">
                以下为近期报道，不能证明热度排名或本地排片。无合适话题时只讲产品。
              </p>
              {chosen && (
                <button
                  type="button"
                  onClick={() => {
                    pick('')
                    setPin('')
                    if (!handEdited.current) setVisual('')
                  }}
                >
                  交给 Agent 挑选
                </button>
              )}
              {news?.items.map((t) => (
                <div key={t.id} className="trend-option">
                  <button
                    type="button"
                    disabled={busy || rendering}
                    aria-pressed={choice === t.id}
                    onClick={() => {
                      pick(t.id)
                      if (!handEdited.current) setVisual('')
                      setPin('')
                    }}
                  >
                    {t.category === '院线' ? '影视报道' : t.category} · {t.title}
                  </button>
                  <a href={t.url} target="_blank" rel="noreferrer">
                    {t.source} · {new Date(t.date).toLocaleString()} ↗
                  </a>
                </div>
              ))}
            </details>
          )}
        </div>
      )}
      <div>
        <h4>创作偏好</h4>
        {turns.map(({ q, answer }, i) => (
          <section key={i}>
            <p>{q}</p>
            <strong>{answer.title}</strong>
            <p>{answer.why}</p>
            {answer.reference ? (
              <a href={answer.reference.url} target="_blank" rel="noreferrer">
                灵感出处 · {answer.reference.title}
              </a>
            ) : (
              <p>按产品创作，未引用热点</p>
            )}
            {answer.jobs && (
              <button type="button" className="tr-btn" onClick={() => onJobs(answer.jobs!)}>
                查看分工建议 · {answer.jobs.join(' / ')}
              </button>
            )}
            {answer.headline && <b>{answer.headline}</b>}
            <Note text={answer.note} />
            {answer.description && <p>{answer.description}</p>}
            <button
              type="button"
              className="tr-btn"
              onClick={() => {
                setVisual(answer.scene || '')
                setPin(answer.reference?.id || '')
                apply(answer.stage, answer.title)
                polish(answer)
              }}
            >
              恢复这版文案和构图
            </button>
          </section>
        ))}
        <textarea
          disabled={busy}
          value={question}
          rows={2}
          maxLength={400}
          onChange={(e) => set(e.target.value)}
          aria-label="创意偏好"
          placeholder="例如，想要有电影感，换个更好笑的梗"
        />
        <button
          type="button"
          className="tr-btn soft"
          disabled={!product.trim() || busy || !ready || blocked}
          onClick={ask}
        >
          {busy ? '润色中…' : turns.length ? '继续讨论' : '一键创作与润色'}
        </button>
        {tip && <p role="status">{tip}</p>}
        <p className="fine">
          提问用一次文字额度，发送草稿、品名、受众、身份、偏好、图片特征与候选报道。
          {cover ? '润色不发送原图和 Logo。' : '不会自动发布。'}
        </p>
        {cover && (
          <div className="visual-brief">
            <label>
              原创场景构图
              <textarea
                aria-label="原创场景构图"
                disabled={rendering}
                placeholder="可直接写想法，或让创作室结合最新话题和首图构思"
                value={visual}
                rows={4}
                maxLength={500}
                onChange={(e) => {
                  handEdited.current = !!e.target.value
                  setVisual(e.target.value)
                }}
              />
            </label>
            <p className="fine">
              将首图、品名、构图和公开报道标题发送给
              SkillRouter。每次生成使用一张图片额度。保留原图。
            </p>
            <button
              type="button"
              className="tr-btn blue"
              disabled={!ready || blocked || busy || !product.trim()}
              onClick={() =>
                onRender(
                  visual.trim() ||
                    [audience, question].filter(Boolean).join(' ').trim().slice(0, 500) ||
                    '以首图产品的真实用途为中心，自主构思原创场景，只选择与用途自然契合的话题。',
                  market,
                  pin || choice,
                )
              }
            >
              {rendering ? '正在生成场景…' : '用首图生成原创场景'}
            </button>
          </div>
        )}
        {err && <p role="alert">{err}</p>}
      </div>
    </div>
  )
}
