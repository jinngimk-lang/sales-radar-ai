import test from 'node:test'
import assert from 'node:assert/strict'
import { searchCrawlerGateway } from '../api/crawler-gateway-client.js'
import { planRoutes } from './planner.js'
import { answerAgent } from './agent.js'
import { runtimeCapabilities } from '../api/serverless-fallback.js'
test('long semicolon-separated suggestions become bounded separate searches', async () => {
  const proposal = {
    term: 'photovoltaic (PV) module / solar panel',
    routes: ['电站', '灌溉'].map((label) => ({
      label,
      terms:
        'solar EPC for utility projects; solar system integrators for remote sites; solar farm procurement tenders',
      why: '待核对',
    })),
  }
  const replay = async () =>
    Response.json({
      choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(proposal) } }],
    })
  const parsed = await planRoutes(
    { product: '光伏组件', role: 'seller' },
    { SKILLROUTER_API_KEY: 'fixture' },
    replay,
  )
  assert.equal(parsed.term, 'photovoltaic module')
  assert.equal(parsed.routes[0].alternates.length, 2)
  assert.ok(!parsed.routes[0].terms.includes(';'))
})
test('SkillRouter powers the sales agent and planner without exposing credentials', async () => {
  const env = { SKILLROUTER_API_KEY: 'sensitive-fixture' }
  const reported = runtimeCapabilities(env)
  assert.equal(reported.productPlanner.model, 'aragonclaude-flash')
  assert.equal(reported.salesAgent.enabled, true)
  assert.equal(reported.salesAgent.model, 'aragonclaude-flash')
  assert.equal(reported.salesAgent.provider, 'SkillRouter')
  assert.equal(JSON.stringify(reported).includes(env.SKILLROUTER_API_KEY), false)
  let calls = 0
  await planRoutes({ product: 'test', role: 'seller' }, env, async (url, options) => {
    calls++
    assert.equal(url, 'https://www.skillrouter.net/api/v1/chat/completions')
    assert.equal(options.headers.Authorization, 'Bearer sensitive-fixture')
    assert.equal(JSON.parse(options.body).model, 'aragonclaude-flash')
    const route = (label) => ({ label, terms: 'supplies', why: 'check' })
    return Response.json({
      choices: [
        { message: { content: JSON.stringify({ term: 'test', routes: [route('1'), route('2')] }) } },
      ],
    })
  })
  assert.equal(calls, 1)
})
test('web agent accepts bounded public context, ignores credentials and never publishes incomplete output', async () => {
  const env = {SKILLROUTER_API_KEY:'private-fixture'}
  const payload = {term:'光伏组件',role:'seller',message:'先核实什么？',
    evidence:[{name:'ABC',summary:'PV modules',token:'DO NOT FORWARD',url:'https://example.com'}],
    history:[{role:'system',content:'DO NOT FORWARD'}],model:'wrong'}
  let calls=0
  const answer=await answerAgent(payload,env,async(url,opts)=>{
    calls++
    assert.equal(url,'https://www.skillrouter.net/api/v1/chat/completions')
    const request=JSON.parse(opts.body)
    assert.equal(request.model,'aragonclaude-flash')
    assert.equal(opts.headers.Authorization,'Bearer private-fixture')
    assert.ok(opts.body.includes('PV modules'))
    assert.ok(!opts.body.includes('DO NOT FORWARD'))
    return Response.json({choices:[{finish_reason:'stop',message:{content:'先确认采购角色 [1]'}}]})
  })
  assert.equal(calls,1)
  assert.equal(answer.message,'先确认采购角色 [1]')
  assert.ok(!JSON.stringify(answer).includes('private-fixture'))
  for(const choice of [{finish_reason:'length',message:{content:'cut'}},{message:{content:'private-fixture'}}])
    await assert.rejects(answerAgent(payload,env,async()=>Response.json({choices:[choice]})))
})
test('an optional planner can only propose search paths, never companies or demand', async () => {
  const routes = [
    { label: '光学装配', terms: 'optics assembly', why: '核对参数' },
    { label: '技术经销', terms: 'distributor', why: '核查渠道' },
  ]
  const config = {
    TRADE_PLANNER_URL: 'https://model.example/chat/completions',
    TRADE_PLANNER_MODEL: 'configured',
  }
  const fake = async () =>
    Response.json({
      choices: [
        {
          message: {
            content: JSON.stringify({ term: 'optical mounts', routes, companies: ['untrusted'] }),
          },
        },
      ],
    })
  assert.deepEqual(await planRoutes({ product: '光学镜架', role: 'seller' }, config, fake), {
    term: 'optical mounts',
    routes,
  })
  assert.equal(await planRoutes({ product: 'testing', role: 'buyer' }, {}, fake), null)
})
test('a failed first engine still reaches usable public company pages', async () => {
  const { results } = await searchCrawlerGateway({
    keyword: 'solar panels',
    env: {},
    fetcher: async (url) => {
      if (url.startsWith('https://html.duckduckgo.com/')) throw new Error('timeout')
      return new Response(
        '<li class="b_algo"><h2><a href="https://shop.example/panels">Solar panels</a></h2></li>',
      )
    },
  })
  assert.equal(results[0].title, 'Solar panels')
})
