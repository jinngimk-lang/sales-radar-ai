import test from 'node:test'
import assert from 'node:assert/strict'
import { noticeAccounts, webAccounts } from './evidence.js'
import { bankAccounts } from './bank.js'
import { crawlEmbeddedPage } from '../api/embedded-crawler.js'
import { linkedAccounts } from './evidence.js'
import { federalAccounts } from './federal.js'
import { relevant } from './relevance.js'

test('federal contracts supply separate historical agency and recipient evidence with country provenance', () => {
  const row = {
    generated_internal_id: 'CONT_AWD_A1_0010_-NONE-_-NONE-',
    'Award ID': 'A1',
    Description: 'SPACE FLIGHT-QUALIFIED SOLAR PANEL',
    'Recipient Name': 'Sample Supplier LLC',
    'Awarding Agency': 'Agency',
    'Start Date': '2025-03-01',
    'Recipient Location': { location_country_code: 'ESP', address_line1: 'private' },
  }
  const out = federalAccounts(
    [row, row, { ...row, generated_internal_id: '../bad' }],
    'solar panels',
    'broker',
  )
  assert.equal(out.length, 2)
  assert.equal(out[0].country, '美国')
  assert.equal(out[1].country, '西班牙')
  assert.equal(out[0].url, out[1].url)
  assert.ok(out[1].url.startsWith('https://www.usaspending.gov/award/CONT_AWD_'))
  assert.equal(out[0].stage, 'history')
  assert.equal(out[0].deadline, undefined)
  assert.equal(JSON.stringify(out).includes('private'), false)
  assert.equal(federalAccounts([row], 'solar panels', 'buyer')[0].side, 'supplier')
  assert.equal(federalAccounts([row], 'solar panels', 'seller')[0].side, 'buyer')
  assert.deepEqual(federalAccounts([row], 'coffee', 'seller'), [])
  assert.deepEqual(
    federalAccounts([{ ...row, 'Recipient Name': 'REDACTED' }], 'solar panels', 'buyer'),
    [],
  )
})

test('product coverage rejects adjacent tools and social searches exclude off-platform pages', () => {
  assert.ok(!relevant('WATER PUMP PLIERS', 'water pumps'))
  assert.ok(!relevant('BEARING PROTECTOR', 'bearings'))
  assert.ok(!relevant('Water yard repair and hand pumps', 'water pumps'))
  assert.ok(relevant('Supply of water circulation pumps', 'water pumps'))
  const hits = [
    'https://www.linkedin.com/company/sun',
    'https://notlinkedin.com/company/sun',
    'https://solar.example/',
  ].map((url) => ({ url, title: 'Solar panels' }))
  assert.equal(webAccounts(hits, 'solar panels', 'LinkedIn').length, 1)
  assert.equal(webAccounts(hits, 'solar panels', 'Website').length, 3)
})

test('notice award records never inherit a bidding deadline', () => {
  const record = {
    'notice-title': { eng: 'Solar panels' },
    'notice-type': 'can-standard',
    'publication-number': '111111-2026',
    'buyer-name': { eng: ['Agency'] },
    'winner-name': { eng: ['Vendor'] },
    'deadline-receipt-tender-date-lot': ['2027-01-01+01:00'],
  }
  const list = noticeAccounts([record], 'broker')
  assert.ok(list.every((a) => a.stage === 'history' && !a.deadline))
})
test('homonyms and fragments are not evidence of the requested item', () => {
  const url = 'https://site.example/'
  assert.deepEqual(
    webAccounts(
      [{ url, title: 'Load-bearing structure design', summary: 'civil engineering' }],
      'bearings',
    ),
    [],
  )
  assert.deepEqual(
    webAccounts(
      [{ url, title: 'Wastewater pumping stations', summary: 'construction project' }],
      'water pumps',
    ),
    [],
  )
  assert.equal(webAccounts([{ url, title: 'Water pump for irrigation' }], 'water pumps').length, 1)
})
test('only public profiles linked from an observed site are retained', async () => {
  const page = await crawlEmbeddedPage('https://site.example/', {
    resolver: async () => [{ address: '93.184.216.34' }],
    fetcher: async () =>
      new Response(
        '<main>Business</main><a href="https://www.linkedin.com/company/org/">page</a><a href="https://www.linkedin.com/in/name">private</a><a href="https://instagram.com/p/x">post</a><a href="https://evilinstagram.com/here">typo</a><a href="https://www.youtube.com/@org">channel</a>',
        { headers: { 'content-type': 'text/html' } },
      ),
  })
  assert.deepEqual(
    linkedAccounts(page.metadata).map((x) => x.label),
    ['LinkedIn', 'YouTube'],
  )
})
test('only named organisations directly related to the bid appear, never contact data', () => {
  const bid = {
    id: 'OP00486162',
    notice_status: 'Published',
    bid_description: 'Delivery of solar panels',
    contact_organization: 'Council',
    contact_email: 'private@example.org',
    notice_type: 'Invitation for Bids',
    noticedate: '23-Mar-2026',
  }
  const award = {
    ...bid,
    id: 'OP00486165',
    notice_type: 'Contract Award',
    notice_text: 'Awarded Bidder(s):</b><div><b>Supplier (1234)</b><br/>Country: Italy<br/>',
  }
  const results = bankAccounts(
    [award, bid, { ...bid, id: 'OP00000000', bid_description: 'Unrelated staffing' }],
    'solar panels',
    'broker',
  )
  assert.deepEqual(results.map((r) => r.name).sort(), ['Council', 'Supplier'])
  assert.equal(JSON.stringify(results).includes('private@'), false)
  assert.equal(bankAccounts([award], 'solar panels', 'seller').length, 0)
})
test('buyer is distinct from winner and an ambiguous website is never assigned', () => {
  const record = {
    'notice-title': { eng: 'Solar panels' },
    'publication-number': '1510-2025',
    'buyer-name': { eng: ['Council'] },
    'buyer-internet-address': ['https://council.example'],
    'winner-name': { fra: ['A', 'B'] },
    'winner-internet-address': ['https://unknown.example'],
    'publication-date': '2025-10-01+02:00',
  }
  const a = noticeAccounts([record], 'broker')
  assert.equal(a.length, 3)
  assert.equal(a[0].side, 'buyer')
  assert.equal(a[0].profiles[0].url, 'https://council.example/')
  assert.deepEqual(a[1].profiles, [])
  assert.equal(noticeAccounts([record], 'buyer')[0].side, 'supplier')
  assert.equal(noticeAccounts([record], 'seller').length, 1)
})
test('social search does not turn a post, unsafe URL or dictionary into a profile', () => {
  const hits = [
    'https://www.linkedin.com/company/solar-inc/',
    'https://www.linkedin.com/posts/solar',
    'https://localhost/',
    'https://name:pwd@host.org/',
    'https://iciba.com/word',
  ].map((url) => ({ url, title: 'Solar panels', summary: 'Solar panels for sale' }))
  const out = webAccounts(hits, 'solar panels')
  assert.equal(out.length, 2)
  assert.equal(out[0].profiles.length, 1)
  assert.equal(out[1].profiles.length, 0)
  assert.ok(out.every((x) => x.side === 'unknown'))
})
