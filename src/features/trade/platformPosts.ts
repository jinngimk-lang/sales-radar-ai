import type { Plan, Account } from './planner'
import { isTimely } from './connections'

// Manually checked, public discussions. Never infer a verified buyer, deadline,
// contact identity or ongoing procurement from a request for recommendations.
const archive = [
  [
    'robot',
    'AskRobotics/comments/1xj3iq0/looking_to_automate_palletizing_need_robot/',
    '工厂码垛，需要多大负载的机械臂？',
    '发帖人正在寻找工业机器人用于工厂码垛，提出负载约 40 kg、最低 35 kg，想听供应商选择和实际使用经验。',
    '先询问抓手重量是否计入，以及箱体尺寸与每分钟节拍。',
    'lab',
  ],
  [
    'robot',
    'PLC/comments/1rm577p/purchasing_cobot_from_integrator/',
    '先买机械臂和夹爪，集成服务以后再谈',
    '发帖人希望采购协作机械臂和平行夹爪，用于取放和机床上下料，倾向先自行集成。',
    '先确认是否接受单独供货、控制接口及试用边界。',
    'item0',
  ],
  [
    'coffee',
    'roasting/comments/1t6897k/wholesale_coffee_supplier/',
    '商业级咖啡生豆，整柜从哪里采购？',
    '咖啡批发经营者询问商业级生豆的供应渠道，提到的采购规模为一柜（44,000 lbs）。',
    '先确认目的港、等级、收获季和现在是否还在询价。',
    'bean0',
  ],
  [
    'solar',
    'diySolar/comments/1pyjj0q/sourcing_high_wattage_panels_for_a_diy_project/',
    '凉棚用光伏板，希望单独采购组件',
    '发帖人寻找 530 W 到 550 W 组件，考虑购买一托或至少 10 块，强调梁间尺寸限制。',
    '核实目的地、实际尺寸和是否仍需要供货。',
    'item2',
  ],
]
const patterns: Record<string, RegExp> = {
  'x.com': /^\/\w+\/status\/\d+/,
  'xiaohongshu.com': /^\/(explore|discovery\/item)\/[\w-]+/,
  'douyin.com': /^\/(video|note)\/\d+/,
  'reddit.com': /^\/(?:r\/[^/]+\/)?comments\/[a-z0-9]+/i,
  'facebook.com': /\/(posts|videos|reel)\/[^/]+/,
  'instagram.com': /^\/(?:[\w.]+\/)?(p|reel)\/[\w-]+/,
  'linkedin.com': /^\/(posts\/|feed\/update\/)/,
  'youtube.com': /^\/(watch\?v=|shorts\/)/,
  'tiktok.com': /^\/@[^/]+\/(video|photo)\/\d+/,
}
export type Highlight = {
  a: Account
  reason: string
  cover: string
  archived?: boolean
  score: number
}
export function highlights(
  items: Account[],
  p: Plan,
  network: string,
  area: string,
  route: string,
) {
  const cards: Highlight[] = []
  if (!area && !route && (!network || network === 'Reddit') && p.role !== 'buyer') {
    for (const [family, slug, name, summary, note, img] of archive) {
      if (family !== p.family) continue
      cards.push({
        a: {
          name,
          summary,
          note,
          url: 'https://www.reddit.com/r/' + slug,
          provider: 'Reddit',
          country: '',
          observed: '2026-12-25',
          profiles: [],
          side: 'unknown',
          sector: '平台内容',
        },
        reason: '选型求助 · 用途明确',
        score: 4,
        cover: img,
        archived: true,
      })
    }
  }
  for (const a of items) {
    if (
      a.stage === 'notice' &&
      isTimely(a) &&
      p.role !== 'buyer' &&
      !network &&
      cards.filter((c) => c.a.stage === 'notice').length < 2
    ) {
      cards.push({ a, score: 5, reason: '公开采购 · 有截止日', cover: '' })
      continue
    }
    if (a.sector !== '平台内容' || (network && network !== a.provider)) continue
    let url: URL
    try {
      url = new URL(a.url)
    } catch {
      continue
    }
    const pattern = patterns[url.hostname.replace(/^(www|m)\./, '')]
    if (!pattern || !pattern.test(url.pathname + url.search) || url.protocol !== 'https:') continue
    const text = (a.name + ' ' + a.summary).toLowerCase()
    if (
      ![p.term, p.product, p.catalogTerm].some(
        (s) => s.length > 1 && text.includes(s.toLowerCase()),
      )
    )
      continue
    const need =
      /采购|寻找|求购|求推荐|询价|求助|\b(buying|wanted|looking for|rfq|sourcing|need(?:ed)?|recommendations?)\b/i.test(
        text,
      )
    const supply =
      /供应|供货|经销|招代理|批发|\b(supplier|manufacturer|wholesale|in stock|distributor|we make)\b/i.test(
        text,
      )
    const amount = /\d[\d.,]*\s*(台|件|套|箱|吨|个|kg|kw|pcs|units?|mm|mw|w)/i.test(text)
    if (!(p.role === 'seller' ? need : p.role === 'buyer' ? supply : need || supply) && !amount)
      continue
    if ((p.role === 'buyer' && need && !supply) || (p.role === 'seller' && supply && !need))
      continue
    const reason = [
      need ? '需求用语' : supply ? '供货用语' : '产品匹配',
      amount ? '含规格或数量' : '关键词匹配',
    ].join(' · ')
    cards.push({ a, score: 5 + Number(need || supply) + Number(amount), reason, cover: '' })
  }
  const seen = new Set<string>()
  return cards
    .sort((a, b) => b.score - a.score)
    .filter((c) => {
      const u = new URL(c.a.url)
      const id =
        u.hostname.replace(/^www\./, '') +
        u.pathname.replace(/\/$/, '') +
        (u.searchParams.get('v') || '')
      if (seen.has(id)) return false
      seen.add(id)
      return true
    })
    .slice(0, 4)
}
