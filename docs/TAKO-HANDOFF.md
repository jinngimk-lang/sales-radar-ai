# TAKO 内测交接 · 2026-12-27

明天换电脑时从 `jinngimk-lang/sales-radar-ai` 的最新 `main` 拉取。包含本文的提交是今天的收尾版。以 GitHub 为准，旧电脑的独立分支和 Aragon 临时副本无需合并。先读仓库的 AGENTS.md 和 PROJECT_WORKFLOW.md。

## 验证起点

- 正式站 https://sales-radar-ai.vercel.app/app/home 。访问 /api/trade/health 对照 revision 与 git rev-parse --short=12 HEAD，确认 storage 为 true。若之后又有提交，以实际部署的提交为准。
- 本机执行 npm ci、python -m pip install -r requirements.txt。运行 npm test、python -m unittest discover -s scripts -p "test_*.py"、npm run build。带写操作的多人测试用独立 PostgreSQL 和独立浏览器身份。生产密钥留在部署环境。
- EGO 之前的登录态、草稿、收藏、发布身份、私有洽谈凭据及本地模拟数据不会随代码转移。不要把凭据提交到仓库。本轮获准的真实文字和图片生成各一次都已用过，均在改版前，后续改版以真实公开检索与模拟模型返回验证。

## 已完成

1. 软件与具身硬件发现、站内自然语言检索、全球线索入口分开。公开数据为空时可直接打开 /app/home?card=captions 或 /app/home?card=cycle 试用并据此招募。两张是平台示例，不计作真实卖家。
2. 上传和创作时检索近期新闻、热梗、动漫、影视线索，支持 CN、HK、JP、US。保留手写构图，过滤影视杂讯。核对 checkedAt、missing、来源和日期。来源可能缺失，报道不能证明当地正在上映或热度排名。
3. 有客户缺产品可发资源需求，从团队名、产品与资源即时推荐岗位、任务、参与方式及分成，可手调。即时推荐含本地规则，岗位空缺不代表真人或 Agent 已接受委托。支持原作者定向提案、公开招募、版本确认、婉拒与退出。
4. 在隔离环境用作者、渠道、第三人测试视频、互动、招募、私密可见性、洽谈及授权。线上不发测试帖子或私信。公开 feed 区分 no_public_posts、no_match 和 end_of_results。Aragon 复核了首版生产域名及本地接口。

## 下次先做

1. 复现 Aragon 的组合筛选测试。GET /api/trade/feed 的 topic 是硬筛选，q 是宽匹配，role 和仅视频尚未实现，传 role=broker 仍会混入 seller。前后端及 OpenAPI 一起补，数据库分页前筛选，用同一条机械臂视频、纯文字渠道诉求和第三人不可见的定向邀请回归。
2. 在正式域名区分服务端 Agent 与浏览器跨域访问，核实 OPTIONS、清单 base、api-catalog 的响应类型和授权范围。不要为接入方便直接开放私人接口。验证公开卡可抓取，搜索平台是否收录要独立确认。
3. 用有仓储客户、无产品的渠道方从试用走到试点。验证邀请、还价、确认同版、约演示、验收、回款凭据和退款争议。当前比例和洽谈记录不等于实际付款或结算。再补站内署名转发、关注与通知、跨设备身份和合作信誉。
4. 以后生成任务时间长时每 30 秒查状态，避免刷新导致重复提交。实测新版生成效果前单独核实可用配额。

推荐续接指令：先读 docs/TAKO-HANDOFF.md，从 main 最新提交继续。让 Codex 与 Aragon 分工复测并修复组队销售流程，优先处理发布身份和视频组合筛选，验证完按用户授权部署并核对线上版本。
