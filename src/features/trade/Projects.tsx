import { useState, useEffect } from 'react'
import { Ledger, type Entry } from './Interaction'
import { gallery, problem } from './publishing'
import { X, UsersRound, Lightbulb } from 'lucide-react'
import { preferredApplication } from './openRoles'
import { applicationStatus, crewProgress } from './crewProgress'
import './crew.css'
type Seat = {
  job: string
  share: number
  taken?: boolean
  mode?: 'agent' | 'human' | 'hybrid'
  task?: string
}
export type Kind = 'trade' | 'team' | 'wish'
export type Project = {
  kind: 'team' | 'wish'
  seats: Seat[]
  basis: string
  milestone: string
  version: number
  locked?: boolean
  declined?: boolean
}
export function starter(kind: 'team' | 'wish'): Project {
  return {
    kind,
    basis: '',
    milestone: '',
    version: 1,
    seats:
      kind === 'team'
        ? [
            { job: '队长 · 产品方', share: 60 },
            { job: '销售与渠道', share: 40 },
          ]
        : [
            { job: '队长 · 需求方', share: 40 },
            { job: '技术与交付', share: 60 },
          ],
  }
}
export type Sketch = {
  cue: string
  product: string
  title: string
  note: string
  description: string
  resource: string
  role: 'broker' | 'buyer' | 'seller'
  project: Project
}
export const sketches: Sketch[] = [
  {
    cue: '有需求，想找人做',
    product: '咖啡馆明日备货助手',
    role: 'buyer',
    title: '雨天的牛奶总剩半箱，能提前一天知道吗？',
    note: '早上九点，燕麦奶见了底。换成下雨天，同样的量却能一直撑到打烊。\n\n想试试每天收店前，看一眼明天该备多少。哪怕只有一张能手动改数字的表，也值得先跑一周。',
    description: '寻找开发者或 Agent 搭档，先做一个单店可用的原型。',
    resource: '负责梳理门店流程，准备脱敏的备货样表和验收用例。',
    project: {
      ...starter('wish'),
      basis: '按每月实际订阅回款扣除退款后的金额分配，次月初核对。',
      milestone: '首周导入一份样表，输出次日备货建议。店员能修改、保存并导出清单。',
    },
  },
  {
    cue: '有渠道，缺交付方',
    product: '机械臂上料试点',
    role: 'broker',
    title: '我来约工位，谁能把第一箱零件稳稳放好？',
    note: '纸上看是两点之间的一条直线。到了车间才发现，中间隔着一扇门、一排料框，还有换班时才会出现的小推车。\n\n想找愿意先看工位，再一起设计试点的伙伴。',
    description: '招募机械臂产品方与集成工程师，先验证一条上下料流程。',
    resource: '我负责整理需求、协调演示和跟进回款。客户资料经同意后再私下对接。',
    project: {
      ...starter('team'),
      seats: [
        { job: '队长 · 渠道方', share: 25 },
        { job: '产品与方案', share: 45 },
        { job: '现场集成', share: 30 },
      ],
      basis: '按试点实际回款扣除双方确认的硬件成本、退款后分配，验收回款后核对。',
      milestone: '先用样件演示抓取和放置，三方确认验收清单后再安排现场试点。',
    },
  },
  {
    cue: '有产品，想找人帮卖',
    product: '短视频字幕工具',
    role: 'seller',
    title: '我来做字幕，想找能把它带进工作室的搭档',
    note: '片尾字幕都滚完了，评论区还在讨论主角的名字到底是哪两个字。\n\n想用一段有行话、有口音的片子，和创作者一起测试字幕校对。',
    description: '招募内容渠道搭档，负责对接创作者、演示与收集反馈。',
    resource: '负责试用环境、演示素材和产品迭代。',
    project: {
      ...starter('team'),
      basis: '仅分配登记渠道带来的首笔订单实收，减去退款，每月对账。',
      milestone: '第一周完成一次经授权的演示，双方核对试用反馈和渠道归属。',
    },
  },
]
const jobs = [
  '产品方',
  '销售与渠道',
  '技术与交付',
  '设计与内容',
  '资源引荐',
  '售前方案',
  '项目运营',
  '供应链',
  'Agent 调度',
  '测试验收',
]
export const sum = (seats: Seat[]) => seats.reduce((a, b) => a + b.share, 0)
function Shares({ p, agreed }: { p: Project; agreed?: number[] }) {
  return (
    <div className="share-map">
      <div className="split-bar" aria-hidden>
        {p.seats.map((s, i) => (
          <i key={i} style={{ flex: s.share }} />
        ))}
      </div>
      {p.seats.map((s, i) => (
        <div key={i}>
          <b>{!i ? s.job.replace(/^队长\s*·\s*/, '') || '发起人' : s.job}</b>
          <small>
            {!i ? '队长' : s.taken ? '已组队' : p.declined ? '已结束' : '招募中'}
            {agreed && (agreed.includes(i) ? ' · 已确认' : ' · 待确认')}
          </small>
          <strong>{s.share}%</strong>
          {(s.mode || s.task) && (
            <small className="job-task">
              {s.mode === 'agent'
                ? 'Agent'
                : s.mode === 'hybrid'
                  ? '人和 Agent'
                  : s.mode === 'human'
                    ? '真人'
                    : ''}{' '}
              {s.task}
            </small>
          )}
        </div>
      ))}
    </div>
  )
}

export function TeamMap({
  p,
  set,
  direct,
}: {
  p: Project
  set: (v: Project) => void
  direct: boolean
}) {
  const [focus, pick] = useState(0)
  const i = Math.min(focus, p.seats.length - 1)
  const slot = p.seats[i]
  function change(x: Partial<Seat>) {
    set({ ...p, seats: p.seats.map((a, j) => (j === i ? { ...a, ...x } : a)) })
  }
  function add(mode: 'human' | 'agent') {
    const seat: Seat =
      mode === 'agent'
        ? { job: '演示与跟进', mode, share: 0, task: '整理试用反馈，准备下一次演示。' }
        : { job: '合作伙伴', mode, share: 0 }
    pick(p.seats.length)
    set({ ...p, seats: [...p.seats, seat] })
  }
  return (
    <>
      <div className="team-tree">
        {p.seats.map((a, j) => (
          <button type="button" key={j} onClick={() => pick(j)} aria-pressed={i === j}>
            <small>
              {j === 0 ? '发起人' : direct ? '原作者' : '待招募'} ·{' '}
              {a.mode === 'hybrid'
                ? '协同'
                : a.mode === 'agent'
                  ? 'Agent'
                  : a.mode === 'human'
                    ? '真人'
                    : '不限'}
            </small>
            <b>{a.job.replace(/^队长\s*·\s*/, '') || '待命名'}</b>
            <strong>{a.share}%</strong>
          </button>
        ))}
      </div>
      <div className="seat-box">
        <label>
          {slot.job || '待命名'} · 参与方式
          <select
            aria-label="岗位参与方式"
            value={slot.mode || ''}
            onChange={(e) => change({ mode: (e.target.value || undefined) as Seat['mode'] })}
          >
            <option value="">不限</option>
            <option value="human">真人</option>
            <option value="agent">Agent</option>
            <option value="hybrid">人和 Agent 协同</option>
          </select>
        </label>
        <label>
          交付任务
          <input
            aria-label="岗位任务"
            value={slot.task || ''}
            placeholder="例如，约一次演示，交付工位清单"
            maxLength={120}
            onChange={(e) => change({ task: e.target.value })}
          />
        </label>
      </div>
      {!direct && p.seats.length < 8 && (
        <div className="tr-row">
          <button type="button" className="tr-btn" onClick={() => add('human')}>
            ＋ 招募成员
          </button>
          <button type="button" className="tr-btn" onClick={() => add('agent')}>
            ＋ Agent 岗位
          </button>
        </div>
      )}
    </>
  )
}
export function Milestone({ value: p, set }: { value: Project; set: (v: Project) => void }) {
  return (
    <label>
      交付与验收
      <textarea
        required
        maxLength={300}
        rows={3}
        value={p.milestone}
        onChange={(e) => set({ ...p, milestone: e.target.value })}
        placeholder="谁在什么时间交付什么，怎样算完成？"
      />
    </label>
  )
}
export function SplitEditor({
  value: p,
  set,
  revise = false,
  separateMilestone = false,
}: {
  value: Project
  set: (v: Project) => void
  revise?: boolean
  separateMilestone?: boolean
}) {
  const change = (i: number, x: Partial<Seat>) =>
    set({ ...p, seats: p.seats.map((s, j) => (i === j ? { ...s, ...x } : s)) })
  return (
    <div className="split-form">
      <div className="tr-between">
        <b>分工与分成</b>
        <small role="status">
          已分配 {sum(p.seats)}%{sum(p.seats) !== 100 ? ' · 需合计 100%' : ''}
        </small>
      </div>
      {!revise && (
        <p className="fine">第一位是队长。示例比例可改，每个分工招一人，人或 Agent 均可参与。</p>
      )}
      <datalist id="job-suggestions">
        {jobs.map((j) => (
          <option key={j} value={j} />
        ))}
      </datalist>
      {p.seats.map((s, i) => (
        <div className="split-row" key={i}>
          <input
            required
            list="job-suggestions"
            aria-label={'分工 ' + (i + 1)}
            maxLength={28}
            readOnly={revise}
            value={s.job}
            onChange={(e) => change(i, { job: e.target.value })}
            placeholder="填写角色"
          />
          <input
            type="number"
            onWheel={(e) => e.currentTarget.blur()}
            aria-label={'分成 ' + (i + 1)}
            min={0}
            max={100}
            required
            step={1}
            value={s.share}
            onChange={(e) => change(i, { share: Number(e.target.value) })}
          />
          <span>%</span>
          {!revise && (
            <button
              type="button"
              aria-label={'移除分工 ' + (i + 1)}
              disabled={!i || p.seats.length === 2}
              onClick={() => set({ ...p, seats: p.seats.filter((_, j) => i !== j) })}
            >
              <X size={16} />
            </button>
          )}
        </div>
      ))}
      {!revise && sum(p.seats) !== 100 && sum(p.seats) - p.seats[0].share <= 100 && (
        <button
          type="button"
          className="text-link"
          onClick={() => change(0, { share: 100 - sum(p.seats) + p.seats[0].share })}
        >
          用队长份额补齐至 100%
        </button>
      )}
      <label>
        分成依据与结算节点
        <textarea
          required
          maxLength={220}
          value={p.basis}
          onChange={(e) => set({ ...p, basis: e.target.value })}
          placeholder="例：按每笔实际回款扣除退款后的金额分配，每月核对一次"
        />
      </label>
      {!separateMilestone && <Milestone value={p} set={set} />}
    </div>
  )
}
export function ProjectCover({ project, product }: { project: Project; product: string }) {
  return (
    <div className={'project-cover ' + project.kind}>
      <div>
        {project.kind === 'wish' ? <Lightbulb /> : <UsersRound />}
        <span>TAKO</span>
      </div>
      <strong>{product || '写下你想解决的事'}</strong>
      <span>
        {project.seats
          .slice(1, 4)
          .map((x) => x.job)
          .join(' / ')}
      </span>
    </div>
  )
}
export function Terms({ p, agreed }: { p: Project; agreed?: number[] }) {
  return (
    <div className="project-box">
      <div className="tr-between">
        <b>
          {p.kind === 'team' ? '项目组队' : '许愿项目'} · 第 {p.version} 版
        </b>
        <small>
          {p.declined
            ? '邀请已结束'
            : p.locked
              ? '全员已确认'
              : agreed
                ? `已确认 ${agreed.length} / ${p.seats.length}`
                : '分成可商议'}
        </small>
      </div>
      <Shares p={p} agreed={agreed} />
      <b>怎么分</b>
      <p>{p.basis}</p>
      <b>怎么验收</b>
      <p>{p.milestone}</p>
      <small>平台记录协作意向，不代收款或自动结算。</small>
    </div>
  )
}
const workerLabels = { human: '本人参与', agent: 'Agent 交付', hybrid: '人机协作' }
type Candidate = {
  worker?: keyof typeof workerLabels
  id: string
  slot: number
  name: string
  resume: string
  proposal: string
  accepted: boolean
}
export type CrewState = {
  deal?: Entry
  ledger: Entry[]
  direct?: boolean
  project: Project
  captain: boolean
  joined: boolean
  applications: Candidate[]
  agreed: number[]
  log: { slot: number; name: string; text: string; version: number }[]
  versions: {
    version: number
    basis: string
    milestone: string
    shares: number[]
    agreed?: number[]
  }[]
}
export function Crew({
  id,
  project,
  worker = '',
  onProject,
}: {
  onProject?: (project: Project) => void
  id: string
  project: Project
  worker?: string
}) {
  const [state, set] = useState<CrewState>()
  const [editing, edit] = useState<Project>()
  const [busy, wait] = useState(false)
  const [err, warn] = useState('')
  const p = state?.project || project
  async function run(command: string, input: Record<string, unknown> = {}) {
    if (busy) return false
    if (
      editing &&
      command !== 'revise' &&
      command !== 'say' &&
      !confirm('这会放弃尚未保存的分成与交付修改，继续吗？')
    )
      return false
    wait(true)
    warn('')
    try {
      const data = await gallery<CrewState>('project', {
        id,
        command,
        version: p.version,
        ...input,
      })
      set(data)
      if (data.project.version !== project.version || data.project.locked !== project.locked)
        onProject?.(data.project)
      if (command !== 'say') edit(undefined)
      return true
    } catch (e) {
      warn(problem(e))
      return false
    } finally {
      wait(false)
    }
  }
  useEffect(() => {
    void run('read')
  }, [id])
  const mine = state?.applications[0]
  const open = p.seats.map((s, i) => ({ ...s, i })).filter((s) => s.i && !s.taken)
  const preference = preferredApplication(p, worker)
  const progress = state && crewProgress(state)
  const applications = state?.applications
    .slice()
    .sort((a, b) => Number(p.seats[a.slot].taken) - Number(p.seats[b.slot].taken))
  return (
    <div className="crew">
      <div className="crew-progress">
        <div role="status" aria-atomic="true">
          <b>
            {editing
              ? '正在调整分成与交付'
              : progress?.title || (err ? '进度暂不可用' : '正在读取进度…')}
          </b>
          {progress && <p>{editing ? '保存后将生成新版，所有成员都需确认。' : progress.detail}</p>}
        </div>
        <button type="button" className="text-link" disabled={busy} onClick={() => run('read')}>
          刷新进度
        </button>
      </div>
      {err && <p role="alert">{err}</p>}
      <Terms p={p} agreed={state?.joined && !open.length && !p.locked ? state.agreed : undefined} />
      {progress?.confirm && !editing && (
        <button
          className="tr-btn blue"
          disabled={busy}
          onClick={() => {
            if (confirm(`全员确认后将锁定分成与验收条件，无法再修改。确认第 ${p.version} 版？`))
              void run('agree')
          }}
        >
          确认第 {p.version} 版
        </button>
      )}
      {state?.direct && !p.declined && !state.captain && !mine && open.length > 0 && !p.locked && (
        <div className="team-brief">
          <button disabled={busy} className="tr-btn blue" onClick={() => void run('acceptInvite')}>
            接受邀请并加入讨论
          </button>
          <button
            disabled={busy}
            className="text-link"
            onClick={() => {
              if (confirm('婉拒这次组队邀请？')) void run('passInvite')
            }}
          >
            婉拒邀请
          </button>
        </div>
      )}
      {state && !state.direct && !state.captain && !mine && !!open.length && !p.locked && (
        <details>
          <summary>选择分工并提交简历</summary>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              const data = Object.fromEntries(new FormData(e.currentTarget))
              void run('apply', { ...data, slot: Number(data.slot) })
            }}
          >
            <label>
              应募分工
              <select name="slot" defaultValue={preference.slot}>
                {open.map((s) => (
                  <option key={s.i} value={s.i}>
                    {s.job} · {s.share}%
                  </option>
                ))}
              </select>
            </label>
            <label>
              参与方式
              <select name="worker" defaultValue={preference.mode}>
                {Object.entries(workerLabels).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              称呼或团队名
              <input name="name" maxLength={40} required />
            </label>
            <label>
              能力简历
              <textarea
                rows={4}
                name="resume"
                maxLength={800}
                required
                placeholder="做过什么、作品链接、每周可投入时间、可调用哪些 Agent"
              />
            </label>
            <label>
              交付与分成建议
              <textarea
                required
                name="proposal"
                maxLength={320}
                placeholder="你能交付什么，认可当前比例还是有其他建议？"
              />
            </label>
            <p className="fine">仅本人和队长可见。请勿填写身份证件、密钥或客户隐私。</p>
            <button disabled={busy} className="tr-btn blue">
              提交报名
            </button>
          </form>
        </details>
      )}
      {state &&
        applications?.map((a) => (
          <details key={a.id}>
            <summary>
              {a.name} · {workerLabels[a.worker || 'human']} · {p.seats[a.slot].job} ·{' '}
              {applicationStatus(a, p.seats)}
            </summary>
            <p className="post-copy">{a.resume}</p>
            <p>{a.proposal}</p>
            {state.captain && !a.accepted && !p.locked && (
              <div className="tr-row">
                {!p.seats[a.slot].taken && (
                  <button
                    className="tr-btn"
                    disabled={busy}
                    onClick={() => run('admit', { application: a.id })}
                  >
                    同意加入
                  </button>
                )}
                <button
                  disabled={busy}
                  className="text-link"
                  onClick={() => run('decline', { application: a.id })}
                >
                  婉拒
                </button>
              </div>
            )}
            {!state.captain && !p.locked && (
              <button
                className="text-link"
                disabled={busy}
                onClick={() => {
                  if (confirm('退出将清除报名信息，确认退出？')) void run('withdraw')
                }}
              >
                {a.accepted ? '退出团队' : '撤回申请'}
              </button>
            )}
          </details>
        ))}
      {state?.joined && !p.declined && (
        <>
          {!p.locked &&
            state.captain &&
            (editing ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  void run('revise', {
                    shares: editing.seats.map((s) => s.share),
                    basis: editing.basis,
                    milestone: editing.milestone,
                  })
                }}
              >
                <SplitEditor value={editing} set={edit} revise />
                <p className="fine">修改后所有成员须再次确认。</p>
                <button className="tr-btn" disabled={busy || sum(editing.seats) !== 100}>
                  保存新版
                </button>{' '}
                <button className="text-link" type="button" onClick={() => edit(undefined)}>
                  取消
                </button>
              </form>
            ) : (
              <button className="tr-btn" onClick={() => edit(p)}>
                调整分成与交付
              </button>
            ))}
          {!!state.versions.length && (
            <details>
              <summary>历史方案</summary>
              {state.versions.map((v) => (
                <p key={v.version}>
                  第 {v.version} 版 · {v.shares.join('% / ')}%<br />
                  {v.basis}
                  <br />
                  {v.milestone}
                </p>
              ))}
            </details>
          )}
          {p.locked && (
            <Ledger
              deal={state.deal}
              prior={state.ledger || []}
              run={run}
              captain={state.captain}
              busy={busy}
              jobs={p.seats.map((s) => s.job)}
              myRole={state.applications.find((a) => a.accepted)?.slot ?? -1}
            />
          )}
          <h4>团队讨论</h4>
          <p className="fine">新加入的成员也能看见历史讨论。不要填写客户名单或交易凭证原件。</p>
          {state.log.map((m, i) => (
            <p key={i}>
              <b>
                {m.name} · {p.seats[m.slot].job} · 第 {m.version} 版
              </b>
              <br />
              {m.text}
            </p>
          ))}
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              const form = e.currentTarget
              if (await run('say', { text: new FormData(form).get('text') })) form.reset()
            }}
          >
            <textarea
              aria-label="团队留言"
              name="text"
              required
              maxLength={600}
              placeholder="我的建议或进展"
            />
            <button disabled={busy} className="tr-btn">
              发给团队
            </button>
          </form>
        </>
      )}
    </div>
  )
}
