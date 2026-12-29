-- Idempotent seed migration for 2026-12-29 12:00 UTC batch of 20 AI-polished Chinese trend posts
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
    'trend_20261229_1200_apple_microsoft_japan_weather_forecast_license_compliance',
    'official_trends',
    '日本气象厅点名整改：苹果日本子公司与微软补办气象预报许可'
      || char(10) || char(10)
      || '据 Yahoo!新闻报道，日本气象厅近日指出，苹果通过 iPhone 天气应用等渠道向日本用户提供的天气预报服务构成“无许可预报业务”。随后，苹果日本法人 iTunes（东京）已于 12 月 24 日依法取得《气象业务法》规定的预报业务许可并完成整改，微软（Microsoft）也在收到同类提醒后于同日取得相应资质。'
      || char(10) || char(10)
      || '深度观察：跨国科技巨头在部署全球一体化信息服务（天气、地图、交通与 AI 实时摘要）时，常因依赖海外上游模型或统一接口而忽视属地行业牌照要求。随着各国对关键公共信息与算法预测的属地合规监管趋严，产品国际化架构不仅要做本地化适配，更需要建立“数据来源—属地牌照—合规审计”的自动化风控清单。'
      || char(10) || char(10)
      || '讨论引导：当全球化应用接入自研气象或 AI 预测模型提供本地公共信息服务时，你认为平台应由总部统一合规，还是必须按属地逐国申请专业资质？'
      || char(10) || char(10)
      || '#苹果 #微软 #AI治理 #数字政务'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Yahoo!ニュース: https://news.yahoo.co.jp/pickup/6607472',
    'https://news-pctr.c.yimg.jp/t/news-topics/images/tpc/2026/12/24/40e108594d640e021f45cc983d1fb81c2d3cb516c7e18855ee6169104bfa17fd.jpg',
    '[{"url":"https://news-pctr.c.yimg.jp/t/news-topics/images/tpc/2026/12/24/40e108594d640e021f45cc983d1fb81c2d3cb516c7e18855ee6169104bfa17fd.jpg","alt":"Yahoo新闻报道苹果日本子公司与微软因无许可天气预报遭日本气象厅指出并完成整改配图"}]',
    '["苹果","微软","AI治理","数字政务"]',
    'zh',
    0,
    0,
    '2026-12-29T12:01:00.000Z',
    '2026-12-29T12:01:00.000Z'
  ),
  (
    'trend_20261229_1200_singapore_pools_data_breach_494000_customer_ids',
    'official_trends',
    '新加坡博彩公司遭入侵：约 49.4 万名客户证件号、姓名与住址泄露'
      || char(10) || char(10)
      || '据 Startup Fortune 报道，新加坡博彩公司（Singapore Pools）披露一起网络入侵事件，导致约 49.4 万名客户的身份证件编号、姓名、住址及出生日期等敏感资料外泄，受影响范围主要涉及门店及视频开户渠道。事件引发当地对高敏身份核验数据留存安全的高度关注。'
      || char(10) || char(10)
      || '深度观察：线下门店与远程视频开户（eKYC）环节往往需要将证件影印件与结构化身份信息落盘留存，极易形成高价值的“静态敏感数据池”。从数据安全工程看，开户核验完成后应对原始证件号实施不可逆哈希索引或硬件安全模块（HSM）托管加密，并与业务查询库严格隔离，最大限度降低单点渗透导致的规模化泄露半径。'
      || char(10) || char(10)
      || '讨论引导：在金融与受监管平台的 eKYC 流程中，核验通过后的高敏身份资料是否应该强制“阅后即焚”或脱敏冷存？'
      || char(10) || char(10)
      || '#数据泄露 #网络安全 #隐私保护 #新加坡'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Startup Fortune: https://startupfortune.com/singapore-pools-breach-exposes-id-numbers-of-about-494000-customers/',
    'https://startupfortune.com/wp-content/uploads/2026/12/singpass-nric-numbers-singapore-pools.jpg',
    '[{"url":"https://startupfortune.com/wp-content/uploads/2026/12/singpass-nric-numbers-singapore-pools.jpg","alt":"Startup Fortune 报道新加坡博彩公司遭入侵致约四十九万四千名客户身份资料外泄配图"}]',
    '["数据泄露","网络安全","隐私保护","新加坡"]',
    'zh',
    0,
    0,
    '2026-12-29T12:02:00.000Z',
    '2026-12-29T12:02:00.000Z'
  ),
  (
    'trend_20261229_1200_singapore_gleneagles_mount_elizabeth_hospitals_suspend_online_services',
    'official_trends',
    '新加坡鹰阁、伊丽莎白与百汇东岸医院紧急暂停在线服务，医疗 IT 防线承压'
      || char(10) || char(10)
      || '据亚洲新闻台（CNA）即时快讯报道，新加坡鹰阁医院（Gleneagles）、百汇东岸医院（Parkway East）及伊丽莎白医院（Mount Elizabeth）同期宣布暂停部分在线服务。在新加坡近期连续出现机构网络攻击事件的背景下，医疗集团主动收缩外网入口以保障核心临床系统安全的举措备受关注。'
      || char(10) || char(10)
      || '深度观察：医疗机构的 IT 架构同时承载面向患者的外网预约、缴费门户与院内生命攸关的电子病历（EMR）和检验系统。面对高强度外部威胁，采取“外网门户可熔断、院内临床零依赖”的分层解耦与物理/逻辑隔离架构，才能在遭遇异常流量或安全预警时迅速断尾求生，确保线下诊疗不中断。'
      || char(10) || char(10)
      || '讨论引导：在医疗、交通等关键民生系统中，你认为外网自助门户与内网核心业务之间应如何设计一键熔断与离线降级方案？'
      || char(10) || char(10)
      || '#高可用架构 #企业运维 #网络安全 #新加坡'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- CNA: https://www.channelnewsasia.com/singapore/cna-now-dec-29-live-blog-cybersecurity-6739686',
    'https://dam.mediacorp.sg/image/upload/s--eoIQIw9W--/c_fill,g_auto,h_676,w_1200/f_auto,q_auto/v1/tdy-migration/21791467.JPG?itok=Xk4XUrNt',
    '[{"url":"https://dam.mediacorp.sg/image/upload/s--eoIQIw9W--/c_fill,g_auto,h_676,w_1200/f_auto,q_auto/v1/tdy-migration/21791467.JPG?itok=Xk4XUrNt","alt":"亚洲新闻台报道新加坡鹰阁及伊丽莎白等多家医院暂停在线服务配图"}]',
    '["高可用架构","企业运维","网络安全","新加坡"]',
    'zh',
    0,
    0,
    '2026-12-29T12:03:00.000Z',
    '2026-12-29T12:03:00.000Z'
  ),
  (
    'trend_20261229_1200_taiwan_public_universities_40_grad_programs_zero_enrollment_stem',
    'official_trends',
    '台湾 40 个公立高校硕博班注册率挂零：清大、阳明交大等名校上榜，理工人才涌向产业界'
      || char(10) || char(10)
      || '据联合新闻网（udn）报道，台湾教育主管部门 12 月 29 日公布 115 学年大专新生注册率，共有 40 个公立高校硕博班注册率为零，包括 25 个博士班与 15 个硕士班，清大、阳明交大、成大、中央与中山等顶尖学府均有系所上榜。校方普遍指出，理工背景学生倾向硕士毕业即进入科技与半导体产业就业，攻读博士意愿持续走低。'
      || char(10) || char(10)
      || '深度观察：高薪半导体与 AI 产业对顶尖理工硕士的“虹吸效应”，正在加速重塑高校博士培养与基础科研的人才梯队。长远来看，若学术界缺乏更具竞争力的博士奖助金及“产学联合研发”通道，前沿芯片制程、底层系统软件等长周期攻关领域将面临博士级核心研发人才断层。'
      || char(10) || char(10)
      || '讨论引导：面对科技大厂硕士起薪水涨船高与博士培养周期长的现实落差，你认为产学界应如何改革博士生培养与激励机制？'
      || char(10) || char(10)
      || '#半导体 #行业观察 #软件工程 #硬科技'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- udn: https://udn.com/news/story/6928/9969119',
    'https://pgw.udn.com.tw/gw/photo.php?u=https://uc.udn.com.tw/photo/t3/2026/12/29/35656122.png&M=1&s=Y&x=0&y=0&sw=1200&sh=800&exp=3600',
    '[{"url":"https://pgw.udn.com.tw/gw/photo.php?u=https://uc.udn.com.tw/photo/t3/2026/12/29/35656122.png&M=1&s=Y&x=0&y=0&sw=1200&sh=800&exp=3600","alt":"联合新闻网报道台湾四十个公立高校硕博班注册率挂零及理工人才流向产业界配图"}]',
    '["半导体","行业观察","软件工程","硬科技"]',
    'zh',
    0,
    0,
    '2026-12-29T12:04:00.000Z',
    '2026-12-29T12:04:00.000Z'
  ),
  (
    'trend_20261229_1200_nz_foodstuffs_cyberattack_online_shopping_blackout_sixth_day',
    'official_trends',
    '新西兰超市巨头 Foodstuffs 遭网络攻击：线上购物系统瘫痪进入第六天'
      || char(10) || char(10)
      || '据《新西兰先驱报》（NZ Herald）报道，新西兰最大超市运营商之一 Foodstuffs 因平安夜遭遇网络攻击，旗下 New World 与 PAK’nSAVE 等品牌的线上购物及配送服务已持续中断进入第六天，公司正式向受影响消费者致歉并继续推进系统排查与恢复。'
      || char(10) || char(10)
      || '深度观察：节假日期间人手紧张、变更窗口收紧，向来是勒索软件与供应链入侵的高发时段。当大型零售电商的订单、库存与履约链路被迫离线长达六天，说明灾备体系不仅需要“数据有备份”，更需要能在受污染环境下快速重建干净运行时的“洁净室恢复（Clean Room Recovery）”能力与常态化演练。'
      || char(10) || char(10)
      || '讨论引导：在电商与零售核心系统中，你的团队如何平衡日常备份成本与遭遇勒索攻击后 24 小时内恢复业务（RTO）的硬指标？'
      || char(10) || char(10)
      || '#网络安全 #应急响应 #高可用架构 #企业运维'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- NZ Herald: https://www.nzherald.co.nz/nz/foodstuffs-cyber-attack-new-world-paknsave-online-shopping-blackout-enters-sixth-day/WZFC2ZYHKVAHNADKZPKVSAACPA/',
    'https://www.nzherald.co.nz/resizer/v2/OOMRPDDGAZMAHLCVPRHNRBRFWI.jpg?auth=276eece7671ea6d3ada46109a038706fe09a7b75ed528f90caa25ccd6ee6a93a&width=1200&height=675&quality=70&focal=191%2C101&smart=false',
    '[{"url":"https://www.nzherald.co.nz/resizer/v2/OOMRPDDGAZMAHLCVPRHNRBRFWI.jpg?auth=276eece7671ea6d3ada46109a038706fe09a7b75ed528f90caa25ccd6ee6a93a&width=1200&height=675&quality=70&focal=191%2C101&smart=false","alt":"新西兰先驱报报道超市巨头 Foodstuffs 遭网络攻击致线上购物中断进入第六天配图"}]',
    '["网络安全","应急响应","高可用架构","企业运维"]',
    'zh',
    0,
    0,
    '2026-12-29T12:05:00.000Z',
    '2026-12-29T12:05:00.000Z'
  ),
  (
    'trend_20261229_1200_belgian_banks_suspend_online_access_cyberattack_threats',
    'official_trends',
    '应对新一轮网络攻击威胁：比利时多家银行主动切断部分在线网银访问'
      || char(10) || char(10)
      || '据比利时媒体 La Libre.be 报道，面对近期集中爆发的网络攻击浪潮，比利时多家商业银行紧急升级安全防护等级，其中部分银行采取防御性断网措施，临时暂停外部在线网银访问入口，以阻断潜在的分布式拒绝服务（DDoS）与定向渗透风险。'
      || char(10) || char(10)
      || '深度观察：金融机构宁可承受短时可用性降级也要主动切断外网访问，体现出“资金账本完整性优先于 100% 永远在线”的底线思维。在年末跨年与节假日攻击窗口期，银行侧普遍需要结合上游清洗中心、地理围栏限流与零信任设备指纹，尽可能将防御动作从“全局断网”精细化为“高危流量分级隔离”。'
      || char(10) || char(10)
      || '讨论引导：当金融系统检测到高烈度未知网络攻击时，你认为应优先触发“宁断勿漏”的全局熔断，还是依赖动态风控做局部限流？'
      || char(10) || char(10)
      || '#金融安全 #网络安全 #应急响应 #高可用架构'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- La Libre.be: https://www.lalibre.be/economie/entreprises-startup/2026/12/28/les-banques-face-aux-cyberattaques-cest-une-menace-serieuse-2O6I2YE66NEHZLPKOPG5OBVQ5A/',
    'https://www.lalibre.be/resizer/v2/BK7UUBNWSJGMDKTCX3CXUKARQQ.jpg?auth=304dfb97e531158269e29e2f4399bea9fae86c9279a2a1b6b11a467eb64d48e3&width=1200&height=630&quality=85&focal=2500%2C1667',
    '[{"url":"https://www.lalibre.be/resizer/v2/BK7UUBNWSJGMDKTCX3CXUKARQQ.jpg?auth=304dfb97e531158269e29e2f4399bea9fae86c9279a2a1b6b11a467eb64d48e3&width=1200&height=630&quality=85&focal=2500%2C1667","alt":"比利时媒体 La Libre 报道多家银行因网络攻击威胁暂停在线网银访问配图"}]',
    '["金融安全","网络安全","应急响应","高可用架构"]',
    'zh',
    0,
    0,
    '2026-12-29T12:06:00.000Z',
    '2026-12-29T12:06:00.000Z'
  ),
  (
    'trend_20261229_1200_kazakhstan_channels_mined_bitcoin_into_state_crypto_reserve',
    'official_trends',
    '哈萨克斯坦启动战略级加密挖矿项目：将本土产出比特币直接纳入国家加密储备'
      || char(10) || char(10)
      || '据 ForkLog 报道，哈萨克斯坦副总理兼人工智能与数字发展部长 Zhaslan Madiev 宣布，该国已启动首个战略级比特币挖矿项目，并将部分本土挖矿产出的比特币直接注入国家加密资产储备。该储备最早于 2025 年宣布设立，初期规模预计在 5 亿至 10 亿美元之间，此前主要来源于涉案罚没资产。'
      || char(10) || char(10)
      || '深度观察：将主权能源与合规算力矿场直接绑定国家加密资产储备，标志着部分资源型国家正在探索“富余电力—算力挖矿—主权数字资产储备”的闭环模式。与单纯在二级市场购币不同，合规自挖模式对电网峰谷调峰、托管多签安全以及储备资产的链上透明审计提出了更高工程要求。'
      || char(10) || char(10)
      || '讨论引导：随着越来越多主权国家探索建立比特币或数字资产储备，你认为“能源自挖入库”模式是否比公开市场购入更具可持续性？'
      || char(10) || char(10)
      || '#比特币 #加密货币 #金融科技 #资本市场'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- ForkLog: https://forklog.com/en/kazakhstan-adds-mined-bitcoins-to-state-crypto-reserve/',
    'https://forklog.com/wp-content/uploads/kazakhstan_generic.webp',
    '[{"url":"https://forklog.com/wp-content/uploads/kazakhstan_generic.webp","alt":"ForkLog 报道哈萨克斯坦启动战略级挖矿项目并将本土比特币纳入国家加密储备配图"}]',
    '["比特币","加密货币","金融科技","资本市场"]',
    'zh',
    0,
    0,
    '2026-12-29T12:07:00.000Z',
    '2026-12-29T12:07:00.000Z'
  ),
  (
    'trend_20261229_1200_sony_ps_plus_extra_final_3_games_update_2026',
    'official_trends',
    '索尼 PlayStation Plus Extra 2026 压轴更新上线：英美日区迎来年内最后三款入库游戏'
      || char(10) || char(10)
      || '据 Push Square 报道，索尼 PlayStation Plus Extra 订阅服务 2026 年最后一批三款新增游戏已面向英国、美国和日本地区玩家开放下载。受索尼实验性分区排期策略影响，全球其他地区订阅用户已于上周提前收到该批更新，至此 PS Plus 全档位 2026 年度内容更新正式收官。'
      || char(10) || char(10)
      || '深度观察：主机订阅服务正越来越依赖精细化的“分区灰度排期”与年末留存节点运营，既能平滑全球 CDN 下载峰值，也能测试不同市场对中腰部作品的激活转化率。对游戏开发商而言，通过订阅库在年末长尾期触达增量玩家并带动 DLC 与续作转化，已成为买断制之外的关键商业拼图。'
      || char(10) || char(10)
      || '讨论引导：回顾 2026 年的 PS Plus 与 Game Pass 订阅库更新，你认为高价位主机订阅制对玩家的性价比是在提升还是在稀释？'
      || char(10) || char(10)
      || '#PlayStation #主机游戏 #游戏开发 #内容生态'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Push Square: https://www.pushsquare.com/news/2026/12/3-new-ps-plus-extra-games-available-now-in-final-update-of-2026',
    'https://images.pushsquare.com/5451145c4947d/1280x720.jpg',
    '[{"url":"https://images.pushsquare.com/5451145c4947d/1280x720.jpg","alt":"Push Square 报道索尼 PlayStation Plus Extra 2026 年最后三款入库游戏上线配图"}]',
    '["PlayStation","主机游戏","游戏开发","内容生态"]',
    'zh',
    0,
    0,
    '2026-12-29T12:08:00.000Z',
    '2026-12-29T12:08:00.000Z'
  ),
  (
    'trend_20261229_1200_netflix_teases_20_returning_shows_2027_nfl_christmas_spot',
    'official_trends',
    'Netflix 借 NFL 圣诞大战释放 2027 片单：一口气预告 20 部回归热门剧集'
      || char(10) || char(10)
      || '据 What’s on Netflix 报道，Netflix 在 NFL 圣诞大战直播广告位推出全新年度宣传片，一口气预告了将在 2027 年推出新一季的 20 部回归剧集，涵盖《The Hunting Wives》《The Watcher》《Nobody Wants This》等多部高热度作品，提前锁定新年会员续费预期。'
      || char(10) || char(10)
      || '深度观察：将高并发体育赛事直播（NFL 圣诞大战）作为自有原创剧集的“超级宣发入口”，反映出流媒体平台已经把“直播拉新 + 剧集留存”打通为一体化增长飞轮。从流媒体工程与商业化视角看，体育直播不仅考验全球边缘分发网络（CDN）的抗突发承载力，更是广告套餐（AVOD）与会员年卡转化效率最高的黄金流量池。'
      || char(10) || char(10)
      || '讨论引导：随着 Netflix 等流媒体巨头重金押注顶级体育直播，传统电视网与流媒体在 2027 年的版权争夺战还会进一步白热化吗？'
      || char(10) || char(10)
      || '#Netflix #流媒体 #内容生态 #影视工业'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- What''s on Netflix: https://www.whats-on-netflix.com/news/netflix-teases-20-returning-shows-for-2027-in-new-nfl-christmas-gameday-spot/',
    'https://www.whats-on-netflix.com/wp-content/uploads/2026/12/netflix-returning-slate-2027.jpg',
    '[{"url":"https://www.whats-on-netflix.com/wp-content/uploads/2026/12/netflix-returning-slate-2027.jpg","alt":"What is on Netflix 报道 Netflix 借 NFL 圣诞大战广告预告 2027 年二十部回归剧集配图"}]',
    '["Netflix","流媒体","内容生态","影视工业"]',
    'zh',
    0,
    0,
    '2026-12-29T12:09:00.000Z',
    '2026-12-29T12:09:00.000Z'
  ),
  (
    'trend_20261229_1200_economists_warn_2027_us_inflation_interest_rate_risks',
    'official_trends',
    '新年将至，经济学家预警 2027 年通胀粘性与利率路径不确定性升温'
      || char(10) || char(10)
      || '据《新闻周刊》（Newsweek）报道，随着 2027 年临近，多位经济学家对通胀顽固程度及利率维持高位的风险发出新一轮警告。报道指出，部分美联储官员释放的预期信号显示，若通胀压力再度抬头，2027 年的货币政策路径恐较市场原先预想更为紧缩，令企业融资与消费信贷持续承压。'
      || char(10) || char(10)
      || '深度观察：高利率周期若在 2027 年进一步拉长，对科技行业与重资产 AI 基建的估值折现率将形成直接约束。资本市场会更加严苛地审视 SaaS 公司的自由现金流与 AI 产品的单位经济模型（Unit Economics），工程团队在云资源成本优化（FinOps）与算力投资回报率上的话语权将持续上升。'
      || char(10) || char(10)
      || '讨论引导：如果 2027 年高利率环境继续维持，你认为科技企业最先收紧的会是 AI 算力采购、研发扩编，还是营销增长预算？'
      || char(10) || char(10)
      || '#全球经济 #资本市场 #行业观察 #金融科技'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Newsweek: https://www.newsweek.com/economists-raise-2027-inflation-interest-rate-fears-ahead-of-new-year-12879550',
    'https://assets.newsweek.com/wp-content/uploads/2026/12/AP26343728557693.jpg?w=1200&crop=1',
    '[{"url":"https://assets.newsweek.com/wp-content/uploads/2026/12/AP26343728557693.jpg?w=1200&crop=1","alt":"新闻周刊报道经济学家预警 2027 年美国通胀反弹与利率维持高位风险配图"}]',
    '["全球经济","资本市场","行业观察","金融科技"]',
    'zh',
    0,
    0,
    '2026-12-29T12:10:00.000Z',
    '2026-12-29T12:10:00.000Z'
  ),
  (
    'trend_20261229_1200_southwest_airlines_launches_6_new_nonstop_routes_january_2027',
    'official_trends',
    '美国西南航空 1 月新开 6 条点对点直飞航线，押注二三线城市“空白航点”'
      || char(10) || char(10)
      || '据航空专业媒体 Simple Flying 报道，美国西南航空（Southwest Airlines）将于 2027 年 1 月正式开通 6 条全新直飞航线，其中包括此前并无直航的纳什维尔至威奇托等点对点航线。美国交通部数据显示，该市场过去一年存在近 2 万名中转旅客，西南航空正试图通过精准运力投放激活潜在直飞需求。'
      || char(10) || char(10)
      || '深度观察：航司开辟二三线点对点“薄航线”，高度依赖基于中转票务数据与需求弹性模型的动态收益管理（Revenue Management）。相较于传统枢纽辐射模式，点对点网络虽然能提升单机日利用率并减少旅客中转耗时，但也对航班编排算法、不正常天气下的机组恢复调度提出了更高的实时计算要求。'
      || char(10) || char(10)
      || '讨论引导：在机票价格相近的情况下，你会优先选择中小城市的点对点直飞航班，还是大型枢纽机场班次更密的中转联程？'
      || char(10) || char(10)
      || '#航空出行 #行业观察 #数字化转型 #全球经济'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Simple Flying: https://simpleflying.com/southwest-airlines-launches-6-new-nonstop-routes-in-january-see-full-list/',
    'https://static0.simpleflyingimages.com/wordpress/wp-content/uploads/2026/10/southwest-airlines-boeing-737-max-8-1.jpg?w=1600&h=900&fit=crop',
    '[{"url":"https://static0.simpleflyingimages.com/wordpress/wp-content/uploads/2026/10/southwest-airlines-boeing-737-max-8-1.jpg?w=1600&h=900&fit=crop","alt":"Simple Flying 报道美国西南航空 2027 年 1 月新开六条点对点直飞航线配图"}]',
    '["航空出行","行业观察","数字化转型","全球经济"]',
    'zh',
    0,
    0,
    '2026-12-29T12:11:00.000Z',
    '2026-12-29T12:11:00.000Z'
  ),
  (
    'trend_20261229_1200_eversource_prepares_grid_crews_another_winter_storm_connecticut',
    'official_trends',
    '圣诞夜断电刚过再迎风暴：美东电力巨头 Eversource 提前部署抢修与电网防护'
      || char(10) || char(10)
      || '据美媒 WFSB 报道，在刚刚完成圣诞假期风暴引发的大面积停电抢修后，服务美国东北部的电力公用事业公司 Eversource 宣布提前集结抢修队伍与物资，以应对康涅狄格州等地即将到来的新一轮强风与冬季恶劣天气预警，力争缩短故障定位与复电时长。'
      || char(10) || char(10)
      || '深度观察：连续极端天气正不断考验北美老化架空配电网的脆弱性。现代电力公司正加速引入基于气象预报的故障预测模型、自动化配网开关（FLISR）与微电网储能缓冲，以实现故障区段的秒级自动隔离与自愈供电，将“事后人工巡线抢修”升级为“事前动态预置”。'
      || char(10) || char(10)
      || '讨论引导：面对日益频繁的冬季风暴与极端天气，你认为老旧配电网升级最应优先投入架空线入地、智能自愈开关，还是社区分布式储能？'
      || char(10) || char(10)
      || '#电网韧性 #能源电网 #极端天气 #基础设施'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- WFSB: https://www.wfsb.com/2026/12/27/eversource-prepares-crews-another-round-severe-weather-connecticut/',
    'https://gray-wfsb-prod.gtv-cdn.com/resizer/v2/6HVRV3EZNNBZTAIGQXOGDNIN4Y.jpg?auth=a5bd5949fc4349c405ba9945b15b478ccb57f61bf2fb08b1ca5db59f2f3aa829&width=1200&height=600&smart=true',
    '[{"url":"https://gray-wfsb-prod.gtv-cdn.com/resizer/v2/6HVRV3EZNNBZTAIGQXOGDNIN4Y.jpg?auth=a5bd5949fc4349c405ba9945b15b478ccb57f61bf2fb08b1ca5db59f2f3aa829&width=1200&height=600&smart=true","alt":"WFSB 报道美国电力商 Eversource 圣诞停电后提前部署抢修力量应对新一轮冬季风暴配图"}]',
    '["电网韧性","能源电网","极端天气","基础设施"]',
    'zh',
    0,
    0,
    '2026-12-29T12:12:00.000Z',
    '2026-12-29T12:12:00.000Z'
  ),
  (
    'trend_20261229_1200_european_natural_gas_prices_four_month_low_lng_supply',
    'official_trends',
    '欧洲天然气价格徘徊四个月低点：LNG 航运增量对冲冬季库存偏低隐忧'
      || char(10) || char(10)
      || '据欧洲财经媒体 Business AM 报道，尽管欧洲多国天然气储气库库存仍处于相对偏低水平，但受益于创纪录规模的液化天然气（LNG）货船陆续驶往欧洲及温和气象预期，欧洲基准天然气价格近期依然徘徊在四个月来的低位区间。'
      || char(10) || char(10)
      || '深度观察：欧洲能源结构在逐步摆脱单一管道气依赖后，气价波动高度敏感于全球 LNG 船期、风光发电出力与气温预测的实时联动。对于重度依赖电价成本的数据中心与高耗能制造业而言，将能源采购与绿色 PPA 长协、动态负荷调度相结合，已成为平抑冬季能源价格波动的核心手段。'
      || char(10) || char(10)
      || '讨论引导：在风光新能源占比提升与 LNG 全球化贸易并行的格局下，你认为欧洲数据中心与工业电价在 2027 年会趋于稳定还是继续剧烈震荡？'
      || char(10) || char(10)
      || '#能源电网 #全球经济 #绿色能源 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Business AM: https://businessam.be/europese-aardgasprijzen-schommelen-rond-laagste-niveau-in-vier-maanden/',
    'https://media.businessam.be/myko-makh-gRQ2hAP7e_A-unsplash.jpg',
    '[{"url":"https://media.businessam.be/myko-makh-gRQ2hAP7e_A-unsplash.jpg","alt":"Business AM 报道欧洲天然气价格徘徊四个月低点及冬季能源供应格局配图"}]',
    '["能源电网","全球经济","绿色能源","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-29T12:13:00.000Z',
    '2026-12-29T12:13:00.000Z'
  ),
  (
    'trend_20261229_1200_line_new_year_2027_free_stickers_ecosystem_campaign',
    'official_trends',
    '跨年社交流量战打响：LINE 上架 36 款免费跨年贴图，品牌借官方账号拉新促活'
      || char(10) || char(10)
      || '据风传媒报道，LINE 免费贴图迎来 2027 跨年档期，截至 12 月 29 日共有 36 款主题贴图开放限时下载，涵盖 LINE 购物、星巴克、台新银行、华南银行及台北捷运等联名 IP，多数贴图通过“关注品牌官方账号”即可免费领取，带动节庆前夕社交互动热度攀升。'
      || char(10) || char(10)
      || '深度观察：相较于高昂的开屏广告与短视频买量，“节庆刚需表情包/贴图 + 官方账号关注转化”在东亚即时通讯生态中依然是获客成本极低、自然裂变率极高的增长杠杆。对产品设计团队而言，如何在不打扰用户聊天体验的前提下提升后续官方账号的留存与服务转化，才是决定这波跨年流量能否沉淀为长期资产的关键。'
      || char(10) || char(10)
      || '讨论引导：为了领取限时免费表情包或跨年贴图而关注品牌官方账号后，你通常会保留接收优惠通知，还是领完立刻静音/取关？'
      || char(10) || char(10)
      || '#内容生态 #产品设计 #消费电子 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- 風傳媒: https://www.storm.mg/lifestyle/11195441',
    'https://images.storm.mg/i/w_1600,h_900,g_sm,s_png/gallery/2181723/wWSiaWGieWIKWu2xzDfsngVV5ftz1ffbZTrxLL2e.jpg',
    '[{"url":"https://images.storm.mg/i/w_1600,h_900,g_sm,s_png/gallery/2181723/wWSiaWGieWIKWu2xzDfsngVV5ftz1ffbZTrxLL2e.jpg","alt":"风传媒报道 LINE 跨年档期推出三十六款限时免费联名贴图配图"}]',
    '["内容生态","产品设计","消费电子","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-29T12:14:00.000Z',
    '2026-12-29T12:14:00.000Z'
  ),
  (
    'trend_20261229_1200_hk_queen_mary_hospital_new_clinical_block_opens_jan_11',
    'official_trends',
    '香港玛丽医院新临床大楼下月 11 日启用：34 层设逾 900 病床并配空中救援停机坪'
      || char(10) || char(10)
      || '据香港文汇报报道，香港玛丽医院公布重建及搬迁时间表：总建筑面积 14.4 万平方米、楼高 34 层的临床大楼 1 将于 2027 年 1 月 11 日起分阶段投入服务，急症室于 1 月 20 日迁入，目标在农历新年前完成整体搬迁。新大楼配备逾 900 张病床、26 间手术室，天台直升机坪预计第三季度投用以支援离岛急症转运。'
      || char(10) || char(10)
      || '深度观察：大型教学医院在“不停诊”前提下完成核心急症室与数百张病床的整体切换，本质上是一场高风险的物理与数字系统双线迁移工程。不仅需要精密的医疗设备搬运与院感隔离，更要求 HIS 病历网络、手术室物联网、呼叫调度与空中救援通信系统实现无缝双活切换，确保零服务空窗。'
      || char(10) || char(10)
      || '讨论引导：在大型医院或交通枢纽这类 7×24 不可中断设施的搬迁升级中，你认为最考验团队协同的是实体动线切换，还是底层信息系统割接？'
      || char(10) || char(10)
      || '#基础设施 #公共安全 #数字化转型 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- 香港文匯報: https://www.wenweipo.com/a/202612/29/AP6b338824e4b0ab208cde0baa.html',
    'https://dw-media.wenweipo.com/dams/wwpproduct/image/202612/29/6b338701e4b08bfc210b351c1.jpg',
    '[{"url":"https://dw-media.wenweipo.com/dams/wwpproduct/image/202612/29/6b338701e4b08bfc210b351c1.jpg","alt":"香港文汇报报道玛丽医院新临床大楼将于下月十一日启用并配备空中救援停机坪配图"}]',
    '["基础设施","公共安全","数字化转型","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-29T12:15:00.000Z',
    '2026-12-29T12:15:00.000Z'
  ),
  (
    'trend_20261229_1200_hk_observatory_new_years_eve_cold_front_8c_forecast',
    'official_trends',
    '除夕夜冷锋袭港：香港天文台预测元旦后再现寒冷天气，局部地区下探 8℃'
      || char(10) || char(10)
      || '据香港01报道，香港天文台 12 月 29 日发布最新天气展望，一道冷锋将于除夕夜（31 日）至元旦（1 日）早上横过华南沿岸，受随后的强烈冬季季候风影响，香港元旦假期及下周初气温显著下降，天文台预计下周四部分新界地区最低气温将下探至 8℃，引发市民对跨年户外活动与防寒措施的高度关注。'
      || char(10) || char(10)
      || '深度观察：跨年大型户外聚会叠加突发冷锋降温，对城市精细化气象预报与公共应急联动提出了双重要求。如今多源气象雷达与高分辨率数值天气预报（NWP）已能提前 72 小时以上锁定区域温差，结合市政预警推送、公共交通调度与电网取暖负荷预测，能够显著降低寒潮期间的公共安全风险。'
      || char(10) || char(10)
      || '讨论引导：随着 AI 气象大模型逐步融入日常天气预报，你觉得近期本地降温与极端天气预警的准确度有明显提升吗？'
      || char(10) || char(10)
      || '#极端天气 #公共安全 #气候科技 #基础设施'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- 香港01: https://www.hk01.com/%E5%A4%A9%E6%B0%A3/60426824/%E9%99%A4%E5%A4%95%E5%A4%9C%E5%86%B7%E9%8B%92%E8%A5%B2%E6%B8%AF-%E6%96%B0%E4%B8%80%E5%B9%B4%E5%86%8D%E7%8F%BE%E5%AF%92%E5%86%B7%E5%A4%A9%E6%B0%A3-%E5%A4%A9%E6%96%87%E5%8F%B0%E6%96%99%E4%B8%8B%E5%91%A8%E5%9B%9B%E4%B8%80%E5%8D%80%E5%83%858%E5%BA%A6',
    'https://cdn.hk01.com/di/media/images/dw/20261229/1214553047070412800046187.jpeg/hpVfgzXokbC7MZLjBqY5DKoZ1sdb0NkBCd0vTCzdL0w?v=w1280r16_9',
    '[{"url":"https://cdn.hk01.com/di/media/images/dw/20261229/1214553047070412800046187.jpeg/hpVfgzXokbC7MZLjBqY5DKoZ1sdb0NkBCd0vTCzdL0w?v=w1280r16_9","alt":"香港01报道除夕夜冷锋袭港及香港天文台预测局部低温下探八度配图"}]',
    '["极端天气","公共安全","气候科技","基础设施"]',
    'zh',
    0,
    0,
    '2026-12-29T12:16:00.000Z',
    '2026-12-29T12:16:00.000Z'
  ),
  (
    'trend_20261229_1200_kevin_feige_reflects_avengers_doomsday_mcu_strategy',
    'official_trends',
    '《复联：毁灭之日》后漫威掌门人 Kevin Feige 罕见坦承：多线宇宙联动“难以驾驭”'
      || char(10) || char(10)
      || '据德国影视媒体 Filmstarts 报道，在《复仇者联盟：毁灭之日》（Avengers: Doomsday）引发口碑分歧后，漫威影业总裁 Kevin Feige 在播客节目中罕见坦率复盘，承认长期羡慕漫画中多条故事线自由交织的叙事自由度，但在超大体量院线电影中强行落地这种复杂度确实“极难驾驭”，并透露后续 MCU 创作将更注重聚焦。'
      || char(10) || char(10)
      || '深度观察：超大 IP 宇宙的内容管理与大型软件系统架构极其相似——当并行支线（院线电影 + 流媒体剧集）过度扩张且强耦合时，观众的“上下文切换成本”会迅速突破阈值，导致核心叙事失焦。适时做减法、收敛主线依赖，已成为好莱坞顶级内容工业走出“IP 疲劳”的必修课。'
      || char(10) || char(10)
      || '讨论引导：对于漫威等长线影视宇宙，你更希望看到高度联动、门槛极高的“全员大事件”，还是独立完整、无需补课的单体佳作？'
      || char(10) || char(10)
      || '#影视工业 #内容生态 #流媒体 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Filmstarts: https://www.filmstarts.de/nachrichten/1000239044.html',
    'https://de.web.img2.acsta.net/img/36/f2/36f2b55f96ccfaf9785b9b73ef19f33e.jpg',
    '[{"url":"https://de.web.img2.acsta.net/img/36/f2/36f2b55f96ccfaf9785b9b73ef19f33e.jpg","alt":"Filmstarts 报道漫威总裁 Kevin Feige 复盘复仇者联盟毁灭之日与内容战略配图"}]',
    '["影视工业","内容生态","流媒体","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-29T12:17:00.000Z',
    '2026-12-29T12:17:00.000Z'
  ),
  (
    'trend_20261229_1200_india_parliament_approves_three_gst_law_amendments_business_relief',
    'official_trends',
    '印度议会通过三项 GST 税法核心修订：取消税务官员逮捕权并大幅提高起诉门槛'
      || char(10) || char(10)
      || '据印度媒体 AajTak 报道，印度议会正式批准三项商品及服务税（GST）修订法案，核心内容包括取消税务官员的直接逮捕权、将刑事起诉门槛提高至 5000 万卢比（5 Crore），并将发出说明理由通知的最低涉税金额门槛设定为 1 万卢比，为广大中小企业与商户显著减负。'
      || char(10) || char(10)
      || '深度观察：印度 GST 体系建立在全国统一的电子发票与数字化税务申报网络之上，过去繁琐的争议通知与严厉执法一度成为中小商户与出海科技企业的合规痛点。此次通过立法提高争议与起诉阈值，有助于释放税务行政资源，同时倒逼企业财税 SaaS 与 ERP 系统迅速同步最新校验规则与自动化对账逻辑。'
      || char(10) || char(10)
      || '讨论引导：在出海新兴市场（如印度、东南亚）的业务落地中，你认为财税数字化合规最大的挑战是税制频繁变动，还是本地系统接口对接？'
      || char(10) || char(10)
      || '#全球经济 #数字政务 #金融科技 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- AajTak: https://www.aajtak.in/india/news/story/gst-amendment-bills-parliament-approval-tax-arrest-powers-limit-increase-ntc-pvp-dskc-2733377-2026-12-28',
    'https://akm-img-a-in.tosshub.com/aajtak/images/story/202612/6b3273b4326fd-gst-bill-283530714-16x9.jpg',
    '[{"url":"https://akm-img-a-in.tosshub.com/aajtak/images/story/202612/6b3273b4326fd-gst-bill-283530714-16x9.jpg","alt":"AajTak 报道印度议会通过三项商品及服务税法修订法案为企业减负配图"}]',
    '["全球经济","数字政务","金融科技","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-29T12:18:00.000Z',
    '2026-12-29T12:18:00.000Z'
  ),
  (
    'trend_20261229_1200_malaysia_high_court_influencer_rm100000_instagram_defamation_ruling',
    'official_trends',
    '社交内容合规再敲警钟：马来西亚高等法院判网红因 Instagram 诽谤帖赔偿 10 万令吉'
      || char(10) || char(10)
      || '据 Free Malaysia Today 报道，马来西亚高等法院就一起社交媒体名誉权纠纷作出判决，裁定网红 Santhi Barr 因在 Instagram 发布诽谤性内容，需向原告企业家夫妇赔偿 10 万令吉，并另行承担 3 万令吉诉讼费，同时须在 Instagram 上连续 30 天公开发布道歉声明。'
      || char(10) || char(10)
      || '深度观察：随着短视频与图文社交平台成为商业营销与舆论发酵的主阵地，各国司法机关对 KOL 公开言论的侵权追责与量化判赔正日趋严格。对内容平台与 MCN 机构而言，引入自动化合规预审、证据链存证（防删帖灭证）以及争议内容快速标注机制，已成为降低法律连带风险的基础设施。'
      || char(10) || char(10)
      || '讨论引导：面对社交平台上频发的“先造谣引流、后删帖道歉”现象，你认为高额民事判赔和平台限流封号哪一项更具威慑力？'
      || char(10) || char(10)
      || '#内容生态 #隐私保护 #AI治理 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Free Malaysia Today: https://www.freemalaysiatoday.com/category/nation/2026/12/29/influencer-ordered-to-pay-rm100-000-over-defamatory-instagram-posts',
    'https://www.freemalaysiatoday.com/cdn-cgi/image/quality=80,format=auto,fit=cover,dpr=1,width=1200,height=630,gravity=center/https://media.freemalaysiatoday.com/v3/2026/12/095e3518-f7df-485c-b3a0-b75cf0033bcd-2-TANESHA-VINOD-FASHION-ENTREPRENEUR-RASHEED-HASSAN-LAWYER-MOGANRAJ-FMT-29122026.jpg',
    '[{"url":"https://www.freemalaysiatoday.com/cdn-cgi/image/quality=80,format=auto,fit=cover,dpr=1,width=1200,height=630,gravity=center/https://media.freemalaysiatoday.com/v3/2026/12/095e3518-f7df-485c-b3a0-b75cf0033bcd-2-TANESHA-VINOD-FASHION-ENTREPRENEUR-RASHEED-HASSAN-LAWYER-MOGANRAJ-FMT-29122026.jpg","alt":"Free Malaysia Today 报道马来西亚高等法院判网红因 Instagram 诽谤帖赔偿十万令吉配图"}]',
    '["内容生态","隐私保护","AI治理","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-29T12:19:00.000Z',
    '2026-12-29T12:19:00.000Z'
  ),
  (
    'trend_20261229_1200_canada_maritimes_winter_storm_30000_power_outages',
    'official_trends',
    '强风骤雨横扫加拿大海洋省份：逾 3 万户突发断电，极端天气考验区域配电网韧性'
      || char(10) || char(10)
      || '据加拿大 CTV News 报道，受强风与持续降雨天气系统影响，加拿大海洋省份（Maritimes）截至周二上午已有超过 3 万名电力用户遭遇停电，当地气象部门的大风与暴雨预警仍在持续生效，公用事业部门正紧急调度抢修力量逐片恢复供电。'
      || char(10) || char(10)
      || '深度观察：沿海及广域低密度地区在遭遇大风冻雨时，树障倒伏与输电线路覆冰往往导致大范围级联停电。除了传统物理线路加固外，借助无人机巡检、卫星通信应急基站以及户用储能/V2H（电动汽车反向供电）等分布式能源节点，正在成为提升边缘社区抗灾韧性的务实路径。'
      || char(10) || char(10)
      || '讨论引导：在极端天气导致的区域断电频发背景下，你会考虑为家庭或办公室配置便携储能或支持反向供电（V2H）的新能源车作为备用电源吗？'
      || char(10) || char(10)
      || '#电网韧性 #能源电网 #极端天气 #应急响应'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- CTV News: https://www.ctvnews.ca/atlantic/article/more-than-30k-without-power-in-the-maritimes-wind-and-rain-warnings-still-in-effect/',
    'https://www.ctvnews.ca/resizer/v2/3XGNY3H3BFBTDOJMLMMQQHKTK4.jpeg?smart=true&auth=43cada10b59eb87031ad3aaecc3f2909288abba051b65e600af2af84bbbb28d4&width=1200&height=630',
    '[{"url":"https://www.ctvnews.ca/resizer/v2/3XGNY3H3BFBTDOJMLMMQQHKTK4.jpeg?smart=true&auth=43cada10b59eb87031ad3aaecc3f2909288abba051b65e600af2af84bbbb28d4&width=1200&height=630","alt":"CTV News 报道加拿大海洋省份遭强风骤雨袭击致逾三万户停电配图"}]',
    '["电网韧性","能源电网","极端天气","应急响应"]',
    'zh',
    0,
    0,
    '2026-12-29T12:20:00.000Z',
    '2026-12-29T12:20:00.000Z'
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
  'trend_20261229_1200_apple_microsoft_japan_weather_forecast_license_compliance',
  'trend_20261229_1200_singapore_pools_data_breach_494000_customer_ids',
  'trend_20261229_1200_singapore_gleneagles_mount_elizabeth_hospitals_suspend_online_services',
  'trend_20261229_1200_taiwan_public_universities_40_grad_programs_zero_enrollment_stem',
  'trend_20261229_1200_nz_foodstuffs_cyberattack_online_shopping_blackout_sixth_day',
  'trend_20261229_1200_belgian_banks_suspend_online_access_cyberattack_threats',
  'trend_20261229_1200_kazakhstan_channels_mined_bitcoin_into_state_crypto_reserve',
  'trend_20261229_1200_sony_ps_plus_extra_final_3_games_update_2026',
  'trend_20261229_1200_netflix_teases_20_returning_shows_2027_nfl_christmas_spot',
  'trend_20261229_1200_economists_warn_2027_us_inflation_interest_rate_risks',
  'trend_20261229_1200_southwest_airlines_launches_6_new_nonstop_routes_january_2027',
  'trend_20261229_1200_eversource_prepares_grid_crews_another_winter_storm_connecticut',
  'trend_20261229_1200_european_natural_gas_prices_four_month_low_lng_supply',
  'trend_20261229_1200_line_new_year_2027_free_stickers_ecosystem_campaign',
  'trend_20261229_1200_hk_queen_mary_hospital_new_clinical_block_opens_jan_11',
  'trend_20261229_1200_hk_observatory_new_years_eve_cold_front_8c_forecast',
  'trend_20261229_1200_kevin_feige_reflects_avengers_doomsday_mcu_strategy',
  'trend_20261229_1200_india_parliament_approves_three_gst_law_amendments_business_relief',
  'trend_20261229_1200_malaysia_high_court_influencer_rm100000_instagram_defamation_ruling',
  'trend_20261229_1200_canada_maritimes_winter_storm_30000_power_outages'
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
    'tt_20261229_1200_apple_microsoft_japan_weather_forecast_license_compliance',
    '2026-12-29:JP:apple-microsoft-japan-weather-forecast-license-compliance',
    'JP',
    'apple-microsoft-japan-weather-forecast-license-compliance',
    'apple subsidiary itunes japan and microsoft obtain weather forecast permits after jma warning',
    '苹果',
    '200+',
    200,
    97,
    '[{"title":"米IT2社無許可天気予報を是正 アップル子会社とマイクロソフト","url":"https://news.yahoo.co.jp/pickup/6607472","source":"Yahoo!ニュース","snippet":"Japan Meteorological Agency flagged unlicensed weather forecasts by Apple and Microsoft; Apple subsidiary iTunes Japan and Microsoft both obtained official permits on Dec 24 to remediate."}]',
    'Yahoo!ニュース',
    'published',
    'trend_20261229_1200_apple_microsoft_japan_weather_forecast_license_compliance',
    '2026-12-29T12:01:00.000Z',
    '2026-12-29T12:01:00.000Z',
    '2026-12-29T12:01:00.000Z'
  ),
  (
    'tt_20261229_1200_singapore_pools_data_breach_494000_customer_ids',
    '2026-12-29:SG:singapore-pools-data-breach-494000-customer-ids',
    'SG',
    'singapore-pools-data-breach-494000-customer-ids',
    'singapore pools data breach exposes id numbers of about 494000 customers',
    '数据泄露',
    '5000+',
    5000,
    98,
    '[{"title":"Singapore Pools breach exposes ID numbers of about 494,000 customers","url":"https://startupfortune.com/singapore-pools-breach-exposes-id-numbers-of-about-494000-customers/","source":"Startup Fortune","snippet":"Singapore Pools detected an intrusion exposing ID numbers, names, addresses, and birth dates of roughly 494,000 customers who signed up via branches or video channels."}]',
    'Startup Fortune',
    'published',
    'trend_20261229_1200_singapore_pools_data_breach_494000_customer_ids',
    '2026-12-29T12:02:00.000Z',
    '2026-12-29T12:02:00.000Z',
    '2026-12-29T12:02:00.000Z'
  ),
  (
    'tt_20261229_1200_singapore_gleneagles_mount_elizabeth_hospitals_suspend_online_services',
    '2026-12-29:SG:singapore-gleneagles-mount-elizabeth-hospitals-suspend-online-services',
    'SG',
    'singapore-gleneagles-mount-elizabeth-hospitals-suspend-online-services',
    'singapore gleneagles parkway east mount elizabeth hospitals suspend online services',
    '高可用架构',
    '2000+',
    2000,
    96,
    '[{"title":"CNA Now: Gleneagles, Parkway East, Mount Elizabeth hospitals suspend online services, and other news as it happens","url":"https://www.channelnewsasia.com/singapore/cna-now-dec-29-live-blog-cybersecurity-6739686","source":"CNA","snippet":"Gleneagles, Parkway East, and Mount Elizabeth hospitals in Singapore suspended online services amid heightened local cybersecurity vigilance."}]',
    'CNA',
    'published',
    'trend_20261229_1200_singapore_gleneagles_mount_elizabeth_hospitals_suspend_online_services',
    '2026-12-29T12:03:00.000Z',
    '2026-12-29T12:03:00.000Z',
    '2026-12-29T12:03:00.000Z'
  ),
  (
    'tt_20261229_1200_taiwan_public_universities_40_grad_programs_zero_enrollment_stem',
    '2026-12-29:TW:taiwan-public-universities-40-grad-programs-zero-enrollment-stem',
    'TW',
    'taiwan-public-universities-40-grad-programs-zero-enrollment-stem',
    'taiwan 40 public university graduate programs post zero enrollment including top stem schools',
    '半导体',
    '200+',
    200,
    93,
    '[{"title":"公立大專校院40所碩博班註冊掛蛋 校方：考生程度不達標、專業不符","url":"https://udn.com/news/story/6928/9969119","source":"udn","snippet":"Taiwan education data shows 40 public university graduate programs—25 PhD and 15 Master''s—recorded zero enrollment as STEM graduates opt for immediate tech industry jobs."}]',
    'udn',
    'published',
    'trend_20261229_1200_taiwan_public_universities_40_grad_programs_zero_enrollment_stem',
    '2026-12-29T12:04:00.000Z',
    '2026-12-29T12:04:00.000Z',
    '2026-12-29T12:04:00.000Z'
  ),
  (
    'tt_20261229_1200_nz_foodstuffs_cyberattack_online_shopping_blackout_sixth_day',
    '2026-12-29:NZ:nz-foodstuffs-cyberattack-online-shopping-blackout-sixth-day',
    'NZ',
    'nz-foodstuffs-cyberattack-online-shopping-blackout-sixth-day',
    'foodstuffs apologises as online shopping blackout after christmas eve cyberattack enters sixth day',
    '网络安全',
    '5000+',
    5000,
    97,
    '[{"title":"Foodstuffs apologises as online shopping blackout enters sixth day","url":"https://www.nzherald.co.nz/nz/foodstuffs-cyber-attack-new-world-paknsave-online-shopping-blackout-enters-sixth-day/WZFC2ZYHKVAHNADKZPKVSAACPA/","source":"NZ Herald","snippet":"New Zealand supermarket operator Foodstuffs apologised to customers as an online shopping blackout triggered by a Christmas Eve cyberattack stretched into its sixth day."}]',
    'NZ Herald',
    'published',
    'trend_20261229_1200_nz_foodstuffs_cyberattack_online_shopping_blackout_sixth_day',
    '2026-12-29T12:05:00.000Z',
    '2026-12-29T12:05:00.000Z',
    '2026-12-29T12:05:00.000Z'
  ),
  (
    'tt_20261229_1200_belgian_banks_suspend_online_access_cyberattack_threats',
    '2026-12-29:CH:belgian-banks-suspend-online-access-cyberattack-threats',
    'CH',
    'belgian-banks-suspend-online-access-cyberattack-threats',
    'several belgian banks cut online banking access amid wave of cyberattack threats',
    '金融安全',
    '500+',
    500,
    96,
    '[{"title":"Plusieurs banques belges coupent leurs accès en ligne face aux menaces de cyberattaques","url":"https://www.lalibre.be/economie/entreprises-startup/2026/12/28/les-banques-face-aux-cyberattaques-cest-une-menace-serieuse-2O6I2YE66NEHZLPKOPG5OBVQ5A/","source":"La Libre.be","snippet":"Amid a wave of cyberattacks, several Belgian banks tightened security defenses and temporarily suspended online banking access as a precautionary measure."}]',
    'La Libre.be',
    'published',
    'trend_20261229_1200_belgian_banks_suspend_online_access_cyberattack_threats',
    '2026-12-29T12:06:00.000Z',
    '2026-12-29T12:06:00.000Z',
    '2026-12-29T12:06:00.000Z'
  ),
  (
    'tt_20261229_1200_kazakhstan_channels_mined_bitcoin_into_state_crypto_reserve',
    '2026-12-29:SE:kazakhstan-channels-mined-bitcoin-into-state-crypto-reserve',
    'SE',
    'kazakhstan-channels-mined-bitcoin-into-state-crypto-reserve',
    'kazakhstan launches strategic mining project channeling mined bitcoins into state crypto reserve',
    '比特币',
    '200+',
    200,
    95,
    '[{"title":"Kazakhstan Adds Mined Bitcoins to State Crypto Reserve","url":"https://forklog.com/en/kazakhstan-adds-mined-bitcoins-to-state-crypto-reserve/","source":"ForkLog","snippet":"Kazakhstan launched its first strategic Bitcoin mining project to channel a portion of locally mined BTC directly into its national cryptocurrency reserve."}]',
    'ForkLog',
    'published',
    'trend_20261229_1200_kazakhstan_channels_mined_bitcoin_into_state_crypto_reserve',
    '2026-12-29T12:07:00.000Z',
    '2026-12-29T12:07:00.000Z',
    '2026-12-29T12:07:00.000Z'
  ),
  (
    'tt_20261229_1200_sony_ps_plus_extra_final_3_games_update_2026',
    '2026-12-29:GB:sony-ps-plus-extra-final-3-games-update-2026',
    'GB',
    'sony-ps-plus-extra-final-3-games-update-2026',
    'sony releases final 3 ps plus extra games of 2026 in uk us and japan',
    'PlayStation',
    '200+',
    200,
    92,
    '[{"title":"3 New PS Plus Extra Games Available Now in Final Update of 2026","url":"https://www.pushsquare.com/news/2026/12/3-new-ps-plus-extra-games-available-now-in-final-update-of-2026","source":"Push Square","snippet":"Sony rolled out the final three PS Plus Extra games of 2026 for UK, US, and Japan subscribers, concluding its experimental regional release schedule for the year."}]',
    'Push Square',
    'published',
    'trend_20261229_1200_sony_ps_plus_extra_final_3_games_update_2026',
    '2026-12-29T12:08:00.000Z',
    '2026-12-29T12:08:00.000Z',
    '2026-12-29T12:08:00.000Z'
  ),
  (
    'tt_20261229_1200_netflix_teases_20_returning_shows_2027_nfl_christmas_spot',
    '2026-12-29:NZ:netflix-teases-20-returning-shows-2027-nfl-christmas-spot',
    'NZ',
    'netflix-teases-20-returning-shows-2027-nfl-christmas-spot',
    'netflix teases 20 returning shows for 2027 in nfl christmas gameday spot',
    'Netflix',
    '2000+',
    2000,
    92,
    '[{"title":"Netflix Teases 20 Returning Shows for 2027 in New NFL Christmas Gameday Spot","url":"https://www.whats-on-netflix.com/news/netflix-teases-20-returning-shows-for-2027-in-new-nfl-christmas-gameday-spot/","source":"What''s on Netflix","snippet":"Netflix aired a promo during its NFL Christmas Gameday broadcast teasing 20 returning series slated for 2027, including The Hunting Wives, The Watcher, and Nobody Wants This."}]',
    'What''s on Netflix',
    'published',
    'trend_20261229_1200_netflix_teases_20_returning_shows_2027_nfl_christmas_spot',
    '2026-12-29T12:09:00.000Z',
    '2026-12-29T12:09:00.000Z',
    '2026-12-29T12:09:00.000Z'
  ),
  (
    'tt_20261229_1200_economists_warn_2027_us_inflation_interest_rate_risks',
    '2026-12-29:US:economists-warn-2027-us-inflation-interest-rate-risks',
    'US',
    'economists-warn-2027-us-inflation-interest-rate-risks',
    'economists raise 2027 inflation and interest rate fears ahead of new year',
    '全球经济',
    '100+',
    100,
    93,
    '[{"title":"Economists Raise 2027 Inflation, Interest Rate Fears Ahead of New Year","url":"https://www.newsweek.com/economists-raise-2027-inflation-interest-rate-fears-ahead-of-new-year-12879550","source":"Newsweek","snippet":"Economists are warning of renewed inflation and higher-for-longer interest rate risks heading into 2027, raising borrowing-cost concerns for businesses and households."}]',
    'Newsweek',
    'published',
    'trend_20261229_1200_economists_warn_2027_us_inflation_interest_rate_risks',
    '2026-12-29T12:10:00.000Z',
    '2026-12-29T12:10:00.000Z',
    '2026-12-29T12:10:00.000Z'
  ),
  (
    'tt_20261229_1200_southwest_airlines_launches_6_new_nonstop_routes_january_2027',
    '2026-12-29:US:southwest-airlines-launches-6-new-nonstop-routes-january-2027',
    'US',
    'southwest-airlines-launches-6-new-nonstop-routes-january-2027',
    'southwest airlines launches 6 new nonstop routes in january 2027',
    '航空出行',
    '100+',
    100,
    89,
    '[{"title":"Southwest Airlines Launches 6 New Nonstop Routes In January: See Full List","url":"https://simpleflying.com/southwest-airlines-launches-6-new-nonstop-routes-in-january-see-full-list/","source":"Simple Flying","snippet":"Southwest Airlines is launching six new nonstop routes in January 2027, including previously unserved city pairs such as Nashville to Wichita based on DOT passenger demand data."}]',
    'Simple Flying',
    'published',
    'trend_20261229_1200_southwest_airlines_launches_6_new_nonstop_routes_january_2027',
    '2026-12-29T12:11:00.000Z',
    '2026-12-29T12:11:00.000Z',
    '2026-12-29T12:11:00.000Z'
  ),
  (
    'tt_20261229_1200_eversource_prepares_grid_crews_another_winter_storm_connecticut',
    '2026-12-29:US:eversource-prepares-grid-crews-another-winter-storm-connecticut',
    'US',
    'eversource-prepares-grid-crews-another-winter-storm-connecticut',
    'eversource crews brace for another winter storm after christmas eve power outages',
    '电网韧性',
    '100+',
    100,
    90,
    '[{"title":"Eversource crews brace for another storm after Christmas Eve outages","url":"https://www.wfsb.com/2026/12/27/eversource-prepares-crews-another-round-severe-weather-connecticut/","source":"WFSB","snippet":"Following widespread holiday storm outages, utility operator Eversource is pre-staging crews and grid recovery resources ahead of another severe weather round in Connecticut."}]',
    'WFSB',
    'published',
    'trend_20261229_1200_eversource_prepares_grid_crews_another_winter_storm_connecticut',
    '2026-12-29T12:12:00.000Z',
    '2026-12-29T12:12:00.000Z',
    '2026-12-29T12:12:00.000Z'
  ),
  (
    'tt_20261229_1200_european_natural_gas_prices_four_month_low_lng_supply',
    '2026-12-29:NL:european-natural-gas-prices-four-month-low-lng-supply',
    'NL',
    'european-natural-gas-prices-four-month-low-lng-supply',
    'european natural gas prices hover near four month low despite low storage levels',
    '能源电网',
    '1000+',
    1000,
    92,
    '[{"title":"Europese aardgasprijzen schommelen rond laagste niveau in vier maanden","url":"https://businessam.be/europese-aardgasprijzen-schommelen-rond-laagste-niveau-in-vier-maanden/","source":"Business AM","snippet":"European natural gas prices are hovering near a four-month low as record LNG shipments head toward Europe, helping offset concerns over relatively tight winter storage levels."}]',
    'Business AM',
    'published',
    'trend_20261229_1200_european_natural_gas_prices_four_month_low_lng_supply',
    '2026-12-29T12:13:00.000Z',
    '2026-12-29T12:13:00.000Z',
    '2026-12-29T12:13:00.000Z'
  ),
  (
    'tt_20261229_1200_line_new_year_2027_free_stickers_ecosystem_campaign',
    '2026-12-29:TW:line-new-year-2027-free-stickers-ecosystem-campaign',
    'TW',
    'line-new-year-2027-free-stickers-ecosystem-campaign',
    'line releases 36 free new year 2027 stickers with brand official account tie ins',
    '内容生态',
    '200+',
    200,
    88,
    '[{"title":"再不領就沒了！LINE免費貼圖「新年快樂、羊年祝福、早安晚安」一次看，1 款明天起停止下載","url":"https://www.storm.mg/lifestyle/11195441","source":"風傳媒","snippet":"LINE rolled out 36 free New Year 2027 stickers across brand official accounts including Starbucks, Taishin Bank, and Taipei Metro to drive festive messaging engagement."}]',
    '風傳媒',
    'published',
    'trend_20261229_1200_line_new_year_2027_free_stickers_ecosystem_campaign',
    '2026-12-29T12:14:00.000Z',
    '2026-12-29T12:14:00.000Z',
    '2026-12-29T12:14:00.000Z'
  ),
  (
    'tt_20261229_1200_hk_queen_mary_hospital_new_clinical_block_opens_jan_11',
    '2026-12-29:HK:hk-queen-mary-hospital-new-clinical-block-opens-jan-11',
    'HK',
    'hk-queen-mary-hospital-new-clinical-block-opens-jan-11',
    'hong kong queen mary hospital new clinical block 1 to open january 11 with 900 beds and helipad',
    '基础设施',
    '100+',
    100,
    90,
    '[{"title":"（有片）瑪麗醫院新臨床大樓下月11日啟用直升機坪料第三季運作支援離島區病人- 新聞","url":"https://www.wenweipo.com/a/202612/29/AP6b338824e4b0ab208cde0baa.html","source":"香港文匯報","snippet":"Hong Kong''s Queen Mary Hospital announced its 34-story Clinical Block 1 with over 900 beds and 26 operating theatres will open Jan 11, with its helipad slated for Q3."}]',
    '香港文匯報',
    'published',
    'trend_20261229_1200_hk_queen_mary_hospital_new_clinical_block_opens_jan_11',
    '2026-12-29T12:15:00.000Z',
    '2026-12-29T12:15:00.000Z',
    '2026-12-29T12:15:00.000Z'
  ),
  (
    'tt_20261229_1200_hk_observatory_new_years_eve_cold_front_8c_forecast',
    '2026-12-29:HK:hk-observatory-new-years-eve-cold-front-8c-forecast',
    'HK',
    'hk-observatory-new-years-eve-cold-front-8c-forecast',
    'hong kong observatory forecasts new years eve cold front dropping temperatures to 8c',
    '极端天气',
    '2000+',
    2000,
    89,
    '[{"title":"除夕夜冷鋒襲港 新一年再現寒冷天氣 天文台料下周四一區僅8度","url":"https://www.hk01.com/%E5%A4%A9%E6%B0%A3/60426824/%E9%99%A4%E5%A4%95%E5%A4%9C%E5%86%B7%E9%8B%92%E8%A5%B2%E6%B8%AF-%E6%96%B0%E4%B8%80%E5%B9%B4%E5%86%8D%E7%8F%BE%E5%AF%92%E5%86%B7%E5%A4%A9%E6%B0%A3-%E5%A4%A9%E6%96%87%E5%8F%B0%E6%96%99%E4%B8%8B%E5%91%A8%E5%9B%9B%E4%B8%80%E5%8D%80%E5%83%858%E5%BA%A6","source":"香港01","snippet":"The Hong Kong Observatory forecast a cold front sweeping southern China on New Year''s Eve into Jan 1, with temperatures expected to drop as low as 8°C in some areas next week."}]',
    '香港01',
    'published',
    'trend_20261229_1200_hk_observatory_new_years_eve_cold_front_8c_forecast',
    '2026-12-29T12:16:00.000Z',
    '2026-12-29T12:16:00.000Z',
    '2026-12-29T12:16:00.000Z'
  ),
  (
    'tt_20261229_1200_kevin_feige_reflects_avengers_doomsday_mcu_strategy',
    '2026-12-29:DE:kevin-feige-reflects-avengers-doomsday-mcu-strategy',
    'DE',
    'kevin-feige-reflects-avengers-doomsday-mcu-strategy',
    'marvel chief kevin feige reflects candidly on avengers doomsday and mcu storytelling',
    '影视工业',
    '500+',
    500,
    89,
    '[{"title":"\"Das hat nicht funktioniert\": Nach \"Avengers: Doomsday\" spricht der Marvel-Chef Klartext – und macht mir endlich Hoffnung","url":"https://www.filmstarts.de/nachrichten/1000239044.html","source":"Filmstarts","snippet":"Following polarized reception to Avengers: Doomsday, Marvel Studios chief Kevin Feige candidly acknowledged the difficulty of managing sprawling comic-style crossovers on film."}]',
    'Filmstarts',
    'published',
    'trend_20261229_1200_kevin_feige_reflects_avengers_doomsday_mcu_strategy',
    '2026-12-29T12:17:00.000Z',
    '2026-12-29T12:17:00.000Z',
    '2026-12-29T12:17:00.000Z'
  ),
  (
    'tt_20261229_1200_india_parliament_approves_three_gst_law_amendments_business_relief',
    '2026-12-29:IN:india-parliament-approves-three-gst-law-amendments-business-relief',
    'IN',
    'india-parliament-approves-three-gst-law-amendments-business-relief',
    'india parliament approves three major gst amendment bills easing compliance for businesses',
    '全球经济',
    '200+',
    200,
    90,
    '[{"title":"कारोबारियों को बड़ी राहत! GST कानून में तीन बड़े बदलावों को संसद की मंजूरी","url":"https://www.aajtak.in/india/news/story/gst-amendment-bills-parliament-approval-tax-arrest-powers-limit-increase-ntc-pvp-dskc-2733377-2026-12-28","source":"AajTak","snippet":"India''s Parliament approved three GST amendment bills removing tax officers'' arrest powers, raising the criminal prosecution threshold to Rs 5 crore, and setting a Rs 10,000 show-cause floor."}]',
    'AajTak',
    'published',
    'trend_20261229_1200_india_parliament_approves_three_gst_law_amendments_business_relief',
    '2026-12-29T12:18:00.000Z',
    '2026-12-29T12:18:00.000Z',
    '2026-12-29T12:18:00.000Z'
  ),
  (
    'tt_20261229_1200_malaysia_high_court_influencer_rm100000_instagram_defamation_ruling',
    '2026-12-29:MY:malaysia-high-court-influencer-rm100000-instagram-defamation-ruling',
    'MY',
    'malaysia-high-court-influencer-rm100000-instagram-defamation-ruling',
    'malaysia high court orders influencer to pay rm100000 over defamatory instagram posts',
    '内容生态',
    '200+',
    200,
    89,
    '[{"title":"Influencer ordered to pay RM100,000 over defamatory Instagram posts","url":"https://www.freemalaysiatoday.com/category/nation/2026/12/29/influencer-ordered-to-pay-rm100-000-over-defamatory-instagram-posts","source":"Free Malaysia Today","snippet":"A Malaysian High Court ordered influencer Santhi Barr to pay RM100,000 in damages plus RM30,000 in costs and publish a 30-day apology over defamatory Instagram posts."}]',
    'Free Malaysia Today',
    'published',
    'trend_20261229_1200_malaysia_high_court_influencer_rm100000_instagram_defamation_ruling',
    '2026-12-29T12:19:00.000Z',
    '2026-12-29T12:19:00.000Z',
    '2026-12-29T12:19:00.000Z'
  ),
  (
    'tt_20261229_1200_canada_maritimes_winter_storm_30000_power_outages',
    '2026-12-29:CA:canada-maritimes-winter-storm-30000-power-outages',
    'CA',
    'canada-maritimes-winter-storm-30000-power-outages',
    'more than 30000 without power in canada maritimes amid wind and rain warnings',
    '电网韧性',
    '1000+',
    1000,
    90,
    '[{"title":"More than 30K without power in the Maritimes, wind and rain warnings still in effect","url":"https://www.ctvnews.ca/atlantic/article/more-than-30k-without-power-in-the-maritimes-wind-and-rain-warnings-still-in-effect/","source":"CTV News","snippet":"More than 30,000 utility customers lost power across Canada''s Maritime provinces Tuesday morning as severe wind and rainfall warnings remained in effect."}]',
    'CTV News',
    'published',
    'trend_20261229_1200_canada_maritimes_winter_storm_30000_power_outages',
    '2026-12-29T12:20:00.000Z',
    '2026-12-29T12:20:00.000Z',
    '2026-12-29T12:20:00.000Z'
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
