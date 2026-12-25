import { useState } from 'react'
import { CopyButton, Profile } from './components'
import type { Listing } from './publishing'
import type { Role } from './planner'

const platforms: Record<string, string> = {
  'x.com': 'X',
  'linkedin.com': 'LinkedIn',
  'facebook.com': 'Facebook',
  'youtube.com': 'YouTube',
  'instagram.com': 'Instagram',
  'tiktok.com': 'TikTok',
  'xiaohongshu.com': '小红书',
  'douyin.com': '抖音',
}
export function profileUrls(raw: string) {
  const result: string[] = []
  for (const line of raw.split(/\s+/).filter(Boolean)) {
    const u = new URL(line)
    if (
      u.protocol !== 'https:' ||
      u.username ||
      u.password ||
      u.port ||
      !platforms[u.hostname.replace(/^www\./, '')] ||
      u.pathname === '/'
    )
      throw Error()
    u.search = ''
    u.hash = ''
    if (!result.includes(u.href)) result.push(u.href)
  }
  if (result.length > 4) throw Error()
  return result
}
export function PublicLinks({ post }: { post: Listing }) {
  const body =
    '您好，在 TAKO 看到《' + post.title + '》，想了解一下' + post.product + '的合作方式。'
  return (
    <div className="public-links">
      {post.email && (
        <a
          className="text-link"
          href={
            'mailto:' +
            post.email +
            '?subject=' +
            encodeURIComponent('关于' + post.product.replace(/[\r\n]/g, '')) +
            '&body=' +
            encodeURIComponent(body)
          }
        >
          写邮件 · {post.email}
        </a>
      )}
      {!!post.profiles?.length && (
        <div className="tr-row">
          {post.profiles.map((url) => (
            <Profile
              key={url}
              full
              label={platforms[new URL(url).hostname.replace(/^www\./, '')]}
              url={url}
            />
          ))}
        </div>
      )}
      {(post.email || !!post.profiles?.length) && (
        <small>发布者自行提供。请在对应平台核实身份后发送。</small>
      )}
    </div>
  )
}
export const channels = {
  tako: 'TAKO',
  xiaohongshu: '小红书',
  instagram: 'Instagram',
  douyin: '抖音',
  tiktok: 'TikTok',
  x: 'X',
  facebook: 'Facebook',
}
export const tones = {
  auto: '由 Agent 选择',
  diary: '生活随笔',
  fun: '幽默有梗',
  cinema: '电影感',
  anime: '动漫脑洞',
  expert: '行家视角',
}
export type Channel = keyof typeof channels
export type Tone = keyof typeof tones
const formats: Record<Channel, string> = {
  tako: '用一个小故事带出使用场景',
  xiaohongshu: '从生活细节切入，分段分享发现',
  instagram: '让第一句话和照片呼应，配少量标签',
  douyin: '一句抓人开场，口播节奏，结尾留问题',
  tiktok: '第一视角，分行推进，结尾反转',
  x: '一个观察加一句反转，短帖表达',
  facebook: '从共同难题切入，邀请同行讨论',
}
export function StylePicker({
  channel,
  tone,
  setChannel,
  setTone,
}: {
  channel: Channel
  tone: Tone
  setChannel: (v: Channel) => void
  setTone: (v: Tone) => void
}) {
  return (
    <div className="style-pick">
      <label>
        适用平台
        <select
          aria-label="适用平台"
          value={channel}
          onChange={(e) => setChannel(e.target.value as Channel)}
        >
          {Object.entries(channels).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </label>
      <label>
        润色风格
        <select
          aria-label="润色风格"
          value={tone}
          onChange={(e) => setTone(e.target.value as Tone)}
        >
          {Object.entries(tones).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </label>
      <small>{formats[channel]}。仅改变写作方式，不同步发帖。</small>
    </div>
  )
}
export function Note({ text }: { text?: string }) {
  if (!text) return null
  return (
    <article className="read-note">
      {text.split(/\n\s*\n/).map((s, i) => (
        <p key={i}>{s}</p>
      ))}
    </article>
  )
}
export function startNote(product: string, stage: number, kind: string, role: Role) {
  if (!product.trim()) return ''
  const s = product.trim()
  if (kind === 'wish')
    return (
      '有个愿望，想找人把「' +
      s +
      '」做出来。\n\n如果第一版只能解决一个问题，你会从哪儿开始？想听听你的方案，也欢迎带着原型来聊。'
    )
  if (kind === 'team')
    return (
      '想给「' +
      s +
      '」找一群互补的搭档。\n\n如果明天就要把它介绍给第一位客户，你会先带它去哪里？欢迎说说你能接手哪一段。'
    )
  const lines = [
    '舷窗外就是地球，行李清单却还得再删一行。要给' + s + '留个位置，你会舍掉什么？',
    '雨把整条街的霓虹揉成一团。路过橱窗，我的目光偏偏停在了' + s + '上。',
    '列车穿出隧道，第一缕阳光落在窗边的' + s + '上。对面的人放下手机，问我能不能借他看看。',
    '背包塞满了。走出最后一家补给站以前，我又折回来，给' + s + '腾出了一个位置。',
    '镜头开着，主播忘了词。弹幕倒是很整齐，大家都想看旁边的' + s + '。',
    '雨快停了，窗边的第二杯还没动。桌上这份' + s + '，本来是想等人到齐再拆的。',
    '小店今天换了一位长胡子的验货员。它绕着' + s + '转了两圈，郑重地把爪子按在了秤上。',
    '海面上开来一列慢车。旁边的座位没人，倒是' + s + '比我更早占到了靠窗的位置。',
    '沙丘忽然动了一下。原来第一位对' + s + '感兴趣的客人，比整间店还要大。',
    '方格旗都举起来了，维修站还在等' + s + '。这一刻，每一秒都听得见。',
    '屋顶首映，幕布上只写了「' + s + '」。灯暗下去，有人问，能先让我试试吗？',
    '工坊熄灯后，轮到' + s + '上场了。桌上留了一张字条，写着“请把最难的那一步再做一遍”。',
  ]
  return (
    (lines[stage] || '想把' + s + '放进一个真实的使用场景，看看它最能帮上忙的那一刻。') +
    '\n\n' +
    (role === 'buyer'
      ? '如果由你供货，会先演示哪个细节？'
      : role === 'broker'
        ? '你那边的客户最想先确认什么？'
        : '换你来试，第一眼会看哪里？')
  )
}
export function IntroCopy({ product, byline }: { product: string; byline: string }) {
  const [copy, setCopy] = useState(
    '您好，' +
      byline +
      '，在 TAKO 看到你发布的「' +
      product +
      '」，想了解目前的合作条件和下一步安排。',
  )
  return (
    <details className="intro-draft">
      <summary>准备站外私信</summary>
      <textarea
        aria-label="站外私信草稿"
        value={copy}
        onChange={(e) => setCopy(e.target.value)}
        rows={3}
      />
      <CopyButton label="复制私信" value={copy} />
    </details>
  )
}
