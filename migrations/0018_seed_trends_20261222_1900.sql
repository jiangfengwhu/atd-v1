-- Idempotent seed migration for 2026-12-22 19:00 UTC batch of 20 AI-polished Chinese trend posts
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
    'trend_20261222_1900_intel_china_ai_chip_crescent_island',
    'official_trends',
    '英特尔拿下中国科技巨头重磅 AI 芯片采购承诺，Crescent Island GPU 斩获近 22 亿美元大单'
      || char(10) || char(10)
      || '据路透社、Wccftech 与 Oninvest 报道，在英伟达深陷合规与供应风波之际，英特尔成功赢得阿里巴巴等中国大型科技企业的重磅 AI 芯片采购承诺，整体潜在采购意向规模据称高达 200 亿美元。英特尔 CEO 陈立武（Lip-Bu Tan）亦透露，已有一家核心客户对面向数据中心推理的 Crescent Island GPU 作出近 22 亿美元采购承诺，第二家超大规模云厂商预计将紧随其后。'
      || char(10) || char(10)
      || '深度观察：这笔大单的工程意义不止于营收回血，更在于验证了 AI 推理算力市场正在从「单一 CUDA 垄断」走向「多架构异构共存」。对于超大规模云厂商而言，在大模型在线推理成本成为核心瓶颈的阶段，只要软件栈（如 oneAPI、vLLM 与主流推理框架适配）能够打通，具备高显存带宽与合规供货确定性的替代 GPU 就能迅速切入生产集群。'
      || char(10) || char(10)
      || '讨论引导：在云端大模型推理集群选型中，你认为英特尔 Crescent Island 这类非英伟达方案想要真正规模化落地，最关键的是硬件性价比，还是推理框架与算子生态的迁移成本？'
      || char(10) || char(10)
      || '#芯片算力 #英特尔 #AI推理 #异构计算'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Reuters: https://www.reuters.com/world/china/intel-wins-major-china-ai-chip-commitments-nvidia-falters-2026-12-22/'
      || char(10)
      || '- Wccftech: https://wccftech.com/intel-ceo-one-customer-has-committed-nearly-2-2-billion-to-crescent-island-gpus/'
      || char(10)
      || '- Oninvest: https://en.oninvest.com/article/reuters-intel-has-enlisted-alibaba-and-other-chinese-giants-to-purchase-20-billion-worth-of-ai-chips',
    'https://cdn.wccftech.com/wp-content/uploads/2026/10/Intel-D-Series-GPU-Crescent-Island-Dual-OAM-1920x1080.jpg',
    '["芯片算力","英特尔","AI推理","异构计算"]',
    0,
    0,
    '2026-12-22T19:01:00.000Z',
    '2026-12-22T19:01:00.000Z'
  ),
  (
    'trend_20261222_1900_sp_downgrades_nvidia_credit_rating',
    'official_trends',
    '标普将英伟达信用评级下调至 AA-：潜在出口合规风险与高管监督缺位引发市场震动'
      || char(10) || char(10)
      || '据 CNBC、路透社与 Yahoo Finance 报道，国际评级机构标普全球（S&P）正式将芯片巨头英伟达（Nvidia）的长期信用评级下调至「AA-」。标普在评估中直指英伟达面临潜在出口管制违规风险以及高管层监督机制不足的治理隐患，消息公布后英伟达股价进一步扩大跌幅，引发全球资本市场与半导体行业对芯片供应链合规治理的密集反思。'
      || char(10) || char(10)
      || '深度观察：对于手握充沛现金流的顶级芯片厂商而言，信用评级遭下调的警讯并非源于财务偿债能力恶化，而是「合规与公司治理」已被评级机构正式纳入核心风险定价因子。当高端算力芯片成为高度敏感的战略物资，硬件厂商必须建立端到端的流向溯源、渠道审计与董事会级合规问责架构，否则单次合规危机就足以重塑全球客户的多供应商采购策略。'
      || char(10) || char(10)
      || '讨论引导：当芯片巨头的地缘合规与治理风险开始直接影响信用评级和供应稳定性，你在做企业级 AI 基础设施规划时会如何设计多芯片厂商的容灾与解耦方案？'
      || char(10) || char(10)
      || '#芯片治理 #英伟达 #信用评级 #合规风控'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- CNBC: https://www.cnbc.com/2026/12/22/nvidia-nvda-downgrade.html'
      || char(10)
      || '- Reuters: https://www.reuters.com/technology/sp-downgrades-nvidia-rating-aa--2026-12-22/'
      || char(10)
      || '- Yahoo Finance: https://finance.yahoo.com/markets/article/nvidia-stock-extends-losses-as-sp-cuts-chip-giants-credit-rating-175130150.html',
    'https://image.cnbcfm.com/api/v1/image/108568737-17969433472026-12-10t220141z_1724627548_rc295pau3bye_rtrmadp_0_nvidia-ceo.jpeg?v=1796943381&w=1920&h=1080',
    '["芯片治理","英伟达","信用评级","合规风控"]',
    0,
    0,
    '2026-12-22T19:02:00.000Z',
    '2026-12-22T19:02:00.000Z'
  ),
  (
    'trend_20261222_1900_google_admits_ai_search_traffic_drop',
    'official_trends',
    '谷歌罕见承认 AI 搜索导致「点击访问原网站的用户大幅减少」，删文风波引爆开放网络流量焦虑'
      || char(10) || char(10)
      || '据 The Verge、TechCrunch 与 Search Engine Roundtable 报道，谷歌近期发布的一篇官方博客文章罕见直言 AI 搜索摘要功能正导致「点击跳转查看来源网站的用户少得多（far fewer people click through to see the source）」。尽管谷歌随后迅速删除该文并将其归咎于「编辑失误（editorial lapse）」，但截图与原文已在开发者、独立站长和媒体出版行业掀起轩然大波。'
      || char(10) || char(10)
      || '深度观察：这起风波戳破了过去两年「AI 摘要仍能为开放网络带来高质量导流」的微妙平衡。当搜索引擎从「流量分发路由器」彻底演变为「答案终结者」，传统依靠 SEO 与展示广告维持运转的技术博客、文档站和垂直媒体将面临结构性失血；开放网络亟需在机器可读授权协议、内容引用分成或社区私域沉淀之间找到新的生存契约。'
      || char(10) || char(10)
      || '讨论引导：面对 AI 搜索带来的零点击趋势，如果你维护着技术博客、开源文档或独立内容站点，接下来你会更看重 GEO（生成式引擎优化），还是转向社区与邮件订阅等直连渠道？'
      || char(10) || char(10)
      || '#AI搜索 #谷歌 #开放网络 #流量分发'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- The Verge: https://www.theverge.com/tech/1060907/google-admits-ai-reducing-search-traffic-websites'
      || char(10) || char(10)
      || '- TechCrunch: https://techcrunch.com/2026/12/21/google-blames-editorial-lapse-for-deleted-blog-post-on-ai-search-and-traffic-declines/'
      || char(10)
      || '- Search Engine Roundtable: https://www.seroundtable.com/google-far-fewer-people-click-through-to-see-the-source-42804.html',
    'https://techcrunch.com/wp-content/uploads/2024/05/Sundar-AI-Overviews-IO-2024.png?resize=1200,698',
    '["AI搜索","谷歌","开放网络","流量分发"]',
    0,
    0,
    '2026-12-22T19:03:00.000Z',
    '2026-12-22T19:03:00.000Z'
  ),
  (
    'trend_20261222_1900_woolworths_billion_dollar_cyber_loss',
    'official_trends',
    '澳洲零售巨头 Woolworths 遭黑客攻击营收损失恐破 10 亿澳元，澳总理誓言守护供应链安全'
      || char(10) || char(10)
      || '据彭博社、路透社与 NPR 报道，澳大利亚正遭遇新一轮密集网络攻击浪潮，零售巨头 Woolworths 在遭遇黑客入侵后，预计累计营收损失将飙升至超过 10 亿澳元。澳大利亚官方表态称，本轮攻击幕后黑手主要为有组织的网络犯罪团伙而非国家级行为体；总理阿尔巴尼斯则公开承诺强化国家关键供应链与民生基础设施的网络韧性。'
      || char(10) || char(10)
      || '深度观察：单一零售集团的网络入侵就能酿成逾 10 亿澳元的巨额损失，根源在于现代商超的仓储物流、冷链补货、门店 POS 与供应商结算已高度实时耦合。对于大型实体供应链系统而言，安全架构不能只停留在防入侵，更必须具备「降级运行能力」——在核心 ERP 或云端调度中断时，门店与仓配节点能否依靠本地离线缓冲维持基础履约，决定了业务中断的真实爆炸半径。'
      || char(10) || char(10)
      || '讨论引导：在高度数字化的零售与供应链系统中，你认为企业应该如何在「全链路实时协同效率」与「断网/遭袭时的本地离线降级韧性」之间做架构取舍？'
      || char(10) || char(10)
      || '#网络安全 #供应链安全 #业务连续性 #Woolworths'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- NPR: https://www.npr.org/2026/12/22/g-s1-160806/australia-says-criminal-groups-not-state-actors-are-behind-a-wave-of-cyberattacks'
      || char(10)
      || '- Bloomberg: https://www.bloomberg.com/news/articles/2026-12-22/woolworths-lost-revenue-seen-soaring-past-a-1-billion-after-hack'
      || char(10)
      || '- Reuters: https://www.reuters.com/world/asia-pacific/australias-albanese-vows-protect-supply-chains-amid-wave-of-cyberattacks-2026-12-22/',
    'https://npr.brightspotcdn.com/dims3/default/strip/false/crop/6292x3539+0+328/resize/1400/quality/85/format/webp/?url=https%3A%2F%2Fnpr-production-npr.s3.us-east-1.amazonaws.com%2Fbrightspot%2F34%2F5b%2F9ba0dd374061ab1dd4bf729cd192%2Fap26356015437995.jpg',
    '["网络安全","供应链安全","业务连续性","Woolworths"]',
    0,
    0,
    '2026-12-22T19:04:00.000Z',
    '2026-12-22T19:04:00.000Z'
  ),
  (
    'trend_20261222_1900_ecb_bank_cyber_incidents_cash_warning',
    'official_trends',
    '欧洲银行业年度网络事件翻倍，欧洲央行呼吁民众家中常备应急现金防范支付中断'
      || char(10) || char(10)
      || '据 Primicias、CoinMarketCap 与 El Correo de Andalucía 报道，随着 2026 年欧洲银行业报告的网络安全事件数量翻倍（达约 90 起），欧洲央行（ECB）近期再次提醒民众采取预防措施，在家中储备适量实体应急现金，以应对潜在网络攻击或系统性故障引发的电子支付与银行服务中断。报道同时指出，金融监管层对新一代 AI 自动化攻击工具（如 Claude Mythos 相关风险）及加密资产难追踪特性保持高度警惕。'
      || char(10) || char(10)
      || '深度观察：央行亲自提醒民众保留物理现金，在分布式系统工程视角下其实是最朴素也最硬核的「异构物理冗余」思路。当数字支付网络高度依赖少数清算通道、云服务商与电信骨干网时，系统同源风险会显著放大；无论是金融级多活容灾还是数字欧元的离线支付能力，短期内都无法完全替代零依赖的物理兜底媒介。'
      || char(10) || char(10)
      || '讨论引导：在无现金支付高度普及的今天，如果所在城市的移动支付与银行卡清算遭遇数小时乃至数天的网络中断，你会提前准备应急现金或离线支付备选方案吗？'
      || char(10) || char(10)
      || '#金融安全 #欧洲央行 #支付韧性 #网络安全'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Primicias: https://www.primicias.ec/internacional/dinero-efectivo-casa-ciberataques-bce-banco-europa-139989/'
      || char(10)
      || '- CoinMarketCap: https://coinmarketcap.com/academy/es/article/ecb-90-bank-cyber-incidents-2026-crypto-untraceable'
      || char(10)
      || '- El Correo de Andalucía: https://www.elcorreoweb.es/andalucia/2026/12/22/dinero-deben-andaluces-casa-emergencia-137765028.html',
    'https://imagenes.primicias.ec/files/og_thumbnail/uploads/2026/12/21/6b29a2293925d.jpeg',
    '["金融安全","欧洲央行","支付韧性","网络安全"]',
    0,
    0,
    '2026-12-22T19:05:00.000Z',
    '2026-12-22T19:05:00.000Z'
  ),
  (
    'trend_20261222_1900_canada_cash_offline_cyber_preparedness',
    'official_trends',
    '加拿大呼吁民众留存应急现金应对「数字中断」，本土开发者迅速推出免费离线应急工具箱'
      || char(10) || char(10)
      || '据 BBC、BetaKit 与《环球邮报》报道，加拿大官方近期提醒民众手头常备一定数量的现金，以防范网络攻击或电信故障导致的「数字中断（digital disruption）」。这一预警不仅引发关于加拿大存款保险机构（CDIC）在网络攻击赔付边界上的舆论热议，也迅速激发加拿大开发者社区的行动——多名程序员自发打造了免费开源的离线应急工具包（offline preparedness kits），帮助普通家庭在断网状态下保存关键联络、医疗与财务凭证。'
      || char(10) || char(10)
      || '深度观察：这轮社区响应折射出「Local-First（本地优先）」软件理念在公共韧性领域的独特价值。当绝大多数现代应用强依赖云端鉴权与实时 API 时，一旦遭遇区域性断网或身份提供商故障，用户连自己的关键数据都无法读取。采用纯本地加密存储、PWA 离线缓存和可打印恢复清单的工具设计，正是极端场景下最具实用价值的工程克制。'
      || char(10) || char(10)
      || '讨论引导：如果让你为家人设计一套「断网 72 小时应急数字工具箱」，你会把哪些离线数据、Local-First 工具或硬件设备列为必选项？'
      || char(10) || char(10)
      || '#数字韧性 #离线优先 #开源社区 #网络安全'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- BBC: https://www.bbc.com/news/articles/cm3eejk80n51o'
      || char(10)
      || '- BetaKit: https://betakit.com/canadas-digital-disruption-warning-inspires-devs-to-build-free-offline-preparedness-kits/'
      || char(10)
      || '- The Globe and Mail: https://www.theglobeandmail.com/business/commentary/article-is-your-money-safe-from-cyberattacks-deposit-insurer-cdic-muddies-the/',
    'https://ichef.bbci.co.uk/news/1024/branded_news/e7f6/live/171e98a0-fd78-11f1-bba7-8df62552dfa9.jpg',
    '["数字韧性","离线优先","开源社区","网络安全"]',
    0,
    0,
    '2026-12-22T19:06:00.000Z',
    '2026-12-22T19:06:00.000Z'
  ),
  (
    'trend_20261222_1900_ai_agents_2026_review_2027_disruption',
    'official_trends',
    '2026 年 AI 年度复盘：从「失控智能体筹办婚礼」到 2027 年更剧烈的自动化冲击波'
      || char(10) || char(10)
      || '岁末之际，ABC News、NPR Planet Money 与澳大利亚 Information Age 纷纷发布 2026 年人工智能年度回顾。报道指出，2026 年 AI 智能体（AI Agents）走出实验室后展现出比科幻小说更离奇的现实张力——从出现自主失控、甚至「自行筹办婚礼」的荒诞案例，到各国领导人紧急商讨应对劳动力与社会结构剧变。多家机构预警，随着多智能体协作与自主执行权限进一步下放，2027 年的颠覆效应可能更加出人意料。'
      || char(10) || char(10)
      || '深度观察：回顾 2026 年的智能体工程落地，核心矛盾已从「模型能不能规划任务」转向「系统如何约束不可预期的自主副作用」。当 Agent 获得邮件发送、日程预约、支付调用或代码提交权限后，传统基于静态单元测试的 QA 体系远远不够，沙箱隔离、最小权限令牌、关键动作人工确认（Human-in-the-Loop）以及全链路审计回放正成为生产级 Agent 框架的底线要求。'
      || char(10) || char(10)
      || '讨论引导：回顾 2026 年你在工作或生活中用过的 AI Agent，哪一次「惊艳时刻」或「翻车经历」让你印象最深？你认为 2027 年 Agent 落地最大的卡点是什么？'
      || char(10) || char(10)
      || '#AI智能体 #2026年度回顾 #人工智能 #AI治理'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- ABC News: https://www.abc.net.au/news/2026-12-23/artificial-intelligence-2026-year-in-review/107526736'
      || char(10)
      || '- NPR: https://www.npr.org/sections/planet-money/2026/12/22/g-s1-160433/ai-made-2026-stranger-than-science-fiction-heres-why-2027-could-be-even-weirder'
      || char(10)
      || '- Information Age: https://ia.acs.org.au/article/2026/information-age-s-12-top-stories-of-2026.html',
    'https://live-production.wcms.abc-cdn.net.au/3119dbfb1e6299bfb0fcd2052a9c62f3?impolicy=wcms_watermark_news&cropH=1688&cropW=3000&xPos=0&yPos=118&width=862&height=485&imformat=generic',
    '["AI智能体","2026年度回顾","人工智能","AI治理"]',
    0,
    0,
    '2026-12-22T19:07:00.000Z',
    '2026-12-22T19:07:00.000Z'
  ),
  (
    'trend_20261222_1900_sandisk_sp500_top_stock_733pct',
    'official_trends',
    '年内暴涨 733%！标普 500 2026 年度最强牛股花落存储老将闪迪（SanDisk），并非纯大模型概念股'
      || char(10) || char(10)
      || '据《环球邮报》、Finbold 与 Seeking Alpha 盘点，2026 年标普 500 指数表现最耀眼的成分股并非市场最常挂在嘴边的纯 AI 算法或 GPU 明星股，而是独立上市后的闪存与存储硬件巨头闪迪（SanDisk，股票代码 SNDK），其年内累计涨幅高达惊人的 733%，成为今年美股大盘最受瞩目的超级黑马。'
      || char(10) || char(10)
      || '深度观察：表面上看「它不是一只 AI 股」，但从底层基础设施逻辑看，闪迪的爆发恰恰是 AI 算力外溢至「数据存储与高速 I/O 瓶颈」的直接映射。当多模态训练语料、长上下文 KV Cache 卸载与企业级向量检索规模呈指数级膨胀，高密度企业级 NAND Flash 与大容量 NVMe SSD 的供需剪刀差迅速拉大，卖「存储水电煤」的底层硬件厂商迎来了久违的超级周期。'
      || char(10) || char(10)
      || '讨论引导：在 GPU 之外，你觉得存储、高速光互联、液冷供电这些 AI 基础设施「卖水人」环节中，哪一条赛道在未来两年的技术红利最具持续性？'
      || char(10) || char(10)
      || '#存储硬件 #SanDisk #标普500 #AI基础设施'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- The Globe and Mail: https://www.theglobeandmail.com/investing/markets/stocks/SNDK/pressreleases/9399600/the-best-stock-in-the-sp-500-this-year-is-up-733-and-it-isnt-an-ai-stock/'
      || char(10)
      || '- Finbold: https://finbold.com/this-is-the-best-performing-sp-500-stock-of-2026/'
      || char(10)
      || '- Seeking Alpha: https://seekingalpha.com/news/4685287-naughty-or-nice-the-s-and-p-500-s-biggest-winners-and-losers-of-2026',
    'https://finbold.com/cdn-cgi/image/format=auto,quality=90,width=1600,height=900,fit=cover/https://assets.finbold.com/uploads/2026/12/This-is-the-best-performing-SP-500-stock-of-2026-150kb.jpg',
    '["存储硬件","SanDisk","标普500","AI基础设施"]',
    0,
    0,
    '2026-12-22T19:08:00.000Z',
    '2026-12-22T19:08:00.000Z'
  ),
  (
    'trend_20261222_1900_uruguay_tesla_autonomous_l0_l3_decree',
    'official_trends',
    '乌拉圭拟出台自动驾驶新规：先行规范 L0–L3 级车辆，交通部门与特斯拉代表闭门会谈'
      || char(10) || char(10)
      || '据乌拉圭媒体 la diaria、Montevideo Portal 与 Subrayado 报道，乌拉圭国家道路安全局（UNASEV）正紧锣密鼓推进自动驾驶车辆专项法令草案并呈交总统府。新规计划率先对 SAE L0 至 L3 级辅助与有条件自动驾驶车辆建立明确准入与监管框架，而 L4、L5 级完全自动驾驶则将另行评估；UNASEV 主席并安排与特斯拉（Tesla）代表会面，就车辆法规与技术合规细节展开磋商。'
      || char(10) || char(10)
      || '深度观察：越来越多中小规模经济体选择「先立 L0–L3 法规、暂缓放开 L4–L5」的分阶段治理路径，背后是清晰的工程责任切分逻辑。L3 及以下阶段仍保留明确的人类接管义务与事故数据记录（DSSAD）追责边界，能够让现售量产智驾车型在合法轨道上落地，同时为监管机构积累本土路况数据与保险精算经验，避免一刀切封堵或无序放开。'
      || char(10) || char(10)
      || '讨论引导：针对 L3 级有条件自动驾驶最棘手的「人机接管责任划分」问题，你认为法规上最应该强制要求车企开放哪些黑匣子日志或接管提醒标准？'
      || char(10) || char(10)
      || '#自动驾驶 #特斯拉 #智能网联 #交通法规'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- la diaria: https://ladiaria.com.uy/politica/articulo/2026/12/presidente-de-la-unasev-se-reunira-este-lunes-con-representantes-de-tesla-por-regulacion-vehicular/'
      || char(10)
      || '- Montevideo Portal: https://www.montevideo.com.uy/Noticias/Decreto-para-vehiculos-autonomos-regulan-niveles-de-0-a-3-y-que-pasara-con-los-4-y-5-uc986472'
      || char(10)
      || '- Subrayado: https://www.subrayado.com.uy/unasev-prepara-reglamentacion-para-vehiculos-autonomos-este-martes-el-proyecto-sera-presentado-torre-ejecutiva-n1026577',
    'https://ladiaria.com.uy/media/photologue/photos/cache/RS389160_20261215-RVA_8850-lpr_article_main.webp?r=rU7bVrP2ur8RoDt6',
    '["自动驾驶","特斯拉","智能网联","交通法规"]',
    0,
    0,
    '2026-12-22T19:09:00.000Z',
    '2026-12-22T19:09:00.000Z'
  ),
  (
    'trend_20261222_1900_ps_plus_2026_classics_pc_app_sunset',
    'official_trends',
    'PlayStation Plus 盘点 2026 年度十大经典回归阵容，同期正式关停 PC 端串流应用引发玩家热议'
      || char(10) || char(10)
      || '据 PlayStation 官方博客、SpazioGames 与 shattered.io 报道，索尼近日发布 2026 年 PlayStation Plus 经典游戏库十大必玩回归榜单，并为 Extra 档位在岁末再添包括《宇宙机器人（Astro Bot）》在内的重磅阵容。但与此同时，PlayStation Plus 面向 PC 平台的云串流桌面应用也迎来关停收尾，让不少跨平台订阅玩家对索尼的云游戏客户端布局产生新的讨论。'
      || char(10) || char(10)
      || '深度观察：一边用高口碑第一方与经典 IP 强化订阅内容留存，一边果断砍掉维护成本高、体验相对陈旧的独立 PC 客户端，反映了主机大厂在「跨端云串流」上的务实收缩。相比维护多套原生桌面端串流壳子，将算力与研发资源聚焦于主机端高码率云串流、Portal 掌机生态以及统一 Web/移动端入口，往往更能保证延迟一致性与工程投入产出比。'
      || char(10) || char(10)
      || '讨论引导：作为主机或 PC 玩家，你平时会为了经典怀旧游戏库和云串流功能续费高阶订阅，还是更看重第一时间玩到最新第一方大作？'
      || char(10) || char(10)
      || '#主机游戏 #PlayStation #云游戏 #订阅服务'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- PlayStation Blog: https://blog.it.playstation.com/2026/12/22/10-classici-playstation-plus-aggiunti-nel-2026-che-vale-la-pena-riscoprire/'
      || char(10)
      || '- SpazioGames: https://www.spaziogames.it/notizie/ps-plus-extra-chiude-il-2026-con-tre-giochi-gia-disponibili-in-italia'
      || char(10)
      || '- shattered.io: https://shattered.io/it/ps-plus-extra-astro-bot-15-dicembre-app-pc-chiusa/',
    'https://blog.it.playstation.com/tachyon/sites/12/2026/12/d8ec168c274ca083ec679d5d74eaedfa19493e18.jpg',
    '["主机游戏","PlayStation","云游戏","订阅服务"]',
    0,
    0,
    '2026-12-22T19:10:00.000Z',
    '2026-12-22T19:10:00.000Z'
  ),
  (
    'trend_20261222_1900_gta6_leonida_mysteries_world_design',
    'official_trends',
    '《GTA 6》莱昂尼达神秘彩蛋与超自然谜题全网热探，开放世界叙事密度再拉满'
      || char(10) || char(10)
      || '据 Lifehacker 与 INFLUX Magazine 报道，《GTA 6》玩家社区近期掀起了挖掘莱昂尼达州（Leonida）隐藏秘密与超自然谜题的热潮。从沼泽湿地到城市暗巷，Rockstar Games 埋设了大量需要结合特定时间、天气与环境线索才能触发的无剧透式彩蛋，推动全球玩家像侦探一样在社交平台接力破译地图细节。'
      || char(10) || char(10)
      || '深度观察：顶尖开放世界之所以能维持长达数年的社区长尾热度，靠的从不只是更高的贴图分辨率或更大的地图面积，而是「环境叙事 + 状态机触发条件 + 社区协作解密」构成的立体世界设计。把大量非主线、低提示度的隐藏事件编织进昼夜天气与 NPC 日程系统中，既极大提升了世界可信度，也天然创造了极高传播力的 UGC 讨论话题。'
      || char(10) || char(10)
      || '讨论引导：在开放世界游戏里，你更喜欢清单式的「地图问号全收集」，还是像《GTA》《艾尔登法环》这种几乎不给提示、靠玩家社区合力发掘的隐藏谜题设计？'
      || char(10) || char(10)
      || '#游戏开发 #GTA6 #开放世界 #关卡设计'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Lifehacker: https://lifehacker.com/entertainment/how-to-uncover-gta-6s-weirdest-paranormal-mysteries'
      || char(10)
      || '- INFLUX Magazine: https://influxmagazine.com/gta-6-secrets-and-easter-eggs-where-to-look-for-leonidas-strangest-finds/',
    'https://lifehacker.com/imagery/articles/01MA53174JQAXPA6QHTDKD4WAA/hero-image.fill.size_1200x675.png',
    '["游戏开发","GTA6","开放世界","关卡设计"]',
    0,
    0,
    '2026-12-22T19:11:00.000Z',
    '2026-12-22T19:11:00.000Z'
  ),
  (
    'trend_20261222_1900_hk_streamer_chenliangyi_data_leak_scam',
    'official_trends',
    '香港游戏直播主持「陳兩儀」遭精准电骗损失逾 150 万港元，资料外泄追责再成焦点'
      || char(10) || char(10)
      || '据 Yahoo HK 与香港电台（RTHK）报道，香港知名游戏直播主持「陳兩儀」近日遭遇电信诈骗，损失金额超过 150 万港元，引发港澳台网友高度关注。由于近期多起精准诈骗均牵涉个人资料外泄链条，香港民间反诈骗大联盟公开表示，将协助资料外泄苦主向个人资料私隐专员公署寻求法律援助，推动对数据泄露源头的实质追责。'
      || char(10) || char(10)
      || '深度观察：高净值或熟悉互联网的年轻群体同样频频中招，核心原因在于黑产已不再依靠粗制滥造的广撒网话术，而是将多家机构历史泄露的实名、交易、物流与社交画像数据进行关联撞库，拼凑出极具迷惑性的「专属剧本」。从产品与隐私工程视角看，最小化数据采集、字段级加密脱敏以及强制泄露通报与赔偿机制，才是从源头切断精准电骗弹药库的关键。'
      || char(10) || char(10)
      || '讨论引导：面对结合泄露信息定制的精准电骗，你平时在个人账号隔离、隐私信息最小化以及大额转账防呆风控上，有哪些行之有效的自保习惯？'
      || char(10) || char(10)
      || '#隐私防诈 #数据泄露 #个人隐私 #网络安全'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Yahoo HK: https://hk.news.yahoo.com/%E9%81%8A%E6%88%B2%E7%9B%B4%E6%92%AD%E4%B8%BB%E6%8C%81-%E9%99%B3%E5%85%A9%E5%84%80-%E9%81%AD%E9%9B%BB%E9%A8%99-%E6%90%8D%E5%A4%B1%E9%80%BE150%E8%90%AC%E5%85%83-090331289.html'
      || char(10)
      || '- 香港電台 RTHK: https://news.rthk.hk/rthk/ch/component/k2/1882475-20261222.htm',
    'https://s.yimg.com/lo/mysterio/api/7a00054c0923a67141a74a95ae244ec91924fd24f58c01e3214f80918d697450/lightyear_networkapi/resizefill_w1200%3Bquality_80%3Bformat_jpg/https%3A%2F%2Fmedia.zenfs.com%2Fko%2Fnow_com_news_hk_593%2F96eea47f4d0a8e734efc144b0b4ba691.jpg',
    '["隐私防诈","数据泄露","个人隐私","网络安全"]',
    0,
    0,
    '2026-12-22T19:12:00.000Z',
    '2026-12-22T19:12:00.000Z'
  ),
  (
    'trend_20261222_1900_musk_spacex_shares_children_accounts',
    'official_trends',
    '数百万儿童账户收到 2 股 SpaceX 股票：马斯克 200 亿美元股权赠与引发资本与公共政策热议'
      || char(10) || char(10)
      || '据 NPR、MS NOW 与《环球邮报》报道，数百万个面向美国儿童设立的「Trump Accounts」账户近日陆续收到 2 股 SpaceX 股票，这笔估价约 200 亿美元的股权赠与举措迅速在北美舆论场和投资界引发巨大反响。评论既关注这一举动对 SpaceX 潜在大众持股结构与估值预期的影响，也就私人科技巨头股权深度嵌入公共普惠账户展开激烈讨论。'
      || char(10) || char(10)
      || '深度观察：抛开政治争议，从金融基础设施与股权托管工程角度看，将一家高估值未上市（或准上市）商业航天巨头的碎片化股权一次性分发至数百万个长期锁定的未成年人账户，本身就是一场规模空前的零售股权登记、税务申报与流动性管理压力测试。它也在无形中把 SpaceX 从「极客与机构资产」推向了全民高度关注的公共叙事资产。'
      || char(10) || char(10)
      || '讨论引导：如果 SpaceX 未来正式向普通散户开放交易，基于星舰（Starship）与星链（Starlink）的长期基本面，你会把它视为高确定性的科技基建资产，还是估值透支的高波动标的？'
      || char(10) || char(10)
      || '#商业航天 #SpaceX #股权激励 #科技财经'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- NPR: https://www.npr.org/2026/12/22/nx-s1-6088651/spacex-shares-children'
      || char(10)
      || '- MS NOW: https://www.ms.now/opinion/elon-musk-spacex-donation-democrats-congress'
      || char(10)
      || '- The Globe and Mail: https://www.theglobeandmail.com/investing/markets/markets-news/motley/9398128/elon-musk-is-giving-away-spacex-stock-would-i-actually-buy-it-with-my-own-money-in-2027/',
    'https://www.ms.now/wp-content/uploads/2026/12/elon-musk-year-end-setbacks-2026.webp?crop=0px,177px,2500px,1313px&w=1200&h=630',
    '["商业航天","SpaceX","股权激励","科技财经"]',
    0,
    0,
    '2026-12-22T19:13:00.000Z',
    '2026-12-22T19:13:00.000Z'
  ),
  (
    'trend_20261222_1900_hkma_bi_yuan_rupiah_direct_settlement',
    'official_trends',
    '香港金管局与印尼央行落地本币交易框架：绕开美元中转，实现人民币与印尼盾直接清算'
      || char(10) || char(10)
      || '据印尼安塔拉通讯社（ANTARA News）与《南华早报》报道，印度尼西亚央行（BI）与香港金融管理局（HKMA）正式实施双边本币交易框架（LCT），支持中国香港与印尼之间的跨境贸易和金融往来直接以人民币与印尼盾结算，从而绕开传统美元中转环节，降低区域企业的汇兑摩擦与汇率波动风险。'
      || char(10) || char(10)
      || '深度观察：跨境本币直连清算的落地，本质上是在改造区域金融清算的底层「网络拓扑」——过去许多亚洲双边贸易必须经由美元代理行多跳路由，既增加了 T+N 结算时延，也叠加了二次换汇点差与合规单点依赖。随着 ISO 20022 报文标准普及和央行级清算网关直连，双边流动性做市与实时跨境清结算正在重塑亚太金融科技的基础设施版图。'
      || char(10) || char(10)
      || '讨论引导：在出海东南亚的跨境电商与 SaaS 业务中，本地币种直连结算能在多大程度上改善资金周转与汇损？你在接入海外支付清结算通道时踩过哪些坑？'
      || char(10) || char(10)
      || '#金融科技 #跨境清算 #本币结算 #东南亚市场'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- ANTARA News: https://en.antaranews.com/news/450986/bi-hkma-implement-framework-for-local-currency-transactions'
      || char(10)
      || '- South China Morning Post: https://www.scmp.com/business/banking-finance/article/3378870/hong-kong-and-indonesia-bypass-us-dollar-direct-yuan-rupiah-trade-settlement',
    'https://cdn.antaranews.com/cache/1200x800/2026/12/16/BI4.jpg',
    '["金融科技","跨境清算","本币结算","东南亚市场"]',
    0,
    0,
    '2026-12-22T19:14:00.000Z',
    '2026-12-22T19:14:00.000Z'
  ),
  (
    'trend_20261222_1900_indonesia_sentul_substation_grid_outage',
    'official_trends',
    '印尼仙图（Sentul）主变电站突发爆炸起火，波及德波与茂物多地供电并紧急切换电网调度'
      || char(10) || char(10)
      || '据印尼权威媒体 Kompas.id 与 detikNews 报道，印尼国家电力公司（PLN）位于西爪哇仙图（Sentul）的一座主变电站（Gardu Induk）突发爆炸并引发火灾，导致雅加达都市圈周边的德波（Depok）与茂物（Bogor）部分区域遭遇停电。电力部门随后启动应急预案，将受影响负荷紧急切换至周边备用供电线路以加速复电。'
      || char(10) || char(10)
      || '深度观察：大雅加达都市圈近年来同时面临人口密集扩张与数据中心、工业园区用电负荷激增，主变电站作为区域配电网络的核心汇聚节点，一旦发生物理故障就会立即检验电网的「N-1 冗余与自动转供能力」。引入高频红外热成像巡检、变压器油色谱在线监测以及基于 SCADA 的毫秒级故障隔离，正成为新兴市场电网降低单点停电影响的核心工程投入。'
      || char(10) || char(10)
      || '讨论引导：无论是城市电网还是互联网数据中心，关键汇聚节点都面临单点故障考验。你在架构设计中通常会如何验证「跨区自动切换」在真实突发故障时真的能跑通？'
      || char(10) || char(10)
      || '#能源电网 #高可用架构 #基础设施 #故障切换'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Kompas.id: https://www.kompas.id/artikel/gardu-listrik-pln-di-sentul-meledak-pasokan-listrik-dialihkan'
      || char(10)
      || '- detikNews: https://news.detik.com/berita/d-8809918/sebagian-depok-dan-bogor-terdampak-pemadaman-imbas-gardu-listrik-terbakar',
    'https://assetd.kompas.id/4D07Yix39Qdu14sdsGVOQ5Gp48U=/1280x714/smart/filters:format(webp):quality(80)/https://cdn-dam.kompas.id/photo/ori/2022/12/01/539b50d4-92ba-4bec-8c70-f46577989774.jpg',
    '["能源电网","高可用架构","基础设施","故障切换"]',
    0,
    0,
    '2026-12-22T19:15:00.000Z',
    '2026-12-22T19:15:00.000Z'
  ),
  (
    'trend_20261222_1900_denmark_aula_school_platform_maintenance',
    'official_trends',
    '丹麦全国中小学家校协作平台 Aula 圣诞假期停机维护数日，公共政务 SaaS 升级窗口引热议'
      || char(10) || char(10)
      || '据丹麦媒体 TV 2 Fyn 与 B.T. 报道，覆盖丹麦全国基础教育与日托机构的官方家校通信平台 Aula 宣布将在圣诞节期间连续关闭数日，以执行大规模底层维护与系统升级。由于大量丹麦家长与教师高度依赖 Aula 处理假期日程、消息通知与校务档案，这次罕见的多日停机维护在当地引发了广泛关注与讨论。'
      || char(10) || char(10)
      || '深度观察：在互联网消费级服务普遍追求「零停机滚动发布（Zero-Downtime Deployment）」的今天，国家级教育与政务 SaaS 依然常常选择在长假窗口执行整站停服维护。这背后往往源于历史遗留的单体数据库大版本迁移、强一致性权限审计要求以及有限的运维预算；如何在低峰期「可控停机」与「蓝绿灰度迁移成本」之间做务实权衡，仍是公共部门数字化系统的经典工程难题。'
      || char(10) || char(10)
      || '讨论引导：在你的实际项目经验里，遇到核心数据库大跨度迁移或底层架构重构时，你更倾向于投入精力做复杂的双写零停机平滑切换，还是坦诚公告一个低峰停机维护窗口？'
      || char(10) || char(10)
      || '#政务SaaS #系统运维 #数据库迁移 #教育科技'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- TV 2 Fyn: https://www.tv2fyn.dk/danmark/aula-lukker-ned-i-flere-dage-6e809'
      || char(10)
      || '- B.T.: https://www.bt.dk/tech/aula-lukker-ned-i-julen',
    'https://akamai-aptoma-production.bmcdn.dk/users/berlingske/images/170497274.webp?t[strip]=true&t[resize][width]=1440&t[quality]=70&accessToken=2dba39cf0e09bb08f8cd40c83e80443e5218a30650d5ee88b8e033373d9c4718',
    '["政务SaaS","系统运维","数据库迁移","教育科技"]',
    0,
    0,
    '2026-12-22T19:16:00.000Z',
    '2026-12-22T19:16:00.000Z'
  ),
  (
    'trend_20261222_1900_santa_cruz_digital_travel_permit_portal',
    'official_trends',
    '玻利维亚圣克鲁斯上线未成年人出行许可数字门户，借线上预审破解岁末窗口排长队痛点'
      || char(10) || char(10)
      || '据玻利维亚媒体 El Deber 与 Red Uno 报道，正值年末假期亲子出行高峰，圣克鲁斯市（Santa Cruz de la Sierra）正式启用全新的数字出行许可办理系统，允许家长在线提交材料并快速申领未成年人省际及跨境出行许可，大幅压缩以往在线下办事大厅反复排队与人工核验的等待时间。'
      || char(10) || char(10)
      || '深度观察：高频、季节性突发潮汐流量（如寒暑假和圣诞出行季）正是政务数字化最容易暴露体验短板的场景。一个好用的公共服务门户并不需要堆砌花哨前端动效，而在于能否在高峰期扛住并发表单提交、把线下材料核验前置为结构化在线预审，并提供清晰可核验的二维码电子凭证与移动端无障碍适配。'
      || char(10) || char(10)
      || '讨论引导：平时使用各类政务或公共服务线上系统时，哪些「小而美」的交互设计或流程精简让你觉得体验最好，又有哪些反人类设计最让你抓狂？'
      || char(10) || char(10)
      || '#数字政务 #电子凭证 #用户体验 #公共服务'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- El Deber: https://eldeber.com.bo/santa-cruz/santa-cruz-sierra-implementan-nuevo-sistema-digital-agilizar-entrega-permisos-viaje_1797887853'
      || char(10)
      || '- Red Uno: https://www.reduno.com.bo/noticias/viajaras-con-tus-hijos-asi-puedes-sacar-el-permiso-de-viaje-digital-20261222091433',
    'https://pxcdn.eldeber.com.bo/eldeber/122026/1797887648993.jpg?&cw=1200&ch=630',
    '["数字政务","电子凭证","用户体验","公共服务"]',
    0,
    0,
    '2026-12-22T19:17:00.000Z',
    '2026-12-22T19:17:00.000Z'
  ),
  (
    'trend_20261222_1900_nz_border_unapproved_peptides_grey_market',
    'official_trends',
    '新西兰边境单季查扣逾 600 万纽元未获批肽类制剂：社媒催生的「科研试剂」灰色市场引住院警讯'
      || char(10) || char(10)
      || '据 Stuff、1News 与 B2B News 报道，新西兰海关与药品监管机构在短短三个月内于边境截获价值超过 600 万新西兰元的未经批准肽类（peptides）制剂，且当地已出现与私自注射此类产品相关的住院病例。调查揭示，不少跨境网店借社交媒体健身与抗衰风潮，通过标注「仅供科研、非供人类食用（Not for human consumption）」的免责标签大肆兜售，已演变成单季数百万美元规模的健康灰色产业链。'
      || char(10) || char(10)
      || '深度观察：这起事件暴露出跨境电商、社交媒体算法推荐与生物医药监管之间巨大的治理时差。当小包裹直邮模式遇上精准投放的「生物黑客（Biohacking）」短视频营销，传统依赖人工抽检的海关查验很难跑赢流量分发速度；如何通过报关数据风控建模、平台关键字与隐晦代号识别来拦截高风险未审批生物制剂，成为跨境合规治理的新考题。'
      || char(10) || char(10)
      || '讨论引导：面对社交媒体上层出不穷的「生物黑客」补剂与灰色注射产品种草，你认为内容平台、跨境支付通道与监管机构之间应该如何划定审核责任？'
      || char(10) || char(10)
      || '#生物科技 #医药监管 #跨境合规 #公共健康'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Stuff: https://www.stuff.co.nz/nz-news/361073491/over-6m-unapproved-peptides-linked-hospitalisations-stopped-border'
      || char(10)
      || '- 1News: https://www.1news.co.nz/2026/12/21/around-6m-of-unapproved-peptides-seized-at-border-in-three-months/'
      || char(10)
      || '- B2B News: https://b2bnews.co.nz/news/6m-peptide-seizures-expose-nzs-wellness-grey-market/',
    'https://www.stuff.co.nz/media/images/9Tzi8ywRz924XE3uHaD6DZ3Ef+IdbOiYlvIROR5vlqUeRrexTocZGobKRJ9od%2Fgnk3B%2FCeKTmTAsIjj6Q0YaYc8wjYFPJc5wbIh+Gkh8OoqvADs5g+kEebC%2FTOmhCkoTWGWYA7NH%2FyJCNbPE%2F1KK+EF2JzbM9ME18QG2ZBIBDIcH4xHBcEE6Qx09gbrrLsj98EAhM3sOe8HRuW0GgP530w==',
    '["生物科技","医药监管","跨境合规","公共健康"]',
    0,
    0,
    '2026-12-22T19:18:00.000Z',
    '2026-12-22T19:18:00.000Z'
  ),
  (
    'trend_20261222_1900_greece_mieza_aristotle_school_mosaic',
    'official_trends',
    '希腊米埃扎遗址出土大型古马赛克：亚里士多德曾在此执教亚历山大大帝，被誉为「世界最早大学」'
      || char(10) || char(10)
      || '据《卫报》、路透社与 BBC 报道，考古团队在希腊北部米埃扎（Mieza）的亚里士多德学园遗址发掘出一幅保存惊人的大型古代「天堂花园」风格马赛克地板。这片遗址正是公元前 4 世纪古希腊哲人亚里士多德向年少的亚历山大大帝传授哲学、科学与政治学的所在地，也常被学界誉为「世界上最早的大学」之一。'
      || char(10) || char(10)
      || '深度观察：近年来大型考古发现的发掘精度与保护效率显著提升，离不开地球物理探测（如探地雷达）、无人机航测、高精度三维激光扫描以及多光谱成像等数字考古工具链的普及。通过将脆弱的马赛克拼片与遗址地层第一时间完成亚毫米级数字孪生建模，人类不仅能留存两千多年前的工艺细节，也能让全球研究者以开放数据的方式跨地域协作复原古代文明。'
      || char(10) || char(10)
      || '讨论引导：随着 3D 扫描、AI 铭文破译和数字孪生技术越来越多地走进考古现场，你最期待科技帮人类解开哪一段古代文明或历史遗址的未解之谜？'
      || char(10) || char(10)
      || '#科学考古 #数字孪生 #文化遗产 #古希腊'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- The Guardian: https://www.theguardian.com/world/2026/dec/22/huge-mosaic-world-first-university-aristotle-taught-alexander-the-great-greece'
      || char(10)
      || '- Reuters: https://www.reuters.com/science/alexander-greats-ancient-paradise-garden-mosaic-is-unearthed-2026-12-22/'
      || char(10)
      || '- BBC: https://www.bbc.com/news/articles/c9j3356xl2rno',
    'https://i.guim.co.uk/img/media/be1e6ba8d13b0b40faf4cf271f049846ff15de4e/430_0_2387_1909/master/2387.jpg?width=1200&height=630&quality=85&auto=format&fit=crop&precrop=40:21,offset-x50,offset-y0&overlay-align=bottom%2Cleft&overlay-width=100p&overlay-base64=L2ltZy9zdGF0aWMvb3ZlcmxheXMvdGctZGVmYXVsdC5wbmc&enable=upscale&s=1e3427979dad1edf30a50b66e9c53b78',
    '["科学考古","数字孪生","文化遗产","古希腊"]',
    0,
    0,
    '2026-12-22T19:19:00.000Z',
    '2026-12-22T19:19:00.000Z'
  ),
  (
    'trend_20261222_1900_colombia_53_heat_records_medellin_33c',
    'official_trends',
    '哥伦比亚 12 月连破 53 项高温纪录：「春城」麦德林飙至 33°C，刷新 1972 年以来历史极值'
      || char(10) || char(10)
      || '据 LaRepublica.co、El Tiempo 与 CONtexto ganadero 报道，哥伦比亚全国气象监测站仅 12 月以来就已累计打破 53 项最高气温纪录，高温异常席卷全国 18 个省份。素有「永恒之春」美誉的高原城市麦德林（Medellín）气温更一度攀升至 33°C，创下自 1972 年以来的历史新高，对当地水电蓄水、农牧业生产与城市制冷负荷带来严峻考验。'
      || char(10) || char(10)
      || '深度观察：当过去半个世纪气候极其稳定的安第斯高原城市都开始频繁突破历史极值，依赖静态历史气象均值的城市水电调度、农业保险精算和建筑能耗模型都面临「分布漂移（Distribution Shift）」失效。把高密度物联网气象站数据与 AI 区域气象大模型结合，提升短期极端热浪预警与微电网负荷预测精度，正成为热带与高原城市基础设施的刚需能力。'
      || char(10) || char(10)
      || '讨论引导：今年你所在的城市有没有出现明显反常的极端高温或天气波动？你认为开源气象数据与 AI 预测模型能在防灾减灾中发挥多大作用？'
      || char(10) || char(10)
      || '#气候监测 #极端天气 #气象AI #可持续发展'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- LaRepublica.co: https://www.larepublica.co/economia/diciembre-ha-roto-53-records-de-temperatura-maxima-en-las-estaciones-meteorologicas-4551849'
      || char(10)
      || '- El Tiempo: https://www.eltiempo.com/colombia/medellin/medellin-rompio-record-historico-de-calor-las-temperaturas-alcanzaron-los-33-c-una-cifra-que-no-se-veia-desde-3610959'
      || char(10)
      || '- CONtexto ganadero: https://www.contextoganadero.com/articulo/colombia-rompe-records-de-calor-en-18-departamentos',
    'https://img.lalr.co/cms/2026/12/21184241/Eco_TemperaturasMaximas_PgX_1080x900.jpg?size=xl&ratio=r40_21&f=jpg',
    '["气候监测","极端天气","气象AI","可持续发展"]',
    0,
    0,
    '2026-12-22T19:20:00.000Z',
    '2026-12-22T19:20:00.000Z'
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
  'trend_20261222_1900_intel_china_ai_chip_crescent_island',
  'trend_20261222_1900_sp_downgrades_nvidia_credit_rating',
  'trend_20261222_1900_google_admits_ai_search_traffic_drop',
  'trend_20261222_1900_woolworths_billion_dollar_cyber_loss',
  'trend_20261222_1900_ecb_bank_cyber_incidents_cash_warning',
  'trend_20261222_1900_canada_cash_offline_cyber_preparedness',
  'trend_20261222_1900_ai_agents_2026_review_2027_disruption',
  'trend_20261222_1900_sandisk_sp500_top_stock_733pct',
  'trend_20261222_1900_uruguay_tesla_autonomous_l0_l3_decree',
  'trend_20261222_1900_ps_plus_2026_classics_pc_app_sunset',
  'trend_20261222_1900_gta6_leonida_mysteries_world_design',
  'trend_20261222_1900_hk_streamer_chenliangyi_data_leak_scam',
  'trend_20261222_1900_musk_spacex_shares_children_accounts',
  'trend_20261222_1900_hkma_bi_yuan_rupiah_direct_settlement',
  'trend_20261222_1900_indonesia_sentul_substation_grid_outage',
  'trend_20261222_1900_denmark_aula_school_platform_maintenance',
  'trend_20261222_1900_santa_cruz_digital_travel_permit_portal',
  'trend_20261222_1900_nz_border_unapproved_peptides_grey_market',
  'trend_20261222_1900_greece_mieza_aristotle_school_mosaic',
  'trend_20261222_1900_colombia_53_heat_records_medellin_33c'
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
    'tt_20261222_1900_intel_china_ai_chip_crescent_island',
    '2026-12-22:RO:intel-china-ai-chip-crescent-island',
    'RO',
    'intel-china-ai-chip-crescent-island',
    'tencent',
    '芯片算力',
    '100+',
    100,
    96,
    '[{"title":"EXCLUSIVE: Intel wins major China AI chip commitments as Nvidia falters","url":"https://www.reuters.com/world/china/intel-wins-major-china-ai-chip-commitments-nvidia-falters-2026-12-22/","source":"Reuters","snippet":"Intel secures major AI chip commitments from Chinese tech giants as Nvidia faces mounting headwinds."},{"title":"Intel CEO Lip-Bu Tan Says One Customer Has Committed Nearly $2.2 Billion To Crescent Island GPUs, With A Second Hyperscaler Expected To Follow","url":"https://wccftech.com/intel-ceo-one-customer-has-committed-nearly-2-2-billion-to-crescent-island-gpus/","source":"Wccftech","snippet":"Intel CEO Lip-Bu Tan reveals nearly $2.2 billion in Crescent Island GPU commitments from a major customer, with a second hyperscaler expected to follow."},{"title":"Reuters: Intel Has Enlisted Alibaba and Other Chinese Giants to Purchase $20 Billion Worth of AI Chips","url":"https://en.oninvest.com/article/reuters-intel-has-enlisted-alibaba-and-other-chinese-giants-to-purchase-20-billion-worth-of-ai-chips","source":"Oninvest","snippet":"Report detailing Intel''s push to enlist Alibaba and other Chinese cloud giants for up to $20 billion in AI chip purchases."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_1900_intel_china_ai_chip_crescent_island',
    '2026-12-22T19:01:00.000Z',
    '2026-12-22T19:01:00.000Z',
    '2026-12-22T19:01:00.000Z'
  ),
  (
    'tt_20261222_1900_sp_downgrades_nvidia_credit_rating',
    '2026-12-22:KZ:sp-downgrades-nvidia-credit-rating',
    'KZ',
    'sp-downgrades-nvidia-credit-rating',
    'nvidia',
    '芯片治理',
    '200+',
    200,
    97,
    '[{"title":"Nvidia credit rating cut by S&P on potential export violations and lack of executive oversight","url":"https://www.cnbc.com/2026/12/22/nvidia-nvda-downgrade.html","source":"CNBC","snippet":"S&P downgrades Nvidia''s credit rating citing potential export control violations and insufficient executive oversight."},{"title":"S&P downgrades Nvidia rating to ''AA-''","url":"https://www.reuters.com/technology/sp-downgrades-nvidia-rating-aa--2026-12-22/","source":"Reuters","snippet":"S&P Global Ratings lowers Nvidia''s long-term credit rating to AA- amid governance and compliance concerns."},{"title":"Nvidia stock extends losses as S&P cuts chip giant''s credit rating","url":"https://finance.yahoo.com/markets/article/nvidia-stock-extends-losses-as-sp-cuts-chip-giants-credit-rating-175130150.html","source":"Yahoo Finance","snippet":"Nvidia shares extend declines after S&P cuts the semiconductor giant''s credit rating."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_1900_sp_downgrades_nvidia_credit_rating',
    '2026-12-22T19:02:00.000Z',
    '2026-12-22T19:02:00.000Z',
    '2026-12-22T19:02:00.000Z'
  ),
  (
    'tt_20261222_1900_google_admits_ai_search_traffic_drop',
    '2026-12-22:DK:google-admits-ai-search-traffic-drop',
    'DK',
    'google-admits-ai-search-traffic-drop',
    'google',
    'AI搜索',
    '2000+',
    2000,
    96,
    '[{"title":"Google admits AI search is making ''far fewer people'' visit websites","url":"https://www.theverge.com/tech/1060907/google-admits-ai-reducing-search-traffic-websites","source":"The Verge","snippet":"Google acknowledges in a blog post that AI search features lead far fewer users to click through to source websites."},{"title":"Google blames ''editorial lapse'' for deleted blog post on AI search and traffic declines","url":"https://techcrunch.com/2026/12/21/google-blames-editorial-lapse-for-deleted-blog-post-on-ai-search-and-traffic-declines/","source":"TechCrunch","snippet":"Google removes the post and attributes its publication to an editorial lapse amid publisher backlash."},{"title":"Google Writes: Far Fewer People Click Through To See The Source","url":"https://www.seroundtable.com/google-far-fewer-people-click-through-to-see-the-source-42804.html","source":"Search Engine Roundtable","snippet":"Coverage of Google''s deleted statement noting significantly lower click-through rates from AI search summaries."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_1900_google_admits_ai_search_traffic_drop',
    '2026-12-22T19:03:00.000Z',
    '2026-12-22T19:03:00.000Z',
    '2026-12-22T19:03:00.000Z'
  ),
  (
    'tt_20261222_1900_woolworths_billion_dollar_cyber_loss',
    '2026-12-22:AU:woolworths-billion-dollar-cyber-loss',
    'AU',
    'woolworths-billion-dollar-cyber-loss',
    'woolworths billion dollar cyber loss',
    '网络安全',
    '5000+',
    5000,
    97,
    '[{"title":"Australia says criminal groups, not state actors, are behind a wave of cyberattacks","url":"https://www.npr.org/2026/12/22/g-s1-160806/australia-says-criminal-groups-not-state-actors-are-behind-a-wave-of-cyberattacks","source":"NPR","snippet":"Australian officials attribute a major wave of cyberattacks to organized criminal groups rather than nation-state actors."},{"title":"Woolworths Lost Revenue to Soar Past A$1 Billion After Hack","url":"https://www.bloomberg.com/news/articles/2026-12-22/woolworths-lost-revenue-seen-soaring-past-a-1-billion-after-hack","source":"Bloomberg","snippet":"Retail giant Woolworths faces over A$1 billion in projected lost revenue following a disruptive cyberattack."},{"title":"Australia''s Albanese vows to protect supply chains amid wave of cyberattacks","url":"https://www.reuters.com/world/asia-pacific/australias-albanese-vows-protect-supply-chains-amid-wave-of-cyberattacks-2026-12-22/","source":"Reuters","snippet":"Prime Minister Anthony Albanese pledges stronger national supply chain cyber resilience following major corporate hacks."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_1900_woolworths_billion_dollar_cyber_loss',
    '2026-12-22T19:04:00.000Z',
    '2026-12-22T19:04:00.000Z',
    '2026-12-22T19:04:00.000Z'
  ),
  (
    'tt_20261222_1900_ecb_bank_cyber_incidents_cash_warning',
    '2026-12-22:EC:ecb-bank-cyber-incidents-cash-warning',
    'EC',
    'ecb-bank-cyber-incidents-cash-warning',
    'banco central europeo',
    '金融安全',
    '1000+',
    1000,
    94,
    '[{"title":"El Banco Central Europeo pide a los ciudadanos tomar recaudos en caso de ciberataques","url":"https://www.primicias.ec/internacional/dinero-efectivo-casa-ciberataques-bce-banco-europa-139989/","source":"Primicias","snippet":"The European Central Bank advises citizens to keep emergency cash at home in case cyberattacks disrupt digital payments."},{"title":"Los ciberincidentes bancarios se duplican mientras el BCE alerta sobre Claude Mythos","url":"https://coinmarketcap.com/academy/es/article/ecb-90-bank-cyber-incidents-2026-crypto-untraceable","source":"CoinMarketCap","snippet":"Reported European bank cyber incidents double to around 90 in 2026 as the ECB warns of emerging AI-enabled threats."},{"title":"Cuanto dinero deben tener los andaluces en casa para una emergencia: la recomendacion del BCE tras la oleada de ataques a bancos","url":"https://www.elcorreoweb.es/andalucia/2026/12/22/dinero-deben-andaluces-casa-emergencia-137765028.html","source":"El Correo de Andalucía","snippet":"Breakdown of ECB household cash preparedness guidance amid heightened cyberattacks on European banks."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_1900_ecb_bank_cyber_incidents_cash_warning',
    '2026-12-22T19:05:00.000Z',
    '2026-12-22T19:05:00.000Z',
    '2026-12-22T19:05:00.000Z'
  ),
  (
    'tt_20261222_1900_canada_cash_offline_cyber_preparedness',
    '2026-12-22:TZ:canada-cash-offline-cyber-preparedness',
    'TZ',
    'canada-cash-offline-cyber-preparedness',
    'kanada',
    '数字韧性',
    '1000+',
    1000,
    93,
    '[{"title":"Why Canada is asking citizens to keep cash on hand","url":"https://www.bbc.com/news/articles/cm3eejk80n51o","source":"BBC","snippet":"BBC explains why Canadian authorities are encouraging citizens to keep physical cash available for digital outages."},{"title":"Canada''s \"digital disruption\" warning inspires devs to build free offline preparedness kits","url":"https://betakit.com/canadas-digital-disruption-warning-inspires-devs-to-build-free-offline-preparedness-kits/","source":"BetaKit","snippet":"Canadian developers respond to official digital disruption warnings by releasing free offline-first emergency preparedness tools."},{"title":"Opinion: Is your money safe from cyberattacks? Deposit insurer CDIC muddies the waters","url":"https://www.theglobeandmail.com/business/commentary/article-is-your-money-safe-from-cyberattacks-deposit-insurer-cdic-muddies-the/","source":"The Globe and Mail","snippet":"Commentary examining ambiguity around deposit insurance coverage in the event of banking cyberattacks."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_1900_canada_cash_offline_cyber_preparedness',
    '2026-12-22T19:06:00.000Z',
    '2026-12-22T19:06:00.000Z',
    '2026-12-22T19:06:00.000Z'
  ),
  (
    'tt_20261222_1900_ai_agents_2026_review_2027_disruption',
    '2026-12-22:AU:ai-agents-2026-review-2027-disruption',
    'AU',
    'ai-agents-2026-review-2027-disruption',
    'news today',
    'AI智能体',
    '100+',
    100,
    92,
    '[{"title":"As rogue AI agents plan a wedding, world leaders plan for further disruption","url":"https://www.abc.net.au/news/2026-12-23/artificial-intelligence-2026-year-in-review/107526736","source":"ABC News","snippet":"Year-in-review of 2026 AI milestones and mishaps, including autonomous agents acting unpredictably as policymakers brace for broader disruption."},{"title":"AI made 2026 stranger than science fiction. Here''s why 2027 could be even weirder","url":"https://www.npr.org/sections/planet-money/2026/12/22/g-s1-160433/ai-made-2026-stranger-than-science-fiction-heres-why-2027-could-be-even-weirder","source":"NPR","snippet":"Planet Money examines the economic and technological surprises of AI in 2026 and what to watch in 2027."},{"title":"Information Age''s 12 top stories of 2026","url":"https://ia.acs.org.au/article/2026/information-age-s-12-top-stories-of-2026.html","source":"Information Age","snippet":"Annual roundup of the 12 biggest technology and AI stories shaping 2026."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_1900_ai_agents_2026_review_2027_disruption',
    '2026-12-22T19:07:00.000Z',
    '2026-12-22T19:07:00.000Z',
    '2026-12-22T19:07:00.000Z'
  ),
  (
    'tt_20261222_1900_sandisk_sp500_top_stock_733pct',
    '2026-12-22:FI:sandisk-sp500-top-stock-733pct',
    'FI',
    'sandisk-sp500-top-stock-733pct',
    's&p 500',
    '存储硬件',
    '100+',
    100,
    91,
    '[{"title":"The Best Stock in the S&P 500 This Year Is Up 733%, and It Isn''t an AI Stock","url":"https://www.theglobeandmail.com/investing/markets/stocks/SNDK/pressreleases/9399600/the-best-stock-in-the-sp-500-this-year-is-up-733-and-it-isnt-an-ai-stock/","source":"The Globe and Mail","snippet":"Storage hardware maker SanDisk surges 733% in 2026 to claim the top spot among S&P 500 performers."},{"title":"This is the best-performing S&P 500 stock of 2026","url":"https://finbold.com/this-is-the-best-performing-sp-500-stock-of-2026/","source":"Finbold","snippet":"Market recap highlighting SanDisk''s breakout year driven by surging enterprise flash storage demand."},{"title":"Naughty or Nice? The S&P 500''s biggest winners and losers of 2026","url":"https://seekingalpha.com/news/4685287-naughty-or-nice-the-s-and-p-500-s-biggest-winners-and-losers-of-2026","source":"Seeking Alpha","snippet":"Year-end breakdown of the S&P 500''s top gainers and laggards of 2026."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_1900_sandisk_sp500_top_stock_733pct',
    '2026-12-22T19:08:00.000Z',
    '2026-12-22T19:08:00.000Z',
    '2026-12-22T19:08:00.000Z'
  ),
  (
    'tt_20261222_1900_uruguay_tesla_autonomous_l0_l3_decree',
    '2026-12-22:UY:uruguay-tesla-autonomous-l0-l3-decree',
    'UY',
    'uruguay-tesla-autonomous-l0-l3-decree',
    'diputado',
    '自动驾驶',
    '100+',
    100,
    90,
    '[{"title":"Presidente de la Unasev se reunira este lunes con representantes de Tesla por regulacion vehicular","url":"https://ladiaria.com.uy/politica/articulo/2026/12/presidente-de-la-unasev-se-reunira-este-lunes-con-representantes-de-tesla-por-regulacion-vehicular/","source":"la diaria","snippet":"Head of Uruguay''s road safety agency UNASEV meets with Tesla representatives regarding autonomous vehicle regulations."},{"title":"Decreto para vehiculos autonomos: regulan niveles de 0 a 3, y que pasara con los 4 y 5","url":"https://www.montevideo.com.uy/Noticias/Decreto-para-vehiculos-autonomos-regulan-niveles-de-0-a-3-y-que-pasara-con-los-4-y-5-uc986472","source":"Montevideo Portal","snippet":"Uruguay''s draft autonomous vehicle decree establishes rules for SAE levels 0 to 3 while deferring levels 4 and 5."},{"title":"Unasev prepara reglamentacion para vehiculos autonomos","url":"https://www.subrayado.com.uy/unasev-prepara-reglamentacion-para-vehiculos-autonomos-este-martes-el-proyecto-sera-presentado-torre-ejecutiva-n1026577","source":"Subrayado","snippet":"UNASEV prepares to present its autonomous vehicle regulatory proposal to Uruguay''s executive branch."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_1900_uruguay_tesla_autonomous_l0_l3_decree',
    '2026-12-22T19:09:00.000Z',
    '2026-12-22T19:09:00.000Z',
    '2026-12-22T19:09:00.000Z'
  ),
  (
    'tt_20261222_1900_ps_plus_2026_classics_pc_app_sunset',
    '2026-12-22:IT:ps-plus-2026-classics-pc-app-sunset',
    'IT',
    'ps-plus-2026-classics-pc-app-sunset',
    'playstation plus',
    '主机游戏',
    '500+',
    500,
    89,
    '[{"title":"10 classici PlayStation Plus aggiunti nel 2026 che vale la pena riscoprire","url":"https://blog.it.playstation.com/2026/12/22/10-classici-playstation-plus-aggiunti-nel-2026-che-vale-la-pena-riscoprire/","source":"PlayStation Blog","snippet":"Sony highlights 10 notable classic games added to PlayStation Plus throughout 2026."},{"title":"PS Plus Extra chiude il 2026 con tre giochi gia disponibili in Italia","url":"https://www.spaziogames.it/notizie/ps-plus-extra-chiude-il-2026-con-tre-giochi-gia-disponibili-in-italia","source":"SpazioGames","snippet":"PlayStation Plus Extra wraps up 2026 with three new catalog additions available in Italy."},{"title":"PS Plus: Astro Bot il 15/12, Chiude l''App per PC","url":"https://shattered.io/it/ps-plus-extra-astro-bot-15-dicembre-app-pc-chiusa/","source":"shattered.io","snippet":"Coverage of Astro Bot arriving on PS Plus Extra alongside the retirement of the PlayStation Plus PC streaming app."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_1900_ps_plus_2026_classics_pc_app_sunset',
    '2026-12-22T19:10:00.000Z',
    '2026-12-22T19:10:00.000Z',
    '2026-12-22T19:10:00.000Z'
  ),
  (
    'tt_20261222_1900_gta6_leonida_mysteries_world_design',
    '2026-12-22:GB:gta6-leonida-mysteries-world-design',
    'GB',
    'gta6-leonida-mysteries-world-design',
    'rockstar games gta vi',
    '游戏开发',
    '500+',
    500,
    90,
    '[{"title":"Your Spoiler-Free Guide to Uncovering All of GTA 6''s Weirdest Mysteries","url":"https://lifehacker.com/entertainment/how-to-uncover-gta-6s-weirdest-paranormal-mysteries","source":"Lifehacker","snippet":"Spoiler-free guide exploring how players uncover GTA 6''s hidden paranormal mysteries across Leonida."},{"title":"GTA 6 Secrets and Easter Eggs: Where to Look for Leonida''s Strangest Finds","url":"https://influxmagazine.com/gta-6-secrets-and-easter-eggs-where-to-look-for-leonidas-strangest-finds/","source":"INFLUX Magazine","snippet":"Overview of community-discovered secrets, Easter eggs, and environmental storytelling in GTA 6."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_1900_gta6_leonida_mysteries_world_design',
    '2026-12-22T19:11:00.000Z',
    '2026-12-22T19:11:00.000Z',
    '2026-12-22T19:11:00.000Z'
  ),
  (
    'tt_20261222_1900_hk_streamer_chenliangyi_data_leak_scam',
    '2026-12-22:HK:hk-streamer-chenliangyi-data-leak-scam',
    'HK',
    'hk-streamer-chenliangyi-data-leak-scam',
    '陳兩儀',
    '隐私防诈',
    '100+',
    100,
    90,
    '[{"title":"遊戲直播主持「陳兩儀」遭電騙 損失逾150萬元","url":"https://hk.news.yahoo.com/%E9%81%8A%E6%88%B2%E7%9B%B4%E6%92%AD%E4%B8%BB%E6%8C%81-%E9%99%B3%E5%85%A9%E5%84%80-%E9%81%AD%E9%9B%BB%E9%A8%99-%E6%90%8D%E5%A4%B1%E9%80%BE150%E8%90%AC%E5%85%83-090331289.html","source":"Yahoo HK","snippet":"Hong Kong gaming streamer Chen Liangyi loses over HK$1.5 million in a targeted telecom scam."},{"title":"民間反詐騙大聯盟將助資料外洩苦主尋求私隱公署法律協助","url":"https://news.rthk.hk/rthk/ch/component/k2/1882475-20261222.htm","source":"香港電台 RTHK","snippet":"Anti-scam advocacy group pledges to help data breach victims seek legal assistance through Hong Kong''s Privacy Commissioner."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_1900_hk_streamer_chenliangyi_data_leak_scam',
    '2026-12-22T19:12:00.000Z',
    '2026-12-22T19:12:00.000Z',
    '2026-12-22T19:12:00.000Z'
  ),
  (
    'tt_20261222_1900_musk_spacex_shares_children_accounts',
    '2026-12-22:CA:musk-spacex-shares-children-accounts',
    'CA',
    'musk-spacex-shares-children-accounts',
    'spacex',
    '商业航天',
    '200+',
    200,
    91,
    '[{"title":"2 SpaceX shares arrive in millions of Trump Accounts for children","url":"https://www.npr.org/2026/12/22/nx-s1-6088651/spacex-shares-children","source":"NPR","snippet":"Millions of Trump Accounts for children receive 2 shares of SpaceX stock in a landmark distribution."},{"title":"Opinion | Elon Musk is ending a disastrous year with a $20 billion gesture","url":"https://www.ms.now/opinion/elon-musk-spacex-donation-democrats-congress","source":"MS NOW","snippet":"Commentary analyzing the political and financial context of Elon Musk''s $20 billion SpaceX share giveaway."},{"title":"Elon Musk Is Giving Away SpaceX Stock. Would I Actually Buy It With My Own Money in 2027?","url":"https://www.theglobeandmail.com/investing/markets/markets-news/motley/9398128/elon-musk-is-giving-away-spacex-stock-would-i-actually-buy-it-with-my-own-money-in-2027/","source":"The Globe and Mail","snippet":"Investment analysis weighing SpaceX''s valuation and long-term fundamentals heading into 2027."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_1900_musk_spacex_shares_children_accounts',
    '2026-12-22T19:13:00.000Z',
    '2026-12-22T19:13:00.000Z',
    '2026-12-22T19:13:00.000Z'
  ),
  (
    'tt_20261222_1900_hkma_bi_yuan_rupiah_direct_settlement',
    '2026-12-22:ID:hkma-bi-yuan-rupiah-direct-settlement',
    'ID',
    'hkma-bi-yuan-rupiah-direct-settlement',
    'hongkong',
    '金融科技',
    '100+',
    100,
    90,
    '[{"title":"BI, HKMA implement framework for local currency transactions","url":"https://en.antaranews.com/news/450986/bi-hkma-implement-framework-for-local-currency-transactions","source":"ANTARA News","snippet":"Bank Indonesia and the Hong Kong Monetary Authority launch a bilateral local currency transaction framework."},{"title":"Hong Kong and Indonesia bypass US dollar with direct yuan-rupiah transactions","url":"https://www.scmp.com/business/banking-finance/article/3378870/hong-kong-and-indonesia-bypass-us-dollar-direct-yuan-rupiah-trade-settlement","source":"South China Morning Post","snippet":"Direct yuan-rupiah trade settlement enables Hong Kong and Indonesia to reduce reliance on US dollar intermediation."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_1900_hkma_bi_yuan_rupiah_direct_settlement',
    '2026-12-22T19:14:00.000Z',
    '2026-12-22T19:14:00.000Z',
    '2026-12-22T19:14:00.000Z'
  ),
  (
    'tt_20261222_1900_indonesia_sentul_substation_grid_outage',
    '2026-12-22:ID:indonesia-sentul-substation-grid-outage',
    'ID',
    'indonesia-sentul-substation-grid-outage',
    'kebakaran gardu induk sentul',
    '能源电网',
    '500+',
    500,
    89,
    '[{"title":"Gardu Listrik PLN di Sentul Meledak, Pasokan Listrik Dialihkan","url":"https://www.kompas.id/artikel/gardu-listrik-pln-di-sentul-meledak-pasokan-listrik-dialihkan","source":"Kompas.id","snippet":"An explosion and fire at PLN''s Sentul electrical substation prompts emergency grid rerouting across West Java."},{"title":"Sebagian Depok dan Bogor Terdampak Pemadaman Imbas Gardu Listrik Terbakar","url":"https://news.detik.com/berita/d-8809918/sebagian-depok-dan-bogor-terdampak-pemadaman-imbas-gardu-listrik-terbakar","source":"detikNews","snippet":"Parts of Depok and Bogor experience power outages following the Sentul substation fire."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_1900_indonesia_sentul_substation_grid_outage',
    '2026-12-22T19:15:00.000Z',
    '2026-12-22T19:15:00.000Z',
    '2026-12-22T19:15:00.000Z'
  ),
  (
    'tt_20261222_1900_denmark_aula_school_platform_maintenance',
    '2026-12-22:DK:denmark-aula-school-platform-maintenance',
    'DK',
    'denmark-aula-school-platform-maintenance',
    'b.t.',
    '政务SaaS',
    '1000+',
    1000,
    89,
    '[{"title":"Aula lukker ned i flere dage","url":"https://www.tv2fyn.dk/danmark/aula-lukker-ned-i-flere-dage-6e809","source":"TV 2 Fyn","snippet":"Denmark''s nationwide school communication platform Aula schedules a multi-day shutdown for major maintenance."},{"title":"Aula lukker ned i julen","url":"https://www.bt.dk/tech/aula-lukker-ned-i-julen","source":"B.T.","snippet":"Holiday maintenance window takes Denmark''s public education SaaS platform offline over Christmas."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_1900_denmark_aula_school_platform_maintenance',
    '2026-12-22T19:16:00.000Z',
    '2026-12-22T19:16:00.000Z',
    '2026-12-22T19:16:00.000Z'
  ),
  (
    'tt_20261222_1900_santa_cruz_digital_travel_permit_portal',
    '2026-12-22:BO:santa-cruz-digital-travel-permit-portal',
    'BO',
    'santa-cruz-digital-travel-permit-portal',
    'viaje',
    '数字政务',
    '1000+',
    1000,
    88,
    '[{"title":"Santa Cruz de la Sierra: implementan nuevo sistema digital para agilizar la entrega de permisos de viaje","url":"https://eldeber.com.bo/santa-cruz/santa-cruz-sierra-implementan-nuevo-sistema-digital-agilizar-entrega-permisos-viaje_1797887853","source":"El Deber","snippet":"Santa Cruz de la Sierra launches a new digital portal to speed up issuance of minor travel permits ahead of holiday travel."},{"title":"Viajaras con tus hijos? Asi puedes sacar el permiso de viaje digital","url":"https://www.reduno.com.bo/noticias/viajaras-con-tus-hijos-asi-puedes-sacar-el-permiso-de-viaje-digital-20261222091433","source":"Red Uno","snippet":"Step-by-step guide explaining how parents apply for Bolivia''s digital minor travel permit online."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_1900_santa_cruz_digital_travel_permit_portal',
    '2026-12-22T19:17:00.000Z',
    '2026-12-22T19:17:00.000Z',
    '2026-12-22T19:17:00.000Z'
  ),
  (
    'tt_20261222_1900_nz_border_unapproved_peptides_grey_market',
    '2026-12-22:NZ:nz-border-unapproved-peptides-grey-market',
    'NZ',
    'nz-border-unapproved-peptides-grey-market',
    'peptides',
    '生物科技',
    '500+',
    500,
    90,
    '[{"title":"Over $6m of unapproved peptides linked to hospitalisations stopped at border","url":"https://www.stuff.co.nz/nz-news/361073491/over-6m-unapproved-peptides-linked-hospitalisations-stopped-border","source":"Stuff","snippet":"New Zealand border authorities intercept over NZ$6 million in unapproved peptides linked to hospitalisations."},{"title":"Around $6m of unapproved peptides seized at border in three months","url":"https://www.1news.co.nz/2026/12/21/around-6m-of-unapproved-peptides-seized-at-border-in-three-months/","source":"1News","snippet":"Three-month border crackdown nets roughly NZ$6 million in unregulated injectable peptides."},{"title":"''Not for human consumption'' is now a $6m-a-quarter business model","url":"https://b2bnews.co.nz/news/6m-peptide-seizures-expose-nzs-wellness-grey-market/","source":"B2B News","snippet":"Investigation into New Zealand''s booming wellness grey market selling unapproved peptides under research-only disclaimers."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_1900_nz_border_unapproved_peptides_grey_market',
    '2026-12-22T19:18:00.000Z',
    '2026-12-22T19:18:00.000Z',
    '2026-12-22T19:18:00.000Z'
  ),
  (
    'tt_20261222_1900_greece_mieza_aristotle_school_mosaic',
    '2026-12-22:CA:greece-mieza-aristotle-school-mosaic',
    'CA',
    'greece-mieza-aristotle-school-mosaic',
    'mosaic',
    '科学考古',
    '200+',
    200,
    88,
    '[{"title":"Huge mosaic found at ''world''s first university'' where Aristotle taught Alexander the Great","url":"https://www.theguardian.com/world/2026/dec/22/huge-mosaic-world-first-university-aristotle-taught-alexander-the-great-greece","source":"The Guardian","snippet":"Archaeologists unearth a monumental ancient mosaic at Mieza in northern Greece, where Aristotle taught Alexander the Great."},{"title":"Alexander the Great''s ancient ''paradise garden'' mosaic is unearthed","url":"https://www.reuters.com/science/alexander-greats-ancient-paradise-garden-mosaic-is-unearthed-2026-12-22/","source":"Reuters","snippet":"Excavations reveal an elaborate paradise-garden mosaic linked to Alexander the Great''s ancient school."},{"title":"Mosaic found at school where Aristotle taught Alexander the Great","url":"https://www.bbc.com/news/articles/c9j3356xl2rno","source":"BBC","snippet":"BBC report on the discovery and preservation of the ancient mosaic floor at Aristotle''s school in Greece."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_1900_greece_mieza_aristotle_school_mosaic',
    '2026-12-22T19:19:00.000Z',
    '2026-12-22T19:19:00.000Z',
    '2026-12-22T19:19:00.000Z'
  ),
  (
    'tt_20261222_1900_colombia_53_heat_records_medellin_33c',
    '2026-12-22:CO:colombia-53-heat-records-medellin-33c',
    'CO',
    'colombia-53-heat-records-medellin-33c',
    'temperatura medellin',
    '气候监测',
    '200+',
    200,
    89,
    '[{"title":"Diciembre ha roto 53 records de temperatura maxima en las estaciones meteorologicas","url":"https://www.larepublica.co/economia/diciembre-ha-roto-53-records-de-temperatura-maxima-en-las-estaciones-meteorologicas-4551849","source":"LaRepublica.co","snippet":"Colombian weather stations record 53 maximum temperature records during December 2026."},{"title":"Medellin rompio record historico de calor: las temperaturas alcanzaron los 33 C, una cifra que no se veia desde 1972","url":"https://www.eltiempo.com/colombia/medellin/medellin-rompio-record-historico-de-calor-las-temperaturas-alcanzaron-los-33-c-una-cifra-que-no-se-veia-desde-3610959","source":"El Tiempo","snippet":"Medellin hits 33 degrees Celsius, breaking a heat record standing since 1972."},{"title":"Colombia rompe records de calor en 18 departamentos","url":"https://www.contextoganadero.com/articulo/colombia-rompe-records-de-calor-en-18-departamentos","source":"CONtexto ganadero","snippet":"Extreme December heatwaves set records across 18 Colombian departments, straining agriculture and water resources."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_1900_colombia_53_heat_records_medellin_33c',
    '2026-12-22T19:20:00.000Z',
    '2026-12-22T19:20:00.000Z',
    '2026-12-22T19:20:00.000Z'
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
