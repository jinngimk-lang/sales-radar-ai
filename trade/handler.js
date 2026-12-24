import { registry, web } from './evidence.js'
import { bank } from './bank.js'
import { agentCapability, answerAgent } from './agent.js'
import { federal } from './federal.js'
import { planRoutes, plannerCapability } from './planner.js'
import { TradeError, roomService, localStore, postgresStore, database } from './rooms.js'
import { createHmac } from 'node:crypto'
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
// One atomic update for both limits across all production instances.
export async function reservePlan(pool, ip, secret) {
  const day = new Date().toISOString().slice(0, 10)
  const client = createHmac('sha256', secret)
    .update(day + '/' + ip)
    .digest('hex')
  const result = await pool.query(
    `INSERT INTO trade_usage(day, total, clients) VALUES ($1, 1, jsonb_build_object($2::text, 1))
     ON CONFLICT (day) DO UPDATE SET total = trade_usage.total + 1,
       clients = jsonb_set(trade_usage.clients, ARRAY[$2::text],
         to_jsonb(coalesce((trade_usage.clients ->> $2::text)::integer, 0) + 1))
     WHERE trade_usage.total < 30 AND coalesce((trade_usage.clients ->> $2::text)::integer, 0) < 6
     RETURNING total`,
    [day, client],
  )
  return result.rowCount === 1
}
export async function tradeApi(path, body, ip = 'local', localFile) {
  if (path === 'trade/config') return [200, { ...plannerCapability(), agent: agentCapability() }]
  if (path === 'trade/health') {
    const db = process.env.TRADE_DATABASE_URL
    let storage = false
    try {
      if (db) {
        const pool = await database(db)
        await pool.query('SELECT body, total FROM trade_rooms, trade_usage LIMIT 0')
        storage = true
      }
    } catch {
      /* The public probe must never include a driver error. */
    }
    return [
      storage ? 200 : 503,
      {
        storage,
        planner: plannerCapability(),
        agent: agentCapability(),
        revision: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 12),
      },
    ]
  }
  if (path === 'trade/rooms') {
    if (!body || typeof body !== 'object' || Array.isArray(body)) return [400, { error: '请检查请求' }]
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
    if (path === 'trade/plan' || path === 'trade/agent') {
      if (path === 'trade/agent') {
        if (typeof body.message !== 'string' || !body.message.trim() || body.message.length > 1200)
          return [400, { error: '请填写 1 到 1200 字的问题' }]
        if (!agentCapability().enabled) return [503, { error: 'Agent 尚未配置，请查看设置' }]
      }
      if (plannerCapability().enabled && (process.env.VERCEL || process.env.TRADE_DATABASE_URL)) {
        const db = process.env.TRADE_DATABASE_URL
        if (!db) return [503, { error: '智能规划暂不可用' }]
        if (!(await reservePlan(await database(db), ip, db)))
          return [429, { error: '今日 AI 额度已用完，仍可使用普通搜索' }]
      }
      if (path === 'trade/agent') return [200, { data: await answerAgent(body) }]
      return [200, { plan: await planRoutes({ product: term, role }), model: plannerCapability().model }]
    }
    if (path === 'trade/ted') return [200, await registry(term, role)]
    if (path === 'trade/bank') return [200, { items: await bank(term, role) }]
    if (path === 'trade/federal') return [200, { items: await federal(term, role) }]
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
    if (path === 'trade/agent' || path === 'trade/plan')
      return [503, { error: '本次未取得完整回答，请稍后重试。没有自动重发。' }]
    return [503, { error: path === 'trade/ted' ? 'TED 查询暂不可用' : '公开网页检索暂不可用' }]
  }
}
