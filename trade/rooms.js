import { createHash, randomBytes, randomUUID } from 'node:crypto'
const roles = ['buyer', 'seller', 'broker']
const secret = () => randomBytes(32).toString('base64url')
const digest = (value) => createHash('sha256').update(String(value)).digest('hex')
export class TradeError extends Error {}
function check(ok, message = '链接无效、已使用或已过期') {
  if (!ok) throw new TradeError(message)
}
function field(value, max = 100) {
  check(typeof value === 'string' && value.trim() && value.length <= max, '请检查输入内容和字数')
  return value.trim()
}
export function roomService(store) {
  return async ({ action, id, role, name, product, token, invite, text, terms, revision, clientId }) => {
    const creating = action === 'create'
    if (creating) id = randomUUID()
    check(typeof id === 'string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id))
    return store(id, action, (room) => {
      const now = Date.now()
      let grant
      if (creating) {
        check(!room && roles.includes(role))
        room = {
          id,
          product: field(product),
          owner: role,
          members: [],
          invites: {},
          messages: [],
          terms: '',
          revision: 0,
          agreed: [],
          created: now,
        }
      } else check(room)
      if (creating || action === 'join' || action === 'preview') {
        if (!creating) {
          check(typeof invite === 'string' && invite.length === 43)
          role = roles.find((key) => room.invites[key]?.hash === digest(invite))
          check(role && room.invites[role].until > now && !room.members.some((m) => m.role === role))
          if (action === 'preview') return { room, result: { role, product: room.product } }
          delete room.invites[role]
        }
        grant = secret()
        room.members.push({ role, name: field(name, 40), hash: digest(grant) })
      } else {
        check(typeof token === 'string' && token.length === 43)
        const me = room.members.find((m) => m.hash === digest(token))
        check(me)
        if (action === 'invite') {
          check(
            me.role === room.owner && roles.includes(role) && !room.members.some((m) => m.role === role),
          )
          grant = secret()
          room.invites[role] = { hash: digest(grant), until: now + 86400000 }
          return { room, result: { invite: grant } }
        }
        if (action === 'revoke') {
          check(me.role === room.owner && roles.includes(role) && room.invites[role])
          delete room.invites[role]
        }
        role = me.role
        if (action === 'say') {
          const nonce = field(clientId, 80)
          check(room.messages.length < 1000, '本室已达 1000 条，请新开洽谈室')
          if (!room.messages.some((m) => m.role === role && m.nonce === nonce)) {
            room.messages.push({ id: randomUUID(), role, text: field(text, 1600), at: now, nonce })
          }
        } else if (action === 'intent' || action === 'withdraw') {
          check(
            room.terms &&
              revision === room.revision &&
              ['buyer', 'seller'].includes(role) &&
              room.agreed.includes(role),
            '请先核对本版要点，再由买卖双方分别确认意向',
          )
          room.intent ??= {}
          if (action === 'withdraw') delete room.intent[role]
          else room.intent[role] ??= now
        } else if (action === 'terms' || action === 'agree') {
          check(revision === room.revision, '要点已更新，请重新核对')
          if (action === 'terms') {
            room.terms = field(terms, 1200)
            room.revision++
            room.agreed = []
            room.intent = {}
            room.editor = role
          } else {
            check(room.terms)
            if (!room.agreed.includes(role)) room.agreed.push(role)
          }
        } else check(action === 'read' || action === 'revoke')
      }
      const { invites, members, ...shared } = room
      return {
        room,
        result: {
          ...shared,
          members: members.map(({ role, name }) => ({ role, name })),
          pending: role === room.owner ? roles.filter((k) => invites[k]?.until > now) : [],
          role,
          token: grant,
        },
      }
    })
  }
}
export function memoryStore() {
  const map = new Map()
  return (id, action, update) => {
    const { room, result } = update(structuredClone(map.get(id)))
    map.set(id, room)
    return structuredClone(result)
  }
}
export async function localStore(path) {
  const { DatabaseSync } = await import('node:sqlite')
  const db = new DatabaseSync(path)
  db.exec(
    'PRAGMA busy_timeout=3000; CREATE TABLE IF NOT EXISTS rooms (id TEXT PRIMARY KEY, body TEXT NOT NULL)',
  )
  const read = db.prepare('SELECT body FROM rooms WHERE id=?')
  const save = db.prepare('INSERT OR REPLACE INTO rooms(id,body) VALUES (?,?)')
  return (id, action, update) => {
    db.exec('BEGIN IMMEDIATE')
    try {
      const old = read.get(id)
      const { room, result } = update(old && JSON.parse(old.body))
      if (!['read', 'preview'].includes(action)) save.run(id, JSON.stringify(room))
      db.exec('COMMIT')
      return result
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  }
}
let poolPromise
export function database(connectionString) {
  poolPromise ??= createPool(connectionString).catch((error) => {
    poolPromise = undefined
    throw error
  })
  return poolPromise
}
async function createPool(connectionString) {
  const { default: pg } = await import('pg')
  const pool = new pg.Pool({
    connectionString,
    max: 3,
    connectionTimeoutMillis: 9000,
    idleTimeoutMillis: 10000,
  })
  pool.on('error', () => console.warn('Idle trade database connection interrupted'))
  return pool
}
export async function postgresStore(connectionString) {
  const pool = await database(connectionString)
  return async (id, action, update) => {
    if (action === 'read' || action === 'preview') {
      const old = await pool.query('SELECT body FROM trade_rooms WHERE id=$1', [id])
      return update(old.rows[0]?.body).result
    }
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      const old = await client.query('SELECT body FROM trade_rooms WHERE id=$1 FOR UPDATE', [id])
      const { room, result } = update(old.rows[0]?.body)
      if (action === 'create')
        await client.query('INSERT INTO trade_rooms(id,body) VALUES ($1,$2)', [id, room])
      else await client.query('UPDATE trade_rooms SET body=$2 WHERE id=$1', [id, room])
      await client.query('COMMIT')
      return result
    } catch (error) {
      await client.query('ROLLBACK')
      throw error
    } finally {
      client.release()
    }
  }
}
