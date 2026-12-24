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
import { pictures, slots, type Slot, type Listing, gallery, resize, problem } from './publishing'
import './gallery.css'

import { art, editorials, sample, cardSlug, type Pair, type Story } from './editorials'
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
  const slides = post.slots.map((s): [string, string] => [
    pictures[s],
    '/api/trade/photo?id=' + post.id + '&slot=' + s,
  ])
  return {
    id: post.id,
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
  const extra = item.slides || []
  const hasCover = stage >= 0 || !extra.length || !!item.logo
  const images = hasCover
    ? [[stage < 0 && item.logo ? '品牌封面' : '场景示意', item.cover], ...extra]
    : extra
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
        {slide === 0 && (stage >= 0 || item.logo) ? (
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
        {images[slide][0]} {images.length > 1 && slide + 1 + ' / ' + images.length}
      </span>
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
              key={name}
              aria-pressed={i === slide}
              onClick={() => {
                set(i)
                zoom(false)
              }}
            >
              {i === 0 && hasCover ? '封面' : name}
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
  const [photos, set] = useState<Partial<Record<Slot, string>>>({})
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
  const cover = slots.find((s) => photos[s])
  const [description, describe] = useState('')
  const [headline, caption] = useState('')
  const [predictions, predict] = useState<string[]>([])
  const [scanning, scan] = useState(false)
  const [visualError, failure] = useState(false)
  const [autoLabel, markAuto] = useState(true)
  const coverData = cover && cover !== 'company' ? photos[cover] : undefined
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
          const previous = inferred.current
          inferred.current = options[0] || ''
          setProduct((current) => (!current || current === previous ? options[0] || '' : current))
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
  async function upload(s: Slot, file: File) {
    wait(true)
    alert('')
    try {
      const data = await resize(file)
      set((x) => ({ ...x, [s]: data }))
    } catch (e) {
      alert(problem(e))
    } finally {
      wait(false)
    }
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!cover) return alert('请至少添加一张图片')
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
      slots: slots.filter((s) => !!photos[s]),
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
    if (review) return preview(undefined)
    if ((!cover && !title) || confirm('关闭后本次草稿将丢失，继续关闭？')) close()
  }
  return (
    <Sheet title="发布供需" close={cancel} kind="composer">
      {review ? (
        <Viewer
          item={{
            ...story(review),
            logo,
            cover: photos[cover!]!,
            slides: review.slots.map((s) => [pictures[s], photos[s]!]),
          }}
          stage={review.stage}
        />
      ) : (
        <div className="cover-preview">
          <div className="mock-card">
            <div className="mock-pic">
              {cover ? (
                <Stage
                  src={photos[cover]!}
                  index={stage}
                  size={size}
                  logo={logo}
                  headline={headline}
                />
              ) : stage >= 0 ? (
                <Stage
                  src={sample.cover}
                  index={stage}
                  size={size}
                  logo={logo || 'orbit'}
                  headline={headline}
                />
              ) : (
                <span>
                  <Camera />
                  上传图片后实时预览
                </span>
              )}
            </div>
            <strong>{title || '你的标题将显示在这里'}</strong>
            <small>
              {labels[as]} · {!cover && stage >= 0 ? '示例包装，仅预览' : '封面预览'}
            </small>
          </div>
        </div>
      )}
      <div className="story-info">
        <h2>{review ? '确认公开内容' : '发布供需'}</h2>
        {review && (
          <>
            <h3>{title}</h3>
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
                  if (!manual && cover && cover !== 'company') choose(localPick(product, r))
                }}
                className={'tr-btn ' + (r === as ? 'blue' : '')}
              >
                {labels[r]}
              </button>
            ))}
          </div>
          <h4>选择商品或公司照片</h4>
          <div className="uploads">
            {slots.map((s) => (
              <div key={s}>
                <label>
                  {photos[s] ? <img src={photos[s]} alt={pictures[s]} /> : <Plus />}
                  <input
                    type="file"
                    disabled={busy}
                    aria-label={'上传' + pictures[s]}
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => {
                      const f = e.target.files?.[0]
                      if (f) void upload(s, f)
                      e.target.value = ''
                    }}
                  />
                  {pictures[s]}
                </label>
                {photos[s] && (
                  <button
                    type="button"
                    aria-label={'移除' + pictures[s]}
                    onClick={() => set({ ...photos, [s]: undefined })}
                  >
                    <X size={13} />
                  </button>
                )}
              </div>
            ))}
          </div>
          <p className="fine">
            第一张图用作封面。上传透明背景商品图可自然融入场景，普通照片也可直接展示。每张不超过 12
            MB。
          </p>
          <label>
            品牌 Logo（可选）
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
          <label>
            产品
            <input
              required
              name="product"
              maxLength={70}
              value={product}
              onChange={(e) => {
                setProduct(e.target.value)
                if (!manual && cover && cover !== 'company') choose(localPick(e.target.value, as))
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
            draft={{ title, description }}
            onIdea={(idea, line) => {
              if (!review && !manual && coverData) {
                choose(idea)
                if (autoLabel) caption(line)
              }
            }}
            polish={(answer) => {
              if (answer.description) describe(answer.description)
              if (answer.headline) {
                caption(answer.headline)
                markAuto(false)
              }
            }}
            product={product}
            role={as}
            cover={cover ? photos[cover] : undefined}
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
          <button disabled={busy} className="tr-btn blue">
            <Check />
            预览发布
          </button>
        </form>
        {error && <p role="alert">{error}</p>}
      </div>
    </Sheet>
  )
}
