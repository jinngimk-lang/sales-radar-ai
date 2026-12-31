import test from 'node:test'
import assert from 'node:assert/strict'
import { projectText, parseProject } from './projectDraft'

const draft = {
  product: '门店排班',
  title: '',
  byline: '',
  topic: '',
  note: '',
  description: '',
  resource: '有三家门店',
  role: 'broker' as const,
  email: 'private@example.com',
  key: 'secret',
  clip: 'media',
  sourceId: 'external',
  project: {
    kind: 'team' as const,
    basis: '',
    milestone: '一次排班',
    version: 7,
    locked: true,
    seats: [
      { job: '渠道', share: 40, taken: true },
      { job: '研发', share: 60, mode: 'hybrid' as const, task: '小程序' },
    ],
  },
}

test('resuming a text draft restores the work, excluding private form and live team fields', () => {
  const record = projectText(draft, 100)
  const parsed = parseProject(JSON.parse(JSON.stringify(record)))!
  assert.equal(parsed.project.seats[1].task, '小程序')
  assert.equal(parsed.project.version, 1)
  assert.equal(parsed.resource, '有三家门店')
  for (const key of ['clip', 'key', 'email', 'sourceId']) assert.ok(!(key in parsed))
  assert.ok(!('locked' in parsed.project))
  assert.ok(!('taken' in parsed.project.seats[0]))
})
test('partial drafts are allowed and unusable browser data never opens in the editor', () => {
  const data = projectText(draft, 100)
  assert.ok(parseProject(data))
  for (const bad of [
    null,
    {},
    'old',
    { ...data, role: 'unknown' },
    { ...data, project: { ...data.project, seats: [null, null] } },
    { ...data, resource: 'x'.repeat(401) },
  ])
    assert.equal(parseProject(bad), undefined)
})
