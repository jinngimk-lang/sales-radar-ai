import test from 'node:test'
import assert from 'node:assert/strict'
import { inferRole, teamPlan } from './teamPlan'

test('a channel owner without a product needs delivery; creators without customers need sales', () => {
  for (const [text, role, job] of [
    ['我有客户但没有作品，想找程序员做个排班软件', 'broker', '软件研发'],
    ['我做了一个排班软件，没有客户，求帮卖', 'seller', '销售与渠道'],
    ['我手上有工厂客户，没有硬件产品，需要机械臂', 'broker', '产品与方案'],
  ] as const) {
    assert.equal(inferRole(text), role)
    const result = teamPlan(text, '', role, false)
    assert.equal(result.seats[1].job, job)
    assert.equal(
      result.seats.reduce((a, b) => a + b.share, 0),
      100,
    )
  }
})
import { plan, shortlist, extendPlan, searchPhrase } from './planner'
import { accountsFor, counterparties, pathsFor, isTimely } from './connections'

test('a broker sees distinct participants and can verify the origin of each social account', () => {
  const p = plan('咖啡生豆', 'broker')
  const items = shortlist(p)
  const agency = items.find((a) => a.side === 'buyer')!
  const middle = items.find((a) => a.side === 'both')!
  const other = items.find((a) => a.side === 'supplier')!
  assert.deepEqual(counterparties([middle, agency, other, { ...other, side: 'unknown' }], middle), [
    other,
  ])
  assert.deepEqual(counterparties([middle, agency, other], agency), [other, middle])
  const accounts = accountsFor([
    agency,
    agency,
    { ...other, profiles: [{ label: '公告网站', url: other.url }] },
  ])
  assert.equal(accounts.length, agency.profiles.length)
  assert.ok(accounts.every((item) => item.owner === agency))
  assert.equal(isTimely({ ...agency, stage: 'history', deadline: '2099-10-01' }), false)
})

test('paths change with product, respect role, and stay separate from published names', () => {
  assert.ok(pathsFor('bearings', 'seller')?.paths.some((x) => x.includes('风电')))
  assert.ok(plan('水泵', 'seller').routes.some((x) => x.label.includes('灌溉')))
  assert.ok(plan('办公椅', 'buyer').routes[0].label === '源头供货')
  assert.ok(!shortlist(plan('水泵', 'buyer')).length)
})
test('related equipment requires its own evidence, not the entire neighbouring catalog', () => {
  const matches = shortlist(plan('光伏逆变器', 'buyer'))
  assert.ok(matches.some((x) => x.name === 'Memodo' && x.summary.includes('逆变器')))
  assert.ok(!matches.some((x) => x.name === 'Enel Green Power'))
  assert.deepEqual(shortlist(plan('烘焙熟咖啡豆', 'buyer')), [])
})
test('model and rules guide search, never synthesise an organisation', () => {
  const p = plan('光伏组件', 'seller')
  const extra = { label: '农业灌溉', terms: 'farm irrigation', why: '需要核实应用场景' }
  const enriched = extendPlan(p, { term: 'solar modules', routes: [extra] }, 'test')
  assert.equal(enriched.term, 'solar panels')
  assert.ok(searchPhrase(enriched, extra).includes('farm irrigation'))
  assert.deepEqual(shortlist(enriched), shortlist(p))
  assert.notEqual(searchPhrase(p), searchPhrase(plan('光伏组件', 'buyer')))
  assert.equal(plan('轴承', 'seller').term, 'bearings')
  assert.equal(plan('办公椅', 'buyer').term, 'office chairs')
  assert.equal(plan('工业水泵', 'broker').term, 'water pumps')
})
test('an intermediary can research both sides of a product and audit every account', () => {
  const p = plan('阿拉比卡咖啡生豆', 'broker')
  assert.ok(p.routes.length >= 4)
  const leads = shortlist(p)
  assert.ok(leads.some((x) => x.side === 'both' && x.name === 'Volcafe'))
  assert.ok(leads.some((x) => x.side === 'buyer' && x.name === 'Counter Culture Coffee'))
  assert.ok(leads.some((x) => x.side === 'supplier'))
  assert.ok(
    leads.every(
      (x) => x.url.startsWith('https://') && x.observed && x.summary && x.profiles.length,
    ),
  )
  const suppliers = shortlist(plan('industrial robots', 'buyer'))
  assert.ok(suppliers.some((x) => x.name === 'KUKA' && x.side === 'supplier'))
  assert.ok(suppliers.every((x) => x.side === 'supplier' || x.side === 'both'))
  assert.deepEqual(shortlist(plan('咖啡机维修工具', 'seller')), [])
})

import { highlights } from './platformPosts'
test('post ranking keeps original sources, filters by role and respects search boundaries', () => {
  const p = plan('工业机器人', 'seller')
  const base = shortlist(p)[0]
  const a = {
    ...base,
    sector: '平台内容',
    provider: 'X',
    name: 'industrial robots',
    summary: 'looking for 3 units',
    url: 'https://x.com/demo/status/1234',
  }
  const cards = highlights(
    [a, { ...a, url: a.url + '?s=2' }, { ...a, url: 'https://x.com/demo' }],
    p,
    'X',
    '',
    '',
  )
  assert.equal(cards.length, 1)
  assert.equal(cards[0].a.url, a.url)
  assert.equal(highlights([a], { ...p, role: 'buyer' }, 'X', '', '').length, 0)
  assert.equal(highlights([], p, '', '欧洲', '').length, 0)
  assert.equal(highlights([], p, '小红书', '', '').length, 0)
  assert.ok(highlights([], p, 'Reddit', '', '').every((c) => c.archived))
})

import { makeBrief } from './brief'

test('global drafts preserve the first trial and leave negotiation terms open', () => {
  const draft = { title: '  Inventario ', offer: '2 tiendas', need: 'Software', trial: 'Una prueba' }
  for (const role of ['broker', 'seller', 'buyer'] as const) {
    const result = makeBrief(draft, role, 'es', 'https://example.org/api/trade/feed?role=broker')
    assert.equal(result?.kind, role === 'buyer' ? 'wish' : 'team')
    assert.equal(result?.title, 'Inventario')
    assert.equal(result?.trial, draft.trial)
    assert.equal(result?.role, role)
    assert.match(result!.text, /Una prueba/)
    assert.match(result!.text, /https:\/\/example.org\/api\/trade\/feed\?role=broker/)
    assert.doesNotMatch(result!.text, /tako_pub_|tako_msg_|%/)
  }
  assert.equal(makeBrief({...draft, offer:'   '}, 'broker','zh',''), null)
  assert.equal(makeBrief({...draft, trial:'x'.repeat(301)}, 'broker','en',''), null)
})
