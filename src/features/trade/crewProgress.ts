import type { Project } from './Projects'
import type { Entry } from './Interaction'

type Application = { slot: number; accepted: boolean }
export type ProgressInput = {
  project: Pick<Project, 'version' | 'seats' | 'locked' | 'declined'>
  captain: boolean
  joined: boolean
  direct?: boolean
  applications: Application[]
  agreed: number[]
  versions?: { agreed?: number[] }[]
  deal?: Pick<Entry, 'revision' | 'acks'>
}

export function applicationStatus(entry: Application, seats: Project['seats']) {
  return entry.accepted ? '已加入' : seats[entry.slot].taken ? '候补中' : '待审核'
}

const step = (title: string, detail: string, confirm = false) => ({ title, detail, confirm })

export function crewProgress(state: ProgressInput) {
  const { project, captain, joined, direct, applications, agreed, deal } = state
  const { seats, version, locked, declined } = project
  const open = seats.filter((seat, i) => i > 0 && !seat.taken)
  const jobs = (rows: Project['seats']) =>
    rows
      .slice(0, 2)
      .map((s) => s.job)
      .join('、') + (rows.length > 2 ? '等 ' + rows.length + ' 个分工' : '')
  if (declined)
    return step(
      '邀请已结束',
      captain ? '可在「我的发布」中撤下提案。' : '本次邀请已关闭，无需继续确认。',
    )
  if (!joined) {
    if (locked || (!open.length && !applications.length))
      return step('暂无空位', '可返回组队与许愿，寻找其他招募中的项目。')
    if (direct) return step('你收到一份定向邀请', '加入后可讨论条件，分成需要双方另行确认。')
    const application = applications[0]
    if (application)
      return seats[application.slot].taken
        ? step('报名候补中', '该岗位已有人选。空出后队长可重新审核。你也可以撤回申请。')
        : step(
            '等待队长审核',
            '已报名「' + seats[application.slot].job + '」。可展开查看或撤回申请。',
          )
    return step(
      '招募中，开放 ' + open.length + ' 个分工',
      '选择适合的分工，说明能做什么和首次交付计划。',
    )
  }
  if (open.length) {
    if (direct) return step('等待原作者答复', '对方接受邀请后，双方才能确认方案。')
    const pending = captain
      ? applications.filter((a) => !a.accepted && !seats[a.slot].taken).length
      : 0
    if (pending)
      return step(
        '有 ' + pending + ' 份报名待审核',
        '请展开待审核的申请。所有分工到齐后再确认方案。',
      )
    return step(
      '还缺 ' + open.length + ' 个分工',
      '待补齐「' + jobs(open) + '」。人齐后再确认方案。',
    )
  }
  const me = captain ? 0 : applications.find((a) => a.accepted)?.slot
  if (me === undefined) return step('成员信息待更新', '请刷新进度再核对。')
  const waitingFor = (done: number[]) => jobs(seats.filter((_, i) => !done.includes(i)))
  if (!locked) {
    if (agreed.includes(me))
      return step('你已确认第 ' + version + ' 版', '等待「' + waitingFor(agreed) + '」确认同一版。')
    const last = state.versions?.[state.versions.length - 1]
    const reminder = last?.agreed?.length ? '成员或条款已更新，请重新确认。' : ''
    return step(
      '请核对第 ' + version + ' 版方案',
      reminder + '核对分成和验收条件，有异议可在团队讨论里提出。',
      true,
    )
  }
  if (!deal)
    return step(
      '方案已锁定，尚未登记回款',
      captain
        ? '完成验收并实际回款后，请凭记录登记金额。'
        : '按约定交付和验收，实际回款后由队长登记。',
    )
  if (deal.acks.length === seats.length)
    return step(
      '全员已核对第 ' + deal.revision + ' 版账目',
      '这里只记录对账结果，款项由团队自行结算。',
    )
  if (deal.acks.includes(me))
    return step('你已核对本版账目', '等待「' + waitingFor(deal.acks) + '」核对。')
  return step(
    '请核对第 ' + deal.revision + ' 版账目',
    '请对照实际回款、退款和成本核对金额。若有差异，请队长修订后全员重新核对。',
  )
}
