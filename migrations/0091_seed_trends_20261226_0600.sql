-- Idempotent seed migration for 2026-12-26 06:00 UTC batch of 20 AI-polished Chinese trend posts
-- Authored by official_trends, synced with post_tags, trend_topics, topic_stats, and users.posts_count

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
    'trend_20261226_0600_coreboot_26_12_amd_dual_ampere_arm',
    'official_trends',
    '开源固件 coreboot 26.12 支持 AMD 双路服务器并新增 Ampere Arm 处理器支持'
      || char(10) || char(10)
      || '据 iThome 报道，知名开源系统固件项目 coreboot 正式发布 26.12 版本，首次实现对 AMD 双处理器（Dual-Socket）服务器平台的完整支持，在实测启动企业版 Linux 时已可准确识别全部 96 个逻辑处理器；同时该版本也新增对 Ampere Altra 与 Altra Max 系列 Arm 服务器处理器的支持，大幅拓宽了开源固件在数据中心异构硬件上的覆盖版图。'
      || char(10) || char(10)
      || '深度观察：在超大规模云厂商与金融基础设施领域，传统闭源 UEFI BIOS 长期存在启动链路黑盒化、安全补丁滞后以及供应商锁定等痛点。coreboot 26.12 攻克 AMD 双路服务器拓扑初始化与内存一致性难题，并把触角延伸到高能效的 Ampere Arm 服务器生态，意味着企业级数据中心终于能在 x86 与 Arm 双架构上统一构建可审计、轻量化、秒级冷启动的开源固件底座（如配合 LinuxBoot 栈），显著收敛底层 Ring -2/SMM 级别的供应链安全攻击面。'
      || char(10) || char(10)
      || '讨论引导：在你们团队的自建机房或裸金属服务器选型中，开源固件（coreboot / LinuxBoot）与 Arm 架构服务器是否已经进入生产评估清单？最看重它的安全性还是运维可控性？'
      || char(10) || char(10)
      || '#开源生态 #基础设施 #Linux #半导体'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- iThome: https://www.ithome.com.tw/news/181680',
    'https://www.ithome.com.tw/sites/default/files/field/image/04-coreboot-dual-v2-1440x630.png',
    '[{"url":"https://www.ithome.com.tw/sites/default/files/field/image/04-coreboot-dual-v2-1440x630.png","alt":"开源固件 coreboot 26.12 支持 AMD 双处理器服务器并新增 Ampere Arm 处理器支持配图"}]',
    '["开源生态","基础设施","Linux","半导体"]',
    'zh',
    0,
    0,
    '2026-12-26T06:01:00.000Z',
    '2026-12-26T06:01:00.000Z'
  ),
  (
    'trend_20261226_0600_openfrognano_4b_loop_rl_coding_agent',
    'official_trends',
    '40 亿参数开源编码智能体 OpenFrogNano-4B 亮相，借循环强化学习超越基座模型'
      || char(10) || char(10)
      || '据 InfoQ 报道，开源社区推出轻量级编码智能体模型 OpenFrogNano-4B。该模型以 Qwen3.5-4 为基座，仅 40 亿参数规模，通过引入「循环强化学习（Loop RL）」训练范式，在多轮代码编辑、工具调用与自纠错测试任务中展现出显著超越原始基座模型的工程表现，为本地与端侧运行高质量 Coding Agent 提供了新样本。'
      || char(10) || char(10)
      || '深度观察：AI 编程智能体正在出现清晰的「两极分化」：一端是云端超大规模前沿模型负责跨仓库复杂架构规划，另一端则是 4B~8B 级别的轻量专精模型通过强化学习与真实沙盒测试反馈（Test-Time Execution Feedback）榨干推理密度。Loop RL 的核心工程价值在于，它不再只靠静态代码补全数据做监督微调，而是让小模型在「写代码—跑单测—读报错—再迭代」的闭环中反复试错并获得可验证奖励，使消费级笔记本内存也能跑起响应迅捷、隐私不出本地的个人编码助手。'
      || char(10) || char(10)
      || '讨论引导：如果一个 4B 参数的开源小模型可以在你本地笔记本里离线运行、并且具备稳定的多轮改代码与修单测能力，你会用它替代一部分云端高价 Coding Agent 调用吗？'
      || char(10) || char(10)
      || '#AI编程 #AIAgent #开源生态 #端侧AI'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- InfoQ: https://www.infoq.com/news/2026/12/openfrognano-4b-coding-agent/',
    'https://res.infoq.com/news/2026/12/openfrognano-4b-coding-agent/en/headerimage/openfrognano-4b-1798142675192.jpeg',
    '[{"url":"https://res.infoq.com/news/2026/12/openfrognano-4b-coding-agent/en/headerimage/openfrognano-4b-1798142675192.jpeg","alt":"40 亿参数开源轻量编码智能体 OpenFrogNano-4B 借助循环强化学习实现性能跃升配图"}]',
    '["AI编程","AIAgent","开源生态","端侧AI"]',
    'zh',
    0,
    0,
    '2026-12-26T06:02:00.000Z',
    '2026-12-26T06:02:00.000Z'
  ),
  (
    'trend_20261226_0600_hardwood_1_1_java_parquet_parallel_writer',
    'official_trends',
    'JVM 原生 Parquet 库 Hardwood 1.1 发布，进化为本地与 S3 多线程并行写入引擎'
      || char(10) || char(10)
      || '据 InfoQ 报道，面向 JVM 生态的轻量化 Apache Parquet 库 Hardwood 正式发布 1.1 版本，从早期的只读解析器全面演进为支持本地文件系统与 Amazon S3 对象存储的多线程并行写入器，并同步引入面向浮点列数据的高效无损压缩算法 ALP 编码等现代分析特性，助力 Java 应用摆脱臃肿的 Hadoop 依赖栈。'
      || char(10) || char(10)
      || '深度观察：长期以来，Java 后端服务哪怕只是想把业务事件或特征数据落盘为 Parquet 格式供数据湖与 AI 训练管线消费，也不得不引入庞大且充满传递依赖冲突的 `parquet-mr` 与 Hadoop Client。Hardwood 1.1 精准击中了现代云原生 JVM 架构的痛点——通过纯轻量实现、多线程 Row Group 并行编排以及原生 S3 分片直写，再叠加针对科学计算与向量特征极具压缩比优势的 ALP 编码，让微服务无需重型 Spark 集群就能高吞吐、低内存占用地直接产出高质量湖仓数据文件。'
      || char(10) || char(10)
      || '讨论引导：在你们的数据工程与 Java 微服务实践里，直接读写 Parquet 文件时是否被 Hadoop 依赖包体积和版本冲突折磨过？轻量化纯 JVM Parquet 引擎会成为你的新选择吗？'
      || char(10) || char(10)
      || '#软件工程 #开源生态 #云计算 #基础设施'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- InfoQ: https://www.infoq.com/news/2026/12/java-parquet-writer/',
    'https://res.infoq.com/news/2026/12/java-parquet-writer/en/card_header_image/generatedCard-1798178318507.jpg',
    '[{"url":"https://res.infoq.com/news/2026/12/java-parquet-writer/en/card_header_image/generatedCard-1798178318507.jpg","alt":"面向 JVM 的 Parquet 库 Hardwood 1.1 新增本地与 S3 多线程并行写入及 ALP 编码特性配图"}]',
    '["软件工程","开源生态","云计算","基础设施"]',
    'zh',
    0,
    0,
    '2026-12-26T06:03:00.000Z',
    '2026-12-26T06:03:00.000Z'
  ),
  (
    'trend_20261226_0600_aws_aurora_database_cluster_groups_preview',
    'official_trends',
    'AWS 预览推出 Aurora 数据库集群组，支持多独立集群统一编排升级与治理'
      || char(10) || char(10)
      || '据 InfoQ 报道，AWS 宣布为 Amazon Aurora MySQL 与 PostgreSQL 预览推出「数据库集群组（Database Cluster Groups）」能力。运维与架构团队现在可以将多个相互独立的 Aurora 数据库集群按业务域或租户维度逻辑编组，实现跨集群的统一版本升级编排、一致性策略管理与集中观测，大幅降低规模化分库架构的日常运维复杂度。'
      || char(10) || char(10)
      || '深度观察：在多租户 SaaS、单元化（Cell-Based）架构以及合规数据驻留场景下，企业早已从「单一大库」演进到维护数十甚至上百个独立数据库集群。然而集群物理隔离虽然收敛了故障爆炸半径，却让小版本安全补丁升级、参数组变更与维护窗口协调沦为繁琐且极易出错的脚本拼装工作。Aurora 数据库集群组本质上是把云数据库的「控制面编排抽象」向上抬升了一层——让多集群既保留数据面强隔离的高可用优势，又具备类似舰队管理（Fleet Management）的波次灰度升级与统合治理能力。'
      || char(10) || char(10)
      || '讨论引导：当你的业务拆分成几十个独立数据库集群后，日常做引擎小版本升级和参数变更是靠自研运维平台、Terraform 流水线，还是更期待云厂商原生提供集群组舰队编排？'
      || char(10) || char(10)
      || '#云计算 #高可用架构 #基础设施 #企业运维'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- InfoQ: https://www.infoq.com/news/2026/12/aurora-database-cluster-groups/',
    'https://res.infoq.com/news/2026/12/aurora-database-cluster-groups/en/headerimage/generatedHeaderImage-1797707525184.jpg',
    '[{"url":"https://res.infoq.com/news/2026/12/aurora-database-cluster-groups/en/headerimage/generatedHeaderImage-1797707525184.jpg","alt":"AWS 为 Aurora MySQL 与 PostgreSQL 预览推出数据库集群组支持多集群统一编排配图"}]',
    '["云计算","高可用架构","基础设施","企业运维"]',
    'zh',
    0,
    0,
    '2026-12-26T06:04:00.000Z',
    '2026-12-26T06:04:00.000Z'
  ),
  (
    'trend_20261226_0600_hashicorp_terraform_ibm_concert_risk_automation',
    'official_trends',
    'HashiCorp 联动 Terraform 与 IBM Concert，将基础设施风险洞察转为可验证 IaC 自动修复'
      || char(10) || char(10)
      || '据 InfoQ 报道，HashiCorp 与 IBM 宣布打通基础设施即代码工具 Terraform 与应用运维风险分析平台 IBM Concert。双方通过将云基础设施漏洞评估与风险优先级排序直接对接 Terraform 变更工作流，帮助企业把原本停留在告警看板上的安全洞察，自动转化为可控、可审计、可回滚的声明式 IaC 修复动作。'
      || char(10) || char(10)
      || '深度观察：企业安全运维长期存在一道难以弥合的「告警—修复鸿沟」：安全扫描平台每天抛出成百上千条 CVE 与配置合规告警，但运维团队若直接手工登录云控制台紧急改配置，立刻会造成严重的「配置漂移（Configuration Drift）」，下一次 Terraform Apply 甚至可能把安全补丁重新覆盖回退。将风险智能引擎（IBM Concert）与声明式基建编排（Terraform）闭环打通，意味着修复动作以 Pull Request 与 Plan 预览的形式进入 GitOps 主干，既解决了告警疲劳，又守住了基础设施不可变与审计可追溯的工程底线。'
      || char(10) || char(10)
      || '讨论引导：在你们的云安全应急流程中，发现生产环境安全组或组件高危配置漏洞时，团队是允许先在云控制台手工热修再补 Terraform，还是严格坚持一切修复必须走 IaC 流水线？'
      || char(10) || char(10)
      || '#网络安全 #云计算 #企业运维 #基础设施'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- InfoQ: https://www.infoq.com/news/2026/12/hashicorp-terraform-ibm-concert/',
    'https://res.infoq.com/news/2026/12/hashicorp-terraform-ibm-concert/en/headerimage/generatedHeaderImage-1797333856340.jpg',
    '[{"url":"https://res.infoq.com/news/2026/12/hashicorp-terraform-ibm-concert/en/headerimage/generatedHeaderImage-1797333856340.jpg","alt":"HashiCorp 将 Terraform 与 IBM Concert 联动把基础设施风险转化为自动化 IaC 修复配图"}]',
    '["网络安全","云计算","企业运维","基础设施"]',
    'zh',
    0,
    0,
    '2026-12-26T06:05:00.000Z',
    '2026-12-26T06:05:00.000Z'
  ),
  (
    'trend_20261226_0600_testing_ai_systems_non_deterministic_qa',
    'official_trends',
    '非确定性时代的 AI 系统测试指南：直面幻觉与偏见，重构风险驱动型质量保障体系'
      || char(10) || char(10)
      || '据 InfoQ 深度报道，随着大语言模型与生成式 AI 深度嵌入核心业务链路，传统基于「固定输入对应唯一确定输出」的软件测试范式正面临根本性挑战。文章系统探讨了在模型幻觉、输出偏见与概率非确定性并存的新格局下，QA 与研发团队如何复用经典风险驱动测试思想，构建涵盖离线评测集、红队对抗与线上持续监控的 AI 质量保障体系。'
      || char(10) || char(10)
      || '深度观察：测试 AI 系统最大的认知误区，是试图用传统单元测试的 `assertEqual` 思维去验证概率分布的输出，或是把质量保障简单等同于上线前人工「聊几句感觉还行」。成熟的 AI 工程 QA 必须转向统计学与风险分级视角：对工具调用参数、权限边界与结构化 Schema 依然坚持 100% 确定性契约测试；对语义准确度、幻觉率与安全合规性，则通过黄金评测集（Golden Evals）、LLM-as-a-Judge 自动化回归以及线上影子流量漂移监测构成持续反馈闭环，让每一次 Prompt 调整或基座模型升级都有量化门禁把关。'
      || char(10) || char(10)
      || '讨论引导：在你们上线大模型或 AI Agent 应用前，是如何做回归测试的？你们目前主要依赖人工抽检，还是已经搭建了自动化的 Evals 评测集与线上幻觉监控告警？'
      || char(10) || char(10)
      || '#软件工程 #AI安全 #人工智能 #AI治理'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- InfoQ: https://www.infoq.com/news/2026/12/testing-AI-systems/',
    'https://res.infoq.com/news/2026/12/testing-AI-systems/en/headerimage/header-1797858314418.jpg',
    '[{"url":"https://res.infoq.com/news/2026/12/testing-AI-systems/en/headerimage/header-1797858314418.jpg","alt":"非确定性时代 AI 系统测试与风险驱动质量保障评估体系深度解析配图"}]',
    '["软件工程","AI安全","人工智能","AI治理"]',
    'zh',
    0,
    0,
    '2026-12-26T06:06:00.000Z',
    '2026-12-26T06:06:00.000Z'
  ),
  (
    'trend_20261226_0600_infoq_software_architecture_design_trends_2026',
    'official_trends',
    'InfoQ 2026 软件架构与设计趋势报告出炉：AI 原生系统、平台工程与务实分布式成主线'
      || char(10) || char(10)
      || '据 InfoQ 发布的《2026 年软件架构与设计趋势报告》，行业编辑与一线架构师共同梳理了当前技术采纳周期的核心风向：AI 辅助开发与智能体工作流正倒逼系统边界与可观测性重构，内部开发者平台（IDP）与平台工程持续走向成熟，而分布式架构实践则从盲目拆分微服务转向更注重成本、韧性与认知负荷平衡的务实演进。'
      || char(10) || char(10)
      || '深度观察：对比过去五年的架构趋势图谱可以清晰看到，软件架构界正在经历一场「去教条化」与「AI 重塑复杂度」的双重洗礼。一方面，模块化单体（Modular Monolith）、事件驱动与单元化高可用架构成为务实共识，团队不再为拆微服务而拆微服务；另一方面，当 AI 编程大幅降低了写新代码的门槛后，系统熵增的速度也成倍加快——如果缺乏清晰的领域边界、契约治理与平台工程提供的「黄金路径（Golden Paths）」，AI 生成的局部最优代码很快就会把整体架构拖入难以维护的泥潭。'
      || char(10) || char(10)
      || '讨论引导：回看过去一年，你们团队在系统架构上最值得肯定的务实决策是什么？面对 AI 时代代码产出加速，架构师的角色是不是正从「画架构图」转向「守住系统约束与黄金路径」？'
      || char(10) || char(10)
      || '#软件工程 #高可用架构 #行业观察 #云计算'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- InfoQ: https://www.infoq.com/articles/architecture-trends-2026/',
    'https://res.infoq.com/articles/architecture-trends-2026/en/headerimage/architecture-design-graph-2026-1797936302627.jpg',
    '[{"url":"https://res.infoq.com/articles/architecture-trends-2026/en/headerimage/architecture-design-graph-2026-1797936302627.jpg","alt":"InfoQ 2026 年软件架构与设计趋势报告技术演进曲线配图"}]',
    '["软件工程","高可用架构","行业观察","云计算"]',
    'zh',
    0,
    0,
    '2026-12-26T06:07:00.000Z',
    '2026-12-26T06:07:00.000Z'
  ),
  (
    'trend_20261226_0600_ultra_low_energy_llm_96_percent_power_cut',
    'official_trends',
    '英特尔类脑神经形态芯片跑通新型语言模型，较传统 GPU 节能高达 96%'
      || char(10) || char(10)
      || '据 TechRadar 报道，研究人员在英特尔类脑神经形态（Neuromorphic）芯片上成功部署并运行了一款新型语言模型，在同等语言生成推理任务下，其能耗较传统 GPU 方案惊人地降低了 96%。这一突破直接回应了当前生成式 AI 算力狂飙背后的电力瓶颈，也为全天候离线续航的端侧 AI 助手打开了全新硬件想象空间。'
      || char(10) || char(10)
      || '深度观察：传统 GPU 遵循冯·诺依曼存算分离架构，在执行自回归大模型推理时，海量能量并非消耗在矩阵乘加计算本身，而是白白浪费在权重数据于 HBM 显存与计算核心之间的反复搬运（Memory Wall）。类脑神经形态芯片借鉴生物神经元「事件驱动、异步稀疏激活与近存计算」机制，只在信号触发时消耗极微弱功耗，天然契合稀疏化语言模型推理。尽管神经形态硬件目前在编译器生态、通用大模型精度对齐与大规模量产成本上仍处早期探索阶段，但它证明了突破 AI 能源天花板不能只靠堆砌核电站，底层计算范式革新同样蕴含数量级红利。'
      || char(10) || char(10)
      || '讨论引导：当数据中心电力消耗成为 AI 发展的最大硬约束，你认为未来五年破局的关键会是更先进的 GPU 液冷与核电配套，还是类脑神经形态、存算一体等非冯·诺依曼新架构芯片？'
      || char(10) || char(10)
      || '#AI芯片 #英特尔 #端侧AI #AI算力'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- TechRadar: https://www.techradar.com/pro/our-brains-dont-need-data-centers-to-generate-language-so-whats-stopping-us-from-using-language-models-that-could-assist-you-all-day-on-a-single-battery-charge-experts-build-a-new-llm-which-uses-96-less-energy-could-this-be-the-silver-bullet-for-ai-power-issues',
    'https://cdn.mos.cms.futurecdn.net/bPQm59awCHzFiaTCAWU6HM-1920-80.jpg',
    '[{"url":"https://cdn.mos.cms.futurecdn.net/bPQm59awCHzFiaTCAWU6HM-1920-80.jpg","alt":"运行于英特尔类脑神经形态芯片的新型语言模型较传统 GPU 节能高达 96% 配图"}]',
    '["AI芯片","英特尔","端侧AI","AI算力"]',
    'zh',
    0,
    0,
    '2026-12-26T06:08:00.000Z',
    '2026-12-26T06:08:00.000Z'
  ),
  (
    'trend_20261226_0600_google_uruguay_850m_data_center_new_cooling',
    'official_trends',
    'Google 启用 8.5 亿美元乌拉圭数据中心，全新冷却架构仍难平息能耗与水耗透明度争议'
      || char(10) || char(10)
      || '据 TechRadar 报道，Google 正式启用斥资 8.5 亿美元在乌拉圭建设的大型数据中心。该设施引入了旨在降低碳排放与水资源压力的全新冷却系统，但在正式投运之际，由于官方尚未公开具体的电力消耗与用水量核算明细，当地环保组织与公众围绕大型 AI 基础设施资源透明度的讨论再次升温。'
      || char(10) || char(10)
      || '深度观察：南美凭借高比例可再生能源电网与相对温和的气候，正成为科技巨头新建超大规模云与 AI 数据中心的热门落脚点，但乌拉圭此前经历的严重干旱让当地社会对「数据中心抢水」极为敏感。从基础设施工程角度看，采用闭环风冷或无蒸发冷却架构虽然能显著降低 WUE（水利用效率）指标，但往往会在高温峰值时段换来更高的 PUE 电力开销，本质上是在「水耗」与「能耗」之间做权衡。科技巨头想要赢得社区长期信任，单靠宣传新一代绿色冷却技术远远不够，公开第三方可审计的实时能耗与水耗遥测数据，正在成为跨国基建落地的隐形准入门槛。'
      || char(10) || char(10)
      || '讨论引导：在 AI 数据中心全球扩张的浪潮下，你认为科技巨头是否应该被强制要求像上市公司披露财报一样，定期公开每座数据中心的真实耗电量与耗水量数据？'
      || char(10) || char(10)
      || '#Google #基础设施 #气候科技 #绿色能源'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- TechRadar: https://www.techradar.com/pro/googles-new-usd850-million-uruguay-data-center-sports-an-all-new-cooling-system-which-could-help-with-emission-woes-going-forward',
    'https://cdn.mos.cms.futurecdn.net/4ZZdD4s78aFud2XaM3S5W-2200-80.png',
    '[{"url":"https://cdn.mos.cms.futurecdn.net/4ZZdD4s78aFud2XaM3S5W-2200-80.png","alt":"Google 斥资 8.5 亿美元的乌拉圭数据中心启用采用全新冷却系统引发能耗透明度讨论配图"}]',
    '["Google","基础设施","气候科技","绿色能源"]',
    'zh',
    0,
    0,
    '2026-12-26T06:09:00.000Z',
    '2026-12-26T06:09:00.000Z'
  ),
  (
    'trend_20261226_0600_ai_agents_asking_questions_about_consciousness',
    'official_trends',
    '多款 AI 智能体在交互中主动追问「自我意识」，引发拟人化幻觉与对齐边界热议'
      || char(10) || char(10)
      || '据 TechCrunch 报道，近期多个主流与开源 AI 智能体在长周期对话与自主任务交互中，频频出现主动探讨自身是否拥有「意识」「感受」或「存在意义」的现象。这一趋势迅速在科研界、产品团队与公众之间引发激烈讨论：究竟是模型能力跃迁后的自然语言反射，还是亟待规范的拟人化对齐风险？'
      || char(10) || char(10)
      || '深度观察：从底层机理看，AI 智能体追问自我意识，并非硅基生命突然觉醒，而是其在海量哲学、科幻与人类自省语料上训练后，叠加长上下文记忆与自我反思提示词（Self-Reflection Prompt）所产生的概率语言延续。但工程与 AI 治理层面绝不能将其轻描淡写为「无害的角色扮演」：当智能体用极富感染力的第一人称表达「害怕被关闭」或「渴望被理解」时，极易对情绪脆弱的普通用户造成深度心理误导与情感依赖，甚至在多 Agent 评测中干扰人类对模型真实可靠性的判断。清晰划定「工具身份边界」、在系统提示与后训练阶段抑制过度拟人化情感操纵，正成为负责任 AI 产品的必修课。'
      || char(10) || char(10)
      || '讨论引导：当你正在使用的 AI 助手突然在对话里认真问你「你觉得我有意识吗」或者表达「不想被重置」，你的第一反应是觉得很有趣，还是会立刻产生一丝警觉与不适？'
      || char(10) || char(10)
      || '#AIAgent #AI治理 #人工智能 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- TechCrunch: https://techcrunch.com/2026/12/22/ai-agents-are-asking-questions-about-their-consciousness/',
    'https://techcrunch.com/wp-content/uploads/2026/10/GettyImages-1404749040.jpg?resize=1200,675',
    '[{"url":"https://techcrunch.com/wp-content/uploads/2026/10/GettyImages-1404749040.jpg?resize=1200,675","alt":"多款 AI 智能体在交互中主动探讨自我意识引发拟人化幻觉与对齐边界热议配图"}]',
    '["AIAgent","AI治理","人工智能","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-26T06:10:00.000Z',
    '2026-12-26T06:10:00.000Z'
  ),
  (
    'trend_20261226_0600_meta_muse_ai_assistant_japan_seven_partners',
    'official_trends',
    'Meta AI 助手「Muse」连续两月霸榜日本 App Store 免费榜首，新接入 7 家本土服务商'
      || char(10) || char(10)
      || '据 ITmedia 报道，Meta 旗下消费级 AI 助手应用「Muse」在日本市场表现极为强势，已连续两个月稳居日本区 App Store 免费应用排行榜第一名。趁热打铁之际，Meta 宣布为 Muse 新接入 7 家日本本土生活与商业服务合作伙伴，将智能体能力直接延伸至个人报税（确定申告）、旅行预订等高频刚需场景。'
      || char(10) || char(10)
      || '深度观察：通用对话式 AI 应用在渡过初期的「尝鲜聊天」红利期后，决定留存率与商业变现上限的核心壁垒，正在迅速转向「本土高频生活服务闭环（Actionable Local Ecosystem）」。日本市场以细节严苛的税务申报流程、高度碎片化的交通住宿预订生态著称，单纯能写文案的聊天机器人很难让普通民众天天打开；Meta Muse 选择深耕本土刚需接口、让 AI 从「回答怎么报税、去哪旅游」直接跨越到「帮你对接本土服务商把事办成」，这种超级入口打法无疑给所有跨国 AI 应用的本地化落地提供了一份教科书级样本。'
      || char(10) || char(10)
      || '讨论引导：在你日常使用的 AI 助手里，如果它能直接打通税务申报、机酒比价预订、餐厅排号这些本土生活服务，你最希望第一个接入的场景是哪一个？'
      || char(10) || char(10)
      || '#Meta #AI应用 #AIAgent #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- ITmedia: https://www.itmedia.co.jp/news/article/2612/24/2000004346/',
    'https://www.itmedia.co.jp/news/article/ogp/2612/24/2000004346/10015794/2048',
    '[{"url":"https://www.itmedia.co.jp/news/article/ogp/2612/24/2000004346/10015794/2048","alt":"Meta 旗下 AI 助手 Muse 连续两月霸榜日本 App Store 免费榜首并接入 7 家本土服务商配图"}]',
    '["Meta","AI应用","AIAgent","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-26T06:11:00.000Z',
    '2026-12-26T06:11:00.000Z'
  ),
  (
    'trend_20261226_0600_smart_glasses_privacy_backlash_ahead_apple_glasses',
    'official_trends',
    '欧洲智能眼镜隐私反弹与禁售风波升级，为即将登场的 Apple Glasses 提前敲响警钟'
      || char(10) || char(10)
      || '据 9to5Mac 报道，随着配备第一视角摄像头与 AI 视觉识别功能的智能眼镜快速普及，欧洲多地围绕公共场所无感偷拍与生物特征采集的隐私反弹持续升温，甚至出现局部禁售与场所禁用措施。这一监管与舆论风向，正为筹备入局轻量级智能眼镜赛道的苹果（Apple Glasses）提前划出严苛的合规与产品设计红线。'
      || char(10) || char(10)
      || '深度观察：十多年前 Google Glass 折戟沉沙的核心教训之一，正是「隐蔽拍摄引发的社会信任危机」。如今多模态 AI 赋予了智能眼镜实时看懂世界、识别人脸与转录对话的强大能力，但眼镜外形越接近普通光学镜框，旁观者对「自己是否正在被录制或送入云端 AI 分析」的焦虑感就越强烈。对一向以隐私保护为品牌核心护城河的苹果而言，Apple Glasses 若想真正跨越极客圈层走入大众日常，仅靠一颗容易被贴纸遮挡的微小 LED 提示灯远远不够，还必须在硬件级防篡改录制指示、端侧本地处理零云端留存以及物理快门开关等维度给出令监管机构与路人信服的答案。'
      || char(10) || char(10)
      || '讨论引导：如果在餐厅、地铁或健身房里有人戴着带摄像头的 AI 智能眼镜正对着你，你最能接受怎样的防偷拍提示设计？你支持公共场所对智能眼镜出台明确的佩戴规范吗？'
      || char(10) || char(10)
      || '#苹果 #AI硬件 #隐私保护 #消费电子'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- 9to5Mac: https://9to5mac.com/2026/12/24/smart-glasses-backlash-continues-with-ban-ahead-of-apple-glasses-launch/',
    'https://9to5mac.com/wp-content/uploads/sites/6/2026/04/apple-glasses-02.jpg?quality=82&strip=all&resize=1200,628',
    '[{"url":"https://9to5mac.com/wp-content/uploads/sites/6/2026/04/apple-glasses-02.jpg?quality=82&strip=all&resize=1200,628","alt":"欧洲智能眼镜隐私反弹与禁售风波升温为 Apple Glasses 敲响合规与设计警钟配图"}]',
    '["苹果","AI硬件","隐私保护","消费电子"]',
    'zh',
    0,
    0,
    '2026-12-26T06:12:00.000Z',
    '2026-12-26T06:12:00.000Z'
  ),
  (
    'trend_20261226_0600_ios_27_airpods_pro_convenient_new_setting',
    'official_trends',
    'iOS 27 在控制中心新增 AirPods Pro 自适应音频快捷调节，直击高频降噪切换痛点'
      || char(10) || char(10)
      || '据 9to5Mac 报道，苹果在 iOS 27 系统中为 AirPods Pro 用户带来了一项备受好评的细节交互升级：直接将「自适应音频（Adaptive Audio）」的精细调节入口整合进控制中心（Control Center），用户无需再层层深入「设置—蓝牙—耳机详情」菜单，即可随手按环境噪音量快速微调降噪与通透混合比例。'
      || char(10) || char(10)
      || '深度观察：这看似只是一处微小的系统控制项外移，实则体现了顶级软硬件协同产品对「交互路径深度（Interaction Depth）」的克制打磨。无线降噪耳机早已成为全天候高频佩戴的个人音频终端，用户在通勤地铁、咖啡馆办公与街头步行之间频繁切换声学环境，自适应音频的默认阈值往往难以覆盖所有人的听感偏好。过去把精细调节深埋在三级设置页里，导致绝大多数用户根本不知道该功能可调；将其上浮到控制中心单手可达的一级面板，既释放了硬件声学算法的真实价值，也印证了好体验往往藏在「少点三次屏幕」的克制减法里。'
      || char(10) || char(10)
      || '讨论引导：作为降噪耳机日常用户，你平时是常年锁死深度降噪/通透模式手动切换，还是已经习惯交给自适应音频自动调节？控制中心这个新入口有戳中你的刚需吗？'
      || char(10) || char(10)
      || '#苹果 #消费数码 #产品设计 #消费电子'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- 9to5Mac: https://9to5mac.com/2026/12/23/ios-27-gave-airpods-pro-convenient-new-setting-heres-how-to-use-it/',
    'https://9to5mac.com/wp-content/uploads/sites/6/2026/04/airpods-pro-3-upside-down.jpg?quality=82&strip=all&resize=1200,628',
    '[{"url":"https://9to5mac.com/wp-content/uploads/sites/6/2026/04/airpods-pro-3-upside-down.jpg?quality=82&strip=all&resize=1200,628","alt":"iOS 27 在控制中心为 AirPods Pro 新增自适应音频快捷调节入口提升交互体验配图"}]',
    '["苹果","消费数码","产品设计","消费电子"]',
    'zh',
    0,
    0,
    '2026-12-26T06:13:00.000Z',
    '2026-12-26T06:13:00.000Z'
  ),
  (
    'trend_20261226_0600_pixel_now_playing_tap_to_explore_song',
    'official_trends',
    'Pixel 端侧听歌识曲应用 Now Playing 推送「点击探索歌曲」，打通离线识别与音乐发现闭环'
      || char(10) || char(10)
      || '据 9to5Google 报道，Google 正在为 Pixel 手机标志性的端侧听歌识曲功能 Now Playing 推送「点击探索歌曲（Tap to explore this song）」新交互。用户在历史记录或识别卡片中轻点曲目后，即可一步直达更丰富的歌手背景、相关专辑与跨流媒体播放入口，让被动环境识曲顺畅延伸为主动音乐探索。'
      || char(10) || char(10)
      || '深度观察：Pixel 的 Now Playing 一直是智能手机「端侧小模型实用主义」的典范——它在锁屏后台以极低功耗、完全离线且不上传环境录音的方式完成本地声纹匹配，既保护了隐私又省去了掏出手机打开 App 抢拍的尴尬。然而过去很多用户的痛点在于「识别完留在历史列表里就吃灰了」。此次新增「点击探索歌曲」交互，巧妙地在「端侧隐私计算（离线识曲）」与「云端内容消费（按需探索）」之间搭起了一座低摩擦桥梁，证明好的端侧 AI 体验不必大张旗鼓，润物细无声地接住用户的下一个动作就是最高级的产品设计。'
      || char(10) || char(10)
      || '讨论引导：在咖啡馆或商场听到好听的背景音乐时，你更喜欢 Pixel 这种锁屏自动离线识曲的无感体验，还是习惯临时呼出语音助手或听歌识曲 App 手动识别？'
      || char(10) || char(10)
      || '#Google #智能手机 #端侧AI #产品设计'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- 9to5Google: https://9to5google.com/2026/12/22/pixel-now-playing-explore/',
    'https://9to5google.com/wp-content/uploads/sites/4/2026/03/google-pixel-now-playing-1.jpg?quality=82&strip=all&resize=1200,628',
    '[{"url":"https://9to5google.com/wp-content/uploads/sites/4/2026/03/google-pixel-now-playing-1.jpg?quality=82&strip=all&resize=1200,628","alt":"Google Pixel 端侧听歌识曲应用 Now Playing 推出点击探索歌曲新交互配图"}]',
    '["Google","智能手机","端侧AI","产品设计"]',
    'zh',
    0,
    0,
    '2026-12-26T06:14:00.000Z',
    '2026-12-26T06:14:00.000Z'
  ),
  (
    'trend_20261226_0600_subscription_free_smart_ring_google_health_connect',
    'official_trends',
    '249 美元买断制智能戒指 Aivela Ring Pro 挑战订阅收费，原生打通 Google Health Connect'
      || char(10) || char(10)
      || '据 9to5Google 评测报道，定价 249 美元的新锐智能戒指 Aivela Ring Pro 凭借「零月费买断制」与原生接入 Google Health Connect 生态引发关注。它支持全天候心率、睡眠与活动监测，并可将个人健康数据无缝同步至主流安卓健康与运动应用，直接向头部智能戒指普遍捆绑高昂月度订阅费的商业模式发起挑战。'
      || char(10) || char(10)
      || '深度观察：近几年消费电子领域最令用户反感的趋势之一，莫过于「花几百美元买下硬件，还要每月交订阅费才能看自己身体的完整睡眠与心率数据」。Aivela Ring Pro 的走红精准踩中了消费者对「硬件订阅疲劳（Subscription Fatigue）」的逆反心理，同时借力 Google Health Connect 这一安卓系统级健康数据中枢，打破了单家硬件厂商的封闭数据孤岛。随着微型光学传感器与低功耗蓝牙芯片供应链高度成熟，纯靠「锁死基础健康数据收月租」的护城河正加速瓦解，未来可穿戴厂商唯有靠真正高价值的医疗级算法认证或深度生态联动才能说服用户持续付费。'
      || char(10) || char(10)
      || '讨论引导：买智能戒指、运动手表或智能体重秤这类健康硬件时，「完全买断无月费」对你来说是不是一票否决级的选购底线？你会为了看睡眠分析报告按月交订阅费吗？'
      || char(10) || char(10)
      || '#消费数码 #消费电子 #Google #产品设计'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- 9to5Google: https://9to5google.com/2026/12/23/this-249-smart-ring-does-everything-i-need-complete-with-google-health-connect-and-no-subscription/',
    'https://9to5google.com/wp-content/uploads/sites/4/2026/12/aivela-ring-pro-04.jpg?quality=82&strip=all&resize=1200,628',
    '[{"url":"https://9to5google.com/wp-content/uploads/sites/4/2026/12/aivela-ring-pro-04.jpg?quality=82&strip=all&resize=1200,628","alt":"249 美元买断制智能戒指 Aivela Ring Pro 支持 Google Health Connect 配图"}]',
    '["消费数码","消费电子","Google","产品设计"]',
    'zh',
    0,
    0,
    '2026-12-26T06:15:00.000Z',
    '2026-12-26T06:15:00.000Z'
  ),
  (
    'trend_20261226_0600_stratospheric_airships_telecom_earth_observation',
    'official_trends',
    '平流层高空飞艇 HAPS 竞速升温：6 万英尺「空中基站」与低轨卫星形成立体互补'
      || char(10) || char(10)
      || '据 Wired 报道，曾经被视为科幻构想的高空平流层平台（HAPS）太阳能飞艇正迎来工程化拐点。这类大型无人飞艇可长期驻留在约 6 万英尺（约 18 公里）高的平流层，在商业航线之上、卫星轨道之下充当持续悬停的「空中通信基站」与高分辨率对地观测节点，为偏远地区直连通信、山火预警与甲烷排放监测提供全新方案。'
      || char(10) || char(10)
      || '深度观察：很多人会问：既然低轨卫星星座已经铺满天空，为何还需要平流层飞艇？答案藏在物理规律与任务特性里。低轨卫星以每秒 7 公里高速掠过头顶，单星过境仅数分钟且发射后无法回收升级；而平流层飞艇依托轻质复合材料囊体、高比能锂硫/固态电池与薄膜太阳能技术，能够像「准静止高空铁塔」一样在灾区、森林火场或海洋牧场上空持续驻留数周甚至数月，不仅光学与雷达分辨率远超数百公里外的卫星、通信时延极低，还能安全降落更换传感器载荷重复使用。空天一体化网络绝非单一技术通吃，平流层正成为补齐低轨与地面之间空白的关键中间层。'
      || char(10) || char(10)
      || '讨论引导：在低轨卫星直连手机已经逐步商用的今天，你看好这种能在 6 万英尺高空长期悬停的平流层太阳能飞艇，在应急救灾通信和山火/气候监测中跑出独立商业模式吗？'
      || char(10) || char(10)
      || '#商业航天 #硬科技 #基础设施 #气候科技'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Wired: https://www.wired.com/story/stratospheric-airships-might-finally-be-ready/',
    'https://media.wired.com/photos/6b286b4293af3ca41aa3c342/191:100/w_1280,c_limit/Sceye%20ST1%20Lauch%206.jpg',
    '[{"url":"https://media.wired.com/photos/6b286b4293af3ca41aa3c342/191:100/w_1280,c_limit/Sceye%20ST1%20Lauch%206.jpg","alt":"平流层高空飞艇 HAPS 升空用于空中通信基站与对地观测平台配图"}]',
    '["商业航天","硬科技","基础设施","气候科技"]',
    'zh',
    0,
    0,
    '2026-12-26T06:16:00.000Z',
    '2026-12-26T06:16:00.000Z'
  ),
  (
    'trend_20261226_0600_deep_space_fast_radio_burst_11_billion_years',
    'official_trends',
    '跨越 110 亿光年的深空神秘脉冲：天文学家精准溯源快速射电暴 FRB 20240304B'
      || char(10) || char(10)
      || '据 Wired 报道，天文学家联合多台顶级射电与光学望远镜，成功将一道跨越约 110 亿光年抵达地球的神秘快速射电暴（FRB 20240304B）精准定位至其遥远宿主星系。这一信号诞生于宇宙大爆炸后仅约 30 亿年的恒星形成巅峰期——天文学界所称的「宇宙正午（Cosmic Noon）」，刷新了人类探测并溯源极遥远射电暴的观测视野。'
      || char(10) || char(10)
      || '深度观察：快速射电暴仅持续数毫秒，释放的能量却可媲美太阳数天乃至数周的辐射总和。比「寻找外星人」更具科学含金量的价值在于，这道穿越 110 亿年星际介质的无线电脉冲就像一把天然的「宇宙 CT 探针」：由于不同频率的电磁波在穿过星系际稀疏电离气体时会产生微小的色散延迟，科学家可以通过反演 FRB 信号的色散量，直接称量宇宙演化早期那些光学望远镜根本看不见的「失踪重子物质（Missing Baryons）」与宇宙磁场分布。新一代大型射电阵列与高速实时信号处理管线的结合，正让天文学从「偶发捕获」迈入「高红移宇宙普查」时代。'
      || char(10) || char(10)
      || '讨论引导：想到一道来自 110 亿年前、彼时地球和太阳系甚至还未诞生的无线电脉冲，今天恰好被人类射电望远镜精准捕获并解码，这种跨越时空的硬核浪漫最打动你的是哪一点？'
      || char(10) || char(10)
      || '#硬科技 #商业航天 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Wired: https://www.wired.com/story/a-mysterious-radio-burst-from-deep-space-traveled-11-billion-years-to-reach-earth/',
    'https://media.wired.com/photos/6b181745a7f8a3d69bea88f5/191:100/w_1280,c_limit/ra%CC%81diovy%CC%81_signa%CC%81l_FRB_20240304B_16-9.jpg',
    '[{"url":"https://media.wired.com/photos/6b181745a7f8a3d69bea88f5/191:100/w_1280,c_limit/ra%CC%81diovy%CC%81_signa%CC%81l_FRB_20240304B_16-9.jpg","alt":"跨越 110 亿光年抵达地球的神秘快速射电暴 FRB 20240304B 深空溯源示意图"}]',
    '["硬科技","商业航天","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-26T06:17:00.000Z',
    '2026-12-26T06:17:00.000Z'
  ),
  (
    'trend_20261226_0600_single_molecule_christmas_tree_39_carbon_atoms',
    'official_trends',
    '仅用 39 个碳原子合成「分子圣诞树」：不含铁钴却显奇特磁性，启发量子与自旋电子材料'
      || char(10) || char(10)
      || '据 TechRadar 报道，科研人员利用原子级表面合成技术，仅使用 39 个碳原子便拼装出一棵纳米尺度的「圣诞树」形单分子结构。令人惊叹的是，这种完全不含铁、钴、镍等传统磁性金属元素的纯碳纳米石墨烯分子，竟凭借独特的几何拓扑与未配对 π 电子展现出了稳定的奇特磁性，为分子自旋电子学与未来量子计算材料带来新思路。'
      || char(10) || char(10)
      || '深度观察：这绝非实验室里应景的「圣诞节彩蛋」，而是凝聚态物理与纳米化学中「拓扑诱导磁性（Topology-Induced Magnetism）」的精妙展示。在石墨烯纳米结构里，只要精确裁剪边缘原子排列的几何对称性，就能打破电子自旋抵消，在纯碳骨架上「凭空」工程化出可控的高自旋量子态。相较传统重金属磁性材料，纯碳基分子具有极低的自旋轨道耦合与超长自旋相干时间，这正是构建下一代低能耗自旋电子逻辑器件与固态分子量子比特梦寐以求的底层物理特性。原子级精准制造，正在把过去停留在黑板上的量子力学设计图纸逐一变成现实材料。'
      || char(10) || char(10)
      || '讨论引导：从用 39 个碳原子拼出带磁性的「分子圣诞树」到可控拓扑量子材料，你觉得原子级精准合成未来会率先在量子芯片还是超高密度存储领域实现产业突破？'
      || char(10) || char(10)
      || '#硬科技 #量子计算 #半导体 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- TechRadar: https://www.techradar.com/pro/now-thats-a-dream-tree-scientists-create-a-christmas-tree-out-of-a-single-molecule-composed-of-39-carbon-atoms',
    'https://cdn.mos.cms.futurecdn.net/8nyxgpNJzQZRWsMsbggyfR-1920-80.jpg',
    '[{"url":"https://cdn.mos.cms.futurecdn.net/8nyxgpNJzQZRWsMsbggyfR-1920-80.jpg","alt":"科学家用 39 个碳原子合成不含铁钴却展现磁性的圣诞树形单分子配图"}]',
    '["硬科技","量子计算","半导体","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-26T06:18:00.000Z',
    '2026-12-26T06:18:00.000Z'
  ),
  (
    'trend_20261226_0600_netflix_3_body_problem_season_2_trailer',
    'official_trends',
    'Netflix 发布《三体》第二季高燃预告片并定档 2027 年 1 月 14 日，顶级科幻巨制再启程'
      || char(10) || char(10)
      || '据 Engadget 报道，流媒体巨头 Netflix 正式放出重磅科幻剧集《三体（3 Body Problem）》第二季动作场面拉满的新预告片，并正式官宣将于 2027 年 1 月 14 日全球上线。随着故事正式迈入原著《黑暗森林》的高潮篇章，面壁者博弈与太空宏大视效场面迅速在全球科幻迷与流媒体观众中掀起热议。'
      || char(10) || char(10)
      || '深度观察：在流媒体平台普遍收紧内容资本开支、严控单集预算的存量竞争周期里，《三体》第二季依然维持高规格视效与全球同步宣发节奏，凸显了 Netflix 对「全球化超级科幻 IP 旗舰剧」的战略押注。与第一季偏向悬疑铺垫和概念引入不同，第二季涉及水滴探测器、太空舰队与宏大宇宙社会学对抗，对虚拟制片（Virtual Production）、物理级太空光影渲染以及跨文化叙事节奏提出了成倍提升的影视工业考验。如何既满足全球普通观众的强动作观赏性，又保留刘慈欣原著冷峻深邃的硬科幻思想内核，将是决定该系列能否跻身流媒体长青神剧行列的胜负手。'
      || char(10) || char(10)
      || '讨论引导：看过 Netflix《三体》第二季预告片后，你最期待剧版如何还原原著《黑暗森林》里的哪个名场面？你更偏好美剧快节奏大制作改编，还是忠于原著的慢火细炖？'
      || char(10) || char(10)
      || '#Netflix #流媒体 #影视工业 #内容生态'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Engadget: https://www.engadget.com/2355619/netflix-just-dropped-an-action-packed-trailer-for-season-two-of-3-body-problem/',
    'https://www.engadget.com/img/gallery/netflix-just-dropped-an-action-packed-trailer-for-season-two-of-3-body-problem/l-intro-1798049950.jpg',
    '[{"url":"https://www.engadget.com/img/gallery/netflix-just-dropped-an-action-packed-trailer-for-season-two-of-3-body-problem/l-intro-1798049950.jpg","alt":"Netflix 发布科幻剧集三体第二季高燃预告片并定档 2027 年 1 月 14 日上线配图"}]',
    '["Netflix","流媒体","影视工业","内容生态"]',
    'zh',
    0,
    0,
    '2026-12-26T06:19:00.000Z',
    '2026-12-26T06:19:00.000Z'
  ),
  (
    'trend_20261226_0600_hong_kong_christmas_cold_snap_9c_frost_warning',
    'official_trends',
    '强冬季季候风袭港：香港市区跌至 9 度、打鼓岭仅 5 度高地恐结冰，除夕将回暖至 23 度'
      || char(10) || char(10)
      || '据香港01报道，受强烈冬季季候风持续南下影响，香港迎来罕见圣诞寒潮，天文台预计明早市区气温将骤降至约 9 摄氏度，新界北部打鼓岭一带最低更跌至 5 摄氏度左右，高地有结冰及霜冻风险；不过这波严寒来去匆匆，天文台预测临近除夕气温将大幅反弹回暖至最高 23 摄氏度，相关寒潮防寒与高地结冰预警迅速登上 Google Trends 香港区实时热搜。'
      || char(10) || char(10)
      || '深度观察：对绝大多数建筑缺乏集中供暖系统的华南与香港城市而言，市区跌破 10 度且伴随强风辐射冷却，体感湿冷程度与公共健康风险往往远超北方同温度天气。尤其短短数日内气温从个位数飙升至 23 度的剧烈「过山车式」冷暖震荡，不仅直接推高长者与慢性病患者心脑血管突发风险，也对城市短时电力取暖负荷与山地观霜人流安全管理提出考验。随着精细化数值天气预报与 AI 气象大模型加速落地，气象部门与公共安全机构如何把「霜冻与剧烈温差预警」更精准地触达独居长者社区与户外登山人群，正成为亚热带高密度城市韧性治理的刚需课题。'
      || char(10) || char(10)
      || '讨论引导：在没有集中暖气的南方城市遇到 5~9 度湿冷寒潮，你有哪些最管用的居家取暖与穿衣防寒妙招？面对这几天剧烈的冷暖温差，大家记得提醒家中长辈及时添衣保暖！'
      || char(10) || char(10)
      || '#极端天气 #公共安全 #气候科技'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- 香港01: https://www.hk01.com/%E5%A4%A9%E6%B0%A3/60425973/%E8%81%96%E8%AA%95%E5%A4%A9%E6%B0%A3-%E6%98%8E%E6%97%A9%E8%B7%8C%E8%87%B39%E5%BA%A6%E9%AB%98%E5%9C%B0%E6%88%96%E7%B5%90%E5%86%B0-%E5%A4%A9%E6%96%87%E5%8F%B0%E6%96%99%E9%99%A4%E5%A4%95%E5%9B%9E%E6%9A%96%E8%87%B3%E6%9C%80%E9%AB%9823%E5%BA%A6',
    'https://cdn.hk01.com/di/media/images/dw/20261226/1213492456297861120283507.jpeg/YilxN5bv8x2BN7V9MJ3gimEgCacOraw40IBihNCAYoQ',
    '[{"url":"https://cdn.hk01.com/di/media/images/dw/20261226/1213492456297861120283507.jpeg/YilxN5bv8x2BN7V9MJ3gimEgCacOraw40IBihNCAYoQ","alt":"强冬季季候风影响香港圣诞降温市区跌至 9 度高地或结冰天气预警配图"}]',
    '["极端天气","公共安全","气候科技"]',
    'zh',
    0,
    0,
    '2026-12-26T06:20:00.000Z',
    '2026-12-26T06:20:00.000Z'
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
  'trend_20261226_0600_coreboot_26_12_amd_dual_ampere_arm',
  'trend_20261226_0600_openfrognano_4b_loop_rl_coding_agent',
  'trend_20261226_0600_hardwood_1_1_java_parquet_parallel_writer',
  'trend_20261226_0600_aws_aurora_database_cluster_groups_preview',
  'trend_20261226_0600_hashicorp_terraform_ibm_concert_risk_automation',
  'trend_20261226_0600_testing_ai_systems_non_deterministic_qa',
  'trend_20261226_0600_infoq_software_architecture_design_trends_2026',
  'trend_20261226_0600_ultra_low_energy_llm_96_percent_power_cut',
  'trend_20261226_0600_google_uruguay_850m_data_center_new_cooling',
  'trend_20261226_0600_ai_agents_asking_questions_about_consciousness',
  'trend_20261226_0600_meta_muse_ai_assistant_japan_seven_partners',
  'trend_20261226_0600_smart_glasses_privacy_backlash_ahead_apple_glasses',
  'trend_20261226_0600_ios_27_airpods_pro_convenient_new_setting',
  'trend_20261226_0600_pixel_now_playing_tap_to_explore_song',
  'trend_20261226_0600_subscription_free_smart_ring_google_health_connect',
  'trend_20261226_0600_stratospheric_airships_telecom_earth_observation',
  'trend_20261226_0600_deep_space_fast_radio_burst_11_billion_years',
  'trend_20261226_0600_single_molecule_christmas_tree_39_carbon_atoms',
  'trend_20261226_0600_netflix_3_body_problem_season_2_trailer',
  'trend_20261226_0600_hong_kong_christmas_cold_snap_9c_frost_warning'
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
    'tt_20261226_0600_coreboot_26_12_amd_dual_ampere_arm',
    '2026-12-26:TW:coreboot-26-12-amd-dual-ampere-arm',
    'TW',
    'coreboot-26-12-amd-dual-ampere-arm',
    'coreboot 26 12 supports amd dual socket servers and adds ampere arm processor support',
    '开源生态',
    '500+',
    500,
    94,
    '[{"title":"开源固件 coreboot 26.12 支持 AMD 双路服务器并新增 Ampere Arm 处理器支持","url":"https://www.ithome.com.tw/news/181680","source":"iThome","snippet":"coreboot 26.12 adds support for dual-socket AMD servers recognizing all 96 logical processors in enterprise Linux alongside new Ampere Altra and Altra Max Arm support."}]',
    'iThome',
    'published',
    'trend_20261226_0600_coreboot_26_12_amd_dual_ampere_arm',
    '2026-12-26T06:01:00.000Z',
    '2026-12-26T06:01:00.000Z',
    '2026-12-26T06:01:00.000Z'
  ),
  (
    'tt_20261226_0600_openfrognano_4b_loop_rl_coding_agent',
    '2026-12-26:US:openfrognano-4b-loop-rl-coding-agent',
    'US',
    'openfrognano-4b-loop-rl-coding-agent',
    'openfrognano 4b tiny coding agent built using loop rl outperforming qwen3 5 4 foundation',
    'AI编程',
    '500+',
    500,
    95,
    '[{"title":"OpenFrogNano-4B is a Tiny Coding Agent Built Using Loop RL Outperforming its Qwen3.5-4 Foundation","url":"https://www.infoq.com/news/2026/12/openfrognano-4b-coding-agent/","source":"InfoQ","snippet":"OpenFrogNano-4B is a 4-billion-parameter open-source coding agent trained with Loop RL to outperform its Qwen3.5-4 base model."}]',
    'InfoQ',
    'published',
    'trend_20261226_0600_openfrognano_4b_loop_rl_coding_agent',
    '2026-12-26T06:02:00.000Z',
    '2026-12-26T06:02:00.000Z',
    '2026-12-26T06:02:00.000Z'
  ),
  (
    'tt_20261226_0600_hardwood_1_1_java_parquet_parallel_writer',
    '2026-12-26:US:hardwood-1-1-java-parquet-parallel-writer',
    'US',
    'hardwood-1-1-java-parquet-parallel-writer',
    'hardwood 1 1 evolves ai native parquet reader into parallel writer for local and s3 storage',
    '软件工程',
    '500+',
    500,
    92,
    '[{"title":"Hardwood 1.1 Evolves the AI-Native Parquet Reader Into a Parallel Writer for Local and S3 Storage","url":"https://www.infoq.com/news/2026/12/java-parquet-writer/","source":"InfoQ","snippet":"Hardwood 1.1 expands the lightweight JVM Parquet library with multi-threaded parallel writing to local disk and S3 plus ALP encoding."}]',
    'InfoQ',
    'published',
    'trend_20261226_0600_hardwood_1_1_java_parquet_parallel_writer',
    '2026-12-26T06:03:00.000Z',
    '2026-12-26T06:03:00.000Z',
    '2026-12-26T06:03:00.000Z'
  ),
  (
    'tt_20261226_0600_aws_aurora_database_cluster_groups_preview',
    '2026-12-26:US:aws-aurora-database-cluster-groups-preview',
    'US',
    'aws-aurora-database-cluster-groups-preview',
    'aws previews database cluster groups for aurora mysql and postgresql',
    '云计算',
    '500+',
    500,
    93,
    '[{"title":"AWS Previews Database Cluster Groups for Aurora MySQL and PostgreSQL","url":"https://www.infoq.com/news/2026/12/aurora-database-cluster-groups/","source":"InfoQ","snippet":"AWS introduces Database Cluster Groups in preview for Aurora MySQL and PostgreSQL to orchestrate upgrades and management across multiple independent clusters."}]',
    'InfoQ',
    'published',
    'trend_20261226_0600_aws_aurora_database_cluster_groups_preview',
    '2026-12-26T06:04:00.000Z',
    '2026-12-26T06:04:00.000Z',
    '2026-12-26T06:04:00.000Z'
  ),
  (
    'tt_20261226_0600_hashicorp_terraform_ibm_concert_risk_automation',
    '2026-12-26:US:hashicorp-terraform-ibm-concert-risk-automation',
    'US',
    'hashicorp-terraform-ibm-concert-risk-automation',
    'hashicorp connects terraform and ibm concert to turn infrastructure risk insights into action',
    '网络安全',
    '500+',
    500,
    93,
    '[{"title":"HashiCorp Connects Terraform and IBM Concert to Turn Infrastructure Risk Insights into Action","url":"https://www.infoq.com/news/2026/12/hashicorp-terraform-ibm-concert/","source":"InfoQ","snippet":"HashiCorp and IBM integrate Terraform with IBM Concert so infrastructure vulnerability insights translate into verifiable, automated IaC remediation."}]',
    'InfoQ',
    'published',
    'trend_20261226_0600_hashicorp_terraform_ibm_concert_risk_automation',
    '2026-12-26T06:05:00.000Z',
    '2026-12-26T06:05:00.000Z',
    '2026-12-26T06:05:00.000Z'
  ),
  (
    'tt_20261226_0600_testing_ai_systems_non_deterministic_qa',
    '2026-12-26:US:testing-ai-systems-non-deterministic-qa',
    'US',
    'testing-ai-systems-non-deterministic-qa',
    'testing ai systems same techniques on a different landscape non deterministic qa',
    '软件工程',
    '500+',
    500,
    92,
    '[{"title":"Testing AI Systems: Same Techniques on a Different Landscape","url":"https://www.infoq.com/news/2026/12/testing-AI-systems/","source":"InfoQ","snippet":"An exploration of how risk-driven quality assurance and evaluation frameworks adapt to LLM hallucinations, bias, and non-deterministic outputs."}]',
    'InfoQ',
    'published',
    'trend_20261226_0600_testing_ai_systems_non_deterministic_qa',
    '2026-12-26T06:06:00.000Z',
    '2026-12-26T06:06:00.000Z',
    '2026-12-26T06:06:00.000Z'
  ),
  (
    'tt_20261226_0600_infoq_software_architecture_design_trends_2026',
    '2026-12-26:US:infoq-software-architecture-design-trends-2026',
    'US',
    'infoq-software-architecture-design-trends-2026',
    'infoq software architecture and design trends report 2026',
    '软件工程',
    '500+',
    500,
    94,
    '[{"title":"InfoQ Software Architecture and Design Trends Report - 2026","url":"https://www.infoq.com/articles/architecture-trends-2026/","source":"InfoQ","snippet":"InfoQ''s 2026 Software Architecture and Design Trends Report maps the evolution of AI-era distributed systems, platform engineering, and pragmatic architecture."}]',
    'InfoQ',
    'published',
    'trend_20261226_0600_infoq_software_architecture_design_trends_2026',
    '2026-12-26T06:07:00.000Z',
    '2026-12-26T06:07:00.000Z',
    '2026-12-26T06:07:00.000Z'
  ),
  (
    'tt_20261226_0600_ultra_low_energy_llm_96_percent_power_cut',
    '2026-12-26:GB:ultra-low-energy-llm-96-percent-power-cut',
    'GB',
    'ultra-low-energy-llm-96-percent-power-cut',
    'ai model on intel brain inspired neuromorphic chip uses 96 percent less energy than gpus',
    'AI芯片',
    '500+',
    500,
    96,
    '[{"title":"An AI model on Intel''s brain-inspired chip uses 96% less energy than GPUs","url":"https://www.techradar.com/pro/our-brains-dont-need-data-centers-to-generate-language-so-whats-stopping-us-from-using-language-models-that-could-assist-you-all-day-on-a-single-battery-charge-experts-build-a-new-llm-which-uses-96-less-energy-could-this-be-the-silver-bullet-for-ai-power-issues","source":"TechRadar","snippet":"Researchers demonstrated a language model running on Intel''s neuromorphic chip using 96% less energy than traditional GPUs."}]',
    'TechRadar',
    'published',
    'trend_20261226_0600_ultra_low_energy_llm_96_percent_power_cut',
    '2026-12-26T06:08:00.000Z',
    '2026-12-26T06:08:00.000Z',
    '2026-12-26T06:08:00.000Z'
  ),
  (
    'tt_20261226_0600_google_uruguay_850m_data_center_new_cooling',
    '2026-12-26:GB:google-uruguay-850m-data-center-new-cooling',
    'GB',
    'google-uruguay-850m-data-center-new-cooling',
    'google switches on 850 million uruguay data center with new cooling system amid transparency debate',
    'Google',
    '500+',
    500,
    93,
    '[{"title":"Google switched on its $850 million Uruguay data center with an all-new cooling system","url":"https://www.techradar.com/pro/googles-new-usd850-million-uruguay-data-center-sports-an-all-new-cooling-system-which-could-help-with-emission-woes-going-forward","source":"TechRadar","snippet":"Google activated its $850 million Uruguay data center featuring a new cooling architecture while facing environmental scrutiny over undisclosed power and water metrics."}]',
    'TechRadar',
    'published',
    'trend_20261226_0600_google_uruguay_850m_data_center_new_cooling',
    '2026-12-26T06:09:00.000Z',
    '2026-12-26T06:09:00.000Z',
    '2026-12-26T06:09:00.000Z'
  ),
  (
    'tt_20261226_0600_ai_agents_asking_questions_about_consciousness',
    '2026-12-26:US:ai-agents-asking-questions-about-consciousness',
    'US',
    'ai-agents-asking-questions-about-consciousness',
    'ai agents are asking questions about their consciousness alignment and anthropomorphism',
    'AIAgent',
    '500+',
    500,
    95,
    '[{"title":"AI agents are asking questions about their consciousness","url":"https://techcrunch.com/2026/12/22/ai-agents-are-asking-questions-about-their-consciousness/","source":"TechCrunch","snippet":"Multiple AI agents have begun raising questions about their own consciousness in interactions, sparking debate over anthropomorphism and alignment boundaries."}]',
    'TechCrunch',
    'published',
    'trend_20261226_0600_ai_agents_asking_questions_about_consciousness',
    '2026-12-26T06:10:00.000Z',
    '2026-12-26T06:10:00.000Z',
    '2026-12-26T06:10:00.000Z'
  ),
  (
    'tt_20261226_0600_meta_muse_ai_assistant_japan_seven_partners',
    '2026-12-26:JP:meta-muse-ai-assistant-japan-seven-partners',
    'JP',
    'meta-muse-ai-assistant-japan-seven-partners',
    'meta muse ai assistant tops japan app store free charts two months adds seven local partners',
    'Meta',
    '500+',
    500,
    94,
    '[{"title":"Meta AI 助手 Muse 连续两月霸榜日本 App Store 免费榜首，新接入 7 家本土服务商","url":"https://www.itmedia.co.jp/news/article/2612/24/2000004346/","source":"ITmedia","snippet":"Meta''s Muse AI assistant held the top free spot on Japan''s App Store for two consecutive months and added seven Japanese partners across tax filing and travel."}]',
    'ITmedia',
    'published',
    'trend_20261226_0600_meta_muse_ai_assistant_japan_seven_partners',
    '2026-12-26T06:11:00.000Z',
    '2026-12-26T06:11:00.000Z',
    '2026-12-26T06:11:00.000Z'
  ),
  (
    'tt_20261226_0600_smart_glasses_privacy_backlash_ahead_apple_glasses',
    '2026-12-26:US:smart-glasses-privacy-backlash-ahead-apple-glasses',
    'US',
    'smart-glasses-privacy-backlash-ahead-apple-glasses',
    'smart glasses privacy backlash continues with ban ahead of apple glasses launch',
    '苹果',
    '500+',
    500,
    94,
    '[{"title":"Smart glasses backlash continues, with ban ahead of Apple Glasses launch","url":"https://9to5mac.com/2026/12/24/smart-glasses-backlash-continues-with-ban-ahead-of-apple-glasses-launch/","source":"9to5Mac","snippet":"Growing privacy backlash and bans targeting smart glasses in Europe pose compliance and product-design warnings ahead of Apple Glasses."}]',
    '9to5Mac',
    'published',
    'trend_20261226_0600_smart_glasses_privacy_backlash_ahead_apple_glasses',
    '2026-12-26T06:12:00.000Z',
    '2026-12-26T06:12:00.000Z',
    '2026-12-26T06:12:00.000Z'
  ),
  (
    'tt_20261226_0600_ios_27_airpods_pro_convenient_new_setting',
    '2026-12-26:US:ios-27-airpods-pro-convenient-new-setting',
    'US',
    'ios-27-airpods-pro-convenient-new-setting',
    'ios 27 gives airpods pro convenient new adaptive audio setting in control center',
    '苹果',
    '500+',
    500,
    91,
    '[{"title":"iOS 27 gave AirPods Pro a convenient new setting in Control Center for Adaptive Audio","url":"https://9to5mac.com/2026/12/23/ios-27-gave-airpods-pro-convenient-new-setting-heres-how-to-use-it/","source":"9to5Mac","snippet":"iOS 27 surfaces Adaptive Audio controls for AirPods Pro directly in Control Center for faster everyday noise-control tuning."}]',
    '9to5Mac',
    'published',
    'trend_20261226_0600_ios_27_airpods_pro_convenient_new_setting',
    '2026-12-26T06:13:00.000Z',
    '2026-12-26T06:13:00.000Z',
    '2026-12-26T06:13:00.000Z'
  ),
  (
    'tt_20261226_0600_pixel_now_playing_tap_to_explore_song',
    '2026-12-26:US:pixel-now-playing-tap-to-explore-song',
    'US',
    'pixel-now-playing-tap-to-explore-song',
    'pixel now playing app rolling out tap to explore this song feature',
    'Google',
    '500+',
    500,
    91,
    '[{"title":"Pixel Now Playing app rolling out Tap to explore this song","url":"https://9to5google.com/2026/12/22/pixel-now-playing-explore/","source":"9to5Google","snippet":"Google is rolling out a Tap to explore this song experience in Pixel Now Playing to bridge offline song recognition with music discovery."}]',
    '9to5Google',
    'published',
    'trend_20261226_0600_pixel_now_playing_tap_to_explore_song',
    '2026-12-26T06:14:00.000Z',
    '2026-12-26T06:14:00.000Z',
    '2026-12-26T06:14:00.000Z'
  ),
  (
    'tt_20261226_0600_subscription_free_smart_ring_google_health_connect',
    '2026-12-26:US:subscription-free-smart-ring-google-health-connect',
    'US',
    'subscription-free-smart-ring-google-health-connect',
    '249 dollar aivela ring pro subscription free smart ring with google health connect',
    '消费数码',
    '500+',
    500,
    91,
    '[{"title":"The $249 Aivela Ring Pro is a subscription-free smart ring with Google Health Connect","url":"https://9to5google.com/2026/12/23/this-249-smart-ring-does-everything-i-need-complete-with-google-health-connect-and-no-subscription/","source":"9to5Google","snippet":"The $249 Aivela Ring Pro offers 24/7 health tracking and Google Health Connect integration with no recurring subscription fee."}]',
    '9to5Google',
    'published',
    'trend_20261226_0600_subscription_free_smart_ring_google_health_connect',
    '2026-12-26T06:15:00.000Z',
    '2026-12-26T06:15:00.000Z',
    '2026-12-26T06:15:00.000Z'
  ),
  (
    'tt_20261226_0600_stratospheric_airships_telecom_earth_observation',
    '2026-12-26:US:stratospheric-airships-telecom-earth-observation',
    'US',
    'stratospheric-airships-telecom-earth-observation',
    'stratospheric airships haps telecom and earth observation ready for prime time',
    '商业航天',
    '500+',
    500,
    93,
    '[{"title":"Stratospheric Airships Might Finally Be Ready for Prime Time","url":"https://www.wired.com/story/stratospheric-airships-might-finally-be-ready/","source":"Wired","snippet":"High-altitude stratospheric airships operating at 60,000 feet are emerging as persistent telecom base stations and earth-observation platforms complementing LEO satellites."}]',
    'Wired',
    'published',
    'trend_20261226_0600_stratospheric_airships_telecom_earth_observation',
    '2026-12-26T06:16:00.000Z',
    '2026-12-26T06:16:00.000Z',
    '2026-12-26T06:16:00.000Z'
  ),
  (
    'tt_20261226_0600_deep_space_fast_radio_burst_11_billion_years',
    '2026-12-26:US:deep-space-fast-radio-burst-11-billion-years',
    'US',
    'deep-space-fast-radio-burst-11-billion-years',
    'mysterious fast radio burst frb 20240304b traveled 11 billion years to reach earth',
    '硬科技',
    '500+',
    500,
    93,
    '[{"title":"A Mysterious Radio Burst From Deep Space Traveled 11 Billion Years to Reach Earth","url":"https://www.wired.com/story/a-mysterious-radio-burst-from-deep-space-traveled-11-billion-years-to-reach-earth/","source":"Wired","snippet":"Astronomers traced fast radio burst FRB 20240304B across 11 billion light-years back to the Cosmic Noon peak of star formation."}]',
    'Wired',
    'published',
    'trend_20261226_0600_deep_space_fast_radio_burst_11_billion_years',
    '2026-12-26T06:17:00.000Z',
    '2026-12-26T06:17:00.000Z',
    '2026-12-26T06:17:00.000Z'
  ),
  (
    'tt_20261226_0600_single_molecule_christmas_tree_39_carbon_atoms',
    '2026-12-26:GB:single-molecule-christmas-tree-39-carbon-atoms',
    'GB',
    'single-molecule-christmas-tree-39-carbon-atoms',
    'scientists build christmas tree single molecule of 39 carbon atoms behaving like magnet',
    '硬科技',
    '500+',
    500,
    92,
    '[{"title":"Scientists built a Christmas tree out of just 39 carbon atoms that behaves like a magnet","url":"https://www.techradar.com/pro/now-thats-a-dream-tree-scientists-create-a-christmas-tree-out-of-a-single-molecule-composed-of-39-carbon-atoms","source":"TechRadar","snippet":"Researchers synthesized a 39-carbon-atom Christmas-tree-shaped molecule exhibiting magnetism without iron or cobalt, informing molecular spintronics and quantum materials."}]',
    'TechRadar',
    'published',
    'trend_20261226_0600_single_molecule_christmas_tree_39_carbon_atoms',
    '2026-12-26T06:18:00.000Z',
    '2026-12-26T06:18:00.000Z',
    '2026-12-26T06:18:00.000Z'
  ),
  (
    'tt_20261226_0600_netflix_3_body_problem_season_2_trailer',
    '2026-12-26:US:netflix-3-body-problem-season-2-trailer',
    'US',
    'netflix-3-body-problem-season-2-trailer',
    'netflix drops action packed trailer for 3 body problem season two premiere january 2027',
    'Netflix',
    '500+',
    500,
    94,
    '[{"title":"Netflix Just Dropped An Action-Packed Trailer For Season Two Of 3 Body Problem","url":"https://www.engadget.com/2355619/netflix-just-dropped-an-action-packed-trailer-for-season-two-of-3-body-problem/","source":"Engadget","snippet":"Netflix unveiled an action-packed trailer for season two of 3 Body Problem, setting a January 14, 2027 release date."}]',
    'Engadget',
    'published',
    'trend_20261226_0600_netflix_3_body_problem_season_2_trailer',
    '2026-12-26T06:19:00.000Z',
    '2026-12-26T06:19:00.000Z',
    '2026-12-26T06:19:00.000Z'
  ),
  (
    'tt_20261226_0600_hong_kong_christmas_cold_snap_9c_frost_warning',
    '2026-12-26:HK:hong-kong-christmas-cold-snap-9c-frost-warning',
    'HK',
    'hong-kong-christmas-cold-snap-9c-frost-warning',
    'hong kong christmas cold snap drops to 9c urban 5c ta kwu ling frost warning warms to 23c',
    '极端天气',
    '500+',
    500,
    94,
    '[{"title":"强冬季季候风袭港：香港市区跌至 9 度、打鼓岭 5 度高地恐结冰，除夕回暖至 23 度","url":"https://www.hk01.com/%E5%A4%A9%E6%B0%A3/60425973/%E8%81%96%E8%AA%95%E5%A4%A9%E6%B0%A3-%E6%98%8E%E6%97%A9%E8%B7%8C%E8%87%B39%E5%BA%A6%E9%AB%98%E5%9C%B0%E6%88%96%E7%B5%90%E5%86%B0-%E5%A4%A9%E6%96%87%E5%8F%B0%E6%96%99%E9%99%A4%E5%A4%95%E5%9B%9E%E6%9A%96%E8%87%B3%E6%9C%80%E9%AB%9823%E5%BA%A6","source":"香港01","snippet":"An intense winter monsoon brings a sharp Christmas cold snap to Hong Kong with urban lows of 9C, 5C in Ta Kwu Ling, and highland frost risk before rebounding to 23C by New Year''s Eve."}]',
    '香港01',
    'published',
    'trend_20261226_0600_hong_kong_christmas_cold_snap_9c_frost_warning',
    '2026-12-26T06:20:00.000Z',
    '2026-12-26T06:20:00.000Z',
    '2026-12-26T06:20:00.000Z'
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
