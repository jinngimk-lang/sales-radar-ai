import test from 'node:test'
import assert from 'node:assert/strict'
import { plan, shortlist, extendPlan, searchPhrase } from './planner'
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
    leads.every((x) => x.url.startsWith('https://') && x.observed && x.summary && x.profiles.length),
  )
  const suppliers = shortlist(plan('industrial robots', 'buyer'))
  assert.ok(suppliers.some((x) => x.name === 'KUKA' && x.side === 'supplier'))
  assert.ok(suppliers.every((x) => x.side === 'supplier' || x.side === 'both'))
  assert.deepEqual(shortlist(plan('咖啡机维修工具', 'seller')), [])
})
