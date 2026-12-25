import { useState, useRef, useLayoutEffect, useEffect, type ReactNode, type FormEvent } from 'react'
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  SlidersHorizontal,
  Images,
  Plus,
  X,
  ChevronDown,
  ScanLine,
  Camera,
  Check,
} from 'lucide-react'
import { CopyButton, DetailBody, read, write } from './components'
import { plan, type Plan, type Role, roles } from './planner'
import { draftFor, faces, faceTitles, setting, renderViews, viewNote } from './studio'
import { pictures, slots, type Listing, gallery, resize, problem } from './publishing'
import './gallery.css'

import { art, editorials, cardSlug, type Pair, type Story } from './editorials'
import { stages, SceneCoach, localPick, lines } from './SceneCoach'
const industries = [
  '精品咖啡',
  '工业制造',
  '新能源',
  '家居设计',
  '户外生活',
  '食品原料',
  '软件与服务',
  '内容创作',
  '机器人与硬件',
  '其他',
]
const labels = { seller: '卖家供应', buyer: '买家求购', broker: '中间商撮合' }
function cardLink(item: Story, stage: number) {
  const url = new URL('/app/home', location.origin)
  url.searchParams.set('card', cardSlug(item))
  if (item.tag === '创意示例' && stage !== item.stage) url.searchParams.set('scene', String(stage))
  return url.href
}
function story(post: Listing): Story {
  const slides = post.slots.map((s, i): [string, string] => [
    post.freePhotos ? '原图 ' + (i + 1) : pictures[s],
    '/api/trade/photo?id=' + post.id + '&slot=' + s,
  ])
  return {
    id: post.id,
    views: post.hasViews
      ? faces.map((slot) => '/api/trade/photo?id=' + post.id + '&slot=' + slot)
      : undefined,
    logo: post.branded ? '/api/trade/photo?id=' + post.id + '&slot=logo' : undefined,
    post,
    title: post.title,
    product: post.product,
    category: '社区发布',
    author: post.byline,
    tag: labels[post.role],
    cover: slides[0][1],
    slides,
    stage: post.stage,
    scale: post.scale,
  }
}
function Stage({
  src,
  index,
  size = 37,
  logo,
  headline,
}: {
  src: string
  index: number
  size?: number
  logo?: string
  headline?: string
}) {
  return (
    <span
      className={'scene scene-' + index}
      style={{
        backgroundImage:
          index < 0 ? 'none' : 'url(' + art(index > 9 ? 'studio' : 'stage' + index) + ')',
      }}
    >
      {index < 0 ? (
        <img className="raw-photo" src={src} alt="原图" />
      ) : (
        <i style={{ width: size + '%' }}>
          <img alt="场景中的商品" src={src} />
        </i>
      )}
      {headline && index >= 0 && <span className="cover-headline">{headline}</span>}
      {logo && (
        <span className="brand-slot">
          {logo === 'orbit' ? (
            <b>
              ORBIT<small>COFFEE</small>
            </b>
          ) : (
            <img alt="品牌 Logo" src={logo} />
          )}
        </span>
      )}
    </span>
  )
}
function Sheet({
  title,
  close,
  children,
  kind = '',
}: {
  title: string
  close: () => void
  children: ReactNode
  kind?: string
}) {
  const d = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = d.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={d}
      aria-label={title}
      className={'story-sheet ' + kind}
      onCancel={close}
      onClick={(e) => {
        if (e.target === d.current) close()
      }}
    >
      <div className="sheet-grid">
        <button className="sheet-close" onClick={close} aria-label="关闭详情">
          <X size={20} />
        </button>
        {children}
      </div>
    </dialog>
  )
}
function Viewer({ item, stage }: { item: Story; stage: number }) {
  const [slide, set] = useState(0)
  const [large, zoom] = useState(false)
  const start = useRef<[number, number]>()
  const [showStage, toggle] = useState(false)
  const extra = [
    ...(item.slides || []),
    ...(item.views || []).map((src, i): [string, string] => [faceTitles[i], src]),
  ]
  const hasCover = stage >= 0 || !extra.length || !!item.logo
  const images = hasCover
    ? [[stage < 0 && item.logo ? '品牌封面' : '场景示意', item.cover], ...extra]
    : extra
  const offset = slide - (hasCover ? 1 : 0)
  const ai = !!item.views && offset >= (item.slides?.length || 0)
  const alternate = offset >= 0 && !!item.post?.freePhotos
  const alternateStage = setting(
    item.product,
    item.post?.role || 'seller',
    stage,
    ai ? offset - (item.slides?.length || 0) : offset,
  )
  const move = (dir: number) => {
    zoom(false)
    set((i) => Math.max(0, Math.min(i + dir, images.length - 1)))
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (
        (e.target as HTMLElement)?.closest('input,textarea,select') ||
        document.querySelectorAll('dialog[open]').length !== 1
      )
        return
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') move(e.key === 'ArrowLeft' ? -1 : 1)
    }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [images.length])
  return (
    <div
      className="stage-view"
      onTouchStart={(e) => (start.current = [e.touches[0].clientX, e.touches[0].clientY])}
      onTouchEnd={(e) => {
        if (!start.current) return
        const dx = e.changedTouches[0].clientX - start.current[0]
        if (
          Math.abs(dx) > 38 &&
          Math.abs(dx) > Math.abs(e.changedTouches[0].clientY - start.current[1])
        )
          move(dx > 0 ? -1 : 1)
        start.current = undefined
      }}
    >
      <button
        className={'slide-content ' + (large ? 'zoomed' : '')}
        onClick={() => zoom(!large)}
        aria-label={large ? '还原图片' : '放大图片'}
      >
        {alternate && showStage ? (
          <Stage src={images[slide][1]} index={alternateStage} size={item.scale} logo={item.logo} />
        ) : slide === 0 && (stage >= 0 || item.logo) ? (
          <Stage
            src={item.cover}
            index={stage}
            size={item.scale}
            logo={item.logo}
            headline={item.post?.headline}
          />
        ) : (
          <img alt={images[slide][0]} src={images[slide][1]} />
        )}
      </button>
      <span className="slide-count">
        {ai && 'AI 推测 · '}
        {images[slide][0]} {images.length > 1 && slide + 1 + ' / ' + images.length}
      </span>
      {alternate && (
        <button
          type="button"
          className="view-mode"
          aria-pressed={showStage}
          onClick={() => {
            toggle(!showStage)
            zoom(false)
          }}
        >
          {showStage ? (ai ? '查看 AI 视图' : '查看原图') : '趣味场景'}
        </button>
      )}
      {slide > 0 && (
        <button aria-label="上一张" className="slide-prev" onClick={() => move(-1)}>
          <ChevronLeft />
        </button>
      )}
      {slide < images.length - 1 && (
        <button aria-label="下一张" className="slide-next" onClick={() => move(1)}>
          <ChevronRight />
        </button>
      )}
      {images.length > 1 && (
        <div className="slide-picks">
          {images.map(([name], i) => (
            <button
              key={i}
              aria-pressed={i === slide}
              onClick={() => {
                set(i)
                zoom(false)
              }}
            >
              {i === 0 && hasCover
                ? '封面'
                : item.views && i >= images.length - 3
                  ? 'AI ' + name
                  : name}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
function Scenes({
  value,
  onChange,
  original = false,
}: {
  value: number
  onChange: (v: number) => void
  original?: boolean
}) {
  return (
    <div className="scene-picks">
      {(original
        ? [-1, 4, 5, 10, 11, 6, 7, 8, 9, 0, 1, 2, 3]
        : [4, 5, 10, 11, 6, 7, 8, 9, 0, 1, 2, 3]
      ).map((i) => (
        <button type="button" key={i} onClick={() => onChange(i)} aria-pressed={value === i}>
          {i >= 10 ? (
            <span className={'studio-thumb scene-' + i} />
          ) : i >= 0 ? (
            <img alt="" src={art('stage' + i)} />
          ) : (
            <Camera />
          )}
          {stages[i] || '原图'}
        </button>
      ))}
    </div>
  )
}
type Props = {
  mode: 'home' | 'search' | 'saved'
  product: string
  role: Role
  publishing: boolean
  close: () => void
  publish: () => void
  search: (s: string, role: Role) => void
  save: (p: Pair) => void
  saved: (p: Pair) => boolean
  room: (p: Plan) => void
  ask: (p: Pair) => void
}
export function Gallery(props: Props) {
  const { mode, role } = props
  const [selected, open] = useState<Story>()
  const [stage, setStage] = useState(0)
  const [category, filter] = useState('推荐')
  const [industry, setIndustry] = useState('')
  const [posts, setPosts] = useState<Story[]>([])
  const [bookmarks, mark] = useState<string[]>(() => read('stories', []))
  const [muted, hide] = useState<string[]>(() => read('hidden-posts', []))
  const [refresh, reload] = useState(0)
  const [page, next] = useState(0)
  const [more, hasMore] = useState(false)
  const [busy, wait] = useState(false)
  const [error, warn] = useState('')
  const [issue, notify] = useState('')
  const [sending, send] = useState(false)
  const [contact, ask] = useState(false)
  const mine = category === '我的发布' && mode === 'home'
  const query = mode === 'search' ? props.product : ''
  useEffect(() => {
    filter('推荐')
    setIndustry('')
    next(0)
    open(undefined)
  }, [mode, query])
  useEffect(() => {
    let live = true
    if (mode === 'saved' && !bookmarks.length) {
      setPosts([])
      return
    }
    wait(true)
    warn('')
    gallery<{ items: Listing[]; more: boolean }>('list', {
      page,
      query,
      mine,
      topic: mode === 'home' ? industry : '',
      ids: mode === 'saved' ? bookmarks : undefined,
    })
      .then((r) => {
        if (!live) return
        const list = r.items.map(story)
        setPosts((old) =>
          page === 0 ? list : [...new Map([...old, ...list].map((x) => [x.id, x])).values()],
        )
        hasMore(r.more)
      })
      .catch(() => {
        if (live) {
          warn('社区发布暂时无法同步')
          setPosts([])
        }
      })
      .finally(() => {
        if (live) wait(false)
      })
    return () => {
      live = false
    }
  }, [refresh, page, query, mine, mode, industry])
  const pick = (x: Story) => {
    notify('')
    ask(false)
    setStage(x.stage ?? -1)
    open(x)
  }
  const [shared, setShared] = useState(() => {
    const params = new URLSearchParams(location.search)
    return !params.has('tool') && !location.hash && mode === 'home' ? params.get('card') : null
  })
  const [linkError, setLinkError] = useState('')
  useEffect(() => {
    if (!shared || mode !== 'home' || props.publishing) return
    let active = true
    const params = new URLSearchParams(location.search)
    const reveal = (item?: Story, error = '这张卡片已下架或链接无效。') => {
      if (!active) return
      if (!item || muted.includes(item.id)) setLinkError(error)
      else {
        pick(item)
        const override = Number(params.get('scene') ?? -1)
        if (item.tag === '创意示例' && Number.isInteger(override) && stages[override])
          setStage(override)
      }
      setShared(null)
      params.delete('card')
      params.delete('scene')
      history.replaceState(history.state, '', location.pathname + (params.size ? '?' + params : ''))
    }
    const example = editorials.find((item) => cardSlug(item) === shared)
    if (example || !/^[a-f0-9-]{36}$/.test(shared)) reveal(example)
    else
      gallery<{ items: Listing[] }>('list', { ids: [shared] })
        .then(({ items }) => reveal(items[0] ? story(items[0]) : undefined))
        .catch(() => reveal(undefined, '暂时无法加载分享的卡片，请重新打开链接。'))
    return () => {
      active = false
    }
  }, [shared, mode, props.publishing])
  const isSaved = (x: Story) => (x.pair ? props.saved(x.pair) : bookmarks.includes(x.id))
  function save(x: Story) {
    if (x.pair) return props.save(x.pair)
    const ids = isSaved(x)
      ? bookmarks.filter((k) => k !== x.id)
      : [x.id, ...bookmarks].slice(0, 200)
    mark(ids)
    write('stories', ids)
  }
  const community = posts.filter(
    (x) =>
      !muted.includes(x.id) &&
      (!mine || x.post?.mine) &&
      (mode !== 'home' || !industry || x.post?.topic === industry),
  )
  const pool =
    mode === 'home'
      ? category === '推荐'
        ? [...community, ...editorials.filter((x) => !industry || x.category === industry)]
        : community
      : mode === 'search'
        ? community
        : [...community, ...editorials.filter((x) => !x.pair)].filter(isSaved)
  const grid = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (!grid.current) return
    const observer = new ResizeObserver((entries) => {
      for (const { target } of entries) {
        const el = target as HTMLElement
        el.style.gridRowEnd = 'span ' + Math.ceil(el.getBoundingClientRect().height)
      }
    })
    for (const el of grid.current.children) observer.observe(el)
    return () => observer.disconnect()
  }, [pool.map((x) => x.id).join('|')])
  const item = selected
  const p = item && plan(item.product, role)
  function run(s: string, r: Role) {
    open(undefined)
    props.search(s, r)
  }
  async function action(a: string, data = {}) {
    if (!item || sending) return
    notify('')
    send(true)
    try {
      await gallery(a, { ...data, id: item.id })
      if (a === 'ask') {
        ask(false)
        notify('已提交询问。对方接受后，可在洽谈室继续交流。')
      } else {
        if (a === 'report') {
          const ids = [item.id, ...muted]
          hide(ids)
          write('hidden-posts', ids)
        }
        open(undefined)
        next(0)
        reload((n) => n + 1)
      }
    } catch (e) {
      notify(problem(e))
    } finally {
      send(false)
    }
  }
  const [preset, setPreset] = useState<{ product: string; stage: number }>()
  const studio = (i: number) => {
    setPreset({ product: item?.product || '', stage: i })
    open(undefined)
    props.publish()
  }
  const bookmark = (x: Story) => (
    <button
      className={'story-save ' + (isSaved(x) ? 'filled' : '')}
      aria-label={(isSaved(x) ? '取消收藏 ' : '收藏 ') + x.title}
      onClick={() => save(x)}
    >
      <Bookmark size={19} fill={isSaved(x) ? 'currentColor' : 'none'} />
    </button>
  )
  return (
    <>
      {mode === 'home' && (
        <div className="channel-bar">
          <div className="channels" role="group" aria-label="内容来源">
            {['推荐', '社区发布', '我的发布'].map((c) => (
              <button
                key={c}
                aria-pressed={category === c}
                onClick={() => {
                  filter(c)
                  next(0)
                  setIndustry('')
                }}
              >
                {c}
              </button>
            ))}
          </div>
          <label className="feed-topic">
            <SlidersHorizontal size={15} />
            <select
              aria-label="行业筛选"
              value={industry}
              onChange={(e) => {
                setIndustry(e.target.value)
                next(0)
              }}
            >
              <option value="">全部行业</option>
              {industries.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
            <ChevronDown size={14} />
          </label>
        </div>
      )}
      {mode !== 'home' && !!pool.length && (
        <h3 className="substories">{mode === 'search' ? '相关发布' : '收藏的图文'}</h3>
      )}
      {linkError && mode === 'home' && (
        <p role="status" className="feed-info">
          {linkError}{' '}
          <button className="text-link" onClick={() => setLinkError('')}>
            知道了
          </button>
        </p>
      )}
      {error && mode !== 'saved' && (
        <p className="feed-info">
          {error}{' '}
          <button className="text-link" onClick={() => reload((n) => n + 1)}>
            重试
          </button>
        </p>
      )}
      {pool.length > 0 && (
        <div className="waterfall" ref={grid}>
          {pool.map((x, index) => (
            <article key={x.id} className="story-card">
              <button
                className="poster"
                onClick={() => pick(x)}
                style={{
                  aspectRatio:
                    x.cover === art('lab')
                      ? '.8'
                      : x.stage !== undefined && x.stage >= 0
                        ? x.stage >= 4
                          ? '.80'
                          : '1'
                        : String(
                            [0.87, 1.1, 0.81, 1, 0.88, 1.05, 0.9, 0.93, 1.17, 0.88][index % 10],
                          ),
                }}
              >
                {x.stage !== undefined && (x.stage >= 0 || x.logo) ? (
                  <Stage
                    src={x.cover}
                    index={x.stage}
                    size={x.scale}
                    logo={x.logo}
                    headline={x.post?.headline}
                  />
                ) : (
                  <img loading={index < 10 ? 'eager' : 'lazy'} alt={x.title} src={x.cover} />
                )}
                <span className="post-tag">
                  {x.tag}
                  {x.post?.automated ? ' · Agent' : ''}
                </span>
                {x.slides && !x.logo && <Images className="multi" size={18} />}
                {(!x.post || x.stage !== -1) && <span className="illustrated">场景示意</span>}
              </button>
              <button className="story-title" onClick={() => pick(x)}>
                {x.title}
              </button>
              <div className="author-line">
                {x.pair?.a.image ? (
                  <img src={x.pair.a.image} alt="" />
                ) : x.post || x.pair ? (
                  <i>{x.author.slice(0, 1)}</i>
                ) : (
                  <img className="tako-author" src="/tako.png" alt="TAKO" />
                )}
                <span>{x.author}</span>
                {bookmark(x)}
              </div>
            </article>
          ))}
        </div>
      )}
      {mode === 'home' && !pool.length && !busy && !error && (
        <div className="blank">
          <Camera />
          <h3>{industry ? '该行业暂无发布' : mine ? '你还没有发布图文' : '社区暂无发布'}</h3>
          {industry && (
            <button
              className="tr-btn"
              onClick={() => {
                setIndustry('')
                next(0)
              }}
            >
              清除筛选
            </button>
          )}
          <button className="tr-btn blue" onClick={() => studio(-1)}>
            发布供需
          </button>
        </div>
      )}
      {more && !busy && (
        <button className="tr-btn more" onClick={() => next((n) => n + 1)}>
          更多发布
        </button>
      )}
      {item && p && (
        <Sheet title={item.title} close={() => open(undefined)}>
          <Viewer key={stage} item={item} stage={stage} />
          <div className="story-info">
            <div className="tr-between">
              <b>
                {item.tag} · {item.product}
                {item.post?.automated ? ' · Agent 代发' : ''}
              </b>
              <div className="card-tools">
                <CopyButton value={cardLink(item, stage)} label="复制链接" />
                {!item.pair && bookmark(item)}
              </div>
            </div>
            <h2>{item.title}</h2>
            {item.pair ? (
              <DetailBody
                {...item.pair}
                close={() => open(undefined)}
                saved={isSaved(item)}
                toggle={() => save(item)}
                room={() => {
                  open(undefined)
                  props.room(item.pair!.p)
                }}
                ask={() => {
                  open(undefined)
                  props.ask(item.pair!)
                }}
                explore={() => run(item.product, item.pair!.p.role)}
              />
            ) : item.post ? (
              <>
                <p>
                  {item.author} · {new Date(item.post.created).toLocaleDateString()} · 发布者自述
                </p>
                <p className="post-copy">{item.post.description}</p>
                <p className="fine">
                  身份与产品信息由发布者填写，请先核验。
                  {stage >= 0 ? '封面为合成场景，切图可查看上传原图。' : ''}
                  {item.views && viewNote}
                </p>
                {item.post.mine ? (
                  <button
                    className="tr-btn"
                    disabled={sending}
                    onClick={() => {
                      if (confirm('下架后图片将被删除，已建立的洽谈会保留。确定下架？'))
                        void action('remove')
                    }}
                  >
                    下架我的发布
                  </button>
                ) : (
                  <>
                    {!contact ? (
                      <button className="tr-btn blue" onClick={() => ask(true)}>
                        向发布者询问
                      </button>
                    ) : (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault()
                          void action('ask', Object.fromEntries(new FormData(e.currentTarget)))
                        }}
                      >
                        <label>
                          我的身份
                          <select
                            name="role"
                            defaultValue={
                              role === item.post.role
                                ? item.post.role === 'seller'
                                  ? 'buyer'
                                  : 'seller'
                                : role
                            }
                          >
                            {(Object.keys(roles) as Role[])
                              .filter((r) => r !== item.post?.role)
                              .map((r) => (
                                <option key={r} value={r}>
                                  {roles[r]}
                                </option>
                              ))}
                          </select>
                        </label>
                        <label>
                          对外称呼
                          <input required name="name" maxLength={40} />
                        </label>
                        <label>
                          询问内容
                          <textarea required name="text" maxLength={500} rows={4} />
                        </label>
                        <button className="tr-btn blue" disabled={sending}>
                          发送站内询问
                        </button>
                      </form>
                    )}
                    <button
                      className="text-link flag"
                      disabled={sending}
                      onClick={() => {
                        if (confirm('向平台举报并在本机隐藏这条发布？')) void action('report')
                      }}
                    >
                      举报并隐藏
                    </button>
                  </>
                )}
                {issue && <p role="status">{issue}</p>}
              </>
            ) : item.tag === '创意示例' ? (
              <>
                <p>
                  {stage !== item.stage
                    ? '已切换到「' +
                      stages[stage] +
                      '」。可继续试用其他场景或用此模板发布自己的商品。'
                    : item.caption ||
                      '她靠电力工作，却把这包咖啡留给了加班的搭档。切换场景试一试，或翻到下一张查看包装的正面、侧面和背面。'}
                </p>
                <Scenes value={stage} onChange={setStage} />
                <p className="fine">AI 场景与概念商品，仅供内部预览。未关联在售商品或真实代言。</p>
                <button className="tr-btn blue" onClick={() => studio(stage)}>
                  用此模板发布
                </button>
              </>
            ) : (
              <>
                {p.routes.slice(0, 3).map((r) => (
                  <section key={r.label}>
                    <h4>{r.label}</h4>
                    <p>{r.why}</p>
                  </section>
                ))}
                <p>询价前先核对{p.check}。</p>
                <p className="fine">行业探索建议，配图为示意。没有对应在售商品。</p>
              </>
            )}
            {item.tag !== '创意示例' && (
              <div className="story-cta">
                <button className="tr-btn soft" onClick={() => run(item.product, role)}>
                  <ScanLine />
                  匹配{role === 'seller' ? '买家' : role === 'buyer' ? '供应商' : '供需双方'}
                </button>
                <button className="tr-btn" onClick={() => studio(-1)}>
                  <Plus />
                  发布相关供需
                </button>
              </div>
            )}
            {item.pair && (
              <p className="fine">
                企业资料引自所列官网，图片是行业场景示意。此卡片不代表企业发布需求、授权或代言。
              </p>
            )}
          </div>
        </Sheet>
      )}
      {props.publishing && (
        <Composer
          role={role}
          initial={preset?.stage ?? -1}
          initialProduct={preset?.product || props.product}
          close={() => {
            setPreset(undefined)
            props.close()
          }}
          done={() => {
            setPreset(undefined)
            props.close()
            open(undefined)
            filter('我的发布')
            setIndustry('')
            next(0)
            reload((n) => n + 1)
          }}
        />
      )}
    </>
  )
}

function Composer({
  initial,
  initialProduct,
  role,
  close,
  done,
}: {
  initial: number
  initialProduct: string
  role: Role
  close: () => void
  done: () => void
}) {
  const [images, setImages] = useState<string[]>([])
  const [views, setViews] = useState<string[]>([])
  const [polishing, setPolishing] = useState(false)
  const [making, make] = useState(false)
  const [imageError, imageWarn] = useState('')
  const [autoPolish, setAutoPolish] = useState(false)
  const [autoViews, setAutoViews] = useState(false)
  const [include, includeViews] = useState(true)
  const [frame, setFrame] = useState(0)
  const [illustrate, showScene] = useState(true)
  const [dragging, drag] = useState(false)
  const picker = useRef<HTMLInputElement>(null)
  const previewArea = useRef<HTMLDivElement>(null)
  function revealPreview() {
    if (window.matchMedia('(max-width: 780px)').matches)
      previewArea.current?.scrollIntoView({ block: 'start' })
  }
  const lastDraft = useRef({ title: '', description: '' })
  const [undo, setUndo] = useState<{
    title: string
    description: string
    stage: number
    headline: string
  }>()
  const changing = useRef(false)
  const used = useRef(new Map<string, string[]>())
  const chosenViews = include ? views : []
  const photos = Object.fromEntries([
    ...images.map((src, i) => [slots[i], src]),
    ...chosenViews.map((src, i) => [faces[i], src]),
  ])
  const coverData = images[0]
  const shown = [...images, ...views][frame] || coverData
  const isView = frame >= images.length && !!shown
  const [stage, choose] = useState(initial)
  const [size, scale] = useState(36)
  const [logo, setLogo] = useState('')
  const [product, setProduct] = useState(initialProduct)
  const [manual, lock] = useState(initial >= 0)
  const [error, alert] = useState('')
  const [busy, wait] = useState(false)
  const [review, preview] = useState<Listing>()
  const [as, setRole] = useState(role)
  const [title, rename] = useState('')

  const variant =
    frame === 0 && !isView
      ? stage
      : setting(product, as, stage, isView ? frame - images.length : frame)
  const [description, describe] = useState('')
  const [headline, caption] = useState('')
  const [predictions, predict] = useState<string[]>([])
  const [scanning, scan] = useState(false)
  const [visualError, failure] = useState(false)
  const [autoLabel, markAuto] = useState(true)

  const inferred = useRef('')
  useEffect(() => {
    let live = true
    predict([])
    failure(false)
    scan(!!coverData)
    if (coverData) {
      import('./vision')
        .then((v) => v.recognize(coverData))
        .then((options) => {
          if (!live) return
          predict(options)
          // A side photo can be ambiguous. Keep a named listing when the cover changes.
          setProduct((current) => current || options[0] || '')
          if (!product) inferred.current = options[0] || ''
        })
        .catch(() => {
          if (live) failure(true)
        })
        .finally(() => {
          if (live) scan(false)
        })
    }
    return () => {
      live = false
    }
  }, [coverData])
  useEffect(() => {
    if (!manual && coverData && product.trim()) {
      choose(localPick(product, as))
      if (autoLabel) caption('')
    }
  }, [product, as, manual, coverData])
  const fresh = draftFor(product, as, stage)
  useEffect(() => {
    if (review || !coverData) return
    const old = lastDraft.current
    lastDraft.current = fresh
    rename((value) => (!value || value === old.title ? fresh.title : value))
    describe((value) => (!value || value === old.description ? fresh.description : value))
  }, [fresh.title, fresh.description, coverData])
  async function generate(src: string) {
    if (!src || changing.current) return
    const cached = used.current.get(src)
    if (cached) {
      setViews(cached)
      includeViews(true)
      return
    }
    changing.current = true
    make(true)
    imageWarn('')
    try {
      const result = await renderViews(src)
      used.current.set(src, result)
      setViews(result)
      includeViews(true)
      setFrame(0)
      showScene(true)
    } catch (e) {
      imageWarn(problem(e))
    } finally {
      make(false)
      changing.current = false
    }
  }
  function arrange(next: string[]) {
    if (busy || making) return
    if (next[0] !== images[0]) {
      setViews(used.current.get(next[0]) || [])
      imageWarn('')
      includeViews(true)
      if (!next.length) {
        setUndo(undefined)
        setProduct((v) => (v === inferred.current ? '' : v))
        rename((v) => (v === lastDraft.current.title ? '' : v))
        describe((v) => (v === lastDraft.current.description ? '' : v))
      }
    }
    setImages(next)
    setFrame(0)
    showScene(true)
    alert('')
  }
  async function upload(files: File[]) {
    if (!files.length || busy || making || review || changing.current) return
    changing.current = true
    wait(true)
    alert('')
    const next = [...images]
    const errors = new Set<string>()
    for (const file of files.slice(0, 12)) {
      if (next.length >= 5) {
        errors.add('最多上传 5 张图片')
        break
      }
      try {
        const src = await resize(file)
        if (next.includes(src)) {
          errors.add('相同图片已跳过')
          continue
        }
        next.push(src)
      } catch (e) {
        errors.add(problem(e))
      }
    }
    if (next.length !== images.length) arrange(next)
    alert([...errors].join(' · '))
    changing.current = false
    wait(false)
    if (!images.length && next.length && autoViews) {
      setAutoViews(false)
      void generate(next[0])
    }
  }
  function handleDrop(e: React.DragEvent) {
    e.preventDefault()
    drag(false)
    void upload(Array.from(e.dataTransfer.files))
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!coverData) {
      picker.current?.click()
      return alert('请至少添加一张图片')
    }
    if (making || polishing) return
    if (JSON.stringify({ ...photos, logo }).length > 3630000)
      return alert('图片总量过大，请减少一张图片或取消附加 AI 视图')
    if (busy) return
    alert('')
    const form = Object.fromEntries(new FormData(e.currentTarget))
    preview({
      ...form,
      role: as,
      title,
      headline: stage >= 0 ? headline : '',
      stage,
      scale: size,
      slots: slots.slice(0, images.length),
      freePhotos: true,
      hasViews: !!chosenViews.length,
    } as Listing)
  }
  async function post() {
    if (busy || !review) return
    alert('')
    wait(true)
    try {
      await gallery('publish', {
        ...review,
        photos: logo ? { ...photos, logo } : photos,
        consent: true,
      })
      done()
    } catch (e) {
      alert(problem(e))
    } finally {
      wait(false)
    }
  }
  function cancel() {
    if (busy) return
    if ((making || polishing) && !confirm('正在生成，关闭后可能仍会扣除额度。确认放弃草稿？'))
      return
    if (making || polishing) return close()
    if (review) return preview(undefined)
    if ((!coverData && !title) || confirm('关闭后本次草稿将丢失，继续关闭？')) close()
  }
  return (
    <Sheet title="发布供需" close={cancel} kind="composer">
      {review ? (
        <Viewer
          item={{
            ...story(review),
            logo,
            cover: coverData,
            views: chosenViews.length ? chosenViews : undefined,
            slides: images.map((src, i) => ['原图 ' + (i + 1), src]),
          }}
          stage={review.stage}
        />
      ) : (
        <div
          ref={previewArea}
          className={'cover-preview' + (dragging ? ' over' : '')}
          onDragOver={(e) => {
            e.preventDefault()
            drag(true)
          }}
          onDragLeave={(e) => {
            if (!(e.relatedTarget instanceof Node) || !e.currentTarget.contains(e.relatedTarget))
              drag(false)
          }}
          onDrop={handleDrop}
        >
          <input
            ref={picker}
            type="file"
            hidden
            multiple
            aria-label="添加商品图片"
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => {
              const files = Array.from(e.target.files || [])
              e.target.value = ''
              void upload(files)
            }}
          />
          <div className="mock-card">
            <button
              className={'mock-pic' + (!shown ? ' empty-drop' : '')}
              type="button"
              aria-label="点击或拖拽上传图片"
              disabled={busy || making}
              onClick={() => picker.current?.click()}
            >
              {shown ? (
                <Stage
                  src={shown}
                  index={illustrate ? variant : -1}
                  size={size}
                  logo={illustrate ? logo : undefined}
                  headline={illustrate && frame === 0 ? headline : ''}
                />
              ) : (
                <span>
                  <Camera size={28} />
                  <b>{dragging ? '松开即可添加' : '点击或拖拽上传'}</b>一张图就能开始，也可多选
                </span>
              )}
              {shown && (
                <small className="drop-badge">
                  {dragging
                    ? '松开添加'
                    : isView
                      ? 'AI 推测 · ' + faceTitles[frame - images.length]
                      : '原图 ' + (frame + 1)}
                </small>
              )}
            </button>
            <strong>{title || '你的标题将显示在这里'}</strong>
            <small>
              {labels[as]} · {shown && illustrate && variant >= 0 ? stages[variant] : '封面预览'}
            </small>
          </div>
          {!!views.length && (
            <div className="quick-angles" aria-label="切换预览">
              {['首图', ...faceTitles].map((label, i) => {
                const target = i ? images.length + i - 1 : 0
                return (
                  <button
                    type="button"
                    key={label}
                    aria-pressed={target === frame}
                    onClick={() => {
                      setFrame(target)
                      showScene(true)
                    }}
                  >
                    {label}
                  </button>
                )
              })}
            </div>
          )}
          {!!shown && variant >= 0 && (
            <button
              type="button"
              className="tr-btn preview-switch"
              onClick={() => showScene(!illustrate)}
            >
              {illustrate ? (isView ? '查看 AI 视图' : '查看原图') : '查看趣味场景'}
            </button>
          )}
        </div>
      )}
      <div className="story-info">
        <h2>{review ? '确认公开内容' : '发布供需'}</h2>
        {review && (
          <>
            <h3>{review.title}</h3>
            {review.hasViews && <p className="fine">{viewNote}</p>}
            <p>
              {labels[as]} · {review.product} · {review.byline}
            </p>
            <p className="post-copy">{review.description}</p>
            <p>
              发布后全站可见。请确认所有图片都有公开使用授权，没有个人隐私或机密信息。本机保管发布管理和洽谈入口，清除浏览器数据后会失去访问权限。
            </p>
            <div className="tr-row">
              <button className="tr-btn" disabled={busy} onClick={() => preview(undefined)}>
                继续编辑
              </button>
              <button className="tr-btn blue" disabled={busy} onClick={post}>
                {busy ? '发布中…' : '确认授权并公开发布'}
              </button>
            </div>
          </>
        )}
        <form hidden={!!review} onSubmit={submit}>
          <div className="tr-row">
            {(Object.keys(roles) as Role[]).map((r) => (
              <button
                type="button"
                key={r}
                onClick={() => {
                  setRole(r)
                  if (!manual && coverData) choose(localPick(product, r))
                }}
                className={'tr-btn ' + (r === as ? 'blue' : '')}
              >
                {labels[r]}
              </button>
            ))}
          </div>
          <div className="upload-block" onDragOver={(e) => e.preventDefault()} onDrop={handleDrop}>
            <div className="tr-between">
              <h4>商品或作品图片</h4>
              <small>{images.length} / 5</small>
            </div>
            <div className="photos-free">
              {images.map((src, i) => (
                <div className="tile" key={i}>
                  <button
                    className="thumb"
                    type="button"
                    aria-label={'查看原图 ' + (i + 1)}
                    aria-pressed={frame === i}
                    onClick={() => {
                      setFrame(i)
                      showScene(false)
                      revealPreview()
                    }}
                  >
                    <img src={src} alt={'原图 ' + (i + 1)} />
                  </button>
                  <button
                    type="button"
                    className="tile-remove"
                    disabled={busy || making}
                    aria-label={'移除原图 ' + (i + 1)}
                    onClick={() => arrange(images.filter((_, j) => i !== j))}
                  >
                    <X size={14} />
                  </button>
                  {i === 0 ? (
                    <small>首图</small>
                  ) : (
                    <button
                      type="button"
                      className="text-link"
                      disabled={busy || making}
                      onClick={() => arrange([src, ...images.filter((_, j) => j !== i)])}
                    >
                      设为首图
                    </button>
                  )}
                </div>
              ))}
              {images.length < 5 && (
                <button
                  type="button"
                  className="add-photos"
                  disabled={busy || making}
                  onClick={() => picker.current?.click()}
                >
                  <Plus size={19} />
                  {busy ? '处理中…' : images.length ? '添加' : '选择图片或拖到这里'}
                </button>
              )}
            </div>
            <p className="fine">
              任意角度，首图用于识别和封面。支持 JPG、PNG、WebP，每张最多 12 MB。
            </p>
            {error && !review && <p role="alert">{error}</p>}
          </div>
          <div className="angle-block">
            <div className="tr-between">
              <b>AI 三视图</b>
              {!coverData ? (
                <button
                  type="button"
                  role="switch"
                  aria-checked={autoViews}
                  aria-label="选图后生成三视图"
                  className="auto-opt"
                  onClick={() => setAutoViews(!autoViews)}
                >
                  选图后生成
                  <i />
                </button>
              ) : !views.length ? (
                <button
                  className="tr-btn soft"
                  type="button"
                  disabled={making || busy}
                  onClick={() => generate(coverData)}
                >
                  {making ? '正在生成…' : '生成三视图'}
                </button>
              ) : (
                <button
                  type="button"
                  role="switch"
                  aria-checked={include}
                  aria-label="附上三视图"
                  className="auto-opt"
                  onClick={() => includeViews(!include)}
                >
                  随卡片发布
                  <i />
                </button>
              )}
            </div>
            {!views.length ? (
              <p className="fine">
                {making
                  ? '正在用首图制作正面、侧面和背面，可继续编辑文案。'
                  : '可选。仅将首图交给 SkillRouter，使用 1 张生图额度。自动搭配趣味场景，不影响原图。'}
              </p>
            ) : (
              <>
                <div className="view-strip">
                  {views.map((src, i) => (
                    <button
                      type="button"
                      key={i}
                      aria-pressed={frame === i + images.length}
                      onClick={() => {
                        setFrame(i + images.length)
                        showScene(true)
                        revealPreview()
                      }}
                    >
                      <img src={src} alt={faceTitles[i]} />
                      {faceTitles[i]}
                    </button>
                  ))}
                </div>
                <p className="fine">{viewNote} 点击切换视角和场景。</p>
              </>
            )}
            {imageError && <p role="alert">{imageError}</p>}
          </div>
          {!coverData && (
            <div className="angle-block">
              <div className="tr-between">
                <b>AI 标题与说明</b>
                <button
                  type="button"
                  role="switch"
                  aria-checked={autoPolish}
                  aria-label="自动润色标题与说明"
                  className="auto-opt"
                  onClick={() => setAutoPolish(!autoPolish)}
                >
                  选图后润色
                  <i />
                </button>
              </div>
              <p className="fine">
                默认在本机起草。开启后，识别品名并筛选热点后自动润色一次，使用 1
                次文字额度，提交品名、草稿与所选报道。
              </p>
            </div>
          )}
          <div className="logo-field">
            <label>
              品牌 Logo（可选）
              <span className="logo-pick">
                {logo ? <img alt="已选 Logo" src={logo} /> : <Plus size={16} />}
                {logo ? '换一张' : '上传 Logo'}
              </span>
              <input
                className="logo-upload"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                disabled={busy}
                onChange={async (e) => {
                  const f = e.target.files?.[0]
                  if (!f) return
                  e.target.value = ''
                  wait(true)
                  try {
                    setLogo(await resize(f, true))
                  } catch (e) {
                    alert(problem(e))
                  } finally {
                    wait(false)
                  }
                }}
              />
            </label>
            {logo && (
              <button type="button" className="text-link" onClick={() => setLogo('')}>
                移除 Logo
              </button>
            )}
          </div>
          <label>
            产品
            <input
              required
              name="product"
              maxLength={70}
              value={product}
              onChange={(e) => {
                setProduct(e.target.value)
                if (!manual && coverData) choose(localPick(e.target.value, as))
              }}
              placeholder="例如 咖啡生豆"
            />
          </label>
          {scanning && (
            <p className="fine" role="status">
              正在本机识别图片，可直接填写品名…
            </p>
          )}
          {visualError && <p className="fine">本机识别暂不可用，请手动填写品名。</p>}
          {!!predictions.length && (
            <div className="tr-row vision-options">
              <small>识别候选</small>
              {predictions.map((s) => (
                <button
                  type="button"
                  key={s}
                  aria-pressed={s === product}
                  className={'tr-btn ' + (s === product ? 'blue' : '')}
                  onClick={() => setProduct(s)}
                >
                  {s}
                </button>
              ))}
            </div>
          )}
          <div className="tr-between auto-copy">
            <b>发布文案</b>
            {undo ? (
              <button
                type="button"
                className="text-link"
                onClick={() => {
                  rename(undo.title)
                  describe(undo.description)
                  choose(undo.stage)
                  caption(undo.headline)
                  setUndo(undefined)
                  lock(true)
                }}
              >
                撤销润色
              </button>
            ) : (
              <small>自动起草，可直接改写</small>
            )}
          </div>
          <label>
            标题
            <input
              required
              name="title"
              maxLength={64}
              value={title}
              onChange={(e) => rename(e.target.value)}
              placeholder={
                as === 'seller'
                  ? '介绍你的产品和供货能力'
                  : as === 'buyer'
                    ? '说明想采购的产品和规格'
                    : '说明可对接的市场与渠道'
              }
            />
          </label>
          <label>
            合作说明
            <textarea
              name="description"
              value={description}
              onChange={(e) => describe(e.target.value)}
              required
              maxLength={1200}
              rows={4}
              placeholder="写明规格、地区、数量和交期。联系可通过站内洽谈。"
            />
          </label>
          <SceneCoach
            autoPolish={autoPolish}
            consume={() => setAutoPolish(false)}
            onBusy={setPolishing}
            draft={{ title, description }}
            onIdea={(idea, line) => {
              if (!review && !manual && coverData) {
                choose(idea)
                if (autoLabel) caption(line)
              }
            }}
            polish={(answer) => {
              setUndo({ title, description, stage, headline })
              if (answer.description) describe(answer.description)
              if (answer.headline) {
                caption(answer.headline)
                markAuto(false)
              }
            }}
            product={product}
            role={as}
            cover={coverData}
            stage={stage}
            apply={(i, t) => {
              choose(i)
              if (autoLabel) caption(lines[i] || '')
              lock(true)
              if (t) rename(t)
            }}
          />
          {stage >= 0 && (
            <label>
              封面短句（可选）
              <input
                value={headline}
                maxLength={28}
                onChange={(e) => {
                  caption(e.target.value)
                  markAuto(false)
                }}
                placeholder="留空仅展示商品与 Logo"
              />
            </label>
          )}
          <h4>封面场景</h4>
          <Scenes
            value={stage}
            onChange={(i) => {
              lock(true)
              choose(i)
              setFrame(0)
              showScene(true)
              revealPreview()
              if (autoLabel) caption('')
            }}
            original
          />
          {stage >= 0 && stage !== 10 && (
            <label>
              商品大小 · {size}%
              <input
                type="range"
                min="22"
                max="60"
                value={size}
                onChange={(e) => scale(Number(e.target.value))}
              />
            </label>
          )}

          <label>
            所属行业（可选）
            <select name="topic" defaultValue="">
              <option value="">不限行业</option>
              {industries.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
          <label>
            发布主体
            <input
              required
              name="byline"
              maxLength={40}
              defaultValue=""
              placeholder="公司、团队或个人称呼"
            />
          </label>
          <button disabled={busy || making || polishing} className="tr-btn blue">
            <Check />
            预览发布
          </button>
        </form>
        {error && review && <p role="alert">{error}</p>}
      </div>
    </Sheet>
  )
}
