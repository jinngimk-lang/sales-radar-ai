import { directory } from './directory'
import { pathsFor } from './connections'

export const roles = { seller: '卖家', buyer: '买家', broker: '中间商' }
export type Role = keyof typeof roles
export type Side = 'buyer' | 'supplier' | 'both' | 'unknown'
export interface Account {
  name: string
  url: string
  summary: string
  sector: string
  country: string
  profiles: { label: string; url: string }[]
  image?: string
  observed: string
  provider: string
  side: Side
  published?: string
  startDate?: string
  stage?: 'history' | 'notice'
  deadline?: string
  note?: string
}
export interface RouteIdea {
  label: string
  terms: string
  why: string
  alternates?: string[]
}
export type Plan = ReturnType<typeof plan>

// A route is a hypothesis for a query. Only the separate source registry can supply identities.
const verticals = [
  {
    id: 'coffee',
    match: /咖啡生豆|生咖啡豆|咖啡豆|green coffee|coffee beans/i,
    term: 'green coffee',
    check: '产地、处理法、收获季、杯测报告与可供批量',
    paths: [
      '精品烘焙|specialty coffee roasters|生豆进入烘焙环节，先向生豆采购团队确认送样和杯测要求。',
      '进口贸易|green coffee importers|进口商可以合并多个小批次，先确认目的港、仓库和起订量。',
      '食品原料|soluble coffee ingredients|速溶、萃取和饮料代工可能消耗生豆，先核实原料等级和稳定供货能力。',
      '产地出口|green coffee exporters|沿产地合作社、处理站和出口商反查可追溯批次。',
      '咖啡品牌|private label coffee roasting|自有品牌可能委托烘焙，询问由谁决定原料来源。',
    ],
  },
  {
    id: 'solar',
    match: /光伏组件|太阳能板|光伏板|太阳能电池板|solar (panel|module)|pv module/i,
    term: 'solar panels',
    check: '功率、尺寸、目标市场认证、质保和安装环境',
    paths: [
      '光伏分销|PV distributors|从组件批发目录查已有品牌、渠道冲突和新品牌准入。',
      '电站开发|solar EPC developers|开发商可能把选型交给总包商，先确认招标范围和项目阶段。',
      '组件制造|solar module manufacturers|从工厂规格表核对组件型号和可交付产能。',
      '工商业屋顶|rooftop solar installers|园区节能改造可能带来安装需求，沿安装商追查选型团队。',
      '离网供电|off grid irrigation|光伏水泵和离网通信站需要配套供电，核实电压和安装空间。',
    ],
  },
  {
    id: 'robot',
    match: /工业机器人|协作机器人|机械臂|industrial robots?|robot(ic)? arms?|cobots?/i,
    term: 'industrial robots',
    check: '工作半径、负载、重复定位精度、安全要求与节拍',
    paths: [
      '系统集成|robotic systems integrators|工作站集成商可能负责选型，先查其支持的控制器和品牌。',
      '仓储码垛|robotic palletizing|从仓储自动化与包装线找码垛工位，核实负载与节拍。',
      '末端工具|robotic gripper partners|夹具商可引荐集成项目，需先确认法兰和接口兼容性。',
      '机器人制造|industrial robot manufacturers|按机械臂负载、半径和控制协议筛选原厂。',
      '汽车焊装|automotive welding systems|从焊装线改造找设备工程团队，核实是否开放外部选型。',
    ],
  },
]
const sectors = [
  [
    'energy',
    '储能电池:battery storage,锂电池:lithium batteries,充电桩:charging stations,逆变器:inverters,储能:energy storage,电池:batteries,光伏:photovoltaic,太阳能:solar energy',
    '电力工程:grid contractors,园区能源:industrial energy,设备集成:system integrators,动力交通:mobility,专业分销:electrical distributors',
    '容量、接口、安全认证和使用环境',
  ],
  [
    'industrial',
    '激光切割机:laser cutting machines,数控机床:CNC machines,水泵:water pumps,泵:pumps,空压机:air compressors,轴承:bearings,阀门:valves,传感器:sensors,伺服电机:servo motors,电机:motors,紧固件:fasteners,螺丝:screws,齿轮:gears,叉车:forklifts,无人机:drones,汽车零部件:automotive parts,轮胎:tyres,机床:machine tools,机器人:robots,机械:machinery,自动化:automation,五金:hardware tools',
    '整机配套:OEM,产线集成:systems integrators,维修备件:MRO spare parts,工程承包:engineering contractors,工业经销:industrial distributors',
    '应用工况、接口、精度、备件与售后周期',
  ],
  [
    'tech',
    'LED灯:LED lighting,LED显示屏:LED displays,显示屏:display screens,蓝牙耳机:bluetooth headphones,耳机:headphones,手机壳:phone cases,充电宝:power banks,电路板:printed circuit boards,芯片:semiconductors,摄像头:cameras,电缆:cables,变压器:transformers,电源:power supply,电脑:computers,灯具:lighting,路灯:street lighting,服务器:servers',
    '项目集成:project integrators,品牌代工:contract manufacturing,电子分销:electronics distributors,设施运维:facility management,零售渠道:retailers',
    '型号、兼容性、测试报告与保修',
  ],
  [
    'food',
    '咖啡机:coffee machines,抹茶:matcha,茶叶:tea,可可:cocoa,咖啡:coffee,大米:rice,蜂蜜:honey,牛肉:beef,奶粉:milk powder,坚果:nuts,饮料:beverages,宠物食品:pet food,食品:food,水果:fruit,冻干:freeze dried,橄榄油:olive oil',
    '食品加工:food manufacturers,餐饮供应:foodservice distributors,零售自有品牌:private label,区域进口:importers,连锁门店:retail chains',
    '等级、批次、保质期与储运条件',
  ],
  [
    'material',
    '不锈钢:stainless steel,铝型材:aluminium profiles,铝合金:aluminium alloy,钢材:steel,木材:timber,玻璃:glass,碳纤维:carbon fibre,橡胶:rubber,塑料:plastics,硅胶:silicone,涂料:coatings,瓷砖:tiles,石材:stone,水泥:cement,板材:sheet materials',
    '二次加工:fabricators,建筑装饰:construction,工厂配套:industrial manufacturers,工程采购:EPC,材料批发:materials distributors',
    '牌号、尺寸公差、测试标准与月用量',
  ],
  [
    'care',
    '医用手套:medical gloves,口罩:face masks,医疗器械:medical devices,医疗设备:medical equipment,轮椅:wheelchairs,手套:gloves,防护服:protective clothing,牙科:dental equipment',
    '医疗机构:hospitals,耗材配送:medical distributors,集中采购:group purchasing,康复护理:care facilities,专业零售:medical retailers',
    '使用场景、适用市场、规格与准入要求',
  ],
  [
    'digital',
    '软件:software,人工智能:artificial intelligence,网络安全:cybersecurity,云服务:cloud services,SaaS:SaaS,ERP:ERP,CRM:CRM,翻译服务:translation services',
    '企业采购:enterprise procurement,技术集成:system integrators,运营外包:service providers,渠道合作:resellers,实施咨询:consultants',
    '部署方式、用户数、数据边界与交付范围',
  ],
  [
    'retail',
    '保温杯:insulated bottles,水杯:water bottles,包装盒:packaging boxes,包装袋:packaging bags,包装:packaging,纸杯:paper cups,环保袋:reusable bags,家具:furniture,办公椅:office chairs,沙发:sofas,毛巾:towels,床垫:mattresses,服装:clothing,面料:fabrics,鞋:footwear,化妆品:cosmetics,假发:wigs,护肤品:skincare,箱包:bags,玩具:toys,帐篷:tents,自行车:bicycles,宠物用品:pet supplies,香薰:fragrance',
    '零售选品:retail buyers,礼品定制:promotional products,品牌代工:private label,区域批发:wholesalers,专业渠道:specialty stores',
    '材质、定制、包装、起订量和样品周期',
  ],
]
const terms = sectors
  .flatMap(([, words, paths, check]) =>
    words.split(',').map((pair) => {
      const [zh, en] = pair.split(':')
      return { zh, en, paths, check }
    }),
  )
  .sort((a, b) => b.zh.length - a.zh.length)
const basics =
  '直接使用:end users,上下游配套:OEM partners,渠道分销:distributors,项目集成:project contractors,替代与维修:replacement parts'
const reasons = [
  '先核实实际使用部门，确认由谁制定规格和预算。',
  '沿产品进入的下一道工序，核实配套选型和代工关系。',
  '检查现有产品线、地区代理和上架条件。',
  '沿项目公告和承包商追查选型、交付与采购窗口。',
  '查找存量产品的替代需求、兼容限制和本地服务能力。',
]
// Each supporting component points to a specific first-party record and product observation.
const components: Record<string, Record<string, [string, string]>> = {
  inverters: {
    Memodo: ['bs', '批发目录列有电池、混合、微型和光伏逆变器。'],
    'Greentech Renewables': ['bs', '产品导航列有太阳能逆变器、支架和储能设备。'],
    'Krannich Solar USA': ['bs', '分销目录列有逆变器及其库存查询入口。'],
    'Canadian Solar': ['s', '官网产品范围包含逆变器、组件及储能系统。'],
  },
  'energy storage': {
    'BayWa r.e.': ['b', '开发业务覆盖电池储能系统和光储混合项目。'],
    JinkoSolar: ['s', '官网列出大型储能及工商业储能产品。'],
    'Greentech Renewables': ['bs', '产品导航设有独立的储能品类。'],
    'Canadian Solar': ['s', '官网介绍了电池储能系统的供应和出货情况。'],
  },
  'robot grippers': {
    Vention: ['bs', '自动化零件库同时列出机械臂、控制器与夹爪。'],
    OnRobot: ['s', '末端工具目录包含夹爪、打磨和拧紧工具。'],
  },
}
export function related(p: Plan) {
  const domain = pathsFor(p.catalogTerm, p.role)
  if (domain) return domain.related
  if (p.family === 'solar') return ['光伏逆变器', '储能系统', '光伏支架']
  if (p.family === 'robot') return ['机器人夹爪', '传送带', '码垛设备']
  if (p.family === 'coffee') return ['咖啡烘焙机', '咖啡包装袋', '咖啡萃取液']
  if (p.term === 'inverters' || p.term === 'energy storage') return ['光伏组件', '充电桩']
  if (p.term === 'robot grippers') return ['工业机器人', '传感器']
  return []
}
export function plan(input: string, role: Role) {
  const product = input.trim()
  const component = [
    [/密封件/, 'seals'],
    [/过滤器/, 'filters'],
    [/脚轮/, 'casters'],
    [/办公桌/, 'office desks'],
    [/水泵钳|water pump pliers/i, 'water pump pliers'],
    [/轴承座|bearing housing/i, 'bearing housings'],
    [/轴承保护器|bearing protector/i, 'bearing protectors'],
    [/^bearings?$/i, 'bearings'],
    [/^water pumps?$/i, 'water pumps'],
    [/^office chairs?$/i, 'office chairs'],
    [/逆变器|inverters?/i, 'inverters'],
    [/储能系统|energy storage/i, 'energy storage'],
    [/夹爪|robot grippers?/i, 'robot grippers'],
    [/咖啡烘焙机/, 'coffee roasters'],
    [/咖啡包装袋/, 'coffee packaging bags'],
    [/咖啡萃取液/, 'coffee extract'],
    [/码垛设备/, 'palletizing equipment'],
    [/传送带/, 'conveyor belts'],
    [/光伏支架/, 'solar mounting systems'],
    [/熟咖啡豆|咖啡熟豆|烘焙.{0,3}咖啡豆|^roasted coffee/i, 'roasted coffee beans'],
  ] as const
  const specific = component.find(([rx]) => rx.test(product))?.[1]
  const vertical = specific ? undefined : verticals.find((v) => v.match.test(product))
  const match = terms.find(
    (t) =>
      product.includes(t.zh) ||
      (' ' + product.toLowerCase() + ' ').includes(' ' + t.en.toLowerCase() + ' '),
  )
  const term = specific || vertical?.term || match?.en || product
  const domain = vertical || pathsFor(term, role)
  const routes: RouteIdea[] = domain
    ? domain.paths.map((row) => {
        const [label, terms, why] = row.split('|')
        return { label, terms, why }
      })
    : (match?.paths || basics).split(',').map((row, i) => {
        const [label, terms] = row.split(':')
        return { label, terms, why: reasons[i] }
      })
  if (role === 'buyer')
    routes.unshift({
      label: '源头供货',
      terms: term + ' manufacturers',
      why: '先查制造商和出口商，再核对授权经销、规格书与样品条件。',
    })
  return {
    product,
    term,
    role,
    routes,
    family: vertical?.id,
    catalogTerm: term,
    check: domain?.check || match?.check || '具体用途、规格、数量、交期与目的地',
    version: 'trade-1',
    model: '',
  }
}
export function extendPlan(
  base: Plan,
  suggested: { term: string; routes: RouteIdea[] },
  model: string,
): Plan {
  const labels = new Set(suggested.routes.map((x) => x.label))
  const extra =
    base.family || pathsFor(base.catalogTerm, base.role)
      ? base.routes.filter((x) => !labels.has(x.label))
      : []
  return {
    ...base,
    term:
      base.family ||
      pathsFor(base.catalogTerm, base.role) ||
      Object.prototype.hasOwnProperty.call(components, base.catalogTerm)
        ? base.term
        : suggested.term,
    routes: [...suggested.routes, ...extra],
    model,
    version: 'trade-ai-1',
  }
}
export function shortlist(p: Plan): Account[] {
  const adjacent = Object.prototype.hasOwnProperty.call(components, p.catalogTerm)
    ? components[p.catalogTerm]
    : undefined
  const rows = adjacent
    ? directory.flatMap((d) => {
        const pair = adjacent[d.name]
        if (!pair) return []
        return [
          {
            ...d,
            roles: pair[0],
            summary: pair[1],
            sector: p.catalogTerm === 'robot grippers' ? '末端工具' : '光储设备',
          },
        ]
      })
    : directory.filter((d) => d.family === p.family)
  return rows
    .filter((d) => p.role === 'broker' || d.roles.includes(p.role === 'buyer' ? 's' : 'b'))
    .map((d) => ({
      ...d,
      provider: '企业官网',
      side: d.roles === 'bs' ? 'both' : d.roles === 'b' ? 'buyer' : 'supplier',
    }))
}
export function searchPhrase(p: Plan, path?: RouteIdea) {
  const side =
    p.role === 'seller'
      ? 'importers sourcing'
      : p.role === 'buyer'
        ? 'manufacturer distributors'
        : 'importers exporters'
  return [p.term, path?.terms, side].filter(Boolean).join(' ')
}
export const sides = {
  buyer: '需方方向',
  supplier: '供方方向',
  both: '供需渠道',
  unknown: '待核实',
}
export function draft(a: Account, p: Plan, en: boolean) {
  if (a.sector === '平台内容')
    return en
      ? 'Hello, I saw your post about ' +
          p.term +
          '. Is it still relevant? Would you be open to discussing the specifications and next steps?\n' +
          a.url
      : '你好，看到你关于' +
          p.product +
          '的帖子，想先确认目前是否还有相关需求，方便聊一下规格和合作方式吗？\n' +
          a.url
  const intro = en
    ? {
        seller: 'We supply',
        buyer: 'We are looking to source',
        broker: 'We are exploring supply and demand for',
      }
    : { seller: '我们供应', buyer: '我们在寻找', broker: '我们正在对接供需双方，产品是' }
  const question =
    p.role === 'buyer'
      ? [
          '请问可否提供规格、最小起订量和样品交期？',
          'Could you share specifications, minimum quantities and sample lead times?',
        ]
      : p.role === 'seller'
        ? [
            '请问贵司是否评估新供应商？如方便，能否介绍选品或采购负责人？',
            'Do you review new suppliers? Could you direct me to the appropriate sourcing team?',
          ]
        : [
            '请问您更关注采购还是供货？取得双方同意后，我可以安排三方沟通。',
            'Are you interested in sourcing or supplying? I can arrange an introduction with mutual consent.',
          ]
  return en
    ? 'Hello ' +
        a.name +
        ' team,\n\n' +
        intro[p.role] +
        ' ' +
        p.term +
        '. ' +
        question[1] +
        '\n\nFor context: ' +
        a.url
    : '您好，' +
        a.name +
        ' 团队，\n\n' +
        intro[p.role] +
        p.product +
        '。' +
        question[0] +
        '\n\n参考页面 ' +
        a.url
}
