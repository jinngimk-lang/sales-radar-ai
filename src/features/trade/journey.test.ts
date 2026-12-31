import test from 'node:test'
import assert from 'node:assert/strict'
import { editorialMatches, projectStart, cycleResult, captionSummary } from './journey'
import { editorials } from './editorials'

test('the home example finds the relevant trial, not unrelated examples', () => {
  const matches = (q: string) => editorials.filter((s) => editorialMatches(s, q)).map((s) => s.id)
  for (const q of ['有仓储客户，找机械臂', 'robot arm', '机械手', 'brazo robótico']) {
    assert.ok(matches(q).includes('cycle'), q)
    assert.ok(!matches(q).includes('captions'))
  }
  assert.ok(
    !matches('有仓储客户，找机械臂').some((id) =>
      editorials.find((s) => s.id === id)?.author.includes('Coffee'),
    ),
  )
  assert.ok(matches('我需要字幕校对软件').includes('captions'))
  assert.deepEqual(matches('not-a-real-offer-19404'), [])
  assert.equal(matches('').length, editorials.length)
})
test('channel owners and technical teams keep their role and original request', () => {
  const request = '有仓储客户，找机械臂'
  const start = projectStart(request)
  assert.equal(start.role, 'broker')
  assert.equal(start.kind, 'team')
  assert.equal(start.product, request)
  assert.equal(projectStart('想采购机械臂').kind, 'wish')
  assert.equal(projectStart('我做了一个软件，找人帮我卖').role, 'seller')
  assert.equal(projectStart(request, 'buyer').role, 'buyer')
  assert.equal(projectStart('手工'.repeat(48)).need, '手工'.repeat(48))
})
test('trial summaries report direction, reject invalid quantities and exclude entered subtitle text', () => {
  assert.match(cycleResult('12', '9', '1200')!.summary, /节省 60 分钟/)
  assert.match(cycleResult('9', '12', '1200')!.summary, /增加 60 分钟/)
  assert.match(cycleResult('9', '9', '20')!.summary, /不变/)
  assert.equal(cycleResult('', '9', '1200'), null)
  assert.equal(cycleResult('10', '9', '1.5'), null)
  assert.ok(!captionSummary('Confidential confidential Private Text', 1).includes('Confidential'))
  assert.equal(captionSummary('  ', 0), '')
})
