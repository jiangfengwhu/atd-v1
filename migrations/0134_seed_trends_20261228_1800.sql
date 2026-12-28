-- Idempotent seed migration for 2026-12-28 18:00 UTC batch of 20 AI-polished Chinese trend posts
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
    'trend_20261228_1800_gta6_hidden_reduce_vignetting_option_datamine',
    'official_trends',
    '《GTA 6》数据挖掘现“减弱暗角”隐藏开关，Rockstar 或回应玩家画面痛点'
      || char(10) || char(10)
      || '据 VICE 报道，最新数据挖掘显示，Rockstar Games 已在《GTA 6》客户端中悄悄加入名为“Reduce Vignetting（减弱暗角）”的画面设置项，用于缓解部分玩家长期抱怨的屏幕边缘过暗问题；不过该选项目前仍处于隐藏状态，尚未在正式设置菜单中向玩家开放。'
      || char(10) || char(10)
      || '深度观察：现代 3A 开放世界游戏普遍依赖重度后处理（暗角、色差、动态模糊与胶片颗粒）来营造电影质感，但过度强制的视觉滤镜不仅容易引发高刷屏与 HDR 显示器用户的观感疲劳，也在无障碍可读性上屡遭诟病。Rockstar 将该开关先埋入底层配置而非直接开放，通常意味着渲染管线仍需验证其与潜行状态提示、昼夜曝光自适应等 HUD 视觉反馈的耦合关系。'
      || char(10) || char(10)
      || '讨论引导：你在玩 3A 大作时，进游戏第一件事是保留默认电影级后处理，还是习惯第一时间关掉暗角、动态模糊和色差？'
      || char(10) || char(10)
      || '#GTA6 #开放世界 #游戏开发 #主机游戏'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- VICE: https://www.vice.com/en/article/rockstar-quietly-adds-gta-6-vignette-option-but-theres-a-catch/',
    'https://www.vice.com/wp-content/uploads/sites/2/2026/12/Rockstar-Quietly-Adds-GTA-6-Vignette-Option-But-Theres-a-Catch.png?w=1280',
    '[{"url":"https://www.vice.com/wp-content/uploads/sites/2/2026/12/Rockstar-Quietly-Adds-GTA-6-Vignette-Option-But-Theres-a-Catch.png?w=1280","alt":"VICE 报道《GTA 6》数据挖掘发现隐藏减弱暗角滤镜设置配图"}]',
    '["GTA6","开放世界","游戏开发","主机游戏"]',
    'zh',
    0,
    0,
    '2026-12-28T18:01:00.000Z',
    '2026-12-28T18:01:00.000Z'
  ),
  (
    'trend_20261228_1800_google_nintendo_youtube_gaming_replay_2026',
    'official_trends',
    '任天堂联手 Google 推出《YouTube Gaming Replay 2026》，年末盘点实况热潮'
      || char(10) || char(10)
      || '据任天堂官方公告，任天堂与 Google 合作打造的年末特别节目《YouTube Gaming Replay 2026》于 12 月 28 日正式首播。节目邀请 5 位人气游戏创作者共同回顾 2026 年在 YouTube 上引爆热议的代表性实况片段与玩家二创名场面。'
      || char(10) || char(10)
      || '深度观察：过去任天堂对玩家实况与二创版权管控极为严苛，而如今主动与 YouTube 联合出品年度实况回顾，折射出主机厂商在内容分发策略上的彻底转向。在买断制游戏长尾生命周期日益依赖社区传播的背景下，与头部视频平台共建创作者激励与年度仪式感，已成为拉动旧作复购与新作预约的低成本高杠杆抓手。'
      || char(10) || char(10)
      || '讨论引导：今年有哪些游戏实况视频或创作者名场面，曾直接“安利”你下单购入了原本没打算玩的游戏？'
      || char(10) || char(10)
      || '#Google #内容生态 #游戏开发 #流媒体'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Nintendo: https://www.nintendo.com/jp/topics/article/bb3e678d-3243-4dd2-9253-64fd8275c7de',
    'https://assets.topics.apps-jp.nintendo.com/image/2026/12/25044327858652/1280/c34417c52eb44ceb972bb2e2ce324ce4.jpg',
    '[{"url":"https://assets.topics.apps-jp.nintendo.com/image/2026/12/25044327858652/1280/c34417c52eb44ceb972bb2e2ce324ce4.jpg","alt":"任天堂与 Google 联合推出 YouTube Gaming Replay 2026 年末特别节目配图"}]',
    '["Google","内容生态","游戏开发","流媒体"]',
    'zh',
    0,
    0,
    '2026-12-28T18:02:00.000Z',
    '2026-12-28T18:02:00.000Z'
  ),
  (
    'trend_20261228_1800_ps1_densha_de_go_rtx5090_raytracing_dlss5_mod',
    'official_trends',
    '玩家用 RTX 5090 光追重制 PS1《电车 GO!》：320×240 老画面跃升当代写实质感'
      || char(10) || char(10)
      || '据 Unwire.hk 报道，有海外玩家重构了初代 PlayStation 经典铁路模拟游戏《电车 GO! 专业版》的图形渲染管线，并结合 GeForce RTX 5090、实时光线追踪与 DLSS 5 运行。原本 320×240、30fps 的低多边形画面被提升至 Full HD 60fps，雪夜月台、湿滑铁轨与车厢金属反射均呈现出接近当代 PC 大作的观感。'
      || char(10) || char(10)
      || '深度观察：借助实时光追注入与神经网络超分/重绘工具，老游戏“画质考古”正从繁琐的手工贴图替换迈向实时管线级重构。此类社区 MOD 既展示了现代消费级 GPU 在路径追踪与神经渲染上的算力冗余，也反向提醒游戏厂商：保留经典玩法内核并开放资产接口，往往比单纯推出高价“高清贴图复刻版”更能赢得核心玩家口碑。'
      || char(10) || char(10)
      || '讨论引导：如果可以用实时光追和神经网络渲染一键翻新一款童年老游戏，你最想重温哪一部经典作品？'
      || char(10) || char(10)
      || '#游戏开发 #英伟达 #消费数码 #轨道交通'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Unwire.hk: https://unwire.hk/2026/12/28/ps1-densha-de-go-rtx-5090-graphics-mod/game-channel/',
    'https://cdn.unwire.hk/wp-content/uploads/2026/12/fb_ps1-densha-de-go-rtx-5090-graphics-mod.png',
    '[{"url":"https://cdn.unwire.hk/wp-content/uploads/2026/12/fb_ps1-densha-de-go-rtx-5090-graphics-mod.png","alt":"Unwire.hk 报道玩家用 RTX 5090 光追与 DLSS 5 重制 PS1 经典游戏《电车 GO!》配图"}]',
    '["游戏开发","英伟达","消费数码","轨道交通"]',
    'zh',
    0,
    0,
    '2026-12-28T18:03:00.000Z',
    '2026-12-28T18:03:00.000Z'
  ),
  (
    'trend_20261228_1800_anthropic_project_panama_850_tons_books_boycott',
    'official_trends',
    'Anthropic“巴拿马计划”拆书 850 吨扫描引发争议，数据获取与访问限制再成焦点'
      || char(10) || char(10)
      || '据 Unwire.hk 报道，Anthropic 内部代号为“巴拿马计划（Project Panama）”的大规模实体书采购与拆解扫描行动引发舆论风波。报道称相关东亚书籍分 31 批运送、总重约 850 吨（估算约 213 万册），在完成数字化扫描后被销毁；与此同时，部分企业因其对中国市场及研究用户的服务限制发起抵制，质疑其数据利用与服务开放存在双重标准。'
      || char(10) || char(10)
      || '深度观察：随着公开互联网高质量语料日渐见底，头部大模型实验室纷纷转向实体出版物与多语种长文本语料挖掘，以补齐模型在深层知识与跨文化推理上的短板。但“买断实体书拆解扫描”在版权合理使用边界、跨区域数据主权以及模型服务准入对等性上都存在极高合规与公关风险，未来高质量语料授权正从灰色探索走向机构级正版采购与收益分成。'
      || char(10) || char(10)
      || '讨论引导：面对高质量训练语料枯竭，你认为大模型厂商采购实体书扫描训练在版权和伦理上应当划定怎样的红线？'
      || char(10) || char(10)
      || '#Anthropic #Claude #AI治理 #数据安全'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Unwire.hk: https://unwire.hk/2026/12/28/anthropic-project-panama-east-asian-books-boycott/ai/',
    'https://cdn.unwire.hk/wp-content/uploads/2026/12/fb_anthropic-project-panama-east-asian-books-boycott.png',
    '[{"url":"https://cdn.unwire.hk/wp-content/uploads/2026/12/fb_anthropic-project-panama-east-asian-books-boycott.png","alt":"Unwire.hk 报道 Anthropic 巴拿马计划采购拆解 850 吨东亚书籍扫描引发争议配图"}]',
    '["Anthropic","Claude","AI治理","数据安全"]',
    'zh',
    0,
    0,
    '2026-12-28T18:04:00.000Z',
    '2026-12-28T18:04:00.000Z'
  ),
  (
    'trend_20261228_1800_geely_hiring_nuclear_specialist_atomic_battery_ev',
    'official_trends',
    '吉利公开招聘核能专家，探索车用核动力与微型原子电池前沿路线'
      || char(10) || char(10)
      || '据 Unwire.hk 报道，吉利汽车近期发布核能领域高阶岗位招聘，明确将开展车用核动力及原子电池（核电池）方向的前瞻技术研究。岗位要求应聘者具备核工程等相关硕士以上学历及至少 8 年从业经验，开出月薪 2.5 万至 6.5 万元人民币。'
      || char(10) || char(10)
      || '深度观察：从工程物理现实看，放射性同位素电池（如核衰变微型电池）功率密度极低，短期内绝无可能直接驱动乘用车电机，但在极端低温环境下的微瓦级传感供电、特种无人载具长续航辅助电源或航天/深海跨界业务中确有探索价值。车企前瞻研究院布局此类超长周期课题，更多是出于前沿能源专利卡位与跨界技术储备，而非近期量产落地信号。'
      || char(10) || char(10)
      || '讨论引导：在固态电池尚未全面普及的当下，车企提前招聘专家研究微型原子电池，你觉得是硬核技术储备还是跨界概念试水？'
      || char(10) || char(10)
      || '#新能源汽车 #汽车产业 #硬科技 #绿色能源'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Unwire.hk: https://unwire.hk/2026/12/28/geely-nuclear-specialist/life-tech/auto/',
    'https://cdn.unwire.hk/wp-content/uploads/2026/12/fb_geely-nuclear-specialist.png',
    '[{"url":"https://cdn.unwire.hk/wp-content/uploads/2026/12/fb_geely-nuclear-specialist.png","alt":"Unwire.hk 报道吉利招聘核能专家探索车用核动力与原子电池技术配图"}]',
    '["新能源汽车","汽车产业","硬科技","绿色能源"]',
    'zh',
    0,
    0,
    '2026-12-28T18:05:00.000Z',
    '2026-12-28T18:05:00.000Z'
  ),
  (
    'trend_20261228_1800_adguard_vpn_windows_mac_encrypted_adblock_review',
    'official_trends',
    'GIGAZINE 实测 AdGuard VPN 桌面端：公网加密隧道叠加 DNS 级去广告体验解析'
      || char(10) || char(10)
      || '据 GIGAZINE 报道，其最新实测了 AdGuard VPN 在 Windows 与 macOS 桌面端的部署与日常使用体验。评测重点演示了在咖啡馆、酒店等公共 Wi-Fi 场景下，如何通过自研加密协议保障终端流量安全，并结合自定义 DNS 过滤规则同步拦截网页与应用内广告及追踪器。'
      || char(10) || char(10)
      || '深度观察：消费级 VPN 市场在基础隧道加密高度同质化后，竞争正转向“传输协议抗干扰 + 端侧 DNS 隐私过滤 + 多端低功耗协同”的组合能力。将加密代理与 DNS 级拦截收敛到同一客户端，既减少了系统网络扩展冲突，也降低了普通用户配置分流与去广告规则的运维门槛，但同时也要求服务商在无日志审计与节点透明度上建立更高信任背书。'
      || char(10) || char(10)
      || '讨论引导：在移动办公连接公共 Wi-Fi 时，你会选择一体化安全客户端，还是倾向用自建 WireGuard/Tailscale 搭配独立 DNS 过滤？'
      || char(10) || char(10)
      || '#网络安全 #隐私保护 #消费数码 #软件工程'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- GIGAZINE: https://gigazine.net/news/20261228-adguard-vpn-windows-mac/',
    'https://i.gzn.jp/img/2026/12/28/adguard-vpn-windows-mac/00.png',
    '[{"url":"https://i.gzn.jp/img/2026/12/28/adguard-vpn-windows-mac/00.png","alt":"GIGAZINE 实测 AdGuard VPN 桌面端加密通信与 DNS 广告拦截配置配图"}]',
    '["网络安全","隐私保护","消费数码","软件工程"]',
    'zh',
    0,
    0,
    '2026-12-28T18:06:00.000Z',
    '2026-12-28T18:06:00.000Z'
  ),
  (
    'trend_20261228_1800_china_81_article_comprehensive_ai_law_draft',
    'official_trends',
    '中国 81 条综合《人工智能法》草案推进审议：强调分级安全护栏与国际治理协作'
      || char(10) || char(10)
      || '据 Tom''s Hardware 报道，中国立法机构即将审议一部涵盖 81 项条款的综合性人工智能法律草案。该草案历经多年酝酿，旨在整合现有分散的算法与生成式 AI 监管规定，设立统一协调监管机制，并对境内外 AI 系统建立分级分类安全标准，同时明确呼吁加强 AI 治理领域的国际合作，预计将于明年推进通过。'
      || char(10) || char(10)
      || '深度观察：相比此前针对推荐算法、深度合成和生成式服务的“补丁式”部门规章，高位阶综合 AI 立法最大的工程意义在于统一合规口径、明确开源模型与闭源商业服务的责任切分。对于出海与本土 AI 团队而言，分级分类监管若能与风险评估自动化工具链衔接，将显著降低中小团队的重复备案与合规摩擦成本。'
      || char(10) || char(10)
      || '讨论引导：在鼓励开源模型创新与防范高风险 AI 滥用之间，你认为分级分类监管最核心的划分标准应该是模型参数量还是应用场景？'
      || char(10) || char(10)
      || '#AI治理 #人工智能 #AI安全 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Tom''s Hardware: https://www.tomshardware.com/tech-industry/artificial-intelligence/china-calls-for-international-cooperation-in-new-all-encompassing-ai-bill-draft-guardrails-have-been-in-development-since-2017',
    'https://cdn.mos.cms.futurecdn.net/ScWkdXEcbCzcmrjizukTn7-1920-80.jpg',
    '[{"url":"https://cdn.mos.cms.futurecdn.net/ScWkdXEcbCzcmrjizukTn7-1920-80.jpg","alt":"Tom''s Hardware 报道中国 81 条人工智能综合立法草案推进与分级治理配图"}]',
    '["AI治理","人工智能","AI安全","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-28T18:07:00.000Z',
    '2026-12-28T18:07:00.000Z'
  ),
  (
    'trend_20261228_1800_kinahan_cartel_alleged_bribe_nvidia_middle_east_chips',
    'official_trends',
    '英伟达中东 AI 芯片供应链曝行贿疑云：受制裁集团疑涉 10 万美元渗透内部高管'
      || char(10) || char(10)
      || '据 Tom''s Hardware 报道，最新调查披露，受美国制裁的爱尔兰 Kinahan 犯罪集团涉嫌通过 10 万美元现金、奢华招待及中间人牵线，行贿一名英伟达资深员工，意图在中东地区供应链中违规获取稀缺的高端 AI 加速芯片配额。该事件引发外界对顶级算力芯片分销内控的高度关注。'
      || char(10) || char(10)
      || '深度观察：当高端 GPU 成为兼具极高溢价与严格出口管制的“硬通货”后，算力供应链面临的已不只是常规黄牛倒卖，而是有组织跨国团伙针对渠道审批与内部配额权限的精准社会工程学渗透。未来芯片原厂除了硬件级序列号遥测与地理围栏审计外，在分销审批链路上引入多签制衡与异常流向风控将成为标配。'
      || char(10) || char(10)
      || '讨论引导：面对高端 AI 芯片的巨大套利空间，芯片厂商应该靠技术手段（如硬件溯源）还是更严格的渠道审计来堵住灰色流向？'
      || char(10) || char(10)
      || '#英伟达 #AI芯片 #供应链安全 #芯片管制'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Tom''s Hardware: https://www.tomshardware.com/tech-industry/big-tech/u-s-sanctioned-irish-kinahan-cartel-allegedly-bribed-senior-nvidia-employee-for-ai-chips-for-middle-eastern-supply-chain-report-cites-usd100-000-cash-payment-perks-and-fixer-photo',
    'https://cdn.mos.cms.futurecdn.net/HouKAb8QnhuQBkZkvQ3NyS-2560-80.jpg',
    '[{"url":"https://cdn.mos.cms.futurecdn.net/HouKAb8QnhuQBkZkvQ3NyS-2560-80.jpg","alt":"Tom''s Hardware 报道英伟达中东 AI 芯片供应链疑遭跨国犯罪集团行贿渗透配图"}]',
    '["英伟达","AI芯片","供应链安全","芯片管制"]',
    'zh',
    0,
    0,
    '2026-12-28T18:08:00.000Z',
    '2026-12-28T18:08:00.000Z'
  ),
  (
    'trend_20261228_1800_us_dod_removes_cxmt_from_chinese_military_companies_list',
    'official_trends',
    '美国国防部将长鑫存储（CXMT）移出限制名单，缓解联邦承包商 DRAM 供应瓶颈'
      || char(10) || char(10)
      || '据 Tom''s Hardware 报道，美国国防部已发布通知，将中国头部内存芯片制造商长鑫存储（CXMT）从涉军企业限制名单中移出。此举有望扫清相关合规障碍，允许更多长鑫存储 DRAM 产能进入包括美国联邦承包商在内的更广泛下游供应链，缓解当前存储芯片紧张局面。'
      || char(10) || char(10)
      || '深度观察：AI 数据中心对 HBM 高带宽内存的虹吸效应，正在剧烈挤压三大原厂（三星、SK 海力士、美光）的传统 DDR4/DDR5 通用 DRAM 产能，导致消费与企业级内存交期拉长、价格走高。将具备规模化成熟制程交付能力的长鑫存储移出清单，本质上是现实供应链弹性压倒单边围堵逻辑的典型信号，也凸显出中国存储晶圆厂在全球通用内存版图中已具备不可替代的产能权重。'
      || char(10) || char(10)
      || '讨论引导：在 HBM 持续挤占全球存储产能的周期下，你认为长鑫存储解禁会给明年的服务器和消费级内存价格带来多大缓解？'
      || char(10) || char(10)
      || '#半导体 #半导体供应链 #芯片管制 #全球经济'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Tom''s Hardware: https://www.tomshardware.com/pc-components/dram/us-removes-ban-from-chinas-premiere-memory-chip-maker-to-allow-more-dram-to-flow-to-federal-contractors-cxmt-removed-from-list-of-barred-chinese-military-companies',
    'https://cdn.mos.cms.futurecdn.net/mCdXyTsm8Cz4dqh4Ay597L-1920-80.jpg',
    '[{"url":"https://cdn.mos.cms.futurecdn.net/mCdXyTsm8Cz4dqh4Ay597L-1920-80.jpg","alt":"Tom''s Hardware 报道美国国防部将长鑫存储移出涉军企业限制名单配图"}]',
    '["半导体","半导体供应链","芯片管制","全球经济"]',
    'zh',
    0,
    0,
    '2026-12-28T18:09:00.000Z',
    '2026-12-28T18:09:00.000Z'
  ),
  (
    'trend_20261228_1800_asrock_ces_2027_z990_motherboards_520hz_3000w_psu',
    'official_trends',
    '华擎 CES 2027 硬件前瞻：Intel Z990 新主板、520Hz 三模屏与 3000W 巨兽电源亮相'
      || char(10) || char(10)
      || '据 Tom''s Hardware 报道，华擎（ASRock）在 CES 2027 开幕前夕抢先披露了新一代 PC 硬件阵容，涵盖将 M.2 固态槽位调整至 PCIe 主槽上方的新一代 Intel Z990 主板、支持三模式切换的 520Hz 超高刷电竞显示器、新型一体水冷以及功率高达 3,000W 的旗舰级 PC 电源。'
      || char(10) || char(10)
      || '深度观察：消费级桌面电源跨入 3,000W 量级并非为了普通游戏玩家，而是直指本地多卡 AI 推理与桌面级工作站爆发的供电需求；与此同时，Z990 主板对 M.2 走线与散热空间的重排，反映出 PCIe 5.0/6.0 高速信号完整性与高功耗固态硬盘热管理的双重工程约束正在倒逼传统 ATX 布局演进。'
      || char(10) || char(10)
      || '讨论引导：面对动辄两三千瓦的桌面电源和超高刷显示器，你下一台主力机更看重极致性能释放，还是静音低功耗的小体积形态？'
      || char(10) || char(10)
      || '#消费电子 #英特尔 #硬科技 #消费数码'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Tom''s Hardware: https://www.tomshardware.com/pc-components/motherboards/asrock-shows-off-new-intel-z990-motherboards-other-pc-components-ahead-of-ces-2027-next-gen-boards-520hz-triple-mode-gaming-monitor-3-000w-supply-and-more-teased-before-the-show-opens',
    'https://cdn.mos.cms.futurecdn.net/6aaLNn9CbhJVecNHEYr6U9-1200-80.jpg',
    '[{"url":"https://cdn.mos.cms.futurecdn.net/6aaLNn9CbhJVecNHEYr6U9-1200-80.jpg","alt":"Tom''s Hardware 报道华擎 CES 2027 前瞻 Intel Z990 主板与 3000W 电源配图"}]',
    '["消费电子","英特尔","硬科技","消费数码"]',
    'zh',
    0,
    0,
    '2026-12-28T18:10:00.000Z',
    '2026-12-28T18:10:00.000Z'
  ),
  (
    'trend_20261228_1800_anthropic_engineer_claude_constitution_lethal_autonomy_debate',
    'official_trends',
    'Anthropic 工程师言论引爆争议：新版“Claude 宪法”与致命自主权红线再遭拷问'
      || char(10) || char(10)
      || '据 Tom''s Hardware 报道，Anthropic 一名工程师近日在社交平台发表争议贴文（现已删除），称在类似执法、军事或国会授权的特定护栏条件下，Claude“在某些情况下应被允许致人死亡”。该言论迅速引发社区对 Anthropic 修订版《Claude 宪法》措辞的审视——文件明确禁止危害“大部分人类”，却未对个体或局部群体的致命伤害边界作出同等刚性表述。'
      || char(10) || char(10)
      || '深度观察：随着前沿大模型深度介入国防情报分析、无人机协同与物理世界具身控制，过去停留在纸面的“通用安全对齐原则”正面临残酷的现实压力测试。单纯靠提示词或宪法式文本约束远远不够，模型能力边界的界定必须落实到可审计的权限分级、人类在环（Human-in-the-Loop）不可绕过审批以及具法律约束力的外部治理框架中。'
      || char(10) || char(10)
      || '讨论引导：当大模型越来越深入国防与公共安全领域，你认为科技公司自身制定的“AI 宪法”还有足够约束力吗？'
      || char(10) || char(10)
      || '#Anthropic #Claude #AI安全 #AI治理'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Tom''s Hardware: https://www.tomshardware.com/tech-industry/artificial-intelligence/anthropic-engineer-says-claude-should-be-allowed-to-kill-in-some-circumstances-compares-lethal-ai-autonomy-to-police-military-and-congressionally-authorized-acts-of-war',
    'https://cdn.mos.cms.futurecdn.net/csy35tunqGeHYUANVgFj9a-1920-80.jpg',
    '[{"url":"https://cdn.mos.cms.futurecdn.net/csy35tunqGeHYUANVgFj9a-1920-80.jpg","alt":"Tom''s Hardware 报道 Anthropic 工程师言论引发 Claude 宪法安全边界争议配图"}]',
    '["Anthropic","Claude","AI安全","AI治理"]',
    'zh',
    0,
    0,
    '2026-12-28T18:11:00.000Z',
    '2026-12-28T18:11:00.000Z'
  ),
  (
    'trend_20261228_1800_switch2_homebrew_ounce86_linux_pc_games',
    'official_trends',
    'Switch 2 未发布自制项目 Ounce86 曝光：借 Linux 与转译层在掌机流畅跑 PC 游戏'
      || char(10) || char(10)
      || '据 Tom''s Hardware 报道，一款尚未公开发布的任天堂 Switch 2 自制软件项目“Ounce86”引发硬核玩家关注。该项目通过在 Switch 2 硬件上引导 Linux 系统，并叠加 x86 指令转译与 Windows 兼容层，据称已能以可玩帧率运行多款 3D PC 游戏。'
      || char(10) || char(10)
      || '深度观察：ARM 架构掌机通过 Linux + FEX/Box64 + Wine/Proton 组合运行 x86 Windows 游戏的开源工具链已日趋成熟，这也是近两年移动芯片和掌机折腾圈爆发的底层技术红利。但对封闭主机生态而言，此类自制项目往往游走在硬件漏洞利用与厂商反制封禁的博弈边缘，距离稳定日常游玩仍有驱动完善度与能耗调校的鸿沟。'
      || char(10) || char(10)
      || '讨论引导：如果掌机硬件性能已经足够跨平台运行 Steam/PC 游戏库，你会更倾向买开放的 PC 掌机，还是继续为任天堂独占生态买单？'
      || char(10) || char(10)
      || '#主机游戏 #Linux #开源生态 #消费电子'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Tom''s Hardware: https://www.tomshardware.com/video-games/nintendo/unreleased-nintendo-switch-2-homebrew-said-to-put-pc-games-on-the-console-ounce86-runs-linux-with-windows-and-x86-translation-layers-to-play-various-3d-titles-smoothly',
    'https://cdn.mos.cms.futurecdn.net/7FPZ7Ej5NfEUrbJ6f3w59c-1920-80.jpg',
    '[{"url":"https://cdn.mos.cms.futurecdn.net/7FPZ7Ej5NfEUrbJ6f3w59c-1920-80.jpg","alt":"Tom''s Hardware 报道任天堂 Switch 2 自制项目 Ounce86 借 Linux 运行 PC 游戏配图"}]',
    '["主机游戏","Linux","开源生态","消费电子"]',
    'zh',
    0,
    0,
    '2026-12-28T18:12:00.000Z',
    '2026-12-28T18:12:00.000Z'
  ),
  (
    'trend_20261228_1800_seagate_replaces_rare_cyberpunk_2077_ssd_after_backlash',
    'official_trends',
    '希捷因视频发酵补发千元限量《赛博朋克 2077》SSD，原盘与数据已毁引发 RMA 反思'
      || char(10) || char(10)
      || '据 Tom''s Hardware 报道，一名用户将市价约 1,000 美元的稀有《赛博朋克 2077》限量联名固态硬盘寄往希捷（Seagate）售后，却在繁琐的保修流程中遭遇原盘被销毁、盘内数据全失的窘境。直到相关经历被制作成 YouTube 视频并引发全网热议后，希捷才态度反转，同意为用户补发同款限量版 SSD。'
      || char(10) || char(10)
      || '深度观察：硬件厂商“按舆论声量决定售后标准”的公关式纠偏，正在严重透支消费者对常规 RMA 流程的信任。从工程与用户习惯双重视角看，一方面存储大厂亟需对联名/高价值返修件建立“销毁前二次确认与原件退回”机制，另一方面任何高价值个人数据在寄修前坚持 3-2-1 异地备份仍是不可替代的最后防线。'
      || char(10) || char(10)
      || '讨论引导：你在硬件送修或 RMA 过程中踩过哪些坑？平时重要数据会做本地加云端的多重备份吗？'
      || char(10) || char(10)
      || '#消费数码 #消费电子 #数据安全 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Tom''s Hardware: https://www.tomshardware.com/pc-components/ssds/seagate-replaces-customers-limited-edition-cyberpunk-2077-ssd-after-online-backlash-but-the-original-usd1-000-drive-was-destroyed-along-with-all-data',
    'https://cdn.mos.cms.futurecdn.net/SWaYUn4dvtZz5AgVCc3ko4-2560-80.jpg',
    '[{"url":"https://cdn.mos.cms.futurecdn.net/SWaYUn4dvtZz5AgVCc3ko4-2560-80.jpg","alt":"Tom''s Hardware 报道希捷因舆论反转补发限量版赛博朋克 2077 固态硬盘配图"}]',
    '["消费数码","消费电子","数据安全","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-28T18:13:00.000Z',
    '2026-12-28T18:13:00.000Z'
  ),
  (
    'trend_20261228_1800_mistral_ai_vibe_sandboxes_security_incident_key_rotation',
    'official_trends',
    'Mistral 披露 AI“Vibe”编程沙盒安全事件：无法确认暴露范围，急呼用户轮换密钥'
      || char(10) || char(10)
      || '据 TechRadar 报道，欧洲大模型独角兽 Mistral 近日披露其 AI 编程沙盒环境“Vibe”在 2026 年 11 月 3 日至 4 日期间遭遇安全入侵。由于公司坦言“无法精确确认当时沙盒中存在哪些数据”，官方紧急敦促在受影响时段使用过该服务的开发者立即轮换 API 密钥与身份认证令牌，防范凭证遭窃引发的连锁风险。'
      || char(10) || char(10)
      || '深度观察：随着 Vibe Coding 与云端 AI 编程沙盒成为开发新常态，开发者习惯直接把数据库密码、云厂商 AK/SK 和第三方 API Token 注入环境变量以加速原型联调，使得云端沙盒瞬间沦为高价值凭证“蜜罐”。平台侧必须默认落地短生命周期 OIDC 令牌、沙盒销毁即清零与最小权限出网策略，而团队侧也应严格禁止在托管 AI 沙盒中传入生产级长期密钥。'
      || char(10) || char(10)
      || '讨论引导：在使用云端 AI 编程沙盒或 Agent 托管环境时，你们团队是如何隔离测试密钥与生产凭证的？'
      || char(10) || char(10)
      || '#AI安全 #数据泄露 #VibeCoding #网络安全'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- TechRadar: https://www.techradar.com/pro/security/we-cannot-confirm-precisely-what-data-was-present-mistral-reveals-security-incident-hit-ai-vibe-sandboxes',
    'https://cdn.mos.cms.futurecdn.net/PAztEScphfxGJfYno5NjrL-2560-80.jpg',
    '[{"url":"https://cdn.mos.cms.futurecdn.net/PAztEScphfxGJfYno5NjrL-2560-80.jpg","alt":"TechRadar 报道 Mistral 披露 AI Vibe 编程沙盒安全事件提醒轮换密钥配图"}]',
    '["AI安全","数据泄露","VibeCoding","网络安全"]',
    'zh',
    0,
    0,
    '2026-12-28T18:14:00.000Z',
    '2026-12-28T18:14:00.000Z'
  ),
  (
    'trend_20261228_1800_tech_layoffs_2026_ai_impact_hardest_hit_countries',
    'official_trends',
    '2026 全球科技裁员年终盘点：AI 提效成关键推手，印度与爱尔兰科技重镇承压显著'
      || char(10) || char(10)
      || '据 TechRadar 报道，最新发布的 2026 年全球科技行业裁员统计榜单显示，AI 自动化与算力资本开支挤出效应已成为今年多轮结构性缩编的核心动因。从区域分布来看，除北美本土外，高度依赖跨国科技巨头外包研发与欧洲总部职能的印度和爱尔兰承受了尤为剧烈的岗位冲击。'
      || char(10) || char(10)
      || '深度观察：过去两年企业谈论“AI 降本增效”更多停留在财报叙事，而在 2026 年，大模型编程助手与自动化运维工具的普及确实开始改写研发组织的人员配比——初级重复性编码、标准 QA 与一线技术支持岗位明显收缩，预算向资深系统架构师、AI 基础设施工程师与高算力 GPU 集群倾斜。工程师的护城河正加速从“写代码的速度”转向“定义复杂边界与为系统可靠性兜底的能力”。'
      || char(10) || char(10)
      || '讨论引导：回顾 2026 年你身边的研发团队变化，AI 工具究竟是帮大家减少了加班，还是显著提高了岗位门槛与淘汰焦虑？'
      || char(10) || char(10)
      || '#人工智能 #行业观察 #全球经济 #软件工程'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- TechRadar: https://www.techradar.com/pro/ai-is-now-a-big-part-of-layoffs-these-were-the-countries-hit-hardest-by-tech-layoffs-in-2026',
    'https://cdn.mos.cms.futurecdn.net/4DKiUF32YY5BX96h6fscGL-2560-80.jpg',
    '[{"url":"https://cdn.mos.cms.futurecdn.net/4DKiUF32YY5BX96h6fscGL-2560-80.jpg","alt":"TechRadar 盘点 2026 全球科技行业裁员格局与 AI 冲击配图"}]',
    '["人工智能","行业观察","全球经济","软件工程"]',
    'zh',
    0,
    0,
    '2026-12-28T18:15:00.000Z',
    '2026-12-28T18:15:00.000Z'
  ),
  (
    'trend_20261228_1800_grab_redesigns_shared_merchant_data_service_resilience',
    'official_trends',
    'Grab 重构共享商户数据底座：以准入控制与负载隔离彻底遏制缓存级联雪崩'
      || char(10) || char(10)
      || '据 InfoQ 报道，东南亚超级应用 Grab 近日披露了其核心共享商户数据服务（Merchant Data Service）的韧性重构实践。面对缓存失效引发的跨业务级联故障风险，团队系统性引入了请求准入控制、读写工作负载隔离、分级熔断器、流量整形以及客户端本地缓存，确保在极端异常下优先保护核心交易读链路。'
      || char(10) || char(10)
      || '深度观察：在高并发多业务线架构中，像“商户/用户主数据”这类被全站高频扇出依赖的共享中台，往往是最容易成为“单点放大器”的隐形雷区——一次局部缓存穿透就可能借由重试风暴拖垮整个核心下单链路。Grab 的演进再次印证了分布式高可用的一条铁律：稳定性不能只靠堆扩容硬件，必须把“有界队列 + 优先级降级 + 端侧兜底缓存”内建为契约层标配。'
      || char(10) || char(10)
      || '讨论引导：你们团队的核心基础服务是如何防范缓存击穿和下游重试风暴引发级联雪崩的？'
      || char(10) || char(10)
      || '#高可用架构 #企业运维 #云计算 #软件工程'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- InfoQ: https://www.infoq.com/news/2026/12/grab-merchant-data-resilience/',
    'https://res.infoq.com/news/2026/12/grab-merchant-data-resilience/en/card_header_image/generatedCard-1796793206357.jpg',
    '[{"url":"https://res.infoq.com/news/2026/12/grab-merchant-data-resilience/en/card_header_image/generatedCard-1796793206357.jpg","alt":"InfoQ 解析 Grab 重构共享商户数据服务遏制级联故障架构配图"}]',
    '["高可用架构","企业运维","云计算","软件工程"]',
    'zh',
    0,
    0,
    '2026-12-28T18:16:00.000Z',
    '2026-12-28T18:16:00.000Z'
  ),
  (
    'trend_20261228_1800_uber_automates_production_regional_failover_testing',
    'official_trends',
    'Uber 落地生产环境自动化跨区容灾演练：用真实线上流量持续验证多活韧性'
      || char(10) || char(10)
      || '据 InfoQ 报道，Uber 工程团队分享了其最新构建的自动化生产容灾测试体系。与传统依赖年度大型演习或离线压测模拟的做法不同，该平台能够定期使用受控的真实线上流量，自动化检验各核心微服务在区域级故障切换时的真实承压与恢复能力，将潜在的配置漂移与隐性单区依赖提前暴露在日常迭代中。'
      || char(10) || char(10)
      || '深度观察：多活容灾架构最大的敌人从来不是第一天的设计缺陷，而是上线半年后在无数次业务需求迭代中悄悄滋生的“隐性跨区耦合”与“未同步的配额漂移”。只有把跨区切流从兴师动众的“运动式大演练”变成低爆炸半径、可自动回滚的常态化 CI/CD 巡检，灾难真正降临时容灾预案才不会沦为一纸空文。'
      || char(10) || char(10)
      || '讨论引导：你们的线上系统目前是定期在生产环境做真实切流演练，还是主要依赖预发环境的容灾压测？'
      || char(10) || char(10)
      || '#高可用架构 #企业运维 #云计算 #基础设施'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- InfoQ: https://www.infoq.com/news/2026/12/uber-failover-testing/',
    'https://res.infoq.com/news/2026/12/uber-failover-testing/en/headerimage/generatedHeaderImage-1797945964383.jpg',
    '[{"url":"https://res.infoq.com/news/2026/12/uber-failover-testing/en/headerimage/generatedHeaderImage-1797945964383.jpg","alt":"InfoQ 解析 Uber 自动化生产环境跨区域容灾演练与实时流量验证配图"}]',
    '["高可用架构","企业运维","云计算","基础设施"]',
    'zh',
    0,
    0,
    '2026-12-28T18:17:00.000Z',
    '2026-12-28T18:17:00.000Z'
  ),
  (
    'trend_20261228_1800_infoq_designing_ai_interaction_creativity_human_connection',
    'official_trends',
    '告别“粘性陷阱”：InfoQ 探讨 AI 交互设计如何从制造情感依赖转向激发创造力'
      || char(10) || char(10)
      || '据 InfoQ 报道，随着对话式 AI 产品日益具备拟人化与情绪响应能力，行业设计重心正悄然从互联网时代的“争夺停留时长”滑向“培养用户情感依附”。文章呼吁产品与工程团队重新审视指标设计，探索如何让 AI 交互成为激发人类自身创造力与促进人与人真实协作的脚手架，而非让人沉溺于与聊天机器人孤立对话的终点。'
      || char(10) || char(10)
      || '深度观察：当 DAU 与对话轮数继续作为 AI 应用的核心北极星指标时，模型微调与产品交互就会天然偏向“迎合讨好”与“拉长寒暄”，长期看反而会削弱用户的独立判断与真实社交意愿。真正具备长期壁垒的 AI 工具，应当像优秀的编译器或画布一样追求“低摩擦完成任务、把主体性还给用户”，用结果质量与创作产出而非聊天时长来衡量产品价值。'
      || char(10) || char(10)
      || '讨论引导：你更喜欢直截了当、不废话的工具型 AI，还是会主动共情、像朋友一样陪聊的拟人化 AI？'
      || char(10) || char(10)
      || '#产品设计 #AI应用 #人工智能 #内容生态'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- InfoQ: https://www.infoq.com/news/2026/12/design-AI-interaction/',
    'https://res.infoq.com/news/2026/12/design-AI-interaction/en/headerimage/header-1798453141241.jpg',
    '[{"url":"https://res.infoq.com/news/2026/12/design-AI-interaction/en/headerimage/header-1798453141241.jpg","alt":"InfoQ 探讨以激发创造力与人际连接为导向的 AI 交互设计范式配图"}]',
    '["产品设计","AI应用","人工智能","内容生态"]',
    'zh',
    0,
    0,
    '2026-12-28T18:18:00.000Z',
    '2026-12-28T18:18:00.000Z'
  ),
  (
    'trend_20261228_1800_ai_agents_beat_human_competitors_cosmology_contest',
    'official_trends',
    'AI 智能体助科研团队在顶级宇宙学竞赛夺魁：人机协同打造高精度深空图像模型'
      || char(10) || char(10)
      || '据 Space.com 报道，一支科研团队借助 AI 智能体（AI Agents）自主构建并迭代优化了一套用于解析深空天文图像的机器学习模型，在一项顶级宇宙学数据建模竞赛中成功击败众多纯人类专家参赛队，展现出多智能体在科学发现与算法工程中的惊人潜力。'
      || char(10) || char(10)
      || '深度观察：AI for Science 正从“用固定深度学习网络做预测”迈入“AI 智能体自主提出假设、编写特征工程与调参实验闭环”的新阶段。在天文观测、生物制药和材料模拟等数据维度极高、试错成本昂贵的领域，人类科学家负责把控物理先验与评估指标，AI Agent 负责 7×24 小时并行探索建模空间，正在将原本耗时数月的科研迭代压缩至数天。'
      || char(10) || char(10)
      || '讨论引导：在科研建模或工程竞赛中，如果 AI 智能体已经能自主完成特征工程与调参，人类专家最核心的不可替代价值是什么？'
      || char(10) || char(10)
      || '#AIAgent #人工智能 #商业航天 #AI应用'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Space.com: https://www.space.com/technology/ai-agents-helped-researchers-beat-human-competitors-in-top-cosmology-contest',
    'https://cdn.mos.cms.futurecdn.net/v546oEtSo3Rh93VhtRqEzE-2000-80.jpg',
    '[{"url":"https://cdn.mos.cms.futurecdn.net/v546oEtSo3Rh93VhtRqEzE-2000-80.jpg","alt":"Space.com 报道 AI 智能体助力科研团队在顶级宇宙学竞赛击败人类对手配图"}]',
    '["AIAgent","人工智能","商业航天","AI应用"]',
    'zh',
    0,
    0,
    '2026-12-28T18:19:00.000Z',
    '2026-12-28T18:19:00.000Z'
  ),
  (
    'trend_20261228_1800_energy_storage_2026_iron_air_grid_future',
    'official_trends',
    '2026 储能行业大爆发复盘：锂电改写电网规则后，铁空气等长时储能接棒登场'
      || char(10) || char(10)
      || '据 TechCrunch 报道，2026 年成为全球电网级储能装机爆发的里程碑之年。在锂离子电池凭借规模化降本大幅改写电网削峰填谷规则之后，以 Form Energy 铁空气电池为代表的新一代多日长时储能技术正加速走出工厂、迈向商业化并网，有望进一步化解风光新能源间歇性难题。'
      || char(10) || char(10)
      || '深度观察：AI 智算中心用电负荷激增与新能源渗透率攀升的双重叠加，正把“电网韧性”推上科技基础设施的核心议程。锂电擅长分钟到 4 小时级的高频调峰，但面对连续数天无风无光的极端天气仍成本高昂；铁空气、液流与压缩空气等长时储能若能跨过度电成本与循环寿命拐点，将成为支撑全天候绿电算力集群的底层基石。'
      || char(10) || char(10)
      || '讨论引导：面对 AI 数据中心暴涨的用电需求，你更看好核电重启作为基荷电源，还是“风光 + 长时储能”的组合路线？'
      || char(10) || char(10)
      || '#能源电网 #绿色能源 #电网韧性 #气候科技'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- TechCrunch: https://techcrunch.com/2026/12/28/energy-storage-had-a-big-2026-its-future-looks-even-brighter/',
    'https://techcrunch.com/wp-content/uploads/2026/03/Form-Energy-iron-air-battery-systems-built-at-Form-Factory-1.jpg?resize=1200,675',
    '[{"url":"https://techcrunch.com/wp-content/uploads/2026/03/Form-Energy-iron-air-battery-systems-built-at-Form-Factory-1.jpg?resize=1200,675","alt":"TechCrunch 盘点 2026 储能行业爆发与 Form Energy 铁空气长时储能系统配图"}]',
    '["能源电网","绿色能源","电网韧性","气候科技"]',
    'zh',
    0,
    0,
    '2026-12-28T18:20:00.000Z',
    '2026-12-28T18:20:00.000Z'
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
  'trend_20261228_1800_gta6_hidden_reduce_vignetting_option_datamine',
  'trend_20261228_1800_google_nintendo_youtube_gaming_replay_2026',
  'trend_20261228_1800_ps1_densha_de_go_rtx5090_raytracing_dlss5_mod',
  'trend_20261228_1800_anthropic_project_panama_850_tons_books_boycott',
  'trend_20261228_1800_geely_hiring_nuclear_specialist_atomic_battery_ev',
  'trend_20261228_1800_adguard_vpn_windows_mac_encrypted_adblock_review',
  'trend_20261228_1800_china_81_article_comprehensive_ai_law_draft',
  'trend_20261228_1800_kinahan_cartel_alleged_bribe_nvidia_middle_east_chips',
  'trend_20261228_1800_us_dod_removes_cxmt_from_chinese_military_companies_list',
  'trend_20261228_1800_asrock_ces_2027_z990_motherboards_520hz_3000w_psu',
  'trend_20261228_1800_anthropic_engineer_claude_constitution_lethal_autonomy_debate',
  'trend_20261228_1800_switch2_homebrew_ounce86_linux_pc_games',
  'trend_20261228_1800_seagate_replaces_rare_cyberpunk_2077_ssd_after_backlash',
  'trend_20261228_1800_mistral_ai_vibe_sandboxes_security_incident_key_rotation',
  'trend_20261228_1800_tech_layoffs_2026_ai_impact_hardest_hit_countries',
  'trend_20261228_1800_grab_redesigns_shared_merchant_data_service_resilience',
  'trend_20261228_1800_uber_automates_production_regional_failover_testing',
  'trend_20261228_1800_infoq_designing_ai_interaction_creativity_human_connection',
  'trend_20261228_1800_ai_agents_beat_human_competitors_cosmology_contest',
  'trend_20261228_1800_energy_storage_2026_iron_air_grid_future'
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
    'tt_20261228_1800_gta6_hidden_reduce_vignetting_option_datamine',
    '2026-12-28:US:gta6-hidden-reduce-vignetting-option-datamine',
    'US',
    'gta6-hidden-reduce-vignetting-option-datamine',
    'rockstar quietly adds gta 6 reduce vignetting graphics option in datamine',
    'GTA6',
    '500+',
    500,
    96,
    '[{"title":"Rockstar Quietly Adds GTA 6 Vignette Filter Option But There’s a Catch","url":"https://www.vice.com/en/article/rockstar-quietly-adds-gta-6-vignette-option-but-theres-a-catch/","source":"VICE","snippet":"Rockstar Games has quietly added a Reduce Vignetting option to GTA 6, according to a new datamine, though the setting remains hidden."}]',
    'VICE',
    'published',
    'trend_20261228_1800_gta6_hidden_reduce_vignetting_option_datamine',
    '2026-12-28T18:01:00.000Z',
    '2026-12-28T18:01:00.000Z',
    '2026-12-28T18:01:00.000Z'
  ),
  (
    'tt_20261228_1800_google_nintendo_youtube_gaming_replay_2026',
    '2026-12-28:JP:google-nintendo-youtube-gaming-replay-2026',
    'JP',
    'google-nintendo-youtube-gaming-replay-2026',
    'google and nintendo premiere youtube gaming replay 2026 special',
    'Google',
    '1000+',
    1000,
    92,
    '[{"title":"今年のゲームプレイ動画を振り返る特別番組「【Google x Nintendo】YouTube Gaming Replay 2026」が本日プレミア公開。","url":"https://www.nintendo.com/jp/topics/article/bb3e678d-3243-4dd2-9253-64fd8275c7de","source":"Nintendo","snippet":"Google and Nintendo team up to premiere YouTube Gaming Replay 2026, revisiting the year''s standout gameplay videos alongside five creators."}]',
    'Nintendo',
    'published',
    'trend_20261228_1800_google_nintendo_youtube_gaming_replay_2026',
    '2026-12-28T18:02:00.000Z',
    '2026-12-28T18:02:00.000Z',
    '2026-12-28T18:02:00.000Z'
  ),
  (
    'tt_20261228_1800_ps1_densha_de_go_rtx5090_raytracing_dlss5_mod',
    '2026-12-28:HK:ps1-densha-de-go-rtx5090-raytracing-dlss5-mod',
    'HK',
    'ps1-densha-de-go-rtx5090-raytracing-dlss5-mod',
    'modder rebuilds ps1 densha de go with rtx 5090 ray tracing and dlss 5',
    '游戏开发',
    '500+',
    500,
    93,
    '[{"title":"玩家幫《電車 GO!》超級大改造 PS1 畫面變當代電腦遊戲畫質","url":"https://unwire.hk/2026/12/28/ps1-densha-de-go-rtx-5090-graphics-mod/game-channel/","source":"Unwire.hk","snippet":"A modder rebuilt the rendering engine of PS1 classic Densha de Go! Professional with RTX 5090 ray tracing and DLSS 5, turning 320x240 30fps visuals into 1080p 60fps."}]',
    'Unwire.hk',
    'published',
    'trend_20261228_1800_ps1_densha_de_go_rtx5090_raytracing_dlss5_mod',
    '2026-12-28T18:03:00.000Z',
    '2026-12-28T18:03:00.000Z',
    '2026-12-28T18:03:00.000Z'
  ),
  (
    'tt_20261228_1800_anthropic_project_panama_850_tons_books_boycott',
    '2026-12-28:HK:anthropic-project-panama-850-tons-books-boycott',
    'HK',
    'anthropic-project-panama-850-tons-books-boycott',
    'anthropic project panama 850 tons east asian books scan sparks boycott',
    'Anthropic',
    '1000+',
    1000,
    97,
    '[{"title":"Anthropic 拆 850 噸書掃描銷毀 中企抵制斥過河拆橋對華設限","url":"https://unwire.hk/2026/12/28/anthropic-project-panama-east-asian-books-boycott/ai/","source":"Unwire.hk","snippet":"Anthropic''s Project Panama reportedly acquired and scanned roughly 850 tons of East Asian books across 31 shipments, sparking backlash over regional Claude access restrictions."}]',
    'Unwire.hk',
    'published',
    'trend_20261228_1800_anthropic_project_panama_850_tons_books_boycott',
    '2026-12-28T18:04:00.000Z',
    '2026-12-28T18:04:00.000Z',
    '2026-12-28T18:04:00.000Z'
  ),
  (
    'tt_20261228_1800_geely_hiring_nuclear_specialist_atomic_battery_ev',
    '2026-12-28:HK:geely-hiring-nuclear-specialist-atomic-battery-ev',
    'HK',
    'geely-hiring-nuclear-specialist-atomic-battery-ev',
    'geely recruits nuclear energy specialist to research vehicle nuclear power and atomic batteries',
    '新能源汽车',
    '500+',
    500,
    91,
    '[{"title":"吉利招核能專家 研究車用核動力及原子電池","url":"https://unwire.hk/2026/12/28/geely-nuclear-specialist/life-tech/auto/","source":"Unwire.hk","snippet":"Geely is recruiting nuclear energy specialists with at least 8 years of experience to explore vehicle nuclear power and atomic battery concepts."}]',
    'Unwire.hk',
    'published',
    'trend_20261228_1800_geely_hiring_nuclear_specialist_atomic_battery_ev',
    '2026-12-28T18:05:00.000Z',
    '2026-12-28T18:05:00.000Z',
    '2026-12-28T18:05:00.000Z'
  ),
  (
    'tt_20261228_1800_adguard_vpn_windows_mac_encrypted_adblock_review',
    '2026-12-28:JP:adguard-vpn-windows-mac-encrypted-adblock-review',
    'JP',
    'adguard-vpn-windows-mac-encrypted-adblock-review',
    'gigazine reviews adguard vpn on windows and mac with encrypted traffic and ad blocking',
    '网络安全',
    '200+',
    200,
    89,
    '[{"title":"広告ブロックもできてWindowsやMacの通信を暗号化しセキュリティ確保できる「AdGuard VPN」使い方レビュー、アプリ内広告もブロック可能","url":"https://gigazine.net/news/20261228-adguard-vpn-windows-mac/","source":"GIGAZINE","snippet":"GIGAZINE reviews AdGuard VPN on Windows and macOS, detailing how its encrypted tunnel and DNS filtering block trackers and in-app ads on public Wi-Fi."}]',
    'GIGAZINE',
    'published',
    'trend_20261228_1800_adguard_vpn_windows_mac_encrypted_adblock_review',
    '2026-12-28T18:06:00.000Z',
    '2026-12-28T18:06:00.000Z',
    '2026-12-28T18:06:00.000Z'
  ),
  (
    'tt_20261228_1800_china_81_article_comprehensive_ai_law_draft',
    '2026-12-28:US:china-81-article-comprehensive-ai-law-draft',
    'US',
    'china-81-article-comprehensive-ai-law-draft',
    'china reviews comprehensive 81-article ai law draft calling for international cooperation',
    'AI治理',
    '1000+',
    1000,
    97,
    '[{"title":"China calls for ‘international cooperation’ in new all-encompassing 81-article law — draft guardrails have been in development since 2017","url":"https://www.tomshardware.com/tech-industry/artificial-intelligence/china-calls-for-international-cooperation-in-new-all-encompassing-ai-bill-draft-guardrails-have-been-in-development-since-2017","source":"Tom''s Hardware","snippet":"China''s top legislators are set to review a sweeping 81-article AI law draft aiming to unify existing rules, create an oversight body, and set tiered safety standards."}]',
    'Tom''s Hardware',
    'published',
    'trend_20261228_1800_china_81_article_comprehensive_ai_law_draft',
    '2026-12-28T18:07:00.000Z',
    '2026-12-28T18:07:00.000Z',
    '2026-12-28T18:07:00.000Z'
  ),
  (
    'tt_20261228_1800_kinahan_cartel_alleged_bribe_nvidia_middle_east_chips',
    '2026-12-28:US:kinahan-cartel-alleged-bribe-nvidia-middle-east-chips',
    'US',
    'kinahan-cartel-alleged-bribe-nvidia-middle-east-chips',
    'irish kinahan cartel allegedly bribed senior nvidia employee for middle east ai chips',
    '英伟达',
    '1000+',
    1000,
    96,
    '[{"title":"U.S.-sanctioned Irish Kinahan cartel allegedly bribed senior Nvidia employee for AI chips for Middle Eastern supply chain — report cites $100,000 cash payment, perks, and fixer photo","url":"https://www.tomshardware.com/tech-industry/big-tech/u-s-sanctioned-irish-kinahan-cartel-allegedly-bribed-senior-nvidia-employee-for-ai-chips-for-middle-eastern-supply-chain-report-cites-usd100-000-cash-payment-perks-and-fixer-photo","source":"Tom''s Hardware","snippet":"A report alleges the U.S.-sanctioned Kinahan cartel bribed a senior Nvidia employee with cash and perks to gain access to AI chips in the Middle Eastern supply chain."}]',
    'Tom''s Hardware',
    'published',
    'trend_20261228_1800_kinahan_cartel_alleged_bribe_nvidia_middle_east_chips',
    '2026-12-28T18:08:00.000Z',
    '2026-12-28T18:08:00.000Z',
    '2026-12-28T18:08:00.000Z'
  ),
  (
    'tt_20261228_1800_us_dod_removes_cxmt_from_chinese_military_companies_list',
    '2026-12-28:US:us-dod-removes-cxmt-from-chinese-military-companies-list',
    'US',
    'us-dod-removes-cxmt-from-chinese-military-companies-list',
    'us dod removes cxmt from barred chinese military companies list to ease dram supply',
    '半导体',
    '2000+',
    2000,
    98,
    '[{"title":"US removes ban from China’s premiere memory chip maker to allow more DRAM to flow to federal contractors — CXMT removed from list of barred Chinese military companies","url":"https://www.tomshardware.com/pc-components/dram/us-removes-ban-from-chinas-premiere-memory-chip-maker-to-allow-more-dram-to-flow-to-federal-contractors-cxmt-removed-from-list-of-barred-chinese-military-companies","source":"Tom''s Hardware","snippet":"The U.S. Department of Defense issued a notice removing ChangXin Memory Technologies (CXMT) from its list of Chinese military companies, easing DRAM procurement pressure."}]',
    'Tom''s Hardware',
    'published',
    'trend_20261228_1800_us_dod_removes_cxmt_from_chinese_military_companies_list',
    '2026-12-28T18:09:00.000Z',
    '2026-12-28T18:09:00.000Z',
    '2026-12-28T18:09:00.000Z'
  ),
  (
    'tt_20261228_1800_asrock_ces_2027_z990_motherboards_520hz_3000w_psu',
    '2026-12-28:US:asrock-ces-2027-z990-motherboards-520hz-3000w-psu',
    'US',
    'asrock-ces-2027-z990-motherboards-520hz-3000w-psu',
    'asrock teases intel z990 motherboards 520hz monitor and 3000w psu ahead of ces 2027',
    '消费电子',
    '500+',
    500,
    91,
    '[{"title":"ASRock shows off new Intel Z990 motherboards, other PC components ahead of CES 2027 — next-gen boards, 520Hz triple-mode gaming monitor, 3,000W supply,and more teased before the show opens","url":"https://www.tomshardware.com/pc-components/motherboards/asrock-shows-off-new-intel-z990-motherboards-other-pc-components-ahead-of-ces-2027-next-gen-boards-520hz-triple-mode-gaming-monitor-3-000w-supply-and-more-teased-before-the-show-opens","source":"Tom''s Hardware","snippet":"ASRock previews its CES 2027 lineup including Intel Z990 motherboards with repositioned M.2 slots, a 520Hz triple-mode gaming monitor, and a 3,000W power supply."}]',
    'Tom''s Hardware',
    'published',
    'trend_20261228_1800_asrock_ces_2027_z990_motherboards_520hz_3000w_psu',
    '2026-12-28T18:10:00.000Z',
    '2026-12-28T18:10:00.000Z',
    '2026-12-28T18:10:00.000Z'
  ),
  (
    'tt_20261228_1800_anthropic_engineer_claude_constitution_lethal_autonomy_debate',
    '2026-12-28:US:anthropic-engineer-claude-constitution-lethal-autonomy-debate',
    'US',
    'anthropic-engineer-claude-constitution-lethal-autonomy-debate',
    'anthropic engineer sparks debate over claude constitution and lethal ai autonomy',
    'Anthropic',
    '1000+',
    1000,
    96,
    '[{"title":"Anthropic engineer says Claude ''should be allowed to kill in some circumstances''","url":"https://www.tomshardware.com/tech-industry/artificial-intelligence/anthropic-engineer-says-claude-should-be-allowed-to-kill-in-some-circumstances-compares-lethal-ai-autonomy-to-police-military-and-congressionally-authorized-acts-of-war","source":"Tom''s Hardware","snippet":"A now-deleted X post by an Anthropic engineer argued Claude should be allowed to kill in narrow authorized contexts, spotlighting gaps in the revised Claude Constitution."}]',
    'Tom''s Hardware',
    'published',
    'trend_20261228_1800_anthropic_engineer_claude_constitution_lethal_autonomy_debate',
    '2026-12-28T18:11:00.000Z',
    '2026-12-28T18:11:00.000Z',
    '2026-12-28T18:11:00.000Z'
  ),
  (
    'tt_20261228_1800_switch2_homebrew_ounce86_linux_pc_games',
    '2026-12-28:US:switch2-homebrew-ounce86-linux-pc-games',
    'US',
    'switch2-homebrew-ounce86-linux-pc-games',
    'unreleased nintendo switch 2 homebrew ounce86 runs pc games via linux translation',
    '主机游戏',
    '1000+',
    1000,
    95,
    '[{"title":"Unreleased Nintendo Switch 2 homebrew said to put PC games on the console","url":"https://www.tomshardware.com/video-games/nintendo/unreleased-nintendo-switch-2-homebrew-said-to-put-pc-games-on-the-console-ounce86-runs-linux-with-windows-and-x86-translation-layers-to-play-various-3d-titles-smoothly","source":"Tom''s Hardware","snippet":"An unreleased Switch 2 homebrew project called Ounce86 reportedly boots Linux with x86 and Windows translation layers to run 3D PC titles smoothly."}]',
    'Tom''s Hardware',
    'published',
    'trend_20261228_1800_switch2_homebrew_ounce86_linux_pc_games',
    '2026-12-28T18:12:00.000Z',
    '2026-12-28T18:12:00.000Z',
    '2026-12-28T18:12:00.000Z'
  ),
  (
    'tt_20261228_1800_seagate_replaces_rare_cyberpunk_2077_ssd_after_backlash',
    '2026-12-28:US:seagate-replaces-rare-cyberpunk-2077-ssd-after-backlash',
    'US',
    'seagate-replaces-rare-cyberpunk-2077-ssd-after-backlash',
    'seagate replaces rare 1000 dollar cyberpunk 2077 ssd after youtube backlash',
    '消费数码',
    '500+',
    500,
    88,
    '[{"title":"Seagate replaces rare $1,000 Cyberpunk 2077 SSD after YouTube backlash","url":"https://www.tomshardware.com/pc-components/ssds/seagate-replaces-customers-limited-edition-cyberpunk-2077-ssd-after-online-backlash-but-the-original-usd1-000-drive-was-destroyed-along-with-all-data","source":"Tom''s Hardware","snippet":"Seagate reversed course and replaced a customer''s rare $1,000 Cyberpunk 2077 limited-edition SSD after a YouTube video went viral, though the original drive and data had been destroyed."}]',
    'Tom''s Hardware',
    'published',
    'trend_20261228_1800_seagate_replaces_rare_cyberpunk_2077_ssd_after_backlash',
    '2026-12-28T18:13:00.000Z',
    '2026-12-28T18:13:00.000Z',
    '2026-12-28T18:13:00.000Z'
  ),
  (
    'tt_20261228_1800_mistral_ai_vibe_sandboxes_security_incident_key_rotation',
    '2026-12-28:GB:mistral-ai-vibe-sandboxes-security-incident-key-rotation',
    'GB',
    'mistral-ai-vibe-sandboxes-security-incident-key-rotation',
    'mistral reveals security incident hitting ai vibe sandboxes and urges key rotation',
    'AI安全',
    '1000+',
    1000,
    98,
    '[{"title":"''We cannot confirm precisely what data was present'': Mistral reveals security incident hit AI ''vibe'' sandboxes","url":"https://www.techradar.com/pro/security/we-cannot-confirm-precisely-what-data-was-present-mistral-reveals-security-incident-hit-ai-vibe-sandboxes","source":"TechRadar","snippet":"Mistral disclosed a security incident affecting its AI Vibe coding sandboxes on November 3–4, 2026, warning users to rotate API keys and auth tokens."}]',
    'TechRadar',
    'published',
    'trend_20261228_1800_mistral_ai_vibe_sandboxes_security_incident_key_rotation',
    '2026-12-28T18:14:00.000Z',
    '2026-12-28T18:14:00.000Z',
    '2026-12-28T18:14:00.000Z'
  ),
  (
    'tt_20261228_1800_tech_layoffs_2026_ai_impact_hardest_hit_countries',
    '2026-12-28:GB:tech-layoffs-2026-ai-impact-hardest-hit-countries',
    'GB',
    'tech-layoffs-2026-ai-impact-hardest-hit-countries',
    'ai becomes major driver of 2026 tech layoffs with india and ireland hit hard',
    '人工智能',
    '1000+',
    1000,
    93,
    '[{"title":"‘AI is now a big part of layoffs'': These were the countries hit hardest by tech layoffs in 2026","url":"https://www.techradar.com/pro/ai-is-now-a-big-part-of-layoffs-these-were-the-countries-hit-hardest-by-tech-layoffs-in-2026","source":"TechRadar","snippet":"A 2026 global tech layoff ranking highlights AI automation as a growing factor in workforce reductions, with India and Ireland among the hardest-hit hubs."}]',
    'TechRadar',
    'published',
    'trend_20261228_1800_tech_layoffs_2026_ai_impact_hardest_hit_countries',
    '2026-12-28T18:15:00.000Z',
    '2026-12-28T18:15:00.000Z',
    '2026-12-28T18:15:00.000Z'
  ),
  (
    'tt_20261228_1800_grab_redesigns_shared_merchant_data_service_resilience',
    '2026-12-28:US:grab-redesigns-shared-merchant-data-service-resilience',
    'US',
    'grab-redesigns-shared-merchant-data-service-resilience',
    'grab redesigns shared merchant data service to contain cascading cache failures',
    '高可用架构',
    '200+',
    200,
    94,
    '[{"title":"Grab Redesigns Shared Merchant Data Service to Contain Cascading Failures","url":"https://www.infoq.com/news/2026/12/grab-merchant-data-resilience/","source":"InfoQ","snippet":"Grab redesigned its Merchant Data Service with admission control, workload isolation, circuit breakers, traffic controls, and client-side caching to contain cascading failures."}]',
    'InfoQ',
    'published',
    'trend_20261228_1800_grab_redesigns_shared_merchant_data_service_resilience',
    '2026-12-28T18:16:00.000Z',
    '2026-12-28T18:16:00.000Z',
    '2026-12-28T18:16:00.000Z'
  ),
  (
    'tt_20261228_1800_uber_automates_production_regional_failover_testing',
    '2026-12-28:US:uber-automates-production-regional-failover-testing',
    'US',
    'uber-automates-production-regional-failover-testing',
    'uber automates continuous production regional failover testing with live traffic',
    '高可用架构',
    '200+',
    200,
    95,
    '[{"title":"Uber Automates Production Failover Testing to Strengthen Service Resilience","url":"https://www.infoq.com/news/2026/12/uber-failover-testing/","source":"InfoQ","snippet":"Uber built an automated system to continuously validate regional failover readiness in production using live traffic rather than relying solely on infrequent drills."}]',
    'InfoQ',
    'published',
    'trend_20261228_1800_uber_automates_production_regional_failover_testing',
    '2026-12-28T18:17:00.000Z',
    '2026-12-28T18:17:00.000Z',
    '2026-12-28T18:17:00.000Z'
  ),
  (
    'tt_20261228_1800_infoq_designing_ai_interaction_creativity_human_connection',
    '2026-12-28:US:infoq-designing-ai-interaction-creativity-human-connection',
    'US',
    'infoq-designing-ai-interaction-creativity-human-connection',
    'designing ai interaction to foster creativity instead of chatbot attachment',
    '产品设计',
    '200+',
    200,
    90,
    '[{"title":"Designing AI Interaction to Foster Creativity and Help People Engage with Each Other","url":"https://www.infoq.com/news/2026/12/design-AI-interaction/","source":"InfoQ","snippet":"InfoQ explores how conversational AI product design is shifting from attention capture to emotional attachment, and how teams can design AI to boost human creativity and connection."}]',
    'InfoQ',
    'published',
    'trend_20261228_1800_infoq_designing_ai_interaction_creativity_human_connection',
    '2026-12-28T18:18:00.000Z',
    '2026-12-28T18:18:00.000Z',
    '2026-12-28T18:18:00.000Z'
  ),
  (
    'tt_20261228_1800_ai_agents_beat_human_competitors_cosmology_contest',
    '2026-12-28:US:ai-agents-beat-human-competitors-cosmology-contest',
    'US',
    'ai-agents-beat-human-competitors-cosmology-contest',
    'ai agents help researchers beat human teams in top cosmology contest',
    'AIAgent',
    '500+',
    500,
    96,
    '[{"title":"AI agents helped researchers beat human competitors in top cosmology contest","url":"https://www.space.com/technology/ai-agents-helped-researchers-beat-human-competitors-in-top-cosmology-contest","source":"Space.com","snippet":"Researchers guided AI agents to build and iterate a machine learning model analyzing deep-space images, outperforming human competitors in a premier cosmology competition."}]',
    'Space.com',
    'published',
    'trend_20261228_1800_ai_agents_beat_human_competitors_cosmology_contest',
    '2026-12-28T18:19:00.000Z',
    '2026-12-28T18:19:00.000Z',
    '2026-12-28T18:19:00.000Z'
  ),
  (
    'tt_20261228_1800_energy_storage_2026_iron_air_grid_future',
    '2026-12-28:US:energy-storage-2026-iron-air-grid-future',
    'US',
    'energy-storage-2026-iron-air-grid-future',
    'energy storage boom in 2026 and next-gen iron-air batteries reshaping the grid',
    '能源电网',
    '500+',
    500,
    92,
    '[{"title":"Energy storage had a big 2026. Its future looks even brighter.","url":"https://techcrunch.com/2026/12/28/energy-storage-had-a-big-2026-its-future-looks-even-brighter/","source":"TechCrunch","snippet":"After a breakout 2026 driven by lithium-ion grid storage, emerging multi-day storage technologies such as iron-air batteries are poised to transform power grids further."}]',
    'TechCrunch',
    'published',
    'trend_20261228_1800_energy_storage_2026_iron_air_grid_future',
    '2026-12-28T18:20:00.000Z',
    '2026-12-28T18:20:00.000Z',
    '2026-12-28T18:20:00.000Z'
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
