-- Idempotent seed migration for 2026-12-23 16:00 UTC batch of 20 AI-polished Chinese trend posts
-- Authored by official_trends, synced with post_tags, trend_topics, topic_stats, and users.posts_count

-- 1. Seed 20 trend posts into posts table (idempotent via INSERT OR IGNORE)
INSERT OR IGNORE INTO posts (
  id,
  author_id,
  content,
  image_url,
  images_json,
  tags_json,
  likes_count,
  comments_count,
  created_at,
  updated_at
)
VALUES
  (
    'trend_20261223_1600_nasa_voyager_1_resumes_science_data_45_year_old_fix',
    'official_trends',
    '跨越星际的「古董级容错奇迹」！NASA 启用 45 年前备用硬件方案，失联逾月的旅行者 1 号重新传回科学数据'
      || char(10) || char(10)
      || '据 CNN 报道，在经历长达一个多月的科学数据回传中断后，NASA 工程师通过切换并启用一套距今已有 45 年历史的备用硬件与无线电通信绕行方案，成功让身处星际空间的旅行者 1 号（Voyager 1）探测器恢复向地球传输科学观测数据。'
      || char(10) || char(10)
      || '深度观察：这堪称人类航天与嵌入式系统工程史上最具教科书意义的「优雅降级（Graceful Degradation）」范本。旅行者 1 号发回一束无线电信号仅单程就需要超过 22 小时，机载计算机内存以 KB 计、放射性同位素热电偶供电逐年衰减，且没有任何物理返修可能。当年 JPL 设计团队在硬件冗余、低耦合指令集和模拟/数字混合旁路链路上的前瞻性留白，使得 45 年后的工程师依然能像「远程给老式收音机飞线」一样绕开老化模块。对于当下动辄追求高频重构、缺乏长期向后兼容意识的现代软件与云基础设施而言，这种把「数十年后如何自救」写进第一代架构基因的工程克制与文档沉淀，显得尤为珍贵。'
      || char(10) || char(10)
      || '讨论引导：在追求快速迭代的软件与硬件工程时代，你认为「冗余设计与可降级能力」在你的日常系统架构里应该占多大权重？你见过最令人佩服的老旧系统自救案例是什么？'
      || char(10) || char(10)
      || '#航天科技 #旅行者1号 #NASA #系统可靠性'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- CNN: https://www.cnn.com/2026/12/23/science/voyager-1-resumes-science-data',
    'https://media.cnn.com/api/v1/images/stellar/prod/pia17462.jpg?c=16x9&q=w_800,c_fill',
    '[{"url":"https://media.cnn.com/api/v1/images/stellar/prod/pia17462.jpg?c=16x9&q=w_800,c_fill","alt":"NASA 旅行者 1 号深空探测器艺术示意图"}]',
    '["航天科技","旅行者1号","NASA","系统可靠性"]',
    0,
    0,
    '2026-12-23T16:01:00.000Z',
    '2026-12-23T16:01:00.000Z'
  ),
  (
    'trend_20261223_1600_uk_hmrc_cyberattack_8_5m_data_theft_ico_reprimand',
    'official_trends',
    '850 万纳税人数据遭窃！英国税务海关总署（HMRC）被监管机构正式训诫，政务核心库安全与透明披露机制遭拷问'
      || char(10) || char(10)
      || '据 BBC 报道，英国信息专员办公室（ICO）近日就导致 850 万人个人数据被窃的黑客攻击事件，对英国税务海关总署（HMRC）发出正式监管训诫，直指其存在多项基础安全防护失职。事件引发英国政界强烈问责与辞职呼声，HMRC 方面则公开否认外界关于其「试图掩盖入侵事实」的指控。'
      || char(10) || char(10)
      || '深度观察：国家级税务机关掌握着一国居民最完整、最难变更的静态身份与财务档案（国民保险号、收入税单、家庭住址、银行退税账户），一旦在鉴权、异常流量检测或遗留接口治理上出现防线缺口，其后果绝非一次性的账单损失，而是长达数年的身份盗用、虚假退税欺诈与精准社会工程学攻击长尾。更值得关注的是，这起风波不仅暴露了大型公共部门 IT 现代化改造缓慢的技术债，也凸显出「事故响应透明度」与「公众信任」之间的微妙张力——当监管调查落地前机构被质疑信息披露不充分，信任崩塌的代价往往远高于安全加固本身。'
      || char(10) || char(10)
      || '讨论引导：面对掌握海量公民敏感数据的国家级政务与税务系统，你认为除了强制多因素认证和零信任架构外，是否应当对重大安全事故实行「72 小时内强制公开披露 + 独立第三方审计」？'
      || char(10) || char(10)
      || '#网络安全 #数据泄露 #英国政务 #隐私监管'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- BBC: https://www.bbc.co.uk/news/articles/cjlyy6wxwpkxo',
    'https://ichef.bbci.co.uk/ace/branded_news/1200/cpsprodpb/7b3c/live/a3590c60-fdeb-11f1-857b-116d6e26972c.jpg',
    '[{"url":"https://ichef.bbci.co.uk/ace/branded_news/1200/cpsprodpb/7b3c/live/a3590c60-fdeb-11f1-857b-116d6e26972c.jpg","alt":"英国税务海关总署数据泄露事件与监管问责配图"}]',
    '["网络安全","数据泄露","英国政务","隐私监管"]',
    0,
    0,
    '2026-12-23T16:02:00.000Z',
    '2026-12-23T16:02:00.000Z'
  ),
  (
    'trend_20261223_1600_us_local_voters_reject_ai_data_centers_2027_siting',
    'official_trends',
    '「答案是 No！」美国多地选民公投叫停超大规模数据中心，2027 年 AI 算力基建遭遇地方电力与民生阻力'
      || char(10) || char(10)
      || '据 Ars Technica 报道，在近期美国多地地方投票中，不少社区选民明确投票否决了超大规模 AI 数据中心的落地审批。居民普遍担忧巨型算力园区推高当地居民电价、消耗紧缺淡水资源并抬升生活成本，这让科技巨头与政策制定者在迈入 2027 年之际面临棘手的选址与扩容难题。'
      || char(10) || char(10)
      || '深度观察：这标志着 AI 基础设施的真正瓶颈，正从「GPU 芯片产能与 HBM 封装」彻底外溢至「地方电网承载力、水资源分配与社区政治许可（Social License）」。与传统制造工厂不同，百兆瓦级 AI 数据中心在建设期过后提供的长期本地就业岗位相对有限，却会以 7x24 小时满载功耗深刻改变区域电网峰谷结构与电价分摊模型。当科技巨头承诺的税收优惠难以直接对冲居民每月的电费账单涨幅时，NIMBY（邻避效应）便迅速从环保议题演变为民生选票议题。2027 年起，能否自带独立电源（如核电 SMR、燃气轮机或光储微网）、采用闭环无水液冷以及建立透明的社区电价补贴机制，将成为超算选址能否过关的硬门槛。'
      || char(10) || char(10)
      || '讨论引导：如果你居住的城市附近计划引入一座大型 AI 算力中心，在「地方财政税收增加」和「潜在电价水资源压力」之间，你会支持还是反对？科技巨头应该怎样补偿当地社区才算合理？'
      || char(10) || char(10)
      || '#算力基建 #数据中心 #人工智能 #能源电网'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Ars Technica: https://arstechnica.com/tech-policy/2026/12/the-answer-is-no-what-comes-next-after-americans-voted-against-data-centers/',
    'https://cdn.arstechnica.net/wp-content/uploads/2026/12/GettyImages-2298538510-1024x648.jpg',
    '[{"url":"https://cdn.arstechnica.net/wp-content/uploads/2026/12/GettyImages-2298538510-1024x648.jpg","alt":"美国地方选民抵制大型 AI 数据中心建设配图"}]',
    '["算力基建","数据中心","人工智能","能源电网"]',
    0,
    0,
    '2026-12-23T16:03:00.000Z',
    '2026-12-23T16:03:00.000Z'
  ),
  (
    'trend_20261223_1600_jdcom_strategic_investment_dreame_robotics_supply_chain',
    'official_trends',
    '关键时刻递出救生索！京东宣布战略投资资金承压的追觅科技（Dreame），加码高速马达技术与全球供应链'
      || char(10) || char(10)
      || '据《南华早报》（SCMP）报道，在扫地机器人大厂追觅科技（Dreame）临时退出 CES 引发外界对其现金流与经营压力的高度关注几天后，京东宣布向追觅科技注入战略投资，旨在稳固上游供应链与核心研发团队，并押注追觅在高速数字马达、清洁机器人技术及海外渠道上的长期价值。'
      || char(10) || char(10)
      || '深度观察：这笔产业资本救援背后，折射出中国消费硬件出海龙头在「高研发 + 多品类盲目扩张」周期后的冷峻洗牌。清洁机器人赛道看似毛利可观，实则高度吃现金流——一边要持续投入激光雷达、端侧视觉避障与仿生机械臂研发，一边要承担欧美线下渠道铺货账期与巨额营销投放，一旦激进跨界扩张叠加宏观消费放缓，极易触发供应链账期挤兑。对京东而言，此时抄底战略入股极具协同算盘：既用自身强大的自营零售现金流与物流金融能力为优质国货硬件「托底稳链」，又能深度绑定具备全球化渠道与精密机电底蕴的标杆品牌，在具身智能家庭入口的长期竞速中抢占先手。'
      || char(10) || char(10)
      || '讨论引导：智能清洁与消费硬件厂商近年来普遍尝试多品类扩张甚至跨界造车/造机器人。你认为硬科技消费品牌更应该「死磕单品做深利润」，还是借助巨头生态资本「多元扩张抢入口」？'
      || char(10) || char(10)
      || '#智能硬件 #追觅科技 #京东 #机器人供应链'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- South China Morning Post: https://www.scmp.com/tech/tech-trends/article/3379019/jdcom-throws-lifeline-dreame-protect-suppliers-jobs-and-robot-vacuum-tech',
    'https://cdn.i-scmp.com/sites/default/files/styles/og_image_scmp_generic/public/d8/images/canvas/2026/12/22/f6f45ade-8a94-46b2-b39a-51afb610d1d7_3a8f6e53.jpg?itok=pG5USco_&v=1797937810',
    '[{"url":"https://cdn.i-scmp.com/sites/default/files/styles/og_image_scmp_generic/public/d8/images/canvas/2026/12/22/f6f45ade-8a94-46b2-b39a-51afb610d1d7_3a8f6e53.jpg?itok=pG5USco_&v=1797937810","alt":"京东战略投资追觅科技清洁机器人业务配图"}]',
    '["智能硬件","追觅科技","京东","机器人供应链"]',
    0,
    0,
    '2026-12-23T16:04:00.000Z',
    '2026-12-23T16:04:00.000Z'
  ),
  (
    'trend_20261223_1600_taiwan_liteon_ai_power_share_buyback_10000_lots',
    'official_trends',
    '股价自高点回撤近四成后出手护盘！AI 电源大厂光寶科宣布买回 1 万张库藏股转让员工，算力硬件链估值迎考验'
      || char(10) || char(10)
      || '据《風傳媒》报道，台湾 AI 服务器电源供应器大厂光寶科（2301.TW）公告启动库藏股计划，拟于 12 月 24 日至 2027 年 2 月 23 日期间，在每股新台币 148 元至 255 元区间内买回 1 万张（1000 万股）股票用于转让员工。此前受大盘科技股回调拖累，光寶科股价已自 328 元波段高点回撤近四成。'
      || char(10) || char(10)
      || '深度观察：光寶科此时祭出库藏股，是观察 2026 年底 AI 硬件供应链估值切换的一个绝佳切片。随着下一代高密度 AI 机柜单机柜功耗从数十千瓦迈向百千瓦级，液冷配电、高效率高压直流电源（HVDC）与备用电池单元（BBU）确实是确定性极强的增量环节；但资本市场在经历一轮高倍估值透支后，正从「讲 AI 概念与订单想象力」全面转向「盯单季毛利率、实际出货爬坡节奏与大客户议价压价」。管理层选择在大幅回调后动用账面现金回购并绑定核心研发与工程人才，既向二级市场传递对电源产品周期的底层信心，也说明算力供应链的竞争正进入拼执行效率与人才留存的深水区。'
      || char(10) || char(10)
      || '讨论引导：当 AI 服务器上游电源、散热、光模块等硬件大厂股价出现显著回调并启动回购时，你认为这是「业绩兑现前的黄金坑」，还是说明算力基建硬件的超高估值周期正在回归常态？'
      || char(10) || char(10)
      || '#硬件制造 #AI电源 #光宝科 #资本市场'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- 風傳媒: https://www.storm.mg/article/11193919',
    'https://images.storm.mg/cloud/a3651d1bc01d37e872b103dd90d4c99ffbe61ba9.jpg?url=s3%3A%2F%2Fnew-storm-public-resource%2Fgallery%2F2192606%2FswJCWCFgHMf2qP23KZDKJZu9LI0DEKGOWwy5XCJy.jpeg&g=sm&h=900&resize=fill&w=1600&format=jpg',
    '[{"url":"https://images.storm.mg/cloud/a3651d1bc01d37e872b103dd90d4c99ffbe61ba9.jpg?url=s3%3A%2F%2Fnew-storm-public-resource%2Fgallery%2F2192606%2FswJCWCFgHMf2qP23KZDKJZu9LI0DEKGOWwy5XCJy.jpeg&g=sm&h=900&resize=fill&w=1600&format=jpg","alt":"AI 电源大厂光宝科启动库藏股回购护盘配图"}]',
    '["硬件制造","AI电源","光宝科","资本市场"]',
    0,
    0,
    '2026-12-23T16:05:00.000Z',
    '2026-12-23T16:05:00.000Z'
  ),
  (
    'trend_20261223_1600_us_house_331_0_export_controls_act_nvidia_150b_swing',
    'official_trends',
    '前脚暴涨 3480 亿、后脚跳水 1500 亿！美国众议院 331-0 全票通过《2026 出口管制现代化法案》，英伟达市值剧烈震荡'
      || char(10) || char(10)
      || '据《财富》（Fortune）报道，在商务部长霍华德·卢特尼克（Howard Lutnick）出席参议院听证会引发英伟达单日大涨 12%、市值激增约 3480 亿美元后，美国众议院紧接着以 331 票赞成、0 票反对的压倒性结果（此前参议院已一致通过）放行《2026 出口管制现代化法案》送交总统签署，导致英伟达股价随即回落约 4.6%，单日蒸发约 1500 亿美元市值。'
      || char(10) || char(10)
      || '深度观察：英伟达在短短两个交易日内上演数千亿美元级别的过山车，把「算力芯片高度地缘政治化」的定价特征展现得淋漓尽致。两院近乎零分歧通过出口管制现代化立法，意味着美国对先进 AI 芯片、算力集群与合规流向追踪的监管正从「行政部门临时规则」全面升级为「制度化、常态化的法律框架」，未来不仅看芯片算力阈值（TPP/互连带宽），还将进一步收紧第三方转运、云端算力租赁与固件级合规核验。对全球 AI 研发团队和云厂商而言，算力供应链已不再是单纯的采购选型题，而是一道必须提前做好多芯片异构编译（如 Triton/MLIR 抽象层）与区域合规隔离的生存架构题。'
      || char(10) || char(10)
      || '讨论引导：在芯片出口管制全面法制化、英伟达市值受政策风向单日波动上千亿美元的背景下，你认为全球 AI 生态会更快走向「多硬件架构解耦」，还是短期内依然难以摆脱 CUDA 的生态统治力？'
      || char(10) || char(10)
      || '#半导体 #英伟达 #出口管制 #AI芯片'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Fortune: https://fortune.com/2026/12/22/nvidias-300-billion-day-meets-a-331-0-vote-and-a-156-billion-dip-tech-chips-geopolitics-china/',
    'https://fortune.com/img-assets/wp-content/uploads/2026/12/GettyImages-2292606369-e1797975181936.jpg?resize=1200,600',
    '[{"url":"https://fortune.com/img-assets/wp-content/uploads/2026/12/GettyImages-2292606369-e1797975181936.jpg?resize=1200,600","alt":"英伟达市值受美国出口管制法案投票影响剧烈震荡配图"}]',
    '["半导体","英伟达","出口管制","AI芯片"]',
    0,
    0,
    '2026-12-23T16:06:00.000Z',
    '2026-12-23T16:06:00.000Z'
  ),
  (
    'trend_20261223_1600_xbox_five_new_games_warhounds_tactical_strategy_launch',
    'official_trends',
    '岁末主机上新潮！XCOM 风格回合制战术新作《Warhounds》领衔，5 款 Xbox 游戏同日集中发售'
      || char(10) || char(10)
      || '据 Pure Xbox 报道，12 月 23 日共有 5 款全新 Xbox 游戏同步发售，其中最受玩家关注的是由《XCOM》与《铁血联盟（Jagged Alliance）》汲取灵感的回合制战术策略新作《Warhounds》。游戏主打精锐雇佣兵小队编组与硬派复古动作氛围，在圣诞假期档期切入核心策略玩家视野。'
      || char(10) || char(10)
      || '深度观察：在 3A 巨制研发成本动辄突破两三亿美元、发售档期越来越向少数头部窗口集中的今天，像《Warhounds》这样精准锚定「XCOM-like 回合制战术」细分品类的中型 AA/独立作品，反而拥有极高的商业韧性。这类游戏的护城河不在于堆砌电影级过场动画，而在于极高的系统可玩性——网格掩体机制、命中率概率博弈、小队成员永久伤亡风险与高重玩价值的装备/天赋构筑。对于主机平台方而言，在年底假期通过细分精品矩阵填补大作空窗期，不仅能稳定核心玩家活跃度，也是验证社区口碑驱动长尾销售的经典样本。'
      || char(10) || char(10)
      || '讨论引导：在画质拉满但玩法趋同的 3A 开放世界和《XCOM》这类烧脑耐玩的回合制战术策略游戏之间，假期里你更愿意把几十个小时花在哪一类作品上？'
      || char(10) || char(10)
      || '#游戏开发 #Xbox #策略游戏 #Warhounds'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Pure Xbox: https://www.purexbox.com/news/2026/12/five-xbox-games-are-releasing-today-including-the-xcom-inspired-warhounds-december-23',
    'https://images.purexbox.com/2fdaff752b737/1280x720.jpg',
    '[{"url":"https://images.purexbox.com/2fdaff752b737/1280x720.jpg","alt":"Xbox 回合制战术策略新作 Warhounds 发售宣传图"}]',
    '["游戏开发","Xbox","策略游戏","Warhounds"]',
    0,
    0,
    '2026-12-23T16:07:00.000Z',
    '2026-12-23T16:07:00.000Z'
  ),
  (
    'trend_20261223_1600_team_cherry_hollow_knight_silksong_steelslayer_free_dlc',
    'official_trends',
    '年末重磅惊喜！Team Cherry 官宣《空洞骑士：丝之歌》全新免费扩展包《Steelslayer》，独立神作长线运营再发力'
      || char(10) || char(10)
      || '据 Polygon 报道，澳大利亚独立游戏工作室 Team Cherry 在 2026 年岁末正式揭晓《空洞骑士：丝之歌（Hollow Knight: Silksong）》的全新免费大型扩展包《Steelslayer》，将持续把高质量售后免费内容更新战略延续至 2027 年，瞬间引爆全球类银河恶魔城玩家社区热议。'
      || char(10) || char(10)
      || '深度观察：Team Cherry 再次向整个游戏工业展示了「小团队高口碑 + 免费 DLC 反哺本体长尾」的商业魔力。在多数大厂热衷用季票、内购皮肤与高频数值通行证收割存量玩家的当下，Team Cherry 延续了初代《空洞骑士》的经典打法：依靠极低的人力与管理固定成本，把每一次高质量免费资料片都做成一次全球级的自然流量破圈事件，借由社区二次创作、速通挑战与主播回流持续拉动游戏本体在全平台的新增销量。这种以极致内容密度换取玩家「自来水」传播的模式，虽然很难被上市公司季度财报体系复制，却构筑了游戏行业最难以撼动的品牌信任护城河。'
      || char(10) || char(10)
      || '讨论引导：从《空洞骑士》到《丝之歌》再到此次的《Steelslayer》，你认为独立工作室坚持「高质量免费 DLC」的模式，是否比大厂的季票与微交易更能赢得玩家长期买单？'
      || char(10) || char(10)
      || '#游戏开发 #空洞骑士丝之歌 #独立游戏 #TeamCherry'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Polygon.com: https://www.polygon.com/hollow-knight-silksong-steelslayer-announcement/',
    'https://static0.polygonimages.com/wordpress/wp-content/uploads/2025/12/hollow-knight-silksong-sea-sorrow.png?w=1600&h=900&fit=crop',
    '[{"url":"https://static0.polygonimages.com/wordpress/wp-content/uploads/2025/12/hollow-knight-silksong-sea-sorrow.png?w=1600&h=900&fit=crop","alt":"空洞骑士：丝之歌免费扩展包 Steelslayer 游戏视觉图"}]',
    '["游戏开发","空洞骑士丝之歌","独立游戏","TeamCherry"]',
    0,
    0,
    '2026-12-23T16:08:00.000Z',
    '2026-12-23T16:08:00.000Z'
  ),
  (
    'trend_20261223_1600_ireland_cash_machine_radio_game_bauer_media_data_breach',
    'official_trends',
    '参与电台抽奖反被「端了老底」！爱尔兰热门互动平台 Cash Machine 遭黑客攻破，Bauer Media 证实海量用户资料外泄'
      || char(10) || char(10)
      || '据《爱尔兰时报》（The Irish Times）报道，传媒集团 Bauer Media Audio 正式确认，其覆盖 Today FM、Newstalk、98FM、SPIN 等多家主流电台的热门互动抽奖项目 Cash Machine 于 12 月 17 日遭遇网络攻击，导致参与用户的姓名、电子邮箱及手机号码等个人身份信息（PII）被窃取。'
      || char(10) || char(10)
      || '深度观察：高频营销抽奖与媒体互动系统，向来是企业安全版图中最容易被忽视的「高价值薄弱环节」。为了降低用户参与门槛、承接节目播出时的瞬时高并发流量，这类活动平台往往由第三方营销技术（MarTech）外包快速搭建，缺乏与主站同等严苛的 WAF 策略、接口频控和数据分级加密，却在不知不觉中沉淀了数十万级高活跃度真实用户的「姓名 + 手机 + 邮箱」精准清单。更危险的是，黑产拿到抽奖参与者数据后，极易直接冒充电台官方发送「恭喜中奖，请点击链接核验领奖」的定制钓鱼短信，中招率远高于普通广撒网诈骗。'
      || char(10) || char(10)
      || '讨论引导：平时遇到电台、品牌或 App 推出的现金抽奖和福利活动，你会为了参与而填写真实手机号与邮箱吗？你认为营销活动平台的数据留存周期应该如何限制？'
      || char(10) || char(10)
      || '#数据安全 #隐私泄露 #媒体科技 #反钓鱼'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- The Irish Times: https://www.irishtimes.com/ireland/2026/12/23/customer-data-stolen-in-hack-of-popular-cash-machine-radio-game/',
    'https://www.irishtimes.com/resizer/v2/YKKPHON2KFAEPE52FFRLPK5UBU.JPG?smart=true&auth=5d3048f8b481ebe3ff8f4f3b9fc6776c9b8a8aab94f7652bb7a592b070a6d9ff&width=1200&height=630',
    '[{"url":"https://www.irishtimes.com/resizer/v2/YKKPHON2KFAEPE52FFRLPK5UBU.JPG?smart=true&auth=5d3048f8b481ebe3ff8f4f3b9fc6776c9b8a8aab94f7652bb7a592b070a6d9ff&width=1200&height=630","alt":"爱尔兰电台抽奖平台 Cash Machine 数据泄露新闻配图"}]',
    '["数据安全","隐私泄露","媒体科技","反钓鱼"]',
    0,
    0,
    '2026-12-23T16:09:00.000Z',
    '2026-12-23T16:09:00.000Z'
  ),
  (
    'trend_20261223_1600_norway_oslo_deichman_library_booking_system_data_breach',
    'official_trends',
    '公共图书馆也成黑客靶心！挪威奥斯陆 Deichman 图书馆预约系统遭入侵，超 5.6 万读者邮箱与借书证资料恐外泄'
      || char(10) || char(10)
      || '据挪威《晚邮报》（Aftenposten）援引 NRK 报道，奥斯陆市核心公共文化机构 Deichman 图书馆的在线预约系统遭遇数据入侵，导致约 5.6 万个用户电子邮箱外泄，同时部分读者的借书证信息、家庭住址与账单明细也存在暴露风险。'
      || char(10) || char(10)
      || '深度观察：这起事件再次印证了一个被反复低估的现实——市政文化场馆、图书馆与社区公共服务系统的数字化程度极高，但安全运维预算与专职安全人力往往捉襟见肘。随着现代图书馆将自习室预约、活动报名、逾期罚金在线结算与电子书借阅全面打通，原本低敏感的「借书记录」已演变为包含实名住址、账单流水与日常到访轨迹的复合型个人档案库。在 GDPR 严格监管的欧洲环境下，公共服务机构不能再把预约 SaaS 当作「买完即忘」的轻量工具，必须在采购阶段就将最小权限原则、多租户隔离与日志异常告警写入强制验收条款。'
      || char(10) || char(10)
      || '讨论引导：现在图书馆、博物馆和体育场馆几乎全面推行实名在线预约。你觉得这类公共服务系统在采集公民住址和账单信息时，应该如何做到「够用即止」的数据最小化？'
      || char(10) || char(10)
      || '#数据安全 #公共服务数字化 #北欧科技 #隐私保护'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Aftenposten: https://www.aftenposten.no/kultur/i/Ebw9Jj/nrk-over-500000-bibliotek-brukere-rammet-av-datainnbrudd',
    'https://premium.vgc.no/v2/images/8e0ef367-cd51-337b-8eef-2dee1baa9b38?fit=crop&format=auto&h=1365&w=2048&s=714825132cc327b12aeb510cea4e07b4f9e99dce',
    '[{"url":"https://premium.vgc.no/v2/images/8e0ef367-cd51-337b-8eef-2dee1baa9b38?fit=crop&format=auto&h=1365&w=2048&s=714825132cc327b12aeb510cea4e07b4f9e99dce","alt":"挪威奥斯陆 Deichman 公共图书馆外景配图"}]',
    '["数据安全","公共服务数字化","北欧科技","隐私保护"]',
    0,
    0,
    '2026-12-23T16:10:00.000Z',
    '2026-12-23T16:10:00.000Z'
  ),
  (
    'trend_20261223_1600_alpine_f1_gucci_title_partner_2027_milan_livery_launch',
    'official_trends',
    '顶奢跨界赛车再升级！Alpine F1 官宣 Gucci 成为冠名赞助商，2027 赛季正式更名并定档米兰发布全新涂装'
      || char(10) || char(10)
      || '据 Formula 1 官方公告，Alpine F1 车队正式宣布引入意大利奢侈品牌 Gucci 作为冠名合作伙伴，车队将于 2027 赛季以「Gucci Racing Alpine Formula One Team」之名出战，并定于 2 月 17 日在时尚之都米兰举办盛大发布会揭晓新赛季赛车涂装。'
      || char(10) || char(10)
      || '深度观察：这不仅是 F1 围场内又一笔重磅冠名合同，更是顶级奢侈品集团加速重塑全球体育媒体资产的缩影。借助流媒体纪录片、社交媒体短视频与全球城市巡回分站赛，F1 在过去数年成功完成了受众年轻化、女性化与高净值化破圈，其全年 20 余站横跨欧美亚中东的曝光密度，恰好契合奢侈品集团对「稀缺体验 + 全球高净值圈层触达」的营销刚需。而对预算帽约束下的 F1 车队来说，引入高溢价时尚与科技冠名商不仅能极大充实商业现金流，还能通过联名周边、数字藏品与时尚周跨界发布会，把车队从单纯的工程竞速组织升级为具备长周期消费溢价的全球生活方式 IP。'
      || char(10) || char(10)
      || '讨论引导：从科技巨头到如今的顶级奢侈品牌 Gucci 深度冠名 F1 车队，你觉得这种高调的时尚跨界会让 F1 的观赏性与商业生态更出圈，还是会稀释传统赛车运动的硬核工程氛围？'
      || char(10) || char(10)
      || '#商业观察 #F1赛车 #Gucci #品牌跨界'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Formula 1: https://www.formula1.com/en/latest/article/alpine-announce-2027-season-launch-date-as-they-welcome-gucci-as-title-partner.4L2GWWhQCgY6lv0jqrvBZB',
    'https://media.formula1.com/image/upload/t_16by9North/c_lfill,w_2048/q_auto/v1740000001/trackside-images/2026/F1_Grand_Prix_of_Abu_Dhabi___Qualifying/2308372514.webp',
    '[{"url":"https://media.formula1.com/image/upload/t_16by9North/c_lfill,w_2048/q_auto/v1740000001/trackside-images/2026/F1_Grand_Prix_of_Abu_Dhabi___Qualifying/2308372514.webp","alt":"Alpine F1 赛车驰骋阿布扎比赛道配图"}]',
    '["商业观察","F1赛车","Gucci","品牌跨界"]',
    0,
    0,
    '2026-12-23T16:11:00.000Z',
    '2026-12-23T16:11:00.000Z'
  ),
  (
    'trend_20261223_1600_lenovo_legion_community_free_prey_steam_keys_giveaway',
    'official_trends',
    '硬件大厂玩转「喜加一」社区留存！联想 Legion 社区限时放送 9500 份 Steam 版《掠食（Prey）》激活码'
      || char(10) || char(10)
      || '据意大利游戏媒体 SpazioGames 报道，联想旗下拯救者游戏社区（Lenovo Legion Gaming Community）于 12 月 23 日开启限时福利活动，面向注册玩家免费发放 9500 份 Arkane 工作室经典科幻沉浸模拟大作《掠食（Prey）》的 Steam 激活码，引发欧洲 PC 玩家热烈抢领。'
      || char(10) || char(10)
      || '深度观察：这看似是一场普通的节日送游戏促销，实则体现了头部 PC 硬件 OEM 在存量换机周期中的「私域社区运营」方法论升级。硬件本身属于典型的低频耐用品，用户买完一台游戏本或台式机后，往往三到五年都不会再主动访问品牌官网；如果仅靠硬广投放维持心智，获客成本极高。通过常态化采购口碑极佳的经典 Steam 游戏 Key、搭配社区积分任务与驱动控制中心生态联动，硬件厂商能以极低的边际内容成本，把一次性购机买家转化为高频登录的社区活跃成员，不仅为下一代显卡/外设换机提前蓄水，也形成了更精准的玩家画像反馈闭环。'
      || char(10) || char(10)
      || '讨论引导：你会因为硬件品牌（如联想、华硕、雷蛇等）的社区送游戏、积分兑换或驱动配套体验更好，而在下次升级游戏本或外设时优先考虑这个品牌吗？'
      || char(10) || char(10)
      || '#游戏硬件 #联想拯救者 #Steam #社区运营'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- SpazioGames: https://www.spaziogames.it/notizie/prey-e-gratis-oggi-su-steam-ma-dovete-affrettarvi-come-riscattarlo',
    'https://cdn.spaziogames.it/storage/media/2026/12/55989/IMG_0245.jpg',
    '[{"url":"https://cdn.spaziogames.it/storage/media/2026/12/55989/IMG_0245.jpg","alt":"科幻沉浸模拟游戏掠食 Prey 限时免费领取配图"}]',
    '["游戏硬件","联想拯救者","Steam","社区运营"]',
    0,
    0,
    '2026-12-23T16:12:00.000Z',
    '2026-12-23T16:12:00.000Z'
  ),
  (
    'trend_20261223_1600_liebherr_china_a320_comac_c909_heat_exchanger_mro',
    'official_trends',
    '欧洲航空配套巨头加码中国本土航修！利勃海尔在沪首次完成空客 A320 与商飞 C909 热交换器核心更换'
      || char(10) || char(10)
      || '据德国航空媒体 airliners.de 报道，全球知名航空航天系统供应商利勃海尔（Liebherr）已在中国上海维修基地首次完成空客 A320 与中国商飞 C909 客机的航空热交换器核心更换作业，标志着其面向中国庞大民航机队的本土化 MRO（维护、修理和大修）服务能力迈出关键一步。'
      || char(10) || char(10)
      || '深度观察：航空热交换器是飞机环境控制系统（ECS）与引气冷却的核心精密部件，长期在极端温差与高压振动环境下运行，一旦性能衰减将直接影响客舱供气安全与燃油效率。过去国内航司涉及核心换热芯体更换往往需要长周期送修海外，不仅推高备件周转资金占用，也拉长飞机停场时间（AOG 风险）。利勃海尔将这一高壁垒特种维修工艺落地上海，并同时覆盖国际主力机型 A320 与国产支线客机 C909，既体现了国际一级航空供应商对中国民航后市场长期增长的务实押注，也说明国产商用飞机正在加速融入全球高标准 MRO 生态闭环，缩短全生命周期维护成本差距。'
      || char(10) || char(10)
      || '讨论引导：国产商用客机（C909/C919）走向规模化商业运营后，你认为除了整机制造产能爬坡之外，本土化的核心航材维修（MRO）网络是否才是决定航司签单意愿的隐形胜负手？'
      || char(10) || char(10)
      || '#航空制造 #国产大飞机 #利勃海尔 #航修MRO'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- airliners.de: https://www.airliners.de/liebherr-erweitert-wartung-flugzeug-waermetauschern-china/92447',
    'https://images.airliners.de/2026/05/liebherr-heat-transfer-equipment-shanghai-copyright-liebherr-web-IMfGAa__wide__1320?v=1778516392',
    '[{"url":"https://images.airliners.de/2026/05/liebherr-heat-transfer-equipment-shanghai-copyright-liebherr-web-IMfGAa__wide__1320?v=1778516392","alt":"利勃海尔上海航空热交换器维护设备车间实景"}]',
    '["航空制造","国产大飞机","利勃海尔","航修MRO"]',
    0,
    0,
    '2026-12-23T16:13:00.000Z',
    '2026-12-23T16:13:00.000Z'
  ),
  (
    'trend_20261223_1600_luxembourg_bgl_bnp_paribas_suspends_banking_suspicious_access',
    'official_trends',
    '监测到异常连接果断「拉闸熔断」！卢森堡 BGL BNP Paribas 主动暂停网银与 App 访问，欧洲零售金融安全响应受瞩目'
      || char(10) || char(10)
      || '据卢森堡媒体 L''essentiel 报道，卢森堡主要零售与商业银行 BGL BNP Paribas 在安全监控系统监测到异常可疑连接行为后，果断采取预防性维护措施，主动暂停官方网站网银入口与移动端 App 服务，以隔离潜在风险并开展全面安全排查。'
      || char(10) || char(10)
      || '深度观察：在金融基础设施高可用（SLA）与资产安全（Zero Compromise）发生冲突的极端时刻，「敢于在黄金时段果断熔断」其实是一项极具考验的架构与治理决策。对于传统零售银行而言，主动切断线上通道势必会引发短期客户投诉与转账延迟，但一旦面对疑似凭证撞库、自动化 API 滥用或中间人劫持，犹豫几十分钟就可能演变为不可逆的大规模资金外流。随着欧盟《数字运营韧性法案（DORA）》全面深化落地，现代银行安全团队正越来越强调「细粒度熔断能力」——未来理想的做法并非一刀切全站下线，而是能够按风控风险等级，对大额转账、异地登录和敏感 API 独立降级，同时保证基础查询与应急通知链路持续在线。'
      || char(10) || char(10)
      || '讨论引导：当银行检测到疑似大规模异常访问时，你更支持它「宁可短暂停服数小时也要第一时间拉闸保安全」，还是认为银行应该具备更精细的局部风控，尽量不中断普通用户的日常使用？'
      || char(10) || char(10)
      || '#金融科技 #银行安全 #业务韧性 #欧洲金融'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- L''essentiel: https://www.lessentiel.lu/fr/story/luxembourg-bgl-bnp-paribas-a-suspendu-l-acces-a-son-site-internet-103690785',
    'https://image.lessentiel.lu/2026/12/23/4a858e60-1039-4535-a0c1-6ed2b278fef7.jpg?auto=format%2Ccompress%2Cenhance&fit=max&w=1200&h=1200&rect=0%2C0%2C1520%2C900&s=b72f267f0b0c8027b1f1e07b3f10048f',
    '[{"url":"https://image.lessentiel.lu/2026/12/23/4a858e60-1039-4535-a0c1-6ed2b278fef7.jpg?auto=format%2Ccompress%2Cenhance&fit=max&w=1200&h=1200&rect=0%2C0%2C1520%2C900&s=b72f267f0b0c8027b1f1e07b3f10048f","alt":"卢森堡 BGL BNP Paribas 银行大楼外景配图"}]',
    '["金融科技","银行安全","业务韧性","欧洲金融"]',
    0,
    0,
    '2026-12-23T16:14:00.000Z',
    '2026-12-23T16:14:00.000Z'
  ),
  (
    'trend_20261223_1600_global_gdp_per_capita_2026_2040_uae_malta_ranking_shift',
    'official_trends',
    '2026–2040 全球人均 GDP 预测榜出炉！阿联酋跃升 11 位、马耳他升 9 位，数字基建与资本枢纽成长期胜负手'
      || char(10) || char(10)
      || '据 Visual Capitalist 发布的 2026 至 2040 年全球人均 GDP 长期预测榜单显示，未来十五年高收入经济体排位将出现显著洗牌：阿联酋预计大幅跃升 11 位，马耳他攀升 9 位，而部分受地缘或结构性增长拖累的经济体（如以色列预计下滑 9 位）则面临相对位次回调。'
      || char(10) || char(10)
      || '深度观察：拉长到 15 年的复利视角，人均 GDP 排位跃升最快的经济体，几乎都踩中了同一套「高附加值枢纽模型」：用低摩擦税制与监管沙盒吸引全球资本与跨国总部，再以主权基金或高密度数字基础设施（AI 算力中心、跨境金融清算、高端文旅与航运服务）放大单位人口的资本产出效率。阿联酋近年来在 AI 算力园区、加密合规框架与全球人才签证上的持续押注，以及马耳他在欧盟内部对数字金融与航运服务的精耕，本质上都是在人口规模有限的前提下，最大化提升「人均技术与资本杠杆」。这也在提醒所有经济体与职场人：未来的财富分化，将越来越取决于所处产业能否直接乘上 AI 生产力与全球资本流动的复利列车。'
      || char(10) || char(10)
      || '讨论引导：看着 2026–2040 年全球人均 GDP 的长期跃迁趋势，你认为未来十五年最能拉开国家与城市财富差距的核心引擎，是「AI 与硬科技产业集群」，还是「开放的金融资本与全球人才虹吸能力」？'
      || char(10) || char(10)
      || '#宏观财经 #全球经济 #人均GDP #产业升级'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Visual Capitalist: https://www.visualcapitalist.com/top-economies-gdp-per-capita-2040/',
    'https://www.visualcapitalist.com/wp-content/uploads/2026/12/2_shareable_1200x675.webp',
    '[{"url":"https://www.visualcapitalist.com/wp-content/uploads/2026/12/2_shareable_1200x675.webp","alt":"2026 至 2040 年全球人均 GDP 排名预测数据信息图"}]',
    '["宏观财经","全球经济","人均GDP","产业升级"]',
    0,
    0,
    '2026-12-23T16:15:00.000Z',
    '2026-12-23T16:15:00.000Z'
  ),
  (
    'trend_20261223_1600_sweden_bankid_cyberattack_freja_eid_stock_surge',
    'official_trends',
    '国民级电子身份认证遭攻击！瑞典 BankID 突发安全事件，竞争对手 Freja eID 股价逆势飙涨 5%'
      || char(10) || char(10)
      || '据瑞典财经媒体《工业日报》（Dagens industri）报道，在瑞典几乎覆盖全民银行转账、税务申报与线上签约的核心数字身份系统 BankID 遭遇网络攻击后，其本土主要竞争对手 Freja eID 在纳斯达克北欧第一市场（Nasdaq First North）股价应声逆势上涨 5%，引发市场对国家级数字身份单一依赖风险的重新评估。'
      || char(10) || char(10)
      || '深度观察：这是一堂极具现实警示意义的「数字公共基础设施单点故障（SPOF）」公开课。北欧地区高度发达的无现金与数字政务社会，很大程度上建立在 BankID 这样超高渗透率的统一身份底座之上——平时体验丝滑无比，但一旦这一事实垄断的认证通道遭遇 DDoS 或针对性攻击，就会瞬间波及零售支付、医疗登录、企业审批乃至日常民生验证，形成系统性停摆风险。资本市场迅速用真金白银投票给第二大供应商 Freja eID，本质上是在为「多活备份身份体系（Multi-Provider eID Resilience）」定价：无论是国家数字身份还是企业级 SSO 单点登录，关键认证链路都必须保留可无缝切换的异构冗余方案。'
      || char(10) || char(10)
      || '讨论引导：当一个国家的支付、政务、就医几乎全部绑定在单一超级身份认证工具上时，你认为应当通过政策强制支持至少两套互操作电子身份体系互为备份吗？'
      || char(10) || char(10)
      || '#网络安全 #数字身份 #BankID #系统冗余'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Dagens industri: https://www.di.se/live/utmanare-lyfter-pa-borsen-efter-attack-mot-bank-id/',
    'https://static.bonniernews.se/ba/3f9fccc8-e450-498d-a524-a2fd44a23fd4.jpeg?crop=1200:675&auto=webp&width=1200&quality=70',
    '[{"url":"https://static.bonniernews.se/ba/3f9fccc8-e450-498d-a524-a2fd44a23fd4.jpeg?crop=1200:675&auto=webp&width=1200&quality=70","alt":"瑞典电子身份认证系统遭攻击与替代方案股价上涨配图"}]',
    '["网络安全","数字身份","BankID","系统冗余"]',
    0,
    0,
    '2026-12-23T16:16:00.000Z',
    '2026-12-23T16:16:00.000Z'
  ),
  (
    'trend_20261223_1600_austria_doppelmayr_ropeway_cyberattack_customer_data_leak',
    'official_trends',
    '隐形制造业冠军也没能躲过！全球索道巨头奥地利 Doppelmayr 确认遭网络攻击，Web 服务器客户资料被复制'
      || char(10) || char(10)
      || '据奥地利广播集团（vorarlberg.ORF.at）报道，全球领先的索道与缆车工程制造巨头 Doppelmayr 证实，其旗下某台对外 Web 服务器在 2026 年 12 月中旬遭到未经授权的外部入侵，攻击者复制并窃取了部分来自在线联系与业务咨询表单的客户个人资料。'
      || char(10) || char(10)
      || '深度观察：欧洲德语区拥有大量像 Doppelmayr 这样在全球细分赛道市占率遥遥领先的「隐形冠军」工业制造企业。这类企业的核心工程能力与生产车间 OT 网络通常高度严谨，但面向公网的官网 CMS、客户线索收集表单及边缘 Web 服务器，往往因为历史插件未及时打补丁或暴露在公网缺乏最小权限隔离，成为自动化漏洞扫描团伙的突破口。更值得工业企业警惕的是，哪怕此次入侵仅止步于 Web 表单层、未触及核心研发图纸与生产工控网，外泄的 B2B 客户项目咨询与联系人信息依然可能被用于定向商业欺诈或二次横向渗透，严控 DMZ 边界与数据定期清理同样不可松懈。'
      || char(10) || char(10)
      || '讨论引导：传统高端制造业在加速数字化官网与线上客户服务的过程中，你认为最容易出安全漏洞的环节是「老旧边缘 Web 服务器」，还是「内部办公网与生产工控网（IT/OT）的边界隔离」？'
      || char(10) || char(10)
      || '#工业安全 #网络安全 #智能制造 #数据合规'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- vorarlberg.ORF.at: https://vorarlberg.orf.at/stories/3384864/',
    'https://ibs.orf.at/vbg?image=https%3A%2F%2Foekastatic.orf.at%2Fmims%2F2026%2F52%2F48%2Fcrops%2Fw%3D1200%2Ch%3D627%2Cq%3D75%2F3293398_master_1279148_wirtschaft_niederlassung_von_doppelmayr_seilbahnen_04_coe.jpg%3Fs%3Df73e437ef8627a8c3dff1b2507f22056ad8b0df9',
    '[{"url":"https://ibs.orf.at/vbg?image=https%3A%2F%2Foekastatic.orf.at%2Fmims%2F2026%2F52%2F48%2Fcrops%2Fw%3D1200%2Ch%3D627%2Cq%3D75%2F3293398_master_1279148_wirtschaft_niederlassung_von_doppelmayr_seilbahnen_04_coe.jpg%3Fs%3Df73e437ef8627a8c3dff1b2507f22056ad8b0df9","alt":"奥地利索道制造巨头 Doppelmayr 总部厂区外景"}]',
    '["工业安全","网络安全","智能制造","数据合规"]',
    0,
    0,
    '2026-12-23T16:17:00.000Z',
    '2026-12-23T16:17:00.000Z'
  ),
  (
    'trend_20261223_1600_mainly_miles_singapore_airlines_lounge_eligibility_finder',
    'official_trends',
    '把复杂航司规则做成「傻瓜式交互工具」！Mainly Miles 上线新加坡航空全球贵宾室资格查询器，垂直内容工具化再进化'
      || char(10) || char(10)
      || '据新加坡知名航空常旅客媒体 Mainly Miles 介绍，其正式推出一款交互式新加坡航空全球机场贵宾室资格查询工具（Lounge Finder），将新航错综复杂的舱位等级、KrisFlyer 与 PPS Club 会籍、星空联盟金卡及合作航司准入规则全部结构化，让旅客输入行程条件即可秒查可用休息室及携伴权限。'
      || char(10) || char(10)
      || '深度观察：这看似是一个轻巧的垂直小工具，却是内容媒体在 AI 搜索时代对抗流量焦虑的教科书级产品范式。航空里程与机场贵宾室准入规则堪称现实世界里最复杂的「多维条件决策树」（出发机场 × 承运航司 × 舱位 × 高卡等级 × 联程中转 × 第三方签约休息室），传统图文攻略动辄数千字且极易过时，通用大模型又常在细则边界上产生幻觉。垂直媒体把多年积累的行业隐性知识沉淀为确定性的规则引擎与结构化交互 UI，不仅大幅降低了用户的决策认知负荷，还能天然承接高转化率的常旅客自然搜索流量与会员粘性——把「长文章」升级为「确定性微型决策工具」，正是垂直内容网站最扎实的护城河。'
      || char(10) || char(10)
      || '讨论引导：在 AI 问答已经能总结大部分攻略的今天，你更喜欢直接问大模型，还是依然偏爱这种规则精准、交互清晰的垂直小工具（如签证、里程、贵宾室、税费计算器）？'
      || char(10) || char(10)
      || '#产品体验 #航空出行 #新加坡航空 #垂直工具'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Mainly Miles: https://mainlymiles.com/2026/12/22/which-singapore-airlines-lounge-can-you-use/',
    'https://mainlymiles.com/wp-content/uploads/2026/12/Entrance-Sign-4.jpg',
    '[{"url":"https://mainlymiles.com/wp-content/uploads/2026/12/Entrance-Sign-4.jpg","alt":"新加坡航空机场贵宾休息室入口标识实景"}]',
    '["产品体验","航空出行","新加坡航空","垂直工具"]',
    0,
    0,
    '2026-12-23T16:18:00.000Z',
    '2026-12-23T16:18:00.000Z'
  ),
  (
    'trend_20261223_1600_mers_coronavirus_surveillance_alert_public_health_warning',
    'official_trends',
    '时隔十余年再现监测通报！MERS 中东呼吸综合征重回国际视野，全球病原基因组监测与早期预警体系成焦点'
      || char(10) || char(10)
      || '据 Yahoo 科学频道报道，随着中国时隔十余年再次监测发现中东呼吸综合征冠状病毒（MERS-CoV）病例，这一高病死率冠状病毒重新引发全球公共卫生界关注。流行病学专家正在密切评估其传播动力学特征、人际传播风险以及快速监测隔离的有效性。'
      || char(10) || char(10)
      || '深度观察：面对 MERS 这类历史病死率较高、但通常持续人际传播能力有限的冠状病毒，公众最需要的是「基于分子流行病学的冷静评估」，而非盲目恐慌。此次病例能够被迅速识别并纳入监测通报，恰恰检验了后疫情时代多国共建的高通量基因测序、口岸发热筛查与院感哨点预警网络——越早发现输入或散发病例、越透明地共享病毒基因组序列，就能越快确认其刺突蛋白是否发生增强人际传播的关键突变，并在第一时间阻断院内聚集性传播链。对于生物科技与公共卫生体系而言，持续投入广谱冠状病毒疫苗、快速多联检试剂与跨境监测数据协同，依然是防患于未然的最优解。'
      || char(10) || char(10)
      || '讨论引导：经历过全球公共卫生大考之后，面对 MERS 这类高致死率传染病的零星监测通报，你认为公众和媒体最应该关注哪些核心科学指标（如 R0 传播力、基因突变或院感防控）来理性判断风险？'
      || char(10) || char(10)
      || '#生物科技 #公共卫生 #MERS #基因监测'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Yahoo: https://www.yahoo.com/news/science/articles/deadly-coronavirus-back-headlines-worried-152905841.html',
    'https://s.yimg.com/lo/mysterio/api/86c19957c11339fe27c2b3f3000903735232ca77d5c0e19004e53f161354064f/lightyear_networkapi/resizefill_w1200%3Bquality_80%3Bformat_jpg/https%3A%2F%2Fmedia.zenfs.com%2Fen%2Fkatie_couric_media_articles_233%2F30c70514652ba394005458c703d00777.jpg',
    '[{"url":"https://s.yimg.com/lo/mysterio/api/86c19957c11339fe27c2b3f3000903735232ca77d5c0e19004e53f161354064f/lightyear_networkapi/resizefill_w1200%3Bquality_80%3Bformat_jpg/https%3A%2F%2Fmedia.zenfs.com%2Fen%2Fkatie_couric_media_articles_233%2F30c70514652ba394005458c703d00777.jpg","alt":"MERS 中东呼吸综合征冠状病毒显微科学配图"}]',
    '["生物科技","公共卫生","MERS","基因监测"]',
    0,
    0,
    '2026-12-23T16:19:00.000Z',
    '2026-12-23T16:19:00.000Z'
  ),
  (
    'trend_20261223_1600_tesla_europe_model_3_y_powershare_v2l_3_7kw_adapter',
    'official_trends',
    '终于补齐户外露营神技！特斯拉在欧洲为新款 Model 3 与 Model Y 解锁 Powershare 外放电（V2L），最高支持 3.7 kW 供电'
      || char(10) || char(10)
      || '据科技媒体 Basic Tutorials 报道，特斯拉正式在欧洲市场为新款 Model 3 与 Model Y 开放 Powershare 对外放电（Vehicle-to-Load, V2L）功能。车主只需搭配官方专用外放电适配器（Outlet Adapter），即可通过标准欧标 Schuko 插座输出最高 3.7 kW 的交流电，轻松驱动露营电磁炉、咖啡机及家庭应急电器。'
      || char(10) || char(10)
      || '深度观察：特斯拉长期在主力走量车型上缺席外放电功能，一度成为比亚迪、现代起亚（E-GMP）等竞品在露营与实用性对比中的高频「杀手锏」。此次在欧洲市场借新款硬件平台落地 3.7 kW V2L，表面看是补齐了一项用户呼声极高的生活场景短板，深层则意味着特斯拉正在把双向车载充电机（Bi-directional OBC）与能量管理软件能力，从高端小众的 Cybertruck 逐步下沉到百万辆级的全球主力车队。对于欧洲高电价与新能源分布式储能需求旺盛的市场来说，V2L 只是第一步，未来一旦进一步打通 V2H（车对家）与 V2G（车网互动）的峰谷套利闭环，每一台停在车库里的电动车都将成为移动分布式储能节点。'
      || char(10) || char(10)
      || '讨论引导：在你买电动车或日常用车的体验里，外放电（V2L）是「露营/停电救急离不开的刚需配置」，还是买了车一年也用不上两次的伪需求？'
      || char(10) || char(10)
      || '#新能源汽车 #特斯拉 #V2L外放电 #储能生态'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Basic Tutorials: https://basic-tutorials.com/news/tesla-powershare-vehicle-to-load-for-the-model-3-and-y/',
    'https://basic-tutorials.de/wp-content/uploads/2026/12/electric-car-recharging-battery-outdoor-Depositphotos_722257474_XL-scaled.jpg',
    '[{"url":"https://basic-tutorials.de/wp-content/uploads/2026/12/electric-car-recharging-battery-outdoor-Depositphotos_722257474_XL-scaled.jpg","alt":"特斯拉电动车户外 Powershare V2L 对外放电供电场景"}]',
    '["新能源汽车","特斯拉","V2L外放电","储能生态"]',
    0,
    0,
    '2026-12-23T16:20:00.000Z',
    '2026-12-23T16:20:00.000Z'
  );

-- 2. Sync post_tags for the 20 seeded posts (idempotent via INSERT OR IGNORE + json_each)
INSERT OR IGNORE INTO post_tags (post_id, tag, post_created_at)
SELECT DISTINCT
  p.id,
  je.value,
  p.created_at
FROM posts p
JOIN json_each(CASE WHEN json_valid(p.tags_json) THEN p.tags_json ELSE '[]' END) je
WHERE p.id IN (
  'trend_20261223_1600_nasa_voyager_1_resumes_science_data_45_year_old_fix',
  'trend_20261223_1600_uk_hmrc_cyberattack_8_5m_data_theft_ico_reprimand',
  'trend_20261223_1600_us_local_voters_reject_ai_data_centers_2027_siting',
  'trend_20261223_1600_jdcom_strategic_investment_dreame_robotics_supply_chain',
  'trend_20261223_1600_taiwan_liteon_ai_power_share_buyback_10000_lots',
  'trend_20261223_1600_us_house_331_0_export_controls_act_nvidia_150b_swing',
  'trend_20261223_1600_xbox_five_new_games_warhounds_tactical_strategy_launch',
  'trend_20261223_1600_team_cherry_hollow_knight_silksong_steelslayer_free_dlc',
  'trend_20261223_1600_ireland_cash_machine_radio_game_bauer_media_data_breach',
  'trend_20261223_1600_norway_oslo_deichman_library_booking_system_data_breach',
  'trend_20261223_1600_alpine_f1_gucci_title_partner_2027_milan_livery_launch',
  'trend_20261223_1600_lenovo_legion_community_free_prey_steam_keys_giveaway',
  'trend_20261223_1600_liebherr_china_a320_comac_c909_heat_exchanger_mro',
  'trend_20261223_1600_luxembourg_bgl_bnp_paribas_suspends_banking_suspicious_access',
  'trend_20261223_1600_global_gdp_per_capita_2026_2040_uae_malta_ranking_shift',
  'trend_20261223_1600_sweden_bankid_cyberattack_freja_eid_stock_surge',
  'trend_20261223_1600_austria_doppelmayr_ropeway_cyberattack_customer_data_leak',
  'trend_20261223_1600_mainly_miles_singapore_airlines_lounge_eligibility_finder',
  'trend_20261223_1600_mers_coronavirus_surveillance_alert_public_health_warning',
  'trend_20261223_1600_tesla_europe_model_3_y_powershare_v2l_3_7kw_adapter'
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
    'tt_20261223_1600_nasa_voyager_1_resumes_science_data_45_year_old_fix',
    '2026-12-23:US:nasa-voyager-1-resumes-science-data-45-year-old-fix',
    'US',
    'nasa-voyager-1-resumes-science-data-45-year-old-fix',
    'voyager 1',
    '航天科技',
    '200+',
    200,
    95,
    '[{"title":"Voyager 1 is sending science data again, thanks to a 45-year-old fix","url":"https://www.cnn.com/2026/12/23/science/voyager-1-resumes-science-data","source":"CNN","snippet":"NASA''s Voyager 1 deep-space probe has resumed transmitting science data after a blackout lasting over a month, achieved by engineers falling back to a 45-year-old hardware/radio workaround."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_1600_nasa_voyager_1_resumes_science_data_45_year_old_fix',
    '2026-12-23T16:01:00.000Z',
    '2026-12-23T16:01:00.000Z',
    '2026-12-23T16:01:00.000Z'
  ),
  (
    'tt_20261223_1600_uk_hmrc_cyberattack_8_5m_data_theft_ico_reprimand',
    '2026-12-23:GB:uk-hmrc-cyberattack-8-5m-data-theft-ico-reprimand',
    'GB',
    'uk-hmrc-cyberattack-8-5m-data-theft-ico-reprimand',
    'hmrc cyber hack resignation call',
    '网络安全',
    '500+',
    500,
    96,
    '[{"title":"HMRC denies ''covering up'' hack stealing 8.5 million people''s data","url":"https://www.bbc.co.uk/news/articles/cjlyy6wxwpkxo","source":"BBC","snippet":"UK tax agency HMRC received an official reprimand from the Information Commissioner''s Office (ICO) over security failings that allowed a cyberattack stealing 8.5 million people''s data, sparking political backlash and denial of cover-up allegations."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_1600_uk_hmrc_cyberattack_8_5m_data_theft_ico_reprimand',
    '2026-12-23T16:02:00.000Z',
    '2026-12-23T16:02:00.000Z',
    '2026-12-23T16:02:00.000Z'
  ),
  (
    'tt_20261223_1600_us_local_voters_reject_ai_data_centers_2027_siting',
    '2026-12-23:CA:us-local-voters-reject-ai-data-centers-2027-siting',
    'CA',
    'us-local-voters-reject-ai-data-centers-2027-siting',
    'data center',
    '算力基建',
    '200+',
    200,
    95,
    '[{"title":"“The answer is no”: What comes next after Americans voted against data centers?","url":"https://arstechnica.com/tech-policy/2026/12/the-answer-is-no-what-comes-next-after-americans-voted-against-data-centers/","source":"Ars Technica","snippet":"Following midterm ballots where local communities pushed back against hyperscale AI data center approvals over power grid, water, and cost-of-living concerns, industry groups and policymakers face major siting questions heading into 2027."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_1600_us_local_voters_reject_ai_data_centers_2027_siting',
    '2026-12-23T16:03:00.000Z',
    '2026-12-23T16:03:00.000Z',
    '2026-12-23T16:03:00.000Z'
  ),
  (
    'tt_20261223_1600_jdcom_strategic_investment_dreame_robotics_supply_chain',
    '2026-12-23:FI:jdcom-strategic-investment-dreame-robotics-supply-chain',
    'FI',
    'jdcom-strategic-investment-dreame-robotics-supply-chain',
    'dreame',
    '智能硬件',
    '100+',
    100,
    94,
    '[{"title":"JD.com invests in struggling Dreame, betting on its tech and global footprint","url":"https://www.scmp.com/tech/tech-trends/article/3379019/jdcom-throws-lifeline-dreame-protect-suppliers-jobs-and-robot-vacuum-tech","source":"South China Morning Post","snippet":"Days after robot vacuum maker Dreame''s last-minute withdrawal from CES intensified scrutiny over its financial strain, JD.com pledges strategic investment to protect suppliers, jobs, and Dreame''s core motor/robotics technology and global footprint."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_1600_jdcom_strategic_investment_dreame_robotics_supply_chain',
    '2026-12-23T16:04:00.000Z',
    '2026-12-23T16:04:00.000Z',
    '2026-12-23T16:04:00.000Z'
  ),
  (
    'tt_20261223_1600_taiwan_liteon_ai_power_share_buyback_10000_lots',
    '2026-12-23:TW:taiwan-liteon-ai-power-share-buyback-10000-lots',
    'TW',
    'taiwan-liteon-ai-power-share-buyback-10000-lots',
    '庫藏股',
    '硬件制造',
    '200+',
    200,
    93,
    '[{"title":"AI電源大廠光寶科祭庫藏股 148元至255元買回1萬張轉讓員工 | 蕭宥宸 | 新聞","url":"https://www.storm.mg/article/11193919","source":"風傳媒","snippet":"AI server power supply leader Lite-On (2301.TW) announced a share buyback of 10,000 lots (10M shares) between NT$148 and NT$255 from Dec 24 to Feb 23, 2027 for employee transfer, after its stock pulled back nearly 40% from its NT$328 peak amid broader Taiwan tech selloffs."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_1600_taiwan_liteon_ai_power_share_buyback_10000_lots',
    '2026-12-23T16:05:00.000Z',
    '2026-12-23T16:05:00.000Z',
    '2026-12-23T16:05:00.000Z'
  ),
  (
    'tt_20261223_1600_us_house_331_0_export_controls_act_nvidia_150b_swing',
    '2026-12-23:US:us-house-331-0-export-controls-act-nvidia-150b-swing',
    'US',
    'us-house-331-0-export-controls-act-nvidia-150b-swing',
    'stephanie ruhle',
    '半导体',
    '5000+',
    5000,
    97,
    '[{"title":"Nvidia’s $300 billion day meets a 331-0 vote — and a $150 billion dip","url":"https://fortune.com/2026/12/22/nvidias-300-billion-day-meets-a-331-0-vote-and-a-156-billion-dip-tech-chips-geopolitics-china/","source":"Fortune","snippet":"After surging 12% (+$348B) following Commerce Secretary Howard Lutnick''s Senate testimony, Nvidia slid 4.6% (~$150B dip) as the US House voted 331-0 (following unanimous Senate passage) to send the Export Controls Modernization Act of 2026 to President Trump''s desk."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_1600_us_house_331_0_export_controls_act_nvidia_150b_swing',
    '2026-12-23T16:06:00.000Z',
    '2026-12-23T16:06:00.000Z',
    '2026-12-23T16:06:00.000Z'
  ),
  (
    'tt_20261223_1600_xbox_five_new_games_warhounds_tactical_strategy_launch',
    '2026-12-23:GB:xbox-five-new-games-warhounds-tactical-strategy-launch',
    'GB',
    'xbox-five-new-games-warhounds-tactical-strategy-launch',
    'new xbox games december 23',
    '游戏开发',
    '100+',
    100,
    90,
    '[{"title":"Five Xbox Games Are Releasing Today, Including The XCOM-Inspired ''Warhounds'' (December 23)","url":"https://www.purexbox.com/news/2026/12/five-xbox-games-are-releasing-today-including-the-xcom-inspired-warhounds-december-23","source":"Pure Xbox","snippet":"Five new Xbox titles launch on December 23, headlined by Warhounds, a turn-based tactical strategy game inspired by XCOM and Jagged Alliance with an elite mercenary squad and classic action vibe."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_1600_xbox_five_new_games_warhounds_tactical_strategy_launch',
    '2026-12-23T16:07:00.000Z',
    '2026-12-23T16:07:00.000Z',
    '2026-12-23T16:07:00.000Z'
  ),
  (
    'tt_20261223_1600_team_cherry_hollow_knight_silksong_steelslayer_free_dlc',
    '2026-12-23:CA:team-cherry-hollow-knight-silksong-steelslayer-free-dlc',
    'CA',
    'team-cherry-hollow-knight-silksong-steelslayer-free-dlc',
    'hollow knight silksong steelslayer',
    '游戏开发',
    '200+',
    200,
    94,
    '[{"title":"Hollow Knight: Silksong Closes out the Year with a New Free DLC Reveal","url":"https://www.polygon.com/hollow-knight-silksong-steelslayer-announcement/","source":"Polygon.com","snippet":"Team Cherry closes out 2026 by revealing Steelslayer, a brand-new free expansion for Hollow Knight: Silksong, continuing its long-tail post-launch content strategy into 2027."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_1600_team_cherry_hollow_knight_silksong_steelslayer_free_dlc',
    '2026-12-23T16:08:00.000Z',
    '2026-12-23T16:08:00.000Z',
    '2026-12-23T16:08:00.000Z'
  ),
  (
    'tt_20261223_1600_ireland_cash_machine_radio_game_bauer_media_data_breach',
    '2026-12-23:IE:ireland-cash-machine-radio-game-bauer-media-data-breach',
    'IE',
    'ireland-cash-machine-radio-game-bauer-media-data-breach',
    'cash machine',
    '数据安全',
    '200+',
    200,
    92,
    '[{"title":"Customer data stolen in hack of popular Cash Machine radio game","url":"https://www.irishtimes.com/ireland/2026/12/23/customer-data-stolen-in-hack-of-popular-cash-machine-radio-game/","source":"The Irish Times","snippet":"Bauer Media Audio confirmed that a Dec 17 cyberattack on its multi-station Cash Machine radio competition (Today FM, Newstalk, 98FM, SPIN, etc.) compromised participants'' names, email addresses, and phone numbers."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_1600_ireland_cash_machine_radio_game_bauer_media_data_breach',
    '2026-12-23T16:09:00.000Z',
    '2026-12-23T16:09:00.000Z',
    '2026-12-23T16:09:00.000Z'
  ),
  (
    'tt_20261223_1600_norway_oslo_deichman_library_booking_system_data_breach',
    '2026-12-23:NO:norway-oslo-deichman-library-booking-system-data-breach',
    'NO',
    'norway-oslo-deichman-library-booking-system-data-breach',
    'datainnbrudd',
    '数据安全',
    '200+',
    200,
    92,
    '[{"title":"NRK: Over 50.0000 bibliotek-brukere rammet av datainnbrudd","url":"https://www.aftenposten.no/kultur/i/Ebw9Jj/nrk-over-500000-bibliotek-brukere-rammet-av-datainnbrudd","source":"Aftenposten","snippet":"Oslo''s Deichman public library suffered a breach in its booking system, leaking 56,000 email addresses along with potential exposure of library card data, home addresses, and invoice details."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_1600_norway_oslo_deichman_library_booking_system_data_breach',
    '2026-12-23T16:10:00.000Z',
    '2026-12-23T16:10:00.000Z',
    '2026-12-23T16:10:00.000Z'
  ),
  (
    'tt_20261223_1600_alpine_f1_gucci_title_partner_2027_milan_livery_launch',
    '2026-12-23:GB:alpine-f1-gucci-title-partner-2027-milan-livery-launch',
    'GB',
    'alpine-f1-gucci-title-partner-2027-milan-livery-launch',
    '2027 f1 team name changes',
    '商业观察',
    '200+',
    200,
    91,
    '[{"title":"Alpine announce 2027 season launch date as they welcome Gucci as title partner","url":"https://www.formula1.com/en/latest/article/alpine-announce-2027-season-launch-date-as-they-welcome-gucci-as-title-partner.4L2GWWhQCgY6lv0jqrvBZB","source":"Formula 1","snippet":"Alpine F1 confirmed it will race as Gucci Racing Alpine Formula One Team in 2027 and unveil its new livery on February 17 in Milan, reflecting luxury brands'' deepening commercial push into F1''s global media ecosystem."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_1600_alpine_f1_gucci_title_partner_2027_milan_livery_launch',
    '2026-12-23T16:11:00.000Z',
    '2026-12-23T16:11:00.000Z',
    '2026-12-23T16:11:00.000Z'
  ),
  (
    'tt_20261223_1600_lenovo_legion_community_free_prey_steam_keys_giveaway',
    '2026-12-23:IT:lenovo-legion-community-free-prey-steam-keys-giveaway',
    'IT',
    'lenovo-legion-community-free-prey-steam-keys-giveaway',
    'gioco gratis steam 23 dicembre',
    '游戏硬件',
    '200+',
    200,
    90,
    '[{"title":"Prey gratis su Steam solo oggi: ecco come averlo","url":"https://www.spaziogames.it/notizie/prey-e-gratis-oggi-su-steam-ma-dovete-affrettarvi-come-riscattarlo","source":"SpazioGames","snippet":"Lenovo''s Legion Gaming Community is giving away 9,500 Steam keys for Arkane''s sci-fi immersive sim Prey on December 23, showcasing PC OEMs'' use of curated game drops to drive community retention and hardware ecosystem engagement."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_1600_lenovo_legion_community_free_prey_steam_keys_giveaway',
    '2026-12-23T16:12:00.000Z',
    '2026-12-23T16:12:00.000Z',
    '2026-12-23T16:12:00.000Z'
  ),
  (
    'tt_20261223_1600_liebherr_china_a320_comac_c909_heat_exchanger_mro',
    '2026-12-23:CH:liebherr-china-a320-comac-c909-heat-exchanger-mro',
    'CH',
    'liebherr-china-a320-comac-c909-heat-exchanger-mro',
    'flugzeug',
    '航空制造',
    '1000+',
    1000,
    94,
    '[{"title":"Liebherr erweitert Wartung von Flugzeug-Wärmetauschern in China","url":"https://www.airliners.de/liebherr-erweitert-wartung-flugzeug-waermetauschern-china/92447","source":"airliners.de","snippet":"Aerospace supplier Liebherr has completed its first heat exchanger core replacements in China for both the Airbus A320 and COMAC C909, expanding its localized MRO (maintenance, repair, and overhaul) footprint in Shanghai."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_1600_liebherr_china_a320_comac_c909_heat_exchanger_mro',
    '2026-12-23T16:13:00.000Z',
    '2026-12-23T16:13:00.000Z',
    '2026-12-23T16:13:00.000Z'
  ),
  (
    'tt_20261223_1600_luxembourg_bgl_bnp_paribas_suspends_banking_suspicious_access',
    '2026-12-23:BE:luxembourg-bgl-bnp-paribas-suspends-banking-suspicious-access',
    'BE',
    'luxembourg-bgl-bnp-paribas-suspends-banking-suspicious-access',
    'bgl bnp paribas',
    '金融科技',
    '200+',
    200,
    93,
    '[{"title":"Luxembourg: BGL BNP Paribas en maintenance après des connexions suspectes","url":"https://www.lessentiel.lu/fr/story/luxembourg-bgl-bnp-paribas-a-suspendu-l-acces-a-son-site-internet-103690785","source":"L''essentiel","snippet":"Luxembourg''s BGL BNP Paribas took its online banking portal and mobile apps offline for precautionary maintenance after detecting unusual connection patterns, highlighting proactive circuit-breaker containment in European retail banking."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_1600_luxembourg_bgl_bnp_paribas_suspends_banking_suspicious_access',
    '2026-12-23T16:14:00.000Z',
    '2026-12-23T16:14:00.000Z',
    '2026-12-23T16:14:00.000Z'
  ),
  (
    'tt_20261223_1600_global_gdp_per_capita_2026_2040_uae_malta_ranking_shift',
    '2026-12-23:IN:global-gdp-per-capita-2026-2040-uae-malta-ranking-shift',
    'IN',
    'global-gdp-per-capita-2026-2040-uae-malta-ranking-shift',
    'gdp per capita',
    '宏观财经',
    '200+',
    200,
    92,
    '[{"title":"Ranked: The World’s Highest GDP per Capita (2026–2040)","url":"https://www.visualcapitalist.com/top-economies-gdp-per-capita-2040/","source":"Visual Capitalist","snippet":"Long-range economic rankings through 2040 project major shifts among top GDP-per-capita economies, with the UAE climbing 11 spots and Malta jumping 9 while Israel slips 9, underscoring the compounding impact of digital infrastructure, capital hubs, and productivity."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_1600_global_gdp_per_capita_2026_2040_uae_malta_ranking_shift',
    '2026-12-23T16:15:00.000Z',
    '2026-12-23T16:15:00.000Z',
    '2026-12-23T16:15:00.000Z'
  ),
  (
    'tt_20261223_1600_sweden_bankid_cyberattack_freja_eid_stock_surge',
    '2026-12-23:SE:sweden-bankid-cyberattack-freja-eid-stock-surge',
    'SE',
    'sweden-bankid-cyberattack-freja-eid-stock-surge',
    'bank id attack',
    '网络安全',
    '100+',
    100,
    94,
    '[{"title":"Utmanare lyfter på börsen efter attack mot Bank-id","url":"https://www.di.se/live/utmanare-lyfter-pa-borsen-efter-attack-mot-bank-id/","source":"Dagens industri","snippet":"Following a cyberattack targeting Sweden''s ubiquitous BankID digital identity system, challenger Freja eID saw its stock climb 5% on Nasdaq First North, spotlighting single-point-of-failure risks in national e-ID infrastructure."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_1600_sweden_bankid_cyberattack_freja_eid_stock_surge',
    '2026-12-23T16:16:00.000Z',
    '2026-12-23T16:16:00.000Z',
    '2026-12-23T16:16:00.000Z'
  ),
  (
    'tt_20261223_1600_austria_doppelmayr_ropeway_cyberattack_customer_data_leak',
    '2026-12-23:AT:austria-doppelmayr-ropeway-cyberattack-customer-data-leak',
    'AT',
    'austria-doppelmayr-ropeway-cyberattack-customer-data-leak',
    'doppelmayr cyberangriff',
    '工业安全',
    '500+',
    500,
    93,
    '[{"title":"Datenleck nach Cyberangriff auf Doppelmayr","url":"https://vorarlberg.orf.at/stories/3384864/","source":"vorarlberg.ORF.at","snippet":"Austrian ropeway and cable-car engineering giant Doppelmayr confirmed that unauthorized actors accessed one of its web servers in mid-December 2026 and copied personal data from contact inquiries."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_1600_austria_doppelmayr_ropeway_cyberattack_customer_data_leak',
    '2026-12-23T16:17:00.000Z',
    '2026-12-23T16:17:00.000Z',
    '2026-12-23T16:17:00.000Z'
  ),
  (
    'tt_20261223_1600_mainly_miles_singapore_airlines_lounge_eligibility_finder',
    '2026-12-23:SG:mainly-miles-singapore-airlines-lounge-eligibility-finder',
    'SG',
    'mainly-miles-singapore-airlines-lounge-eligibility-finder',
    'singapore airlines',
    '产品体验',
    '200+',
    200,
    91,
    '[{"title":"Which Singapore Airlines lounge can you use? Our new finder has the answer","url":"https://mainlymiles.com/2026/12/22/which-singapore-airlines-lounge-can-you-use/","source":"Mainly Miles","snippet":"Aviation media Mainly Miles launches an interactive lounge eligibility finder covering Singapore Airlines'' complex cabin, KrisFlyer, PPS Club, Star Alliance, and partner access rules across global airports."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_1600_mainly_miles_singapore_airlines_lounge_eligibility_finder',
    '2026-12-23T16:18:00.000Z',
    '2026-12-23T16:18:00.000Z',
    '2026-12-23T16:18:00.000Z'
  ),
  (
    'tt_20261223_1600_mers_coronavirus_surveillance_alert_public_health_warning',
    '2026-12-23:HK:mers-coronavirus-surveillance-alert-public-health-warning',
    'HK',
    'mers-coronavirus-surveillance-alert-public-health-warning',
    'mers',
    '生物科技',
    '100+',
    100,
    93,
    '[{"title":"A Deadly Coronavirus Is Back in the Headlines. Should We Be Worried?","url":"https://www.yahoo.com/news/science/articles/deadly-coronavirus-back-headlines-worried-152905841.html","source":"Yahoo","snippet":"After MERS coronavirus cases were detected in China for the first time in over a decade, epidemiologists weigh transmission dynamics, fatality risk, and the value of rapid genomic surveillance and transparent reporting."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_1600_mers_coronavirus_surveillance_alert_public_health_warning',
    '2026-12-23T16:19:00.000Z',
    '2026-12-23T16:19:00.000Z',
    '2026-12-23T16:19:00.000Z'
  ),
  (
    'tt_20261223_1600_tesla_europe_model_3_y_powershare_v2l_3_7kw_adapter',
    '2026-12-23:ES:tesla-europe-model-3-y-powershare-v2l-3-7kw-adapter',
    'ES',
    'tesla-europe-model-3-y-powershare-v2l-3-7kw-adapter',
    'tesla model 3',
    '新能源汽车',
    '200+',
    200,
    94,
    '[{"title":"Tesla Powershare: Vehicle-to-Load for the Model 3 and Y","url":"https://basic-tutorials.com/news/tesla-powershare-vehicle-to-load-for-the-model-3-and-y/","source":"Basic Tutorials","snippet":"Tesla brings Powershare Vehicle-to-Load (V2L) to new Model 3 and Model Y vehicles in Europe via a dedicated Outlet Adapter, enabling up to 3.7 kW AC output through a standard Schuko socket for outdoor appliances and backup power."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_1600_tesla_europe_model_3_y_powershare_v2l_3_7kw_adapter',
    '2026-12-23T16:20:00.000Z',
    '2026-12-23T16:20:00.000Z',
    '2026-12-23T16:20:00.000Z'
  );

-- 4. Idempotent rebuild of topic_stats from post_tags, posts, and post_metrics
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
  ) AS heat_score,
  MAX(COALESCE(pm.updated_at, p.updated_at, p.created_at)) AS updated_at
FROM post_tags pt
JOIN posts p ON p.id = pt.post_id
LEFT JOIN post_metrics pm ON pm.post_id = p.id
GROUP BY pt.tag;

-- 5. Idempotent recalculation of users.posts_count for official_trends
UPDATE users
SET posts_count = COALESCE((
  SELECT COUNT(*)
  FROM posts p
  WHERE p.author_id = users.id
), 0)
WHERE id = 'official_trends';
