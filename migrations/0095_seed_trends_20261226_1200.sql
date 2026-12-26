-- Idempotent seed migration for 2026-12-26 12:00 UTC batch of 20 AI-polished Chinese trend posts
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
    'trend_20261226_1200_cloudflare_infire_rust_inference_engine',
    'official_trends',
    'Cloudflare 开源 Rust 大模型推理引擎 Infire，面向边缘算力极致压榨 GPU 利用率'
      || char(10) || char(10)
      || '据 InfoQ 报道，Cloudflare 正式开源基于 Rust 语言打造的 LLM 推理引擎 Infire。该项目面向 Workers AI 全球边缘推理场景设计，旨在通过底层内存布局与调度优化大幅提升 GPU 利用率、降低单位 Token 推理成本，并在不牺牲首字延迟的前提下提高并发吞吐量，现已作为工程参考实现向开发者社区开放。'
      || char(10) || char(10)
      || '深度观察：长期以来，大模型推理框架大多以 Python 作为编排胶水层、底层再桥接 C++/CUDA 算子，在高并发多租户与 Serverless 边缘节点上，Python 运行时的 GIL 锁开销、内存碎片与冷启动延迟往往成为吞吐瓶颈。Cloudflare 用纯 Rust 重写核心推理调度栈，本质上是把边缘云在零拷贝网络与低延迟运行时上的系统工程功底平移到了 AI 推理基础设施层——既避免了垃圾回收带来的长尾抖动，也能在显存紧张的异构 GPU 池中实现更精细的批处理与资源隔离。'
      || char(10) || char(10)
      || '讨论引导：在大模型推理底座选型中，你认为 Rust 编写的轻量级推理引擎（如 Infire、Candle、Mistral.rs）会在未来两年逐步替代 Python+C++ 架构成为生产主流，还是更适合边缘与 Serverless 等特定高并发场景？'
      || char(10) || char(10)
      || '#AI算力 #基础设施 #软件工程 #云计算'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- InfoQ: https://www.infoq.com/news/2026/12/cloudflare-infire-rust-inference/',
    'https://res.infoq.com/news/2026/12/cloudflare-infire-rust-inference/en/headerimage/claude-code-creator-workflow-1798278977502.jpeg',
    '[{"url":"https://res.infoq.com/news/2026/12/cloudflare-infire-rust-inference/en/headerimage/claude-code-creator-workflow-1798278977502.jpeg","alt":"Cloudflare 开源基于 Rust 的大模型推理引擎 Infire 提升 GPU 利用率配图"}]',
    '["AI算力","基础设施","软件工程","云计算"]',
    'zh',
    0,
    0,
    '2026-12-26T12:01:00.000Z',
    '2026-12-26T12:01:00.000Z'
  ),
  (
    'trend_20261226_1200_cloudflare_radar_2026_bots_claude_pqtls',
    'official_trends',
    'Cloudflare Radar 2026 报告：机器人流量首超人类，Claude 领跑智能体请求，PQ-TLS 达 73%'
      || char(10) || char(10)
      || '据 InfoQ 报道，Cloudflare 发布《Radar 2026 年度互联网报告》揭示了三项里程碑式拐点：全球自动化机器人流量首次超过人类访问占比；在蓬勃兴起的 Agentic 智能体自动化请求中，Claude 稳居调用榜首；同时，面向抗量子威胁的后量子加密传输协议 PQ-TLS 覆盖率已迅速攀升至 73%。'
      || char(10) || char(10)
      || '深度观察：这组数据勾勒出 2026 年互联网底层结构的深刻重构。当自动化爬虫与 AI Agent 流量成为网络主体，传统基于验证码和粗粒度 IP 限流的 WAF 防护逻辑已难以为继，站点必须尽快建立面向机器访问的身份认证、速率计费与结构化内容协议（如 llms.txt 与签名 Agent 凭证）。而 PQ-TLS 渗透率突破七成则说明，在浏览器与头部 CDN 厂商的默认开启推动下，互联网正在以远超预期的速度完成对「先窃取、后解密」量子攻击风险的底层加密迁移。'
      || char(10) || char(10)
      || '讨论引导：当网站超过一半的流量来自各类爬虫与 AI Agent 时，你的产品或站点会选择更严厉的拦截封禁，还是主动为合规智能体提供专门的 API 与结构化数据入口？'
      || char(10) || char(10)
      || '#网络安全 #后量子密码 #AIAgent #Claude'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- InfoQ: https://www.infoq.com/news/2026/12/cloudflare-radar-2026/',
    'https://res.infoq.com/news/2026/12/cloudflare-radar-2026/en/headerimage/hCloudflare2026-1798266198109.jpg',
    '[{"url":"https://res.infoq.com/news/2026/12/cloudflare-radar-2026/en/headerimage/hCloudflare2026-1798266198109.jpg","alt":"Cloudflare Radar 2026 年度互联网报告揭示机器人流量占比与后量子加密进展配图"}]',
    '["网络安全","后量子密码","AIAgent","Claude"]',
    'zh',
    0,
    0,
    '2026-12-26T12:02:00.000Z',
    '2026-12-26T12:02:00.000Z'
  ),
  (
    'trend_20261226_1200_aws_ebs_adaptive_volumes_multi_az',
    'official_trends',
    'AWS 推出按量计费 EBS 自适应卷与双可用区同步复制卷，兼顾成本弹性与零数据丢失'
      || char(10) || char(10)
      || '据 InfoQ 报道，AWS 为 Amazon EBS 块存储推出两项重磅能力：一是按实际写入存储量计费的自适应卷 Adaptive Volumes（包含 gp3a 与 io2a），帮助企业消除传统预置容量带来的闲置浪费；二是支持跨双可用区同步复制的 Multi-AZ Volumes，可在单可用区故障切换时实现 RPO=0 的零数据丢失保障。'
      || char(10) || char(10)
      || '深度观察：云上块存储长期存在两大运维顽疾：一方面，为防止磁盘写满导致数据库宕机，团队往往被迫按峰值预留 30%~50% 的冗余空间并持续为空气付费；另一方面，传统 EBS 卷绑定单一可用区，想要实现跨 AZ 强一致高可用只能在应用或数据库层自行搭建主从同步，既耗费额外算力又增加脑裂治理复杂度。Adaptive Volumes 与 Multi-AZ Volumes 的组合，本质上是把存储的「空间精简配置」与「跨区同步容灾」统一下沉至云基础设施层，显著降低了有状态服务在云上实现 FinOps 降本与高可用架构的门槛。'
      || char(10) || char(10)
      || '讨论引导：在你们的云上数据库或有状态集群运维中，为了避免磁盘打满通常会预留多少冗余容量？面对原生跨 AZ 块存储，你会放心把部分数据库容灾职责下交给云存储层吗？'
      || char(10) || char(10)
      || '#云计算 #高可用架构 #基础设施 #企业运维'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- InfoQ: https://www.infoq.com/news/2026/12/aws-ebs-adaptive-volumes/',
    'https://res.infoq.com/news/2026/12/aws-ebs-adaptive-volumes/en/headerimage/generatedHeaderImage-1797174792261.jpg',
    '[{"url":"https://res.infoq.com/news/2026/12/aws-ebs-adaptive-volumes/en/headerimage/generatedHeaderImage-1797174792261.jpg","alt":"AWS 为 Amazon EBS 推出按实际用量计费的自适应卷与双可用区同步卷配图"}]',
    '["云计算","高可用架构","基础设施","企业运维"]',
    'zh',
    0,
    0,
    '2026-12-26T12:03:00.000Z',
    '2026-12-26T12:03:00.000Z'
  ),
  (
    'trend_20261226_1200_all_tech_debt_not_created_equal_business_case',
    'official_trends',
    '技术债并非都要清零：架构师拆解量化商业回报的 6 个问题与 AI 编程放大效应'
      || char(10) || char(10)
      || '据 InfoQ 分享，资深架构师 Joy Ebertz 在专题演讲中指出，并非所有技术债都值得投入精力清理。她系统梳理了用于评估技术债优先级的 6 个核心问题，演示如何把底层重构诉求转化为业务方听得懂的商业回报账本，并重点剖析了 AI 生成代码如何加速并放大既有架构债务的复合风险。'
      || char(10) || char(10)
      || '深度观察：研发团队在申请重构排期时最常踩的坑，是用「代码不够优雅」这种纯技术洁癖去说服业务方，结果往往被需求优先级无情淹没。真正成熟的技术债治理应当像金融资产负债表一样区分「高息债」（高频变更核心链路上的耦合与缺陷）和「低息债」（几乎不再触碰的边缘旧模块）。更值得警惕的是，进入 AI 编程时代后，Copilot 与 Coding Agent 极其擅长顺着现有代码库的坏模式批量复制粘贴，一处未被治理的坏抽象会在几周内被 AI 扩散成几十个相似文件，令系统维护成本呈指数级失控。'
      || char(10) || char(10)
      || '讨论引导：在你们团队引入 AI 编程工具后，有没有发现旧代码里的坏味道被 AI 快速复制扩散？你平时都是怎么向产品和业务方争取技术债重构排期的？'
      || char(10) || char(10)
      || '#软件工程 #AI编程 #行业观察 #企业运维'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- InfoQ: https://www.infoq.com/presentations/prioritizing-technical-debt-business-case/',
    'https://res.infoq.com/presentations/prioritizing-technical-debt-business-case/en/card_header_image/twitterCard-1795610109924.jpg',
    '[{"url":"https://res.infoq.com/presentations/prioritizing-technical-debt-business-case/en/card_header_image/twitterCard-1795610109924.jpg","alt":"资深架构师在 InfoQ 演讲中解析如何量化评估技术债商业回报及 AI 代码放大效应配图"}]',
    '["软件工程","AI编程","行业观察","企业运维"]',
    'zh',
    0,
    0,
    '2026-12-26T12:04:00.000Z',
    '2026-12-26T12:04:00.000Z'
  ),
  (
    'trend_20261226_1200_microsoft_winapp_cli_0_9_devtools_hot_reload',
    'official_trends',
    '微软发布 WinApp CLI 0.9 公测版：补齐热重载与 DevTools，新增文档检索命令 winapp ask'
      || char(10) || char(10)
      || '据 InfoQ 报道，微软面向 Windows 开发者推出命令行工具 WinApp CLI 0.9.0 公开测试版。新版本为声明式 UI 框架 Microsoft.UI.Reactor 引入实验性 DevTools、热重载（Hot Reload）及渲染性能剖析工具，并新增支持直接检索 WinUI 示例与 Microsoft Learn 文档的 `winapp ask` 命令。'
      || char(10) || char(10)
      || '深度观察：长期以来，Windows 原生桌面开发相比现代 Web 与 Flutter 生态最大的体验落差，在于对重型 Visual Studio IDE 的深度绑定以及缓慢的编译调试反馈环。微软通过 WinApp CLI 将项目初始化、热重载、渲染剖析与 `winapp ask` 命令行文档检索整合进轻量级终端工作流，不仅迎合了当下开发者偏爱轻量化编辑器与终端驱动开发的习惯，更天然适配了 AI 编程智能体调用 CLI 工具自动查阅官方 WinUI 规范、构建并验证桌面应用的自动化闭环。'
      || char(10) || char(10)
      || '讨论引导：如果你现在需要开发一款面向 Windows 平台的桌面客户端，你会优先选择 Electron / Tauri 这类跨端 Web 方案，还是考虑微软不断现代化的原生 WinUI 工具链？'
      || char(10) || char(10)
      || '#微软 #软件工程 #开源生态 #产品设计'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- InfoQ: https://www.infoq.com/news/2026/12/microsoft-winapp-cli-09/',
    'https://res.infoq.com/news/2026/12/microsoft-winapp-cli-09/en/headerimage/generatedHeaderImage-1798055406893.jpg',
    '[{"url":"https://res.infoq.com/news/2026/12/microsoft-winapp-cli-09/en/headerimage/generatedHeaderImage-1798055406893.jpg","alt":"微软发布 WinApp CLI 0.9 公测版带来热重载 DevTools 与文档检索命令配图"}]',
    '["微软","软件工程","开源生态","产品设计"]',
    'zh',
    0,
    0,
    '2026-12-26T12:05:00.000Z',
    '2026-12-26T12:05:00.000Z'
  ),
  (
    'trend_20261226_1200_skullet_smart_skeleton_loader_react_vue_svelte',
    'official_trends',
    '跨框架开源骨架屏库 Skullet 走红：自动测量真实组件布局，告别手写重复占位模板'
      || char(10) || char(10)
      || '据 InfoQ 报道，前端开源社区推出跨框架智能骨架屏库 Skullet。与传统需要为每个页面手工维护一套骨架 HTML/CSS 的做法不同，Skullet 通过传入示例数据在不可见状态下测量真实组件的几何布局，并自动描摹生成精准的占位轮廓，目前已全面支持 React、Vue、Svelte 以及原生 JavaScript。'
      || char(10) || char(10)
      || '深度观察：在前端工程实践中，手写骨架屏一直是典型的「高维护成本低复用率」痛点——只要业务组件改了一行间距、增删一个标签，对应的 Skeleton 组件就会立刻失真，导致数据加载完成瞬间出现刺眼的累积布局偏移（CLS）。Skullet 将骨架屏从「人工双重维护的静态副本」转变为「由真实组件结构自动派生的投影」，既守住了单一事实来源（Single Source of Truth）的软件工程原则，也显著降低了多框架设计系统打磨首屏加载体验的心智负担。'
      || char(10) || char(10)
      || '讨论引导：在你们的前端项目中，骨架屏通常是手写一套独立的占位组件，还是干脆只放一个通用的 Loading Spinner？这种自动测量真实组件生成骨架屏的思路你觉得靠谱吗？'
      || char(10) || char(10)
      || '#开源生态 #软件工程 #产品设计 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- InfoQ: https://www.infoq.com/news/2026/12/skullet-skeleton-loader-react/',
    'https://res.infoq.com/news/2026/12/skullet-skeleton-loader-react/en/headerimage/generatedHeaderImage-1798014100855.jpg',
    '[{"url":"https://res.infoq.com/news/2026/12/skullet-skeleton-loader-react/en/headerimage/generatedHeaderImage-1798014100855.jpg","alt":"跨框架开源智能骨架屏库 Skullet 支持 React Vue 与 Svelte 自动布局描摹配图"}]',
    '["开源生态","软件工程","产品设计","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-26T12:06:00.000Z',
    '2026-12-26T12:06:00.000Z'
  ),
  (
    'trend_20261226_1200_musk_spacex_xai_cpp_looped_model_training',
    'official_trends',
    '马斯克揭 SpaceX 与 xAI 自研 C/C++ 训练架构：3.6 兆参数循环模型周期从半年缩至 20 天'
      || char(10) || char(10)
      || '据 TechNews 科技新报报道，马斯克证实 xAI 已正式启动规模达 3.6 兆参数、训练语料约 130 兆 Token 的全新循环模型（Looped Model）训练任务。凭借 SpaceX 与 xAI 团队联手打造、高度贴近底层硬件的自研 C/C++ 训练架构优化，原本预计耗时 6 个月的超大规模训练周期已被压缩至约 20 天。'
      || char(10) || char(10)
      || '深度观察：前沿大模型竞赛正在从单纯的「比拼谁买的 GPU 多」，全面升级为「底层系统工程与算法架构协同压榨」的硬核较量。一方面，Looped Model 通过权重循环复用试图在有限参数存储下换取更深层的推理计算深度；另一方面，绕开层层通用抽象框架、借鉴航空航天实时控制领域的 C/C++ 贴片级调优与通信重叠调度，能把十万卡级集群的有效算力利用率（MFU）推向极限。当同等算力集群的训练周期缩短近一个数量级，前沿实验室的实验迭代速度本身就会形成难以逾越的护城河。'
      || char(10) || char(10)
      || '讨论引导：当头部 AI 实验室开始用纯 C/C++ 贴近硬件重写整套分布式训练栈，你认为未来大模型算力竞争的胜负手会更偏向「芯片与电力规模」，还是「底层系统软件效率」？'
      || char(10) || char(10)
      || '#AI算力 #SpaceX #软件工程 #基础设施'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- TechNews: https://technews.tw/2026/12/26/cc/',
    'https://img.technews.tw/wp-content/uploads/2026/12/23100401/Starship-Flight-16-marked-the-first-time-that-an-orbital-rocket-has-been-recovered-in-its-entirety.jpg',
    '[{"url":"https://img.technews.tw/wp-content/uploads/2026/12/23100401/Starship-Flight-16-marked-the-first-time-that-an-orbital-rocket-has-been-recovered-in-its-entirety.jpg","alt":"SpaceX 与 xAI 联手打造自研 C/C++ 底层训练架构加速 3.6 兆参数循环模型训练配图"}]',
    '["AI算力","SpaceX","软件工程","基础设施"]',
    'zh',
    0,
    0,
    '2026-12-26T12:07:00.000Z',
    '2026-12-26T12:07:00.000Z'
  ),
  (
    'trend_20261226_1200_mit_fast_code_halves_ai_data_center_energy',
    'official_trends',
    'MIT 学者提出为代码「瘦身」破解 AI 数据中心高耗电难题，软件效率成隐形节能矿藏'
      || char(10) || char(10)
      || '据 TechNews 科技新报报道，面对美国多地 AI 数据中心急速扩张引发的电网吃紧与社区环保争议，MIT 学者与行业专家共同呼吁，除了扩建发电设施与升级液冷硬件，从软件工程源头优化算法结构、精简冗余抽象与提升底层代码执行效率（“代码瘦身”），同样能将算力集群的能源消耗与碳排放大幅压降。'
      || char(10) || char(10)
      || '深度观察：过去十余年「硬件算力越来越便宜、工程师时间最贵」的行业共识，滋生了大量层层嵌套的解释型框架、低效序列化与冗余微服务的「软件肥胖症」。但在百万张 GPU 满载运转的 AI 数据中心里，每 1% 的无效 CPU/内存拷贝与低效算子调度，乘以全球规模后都是数以亿计的度电与巨额碳足迹。随着能耗成本在云账单与数据中心 TCO 中的占比持续攀升，绿色软件工程（Green Software Engineering）正从学术口号变成实打实的利润中心——写得更快、更省内存的代码，就是最直接的减碳与降本。'
      || char(10) || char(10)
      || '讨论引导：在你们日常研发考核中，代码运行效率和内存/CPU 占用还会被当作核心指标来抓吗？为了降低云成本与能耗，你愿意牺牲一部分开发便捷性去优化底层性能吗？'
      || char(10) || char(10)
      || '#AI算力 #气候科技 #绿色能源 #软件工程'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- TechNews: https://technews.tw/2026/12/26/fast-code-halves-energy-consumption-ai-data-centers/',
    'https://img.technews.tw/wp-content/uploads/2026/06/12080828/ai-data-center.jpg',
    '[{"url":"https://img.technews.tw/wp-content/uploads/2026/06/12080828/ai-data-center.jpg","alt":"MIT 学者倡导通过软件代码瘦身与底层性能优化缓解 AI 数据中心高耗电压力配图"}]',
    '["AI算力","气候科技","绿色能源","软件工程"]',
    'zh',
    0,
    0,
    '2026-12-26T12:08:00.000Z',
    '2026-12-26T12:08:00.000Z'
  ),
  (
    'trend_20261226_1200_pgi_denodo_tableau_manufacturing_ai_agent',
    'official_trends',
    '制造业 AI Agent 落地卡在哪？PGi 桦鼎携手 Denodo 与 Tableau 直击多源数据治理痛点'
      || char(10) || char(10)
      || '据 TechNews 科技新报报道，制造企业在导入工厂级 AI Agent 时，真正的瓶颈往往不在模型参数规模，而在分散于 ERP、MES、传感器与历史孤岛系统中的多源异构数据治理。PGi 桦鼎近日联合 BSI、Denodo 与 Tableau 共同探讨，如何以数据虚拟化、统一语义层与安全合规标准，支撑制造场景智能体安全可靠落地。'
      || char(10) || char(10)
      || '深度观察：消费级聊天机器人容忍偶尔答非所问，但制造业产线调度、质量溯源与供应链决策对数据准确性与权限隔离有着近乎零容错的要求。如果底层主数据口径不统一、字段权限边界模糊，给 AI Agent 接上再强的大模型，也只会以更高的自动化速度产出错误指令甚至泄露核心工艺参数。通过数据虚拟化打破物理搬迁壁垒、用标准化语义层约束模型对业务指标的理解，再叠加可审计的访问控制，才是传统工业从「AI 概念演示」跨向「生产级 Agent 自治」的必经之路。'
      || char(10) || char(10)
      || '讨论引导：在你们企业推进 AI Agent 落地业务系统时，遇到最大的阻力是模型能力不够强，还是内部数据分散、口径打架以及数据安全合规审批难以打通？'
      || char(10) || char(10)
      || '#AIAgent #数字化转型 #数据安全 #AI治理'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- TechNews: https://technews.tw/2026/12/26/pgi-denodo-tableau-manufacturing-ai-agent-data-governance/',
    'https://img.technews.tw/wp-content/uploads/2026/12/24134710/assets_MS2058009_000001_20261222230242EST_image_11.jpg',
    '[{"url":"https://img.technews.tw/wp-content/uploads/2026/12/24134710/assets_MS2058009_000001_20261222230242EST_image_11.jpg","alt":"PGi 桦鼎联合 Denodo 与 Tableau 探讨制造业 AI Agent 数据治理与虚拟化落地配图"}]',
    '["AIAgent","数字化转型","数据安全","AI治理"]',
    'zh',
    0,
    0,
    '2026-12-26T12:09:00.000Z',
    '2026-12-26T12:09:00.000Z'
  ),
  (
    'trend_20261226_1200_mealworms_electronic_skin_control_robots',
    'official_trends',
    '科研团队用面包虫外壳打造可拉伸电子皮肤，手背触控贴片即可无线指挥四足机器人'
      || char(10) || char(10)
      || '据 TechNews 科技新报报道，发表在《Scientific Reports》的一项跨学科研究利用黄粉虫（面包虫）蜕下的几丁质外壳升级再造，成功研制出兼具柔韧性与可拉伸特性的生物基电子皮肤（e-skin）贴片。操作者只需将其贴附于手背，轻触手势即可无线实时指挥四足机器人完成移动与转向动作。'
      || char(10) || char(10)
      || '深度观察：柔性可穿戴传感器与人机交互（HRI）界面长期面临双重矛盾：传统石油基弹性体基材既存在电子废弃物环境负担，长时间贴合人体皮肤也易引发透气性与过敏问题。该研究将昆虫蜕壳这一农业生物副产物转化为高性能壳聚糖—甘油柔性基底，在保持稳定电学传感灵敏度的同时实现了可降解与低成本量产潜力。随着具身智能与巡检机器人在工业、救援及康复场景加速普及，这类「轻若无物、直觉触控」的生物基贴片，有望替代笨重手柄成为下一代人机协同控制入口。'
      || char(10) || char(10)
      || '讨论引导：相比传统遥控手柄、语音指令或侵入式脑机接口，这种贴在皮肤上、靠轻触手势就能无线操控机器人的柔性电子皮肤，你最看好它在哪些真实场景率先落地？'
      || char(10) || char(10)
      || '#机器人 #硬科技 #AI硬件 #气候科技'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- TechNews: https://technews.tw/2026/12/26/scientists-mealworms-electronic-skin-control-robots/',
    'https://img.technews.tw/wp-content/uploads/2026/12/18164051/Stretchable-electronic-skin-for-human%E2%80%93robot-interaction-using-chitosan%E2%80%93glycerol-substrate-upcycled-from-exoskeletons-of-Tenebrio-molitor-larvae.jpg',
    '[{"url":"https://img.technews.tw/wp-content/uploads/2026/12/18164051/Stretchable-electronic-skin-for-human%E2%80%93robot-interaction-using-chitosan%E2%80%93glycerol-substrate-upcycled-from-exoskeletons-of-Tenebrio-molitor-larvae.jpg","alt":"科研团队利用黄粉虫外壳打造可拉伸生物基电子皮肤无线操控四足机器人配图"}]',
    '["机器人","硬科技","AI硬件","气候科技"]',
    'zh',
    0,
    0,
    '2026-12-26T12:10:00.000Z',
    '2026-12-26T12:10:00.000Z'
  ),
  (
    'trend_20261226_1200_windows11_snipping_tool_text_markup',
    'official_trends',
    '微软测试 Windows 11 剪取工具重磅更新，终于支持截图中直接输入文本标注与通知一键分享'
      || char(10) || char(10)
      || '据 TechNews 科技新报报道，微软面向 Windows Insider 频道推送剪取工具（Snipping Tool）11.2611.29.0 版本更新，正式补齐用户呼声多年的「截图标注直接输入文字」核心功能，同时支持从截图完成后的系统通知弹窗直接一键分享图片，大幅减少对第三方截图软件的依赖。'
      || char(10) || char(10)
      || '深度观察：截图后「画框、加箭头、补一行文字说明再发给同事」是桌面办公最高频的微交互闭环。过去 Windows 原生剪取工具虽陆续加入了 OCR 文字识别与录屏功能，却唯独缺失最基础的文本标注，迫使大量职场用户不得不额外部署 Snipaste、ShareX 或依赖聊天软件自带截图。这次看似微小的体验补齐，折射出操作系统厂商在高频系统自带工具上的务实回归——与其塞入华而不实的重型特性，不如先把日常工作流里最后 10% 的断点打磨丝滑。'
      || char(10) || char(10)
      || '讨论引导：在 Windows 电脑上，你平时更习惯用系统自带的剪取工具（Win+Shift+S），还是依然离不开 Snipaste、ShareX 或微信/钉钉截图？原生补齐文字标注后会让你切换回来吗？'
      || char(10) || char(10)
      || '#微软 #产品设计 #消费数码 #软件工程'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- TechNews: https://technews.tw/2026/12/26/microsoft-finally-brings-this-important-feature-to-the-snipping-tool/',
    'https://img.technews.tw/wp-content/uploads/2026/12/22115809/snippingtool-textmarkup.png',
    '[{"url":"https://img.technews.tw/wp-content/uploads/2026/12/22115809/snippingtool-textmarkup.png","alt":"微软 Windows 11 剪取工具新增截图直接输入文本标注功能界面展示配图"}]',
    '["微软","产品设计","消费数码","软件工程"]',
    'zh',
    0,
    0,
    '2026-12-26T12:11:00.000Z',
    '2026-12-26T12:11:00.000Z'
  ),
  (
    'trend_20261226_1200_pimco_2027_credit_divergence_ai_ccc_debt',
    'official_trends',
    '从 AI 融资破兆到 CCC 级债警讯：债券巨头 PIMCO 拆解 2027 年全球信用分化图谱'
      || char(10) || char(10)
      || '据 TechNews 科技新报报道，全球债券投资巨头 PIMCO 发布 2027 年信用市场展望指出，AI 资本开支已从单一科技股盈利叙事演变为规模突破万亿美元的宏观融资引擎；但在实际利率维持高位的环境下，现金流充沛的优质科技基建债与高杠杆 CCC 级企业债之间的信用分化正急剧拉大。'
      || char(10) || char(10)
      || '深度观察：这轮 AI 基础设施超级周期正在深刻重塑全球债市与宏观流动性分配。头部云厂商与数据中心运营商凭借强信用评级和长周期算力租赁合约，以相对可控的资金成本虹吸了海量机构资金；反观缺乏护城河、在低利率时代靠高杠杆扩张的传统企业与尾部 CCC 级发债主体，正面临再融资利率高企与需求被技术替代的双重挤压。资本市场正在用真金白银为「AI 赢家基建」与「高息承压资产」重新定价，2027 年的信用违约风险很可能会集中在非核心尾部敞口率先暴露。'
      || char(10) || char(10)
      || '讨论引导：在 AI 算力基建持续吸纳万亿级资本、同时全球实际利率维持高位的周期里，你更看好科技基建与投资级债券的确定性，还是担心 AI 资本开支过热终将引发估值回调？'
      || char(10) || char(10)
      || '#资本市场 #全球经济 #人工智能 #科技股'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- TechNews: https://finance.technews.tw/2026/12/26/pimco-ccc/',
    'https://img.technews.tw/wp-content/uploads/2024/11/19154311/shutterstock_2510580825.jpg',
    '[{"url":"https://img.technews.tw/wp-content/uploads/2024/11/19154311/shutterstock_2510580825.jpg","alt":"PIMCO 发布 2027 年全球信用市场展望解析 AI 万亿融资与 CCC 级债券分化配图"}]',
    '["资本市场","全球经济","人工智能","科技股"]',
    'zh',
    0,
    0,
    '2026-12-26T12:12:00.000Z',
    '2026-12-26T12:12:00.000Z'
  ),
  (
    'trend_20261226_1200_cbam_carbon_fee_net_zero_smart_energy_2027',
    'official_trends',
    'CBAM 与碳费倒逼企业深度减碳：2027 净零永续与智慧能源双展定档，聚焦绿电与微电网'
      || char(10) || char(10)
      || '据 TechNews 科技新报报道，在 AI 算力用电需求飙升、欧盟碳边境调整机制（CBAM）与本土碳费政策叠加施压下，外贸协会与 SEMI 旗下 GESA 宣布 2027 年 10 月举办智慧能源与净零永续双展，核心议题直指企业绿电直购、工商业储能微电网、虚拟电厂及供应链深度脱碳方案。'
      || char(10) || char(10)
      || '深度观察：对于深度嵌入全球半导体与硬件制造供应链的企业而言，碳排放已不再是停留在 ESG 年报里的公关议题，而是直接决定出口关税成本与国际大客户订单准入的硬性财务约束。随着高耗能 AI 数据中心与先进制程晶圆厂同步抢占绿电额度，单纯依赖购买绿证已难以满足跨国供应链对「24/7 全天候无碳电力匹配」的新要求。能够整合光伏风电、表后储能微电网与 AI 负荷预测调度的综合能源管理能力，正迅速演变为制造与科技企业的核心竞争力。'
      || char(10) || char(10)
      || '讨论引导：在欧盟 CBAM 碳关税与 AI 算力用电激增的双重驱动下，你认为未来几年绿电交易、工商业储能和智慧微电网中，哪一环节会率先迎来爆发式增长？'
      || char(10) || char(10)
      || '#绿色能源 #气候科技 #能源电网 #电网韧性'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- TechNews: https://technews.tw/2026/12/26/net-zero-taiwan/',
    'https://img.technews.tw/wp-content/uploads/2026/12/26140235/393883.jpg',
    '[{"url":"https://img.technews.tw/wp-content/uploads/2026/12/26140235/393883.jpg","alt":"2027 年智慧能源与净零永续双展聚焦绿电采购储能微电网与企业深度脱碳配图"}]',
    '["绿色能源","气候科技","能源电网","电网韧性"]',
    'zh',
    0,
    0,
    '2026-12-26T12:13:00.000Z',
    '2026-12-26T12:13:00.000Z'
  ),
  (
    'trend_20261226_1200_zelda_live_action_movie_first_trailer',
    'official_trends',
    '《塞尔达传说》真人电影首支预告公开：大师之剑、呀哈哈与空岛细节高度还原引爆热议'
      || char(10) || char(10)
      || '据 TechNews 科技新报报道，适逢任天堂殿堂级游戏 IP《塞尔达传说》诞生 40 周年之际，其真人改编电影正式发布首支官方预告片。画面高度还原了海拉鲁大陆实景风貌、大师之剑、克洛格（呀哈哈）以及空岛等标志性元素，迅速引爆全球主机玩家与影视工业对游戏改电影制作水准的讨论热潮。'
      || char(10) || char(10)
      || '深度观察：自《超级马力欧兄弟大电影》与《最后生还者》打破「游改影视必扑街」的魔咒后，顶级游戏 IP 的跨媒介开发已进入由原厂深度把控世界观与美术调性的精耕期。不过相比偏喜剧合家欢的马力欧，《塞尔达传说》最难影视化之处在于其「沉默主角」林克与开放世界留白探索的独特气质——如何在实景奇幻大片中平衡忠实彩蛋与电影级叙事张力，不仅考验索尼与任天堂的工业化特效制作，更是检验超级游戏 IP 能否比肩《指环王》级长线影史宇宙的试金石。'
      || char(10) || char(10)
      || '讨论引导：看完《塞尔达传说》真人电影首支预告的细节还原后，你对这部作品的期待值拉满了吗？你最担心真人化之后哪个经典设定（比如林克开口说话）会打破游戏里的想象？'
      || char(10) || char(10)
      || '#游戏IP #影视工业 #内容生态 #开放世界'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- TechNews: https://ccc.technews.tw/2026/12/26/zelda-live-action-movie-first-trailer/',
    'https://img.technews.tw/wp-content/uploads/2026/12/24150440/The-Legend-of-Zelda.jpg',
    '[{"url":"https://img.technews.tw/wp-content/uploads/2026/12/24150440/The-Legend-of-Zelda.jpg","alt":"任天堂经典游戏 IP 塞尔达传说真人电影首支预告公开还原海拉鲁大陆与大师之剑配图"}]',
    '["游戏IP","影视工业","内容生态","开放世界"]',
    'zh',
    0,
    0,
    '2026-12-26T12:14:00.000Z',
    '2026-12-26T12:14:00.000Z'
  ),
  (
    'trend_20261226_1200_europe_evs_bmw_ix3_mercedes_glc_us_tariffs',
    'official_trends',
    '欧洲车企电动化反攻：2027 款宝马 iX3 与奔驰 GLC 续航快充反超特斯拉，关税成美国市场变数'
      || char(10) || char(10)
      || '据 The Verge 报道，欧洲传统豪华车企正借助新一代 800V 原生纯电平台发起强势反攻。即将登场的 2027 款宝马 iX3（Neue Klasse 平台）与纯电奔驰 GLC 在综合续航里程与超充补能功率上已反超同级特斯拉车型，但欧美贸易摩擦与进口关税壁垒正给它们在美国市场的定价与销量蒙上不确定性。'
      || char(10) || char(10)
      || '深度观察：过去数年，特斯拉凭借先发三电效率与超充网络在欧美纯电市场一骑绝尘，而德系豪华品牌早期的「油改电」过渡车型屡遭诟病。如今随着宝马 Neue Klasse 与奔驰全新电驱架构量产落地，传统车企在底盘调校、座舱工艺上的积淀开始与 800V 高压快充、高密度圆柱电池等三电前沿技术合流，纯电竞争正式从「参数追赶」进入「综合产品力与供应链本地化」深水区。但在关税高墙林立的全球汽车格局下，谁能在北美本土产能、电池原材料合规与软件 OTA 体验上补齐短板，才是决定最终市场份额的关键。'
      || char(10) || char(10)
      || '讨论引导：如果新一代纯电宝马 iX3、奔驰 GLC 在续航和快充速度上全面追平甚至反超特斯拉，且价格相差不大，购车时你会更倾向传统豪华品牌的机械素质，还是特斯拉的智驾与软件生态？'
      || char(10) || char(10)
      || '#新能源汽车 #汽车产业 #特斯拉 #全球经济'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- The Verge: https://www.theverge.com/transportation/1061145/europe-evs-bmw-ix3-mercedes-glc-us-tariffs',
    'https://platform.theverge.com/wp-content/uploads/sites/2/2026/12/gettyimages-2228882579.jpg?quality=90&strip=all&crop=0%2C8.5074761983795%2C100%2C82.985047603241&w=1200',
    '[{"url":"https://platform.theverge.com/wp-content/uploads/sites/2/2026/12/gettyimages-2228882579.jpg?quality=90&strip=all&crop=0%2C8.5074761983795%2C100%2C82.985047603241&w=1200","alt":"欧洲车企新一代纯电车型宝马 iX3 与奔驰 GLC 续航快充反超特斯拉配图"}]',
    '["新能源汽车","汽车产业","特斯拉","全球经济"]',
    'zh',
    0,
    0,
    '2026-12-26T12:15:00.000Z',
    '2026-12-26T12:15:00.000Z'
  ),
  (
    'trend_20261226_1200_iphone_battery_drains_while_charging_reasons',
    'official_trends',
    'iPhone 边充边掉电怎么回事？Engadget 盘点热管理限流、线材功率与高负载功耗倒挂诱因'
      || char(10) || char(10)
      || '据 Engadget 报道，不少用户在使用 iPhone 时遇到过「明明插着充电线，电量却不升反降」的困惑。文章从消费电子工程视角系统盘点了常见诱因，包括低功率充电头或老化线材导致输入功率不足、机身过热触发系统温控限流（Thermal Throttling），以及边充边玩高帧率游戏、开启 5G 热点引发的瞬时功耗倒挂。'
      || char(10) || char(10)
      || '深度观察：智能手机「充电反掉电」本质上是输入净功率小于系统瞬时总功耗的物理结果。随着旗舰机屏幕峰值亮度突破 2000 尼特、端侧 AI 与光追游戏满载功耗飙升，一旦用户使用 5W~10W 车载 USB 接口或杂牌无线充，再加上高温环境下锂电池保护策略主动将充电电流砍半，系统不得不反向从电池抽电补差额。理解热管理与 PD 快充协议握手机制，不仅能避免把正常温控误判为电池硬件故障，也提醒用户在车载导航与重度游戏场景尽量选用高功率有线 PD 充电并注意散热。'
      || char(10) || char(10)
      || '讨论引导：你平时遇到过手机插着电反而越充越少的情况吗？通常是出现在车载无线充、边打游戏边充电，还是用了老旧充电头的时候？'
      || char(10) || char(10)
      || '#苹果 #智能手机 #消费数码 #消费电子'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Engadget: https://www.engadget.com/2354480/iphone-battery-drains-while-charging-common-reasons/',
    'https://www.engadget.com/img/gallery/common-reasons-your-iphone-battery-can-drain-while-charging/l-intro-1797967332.jpg',
    '[{"url":"https://www.engadget.com/img/gallery/common-reasons-your-iphone-battery-can-drain-while-charging/l-intro-1797967332.jpg","alt":"解析 iPhone 充电时电量不升反降的热管理限流与线材功率不足等常见原因配图"}]',
    '["苹果","智能手机","消费数码","消费电子"]',
    'zh',
    0,
    0,
    '2026-12-26T12:16:00.000Z',
    '2026-12-26T12:16:00.000Z'
  ),
  (
    'trend_20261226_1200_engadget_tech_biggest_losers_2026',
    'official_trends',
    '2026 科技行业年度复盘：硬件涨价、基础设施频频承压与未兑现承诺的失意项目盘点'
      || char(10) || char(10)
      || '据 Engadget 年终专题报道，编辑部复盘了 2026 年科技界表现不及预期的产品、公司与行业事件，重点聚焦消费电子供应链成本飙升引发的终端涨价潮、云与通信基础设施频繁出现的稳定性承压，以及一批高调立项却未能真正兑现用户价值的软硬件尝试，折射出行业从概念狂热回归务实的阵痛。'
      || char(10) || char(10)
      || '深度观察：回顾每一轮技术周期的退潮期，最先掉队的往往不是最保守的玩家，而是那些被叙事冲昏头脑、忽视基础可靠性与真实成本结构的「伪创新」项目。2026 年的教训尤为直观：当上游存储、先进封装与电力资源被 AI 算力大规模虹吸，消费电子端被迫把成本转嫁给消费者，用户对订阅制溢价和半成品硬件的容忍度已降至冰点。进入 2027 年，无论是云基础设施还是消费硬件，回归「稳态可用、定价透明、解决真痛点」的长期主义，都将比发布会上的宏大画饼更具说服力。'
      || char(10) || char(10)
      || '讨论引导：回看即将结束的 2026 年，哪一款科技产品、服务涨价或重大宕机事件最让你感到失望？你觉得明年科技行业最该戒掉的一个坏毛病是什么？'
      || char(10) || char(10)
      || '#行业观察 #消费电子 #基础设施 #科技股'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Engadget: https://www.engadget.com/2355840/techs-biggest-losers-of-2026/',
    'https://www.engadget.com/img/gallery/techs-biggest-losers-of-2026/l-intro-1798053816.jpg',
    '[{"url":"https://www.engadget.com/img/gallery/techs-biggest-losers-of-2026/l-intro-1798053816.jpg","alt":"Engadget 复盘 2026 年科技行业成本飙升基础设施承压与失意项目盘点配图"}]',
    '["行业观察","消费电子","基础设施","科技股"]',
    'zh',
    0,
    0,
    '2026-12-26T12:17:00.000Z',
    '2026-12-26T12:17:00.000Z'
  ),
  (
    'trend_20261226_1200_techcrunch_why_tech_made_us_feel_insane_2026',
    'official_trends',
    'TechCrunch 年终反思：当 AI 深度渗入线下日常，2026 年为何让普通人感到「科技失控」'
      || char(10) || char(10)
      || '据 TechCrunch 年终评论指出，2026 年成为大众对科技产品信任感剧烈动摇的一年：随着生成式 AI 从屏幕聊天框全面外溢到线下零售、电话客服、社交信息流与公共服务，过度自动化、低质合成内容（AI Slop）泛滥以及缺乏边界感的产品设计，正在快速透支普通用户对技术进步的耐心。'
      || char(10) || char(10)
      || '深度观察：科技行业常常陷入一种「供给侧自嗨」——只要模型能自动生成文本、接听电话、替代人工审核，企业为了压降短期人力成本就恨不得一夜之间全量上线，却把识别真假、绕过死循环智能客服以及校验 AI 幻觉的隐性时间成本全部转嫁给了消费者。当技术不再给人「省心掌控感」，反而制造出无处不在的沟通摩擦与真实性焦虑时，反噬就会接踵而至。下一阶段真正能赢得口碑的 AI 产品，一定懂得克制边界：在关键节点保留清晰的人工兜底、来源溯源与退出开关。'
      || char(10) || char(10)
      || '讨论引导：过去一年里，你有没有在客服、搜索结果或社交内容流里被过度泛滥的 AI 生成内容或死板机器人惹恼过？你希望哪些日常场景永远保留「真实人类」服务选项？'
      || char(10) || char(10)
      || '#行业观察 #人工智能 #AI治理 #产品设计'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- TechCrunch: https://techcrunch.com/2026/12/24/why-tech-made-us-feel-insane-this-year/',
    'https://techcrunch.com/wp-content/uploads/2025/12/dumpster-fire-1480869940.jpg?resize=1200,788',
    '[{"url":"https://techcrunch.com/wp-content/uploads/2025/12/dumpster-fire-1480869940.jpg?resize=1200,788","alt":"TechCrunch 年终评论反思 2026 年 AI 过度自动化与科技失控引发的大众信任危机配图"}]',
    '["行业观察","人工智能","AI治理","产品设计"]',
    'zh',
    0,
    0,
    '2026-12-26T12:18:00.000Z',
    '2026-12-26T12:18:00.000Z'
  ),
  (
    'trend_20261226_1200_singapore_mount_alvernia_hospital_it_incident',
    'official_trends',
    '新加坡安微尼亚山医院确认遭遇 IT 安全事件并启动应急调查，医疗关键设施防护再响警钟'
      || char(10) || char(10)
      || '据新加坡《海峡时报》（The Straits Times）报道，新加坡知名私立医院安微尼亚山医院（Mount Alvernia Hospital）确认正遭遇一起 IT 安全事件。院方已第一时间启动应急响应与安全调查流程，并在持续评估影响范围与推进后续透明披露，事件再次引发外界对医疗关键基础设施网络安全的高度关注。'
      || char(10) || char(10)
      || '深度观察：医疗机构一直是勒索软件与高级持续性威胁（APT）的高价值靶标：一方面，医院既掌握高度敏感的患者电子病历与身份隐私，又对挂号、检验影像、配药等核心业务连续性有着「停摆即危及生命」的刚性约束；另一方面，医疗内网普遍存在大量运行周期长达十年的老旧专有设备与第三方接口，极易成为横向移动突破口。应对此类危机，单靠外围防火墙已远远不够，建立精细的网络微隔离、不可变离线备份（Immutable Backup）以及定期演练的临床手工降级预案，才是守住医疗生命线的底线工程。'
      || char(10) || char(10)
      || '讨论引导：面对医疗、金融等高度依赖实时系统的关键基础设施，你认为除了强化边界防护与零信任认证，机构在架构设计上最应该优先投入的是离线灾备还是断网手工应急演练？'
      || char(10) || char(10)
      || '#网络安全 #应急响应 #数据安全 #新加坡'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- The Straits Times: https://www.straitstimes.com/singapore/mount-alvernia-hospital-experiencing-it-security-incident',
    'https://cassette.sphdigital.com.sg/image/straitstimes/58ce46d396894453fbd13d6fc304a5923dba74e82d827308417077b544b2afcc?t=og',
    '[{"url":"https://cassette.sphdigital.com.sg/image/straitstimes/58ce46d396894453fbd13d6fc304a5923dba74e82d827308417077b544b2afcc?t=og","alt":"新加坡安微尼亚山医院遭遇 IT 安全事件并启动应急调查配图"}]',
    '["网络安全","应急响应","数据安全","新加坡"]',
    'zh',
    0,
    0,
    '2026-12-26T12:19:00.000Z',
    '2026-12-26T12:19:00.000Z'
  ),
  (
    'trend_20261226_1200_malaysia_immigration_checkpoint_system_glitch',
    'official_trends',
    '马来西亚多处出入境关卡系统突发故障致数千旅客滞留，拷问高并发数字政务容灾底线'
      || char(10) || char(10)
      || '据新加坡《海峡时报》（The Straits Times）报道，12 月 26 日马来西亚移民通关系统突发大范围技术故障，导致包括马新跨境通道在内的多处出入境口岸排起长龙、数千名节假日跨境旅客被迫长时间滞留，引发区域公众对大型公共通关基础设施稳定性的广泛讨论。'
      || char(10) || char(10)
      || '深度观察：节假日跨境口岸是典型的「强实时、高并发、物理空间受限」的政务关键链路——一旦中心化生物识别或通关核验系统发生单点故障、数据库锁死或网络拥塞，短短十几分钟内就会在物理大厅形成数千人积压的雪崩效应，且无法像互联网消费 App 那样简单提示「请稍后重试」。高韧性数字政务架构必须把「单元化分片隔离」与「边缘离线降级模式」纳入顶层设计：即便中心数据库短暂不可用，各口岸边缘节点也应能依托本地同步的黑名单缓存与异步补录机制维持可控通行，把单点故障的爆炸半径锁死在局部。'
      || char(10) || char(10)
      || '讨论引导：你在节假日跨境或乘坐公共交通时，有没有遭遇过自助闸机或政务核验系统突然宕机的窘境？对于这类线下强实时系统，你认为应该如何平衡「严格实时核验」与「故障快速降级放行」？'
      || char(10) || char(10)
      || '#数字政务 #高可用架构 #基础设施 #新加坡'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- The Straits Times: https://www.straitstimes.com/zh-hans/singapore/travellers-caught-in-malaysias-checkpoint-glitch-share-photos-videos-of-long-queues',
    'https://cassette.sphdigital.com.sg/image/straitstimes/652b0aef443751f0e295d6c8f71add499949279e8d032f410f0406849b94f3d6?t=og',
    '[{"url":"https://cassette.sphdigital.com.sg/image/straitstimes/652b0aef443751f0e295d6c8f71add499949279e8d032f410f0406849b94f3d6?t=og","alt":"马来西亚多处出入境关卡通关系统突发技术故障导致数千旅客排起长队配图"}]',
    '["数字政务","高可用架构","基础设施","新加坡"]',
    'zh',
    0,
    0,
    '2026-12-26T12:20:00.000Z',
    '2026-12-26T12:20:00.000Z'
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
  'trend_20261226_1200_cloudflare_infire_rust_inference_engine',
  'trend_20261226_1200_cloudflare_radar_2026_bots_claude_pqtls',
  'trend_20261226_1200_aws_ebs_adaptive_volumes_multi_az',
  'trend_20261226_1200_all_tech_debt_not_created_equal_business_case',
  'trend_20261226_1200_microsoft_winapp_cli_0_9_devtools_hot_reload',
  'trend_20261226_1200_skullet_smart_skeleton_loader_react_vue_svelte',
  'trend_20261226_1200_musk_spacex_xai_cpp_looped_model_training',
  'trend_20261226_1200_mit_fast_code_halves_ai_data_center_energy',
  'trend_20261226_1200_pgi_denodo_tableau_manufacturing_ai_agent',
  'trend_20261226_1200_mealworms_electronic_skin_control_robots',
  'trend_20261226_1200_windows11_snipping_tool_text_markup',
  'trend_20261226_1200_pimco_2027_credit_divergence_ai_ccc_debt',
  'trend_20261226_1200_cbam_carbon_fee_net_zero_smart_energy_2027',
  'trend_20261226_1200_zelda_live_action_movie_first_trailer',
  'trend_20261226_1200_europe_evs_bmw_ix3_mercedes_glc_us_tariffs',
  'trend_20261226_1200_iphone_battery_drains_while_charging_reasons',
  'trend_20261226_1200_engadget_tech_biggest_losers_2026',
  'trend_20261226_1200_techcrunch_why_tech_made_us_feel_insane_2026',
  'trend_20261226_1200_singapore_mount_alvernia_hospital_it_incident',
  'trend_20261226_1200_malaysia_immigration_checkpoint_system_glitch'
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
    'tt_20261226_1200_cloudflare_infire_rust_inference_engine',
    '2026-12-26:US:cloudflare-infire-rust-inference-engine',
    'US',
    'cloudflare-infire-rust-inference-engine',
    'cloudflare infire rust inference engine designed for more efficient gpu utilization',
    'AI算力',
    '500+',
    500,
    95,
    '[{"title":"Cloudflare Infire is a Rust Inference Engine Designed for More Efficient GPU Utilization","url":"https://www.infoq.com/news/2026/12/cloudflare-infire-rust-inference/","source":"InfoQ","snippet":"Cloudflare open-sourced Infire, a Rust-based LLM inference engine powering Workers AI for higher GPU utilization, lower inference cost, and higher throughput."}]',
    'InfoQ',
    'published',
    'trend_20261226_1200_cloudflare_infire_rust_inference_engine',
    '2026-12-26T12:01:00.000Z',
    '2026-12-26T12:01:00.000Z',
    '2026-12-26T12:01:00.000Z'
  ),
  (
    'tt_20261226_1200_cloudflare_radar_2026_bots_claude_pqtls',
    '2026-12-26:US:cloudflare-radar-2026-bots-claude-pqtls',
    'US',
    'cloudflare-radar-2026-bots-claude-pqtls',
    'cloudflare radar 2026 bots outnumber humans claude tops agentic requests pq tls 73 percent',
    '网络安全',
    '500+',
    500,
    96,
    '[{"title":"Cloudflare Radar 2026: Bots Outnumber Humans, Claude Tops Agentic Requests, and PQ-TLS Reaches 73%","url":"https://www.infoq.com/news/2026/12/cloudflare-radar-2026/","source":"InfoQ","snippet":"Cloudflare Radar 2026 reports automated bot traffic surpassing human traffic for the first time, Claude leading agentic requests, and PQ-TLS adoption hitting 73%."}]',
    'InfoQ',
    'published',
    'trend_20261226_1200_cloudflare_radar_2026_bots_claude_pqtls',
    '2026-12-26T12:02:00.000Z',
    '2026-12-26T12:02:00.000Z',
    '2026-12-26T12:02:00.000Z'
  ),
  (
    'tt_20261226_1200_aws_ebs_adaptive_volumes_multi_az',
    '2026-12-26:US:aws-ebs-adaptive-volumes-multi-az',
    'US',
    'aws-ebs-adaptive-volumes-multi-az',
    'aws introduces usage based ebs adaptive volumes gp3a io2a and multi az volumes',
    '云计算',
    '500+',
    500,
    94,
    '[{"title":"AWS Introduces Usage-Based EBS Storage and Multi-AZ Volumes","url":"https://www.infoq.com/news/2026/12/aws-ebs-adaptive-volumes/","source":"InfoQ","snippet":"AWS launches EBS Adaptive Volumes (gp3a, io2a) with usage-based storage billing and Multi-AZ Volumes offering synchronous dual-AZ replication with zero data loss."}]',
    'InfoQ',
    'published',
    'trend_20261226_1200_aws_ebs_adaptive_volumes_multi_az',
    '2026-12-26T12:03:00.000Z',
    '2026-12-26T12:03:00.000Z',
    '2026-12-26T12:03:00.000Z'
  ),
  (
    'tt_20261226_1200_all_tech_debt_not_created_equal_business_case',
    '2026-12-26:US:all-tech-debt-not-created-equal-business-case',
    'US',
    'all-tech-debt-not-created-equal-business-case',
    'presentation all tech debt is not created equal prioritizing business case ai generated code',
    '软件工程',
    '500+',
    500,
    92,
    '[{"title":"Presentation: All Tech Debt is NOT Created Equal","url":"https://www.infoq.com/presentations/prioritizing-technical-debt-business-case/","source":"InfoQ","snippet":"Joy Ebertz outlines six core questions to prioritize technical debt by business ROI and explains how AI-generated code accelerates and amplifies existing debt."}]',
    'InfoQ',
    'published',
    'trend_20261226_1200_all_tech_debt_not_created_equal_business_case',
    '2026-12-26T12:04:00.000Z',
    '2026-12-26T12:04:00.000Z',
    '2026-12-26T12:04:00.000Z'
  ),
  (
    'tt_20261226_1200_microsoft_winapp_cli_0_9_devtools_hot_reload',
    '2026-12-26:US:microsoft-winapp-cli-0-9-devtools-hot-reload',
    'US',
    'microsoft-winapp-cli-0-9-devtools-hot-reload',
    'microsoft ships winapp cli 0 9 with devtools hot reload for microsoft ui reactor',
    '微软',
    '500+',
    500,
    92,
    '[{"title":"Microsoft Ships WinApp CLI 0.9 with DevTools and Hot Reload for Microsoft.UI.Reactor","url":"https://www.infoq.com/news/2026/12/microsoft-winapp-cli-09/","source":"InfoQ","snippet":"Microsoft releases WinApp CLI 0.9.0 public preview featuring experimental DevTools, Hot Reload, render profiling for Microsoft.UI.Reactor, and winapp ask docs search."}]',
    'InfoQ',
    'published',
    'trend_20261226_1200_microsoft_winapp_cli_0_9_devtools_hot_reload',
    '2026-12-26T12:05:00.000Z',
    '2026-12-26T12:05:00.000Z',
    '2026-12-26T12:05:00.000Z'
  ),
  (
    'tt_20261226_1200_skullet_smart_skeleton_loader_react_vue_svelte',
    '2026-12-26:US:skullet-smart-skeleton-loader-react-vue-svelte',
    'US',
    'skullet-smart-skeleton-loader-react-vue-svelte',
    'skullet open source library for smart skeleton states across react vue and svelte',
    '开源生态',
    '500+',
    500,
    91,
    '[{"title":"Skullet: a New Open-Source Library for Smart Skeleton States across React, Vue, and Svelte","url":"https://www.infoq.com/news/2026/12/skullet-skeleton-loader-react/","source":"InfoQ","snippet":"Skullet automatically measures real component layouts with sample data to render accurate skeleton placeholders across React, Vue, Svelte, and vanilla JS."}]',
    'InfoQ',
    'published',
    'trend_20261226_1200_skullet_smart_skeleton_loader_react_vue_svelte',
    '2026-12-26T12:06:00.000Z',
    '2026-12-26T12:06:00.000Z',
    '2026-12-26T12:06:00.000Z'
  ),
  (
    'tt_20261226_1200_musk_spacex_xai_cpp_looped_model_training',
    '2026-12-26:TW:musk-spacex-xai-cpp-looped-model-training',
    'TW',
    'musk-spacex-xai-cpp-looped-model-training',
    'musk reveals spacex xai custom c cpp training stack cuts 3 6t looped model run to 20 days',
    'AI算力',
    '500+',
    500,
    96,
    '[{"title":"马斯克揭 SpaceX 与 xAI 自研 C/C++ 训练架构，3.6 兆参数循环模型训练从半年缩至 20 天","url":"https://technews.tw/2026/12/26/cc/","source":"TechNews","snippet":"Elon Musk confirmed xAI is training a 3.6T-parameter Looped Model on 130T tokens, shrinking a 6-month training run to roughly 20 days via a custom hardware-close C/C++ stack."}]',
    'TechNews',
    'published',
    'trend_20261226_1200_musk_spacex_xai_cpp_looped_model_training',
    '2026-12-26T12:07:00.000Z',
    '2026-12-26T12:07:00.000Z',
    '2026-12-26T12:07:00.000Z'
  ),
  (
    'tt_20261226_1200_mit_fast_code_halves_ai_data_center_energy',
    '2026-12-26:TW:mit-fast-code-halves-ai-data-center-energy',
    'TW',
    'mit-fast-code-halves-ai-data-center-energy',
    'mit researchers propose fast code software efficiency to cut ai data center energy consumption',
    '气候科技',
    '500+',
    500,
    93,
    '[{"title":"MIT 学者提出为代码「瘦身」破解 AI 数据中心高耗电难题","url":"https://technews.tw/2026/12/26/fast-code-halves-energy-consumption-ai-data-centers/","source":"TechNews","snippet":"MIT scholars argue that optimizing algorithms and low-level code execution efficiency can substantially cut AI data center electricity use and carbon emissions."}]',
    'TechNews',
    'published',
    'trend_20261226_1200_mit_fast_code_halves_ai_data_center_energy',
    '2026-12-26T12:08:00.000Z',
    '2026-12-26T12:08:00.000Z',
    '2026-12-26T12:08:00.000Z'
  ),
  (
    'tt_20261226_1200_pgi_denodo_tableau_manufacturing_ai_agent',
    '2026-12-26:TW:pgi-denodo-tableau-manufacturing-ai-agent',
    'TW',
    'pgi-denodo-tableau-manufacturing-ai-agent',
    'pgi partners with denodo tableau bsi on manufacturing ai agent data governance',
    'AIAgent',
    '500+',
    500,
    91,
    '[{"title":"PGi 桦鼎携手 Denodo 与 Tableau 破解制造业 AI Agent 落地与数据治理难题","url":"https://technews.tw/2026/12/26/pgi-denodo-tableau-manufacturing-ai-agent-data-governance/","source":"TechNews","snippet":"PGi collaborates with BSI, Denodo, and Tableau to address heterogeneous data virtualization, semantic unification, and compliance for factory AI Agent deployment."}]',
    'TechNews',
    'published',
    'trend_20261226_1200_pgi_denodo_tableau_manufacturing_ai_agent',
    '2026-12-26T12:09:00.000Z',
    '2026-12-26T12:09:00.000Z',
    '2026-12-26T12:09:00.000Z'
  ),
  (
    'tt_20261226_1200_mealworms_electronic_skin_control_robots',
    '2026-12-26:TW:mealworms-electronic-skin-control-robots',
    'TW',
    'mealworms-electronic-skin-control-robots',
    'scientists upcycle mealworm shells into stretchable electronic skin to wirelessly control quadruped robots',
    '机器人',
    '500+',
    500,
    93,
    '[{"title":"科研团队用面包虫外壳打造可拉伸电子皮肤，手背触控贴片无线指挥四足机器人","url":"https://technews.tw/2026/12/26/scientists-mealworms-electronic-skin-control-robots/","source":"TechNews","snippet":"A Scientific Reports study upcycles chitin from mealworm exoskeletons into stretchable bio-based e-skin patches that wirelessly steer quadruped robots via touch gestures."}]',
    'TechNews',
    'published',
    'trend_20261226_1200_mealworms_electronic_skin_control_robots',
    '2026-12-26T12:10:00.000Z',
    '2026-12-26T12:10:00.000Z',
    '2026-12-26T12:10:00.000Z'
  ),
  (
    'tt_20261226_1200_windows11_snipping_tool_text_markup',
    '2026-12-26:TW:windows11-snipping-tool-text-markup',
    'TW',
    'windows11-snipping-tool-text-markup',
    'microsoft tests windows 11 snipping tool update with direct text markup and notification sharing',
    '微软',
    '500+',
    500,
    90,
    '[{"title":"微软测试 Windows 11 剪取工具新版本，支持在截图中直接输入文本标注","url":"https://technews.tw/2026/12/26/microsoft-finally-brings-this-important-feature-to-the-snipping-tool/","source":"TechNews","snippet":"Windows Insider Snipping Tool 11.2611.29.0 adds direct text annotation on screenshots and one-click sharing from capture notifications."}]',
    'TechNews',
    'published',
    'trend_20261226_1200_windows11_snipping_tool_text_markup',
    '2026-12-26T12:11:00.000Z',
    '2026-12-26T12:11:00.000Z',
    '2026-12-26T12:11:00.000Z'
  ),
  (
    'tt_20261226_1200_pimco_2027_credit_divergence_ai_ccc_debt',
    '2026-12-26:TW:pimco-2027-credit-divergence-ai-ccc-debt',
    'TW',
    'pimco-2027-credit-divergence-ai-ccc-debt',
    'pimco 2027 global credit outlook trillion dollar ai financing vs ccc debt warning',
    '资本市场',
    '500+',
    500,
    94,
    '[{"title":"从 AI 融资破兆到 CCC 级债警讯：PIMCO 用 11 张图拆解 2027 年全球信用分化","url":"https://finance.technews.tw/2026/12/26/pimco-ccc/","source":"TechNews","snippet":"PIMCO''s 2027 credit outlook highlights AI becoming a trillion-dollar macro financing driver while high real rates widen the gap between quality tech infrastructure debt and distressed CCC credit."}]',
    'TechNews',
    'published',
    'trend_20261226_1200_pimco_2027_credit_divergence_ai_ccc_debt',
    '2026-12-26T12:12:00.000Z',
    '2026-12-26T12:12:00.000Z',
    '2026-12-26T12:12:00.000Z'
  ),
  (
    'tt_20261226_1200_cbam_carbon_fee_net_zero_smart_energy_2027',
    '2026-12-26:TW:cbam-carbon-fee-net-zero-smart-energy-2027',
    'TW',
    'cbam-carbon-fee-net-zero-smart-energy-2027',
    'cbam and carbon fees accelerate decarbonization net zero and smart energy taiwan 2027 scheduled',
    '绿色能源',
    '500+',
    500,
    92,
    '[{"title":"CBAM 与碳费倒逼减碳需求：净零永续与智慧能源双展定档 2027 年 10 月","url":"https://technews.tw/2026/12/26/net-zero-taiwan/","source":"TechNews","snippet":"Driven by AI power growth, EU CBAM, and carbon fees, TAITRA and SEMI GESA set the October 2027 Net-Zero and Energy Taiwan expos around green power, microgrids, and deep decarbonization."}]',
    'TechNews',
    'published',
    'trend_20261226_1200_cbam_carbon_fee_net_zero_smart_energy_2027',
    '2026-12-26T12:13:00.000Z',
    '2026-12-26T12:13:00.000Z',
    '2026-12-26T12:13:00.000Z'
  ),
  (
    'tt_20261226_1200_zelda_live_action_movie_first_trailer',
    '2026-12-26:TW:zelda-live-action-movie-first-trailer',
    'TW',
    'zelda-live-action-movie-first-trailer',
    'the legend of zelda live action movie first trailer master sword koroks sky islands',
    '游戏IP',
    '500+',
    500,
    95,
    '[{"title":"《塞尔达传说》真人电影首支预告公开，大师之剑、呀哈哈与空岛元素高度还原","url":"https://ccc.technews.tw/2026/12/26/zelda-live-action-movie-first-trailer/","source":"TechNews","snippet":"Nintendo''s 40th-anniversary Legend of Zelda live-action movie debuted its first trailer showcasing Hyrule, the Master Sword, Koroks, and sky islands."}]',
    'TechNews',
    'published',
    'trend_20261226_1200_zelda_live_action_movie_first_trailer',
    '2026-12-26T12:14:00.000Z',
    '2026-12-26T12:14:00.000Z',
    '2026-12-26T12:14:00.000Z'
  ),
  (
    'tt_20261226_1200_europe_evs_bmw_ix3_mercedes_glc_us_tariffs',
    '2026-12-26:US:europe-evs-bmw-ix3-mercedes-glc-us-tariffs',
    'US',
    'europe-evs-bmw-ix3-mercedes-glc-us-tariffs',
    'european evs 2027 bmw ix3 and mercedes glc beat tesla range charging amid us tariffs',
    '新能源汽车',
    '500+',
    500,
    94,
    '[{"title":"欧洲车企电动化反攻：2027 款宝马 iX3 与奔驰 GLC 续航快充反超特斯拉，但美国关税成变数","url":"https://www.theverge.com/transportation/1061145/europe-evs-bmw-ix3-mercedes-glc-us-tariffs","source":"The Verge","snippet":"The Verge reports that 2027 BMW iX3 and Mercedes GLC electric models surpass Tesla on range and fast charging, though US tariffs cloud American buyer adoption."}]',
    'The Verge',
    'published',
    'trend_20261226_1200_europe_evs_bmw_ix3_mercedes_glc_us_tariffs',
    '2026-12-26T12:15:00.000Z',
    '2026-12-26T12:15:00.000Z',
    '2026-12-26T12:15:00.000Z'
  ),
  (
    'tt_20261226_1200_iphone_battery_drains_while_charging_reasons',
    '2026-12-26:US:iphone-battery-drains-while-charging-reasons',
    'US',
    'iphone-battery-drains-while-charging-reasons',
    'common reasons iphone battery drains while charging thermal throttling cable wattage load',
    '苹果',
    '500+',
    500,
    91,
    '[{"title":"iPhone 充电时电量不升反降？Engadget 盘点热管理、线材功率与后台负载等常见诱因","url":"https://www.engadget.com/2354480/iphone-battery-drains-while-charging-common-reasons/","source":"Engadget","snippet":"Engadget breaks down why an iPhone can lose battery while plugged in, citing low-wattage chargers, worn cables, thermal throttling, and heavy gaming or 5G hotspot loads."}]',
    'Engadget',
    'published',
    'trend_20261226_1200_iphone_battery_drains_while_charging_reasons',
    '2026-12-26T12:16:00.000Z',
    '2026-12-26T12:16:00.000Z',
    '2026-12-26T12:16:00.000Z'
  ),
  (
    'tt_20261226_1200_engadget_tech_biggest_losers_2026',
    '2026-12-26:US:engadget-tech-biggest-losers-2026',
    'US',
    'engadget-tech-biggest-losers-2026',
    'tech biggest losers of 2026 rising hardware costs infrastructure strain failed bets',
    '行业观察',
    '500+',
    500,
    92,
    '[{"title":"2026 科技行业年度复盘：成本飙升、基础设施承压与未达预期的失意项目盘点","url":"https://www.engadget.com/2355840/techs-biggest-losers-of-2026/","source":"Engadget","snippet":"Engadget reviews 2026''s biggest tech disappointments across consumer electronics price hikes, strained cloud infrastructure, and underdelivering hardware and software bets."}]',
    'Engadget',
    'published',
    'trend_20261226_1200_engadget_tech_biggest_losers_2026',
    '2026-12-26T12:17:00.000Z',
    '2026-12-26T12:17:00.000Z',
    '2026-12-26T12:17:00.000Z'
  ),
  (
    'tt_20261226_1200_techcrunch_why_tech_made_us_feel_insane_2026',
    '2026-12-26:US:techcrunch-why-tech-made-us-feel-insane-2026',
    'US',
    'techcrunch-why-tech-made-us-feel-insane-2026',
    'why tech made us feel insane in 2026 ai over automation slop and trust erosion',
    'AI治理',
    '500+',
    500,
    93,
    '[{"title":"TechCrunch 年终评论：当 AI 深度渗透线下生活，2026 年为何让用户感到「科技失控」","url":"https://techcrunch.com/2026/12/24/why-tech-made-us-feel-insane-this-year/","source":"TechCrunch","snippet":"TechCrunch reflects on 2026''s growing public tech fatigue as over-automation, AI slop, and boundaryless product design spread into everyday offline life."}]',
    'TechCrunch',
    'published',
    'trend_20261226_1200_techcrunch_why_tech_made_us_feel_insane_2026',
    '2026-12-26T12:18:00.000Z',
    '2026-12-26T12:18:00.000Z',
    '2026-12-26T12:18:00.000Z'
  ),
  (
    'tt_20261226_1200_singapore_mount_alvernia_hospital_it_incident',
    '2026-12-26:SG:singapore-mount-alvernia-hospital-it-incident',
    'SG',
    'singapore-mount-alvernia-hospital-it-incident',
    'singapore mount alvernia hospital experiencing it security incident emergency investigation',
    '网络安全',
    '500+',
    500,
    94,
    '[{"title":"新加坡安微尼亚山医院（Mount Alvernia Hospital）遭遇 IT 安全事件并启动应急调查","url":"https://www.straitstimes.com/singapore/mount-alvernia-hospital-experiencing-it-security-incident","source":"The Straits Times","snippet":"Singapore''s Mount Alvernia Hospital confirmed it is experiencing an IT security incident and has initiated emergency response and investigation procedures."}]',
    'The Straits Times',
    'published',
    'trend_20261226_1200_singapore_mount_alvernia_hospital_it_incident',
    '2026-12-26T12:19:00.000Z',
    '2026-12-26T12:19:00.000Z',
    '2026-12-26T12:19:00.000Z'
  ),
  (
    'tt_20261226_1200_malaysia_immigration_checkpoint_system_glitch',
    '2026-12-26:SG:malaysia-immigration-checkpoint-system-glitch',
    'SG',
    'malaysia-immigration-checkpoint-system-glitch',
    'malaysia immigration checkpoint system glitch leaves thousands of travellers in long queues',
    '数字政务',
    '500+',
    500,
    94,
    '[{"title":"马来西亚多处出入境关卡系统突发技术故障，数千旅客滞留排起长队","url":"https://www.straitstimes.com/zh-hans/singapore/travellers-caught-in-malaysias-checkpoint-glitch-share-photos-videos-of-long-queues","source":"The Straits Times","snippet":"A December 26 technical outage in Malaysia''s immigration clearance system caused long queues and delayed thousands of cross-border travellers across multiple checkpoints."}]',
    'The Straits Times',
    'published',
    'trend_20261226_1200_malaysia_immigration_checkpoint_system_glitch',
    '2026-12-26T12:20:00.000Z',
    '2026-12-26T12:20:00.000Z',
    '2026-12-26T12:20:00.000Z'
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
