-- Idempotent seed migration for 2026-12-31 18:00 UTC batch of 20 AI-polished Chinese trend posts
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
    'trend_20261231_1800_hassett_cyber_risks_nsa_pqc_ai_upgrade',
    'official_trends',
    '白宫经济顾问称网络风险回落，NSA 同步敦促加快后量子密码与 AI 加密升级'
      || char(10) || char(10)
      || '据 CNBC 报道，白宫国家经济委员会主任 Kevin Hassett 在最新表态中称近期整体网络风险有所回落，但与此同时，美国国家安全局（NSA）联合多部门发布安全指导声明，敦促企业与关键基础设施机构加快向后量子密码（PQC）迁移，并同步升级 AI 时代下的加密防护体系。'
      || char(10) || char(10)
      || '深度观察：短期安全态势缓和与长期密码学底座演进并非同一时间尺度。针对金融、政务与云服务商的“先窃取、后解密”（Harvest Now, Decrypt Later）威胁已经实质存在，而企业内部 TLS 证书链、硬件安全模块（HSM）、代码签名及遗留物联网设备的密码敏捷性（Crypto-Agility）改造往往耗时数年。趁风险窗口期尽早梳理密钥资产清单并试点 NIST 后量子标准混合握手，远比被动应急替换更具成本优势。'
      || char(10) || char(10)
      || '讨论引导：在你的团队或所在行业中，目前是否已经将后量子密码（PQC）迁移纳入未来三年的架构演进路线图？你认为改造过程中最大的工程阻力是什么？'
      || char(10) || char(10)
      || '#后量子密码 #AI安全 #网络安全 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- CNBC: https://www.cnbc.com/2026/12/31/-us-ai-post-quantum-cryptography-upgrade-guidance.html',
    'https://image.cnbcfm.com/api/v1/image/108534078-1793991219956-gettyimages-2303340203-HASSETT_WH.jpeg?v=1793991243&w=1920&h=1080',
    '[{"url":"https://image.cnbcfm.com/api/v1/image/108534078-1793991219956-gettyimages-2303340203-HASSETT_WH.jpeg?v=1793991243&w=1920&h=1080","alt":"白宫国家经济委员会主任 Kevin Hassett 与美国 NSA 后量子密码升级指导新闻配图"}]',
    '["后量子密码","AI安全","网络安全","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-31T18:01:00.000Z',
    '2026-12-31T18:01:00.000Z'
  ),
  (
    'trend_20261231_1800_netherlands_ncsc_urgent_iphone_security_update',
    'official_trends',
    '荷兰国家网络安全中心紧急预警：iPhone 存在在野积极利用高危漏洞，敦促立即升级'
      || char(10) || char(10)
      || '据荷兰科技媒体 Bright 报道，苹果针对 iPhone 与 iPad 紧急推送系统安全更新，集中修补多个高危漏洞。荷兰国家网络安全中心（NCSC）随后发布公开安全警示，确认其中部分漏洞已面临在野积极利用（Active Exploitation）风险，强烈建议所有苹果移动设备用户立即完成系统升级。'
      || char(10) || char(10)
      || '深度观察：移动端零日漏洞在黑产与高阶间谍软件生态中价值极高，尤其是浏览器渲染引擎（WebKit）与内核态提权组合链，往往只需诱骗用户访问恶意网页即可触发无交互入侵。对于企业和政企移动办公环境而言，仅仅依赖个人用户手动点击升级远远不够，必须通过 MDM（移动设备管理）策略强制设定安全补丁截止窗口，并对高敏岗位默认开启 Lockdown Mode 缩小攻击面。'
      || char(10) || char(10)
      || '讨论引导：每次苹果发布紧急安全补丁时，你是会第一时间升级系统，还是会先观望几天续航与稳定性反馈？在企业办公手机上你支持强制自动更新吗？'
      || char(10) || char(10)
      || '#苹果 #网络安全 #智能手机 #应急响应'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Bright: https://www.bright.nl/nieuws/2174973/iphone-update-dringend-ncsc-meldt-actief-misbruik-van-kwetsbaarheid.html',
    'https://webp.br.cdn.pxr.nl/news/2026/12/29/87e0bab31ccf1fabeac553a651188cb86f2865df.jpg?width=1200',
    '[{"url":"https://webp.br.cdn.pxr.nl/news/2026/12/29/87e0bab31ccf1fabeac553a651188cb86f2865df.jpg?width=1200","alt":"荷兰国家网络安全中心敦促 iPhone 用户立即安装紧急安全更新新闻配图"}]',
    '["苹果","网络安全","智能手机","应急响应"]',
    'zh',
    0,
    0,
    '2026-12-31T18:02:00.000Z',
    '2026-12-31T18:02:00.000Z'
  ),
  (
    'trend_20261231_1800_jefferson_county_property_tax_portal_card_skimming',
    'official_trends',
    '美国杰斐逊县房产税支付门户疑遭银行卡侧录攻击，官方紧急提醒缴税人核查账单'
      || char(10) || char(10)
      || '据当地媒体 WBMA（ABC 33/40）报道，美国阿拉巴马州杰斐逊县政府发布紧急安全公告，指出其在线房产税缴纳门户可能遭遇银行卡侧录（Card Skimming / Magecart 类）恶意脚本攻击，呼吁近期通过该网站完成在线缴税的居民密切核查银行卡与信用卡对账单，防范资金盗刷。'
      || char(10) || char(10)
      || '深度观察：年末正是多地房产税、水电费与市政账单集中缴纳高峰，地方政务支付门户由于外包开发普遍、第三方统计与支付插件依赖复杂，极易成为客户端供应链注入攻击的突破口。随着 PCI DSS v4.0 对支付页脚本完整性监控提出刚性要求，政务与电商支付页必须严格落地子资源完整性校验（SRI）、细粒度内容安全策略（CSP）以及托管 iframe 支付表单隔离，彻底阻断恶意 JS 窃取卡号与 CVV。'
      || char(10) || char(10)
      || '讨论引导：在政务门户或中小商户网站进行在线缴费时，你更倾向直接输入银行卡号，还是优先使用 Apple Pay、PayPal 或虚拟一次性卡号来降低侧录风险？'
      || char(10) || char(10)
      || '#网络安全 #数字政务 #金融安全 #数据安全'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- WBMA: https://abc3340.com/news/local/jefferson-county-warns-of-possible-card-skimming-on-property-tax-payment-portal',
    'https://abc3340.com/resources/media2/16x9/1665/1320/7x0/90/2ec9ef6f-bba8-462b-a46d-b36ab05010ce-Cardskimmingwarning.png',
    '[{"url":"https://abc3340.com/resources/media2/16x9/1665/1320/7x0/90/2ec9ef6f-bba8-462b-a46d-b36ab05010ce-Cardskimmingwarning.png","alt":"美国阿拉巴马州杰斐逊县发布房产税在线支付门户银行卡侧录安全警告配图"}]',
    '["网络安全","数字政务","金融安全","数据安全"]',
    'zh',
    0,
    0,
    '2026-12-31T18:03:00.000Z',
    '2026-12-31T18:03:00.000Z'
  ),
  (
    'trend_20261231_1800_anime_ai_fan_video_copyright_debate_demon_slayer',
    'official_trends',
    '《天降之物》AI 二创获原作者致谢、《鬼灭之刃》遭下架：日本动漫界激辩 AI 版权边界'
      || char(10) || char(10)
      || '据日本科技内容媒体 shiritomo（hashout.jp）报道，近期 B 站粉丝利用生成式 AI 将漫画《天降之物》最终话影像化，收获超 60 万播放并获原作者水无月嵩公开致谢；而几乎同期，类似技术制作的《鬼灭之刃》AI 二创动画则遭到版权方迅速下架，相关动画监督关于版权保护的发声获 9 万点赞，引发业界对 AI 二创边界的激烈争论。'
      || char(10) || char(10)
      || '深度观察：两起截然相反的处置结果，精准折射出影视与动漫工业面对视频生成模型跃迁时的深层撕裂——对于已完结、商业开发尾声的作品，粉丝级 AI 补完被部分创作者视为情感共鸣与长尾复兴；但对于正处高价值院线与流媒体变现周期的头部 IP，逼近商业作画水准的 AI 二创直接触及制作委员会的独占改编权与商业护城河。未来内容生态亟需建立基于内容水印、授权白名单与收益分成的分级二创治理框架。'
      || char(10) || char(10)
      || '讨论引导：当生成式 AI 让普通粉丝也能做出接近电视动画质感的“未动画化章节”时，你认为版权方应该一刀切下架保护 IP，还是开放非商业授权与分成通道？'
      || char(10) || char(10)
      || '#人工智能 #内容生态 #AI治理 #影视工业'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- shiritomo: https://hashout.jp/ai/17317/',
    'https://hashout.jp/wp-content/uploads/2026/12/2138174528828400046-img-1200x675.png',
    '[{"url":"https://hashout.jp/wp-content/uploads/2026/12/2138174528828400046-img-1200x675.png","alt":"《天降之物》与《鬼灭之刃》生成式 AI 动漫二创视频引发日本业界版权讨论配图"}]',
    '["人工智能","内容生态","AI治理","影视工业"]',
    'zh',
    0,
    0,
    '2026-12-31T18:04:00.000Z',
    '2026-12-31T18:04:00.000Z'
  ),
  (
    'trend_20261231_1800_nate_silver_nobody_asked_for_this_ai_future',
    'official_trends',
    'Nate Silver 年末犀利评论：无人真正期待硅谷描绘的 AI 未来，2027 或迎舆论反噬'
      || char(10) || char(10)
      || '据 Silver Bulletin 专栏文章，知名数据新闻学者 Nate Silver 在 2026 年末发文直言，即便前沿 AI 实验室所宣称的技术路线图全部如期兑现，硅谷科技圈之外的绝大多数普通公众也从未主动期待过这样一个被算法全面接管的未来，并预警 2027 年可能出现更强烈的社会舆论与政策监管反弹。'
      || char(10) || char(10)
      || '深度观察：这番警示触及了当前 AI 产业最容易被技术叙事遮蔽的“社会许可（Social License）”短板。过去几年大模型竞赛高度聚焦基准跑分、融资规模与替代人力的话术，却在就业过渡、版权分配、内容真实性污染与能源消耗等公共议题上缺乏可信回应。真正具备长期生命力的 AI 产品，必须从“展示模型有多强”转向“让普通人拥有更高掌控感与可验证收益”，否则技术扩散越快，合规与民意阻力也会同步放大。'
      || char(10) || char(10)
      || '讨论引导：跳出科技从业者视角，你觉得身边普通用户目前对 AI 产品的情绪更多是“效率提升的兴奋”，还是“被迫接受的焦虑与疲惫”？'
      || char(10) || char(10)
      || '#人工智能 #AI治理 #AI应用 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Silver Bulletin: https://www.natesilver.net/p/nobody-asked-for-this-ai-future',
    'https://substackcdn.com/image/fetch/$s_!nuEM!,w_1200,h_675,c_fill,f_jpg,q_auto:good,fl_progressive:steep,g_auto/https%3A%2F%2Fsubstack-post-media.s3.amazonaws.com%2Fpublic%2Fimages%2Fc566c602-3c6b-442c-827d-95b55a459454_5251x3501.jpeg',
    '[{"url":"https://substackcdn.com/image/fetch/$s_!nuEM!,w_1200,h_675,c_fill,f_jpg,q_auto:good,fl_progressive:steep,g_auto/https%3A%2F%2Fsubstack-post-media.s3.amazonaws.com%2Fpublic%2Fimages%2Fc566c602-3c6b-442c-827d-95b55a459454_5251x3501.jpeg","alt":"数据新闻学者 Nate Silver 发表关于公众对 AI 未来态度与监管反弹的年末评论配图"}]',
    '["人工智能","AI治理","AI应用","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-31T18:05:00.000Z',
    '2026-12-31T18:05:00.000Z'
  ),
  (
    'trend_20261231_1800_binance_whale_withdrawals_40_48m_five_tokens',
    'official_trends',
    '链上监测：同一巨鲸两钱包从币安集中提走 4048 万美元五种代币，引年末流动性关注'
      || char(10) || char(10)
      || '据加密媒体 The Cryptonomist 报道，链上数据分析机构监测到两个归属于同一大户实体的钱包地址，在短时间内从币安（Binance）交易所集中提取五种加密资产，合计市值约 4048 万美元。在年末假期市场深度偏薄的时间窗口内，大额提币动作迅速引发交易员对交易所热钱包存量与巨鲸跨年调仓意图的高度关注。'
      || char(10) || char(10)
      || '深度观察：在加密市场微观结构中，大户将多币种资产从中心化交易所集中转入自托管冷钱包，通常意味着短期抛压意愿下降或正在进行年度机构审计与托管再平衡；但另一方面，假期订单簿挂单变薄时，单一实体的大额筹码迁移也极易经由链上告警机器人放大为情绪波动。对于量化与风控系统而言，将交易所净流入流出与衍生品资金费率、期权隐含波动率交叉验证，才能避免被单一提币信号误导。'
      || char(10) || char(10)
      || '讨论引导：在评估加密资产短期走势时，你更看重链上巨鲸大额充提币监测数据，还是宏观利率预期与现货 ETF 资金净流向？'
      || char(10) || char(10)
      || '#加密货币 #金融科技 #资本市场 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- The Cryptonomist: https://en.cryptonomist.ch/2026/12/31/binance-whale-withdrawals/',
    'https://cryptonomist.ch/wp-content/uploads/2026/12/binance-whale-withdrawals.webp',
    '[{"url":"https://cryptonomist.ch/wp-content/uploads/2026/12/binance-whale-withdrawals.webp","alt":"链上监测巨鲸钱包从币安集中提取总值 4048 万美元五种加密代币新闻配图"}]',
    '["加密货币","金融科技","资本市场","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-31T18:06:00.000Z',
    '2026-12-31T18:06:00.000Z'
  ),
  (
    'trend_20261231_1800_kazakhstan_state_crypto_reserve_bitcoin_miners_partners',
    'official_trends',
    '哈萨克斯坦拟将本土矿工纳入国家合作伙伴体系，借自挖比特币充实主权加密储备'
      || char(10) || char(10)
      || '据德国加密财经媒体 BTC-ECHO 报道，哈萨克斯坦正加速探索将本土合规加密矿工纳入国家合作伙伴体系，计划通过合作自挖比特币逐步充实主权级数字资产储备，同时配套强化电力配额审批、算力登记与税收合规框架，力图重塑中亚数字资产与算力基础设施格局。'
      || char(10) || char(10)
      || '深度观察：相较于直接动用外汇储备在二级市场高价购币，资源与电力富集型经济体选择“国家特许+合规矿场分成”模式，本质上是将局部弃风弃电或低谷火电产能转化为高流动性全球数字资产。不过，这一模式能否长久跑通，高度依赖电网峰谷调度能力与冬季供暖季用电保障——若矿场负荷无法在电网尖峰期实现秒级可中断响应，反而会重新触发民生限电与政策摇摆。'
      || char(10) || char(10)
      || '讨论引导：对于能源富集国家探索“合规挖矿+主权比特币储备”模式，你认为这是消化冗余电力的创新方案，还是会加剧国家资产负债表的高波动风险？'
      || char(10) || char(10)
      || '#比特币 #加密货币 #全球经济 #能源电网'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- BTC-ECHO: https://www.btc-echo.de/news/kasachstan-fuellt-staatliche-krypto-reserve-mit-selbst-geschuerften-bitcoin-243181/',
    'https://www.btc-echo.de/wp-content/uploads/2026/12/kasachstan-fuellt-staatliche-krypto-reserve-mit-selbst-geschuerften-bitcoin-scaled.jpg',
    '[{"url":"https://www.btc-echo.de/wp-content/uploads/2026/12/kasachstan-fuellt-staatliche-krypto-reserve-mit-selbst-geschuerften-bitcoin-scaled.jpg","alt":"哈萨克斯坦探索与本土矿工合作通过自挖比特币充实国家加密储备新闻配图"}]',
    '["比特币","加密货币","全球经济","能源电网"]',
    'zh',
    0,
    0,
    '2026-12-31T18:07:00.000Z',
    '2026-12-31T18:07:00.000Z'
  ),
  (
    'trend_20261231_1800_brazil_fixed_income_leads_2026_bitcoin_gold_decline',
    'official_trends',
    '高利率主宰 2026 巴西资产回报榜：固定收益强势领跑，比特币与黄金收官跌幅居前'
      || char(10) || char(10)
      || '据巴西主流媒体《圣保罗页报》（Folha de S.Paulo）年终盘点报道，受巴西央行基准利率（Selic）降息幅度低于市场预期影响，2026 年巴西高息环境持续主导资金定价，公私固定收益资产（Renda Fixa）成为全年表现最稳健亮眼的大类资产，而比特币与黄金则在年末统计口径中录得较大跌幅。'
      || char(10) || char(10)
      || '深度观察：巴西市场提供了一个极具代表性的高真实利率（Real Interest Rate）范本——当无风险或低风险国债与银行存单就能提供双位数名义票息时，不生息资产（如黄金、比特币）以及高估值成长资产的机会成本会被显著抬高。跨区域资产配置者在审视新兴市场回报时，除关注资产本身美元计价走势外，更须把本币汇率波动、通胀黏性与央行利率路径纳入统一风控模型。'
      || char(10) || char(10)
      || '讨论引导：在无风险固收利率依然处于相对高位的宏观周期里，你会选择把更多仓位锁定在稳健固收类产品，还是趁波动逆向布局黄金与加密等风险资产？'
      || char(10) || char(10)
      || '#全球经济 #资本市场 #比特币 #加密货币'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Folha de S.Paulo: https://www1.folha.uol.com.br/mercado/2026/12/com-juro-alto-renda-fixa-tem-melhor-desempenho-em-2026-bitcoin-e-ouro-tem-maiores-baixas.shtml',
    'https://f.i.uol.com.br/fotografia/2026/10/26/17930417496adfa555b3795_1793041749_3x2_xl.jpg',
    '[{"url":"https://f.i.uol.com.br/fotografia/2026/10/26/17930417496adfa555b3795_1793041749_3x2_xl.jpg","alt":"2026 年巴西高利率环境下固定收益领跑且比特币与黄金回调的年终财经配图"}]',
    '["全球经济","资本市场","比特币","加密货币"]',
    'zh',
    0,
    0,
    '2026-12-31T18:08:00.000Z',
    '2026-12-31T18:08:00.000Z'
  ),
  (
    'trend_20261231_1800_conceptia_technologies_nse_sme_ipo_allotment_status',
    'official_trends',
    '印度工程技术服务商 Conceptia Technologies 开启 NSE SME IPO 配售查询，中小科技募资热度不减'
      || char(10) || char(10)
      || '据印度券商平台 Kotak Neo 报道，印度工程设计与技术服务企业 Conceptia Technologies 登陆国家证券交易所中小企业板（NSE SME），并正式在登记机构 Integrated 与交易所官网开放 IPO 中签配售在线查询，反映出印度本土中小科技与工程服务企业在年末仍保持旺盛的一级市场融资活力。'
      || char(10) || char(10)
      || '深度观察：近年来印度 SME 板块成为本土工程研发外包、工业设计软件与垂直 IT 服务商对接居民储蓄的重要通道，背后既有本土零售资金通过 UPI 与数字券商高频申购的流动性支撑，也体现出制造业与工程数字化外包需求的结构性外溢。但中小企业板往往存在上市初期换手率高、流动性分层明显等特征，监管机构对信息披露质量与募资用途审计的持续收紧正成为市场健康扩容的关键护栏。'
      || char(10) || char(10)
      || '讨论引导：面对印度等新兴市场中小企业板频繁出现的高人气科技与工程服务 IPO，你更看重其高成长弹性，还是会更谨慎评估中小盘股的流动性与治理风险？'
      || char(10) || char(10)
      || '#资本市场 #科技股 #全球经济 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Kotak Neo: https://www.kotakneo.com/news/ipos/conceptia-technologies-ipo-allotment-status-check-online/',
    'https://www.kotakneo.com/uploads/conceptia_ipo_allotment_status_1920x1080_6f1370e096.webp',
    '[{"url":"https://www.kotakneo.com/uploads/conceptia_ipo_allotment_status_1920x1080_6f1370e096.webp","alt":"印度 Conceptia Technologies 在 NSE SME 板块开放 IPO 中签配售在线查询配图"}]',
    '["资本市场","科技股","全球经济","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-31T18:09:00.000Z',
    '2026-12-31T18:09:00.000Z'
  ),
  (
    'trend_20261231_1800_faa_boeing_757_wing_cracks_structural_inspection_order',
    'official_trends',
    '机翼现新结构裂纹：FAA 对 40 架波音 757 下达额外强制检查令，老龄机队维保承压'
      || char(10) || char(10)
      || '据航空资讯媒体 Air Data News 报道，因在检修中发现新的机翼结构疲劳裂纹，美国联邦航空管理局（FAA）针对 40 架美国注册的波音 757 客机下达额外强制结构检查适航指令。叠加此前刚刚生效的机身维修指令，这款早已停产但仍活跃在跨大陆与跨大西洋航线上的老龄窄体主力机型正面临更密集的维护压力。'
      || char(10) || char(10)
      || '深度观察：波音 757 凭借独特的高推重比与中远程航程表现，长期被多家航司视为“难以找到一对一替代品”的黄金机型；在新一代窄体机交付排期拉长的背景下，航司普遍被迫延长老龄机队服役周期。随着循环起降次数不断逼近金属结构设计疲劳阈值，无损探伤（NDT）频次增加与停场大修（MRO）工时上升，不仅直接推高单座运营成本，也对航空供应链的航材备件与预测性维护数据系统提出更高要求。'
      || char(10) || char(10)
      || '讨论引导：在新飞机产能受限、航司普遍延长老龄机型服役年限的当下，你在选乘航班时会刻意关注执飞机型与机龄信息吗？'
      || char(10) || char(10)
      || '#航空出行 #公共安全 #基础设施 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Air Data News: https://www.airdatanews.com/boeing-757-faces-another-structural-inspection-order-after-new-wing-cracks-found/',
    'https://www.airdatanews.com/uploads/aviation/2026/12/delta-air-lines-boeing-757-232-n648dl-landing-at-las-vegas-mccarran-international-airport-112g26cd.webp',
    '[{"url":"https://www.airdatanews.com/uploads/aviation/2026/12/delta-air-lines-boeing-757-232-n648dl-landing-at-las-vegas-mccarran-international-airport-112g26cd.webp","alt":"美国联邦航空管理局因发现机翼裂纹对波音 757 客机下达强制结构检查指令新闻配图"}]',
    '["航空出行","公共安全","基础设施","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-31T18:10:00.000Z',
    '2026-12-31T18:10:00.000Z'
  ),
  (
    'trend_20261231_1800_epic_games_store_final_free_game_2026_payday_3',
    'official_trends',
    'Epic 商店 2026 压轴神秘免费游戏揭晓：《收获日 3》限时开领拉动跨年活跃'
      || char(10) || char(10)
      || '据游戏媒体 ComicBook.com 报道，Epic Games 商店正式揭晓并上线 2026 年最后一款神秘免费游戏——多人合作劫案射击大作《收获日 3》（Payday 3）。延续历年圣诞跨年档的“神秘喜加一”传统，Epic 再次以知名 IP 联机作品作为压轴筹码，集中撬动 PC 玩家的年末装机活跃与平台登录留存。'
      || char(10) || char(10)
      || '深度观察：对于《收获日 3》这类主打四人合作与长期在线服务（Live-Service）的射击游戏而言，首发口碑遇冷后的最大瓶颈往往不是内容更新本身，而是匹配池活跃玩家基数不足。借助 Epic 免费发放一次性注入海量新玩家，不仅能迅速激活跨平台联机匹配体验，还为发行商后续通过 DLC 劫案包与外观内购实现长尾转化创造二次增长窗口，是平台获客与开发商拉新的典型双赢策略。'
      || char(10) || char(10)
      || '讨论引导：今年 Epic 商店的跨年连送活动里，你领取并真正下载游玩了哪几款作品？像《收获日 3》这样需要组队的联机游戏会让你拉上朋友一起入坑吗？'
      || char(10) || char(10)
      || '#游戏开发 #游戏IP #内容生态 #主机游戏'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- ComicBook.com: https://comicbook.com/gaming/news/epic-games-store-free-game-december-31-2026-payday-3/',
    'https://comicbook.com/wp-content/uploads/sites/4/2024/10/dc849b0a-c05e-4f01-8939-07600addc8c8.png?w=1200',
    '[{"url":"https://comicbook.com/wp-content/uploads/sites/4/2024/10/dc849b0a-c05e-4f01-8939-07600addc8c8.png?w=1200","alt":"Epic Games 商店 2026 年压轴神秘免费游戏《收获日 3》上线新闻配图"}]',
    '["游戏开发","游戏IP","内容生态","主机游戏"]',
    'zh',
    0,
    0,
    '2026-12-31T18:11:00.000Z',
    '2026-12-31T18:11:00.000Z'
  ),
  (
    'trend_20261231_1800_fallout_4_secret_ending_discovered_after_10_years',
    'official_trends',
    '发售十余年后《辐射 4》惊现隐藏结局彩蛋，大型开放世界 RPG 长尾生命力再获印证'
      || char(10) || char(10)
      || '据游戏媒体 GAMINGbible 报道，距离《辐射 4》（Fallout 4）首发已过去十余年，玩家社区近期意外发掘出一段此前极少被人触发的隐藏结局彩蛋，其中还包含致敬科幻经典《沙丘》的叙事元素，迅速在废土粉丝圈引发热烈讨论与新一轮多周目探索热潮。'
      || char(10) || char(10)
      || '深度观察：一款单机开放世界 RPG 在发售十年后依然能凭借隐藏任务分支与世界观细节登上热搜，核心在于其高度系统化的任务状态机设计、海量非强制探索内容以及经久不衰的 Mod 社区生态。在行业愈发倾向线性演出与快餐化运营的背景下，这种愿意为极少数深度探索者预埋“低触发率高惊喜度”内容的设计哲学，恰恰构成了顶级游戏 IP 跨越世代的口碑护城河。'
      || char(10) || char(10)
      || '讨论引导：你在玩《辐射》《上古卷轴》或《博德之门》这类大型开放世界 RPG 时，是更喜欢按主线高效通关，还是热衷于自己翻遍每个角落挖掘隐藏分支与彩蛋？'
      || char(10) || char(10)
      || '#游戏开发 #开放世界 #游戏IP #内容生态'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- GAMINGbible: https://www.gamingbible.com/news/fallout-4-secret-ending-discovered-882506-20261229',
    'https://resizer.ladbiblegroup.com/ogimage/v3/assets/bltbc1876152fcd9f07/blteeee7cf8d18c698e/6b338ea9334d8c06ec49e20a/Fallout_4_secret_ending_discovered.png',
    '[{"url":"https://resizer.ladbiblegroup.com/ogimage/v3/assets/bltbc1876152fcd9f07/blteeee7cf8d18c698e/6b338ea9334d8c06ec49e20a/Fallout_4_secret_ending_discovered.png","alt":"《辐射 4》发售十余年后被玩家社区发掘出隐藏结局彩蛋新闻配图"}]',
    '["游戏开发","开放世界","游戏IP","内容生态"]',
    'zh',
    0,
    0,
    '2026-12-31T18:12:00.000Z',
    '2026-12-31T18:12:00.000Z'
  ),
  (
    'trend_20261231_1800_justwatch_2026_rewind_project_hail_mary_the_pitt',
    'official_trends',
    'JustWatch 2026 美国流媒体年度榜出炉：《挽救计划》与《匹兹堡医护前线》双双登顶'
      || char(10) || char(10)
      || '据 Roastbrief US 报道，全球流媒体聚合索引平台 JustWatch 正式发布 2026 年度美国流媒体回望榜单（Rewind）。硬核科幻电影《挽救计划》（Project Hail Mary）与高口碑医疗剧集《匹兹堡医护前线》（The Pitt）凭借强劲的跨平台搜索与观影热度，分别摘得年度最受欢迎电影与剧集桂冠。'
      || char(10) || char(10)
      || '深度观察：年度榜单的冠亚军格局折射出观众审美正加速向“强叙事密度与专业质感”回归——无论是硬科幻小说改编的大制作电影，还是节奏紧凑、还原一线急诊生态的现实主义职业剧，都证明纯靠大 IP 堆砌特效已难以维持流媒体留存。与此同时，在内容版权高度碎片化的多平台时代，JustWatch 这类跨平台元数据聚合与观影意图数据，正成为评估作品真实破圈热度的重要第三方风向标。'
      || char(10) || char(10)
      || '讨论引导：2026 年你在流媒体平台上刷到过最惊喜的一部科幻片或职业剧是什么？在多平台会员割裂的情况下，你会借助聚合工具查片源吗？'
      || char(10) || char(10)
      || '#流媒体 #影视工业 #内容生态 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Roastbrief US: https://roastbrief.us/project-hail-mary-and-the-pitt-top-americas-streaming-year-justwatch-2026-rewind-reveals/',
    'https://roastbrief.us/wp-content/uploads/2026/12/Gemini_Generated_Image_f8c59b9fc5c8e3d0.jpeg',
    '[{"url":"https://roastbrief.us/wp-content/uploads/2026/12/Gemini_Generated_Image_f8c59b9fc5c8e3d0.jpeg","alt":"JustWatch 2026 美国流媒体年度榜单《挽救计划》与《匹兹堡医护前线》登顶配图"}]',
    '["流媒体","影视工业","内容生态","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-31T18:13:00.000Z',
    '2026-12-31T18:13:00.000Z'
  ),
  (
    'trend_20261231_1800_bgr_pluto_tv_fast_streaming_alternative_netflix_disney',
    'official_trends',
    '订阅费连涨催热“零月费”替代：Pluto TV 等 FAST 免费流媒体正分流 Netflix 与 Disney+ 用户'
      || char(10) || char(10)
      || '据科技媒体 BGR 报道，在 Netflix、Disney+ 等头部付费流媒体平台接连上调月费并收紧账号共享策略的背景下，免费广告支持型流媒体电视（FAST）应用 Pluto TV 正凭借零订阅门槛、海量线性主题频道与经典片库点播，成为越来越多家庭削减娱乐开支的实用替代方案。'
      || char(10) || char(10)
      || '深度观察：全球流媒体行业正经历明显的“订阅疲劳（Subscription Fatigue）”拐点。当单一家庭同时订阅三四个 SVOD 服务的年支出逼近甚至超过传统有线电视时，FAST 模式凭借“即开即播、降低选片决策负担、服务端动态广告插播（SSAI）”迅速抢占客厅大屏闲暇时长。对内容版权方而言，将过往长尾片库授权给 FAST 平台进行精细化程序化广告变现，也已成为弥补原创制作高成本的重要现金流补充。'
      || char(10) || char(10)
      || '讨论引导：为了省下不断上涨的视频会员月费，你愿意接受带贴片广告的免费流媒体服务，还是宁愿轮换订阅（看哪部剧再开哪家会员）？'
      || char(10) || char(10)
      || '#流媒体 #Netflix #内容生态 #全球经济'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- BGR: https://www.bgr.com/2355957/skip-netflix-disney-plus-try-alternative-app-pluto-tv/',
    'https://www.bgr.com/img/gallery/skip-disney-and-netflix-try-this-streaming-alternative-to-save-money/l-intro-1798063549.jpg',
    '[{"url":"https://www.bgr.com/img/gallery/skip-disney-and-netflix-try-this-streaming-alternative-to-save-money/l-intro-1798063549.jpg","alt":"Pluto TV 等免费广告支持型流媒体作为 Netflix 与 Disney+ 省钱替代方案新闻配图"}]',
    '["流媒体","Netflix","内容生态","全球经济"]',
    'zh',
    0,
    0,
    '2026-12-31T18:14:00.000Z',
    '2026-12-31T18:14:00.000Z'
  ),
  (
    'trend_20261231_1800_hong_kong_largest_ever_5000_drone_show_nye',
    'official_trends',
    '香港维港上演史上最大规模 5000 架无人机跨年大秀，高密度集群飞控硬实力吸睛'
      || char(10) || char(10)
      || '据半岛电视台（Al Jazeera）报道，香港维多利亚港海滨在跨年节点上演当地史上最大规模无人机光影表演，多达 5000 架无人机在夜空中精准编队变换出立体动态图案，吸引两岸大批市民与游客驻足观赏，也向全球展示了大型城市空域无人机集群调度的工程实力。'
      || char(10) || char(10)
      || '深度观察：在维多利亚港这样高楼林立、电磁环境复杂且海风阵风频发的城市核心水面上空同时指挥 5000 架无人机，背后是一整套严苛的分布式集群工程——既需要多基站 RTK 厘米级差分定位抵御建筑多径反射干扰，又要求机载端具备局部防碰撞自治算法与单机故障安全返航/降落冗余，同时地面指挥站必须实现毫秒级航迹同步与实时气象风速联动熔断。'
      || char(10) || char(10)
      || '讨论引导：在大型城市跨年庆典中，相比传统烟花汇演，你更喜欢环保且图案多变的千架级无人机编队秀，还是觉得“烟花+无人机”融合才最有仪式感？'
      || char(10) || char(10)
      || '#无人机 #硬科技 #消费数码 #公共安全'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Al Jazeera: https://www.aljazeera.com/video/newsfeed/2026/12/31/hong-kong-lights-up-skies-with-its-largest-ever-drone-show',
    'https://www.aljazeera.com/wp-content/uploads/2026/12/image-1798675227.jpg?resize=1920%2C1080&quality=80',
    '[{"url":"https://www.aljazeera.com/wp-content/uploads/2026/12/image-1798675227.jpg?resize=1920%2C1080&quality=80","alt":"香港维多利亚港上演 5000 架无人机集群编队跨年光影表演现场配图"}]',
    '["无人机","硬科技","消费数码","公共安全"]',
    'zh',
    0,
    0,
    '2026-12-31T18:15:00.000Z',
    '2026-12-31T18:15:00.000Z'
  ),
  (
    'trend_20261231_1800_iss_astronauts_ring_in_new_year_16_times_24_hours',
    'official_trends',
    '24 小时内连跨 16 次新年零点：国际空间站 2.8 万公里时速背后的轨道与时区科普'
      || char(10) || char(10)
      || '据资讯平台 Inshorts 报道，在地球各地陆续迎来新年倒计时之际，国际空间站（ISS）上的驻站宇航员则体验着独一无二的太空跨年——由于空间站以约 2.8 万公里/小时的速度在距地约 400 公里近地轨道运行，每约 90 分钟绕地球一周，宇航员在 24 小时内会经历 16 次日出日落，并连续穿越 16 次新年零点。'
      || char(10) || char(10)
      || '深度观察：高频昼夜交替对在轨航天器与宇航员均构成持续工程挑战。一方面，太阳能电池阵与蓄电池组每 90 分钟就要完成一次光照充电与地影放电循环，温控系统须在剧烈冷热交变中保持舱内恒温；另一方面，为了避免宇航员昼夜节律紊乱，空间站统一采用协调世界时（UTC）作为作息基准，并借助可调光谱 LED 照明模拟地面日光节律。随着未来商业空间站与近地轨道常驻任务增多，在轨人因工程与时间同步规范将愈发关键。'
      || char(10) || char(10)
      || '讨论引导：如果未来商业太空旅行走向普及，你最想体验在近地轨道上 24 小时连看 16 次日出日落，还是觉得在失重环境下适应作息会是个大挑战？'
      || char(10) || char(10)
      || '#商业航天 #硬科技 #基础设施 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Inshorts: https://inshorts.com/en/news/how-can-astronauts-ring-in-new-year-16-times-in-24-hours-in-space--1798639247665',
    'https://media.inshorts.com/inshorts/images/v1/variants/png/l/2026/12_dec/30_wed/img_1798638282265_719.png',
    '[{"url":"https://media.inshorts.com/inshorts/images/v1/variants/png/l/2026/12_dec/30_wed/img_1798638282265_719.png","alt":"国际空间站宇航员在近地轨道 24 小时内经历 16 次日出日落与新年零点科普配图"}]',
    '["商业航天","硬科技","基础设施","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-31T18:16:00.000Z',
    '2026-12-31T18:16:00.000Z'
  ),
  (
    'trend_20261231_1800_kitt_peak_national_observatory_nightly_stargazing_program',
    'official_trends',
    '美国基特峰国家天文台推出夜间观星项目，开放科研级光学望远镜与暗夜科普体验'
      || char(10) || char(10)
      || '据亚利桑那州媒体 KGUN 9 报道，拥有全球最密集光学与射电望远镜群之一的美国基特峰国家天文台（Kitt Peak National Observatory）推出面向公众的常态化夜间观星项目，访客可在专业天文解说员引导下近距离使用科研级光学望远镜观测深空天体，同时深入了解暗夜保护与现代天文观测技术。'
      || char(10) || char(10)
      || '深度观察：大型地面光学天文台正面临城市光污染扩张与低轨巨型卫星星座轨迹干扰的双重挤压。将部分历史望远镜与访客中心转化为高质量“暗夜科普+沉浸式观测”公共服务，不仅能为科研设施带来可持续的运维与科普经费补充，更重要的是能让公众切身理解严格控制照明色温与低轨反光亮度对基础科学观测的价值，在商业航天狂飙的时代凝聚起保护暗夜天空的社会共识。'
      || char(10) || char(10)
      || '讨论引导：你有多久没在几乎没有光污染的夜空下用肉眼看过清晰银河了？如果有机会参观专业天文台，你最想通过大口径望远镜亲眼观测哪类天体？'
      || char(10) || char(10)
      || '#硬科技 #商业航天 #消费数码 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- KGUN 9: https://www.kgun9.com/entertainment/things-to-do/kitt-peak-national-observatory-offers-a-nightly-stargazing-program-for-visitors',
    'https://ewscripps.brightspotcdn.com/dims4/default/985de63/2147483647/strip/true/crop/4032x2117+0+454/resize/1200x630!/quality/90/?url=http%3A%2F%2Fewscripps-brightspot.s3.amazonaws.com%2F34%2F6e%2Fdff522bb481391b896779791d37d%2Ffvlgydvxsaas524.jpg',
    '[{"url":"https://ewscripps.brightspotcdn.com/dims4/default/985de63/2147483647/strip/true/crop/4032x2117+0+454/resize/1200x630!/quality/90/?url=http%3A%2F%2Fewscripps-brightspot.s3.amazonaws.com%2F34%2F6e%2Fdff522bb481391b896779791d37d%2Ffvlgydvxsaas524.jpg","alt":"美国亚利桑那州基特峰国家天文台推出公众夜间观星体验项目新闻配图"}]',
    '["硬科技","商业航天","消费数码","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-31T18:17:00.000Z',
    '2026-12-31T18:17:00.000Z'
  ),
  (
    'trend_20261231_1800_hong_kong_observatory_nye_cold_front_rain_gale_warning',
    'official_trends',
    '香港天文台发布除夕冷锋特别提示：今夜急降温伴降雨强北风，户外跨年须防风保暖'
      || char(10) || char(10)
      || '据香港 Yahoo 新闻报道，香港天文台于 12 月 31 日除夕发布特别天气提示，预警受冷锋南下过境影响，当晚香港气温将显著急降并伴随阵雨及偏北强风，风寒效应令体感温度更低，提醒计划前往海滨等空旷区域参与跨年倒数活动的市民做好防风防雨与保暖措施，并密切留意实时天气变化。'
      || char(10) || char(10)
      || '深度观察：高密度滨海大都市在跨年夜叠加冷锋过境、降雨与强风，对城市气象短临预报与大型活动应急协同都是一次实战检验。通过多普勒雷达回波、自动气象站加密观测与移动终端分区推送，气象部门能够把冷锋抵达时间精确到小时级，帮助交通运力调度、人流疏导与医疗急救站点提前前置部署，避免湿冷大风诱发失温或拥挤踩踏等次生风险。'
      || char(10) || char(10)
      || '讨论引导：面对冷锋降温加降雨的除夕天气，你更倾向做好全套防风保暖装备去现场感受跨年倒数氛围，还是选择舒舒服服待在室内看直播跨年？'
      || char(10) || char(10)
      || '#极端天气 #公共安全 #应急响应 #基础设施'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Yahoo: https://hk.news.yahoo.com/%E9%99%A4%E5%A4%95%E5%80%92%E6%95%B8%E6%B3%A8%E6%84%8F%EF%BC%81%E4%BB%8A%E6%99%9A%E5%86%B7%E9%8B%92%E6%AE%BA%E5%88%B0%E6%80%A5%E9%99%8D%E6%BA%AB%E5%85%BC%E6%9C%89%E9%9B%A8-%E8%BD%89%E5%90%B9%E5%BC%B7%E5%8C%97%E9%A2%A8%E9%AB%94%E6%84%9F%E6%9B%B4%E5%87%8D-041610007.html',
    'https://s.yimg.com/lo/mysterio/api/bffd93cfb0c4c9c81d16195e3cdb5378efda712927b913337263707ceef7d4e2/lightyear_networkapi/resizefill_w1200%3Bquality_80%3Bformat_jpg/https%3A%2F%2Fd29szjachogqwa.cloudfront.net%2Fimages%2Fuser-uploaded%2Fscreenshot-2026-12-31-at-121124-pm_5192.png',
    '[{"url":"https://s.yimg.com/lo/mysterio/api/bffd93cfb0c4c9c81d16195e3cdb5378efda712927b913337263707ceef7d4e2/lightyear_networkapi/resizefill_w1200%3Bquality_80%3Bformat_jpg/https%3A%2F%2Fd29szjachogqwa.cloudfront.net%2Fimages%2Fuser-uploaded%2Fscreenshot-2026-12-31-at-121124-pm_5192.png","alt":"香港天文台发布除夕夜冷锋南下急降温伴随降雨与强北风天气提示配图"}]',
    '["极端天气","公共安全","应急响应","基础设施"]',
    'zh',
    0,
    0,
    '2026-12-31T18:18:00.000Z',
    '2026-12-31T18:18:00.000Z'
  ),
  (
    'trend_20261231_1800_australia_economists_tip_house_price_falls_2027_afr',
    'official_trends',
    '澳洲多位经济学家预警 2027 房价回调或延续至下半年，高利率与信贷收紧成核心掣肘'
      || char(10) || char(10)
      || '据澳大利亚《金融评论报》（AFR）最新季度经济学家调查报道，多位顶尖宏观经济学家预计澳大利亚住宅市场的下行调整将延续至 2027 年下半年才有望逐步企稳。受限于利率路径仍具黏性、居民住房可负担性逼近极限以及商业银行房贷审查收紧，楼市买盘承压态势短期难以彻底扭转。'
      || char(10) || char(10)
      || '深度观察：作为高度金融化的住宅市场，澳洲房价对按揭利率与审慎监管缓冲利率（Serviceability Buffer）的变动高度敏感。当房价收入比长期高企叠加生活成本压力时，即便核心首府城市仍存在结构性住房供给缺口，有效支付能力的边际衰减依然会主导短期成交定价。对于房贷金融科技平台与商业银行而言，如何在周期下行阶段强化抵押品实时估值监测与提前违约预警，正成为资产质量管理的核心课题。'
      || char(10) || char(10)
      || '讨论引导：面对利率周期与楼市回调交织的窗口期，你认为刚需购房者应该等待利率明确下行后再出手，还是更看重回调期挑选核心地段优质房源的议价空间？'
      || char(10) || char(10)
      || '#全球经济 #资本市场 #金融科技 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- AFR: https://www.afr.com/property/residential/economists-tip-house-price-falls-in-2027-how-far-will-they-go-20261228-p61kfn',
    'https://static.ffx.io/images/$zoom_1.3238%2C$multiply_1%2C$ratio_1.777778%2C$width_1059%2C$x_0%2C$y_54/t_crop_custom/c_scale%2Cw_800%2Cq_88%2Cf_jpg/t_afr_no_label_no_age_social_wm/427f53e977e607765623594fbd212cfd9381687679d4a450a49d4f7081f83578',
    '[{"url":"https://static.ffx.io/images/$zoom_1.3238%2C$multiply_1%2C$ratio_1.777778%2C$width_1059%2C$x_0%2C$y_54/t_crop_custom/c_scale%2Cw_800%2Cq_88%2Cf_jpg/t_afr_no_label_no_age_social_wm/427f53e977e607765623594fbd212cfd9381687679d4a450a49d4f7081f83578","alt":"澳大利亚《金融评论报》调查经济学家预测 2027 年澳洲房价走势新闻配图"}]',
    '["全球经济","资本市场","金融科技","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-31T18:19:00.000Z',
    '2026-12-31T18:19:00.000Z'
  ),
  (
    'trend_20261231_1800_gyeonggi_province_heavy_snow_cold_wave_emergency_level_1',
    'official_trends',
    '迎战年末强降雪与严寒预警：韩国京畿道启动“应急 1 阶段”统筹除雪与供暖保障'
      || char(10) || char(10)
      || '据韩联社（연합뉴스）报道，针对年末年初来袭的强降雪与严寒寒潮预警，韩国京畿道政府宣布自 12 月 31 日下午 1 时起正式启动灾难安全对策本部“应急 1 阶段”响应机制，全面统筹主干道前置除雪作业、桥梁与坡道防结冰撒布以及独居老人等脆弱群体的冬季供暖与防寒巡查保障。'
      || char(10) || char(10)
      || '深度观察：都市圈应对冬季复合型寒潮降雪，胜负往往取决于“降雪前 2 小时预撒融雪剂”与跨行政区路网协同速度。京畿道环绕首尔都市圈，承担着庞大的跨城通勤与冷链物流动脉，通过将气象传感器、路侧摄像头结冰识别、除雪车 GPS 调度与社区脆弱群体名册接入统一应急指挥平台，能够将极端低温引发的交通事故率、供水管网冻裂以及电网峰荷冲击降至最低。'
      || char(10) || char(10)
      || '讨论引导：在你所在城市遇到冬季暴雪或强寒潮天气时，你觉得市政应急保障最能直接提升安全感的举措是主干道连夜除雪、公共交通延时，还是老旧管网与供暖保障？'
      || char(10) || char(10)
      || '#极端天气 #应急响应 #公共安全 #基础设施'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- 연합뉴스: https://www.yna.co.kr/view/AKR20261231096700061',
    'https://img1.yna.co.kr/photo/yna/YH/2026/12/31/PYH2026123107700001300_P4.jpg',
    '[{"url":"https://img1.yna.co.kr/photo/yna/YH/2026/12/31/PYH2026123107700001300_P4.jpg","alt":"韩国京畿道因年末强降雪与严寒预警启动灾难安全应急 1 阶段响应新闻配图"}]',
    '["极端天气","应急响应","公共安全","基础设施"]',
    'zh',
    0,
    0,
    '2026-12-31T18:20:00.000Z',
    '2026-12-31T18:20:00.000Z'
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
  'trend_20261231_1800_hassett_cyber_risks_nsa_pqc_ai_upgrade',
  'trend_20261231_1800_netherlands_ncsc_urgent_iphone_security_update',
  'trend_20261231_1800_jefferson_county_property_tax_portal_card_skimming',
  'trend_20261231_1800_anime_ai_fan_video_copyright_debate_demon_slayer',
  'trend_20261231_1800_nate_silver_nobody_asked_for_this_ai_future',
  'trend_20261231_1800_binance_whale_withdrawals_40_48m_five_tokens',
  'trend_20261231_1800_kazakhstan_state_crypto_reserve_bitcoin_miners_partners',
  'trend_20261231_1800_brazil_fixed_income_leads_2026_bitcoin_gold_decline',
  'trend_20261231_1800_conceptia_technologies_nse_sme_ipo_allotment_status',
  'trend_20261231_1800_faa_boeing_757_wing_cracks_structural_inspection_order',
  'trend_20261231_1800_epic_games_store_final_free_game_2026_payday_3',
  'trend_20261231_1800_fallout_4_secret_ending_discovered_after_10_years',
  'trend_20261231_1800_justwatch_2026_rewind_project_hail_mary_the_pitt',
  'trend_20261231_1800_bgr_pluto_tv_fast_streaming_alternative_netflix_disney',
  'trend_20261231_1800_hong_kong_largest_ever_5000_drone_show_nye',
  'trend_20261231_1800_iss_astronauts_ring_in_new_year_16_times_24_hours',
  'trend_20261231_1800_kitt_peak_national_observatory_nightly_stargazing_program',
  'trend_20261231_1800_hong_kong_observatory_nye_cold_front_rain_gale_warning',
  'trend_20261231_1800_australia_economists_tip_house_price_falls_2027_afr',
  'trend_20261231_1800_gyeonggi_province_heavy_snow_cold_wave_emergency_level_1'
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
    'tt_20261231_1800_hassett_cyber_risks_nsa_pqc_ai_upgrade',
    '2026-12-31:HU:hassett-cyber-risks-nsa-pqc-ai-upgrade',
    'HU',
    'hassett-cyber-risks-nsa-pqc-ai-upgrade',
    'national security agency',
    '后量子密码',
    '200+',
    200,
    96,
    '[{"title":"Hassett says cyber risks have dropped even as NSA urges faster security upgrades","url":"https://www.cnbc.com/2026/12/31/-us-ai-post-quantum-cryptography-upgrade-guidance.html","source":"CNBC","snippet":"白宫国家经济委员会主任 Kevin Hassett 称网络风险回落，而 NSA 敦促加快后量子密码与 AI 时代加密系统升级。"}]',
    'CNBC',
    'published',
    'trend_20261231_1800_hassett_cyber_risks_nsa_pqc_ai_upgrade',
    '2026-12-31T18:01:00.000Z',
    '2026-12-31T18:01:00.000Z',
    '2026-12-31T18:01:00.000Z'
  ),
  (
    'tt_20261231_1800_netherlands_ncsc_urgent_iphone_security_update',
    '2026-12-31:BE:netherlands-ncsc-urgent-iphone-security-update',
    'BE',
    'netherlands-ncsc-urgent-iphone-security-update',
    'beveiligingslek',
    '苹果',
    '200+',
    200,
    97,
    '[{"title":"Nederlandse overheid adviseert je iPhone nu te updaten","url":"https://www.bright.nl/nieuws/2174973/iphone-update-dringend-ncsc-meldt-actief-misbruik-van-kwetsbaarheid.html","source":"Bright","snippet":"苹果发布 iPhone 与 iPad 紧急安全更新，荷兰国家网络安全中心确认漏洞存在在野利用风险并敦促立即升级。"}]',
    'Bright',
    'published',
    'trend_20261231_1800_netherlands_ncsc_urgent_iphone_security_update',
    '2026-12-31T18:02:00.000Z',
    '2026-12-31T18:02:00.000Z',
    '2026-12-31T18:02:00.000Z'
  ),
  (
    'tt_20261231_1800_jefferson_county_property_tax_portal_card_skimming',
    '2026-12-31:KE:jefferson-county-property-tax-portal-card-skimming',
    'KE',
    'jefferson-county-property-tax-portal-card-skimming',
    'tax',
    '网络安全',
    '200+',
    200,
    95,
    '[{"title":"Jefferson County warns of possible card skimming on property tax payment portal","url":"https://abc3340.com/news/local/jefferson-county-warns-of-possible-card-skimming-on-property-tax-payment-portal","source":"WBMA","snippet":"美国阿拉巴马州杰斐逊县政府警告在线房产税支付门户可能遭遇银行卡侧录攻击，提醒用户核查账单。"}]',
    'WBMA',
    'published',
    'trend_20261231_1800_jefferson_county_property_tax_portal_card_skimming',
    '2026-12-31T18:03:00.000Z',
    '2026-12-31T18:03:00.000Z',
    '2026-12-31T18:03:00.000Z'
  ),
  (
    'tt_20261231_1800_anime_ai_fan_video_copyright_debate_demon_slayer',
    '2026-12-31:JP:anime-ai-fan-video-copyright-debate-demon-slayer',
    'JP',
    'anime-ai-fan-video-copyright-debate-demon-slayer',
    '鬼滅の刃',
    '人工智能',
    '500+',
    500,
    96,
    '[{"title":"『そらのおとしもの』のAI動画に原作者が感謝、『鬼滅の刃』は削除――監督の訴えに9万いいね","url":"https://hashout.jp/ai/17317/","source":"shiritomo","snippet":"《天降之物》AI 粉丝视频获原作者公开致谢而《鬼灭之刃》二创遭下架，引发日本动漫界关于 AI 版权边界激辩。"}]',
    'shiritomo',
    'published',
    'trend_20261231_1800_anime_ai_fan_video_copyright_debate_demon_slayer',
    '2026-12-31T18:04:00.000Z',
    '2026-12-31T18:04:00.000Z',
    '2026-12-31T18:04:00.000Z'
  ),
  (
    'tt_20261231_1800_nate_silver_nobody_asked_for_this_ai_future',
    '2026-12-31:SA:nate-silver-nobody-asked-for-this-ai-future',
    'SA',
    'nate-silver-nobody-asked-for-this-ai-future',
    '2026',
    '人工智能',
    '500+',
    500,
    95,
    '[{"title":"Nobody asked for this AI future","url":"https://www.natesilver.net/p/nobody-asked-for-this-ai-future","source":"Silver Bulletin","snippet":"Nate Silver 年末评论指出硅谷泡沫外的大多数公众并未期待当下 AI 未来图景，2027 年或迎舆论与监管反弹。"}]',
    'Silver Bulletin',
    'published',
    'trend_20261231_1800_nate_silver_nobody_asked_for_this_ai_future',
    '2026-12-31T18:05:00.000Z',
    '2026-12-31T18:05:00.000Z',
    '2026-12-31T18:05:00.000Z'
  ),
  (
    'tt_20261231_1800_binance_whale_withdrawals_40_48m_five_tokens',
    '2026-12-31:ES:binance-whale-withdrawals-40-48m-five-tokens',
    'ES',
    'binance-whale-withdrawals-40-48m-five-tokens',
    'binance',
    '加密货币',
    '200+',
    200,
    93,
    '[{"title":"Binance whale withdrawals total $40.48M in five tokens","url":"https://en.cryptonomist.ch/2026/12/31/binance-whale-withdrawals/","source":"The Cryptonomist","snippet":"两个归属于同一巨鲸的钱包从币安集中提走五种加密代币，总价值约 4048 万美元。"}]',
    'The Cryptonomist',
    'published',
    'trend_20261231_1800_binance_whale_withdrawals_40_48m_five_tokens',
    '2026-12-31T18:06:00.000Z',
    '2026-12-31T18:06:00.000Z',
    '2026-12-31T18:06:00.000Z'
  ),
  (
    'tt_20261231_1800_kazakhstan_state_crypto_reserve_bitcoin_miners_partners',
    '2026-12-31:DE:kazakhstan-state-crypto-reserve-bitcoin-miners-partners',
    'DE',
    'kazakhstan-state-crypto-reserve-bitcoin-miners-partners',
    'kasachstan',
    '比特币',
    '200+',
    200,
    94,
    '[{"title":"Krypto-Reserve: Kasachstan macht Miner zu Partnern – profitieren alle davon?","url":"https://www.btc-echo.de/news/kasachstan-fuellt-staatliche-krypto-reserve-mit-selbst-geschuerften-bitcoin-243181/","source":"BTC-ECHO","snippet":"哈萨克斯坦探索将本土加密矿工纳入国家合作伙伴体系，借自挖比特币充实主权级加密资产储备。"}]',
    'BTC-ECHO',
    'published',
    'trend_20261231_1800_kazakhstan_state_crypto_reserve_bitcoin_miners_partners',
    '2026-12-31T18:07:00.000Z',
    '2026-12-31T18:07:00.000Z',
    '2026-12-31T18:07:00.000Z'
  ),
  (
    'tt_20261231_1800_brazil_fixed_income_leads_2026_bitcoin_gold_decline',
    '2026-12-31:BR:brazil-fixed-income-leads-2026-bitcoin-gold-decline',
    'BR',
    'brazil-fixed-income-leads-2026-bitcoin-gold-decline',
    'renda fixa',
    '全球经济',
    '500+',
    500,
    94,
    '[{"title":"Com juro alto, renda fixa tem melhor desempenho em 2026; bitcoin e ouro têm maiores baixas","url":"https://www1.folha.uol.com.br/mercado/2026/12/com-juro-alto-renda-fixa-tem-melhor-desempenho-em-2026-bitcoin-e-ouro-tem-maiores-baixas.shtml","source":"Folha de S.Paulo","snippet":"高利率环境下 2026 年巴西公私固定收益资产领跑全年回报，比特币与黄金在年末统计中录得较大跌幅。"}]',
    'Folha de S.Paulo',
    'published',
    'trend_20261231_1800_brazil_fixed_income_leads_2026_bitcoin_gold_decline',
    '2026-12-31T18:08:00.000Z',
    '2026-12-31T18:08:00.000Z',
    '2026-12-31T18:08:00.000Z'
  ),
  (
    'tt_20261231_1800_conceptia_technologies_nse_sme_ipo_allotment_status',
    '2026-12-31:IN:conceptia-technologies-nse-sme-ipo-allotment-status',
    'IN',
    'conceptia-technologies-nse-sme-ipo-allotment-status',
    'conceptia technologies ipo allotment status',
    '资本市场',
    '500+',
    500,
    92,
    '[{"title":"Conceptia Technologies IPO Allotment Status: Check Online on Integrated, NSE SME for Live Updates","url":"https://www.kotakneo.com/news/ipos/conceptia-technologies-ipo-allotment-status-check-online/","source":"Kotak Neo","snippet":"印度工程设计与技术服务公司 Conceptia Technologies 登陆 NSE SME 板块并开启 IPO 中签配售在线查询。"}]',
    'Kotak Neo',
    'published',
    'trend_20261231_1800_conceptia_technologies_nse_sme_ipo_allotment_status',
    '2026-12-31T18:09:00.000Z',
    '2026-12-31T18:09:00.000Z',
    '2026-12-31T18:09:00.000Z'
  ),
  (
    'tt_20261231_1800_faa_boeing_757_wing_cracks_structural_inspection_order',
    '2026-12-31:IE:faa-boeing-757-wing-cracks-structural-inspection-order',
    'IE',
    'faa-boeing-757-wing-cracks-structural-inspection-order',
    'boeing',
    '航空出行',
    '200+',
    200,
    95,
    '[{"title":"Boeing 757 faces another structural inspection order after new wing cracks found","url":"https://www.airdatanews.com/boeing-757-faces-another-structural-inspection-order-after-new-wing-cracks-found/","source":"Air Data News","snippet":"因发现新的机翼结构裂纹，FAA 对 40 架美国注册的波音 757 客机下达额外强制结构检查指令。"}]',
    'Air Data News',
    'published',
    'trend_20261231_1800_faa_boeing_757_wing_cracks_structural_inspection_order',
    '2026-12-31T18:10:00.000Z',
    '2026-12-31T18:10:00.000Z',
    '2026-12-31T18:10:00.000Z'
  ),
  (
    'tt_20261231_1800_epic_games_store_final_free_game_2026_payday_3',
    '2026-12-31:VN:epic-games-store-final-free-game-2026-payday-3',
    'VN',
    'epic-games-store-final-free-game-2026-payday-3',
    'epic game',
    '游戏开发',
    '500+',
    500,
    94,
    '[{"title":"Epic Games Store’s Final Free Game of 2026 Is Now Live, And It’s a Big One","url":"https://comicbook.com/gaming/news/epic-games-store-free-game-december-31-2026-payday-3/","source":"ComicBook.com","snippet":"Epic Games 商店上线 2026 年压轴神秘免费游戏《收获日 3》（Payday 3），继续拉动跨年活跃度。"}]',
    'ComicBook.com',
    'published',
    'trend_20261231_1800_epic_games_store_final_free_game_2026_payday_3',
    '2026-12-31T18:11:00.000Z',
    '2026-12-31T18:11:00.000Z',
    '2026-12-31T18:11:00.000Z'
  ),
  (
    'tt_20261231_1800_fallout_4_secret_ending_discovered_after_10_years',
    '2026-12-31:VN:fallout-4-secret-ending-discovered-after-10-years',
    'VN',
    'fallout-4-secret-ending-discovered-after-10-years',
    'fo4',
    '游戏开发',
    '200+',
    200,
    93,
    '[{"title":"Fallout 4 secret ending discovered over 10 years since launch","url":"https://www.gamingbible.com/news/fallout-4-secret-ending-discovered-882506-20261229","source":"GAMINGbible","snippet":"发售十余年后玩家在《辐射 4》中发掘出鲜为人知的隐藏结局彩蛋，展现大型开放世界 RPG 的长尾生命力。"}]',
    'GAMINGbible',
    'published',
    'trend_20261231_1800_fallout_4_secret_ending_discovered_after_10_years',
    '2026-12-31T18:12:00.000Z',
    '2026-12-31T18:12:00.000Z',
    '2026-12-31T18:12:00.000Z'
  ),
  (
    'tt_20261231_1800_justwatch_2026_rewind_project_hail_mary_the_pitt',
    '2026-12-31:IN:justwatch-2026-rewind-project-hail-mary-the-pitt',
    'IN',
    'justwatch-2026-rewind-project-hail-mary-the-pitt',
    'project hail mary',
    '流媒体',
    '500+',
    500,
    93,
    '[{"title":"''Project Hail Mary'' and ''The Pitt'' Top America''s Streaming Year, JustWatch 2026 Rewind Reveals","url":"https://roastbrief.us/project-hail-mary-and-the-pitt-top-americas-streaming-year-justwatch-2026-rewind-reveals/","source":"Roastbrief US","snippet":"JustWatch 发布 2026 年度美国流媒体回望榜单，《挽救计划》与《匹兹堡医护前线》分列电影与剧集榜首。"}]',
    'Roastbrief US',
    'published',
    'trend_20261231_1800_justwatch_2026_rewind_project_hail_mary_the_pitt',
    '2026-12-31T18:13:00.000Z',
    '2026-12-31T18:13:00.000Z',
    '2026-12-31T18:13:00.000Z'
  ),
  (
    'tt_20261231_1800_bgr_pluto_tv_fast_streaming_alternative_netflix_disney',
    '2026-12-31:TH:bgr-pluto-tv-fast-streaming-alternative-netflix-disney',
    'TH',
    'bgr-pluto-tv-fast-streaming-alternative-netflix-disney',
    'tv online',
    '流媒体',
    '500+',
    500,
    93,
    '[{"title":"Skip Disney+ And Netflix, Try This Streaming Alternative To Save Money","url":"https://www.bgr.com/2355957/skip-netflix-disney-plus-try-alternative-app-pluto-tv/","source":"BGR","snippet":"在付费流媒体连续提价背景下，免费广告支持型流媒体电视 Pluto TV 正成为家庭削减订阅开支的替代方案。"}]',
    'BGR',
    'published',
    'trend_20261231_1800_bgr_pluto_tv_fast_streaming_alternative_netflix_disney',
    '2026-12-31T18:14:00.000Z',
    '2026-12-31T18:14:00.000Z',
    '2026-12-31T18:14:00.000Z'
  ),
  (
    'tt_20261231_1800_hong_kong_largest_ever_5000_drone_show_nye',
    '2026-12-31:AR:hong-kong-largest-ever-5000-drone-show-nye',
    'AR',
    'hong-kong-largest-ever-5000-drone-show-nye',
    'hong kong',
    '无人机',
    '200+',
    200,
    96,
    '[{"title":"Hong Kong lights up skies with its largest-ever drone show","url":"https://www.aljazeera.com/video/newsfeed/2026/12/31/hong-kong-lights-up-skies-with-its-largest-ever-drone-show","source":"Al Jazeera","snippet":"香港维多利亚港上演史上最大规模 5000 架无人机跨年光影表演，展示高密度集群飞控调度能力。"}]',
    'Al Jazeera',
    'published',
    'trend_20261231_1800_hong_kong_largest_ever_5000_drone_show_nye',
    '2026-12-31T18:15:00.000Z',
    '2026-12-31T18:15:00.000Z',
    '2026-12-31T18:15:00.000Z'
  ),
  (
    'tt_20261231_1800_iss_astronauts_ring_in_new_year_16_times_24_hours',
    '2026-12-31:PH:iss-astronauts-ring-in-new-year-16-times-24-hours',
    'PH',
    'iss-astronauts-ring-in-new-year-16-times-24-hours',
    'new year time',
    '商业航天',
    '500+',
    500,
    94,
    '[{"title":"How can astronauts ring in New Year 16 times in 24 hours in space?","url":"https://inshorts.com/en/news/how-can-astronauts-ring-in-new-year-16-times-in-24-hours-in-space--1798639247665","source":"Inshorts","snippet":"国际空间站以约 2.8 万公里/小时绕地运行，驻站宇航员在 24 小时内可经历 16 次日出日落与新年零点。"}]',
    'Inshorts',
    'published',
    'trend_20261231_1800_iss_astronauts_ring_in_new_year_16_times_24_hours',
    '2026-12-31T18:16:00.000Z',
    '2026-12-31T18:16:00.000Z',
    '2026-12-31T18:16:00.000Z'
  ),
  (
    'tt_20261231_1800_kitt_peak_national_observatory_nightly_stargazing_program',
    '2026-12-31:HK:kitt-peak-national-observatory-nightly-stargazing-program',
    'HK',
    'kitt-peak-national-observatory-nightly-stargazing-program',
    'observatory',
    '硬科技',
    '200+',
    200,
    92,
    '[{"title":"Kitt Peak National Observatory offers a nightly stargazing program for visitors","url":"https://www.kgun9.com/entertainment/things-to-do/kitt-peak-national-observatory-offers-a-nightly-stargazing-program-for-visitors","source":"KGUN 9","snippet":"美国亚利桑那州基特峰国家天文台推出面向公众的夜间观星体验项目，开放科研级光学望远镜资源。"}]',
    'KGUN 9',
    'published',
    'trend_20261231_1800_kitt_peak_national_observatory_nightly_stargazing_program',
    '2026-12-31T18:17:00.000Z',
    '2026-12-31T18:17:00.000Z',
    '2026-12-31T18:17:00.000Z'
  ),
  (
    'tt_20261231_1800_hong_kong_observatory_nye_cold_front_rain_gale_warning',
    '2026-12-31:HK:hong-kong-observatory-nye-cold-front-rain-gale-warning',
    'HK',
    'hong-kong-observatory-nye-cold-front-rain-gale-warning',
    '天文台',
    '极端天气',
    '1000+',
    1000,
    95,
    '[{"title":"除夕倒數注意！今晚冷鋒殺到急降溫兼有雨 轉吹強北風體感更凍","url":"https://hk.news.yahoo.com/%E9%99%A4%E5%A4%95%E5%80%92%E6%95%B8%E6%B3%A8%E6%84%8F%EF%BC%81%E4%BB%8A%E6%99%9A%E5%86%B7%E9%8B%92%E6%AE%BA%E5%88%B0%E6%80%A5%E9%99%8D%E6%BA%AB%E5%85%BC%E6%9C%89%E9%9B%A8-%E8%BD%89%E5%90%B9%E5%BC%B7%E5%8C%97%E9%A2%A8%E9%AB%94%E6%84%9F%E6%9B%B4%E5%87%8D-041610007.html","source":"Yahoo","snippet":"香港天文台除夕发布冷锋特别天气提示，预警当晚气温急降并伴随降雨与强北风，提醒市民注意防风保暖。"}]',
    'Yahoo',
    'published',
    'trend_20261231_1800_hong_kong_observatory_nye_cold_front_rain_gale_warning',
    '2026-12-31T18:18:00.000Z',
    '2026-12-31T18:18:00.000Z',
    '2026-12-31T18:18:00.000Z'
  ),
  (
    'tt_20261231_1800_australia_economists_tip_house_price_falls_2027_afr',
    '2026-12-31:AU:australia-economists-tip-house-price-falls-2027-afr',
    'AU',
    'australia-economists-tip-house-price-falls-2027-afr',
    'm',
    '全球经济',
    '200+',
    200,
    93,
    '[{"title":"Economists tip house price falls in 2027. How far will they go?","url":"https://www.afr.com/property/residential/economists-tip-house-price-falls-in-2027-how-far-will-they-go-20261228-p61kfn","source":"AFR","snippet":"澳大利亚《金融评论报》调查显示多位经济学家预计澳洲楼市回调将持续至 2027 年下半年才有望企稳。"}]',
    'AFR',
    'published',
    'trend_20261231_1800_australia_economists_tip_house_price_falls_2027_afr',
    '2026-12-31T18:19:00.000Z',
    '2026-12-31T18:19:00.000Z',
    '2026-12-31T18:19:00.000Z'
  ),
  (
    'tt_20261231_1800_gyeonggi_province_heavy_snow_cold_wave_emergency_level_1',
    '2026-12-31:KR:gyeonggi-province-heavy-snow-cold-wave-emergency-level-1',
    'KR',
    'gyeonggi-province-heavy-snow-cold-wave-emergency-level-1',
    '새해 첫날',
    '极端天气',
    '500+',
    500,
    95,
    '[{"title":"경기도, 연말연시 강설·강추위에 ''비상 1단계'' 가동","url":"https://www.yna.co.kr/view/AKR20261231096700061","source":"연합뉴스","snippet":"面对年末强降雪与严寒预警，韩国京畿道宣布启动灾难安全对策本部“应急 1 阶段”统筹除雪与供暖保障。"}]',
    '연합뉴스',
    'published',
    'trend_20261231_1800_gyeonggi_province_heavy_snow_cold_wave_emergency_level_1',
    '2026-12-31T18:20:00.000Z',
    '2026-12-31T18:20:00.000Z',
    '2026-12-31T18:20:00.000Z'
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
