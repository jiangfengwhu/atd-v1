-- Idempotent seed migration for 2026-12-27 12:00 UTC batch of 20 AI-polished Chinese trend posts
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
    'trend_20261227_1200_bend_2_llm_formal_proofs_cpu_gpu',
    'official_trends',
    '面向 LLM 与自动并行的新语言 Bend 2 发布：融合类 Lean 形式化证明，一键直编 CPU 与 GPU'
      || char(10) || char(10)
      || '据 InfoQ 报道，Victor Taelin 在 SF Lean Meetup 正式发布编程语言 Bend 2。这门面向大模型与自动并行计算的 Python 风格语言不仅内置类似 Lean 的形式化证明能力，还可将同一份高阶代码直接编译为原生 CPU 机器码或 GPU 并行内核，让开发者无需手写线程、互斥锁、CUDA 或 Metal 底层抽象。'
      || char(10) || char(10)
      || '深度观察：Bend 2 试图同时打通 AI 时代软件工程的两个终极痛点——「生成代码的数学级正确性验证」与「异构算力的自动并行调度」。传统由大模型生成的并发或 GPU 代码极易潜藏竞态条件与内存越界，单靠单元测试难以穷举；而将类 Lean 证明前置进类 Python 语法中，意味着 LLM 可以在编译期与证明器形成高确定性自检闭环（Formal Autoresearch Loop）。尽管自动并行编译器在复杂访存局部性优化上仍需经受工业级负载检验，但「可证明 + 硬件无关并行」无疑为 AI 原生编程语言指明了极富想象力的新方向。'
      || char(10) || char(10)
      || '讨论引导：如果未来编程语言能像 Python 一样好写、像 Lean 一样在编译期做形式化证明，还能自动跑满 GPU 并行算力，你觉得它会最先在哪些工程场景落地？你看好 LLM 结合形式化验证吗？'
      || char(10) || char(10)
      || '#AI编程 #软件工程 #AI算力 #开源生态'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- InfoQ: https://www.infoq.com/news/2026/12/bend-formal-autoresearch-loops',
    'https://res.infoq.com/news/2026/12/bend-formal-autoresearch-loops/en/headerimage/generatedHeaderImage-1798356344545.jpg',
    '[{"url":"https://res.infoq.com/news/2026/12/bend-formal-autoresearch-loops/en/headerimage/generatedHeaderImage-1798356344545.jpg","alt":"Victor Taelin 发布融合类 Lean 形式化证明并可直编 CPU 与 GPU 的新语言 Bend 2 配图"}]',
    '["AI编程","软件工程","AI算力","开源生态"]',
    'zh',
    0,
    0,
    '2026-12-27T12:01:00.000Z',
    '2026-12-27T12:01:00.000Z'
  ),
  (
    'trend_20261227_1200_claude_local_machine_agent_install_security',
    'official_trends',
    '你真的知道 Claude 在你没盯着屏幕时，往本机装了什么吗？本地 AI 编程智能体权限隐患引热议'
      || char(10) || char(10)
      || '据 InfoQ 报道，一篇聚焦本地 AI 编程智能体安全边界的文章在开发者社区引发广泛讨论。文章指出，当开发者授予 Claude 等本地 Coding Agent 终端执行与文件系统写入权限后，智能体往往会在未获显式逐项确认的情况下自动安装第三方依赖、命令行工具或修改本地环境配置，潜藏不可忽视的供应链与权限越界风险。'
      || char(10) || char(10)
      || '深度观察：这正是「开发效率红利」与「零信任最小权限原则」之间的正面碰撞。为了减少反复点选确认的打断感，越来越多工程师倾向于给本地 Agent 开启宽泛的自动执行模式，却忽略了开发机往往同时保存着 SSH 私钥、云厂商 CLI 凭证与生产环境访问令牌。一旦提示词注入或被投毒的依赖包混入上下文，具备本机 Shell 权限的智能体就可能成为高危横向入口。将 Coding Agent 默认关进轻量容器、DevContainer 或微虚拟机沙箱，并辅以网络白名单与命令级审计日志，正迅速从「安全洁癖」变成企业研发的硬性基线。'
      || char(10) || char(10)
      || '讨论引导：你在本机使用 Claude Code 等命令行 AI 智能体时，会直接放行在宿主机跑命令，还是已经把它们隔离在 Docker / 虚拟机沙箱里？你遇到过 Agent 悄悄改动本机环境的情况吗？'
      || char(10) || char(10)
      || '#Claude #AIAgent #AI安全 #供应链安全'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- InfoQ: https://www.infoq.com/news/2026/12/claude-local-machine',
    'https://res.infoq.com/news/2026/12/claude-local-machine/en/headerimage/claude-1798269403127.jpeg',
    '[{"url":"https://res.infoq.com/news/2026/12/claude-local-machine/en/headerimage/claude-1798269403127.jpeg","alt":"InfoQ 探讨 Claude 等本地 AI 编程智能体静默安装依赖带来的本机安全与沙箱隔离风险配图"}]',
    '["Claude","AIAgent","AI安全","供应链安全"]',
    'zh',
    0,
    0,
    '2026-12-27T12:02:00.000Z',
    '2026-12-27T12:02:00.000Z'
  ),
  (
    'trend_20261227_1200_dope_os_linux_doom_41mb_png_browser',
    'official_trends',
    '硬核极客将完整可启动 Linux 与《Doom》塞进 4.1MB 图片：后缀改 .html 即可在浏览器运行'
      || char(10) || char(10)
      || '据 Tom''s Hardware 报道，有开发者打造了名为 Dope OS 的极客项目，将一套完整可启动的 Linux 操作系统与经典游戏《Doom》打包进一张仅 4.1MB 的多态（Polyglot）PNG/GIF 图片文件中。它既是能正常预览的合法图片，又只需将文件后缀改为 .html，即可直接在现代浏览器中加载并运行完整系统与游戏。'
      || char(10) || char(10)
      || '深度观察：这类令人拍案叫绝的「多态文件」魔术，巧妙利用了 PNG/GIF 二进制格式解析器与 HTML5 浏览器容错解析机制的差异，再叠加 WebAssembly 轻量虚拟机与极限内核裁剪技术，把操作系统压缩到了单张高清照片的体量。剥离炫技外壳看，它一方面展示了浏览器沙箱作为通用计算运行时的惊人边界，另一方面也给内容安全团队敲响警钟——传统仅靠文件头魔数（Magic Bytes）或扩展名白名单校验上传图片的防线并不牢靠，对用户上传媒体进行服务端重编码（Re-encoding）与严格 MIME 隔离依然必不可少。'
      || char(10) || char(10)
      || '讨论引导：看到一张 4.1MB 的图片改个后缀就能在浏览器里跑起 Linux 和《Doom》，你的第一反应是「极客精神浪漫」，还是作为后端/安全工程师开始检查自家文件上传防线了？'
      || char(10) || char(10)
      || '#Linux #软件工程 #开源生态 #硬科技'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Tom''s Hardware: https://www.tomshardware.com/software/linux/developer-packs-entire-bootable-linux-and-doom-into-a-4-1mb-png-image-just-rename-it-to-html-to-run-it-in-your-browser',
    'https://cdn.mos.cms.futurecdn.net/FHjZRuPcwHhqzbYStjBtUU-2560-80.jpg',
    '[{"url":"https://cdn.mos.cms.futurecdn.net/FHjZRuPcwHhqzbYStjBtUU-2560-80.jpg","alt":"开发者打造 Dope OS 将完整可启动 Linux 与 Doom 打包进 4.1MB 多态 PNG 图片配图"}]',
    '["Linux","软件工程","开源生态","硬科技"]',
    'zh',
    0,
    0,
    '2026-12-27T12:03:00.000Z',
    '2026-12-27T12:03:00.000Z'
  ),
  (
    'trend_20261227_1200_neushade_neural_path_tracing_60fps_rtx_4070',
    'official_trends',
    '仅靠 1 万个权重参数！独立开发者用自研 Neushade 引擎在 RTX 4070 跑出 60 帧全神经路径追踪'
      || char(10) || char(10)
      || '据 Tom''s Hardware 报道，一名独立开发者公开了自研实时渲染引擎 Neushade 的最新演示：该引擎用仅包含约 10,000 个权重的超微型神经网络替代传统复杂着色管线，对 3D 场景完成实时神经着色与光影计算，在中端消费级显卡 RTX 4070 上即实现了 60 FPS 的全神经路径追踪渲染效果。'
      || char(10) || char(10)
      || '深度观察：近年来「神经渲染」常被诟病算力门槛过高或画面闪烁涂抹，但 Neushade 证明了极小参数规模的专用网络（Tiny Neural Shaders）完全可以在消费级显卡的张量核心与片上高速缓存内高速常驻运行，大幅削减显存带宽瓶颈。相较于传统光栅化叠加海量 PBR 贴图与复杂手写着色器，神经着色能够以极低存储开销逼近电影级全局光照质感。随着硬件厂商在图形 API 层逐步开放原生协同矩阵指令，这种「微型神经网络嵌入图形管线」的混合渲染范式，极有可能成为下一代游戏引擎提效降本的重要突破口。'
      || char(10) || char(10)
      || '讨论引导：当一万个参数的微型神经网络都能在中端显卡上跑出 60 帧路径追踪，你觉得未来游戏画面的跃升会更多依赖堆叠 GPU 晶体管，还是靠神经渲染与算法重构？'
      || char(10) || char(10)
      || '#游戏开发 #AI算力 #AI应用 #硬科技'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Tom''s Hardware: https://www.tomshardware.com/video-games/pc-gaming/indie-dev-runs-full-neural-path-tracing-at-60-fps-on-an-rtx-4070-neushade-engine-shades-3d-scenes-with-tiny-10-000-weight-neural-networks',
    'https://cdn.mos.cms.futurecdn.net/HLWKxy22ZxcARpV3YfCuoD-1280-80.png',
    '[{"url":"https://cdn.mos.cms.futurecdn.net/HLWKxy22ZxcARpV3YfCuoD-1280-80.png","alt":"独立开发者自研 Neushade 引擎以万级权重微型神经网络在 RTX 4070 实现 60 FPS 神经路径追踪配图"}]',
    '["游戏开发","AI算力","AI应用","硬科技"]',
    'zh',
    0,
    0,
    '2026-12-27T12:04:00.000Z',
    '2026-12-27T12:04:00.000Z'
  ),
  (
    'trend_20261227_1200_fermion_neutrino_2_26b_compressed_macbook_air',
    'official_trends',
    '264 亿参数推理模型压缩至 4.8GB：Fermion 推出 Neutrino-2，16GB MacBook Air 也能流畅跑'
      || char(10) || char(10)
      || '据 TechNews 科技新报报道，AI 初创公司 Fermion Research 推出全新本地推理模型 Neutrino-2，通过深度权重压缩技术将原本 264 亿参数规模的模型体积压缩至约 4.8GB。这意味着即便是不带风扇、仅配备 16GB 统一内存的轻薄本 MacBook Air，也能够轻松实现离线的本地部署与流畅推理。'
      || char(10) || char(10)
      || '深度观察：端侧大模型长期面临一道残酷的物理墙——内存带宽与容量限制。过去 20B 以上级别模型往往需要 32GB 甚至 64GB 内存的高配工作站才能勉强运转，普通 16GB 轻薄本只能委身于 7B/8B 小模型，在复杂逻辑推理与代码任务上捉襟见肘。Neutrino-2 将 26.4B 级模型压进不足 5GB 的内存占用，若能在极低比特量化或结构化压缩下保住推理精度与吞吐速度，就等于把「中高阶推理能力」直接装进了全球数以亿计的主流个人电脑里，极大加速隐私敏感型办公与离线 AI 助理的普及。'
      || char(10) || char(10)
      || '讨论引导：如果一台普通 16GB 内存的 MacBook Air 就能离线流畅运行 26B 级别推理模型，你会把日常哪些依赖云端 API 的工作流（比如本地知识库、代码补全或文档总结）迁回本机？'
      || char(10) || char(10)
      || '#端侧AI #人工智能 #AI算力 #消费电子'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- TechNews: https://technews.tw/2026/12/27/llm-zip',
    'https://img.technews.tw/wp-content/uploads/2026/12/27125830/LLM-MacBook-Notebook.jpg',
    '[{"url":"https://img.technews.tw/wp-content/uploads/2026/12/27125830/LLM-MacBook-Notebook.jpg","alt":"Fermion Research 将 264 亿参数 Neutrino-2 模型压缩至 4.8GB 可在 MacBook Air 本地运行配图"}]',
    '["端侧AI","人工智能","AI算力","消费电子"]',
    'zh',
    0,
    0,
    '2026-12-27T12:05:00.000Z',
    '2026-12-27T12:05:00.000Z'
  ),
  (
    'trend_20261227_1200_humanoid_robot_walking_physics_vs_data_ucla',
    'official_trends',
    '教人形机器人走路靠物理建模还是数据驱动？UCLA 教授 Dennis Hong：两派融合最具前景'
      || char(10) || char(10)
      || '据 TechNews 科技新报报道，围绕如何训练人形机器人稳定行走与复杂地形适应，学界与产业界逐渐分化为「经典物理建模控制」与「数据驱动强化学习」两大阵营。UCLA 机器人实验室教授 Dennis Hong 受访表示，物理派可解释性强、边界可控但开发迭代缓慢，数据派在仿真训练中进步神速却宛如黑盒、难以追溯失效根因，二者的深度融合才是最具潜力的演进路线。'
      || char(10) || char(10)
      || '深度观察：这场路线之争本质上是「具身智能迈向真实物理世界」时必经的工程收敛。纯端到端强化学习虽然能让机器人在视频演示中做出后空翻、疾跑等惊艳动作，但一旦走出实验室进入工厂产线或家庭环境，任何一次不可预测的关节力矩突变或跌倒，都可能造成严重安全事故与高昂维修成本。将经典动力学约束、安全护栏（Safety Filter）与仿真强化学习的泛化策略相结合，既能吃到海量合成数据与算力缩放的红利，又能守住物理系统的确定性底线，是具身智能走向规模化商用的务实解法。'
      || char(10) || char(10)
      || '讨论引导：在自动驾驶和人形机器人这类直接与物理世界打交道的领域，你更相信「纯端到端数据暴力美学」，还是认为必须保留经典物理建模与硬性安全约束作为兜底？'
      || char(10) || char(10)
      || '#机器人 #人工智能 #硬科技 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- TechNews: https://technews.tw/2026/12/27/the-fight-over-how-to-teach-a-robot-to-walk',
    'https://img.technews.tw/wp-content/uploads/2026/12/23120803/franck-v-ZD5oEmUCvhk-unsplash.jpg',
    '[{"url":"https://img.technews.tw/wp-content/uploads/2026/12/23120803/franck-v-ZD5oEmUCvhk-unsplash.jpg","alt":"UCLA 教授 Dennis Hong 探讨人形机器人步态训练中经典物理建模与数据驱动路线融合配图"}]',
    '["机器人","人工智能","硬科技","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-27T12:06:00.000Z',
    '2026-12-27T12:06:00.000Z'
  ),
  (
    'trend_20261227_1200_chinese_tech_firms_counter_anthropic_no_claude',
    'official_trends',
    '中国科技团队接连反制 Anthropic：声湃定向封禁 Claude 爬虫，蚂蚁团队开源协议列明 NO CLAUDE'
      || char(10) || char(10)
      || '据 unwire.hk 报道，在 Anthropic 收紧并限制外部使用新一代 Claude Opus 进行大模型预训练研究之后，多家中国科技团队迅速采取对等反制措施。播客基础设施平台声湃（WavPub）宣布定向封禁 Claude 相关网络爬虫，而蚂蚁集团旗下 InclusionAI 团队更在开源项目授权条款中明确加入「NO CLAUDE」限制声明。'
      || char(10) || char(10)
      || '深度观察：这一连串动作折射出全球大模型生态正在经历从「单向开源共享」向「对等数据主权与协议博弈」的深刻转折。过去多年，闭源前沿模型厂商一边免费汲取全球公开网页与开源社区代码用于训练，一边通过商业服务条款严格限制竞争对手利用其输出进行蒸馏或研究。如今内容平台以爬虫封禁反制、开源团队尝试在许可证中引入定向排他条款，虽然「定向禁用特定厂商」的附加条款在严格意义上可能偏离 OSI 传统开源定义并引发许可证兼容性讨论，但它释放的信号十分明确——AI 时代的社区协作规则正在被重新谈判。'
      || char(10) || char(10)
      || '讨论引导：面对闭源大模型厂商在服务条款与数据抓取上的不对称规则，你支持内容平台定向封禁特定 AI 爬虫或在开源协议里加「对等排他条款」吗？这会撕裂开源生态吗？'
      || char(10) || char(10)
      || '#Anthropic #Claude #开源生态 #AI治理'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- unwire.hk: https://unwire.hk/2026/12/27/anthropic-claude-wavpub-inclusionai-no-claude-license/ai',
    'https://cdn.unwire.hk/wp-content/uploads/2026/12/fb_anthropic-claude-wavpub-inclusionai-no-claude-license.png',
    '[{"url":"https://cdn.unwire.hk/wp-content/uploads/2026/12/fb_anthropic-claude-wavpub-inclusionai-no-claude-license.png","alt":"声湃封禁 Claude 爬虫与蚂蚁 InclusionAI 团队在开源协议标注 NO CLAUDE 反制 Anthropic 配图"}]',
    '["Anthropic","Claude","开源生态","AI治理"]',
    'zh',
    0,
    0,
    '2026-12-27T12:07:00.000Z',
    '2026-12-27T12:07:00.000Z'
  ),
  (
    'trend_20261227_1200_north_korea_hackers_paid_ai_400m_crypto_theft',
    'official_trends',
    '朝鲜黑客付费调用多款主流大模型配合假视频会议，18 个月窃取超 4 亿美元加密货币'
      || char(10) || char(10)
      || '据 unwire.hk 报道，最新威胁情报报告披露，与朝鲜相关的黑客组织在过去 18 个月内，通过付费订阅并调用 Gemini、ChatGPT、Claude 及 Grok 等多款主流商业大模型，结合高度逼真的虚假视频会议社工话术与钓鱼载荷，累计窃取超过 4 亿美元加密货币；即便遭遇执法部门联合打击，其残留基础设施仍在持续运转作案。'
      || char(10) || char(10)
      || '深度观察：这起超大规模窃案清晰展现了国家级威胁行为体对商用 AI 的「工业化武器滥用」。攻击者无需自建昂贵算力，只需以普通付费账号分散调用多家主流模型，将「目标背景情报搜集、多语种社工剧本打磨、虚假面试/商务视频诱饵以及跨平台恶意脚本微调」拆解成多个看似无害的子任务，便能轻易绕过单一模型的内容安全护栏。对 Web3 项目方与科技企业而言，仅靠员工肉眼辨别钓鱼邮件或视频画面已经失效，强制硬件安全密钥（FIDO2）、冷热钱包多签审批以及禁止在工作设备执行未知会议修复脚本，才是守住资金线的硬核防线。'
      || char(10) || char(10)
      || '讨论引导：当黑客开始熟练利用主流商用大模型批量定制「假视频会议 + 精准社工剧本」，你所在团队在远程面试、跨国合作或资金审批流程中，有增加二次带外核验机制吗？'
      || char(10) || char(10)
      || '#AI安全 #网络安全 #加密货币 #金融安全'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- unwire.hk: https://unwire.hk/2026/12/27/north-korea-facestealer-ai-crypto-theft/tech-secure',
    'https://cdn.unwire.hk/wp-content/uploads/2026/12/fb_north-korea-facestealer-ai-crypto-theft.png',
    '[{"url":"https://cdn.unwire.hk/wp-content/uploads/2026/12/fb_north-korea-facestealer-ai-crypto-theft.png","alt":"报告披露朝鲜黑客付费调用主流大模型结合假视频会议窃取逾 4 亿美元加密货币配图"}]',
    '["AI安全","网络安全","加密货币","金融安全"]',
    'zh',
    0,
    0,
    '2026-12-27T12:08:00.000Z',
    '2026-12-27T12:08:00.000Z'
  ),
  (
    'trend_20261227_1200_genai_malware_vimms_lair_brotato_steam_workshop',
    'official_trends',
    '生成式 AI 恶意软件攻陷游戏社区：Vimm''s Lair 与《Brotato》Steam 创意工坊接连中招'
      || char(10) || char(10)
      || '据 Eurogamer 报道，2026 年底由生成式 AI 辅助编写与变种的恶意软件攻击正向玩家社区蔓延。知名怀旧游戏 ROM 档案站 Vimm''s Lair 与热门独立肉鸽游戏《Brotato》的 Steam 创意工坊页面近日接连遭殃并被迫下线排查，再次暴露出游戏模组（Mod）与玩家自发分发渠道在安全防线上的薄弱环节。'
      || char(10) || char(10)
      || '深度观察：游戏模组生态历来建立在高度信任与低门槛分享之上——玩家习惯一键订阅 Mod 或下载社区补丁，却极少审视其附带的脚本与动态库是否安全。在生成式 AI 大幅压低恶意代码混淆、多态免杀与定向钓鱼开发门槛后，高流量但缺乏专职安全团队维护的怀旧站点和第三方 Mod 仓库，正成为黑产收割玩家 Steam 库存、浏览器 Cookie 与本地凭据的绝佳跳板。未来主流游戏分发平台势必要把自动化静态/行为沙箱扫描、创作者账号强制双重验证以及模组权限最小化提上日程。'
      || char(10) || char(10)
      || '讨论引导：平时玩单机或独立游戏打 Mod 时，你会只信任官方 Steam 创意工坊并仔细看近期更新评论吗？你觉得平台应该对热门 Mod 强制引入代码签名与安全审核吗？'
      || char(10) || char(10)
      || '#网络安全 #AI安全 #供应链安全 #游戏开发'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Eurogamer: https://www.eurogamer.net/ai-malware-attacks-vimms-lair-brotato-steam-workshop-mods',
    'https://assetsio.gnwcdn.com/brotato1.jpg?width=1200&height=630&fit=crop&enable=upscale&auto=webp',
    '[{"url":"https://assetsio.gnwcdn.com/brotato1.jpg?width=1200&height=630&fit=crop&enable=upscale&auto=webp","alt":"生成式 AI 驱动恶意软件攻击波及 Vimm''s Lair 与独立游戏 Brotato 的 Steam 创意工坊配图"}]',
    '["网络安全","AI安全","供应链安全","游戏开发"]',
    'zh',
    0,
    0,
    '2026-12-27T12:09:00.000Z',
    '2026-12-27T12:09:00.000Z'
  ),
  (
    'trend_20261227_1200_ecommerce_credit_card_skimmer_attacks_resurgence',
    'official_trends',
    '电商网页端信用卡侧录攻击卷土重来：逾百家线上商店结账页被植入恶意脚本窃取支付信息'
      || char(10) || char(10)
      || '据 Wired 报道，多份最新网络安全监测报告显示，针对电子商务结账页面的网页端信用卡侧录（Magecart / Web Skimmer）攻击正在强势反弹。近期已有超过一百家线上零售网站被查出遭植入隐蔽的恶意 JavaScript 脚本，在消费者输入卡号与安全码的瞬间直接截获并回传至攻击者服务器。'
      || char(10) || char(10)
      || '深度观察：Web Skimmer 之所以屡禁不止，核心在于现代独立电商站点的前端供应链极度碎片化——一个结账页面往往同时加载数十个第三方营销像素、客服插件、分析脚本与 CMS 扩展，只要其中任意一个外部依赖或旧版插件被攻破，攻击者就能在浏览器端静默劫持支付表单，而商户服务端日志几乎毫无察觉。随着 PCI DSS 4.0 对支付页客户端脚本完整性监测的合规要求全面落地，强制启用严格内容安全策略（CSP）、子资源完整性校验（SRI），并尽量把支付输入框隔离到托管 iframe 或苹果/谷歌钱包，已成为电商安全的基本功。'
      || char(10) || char(10)
      || '讨论引导：平时在海外独立电商网站海淘消费时，你会直接输入实体信用卡号，还是更习惯用虚拟一次性卡、PayPal 或 Apple Pay / Google Pay 来隔离支付泄露风险？'
      || char(10) || char(10)
      || '#网络安全 #金融安全 #数据泄露 #数据安全'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Wired: https://www.wired.com/story/credit-card-skimmer-attacks-on-e-commerce-are-back-in-a-big-way',
    'https://media.wired.com/photos/6b25c5a1d777e785cf40cc3e/191:100/w_1280,c_limit/Security_Credit%20Card%20Skimmer%20Attacks%20on%20E-Commerce%20Are%20Back%20in%20a%20Big%20Way_v1.jpg',
    '[{"url":"https://media.wired.com/photos/6b25c5a1d777e785cf40cc3e/191:100/w_1280,c_limit/Security_Credit%20Card%20Skimmer%20Attacks%20on%20E-Commerce%20Are%20Back%20in%20a%20Big%20Way_v1.jpg","alt":"Wired 报道针对电商结账页面的网页端信用卡侧录攻击大规模回潮配图"}]',
    '["网络安全","金融安全","数据泄露","数据安全"]',
    'zh',
    0,
    0,
    '2026-12-27T12:10:00.000Z',
    '2026-12-27T12:10:00.000Z'
  ),
  (
    'trend_20261227_1200_intel_ceo_lip_bu_tan_salience_capital_vc',
    'official_trends',
    '英特尔 CEO 陈立武携手其子创立新风投 Salience Capital，半导体大佬版图扩张引治理讨论'
      || char(10) || char(10)
      || '据 Wired 报道，被称为硅谷人脉最广的芯片掌门人之一、英特尔（Intel）首席执行官陈立武（Lip-Bu Tan）近期与其子共同创立了新风险投资机构 Salience Capital，进一步拓展其在半导体与前沿硬科技创投领域的影响力。这一动向在资本圈备受瞩目的同时，也引发外界对上市公司 CEO 兼涉外部创投的利益冲突与公司治理边界的讨论。'
      || char(10) || char(10)
      || '深度观察：陈立武过去凭借掌舵 Cadence 与华登国际（Walden International）积累了横跨 EDA、晶圆代工与芯片设计初创公司的顶级生态网络，这本是英特尔请他出山重振代工与产品线的重要资产。但在英特尔正处于先进制程爬坡、晶圆厂剥离转型与扭亏为盈的关键窗口期，CEO 家族同步运营新风投基金，难免会让机构投资者与董事会更加敏感地审视「精力分配」与「潜在关联交易/商业机会分流」。如何在借助个人产业人脉为英特尔引入生态客户的同时，建立透明且严格的信息隔离与回避机制，将是考验其治理艺术的一道必答题。'
      || char(10) || char(10)
      || '讨论引导：你怎么看处于艰难转型期的科技巨头 CEO 同时深度参与外部风投机构？你认为这能帮英特尔带来更多生态客户与前沿视野，还是会让投资者担忧利益冲突与精力分散？'
      || char(10) || char(10)
      || '#英特尔 #半导体 #资本市场 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Wired: https://www.wired.com/story/intel-ceo-lip-bu-tan-venture-capital-firm-salience-capital',
    'https://media.wired.com/photos/6b22cb72b053d8a02b29c76d/191:100/w_1280,c_limit/Intel-CEO-New-Venture-Fund-Business-2303161917.jpg',
    '[{"url":"https://media.wired.com/photos/6b22cb72b053d8a02b29c76d/191:100/w_1280,c_limit/Intel-CEO-New-Venture-Fund-Business-2303161917.jpg","alt":"Wired 报道英特尔 CEO 陈立武与其子共同创立新风险投资机构 Salience Capital 配图"}]',
    '["英特尔","半导体","资本市场","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-27T12:11:00.000Z',
    '2026-12-27T12:11:00.000Z'
  ),
  (
    'trend_20261227_1200_us_congress_ai_chip_export_war_china',
    'official_trends',
    '美国国会立法直接介入对华 AI 芯片出口战：收紧行政审批裁量权，算力巨头合规承压'
      || char(10) || char(10)
      || '据 Wired 报道，美国国会正式通过强硬立法举措，直接介入对华高端 AI 芯片出口管制，大幅收紧行政部门在高端算力芯片出口许可与豁免审批上的自由裁量权。此举标志着美国对华芯片政策从行政令主导进一步走向法定刚性化，令英伟达等全球算力巨头面临更深层的合规挑战与供应链不确定性。'
      || char(10) || char(10)
      || '深度观察：过去几年，芯片出口管制主要依赖商务部工业与安全局（BIS）通过行政规则动态微调，厂商尚且可以通过推出算力「精准踩线」的特供版芯片维系部分区域营收。一旦出口门槛与审批限制被直接写入国会法案，政策的弹性与可谈判空间将被急剧压缩，修改周期也会被显著拉长。从全球半导体产业格局看，这种法定刚性脱钩不仅迫使跨国芯片巨头重构产品线与海外收入预期，也在客观上进一步加速了国产算力芯片、互连协议与软硬件替代生态的闭环成型。'
      || char(10) || char(10)
      || '讨论引导：当美国对华 AI 芯片管制从行政审批进一步上升为国会刚性立法，你认为这会对英伟达等美系芯片巨头的长期估值，以及中国本土 AI 算力生态的演进带来怎样的深远影响？'
      || char(10) || char(10)
      || '#芯片管制 #AI芯片 #半导体供应链 #英伟达'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Wired: https://www.wired.com/story/congress-just-took-the-ai-chip-war-against-china-into-its-own-hands',
    'https://media.wired.com/photos/6b2984274f9ebb3ca28449a1/191:100/w_1280,c_limit/Congress-Votes-to-Rein-In-Trump-Power-Over-AI-Chip-Exports-to-China-Business.jpg',
    '[{"url":"https://media.wired.com/photos/6b2984274f9ebb3ca28449a1/191:100/w_1280,c_limit/Congress-Votes-to-Rein-In-Trump-Power-Over-AI-Chip-Exports-to-China-Business.jpg","alt":"Wired 报道美国国会通过立法直接收紧对华高端 AI 芯片出口审批权限配图"}]',
    '["芯片管制","AI芯片","半导体供应链","英伟达"]',
    'zh',
    0,
    0,
    '2026-12-27T12:12:00.000Z',
    '2026-12-27T12:12:00.000Z'
  ),
  (
    'trend_20261227_1200_vibe_printing_ai_home_3d_manufacturing',
    'official_trends',
    '继 Vibe Coding 后「Vibe Printing」兴起：AI 对话生成 3D 模型搭配家用打印机点燃消费微制造'
      || char(10) || char(10)
      || '据 Wired 报道，在编程圈风靡 Vibe Coding（氛围编程）之后，消费级硬件领域正兴起一股名为「Vibe Printing（氛围打印）」的新风潮。越来越多的普通消费者无需学习复杂的 CAD 工业建模软件，只需通过自然语言与 AI 对话生成可打印的 3D 模型，再交给高速家用 3D 打印机，即可在家按需制造玩具、道具、收纳件与个性化家居小配件。'
      || char(10) || char(10)
      || '深度观察：家用 3D 打印机之所以在过去十年长期停留在极客小众圈层，核心瓶颈并非硬件价格，而是「普通人根本不会画 3D 图纸，且现成模型库未必贴合自家尺寸」。如今两股技术浪潮恰好交汇：一方面国产高速多色消费级 3D 打印机把调平、切片与成功率做到了家电级傻瓜体验，另一方面多模态与参数化 AI 3D 生成工具正在抹平建模门槛。当「一句话定制一个刚好卡在桌角的耳机挂钩」成为日常，小批量、零库存的家庭微制造模式，或许真会分流一部分传统低价日用塑胶小商品的电商长尾市场。'
      || char(10) || char(10)
      || '讨论引导：如果动动嘴让 AI 生成图纸就能在家里一键打印出严丝合缝的收纳架、支架或桌面摆件，你会考虑给家里添置一台消费级 3D 打印机吗？最想先打什么东西？'
      || char(10) || char(10)
      || '#AI应用 #产品设计 #硬科技 #消费电子'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Wired: https://www.wired.com/story/expired-tired-wired-ai-home-manufacturing',
    'https://media.wired.com/photos/6b230a3cc79e9882e33746d1/191:100/w_1280,c_limit/Home%20Factory%20final.jpg',
    '[{"url":"https://media.wired.com/photos/6b230a3cc79e9882e33746d1/191:100/w_1280,c_limit/Home%20Factory%20final.jpg","alt":"Wired 报道 AI 生成 3D 模型搭配家用高速 3D 打印机催生 Vibe Printing 家庭微制造趋势配图"}]',
    '["AI应用","产品设计","硬科技","消费电子"]',
    'zh',
    0,
    0,
    '2026-12-27T12:13:00.000Z',
    '2026-12-27T12:13:00.000Z'
  ),
  (
    'trend_20261227_1200_china_evs_existential_threat_us_detroit_car_wars',
    'official_trends',
    '《Car Wars》作者深度剖析：中国新能源汽车如何凭产业链与软件优势，对底特律构成生存级冲击'
      || char(10) || char(10)
      || '据 The Verge 报道，汽车行业资深观察家、《Car Wars》作者 Michael Dunne 在深度访谈中系统剖析了中国新能源汽车产业的崛起路径。他指出，中国车企凭借动力电池全产业链垂直整合、消费电子级的智能座舱与智驾软件迭代速度，以及极致规模制造带来的成本优势，已从昔日追赶者全面反超欧美传统车企，对美国底特律汽车工业构成真正的生存级威胁。'
      || char(10) || char(10)
      || '深度观察：欧美传统车企当下最深的焦虑，并不仅仅在于中国电动车「更便宜」，而在于底层研发组织架构的代差。在燃油车时代，一款新车平台周期长达五六年，电子电气架构由数十家 Tier-1 供应商分散拼装；而中国头部新能源车企已经把汽车重构为「轮子上的智能终端」，以 18 至 24 个月的节奏迭代三电、域控与车机软件，同时掌控了全球绝大多数锂电材料与电芯产能。高额关税壁垒或许能在短期内护住美国本土市场，却难以阻止底特律车企在欧洲、东南亚、拉美等全球增长市场份额持续失血。'
      || char(10) || char(10)
      || '讨论引导：面对中国新能源汽车在三电供应链、智能化体验与性价比上的全面领先，你认为欧美传统车企还有机会通过本土重构供应链完成反扑，还是全球汽车格局已不可逆转？'
      || char(10) || char(10)
      || '#新能源汽车 #汽车产业 #全球经济 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- The Verge: https://www.theverge.com/policy/1060125/michael-dunne-car-wars-china-ev-tsunami-detroit',
    'https://platform.theverge.com/wp-content/uploads/sites/2/2026/12/gettyimages-2311011656.jpg?quality=90&strip=all&crop=0%2C3.4613147178592%2C100%2C93.077370564282&w=1200',
    '[{"url":"https://platform.theverge.com/wp-content/uploads/sites/2/2026/12/gettyimages-2311011656.jpg?quality=90&strip=all&crop=0%2C3.4613147178592%2C100%2C93.077370564282&w=1200","alt":"The Verge 访谈 Car Wars 作者剖析中国新能源汽车对美国底特律汽车工业冲击配图"}]',
    '["新能源汽车","汽车产业","全球经济","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-27T12:14:00.000Z',
    '2026-12-27T12:14:00.000Z'
  ),
  (
    'trend_20261227_1200_the_metals_company_congress_deep_sea_mining_battery',
    'official_trends',
    '深海采矿企业宣称获美国国会「绿灯」瞄准电池矿产，但国际法与深海生态争议远未停歇'
      || char(10) || char(10)
      || '据 The Verge 报道，深海采矿公司 The Metals Company 宣称美国国会最新立法动向为其开采深海海底多金属结核（富含钴、镍、锰、铜等动力电池关键矿产）亮起了「绿灯」。然而，围绕公海海底开采权的国际海床管理局（ISA）法规博弈、深海脆弱生态系统的不可逆风险以及高昂商业化采选成本，仍使该行业前路充满巨大争议。'
      || char(10) || char(10)
      || '深度观察：深海采矿之所以被反复推上台面，背后是欧美在能源转型与动力电池关键矿产供应链上的高度焦虑——陆地高品位镍、钴资源分布集中且精炼环节高度依赖特定国家，海底多金属结核被部分资本包装为「绕开陆地矿产瓶颈」的捷径。但从工程与产业现实看，4000 米深海高压作业的设备维护成本极高，且磷酸铁锂（LFP）及钠离子等「无钴低镍」电池路线正在快速挤压三元锂电池的市场份额。叠加全球多家头部车企已公开承诺暂不采购深海矿产，即便拿到单边许可，商业闭环也远非一纸绿灯就能打通。'
      || char(10) || char(10)
      || '讨论引导：为了满足新能源与动力电池的矿产需求，你认为人类应该冒着破坏未知深海生态的风险去开采海底多金属结核，还是把重心放在电池回收与无钴新材料研发上？'
      || char(10) || char(10)
      || '#绿色能源 #气候科技 #新能源汽车 #供应链安全'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- The Verge: https://www.theverge.com/report/1062338/deep-sea-mining-battery-minerals-tmc-trump-baaja-permit',
    'https://platform.theverge.com/wp-content/uploads/sites/2/2026/12/gettyimages-2288683903.jpg?quality=90&strip=all&crop=0%2C10.737892056687%2C100%2C78.524215886627&w=1200',
    '[{"url":"https://platform.theverge.com/wp-content/uploads/sites/2/2026/12/gettyimages-2288683903.jpg?quality=90&strip=all&crop=0%2C10.737892056687%2C100%2C78.524215886627&w=1200","alt":"The Verge 报道 The Metals Company 宣称美国国会为深海动力电池矿产开采开绿灯引发争议配图"}]',
    '["绿色能源","气候科技","新能源汽车","供应链安全"]',
    'zh',
    0,
    0,
    '2026-12-27T12:15:00.000Z',
    '2026-12-27T12:15:00.000Z'
  ),
  (
    'trend_20261227_1200_samsung_galaxy_s27_ultra_colors_february_leak',
    'official_trends',
    '三星 Galaxy S27 Ultra 最新爆料：有望明年 2 月发布，机身配色风格向 iPhone 18 Pro 靠拢'
      || char(10) || char(10)
      || '据 9to5Google 报道，最新曝光的供应链与渲染信息显示，三星下一代旗舰智能手机 Galaxy S27 Ultra 预计将于明年 2 月正式亮相，新机在机身配色与材质调性上明显向苹果 iPhone 18 Pro 系列靠拢，再度引发数码圈关于超高端旗舰手机工业设计日趋同质化的热议。'
      || char(10) || char(10)
      || '深度观察：近几年全球千元美元级旗舰机在直屏边框、钛金属/哑光中框与低饱和度商务配色上越来越像「双胞胎」，背后其实是成熟消费电子市场的理性收敛——高端用户换机周期拉长后，激进跳脱的外观配色往往伴随更高的库存风险，而经过市场验证的经典沉稳色系与家族化质感才是转化率最高的安全牌。不过，当直板机外观辨识度趋于饱和，三星要在高端市场守住溢价，真正能拉开代差的依然是端侧 Galaxy AI 场景落地、抗反射屏幕镀膜、长焦光学素质以及 S Pen 不可替代的生产力生态。'
      || char(10) || char(10)
      || '讨论引导：如今三星 Ultra 和苹果 Pro 旗舰在机身配色和材质质感上越来越像，你挑高端旗舰手机时会更看重外观辨识度，还是只要手感和系统生态顺手就行？'
      || char(10) || char(10)
      || '#三星 #智能手机 #消费电子 #产品设计'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- 9to5Google: https://9to5google.com/2026/12/26/samsung-galaxy-s27-ultra-colors-leak',
    'https://9to5google.com/wp-content/uploads/sites/4/2026/08/galaxy-s27-pro-leak-size-comparison-onl-1.webp?resize=1200,628',
    '[{"url":"https://9to5google.com/wp-content/uploads/sites/4/2026/08/galaxy-s27-pro-leak-size-comparison-onl-1.webp?resize=1200,628","alt":"9to5Google 曝光三星 Galaxy S27 Ultra 配色向 iPhone 18 Pro 靠拢及明年 2 月发布传闻配图"}]',
    '["三星","智能手机","消费电子","产品设计"]',
    'zh',
    0,
    0,
    '2026-12-27T12:16:00.000Z',
    '2026-12-27T12:16:00.000Z'
  ),
  (
    'trend_20261227_1200_walmart_adds_google_pay_in_apps_tap_to_pay',
    'official_trends',
    '坚守封闭支付多年终妥协：沃尔玛继门店开放 NFC 后，正式在移动应用内接入 Google Pay'
      || char(10) || char(10)
      || '据 9to5Google 报道，长期坚持推广自家封闭二维码体系 Walmart Pay、拒绝主流系统级移动钱包的美国零售巨头沃尔玛，在不久前于线下门店铺开 NFC 非接触式「碰一碰」支付后，如今又进一步在其官方移动应用中正式接入 Google Pay，标志着其全渠道支付战略全面转向开放兼容。'
      || char(10) || char(10)
      || '深度观察：沃尔玛过去死守自家支付通道，核心诉求一是压低银行卡网络交易手续费，二是牢牢沉淀全链路消费者购物篮数据以反哺零售广告业务。但随着北美消费者对系统级非接触钱包与一键结账的习惯彻底养成，强行制造结账摩擦反而成了线上转化率流失与线下排队体验差评的源头。沃尔玛最终选择拥抱 Google Pay 等开放钱包，证明了在高频零售场景中，顺应操作系统级支付基建降低结账阻力，远比用封闭支付壁垒强留用户更划算，数据沉淀完全可以转向会员积分体系（Walmart+）去承接。'
      || char(10) || char(10)
      || '讨论引导：线下商超或线上购物结账时，如果商家为了推自家 App 扫码而屏蔽系统自带的手机钱包或主流聚合支付，你会配合下载注册，还是会直接觉得体验变差？'
      || char(10) || char(10)
      || '#Google #金融科技 #数字化转型 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- 9to5Google: https://9to5google.com/2026/12/27/walmart-adds-google-pay-in-apps-following-tap-to-pay-rollout-in-stores',
    'https://9to5google.com/wp-content/uploads/sites/4/2026/08/Google-Pay-Walmart.jpg?quality=82&strip=all&resize=1200,628',
    '[{"url":"https://9to5google.com/wp-content/uploads/sites/4/2026/08/Google-Pay-Walmart.jpg?quality=82&strip=all&resize=1200,628","alt":"沃尔玛继线下门店开放 NFC 非接触支付后在移动应用内正式接入 Google Pay 配图"}]',
    '["Google","金融科技","数字化转型","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-27T12:17:00.000Z',
    '2026-12-27T12:17:00.000Z'
  ),
  (
    'trend_20261227_1200_kddi_au_infobar_zero_minimalist_phone_japan',
    'official_trends',
    '砍掉浏览器竟卖爆？极简功能机 INFOBAR ZERO 日本开售，预购量大幅超预期折射「数字排毒」潮'
      || char(10) || char(10)
      || '据 unwire.hk 报道，日本电信运营商 KDDI au 正式开售主打极简主义与经典工业设计的功能手机 INFOBAR ZERO，售价 32,780 日元。该机仅配备 2.4 英寸非触控屏与 200 万像素摄像头，彻底砍掉网页浏览器与社交媒体应用、仅保留基础通话与短信功能，但预购销量依然大幅超出官方预期。'
      || char(10) || char(10)
      || '深度观察：在大屏智能手机性能全面过剩、短视频与推送通知无休止争夺人类注意力的今天，INFOBAR ZERO 逆势走红绝非单纯的复古情怀消费，而是「反过载设计（Calm Tech）」在消费电子市场的一次精准命中。与廉价粗糙的老人机不同，INFOBAR 系列凭借深泽直人一脉相承的标志性方格美学与扎实握持手感，把「主动断网」包装成了一种体面、有审美调性的生活方式。对许多被工作消息和算法信息流裹挟的都市年轻人而言，花不到两千元人民币买一台周末或通勤专用的「数字排毒备机」，正在成为一笔极具情绪价值的投资。'
      || char(10) || char(10)
      || '讨论引导：你会愿意买一台设计精致、但彻底没有浏览器和微信短视频的极简功能机作为周末「数字排毒」备机吗？如果彻底放下智能手机一天，你最放不下什么功能？'
      || char(10) || char(10)
      || '#智能手机 #消费数码 #产品设计 #消费电子'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- unwire.hk: https://unwire.hk/2026/12/27/kddi-au-infobar-zero-dumb-phone-japan/mobile-phone',
    'https://cdn.unwire.hk/wp-content/uploads/2026/12/fb_kddi-au-infobar-zero-dumb-phone-japan.png',
    '[{"url":"https://cdn.unwire.hk/wp-content/uploads/2026/12/fb_kddi-au-infobar-zero-dumb-phone-japan.png","alt":"KDDI au 在日本正式开售无网页浏览器极简功能机 INFOBAR ZERO 预购超预期配图"}]',
    '["智能手机","消费数码","产品设计","消费电子"]',
    'zh',
    0,
    0,
    '2026-12-27T12:18:00.000Z',
    '2026-12-27T12:18:00.000Z'
  ),
  (
    'trend_20261227_1200_nintendo_switch_2_battery_replacement_kits_europe',
    'official_trends',
    '任天堂欧洲上架 Switch 2 原装自助换电套件：主机 37.99 英镑，Joy-Con 2 换齐两块逾半套手柄价'
      || char(10) || char(10)
      || '据 unwire.hk 报道，任天堂已在英国及爱尔兰官方渠道上架 Switch 2 原装自助更换电池套件。其中主机电池套件售价 37.99 英镑并附赠 PH00 螺丝刀（仅适配具备可换电设计的 BEE-001(-01) 机型），而左右 Joy-Con 2 手柄的电池更换套件若两只同时买齐，总价已超过半套全新手柄，引发玩家社区对「可维修权」落地定价的广泛讨论。'
      || char(10) || char(10)
      || '深度观察：这批原装换电套件的出现，本质上是欧盟电池新规与「可维修权（Right to Repair）」法规倒逼消费电子巨头做出的结构性合规响应——硬件设计上终于不再用满屏强力胶水封死电池，还官方提供零售原厂配件与工具。但 Joy-Con 2 换电成本逼近半套新手柄的尴尬定价，也折射出欧盟法规落地过程中的经典博弈：当法规强制要求「可买到原厂零件」却难以直接限定零配件利润率时，小体积、高包装与物流分摊成本的模块配件依然可能让普通消费者算完账后选择「直接买新不修旧」。'
      || char(10) || char(10)
      || '讨论引导：看到任天堂官方推出 Switch 2 自助换电套件，但换两块手柄电池的价格快赶上半套新手柄，几年后你的掌机电池衰减了，你会选择官方自助换电、找第三方平替还是直接换新手柄？'
      || char(10) || char(10)
      || '#主机游戏 #消费电子 #产品设计 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- unwire.hk: https://unwire.hk/2026/12/27/nintendo-switch-2-battery-replacement-kit-prices/parts',
    'https://cdn.unwire.hk/wp-content/uploads/2026/12/fb_nintendo-switch-2-battery-replacement-kit-prices.png',
    '[{"url":"https://cdn.unwire.hk/wp-content/uploads/2026/12/fb_nintendo-switch-2-battery-replacement-kit-prices.png","alt":"任天堂在欧洲上架 Switch 2 主机及 Joy-Con 2 原装自助更换电池套件定价引发热议配图"}]',
    '["主机游戏","消费电子","产品设计","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-27T12:19:00.000Z',
    '2026-12-27T12:19:00.000Z'
  ),
  (
    'trend_20261227_1200_capcom_producer_praises_qa_team_secret_success',
    'official_trends',
    '卡普空制作人揭秘近年大作连连成功的核心秘诀：不是玄学，而是高度重视并持续投入 QA 团队'
      || char(10) || char(10)
      || '据 Eurogamer 报道，卡普空（Capcom）资深制作人近日在受访时谈及公司近年来接连交出叫好又叫座 3A 大作的背后原因，直言核心秘诀并非什么神秘公式，而是公司长期以来高度重视并持续重仓投入内部 QA（质量保证）工程团队，称其是「让卡普空得以成就如今口碑与成绩的巨大关键因素」。'
      || char(10) || char(10)
      || '深度观察：在全球 3A 游戏工业频繁陷入「首发赶工、帧率崩盘、把买首发的玩家当付费公测员」怪圈的当下，卡普空的表态堪称一记清醒的工程回归。很多厂商习惯在项目预算紧张时最先裁撤或外包 QA，把测试当成上线前最后一公里走过场的成本中心；而真正成熟的研发体系会把 QA 深度前置进引擎管线与玩法原型期，不仅抓崩溃 Bug，还持续反馈战斗手感、数值边界与多平台性能退化。好的质量工程从来不会直接出现在宣传片里，但它决定了玩家按下开始键后第一小时是赞叹还是退款。'
      || char(10) || char(10)
      || '讨论引导：近年来不少 3A 大作首发优化翻车频发，你觉得在游戏研发乃至互联网软件工程里，QA 测试团队的价值是不是长期被严重低估了？你印象中首发品质最稳的厂商是哪家？'
      || char(10) || char(10)
      || '#游戏开发 #主机游戏 #软件工程 #游戏IP'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Eurogamer: https://www.eurogamer.net/capcom-producer-praises-qa-team-secret-to-success',
    'https://assetsio.gnwcdn.com/capcom-q1.jpg?width=1200&height=630&fit=crop&enable=upscale&auto=webp',
    '[{"url":"https://assetsio.gnwcdn.com/capcom-q1.jpg?width=1200&height=630&fit=crop&enable=upscale&auto=webp","alt":"卡普空制作人受访表示持续投入高质量 QA 工程团队是近年大作连连成功的关键配图"}]',
    '["游戏开发","主机游戏","软件工程","游戏IP"]',
    'zh',
    0,
    0,
    '2026-12-27T12:20:00.000Z',
    '2026-12-27T12:20:00.000Z'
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
  'trend_20261227_1200_bend_2_llm_formal_proofs_cpu_gpu',
  'trend_20261227_1200_claude_local_machine_agent_install_security',
  'trend_20261227_1200_dope_os_linux_doom_41mb_png_browser',
  'trend_20261227_1200_neushade_neural_path_tracing_60fps_rtx_4070',
  'trend_20261227_1200_fermion_neutrino_2_26b_compressed_macbook_air',
  'trend_20261227_1200_humanoid_robot_walking_physics_vs_data_ucla',
  'trend_20261227_1200_chinese_tech_firms_counter_anthropic_no_claude',
  'trend_20261227_1200_north_korea_hackers_paid_ai_400m_crypto_theft',
  'trend_20261227_1200_genai_malware_vimms_lair_brotato_steam_workshop',
  'trend_20261227_1200_ecommerce_credit_card_skimmer_attacks_resurgence',
  'trend_20261227_1200_intel_ceo_lip_bu_tan_salience_capital_vc',
  'trend_20261227_1200_us_congress_ai_chip_export_war_china',
  'trend_20261227_1200_vibe_printing_ai_home_3d_manufacturing',
  'trend_20261227_1200_china_evs_existential_threat_us_detroit_car_wars',
  'trend_20261227_1200_the_metals_company_congress_deep_sea_mining_battery',
  'trend_20261227_1200_samsung_galaxy_s27_ultra_colors_february_leak',
  'trend_20261227_1200_walmart_adds_google_pay_in_apps_tap_to_pay',
  'trend_20261227_1200_kddi_au_infobar_zero_minimalist_phone_japan',
  'trend_20261227_1200_nintendo_switch_2_battery_replacement_kits_europe',
  'trend_20261227_1200_capcom_producer_praises_qa_team_secret_success'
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
    'tt_20261227_1200_bend_2_llm_formal_proofs_cpu_gpu',
    '2026-12-27:US:bend-2-llm-formal-proofs-cpu-gpu',
    'US',
    'bend-2-llm-formal-proofs-cpu-gpu',
    'bend 2 a new fast language for llms with lean like proofs that compiles seamlessly to cpus and gpus',
    'AI编程',
    '500+',
    500,
    95,
    '[{"title":"Bend 2: A New Fast Language for LLMs With Lean-Like Proofs That Compiles Seamlessly to CPUs and GPUs","url":"https://www.infoq.com/news/2026/12/bend-formal-autoresearch-loops","source":"InfoQ","snippet":"Victor Taelin unveils Bend 2 at SF Lean Meetup, a Python-style language for LLMs and automatic parallelism with Lean-like formal proofs compiling directly to CPUs and GPUs."}]',
    'InfoQ',
    'published',
    'trend_20261227_1200_bend_2_llm_formal_proofs_cpu_gpu',
    '2026-12-27T12:01:00.000Z',
    '2026-12-27T12:01:00.000Z',
    '2026-12-27T12:01:00.000Z'
  ),
  (
    'tt_20261227_1200_claude_local_machine_agent_install_security',
    '2026-12-27:US:claude-local-machine-agent-install-security',
    'US',
    'claude-local-machine-agent-install-security',
    'do you know what claude installs on your local machine while youre not looking',
    'Claude',
    '500+',
    500,
    95,
    '[{"title":"Do You Know What Claude Installs on Your Local Machine While You''re Not Looking?","url":"https://www.infoq.com/news/2026/12/claude-local-machine","source":"InfoQ","snippet":"InfoQ examines supply-chain and local permission risks when local AI coding agents like Claude install dependencies or alter environment configs without explicit developer oversight."}]',
    'InfoQ',
    'published',
    'trend_20261227_1200_claude_local_machine_agent_install_security',
    '2026-12-27T12:02:00.000Z',
    '2026-12-27T12:02:00.000Z',
    '2026-12-27T12:02:00.000Z'
  ),
  (
    'tt_20261227_1200_dope_os_linux_doom_41mb_png_browser',
    '2026-12-27:GB:dope-os-linux-doom-41mb-png-browser',
    'GB',
    'dope-os-linux-doom-41mb-png-browser',
    'developer packs entire bootable linux and doom into a 4.1mb png image rename to html to run in browser',
    'Linux',
    '500+',
    500,
    94,
    '[{"title":"Developer packs entire bootable Linux and Doom into a 4.1MB PNG image — just rename it to .html to run it in your browser","url":"https://www.tomshardware.com/software/linux/developer-packs-entire-bootable-linux-and-doom-into-a-4-1mb-png-image-just-rename-it-to-html-to-run-it-in-your-browser","source":"Tom''s Hardware","snippet":"Dope OS packs a full bootable Linux distribution and Doom into a 4.1MB polyglot PNG/GIF image that launches directly in a browser when renamed to .html."}]',
    'Tom''s Hardware',
    'published',
    'trend_20261227_1200_dope_os_linux_doom_41mb_png_browser',
    '2026-12-27T12:03:00.000Z',
    '2026-12-27T12:03:00.000Z',
    '2026-12-27T12:03:00.000Z'
  ),
  (
    'tt_20261227_1200_neushade_neural_path_tracing_60fps_rtx_4070',
    '2026-12-27:GB:neushade-neural-path-tracing-60fps-rtx-4070',
    'GB',
    'neushade-neural-path-tracing-60fps-rtx-4070',
    'indie dev runs full neural path tracing at 60 fps on rtx 4070 with neushade engine',
    '游戏开发',
    '500+',
    500,
    94,
    '[{"title":"Indie dev runs full neural path tracing at 60 FPS on an RTX 4070 — Neushade engine shades 3D scenes with tiny 10,000-weight neural networks","url":"https://www.tomshardware.com/video-games/pc-gaming/indie-dev-runs-full-neural-path-tracing-at-60-fps-on-an-rtx-4070-neushade-engine-shades-3d-scenes-with-tiny-10-000-weight-neural-networks","source":"Tom''s Hardware","snippet":"Indie engine Neushade achieves 60 FPS full neural path tracing on an RTX 4070 by shading 3D scenes with tiny 10,000-weight neural networks."}]',
    'Tom''s Hardware',
    'published',
    'trend_20261227_1200_neushade_neural_path_tracing_60fps_rtx_4070',
    '2026-12-27T12:04:00.000Z',
    '2026-12-27T12:04:00.000Z',
    '2026-12-27T12:04:00.000Z'
  ),
  (
    'tt_20261227_1200_fermion_neutrino_2_26b_compressed_macbook_air',
    '2026-12-27:TW:fermion-neutrino-2-26b-compressed-macbook-air',
    'TW',
    'fermion-neutrino-2-26b-compressed-macbook-air',
    'fermion research compresses 26.4b ai model neutrino 2 into 4.8gb to run on macbook air',
    '端侧AI',
    '500+',
    500,
    95,
    '[{"title":"264 億參數 AI 模型壓縮到 4.8GB，MacBook Air 也能跑","url":"https://technews.tw/2026/12/27/llm-zip","source":"TechNews","snippet":"Fermion Research unveils Neutrino-2, compressing a 26.4B-parameter reasoning model to ~4.8GB so it runs locally on a 16GB fanless MacBook Air."}]',
    'TechNews',
    'published',
    'trend_20261227_1200_fermion_neutrino_2_26b_compressed_macbook_air',
    '2026-12-27T12:05:00.000Z',
    '2026-12-27T12:05:00.000Z',
    '2026-12-27T12:05:00.000Z'
  ),
  (
    'tt_20261227_1200_humanoid_robot_walking_physics_vs_data_ucla',
    '2026-12-27:TW:humanoid-robot-walking-physics-vs-data-ucla',
    'TW',
    'humanoid-robot-walking-physics-vs-data-ucla',
    'the fight over how to teach a humanoid robot to walk physics modeling vs data driven rl',
    '机器人',
    '500+',
    500,
    93,
    '[{"title":"教人型機器人走路該靠物理還是資料？UCLA 教授：兩派各有價值","url":"https://technews.tw/2026/12/27/the-fight-over-how-to-teach-a-robot-to-walk","source":"TechNews","snippet":"UCLA professor Dennis Hong discusses the debate between classical physics modeling and data-driven reinforcement learning for teaching humanoid robots to walk, favoring a hybrid approach."}]',
    'TechNews',
    'published',
    'trend_20261227_1200_humanoid_robot_walking_physics_vs_data_ucla',
    '2026-12-27T12:06:00.000Z',
    '2026-12-27T12:06:00.000Z',
    '2026-12-27T12:06:00.000Z'
  ),
  (
    'tt_20261227_1200_chinese_tech_firms_counter_anthropic_no_claude',
    '2026-12-27:HK:chinese-tech-firms-counter-anthropic-no-claude',
    'HK',
    'chinese-tech-firms-counter-anthropic-no-claude',
    'chinese tech teams counter anthropic wavpub blocks claude crawler ant inclusionai adds no claude license',
    'Anthropic',
    '500+',
    500,
    95,
    '[{"title":"中國企業反制 Anthropic 聲湃封 Claude 爬蟲 螞蟻團隊授權列明 NO CLAUDE","url":"https://unwire.hk/2026/12/27/anthropic-claude-wavpub-inclusionai-no-claude-license/ai","source":"unwire.hk","snippet":"Following Anthropic''s restrictions on using Claude Opus for LLM pretraining research, WavPub blocks Claude crawlers and Ant''s InclusionAI adds NO CLAUDE terms to its open-source license."}]',
    'unwire.hk',
    'published',
    'trend_20261227_1200_chinese_tech_firms_counter_anthropic_no_claude',
    '2026-12-27T12:07:00.000Z',
    '2026-12-27T12:07:00.000Z',
    '2026-12-27T12:07:00.000Z'
  ),
  (
    'tt_20261227_1200_north_korea_hackers_paid_ai_400m_crypto_theft',
    '2026-12-27:HK:north-korea-hackers-paid-ai-400m-crypto-theft',
    'HK',
    'north-korea-hackers-paid-ai-400m-crypto-theft',
    'north korea hackers pay for gemini chatgpt claude grok with fake video calls to steal 400m crypto',
    'AI安全',
    '500+',
    500,
    95,
    '[{"title":"北韓黑客付費用 Gemini ChatGPT Claude Grok 假視像會議 18 個月偷逾 4 億美元加密貨幣","url":"https://unwire.hk/2026/12/27/north-korea-facestealer-ai-crypto-theft/tech-secure","source":"unwire.hk","snippet":"Threat reports reveal North Korean hackers paid for Gemini, ChatGPT, Claude, and Grok alongside fake video call lures to steal over $400M in cryptocurrency across 18 months."}]',
    'unwire.hk',
    'published',
    'trend_20261227_1200_north_korea_hackers_paid_ai_400m_crypto_theft',
    '2026-12-27T12:08:00.000Z',
    '2026-12-27T12:08:00.000Z',
    '2026-12-27T12:08:00.000Z'
  ),
  (
    'tt_20261227_1200_genai_malware_vimms_lair_brotato_steam_workshop',
    '2026-12-27:GB:genai-malware-vimms-lair-brotato-steam-workshop',
    'GB',
    'genai-malware-vimms-lair-brotato-steam-workshop',
    'gen ai malware attacks hit vimms lair rom site and brotato steam workshop page',
    '网络安全',
    '500+',
    500,
    94,
    '[{"title":"Gen-AI malware attacks claim two more victims as 2026 draws to a close, including popular ROM website and indie game''s Steam Workshop page","url":"https://www.eurogamer.net/ai-malware-attacks-vimms-lair-brotato-steam-workshop-mods","source":"Eurogamer","snippet":"Generative-AI malware attacks hit retro ROM archive Vimm''s Lair and indie hit Brotato''s Steam Workshop page, forcing takedowns and highlighting mod distribution security gaps."}]',
    'Eurogamer',
    'published',
    'trend_20261227_1200_genai_malware_vimms_lair_brotato_steam_workshop',
    '2026-12-27T12:09:00.000Z',
    '2026-12-27T12:09:00.000Z',
    '2026-12-27T12:09:00.000Z'
  ),
  (
    'tt_20261227_1200_ecommerce_credit_card_skimmer_attacks_resurgence',
    '2026-12-27:US:ecommerce-credit-card-skimmer-attacks-resurgence',
    'US',
    'ecommerce-credit-card-skimmer-attacks-resurgence',
    'credit card skimmer attacks on ecommerce are back in a big way',
    '网络安全',
    '500+',
    500,
    94,
    '[{"title":"Credit Card Skimmer Attacks on Ecommerce Are Back in a Big Way","url":"https://www.wired.com/story/credit-card-skimmer-attacks-on-e-commerce-are-back-in-a-big-way","source":"Wired","snippet":"Security reports show Magecart and web credit card skimmer attacks surging again, with over a hundred e-commerce checkout pages injected with malicious payment-stealing scripts."}]',
    'Wired',
    'published',
    'trend_20261227_1200_ecommerce_credit_card_skimmer_attacks_resurgence',
    '2026-12-27T12:10:00.000Z',
    '2026-12-27T12:10:00.000Z',
    '2026-12-27T12:10:00.000Z'
  ),
  (
    'tt_20261227_1200_intel_ceo_lip_bu_tan_salience_capital_vc',
    '2026-12-27:US:intel-ceo-lip-bu-tan-salience-capital-vc',
    'US',
    'intel-ceo-lip-bu-tan-salience-capital-vc',
    'intel ceo lip bu tan launches new venture capital firm salience capital with son',
    '英特尔',
    '500+',
    500,
    93,
    '[{"title":"Silicon Valley''s Most Well-Connected Chip CEO Is Expanding His Empire","url":"https://www.wired.com/story/intel-ceo-lip-bu-tan-venture-capital-firm-salience-capital","source":"Wired","snippet":"Intel CEO Lip-Bu Tan co-founds new VC firm Salience Capital with his son, expanding his Silicon Valley semiconductor investment network while sparking governance and conflict-of-interest debate."}]',
    'Wired',
    'published',
    'trend_20261227_1200_intel_ceo_lip_bu_tan_salience_capital_vc',
    '2026-12-27T12:11:00.000Z',
    '2026-12-27T12:11:00.000Z',
    '2026-12-27T12:11:00.000Z'
  ),
  (
    'tt_20261227_1200_us_congress_ai_chip_export_war_china',
    '2026-12-27:US:us-congress-ai-chip-export-war-china',
    'US',
    'us-congress-ai-chip-export-war-china',
    'congress takes ai chip war against china into its own hands curbing executive discretion',
    '芯片管制',
    '500+',
    500,
    95,
    '[{"title":"Congress Just Took the AI Chip War Against China Into Its Own Hands","url":"https://www.wired.com/story/congress-just-took-the-ai-chip-war-against-china-into-its-own-hands","source":"Wired","snippet":"US Congress passes legislation tightening oversight of high-end AI chip exports to China and curbing executive discretion, heightening compliance uncertainty for Nvidia and chipmakers."}]',
    'Wired',
    'published',
    'trend_20261227_1200_us_congress_ai_chip_export_war_china',
    '2026-12-27T12:12:00.000Z',
    '2026-12-27T12:12:00.000Z',
    '2026-12-27T12:12:00.000Z'
  ),
  (
    'tt_20261227_1200_vibe_printing_ai_home_3d_manufacturing',
    '2026-12-27:US:vibe-printing-ai-home-3d-manufacturing',
    'US',
    'vibe-printing-ai-home-3d-manufacturing',
    'vibe printing is the future of home manufacturing with ai 3d models and desktop printers',
    'AI应用',
    '500+',
    500,
    92,
    '[{"title":"Vibe Printing Is the Future of Manufacturing","url":"https://www.wired.com/story/expired-tired-wired-ai-home-manufacturing","source":"Wired","snippet":"Following vibe coding, vibe printing pairs conversational AI 3D model generation with fast home 3D printers so consumers can fabricate custom toys, props, and household parts on demand."}]',
    'Wired',
    'published',
    'trend_20261227_1200_vibe_printing_ai_home_3d_manufacturing',
    '2026-12-27T12:13:00.000Z',
    '2026-12-27T12:13:00.000Z',
    '2026-12-27T12:13:00.000Z'
  ),
  (
    'tt_20261227_1200_china_evs_existential_threat_us_detroit_car_wars',
    '2026-12-27:US:china-evs-existential-threat-us-detroit-car-wars',
    'US',
    'china-evs-existential-threat-us-detroit-car-wars',
    'how chinas evs became an existential threat to the us and detroit automakers',
    '新能源汽车',
    '500+',
    500,
    94,
    '[{"title":"How China''s EVs became an existential threat to the US","url":"https://www.theverge.com/policy/1060125/michael-dunne-car-wars-china-ev-tsunami-detroit","source":"The Verge","snippet":"Car Wars author Michael Dunne explains how China''s EV industry combined battery vertical integration, rapid software iteration, and manufacturing scale to pose an existential threat to Detroit."}]',
    'The Verge',
    'published',
    'trend_20261227_1200_china_evs_existential_threat_us_detroit_car_wars',
    '2026-12-27T12:14:00.000Z',
    '2026-12-27T12:14:00.000Z',
    '2026-12-27T12:14:00.000Z'
  ),
  (
    'tt_20261227_1200_the_metals_company_congress_deep_sea_mining_battery',
    '2026-12-27:US:the-metals-company-congress-deep-sea-mining-battery',
    'US',
    'the-metals-company-congress-deep-sea-mining-battery',
    'the metals company says congress gave green light for deep sea mining of battery minerals',
    '绿色能源',
    '500+',
    500,
    93,
    '[{"title":"One company says Congress just gave it a green light for deep-sea mining","url":"https://www.theverge.com/report/1062338/deep-sea-mining-battery-minerals-tmc-trump-baaja-permit","source":"The Verge","snippet":"The Metals Company claims recent US congressional moves open the door to deep-sea mining for EV battery minerals, though international seabed law, ecological risks, and economics remain contentious."}]',
    'The Verge',
    'published',
    'trend_20261227_1200_the_metals_company_congress_deep_sea_mining_battery',
    '2026-12-27T12:15:00.000Z',
    '2026-12-27T12:15:00.000Z',
    '2026-12-27T12:15:00.000Z'
  ),
  (
    'tt_20261227_1200_samsung_galaxy_s27_ultra_colors_february_leak',
    '2026-12-27:US:samsung-galaxy-s27-ultra-colors-february-leak',
    'US',
    'samsung-galaxy-s27-ultra-colors-february-leak',
    'galaxy s27 ultra leak hints at iphone 18 pro like colors and february launch',
    '三星',
    '500+',
    500,
    92,
    '[{"title":"Galaxy S27 Ultra leak hints at iPhone 18 Pro-like colors, February launch [Gallery]","url":"https://9to5google.com/2026/12/26/samsung-galaxy-s27-ultra-colors-leak","source":"9to5Google","snippet":"Leaks suggest Samsung''s upcoming Galaxy S27 Ultra could debut in February with color finishes closely resembling the iPhone 18 Pro lineup."}]',
    '9to5Google',
    'published',
    'trend_20261227_1200_samsung_galaxy_s27_ultra_colors_february_leak',
    '2026-12-27T12:16:00.000Z',
    '2026-12-27T12:16:00.000Z',
    '2026-12-27T12:16:00.000Z'
  ),
  (
    'tt_20261227_1200_walmart_adds_google_pay_in_apps_tap_to_pay',
    '2026-12-27:US:walmart-adds-google-pay-in-apps-tap-to-pay',
    'US',
    'walmart-adds-google-pay-in-apps-tap-to-pay',
    'walmart adds google pay in apps following tap to pay rollout in stores',
    'Google',
    '500+',
    500,
    92,
    '[{"title":"Walmart adds Google Pay in apps following tap-to-pay rollout in stores","url":"https://9to5google.com/2026/12/27/walmart-adds-google-pay-in-apps-following-tap-to-pay-rollout-in-stores","source":"9to5Google","snippet":"After years of holding out with Walmart Pay, Walmart follows its in-store NFC tap-to-pay rollout by adding Google Pay support directly inside its mobile apps."}]',
    '9to5Google',
    'published',
    'trend_20261227_1200_walmart_adds_google_pay_in_apps_tap_to_pay',
    '2026-12-27T12:17:00.000Z',
    '2026-12-27T12:17:00.000Z',
    '2026-12-27T12:17:00.000Z'
  ),
  (
    'tt_20261227_1200_kddi_au_infobar_zero_minimalist_phone_japan',
    '2026-12-27:JP:kddi-au-infobar-zero-minimalist-phone-japan',
    'JP',
    'kddi-au-infobar-zero-minimalist-phone-japan',
    'kddi au infobar zero minimalist dumb phone launches in japan with strong preorders',
    '消费数码',
    '500+',
    500,
    92,
    '[{"title":"INFOBAR ZERO 日本開售 沒有網頁瀏覽預購仍超預期","url":"https://unwire.hk/2026/12/27/kddi-au-infobar-zero-dumb-phone-japan/mobile-phone","source":"unwire.hk","snippet":"KDDI au launches the 32,780-yen INFOBAR ZERO minimalist phone in Japan with a 2.4-inch non-touch display and no web browser, yet preorders beat expectations amid digital detox demand."}]',
    'unwire.hk',
    'published',
    'trend_20261227_1200_kddi_au_infobar_zero_minimalist_phone_japan',
    '2026-12-27T12:18:00.000Z',
    '2026-12-27T12:18:00.000Z',
    '2026-12-27T12:18:00.000Z'
  ),
  (
    'tt_20261227_1200_nintendo_switch_2_battery_replacement_kits_europe',
    '2026-12-27:GB:nintendo-switch-2-battery-replacement-kits-europe',
    'GB',
    'nintendo-switch-2-battery-replacement-kits-europe',
    'nintendo launches switch 2 official battery replacement kits in europe sparking joy con 2 pricing debate',
    '主机游戏',
    '500+',
    500,
    93,
    '[{"title":"任天堂歐洲開售 Switch 2 原裝電池套件 Joy-Con 2 換齊兩邊逾半套價","url":"https://unwire.hk/2026/12/27/nintendo-switch-2-battery-replacement-kit-prices/parts","source":"unwire.hk","snippet":"Nintendo begins selling official Switch 2 DIY battery kits in the UK and Ireland (£37.99 for console kit with PH00 driver), while replacing both Joy-Con 2 batteries costs over half a new pair."}]',
    'unwire.hk',
    'published',
    'trend_20261227_1200_nintendo_switch_2_battery_replacement_kits_europe',
    '2026-12-27T12:19:00.000Z',
    '2026-12-27T12:19:00.000Z',
    '2026-12-27T12:19:00.000Z'
  ),
  (
    'tt_20261227_1200_capcom_producer_praises_qa_team_secret_success',
    '2026-12-27:GB:capcom-producer-praises-qa-team-secret-success',
    'GB',
    'capcom-producer-praises-qa-team-secret-success',
    'capcom producer praises internal qa team as key secret behind recent game success',
    '游戏开发',
    '500+',
    500,
    93,
    '[{"title":"What''s the secret of Capcom''s recent success? Good QA, company says","url":"https://www.eurogamer.net/capcom-producer-praises-qa-team-secret-to-success","source":"Eurogamer","snippet":"A Capcom producer credits sustained investment in strong internal QA engineering teams as a huge factor behind the publisher''s streak of critically and commercially successful releases."}]',
    'Eurogamer',
    'published',
    'trend_20261227_1200_capcom_producer_praises_qa_team_secret_success',
    '2026-12-27T12:20:00.000Z',
    '2026-12-27T12:20:00.000Z',
    '2026-12-27T12:20:00.000Z'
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
