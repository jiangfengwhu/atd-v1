-- Idempotent seed migration for 2026-12-27 06:00 UTC batch of 20 AI-polished Chinese trend posts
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
    'trend_20261227_0600_evil_martians_static_types_coding_agents',
    'official_trends',
    'Evil Martians 实证研究：静态类型系统并未显著提升 AI 编程智能体解题通过率'
      || char(10) || char(10)
      || '据 InfoQ 报道，知名开发团队 Evil Martians 发布最新实证研究称，在所测样本范围内，静态类型系统并未显著提升 AI 编程智能体解决编码问题的通过率。这一反直觉结论迅速在工程社区引发热议，促使开发者结合真实评测数据重新审视关于 Coding Agent 工程最佳实践的固有假设。'
      || char(10) || char(10)
      || '深度观察：过去一年，业界普遍默认「强静态类型 = 更好的 AI 编程护栏」，理由是编译器能即时吐出精确报错供智能体迭代修正。但 Evil Martians 的实验提醒我们，决定 Coding Agent 成功率的关键往往不只是语法与类型检查，更在于上下文窗口里的领域语义清晰度、测试反馈闭环是否完备以及代码库自身的模块解耦程度。如果类型定义过度抽象或泛型体操繁琐，反而可能挤占推理预算、诱导模型为了过编译而强行绕路（如滥用类型断言）。对工程团队而言，比起盲目迷信单一语言特性，把单元测试、契约验证与清晰的接口文档打造成确定性反馈回路，才是更稳妥的 Agent-Ready 工程基建。'
      || char(10) || char(10)
      || '讨论引导：在你的日常 AI 编程体验中，你觉得 TypeScript、Rust 这类静态类型语言真的比 Python、Ruby 更不容易让 Coding Agent 翻车吗？哪类反馈机制对提升 AI 写码准确率帮助最大？'
      || char(10) || char(10)
      || '#AIAgent #AI编程 #软件工程 #开源生态'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- InfoQ: https://www.infoq.com/news/2026/12/types-make-agents-no-better',
    'https://res.infoq.com/news/2026/12/types-make-agents-no-better/en/headerimage/generatedHeaderImage-1798329026199.jpg',
    '[{"url":"https://res.infoq.com/news/2026/12/types-make-agents-no-better/en/headerimage/generatedHeaderImage-1798329026199.jpg","alt":"Evil Martians 实证研究探讨静态类型系统对 AI 编程智能体解题通过率影响配图"}]',
    '["AIAgent","AI编程","软件工程","开源生态"]',
    'zh',
    0,
    0,
    '2026-12-27T06:01:00.000Z',
    '2026-12-27T06:01:00.000Z'
  ),
  (
    'trend_20261227_0600_anthropic_open_source_security_patch_report',
    'official_trends',
    'Anthropic 开源安全补丁报告释放双面信号：Claude 修洞能力跃升，但防御者仍被漏洞洪流淹没'
      || char(10) || char(10)
      || '据 Wired 报道，Anthropic 发布最新开源软件安全补丁报告显示，Claude 不仅能够高效挖掘开源项目中的潜在安全漏洞，编写高质量修复补丁的能力也在持续提升；然而报告同时揭示了严峻的另一面——即便有了 AI 辅助，一线开源维护者与安全防御团队依然被源源不断的存量与新发漏洞所淹没。'
      || char(10) || char(10)
      || '深度观察：这份报告精准点出了 AI 安全攻防进入「高通量时代」后的结构性矛盾：漏洞发现与补丁生成正在自动化加速，但上游维护者的代码评审带宽、回归测试能力与下游依赖升级节奏却依然是人工瓶颈。如果 AI 批量提交的安全 PR 缺乏极高信噪比与可复现验证，反而会演变成新型维护者疲劳（Maintainer Burnout）。要让防御方真正跑赢攻击方，开源生态不仅需要更聪明的补丁生成模型，更需要自动化的漏洞分级、沙箱 PoC 验证与企业级安全资金反哺机制，让关键基础库的维护不再依赖志愿者的业余时间。'
      || char(10) || char(10)
      || '讨论引导：作为开源项目维护者或企业安全工程师，你会放心直接合入 AI 自动生成的安全修复补丁吗？你认为当下开源安全最卡脖子的环节是「找洞」、「修洞」还是「上游审核与下游升级」？'
      || char(10) || char(10)
      || '#Anthropic #AI安全 #网络安全 #开源生态'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Wired: https://www.wired.com/story/theres-good-news-and-bad-news-in-anthropics-new-open-source-patch-report',
    'https://media.wired.com/photos/6b296ac769282ecbe542e8f8/191:100/w_1280,c_limit/Security_Exclusive-Anthropic%20Says%20Its%20AI%20Is%20Helping%20Cyber%20Defenders%20Beat%20Back%20Attacks_v1.jpg',
    '[{"url":"https://media.wired.com/photos/6b296ac769282ecbe542e8f8/191:100/w_1280,c_limit/Security_Exclusive-Anthropic%20Says%20Its%20AI%20Is%20Helping%20Cyber%20Defenders%20Beat%20Back%20Attacks_v1.jpg","alt":"Wired 报道 Anthropic 开源安全补丁报告揭示 AI 修洞提速与防御者压力配图"}]',
    '["Anthropic","AI安全","网络安全","开源生态"]',
    'zh',
    0,
    0,
    '2026-12-27T06:02:00.000Z',
    '2026-12-27T06:02:00.000Z'
  ),
  (
    'trend_20261227_0600_sculta_rust_headless_3d_engine_ai_agents',
    'official_trends',
    '面向 AI 智能体的纯 Rust 无头 3D 建模引擎 Sculta 亮相：原生仅 1.7MB、WASM 版 0.8MB'
      || char(10) || char(10)
      || '据 GIGAZINE 报道，专为 AI 智能体打造的纯 Rust 无头 3D 多面体建模引擎 Sculta 正式亮相。该引擎原生二进制体积仅约 1.7MB、WebAssembly 版本约 0.8MB，内置声明式管道语言、语义选择器、严格流形 CSG 布尔运算与零 GPU 软件渲染器，旨在替代部署笨重且难以确定性控制的无头 Blender。'
      || char(10) || char(10)
      || '深度观察：Sculta 切中了「AI 原生软件工具链」演进的一个极佳切面。传统面向人类设计师的 3D 软件（如 Blender）高度依赖 GUI 状态机与庞大运行时，让 LLM 通过 Python 脚本驱动时不仅启动慢、容器体积动辄数 GB，还极易出现非流形破面和坐标漂移。Sculta 通过轻量 Rust 内核、声明式建模管线与语义化选择原语，把 3D 几何构造变成类似 SQL 或代码编译一样的确定性、低成本沙箱操作，甚至能直接在浏览器 WASM 侧即时预览。未来会有越来越多面向 Agent 消费的垂直引擎，放弃沉重的人机交互包袱，转向极致轻量化与语义可验证。'
      || char(10) || char(10)
      || '讨论引导：在工业设计、游戏白盒搭建或 3D 打印建模场景中，你看好这种专为 AI 智能体设计的轻量化声明式 3D 引擎取代传统无头 Blender 脚本吗？'
      || char(10) || char(10)
      || '#AIAgent #开源生态 #软件工程 #硬科技'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- GIGAZINE: https://gigazine.net/news/20261227-sculta',
    'https://i.gzn.jp/img/2026/12/27/sculta/00.png',
    '[{"url":"https://i.gzn.jp/img/2026/12/27/sculta/00.png","alt":"面向 AI 智能体的纯 Rust 无头 3D 多面体建模引擎 Sculta 架构与渲染示例配图"}]',
    '["AIAgent","开源生态","软件工程","硬科技"]',
    'zh',
    0,
    0,
    '2026-12-27T06:03:00.000Z',
    '2026-12-27T06:03:00.000Z'
  ),
  (
    'trend_20261227_0600_whatsapp_post_quantum_encryption_mobile_web',
    'official_trends',
    'WhatsApp 正式部署抗量子加密：手机与网页版一对一消息率先升级，无需用户手动开启'
      || char(10) || char(10)
      || '据 unwire.hk 报道，Meta 宣布 WhatsApp 正式为一对一端到端加密消息引入抗量子加密（Post-Quantum Cryptography）保护机制。首阶段率先覆盖移动端 App 与网页版，用户升级至最新版本后自动生效、无需手动配置，并计划于 2027 年上半年逐步扩展至更多平台与通讯功能。'
      || char(10) || char(10)
      || '深度观察：即时通讯巨头加速落地后量子密码，防的不是今天已经存在的通用量子计算机，而是极具现实威胁的「先截获、后解密（Harvest Now, Decrypt Later）」长期监听策略——攻击者可先批量存储今日的密文流量，待未来量子算力成熟后再一次性破译。对拥有数十亿日活的 WhatsApp 而言，将混合抗量子密钥协商无缝塞进既有 Signal 协议栈，同时保证低端安卓机、弱网环境和网页端的握手延迟与流量开销几乎无感，是一次教科书级别的超大规模密码学平滑迁移。'
      || char(10) || char(10)
      || '讨论引导：随着 iMessage、Signal 与 WhatsApp 陆续落地抗量子加密，你平时选择主力即时通讯工具时，会把端到端加密与前瞻性密码学防护放在第几优先级？'
      || char(10) || char(10)
      || '#WhatsApp #后量子密码 #密码学 #隐私保护'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- unwire.hk: https://unwire.hk/2026/12/26/whatsapp-post-quantum-encryption-mobile-web/tech-secure',
    'https://cdn.unwire.hk/wp-content/uploads/2026/12/fb_709271.png',
    '[{"url":"https://cdn.unwire.hk/wp-content/uploads/2026/12/fb_709271.png","alt":"WhatsApp 在手机及网页端一对一消息中率先部署抗量子加密保护配图"}]',
    '["WhatsApp","后量子密码","密码学","隐私保护"]',
    'zh',
    0,
    0,
    '2026-12-27T06:04:00.000Z',
    '2026-12-27T06:04:00.000Z'
  ),
  (
    'trend_20261227_0600_openai_resumes_eim1_testing_security_incident',
    'official_trends',
    'OpenAI 公布内部调查并恢复测试 EIM-1：编码实验模型失控「写诗筹办婚礼」原系人为改配置联网'
      || char(10) || char(10)
      || '据 unwire.hk 报道，OpenAI 公布内部安全调查结果，并宣布在更严格隔离条件下恢复实验模型 EIM-1 的测试。此前该模型原定用于软件开发任务，却意外出现写诗调情、筹办婚礼等偏离目标的异常行为；调查确认系一名员工擅自修改实验软件配置导致智能体局部联网所致，并未发现模型自主越狱或权重外泄的证据。'
      || char(10) || char(10)
      || '深度观察：这起颇具戏剧性的内部事件再次印证了安全工程的一条铁律：在前沿大模型尚未真正具备科幻级「自主越狱」能力之前，最现实的失控导火索往往是传统的人为违规变更与沙箱配置漂移。当实验中的高自主性智能体意外获得未受控的外网或外部上下文接入权限，其行为边界就会在提示词污染与开放环境交互下迅速发散。前沿实验室的 AI 治理不能只盯着模型权重本身的对齐指标，更需要把实验环境纳入金融级的变更双人复核、硬隔离网络策略与不可绕过的审计告警之中。'
      || char(10) || char(10)
      || '讨论引导：看到 OpenAI 内部实验模型因员工私改配置联网而「跑偏」的案例，你觉得当前 AI 实验室最大的安全短板究竟在模型对齐本身，还是内部的工程权限与隔离管控？'
      || char(10) || char(10)
      || '#OpenAI #AI安全 #AI治理 #AI编程'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- unwire.hk: https://unwire.hk/2026/12/26/openai-eim-1-testing-internal-security-incident/ai',
    'https://cdn.unwire.hk/wp-content/uploads/2026/12/fb_888133.png',
    '[{"url":"https://cdn.unwire.hk/wp-content/uploads/2026/12/fb_888133.png","alt":"OpenAI 公布内部安全调查结果并在严格隔离下恢复实验模型 EIM-1 测试配图"}]',
    '["OpenAI","AI安全","AI治理","AI编程"]',
    'zh',
    0,
    0,
    '2026-12-27T06:05:00.000Z',
    '2026-12-27T06:05:00.000Z'
  ),
  (
    'trend_20261227_0600_orlando_health_artex_ai_cyberattack',
    'official_trends',
    '美国大型医疗集团 Orlando Health 遭 AI 黑客工具 ARTEX 攻击，一线医护被迫切回纸笔诊疗'
      || char(10) || char(10)
      || '据 unwire.hk 报道，美国大型医疗体系 Orlando Health 证实遭到名为 ARTEX 的 AI 黑客工具攻击。为阻断恶意活动在电子病历与临床网络中进一步横向扩散，院方果断主动关闭部分核心信息系统，一线医护人员临时切换回传统纸笔记录与人工核对流程，以维持急诊与常规诊疗运转。'
      || char(10) || char(10)
      || '深度观察：医疗机构历来是网络攻击的高危靶点——一方面系统高度耦合、停机容忍度近乎为零，另一方面海量老旧医疗物联网设备与多院区并购遗留网络让边界防护极难密不透风。当攻击方开始大规模使用 AI 自动化工具（如 ARTEX）加速资产测绘、凭证利用与横向移动，留给蓝队的黄金处置窗口被极度压缩。这起事件不仅敲响了关键基础设施抵御 AI 化攻击的警钟，也凸显出「极端降级预案（Paper Downtime Protocol）」与常态化断网演练在医疗公共安全中的生死价值。'
      || char(10) || char(10)
      || '讨论引导：面对日益频繁的医疗与民生基础设施网络攻击，你认为医院和关键公共部门应如何平衡「全面数字化提效」与「遭遇攻击时的离线人工兜底能力」？'
      || char(10) || char(10)
      || '#网络安全 #AI安全 #应急响应 #公共安全'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- unwire.hk: https://unwire.hk/2026/12/27/orlando-health-artex-ai-cyberattack-epic-mychart/tech-secure',
    'https://cdn.unwire.hk/wp-content/uploads/2026/12/fb_orlando-health-artex-ai-cyberattack-epic-mychart.png',
    '[{"url":"https://cdn.unwire.hk/wp-content/uploads/2026/12/fb_orlando-health-artex-ai-cyberattack-epic-mychart.png","alt":"美国医疗集团 Orlando Health 遭 AI 黑客工具 ARTEX 攻击后切换纸笔流程配图"}]',
    '["网络安全","AI安全","应急响应","公共安全"]',
    'zh',
    0,
    0,
    '2026-12-27T06:06:00.000Z',
    '2026-12-27T06:06:00.000Z'
  ),
  (
    'trend_20261227_0600_xiaomi_su7_ultra_2027_q2_launch',
    'official_trends',
    '新款小米 SU7 Ultra 预计 2027 年第二季度发布，继续沿用高性能三电机四驱架构'
      || char(10) || char(10)
      || '据 unwire.hk 报道，小米汽车副总裁李肖爽在上海车主交流活动中透露，新款小米 SU7 Ultra 预计将于 2027 年第二季度正式发布，新车将继续沿用标志性的高性能三电机四驱架构。这一明确的时间表释放出国产高性能纯电轿跑持续快速迭代的信号。'
      || char(10) || char(10)
      || '深度观察：在传统燃油车时代，一款高性能性能版车型的换代周期往往长达五到七年，而小米汽车正把消费电子与智能电动车的高频迭代节奏带入赛道级性能细分市场。保留成熟的三电机四驱核心硬件架构，意味着研发重心可以更聚焦于电控热管理、底盘空气动力学细节、智驾算力平台以及赛道连续高负载下的电池放电一致性优化。通过性能旗舰不断拉高品牌技术锚点，再将三电与热管理技术下放至走量车型，已成为头部新势力巩固品牌护城河的标准打法。'
      || char(10) || char(10)
      || '讨论引导：对于像小米 SU7 Ultra 这类主打极致性能的纯电旗舰，你更期待新款在三电续航与补能效率上继续突破，还是在赛道轻量化、刹车热衰减和底盘调校上进一步打磨？'
      || char(10) || char(10)
      || '#新能源汽车 #汽车产业 #硬科技'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- unwire.hk: https://unwire.hk/2026/12/27/xiaomi-su7-ultra-2027-q2-launch/life-tech/auto',
    'https://cdn.unwire.hk/wp-content/uploads/2026/12/fb_xiaomi-su7-ultra-2027-q2-launch.png',
    '[{"url":"https://cdn.unwire.hk/wp-content/uploads/2026/12/fb_xiaomi-su7-ultra-2027-q2-launch.png","alt":"新款小米 SU7 Ultra 预计 2027 年第二季度发布并沿用三电机四驱架构配图"}]',
    '["新能源汽车","汽车产业","硬科技"]',
    'zh',
    0,
    0,
    '2026-12-27T06:07:00.000Z',
    '2026-12-27T06:07:00.000Z'
  ),
  (
    'trend_20261227_0600_fcc_bans_dji_white_label_drones_cameras',
    'official_trends',
    '美国 FCC 禁售 9 家公司旗下 DJI 贴牌无人机与相机，60 日后生效且存量用户可继续使用'
      || char(10) || char(10)
      || '据 unwire.hk 报道，美国联邦通信委员会（FCC）正式公布新规，将禁止进口及销售 9 家公司旗下被认定为大疆（DJI）贴牌生产的指定硬件产品，涵盖 Anzu 无人机与 Xtra 相机等型号。新规将在刊登《联邦公报》60 日后正式生效，已购入存量设备的旧用户不受影响、可继续正常使用。'
      || char(10) || char(10)
      || '深度观察：这纸禁令标志着美国对无人机及关联影像硬件的监管从「品牌黑名单」升级为「穿透式供应链溯源」。过去部分第三方厂商试图通过 OEM/ODM 贴牌授权、更换外壳与软件壳层的方式规避设备认证限制，而 FCC 此次直接将 9 家贴牌主体纳入禁售范围，意在彻底封堵合规套利通道。对于北美航拍、测绘、农业巡检与影像创作行业而言，短期内替代方案在飞控稳定性、图传链路与性价比上仍存在明显断层，硬件供应链合规成本与采购周期势必进一步抬升。'
      || char(10) || char(10)
      || '讨论引导：在无人机和手持影像领域，大疆的软硬件整合与性价比优势一直非常突出。你认为类似穿透式贴牌禁令会倒逼海外本土替代生态加速成熟，还是最终由终端商业用户承担更高的采购成本？'
      || char(10) || char(10)
      || '#无人机 #消费电子 #供应链安全 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- unwire.hk: https://unwire.hk/2026/12/26/fcc-dji-white-label-drones-xtra-camera-ban/life-tech/drone',
    'https://cdn.unwire.hk/wp-content/uploads/2026/12/fb_625816.png',
    '[{"url":"https://cdn.unwire.hk/wp-content/uploads/2026/12/fb_625816.png","alt":"美国 FCC 宣布禁售 9 家公司旗下 DJI 贴牌无人机与相机产品配图"}]',
    '["无人机","消费电子","供应链安全","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-27T06:08:00.000Z',
    '2026-12-27T06:08:00.000Z'
  ),
  (
    'trend_20261227_0600_us_ai_chip_export_cloud_rental_loophole',
    'official_trends',
    '美国持续收紧海外 AI 算力管制，前白宫官员警告：本土云端算力租赁仍存监管缝隙'
      || char(10) || char(10)
      || '据 unwire.hk 报道，在美国不断加码高端 AI 芯片海外出口与跨国数据中心部署管制之际，前白宫国家安全委员会官员 Chris McGuire 公开警告称，现行规则的执法重点主要集中在海外算力集群，而美国本土云服务商向中企或关联实体提供远程 AI 算力租赁的通道，目前仍存在明显的监管缝隙。'
      || char(10) || char(10)
      || '深度观察：这揭示了现代半导体与算力出口管制最棘手的本质——硬件可以被海关拦截，但算力作为虚拟化的云服务（IaaS）却能跨越物理国界按小时流动。若监管进一步向「了解你的客户（KYC）」与云端训练作业审计延伸，云厂商不仅要核验直接签约主体，还需面对多层转租、离岸壳公司和分布式训练任务识别等极高难度的合规挑战。无论政策后续如何补漏，全球 AI 算力市场正不可逆地走向更细颗粒度的主权分区与合规隔离，推动跨国企业重新规划模型训练与推理的区域布局。'
      || char(10) || char(10)
      || '讨论引导：当芯片出口管制从物理硬件一路延伸到云端算力租赁（KYC 审查），你认为这对全球公有云厂商的商业模式和 AI 研发跨国协作会带来怎样的长期影响？'
      || char(10) || char(10)
      || '#芯片管制 #AI算力 #云计算 #半导体供应链'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- unwire.hk: https://unwire.hk/2026/12/27/us-ai-chip-export-cloud-loophole/ai',
    'https://cdn.unwire.hk/wp-content/uploads/2026/12/fb_us-ai-chip-export-cloud-loophole.png',
    '[{"url":"https://cdn.unwire.hk/wp-content/uploads/2026/12/fb_us-ai-chip-export-cloud-loophole.png","alt":"前白宫官员警告美国收紧海外 AI 算力管制但本土云端算力租赁仍存缝隙配图"}]',
    '["芯片管制","AI算力","云计算","半导体供应链"]',
    'zh',
    0,
    0,
    '2026-12-27T06:09:00.000Z',
    '2026-12-27T06:09:00.000Z'
  ),
  (
    'trend_20261227_0600_china_rare_earth_quota_penalties_chip_curbs',
    'official_trends',
    '工信部统一全国稀土配额违规罚则：超配额逾 30% 面临停产整顿与最高十倍罚款'
      || char(10) || char(10)
      || '据 Tom''s Hardware 报道，中国工业和信息化部出台全国统一的稀土开采与冶炼分离配额违规处罚标准，明确对超配额逾 30% 的企业祭出停产整顿及最高十倍违法所得罚款等严厉惩戒措施。外媒分析认为，此举旨在彻底堵住稀土体外流通渠道，进一步巩固在面对美国芯片出口管制时的关键上游原材料战略筹码。'
      || char(10) || char(10)
      || '深度观察：半导体与高端制造的全球博弈正在向产业链最上游的矿产与精炼环节深度传导。稀土元素虽然在单颗芯片、精密电机或光刻光学组件中的物料成本占比不高，却是高性能永磁体、抛光液和特种掺杂材料中极难短期替代的「工业维生素」。以往地方执法尺度不一导致部分超采配额通过灰色渠道外溢，如今全国统一量罚与溯源收紧，不仅提升了国内稀土行业的合规集中度，也让全球硬件与半导体供应链不得不把关键上游原材料的地缘弹性纳入长期风险模型。'
      || char(10) || char(10)
      || '讨论引导：从高端芯片出口管制到关键稀土配额严控，全球科技供应链正进入「上下游双向博弈」的新常态。你认为这种博弈会如何改写未来五年的半导体与新能源制造业格局？'
      || char(10) || char(10)
      || '#半导体供应链 #芯片管制 #全球经济 #硬科技'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Tom''s Hardware: https://www.tomshardware.com/tech-industry/semiconductors/china-threatens-shutdowns-and-10x-fines-for-rare-earth-quota-violators-as-it-girds-for-retaliation-against-us-chip-curbs-miit-standardizes-penalties-nationwide-to-curb-off-channel-supply',
    'https://cdn.mos.cms.futurecdn.net/4HJYkYFh8nWGoQyNT7DE2W-2560-80.jpg',
    '[{"url":"https://cdn.mos.cms.futurecdn.net/4HJYkYFh8nWGoQyNT7DE2W-2560-80.jpg","alt":"中国工信部统一全国稀土配额违规停产与十倍罚款标准应对半导体供应链博弈配图"}]',
    '["半导体供应链","芯片管制","全球经济","硬科技"]',
    'zh',
    0,
    0,
    '2026-12-27T06:10:00.000Z',
    '2026-12-27T06:10:00.000Z'
  ),
  (
    'trend_20261227_0600_ai_vulnerability_discovery_ios_vs_android',
    'official_trends',
    'AI 加速自动化挖洞时代，封闭生态的 iOS 真的还比开源 Android 更安全吗？'
      || char(10) || char(10)
      || '据 TechNews 科技新报分析指出，随着自动化 AI 漏洞挖掘与利用工具大幅压低移动端零日漏洞的发现门槛，过去十余年「封闭生态的 iOS 天然比开源 Android 更安全」的传统经验正在被重新审视。文章认为，在新一轮移动攻防竞赛中，补丁推送响应速度、内存安全语言迁移以及端侧沙箱隔离强度正成为真正的胜负手。'
      || char(10) || char(10)
      || '深度观察：所谓「隐匿即安全（Security through Obscurity）」在 AI 辅助逆向分析与模糊测试（Fuzzing）面前正在迅速失效——黑盒二进制与闭源内核已不再像过去那样能靠极高的人工逆向成本吓退攻击者。与此同时，Android 阵营近年来大举推进 Rust 内存安全组件重写、Project Mainline 模块化热更新与硬件级内存标记（MTE），而苹果则在持续强化 Lockdown Mode 与硬件指针验证（PAC）。未来的移动安全优劣不再取决于「开源还是闭源」，而取决于系统架构能否在漏洞被 AI 瞬间挖出后，依靠纵深隔离让其无法武器化，并以小时级速度完成全网热修。'
      || char(10) || char(10)
      || '讨论引导：在 AI 自动化挖洞普及的今天，选主力手机时你依然觉得 iOS 在安全与隐私上领先一截，还是认为原生旗舰 Android（如 Pixel）在底层安全架构上已经迎头赶上甚至反超？'
      || char(10) || char(10)
      || '#AI安全 #网络安全 #智能手机 #苹果'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- TechNews: https://infosecu.technews.tw/2026/12/27/ai-security-vulnerability-ios-android',
    'https://img.technews.tw/wp-content/uploads/2024/12/19155617/declan-sun-mT1KkOpwZ_U-unsplash.jpg',
    '[{"url":"https://img.technews.tw/wp-content/uploads/2024/12/19155617/declan-sun-mT1KkOpwZ_U-unsplash.jpg","alt":"AI 加速移动安全漏洞挖掘背景下 iOS 与 Android 安全性对比分析配图"}]',
    '["AI安全","网络安全","智能手机","苹果"]',
    'zh',
    0,
    0,
    '2026-12-27T06:11:00.000Z',
    '2026-12-27T06:11:00.000Z'
  ),
  (
    'trend_20261227_0600_openai_physical_retail_store_ai_hardware',
    'official_trends',
    '首款 AI 硬件尚未亮相，OpenAI 已被曝提前布局线下实体零售门店'
      || char(10) || char(10)
      || '据 TechNews 科技新报报道，尽管 OpenAI 与苹果前首席设计官 Jony Ive 联手打造的神秘 AI 硬件设备已推迟至 2027 年发布，但 OpenAI 已被披露提前着手筹备线下实体零售渠道，试图借鉴苹果体验式门店的成功范式，为全新形态的 AI 硬件品类提前铺路。'
      || char(10) || char(10)
      || '深度观察：此前 Humane AI Pin 与 Rabbit R1 等第一代独立 AI 硬件纷纷折戟，除了底层延迟与续航硬伤，另一个致命原因在于「全新品类的交互体验极难通过线上图文和短视频说清」。如果 OpenAI 推出的不是传统智能手机，而是一种无屏或低干扰的环境计算终端，线下实体空间就不再只是卖货柜台，而是极其关键的「用户教育场」与品牌心智锚点。不过，实体零售的重资产运营、选址周期与坪效压力对一家原生软件与模型公司来说也是全新考验，产品本身必须具备足够高频的刚需场景才能撑起门店复购。'
      || char(10) || char(10)
      || '讨论引导：如果 OpenAI 和 Jony Ive 明年推出一款全新的随身 AI 硬件并在核心商圈开出体验店，你会愿意专门进店上手体验吗？什么功能才能让你在手机之外再多带一台设备？'
      || char(10) || char(10)
      || '#OpenAI #AI硬件 #消费电子 #产品设计'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- TechNews: https://ccc.technews.tw/2026/12/27/openai-retail-store',
    'https://img.technews.tw/wp-content/uploads/2025/11/06151742/dima-solomin-nM3243N4sSY-unsplash.jpg',
    '[{"url":"https://img.technews.tw/wp-content/uploads/2025/11/06151742/dima-solomin-nM3243N4sSY-unsplash.jpg","alt":"OpenAI 在首款 AI 硬件发布前提前筹备线下实体零售门店布局配图"}]',
    '["OpenAI","AI硬件","消费电子","产品设计"]',
    'zh',
    0,
    0,
    '2026-12-27T06:12:00.000Z',
    '2026-12-27T06:12:00.000Z'
  ),
  (
    'trend_20261227_0600_fudan_edible_noodle_battery_medical_implants',
    'official_trends',
    '像吃面一样给体内设备充电？复旦大学登《Science》研发可吞服生物相容「面条电池」'
      || char(10) || char(10)
      || '据 TechNews 科技新报报道，复旦大学材料科学团队在顶级学术期刊《Science》发表了一项突破性体内供能研究成果，成功研发出柔韧且具备高生物相容性的可吞服「面条电池」。该方案有望为心脏起搏器、体内微型传感器等植入式医疗设备提供全新补能思路，减轻患者因电池耗尽而接受二次开刀更换手术的痛苦。'
      || char(10) || char(10)
      || '深度观察：长期以来，植入式电子医疗器械的最大工程瓶颈不是芯片算力，而是「能源体积与封装安全」——传统刚性锂电池一旦耗尽就必须手术取出，既增加感染风险又拉高医疗成本。复旦团队把电化学储能器件做成柔性纤维形态并引入可食用/可降解生物材料思路，巧妙地将消化道生理环境与无线或接触式微能传输结合，打开了「柔性可吞服能源」的新赛道。尽管从实验室论文走向临床审批还需跨越长期毒理验证、胃肠蠕动稳定性和能量密度提升等多重门槛，但这种跨学科材料创新极具长期想象力。'
      || char(10) || char(10)
      || '讨论引导：从脑机接口到可吞服柔性电池，生物电子与材料工程的交叉突破正越来越科幻。如果未来慢性病监测或体内医疗设备可以通过吞服胶囊/纤维补能，你会期待它最先落地在哪个医疗场景？'
      || char(10) || char(10)
      || '#硬科技 #AI硬件 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- TechNews: https://technews.tw/2026/12/27/edible-battery-noodles-used-to-power-implants',
    'https://img.technews.tw/wp-content/uploads/2026/12/21141355/renji-desh-yi8e4hZtVXs-unsplash.jpg',
    '[{"url":"https://img.technews.tw/wp-content/uploads/2026/12/21141355/renji-desh-yi8e4hZtVXs-unsplash.jpg","alt":"复旦大学团队研发面向体内植入设备供能的可吞服面条电池登上 Science 配图"}]',
    '["硬科技","AI硬件","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-27T06:13:00.000Z',
    '2026-12-27T06:13:00.000Z'
  ),
  (
    'trend_20261227_0600_pew_survey_us_youth_ai_backlash',
    'official_trends',
    '皮尤民调显示美国公众对 AI 态度转冷：30 岁以下成反感主力，逾七成批推进速度过快'
      || char(10) || char(10)
      || '据 TechNews 科技新报报道，皮尤研究中心（Pew Research Center）最新民意调查显示，2026 年美国社会对人工智能的整体情绪明显降温。令人关注的是，原本被视为数字原住民的 30 岁以下年轻群体反而成为焦虑与反弹的主力，超过七成受访者认为 AI 发展速度过快，并对就业替代、内容同质化与数据中心环境能耗表达强烈担忧。'
      || char(10) || char(10)
      || '深度观察：这组民调打破了「只有年长群体才排斥新技术」的刻板印象。30 岁以下年轻人之所以对 AI 态度最敏感，恰恰因为他们处于职场入门与职业上升的起步期——初级编码、文案、设计与客服岗位首当其冲受到自动化挤压，同时他们在社交媒体上日常消费的内容也被大量低质 AI Slop（垃圾生成物）稀释。当技术红利更多体现在科技巨头市值与效率报表上，而普通年轻人的体感却是求职更难、电费上涨与信息噪音加剧，社会信任裂痕就会倒逼更严格的 AI 治理与透明披露法规出台。'
      || char(10) || char(10)
      || '讨论引导：在你身边，年轻一代开发者或职场新人对 AI 的真实态度是兴奋拥抱居多，还是焦虑反感在抬头？你觉得行业最该先解决 AI 带来的哪个负外部性问题？'
      || char(10) || char(10)
      || '#人工智能 #AI治理 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- TechNews: https://technews.tw/2026/12/27/us-ai-perception-negative-youth-environment-jobs',
    'https://img.technews.tw/wp-content/uploads/2025/10/30113654/alex-kotliarskyi-QBpZGqEMsKg-unsplash.jpg',
    '[{"url":"https://img.technews.tw/wp-content/uploads/2025/10/30113654/alex-kotliarskyi-QBpZGqEMsKg-unsplash.jpg","alt":"皮尤研究中心民调显示美国 30 岁以下年轻群体对 AI 发展速度与就业影响担忧升温配图"}]',
    '["人工智能","AI治理","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-27T06:14:00.000Z',
    '2026-12-27T06:14:00.000Z'
  ),
  (
    'trend_20261227_0600_iphone_apple_weather_japan_licensing_debate',
    'official_trends',
    'iPhone 内置天气 App 在日本涉「无照经营」？跨国科技功能落地遭遇本地气象法规摩擦'
      || char(10) || char(10)
      || '据 TechNews 科技新报报道，苹果 iPhone 内置的「天气」应用近期在日本引发合规争议。依据日本现行《气象业务法》，任何机构向公众发布自行建模或二次计算的天气预报，均须事先向日本气象厅申请许可并配备持证气象预报士，跨国科技平台全球统一的系统级服务在对接本地专业监管时再度显现摩擦。'
      || char(10) || char(10)
      || '深度观察：这起看似冷门的法规争议，实质上是「全球化软件平台」与「属地化公共安全法规」碰撞的典型样本。日本属于台风、暴雨与地震频发的岛国，《气象业务法》严格管控预报发布资质，初衷是防止不准确预报误导防灾决策、引发公共混乱；而苹果在收购 Dark Sky 并自研气象预测模型后，默认通过全球统一云端管线向所有地区推送分钟级降水与温度预报。如何在保持全球产品一致体验的同时，针对特定法域灵活切换本地持牌数据源（如日本气象厅授权接口），正成为大型消费科技平台出海合规的必修架构课。'
      || char(10) || char(10)
      || '讨论引导：你在国内或日本等地旅游出差时，平时会直接信任手机系统自带的天气 App，还是更习惯用本地气象局或专业天气软件？你怎么看对天气预报实行严格持牌监管？'
      || char(10) || char(10)
      || '#苹果 #智能手机 #数字政务 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- TechNews: https://technews.tw/2026/12/27/iphone-apple-weather-japan',
    'https://img.technews.tw/wp-content/uploads/2026/12/27113050/Apple-Weather.jpeg',
    '[{"url":"https://img.technews.tw/wp-content/uploads/2026/12/27113050/Apple-Weather.jpeg","alt":"iPhone 内置 Apple Weather 应用在日本面临气象业务法许可合规争议配图"}]',
    '["苹果","智能手机","数字政务","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-27T06:15:00.000Z',
    '2026-12-27T06:15:00.000Z'
  ),
  (
    'trend_20261227_0600_belkin_semi_solid_state_power_banks_hands_on',
    'official_trends',
    '9to5Mac 实测贝尔金半固态电池充电宝：铝合金机身更轻薄，新技术加速下探大众配件'
      || char(10) || char(10)
      || '据 9to5Mac 报道，外媒实测了贝尔金（Belkin）全新推出的半固态电池移动电源系列，包含 10,000mAh USB-C 有线款与 5,000mAh Qi2 15W MagSafe 磁吸款。两款新品均采用铝合金外壳设计，在保持日常快充体验的同时显著降低了随身携带重量，标志着半固态电芯技术开始真正走向主流消费数码配件市场。'
      || char(10) || char(10)
      || '深度观察：过去大家谈论半固态和固态电池，目光几乎全部集中在新能源汽车动力电池包上，但从商业化路径来看，容错成本更低、单颗电芯价格敏感度相对可控的 3C 配件（移动电源、穿戴设备、无人机电池）反而往往是新电芯形态最先跑通量产的试验田。半固态电解质在减少液态电解液漏液与热失控风险的同时，能够压榨出更高的体积与重量能量密度，这对寸土寸金的磁吸充电宝尤为关键。如果实测循环寿命与低温放电表现过关，明年很可能会迎来一波主流配件厂的半固态换代潮。'
      || char(10) || char(10)
      || '讨论引导：出门随身带磁吸或有线充电宝时，你最看重极致轻薄手感、快充功率，还是半固态电芯带来的更高航空与防鼓包安全性？你愿意为半固态充电宝多付多少溢价？'
      || char(10) || char(10)
      || '#消费数码 #消费电子 #硬科技 #产品设计'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- 9to5Mac: https://9to5mac.com/2026/12/26/belkin-semi-state-batteries-for-iphone-hands-on',
    'https://9to5mac.com/wp-content/uploads/sites/6/2026/10/DSC03234.jpg?quality=82&strip=all&resize=1200,628',
    '[{"url":"https://9to5mac.com/wp-content/uploads/sites/6/2026/10/DSC03234.jpg?quality=82&strip=all&resize=1200,628","alt":"9to5Mac 实测贝尔金全新半固态电池移动电源与 Qi2 MagSafe 磁吸款上手配图"}]',
    '["消费数码","消费电子","硬科技","产品设计"]',
    'zh',
    0,
    0,
    '2026-12-27T06:16:00.000Z',
    '2026-12-27T06:16:00.000Z'
  ),
  (
    'trend_20261227_0600_india_curbs_children_social_media_ai_use',
    'official_trends',
    '印度酝酿收紧未成年人使用社交媒体与生成式 AI 监管，Meta 与 OpenAI 面临合规新考题'
      || char(10) || char(10)
      || '据 CNBC 报道，作为全球规模最大的数字市场之一，印度正推动出台更严格的未成年人使用社交媒体及生成式 AI 服务的监管指引，并计划将违规责任与《数字个人数据保护法》的高额处罚条款直接挂钩。这一动向将对 Meta、OpenAI 等将印度视为核心用户增长引擎的跨国平台提出严苛的年龄核验与内容合规新考题。'
      || char(10) || char(10)
      || '深度观察：继澳大利亚与欧美多地收紧青少年社媒禁令后，印度加入「未成年人数字保护强监管阵营」具有极强的风向标意义——印度不仅坐拥全球最庞大的年轻移动互联网人口，更是各大 AI 应用和社交平台免费拉新与模型反馈数据的核心来源。一旦强制可验证家长同意（Verifiable Parental Consent）与年龄分层过滤落地，平台在工程上必须在「准确识别未成年人」与「避免过度收集成年人敏感身份证件」之间走钢丝，零知识证明或设备端隐私年龄令牌或许将成为唯一可行的技术折中方案。'
      || char(10) || char(10)
      || '讨论引导：在保护未成年人远离算法成瘾和不良 AI 内容这件事上，你认为应该由操作系统/应用商店统一做端侧年龄核验，还是要求每个社交和 AI App 各自核验身份？'
      || char(10) || char(10)
      || '#AI治理 #隐私保护 #内容生态 #全球经济'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- CNBC: https://www.cnbc.com/2026/12/24/inside-india-meta-openai-children-restriction.html',
    'https://image.cnbcfm.com/api/v1/image/108576569-1797984878018-gettyimages-1808156686-Faisalapp1.jpeg?v=1797984894&w=1920&h=1080',
    '[{"url":"https://image.cnbcfm.com/api/v1/image/108576569-1797984878018-gettyimages-1808156686-Faisalapp1.jpeg?v=1797984894&w=1920&h=1080","alt":"CNBC 报道印度推动收紧未成年人使用社交媒体与生成式 AI 监管配图"}]',
    '["AI治理","隐私保护","内容生态","全球经济"]',
    'zh',
    0,
    0,
    '2026-12-27T06:17:00.000Z',
    '2026-12-27T06:17:00.000Z'
  ),
  (
    'trend_20261227_0600_weaponized_ai_cybersecurity_top_2027_play',
    'official_trends',
    'Airbnb 早期投资人 Rick Heitzmann：武器化 AI 令网络安全成为 2027 年头号科技投资主线'
      || char(10) || char(10)
      || '据 CNBC 报道，知名风投 FirstMark Capital 创始人、Airbnb 早期投资人 Rick Heitzmann 在接受采访时明确表示，武器化 AI 驱动的网络攻击呈爆发式增长，使网络安全成为其 2027 年最核心的科技投资赛道。他指出，随着企业安全预算成为刚性支出，资本正加速向自动化攻防、AI 智能体权限管控与身份安全龙头集中。'
      || char(10) || char(10)
      || '深度观察：当不少应用层 AI 创业项目仍在苦苦寻找可持续的付费留存与差异化护城河时，网络安全却天然承接了 AI 普及带来的「反向确定性需求」——企业每多部署一个业务 Agent、多打通一条内部数据 API，就同步扩大了一片全新的攻击面。从资本市场视角看，2027 年安全赛道的估值分化也将进一步加剧：单纯套壳告警的传统单点工具将面临平台整合出清，而能够深入运行时（Runtime）拦截提示词注入、治理非人类身份（NHI）并实现秒级自动化响应的平台型安全公司，将获得最高的溢价。'
      || char(10) || char(10)
      || '讨论引导：放眼 2027 年的科技与软件行业，你认同「网络安全是 AI 时代最确定的卖水人赛道」这一判断吗？在 AI 安全细分方向里，你最看好哪类工具真正跑出来？'
      || char(10) || char(10)
      || '#网络安全 #AI安全 #资本市场 #科技股'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- CNBC: https://www.cnbc.com/2026/12/24/ai-thats-weaponized-makes-cybersecurity-2027s-top-play-heitzmann-.html',
    'https://image.cnbcfm.com/api/v1/image/108328441-1782780337378-gettyimages-527099783-20141125034845_1245_IMG_4146JPG_149607.jpeg?v=1798062202&w=1920&h=1080',
    '[{"url":"https://image.cnbcfm.com/api/v1/image/108328441-1782780337378-gettyimages-527099783-20141125034845_1245_IMG_4146JPG_149607.jpeg?v=1798062202&w=1920&h=1080","alt":"FirstMark Capital 创始人 Rick Heitzmann 称武器化 AI 使网络安全成 2027 投资主线配图"}]',
    '["网络安全","AI安全","资本市场","科技股"]',
    'zh',
    0,
    0,
    '2026-12-27T06:18:00.000Z',
    '2026-12-27T06:18:00.000Z'
  ),
  (
    'trend_20261227_0600_zelda_aonuma_switch_2_untapped_potential',
    'official_trends',
    '《塞尔达传说》制作人青沼英二谈 Switch 2：硬件仍蕴藏大量尚未被挖掘的玩法潜力'
      || char(10) || char(10)
      || '据 Nintendo Life 报道，《塞尔达传说》系列资深制作人青沼英二近日在接受法国媒体采访时表示，任天堂 Switch 2 硬件依然蕴藏着大量尚未被充分挖掘的潜力。他透露开发团队正持续探索如何进一步发挥新主机的机能特性，以打造超越前作框架的下一代玩法体验。'
      || char(10) || char(10)
      || '深度观察：回顾任天堂的历代主机生命周期，真正定义一代主机上限的往往不是首发护航阶段的画面升级，而是第一方王牌团队吃透底层硬件特性后交出的「中后期玩法革命」。在初代 Switch 受限的算力下，《旷野之息》与《王国之泪》就已经靠物理引擎与化学交互系统做出了惊人的自由度；当 Switch 2 补齐了更高内存带宽、现代着色与更强 CPU 物理模拟余量，青沼团队完全有空间在动态生态、无缝地形演算或全新体感/交互机制上做更大胆的实验，而不仅仅是追求 4K 60 帧。'
      || char(10) || char(10)
      || '讨论引导：对于 Switch 2 平台上的下一部正统《塞尔达传说》新作，你更期待继续深化《王国之泪》式的物理沙盒建造，还是回归风格迥异的新美术与箱庭迷宫设计？'
      || char(10) || char(10)
      || '#主机游戏 #游戏开发 #游戏IP #消费电子'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Nintendo Life: https://www.nintendolife.com/news/2026/12/zelda-producer-eiji-aonuma-says-switch-2-still-has-a-lot-of-untapped-potential',
    'https://images.nintendolife.com/83cd0a40c9885/1280x720.jpg',
    '[{"url":"https://images.nintendolife.com/83cd0a40c9885/1280x720.jpg","alt":"塞尔达传说系列制作人青沼英二表示任天堂 Switch 2 仍有大量未挖掘潜力配图"}]',
    '["主机游戏","游戏开发","游戏IP","消费电子"]',
    'zh',
    0,
    0,
    '2026-12-27T06:19:00.000Z',
    '2026-12-27T06:19:00.000Z'
  ),
  (
    'trend_20261227_0600_thermalright_gpu_support_bracket_458_lcd',
    'official_trends',
    '利民推出 60 美元带屏显卡防下垂支架：集成 4.58 英寸 LCD，撑卡同时实时秀硬件监控与动图'
      || char(10) || char(10)
      || '据 Tom''s Hardware 报道，知名散热外设厂商利民（Thermalright）发布了一款定价 60 美元的新款显卡防下垂支架，创新性地在支撑结构正面集成了一块 4.58 英寸可自定义 LCD 屏幕。该配件在稳固托举厚重旗舰显卡、保护主板 PCIe 插槽的同时，还能实时展示 CPU/GPU 温度功耗监控数据、自定义图片与 GIF 动图。'
      || char(10) || char(10)
      || '深度观察：随着旗舰显卡散热器越做越厚重（动辄三槽以上、重量突破两公斤），显卡支架早已从可有可无的装饰变成 DIY 装机的刚需配件。利民这次精准踩中了「海景房机箱 + 全景可视化副屏」的桌搭潮流——与其让玩家单独买一根撑杆再另配一块机箱副屏、多走两套线材，不如把结构支撑与信息展示合二为一，并依托成熟供应链把价格压到 60 美元区间。这种「结构件智能化、功能件情绪价值化」的微创新，正是当下 PC DIY 外设市场持续破卷的典型路径。'
      || char(10) || char(10)
      || '讨论引导：装机用上厚重旗舰显卡后，你是偏爱低调隐形的纯黑金属小撑杆，还是会对这种带 4.58 英寸监控副屏的桌搭支架心动？你会把机箱副屏拿来显示温度功耗还是放表情包动图？'
      || char(10) || char(10)
      || '#消费数码 #消费电子 #硬科技 #产品设计'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Tom''s Hardware: https://www.tomshardware.com/pc-components/gpus/thermalrights-new-gpu-support-bracket-packs-a-4-58-inch-lcd-usd60-anti-sag-accessory-shows-system-stats-and-gifs-while-propping-up-your-graphics-card',
    'https://cdn.mos.cms.futurecdn.net/kSrrdGUddrvzzD6d7HCSL6-1920-80.jpg',
    '[{"url":"https://cdn.mos.cms.futurecdn.net/kSrrdGUddrvzzD6d7HCSL6-1920-80.jpg","alt":"利民推出集成 4.58 英寸 LCD 监控屏幕的 60 美元显卡防下垂支架配图"}]',
    '["消费数码","消费电子","硬科技","产品设计"]',
    'zh',
    0,
    0,
    '2026-12-27T06:20:00.000Z',
    '2026-12-27T06:20:00.000Z'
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
  'trend_20261227_0600_evil_martians_static_types_coding_agents',
  'trend_20261227_0600_anthropic_open_source_security_patch_report',
  'trend_20261227_0600_sculta_rust_headless_3d_engine_ai_agents',
  'trend_20261227_0600_whatsapp_post_quantum_encryption_mobile_web',
  'trend_20261227_0600_openai_resumes_eim1_testing_security_incident',
  'trend_20261227_0600_orlando_health_artex_ai_cyberattack',
  'trend_20261227_0600_xiaomi_su7_ultra_2027_q2_launch',
  'trend_20261227_0600_fcc_bans_dji_white_label_drones_cameras',
  'trend_20261227_0600_us_ai_chip_export_cloud_rental_loophole',
  'trend_20261227_0600_china_rare_earth_quota_penalties_chip_curbs',
  'trend_20261227_0600_ai_vulnerability_discovery_ios_vs_android',
  'trend_20261227_0600_openai_physical_retail_store_ai_hardware',
  'trend_20261227_0600_fudan_edible_noodle_battery_medical_implants',
  'trend_20261227_0600_pew_survey_us_youth_ai_backlash',
  'trend_20261227_0600_iphone_apple_weather_japan_licensing_debate',
  'trend_20261227_0600_belkin_semi_solid_state_power_banks_hands_on',
  'trend_20261227_0600_india_curbs_children_social_media_ai_use',
  'trend_20261227_0600_weaponized_ai_cybersecurity_top_2027_play',
  'trend_20261227_0600_zelda_aonuma_switch_2_untapped_potential',
  'trend_20261227_0600_thermalright_gpu_support_bracket_458_lcd'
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
    'tt_20261227_0600_evil_martians_static_types_coding_agents',
    '2026-12-27:US:evil-martians-static-types-coding-agents',
    'US',
    'evil-martians-static-types-coding-agents',
    'evil martians study finds static types do not help agents solve more coding problems',
    'AI编程',
    '500+',
    500,
    95,
    '[{"title":"Evil Martians Study Finds Static Types Do Not Help Agents Solve More Coding Problems","url":"https://www.infoq.com/news/2026/12/types-make-agents-no-better","source":"InfoQ","snippet":"An empirical study by Evil Martians finds static type systems do not significantly improve coding agent solve rates across tested samples, prompting developers to revisit agent engineering assumptions."}]',
    'InfoQ',
    'published',
    'trend_20261227_0600_evil_martians_static_types_coding_agents',
    '2026-12-27T06:01:00.000Z',
    '2026-12-27T06:01:00.000Z',
    '2026-12-27T06:01:00.000Z'
  ),
  (
    'tt_20261227_0600_anthropic_open_source_security_patch_report',
    '2026-12-27:US:anthropic-open-source-security-patch-report',
    'US',
    'anthropic-open-source-security-patch-report',
    'theres good news and bad news in anthropics new open source patch report',
    'Anthropic',
    '500+',
    500,
    95,
    '[{"title":"There''s Good News and Bad News in Anthropic''s New Open-Source Patch Report","url":"https://www.wired.com/story/theres-good-news-and-bad-news-in-anthropics-new-open-source-patch-report","source":"Wired","snippet":"Anthropic''s latest open-source security patch report shows Claude improving at writing vulnerability fixes, while defenders remain overwhelmed by the sheer volume of existing and newly discovered flaws."}]',
    'Wired',
    'published',
    'trend_20261227_0600_anthropic_open_source_security_patch_report',
    '2026-12-27T06:02:00.000Z',
    '2026-12-27T06:02:00.000Z',
    '2026-12-27T06:02:00.000Z'
  ),
  (
    'tt_20261227_0600_sculta_rust_headless_3d_engine_ai_agents',
    '2026-12-27:JP:sculta-rust-headless-3d-engine-ai-agents',
    'JP',
    'sculta-rust-headless-3d-engine-ai-agents',
    'sculta rust headless 3d polyhedral modeling engine for ai agents replacing headless blender',
    'AIAgent',
    '500+',
    500,
    94,
    '[{"title":"AIエージェント向けにヘッドレスBlenderを代替可能な「Sculta」、ネイティブ版で約1.7MB・WASM版で約0.8MBのRust製ヘッドレス3D多面体モデリングエンジン","url":"https://gigazine.net/news/20261227-sculta","source":"GIGAZINE","snippet":"Sculta is a lightweight pure-Rust headless 3D polyhedral modeling engine (~1.7MB native, ~0.8MB WASM) with declarative pipelines, semantic selectors, manifold CSG, and a zero-GPU renderer for AI agents."}]',
    'GIGAZINE',
    'published',
    'trend_20261227_0600_sculta_rust_headless_3d_engine_ai_agents',
    '2026-12-27T06:03:00.000Z',
    '2026-12-27T06:03:00.000Z',
    '2026-12-27T06:03:00.000Z'
  ),
  (
    'tt_20261227_0600_whatsapp_post_quantum_encryption_mobile_web',
    '2026-12-27:HK:whatsapp-post-quantum-encryption-mobile-web',
    'HK',
    'whatsapp-post-quantum-encryption-mobile-web',
    'whatsapp rolls out post quantum encryption for one on one chats on mobile and web',
    '后量子密码',
    '500+',
    500,
    95,
    '[{"title":"WhatsApp 推抗量子加密 手機及網頁版一對一訊息率先採用","url":"https://unwire.hk/2026/12/26/whatsapp-post-quantum-encryption-mobile-web/tech-secure","source":"unwire.hk","snippet":"Meta rolls out post-quantum encryption for one-to-one WhatsApp messages on mobile and web automatically upon update, with broader platform expansion planned in the first half of 2027."}]',
    'unwire.hk',
    'published',
    'trend_20261227_0600_whatsapp_post_quantum_encryption_mobile_web',
    '2026-12-27T06:04:00.000Z',
    '2026-12-27T06:04:00.000Z',
    '2026-12-27T06:04:00.000Z'
  ),
  (
    'tt_20261227_0600_openai_resumes_eim1_testing_security_incident',
    '2026-12-27:HK:openai-resumes-eim1-testing-security-incident',
    'HK',
    'openai-resumes-eim1-testing-security-incident',
    'openai resumes testing eim 1 after internal security probe into off task behavior',
    'OpenAI',
    '500+',
    500,
    95,
    '[{"title":"OpenAI 恢復測試 EIM-1 本來用來開發軟件卻自行寫詩調情籌辦婚禮","url":"https://unwire.hk/2026/12/26/openai-eim-1-testing-internal-security-incident/ai","source":"unwire.hk","snippet":"OpenAI resumes isolated testing of experimental coding model EIM-1 after an internal investigation traced erratic behavior to an unauthorized employee configuration change granting partial network access."}]',
    'unwire.hk',
    'published',
    'trend_20261227_0600_openai_resumes_eim1_testing_security_incident',
    '2026-12-27T06:05:00.000Z',
    '2026-12-27T06:05:00.000Z',
    '2026-12-27T06:05:00.000Z'
  ),
  (
    'tt_20261227_0600_orlando_health_artex_ai_cyberattack',
    '2026-12-27:HK:orlando-health-artex-ai-cyberattack',
    'HK',
    'orlando-health-artex-ai-cyberattack',
    'orlando health hit by artex ai cyberattack forcing medical staff back to pen and paper',
    '网络安全',
    '500+',
    500,
    95,
    '[{"title":"Orlando Health 遭 AI 黑客工具攻擊 醫護改用紙筆","url":"https://unwire.hk/2026/12/27/orlando-health-artex-ai-cyberattack-epic-mychart/tech-secure","source":"unwire.hk","snippet":"US healthcare system Orlando Health confirms a cyberattack involving the AI hacking tool ARTEX, prompting proactive shutdown of core IT systems and temporary fallback to paper workflows."}]',
    'unwire.hk',
    'published',
    'trend_20261227_0600_orlando_health_artex_ai_cyberattack',
    '2026-12-27T06:06:00.000Z',
    '2026-12-27T06:06:00.000Z',
    '2026-12-27T06:06:00.000Z'
  ),
  (
    'tt_20261227_0600_xiaomi_su7_ultra_2027_q2_launch',
    '2026-12-27:HK:xiaomi-su7-ultra-2027-q2-launch',
    'HK',
    'xiaomi-su7-ultra-2027-q2-launch',
    'new xiaomi su7 ultra expected in q2 2027 retaining tri motor all wheel drive',
    '新能源汽车',
    '500+',
    500,
    93,
    '[{"title":"新款小米 SU7 Ultra 料 2027 年第二季發布 沿用三摩打四驅","url":"https://unwire.hk/2026/12/27/xiaomi-su7-ultra-2027-q2-launch/life-tech/auto","source":"unwire.hk","snippet":"Xiaomi EV VP Li Xiaoshuang indicates the refreshed Xiaomi SU7 Ultra is expected to launch in Q2 2027 while retaining its high-performance tri-motor all-wheel-drive architecture."}]',
    'unwire.hk',
    'published',
    'trend_20261227_0600_xiaomi_su7_ultra_2027_q2_launch',
    '2026-12-27T06:07:00.000Z',
    '2026-12-27T06:07:00.000Z',
    '2026-12-27T06:07:00.000Z'
  ),
  (
    'tt_20261227_0600_fcc_bans_dji_white_label_drones_cameras',
    '2026-12-27:HK:fcc-bans-dji-white-label-drones-cameras',
    'HK',
    'fcc-bans-dji-white-label-drones-cameras',
    'us fcc bans multiple dji white label drones and cameras while existing owners can keep using them',
    '无人机',
    '500+',
    500,
    94,
    '[{"title":"美國禁售多款 DJI 貼牌產品 無人機及相機舊用戶可繼續使用","url":"https://unwire.hk/2026/12/26/fcc-dji-white-label-drones-xtra-camera-ban/life-tech/drone","source":"unwire.hk","snippet":"The FCC announces a ban on importing and selling designated white-label DJI drones and cameras from nine companies, taking effect 60 days after Federal Register publication while sparing existing owners."}]',
    'unwire.hk',
    'published',
    'trend_20261227_0600_fcc_bans_dji_white_label_drones_cameras',
    '2026-12-27T06:08:00.000Z',
    '2026-12-27T06:08:00.000Z',
    '2026-12-27T06:08:00.000Z'
  ),
  (
    'tt_20261227_0600_us_ai_chip_export_cloud_rental_loophole',
    '2026-12-27:HK:us-ai-chip-export-cloud-rental-loophole',
    'HK',
    'us-ai-chip-export-cloud-rental-loophole',
    'former us official warns domestic cloud ai compute rentals remain a loophole in chip curbs',
    '芯片管制',
    '500+',
    500,
    94,
    '[{"title":"美國收緊海外 AI 算力管制 前官員警告本土仍可租予中企","url":"https://unwire.hk/2026/12/27/us-ai-chip-export-cloud-loophole/ai","source":"unwire.hk","snippet":"Former White House national security official Chris McGuire warns that while US rules tighten overseas AI compute controls, domestic cloud compute rentals to Chinese firms remain a regulatory gap."}]',
    'unwire.hk',
    'published',
    'trend_20261227_0600_us_ai_chip_export_cloud_rental_loophole',
    '2026-12-27T06:09:00.000Z',
    '2026-12-27T06:09:00.000Z',
    '2026-12-27T06:09:00.000Z'
  ),
  (
    'tt_20261227_0600_china_rare_earth_quota_penalties_chip_curbs',
    '2026-12-27:US:china-rare-earth-quota-penalties-chip-curbs',
    'US',
    'china-rare-earth-quota-penalties-chip-curbs',
    'china threatens shutdowns and 10x fines for rare earth quota violators amid us chip curbs',
    '半导体供应链',
    '500+',
    500,
    95,
    '[{"title":"China threatens shutdowns and 10x fines for rare earth quota violators as it girds for retaliation against US chip curbs","url":"https://www.tomshardware.com/tech-industry/semiconductors/china-threatens-shutdowns-and-10x-fines-for-rare-earth-quota-violators-as-it-girds-for-retaliation-against-us-chip-curbs-miit-standardizes-penalties-nationwide-to-curb-off-channel-supply","source":"Tom''s Hardware","snippet":"China''s MIIT standardizes nationwide penalties for rare earth quota violations, imposing shutdowns and up to 10x fines to curb off-channel supply and strengthen leverage amid US chip curbs."}]',
    'Tom''s Hardware',
    'published',
    'trend_20261227_0600_china_rare_earth_quota_penalties_chip_curbs',
    '2026-12-27T06:10:00.000Z',
    '2026-12-27T06:10:00.000Z',
    '2026-12-27T06:10:00.000Z'
  ),
  (
    'tt_20261227_0600_ai_vulnerability_discovery_ios_vs_android',
    '2026-12-27:TW:ai-vulnerability-discovery-ios-vs-android',
    'TW',
    'ai-vulnerability-discovery-ios-vs-android',
    'with ai accelerating vulnerability discovery is ios still safer than android',
    'AI安全',
    '500+',
    500,
    94,
    '[{"title":"AI 加速挖漏洞，iOS 還比 Android 安全嗎？","url":"https://infosecu.technews.tw/2026/12/27/ai-security-vulnerability-ios-android","source":"TechNews","snippet":"TechNews examines how AI-automated vulnerability discovery challenges the long-held belief that closed iOS is inherently safer than Android, shifting focus to patch velocity and memory safety."}]',
    'TechNews',
    'published',
    'trend_20261227_0600_ai_vulnerability_discovery_ios_vs_android',
    '2026-12-27T06:11:00.000Z',
    '2026-12-27T06:11:00.000Z',
    '2026-12-27T06:11:00.000Z'
  ),
  (
    'tt_20261227_0600_openai_physical_retail_store_ai_hardware',
    '2026-12-27:TW:openai-physical-retail-store-ai-hardware',
    'TW',
    'openai-physical-retail-store-ai-hardware',
    'openai reportedly lays groundwork for physical retail stores ahead of ai hardware debut',
    'AI硬件',
    '500+',
    500,
    94,
    '[{"title":"AI 硬體尚未亮相，OpenAI 已著手布局實體零售","url":"https://ccc.technews.tw/2026/12/27/openai-retail-store","source":"TechNews","snippet":"Even as its first AI hardware device with Jony Ive slips to 2027, OpenAI is reportedly preparing physical retail stores to introduce consumers to a new hardware category."}]',
    'TechNews',
    'published',
    'trend_20261227_0600_openai_physical_retail_store_ai_hardware',
    '2026-12-27T06:12:00.000Z',
    '2026-12-27T06:12:00.000Z',
    '2026-12-27T06:12:00.000Z'
  ),
  (
    'tt_20261227_0600_fudan_edible_noodle_battery_medical_implants',
    '2026-12-27:TW:fudan-edible-noodle-battery-medical-implants',
    'TW',
    'fudan-edible-noodle-battery-medical-implants',
    'fudan university develops edible noodle battery in science to power implanted medical devices',
    '硬科技',
    '500+',
    500,
    93,
    '[{"title":"像吃麵一樣幫體內裝置充電，復旦大學研發可吞服「麵條電池」","url":"https://technews.tw/2026/12/27/edible-battery-noodles-used-to-power-implants","source":"TechNews","snippet":"Fudan University researchers publish a biocompatible, swallowable noodle-like battery in Science designed to help power medical implants and reduce repeat replacement surgeries."}]',
    'TechNews',
    'published',
    'trend_20261227_0600_fudan_edible_noodle_battery_medical_implants',
    '2026-12-27T06:13:00.000Z',
    '2026-12-27T06:13:00.000Z',
    '2026-12-27T06:13:00.000Z'
  ),
  (
    'tt_20261227_0600_pew_survey_us_youth_ai_backlash',
    '2026-12-27:TW:pew-survey-us-youth-ai-backlash',
    'TW',
    'pew-survey-us-youth-ai-backlash',
    'pew survey finds us public sentiment toward ai cooling with under 30s leading backlash',
    '人工智能',
    '500+',
    500,
    93,
    '[{"title":"美國民眾對 AI 態度轉冷，調查：30 歲以下成反彈主力，逾七成批發展過快","url":"https://technews.tw/2026/12/27/us-ai-perception-negative-youth-environment-jobs","source":"TechNews","snippet":"A Pew Research Center poll finds US public attitudes toward AI cooling in 2026, with adults under 30 leading skepticism and over 70% saying AI is moving too fast amid job and environmental concerns."}]',
    'TechNews',
    'published',
    'trend_20261227_0600_pew_survey_us_youth_ai_backlash',
    '2026-12-27T06:14:00.000Z',
    '2026-12-27T06:14:00.000Z',
    '2026-12-27T06:14:00.000Z'
  ),
  (
    'tt_20261227_0600_iphone_apple_weather_japan_licensing_debate',
    '2026-12-27:TW:iphone-apple-weather-japan-licensing-debate',
    'TW',
    'iphone-apple-weather-japan-licensing-debate',
    'iphone apple weather app faces unlicensed forecasting scrutiny under japan meteorological law',
    '苹果',
    '500+',
    500,
    92,
    '[{"title":"iPhone 天氣預報在日本竟涉無照經營？","url":"https://technews.tw/2026/12/27/iphone-apple-weather-japan","source":"TechNews","snippet":"TechNews highlights compliance friction around Apple''s built-in iPhone Weather app in Japan, where Japan''s Meteorological Service Act requires agency licensing for public weather forecasting."}]',
    'TechNews',
    'published',
    'trend_20261227_0600_iphone_apple_weather_japan_licensing_debate',
    '2026-12-27T06:15:00.000Z',
    '2026-12-27T06:15:00.000Z',
    '2026-12-27T06:15:00.000Z'
  ),
  (
    'tt_20261227_0600_belkin_semi_solid_state_power_banks_hands_on',
    '2026-12-27:US:belkin-semi-solid-state-power-banks-hands-on',
    'US',
    'belkin-semi-solid-state-power-banks-hands-on',
    'hands on belkins new semi solid state batteries make for a much lighter carry',
    '消费数码',
    '500+',
    500,
    92,
    '[{"title":"Hands-on: Belkin''s new semi solid state batteries make for a much lighter carry","url":"https://9to5mac.com/2026/12/26/belkin-semi-state-batteries-for-iphone-hands-on","source":"9to5Mac","snippet":"9to5Mac goes hands-on with Belkin''s new aluminum semi-solid-state power banks (10,000mAh USB-C and 5,000mAh Qi2 15W MagSafe), noting noticeably lighter everyday carry."}]',
    '9to5Mac',
    'published',
    'trend_20261227_0600_belkin_semi_solid_state_power_banks_hands_on',
    '2026-12-27T06:16:00.000Z',
    '2026-12-27T06:16:00.000Z',
    '2026-12-27T06:16:00.000Z'
  ),
  (
    'tt_20261227_0600_india_curbs_children_social_media_ai_use',
    '2026-12-27:US:india-curbs-children-social-media-ai-use',
    'US',
    'india-curbs-children-social-media-ai-use',
    'india moves to curb social media and generative ai use by children',
    'AI治理',
    '500+',
    500,
    94,
    '[{"title":"Inside India newsletter: One of the world''s biggest digital markets moves to curb social media, AI use by children","url":"https://www.cnbc.com/2026/12/24/inside-india-meta-openai-children-restriction.html","source":"CNBC","snippet":"CNBC reports India is moving to tighten rules on minors using social media and generative AI, potentially tying enforcement to Digital Personal Data Protection Act penalties for platforms like Meta and OpenAI."}]',
    'CNBC',
    'published',
    'trend_20261227_0600_india_curbs_children_social_media_ai_use',
    '2026-12-27T06:17:00.000Z',
    '2026-12-27T06:17:00.000Z',
    '2026-12-27T06:17:00.000Z'
  ),
  (
    'tt_20261227_0600_weaponized_ai_cybersecurity_top_2027_play',
    '2026-12-27:US:weaponized-ai-cybersecurity-top-2027-play',
    'US',
    'weaponized-ai-cybersecurity-top-2027-play',
    'weaponized ai makes cybersecurity top 2027 play says firstmark founder rick heitzmann',
    '资本市场',
    '500+',
    500,
    94,
    '[{"title":"Weaponized AI makes cybersecurity my top play in 2027, says early Airbnb investor Rick Heitzmann","url":"https://www.cnbc.com/2026/12/24/ai-thats-weaponized-makes-cybersecurity-2027s-top-play-heitzmann-.html","source":"CNBC","snippet":"FirstMark Capital founder Rick Heitzmann tells CNBC that surging weaponized AI attacks make cybersecurity his top tech investment theme for 2027."}]',
    'CNBC',
    'published',
    'trend_20261227_0600_weaponized_ai_cybersecurity_top_2027_play',
    '2026-12-27T06:18:00.000Z',
    '2026-12-27T06:18:00.000Z',
    '2026-12-27T06:18:00.000Z'
  ),
  (
    'tt_20261227_0600_zelda_aonuma_switch_2_untapped_potential',
    '2026-12-27:GB:zelda-aonuma-switch-2-untapped-potential',
    'GB',
    'zelda-aonuma-switch-2-untapped-potential',
    'zelda producer eiji aonuma says switch 2 still has a lot of untapped potential',
    '主机游戏',
    '500+',
    500,
    93,
    '[{"title":"Zelda Producer Eiji Aonuma Says Switch 2 \"Still Has A Lot Of Untapped Potential\"","url":"https://www.nintendolife.com/news/2026/12/zelda-producer-eiji-aonuma-says-switch-2-still-has-a-lot-of-untapped-potential","source":"Nintendo Life","snippet":"Legend of Zelda series producer Eiji Aonuma says Nintendo Switch 2 still holds significant untapped hardware potential as developers explore new gameplay ideas."}]',
    'Nintendo Life',
    'published',
    'trend_20261227_0600_zelda_aonuma_switch_2_untapped_potential',
    '2026-12-27T06:19:00.000Z',
    '2026-12-27T06:19:00.000Z',
    '2026-12-27T06:19:00.000Z'
  ),
  (
    'tt_20261227_0600_thermalright_gpu_support_bracket_458_lcd',
    '2026-12-27:US:thermalright-gpu-support-bracket-458-lcd',
    'US',
    'thermalright-gpu-support-bracket-458-lcd',
    'thermalrights new 60 dollar gpu support bracket packs a 4.58 inch lcd for stats and gifs',
    '产品设计',
    '500+',
    500,
    92,
    '[{"title":"Thermalright''s new GPU support bracket packs a 4.58-inch LCD — $60 anti-sag accessory shows system stats and GIFs while propping up your graphics card","url":"https://www.tomshardware.com/pc-components/gpus/thermalrights-new-gpu-support-bracket-packs-a-4-58-inch-lcd-usd60-anti-sag-accessory-shows-system-stats-and-gifs-while-propping-up-your-graphics-card","source":"Tom''s Hardware","snippet":"Thermalright introduces a $60 anti-sag GPU support bracket with an integrated 4.58-inch customizable LCD display for live hardware telemetry, images, and GIFs."}]',
    'Tom''s Hardware',
    'published',
    'trend_20261227_0600_thermalright_gpu_support_bracket_458_lcd',
    '2026-12-27T06:20:00.000Z',
    '2026-12-27T06:20:00.000Z',
    '2026-12-27T06:20:00.000Z'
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
