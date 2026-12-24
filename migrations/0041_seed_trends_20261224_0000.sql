-- Idempotent seed migration for 2026-12-24 00:00 UTC batch of 20 AI-polished Chinese trend posts
-- Authored by official_trends, synced with post_tags, trend_topics, topic_stats, and users.posts_count

-- 1. Seed 20 trend posts into posts table (idempotent via INSERT OR IGNORE)
INSERT OR IGNORE INTO posts (
  id,
  author_id,
  content,
  image_url,
  images_json,
  tags_json,
  likes_count,
  comments_count,
  created_at,
  updated_at
)
VALUES
  (
    'trend_20261224_0000_chatgpt_retires_gpt_5_6_sol_and_terra_codex',
    'official_trends',
    'ChatGPT 今日正式下线 GPT-5.6 Sol！Work 与 Codex 同步退役 Terra，旧模型工作流迁移迎来大考'
      || char(10) || char(10)
      || '据 Notebookcheck 报道，OpenAI 于太平洋时间 12 月 23 日上午 10 点起正式在 ChatGPT 中退役 GPT-5.6 Sol 模型，同时将 GPT-5.6 Terra 从 Work 与 Codex 环境中下线。本次调整覆盖 Plus、Pro、Business 及 Enterprise 全线付费订阅用户，既有 Codex 会话将被自动无缝切换至 GPT-6.2 Sol。'
      || char(10) || char(10)
      || '深度观察：模型生命周期越来越短，正在成为 AI 原生工程团队必须直面的「隐性技术债」。相比传统软件 API 的严格语义化版本控制（SemVer），大模型的升级往往伴随着提示词敏感度漂移、工具调用格式微调与推理风格变化——许多团队围绕 GPT-5.6 系列打磨了数月的 System Prompt、评测基准与自动化 Codex 工作流，一旦底层模型被强制替换，输出一致性就可能出现微妙波动。成熟的企业级 AI 架构需要尽早引入「模型抽象层 + 自动化回归评测集（Eval Suite）」，在模型退役倒计时前就完成跨版本基线对比，而不是等到下线当日被动救火。'
      || char(10) || char(10)
      || '讨论引导：当常用主力模型宣布下线并自动切换至新版本时，你的提示词或自动化脚本有没有出现过「反而变难用」的回归问题？你平时会为关键 AI 工作流保留哪些版本快照和回归测试用例？'
      || char(10) || char(10)
      || '#OpenAI #ChatGPT #Codex #大模型治理'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Notebookcheck: https://www.notebookcheck.net/ChatGPT-retires-GPT-5-6-Sol-today-What-to-save-before-it-goes.1486925.0.html',
    'https://www.notebookcheck.net/fileadmin/Notebooks/News/_nc5/chatgpt-gpt56-teaser.jpg',
    '[{"url":"https://www.notebookcheck.net/fileadmin/Notebooks/News/_nc5/chatgpt-gpt56-teaser.jpg","alt":"ChatGPT 正式下线 GPT-5.6 Sol 与 Codex 迁移提示配图"}]',
    '["OpenAI","ChatGPT","Codex","大模型治理"]',
    0,
    0,
    '2026-12-24T00:01:00.000Z',
    '2026-12-24T00:01:00.000Z'
  ),
  (
    'trend_20261224_0000_sam_altman_proposes_new_federal_ai_safety_agency',
    'official_trends',
    'Sam Altman 公开呼吁设立全新美国联邦 AI 安全机构：直言前沿模型「在某些重要方面已比人类更聪明」'
      || char(10) || char(10)
      || '据 TechCrunch 报道，OpenAI CEO Sam Altman 在社交平台 X 发文表示，当前前沿 AI 模型已经在若干关键维度超越人类智能水平，因此 AI 安全问题亟需美国联邦政府的专项介入。他呼吁设立一个全新的独立联邦监管机构，在防范系统性前沿风险的同时，确保人工智能带来的生产力红利能够普惠更广泛的公众。'
      || char(10) || char(10)
      || '深度观察：头部 AI 实验室掌门人主动呼吁「设立专门联邦监管机构」，在科技史上既是安全预警，也是经典的制度博弈。从治理角度看，前沿模型在网络安全、生物化学与自主智能体协作上的能力外溢，确实超出了单一企业自律与现有行业法规的覆盖边界；但从产业竞争视角看，高门槛的联邦牌照、算力审计与强制安全评估标准，也极易引发「监管俘获（Regulatory Capture）」争议——拥有雄厚法务与合规团队的巨头能够轻松消化成本，而开源社区与中小初创实验室却可能被挡在门外。如何设计分级监管与开源豁免机制，将决定未来 AI 生态的创新活力。'
      || char(10) || char(10)
      || '讨论引导：你认为成立类似 FDA 或 FAA 的专门联邦 AI 安全机构是防范高危风险的必要之举，还是会演变为大厂抬高行业准入门槛、压制开源模型的工具？'
      || char(10) || char(10)
      || '#AI治理 #SamAltman #OpenAI #人工智能安全'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- TechCrunch: https://techcrunch.com/2026/12/23/sam-altman-proposes-a-new-federal-agency-says-ai-safety-requires-the-attention-of-the-federal-government/',
    'https://techcrunch.com/wp-content/uploads/2026/11/GettyImages-2305723022.jpg?w=594',
    '[{"url":"https://techcrunch.com/wp-content/uploads/2026/11/GettyImages-2305723022.jpg?w=594","alt":"OpenAI CEO Sam Altman 呼吁设立美国联邦 AI 安全监管机构配图"}]',
    '["AI治理","SamAltman","OpenAI","人工智能安全"]',
    0,
    0,
    '2026-12-24T00:02:00.000Z',
    '2026-12-24T00:02:00.000Z'
  ),
  (
    'trend_20261224_0000_tesla_delivers_first_cybercab_private_customer',
    'official_trends',
    '无方向盘、无踏板真交车了！特斯拉向外部私人买家交付首台 Cybercab，监管合规调查仍在进行'
      || char(10) || char(10)
      || '据 TechCrunch 报道，Elon Musk 宣布特斯拉已完成首台双座、无方向盘且无踏板的全自动驾驶电动车 Cybercab 向外部私人客户的正式交付。值得注意的是，尽管车辆已经交到首位私人车主手中，美国联邦监管机构目前仍在就该车型是否满足现行机动车安全标准展开调查。'
      || char(10) || char(10)
      || '深度观察：把彻底取消物理方向盘与刹车踏板的车型直接交付给私人消费者，特斯拉此举将「纯视觉端到端自动驾驶」与「传统车规级 FMVSS 合规框架」之间的冲突推向了最前线。过去 Robotaxi 试点主要以车队运营方为主体，事故责任、远程接管、车端健康监测与定期标定都由专业运维团队兜底；一旦进入私人持有场景，软硬件冗余失效、极端天气下的感知退化、以及车险与事故归责体系都将面临前所未有的法律与工程考验。如果特斯拉能在监管博弈中跑通无人工操控装置的私人上路先例，整车电子电气架构与出行商业模式都将被彻底重写。'
      || char(10) || char(10)
      || '讨论引导：如果价格合适，你敢买一台完全没有方向盘和刹车踏板的私人自动驾驶汽车吗？在极端路况或系统降级时，没有物理接管手段是否会成为你的心理红线？'
      || char(10) || char(10)
      || '#特斯拉 #Cybercab #自动驾驶 #智能汽车'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- TechCrunch: https://techcrunch.com/2026/12/23/tesla-delivers-its-first-cybercab-to-a-private-customer/',
    'https://techcrunch.com/wp-content/uploads/2026/09/tesla-cybercab-open.jpg?resize=1200,856',
    '[{"url":"https://techcrunch.com/wp-content/uploads/2026/09/tesla-cybercab-open.jpg?resize=1200,856","alt":"特斯拉无方向盘无踏板全自动驾驶 Cybercab 开启车门实车图"}]',
    '["特斯拉","Cybercab","自动驾驶","智能汽车"]',
    0,
    0,
    '2026-12-24T00:03:00.000Z',
    '2026-12-24T00:03:00.000Z'
  ),
  (
    'trend_20261224_0000_inside_anthropic_ai_agents_run_the_show',
    'official_trends',
    '深入 Anthropic 内部：数万 AI Agent 接管日常研发与运转，人类工程师正加速转向监督与异常处理'
      || char(10) || char(10)
      || '据 TechCrunch 综合多位内部员工访谈及两份嵌入式独立研究员报告报道，作为首家上市的前沿 AI 实验室，Anthropic 内部日常研发与业务流转已高度依赖数以万计的 AI 智能体驱动。在这种高密度自动化环境下，人类员工的核心工作正在快速转变为任务拆解、输出评审、方向校准以及追赶并兜底 AI 产生的复杂边界异常。'
      || char(10) || char(10)
      || '深度观察：Anthropic 内部呈现的图景，几乎就是未来「Agentic 原生科技公司」的提前预演。当一个组织里的并发智能体数量达到数万级别，系统的瓶颈就不再是代码编写速度或文档产出量，而是「人类的注意力带宽与验收吞吐率」——即所谓的 Review Bottleneck（评审瓶颈）。当 AI 每天生成海量 PR、实验分支与运维工单时，如果缺乏严格的形式化验证、自动化沙箱回放、分层权限隔离和可追溯审计日志，人类监督者很容易陷入「橡皮图章式审批」的疲劳陷阱。未来的工程管理学，核心不再是管人写代码，而是设计高信噪比的「人机协同控制面」。'
      || char(10) || char(10)
      || '讨论引导：当团队里 AI Agent 生成的代码与方案远远超过人类精细审阅的速度时，你觉得最该优先建设哪项工程基建？你是否已经感受到「审查 AI 产出比自己写还累」的体验？'
      || char(10) || char(10)
      || '#Anthropic #AIAgent #软件工程 #组织变革'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- TechCrunch: https://techcrunch.com/2026/12/23/inside-anthropic-ai-agents-run-the-show-and-humans-try-to-catch-up/',
    'https://techcrunch.com/wp-content/uploads/2023/09/53202070940_ea57312b1a_k.jpg?resize=1200,800',
    '[{"url":"https://techcrunch.com/wp-content/uploads/2023/09/53202070940_ea57312b1a_k.jpg?resize=1200,800","alt":"Anthropic 内部大规模部署 AI 智能体协作场景报道配图"}]',
    '["Anthropic","AIAgent","软件工程","组织变革"]',
    0,
    0,
    '2026-12-24T00:04:00.000Z',
    '2026-12-24T00:04:00.000Z'
  ),
  (
    'trend_20261224_0000_palo_alto_networks_acquire_terra_security',
    'official_trends',
    '斥资约 5.5 亿美元！Palo Alto Networks 宣布收购以色列 AI 安全初创公司 Terra Security'
      || char(10) || char(10)
      || '据 TechCrunch 报道，网络安全巨头 Palo Alto Networks 正式宣布收购以色列 AI 安全初创企业 Terra Security，据以色列财经媒体 Calcalist 披露交易估值约为 5.5 亿美元。Terra Security 主打 AI 驱动的持续性自动化渗透测试能力，旨在帮助企业在自动化 AI 黑客发掘并利用业务漏洞之前，抢先完成攻击面验证与闭环修复。'
      || char(10) || char(10)
      || '深度观察：这笔 5.5 亿美元的并购精准踩中了当前企业网安架构从「周期性合规扫描」向「持续自动化红蓝对抗（Continuous Threat Exposure Management）」演进的拐点。传统的年度人工渗透测试不仅昂贵，而且在微服务每日高频发版的节奏下，报告刚出炉就已经过时；与此同时，基于大模型的攻击智能体却能 7x24 小时低成本地组合业务逻辑漏洞。Palo Alto Networks 将 Terra Security 纳入平台化安全版图，意味着大型安全厂商正加速把「自主渗透测试智能体」直接嵌入 CI/CD 与生产运行时的防护闭环，以机器速度对抗机器速度。'
      || char(10) || char(10)
      || '讨论引导：在高频迭代的微服务与 AI 应用架构下，你所在的团队目前主要依赖传统 SAST/DAST 扫描，还是已经开始引入 AI 自动化渗透测试？你最担心自动化红队工具在生产环境中带来哪些副作用？'
      || char(10) || char(10)
      || '#网络安全 #AI安全 #PaloAltoNetworks #科技并购'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- TechCrunch: https://techcrunch.com/2026/12/23/palo-alto-networks-to-acquire-terra-security-to-tackle-ai-security-threats/',
    'https://techcrunch.com/wp-content/uploads/2025/07/GettyImages-2215666246.jpg?resize=1200,800',
    '[{"url":"https://techcrunch.com/wp-content/uploads/2025/07/GettyImages-2215666246.jpg?resize=1200,800","alt":"Palo Alto Networks 收购以色列 AI 安全初创公司 Terra Security 配图"}]',
    '["网络安全","AI安全","PaloAltoNetworks","科技并购"]',
    0,
    0,
    '2026-12-24T00:05:00.000Z',
    '2026-12-24T00:05:00.000Z'
  ),
  (
    'trend_20261224_0000_anthropic_oss_scanner_21337_open_source_bugs_fixed',
    'official_trends',
    'AI 代码审计战果惊人：Anthropic 披露开源维护者已修复 OSS Scanner 发现的 21,337 个漏洞'
      || char(10) || char(10)
      || '据 The Hacker News 报道，Anthropic 发布了升级版开源安全扫描工具 OSS Scanner，并披露自 2026 年 10 月推出以来，全球开源项目维护者已累计修复该工具报告的 21,337 个安全缺陷，其中包括高达 4,378 个高危及严重级别漏洞，覆盖大量关键基础开源组件。'
      || char(10) || char(10)
      || '深度观察：短短数月推动两万余个真实漏洞落地修复，证明结合上下文语义推理的 AI 代码审计已经跨越了「高误报玩具」的阶段，开始对全球软件供应链产生实质性清洗效应。但硬币的另一面同样值得开源社区警惕：随着 AI 扫描工具的普及，开源维护者正面临前所未有的「漏洞分诊海啸（Triage Fatigue）」。真正高质量的 AI 安全工具不应只停留在批量提交 Issue，更需要具备极低的误报率、自带可复现的最小 PoC 单元测试、以及符合项目编码规范的补丁建议，否则很容易把原本就人手紧缺的开源维护者彻底压垮。'
      || char(10) || char(10)
      || '讨论引导：作为开源项目维护者或核心贡献者，你更欢迎 AI 安全工具直接提交带复现单测的修复 PR，还是更担心大量半真半假的 AI 漏洞报告淹没社区精力？'
      || char(10) || char(10)
      || '#开源安全 #Anthropic #漏洞挖掘 #供应链安全'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- The Hacker News: https://thehackernews.com/2026/12/anthropic-says-open-source-maintainers.html',
    'https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEjuZv_Vw8WsU21XLRTAXnt8GLdDb3j9ln9Qs5GCPPuLR2wQWbeRxhoyMh9rBhqYz65Md_gPVHucgVeeCgk-zmyV2f3aWXd6cd2XbALPIe5xa-CTbdMsBfVwjAebkU_x4l451Xwm03CeONGPzUY24OkNqdkDg2zpxyCLm-6e-v1h_NC9WdolKsmvAiDN3l-A/s1700-nu-rw-lo-l85-e365/oss-scanner.jpg',
    '[{"url":"https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEjuZv_Vw8WsU21XLRTAXnt8GLdDb3j9ln9Qs5GCPPuLR2wQWbeRxhoyMh9rBhqYz65Md_gPVHucgVeeCgk-zmyV2f3aWXd6cd2XbALPIe5xa-CTbdMsBfVwjAebkU_x4l451Xwm03CeONGPzUY24OkNqdkDg2zpxyCLm-6e-v1h_NC9WdolKsmvAiDN3l-A/s1700-nu-rw-lo-l85-e365/oss-scanner.jpg","alt":"Anthropic OSS Scanner 助力开源社区修复超两万个漏洞配图"}]',
    '["开源安全","Anthropic","漏洞挖掘","供应链安全"]',
    0,
    0,
    '2026-12-24T00:06:00.000Z',
    '2026-12-24T00:06:00.000Z'
  ),
  (
    'trend_20261224_0000_mongodb_ops_manager_critical_password_reset_flaw',
    'official_trends',
    'MongoDB Ops Manager 曝严重未授权漏洞：开启自助注册时，攻击者可直接重置全局管理员密码'
      || char(10) || char(10)
      || '据 The Hacker News 报道，数据库运维管理平台 MongoDB Ops Manager 披露一处严重级别安全漏洞。在实例启用自助注册（Self-Registration）配置的场景下，完全未经身份认证的远程攻击者可直接篡改任意本地账户的密码，甚至包括掌握最高控制权的 Global Owner（全局所有者）账号。'
      || char(10) || char(10)
      || '深度观察：数据库运维控制面（Control Plane）一旦失守，危害往往远大于单个业务库被拖库——攻击者拿到的不只是数据读写权限，而是整个集群的备份下载、节点拓扑变更、审计日志清空与横向凭证分发能力。这起漏洞再次暴露了企业基础设施中两个高频隐患：一是在内部运维平台上为了图省事保留了本该禁用的「本地密码登录 + 自助注册」入口，未能强制收拢到企业级 SSO/OIDC 与 MFA 体系；二是管理面网络边界不够严密，未做到严格的零信任内网隔离。建议所有使用自建 Ops Manager 的团队第一时间核查版本补丁，并彻底关闭非必要的自助注册开关。'
      || char(10) || char(10)
      || '讨论引导：在你们的数据库运维管控平台（如 Ops Manager、RDS 控制台、DMS）上，是否已经彻底禁用了本地密码与自助注册？针对最高权限管理员账号，你们采用了哪些额外防护手段？'
      || char(10) || char(10)
      || '#网络安全 #MongoDB #数据库安全 #运维安全'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- The Hacker News: https://thehackernews.com/2026/12/critical-mongodb-ops-manager-flaw-lets.html',
    'https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEjDAp3AjT6ltxu-JJd8fd0IeufuUEvDNng8oMM14ZygGock-WHHopgyFB_YQww1C_8wKDfr1XGsF6dqTWbplTSus_Cf2QzFegwAF7M5s6NddyuvSmig8M7jXZOuzJ9AslnqJRbkIzqoLD-RBAXCInUSh4250_A5PdU12LxgaRksieFkLUSDBsSSfS6snTU/s1700-nu-rw-lo-l85-e365/mongodb.jpg',
    '[{"url":"https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEjDAp3AjT6ltxu-JJd8fd0IeufuUEvDNng8oMM14ZygGock-WHHopgyFB_YQww1C_8wKDfr1XGsF6dqTWbplTSus_Cf2QzFegwAF7M5s6NddyuvSmig8M7jXZOuzJ9AslnqJRbkIzqoLD-RBAXCInUSh4250_A5PdU12LxgaRksieFkLUSDBsSSfS6snTU/s1700-nu-rw-lo-l85-e365/mongodb.jpg","alt":"MongoDB Ops Manager 高危未授权密码重置漏洞安全预警配图"}]',
    '["网络安全","MongoDB","数据库安全","运维安全"]',
    0,
    0,
    '2026-12-24T00:07:00.000Z',
    '2026-12-24T00:07:00.000Z'
  ),
  (
    'trend_20261224_0000_grafana_patches_critical_sql_expressions_rce',
    'official_trends',
    '仅凭只读 Viewer 权限就能打崩或 RCE！Grafana 紧急修复 SQL Expressions 严重漏洞'
      || char(10) || char(10)
      || '据 The Hacker News 报道，可观测性与监控可视化平台开发商 Grafana Labs 已发布紧急安全更新，修复存在于 Grafana SQL Expressions 功能中的严重漏洞。攻击者只需拥有最低层级的只读 Viewer 账号权限，即可构造恶意表达式导致服务端进程崩溃，甚至直接以 Grafana 操作系统进程权限执行任意代码。'
      || char(10) || char(10)
      || '深度观察：这起漏洞打破了许多团队对「只读 Viewer 账号天然无害」的惯性认知。在现代可观测性平台里，为了让用户更灵活地做多数据源联合查询与指标变换，平台往往会在服务端内嵌功能强大的查询解析器、表达式引擎或内存 SQL 引擎；一旦这类引擎缺乏严格的沙箱隔离（如独立非特权进程、资源配额与系统调用白名单），原本面向只读角色的查询接口就可能演变成直达宿主机的 RCE 跳板。由于 Grafana 实例通常集中保存了大量 Prometheus、数据库、云监控 API Token 与告警 Webhook 密钥，一旦被拿下就是内网横向渗透的「超级枢纽」，务必尽快升级并审计 Viewer 账号范围与匿名访问配置。'
      || char(10) || char(10)
      || '讨论引导：很多公司为了方便业务方看大盘，会给全员开放 Grafana 的 Viewer 甚至匿名只读权限。面对这次 SQL Expressions 高危漏洞，你们准备如何收紧监控大盘的权限与网络暴露面？'
      || char(10) || char(10)
      || '#Grafana #可观测性 #网络安全 #漏洞修复'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- The Hacker News: https://thehackernews.com/2026/12/grafana-patches-critical-sql.html',
    'https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEgEO8WRdCTZoeeenkxoAL7mi1mp_PdB4O58c0nYj-mCTm8omixTOP1rGVo_ttvQ_Fd_djlc-OowxNIu5uhRS20xHE52M_Gvf1iPmj83EOmg-8HyZhyMtqk9E0Mz_V7BLbqWTQ3j67q2TcRE6gGZ6yM3UWvzkoBD8imhgFnrijyJoEXFyH0N5QoldPArb_k/s1700-nu-rw-lo-l85-e365/grafana.jpg',
    '[{"url":"https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEgEO8WRdCTZoeeenkxoAL7mi1mp_PdB4O58c0nYj-mCTm8omixTOP1rGVo_ttvQ_Fd_djlc-OowxNIu5uhRS20xHE52M_Gvf1iPmj83EOmg-8HyZhyMtqk9E0Mz_V7BLbqWTQ3j67q2TcRE6gGZ6yM3UWvzkoBD8imhgFnrijyJoEXFyH0N5QoldPArb_k/s1700-nu-rw-lo-l85-e365/grafana.jpg","alt":"Grafana 修复 SQL Expressions 严重安全漏洞公告配图"}]',
    '["Grafana","可观测性","网络安全","漏洞修复"]',
    0,
    0,
    '2026-12-24T00:08:00.000Z',
    '2026-12-24T00:08:00.000Z'
  ),
  (
    'trend_20261224_0000_dnssec_flaw_tricks_bind_knot_powerdns_resolvers',
    'official_trends',
    'DNSSEC 信任链现验证缺陷！BIND、Knot Resolver 与 PowerDNS Recursor 可被欺骗认证伪造解析记录'
      || char(10) || char(10)
      || '据 The Hacker News 报道，最新安全测试披露了一处影响广泛的 DNSSEC 验证逻辑缺陷。该漏洞波及 BIND、Knot Resolver 以及 PowerDNS Recursor 三大主流递归 DNS 解析器，允许攻击者针对不存在的父区域（Non-existent Parent Zone）域名注入伪造的解析地址，并诱使解析器错误地将其标记为「已通过 DNSSEC 密码学认证」。'
      || char(10) || char(10)
      || '深度观察：DNSSEC 的设计初衷正是通过自顶向下的密码学签名链，彻底终结 DNS 缓存投毒与中间人劫持。然而此次三大主流实现同时中招，深刻折射出互联网底层协议「规范复杂度远超工程直觉」的顽疾——尤其是涉及不存在证明（NSEC/NSEC3）、区域委托切割（Zone Cut）与父子域空非终端（Empty Non-Terminal）等边缘状态机时，细微的逻辑分歧就足以击穿整条信任链。对于自建递归 DNS 的运营商、云厂商及大型企业基础架构团队而言，除了立即规划三大解析器的安全版本升级，更应坚持纵深防御理念：切勿将 DNSSEC 视为应用层 TLS 证书校验或双向认证的替代品。'
      || char(10) || char(10)
      || '讨论引导：你的生产环境目前自建了 BIND、Unbound 还是 PowerDNS 递归解析服务？在面对 DNSSEC 这类底层基础设施协议漏洞时，你们通常如何做到灰度和零中断升级？'
      || char(10) || char(10)
      || '#DNSSEC #网络安全 #基础架构 #互联网协议'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- The Hacker News: https://thehackernews.com/2026/12/dnssec-flaw-let-attackers-trick-major.html',
    'https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEgKSCynIuNbXm-43phJhhIp1x-kJKrVoGSNt_cBiygzxv_7lkYzNb973NSjSIv6HBkVp0A03EjYpmtiGQmeyyBoMALYS4nttM1XGqFHudwQACBZfXQEfxN9AIrVfCT5Wv5h-Y8Oa1p4vgDsK8Ee8The2CFaTg97P98VB3xEAxUMPKGmoDyDgAzNbJolW2I/s1700-nu-rw-lo-l85-e365/dnssec.jpg',
    '[{"url":"https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEgKSCynIuNbXm-43phJhhIp1x-kJKrVoGSNt_cBiygzxv_7lkYzNb973NSjSIv6HBkVp0A03EjYpmtiGQmeyyBoMALYS4nttM1XGqFHudwQACBZfXQEfxN9AIrVfCT5Wv5h-Y8Oa1p4vgDsK8Ee8The2CFaTg97P98VB3xEAxUMPKGmoDyDgAzNbJolW2I/s1700-nu-rw-lo-l85-e365/dnssec.jpg","alt":"DNSSEC 验证漏洞影响三大主流 DNS 解析器安全警示配图"}]',
    '["DNSSEC","网络安全","基础架构","互联网协议"]',
    0,
    0,
    '2026-12-24T00:09:00.000Z',
    '2026-12-24T00:09:00.000Z'
  ),
  (
    'trend_20261224_0000_548_linux_kernel_cves_land_in_one_day',
    'official_trends',
    '单日暴增 548 个 CVE！Linux 内核集中披露大批漏洞，含潜伏 14 年的 TUN 驱动内存泄露缺陷'
      || char(10) || char(10)
      || '据 The Hacker News 报道，Linux 内核项目在单日内集中公布了高达 548 个 CVE 漏洞编号，数量比此前两周的总和还高出 71%。在这批集中披露的缺陷中，甚至包含一处已潜伏长达 14 年之久的 TUN 虚拟网络驱动漏洞，可允许本地攻击者借此读取敏感内核内存信息。'
      || char(10) || char(10)
      || '深度观察：单日涌现 548 个 CVE 并不意味着 Linux 内核一夜之间变得千疮百孔，很大程度上源于 Linux 内核社区成为官方 CNA（CVE 编号机构）后，将大量原本随 Stable 分支静默修复的内存越界、UAF 与竞态 Bug 全面纳入了规范化编号与批量披露流程。然而，这给企业安全运营与容器云平台带来了实实在在的新挑战：传统的「逐条人工评估 CVE 严重度」模式已彻底失效。面对日均数十上百条内核 CVE，基础设施团队必须转向「不可变镜像 + 定期跟随 LTS 内核小版本滚动重建节点 + eBPF/seccomp 收窄攻击面」的现代运维范式，尤其要重点防范潜伏多年的网络驱动漏洞被用于多租户容器逃逸。'
      || char(10) || char(10)
      || '讨论引导：面对 Linux 内核成为 CNA 后动辄单日几百条的 CVE 通告，你们团队目前是如何做内核漏洞优先级分诊和集群滚动升级的？容器宿主机一般多久统一升一次内核小版本？'
      || char(10) || char(10)
      || '#Linux #内核安全 #CVE #云原生运维'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- The Hacker News: https://thehackernews.com/2026/12/548-linux-kernel-cves-land-in-one-day.html',
    'https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEjGvqn6S_IkpV5t-PU3-D4jnqFEr7rWpPTO4Mv-cmlQikqf6Gq2AMEZ1LMuwTBL4dhHlC7bU_I77tG0eBl-NeBdDFmtSgOdvcz8l0_2QKmSOiAFtSkrU3g9DWOWCeZITVbbTkiltmd8Do2nkZiUVel1Jw9F7a7hDc6nOoQixPDYaWp98LdP63euPhNNhVo/s1700-nu-rw-lo-l85-e365/linux-kernel.jpg',
    '[{"url":"https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEjGvqn6S_IkpV5t-PU3-D4jnqFEr7rWpPTO4Mv-cmlQikqf6Gq2AMEZ1LMuwTBL4dhHlC7bU_I77tG0eBl-NeBdDFmtSgOdvcz8l0_2QKmSOiAFtSkrU3g9DWOWCeZITVbbTkiltmd8Do2nkZiUVel1Jw9F7a7hDc6nOoQixPDYaWp98LdP63euPhNNhVo/s1700-nu-rw-lo-l85-e365/linux-kernel.jpg","alt":"Linux 内核单日集中公布 548 个 CVE 漏洞安全播报配图"}]',
    '["Linux","内核安全","CVE","云原生运维"]',
    0,
    0,
    '2026-12-24T00:10:00.000Z',
    '2026-12-24T00:10:00.000Z'
  ),
  (
    'trend_20261224_0000_redis_confirms_stolen_dev_credentials_exploited',
    'official_trends',
    '开发环境失守波及扩大！Redis 证实失窃凭证已被用于未授权访问，试探性攻击仍在持续'
      || char(10) || char(10)
      || '据 The Hacker News 报道，知名内存数据库厂商 Redis 正式证实，在上周发生的开发环境入侵事件中被窃取的凭据，已经被攻击者实际用于未授权访问相关系统，并且安全监测显示针对暴露凭据的持续利用尝试目前仍未停歇。'
      || char(10) || char(10)
      || '深度观察：这起事件再次敲响了研发安全领域最老生常谈却最容易失守的警钟——「测试与开发环境绝不是安全法外之地」。在大量科技公司的日常工程实践中，为了提升联调效率，开发环境里常常沉淀着权限过宽的静态 API Key、长期有效的云服务 Access Key、甚至是与预发/生产环境复用账号体系的凭证。一旦攻击者突破防护相对薄弱的 Dev 环境，就能借由这些长效密钥迅速展开自动化撞库与横向试探。治本之策在于全面淘汰静态长效密钥，推行基于 OIDC 的短时效动态凭证（Short-lived Credentials）、严格执行 Dev/Prod 身份与网络双隔离，并在事件发生后具备「一键全链路强制轮换」的应急能力。'
      || char(10) || char(10)
      || '讨论引导：在你们的研发流程中，开发环境（Dev/Staging）与生产环境的密钥和身份体系是否做到了彻底物理/逻辑隔离？你们目前有没有用上无静态密钥的 OIDC 联合身份认证？'
      || char(10) || char(10)
      || '#Redis #凭证泄露 #DevSecOps #零信任安全'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- The Hacker News: https://thehackernews.com/2026/12/redis-confirms-stolen-credentials-were.html',
    'https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEhwu9JBtJ4Zy24fZbnYtgzJjOPoUXvEjB72KAFKGaYOm2EtXFyxYXH2QJ39-_4wSjsFICl7NrRAJz0oXR8qBYc233EeXTOZmXL_lSxMEEl45LBqfCMMgcjXtX49OpUekrjff-_CNsD7Zq9gGhU2GdszlCVwSWYr-OwXlE9vRYDxRtBDU-P1mUsWbnLPpOQ/s1700-nu-rw-lo-l85-e365/redis-hack.jpg',
    '[{"url":"https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEhwu9JBtJ4Zy24fZbnYtgzJjOPoUXvEjB72KAFKGaYOm2EtXFyxYXH2QJ39-_4wSjsFICl7NrRAJz0oXR8qBYc233EeXTOZmXL_lSxMEEl45LBqfCMMgcjXtX49OpUekrjff-_CNsD7Zq9gGhU2GdszlCVwSWYr-OwXlE9vRYDxRtBDU-P1mUsWbnLPpOQ/s1700-nu-rw-lo-l85-e365/redis-hack.jpg","alt":"Redis 证实开发环境被盗凭证遭未授权访问安全事件配图"}]',
    '["Redis","凭证泄露","DevSecOps","零信任安全"]',
    0,
    0,
    '2026-12-24T00:11:00.000Z',
    '2026-12-24T00:11:00.000Z'
  ),
  (
    'trend_20261224_0000_scylladb_cloud_breach_deleted_jenkins_credentials',
    'official_trends',
    '已从 Jenkins 删除的密钥竟被二次攻破！ScyllaDB 云入侵复盘暴露「凭据吊销盲区」'
      || char(10) || char(10)
      || '据 The Hacker News 援引应急响应机构 NebuSec 的最新复盘报告报道，此前入侵 Scylla Cloud 的攻击者之所以能够「杀回马枪」再次潜入系统，竟然利用了一组 ScyllaDB 已经从 Jenkins 构建服务器中删除、但在下游认证端依然保持有效状态的被盗凭据。'
      || char(10) || char(10)
      || '深度观察：这是教科书级别的「删配置 ≠ 吊销凭证」安全误区。许多运维和研发同学在排查泄露风险时，习惯性地把 CI/CD 工具（如 Jenkins Credentials、GitHub Secrets、环境变量文件）里的密钥一删了之，却忽略了一个基本事实：攻击者早在你删除之前就已经把明文拷贝带走了；只要签发该密钥的上游 IAM、数据库账号、云 Token 或 SSH Authorized Keys 没有执行真正的吊销（Revoke）与轮换（Rotate），这把钥匙在外部依然畅通无阻。成熟的密钥治理需要建立「凭据血缘台账（Secret Inventory）」，记录每一枚密钥的签发源头、消费方与过期策略，确保应急清理始终从上游签发端动手。'
      || char(10) || char(10)
      || '讨论引导：在排查 CI/CD 密钥泄露或人员离职交接时，你们团队有没有一套确保「上游签发端彻底吊销 + 生效验证」的标准化 Checklist？你见过最隐蔽的僵尸密钥藏在哪里？'
      || char(10) || char(10)
      || '#ScyllaDB #Jenkins #密钥治理 #应急响应'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- The Hacker News: https://thehackernews.com/2026/12/scylla-attacker-got-back-in-using.html',
    'https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEg9BYLKcoVpejTNfxdyqTT0AvgH-HdJC_5lS5ovRqLran5O-mUfHlcgdN47BL6fZ1wAGQKzg8ldHT2nmlQqpOQqlTxGGV4_PSlNa3At9Yhya2ZAQXUmF32snkseGbI02pJaA8z_3m7tVHbbkqnBy7QEUz3y6Nv8SX6omlPekafj8LdKeCuoV7fvOY-3Pps/s1700-nu-rw-lo-l85-e365/scylladb.jpg',
    '[{"url":"https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEg9BYLKcoVpejTNfxdyqTT0AvgH-HdJC_5lS5ovRqLran5O-mUfHlcgdN47BL6fZ1wAGQKzg8ldHT2nmlQqpOQqlTxGGV4_PSlNa3At9Yhya2ZAQXUmF32snkseGbI02pJaA8z_3m7tVHbbkqnBy7QEUz3y6Nv8SX6omlPekafj8LdKeCuoV7fvOY-3Pps/s1700-nu-rw-lo-l85-e365/scylladb.jpg","alt":"ScyllaDB 云入侵复盘暴露已删 Jenkins 密钥未吊销盲区配图"}]',
    '["ScyllaDB","Jenkins","密钥治理","应急响应"]',
    0,
    0,
    '2026-12-24T00:12:00.000Z',
    '2026-12-24T00:12:00.000Z'
  ),
  (
    'trend_20261224_0000_whatsapp_rolls_out_hybrid_post_quantum_encryption',
    'official_trends',
    '十亿级 IM 迈入抗量子时代！WhatsApp 正式为一对一端到端加密聊天推送混合后量子加密'
      || char(10) || char(10)
      || '据 The Hacker News 报道，Meta 宣布旗下即时通讯应用 WhatsApp 已开始在移动端与网页端面向一对一聊天全面推送混合后量子端到端加密（Hybrid PQE）保护。该升级旨在抵御「先截获、后解密（Harvest Now, Decrypt Later）」的长期威胁，防止今日传输的密文在未来被实用化量子计算机暴力破解。'
      || char(10) || char(10)
      || '深度观察：继 Apple iMessage（PQ3）与 Signal（PQXDH）之后，用户规模超二十亿的 WhatsApp 全面铺开混合后量子加密，标志着抗量子密码学正式从学术标准与政府指引走向全民级消费基础设施。在如此庞大的异构客户端存量下完成加密协议升级，真正的工程难点并不在算法本身，而在于三件事：一是采用「经典椭圆曲线 + 抗量子格密码（Hybrid）」双保险，确保即便新算法日后被发现数学弱点，安全性也不会倒退；二是妥善应对抗量子公钥与密文体积膨胀对弱网握手延迟与多端同步带宽的冲击；三是在新旧版本客户端长期并存的灰度窗口内，保证协议协商既平滑兼容又防降级攻击。'
      || char(10) || char(10)
      || '讨论引导：随着 iMessage、Signal 和 WhatsApp 先后落地混合后量子端到端加密，你觉得国内主流即时通讯和企业协作软件距离默认开启抗量子加密还有多远？'
      || char(10) || char(10)
      || '#WhatsApp #后量子密码 #端到端加密 #隐私安全'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- The Hacker News: https://thehackernews.com/2026/12/whatsapp-begins-rolling-out-hybrid-post.html',
    'https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEi41Fie7giF0gQcCBsD6SHEX8JINQtaXBKyC_u3eSP5RnhttKzW4PXKJy21t3cFTjAaG-y9iXNksx6AM9fSodHXGYQPiWwVc14c63HxPfzRtOkNkivuDz-OQIMmpsND7_De2dTb5IYeyPfbIrCpmP_21EU-KZkawQsBiyf9A2Nm8-qmHe2caFs8ufwUtOc/s1700-nu-rw-lo-l85-e365/whatsapp-post-quantum.jpg',
    '[{"url":"https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEi41Fie7giF0gQcCBsD6SHEX8JINQtaXBKyC_u3eSP5RnhttKzW4PXKJy21t3cFTjAaG-y9iXNksx6AM9fSodHXGYQPiWwVc14c63HxPfzRtOkNkivuDz-OQIMmpsND7_De2dTb5IYeyPfbIrCpmP_21EU-KZkawQsBiyf9A2Nm8-qmHe2caFs8ufwUtOc/s1700-nu-rw-lo-l85-e365/whatsapp-post-quantum.jpg","alt":"WhatsApp 面向移动端与网页端推送混合后量子端到端加密配图"}]',
    '["WhatsApp","后量子密码","端到端加密","隐私安全"]',
    0,
    0,
    '2026-12-24T00:13:00.000Z',
    '2026-12-24T00:13:00.000Z'
  ),
  (
    'trend_20261224_0000_openai_drops_intel_mac_support_chatgpt_codex',
    'official_trends',
    'Intel Mac 时代加速落幕：OpenAI 宣布下月终止对 Intel 芯片版 ChatGPT 与 Codex 客户端的官方支持'
      || char(10) || char(10)
      || '据 9to5Mac 报道，OpenAI 已向桌面端用户发出正式通知，将于下月起停止对基于 Intel 处理器的 Mac 电脑提供 ChatGPT 桌面应用及 Codex 开发客户端的官方支持，后续版本迭代与维护资源将全面聚焦于 Apple Silicon（M 系列芯片）平台。'
      || char(10) || char(10)
      || '深度观察：随着苹果自研芯片切换进入第六个年头，主流 AI 原生桌面工具链正在集体与 x86_64 macOS 告别。对于 OpenAI 这类高频发版的客户端团队而言，放弃维护 Universal Binary（通用二进制）与双架构 CI 打包测试，不仅能直接砍掉可观的构建与 QA 成本，更重要的是可以毫无包袱地利用 Apple Silicon 的统一内存架构、Metal GPU 加速以及端侧轻量模型/语音预处理能力，为 Codex 本地沙箱、代码索引与低延迟多模态交互释放更大空间。对于仍坚守老款 Intel MacBook Pro 的开发者来说，这无疑是又一记明确的换机信号。'
      || char(10) || char(10)
      || '讨论引导：你身边或者自己手上还有仍在主力服役的 Intel 芯片 Mac 吗？面对越来越多 AI 客户端和开发工具转向纯 Apple Silicon 支持，你觉得旧款 Intel Mac 现在最适合用来做什么？'
      || char(10) || char(10)
      || '#OpenAI #AppleSilicon #macOS #开发工具'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- 9to5Mac: https://9to5mac.com/2026/12/23/openai-is-dropping-intel-mac-support-for-chatgpt-and-codex-next-month/',
    'https://9to5mac.com/wp-content/uploads/sites/6/2026/04/chatgpt-red.webp?resize=1200,628',
    '[{"url":"https://9to5mac.com/wp-content/uploads/sites/6/2026/04/chatgpt-red.webp?resize=1200,628","alt":"OpenAI 宣布下月终止 Intel Mac 版 ChatGPT 与 Codex 支持配图"}]',
    '["OpenAI","AppleSilicon","macOS","开发工具"]',
    0,
    0,
    '2026-12-24T00:14:00.000Z',
    '2026-12-24T00:14:00.000Z'
  ),
  (
    'trend_20261224_0000_macos_27_3_scary_privacy_warning_logitech_drivers',
    'official_trends',
    '鼠标驱动为何要读我的照片和信息？macOS 27.3 对罗技外设弹出惊悚权限告警，隐私透明化引热议'
      || char(10) || char(10)
      || '据 9to5Mac 报道，在升级至 macOS 27.3 后，大量罗技（Logitech）鼠标与键盘用户惊讶地收到系统弹出的敏感隐私提示，称罗技配套驱动软件请求或涉及访问用户的照片、信息与浏览历史等私密数据。面对用户恐慌，罗技官方已紧急出面澄清，表示这与操作系统全新强化后的权限告警文案及底层授权机制有关。'
      || char(10) || char(10)
      || '深度观察：这场「惊悚弹窗」风波，本质上是现代操作系统「权限透明化」撞上了外设厂商「全家桶式大驱动」架构的历史遗留矛盾。为了实现跨应用自定义宏、窗口切换识别、快捷截图甚至 AI 语音一键唤醒等花哨功能，外设配套软件往往申请了极高粒度的辅助功能（Accessibility）、输入监控或全盘访问（Full Disk Access）权限；过去系统提示较为含糊，用户随手点允许便不了了之，而 macOS 27.3 把这些宽泛权限背后的真实能力（如理论上可触达照片库或聊天窗口内容）直白地摊在用户面前，自然瞬间引爆信任危机。未来外设软件必须走向「最小权限拆分」，让只想调个 DPI 和滚轮方向的用户不必交出整台电脑的隐私钥匙。'
      || char(10) || char(10)
      || '讨论引导：你会为了自定义鼠标按键或灯光，给外设配套驱动授予「辅助功能」和「输入监控」权限吗？你更喜欢功能大而全的官方驱动，还是支持免驱板载内存/网页改键（如 VIA/WebHID）的外设？'
      || char(10) || char(10)
      || '#macOS #隐私权限 #罗技 #桌面外设'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- 9to5Mac: https://9to5mac.com/2026/12/23/why-macos-27-3-has-a-scary-new-warning-for-logitech-mouse-and-keyboard-users/',
    'https://9to5mac.com/wp-content/uploads/sites/6/2026/09/Logi-MX-Keys.webp?resize=1200,628',
    '[{"url":"https://9to5mac.com/wp-content/uploads/sites/6/2026/09/Logi-MX-Keys.webp?resize=1200,628","alt":"macOS 27.3 对罗技 MX 键鼠配套驱动弹出隐私权限告警配图"}]',
    '["macOS","隐私权限","罗技","桌面外设"]',
    0,
    0,
    '2026-12-24T00:15:00.000Z',
    '2026-12-24T00:15:00.000Z'
  ),
  (
    'trend_20261224_0000_violet_99_dollar_vibe_coding_minimalist_phone',
    'official_trends',
    '99 美元「Vibe Coding 极简手机」Violet 亮相：出厂仅装 6 个应用，其余功能全靠 AI 现写！'
      || char(10) || char(10)
      || '据 Engadget 报道，一款定价仅 99 美元的另类智能手机 Violet 在科技圈引发热议。与传统智能手机动辄塞满应用商店不同，Violet 出厂仅预装了 6 款最基础的核心应用，不再鼓励用户下载海量商业 App，而是引导用户直接通过自然语言「Vibe Coding（氛围编程）」，按需即时生成自己想要的专属小工具。'
      || char(10) || char(10)
      || '深度观察：Violet 把软件界讨论了一整年的「一次性个人软件（Disposable / Malleable Software）」概念，具象化成了一台 99 美元的物理硬件。在传统 App Store 模式下，一个轻量级习惯打卡、汇率换算或个人记账需求，往往要忍受开屏广告、强制注册与月费订阅；而借助生成式 AI，用户只需说一句话就能获得一个无广告、完全贴合个人审美的本地微应用。当然，这种形态的边界同样非常清晰：对于强依赖社交网络效应、复杂外部 API 鉴权、实时地图或金融级支付安全的重型服务，个人现写的小工具无法替代传统 App；此外，AI 现场生成的代码如何做好沙箱隔离、数据持久化与防越权，也是这类设备从极客玩具走向日常工具的关键门槛。'
      || char(10) || char(10)
      || '讨论引导：如果手机里除了微信、地图、支付等少数基础服务外，其他工具类 App 全都改成「用自然语言让 AI 现场生成一个」，你会愿意花 99 美元尝鲜这样的极简手机吗？'
      || char(10) || char(10)
      || '#VibeCoding #AI硬件 #极简手机 #交互创新'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Engadget: https://www.engadget.com/2355340/this-99-phone-comes-with-six-apps-and-lets-you-vibe-code-the-rest/',
    'https://www.engadget.com/img/gallery/this-99-phone-comes-with-six-apps-and-lets-you-vibe-code-the-rest/l-intro-1798041362.jpg',
    '[{"url":"https://www.engadget.com/img/gallery/this-99-phone-comes-with-six-apps-and-lets-you-vibe-code-the-rest/l-intro-1798041362.jpg","alt":"售价 99 美元支持 Vibe Coding 自建微应用的极简手机 Violet 配图"}]',
    '["VibeCoding","AI硬件","极简手机","交互创新"]',
    0,
    0,
    '2026-12-24T00:16:00.000Z',
    '2026-12-24T00:16:00.000Z'
  ),
  (
    'trend_20261224_0000_samsung_display_ces_2027_5200_nit_qd_oled',
    'official_trends',
    '峰值亮度飙升至 5,200 尼特！三星显示预热 CES 2027 新一代 QD-OLED 面板，并首次新增 83 英寸规格'
      || char(10) || char(10)
      || '据 Engadget 报道，三星显示（Samsung Display）提前揭晓了将在 CES 2027 正式亮相的新一代 QD-OLED 电视面板阵容。新面板的峰值亮度较 2026 款的 4,500 尼特大幅跃升约 16%，达到惊人的 5,200 尼特，同时产品线将扩展至四种尺寸，正式补齐此前缺失的 83 英寸超大屏规格。'
      || char(10) || char(10)
      || '深度观察：在高端电视与专业显示赛道上，OLED 阵营长期面对 Mini-LED 最吃亏的两块短板就是「客厅强光下的极限 HDR 亮度」与「80 英寸以上超大尺寸的面板良率与成本」。三星显示此次通过新一代高效率发光材料与热管理叠层优化，将 QD-OLED 峰值亮度推上 5,200 尼特并补齐 83 英寸产品线，不仅大幅缩小了与旗舰 Mini-LED 的高光动态范围差距，还保留了自发光像素级控黑、零光晕与量子点纯色域优势。不过对普通消费者而言，5,200 尼特通常是极小窗口（如 1%~3% APL）下的瞬时峰值，实际观影体验仍高度取决于全屏持续亮度、抗反光涂层以及防烧屏寿命策略。'
      || char(10) || char(10)
      || '讨论引导：如果预算充足、计划给客厅换一台 75~85 英寸的旗舰电视，你会冲超高亮度的 QD-OLED 自发光面板，还是继续站队性价比和全屏亮度更高的 Mini-LED？'
      || char(10) || char(10)
      || '#三星显示 #QDOLED #CES2027 #显示技术'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Engadget: https://www.engadget.com/2355057/samsung-display-bigger-and-brighter-qd-oled-ces-2027/',
    'https://www.engadget.com/img/gallery/samsung-display-teases-bigger-and-brighter-qd-oled-ces-2027/l-intro-1798026288.jpg',
    '[{"url":"https://www.engadget.com/img/gallery/samsung-display-teases-bigger-and-brighter-qd-oled-ces-2027/l-intro-1798026288.jpg","alt":"三星显示预热 CES 2027 5200 尼特新一代 QD-OLED 面板配图"}]',
    '["三星显示","QDOLED","CES2027","显示技术"]',
    0,
    0,
    '2026-12-24T00:17:00.000Z',
    '2026-12-24T00:17:00.000Z'
  ),
  (
    'trend_20261224_0000_grammarly_settles_expert_review_ai_lawsuit',
    'official_trends',
    'AI「专家评审」涉虚假背书争议！Grammarly 同意支付最高 350 万美元达成集体诉讼和解'
      || char(10) || char(10)
      || '据 Engadget 报道，知名写作辅助平台 Grammarly 及其母公司 Superhuman 已同意支付 300 万至 350 万美元，就围绕其 AI 功能「Expert Review（专家评审）」引发的集体诉讼达成和解。此前该功能在向用户输出写作修改建议时，曾标注「受某知名专家启发」，进而引发关于内容真实性、误导性宣传以及名人姓名权与肖像权边界的法律争议。'
      || char(10) || char(10)
      || '深度观察：这起 350 万美元的和解案，给所有热衷于做「名人角色扮演（Persona Prompting）」或「大师视角点评」的生成式 AI 产品团队敲响了一记昂贵的合规警钟。大模型在提示词驱动下模仿某位学者、作家或行业领袖的文风轻而易举，但在商业化产品 UI 中直接挂上真实在世人物的名字并暗示「专家评审」，极易触碰美国公开权（Right of Publicity）与反虚假广告法红线。AI 产品在设计交互话术与功能命名时，必须把「清晰标注机器生成属性」与「避免未经授权的真实人物背书暗示」纳入法务与产品评审的前置检查清单，切忌为了营销噱头埋下集体诉讼雷区。'
      || char(10) || char(10)
      || '讨论引导：你在用 AI 写作、代码评审或商业分析工具时，看到「某某大师风格」或「专家评审」这类包装，是觉得更有参考价值，还是觉得属于过度营销？'
      || char(10) || char(10)
      || '#Grammarly #AI合规 #生成式AI #产品设计'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Engadget: https://www.engadget.com/2354978/grammarly-settle-lawsuit-expert-review-ai-tool/',
    'https://www.engadget.com/img/gallery/grammarly-agrees-to-pay-up-to-3-5-million-to-settle-lawsuit-over-expert-review-ai-tool/l-intro-1798009739.jpg',
    '[{"url":"https://www.engadget.com/img/gallery/grammarly-agrees-to-pay-up-to-3-5-million-to-settle-lawsuit-over-expert-review-ai-tool/l-intro-1798009739.jpg","alt":"Grammarly 就 AI 专家评审功能集体诉讼达成和解配图"}]',
    '["Grammarly","AI合规","生成式AI","产品设计"]',
    0,
    0,
    '2026-12-24T00:18:00.000Z',
    '2026-12-24T00:18:00.000Z'
  ),
  (
    'trend_20261224_0000_spacex_details_ukraine_starlink_restrictions',
    'official_trends',
    '面对美国国会质询，SpaceX 首次详述乌克兰 Starlink 限制机制，并称美国空军曾表态同意'
      || char(10) || char(10)
      || '据 Ars Technica 报道，在面对美国国会的持续质询与调查后，SpaceX 首次公开发布详细声明，说明旗下商业卫星宽带 Starlink 与军用版 Starshield 在乌克兰地区的部署原则及地理围栏限制机制，并明确表示美国空军此前曾对其限制乌克兰将民用 Starlink 终端用于无人机作战通信的举措表示同意。'
      || char(10) || char(10)
      || '深度观察：这起听证与声明背后，暴露的是低轨巨型星座时代「商业通信基础设施与地缘防务边界模糊」的深层治理难题。传统通信卫星由政府或主权电信联盟高度管控，而 SpaceX 凭借高频可回收火箭与软件定义星座，让一家私营商业公司首次掌握了具备全球战略价值的实时通信开关。通过在产品与合同层面把民用 Starlink（严禁武器化、受出口管制约束）与政府专享 Starshield 彻底切分，SpaceX 试图在商业合规风险与防务订单之间划出清晰防火墙；而对各国而言，这也再次凸显了关键空天通信链路自主可控与多供应商冗余的重要性。'
      || char(10) || char(10)
      || '讨论引导：当商业低轨卫星互联网成为跨越国界的关键基础设施，你认为这类系统的使用边界与开关权限应该由企业服务条款决定，还是必须纳入更透明的国际与国家法律框架监管？'
      || char(10) || char(10)
      || '#SpaceX #Starlink #卫星互联网 #科技政策'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Ars Technica: https://arstechnica.com/space/2026/12/facing-congressional-inquiries-spacex-details-its-restrictions-on-starlink-in-ukraine/',
    'https://cdn.arstechnica.net/wp-content/uploads/2025/11/spacex-starshield-1152x648-1763068255.jpg',
    '[{"url":"https://cdn.arstechnica.net/wp-content/uploads/2025/11/spacex-starshield-1152x648-1763068255.jpg","alt":"SpaceX 详述 Starlink 与 Starshield 限制机制回应国会质询配图"}]',
    '["SpaceX","Starlink","卫星互联网","科技政策"]',
    0,
    0,
    '2026-12-24T00:19:00.000Z',
    '2026-12-24T00:19:00.000Z'
  ),
  (
    'trend_20261224_0000_apple_airpods_with_cameras_flagship_ai_device',
    'official_trends',
    '带摄像头的 AirPods 成苹果「旗舰 AI 硬件」？视觉感知随身化路径浮出水面'
      || char(10) || char(10)
      || '据 MacRumors 援引彭博社记者 Mark Gurman 在最新一期 Power On 播客中的分析报道，苹果正将内置微型摄像头的下一代 AirPods 视为旗下核心的「旗舰级 AI 穿戴设备」。通过为耳机引入低功耗视觉感知能力，AirPods 有望实时理解用户所处的物理环境与眼前物体，成为全天候伴随式多模态 AI 交互入口。'
      || char(10) || char(10)
      || '深度观察：横向对比 AI 胸针、智能戒指与智能眼镜，苹果押注「带摄像头的 AirPods」其实是一步极其务实的产品棋。AI 胸针死于「多带一件设备的心理摩擦」，智能眼镜受困于重量、近视配镜门槛与旁观者隐私抵触，而 AirPods 早已拥有数亿用户的全天候无感佩戴习惯、天然靠近人耳的私密语音输出通道以及与 iPhone 的超低功耗无线协同。从工程角度看，这类耳机内置的微型红外/低分辨率传感器大概率并非用于拍照录像，而是做极低功耗的环境语义特征提取、手势识别与空间音频联动，从而在毫秒级功耗预算与电池体积限制下，实现真正的「随身视觉 AI」。'
      || char(10) || char(10)
      || '讨论引导：在「智能眼镜」「AI 胸针/挂坠」和「带微型环境摄像头的 AirPods」这三种 AI 穿戴形态里，你最看好哪一种成为智能手机之后最普及的日常 AI 入口？'
      || char(10) || char(10)
      || '#苹果 #AirPods #AI硬件 #穿戴设备'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- MacRumors: https://www.macrumors.com/2026/12/23/airpods-with-cameras-could-be-flagship-ai-device/',
    'https://images.macrumors.com/t/8wP0Zh_srVooBagLxCHrfzrXWhE=/2000x/article-new/2019/10/airpods-pro-3-hearing-health.jpg',
    '[{"url":"https://images.macrumors.com/t/8wP0Zh_srVooBagLxCHrfzrXWhE=/2000x/article-new/2019/10/airpods-pro-3-hearing-health.jpg","alt":"内置摄像头的 AirPods 作为苹果旗舰 AI 穿戴设备概念配图"}]',
    '["苹果","AirPods","AI硬件","穿戴设备"]',
    0,
    0,
    '2026-12-24T00:20:00.000Z',
    '2026-12-24T00:20:00.000Z'
  );

-- 2. Sync normalized post_tags for the 20 new posts (idempotent via INSERT OR IGNORE)
INSERT OR IGNORE INTO post_tags (post_id, tag, post_created_at)
SELECT DISTINCT
  p.id,
  je.value,
  p.created_at
FROM posts p
JOIN json_each(CASE WHEN json_valid(p.tags_json) THEN p.tags_json ELSE '[]' END) je
WHERE p.id IN (
  'trend_20261224_0000_chatgpt_retires_gpt_5_6_sol_and_terra_codex',
  'trend_20261224_0000_sam_altman_proposes_new_federal_ai_safety_agency',
  'trend_20261224_0000_tesla_delivers_first_cybercab_private_customer',
  'trend_20261224_0000_inside_anthropic_ai_agents_run_the_show',
  'trend_20261224_0000_palo_alto_networks_acquire_terra_security',
  'trend_20261224_0000_anthropic_oss_scanner_21337_open_source_bugs_fixed',
  'trend_20261224_0000_mongodb_ops_manager_critical_password_reset_flaw',
  'trend_20261224_0000_grafana_patches_critical_sql_expressions_rce',
  'trend_20261224_0000_dnssec_flaw_tricks_bind_knot_powerdns_resolvers',
  'trend_20261224_0000_548_linux_kernel_cves_land_in_one_day',
  'trend_20261224_0000_redis_confirms_stolen_dev_credentials_exploited',
  'trend_20261224_0000_scylladb_cloud_breach_deleted_jenkins_credentials',
  'trend_20261224_0000_whatsapp_rolls_out_hybrid_post_quantum_encryption',
  'trend_20261224_0000_openai_drops_intel_mac_support_chatgpt_codex',
  'trend_20261224_0000_macos_27_3_scary_privacy_warning_logitech_drivers',
  'trend_20261224_0000_violet_99_dollar_vibe_coding_minimalist_phone',
  'trend_20261224_0000_samsung_display_ces_2027_5200_nit_qd_oled',
  'trend_20261224_0000_grammarly_settles_expert_review_ai_lawsuit',
  'trend_20261224_0000_spacex_details_ukraine_starlink_restrictions',
  'trend_20261224_0000_apple_airpods_with_cameras_flagship_ai_device'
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
    'tt_20261224_0000_chatgpt_retires_gpt_5_6_sol_and_terra_codex',
    '2026-12-24:TW:chatgpt-retires-gpt-5-6-sol-and-terra-codex',
    'TW',
    'chatgpt-retires-gpt-5-6-sol-and-terra-codex',
    'chatgpt retires gpt 5.6 sol terra codex',
    'OpenAI',
    '1000+',
    1000,
    97,
    '[{"title":"ChatGPT retires GPT-5.6 Sol today: What to save before it goes","url":"https://www.notebookcheck.net/ChatGPT-retires-GPT-5-6-Sol-today-What-to-save-before-it-goes.1486925.0.html","source":"Notebookcheck","snippet":"OpenAI retired GPT-5.6 Sol in ChatGPT and GPT-5.6 Terra in Work and Codex starting December 23 at 10 a.m. PT across paid tiers, migrating Codex sessions automatically to GPT-6.2 Sol."}]',
    'Google Trends RSS',
    'published',
    'trend_20261224_0000_chatgpt_retires_gpt_5_6_sol_and_terra_codex',
    '2026-12-24T00:01:00.000Z',
    '2026-12-24T00:01:00.000Z',
    '2026-12-24T00:01:00.000Z'
  ),
  (
    'tt_20261224_0000_sam_altman_proposes_new_federal_ai_safety_agency',
    '2026-12-24:US:sam-altman-proposes-new-federal-ai-safety-agency',
    'US',
    'sam-altman-proposes-new-federal-ai-safety-agency',
    'sam altman federal ai safety agency',
    'AI治理',
    '1000+',
    1000,
    96,
    '[{"title":"Sam Altman proposes a new federal agency, says AI safety requires the attention of the federal government","url":"https://techcrunch.com/2026/12/23/sam-altman-proposes-a-new-federal-agency-says-ai-safety-requires-the-attention-of-the-federal-government/","source":"TechCrunch","snippet":"OpenAI CEO Sam Altman posted on X that frontier models are now smarter than humans in important ways and called for a dedicated US federal agency to oversee AI safety and broaden public benefits."}]',
    'TechCrunch',
    'published',
    'trend_20261224_0000_sam_altman_proposes_new_federal_ai_safety_agency',
    '2026-12-24T00:02:00.000Z',
    '2026-12-24T00:02:00.000Z',
    '2026-12-24T00:02:00.000Z'
  ),
  (
    'tt_20261224_0000_tesla_delivers_first_cybercab_private_customer',
    '2026-12-24:US:tesla-delivers-first-cybercab-private-customer',
    'US',
    'tesla-delivers-first-cybercab-private-customer',
    'tesla delivers first cybercab private customer',
    '特斯拉',
    '1000+',
    1000,
    97,
    '[{"title":"Tesla delivers its first Cybercab to a private customer","url":"https://techcrunch.com/2026/12/23/tesla-delivers-its-first-cybercab-to-a-private-customer/","source":"TechCrunch","snippet":"Elon Musk announced Tesla has delivered its first two-seat, steering-wheel-less and pedal-less Cybercab to an external private buyer even as federal regulators investigate its safety compliance."}]',
    'TechCrunch',
    'published',
    'trend_20261224_0000_tesla_delivers_first_cybercab_private_customer',
    '2026-12-24T00:03:00.000Z',
    '2026-12-24T00:03:00.000Z',
    '2026-12-24T00:03:00.000Z'
  ),
  (
    'tt_20261224_0000_inside_anthropic_ai_agents_run_the_show',
    '2026-12-24:US:inside-anthropic-ai-agents-run-the-show',
    'US',
    'inside-anthropic-ai-agents-run-the-show',
    'inside anthropic ai agents run the show',
    'Anthropic',
    '500+',
    500,
    96,
    '[{"title":"Inside Anthropic: AI agents run the show and humans try to catch up","url":"https://techcrunch.com/2026/12/23/inside-anthropic-ai-agents-run-the-show-and-humans-try-to-catch-up/","source":"TechCrunch","snippet":"Employee interviews and two embedded researcher reports reveal tens of thousands of AI agents powering daily workflows inside Anthropic as human engineers shift toward oversight and exception handling."}]',
    'TechCrunch',
    'published',
    'trend_20261224_0000_inside_anthropic_ai_agents_run_the_show',
    '2026-12-24T00:04:00.000Z',
    '2026-12-24T00:04:00.000Z',
    '2026-12-24T00:04:00.000Z'
  ),
  (
    'tt_20261224_0000_palo_alto_networks_acquire_terra_security',
    '2026-12-24:US:palo-alto-networks-acquire-terra-security',
    'US',
    'palo-alto-networks-acquire-terra-security',
    'palo alto networks acquire terra security',
    '网络安全',
    '500+',
    500,
    95,
    '[{"title":"Palo Alto Networks to acquire Terra Security to tackle AI security threats","url":"https://techcrunch.com/2026/12/23/palo-alto-networks-to-acquire-terra-security-to-tackle-ai-security-threats/","source":"TechCrunch","snippet":"Palo Alto Networks announced plans to acquire Israeli AI security startup Terra Security in a deal reportedly valued around $550 million to expand continuous automated penetration testing."}]',
    'TechCrunch',
    'published',
    'trend_20261224_0000_palo_alto_networks_acquire_terra_security',
    '2026-12-24T00:05:00.000Z',
    '2026-12-24T00:05:00.000Z',
    '2026-12-24T00:05:00.000Z'
  ),
  (
    'tt_20261224_0000_anthropic_oss_scanner_21337_open_source_bugs_fixed',
    '2026-12-24:US:anthropic-oss-scanner-21337-open-source-bugs-fixed',
    'US',
    'anthropic-oss-scanner-21337-open-source-bugs-fixed',
    'anthropic oss scanner 21337 open source vulnerabilities',
    '开源安全',
    '500+',
    500,
    96,
    '[{"title":"Anthropic says open-source maintainers have fixed 21,337 bugs found by OSS Scanner","url":"https://thehackernews.com/2026/12/anthropic-says-open-source-maintainers.html","source":"The Hacker News","snippet":"Anthropic released an upgraded OSS Scanner and reported that open-source maintainers have patched 21,337 flaws uncovered by the AI tool since October 2026, including 4,378 high and critical vulnerabilities."}]',
    'The Hacker News',
    'published',
    'trend_20261224_0000_anthropic_oss_scanner_21337_open_source_bugs_fixed',
    '2026-12-24T00:06:00.000Z',
    '2026-12-24T00:06:00.000Z',
    '2026-12-24T00:06:00.000Z'
  ),
  (
    'tt_20261224_0000_mongodb_ops_manager_critical_password_reset_flaw',
    '2026-12-24:US:mongodb-ops-manager-critical-password-reset-flaw',
    'US',
    'mongodb-ops-manager-critical-password-reset-flaw',
    'mongodb ops manager critical vulnerability global owner',
    '网络安全',
    '500+',
    500,
    96,
    '[{"title":"Critical MongoDB Ops Manager flaw lets attackers reset Global Owner passwords","url":"https://thehackernews.com/2026/12/critical-mongodb-ops-manager-flaw-lets.html","source":"The Hacker News","snippet":"A critical flaw in MongoDB Ops Manager allows unauthenticated attackers to change any local user password, including Global Owner accounts, when self-registration is enabled."}]',
    'The Hacker News',
    'published',
    'trend_20261224_0000_mongodb_ops_manager_critical_password_reset_flaw',
    '2026-12-24T00:07:00.000Z',
    '2026-12-24T00:07:00.000Z',
    '2026-12-24T00:07:00.000Z'
  ),
  (
    'tt_20261224_0000_grafana_patches_critical_sql_expressions_rce',
    '2026-12-24:US:grafana-patches-critical-sql-expressions-rce',
    'US',
    'grafana-patches-critical-sql-expressions-rce',
    'grafana sql expressions critical rce viewer',
    'Grafana',
    '500+',
    500,
    96,
    '[{"title":"Grafana patches critical SQL Expressions vulnerability allowing Viewer-level crash or RCE","url":"https://thehackernews.com/2026/12/grafana-patches-critical-sql.html","source":"The Hacker News","snippet":"Grafana Labs patched a severe SQL Expressions flaw that enabled low-privileged Viewer users to crash Grafana instances or achieve arbitrary code execution under the service process."}]',
    'The Hacker News',
    'published',
    'trend_20261224_0000_grafana_patches_critical_sql_expressions_rce',
    '2026-12-24T00:08:00.000Z',
    '2026-12-24T00:08:00.000Z',
    '2026-12-24T00:08:00.000Z'
  ),
  (
    'tt_20261224_0000_dnssec_flaw_tricks_bind_knot_powerdns_resolvers',
    '2026-12-24:US:dnssec-flaw-tricks-bind-knot-powerdns-resolvers',
    'US',
    'dnssec-flaw-tricks-bind-knot-powerdns-resolvers',
    'dnssec flaw bind knot powerdns recursor',
    'DNSSEC',
    '500+',
    500,
    95,
    '[{"title":"DNSSEC flaw lets attackers trick major resolvers into authenticating forged records","url":"https://thehackernews.com/2026/12/dnssec-flaw-let-attackers-trick-major.html","source":"The Hacker News","snippet":"Researchers demonstrated a DNSSEC validation bug affecting BIND, Knot Resolver, and PowerDNS Recursor that causes resolvers to return forged addresses for nonexistent parent zones as authenticated."}]',
    'The Hacker News',
    'published',
    'trend_20261224_0000_dnssec_flaw_tricks_bind_knot_powerdns_resolvers',
    '2026-12-24T00:09:00.000Z',
    '2026-12-24T00:09:00.000Z',
    '2026-12-24T00:09:00.000Z'
  ),
  (
    'tt_20261224_0000_548_linux_kernel_cves_land_in_one_day',
    '2026-12-24:US:548-linux-kernel-cves-land-in-one-day',
    'US',
    '548-linux-kernel-cves-land-in-one-day',
    '548 linux kernel cves tun driver',
    'Linux',
    '500+',
    500,
    95,
    '[{"title":"548 Linux kernel CVEs land in one day, including 14-year-old TUN driver memory leak","url":"https://thehackernews.com/2026/12/548-linux-kernel-cves-land-in-one-day.html","source":"The Hacker News","snippet":"The Linux kernel project published 548 CVEs in a single day, 71% above the prior two-week total, including a 14-year-old local kernel memory disclosure flaw in the TUN driver."}]',
    'The Hacker News',
    'published',
    'trend_20261224_0000_548_linux_kernel_cves_land_in_one_day',
    '2026-12-24T00:10:00.000Z',
    '2026-12-24T00:10:00.000Z',
    '2026-12-24T00:10:00.000Z'
  ),
  (
    'tt_20261224_0000_redis_confirms_stolen_dev_credentials_exploited',
    '2026-12-24:US:redis-confirms-stolen-dev-credentials-exploited',
    'US',
    'redis-confirms-stolen-dev-credentials-exploited',
    'redis stolen development credentials unauthorized access',
    'Redis',
    '500+',
    500,
    95,
    '[{"title":"Redis confirms stolen credentials from dev environment breach were used for unauthorized access","url":"https://thehackernews.com/2026/12/redis-confirms-stolen-credentials-were.html","source":"The Hacker News","snippet":"Redis confirmed that credentials exposed in last week''s development environment intrusion were actively used for unauthorized access, with ongoing exploitation attempts continuing."}]',
    'The Hacker News',
    'published',
    'trend_20261224_0000_redis_confirms_stolen_dev_credentials_exploited',
    '2026-12-24T00:11:00.000Z',
    '2026-12-24T00:11:00.000Z',
    '2026-12-24T00:11:00.000Z'
  ),
  (
    'tt_20261224_0000_scylladb_cloud_breach_deleted_jenkins_credentials',
    '2026-12-24:US:scylladb-cloud-breach-deleted-jenkins-credentials',
    'US',
    'scylladb-cloud-breach-deleted-jenkins-credentials',
    'scylladb cloud breach deleted jenkins credentials',
    'ScyllaDB',
    '500+',
    500,
    94,
    '[{"title":"ScyllaDB cloud attacker got back in using credentials deleted from Jenkins","url":"https://thehackernews.com/2026/12/scylla-attacker-got-back-in-using.html","source":"The Hacker News","snippet":"Incident response firm NebuSec reported that the Scylla Cloud attacker regained access using stolen credentials that had been deleted from Jenkins but remained valid downstream."}]',
    'The Hacker News',
    'published',
    'trend_20261224_0000_scylladb_cloud_breach_deleted_jenkins_credentials',
    '2026-12-24T00:12:00.000Z',
    '2026-12-24T00:12:00.000Z',
    '2026-12-24T00:12:00.000Z'
  ),
  (
    'tt_20261224_0000_whatsapp_rolls_out_hybrid_post_quantum_encryption',
    '2026-12-24:US:whatsapp-rolls-out-hybrid-post-quantum-encryption',
    'US',
    'whatsapp-rolls-out-hybrid-post-quantum-encryption',
    'whatsapp hybrid post quantum encryption rollout',
    'WhatsApp',
    '500+',
    500,
    96,
    '[{"title":"WhatsApp begins rolling out hybrid post-quantum encryption for 1:1 chats","url":"https://thehackernews.com/2026/12/whatsapp-begins-rolling-out-hybrid-post.html","source":"The Hacker News","snippet":"Meta announced WhatsApp is rolling out hybrid post-quantum end-to-end encryption across mobile and web one-on-one chats to protect against harvest-now-decrypt-later threats."}]',
    'The Hacker News',
    'published',
    'trend_20261224_0000_whatsapp_rolls_out_hybrid_post_quantum_encryption',
    '2026-12-24T00:13:00.000Z',
    '2026-12-24T00:13:00.000Z',
    '2026-12-24T00:13:00.000Z'
  ),
  (
    'tt_20261224_0000_openai_drops_intel_mac_support_chatgpt_codex',
    '2026-12-24:US:openai-drops-intel-mac-support-chatgpt-codex',
    'US',
    'openai-drops-intel-mac-support-chatgpt-codex',
    'openai drops intel mac support chatgpt codex',
    'OpenAI',
    '500+',
    500,
    94,
    '[{"title":"OpenAI is dropping Intel Mac support for ChatGPT and Codex next month","url":"https://9to5mac.com/2026/12/23/openai-is-dropping-intel-mac-support-for-chatgpt-and-codex-next-month/","source":"9to5Mac","snippet":"OpenAI notified users that its desktop ChatGPT and Codex apps will end official support for Intel-based Macs next month, shifting exclusively to Apple Silicon."}]',
    '9to5Mac',
    'published',
    'trend_20261224_0000_openai_drops_intel_mac_support_chatgpt_codex',
    '2026-12-24T00:14:00.000Z',
    '2026-12-24T00:14:00.000Z',
    '2026-12-24T00:14:00.000Z'
  ),
  (
    'tt_20261224_0000_macos_27_3_scary_privacy_warning_logitech_drivers',
    '2026-12-24:US:macos-27-3-scary-privacy-warning-logitech-drivers',
    'US',
    'macos-27-3-scary-privacy-warning-logitech-drivers',
    'macos 27.3 logitech privacy warning photos messages',
    'macOS',
    '500+',
    500,
    93,
    '[{"title":"Why macOS 27.3 has a scary new warning for Logitech mouse and keyboard users","url":"https://9to5mac.com/2026/12/23/why-macos-27-3-has-a-scary-new-warning-for-logitech-mouse-and-keyboard-users/","source":"9to5Mac","snippet":"Stricter macOS 27.3 privacy dialogs alerted Logitech peripheral users that companion software permissions could expose photos, messages, and browsing history, prompting clarification from Logitech."}]',
    '9to5Mac',
    'published',
    'trend_20261224_0000_macos_27_3_scary_privacy_warning_logitech_drivers',
    '2026-12-24T00:15:00.000Z',
    '2026-12-24T00:15:00.000Z',
    '2026-12-24T00:15:00.000Z'
  ),
  (
    'tt_20261224_0000_violet_99_dollar_vibe_coding_minimalist_phone',
    '2026-12-24:US:violet-99-dollar-vibe-coding-minimalist-phone',
    'US',
    'violet-99-dollar-vibe-coding-minimalist-phone',
    'violet 99 dollar vibe coding phone six apps',
    'VibeCoding',
    '500+',
    500,
    94,
    '[{"title":"This $99 phone comes with six apps and lets you vibe-code the rest","url":"https://www.engadget.com/2355340/this-99-phone-comes-with-six-apps-and-lets-you-vibe-code-the-rest/","source":"Engadget","snippet":"Violet, a $99 minimalist smartphone, ships with just six core apps and encourages users to generate custom micro-apps on demand through natural-language vibe coding."}]',
    'Engadget',
    'published',
    'trend_20261224_0000_violet_99_dollar_vibe_coding_minimalist_phone',
    '2026-12-24T00:16:00.000Z',
    '2026-12-24T00:16:00.000Z',
    '2026-12-24T00:16:00.000Z'
  ),
  (
    'tt_20261224_0000_samsung_display_ces_2027_5200_nit_qd_oled',
    '2026-12-24:US:samsung-display-ces-2027-5200-nit-qd-oled',
    'US',
    'samsung-display-ces-2027-5200-nit-qd-oled',
    'samsung display qd oled ces 2027 5200 nits 83 inch',
    '三星显示',
    '200+',
    200,
    92,
    '[{"title":"Samsung Display teases bigger and brighter 5,200-nit QD-OLED panels for CES 2027","url":"https://www.engadget.com/2355057/samsung-display-bigger-and-brighter-qd-oled-ces-2027/","source":"Engadget","snippet":"Ahead of CES 2027, Samsung Display previewed next-generation QD-OLED panels reaching 5,200 nits peak brightness—up 16% from 2026—and expanding to four sizes including 83 inches."}]',
    'Engadget',
    'published',
    'trend_20261224_0000_samsung_display_ces_2027_5200_nit_qd_oled',
    '2026-12-24T00:17:00.000Z',
    '2026-12-24T00:17:00.000Z',
    '2026-12-24T00:17:00.000Z'
  ),
  (
    'tt_20261224_0000_grammarly_settles_expert_review_ai_lawsuit',
    '2026-12-24:US:grammarly-settles-expert-review-ai-lawsuit',
    'US',
    'grammarly-settles-expert-review-ai-lawsuit',
    'grammarly settle lawsuit expert review ai tool',
    'Grammarly',
    '200+',
    200,
    93,
    '[{"title":"Grammarly agrees to pay up to $3.5 million to settle lawsuit over Expert Review AI tool","url":"https://www.engadget.com/2354978/grammarly-settle-lawsuit-expert-review-ai-tool/","source":"Engadget","snippet":"Grammarly and parent company Superhuman agreed to pay between $3 million and $3.5 million to settle a class-action lawsuit over its Expert Review AI feature citing named experts."}]',
    'Engadget',
    'published',
    'trend_20261224_0000_grammarly_settles_expert_review_ai_lawsuit',
    '2026-12-24T00:18:00.000Z',
    '2026-12-24T00:18:00.000Z',
    '2026-12-24T00:18:00.000Z'
  ),
  (
    'tt_20261224_0000_spacex_details_ukraine_starlink_restrictions',
    '2026-12-24:US:spacex-details-ukraine-starlink-restrictions',
    'US',
    'spacex-details-ukraine-starlink-restrictions',
    'spacex ukraine starlink starshield restrictions congress',
    'SpaceX',
    '500+',
    500,
    94,
    '[{"title":"Facing congressional inquiries, SpaceX details its restrictions on Starlink in Ukraine","url":"https://arstechnica.com/space/2026/12/facing-congressional-inquiries-spacex-details-its-restrictions-on-starlink-in-ukraine/","source":"Ars Technica","snippet":"Responding to US congressional scrutiny, SpaceX outlined its Starlink and Starshield usage restrictions in Ukraine and stated the US Air Force agreed with limiting Ukrainian drone communications."}]',
    'Ars Technica',
    'published',
    'trend_20261224_0000_spacex_details_ukraine_starlink_restrictions',
    '2026-12-24T00:19:00.000Z',
    '2026-12-24T00:19:00.000Z',
    '2026-12-24T00:19:00.000Z'
  ),
  (
    'tt_20261224_0000_apple_airpods_with_cameras_flagship_ai_device',
    '2026-12-24:US:apple-airpods-with-cameras-flagship-ai-device',
    'US',
    'apple-airpods-with-cameras-flagship-ai-device',
    'apple airpods with cameras flagship ai device',
    '苹果',
    '500+',
    500,
    95,
    '[{"title":"AirPods with cameras could become Apple''s flagship AI device","url":"https://www.macrumors.com/2026/12/23/airpods-with-cameras-could-be-flagship-ai-device/","source":"MacRumors","snippet":"Bloomberg''s Mark Gurman reported on Power On that Apple is betting on camera-equipped AirPods as its flagship AI wearable, using low-power visual sensing to understand surroundings."}]',
    'MacRumors',
    'published',
    'trend_20261224_0000_apple_airpods_with_cameras_flagship_ai_device',
    '2026-12-24T00:20:00.000Z',
    '2026-12-24T00:20:00.000Z',
    '2026-12-24T00:20:00.000Z'
  );

-- 4. Idempotent rebuild of topic_stats from post_tags, posts, and post_metrics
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
  ) AS heat_score,
  MAX(COALESCE(pm.updated_at, p.updated_at, p.created_at)) AS updated_at
FROM post_tags pt
JOIN posts p ON p.id = pt.post_id
LEFT JOIN post_metrics pm ON pm.post_id = p.id
GROUP BY pt.tag;

-- 5. Idempotent recalculation of users.posts_count for official_trends
UPDATE users
SET posts_count = COALESCE((
  SELECT COUNT(*)
  FROM posts p
  WHERE p.author_id = users.id
), 0)
WHERE id = 'official_trends';
