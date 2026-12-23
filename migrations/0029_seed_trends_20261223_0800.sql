-- Idempotent seed migration for 2026-12-23 08:00 UTC batch of 20 AI-polished Chinese trend posts
-- Authored by official_trends, synced with post_tags, trend_topics, topic_stats, and users.posts_count
-- Associated Loop: FFm7Ma-5PqY

-- 1. Seed 20 trend posts into posts table (idempotent via INSERT OR IGNORE)
INSERT OR IGNORE INTO posts (
  id,
  author_id,
  content,
  image_url,
  tags_json,
  likes_count,
  comments_count,
  created_at,
  updated_at
)
VALUES
  (
    'trend_20261223_0800_csa_singapore_raises_cyber_threat_alert_ai_attacks',
    'official_trends',
    '新加坡网络安全局（CSA）拉响全国威胁警戒升级警报！直指 AI 驱动攻击提速，敦促政企掌门人立刻加固核心防线'
      || char(10) || char(10)
      || '据新加坡《海峡时报》（The Straits Times）报道，新加坡网络安全局（CSA）正式宣布上调全国网络威胁警戒级别，并向各行业机构与企业管理层发出紧急呼吁，要求立即强化网络防御体系，以应对日益频繁且自动化程度持续攀升的 AI 驱动型网络攻击。'
      || char(10) || char(10)
      || '深度观察：国家级安全机构主动上调警戒级别，核心信号在于攻防不对称性已被生成式 AI 彻底改写。攻击者正利用大模型批量生成高度逼真的多语言鱼叉钓鱼邮件、自动化挖掘零日/N-day 漏洞链，甚至在入侵后动态编排横向移动与权限提升脚本，将传统以天计的渗透周期压缩到分钟级。面对这种「机器对机器」的攻防节奏，企业仅靠外围防火墙和人工值守 SOC 早已力不从心，必须将零信任身份校验（强 MFA / Passkey）、终端检测与自动化响应（EDR/SOAR）以及关键业务系统的不可变离线备份升级为董事会级基线。'
      || char(10) || char(10)
      || '讨论引导：当攻击方已经全面用上 AI 自动化工具链，你认为防守方最应优先投入预算的方向是「部署 AI 驱动的自动化威胁检测与响应」，还是先把「全员强身份认证、补丁治理与离线容灾」等基础卫生做到 100%？'
      || char(10) || char(10)
      || '#网络安全 #AI攻防 #新加坡 #企业防护'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- The Straits Times: https://www.straitstimes.com/singapore/csa-tells-singapore-leaders-to-shore-up-cyberdefences-now-as-it-raises-alert-threat-level',
    'https://cassette.sphdigital.com.sg/image/straitstimes/cb65dbf61144aa05bc67c6ba7b9ada0be9a640cfee084cdd410cb2f689de51db?t=og',
    '["网络安全","AI攻防","新加坡","企业防护"]',
    0,
    0,
    '2026-12-23T08:01:00.000Z',
    '2026-12-23T08:01:00.000Z'
  ),
  (
    'trend_20261223_0800_wordpress_pods_plugin_unauthenticated_db_exposure',
    'official_trends',
    'WordPress 热门插件 Pods 曝高危未授权访问漏洞！访客无需登录即可直接读取数据库敏感数据，运维需火速核查 3.3.9.5 版本'
      || char(10) || char(10)
      || '据德国科技媒体 Dr. Web（www.drweb.de）报道，广泛用于自定义内容类型与字段管理的 WordPress 热门插件 Pods 近日披露严重安全漏洞：攻击者或未登录访客无需任何账号权限，即可直接读取站点数据库中的敏感数据。安全提醒呼吁所有站长立即检查插件是否已升级至修复版本 3.3.9.5。'
      || char(10) || char(10)
      || '深度观察：WordPress 生态支撑着全球海量企业官网与内容站点，但其高度灵活的插件架构也长期面临「权限边界失守」的顽疾。类似 Pods 这类负责底层自定义数据表、短代码渲染与 REST API 暴露的通用框架插件，一旦在路由鉴权（`permission_callback`）或短代码参数白名单校验上出现疏漏，就会瞬间演变为面向全网的「任意数据库表读取器」。对于中小站点运维而言，除了启用关键安全补丁自动更新外，更应在 WAF 层封禁非必要 REST 接口探测，并对插件数据库账号实施最小表级权限隔离。'
      || char(10) || char(10)
      || '讨论引导：面对 WordPress 第三方插件频发高危未授权漏洞的现状，你认为企业建站团队应该「严格精简插件并建立自动化灰度升级与 WAF 虚拟补丁机制」，还是逐步转向静态站点生成（SSG）或 Headless CMS 架构来收缩攻击面？'
      || char(10) || char(10)
      || '#WordPress #安全漏洞 #未授权访问 #数据安全'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- www.drweb.de: https://www.drweb.de/pods-sicherheitsluecke-datenbank/',
    'https://www.drweb.de/wp-content/uploads/2026/12/schwere-sicherheitsluecke-bei-wordpress-plugin-pods-legt-daten-offen-beitragsbild.jpg',
    '["WordPress","安全漏洞","未授权访问","数据安全"]',
    0,
    0,
    '2026-12-23T08:02:00.000Z',
    '2026-12-23T08:02:00.000Z'
  ),
  (
    'trend_20261223_0800_chatgpt_1_2_billion_users_multilingual_india_growth',
    'official_trends',
    'ChatGPT 全球用户强势突破 12 亿！免费策略、多语言能力与非美市场成增长主引擎，印度周活领跑全球'
      || char(10) || char(10)
      || '据 Indian Television Dot Com 报道，ChatGPT 的全球用户规模已迈过 12 亿里程碑，且增长重心正加速向美国以外的广阔市场扩散。凭借免费层开放与多语言交互突破，印度成为领跑全球的使用重镇，医疗健康、金融服务、教育辅导及科研辅助正迅速成长为平台最具代表性的高频落地场景。'
      || char(10) || char(10)
      || '深度观察：从极客尝鲜工具跃迁为 12 亿级国民基础设施，背后是一场极其硬核的推理成本与多语言工程胜利。要在新兴市场承接数亿级免费用户的并发请求，模型侧必须在量化压缩、MoE 稀疏激活、上下文缓存与跨语种 Tokenizer 效率上持续压低单次 Token 成本，否则免费增长极易演变为算力失血；而在产品侧，当非英语母语用户可以直接用本地语言完成看病问诊解释、理财条文拆解与学术文献研读时，AI 正在绕过传统桌面软件生态，直接以「移动优先 + 自然语言入口」重塑全球信息平权。'
      || char(10) || char(10)
      || '讨论引导：当通用 AI 平台用户突破 12 亿并深入医疗、金融与教育等日常场景，你认为下一阶段决定胜负的关键是「更低廉的普惠推理成本与本地语言深度适配」，还是「围绕垂直行业打造高可信、可溯源的专业代理（Agent）」？'
      || char(10) || char(10)
      || '#ChatGPT #AI普及 #多语言大模型 #全球科技'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Indian Television Dot Com: https://indiantelevision.com/mam/chatgpts-billion-user-revolution-is-free-multilingual-and-far-beyond-america/',
    'https://indiantelevision.com/wp-content/uploads/2026/11/OpenAI-1-1000x600.jpg',
    '["ChatGPT","AI普及","多语言大模型","全球科技"]',
    0,
    0,
    '2026-12-23T08:03:00.000Z',
    '2026-12-23T08:03:00.000Z'
  ),
  (
    'trend_20261223_0800_bpost_cyberattack_300k_citizens_data_risk',
    'official_trends',
    '比利时国家邮政 bpost 证实遭网络攻击！近 30 万民众个人数据面临泄露风险，年末物流高峰期基础设施再受严峻考验'
      || char(10) || char(10)
      || '据比利时法语主流媒体《自由比利时报》（La Libre.be）报道，比利时国家邮政运营商 bpost 证实，公司在刚刚过去的周末监测到系统遭到网络攻击，经初步排查确认，此次事件已波及近 30 万名民众的个人数据安全，正值圣诞节前包裹派送高峰，事件引发当地社会高度关注。'
      || char(10) || char(10)
      || '深度观察：国家邮政与大型快递网络往往是黑客在年末假日季最青睐的「双杀目标」——一方面，节前物流系统处于全年峰值负载，运维团队顾忌业务中断往往对停机隔离投鼠忌器；另一方面，邮政数据库天然汇聚了真实姓名、家庭住址、手机号与收寄轨迹等高价值实名关联信息，极易被二次利用于「虚假清关补税短信」或「包裹异常链接」等高转化率诈骗。国家级民生基础设施亟需将面向公众的收寄前端与核心主数据仓库彻底解耦，并落实严格的数据留存生命周期（TTL）与自动脱敏清理。'
      || char(10) || char(10)
      || '讨论引导：邮政与快递平台手握海量精确到门牌号的真实身份与收件记录，你认为行业是否应该强制推行「签收后短期自动匿名化归档」，以从源头压缩一旦被攻破后的民众隐私暴露面？'
      || char(10) || char(10)
      || '#数据泄露 #网络安全 #比利时邮政 #隐私保护'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- La Libre.be: https://www.lalibre.be/economie/entreprises-startup/2026/12/22/cyberattaque-chez-bpost-mauvaise-nouvelle-pour-les-donnees-personnelles-de-pres-de-300000-citoyens-UDL5IOPFIVDSFKRPFXBCWDVHY4/',
    'https://www.lalibre.be/resizer/v2/EOLE45MQ6JFIFAYNKFIMXP5RR4.jpg?auth=5b66b7344602090eef4912014d6dc7b77fe06d890b18bbfddb2a7482fdc22df8&width=900&height=471&quality=85&focal=2264%2C1508',
    '["数据泄露","网络安全","比利时邮政","隐私保护"]',
    0,
    0,
    '2026-12-23T08:04:00.000Z',
    '2026-12-23T08:04:00.000Z'
  ),
  (
    'trend_20261223_0800_brazil_central_bank_neon_pagamentos_pix_security_incident',
    'official_trends',
    '巴西央行通报 Neon Pagamentos 安全事件！涉及 Pix 即时支付密钥关联个人数据，普惠实时清算网络迎来接口治理大考'
      || char(10) || char(10)
      || '据 Times Brasil | CNBC 报道，巴西中央银行正式对外披露一起数据安全事件，涉及金融科技机构 Neon Pagamentos 旗下与巴西国民级即时支付系统 Pix 密钥相关联的用户个人注册信息。巴西央行按合规机制主动公开通报，再次将实时支付生态的接入端安全置于聚光灯下。'
      || char(10) || char(10)
      || '深度观察：Pix 之所以成为全球公认的实时支付标杆，离不开其极低的跨机构接入体验——用户输入手机号、税号或邮箱即可完成秒级转账，但这一「中心化目录 + 数百家持牌机构分布式查询」的架构也天然存在「木桶短板效应」。即便央行核心清算引擎固若金汤，只要某一家接入的金融科技机构在查询频率限流（Rate Limiting）、内部查询权限审计或第三方 API 密钥托管上出现薄弱环节，就会导致批量 Pix 注册元数据遭遍历或外泄。通过强制动态查询配额、异常枚举熔断与监管级透明披露，正是实时支付体系守住信任底线的关键工程机制。'
      || char(10) || char(10)
      || '讨论引导：像 Pix 这类全国统一的开放式实时支付网络，你认为监管机构应该通过「严苛的技术准入与实时异常查询熔断」从源头收紧中小金融科技机构的目录查询权限，还是保持低门槛接入并辅以事后高额罚则？'
      || char(10) || char(10)
      || '#Pix支付 #金融安全 #数据合规 #巴西央行'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Times Brasil | CNBC: https://timesbrasil.com.br/empresas-e-negocios/bancos-fintechs/banco-central-comunica-incidente-de-seguranca-envolvendo-dados-da-neon-pagamentos/',
    'https://storage.googleapis.com/bucket.timesbrasil.com.br/sites/2026/12/9e0ca561-images-4.webp',
    '["Pix支付","金融安全","数据合规","巴西央行"]',
    0,
    0,
    '2026-12-23T08:05:00.000Z',
    '2026-12-23T08:05:00.000Z'
  ),
  (
    'trend_20261223_0800_worlds_first_357k_ton_wind_methanol_ore_carrier',
    'official_trends',
    '35.7 万吨级海上巨无霸交付！全球首艘「风力辅助 + 甲醇双燃料」超大型矿砂船启航，将执航中巴铁矿石黄金航线'
      || char(10) || char(10)
      || '据科技工程媒体 Interesting Engineering 报道，中国近日正式交付全球首艘融合「风力辅助推进」与「甲醇双燃料动力」系统的 35.7 万吨级超大型矿砂船（VLOC）。该船未来将投入中国与巴西之间的远洋铁矿石运输航线，通过复合清洁动力显著降低重油消耗与全航程碳排放。'
      || char(10) || char(10)
      || '深度观察：远洋重型散货船单航次动辄跨越半个地球、能耗巨大，是全球交通体系中最难脱碳的「硬骨头」之一。这艘 35.7 万吨巨轮的工程巧思在于采用「组合拳」而非单一技术赌注：在南大西洋与印度洋常年信风带，甲板上的风力辅助推进装置（如转子风帆或刚性翼帆）可直接将自然风能转化为额外推力，实现「免费节油」；同时搭配可平滑切换的甲醇双燃料主机，既满足国际海事组织（IMO）日益收紧的碳强度指标（CII），又保留了当前绿色甲醇加注网络尚未全面铺开时的运营弹性，展现了中国高端船舶制造在系统集成上的领先实力。'
      || char(10) || char(10)
      || '讨论引导：在远洋航运迈向净零排放的路线竞争中，你更看好「风力辅助 + 绿色甲醇/氨双燃料」这类渐进可落地的复合方案，还是认为未来终局会走向小型模块化核动力商船？'
      || char(10) || char(10)
      || '#绿色航运 #甲醇双燃料 #风力辅助 #中国造船'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Interesting Engineering: https://interestingengineering.com/energy/worlds-first-methanol-dual-fuel-ore-carrier',
    'https://cms.interestingengineering.com/wp-content/uploads/2026/12/dual-fuel-ore-carrier.jpg',
    '["绿色航运","甲醇双燃料","风力辅助","中国造船"]',
    0,
    0,
    '2026-12-23T08:06:00.000Z',
    '2026-12-23T08:06:00.000Z'
  ),
  (
    'trend_20261223_0800_ocean_floor_strange_spheres_interstellar_strontium_chemistry',
    'official_trends',
    '深海海底捞出「天外来客」？科学家发现奇特微球，其锶同位素化学特征与太阳系已知物质格格不入'
      || char(10) || char(10)
      || '据美国科普媒体《大众机械》（Popular Mechanics）报道，科研团队在分析从深海海底打捞出的奇特金属/硅酸盐微球时，检测到了异常的锶（Strontium）同位素化学特征。这一与太阳系常规陨石及地球岩石截然不符的化学指纹，暗示这些微小熔融珠粒极有可能源自太阳系之外的星际空间。'
      || char(10) || char(10)
      || '深度观察：比起耗资数十亿美元发射深空探测器去拦截转瞬即逝的星际天体，深海沉积层其实是一座天然的「宇宙尘埃档案馆」——当星际流星体以极高速度闯入地球大气层发生烧蚀熔融，冷却后的亚毫米级微球会沉入受人类工业污染极少的深海泥床。要从数以万计的普通地球微粒与太阳系陨石球粒中验明正身，高度依赖超高精度质谱仪对微量元素及放射性成因同位素比值（如锶同位素）的精密测定。即便学界对单次样本的星际归属仍需严格交叉复验与排除人为工业煤灰干扰，这种「深海采样 + 精密地球化学鉴伪」的方法论正为人类低成本研究太阳系外物质打开新窗口。'
      || char(10) || char(10)
      || '讨论引导：关于海底异常微球是否真正来自太阳系之外，科学界历来主张「非凡的论断需要非凡的证据」。你觉得未来人类更有可能率先通过「深海微球精密分析」还是「新一代巡天望远镜 + 快速拦截探测器」拿到无可争议的星际岩石样本？'
      || char(10) || char(10)
      || '#深海探索 #星际物质 #同位素分析 #天体化学'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Popular Mechanics: https://www.popularmechanics.com/science/a74738284/strange-spheres-on-the-ocean-floor/',
    'https://hips.hearstapps.com/hmg-prod/images/e282d820-4c5d-41e9-b834-2c6f43c0de6b.jpeg?crop=1xw:0.75xh;0xw,0.25xh&resize=1200:*',
    '["深海探索","星际物质","同位素分析","天体化学"]',
    0,
    0,
    '2026-12-23T08:07:00.000Z',
    '2026-12-23T08:07:00.000Z'
  ),
  (
    'trend_20261223_0800_europe_2026_discontinued_cars_fiat_tipo_audi_a1',
    'official_trends',
    '告别菲亚特 Tipo 与奥迪 A1！2026 欧洲车市停产车型盘点：经典入门燃油小车集体谢幕，利润重构与电动化浪潮提速'
      || char(10) || char(10)
      || '据意大利权威汽车媒体 alVolante 报道，回顾过去十二个月的欧洲汽车市场，包括菲亚特 Tipo、奥迪 A1 在内的多款经典紧凑型与入门级主力车型已正式退出生产线。这份 2026 年度停产清单清晰折射出欧洲汽车工业正在经历剧烈的产品线洗牌与结构性转型。'
      || char(10) || char(10)
      || '深度观察：传统欧洲国民小车与豪华品牌入门紧凑车接连停产，背后是严苛法规与成本账本的双重挤压。欧盟日益升级的排放标准、强制标配的主动安全辅助（ADAS）与网络安全合规要求，对一辆 2 万欧元级小车和一辆 6 万欧元级中大型 SUV 施加的研发与硬件 BOM 成本增量几乎相等，导致低价燃油小车的单车毛利被迅速吞噬。传统车企被迫收缩入门车型、把有限的电池与研发资源向高溢价跨界 SUV 和纯电原生平台集中；但这也顺势在 2 万欧元平价代步车市场留出了巨大的供给真空，成为中国高性价比新能源小车切入欧洲腹地的绝佳突破口。'
      || char(10) || char(10)
      || '讨论引导：当奥迪 A1、菲亚特 Tipo 这类陪伴欧洲消费者多年的入门级燃油小车陆续停产退场，你认为未来 15 万元人民币（约 2 万欧元）以下的代步小车市场，会彻底由纯电小车接管吗？'
      || char(10) || char(10)
      || '#欧洲车市 #汽车工业 #电动化转型 #车型停产'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- alVolante: https://www.alvolante.it/news/addio-fiat-tipo-audi-a1-e-non-solo-10-auto-uscite-scena-nel-2026-423415',
    'https://immagini.alvolante.it/sites/default/files/styles/image_gallery_big/public/news_anteprima/2026/12/gallery-uscite-da-listino-2026.jpg',
    '["欧洲车市","汽车工业","电动化转型","车型停产"]',
    0,
    0,
    '2026-12-23T08:08:00.000Z',
    '2026-12-23T08:08:00.000Z'
  ),
  (
    'trend_20261223_0800_ford_bronco_carbon_monoxide_leak_lawsuit_recall',
    'official_trends',
    '逾 70 万辆大召回余波未平！福特因 Bronco 一氧化碳泄漏致死事故遭遇难大学生家属起诉，燃油车尾气密封与预警缺陷引关注'
      || char(10) || char(10)
      || '据美国哥伦比亚广播公司 CBS News 报道，此前因福特 Bronco 车型发生一氧化碳泄漏而不幸身亡的大学生家属已正式向福特汽车提起诉讼。就在本月初，福特刚刚因存在一氧化碳渗入车厢的安全隐患，宣布大规模召回超过 70 万辆汽车，此次诉讼令车企质量管控与召回时效再度面临严厉审视。'
      || char(10) || char(10)
      || '深度观察：一氧化碳无色无味、隐蔽性极强，一旦排气系统焊缝开裂、涡轮增压器周边密封老化或尾门负压区将废气倒灌进空调新风与车身钣金缝隙，在密闭停车怠速或冬季车窗紧闭场景下极易酿成致命悲剧。对于年销量数百万台的传统整车厂而言，多平台共享动力总成虽降低了采购成本，却也让单一排气/密封件设计缺陷瞬间放大为 70 万辆级的系统性召回黑洞。从主动安全工程角度看，在如今汽车普遍堆砌高算力智驾芯片的背景下，为燃油及混动车厢标配低成本的车内一氧化碳（CO）电化学传感器并联动自动开窗/外循环与紧急鸣笛报警，或许是最具性价比的「救命级」冗余设计。'
      || char(10) || char(10)
      || '讨论引导：鉴于一氧化碳无色无味且燃油/混动车型历史上多次出现尾气倒灌隐患，你认为各国汽车安全法规是否应该强制要求新车座舱内置一氧化碳浓度监测与自动换气报警功能？'
      || char(10) || char(10)
      || '#福特召回 #汽车安全 #质量缺陷 #一氧化碳泄漏'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- CBS News: https://www.cbsnews.com/news/ford-bronco-carbon-monoxide-lawsuits-recall/',
    'https://assets1.cbsnewsstatic.com/hub/i/r/2026/12/22/9dad0538-e825-4fa1-8b7e-c14f92c7b5c9/thumbnail/1200x630g4/c3e9e9afdd999b87031aa15f8726edc1/gettyimages-2298707728.jpg',
    '["福特召回","汽车安全","质量缺陷","一氧化碳泄漏"]',
    0,
    0,
    '2026-12-23T08:09:00.000Z',
    '2026-12-23T08:09:00.000Z'
  ),
  (
    'trend_20261223_0800_us_new_car_monthly_payment_record_855_dollars',
    'official_trends',
    '买辆新车月供飙上 855 美元创历史纪录！美国七年期长车贷渐成常态，高车价与高利率共振折射家庭消费金融承压'
      || char(10) || char(10)
      || '据汽车专业媒体 Auto Tecnica 报道，在整车售价居高不下与借贷利率维持高位的双重夹击下，美国消费者购买新车的平均月供已冲上 855 美元的历史新高。为了将每月账单压回可承受区间，越来越多购车家庭被迫拉长还款周期，长达七年（84 个月）的汽车贷款正加速沦为市场常态。'
      || char(10) || char(10)
      || '深度观察：855 美元的平均月供外加动辄七年的还款周期，本质上是汽车金融正在用「透支远期现金流」来勉强托住高昂的车价。这一结构潜藏着显著的金融与资产错配风险——汽车属于快速折旧的消耗品，84 个月超长贷款周期下，车主在前三四年极易陷入「残值低于剩余贷款本金」的负资产（Underwater Loan）陷阱，一旦中途换车或遭遇收入波动，就会触发违约率抬头并反噬车企金融公司的资产负债表。当普通中产连体面负担一辆新车都倍感吃力时，延长现有车辆保有年限、转向高性价比准新二手车以及压缩冗余豪华配置，正成为全球车市不可忽视的逆向趋势。'
      || char(10) || char(10)
      || '讨论引导：面对动辄七年分期、月供逼近 900 美元的高昂新车持有成本，如果当下需要换车，你会选择「拉长贷款买最新款新车」，还是「全款或短贷买一辆高性价比二手车/精简配置车型」来守住现金流？'
      || char(10) || char(10)
      || '#汽车金融 #美国车市 #消费信贷 #车贷月供'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Auto Tecnica: https://www.autotecnica.org/rata-media-auto-nuova-stati-uniti-855-dollari-record/',
    'https://www.autotecnica.org/wp-content/uploads/2026/12/234.jpg',
    '["汽车金融","美国车市","消费信贷","车贷月供"]',
    0,
    0,
    '2026-12-23T08:10:00.000Z',
    '2026-12-23T08:10:00.000Z'
  ),
  (
    'trend_20261223_0800_nexus_mods_warns_unofficial_gta6_pc_malware',
    'official_trends',
    '千万别点！Nexus Mods 紧急拉响警报：网传「非官方 GTA 6 PC 版」实为高危恶意软件诱饵，玩家切勿冒险下载'
      || char(10) || char(10)
      || '据韩国知名游戏媒体 GameMeca（게임메카）报道，全球最大模组社区之一 Nexus Mods 近日发布紧急安全警告，直指目前在社交平台与视频网站流传的所谓「《GTA 6》非官方 PC 版试玩视频及下载包」全系非官方渠道，背后暗藏极高危恶意软件风险，强烈呼吁玩家耐心等待 Rockstar 官方的 PC 版正式公告。'
      || char(10) || char(10)
      || '深度观察：每逢超现象级 3A 大作处于主机先行、PC 端「信息真空期」，黑灰产就会精准利用玩家的焦急心理发动大规模「信息窃取木马（Infostealer）」投放。这类伪装成「偷跑 PC 移植版」或「破解启动器」的安装包，通常会诱导玩家关闭杀毒软件并以管理员权限运行，随后在后台静默打包窃取浏览器保存的密码 Cookie、Steam/Epic 游戏账号令牌、Discord 会话以及加密货币钱包助记词，造成的损失远超一份正版游戏价格。对于游戏社区平台而言，建立热点关键词前置风险弹窗与社区校验机制，比事后封禁链接更能有效止损。'
      || char(10) || char(10)
      || '讨论引导：在等待《GTA 6》这类顶级大作登陆 PC 的漫长空窗期里，你平时会如何甄别社交平台上层出不穷的「偷跑资源」与「第三方 Mod 安装包」？有没有中过伪装游戏外挂/补丁的坑？'
      || char(10) || char(10)
      || '#GTA6 #游戏安全 #恶意软件 #NexusMods'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- 게임메카: https://www.gamemeca.com/view.php?gid=1786008',
    'https://cdn.gamemeca.com/gmdata/0001/786/008/gm417782_thumb___GTA6__.webp',
    '["GTA6","游戏安全","恶意软件","NexusMods"]',
    0,
    0,
    '2026-12-23T08:11:00.000Z',
    '2026-12-23T08:11:00.000Z'
  ),
  (
    'trend_20261223_0800_star_wars_kotor_remake_one_million_wishlists',
    'official_trends',
    '一波三折仍人气爆棚！《星球大战：旧共和国武士 重制版》愿望单突破 100 万，Saber Interactive 逆境续命经典 RPG'
      || char(10) || char(10)
      || '据意大利游戏媒体 Multiplayer.it 报道，开发商 Saber Interactive 正式宣布，历经多轮延期与开发主体更迭的《星球大战：旧共和国武士 重制版》（Star Wars: Knights of the Old Republic Remake）全球玩家愿望单数量已正式突破 100 万大关，印证了这部星战 RPG 传奇在核心玩家群中经久不衰的号召力。'
      || char(10) || char(10)
      || '深度观察：对于曾深陷「无限期搁置」传闻的经典 3A 重制项目而言，突破百万愿望单不仅是一剂强心针，更是一份极具商业含金量的市场需求验证，有助于开发商稳住发行资源与长周期研发投入。但从软件工程与游戏设计视角看，重制一款二十多年前的殿堂级 CRPG 绝非简单的高清贴图翻新——如何在保留原版分支对话深度、原力阵营抉择与经典剧情反转的前提下，把略显古老的半即时回合制战斗平稳现代化，同时避免老粉觉得「失去灵魂」、新玩家觉得「手感僵硬」，将是 Saber Interactive 接下来最严苛的交付考题。'
      || char(10) || char(10)
      || '讨论引导：当二十年前的殿堂级 RPG 迎来完全重制时，你更期待开发商「原汁原味保留经典回合/暂停策略战斗体系」，还是「彻底改造成符合现代手感的流畅动作 RPG」？'
      || char(10) || char(10)
      || '#星球大战 #经典重制 #RPG游戏 #游戏开发'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Multiplayer.it: https://multiplayer.it/notizie/star-wars-knights-of-the-old-republic-remake-e-in-un-milione-di-liste-dei-desideri.html',
    'https://multiplayer.net-cdn.it/thumbs/images/2026/12/11/star-wars-knights-of-the-old-republic-remake_8_jpg_1280x720_crop_q85.jpg',
    '["星球大战","经典重制","RPG游戏","游戏开发"]',
    0,
    0,
    '2026-12-23T08:12:00.000Z',
    '2026-12-23T08:12:00.000Z'
  ),
  (
    'trend_20261223_0800_sekiro_anime_movie_tv_edit_fromsoftware_apology',
    'official_trends',
    '剧场版竟是 TV 动画剪辑版？《只狼》动画电影宣发翻车引众怒，FromSoftware 与制作委员会双双发布致歉声明'
      || char(10) || char(10)
      || '据游戏媒体 Inven Global 报道，《只狼》衍生动画《SEKIRO: NO DEFEAT》近期因院线上映版本被曝实为 TV 动画剧集的剪辑拼装版，与此前观众预期的全新剧场版规格存在明显落差，引发全球粉丝强烈不满。对此，IP 原作方 FromSoftware 与动画制作委员会已分别发表公开致歉声明。'
      || char(10) || char(10)
      || '深度观察：近年来《双城之战》《赛博朋克：边缘行者》等高口碑佳作把游戏 IP 影视化的审美门槛拉到了前所未有的高度，但日本动画产业传统的「制作委员会多方分权模式」在跨媒介宣发协同上却频频掉链子。把 TV 剧集先期剪辑为「总集篇/先行剧场版」本是日漫常见商业操作，问题在于宣发口径模糊、未能向付费走进影院的核心玩家坦诚作品形态，直接触发了「预期违背」与信任反噬。对于 FromSoftware 这类凭借极致品控攒下金字招牌的工作室而言，哪怕授权外部团队操刀衍生动画，建立清晰的 IP 监修红线与宣发透明机制同样不容有失。'
      || char(10) || char(10)
      || '讨论引导：近年来热门游戏改编动画层出不穷，面对「TV 剧集剪辑上院线」这类商业操作，你觉得只要提前明示就能接受，还是认为既然卖了电影票就必须拿出独立规格的剧场版制作水准？'
      || char(10) || char(10)
      || '#只狼 #FromSoftware #游戏改编 #动画制作'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Inven Global: https://www.invenglobal.com/articles/30340/sekiro-anime-movie-was-a-tv-edit-all-along-and-fromsoftware-is-sorry',
    'https://static.invenglobal.com/upload/thumb/2026/12/22/c/n1797955213911292.jpg',
    '["只狼","FromSoftware","游戏改编","动画制作"]',
    0,
    0,
    '2026-12-23T08:13:00.000Z',
    '2026-12-23T08:13:00.000Z'
  ),
  (
    'trend_20261223_0800_ps5_slim_vs_original_ps5_hardware_comparison',
    'official_trends',
    'PS5 Slim 对比初代 PS5 深度拆解：649.99 美元定价、双前置 USB-C 与可拆卸模块化光驱背后的主机工程演进'
      || char(10) || char(10)
      || '据科技评测媒体 shattered.io 报道，一篇针对 PS5 Slim（CFI-2000）与初代 PS5（CFI-1000）的详细硬件对比引发主机玩家热议。评测全面梳理了两代机型在机身体积缩减、内置存储升级、可拆卸模块化光驱设计、双前置 USB-C 接口布局以及美国市场 649.99 美元定价上的核心差异。'
      || char(10) || char(10)
      || '深度观察：游戏主机生命周期中期的「Slim 改款」从来不只是外观瘦身，而是一场精密的供应链降本与平台统一工程。初代 PS5 需要为光驱版与数字版分别维护两套差异较大的模具与产线，而 CFI-2000 引入「可拆卸模块化光驱」后，索尼得以把主板和机身外壳高度标准化，既降低了库存 SKU 复杂度，又赋予数字版用户后期加装光驱的弹性；同时前置接口全面升级为双 USB-C，顺应了外设线缆与高速外置扩展的演进趋势。不过在半导体与存储元器件通胀周期下，改款主机不再像以往世代那样大幅降价，反而考验玩家在「体积、接口便利度」与「性价比」之间的务实权衡。'
      || char(10) || char(10)
      || '讨论引导：如果你现在打算入手一台 PS5，你会冲着更小巧机身、双前置 USB-C 和可拆卸光驱选择 PS5 Slim，还是觉得性价比更高的二手初代机型或直接观望 Pro/下一代主机更划算？'
      || char(10) || char(10)
      || '#PS5Slim #主机硬件 #模块化设计 #游戏主机'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- shattered.io: https://shattered.io/ps5-slim-vs-original-ps5-cfi-2000-vs-cfi-1000-649-99-dec-21/',
    'https://shattered.io/wp-content/uploads/2026/12/ps5-slim-vs-original-ps5-cfi-2000-vs-cfi-1000-649-99-dec-21-img13.webp',
    '["PS5Slim","主机硬件","模块化设计","游戏主机"]',
    0,
    0,
    '2026-12-23T08:14:00.000Z',
    '2026-12-23T08:14:00.000Z'
  ),
  (
    'trend_20261223_0800_netherlands_150_households_unauthorized_energy_switch',
    'official_trends',
    '人在家中坐、电表被「隔空换商」？荷兰近 150 户家庭能源合约遭无授权解约，自动化切换接口暴露身份校验大漏洞'
      || char(10) || char(10)
      || '据荷兰媒体 Rijnmond 报道，荷兰 Goeree-Overflakkee 地区近 150 个住址的居民在完全不知情、未签署任何同意书的情况下，家中的燃气与电力供应合约竟被自动解约并切换至其他能源供应商。这起离奇的「集体隔空换商」事件，直接暴露出公用事业自动化切换系统的身份校验漏洞。'
      || char(10) || char(10)
      || '深度观察：为了鼓励电力与燃气市场充分竞争，欧洲多国推行了「新供应商发起即自动解约旧合约」的一键携号转网式（One-Stop Switching）流程，极大提升了正常换商的便利性。但从分布式系统安全视角看，这种设计把信任完全押注在了「发起方已核验用户真实意愿」的隐式假设上——只要底层行业交换总线（EDI/API）缺乏由用户本人通过强身份凭证（如银行认证、短信双向确认或政府数字身份）签署的不可抵赖授权令牌，任何恶意代理商或配置错误脚本只需拿到地址与表号，就能批量触发「静默劫持」。便捷的自动化接口绝不能以牺牲显式双因子同意（Explicit Opt-in）为代价。'
      || char(10) || char(10)
      || '讨论引导：在水电燃气、宽带和手机号这类基础民生服务的「一键换商」流程中，你认为应该强制增加「原服务商或统一平台发起的二次本人确认」，即使会多花一两分钟，也要彻底堵死被静默劫持的漏洞吗？'
      || char(10) || char(10)
      || '#能源合约 #身份校验 #接口安全 #公用事业'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Rijnmond: https://www.rijnmond.nl/nieuws/2304170/energiecontract-van-140-huishoudens-zonder-medeweten-opgezegd-hoe-dan',
    'https://i.regiogroei.cloud/15a543f3-2715-3aad-8466-4d2a4698df6b.jpg?width=1200&height=630&aspect_ratio=1200:630',
    '["能源合约","身份校验","接口安全","公用事业"]',
    0,
    0,
    '2026-12-23T08:15:00.000Z',
    '2026-12-23T08:15:00.000Z'
  ),
  (
    'trend_20261223_0800_ecommerce_oversized_parcels_bin_packing_tradeoffs',
    'official_trends',
    '一根数据线发个大纸箱？欧洲消费者吐槽电商「运空气」惹众怒，拆解 3D 装箱优化算法与仓储吞吐率的硬核博弈'
      || char(10) || char(10)
      || '据德国公共广播媒体 Deutschlandfunk Nova 报道，随着年末网购高峰到来，欧洲消费者纷纷吐槽收到大量「大箱装小物、满箱填充纸」的过度包装快递。报道深入探访电商物流后台，揭示了看似反直觉的「纸箱装空气」背后，其实是 3D 装箱算法、纸箱规格标准化与自动化产线效率之间的复杂工程权衡。'
      || char(10) || char(10)
      || '深度观察：在计算机科学里，三维装箱问题（3D Bin Packing）本身就是经典的 NP-Hard 难题；放到日处理数十万单的现代智能仓中，约束条件更是成倍叠加：如果仓库备齐上百种尺寸纸箱，不仅分拣工位空间爆表、自动开箱封箱机难以兼容，还会拖垮订单出库节拍（Throughput）；同时，许多商品的主数据（长宽高重量）录入不准、易碎品必须留出抗冲击缓冲余量，都会迫使调度系统「宁大勿小」地推荐偏大箱型。如今行业真正有效的破局点，正在从人工选箱转向「动态激光扫描 + 按需即时裁切折叠（Right-Sized Packaging on Demand）」自动化产线，用硬件柔性把运输空载率和纸材浪费同步压下来。'
      || char(10) || char(10)
      || '讨论引导：拆快递时遇到「超大纸箱里躺着一个巴掌大小件」是不是瞬间血压拉满？你觉得电商平台应该优先普及「按商品体积现裁纸箱」的智能包装线，还是强制推广可循环回收的标准化周转快递箱？'
      || char(10) || char(10)
      || '#电商物流 #装箱算法 #绿色包装 #仓储工程'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Deutschlandfunk Nova: https://www.deutschlandfunknova.de/beitrag/pakete-ein-bisschen-luft-muss-rein',
    'https://static.deutschlandfunknova.de/transformations/editorial/_entryImage/tn-imago0861807469h.jpg',
    '["电商物流","装箱算法","绿色包装","仓储工程"]',
    0,
    0,
    '2026-12-23T08:16:00.000Z',
    '2026-12-23T08:16:00.000Z'
  ),
  (
    'trend_20261223_0800_chiikawa_japan_anime_industry_record_4_45_trillion_yen',
    'official_trends',
    '吉伊卡哇（Chiikawa）强势席卷院线！日本动画产业 2026 营收飙破 4.45 万亿日元创历史新高，轻治愈 IP 与全球流媒体双轮驱动'
      || char(10) || char(10)
      || '据《日本时报》（The Japan Times）报道，2026 年成为日本动画产业名副其实的「超级大年」：现象级人气 IP《吉伊卡哇》（Chiikawa）成功从短视频与社交媒体破圈席卷大银幕，叠加海外流媒体观众持续增长，推动日本动画产业总营收一举刷新至 4.45 万亿日元的历史最高纪录。'
      || char(10) || char(10)
      || '深度观察：4.45 万亿日元的创纪录营收，揭示了日本动画商业模式的深刻迭代——早已不再局限于重工业作画的「热血少年番」单轮驱动，而是形成了「全球流媒体同步分发 + 跨龄社交表情包 IP 全链路变现」的双引擎。以《吉伊卡哇》为例，它先以极低制作成本的短篇漫画与高频社交传播完成情绪共鸣与用户沉淀，再反哺剧场版票房、联名零售与快闪文旅，实现了远超传统新番的 IP 商业转化率与抗周期韧性；与此同时，海外营收占比持续攀升，也正在倒逼动画制作委员会改善底层原画师待遇并引入 AI 辅助上色与中间帧工具来缓解产能瓶颈。'
      || char(10) || char(10)
      || '讨论引导：从《吉伊卡哇》这类极简画风的轻治愈 IP 席卷大银幕，到海外流媒体撑起日本动画半壁江山，你今年最上头的一部动画电影或番剧是哪一部？你觉得情绪价值型轻 IP 会超越传统大制作长篇吗？'
      || char(10) || char(10)
      || '#吉伊卡哇 #日本动画 #二次元经济 #IP出海'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- The Japan Times: https://www.japantimes.co.jp/culture/2026/12/17/film/best-anime-films-series-2026/',
    'https://www.japantimes.co.jp/japantimes/uploads/images/2026/12/17/579142.png?v=3.1',
    '["吉伊卡哇","日本动画","二次元经济","IP出海"]',
    0,
    0,
    '2026-12-23T08:17:00.000Z',
    '2026-12-23T08:17:00.000Z'
  ),
  (
    'trend_20261223_0800_norad_santa_tracker_71st_anniversary_web_satellite',
    'official_trends',
    '缘起 1955 年一通错印电话！NORAD 圣诞老人追踪系统迎来 71 周年，看北美防空司令部如何用高并发 3D Web 与红外卫星玩转全民科普'
      || char(10) || char(10)
      || '据美国经典杂志《读者文摘》（Reader''s Digest）报道，始于 1955 年报纸错印电话号码的暖心传统——北美防空司令部（NORAD）「圣诞老人追踪系统」（NORAD Tracks Santa）今年迎来第 71 个年头。平安夜期间，全球家庭不仅可以通过实时 3D 网页追踪雪橇轨迹，还能拨打由大批志愿者值守的热线电话聆听实时播报。'
      || char(10) || char(10)
      || '深度观察：别看它是一场充满童趣的年度节日彩蛋，从互联网工程架构角度看，NORAD Santa Tracker 堪称全球最经典的「极致脉冲流量（Spiky Traffic）」演练场——全年 364 天流量平缓，唯独在平安夜 24 小时内要扛住来自全球上百个国家和地区、数千万家庭同时刷新 3D 地球渲染与实时坐标推送的洪峰并发。几十年来，这套系统从早期的纸质雷达图、人工接线台，一路演进到如今融合边缘 CDN 分发、WebGL 三维地理可视化、多语言语音交互与弹性云底座的科普标杆，把硬核的红外卫星侦测与雷达追踪原理润物细无声地种进了无数孩子的科技启蒙记忆里。'
      || char(10) || char(10)
      || '讨论引导：从 1955 年一场美丽的误会演变成持续 71 年的全球高并发实时 3D 科技传统，你觉得还有哪些硬核科研机构或航天/气象工程非常适合做出类似的全民互动科普项目？'
      || char(10) || char(10)
      || '#NORAD #圣诞追踪 #高并发架构 #科技科普'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Reader''s Digest: https://www.rd.com/article/norad-santa-claus-tracker/',
    'https://www.rd.com/wp-content/uploads/2026/12/NORAD-Santa-Tracker.jpg',
    '["NORAD","圣诞追踪","高并发架构","科技科普"]',
    0,
    0,
    '2026-12-23T08:18:00.000Z',
    '2026-12-23T08:18:00.000Z'
  ),
  (
    'trend_20261223_0800_singapore_bank_shares_retreat_2027_10k_allocation',
    'official_trends',
    '新加坡银行股回调之际，2027 年手握 1 万新元怎么投？国库券、定期存款与高息蓝筹再平衡策略引发热议'
      || char(10) || char(10)
      || '据新加坡《海峡时报》（The Straits Times）报道，随着迈入 2027 年前夕新加坡本地银行股出现阶段性回调，市场分析师正围绕「1 万新元如何稳健配置」展开深度探讨，重点权衡高息蓝筹股票、新加坡短期国库券（T-bills）、银行定期存款以及高流动性现金工具之间的收益与风险平衡。'
      || char(10) || char(10)
      || '深度观察：这轮讨论的底层逻辑，其实是利率周期切换下经典「股息溢价 vs 无风险收益率」的动态再定价。过去高利率阶段，银行净息差（NIM）扩张推高了盈利与股价，但一旦市场预期利率见顶回落，银行股短期估值承压的同时，定存与短期国库券（T-bills）的到期再投资收益率也会同步下行。对于中小额个人投资者而言，与其试图精准抄底单一板块，不如采用「杠铃式配置（Barbell Strategy）」：一部分锁入短期国库券或高流动现金守住安全垫，另一部分通过分批定投配置高股息蓝筹与宽基 ETF，用纪律化的再平衡穿越周期波动。'
      || char(10) || char(10)
      || '讨论引导：面向即将到来的 2027 年，如果你手里有一笔闲置资金（比如 1 万新元或等值 5 万元人民币），你会倾向于「全部放进国债/定存稳拿无风险利息」，还是「按比例搭配高股息蓝筹股与指数基金」博取长期复利？'
      || char(10) || char(10)
      || '#资产配置 #新加坡银行股 #国库券 #财富管理'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- The Straits Times: https://www.straitstimes.com/business/where-to-invest-10000-in-2027-as-singapore-bank-shares-retreat',
    'https://cassette.sphdigital.com.sg/image/straitstimes/3111e3a5483e4a02a8145d126cebb14d918960ef7ed217a183a571650828e4fd?t=og',
    '["资产配置","新加坡银行股","国库券","财富管理"]',
    0,
    0,
    '2026-12-23T08:19:00.000Z',
    '2026-12-23T08:19:00.000Z'
  ),
  (
    'trend_20261223_0800_gold_silver_2027_price_outlook_macro_forces',
    'official_trends',
    '剧烈震荡之后怎么走？2027 年黄金与白银价格展望：利率周期、央行购金与工业需求多重宏观力量正面交锋'
      || char(10) || char(10)
      || '据德国权威媒体《世界报》（WELT）报道，在经历了一整年波澜壮阔的剧烈震荡后，贵金属市场正迎来 2027 年的关键定价窗口。多位行业分析师系统梳理了明年主导黄金与白银走势的核心宏观力量，指出货币利率路径、各国央行储备配置节奏与实体工业需求将在高位展开激烈博弈。'
      || char(10) || char(10)
      || '深度观察：黄金与白银虽然同属贵金属，但在 2027 年的定价逻辑已出现显著分化。黄金的核心锚点正在从传统单一的「美债实际利率负相关」转向「主权债务扩张 + 地缘避险 + 央行外汇储备多元化」的复合框架，因此即便名义利率高位反复，结构性买盘仍为金价提供了较强底部支撑；而白银兼具金融属性与极强的工业属性——光伏银浆、新能源汽车电控及 AI 数据中心高频电子元器件对其构成刚性消耗，但也使其对全球制造业景气度更为敏感、价格弹性与波动率远高于黄金。看懂两者的属性剪刀差，远比盲目追涨杀跌更重要。'
      || char(10) || char(10)
      || '讨论引导：展望 2027 年的贵金属行情，你更看好作为「终极避险与央行压舱石」的黄金继续稳步领跑，还是更看好兼具光伏与电子工业刚需、弹性更大的白银实现补涨？'
      || char(10) || char(10)
      || '#黄金白银 #贵金属展望 #利率周期 #大宗商品'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- WELT: https://www.welt.de/newsticker/dpa_nt/infoline_nt/wirtschaft_nt/article6b29e9069418357c2b2fc0c2/preise-fuer-gold-und-silber-worauf-es-2027-ankommen-duerfte.html',
    'https://images.welt.de/6b29e9069418357c2b2fc0c2/ba62fe565ab2ee264f816621aa5f719b-master/ci16x9-w1200/york-tetzlaff',
    '["黄金白银","贵金属展望","利率周期","大宗商品"]',
    0,
    0,
    '2026-12-23T08:20:00.000Z',
    '2026-12-23T08:20:00.000Z'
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
  'trend_20261223_0800_csa_singapore_raises_cyber_threat_alert_ai_attacks',
  'trend_20261223_0800_wordpress_pods_plugin_unauthenticated_db_exposure',
  'trend_20261223_0800_chatgpt_1_2_billion_users_multilingual_india_growth',
  'trend_20261223_0800_bpost_cyberattack_300k_citizens_data_risk',
  'trend_20261223_0800_brazil_central_bank_neon_pagamentos_pix_security_incident',
  'trend_20261223_0800_worlds_first_357k_ton_wind_methanol_ore_carrier',
  'trend_20261223_0800_ocean_floor_strange_spheres_interstellar_strontium_chemistry',
  'trend_20261223_0800_europe_2026_discontinued_cars_fiat_tipo_audi_a1',
  'trend_20261223_0800_ford_bronco_carbon_monoxide_leak_lawsuit_recall',
  'trend_20261223_0800_us_new_car_monthly_payment_record_855_dollars',
  'trend_20261223_0800_nexus_mods_warns_unofficial_gta6_pc_malware',
  'trend_20261223_0800_star_wars_kotor_remake_one_million_wishlists',
  'trend_20261223_0800_sekiro_anime_movie_tv_edit_fromsoftware_apology',
  'trend_20261223_0800_ps5_slim_vs_original_ps5_hardware_comparison',
  'trend_20261223_0800_netherlands_150_households_unauthorized_energy_switch',
  'trend_20261223_0800_ecommerce_oversized_parcels_bin_packing_tradeoffs',
  'trend_20261223_0800_chiikawa_japan_anime_industry_record_4_45_trillion_yen',
  'trend_20261223_0800_norad_santa_tracker_71st_anniversary_web_satellite',
  'trend_20261223_0800_singapore_bank_shares_retreat_2027_10k_allocation',
  'trend_20261223_0800_gold_silver_2027_price_outlook_macro_forces'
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
    'tt_20261223_0800_csa_singapore_raises_cyber_threat_alert_ai_attacks',
    '2026-12-23:SG:csa-singapore-raises-cyber-threat-alert-ai-attacks',
    'SG',
    'csa-singapore-raises-cyber-threat-alert-ai-attacks',
    'singapore companies cyber defence advice',
    '网络安全',
    '500+',
    500,
    96,
    '[{"title":"Singapore’s Cyber Security Agency raises threat alert level; calls for reinforcing of cyberdefences","url":"https://www.straitstimes.com/singapore/csa-tells-singapore-leaders-to-shore-up-cyberdefences-now-as-it-raises-alert-threat-level","source":"The Straits Times","snippet":"Singapore raises cyber threat alert level as CSA urges organisations to strengthen defences against AI-driven attacks."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0800_csa_singapore_raises_cyber_threat_alert_ai_attacks',
    '2026-12-23T08:01:00.000Z',
    '2026-12-23T08:01:00.000Z',
    '2026-12-23T08:01:00.000Z'
  ),
  (
    'tt_20261223_0800_wordpress_pods_plugin_unauthenticated_db_exposure',
    '2026-12-23:DE:wordpress-pods-plugin-unauthenticated-db-exposure',
    'DE',
    'wordpress-pods-plugin-unauthenticated-db-exposure',
    'sicherheitslücke',
    'WordPress',
    '200+',
    200,
    95,
    '[{"title":"Pods: Sicherheitslücke legt Daten ohne Anmeldung offen","url":"https://www.drweb.de/pods-sicherheitsluecke-datenbank/","source":"www.drweb.de","snippet":"Pods-Plugin: Besucher ohne Konto können Daten auslesen. Prüfen Sie jetzt, ob auf Ihrer WordPress-Website schon Version 3.3.9.5 läuft."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0800_wordpress_pods_plugin_unauthenticated_db_exposure',
    '2026-12-23T08:02:00.000Z',
    '2026-12-23T08:02:00.000Z',
    '2026-12-23T08:02:00.000Z'
  ),
  (
    'tt_20261223_0800_chatgpt_1_2_billion_users_multilingual_india_growth',
    '2026-12-23:IE:chatgpt-1-2-billion-users-multilingual-india-growth',
    'IE',
    'chatgpt-1-2-billion-users-multilingual-india-growth',
    'chatgpt',
    'ChatGPT',
    '200+',
    200,
    96,
    '[{"title":"ChatGPT’s billion-user revolution is free, multilingual and far beyond America","url":"https://indiantelevision.com/mam/chatgpts-billion-user-revolution-is-free-multilingual-and-far-beyond-america/","source":"Indian Television Dot Com","snippet":"India leads adoption as healthcare, finance, education and scientific research emerge as major applications of the AI platform."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0800_chatgpt_1_2_billion_users_multilingual_india_growth',
    '2026-12-23T08:03:00.000Z',
    '2026-12-23T08:03:00.000Z',
    '2026-12-23T08:03:00.000Z'
  ),
  (
    'tt_20261223_0800_bpost_cyberattack_300k_citizens_data_risk',
    '2026-12-23:BE:bpost-cyberattack-300k-citizens-data-risk',
    'BE',
    'bpost-cyberattack-300k-citizens-data-risk',
    'vol de données',
    '数据泄露',
    '100+',
    100,
    94,
    '[{"title":"Cyberattaque chez bpost : mauvaise nouvelle pour les données personnelles de près de 300.000 citoyens","url":"https://www.lalibre.be/economie/entreprises-startup/2026/12/22/cyberattaque-chez-bpost-mauvaise-nouvelle-pour-les-donnees-personnelles-de-pres-de-300000-citoyens-UDL5IOPFIVDSFKRPFXBCWDVHY4/","source":"La Libre.be","snippet":"Following a cyberattack detected over the weekend on its systems, Belgian postal operator bpost confirms personal data of nearly 300,000 citizens was impacted."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0800_bpost_cyberattack_300k_citizens_data_risk',
    '2026-12-23T08:04:00.000Z',
    '2026-12-23T08:04:00.000Z',
    '2026-12-23T08:04:00.000Z'
  ),
  (
    'tt_20261223_0800_brazil_central_bank_neon_pagamentos_pix_security_incident',
    '2026-12-23:SE:brazil-central-bank-neon-pagamentos-pix-security-incident',
    'SE',
    'brazil-central-bank-neon-pagamentos-pix-security-incident',
    'pix',
    'Pix支付',
    '100+',
    100,
    93,
    '[{"title":"Banco Central comunica incidente de segurança envolvendo dados da Neon Pagamentos","url":"https://timesbrasil.com.br/empresas-e-negocios/bancos-fintechs/banco-central-comunica-incidente-de-seguranca-envolvendo-dados-da-neon-pagamentos/","source":"Times Brasil | CNBC","snippet":"Brazil''s Central Bank discloses a security incident involving personal data linked to Pix instant-payment keys under Neon Pagamentos."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0800_brazil_central_bank_neon_pagamentos_pix_security_incident',
    '2026-12-23T08:05:00.000Z',
    '2026-12-23T08:05:00.000Z',
    '2026-12-23T08:05:00.000Z'
  ),
  (
    'tt_20261223_0800_worlds_first_357k_ton_wind_methanol_ore_carrier',
    '2026-12-23:AE:worlds-first-357k-ton-wind-methanol-ore-carrier',
    'AE',
    'worlds-first-357k-ton-wind-methanol-ore-carrier',
    'fuel',
    '绿色航运',
    '200+',
    200,
    95,
    '[{"title":"World’s first 357,000-ton wind-assisted methanol ship to carry iron ore to Brazil route","url":"https://interestingengineering.com/energy/worlds-first-methanol-dual-fuel-ore-carrier","source":"Interesting Engineering","snippet":"China delivered the world''s first ore carrier combining wind-assisted propulsion and methanol dual-fuel technology to reduce fuel consumption and emissions."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0800_worlds_first_357k_ton_wind_methanol_ore_carrier',
    '2026-12-23T08:06:00.000Z',
    '2026-12-23T08:06:00.000Z',
    '2026-12-23T08:06:00.000Z'
  ),
  (
    'tt_20261223_0800_ocean_floor_strange_spheres_interstellar_strontium_chemistry',
    '2026-12-23:AU:ocean-floor-strange-spheres-interstellar-strontium-chemistry',
    'AU',
    'ocean-floor-strange-spheres-interstellar-strontium-chemistry',
    'meteorite',
    '深海探索',
    '200+',
    200,
    93,
    '[{"title":"Scientists Found Strange Spheres On the Ocean Floor. Their Chemistry Doesn’t Match Our Solar System.","url":"https://www.popularmechanics.com/science/a74738284/strange-spheres-on-the-ocean-floor/","source":"Popular Mechanics","snippet":"An odd strontium signature hints these tiny beads recovered from the ocean floor were once molten rock from outside our solar system."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0800_ocean_floor_strange_spheres_interstellar_strontium_chemistry',
    '2026-12-23T08:07:00.000Z',
    '2026-12-23T08:07:00.000Z',
    '2026-12-23T08:07:00.000Z'
  ),
  (
    'tt_20261223_0800_europe_2026_discontinued_cars_fiat_tipo_audi_a1',
    '2026-12-23:IT:europe-2026-discontinued-cars-fiat-tipo-audi-a1',
    'IT',
    'europe-2026-discontinued-cars-fiat-tipo-audi-a1',
    'industria automobilistica',
    '欧洲车市',
    '200+',
    200,
    91,
    '[{"title":"Addio a Fiat Tipo, Audi A1 e non solo: le auto uscite di scena nel 2026","url":"https://www.alvolante.it/news/addio-fiat-tipo-audi-a1-e-non-solo-10-auto-uscite-scena-nel-2026-423415","source":"alVolante","snippet":"Over the past twelve months, numerous iconic compact and mainstream models including Fiat Tipo and Audi A1 ended production in Europe."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0800_europe_2026_discontinued_cars_fiat_tipo_audi_a1',
    '2026-12-23T08:08:00.000Z',
    '2026-12-23T08:08:00.000Z',
    '2026-12-23T08:08:00.000Z'
  ),
  (
    'tt_20261223_0800_ford_bronco_carbon_monoxide_leak_lawsuit_recall',
    '2026-12-23:AU:ford-bronco-carbon-monoxide-leak-lawsuit-recall',
    'AU',
    'ford-bronco-carbon-monoxide-leak-lawsuit-recall',
    'ford',
    '福特召回',
    '100+',
    100,
    93,
    '[{"title":"Ford sued by families of college students who died due to carbon monoxide leak in Bronco vehicle","url":"https://www.cbsnews.com/news/ford-bronco-carbon-monoxide-lawsuits-recall/","source":"CBS News","snippet":"The lawsuits follow a major recall Ford announced earlier this month of more than 700,000 vehicles due to the risk of a carbon monoxide leak."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0800_ford_bronco_carbon_monoxide_leak_lawsuit_recall',
    '2026-12-23T08:09:00.000Z',
    '2026-12-23T08:09:00.000Z',
    '2026-12-23T08:09:00.000Z'
  ),
  (
    'tt_20261223_0800_us_new_car_monthly_payment_record_855_dollars',
    '2026-12-23:FI:us-new-car-monthly-payment-record-855-dollars',
    'FI',
    'us-new-car-monthly-payment-record-855-dollars',
    'auto',
    '汽车金融',
    '1000+',
    1000,
    92,
    '[{"title":"USA: 855 dollari al mese per un’auto nuova","url":"https://www.autotecnica.org/rata-media-auto-nuova-stati-uniti-855-dollari-record/","source":"Auto Tecnica","snippet":"Average monthly new-car payment in the United States hits a record $855 amid high vehicle prices, interest rates, and seven-year auto loans."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0800_us_new_car_monthly_payment_record_855_dollars',
    '2026-12-23T08:10:00.000Z',
    '2026-12-23T08:10:00.000Z',
    '2026-12-23T08:10:00.000Z'
  ),
  (
    'tt_20261223_0800_nexus_mods_warns_unofficial_gta6_pc_malware',
    '2026-12-23:KR:nexus-mods-warns-unofficial-gta6-pc-malware',
    'KR',
    'nexus-mods-warns-unofficial-gta6-pc-malware',
    '그랜드 테프트 오토 vi',
    'GTA6',
    '500+',
    500,
    95,
    '[{"title":"넥서스 모드 \"GTA 6 비공식 PC판 쓰지 말고 기다려라\"","url":"https://www.gamemeca.com/view.php?gid=1786008","source":"게임메카","snippet":"Nexus Mods warns that circulating GTA 6 PC gameplay clips and downloads are unofficial and carry severe malware risks, urging players to wait for Rockstar''s official PC announcement."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0800_nexus_mods_warns_unofficial_gta6_pc_malware',
    '2026-12-23T08:11:00.000Z',
    '2026-12-23T08:11:00.000Z',
    '2026-12-23T08:11:00.000Z'
  ),
  (
    'tt_20261223_0800_star_wars_kotor_remake_one_million_wishlists',
    '2026-12-23:IT:star-wars-kotor-remake-one-million-wishlists',
    'IT',
    'star-wars-kotor-remake-one-million-wishlists',
    'xbox game pass',
    '星球大战',
    '100+',
    100,
    91,
    '[{"title":"Star Wars: Knights of the Old Republic Remake è in un milione di liste dei desideri","url":"https://multiplayer.it/notizie/star-wars-knights-of-the-old-republic-remake-e-in-un-milione-di-liste-dei-desideri.html","source":"Multiplayer.it","snippet":"Saber Interactive announces Star Wars: Knights of the Old Republic Remake has surpassed 1 million wishlists."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0800_star_wars_kotor_remake_one_million_wishlists',
    '2026-12-23T08:12:00.000Z',
    '2026-12-23T08:12:00.000Z',
    '2026-12-23T08:12:00.000Z'
  ),
  (
    'tt_20261223_0800_sekiro_anime_movie_tv_edit_fromsoftware_apology',
    '2026-12-23:ES:sekiro-anime-movie-tv-edit-fromsoftware-apology',
    'ES',
    'sekiro-anime-movie-tv-edit-fromsoftware-apology',
    'fromsoftware',
    '只狼',
    '100+',
    100,
    92,
    '[{"title":"Sekiro anime movie was a TV edit all along, and FromSoftware is sorry","url":"https://www.invenglobal.com/articles/30340/sekiro-anime-movie-was-a-tv-edit-all-along-and-fromsoftware-is-sorry","source":"Inven Global","snippet":"FromSoftware and the production committee behind SEKIRO: NO DEFEAT issued separate apologies after the anime theatrical release turned out to be a TV-series edit."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0800_sekiro_anime_movie_tv_edit_fromsoftware_apology',
    '2026-12-23T08:13:00.000Z',
    '2026-12-23T08:13:00.000Z',
    '2026-12-23T08:13:00.000Z'
  ),
  (
    'tt_20261223_0800_ps5_slim_vs_original_ps5_hardware_comparison',
    '2026-12-23:US:ps5-slim-vs-original-ps5-hardware-comparison',
    'US',
    'ps5-slim-vs-original-ps5-hardware-comparison',
    'ps5 slim',
    'PS5Slim',
    '100+',
    100,
    91,
    '[{"title":"PS5 Slim vs Original PS5: $649.99, 2 USB-C Ports","url":"https://shattered.io/ps5-slim-vs-original-ps5-cfi-2000-vs-cfi-1000-649-99-dec-21/","source":"shattered.io","snippet":"Detailed comparison of PS5 Slim (CFI-2000) vs original PS5 (CFI-1000) covering chassis volume, storage, detachable disc drive, dual front USB-C ports, and $649.99 US pricing."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0800_ps5_slim_vs_original_ps5_hardware_comparison',
    '2026-12-23T08:14:00.000Z',
    '2026-12-23T08:14:00.000Z',
    '2026-12-23T08:14:00.000Z'
  ),
  (
    'tt_20261223_0800_netherlands_150_households_unauthorized_energy_switch',
    '2026-12-23:NL:netherlands-150-households-unauthorized-energy-switch',
    'NL',
    'netherlands-150-households-unauthorized-energy-switch',
    'energiecontract',
    '能源合约',
    '1000+',
    1000,
    94,
    '[{"title":"Energiecontract van 140 huishoudens zonder medeweten opgezegd: hoe dan?","url":"https://www.rijnmond.nl/nieuws/2304170/energiecontract-van-140-huishoudens-zonder-medeweten-opgezegd-hoe-dan","source":"Rijnmond","snippet":"Residents of nearly 150 addresses in Goeree-Overflakkee had their gas and electricity supplier switched without consent, exposing vulnerabilities in automated utility-switching systems."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0800_netherlands_150_households_unauthorized_energy_switch',
    '2026-12-23T08:15:00.000Z',
    '2026-12-23T08:15:00.000Z',
    '2026-12-23T08:15:00.000Z'
  ),
  (
    'tt_20261223_0800_ecommerce_oversized_parcels_bin_packing_tradeoffs',
    '2026-12-23:CH:ecommerce-oversized-parcels-bin-packing-tradeoffs',
    'CH',
    'ecommerce-oversized-parcels-bin-packing-tradeoffs',
    'galaxus',
    '电商物流',
    '200+',
    200,
    92,
    '[{"title":"Pakete: Ein bisschen Luft muss rein","url":"https://www.deutschlandfunknova.de/beitrag/pakete-ein-bisschen-luft-muss-rein","source":"Deutschlandfunk Nova","snippet":"Why e-commerce parcels often ship with excess empty space—exploring the engineering trade-offs between automated 3D bin-packing algorithms, carton standardization, and warehouse throughput."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0800_ecommerce_oversized_parcels_bin_packing_tradeoffs',
    '2026-12-23T08:16:00.000Z',
    '2026-12-23T08:16:00.000Z',
    '2026-12-23T08:16:00.000Z'
  ),
  (
    'tt_20261223_0800_chiikawa_japan_anime_industry_record_4_45_trillion_yen',
    '2026-12-23:US:chiikawa-japan-anime-industry-record-4-45-trillion-yen',
    'US',
    'chiikawa-japan-anime-industry-record-4-45-trillion-yen',
    'chiikawa',
    '吉伊卡哇',
    '100+',
    100,
    92,
    '[{"title":"Anime had a monster year. Literally.","url":"https://www.japantimes.co.jp/culture/2026/12/17/film/best-anime-films-series-2026/","source":"The Japan Times","snippet":"Chiikawa conquered cinemas, international audiences kept streaming, and Japan''s animation industry hit a record ¥4.45 trillion in revenue."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0800_chiikawa_japan_anime_industry_record_4_45_trillion_yen',
    '2026-12-23T08:17:00.000Z',
    '2026-12-23T08:17:00.000Z',
    '2026-12-23T08:17:00.000Z'
  ),
  (
    'tt_20261223_0800_norad_santa_tracker_71st_anniversary_web_satellite',
    '2026-12-23:GB:norad-santa-tracker-71st-anniversary-web-satellite',
    'GB',
    'norad-santa-tracker-71st-anniversary-web-satellite',
    'santa tracker',
    'NORAD',
    '200+',
    200,
    91,
    '[{"title":"The U.S. Military Is Getting Ready to Track Santa—Here’s How Your Kids Can Follow Along","url":"https://www.rd.com/article/norad-santa-claus-tracker/","source":"Reader''s Digest","snippet":"The beloved NORAD Santa Tracker tradition that began with a misprinted phone number in 1955 returns for Christmas Eve with real-time 3D web tracking and volunteer call centers."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0800_norad_santa_tracker_71st_anniversary_web_satellite',
    '2026-12-23T08:18:00.000Z',
    '2026-12-23T08:18:00.000Z',
    '2026-12-23T08:18:00.000Z'
  ),
  (
    'tt_20261223_0800_singapore_bank_shares_retreat_2027_10k_allocation',
    '2026-12-23:SG:singapore-bank-shares-retreat-2027-10k-allocation',
    'SG',
    'singapore-bank-shares-retreat-2027-10k-allocation',
    'investment',
    '资产配置',
    '200+',
    200,
    91,
    '[{"title":"Where to invest $10,000 in 2027 as Singapore bank shares retreat","url":"https://www.straitstimes.com/business/where-to-invest-10000-in-2027-as-singapore-bank-shares-retreat","source":"The Straits Times","snippet":"With Singapore bank shares pulling back heading into 2027, analysts weigh allocation strategies across equities, Singapore T-bills, fixed deposits, and cash liquidity."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0800_singapore_bank_shares_retreat_2027_10k_allocation',
    '2026-12-23T08:19:00.000Z',
    '2026-12-23T08:19:00.000Z',
    '2026-12-23T08:19:00.000Z'
  ),
  (
    'tt_20261223_0800_gold_silver_2027_price_outlook_macro_forces',
    '2026-12-23:DE:gold-silver-2027-price-outlook-macro-forces',
    'DE',
    'gold-silver-2027-price-outlook-macro-forces',
    'goldpreis prognose',
    '黄金白银',
    '1000+',
    1000,
    93,
    '[{"title":"Preise für Gold und Silber - worauf es 2027 ankommen dürfte","url":"https://www.welt.de/newsticker/dpa_nt/infoline_nt/wirtschaft_nt/article6b29e9069418357c2b2fc0c2/preise-fuer-gold-und-silber-worauf-es-2027-ankommen-duerfte.html","source":"WELT","snippet":"After a turbulent year of sharp swings in precious metals, industry analysts outline the competing macro forces shaping gold and silver prices in 2027."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0800_gold_silver_2027_price_outlook_macro_forces',
    '2026-12-23T08:20:00.000Z',
    '2026-12-23T08:20:00.000Z',
    '2026-12-23T08:20:00.000Z'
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
