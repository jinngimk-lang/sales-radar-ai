import { readFileSync } from 'node:fs'
import { trialDocument, trialLibrary } from '../../../scripts/trialPages'
import {
  contributions,
  examples,
  exampleRoute,
  examplePath,
  exampleTitle,
  idea,
  invitations,
} from './trialLinks'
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

test('each resource choice produces a complete broker-led project in every supported language', () => {
  for (const lang of Object.keys(copy) as Locale[]) {
    for (const key of contributions) {
      const draft = idea(lang, key)
      const brief = makeBrief(draft, 'broker', lang, '/api/trade/feed')
      assert.ok(brief, lang + ' ' + key)
      assert.equal(brief.role, 'broker')
      assert.equal(brief.kind, 'team')
      assert.ok(brief.text.includes(draft.trial))
    }
  }
})
test('shared examples have round-trippable paths with no query data or draft text', () => {
  const paths = new Set<string>()
  for (const lang of Object.keys(copy) as Locale[])
    for (const kind of examples) {
      const path = examplePath(lang, kind)
      assert.match(path, /^\/try\/[a-z]{2}\/[a-z]+\.html$/)
      const [, prefix, code, file] = path.split('/')
      assert.equal(prefix, 'try')
      assert.deepEqual(exampleRoute(code, file), { lang, kind })
      paths.add(path)
    }
  assert.equal(paths.size, 18)
  for (const [code, file] of [
    ['de', 'cycle.html'],
    ['en', 'user-code.html'],
    ['zh', 'constructor'],
    ['toString', 'captions.html'],
    ['en', 'resource.html?input=123'],
  ])
    assert.equal(exampleRoute(code, file), null)
})
test('each shared page advertises only its own language, title and canonical URL before scripts run', () => {
  const source = readFileSync('index.html', 'utf8')
  for (const lang of Object.keys(copy) as Locale[])
    for (const kind of examples) {
      const html = trialDocument(source, lang, kind)
      assert.ok(html.includes('<html lang="' + lang + '">'))
      assert.ok(html.includes('<title>' + exampleTitle(lang, kind) + ' · TAKO</title>'))
      assert.ok(
        html.includes('property="og:description" content="' + invitations[lang][kind] + '"'),
      )
      assert.ok(
        html.includes(
          'rel="canonical" href="https://sales-radar-ai.vercel.app' + examplePath(lang, kind) + '"',
        ),
      )
      assert.equal((html.match(/property="og:title"/g) || []).length, 1)
      assert.equal((html.match(/hreflang=/g) || []).length, 6)
      assert.ok(!html.includes('全球销售社区'))
    }
})
test('public sample library stays separate from jobs and exposes no user or payment information', () => {
  const lib = trialLibrary()
  assert.equal(lib.live, false)
  assert.equal(lib.type, 'illustrative_trials')
  assert.equal(lib.items.length, 18)
  assert.equal(new Set(lib.items.map((x) => x.url)).size, 18)
  assert.equal(lib.items.flatMap((x) => x.briefs).length, 30)
  const api = JSON.parse(readFileSync('public/openapi.json', 'utf8'))
  const manifest = JSON.parse(readFileSync('public/tako-agent.json', 'utf8'))
  assert.ok(api.paths['/trials.json'].get)
  assert.ok(JSON.stringify(manifest).includes('/trials.json'))
  for (const row of lib.items) {
    assert.equal(new URL(row.url).pathname, examplePath(row.lang, row.kind))
    assert.equal(row.briefs.length, row.kind === 'resource' ? 3 : 1)
    for (const brief of row.briefs) {
      assert.ok(brief.title && brief.offer && brief.need && brief.trial)
      assert.ok(
        Object.keys(brief).every((key) =>
          ['title', 'offer', 'need', 'trial', 'contribution'].includes(key),
        ),
      )
    }
  }
})
