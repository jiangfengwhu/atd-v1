-- Idempotent seed migration for 2027-01-02 18:00 UTC batch of 20 AI-polished Chinese trend posts
-- Authored by official_trends, synced with post_tags, trend_topics, topic_stats, and users.posts_count
-- allow-cover-url: https://coinpost.jp/wp-content/uploads/2026/09/ethereum-new-logo-sep19.jpg

-- 1. Seed 20 trend posts into posts table (idempotent via INSERT OR IGNORE)
INSERT OR IGNORE INTO posts (
  id,
  author_id,
  content,
  image_url,
  images_json,
  tags_json,
  language,
  likes_count,
  comments_count,
  created_at,
  updated_at
)
VALUES
  (
    'trend_20270102_1800_amd_extends_socket_am4_support_2027_ddr5_prices',
    'official_trends',
    '高价 DDR5 续命老平台：AMD 确认 2027 年延续 Socket AM4 支持并扩充入门产线'
      || char(10) || char(10)
      || '据 Tom''s Hardware 报道，AMD 日本方面明确表示，公司尚未打算让诞生逾十年的 Socket AM4 桌面平台退役，计划在 2027 年继续延长 AM4 支持周期并扩充中低端处理器产品线。随着 AI 服务器挤压上游 DRAM 产能导致消费级 DDR5 内存价格居高不下，主打高性价比与 DDR4 兼容性的 AM4 平台重新展现出强劲的装机生命力。'
      || char(10) || char(10)
      || '深度观察：AM4 成为 PC 史上罕见的“十年常青接口”，背后不仅是接口物理兼容性的工程克制，更是上游存储周期倒逼下游装机结构的典型案例。在 HBM 与服务器级 DDR5 吃掉三大存储原厂大量晶圆配额的背景下，消费级 DDR5 套件与 AM5 主板的综合平台溢价在入门及主流价位段显得格外刺眼。对 AMD 而言，借助成熟制程与现成封装产线持续推出 AM4 细分型号，既能以极低边际研发成本收割预算敏感型装机与网吧/政企存量升级需求，又能避免低端市场因平台总价过高而被对手趁虚而入。'
      || char(10) || char(10)
      || '讨论引导：在 2027 年预算有限的情况下攒一台家用或办公主机，你会选择继续停留在高性价比的 AM4 + DDR4 平台，还是咬牙一步到位上 AM5 + DDR5？'
      || char(10) || char(10)
      || '#半导体 #消费电子 #硬科技 #消费数码'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Tom''s Hardware: https://www.tomshardware.com/pc-components/cpus/amd-isnt-done-with-the-am4-socket-yet-chipmaker-plans-to-extend-support-in-2027-and-expand-low-end-lineup-as-ddr5-prices-bite',
    'https://cdn.mos.cms.futurecdn.net/o4rVSCd8V9a57QVTtJS57n-1920-80.jpg',
    '[{"url":"https://cdn.mos.cms.futurecdn.net/o4rVSCd8V9a57QVTtJS57n-1920-80.jpg","alt":"AMD 计划在 2027 年延续 Socket AM4 平台支持并扩充入门处理器产线配图"}]',
    '["半导体","消费电子","硬科技","消费数码"]',
    'zh',
    0,
    0,
    '2027-01-02T18:01:00.000Z',
    '2027-01-02T18:01:00.000Z'
  ),
  (
    'trend_20270102_1800_nvidia_rtx_5090_16pin_power_connector_meltdown_tally',
    'official_trends',
    '2026 年显卡 16-pin 供电接口烧毁统计出炉：RTX 5090 独占 144 例且多无前兆'
      || char(10) || char(10)
      || '据 Tom''s Hardware 报道，硬件追踪机构 Uniko''s Hardware 汇总了 2026 年公开记录的近 300 起显卡 16-pin（12VHPWR / 12V-2x6）供电接口熔毁案例，其中英伟达旗舰显卡 RTX 5090 以 144 例高居榜首。更令装机玩家担忧的是，绝大多数受损用户在接口烧毁或冒烟之前并未察觉任何异常预警信号。'
      || char(10) || char(10)
      || '深度观察：将接近 600W 的持续功耗压缩进体积紧凑的 12V-2x6 接口，本质上把消费级 PC 供电推到了极窄的安全冗余窗口。在单根线芯接触电阻因微小弯折、插拔公差或热胀冷缩出现偏移时，缺乏独立分流监测与主动限流的 12V 并联供电路径极易发生“电流不均→单针脚过流发热→接触氧化阻力进一步升高”的正反馈热失控。此前硬件厂商习惯将责任归咎于用户“线没插紧”，但在升级至 12V-2x6 规范后高功耗旗舰仍频发无预警烧毁，说明单纯依赖机械防呆已不足以兜底，未来高端显卡亟需在板端引入逐路电流遥测、接口温度传感与硬件级过流保护，甚至推动更高电压母线演进。'
      || char(10) || char(10)
      || '讨论引导：面对动辄 500W—600W 的旗舰显卡，你认为行业应该彻底废弃单口 16-pin 改回多组 8-pin，还是强制要求显卡与电源内置每路电流监控与自动断电保护？'
      || char(10) || char(10)
      || '#英伟达 #AI芯片 #消费电子 #半导体'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Tom''s Hardware: https://www.tomshardware.com/pc-components/gpus/nvidias-rtx-5090-leads-2026s-16-pin-meltdown-tally-with-144-of-nearly-300-reported-cases-most-listed-no-warning-signs-before-things-got-heated',
    'https://cdn.mos.cms.futurecdn.net/vThuJfsNsr5t8GEgpuw6bg-1920-80.jpg',
    '[{"url":"https://cdn.mos.cms.futurecdn.net/vThuJfsNsr5t8GEgpuw6bg-1920-80.jpg","alt":"英伟达 RTX 5090 在 2026 年 16-pin 供电接口烧毁案例统计中居首配图"}]',
    '["英伟达","AI芯片","消费电子","半导体"]',
    'zh',
    0,
    0,
    '2027-01-02T18:02:00.000Z',
    '2027-01-02T18:02:00.000Z'
  ),
  (
    'trend_20270102_1800_southeast_asia_data_centers_50_percent_discount_ai_chips',
    'official_trends',
    '东南亚数据中心惊现最高五折抛售，AI 芯片出口管制不确定性触发 GPU 二手潮'
      || char(10) || char(10)
      || '据 Tom''s Hardware 报道，受 AI 加速芯片供应前景与美国出口管制政策高度不确定影响，东南亚多座新建或规划中的数据中心资产正以高达 50% 的折扣寻求转让。分析人士同时指出，区域市场上出现了异常规模的英伟达 GPU 抛售潮，甚至波及新一代 B300 级别算力芯片。'
      || char(10) || char(10)
      || '深度观察：过去两年，凭借相对充裕的电力配额、土地成本优势与地缘缓冲地位，马来西亚、新加坡周边及印尼等东南亚节点一度成为全球资本竞相押注的 AI 算力热土。然而，超大规模智算中心是典型的重资产、长周期基建——一旦出口管制与跨境算力租赁合规细则收紧，原有“买地建机房→采购高端 GPU→对外出租远程算力”的跨境套利模型便会瞬间承压。对于高杠杆入局的区域型 IDC 运营商而言，高价购入的旗舰 GPU 既面临极快的代际折旧，又难以在合规前提下跑满上架率，只能被迫折价出清硬件与机房资产回笼现金，全球 AI 算力版图正加速向政策确定性更高的核心区域回流。'
      || char(10) || char(10)
      || '讨论引导：在芯片出口管制与跨境算力合规持续收紧的环境下，你认为东南亚数据中心会逐步转型服务本土数字化与推理需求，还是面临漫长的产能出清周期？'
      || char(10) || char(10)
      || '#芯片管制 #AI算力 #半导体供应链 #云计算'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Tom''s Hardware: https://www.tomshardware.com/tech-industry/data-centers/southeast-asian-data-centers-being-sold-at-up-to-50-percent-discount-due-to-uncertainty-of-ai-chip-supply-analyst-claims-unusually-large-sell-off-of-nvidia-gpus-including-b300-class-chips',
    'https://cdn.mos.cms.futurecdn.net/nR6XNy83WyVB8ZUUFHSFpU-1920-80.png',
    '[{"url":"https://cdn.mos.cms.futurecdn.net/nR6XNy83WyVB8ZUUFHSFpU-1920-80.png","alt":"东南亚数据中心因 AI 芯片出口管制不确定性折价抛售新闻配图"}]',
    '["芯片管制","AI算力","半导体供应链","云计算"]',
    'zh',
    0,
    0,
    '2027-01-02T18:03:00.000Z',
    '2027-01-02T18:03:00.000Z'
  ),
  (
    'trend_20270102_1800_official_swift_mcp_sdk_1_0_protocol_conformance',
    'official_trends',
    '官方 Swift MCP SDK 正式发布 1.0 稳定版：实现 100% 协议兼容，贯通苹果生态与 Linux'
      || char(10) || char(10)
      || '据 InfoQ 报道，模型上下文协议（Model Context Protocol，MCP）官方 Swift SDK 正式迈入 1.0 稳定里程碑，实现 100% 协议一致性。新版 SDK 不仅支持在 macOS、iOS 等苹果全平台构建与接入 MCP 服务，还完整兼容 Linux 服务端运行环境，为 Swift 开发者接入主流 AI 智能体生态扫清了工程障碍。'
      || char(10) || char(10)
      || '深度观察：MCP 正在成为 AI Agent 连接本地工具、系统能力与外部数据源的“USB-C 标准接口”。此前 MCP 服务端开发高度集中在 TypeScript 与 Python 阵营，苹果生态开发者若想把 Xcode 工具链、本地文件系统、日历/备忘录、原生 AppIntents 或核心框架能力暴露给大模型，往往需要额外桥接脚本或忍受非官方封装的协议漂移。随着官方 Swift SDK 达到 1.0 并借助 Swift 结构化并发（async/await）与强类型编解码实现 100% 协议覆盖，原生 macOS/iOS 应用与服务端 Swift 微服务都能以极低内存开销、原生安全沙箱的方式直接化身一等公民 MCP Server，有望催生一批深度融合系统底层能力的端侧智能体工作流。'
      || char(10) || char(10)
      || '讨论引导：随着 MCP 官方 SDK 覆盖 Python、TypeScript、Go、Rust 乃至 Swift，你在实际项目中更倾向于用哪种语言编写 MCP Server？你最希望 macOS/iOS 哪些原生能力通过 MCP 开放给 AI？'
      || char(10) || char(10)
      || '#AIAgent #开源生态 #软件工程 #苹果'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- InfoQ: https://www.infoq.com/news/2027/01/swift-mcp-sdk-stable/',
    'https://res.infoq.com/news/2027/01/swift-mcp-sdk-stable/en/headerimage/jetbrains-junie-agent-1798900274317.jpeg',
    '[{"url":"https://res.infoq.com/news/2027/01/swift-mcp-sdk-stable/en/headerimage/jetbrains-junie-agent-1798900274317.jpeg","alt":"官方 Swift MCP SDK 1.0 稳定版发布支持苹果全平台与 Linux 配图"}]',
    '["AIAgent","开源生态","软件工程","苹果"]',
    'zh',
    0,
    0,
    '2027-01-02T18:04:00.000Z',
    '2027-01-02T18:04:00.000Z'
  ),
  (
    'trend_20270102_1800_llm_evaluations_safety_at_scale_production_healthcare',
    'official_trends',
    '高风险医疗生产环境如何守住大模型底线？InfoQ 深度拆解评测驱动的 LLM 安全生命周期'
      || char(10) || char(10)
      || '据 InfoQ 工程专题分享，面对医疗健康这类容错率极低的生产场景，仅依赖上线前的一次性静态基准测试（Benchmark）已远远无法保障大语言模型的可靠性。文章系统阐述了如何构建一套“评测驱动（Eval-Driven）”的全生命周期工程体系，在模型迭代、提示词变更与线上流量漂移中持续规模化验证 LLM 安全性。'
      || char(10) || char(10)
      || '深度观察：很多团队把大模型上线后的质量保障停留在“人工抽检几十条用例”的作坊阶段，但在医疗问诊辅助、病历摘要与用药建议等高风险领域，哪怕 0.5% 的临床事实幻觉或剂量遗漏都可能演变为严重事故。成熟的 Eval-Driven 架构本质上是把传统软件工程的 CI/CD 回归测试与可观测性引入概率型系统：一方面建立由领域专家标注的“黄金红线数据集”与对抗性边界用例，每次更换基座模型权重、调整检索切片或改动 System Prompt 都强制跑通自动化门禁；另一方面在生产链路部署低延迟护栏与在线抽样裁判（LLM-as-a-Judge 结合确定性规则校验），把线上真实长尾失败样本持续回流为新测试用例，形成越跑越稳的安全闭环。'
      || char(10) || char(10)
      || '讨论引导：你们团队在将大模型推向严肃生产环境时，是如何搭建自动化 Eval 评测流水线的？你认为 LLM-as-a-Judge 的打分结果在关键业务中可信度有多高？'
      || char(10) || char(10)
      || '#AI安全 #人工智能 #软件工程 #AI治理'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- InfoQ: https://www.infoq.com/presentations/llm-evaluations-healthcare-production/',
    'https://res.infoq.com/presentations/llm-evaluations-healthcare-production/en/card_header_image/twitterCard-1795610336235.jpg',
    '[{"url":"https://res.infoq.com/presentations/llm-evaluations-healthcare-production/en/card_header_image/twitterCard-1795610336235.jpg","alt":"InfoQ 医疗生产环境大模型评测驱动安全生命周期工程实践专题配图"}]',
    '["AI安全","人工智能","软件工程","AI治理"]',
    'zh',
    0,
    0,
    '2027-01-02T18:05:00.000Z',
    '2027-01-02T18:05:00.000Z'
  ),
  (
    'trend_20270102_1800_ios_27_d0wnp0ur_exploit_kit_session_cookies',
    'official_trends',
    '新型 iOS 27 漏洞利用工具包 d0wnp0ur 现身野区：借挂马网页窃取 iPhone 会话 Cookie'
      || char(10) || char(10)
      || '据 BleepingComputer 报道，安全研究人员监测到一款名为“d0wnp0ur”的新型 iOS 27 漏洞利用工具包正被活跃部署于遭入侵的合法网站上。当未及时打补丁的 iPhone 用户访问这些挂马页面时，攻击链会被静默触发，核心目标是窃取浏览器与关键应用的会话 Cookie，进而绕过多因素认证实施账号接管。'
      || char(10) || char(10)
      || '深度观察：移动端挂马漏洞利用链（Watering-Hole Exploit Kit）从过去仅限国家级 APT 使用的昂贵武器，正加速呈现商业化、轻量化与目标精准化的扩散趋势。d0wnp0ur 放弃了高噪声的持久化驻留，转而直奔会话 Cookie 而去，这一战术选择极其狡猾——一旦拿到已登录态的 Session Cookie，攻击者无需破解密码也无需截获短信验证码，就能直接接管受害者的邮箱、云盘、金融或加密货币账户。对普通用户与企业安全团队而言，除了第一时间跟进苹果安全更新、高危人员启用锁定模式（Lockdown Mode）外，服务端身份体系也必须加速落地设备绑定会话凭证（DBSC）与短周期令牌轮换，彻底斩断“偷走 Cookie 即接管一切”的攻击收益。'
      || char(10) || char(10)
      || '讨论引导：面对针对移动浏览器的静默漏洞利用与会话劫持，你平时会第一时间升级 iOS 安全补丁吗？企业是否应该对高权限账号强制开启锁定模式或硬件安全密钥？'
      || char(10) || char(10)
      || '#网络安全 #苹果 #数据安全 #隐私保护'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- BleepingComputer: https://www.bleepingcomputer.com/news/security/new-ios-exploit-kit-d0wnp0ur-targets-iphones-to-steal-session-cookies/',
    'https://www.bleepstatic.com/content/hl-images/2026/12/31/apple-raining.jpg',
    '[{"url":"https://www.bleepstatic.com/content/hl-images/2026/12/31/apple-raining.jpg","alt":"针对 iOS 27 的新型漏洞利用工具包 d0wnp0ur 窃取会话 Cookie 安全预警配图"}]',
    '["网络安全","苹果","数据安全","隐私保护"]',
    'zh',
    0,
    0,
    '2027-01-02T18:06:00.000Z',
    '2027-01-02T18:06:00.000Z'
  ),
  (
    'trend_20270102_1800_roblox_malicious_games_windows_rce_warning',
    'official_trends',
    'Roblox 发布紧急安全预警：攻击者借恶意 UGC 游戏触发 RCE 漏洞入侵玩家 Windows 电脑'
      || char(10) || char(10)
      || '据 BleepingComputer 报道，知名在线创作与游戏平台 Roblox 向玩家发出安全警告，披露有攻击者利用远程代码执行（RCE）漏洞，将恶意载荷隐藏在平台内的用户自制（UGC）游戏中。一旦玩家在受影响的 Windows PC 上进入这些恶意游戏体验，攻击者即可突破客户端边界在玩家本机执行任意代码。'
      || char(10) || char(10)
      || '深度观察：大型 UGC 游戏平台本质上是一个拥有数千万日活的“分布式不受信任代码执行引擎”。为了让创作者自由编写复杂交互、渲染特效与物理逻辑，客户端必须在高性能原生图形/脚本虚拟机与严格操作系统沙箱之间走钢丝——只要脚本解释器、资产解析器或本地 IPC 通道存在一处内存破坏或沙箱逃逸缺陷，攻击者就能把一款看起来人畜无害的“热门小游戏”变成零点击级木马分发器。对于所有支持 Mod、插件或脚本扩展的游戏与创作平台而言，单纯依靠人工审核上架远远不够，必须将渲染与脚本执行彻底降权隔离在低权限进程沙箱内，辅以自动化模糊测试（Fuzzing）与快速强制静默热更新机制，把 RCE 的爆炸半径压到最低。'
      || char(10) || char(10)
      || '讨论引导：对于 Roblox、Minecraft Mod 或各类支持自定义脚本的游戏平台，你认为平台方应该采取更严格的权限沙箱与上架审查，哪怕牺牲一部分创作者自由度？'
      || char(10) || char(10)
      || '#网络安全 #游戏开发 #应急响应 #软件工程'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- BleepingComputer: https://www.bleepingcomputer.com/news/security/roblox-warns-of-malicious-games-that-can-hack-players-windows-pcs/',
    'https://www.bleepstatic.com/content/hl-images/2022/06/09/roblox.jpg',
    '[{"url":"https://www.bleepstatic.com/content/hl-images/2022/06/09/roblox.jpg","alt":"Roblox 警告恶意游戏利用 RCE 漏洞攻击玩家 Windows 电脑新闻配图"}]',
    '["网络安全","游戏开发","应急响应","软件工程"]',
    'zh',
    0,
    0,
    '2027-01-02T18:07:00.000Z',
    '2027-01-02T18:07:00.000Z'
  ),
  (
    'trend_20270102_1800_woolworths_cyberattack_647m_cost_australia',
    'official_trends',
    '澳洲零售巨头 Woolworths 披露重大网络攻击账单：官网瘫痪叠加履约中断造成 6.47 亿美元损失'
      || char(10) || char(10)
      || '据英国 BBC 报道，澳大利亚最大连锁超市集团 Woolworths 正式披露了此前遭遇重大网络攻击的财务冲击——这场导致其官网与线上服务长时间离线的安全事件，累计给公司带来了高达 6.47 亿美元的巨额损失，涵盖营收流失、供应链履约受阻、系统重建及合规善后等多重成本。'
      || char(10) || char(10)
      || '深度观察：6.47 亿美元的惨痛账单，再次给传统零售与民生基础设施企业敲响了警钟：网络攻击早已不是 IT 部门内部“修修服务器”的局部故障，而是足以直接击穿全年净利润的董事会级经营风险。现代大型商超高度依赖实时库存调拨、冷链补货算法、线上履约与门店 POS 结算的紧耦合协同，一旦核心身份目录或 ERP 链路被勒索加密或被迫断网止损，线下门店与线上商城往往会在数小时内陷入“失明”状态，每天蒸发数千万美元现金流。真正决定企业能否挺过灾难的，不是事后花多少钱请外部响应团队，而是平时是否把不可变离线备份、核心业务降级逃生模式以及全链路灾备切换演练纳入硬性考核指标。'
      || char(10) || char(10)
      || '讨论引导：看到大型商超因网络攻击蒙受数亿美元损失，你认为企业在网络安全上的投入最大的盲区是事前防御预算不足，还是缺乏真正能跑通的断网应急降级与灾备恢复演练？'
      || char(10) || char(10)
      || '#网络安全 #企业运维 #应急响应 #全球经济'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- BBC: https://www.bbc.co.uk/news/articles/cm933gg8dwl2o',
    'https://ichef.bbci.co.uk/ace/branded_news/1200/cpsprodpb/7815/live/30af5240-04b3-11f2-af48-c1c84cdebe09.jpg',
    '[{"url":"https://ichef.bbci.co.uk/ace/branded_news/1200/cpsprodpb/7815/live/30af5240-04b3-11f2-af48-c1c84cdebe09.jpg","alt":"澳大利亚零售巨头 Woolworths 披露网络攻击造成 6.47 亿美元损失报道配图"}]',
    '["网络安全","企业运维","应急响应","全球经济"]',
    'zh',
    0,
    0,
    '2027-01-02T18:08:00.000Z',
    '2027-01-02T18:08:00.000Z'
  ),
  (
    'trend_20270102_1800_tesla_q4_2026_record_511037_deliveries',
    'official_trends',
    '历史首次突破单季 50 万辆大关：特斯拉 2026 年 Q4 交付量达 511,037 辆同比增长 22%'
      || char(10) || char(10)
      || '据 Electrek 报道，特斯拉（TSLA）公布了 2026 年第四季度产销数据，单季全球交付量达到创纪录的 511,037 辆，同比大幅增长 22%。这是特斯拉成立以来首次实现单季度交付量站上 50 万辆台阶，在竞争日趋白热化的全球电动车市场交出了一份超预期答卷。'
      || char(10) || char(10)
      || '深度观察：在多国新能源补贴退坡、传统车企电动化节奏摇摆以及中国车企猛烈出海的夹击下，特斯拉能把单季交付推过 50 万辆关口，背后是“极致制造规模效应 + 金融促销工具 + 改款与新细分车型放量”的综合结果。但资本市场紧接着要审视的第二层核心指标，是即将随财报披露的单车汽车业务毛利率与软件 FSD 订阅转化率——毕竟通过低息金融方案与区域定价弹性换取交付量新高固然能稳住产能利用率与供应链议价权，但真正支撑特斯拉高估值溢价的，依然是规模交付背后持续扩大的车端数据飞轮、储能业务增速以及高毛利自动驾驶软件变现能否兑现。'
      || char(10) || char(10)
      || '讨论引导：面对特斯拉单季交付突破 51 万辆的里程碑，你认为 2027 年决定新能源车企最终格局的核心胜负手会是整车成本制造能力、高阶智驾体验，还是全球本地化渠道布局？'
      || char(10) || char(10)
      || '#特斯拉 #新能源汽车 #科技股 #汽车产业'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Electrek: https://electrek.co/2027/01/02/tesla-q4-2026-deliveries-511037-record/',
    'https://electrek.co/wp-content/uploads/sites/3/2016/03/img_1665-e1457955946161.jpg?quality=82&strip=all&resize=1200,628',
    '[{"url":"https://electrek.co/wp-content/uploads/sites/3/2016/03/img_1665-e1457955946161.jpg?quality=82&strip=all&resize=1200,628","alt":"特斯拉 2026 年第四季度全球交付量创纪录突破 51 万辆新闻配图"}]',
    '["特斯拉","新能源汽车","科技股","汽车产业"]',
    'zh',
    0,
    0,
    '2027-01-02T18:09:00.000Z',
    '2027-01-02T18:09:00.000Z'
  ),
  (
    'trend_20270102_1800_apple_iphone_air_2_spring_2027_launch_preview',
    'official_trends',
    '苹果第二代 iPhone Air 2 预计今春登场：传闻补齐双摄，能否证明超薄形态并非妥协？'
      || char(10) || char(10)
      || '据 9to5Mac 前瞻分析，苹果第二代超薄机型 iPhone Air 2 预计将于 2027 年春季正式发布，外界传闻其将在维持极致轻薄机身的同时升级为双摄像头配置。在初代超薄尝试引发市场两极评价之后，iPhone Air 2 面临着更严峻的考验——必须向主流消费者证明超薄工业设计值得溢价，而非以牺牲实用性为代价的“花瓶”。'
      || char(10) || char(10)
      || '深度观察：智能手机在经历了多年“镜头模组越来越厚、整机重量逼近半斤”的堆料内卷后，超薄轻量化原本是极具辨识度的差异化切口，但它面临着绕不开的物理铁律三角：机身厚度、电池能量密度与影像/散热堆叠空间。初代超薄机型的痛点恰恰在于单摄限制与重度续航焦虑，让不少预算充足的买家最终还是折返了均衡的 Pro 系列。如果 iPhone Air 2 能借助更高能量密度的硅碳负极电池技术、进一步集成化的自研基带与主板堆叠工艺，在补齐双摄的同时守住全天亮屏续航，它才真正具备接棒 Plus 产品线、打开春季增量窗口的硬实力。'
      || char(10) || char(10)
      || '讨论引导：在选购主力手机时，如果必须在“极致轻薄手感”和“顶级长焦影像与超大电池”之间做取舍，你会为补齐双摄的超薄 iPhone Air 2 买单吗？'
      || char(10) || char(10)
      || '#苹果 #智能手机 #消费电子 #产品设计'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- 9to5Mac: https://9to5mac.com/2027/01/02/iphone-air-2-has-a-lot-to-prove-heres-why/',
    'https://9to5mac.com/wp-content/uploads/sites/6/2025/11/Second-gen-iPhone-Air-may-get-two-cameras.jpg?quality=82&strip=all&resize=1200,628',
    '[{"url":"https://9to5mac.com/wp-content/uploads/sites/6/2025/11/Second-gen-iPhone-Air-may-get-two-cameras.jpg?quality=82&strip=all&resize=1200,628","alt":"苹果第二代超薄机型 iPhone Air 2 传闻升级双摄春季发布前瞻配图"}]',
    '["苹果","智能手机","消费电子","产品设计"]',
    'zh',
    0,
    0,
    '2027-01-02T18:10:00.000Z',
    '2027-01-02T18:10:00.000Z'
  ),
  (
    'trend_20270102_1800_samsung_galaxy_z_fold_9_s_pen_foldables_2027',
    'official_trends',
    '三星 2027 折叠屏阵营传全面回归 S Pen：含 Galaxy Z Fold 9 在内三款机型发力提振出货'
      || char(10) || char(10)
      || '据 9to5Google 援引产业链报告称，三星计划在 2027 年折叠屏产品线中全面恢复 S Pen 手写笔支持，覆盖包括 Galaxy Z Fold 9 在内的共计三款折叠屏机型。面对近年来折叠屏整体出货增速放缓与竞争对手夹击，三星试图重新激活大屏手写生产力这一核心差异化卖点。'
      || char(10) || char(10)
      || '深度观察：此前部分轻薄大折叠为了把展开厚度压进极限，选择砍掉屏幕下方的电磁谐振（EMR）手写 digitizer 层，虽然换来了更讨喜的握持数据，却也无意间削弱了三星大折叠相较于一众国产超薄折叠屏最深厚的高端商务护城河。在硬件形态趋同的当下，消费者花高价买一台大折叠，除了追求“薄”，更需要找到不可替代的高频使用理由——如果三星能在不明显牺牲机身轻薄度与屏幕折痕控制的前提下，通过新型无电磁层主动笔方案或更超薄的显示模组让 S Pen 重新回归全系折叠产品线，再配合端侧 AI 笔记整理与跨应用批注，将有望重新撬动商务精英与 Note 老用户的换机意愿。'
      || char(10) || char(10)
      || '讨论引导：对于大屏折叠手机，你是更看重极致轻薄的裸机手感，还是像 S Pen 手写批注这样强调大屏效率的生产力特性？'
      || char(10) || char(10)
      || '#三星 #智能手机 #消费电子 #产品设计'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- 9to5Google: https://9to5google.com/2027/01/02/galaxy-z-fold-9-s-pen-production-report/',
    'https://9to5google.com/wp-content/uploads/sites/4/2026/07/Fold-8-and-Fold-8-Ultra-inner-display.jpg?quality=82&strip=all&resize=1200,628',
    '[{"url":"https://9to5google.com/wp-content/uploads/sites/4/2026/07/Fold-8-and-Fold-8-Ultra-inner-display.jpg?quality=82&strip=all&resize=1200,628","alt":"三星 2027 年包括 Galaxy Z Fold 9 在内的折叠屏产品线恢复 S Pen 支持报道配图"}]',
    '["三星","智能手机","消费电子","产品设计"]',
    'zh',
    0,
    0,
    '2027-01-02T18:11:00.000Z',
    '2027-01-02T18:11:00.000Z'
  ),
  (
    'trend_20270102_1800_samsung_android_laptop_one_ui_new_dex_leak',
    'official_trends',
    '三星安卓笔记本曝光：搭载 One UI 与全新 DeX 桌面交互，正面分流 Googlebook 赛道'
      || char(10) || char(10)
      || '据 9to5Google 报道，最新曝光的图集与爆料信息显示，三星正在秘密研发一款基于 Android 系统的笔记本电脑，该设备并未采用原生 Googlebook 界面，而是深度定制了三星自家的 One UI 以及焕然一新的 DeX 桌面环境，意在打通手机、平板与轻薄笔电之间的跨端体验。'
      || char(10) || char(10)
      || '深度观察：随着谷歌逐步推动 ChromeOS 与 Android 底层架构融合，ARM 架构消费级芯片的性能与能效比已经足以流畅承载多窗口桌面办公，安卓形态进军 PC 市场的硬件门槛已基本扫平。三星选择绕开纯原生方案、押注自研 One UI + 新版 DeX，核心意图在于掌握桌面端系统体验与生态入口的主导权：凭借多年打磨 DeX 窗口管理、多任务分屏与 Galaxy 手机无缝协同的经验，三星可以给熟悉安卓移动应用的用户提供极低学习成本的长续航轻办公终端。不过，安卓笔记本能否真正走出“大号带键盘平板”的尴尬定位，关键仍在于桌面级浏览器扩展、专业办公套件以及 Linux 容器开发环境的成熟度。'
      || char(10) || char(10)
      || '讨论引导：如果一台超长续航、支持完整桌面级多窗口交互且能直接无缝联动手机的安卓笔记本上市，你会考虑用它来替代 Windows 轻薄本或 iPad + 妙控键盘的组合吗？'
      || char(10) || char(10)
      || '#三星 #消费电子 #消费数码 #产品设计'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- 9to5Google: https://9to5google.com/2027/01/02/samsung-leaks-show-android-based-laptop-with-one-ui-instead-of-googlebook-new-dex-gallery/',
    'https://9to5google.com/wp-content/uploads/sites/4/2027/01/sg-samsung-android-laptop-1.png?resize=1200,628',
    '[{"url":"https://9to5google.com/wp-content/uploads/sites/4/2027/01/sg-samsung-android-laptop-1.png?resize=1200,628","alt":"三星基于 Android 与 One UI 及全新 DeX 界面的笔记本电脑曝光配图"}]',
    '["三星","消费电子","消费数码","产品设计"]',
    'zh',
    0,
    0,
    '2027-01-02T18:12:00.000Z',
    '2027-01-02T18:12:00.000Z'
  ),
  (
    'trend_20270102_1800_google_play_storage_upgrades_app_deals_update',
    'official_trends',
    'Google Play 商店迎来界面升级：云端存储扩容与应用限时优惠入口更直观易寻'
      || char(10) || char(10)
      || '据 Android Central 报道，伴随日本地区“google play”搜索热度走高，谷歌近日为 Google Play 商店推送了新一轮界面与功能更新。此次改版重点优化了 Google One 云存储空间升级以及付费应用/游戏限时折扣（App Deals）的展示层级，让用户在商店主流程中即可一键触达，无需在深层菜单里反复翻找。'
      || char(10) || char(10)
      || '深度观察：这看似是一次常规的客户端信息架构微调，实则折射出移动端应用商店从“纯下载分发通道”向“高频订阅与全生命周期商业化枢纽”的持续演进。随着手机照片视频画质暴涨以及端侧/云端 AI 会员权益普遍与 Google One 捆绑，存储空间焦虑已经成为谷歌拉动高毛利经常性订阅收入（ARR）最精准的转化抓手。将云存储扩容与限时折扣卡片直接前置到用户意图最强的 Play 商店高频浏览路径中，不仅能显著缩短支付转化漏斗、提升中小独立开发者的促销曝光效率，也在合规抽成承压的大背景下，为平台方开拓了更稳健的自营增值服务变现空间。'
      || char(10) || char(10)
      || '讨论引导：平时使用手机应用商店时，你会经常留意里面的付费应用限时特惠和云存储组合订阅吗？你觉得应用商店把订阅服务入口前置是更方便了，还是显得太商业化？'
      || char(10) || char(10)
      || '#Google #智能手机 #产品设计 #内容生态'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Android Central: https://www.androidcentral.com/apps-software/google-pay/googles-latest-play-update-makes-storage-upgrades-and-app-deals-easier-to-find',
    'https://cdn.mos.cms.futurecdn.net/SuQMV6qrMTZBu8pNzhoi2U-2048-80.jpg',
    '[{"url":"https://cdn.mos.cms.futurecdn.net/SuQMV6qrMTZBu8pNzhoi2U-2048-80.jpg","alt":"Google Play 商店最新界面更新优化云存储升级与应用优惠入口配图"}]',
    '["Google","智能手机","产品设计","内容生态"]',
    'zh',
    0,
    0,
    '2027-01-02T18:13:00.000Z',
    '2027-01-02T18:13:00.000Z'
  ),
  (
    'trend_20270102_1800_ladybird_indie_browser_alpha_windows_port',
    'official_trends',
    '独立开源浏览器 Ladybird 迈入 Alpha 并登陆 Windows：从零手写引擎挑战 Chromium 垄断'
      || char(10) || char(10)
      || '据 The Register 报道，坚持不基于任何现有渲染内核的独立开源浏览器项目 Ladybird 正式达到 Alpha 里程碑，并将平台支持扩展至 Windows 系统。作为完全从零构建的独立浏览器引擎，Ladybird 旨在为高度同质化的现代 Web 生态提供 Chromium、WebKit 与 Gecko 之外的全新开源替代选择。'
      || char(10) || char(10)
      || '深度观察：在 2027 年从零写一个符合现代 W3C/WHATWG 标准的浏览器引擎，其工程难度几乎不亚于重写一个桌面操作系统——它需要同时啃下 HTML/CSS 排版引擎、高性能 JavaScript 虚拟机、网络协议栈、硬件加速合成器以及严苛的多进程安全沙箱。过去十余年，随着 Edge、Opera、Brave 等纷纷转向 Chromium，全球 Web 标准的话语权高度向单一内核集中，带来隐蔽的生态单点风险。Ladybird 通过非营利基金会运作、拒绝广告分成绑定并加速打通 Windows 这块最大的桌面装机基本盘，虽然距离日常主力浏览器还有漫长的兼容性与性能优化长跑要走，但它对维持开放互联网的内核多样性具有不可替代的象征与工程价值。'
      || char(10) || char(10)
      || '讨论引导：在 Chromium 系浏览器占据绝对统治地位的今天，你会愿意下载体验 Ladybird 这样从零编写的独立开源浏览器，或者用它来测试自己的前端页面兼容性吗？'
      || char(10) || char(10)
      || '#开源生态 #软件工程 #产品设计 #消费数码'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- The Register: https://www.theregister.com/software/2026/12/31/ladybird-browser-flies-onto-windows/5318719',
    'https://image.theregister.com/5318735.jpg?imageId=5318735&x=0&y=0&cropw=100&croph=100&panox=0&panoy=0&panow=100&panoh=100&width=1200&height=683',
    '[{"url":"https://image.theregister.com/5318735.jpg?imageId=5318735&x=0&y=0&cropw=100&croph=100&panox=0&panoy=0&panow=100&panoh=100&width=1200&height=683","alt":"独立开源浏览器 Ladybird 达到 Alpha 阶段并扩展支持 Windows 平台配图"}]',
    '["开源生态","软件工程","产品设计","消费数码"]',
    'zh',
    0,
    0,
    '2027-01-02T18:14:00.000Z',
    '2027-01-02T18:14:00.000Z'
  ),
  (
    'trend_20270102_1800_manxos_digital_sovereignty_kubuntu_ai_linux',
    'official_trends',
    '聚焦数字主权与本地 AI：面向马恩岛定制的 Kubuntu 衍生版 ManxOS 正式发布'
      || char(10) || char(10)
      || '据 The Register 报道，一款专为马恩岛（Isle of Man）量身打造的 Linux 桌面发行版 ManxOS 正式亮相。该项目基于成熟的 Kubuntu 底座二次定制，主打“数字主权（Digital Sovereignty）”理念，预集成面向本土与隐私可控场景的本地化 AI 工具链，减少公共部门与个人用户对跨国闭源云服务的依赖。'
      || char(10) || char(10)
      || '深度观察：从欧洲多国政府办公终端去商业软件化，到如今连马恩岛这样的区域自治经济体也推出自带本地 AI 栈的定制 Linux 发行版，“开源操作系统 + 本地可控大模型”正成为全球数字主权实践的新范式。这类区域定制版真正聪明的工程选型，在于没有盲目重造轮子，而是站在 Ubuntu LTS 与 KDE Plasma 的成熟维护周期上做轻量化配置、合规预设与本地推理封装，从而大幅压低长期安全补丁维护成本。不过，历史上不少地方定制 Linux 最终都折戟于“发版一时爽、三年没人维护”的可持续性难题——能否把核心改进反哺上游社区并建立稳定的本地技术支持体系，将决定 ManxOS 是长青项目还是昙花一现的形象工程。'
      || char(10) || char(10)
      || '讨论引导：对于政府机构和企业办公电脑来说，你认为基于成熟 Linux 发行版叠加本地开源 AI 工具链的“数字主权桌面”，目前已经具备大规模替代商业系统的实用性了吗？'
      || char(10) || char(10)
      || '#Linux #开源生态 #AI应用 #数字政务'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- The Register: https://www.theregister.com/os-platforms/2026/12/31/manxos-steps-onto-the-stage-to-honor-the-isle-of-man/5318738',
    'https://image.theregister.com/5318761.jpg?imageId=5318761&x=0&y=0&cropw=100&croph=100&panox=0&panoy=0&panow=100&panoh=100&width=1200&height=683',
    '[{"url":"https://image.theregister.com/5318761.jpg?imageId=5318761&x=0&y=0&cropw=100&croph=100&panox=0&panoy=0&panow=100&panoh=100&width=1200&height=683","alt":"主打数字主权与本地 AI 工具集成的 Kubuntu 衍生系统 ManxOS 发布配图"}]',
    '["Linux","开源生态","AI应用","数字政务"]',
    'zh',
    0,
    0,
    '2027-01-02T18:15:00.000Z',
    '2027-01-02T18:15:00.000Z'
  ),
  (
    'trend_20270102_1800_ethereum_orb_devnet_2_post_quantum_stress_test',
    'official_trends',
    '以太坊上线 orb-devnet-2 测试网：四倍证明负载加 2 秒延迟压测 2027 上半年抗量子升级'
      || char(10) || char(10)
      || '据 CoinPost 报道，以太坊核心开发团队已正式启动名为“orb-devnet-2”的专用开发测试网，为计划于 2027 年上半年推进的后量子共识层升级进行极限压力测试。该测试网人为将验证者证明（Attestation）负载放大至常规水平的四倍，并强制注入 2 秒出块提案延迟，以检验共识网络在极端带宽与验签开销下的稳定性。'
      || char(10) || char(10)
      || '深度观察：将一条承载数千亿美元资产的去中心化公链平滑迁移到后量子密码体系，最大的工程拦路虎往往不是算法本身是否安全，而是“带宽膨胀与验证延迟”。传统的 BLS 签名之所以适合以太坊百万级验证者，是因为它体积极小且支持高效聚合；而主流后量子签名方案（如基于哈希或格密码的算法）单笔签名动辄数 KB，一旦直接塞进 12 秒出块槽位里，P2P 广播拥堵、验证者掉线与链重组风险会成倍放大。orb-devnet-2 提前用 4 倍证明负载叠加 2 秒人为延迟做混沌压测，正是为了在真实网络恶劣条件下摸清客户端内存占用、签名聚合零知识电路（ZK 聚合证明）与区块传播临界点，体现出底层金融协议工程的严谨克制。'
      || char(10) || char(10)
      || '讨论引导：在公链推进后量子密码升级的过程中，你更担心升级太慢被量子计算突破防线，还是担心抗量子签名体积过大拖慢出块效率与去中心化节点门槛？'
      || char(10) || char(10)
      || '#后量子密码 #加密货币 #密码学 #量子计算'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- CoinPost: https://coinpost.jp/?p=754076',
    'https://coinpost.jp/wp-content/uploads/2026/09/ethereum-new-logo-sep19.jpg',
    '[{"url":"https://coinpost.jp/wp-content/uploads/2026/09/ethereum-new-logo-sep19.jpg","alt":"以太坊启动 orb-devnet-2 测试网极限压测 2027 年后量子共识升级配图"}]',
    '["后量子密码","加密货币","密码学","量子计算"]',
    'zh',
    0,
    0,
    '2027-01-02T18:16:00.000Z',
    '2027-01-02T18:16:00.000Z'
  ),
  (
    'trend_20270102_1800_ethereum_researcher_ai_assisted_ecc_cryptanalysis',
    'official_trends',
    '以太坊基金会研究员警示：AI 辅助密码分析或以低于传统最优方法的算力攻破特定椭圆曲线实例'
      || char(10) || char(10)
      || '据 CoinPost 报道，一位以太坊基金会研究员近日发布测算与分析称，借助 AI 辅助密码分析（AI-Assisted Cryptanalysis）技术，在破解部分特定参数或受限场景下的椭圆曲线密码（ECC）实例时，所需计算量可能显著低于此前学界已知的最优经典算法，引发密码学与区块链安全圈的高度关注。'
      || char(10) || char(10)
      || '深度观察：这并不意味着目前主流 256 位标准椭圆曲线（如 secp256k1 或 Ed25519）明天就会被大模型一键破解，但它揭示了一个被严重低估的范式变化——过去评估加密算法安全余量，主要盯着“经典数学突破”和“量子计算机比特数”，如今必须加入“AI 驱动的启发式搜索与侧信道/实现缺陷挖掘”这一新维度。在面对弱随机数生成器、小范围密钥偏置、特定曲线结构特征或格规约（Lattice Reduction）搜索空间优化时，机器学习与强化学习非常擅长发现人类数学家容易忽略的隐蔽统计模式与搜索剪枝策略。这一研究进一步印证了现代安全工程的核心铁律：不仅要尽快向后量子与更大安全边际的算法迁移，更要严防底层密钥生成与签名实现中的任何微小熵值泄露。'
      || char(10) || char(10)
      || '讨论引导：随着 AI 在数学推理与算法搜索上越来越强，你认为传统密码学体系未来面临的更紧迫威胁，是通用量子计算机的成熟，还是 AI 加速发现经典算法与实现层面的捷径漏洞？'
      || char(10) || char(10)
      || '#密码学 #AI安全 #人工智能 #加密货币'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- CoinPost: https://coinpost.jp/?p=754075',
    'https://coinpost.jp/wp-content/uploads/2025/12/ethereum-fusaka.jpg',
    '[{"url":"https://coinpost.jp/wp-content/uploads/2025/12/ethereum-fusaka.jpg","alt":"以太坊基金会研究员评估 AI 辅助密码分析对椭圆曲线密码安全影响配图"}]',
    '["密码学","AI安全","人工智能","加密货币"]',
    'zh',
    0,
    0,
    '2027-01-02T18:17:00.000Z',
    '2027-01-02T18:17:00.000Z'
  ),
  (
    'trend_20270102_1800_xbox_ceo_statement_ai_impact_on_gaming_2027',
    'official_trends',
    'Xbox CEO 阿莎·夏尔马发表 2027 新年声明：阐明 AI 工具如何重塑游戏研发管线与玩家体验'
      || char(10) || char(10)
      || '据 Pure Xbox 报道，Xbox 首席执行官阿莎·夏尔马（Asha Sharma）发布 2027 年新年公开声明，系统阐述了人工智能技术与工作流将在今年如何深刻改变游戏研发制作流程以及终端玩家的互动体验，迅速在主机玩家与游戏开发者社区掀起新一轮讨论。'
      || char(10) || char(10)
      || '深度观察：在动辄耗时五到七年、研发预算飙升至两三亿美元的现代 3A 游戏工业里，大厂管理层力推 AI 介入几乎是不可逆的成本求生选择，但玩家社区对“AI 味廉价素材”和“裁员换效率”的警惕情绪同样高涨。真正能让开发者与玩家达成共识的落地路径，在于清晰划定“工程提效”与“核心创意”的边界：将 AI 深度嵌入自动化 QA 回归测试、多语言本地化初译、骨骼蒙皮绑定、NPC 动态行为响应与海量开放世界场景管线辅助中，把美术与策划从重复体力活中解放出来；而把叙事灵魂、核心关卡手感与美术风格定调牢牢留给人类创作者。2027 年各大平台能否用真正叫好又叫座的作品证明 AI 是“品质放大器”而非“注水机”，将直接决定玩家的买账程度。'
      || char(10) || char(10)
      || '讨论引导：对于 2027 年游戏大厂全面引入 AI 工具链，你更期待 AI 带来更聪明的动态 NPC 与更短的续作等待周期，还是担心游戏变得越来越流水线化、缺乏人类创作者的温度？'
      || char(10) || char(10)
      || '#Xbox #主机游戏 #游戏开发 #人工智能'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Pure Xbox: https://www.purexbox.com/news/2027/01/xbox-ceo-issues-statement-about-how-gaming-will-be-affected-by-ai-in-2027',
    'https://images.purexbox.com/0e65379875ca7/1280x720.jpg',
    '[{"url":"https://images.purexbox.com/0e65379875ca7/1280x720.jpg","alt":"Xbox CEO 发布 2027 新年声明谈论人工智能对游戏开发与玩家体验的影响配图"}]',
    '["Xbox","主机游戏","游戏开发","人工智能"]',
    'zh',
    0,
    0,
    '2027-01-02T18:18:00.000Z',
    '2027-01-02T18:18:00.000Z'
  ),
  (
    'trend_20270102_1800_meta_ai_boss_alexandr_wang_leaked_audio_apology',
    'official_trends',
    'Meta AI 负责人亚历山大·王就泄露录音公开致歉：不当言论引发硅谷 AI 领导层文化反思'
      || char(10) || char(10)
      || '据英国 BBC 报道，一段流出录音显示 Meta AI 负责人亚历山大·王（Alexandr Wang）在私下场合使用冒犯性歧视词汇并称人类“愚蠢（stupid）”，事件曝光后迅速引爆舆论。亚历山大·王随后公开发表致歉声明，而这场风波也再度点燃了科技界对硅谷前沿 AI 领导层组织文化与治理透明度的激烈争论。'
      || char(10) || char(10)
      || '深度观察：这起看似属于高管个人失言的公关危机，之所以在行业内外激起远超普通职场八卦的强烈反弹，源于公众对“掌握超级智能研发方向盘的极少数科技精英”本就存在深刻信任焦虑。当大模型与智能体已经深度嵌入数十亿人的社交分发、信息获取乃至工作就业决策时，手握核心算力与对齐标准话语权的领导者流露出对普通人类的轻蔑态度，会瞬间放大社会对 AI 安全治理“只讲速度、不顾伦理”的质疑。对于 Meta 这类体量的平台巨头而言，顶尖人才争夺战固然激烈，但如何建立起匹配技术影响力的领导力问责机制与独立安全治理制衡，同样是决定其 AI 战略能否赢得监管与公众信任的必修课。'
      || char(10) || char(10)
      || '讨论引导：前沿 AI 实验室高管的言行与价值观，会影响你对该公司旗下 AI 产品和开源模型安全可信度的判断吗？你认为科技巨头在 AI 治理上最缺的是内部文化约束还是外部独立监管？'
      || char(10) || char(10)
      || '#Meta #人工智能 #AI治理 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- BBC: https://www.bbc.co.uk/news/articles/c6877pgrel7jo',
    'https://ichef.bbci.co.uk/ace/branded_news/1200/cpsprodpb/9963/live/629e6a60-045f-11f2-bf77-69cfcc2b6d8b.jpg',
    '[{"url":"https://ichef.bbci.co.uk/ace/branded_news/1200/cpsprodpb/9963/live/629e6a60-045f-11f2-bf77-69cfcc2b6d8b.jpg","alt":"Meta AI 负责人亚历山大·王就泄露不当言论录音公开致歉报道配图"}]',
    '["Meta","人工智能","AI治理","行业观察"]',
    'zh',
    0,
    0,
    '2027-01-02T18:19:00.000Z',
    '2027-01-02T18:19:00.000Z'
  ),
  (
    'trend_20270102_1800_marvel_confirms_mcu_output_after_secret_wars',
    'official_trends',
    '漫威官宣《秘密战争》后的 MCU 内容产能规划：院线与流媒体全面校准回归精品节奏'
      || char(10) || char(10)
      || '据 SlashFilm 报道，伴随着美区“mcu slate after secret wars”搜索热度飙升，漫威影业正式确认了《复仇者联盟：秘密战争（Avengers: Secret Wars）》之后的漫威电影宇宙（MCU）院线电影与流媒体剧集产能策略，明确将从过往的激进扩张转向更克制、重质量可控的长期发行节奏。'
      || char(10) || char(10)
      || '深度观察：回顾过去数年流媒体军备竞赛，漫威一度为了填满 Disney+ 的会员留存日历，被迫在院线与剧集两端同步高强度铺量，结果导致特效制作管线严重超载、剧本未打磨成熟便匆忙开机，更让普通观众产生了沉重的“看电影先要补五部剧”的入场疲劳。此次借《秘密战争》这一大型宇宙重启节点彻底校准产能上限，本质上是好莱坞顶级 IP 工业向“稀缺性与口碑复利”的理性回归——通过严格控制每年院线与剧集数量、解绑强关联观影门槛、把预算与宣发资源重新集中到真正具备事件级号召力的核心项目上，才能修复品牌溢价并重新把观众拉回电影院。'
      || char(10) || char(10)
      || '讨论引导：对于漫威等超大型影视宇宙 IP，你觉得《秘密战争》之后最应该坚持每年少而精的院线大片节奏，还是继续通过大量流媒体衍生剧来扩充世界观？'
      || char(10) || char(10)
      || '#影视工业 #内容生态 #流媒体 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- SlashFilm: https://www.slashfilm.com/2359218/marvel-plans-mcu-output-avengers-secret-wars/',
    'https://www.slashfilm.com/img/gallery/marvel-officially-confirms-its-plans-for-mcu-output-after-avengers-secret-wars/l-intro-1798563516.jpg',
    '[{"url":"https://www.slashfilm.com/img/gallery/marvel-officially-confirms-its-plans-for-mcu-output-after-avengers-secret-wars/l-intro-1798563516.jpg","alt":"漫威正式确认复仇者联盟秘密战争之后的 MCU 电影与流媒体产能计划配图"}]',
    '["影视工业","内容生态","流媒体","行业观察"]',
    'zh',
    0,
    0,
    '2027-01-02T18:20:00.000Z',
    '2027-01-02T18:20:00.000Z'
  );

-- 2. Sync post_tags strictly matching tags_json for all 20 posts (idempotent via INSERT OR IGNORE)
INSERT OR IGNORE INTO post_tags (post_id, tag, post_created_at)
SELECT DISTINCT
  p.id,
  je.value,
  p.created_at
FROM posts p
JOIN json_each(CASE WHEN json_valid(p.tags_json) THEN p.tags_json ELSE '[]' END) je
WHERE p.id IN (
  'trend_20270102_1800_amd_extends_socket_am4_support_2027_ddr5_prices',
  'trend_20270102_1800_nvidia_rtx_5090_16pin_power_connector_meltdown_tally',
  'trend_20270102_1800_southeast_asia_data_centers_50_percent_discount_ai_chips',
  'trend_20270102_1800_official_swift_mcp_sdk_1_0_protocol_conformance',
  'trend_20270102_1800_llm_evaluations_safety_at_scale_production_healthcare',
  'trend_20270102_1800_ios_27_d0wnp0ur_exploit_kit_session_cookies',
  'trend_20270102_1800_roblox_malicious_games_windows_rce_warning',
  'trend_20270102_1800_woolworths_cyberattack_647m_cost_australia',
  'trend_20270102_1800_tesla_q4_2026_record_511037_deliveries',
  'trend_20270102_1800_apple_iphone_air_2_spring_2027_launch_preview',
  'trend_20270102_1800_samsung_galaxy_z_fold_9_s_pen_foldables_2027',
  'trend_20270102_1800_samsung_android_laptop_one_ui_new_dex_leak',
  'trend_20270102_1800_google_play_storage_upgrades_app_deals_update',
  'trend_20270102_1800_ladybird_indie_browser_alpha_windows_port',
  'trend_20270102_1800_manxos_digital_sovereignty_kubuntu_ai_linux',
  'trend_20270102_1800_ethereum_orb_devnet_2_post_quantum_stress_test',
  'trend_20270102_1800_ethereum_researcher_ai_assisted_ecc_cryptanalysis',
  'trend_20270102_1800_xbox_ceo_statement_ai_impact_on_gaming_2027',
  'trend_20270102_1800_meta_ai_boss_alexandr_wang_leaked_audio_apology',
  'trend_20270102_1800_marvel_confirms_mcu_output_after_secret_wars'
)
  AND je.type = 'text'
  AND trim(je.value) != '';

-- 3. Record 20 trend metadata rows into trend_topics (idempotent via INSERT OR IGNORE)
INSERT OR IGNORE INTO trend_topics (
  id,
  trend_key,
  geo,
  normalized_slug,
  raw_title,
  normalized_tag,
  approx_traffic,
  approx_traffic_num,
  relevance_score,
  news_items_json,
  source_attribution,
  status,
  post_id,
  first_seen_at,
  last_seen_at,
  updated_at
)
VALUES
  (
    'tt_20270102_1800_amd_extends_socket_am4_support_2027_ddr5_prices',
    '2027-01-02:US:amd-extends-socket-am4-support-2027-ddr5-prices',
    'US',
    'amd-extends-socket-am4-support-2027-ddr5-prices',
    'amd socket am4 support 2027 ddr5 prices',
    '半导体',
    '1000+',
    1000,
    96,
    '[{"title":"AMD plans to extend Socket AM4 support in 2027 and expand low-end lineup as DDR5 prices bite","url":"https://www.tomshardware.com/pc-components/cpus/amd-isnt-done-with-the-am4-socket-yet-chipmaker-plans-to-extend-support-in-2027-and-expand-low-end-lineup-as-ddr5-prices-bite","source":"Tom''s Hardware","snippet":"受 DDR5 内存价格居高不下影响，AMD 日本确认 2027 年延续 Socket AM4 支持并扩充入门处理器产线。"}]',
    'Tom''s Hardware',
    'published',
    'trend_20270102_1800_amd_extends_socket_am4_support_2027_ddr5_prices',
    '2027-01-02T18:01:00.000Z',
    '2027-01-02T18:01:00.000Z',
    '2027-01-02T18:01:00.000Z'
  ),
  (
    'tt_20270102_1800_nvidia_rtx_5090_16pin_power_connector_meltdown_tally',
    '2027-01-02:US:nvidia-rtx-5090-16pin-power-connector-meltdown-tally',
    'US',
    'nvidia-rtx-5090-16pin-power-connector-meltdown-tally',
    'nvidia rtx 5090 16-pin meltdown tally',
    '英伟达',
    '1000+',
    1000,
    97,
    '[{"title":"Nvidia RTX 5090 leads 2026 16-pin power connector meltdown tally with 144 of nearly 300 cases","url":"https://www.tomshardware.com/pc-components/gpus/nvidias-rtx-5090-leads-2026s-16-pin-meltdown-tally-with-144-of-nearly-300-reported-cases-most-listed-no-warning-signs-before-things-got-heated","source":"Tom''s Hardware","snippet":"Uniko''s Hardware 统计显示 RTX 5090 在 2026 年近 300 例 16-pin 接口烧毁事故中占 144 例，且多数事前无明显预警。"}]',
    'Tom''s Hardware',
    'published',
    'trend_20270102_1800_nvidia_rtx_5090_16pin_power_connector_meltdown_tally',
    '2027-01-02T18:02:00.000Z',
    '2027-01-02T18:02:00.000Z',
    '2027-01-02T18:02:00.000Z'
  ),
  (
    'tt_20270102_1800_southeast_asia_data_centers_50_percent_discount_ai_chips',
    '2027-01-02:US:southeast-asia-data-centers-50-percent-discount-ai-chips',
    'US',
    'southeast-asia-data-centers-50-percent-discount-ai-chips',
    'southeast asia data centers discount ai chips',
    '芯片管制',
    '1000+',
    1000,
    97,
    '[{"title":"Southeast Asian data centers reportedly sold at up to 50% discount amid AI chip export uncertainty","url":"https://www.tomshardware.com/tech-industry/data-centers/southeast-asian-data-centers-being-sold-at-up-to-50-percent-discount-due-to-uncertainty-of-ai-chip-supply-analyst-claims-unusually-large-sell-off-of-nvidia-gpus-including-b300-class-chips","source":"Tom''s Hardware","snippet":"受 AI 芯片供应与出口管制不确定性冲击，东南亚部分数据中心传出最高五折出售并伴随大规模英伟达 GPU 抛售。"}]',
    'Tom''s Hardware',
    'published',
    'trend_20270102_1800_southeast_asia_data_centers_50_percent_discount_ai_chips',
    '2027-01-02T18:03:00.000Z',
    '2027-01-02T18:03:00.000Z',
    '2027-01-02T18:03:00.000Z'
  ),
  (
    'tt_20270102_1800_official_swift_mcp_sdk_1_0_protocol_conformance',
    '2027-01-02:US:official-swift-mcp-sdk-1-0-protocol-conformance',
    'US',
    'official-swift-mcp-sdk-1-0-protocol-conformance',
    'official swift mcp sdk 1.0',
    'AIAgent',
    '1000+',
    1000,
    96,
    '[{"title":"Official Swift SDK for Model Context Protocol reaches 1.0 with 100% protocol conformance","url":"https://www.infoq.com/news/2027/01/swift-mcp-sdk-stable/","source":"InfoQ","snippet":"官方 Swift MCP SDK 正式迈入 1.0 稳定版，实现 100% 协议兼容并同时覆盖苹果全平台与 Linux 服务端。"}]',
    'InfoQ',
    'published',
    'trend_20270102_1800_official_swift_mcp_sdk_1_0_protocol_conformance',
    '2027-01-02T18:04:00.000Z',
    '2027-01-02T18:04:00.000Z',
    '2027-01-02T18:04:00.000Z'
  ),
  (
    'tt_20270102_1800_llm_evaluations_safety_at_scale_production_healthcare',
    '2027-01-02:US:llm-evaluations-safety-at-scale-production-healthcare',
    'US',
    'llm-evaluations-safety-at-scale-production-healthcare',
    'llm evaluations safety production healthcare',
    'AI安全',
    '1000+',
    1000,
    96,
    '[{"title":"Building an eval-driven lifecycle for LLM safety at scale in production healthcare","url":"https://www.infoq.com/presentations/llm-evaluations-healthcare-production/","source":"InfoQ","snippet":"InfoQ 工程深度解析在医疗高风险生产环境中如何超越静态基准测试，搭建评测驱动的大模型安全全生命周期。"}]',
    'InfoQ',
    'published',
    'trend_20270102_1800_llm_evaluations_safety_at_scale_production_healthcare',
    '2027-01-02T18:05:00.000Z',
    '2027-01-02T18:05:00.000Z',
    '2027-01-02T18:05:00.000Z'
  ),
  (
    'tt_20270102_1800_ios_27_d0wnp0ur_exploit_kit_session_cookies',
    '2027-01-02:US:ios-27-d0wnp0ur-exploit-kit-session-cookies',
    'US',
    'ios-27-d0wnp0ur-exploit-kit-session-cookies',
    'ios 27 d0wnp0ur exploit kit',
    '网络安全',
    '1000+',
    1000,
    98,
    '[{"title":"New iOS 27 exploit kit d0wnp0ur targets iPhones via compromised sites to steal session cookies","url":"https://www.bleepingcomputer.com/news/security/new-ios-exploit-kit-d0wnp0ur-targets-iphones-to-steal-session-cookies/","source":"BleepingComputer","snippet":"针对 iOS 27 的新型挂马漏洞利用工具包 d0wnp0ur 现身野区，专门窃取受漏洞影响 iPhone 的会话 Cookie 实施账号接管。"}]',
    'BleepingComputer',
    'published',
    'trend_20270102_1800_ios_27_d0wnp0ur_exploit_kit_session_cookies',
    '2027-01-02T18:06:00.000Z',
    '2027-01-02T18:06:00.000Z',
    '2027-01-02T18:06:00.000Z'
  ),
  (
    'tt_20270102_1800_roblox_malicious_games_windows_rce_warning',
    '2027-01-02:US:roblox-malicious-games-windows-rce-warning',
    'US',
    'roblox-malicious-games-windows-rce-warning',
    'roblox malicious games windows rce',
    '网络安全',
    '1000+',
    1000,
    97,
    '[{"title":"Roblox warns of malicious games exploiting RCE vulnerabilities to hack players Windows PCs","url":"https://www.bleepingcomputer.com/news/security/roblox-warns-of-malicious-games-that-can-hack-players-windows-pcs/","source":"BleepingComputer","snippet":"Roblox 向玩家发布安全预警，称攻击者利用恶意游戏内的远程代码执行漏洞在玩家 Windows PC 上执行任意代码。"}]',
    'BleepingComputer',
    'published',
    'trend_20270102_1800_roblox_malicious_games_windows_rce_warning',
    '2027-01-02T18:07:00.000Z',
    '2027-01-02T18:07:00.000Z',
    '2027-01-02T18:07:00.000Z'
  ),
  (
    'tt_20270102_1800_woolworths_cyberattack_647m_cost_australia',
    '2027-01-02:GB:woolworths-cyberattack-647m-cost-australia',
    'GB',
    'woolworths-cyberattack-647m-cost-australia',
    'woolworths cyberattack 647m cost',
    '网络安全',
    '1000+',
    1000,
    96,
    '[{"title":"Australian supermarket giant Woolworths reveals major cyber-attack cost the company $647m","url":"https://www.bbc.co.uk/news/articles/cm933gg8dwl2o","source":"BBC","snippet":"澳大利亚连锁超市巨头 Woolworths 披露导致官网瘫痪的重大网络攻击已给公司造成高达 6.47 亿美元损失。"}]',
    'BBC',
    'published',
    'trend_20270102_1800_woolworths_cyberattack_647m_cost_australia',
    '2027-01-02T18:08:00.000Z',
    '2027-01-02T18:08:00.000Z',
    '2027-01-02T18:08:00.000Z'
  ),
  (
    'tt_20270102_1800_tesla_q4_2026_record_511037_deliveries',
    '2027-01-02:US:tesla-q4-2026-record-511037-deliveries',
    'US',
    'tesla-q4-2026-record-511037-deliveries',
    'tesla q4 2026 deliveries 511037',
    '特斯拉',
    '1000+',
    1000,
    97,
    '[{"title":"Tesla delivered a record 511,037 vehicles in Q4 2026, up 22% YoY","url":"https://electrek.co/2027/01/02/tesla-q4-2026-deliveries-511037-record/","source":"Electrek","snippet":"特斯拉 2026 年 Q4 全球交付 511,037 辆汽车，同比增长 22%，历史上首次实现单季交付突破 50 万辆。"}]',
    'Electrek',
    'published',
    'trend_20270102_1800_tesla_q4_2026_record_511037_deliveries',
    '2027-01-02T18:09:00.000Z',
    '2027-01-02T18:09:00.000Z',
    '2027-01-02T18:09:00.000Z'
  ),
  (
    'tt_20270102_1800_apple_iphone_air_2_spring_2027_launch_preview',
    '2027-01-02:US:apple-iphone-air-2-spring-2027-launch-preview',
    'US',
    'apple-iphone-air-2-spring-2027-launch-preview',
    'apple iphone air 2 spring 2027',
    '苹果',
    '1000+',
    1000,
    95,
    '[{"title":"Apple second-generation iPhone Air 2 set for spring 2027 launch with rumored dual-camera upgrade","url":"https://9to5mac.com/2027/01/02/iphone-air-2-has-a-lot-to-prove-heres-why/","source":"9to5Mac","snippet":"苹果第二代超薄机型 iPhone Air 2 预计今春发布并传闻升级双摄，将直面超薄形态实用性的市场大考。"}]',
    '9to5Mac',
    'published',
    'trend_20270102_1800_apple_iphone_air_2_spring_2027_launch_preview',
    '2027-01-02T18:10:00.000Z',
    '2027-01-02T18:10:00.000Z',
    '2027-01-02T18:10:00.000Z'
  ),
  (
    'tt_20270102_1800_samsung_galaxy_z_fold_9_s_pen_foldables_2027',
    '2027-01-02:US:samsung-galaxy-z-fold-9-s-pen-foldables-2027',
    'US',
    'samsung-galaxy-z-fold-9-s-pen-foldables-2027',
    'samsung galaxy z fold 9 s pen',
    '三星',
    '1000+',
    1000,
    95,
    '[{"title":"Samsung reportedly reviving S Pen support across Galaxy Z Fold 9 and 2027 foldables","url":"https://9to5google.com/2027/01/02/galaxy-z-fold-9-s-pen-production-report/","source":"9to5Google","snippet":"报道称三星计划在包括 Galaxy Z Fold 9 在内的 2027 年三款折叠屏机型上恢复 S Pen 支持以拉动年度出货。"}]',
    '9to5Google',
    'published',
    'trend_20270102_1800_samsung_galaxy_z_fold_9_s_pen_foldables_2027',
    '2027-01-02T18:11:00.000Z',
    '2027-01-02T18:11:00.000Z',
    '2027-01-02T18:11:00.000Z'
  ),
  (
    'tt_20270102_1800_samsung_android_laptop_one_ui_new_dex_leak',
    '2027-01-02:US:samsung-android-laptop-one-ui-new-dex-leak',
    'US',
    'samsung-android-laptop-one-ui-new-dex-leak',
    'samsung android laptop one ui dex',
    '三星',
    '1000+',
    1000,
    95,
    '[{"title":"Leaks reveal Samsung Android-based laptop with One UI and revamped DeX desktop interface","url":"https://9to5google.com/2027/01/02/samsung-leaks-show-android-based-laptop-with-one-ui-instead-of-googlebook-new-dex-gallery/","source":"9to5Google","snippet":"最新爆料显示三星正研发运行 One UI 与新版 DeX 桌面交互的 Android 笔记本电脑，作为 Googlebook 替代方案。"}]',
    '9to5Google',
    'published',
    'trend_20270102_1800_samsung_android_laptop_one_ui_new_dex_leak',
    '2027-01-02T18:12:00.000Z',
    '2027-01-02T18:12:00.000Z',
    '2027-01-02T18:12:00.000Z'
  ),
  (
    'tt_20270102_1800_google_play_storage_upgrades_app_deals_update',
    '2027-01-02:JP:google-play-storage-upgrades-app-deals-update',
    'JP',
    'google-play-storage-upgrades-app-deals-update',
    'google play',
    'Google',
    '2000+',
    2000,
    94,
    '[{"title":"Google latest Play Store update makes cloud storage upgrades and app deals easier to find","url":"https://www.androidcentral.com/apps-software/google-pay/googles-latest-play-update-makes-storage-upgrades-and-app-deals-easier-to-find","source":"Android Central","snippet":"Google Play 商店推送界面改版，将云存储空间升级与应用限时折扣入口前置到更直观的浏览层级。"}]',
    'Android Central',
    'published',
    'trend_20270102_1800_google_play_storage_upgrades_app_deals_update',
    '2027-01-02T18:13:00.000Z',
    '2027-01-02T18:13:00.000Z',
    '2027-01-02T18:13:00.000Z'
  ),
  (
    'tt_20270102_1800_ladybird_indie_browser_alpha_windows_port',
    '2027-01-02:GB:ladybird-indie-browser-alpha-windows-port',
    'GB',
    'ladybird-indie-browser-alpha-windows-port',
    'ladybird browser alpha windows',
    '开源生态',
    '1000+',
    1000,
    96,
    '[{"title":"Independent open-source browser Ladybird hits alpha status and expands to Windows","url":"https://www.theregister.com/software/2026/12/31/ladybird-browser-flies-onto-windows/5318719","source":"The Register","snippet":"独立开源浏览器 Ladybird 达到 Alpha 阶段并正式拓展至 Windows 平台，提供 Chromium 与 WebKit 之外的纯自研内核选择。"}]',
    'The Register',
    'published',
    'trend_20270102_1800_ladybird_indie_browser_alpha_windows_port',
    '2027-01-02T18:14:00.000Z',
    '2027-01-02T18:14:00.000Z',
    '2027-01-02T18:14:00.000Z'
  ),
  (
    'tt_20270102_1800_manxos_digital_sovereignty_kubuntu_ai_linux',
    '2027-01-02:GB:manxos-digital-sovereignty-kubuntu-ai-linux',
    'GB',
    'manxos-digital-sovereignty-kubuntu-ai-linux',
    'manxos kubuntu ai linux',
    'Linux',
    '1000+',
    1000,
    94,
    '[{"title":"ManxOS launches as a digital sovereignty-focused Kubuntu remix with integrated local AI tooling","url":"https://www.theregister.com/os-platforms/2026/12/31/manxos-steps-onto-the-stage-to-honor-the-isle-of-man/5318738","source":"The Register","snippet":"面向马恩岛定制的 Kubuntu 衍生发行版 ManxOS 发布，主打数字主权并原生集成本地 AI 工具链。"}]',
    'The Register',
    'published',
    'trend_20270102_1800_manxos_digital_sovereignty_kubuntu_ai_linux',
    '2027-01-02T18:15:00.000Z',
    '2027-01-02T18:15:00.000Z',
    '2027-01-02T18:15:00.000Z'
  ),
  (
    'tt_20270102_1800_ethereum_orb_devnet_2_post_quantum_stress_test',
    '2027-01-02:JP:ethereum-orb-devnet-2-post-quantum-stress-test',
    'JP',
    'ethereum-orb-devnet-2-post-quantum-stress-test',
    'ethereum orb-devnet-2 post quantum',
    '后量子密码',
    '1000+',
    1000,
    96,
    '[{"title":"Ethereum launches orb-devnet-2 testnet to stress-test H1 2027 post-quantum consensus upgrades","url":"https://coinpost.jp/?p=754076","source":"CoinPost","snippet":"以太坊启动 orb-devnet-2 测试网，以四倍证明负载与 2 秒提案延迟压测 2027 上半年抗量子共识升级。"}]',
    'CoinPost',
    'published',
    'trend_20270102_1800_ethereum_orb_devnet_2_post_quantum_stress_test',
    '2027-01-02T18:16:00.000Z',
    '2027-01-02T18:16:00.000Z',
    '2027-01-02T18:16:00.000Z'
  ),
  (
    'tt_20270102_1800_ethereum_researcher_ai_assisted_ecc_cryptanalysis',
    '2027-01-02:JP:ethereum-researcher-ai-assisted-ecc-cryptanalysis',
    'JP',
    'ethereum-researcher-ai-assisted-ecc-cryptanalysis',
    'ethereum researcher ai ecc cryptanalysis',
    '密码学',
    '1000+',
    1000,
    96,
    '[{"title":"Ethereum Foundation researcher estimates AI-assisted cryptanalysis could break ECC instances with less compute","url":"https://coinpost.jp/?p=754075","source":"CoinPost","snippet":"以太坊基金会研究员评估称，AI 辅助密码分析有望以低于现有最优方法的算力攻破部分特定椭圆曲线加密实例。"}]',
    'CoinPost',
    'published',
    'trend_20270102_1800_ethereum_researcher_ai_assisted_ecc_cryptanalysis',
    '2027-01-02T18:17:00.000Z',
    '2027-01-02T18:17:00.000Z',
    '2027-01-02T18:17:00.000Z'
  ),
  (
    'tt_20270102_1800_xbox_ceo_statement_ai_impact_on_gaming_2027',
    '2027-01-02:US:xbox-ceo-statement-ai-impact-on-gaming-2027',
    'US',
    'xbox-ceo-statement-ai-impact-on-gaming-2027',
    'xbox ceo ai gaming 2027',
    'Xbox',
    '1000+',
    1000,
    95,
    '[{"title":"Xbox CEO Asha Sharma issues New Year statement on how AI will reshape gaming in 2027","url":"https://www.purexbox.com/news/2027/01/xbox-ceo-issues-statement-about-how-gaming-will-be-affected-by-ai-in-2027","source":"Pure Xbox","snippet":"Xbox CEO 阿莎·夏尔马发表 2027 新年声明，系统阐述 AI 工具与工作流将如何重塑游戏研发与玩家体验。"}]',
    'Pure Xbox',
    'published',
    'trend_20270102_1800_xbox_ceo_statement_ai_impact_on_gaming_2027',
    '2027-01-02T18:18:00.000Z',
    '2027-01-02T18:18:00.000Z',
    '2027-01-02T18:18:00.000Z'
  ),
  (
    'tt_20270102_1800_meta_ai_boss_alexandr_wang_leaked_audio_apology',
    '2027-01-02:GB:meta-ai-boss-alexandr-wang-leaked-audio-apology',
    'GB',
    'meta-ai-boss-alexandr-wang-leaked-audio-apology',
    'meta ai alexandr wang apology',
    'Meta',
    '1000+',
    1000,
    95,
    '[{"title":"Meta AI chief Alexandr Wang apologises after leaked audio sparks leadership culture debate","url":"https://www.bbc.co.uk/news/articles/c6877pgrel7jo","source":"BBC","snippet":"Meta AI 负责人亚历山大·王就私下不当言论泄露录音公开致歉，引发科技界对 AI 领导层文化与治理的反思。"}]',
    'BBC',
    'published',
    'trend_20270102_1800_meta_ai_boss_alexandr_wang_leaked_audio_apology',
    '2027-01-02T18:19:00.000Z',
    '2027-01-02T18:19:00.000Z',
    '2027-01-02T18:19:00.000Z'
  ),
  (
    'tt_20270102_1800_marvel_confirms_mcu_output_after_secret_wars',
    '2027-01-02:US:marvel-confirms-mcu-output-after-secret-wars',
    'US',
    'marvel-confirms-mcu-output-after-secret-wars',
    'mcu slate after secret wars',
    '影视工业',
    '2000+',
    2000,
    94,
    '[{"title":"Marvel officially confirms its recalibrated MCU film and streaming output after Avengers: Secret Wars","url":"https://www.slashfilm.com/2359218/marvel-plans-mcu-output-avengers-secret-wars/","source":"SlashFilm","snippet":"漫威正式确认《复仇者联盟：秘密战争》后的 MCU 电影与流媒体产能规划，回归更克制的精品发行节奏。"}]',
    'SlashFilm',
    'published',
    'trend_20270102_1800_marvel_confirms_mcu_output_after_secret_wars',
    '2027-01-02T18:20:00.000Z',
    '2027-01-02T18:20:00.000Z',
    '2027-01-02T18:20:00.000Z'
  );

-- 4. Idempotent rebuild of topic_stats from post_tags, public posts, active users, and post_metrics
-- Follows the canonical 0059_reconcile_public_topic_stats.sql aggregation formula
DELETE FROM topic_stats;

INSERT INTO topic_stats (tag, posts_count, heat_score, updated_at)
SELECT
  pt.tag,
  COUNT(DISTINCT pt.post_id) AS posts_count,
  SUM(
    10
    + COALESCE(p.likes_count, 0) * 3
    + COALESCE(p.comments_count, 0) * 4
    + COALESCE(pm.views_count, 0)
    + COALESCE(pm.bookmarks_count, 0) * 3
    + COALESCE(pm.shares_count, 0) * 3
    + COALESCE(pm.reposts_count, 0) * 4
    + COALESCE(pm.quotes_count, 0) * 5
  ) AS heat_score,
  MAX(COALESCE(pm.updated_at, p.updated_at, p.created_at)) AS updated_at
FROM post_tags pt
JOIN posts p ON p.id = pt.post_id
JOIN users u ON u.id = p.author_id
LEFT JOIN post_metrics pm ON pm.post_id = p.id
WHERE p.visibility = 'public'
  AND u.status = 'active'
  AND TRIM(pt.tag) != ''
GROUP BY pt.tag;

-- 5. Idempotent recalculation of users.posts_count for official_trends
UPDATE users
SET posts_count = COALESCE((
  SELECT COUNT(*)
  FROM posts p
  WHERE p.author_id = users.id
), 0)
WHERE id = 'official_trends';
