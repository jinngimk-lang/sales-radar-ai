import { stories } from './notes'
import { plan, shortlist, type Account, type Plan } from './planner'
import { identity } from './components'
import type { Listing } from './publishing'
export const art = (key: string) => '/gallery/' + key + '.webp'
export type Pair = { a: Account; p: Plan }
export type Story = {
  demo?: import('./DemoLab').DemoKind
  id: string
  product: string
  title: string
  tag: string
  author: string
  cover: string
  category: string
  stage?: number
  scale?: number
  logo?: string
  note?: string
  pair?: Pair
  post?: Listing
  views?: string[]
  slides?: [string, string][]
}
const coffees = shortlist(plan('咖啡生豆', 'broker'))
const robots = shortlist(plan('工业机器人', 'broker'))
const solar = shortlist(plan('光伏组件', 'broker'))
function card(a: Account, product: string, title: string, img: string, category: string): Story {
  const p = plan(
    product,
    a.side === 'buyer' ? 'seller' : a.side === 'supplier' ? 'buyer' : 'broker',
  )
  return {
    id: identity(a),
    title,
    product,
    cover: art(img),
    note: stories[img],
    author: a.name,
    pair: { a, p },
    tag: a.side === 'buyer' ? '采购方向' : a.side === 'supplier' ? '供货方向' : '渠道合作',
    category,
  }
}
const coffee = (index: number, title: string, img: string) =>
  card(coffees[index], '咖啡生豆', title, img, '精品咖啡')
export const sample: Story = {
  id: 'orbit',
  note: stories.orbit,
  title: '她只需要充电，为什么还在直播间里留了一袋咖啡？',
  product: '咖啡豆',
  tag: '创意示例',
  author: 'TAKO 设计室',
  category: '精品咖啡',
  stage: 4,
  scale: 37,
  logo: 'orbit',
  cover: art('orbit0'),
  slides: ['正面', '侧面', '背面'].map((s, i) => [s, art('orbit' + i)]),
}
const guides = [
  ['家具', '一把弧形单椅，怎样找到酒店和软装采购商？', '家居设计', 3],
  ['帐篷', '户外帐篷选品，先把使用场景讲清楚', '户外生活', 6],
  ['轴承', '工业轴承找配套厂，询价单里需要哪些数据？', '工业制造', 5],
  ['保温杯', '从杯身到提手，定制礼品怎么谈打样？', '家居设计', 4],
  ['抹茶', '从茶园到饮品店，抹茶原料有哪些渠道？', '食品原料', 9],
  ['芯片', '芯片采购怎么核对封装与兼容性？', '工业制造', 7],
  ['面料', '家居面料打样，如何说明手感和色差？', '家居设计', 8],
  ['香薰', '香氛包装怎样与渠道商一起选型？', '家居设计', 10],
  ['储能电池', '工商业储能配套，先联系谁？', '新能源', 11],
] as const
const topics: Story[] = guides.map(([product, title, category, id]) => ({
  id: product,
  note: stories[product],
  product,
  title,
  category,
  author: 'TAKO 选品指南',
  cover: art('item' + id),
  tag: '行业指南',
}))
const ideas = [
  ['雨停了，第二杯咖啡还在等谁？', '咖啡豆', '精品咖啡', 5, -1, 31],
  ['店长亲自过秤，只为确认盒里有没有自己的那块', '抹茶曲奇', '食品原料', 6, 2, 45],
  ['海上列车只卖一张票，行李却坐了个靠窗位', '旅行箱', '户外生活', 7, 4, 42],
  ['沙漠里开了一瓶香水，第一位顾客有点大', '香水', '家居设计', 8, 1, 35],
  ['最后一圈，维修站等的就是这颗轴承', '轴承', '工业制造', 9, 5, 40],
  ['月球上没有便利店，出发前带上这只水杯', '保温杯', '户外生活', 0, 0, 46],
  ['整座城市都在联网，我把雨声录进了磁带', '随身听', '家居设计', 1, 3, 46],
  ['列车没有开往昨天的车票，磁带却能倒带', '随身听', '家居设计', 2, 3, 43],
  ['穿过雨林才发现，背包里最值钱的还是水', '保温杯', '户外生活', 3, 0, 44],
] as const
const showcases: Story[] = ideas.map(([title, product, category, stage, i, scale]) => ({
  ...sample,
  id: 'concept' + stage,
  title,
  product,
  category,
  stage,
  scale,
  note: stories['concept' + stage],
  ...(i < 0
    ? {}
    : {
        cover: art('prop' + i),
        logo: undefined,
        slides: [['商品图' as string, art('prop' + i)] as [string, string]],
      }),
}))
const original = [
  sample,
  showcases[0],
  showcases[1],
  showcases[2],
  showcases[3],
  coffee(0, '精品烘焙商如何采购生豆？从一份透明度报告看起', 'bean0'),
  card(robots[3], '工业机器人', '英雄们都下班了，谁还在给盾牌装星星？', 'lab', '工业制造'),
  coffee(1, '生豆样品送到哪里？瑞士团队公布了收样地点', 'item1'),
  card(solar[0], '光伏组件', '屋顶光伏除了组件，还能配套卖什么？', 'item2', '新能源'),
  ...showcases.slice(4, 7),
  topics[0],
  topics[1],
  coffee(2, '丹麦烘焙团队怎么为浓缩拼配选择生豆？', 'bean4'),
  topics[2],
  topics[3],
  coffee(3, '沿着产区和现货清单，找北欧生豆进口渠道', 'bean2'),
  ...showcases.slice(7),
  topics[4],
  topics[5],
  coffee(9, '从欧洲仓库的生豆清单开始，怎样索样和杯测？', 'bean1'),
  topics[7],
  coffee(4, '如何按仓库位置筛选进口咖啡生豆？', 'bean3'),
  topics[6],
  topics[8],
  coffee(5, '从产地到烘焙厂，直接贸易如何衔接运输？', 'bean5'),
  coffee(6, '生豆也能进入食品原料供应链', 'bean7'),
  coffee(7, '从巴西出口到各地进口团队，怎么找对接方？', 'bean6'),
  coffee(8, '单一产地咖啡与按单烘焙', 'bean8'),
]
const labs: Story[] = [
  {
    id: 'captions',
    demo: 'captions',
    title: '字幕里多出来的那两个字，你发现了吗？',
    product: '字幕校对软件',
    tag: '互动示例',
    author: 'TAKO 试验室',
    category: '软件与服务',
    cover: '',
    note: '先改一行字幕，试试重复词、连写标点和多余空格。小工具只检查文本格式，是否口误由编辑判断。\n\n如果你认识配音工作室，可以从一段已获授权的短片开始，找开发者一起评估校对时间和误报率。',
  },
  {
    id: 'cycle',
    demo: 'cycle',
    title: '一件快 3 秒，做完这一批能省多久？',
    product: '协作机械臂上料',
    tag: '互动示例',
    author: 'TAKO 试验室',
    category: '机器人与硬件',
    cover: '',
    note: '输入当前和试点的单件用时，再改批量。这里只算单工位连续工作的理论差值，未计算换线、停机、良率和上游等待。\n\n找伙伴试装前，先约定样件、计时起止点和异常记录方式。',
  },
]
const firstRow = [
  labs[0],
  original.find((x) => x.pair?.a.name === 'KUKA')!,
  labs[1],
  sample,
  showcases[0],
  showcases[1],
  showcases[2],
  showcases[3],
  original.find((x) => x.pair?.a.name === 'Counter Culture Coffee')!,
  showcases[6],
  showcases[5],
  showcases[4],
]
export const editorials = [...firstRow, ...original.filter((x) => !firstRow.includes(x))]
// Only a public listing ID or editorial slug belongs in a share link.
export function cardSlug(item: Story) {
  if (item.post) return item.id
  if (item.id === 'concept5') return 'cafe'
  if (item.cover === art('lab')) return 'workshop'
  return item.pair ? item.cover.slice('/gallery/'.length, -5) : item.id
}
