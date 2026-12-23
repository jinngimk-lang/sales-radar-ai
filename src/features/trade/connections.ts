import type { Account, Role } from './planner'

export const isTimely = (a: Account) =>
  a.stage !== 'history' && !!a.deadline && a.deadline >= new Date().toISOString().slice(0, 10)

// Same handle may recur on several notices. Keep the source with the account.
export function accountsFor(items: Account[]) {
  const seen = new Set<string>()
  return items.flatMap((owner) =>
    owner.profiles.flatMap((profile) => {
      if (profile.label === '公告网站' || !profile.url.startsWith('https://')) return []
      const key = profile.url.split(/[?#]/)[0].replace(/\/$/, '').replace('://www.', '://')
      if (seen.has(key)) return []
      seen.add(key)
      return [{ owner, ...profile }]
    }),
  )
}
export function counterparties(items: Account[], buyer: Account) {
  const normalize = (s: string) =>
    s
      .normalize('NFKC')
      .toLowerCase()
      .replace(/[\s.,]/g, '')
  return items
    .filter(
      (a) =>
        (a.side === 'supplier' || a.side === 'both') &&
        normalize(a.name) !== normalize(buyer.name) &&
        !(
          a.provider === '企业官网' &&
          buyer.provider === '企业官网' &&
          new URL(a.url).hostname === new URL(buyer.url).hostname
        ),
    )
    .sort((a, b) => Number(b.side === 'supplier') - Number(a.side === 'supplier'))
}

type PathSet = { check: string; related: string[]; paths: string[] }
const industry: Record<string, PathSet> = {
  bearings: {
    check: '轴径、载荷、转速、密封和润滑方式',
    related: ['齿轮', '伺服电机', '密封件'],
    paths: [
      '风电运维|wind turbine maintenance|风机齿轮箱和主轴检修可能涉及轴承更换，先问原厂替代限制和停机窗口。',
      '轨道交通|rail rolling stock maintenance|从轮对和转向架检修企业找备件采购，核实车型和供应商名录。',
      '输送设备|conveyor roller manufacturers|从矿山和港口输送设备查托辊厂，先核对粉尘和冲击负荷。',
      '精密机床|machine tool spindle repair|向主轴维修商核实精度等级、预紧方案和成套更换周期。',
      '工业分销|industrial bearing distributors|询问常备型号、替代品牌限制和备货周期。',
    ],
  },
  'water pumps': {
    check: '流量、扬程、介质、供电和连续运行时长',
    related: ['阀门', '电机', '过滤器'],
    paths: [
      '农业灌溉|irrigation system installers|沿滴灌和光伏灌溉工程找系统集成商，先问水源深度和供电条件。',
      '市政供水|municipal water utilities|从供水设施改造公告找工程单位，核实泵站工况、验收要求和维护责任。',
      '楼宇暖通|HVAC contractors|从医院、酒店和园区循环水系统改造找机电承包商，先问流量与噪声限制。',
      '水产养殖|recirculating aquaculture systems|向循环水养殖系统商核实盐度、连续运行和备用机要求。',
      '设备维保|pump maintenance distributors|查当地泵站服务商和备件经销商，核对法兰与现有型号。',
    ],
  },
  'office chairs': {
    check: '尺寸、承重、面料、人体工学要求、安装与质保',
    related: ['办公桌', '面料', '脚轮'],
    paths: [
      '办公装修|office fit out contractors|项目搬迁和办公室改造常有配套采购，核实家具包由谁选型。',
      '共享办公|coworking operators|按新开网点和翻新计划核实工位数、分批到货和维修条件。',
      '教育培训|school furniture suppliers|从培训中心和校园家具供货商查批量需求，先问耐用性和尺寸。',
      '设施管理|facilities management|查物业与设施管理服务商的更新周期、备件和以旧换新要求。',
      '项目经销|contract furniture dealers|从商用家具经销商查品牌准入和安装服务范围。',
    ],
  },
  'charging stations': {
    check: '车型接口、功率、配电容量、计费系统及运维范围',
    related: ['储能系统', '变压器', '电缆'],
    paths: [
      '车队场站|fleet electrification|沿物流园、公交场站和租赁车队核实车位数、车型及补能时段。',
      '停车运营|parking operators|向停车场运营商确认配电改造、收费与收益分成责任。',
      '商业地产|commercial property managers|从商场和酒店设施升级核对慢充、快充和运维场景。',
      '电力施工|EV charging installers|从电力施工团队核实并网、调试及售后范围。',
    ],
  },
}
export function pathsFor(term: string, role: Role): PathSet | undefined {
  if (!Object.prototype.hasOwnProperty.call(industry, term)) return
  const route = industry[term]
  if (role !== 'buyer') return route
  return {
    ...route,
    paths: route.paths.map((row) => {
      const [name, query] = row.split('|')
      return [
        name,
        query + ' suppliers',
        '向有该场景交付记录的厂商索取规格书、样品和售后范围，并核实其供货身份。',
      ].join('|')
    }),
  }
}
