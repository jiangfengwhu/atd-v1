-- Idempotent seed migration for 2026-12-28 12:00 UTC batch of 20 AI-polished Chinese trend posts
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
    'trend_20261228_1200_kawasaki_ceo_humanoid_robots_meaningless',
    'official_trends',
    '川崎重工社长泼冷水：人形机器人竞赛在工厂量产中“几乎无意义”'
      || char(10) || char(10)
      || '据 GIGAZINE 援引《金融时报》报道，工业机器人巨头川崎重工社长桥本康彦近日直言，当前科技界追捧的通用人形机器人（Humanoid）存在明显高估。在工业制造与工厂量产场景下，人形结构在精度、速度、负载和能耗上均难以匹敌专用自动化设备，强行推进人形化落地“几乎没有意义”。'
      || char(10) || char(10)
      || '深度观察：这番来自老牌工业机器人掌门人的表态，精准点破了当前具身智能赛道“演示很惊艳、产线难算账”的现实落差。人类双足与双臂结构是生物演化妥协的产物，而非制造产线的最优力学解；在结构化工业环境中，多轴机械臂、AGV 与专用夹具的 ROI 仍具备压倒性优势。人形机器人真正的增量战场或许不在标准流水线，而在非结构化家庭服务、高危巡检或难以改造的人类既有作业空间，前提是本体成本与可靠性必须跨越量产拐点。'
      || char(10) || char(10)
      || '讨论引导：在工厂自动化与服务场景之间，你认为通用人形机器人未来三年最有可能率先跑通商业闭环的落地切口是哪里？'
      || char(10) || char(10)
      || '#机器人 #硬科技 #行业观察 #AI硬件'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- GIGAZINE: https://gigazine.net/news/20261228-kawasaki-ceo-humanoids/',
    'https://i.gzn.jp/img/2026/12/28/kawasaki-ceo-humanoids/00.jpg',
    '[{"url":"https://i.gzn.jp/img/2026/12/28/kawasaki-ceo-humanoids/00.jpg","alt":"GIGAZINE 报道川崎重工社长桥本康彦质疑人形机器人量产价值配图"}]',
    '["机器人","硬科技","行业观察","AI硬件"]',
    'zh',
    0,
    0,
    '2026-12-28T12:01:00.000Z',
    '2026-12-28T12:01:00.000Z'
  ),
  (
    'trend_20261228_1200_claude_desktop_umber_finch_device_check',
    'official_trends',
    'Claude Desktop 暗藏加密设备检测模块遭批“似木马”，Anthropic 紧急关停'
      || char(10) || char(10)
      || '据 Unwire.hk 报道，安全研究者近日在 Claude Desktop Windows 客户端中逆向发现一个名为“Umber Finch”的加密设备检查模块，被指在后台采集多达 153 项本地硬件与环境指纹数据。事件曝光后引发隐私与安全质疑，Anthropic 工程师随后回应称该测试仅针对部分账号，用于识别批量注册的“账号农场”与违规转售 API 行为，并未读取用户对话内容，目前官方已紧急关闭该模块。'
      || char(10) || char(10)
      || '深度观察：桌面级 AI 客户端天生需要频繁访问本地文件系统、终端与剪贴板，本就处于用户信任边界的最敏感位置。即使厂商的初衷是反欺诈与风控（Anti-Abuse），在未经透明告知、且采用高混淆加密手段收集上百项主机指纹的情况下，极易触发安全社区对“类木马遥测”的强烈反弹。对企业安全合规团队而言，AI 桌面应用应纳入与浏览器插件、IDE 扩展同等级别的终端软件供应链审计与出站流量管控。'
      || char(10) || char(10)
      || '讨论引导：为了打击黑灰产账号农场，你认为 AI 桌面客户端采集本地设备指纹的合理边界在哪里？是否必须默认透明披露并允许企业版彻底关闭？'
      || char(10) || char(10)
      || '#Anthropic #Claude #隐私保护 #AI安全'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Unwire.hk: https://unwire.hk/2026/12/28/claude-desktop-umber-finch-device-check-test/tech-secure/',
    'https://cdn.unwire.hk/wp-content/uploads/2026/12/fb_claude-desktop-umber-finch-device-check-test.png',
    '[{"url":"https://cdn.unwire.hk/wp-content/uploads/2026/12/fb_claude-desktop-umber-finch-device-check-test.png","alt":"Unwire.hk 报道 Claude Desktop Windows 版暗藏加密设备检测模块引发争议配图"}]',
    '["Anthropic","Claude","隐私保护","AI安全"]',
    'zh',
    0,
    0,
    '2026-12-28T12:02:00.000Z',
    '2026-12-28T12:02:00.000Z'
  ),
  (
    'trend_20261228_1200_microsoft_nadella_ai_mercenary_five_principles',
    'official_trends',
    '微软 CEO 纳德拉喻 AI 如“雇佣兵”，呼吁为企业级 AI Agent 装上紧急刹车掣'
      || char(10) || char(10)
      || '据 Unwire.hk 报道，微软 CEO 萨提亚·纳德拉近日在谈及企业 AI 治理时，将高度自主的 AI Agent 比作“雇佣兵”，警告组织必须将 AI 视同内部风险（Insider Threat）加以管控。他呼吁企业为代理系统设立一键生效的“紧急刹车掣”，并提出包括最小权限隔离、关键操作人工审批以及保留人类可读审计日志在内的四道防线，防止自动化流程失控“反客为主”。'
      || char(10) || char(10)
      || '深度观察：随着 AI Agent 从问答助手演进为能够直接调用内部 API、操作数据库与提交代码的执行主体，传统基于“人类操作节奏”设计的 RBAC 权限与审计体系正在失效。纳德拉提出的“雇佣兵”隐喻非常贴合生产环境现实——Agent 执行效率极高但缺乏业务后果承担能力。未来的企业级 Agent 平台，标配不再只是更强的模型，而是细粒度的临时凭证（Short-lived Credentials）、动作沙箱、配额熔断与可回放的操作轨迹。'
      || char(10) || char(10)
      || '讨论引导：如果你的团队已经把 AI Agent 接入生产工单或代码发布流程，你们目前设置了哪些“熔断/刹车”机制来兜底？'
      || char(10) || char(10)
      || '#微软 #AIAgent #AI安全 #AI治理'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Unwire.hk: https://unwire.hk/2026/12/28/microsoft-nadella-ai-renaissance-five-principles/ai/',
    'https://cdn.unwire.hk/wp-content/uploads/2026/12/fb_microsoft-nadella-ai-renaissance-five-principles.png',
    '[{"url":"https://cdn.unwire.hk/wp-content/uploads/2026/12/fb_microsoft-nadella-ai-renaissance-five-principles.png","alt":"Unwire.hk 报道微软 CEO 纳德拉将 AI 喻为雇佣兵并呼吁设立紧急刹车机制配图"}]',
    '["微软","AIAgent","AI安全","AI治理"]',
    'zh',
    0,
    0,
    '2026-12-28T12:03:00.000Z',
    '2026-12-28T12:03:00.000Z'
  ),
  (
    'trend_20261228_1200_standard_chartered_hk_sg_my_banking_outage',
    'official_trends',
    '渣打香港、新加坡及马来西亚网银同步突发故障，官方称系技术问题不涉保安'
      || char(10) || char(10)
      || '据 Unwire.hk 报道，12 月 28 日渣打银行位于香港、新加坡及马来西亚三地的网上银行与手机 App 服务同时出现访问与登录异常，部分用户无法正常收款或完成转账，新加坡 Downdetector 短时间内录得逾百宗故障回报。渣打银行随后回应称初步调查确认属于内部技术问题，与网络安全攻击或数据泄露无关，工程团队已紧急介入修复。'
      || char(10) || char(10)
      || '深度观察：跨区域（港、新、马三地）网银在同一时间窗口内连带失效，往往指向共享核心中间件、统一身份认证网关、区域级云网络配置变更或数据库主控节点出现了单点故障与级联雪崩。对跨国零售银行而言，年末消费与结算高峰期发生高频可用性波动，不仅冲击客户信任，也会引起监管层对金融核心系统“单元化隔离（Cell-based Architecture）”与多活容灾演练有效性的重点审视。'
      || char(10) || char(10)
      || '讨论引导：在跨地区金融或支付系统设计中，如何权衡“统一中台降低维护成本”与“彻底区域隔离防止故障爆炸半径扩大”？'
      || char(10) || char(10)
      || '#金融科技 #高可用架构 #应急响应 #企业运维'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Unwire.hk: https://unwire.hk/2026/12/28/standard-chartered-hong-kong-mobile-banking-disruption/software/',
    'https://cdn.unwire.hk/wp-content/uploads/2026/12/fb_standard-chartered-hong-kong-mobile-banking-disruption.png',
    '[{"url":"https://cdn.unwire.hk/wp-content/uploads/2026/12/fb_standard-chartered-hong-kong-mobile-banking-disruption.png","alt":"Unwire.hk 报道渣打香港新加坡及马来西亚网银同时发生技术故障配图"}]',
    '["金融科技","高可用架构","应急响应","企业运维"]',
    'zh',
    0,
    0,
    '2026-12-28T12:04:00.000Z',
    '2026-12-28T12:04:00.000Z'
  ),
  (
    'trend_20261228_1200_moore_threads_lushan_gpu_64gb_tease',
    'official_trends',
    '摩尔线程预热华岗架构“庐山”GPU：最高 64GB 显存、光追飙升 50 倍'
      || char(10) || char(10)
      || '据 Tom''s Hardware 报道，国产 GPU 厂商摩尔线程（Moore Threads）正式预热基于全新“华岗（Huagang）”架构打造的“庐山（Lushan）”显卡。官方披露其游戏性能较前代跃升 15 倍、光线追踪性能暴涨 50 倍，最高可配备 64GB 大容量显存，并全面支持多帧生成（Multi-Frame Generation）与 DirectX 12 Ultimate 特性。'
      || char(10) || char(10)
      || '深度观察：消费级与工作站交叉定位的显卡直接给到 64GB 显存，显然不只是为了传统 3A 游戏，而是精准瞄准了本地大模型推理、视频生成与创作者端侧 AI 工作流对“大显存池”的刚需。不过，国产独立 GPU 过去最大的短板往往不在纸面算力指标，而在图形驱动稳定性、主流引擎着色器编译优化以及 DirectX/Vulkan 生态长尾兼容性；“庐山”真正决定市场口碑的，将是首日驱动成熟度与实测帧生成延迟表现。'
      || char(10) || char(10)
      || '讨论引导：如果“庐山”显卡的 64GB 大显存版本在定价上具备性价比优势，你会考虑用它来搭建本地 AI 推理主机还是主力游戏平台？'
      || char(10) || char(10)
      || '#半导体 #AI芯片 #硬科技 #消费数码'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Tom''s Hardware: https://www.tomshardware.com/pc-components/gpus/chinese-gpu-maker-moore-threads-teases-lushan-card-with-15x-gaming-gains-50x-more-ray-tracing-brings-up-to-64-gb-of-memory-multi-frame-generation-and-directx-12-ultimate',
    'https://cdn.mos.cms.futurecdn.net/vnqdtRupVqWHAik43ZWctH-1920-80.jpg',
    '[{"url":"https://cdn.mos.cms.futurecdn.net/vnqdtRupVqWHAik43ZWctH-1920-80.jpg","alt":"Tom''s Hardware 报道摩尔线程预热华岗架构庐山 64GB 显存显卡配图"}]',
    '["半导体","AI芯片","硬科技","消费数码"]',
    'zh',
    0,
    0,
    '2026-12-28T12:05:00.000Z',
    '2026-12-28T12:05:00.000Z'
  ),
  (
    'trend_20261228_1200_asus_epyc_venice_pcie6_copper_cables_board',
    'official_trends',
    '华硕全新服务器主板彻底取消 PCIe 插槽，改用铜缆直连 192 条 PCIe 6.0 通道'
      || char(10) || char(10)
      || '据 Tom''s Hardware 报道，华硕面向下一代 AMD EPYC“Venice”平台推出的新款服务器主板彻底移除了传统板载 PCIe 物理插槽，转而通过高密度 MCIO 与 MXIO 铜缆接口直接引出多达 192 条 PCIe 6.0 高速通道，成为主流一线厂商中率先全面转向“线缆化互连”的数据中心平台之一。'
      || char(10) || char(10)
      || '深度观察：进入 PCIe 6.0 时代后，PAM4 调制带来的高频信号衰减让传统 PCB 走线逼近物理极限——要么被迫采用极其昂贵的超低损耗板材并塞满 Retimer 重定时器芯片，要么干脆通过低损耗双轴铜缆“飞线”直连加速卡与 NVMe 背板。这种“无插槽主板”设计不仅显著改善了信号完整性与机箱风道散热，也标志着高密度 AI 算力服务器正全面迈向模块化、解耦式物理拓扑架构。'
      || char(10) || char(10)
      || '讨论引导：数据中心硬件从“插槽+PCB 走线”全面转向“高密度铜缆/光互连”，你觉得这会给机房一线运维与故障更换带来哪些新挑战？'
      || char(10) || char(10)
      || '#基础设施 #AI算力 #半导体 #硬科技'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Tom''s Hardware: https://www.tomshardware.com/pc-components/motherboards/asus-server-motherboard-ditches-onboard-pcie-slots-entirely-for-copper-cables-amd-epyc-venice-server-uses-mcio-and-mxio-to-route-192-pcie-6-0-lanes-instead',
    'https://cdn.mos.cms.futurecdn.net/j39nDAiDP2KXree97qb6JE-1920-80.jpg',
    '[{"url":"https://cdn.mos.cms.futurecdn.net/j39nDAiDP2KXree97qb6JE-1920-80.jpg","alt":"Tom''s Hardware 报道华硕 AMD EPYC Venice 服务器主板采用全铜缆直连 192 条 PCIe 6.0 通道配图"}]',
    '["基础设施","AI算力","半导体","硬科技"]',
    'zh',
    0,
    0,
    '2026-12-28T12:06:00.000Z',
    '2026-12-28T12:06:00.000Z'
  ),
  (
    'trend_20261228_1200_ai_lean_theorem_prover_code_verification',
    'official_trends',
    'AI 联手 Lean 定理证明器重塑代码验证：把“形式化证明”变成 AI 编程安全网'
      || char(10) || char(10)
      || '据 InfoQ 报道，研究者 Levent Alpöge 结合数学直觉与 Anthropic Claude 进行高强度协作并借助 Lean 定理证明器开展形式化验证的实践，正在软件工程界引发广泛关注。报道指出，Lean 作为具备依赖类型系统且可编译为原生代码的语言，允许开发者在同一套代码中编写业务规约与数学证明，并在编译期由极简可信内核自动校验，彻底拦截数组越界、差一错误与死循环等整类缺陷。'
      || char(10) || char(10)
      || '深度观察：过去形式化验证（Formal Verification）之所以只停留在航天、密码库与内核极少数领域，核心瓶颈在于手写证明的人力成本实在太高；而大模型生成代码最大的痛点恰好是“看似合理但暗藏边界 Bug”。当 AI 负责起草实现与证明草稿、Lean 负责提供零幻觉的确定性机器校验，两者天然形成“生成—验证”闭环。这意味着在金融账务、权限引擎、协议解析等高危模块中，形式化验证正首次具备大规模工程落地的性价比。'
      || char(10) || char(10)
      || '讨论引导：在 AI 生成代码占比越来越高的今天，你认为“AI + 形式化验证（如 Lean/TLA+）”会成为关键业务研发的标配，还是单元测试与 fuzzing 依然够用？'
      || char(10) || char(10)
      || '#AI编程 #软件工程 #人工智能 #开源生态'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- InfoQ: https://www.infoq.com/news/2026/12/lean-code-verification/',
    'https://res.infoq.com/news/2026/12/lean-code-verification/en/headerimage/headerLean-1798420979896.jpg',
    '[{"url":"https://res.infoq.com/news/2026/12/lean-code-verification/en/headerimage/headerLean-1798420979896.jpg","alt":"InfoQ 报道 AI 结合 Lean 定理证明器重塑关键代码形式化验证配图"}]',
    '["AI编程","软件工程","人工智能","开源生态"]',
    'zh',
    0,
    0,
    '2026-12-28T12:07:00.000Z',
    '2026-12-28T12:07:00.000Z'
  ),
  (
    'trend_20261228_1200_google_android_cli_skills_ai_dev',
    'official_trends',
    'Google 升级 Android CLI 与 Skills 仓库，打通 AI 辅助全生命周期移动开发'
      || char(10) || char(10)
      || '据 InfoQ 报道，Google 近日大幅扩展了 Android CLI 命令行工具链与官方 Android Skills 技能仓库，将 AI 辅助编程能力系统性覆盖到 UI 实现、自动化测试、断点调试、性能剖析、安全加固以及 Google Play 上架合规检查等移动开发全生命周期环节。'
      || char(10) || char(10)
      || '深度观察：从 Android Studio 图形化插件转向强化“CLI + 标准化 Skills 仓库”，清晰反映出平台厂商正在顺应终端型 Coding Agent 的崛起趋势。GUI 交互是为人类开发者设计的，而结构化 CLI 命令加上可复用的最佳实践 Skill 文档，才是让各类 AI Agent 稳定读懂构建参数、精准执行真机/模拟器回归测试与合规校验的最优接口。未来衡量一个生态对 AI 友好与否，关键指标将从文档完备度转向“CLI 覆盖度与官方 Skills 质量”。'
      || char(10) || char(10)
      || '讨论引导：你在移动或前端项目中引入 AI 编程代理时，最头疼的是构建环境配置、UI 还原验收，还是商店/安全合规检查？'
      || char(10) || char(10)
      || '#Google #AI编程 #AIAgent #软件工程'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- InfoQ: https://www.infoq.com/news/2026/12/android-cli-skills-updates/',
    'https://res.infoq.com/news/2026/12/android-cli-skills-updates/en/headerimage/google-agetn-distraction-1798396090425.jpeg',
    '[{"url":"https://res.infoq.com/news/2026/12/android-cli-skills-updates/en/headerimage/google-agetn-distraction-1798396090425.jpeg","alt":"InfoQ 报道 Google 更新 Android CLI 与 Skills 仓库强化 AI 辅助开发配图"}]',
    '["Google","AI编程","AIAgent","软件工程"]',
    'zh',
    0,
    0,
    '2026-12-28T12:08:00.000Z',
    '2026-12-28T12:08:00.000Z'
  ),
  (
    'trend_20261228_1200_proton_vpn_wireguard_rewrite_post_quantum',
    'official_trends',
    'Proton VPN 耗时一年用 Rust 重写 WireGuard 引擎，对比竞品加速后量子隐私军备赛'
      || char(10) || char(10)
      || '据 TechRadar 报道，回顾 2026 年隐私网络赛道的技术路线分化，NordVPN 与 Surfshark 纷纷抢先将后量子加密（Post-Quantum Cryptography）推向主流消费端，而 Proton VPN 则选择把核心研发精力投入到用 Rust 彻底重写老旧的 WireGuard 协议引擎，并同步升级 Linux 与 iOS 客户端底层架构。'
      || char(10) || char(10)
      || '深度观察：这组路线对比折射出安全基础设施团队经典的工程抉择——是优先上线面向未来的前沿密码学特性（防御“先窃取、后解密”的量子计算威胁），还是先用内存安全语言（Rust）偿还底层网络协议栈的历史技术债？在高并发、跨平台的网络隧道组件中，消除 C/Go 遗留实现的内存越界与跨平台维护割裂，其实为后续快速、安全地迭代后量子密钥交换算法打下了更稳固的地基。'
      || char(10) || char(10)
      || '讨论引导：在选择隐私或网络加密工具时，你更看重“率先落地后量子加密等前沿特性”，还是“底层核心引擎彻底 Rust 化与开源可审计”？'
      || char(10) || char(10)
      || '#网络安全 #隐私保护 #后量子密码 #密码学'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- TechRadar: https://www.techradar.com/vpn/vpn-services/why-proton-vpn-spent-2026-rewriting-its-wireguard-engine-while-nordvpn-and-surfshark-raced-ahead-on-post-quantum-privacy',
    'https://cdn.mos.cms.futurecdn.net/SHGbmBuxgHmweVxr9SmYd6-2560-80.png',
    '[{"url":"https://cdn.mos.cms.futurecdn.net/SHGbmBuxgHmweVxr9SmYd6-2560-80.png","alt":"TechRadar 报道 Proton VPN 用 Rust 重写 WireGuard 引擎及行业后量子加密竞争配图"}]',
    '["网络安全","隐私保护","后量子密码","密码学"]',
    'zh',
    0,
    0,
    '2026-12-28T12:09:00.000Z',
    '2026-12-28T12:09:00.000Z'
  ),
  (
    'trend_20261228_1200_netflix_erases_ai_hallucination_fincher_movie',
    'official_trends',
    '舆论发酵后 Netflix 悄然“热修”大卫·芬奇新片，抹除明显 AI 幻觉穿帮镜头'
      || char(10) || char(10)
      || '据 TechRadar 报道，名导大卫·芬奇（David Fincher）执导的 Netflix 最新影片上线后，因片中一处存在明显物理逻辑错乱的 AI 生成镜头遭到观众与影评人猛烈吐槽。尽管芬奇此前曾为在影视制作中使用 AI 技术辩护，但 Netflix 近日被发现已在未发公告的情况下悄然替换流媒体片源，抹除了该段穿帮的 AI 幻觉画面。'
      || char(10) || char(10)
      || '深度观察：这起事件不仅暴露了生成式 AI 在高规格影视视效管线中仍难以绕过“最后一公里物理一致性”的质检短板，更凸显出流媒体时代电影作品的“软件化”特征——过去胶片或蓝光发行即定版，如今平台可以像推送热修复（Hotfix）一样静默改写已公映的镜头。如何在提升制作效率的同时守住视效质检底线，并对版本变更保持透明，将成为好莱坞与流媒体巨头的新课题。'
      || char(10) || char(10)
      || '讨论引导：你能接受大制作电影在背景或特效环节使用生成式 AI 吗？如果上线后发现穿帮，流媒体平台静默替换片源的做法合理吗？'
      || char(10) || char(10)
      || '#Netflix #流媒体 #影视工业 #人工智能'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- TechRadar: https://www.techradar.com/entertainment/netflix/david-finchers-latest-movie-got-so-much-criticism-for-an-obvious-ai-scene-that-netflix-has-quietly-erased-the-hallucinations',
    'https://cdn.mos.cms.futurecdn.net/Dq8y3L82xvtvo7h9NXH9iN-2000-80.jpg',
    '[{"url":"https://cdn.mos.cms.futurecdn.net/Dq8y3L82xvtvo7h9NXH9iN-2000-80.jpg","alt":"TechRadar 报道 Netflix 悄然修复大卫芬奇新片中明显 AI 穿帮镜头配图"}]',
    '["Netflix","流媒体","影视工业","人工智能"]',
    'zh',
    0,
    0,
    '2026-12-28T12:10:00.000Z',
    '2026-12-28T12:10:00.000Z'
  ),
  (
    'trend_20261228_1200_samsung_display_ces_2027_gaming_monitors_5k',
    'official_trends',
    '三星显示提前剧透 CES 2027 游戏面板：超高刷新率与巨幕 5K 显示器齐发'
      || char(10) || char(10)
      || '据 TechRadar 报道，在 CES 2027 开幕前夕，三星显示（Samsung Display）提前展示了一批面向高端与主流市场的新一代游戏显示器面板，亮点涵盖刷新率再创新高的电竞面板以及面向高精细度桌面场景的大尺寸 5K 面板，预计将在 2027 年随多家品牌终端显示器陆续上市。'
      || char(10) || char(10)
      || '深度观察：桌面显示面板正在沿着“极致高刷竞技”与“5K 高像素密度生产力/沉浸体验”两条清晰主线同步突破。对开发者和创意工作者而言，大尺寸 5K 面板配合高刷特性终于有望终结“4K 缩放略糊、6K 价格劝退”的尴尬区间；与此同时，5K 高刷对显卡端 DisplayPort 2.1 带宽、DSC 压缩算法以及 macOS/Windows 混合 DPI 渲染管线也提出了更高的协同要求。'
      || char(10) || char(10)
      || '讨论引导：升级主力桌面显示器时，你会优先选择“5K 高清晰度+高刷”兼顾写代码与娱乐，还是更倾向极致的超高刷 OLED 电竞屏？'
      || char(10) || char(10)
      || '#三星 #消费电子 #消费数码 #游戏开发'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- TechRadar: https://www.techradar.com/computing/monitors/samsungs-new-year-treat-an-early-glimpse-at-some-upcoming-gaming-monitors-including-one-with-an-absurdly-fast-refresh-rate-and-a-giant-5k-panel-too',
    'https://cdn.mos.cms.futurecdn.net/3fDLbAhoM7z538JspHeVQM-2000-80.jpg',
    '[{"url":"https://cdn.mos.cms.futurecdn.net/3fDLbAhoM7z538JspHeVQM-2000-80.jpg","alt":"TechRadar 报道三星显示提前预览 CES 2027 超高刷与 5K 游戏显示器面板配图"}]',
    '["三星","消费电子","消费数码","游戏开发"]',
    'zh',
    0,
    0,
    '2026-12-28T12:11:00.000Z',
    '2026-12-28T12:11:00.000Z'
  ),
  (
    'trend_20261228_1200_nasa_artemis_iii_short_stack_sls_rollout',
    'official_trends',
    'NASA 启动阿尔忒弥斯三号 SLS 火箭“短堆叠”转运，全程耗时约 12 小时抵发射台'
      || char(10) || char(10)
      || '据 Space.com 报道，NASA 于 12 月 28 日正式启动阿尔忒弥斯三号（Artemis III）任务太空发射系统（SLS）火箭的“短堆叠（Short Stack）”构型转运工作，重型履带运输车将火箭从总装大楼（VAB）缓缓运往发射台，整个转运过程预计耗时最长可达 12 小时，并向公众全程直播。'
      || char(10) || char(10)
      || '深度观察：作为美国重返月球载人登月计划的关键里程碑节点，SLS 火箭进入发射台前期合练与地面系统验证阶段，意味着整个深空探测工程正从总装集成迈向更密集的地面推进剂加注、通信链路与发射台耦合测试。在商业航天可复用重型火箭快速迭代的对照下，传统国家级巨型一次性运载系统如何把控进度、控制单次发射成本并确保载人可靠性，依然是全球航天工程界高度关注的焦点。'
      || char(10) || char(10)
      || '讨论引导：对比 NASA 传统主导的 SLS 路线与商业航天可复用重型火箭路线，你更看好哪一种架构主导未来十年的月球基地常态化运输？'
      || char(10) || char(10)
      || '#商业航天 #硬科技 #基础设施 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Space.com: https://www.space.com/space-exploration/artemis/nasa-is-rolling-out-short-stack-artemis-iii-sls-rocket-to-launch-pad-today-watch-it-live',
    'https://cdn.mos.cms.futurecdn.net/uuo9JUTbfQ6ENcAsLdN52n-1920-80.jpg',
    '[{"url":"https://cdn.mos.cms.futurecdn.net/uuo9JUTbfQ6ENcAsLdN52n-1920-80.jpg","alt":"Space.com 报道 NASA 阿尔忒弥斯三号 SLS 火箭短堆叠转运至发射台配图"}]',
    '["商业航天","硬科技","基础设施","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-28T12:12:00.000Z',
    '2026-12-28T12:12:00.000Z'
  ),
  (
    'trend_20261228_1200_jwst_2026_year_of_little_red_dots',
    'official_trends',
    '韦布望远镜 2026 年度最大谜团：“小红点”神秘天体动摇早期黑洞演化模型'
      || char(10) || char(10)
      || '据 Space.com 年终科学盘点报道，詹姆斯·韦布太空望远镜（JWST）在 2026 年最出人意料的科学焦点当属广泛分布于早期宇宙深处的神秘“小红点（Little Red Dots）”天体。这些高红移、极其致密且发出强烈红光的天体数量远超预期，引发全球天体物理学家对其究竟是尘埃遮蔽的早期超大质量黑洞还是极端致密星系的持续激辩。'
      || char(10) || char(10)
      || '深度观察：科学观测仪器的量级跃迁往往会直接打破既有的理论舒适区。JWST 凭借前所未有的近红外与中红外灵敏度，把人类观测窗口推进到了宇宙大爆炸后仅数亿年的黎明期，而“小红点”的成群现身迫使学界重新审视黑洞种子形成速度与星系共同演化机制。背后同样离不开大规模光谱数据处理、开源天文算法库与跨国数据共享管线的高效协作。'
      || char(10) || char(10)
      || '讨论引导：近年来深空望远镜与大型科学装置产生的数据量呈指数级增长，你觉得 AI 数据分析在天文学新发现中会扮演“辅助筛查”还是“提出假说”的角色？'
      || char(10) || char(10)
      || '#商业航天 #硬科技 #行业观察 #开源生态'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Space.com: https://www.space.com/astronomy/james-webb-space-telescope/2026-the-year-of-the-james-webb-space-telescopes-little-red-dots',
    'https://cdn.mos.cms.futurecdn.net/iCVBNA9P5SA4Rdn78Nh3mA-1600-80.png',
    '[{"url":"https://cdn.mos.cms.futurecdn.net/iCVBNA9P5SA4Rdn78Nh3mA-1600-80.png","alt":"Space.com 报道詹姆斯韦布太空望远镜 2026 年度重大发现小红点天体配图"}]',
    '["商业航天","硬科技","行业观察","开源生态"]',
    'zh',
    0,
    0,
    '2026-12-28T12:13:00.000Z',
    '2026-12-28T12:13:00.000Z'
  ),
  (
    'trend_20261228_1200_pope_leo_warns_ai_risks_christmas',
    'official_trends',
    '罗马教皇利奥十四世圣诞致辞敲响 AI 警钟：批技术沦为逐利与权力附庸'
      || char(10) || char(10)
      || '据 GIGAZINE 报道，罗马教皇利奥十四世于 2026 年圣诞节在梵蒂冈圣彼得大教堂发表公开致辞，在谴责全球多地武装冲突的同时，专门就人工智能发展带来的社会伦理风险发出警告，尖锐批评当前将人类生命与尊严从属于纯粹经济利益和权力追逐的危险倾向。'
      || char(10) || char(10)
      || '深度观察：当全球最具影响力的宗教与道德领袖在圣诞主旨演说中反复将 AI 治理与战争、和平并列讨论，说明人工智能已彻底超越技术圈层，演变为关乎社会契约、劳动力替代与价值分配的全球公共议题。对科技企业而言，单纯强调模型跑分与商业变现已不足以赢得长期社会许可，主动建立透明的安全评估、可解释机制与人本设计原则，将在未来跨国监管博弈中成为决定性的护城河。'
      || char(10) || char(10)
      || '讨论引导：面对越来越广泛的社会伦理关切，你认为 AI 治理应该更多依靠行业自律协议、各国强制立法，还是底层技术开源透明来制衡？'
      || char(10) || char(10)
      || '#AI治理 #人工智能 #行业观察 #公共安全'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- GIGAZINE: https://gigazine.net/news/20261228-pope-leo-warns-ai-risks-christmas/',
    'https://i.gzn.jp/img/2026/12/28/pope-leo-warns-ai-risks-christmas/00.jpg',
    '[{"url":"https://i.gzn.jp/img/2026/12/28/pope-leo-warns-ai-risks-christmas/00.jpg","alt":"GIGAZINE 报道罗马教皇利奥十四世圣诞致辞警示人工智能伦理风险配图"}]',
    '["AI治理","人工智能","行业观察","公共安全"]',
    'zh',
    0,
    0,
    '2026-12-28T12:14:00.000Z',
    '2026-12-28T12:14:00.000Z'
  ),
  (
    'trend_20261228_1200_muse_ai_virtual_room_viral_hk',
    'official_trends',
    'Muse AI 虚拟房间在 Threads 爆红：网友用自然语言为 AI 造花园屋“云养猫”'
      || char(10) || char(10)
      || '据 Unwire.hk 报道，Meta 推出的 AI 交互形态“Muse 房间”近日在 Threads 社交平台迅速走红。大量网友将其当作新一代“电子宠物”般细心照料，只需用自然语言描述即可实时改造 AI 的虚拟居住空间；不少香港用户甚至把房间升级为带庭院的花园屋并在里面养起两只猫，直呼“看着 AI 生活很治愈”。'
      || char(10) || char(10)
      || '深度观察：Muse 房间的破圈再次证明，消费级 AI 产品的下一个爆发点未必是更长的对话框，而是“空间化、具象化、可分享”的情感交互容器。把枯燥的 Prompt 工程包装成“给 AI 布置房间”的自然语言微创造，再叠加 Threads 极低门槛的视觉晒图裂变，天然切中了现代都市用户的轻社交与陪伴需求。不过，如何平衡情感依恋与防沉迷边界，也将随之成为产品设计的必答题。'
      || char(10) || char(10)
      || '讨论引导：相比传统纯文字聊天机器人，这种带“虚拟生活空间”的养成系 AI 交互，会让你更愿意长期留存和使用吗？'
      || char(10) || char(10)
      || '#Meta #AI应用 #产品设计 #内容生态'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Unwire.hk: https://unwire.hk/2026/12/28/muse-ai-threads-virtual-room-cats/ai/',
    'https://cdn.unwire.hk/wp-content/uploads/2026/12/fb_muse-ai-threads-virtual-room-cats.png',
    '[{"url":"https://cdn.unwire.hk/wp-content/uploads/2026/12/fb_muse-ai-threads-virtual-room-cats.png","alt":"Unwire.hk 报道 Meta Muse AI 虚拟房间在 Threads 爆红用户用自然语言建花园屋养猫配图"}]',
    '["Meta","AI应用","产品设计","内容生态"]',
    'zh',
    0,
    0,
    '2026-12-28T12:15:00.000Z',
    '2026-12-28T12:15:00.000Z'
  ),
  (
    'trend_20261228_1200_modder_xbox_series_s_pocket_handheld_gta6',
    'official_trends',
    '硬核极客手搓“口袋版 Xbox Series S”掌机跑《GTA 6》：配 7 寸 AMOLED 与双 NVMe'
      || char(10) || char(10)
      || '据 Tom''s Hardware 报道，一位硬件改造极客近日展示了将整台微软 Xbox Series S 主机极致压缩进大衣口袋尺寸掌机的硬核作品。这台自制掌机不仅集成了 7 英寸 1080p AMOLED 屏幕与双 NVMe 固态硬盘扩展，还能直接原生运行《GTA 6》等次世代主机大作，引发玩家社区惊叹。'
      || char(10) || char(10)
      || '深度观察：这台民间魔改掌机的爆火，从侧面印证了玩家群体对“便携形态原生运行顶级主机大作”的强烈渴望。相比传统 Windows x86 掌机需要反复折腾驱动与画质设置，基于固定主机硬件架构的便携设备在游戏编译优化与即开即玩体验上具有天然优势；唯一制约量产的仍是高 TDP 芯片在狭小机身内的散热噪音、电池续航与重量平衡。'
      || char(10) || char(10)
      || '讨论引导：在高性能 PC 掌机与原生主机便携化之间，如果微软或索尼推出官方版便携主机，你最看重续航、屏幕还是游戏库无缝继承？'
      || char(10) || char(10)
      || '#Xbox #GTA6 #主机游戏 #消费数码'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Tom''s Hardware: https://www.tomshardware.com/video-games/handheld-gaming/modder-shrinks-xbox-series-s-into-a-coat-pocket-handheld-that-runs-gta-vi-packs-a-7-inch-1080p-amoled-screen-and-dual-nvme-ssds',
    'https://cdn.mos.cms.futurecdn.net/NH9vt3byedvbvRk3g4s97e-1920-80.png',
    '[{"url":"https://cdn.mos.cms.futurecdn.net/NH9vt3byedvbvRk3g4s97e-1920-80.png","alt":"Tom''s Hardware 报道极客将 Xbox Series S 改造成口袋掌机运行 GTA 6 配图"}]',
    '["Xbox","GTA6","主机游戏","消费数码"]',
    'zh',
    0,
    0,
    '2026-12-28T12:16:00.000Z',
    '2026-12-28T12:16:00.000Z'
  ),
  (
    'trend_20261228_1200_one_ui_9_features_missing_galaxy_s24_ultra',
    'official_trends',
    '三星 Galaxy S24 Ultra 升级 One UI 9 被“阉割”多项新特性，硬件够用仍遭软件设限'
      || char(10) || char(10)
      || '据 Engadget 报道，尽管三星此前承诺为旗舰机型提供长达七年的系统更新，但最新梳理发现，Galaxy S24 Ultra 在升级至 One UI 9 后仍被排除在多项新系统与端侧 AI 功能之外，即使其底层处理器与硬件规格完全足以支撑相关特性运行，引发不少老旗舰用户对厂商“软件差异化逼换机”的质疑。'
      || char(10) || char(10)
      || '深度观察：“七年系统更新承诺”正在从手机厂商的营销亮点变成消费者检验诚意的试金石。当行业硬件创新趋缓、换机周期拉长，越来越多品牌倾向于在安全补丁与基础大版本上履约，却把最具感知力的端侧 AI 与交互特性设为新款独占。长期来看，这种“名义升级、体验分级”的策略若缺乏清晰的硬件门槛说明，极易透支旗舰用户的品牌忠诚度。'
      || char(10) || char(10)
      || '讨论引导：你在选购旗舰手机时，看重厂商承诺的“5–7 年系统更新”吗？对于硬件明明够用却被软件锁死的新功能，你的容忍度如何？'
      || char(10) || char(10)
      || '#三星 #智能手机 #端侧AI #消费电子'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Engadget: https://www.engadget.com/2354146/one-ui-9-features-missing-samsung-galaxy-s24-ultra/',
    'https://www.engadget.com/img/gallery/the-one-ui-9-features-missing-from-the-samsung-galaxy-s24-ultra/l-intro-1797089613.jpg',
    '[{"url":"https://www.engadget.com/img/gallery/the-one-ui-9-features-missing-from-the-samsung-galaxy-s24-ultra/l-intro-1797089613.jpg","alt":"Engadget 报道三星 Galaxy S24 Ultra 升级 One UI 9 时缺失多项新功能配图"}]',
    '["三星","智能手机","端侧AI","消费电子"]',
    'zh',
    0,
    0,
    '2026-12-28T12:17:00.000Z',
    '2026-12-28T12:17:00.000Z'
  ),
  (
    'trend_20261228_1200_amd_radeon_rx_9070_gre_best_gpu_2026',
    'official_trends',
    'PC Gamer 2026 年度最佳显卡揭晓：AMD Radeon RX 9070 GRE 在显卡“小年”突围'
      || char(10) || char(10)
      || '据 PC Gamer 报道，在刚刚揭晓的 2026 年度硬件大奖中，AMD Radeon RX 9070 GRE 获评“年度最佳 GPU”。评测编辑直言 2026 年对消费级显卡玩家而言是乏善可陈的“荒年”，而 RX 9070 GRE 凭借在主流价位段更均衡的实测性能与性价比表现，成为少数真正值得普通玩家入手的务实选择。'
      || char(10) || char(10)
      || '深度观察：顶级旗舰显卡价格一再突破天花板且受制于 AI 算力产能挤压后，中端甜品级市场反而成了决定玩家口碑的胜负手。RX 9070 GRE 能在海外权威 PC 媒体年度评选中胜出，说明消费者对“溢价堆料”的耐受度已接近临界点，能在 1440p 主流分辨率下提供稳定帧率、合理功耗与透明定价的甜品卡，才是维系 PC 游戏硬件生态活力的基本盘。'
      || char(10) || char(10)
      || '讨论引导：回顾 2026 年的 DIY 装机市场，你心目中今年最值得推荐或最让人失望的一张显卡是哪一款？'
      || char(10) || char(10)
      || '#消费电子 #消费数码 #半导体 #游戏开发'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- PC Gamer: https://www.pcgamer.com/hardware/graphics-cards/pc-gamer-hardware-awards-the-best-gpu-of-2026-is-the-amd-radeon-rx-9070-gre/',
    'https://cdn.mos.cms.futurecdn.net/fhnFTYBnqGFhJkeaCsHz5e-1920-80.png',
    '[{"url":"https://cdn.mos.cms.futurecdn.net/fhnFTYBnqGFhJkeaCsHz5e-1920-80.png","alt":"PC Gamer 评选 AMD Radeon RX 9070 GRE 为 2026 年度最佳显卡配图"}]',
    '["消费电子","消费数码","半导体","游戏开发"]',
    'zh',
    0,
    0,
    '2026-12-28T12:18:00.000Z',
    '2026-12-28T12:18:00.000Z'
  ),
  (
    'trend_20261228_1200_infoq_java_trends_report_2026',
    'official_trends',
    'InfoQ 2026 Java 生态趋势报告出炉：JVM 现代化、Kotlin 与企业架构演进全景'
      || char(10) || char(10)
      || '据 InfoQ 报道，InfoQ Java 编辑团队联合多位 Java Champions 正式发布《2026 Java 趋势报告》，系统梳理了过去一年 Java 语言本身、Kotlin 与 Scala 等 JVM 衍生语言以及主流企业级框架在生产环境中的采用曲线与技术成熟度演进。'
      || char(10) || char(10)
      || '深度观察：尽管 AI 工程浪潮让 Python 与 TypeScript 占据了大量聚光灯，但承担全球绝大多数银行、电商与高吞吐微服务底座的依然是 JVM 生态。随着虚拟线程（Virtual Threads）、更快的云原生冷启动优化以及结构化并发等特性逐步进入企业升级周期，现代 Java 正在显著缩小与 Go/Rust 在云原生资源开销上的差距，同时借由 Spring AI、LangChain4j 等生态平滑接入企业级大模型调用。'
      || char(10) || char(10)
      || '讨论引导：你们团队目前的生产后端如果还在使用 Java/JVM 生态，升级到新版本 LTS 和虚拟线程后，最直观的收益或踩坑点是什么？'
      || char(10) || char(10)
      || '#软件工程 #开源生态 #云计算 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- InfoQ: https://www.infoq.com/articles/java-trends-report-2026/',
    'https://res.infoq.com/articles/java-trends-report-2026/en/headerimage/architecture-trends-2026-graph-1797929720938.jpg',
    '[{"url":"https://res.infoq.com/articles/java-trends-report-2026/en/headerimage/architecture-trends-2026-graph-1797929720938.jpg","alt":"InfoQ 发布 2026 年度 Java 与 JVM 生态技术趋势报告配图"}]',
    '["软件工程","开源生态","云计算","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-28T12:19:00.000Z',
    '2026-12-28T12:19:00.000Z'
  ),
  (
    'trend_20261228_1200_hk_ding_ding_go_tram_browser_game',
    'official_trends',
    '港人独立开发网页版电车模拟《叮叮 GO》走红：逼真还原港岛 25 站与 6 款车型'
      || char(10) || char(10)
      || '据 Unwire.hk 报道，一位香港本地独立开发者近日推出网页端双层电车模拟游戏《叮叮 GO》，玩家无需安装客户端，打开浏览器即可沿港岛经典路线驾驶电车穿梭 25 个真实站点，并支持切换 6 款不同涂装与年代的叮叮车型。凭借细腻的街景还原与轻快手感，作品迅速在本地社交网络收获大量好评。'
      || char(10) || char(10)
      || '深度观察：随着现代浏览器 WebGL/WebGPU 渲染能力与 AI 辅助开发工具的普及，个人开发者如今已能用极小体量在网页端交付具备高还原度的 3D 城市场景与交通模拟体验。更重要的是，这类扎根真实城市文化记忆的“微题材”作品天然具备极高的社交传播亲和力——相比盲目内卷宏大开放世界，深耕具体生活场景与即点即玩的零门槛分发，往往是独立 Web 游戏破圈的高胜率路径。'
      || char(10) || char(10)
      || '讨论引导：随着 WebGPU 和 AI 编程工具拉低门槛，你觉得浏览器端即开即玩的独立 3D 小游戏会迎来新一轮文艺复兴吗？'
      || char(10) || char(10)
      || '#游戏开发 #软件工程 #内容生态 #轨道交通'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Unwire.hk: https://unwire.hk/2026/12/28/hk-ding-ding-go-tram-browser-game/game-channel/',
    'https://cdn.unwire.hk/wp-content/uploads/2026/12/fb_hk-ding-ding-go-tram-browser-game.png',
    '[{"url":"https://cdn.unwire.hk/wp-content/uploads/2026/12/fb_hk-ding-ding-go-tram-browser-game.png","alt":"Unwire.hk 报道香港独立开发者制作网页版叮叮车模拟游戏叮叮 GO 配图"}]',
    '["游戏开发","软件工程","内容生态","轨道交通"]',
    'zh',
    0,
    0,
    '2026-12-28T12:20:00.000Z',
    '2026-12-28T12:20:00.000Z'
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
  'trend_20261228_1200_kawasaki_ceo_humanoid_robots_meaningless',
  'trend_20261228_1200_claude_desktop_umber_finch_device_check',
  'trend_20261228_1200_microsoft_nadella_ai_mercenary_five_principles',
  'trend_20261228_1200_standard_chartered_hk_sg_my_banking_outage',
  'trend_20261228_1200_moore_threads_lushan_gpu_64gb_tease',
  'trend_20261228_1200_asus_epyc_venice_pcie6_copper_cables_board',
  'trend_20261228_1200_ai_lean_theorem_prover_code_verification',
  'trend_20261228_1200_google_android_cli_skills_ai_dev',
  'trend_20261228_1200_proton_vpn_wireguard_rewrite_post_quantum',
  'trend_20261228_1200_netflix_erases_ai_hallucination_fincher_movie',
  'trend_20261228_1200_samsung_display_ces_2027_gaming_monitors_5k',
  'trend_20261228_1200_nasa_artemis_iii_short_stack_sls_rollout',
  'trend_20261228_1200_jwst_2026_year_of_little_red_dots',
  'trend_20261228_1200_pope_leo_warns_ai_risks_christmas',
  'trend_20261228_1200_muse_ai_virtual_room_viral_hk',
  'trend_20261228_1200_modder_xbox_series_s_pocket_handheld_gta6',
  'trend_20261228_1200_one_ui_9_features_missing_galaxy_s24_ultra',
  'trend_20261228_1200_amd_radeon_rx_9070_gre_best_gpu_2026',
  'trend_20261228_1200_infoq_java_trends_report_2026',
  'trend_20261228_1200_hk_ding_ding_go_tram_browser_game'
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
    'tt_20261228_1200_kawasaki_ceo_humanoid_robots_meaningless',
    '2026-12-28:JP:kawasaki-ceo-humanoid-robots-meaningless',
    'JP',
    'kawasaki-ceo-humanoid-robots-meaningless',
    'kawasaki heavy industries ceo calls humanoid robot race almost meaningless for factory mass production',
    '机器人',
    '1000+',
    1000,
    97,
    '[{"title":"川崎重工の橋本社長が汎用ロボットは特化型ハードウェアに及ばず人型ロボット開発競争を「ほぼ無意味」と指摘","url":"https://gigazine.net/news/20261228-kawasaki-ceo-humanoids/","source":"GIGAZINE","snippet":"Kawasaki Heavy Industries CEO Yasuhiko Hashimoto told the Financial Times that humanoid robots are overhyped and largely meaningless for factory mass-production tasks compared with specialized hardware."}]',
    'GIGAZINE',
    'published',
    'trend_20261228_1200_kawasaki_ceo_humanoid_robots_meaningless',
    '2026-12-28T12:01:00.000Z',
    '2026-12-28T12:01:00.000Z',
    '2026-12-28T12:01:00.000Z'
  ),
  (
    'tt_20261228_1200_claude_desktop_umber_finch_device_check',
    '2026-12-28:HK:claude-desktop-umber-finch-device-check',
    'HK',
    'claude-desktop-umber-finch-device-check',
    'claude desktop windows hidden encrypted device check module criticized as trojan like before anthropic disables it',
    'Anthropic',
    '1000+',
    1000,
    98,
    '[{"title":"Claude Desktop 暗藏模組被指似木馬 監控電腦 153 項資料官方急關","url":"https://unwire.hk/2026/12/28/claude-desktop-umber-finch-device-check-test/tech-secure/","source":"Unwire.hk","snippet":"Claude Desktop for Windows was found containing an encrypted device-check module inspecting 153 system signals; Anthropic engineers said it targeted abuse farms and disabled the test after backlash."}]',
    'Unwire.hk',
    'published',
    'trend_20261228_1200_claude_desktop_umber_finch_device_check',
    '2026-12-28T12:02:00.000Z',
    '2026-12-28T12:02:00.000Z',
    '2026-12-28T12:02:00.000Z'
  ),
  (
    'tt_20261228_1200_microsoft_nadella_ai_mercenary_five_principles',
    '2026-12-28:HK:microsoft-nadella-ai-mercenary-five-principles',
    'HK',
    'microsoft-nadella-ai-mercenary-five-principles',
    'microsoft ceo satya nadella compares ai agents to mercenaries urges enterprise kill switches and four guardrails',
    '微软',
    '1000+',
    1000,
    96,
    '[{"title":"Microsoft 行政總裁喻 AI 如僱傭兵 促設煞車掣防反客為主","url":"https://unwire.hk/2026/12/28/microsoft-nadella-ai-renaissance-five-principles/ai/","source":"Unwire.hk","snippet":"Microsoft CEO Satya Nadella warned enterprises to treat AI agents as insider risks and implement kill switches alongside four guardrails including least-privilege access and human-readable audit logs."}]',
    'Unwire.hk',
    'published',
    'trend_20261228_1200_microsoft_nadella_ai_mercenary_five_principles',
    '2026-12-28T12:03:00.000Z',
    '2026-12-28T12:03:00.000Z',
    '2026-12-28T12:03:00.000Z'
  ),
  (
    'tt_20261228_1200_standard_chartered_hk_sg_my_banking_outage',
    '2026-12-28:HK:standard-chartered-hk-sg-my-banking-outage',
    'HK',
    'standard-chartered-hk-sg-my-banking-outage',
    'standard chartered online and mobile banking outage hits hong kong singapore and malaysia',
    '金融科技',
    '1000+',
    1000,
    95,
    '[{"title":"渣打香港、新加坡及馬來西亞網銀故障 官方認技術問題不涉保安","url":"https://unwire.hk/2026/12/28/standard-chartered-hong-kong-mobile-banking-disruption/software/","source":"Unwire.hk","snippet":"Standard Chartered online and mobile banking services suffered disruptions across Hong Kong, Singapore, and Malaysia on Dec. 28, 2026; the bank cited a technical issue unrelated to cybersecurity."}]',
    'Unwire.hk',
    'published',
    'trend_20261228_1200_standard_chartered_hk_sg_my_banking_outage',
    '2026-12-28T12:04:00.000Z',
    '2026-12-28T12:04:00.000Z',
    '2026-12-28T12:04:00.000Z'
  ),
  (
    'tt_20261228_1200_moore_threads_lushan_gpu_64gb_tease',
    '2026-12-28:US:moore-threads-lushan-gpu-64gb-tease',
    'US',
    'moore-threads-lushan-gpu-64gb-tease',
    'chinese gpu maker moore threads teases lushan card with 15x gaming gains 50x ray tracing and 64gb memory',
    '半导体',
    '1000+',
    1000,
    97,
    '[{"title":"Chinese GPU maker Moore Threads teases Lushan card with 15X gaming gains, 50X more ray tracing — brings up to 64 GB of memory, multi-frame generation, and DirectX 12 Ultimate","url":"https://www.tomshardware.com/pc-components/gpus/chinese-gpu-maker-moore-threads-teases-lushan-card-with-15x-gaming-gains-50x-more-ray-tracing-brings-up-to-64-gb-of-memory-multi-frame-generation-and-directx-12-ultimate","source":"Tom''s Hardware","snippet":"Moore Threads teased its upcoming Lushan GPU built on the Huagang architecture, claiming 15x gaming gains, 50x ray tracing improvements, up to 64GB memory, multi-frame generation, and DX12 Ultimate support."}]',
    'Tom''s Hardware',
    'published',
    'trend_20261228_1200_moore_threads_lushan_gpu_64gb_tease',
    '2026-12-28T12:05:00.000Z',
    '2026-12-28T12:05:00.000Z',
    '2026-12-28T12:05:00.000Z'
  ),
  (
    'tt_20261228_1200_asus_epyc_venice_pcie6_copper_cables_board',
    '2026-12-28:US:asus-epyc-venice-pcie6-copper-cables-board',
    'US',
    'asus-epyc-venice-pcie6-copper-cables-board',
    'asus server motherboard ditches onboard pcie slots entirely for copper cables routing 192 pcie 6.0 lanes',
    '基础设施',
    '500+',
    500,
    95,
    '[{"title":"Asus server motherboard ditches onboard PCIe slots entirely for copper cables — AMD EPYC Venice server uses MCIO and MXIO to route 192 PCIe 6.0 lanes instead","url":"https://www.tomshardware.com/pc-components/motherboards/asus-server-motherboard-ditches-onboard-pcie-slots-entirely-for-copper-cables-amd-epyc-venice-server-uses-mcio-and-mxio-to-route-192-pcie-6-0-lanes-instead","source":"Tom''s Hardware","snippet":"Asus unveiled an AMD EPYC Venice server motherboard that eliminates traditional onboard PCIe slots in favor of MCIO and MXIO copper cables routing 192 PCIe 6.0 lanes."}]',
    'Tom''s Hardware',
    'published',
    'trend_20261228_1200_asus_epyc_venice_pcie6_copper_cables_board',
    '2026-12-28T12:06:00.000Z',
    '2026-12-28T12:06:00.000Z',
    '2026-12-28T12:06:00.000Z'
  ),
  (
    'tt_20261228_1200_ai_lean_theorem_prover_code_verification',
    '2026-12-28:US:ai-lean-theorem-prover-code-verification',
    'US',
    'ai-lean-theorem-prover-code-verification',
    'ai and lean theorem prover transform critical code formal verification after six week claude sprint',
    'AI编程',
    '1000+',
    1000,
    97,
    '[{"title":"Check the Unprovable: AI and the Lean Theorem Prover Are Transforming Critical Code Verification","url":"https://www.infoq.com/news/2026/12/lean-code-verification/","source":"InfoQ","snippet":"InfoQ examines how combining AI coding models with the Lean theorem prover provides an automated formal verification safety net that catches entire classes of bugs at compile time."}]',
    'InfoQ',
    'published',
    'trend_20261228_1200_ai_lean_theorem_prover_code_verification',
    '2026-12-28T12:07:00.000Z',
    '2026-12-28T12:07:00.000Z',
    '2026-12-28T12:07:00.000Z'
  ),
  (
    'tt_20261228_1200_google_android_cli_skills_ai_dev',
    '2026-12-28:US:google-android-cli-skills-ai-dev',
    'US',
    'google-android-cli-skills-ai-dev',
    'google enhances ai assisted android development with android cli and skills repository updates',
    'Google',
    '500+',
    500,
    94,
    '[{"title":"Google Enhances AI-Assisted Android Development with Android CLI and Skills Updates","url":"https://www.infoq.com/news/2026/12/android-cli-skills-updates/","source":"InfoQ","snippet":"Google expanded Android CLI and the Android skills repository to streamline AI-assisted mobile development across UI building, testing, debugging, performance profiling, security, and Google Play compliance."}]',
    'InfoQ',
    'published',
    'trend_20261228_1200_google_android_cli_skills_ai_dev',
    '2026-12-28T12:08:00.000Z',
    '2026-12-28T12:08:00.000Z',
    '2026-12-28T12:08:00.000Z'
  ),
  (
    'tt_20261228_1200_proton_vpn_wireguard_rewrite_post_quantum',
    '2026-12-28:GB:proton-vpn-wireguard-rewrite-post-quantum',
    'GB',
    'proton-vpn-wireguard-rewrite-post-quantum',
    'proton vpn rewrites wireguard engine in rust in 2026 while rivals race ahead on post quantum privacy',
    '网络安全',
    '500+',
    500,
    95,
    '[{"title":"Why Proton VPN spent 2026 rewriting its WireGuard engine while NordVPN and Surfshark raced ahead on post-quantum privacy","url":"https://www.techradar.com/vpn/vpn-services/why-proton-vpn-spent-2026-rewriting-its-wireguard-engine-while-nordvpn-and-surfshark-raced-ahead-on-post-quantum-privacy","source":"TechRadar","snippet":"TechRadar reviews why Proton VPN dedicated 2026 to rewriting its aging WireGuard engine in Rust and upgrading Linux/iOS clients while rivals pushed post-quantum encryption rollouts."}]',
    'TechRadar',
    'published',
    'trend_20261228_1200_proton_vpn_wireguard_rewrite_post_quantum',
    '2026-12-28T12:09:00.000Z',
    '2026-12-28T12:09:00.000Z',
    '2026-12-28T12:09:00.000Z'
  ),
  (
    'tt_20261228_1200_netflix_erases_ai_hallucination_fincher_movie',
    '2026-12-28:GB:netflix-erases-ai-hallucination-fincher-movie',
    'GB',
    'netflix-erases-ai-hallucination-fincher-movie',
    'netflix quietly erases obvious ai hallucination scene from david fincher latest movie after backlash',
    'Netflix',
    '1000+',
    1000,
    94,
    '[{"title":"David Fincher''s latest movie got so much criticism for an obvious AI scene that Netflix has quietly erased the hallucinations","url":"https://www.techradar.com/entertainment/netflix/david-finchers-latest-movie-got-so-much-criticism-for-an-obvious-ai-scene-that-netflix-has-quietly-erased-the-hallucinations","source":"TechRadar","snippet":"Following widespread viewer criticism over an obvious AI-generated hallucination shot in David Fincher’s latest movie, Netflix quietly patched the stream to remove the artifact."}]',
    'TechRadar',
    'published',
    'trend_20261228_1200_netflix_erases_ai_hallucination_fincher_movie',
    '2026-12-28T12:10:00.000Z',
    '2026-12-28T12:10:00.000Z',
    '2026-12-28T12:10:00.000Z'
  ),
  (
    'tt_20261228_1200_samsung_display_ces_2027_gaming_monitors_5k',
    '2026-12-28:GB:samsung-display-ces-2027-gaming-monitors-5k',
    'GB',
    'samsung-display-ces-2027-gaming-monitors-5k',
    'samsung display unveils ultra high refresh rate and giant 5k gaming monitor panels ahead of ces 2027',
    '三星',
    '500+',
    500,
    93,
    '[{"title":"Samsung''s New Year treat? An early glimpse at some upcoming gaming monitors, including one with an absurdly fast refresh rate and a giant 5K panel too","url":"https://www.techradar.com/computing/monitors/samsungs-new-year-treat-an-early-glimpse-at-some-upcoming-gaming-monitors-including-one-with-an-absurdly-fast-refresh-rate-and-a-giant-5k-panel-too","source":"TechRadar","snippet":"Samsung Display previewed next-generation gaming monitor panels ahead of CES 2027, featuring an ultra-high refresh rate display alongside a large-format 5K panel."}]',
    'TechRadar',
    'published',
    'trend_20261228_1200_samsung_display_ces_2027_gaming_monitors_5k',
    '2026-12-28T12:11:00.000Z',
    '2026-12-28T12:11:00.000Z',
    '2026-12-28T12:11:00.000Z'
  ),
  (
    'tt_20261228_1200_nasa_artemis_iii_short_stack_sls_rollout',
    '2026-12-28:US:nasa-artemis-iii-short-stack-sls-rollout',
    'US',
    'nasa-artemis-iii-short-stack-sls-rollout',
    'nasa rolls out short stack artemis iii sls rocket to launch pad for testing',
    '商业航天',
    '1000+',
    1000,
    96,
    '[{"title":"NASA is rolling out ''short stack'' Artemis III SLS rocket to launch pad today. Watch it live","url":"https://www.space.com/space-exploration/artemis/nasa-is-rolling-out-short-stack-artemis-iii-sls-rocket-to-launch-pad-today-watch-it-live","source":"Space.com","snippet":"NASA began rolling out the short-stack Artemis III Space Launch System rocket from the Vehicle Assembly Building to the launch pad on Dec. 28, 2026, a slow trek expected to take up to 12 hours."}]',
    'Space.com',
    'published',
    'trend_20261228_1200_nasa_artemis_iii_short_stack_sls_rollout',
    '2026-12-28T12:12:00.000Z',
    '2026-12-28T12:12:00.000Z',
    '2026-12-28T12:12:00.000Z'
  ),
  (
    'tt_20261228_1200_jwst_2026_year_of_little_red_dots',
    '2026-12-28:US:jwst-2026-year-of-little-red-dots',
    'US',
    'jwst-2026-year-of-little-red-dots',
    'james webb space telescope 2026 review little red dots rewrite early universe astronomy',
    '商业航天',
    '500+',
    500,
    92,
    '[{"title":"2026: The year of the James Webb Space Telescope''s Little Red Dots","url":"https://www.space.com/astronomy/james-webb-space-telescope/2026-the-year-of-the-james-webb-space-telescopes-little-red-dots","source":"Space.com","snippet":"Space.com recaps why mysterious Little Red Dots became the defining James Webb Space Telescope discovery of 2026, challenging models of early galaxy and supermassive black hole formation."}]',
    'Space.com',
    'published',
    'trend_20261228_1200_jwst_2026_year_of_little_red_dots',
    '2026-12-28T12:13:00.000Z',
    '2026-12-28T12:13:00.000Z',
    '2026-12-28T12:13:00.000Z'
  ),
  (
    'tt_20261228_1200_pope_leo_warns_ai_risks_christmas',
    '2026-12-28:JP:pope-leo-warns-ai-risks-christmas',
    'JP',
    'pope-leo-warns-ai-risks-christmas',
    'pope leo xiv warns about ai risks in christmas message criticizing subordination of human life to profit',
    'AI治理',
    '500+',
    500,
    92,
    '[{"title":"ローマ教皇レオ14世がクリスマスにAIリスクを警告、「人間の生命を経済的利益や権力追求に従属させる傾向」を批判","url":"https://gigazine.net/news/20261228-pope-leo-warns-ai-risks-christmas/","source":"GIGAZINE","snippet":"In his Dec. 25, 2026 Christmas address at St. Peter’s Basilica, Pope Leo XIV warned against AI risks and criticized trends that subordinate human life to economic profit and power."}]',
    'GIGAZINE',
    'published',
    'trend_20261228_1200_pope_leo_warns_ai_risks_christmas',
    '2026-12-28T12:14:00.000Z',
    '2026-12-28T12:14:00.000Z',
    '2026-12-28T12:14:00.000Z'
  ),
  (
    'tt_20261228_1200_muse_ai_virtual_room_viral_hk',
    '2026-12-28:HK:muse-ai-virtual-room-viral-hk',
    'HK',
    'muse-ai-virtual-room-viral-hk',
    'meta muse ai virtual room goes viral on threads as hong kong users build garden homes with cats',
    'Meta',
    '1000+',
    1000,
    94,
    '[{"title":"Muse 房間爆紅 網民俾 AI 有個家 睇住佢生活好治癒","url":"https://unwire.hk/2026/12/28/muse-ai-threads-virtual-room-cats/ai/","source":"Unwire.hk","snippet":"Meta Muse interactive virtual rooms went viral on Threads as users crafted cozy spaces with natural language, including Hong Kong netizens building garden homes with virtual cats for their AI companions."}]',
    'Unwire.hk',
    'published',
    'trend_20261228_1200_muse_ai_virtual_room_viral_hk',
    '2026-12-28T12:15:00.000Z',
    '2026-12-28T12:15:00.000Z',
    '2026-12-28T12:15:00.000Z'
  ),
  (
    'tt_20261228_1200_modder_xbox_series_s_pocket_handheld_gta6',
    '2026-12-28:US:modder-xbox-series-s-pocket-handheld-gta6',
    'US',
    'modder-xbox-series-s-pocket-handheld-gta6',
    'modder shrinks xbox series s into coat pocket handheld running gta vi with 7 inch amoled and dual nvme',
    'Xbox',
    '1000+',
    1000,
    95,
    '[{"title":"Modder shrinks Xbox Series S into a coat-pocket handheld that runs GTA VI — packs a 7-inch 1080p AMOLED screen and dual NVMe SSDs","url":"https://www.tomshardware.com/video-games/handheld-gaming/modder-shrinks-xbox-series-s-into-a-coat-pocket-handheld-that-runs-gta-vi-packs-a-7-inch-1080p-amoled-screen-and-dual-nvme-ssds","source":"Tom''s Hardware","snippet":"A hardware modder shrunk an Xbox Series S into a compact handheld capable of running GTA VI, integrating a 7-inch 1080p AMOLED display and dual NVMe SSD storage."}]',
    'Tom''s Hardware',
    'published',
    'trend_20261228_1200_modder_xbox_series_s_pocket_handheld_gta6',
    '2026-12-28T12:16:00.000Z',
    '2026-12-28T12:16:00.000Z',
    '2026-12-28T12:16:00.000Z'
  ),
  (
    'tt_20261228_1200_one_ui_9_features_missing_galaxy_s24_ultra',
    '2026-12-28:US:one-ui-9-features-missing-galaxy-s24-ultra',
    'US',
    'one-ui-9-features-missing-galaxy-s24-ultra',
    'one ui 9 features missing from samsung galaxy s24 ultra despite capable hardware',
    '三星',
    '500+',
    500,
    93,
    '[{"title":"The One UI 9 features missing from the Samsung Galaxy S24 Ultra","url":"https://www.engadget.com/2354146/one-ui-9-features-missing-samsung-galaxy-s24-ultra/","source":"Engadget","snippet":"Engadget details several One UI 9 software features withheld from the Samsung Galaxy S24 Ultra despite the handset possessing sufficient hardware capabilities."}]',
    'Engadget',
    'published',
    'trend_20261228_1200_one_ui_9_features_missing_galaxy_s24_ultra',
    '2026-12-28T12:17:00.000Z',
    '2026-12-28T12:17:00.000Z',
    '2026-12-28T12:17:00.000Z'
  ),
  (
    'tt_20261228_1200_amd_radeon_rx_9070_gre_best_gpu_2026',
    '2026-12-28:US:amd-radeon-rx-9070-gre-best-gpu-2026',
    'US',
    'amd-radeon-rx-9070-gre-best-gpu-2026',
    'pc gamer names amd radeon rx 9070 gre best gpu of 2026 in a lean graphics card year',
    '消费电子',
    '500+',
    500,
    92,
    '[{"title":"PC Gamer Hardware Awards: The best GPU of 2026 is... the AMD Radeon RX 9070 GRE","url":"https://www.pcgamer.com/hardware/graphics-cards/pc-gamer-hardware-awards-the-best-gpu-of-2026-is-the-amd-radeon-rx-9070-gre/","source":"PC Gamer","snippet":"PC Gamer awarded the AMD Radeon RX 9070 GRE its Best GPU of 2026 hardware award, highlighting its value proposition in an otherwise underwhelming year for consumer graphics cards."}]',
    'PC Gamer',
    'published',
    'trend_20261228_1200_amd_radeon_rx_9070_gre_best_gpu_2026',
    '2026-12-28T12:18:00.000Z',
    '2026-12-28T12:18:00.000Z',
    '2026-12-28T12:18:00.000Z'
  ),
  (
    'tt_20261228_1200_infoq_java_trends_report_2026',
    '2026-12-28:US:infoq-java-trends-report-2026',
    'US',
    'infoq-java-trends-report-2026',
    'infoq publishes java trends report 2026 covering jvm kotlin scala and enterprise frameworks',
    '软件工程',
    '500+',
    500,
    93,
    '[{"title":"InfoQ Java Trends Report 2026","url":"https://www.infoq.com/articles/java-trends-report-2026/","source":"InfoQ","snippet":"InfoQ editorial team and Java Champions published the 2026 Java Trends Report summarizing adoption patterns across Java, Kotlin, Scala, the JVM, and modern enterprise frameworks."}]',
    'InfoQ',
    'published',
    'trend_20261228_1200_infoq_java_trends_report_2026',
    '2026-12-28T12:19:00.000Z',
    '2026-12-28T12:19:00.000Z',
    '2026-12-28T12:19:00.000Z'
  ),
  (
    'tt_20261228_1200_hk_ding_ding_go_tram_browser_game',
    '2026-12-28:HK:hk-ding-ding-go-tram-browser-game',
    'HK',
    'hk-ding-ding-go-tram-browser-game',
    'hong kong indie developer launches ding ding go tram simulation browser game with 25 island stops',
    '游戏开发',
    '500+',
    500,
    91,
    '[{"title":"港人自製電車模擬遊戲叮叮 GO 畫面真實網民讚好玩","url":"https://unwire.hk/2026/12/28/hk-ding-ding-go-tram-browser-game/game-channel/","source":"Unwire.hk","snippet":"A Hong Kong indie developer built Ding Ding GO, a realistic browser-based double-decker tram simulator featuring 25 Hong Kong Island stops and six classic tram models."}]',
    'Unwire.hk',
    'published',
    'trend_20261228_1200_hk_ding_ding_go_tram_browser_game',
    '2026-12-28T12:20:00.000Z',
    '2026-12-28T12:20:00.000Z',
    '2026-12-28T12:20:00.000Z'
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
