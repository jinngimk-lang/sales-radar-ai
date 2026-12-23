import { relevant } from './relevance.js'
import { locales } from './evidence.js'

// Only procurement contract awards. A funding agency can be different from the contracting agency.
const named = (x) =>
  typeof x === 'string' &&
  x.trim().length > 1 &&
  !/redact|individual|unknown|unavailable|not (?:reported|provided|available)|confidential|^n\/a$|@/i.test(
    x,
  )
const countries = {
  ...locales,
  CAN: '加拿大',
  MEX: '墨西哥',
  IND: '印度',
  KOR: '韩国',
  JPN: '日本',
  AUS: '澳大利亚',
  BRA: '巴西',
  NZL: '新西兰',
  ZAF: '南非',
  TUR: '土耳其',
  SGP: '新加坡',
  ARE: '阿联酋',
  THA: '泰国',
  MYS: '马来西亚',
  IDN: '印度尼西亚',
  PHL: '菲律宾',
  VNM: '越南',
}
export function federalAccounts(records, term, role) {
  const items = []
  const seen = new Set()
  for (const row of records) {
    const id = row.generated_internal_id
    const description = row.Description
    const date = row['Start Date']
    if (
      !/^CONT_AWD_[a-zA-Z0-9_\-]{4,180}$/.test(id) ||
      typeof description !== 'string' ||
      !relevant(description, term) ||
      !/^\d{4}-\d\d-\d\d$/.test(date) ||
      date > new Date().toISOString().slice(0, 10)
    )
      continue
    const code = row['Recipient Location']?.location_country_code
    const agency = named(row['Awarding Sub Agency'])
      ? row['Awarding Sub Agency']
      : row['Awarding Agency']
    const supplier = row['Recipient Name']
    for (const buyer of [true, false]) {
      if (buyer ? role === 'buyer' : role === 'seller') continue
      const name = buyer ? agency : supplier
      const country = buyer ? '美国' : countries[code] || (/^[A-Z]{3}$/.test(code) ? code : '')
      if (!named(name)) continue
      const key = JSON.stringify([buyer, name.trim().toLowerCase(), country])
      if (seen.has(key)) continue
      seen.add(key)
      const other = buyer ? supplier : agency
      items.push({
        name: name.trim(),
        country,
        side: buyer ? 'buyer' : 'supplier',
        url: 'https://www.usaspending.gov/award/' + id,
        summary: description.trim().slice(0, 500),
        profiles: [],
        provider: 'USAspending',
        sector: buyer ? '历史采购机构' : '历史中标方',
        stage: 'history',
        startDate: date,
        observed: new Date().toISOString().slice(0, 10),
        note:
          (named(other) ? (buyer ? '合同承接方为 ' : '合同授予方为 ') + other + '。' : '') +
          '联邦合同记录仅说明过往项目。需要另外核对具体用途、准入条件及下一轮采购安排。',
      })
    }
  }
  return items.slice(0, role === 'broker' ? 24 : 12)
}
export async function federal(term, role, fetcher = fetch) {
  const word = term.replace(/[^\p{L}\p{N} -]/gu, ' ').trim()
  if (!word) return []
  const today = new Date()
  const from = new Date(today)
  from.setUTCFullYear(from.getUTCFullYear() - 3)
  const res = await fetcher('https://api.usaspending.gov/api/v2/search/spending_by_award/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(13500),
    body: JSON.stringify({
      filters: {
        keywords: [word],
        award_type_codes: ['A', 'B', 'C', 'D'],
        time_period: [
          { start_date: from.toISOString().slice(0, 10), end_date: today.toISOString().slice(0, 10) },
        ],
      },
      fields: [
        'Award ID',
        'Recipient Name',
        'Awarding Agency',
        'Awarding Sub Agency',
        'Start Date',
        'Description',
        'Recipient Location',
      ],
      limit: 35,
      sort: 'Start Date',
      order: 'desc',
      page: 1,
    }),
  })
  if (!res.ok) throw new Error('Federal search unavailable')
  const data = await res.json()
  if (!Array.isArray(data.results)) throw new Error('Invalid records')
  return federalAccounts(data.results, term, role)
}
