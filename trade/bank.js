const isoCountries =
  'AE AF AL AM AO AR AT AU AZ BA BD BE BF BG BI BJ BO BR BT BW BY BZ CA CD CF CG CH CI CL CM CN CO CR CU CY CZ DE DJ DK DO DZ EC EE EG ER ES ET FI FJ FR GA GB GE GH GM GN GQ GR GT GW GY HN HR HT HU ID IE IL IN IQ IR IS IT JM JO JP KE KG KH KI KM KR KW KZ LA LB LK LR LS LT LU LV LY MA MD ME MG MK ML MM MN MR MT MU MV MW MX MY MZ NA NE NG NI NL NO NP NZ OM PA PE PG PH PK PL PT PY QA RO RS RU RW SA SB SD SE SG SI SK SL SN SO SR SS ST SV SY TD TG TH TJ TL TM TN TR TZ UA UG US UY UZ VE VN XK YE ZA ZM ZW'.split(
    ' ',
  )
import { relevant } from './relevance.js'
const english = new Intl.DisplayNames('en', { type: 'region' }),
  chinese = new Intl.DisplayNames('zh', { type: 'region' })
const regions = Object.fromEntries(isoCountries.map((iso) => [english.of(iso), chinese.of(iso)]))
function isoDay(raw) {
  const ms = Date.parse(raw)
  return Number.isFinite(ms) ? new Date(ms).toISOString().slice(0, 10) : undefined
}
// World Bank procurement notices. Only the explicit awarded bidder block may name a supplier.
export function bankAccounts(notices, term, role) {
  const result = [],
    seen = new Set()
  for (const n of notices) {
    const summary = n.bid_description?.trim()
    if (!/^OP\d+$/.test(n.id) || n.notice_status !== 'Published' || !summary || !relevant(summary, term))
      continue
    const won = n.notice_type === 'Contract Award'
    if ((role === 'seller' && won) || (role === 'buyer' && !won)) continue
    const named = won
      ? n.notice_text?.match(
          /Awarded Bidder\(s\):(?:<[^>]+>|\s)*<b>([^<>]{2,170})\s+\(\d+\)<\/b>.{0,500}?Country:\s*([^<]+)/is,
        )
      : null
    const name = (won ? named?.[1] : n.contact_organization)?.replaceAll('&amp;', '&').trim()
    if (!name || name.includes('@')) continue
    const country = (won ? named?.[2] : n.contact_ctry_name || n.project_ctry_name)?.trim() || ''
    const key = JSON.stringify([name, country, won])
    if (seen.has(key)) continue
    seen.add(key)
    result.push({
      name,
      url: 'https://projects.worldbank.org/en/projects-operations/procurement-detail/' + n.id,
      summary: summary.slice(0, 540),
      provider: '世界银行',
      side: won ? 'supplier' : 'buyer',
      country: regions[country] || country,
      published: isoDay(n.noticedate),
      stage: won ? 'history' : 'notice',
      deadline: won ? undefined : n.submission_deadline_date?.slice(0, 10),
      sector: won ? '历史中标方' : '公告联系机构',
      profiles: [],
      observed: new Date().toISOString().slice(0, 10),
      note: n.id + ' · ' + n.notice_type + '。请以公告原文核实机构职责、分包和时限。',
    })
  }
  return result.slice(0, 20)
}
export async function bank(term, role) {
  const url = new URL('https://search.worldbank.org/api/v2/procnotices')
  url.search = new URLSearchParams({ format: 'json', qterm: term, rows: '40' }).toString()
  const r = await fetch(url, { signal: AbortSignal.timeout(12000) })
  if (!r.ok) throw new Error('World Bank unavailable')
  const data = await r.json()
  if (!Array.isArray(data.procnotices)) throw new Error('Invalid response')
  return bankAccounts(data.procnotices, term, role)
}
