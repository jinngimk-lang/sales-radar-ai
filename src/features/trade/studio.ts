import { api } from './components'
import { localPick, lines } from './SceneCoach'
import type { Role } from './planner'

export const faces = ['aiFront', 'aiSide', 'aiBack'] as const
export const faceTitles = ['正面', '侧面', '背面']
export const viewNote = '三视图由 AI 根据首图推测，背面、标识和结构未核实，请以原图和实物为准。'

// Three complementary settings selected for each product family. The original
// photograph is always available separately, even when an angle is synthesized.
export function setting(product: string, role: Role, chosen: number, frame: number) {
  const main = chosen < 0 ? localPick(product, role) : chosen
  const picks: Record<number, number[]> = {
    0: [11, 3],
    1: [7, 10],
    2: [5, 6],
    3: [7, 0],
    4: [10, 1],
    5: [2, 4],
    6: [5, 2],
    7: [3, 1],
    8: [4, 1],
    9: [11, 4],
    10: [1, 4],
    11: [9, 0],
  }
  return [main, ...(picks[main] || [5, 1]), 3, 7][frame % 5]
}
export function draftFor(name: string, role: Role, stage: number) {
  const product = name.trim()
  if (!product) return { title: '', description: '' }
  const index = stage < 0 ? localPick(product, role) : stage
  const line = lines[index]
  const prompts = [
    '离开插座后，你会在什么地方用到它？',
    '城市安静下来，你最想保留哪个细节？',
    '如果把它带上旅途，你最在意什么？',
    '走进户外，你会先看重量还是耐用性？',
    '如果只有一分钟展示，你最想先看哪个细节？',
    '如果要给另一位客人留一份，你会怎么选？',
    '打开包装，你希望第一眼看到什么？',
    '只能多带一件行李，你会怎么选？',
    '什么样的细节能让人从远处就注意到它？',
    '到了争分夺秒的现场，哪项表现最重要？',
    '如果这是第一次试用，你希望它帮你解决什么问题？',
    '如果交给机器人验收，你想先检查哪项指标？',
  ]
  const copy =
    role === 'seller'
      ? '欢迎采购方说明使用场景、数量和交付地区，我们一起核对规格与合作条件。'
      : role === 'buyer'
        ? '正在寻找合适的供应方。请附上可选规格、起订量和交付周期。'
        : '希望对接需求方和供应方。请告诉我你所在的市场、合作方向和交付条件。'
  const prefix = role === 'buyer' ? '求购' : role === 'broker' ? '对接' : ''
  return {
    title: prefix + product.slice(0, 36) + '｜' + line,
    description: product + ' · ' + prompts[index] + '\n' + copy,
  }
}
function matte(ctx: CanvasRenderingContext2D, w: number, h: number) {
  // Only remove white connected to the outside, preserving internal white logos.
  const im = ctx.getImageData(0, 0, w, h),
    d = im.data,
    queue = new Int32Array(w * h),
    seen = new Uint8Array(w * h)
  // Colored packaging often has a light grey studio shadow. Use the more
  // conservative white threshold for neutral hardware and pale subjects.
  let colored = 0
  for (let j = 0; j < d.length; j += 4) {
    if (d[j + 3] && Math.max(d[j], d[j + 1], d[j + 2]) - Math.min(d[j], d[j + 1], d[j + 2]) > 65)
      colored++
  }
  const vivid = colored > w * h * 0.08
  let start = 0,
    end = 0
  function add(n: number) {
    if (seen[n]) return
    seen[n] = 1
    const j = n * 4
    const low = Math.min(d[j], d[j + 1], d[j + 2])
    const chroma = Math.max(d[j], d[j + 1], d[j + 2]) - low
    const shadow =
      vivid && ((low > 125 && chroma < 45) || (low > 90 && chroma < 24 && n > w * h * 0.7))
    if (d[j + 3] && low < (vivid ? 208 : 240) && !shadow) return
    d[j + 3] = 0
    queue[end++] = n
  }
  for (let x = 0; x < w; x++) {
    add(x)
    add((h - 1) * w + x)
  }
  for (let y = 0; y < h; y++) {
    add(y * w)
    add(y * w + w - 1)
  }
  while (start < end) {
    const n = queue[start++]
    if (n % w) add(n - 1)
    if (n % w < w - 1) add(n + 1)
    if (n >= w) add(n - w)
    if (n < w * (h - 1)) add(n + w)
  }
  // Fall back to a white studio plate when the subject is also white.
  if (end > w * h * 0.93 || end < w * h * 0.12) return
  // Align the visible product with the surface instead of its white margin.
  let left = w,
    right = 0,
    top = h,
    bottom = 0
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (!d[(y * w + x) * 4 + 3]) continue
      left = Math.min(left, x)
      right = Math.max(right, x)
      top = Math.min(top, y)
      bottom = Math.max(bottom, y)
    }
  ctx.canvas.width = right - left + 5
  ctx.canvas.height = bottom - top + 5
  ctx.putImageData(im, 2 - left, 2 - top)
}
export async function splitSheet(src: string) {
  const sheet = new Image()
  sheet.src = src
  await sheet.decode()
  const w = sheet.width,
    h = sheet.height
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(sheet, 0, 0)
  const { data } = ctx.getImageData(0, 0, w, h)
  // Find white gutters around both thirds, rather than cutting through an object.
  function gutter(t: number) {
    let best = t,
      cost = Infinity
    for (let x = Math.floor(t - w * 0.09); x < t + w * 0.09; x++) {
      let score = Math.abs(x - t) / w
      for (let y = 0; y < h; y += 3) {
        const j = 4 * (y * w + x)
        if (Math.min(data[j], data[j + 1], data[j + 2]) < 231) score++
      }
      if (score < cost) {
        cost = score
        best = x
      }
    }
    return best
  }
  const cuts = [0, gutter(w / 3), gutter((2 * w) / 3), w]
  return faces.map((_, i) => {
    const width = cuts[i + 1] - cuts[i],
      scale = Math.min(1, 940 / Math.max(width, h))
    c.width = Math.round(width * scale)
    c.height = Math.round(h * scale)
    ctx.drawImage(sheet, cuts[i], 0, width, h, 0, 0, c.width, c.height)
    matte(ctx, c.width, c.height)
    const result = c.toDataURL('image/webp', 0.89)
    return result.length < 450000 ? result : c.toDataURL('image/webp', 0.68)
  })
}
export async function renderViews(photo: string) {
  const { sheet } = await api<{ sheet: string }>(
    'views',
    { photo, consent: true },
    AbortSignal.timeout(99500),
  )
  return splitSheet(sheet)
}
