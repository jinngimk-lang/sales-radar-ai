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
type Suggestion = {
  stage: number
  title: string
  why: string
  note?: string
  description?: string
  headline?: string
  retained?: boolean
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
  onIdea,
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
  onIdea: (stage: number, line: string) => void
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
  type Topic = {
    id: string
    title: string
    source: string
    url: string
    date: string
    why: string
    stage: number
    category: string
    automatic?: boolean
  }
  const [news, update] = useState<{ checked: number; available: string[]; items: Topic[] }>()
  const [choice, pick] = useState('')
  const [tick, reload] = useState(0)
  const [newsFor, setNewsFor] = useState('')
  useEffect(() => {
    setNewsFor('')
    update(undefined)
    pick('')
    if (!product.trim()) return
    const stop = new AbortController()
    const timer = setTimeout(() => {
      api<{ checked: number; available: string[]; items: Topic[] }>(
        'inspiration',
        { term: product },
        stop.signal,
      )
        .then((r) => {
          if (!stop.signal.aborted) {
            setNewsFor(product)
            update(r)
            pick(r.items.find((t) => t.automatic)?.id || '')
          }
        })
        .catch(() => {
          if (!stop.signal.aborted) {
            setNewsFor(product)
            update({ checked: 0, items: [], available: [] })
          }
        })
    }, 650)
    return () => {
      stop.abort()
      clearTimeout(timer)
    }
  }, [product, tick])
  const chosen = news?.items.find((t) => t.id === choice)
  const idea = chosen?.stage ?? localPick(product, role)
  const label = role === 'seller' ? '新品' : role === 'buyer' ? '寻找货源' : '渠道合作'
  useEffect(() => {
    if (product.trim() && news) onIdea(idea, lines[idea])
  }, [news, idea, cover, role])
  const [context, save] = useState('')
  const scope = JSON.stringify([product, role, choice, channel, tone, projectKind])
  const turns = context === scope ? history : []
  const signature = JSON.stringify([scope, draft, stage])
  const latest = useRef({ signature, cover })
  latest.current = { signature, cover }
  const [tip, notice] = useState('')
  const autoStarted = useRef(false)
  useEffect(() => {
    if (
      !autoPolish ||
      autoStarted.current ||
      busy ||
      !cover ||
      !product.trim() ||
      !news ||
      newsFor !== product
    )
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
    if (!product.trim() || busy || !news) return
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
        apply(suggestion.stage, suggestion.title)
        polish(suggestion)
        notice(
          suggestion.retained
            ? '已更新标题和随笔，合作说明保留原文或采用基础草稿。请核对后发布。'
            : '已更新标题、随笔和合作说明。可在发布文案处撤销。',
        )
      } else notice('草稿有新改动，已保留手写内容。')
      set('')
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
        TAKO Agent · 封面与文案
      </b>
      <p>{!product.trim() ? '输入产品名后自动推荐场景。' : stages[idea] + ' · ' + lines[idea]}</p>
      {photo && (
        <p className="fine">
          本机分析 · {photo}
          {photo.endsWith('有背景') && stage >= 0 && '。建议换用透明底商品图，避免遮住布景。'}
        </p>
      )}
      {product.trim() && (
        <button
          className="text-link"
          type="button"
          onClick={() => apply(idea, (label + '｜' + product + '，' + lines[idea]).slice(0, 64))}
        >
          套用推荐场景和标题
        </button>
      )}
      {product.trim() && (
        <div className="news-hooks">
          {!news ? (
            <p>正在筛选近 7 天的报道…</p>
          ) : (
            <>
              <p>
                {news.checked
                  ? news.available.join('、') + ' · 筛选了 ' + news.checked + ' 条近期报道'
                  : '近期报道暂不可用'}{' '}
                <button className="text-link" type="button" onClick={() => reload(tick + 1)}>
                  刷新
                </button>
              </p>
              {news.checked > 0 && !news.items.length && (
                <p>暂时没有足够相关的热点，建议采用常规场景。</p>
              )}
              {!!news.items.length && !choice && !news.items.some((t) => t.automatic) && (
                <p>只有间接关联的灵感，默认使用产品本身。可手动选一个场景。</p>
              )}
              {news.items.map((t) => (
                <button
                  type="button"
                  key={t.id}
                  onClick={() => {
                    pick(t.id)
                    apply(t.stage)
                  }}
                  aria-pressed={choice === t.id}
                >
                  {t.category} · {stages[t.stage]}
                </button>
              ))}
              {news.items.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    pick('')
                    apply(localPick(product, role))
                  }}
                  aria-pressed={!choice}
                >
                  不结合热点
                </button>
              )}
              {chosen && (
                <>
                  <p>
                    <a className="text-link" target="_blank" href={chosen.url} rel="noreferrer">
                      {chosen.title}
                    </a>
                  </p>
                  <small>
                    {chosen.source} · {new Date(chosen.date).toLocaleDateString()} 报道
                  </small>
                  <p>{chosen.why}</p>
                </>
              )}
            </>
          )}
        </div>
      )}
      <div>
        <h4>标题、随笔与合作说明</h4>
        {turns.map(({ q, answer }, i) => (
          <section key={i}>
            <p>{q}</p>
            <strong>{answer.title}</strong>
            <p>{answer.why}</p>
            {answer.headline && <b>{answer.headline}</b>}
            <Note text={answer.note} />
            {answer.description && <p>{answer.description}</p>}
            <button
              type="button"
              className="tr-btn"
              onClick={() => {
                apply(answer.stage, answer.title)
                polish(answer)
              }}
            >
              采用「{stages[answer.stage]}」和文案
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
          disabled={!product.trim() || busy || !news}
          onClick={ask}
        >
          {busy ? '润色中…' : turns.length ? '继续讨论' : '一键创作与润色'}
        </button>
        {tip && <p role="status">{tip}</p>}
        <p className="fine">
          每次提问使用一次模型额度，提交品名、草稿、身份、偏好、图片色调与构图描述及所选报道。
          {cover ? '润色不发送原图和 Logo。' : '不会自动发布。'}
        </p>
        {err && <p role="alert">{err}</p>}
      </div>
    </div>
  )
}
