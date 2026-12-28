-- Idempotent seed migration for 2026-12-28 06:00 UTC batch of 20 AI-polished Chinese trend posts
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
    'trend_20261228_0600_google_discovers_year_old_linux_anacron_backdoor',
    'official_trends',
    'Google 披露 Linux 定时任务工具 Anacron 潜伏一年的上游后门，波及 Debian 与 Ubuntu'
      || char(10) || char(10)
      || '据 GIGAZINE 报道，Google 安全研究团队近日在 oss-security 邮件列表披露，Linux 系统中广泛用于非持续开机环境执行定期任务的传统工具 Anacron，早在 2025 年 12 月便被人伪装成普通 Bug 修复向上游植入了隐蔽后门。由于该改动已随软件包分发流入下游发行版，Debian、Ubuntu 及 Kali Linux 的部分版本均受到波及。'
      || char(10) || char(10)
      || '深度观察：这起潜伏长达一年的 Anacron 上游投毒事件，再次敲响了与当年 XZ Utils 类似的开源供应链警钟。像 Anacron 这类诞生数十年、代码库稳定且长期处于低关注度维护状态的基础系统组件，往往缺乏高频代码审查与自动化行为基线监测，却默认拥有极高的系统特权与定时执行入口。对企业运维与安全团队而言，仅依赖发行版默认软件源的「隐式信任」已不再足够，必须将 SBOM（软件物料清单）、上游 Commit 异常审计以及主机层非预期子进程/外联行为监控纳入纵深防御。'
      || char(10) || char(10)
      || '讨论引导：面对越来越多针对冷门但高权限 Linux 基础工具的长期潜伏型供应链投毒，你的团队目前是如何平衡「及时跟随发行版安全更新」与「上游变更审计」之间的成本的？'
      || char(10) || char(10)
      || '#Linux #网络安全 #供应链安全 #开源生态'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- GIGAZINE: https://gigazine.net/news/20261228-year-old-backdoor-anacron/',
    'https://i.gzn.jp/img/2026/12/28/year-old-backdoor-anacron/00.jpg',
    '[{"url":"https://i.gzn.jp/img/2026/12/28/year-old-backdoor-anacron/00.jpg","alt":"GIGAZINE 报道 Google 发现 Linux Anacron 定时任务工具潜伏一年的上游后门事件配图"}]',
    '["Linux","网络安全","供应链安全","开源生态"]',
    'zh',
    0,
    0,
    '2026-12-28T06:01:00.000Z',
    '2026-12-28T06:01:00.000Z'
  ),
  (
    'trend_20261228_0600_arc_agi_3_benchmark_surges_to_99_9_with_gpt6_astra',
    'official_trends',
    'ARC-AGI-3 基准得分从 0.5% 飙升至 99.9%：GPT-6 Astra 引爆 AI 泛化评测反思'
      || char(10) || char(10)
      || '据 GIGAZINE 报道，由 François Chollet 团队推出的交互式智能体评测基准 ARC-AGI-3 在 2026 年 3 月刚发布时，前沿 AI 模型的平均得分还不足 1%（仅约 0.5%），远低于人类的 100% 通关率。然而短短九个月内，随着 9 月突破 30% 到近期 OpenAI 发布 GPT-6 Astra 宣称取得 99.9% 的近乎满分成绩，各大前沿模型接连刷爆榜单，引发学界对评测饱和与推理泛化边界的激烈讨论。'
      || char(10) || char(10)
      || '深度观察：ARC-AGI-3 在一年内从「难倒所有模型」迅速走向「99.9% 接近饱和」，背后既有测试时计算（Test-Time Compute）、环境探索规划与代码辅助推理能力的真实跃迁，也折射出静态公开基准的宿命——一旦评估范式与交互环境结构被明确界定，大模型实验室就能通过合成环境强化学习（RLVR）实现针对性定向突破。对工程落地团队来说，与其盲目迷信通用榜单的 99.9%，不如将评测重心转向带有噪声、长程状态依赖、外部工具权限约束与真实业务成本核算的私有场景评测集。'
      || char(10) || char(10)
      || '讨论引导：当 ARC-AGI-3 这样的交互式推理基准都在一年内被刷到 99.9%，你觉得下一代衡量 AI 真实工程能力的「试金石」应该长什么样？'
      || char(10) || char(10)
      || '#人工智能 #AIAgent #OpenAI #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- GIGAZINE: https://gigazine.net/news/20261228-arc-agi-3/',
    'https://i.gzn.jp/img/2026/12/28/arc-agi-3/00.png',
    '[{"url":"https://i.gzn.jp/img/2026/12/28/arc-agi-3/00.png","alt":"GIGAZINE 报道 ARC-AGI-3 智能体基准得分在 GPT-6 Astra 发布后跃升至 99.9% 配图"}]',
    '["人工智能","AIAgent","OpenAI","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-28T06:02:00.000Z',
    '2026-12-28T06:02:00.000Z'
  ),
  (
    'trend_20261228_0600_videolan_dav1d_160_av1_scheduler_40_percent_faster',
    'official_trends',
    'VideoLAN 重写 AV1 解码器 dav1d 1.6.0 调度机制：64 线程解码提速 40% 且内存直降'
      || char(10) || char(10)
      || '据 iThome 报道，VideoLAN 开发团队正式发布开源 AV1 视频解码器 dav1d 1.6.0，彻底重写了多线程任务调度器以消除高并发下的锁竞争瓶颈。官方实测显示，在 64 线程解码 1080p 视频场景下，新版解码速度较 1.5.5 提升约 40%；同时通过优化视频区块信息的内存布局，1080p 解码峰值内存占用降低了 6% 至 17%。'
      || char(10) || char(10)
      || '深度观察：在旧版 dav1d 1.5.5 中，每当一个工作线程领取任务便会唤醒另一个线程，而被唤醒的线程必须先争抢同一把全局同步锁才能检查队列，导致核心数越多、线程空转与锁争用（Lock Contention）反而越严重。dav1d 1.6.0 的重写是典型的高并发系统性能优化范本——在多核服务器与高端桌面 CPU 普及的今天，单纯堆叠线程数往往会撞上 Amdahl 定律与缓存行乒乓效应。由于 VLC、FFmpeg、主流浏览器及大量移动端应用底层都依赖 dav1d，这次底层调度革新将直接转化为全球流媒体播放的功耗下降与高码率流畅度提升。'
      || char(10) || char(10)
      || '讨论引导：你在做高并发视频处理或后端多线程优化时，遇到过最棘手的「加线程反而变慢」的锁竞争案例是什么？最后是怎么拆解的？'
      || char(10) || char(10)
      || '#开源生态 #软件工程 #流媒体 #基础设施'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- iThome: https://www.ithome.com.tw/news/181701',
    'https://www.ithome.com.tw/sites/default/files/field/image/08-dav1d-scheduler-v2-1440x630.png',
    '[{"url":"https://www.ithome.com.tw/sites/default/files/field/image/08-dav1d-scheduler-v2-1440x630.png","alt":"iThome 报道 VideoLAN 重写 dav1d 1.6.0 AV1 解码器多线程调度机制性能对比图"}]',
    '["开源生态","软件工程","流媒体","基础设施"]',
    'zh',
    0,
    0,
    '2026-12-28T06:03:00.000Z',
    '2026-12-28T06:03:00.000Z'
  ),
  (
    'trend_20261228_0600_intel_crescent_island_d270_ai_gpu_china_orders',
    'official_trends',
    '英特尔趁势抢占中国 AI 算力窗口：200 万颗 Crescent Island D270 订单估值达 200 亿美元'
      || char(10) || char(10)
      || '据 TechRadar Pro 报道，在英伟达高端 AI 加速卡面临新一轮出口限制壁垒的背景下，英特尔（Intel）正迅速切入中国数据中心推理与算力采购需求。报道称，英特尔已就旗下代号 Crescent Island 的 D270 GPU 获得超过 200 万颗的意向订单承诺，按单卡测算整体潜在合同价值高达 160 亿至 220 亿美元。'
      || char(10) || char(10)
      || '深度观察：如果这笔高达 200 万颗量级的订单最终顺利落地交付，将成为处于转型阵痛期的英特尔数据中心业务久违的强心针。更深层的行业信号在于，大模型产业正全面从「训练主导」转向「大规模推理主导」，而推理集群对单卡峰值算力与 CUDA 生态绑定的容忍度相对更高，更看重单位 Token 成本、显存容量与稳定供货周期。不过，合规窗口期往往伴随极高的政策波动风险，英特尔能否在软件栈（oneAPI / 推理框架适配）与晶圆产能爬坡上同步兑现，仍决定这波红利能否转化为长期生态份额。'
      || char(10) || char(10)
      || '讨论引导：在主流大模型推理场景下，如果英特尔 D270 这类非英伟达方案具备充足供货与成本优势，你的团队愿意投入精力做推理框架迁移适配吗？'
      || char(10) || char(10)
      || '#英特尔 #AI芯片 #芯片管制 #半导体供应链'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- TechRadar: https://www.techradar.com/pro/intel-jumps-on-new-nvidia-restrictions-to-secure-big-orders-for-its-ai-chips-in-china-two-million-crescent-island-d270-gpus-could-be-worth-usd20-billion',
    'https://cdn.mos.cms.futurecdn.net/nQr7ctRBNuEgrUMdQCH8Ha-1920-80.jpg',
    '[{"url":"https://cdn.mos.cms.futurecdn.net/nQr7ctRBNuEgrUMdQCH8Ha-1920-80.jpg","alt":"TechRadar 报道英特尔 Crescent Island D270 AI 芯片斩获 200 万颗订单估值达 200 亿美元配图"}]',
    '["英特尔","AI芯片","芯片管制","半导体供应链"]',
    'zh',
    0,
    0,
    '2026-12-28T06:04:00.000Z',
    '2026-12-28T06:04:00.000Z'
  ),
  (
    'trend_20261228_0600_credit_saison_unauthorized_access_builtin_id_leak',
    'official_trends',
    '日本金融巨头 Credit Saison 内部监控系统遭入侵：内置账号未彻底禁用致客户信息外泄'
      || char(10) || char(10)
      || '据 ITmedia 报道，日本大型信用卡发卡机构 Credit Saison（クレディセゾン）宣布，其用于监控系统运行状态的内部运维平台遭遇未授权访问，攻击者窃取了部分日志与数据。初步溯源显示，入侵入口源于系统默认内置 ID 未被彻底禁用，疑似泄露内容包含 1562 条客户识别号、5919 个服务及系统令牌（Token）以及百余条加密后的邮箱与地址记录，所幸暂未发现信用卡号与密码外泄。'
      || char(10) || char(10)
      || '深度观察：这是一起教科书级别的「运维面失守波及业务面」安全事故。许多企业在面向公网的核心交易系统上投入重兵做 WAF、MFA 与代码审计，却把监控平台、日志聚合节点和内部运维工具视为「安全内网」，遗留了默认内置账号（Built-in ID）或高权限长期凭证。更值得警惕的是日志数据的敏感性——本次事件中攻击者仅凭监控系统日志就拿到了近 6000 个服务与认证 Token，说明日志脱敏（Log Scrubbing）与短生命周期凭证机制存在明显缺口。零信任架构的核心，就是彻底消除「监控系统可信、默认账号可留存」的隐性假设。'
      || char(10) || char(10)
      || '讨论引导：你们团队的内部监控与日志平台（如 Grafana、ELK、Prometheus 等）有没有做定期内置账号清查和敏感 Token 自动脱敏？'
      || char(10) || char(10)
      || '#数据泄露 #金融安全 #网络安全 #零信任'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- ITmedia: https://www.itmedia.co.jp/news/article/2612/28/2000004453/',
    'https://www.itmedia.co.jp/news/article/ogp/2612/28/2000004453/10016122/2048',
    '[{"url":"https://www.itmedia.co.jp/news/article/ogp/2612/28/2000004453/10016122/2048","alt":"ITmedia 报道日本 Credit Saison 内部监控系统因内置账号未彻底禁用遭未授权访问配图"}]',
    '["数据泄露","金融安全","网络安全","零信任"]',
    'zh',
    0,
    0,
    '2026-12-28T06:05:00.000Z',
    '2026-12-28T06:05:00.000Z'
  ),
  (
    'trend_20261228_0600_sk_hynix_earmarks_10b_ai_memory_expansion',
    'official_trends',
    'SK 海力士拟豪掷 100 亿美元扩张 AI 内存产能，但消费级内存降价仍需等待三到五年'
      || char(10) || char(10)
      || '据 The Register 报道，韩国存储巨头 SK 海力士（SK Hynix）宣布划拨 100 亿美元资本开支用于进一步扩张面向 AI 数据中心的高端内存产能，以应对 HBM（高带宽内存）与高密度服务器 DRAM 持续紧张的供需局面。但分析指出，晶圆厂建设、先进封装产线爬坡以及优先供应高毛利 AI 客户的结构性倾向，意味着普通 PC 与消费电子市场短期内难以迎来内存价格回落。'
      || char(10) || char(10)
      || '深度观察：存储行业正在经历一轮前所未有的结构性分化。过去 DRAM 扩产往往很快传导至消费级 DDR 内存条与 SSD 价格跳水，但在 AI 算力周期中，同样一块晶圆切割成 HBM 堆叠芯片的单位面积产值与毛利率远超普通消费级内存，迫使存储大厂将绝大部分新增洁净室与 TSV 先进封装产能锁死在云端 AI 订单上。这直接催生了今年以来硬件圈热议的「内存通胀（Techflation）」——从 PC 整机、工作站到智能手机，未来数年终端设备的 BOM 成本中，存储占比都将维持高位。'
      || char(10) || char(10)
      || '讨论引导：面对 HBM 挤占传统内存产能导致的高价周期，你近期装机或采购服务器时，有没有明显感受到内存与 SSD 预算被大幅拉高？'
      || char(10) || char(10)
      || '#半导体 #AI算力 #半导体供应链 #资本市场'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- The Register: https://www.theregister.com/systems/2026/12/24/south-korean-memory-giant-sk-hynix-earmarks-10b-for-ai-expansion/5318424',
    'https://image.theregister.com/1685686.jpg?imageId=1685686&x=0&y=0&cropw=100&croph=100&panox=0&panoy=0&panow=100&panoh=100&width=1200&height=683',
    '[{"url":"https://image.theregister.com/1685686.jpg?imageId=1685686&x=0&y=0&cropw=100&croph=100&panox=0&panoy=0&panow=100&panoh=100&width=1200&height=683","alt":"The Register 报道 SK 海力士划拨 100 亿美元扩建 AI 高端内存产能配图"}]',
    '["半导体","AI算力","半导体供应链","资本市场"]',
    'zh',
    0,
    0,
    '2026-12-28T06:06:00.000Z',
    '2026-12-28T06:06:00.000Z'
  ),
  (
    'trend_20261228_0600_unpatched_windows_smb_311_aes_gmac_nonce_reuse',
    'official_trends',
    '微软披露未修补 Windows SMB 3.1.1 漏洞 CVE-2026-126983，提醒企业立即部署缓解措施'
      || char(10) || char(10)
      || '据 The Register 报道，微软已公开披露一个尚未发布正式补丁的 Windows SMB 3.1.1 协议安全漏洞（编号 CVE-2026-126983），影响 Windows 11 23H2 至 26H2 以及 Windows Server 2022/2025。该缺陷源于 SMB 3.1.1 协商使用 AES-GMAC 签名时的随机数（Nonce）重用问题，能够在网络中间人拦截会话流量的攻击者可借此伪造合法签名报文，进而无账号读写共享文件。'
      || char(10) || char(10)
      || '深度观察：AES-GMAC 作为基于 Galois/Counter Mode 的高性能消息认证码，在 SMB 3.1.1 中被广泛用于加速高速内网文件共享的签名校验，但 GCM/GMAC 家族在密码学上对 Nonce 唯一性极其敏感——一旦在相同密钥下发生 Nonce 复用，攻击者即可通过代数推导恢复认证密钥并伪造任意签名报文。尽管微软评估当前在野利用概率偏低，但对拥有庞大内网文件服务器与混合云 NAS 的企业而言，在正式补丁落地前，通过组策略强制启用 SMB 加密或调整签名算法优先级（避开受影响的 AES-GMAC 路径）是成本最低的防线。'
      || char(10) || char(10)
      || '讨论引导：面对这种「已公开但尚未出官方补丁、且需要中间人条件」的协议层漏洞，你们运维团队通常会第一时间上缓解策略，还是等下个月 Patch Tuesday 统一打补丁？'
      || char(10) || char(10)
      || '#网络安全 #微软 #应急响应 #企业运维'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- The Register: https://www.theregister.com/security/2026/12/24/apply-mitigations-now-for-this-unpatched-windows-smb-bug/5318418',
    'https://image.theregister.com/5274310.jpg?imageId=5274310&x=0&y=0&cropw=100&croph=100&panox=0&panoy=0&panow=100&panoh=100&width=1200&height=683',
    '[{"url":"https://image.theregister.com/5274310.jpg?imageId=5274310&x=0&y=0&cropw=100&croph=100&panox=0&panoy=0&panow=100&panoh=100&width=1200&height=683","alt":"The Register 报道微软披露未修补 Windows SMB 3.1.1 签名漏洞并呼吁部署缓解措施配图"}]',
    '["网络安全","微软","应急响应","企业运维"]',
    'zh',
    0,
    0,
    '2026-12-28T06:07:00.000Z',
    '2026-12-28T06:07:00.000Z'
  ),
  (
    'trend_20261228_0600_dutch_court_bans_meta_ray_ban_smart_glasses_sales',
    'official_trends',
    '荷兰法院裁定禁售 Ray-Ban Meta 智能眼镜，全天候隐蔽拍摄与隐私合规红线引爆欧洲争议'
      || char(10) || char(10)
      || '据 The Register 报道，荷兰法院近日作出重磅裁决，正式禁止 Ray-Ban Meta 智能眼镜在荷兰境内销售。随着这类外观与普通时尚墨镜几乎无异、却内置第一视角高清摄像头与多模态 AI 助手的穿戴设备快速普及，路人难以察觉自己正在被录制的隐私风险，正成为欧洲司法与监管机构重点打击的合规红线。'
      || char(10) || char(10)
      || '深度观察：从当年 Google Glass 折戟到如今 Ray-Ban Meta 在荷兰遭遇禁售，智能眼镜面临的从来不只是光学波导、续航和端侧 AI 算力的硬件难题，更是「社会契约与隐私边界」的制度性碰撞。即使厂商在镜框上加入了微型录制指示 LED，在强光户外或远距离社交场景下依然极难被路人识别，且配合云端多模态识别能力后，隐蔽采集的画面可直接转化为生物特征与行为画像。对所有押注 AI 穿戴硬件的科技巨头而言，如何在硬件层做不可绕过的物理隐私隔离与显著告知机制，将直接决定产品能否拿到欧洲乃至全球主流市场的入场券。'
      || char(10) || char(10)
      || '讨论引导：如果身边有人戴着内置摄像头和 AI 助手的普通外观智能眼镜，你会介意吗？你认为智能眼镜怎样设计录制提示才算真正尊重旁人隐私？'
      || char(10) || char(10)
      || '#Meta #隐私保护 #AI硬件 #AI治理'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- The Register: https://www.theregister.com/personal-tech/2026/12/24/dutch-court-bans-meta-pervert-glasses/5318437',
    'https://image.theregister.com/5284570.jpg?imageId=5284570&x=0&y=0&cropw=100&croph=100&panox=0&panoy=0&panow=100&panoh=100&width=1200&height=683',
    '[{"url":"https://image.theregister.com/5284570.jpg?imageId=5284570&x=0&y=0&cropw=100&croph=100&panox=0&panoy=0&panow=100&panoh=100&width=1200&height=683","alt":"The Register 报道荷兰法院因隐私争议裁定禁售 Ray-Ban Meta 智能眼镜配图"}]',
    '["Meta","隐私保护","AI硬件","AI治理"]',
    'zh',
    0,
    0,
    '2026-12-28T06:08:00.000Z',
    '2026-12-28T06:08:00.000Z'
  ),
  (
    'trend_20261228_0600_korea_everyones_ai_public_service_commonsense_errors',
    'official_trends',
    '韩国国家级「全民 AI」上线后频现低级常识翻车，SKT、KT 与 Kakao 紧急追加微调补救'
      || char(10) || char(10)
      || '据 Unwire.hk 报道，韩国政府主导推出的公共 AI 服务「全民 AI」（모두의 AI）自 12 月 15 日面向公众开放以来，接连被网友曝出在日常常识与逻辑推理题上给出离谱答案（如经典的洗车距离逻辑题等）。面对舆论质疑，承建该项目的 SKT、KT 及 Kakao 三个企业联合体正紧急追加 102 组同类常识问答进行微调训练，并调整系统提示流以强制模型作答前二次核对提问前提。'
      || char(10) || char(10)
      || '深度观察：国家级或政务级主权 AI 项目在公开亮相初期遭遇「常识翻车」，几乎成了全球共性难题。问题往往不在于基座参数规模不够大，而在于仓促上线后缺乏系统化的对抗性常识评测与推理链约束，导致模型在面对带隐含物理常识或反直觉前提的日常提问时，直接触发浅层统计模式匹配。更值得注意的是，仅靠「发现一个错题就补 100 条微调数据」的打地鼠式补救很难治本，公共服务 AI 必须建立透明的错误回报闭环、明确的置信度拒答机制与独立第三方红队测试，才能真正赢得民众信任。'
      || char(10) || char(10)
      || '讨论引导：你觉得由政府主导、本土巨头联合打造的「国家级主权 AI」公共服务，应该追求全能通用聊天体验，还是聚焦政务办事、医疗教育等垂直高可靠场景？'
      || char(10) || char(10)
      || '#人工智能 #AI治理 #数字政务 #AI应用'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Unwire.hk: https://unwire.hk/2026/12/28/korea-everyones-ai-errors/ai/',
    'https://cdn.unwire.hk/wp-content/uploads/2026/12/fb_korea-everyones-ai-errors.png',
    '[{"url":"https://cdn.unwire.hk/wp-content/uploads/2026/12/fb_korea-everyones-ai-errors.png","alt":"Unwire.hk 报道韩国全民 AI 上线后接连答错常识题三大联合体紧急补救配图"}]',
    '["人工智能","AI治理","数字政务","AI应用"]',
    'zh',
    0,
    0,
    '2026-12-28T06:09:00.000Z',
    '2026-12-28T06:09:00.000Z'
  ),
  (
    'trend_20261228_0600_india_courts_deploy_ai_for_50m_case_backlog',
    'official_trends',
    '5000 万件积案按现速要审 300 年：印度司法系统全面引入 AI 提效，专家警示数据透明是底线'
      || char(10) || char(10)
      || '据 TechNews 科技新报报道，印度各级法院目前积压的未结案件已突破 5000 万件，按现有审理速度推算需要约 300 年才能消化完毕，且超过 75% 的在押人员仍在漫长候审中。为破解司法拥堵，印度法院正加速部署 AI 辅助系统，用于多语种庭审转录、历史判例检索与案卷摘要生成，但法律科技专家同时强调，若缺乏数据公开透明与算法审计，AI 反而可能固化隐性司法偏见。'
      || char(10) || char(10)
      || '深度观察：司法系统是生成式 AI 最具社会价值、也最具伦理风险的垂直落地场域之一。像印度这样拥有数十种官方语言、海量纸质与非结构化卷宗的司法体系，将 AI 精准定位于「文书自动化、跨语种翻译与类案检索」等辅助提效层，确实能把法官从繁琐的程序性工作里解放出来。然而，一旦 AI 越界进入量刑建议、保释风险评估或证据采信权重排序，训练语料中潜藏的地域、种姓或历史判例偏差就可能被黑箱算法放大。司法 AI 工程化落地的关键，在于坚持「人类法官最终决策（Human-in-the-loop）」以及全链路可溯源的引用校验。'
      || char(10) || char(10)
      || '讨论引导：在司法、医疗这类容错率极低的公共领域，你认为 AI 辅助系统的边界应该划在哪里？是否必须强制公开其训练数据与推理依据？'
      || char(10) || char(10)
      || '#AI应用 #数字政务 #AI治理 #数字化转型'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- TechNews: https://technews.tw/2026/12/28/india-ai-judicial-bottlenecks/',
    'https://img.technews.tw/wp-content/uploads/2026/12/28133315/Supreme-Court-of-India.jpg',
    '[{"url":"https://img.technews.tw/wp-content/uploads/2026/12/28133315/Supreme-Court-of-India.jpg","alt":"TechNews 报道印度司法系统面对 5000 万件积案引入 AI 辅助提效配图"}]',
    '["AI应用","数字政务","AI治理","数字化转型"]',
    'zh',
    0,
    0,
    '2026-12-28T06:10:00.000Z',
    '2026-12-28T06:10:00.000Z'
  ),
  (
    'trend_20261228_0600_wall_street_2027_outlook_ai_hyperscalers_replace_mag7',
    'official_trends',
    '「七巨頭」光环渐褪：华尔街 2027 展望聚焦 AI 超大规模云厂商，资本定价转向变现兑现'
      || char(10) || char(10)
      || '据 TechNews 科技新报引述《华尔街日报》报道，随着 2026 年步入尾声，华尔街各大机构密集发布的 2027 年科技股展望显示，过去几年主导美股叙事的「七巨头」（Magnificent Seven）打包概念正在瓦解，机构资金的新共识转向具备全栈算力基建、云原生分发与企业级 AI 商业化闭环的「AI 超大规模云端业者」（AI Hyperscalers）。'
      || char(10) || char(10)
      || '深度观察：资本市场从笼统追捧「科技七巨头」切换到精细筛选「AI 超大规模云厂商」，本质上是 AI 投资周期从「叙事溢价」进入「ROI 算账期」的分水岭。2025 至 2026 年全球云巨头投入了数千亿美元用于 GPU 集群、液冷数据中心与电力配套，到了 2027 年，华尔街不再只看谁买的卡多，而是紧盯云端 AI 推理收入增速、自研 ASIC 降本幅度以及企业级工作流的真实留存率。对技术创业者而言，这意味着底层云厂商之间的价格战与模型 API 补贴可能趋于理性，应用层必须靠可量化的业务效率提升证明自身价值。'
      || char(10) || char(10)
      || '讨论引导：展望 2027 年的科技产业格局，你更看好掌握算力与云底座的超大云厂商继续通吃，还是认为垂直行业 AI 应用会迎来真正的爆发拐点？'
      || char(10) || char(10)
      || '#云计算 #科技股 #AI算力 #资本市场'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- TechNews: https://finance.technews.tw/2026/12/28/wall-street-crowns-ai-giants-as-techs-2027-champs/',
    'https://img.technews.tw/wp-content/uploads/2026/01/29141025/mackenzie-marco-XG88BYDSDZA-unsplash.jpg',
    '[{"url":"https://img.technews.tw/wp-content/uploads/2026/01/29141025/mackenzie-marco-XG88BYDSDZA-unsplash.jpg","alt":"TechNews 报道华尔街 2027 年展望聚焦 AI 超大规模云端厂商配图"}]',
    '["云计算","科技股","AI算力","资本市场"]',
    'zh',
    0,
    0,
    '2026-12-28T06:11:00.000Z',
    '2026-12-28T06:11:00.000Z'
  ),
  (
    'trend_20261228_0600_gmail_discontinuing_pop3_fetch_and_gmailify_jan_2027',
    'official_trends',
    'Gmail 将于 2027 年 1 月正式下线两项跨平台收信功能：网页端外部邮箱拉取步入历史'
      || char(10) || char(10)
      || '据 MacRumors 报道，Google 将于 2027 年 1 月起正式在 Gmail 网页端停用两项沿用多年的外部邮箱整合功能，其中包括许多老用户依赖的「查看其他账号的邮件」（通过 POP3 自动将第三方邮箱邮件拉取导入 Gmail 收件箱）。功能下线后，原有第三方邮箱仍可正常收件，但 Gmail 网页端将不再自动代收，用户需改用自动转发或通过移动端 IMAP 客户端统一管理。'
      || char(10) || char(10)
      || '深度观察：Gmail 挥别沿用十余年的网页端 POP3 代收功能，既是产品减负，也是电子邮件安全协议演进的必然结果。传统 POP3 明文或基础密码认证模式长期是凭据撞库与钓鱼攻击的薄弱环节，且轮询拉取（Polling）在反垃圾邮件校验（SPF/DKIM/DMARC）和实时推送体验上早已落后于现代 OAuth 2.0 + IMAP 方案。对于习惯把个人域名邮箱、学校邮箱或老旧企业邮统一汇总到 Gmail 网页端处理的老用户和独立开发者来说，趁 1 月截止前提前配置好服务端自动转发规则或迁移至支持多账号的原生客户端，可以避免重要通知静默漏收。'
      || char(10) || char(10)
      || '讨论引导：你现在还有把其他域名邮箱或旧邮箱通过代收汇总到 Gmail 里统一管理的习惯吗？面对这次下线，你准备改成服务端转发还是换多账号邮件客户端？'
      || char(10) || char(10)
      || '#Google #产品设计 #企业运维 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- MacRumors: https://www.macrumors.com/2026/12/27/gmail-to-lose-two-features/',
    'https://images.macrumors.com/t/1KYHoSL0Zrr97mP8pkwouUTC7og=/2240x/article-new/2026/12/gmail.png',
    '[{"url":"https://images.macrumors.com/t/1KYHoSL0Zrr97mP8pkwouUTC7og=/2240x/article-new/2026/12/gmail.png","alt":"MacRumors 报道 Google Gmail 将于 2027 年 1 月停用两项外部邮箱整合功能配图"}]',
    '["Google","产品设计","企业运维","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-28T06:12:00.000Z',
    '2026-12-28T06:12:00.000Z'
  ),
  (
    'trend_20261228_0600_iphone_20_pro_rumored_wider_body_larger_battery',
    'official_trends',
    '二十周年 iPhone 20 Pro 爆料：机身略微加宽以容纳更大电池，端侧 AI 与全屏形态成焦点'
      || char(10) || char(10)
      || '据 MacRumors 引述供应链爆料人士「定焦数码」（Fixed Focus Digital）消息称，苹果计划推出的二十周年旗舰 iPhone 20 Pro 与 iPhone 20 Pro Max 将在机身宽度上较前代略微增加，借此腾出更多内部堆叠空间以搭载容量更大的电池。作为对比，美版 iPhone 18 Pro 机身宽度为 71.9 毫米、电池 4288 mAh，而 Pro Max 宽度为 78 毫米。'
      || char(10) || char(10)
      || '深度观察：智能手机工业设计在「极致窄边框单手握持」与「内部热/电空间」之间已经逼近物理极限。随着端侧大模型推理、高刷高亮度 OLED 面板以及更复杂的潜望长焦模组持续拉高整机瞬时功耗，仅靠芯片制程微缩带来的能效红利已不足以支撑全天候重度续航。苹果选择微调机身宽高比而非一味增加厚度，既能为硅碳负极或高密度堆叠电池腾出更规整的 L 型/矩形空间，也能改善横向散热均热板面积，同时契合二十周年机型主打近乎无边框全景屏的视觉比例。'
      || char(10) || char(10)
      || '讨论引导：如果下一代旗舰手机为了塞进更大电池并改善散热而把机身稍微加宽一两毫米，你是更在意单手握持手感，还是毫不犹豫支持续航优先？'
      || char(10) || char(10)
      || '#苹果 #智能手机 #消费电子 #消费数码'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- MacRumors: https://www.macrumors.com/2026/12/27/iphone-20-pro-to-be-wider-with-bigger-battery/',
    'https://images.macrumors.com/t/tmrvvR28gvbRXum6SxmipMJWjrw=/2500x/article-new/2026/12/iPhone-20-Pro-Nearly-Edge-to-Edge-Feature.jpg',
    '[{"url":"https://images.macrumors.com/t/tmrvvR28gvbRXum6SxmipMJWjrw=/2500x/article-new/2026/12/iPhone-20-Pro-Nearly-Edge-to-Edge-Feature.jpg","alt":"MacRumors 报道苹果二十周年 iPhone 20 Pro 机身加宽配更大电池渲染配图"}]',
    '["苹果","智能手机","消费电子","消费数码"]',
    'zh',
    0,
    0,
    '2026-12-28T06:13:00.000Z',
    '2026-12-28T06:13:00.000Z'
  ),
  (
    'trend_20261228_0600_google_releases_pixel_1_to_pixel_11_internal_blueprint_wallpapers',
    'official_trends',
    'Google 释出初代至 Pixel 11 官方内部线稿壁纸，十一代堆叠演进尽显手机精密工程美学'
      || char(10) || char(10)
      || '据 TechNews 科技新报报道，Google 日本团队在圣诞假期期间于 X 平台公开了一套官方内部结构线稿壁纸，完整覆盖从 2016 年初代 Pixel 到最新 Pixel 11 的十一代标准版机型。将这组线稿并排对比，可以直观看到十年间主板面积压缩、摄像头模组膨胀、无线充电线圈与电池堆叠愈发极致紧凑的硬件工程演进史。'
      || char(10) || char(10)
      || '深度观察：官方主动放出全系列内部结构线稿壁纸，看似是一次讨巧的极客营销彩蛋，实则展现了过去十年智能手机内部工程范式的巨大变迁。从初代 Pixel 相对宽松的 PCB 排布与单摄模块，到 Pixel 11 高度集成的 Tensor SoC 双层主板、超大底多摄矩阵与密布的毫米波天线及均热结构，每一毫米内部空间的争夺都是热力学、射频屏蔽与可维修性（Right to Repair）之间的精密妥协。这类致敬硬件透明美学的官方设计，也总能精准戳中开发者与数码爱好者的审美点。'
      || char(10) || char(10)
      || '讨论引导：你喜欢把手机的「内部透视 / 结构线稿图」设为锁屏壁纸吗？回顾过去十年用过的手机，哪一代的工业设计或内部堆叠最让你印象深刻？'
      || char(10) || char(10)
      || '#Google #智能手机 #消费数码 #产品设计'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- TechNews: https://technews.tw/2026/12/28/from-the-og-pixel-to-pixel-11-googles-official-wallpapers-show-whats-inside-your-phone/',
    'https://img.technews.tw/wp-content/uploads/2026/08/18132749/Google-Pixel-11-Pro-Fold.jpg',
    '[{"url":"https://img.technews.tw/wp-content/uploads/2026/08/18132749/Google-Pixel-11-Pro-Fold.jpg","alt":"TechNews 报道 Google 公开初代至 Pixel 11 官方内部元件线稿壁纸配图"}]',
    '["Google","智能手机","消费数码","产品设计"]',
    'zh',
    0,
    0,
    '2026-12-28T06:14:00.000Z',
    '2026-12-28T06:14:00.000Z'
  ),
  (
    'trend_20261228_0600_apple_cheaper_mac_desktop_lineup_memory_crisis_debate',
    'official_trends',
    '内存通胀推高 M6 Mac mini 成本之际，苹果桌面端是否需要一款更亲民的入门级 Mac 主机？'
      || char(10) || char(10)
      || '据 9to5Mac 评论分析，2024 年底登场的 16GB 统一内存起步 M4 Mac mini 曾以 599 美元（教育价 499 美元）成为性价比神机，但在当前存储供应链涨价潮冲击下，最新一代 M6 Mac mini 的入门门槛承压。随着苹果在笔记本线试水更低价定位，业内开始热议桌面端是否也存在一款搭载次旗舰或手机级芯片、定价下探至 399 美元区间的超值入门 Mac 主机空间。'
      || char(10) || char(10)
      || '深度观察：桌面迷你主机（Mini PC）正在成为开发者本地部署 AI Agent、家庭 Homelab 节点与轻量办公的黄金形态。苹果自研芯片架构的最大商业优势在于极强的跨品类复用能力——如果将成熟制程的 A 系列或上一代 M 系列芯片下放到低价桌面盒子，配合 macOS 极低的待机功耗与出色的统一内存带宽，不仅能吃下大量学生、轻办公及 Windows 迷你主机用户，更能为 Apple Intelligence 生态扩大终端装机量。真正的博弈在于苹果是否愿意在 16GB 内存成本高企的当下，牺牲部分硬件毛利去换取更宽的生态入口。'
      || char(10) || char(10)
      || '讨论引导：如果苹果推出一款 399 美元左右、性能足够日常开发和轻度本地 AI 工具运行的超低价入门 Mac 迷你主机，你会买来当主力机还是当 24 小时开机的家庭服务器？'
      || char(10) || char(10)
      || '#苹果 #消费电子 #消费数码 #硬科技'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- 9to5Mac: https://9to5mac.com/2026/12/27/should-apple-consider-making-an-even-cheaper-mac-desktop-mac-neo/',
    'https://9to5mac.com/wp-content/uploads/sites/6/2025/11/Mac-mini-FI.jpg?quality=82&strip=all&resize=1200,628',
    '[{"url":"https://9to5mac.com/wp-content/uploads/sites/6/2025/11/Mac-mini-FI.jpg?quality=82&strip=all&resize=1200,628","alt":"9to5Mac 探讨内存涨价背景下苹果是否应推出更低价入门级 Mac 桌面主机配图"}]',
    '["苹果","消费电子","消费数码","硬科技"]',
    'zh',
    0,
    0,
    '2026-12-28T06:15:00.000Z',
    '2026-12-28T06:15:00.000Z'
  ),
  (
    'trend_20261228_0600_iss_astronauts_year_end_spacewalk_replace_coolant_pump',
    'official_trends',
    '国际空间站宇航员完成岁末太空行走：成功拆换故障冷却泵模块，守护轨道热控命脉'
      || char(10) || char(10)
      || '据 Space.com 报道，两名宇航员于 2026 年 12 月 27 日执行了一次关键的岁末舱外维修太空行走（EVA），成功将国际空间站（ISS）外部热控系统中发生故障的冷却泵模块拆除并换装新件，全力恢复这座服役超四分之一世纪的近地轨道实验室的核心散热冗余能力。'
      || char(10) || char(10)
      || '深度观察：在真空且昼夜温差超过 250 摄氏度的近地轨道上，热控冷却回路与电力系统同等致命——一旦主泵模块失效且冗余环路承压，空间站上的科学实验机柜乃至环控生保设备都将面临过热降载风险。值得所有系统架构师致敬的是 ISS 延续二十多年的「可更换轨道单元（ORU）」模块化高可用设计：正是因为早期工程架构把泵阀、接口与热插拔冗余做到了极致，宇航员才能在微重力真空环境下像更换数据中心热插拔硬盘一样完成核心硬件在线替换。随着未来商业空间站接棒，这种极端环境下的可维护性设计仍是航天工程的核心壁垒。'
      || char(10) || char(10)
      || '讨论引导：国际空间站服役超过 25 年仍能靠模块化太空行走「在线热修」，从系统工程角度看，你觉得这种极端高可用设计最值得地面软件/硬件基础设施借鉴的一点是什么？'
      || char(10) || char(10)
      || '#商业航天 #基础设施 #硬科技 #高可用架构'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Space.com: https://www.space.com/space-exploration/international-space-station/watch-2-astronauts-take-a-year-end-spacewalk-to-repair-vital-iss-cooling-system-today',
    'https://cdn.mos.cms.futurecdn.net/dSgvraL9w7i8Hk3EtS7fzi-1920-80.jpg',
    '[{"url":"https://cdn.mos.cms.futurecdn.net/dSgvraL9w7i8Hk3EtS7fzi-1920-80.jpg","alt":"Space.com 报道国际空间站宇航员执行岁末太空行走拆换故障冷却泵模块配图"}]',
    '["商业航天","基础设施","硬科技","高可用架构"]',
    'zh',
    0,
    0,
    '2026-12-28T06:16:00.000Z',
    '2026-12-28T06:16:00.000Z'
  ),
  (
    'trend_20261228_0600_utah_rancher_1100_acres_solar_agrivoltaics_coexistence',
    'official_trends',
    '美国犹他州第四代牧场主出租 1100 英亩土地建光伏：农光互补收益远超传统耕作'
      || char(10) || char(10)
      || '据 Electrek 报道，美国犹他州一名第四代牧场主将名下 1100 英亩牧场土地出租用于公用事业级太阳能发电项目，不仅获得了全农场最稳定、利润率最高的现金流，还保留了周边牧业经营。该牧场主直言，传统农牧种植几乎不可能达到光伏租赁带来的抗周期收益，成为美国西部「农业与清洁能源共生」的典型样本。'
      || char(10) || char(10)
      || '深度观察：随着 AI 数据中心用电需求激增与电网脱碳加速，土地资源与并网审批已成为北美光伏扩张的最大瓶颈，而地方社区常担心光伏板会「毁掉农田」。农光互补（Agrivoltaics）与部分土地长期租赁模式给出了一条务实的市场化解法：对面对干旱与农产品价格波动的传统农场主而言，出租部分边际土地给光伏电站相当于引入一份长达 20 至 30 年的「抗旱保底债券」，反过来支撑家族牧场持续运转；而对能源与算力基建方来说，这也大幅降低了跨州输电与征地的社会阻力。'
      || char(10) || char(10)
      || '讨论引导：面对 AI 数据中心与电气化带来的庞大绿电需求，你看好「农光互补 / 牧光互补」这类土地复合利用模式成为未来清洁能源扩张的主流路径吗？'
      || char(10) || char(10)
      || '#绿色能源 #能源电网 #气候科技 #基础设施'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Electrek: https://electrek.co/2026/12/27/the-future-can-coexist-with-farming-utah-rancher-leases-1100-acres-and-cashes-in/',
    'https://electrek.co/wp-content/uploads/sites/3/2026/12/utah-solar-2.jpg?quality=82&strip=all&resize=1200,628',
    '[{"url":"https://electrek.co/wp-content/uploads/sites/3/2026/12/utah-solar-2.jpg?quality=82&strip=all&resize=1200,628","alt":"Electrek 报道美国犹他州牧场主出租 1100 英亩土地发展光伏实现农光互补配图"}]',
    '["绿色能源","能源电网","气候科技","基础设施"]',
    'zh',
    0,
    0,
    '2026-12-28T06:17:00.000Z',
    '2026-12-28T06:17:00.000Z'
  ),
  (
    'trend_20261228_0600_hong_kong_taxi_mandatory_encrypted_dashcam_cabin_recording',
    'official_trends',
    '香港的士新规 12 月 28 日生效：续牌年检强制安装加密车厢录影录音系统，影像 30 天自动销毁'
      || char(10) || char(10)
      || '据 Unwire.hk 报道，香港运输署新规于 2026 年 12 月 28 日正式实施：凡办理续牌年检的士及首次登记新车，均须安装经认可的车厢行车记录系统（涵盖车内录影与录音），且全港的士须在 2027 年底前全部完成加装。为兼顾乘客与司机隐私，系统规定影音数据须全程加密保存，仅在执法或纠纷调查时按法定程序调取，满 30 天自动覆盖删除。'
      || char(10) || char(10)
      || '深度观察：这是一项典型的「公共出行安全与个人隐私保护」精细平衡的数字治理实践。长期以来，出租车绕路、拒载、司乘纠纷取证难是超大城市交通治理的顽疾，但一刀切安装普通消费级行车记录仪又极易引发司机私自导出乘客视频上传社交媒体的二次侵权风险。香港此次在技术规范中明确「端侧加密 + 禁止司机随意导出 + 30 天自动销毁」的数据生命周期闭环，相当于把 Privacy by Design（隐私默认设计）写进了市政交通硬件验收标准，其落地成效和设备运维成本值得各地智慧交通部门参考。'
      || char(10) || char(10)
      || '讨论引导：在网约车和出租车车厢内强制安装带录音录像的加密监控系统（限定 30 天自动删除且仅授权调取），你觉得更能增加乘车安全感，还是会担心车内谈话隐私？'
      || char(10) || char(10)
      || '#数字政务 #公共安全 #隐私保护 #数据安全'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Unwire.hk: https://unwire.hk/2026/12/28/hk-taxi-dashcam/hottopic/spotlight/',
    'https://cdn.unwire.hk/wp-content/uploads/2026/12/fb_hk-taxi-dashcam.png',
    '[{"url":"https://cdn.unwire.hk/wp-content/uploads/2026/12/fb_hk-taxi-dashcam.png","alt":"Unwire.hk 报道香港的士 12 月 28 日起续牌强制安装加密车厢录影录音系统配图"}]',
    '["数字政务","公共安全","隐私保护","数据安全"]',
    'zh',
    0,
    0,
    '2026-12-28T06:18:00.000Z',
    '2026-12-28T06:18:00.000Z'
  ),
  (
    'trend_20261228_0600_streamer_xqc_ai_vibe_codes_indie_game_clone_backlash',
    'official_trends',
    '顶流主播 xQc 直播用 AI 现场「Vibe Coding」复刻独立游戏，引爆创意抄袭与版权风暴'
      || char(10) || char(10)
      || '据 Eurogamer 报道，前《守望先锋》职业选手、头部主播 Félix "xQc" Lengyel 近日在面向庞大观众群的直播中，直接借助生成式 AI 工具现场「Vibe Coding」克隆了独立游戏《Basement to the Sky》的核心玩法与界面。此举迅速在独立游戏开发者社区和玩家群体中引发强烈反弹，批评者指责头部流量人物利用 AI 零成本复刻小团队心血，正在践踏原创游戏生态。'
      || char(10) || char(10)
      || '深度观察：Vibe Coding（氛围编程）把从「看到一个好点子」到「跑出一个可玩原型」的门槛从数周压缩到了几十分钟，但这把双刃剑在独立游戏领域正引发最尖锐的伦理与版权摩擦。传统法律保护具体代码与美术素材，却往往难以保护游戏玩法机制本身（Game Mechanics）；过去高昂的研发与试错成本构成了独立团队的天然护城河，如今 AI 编程工具让拥有巨大流量的网红或商业机构可以瞬间「像素级致敬」一款刚冒头的小众爆款。如果没有行业自律与平台分发规则的及时介入，独立开发者的原创激励将面临严峻挤压。'
      || char(10) || char(10)
      || '讨论引导：当 AI 编程让任何人都能在几十分钟内复刻一款独立小游戏的核心玩法，你觉得这种「AI 现场克隆」属于技术演示自由，还是应当被平台与行业明确抵制的侵权行为？'
      || char(10) || char(10)
      || '#游戏开发 #VibeCoding #AI治理 #内容生态'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Eurogamer: https://www.eurogamer.net/xqc-generative-ai-clone-basement-to-the-sky',
    'https://assetsio.gnwcdn.com/basement-to-the-sky-screen-1.jpg?width=1200&height=630&fit=crop&enable=upscale&auto=webp',
    '[{"url":"https://assetsio.gnwcdn.com/basement-to-the-sky-screen-1.jpg?width=1200&height=630&fit=crop&enable=upscale&auto=webp","alt":"Eurogamer 报道主播 xQc 直播用 AI Vibe Coding 克隆独立游戏引发争议配图"}]',
    '["游戏开发","VibeCoding","AI治理","内容生态"]',
    'zh',
    0,
    0,
    '2026-12-28T06:19:00.000Z',
    '2026-12-28T06:19:00.000Z'
  ),
  (
    'trend_20261228_0600_vrchat_hits_all_time_steam_concurrent_peak_decade_after_launch',
    'official_trends',
    '上线近十年再创新高：VRChat 圣诞假期刷新 Steam 历史最高同时在线人数纪录'
      || char(10) || char(10)
      || '据 PC Gamer 报道，发布已近十年的虚拟社交平台 VRChat 在 2026 年岁末假期再次打破自身在 Steam 平台的历史同时在线人数峰值纪录。在众多大厂重金押注的「元宇宙」项目相继退潮的背景下，VRChat 依靠高度活跃的 UGC 创作者社区、跨设备桌面与 VR 兼容以及年末线上聚会文化，持续展现出惊人的长尾生命力。'
      || char(10) || char(10)
      || '深度观察：VRChat 跨越近十年周期依然能不断刷新在线峰值，给所有做社区和互动产品的人上了一堂生动的架构与生态课。大厂主导的封闭式元宇宙往往死于「自上而下定义场景、缺乏真实社交粘性」，而 VRChat 把世界构建权（SDK/Udon 脚本）、虚拟形象经济与亚文化社群完全交给用户，同时允许无 VR 头显的普通 PC 玩家无缝加入，大幅降低了社交破圈门槛。从后端工程视角看，支撑数十万并发用户在高度自定义脚本与实时空间音频房间中平稳跨年，其分布式实例调度与带宽成本控制同样是一场年终高可用大考。'
      || char(10) || char(10)
      || '讨论引导：大厂的元宇宙概念几乎销声匿迹，为什么像 VRChat 这样上线近十年的 UGC 虚拟社区反而越活越热闹？你觉得核心护城河是创作自由度还是纯粹的社交陪伴？'
      || char(10) || char(10)
      || '#游戏开发 #内容生态 #高可用架构 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- PC Gamer: https://www.pcgamer.com/games/vr/vrchat-hits-a-new-all-time-concurrent-player-count-peak-on-steam-for-the-holidays-nearly-a-decade-after-release/',
    'https://cdn.mos.cms.futurecdn.net/4sgVtbLV9VBukK9pLVFQDd-1920-80.png',
    '[{"url":"https://cdn.mos.cms.futurecdn.net/4sgVtbLV9VBukK9pLVFQDd-1920-80.png","alt":"PC Gamer 报道上线近十年的 VRChat 在假期刷新 Steam 历史最高同时在线人数纪录配图"}]',
    '["游戏开发","内容生态","高可用架构","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-28T06:20:00.000Z',
    '2026-12-28T06:20:00.000Z'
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
  'trend_20261228_0600_google_discovers_year_old_linux_anacron_backdoor',
  'trend_20261228_0600_arc_agi_3_benchmark_surges_to_99_9_with_gpt6_astra',
  'trend_20261228_0600_videolan_dav1d_160_av1_scheduler_40_percent_faster',
  'trend_20261228_0600_intel_crescent_island_d270_ai_gpu_china_orders',
  'trend_20261228_0600_credit_saison_unauthorized_access_builtin_id_leak',
  'trend_20261228_0600_sk_hynix_earmarks_10b_ai_memory_expansion',
  'trend_20261228_0600_unpatched_windows_smb_311_aes_gmac_nonce_reuse',
  'trend_20261228_0600_dutch_court_bans_meta_ray_ban_smart_glasses_sales',
  'trend_20261228_0600_korea_everyones_ai_public_service_commonsense_errors',
  'trend_20261228_0600_india_courts_deploy_ai_for_50m_case_backlog',
  'trend_20261228_0600_wall_street_2027_outlook_ai_hyperscalers_replace_mag7',
  'trend_20261228_0600_gmail_discontinuing_pop3_fetch_and_gmailify_jan_2027',
  'trend_20261228_0600_iphone_20_pro_rumored_wider_body_larger_battery',
  'trend_20261228_0600_google_releases_pixel_1_to_pixel_11_internal_blueprint_wallpapers',
  'trend_20261228_0600_apple_cheaper_mac_desktop_lineup_memory_crisis_debate',
  'trend_20261228_0600_iss_astronauts_year_end_spacewalk_replace_coolant_pump',
  'trend_20261228_0600_utah_rancher_1100_acres_solar_agrivoltaics_coexistence',
  'trend_20261228_0600_hong_kong_taxi_mandatory_encrypted_dashcam_cabin_recording',
  'trend_20261228_0600_streamer_xqc_ai_vibe_codes_indie_game_clone_backlash',
  'trend_20261228_0600_vrchat_hits_all_time_steam_concurrent_peak_decade_after_launch'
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
    'tt_20261228_0600_google_discovers_year_old_linux_anacron_backdoor',
    '2026-12-28:JP:google-discovers-year-old-linux-anacron-backdoor',
    'JP',
    'google-discovers-year-old-linux-anacron-backdoor',
    'google discovers year old backdoor in upstream linux anacron affecting debian ubuntu kali',
    'Linux',
    '1000+',
    1000,
    98,
    '[{"title":"Linuxの「Anacron」に1年前から仕込まれていたバックドアをGoogleが発見、Debian・Ubuntu・Kali Linuxに影響","url":"https://gigazine.net/news/20261228-year-old-backdoor-anacron/","source":"GIGAZINE","snippet":"Google security researchers disclosed a year-old backdoor disguised as a bug fix in upstream Linux Anacron since Dec 2025, impacting parts of Debian, Ubuntu, and Kali Linux."}]',
    'GIGAZINE',
    'published',
    'trend_20261228_0600_google_discovers_year_old_linux_anacron_backdoor',
    '2026-12-28T06:01:00.000Z',
    '2026-12-28T06:01:00.000Z',
    '2026-12-28T06:01:00.000Z'
  ),
  (
    'tt_20261228_0600_arc_agi_3_benchmark_surges_to_99_9_with_gpt6_astra',
    '2026-12-28:JP:arc-agi-3-benchmark-surges-to-99-9-with-gpt6-astra',
    'JP',
    'arc-agi-3-benchmark-surges-to-99-9-with-gpt6-astra',
    'arc agi 3 agent benchmark jumps from 0.5 percent to 99.9 percent with gpt 6 astra',
    '人工智能',
    '1000+',
    1000,
    97,
    '[{"title":"AIエージェントの問題解決能力をテストする「ARC-AGI-3」の結果が3月時点では0.5％しかなかったのに「GPT-6 Astra」で99.9％へと急上昇","url":"https://gigazine.net/news/20261228-arc-agi-3/","source":"GIGAZINE","snippet":"Scores on François Chollet''s ARC-AGI-3 interactive reasoning benchmark jumped from 0.5% in March 2026 to 99.9% with OpenAI''s GPT-6 Astra, sparking debate over benchmark saturation."}]',
    'GIGAZINE',
    'published',
    'trend_20261228_0600_arc_agi_3_benchmark_surges_to_99_9_with_gpt6_astra',
    '2026-12-28T06:02:00.000Z',
    '2026-12-28T06:02:00.000Z',
    '2026-12-28T06:02:00.000Z'
  ),
  (
    'tt_20261228_0600_videolan_dav1d_160_av1_scheduler_40_percent_faster',
    '2026-12-28:TW:videolan-dav1d-160-av1-scheduler-40-percent-faster',
    'TW',
    'videolan-dav1d-160-av1-scheduler-40-percent-faster',
    'videolan rewrites dav1d 1.6.0 av1 decoder thread scheduler for 40 percent speedup on 64 threads',
    '开源生态',
    '500+',
    500,
    96,
    '[{"title":"VideoLAN重寫AV1解碼器排程機制，64執行緒解碼速度提升4成","url":"https://www.ithome.com.tw/news/181701","source":"iThome","snippet":"VideoLAN releases dav1d 1.6.0 with a rewritten multithreaded scheduler that reduces lock contention, boosting 64-thread 1080p AV1 decoding speed by 40% and cutting peak memory usage by 6% to 17%."}]',
    'iThome',
    'published',
    'trend_20261228_0600_videolan_dav1d_160_av1_scheduler_40_percent_faster',
    '2026-12-28T06:03:00.000Z',
    '2026-12-28T06:03:00.000Z',
    '2026-12-28T06:03:00.000Z'
  ),
  (
    'tt_20261228_0600_intel_crescent_island_d270_ai_gpu_china_orders',
    '2026-12-28:US:intel-crescent-island-d270-ai-gpu-china-orders',
    'US',
    'intel-crescent-island-d270-ai-gpu-china-orders',
    'intel secures commitments for two million crescent island d270 ai gpus in china worth up to 22 billion',
    '英特尔',
    '1000+',
    1000,
    96,
    '[{"title":"Intel jumps on new Nvidia restrictions to secure big orders for its AI chips in China — two million Crescent Island D270 GPUs could be worth $20 billion","url":"https://www.techradar.com/pro/intel-jumps-on-new-nvidia-restrictions-to-secure-big-orders-for-its-ai-chips-in-china-two-million-crescent-island-d270-gpus-could-be-worth-usd20-billion","source":"TechRadar","snippet":"Intel reportedly secured commitments for more than two million Crescent Island D270 AI GPUs in China worth $16B-$22B amid tightened Nvidia export restrictions."}]',
    'TechRadar',
    'published',
    'trend_20261228_0600_intel_crescent_island_d270_ai_gpu_china_orders',
    '2026-12-28T06:04:00.000Z',
    '2026-12-28T06:04:00.000Z',
    '2026-12-28T06:04:00.000Z'
  ),
  (
    'tt_20261228_0600_credit_saison_unauthorized_access_builtin_id_leak',
    '2026-12-28:JP:credit-saison-unauthorized-access-builtin-id-leak',
    'JP',
    'credit-saison-unauthorized-access-builtin-id-leak',
    'credit saison unauthorized access via unrevoked built in id exposes customer tokens and logs',
    '数据泄露',
    '500+',
    500,
    95,
    '[{"title":"クレディセゾン、不正アクセスで顧客情報が一部漏えいか　「組み込みIDの無効化が完全ではなかった」","url":"https://www.itmedia.co.jp/news/article/2612/28/2000004453/","source":"ITmedia","snippet":"Credit Saison disclosed an internal monitoring system breach caused by an incompletely disabled built-in ID, exposing 5,919 service tokens and encrypted customer log records."}]',
    'ITmedia',
    'published',
    'trend_20261228_0600_credit_saison_unauthorized_access_builtin_id_leak',
    '2026-12-28T06:05:00.000Z',
    '2026-12-28T06:05:00.000Z',
    '2026-12-28T06:05:00.000Z'
  ),
  (
    'tt_20261228_0600_sk_hynix_earmarks_10b_ai_memory_expansion',
    '2026-12-28:GB:sk-hynix-earmarks-10b-ai-memory-expansion',
    'GB',
    'sk-hynix-earmarks-10b-ai-memory-expansion',
    'sk hynix earmarks 10 billion dollars for ai memory expansion amid tight supply',
    '半导体',
    '500+',
    500,
    94,
    '[{"title":"South Korean memory giant SK Hynix earmarks $10B for AI expansion","url":"https://www.theregister.com/systems/2026/12/24/south-korean-memory-giant-sk-hynix-earmarks-10b-for-ai-expansion/5318424","source":"The Register","snippet":"SK Hynix commits $10B to expand AI memory production capacity, though analysts warn relief for mainstream memory pricing remains three to five years away."}]',
    'The Register',
    'published',
    'trend_20261228_0600_sk_hynix_earmarks_10b_ai_memory_expansion',
    '2026-12-28T06:06:00.000Z',
    '2026-12-28T06:06:00.000Z',
    '2026-12-28T06:06:00.000Z'
  ),
  (
    'tt_20261228_0600_unpatched_windows_smb_311_aes_gmac_nonce_reuse',
    '2026-12-28:GB:unpatched-windows-smb-311-aes-gmac-nonce-reuse',
    'GB',
    'unpatched-windows-smb-311-aes-gmac-nonce-reuse',
    'microsoft warns of unpatched windows smb 3.1.1 aes gmac nonce reuse bug cve 2026 126983',
    '网络安全',
    '500+',
    500,
    95,
    '[{"title":"Apply mitigations now for this unpatched Windows SMB bug","url":"https://www.theregister.com/security/2026/12/24/apply-mitigations-now-for-this-unpatched-windows-smb-bug/5318418","source":"The Register","snippet":"Microsoft discloses unpatched Windows SMB 3.1.1 AES-GMAC nonce reuse flaw CVE-2026-126983 affecting Windows 11 and Server 2022/2025, urging immediate mitigations."}]',
    'The Register',
    'published',
    'trend_20261228_0600_unpatched_windows_smb_311_aes_gmac_nonce_reuse',
    '2026-12-28T06:07:00.000Z',
    '2026-12-28T06:07:00.000Z',
    '2026-12-28T06:07:00.000Z'
  ),
  (
    'tt_20261228_0600_dutch_court_bans_meta_ray_ban_smart_glasses_sales',
    '2026-12-28:GB:dutch-court-bans-meta-ray-ban-smart-glasses-sales',
    'GB',
    'dutch-court-bans-meta-ray-ban-smart-glasses-sales',
    'dutch court bans sales of ray ban meta smart glasses over privacy concerns',
    'Meta',
    '1000+',
    1000,
    95,
    '[{"title":"Dutch court bans Meta ''pervert glasses''","url":"https://www.theregister.com/personal-tech/2026/12/24/dutch-court-bans-meta-pervert-glasses/5318437","source":"The Register","snippet":"A Dutch court rules to ban sales of Ray-Ban Meta smart glasses in the Netherlands, spotlighting European legal and privacy pushback against inconspicuous camera-equipped AI wearables."}]',
    'The Register',
    'published',
    'trend_20261228_0600_dutch_court_bans_meta_ray_ban_smart_glasses_sales',
    '2026-12-28T06:08:00.000Z',
    '2026-12-28T06:08:00.000Z',
    '2026-12-28T06:08:00.000Z'
  ),
  (
    'tt_20261228_0600_korea_everyones_ai_public_service_commonsense_errors',
    '2026-12-28:HK:korea-everyones-ai-public-service-commonsense-errors',
    'HK',
    'korea-everyones-ai-public-service-commonsense-errors',
    'south korea everyones ai public service suffers commonsense errors skt kt kakao patch',
    '人工智能',
    '500+',
    500,
    94,
    '[{"title":"韓國全民 AI 上線後接連答錯常識題 3 個聯合體正補救","url":"https://unwire.hk/2026/12/28/korea-everyones-ai-errors/ai/","source":"Unwire.hk","snippet":"South Korea''s public AI platform ''Everyone''s AI'' drew criticism for commonsense mistakes after launch, prompting SKT, KT, and Kakao consortia to add targeted fine-tuning and premise checks."}]',
    'Unwire.hk',
    'published',
    'trend_20261228_0600_korea_everyones_ai_public_service_commonsense_errors',
    '2026-12-28T06:09:00.000Z',
    '2026-12-28T06:09:00.000Z',
    '2026-12-28T06:09:00.000Z'
  ),
  (
    'tt_20261228_0600_india_courts_deploy_ai_for_50m_case_backlog',
    '2026-12-28:TW:india-courts-deploy-ai-for-50m-case-backlog',
    'TW',
    'india-courts-deploy-ai-for-50m-case-backlog',
    'india courts turn to ai to tackle 50 million case backlog experts stress data transparency',
    'AI应用',
    '500+',
    500,
    93,
    '[{"title":"5,000 萬件積案要審 300 年！印度法院靠 AI 救效率，專家：資料透明是關鍵","url":"https://technews.tw/2026/12/28/india-ai-judicial-bottlenecks/","source":"TechNews","snippet":"Facing over 50 million pending cases that could take 300 years to clear, Indian courts are adopting AI tools for transcription and research while experts warn transparency is essential."}]',
    'TechNews',
    'published',
    'trend_20261228_0600_india_courts_deploy_ai_for_50m_case_backlog',
    '2026-12-28T06:10:00.000Z',
    '2026-12-28T06:10:00.000Z',
    '2026-12-28T06:10:00.000Z'
  ),
  (
    'tt_20261228_0600_wall_street_2027_outlook_ai_hyperscalers_replace_mag7',
    '2026-12-28:TW:wall-street-2027-outlook-ai-hyperscalers-replace-mag7',
    'TW',
    'wall-street-2027-outlook-ai-hyperscalers-replace-mag7',
    'wall street 2027 tech outlook shifts from magnificent seven to ai hyperscalers',
    '云计算',
    '500+',
    500,
    93,
    '[{"title":"七巨頭光環褪去，華爾街 2027 年看好「AI 超大規模雲端業者」","url":"https://finance.technews.tw/2026/12/28/wall-street-crowns-ai-giants-as-techs-2027-champs/","source":"TechNews","snippet":"As 2026 closes, Wall Street''s 2027 outlooks pivot away from the Magnificent Seven label toward AI hyperscalers with cloud distribution and monetization scale."}]',
    'TechNews',
    'published',
    'trend_20261228_0600_wall_street_2027_outlook_ai_hyperscalers_replace_mag7',
    '2026-12-28T06:11:00.000Z',
    '2026-12-28T06:11:00.000Z',
    '2026-12-28T06:11:00.000Z'
  ),
  (
    'tt_20261228_0600_gmail_discontinuing_pop3_fetch_and_gmailify_jan_2027',
    '2026-12-28:US:gmail-discontinuing-pop3-fetch-and-gmailify-jan-2027',
    'US',
    'gmail-discontinuing-pop3-fetch-and-gmailify-jan-2027',
    'google gmail discontinuing two third party email fetching features in january 2027',
    'Google',
    '1000+',
    1000,
    94,
    '[{"title":"Gmail to Lose Two Features in January","url":"https://www.macrumors.com/2026/12/27/gmail-to-lose-two-features/","source":"MacRumors","snippet":"Google will discontinue two Gmail features in January 2027 that import and organize mail from external providers, including web-based POP3 fetching."}]',
    'MacRumors',
    'published',
    'trend_20261228_0600_gmail_discontinuing_pop3_fetch_and_gmailify_jan_2027',
    '2026-12-28T06:12:00.000Z',
    '2026-12-28T06:12:00.000Z',
    '2026-12-28T06:12:00.000Z'
  ),
  (
    'tt_20261228_0600_iphone_20_pro_rumored_wider_body_larger_battery',
    '2026-12-28:US:iphone-20-pro-rumored-wider-body-larger-battery',
    'US',
    'iphone-20-pro-rumored-wider-body-larger-battery',
    'iphone 20 pro models rumored to be wider with larger batteries',
    '苹果',
    '1000+',
    1000,
    93,
    '[{"title":"iPhone 20 Pro Models Rumored to Be Wider With Bigger Batteries","url":"https://www.macrumors.com/2026/12/27/iphone-20-pro-to-be-wider-with-bigger-battery/","source":"MacRumors","snippet":"Leaker Fixed Focus Digital claims Apple''s 20th-anniversary iPhone 20 Pro and Pro Max will adopt slightly wider bodies to accommodate larger batteries."}]',
    'MacRumors',
    'published',
    'trend_20261228_0600_iphone_20_pro_rumored_wider_body_larger_battery',
    '2026-12-28T06:13:00.000Z',
    '2026-12-28T06:13:00.000Z',
    '2026-12-28T06:13:00.000Z'
  ),
  (
    'tt_20261228_0600_google_releases_pixel_1_to_pixel_11_internal_blueprint_wallpapers',
    '2026-12-28:TW:google-releases-pixel-1-to-pixel-11-internal-blueprint-wallpapers',
    'TW',
    'google-releases-pixel-1-to-pixel-11-internal-blueprint-wallpapers',
    'google releases official internal blueprint wallpapers from original pixel to pixel 11',
    'Google',
    '500+',
    500,
    92,
    '[{"title":"Google 公開初代至 Pixel 11 官方內部線稿桌布，見證元件排列愈趨密集","url":"https://technews.tw/2026/12/28/from-the-og-pixel-to-pixel-11-googles-official-wallpapers-show-whats-inside-your-phone/","source":"TechNews","snippet":"Google Japan published official internal blueprint wallpapers spanning the original Pixel through Pixel 11, illustrating a decade of denser smartphone hardware engineering."}]',
    'TechNews',
    'published',
    'trend_20261228_0600_google_releases_pixel_1_to_pixel_11_internal_blueprint_wallpapers',
    '2026-12-28T06:14:00.000Z',
    '2026-12-28T06:14:00.000Z',
    '2026-12-28T06:14:00.000Z'
  ),
  (
    'tt_20261228_0600_apple_cheaper_mac_desktop_lineup_memory_crisis_debate',
    '2026-12-28:US:apple-cheaper-mac-desktop-lineup-memory-crisis-debate',
    'US',
    'apple-cheaper-mac-desktop-lineup-memory-crisis-debate',
    'is there room in apple mac desktop lineup for an even cheaper entry model amid memory crisis',
    '苹果',
    '500+',
    500,
    92,
    '[{"title":"Is there room in the Mac desktop lineup for an even cheaper model?","url":"https://9to5mac.com/2026/12/27/should-apple-consider-making-an-even-cheaper-mac-desktop-mac-neo/","source":"9to5Mac","snippet":"9to5Mac examines whether rising memory costs on newer M6 Mac mini models create room for an even more affordable entry-level Mac desktop in Apple''s lineup."}]',
    '9to5Mac',
    'published',
    'trend_20261228_0600_apple_cheaper_mac_desktop_lineup_memory_crisis_debate',
    '2026-12-28T06:15:00.000Z',
    '2026-12-28T06:15:00.000Z',
    '2026-12-28T06:15:00.000Z'
  ),
  (
    'tt_20261228_0600_iss_astronauts_year_end_spacewalk_replace_coolant_pump',
    '2026-12-28:US:iss-astronauts-year-end-spacewalk-replace-coolant-pump',
    'US',
    'iss-astronauts-year-end-spacewalk-replace-coolant-pump',
    'iss astronauts remove and replace failed coolant pump module during year end spacewalk',
    '商业航天',
    '500+',
    500,
    93,
    '[{"title":"Astronauts remove and replace failed coolant pump module on ISS spacewalk","url":"https://www.space.com/space-exploration/international-space-station/watch-2-astronauts-take-a-year-end-spacewalk-to-repair-vital-iss-cooling-system-today","source":"Space.com","snippet":"Two ISS astronauts completed a Dec. 27, 2026 year-end spacewalk to remove and replace a failed external coolant pump module vital to the station''s thermal control system."}]',
    'Space.com',
    'published',
    'trend_20261228_0600_iss_astronauts_year_end_spacewalk_replace_coolant_pump',
    '2026-12-28T06:16:00.000Z',
    '2026-12-28T06:16:00.000Z',
    '2026-12-28T06:16:00.000Z'
  ),
  (
    'tt_20261228_0600_utah_rancher_1100_acres_solar_agrivoltaics_coexistence',
    '2026-12-28:US:utah-rancher-1100-acres-solar-agrivoltaics-coexistence',
    'US',
    'utah-rancher-1100-acres-solar-agrivoltaics-coexistence',
    'utah fourth generation rancher leases 1100 acres for solar power proving farming and energy coexist',
    '绿色能源',
    '500+',
    500,
    91,
    '[{"title":"The future CAN coexist with farming: Utah rancher leases 1,100 acres and cashes in","url":"https://electrek.co/2026/12/27/the-future-can-coexist-with-farming-utah-rancher-leases-1100-acres-and-cashes-in/","source":"Electrek","snippet":"A fourth-generation Utah rancher leased 1,100 acres for utility-scale solar generation, calling it the most profitable part of the ranch while preserving surrounding agricultural operations."}]',
    'Electrek',
    'published',
    'trend_20261228_0600_utah_rancher_1100_acres_solar_agrivoltaics_coexistence',
    '2026-12-28T06:17:00.000Z',
    '2026-12-28T06:17:00.000Z',
    '2026-12-28T06:17:00.000Z'
  ),
  (
    'tt_20261228_0600_hong_kong_taxi_mandatory_encrypted_dashcam_cabin_recording',
    '2026-12-28:HK:hong-kong-taxi-mandatory-encrypted-dashcam-cabin-recording',
    'HK',
    'hong-kong-taxi-mandatory-encrypted-dashcam-cabin-recording',
    'hong kong mandates encrypted cabin dashcam audio video recording for taxi renewals starting dec 28',
    '数字政务',
    '1000+',
    1000,
    94,
    '[{"title":"12 月 28 日起的士續牌年檢須裝行車記錄系統 車廂將錄影錄音","url":"https://unwire.hk/2026/12/28/hk-taxi-dashcam/hottopic/spotlight/","source":"Unwire.hk","snippet":"Starting Dec. 28, 2026, Hong Kong taxis renewing licenses must install Transport Department-approved encrypted cabin audio/video recording systems with automatic 30-day deletion."}]',
    'Unwire.hk',
    'published',
    'trend_20261228_0600_hong_kong_taxi_mandatory_encrypted_dashcam_cabin_recording',
    '2026-12-28T06:18:00.000Z',
    '2026-12-28T06:18:00.000Z',
    '2026-12-28T06:18:00.000Z'
  ),
  (
    'tt_20261228_0600_streamer_xqc_ai_vibe_codes_indie_game_clone_backlash',
    '2026-12-28:GB:streamer-xqc-ai-vibe-codes-indie-game-clone-backlash',
    'GB',
    'streamer-xqc-ai-vibe-codes-indie-game-clone-backlash',
    'backlash erupts as streamer xqc ai vibe codes clone of indie game live on camera',
    '游戏开发',
    '1000+',
    1000,
    94,
    '[{"title":"Backlash erupts as popular streamer xQc AI-clones indie game live on camera","url":"https://www.eurogamer.net/xqc-generative-ai-clone-basement-to-the-sky","source":"Eurogamer","snippet":"Top streamer xQc drew widespread backlash from indie developers and gamers after live-streaming an AI ''vibe-coded'' clone of indie game Basement to the Sky."}]',
    'Eurogamer',
    'published',
    'trend_20261228_0600_streamer_xqc_ai_vibe_codes_indie_game_clone_backlash',
    '2026-12-28T06:19:00.000Z',
    '2026-12-28T06:19:00.000Z',
    '2026-12-28T06:19:00.000Z'
  ),
  (
    'tt_20261228_0600_vrchat_hits_all_time_steam_concurrent_peak_decade_after_launch',
    '2026-12-28:US:vrchat-hits-all-time-steam-concurrent-peak-decade-after-launch',
    'US',
    'vrchat-hits-all-time-steam-concurrent-peak-decade-after-launch',
    'vrchat hits new all time concurrent player count peak on steam nearly a decade after launch',
    '游戏开发',
    '500+',
    500,
    92,
    '[{"title":"VRChat hits a new all-time concurrent player count peak on Steam for the holidays, nearly a decade after release","url":"https://www.pcgamer.com/games/vr/vrchat-hits-a-new-all-time-concurrent-player-count-peak-on-steam-for-the-holidays-nearly-a-decade-after-release/","source":"PC Gamer","snippet":"Nearly ten years after launch, VRChat broke its all-time Steam concurrent player record during the 2026 holidays, underscoring durable UGC virtual community demand."}]',
    'PC Gamer',
    'published',
    'trend_20261228_0600_vrchat_hits_all_time_steam_concurrent_peak_decade_after_launch',
    '2026-12-28T06:20:00.000Z',
    '2026-12-28T06:20:00.000Z',
    '2026-12-28T06:20:00.000Z'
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
