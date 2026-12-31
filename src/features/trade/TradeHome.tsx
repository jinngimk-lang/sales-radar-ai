import { useRef, useState, useEffect, useMemo } from 'react'
import { Workbench, areaNames as regionNames, toolNames, type ToolName } from './Workbench'
import { Bot, Target, ScanLine, Check } from 'lucide-react'
import {
  Box,
  ChevronDown,
  CircleHelp,
  Compass,
  Earth,
  Globe2,
  History,
  LoaderCircle,
  Network,
  Package,
  Plus,
  RefreshCw,
  Search,
  Settings2,
  ShoppingBag,
  SlidersHorizontal,
  Store,
  UsersRound,
  Workflow,
  X,
} from 'lucide-react'
import {
  Account,
  plan,
  extendPlan,
  Plan,
  Role,
  roles,
  RouteIdea,
  related,
  searchPhrase,
  shortlist,
  sides,
} from './planner'
import { highlights } from './platformPosts'
import { Gallery } from './Gallery'
import { AccountCard, Detail, Dialog, identity, read, write, api } from './components'
import { Rooms } from './Rooms'
import { PublicAccounts, Introduce } from './TradeDialogs'
import { accountsFor, isTimely as upcoming } from './connections'
import './trade.css'
import './tako.css'
import './studio.css'
import './journey.css'

type Saved = { a: Account; p: Plan }
const examples = ['工业机器人', '字幕校对软件', '协作机械臂']
const tools = [
  ['command', Bot],
  ['targets', Target],
  ['market', ScanLine],
] as const
const platforms: Record<string, string> = {
  LinkedIn: 'linkedin.com/company',
  Instagram: 'instagram.com',
  Facebook: 'facebook.com',
  YouTube: 'youtube.com',
  TikTok: 'tiktok.com',
  X: 'x.com',
  Alibaba: 'alibaba.com',
  Thomasnet: 'thomasnet.com',
  Europages: 'europages.com',
  Reddit: 'reddit.com',
  小红书: 'xiaohongshu.com',
  抖音: 'douyin.com',
}
function platformQuery(platform: string, source: Plan, region: string, route?: RouteIdea) {
  const zh = ['抖音', '小红书'].includes(platform)
  return [
    zh ? source.product : source.term,
    zh ? route?.label : route?.terms,
    zh ? region : regionNames[region],
    'site:' + platforms[platform],
  ]
    .filter(Boolean)
    .join(' ')
}
const unique = (values: string[]) => [...new Set(values.filter(Boolean))]
const tabs = [
  ['discover', '全球发现'],
  ['saved', '我的收藏'],
  ['rooms', '洽谈室'],
] as const
type Page = (typeof tabs)[number][0]
type Option = { key: string; items: Account[]; status: string }
const priority = (a: Account) =>
  upcoming(a) ? 3 : a.side === 'unknown' ? 0 : a.deadline || a.stage === 'history' ? 1 : 2
function Select({
  items,
  value,
  set,
  label,
}: {
  items: string[]
  value: string
  set: (s: string) => void
  label: string
}) {
  return (
    <label className="tr-select">
      <select aria-label={label} value={value} onChange={(e) => set(e.target.value)}>
        <option value="">{label}</option>
        {items.map((i) => (
          <option key={i}>{i}</option>
        ))}
      </select>
      <ChevronDown size={14} />
    </label>
  )
}
const inRegion: Record<string, string[]> = {
  美国: ['美国'],
  中国: ['中国'],
  北美: ['美国', '加拿大', '墨西哥'],
  东南亚: '新加坡 马来西亚 泰国 印度尼西亚 越南 菲律宾 柬埔寨 老挝 文莱 东帝汶 缅甸'.split(' '),
  东亚: ['中国', '日本', '韩国', '蒙古'],
  南美: '哥伦比亚 巴西 阿根廷 智利 秘鲁 玻利维亚 巴拉圭 乌拉圭 厄瓜多尔 委内瑞拉 圭亚那 苏里南'.split(
    ' ',
  ),
  大洋洲: [
    '澳大利亚',
    '新西兰',
    '斐济',
    '萨摩亚',
    '汤加',
    '所罗门群岛',
    '巴布亚新几内亚',
    '瓦努阿图',
  ],
  非洲: '阿尔及利亚 埃及 尼日利亚 塞内加尔 莫桑比克 摩洛哥 南非 苏丹 南苏丹 利比亚 贝宁 多哥 几内亚 几内亚比绍 毛里塔尼亚 马里 布基纳法索 马达加斯加 塞拉利昂 乍得 卢旺达 布隆迪 吉布提 厄立特里亚 赞比亚 加纳 刚果（金） 刚果（布） 乌干达 安哥拉 坦桑尼亚 博茨瓦纳 加蓬 肯尼亚 中非共和国 尼日尔 突尼斯 喀麦隆 埃塞俄比亚 利比里亚 索马里 科特迪瓦 津巴布韦 马拉维 冈比亚 莱索托 纳米比亚 科摩罗 毛里求斯'.split(
    ' ',
  ),
  中东: '沙特阿拉伯 埃及 伊朗 伊拉克 巴林 阿联酋 科威特 卡塔尔 阿曼 也门 黎巴嫩 约旦 以色列 叙利亚 土耳其'.split(
    ' ',
  ),
  欧洲: '英国 瑞士 德国 挪威 奥地利 比利时 保加利亚 克罗地亚 塞浦路斯 捷克 丹麦 爱沙尼亚 芬兰 法国 希腊 匈牙利 冰岛 爱尔兰 意大利 拉脱维亚 立陶宛 卢森堡 马耳他 荷兰 波兰 葡萄牙 罗马尼亚 斯洛伐克 斯洛文尼亚 西班牙 瑞典'.split(
    ' ',
  ),
}
const profileLabels = (a: Account) => [
  a.provider === '企业官网' ? '官网' : a.published || a.startDate ? a.provider : '网页',
  ...(platforms[a.provider] ? [a.provider] : []),
  ...a.profiles.map((t) => t.label),
]
export function TradeHome() {
  const [invite, setInvite] = useState(() =>
    location.hash.startsWith('#invite=') ? location.hash.slice(8) : '',
  )
  const entry = useMemo(() => new URLSearchParams(location.search), [])
  const first = entry.get('tool') || ''
  const [tool, setTool] = useState<ToolName | ''>(() =>
    Object.prototype.hasOwnProperty.call(toolNames, first) ? (first as ToolName) : '',
  )
  const [paneContext, setPaneContext] = useState<Plan>()
  const [focusLead, setFocusLead] = useState<Saved>()
  const [agent, setAgent] = useState<string | null>(null)
  const [page, setPage] = useState<Page>(
    invite || ['communication', 'intent'].includes(first) || entry.get('view') === 'rooms'
      ? 'rooms'
      : 'discover',
  )
  const [english, setEnglish] = useState(
    () => new URLSearchParams(location.search).get('lang') === 'en',
  )
  const [draft, setDraft] = useState(entry.get('product')?.slice(0, 100) || '')
  const [siteOnly, chooseSite] = useState(true)
  const [siteQuery, findHere] = useState({ value: '' })
  const [region, setRegion] = useState(() => read<string>('region', ''))
  const [p, setPlan] = useState(() => plan(examples[0], 'seller'))
  const [publishing, publish] = useState(false)
  const [sample, setSample] = useState(true)
  const [sources, setSources] = useState<Option[]>([])
  const [selected, select] = useState<Saved>()
  const [saved, setSaved] = useState<Saved[]>(() => read('favorites', []))
  const [recent, setRecent] = useState<string[]>(() => read('recent', []))
  const [sector, filter] = useState('')
  const [country, setCountry] = useState('')
  const [platform, setPlatform] = useState('')
  const [side, setSide] = useState('')
  const [keyword, setKeyword] = useState(() => draft.trim())
  const [routeRegion, setRouteRegion] = useState(region)
  const [angle, setAngle] = useState('')
  const [network, setNetwork] = useState('')
  const [dialog, show] = useState(first === 'routes' ? 'routes' : '')
  const [creating, create] = useState<Plan>()
  const [toast, notify] = useState('')
  const [count, setCount] = useState(12)
  const [layout, setLayout] = useState('')
  const [order, sortBy] = useState('')
  const [scope, setScope] = useState('')
  const [timely, onlyTimely] = useState(false)
  const [model, setModel] = useState('')
  const [useModel, enable] = useState(false)
  const planned = useRef(new Map<string, Promise<Plan>>())
  const [planning, wait] = useState(false)
  useEffect(() => {
    if (first) history.replaceState(history.state, '', location.pathname)
    api<{ model: string | null; agent?: { model: string | null } }>('config', {})
      .then((x) => {
        setModel(x.model || '')
        setAgent(x.agent?.model || '')
      })
      .catch(() => {
        setModel('')
        setAgent('')
      })
  }, [])
  const [activeRoute, setRoute] = useState('')
  const [selectedPlatform, choosePlatform] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const toolsMenu = useRef<HTMLDetailsElement>(null)
  const cancel = useRef(new AbortController())
  useEffect(() => {
    const outside = (e: Event) => {
      if (toolsMenu.current && !toolsMenu.current.contains(e.target as Node))
        toolsMenu.current.open = false
    }
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape' && toolsMenu.current?.open) {
        toolsMenu.current.open = false
        toolsMenu.current.querySelector('summary')?.focus()
      }
    }
    document.addEventListener('keydown', escape)
    document.addEventListener('focusin', outside)
    document.addEventListener('click', outside)
    return () => {
      document.removeEventListener('keydown', escape)
      document.removeEventListener('focusin', outside)
      document.removeEventListener('click', outside)
      cancel.current.abort()
    }
  }, [])
  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => notify(''), 3000)
      return () => clearTimeout(timer)
    }
  }, [toast])
  function clear() {
    filter('')
    setCountry('')
    setPlatform('')
    setSide('')
    setCount(12)
    onlyTimely(false)
  }
  function go(next: Page, reset = false) {
    if (next === 'discover' && (reset || page === 'discover')) {
      chooseSite(true)
      findHere({ value: '' })
      setDraft('')
    }
    if (next === 'discover' && (reset || page === 'discover') && !sample) {
      cancel.current.abort()
      setSample(true)
      setSources([])
      setDraft('')
      setPlan(plan(examples[0], p.role))
      setScope('')
      setRoute('')
      choosePlatform('')
    }
    if (toolsMenu.current) toolsMenu.current.open = false
    setTool('')
    setPaneContext(undefined)
    setFocusLead(undefined)
    if (planning) {
      cancel.current.abort()
      wait(false)
      setSources([])
    }
    if (invite || new URLSearchParams(location.search).has('view')) {
      setInvite('')
      history.replaceState(null, '', location.pathname)
    }
    setPage(next)
    create(undefined)
    select(undefined)
    show('')
    clear()
    window.scrollTo(0, 0)
  }
  const list = useMemo(() => {
    if (page === 'saved') return saved
    const seen = new Set<string>()
    const local = shortlist(p).filter(
      (a) =>
        (!scope || inRegion[scope]?.includes(a.country)) &&
        (!selectedPlatform || profileLabels(a).includes(selectedPlatform)) &&
        (!activeRoute || activeRoute === a.sector || activeRoute === '源头供货'),
    )
    const remote = sources
      .flatMap((s) => s.items)
      .sort(
        (a, b) =>
          priority(b) - priority(a) ||
          (b.published || b.startDate || '').localeCompare(a.published || a.startDate || ''),
      )
    const items = [...local, ...remote]
    return items
      .filter((a) => {
        const k = a.side === 'unknown' ? a.url.split('#')[0].replace(/\/$/, '') : identity(a)
        if (seen.has(k)) return false
        seen.add(k)
        return true
      })
      .map((a) => ({ a, p }))
  }, [page, saved, p, sources, scope, activeRoute, selectedPlatform])
  function changeSave(pair: Saved) {
    const on = isSaved(pair)
    const next = on ? saved.filter((x) => saveId(x) !== saveId(pair)) : [pair, ...saved]
    setSaved(next)
    notify(
      write('favorites', next)
        ? on
          ? '已取消收藏'
          : '已收藏到本机'
        : '本机存储不可用，刷新后收藏将丢失',
    )
  }
  const saveId = ({ p, a }: Saved) => identity(a) + p.product + p.role
  const isSaved = (pair: Saved) => saved.some((x) => saveId(x) === saveId(pair))
  function submitFinder(text: string) {
    if (!siteOnly) return void search(text, p.role)
    if (!text.trim()) return input.current?.focus()
    if (!sample) go('discover', true)
    setDraft(text)
    findHere({ value: text.trim() })
  }
  async function search(
    product: string,
    role: Role,
    opts: { phrase?: string; network?: string; route?: RouteIdea; region?: string } = {},
  ) {
    if (!product.trim()) return input.current?.focus()
    chooseSite(false)
    findHere({ value: '' })
    setTool('')
    setPaneContext(undefined)
    setFocusLead(undefined)
    cancel.current.abort()
    const controller = new AbortController()
    cancel.current = controller
    let next = opts.phrase && p.product === product && p.role === role ? p : plan(product, role)
    const searchRegion = opts.region ?? region
    wait(false)
    setPage('discover')
    if (model && useModel && !opts.phrase) {
      setPlan(next)
      setSample(false)
      setDraft(next.product)
      clear()
      show('')
      select(undefined)
      wait(true)
      setScope(searchRegion)
      choosePlatform('')
      setRoute('')
      setSources([{ key: '规划行业方向', status: '检索中', items: [] }])
      const key = JSON.stringify([next.product, role, model])
      try {
        if (!planned.current.has(key)) {
          const base = next
          const pending = api<{
            plan: { term: string; routes: RouteIdea[] } | null
            model: string
          }>('plan', { term: next.product, role }, AbortSignal.timeout(78000)).then((result) =>
            result.plan ? extendPlan(base, result.plan, result.model) : base,
          )
          if (planned.current.size >= 20) planned.current.delete([...planned.current.keys()][0])
          planned.current.set(key, pending)
        }
        next = await planned.current.get(key)!
      } catch (error) {
        planned.current.delete(key)
        if (!controller.signal.aborted)
          notify(
            error instanceof Error && error.message.includes('额度')
              ? '今日智能规划额度已用完，已采用本地行业规则'
              : '智能规划不可用，已采用本地行业规则',
          )
      }
      if (controller.signal.aborted) return
      wait(false)
    }
    const custom = opts.phrase?.trim()
    const edited = !!custom && custom !== next.term
    if (edited) next = plan(custom, role)
    const term = next.term
    const focus = opts.network || ''
    const path = edited ? undefined : opts.route
    const areas = regionNames[searchRegion] || ''
    const commercial = searchPhrase({ ...next, term }, path)
    const searches: { key: string; url: string; query: string; platform: string }[] = []
    if (!focus && !path) {
      if (!searchRegion || searchRegion === '欧洲')
        searches.push({ key: 'TED', url: 'ted', query: term, platform: '' })
      searches.push({ key: '世界银行', url: 'bank', query: term, platform: '' })
      if (!searchRegion || searchRegion === '北美' || searchRegion === '美国' || role !== 'seller')
        searches.push({ key: '美国合同', url: 'federal', query: term, platform: '' })
    }
    if (!focus)
      searches.push({
        key: '公开网页',
        url: 'web',
        query: [commercial, areas].join(' ').trim(),
        platform: 'Website',
      })
    for (const platform of focus ? [focus] : Object.keys(platforms)) {
      searches.push({
        key: platform,
        url: 'web',
        query: platformQuery(platform, next, searchRegion, path),
        platform,
      })
    }
    const result = searches.map(({ key }) => ({ key, items: [], status: '检索中' }))
    setRoute(path?.label || '')
    choosePlatform(focus)
    setPlan({ ...next, term })
    setSample(false)
    setDraft(next.product)
    setRegion(searchRegion)
    setScope(searchRegion)
    setSources(result)
    clear()
    setPage('discover')
    window.scrollTo(0, 0)
    show('')
    select(undefined)
    const history = unique([next.product, ...recent]).slice(0, 10)
    setRecent(history)
    write('recent', history)
    setNetwork(focus)
    setKeyword(next.product)
    setAngle(path?.label || '')
    await Promise.all(
      searches.map(async (s) => {
        const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(23000)])
        let status = '',
          items: Account[] = []
        try {
          const data = await api<{ items: Account[]; partial?: boolean }>(
            s.url,
            {
              term: ['抖音', '小红书'].includes(s.platform) ? next.product : term,
              role,
              query: s.query,
              platform: s.platform,
            },
            signal,
          )
          items = data.items.filter(
            (a) =>
              (!searchRegion || !a.country || inRegion[searchRegion]?.includes(a.country)) &&
              (s.platform === 'Website' ||
                !s.platform ||
                new URL(a.url).hostname.split('.').slice(-2).join('.') ===
                  platforms[s.platform].split('/')[0]),
          )
          status =
            (items.length ? items.length + ' 条' : '无匹配') + (data.partial ? '（部分）' : '')
        } catch {
          status = '暂不可用'
        }
        if (!controller.signal.aborted)
          setSources((old) => old.map((x) => (x.key === s.key ? { ...x, items, status } : x)))
      }),
    )
  }
  const loading = sources.some((x) => x.status === '检索中')
  const filtered = list.filter(
    ({ a }) =>
      (!timely || upcoming(a)) &&
      (!country || a.country === country) &&
      (!platform || profileLabels(a).includes(platform)) &&
      (!side || sides[a.side] === side),
  )
  const sectors = unique(list.map(({ a }) => a.sector))
  const matches = filtered.filter(({ a }) => !sector || a.sector === sector)
  if (order === '最近发布')
    matches.sort((x, y) =>
      (y.a.published || y.a.startDate || '').localeCompare(x.a.published || x.a.startDate || ''),
    )
  if (order === '先到期')
    matches.sort((x, y) =>
      (upcoming(x.a) ? x.a.deadline! : 'z').localeCompare(upcoming(y.a) ? y.a.deadline! : 'z'),
    )
  if (order === '有公开账号优先') matches.sort((x, y) => y.a.profiles.length - x.a.profiles.length)
  const picks =
    page === 'discover' &&
    !sample &&
    !planning &&
    !layout &&
    !country &&
    !sector &&
    !side &&
    !timely &&
    !order
      ? highlights(
          matches.map((x) => x.a),
          p,
          platform || selectedPlatform,
          scope,
          activeRoute,
        )
      : []
  const ordinary = matches.filter((x) => !picks.some((c) => c.a === x.a))
  const items = list.map((x) => x.a)
  const profiles = accountsFor(items)
  const reset = () => {
    setPaneContext(p)
    setRouteRegion(scope)
    setNetwork(selectedPlatform)
    setKeyword(p.product)
    setAngle(activeRoute)
    show('routes')
  }
  const close = () => {
    setPaneContext(undefined)
    show('')
  }
  const current =
    paneContext ||
    focusLead?.p ||
    (draft.trim() && draft.trim() !== p.product ? plan(draft, p.role) : p)
  const refined =
    dialog === 'routes' && keyword.trim() && keyword.trim() !== current.product
      ? plan(keyword, current.role)
      : current
  const direction = refined.routes.find((r) => r.label === angle)
  function openTool(name: ToolName | 'routes', lead?: Saved) {
    if (toolsMenu.current?.open) {
      toolsMenu.current.open = false
      toolsMenu.current.querySelector('summary')?.focus()
    }
    setFocusLead(lead)
    if (lead) setPaneContext(undefined)
    if (name === 'routes') {
      setRouteRegion(region)
      setKeyword(sample && !draft.trim() ? '' : current.product)
      setAngle(current === p ? activeRoute : '')
      setNetwork(selectedPlatform)
      show('routes')
    } else setTool(name)
  }
  return (
    <div className="trade">
      <div className="sky">
        <header className="tr-nav">
          <div className="wrap">
            <button className="tr-logo" onClick={() => go('discover')}>
              <img src="/tako.png" alt="" />
              <img className="wordmark" src="/tako-wordmark.svg" alt="TAKO" />
            </button>
            {page === 'rooms' && english ? (
              <nav lang="en">
                <button onClick={() => go('discover')}>Discover (中文)</button>
                <button aria-current="page" onClick={() => go('rooms')}>
                  Discussions
                </button>
              </nav>
            ) : (
              <nav>
                {tabs.map(([k, t]) => (
                  <button
                    key={k}
                    aria-current={page === k ? 'page' : undefined}
                    onClick={() => go(k)}
                  >
                    {t}
                  </button>
                ))}
                <details ref={toolsMenu}>
                  <summary>
                    更多工具
                    <ChevronDown />
                  </summary>
                  <div>
                    {tools.map(([name, Icon]) => (
                      <button key={name} type="button" onClick={() => openTool(name)}>
                        <Icon />
                        {toolNames[name]}
                      </button>
                    ))}
                  </div>
                </details>
              </nav>
            )}
            {page === 'rooms' ? (
              <div className="tr-actions">
                <button
                  className="room-language"
                  onClick={() => {
                    const url = new URL(location.href)
                    url.searchParams.set('view', 'rooms')
                    url.searchParams.set('lang', english ? 'zh' : 'en')
                    history.replaceState(null, '', url)
                    setEnglish(!english)
                  }}
                >
                  {english ? '中文' : 'English'}
                </button>
              </div>
            ) : (
              <div className="tr-actions">
                <button className="publish-button" onClick={() => publish(true)}>
                  <Plus />
                  发布供需
                </button>
                <button aria-label="历史搜索" title="历史搜索" onClick={() => show('history')}>
                  <History />
                </button>
                <button aria-label="帮助" onClick={() => show('help')}>
                  <CircleHelp />
                </button>
                <i />
                <button
                  className="settings-trigger"
                  onClick={() => openTool('account')}
                  title="工作区设置"
                  aria-label="工作区设置"
                >
                  <Settings2 />
                </button>
              </div>
            )}
          </div>
        </header>
        {page === 'discover' && (
          <div className="board-head wrap">
            <div className="headline">
              <h1>全球供需广场</h1>
              <p>带着想法、技术或资源，找到合作伙伴</p>
            </div>
            <div className={'hero-copy' + (siteOnly ? ' site-finder' : '')}>
              {!siteOnly && (
                <div className="roles">
                  {(
                    [
                      ['seller', Store],
                      ['buyer', ShoppingBag],
                      ['broker', UsersRound],
                    ] as const
                  ).map(([role, Icon]) => (
                    <button
                      key={role}
                      aria-pressed={p.role === role}
                      onClick={() => {
                        if (p.role === role) return
                        if (sample && !draft.trim()) {
                          clear()
                          setPlan(plan(examples[0], role))
                        } else void search(draft.trim() || p.product, role)
                      }}
                    >
                      <Icon size={16} />
                      {roles[role]}
                    </button>
                  ))}
                </div>
              )}
              <form
                className="finder"
                onSubmit={(e) => {
                  e.preventDefault()
                  submitFinder(draft)
                }}
              >
                <Search />
                <input
                  ref={input}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder={
                    siteOnly
                      ? '搜作品、需求或搭档，如「有仓储客户，找机械臂」'
                      : p.role === 'buyer'
                        ? '输入产品，寻找全球供应商'
                        : p.role === 'seller'
                          ? '输入产品，寻找全球买家'
                          : '输入产品，匹配供需双方'
                  }
                  aria-label="产品名称或规格"
                  required
                  maxLength={100}
                />
                {draft && (
                  <button
                    type="button"
                    aria-label="清空产品"
                    onClick={() => {
                      setDraft('')
                      findHere({ value: '' })
                      input.current?.focus()
                    }}
                  >
                    <X size={16} />
                  </button>
                )}
                <div className="area">
                  <Earth />
                  <Select
                    label="全球"
                    items={['站内', ...Object.keys(regionNames)]}
                    value={siteOnly ? '站内' : region}
                    set={(v) => {
                      if (v === '站内') {
                        const old = draft
                        if (!sample) go('discover', true)
                        chooseSite(true)
                        setDraft(old)
                      } else {
                        chooseSite(false)
                        findHere({ value: '' })
                        setRegion(v)
                      }
                    }}
                  />
                </div>
                <button className="launch" type="submit">
                  {siteOnly ? '搜站内' : '找线索'}
                </button>
              </form>
              <div className="examples">
                {siteOnly ? (
                  <button
                    className="refine"
                    onClick={() => {
                      chooseSite(false)
                      findHere({ value: '' })
                      setRegion('')
                      input.current?.focus()
                    }}
                  >
                    <Earth size={14} />
                    找全球线索
                  </button>
                ) : (
                  sample && (
                    <button className="refine" onClick={() => openTool('routes')}>
                      <SlidersHorizontal size={14} />
                      细化搜索
                    </button>
                  )
                )}
                {examples.map((s) => (
                  <button key={s} onClick={() => submitFinder(s)}>
                    {s}
                  </button>
                ))}
                <a
                  className="world-link"
                  href="/app/global?lang=en"
                  aria-label="多语言发现 Global discovery"
                >
                  Global / EN ↗
                </a>
                {model && !siteOnly && (
                  <label
                    className="model-choice"
                    title={model + ' · 扩展行业时会消耗模型额度，关闭后使用本地规则'}
                  >
                    <input
                      type="checkbox"
                      checked={useModel}
                      onChange={(e) => enable(e.target.checked)}
                    />
                    AI 扩展
                  </label>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
      <main className="wrap tr-main">
        {page === 'rooms' ? (
          <Rooms
            initialTab={
              first === 'intent' ? 'intent' : first === 'communication' ? 'communication' : 'rooms'
            }
            en={english}
            role={creating?.role || p.role}
            product={creating?.product || (!sample ? p.product : '')}
            invite={invite}
            creating={!!creating}
            leave={() => go('rooms')}
          />
        ) : (
          <>
            <Gallery
              siteQuery={siteQuery}
              request={siteOnly && page === 'discover' ? draft.trim() : ''}
              hasCompanies={!!saved.length}
              discover={() => go('discover', true)}
              notify={notify}
              clearQuery={() => {
                setDraft('')
                findHere({ value: '' })
              }}
              mode={page === 'saved' ? 'saved' : sample ? 'home' : 'search'}
              role={p.role}
              product={sample ? '' : p.product}
              publishing={publishing}
              publish={() => publish(true)}
              close={() => publish(false)}
              published={() => {
                publish(false)
                go('discover', true)
              }}
              save={changeSave}
              saved={isSaved}
              ask={(pair) => openTool('command', pair)}
              room={(context) => {
                create(context)
                setPage('rooms')
                window.scrollTo(0, 0)
              }}
              search={(s, r) => void search(s, r, { phrase: plan(s, r).term })}
            />
            {(page === 'saved' ? !!saved.length : !sample) && (
              <>
                <div className="tr-between result-title">
                  <div className="tr-row">
                    <h2>
                      {page === 'saved'
                        ? '收藏的企业'
                        : p.role === 'broker'
                          ? '供需线索'
                          : p.role === 'buyer'
                            ? '供应线索'
                            : sample
                              ? '潜在买家'
                              : '买家线索'}
                    </h2>
                    <span className="number">{matches.length}</span>
                    {page === 'discover' && (
                      <div className="subject">
                        <Package />
                        {p.product}
                        {scope ? ' · ' + scope : ''}
                        {selectedPlatform ? ' · ' + selectedPlatform : ''}
                        {sample ? ' · 示例' : ''}
                      </div>
                    )}
                  </div>
                  {page === 'discover' ? (
                    <div className="tr-row">
                      {!sample && (
                        <button className="tr-btn" onClick={() => go('discover')}>
                          返回广场
                        </button>
                      )}
                      {!sample && (
                        <button
                          className="tr-btn"
                          onClick={() => {
                            setPaneContext(p)
                            openTool('targets')
                          }}
                        >
                          <Plus />
                          存为目标
                        </button>
                      )}
                      {!!profiles.length && (
                        <button className="tr-btn" onClick={() => show('profiles')}>
                          <UsersRound />
                          公开账号 {profiles.length}
                        </button>
                      )}
                      {p.role === 'broker' && (
                        <button className="tr-btn blue" onClick={() => show('introduce')}>
                          <Workflow />
                          供需配对
                        </button>
                      )}
                      <button className="tr-btn soft" onClick={reset}>
                        <Network />
                        细化搜索 <span>{p.routes.length}</span>
                      </button>
                    </div>
                  ) : (
                    <button className="tr-btn" onClick={() => go('discover')}>
                      <Compass />
                      继续发现
                    </button>
                  )}
                </div>
                {page === 'discover' && !sample && (
                  <div className="tr-guide">
                    <div className="tr-row">
                      <Network size={17} />
                      <span className="check-first">优先核实{p.check}</span>
                      <span className="fine">
                        {planning ? '正在扩展行业' : p.model ? 'AI 建议' : '规则推导'} · {p.term}
                      </span>
                      <button
                        className="ask-agent"
                        onClick={() => {
                          setPaneContext(p)
                          openTool('command')
                        }}
                      >
                        <Bot size={15} />问 Agent
                      </button>
                    </div>
                    <div className="tr-row">
                      <button
                        aria-pressed={!activeRoute && !selectedPlatform}
                        onClick={() => search(p.product, p.role, { phrase: p.term })}
                      >
                        综合
                      </button>
                      {p.routes.map((t) => (
                        <button
                          key={t.label}
                          title={t.why}
                          aria-pressed={activeRoute === t.label}
                          onClick={() =>
                            search(p.product, p.role, {
                              route: t,
                              phrase: p.term,
                              network: selectedPlatform,
                              region: scope,
                            })
                          }
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>
                    {activeRoute && <p>{p.routes.find((x) => x.label === activeRoute)?.why}</p>}
                  </div>
                )}
                {page === 'discover' && !sample && (
                  <details className="source-breakdown">
                    <summary>
                      {loading ? '检索中' : '来源明细'} ·{' '}
                      {sources.filter((s) => s.status !== '检索中').length} / {sources.length}{' '}
                      个渠道 · {profiles.length} 个可核对账号
                    </summary>
                    <div className="progress">
                      {loading ? <LoaderCircle className="spinning" /> : <Globe2 />}
                      {sources.map((x) => (
                        <button
                          key={x.key}
                          disabled={!list.some(({ a }) => profileLabels(a).includes(x.key))}
                          aria-pressed={platform === x.key}
                          onClick={() => {
                            clear()
                            setPlatform(platform === x.key ? '' : x.key)
                          }}
                        >
                          {x.key} ·{' '}
                          {x.status === '无匹配' && profiles.some((a) => a.label === x.key)
                            ? '索引未新增'
                            : x.status}
                        </button>
                      ))}
                      <button
                        onClick={() =>
                          search(p.product, p.role, {
                            region: scope,
                            phrase: p.term,
                            route: p.routes.find((r) => r.label === activeRoute),
                            network: selectedPlatform,
                          })
                        }
                        disabled={loading}
                        title="刷新来源"
                        aria-label="刷新来源"
                      >
                        <RefreshCw size={14} />
                      </button>
                    </div>
                    <p className="fine">
                      检索范围为公开索引、企业官网列出的账号及公告。未命中不代表没有相关内容。查看原文可能需要登录平台。
                    </p>
                  </details>
                )}
                {list.some((x) => x.a.deadline) && (
                  <label className="deadline-switch">
                    <input
                      type="checkbox"
                      checked={timely}
                      onChange={(e) => {
                        onlyTimely(e.target.checked)
                        filter('')
                      }}
                    />
                    只看截止日尚未过去的公告（{list.filter((x) => upcoming(x.a)).length}）
                  </label>
                )}
                <div className="filters">
                  <div className="filter-tabs">
                    {['', ...sectors].map((s) => (
                      <button
                        key={s}
                        aria-pressed={sector === s}
                        onClick={() => {
                          filter(s)
                          setCount(12)
                        }}
                      >
                        {s || '全部行业'}
                      </button>
                    ))}
                  </div>
                  <div className="selectors">
                    <Select
                      label="卡片"
                      value={layout}
                      set={setLayout}
                      items={['紧凑列表', '对照表']}
                    />
                    <Select
                      label="综合排序"
                      value={order}
                      set={sortBy}
                      items={['最近发布', '先到期', '有公开账号优先']}
                    />
                    {(p.role === 'broker' || page === 'saved') && (
                      <Select
                        value={side}
                        set={setSide}
                        label="全部角色"
                        items={unique(list.map((x) => sides[x.a.side]))}
                      />
                    )}
                    <Select
                      value={country}
                      set={setCountry}
                      label="国家/地区"
                      items={unique(list.map((x) => x.a.country))}
                    />
                    <Select
                      value={platform}
                      set={setPlatform}
                      label="全部平台"
                      items={unique(list.flatMap((x) => profileLabels(x.a)))}
                    />
                  </div>
                </div>
                {!!picks.length && (
                  <div className="pick-group">
                    <h3>值得先看的原帖与公告</h3>
                    <p className="fine">
                      按产品、供需用语、规格和时效筛选，最多四条。收录原帖仅供回查，请核实当前需求。
                    </p>
                    <div className="post-results">
                      {picks.map(({ a, reason, cover, archived }) => (
                        <article key={a.url}>
                          <button className="pick-body" onClick={() => select({ a, p })}>
                            {cover ? (
                              <div className="pick-cover">
                                <img alt="" src={'/gallery/' + cover + '.webp'} />
                                <small>场景示意</small>
                              </div>
                            ) : (
                              <div className="pick-banner">
                                <span>{a.provider}</span>
                                {a.deadline ? '最早截止 ' + a.deadline : '检索摘要'}
                              </div>
                            )}
                            <div className="pick-text">
                              <small>
                                {a.provider} · {archived ? '历史原帖' : a.published || '公开索引'}
                              </small>
                              <b>{a.name}</b>
                              <span>{a.summary}</span>
                              <em>{reason}</em>
                            </div>
                          </button>
                          <div className="pick-bottom">
                            <a target="_blank" rel="noreferrer" href={a.url}>
                              {a.stage ? '查看公告' : '打开原帖'}
                            </a>
                            <button onClick={() => changeSave({ a, p })}>
                              {isSaved({ a, p }) ? '取消收藏' : '收藏'}
                            </button>
                            <button onClick={() => openTool('command', { a, p })}>问 Agent</button>
                          </div>
                        </article>
                      ))}
                    </div>
                  </div>
                )}
                {layout === '对照表' ? (
                  <div className="compare">
                    <table>
                      <thead>
                        <tr>
                          {['主体或标题', '方向', '地区', '证据', '公开账号', '操作'].map((t) => (
                            <th key={t}>{t}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {matches.slice(0, count).map((pair) => (
                          <tr key={saveId(pair)}>
                            <td>
                              <button className="text-link" onClick={() => select(pair)}>
                                {pair.a.name}
                              </button>
                            </td>
                            <td>{sides[pair.a.side]}</td>
                            <td>{pair.a.country || '待核实'}</td>
                            <td>
                              {pair.a.provider} {pair.a.published || pair.a.startDate}
                            </td>
                            <td>{pair.a.profiles.length}</td>
                            <td>
                              <button onClick={() => changeSave(pair)}>
                                {isSaved(pair) ? '取消收藏' : '收藏'}
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className={'results ' + (layout ? 'compact' : '')} aria-live="polite">
                    {ordinary.slice(0, count).map((pair) => (
                      <AccountCard
                        key={saveId(pair)}
                        a={pair.a}
                        saved={isSaved(pair)}
                        toggle={() => changeSave(pair)}
                        open={() => select(pair)}
                        context={
                          page === 'saved'
                            ? pair.p.product + ' · ' + roles[pair.p.role]
                            : p.role === 'broker'
                              ? sides[pair.a.side]
                              : undefined
                        }
                      />
                    ))}
                  </div>
                )}
                {count < ordinary.length && (
                  <button className="tr-btn more" onClick={() => setCount(count + 12)}>
                    显示更多
                    <ChevronDown />
                  </button>
                )}
                {!matches.length && !picks.length && (
                  <div className="blank">
                    <Box />
                    {list.length ? (
                      <>
                        <h3>没有符合筛选条件的企业</h3>
                        <button className="tr-btn" onClick={clear}>
                          清除筛选
                        </button>
                      </>
                    ) : loading ? (
                      <h3>正在查找相关的公开记录…</h3>
                    ) : (
                      <>
                        <h3>
                          {sources.length > 0 && sources.every((x) => x.status === '暂不可用')
                            ? '本轮来源暂不可用，请稍后再试'
                            : '没有找到可核对的公开记录'}
                        </h3>
                        <p>可以尝试产品英文名、上下游用途或指定平台。没有证据的企业不会列出。</p>
                        {model && !useModel && (
                          <p>
                            也可在搜索框下开启 AI 扩展，重新匹配行业和英文关键词。可能消耗模型额度。
                          </p>
                        )}
                        <button className="tr-btn" onClick={reset}>
                          <Workflow />
                          探索行业路径
                        </button>
                      </>
                    )}
                  </div>
                )}
              </>
            )}
            <footer>
              {page === 'saved'
                ? '收藏保存在当前浏览器。'
                : '推荐依据为公开业务信息或公告记录，采购意向需另行确认。'}
              <button onClick={() => show('help')}>数据说明</button>
            </footer>
          </>
        )}
      </main>
      <Workbench
        tool={tool}
        setTool={setTool}
        close={() => {
          setTool('')
          setFocusLead(undefined)
          setPaneContext(undefined)
        }}
        context={current}
        region={paneContext ? scope : region}
        inArea={(a, area) => !area || !a.country || inRegion[area]?.includes(a.country)}
        regions={Object.keys(regionNames)}
        defaultTarget={entry.get('targetId') || ''}
        sample={sample && current === p && !focusLead}
        model={agent}
        evidence={
          focusLead
            ? [focusLead.a]
            : current.product === p.product && page === 'discover'
              ? matches.map((x) => x.a)
              : shortlist(current)
        }
        search={(product, role, area) => {
          setTool('')
          setFocusLead(undefined)
          void search(product, role, { region: area, phrase: plan(product, role).term })
        }}
        inspect={(a, context) => select({ a, p: context })}
        setRegion={setRegion}
      />
      {dialog === 'profiles' && (
        <PublicAccounts
          profiles={profiles}
          close={close}
          open={(a) => {
            close()
            select({ a, p })
          }}
        />
      )}
      {dialog === 'introduce' && (
        <Introduce
          items={items}
          p={p}
          close={close}
          create={() => {
            close()
            create(p)
            setPage('rooms')
            window.scrollTo(0, 0)
          }}
        />
      )}
      {dialog === 'routes' && (
        <Dialog title="细化搜索" close={close}>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (keyword.trim())
                void search(refined.product, refined.role, {
                  phrase: refined.term,
                  region: routeRegion,
                  network,
                  route: direction,
                })
            }}
          >
            <label>
              产品关键词
              <input
                placeholder="输入产品名称或规格"
                maxLength={100}
                value={keyword}
                onChange={(e) => {
                  setKeyword(e.target.value)
                  setAngle('')
                }}
              />
            </label>
            <div className="tr-row">
              <Select
                label="全球"
                value={routeRegion}
                set={setRouteRegion}
                items={Object.keys(regionNames)}
              />
              <Select
                label="所有平台"
                value={network}
                set={setNetwork}
                items={Object.keys(platforms)}
              />
              <button className="tr-btn blue" disabled={!keyword.trim()} type="submit">
                <Search />
                检索{direction?.label || '全部方向'}
              </button>
            </div>
            {!!keyword.trim() && (
              <p className="fine">
                网页查询 ·{' '}
                {network
                  ? platformQuery(network, refined, routeRegion, direction)
                  : [searchPhrase(refined, direction), regionNames[routeRegion]]
                      .filter(Boolean)
                      .join(' ')}
              </p>
            )}
            <p className="fine">
              指定行业方向或平台后查询公开网页和已收录企业。综合查询还会检索公告和历史合同。
            </p>
          </form>
          {!!keyword.trim() && (
            <>
              {' '}
              <p className="muted">可选行业方向，点击已选项可取消。 先核实{refined.check}。</p>
              {refined.routes.map((t) => (
                <button
                  key={t.label}
                  className="path-row"
                  aria-pressed={angle === t.label}
                  onClick={() => setAngle(angle === t.label ? '' : t.label)}
                >
                  <Network />
                  <div>
                    <b>{t.label}</b>
                    <p>{t.why}</p>
                  </div>
                  {angle === t.label && <Check />}
                </button>
              ))}
              {related(refined).length > 0 && (
                <section>
                  <h4>沿配套产品继续找</h4>
                  <div className="tr-row">
                    {related(refined).map((item) => (
                      <button
                        key={item}
                        className="tr-btn"
                        onClick={() =>
                          search(item, refined.role, {
                            region: routeRegion,
                            network,
                            phrase: plan(item, refined.role).term,
                          })
                        }
                      >
                        {item}
                      </button>
                    ))}
                  </div>
                </section>
              )}
            </>
          )}
        </Dialog>
      )}
      {dialog === 'history' && (
        <Dialog title="最近的检索" close={close}>
          {recent.length ? (
            recent.map((s) => (
              <button className="room-line" key={s} onClick={() => search(s, p.role)}>
                <History />
                {s}
              </button>
            ))
          ) : (
            <p>当前浏览器还没有检索记录。</p>
          )}
          {!!recent.length && (
            <button
              className="tr-btn"
              onClick={() => {
                setRecent([])
                write('recent', [])
              }}
            >
              清空记录
            </button>
          )}
        </Dialog>
      )}
      {dialog === 'help' && (
        <Dialog title="如何判断一条推荐" close={close}>
          {model && (
            <section>
              <h4>产品规划 · {model}</h4>
              <p>
                选中模型后，新产品或身份的匹配会调用模型并可能消耗额度。仅提交产品描述和角色。当前页会复用最近的规划。关闭勾选使用本地规则。模型只提供检索方向。
              </p>
            </section>
          )}
          <section>
            <h4>企业官网</h4>
            <p>
              广场企业卡片引用公开资料，场景图仅为示意。企业卡片引用官网，社交链接来自该站点的公开链接。归属、可用性和业务现状需向对方核实。
            </p>
          </section>
          <section>
            <h4>欧盟 TED 公告</h4>
            <p>
              按产品词查询一年内的标题。采购方和历史中标方分开显示。多批次项目需查看原公告，已过期记录仅用于回溯。
            </p>
          </section>
          <section>
            <h4>世界银行项目</h4>
            <p>
              从公开采购公告中核对标的描述、联系机构和已列名的中标方。机构所在国可能与项目执行地不同。
            </p>
          </section>
          <section>
            <h4>美国联邦合同 · USAspending</h4>
            <p>
              在近三年的合同样本中复核产品描述，区分授予机构和承接方。日期对应合同起始日，地区按各方分别显示，无法据此判断正在采购。
            </p>
          </section>
          <section>
            <h4>公开检索</h4>
            <p>
              产品名将用于公开网页检索，请勿输入保密信息。地域是检索提示，未知地区的网页会保留。平台收录情况取决于公开索引和访问条件，不读取登录后的内容。
            </p>
          </section>
          <section>
            <h4>联系和对接</h4>
            <p>
              从官网或官方账号核实对方，再私下分享专属邀请。收藏与访问入口保存在此浏览器，清除数据会丢失入口。
            </p>
          </section>
        </Dialog>
      )}
      {selected && (
        <Detail
          {...selected}
          ask={() => {
            openTool('command', selected)
            select(undefined)
          }}
          saved={isSaved(selected)}
          toggle={() => changeSave(selected)}
          close={() => select(undefined)}
          room={() => {
            setTool('')
            setPaneContext(undefined)
            setFocusLead(undefined)
            create(selected.p)
            select(undefined)
            setPage('rooms')
            window.scrollTo(0, 0)
          }}
          explore={() => {
            const { a, p: context } = selected
            const route = context.routes.find((x) => x.label === a.sector)
            void search(context.product, context.role, { phrase: context.term, route })
          }}
        />
      )}
      {toast && (
        <div className="tr-toast" role="status">
          {toast}
        </div>
      )}
    </div>
  )
}
