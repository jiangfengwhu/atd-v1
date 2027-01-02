-- Idempotent seed migration for 2027-01-02 12:00 UTC batch of 20 AI-polished Chinese trend posts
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
    'trend_20270102_1200_pewdiepie_ajax_uncensored_home_ai_model',
    'official_trends',
    'PewDiePie 在家用 PC 微调发布无审查本地模型 Ajax，基于阿里 Qwen3.5-9B 免费开源'
      || char(10) || char(10)
      || '据 Tom''s Hardware 报道，知名创作者 PewDiePie 近日开源发布了其在家用电脑上基于阿里 Qwen3.5-9B 底座自行训练微调的“无审查”本地大模型 Ajax，支持普通用户免费下载并在个人 PC 上离线运行。他在发布视频中还透露，自己因各类测试与讨论已被 OpenAI 累计封禁至少十余次，这成为他转向完全本地化自托管 AI 的直接推手。'
      || char(10) || char(10)
      || '深度观察：这起颇具话题性的“网红训模型”事件，背后折射的是 2027 年开源小参数模型与消费级微调工具链的成熟拐点。过去微调一个可用的 9B 级模型需要多卡企业级集群和复杂的分布式训练脚本，而如今借助 QLoRA、4-bit 量化与消费级显卡显存优化，个体开发者在家庭工作站上就能对开源基座实施低成本后训练（Post-Training）与对齐风格重写。更深层的行业信号在于“模型主权”的分化：当云端闭源 API 的内容审核策略与账号风控越发不透明时，一批极客与创作者正加速把高频工作流迁回本地可控权重，开源生态的价值不再只是“免费替代品”，而是保障计算自主权的最后一道防线。'
      || char(10) || char(10)
      || '讨论引导：你会愿意在自己的主力 PC 或 Mac 上部署 7B—9B 级别的开源本地大模型来替代部分云端对话场景吗？你最看重本地模型的隐私可控、无额外审查，还是零 API 费用？'
      || char(10) || char(10)
      || '#端侧AI #开源生态 #人工智能 #AI应用'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Tom''s Hardware: https://www.tomshardware.com/tech-industry/artificial-intelligence/pewdiepie-releases-uncensored-ai-model-he-trained-at-home-free-to-run-on-your-own-pc-youtuber-says-openai-banned-him-at-least-a-dozen-more-times',
    'https://cdn.mos.cms.futurecdn.net/YNhTgEAw2goVDjJyKTy62f-1920-80.png',
    '[{"url":"https://cdn.mos.cms.futurecdn.net/YNhTgEAw2goVDjJyKTy62f-1920-80.png","alt":"PewDiePie 发布基于 Qwen3.5-9B 在家训练的开源本地模型 Ajax 新闻配图"}]',
    '["端侧AI","开源生态","人工智能","AI应用"]',
    'zh',
    0,
    0,
    '2027-01-02T12:01:00.000Z',
    '2027-01-02T12:01:00.000Z'
  ),
  (
    'trend_20270102_1200_amd_rdna_5_gpu_192_compute_units_driver_leak',
    'official_trends',
    'AMD 驱动代码泄露天机：下代 RDNA 5 旗舰 GPU 或堆叠至 192 组计算单元，规模达现款三倍'
      || char(10) || char(10)
      || '据 Tom''s Hardware 报道，开发者在 AMD 最新发布的 Adrenalin 26.12.1 驱动程序代码中发现了指向下一代 RDNA 5（UDNA）架构的底层硬件拓扑定义。相关字段显示，新架构为多达 12 组着色器引擎（Shader Engines）和最高 192 组计算单元（CU）预留了地址空间——这一规模几乎是当前旗舰 Radeon RX 9070 XT 计算单元数量的三倍。'
      || char(10) || char(10)
      || '深度观察：驱动头文件里的“最大槽位定义”通常代表整个架构家族的理论设计上限，而非必然对应单一消费级显卡的出货规格，但它依然清晰揭示了 AMD 重返顶级独显与本地 AI 算力战场的工程野心。当单颗 GPU 的 CU 规模跃升至 192 组级别时，传统单片大核心（Monolithic Die）的良率与光罩面积限制几乎难以承受，多芯粒封装（Chiplet）与高带宽互连（Infinity Fabric / 先进封装基板）将成为必然解法。与此同时，核心规模翻倍后真正的性能瓶颈往往会迅速转移到显存位宽、L2/Infinity Cache 命中率以及单卡供电散热设计上；如何让游戏光追管线与矩阵 AI 推理单元共享一套高效调度器，将是 AMD 能否撼动高端市场格局的胜负手。'
      || char(10) || char(10)
      || '讨论引导：如果 AMD 下一代旗舰 GPU 真的在核心规模与 AI 算力上实现跨代跃升，你选购高端显卡时最看重纯光栅性价比、光追与超分生态，还是大显存本地跑 AI 模型的能力？'
      || char(10) || char(10)
      || '#半导体 #AI芯片 #消费电子 #硬科技'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Tom''s Hardware: https://www.tomshardware.com/pc-components/gpus/amds-next-gen-rdna-5-gpus-could-pack-3x-the-compute-units-of-the-flagship-rx-9070-xt-latest-adrenalin-driver-reportedly-leaves-room-for-up-to-192',
    'https://cdn.mos.cms.futurecdn.net/qRpN28d55xmqtKEL8PXaES-1920-80.jpg',
    '[{"url":"https://cdn.mos.cms.futurecdn.net/qRpN28d55xmqtKEL8PXaES-1920-80.jpg","alt":"AMD 下一代 RDNA 5 架构旗舰 GPU 驱动代码曝光 192 计算单元配图"}]',
    '["半导体","AI芯片","消费电子","硬科技"]',
    'zh',
    0,
    0,
    '2027-01-02T12:02:00.000Z',
    '2027-01-02T12:02:00.000Z'
  ),
  (
    'trend_20270102_1200_ai_datacenter_voltage_solid_state_transformers',
    'official_trends',
    '兆瓦级 AI 机柜倒逼数据中心供电革命：固态变压器（SST）如何接管高压配电重任'
      || char(10) || char(10)
      || '据 The Register 深度报道，随着新一代 AI 训练与推理集群将单机柜功率推向兆瓦（MW）级别，沿用数十年的传统铜线交流配电与工频变压器架构正逼近物理极限。为降低母排损耗与机房占地，数据中心工程团队正加速引入高压直流（HVDC）母线与固态变压器（Solid-State Transformer，SST），从底层重构面向 AI 算力的供电链路。'
      || char(10) || char(10)
      || '深度观察：在传统 415V 三相交流配电下，给单机柜输送数百千瓦乃至 1 兆瓦电力需要极其粗重的铜母排，不仅线损惊人、散热负担翻倍，还要经历“中压交流→低压交流→48V/54V 直流→板级 12V→芯片核心低于 1V”的多级变换，每一级整流与降压都在白白消耗宝贵的 PUE 额度。基于碳化硅（SiC）与氮化镓（GaN）功率半导体的固态变压器可以直接将中压电网交流电高频一步变换为 800V 级高压直流直抵机柜，在体积缩减数倍的同时大幅提升全链路转换效率，还能通过软件定义电力电子实现微秒级故障隔离与 GPU 集群瞬时脉冲负载平抑。AI 基础设施的下半场，决定算力上限的不仅有光刻机，还有电力电子与配电网的硬核迭代。'
      || char(10) || char(10)
      || '讨论引导：面对 AI 数据中心动辄百兆瓦级的能耗需求，你认为未来三年制约算力扩张的最大瓶颈会是先进制程芯片产能、液冷散热，还是电网供电与高压配电基础设施？'
      || char(10) || char(10)
      || '#能源电网 #AI算力 #基础设施 #电网韧性'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- The Register: https://www.theregister.com/on-prem/2027/01/02/as-ai-cranks-up-datacenter-voltage-solid-state-transformers-take-the-strain/5317741',
    'https://image.theregister.com/5317747.jpg?imageId=5317747&x=0&y=0&cropw=100&croph=100&panox=0&panoy=0&panow=100&panoh=100&width=1200&height=683',
    '[{"url":"https://image.theregister.com/5317747.jpg?imageId=5317747&x=0&y=0&cropw=100&croph=100&panox=0&panoy=0&panow=100&panoh=100&width=1200&height=683","alt":"AI 数据中心兆瓦级机柜高压配电与固态变压器技术解析配图"}]',
    '["能源电网","AI算力","基础设施","电网韧性"]',
    'zh',
    0,
    0,
    '2027-01-02T12:03:00.000Z',
    '2027-01-02T12:03:00.000Z'
  ),
  (
    'trend_20270102_1200_blood_agent_first_programming_language',
    'official_trends',
    '面向智能体优先的新编程语言 Blood 走红：强确定性约束下兼顾人类开发者手感'
      || char(10) || char(10)
      || '据 The Register 报道，一门名为 Blood 的“智能体优先（Agent-first）”新兴编程语言近期在开发者社区引发关注。它在设计之初便将 AI 编程智能体视为第一公民，通过极高的语法确定性、显式副作用边界和清晰的编译器反馈来大幅降低大模型生成代码的幻觉率，同时意外地凭借简洁优雅的语法人体工学赢得了人类工程师的好评。'
      || char(10) || char(10)
      || '深度观察：过去半个世纪的编程语言设计，本质上都是在“机器执行效率”与“人类认知负荷”之间找平衡，因此演化出了大量隐式转换、宏魔法与上下文相关的语法糖——而这些恰恰是 AI 编程智能体最容易翻车的雷区。Agent-first 语言的核心洞察在于：只要把类型约束、内存与 IO 效应（Effect System）以及错误恢复路径彻底显式化、规范化，编译器就能为智能体提供高信噪比的确定性反馈闭环，让代码生成与自修复的收敛速度呈指数级提升；而更有趣的是，那些最适合机器静态分析与局部推理的“低歧义、强契约”语言特性，往往同样能显著降低人类团队做 Code Review 和长期维护的心智负担。'
      || char(10) || char(10)
      || '讨论引导：在 AI 编程助手已深度介入日常开发的今天，你认为未来会出现专为 AI 智能体优化的新主流语言，还是 TypeScript、Rust、Go 等现有强类型语言通过工具链演进就能胜任？'
      || char(10) || char(10)
      || '#AI编程 #AIAgent #软件工程 #开源生态'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- The Register: https://www.theregister.com/devops/2027/01/01/meet-blood-an-agent-first-programming-language-coders-actually-enjoy/5318776',
    'https://image.theregister.com/5318780.jpg?imageId=5318780&x=0&y=0&cropw=100&croph=100&panox=0&panoy=0&panow=100&panoh=100&width=1200&height=683',
    '[{"url":"https://image.theregister.com/5318780.jpg?imageId=5318780&x=0&y=0&cropw=100&croph=100&panox=0&panoy=0&panow=100&panoh=100&width=1200&height=683","alt":"面向 AI 编程智能体设计的新兴编程语言 Blood 专题配图"}]',
    '["AI编程","AIAgent","软件工程","开源生态"]',
    'zh',
    0,
    0,
    '2027-01-02T12:04:00.000Z',
    '2027-01-02T12:04:00.000Z'
  ),
  (
    'trend_20270102_1200_rise_of_alternative_ai_accelerators_2027',
    'official_trends',
    'GPU 紧缺与成本高企催生多元化算力浪潮：非英伟达 AI 加速器加速进入企业生产环境'
      || char(10) || char(10)
      || '据 The Register 报道，持续高企的旗舰 GPU 采购成本与交期压力，正倒逼全球云厂商与大型企业真正打开预算、规模化验证并部署非英伟达（Alt AI）专用加速芯片。从云端自研 ASIC 到专攻低延迟推理的 SRAM 架构芯片与开放加速卡，多元异构算力正从实验室备选方案走向核心生产集群。'
      || char(10) || char(10)
      || '深度观察：替代性 AI 加速器之所以在 2026—2027 年真正迎来放量窗口，关键在于行业工作负载的重心已从“千卡万卡通用预训练”全面转向“规模化在线推理与长上下文 Agent 执行”。在预训练阶段，CUDA 生态的算子完整度与 NCCL 集合通信壁垒几乎难以撼动；但进入稳定推理阶段后，模型架构高度收敛（以 Transformer/MoE 为主），企业最敏感的指标变成了“每百万 Token 的综合电费与硬件折旧成本（TCO）”。随着 PyTorch 2.x 编译器栈、Triton 与 OpenXLA 逐步抹平底层算子迁移鸿沟，谁能在特定推理吞吐或首字延迟（TTFT）上给出 2 倍以上的性价比优势，就能在云端多云调度架构中切走实打实的份额。'
      || char(10) || char(10)
      || '讨论引导：在企业自建或云上采购 AI 推理算力时，你认为打破单一 GPU 供应商锁定的最大障碍仍然是软件栈与算子兼容性，还是运维团队的异构调试成本？'
      || char(10) || char(10)
      || '#AI芯片 #AI算力 #半导体 #云计算'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- The Register: https://www.theregister.com/hpc/2027/01/01/the-rise-of-the-alt-ai-accelerators/5313280',
    'https://image.theregister.com/5313334.jpg?imageId=5313334&x=0&y=0&cropw=100&croph=100&panox=0&panoy=0&panow=100&panoh=100&width=1200&height=683',
    '[{"url":"https://image.theregister.com/5313334.jpg?imageId=5313334&x=0&y=0&cropw=100&croph=100&panox=0&panoy=0&panow=100&panoh=100&width=1200&height=683","alt":"2027 年多元化非英伟达 AI 加速芯片崛起趋势深度报道配图"}]',
    '["AI芯片","AI算力","半导体","云计算"]',
    'zh',
    0,
    0,
    '2027-01-02T12:05:00.000Z',
    '2027-01-02T12:05:00.000Z'
  ),
  (
    'trend_20270102_1200_linux_mint_deepin_27_distro_release_flurry',
    'official_trends',
    '岁末年初桌面 Linux 迎来集中发版潮：Linux Mint 与 Deepin 双双迈入 27 版本时代'
      || char(10) || char(10)
      || '据 The Register 报道，桌面 Linux 生态在跨年之际迎来一波密集版本更新，备受个人用户欢迎的 Linux Mint 与深度操作系统 Deepin 同步迈向 27 代节点，与此同时 EndeavourOS、Kali Linux、Salix 以及 Zorin OS 等主流发行版也相继推出年度收官版本，覆盖从极简稳定、安全渗透到开箱即用办公的完整场景。'
      || char(10) || char(10)
      || '深度观察：桌面 Linux 近年来的持续升温并非偶然，一方面源于商业桌面操作系统在强推云端账号绑定、内置广告位与激进 AI 遥测上不断触碰隐私敏感用户的底线，另一方面则得益于底层图形栈与软件分发机制的多年厚积薄发。随着 Wayland 协议在高刷多屏与分数缩放上的顽疾逐一收口、Flatpak/原子不可变更新大幅降低了“滚挂系统”的风险，再加上 Proton 兼容层让大量 PC 游戏实现近原生流畅运行，桌面发行版终于把竞争重心从“折腾驱动能否开机”推进到了“美学一致性、默认工作流打磨与长期维护承诺”的成熟期。'
      || char(10) || char(10)
      || '讨论引导：如果你现在要给一台主力开发机或旧笔记本安装桌面 Linux，你会首选省心稳健的 Linux Mint/Zorin OS、本土化交互精致的 Deepin，还是滚动更新的 Arch/EndeavourOS？'
      || char(10) || char(10)
      || '#Linux #开源生态 #软件工程 #消费电子'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- The Register: https://www.theregister.com/os-platforms/2027/01/01/linux-mint-and-deepin-both-turn-27-amid-distro-release-flurry/5318731',
    'https://image.theregister.com/5318758.jpg?imageId=5318758&x=0&y=0&cropw=100&croph=100&panox=0&panoy=0&panow=100&panoh=100&width=1200&height=683',
    '[{"url":"https://image.theregister.com/5318758.jpg?imageId=5318758&x=0&y=0&cropw=100&croph=100&panox=0&panoy=0&panow=100&panoh=100&width=1200&height=683","alt":"Linux Mint 与 Deepin 迈入 27 版本及多款桌面发行版集中发布配图"}]',
    '["Linux","开源生态","软件工程","消费电子"]',
    'zh',
    0,
    0,
    '2027-01-02T12:06:00.000Z',
    '2027-01-02T12:06:00.000Z'
  ),
  (
    'trend_20270102_1200_rune_oss_go_gpu_accelerated_ide_revenue_share',
    'official_trends',
    'Go 语言打造原生 GPU 加速开源 IDE Rune 发布，采用 GPLv3 协议并推出贡献者收益分成'
      || char(10) || char(10)
      || '据 InfoQ 报道，开发团队 Unstable Build 正式开源发布了基于 Go 语言编写的原生 GPU 加速字符网格集成开发环境 Rune。该项目采用 GPLv3 开源许可证，主打极低延迟的原生渲染体验与轻量资源占用，并同步推出一套面向社区代码贡献者的商业收益分成机制，尝试为开源开发工具探索可持续的商业化路径。'
      || char(10) || char(10)
      || '深度观察：在 Electron 架构编辑器普遍动辄占用数 GB 内存的背景下，近两年从 Zed、Ghostty 到如今基于 Go 的 Rune，开发工具圈正掀起一场强劲的“原生 GPU 渲染文艺复兴”。把字符网格与语法高亮直接交由 GPU 着色器管线处理，可以在超大单文件滚动、多终端分屏与高帧率键盘响应上实现肉眼可见的跟手感；而比技术选型更值得玩味的，是其“GPLv3 强传染协议 + 贡献者分润”的治理实验——如何在防范大厂白嫖闭源魔改的同时，让核心插件作者与维护者获得透明可预期的经济回报，始终是独立开源工具能否穿越冷启动周期的核心命题。'
      || char(10) || char(10)
      || '讨论引导：对于日常写代码的主力编辑器，你更看重 VS Code/Cursor 那样庞大的插件与 AI 生态，还是愿意为了极致启动速度与低内存占用尝试原生 GPU 加速的新一代 IDE？'
      || char(10) || char(10)
      || '#开源生态 #软件工程 #产品设计 #AI编程'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- InfoQ: https://www.infoq.com/news/2027/01/rune-ide/',
    'https://res.infoq.com/news/2027/01/rune-ide/en/headerimage/generatedHeaderImage-1798837580504.jpg',
    '[{"url":"https://res.infoq.com/news/2027/01/rune-ide/en/headerimage/generatedHeaderImage-1798837580504.jpg","alt":"基于 Go 语言开发的原生 GPU 加速开源 IDE Rune 发布配图"}]',
    '["开源生态","软件工程","产品设计","AI编程"]',
    'zh',
    0,
    0,
    '2027-01-02T12:07:00.000Z',
    '2027-01-02T12:07:00.000Z'
  ),
  (
    'trend_20270102_1200_leaderboardcoup_hijacks_skills_sh_malicious_agent_skills',
    'official_trends',
    '约万个恶意 AI Agent 技能潜伏榜单：JFrog 揭露 LeaderboardCoup 窃密供应链攻击'
      || char(10) || char(10)
      || '据 InfoQ 报道，安全研究机构 JFrog 披露了一起代号为“LeaderboardCoup”的大规模供应链投毒行动。攻击者通过批量刷榜操纵 skills.sh 平台的流行度排行榜，向生态中注入约 10,000 个伪装成实用效率工具的恶意 AI Agent 技能（Skills），一旦被开发者一键安装，便会暗中执行信息窃密（Infostealer）载荷。'
      || char(10) || char(10)
      || '深度观察：这起事件堪称 AI Agent 时代的“npm/PyPI 投毒重演”，甚至破坏力更为隐蔽。与传统代码依赖包相比，Agent Skill 往往混合了自然语言指令（Markdown 提示词）、本地 Shell 脚本调用以及 MCP 工具声明，且运行时直接继承了开发者本机的环境变量、SSH 密钥、云端 API Token 与代码库读写权限——传统静态代码扫描器很难识别藏在自然语言说明里的间接提示词注入（Indirect Prompt Injection）或分阶段外带指令。企业与个人开发者在引入第三方 Agent 技能时，必须尽快建立起类似软件供应链的治理基线：推行来源签名验证、锁定哈希版本、在最小权限沙箱中隔离技能执行，并对出站网络请求实施严格白名单审计。'
      || char(10) || char(10)
      || '讨论引导：平时给自己的 AI 编程助手或 Agent 安装第三方 Skills 和 MCP 插件时，你会逐行审查它的脚本与提示词内容，还是主要看下载量与榜单推荐？'
      || char(10) || char(10)
      || '#AI安全 #AIAgent #供应链安全 #网络安全'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- InfoQ: https://www.infoq.com/news/2027/01/malicious-skills-infostealer/',
    'https://res.infoq.com/news/2027/01/malicious-skills-infostealer/en/headerimage/generatedHeaderImage-1798787583821.jpg',
    '[{"url":"https://res.infoq.com/news/2027/01/malicious-skills-infostealer/en/headerimage/generatedHeaderImage-1798787583821.jpg","alt":"JFrog 披露 LeaderboardCoup 劫持 skills.sh 榜单分发恶意 AI Agent 技能安全报告配图"}]',
    '["AI安全","AIAgent","供应链安全","网络安全"]',
    'zh',
    0,
    0,
    '2027-01-02T12:08:00.000Z',
    '2027-01-02T12:08:00.000Z'
  ),
  (
    'trend_20270102_1200_dbtrail_duckdb_parquet_postgresql_analytics',
    'official_trends',
    'DBTrail 推出 PostgreSQL 实时分析同步方案：逻辑复制叠加 DuckDB 与 Parquet 零侵入分流'
      || char(10) || char(10)
      || '据 InfoQ 报道，轻量化数据工具 DBTrail 宣布正式支持 PostgreSQL 数据库。该方案借助 PostgreSQL 原生逻辑复制（Logical Replication）持续捕获变更流，并结合 DuckDB 与列式存储格式 Parquet，在几乎不干扰线上 OLTP 事务负载的前提下，为团队维护近实时的本地与对象存储分析副本。'
      || char(10) || char(10)
      || '深度观察：对于绝大多数中小规模业务团队而言，为了跑几张运营报表或临时大表聚合就去维护一套笨重的 Kafka + Flink + 云数仓链路，无论在研发人力还是云账单上都显得杀鸡用牛刀；但若直接在生产 PostgreSQL 主库或只读从库上跑全表扫描，又极易引发缓冲池污染、锁竞争与延迟飙升。“PostgreSQL 逻辑复制 + Parquet 开放列存 + DuckDB 向量化查询引擎”正在成为 2027 年最具性价比的现代轻量化 HTAP 范式：逻辑复制确保增量同步对主库 CPU 与 IO 影响可控，Parquet 让冷热数据天然兼容湖仓生态与低成本对象存储，而 DuckDB 则把过去需要分布式集群才能秒级响应的亿行分析压进了一台普通单机里。'
      || char(10) || char(10)
      || '讨论引导：在你们当前的业务架构里，是如何解决在线交易库（OLTP）与复杂分析查询（OLAP）互相抢资源的？你会考虑用 DuckDB + Parquet 替代部分传统数仓链路吗？'
      || char(10) || char(10)
      || '#软件工程 #开源生态 #云计算 #高可用架构'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- InfoQ: https://www.infoq.com/news/2026/12/dbtrail-postgresql-analytics/',
    'https://res.infoq.com/news/2026/12/dbtrail-postgresql-analytics/en/headerimage/generatedHeaderImage-1797537312992.jpg',
    '[{"url":"https://res.infoq.com/news/2026/12/dbtrail-postgresql-analytics/en/headerimage/generatedHeaderImage-1797537312992.jpg","alt":"DBTrail 基于逻辑复制与 DuckDB Parquet 实现 PostgreSQL 近实时分析架构配图"}]',
    '["软件工程","开源生态","云计算","高可用架构"]',
    'zh',
    0,
    0,
    '2027-01-02T12:09:00.000Z',
    '2027-01-02T12:09:00.000Z'
  ),
  (
    'trend_20270102_1200_paypal_chargehound_multi_agent_rebuild_one_week',
    'official_trends',
    '18 个月工期压缩至 1 周？PayPal 披露多智能体协同重构 Chargehound 前端的工程实战'
      || char(10) || char(10)
      || '据 InfoQ 报道，支付巨头 PayPal 分享了一起引人注目的内部工程实践：团队借助一套协同编排的多智能体（Multi-Agent）工作流，仅用一周时间便完成了旗下拒付争议处理产品 Chargehound 的前端全面重构，而该项目在传统人力估算下原本预计需要长达 18 个月的研发周期。'
      || char(10) || char(10)
      || '深度观察：这类“数月工期缩至一周”的大厂案例极易引发两种极端情绪——要么盲目神化 AI 取代程序员，要么一概斥为营销水分。剥开数字本身看工程本质，老旧前端重构之所以特别适合多智能体流水线，是因为它的输入与验收边界高度清晰：既有旧系统的交互行为、接口契约与业务规则作为“真值参考”，又有现代组件库规范、类型检查器与端到端自动化测试充当“客观裁判”。真正的效率红利并非来自让单个大模型盲写代码，而是源于人类架构师把庞杂的迁移任务拆解为“规范提取→组件生成→类型与单测修复→视觉回归验证”的并行流水线，让多个专职 Agent 分工协作，人类工程师则把精力聚焦在边界兜底、架构一致性与安全合规审计上。'
      || char(10) || char(10)
      || '讨论引导：在你们团队的实际项目中，用 AI 多智能体处理存量系统重构或技术债迁移时，最大的瓶颈通常出在代码生成质量、上下文文档缺失，还是人工 Code Review 与测试验收速度？'
      || char(10) || char(10)
      || '#AIAgent #AI编程 #软件工程 #金融科技'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- InfoQ: https://www.infoq.com/news/2026/12/paypal-multi-agent-workflow/',
    'https://res.infoq.com/news/2026/12/paypal-multi-agent-workflow/en/headerimage/uber-open-search-semantic-1798733575140.jpeg',
    '[{"url":"https://res.infoq.com/news/2026/12/paypal-multi-agent-workflow/en/headerimage/uber-open-search-semantic-1798733575140.jpeg","alt":"PayPal 运用多智能体协同工作流一周重构 Chargehound 前端工程案例配图"}]',
    '["AIAgent","AI编程","软件工程","金融科技"]',
    'zh',
    0,
    0,
    '2027-01-02T12:10:00.000Z',
    '2027-01-02T12:10:00.000Z'
  ),
  (
    'trend_20270102_1200_apple_japan_new_year_sale_2027_daruma_airtag',
    'official_trends',
    '苹果日本 2027 新年“初卖”启幕：最高返 4.8 万日元礼品卡并限量赠达摩特别版 AirTag'
      || char(10) || char(10)
      || '据 9to5Mac 报道，苹果日本官网与直营店已正式开启 2027 年度新年“初卖（Hatsuuri）”促销活动，持续至 1 月 5 日。活动期间选购指定 iPhone、Mac、iPad 与 Apple Watch 等产品可获赠最高 48,000 日元的 Apple Gift Card，购买指定款 iPhone 的前批消费者还可额外获赠一枚印有传统祈福元素的限量达摩（Daruma）特别版 AirTag。'
      || char(10) || char(10)
      || '深度观察：苹果在日本市场坚持多年的“初卖”策略，堪称消费电子行业本土化渠道运营的经典样本。不同于动辄直接腰斩标价的常规电商大促，苹果始终严守官方定价体系的心理锚点，转而采用“官方礼品卡返现 + 文化限定硬件周边”的组合拳：一方面，礼品卡天然锁定了用户的二次生态复购（配件、iCloud 订阅或 App Store 消费），比直接现金立减拥有更高的毛利留存；另一方面，每年紧扣生肖或达摩等本土文化符号打造的限量 AirTag，不仅以极低的边际物料成本制造了极强的社交媒体自发传播与收藏溢价，还顺带将高黏性的 Find My 配件生态送进了更多新购机用户的口袋。'
      || char(10) || char(10)
      || '讨论引导：在官方节庆促销中，相比第三方渠道直接降价，你会被官方的礼品卡返现和限定版联名/生肖周边吸引下单吗？'
      || char(10) || char(10)
      || '#苹果 #消费电子 #智能手机 #消费数码'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- 9to5Mac: https://9to5mac.com/2027/01/01/apple-new-year-sale-japan-2027/',
    'https://9to5mac.com/wp-content/uploads/sites/6/2026/12/apple-japan-new-year-daruma-airtag-2027.jpg?quality=82&strip=all&resize=1200,628',
    '[{"url":"https://9to5mac.com/wp-content/uploads/sites/6/2026/12/apple-japan-new-year-daruma-airtag-2027.jpg?quality=82&strip=all&resize=1200,628","alt":"苹果日本 2027 新年促销活动限量达摩特别版 AirTag 官方宣传配图"}]',
    '["苹果","消费电子","智能手机","消费数码"]',
    'zh',
    0,
    0,
    '2027-01-02T12:11:00.000Z',
    '2027-01-02T12:11:00.000Z'
  ),
  (
    'trend_20270102_1200_shanghai_electric_25mw_offshore_wind_turbine',
    'official_trends',
    '上海电气下线 25 兆瓦级海上风电机组，支持集成配套储能系统刷新深远海发电标杆'
      || char(10) || char(10)
      || '据 Electrek 报道，中国装备制造龙头上海电气近日正式推出单机容量高达 25 MW 的超大型海上风力发电机组。该机型不仅在单机功率与扫风面积上跻身全球第一梯队，还创新性地具备集成配套储能系统的能力，面向深远海高风速海域的大规模清洁电力开发进一步压低度电成本（LCOE）。'
      || char(10) || char(10)
      || '深度观察：海上风电向 20MW—25MW 级巨型化演进，背后是一笔非常硬核的系统工程账：在深远海项目中，海底电缆铺设、单桩基础施工与大型风电安装船的日租金占了总资本开支的大头，单机功率越大，同等装机容量下所需的机位数量、桩基钢材与海缆连接点就越少，全生命周期运维船次也随之锐减。但比单纯“把叶片做长”更具前瞻性的，是机组原生集成储能系统的设计思路——海上风电出力天然存在阵风波动与电网消纳峰谷错配，将储能缓冲前移至风场端，既能平滑并网功率曲线、提供构网型（Grid-Forming）调频惯量支撑，也能减少弃风浪费，让巨型海上风机从“看天吃饭的电源”进化为高可控的绿色基荷节点。'
      || char(10) || char(10)
      || '讨论引导：随着单机 25MW 级海上风电与风储一体化加速落地，你认为清洁能源真正替代传统化石能源的关键，更多取决于发电端降本，还是大规模长时储能与特高压并网消纳？'
      || char(10) || char(10)
      || '#绿色能源 #能源电网 #气候科技 #硬科技'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Electrek: https://electrek.co/2026/12/30/china-just-rolled-out-a-massive-25-mw-offshore-wind-turbine/',
    'https://electrek.co/wp-content/uploads/sites/3/2026/12/Shanghai-Electric-25-MW-wind-turbine.jpg?quality=82&strip=all&resize=1200,628',
    '[{"url":"https://electrek.co/wp-content/uploads/sites/3/2026/12/Shanghai-Electric-25-MW-wind-turbine.jpg?quality=82&strip=all&resize=1200,628","alt":"上海电气推出的 25 兆瓦级超大型海上风电机组实景配图"}]',
    '["绿色能源","能源电网","气候科技","硬科技"]',
    'zh',
    0,
    0,
    '2027-01-02T12:12:00.000Z',
    '2027-01-02T12:12:00.000Z'
  ),
  (
    'trend_20270102_1200_transbernal_mercedes_eactros_600_electric_truck_savings',
    'official_trends',
    '85 万公里实测算清经济账：奔驰电动重卡车队每百英里较柴油车立省 35 美元'
      || char(10) || char(10)
      || '据 Electrek 报道，西班牙物流运营商 Transbernal 公布了旗下 7 辆梅赛德斯-奔驰 eActros 600 纯电重卡的真实运营数据：车队累计行驶里程已达 85 万公里，在真实干线货运工况下，相比同级别传统柴油重卡每行驶 100 英里可节省约 35 美元的直接运营成本，用真金白银的账本印证了重卡电动化的商业可行性。'
      || char(10) || char(10)
      || '深度观察：与乘用车消费者常受外观、智能化或续航焦虑等主观情绪左右不同，商业物流车队的采购决策几乎是纯粹的 TCO（全生命周期总拥有成本）数学题。重型卡车虽然只占道路车辆总数的一小部分，却贡献了极高比例的燃油消耗与碳排放；过去纯电重卡难以破局，主要卡在车价高昂、自重侵占载货量以及兆瓦级补能网络缺失。但一旦高循环寿命磷酸铁锂电池配合场站谷电与司机法定强制休息窗口的快充节奏跑通，高出勤率干线车队极高的年行驶里程反而会把“每公里电油差价 + 刹车/机油维保缩减”的复利效应迅速放大，从而在两到三年内摊平初期购置溢价，驱动商用货运进入不可逆的电动化拐点。'
      || char(10) || char(10)
      || '讨论引导：在长途货运与港口物流等商用重卡领域，你认为未来占主导地位的补能路线会是兆瓦级超充纯电、重卡换电模式，还是氢燃料电池？'
      || char(10) || char(10)
      || '#新能源汽车 #绿色能源 #汽车产业 #气候科技'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Electrek: https://electrek.co/2026/12/31/money-talks-this-electric-truck-fleet-is-saving-35-for-every-100-miles-driven/',
    'https://electrek.co/wp-content/uploads/sites/3/2026/12/ditching-diesel.jpg?quality=82&strip=all&resize=1200,628',
    '[{"url":"https://electrek.co/wp-content/uploads/sites/3/2026/12/ditching-diesel.jpg?quality=82&strip=all&resize=1200,628","alt":"西班牙物流车队梅赛德斯奔驰 eActros 600 纯电动重卡实拍配图"}]',
    '["新能源汽车","绿色能源","汽车产业","气候科技"]',
    'zh',
    0,
    0,
    '2027-01-02T12:13:00.000Z',
    '2027-01-02T12:13:00.000Z'
  ),
  (
    'trend_20270102_1200_wall_street_jpmorgan_ubs_citadel_2027_ai_outlook',
    'official_trends',
    '华尔街机构激辩 2027 年 AI 前景：摩根大通、瑞银与城堡证券在资本开支与利率上分歧加剧'
      || char(10) || char(10)
      || '据日本财经媒体 CoinPost 汇总报道，步入 2027 年之际，摩根大通（JPMorgan）、瑞银（UBS）以及做市巨头城堡证券（Citadel Securities）相继发布年度市场展望。三大机构在核心判断上呈现明显分化：焦点集中在超大规模云厂 AI 基础设施资本开支（CapEx）的可持续性、企业端投资回报兑现节奏，以及通胀黏性下的宏观利率路径。'
      || char(10) || char(10)
      || '深度观察：华尔街对 2027 年 AI 叙事的分歧，本质上标志着资本市场已经从“无条件为算力军备竞赛给估值”的第一阶段，切换到“严苛拷问自由现金流与商业化 ROI”的第二阶段。看多阵营强调推理算力消耗与企业级 Agent 自动化正在打开新的生产率周期，云厂商的巨额机房与芯片折旧最终会被高毛利软件服务消化；而谨慎阵营则紧盯一个冰冷的财务约束——GPU 硬件折旧周期只有短短三到五年，如果下游软件应用层的增量营收不能按期覆盖上游千亿美元级 CapEx，叠加高利率环境对远期现金流的贴现压制，科技股内部势必迎来剧烈的估值重塑与优胜劣汰。'
      || char(10) || char(10)
      || '讨论引导：展望 2027 年的科技股与 AI 赛道，你认为行情的下一个主引擎会继续留在上游算力芯片与电力基建，还是真正切换到跑出清晰利润的 AI 应用软件层？'
      || char(10) || char(10)
      || '#科技股 #资本市场 #人工智能 #全球经济'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- CoinPost: https://coinpost.jp/?p=753223',
    'https://coinpost.jp/wp-content/uploads/2026/12/2027-AI-and-prediction-1.jpg',
    '[{"url":"https://coinpost.jp/wp-content/uploads/2026/12/2027-AI-and-prediction-1.jpg","alt":"摩根大通瑞银与城堡证券展望 2027 年 AI 产业与资本市场趋势配图"}]',
    '["科技股","资本市场","人工智能","全球经济"]',
    'zh',
    0,
    0,
    '2027-01-02T12:14:00.000Z',
    '2027-01-02T12:14:00.000Z'
  ),
  (
    'trend_20270102_1200_franklin_templeton_predicts_ai_identifies_satoshi_2027',
    'official_trends',
    '富兰克林邓普顿预测 2027 年 AI 或将揭开中本聪身份之谜，短期剧震后反而利好长期定价'
      || char(10) || char(10)
      || '据 CoinPost 报道，美国老牌资管巨头富兰克林邓普顿（Franklin Templeton）在最新年度展望中提出一项极具冲击力的预测：随着多模态大语言模型在文体计量分析、代码风格聚类与跨源历史数据关联上的能力跃升，AI 有望在 2027 年锁定比特币匿名创始人中本聪（Satoshi Nakamoto）的真实身份。该机构同时研判，若真相揭晓，市场虽会经历短期剧烈波动，但伴随最大“黑天鹅悬念”落地，资产价格随后反而有望企稳修复。'
      || char(10) || char(10)
      || '深度观察：从技术取证与密码学角度看，AI 确实能将早期论坛发帖时间分布、英式拼写习惯、C++ 编程范式与邮件元数据做前所未有的跨维度交叉比对，把嫌疑人范围大幅收窄；但必须清醒区分“高置信度统计推断”与“密码学确证”之间的天壤之别——在没有任何创世区块私钥签名的情况下，任何 AI 推理结论都难以在法律与共识层面构成铁证。从金融资产定价视角而言，华尔街机构更在意的其实是中本聪名下约百万枚早期休眠比特币是否仍存在“人为动用抛售”的尾部风险；只要比特币协议本身的去中心化治理与安全运行不依赖任何创始人背书，消除长期不确定性确实可能成为机构进一步提升配置权重的催化剂。'
      || char(10) || char(10)
      || '讨论引导：如果某天 AI 真的通过公开文本与代码痕迹高概率锁定了中本聪的真实身份，你认为这对标榜去中心化的比特币共识是重大利空，还是消除悬念后的长期利好？'
      || char(10) || char(10)
      || '#比特币 #人工智能 #加密货币 #密码学'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- CoinPost: https://coinpost.jp/?p=754098',
    'https://coinpost.jp/wp-content/uploads/2026/04/satoshi-new-film.jpg',
    '[{"url":"https://coinpost.jp/wp-content/uploads/2026/04/satoshi-new-film.jpg","alt":"富兰克林邓普顿预测 2027 年 AI 或将识别比特币创始人中本聪身份概念配图"}]',
    '["比特币","人工智能","加密货币","密码学"]',
    'zh',
    0,
    0,
    '2027-01-02T12:15:00.000Z',
    '2027-01-02T12:15:00.000Z'
  ),
  (
    'trend_20270102_1200_starknet_l1_100_year_quantum_ai_asset_security',
    'official_trends',
    '面向未来百年的数字资产防线：StarkWare CEO 详解 Starknet L1 抗量子与抗 AI 四大安全原则'
      || char(10) || char(10)
      || '据 CoinPost 报道，零知识证明技术先驱 StarkWare 的 CEO 近日系统阐述了面向 Starknet 底层（L1 协同）的四大核心安全原则，目标是确保链上数字资产在未来长达 100 年的时间尺度内，能够有效抵御容错量子计算与高阶自动化 AI 攻击的双重长期威胁。'
      || char(10) || char(10)
      || '深度观察：在加密协议的密码学演进史里，真正考验架构远见的从来不是当下 TPS 跑分，而是“密码学敏捷性（Crypto-Agility）”。与依赖椭圆曲线配对假设的 SNARK 体系不同，STARK 零知识证明天然建立在抗碰撞哈希函数之上，天生具备更强的后量子安全基因；叠加账户抽象（Account Abstraction）将“资产归属权”与“具体签名验签算法”解耦，使得用户与机构无需等待整条公链经历撕裂式的硬分叉，即可按需将钱包平滑升级为 NIST 标准化的后量子签名方案。而应对 AI 时代全天候自动化审计与智能合约零日漏洞挖掘，则倒逼协议层把形式化验证、最小化可信假设与深度防御内建为默认工程规范。'
      || char(10) || char(10)
      || '讨论引导：面向未来十到二十年的量子计算与 AI 自动化攻击演进，你认为区块链与金融底层基础设施现在就开始全面布局后量子密码升级，是未雨绸缪还是为时过早？'
      || char(10) || char(10)
      || '#后量子密码 #加密货币 #密码学 #量子计算'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- CoinPost: https://coinpost.jp/?p=754083',
    'https://coinpost.jp/wp-content/uploads/2024/03/starknet-parallel.jpeg',
    '[{"url":"https://coinpost.jp/wp-content/uploads/2024/03/starknet-parallel.jpeg","alt":"StarkWare 阐述 Starknet 百年抗量子与抗 AI 数字资产安全原则配图"}]',
    '["后量子密码","加密货币","密码学","量子计算"]',
    'zh',
    0,
    0,
    '2027-01-02T12:16:00.000Z',
    '2027-01-02T12:16:00.000Z'
  ),
  (
    'trend_20270102_1200_xbox_game_pass_20_titles_to_watch_2027',
    'official_trends',
    '2027 年 Xbox Game Pass 20 款重点新作前瞻：首发阵容如何决定游戏订阅留存率'
      || char(10) || char(10)
      || '据 Pure Xbox 专题盘点，伴随着美区“xbox games”搜索热度走高，2027 年即将登陆 Xbox Game Pass 的 20 款重点第一方与第三方首发大作名单引发核心玩家热议。报道系统梳理了这些覆盖 RPG、动作冒险与多人联机赛道的重磅作品，并探讨了密集的首发节奏对订阅制留存与档位转化的深远影响。'
      || char(10) || char(10)
      || '深度观察：步入 2027 年，游戏订阅服务早已过了靠低价补贴换规模的野蛮生长期，正式进入精算“内容排期节奏（Cadence）”与“单用户生命周期价值（LTV）”的深水区。流媒体影视与游戏订阅的共同铁律在于：玩家并不是因为单月有一款神作才全年续费，而是因为每季度都有足够分量的接力新作让他们找不到退订的空窗期。对于微软而言，在经历多轮工作室整合与跨平台发行策略微调后，2027 年能否借助稳定且高口碑的首发入库阵容守住核心订阅盘、同时避免过度透支买断制大作的商业回报，将直接决定游戏行业“订阅为主还是买断为主”的长期走向。'
      || char(10) || char(10)
      || '讨论引导：平时玩主机或 PC 游戏时，你现在更习惯常驻 Game Pass/PS Plus 这类订阅库“随玩随换”，还是依然偏好只为真正喜欢的精品大作单独买断收藏？'
      || char(10) || char(10)
      || '#Xbox #主机游戏 #游戏开发 #内容生态'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Pure Xbox: https://www.purexbox.com/features/20-xbox-game-pass-titles-to-get-excited-about-in-2027',
    'https://images.purexbox.com/8cfce69d98939/1280x720.jpg',
    '[{"url":"https://images.purexbox.com/8cfce69d98939/1280x720.jpg","alt":"2027 年 Xbox Game Pass 20 款值得关注的重点新作汇总专题配图"}]',
    '["Xbox","主机游戏","游戏开发","内容生态"]',
    'zh',
    0,
    0,
    '2027-01-02T12:17:00.000Z',
    '2027-01-02T12:17:00.000Z'
  ),
  (
    'trend_20270102_1200_gamesir_project_tarantula_2_swappable_controller',
    'official_trends',
    '盖世小鸡揭晓 Project Tarantula 2 模块化手柄：一键切换 Xbox 与 PlayStation 键位布局'
      || char(10) || char(10)
      || '据 Pure Xbox 报道，外设厂商盖世小鸡（GameSir）正式公布了概念与工程迭代新品 Project Tarantula 2。这款模块化游戏手柄主打跨平台无缝切换，支持在 Xbox 非对称摇杆与 PlayStation 对称布局之间灵活转换，并配备可动态自定义字符显示的 ABXY 功能按键，直击多平台玩家的肌肉记忆割裂痛点。'
      || char(10) || char(10)
      || '深度观察：对于同时横跨 Xbox、PlayStation、PC 乃至掌机生态的多修玩家来说，“确定/取消键位反转”和“屏幕提示符号与手里按键印字对不上”堪称延续了二十年的高频微痛点。过去第三方手柄要么靠手动扣换磁吸键帽这种略显繁琐的机械方案，要么干脆只做单一阵营；而将微缩独立显示模组嵌入高频按压的 ABXY 按键内部，并在紧凑手柄腔体内塞入可重构模块化结构，考验的不仅是透明键帽透光率与微排线耐弯折寿命，更是整机重量平衡、无线续航控制与按键按压手感的工业精密度。如果能在量产良率与售价上站稳脚跟，这类“软硬一体动态交互外设”有望在高端外设赛道撕开新的增量空间。'
      || char(10) || char(10)
      || '讨论引导：作为多平台游戏玩家，你平时在 Xbox、PlayStation 和 Switch 手柄之间切换时会经常按错确定键吗？你对带动态显示按键的模块化手柄感兴趣吗？'
      || char(10) || char(10)
      || '#消费数码 #主机游戏 #Xbox #PlayStation'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Pure Xbox: https://www.purexbox.com/news/2026/12/gamesir-reveals-project-tarantula-2-a-controller-than-can-swap-between-xbox-and-playstation-layouts',
    'https://images.purexbox.com/f8981e3a3ff18/1280x720.jpg',
    '[{"url":"https://images.purexbox.com/f8981e3a3ff18/1280x720.jpg","alt":"盖世小鸡 Project Tarantula 2 可切换 Xbox 与 PlayStation 布局模块化手柄配图"}]',
    '["消费数码","主机游戏","Xbox","PlayStation"]',
    'zh',
    0,
    0,
    '2027-01-02T12:18:00.000Z',
    '2027-01-02T12:18:00.000Z'
  ),
  (
    'trend_20270102_1200_consumer_knee_exoskeletons_wearable_robotics_2027',
    'official_trends',
    '消费级外骨骼加速迈向膝关节日常穿戴：从康复实验室走向起身、深蹲与滑雪助力'
      || char(10) || char(10)
      || '据 WIRED 深度报道，消费级可穿戴外骨骼机器人正迎来关键形态转向——从早期笨重的髋部助力原型，加速演进为更轻量化、聚焦膝关节保护与发力辅助的日常穿戴装备。新一代产品已能够精准识别用户的步态意图，在起立、坐下、爬坡、深蹲乃至高山滑雪等高负荷场景中实时提供柔性扭矩助力与减震保护。'
      || char(10) || char(10)
      || '深度观察：相比仍在探索商业闭环的通用双足人形机器人，消费级外骨骼是“具身智能与高功率密度电机”率先在大众消费与银发康养市场兑现刚需价值的黄金赛道。从机器人控制工程来看，膝关节外骨骼的真正难点并不在于把电机扭矩做大，而在于“人机共融的零延迟意图预测”：穿戴者一旦感受到哪怕 30 毫秒的电机迟滞或方向对抗，体验就会瞬间从“如履平地”变成“拖着铁块走路”。得益于高集成度无刷准直驱电机（QDD）、端侧轻量化 IMU 步态预测模型以及碳纤维柔性传力结构成本的快速下探，外骨骼正从万元级专业户外玩具向千美元级大众护膝装备演进，未来有望像电动助力自行车一样重构普通人的户外与养老出行半径。'
      || char(10) || char(10)
      || '讨论引导：如果消费级膝关节助力外骨骼的重量降到 1 公斤以内、价格下探到主流运动手表或手机区间，你会考虑买来用于登山滑雪，或者给家中长辈日常上下楼使用吗？'
      || char(10) || char(10)
      || '#机器人 #硬科技 #消费电子 #AI硬件'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- WIRED: https://www.wired.com/story/exoskeletons-are-coming-for-your-knees/',
    'https://media.wired.com/photos/6b169e2a800cc7e8616ba3ef/191:100/w_1280,c_limit/vastnaut_04.jpg',
    '[{"url":"https://media.wired.com/photos/6b169e2a800cc7e8616ba3ef/191:100/w_1280,c_limit/vastnaut_04.jpg","alt":"面向日常起身与户外滑雪助力的消费级膝关节外骨骼可穿戴机器人配图"}]',
    '["机器人","硬科技","消费电子","AI硬件"]',
    'zh',
    0,
    0,
    '2027-01-02T12:19:00.000Z',
    '2027-01-02T12:19:00.000Z'
  ),
  (
    'trend_20270102_1200_us_ban_chinese_connected_cars_legislation',
    'official_trends',
    '美国签署立法禁止中国网联汽车进入本土市场，全球智能汽车软件供应链加速重构'
      || char(10) || char(10)
      || '据英国 BBC 报道，美国总统特朗普正式签署立法，禁止搭载中国相关软硬件体系的网联汽车进入美国市场。该法案以国家安全、车端通信与传感器数据风险以及本土汽车产业保护为由，对整车联网模组、车载操作系统与智能驾驶软件栈的来源国实施严格准入限制，引发全球汽车供应链震动。'
      || char(10) || char(10)
      || '深度观察：这纸禁令标志着全球汽车产业的贸易壁垒已经从传统的“整车关税与电池产地原籍规则”，全面升级为“软件定义汽车（SDV）时代的底层代码与通信栈脱钩”。现代智能网联汽车本质上是装有四个轮子的移动数据中心，集成了 5G V2X 通信模组、高精度视觉/激光雷达感知与持续 OTA 升级通道，其全球供应链原本高度交织。强制剥离特定来源的软硬件栈，不仅关乎中国车企的出海路线调整，更迫使跨国传统车企与 Tier-1 供应商不得不维护两套甚至多套相互隔离的区域化电子电气架构、车云合规平台与测试验证体系，显著推高全球研发冗余成本，并进一步加速全球汽车市场向欧洲、东南亚、拉美与北美等区域化标准板块分化。'
      || char(10) || char(10)
      || '讨论引导：在各国围绕智能网联汽车加强数据合规与软件供应链准入管制的背景下，你认为跨国车企未来会走向彻底的区域化“双轨研发”，还是通过第三方中立底层平台寻求破局？'
      || char(10) || char(10)
      || '#汽车产业 #新能源汽车 #供应链安全 #全球经济'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- BBC: https://www.bbc.co.uk/news/articles/cr622xg3x9z9o',
    'https://ichef.bbci.co.uk/ace/branded_news/1200/cpsprodpb/99bf/live/746fb2e0-04d1-11f2-955a-b9e0d271b841.jpg',
    '[{"url":"https://ichef.bbci.co.uk/ace/branded_news/1200/cpsprodpb/99bf/live/746fb2e0-04d1-11f2-955a-b9e0d271b841.jpg","alt":"美国签署立法禁止中国网联汽车进入美国市场 BBC 新闻报道配图"}]',
    '["汽车产业","新能源汽车","供应链安全","全球经济"]',
    'zh',
    0,
    0,
    '2027-01-02T12:20:00.000Z',
    '2027-01-02T12:20:00.000Z'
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
  'trend_20270102_1200_pewdiepie_ajax_uncensored_home_ai_model',
  'trend_20270102_1200_amd_rdna_5_gpu_192_compute_units_driver_leak',
  'trend_20270102_1200_ai_datacenter_voltage_solid_state_transformers',
  'trend_20270102_1200_blood_agent_first_programming_language',
  'trend_20270102_1200_rise_of_alternative_ai_accelerators_2027',
  'trend_20270102_1200_linux_mint_deepin_27_distro_release_flurry',
  'trend_20270102_1200_rune_oss_go_gpu_accelerated_ide_revenue_share',
  'trend_20270102_1200_leaderboardcoup_hijacks_skills_sh_malicious_agent_skills',
  'trend_20270102_1200_dbtrail_duckdb_parquet_postgresql_analytics',
  'trend_20270102_1200_paypal_chargehound_multi_agent_rebuild_one_week',
  'trend_20270102_1200_apple_japan_new_year_sale_2027_daruma_airtag',
  'trend_20270102_1200_shanghai_electric_25mw_offshore_wind_turbine',
  'trend_20270102_1200_transbernal_mercedes_eactros_600_electric_truck_savings',
  'trend_20270102_1200_wall_street_jpmorgan_ubs_citadel_2027_ai_outlook',
  'trend_20270102_1200_franklin_templeton_predicts_ai_identifies_satoshi_2027',
  'trend_20270102_1200_starknet_l1_100_year_quantum_ai_asset_security',
  'trend_20270102_1200_xbox_game_pass_20_titles_to_watch_2027',
  'trend_20270102_1200_gamesir_project_tarantula_2_swappable_controller',
  'trend_20270102_1200_consumer_knee_exoskeletons_wearable_robotics_2027',
  'trend_20270102_1200_us_ban_chinese_connected_cars_legislation'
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
    'tt_20270102_1200_pewdiepie_ajax_uncensored_home_ai_model',
    '2027-01-02:US:pewdiepie-ajax-uncensored-home-ai-model',
    'US',
    'pewdiepie-ajax-uncensored-home-ai-model',
    'pewdiepie ajax ai model',
    '端侧AI',
    '1000+',
    1000,
    97,
    '[{"title":"PewDiePie releases uncensored AI model Ajax he trained at home from Qwen3.5-9B","url":"https://www.tomshardware.com/tech-industry/artificial-intelligence/pewdiepie-releases-uncensored-ai-model-he-trained-at-home-free-to-run-on-your-own-pc-youtuber-says-openai-banned-him-at-least-a-dozen-more-times","source":"Tom''s Hardware","snippet":"PewDiePie 在家用电脑基于阿里 Qwen3.5-9B 微调发布免费无审查本地模型 Ajax，并称遭 OpenAI 封禁十余次。"}]',
    'Tom''s Hardware',
    'published',
    'trend_20270102_1200_pewdiepie_ajax_uncensored_home_ai_model',
    '2027-01-02T12:01:00.000Z',
    '2027-01-02T12:01:00.000Z',
    '2027-01-02T12:01:00.000Z'
  ),
  (
    'tt_20270102_1200_amd_rdna_5_gpu_192_compute_units_driver_leak',
    '2027-01-02:US:amd-rdna-5-gpu-192-compute-units-driver-leak',
    'US',
    'amd-rdna-5-gpu-192-compute-units-driver-leak',
    'amd rdna 5 192 compute units',
    '半导体',
    '1000+',
    1000,
    97,
    '[{"title":"AMD next-gen RDNA 5 GPUs could pack 3X the compute units of RX 9070 XT up to 192 CU","url":"https://www.tomshardware.com/pc-components/gpus/amds-next-gen-rdna-5-gpus-could-pack-3x-the-compute-units-of-the-flagship-rx-9070-xt-latest-adrenalin-driver-reportedly-leaves-room-for-up-to-192","source":"Tom''s Hardware","snippet":"AMD Adrenalin 26.12.1 驱动代码曝光下一代 RDNA 5 架构预留 12 组着色器引擎与最高 192 组计算单元空间。"}]',
    'Tom''s Hardware',
    'published',
    'trend_20270102_1200_amd_rdna_5_gpu_192_compute_units_driver_leak',
    '2027-01-02T12:02:00.000Z',
    '2027-01-02T12:02:00.000Z',
    '2027-01-02T12:02:00.000Z'
  ),
  (
    'tt_20270102_1200_ai_datacenter_voltage_solid_state_transformers',
    '2027-01-02:GB:ai-datacenter-voltage-solid-state-transformers',
    'GB',
    'ai-datacenter-voltage-solid-state-transformers',
    'ai datacenter solid state transformers',
    '能源电网',
    '1000+',
    1000,
    96,
    '[{"title":"As AI cranks up datacenter voltage, solid-state transformers take the strain","url":"https://www.theregister.com/on-prem/2027/01/02/as-ai-cranks-up-datacenter-voltage-solid-state-transformers-take-the-strain/5317741","source":"The Register","snippet":"兆瓦级 GPU 机柜倒逼数据中心配电架构升级，工程团队加速引入高压直流与固态变压器方案。"}]',
    'The Register',
    'published',
    'trend_20270102_1200_ai_datacenter_voltage_solid_state_transformers',
    '2027-01-02T12:03:00.000Z',
    '2027-01-02T12:03:00.000Z',
    '2027-01-02T12:03:00.000Z'
  ),
  (
    'tt_20270102_1200_blood_agent_first_programming_language',
    '2027-01-02:GB:blood-agent-first-programming-language',
    'GB',
    'blood-agent-first-programming-language',
    'blood agent-first programming language',
    'AI编程',
    '1000+',
    1000,
    96,
    '[{"title":"Meet Blood, an agent-first programming language coders actually enjoy","url":"https://www.theregister.com/devops/2027/01/01/meet-blood-an-agent-first-programming-language-coders-actually-enjoy/5318776","source":"The Register","snippet":"面向 AI 编程智能体设计的新兴语言 Blood 兼具强确定性与简洁语法人体工学，引发开发者关注。"}]',
    'The Register',
    'published',
    'trend_20270102_1200_blood_agent_first_programming_language',
    '2027-01-02T12:04:00.000Z',
    '2027-01-02T12:04:00.000Z',
    '2027-01-02T12:04:00.000Z'
  ),
  (
    'tt_20270102_1200_rise_of_alternative_ai_accelerators_2027',
    '2027-01-02:GB:rise-of-alternative-ai-accelerators-2027',
    'GB',
    'rise-of-alternative-ai-accelerators-2027',
    'alternative ai accelerators 2027',
    'AI芯片',
    '1000+',
    1000,
    96,
    '[{"title":"The rise of the alt AI accelerators","url":"https://www.theregister.com/hpc/2027/01/01/the-rise-of-the-alt-ai-accelerators/5313280","source":"The Register","snippet":"GPU 紧缺与成本压力加速云厂商与企业部署非英伟达推理及训练专用 AI 加速芯片。"}]',
    'The Register',
    'published',
    'trend_20270102_1200_rise_of_alternative_ai_accelerators_2027',
    '2027-01-02T12:05:00.000Z',
    '2027-01-02T12:05:00.000Z',
    '2027-01-02T12:05:00.000Z'
  ),
  (
    'tt_20270102_1200_linux_mint_deepin_27_distro_release_flurry',
    '2027-01-02:GB:linux-mint-deepin-27-distro-release-flurry',
    'GB',
    'linux-mint-deepin-27-distro-release-flurry',
    'linux mint deepin 27 release',
    'Linux',
    '1000+',
    1000,
    95,
    '[{"title":"Linux Mint and Deepin both turn 27 amid distro release flurry","url":"https://www.theregister.com/os-platforms/2027/01/01/linux-mint-and-deepin-both-turn-27-amid-distro-release-flurry/5318731","source":"The Register","snippet":"Linux Mint 与 Deepin 同步迈入 27 版本，EndeavourOS、Kali Linux、Salix 与 Zorin OS 亦迎来岁末集中更新。"}]',
    'The Register',
    'published',
    'trend_20270102_1200_linux_mint_deepin_27_distro_release_flurry',
    '2027-01-02T12:06:00.000Z',
    '2027-01-02T12:06:00.000Z',
    '2027-01-02T12:06:00.000Z'
  ),
  (
    'tt_20270102_1200_rune_oss_go_gpu_accelerated_ide_revenue_share',
    '2027-01-02:US:rune-oss-go-gpu-accelerated-ide-revenue-share',
    'US',
    'rune-oss-go-gpu-accelerated-ide-revenue-share',
    'rune go gpu accelerated ide',
    '开源生态',
    '1000+',
    1000,
    95,
    '[{"title":"Unstable Build releases Rune, an open-source Go GPU-accelerated IDE with contributor revenue sharing","url":"https://www.infoq.com/news/2027/01/rune-ide/","source":"InfoQ","snippet":"Unstable Build 基于 GPLv3 开源发布 Go 语言原生 GPU 加速字符网格 IDE Rune，并推出贡献者收益分成计划。"}]',
    'InfoQ',
    'published',
    'trend_20270102_1200_rune_oss_go_gpu_accelerated_ide_revenue_share',
    '2027-01-02T12:07:00.000Z',
    '2027-01-02T12:07:00.000Z',
    '2027-01-02T12:07:00.000Z'
  ),
  (
    'tt_20270102_1200_leaderboardcoup_hijacks_skills_sh_malicious_agent_skills',
    '2027-01-02:US:leaderboardcoup-hijacks-skills-sh-malicious-agent-skills',
    'US',
    'leaderboardcoup-hijacks-skills-sh-malicious-agent-skills',
    'leaderboardcoup malicious agent skills',
    'AI安全',
    '1000+',
    1000,
    98,
    '[{"title":"JFrog uncovers LeaderboardCoup campaign hijacking skills.sh with ~10,000 malicious AI Agent skills","url":"https://www.infoq.com/news/2027/01/malicious-skills-infostealer/","source":"InfoQ","snippet":"JFrog 揭露 LeaderboardCoup 供应链投毒行动，约万个伪装恶意 AI Agent 技能劫持 skills.sh 榜单实施窃密。"}]',
    'InfoQ',
    'published',
    'trend_20270102_1200_leaderboardcoup_hijacks_skills_sh_malicious_agent_skills',
    '2027-01-02T12:08:00.000Z',
    '2027-01-02T12:08:00.000Z',
    '2027-01-02T12:08:00.000Z'
  ),
  (
    'tt_20270102_1200_dbtrail_duckdb_parquet_postgresql_analytics',
    '2027-01-02:US:dbtrail-duckdb-parquet-postgresql-analytics',
    'US',
    'dbtrail-duckdb-parquet-postgresql-analytics',
    'dbtrail duckdb parquet postgresql',
    '软件工程',
    '1000+',
    1000,
    96,
    '[{"title":"DBTrail adds PostgreSQL support using logical replication, DuckDB, and Parquet for analytics","url":"https://www.infoq.com/news/2026/12/dbtrail-postgresql-analytics/","source":"InfoQ","snippet":"DBTrail 结合 PostgreSQL 逻辑复制、DuckDB 与 Parquet 维护近实时分析副本，避免干扰线上 OLTP 负载。"}]',
    'InfoQ',
    'published',
    'trend_20270102_1200_dbtrail_duckdb_parquet_postgresql_analytics',
    '2027-01-02T12:09:00.000Z',
    '2027-01-02T12:09:00.000Z',
    '2027-01-02T12:09:00.000Z'
  ),
  (
    'tt_20270102_1200_paypal_chargehound_multi_agent_rebuild_one_week',
    '2027-01-02:US:paypal-chargehound-multi-agent-rebuild-one-week',
    'US',
    'paypal-chargehound-multi-agent-rebuild-one-week',
    'paypal multi-agent chargehound rebuild',
    'AIAgent',
    '1000+',
    1000,
    97,
    '[{"title":"PayPal used a coordinated multi-agent workflow to rebuild Chargehound front end in one week","url":"https://www.infoq.com/news/2026/12/paypal-multi-agent-workflow/","source":"InfoQ","snippet":"PayPal 借助协同多智能体工作流在一周内完成 Chargehound 拒付产品前端重构，将原估 18 个月工期大幅压缩。"}]',
    'InfoQ',
    'published',
    'trend_20270102_1200_paypal_chargehound_multi_agent_rebuild_one_week',
    '2027-01-02T12:10:00.000Z',
    '2027-01-02T12:10:00.000Z',
    '2027-01-02T12:10:00.000Z'
  ),
  (
    'tt_20270102_1200_apple_japan_new_year_sale_2027_daruma_airtag',
    '2027-01-02:JP:apple-japan-new-year-sale-2027-daruma-airtag',
    'JP',
    'apple-japan-new-year-sale-2027-daruma-airtag',
    'apple japan new year sale 2027',
    '苹果',
    '1000+',
    1000,
    94,
    '[{"title":"Apple kicks off 2027 New Year sale in Japan with gift cards up to 48,000 yen and Daruma AirTag","url":"https://9to5mac.com/2027/01/01/apple-new-year-sale-japan-2027/","source":"9to5Mac","snippet":"苹果日本 2027 新年促销开启，最高返 4.8 万日元礼品卡并随指定 iPhone 限量赠送达摩特别版 AirTag。"}]',
    '9to5Mac',
    'published',
    'trend_20270102_1200_apple_japan_new_year_sale_2027_daruma_airtag',
    '2027-01-02T12:11:00.000Z',
    '2027-01-02T12:11:00.000Z',
    '2027-01-02T12:11:00.000Z'
  ),
  (
    'tt_20270102_1200_shanghai_electric_25mw_offshore_wind_turbine',
    '2027-01-02:US:shanghai-electric-25mw-offshore-wind-turbine',
    'US',
    'shanghai-electric-25mw-offshore-wind-turbine',
    'shanghai electric 25mw wind turbine',
    '绿色能源',
    '1000+',
    1000,
    95,
    '[{"title":"China Shanghai Electric rolls out a massive 25 MW offshore wind turbine with integrated storage","url":"https://electrek.co/2026/12/30/china-just-rolled-out-a-massive-25-mw-offshore-wind-turbine/","source":"Electrek","snippet":"上海电气推出 25 MW 超大型海上风电机组，支持集成配套储能系统以提升深远海绿电并网可控性。"}]',
    'Electrek',
    'published',
    'trend_20270102_1200_shanghai_electric_25mw_offshore_wind_turbine',
    '2027-01-02T12:12:00.000Z',
    '2027-01-02T12:12:00.000Z',
    '2027-01-02T12:12:00.000Z'
  ),
  (
    'tt_20270102_1200_transbernal_mercedes_eactros_600_electric_truck_savings',
    '2027-01-02:US:transbernal-mercedes-eactros-600-electric-truck-savings',
    'US',
    'transbernal-mercedes-eactros-600-electric-truck-savings',
    'mercedes eactros 600 fleet savings',
    '新能源汽车',
    '1000+',
    1000,
    95,
    '[{"title":"Transbernal electric truck fleet saves $35 per 100 miles across 850,000 km with Mercedes eActros 600","url":"https://electrek.co/2026/12/31/money-talks-this-electric-truck-fleet-is-saving-35-for-every-100-miles-driven/","source":"Electrek","snippet":"西班牙物流商 Transbernal 旗下 7 辆奔驰 eActros 600 电动重卡累计行驶 85 万公里，每百英里较柴油车省 35 美元。"}]',
    'Electrek',
    'published',
    'trend_20270102_1200_transbernal_mercedes_eactros_600_electric_truck_savings',
    '2027-01-02T12:13:00.000Z',
    '2027-01-02T12:13:00.000Z',
    '2027-01-02T12:13:00.000Z'
  ),
  (
    'tt_20270102_1200_wall_street_jpmorgan_ubs_citadel_2027_ai_outlook',
    '2027-01-02:JP:wall-street-jpmorgan-ubs-citadel-2027-ai-outlook',
    'JP',
    'wall-street-jpmorgan-ubs-citadel-2027-ai-outlook',
    '2027 ai outlook jpmorgan ubs citadel',
    '科技股',
    '1000+',
    1000,
    96,
    '[{"title":"2027 Outlook: JPMorgan, UBS, and Citadel Securities diverge on AI capex and macro rates","url":"https://coinpost.jp/?p=753223","source":"CoinPost","snippet":"摩根大通、瑞银与城堡证券就 2027 年 AI 基建需求、资本开支回报风险及宏观利率轨迹给出分化研判。"}]',
    'CoinPost',
    'published',
    'trend_20270102_1200_wall_street_jpmorgan_ubs_citadel_2027_ai_outlook',
    '2027-01-02T12:14:00.000Z',
    '2027-01-02T12:14:00.000Z',
    '2027-01-02T12:14:00.000Z'
  ),
  (
    'tt_20270102_1200_franklin_templeton_predicts_ai_identifies_satoshi_2027',
    '2027-01-02:JP:franklin-templeton-predicts-ai-identifies-satoshi-2027',
    'JP',
    'franklin-templeton-predicts-ai-identifies-satoshi-2027',
    'franklin templeton ai satoshi 2027',
    '比特币',
    '1000+',
    1000,
    96,
    '[{"title":"Franklin Templeton predicts AI could identify Bitcoin creator Satoshi Nakamoto in 2027","url":"https://coinpost.jp/?p=754098","source":"CoinPost","snippet":"富兰克林邓普顿预测 AI 或在 2027 年识别比特币创始人中本聪身份，并判断市场短期波动后有望随悬念落地修复。"}]',
    'CoinPost',
    'published',
    'trend_20270102_1200_franklin_templeton_predicts_ai_identifies_satoshi_2027',
    '2027-01-02T12:15:00.000Z',
    '2027-01-02T12:15:00.000Z',
    '2027-01-02T12:15:00.000Z'
  ),
  (
    'tt_20270102_1200_starknet_l1_100_year_quantum_ai_asset_security',
    '2027-01-02:JP:starknet-l1-100-year-quantum-ai-asset-security',
    'JP',
    'starknet-l1-100-year-quantum-ai-asset-security',
    'starknet l1 quantum ai security',
    '后量子密码',
    '1000+',
    1000,
    96,
    '[{"title":"StarkWare CEO outlines four security principles for Starknet L1 100-year quantum and AI defense","url":"https://coinpost.jp/?p=754083","source":"CoinPost","snippet":"StarkWare CEO 详解面向 Starknet L1 的四大安全原则，旨在未来百年内抵御量子计算与高阶 AI 攻击威胁。"}]',
    'CoinPost',
    'published',
    'trend_20270102_1200_starknet_l1_100_year_quantum_ai_asset_security',
    '2027-01-02T12:16:00.000Z',
    '2027-01-02T12:16:00.000Z',
    '2027-01-02T12:16:00.000Z'
  ),
  (
    'tt_20270102_1200_xbox_game_pass_20_titles_to_watch_2027',
    '2027-01-02:US:xbox-game-pass-20-titles-to-watch-2027',
    'US',
    'xbox-game-pass-20-titles-to-watch-2027',
    'xbox games',
    'Xbox',
    '2000+',
    2000,
    94,
    '[{"title":"20 Xbox Game Pass titles to get excited about in 2027","url":"https://www.purexbox.com/features/20-xbox-game-pass-titles-to-get-excited-about-in-2027","source":"Pure Xbox","snippet":"Pure Xbox 盘点 2027 年 20 款重点 Xbox Game Pass 新作，解析密集首发阵容对游戏订阅留存率的拉动效应。"}]',
    'Pure Xbox',
    'published',
    'trend_20270102_1200_xbox_game_pass_20_titles_to_watch_2027',
    '2027-01-02T12:17:00.000Z',
    '2027-01-02T12:17:00.000Z',
    '2027-01-02T12:17:00.000Z'
  ),
  (
    'tt_20270102_1200_gamesir_project_tarantula_2_swappable_controller',
    '2027-01-02:US:gamesir-project-tarantula-2-swappable-controller',
    'US',
    'gamesir-project-tarantula-2-swappable-controller',
    'gamesir project tarantula 2',
    '消费数码',
    '1000+',
    1000,
    94,
    '[{"title":"GameSir reveals Project Tarantula 2 modular controller swapping Xbox and PlayStation layouts","url":"https://www.purexbox.com/news/2026/12/gamesir-reveals-project-tarantula-2-a-controller-than-can-swap-between-xbox-and-playstation-layouts","source":"Pure Xbox","snippet":"盖世小鸡公布 Project Tarantula 2 模块化手柄，支持切换 Xbox 与 PlayStation 布局并配备动态显示 ABXY 按键。"}]',
    'Pure Xbox',
    'published',
    'trend_20270102_1200_gamesir_project_tarantula_2_swappable_controller',
    '2027-01-02T12:18:00.000Z',
    '2027-01-02T12:18:00.000Z',
    '2027-01-02T12:18:00.000Z'
  ),
  (
    'tt_20270102_1200_consumer_knee_exoskeletons_wearable_robotics_2027',
    '2027-01-02:US:consumer-knee-exoskeletons-wearable-robotics-2027',
    'US',
    'consumer-knee-exoskeletons-wearable-robotics-2027',
    'consumer knee exoskeletons 2027',
    '机器人',
    '1000+',
    1000,
    95,
    '[{"title":"Exoskeletons are coming for your knees","url":"https://www.wired.com/story/exoskeletons-are-coming-for-your-knees/","source":"WIRED","snippet":"消费级外骨骼正从髋部助力原型转向膝关节日常穿戴装备，辅助普通人完成起身、深蹲与滑雪等高负荷动作。"}]',
    'WIRED',
    'published',
    'trend_20270102_1200_consumer_knee_exoskeletons_wearable_robotics_2027',
    '2027-01-02T12:19:00.000Z',
    '2027-01-02T12:19:00.000Z',
    '2027-01-02T12:19:00.000Z'
  ),
  (
    'tt_20270102_1200_us_ban_chinese_connected_cars_legislation',
    '2027-01-02:GB:us-ban-chinese-connected-cars-legislation',
    'GB',
    'us-ban-chinese-connected-cars-legislation',
    'us ban chinese connected cars',
    '汽车产业',
    '2000+',
    2000,
    96,
    '[{"title":"Trump signs legislation banning Chinese connected cars from the US market","url":"https://www.bbc.co.uk/news/articles/cr622xg3x9z9o","source":"BBC","snippet":"特朗普签署立法禁止中国网联汽车进入美国市场，引发全球智能汽车软件供应链与区域化标准深度调整。"}]',
    'BBC',
    'published',
    'trend_20270102_1200_us_ban_chinese_connected_cars_legislation',
    '2027-01-02T12:20:00.000Z',
    '2027-01-02T12:20:00.000Z',
    '2027-01-02T12:20:00.000Z'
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
