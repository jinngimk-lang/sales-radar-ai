import { useRef, useState, useEffect, useMemo } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  ArrowUpRight,
  Bookmark,
  Box,
  ChevronDown,
  CircleHelp,
  Compass,
  Earth,
  Globe2,
  History,
  LayoutGrid,
  LoaderCircle,
  MessagesSquare,
  Network,
  Package,
  Plus,
  Radar,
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
import { Globe } from './Globe'
import { AccountCard, Detail, Dialog, identity, read, write, api } from './components'
import { Rooms } from './Rooms'
import { PublicAccounts, Introduce } from './TradeDialogs'
import { accountsFor, isTimely as upcoming } from './connections'
import { createCommercialTarget, listCommercialTargets } from '../../services/commercial-targets'
import './trade.css'

type Saved = { a: Account; p: Plan }
const examples = ['咖啡生豆', '光伏组件', '工业机器人']
const tools = [
  ['AI 工作台', 'command'],
  ['商业目标', 'targets'],
  ['市场雷达', 'market'],
  ['高级搜索', 'discover'],
  ['沟通记录', 'communication'],
  ['已核实意向', 'intent'],
  ['设置', 'account'],
]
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
}
const titles = { seller: '全球买家', buyer: '全球供应商', broker: '全球供需' }
const unique = (values: string[]) => [...new Set(values.filter(Boolean))]
const tabs = [
  ['discover', '全球发现', Compass],
  ['saved', '我的收藏', Bookmark],
  ['rooms', '洽谈室', MessagesSquare],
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
const regionNames: Record<string, string> = {
  北美: 'North America',
  欧洲: 'Europe',
  东南亚: 'Southeast Asia',
  中东: 'Middle East',
  非洲: 'Africa',
  南美: 'South America',
  大洋洲: 'Oceania',
  东亚: 'East Asia',
}
const inRegion: Record<string, string[]> = {
  北美: ['美国', '加拿大', '墨西哥'],
  东南亚: '新加坡 马来西亚 泰国 印度尼西亚 越南 菲律宾 柬埔寨 老挝 文莱 东帝汶 缅甸'.split(' '),
  东亚: ['中国', '日本', '韩国', '蒙古'],
  南美: '哥伦比亚 巴西 阿根廷 智利 秘鲁 玻利维亚 巴拉圭 乌拉圭 厄瓜多尔 委内瑞拉 圭亚那 苏里南'.split(
    ' ',
  ),
  大洋洲: ['澳大利亚', '新西兰', '斐济', '萨摩亚', '汤加', '所罗门群岛', '巴布亚新几内亚', '瓦努阿图'],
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
  ...a.profiles.map((t) => t.label),
]
export function TradeHome() {
  const [invite, setInvite] = useState(() =>
    location.hash.startsWith('#invite=') ? location.hash.slice(8) : '',
  )
  const [page, setPage] = useState<Page>(
    invite || new URLSearchParams(location.search).get('view') === 'rooms' ? 'rooms' : 'discover',
  )
  const [english, setEnglish] = useState(() => new URLSearchParams(location.search).get('lang') === 'en')
  const [draft, setDraft] = useState('')
  const [region, setRegion] = useState('')
  const [p, setPlan] = useState(() => plan(examples[0], 'seller'))
  const [sample, setSample] = useState(true)
  const [sources, setSources] = useState<Option[]>([])
  const [selected, select] = useState<Saved>()
  const [saved, setSaved] = useState<Saved[]>(() => read('favorites', []))
  const [recent, setRecent] = useState<string[]>(() => read('recent', []))
  const [sector, filter] = useState('')
  const [country, setCountry] = useState('')
  const [platform, setPlatform] = useState('')
  const [side, setSide] = useState('')
  const [keyword, setKeyword] = useState('')
  const [angle, setAngle] = useState('')
  const [network, setNetwork] = useState('')
  const [dialog, show] = useState('')
  const [creating, create] = useState<Plan>()
  const [toast, notify] = useState('')
  const [count, setCount] = useState(12)
  const [scope, setScope] = useState('')
  const [timely, onlyTimely] = useState(false)
  const [model, setModel] = useState('')
  const [useModel, enable] = useState(false)
  const planned = useRef(new Map<string, Promise<Plan>>())
  const [planning, wait] = useState(false)
  useEffect(() => {
    api<{ model: string | null }>('config', {})
      .then((x) => setModel(x.model || ''))
      .catch(() => setModel(''))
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
    document.addEventListener('click', outside)
    return () => {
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
  function go(next: Page) {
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
        const k = identity(a)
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
  async function search(
    product: string,
    role: Role,
    opts: { phrase?: string; network?: string; route?: RouteIdea; region?: string } = {},
  ) {
    if (!product.trim()) return input.current?.focus()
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
          const pending = api<{ plan: { term: string; routes: RouteIdea[] } | null; model: string }>(
            'plan',
            { term: next.product, role },
            AbortSignal.timeout(78000),
          ).then((result) => (result.plan ? extendPlan(base, result.plan, result.model) : base))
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
      if (!searchRegion || searchRegion === '北美' || role !== 'seller')
        searches.push({ key: '美国合同', url: 'federal', query: term, platform: '' })
    }
    searches.push({
      key: focus || '公开网页',
      url: 'web',
      query: [commercial, areas, focus ? 'site:' + platforms[focus] : ''].join(' ').trim(),
      platform: focus || 'Website',
    })
    if (!focus) {
      const via = path || next.routes[0]
      searches.push({
        key: 'LinkedIn',
        url: 'web',
        query: [term, path?.alternates?.[0] || via.terms, areas, 'site:linkedin.com/company'].join(' '),
        platform: 'LinkedIn',
      })
      const secondary = path || next.routes[1]
      const social = role === 'buyer' ? 'Alibaba' : 'Instagram'
      searches.push({
        key: social,
        url: 'web',
        query: [term, path?.alternates?.[1] || secondary.terms, areas, 'site:' + platforms[social]].join(
          ' ',
        ),
        platform: social,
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
    show('')
    select(undefined)
    const history = unique([product.trim(), ...recent]).slice(0, 10)
    setRecent(history)
    write('recent', history)
    setNetwork(focus)
    setKeyword(term)
    setAngle(path?.label || '')
    await Promise.all(
      searches.map(async (s) => {
        const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(23000)])
        let status = '',
          items: Account[] = []
        try {
          const data = await api<{ items: Account[]; partial?: boolean }>(
            s.url,
            { term, role, query: s.query, platform: s.platform },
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
          status = (items.length ? items.length + ' 条' : '无匹配') + (data.partial ? '（部分）' : '')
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
  const items = list.map((x) => x.a)
  const profiles = accountsFor(items)
  const reset = () => {
    setNetwork(selectedPlatform)
    setKeyword(p.term)
    setAngle(activeRoute)
    show('routes')
  }
  async function target() {
    const goal =
      p.role === 'seller' ? 'FIND_BUYERS' : p.role === 'buyer' ? 'FIND_SUPPLIERS' : 'FIND_PARTNERS'
    try {
      if ((await listCommercialTargets()).some((t) => t.goal === goal && t.product === p.product))
        return notify('商业目标中已存在')
      await createCommercialTarget({
        name: p.product + ' · ' + titles[p.role],
        goal,
        product: p.product,
      })
      notify('已添加到商业目标')
    } catch {
      notify('请检查产品名是否至少有两个字符及本地存储空间')
    }
  }
  const close = () => show('')
  return (
    <div className="trade">
      <div className="sky">
        <header className="tr-nav">
          <div className="wrap">
            <button className="tr-logo" onClick={() => go('discover')}>
              <span>
                <Radar />
              </span>
              Sales Radar <b>AI</b>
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
                {tabs.map(([k, t, I]) => (
                  <button key={k} aria-current={page === k ? 'page' : undefined} onClick={() => go(k)}>
                    <I />
                    {t}
                  </button>
                ))}
                <details ref={toolsMenu}>
                  <summary>
                    <LayoutGrid />
                    更多工具
                    <ChevronDown />
                  </summary>
                  <div>
                    {tools.map(([t, r]) => (
                      <Link key={r} to={'/app/' + r}>
                        {t}
                        <ArrowUpRight />
                      </Link>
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
                <button aria-label="历史搜索" title="历史搜索" onClick={() => show('history')}>
                  <History />
                </button>
                <button aria-label="帮助" onClick={() => show('help')}>
                  <CircleHelp />
                </button>
                <i />
                <Link to="/app/account" title="工作区设置" aria-label="工作区设置">
                  <Settings2 />
                </Link>
              </div>
            )}
          </div>
        </header>
        {page === 'discover' && (
          <div className="hero wrap">
            <Globe />
            <div className="hero-copy">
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
              <h1>
                {p.role === 'broker' ? '用产品连接' : '为你的产品找到'}
                <span>{titles[p.role]}</span>
              </h1>
              <p>
                从产品用途拓展关联行业，发现有公开来源的
                {p.role === 'seller' ? '潜在买家' : p.role === 'buyer' ? '供应商' : '供需双方'}
                和平台账号。
              </p>
              <form
                className="finder"
                onSubmit={(e) => {
                  e.preventDefault()
                  void search(draft, p.role)
                }}
              >
                <Search />
                <input
                  ref={input}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="输入产品名称或规格"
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
                    items={Object.keys(regionNames)}
                    value={region}
                    set={(v) => {
                      setRegion(v)
                      if (draft.trim()) void search(draft, p.role, { region: v })
                    }}
                  />
                </div>
                <button className="launch" type="submit">
                  开始匹配 <ArrowRight />
                </button>
              </form>
              <div className="examples">
                试试
                {examples.map((s) => (
                  <button key={s} onClick={() => search(s, p.role)}>
                    {s}
                    <ArrowUpRight size={13} />
                  </button>
                ))}
                {model && (
                  <label
                    className="model-choice"
                    title="仅在匹配时发送产品名和身份，可能消耗模型额度。关闭后使用本地规则。"
                  >
                    <input
                      type="checkbox"
                      checked={useModel}
                      onChange={(e) => enable(e.target.checked)}
                    />
                    AI 扩展 · {model}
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
            en={english}
            role={creating?.role || p.role}
            product={creating?.product || (!sample ? p.product : '')}
            invite={invite}
            creating={!!creating}
            leave={() => go('rooms')}
          />
        ) : (
          <>
            <div className="tr-between result-title">
              <div className="tr-row">
                <h2>
                  {page === 'saved'
                    ? '我的收藏'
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
                    {sample ? ' · 示例' : ''}
                  </div>
                )}
              </div>
              {page === 'discover' ? (
                <div className="tr-row">
                  {!sample && (
                    <button className="tr-btn" onClick={target}>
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
                    行业路径 <span>{p.routes.length}</span>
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
                  优先核实{p.check}
                  <span className="fine">
                    {planning ? '正在扩展行业' : p.model ? p.model + ' 建议' : '规则推导'} · {p.term}
                  </span>
                </div>
                <div className="tr-row">
                  <button
                    aria-pressed={!activeRoute && !selectedPlatform}
                    onClick={() => search(p.product, p.role)}
                  >
                    综合
                  </button>
                  {p.routes.map((t) => (
                    <button
                      key={t.label}
                      title={t.why}
                      aria-pressed={activeRoute === t.label}
                      onClick={() => search(p.product, p.role, { route: t, phrase: p.term })}
                    >
                      {t.label}
                      <ArrowUpRight size={13} />
                    </button>
                  ))}
                </div>
                {activeRoute && <p>{p.routes.find((x) => x.label === activeRoute)?.why}</p>}
              </div>
            )}
            {page === 'discover' && !sample && (
              <div className="progress">
                {loading ? <LoaderCircle className="spinning" /> : <Globe2 />}
                {sources.map((x) => (
                  <span key={x.key}>
                    {x.key} ·{' '}
                    {x.status === '无匹配' && profiles.some((a) => a.label === x.key)
                      ? '索引未新增'
                      : x.status}
                  </span>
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
                <button onClick={() => show('routes')} className="text-link">
                  调整检索
                </button>
              </div>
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
                <SlidersHorizontal size={16} />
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
            <div className="results" aria-live="polite">
              {matches.slice(0, count).map((pair) => (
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
            {count < matches.length && (
              <button className="tr-btn more" onClick={() => setCount(count + 12)}>
                显示更多
                <ChevronDown />
              </button>
            )}
            {!matches.length && (
              <div className="blank">
                <Box />
                {page === 'saved' && !list.length ? (
                  <>
                    <h3>收藏值得跟进的企业</h3>
                    <p>在企业卡片上点击书签，保存产品、身份和证据。</p>
                  </>
                ) : list.length ? (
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
                      <p>也可在搜索框下开启 AI 扩展，重新匹配行业和英文关键词。可能消耗模型额度。</p>
                    )}
                    <button className="tr-btn" onClick={reset}>
                      <Workflow />
                      探索行业路径
                    </button>
                  </>
                )}
              </div>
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
        <Dialog title={p.product + ' · 行业路径'} close={close}>
          <p className="muted">以下是待验证的应用方向。先核实{p.check}，再选择方向细查。</p>
          {p.routes.map((t) => (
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
              <ChevronDown />
            </button>
          ))}
          {related(p).length > 0 && (
            <section>
              <h4>沿配套产品继续找</h4>
              <div className="tr-row">
                {related(p).map((item) => (
                  <button key={item} className="tr-btn" onClick={() => search(item, p.role)}>
                    {item}
                    <ArrowUpRight />
                  </button>
                ))}
              </div>
            </section>
          )}
          <section>
            <h4>检索公开账号和公告</h4>
            <label>
              产品关键词
              <input maxLength={100} value={keyword} onChange={(e) => setKeyword(e.target.value)} />
            </label>
            <div className="tr-row">
              <Select label="所有平台" value={network} set={setNetwork} items={Object.keys(platforms)} />
              <button
                className="tr-btn blue"
                disabled={!keyword.trim()}
                onClick={() =>
                  search(p.product, p.role, {
                    phrase: keyword,
                    network,
                    route: p.routes.find((x) => x.label === angle),
                  })
                }
              >
                <Search />
                检索{angle || '全部方向'}
              </button>
            </div>
            <p className="fine">
              网页查询 ·{' '}
              {searchPhrase(
                { ...p, term: keyword },
                p.routes.find((x) => x.label === angle),
              )}{' '}
              {regionNames[region]} {network ? 'site:' + platforms[network] : ''}
            </p>
            <p className="fine">
              更换产品关键词后按新产品重新规划。指定行业或平台时检索公开网页和已收录企业，综合查询另查公告和历史合同。
            </p>
          </section>
        </Dialog>
      )}
      {dialog === 'history' && (
        <Dialog title="最近的检索" close={close}>
          {recent.length ? (
            recent.map((s) => (
              <button className="room-line" key={s} onClick={() => search(s, p.role)}>
                <History />
                {s}
                <ArrowUpRight />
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
              首屏以咖啡生豆展示真实资料。企业卡片引用官网，社交链接来自该站点的公开链接。归属、可用性和业务现状需向对方核实。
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
          saved={isSaved(selected)}
          toggle={() => changeSave(selected)}
          close={() => select(undefined)}
          room={() => {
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
