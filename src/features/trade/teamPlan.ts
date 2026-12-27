import type { Role } from './planner'
export const hardware =
  /机械臂|[机機]器人|具身|[夹夾]爪|无[人]机|[传傳]感器|关节|硬件|轴承|控制器|robot|gripper|cobot|actuator/i
export const software =
  /软件|应用|字幕|排班|备货|系统|开发|小程序|SaaS|\bapp\b|API|Agent|插件|助手|网站|平台|自动化工具/i
export function inferTopic(name: string) {
  if (hardware.test(name)) return '机器人与硬件'
  if (software.test(name)) return '软件与服务'
  return ''
}
export function inferRole(text: string): Role | undefined {
  const clauses = text.toLowerCase().split(/[，。；,.!?\s]+|但是|可是|但|却/)
  const lacksMarket = clauses.some((x) =>
    /(缺少?|没有|没|无|不具备|找不到)(自己的|现成的)?(客源|客户|渠道|销售)/.test(x),
  )
  const lacksSupply = clauses.some((x) =>
    /(缺少?|没有|没|无|不会|不具备|找不到)(自己的|现成的)?(作品|产品|交付|研发|开发|技术)/.test(x),
  )
  const positive = clauses
    .map((x) =>
      x.replace(
        /(并?没有|没|无|不具备|缺少?|找不到)[^，。；！？]{0,6}(渠道|客户|客源|作品|产品|技术|研发|开发)/g,
        '',
      ),
    )
    .join('，')
  const hasMarket =
    /(有|握着|手上|手里|自带|我能对接)[^，]{0,12}(渠道|客[源户]|门店|资源)|负责销售|我来卖|找集成商/.test(
      positive,
    )
  const hasProduct =
    /(有|已做|做了|开发了|推出|现成的)[^，]{0,10}(产品|作品|系统|软件|硬件|机器人|机械臂)|[找招](销售|渠道|代理)|帮我卖|求帮卖/.test(
      positive,
    )
  if (hasMarket && (lacksSupply || !hasProduct)) return 'broker'
  if (hasProduct || (lacksMarket && !lacksSupply)) return 'seller'
  if (lacksSupply) return 'buyer'
}
export function teamPlan(name: string, resource: string, role: Role, wish: boolean) {
  const text = name + ' ' + resource
  const channel = role === 'broker'
  const hw = hardware.test(text)
  const sw = !hw && software.test(text)
  const lead = channel ? '渠道方' : wish || role === 'buyer' ? '需求方' : '产品方'
  const seats =
    lead === '产品方'
      ? hw
        ? ([
            ['产品方', 50],
            ['销售与渠道', 25],
            ['现场集成', 25],
          ] as const)
        : ([
            ['产品方', 60],
            ['销售与渠道', 40],
          ] as const)
      : hw
        ? ([
            [lead, 25],
            ['产品与方案', 45],
            ['现场集成', 30],
          ] as const)
        : sw
          ? ([
              [lead, 30],
              ['软件研发', 50],
              ['实施与验收', 20],
            ] as const)
          : ([
              [lead, 40],
              ['技术与交付', 60],
            ] as const)
  return {
    seats: seats.map(([job, share], i) => ({ job: i ? job : '队长 · ' + job, share })),
    why: hw
      ? '硬件试点要有人负责选型、进场与验收。'
      : sw
        ? '软件要分清试用、研发与客户上线的责任。'
        : '先明确发起人的贡献，再补足缺少的能力。',
    helper: hw
      ? '整理工位清单、缺失参数和试点验收记录。'
      : '整理客户问题、生成演示脚本和验收用例。',
    lead,
  }
}
