import assert from 'node:assert/strict'
import test from 'node:test'
import { applicationStatus, crewProgress, type ProgressInput } from './crewProgress'

const seat = { job: '开发', share: 30, taken: false }
const leader = { job: '队长', share: 40, taken: true }
const occupied = { ...seat, taken: true }
const third = { job: '试用', share: 30, taken: true }
const request = { slot: 1, accepted: false }
const member = { ...request, accepted: true }
function view(patch: Partial<ProgressInput> = {}) {
  return crewProgress({
    project: { seats: [leader, seat, third], version: 3 },
    applications: [],
    captain: false,
    joined: false,
    agreed: [],
    ...patch,
  })
}

test('visitors see public openings and pending applicants see only their own next step', () => {
  assert.match(view().title, /1 个分工/)
  assert.match(view({ applications: [request] }).title, /等待队长审核/)
  const full = { seats: [leader, occupied, third], version: 4 }
  assert.match(view({ project: full, applications: [request] }).title, /候补/)
  assert.equal(applicationStatus(request, full.seats), '候补中')
  assert.equal(applicationStatus(request, [leader, seat, third]), '待审核')
  assert.equal(applicationStatus(member, full.seats), '已加入')
  assert.match(view({ project: full }).title, /暂无空位/)
})

test('captain counts candidates for unfilled seats only, including when a vacancy reopens', () => {
  const applications = [member, request, { slot: 2, accepted: false }]
  const captain = { captain: true, joined: true, applications }
  assert.match(view(captain).title, /1 份报名/)
  assert.match(
    view({ ...captain, project: { version: 5, seats: [leader, seat, { ...third, taken: false }] } })
      .title,
    /2 份报名/,
  )
  assert.match(view({ joined: true, applications: [{ slot: 2, accepted: true }] }).detail, /开发/)
})

test('a directed invitation is separate from a public application and stops when declined', () => {
  assert.match(view({ direct: true }).title, /邀请/)
  assert.match(view({ direct: true, captain: true, joined: true }).title, /等待原作者/)
  const ended = view({
    direct: true,
    project: { seats: [leader, seat], version: 2, declined: true },
  })
  assert.match(ended.title, /已结束/)
  assert.equal(ended.confirm, false)
})

test('confirmation tracks the current version and the actual seat of the viewer', () => {
  const all = {
    project: { version: 4, seats: [leader, occupied, third] },
    joined: true,
    applications: [member],
  }
  const first = view({ ...all, agreed: [0] })
  assert.equal(first.confirm, true)
  assert.match(first.title, /第 4 版/)
  const waiting = view({ ...all, agreed: [0, 1] })
  assert.equal(waiting.confirm, false)
  assert.match(waiting.detail, /试用/)
  assert.doesNotMatch(waiting.detail, /开发/)
  const reset = view({
    ...all,
    project: { ...all.project, version: 5 },
    versions: [{ agreed: [0, 1] }],
  })
  assert.equal(reset.confirm, true)
  assert.match(reset.detail, /重新确认/)
  assert.equal(view({ ...all, captain: true, agreed: [0] }).confirm, false)
})

test('locked terms and ledger acknowledgments stay distinct, with no private hints for nonmembers', () => {
  const project = { version: 4, seats: [leader, occupied, third], locked: true }
  const joined = { project, joined: true, applications: [member] }
  assert.match(view(joined).detail, /回款/)
  const deal = { revision: 2, acks: [0] }
  assert.match(view({ ...joined, deal }).title, /第 2 版/)
  assert.match(view({ ...joined, deal: { ...deal, acks: [0, 1] } }).detail, /试用/)
  const done = view({ ...joined, deal: { ...deal, acks: [0, 1, 2] } })
  assert.match(done.title, /全员已核对/)
  assert.doesNotMatch(done.title, /已到账|已付款/)
  const visitor = view({ project, deal })
  assert.doesNotMatch(visitor.detail + visitor.title, /账|回款|第 2 版|试用/)
})
