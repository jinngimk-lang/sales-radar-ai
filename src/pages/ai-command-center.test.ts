import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

async function readSource(path: string) {
  return readFile(new URL(path, import.meta.url), 'utf8')
}

test('workspace defaults to product discovery, retaining the AI command center and drill-down routes', async () => {
  const app = await readSource('../App.tsx')

  assert.match(app, /path="command" element=\{<ToolEntry tool="command"/)
  assert.doesNotMatch(app, /<AICommandCenterPage/)
  assert.match(app, /path="\/app\/home".*<TradeHome \/>/)
  assert.match(app, /path="command"/)
  assert.match(app, /Navigate to="\/app\/home"/)
  assert.match(app, /path="market"/)
  assert.match(app, /path="discover"/)
  assert.match(app, /path="communication"/)
  assert.match(app, /path="intent"/)
  assert.match(app, /path="customer\/:id"/)
  assert.match(app, /path="revenue" element={<Navigate to="\/app\/market" replace \/>}/)
})

test('primary navigation follows the active marketplace operating sequence', async () => {
  const layout = await readSource('../components/layout/AppLayout.tsx')

  for (const label of [
    'AI 工作台',
    '目标',
    '推荐',
    '搜索',
    '沟通',
    '意向',
    '设置',
  ]) {
    assert.match(layout, new RegExp(label))
  }
  assert.doesNotMatch(layout, /收益|销售机会中心|AI 销售助手/)
})

test('AI home keeps a concise profit-first prompt and a black Agent primary action', async () => {
  const page = await readSource('./AICommandCenterPage.tsx')
  const composer = await readSource('../features/command-center/CommandComposer.tsx')

  assert.match(page, /准备好赚钱了吗？/)
  assert.doesNotMatch(page, /今天要研究什么？/)
  assert.match(composer, /bg-ink-950[^\n]*text-white/)
  assert.match(composer, /\{runningMode === 'agent' \? '执行中' : 'Agent'\}/)
})

test('AI home renders one command composer, tool trace, and source-backed entity results', async () => {
  const page = await readSource('./AICommandCenterPage.tsx')
  const resultCard = await readSource(
    '../features/command-center/EntityIntelligenceCard.tsx',
  )
  const sourceEvidence = await readSource(
    '../features/command-center/SourceEvidenceList.tsx',
  )

  assert.match(page, /runSalesAgent/)
  assert.match(page, /CommandComposer/)
  assert.match(page, /AgentConversation/)
  assert.match(page, /IntelligenceResultGrid/)
  assert.match(resultCard, /公开联系方式/)
  assert.match(resultCard, /来源证据/)
  assert.match(sourceEvidence, /observedAt/)
  assert.match(sourceEvidence, /verificationStatus/)
  assert.doesNotMatch(
    `${resultCard}\n${sourceEvidence}`,
    /猜测邮箱|全部私人信息|自动发送/,
  )
})

test('direct global search requests deeper results, public-contact enrichment, and uses the current task results directly', async () => {
  const page = await readSource('./AICommandCenterPage.tsx')
  const api = await readSource('../services/api.ts')

  assert.match(page, /DIRECT_SEARCH_TARGET_RESULTS = 30/)
  assert.match(page, /includePublicContacts: true/)
  assert.match(page, /customersToCommandSessions/)
  assert.match(api, /maxResults/)
  assert.match(api, /includePublicContacts/)
  assert.match(api, /contacts: lead\.contacts \?\? \[\]/)
})

test('market page removes the decorative four-step workflow', async () => {
  const market = await readSource('./MarketIntelligenceWorkspacePage.tsx')

  assert.match(market, /市场雷达/)
  assert.doesNotMatch(market, /const WORKFLOW/)
  assert.doesNotMatch(market, /设置目标.*联网研究.*信号识别.*销售判断/s)
})
