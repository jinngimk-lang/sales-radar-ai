import {
  isAllowedPublicUrl,
  isEncyclopediaUrl,
  searchCrawlerGateway,
  enrichCrawlerResults,
} from '../api/crawler-gateway-client.js'
import { relevant } from './relevance.js'
const day = () => new Date().toISOString().slice(0, 10)
export const locales = {
  AUT: '奥地利',
  BEL: '比利时',
  BGR: '保加利亚',
  HRV: '克罗地亚',
  CYP: '塞浦路斯',
  CZE: '捷克',
  DNK: '丹麦',
  EST: '爱沙尼亚',
  FIN: '芬兰',
  FRA: '法国',
  DEU: '德国',
  GRC: '希腊',
  HUN: '匈牙利',
  ISL: '冰岛',
  IRL: '爱尔兰',
  ITA: '意大利',
  LVA: '拉脱维亚',
  LTU: '立陶宛',
  LUX: '卢森堡',
  MLT: '马耳他',
  NLD: '荷兰',
  NOR: '挪威',
  POL: '波兰',
  PRT: '葡萄牙',
  ROU: '罗马尼亚',
  SVK: '斯洛伐克',
  SVN: '斯洛文尼亚',
  ESP: '西班牙',
  SWE: '瑞典',
  CHE: '瑞士',
  GBR: '英国',
  USA: '美国',
  CHN: '中国',
}
function safe(raw) {
  if (!isAllowedPublicUrl(raw) || isEncyclopediaUrl(raw)) return
  const u = new URL(raw)
  if (
    !u.hostname.includes('.') ||
    u.password ||
    u.username ||
    /\.(?:internal|local|localhost)\.?$/i.test(u.hostname)
  )
    return
  return u
}
function values(dictionary) {
  const v = dictionary?.eng || Object.values(dictionary || {})[0]
  return (Array.isArray(v) ? v : [v]).filter((s) => typeof s === 'string' && s.trim())
}
export function noticeAccounts(records, role) {
  const out = []
  for (const n of records) {
    const number = n['publication-number']
    const summary = values(n['notice-title'])[0]
    if (!/^\d{1,9}-\d{4}$/.test(number) || !summary) continue
    const url = 'https://ted.europa.eu/en/notice/-/detail/' + number
    const awarded =
      /^(can-|veat|can$|modif|result)/i.test(n['notice-type'] || '') ||
      values(n['winner-name']).length > 0
    const deadline = awarded
      ? undefined
      : n['deadline-receipt-tender-date-lot']
          ?.filter((d) => /^\d{4}-\d\d-\d\d/.test(d))
          .map((d) => d.slice(0, 10))
          .sort()[0]
    for (const k of ['buyer', 'winner']) {
      if ((k === 'winner' && role === 'seller') || (k === 'buyer' && role === 'buyer')) continue
      const names = values(n[k + '-name'])
      const countries = [...new Set(n[k + '-country'] || [])]
      const websites = n[k + '-internet-address'] || []
      const website = names.length === 1 && websites.length === 1 && safe(websites[0])
      for (const name of names.slice(0, 8)) {
        if (/^(?:not available|unknown|n\/a|hidden|confidential|none|[-.]+)$/i.test(name.trim()))
          continue
        out.push({
          name,
          url,
          summary: summary.slice(0, 540),
          sector: k === 'buyer' ? (awarded ? '历史采购机构' : '公告采购方') : '历史中标方',
          stage: awarded ? 'history' : 'notice',
          provider: 'TED',
          side: k === 'buyer' ? 'buyer' : 'supplier',
          country: countries.length === 1 ? locales[countries[0]] || countries[0] : '',
          published: n['publication-date']?.slice(0, 10),
          deadline,
          observed: day(),
          note:
            '公告 ' +
            number +
            ' · ' +
            (n['notice-type'] || '') +
            '。只证明该机构在公告中列名。请核实标的、分包和最新截止时间。',
          profiles: website ? [{ label: '公告网站', url: website.href }] : [],
        })
      }
    }
  }
  const seen = new Set()
  return out
    .sort((a, b) => (b.published || '').localeCompare(a.published || ''))
    .filter((a) => {
      const key = [a.name, a.country, a.side].join('|')
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
}
const sites = {
  'douyin.com': ['抖音', /^\/user\/[\w-]+\/?$/i],
  'xiaohongshu.com': ['小红书', /^\/user\/profile\/[\w-]+\/?$/i],
  'reddit.com': ['Reddit', /^\/(?:u|user)\/[\w-]+\/?$/i],
  'linkedin.com': ['LinkedIn', /^\/company\/[\w%-]+\/?$/i],
  'instagram.com': ['Instagram', /^\/(?!p\/|explore\/|reel\/|stories\/)[\w.]+\/?$/i],
  'facebook.com': ['Facebook', /^\/(?!groups|watch|share|reel|posts|login|marketplace)[\w.-]+\/?$/i],
  'youtube.com': ['YouTube', /^\/(?:@|channel\/|user\/)[^/]+\/?$/i],
  'tiktok.com': ['TikTok', /^\/@[\w.]+\/?$/i],
  'x.com': ['X', /^\/(?!search|home|explore|intent)\w{1,15}\/?$/i],
}
export function linkedAccounts(metadata) {
  const output = []
  for (const raw of Array.isArray(metadata?.socialLinks) ? metadata.socialLinks : []) {
    const u = safe(raw)
    if (!u || u.protocol !== 'https:') continue
    const entry = Object.entries(sites).find(
      ([domain]) => u.hostname === domain || u.hostname.endsWith('.' + domain),
    )
    if (!entry || !entry[1][1].test(u.pathname) || output.some((p) => p.label === entry[1][0])) continue
    output.push({ label: entry[1][0], url: u.origin + u.pathname })
  }
  return output
}
// Only addresses supplied directly by a single-buyer/single-winner notice are eligible.
// No caller-provided host, named person, guessed handle or generated URL is accepted.
async function attachProfiles(items) {
  const subset = items.filter((a) => a.profiles[0]?.label === '公告网站').slice(0, 4)
  const targets = subset
    .map((a) => ({ url: a.profiles[0].url }))
    .filter(({ url }) => {
      const u = new URL(url)
      return (
        u.protocol === 'https:' &&
        !u.port &&
        !u.search &&
        /^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/i.test(u.hostname)
      )
    })
  if (!targets.length) return
  const pages = await enrichCrawlerResults(targets, {
    env: { ...process.env, EMBEDDED_CRAWLER_TIMEOUT_MS: 3500, CRAWL4AI_TIMEOUT_MS: 3500 },
  })
  for (const [i, page] of pages.entries()) {
    if (page.crawlStatus !== 'ENRICHED' || page.url !== targets[i].url) continue
    const links = linkedAccounts(page.crawlMetadata)
    if (!links.length) continue
    const account = subset.find((a) => a.profiles[0].url === page.url)
    account.profiles.push(...links)
    account.note += ' 社交账号取自公告列出的网站，使用前请核实归属。'
  }
}
const domains = {
  LinkedIn: 'linkedin.com',
  Facebook: 'facebook.com',
  TikTok: 'tiktok.com',
  Instagram: 'instagram.com',
  X: 'x.com',
  YouTube: 'youtube.com',
  Reddit: 'reddit.com',
  Alibaba: 'alibaba.com',
  Thomasnet: 'thomasnet.com',
  Europages: 'europages.com',
  小红书: 'xiaohongshu.com',
  抖音: 'douyin.com',
}
export function webAccounts(hits, term, platform = 'Website') {
  return hits.flatMap((hit) => {
    const u = safe(hit.url)
    const text = [hit.title, hit.summary].join(' ').toLowerCase()
    if (!u || !relevant(text, term)) return []
    if (platform !== 'Website') {
      const host = domains[platform]
      if (!host || (u.hostname !== host && !u.hostname.endsWith('.' + host))) return []
    }
    if (
      /(?:^|\.)(?:iciba.com|youdao.com|dictionary.com|zhidao.baidu.com|baike.baidu.com|dictionary.cambridge.org|bing.com|duckduckgo.com)$/i.test(
        u.hostname,
      ) ||
      /音标|什么意思|词典|例句|翻译|dictionary|encyclopedia|definition of|captcha/i.test(text)
    )
      return []
    const site = Object.entries(sites).find(
      ([host]) => u.hostname === host || u.hostname.endsWith('.' + host),
    )?.[1]
    const profile = site?.[1].test(u.pathname)
    return [
      {
        name: hit.title.slice(0, 135),
        url: u.href,
        summary: (hit.summary || hit.title)
          .replace(/&nbsp;|&#160;/gi, ' ')
          .replace(/&amp;/gi, '&')
          .slice(0, 380),
        profiles: profile ? [{ label: site[0], url: u.href }] : [],
        side: 'unknown',
        sector: profile ? '公开账号' : site ? '平台内容' : '网页线索',
        country: '',
        observed: day(),
        provider: site?.[0] || (platform !== 'Website' ? platform : '公开检索'),
        note: '检索摘要，账号归属和供需角色待核实。',
      },
    ]
  })
}

// The official notice register is independent of the web search gateway. No bidding action.
export async function registry(term, role, fetcher = fetch) {
  const title = term.replace(/[^\p{L}\p{N} -]/gu, ' ').trim()
  if (!title) return { items: [], partial: false }
  const since = new Date(Date.now() - 365 * 86400000).toISOString().slice(0, 10).replaceAll('-', '')
  const byProduct = /^bearings?$/i.test(title) ? 'PC = 4444*' : 'notice-title ~ "' + title + '"'
  const query = byProduct + ' AND PD >= ' + since + (role === 'buyer' ? ' AND winner-name = *' : '')
  const request = async (page) => {
    const result = await fetcher('https://api.ted.europa.eu/v3/notices/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(9500),
      body: JSON.stringify({
        query,
        scope: 'ALL',
        limit: 50,
        page,
        fields: [
          'publication-number',
          'notice-title',
          'notice-type',
          'publication-date',
          'deadline-receipt-tender-date-lot',
          'buyer-name',
          'buyer-country',
          'buyer-internet-address',
          'winner-name',
          'winner-country',
          'winner-internet-address',
        ],
      }),
    })
    if (!result.ok) throw new Error('TED unavailable')
    const data = await result.json()
    if (!Array.isArray(data.notices)) throw new Error('invalid register response')
    return data
  }
  const first = await request(1)
  let records = first.notices
  const pages = Math.ceil(first.totalNoticeCount / 50)
  let partial = pages > 200
  if (pages > 1) {
    try {
      const last = await request(Math.min(200, pages))
      records = last.notices.concat(records)
    } catch {
      partial = true
    }
  }
  const sorted = noticeAccounts(
    records.filter((n) => relevant(values(n['notice-title'])[0] || '', title)),
    role,
  )
  const items =
    role !== 'broker'
      ? sorted.slice(0, 24)
      : ['buyer', 'supplier'].flatMap((side) => sorted.filter((a) => a.side === side).slice(0, 16))
  if (fetcher === fetch) await attachProfiles(items)
  return { items, partial }
}
export async function web(term, query, platform) {
  const { configured, results } = await searchCrawlerGateway({
    keyword: query,
    platforms: [platform || 'Website'],
    maxResults: 10,
  })
  if (!configured) throw new Error('no gateway')
  return webAccounts(results, term, platform || 'Website')
}
