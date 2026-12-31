import { DemoLab, DemoPoster } from './DemoLab'
import { TeamMap, Milestone } from './Projects'
import { forgetProject, readProject, saveProject, type LocalProject } from './projectDraft'
import { matchingRoles } from './openRoles'
import { editorialMatches, projectStart, shortText } from './journey'
import { useState, useRef, useLayoutEffect, useEffect, type ReactNode, type FormEvent } from 'react'
import {
  Bookmark,
  Lightbulb,
  Boxes,
  Handshake,
  ArrowUpRight,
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
import { CopyButton, DetailBody, read, write, api } from './components'
import { plan, type Plan, type Role, roles } from './planner'
import { draftFor, faces, faceTitles, setting, renderViews, viewNote } from './studio'
import { pictures, slots, type Listing, gallery, resize, problem } from './publishing'
import './gallery.css'
import {
  sketches,
  type Sketch,
  Crew,
  Terms,
  starter,
  sum,
  ProjectCover,
  SplitEditor,
  type Kind,
} from './Projects'
import {
  Note,
  StylePicker,
  PublicLinks,
  IntroCopy,
  profileUrls,
  startNote,
  type Tone,
  type Channel,
} from './CardContent'
import './stories.css'
import './live.css'
import { Conversation, Movie } from './Interaction'
import { teamPlan, inferTopic, inferRole } from './teamPlan'

import { art, editorials, cardSlug, type Pair, type Story } from './editorials'
import { stages, SceneCoach, lines } from './SceneCoach'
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
const projectLabels = { seller: '产品与技术方', buyer: '需求方', broker: '资源与渠道方' }
const labels = { seller: '卖家供应', buyer: '买家求购', broker: '渠道伙伴' }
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
    note: post.note,
    tag: post.project
      ? post.project.kind === 'team'
        ? '组队合作'
        : '许愿项目'
      : labels[post.role],
    cover: post.hasScene
      ? '/api/trade/photo?id=' + post.id + '&slot=aiScene'
      : slides[0]?.[1] || '',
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
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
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
  const hasCover = !!item.post?.hasScene || stage >= 0 || !extra.length || !!item.logo
  const images = hasCover
    ? [
        [
          item.post?.hasScene ? '创意场景' : stage < 0 && item.logo ? '品牌封面' : '场景示意',
          item.cover,
        ],
        ...extra,
      ]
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
  if (!item.cover && item.post?.project)
    return (
      <div className="stage-view project-full">
        <ProjectCover project={item.post.project} product={item.product} />
      </div>
    )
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
const paths = [
  ['buyer', Lightbulb, '我有想法', '找人验证需求'],
  ['seller', Boxes, '我有产品', '找销售与交付'],
  ['broker', Handshake, '我有资源', '找技术搭档'],
] as const

type Props = {
  notify: (message: string) => void
  request: string
  discover: () => void
  hasCompanies: boolean
  siteQuery: { value: string }
  clearQuery: () => void
  mode: 'home' | 'search' | 'saved'
  product: string
  role: Role
  published: () => void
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
  const [category, filter] = useState(() =>
    new URLSearchParams(location.search).get('view') === 'projects' ? '组队与许愿' : '推荐',
  )
  const [showExamples, expand] = useState(false)
  const previousMode = useRef(mode + '|' + props.product)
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
  const justPosted = useRef(false)
  const projects = category === '组队与许愿' && mode === 'home'
  const [participating, joinFilter] = useState(false)
  const [worker, setWorker] = useState('')
  const mine = category === '我的发布' && mode === 'home'
  const [authorRole, chooseRole] = useState('')
  const [videoOnly, chooseVideo] = useState(false)
  const limited = mode === 'home' && (!!authorRole || videoOnly)
  const term = props.siteQuery.value
  const query = mode === 'search' ? props.product : mode === 'home' ? term : ''
  useEffect(() => {
    if (mode !== 'home') return
    next(0)
    if (term) {
      reload((n) => n + 1)
    }
  }, [props.siteQuery])
  useEffect(() => {
    if (previousMode.current !== mode + '|' + props.product)
      filter(justPosted.current ? '我的发布' : '推荐')
    setWorker('')
    chooseRole('')
    chooseVideo(false)
    previousMode.current = mode + '|' + props.product
    justPosted.current = false
    setIndustry('')
    next(0)
    open(undefined)
  }, [mode, props.product])
  useEffect(() => {
    let live = true
    if (mode === 'saved' && !bookmarks.length) {
      setPosts([])
      hasMore(false)
      wait(false)
      warn('')
      return
    }
    wait(true)
    hasMore(false)
    if (page === 0) setPosts([])
    warn('')
    gallery<{ items: Listing[]; more: boolean }>('list', {
      page,
      query,
      mine,
      projects,
      participating: projects && participating,
      worker: projects ? worker : '',
      topic: mode === 'home' ? industry : '',
      role: mode === 'home' ? authorRole : '',
      video: mode === 'home' && videoOnly ? true : undefined,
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
  }, [
    refresh,
    page,
    query,
    mine,
    mode,
    industry,
    projects,
    participating,
    worker,
    category,
    authorRole,
    videoOnly,
  ])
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
    props.notify(
      write('stories', ids)
        ? isSaved(x)
          ? '已取消收藏'
          : '已保存到「我的收藏」'
        : '本机存储不可用，刷新后收藏将丢失',
    )
  }
  const community = posts.filter(
    (x) =>
      !muted.includes(x.id) &&
      (!mine || x.post?.mine) &&
      (mode !== 'home' || !industry || x.post?.topic === industry),
  )
  const pool =
    mode === 'home'
      ? category === '推荐' && !limited
        ? [
            ...community,
            ...editorials.filter(
              (x) =>
                (!industry || x.category === industry || inferTopic(x.product) === industry) &&
                editorialMatches(x, term),
            ),
          ]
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
  const [draft, setDraft] = useState(readProject)
  useEffect(() => {
    const sync = () => setDraft(readProject())
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])
  const [preset, setPreset] = useState<{
    saved?: LocalProject
    product: string
    stage: number
    kind: Kind
    source?: Listing
    sketch?: Sketch
    role?: Role
    need?: string
    trial?: string
  }>()
  const start = (as?: Role) => {
    setPreset({ ...projectStart(props.request || term, as), stage: -1 })
    props.publish()
  }
  const studio = (i: number, kind: Kind = 'trade', trial?: string) => {
    const request = item ? '' : props.request || term
    const seed = projectStart(request)
    setPreset({
      product: item?.product || seed.product,
      need: item?.demo && trial && term ? term : seed.need,
      role:
        kind === 'wish'
          ? 'buyer'
          : item?.demo
            ? term
              ? projectStart(term).role
              : role
            : undefined,
      trial,
      stage: i,
      kind,
      source: kind === 'team' ? item?.post : undefined,
    })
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
      {mode === 'home' && draft && (
        <aside className="resume-project" aria-label="本机项目草稿">
          <span>本机草稿 · {draft.product || draft.title || '未命名项目'}</span>
          <button
            className="text-link"
            onClick={() => {
              setPreset({
                product: draft.product,
                stage: -1,
                kind: draft.project.kind,
                sketch: draft,
                saved: draft,
              })
              props.publish()
            }}
          >
            继续编辑草稿
          </button>
          <button
            className="text-link"
            onClick={() => {
              if (!confirm('删除本机保存的项目草稿？')) return
              if (!forgetProject(draft.savedAt)) props.notify('草稿已变化或本机存储不可用，请核对')
              setDraft(readProject())
            }}
          >
            删除草稿
          </button>
        </aside>
      )}
      {mode === 'home' && category === '推荐' && !term && (
        <div className="start-paths" role="group" aria-label="发起合作">
          {paths.map(([as, Icon, label, hint]) => (
            <button key={as} onClick={() => start(as)}>
              <Icon size={22} aria-hidden />
              <span>
                <strong>{label}</strong>
                <small>{hint}</small>
              </span>
              <ArrowUpRight size={16} aria-hidden />
            </button>
          ))}
        </div>
      )}
      {mode === 'home' && (
        <div className="channel-bar">
          <div className="channels" role="group" aria-label="内容来源">
            {['推荐', '社区发布', '组队与许愿', '我的发布'].map((c) => (
              <button
                key={c}
                aria-pressed={category === c}
                onClick={() => {
                  if (c === category) reload((n) => n + 1)
                  filter(c)
                  setWorker('')
                  chooseRole('')
                  chooseVideo(false)
                  expand(false)
                  if (new URLSearchParams(location.search).get('view') === 'projects')
                    history.replaceState(history.state, '', location.pathname)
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
      {mode === 'home' && (
        <div className="community-find">
          <select
            aria-label="发布者身份"
            value={authorRole}
            onChange={(e) => {
              chooseRole(e.target.value)
              next(0)
            }}
          >
            <option value="">全部发布者</option>
            <option value="buyer">买家</option>
            <option value="seller">卖家</option>
            <option value="broker">渠道伙伴</option>
          </select>
          <button
            aria-pressed={videoOnly}
            onClick={() => {
              chooseVideo(!videoOnly)
              next(0)
            }}
          >
            仅看视频
          </button>
          {['软件与服务', '机器人与硬件'].map((t, i) => (
            <button
              key={t}
              aria-pressed={industry === t}
              onClick={() => {
                setIndustry(industry === t ? '' : t)
                next(0)
              }}
            >
              {i ? '机器人与硬件' : '软件作品'}
            </button>
          ))}
          {term && (
            <button
              onClick={() => {
                props.clearQuery()
                next(0)
              }}
            >
              {term.slice(0, 18)} ×
            </button>
          )}
        </div>
      )}
      {projects && (
        <div className="project-nav">
          <div>
            <b>有想法或资源，就能找搭档。</b>
            <p>先约一次试做，再确认分工和分成。</p>
          </div>
          <select
            className="team-mode"
            aria-label="筛选招募岗位"
            value={worker}
            onChange={(e) => {
              setWorker(e.target.value)
              next(0)
            }}
          >
            <option value="">全部项目</option>
            <option value="any">仅看有空位</option>
            <option value="human">可由真人参与</option>
            <option value="agent">可由智能体交付</option>
            <option value="hybrid">可由人机协作</option>
          </select>
          <button
            className="tr-btn"
            aria-pressed={participating}
            onClick={() => {
              joinFilter(!participating)
              next(0)
            }}
          >
            {participating ? '查看全部' : '我参与的'}
          </button>
          {!!pool.length && (
            <button className="text-link" onClick={() => expand(!showExamples)}>
              {showExamples ? '收起示例' : '起草示例'}
            </button>
          )}
          <button className="tr-btn" onClick={() => studio(-1, 'team')}>
            发起组队
          </button>
          <button className="tr-btn blue" onClick={() => studio(-1, 'wish')}>
            许个愿
          </button>
        </div>
      )}
      {mode !== 'home' && !!pool.length && (
        <h3 className="substories">{mode === 'search' ? '相关发布' : '收藏的作品与项目'}</h3>
      )}
      {linkError && mode === 'home' && (
        <p role="status" className="feed-info">
          {linkError}{' '}
          <button className="text-link" onClick={() => setLinkError('')}>
            知道了
          </button>
        </p>
      )}
      {error && (
        <p className="feed-info">
          {error}{' '}
          <button className="text-link" onClick={() => reload((n) => n + 1)}>
            重试
          </button>
        </p>
      )}
      {mode === 'saved' && !props.hasCompanies && !pool.length && !busy && !error && (
        <div className="blank">
          <Bookmark />
          <h3>还没有收藏</h3>
          <p>点击卡片上的书签，保存作品、项目和企业线索。</p>
          <button className="tr-btn" onClick={props.discover}>
            去广场看看
          </button>
        </div>
      )}
      {mode === 'home' && term && !projects && !mine && !busy && !error && (
        <div className="query-next">
          <span role="status">
            {community.length
              ? '已找到相关社区发布'
              : pool.length
                ? '暂无匹配的社区发布，以下是相关示例和参考资料。'
                : '没有合适的结果？可以把搜索内容变成合作草稿。'}
          </span>
          <button className="tr-btn" onClick={() => start()}>
            {projectStart(props.request || term).kind === 'wish'
              ? '用这句话写需求'
              : '用这句话发起组队'}
          </button>
        </div>
      )}
      {projects && (!pool.length || showExamples) && !busy && !error && (
        <div className="project-empty">
          <b>
            {pool.length
              ? '项目起草示例'
              : worker || term || limited
                ? '没有符合这些条件的项目'
                : participating
                  ? '你还没有加入项目'
                  : industry
                    ? '该行业暂时没有项目'
                    : '从你手头有的资源开始'}
          </b>
          <p>这三张是起草示例。选一张改成自己的项目，预览后再发布。</p>
          <div className="project-examples">
            {sketches.map((sketch, i) => (
              <button
                key={sketch.product}
                onClick={() => {
                  setPreset({
                    product: sketch.product,
                    stage: -1,
                    kind: sketch.project.kind,
                    sketch,
                  })
                  props.publish()
                }}
              >
                <div
                  aria-hidden
                  className={'sketch-art art-' + i}
                  style={{ backgroundImage: 'url(' + art(['stage5', 'item0', 'studio'][i]) + ')' }}
                >
                  {i === 2 && <span>这一句，谁来校对？</span>}
                </div>
                <small>{sketch.cue}</small>
                <b>{sketch.product}</b>
                <span>
                  {sketch.project.seats
                    .slice(1)
                    .map((s) => s.job + ' ' + s.share + '%')
                    .join(' · ')}
                </span>
                <strong>用这个示例起草</strong>
              </button>
            ))}
          </div>
        </div>
      )}
      {pool.length > 0 && (
        <div className="waterfall" ref={grid}>
          {pool.map((x, index) => (
            <article key={x.id} className="story-card">
              <button
                className="poster"
                aria-label={'查看 ' + x.title}
                onClick={() => pick(x)}
                style={{
                  aspectRatio: x.demo
                    ? '.84'
                    : x.cover === art('lab')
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
                {x.demo ? (
                  <DemoPoster kind={x.demo} />
                ) : !x.cover && x.post?.project ? (
                  <ProjectCover product={x.product} project={x.post.project} />
                ) : x.stage !== undefined && (x.stage >= 0 || x.logo) ? (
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
                  {x.post?.privateInvite ? '定向邀请' : x.pair ? '企业参考' : x.tag}
                  {x.post?.hasVideo ? ' · 视频' : ''}
                  {x.post?.automated ? ' · Agent' : ''}
                </span>
                {!!x.slides?.length && !x.logo && <Images className="multi" size={18} />}
                {!x.demo && (!x.post || x.stage !== -1 || x.post.hasScene) && (
                  <span className="illustrated">{x.post?.hasScene ? '创意场景' : '场景示意'}</span>
                )}
              </button>
              <button className="story-title" onClick={() => pick(x)}>
                {x.title}
              </button>
              {x.post?.project && (
                <div className="need-summary">
                  {x.post.project.declined
                    ? '对方已婉拒'
                    : x.post.archived
                      ? '已归档 · 仅成员可见'
                      : x.post.project.locked
                        ? '全员已确认'
                        : matchingRoles(x.post.project, projects ? worker : '')
                            .map((s) => s.job + ' ' + s.share + '%')
                            .join(' · ') || '等待全员确认'}
                </div>
              )}
              <div className="author-line">
                {x.pair?.a.image ? (
                  <img src={x.pair.a.image} alt="" />
                ) : x.post || x.pair ? (
                  <i>{x.author.slice(0, 1)}</i>
                ) : (
                  <img className="tako-author" src="/tako.png" alt="TAKO" />
                )}
                <span>{x.author}</span>
                {!x.post?.archived && !x.post?.privateInvite && bookmark(x)}
              </div>
            </article>
          ))}
        </div>
      )}
      {mode === 'home' && !projects && !pool.length && !busy && !error && (
        <div className="blank">
          <Camera />
          <h3>
            {term || limited
              ? '未找到匹配的发布'
              : industry
                ? '该行业暂无发布'
                : mine
                  ? '你还没有发布内容'
                  : '社区暂无发布'}
          </h3>
          {(industry || limited) && (
            <button
              className="tr-btn"
              onClick={() => {
                chooseRole('')
                chooseVideo(false)
                setIndustry('')
                next(0)
              }}
            >
              清除筛选
            </button>
          )}
          {(!term || mine) && (
            <button className="tr-btn blue" onClick={() => start('buyer')}>
              写下需求
            </button>
          )}
        </div>
      )}
      {more && !busy && (
        <button className="tr-btn more" onClick={() => next((n) => n + 1)}>
          更多发布
        </button>
      )}
      {item && p && (
        <Sheet
          title={item.title}
          close={() => {
            open(undefined)
            if (item.post?.project) {
              next(0)
              reload((n) => n + 1)
            }
          }}
        >
          {item.demo ? (
            <DemoLab
              key={item.id}
              kind={item.demo}
              onRecruit={(summary) => studio(-1, 'team', summary)}
            />
          ) : (
            <Viewer key={stage} item={item} stage={stage} />
          )}
          <div className="story-info">
            <div className="tr-between">
              <b>
                {item.tag} · {item.product}
                {item.post?.automated ? ' · Agent 代发' : ''}
              </b>
              {item.post?.privateInvite ? (
                <small>定向邀请 · 仅双方可见</small>
              ) : item.post?.archived ? (
                <small>已归档 · 仅成员可见</small>
              ) : (
                <div className="card-tools">
                  <CopyButton value={cardLink(item, stage)} label="复制链接" />
                  {item.post && !item.post.archived && !item.post.privateInvite && (
                    <CopyButton
                      value={new URL('/api/trade/feed?id=' + item.id, location.origin).href}
                      label="复制智能体链接"
                    />
                  )}
                  {!item.pair && bookmark(item)}
                </div>
              )}
            </div>
            <h2>
              {item.title.split(/(?<=，)/u).map((part, i) => (
                <span key={i} className="title-clause">
                  {part}
                </span>
              ))}
            </h2>
            {item.pair && (
              <div className="editor-by">
                <img alt="" src="/tako.png" />
                TAKO 编辑手记<span>创意场景</span>
              </div>
            )}
            {item.post?.hasVideo && <Movie src={'/api/trade/photo?id=' + item.id + '&slot=demo'} />}
            <Note text={item.note || item.post?.description} />
            {item.post && !item.post.privateInvite && !item.post.archived && (
              <Conversation
                key={item.id}
                id={item.id}
                title={item.title}
                url={cardLink(item, stage)}
                invite={
                  !item.post.mine && !item.post.project ? () => studio(-1, 'team') : undefined
                }
              />
            )}
            {item.pair && <div className="trade-byline">相关企业与联系渠道</div>}
            {item.pair ? (
              <DetailBody
                {...item.pair}
                editorial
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
                {item.note && (
                  <>
                    <h4>合作说明</h4>
                    <p className="post-copy">{item.post.description}</p>
                  </>
                )}
                {item.post.resource && (
                  <>
                    <h4>已有资源</h4>
                    <p className="post-copy">{item.post.resource}</p>
                  </>
                )}
                {item.post.sourceId && (
                  <a className="text-link" href={'/app/home?card=' + item.post.sourceId}>
                    查看关联商品
                  </a>
                )}
                {item.post.project && (
                  <Crew
                    key={item.id}
                    project={item.post.project}
                    onProject={(project) => {
                      setPosts((current) =>
                        current.map((x) =>
                          x.id === item.id && x.post ? { ...x, post: { ...x.post, project } } : x,
                        ),
                      )
                      if (projects && worker && !matchingRoles(project, worker).length) {
                        next(0)
                        reload((n) => n + 1)
                      }
                    }}
                    id={item.id}
                    worker={projects ? worker : ''}
                  />
                )}
                {!item.post.archived && (
                  <>
                    <div className="trade-byline">发布者与联系渠道</div>
                    <h3>{item.author}</h3>
                    <small>{new Date(item.post.created).toLocaleDateString()} · 发布者自述</small>
                    <PublicLinks post={item.post} />
                    {!item.post.mine && (!!item.post.email || !!item.post.profiles?.length) && (
                      <IntroCopy byline={item.author} product={item.product} />
                    )}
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
                          if (
                            confirm(
                              item.post?.project
                                ? '下架会移除图片和公开展示。全员已确认的项目保留在「我参与的」中，未确认的项目将清除报名及讨论记录。确定下架？'
                                : '下架后图片将被删除，已建立的洽谈会保留。确定下架？',
                            )
                          )
                            void action('remove')
                        }}
                      >
                        {item.post.project?.locked ? '结束公开展示并归档' : '下架我的发布'}
                      </button>
                    ) : (
                      <>
                        {!contact ? (
                          <button className="tr-btn blue" onClick={() => ask(true)}>
                            站内联系发布者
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
                              <textarea
                                required
                                name="text"
                                maxLength={500}
                                rows={4}
                                defaultValue={
                                  '你好，想了解「' + item.product + '」的合作条件，方便聊聊吗？'
                                }
                              />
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
                    : '试试另一个场景'}
                </p>
                <Scenes value={stage} onChange={setStage} />
                <p className="fine">AI 场景与概念商品，仅供内部预览。未关联在售商品或真实代言。</p>
                <button className="tr-btn blue" onClick={() => studio(stage)}>
                  用此模板发布
                </button>
              </>
            ) : (
              <>
                {!item.demo &&
                  p.routes.slice(0, 3).map((r) => (
                    <section key={r.label}>
                      <h4>{r.label}</h4>
                      <p>{r.why}</p>
                    </section>
                  ))}
                {!item.demo && <p>询价前先核对{p.check}。</p>}
                <p className="fine">
                  {item.demo
                    ? '平台示例。可在试用区选用摘要，预览后再决定是否发布。'
                    : '行业探索建议，配图为示意。没有对应在售商品。'}
                </p>
              </>
            )}
            {!item.post?.archived && !item.post?.privateInvite && item.tag !== '创意示例' && (
              <div className="story-cta">
                {!item.pair && (
                  <button className="tr-btn soft" onClick={() => run(item.product, role)}>
                    <ScanLine />
                    匹配{role === 'seller' ? '买家' : role === 'buyer' ? '供应商' : '供需双方'}
                  </button>
                )}
                {!item.post?.project && (!item.post || item.post.mine) && (
                  <button className="tr-btn" onClick={() => studio(-1, 'team')}>
                    {item.post ? '发起组队' : '按这个方向招募'}
                  </button>
                )}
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
          savedDraft={preset?.saved}
          onSave={() => {
            setDraft(readProject())
            setPreset(undefined)
            props.close()
            props.notify('项目已存到本机，可在广场继续编辑')
          }}
          initialRole={preset?.role}
          initialTrial={preset?.trial}
          initialNeed={preset?.need || (!preset && projectStart(props.request).need) || ''}
          initial={preset?.stage ?? -1}
          source={preset?.source}
          sketch={preset?.sketch}
          initialKind={preset?.kind ?? (projects ? 'team' : 'trade')}
          initialProduct={preset?.product ?? (shortText(props.request, 70) || props.product)}
          close={() => {
            setPreset(undefined)
            props.close()
          }}
          done={(privateInvite) => {
            if (preset?.saved) {
              forgetProject(preset.saved.savedAt)
              setDraft(readProject())
            }
            props.notify(
              privateInvite ? '已向原作者发送定向邀请' : '发布成功，可在「我的发布」查看',
            )
            setPreset(undefined)
            justPosted.current = mode !== 'home'
            props.published()
            open(undefined)
            filter('我的发布')
            chooseRole('')
            chooseVideo(false)
            setIndustry('')
            next(0)
            reload((n) => n + 1)
          }}
        />
      )}
    </>
  )
}

export function Composer({
  savedDraft,
  onSave,
  sketch,
  source,
  initialKind,
  initial,
  initialProduct,
  initialRole,
  initialNeed,
  initialTrial,
  initialByline,
  role,
  close,
  done,
}: {
  savedDraft?: LocalProject
  onSave?: () => void
  sketch?: Sketch
  source?: Listing
  initialKind: Kind
  initial: number
  initialProduct: string
  initialRole?: Role
  initialNeed?: string
  initialTrial?: string
  initialByline?: string
  role: Role
  close: () => void
  done: (privateInvite: boolean, id: string) => void
}) {
  const [kind, setKind] = useState<Kind>(initialKind)
  const [project, setProject] = useState(() => {
    if (sketch) return sketch.project
    const p = starter(initialKind === 'wish' ? 'wish' : 'team')
    if (initialTrial) p.milestone = initialTrial
    if (source && !source.mine)
      p.seats = [
        { job: '队长 · 渠道方', share: 40 },
        { job: '产品与交付', share: 60 },
      ]
    return p
  })
  const [limited, setLimited] = useState(!!source && !source.mine)
  const [clip, setClip] = useState('')
  const [revision, bump] = useState(0)
  const [liveCover, setLiveCover] = useState('')
  const [rendering, setRendering] = useState(false)
  const [renderError, setRenderError] = useState('')
  const [inviteOwner, invite] = useState(!!source && !source.mine)
  const [resource, describeResource] = useState(sketch?.resource || '')
  const sheetContent = useRef<HTMLDivElement>(null)
  const isProject = kind !== 'trade'
  const [note, setNote] = useState(sketch?.note || '')
  const [tone, setTone] = useState<Tone>('auto')
  const [channel, setChannel] = useState<Channel>('tako')
  const [images, setImages] = useState<string[]>([])
  const [views, setViews] = useState<string[]>([])
  const [polishing, setPolishing] = useState(false)
  const [making, make] = useState(false)
  const [slow, reportSlow] = useState(false)
  useEffect(() => {
    if (!making && !polishing) {
      reportSlow(false)
      return
    }
    const id = window.setTimeout(() => reportSlow(true), 30000)
    const guard = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = true
    }
    window.addEventListener('beforeunload', guard)
    return () => {
      clearTimeout(id)
      window.removeEventListener('beforeunload', guard)
    }
  }, [making, polishing])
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
  const lastDraft = useRef({ title: '', description: '', note: '' })
  const [undo, setUndo] = useState<{
    note: string
    title: string
    description: string
    stage: number
    headline: string
  }>()
  const changing = useRef(false)
  const used = useRef(new Map<string, string[]>())
  const chosenViews = include ? views : []
  const photos = Object.fromEntries([
    ...(liveCover ? [['aiScene', liveCover]] : []),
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
  useLayoutEffect(() => {
    if (review) {
      sheetContent.current?.scrollTo(0, 0)
      sheetContent.current?.closest('.sheet-grid')?.scrollTo(0, 0)
    }
  }, [review])
  const defaultRole = (k: Kind) =>
    k === 'wish' ? 'buyer' : k === 'team' && source && !source.mine ? 'broker' : role
  const [chosenRole, setRole] = useState<Role | undefined>(sketch?.role ?? initialRole)
  const as: Role =
    chosenRole ||
    (isProject && !source ? inferRole(product + ' ' + resource) : undefined) ||
    defaultRole(kind)
  const [title, rename] = useState(sketch?.title || '')

  const variant = frame === 0 && !isView ? stage : -1
  const [customTeam, setCustomTeam] = useState(!!sketch)
  const [suggested, setSuggested] = useState<string[]>([])
  const [topic, setTopic] = useState<string | undefined>(savedDraft?.topic)
  const team = teamPlan(product, resource, as, kind === 'wish')
  const direct = !!source && !source.mine && inviteOwner && limited && isProject
  if (direct)
    team.seats = [
      { job: '队长 · 渠道方', share: 40 },
      { job: '产品与交付', share: 60 },
    ]
  const teamSignature = JSON.stringify(team.seats)
  const categoryGuess = inferTopic(product) || source?.topic || ''
  useEffect(() => {
    if (isProject && !customTeam && (product.trim() || initialRole)) {
      setProject((previous) => ({ ...previous, seats: team.seats }))
    }
  }, [isProject, customTeam, teamSignature, product, initialRole])
  useEffect(() => {
    setSuggested([])
  }, [product, kind, as, revision])
  const generationScope = JSON.stringify([product, kind, as, revision])
  const latestScope = useRef(generationScope)
  latestScope.current = generationScope
  async function renderScene(scene: string, market: string, pin: string) {
    if (!coverData || changing.current || polishing || busy || review) return
    changing.current = true
    setRenderError('')
    make(true)
    setRendering(true)
    try {
      const response = await api<{ sheet: string }>(
        'scene',
        { photo: coverData, scene, market, term: product, inspiration: pin, consent: true },
        AbortSignal.timeout(110000),
      )
      const blob = await (await fetch(response.sheet)).blob()
      const src = await resize(new File([blob], 'scene.webp', { type: blob.type }))
      if (generationScope !== latestScope.current) {
        setRenderError('产品或身份已变化，未覆盖原图。未重复生成。')
        return
      }
      setLiveCover(src)
      setFrame(0)
      choose(-1)
      lock(true)
      showScene(true)
      revealPreview()
    } catch (e) {
      setRenderError(problem(e) + ' 如已提交生成，可能扣费，请勿连续重试。')
    } finally {
      make(false)
      setRendering(false)
      changing.current = false
    }
  }
  const [description, describe] = useState(sketch?.description || initialNeed || '')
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
      choose(-1)
      if (autoLabel) caption('')
    }
  }, [product, as, manual, coverData])
  const base =
    stage < 0
      ? { title: shortText(product.trim(), 60), description: '' }
      : draftFor(product, as, stage)
  const fresh = {
    ...base,
    note: stage < 0 ? '' : startNote(product, stage, kind, as),
  }
  if (isProject && product.trim()) {
    fresh.title =
      (kind === 'wish' ? '想做一个' : '一起把') +
      shortText(product.trim(), 42) +
      (kind === 'wish' ? '，谁愿意一起试试？' : '带给第一批客户')
    if (team.lead === '渠道方') {
      fresh.title = shortText(product.trim(), 44) + ' · 寻找交付伙伴'
      fresh.note = '我负责对接需求与安排试点，想找技术伙伴一起核对应用场景、成本和验收条件。'
    }
    if (/[，。？！,?!]|^(想|求|有|找|我|需要)/.test(product.trim()))
      fresh.title = shortText(product.trim(), 64)
    fresh.description =
      kind === 'wish'
        ? '欢迎带着思路、可投入的时间和第一版交付计划来聊。'
        : '寻找能一起验证客户需求、推进合作和交付的伙伴。'
  }
  useEffect(() => {
    if (review || (!coverData && !isProject)) return
    const old = lastDraft.current
    lastDraft.current = fresh
    setNote((value) => (!value || value === old.note ? fresh.note : value))
    rename((value) => (!value || value === old.title ? fresh.title : value))
    describe((value) => (!value || value === old.description ? fresh.description : value))
  }, [fresh.title, fresh.description, fresh.note, coverData, isProject])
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
    bump((n) => n + 1)
    if (next[0] !== images[0]) {
      setLiveCover('')
      if (inferred.current && product === inferred.current) {
        setProduct('')
        inferred.current = ''
      }
      setViews(used.current.get(next[0]) || [])
      imageWarn('')
      includeViews(true)
      if (!next.length) {
        setUndo(undefined)
        setNote((v) => (v === lastDraft.current.note ? '' : v))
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
    if (direct || !files.length || busy || making || review || changing.current) return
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
    if (!coverData && !isProject) {
      picker.current?.click()
      return alert('请至少添加一张图片')
    }
    if (making || polishing) return
    if (direct && (coverData || clip || project.seats.length !== 2))
      return alert('定向邀请仅支持双人文字提案，请移除附图、视频或额外分工。')
    if (JSON.stringify({ ...photos, logo, clip }).length > 3630000)
      return alert('素材总量超过限制，请压缩视频、减少图片或取消附加 AI 视图')
    if (busy) return
    alert('')
    const form = Object.fromEntries(new FormData(e.currentTarget))
    if (
      isProject &&
      project.seats.some((s) => s.share === 0) &&
      !confirm('有成员的分成为 0%，已明确告知对方并写明补偿方式吗？')
    )
      return
    if (isProject && (sum(project.seats) !== 100 || project.seats.some((s) => !s.job.trim())))
      return alert('请填写分工，确保合计为 100%')
    if (!product.trim() || !title.trim() || !description.trim() || !String(form.byline).trim())
      return alert('请补全项目或产品、标题、合作说明与发布主体')
    let profiles: string[]
    try {
      profiles = profileUrls(String(form.links || ''))
    } catch {
      return alert('最多 4 个平台主页，请检查链接是否为支持的 HTTPS 主页')
    }
    if (direct && (form.email || profiles.length))
      return alert('定向邀请仅站内可见，请清空公开联系方式。')
    preview({
      privateInvite: direct,
      hasVideo: !!clip,
      byline: String(form.byline),
      product,
      topic: String(form.topic),
      email: String(form.email || '').trim(),
      profiles,
      note: note.trim(),
      description,
      ...(isProject
        ? { project, resource: resource.trim(), sourceId: source?.id, inviteOwner }
        : {}),
      role: as,
      title,
      headline: stage >= 0 ? headline : '',
      stage: coverData && !liveCover ? stage : -1,
      hasScene: !!liveCover,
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
      const response = await gallery<{ id: string }>('publish', {
        ...review,
        clip,
        photos: logo && coverData ? { ...photos, logo } : photos,
        consent: true,
      })
      done(!!review.privateInvite, response.id)
    } catch (e) {
      alert(problem(e))
    } finally {
      wait(false)
    }
  }
  const edited = useRef(false)
  const editor = useRef<HTMLFormElement>(null)
  const canSave = onSave && isProject && !source && !review
  function saveAndClose() {
    if (!canSave || busy || making || polishing || !editor.current) return
    const form = new FormData(editor.current)
    if (
      (coverData || clip || logo || form.get('email') || form.get('links')) &&
      !confirm('仅保存文字、署名和分工。图片、视频和公开联系方式不会保存，仍要退出吗？')
    )
      return
    if (
      saveProject(
        {
          product,
          title,
          note,
          description,
          resource,
          role: as,
          project,
          byline: String(form.get('byline') || ''),
          topic: String(form.get('topic') || ''),
        },
        savedDraft?.savedAt,
      )
    )
      onSave()
  }
  function cancel() {
    if (busy) return
    if ((making || polishing) && !confirm('正在生成，关闭后可能仍会扣除额度。确认放弃草稿？'))
      return
    if (making || polishing) return close()
    if (review) return preview(undefined)
    if (
      (!edited.current && !coverData && (!customTeam || !!sketch) && !clip && !logo && !undo) ||
      confirm(
        canSave ? '放弃本次修改？取消后可选择「保存并退出」。' : '关闭后本次草稿将丢失，继续关闭？',
      )
    )
      close()
  }
  return (
    <Sheet title="发布供需" close={cancel} kind="composer">
      {review ? (
        <Viewer
          item={{
            ...story(review),
            logo,
            cover: liveCover || coverData,
            views: chosenViews.length ? chosenViews : undefined,
            slides: images.map((src, i) => ['原图 ' + (i + 1), src]),
          }}
          stage={review.stage}
        />
      ) : (
        <div
          ref={previewArea}
          className={
            'cover-preview' + (isProject && !shown ? ' auto-cover' : '') + (dragging ? ' over' : '')
          }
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
              className={'mock-pic' + (!shown && !isProject ? ' empty-drop' : '')}
              type="button"
              aria-label={direct ? '定向提案封面' : '点击或拖拽上传图片'}
              disabled={direct || busy || making}
              onClick={() => picker.current?.click()}
            >
              {liveCover && !frame && illustrate ? (
                <img className="live-scene" src={liveCover} alt="创意场景" />
              ) : shown ? (
                <Stage
                  src={shown}
                  index={illustrate ? variant : -1}
                  size={size}
                  logo={illustrate ? logo : undefined}
                  headline={illustrate && frame === 0 ? headline : ''}
                />
              ) : isProject ? (
                <ProjectCover project={project} product={product} />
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
              {isProject ? projectLabels[as] : labels[as]} ·{' '}
              {liveCover && illustrate && !frame
                ? '创意场景'
                : shown && illustrate && variant >= 0
                  ? stages[variant]
                  : '封面预览'}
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
          {!!shown && (variant >= 0 || (!!liveCover && !frame)) && (
            <button
              type="button"
              className="tr-btn preview-switch"
              onClick={() => showScene(!illustrate)}
            >
              {illustrate
                ? isView
                  ? '查看 AI 视图'
                  : '查看原图'
                : liveCover
                  ? '查看 AI 场景'
                  : '查看趣味场景'}
            </button>
          )}
        </div>
      )}
      <div className="story-info" ref={sheetContent}>
        <h2>{review ? (review.privateInvite ? '确认定向邀请' : '确认公开内容') : '发布供需'}</h2>
        {review && (
          <>
            <h3>{review.title}</h3>
            {clip && <Movie src={clip} />}
            <Note text={review.note} />
            <h4>合作说明</h4>
            <p className="post-copy">{review.description}</p>
            {review.resource && <p>已有资源 · {review.resource}</p>}
            {review.inviteOwner && <p>提交后会在「{source?.byline}」的洽谈室中显示组队邀请。</p>}
            {review.project && <Terms p={review.project} />}
            {review.hasScene && <p>封面为 创意场景。核对产品外观与用途，原图将一并展示。</p>}
            {review.hasViews && <p className="fine">{viewNote}</p>}
            <p>
              {isProject ? projectLabels[as] : labels[as]} · {review.product} · {review.byline}
            </p>
            <PublicLinks post={review} />
            <p>
              {review.privateInvite ? '仅你与原作者可见。' : '全站可见，请确认有权公开所有素材。'}
              管理入口保存在本机。
            </p>
            <div className="tr-row">
              <button className="tr-btn" disabled={busy} onClick={() => preview(undefined)}>
                继续编辑
              </button>
              <button className="tr-btn blue" disabled={busy} onClick={post}>
                {busy
                  ? '发布中…'
                  : review.privateInvite
                    ? '仅发送给原作者'
                    : review.inviteOwner
                      ? '发布并邀请原作者'
                      : '确认授权并公开发布'}
              </button>
            </div>
          </>
        )}
        <form
          ref={editor}
          hidden={!!review}
          onSubmit={submit}
          onChange={() => {
            edited.current = true
          }}
        >
          {(making || polishing) && (
            <div className="waitline" role="status">
              {making ? '正在出图' : '正在创作'} ·{' '}
              {slow ? '可切换标签页，完成后自动显示，请勿刷新' : '可继续编辑'}
            </div>
          )}
          {canSave && (
            <div className="save-project">
              <small>{savedDraft ? '已恢复本机草稿' : '文字、署名和分工只存本机'}</small>
              <button
                type="button"
                disabled={busy || making || polishing}
                onClick={saveAndClose}
                className="text-link"
              >
                保存并退出
              </button>
            </div>
          )}
          {sketch && !savedDraft && (
            <p className="fine">
              {sketch.cue ? '示例草稿' : '合作草稿'} · 请按实际情况改写资源、分工和验收条件。
            </p>
          )}
          <div className="kind-picks">
            {(['trade', 'team', 'wish'] as const).map((k, i) => (
              <button
                key={k}
                type="button"
                aria-pressed={kind === k}
                onClick={() => {
                  if (direct && k === 'trade' && !confirm('切换为公开发布？请移除私密内容。'))
                    return
                  if (k === kind) return
                  edited.current = true
                  setKind(k)
                  if (k !== 'trade')
                    setProject((v) =>
                      !source && JSON.stringify(v) === JSON.stringify(starter(v.kind))
                        ? starter(k)
                        : { ...v, kind: k },
                    )
                  setRole(k === 'wish' ? 'buyer' : undefined)
                }}
              >
                {['供需图文', '组队合作', '许个愿'][i]}
              </button>
            ))}
          </div>
          {isProject && (
            <p className="fine">
              {kind === 'team' ? '招募销售、技术或交付伙伴。' : '没有成品也能发起需求。'}
              可不传图，填写项目名后自动生成文字封面。
            </p>
          )}
          <div className="tr-row">
            {(Object.keys(roles) as Role[]).map((r) => (
              <button
                type="button"
                key={r}
                onClick={() => {
                  edited.current = true
                  setRole(r)
                  if (!manual && coverData) choose(-1)
                }}
                aria-pressed={r === as}
                className={'tr-btn ' + (r === as ? 'blue' : '')}
              >
                {isProject ? projectLabels[r] : labels[r]}
              </button>
            ))}
          </div>
          <label>
            {isProject ? '团队名或想做的事' : '产品'}
            <input
              required
              name="product"
              maxLength={70}
              value={product}
              onChange={(e) => {
                setProduct(e.target.value)
                if (!manual && coverData) choose(-1)
              }}
              placeholder={isProject ? '例如 帮咖啡馆预测明天的备货量' : '例如 咖啡生豆'}
            />
          </label>
          {isProject && (
            <>
              <label>
                我能提供的资源
                <textarea
                  maxLength={400}
                  rows={3}
                  placeholder="例如，有门店试点渠道，想找能交付原型的技术搭档。请勿公开客户姓名和名单。"
                  value={resource}
                  onChange={(e) => describeResource(e.target.value)}
                />
              </label>
              {initialTrial && <small>已带入试用摘要，请按实际情况修改验收目标。</small>}
              <Milestone value={project} set={setProject} />
            </>
          )}
          <details className="project-extra" open={!isProject}>
            <summary hidden={!isProject}>图片、视频和文案风格（可选）</summary>
            <div
              hidden={direct && !images.length}
              className="upload-block"
              onDragOver={(e) => e.preventDefault()}
              onDrop={handleDrop}
            >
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
            {(!direct || clip) && (
              <details>
                <summary>演示视频 · MP4，最多 2 MB</summary>
                <p className="fine">
                  短片请配一张封面图。仅上传有权使用的内容。建议添加字幕，视频不会发给模型。
                </p>
                <input
                  aria-label="上传演示视频"
                  type="file"
                  accept="video/mp4"
                  disabled={busy || making}
                  onChange={async (e) => {
                    const file = e.target.files?.[0]
                    e.target.value = ''
                    if (!file) return
                    if (file.type !== 'video/mp4' || file.size > 2000000) {
                      alert('仅支持 2 MB 内 MP4 短片')
                      return
                    }
                    const reader = new FileReader()
                    wait(true)
                    reader.onload = () => {
                      setClip(String(reader.result))
                      bump((n) => n + 1)
                      alert('')
                    }
                    reader.onerror = () => alert('未读到视频，请重新选择')
                    reader.onloadend = () => wait(false)
                    reader.readAsDataURL(file)
                  }}
                />
                {clip && !review && (
                  <>
                    <Movie src={clip} />
                    <button
                      type="button"
                      className="tr-btn"
                      onClick={() => {
                        setClip('')
                        bump((n) => n + 1)
                      }}
                    >
                      移除视频
                    </button>
                  </>
                )}
              </details>
            )}
            {(!isProject || !!coverData) && (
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
                      {making && !rendering ? '正在生成…' : '生成三视图'}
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
            )}
            <StylePicker {...{ channel, tone, setChannel, setTone }} />
            {!coverData && !isProject && (
              <div className="angle-block">
                <div className="tr-between">
                  <b>AI 标题、随笔与说明</b>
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
                <p className="fine">开启后用 1 次文字额度，结合品名、草稿和最新话题创作。</p>
              </div>
            )}
            {(!isProject || coverData) && (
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
                        bump((n) => n + 1)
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
            )}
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
          </details>
          <div className="tr-between auto-copy">
            <b>发布文案</b>
            {undo ? (
              <button
                type="button"
                className="text-link"
                onClick={() => {
                  setNote(undo.note)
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
                isProject
                  ? '让合适的搭档一眼看懂你要做的事'
                  : as === 'seller'
                    ? '介绍你的产品和供货能力'
                    : as === 'buyer'
                      ? '说明想采购的产品和规格'
                      : '说明可对接的市场与渠道'
              }
            />
          </label>
          <label>
            {isProject ? '项目背景（可选）' : '图文随笔'}
            <textarea
              name="note"
              placeholder={
                isProject
                  ? '你观察到什么问题，为什么想做这件事？'
                  : '写一个有趣的瞬间、具体用途或让人意外的细节，也可以交给 Agent。'
              }
              rows={isProject ? 2 : 6}
              maxLength={1200}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </label>
          <div className="tr-between">
            <small>{note.length} / 1200 · 读者会先看到这段</small>
            <CopyButton value={[title, note].filter(Boolean).join('\n\n')} label="复制标题和随笔" />
          </div>
          <label>
            合作说明
            <textarea
              name="description"
              value={description}
              onChange={(e) => describe(e.target.value)}
              required
              maxLength={1200}
              rows={4}
              placeholder={
                isProject
                  ? '还缺谁、需要投入多少时间、怎么开始合作？'
                  : '写明规格、地区、数量和交期。联系可通过站内洽谈。'
              }
            />
          </label>
          <details className="project-extra" open={!isProject || autoPolish}>
            <summary hidden={!isProject}>智能润色与场景建议（可选）</summary>
            <SceneCoach
              autoPolish={autoPolish}
              consume={() => setAutoPolish(false)}
              onBusy={setPolishing}
              draft={{ title, note, description }}
              channel={channel}
              tone={tone}
              projectKind={kind}
              revision={revision}
              hasMedia={!!clip || !!logo || !!coverData}
              onRender={renderScene}
              rendering={rendering}
              blocked={making || busy || !!review}
              onJobs={(jobs) => {
                if (direct && jobs.length !== 2) return
                setSuggested(jobs)
              }}
              polish={(answer) => {
                setUndo({ title, note, description, stage, headline })
                if (answer.note) setNote(answer.note)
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
          </details>
          {renderError && <p role="alert">{renderError}</p>}
          {liveCover && (
            <button
              className="tr-btn"
              type="button"
              disabled={making}
              onClick={() => setLiveCover('')}
            >
              移除场景，保留原图
            </button>
          )}
          {stage >= 0 && (!isProject || coverData) && (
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
          {isProject && (
            <>
              {source && !source.mine && inviteOwner && (
                <div className="team-brief">
                  <label>
                    提案可见范围
                    <select
                      aria-label="提案可见范围"
                      value={limited ? 'private' : 'public'}
                      onChange={(e) => setLimited(e.target.value === 'private')}
                    >
                      <option value="private">仅我和原作者</option>
                      <option value="public">公开招募并邀请原作者</option>
                    </select>
                  </label>
                  <small>
                    {limited
                      ? '双人文字提案，资源和比例不进入公共信息流。'
                      : '任何人都能看到资源、岗位和分成。请去除客户信息。'}
                  </small>
                </div>
              )}
              {source && (
                <div className="angle-block">
                  关联商品 · {source.title}
                  {!source.mine && (
                    <button
                      type="button"
                      className="auto-opt"
                      role="switch"
                      aria-checked={inviteOwner}
                      onClick={() => {
                        if (!direct || confirm('关闭后将变为公开招募。继续？')) invite(!inviteOwner)
                      }}
                    >
                      发布后邀请原作者组队
                      <i />
                    </button>
                  )}
                </div>
              )}
              <div className="team-brief">
                <b>{customTeam ? '已保留手动分工' : '按项目和资源推荐分工'}</b>
                <small>{team.why} 比例仅作讨论起点。</small>
                <TeamMap
                  p={project}
                  direct={direct}
                  set={(v) => {
                    setProject(v)
                    setCustomTeam(true)
                  }}
                />
                <small>{team.helper}</small>
                {customTeam && (
                  <button
                    type="button"
                    className="tr-btn"
                    onClick={() => {
                      if (
                        !project.seats.some((s) => s.task || s.mode) ||
                        confirm('将替换手填任务和分工，重新推荐？')
                      )
                        setCustomTeam(false)
                    }}
                  >
                    按当前需求重排岗位和示例比例
                  </button>
                )}
                {suggested.length > 0 && (!direct || suggested.length === 2) && (
                  <>
                    <p>模型建议 · {suggested.join(' / ')}</p>
                    <button
                      type="button"
                      className="tr-btn"
                      onClick={() => {
                        if (
                          suggested.length !== project.seats.length &&
                          !confirm(
                            '将从 ' +
                              project.seats.length +
                              ' 岗调整为 ' +
                              suggested.length +
                              ' 岗。按原顺序保留已有任务，超出的岗位将移除。继续？',
                          )
                        )
                          return
                        setProject({
                          ...project,
                          seats: suggested.map((job, i) => ({
                            ...project.seats[i],
                            job,
                            share: project.seats[i]?.share ?? 0,
                          })),
                        })
                        setCustomTeam(true)
                        setSuggested([])
                      }}
                    >
                      采用岗位名称，逐项核对分成
                    </button>
                  </>
                )}
              </div>
              {project.seats.some((s) => s.share === 0) && (
                <p role="status">存在 0% 岗位，请说明是否另付固定费用或仅为志愿协作。</p>
              )}
              <SplitEditor
                separateMilestone
                value={project}
                set={(v) => {
                  if (v.seats !== project.seats) setCustomTeam(true)
                  setProject(v)
                }}
              />
            </>
          )}
          {(!isProject || coverData) && (
            <>
              <details>
                <summary>手动布景</summary>
                <Scenes
                  value={stage}
                  onChange={(i) => {
                    lock(true)
                    choose(i)
                    setLiveCover('')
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
              </details>
            </>
          )}
          <label>
            所属行业（可选）
            <select
              name="topic"
              value={topic ?? categoryGuess}
              onChange={(e) => setTopic(e.target.value)}
            >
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
              defaultValue={savedDraft?.byline || initialByline || ''}
              placeholder="公司、团队或个人称呼"
            />
          </label>
          <details hidden={direct} className="link-options">
            <summary>公开联系方式（可选）</summary>
            <p className="fine">默认仅站内联系。填写后将公开在卡片和开放接口中，请使用业务账号。</p>
            <label>
              业务邮箱
              <input
                disabled={direct}
                type="email"
                maxLength={160}
                name="email"
                placeholder="可公开的业务邮箱"
              />
            </label>
            <label>
              平台主页
              <textarea
                name="links"
                disabled={direct}
                maxLength={1680}
                placeholder="每行一个 HTTPS 主页地址，最多 4 个"
                rows={3}
              />
            </label>
            <small>
              支持小红书、抖音、X、Instagram、TikTok、Facebook、LinkedIn、YouTube。链接追踪参数会移除。
            </small>
          </details>
          {error && !review && (
            <p role="alert" className="fine">
              {error}
            </p>
          )}
          <button disabled={busy || making || polishing} className="tr-btn blue">
            <Check />
            预览发布
          </button>
          {canSave && (
            <button
              type="button"
              disabled={busy || making || polishing}
              onClick={saveAndClose}
              className="tr-btn"
            >
              保存草稿并退出
            </button>
          )}
        </form>
        {error && review && <p role="alert">{error}</p>}
      </div>
    </Sheet>
  )
}
