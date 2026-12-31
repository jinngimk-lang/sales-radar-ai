import type { Story } from './editorials'
import type { Role } from './planner'
import { inferRole } from './teamPlan'
import { cycleEstimate } from './trialExamples'

const topics = [
  /机械臂|机械手|机器人|robot(?:ic)? arm|bra[çz]o robótico|ロボットアーム|bras robotisé/,
  /字幕|subtitles?|captions?|subtítulos?|legendas?|sous-titres?/,
  /咖啡|coffee|café|コーヒー/,
  /太阳能|光伏|solar|太陽光|solaire/,
  /仓库|仓储|warehouse|almacén|armazém|倉庫|entrepôt/,
  /质检|quality control|control de calidad|controle de qualidade|品質検査|contrôle qualité/,
]
const normalize = (text: string) =>
  text
    .normalize('NFKC')
    .trim()
    .toLowerCase()
    .replace(/(?<=[一-龥])\s+(?=[一-龥])/g, '')

export function editorialMatches(story: Story, query: string) {
  const term = normalize(query)
  if (!term) return true
  const data = normalize([story.product, story.title, story.category, story.author].join(' '))
  // In "有仓储客户，找机械臂", the warehouse describes the customer, not the product.
  const target = term
    .split(/(?:^|[,。;\s])(?:想找|寻找|找|求购|需要|looking for |seeking )/)
    .pop()
    ?.trim()
  const focus = target && topics.some((group) => group.test(target)) ? target : term
  return data.includes(term) || topics.some((group) => group.test(focus) && group.test(data))
}

export function shortText(text: string, size: number) {
  return text.slice(0, size).replace(/[\uD800-\uDBFF]$/, '')
}

export function projectStart(request: string, explicit?: Role) {
  const value = request.trim()
  const role = explicit ?? inferRole(value) ?? 'buyer'
  return {
    product: shortText(value, 70),
    need: value.length > 70 ? value : '',
    role,
    kind: role === 'buyer' ? ('wish' as const) : ('team' as const),
  }
}

export function cycleResult(before: string, after: string, count: string) {
  const result = cycleEstimate({ before, after, count })
  if (!result) return null
  const seconds = Math.abs(result.secondsSaved)
  const duration = seconds < 60 ? seconds + ' 秒' : Number((seconds / 60).toFixed(2)) + ' 分钟'
  const label = seconds ? (result.secondsSaved > 0 ? '节省 ' : '增加 ') + duration : '用时不变'
  const summary =
    '单工位试算，' +
    result.count +
    ' 件，每件从 ' +
    result.before +
    ' 秒到 ' +
    result.after +
    ' 秒，预计' +
    label +
    '。现场复测并记录停机时间和不良品数量。'
  return { ...result, label, summary }
}

export function captionSummary(source: string, count: number) {
  if (!source.trim()) return ''
  return (
    '字幕校对试用，共 ' +
    source.split('\n').length +
    ' 行，标记 ' +
    count +
    ' 行待复核。人工复核并记录误报和漏报。'
  )
}
