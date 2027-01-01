-- Idempotent seed migration for 2027-01-01 12:00 UTC batch of 20 AI-polished Chinese trend posts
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
    'trend_20270101_1200_elon_musk_spacex_grok_5_open_rival_ai_research',
    'official_trends',
    '马斯克称 SpaceX 不会限制竞品 AI 研究团队使用新一代 Grok 5 模型'
      || char(10) || char(10)
      || '据 Business Insider 报道，在 SpaceX 推出新一代前沿大模型 Grok 5 后，埃隆·马斯克公开表态称不会在服务条款上封禁竞品 AI 研究机构使用该模型开展研究工作。这一相对开放的立场，与当前业内多家头部模型厂商围绕“禁止用于竞品模型训练与蒸馏”收紧 API 条款的做法形成了鲜明对比。'
      || char(10) || char(10)
      || '深度观察：前沿模型厂商围绕“模型蒸馏（Distillation）”与竞品访问限制的博弈，本质上是算力资本护城河与生态渗透率之间的战略权衡。过去一年，不少闭源实验室通过严苛的 ToS 条款、输出水印和账号风控来防范竞争对手低成本复现推理链能力，但在技术层面几乎难以彻底区分正常的学术评测、企业微调与隐蔽蒸馏。马斯克此番表态既是在借开放姿态争夺开发者与研究者好感，也折射出其对自身底层算力集群与数据飞轮迭代速度的押注——当模型迭代周期压缩到以季度计，靠一纸合同防守已远不如靠工程节奏领跑来得有效。'
      || char(10) || char(10)
      || '讨论引导：你认为大模型厂商应该用条款严格禁止竞品调用 API 做研究或蒸馏，还是应该像开源与开放平台一样鼓励自由评测与良性竞争？'
      || char(10) || char(10)
      || '#人工智能 #SpaceX #AI治理 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Business Insider: https://www.businessinsider.com/elon-musk-grok-5-building-rival-ai-research-spacex-anthropic-2027-1',
    'https://i.insider.com/6b3779870d57e526fdfcfdef?width=1200&format=jpeg',
    '[{"url":"https://i.insider.com/6b3779870d57e526fdfcfdef?width=1200&format=jpeg","alt":"马斯克表态 SpaceX 不会限制竞品 AI 研究团队使用新一代 Grok 5 模型新闻配图"}]',
    '["人工智能","SpaceX","AI治理","行业观察"]',
    'zh',
    0,
    0,
    '2027-01-01T12:01:00.000Z',
    '2027-01-01T12:01:00.000Z'
  ),
  (
    'trend_20270101_1200_starlink_slowdown_jamming_ukraine_europe_satellite_substitute',
    'official_trends',
    'SpaceX 限速与俄军电子干扰夹击下，乌克兰及欧洲盟友急寻 Starlink 替代方案'
      || char(10) || char(10)
      || '据 Military Times 报道，在俄军持续升级的电子战频谱干扰与 SpaceX Starlink 服务速率波动的双重夹击下，前线无人机回传与指挥通信稳定性正面临严峻考验。这一现实压力促使乌克兰与欧洲多国盟友加速评估并推进独立自主的低轨卫星通信替代网络，以降低对单一商业星座的战略依赖。'
      || char(10) || char(10)
      || '深度观察：商业低轨卫星星座（LEO）在实战与应急救灾中展现出的高带宽、低时延优势，曾一度让外界忽视了关键基础设施“单点依赖”的隐患。在强对抗电磁环境下，通信链路不仅考验星间激光路由与跳频抗干扰编码能力，更考验商业运营方的策略边界与主权可控性。对于现代无人机集群与关键通信保障体系而言，未来的架构趋势必然走向“多星座异构冗余 + 端侧自主导航降级”：通过软件定义无线电（SDR）动态切换多套卫星与地面自组网链路，确保单一供应商限流或单频段受扰时业务仍可平滑降级运行。'
      || char(10) || char(10)
      || '讨论引导：在低轨卫星通信领域，你认为欧洲及全球其他地区能在短期内建立起体验接近 Starlink 的替代星座吗？关键基础设施完全依赖商业公司存在哪些隐忧？'
      || char(10) || char(10)
      || '#商业航天 #SpaceX #基础设施 #无人机'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Military Times: https://www.militarytimes.com/industry/techwatch/2026/12/31/slowed-by-spacex-jammed-by-russia-ukraine-and-allies-need-a-starlink-satellite-substitute-fast/',
    'https://one.sightlinemg.com/wp-content/uploads/2026/12/GettyImages-2300466871.jpg?w=2048',
    '[{"url":"https://one.sightlinemg.com/wp-content/uploads/2026/12/GettyImages-2300466871.jpg?w=2048","alt":"乌克兰及欧洲盟友在电子干扰与速率波动背景下急寻 Starlink 低轨卫星替代方案配图"}]',
    '["商业航天","SpaceX","基础设施","无人机"]',
    'zh',
    0,
    0,
    '2027-01-01T12:02:00.000Z',
    '2027-01-01T12:02:00.000Z'
  ),
  (
    'trend_20270101_1200_samsung_galaxy_s27_ultra_pro_dummy_camera_redesign',
    'official_trends',
    '三星 Galaxy S27 Ultra 与 S27 Pro 机模上手曝光：全新宽幅相机岛与直角中框'
      || char(10) || char(10)
      || '据科技媒体 JamOnline.ph 实拍上手，三星下一代旗舰 Galaxy S27 Ultra 与 Galaxy S27 Pro 的工程机模提前亮相。新机模呈现出更宽的横向一体化相机岛设计、更利落的平直直角中框以及延续优化的 S Pen 收纳布局，并与同期主流旗舰在机身比例与镜头凸起控制上展开了直观对比。'
      || char(10) || char(10)
      || '深度观察：旗舰智能手机正进入“光学物理极限与握持人体工学”激烈拉锯的阶段。为了塞入更大底的主摄传感器、潜望式长焦模组以及更厚的高密度硅碳负极电池，厂商越来越倾向于采用横向宽幅相机岛设计——一方面能够在主板顶部释放更规整的堆叠空间、改善平放桌面时的跷跷板问题，另一方面却也带来了外观辨识度趋同与上半身头重脚轻的挑战。在芯片性能普遍过剩的当下，谁能在大底影像、散热均热板面积与单手握持舒适度之间做出最优雅的结构平衡，往往比单纯堆参数更能决定高端换机意愿。'
      || char(10) || char(10)
      || '讨论引导：看到三星 Galaxy S27 系列的宽幅横向相机岛和直角中框设计，你觉得相比前代独立竖排镜头更好看了，还是显得过于厚重和趋同？'
      || char(10) || char(10)
      || '#三星 #智能手机 #消费电子 #产品设计'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- JamOnline.ph: https://jamonline.ph/reviews/unboxing-and-hands-on/samsung-galaxy-s27-ultra-pro-dummy-hands-on/',
    'https://jamonline.ph/wp-content/uploads/2026/12/samsung-galaxy-s27-ultra-pro-dummy-hands-on.jpg',
    '[{"url":"https://jamonline.ph/wp-content/uploads/2026/12/samsung-galaxy-s27-ultra-pro-dummy-hands-on.jpg","alt":"三星 Galaxy S27 Ultra 与 S27 Pro 机模曝光展示全新宽幅相机岛与直角中框配图"}]',
    '["三星","智能手机","消费电子","产品设计"]',
    'zh',
    0,
    0,
    '2027-01-01T12:03:00.000Z',
    '2027-01-01T12:03:00.000Z'
  ),
  (
    'trend_20270101_1200_byd_weakest_sales_growth_six_years_global_ev_competition',
    'official_trends',
    '比亚迪 2026 年销量增速创六年新低，海内外电动车竞争与贸易壁垒双重承压'
      || char(10) || char(10)
      || '据 CNBC 报道，全球新能源汽车龙头比亚迪 2026 年全年销量增速回落至近六年来的最低水平。在国内新能源渗透率步入高位、同业价格战与配置内卷持续白热化的同时，其海外市场扩张也正面临欧美关税壁垒、补贴政策收紧以及区域合规门槛抬升的双重挑战。'
      || char(10) || char(10)
      || '深度观察：比亚迪增速换挡并非单一车企的偶然波动，而是全球新能源汽车产业告别“红利普涨期”、进入“存量精细博弈期”的典型拐点信号。当三电成本优势被全行业迅速拉平后，单纯靠性价比和车型矩阵铺量已难以维持高双位数增长，资本市场开始更加看重单车毛利韧性、高阶智驾软件溢价以及海外本土化建厂（CKD/全工艺整车厂）的落地效率。未来几年，中国新能源车企能否跨越贸易摩擦周期，核心取决于从“产品出海”真正升级为“供应链、研发与品牌服务全球本地化”。'
      || char(10) || char(10)
      || '讨论引导：随着新能源车渗透率见顶与价格战趋于白热化，你觉得接下来决定车企胜负的最关键因素是电池快充成本、高阶智驾体验，还是海外本地化建厂能力？'
      || char(10) || char(10)
      || '#新能源汽车 #汽车产业 #资本市场 #全球经济'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- CNBC: https://www.cnbc.com/2027/01/01/chinas-byd-weak-sales-growth-as-competition-intensifies.html',
    'https://image.cnbcfm.com/api/v1/image/108373886-1791368699021-gettyimages-2244760464-CHINA_BYD.jpeg?v=1796857178&w=1920&h=1080',
    '[{"url":"https://image.cnbcfm.com/api/v1/image/108373886-1791368699021-gettyimages-2244760464-CHINA_BYD.jpeg?v=1796857178&w=1920&h=1080","alt":"比亚迪 2026 年销量增速放缓面临海内外电动车竞争与贸易壁垒新闻配图"}]',
    '["新能源汽车","汽车产业","资本市场","全球经济"]',
    'zh',
    0,
    0,
    '2027-01-01T12:04:00.000Z',
    '2027-01-01T12:04:00.000Z'
  ),
  (
    'trend_20270101_1200_ford_european_bronco_wont_share_platform_with_geely',
    'official_trends',
    '福特新款欧洲版 Bronco 明确不与吉利共享平台，坚持自研架构与西班牙同厂共线'
      || char(10) || char(10)
      || '据汽车媒体 Motor1.com 报道，福特针对欧洲市场规划的全新硬派风格 SUV 车型确认不会借用吉利的整车架构平台，而是继续基于福特自有平台研发，并计划在西班牙瓦伦西亚工厂与 Kuga 车型共线生产，以兼顾欧洲本地制造利用率与品牌基因一致性。'
      || char(10) || char(10)
      || '深度观察：近年来传统欧美车企在电动化转型提速压力下，普遍面临“外购成熟中国新能源平台缩短研发周期”与“守住核心底盘/电子电气架构自主权”的两难抉择。福特此番在欧洲版 Bronco 上坚持自研架构并与现有西班牙产线共线，背后是多重现实考量：既要盘活欧洲既有工厂产能与工会协定、规避跨境整车与核心零部件原产地合规及关税风险，也要避免核心硬派 IP 的底盘调校与供应链话语权旁落。平台合作固然能解燃眉之急，但长期看，产线柔性复用与自主软件定义底盘仍是跨国车企难以割舍的护城河。'
      || char(10) || char(10)
      || '讨论引导：在电动化竞争白热化的今天，你更看好传统欧美车企坚持自研平台慢慢打磨，还是直接与中国车企共享成熟纯电平台换取上市速度？'
      || char(10) || char(10)
      || '#汽车产业 #新能源汽车 #供应链安全 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Motor1.com: https://www.motor1.com/news/820564/ford-europe-bronco-platform/',
    'https://cdn.motor1.com/images/mgl/zx0Nw7/s1/ford-bronco-ev-china.jpg',
    '[{"url":"https://cdn.motor1.com/images/mgl/zx0Nw7/s1/ford-bronco-ev-china.jpg","alt":"福特确认新款欧洲版 Bronco 不与吉利共享平台并将与 Kuga 在西班牙共线生产配图"}]',
    '["汽车产业","新能源汽车","供应链安全","行业观察"]',
    'zh',
    0,
    0,
    '2027-01-01T12:05:00.000Z',
    '2027-01-01T12:05:00.000Z'
  ),
  (
    'trend_20270101_1200_playstation_plus_january_2027_ghost_yotei_legends_kena',
    'official_trends',
    'PlayStation Plus 2027 年 1 月会免阵容公布：《羊蹄山之魂》衍生作与《凯娜》领衔'
      || char(10) || char(10)
      || '据 Game Informer 报道，索尼互动娱乐正式揭晓 2027 年 1 月 PlayStation Plus 会员免费游戏阵容，由《羊蹄山之魂》多人衍生作品《Ghost of Yōtei Legends》与口碑动作冒险佳作《凯娜：精神之桥》（Kena: Bridge of Spirits）领衔，为新年伊始的主机玩家献上高关注度开年大餐。'
      || char(10) || char(10)
      || '深度观察：主机订阅服务的月度会免选品早已不只是单纯的“老游戏清库存”，而是演变为一套精密的 IP 生命周期运营漏斗。将头部第一方新作的多人联机衍生模块《Ghost of Yōtei Legends》放入开年会免，既能借低门槛迅速做大联机匹配池、延长游戏长尾活跃度，又能以“好友拉新”效应直接带动 PS Plus 会员的新年续费转化；搭配《凯娜》这类美术表现优异的中体量精品，则为续作预热与平台口碑提供稳定兜底。在单机 3A 研发成本飙升的背景下，“单机口碑立牌子 + 多人衍生/订阅制稳留存”正成为主机大厂的标准组合拳。'
      || char(10) || char(10)
      || '讨论引导：2027 年 1 月的 PS Plus 会免阵容合你的胃口吗？平时你订阅主机游戏会员主要是为了联机权限，还是冲着每月会免与游戏库？'
      || char(10) || char(10)
      || '#PlayStation #主机游戏 #游戏IP #内容生态'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Game Informer: https://gameinformer.com/2026/12/30/ghost-of-yotei-legends-and-kena-bridge-of-spirits-lead-the-january-2027-playstation-plus',
    'https://static.gameinformer.com/sites/default/files/styles/og_image/public/2026/03/26/1793ec9a/85edd7dc2d9b7658bd80e2e3cac4635b07784318-scaled_copy.jpg.webp',
    '[{"url":"https://static.gameinformer.com/sites/default/files/styles/og_image/public/2026/03/26/1793ec9a/85edd7dc2d9b7658bd80e2e3cac4635b07784318-scaled_copy.jpg.webp","alt":"PlayStation Plus 2027 年 1 月会免游戏阵容公布由羊蹄山之魂衍生作与凯娜领衔配图"}]',
    '["PlayStation","主机游戏","游戏IP","内容生态"]',
    'zh',
    0,
    0,
    '2027-01-01T12:06:00.000Z',
    '2027-01-01T12:06:00.000Z'
  ),
  (
    'trend_20270101_1200_us_2027_housing_market_forecast_mortgage_rates_ai_wildcard',
    'official_trends',
    '2027 年美国房地产市场展望：房贷利率、房价博弈与 AI 产业带来的结构变量'
      || char(10) || char(10)
      || '据 CNBC 汇总多位地产经济学家与机构分析师对 2027 年美国楼市的最新预测，除了长期牵动市场神经的房贷利率走势、存量房库存释放与区域房价分化之外，人工智能产业的爆发正被普遍视为今年房地产市场最大的“不确定结构变量”。'
      || char(10) || char(10)
      || '深度观察：AI 对房地产市场的传导路径正在从概念变为真实的现金流与人口迁移。一方面，超大规模 AI 数据中心与配套电力基建的选址扩张，正直接推高特定能源富集与低地价区域的工业土地、商业配套及工程师居住需求；另一方面，生成式 AI 对传统白领、金融与初级软件岗位的结构性重塑，也开始改变高房价核心都市圈的收入预期与购房杠杆意愿。同时在交易端，AI 自动化估值、智能按揭核保与虚拟看房正在压缩中介摩擦成本，让地产定价更趋实时透明。'
      || char(10) || char(10)
      || '讨论引导：你觉得 AI 产业的快速发展对一二线核心城市的房价长期来看是利好（高薪科技岗位聚集），还是利空（白领岗位替代与远程办公分散化）？'
      || char(10) || char(10)
      || '#人工智能 #全球经济 #资本市场 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- CNBC: https://www.cnbc.com/2026/12/31/2027-housing-market-forecast-mortgage-rates-home-prices-and-ai.html',
    'https://image.cnbcfm.com/api/v1/image/108317066-1780605174833-gettyimages-2279864315-dji_20260604142551_0391_d_jnno5jik.jpeg?v=1780605378&w=1920&h=1080',
    '[{"url":"https://image.cnbcfm.com/api/v1/image/108317066-1780605174833-gettyimages-2279864315-dji_20260604142551_0391_d_jnno5jik.jpeg?v=1780605378&w=1920&h=1080","alt":"2027 年美国房地产市场展望聚焦房贷利率房价博弈与 AI 产业变量航拍配图"}]',
    '["人工智能","全球经济","资本市场","行业观察"]',
    'zh',
    0,
    0,
    '2027-01-01T12:07:00.000Z',
    '2027-01-01T12:07:00.000Z'
  ),
  (
    'trend_20270101_1200_netflix_january_2027_new_original_movies_lineup',
    'official_trends',
    'Netflix 2027 年 1 月新片片单出炉：丹泽尔·华盛顿等影星领衔新年原创电影矩阵'
      || char(10) || char(10)
      || '据流媒体资讯站点 What''s on Netflix 盘点，Netflix 在 2027 年 1 月集中端出多部重磅原创与版权电影，包括由丹泽尔·华盛顿等好莱坞一线影星领衔的新作，覆盖悬疑推理、动作剧情与家庭娱乐等多元题材，全力抢占元旦假期与北半球冬季宅家观影高峰窗口。'
      || char(10) || char(10)
      || '深度观察：流媒体平台的“1 月档期”历来是订阅留存的关键攻防战——用户在圣诞跨年集中消费完重磅内容后，1 月往往是取消自动续费（Churn）的高发期。Netflix 持续通过“一线影星强号召力原创片 + 成熟悬疑系列 IP”的阶梯式排播策略，在算法推荐首页制造高频新鲜感，以此拉低单次拉新获客成本并提升含广告订阅档（Ad-tier）的开机时长与广告填充率。在好莱坞影院窗口期持续摇摆的当下，流媒体工业化制片与精准档期数据调度正越来越像一门精密计算的增长工程。'
      || char(10) || char(10)
      || '讨论引导：新年假期你习惯刷流媒体平台刚上线的原创电影，还是更愿意走进电影院看大银幕？你目前同时保留了几个视频平台会员？'
      || char(10) || char(10)
      || '#Netflix #流媒体 #影视工业 #内容生态'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- What''s on Netflix: https://www.whats-on-netflix.com/what-to-watch/8-best-new-movies-on-netflix-in-january-2027/',
    'https://www.whats-on-netflix.com/wp-content/uploads/2026/12/knives-out-best-new-movies-on-netflix-january-2027.jpg',
    '[{"url":"https://www.whats-on-netflix.com/wp-content/uploads/2026/12/knives-out-best-new-movies-on-netflix-january-2027.jpg","alt":"Netflix 2027 年 1 月新片片单出炉多部明星阵容原创电影上线配图"}]',
    '["Netflix","流媒体","影视工业","内容生态"]',
    'zh',
    0,
    0,
    '2027-01-01T12:08:00.000Z',
    '2027-01-01T12:08:00.000Z'
  ),
  (
    'trend_20270101_1200_netflix_thriller_miniseries_the_twin_new_year_debut',
    'official_trends',
    'Netflix 新年惊悚迷你剧《The Twin》上线引爆德语区热搜，全剧节奏浓缩于单日下午'
      || char(10) || char(10)
      || '据德国影视媒体 moviepilot.de 报道，Netflix 选在新年档期上线的悬疑惊悚限定迷你剧《The Twin》一经开播便迅速引爆德语区及欧洲多国热搜。该剧打破常规多季长剧铺垫，将整季高能冲突与反转高度浓缩在“仅仅一个下午”的时间线内展开，带来极强的窒息感与追剧沉浸度。'
      || char(10) || char(10)
      || '深度观察：“单日时间压缩 + 限定迷你剧（Miniseries）”之所以屡屡在流媒体榜单跑出黑马，背后是推荐算法核心指标——首集留存率与全季完播率——对影视剧作结构的深度反塑。面对短视频与碎片化娱乐对注意力的持续挤压，动辄数十集、慢热铺垫的传统长剧流失率居高不下；而 4 到 6 集、开场五分钟即抛核心悬念、可在单个周末一口气刷完的高密度迷你剧，不仅大幅降低了观众的心理决策门槛，也让平台能以更可控的单集预算在欧洲本土市场高频试错并实现跨语种全球分发。'
      || char(10) || char(10)
      || '讨论引导：现在追剧时，你是更偏爱这种三五集就能一口气看完的高密度迷你剧，还是依然喜欢世界观庞大、能追好几年的长篇连续剧？'
      || char(10) || char(10)
      || '#Netflix #流媒体 #影视工业 #内容生态'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- moviepilot.de: https://www.moviepilot.de/news/the-twin-thriller-miniserie-netflix-start-1166058',
    'https://cdn.moviepilot.de/files/4653af88f765ecb285532aae6a953bed7e70dd55791d4495898c33bdb458/fill/1200/576/the-twin-netflix.jpg',
    '[{"url":"https://cdn.moviepilot.de/files/4653af88f765ecb285532aae6a953bed7e70dd55791d4495898c33bdb458/fill/1200/576/the-twin-netflix.jpg","alt":"Netflix 新年惊悚迷你剧 The Twin 上线引爆德语区热搜剧照配图"}]',
    '["Netflix","流媒体","影视工业","内容生态"]',
    'zh',
    0,
    0,
    '2027-01-01T12:09:00.000Z',
    '2027-01-01T12:09:00.000Z'
  ),
  (
    'trend_20270101_1200_south_africa_digital_piracy_illegal_streaming_creative_loss',
    'official_trends',
    '南非警示数字盗版流媒体危害：非法影视点播正给创意产业造成数十亿损失'
      || char(10) || char(10)
      || '据南非媒体 EWN（Eyewitness News）报道，当地影视版权与广播行业机构发出警示，指出非法 IPTV 盒子与盗版影视流媒体网站的蔓延，正每年给南非本土影视制作与付费电视产业造成数十亿兰特的直接经济损失，严重侵蚀创作者与从业者的生存空间，同时也在将大量观众暴露在恶意软件风险之下。'
      || char(10) || char(10)
      || '深度观察：过去几年全球范围内盗版流媒体出现明显回潮，背后既有经济下行期的消费降级压力，也与正版平台“版权极度碎片化、订阅连年涨价、广告越来越多”脱不开干系。但从技术与安全视角看，现代盗版聚合站与破解机顶盒早已不是单纯的“免费看片”，而是高度产业化的黑灰产流量入口——页面常隐蔽嵌入恶意重定向、加密货币挖矿脚本、钓鱼弹窗甚至安卓木马，极易导致家庭局域网设备沦为肉鸡。反盗版治理除了依靠动态 DRM 版权水印溯源与跨国域名封堵，更需要正版生态在区域差异化定价与跨平台聚合体验上给出更有诚意的解法。'
      || char(10) || char(10)
      || '讨论引导：你认为治理数字影视盗版最有效的方式是加强技术加密与法律打击，还是解决正版平台版权割裂、收费过贵与广告泛滥的痛点？'
      || char(10) || char(10)
      || '#流媒体 #内容生态 #网络安全 #数字政务'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- EWN: https://www.ewn.co.za/watching-pirated-movies-and-series-heres-the-damage-youre-causing/',
    'https://media-cache.primedia-service.com/media/bzum0wql/south-africa-digital-piracy-illegal-streaming-copyright-law.png?width=1200&height=630',
    '[{"url":"https://media-cache.primedia-service.com/media/bzum0wql/south-africa-digital-piracy-illegal-streaming-copyright-law.png?width=1200&height=630","alt":"南非媒体与版权机构警示非法数字盗版流媒体给创意产业造成数十亿损失配图"}]',
    '["流媒体","内容生态","网络安全","数字政务"]',
    'zh',
    0,
    0,
    '2027-01-01T12:10:00.000Z',
    '2027-01-01T12:10:00.000Z'
  ),
  (
    'trend_20270101_1200_singapore_bcrs_200_million_drink_containers_recycled',
    'official_trends',
    '新加坡饮料容器回收计划（BCRS）九个月回收破 2 亿件，智能逆向回收机提速循环经济'
      || char(10) || char(10)
      || '据新加坡媒体 AsiaOne.com 报道，新加坡饮料容器押金返还计划（BCRS）在 2026 年推行的前九个月内，累计回收的饮料塑料瓶与金属罐总量已突破 2 亿件大关，其中仅最近两个月的回收增量就高达 9500 万件，显示公众参与度与全岛回收网络运转效率正迅速爬坡。'
      || char(10) || char(10)
      || '深度观察：押金返还制度（DRS）之所以能在新加坡跑出如此陡峭的增长曲线，核心在于把“环保倡导”转化为了“低摩擦的数字化即时激励闭环”。遍布社区与商超的物联网智能逆向回收机（RVM），通过光学条码与材质传感器毫秒级识别瓶罐、现场压缩减容以降低清运频次，再结合移动支付或交通卡实现押金秒级退还，极大降低了市民参与门槛。对高密度现代化都市而言，这种将政策激励、IoT 终端运维与清分溯源数据打通的基础设施模式，比单纯依赖人工二次分拣更具可持续性与规模效应。'
      || char(10) || char(10)
      || '讨论引导：如果你所在城市在社区和地铁口普及“投瓶扫码秒退押金”的智能饮料瓶回收机，你会坚持把空瓶攒起来去投递吗？'
      || char(10) || char(10)
      || '#新加坡 #气候科技 #绿色能源 #数字政务'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- AsiaOne.com: https://www.asiaone.com/singapore/bcrs-drink-containers-recycling-200-million-returns',
    'https://www.asiaone.com/sites/default/files/styles/article_top_image/public/original_images/Dec2026/BCRS%20200%20million%20drink%20containers%20recycled.jpg?itok=UnpgDcfd',
    '[{"url":"https://www.asiaone.com/sites/default/files/styles/article_top_image/public/original_images/Dec2026/BCRS%20200%20million%20drink%20containers%20recycled.jpg?itok=UnpgDcfd","alt":"新加坡饮料容器回收计划 BCRS 九个月回收突破 2 亿件配图"}]',
    '["新加坡","气候科技","绿色能源","数字政务"]',
    'zh',
    0,
    0,
    '2027-01-01T12:11:00.000Z',
    '2027-01-01T12:11:00.000Z'
  ),
  (
    'trend_20270101_1200_schenectady_approves_ebike_scooter_regulations',
    'official_trends',
    '纽约州斯克内克塔迪市通过电动自行车与滑板车新规，微出行安全监管加速落地'
      || char(10) || char(10)
      || '据美国地方电视台 WRGB（CBS6 Albany）报道，纽约州斯克内克塔迪市议会正式表决通过针对电动自行车（E-bike）与电动滑板车的全新管理条例，对通行路权、速度上限、人行道骑行禁令及公共区域规范停放作出更清晰的法律界定，以回应近年来城市微出行普及带来的交通安全隐忧。'
      || char(10) || char(10)
      || '深度观察：随着锂电池成本下降与即时配送经济扩张，电动两轮车与滑板车已在全球众多城市迅速填补了“最后三公里”的通勤空白，但绝大多数市政道路规划与交通法规仍停留在纯机动车时代。单纯靠事后人工罚款往往执法成本高、威慑力弱，现代城市微出行治理正逐步转向“法规边界 + 技术手段”协同：例如对合规车辆推行电池安全认证（如 UL 标准）防止充电热失控火灾、对共享运营车辆启用高精度地理围栏（Geofencing）自动降速与电子围栏停车校验，并同步补齐非机动车道隔离基建。'
      || char(10) || char(10)
      || '讨论引导：在日常城市出行中，你觉得电动自行车和滑板车最迫切需要规范的是超速改装、人行道混行，还是锂电池室内充电安全问题？'
      || char(10) || char(10)
      || '#新能源汽车 #公共安全 #数字政务 #基础设施'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- WRGB: https://cbs6albany.com/news/local/schenectady-city-council-approves-new-e-bike-and-scooter-regulations',
    'https://cbs6albany.com/resources/media2/16x9/634/1320/41x0/90/ae0bde5d-39d1-4ede-a1bb-bde4f57b237f-EBIKES.jpg',
    '[{"url":"https://cbs6albany.com/resources/media2/16x9/634/1320/41x0/90/ae0bde5d-39d1-4ede-a1bb-bde4f57b237f-EBIKES.jpg","alt":"纽约州斯克内克塔迪市议会通过电动自行车与滑板车微出行安全新规配图"}]',
    '["新能源汽车","公共安全","数字政务","基础设施"]',
    'zh',
    0,
    0,
    '2027-01-01T12:12:00.000Z',
    '2027-01-01T12:12:00.000Z'
  ),
  (
    'trend_20270101_1200_indonesia_ojk_monitors_mnc_bank_liquidity_customer_rights',
    'official_trends',
    '印尼金融监管局（OJK）严密监控 MNC Bank 流动性指标，要求确保储户资金兑付'
      || char(10) || char(10)
      || '据 CNN Indonesia 报道，印度尼西亚金融服务管理局（OJK）宣布正对当地商业银行 MNC Bank 的流动性覆盖与资金运转状况实施密切监控，并明确督促该行及时优化资产负债结构与风控安排，切实保障所有储户的正常提款与合法资金权益。'
      || char(10) || char(10)
      || '深度观察：在移动银行和 7×24 小时实时清算高度普及的今天，中小商业银行的流动性风险传导速度已与传统线下柜台时代不可同日而语——社交媒体上一则未经证实的传闻，叠加手机端一键秒转的便利性，足以在数小时内触发“数字化闪崩挤兑”。这也倒逼各国金融监管机构从“按月/按季事后报表审计”全面升级为实时监管科技（RegTech）穿透监控，通过日内流动性头寸预警、大额异常资金外流监测以及清晰的公开信息披露机制，在恐慌情绪自我强化之前提前稳住市场预期。'
      || char(10) || char(10)
      || '讨论引导：平时配置个人存款和现金理财时，你会重点考察中小银行的资本充足率与监管评级，还是主要优先选择大型国有银行求稳？'
      || char(10) || char(10)
      || '#金融安全 #金融科技 #资本市场 #应急响应'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- CNN Indonesia: https://www.cnnindonesia.com/ekonomi/20261231184242-78-1445016/ojk-pelototi-likuiditas-mnc-bank-minta-hak-nasabah-tetap-dipenuhi',
    'https://akcdn.detik.net.id/visual/2017/08/04/f7d45e67-532f-415b-bd0a-1835b4315e59_169.jpg?w=1200',
    '[{"url":"https://akcdn.detik.net.id/visual/2017/08/04/f7d45e67-532f-415b-bd0a-1835b4315e59_169.jpg?w=1200","alt":"印尼金融监管局 OJK 严密监控 MNC Bank 流动性指标确保储户权益配图"}]',
    '["金融安全","金融科技","资本市场","应急响应"]',
    'zh',
    0,
    0,
    '2027-01-01T12:13:00.000Z',
    '2027-01-01T12:13:00.000Z'
  ),
  (
    'trend_20270101_1200_alpha_bank_warns_external_risks_greek_economy',
    'official_trends',
    'Alpha Bank 预警希腊经济外部风险：欧洲主要经济体增长放缓或抑制外需'
      || char(10) || char(10)
      || '据希腊主流财经媒体 Kathimerini 报道，希腊头部金融机构 Alpha Bank 在最新发布的宏观经济评估报告中发出预警，指出欧元区核心经济体工业与消费动能持续偏弱，可能通过出口贸易、旅游客流及跨境资本流动等渠道对希腊经济增长形成外部掣肘，呼吁加快内部结构性投资以增强抗冲击韧性。'
      || char(10) || char(10)
      || '深度观察：作为高度依赖旅游服务、航运与区域贸易的外向型经济体，希腊的宏观风险预警实际上折射出整个欧洲大陆当前面临的深层结构性困境——德法等传统制造业引擎在能源成本高企、汽车与工业转型迟缓的压力下增速乏力，正不断向南欧及周边经济体溢出负外部性。对于在欧洲开展业务的跨国科技与消费企业而言，这意味着单一押注欧洲本土传统需求的风险正在上升，唯有通过市场多元化布局、强化数字化降本增效并紧跟绿色基建与主权数字投资方向，才能有效对冲区域经济周期波动。'
      || char(10) || char(10)
      || '讨论引导：展望 2027 年全球宏观经济，你认为欧洲经济能借助降息与产业转型走出低迷吗？在全球资产与业务配置中，你更看好哪个区域的增长弹性？'
      || char(10) || char(10)
      || '#全球经济 #资本市场 #金融安全 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- kathimerini: https://www.kathimerini.gr/economy/local/564683512/exoterikoys-kindynoys-gia-tin-elliniki-oikonomia-vlepei-i-alpha-bank/',
    'https://www.kathimerini.gr/wp-content/uploads/2026/12/swm-267e55a8e1fa7fd90b530d0512010b08_biomekhaniashutterstock_792336610-1-1200x630.jpg',
    '[{"url":"https://www.kathimerini.gr/wp-content/uploads/2026/12/swm-267e55a8e1fa7fd90b530d0512010b08_biomekhaniashutterstock_792336610-1-1200x630.jpg","alt":"Alpha Bank 预警欧洲核心经济体增长放缓给希腊经济带来外部风险配图"}]',
    '["全球经济","资本市场","金融安全","行业观察"]',
    'zh',
    0,
    0,
    '2027-01-01T12:14:00.000Z',
    '2027-01-01T12:14:00.000Z'
  ),
  (
    'trend_20270101_1200_italy_2027_pension_inflation_indexation_tightening',
    'official_trends',
    '意大利 2027 年养老金通胀挂钩机制收紧，十年期财政节流规模近 150 亿欧元'
      || char(10) || char(10)
      || '据意大利《共和国报》（la Repubblica）报道，随着 2027 年国家预算法案正式生效，意大利政府进一步收紧养老金分档通胀指数化调整规则，对中高档养老金的通胀补偿比例实施阶梯折减，预计未来十年可累计节流近 150 亿欧元财政支出；首批新年养老金将于 1 月初通过邮政与银行系统按序发放。'
      || char(10) || char(10)
      || '深度观察：意大利是欧洲老龄化程度最高、公共债务率压力最突出的经济体之一，其养老金通胀挂钩机制的反复微调，正是全球老龄化社会在“维持退休群体购买力”与“守住公共财政可持续性”之间艰难走钢丝的缩影。从政务工程视角来看，每次预算法案落地，背后都意味着国家级社保精算引擎、分档税率与豁免条款（如低收入保障条款）规则引擎的高精度重构，以及年初数千万笔养老金跨邮政与商业银行清算网络的高并发零差错发放——任何规则配置偏差都会直接演变为大规模民生投诉。'
      || char(10) || char(10)
      || '讨论引导：面对全球普遍的人口老龄化与社保财政压力，你认为未来个人养老规划中，商业年金与长期自主资产配置应该占到多大比重？'
      || char(10) || char(10)
      || '#全球经济 #数字政务 #金融安全 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- la Repubblica: https://www.repubblica.it/economia/dossier/manovra-finanziaria-legge-di-bilancio/2027/01/01/news/pensioni_ecco_i_tagli_della_befana_chi_non_recupera_l_inflazione_e_chi_ha_la_clausola_di_garanzia-425838775/',
    'https://www.repstatic.it/content/nazionale/img/2026/12/31/191621592-630ccac4-3e2b-4661-826e-ab950c1e46df.jpg',
    '[{"url":"https://www.repstatic.it/content/nazionale/img/2026/12/31/191621592-630ccac4-3e2b-4661-826e-ab950c1e46df.jpg","alt":"意大利 2027 年养老金通胀挂钩规则收紧预计十年节流近 150 亿欧元新闻配图"}]',
    '["全球经济","数字政务","金融安全","行业观察"]',
    'zh',
    0,
    0,
    '2027-01-01T12:15:00.000Z',
    '2027-01-01T12:15:00.000Z'
  ),
  (
    'trend_20270101_1200_us_home_asking_prices_drop_memphis_leads_2026',
    'official_trends',
    '2026 年美国多城挂牌房价显著回落，孟菲斯同比降幅达 10.1% 释放买方喘息空间'
      || char(10) || char(10)
      || '据房产数据平台 Realtor.com 发布的 2026 年度城市房价回顾榜单，美国多个大都市区的住宅挂牌中位价出现明显回调，其中田纳西州孟菲斯以 10.1% 的同比降幅领跌全美，部分南部与中西部城市库存回升、议价空间扩大，为在高利率周期下观望已久的刚需购房者带来了一定喘息机会。'
      || char(10) || char(10)
      || '深度观察：高按揭利率的长尾效应正让美国楼市从疫情后的“普涨狂热”切换为剧烈的“区域再定价”。在过去几年新建供给集中放量、且缺乏顶级科技或金融高薪产业强支撑的都市圈，卖家不得不通过主动下调挂牌价和提供利率买断补贴来加速去化；而对于房产交易平台与金融机构而言，市场拐点期恰恰最考验实时定价模型（AVM）与库存周转预测算法的数据颗粒度——传统的滞后成交均价已无法准确反映微观社区的真实流动性，实时挂牌降价频次与看房转化漏斗正成为更灵敏的领先指标。'
      || char(10) || char(10)
      || '讨论引导：在利率依然偏高、但部分城市挂牌房价已出现 10% 左右回调的窗口期，你认为刚需买家应该择机议价入场，还是继续持币观望等待利率下行？'
      || char(10) || char(10)
      || '#全球经济 #资本市场 #行业观察 #数字化转型'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Realtor.com: https://www.realtor.com/news/trends/home-prices-falling-cities-2026/',
    'https://na.rdcpix.com/e79110bcf06d8068a29f687889b4238dw-c1106989758srd_w1200_q80.jpg',
    '[{"url":"https://na.rdcpix.com/e79110bcf06d8068a29f687889b4238dw-c1106989758srd_w1200_q80.jpg","alt":"2026 年美国多城挂牌房价显著回落孟菲斯同比降幅达 10.1% 房产配图"}]',
    '["全球经济","资本市场","行业观察","数字化转型"]',
    'zh',
    0,
    0,
    '2027-01-01T12:16:00.000Z',
    '2027-01-01T12:16:00.000Z'
  ),
  (
    'trend_20270101_1200_bay_area_atmospheric_river_storm_flood_damage_assessment',
    'official_trends',
    '强“大气河流”风暴横扫旧金山湾区，多地启动灾后评估与防洪排涝抢修'
      || char(10) || char(10)
      || '据 ABC7 Bay Area 持续追踪报道，一场强度的“大气河流”（Atmospheric River）冬季风暴横扫美国旧金山湾区，并为内华达山脉带来数英尺厚降雪。强降雨引发湾区多处低洼路段积水、局部山洪预警与树木倒伏，目前各地市政与应急部门正加紧展开清淤排涝及基础设施受损评估。'
      || char(10) || char(10)
      || '深度观察：作为全球科技与算力创新腹地，旧金山湾区在屡次遭遇极端“大气河流”暴雨时，却屡屡暴露出老旧架空配电网、城市雨水排涝管网与低洼交通干线的物理韧性短板。极端天气频发正加速催生“气象 AI 临近预报 + 市政物联网调度”的深度融合：一方面，基于深度学习的中短期降水预测模型能以更高空间分辨率提前锁定强降雨落区，为水库预泄洪与抢修力量前置部署争取黄金时间；另一方面，区域数据中心、通信基站与核心供电线路也必须把百年一遇级洪涝标准纳入冗余灾备设计。'
      || char(10) || char(10)
      || '讨论引导：面对近年来愈发频繁的极端强降雨与城市内涝，你觉得所在城市最需要优先升级的是地下排水管网、电力通信防灾冗余，还是更精准的实时灾害预警推送？'
      || char(10) || char(10)
      || '#极端天气 #基础设施 #应急响应 #公共安全'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- ABC7 Bay Area: https://abc7news.com/live-updates/bay-area-weather-live-updates-flood-watch-effect-entire-region-storm-dump-several-feet-snow-sierra-nevada/20202007/',
    'https://cdn.abcotvs.com/dip/images/20206400_AP26364066311300.jpg?w=1600',
    '[{"url":"https://cdn.abcotvs.com/dip/images/20206400_AP26364066311300.jpg?w=1600","alt":"强大气河流风暴横扫美国旧金山湾区引发内涝多地启动防洪排涝抢修配图"}]',
    '["极端天气","基础设施","应急响应","公共安全"]',
    'zh',
    0,
    0,
    '2027-01-01T12:17:00.000Z',
    '2027-01-01T12:17:00.000Z'
  ),
  (
    'trend_20270101_1200_french_alps_savoie_snowstorm_avalanche_travel_advisory',
    'official_trends',
    '法国阿尔卑斯山萨瓦省遭遇暴雪与雪崩高风险，交通部门呼吁滑雪返程游客调整行程'
      || char(10) || char(10)
      || '据比利时公共广播机构 VRT 报道，强冬季风暴正携带猛烈降雪与强风侵袭法国阿尔卑斯山区的萨瓦省（Savoie），高海拔区域雪崩风险等级骤升。由于正值新年假期滑雪返程高峰，法国当地及周边跨境交通部门已发布出行警示，呼吁前往或离开阿尔卑斯滑雪胜地的游客提前错峰调整行程并备齐防滑装备。'
      || char(10) || char(10)
      || '深度观察：阿尔卑斯山区在假日集中返程期叠加极端暴雪，极易因单条盘山隧道或山口封路引发跨国级大拥堵与救援通道受阻。现代山地公共安全与智慧交通的痛点，往往不在于气象站测不到暴雪，而在于气象预警、雪崩传感器数据、高速交管临时管制指令与车载/手机导航软件之间的信息断层。如果导航引擎未能秒级同步临时封路与强制雪链路段，仍机械引导车辆驶入山区小路，反而会制造次生被困险情；打通跨国交管实时事件流与离线应急通信覆盖，正是高海拔旅游区防灾体系的关键拼图。'
      || char(10) || char(10)
      || '讨论引导：冬季自驾前往山区或跨城返程遇到暴雪预警时，你会果断改签或提前一天出发避峰，还是更信赖实时导航和四驱雪地胎按原计划出行？'
      || char(10) || char(10)
      || '#极端天气 #公共安全 #应急响应 #基础设施'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- VRT: https://www.vrt.be/vrtnws/nl/2026/12/31/savoie-franse-alpen-sneeuwval-en-lawinegevaar/',
    'https://images.vrt.be/vrtnws_share/2026/12/31/9613b0ca-bfbb-4240-afbe-fa3368554d04.jpg',
    '[{"url":"https://images.vrt.be/vrtnws_share/2026/12/31/9613b0ca-bfbb-4240-afbe-fa3368554d04.jpg","alt":"法国阿尔卑斯山萨瓦省遭遇暴雪与雪崩高风险交通部门发布返程预警配图"}]',
    '["极端天气","公共安全","应急响应","基础设施"]',
    'zh',
    0,
    0,
    '2027-01-01T12:18:00.000Z',
    '2027-01-01T12:18:00.000Z'
  ),
  (
    'trend_20270101_1200_michigan_unemployment_benefits_system_delays_detroit',
    'official_trends',
    '密歇根州失业救济申领系统受阻，底特律大都会居民面临账单积压与失房风险'
      || char(10) || char(10)
      || '据底特律地方电视台 WXYZ 7 News 报道，多名底特律大都会区的失业居民反映，近期在通过密歇根州失业救济线上平台提交核验与申领时屡屡受阻、审批长期停滞。在迟迟无法领到救济金的情况下，不少家庭房租与水电账单不断积压，甚至面临被迫搬离住所的严峻生计危机。'
      || char(10) || char(10)
      || '深度观察：民生保障类政务系统往往隐藏着一种最容易被忽视的“高可用陷阱”——服务器明明返回 HTTP 200，但业务流程却对真实求助者彻底失效。许多州级失业救济平台在经历过大规模身份盗用骗补潮后，上线了极为激进的自动化反欺诈规则与僵硬的身份核验流程，却未配套足够弹性的人工复核队列与清晰的状态透明反馈。一旦正常申领人被误判风控拦截，便陷入漫长的工单黑洞。对于关乎基本生存底线的公共数字服务，系统架构必须把“误杀率（False Positive）SLA”和人工兜底通道置于与防欺诈同等核心的位置。'
      || char(10) || char(10)
      || '讨论引导：在使用政务、金融或社保类线上办理系统时，你遇到过最让人崩溃的“系统卡死或无故风控拦截”体验是什么？你觉得人工客服兜底应该具备怎样的响应底线？'
      || char(10) || char(10)
      || '#数字政务 #高可用架构 #公共安全 #数字化转型'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- WXYZ 7 News Detroit: https://www.wxyz.com/news/metro-detroit-residents-fear-losing-homes-amid-struggles-to-access-unemployment-benefits',
    'https://ewscripps.brightspotcdn.com/dims4/default/e0ff520/2147483647/strip/true/crop/714x375+0+22/resize/1200x630!/quality/90/?url=http%3A%2F%2Fewscripps-brightspot.s3.amazonaws.com%2F01%2Fc5%2F782bf1a74670904f8a8e1af67733%2Fscreenshot-2026-12-29-at-7-32-09-pm.png',
    '[{"url":"https://ewscripps.brightspotcdn.com/dims4/default/e0ff520/2147483647/strip/true/crop/714x375+0+22/resize/1200x630!/quality/90/?url=http%3A%2F%2Fewscripps-brightspot.s3.amazonaws.com%2F01%2Fc5%2F782bf1a74670904f8a8e1af67733%2Fscreenshot-2026-12-29-at-7-32-09-pm.png","alt":"密歇根州失业救济线上申领系统受阻引发底特律居民账单积压新闻配图"}]',
    '["数字政务","高可用架构","公共安全","数字化转型"]',
    'zh',
    0,
    0,
    '2027-01-01T12:19:00.000Z',
    '2027-01-01T12:19:00.000Z'
  ),
  (
    'trend_20270101_1200_michigan_new_2027_laws_gift_card_fraud_minimum_wage',
    'official_trends',
    '2027 年密歇根州多项新法元旦生效：严打礼品卡欺诈并上调最低工资标准'
      || char(10) || char(10)
      || '据美国地方媒体 WWMT 报道，美国密歇根州一系列 2027 年新法规于元旦正式施行，涵盖民生消费与劳工权益多个领域。其中备受关注的条款包括严厉打击“线下篡改卡面条码”及电信诈骗诱导购买预付礼品卡等新型欺诈行为，同时正式上调州内最低工资标准并更新多项驾驶与职场合规细则。'
      || char(10) || char(10)
      || '深度观察：预付礼品卡由于具备“准现金、跨平台匿名核销、难以追回”的特性，近年来已成为电信诈骗团伙和线下卡面掉包黑产最青睐的洗钱工具。单靠收银员口头提醒远远不够，新法规的落地正在倒逼零售商与支付清算网络进行全链路防诈升级：在物理端推行防篡改密封包装与隐藏激活码，在 POS 收银端部署单笔大额/高频买卡自动弹窗拦截与延迟生效机制，并在发卡侧建立跨零售渠道的异常核销黑名单联动。当监管合规与支付风控工程形成闭环，才能真正抬高黑产的作案成本。'
      || char(10) || char(10)
      || '讨论引导：你在超市或线上购买预付礼品卡时，遇到过防诈骗弹窗提醒或大额限购核验吗？你觉得这类风控拦截对保护中老年群体效果明显吗？'
      || char(10) || char(10)
      || '#金融安全 #数字政务 #公共安全 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- WWMT: https://wwmt.com/news/michigan-politics/new-michigan-laws-2027-gift-card-fraud-minimum-wage-lobbying-firewood-workers-drivers-politics-government-state-wwmt',
    'https://wwmt.com/resources/media2/16x9/907/1320/0x85/90/b84335d7-a66f-4b0d-bf44-f585616b034a-lansingcapitol.png',
    '[{"url":"https://wwmt.com/resources/media2/16x9/907/1320/0x85/90/b84335d7-a66f-4b0d-bf44-f585616b034a-lansingcapitol.png","alt":"2027 年密歇根州多项新法规元旦生效严打礼品卡欺诈并上调最低工资配图"}]',
    '["金融安全","数字政务","公共安全","行业观察"]',
    'zh',
    0,
    0,
    '2027-01-01T12:20:00.000Z',
    '2027-01-01T12:20:00.000Z'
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
  'trend_20270101_1200_elon_musk_spacex_grok_5_open_rival_ai_research',
  'trend_20270101_1200_starlink_slowdown_jamming_ukraine_europe_satellite_substitute',
  'trend_20270101_1200_samsung_galaxy_s27_ultra_pro_dummy_camera_redesign',
  'trend_20270101_1200_byd_weakest_sales_growth_six_years_global_ev_competition',
  'trend_20270101_1200_ford_european_bronco_wont_share_platform_with_geely',
  'trend_20270101_1200_playstation_plus_january_2027_ghost_yotei_legends_kena',
  'trend_20270101_1200_us_2027_housing_market_forecast_mortgage_rates_ai_wildcard',
  'trend_20270101_1200_netflix_january_2027_new_original_movies_lineup',
  'trend_20270101_1200_netflix_thriller_miniseries_the_twin_new_year_debut',
  'trend_20270101_1200_south_africa_digital_piracy_illegal_streaming_creative_loss',
  'trend_20270101_1200_singapore_bcrs_200_million_drink_containers_recycled',
  'trend_20270101_1200_schenectady_approves_ebike_scooter_regulations',
  'trend_20270101_1200_indonesia_ojk_monitors_mnc_bank_liquidity_customer_rights',
  'trend_20270101_1200_alpha_bank_warns_external_risks_greek_economy',
  'trend_20270101_1200_italy_2027_pension_inflation_indexation_tightening',
  'trend_20270101_1200_us_home_asking_prices_drop_memphis_leads_2026',
  'trend_20270101_1200_bay_area_atmospheric_river_storm_flood_damage_assessment',
  'trend_20270101_1200_french_alps_savoie_snowstorm_avalanche_travel_advisory',
  'trend_20270101_1200_michigan_unemployment_benefits_system_delays_detroit',
  'trend_20270101_1200_michigan_new_2027_laws_gift_card_fraud_minimum_wage'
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
    'tt_20270101_1200_elon_musk_spacex_grok_5_open_rival_ai_research',
    '2027-01-01:KE:elon-musk-spacex-grok-5-open-rival-ai-research',
    'KE',
    'elon-musk-spacex-grok-5-open-rival-ai-research',
    'elon musk',
    '人工智能',
    '500+',
    500,
    98,
    '[{"title":"Elon Musk says SpaceX won''t stop rival AI researchers from using Grok 5","url":"https://www.businessinsider.com/elon-musk-grok-5-building-rival-ai-research-spacex-anthropic-2027-1","source":"Business Insider","snippet":"SpaceX 推出新一代大模型 Grok 5 后，埃隆·马斯克表态不会在条款上封禁竞品 AI 机构将其用于研究。"}]',
    'Business Insider',
    'published',
    'trend_20270101_1200_elon_musk_spacex_grok_5_open_rival_ai_research',
    '2027-01-01T12:01:00.000Z',
    '2027-01-01T12:01:00.000Z',
    '2027-01-01T12:01:00.000Z'
  ),
  (
    'tt_20270101_1200_starlink_slowdown_jamming_ukraine_europe_satellite_substitute',
    '2027-01-01:CZ:starlink-slowdown-jamming-ukraine-europe-satellite-substitute',
    'CZ',
    'starlink-slowdown-jamming-ukraine-europe-satellite-substitute',
    'starlink',
    '商业航天',
    '200+',
    200,
    96,
    '[{"title":"Slowed by SpaceX, jammed by Russia: Ukraine and allies need a Starlink satellite substitute fast","url":"https://www.militarytimes.com/industry/techwatch/2026/12/31/slowed-by-spacex-jammed-by-russia-ukraine-and-allies-need-a-starlink-satellite-substitute-fast/","source":"Military Times","snippet":"面对复杂电子战干扰与 Starlink 服务速率波动，乌克兰与欧洲盟友正加速推进低轨卫星通信替代方案。"}]',
    'Military Times',
    'published',
    'trend_20270101_1200_starlink_slowdown_jamming_ukraine_europe_satellite_substitute',
    '2027-01-01T12:02:00.000Z',
    '2027-01-01T12:02:00.000Z',
    '2027-01-01T12:02:00.000Z'
  ),
  (
    'tt_20270101_1200_samsung_galaxy_s27_ultra_pro_dummy_camera_redesign',
    '2027-01-01:PH:samsung-galaxy-s27-ultra-pro-dummy-camera-redesign',
    'PH',
    'samsung-galaxy-s27-ultra-pro-dummy-camera-redesign',
    'samsung galaxy s27 ultra price',
    '智能手机',
    '500+',
    500,
    95,
    '[{"title":"Samsung Galaxy S27 Ultra and S27 Pro Dummy Hands-On","url":"https://jamonline.ph/reviews/unboxing-and-hands-on/samsung-galaxy-s27-ultra-pro-dummy-hands-on/","source":"JamOnline.ph","snippet":"三星 Galaxy S27 Ultra 与 S27 Pro 机模上手曝光，展示了全新宽幅横向相机岛与平直直角中框。"}]',
    'JamOnline.ph',
    'published',
    'trend_20270101_1200_samsung_galaxy_s27_ultra_pro_dummy_camera_redesign',
    '2027-01-01T12:03:00.000Z',
    '2027-01-01T12:03:00.000Z',
    '2027-01-01T12:03:00.000Z'
  ),
  (
    'tt_20270101_1200_byd_weakest_sales_growth_six_years_global_ev_competition',
    '2027-01-01:SG:byd-weakest-sales-growth-six-years-global-ev-competition',
    'SG',
    'byd-weakest-sales-growth-six-years-global-ev-competition',
    'byd auto',
    '新能源汽车',
    '200+',
    200,
    96,
    '[{"title":"China''s BYD posts weakest sales growth in six years as EV competition intensifies","url":"https://www.cnbc.com/2027/01/01/chinas-byd-weak-sales-growth-as-competition-intensifies.html","source":"CNBC","snippet":"比亚迪 2026 年销量增速创六年新低，国内价格战与海外关税壁垒带来双重压力。"}]',
    'CNBC',
    'published',
    'trend_20270101_1200_byd_weakest_sales_growth_six_years_global_ev_competition',
    '2027-01-01T12:04:00.000Z',
    '2027-01-01T12:04:00.000Z',
    '2027-01-01T12:04:00.000Z'
  ),
  (
    'tt_20270101_1200_ford_european_bronco_wont_share_platform_with_geely',
    '2027-01-01:IT:ford-european-bronco-wont-share-platform-with-geely',
    'IT',
    'ford-european-bronco-wont-share-platform-with-geely',
    'ford',
    '汽车产业',
    '200+',
    200,
    94,
    '[{"title":"Ford''s New European Bronco Won''t Share a Platform With Geely","url":"https://www.motor1.com/news/820564/ford-europe-bronco-platform/","source":"Motor1.com","snippet":"福特确认新款欧洲版 Bronco 不会与吉利共享平台，将坚持自研架构并在西班牙与 Kuga 同厂共线。"}]',
    'Motor1.com',
    'published',
    'trend_20270101_1200_ford_european_bronco_wont_share_platform_with_geely',
    '2027-01-01T12:05:00.000Z',
    '2027-01-01T12:05:00.000Z',
    '2027-01-01T12:05:00.000Z'
  ),
  (
    'tt_20270101_1200_playstation_plus_january_2027_ghost_yotei_legends_kena',
    '2027-01-01:US:playstation-plus-january-2027-ghost-yotei-legends-kena',
    'US',
    'playstation-plus-january-2027-ghost-yotei-legends-kena',
    'playstation plus january 2027 games',
    'PlayStation',
    '500+',
    500,
    95,
    '[{"title":"Ghost of Yōtei Legends and Kena: Bridge of Spirits Lead the January 2027 PlayStation Plus Lineup","url":"https://gameinformer.com/2026/12/30/ghost-of-yotei-legends-and-kena-bridge-of-spirits-lead-the-january-2027-playstation-plus","source":"Game Informer","snippet":"索尼公布 2027 年 1 月 PlayStation Plus 会免游戏阵容，《Ghost of Yōtei Legends》与《凯娜》领衔。"}]',
    'Game Informer',
    'published',
    'trend_20270101_1200_playstation_plus_january_2027_ghost_yotei_legends_kena',
    '2027-01-01T12:06:00.000Z',
    '2027-01-01T12:06:00.000Z',
    '2027-01-01T12:06:00.000Z'
  ),
  (
    'tt_20270101_1200_us_2027_housing_market_forecast_mortgage_rates_ai_wildcard',
    '2027-01-01:US:us-2027-housing-market-forecast-mortgage-rates-ai-wildcard',
    'US',
    'us-2027-housing-market-forecast-mortgage-rates-ai-wildcard',
    'housing market',
    '全球经济',
    '100+',
    100,
    94,
    '[{"title":"2027 housing market forecast: Mortgage rates, home prices and AI","url":"https://www.cnbc.com/2026/12/31/2027-housing-market-forecast-mortgage-rates-home-prices-and-ai.html","source":"CNBC","snippet":"CNBC 汇总 2027 年美国房地产市场展望，房贷利率、房价博弈与 AI 产业变量成为焦点。"}]',
    'CNBC',
    'published',
    'trend_20270101_1200_us_2027_housing_market_forecast_mortgage_rates_ai_wildcard',
    '2027-01-01T12:07:00.000Z',
    '2027-01-01T12:07:00.000Z',
    '2027-01-01T12:07:00.000Z'
  ),
  (
    'tt_20270101_1200_netflix_january_2027_new_original_movies_lineup',
    '2027-01-01:NL:netflix-january-2027-new-original-movies-lineup',
    'NL',
    'netflix-january-2027-new-original-movies-lineup',
    'best',
    'Netflix',
    '100+',
    100,
    92,
    '[{"title":"8 Best New Movies on Netflix in January 2027","url":"https://www.whats-on-netflix.com/what-to-watch/8-best-new-movies-on-netflix-in-january-2027/","source":"What''s on Netflix","snippet":"Netflix 公布 2027 年 1 月新片片单，丹泽尔·华盛顿等影星领衔新年原创电影矩阵。"}]',
    'What''s on Netflix',
    'published',
    'trend_20270101_1200_netflix_january_2027_new_original_movies_lineup',
    '2027-01-01T12:08:00.000Z',
    '2027-01-01T12:08:00.000Z',
    '2027-01-01T12:08:00.000Z'
  ),
  (
    'tt_20270101_1200_netflix_thriller_miniseries_the_twin_new_year_debut',
    '2027-01-01:DE:netflix-thriller-miniseries-the-twin-new-year-debut',
    'DE',
    'netflix-thriller-miniseries-the-twin-new-year-debut',
    'netflix miniserie thriller neu',
    '流媒体',
    '5000+',
    5000,
    96,
    '[{"title":"The Twin Thriller-Miniserie auf Netflix gestartet","url":"https://www.moviepilot.de/news/the-twin-thriller-miniserie-netflix-start-1166058","source":"moviepilot.de","snippet":"Netflix 新年惊悚限定剧《The Twin》上线引爆德语区热搜，全剧剧情浓缩于单日下午。"}]',
    'moviepilot.de',
    'published',
    'trend_20270101_1200_netflix_thriller_miniseries_the_twin_new_year_debut',
    '2027-01-01T12:09:00.000Z',
    '2027-01-01T12:09:00.000Z',
    '2027-01-01T12:09:00.000Z'
  ),
  (
    'tt_20270101_1200_south_africa_digital_piracy_illegal_streaming_creative_loss',
    '2027-01-01:ZA:south-africa-digital-piracy-illegal-streaming-creative-loss',
    'ZA',
    'south-africa-digital-piracy-illegal-streaming-creative-loss',
    'dstv',
    '内容生态',
    '2000+',
    2000,
    95,
    '[{"title":"Watching pirated movies and series? Here''s the damage you''re causing","url":"https://www.ewn.co.za/watching-pirated-movies-and-series-heres-the-damage-youre-causing/","source":"EWN","snippet":"南非媒体与行业机构警示数字盗版流媒体不仅造成创意产业数十亿损失，更伴随恶意软件隐患。"}]',
    'EWN',
    'published',
    'trend_20270101_1200_south_africa_digital_piracy_illegal_streaming_creative_loss',
    '2027-01-01T12:10:00.000Z',
    '2027-01-01T12:10:00.000Z',
    '2027-01-01T12:10:00.000Z'
  ),
  (
    'tt_20270101_1200_singapore_bcrs_200_million_drink_containers_recycled',
    '2027-01-01:SG:singapore-bcrs-200-million-drink-containers-recycled',
    'SG',
    'singapore-bcrs-200-million-drink-containers-recycled',
    'bcrs 200 million containers returned',
    '气候科技',
    '200+',
    200,
    94,
    '[{"title":"BCRS drink containers recycling hits 200 million returns in Singapore","url":"https://www.asiaone.com/singapore/bcrs-drink-containers-recycling-200-million-returns","source":"AsiaOne.com","snippet":"新加坡饮料容器押金返还计划（BCRS）九个月回收突破 2 亿件，智能逆向回收机提速循环经济。"}]',
    'AsiaOne.com',
    'published',
    'trend_20270101_1200_singapore_bcrs_200_million_drink_containers_recycled',
    '2027-01-01T12:11:00.000Z',
    '2027-01-01T12:11:00.000Z',
    '2027-01-01T12:11:00.000Z'
  ),
  (
    'tt_20270101_1200_schenectady_approves_ebike_scooter_regulations',
    '2027-01-01:MX:schenectady-approves-ebike-scooter-regulations',
    'MX',
    'schenectady-approves-ebike-scooter-regulations',
    'e',
    '公共安全',
    '100+',
    100,
    92,
    '[{"title":"Schenectady City Council approves new e-bike and scooter regulations","url":"https://cbs6albany.com/news/local/schenectady-city-council-approves-new-e-bike-and-scooter-regulations","source":"WRGB","snippet":"纽约州斯克内克塔迪市议会通过电动自行车与滑板车新规，细化路权、限速与停放安全要求。"}]',
    'WRGB',
    'published',
    'trend_20270101_1200_schenectady_approves_ebike_scooter_regulations',
    '2027-01-01T12:12:00.000Z',
    '2027-01-01T12:12:00.000Z',
    '2027-01-01T12:12:00.000Z'
  ),
  (
    'tt_20270101_1200_indonesia_ojk_monitors_mnc_bank_liquidity_customer_rights',
    '2027-01-01:ID:indonesia-ojk-monitors-mnc-bank-liquidity-customer-rights',
    'ID',
    'indonesia-ojk-monitors-mnc-bank-liquidity-customer-rights',
    'mnc bank',
    '金融安全',
    '100+',
    100,
    94,
    '[{"title":"OJK Pelototi Likuiditas MNC Bank, Minta Hak Nasabah Tetap Dipenuhi","url":"https://www.cnnindonesia.com/ekonomi/20261231184242-78-1445016/ojk-pelototi-likuiditas-mnc-bank-minta-hak-nasabah-tetap-dipenuhi","source":"CNN Indonesia","snippet":"印尼金融监管局（OJK）严密监控 MNC Bank 流动性指标，要求确保储户资金正常兑付。"}]',
    'CNN Indonesia',
    'published',
    'trend_20270101_1200_indonesia_ojk_monitors_mnc_bank_liquidity_customer_rights',
    '2027-01-01T12:13:00.000Z',
    '2027-01-01T12:13:00.000Z',
    '2027-01-01T12:13:00.000Z'
  ),
  (
    'tt_20270101_1200_alpha_bank_warns_external_risks_greek_economy',
    '2027-01-01:GR:alpha-bank-warns-external-risks-greek-economy',
    'GR',
    'alpha-bank-warns-external-risks-greek-economy',
    'οικονομία',
    '全球经济',
    '500+',
    500,
    94,
    '[{"title":"Εξωτερικούς κινδύνους για την ελληνική οικονομία βλέπει η Alpha Bank","url":"https://www.kathimerini.gr/economy/local/564683512/exoterikoys-kindynoys-gia-tin-elliniki-oikonomia-vlepei-i-alpha-bank/","source":"kathimerini","snippet":"Alpha Bank 预警欧元区主要经济体增长放缓或抑制希腊外需，呼吁增强结构性投资韧性。"}]',
    'kathimerini',
    'published',
    'trend_20270101_1200_alpha_bank_warns_external_risks_greek_economy',
    '2027-01-01T12:14:00.000Z',
    '2027-01-01T12:14:00.000Z',
    '2027-01-01T12:14:00.000Z'
  ),
  (
    'tt_20270101_1200_italy_2027_pension_inflation_indexation_tightening',
    '2027-01-01:IT:italy-2027-pension-inflation-indexation-tightening',
    'IT',
    'italy-2027-pension-inflation-indexation-tightening',
    'quando pagano le pensioni a gennaio 2027',
    '全球经济',
    '1000+',
    1000,
    95,
    '[{"title":"Pensioni 2027: ecco i tagli e le nuove regole di rivalutazione all''inflazione","url":"https://www.repubblica.it/economia/dossier/manovra-finanziaria-legge-di-bilancio/2027/01/01/news/pensioni_ecco_i_tagli_della_befana_chi_non_recupera_l_inflazione_e_chi_ha_la_clausola_di_garanzia-425838775/","source":"la Repubblica","snippet":"意大利 2027 年收紧养老金通胀挂钩机制，预计十年期财政节流规模近 150 亿欧元。"}]',
    'la Repubblica',
    'published',
    'trend_20270101_1200_italy_2027_pension_inflation_indexation_tightening',
    '2027-01-01T12:15:00.000Z',
    '2027-01-01T12:15:00.000Z',
    '2027-01-01T12:15:00.000Z'
  ),
  (
    'tt_20270101_1200_us_home_asking_prices_drop_memphis_leads_2026',
    '2027-01-01:US:us-home-asking-prices-drop-memphis-leads-2026',
    'US',
    'us-home-asking-prices-drop-memphis-leads-2026',
    'home prices',
    '全球经济',
    '200+',
    200,
    93,
    '[{"title":"Cities Where Home Asking Prices Fell Most in 2026","url":"https://www.realtor.com/news/trends/home-prices-falling-cities-2026/","source":"Realtor.com","snippet":"2026 年美国多城挂牌房价显著回落，孟菲斯同比降幅达 10.1% 释放买方议价空间。"}]',
    'Realtor.com',
    'published',
    'trend_20270101_1200_us_home_asking_prices_drop_memphis_leads_2026',
    '2027-01-01T12:16:00.000Z',
    '2027-01-01T12:16:00.000Z',
    '2027-01-01T12:16:00.000Z'
  ),
  (
    'tt_20270101_1200_bay_area_atmospheric_river_storm_flood_damage_assessment',
    '2027-01-01:US:bay-area-atmospheric-river-storm-flood-damage-assessment',
    'US',
    'bay-area-atmospheric-river-storm-flood-damage-assessment',
    'flash flood warning',
    '极端天气',
    '200+',
    200,
    95,
    '[{"title":"Bay Area weather live updates: Flood watch in effect across region as atmospheric river storm hits","url":"https://abc7news.com/live-updates/bay-area-weather-live-updates-flood-watch-effect-entire-region-storm-dump-several-feet-snow-sierra-nevada/20202007/","source":"ABC7 Bay Area","snippet":"强“大气河流”风暴横扫美国旧金山湾区，多地启动灾后评估与防洪排涝抢修。"}]',
    'ABC7 Bay Area',
    'published',
    'trend_20270101_1200_bay_area_atmospheric_river_storm_flood_damage_assessment',
    '2027-01-01T12:17:00.000Z',
    '2027-01-01T12:17:00.000Z',
    '2027-01-01T12:17:00.000Z'
  ),
  (
    'tt_20270101_1200_french_alps_savoie_snowstorm_avalanche_travel_advisory',
    '2027-01-01:BE:french-alps-savoie-snowstorm-avalanche-travel-advisory',
    'BE',
    'french-alps-savoie-snowstorm-avalanche-travel-advisory',
    'het weer',
    '极端天气',
    '500+',
    500,
    94,
    '[{"title":"Savoie in Franse Alpen getroffen door hevige sneeuwval en lawinegevaar","url":"https://www.vrt.be/vrtnws/nl/2026/12/31/savoie-franse-alpen-sneeuwval-en-lawinegevaar/","source":"VRT","snippet":"法国阿尔卑斯山萨瓦省遭遇暴雪与雪崩高风险，交通部门呼吁滑雪返程游客调整行程。"}]',
    'VRT',
    'published',
    'trend_20270101_1200_french_alps_savoie_snowstorm_avalanche_travel_advisory',
    '2027-01-01T12:18:00.000Z',
    '2027-01-01T12:18:00.000Z',
    '2027-01-01T12:18:00.000Z'
  ),
  (
    'tt_20270101_1200_michigan_unemployment_benefits_system_delays_detroit',
    '2027-01-01:CH:michigan-unemployment-benefits-system-delays-detroit',
    'CH',
    'michigan-unemployment-benefits-system-delays-detroit',
    'unemployment',
    '数字政务',
    '100+',
    100,
    95,
    '[{"title":"Metro Detroit residents fear losing homes amid struggles to access unemployment benefits","url":"https://www.wxyz.com/news/metro-detroit-residents-fear-losing-homes-amid-struggles-to-access-unemployment-benefits","source":"WXYZ 7 News Detroit","snippet":"密歇根州失业救济申领系统受阻，底特律大都会多名失业居民面临账单积压与失房风险。"}]',
    'WXYZ 7 News Detroit',
    'published',
    'trend_20270101_1200_michigan_unemployment_benefits_system_delays_detroit',
    '2027-01-01T12:19:00.000Z',
    '2027-01-01T12:19:00.000Z',
    '2027-01-01T12:19:00.000Z'
  ),
  (
    'tt_20270101_1200_michigan_new_2027_laws_gift_card_fraud_minimum_wage',
    '2027-01-01:IE:michigan-new-2027-laws-gift-card-fraud-minimum-wage',
    'IE',
    'michigan-new-2027-laws-gift-card-fraud-minimum-wage',
    'minimum wage increase budget measures',
    '金融安全',
    '200+',
    200,
    94,
    '[{"title":"New Michigan laws taking effect in 2027 target gift card fraud and raise minimum wage","url":"https://wwmt.com/news/michigan-politics/new-michigan-laws-2027-gift-card-fraud-minimum-wage-lobbying-firewood-workers-drivers-politics-government-state-wwmt","source":"WWMT","snippet":"2027 年密歇根州多项新法元旦生效，严打礼品卡欺诈并上调最低工资标准。"}]',
    'WWMT',
    'published',
    'trend_20270101_1200_michigan_new_2027_laws_gift_card_fraud_minimum_wage',
    '2027-01-01T12:20:00.000Z',
    '2027-01-01T12:20:00.000Z',
    '2027-01-01T12:20:00.000Z'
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
