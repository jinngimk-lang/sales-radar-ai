import { registry, web } from './evidence.js'
import { bank } from './bank.js'
import { planRoutes, plannerCapability } from './planner.js'
import { TradeError, roomService, localStore, postgresStore } from './rooms.js'
let rooms
const buckets = new Map()
function limit(ip, action) {
  const key = ip + ':' + action
  const now = Date.now()
  if (buckets.size > 4000) for (const [k, x] of buckets) if (x.until < now) buckets.delete(k)
  let b = buckets.get(key)
  if (!b || b.until < now) b = { count: 0, until: now + 60000 }
  buckets.set(key, b)
  return ++b.count <= (action === 'create' ? 10 : action === 'search' ? 32 : 120)
}
export async function tradeApi(path, body, ip = 'local', localFile) {
  if (path === 'trade/config') return [200, plannerCapability()]
  if (path === 'trade/rooms') {
    if (!limit(ip, body?.action === 'create' ? 'create' : 'room'))
      return [429, { error: '请求频繁，请稍后再试' }]
    const db = process.env.TRADE_DATABASE_URL
    if (!db && !localFile) return [503, { error: '洽谈室尚未连接共享数据库' }]
    try {
      rooms ??= (db ? postgresStore(db) : localStore(localFile)).then(roomService)
      const run = await rooms
      return [200, { ...(await run(body)), local: !db }]
    } catch (err) {
      if (err instanceof TradeError) return [400, { error: err.message }]
      rooms = undefined
      return [503, { error: '洽谈室存储不可用，请检查数据库或本地 Node 版本' }]
    }
  }
  if (!limit(ip, 'search')) return [429, { error: '请求频繁，请稍后重试' }]
  const { term, role, query, platform } = body || {}
  if (
    typeof term !== 'string' ||
    !term.trim() ||
    term.length > 100 ||
    !['buyer', 'seller', 'broker'].includes(role)
  )
    return [400, { error: '请检查检索词和角色' }]
  try {
    if (path === 'trade/plan')
      return [200, { plan: await planRoutes({ product: term, role }), model: plannerCapability().model }]
    if (path === 'trade/ted') return [200, await registry(term, role)]
    if (path === 'trade/bank') return [200, { items: await bank(term, role) }]
    if (
      path === 'trade/web' &&
      typeof query === 'string' &&
      query.length <= 300 &&
      typeof platform === 'string' &&
      platform.length < 30
    )
      return [200, { items: await web(term, query, platform) }]
    return [400, { error: '查询参数无效' }]
  } catch {
    return [503, { error: path === 'trade/ted' ? 'TED 查询暂不可用' : '公开网页检索暂不可用' }]
  }
}
