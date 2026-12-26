-- Idempotent seed migration for 2026-12-26 18:00 UTC batch of 20 AI-polished Chinese trend posts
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
    'trend_20261226_1800_databricks_software_factory_ai_agents',
    'official_trends',
    'Databricks 披露内部「软件工厂」架构：多智能体协同看板与模型路由省下 30% 成本'
      || char(10) || char(10)
      || '据 InfoQ 报道，Databricks 工程团队在 QCon AI NY 2026 大会上分享了将 AI 编程智能体规模化落地为「软件工厂」的一线实践。该架构由主控智能体通过共享工单看板协调分角色编码智能体并行协作，并结合任务复杂度动态执行智能模型路由，在保障交付质量的前提下实现约 30% 的平均推理成本节约。'
      || char(10) || char(10)
      || '深度观察：过去一年许多团队尝试引入 Coding Agent 时，往往停留在单兵对话式补全阶段，一旦面对跨模块重构或长链路排错，上下文膨胀与昂贵旗舰模型的无差别调用很快就会让账单失控。Databricks 的核心启发在于把人类研发组织的工程协作范式平移给了智能体系统——用结构化工单看板替代松散的聊天记录作为共享状态总线，让高阶模型专攻架构拆解与验收、轻量模型承接模板化编码与单测补全，标志着企业级 AI 研发正从「工具辅助」迈向可度量的「流水线编排」。'
      || char(10) || char(10)
      || '讨论引导：在你们团队引入 AI 编程智能体的过程中，目前更偏向工程师单点使用单个 Agent，还是已经开始尝试按角色拆分多智能体流水线与大小模型路由降本？'
      || char(10) || char(10)
      || '#AIAgent #AI编程 #软件工程 #基础设施'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- InfoQ: https://www.infoq.com/news/2026/12/databricks-software-factory',
    'https://res.infoq.com/news/2026/12/databricks-software-factory/en/headerimage/header-1797977264978.jpeg',
    '[{"url":"https://res.infoq.com/news/2026/12/databricks-software-factory/en/headerimage/header-1797977264978.jpeg","alt":"Databricks 工程团队在 QCon AI NY 2026 分享多智能体软件工厂架构配图"}]',
    '["AIAgent","AI编程","软件工程","基础设施"]',
    'zh',
    0,
    0,
    '2026-12-26T18:01:00.000Z',
    '2026-12-26T18:01:00.000Z'
  ),
  (
    'trend_20261226_1800_anthropic_claude_code_playbook_harness',
    'official_trends',
    'Anthropic 更新 Claude Code 实践指南：重心从提示词调优全面转向自动化 Harness 控制'
      || char(10) || char(10)
      || '据 InfoQ 报道，Anthropic 发布新版 Claude Code 最佳实践指南，明确将 AI 编程的工程重心从反复打磨手工提示词，转向自动化环境配置、细粒度权限分类器与闭环自动验证（Harness）。新指南默认推荐启用 Auto 模式，通过策略分类器在执行前实时拦截高危终端命令与越权操作。'
      || char(10) || char(10)
      || '深度观察：这标志着 AI 编程方法论的一次关键范式转移。当底层模型的指令遵循与代码推理能力趋于成熟后，决定 Agent 交付上限的不再是玄学般的「提示词咒语」，而是围绕模型构建的确定性工程护栏——包括清晰的仓库规范文件、快速反馈的类型检查与单测钩子，以及自动分辨「安全读操作」与「高危破坏性命令」的权限沙箱。把不确定性锁在可验证的自动化 Harness 里，才能让开发者真正放手把重复编码任务交给智能体托管。'
      || char(10) || char(10)
      || '讨论引导：平时使用 Claude Code 或其他终端编程智能体时，你花在写提示词上的时间更多，还是花在搭好测试、Lint 和权限白名单这类工程护栏上的时间更多？'
      || char(10) || char(10)
      || '#Claude #Anthropic #AI编程 #软件工程'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- InfoQ: https://www.infoq.com/news/2026/12/claude-code-playbook',
    'https://res.infoq.com/news/2026/12/claude-code-playbook/en/headerimage/generatedHeaderImage-1798026589820.jpg',
    '[{"url":"https://res.infoq.com/news/2026/12/claude-code-playbook/en/headerimage/generatedHeaderImage-1798026589820.jpg","alt":"Anthropic 更新 Claude Code 最佳实践转向自动化 Harness 与权限控制配图"}]',
    '["Claude","Anthropic","AI编程","软件工程"]',
    'zh',
    0,
    0,
    '2026-12-26T18:02:00.000Z',
    '2026-12-26T18:02:00.000Z'
  ),
  (
    'trend_20261226_1800_expo_exact_rust_agent_native_framework',
    'official_trends',
    'Expo 团队推出 AI 原生跨平台框架 Exact：基于 Rust 一套代码编译五端原生应用'
      || char(10) || char(10)
      || '据 InfoQ 报道，知名 React Native 生态框架 Expo 背后的核心团队正式发布主打「Agent Native」理念的 Rust 跨平台语言与框架 Exact。该项目面向 AI 智能体与人类开发者协同编写而设计，支持使用一套源码直接编译生成 iOS、Android、Linux、Web 以及 macOS 多端原生应用。'
      || char(10) || char(10)
      || '深度观察：传统跨平台框架大多围绕人类手写代码的语法糖与动态灵活性展开设计，但在 AI 编程时代，隐式约定过多、运行时才暴露错误的动态生态反而容易让 Coding Agent 频频踩坑。Exact 选择以 Rust 为底座并强调「Agent Native」，本质上是利用强静态类型系统、统一编译器诊断与极简抽象边界，为 AI 智能体提供高信噪比的编译期即时反馈——只要编译通过，跨五端的基础一致性就能得到系统级兜底。'
      || char(10) || char(10)
      || '讨论引导：当编程语言与跨端框架开始把「AI 智能体是否容易写对」作为一等设计目标时，你看好 Rust 强类型跨端新秀 Exact 挑战 Flutter 与 React Native 吗？'
      || char(10) || char(10)
      || '#开源生态 #软件工程 #AI编程 #AIAgent'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- InfoQ: https://www.infoq.com/news/2026/12/exact-cross-platform-apps',
    'https://res.infoq.com/news/2026/12/exact-cross-platform-apps/en/headerimage/google-gemma-scope-2-1798058309810.jpeg',
    '[{"url":"https://res.infoq.com/news/2026/12/exact-cross-platform-apps/en/headerimage/google-gemma-scope-2-1798058309810.jpeg","alt":"Expo 团队发布基于 Rust 的 AI 原生跨平台框架 Exact 支持五端编译配图"}]',
    '["开源生态","软件工程","AI编程","AIAgent"]',
    'zh',
    0,
    0,
    '2026-12-26T18:03:00.000Z',
    '2026-12-26T18:03:00.000Z'
  ),
  (
    'trend_20261226_1800_neutrino_2_compressed_26b_reasoning_model',
    'official_trends',
    '264 亿参数推理模型压进 4.8GB：无风扇 MacBook Air 跑出 102 tok/s，但现死循环隐患'
      || char(10) || char(10)
      || '据 Tom''s Hardware 报道，AI 初创公司 Fermion Research 推出极限压缩推理模型 Neutrino-2，将原本 26.4B 参数规模的模型权重压缩至仅 4.8GB，使其在 16GB 内存无风扇 MacBook Air 和 8GB 显存消费级 NVIDIA 显卡上也能跑出最高 102 tokens/s 的生成速度。不过早期测试者反馈，该模型在部分推理场景中会出现陷入死循环输出的稳定性问题。'
      || char(10) || char(10)
      || '深度观察：Neutrino-2 直观展现了端侧大模型在「极致吞吐」与「推理稳定性」之间的物理权衡。通过超低比特量化或激进剪枝，将 26B 级别模型塞进消费级笔记本内存带宽甜点区，确实能带来令人惊艳的出字速度；但推理模型高度依赖多步思维链（CoT）中的微妙数值精度，过度压缩很容易破坏注意力分布与终止符概率，导致模型在边界问题上反复打转。端侧部署的下一道坎，不是单纯把体积压得更小，而是建立量化感知训练与轻量化采样护栏。'
      || char(10) || char(10)
      || '讨论引导：在本地轻薄本或 8GB 显卡上运行开源大模型时，你会优先追求 100 tok/s 的极速响应，还是宁愿慢一点也要选量化损失更小、逻辑更稳的版本？'
      || char(10) || char(10)
      || '#端侧AI #AI算力 #人工智能 #硬科技'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Tom''s Hardware: https://www.tomshardware.com/tech-industry/artificial-intelligence/ai-startup-crams-26-4b-reasoning-model-into-4-8gb-file-for-fanless-macbook-air-and-8gb-nvidia-gpus-neutrino-2-hits-102-tokens-per-second-but-early-testers-report-endless-loops',
    'https://cdn.mos.cms.futurecdn.net/W56GEgM7rNEJuGFghffLiX-2560-80.jpg',
    '[{"url":"https://cdn.mos.cms.futurecdn.net/W56GEgM7rNEJuGFghffLiX-2560-80.jpg","alt":"264 亿参数推理模型 Neutrino-2 压缩至 4.8GB 在轻薄本高速运行配图"}]',
    '["端侧AI","AI算力","人工智能","硬科技"]',
    'zh',
    0,
    0,
    '2026-12-26T18:04:00.000Z',
    '2026-12-26T18:04:00.000Z'
  ),
  (
    'trend_20261226_1800_google_gemini_gems_become_free_skills',
    'official_trends',
    'Google Gemini Gems 升级为 Skills 并全面免费开放，降低普通用户沉淀 AI 工作流门槛'
      || char(10) || char(10)
      || '据 Wired 报道，Google 宣布将 Gemini 旗下的自定义助手功能 Gems 正式升级演进为全新的 Skills 体系，并打破此前的付费订阅门槛，向全体免费用户开放使用。升级后的 Skills 更强调能力模块化、可复用与跨任务组合，让普通用户无需编写代码即可封装专属自动化工作流。'
      || char(10) || char(10)
      || '深度观察：从早期的「预设系统提示词角色（Gems/GPTs）」演进到如今行业趋同的「可组合技能包（Skills）」，消费级 AI 产品的交互抽象正在悄然完成一次升级。过去自定义机器人大多沦为一次性玩具，核心原因在于单一角色很难跨文档、日历、邮件与检索链路协同；而 Skills 将指令、参考资料与工具调用打包成可随时挂载的积木单元，再叠加 Google 对免费用户的全量放开，意在借海量 C 端高频使用场景快速筑牢 Gemini 生态黏性。'
      || char(10) || char(10)
      || '讨论引导：你平时有把重复提问整理成自定义 Gem、GPT 或 Skill 模板的习惯吗？全面免费开放后，你会最先把自己日常哪一项高频工作封装成 Skill？'
      || char(10) || char(10)
      || '#Google #AI应用 #AIAgent #产品设计'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Wired: https://www.wired.com/story/google-gemini-ai-gems-are-becoming-skills-and-theyre-free-for-everyone-to-use',
    'https://media.wired.com/photos/6b21cb93aba24828fc30b415/191:100/w_1280,c_limit/GettyImages-2248947426.jpg',
    '[{"url":"https://media.wired.com/photos/6b21cb93aba24828fc30b415/191:100/w_1280,c_limit/GettyImages-2248947426.jpg","alt":"Google Gemini 将自定义助手 Gems 升级为 Skills 并向全体免费用户开放配图"}]',
    '["Google","AI应用","AIAgent","产品设计"]',
    'zh',
    0,
    0,
    '2026-12-26T18:05:00.000Z',
    '2026-12-26T18:05:00.000Z'
  ),
  (
    'trend_20261226_1800_openai_anthropic_meta_ai_voice_tools',
    'official_trends',
    '实时语音交互成 AI 新战场：OpenAI、Anthropic 与 Meta 密集加码下一代语音入口'
      || char(10) || char(10)
      || '据 CNBC 报道，OpenAI、Anthropic 与 Meta 近期密集扩充低延迟实时语音模型与企业级语音工具矩阵，试图借助更自然、支持随时打断与情绪感知的端到端语音交互，打开消费级订阅与企业客服、销售外呼及办公协作的新一轮商业化增长空间。'
      || char(10) || char(10)
      || '深度观察：纯文本聊天框虽然统治了大模型爆发的前三年，但它天然局限于盯着屏幕打字的桌面和手机场景，难以渗透通勤、驾驶、居家与一线服务等「解放双手」的高频增量时间。端到端原生语音模型把延迟压进 300 毫秒以内后，人机交互第一次具备了接近真人的对话节奏；而在 B 端市场，联络中心与电话客服本身就有明确的人力替代 ROI 账本，这也解释了为何三大巨头几乎同步把实时语音列为 2027 年商业化突围的核心抓手。'
      || char(10) || char(10)
      || '讨论引导：在日常使用 AI 助手时，你更习惯敲字交流，还是已经开始在通勤、散步或做家务时直接开实时语音和 AI 聊天？你对 AI 语音最在意的体验指标是什么？'
      || char(10) || char(10)
      || '#OpenAI #Anthropic #Meta #AI应用'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- CNBC: https://www.cnbc.com/2026/12/23/openai-anthropic-meta-expand-ai-voice-tools.html',
    'https://image.cnbcfm.com/api/v1/image/108576477-1797974454500-gettyimages-2308901660-XGETI_TC_128723.jpeg?v=1797974494&w=1920&h=1080',
    '[{"url":"https://image.cnbcfm.com/api/v1/image/108576477-1797974454500-gettyimages-2308901660-XGETI_TC_128723.jpeg?v=1797974494&w=1920&h=1080","alt":"OpenAI Anthropic 与 Meta 加速布局低延迟实时 AI 语音交互工具配图"}]',
    '["OpenAI","Anthropic","Meta","AI应用"]',
    'zh',
    0,
    0,
    '2026-12-26T18:06:00.000Z',
    '2026-12-26T18:06:00.000Z'
  ),
  (
    'trend_20261226_1800_nvidia_linux_maintainer_rejects_open_iov',
    'official_trends',
    '英伟达 Linux 维护者拒绝免费 GeForce GPU 共享驱动合入，引发社区利益冲突争议'
      || char(10) || char(10)
      || '据 Tom''s Hardware 报道，英伟达工程师兼 Linux 内核 Nova 驱动维护者 Alexandre Courbot 拒绝了开源项目 Open-IOV 提交的消费级 GeForce 显卡虚拟化共享内核补丁，认为此类策略逻辑应留在用户态，并批评对方邮件充斥「毫无意义的 LLM 废话」。随后 Open-IOV 开发者公开质疑此举存在保护企业级 vGPU 商业营收的利益冲突，双方在邮件列表爆发激烈交锋。'
      || char(10) || char(10)
      || '深度观察：这场风波把开源内核治理中两股深层张力摆上了台面。一方面，从 Linux 内核维护纪律来看，拒绝缺乏清晰上游架构论证、疑似由大模型批量润色生成的冗长补丁邮件，确实是许多资深维护者对抗「AI 垃圾 PR 洪流」的真实痛点；但另一方面，英伟达长期通过驱动与硬件锁将 SR-IOV / vGPU 切分能力限定在昂贵的数据中心显卡上，当厂商雇员担任关键子系统维护者时，即便技术拒绝理由站得住脚，也难免触发开源社区对商业护城河与中立性的高度敏感。'
      || char(10) || char(10)
      || '讨论引导：在这起 Linux 内核补丁争议中，你更站在维护者「严守内核边界与抵制低质 LLM 邮件」的立场，还是认为硬件厂商雇员主导开源驱动维护天然存在利益冲突？'
      || char(10) || char(10)
      || '#英伟达 #Linux #开源生态 #AI算力'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Tom''s Hardware: https://www.tomshardware.com/pc-components/gpu-drivers/nvidia-engineer-rejects-free-geforce-gpu-sharing-driver-for-the-linux-kernel-calls-its-developers-email-nonsensical-llm-word-salad-open-iov-dev-alleges-conflict-of-interest-is-told-to-stop-harassing-this-project',
    'https://cdn.mos.cms.futurecdn.net/tGCdojtNuwPvq8mpFLx6rG-2560-80.jpg',
    '[{"url":"https://cdn.mos.cms.futurecdn.net/tGCdojtNuwPvq8mpFLx6rG-2560-80.jpg","alt":"英伟达 Linux 内核维护者拒绝 Open-IOV 免费 GeForce GPU 共享驱动引发社区争议配图"}]',
    '["英伟达","Linux","开源生态","AI算力"]',
    'zh',
    0,
    0,
    '2026-12-26T18:07:00.000Z',
    '2026-12-26T18:07:00.000Z'
  ),
  (
    'trend_20261226_1800_malum_pectin_macos27_native_raspberry_pi5',
    'official_trends',
    '硬核开源逆向突破：Malum 与 Pectin 实现单条命令在树莓派 5 原生运行 macOS 27'
      || char(10) || char(10)
      || '据 Tom''s Hardware 报道，开源工具组合 Project Malum 与 Pectin 近日在极客社区走红。该项目借助底层的 kernelcache 转译层与自研 Metal 图形驱动，无需借助传统虚拟机仿真，仅需一条命令即可在 Raspberry Pi 5、CM5 及 Pi 500+ 等 ARM 开发板上直接原生启动并运行 macOS 27.2.1。'
      || char(10) || char(10)
      || '深度观察：自苹果全面转向自研 Apple Silicon 芯片后，传统 x86「黑苹果（Hackintosh）」生态几乎走向终结，因为苹果把启动链、安全飞地与定制外设深度绑定在了自家 SoC 上。Project Malum 与 Pectin 的技术含金量，在于通过逆向重构内核缓存接口与图形管线，在百元级通用 ARM 单板机上打通了原生执行链路——尽管受限于授权协议与驱动完整度它注定属于极客实验项目，却再次印证了开源社区拆解封闭软硬件黑盒的惊人创造力。'
      || char(10) || char(10)
      || '讨论引导：看到树莓派 5 都能一条命令原生点亮 macOS 27，你当年折腾过「黑苹果」或给树莓派刷过哪些意想不到的操作系统？'
      || char(10) || char(10)
      || '#开源生态 #苹果 #硬科技 #消费数码'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Tom''s Hardware: https://www.tomshardware.com/raspberry-pi/macos-27-runs-natively-on-a-raspberry-pi-5-with-a-single-command-open-source-project-malum-and-pectin-tools-use-custom-metal-drivers-and-kernelcache-translation-no-emulation-required',
    'https://cdn.mos.cms.futurecdn.net/FStqSpBaECihHvHVYQqdaW-2560-80.jpg',
    '[{"url":"https://cdn.mos.cms.futurecdn.net/FStqSpBaECihHvHVYQqdaW-2560-80.jpg","alt":"开源项目 Malum 与 Pectin 实现单条命令在树莓派 5 原生运行 macOS 27 配图"}]',
    '["开源生态","苹果","硬科技","消费数码"]',
    'zh',
    0,
    0,
    '2026-12-26T18:08:00.000Z',
    '2026-12-26T18:08:00.000Z'
  ),
  (
    'trend_20261226_1800_superheat_rtx4090_ai_water_heater_i2c',
    'official_trends',
    '算力废热拿来烧洗澡水：Superheat 推出双 RTX 4090 热水器 I2C，出租算力月赚最高 600 美元'
      || char(10) || char(10)
      || '据 TechNews 科技新报报道，美国初创公司 Superheat 计划在 CES 2027 展出名为 I2C 的 AI 推理服务器热水器原型机。该设备内部集成两张 RTX 4090 显卡，将运行分布式 AI 推理任务时产生的高温废热直接导入家庭热水循环系统，用户出租闲置算力最高每月可获得约 600 美元收益。'
      || char(10) || char(10)
      || '深度观察：把高功耗算力节点变成家用供暖或热水热源，在热力学上确实是一笔极具想象力的「一电两用」账——数据中心花大价钱建液冷塔排掉的热量，恰恰是普通家庭每天花电费买单的热水需求。不过从商业闭环来看，这类分布式算力家电面临三道现实考题：家庭宽带上传延迟与算力调度利用率能否长期撑起 600 美元月收益、水电热耦合结构的长期漏液与运维成本，以及硬件折旧与高电价地区的净收益平衡。'
      || char(10) || char(10)
      || '讨论引导：如果真有一台自带双 RTX 4090、既能免费给家里烧热水又能靠出租算力回血的「AI 热水器」，你会愿意装在自己家里吗？最担心它的噪音、电费还是售后？'
      || char(10) || char(10)
      || '#AI算力 #AI硬件 #绿色能源 #气候科技'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- TechNews: https://technews.tw/2026/12/26/superheat-ai-inference-water-heater-i2c',
    'https://img.technews.tw/wp-content/uploads/2026/12/16134706/superheat-ai-server.jpg',
    '[{"url":"https://img.technews.tw/wp-content/uploads/2026/12/16134706/superheat-ai-server.jpg","alt":"Superheat 推出内置双 RTX 4090 利用算力废热烧水的 AI 推理热水器 I2C 配图"}]',
    '["AI算力","AI硬件","绿色能源","气候科技"]',
    'zh',
    0,
    0,
    '2026-12-26T18:09:00.000Z',
    '2026-12-26T18:09:00.000Z'
  ),
  (
    'trend_20261226_1800_coinbase_deposit_bug_85m_stolen',
    'official_trends',
    'Coinbase 证实存款处理系统存在严重代码漏洞，黑客趁隙盗走约 8,500 万美元自有资金'
      || char(10) || char(10)
      || '据 TechNews 科技新报报道，美国最大加密货币交易所 Coinbase 正式证实其内部存款处理系统存在一处严重程序漏洞，遭攻击者精准利用并搬空约 8,500 万美元平台自有资金。事件曝光后迅速引发金融科技与安全圈对交易平台核心账务链路防护能力的广泛审视。'
      || char(10) || char(10)
      || '深度观察：与传统依赖钓鱼社工或私钥泄露的加密失窃案不同，存款入账与余额记账逻辑漏洞属于典型的「业务逻辑状态机缺陷」——攻击者往往只需构造并发重放、边界精度或异步回调竞态条件，就能在无需攻破底层加密算法的情况下凭空套现巨额资产。对于资金秒级不可逆流转的加密金融基础设施而言，核心清结算链路必须同时落齐形式化不变量校验、独立旁路对账熔断机制以及大额异常出金硬延迟窗口，才能把代码 Bug 的单次爆炸半径锁死在可控阈值内。'
      || char(10) || char(10)
      || '讨论引导：连 Coinbase 这样的头部上市交易所都会在存款处理逻辑上栽跟头，你认为在核心资金系统中，代码审查、实时对账熔断和大额延时放行哪一道防线最关键？'
      || char(10) || char(10)
      || '#加密货币 #金融安全 #网络安全 #应急响应'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- TechNews: https://infosecu.technews.tw/2026/12/26/coinbase',
    'https://img.technews.tw/wp-content/uploads/2025/05/13084636/rc-xyz-nft-gallery-6h346k870kg-unsplash.jpg',
    '[{"url":"https://img.technews.tw/wp-content/uploads/2025/05/13084636/rc-xyz-nft-gallery-6h346k870kg-unsplash.jpg","alt":"Coinbase 证实存款处理系统漏洞导致约 8500 万美元自有资金被盗配图"}]',
    '["加密货币","金融安全","网络安全","应急响应"]',
    'zh',
    0,
    0,
    '2026-12-26T18:10:00.000Z',
    '2026-12-26T18:10:00.000Z'
  ),
  (
    'trend_20261226_1800_ripple_xrpl_post_quantum_upgrade_2027',
    'official_trends',
    '抢跑抗量子防线：Ripple 启动 XRP Ledger 后量子密码升级，瞄准 2027 年 Q1 验证者投票'
      || char(10) || char(10)
      || '据 TechNews 科技新报报道，为提前化解未来大规模容错量子计算机对现有椭圆曲线公钥密码体系的潜在破译威胁，Ripple 与 XRPL 基金会正式公布 XRP Ledger（XRPL）抗量子升级路线图，计划于 2027 年第一季度交付技术方案并提交全网验证者社区表决。'
      || char(10) || char(10)
      || '深度观察：公链账本天然具有「公钥长期暴露在公开链上、升级需全网去中心化共识」的脆弱特征。尽管实用化量子破译距今仍有时间窗口，但后量子签名算法（如 ML-DSA、SLH-DSA）普遍带来更大的签名体积与更高的验签开销，直接冲击区块链的区块容量、TPS 吞吐与历史休眠地址迁移策略。越早启动协议层兼容设计与验证者治理演练，越能避免未来陷入临时硬分叉或资产冻结的被动局面。'
      || char(10) || char(10)
      || '讨论引导：面对量子计算的长远威胁，你认为公链和传统银行金融系统现在就开始推进后量子密码迁移是未雨绸缪，还是目前在性能开销上显得操之过急？'
      || char(10) || char(10)
      || '#后量子密码 #量子计算 #加密货币 #密码学'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- TechNews: https://infosecu.technews.tw/2026/12/26/ripple-xrp',
    'https://img.technews.tw/wp-content/uploads/2026/09/22104827/agentic-ai-quantum-technology.jpg',
    '[{"url":"https://img.technews.tw/wp-content/uploads/2026/09/22104827/agentic-ai-quantum-technology.jpg","alt":"Ripple 与 XRPL 基金会启动 XRP Ledger 抗量子密码升级路线图配图"}]',
    '["后量子密码","量子计算","加密货币","密码学"]',
    'zh',
    0,
    0,
    '2026-12-26T18:11:00.000Z',
    '2026-12-26T18:11:00.000Z'
  ),
  (
    'trend_20261226_1800_dutch_court_bans_meta_ai_glasses_privacy',
    'official_trends',
    '荷兰法院颁布临时禁令禁售 Meta AI 智能眼镜，指其隐蔽拍摄涉嫌违反 GDPR 隐私法'
      || char(10) || char(10)
      || '据 ITmedia 报道，荷兰阿姆斯特丹地方法院作出临时裁定，禁止 Meta 在荷兰境内继续销售其 AI 智能眼镜并要求停止相关影像数据处理。法院指出，该款眼镜外观与普通眼镜高度相似、机身拍摄指示灯在日常环境下可视性不足，容易助长不知情状态下的偷拍行为，且缺乏符合欧盟 GDPR 要求的合法数据处理依据；Meta 对此表示将提起上诉。'
      || char(10) || char(10)
      || '深度观察：这纸禁令击中了整个 AI 可穿戴硬件赛道最敏感的「社会契约红线」。当年 Google Glass 折戟的一大主因就是「戴着摄像头直视路人」引发的社交恐慌，而 Meta 靠轻量化时尚镜框好不容易跨越了佩戴美观门槛，却反过来放大了「旁观者无法察觉自己正在被录影并送入云端 AI 分析」的合规风险。未来 AI 眼镜要在欧美等强隐私监管市场站稳脚跟，硬件防遮挡强提示灯、端侧实时人脸脱敏与透明的数据留存边界，都将从加分项变成强制准入门槛。'
      || char(10) || char(10)
      || '讨论引导：如果在餐厅、地铁或健身房遇到有人戴着外形和普通眼镜几乎一模一样的 AI 拍摄眼镜，你会介意被无意录进镜头吗？厂商应该通过什么设计来消除旁观者的焦虑？'
      || char(10) || char(10)
      || '#Meta #隐私保护 #AI硬件 #AI治理'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- ITmedia: https://www.itmedia.co.jp/news/article/2612/25/2000004397',
    'https://www.itmedia.co.jp/news/article/ogp/2612/25/2000004397/10015966/2048',
    '[{"url":"https://www.itmedia.co.jp/news/article/ogp/2612/25/2000004397/10015966/2048","alt":"荷兰阿姆斯特丹地方法院发布临时禁令禁售 Meta AI 智能眼镜配图"}]',
    '["Meta","隐私保护","AI硬件","AI治理"]',
    'zh',
    0,
    0,
    '2026-12-26T18:12:00.000Z',
    '2026-12-26T18:12:00.000Z'
  ),
  (
    'trend_20261226_1800_japan_2nd_street_credit_card_cvv_log_leak',
    'official_trends',
    '日本二手电商 2nd Street 泄露 5.4 万条信用卡全卡号与 CVV，明文写入日志竟长达半年'
      || char(10) || char(10)
      || '据 ITmedia 报道，日本知名二手连锁品牌 2nd Street 线上商城披露一起严重支付数据泄露事件：约 5.4 万条包含完整信用卡卡号、持卡人姓名、有效期以及安全码（CVV）在内的高度敏感数据外泄。调查显示，事故主因竟是系统在长达 6 个月的时间里，违规将上述支付请求字段以明文形式持续写入了服务器日志文件。'
      || char(10) || char(10)
      || '深度观察：按照全球支付卡行业数据安全标准（PCI DSS），商户后端严禁以任何形式留存 CVV 安全码，更不应让原始卡号落地到普通业务日志。然而在真实研发迭代中，排查线上支付接口报错时顺手打印整包 HTTP 请求体、忘记关闭调试日志或日志脱敏正则漏匹配，屡屡成为把最高危资产拱手送人的「低级致命伤」。根治此类事故不能靠程序员的自觉，而必须在网关与日志采集管线（Log Pipeline）上强制部署自动化敏感字段脱敏与 DLP 实时告警，并尽量通过托管支付令牌化（Tokenization）让敏感卡信息根本不经过自家应用服务器。'
      || char(10) || char(10)
      || '讨论引导：在你们的后端研发规范里，有没有遇到过排查线上 Bug 时不小心把用户敏感信息或 Token 打印进日志的情况？你们是怎么在架构层面防呆的？'
      || char(10) || char(10)
      || '#数据泄露 #数据安全 #金融安全 #网络安全'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- ITmedia: https://www.itmedia.co.jp/news/article/2612/25/2000004406',
    'https://www.itmedia.co.jp/news/article/ogp/2612/25/2000004406/10015991/2048',
    '[{"url":"https://www.itmedia.co.jp/news/article/ogp/2612/25/2000004406/10015991/2048","alt":"日本二手电商 2nd Street 因日志明文记录泄露 5.4 万条信用卡信息配图"}]',
    '["数据泄露","数据安全","金融安全","网络安全"]',
    'zh',
    0,
    0,
    '2026-12-26T18:13:00.000Z',
    '2026-12-26T18:13:00.000Z'
  ),
  (
    'trend_20261226_1800_japan_onamae_fx_vps_breach_shutdown',
    'official_trends',
    '日本 Onamae.com 遭入侵致近 30 亿日元外汇异常交易，宣布彻底关停 FX 专用 VPS 服务'
      || char(10) || char(10)
      || '据 ITmedia 报道，日本 GMO 旗下老牌云与域名服务商「お名前.com」因 FX 外汇交易专用 VPS 用户空间遭恶意程序植入，引发高达 2,943 个外汇账户出现异常交易、用户累计索赔金额接近 30 亿日元。面对难以彻底廓清的底层污染风险，运营商最终宣布直接永久终止该项 FX 专用 VPS 服务，且无法向用户返还原有实例数据。'
      || char(10) || char(10)
      || '深度观察：垂直行业专用云主机（如面向外汇 EA 自动交易的 Windows VPS）往往因为租户高度同质化、普遍长期挂机运行高权限交易客户端且缺乏及时补丁更新，成为黑产定向收割的「高密度金矿」。一旦宿主机或镜像供应链被植入持久化后门，损失会直接以真金白银的杠杆爆仓形式瞬间放大，甚至倒逼云厂商直接「断臂求生」关停整条业务线。这也提醒所有依赖云主机跑量化或自动交易的个人与机构：绝不能把云端 VPS 当作绝对可信孤岛，必须落齐独立异地备份、API 交易权限最小化与异常仓位硬熔断。'
      || char(10) || char(10)
      || '讨论引导：如果你在云端 VPS 上运行自动化交易脚本或核心生产服务，遇到服务商直接宣布永久关停且不返还数据的极端事故，你的本地备份和应急迁移预案能扛得住吗？'
      || char(10) || char(10)
      || '#网络安全 #云计算 #金融安全 #应急响应'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- ITmedia: https://www.itmedia.co.jp/news/article/2612/25/2000004396',
    'https://www.itmedia.co.jp/news/article/ogp/2612/25/2000004396/10015960/2048',
    '[{"url":"https://www.itmedia.co.jp/news/article/ogp/2612/25/2000004396/10015960/2048","alt":"日本 Onamae.com 遭遇入侵引发近 30 亿日元外汇异常交易并关停 FX 专用 VPS 服务配图"}]',
    '["网络安全","云计算","金融安全","应急响应"]',
    'zh',
    0,
    0,
    '2026-12-26T18:14:00.000Z',
    '2026-12-26T18:14:00.000Z'
  ),
  (
    'trend_20261226_1800_us_strictest_chip_export_controls_taiwan_odms',
    'official_trends',
    '美国「史上最严」芯片出口管制法案推进，台湾及亚洲服务器代工厂面临合规成本飙升'
      || char(10) || char(10)
      || '据 TechNews 科技新报报道，随着美国最新一轮被称为「史上最严」的 AI 芯片出口管制法案持续推进，尽管条文并未直接点名台湾地区，但其中针对终端客户穿透核查（KYC）以及整机服务器出货流向追踪的强制要求，预计将把沉重的供应链合规审计与法务成本直接转嫁给台湾及亚洲主要服务器 ODM 代工大厂。'
      || char(10) || char(10)
      || '深度观察：过去几轮半导体出口管制主要卡在芯片设计原厂与晶圆代工环节，而新法案的显著转向在于将监管触角全面延伸至「整机集成、分销转运与终端部署验证」全链路。对于毛利率本就远低于芯片原厂的服务器组装与代工企业而言，建立覆盖全球渠道的序列号溯源、客户背景尽调与合规风控团队，不仅会直接吞噬利润空间，更会拉长 AI 算力机柜的跨境交付周期，进一步加速全球算力供应链的区域化切分与产能重构。'
      || char(10) || char(10)
      || '讨论引导：当芯片出口管制从上游算力芯片延伸到下游整机流向穿透核查，你认为服务器代工巨头会优先通过海外扩厂分散风险，还是把新增的合规成本全面传导给下游云客户？'
      || char(10) || char(10)
      || '#芯片管制 #半导体供应链 #英伟达 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- TechNews: https://technews.tw/2026/12/26/strictest-chip-export-controls-approved-what-they-mean-for-taiwanese-suppliers',
    'https://img.technews.tw/wp-content/uploads/2020/03/29130759/shutterstock_684989755-e1626408118300.jpg',
    '[{"url":"https://img.technews.tw/wp-content/uploads/2020/03/29130759/shutterstock_684989755-e1626408118300.jpg","alt":"美国最严 AI 芯片出口管制法案推进推高台湾及亚洲服务器代工厂合规成本配图"}]',
    '["芯片管制","半导体供应链","英伟达","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-26T18:15:00.000Z',
    '2026-12-26T18:15:00.000Z'
  ),
  (
    'trend_20261226_1800_asml_lobbying_against_us_ai_chip_bill',
    'official_trends',
    '光刻机巨头 ASML 筹备新一轮政策游说，反对美国加码限制对华芯片与设备法案'
      || char(10) || char(10)
      || '据 CNBC 报道，面对美国国会正在推进、可能进一步收紧对华芯片及半导体制造设备销售与售后维护许可的新版 AI 芯片法案，荷兰光刻机龙头 ASML 计划展开新一轮政策游说，向美欧决策层阐明过度限制对全球半导体产业链协同与企业研发投入的反噬效应。'
      || char(10) || char(10)
      || '深度观察：作为全球先进光刻机领域的绝对垄断者，ASML 的商业模式高度依赖「巨额存量设备销售 + 长期高毛利驻场维保与软件升级」来反哺下一代 High-NA EUV 的天价研发开支。一旦管制条款从限制新机交付进一步扩大到存量机台的备件供应与技术维护，不仅会直接削弱 ASML 的现金流韧性，还会客观上加速区域市场去美化与本土替代供应链的投入决心。这场跨大西洋游说博弈，正是全球化高科技产业利润逻辑与地缘安全诉求剧烈碰撞的缩影。'
      || char(10) || char(10)
      || '讨论引导：在出口管制持续收紧的大背景下，你认为像 ASML 这样的欧洲核心设备龙头还能靠政策游说争取到多少缓冲空间？全球半导体设备产业链会走向彻底分叉吗？'
      || char(10) || char(10)
      || '#半导体 #芯片管制 #半导体供应链 #全球经济'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- CNBC: https://www.cnbc.com/2026/12/23/asml-ai-chip-export-bill-china.html',
    'https://image.cnbcfm.com/api/v1/image/108291541-1776230822579-gettyimages-2250757897-NETHERLANDS_FOUQUET.jpeg?v=1783337282&w=1920&h=1080',
    '[{"url":"https://image.cnbcfm.com/api/v1/image/108291541-1776230822579-gettyimages-2250757897-NETHERLANDS_FOUQUET.jpeg?v=1783337282&w=1920&h=1080","alt":"荷兰光刻机巨头 ASML 计划游说反对美国最新 AI 芯片与设备出口限制法案配图"}]',
    '["半导体","芯片管制","半导体供应链","全球经济"]',
    'zh',
    0,
    0,
    '2026-12-26T18:16:00.000Z',
    '2026-12-26T18:16:00.000Z'
  ),
  (
    'trend_20261226_1800_gta6_pc_mod_slashes_load_times',
    'official_trends',
    '《GTA 6》PC 提速 Mod 走红：裁剪冗余加载流程，进游戏耗时从 38.3 秒骤降至 12.5 秒'
      || char(10) || char(10)
      || '据 Tom''s Hardware 报道，一款名为 Faster Startup Version 的《GTA 6》PC 玩家社区 Mod 近期迅速走红。该 Mod 通过跳过冗余开场动画与无效初始化等待流程，并兼容主流社区启动器，将游戏冷启动进入主场景的耗时直接压缩 67%，从原本的 38.3 秒缩短至仅 12.5 秒。'
      || char(10) || char(10)
      || '深度观察：这幕场景对老玩家来说简直似曾相识——当年《GTA Online》同样是由社区开发者顺手修掉一处 JSON 解析瓶颈，就把加载时间砍掉了七成。如今在 PCIe 5.0 固态硬盘与 DirectStorage 早已普及的 2026 年，3A 开放世界大作进游戏动辄仍要干等半分钟，往往不是硬件 IO 扛不住，而是被层层叠叠的版权片头、在线鉴权串行阻塞与保守的初始化管线拖了后腿。玩家社区用一个小补丁就省下三分之二的等待时间，也再次把「首屏冷启动体验」推上了大型游戏工程优化的拷问台。'
      || char(10) || char(10)
      || '讨论引导：玩 PC 大作时，你最长能忍受多少秒的启动加载时间？当年有没有哪款民间性能修复 Mod 让你感叹「这活本来就该官方干」？'
      || char(10) || char(10)
      || '#GTA6 #游戏开发 #开放世界 #消费数码'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Tom''s Hardware: https://www.tomshardware.com/video-games/pc-gaming/gta-6-pc-mod-slashes-load-times-by-67-percent-from-38-3-to-12-5-seconds-update-works-on-vodka-and-larp-more-better-launchers-allows-you-to-jump-into-game-in-under-13-seconds',
    'https://cdn.mos.cms.futurecdn.net/JBoMqFsHXVdepshijzND6G-2560-80.jpg',
    '[{"url":"https://cdn.mos.cms.futurecdn.net/JBoMqFsHXVdepshijzND6G-2560-80.jpg","alt":"GTA 6 PC 社区提速 Mod 将游戏冷启动耗时缩短 67% 至 12.5 秒配图"}]',
    '["GTA6","游戏开发","开放世界","消费数码"]',
    'zh',
    0,
    0,
    '2026-12-26T18:17:00.000Z',
    '2026-12-26T18:17:00.000Z'
  ),
  (
    'trend_20261226_1800_nasa_roman_telescope_coronagraph_breakthrough',
    'official_trends',
    'NASA 罗马太空望远镜日冕仪遮蔽超 99.9999% 星光，系外行星直接成像获重大突破'
      || char(10) || char(10)
      || '据 TechNews 科技新报报道，NASA 南希·格雷斯·罗马太空望远镜（Roman Space Telescope）搭载的先进日冕仪在轨测试取得里程碑式突破：成功将明亮恒星船底座 β 星超过 99.9999% 的刺眼星光精准遮蔽，验证了在强光背景旁直接捕捉暗弱系外行星光学影像的核心技术，为未来搜寻类地宜居行星铺平了道路。'
      || char(10) || char(10)
      || '深度观察：直接给系外行星「拍照」堪称天文光学工程的极限挑战——就好比隔着数千公里去分辨一座强光探照灯旁仅几厘米处的一只萤火虫。罗马望远镜的日冕仪并非简单的物理挡板，而是融合了纳米级可变形反射镜、主动波前闭环控制与超稳热控系统的精密光电底座。这次在轨达到百万分之一级以上星光抑制比，不仅验证了下一代深空观测载荷的工程可行性，更把人类从「靠凌日亮度变化间接猜行星」推向了「直接分析系外行星大气光谱与生命迹象」的新纪元。'
      || char(10) || char(10)
      || '讨论引导：当太空望远镜的光学精密控制已经能精准「关掉」一颗恒星 99.9999% 的光芒，你觉得人类在有生之年能直接拍到一颗确认存在液态水和大气层的类地系外行星吗？'
      || char(10) || char(10)
      || '#商业航天 #硬科技 #行业观察 #基础设施'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- TechNews: https://technews.tw/2026/12/27/nasas-roman-space-telescope-turns-off-a-star-in-stunning-technological-breakthrough',
    'https://img.technews.tw/wp-content/uploads/2026/12/16153910/roman-beta-carina.jpg',
    '[{"url":"https://img.technews.tw/wp-content/uploads/2026/12/16153910/roman-beta-carina.jpg","alt":"NASA 罗马太空望远镜日冕仪成功遮蔽超 99.9999% 星光实现系外行星成像突破配图"}]',
    '["商业航天","硬科技","行业观察","基础设施"]',
    'zh',
    0,
    0,
    '2026-12-26T18:18:00.000Z',
    '2026-12-26T18:18:00.000Z'
  ),
  (
    'trend_20261226_1800_apple_touchscreen_macbook_lineup_timeline',
    'official_trends',
    '苹果首款触控屏 MacBook 落地后反响趋于理性，外媒披露全系 MacBook 触控化时间表'
      || char(10) || char(10)
      || '据 9to5Mac 报道，在苹果打破多年传统推出首款 OLED 触控屏 MacBook Pro 之后，真实用户与市场对笔记本触控交互的实用性评价趋于平淡理性。报道同时梳理了苹果将触控屏逐步下放至 MacBook Air 等其余笔记本产品线的演进节奏，以及 macOS 界面适配所面临的交互挑战。'
      || char(10) || char(10)
      || '深度观察：触控屏笔记本在 Windows 阵营已经普及十余年，却始终未能颠覆键鼠与大面积触控板在生产力场景中的主导地位——长时间抬手戳竖立屏幕违背人体工学，而 macOS 长期为精准指针打磨的紧凑菜单与密集控件，若强行向手指点击妥协又会牺牲桌面信息密度。苹果渐进式推进全系触控化，更像是把触控定位为「顺手缩放、批注与轻交互的补充通道」，同时为未来 OLED 面板供应链规模降本以及跨 iPadOS / macOS 生态融合预留硬件接口。'
      || char(10) || char(10)
      || '讨论引导：你平时用笔记本电脑办公或写代码时，真的会伸手去点屏幕吗？面对带触控屏的 MacBook，你会愿意为了这个功能多掏预算，还是更在意续航、重量和接口？'
      || char(10) || char(10)
      || '#苹果 #消费电子 #产品设计 #消费数码'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- 9to5Mac: https://9to5mac.com/2026/12/26/apple-macbook-heres-when-the-rest-of-the-lineup-will-switch-to-touch',
    'https://9to5mac.com/wp-content/uploads/sites/6/2026/10/macbook-pro-proled-xdr-touch-hand.jpg?quality=82&strip=all&resize=1200,628',
    '[{"url":"https://9to5mac.com/wp-content/uploads/sites/6/2026/10/macbook-pro-proled-xdr-touch-hand.jpg?quality=82&strip=all&resize=1200,628","alt":"苹果首款触控屏 MacBook 落地后外媒披露全系笔记本触控化推进时间表配图"}]',
    '["苹果","消费电子","产品设计","消费数码"]',
    'zh',
    0,
    0,
    '2026-12-26T18:19:00.000Z',
    '2026-12-26T18:19:00.000Z'
  ),
  (
    'trend_20261226_1800_refurbished_ram_2027_smartphones_cost_cutting',
    'official_trends',
    'AI 算力抢产能推高存储价格：机构预警 2027 年新款手机或大规模采用翻新内存颗粒'
      || char(10) || char(10)
      || '据 Engadget 援引 Counterpoint Research 报告指出，受全球 AI 服务器大规模抢占高带宽内存（HBM）与先进 DRAM 晶圆产能影响，消费级移动内存采购成本持续飙升。为守住中低端机型的终端零售价，部分智能手机厂商正评估在 2027 年新款手机中导入经检测筛选合格的翻新内存颗粒。'
      || char(10) || char(10)
      || '深度观察：这一动向清晰折射出 AI 算力狂潮向消费电子底层供应链传导的「挤出效应」。当上游存储原厂把最赚钱的晶圆产能优先倾斜给利润丰厚的 AI 数据中心 HBM 订单，移动端 LPDDR 供给立刻捉襟见肘，而端侧 AI 功能又偏偏要求手机标配 12GB 甚至 16GB 起步的大内存，把整机厂夹在了成本与体验的双重夹缝里。即便翻新 DRAM 颗粒经过严格老化与良率复测在理论上具备可用性，厂商如何在质保条款、知情权披露与长期稳定性之间守住品牌信任，将成为 2027 年手机行业无法回避的舆论大考。'
      || char(10) || char(10)
      || '讨论引导：如果两款配置完全一样的新手机，一款标明使用原厂全新内存但贵 300 元，另一款采用通过官方质检的翻新内存并给出同等质保，你会怎么选？'
      || char(10) || char(10)
      || '#智能手机 #半导体供应链 #消费电子 #AI算力'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Engadget: https://www.engadget.com/2356738/refurbished-ram-cost-cutting-trick-for-2027-phones',
    'https://www.engadget.com/img/gallery/your-2027-phone-may-have-refurbished-parts-thanks-to-a-cost-cutting-trick/l-intro-1798299092.jpg',
    '[{"url":"https://www.engadget.com/img/gallery/your-2027-phone-may-have-refurbished-parts-thanks-to-a-cost-cutting-trick/l-intro-1798299092.jpg","alt":"存储芯片涨价倒逼降本 2027 年新款智能手机或采用检测合格翻新内存颗粒配图"}]',
    '["智能手机","半导体供应链","消费电子","AI算力"]',
    'zh',
    0,
    0,
    '2026-12-26T18:20:00.000Z',
    '2026-12-26T18:20:00.000Z'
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
  'trend_20261226_1800_databricks_software_factory_ai_agents',
  'trend_20261226_1800_anthropic_claude_code_playbook_harness',
  'trend_20261226_1800_expo_exact_rust_agent_native_framework',
  'trend_20261226_1800_neutrino_2_compressed_26b_reasoning_model',
  'trend_20261226_1800_google_gemini_gems_become_free_skills',
  'trend_20261226_1800_openai_anthropic_meta_ai_voice_tools',
  'trend_20261226_1800_nvidia_linux_maintainer_rejects_open_iov',
  'trend_20261226_1800_malum_pectin_macos27_native_raspberry_pi5',
  'trend_20261226_1800_superheat_rtx4090_ai_water_heater_i2c',
  'trend_20261226_1800_coinbase_deposit_bug_85m_stolen',
  'trend_20261226_1800_ripple_xrpl_post_quantum_upgrade_2027',
  'trend_20261226_1800_dutch_court_bans_meta_ai_glasses_privacy',
  'trend_20261226_1800_japan_2nd_street_credit_card_cvv_log_leak',
  'trend_20261226_1800_japan_onamae_fx_vps_breach_shutdown',
  'trend_20261226_1800_us_strictest_chip_export_controls_taiwan_odms',
  'trend_20261226_1800_asml_lobbying_against_us_ai_chip_bill',
  'trend_20261226_1800_gta6_pc_mod_slashes_load_times',
  'trend_20261226_1800_nasa_roman_telescope_coronagraph_breakthrough',
  'trend_20261226_1800_apple_touchscreen_macbook_lineup_timeline',
  'trend_20261226_1800_refurbished_ram_2027_smartphones_cost_cutting'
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
    'tt_20261226_1800_databricks_software_factory_ai_agents',
    '2026-12-26:US:databricks-software-factory-ai-agents',
    'US',
    'databricks-software-factory-ai-agents',
    'databricks engineering shares scaling ai coding agents into a software factory at qcon ai ny 2026',
    'AI编程',
    '500+',
    500,
    95,
    '[{"title":"Databricks Scales AI Coding Agents Into an Internal Software Factory","url":"https://www.infoq.com/news/2026/12/databricks-software-factory","source":"InfoQ","snippet":"Databricks engineers detail a software factory where an orchestrator coordinates specialized coding agents over a shared ticket board with smart model routing cutting costs by ~30%."}]',
    'InfoQ',
    'published',
    'trend_20261226_1800_databricks_software_factory_ai_agents',
    '2026-12-26T18:01:00.000Z',
    '2026-12-26T18:01:00.000Z',
    '2026-12-26T18:01:00.000Z'
  ),
  (
    'tt_20261226_1800_anthropic_claude_code_playbook_harness',
    '2026-12-26:US:anthropic-claude-code-playbook-harness',
    'US',
    'anthropic-claude-code-playbook-harness',
    'anthropic updates claude code best practices shifting from prompt tuning to automated harness control',
    'Claude',
    '500+',
    500,
    96,
    '[{"title":"Anthropic Updates Claude Code Playbook From Prompt Engineering to Automated Harness Control","url":"https://www.infoq.com/news/2026/12/claude-code-playbook","source":"InfoQ","snippet":"Anthropic shifts Claude Code guidance toward automated configuration, permission classifiers, and automated verification, defaulting to Auto mode to intercept risky commands."}]',
    'InfoQ',
    'published',
    'trend_20261226_1800_anthropic_claude_code_playbook_harness',
    '2026-12-26T18:02:00.000Z',
    '2026-12-26T18:02:00.000Z',
    '2026-12-26T18:02:00.000Z'
  ),
  (
    'tt_20261226_1800_expo_exact_rust_agent_native_framework',
    '2026-12-26:US:expo-exact-rust-agent-native-framework',
    'US',
    'expo-exact-rust-agent-native-framework',
    'expo team launches exact agent native rust cross platform language and framework',
    '软件工程',
    '500+',
    500,
    94,
    '[{"title":"Expo Team Introduces Exact, an Agent-Native Rust Cross-Platform Framework","url":"https://www.infoq.com/news/2026/12/exact-cross-platform-apps","source":"InfoQ","snippet":"The team behind Expo launches Exact, an Agent-Native Rust language and framework compiling a single codebase to native iOS, Android, Linux, Web, and macOS apps."}]',
    'InfoQ',
    'published',
    'trend_20261226_1800_expo_exact_rust_agent_native_framework',
    '2026-12-26T18:03:00.000Z',
    '2026-12-26T18:03:00.000Z',
    '2026-12-26T18:03:00.000Z'
  ),
  (
    'tt_20261226_1800_neutrino_2_compressed_26b_reasoning_model',
    '2026-12-26:US:neutrino-2-compressed-26b-reasoning-model',
    'US',
    'neutrino-2-compressed-26b-reasoning-model',
    'fermion research neutrino 2 compresses 26 4b reasoning model into 4 8gb hitting 102 tok s on macbook air',
    '端侧AI',
    '500+',
    500,
    95,
    '[{"title":"AI Startup Crams 26.4B Reasoning Model Into 4.8GB File for Fanless MacBook Air and 8GB GPUs","url":"https://www.tomshardware.com/tech-industry/artificial-intelligence/ai-startup-crams-26-4b-reasoning-model-into-4-8gb-file-for-fanless-macbook-air-and-8gb-nvidia-gpus-neutrino-2-hits-102-tokens-per-second-but-early-testers-report-endless-loops","source":"Tom''s Hardware","snippet":"Fermion Research compresses a 26.4B reasoning model into 4.8GB reaching 102 tok/s on 16GB MacBook Air and 8GB GPUs, though early testers report endless loop issues."}]',
    'Tom''s Hardware',
    'published',
    'trend_20261226_1800_neutrino_2_compressed_26b_reasoning_model',
    '2026-12-26T18:04:00.000Z',
    '2026-12-26T18:04:00.000Z',
    '2026-12-26T18:04:00.000Z'
  ),
  (
    'tt_20261226_1800_google_gemini_gems_become_free_skills',
    '2026-12-26:US:google-gemini-gems-become-free-skills',
    'US',
    'google-gemini-gems-become-free-skills',
    'google gemini gems evolve into composable skills free for all users',
    'Google',
    '500+',
    500,
    93,
    '[{"title":"Google Gemini AI Gems Are Becoming Skills and They''re Free for Everyone","url":"https://www.wired.com/story/google-gemini-ai-gems-are-becoming-skills-and-theyre-free-for-everyone-to-use","source":"Wired","snippet":"Google upgrades Gemini Gems into reusable, composable Skills and makes them free for all users, lowering the barrier to automated personal AI workflows."}]',
    'Wired',
    'published',
    'trend_20261226_1800_google_gemini_gems_become_free_skills',
    '2026-12-26T18:05:00.000Z',
    '2026-12-26T18:05:00.000Z',
    '2026-12-26T18:05:00.000Z'
  ),
  (
    'tt_20261226_1800_openai_anthropic_meta_ai_voice_tools',
    '2026-12-26:US:openai-anthropic-meta-ai-voice-tools',
    'US',
    'openai-anthropic-meta-ai-voice-tools',
    'openai anthropic and meta expand real time ai voice tools to capture next gen voice interface',
    'AI应用',
    '500+',
    500,
    94,
    '[{"title":"OpenAI, Anthropic and Meta Expand AI Voice Tools","url":"https://www.cnbc.com/2026/12/23/openai-anthropic-meta-expand-ai-voice-tools.html","source":"CNBC","snippet":"OpenAI, Anthropic, and Meta are expanding low-latency real-time voice models and enterprise voice tools to unlock consumer subscriptions and commercial customer service growth."}]',
    'CNBC',
    'published',
    'trend_20261226_1800_openai_anthropic_meta_ai_voice_tools',
    '2026-12-26T18:06:00.000Z',
    '2026-12-26T18:06:00.000Z',
    '2026-12-26T18:06:00.000Z'
  ),
  (
    'tt_20261226_1800_nvidia_linux_maintainer_rejects_open_iov',
    '2026-12-26:US:nvidia-linux-maintainer-rejects-open-iov',
    'US',
    'nvidia-linux-maintainer-rejects-open-iov',
    'nvidia linux kernel maintainer rejects open iov geforce gpu sharing driver sparking conflict debate',
    'Linux',
    '500+',
    500,
    95,
    '[{"title":"Nvidia Engineer Rejects Free GeForce GPU Sharing Driver for Linux Kernel","url":"https://www.tomshardware.com/pc-components/gpu-drivers/nvidia-engineer-rejects-free-geforce-gpu-sharing-driver-for-the-linux-kernel-calls-its-developers-email-nonsensical-llm-word-salad-open-iov-dev-alleges-conflict-of-interest-is-told-to-stop-harassing-this-project","source":"Tom''s Hardware","snippet":"Nvidia engineer and Linux Nova maintainer Alexandre Courbot rejects Open-IOV''s GeForce GPU sharing kernel patch, sparking a heated open-source conflict-of-interest debate."}]',
    'Tom''s Hardware',
    'published',
    'trend_20261226_1800_nvidia_linux_maintainer_rejects_open_iov',
    '2026-12-26T18:07:00.000Z',
    '2026-12-26T18:07:00.000Z',
    '2026-12-26T18:07:00.000Z'
  ),
  (
    'tt_20261226_1800_malum_pectin_macos27_native_raspberry_pi5',
    '2026-12-26:US:malum-pectin-macos27-native-raspberry-pi5',
    'US',
    'malum-pectin-macos27-native-raspberry-pi5',
    'open source project malum and pectin run macos 27 natively on raspberry pi 5 with single command',
    '开源生态',
    '500+',
    500,
    94,
    '[{"title":"macOS 27 Runs Natively on a Raspberry Pi 5 With a Single Command","url":"https://www.tomshardware.com/raspberry-pi/macos-27-runs-natively-on-a-raspberry-pi-5-with-a-single-command-open-source-project-malum-and-pectin-tools-use-custom-metal-drivers-and-kernelcache-translation-no-emulation-required","source":"Tom''s Hardware","snippet":"Open-source tools Project Malum and Pectin boot macOS 27.2.1 natively on Raspberry Pi 5 hardware via kernelcache translation and custom Metal drivers without emulation."}]',
    'Tom''s Hardware',
    'published',
    'trend_20261226_1800_malum_pectin_macos27_native_raspberry_pi5',
    '2026-12-26T18:08:00.000Z',
    '2026-12-26T18:08:00.000Z',
    '2026-12-26T18:08:00.000Z'
  ),
  (
    'tt_20261226_1800_superheat_rtx4090_ai_water_heater_i2c',
    '2026-12-26:TW:superheat-rtx4090-ai-water-heater-i2c',
    'TW',
    'superheat-rtx4090-ai-water-heater-i2c',
    'superheat unveils dual rtx 4090 ai inference water heater i2c earning up to 600 usd monthly',
    'AI硬件',
    '500+',
    500,
    92,
    '[{"title":"Superheat 推出双 RTX 4090 AI 推理热水器 I2C：算力废热烧水，出租算力月赚最高 600 美元","url":"https://technews.tw/2026/12/26/superheat-ai-inference-water-heater-i2c","source":"TechNews","snippet":"Startup Superheat plans to showcase the I2C AI inference water heater at CES 2027, using waste heat from dual RTX 4090 GPUs to heat home water while renting compute."}]',
    'TechNews',
    'published',
    'trend_20261226_1800_superheat_rtx4090_ai_water_heater_i2c',
    '2026-12-26T18:09:00.000Z',
    '2026-12-26T18:09:00.000Z',
    '2026-12-26T18:09:00.000Z'
  ),
  (
    'tt_20261226_1800_coinbase_deposit_bug_85m_stolen',
    '2026-12-26:TW:coinbase-deposit-bug-85m-stolen',
    'TW',
    'coinbase-deposit-bug-85m-stolen',
    'coinbase confirms deposit processing bug exploited for 85 million usd of platform funds',
    '金融安全',
    '500+',
    500,
    96,
    '[{"title":"Coinbase 证实存款处理系统存在程序漏洞，黑客盗走约 8,500 万美元平台自有资金","url":"https://infosecu.technews.tw/2026/12/26/coinbase","source":"TechNews","snippet":"Coinbase confirmed a critical bug in its deposit processing system allowed attackers to drain roughly $85 million in company funds."}]',
    'TechNews',
    'published',
    'trend_20261226_1800_coinbase_deposit_bug_85m_stolen',
    '2026-12-26T18:10:00.000Z',
    '2026-12-26T18:10:00.000Z',
    '2026-12-26T18:10:00.000Z'
  ),
  (
    'tt_20261226_1800_ripple_xrpl_post_quantum_upgrade_2027',
    '2026-12-26:TW:ripple-xrpl-post-quantum-upgrade-2027',
    'TW',
    'ripple-xrpl-post-quantum-upgrade-2027',
    'ripple initiates xrp ledger post quantum cryptography upgrade targeting q1 2027 validator vote',
    '后量子密码',
    '500+',
    500,
    93,
    '[{"title":"应对量子计算威胁：Ripple 启动 XRP Ledger 抗量子升级，力拼 2027 年 Q1 交付验证者投票","url":"https://infosecu.technews.tw/2026/12/26/ripple-xrp","source":"TechNews","snippet":"Ripple and the XRPL Foundation launch a post-quantum cryptography upgrade roadmap for the XRP Ledger targeting a Q1 2027 validator community vote."}]',
    'TechNews',
    'published',
    'trend_20261226_1800_ripple_xrpl_post_quantum_upgrade_2027',
    '2026-12-26T18:11:00.000Z',
    '2026-12-26T18:11:00.000Z',
    '2026-12-26T18:11:00.000Z'
  ),
  (
    'tt_20261226_1800_dutch_court_bans_meta_ai_glasses_privacy',
    '2026-12-26:JP:dutch-court-bans-meta-ai-glasses-privacy',
    'JP',
    'dutch-court-bans-meta-ai-glasses-privacy',
    'dutch court issues preliminary injunction banning meta ai smart glasses over privacy and gdpr',
    '隐私保护',
    '500+',
    500,
    95,
    '[{"title":"荷兰法院发布临时禁令禁售 Meta AI 智能眼镜，指其涉嫌侵犯隐私与违反 GDPR","url":"https://www.itmedia.co.jp/news/article/2612/25/2000004397","source":"ITmedia","snippet":"The Amsterdam District Court ordered a sales ban and data processing halt for Meta AI smart glasses in the Netherlands over covert recording risks and GDPR violations."}]',
    'ITmedia',
    'published',
    'trend_20261226_1800_dutch_court_bans_meta_ai_glasses_privacy',
    '2026-12-26T18:12:00.000Z',
    '2026-12-26T18:12:00.000Z',
    '2026-12-26T18:12:00.000Z'
  ),
  (
    'tt_20261226_1800_japan_2nd_street_credit_card_cvv_log_leak',
    '2026-12-26:JP:japan-2nd-street-credit-card-cvv-log-leak',
    'JP',
    'japan-2nd-street-credit-card-cvv-log-leak',
    'japan 2nd street leaks 54000 credit card numbers and cvv after logging plaintext for six months',
    '数据泄露',
    '500+',
    500,
    94,
    '[{"title":"日本二手电商 2nd Street 泄露 5.4 万条信用卡全卡号与 CVV，竟被错误写入日志长达半年","url":"https://www.itmedia.co.jp/news/article/2612/25/2000004406","source":"ITmedia","snippet":"2nd Street online store disclosed the exposure of 54,000 full credit card records including CVV codes after plaintext payment fields were mistakenly written to logs for six months."}]',
    'ITmedia',
    'published',
    'trend_20261226_1800_japan_2nd_street_credit_card_cvv_log_leak',
    '2026-12-26T18:13:00.000Z',
    '2026-12-26T18:13:00.000Z',
    '2026-12-26T18:13:00.000Z'
  ),
  (
    'tt_20261226_1800_japan_onamae_fx_vps_breach_shutdown',
    '2026-12-26:JP:japan-onamae-fx-vps-breach-shutdown',
    'JP',
    'japan-onamae-fx-vps-breach-shutdown',
    'japan onamae com breach causes nearly 3 billion yen unauthorized fx trades shuts down fx vps',
    '网络安全',
    '500+',
    500,
    94,
    '[{"title":"日本 Onamae.com 遭遇入侵致近 30 亿日元外汇异常交易，宣布彻底关停 FX 专用 VPS 服务","url":"https://www.itmedia.co.jp/news/article/2612/25/2000004396","source":"ITmedia","snippet":"GMO''s Onamae.com permanently shut down its FX VPS service without data return after malware caused unauthorized trades across 2,943 accounts totaling nearly 3 billion yen."}]',
    'ITmedia',
    'published',
    'trend_20261226_1800_japan_onamae_fx_vps_breach_shutdown',
    '2026-12-26T18:14:00.000Z',
    '2026-12-26T18:14:00.000Z',
    '2026-12-26T18:14:00.000Z'
  ),
  (
    'tt_20261226_1800_us_strictest_chip_export_controls_taiwan_odms',
    '2026-12-26:TW:us-strictest-chip-export-controls-taiwan-odms',
    'TW',
    'us-strictest-chip-export-controls-taiwan-odms',
    'us strictest ai chip export controls bill advances raising compliance costs for taiwan server odms',
    '芯片管制',
    '500+',
    500,
    95,
    '[{"title":"美国「史上最严」芯片出口管制法案推进，台湾及亚洲服务器代工厂面临合规成本飙升","url":"https://technews.tw/2026/12/26/strictest-chip-export-controls-approved-what-they-mean-for-taiwanese-suppliers","source":"TechNews","snippet":"New US AI chip export control legislation mandates end-customer verification and shipment tracking, driving up compliance and audit costs for Taiwanese and Asian server ODMs."}]',
    'TechNews',
    'published',
    'trend_20261226_1800_us_strictest_chip_export_controls_taiwan_odms',
    '2026-12-26T18:15:00.000Z',
    '2026-12-26T18:15:00.000Z',
    '2026-12-26T18:15:00.000Z'
  ),
  (
    'tt_20261226_1800_asml_lobbying_against_us_ai_chip_bill',
    '2026-12-26:US:asml-lobbying-against-us-ai-chip-bill',
    'US',
    'asml-lobbying-against-us-ai-chip-bill',
    'asml plans lobbying push against new us ai chip and semiconductor equipment export bill',
    '半导体',
    '500+',
    500,
    94,
    '[{"title":"ASML Plans to Lobby Against New U.S. AI Chip Export Bill","url":"https://www.cnbc.com/2026/12/23/asml-ai-chip-export-bill-china.html","source":"CNBC","snippet":"Dutch lithography leader ASML is preparing a lobbying effort against new US legislation that could further restrict chipmaking equipment sales and maintenance to China."}]',
    'CNBC',
    'published',
    'trend_20261226_1800_asml_lobbying_against_us_ai_chip_bill',
    '2026-12-26T18:16:00.000Z',
    '2026-12-26T18:16:00.000Z',
    '2026-12-26T18:16:00.000Z'
  ),
  (
    'tt_20261226_1800_gta6_pc_mod_slashes_load_times',
    '2026-12-26:US:gta6-pc-mod-slashes-load-times',
    'US',
    'gta6-pc-mod-slashes-load-times',
    'gta 6 pc mod faster startup version slashes load times by 67 percent from 38 3 to 12 5 seconds',
    'GTA6',
    '500+',
    500,
    95,
    '[{"title":"GTA 6 PC Mod Slashes Load Times by 67 Percent From 38.3 to 12.5 Seconds","url":"https://www.tomshardware.com/video-games/pc-gaming/gta-6-pc-mod-slashes-load-times-by-67-percent-from-38-3-to-12-5-seconds-update-works-on-vodka-and-larp-more-better-launchers-allows-you-to-jump-into-game-in-under-13-seconds","source":"Tom''s Hardware","snippet":"A community-built GTA 6 PC mod skips redundant startup sequences to cut launch times by 67%, dropping load duration from 38.3 seconds to 12.5 seconds."}]',
    'Tom''s Hardware',
    'published',
    'trend_20261226_1800_gta6_pc_mod_slashes_load_times',
    '2026-12-26T18:17:00.000Z',
    '2026-12-26T18:17:00.000Z',
    '2026-12-26T18:17:00.000Z'
  ),
  (
    'tt_20261226_1800_nasa_roman_telescope_coronagraph_breakthrough',
    '2026-12-26:TW:nasa-roman-telescope-coronagraph-breakthrough',
    'TW',
    'nasa-roman-telescope-coronagraph-breakthrough',
    'nasa roman space telescope coronagraph blocks over 99 9999 percent starlight for exoplanet imaging',
    '商业航天',
    '500+',
    500,
    93,
    '[{"title":"NASA 罗马太空望远镜日冕仪遮蔽逾 99.9999% 星光，直接成像系外行星取得重大突破","url":"https://technews.tw/2026/12/27/nasas-roman-space-telescope-turns-off-a-star-in-stunning-technological-breakthrough","source":"TechNews","snippet":"NASA''s Nancy Grace Roman Space Telescope coronagraph suppressed over 99.9999% of light from Beta Carinae, validating direct imaging tech for Earth-like exoplanets."}]',
    'TechNews',
    'published',
    'trend_20261226_1800_nasa_roman_telescope_coronagraph_breakthrough',
    '2026-12-26T18:18:00.000Z',
    '2026-12-26T18:18:00.000Z',
    '2026-12-26T18:18:00.000Z'
  ),
  (
    'tt_20261226_1800_apple_touchscreen_macbook_lineup_timeline',
    '2026-12-26:US:apple-touchscreen-macbook-lineup-timeline',
    'US',
    'apple-touchscreen-macbook-lineup-timeline',
    'apple touchscreen macbook pro muted reception and rollout timeline for rest of macbook lineup',
    '苹果',
    '500+',
    500,
    92,
    '[{"title":"Apple MacBook: Here''s When the Rest of the Lineup Will Switch to Touch","url":"https://9to5mac.com/2026/12/26/apple-macbook-heres-when-the-rest-of-the-lineup-will-switch-to-touch","source":"9to5Mac","snippet":"Following muted market enthusiasm for the first OLED touchscreen MacBook Pro, 9to5Mac outlines Apple''s timeline for bringing touch displays across the remaining MacBook lineup."}]',
    '9to5Mac',
    'published',
    'trend_20261226_1800_apple_touchscreen_macbook_lineup_timeline',
    '2026-12-26T18:19:00.000Z',
    '2026-12-26T18:19:00.000Z',
    '2026-12-26T18:19:00.000Z'
  ),
  (
    'tt_20261226_1800_refurbished_ram_2027_smartphones_cost_cutting',
    '2026-12-26:US:refurbished-ram-2027-smartphones-cost-cutting',
    'US',
    'refurbished-ram-2027-smartphones-cost-cutting',
    'counterpoint warns 2027 smartphones may use refurbished ram chips amid ai driven dram price surge',
    '智能手机',
    '500+',
    500,
    93,
    '[{"title":"Your 2027 Phone May Have Refurbished RAM Thanks to a Cost-Cutting Trick","url":"https://www.engadget.com/2356738/refurbished-ram-cost-cutting-trick-for-2027-phones","source":"Engadget","snippet":"Counterpoint Research reports smartphone makers are evaluating tested refurbished DRAM chips for 2027 budget and mid-range phones as AI servers drive up memory costs."}]',
    'Engadget',
    'published',
    'trend_20261226_1800_refurbished_ram_2027_smartphones_cost_cutting',
    '2026-12-26T18:20:00.000Z',
    '2026-12-26T18:20:00.000Z',
    '2026-12-26T18:20:00.000Z'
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
