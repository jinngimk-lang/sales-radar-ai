import test from 'node:test'
import assert from 'node:assert/strict'
import { captionRepeat, cycleEstimate, trialDraft, trials } from './trialExamples'
import { copy, type Locale } from './globalCopy'
import { makeBrief } from './brief'

test('every locale has a solvable subtitle example and two complete, editable project starters', () => {
  for (const lang of Object.keys(copy) as Locale[]) {
    const sample = trials[lang].sample
    const hint = captionRepeat(sample)
    assert.ok(hint, lang)
    assert.equal(captionRepeat(hint.suggestion), null)
    for (const kind of ['captions', 'cycle'] as const) {
      const draft = trialDraft(kind, lang, { before: '12', after: '9', count: '1200' })
      assert.ok(draft)
      assert.ok(makeBrief(draft, 'buyer', lang, '/api/trade/feed'))
      assert.ok(!JSON.stringify(draft).includes(sample))
    }
  }
})

test('a subtitle suggestion removes only the repeated word and preserves surrounding text', () => {
  assert.equal(captionRepeat('¡Café café, por favor!')?.suggestion, '¡Café, por favor!')
  assert.equal(captionRepeat('开始开始吧。')?.suggestion, '开始吧。')
  assert.equal(captionRepeat('これをこれを見て。')?.suggestion, 'これを見て。')
  assert.equal(captionRepeat('She helped me.'), null)
  assert.equal(captionRepeat(''), null)
})

test('batch estimate includes slower, faster and equal trials and supports decimal commas', () => {
  const compare = (before: string, after: string, count: string) =>
    cycleEstimate({ before, after, count })
  assert.equal(compare('12', '9', '1200')?.secondsSaved, 3600)
  assert.equal(compare('9', '12', '1200')?.secondsSaved, -3600)
  assert.equal(compare('9', '9', '1200')?.secondsSaved, 0)
  assert.equal(compare('1,2', '1.1', '30')?.secondsSaved, 3)
  assert.equal(compare('0.003', '0.002', '1')?.secondsSaved, 0.001)
  for (const value of ['-2', 'Infinity', '1e9', '0x10', '1000001', '0', '', '0,00001', '9.2.1']) {
    assert.equal(compare(value, '2', '10'), null, value)
    assert.equal(compare('1', value, '10'), null, value)
    assert.equal(compare('1', '2', value), null, value)
  }
  assert.equal(compare('1', '2', '1.5'), null)
})

test('invalid cycle estimates cannot seed drafts, valid ones retain the chosen trial values', () => {
  assert.equal(trialDraft('cycle', 'en', { before: '8', after: '', count: '42' }), null)
  const brief = trialDraft('cycle', 'en', { before: '8', after: '5.25', count: '42' })
  assert.ok(brief)
  assert.match(brief.trial, /8.+5\.25.+42/)
})
