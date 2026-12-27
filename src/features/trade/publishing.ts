import { api, read, write } from './components'
import type { Role } from './planner'

export const pictures = {
  front: '正面',
  side: '侧面',
  back: '背面',
  company: '公司环境',
  detail: '细节',
}
export type Slot = keyof typeof pictures
export const slots = Object.keys(pictures) as Slot[]
export type Listing = {
  id: string
  title: string
  product: string
  byline: string
  resource?: string
  sourceId?: string
  inviteOwner?: boolean
  note?: string
  profiles?: string[]
  email?: string
  project?: import('./Projects').Project
  description: string
  role: Role
  stage: number
  scale: number
  slots: Slot[]
  topic?: string
  headline?: string
  archived?: boolean
  automated?: boolean
  branded?: boolean
  freePhotos?: boolean
  hasViews?: boolean
  hasScene?: boolean
  privateInvite?: boolean
  hasVideo?: boolean
  mine: boolean
  created: string
}
export type Inquiry = {
  automated?: boolean
  id: string
  title: string
  product: string
  incoming: boolean
  name: string
  text: string
  role: Role
  room: string | null
  token?: string
}
export function gallery<T>(action: string, body: Record<string, unknown> = {}) {
  let key = read('publisher', '')
  if (!key && !['list', 'inbox', 'grant_status'].includes(action)) {
    key = Array.from(crypto.getRandomValues(new Uint8Array(32)), (n) =>
      n.toString(16).padStart(2, '0'),
    ).join('')
    if (!write('publisher', key)) throw Error('需要本机存储以管理发布和洽谈')
  }
  if (!key && action === 'grant_status') return Promise.resolve({ expires: null } as T)
  return api<T>('gallery', { action, key, ...body }, AbortSignal.timeout(42000))
}
export async function resize(file: File, logo = false) {
  if (!['image/png', 'image/webp', 'image/jpeg'].includes(file.type) || file.size > 12000000)
    throw Error('请选择 12 MB 以内的 PNG、WebP 或 JPEG 图片')
  const img = await createImageBitmap(file)
  try {
    const canvas = document.createElement('canvas')
    let ratio = Math.min(1, (logo ? 350 : 1152) / Math.max(img.width, img.height))
    for (let i = 0; i < 4; i++) {
      canvas.width = Math.round(img.width * ratio)
      canvas.height = Math.round(img.height * ratio)
      if (Math.min(canvas.width, canvas.height) < 24) throw Error('图片尺寸过小')
      canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
      const src = canvas.toDataURL('image/webp', 0.9 - i * 0.08)
      if (src.length < 670000) return src
      ratio *= 0.8
    }
    throw Error('图片过大，请压缩后重试')
  } finally {
    img.close()
  }
}
export function problem(e: unknown) {
  return e instanceof Error && /[\u4e00-\u9fff]/.test(e.message) ? e.message : '连接失败，请重试'
}
