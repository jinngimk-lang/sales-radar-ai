import { matchingRoles, preferredApplication } from './openRoles'
import test from 'node:test'
import assert from 'node:assert/strict'
import { makeBrief } from './brief'
import { shareCopy } from './worldText'
import { globalCard, partnerShare, composeProject, safeCard, restoreBrief } from './worldProject'
import { copy, type Locale } from './globalCopy'
import { trialDraft, initialCycle } from './trialExamples'

const terms = {
  mode: 'hybrid',
  byline: 'My team',
  partner: 'Integrator',
  basis: 'After the trial',
  share: '45',
}
const scratch = { title: 'Demo', offer: 'I can test', need: 'A coder', trial: 'Review results' }
test('every role and locale creates two named seats, a 100% proposal and no agent instructions', () => {
  for (const lang of Object.keys(copy) as Locale[]) {
    for (const role of ['buyer', 'seller', 'broker'] as const) {
      const trial = trialDraft('cycle', lang, initialCycle)!
      const brief = makeBrief(trial, role, lang, 'https://example.test/private-search')!
      const post = composeProject(brief, terms, lang)!
      assert.equal(post.project.kind, role === 'buyer' ? 'wish' : 'team')
      assert.equal(post.project.seats[1].mode, 'hybrid')
      assert.equal(post.resource, trial.offer)
      assert.equal(post.description, trial.need)
      assert.equal(post.project.milestone, trial.trial)
      assert.deepEqual(
        post.project.seats.map((s) => s.share),
        [55, 45],
      )
      assert.ok(post.project.seats[0].job.length <= 28)
      assert.equal(post.project.seats[0].job, shareCopy[lang][role])
      assert.ok(!JSON.stringify(post).includes('private-search'))
      assert.ok(!('consent' in post))
    }
  }
})
test('fractions, missing terms, and out-of-range shares cannot pass preview', () => {
  const brief = makeBrief(scratch, 'seller', 'en', '')!
  for (const share of ['-1', '+20', '5.1', '101', '1e1', '', '   '])
    assert.equal(composeProject(brief, { ...terms, share }, 'es'), null)
  for (const key of Object.keys(terms))
    assert.equal(composeProject(brief, { ...terms, [key]: ' ' }, 'en'), null)
  assert.equal(partnerShare('５２'), 52)
  assert.equal(partnerShare('0'), 0)
  assert.equal(partnerShare('100'), 100)
})
test('only canonical card ids and text-only local drafts round-trip', () => {
  const id = '12345678-abcd-1234-1234-a1b2c3d4e5f6'
  assert.equal(safeCard(id), id)
  assert.equal(safeCard(id + '/another'), '')
  assert.equal(globalCard('ja', id), '/app/global?lang=ja&card=' + id)
  const saved = { as: 'seller', input: scratch, terms, savedAt: 10 }
  assert.deepEqual(restoreBrief(saved), saved)
  for (const bad of [
    null,
    '',
    { ...saved, as: 'other' },
    { ...saved, terms: {} },
    { ...saved, input: { ...scratch, title: 45 } },
    { ...saved, input: { ...scratch, offer: 'x'.repeat(401) } },
  ])
    assert.equal(restoreBrief(bad), undefined)
})

test('visible opportunity labels keep original slot numbers and exclude filled positions', () => {
  const p = composeProject(makeBrief(scratch, 'broker', 'en', '')!, terms, 'en')!.project
  p.seats[0].taken = true
  p.seats[1].taken = false
  p.seats.push(
    { job: 'General', share: 0, taken: false },
    { job: 'Filled', share: 0, mode: 'agent', taken: true },
  )
  assert.deepEqual(
    matchingRoles(p, 'agent').map((s) => s.slot),
    [2],
  )
  assert.deepEqual(
    matchingRoles(p, 'hybrid').map((s) => s.slot),
    [1, 2],
  )
  assert.equal(matchingRoles({ ...p, locked: true }, 'any').length, 0)
  assert.deepEqual(preferredApplication(p, 'hybrid'), { slot: 1, mode: 'hybrid' })
  assert.deepEqual(preferredApplication(p, 'agent'), { slot: 2, mode: 'agent' })
})
