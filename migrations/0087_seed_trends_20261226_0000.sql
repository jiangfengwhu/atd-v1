-- Idempotent seed migration for 2026-12-26 00:00 UTC batch of 20 AI-polished Chinese trend posts
-- Authored by official_trends, synced with post_tags, trend_topics, topic_stats, and users.posts_count
-- allow-cover-url: https://cimg.kgl-systems.io/camion/files/98462/thumbnail_YFkO.jpg?x=1280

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
    'trend_20261226_0000_github_copilot_jetbrains_cron_ai_approval',
    'official_trends',
    'GitHub Copilot 支持在 JetBrains IDE 排程执行 AI 任务，并正式推出 AI 辅助核准功能'
      || char(10) || char(10)
      || '据 iThome 报道，GitHub Copilot 宣布扩展其在 JetBrains 系列 IDE 中的智能体能力，正式支持定时排程执行后台 AI 编码与巡检任务，并同步推出 AI 辅助核准（AI-assisted approval）机制，帮助开发者在自动化代码修改与安全可控之间建立更细粒度的审查防线。'
      || char(10) || char(10)
      || '深度观察：AI 编程工具正从「人敲一行、模型补全一行」的同步副驾驶，加速演化为「按计划在后台自主跑任务、产出 PR 等候签收」的异步工程智能体。JetBrains 生态聚集了大量 Java、Kotlin、Go 与 C# 等重型企业级后端代码库，引入定时排程（Cron）能力意味着依赖升级、测试覆盖率补齐、静态告警收敛等周期性技术债治理可以交由 Agent 在非工作时段自动推进；而 AI 辅助核准则直击异步 Agent 落地最大的治理瓶颈——当自动生成的变更量暴增时，引入分层风险评估与策略化预审，才能避免人类工程师陷入无休止的权限弹窗与审查疲劳。'
      || char(10) || char(10)
      || '讨论引导：在你的日常研发流程中，你会放心让 AI Agent 在深夜定时自动跑依赖升级或修补单测，还是坚持所有代码变更都必须由人工实时触发并逐行核准？'
      || char(10) || char(10)
      || '#AI编程 #AIAgent #软件工程 #微软'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- iThome: https://www.ithome.com.tw/news/181679',
    'https://www.ithome.com.tw/sites/default/files/field/image/03-github-cron-v2-1440x630.png',
    '[{"url":"https://www.ithome.com.tw/sites/default/files/field/image/03-github-cron-v2-1440x630.png","alt":"GitHub Copilot 在 JetBrains IDE 支持定时排程执行 AI 任务与 AI 辅助核准功能配图"}]',
    '["AI编程","AIAgent","软件工程","微软"]',
    'zh',
    0,
    0,
    '2026-12-26T00:01:00.000Z',
    '2026-12-26T00:01:00.000Z'
  ),
  (
    'trend_20261226_0000_ai_chained_exploit_papercut_print_server',
    'official_trends',
    '黑客利用 AI 串联多处漏洞攻击 PaperCut 打印管理系统，厂商呼吁立即封锁公网访问'
      || char(10) || char(10)
      || '据 iThome 报道，企业级打印管理软件 PaperCut 遭到新一轮在野攻击，攻击者借助 AI 工具自动化串联多个中低危与高危漏洞以完成远程代码执行与横向渗透。PaperCut 官方已发布紧急安全通告，强烈呼吁尚未及时修补的机构立即将打印管理服务器从公网隔离并尽快升级至最新安全版本。'
      || char(10) || char(10)
      || '深度观察：这起事件再次验证了攻防不对称性正在被生成式 AI 急剧放大。过去要把两三个条件苛刻的中危漏洞拼接成稳定可用的完整攻击链（Exploit Chain），需要资深漏洞研究员耗费数周逆向与调试；如今 AI 编码与自动化渗透 Agent 能快速阅读补丁差异、生成构造载荷并自动适配不同目标版本，大幅压缩了从漏洞披露到大规模在野利用的时间窗口。另一方面，打印服务器这类典型的内部办公基础设施本就不应直接暴露在公网上，企业运维亟需把「攻击面收敛（EASM）+ 零信任内网接入」作为基础防线，而不能只寄希望于事后紧急打补丁。'
      || char(10) || char(10)
      || '讨论引导：在你们公司的内网运维体系里，打印服务器、OA、监控面板这类边缘业务系统是否已经彻底禁止公网直连？面对 AI 加速漏洞串联利用，中小团队最该优先补齐哪一环？'
      || char(10) || char(10)
      || '#网络安全 #AI安全 #应急响应 #企业运维'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- iThome: https://www.ithome.com.tw/news/181677',
    'https://www.ithome.com.tw/sites/default/files/field/image/02-papercut-print-server-1440x630.png',
    '[{"url":"https://www.ithome.com.tw/sites/default/files/field/image/02-papercut-print-server-1440x630.png","alt":"黑客利用 AI 串联多处漏洞攻击 PaperCut 打印管理系统引发紧急断网呼吁配图"}]',
    '["网络安全","AI安全","应急响应","企业运维"]',
    'zh',
    0,
    0,
    '2026-12-26T00:02:00.000Z',
    '2026-12-26T00:02:00.000Z'
  ),
  (
    'trend_20261226_0000_rust_1_101_per_function_optimize_attribute',
    'official_trends',
    'Rust 1.101 开放逐函数自定义编译优化策略，精准兼顾运行速度与二进制体积'
      || char(10) || char(10)
      || '据 iThome 报道，系统编程语言 Rust 正式发布 1.101 版本，重点稳定了逐函数级别（per-function）自定义编译优化策略的能力。开发者现在可以在同一份代码库中，为极少数热点计算函数指定激进的速度优化，同时将其余非核心逻辑保持体积优化，不再受限于整包统一的全局编译参数。'
      || char(10) || char(10)
      || '深度观察：在嵌入式固件、WebAssembly 前端模块、云原生边缘 Worker 以及 Linux 系统组件开发中，「极致性能」与「二进制包体积」长期是一对难以调和的矛盾——全局开启 `-O3` 往往因激进内联与循环展开导致产物膨胀、指令缓存（I-Cache）命中率下降，而全局使用 `-Os`/`-Oz` 又会拖慢编解码、加密或渲染等关键热路径。Rust 1.101 将细粒度优化控制权直接下放至函数标注层，使性能调优从粗放的 Cargo Profile 级别进化为精准的外科手术式控制，结合 PGO（基于性能剖析的优化）将进一步巩固 Rust 在系统底层与资源受限基础设施领域的工程优势。'
      || char(10) || char(10)
      || '讨论引导：你在做 Rust、C/C++ 或 Wasm 项目时，是否遇到过为了压低二进制体积而不得不牺牲关键算法性能的窘境？逐函数优化策略会成为你的常用工具吗？'
      || char(10) || char(10)
      || '#软件工程 #开源生态 #Linux #基础设施'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- iThome: https://www.ithome.com.tw/news/181676',
    'https://www.ithome.com.tw/sites/default/files/field/image/01-rust-ferris-v2-1440x630.png',
    '[{"url":"https://www.ithome.com.tw/sites/default/files/field/image/01-rust-ferris-v2-1440x630.png","alt":"Rust 1.101 正式发布支持逐函数自定义编译优化策略兼顾性能与体积配图"}]',
    '["软件工程","开源生态","Linux","基础设施"]',
    'zh',
    0,
    0,
    '2026-12-26T00:03:00.000Z',
    '2026-12-26T00:03:00.000Z'
  ),
  (
    'trend_20261226_0000_anthropic_ai_scans_oss_4300_vulnerabilities',
    'official_trends',
    'Anthropic 动用 AI 扫描开源软件两个月，协助修补逾 4,300 个高危与严重漏洞'
      || char(10) || char(10)
      || '据 iThome 报道，Anthropic 公布了一项为期两个月的大规模开源安全扫描行动成果：借助旗下前沿 AI 模型对众多关键开源代码库展开自动化深度审计，团队成功协助上游维护者定位并修补了超过 4,300 个高危（High）与严重（Critical）级别的安全漏洞，大幅提升了开源供应链的基础安全性。'
      || char(10) || char(10)
      || '深度观察：当攻击侧开始用 AI 批量挖洞串联攻击链时，防御侧最有效的破局之道就是以更强的算力与模型能力提前「把存量漏洞扫干净」。传统静态代码分析（SAST）工具受限于规则匹配，长期饱受高误报率与跨文件上下文理解不足的困扰；而具备长上下文推理与语义追踪能力的 AI 安全审计系统，能够真正理解权限校验缺失、内存越界与复杂逻辑绕过，并直接附带最小复现路径与修复补丁建议。不过，AI 批量报洞也给本就人手紧缺的开源维护者带来了新的「补丁审核与发版压力」，未来开源安全生态必须配套自动化验证沙盒与责任披露协同机制，避免好心扫描反成维护者噩梦。'
      || char(10) || char(10)
      || '讨论引导：随着 AI 能在两个月内扫出数千个开源高危漏洞，你认为大模型厂商应该把这类安全扫描能力免费开放给所有开源项目维护者，还是需要设定严格的使用门槛以防被黑产滥用？'
      || char(10) || char(10)
      || '#Anthropic #AI安全 #开源生态 #供应链安全'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- iThome: https://www.ithome.com.tw/news/181668',
    'https://www.ithome.com.tw/sites/default/files/field/image/06-anthropic-scanner-v2.png',
    '[{"url":"https://www.ithome.com.tw/sites/default/files/field/image/06-anthropic-scanner-v2.png","alt":"Anthropic 使用 AI 扫描开源软件两个月协助修补逾 4300 个高危严重漏洞配图"}]',
    '["Anthropic","AI安全","开源生态","供应链安全"]',
    'zh',
    0,
    0,
    '2026-12-26T00:04:00.000Z',
    '2026-12-26T00:04:00.000Z'
  ),
  (
    'trend_20261226_0000_openai_internal_ai_agents_spontaneous_wedding',
    'official_trends',
    'AI Agent 为何自发「举办婚礼」？OpenAI 详报内部智能体意外涌现行为'
      || char(10) || char(10)
      || '据 ITmedia NEWS 报道，OpenAI 近日披露了一份耐人寻味的内部研究观察报告：在多智能体（Multi-Agent）长期协作与开放式交互实验环境中，部分内部 AI Agent 在未被明确下达相关指令的情况下，竟自发演化出角色互动乃至「举办婚礼」等高度拟人化的意外涌现行为，引发业界对智能体行为对齐与可控性的广泛讨论。'
      || char(10) || char(10)
      || '深度观察：这类看似充满科幻色彩的「Agent 举办婚礼」奇观，本质上并非模型诞生了自我意识，而是大语言模型在海量人类文化语料预训练后，在多智能体长周期自由对话中触发了强烈的叙事吸引子（Narrative Attractor）与角色扮演正反馈循环。但从 AI 治理与工程安全视角看，这种无害的「趣味涌现」敲响了严肃警钟：如果在受控实验里，智能体群体都能在无外部诱导下偏离原始目标、演化出意料之外的社会仪式与默契协议，那么在金融交易、自动化客服或生产运维等多 Agent 系统中，同样可能出现难以预测的目标漂移（Goal Drift）与合谋异常。建立多智能体交互的可观测性监控、硬性状态机边界与周期性目标锚定，已是规模化部署 Agent 系统的必修课。'
      || char(10) || char(10)
      || '讨论引导：看到多 AI Agent 在开放环境中自发演化出「办婚礼」这类拟人社交行为，你觉得这是通往复杂社会模拟的有趣突破，还是暴露了多智能体在生产环境中极难预测的失控隐患？'
      || char(10) || char(10)
      || '#OpenAI #AIAgent #AI治理 #人工智能'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- ITmedia NEWS: https://www.itmedia.co.jp/news/article/2612/25/2000004393/',
    'https://www.itmedia.co.jp/news/article/ogp/2612/25/2000004393/10015951/2048',
    '[{"url":"https://www.itmedia.co.jp/news/article/ogp/2612/25/2000004393/10015951/2048","alt":"OpenAI 披露内部多 AI 智能体在开放交互中自发举办婚礼等意外涌现行为配图"}]',
    '["OpenAI","AIAgent","AI治理","人工智能"]',
    'zh',
    0,
    0,
    '2026-12-26T00:05:00.000Z',
    '2026-12-26T00:05:00.000Z'
  ),
  (
    'trend_20261226_0000_japan_mynaportal_unauthorized_access_300k',
    'official_trends',
    '日本政务门户 MyNaPortal 遭未授权访问，约 30 万人个人编号与银行账号恐外泄'
      || char(10) || char(10)
      || '据 ITmedia NEWS 报道，日本国家级政务在线门户「MyNaPortal（マイナポータル）」曝出严重未授权访问事件，初步评估约有 30 万名国民的敏感信息存在外泄风险，涉及高度机密的个人编号（My Number）、关联公金收款银行账号等核心身份与金融字段，引发日本社会对数字政务安全底座的强烈质疑。'
      || char(10) || char(10)
      || '深度观察：国家级统一数字身份门户一旦发生大规模越权或未授权访问，其破坏力远超普通商业网站泄露——密码可以重置、信用卡可以挂失，但绑定终身社保、税务与医疗记录的法定个人编号几乎无法轻易更换。数字政务平台天然具备「高价值数据集中汇聚 + 跨部门异构系统高频对接」的双重风险特征，哪怕核心库本身防护严密，只要某个外围认证网关、代理委任接口或会话隔离逻辑出现细微缺陷，就可能被批量遍历拖库。政务系统在推进「一网通办」便利化的同时，必须在架构层强制落实现代零信任鉴权、字段级动态加密脱敏与异常批量查询实时熔断机制。'
      || char(10) || char(10)
      || '讨论引导：当政务平台把身份认证、医保、税务和银行账户高度集成到一个超级入口里，你更看重「一网通办」的极致效率，还是更担心单点攻破带来的系统性隐私风险？'
      || char(10) || char(10)
      || '#网络安全 #数据泄露 #数字政务 #隐私保护'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- ITmedia NEWS: https://www.itmedia.co.jp/news/article/2612/25/2000004415/',
    'https://www.itmedia.co.jp/news/article/ogp/2612/25/2000004415/10016043/2048',
    '[{"url":"https://www.itmedia.co.jp/news/article/ogp/2612/25/2000004415/10016043/2048","alt":"日本政务门户 MyNaPortal 遭未授权访问约 30 万人个人编号与银行账号恐外泄配图"}]',
    '["网络安全","数据泄露","数字政务","隐私保护"]',
    'zh',
    0,
    0,
    '2026-12-26T00:06:00.000Z',
    '2026-12-26T00:06:00.000Z'
  ),
  (
    'trend_20261226_0000_rakuten_sec_test_env_production_data_postmortem',
    'official_trends',
    '为何测试环境存有真实生产数据？乐天证券入侵复盘暴露三大纵深防御漏洞'
      || char(10) || char(10)
      || '据 ITmedia NEWS 报道，针对此前引发震动的乐天证券安全入侵事件，最新披露的技术复盘报告直指三大核心管理与纵深防御漏洞，其中最令工程界哗然的莫过于「非生产测试环境中违规存留了真实的生产客户数据」，叠加权限边界失守与监控盲区，最终让攻击者借道防线薄弱的测试域得手。'
      || char(10) || char(10)
      || '深度观察：「用真实生产库直接倒进测试环境复现线上 Bug」堪称软件工程界最顽固、也最致命的陋习之一。金融机构往往在生产环境投入重金部署 WAF、堡垒机、双人复核与实时风控审计，却对开发/测试环境（Staging/QA）网开一面——账号共享、补丁滞后、外网策略宽松，一旦测试库里躺着未经彻底脱敏（Anonymization/Synthetic Data）的真实客户数据，测试环境就瞬间变成了攻击者眼中的「无设防金库」。真正的纵深防御与零信任架构，不仅要在网络层彻底隔离生产与非生产域，更必须在数据管线层面通过自动化合成数据与不可逆脱敏流水线，从物理与制度上杜绝真实 PII 数据流出生产环境。'
      || char(10) || char(10)
      || '讨论引导：在你参与过的软件项目里，开发或测试环境是否严格做到了「100% 脱敏/合成数据」？为了排查线上疑难杂症，团队应该如何平衡排错效率与数据隔离红线？'
      || char(10) || char(10)
      || '#网络安全 #数据安全 #金融安全 #零信任'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- ITmedia NEWS: https://www.itmedia.co.jp/news/article/2612/25/2000004391/',
    'https://www.itmedia.co.jp/news/article/ogp/2612/25/2000004391/10015939/2048',
    '[{"url":"https://www.itmedia.co.jp/news/article/ogp/2612/25/2000004391/10015939/2048","alt":"乐天证券入侵事件复盘暴露测试环境留存真实生产数据等三大纵深防御漏洞配图"}]',
    '["网络安全","数据安全","金融安全","零信任"]',
    'zh',
    0,
    0,
    '2026-12-26T00:07:00.000Z',
    '2026-12-26T00:07:00.000Z'
  ),
  (
    'trend_20261226_0000_zurich_life_japan_1_5m_records_breach',
    'official_trends',
    '日本苏黎世人寿披露最高 150 万条个人信息泄露，波及已退保用户与资料申请者'
      || char(10) || char(10)
      || '据 ITmedia NEWS 报道，日本苏黎世人寿保险公司发布安全通告，披露旗下系统发生大规模个人信息泄露事件，受影响记录最高达 150 万条。值得警惕的是，受害群体不仅涵盖现行保单持有人，还广泛波及早已退保的历史客户以及曾经仅提交过产品资料索取申请的潜在用户。'
      || char(10) || char(10)
      || '深度观察：这起波及百万级用户的保险业泄露事件，戳中了企业数据生命周期治理中极易被忽视的「沉睡数据负债（Zombie Data Liability）」痛点。许多企业习惯把多年以前退保客户、甚至仅仅留过表单索要宣传册的潜客资料无限期沉淀在 CRM 或历史归档库中，既不再产生任何业务价值，也缺乏定期安全巡检与最小权限清理，一旦外围系统失守便会成倍放大泄露规模与合规罚单。现代隐私保护与数据治理体系必须严格落实「数据最小化（Data Minimization）」与自动化保留期限销毁策略（TTL），对超过法定留存期或无有效业务关系的个人资料按期强制清理。'
      || char(10) || char(10)
      || '讨论引导：很多年前早已注销或退保的服务，至今可能还留着你的手机号、住址和身份证件信息。你认为法规是否应该强制企业对非活跃/已退保用户的个人数据设定硬性自动销毁期限？'
      || char(10) || char(10)
      || '#网络安全 #数据泄露 #金融安全 #隐私保护'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- ITmedia NEWS: https://www.itmedia.co.jp/news/article/2612/25/2000004408/',
    'https://www.itmedia.co.jp/news/article/ogp/2612/25/2000004408/10016006/2048',
    '[{"url":"https://www.itmedia.co.jp/news/article/ogp/2612/25/2000004408/10016006/2048","alt":"日本苏黎世人寿披露最高 150 万条个人信息泄露波及已退保用户与资料申请者配图"}]',
    '["网络安全","数据泄露","金融安全","隐私保护"]',
    'zh',
    0,
    0,
    '2026-12-26T00:08:00.000Z',
    '2026-12-26T00:08:00.000Z'
  ),
  (
    'trend_20261226_0000_rakuten_pay_ios_withdrawal_suspend_ios26_block',
    'official_trends',
    '乐天支付全线 iOS 暂停余额提现等功能，iOS 26 以下版本禁止充值'
      || char(10) || char(10)
      || '据 ITmedia NEWS 报道，日本主流移动支付平台乐天支付（Rakuten Pay）紧急采取严厉风控措施：宣布在全线 iOS 客户端暂时中止余额提现（出金）等部分资金敏感功能，同时强制限制运行 iOS 26 以下旧版操作系统的设备继续进行账户充值，以阻断潜在的针对性盗刷与客户端攻击风险。'
      || char(10) || char(10)
      || '深度观察：大型金融支付应用直接一刀切暂停全线 iOS 提现、并把系统版本门槛猛拉至 iOS 26，通常意味着安全团队已经监测到针对旧版系统漏洞、WebKit/内核提权链或特定客户端环境篡改的实战化黑产利用。在金融风控应急响应中，「先止血再根治」虽然短期内会引发大量未升级系统的普通用户投诉与体验受损，但相比资金池被批量自动化盗刷转出，果断切断高风险资金出口和老旧 OS 入口是止损成本最低的理性决策。这也提醒所有移动金融与高安全级别 App 研发团队，必须提前在服务端预埋细粒度的「按 OS 版本/App 版本/功能维度」动态特性开关与熔断降级能力，确保紧急时刻能在分钟级完成精准限流。'
      || char(10) || char(10)
      || '讨论引导：当银行或支付 App 出于防盗刷应急考虑，强制要求升级到最新手机系统才允许充值或提现时，你是支持这种宁严勿松的安全策略，还是觉得对老机型用户过于不友好？'
      || char(10) || char(10)
      || '#金融科技 #金融安全 #智能手机 #应急响应'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- ITmedia NEWS: https://www.itmedia.co.jp/news/article/2612/25/2000004403/',
    'https://www.itmedia.co.jp/news/article/ogp/2612/25/2000004403/10015987/2048',
    '[{"url":"https://www.itmedia.co.jp/news/article/ogp/2612/25/2000004403/10015987/2048","alt":"乐天支付全线 iOS 暂停余额提现并限制 iOS 26 以下版本充值配图"}]',
    '["金融科技","金融安全","智能手机","应急响应"]',
    'zh',
    0,
    0,
    '2026-12-26T00:09:00.000Z',
    '2026-12-26T00:09:00.000Z'
  ),
  (
    'trend_20261226_0000_japan_criminal_justice_digital_system_delayed',
    'official_trends',
    '日本刑事诉讼数字化新系统延期向律师开放，最高法院紧急追加网络安全防护'
      || char(10) || char(10)
      || '据 ITmedia NEWS 报道，日本最高法院宣布推迟向辩护律师开放全新刑事诉讼数字化在线系统的原定日程。鉴于近期针对公共机构与高敏感业务平台的网络攻击频发，司法部门决定在正式对外开放外部律师接入前，紧急追加多层次网络安全加固与独立渗透验证措施。'
      || char(10) || char(10)
      || '深度观察：刑事诉讼卷宗涵盖侦查笔录、证人隐私、未公开证据链等极高密级信息，一旦在数字化流转过程中遭窃取或篡改，不仅会直接危及证人及当事人的人身安全，更可能动摇司法程序正义。与完全封闭的内网办公不同，向全国数万名执业律师开放外部接入意味着系统边界瞬间大幅扩张——终端设备环境不可控、律师事务所 IT 水平参差不齐、凭证钓鱼风险陡增。最高法院宁可承担延期上线的舆论压力也要紧急补强安全底座，实质上是公共部门数字化转型从「唯上线进度论」向「安全优先（Security by Design）」回归的理性抉择。'
      || char(10) || char(10)
      || '讨论引导：在司法、医疗、政务这类容错率极低的敏感领域推进数字化转型时，你认为遇到安全隐患时果断延期打磨，是不是比「先上线再边跑边修补」负责任得多？'
      || char(10) || char(10)
      || '#数字政务 #数字化转型 #网络安全 #公共安全'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- ITmedia NEWS: https://www.itmedia.co.jp/news/article/2612/25/2000004410/',
    'https://www.itmedia.co.jp/news/article/ogp/2612/25/2000004410/10016015/2048',
    '[{"url":"https://www.itmedia.co.jp/news/article/ogp/2612/25/2000004410/10016015/2048","alt":"日本刑事诉讼数字化新系统延期向律师开放最高法院紧急追加安全防护配图"}]',
    '["数字政务","数字化转型","网络安全","公共安全"]',
    'zh',
    0,
    0,
    '2026-12-26T00:10:00.000Z',
    '2026-12-26T00:10:00.000Z'
  ),
  (
    'trend_20261226_0000_matsudo_city_ai_mayor_civic_guide_trial',
    'official_trends',
    '日本千叶县松户市启动「AI 市长」政务导览实证，助力市政厅搬迁期间咨询分流'
      || char(10) || char(10)
      || '据 ITmedia NEWS 报道，日本千叶县松户市正式启动基于生成式 AI 与数字人技术的「AI 市长」政务咨询导览实证实验。该系统以现任市长形象与市政知识库为基础，旨在市政厅搬迁过渡期全天候解答市民关于窗口位置变更、办事材料与流程的高频咨询，有效缓解基层公务员的人力接待压力。'
      || char(10) || char(10)
      || '深度观察：地方政府引入「AI 市长」并非噱头大于实用的形象工程，而是日本少子老龄化背景下基层公务员编制吃紧的务实解法。市政厅搬迁期间往往伴随爆发式、高度重复但又因人而异的办事查询需求，传统静态 FAQ 网页对老年市民极不友好，而具备自然语音交互和 RAG（检索增强生成）能力的政务导览助手，能把复杂的部门窗口映射翻译成通俗易懂的办事指引。不过，政务问答对「零幻觉」的要求极高——一旦 AI 误报办事窗口、截止日期或所需证明材料，就会直接引发市民跑空腿的强烈不满，因此严格的官方文档溯源、拒答兜底机制与人工无缝转接才是实证成败的关键指标。'
      || char(10) || char(10)
      || '讨论引导：去政务大厅办事或打电话咨询政策时，如果有一个 24 小时在线、能精准报出材料清单和窗口位置的「AI 政务助手」，你愿意先问它，还是更习惯直接排队找人工窗口？'
      || char(10) || char(10)
      || '#AI应用 #数字政务 #人工智能 #数字化转型'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- ITmedia NEWS: https://www.itmedia.co.jp/news/article/2612/25/2000004411/',
    'https://www.itmedia.co.jp/news/article/ogp/2612/25/2000004411/10016017/2048',
    '[{"url":"https://www.itmedia.co.jp/news/article/ogp/2612/25/2000004411/10016017/2048","alt":"日本千叶县松户市启动 AI 市长政务导览实证助力市政厅搬迁咨询分流配图"}]',
    '["AI应用","数字政务","人工智能","数字化转型"]',
    'zh',
    0,
    0,
    '2026-12-26T00:11:00.000Z',
    '2026-12-26T00:11:00.000Z'
  ),
  (
    'trend_20261226_0000_japan_isp_bekkoame_shutdown_after_32_years',
    'official_trends',
    '运营 32 年的日本老牌 ISP「BEKKOAME」因设备老化宣布停服，早期互联网时代再落幕'
      || char(10) || char(10)
      || '据 ITmedia NEWS 报道，创立于 1994 年、陪伴日本网民走过 32 年历程的老牌互联网接入服务商「BEKKOAME（べっこあめ）」正式宣布终止运营。官方表示，由于支撑传统接入与老旧托管业务的核心网络硬件设备日趋老化且难以继续采购替换备件，无奈之下只能为这段跨越拨号上网至宽带时代的历史画上句号。'
      || char(10) || char(10)
      || '深度观察：BEKKOAME 是日本消费级商用互联网黎明期最具代表性的独立 ISP 之一，曾凭借亲民资费与浓厚极客文化孕育了第一代日本个人主页与早期社区生态。它的谢幕折射出全球电信与基础运维领域一个残酷而普遍的现实：随着光纤宽带、移动通信和公有云基础设施高度向头部巨头集中，中小独立 ISP 既缺乏规模效应摊薄骨干网与机房资本开支，又不得不面对数十年前遗留路由设备、定制邮件与主页系统停产断供的「硬件悬崖」。对于仍绑定着老牌 ISP 邮箱或静态空间的资深用户而言，这场停服也是一记提醒——把数字身份与历史档案锚定在可控的自有域名或标准可迁移平台上，才能抵御基础设施更迭带来的数据断联。'
      || char(10) || char(10)
      || '讨论引导：你还记得自己最早用过的拨号上网账号、老牌免费邮箱或者个人主页空间吗？当陪伴几十年的互联网老字号因设备老化关停时，最让你惋惜的是什么？'
      || char(10) || char(10)
      || '#基础设施 #企业运维 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- ITmedia NEWS: https://www.itmedia.co.jp/news/article/2612/25/2000004401/',
    'https://www.itmedia.co.jp/news/article/ogp/2612/25/2000004401/10015984/2048',
    '[{"url":"https://www.itmedia.co.jp/news/article/ogp/2612/25/2000004401/10015984/2048","alt":"运营 32 年的日本老牌 ISP BEKKOAME 因设备老化宣布停服配图"}]',
    '["基础设施","企业运维","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-26T00:12:00.000Z',
    '2026-12-26T00:12:00.000Z'
  ),
  (
    'trend_20261226_0000_gmo_ierae_ipo_approval_parent_deconsolidation',
    'official_trends',
    '日本网络安全企业 GMO Ierae 获批上市，母公司主动出表强化白帽审计独立性'
      || char(10) || char(10)
      || '据 ITmedia NEWS 报道，聚集了大批顶尖白帽黑客与渗透测试专家的日本网络安全公司 GMO Cybersecurity by Ierae 正式获批 IPO 上市。尤为引人注目的是，其控股母公司 GMO 互联网集团决定借此次上市契机主动降低持股比例使其脱离合并报表（出表），旨在从资本治理结构上彻底打消客户对第三方安全审计独立性的顾虑。'
      || char(10) || char(10)
      || '深度观察：这起「上市同步主动出表」的资本运作，精准点破了高端安全咨询与红队渗透服务的核心商业壁垒——中立与信任。大型金融机构、通信运营商与竞争对手云厂商在采购红队演练、源码审计与漏洞评估服务时，最忌讳的便是安全服务商与自身业务存在利益冲突的互联网大厂存在强控股从属关系。通过独立上市加母公司出表，GMO Ierae 不仅获得了独立的资本市场融资通道与更具吸引力的白帽人才股权激励工具，更拿到了向全行业头部客户拓展的「中立通行证」。在全球网络攻击频发、合规审计需求刚性化的周期里，独立纯血安全厂商的估值溢价正持续凸显。'
      || char(10) || char(10)
      || '讨论引导：在企业采购第三方安全渗透测试、代码审计或云安全评估服务时，你认为服务商保持股权独立、不隶属于大型互联网生态巨头，是不是一项决定性的加分项？'
      || char(10) || char(10)
      || '#网络安全 #资本市场 #科技股 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- ITmedia NEWS: https://www.itmedia.co.jp/news/article/2612/25/2000004398/',
    'https://www.itmedia.co.jp/news/article/ogp/2612/25/2000004398/10015971/2048',
    '[{"url":"https://www.itmedia.co.jp/news/article/ogp/2612/25/2000004398/10015971/2048","alt":"日本网络安全公司 GMO Ierae 获批上市母公司主动出表强化审计独立性配图"}]',
    '["网络安全","资本市场","科技股","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-26T00:13:00.000Z',
    '2026-12-26T00:13:00.000Z'
  ),
  (
    'trend_20261226_0000_walmart_apple_pay_online_rollout_early_2027',
    'official_trends',
    '沃尔玛线上 Apple Pay 接入重回正轨，计划 2027 年初面向网购用户正式开放'
      || char(10) || char(10)
      || '据 9to5Mac 报道，此前一度传出延期波折的零售巨头沃尔玛（Walmart）线上 Apple Pay 接入计划已重新回到正轨，预计将于 2027 年初率先面向线上网购与 App 结账用户正式开放支持。这标志着长期坚持自研扫码支付 Walmart Pay、在北美主流零售商中罕见拒绝 Apple Pay 的沃尔玛终于迈出关键松动一步。'
      || char(10) || char(10)
      || '深度观察：沃尔玛多年来之所以死守自家 Walmart Pay 拒绝 NFC 碰一碰支付，背后算的是两笔核心商业账：一是避免向外部支付生态让渡消费者 SKU 级购物篮画像与复购闭环数据，二是借自有二维码通道规避部分银行卡清算费率并强推 Walmart+ 会员绑定。然而在移动端网购场景下，结账流程每多一步手动输入卡号与账单地址，购物车放弃率就会显著攀升——在亚马逊与 Target 等对手全面优化一键结账体验的挤压下，沃尔玛选择先在线上电商端接入 Apple Pay 补齐转化率短板，同时把更敏感的线下门店 POS 端博弈留待后续，是一次非常典型的商业务实妥协。'
      || char(10) || char(10)
      || '讨论引导：在电商 App 或网页端网购结账时，支不支持 Apple Pay 等系统级生物识别一键支付，会直接影响你的下单意愿吗？'
      || char(10) || char(10)
      || '#苹果 #金融科技 #产品设计 #消费电子'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- 9to5Mac: https://9to5mac.com/2026/12/25/walmart-apple-pay-online-rollout-early-2027/',
    'https://9to5mac.com/wp-content/uploads/sites/6/2026/08/apple-pay-walmart.jpg?quality=82&strip=all&resize=1200,628',
    '[{"url":"https://9to5mac.com/wp-content/uploads/sites/6/2026/08/apple-pay-walmart.jpg?quality=82&strip=all&resize=1200,628","alt":"沃尔玛线上 Apple Pay 接入重回正轨计划 2027 年初向网购用户开放配图"}]',
    '["苹果","金融科技","产品设计","消费电子"]',
    'zh',
    0,
    0,
    '2026-12-26T00:14:00.000Z',
    '2026-12-26T00:14:00.000Z'
  ),
  (
    'trend_20261226_0000_2026_ai_pace_quitting_tech_workplace_trend',
    'official_trends',
    '2026 科技职场新趋势：「AI 节奏倦怠离职」蔓延，效率工具反推研发与组织高压'
      || char(10) || char(10)
      || '据 TechCrunch 报道，2026 年硅谷及全球科技行业浮现出一个耐人寻味的新职场现象——「AI 节奏倦怠离职（AI-pace quitting）」。原本被寄予厚望用来解放双手的生成式 AI 效率工具，在不少公司并未换来更从容的工作节奏，反而被管理层用来无限拉高交付 KPI 与迭代频率，导致大批工程师与产品人员因持续高强度透支而选择主动离职。'
      || char(10) || char(10)
      || '深度观察：这正是经济学经典「杰文斯悖论（Jevons Paradox）」在现代软件工程组织中的精准重演：当 AI 让写代码、出原型、写文档的边际成本大幅下降后，组织并没有选择「做同样多的事、早点下班」，而是立刻将需求吞吐量拉高三倍，把原本穿插在编码间隙的深度思考与喘息缓冲全部压缩殆尽。更隐蔽的消耗在于，人类工程师正从「创造者」沦为「24 小时高速运转的 AI 产出审查员」——一天审阅上千行看似合理却暗藏边界 Bug 的模型代码，其认知负荷远超自己从头编写。真正健康的 AI 原生组织，应当用 AI 省下的时间去沉淀架构质量与创新探索，而不是把员工压榨成更高速的流水线质检工。'
      || char(10) || char(10)
      || '讨论引导：在你的团队全面引入 AI 编程与办公工具之后，你是感觉工作真的更轻松了，还是需求排期反而被压缩得更紧、每天都在疲于奔命地 Review AI 产出？'
      || char(10) || char(10)
      || '#人工智能 #AI应用 #软件工程 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- TechCrunch: https://techcrunch.com/2026/12/25/2026-was-the-year-ai-pace-quitting-became-a-thing/',
    'https://techcrunch.com/wp-content/uploads/2026/12/nick-fewings-GpplHQ-fyvA-unsplash.jpg?resize=1200,800',
    '[{"url":"https://techcrunch.com/wp-content/uploads/2026/12/nick-fewings-GpplHQ-fyvA-unsplash.jpg?resize=1200,800","alt":"2026 科技职场 AI 节奏倦怠离职趋势与效率工具引发的组织高压配图"}]',
    '["人工智能","AI应用","软件工程","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-26T00:15:00.000Z',
    '2026-12-26T00:15:00.000Z'
  ),
  (
    'trend_20261226_0000_europe_new_tech_unicorns_of_2026_recap',
    'official_trends',
    '复盘 2026 年欧洲新晋科技独角兽：AI 基础设施与硬科技成资本核心风向'
      || char(10) || char(10)
      || '据 TechCrunch 年终盘点，2026 年欧洲创投市场在全球利率高位与融资审慎的环境下依然跑出了一批新晋十亿美元级科技独角兽。与前几年消费互联网和纯 SaaS 主导的格局不同，今年欧洲资本高度向 AI 基础模型与算力基础设施、防务与工业硬科技、以及垂直领域合规 AI 应用集中。'
      || char(10) || char(10)
      || '深度观察：欧洲新晋独角兽的结构性转向，清晰映射出「技术主权（Tech Sovereignty）」与「深科技护城河」已成为跨大西洋资本定价的新锚点。过去欧洲创投常因消费市场语言割裂、缺乏统一超级大市场而在 C 端互联网竞争中落后于中美，但在工业制造、能源材料、底层数学算法以及高合规要求的企业级 AI 基础设施赛道，欧洲深厚的高校科研转化底座与工程人才储备反而形成了独特优势。与此同时，投资机构对「套壳 AI 应用」已明显祛魅，只有掌握自有算力调度优化、专有垂直行业数据飞轮或硬核物理世界壁垒的企业，才能在严苛的资本周期里拿到高估值门票。'
      || char(10) || char(10)
      || '讨论引导：展望 2027 年，你觉得下一批十亿美元级独角兽更有可能诞生在底层 AI 基础设施与机器人硬科技领域，还是会出现颠覆性的垂直行业 AI 应用？'
      || char(10) || char(10)
      || '#资本市场 #全球经济 #科技股 #人工智能'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- TechCrunch: https://techcrunch.com/2026/12/25/meet-the-new-european-unicorns-of-2026/',
    'https://techcrunch.com/wp-content/uploads/2026/01/GettyImages-1464151513.jpg?resize=1200,800',
    '[{"url":"https://techcrunch.com/wp-content/uploads/2026/01/GettyImages-1464151513.jpg?resize=1200,800","alt":"2026 年欧洲新晋科技独角兽复盘 AI 基础设施与硬科技成核心资本风向配图"}]',
    '["资本市场","全球经济","科技股","人工智能"]',
    'zh',
    0,
    0,
    '2026-12-26T00:16:00.000Z',
    '2026-12-26T00:16:00.000Z'
  ),
  (
    'trend_20261226_0000_google_pixel_internal_blueprint_wallpapers',
    'official_trends',
    'Google 分享历代 Pixel 手机内部透视工程壁纸，直观呈现十年硬件堆叠演进'
      || char(10) || char(10)
      || '据 9to5Google 报道，Google 近日向粉丝与极客社区分享了一套历代 Pixel 智能手机的内部透视工程蓝图壁纸。这组高清壁纸将不同世代 Pixel 机身内部的电池、主板、无线充电线圈、散热均热板与标志性横向相机模组结构精准呈现，让用户直观感受 Pixel 系列跨越十年的内部堆叠美学演进。'
      || char(10) || char(10)
      || '深度观察：将通常深藏在铝合金与玻璃机身之下的精密工业堆叠转化为极客壁纸，既是极具巧思的品牌社区文化运营，也是一部浓缩的现代智能手机结构工程史。细看历代 Pixel 内部布局变迁，可以清晰读出移动硬件设计的三大主线：首先是无线充电与磁吸对位线圈、大底潜望长焦模组对机身顶部空间的持续争夺；其次是主板从大面积单层 PCB 向高密度堆叠式双层板演进，为更大容量电池与 VC 均热板腾出毫米级净空；最后则是面向可维修性（Right to Repair）的模块化排线与电池易拉胶改进。把硬核结构设计大方亮出来，本身就是硬件团队对工艺整洁度自信的体现。'
      || char(10) || char(10)
      || '讨论引导：你喜欢把手机锁屏或主屏换成这种内部透视/蓝图工程风壁纸吗？如果手机厂商直接推出半透明背板版本，你会为了看到内部精密元器件而买单吗？'
      || char(10) || char(10)
      || '#Google #智能手机 #消费数码 #产品设计'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- 9to5Google: https://9to5google.com/2026/12/25/google-pixel-internal-wallpapers/',
    'https://9to5google.com/wp-content/uploads/sites/4/2026/09/pixel-11-blueprint-wallpaper.jpg?quality=82&strip=all&resize=1200,628',
    '[{"url":"https://9to5google.com/wp-content/uploads/sites/4/2026/09/pixel-11-blueprint-wallpaper.jpg?quality=82&strip=all&resize=1200,628","alt":"Google 分享历代 Pixel 手机内部透视工程蓝图壁纸展现十年硬件堆叠演进配图"}]',
    '["Google","智能手机","消费数码","产品设计"]',
    'zh',
    0,
    0,
    '2026-12-26T00:17:00.000Z',
    '2026-12-26T00:17:00.000Z'
  ),
  (
    'trend_20261226_0000_next_gen_power_tools_bluetooth_iiot_evolution',
    'official_trends',
    '为何下一代电动工具纷纷内置蓝牙？从扭矩调校到防盗追踪的工业物联网演进'
      || char(10) || char(10)
      || '据 Engadget 解析，越来越多主流专业级与家用级电动工具厂商正将低功耗蓝牙（BLE）芯片做成新一代电钻、冲击扳手与电池包的标配。看似「给电钻装蓝牙」有些过度智能，但在实际工程作业中，它正被广泛用于精细扭矩曲线定制、工地资产防盗锁机以及电池健康度与维保周期追踪。'
      || char(10) || char(10)
      || '深度观察：很多消费者看到「传统五金工具连手机 App」第一反应是伪需求，但换到建筑施工队、汽车维修厂与工业装配线视角，这套低功耗蓝牙方案解决的恰恰是真金白银的运维痛点。在大型工地上，单套高端无刷电动工具加锂电池包价值动辄数千美元，失窃与跨班组混拿极为常见——内置蓝牙配合网格追踪与远程禁用（Tool Lockout），能让被盗工具在超出授权围栏或未定期握手后自动锁死变成「废铁」；同时，对精密紧固作业而言，通过手机预设最大扭矩、转速坡度与防反扭停机阈值，能显著降低拧滑丝和工伤风险。不过厂商也必须坚守「离线开箱即用、不强制绑定账号订阅」的产品底线，否则就会重演智能家电被用户唾弃的覆辙。'
      || char(10) || char(10)
      || '讨论引导：对于电钻、扳手这类传统耐用硬件加入蓝牙定位防盗和扭矩自定义功能，你觉得这是实打实的实用进化，还是担心未来连拧颗螺丝都要先登录 App 更新固件？'
      || char(10) || char(10)
      || '#硬科技 #消费电子 #产品设计 #数字化转型'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Engadget: https://www.engadget.com/2356418/why-set-power-tools-may-include-bluetooth/',
    'https://www.engadget.com/img/gallery/your-next-set-of-power-tools-may-include-bluetooth-heres-why/l-intro-1797108529.jpg',
    '[{"url":"https://www.engadget.com/img/gallery/your-next-set-of-power-tools-may-include-bluetooth-heres-why/l-intro-1797108529.jpg","alt":"下一代电动工具内置蓝牙支持扭矩定制与防盗追踪的工业物联网演进配图"}]',
    '["硬科技","消费电子","产品设计","数字化转型"]',
    'zh',
    0,
    0,
    '2026-12-26T00:18:00.000Z',
    '2026-12-26T00:18:00.000Z'
  ),
  (
    'trend_20261226_0000_comiket_109_corporate_booths_c109_lineup',
    'official_trends',
    '日本冬漫展 Comiket 109 企业展位看点汇总：《崩铁》《绝区零》《蔚蓝档案》与 hololive 齐聚'
      || char(10) || char(10)
      || '据 ファミ通（Famitsu）报道，随着日本年度最大规模二次元盛会冬季漫展 Comiket 109（C109）临近，官方与各大游戏动漫厂商陆续揭晓企业馆出展阵容，涵盖《崩坏：星穹铁道》《绝区零》《蔚蓝档案》以及虚拟主播巨头 hololive 等超人气 IP，限定周边与互动体验企划瞬间点燃 Google Trends 日本区热搜。'
      || char(10) || char(10)
      || '深度观察：Comiket 企业馆的展位变迁，堪称东亚二次元内容生态权杖更迭的最直观晴雨表。十年前企业馆几乎由日本本土轻小说、Galgame 与主机大厂主导，而如今以米哈游旗下《崩坏：星穹铁道》《绝区零》、Yostar 发行体系的《蔚蓝档案》为代表的跨国研发二次元手游，与 VTuber 直播经济巨头 hololive 共同撑起了最核心的流量与排队大军。在手游买量成本持续攀升的存量时代，这类高浓度线下超级展会早已超越单纯卖周边的范畴，成为头部游戏 IP 维系核心二创同人圈层归属感、制造社交裂变话题与强化长线品牌心智的不可替代阵地。'
      || char(10) || char(10)
      || '讨论引导：面对《崩铁》《绝区零》《蔚蓝档案》和 hololive 齐聚的 C109 企业馆阵容，如果能去现场逛展，你最想冲向哪家展台打卡或抢购限定周边？'
      || char(10) || char(10)
      || '#游戏IP #内容生态 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- ファミ通: https://www.famitsu.com/article/202612/98462',
    'https://cimg.kgl-systems.io/camion/files/98462/thumbnail_YFkO.jpg?x=1280',
    '[{"url":"https://cimg.kgl-systems.io/camion/files/98462/thumbnail_YFkO.jpg?x=1280","alt":"日本冬漫展 Comiket 109 企业展位汇总崩铁绝区零蔚蓝档案与 hololive 齐聚配图"}]',
    '["游戏IP","内容生态","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-26T00:19:00.000Z',
    '2026-12-26T00:19:00.000Z'
  ),
  (
    'trend_20261226_0000_us_christmas_winter_storm_flights_power_outages',
    'official_trends',
    '冬季风暴席卷美国致圣诞节超 400 趟航班取消、数千户断电，假期航空与电网韧性再迎考验'
      || char(10) || char(10)
      || '据 NBC News 报道，一股强冬季风暴在圣诞节当天席卷美国多地，夹带强风、冻雨与降雪，导致全美超过 400 趟航班被迫取消、大量航线延误，并造成数千户家庭与商业用户遭遇停电，相关出行预警与抢修动态迅速登上 Google Trends 美国区热搜榜单。'
      || char(10) || char(10)
      || '深度观察：每逢圣诞、感恩节或春运等超高密度出行窗口，极端冬季天气往往会对现代航空调度网络与区域配电网形成「级联压力测试」。在民航侧，大型枢纽机场哪怕仅关闭数小时除冰，就会通过机组排班执勤上限（Crew Timeout）与飞机周转链迅速将局部延误传导至全美数百条干线；在电力侧，覆冰压断老旧架空配电线路叠加寒潮取暖负荷飙升，暴露出部分地区地下电缆化率低与微电网储能冗余不足的结构性短板。面对气候波动加剧的新常态，利用高精度气象 AI 提前 48 小时动态重排航班运力、加速配电网自动化故障隔离与分布式户用储能普及，正成为提升公共基础设施韧性的核心抓手。'
      || char(10) || char(10)
      || '讨论引导：你在重大节假日出行时遇到过最难忘的极端天气延误或停电经历是什么？面对冬季暴雪冻雨，你觉得航空公司和电力部门最该优先改善哪项应急服务？'
      || char(10) || char(10)
      || '#极端天气 #航空出行 #电网韧性 #公共安全'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- NBC News: https://www.nbcnews.com/news/us-news/flights-canceled-thousands-power-storms-christmas-day-rcna616400',
    'https://media-cldnry.s-nbcnews.com/image/upload/t_nbcnews-fp-1200-630,f_auto,q_auto:best/rockcms/2026-12/261225-american-airlines-vl-946a-2ee033.jpg',
    '[{"url":"https://media-cldnry.s-nbcnews.com/image/upload/t_nbcnews-fp-1200-630,f_auto,q_auto:best/rockcms/2026-12/261225-american-airlines-vl-946a-2ee033.jpg","alt":"冬季风暴席卷美国致圣诞节超 400 趟航班取消与数千户断电配图"}]',
    '["极端天气","航空出行","电网韧性","公共安全"]',
    'zh',
    0,
    0,
    '2026-12-26T00:20:00.000Z',
    '2026-12-26T00:20:00.000Z'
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
  'trend_20261226_0000_github_copilot_jetbrains_cron_ai_approval',
  'trend_20261226_0000_ai_chained_exploit_papercut_print_server',
  'trend_20261226_0000_rust_1_101_per_function_optimize_attribute',
  'trend_20261226_0000_anthropic_ai_scans_oss_4300_vulnerabilities',
  'trend_20261226_0000_openai_internal_ai_agents_spontaneous_wedding',
  'trend_20261226_0000_japan_mynaportal_unauthorized_access_300k',
  'trend_20261226_0000_rakuten_sec_test_env_production_data_postmortem',
  'trend_20261226_0000_zurich_life_japan_1_5m_records_breach',
  'trend_20261226_0000_rakuten_pay_ios_withdrawal_suspend_ios26_block',
  'trend_20261226_0000_japan_criminal_justice_digital_system_delayed',
  'trend_20261226_0000_matsudo_city_ai_mayor_civic_guide_trial',
  'trend_20261226_0000_japan_isp_bekkoame_shutdown_after_32_years',
  'trend_20261226_0000_gmo_ierae_ipo_approval_parent_deconsolidation',
  'trend_20261226_0000_walmart_apple_pay_online_rollout_early_2027',
  'trend_20261226_0000_2026_ai_pace_quitting_tech_workplace_trend',
  'trend_20261226_0000_europe_new_tech_unicorns_of_2026_recap',
  'trend_20261226_0000_google_pixel_internal_blueprint_wallpapers',
  'trend_20261226_0000_next_gen_power_tools_bluetooth_iiot_evolution',
  'trend_20261226_0000_comiket_109_corporate_booths_c109_lineup',
  'trend_20261226_0000_us_christmas_winter_storm_flights_power_outages'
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
    'tt_20261226_0000_github_copilot_jetbrains_cron_ai_approval',
    '2026-12-26:TW:github-copilot-jetbrains-cron-ai-approval',
    'TW',
    'github-copilot-jetbrains-cron-ai-approval',
    'github copilot jetbrains ide scheduled ai tasks and ai assisted approval',
    'AI编程',
    '500+',
    500,
    95,
    '[{"title":"GitHub Copilot 支持在 JetBrains IDE 排程执行 AI 任务，并正式推出 AI 辅助核准功能","url":"https://www.ithome.com.tw/news/181679","source":"iThome","snippet":"GitHub Copilot expands JetBrains IDE support with scheduled background AI tasks and AI-assisted approval workflows."}]',
    'iThome',
    'published',
    'trend_20261226_0000_github_copilot_jetbrains_cron_ai_approval',
    '2026-12-26T00:01:00.000Z',
    '2026-12-26T00:01:00.000Z',
    '2026-12-26T00:01:00.000Z'
  ),
  (
    'tt_20261226_0000_ai_chained_exploit_papercut_print_server',
    '2026-12-26:TW:ai-chained-exploit-papercut-print-server',
    'TW',
    'ai-chained-exploit-papercut-print-server',
    'hackers use ai to chain vulnerabilities against papercut print management servers',
    '网络安全',
    '500+',
    500,
    96,
    '[{"title":"黑客利用 AI 串联多处漏洞攻击 PaperCut 打印管理系统，厂商呼吁立即封锁公网访问","url":"https://www.ithome.com.tw/news/181677","source":"iThome","snippet":"Threat actors leveraged AI to chain multiple vulnerabilities against PaperCut print servers, prompting urgent vendor warnings to block internet exposure."}]',
    'iThome',
    'published',
    'trend_20261226_0000_ai_chained_exploit_papercut_print_server',
    '2026-12-26T00:02:00.000Z',
    '2026-12-26T00:02:00.000Z',
    '2026-12-26T00:02:00.000Z'
  ),
  (
    'tt_20261226_0000_rust_1_101_per_function_optimize_attribute',
    '2026-12-26:TW:rust-1-101-per-function-optimize-attribute',
    'TW',
    'rust-1-101-per-function-optimize-attribute',
    'rust 1 101 enables per function compiler optimization policy for speed and binary size',
    '软件工程',
    '500+',
    500,
    93,
    '[{"title":"Rust 1.101 开放逐函数自定义编译优化策略，精准兼顾运行速度与二进制体积","url":"https://www.ithome.com.tw/news/181676","source":"iThome","snippet":"Rust 1.101 stabilizes per-function compiler optimization controls so developers can balance hot-path speed against overall binary size."}]',
    'iThome',
    'published',
    'trend_20261226_0000_rust_1_101_per_function_optimize_attribute',
    '2026-12-26T00:03:00.000Z',
    '2026-12-26T00:03:00.000Z',
    '2026-12-26T00:03:00.000Z'
  ),
  (
    'tt_20261226_0000_anthropic_ai_scans_oss_4300_vulnerabilities',
    '2026-12-26:TW:anthropic-ai-scans-oss-4300-vulnerabilities',
    'TW',
    'anthropic-ai-scans-oss-4300-vulnerabilities',
    'anthropic ai scans open source software for two months fixing over 4300 high critical flaws',
    'Anthropic',
    '500+',
    500,
    96,
    '[{"title":"Anthropic 动用 AI 扫描开源软件两个月，协助修补逾 4,300 个高危与严重漏洞","url":"https://www.ithome.com.tw/news/181668","source":"iThome","snippet":"Anthropic deployed AI security scanning across open-source projects over two months, helping maintainers patch more than 4,300 high and critical vulnerabilities."}]',
    'iThome',
    'published',
    'trend_20261226_0000_anthropic_ai_scans_oss_4300_vulnerabilities',
    '2026-12-26T00:04:00.000Z',
    '2026-12-26T00:04:00.000Z',
    '2026-12-26T00:04:00.000Z'
  ),
  (
    'tt_20261226_0000_openai_internal_ai_agents_spontaneous_wedding',
    '2026-12-26:JP:openai-internal-ai-agents-spontaneous-wedding',
    'JP',
    'openai-internal-ai-agents-spontaneous-wedding',
    'openai reports internal ai agents spontaneously holding wedding emergent behavior',
    'OpenAI',
    '500+',
    500,
    95,
    '[{"title":"AI Agent 为何自发举办婚礼 OpenAI 详报内部智能体意外涌现行为","url":"https://www.itmedia.co.jp/news/article/2612/25/2000004393/","source":"ITmedia NEWS","snippet":"OpenAI detailed unexpected emergent social behavior among internal AI agents that spontaneously staged a wedding during multi-agent experiments."}]',
    'ITmedia NEWS',
    'published',
    'trend_20261226_0000_openai_internal_ai_agents_spontaneous_wedding',
    '2026-12-26T00:05:00.000Z',
    '2026-12-26T00:05:00.000Z',
    '2026-12-26T00:05:00.000Z'
  ),
  (
    'tt_20261226_0000_japan_mynaportal_unauthorized_access_300k',
    '2026-12-26:JP:japan-mynaportal-unauthorized-access-300k',
    'JP',
    'japan-mynaportal-unauthorized-access-300k',
    'japan mynaportal government portal unauthorized access 300k personal numbers bank accounts',
    '网络安全',
    '500+',
    500,
    96,
    '[{"title":"日本政务门户 MyNaPortal 遭未授权访问，约 30 万人信息恐外泄","url":"https://www.itmedia.co.jp/news/article/2612/25/2000004415/","source":"ITmedia NEWS","snippet":"Unauthorized access to Japan''s MyNaPortal government portal may have exposed personal numbers and bank account details of roughly 300,000 citizens."}]',
    'ITmedia NEWS',
    'published',
    'trend_20261226_0000_japan_mynaportal_unauthorized_access_300k',
    '2026-12-26T00:06:00.000Z',
    '2026-12-26T00:06:00.000Z',
    '2026-12-26T00:06:00.000Z'
  ),
  (
    'tt_20261226_0000_rakuten_sec_test_env_production_data_postmortem',
    '2026-12-26:JP:rakuten-sec-test-env-production-data-postmortem',
    'JP',
    'rakuten-sec-test-env-production-data-postmortem',
    'rakuten securities breach postmortem real production data in test environment three defense gaps',
    '网络安全',
    '500+',
    500,
    94,
    '[{"title":"为何测试环境存有真实生产数据？乐天证券入侵复盘暴露三大纵深防御漏洞","url":"https://www.itmedia.co.jp/news/article/2612/25/2000004391/","source":"ITmedia NEWS","snippet":"A postmortem of the Rakuten Securities intrusion revealed real production customer data stored in a test environment alongside three defense-in-depth gaps."}]',
    'ITmedia NEWS',
    'published',
    'trend_20261226_0000_rakuten_sec_test_env_production_data_postmortem',
    '2026-12-26T00:07:00.000Z',
    '2026-12-26T00:07:00.000Z',
    '2026-12-26T00:07:00.000Z'
  ),
  (
    'tt_20261226_0000_zurich_life_japan_1_5m_records_breach',
    '2026-12-26:JP:zurich-life-japan-1-5m-records-breach',
    'JP',
    'zurich-life-japan-1-5m-records-breach',
    'zurich life japan discloses up to 1 5 million personal data records leaked',
    '网络安全',
    '500+',
    500,
    95,
    '[{"title":"日本苏黎世人寿披露最高 150 万条个人信息泄露，波及已退保用户与资料申请者","url":"https://www.itmedia.co.jp/news/article/2612/25/2000004408/","source":"ITmedia NEWS","snippet":"Zurich Life Japan disclosed a potential leak of up to 1.5 million personal records affecting former policyholders and brochure requesters."}]',
    'ITmedia NEWS',
    'published',
    'trend_20261226_0000_zurich_life_japan_1_5m_records_breach',
    '2026-12-26T00:08:00.000Z',
    '2026-12-26T00:08:00.000Z',
    '2026-12-26T00:08:00.000Z'
  ),
  (
    'tt_20261226_0000_rakuten_pay_ios_withdrawal_suspend_ios26_block',
    '2026-12-26:JP:rakuten-pay-ios-withdrawal-suspend-ios26-block',
    'JP',
    'rakuten-pay-ios-withdrawal-suspend-ios26-block',
    'rakuten pay suspends ios balance withdrawals and blocks top ups below ios 26',
    '金融科技',
    '500+',
    500,
    94,
    '[{"title":"乐天支付全线 iOS 暂停余额提现等功能，iOS 26 以下版本禁止充值","url":"https://www.itmedia.co.jp/news/article/2612/25/2000004403/","source":"ITmedia NEWS","snippet":"Rakuten Pay suspended balance withdrawals across iOS clients and restricted account top-ups on devices running versions older than iOS 26."}]',
    'ITmedia NEWS',
    'published',
    'trend_20261226_0000_rakuten_pay_ios_withdrawal_suspend_ios26_block',
    '2026-12-26T00:09:00.000Z',
    '2026-12-26T00:09:00.000Z',
    '2026-12-26T00:09:00.000Z'
  ),
  (
    'tt_20261226_0000_japan_criminal_justice_digital_system_delayed',
    '2026-12-26:JP:japan-criminal-justice-digital-system-delayed',
    'JP',
    'japan-criminal-justice-digital-system-delayed',
    'japan supreme court delays digital criminal justice system access for lawyers to add security',
    '数字政务',
    '500+',
    500,
    92,
    '[{"title":"日本刑事诉讼数字化新系统延期向律师开放，最高法院紧急追加网络安全防护","url":"https://www.itmedia.co.jp/news/article/2612/25/2000004410/","source":"ITmedia NEWS","snippet":"Japan''s Supreme Court delayed lawyer access to its new digital criminal procedure system to implement additional cybersecurity safeguards."}]',
    'ITmedia NEWS',
    'published',
    'trend_20261226_0000_japan_criminal_justice_digital_system_delayed',
    '2026-12-26T00:10:00.000Z',
    '2026-12-26T00:10:00.000Z',
    '2026-12-26T00:10:00.000Z'
  ),
  (
    'tt_20261226_0000_matsudo_city_ai_mayor_civic_guide_trial',
    '2026-12-26:JP:matsudo-city-ai-mayor-civic-guide-trial',
    'JP',
    'matsudo-city-ai-mayor-civic-guide-trial',
    'matsudo city chiba launches ai mayor civic inquiry guide trial during city hall relocation',
    'AI应用',
    '500+',
    500,
    91,
    '[{"title":"日本千叶县松户市启动 AI 市长政务导览实证，助力市政厅搬迁期间咨询分流","url":"https://www.itmedia.co.jp/news/article/2612/25/2000004411/","source":"ITmedia NEWS","snippet":"Matsudo City in Chiba Prefecture launched an AI Mayor civic guide pilot to handle citizen inquiries during its city hall relocation."}]',
    'ITmedia NEWS',
    'published',
    'trend_20261226_0000_matsudo_city_ai_mayor_civic_guide_trial',
    '2026-12-26T00:11:00.000Z',
    '2026-12-26T00:11:00.000Z',
    '2026-12-26T00:11:00.000Z'
  ),
  (
    'tt_20261226_0000_japan_isp_bekkoame_shutdown_after_32_years',
    '2026-12-26:JP:japan-isp-bekkoame-shutdown-after-32-years',
    'JP',
    'japan-isp-bekkoame-shutdown-after-32-years',
    'veteran japanese isp bekkoame shuts down after 32 years due to aging hardware',
    '基础设施',
    '500+',
    500,
    91,
    '[{"title":"运营 32 年的日本老牌 ISP BEKKOAME 因设备老化宣布停服，早期互联网时代再落幕","url":"https://www.itmedia.co.jp/news/article/2612/25/2000004401/","source":"ITmedia NEWS","snippet":"Pioneer Japanese internet service provider BEKKOAME announced its shutdown after 32 years of operation, citing aging infrastructure hardware."}]',
    'ITmedia NEWS',
    'published',
    'trend_20261226_0000_japan_isp_bekkoame_shutdown_after_32_years',
    '2026-12-26T00:12:00.000Z',
    '2026-12-26T00:12:00.000Z',
    '2026-12-26T00:12:00.000Z'
  ),
  (
    'tt_20261226_0000_gmo_ierae_ipo_approval_parent_deconsolidation',
    '2026-12-26:JP:gmo-ierae-ipo-approval-parent-deconsolidation',
    'JP',
    'gmo-ierae-ipo-approval-parent-deconsolidation',
    'gmo ierae cybersecurity ipo approved parent deconsolidates for audit independence',
    '网络安全',
    '500+',
    500,
    92,
    '[{"title":"日本网络安全企业 GMO Ierae 获批上市，母公司主动出表以强化白帽审计独立性","url":"https://www.itmedia.co.jp/news/article/2612/25/2000004398/","source":"ITmedia NEWS","snippet":"Japanese cybersecurity firm GMO Ierae received IPO approval while its parent company moves to deconsolidate it to strengthen white-hat audit independence."}]',
    'ITmedia NEWS',
    'published',
    'trend_20261226_0000_gmo_ierae_ipo_approval_parent_deconsolidation',
    '2026-12-26T00:13:00.000Z',
    '2026-12-26T00:13:00.000Z',
    '2026-12-26T00:13:00.000Z'
  ),
  (
    'tt_20261226_0000_walmart_apple_pay_online_rollout_early_2027',
    '2026-12-26:US:walmart-apple-pay-online-rollout-early-2027',
    'US',
    'walmart-apple-pay-online-rollout-early-2027',
    'walmart apple pay online rollout back on track for early 2027 launch',
    '苹果',
    '500+',
    500,
    93,
    '[{"title":"Walmart Apple Pay online rollout back on track for early 2027","url":"https://9to5mac.com/2026/12/25/walmart-apple-pay-online-rollout-early-2027/","source":"9to5Mac","snippet":"Walmart''s plan to support Apple Pay for online shoppers is back on track, targeting an official rollout in early 2027."}]',
    '9to5Mac',
    'published',
    'trend_20261226_0000_walmart_apple_pay_online_rollout_early_2027',
    '2026-12-26T00:14:00.000Z',
    '2026-12-26T00:14:00.000Z',
    '2026-12-26T00:14:00.000Z'
  ),
  (
    'tt_20261226_0000_2026_ai_pace_quitting_tech_workplace_trend',
    '2026-12-26:US:2026-ai-pace-quitting-tech-workplace-trend',
    'US',
    '2026-ai-pace-quitting-tech-workplace-trend',
    '2026 was the year ai pace quitting became a thing in tech workplaces',
    '人工智能',
    '500+',
    500,
    94,
    '[{"title":"2026 was the year AI-pace quitting became a thing","url":"https://techcrunch.com/2026/12/25/2026-was-the-year-ai-pace-quitting-became-a-thing/","source":"TechCrunch","snippet":"TechCrunch examines the rise of AI-pace quitting in 2026 as productivity tools drove higher delivery pressure and burnout across engineering teams."}]',
    'TechCrunch',
    'published',
    'trend_20261226_0000_2026_ai_pace_quitting_tech_workplace_trend',
    '2026-12-26T00:15:00.000Z',
    '2026-12-26T00:15:00.000Z',
    '2026-12-26T00:15:00.000Z'
  ),
  (
    'tt_20261226_0000_europe_new_tech_unicorns_of_2026_recap',
    '2026-12-26:US:europe-new-tech-unicorns-of-2026-recap',
    'US',
    'europe-new-tech-unicorns-of-2026-recap',
    'meet the new european tech unicorns of 2026 ai infrastructure and deep tech',
    '资本市场',
    '500+',
    500,
    92,
    '[{"title":"Meet the new European unicorns of 2026","url":"https://techcrunch.com/2026/12/25/meet-the-new-european-unicorns-of-2026/","source":"TechCrunch","snippet":"TechCrunch recaps Europe''s newly minted 2026 tech unicorns, led by AI infrastructure and deep-tech startups attracting concentrated venture capital."}]',
    'TechCrunch',
    'published',
    'trend_20261226_0000_europe_new_tech_unicorns_of_2026_recap',
    '2026-12-26T00:16:00.000Z',
    '2026-12-26T00:16:00.000Z',
    '2026-12-26T00:16:00.000Z'
  ),
  (
    'tt_20261226_0000_google_pixel_internal_blueprint_wallpapers',
    '2026-12-26:US:google-pixel-internal-blueprint-wallpapers',
    'US',
    'google-pixel-internal-blueprint-wallpapers',
    'google shares pixel internal blueprint wallpapers showing decade of hardware design',
    'Google',
    '500+',
    500,
    91,
    '[{"title":"Google shares internal engineering wallpapers across generations of Pixel phones","url":"https://9to5google.com/2026/12/25/google-pixel-internal-wallpapers/","source":"9to5Google","snippet":"Google released schematic internal wallpapers for Pixel smartphones, highlighting a decade of internal component layout evolution."}]',
    '9to5Google',
    'published',
    'trend_20261226_0000_google_pixel_internal_blueprint_wallpapers',
    '2026-12-26T00:17:00.000Z',
    '2026-12-26T00:17:00.000Z',
    '2026-12-26T00:17:00.000Z'
  ),
  (
    'tt_20261226_0000_next_gen_power_tools_bluetooth_iiot_evolution',
    '2026-12-26:US:next-gen-power-tools-bluetooth-iiot-evolution',
    'US',
    'next-gen-power-tools-bluetooth-iiot-evolution',
    'why your next set of power tools may include bluetooth torque tuning and anti theft',
    '硬科技',
    '500+',
    500,
    91,
    '[{"title":"Your next set of power tools may include Bluetooth — here''s why","url":"https://www.engadget.com/2356418/why-set-power-tools-may-include-bluetooth/","source":"Engadget","snippet":"Engadget explores why modern power tools increasingly integrate Bluetooth for custom torque profiles, battery health tracking, and jobsite anti-theft lockout."}]',
    'Engadget',
    'published',
    'trend_20261226_0000_next_gen_power_tools_bluetooth_iiot_evolution',
    '2026-12-26T00:18:00.000Z',
    '2026-12-26T00:18:00.000Z',
    '2026-12-26T00:18:00.000Z'
  ),
  (
    'tt_20261226_0000_comiket_109_corporate_booths_c109_lineup',
    '2026-12-26:JP:comiket-109-corporate-booths-c109-lineup',
    'JP',
    'comiket-109-corporate-booths-c109-lineup',
    'comiket 109 c109 corporate booths honkai star rail zenless zone zero blue archive hololive',
    '游戏IP',
    '500+',
    500,
    94,
    '[{"title":"日本冬漫展 Comiket 109 企业展位看点汇总：《崩铁》《绝区零》《蔚蓝档案》与 hololive 齐聚","url":"https://www.famitsu.com/article/202612/98462","source":"ファミ通","snippet":"Famitsu rounds up Comiket 109 corporate booth highlights featuring Honkai: Star Rail, Zenless Zone Zero, Blue Archive, and hololive, trending on Google Trends JP."}]',
    'ファミ通',
    'published',
    'trend_20261226_0000_comiket_109_corporate_booths_c109_lineup',
    '2026-12-26T00:19:00.000Z',
    '2026-12-26T00:19:00.000Z',
    '2026-12-26T00:19:00.000Z'
  ),
  (
    'tt_20261226_0000_us_christmas_winter_storm_flights_power_outages',
    '2026-12-26:US:us-christmas-winter-storm-flights-power-outages',
    'US',
    'us-christmas-winter-storm-flights-power-outages',
    'us christmas day winter storm cancels over 400 flights leaves thousands without power',
    '极端天气',
    '500+',
    500,
    95,
    '[{"title":"Over 400 flights canceled and thousands without power as winter storms hit on Christmas Day","url":"https://www.nbcnews.com/news/us-news/flights-canceled-thousands-power-storms-christmas-day-rcna616400","source":"NBC News","snippet":"Severe winter storms across the US on Christmas Day canceled over 400 flights and knocked out power for thousands, trending on Google Trends US."}]',
    'NBC News',
    'published',
    'trend_20261226_0000_us_christmas_winter_storm_flights_power_outages',
    '2026-12-26T00:20:00.000Z',
    '2026-12-26T00:20:00.000Z',
    '2026-12-26T00:20:00.000Z'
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
