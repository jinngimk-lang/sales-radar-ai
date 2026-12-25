import { gallery, type Inquiry } from './publishing'
import { getCachedCommunicationSessions } from '../../services/communication-candidate-cache'
import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, Check, MessagesSquare, Plus, Send, UserPlus } from 'lucide-react'
import { api, CopyButton, read, write } from './components'
import { Role, roles as zh } from './planner'

type Access = { id: string; token: string; role: Role; product: string }
type Message = { role: Role; id: string; text: string; at: number }
interface State extends Access {
  owner: Role
  local: boolean
  members: { role: Role; name: string }[]
  messages: Message[]
  terms: string
  revision: number
  editor?: Role
  agreed: Role[]
  pending: Role[]
  intent?: Partial<Record<Role, number>>
}
const keys = Object.keys(zh) as Role[]
const englishRoles = { seller: 'Seller', buyer: 'Buyer', broker: 'Intermediary' }
function translateError(error: string, en: boolean) {
  if (!en || !error) return error
  if (error.includes('链接'))
    return 'This invitation is invalid, expired or already used. Please request a new one.'
  if (error.includes('要点'))
    return 'The terms have changed. Review the latest version before confirming.'
  if (error.includes('请求频繁')) return 'Too many requests. Please try again shortly.'
  if (error.includes('1000')) return 'Message limit reached. Please start a new discussion.'
  if (error.includes('输入')) return 'Check the required fields and length limits.'
  return 'Could not connect. Please try again.'
}
function problem(err: unknown) {
  return err instanceof Error && /[\u4e00-\u9fff]/.test(err.message)
    ? err.message
    : '暂时无法连接，请稍后重试'
}
type Section = 'rooms' | 'communication' | 'intent'
export function Rooms({
  initialTab,
  en,
  role,
  product,
  invite,
  creating = false,
  leave,
}: {
  initialTab: Section
  en: boolean
  role: Role
  product: string
  invite: string
  creating?: boolean
  leave: () => void
}) {
  const roles = en ? englishRoles : zh
  const [recents, setRecents] = useState(() => read<Access[]>('rooms', []))
  const [previous] = useState(() =>
    getCachedCommunicationSessions().filter(
      (x) => x.customerName && /^https?:\/\//i.test(x.sourceUrl || ''),
    ),
  )
  const [active, setActive] = useState<Access>()
  const [tab, switchTab] = useState<Section>(initialTab)
  const [records, setRecords] = useState<{ access: Access; state?: State }[]>([])
  const [loading, load] = useState(false)
  const [batch, more] = useState(1)
  type Invitation = { id: string; title: string; byline: string; source: string }
  type Pending = { id: string; title: string; count: number }
  const [pending, setPending] = useState<Pending[]>([])
  const [invitations, setInvitations] = useState<Invitation[]>([])
  const [inbox, setInbox] = useState<Inquiry[]>([])
  const [issue, setIssue] = useState('')
  const [revision, refresh] = useState(0)
  useEffect(() => {
    if (active || invite || !read('publisher', '')) return
    let live = true
    gallery<{ items: Inquiry[]; invites?: Invitation[]; pending?: Pending[] }>('inbox')
      .then(({ items, invites, pending }) => {
        if (!live) return
        setInvitations(invites || [])
        setPending(pending || [])
        setIssue('')
        setInbox(items)
        const next = read<Access[]>('rooms', [])
        const added = items.flatMap((i) =>
          i.room && i.token && !next.some((x) => x.id === i.room)
            ? [{ id: i.room, product: i.product, token: i.token, role: i.role }]
            : [],
        )
        if (added.length) {
          const rows = [...added, ...next]
          write('rooms', rows)
          setRecents(rows)
        }
      })
      .catch(() => {
        if (live) setIssue(en ? 'Could not sync.' : '无法同步站内询问，请刷新重试')
      })
    return () => {
      live = false
    }
  }, [active, revision, invite, en])
  async function respond(action: string, id: string) {
    setBusy(true)
    try {
      await gallery(action, { id })
      refresh((v) => v + 1)
    } catch (e) {
      setIssue(problem(e))
    } finally {
      setBusy(false)
    }
  }
  useEffect(() => {
    if (tab === 'rooms' || active || invite) return
    let live = true
    load(true)
    const part = recents.slice((batch - 1) * 10, batch * 10)
    Promise.all(
      part.map(async (access) => {
        try {
          const state = await api<State>('rooms', {
            id: access.id,
            token: access.token,
            action: 'read',
          })
          return { access, state }
        } catch {
          return { access, state: undefined }
        }
      }),
    ).then((rows) => {
      if (live) {
        setRecords(rows)
        load(false)
      }
    })
    return () => {
      live = false
    }
  }, [tab, active, recents, batch, revision, invite])
  const visible = records.filter(
    ({ state }) =>
      state && (tab === 'communication' || (state.intent?.buyer && state.intent.seller)),
  )
  const [form, show] = useState(creating || !!invite)
  const [name, setName] = useState('')
  const [current, setRole] = useState(role)
  const [item, setProduct] = useState(product)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [roomId, secret] = invite.split('.')
  const [preview, setPreview] = useState<{ role: Role; product: string }>()
  useEffect(() => {
    if (!invite) return
    let valid = true
    setPreview(undefined)
    api<{ role: Role; product: string }>('rooms', { action: 'preview', id: roomId, invite: secret })
      .then((data) => {
        if (valid) setPreview(data)
      })
      .catch((error) => {
        if (valid) setErr(problem(error))
      })
    return () => {
      valid = false
    }
  }, [invite, roomId, secret])
  if (active)
    return (
      <Thread
        en={en}
        key={active.token}
        access={active}
        exit={() => {
          setActive(undefined)
          show(false)
        }}
      />
    )
  return (
    <div className="tr-rooms" lang={en ? 'en' : 'zh-CN'}>
      <div className="tr-between">
        <h2>{en ? 'Discussions' : '洽谈室'}</h2>
        {!form && (
          <button className="tr-btn blue" onClick={() => show(true)}>
            <Plus />
            {en ? 'New discussion' : '新建洽谈'}
          </button>
        )}
      </div>
      {form ? (
        <form
          className="panel"
          onSubmit={async (e) => {
            e.preventDefault()
            setBusy(true)
            setErr('')
            try {
              const result = await api<State>(
                'rooms',
                invite
                  ? { action: 'join', id: roomId, invite: secret, name }
                  : { action: 'create', role: current, product: item, name },
              )
              const access = {
                id: result.id,
                product: result.product,
                token: result.token,
                role: result.role,
              }
              const list = [access, ...read<Access[]>('rooms', [])]
              write('rooms', list)
              setRecents(list)
              setActive(access)
              if (invite)
                history.replaceState(
                  null,
                  '',
                  location.pathname + '?view=rooms&lang=' + (en ? 'en' : 'zh'),
                )
            } catch (e) {
              setErr(problem(e))
            } finally {
              setBusy(false)
            }
          }}
        >
          <h3>
            {invite
              ? preview
                ? (en ? 'Invitation · ' : '受邀加入 · ') +
                  roles[preview.role] +
                  ' · ' +
                  preview.product
                : err
                  ? en
                    ? 'Invitation unavailable'
                    : '邀请暂不可用'
                  : en
                    ? 'Checking invitation…'
                    : '正在核实邀请…'
              : en
                ? 'Create a private discussion'
                : '创建邀请制洽谈室'}
          </h3>
          <p className="muted">
            {en
              ? 'Members will see your display name, messages and shared terms. Verify identities separately and keep sensitive information private.'
              : '加入后，室内成员可见你的称呼、消息与交易要点。请先核验对方身份，勿分享敏感资料。'}
          </p>
          {!invite && (
            <>
              <label>
                {en ? 'My role' : '我的身份'}
                <select value={current} onChange={(e) => setRole(e.target.value as Role)}>
                  {keys.map((k) => (
                    <option key={k} value={k}>
                      {roles[k]}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {en ? 'Product' : '产品'}
                <input
                  maxLength={100}
                  required
                  value={item}
                  onChange={(e) => setProduct(e.target.value)}
                  placeholder={en ? 'Product and specifications' : '产品与规格'}
                />
              </label>
            </>
          )}
          <label>
            {en ? 'Display name' : '对外称呼'}
            <input
              maxLength={40}
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={en ? 'Company or nickname' : '公司简称或昵称'}
            />
          </label>
          {err && <p role="alert">{translateError(err, en)}</p>}
          <div className="tr-row">
            <button
              disabled={busy || !name.trim() || (invite ? !preview : !item.trim())}
              className="tr-btn blue"
            >
              {invite
                ? en
                  ? 'Join discussion'
                  : '确认加入'
                : en
                  ? 'Create discussion'
                  : '创建洽谈室'}
            </button>
            <button
              type="button"
              className="tr-btn"
              onClick={() => (invite ? leave() : show(false))}
            >
              {en ? 'Cancel' : '取消'}
            </button>
          </div>
          {!invite && (
            <p className="fine">
              {en
                ? 'You can copy separate invitations after creating the room. Nobody will be contacted automatically.'
                : '创建后可分别复制邀请链接。不会自动邀请推荐企业，也不会向外部平台发送消息。'}
            </p>
          )}
        </form>
      ) : (
        <>
          <div className="wb-tabs room-tabs">
            {(
              [
                ['rooms', en ? 'All rooms' : '全部洽谈'],
                ['communication', en ? 'Messages' : '沟通记录'],
                ['intent', en ? 'Mutual interest' : '已核实意向'],
              ] as const
            ).map(([k, t]) => (
              <button
                key={k}
                aria-pressed={tab === k}
                onClick={() => {
                  switchTab(k)
                  more(1)
                  refresh((n) => n + 1)
                }}
              >
                {t}
              </button>
            ))}
          </div>
          {tab === 'rooms' ? (
            <>
              <p className="muted">
                {en
                  ? 'Your room access is stored in this browser. Clearing site data removes your access.'
                  : '本浏览器保存的成员入口。分享邀请后，对方可在同一服务上加入。'}
              </p>
              {read('publisher', '') && (
                <>
                  <div className="tr-between">
                    <h3>{en ? 'Post inquiries' : '广场询问'}</h3>
                    <button className="text-link" onClick={() => refresh((n) => n + 1)}>
                      {en ? 'Refresh' : '刷新询问'}
                    </button>
                  </div>
                  {issue && <p role="alert">{issue}</p>}
                  {pending.map((v) => (
                    <div className="panel" key={v.id}>
                      <b>
                        {en ? 'Pending applications' : '组队报名待审核'} · {v.count}
                      </b>
                      <p>{v.title}</p>
                      <a className="tr-btn" href={'/app/home?card=' + v.id}>
                        {en ? 'Review applications' : '查看简历与提议'}
                      </a>
                    </div>
                  ))}
                  {invitations.map((v) => (
                    <div className="panel" key={v.id}>
                      <b>
                        {en ? 'Team invitation' : '组队邀请'} · {v.byline}
                      </b>
                      <p>
                        {v.source} · {v.title}
                      </p>
                      <a className="tr-btn" href={'/app/home?card=' + v.id}>
                        {en ? 'Review project' : '查看提议与分成'}
                      </a>
                    </div>
                  ))}
                  {inbox
                    .filter((x) => !x.room)
                    .map((x) => (
                      <div className="panel" key={x.id}>
                        <b>
                          {x.title} · {x.incoming ? (en ? 'From ' : '来自 ') : en ? 'To ' : '发给 '}
                          {x.name}
                          {x.automated && (en ? ' · Agent' : ' · Agent 代询')}
                        </b>
                        <p style={{ overflowWrap: 'anywhere' }}>{x.text}</p>
                        {x.incoming ? (
                          <div className="tr-row">
                            <button
                              className="tr-btn blue"
                              disabled={busy}
                              onClick={() => respond('accept', x.id)}
                            >
                              {en ? 'Accept' : '接受洽谈'}
                            </button>
                            <button
                              className="tr-btn"
                              disabled={busy}
                              onClick={() => respond('dismiss', x.id)}
                            >
                              {en ? 'Decline' : '婉拒'}
                            </button>
                          </div>
                        ) : (
                          <small>{en ? 'Awaiting reply' : '等待发布者接受'}</small>
                        )}
                      </div>
                    ))}
                  {!pending.length && !invitations.length && !inbox.some((x) => !x.room) && (
                    <p className="fine">{en ? 'No pending inquiries' : '暂无待处理的询问'}</p>
                  )}
                </>
              )}
              {!recents.length &&
                !pending.length &&
                !invitations.length &&
                !inbox.some((x) => !x.room) && (
                  <div className="blank">
                    <MessagesSquare />
                    <h3>{en ? 'No discussions yet' : '还没有洽谈'}</h3>
                    <p>
                      {en
                        ? 'Invite a buyer, seller or intermediary to review requirements together.'
                        : '创建一个房间，邀请买家、卖家或中间商共同核对需求。'}
                    </p>
                  </div>
                )}
              {recents.map((a) => (
                <button className="room-line" key={a.token} onClick={() => setActive(a)}>
                  <MessagesSquare />
                  {a.product} · {roles[a.role]}
                </button>
              ))}
            </>
          ) : (
            <>
              <p className="muted">
                {tab === 'communication'
                  ? en
                    ? 'Messages in rooms you have joined.'
                    : '仅展示你已加入的洽谈室内的消息。外部草稿和收藏不会记为已发送。'
                  : en
                    ? 'Both buyer and seller must confirm interest in the same version.'
                    : '仅展示买卖双方对同一版要点明确表达合作意向的记录。成员身份自填，不等同于企业认证或成交。'}
              </p>
              {tab === 'communication' && !!previous.length && (
                <details className="panel">
                  <summary>
                    {en ? 'Previous research, no messages sent' : '旧版待核实线索，未计入消息'} ·{' '}
                    {previous.length}
                  </summary>
                  {previous.map((x) => (
                    <a
                      key={x.id}
                      className="room-line"
                      href={x.sourceUrl}
                      rel="noreferrer"
                      target="_blank"
                    >
                      {x.customerName} · {x.platform}
                    </a>
                  ))}
                </details>
              )}
              {loading ? (
                <p>{en ? 'Loading…' : '正在同步…'}</p>
              ) : (
                <>
                  {records.some((r) => !r.state) && (
                    <p role="alert">
                      {en ? 'Some rooms could not be loaded.' : '部分洽谈暂时无法同步。'}{' '}
                      <button className="text-link" onClick={() => refresh((n) => n + 1)}>
                        {en ? 'Retry' : '重试'}
                      </button>
                    </p>
                  )}
                  {!visible.length && (
                    <div className="blank">
                      <MessagesSquare />
                      <h3>
                        {tab === 'intent'
                          ? en
                            ? 'No mutual confirmations yet'
                            : '尚无双方确认的意向'
                          : en
                            ? 'No discussions yet'
                            : '暂无沟通记录'}
                      </h3>
                      <p>
                        {en
                          ? 'Open a room to share terms and confirm interest.'
                          : '先在洽谈室分享交易要点。买方和卖方核对同一版后，可分别确认合作意向。'}
                      </p>
                      <button className="tr-btn" onClick={() => switchTab('rooms')}>
                        {en ? 'View discussions' : '查看全部洽谈'}
                      </button>
                    </div>
                  )}
                  {visible.map(({ access, state: r }) => {
                    if (!r) return null
                    const last = r.messages[r.messages.length - 1]
                    return (
                      <button
                        className="room-line summary-row"
                        key={access.id}
                        onClick={() => setActive(access)}
                      >
                        <strong>
                          {r.product} · {roles[r.role]}
                        </strong>
                        {tab === 'intent' ? (
                          <>
                            <span>
                              {en ? 'Version ' : '第 '}
                              {r.revision}
                              {en ? '' : ' 版'} ·{' '}
                              {new Date(
                                Math.max(r.intent!.buyer!, r.intent!.seller!),
                              ).toLocaleString()}
                            </span>
                            <span>{r.terms.slice(0, 110)}</span>
                          </>
                        ) : last ? (
                          <span>
                            {roles[last.role]} · {new Date(last.at).toLocaleString()} ·{' '}
                            {last.text.slice(0, 130)}
                          </span>
                        ) : (
                          <span>{en ? 'No messages yet' : '暂未发言'}</span>
                        )}
                      </button>
                    )
                  })}
                  {recents.length > 10 && (
                    <div className="tr-row">
                      <button
                        className="tr-btn"
                        disabled={batch === 1}
                        onClick={() => more(batch - 1)}
                      >
                        {en ? 'Previous' : '上一页'}
                      </button>
                      {batch}
                      <button
                        className="tr-btn"
                        disabled={batch * 10 >= recents.length}
                        onClick={() => more(batch + 1)}
                      >
                        {en ? 'Next' : '下一页'}
                      </button>
                    </div>
                  )}
                </>
              )}
            </>
          )}
        </>
      )}
    </div>
  )
}
function Thread({ access, exit, en }: { access: Access; exit: () => void; en: boolean }) {
  const roles = en ? englishRoles : zh
  const [inviteEnglish, setInviteEnglish] = useState(en)
  const [room, setRoom] = useState<State>()
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [writing, setWriting] = useState<{ terms: string; revision: number }>()
  const [message, setMessage] = useState('')
  const [link, setLink] = useState('')
  const [linkRole, setLinkRole] = useState<Role>()
  const inviteUrl = inviteEnglish ? link.replace('#invite=', '?lang=en#invite=') : link
  const box = useRef<HTMLDivElement>(null)
  const sequence = useRef(0),
    sending = useRef(false)
  const nonce = useRef('')
  async function run(action: string, fields: Record<string, unknown> = {}) {
    if (sending.current) return false
    const seq = ++sequence.current
    if (action !== 'read') {
      sending.current = true
      setBusy(true)
    }
    try {
      const response = await api<State & { invite?: string }>('rooms', {
        action,
        id: access.id,
        token: access.token,
        ...fields,
      })
      if (seq !== sequence.current) return false
      if (response.invite) {
        setLinkRole(fields.role as Role)
        setLink(
          location.origin +
            '/app/home#invite=' +
            access.id +
            '.' +
            response.invite +
            '.' +
            fields.role,
        )
        setRoom((old) =>
          old ? { ...old, pending: [...new Set([...old.pending, fields.role as Role])] } : old,
        )
      } else {
        if (action === 'revoke' && linkRole === fields.role) setLink('')
        setRoom(response)
      }
      setErr('')
      return true
    } catch (e) {
      if (seq === sequence.current) setErr(problem(e))
      return false
    } finally {
      if (action !== 'read') {
        sending.current = false
        setBusy(false)
      }
    }
  }
  useEffect(() => {
    let disposed = false,
      timer: number
    const poll = async () => {
      if (!document.hidden) await run('read')
      if (!disposed) timer = window.setTimeout(poll, 4000)
    }
    void poll()
    return () => {
      disposed = true
      clearTimeout(timer)
      sequence.current++
    }
  }, [])
  useEffect(() => {
    if (box.current) box.current.scrollTop = box.current.scrollHeight
  }, [room?.messages.length])
  return (
    <div className="tr-rooms" lang={en ? 'en' : 'zh-CN'}>
      <button onClick={exit} className="text-link">
        <ArrowLeft size={16} />
        {en ? 'All discussions' : '全部洽谈'}
      </button>
      <h2>{access.product}</h2>
      {err && <p role="alert">{translateError(err, en)}</p>}
      {!room && !err && <p>{en ? 'Loading messages…' : '正在读取消息…'}</p>}
      {room && (
        <>
          <p className="muted">
            {room.local
              ? en
                ? 'Local storage · '
                : '本机数据库 · 仅能从可访问此服务的浏览器加入。'
              : en
                ? 'Shared room · '
                : '共享数据库 · '}
            {en
              ? 'Names are self-reported. Messages refresh every four seconds and are shown in the original language.'
              : '成员身份由本人填写，消息每 4 秒刷新。'}
          </p>
          <div className="conversation">
            <div className="panel">
              <div className="tr-row">
                {keys.map((k) => {
                  const m = room.members.find((m) => m.role === k)
                  return m ? (
                    <span className="member" key={k}>
                      {roles[k]} · {m.name}
                      {room.role === k ? (en ? ' (you)' : '（我）') : ''}
                    </span>
                  ) : room.owner === room.role ? (
                    <button
                      key={k}
                      className="tr-btn"
                      disabled={busy}
                      onClick={() => run('invite', { role: k })}
                    >
                      <UserPlus />
                      {en ? 'Invite ' : '邀请'}
                      {roles[k]}
                    </button>
                  ) : (
                    <span className="fine" key={k}>
                      {roles[k]}
                      {en ? ' has not joined' : '未加入'}
                    </span>
                  )
                })}
              </div>
              {room.role === room.owner && room.pending.length > 0 && (
                <div className="tr-row pending">
                  {room.pending.map((k) => (
                    <button
                      key={k}
                      className="text-link"
                      disabled={busy}
                      onClick={() => run('revoke', { role: k })}
                    >
                      {en ? 'Revoke invitation for ' + roles[k] : '撤销' + roles[k] + '邀请'}
                    </button>
                  ))}
                </div>
              )}
              {link && linkRole && room.pending.includes(linkRole) && (
                <div className="invite">
                  <p>
                    {roles[linkRole]}
                    {en
                      ? ' invitation · single use, expires in 24 hours. A new link replaces this one. Anyone who joins can read the full history.'
                      : '专属链接 · 单次有效，24 小时过期。再次生成会替换旧链接，持有者加入后可查看室内历史记录。'}
                  </p>
                  <div className="tr-row invite-languages">
                    <button
                      className="tr-btn"
                      aria-pressed={!inviteEnglish}
                      onClick={() => setInviteEnglish(false)}
                    >
                      中文邀请
                    </button>
                    <button
                      className="tr-btn"
                      aria-pressed={inviteEnglish}
                      onClick={() => setInviteEnglish(true)}
                    >
                      English invite
                    </button>
                  </div>
                  <input
                    aria-label={en ? 'Invitation link' : '邀请链接'}
                    readOnly
                    value={inviteUrl}
                    onFocus={(e) => e.target.select()}
                  />
                  <CopyButton
                    en={en}
                    value={inviteUrl}
                    label={en ? 'Copy invitation' : '复制邀请'}
                  />
                </div>
              )}
              <div className="messages" aria-live="polite" ref={box}>
                {!room.messages.length && (
                  <p className="muted">
                    {en
                      ? 'Start with specifications, quantity and delivery dates.'
                      : '从产品规格、采购量和交期开始交流。'}
                  </p>
                )}
                {room.messages.map((m) => (
                  <div key={m.id} className={m.role === room.role ? 'mine' : ''}>
                    <small>
                      {roles[m.role]} · {new Date(m.at).toLocaleString(en ? 'en-GB' : 'zh-CN')}
                    </small>
                    <p>{m.text}</p>
                  </div>
                ))}
              </div>
              <form
                className="tr-row"
                onSubmit={async (e) => {
                  e.preventDefault()
                  if (!message.trim()) return
                  nonce.current ||= crypto.randomUUID()
                  if (await run('say', { text: message, clientId: nonce.current })) {
                    setMessage('')
                    nonce.current = ''
                  }
                }}
              >
                <input
                  required
                  maxLength={1600}
                  disabled={busy}
                  value={message}
                  onChange={(e) => {
                    nonce.current = ''
                    setMessage(e.target.value)
                  }}
                  placeholder={en ? 'Message all members' : '发给室内所有成员'}
                  aria-label={en ? 'Message' : '消息'}
                />
                <button disabled={busy || !message.trim()} className="tr-btn blue">
                  <Send />
                  {en ? 'Send' : '发送'}
                </button>
              </form>
            </div>
            <div className="panel">
              <h3>
                {en ? 'Shared terms' : '共同核对'}{' '}
                {room.revision
                  ? en
                    ? '· Version ' + room.revision
                    : '· 第 ' + room.revision + ' 版'
                  : ''}
              </h3>
              <p className="muted">
                {en
                  ? 'Include specifications, quantity, price, tax, currency, delivery, samples and intermediary fees. Changes require a new confirmation.'
                  : '建议写明规格、数量、币种、含税价格、交货地、样品、中间商职责与费用。修改后需重新确认。'}
              </p>
              {writing ? (
                <>
                  {!writing.terms && (
                    <button
                      className="text-link"
                      onClick={() =>
                        setWriting({
                          ...writing,
                          terms: [
                            (en ? 'Product and specifications · ' : '产品与规格 · ') + room.product,
                            en ? 'Quantity and minimum order · ' : '数量与起订量 · ',
                            en ? 'Samples and acceptance · ' : '样品和验收标准 · ',
                            en ? 'Currency, unit price and taxes · ' : '币种、单价和含税范围 · ',
                            en
                              ? 'Destination, shipping and delivery date · '
                              : '交货地、方式与交期 · ',
                            en
                              ? 'Introduction scope, fees and triggers · '
                              : '引荐职责、费用及触发条件 · ',
                            en ? 'Next action, owner and date · ' : '下一步、负责人和时间 · ',
                          ].join('\n'),
                        })
                      }
                    >
                      {en ? 'Insert quotation checklist' : '插入询报价清单'}
                    </button>
                  )}
                  <textarea
                    rows={8}
                    aria-label={en ? 'Terms' : '交易要点'}
                    maxLength={1200}
                    value={writing.terms}
                    onChange={(e) => setWriting({ ...writing, terms: e.target.value })}
                  />
                  <div className="tr-row">
                    <button
                      className="tr-btn blue"
                      disabled={busy || !writing.terms.trim()}
                      onClick={async () => {
                        if (await run('terms', writing)) setWriting(undefined)
                      }}
                    >
                      {en ? 'Share with everyone' : '分享给所有人'}
                    </button>
                    <button className="text-link" onClick={() => setWriting(undefined)}>
                      {en ? 'Cancel' : '取消'}
                    </button>
                  </div>
                </>
              ) : (
                <>
                  {room.terms && (
                    <>
                      <p className="terms">{room.terms}</p>
                      <p className="fine">
                        {room.editor && roles[room.editor]}
                        {en ? ' updated · Confirmed by ' : '更新 · 已确认 '}
                        {room.agreed.map((x) => roles[x]).join(en ? ', ' : '、') ||
                          (en ? 'None' : '暂无')}
                      </p>
                    </>
                  )}
                  <div className="tr-row">
                    <button
                      className="tr-btn"
                      onClick={() => setWriting({ terms: room.terms, revision: room.revision })}
                    >
                      {room.terms ? (en ? 'Edit' : '修改') : en ? 'Add terms' : '填写要点'}
                    </button>
                    {room.terms && !room.agreed.includes(room.role) && (
                      <button
                        className="tr-btn blue"
                        disabled={busy}
                        onClick={() => run('agree', { revision: room.revision })}
                      >
                        <Check />
                        {en ? 'Confirm this version' : '确认本版'}
                      </button>
                    )}
                    {!!room.terms && room.role !== 'broker' && room.agreed.includes(room.role) && (
                      <button
                        className="tr-btn soft"
                        disabled={busy}
                        onClick={() =>
                          run(room.intent?.[room.role] ? 'withdraw' : 'intent', {
                            revision: room.revision,
                          })
                        }
                      >
                        {room.intent?.[room.role]
                          ? en
                            ? 'Withdraw interest'
                            : '撤回意向'
                          : en
                            ? 'Confirm interest'
                            : '确认合作意向'}
                      </button>
                    )}
                    {room.terms && (
                      <CopyButton
                        en={en}
                        label={en ? 'Copy this version' : '复制本版'}
                        value={[
                          room.product +
                            (en ? ' · Version ' + room.revision : ' · 第 ' + room.revision + ' 版'),
                          room.terms,
                          (en ? 'Confirmed in this room · ' : '室内已确认 · ') +
                            (room.agreed.map((k) => roles[k]).join(en ? ', ' : '、') ||
                              (en ? 'None' : '暂无')),
                          en
                            ? 'For discussion only. Orders and contracts are handled separately.'
                            : '仅为沟通记录，订单及签约需另行办理。',
                        ].join('\n')}
                      />
                    )}
                  </div>
                </>
              )}
              {room.terms && (
                <p className="interest-line">
                  {room.intent?.seller && room.intent?.buyer
                    ? en
                      ? 'Both parties confirmed interest'
                      : '买卖双方已确认本版合作意向'
                    : en
                      ? 'Interest must be confirmed separately by buyer and seller.'
                      : '买卖双方核对本版后，需分别确认合作意向。修改要点后重新确认。'}
                </p>
              )}
              <p className="fine">
                {en
                  ? 'Confirmation only records feedback on this version. Orders, contracts and payments are handled separately.'
                  : '确认只记录成员对本版要点的反馈。订单、签约与付款需另行办理。'}
              </p>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
