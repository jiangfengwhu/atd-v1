-- Idempotent seed migration for 2026-12-23 04:00 UTC batch of 20 AI-polished Chinese trend posts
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
    'trend_20261223_0400_iran_drone_nvidia_chip_export_control',
    'official_trends',
    '伊朗无人机残骸惊现辉达芯片！东南亚中转链条曝光，边缘 AI 算力芯片出口管制再临硬核大考'
      || char(10) || char(10)
      || '据中央社 CNA 援引《纽约时报》报道，美国情报机构日前在中东地区拦截的伊朗制无人机残骸中，发现了辉达（NVIDIA）先进芯片。国防官员披露，相关芯片疑似经由东南亚渠道及多层中间商走私流入，再次将消费级与边缘 AI 算力芯片在二级市场流通溯源及出口管制执行上的现实漏洞推上风口浪尖。'
      || char(10) || char(10)
      || '深度观察：与整机柜交付的数据中心 GPU 不同，面向机器人、自动驾驶与工业视觉的边缘 AI 模组体积小、分销层级多，具备极强的二级市场流动性。即便原厂在一级分销端严格审查客户，芯片一旦流入开源硬件生态或二手拆机市场，传统纸面报关单据便难以追踪其去向。未来半导体合规监管正从「出货名单审查」转向「芯片级硬件遥测与地理围栏」，但如何在安全合规与开发者离线部署体验间取得平衡，仍是产业界尚未破解的工程难题。'
      || char(10) || char(10)
      || '讨论引导：面对边缘 AI 芯片在二级市场与多层分销渠道中的高流动性，你认为靠芯片级硬件加密激活或地理围栏能否真正堵住走私漏洞，还是反而会大幅推高正规工业与开发者的合规成本？'
      || char(10) || char(10)
      || '#芯片管制 #辉达 #半导体安全 #供应链合规'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- 中央社 CNA: https://www.cna.com.tw/news/aopl/202612230028.aspx',
    'https://imgcdn.cna.com.tw/www/webphotos/WebCover/800/20261223/853x639_866152678761.jpg',
    '["芯片管制","辉达","半导体安全","供应链合规"]',
    0,
    0,
    '2026-12-23T04:01:00.000Z',
    '2026-12-23T04:01:00.000Z'
  ),
  (
    'trend_20261223_0400_anthropic_claude_bitcoin_cryptography_upgrade',
    'official_trends',
    'Claude 助攻比特币密码学升级！Anthropic 发布后量子抗性与安全证明新研究，引发加密开发者与市场共振'
      || char(10) || char(10)
      || '据德国加密媒体 Blocktrainer 报道，Anthropic 近日公布了一项由旗下大模型 Claude 辅助完成的前沿研究成果，围绕比特币（Bitcoin）密码学升级（包括后量子抗性方案与协议安全证明方向）提出了系统性的安全论证与改进建议。消息迅速在比特币核心开发者与加密社区引发热议，并带动 BTC 市场情绪与行情同步走强。'
      || char(10) || char(10)
      || '深度观察：比特币依赖的椭圆曲线签名（ECDSA/Schnorr）在经典计算下坚如磐石，但面对量子计算远期威胁，如何以最小软分叉代价过渡至后量子签名一直是高难度课题。过去，形式化安全证明与边界攻击推演极度依赖顶尖密码学家的手工演算，审查周期动辄以年计；而推理模型切入定理辅助证明、BIP 提案验证与签名开销权衡分析，意味着 AI 正成为高置信度协议工程的「协研加速器」，不过最终落链仍须经确定性验证器与社区多轮审计。'
      || char(10) || char(10)
      || '讨论引导：当 AI 深度参与比特币这类万亿美元级去中心化网络的密码学升级论证与安全证明时，你更看重它大幅缩短科研验证周期的效率红利，还是更警惕大模型潜藏逻辑盲区带来的协议治理风险？'
      || char(10) || char(10)
      || '#比特币 #Anthropic #密码学 #AI研发'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Blocktrainer: https://www.blocktrainer.de/blog/anthropic-hilft-bei-bitcoins-kryptografie-upgrade',
    'https://www.blocktrainer.de/fileadmin/_processed_/e/a/csm_Goldener_Bitcoin_vor_Claudes_Kryptografie-Entwurf_2ce3d2a002.png',
    '["比特币","Anthropic","密码学","AI研发"]',
    0,
    0,
    '2026-12-23T04:02:00.000Z',
    '2026-12-23T04:02:00.000Z'
  ),
  (
    'trend_20261223_0400_iphone_safari_ios_27_3_siri_ai_vertical_tabs',
    'official_trends',
    'iPhone 版 Safari 迎来脱胎换骨大改版！iOS 27.3 深度集成 Siri AI 整理标签页，纵向标签栏与强制暗黑模式同步登场'
      || char(10) || char(10)
      || '据日本媒体《东洋经济 Online》报道，苹果在 iOS 27.3 更新中为 iPhone 版 Safari 带来近年来幅度最大的交互革新：不仅深度整合 Siri AI，支持通过语音自动归纳整理海量标签页并直接针对网页正文进行智能问答，还面向大屏及折叠形态（iPhone Duo）引入高空间利用率的纵向标签栏，同时新增可将未适配网站自动转为深色界面的自适应暗黑模式。'
      || char(10) || char(10)
      || '深度观察：移动浏览器长期被困在「开几十个标签页却从不清理」的信息熵增困境中。此次 Safari 的改版精准踩中了两大演进主轴：一是「Agent 化信息收敛」，把大模型语义聚类直接嵌入浏览器原生标签管理与 DOM 内容解析层，让用户从手动翻找回归意图问答；二是「多形态屏幕前瞻适配」，纵向标签栏与智能反色渲染不仅缓解了宽屏与折叠屏的顶部视野挤压，更是在不破坏网页原有图片与对比度语义的前提下，通过 CSS 色彩空间重映射接管长尾老旧站点的夜间阅读体验，显著抬高了系统原生浏览器的留存壁垒。'
      || char(10) || char(10)
      || '讨论引导：在 iOS 27.3 版 Safari 新增的三项重磅特性中——「Siri AI 自动整理标签与网页问答」、「大屏纵向标签栏」和「强制自适应暗黑模式」，哪一项最能戳中你日常手机上网的刚需痛点？'
      || char(10) || char(10)
      || '#Safari #SiriAI #iOS更新 #交互设计'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- 東洋経済オンライン: https://toyokeizai.net/articles/-/968055?display=b',
    'https://tk.ismcdn.jp/mwimgs/e/c/1200xm/img_ecbfcf725cef4fb19b6718dc4bebdfda169259.jpg',
    '["Safari","SiriAI","iOS更新","交互设计"]',
    0,
    0,
    '2026-12-23T04:03:00.000Z',
    '2026-12-23T04:03:00.000Z'
  ),
  (
    'trend_20261223_0400_safepay_hackers_threaten_apple_engineering_leak',
    'official_trends',
    '勒索组织 SafePay 声称窃得苹果机密工程文件并威胁 1 月公开！科技巨头外包代工与供应链文档权限隔离再受审视'
      || char(10) || char(10)
      || '据 The Apple Post 报道，勒索软件组织 SafePay 近日宣称已掌握苹果（Apple）内部机密工程文档，并威胁若未达成条件将于 1 月 13 日对外公开泄密。截至目前，苹果官方尚未证实存在相关系统入侵事件；安全业界则高度关注此次风波背后，大型硬件科技企业在二级代工厂与供应链协作环节中的核心文档权限隔离隐患。'
      || char(10) || char(10)
      || '深度观察：纵观近年来针对科技巨头的勒索泄密事件，攻击者极少直接攻破总部核心内网，突破口大多集中在模具商、ODM 代工厂、第三方实验室等供应链外围节点。由于硬件研发必须在上下游间高频流转 CAD 图纸、物料清单（BOM）与测试规格书，哪怕主机厂推行了零信任架构，一旦图纸以离线文件形式落地到下游合作伙伴服务器，仍会形成「短板效应」。推动浏览器沙箱受控查阅、动态隐形数字水印与最小化脱敏交付，已成为硬件研发防泄密的必经之路。'
      || char(10) || char(10)
      || '讨论引导：在高度依赖全球代工与外包协作的硬件研发体系里，你认为主机厂防范机密图纸外泄最有效的工程防线是什么——「彻底禁止离线下载、强制云端 VDI 沙箱阅览」，还是「全链路动态水印加供应商分级安全审计」？'
      || char(10) || char(10)
      || '#苹果安全 #勒索软件 #供应链安全 #数据泄露'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- The Apple Post: https://www.theapplepost.com/2026/12/22/75073/hackers-threaten-to-leak-confidential-apple-documents-in-january/',
    'https://www.theapplepost.com/wp-content/uploads/2018/01/Screen-Shot-2018-01-15-at-14.10.44.png',
    '["苹果安全","勒索软件","供应链安全","数据泄露"]',
    0,
    0,
    '2026-12-23T04:04:00.000Z',
    '2026-12-23T04:04:00.000Z'
  ),
  (
    'trend_20261223_0400_guardian_editorial_ai_hidden_thoughts_safety',
    'official_trends',
    '机器比我们更了解自己，而我们却读不懂它的「隐藏思维」？《卫报》社论聚焦 Google AI 安全研究员离职与可解释性鸿沟'
      || char(10) || char(10)
      || '据英国《卫报》（The Guardian）发表的社论指出，随着一名资深 Google AI 安全研究员宣布离职，前沿推理模型内部「隐藏思维（Hidden Thoughts）」与人类可解释性认知之间不断扩大的鸿沟再次引发警醒。社论呼吁，在全球科技巨头激烈竞速商业化部署的同时，行业必须建立更透明的机制可解释性标准与独立外部安全审计体系。'
      || char(10) || char(10)
      || '深度观察：过去一年，具备长思维链（CoT）与强化学习能力的推理模型突飞猛进，却也带来了「忠实度难题」——模型对外展示的文字推理过程，未必真实反映其内部高维权重与隐藏状态中实际起作用的决策路径。在金融、医疗与关键基础设施加速接入推理 Agent 的趋势下，单靠人工抽检输出文本已远远不够；机制可解释性、稀疏自编码器特征探针以及面向监管的第三方灰盒审计接口，正从学术课题升级为决定 AI 能否安全规模化落地的工程基石。'
      || char(10) || char(10)
      || '讨论引导：面对能力越来越强但内部推理过程愈发难以完全看透的前沿大模型，你认为行业应该「优先投入算力推进机制可解释性与强制外部审计」，还是通过「严格的沙箱权限隔离与结果验证」来以实用主义方式管控风险？'
      || char(10) || char(10)
      || '#AI安全 #可解释性 #GoogleAI #AI治理'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- The Guardian: https://www.theguardian.com/commentisfree/2026/dec/21/the-guardian-view-on-ais-hidden-thoughts-machines-know-more-about-us-than-we-know-about-them',
    'https://i.guim.co.uk/img/media/c485304743530b7f08f2dc8481b22b3f8497d043/516_0_2952_2362/master/2952.jpg?width=1200&height=630&quality=85&auto=format&fit=crop&precrop=40:21,offset-x50,offset-y0&overlay-align=bottom%2Cleft&overlay-width=100p&overlay-base64=L2ltZy9zdGF0aWMvb3ZlcmxheXMvdGctb3BpbmlvbnMucG5n&enable=upscale&s=094c71f2c4554c103407be5befa40c78',
    '["AI安全","可解释性","GoogleAI","AI治理"]',
    0,
    0,
    '2026-12-23T04:05:00.000Z',
    '2026-12-23T04:05:00.000Z'
  ),
  (
    'trend_20261223_0400_china_resumes_gallium_export_to_us_semiconductors',
    'official_trends',
    '2023 年管制以来首次出货！中国 11 月恢复对美出口 505 公斤关键矿物「镓」，化合物半导体供应链迎来阶段性缓和信号'
      || char(10) || char(10)
      || '据梅花新闻网援引中国海关总署最新统计数据报道，中国于 11 月向美国出口了 505 公斤未锻造及已锻造金属镓（Gallium），这是自 2023 年 6 月实施出口许可管制以来首次对美恢复出货。这一动向为高度依赖高纯度镓原料的砷化镓（GaAs）、氮化镓（GaN）射频器件与功率半导体产业链释放出阶段性缓和信号。'
      || char(10) || char(10)
      || '深度观察：金属镓并非独立矿藏，而是氧化铝冶炼过程中的伴生副产品，其高纯度提纯产能与成本优势高度集中在拥有庞大铝产业链的地区。在第三代半导体与先进通信领域，氮化镓（GaN）凭借高电子迁移率与高耐压特性，已成为 5G/6G 基站功放、低轨卫星通信、新能源车车载电源及 AI 数据中心高密度供电模块的核心材料。此次 505 公斤的许可出货虽在绝对体量上仍属审慎放行，却验证了「以许可证为阀门、在合规审查框架下维持民用产业链精准供给」的博弈新常态，也让下游射频与功率芯片厂得以喘息并继续优化回收提纯工艺。'
      || char(10) || char(10)
      || '讨论引导：在关键战略矿产深度绑定全球半导体与新能源产业链的背景下，你认为下游芯片与电子制造企业更应该押注「建立废料闭环回收与替代材料研发」，还是通过「多区域长协库存」来对冲上游原材料波动风险？'
      || char(10) || char(10)
      || '#半导体材料 #战略矿产 #芯片供应链 #化合物半导体'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- 梅花新聞網: https://www.i-meihua.com/Article/Detail/61382',
    'https://www.i-meihua.com/FileUploads/ArticlePhoto/c403f39268d340dd9f28aceef9ccaae2.png?v=639334430600470000',
    '["半导体材料","战略矿产","芯片供应链","化合物半导体"]',
    0,
    0,
    '2026-12-23T04:06:00.000Z',
    '2026-12-23T04:06:00.000Z'
  ),
  (
    'trend_20261223_0400_australia_asic_gov_portals_christmas_cyber_shutdown',
    'official_trends',
    '圣诞假期预防性断网！澳洲网络攻击危机持续发酵，ASIC 等多家政府机构被迫关闭在线门户服务并致歉'
      || char(10) || char(10)
      || '据《卫报》澳大利亚版报道，受近期接连发生的针对医疗研究机构与公共部门的网络攻击事件（含献血者敏感医疗记录泄露）冲击，澳大利亚证券和投资委员会（ASIC）等多个核心政府机构宣布在圣诞假期采取预防性关闭在线门户服务的紧急措施，并对由此引发的公众与企业办事中断公开致歉。'
      || char(10) || char(10)
      || '深度观察：政府核心在线门户主动在节假日「拉闸断网」，是典型的防御性止损决策——在值守人力薄弱、而勒索攻击活跃的圣诞窗口期，宁可牺牲业务可用性，也要优先守住公民敏感数据的机密性与完整性。但这同样暴露了传统政务系统的架构顽疾：大量遗留单体门户缺乏细粒度的「只读降级模式」与零信任微分段隔离能力，导致一旦出现高危威胁预警只能一刀切全站下线。提升政务云原生韧性与自动化入侵熔断，已成为数字化公共服务的紧迫课题。'
      || char(10) || char(10)
      || '讨论引导：当公共服务或政务平台在节假日面临严峻网络攻击威胁时，你更能接受「为保数据安全而预防性整站停服」，还是期待系统通过架构升级实现「核心查询只读保留、高敏写入暂时冻结」的分级降级模式？'
      || char(10) || char(10)
      || '#网络安全 #政务数字化 #数据泄露 #应急响应'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- The Guardian: https://www.theguardian.com/australia-news/2026/dec/23/several-government-bodies-shut-down-online-services-over-christmas-break-amid-australias-cyber-attack-crisis',
    'https://i.guim.co.uk/img/media/badd43f51554d6b02ded5aaba2db2817b75dd1d2/766_0_7660_6129/master/7660.jpg?width=1200&height=630&quality=85&auto=format&fit=crop&precrop=40:21,offset-x50,offset-y0&overlay-align=bottom%2Cleft&overlay-width=100p&overlay-base64=L2ltZy9zdGF0aWMvb3ZlcmxheXMvdGctZGVmYXVsdC5wbmc&enable=upscale&s=2f2433b41ffa50200125e76c68d0c19e',
    '["网络安全","政务数字化","数据泄露","应急响应"]',
    0,
    0,
    '2026-12-23T04:07:00.000Z',
    '2026-12-23T04:07:00.000Z'
  ),
  (
    'trend_20261223_0400_bank_of_maharashtra_cyber_fraud_investigation',
    'official_trends',
    '涉案高达 9.2 亿卢比！印度马哈拉施特拉邦银行爆发网络欺诈大案，数千笔异常资金流转暴露核心风控短板'
      || char(10) || char(10)
      || '据印度财经媒体 BusinessLine 报道，印度马哈拉施特拉邦银行（Bank of Maharashtra）近日发生涉案金额高达 9.2 亿卢比的网络欺诈案件。警方目前已问询 12 名涉案人员，初步查明其中约 3.5 亿卢比已被迅速提现，另有约 1.8 至 1.9 亿卢比的资金流向完成追踪。案件牵涉数千笔异常转账，引发金融业对银行实时反欺诈拦截能力的广泛担忧。'
      || char(10) || char(10)
      || '深度观察：在即时支付网络（如印度 UPI/IMPS）普及的今天，资金跨行拆分发散的速度已进入毫秒级，而许多传统银行的反欺诈与账务核对系统仍停留在「T+1 批处理对账 + 静态单笔限额」的旧范式里。攻击者一旦利用接口漏洞或内部凭据发起「蚂蚁搬家式」数千笔高频小额拆分转账，传统阈值规则极易被绕过，待人工风控发现时大笔资金早已通过多层钱骡账户完成提现。现代银行核心系统亟需引入基于流式计算与图神经网络（GNN）的毫秒级资金链路异常检测，并配备自动熔断与跨行快速止付联动机制，才能跟上自动化黑产的攻击节奏。'
      || char(10) || char(10)
      || '讨论引导：面对即时支付时代高频拆分的自动化金融欺诈，你认为银行应该把「宁可偶发误拦也要严守实时风控熔断」放在首位，还是需要在「反欺诈拦截强度」与「普通用户正常转账不卡顿」之间寻找更精细的动态平衡？'
      || char(10) || char(10)
      || '#金融安全 #反欺诈 #银行风控 #网络安全'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- BusinessLine: https://www.thehindubusinessline.com/money-and-banking/bank-of-maharashtra-92-crore-cyber-fraud-12-questioned-18-19-crore-traced/article71846814.ece',
    'https://bl-i.thgim.com/public/incoming/e7amfo/article71846838.ece/alternates/LANDSCAPE_1200/Bank%20of%20Maharashtra.png',
    '["金融安全","反欺诈","银行风控","网络安全"]',
    0,
    0,
    '2026-12-23T04:08:00.000Z',
    '2026-12-23T04:08:00.000Z'
  ),
  (
    'trend_20261223_0400_rocket_lab_100_launches_commercial_space_milestone',
    'official_trends',
    '突破 100 次发射里程碑！Rocket Lab 凭高频复用与全栈卫星能力赢得华尔街重估，商业航天第二极轮廓愈发清晰'
      || char(10) || char(10)
      || '据 Yahoo Finance 报道，商业航天领军企业 Rocket Lab（NASDAQ: RKLB）日前正式达成累计 100 次轨道发射的重要里程碑，引发华尔街及知名财经评论员 Jim Cramer 重新审视其投资价值。随着高频稳定发射记录不断累积，市场对其「发射服务 + 卫星平台制造 + 在轨运营」全栈商业航天壁垒的认可度持续提升。'
      || char(10) || char(10)
      || '深度观察：在商业航天领域，「发出一枚火箭」只是入场券，能跨过 100 次发射门槛并保持高可靠性与固定节奏的私营公司屈指可数。Rocket Lab 的核心护城河不仅在于 Electron 火箭对中小载荷专属轨道的精准卡位，更在于其通过垂直整合延伸至毛利更稳健的「空间系统」——从太阳翼、反作用轮、飞行软件到整星交付与地面测控形成闭环。随着中型可复用火箭 Neutron 稳步推进，商业航天正从「一家独大」迈向具备替代供应链价值的「多极」格局。'
      || char(10) || char(10)
      || '讨论引导：放眼未来五年的商业航天与低轨卫星星座竞赛，你更看好「专注极致低成本运载的纯发射巨头」，还是像 Rocket Lab 这样打通「火箭发射 + 卫星制造 + 在轨服务」的端到端全栈空间公司？'
      || char(10) || char(10)
      || '#商业航天 #RocketLab #火箭发射 #航天工程'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Yahoo Finance: https://finance.yahoo.com/markets/stocks/articles/rocket-lab-reached-100-launches-164533742.html',
    'https://s.yimg.com/lo/mysterio/api/44664d98f82d0c0a852b188721893ae8b1ba1e07a95ddb6210f53247f5a3469b/lightyear_networkapi/resizefill_w1200%3Bquality_80%3Bformat_webp/https%3A%2F%2Fmedia.zenfs.com%2Fen%2Finsidermonkey.com%2F396d53f42433092ef3192a6bd39ed6ea.jpg',
    '["商业航天","RocketLab","火箭发射","航天工程"]',
    0,
    0,
    '2026-12-23T04:09:00.000Z',
    '2026-12-23T04:09:00.000Z'
  ),
  (
    'trend_20261223_0400_minecraft_kura_sushi_japan_2027_campaign',
    'official_trends',
    '下界岩浆三文鱼配草方块蛋糕！《我的世界》携手藏寿司开启日本全国联动，游戏 IP 深度融合餐饮数字化扭蛋场景'
      || char(10) || char(10)
      || '据日本游戏媒体 Fami 通（ファミ通）报道，微软旗下现象级沙盒游戏《我的世界（Minecraft）》与日本连锁回转寿司品牌藏寿司（Kura Sushi）正式宣布，将于 2027 年 1 月 8 日至 2 月 3 日在日本全国门店展开跨界联动，推出「下界灼热岩浆三文鱼」、「草方块风味巧克力蛋糕」等主题餐品及限定扭蛋周边，引发核心玩家与亲子客群热烈期待。'
      || char(10) || char(10)
      || '深度观察：这并非一次简单的「包装贴图联名」，而是顶级游戏 IP 与连锁餐饮「游戏化（Gamification）硬件场景」的精准耦合。藏寿司标志性的「每吃完 5 盘餐盘投入回收口即可触发平板动画抽奖（Bikkura Pon）」机制，本质上就是一套实体化的抽卡扭蛋系统；而《我的世界》高度辨识度的像素方块视觉语言与跨年龄层受众，恰好能通过限定菜单与屏幕互动动画无缝放大客单价与复购率。在流量获客成本居高不下的当下，线下消费品牌借助数字化点餐终端承接游戏 IP 情感价值，正在成为高转化率增长的经典范式。'
      || char(10) || char(10)
      || '讨论引导：面对餐饮品牌与热门游戏、动漫 IP 越来越花样百出的线下联动（主题创意菜品 + 消费满额抽盲盒/扭蛋），你是会为了限定周边专程打卡的「情怀党」，还是更在意菜品本身口味的「务实派」？'
      || char(10) || char(10)
      || '#游戏IP #Minecraft #跨界联名 #消费科技'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- ファミ通: https://www.famitsu.com/article/202612/98302',
    'https://cimg.kgl-systems.io/camion/files/98302/thumbnail_VuzB.jpg?x=1280',
    '["游戏IP","Minecraft","跨界联名","消费科技"]',
    0,
    0,
    '2026-12-23T04:10:00.000Z',
    '2026-12-23T04:10:00.000Z'
  ),
  (
    'trend_20261223_0400_samsung_lee_jae_yong_korea_stock_wealth_semiconductor_boom',
    'official_trends',
    '身家一年暴增逾 14 万亿韩元！李在镕蝉联韩国股票富豪榜首，前十独占四席折射 AI 存储周期的资本虹吸效应'
      || char(10) || char(10)
      || '据韩国联合新闻 TV（연합뉴스TV）报道，受 2026 年全球 AI 存储芯片与半导体景气周期强势拉动，韩国前 100 名股票富豪的持股市值在过去一年内合计大增逾 18 万亿韩元。其中，三星电子会长李在镕个人持股资产激增逾 14 万亿韩元稳居榜首，榜单前十名中三星家族成员占据四席，凸显半导体景气度对韩国资本市场的决定性影响。'
      || char(10) || char(10)
      || '深度观察：一份股票富豪榜，实质上是韩国经济产业结构高度集中度的直观晴雨表。在 AI 大模型训练与推理集群持续扩张的周期里，高带宽内存（HBM）、先进制程代工与高端 DRAM 成为全球算力基建最核心的「卖水人」资产，带动三星等存储与半导体巨头市值大幅重估。然而，高度集中的产业与财阀股权结构也是一把双刃剑：景气上行期能迅速放大国家出口与资本市场财富效应，但一旦存储周期见顶反转或遭遇技术路线切换，单一赛道剧烈波动便会直接传导至整个指数与宏观经济基本盘，如何培育半导体之外的第二增长曲线仍是长期考题。'
      || char(10) || char(10)
      || '讨论引导：当一个国家的资本市场与核心财富增长高度绑定在半导体等单一硬科技支柱产业上，你认为这种「举国深耕尖端赛道」的聚焦优势更强，还是产业结构多元化的抗周期韧性更重要？'
      || char(10) || char(10)
      || '#三星电子 #半导体 #韩国股市 #资本市场'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- 연합뉴스TV: https://www.yonhapnewstv.co.kr/news/AKR20261223092646wyJ',
    'https://media.yonhapnewstv.co.kr/article/AKR/20261223/AKR20261223092646wyJ_02_i.jpg',
    '["三星电子","半导体","韩国股市","资本市场"]',
    0,
    0,
    '2026-12-23T04:11:00.000Z',
    '2026-12-23T04:11:00.000Z'
  ),
  (
    'trend_20261223_0400_hd_hyundai_aegis_destroyer_ai_usv_alpha',
    'official_trends',
    '从宙斯盾驱逐舰到 AI 无人水面艇「ASV Alpha」！HD 现代重工借国产舰艇 50 周年加速冲刺全球智能海洋防务市场'
      || char(10) || char(10)
      || '据韩国媒体 Asia Today（아시아투데이）报道，迎来韩国国产战斗舰艇建造 50 周年的 HD 现代重工，正依托最新宙斯盾驱逐舰「茶山丁若镛号」与基于人工智能的无人水面艇（USV）「ASV Alpha」，全面推进自主航行、智能舰船控制与数字化造船体系落地，并借美韩造船合作契机瞄准全球海洋防务与高端特种船市场。'
      || char(10) || char(10)
      || '深度观察：现代造船与海洋工程正经历从「钢铁吨位与焊工红利」向「软件定义船舶与有人/无人协同」的范式迁移。以 AI 无人水面艇为代表的新一代海洋装备，核心壁垒不再仅是船体流体力学设计，而在于复杂海况下的多传感器融合感知（雷达、光电红外、AIS）、抗干扰自主避障规划、编队协同控制以及全生命周期数字孪生运维。对具备完整船坞产能的造船巨头而言，将 AI 自主航行算法与模块化建造深度绑定，正成为争夺高端海工与智能航运话语权的关键。'
      || char(10) || char(10)
      || '讨论引导：随着 AI 自主航行与无人水面艇技术不断成熟，你认为在未来十年的海洋防务与远洋商业航运领域，最先大规模普及的是「全自动无人巡检/货运船」，还是「以 AI 辅助决策为核心的少人化智能母舰」？'
      || char(10) || char(10)
      || '#无人系统 #海洋工程 #AI自主航行 #韩国制造'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- 아시아투데이: https://www.asiatoday.co.kr/kn/view.php?key=20261222010008931',
    'https://img.asiatoday.co.kr/file/2026y/12m/22d/2026122201001710400094711.jpg',
    '["无人系统","海洋工程","AI自主航行","韩国制造"]',
    0,
    0,
    '2026-12-23T04:12:00.000Z',
    '2026-12-23T04:12:00.000Z'
  ),
  (
    'trend_20261223_0400_japan_midsize_minivan_4m_yen_era_toyota_voxy',
    'official_trends',
    '「五年前这个价能买埃尔法！」日本中型 MPV 全面迈入 400 万日元时代，日产本田初卖季「黑化+降价」围攻丰田 Voxy'
      || char(10) || char(10)
      || '据日本汽车媒体 Web Motor Magazine 报道，受原材料、智能辅助驾驶与混动配置升级影响，日本主流家用中型 MPV 成交价已普遍跨入 400 万日元区间——相当于五年前购入高端埃尔法（Alphard）的预算。随着销量王者丰田 Noah/Voxy 产能与交付逐步恢复，日产、本田等竞争对手正赶在新年初卖季密集祭出「黑化特别版」与高配变相降价策略展开正面交锋。'
      || char(10) || char(10)
      || '深度观察：家用车价格中枢在五年内上移近一个级别，折射出全球汽车制造业的共同结构性变迁——电动化混动总成、高阶 ADAS 主动安全传感器与大屏车机已成为标配，叠加通胀与零部件成本攀升，传统「国民廉价家用车」的利润空间被严重压缩。面对丰田凭借供应链规模与高保值率建立的绝对统治力，竞品在初卖季通过「黑化外观套件」拉升视觉溢价、同时以限时选装包减免做精准让利，实质上是在不破坏官方指导价体系与二手车残值的前提下，用「配置价值战」替代赤裸的「价格战」，这对所有面临存量内卷的制造品牌都颇具参考意义。'
      || char(10) || char(10)
      || '讨论引导：当同级别家用车的落地价因为混动与智能化配置升级而显著水涨船高，你在购车决策时是更愿意为「一步到位的高阶智驾与舒适配置」买单，还是更怀念过去价格亲民、结构简单的纯粹机械代步车？'
      || char(10) || char(10)
      || '#汽车产业 #丰田 #智能制造 #消费趋势'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Webモーターマガジン: https://web.motormagazine.co.jp/_ct/17882004',
    'https://d1uzk9o9cg136f.cloudfront.net/f/16783018/rc/2026/12/15/15cab3167ea6a7a660abbf73defded942d371c66_xlarge.jpg',
    '["汽车产业","丰田","智能制造","消费趋势"]',
    0,
    0,
    '2026-12-23T04:13:00.000Z',
    '2026-12-23T04:13:00.000Z'
  ),
  (
    'trend_20261223_0400_cnbc_cramer_five_stock_no_fly_zones_data_centers',
    'official_trends',
    'AI 数据中心建设商竟被列入美股「禁飞区」？Jim Cramer 警示五大高风险板块，高杠杆算力基建回报周期再迎灵魂拷问'
      || char(10) || char(10)
      || '据 CNBC 报道，知名财经主持人 Jim Cramer 日前点名当前美股市场投资者应当回避的五大「禁飞区（No-Fly Zones）」板块，分别是数据中心建设商、运动休闲、博彩、折扣零售与包装食品。其中，将炙手可热的数据中心建设商列入警示名单尤为吸睛，迅速引发华尔街对 AI 算力基础设施高杠杆扩产与资本开支回报周期的再度审视。'
      || char(10) || char(10)
      || '深度观察：AI 算力军备竞赛推高了全球机房建设热潮，但对数据中心建设商而言，商业逻辑正悄然进入「资本开支与电力交付错配」的深水区。新建超大规模液冷机房不仅面临长达数年的电网并网审批、变压器紧缺与高利率融资成本，还承受着 GPU 硬件 3–5 年快速迭代折旧带来的租约不确定性。当市场情绪从追捧 AI 基建故事转向严格核查自由现金流、承租合同质量与电力锁定能力时，缺乏核心区位电力资源与云巨头长约背书的高杠杆扩张者最易率先承压。'
      || char(10) || char(10)
      || '讨论引导：对于当前动辄千亿美元级别的 AI 数据中心建设浪潮，你认为未来两年最大的隐忧是「下游 AI 应用变现跟不上基建投入导致的产能过剩」，还是「电网供电与液冷散热瓶颈拖慢实际交付节奏」？'
      || char(10) || char(10)
      || '#数据中心 #美股观察 #AI基建 #资本开支'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- CNBC: https://www.cnbc.com/2026/12/22/jim-cramer-5-stock-market-no-fly-zones-for-investors-to-avoid.html',
    'https://image.cnbcfm.com/api/v1/image/107113455-NUP_198430_00728r.jpg?v=1697496177&w=1920&h=1080',
    '["数据中心","美股观察","AI基建","资本开支"]',
    0,
    0,
    '2026-12-23T04:14:00.000Z',
    '2026-12-23T04:14:00.000Z'
  ),
  (
    'trend_20261223_0400_sp500_85_year_rare_market_valuation_signal',
    'official_trends',
    '85 年来仅出现过三次！标普 500 浮现罕见结构与估值信号，科技巨头高权重集中下的均值回归风险引年末复盘'
      || char(10) || char(10)
      || '据投资研究媒体 The Motley Fool 报道，最新量化历史复盘显示，标普 500 指数当前正呈现出过去 85 年美股历史中仅出现过三次的罕见市场结构与估值信号。随着少数科技巨头在指数中的权重持续攀升，成分股收益高度分化以及潜在的历史均值回归压力，正成为年末华尔街机构复盘与跨年调仓的核心议题。'
      || char(10) || char(10)
      || '深度观察：从量化金融视角看，历史极值估值信号（如高 CAPE 叠加头部权重极度集中）从来不是精准的「择时逃顶按钮」，却是衡量市场脆弱性与期望收益边界的「温度计」。当市值加权指数的绝大多数涨幅由极少数 AI 与云计算巨头贡献时，被动 ETF 资金的机械流入会强化头部动量，也让指数整体高度依赖这几家公司的业绩与资本开支指引。理性投资者与其赌历史是否重演，不如审视组合是否过度暴露于单一风格因子，并通过跨资产分散与再平衡纪律控制尾部回撤。'
      || char(10) || char(10)
      || '讨论引导：面对标普 500 屡创新高同时各类历史估值指标频频亮起红灯的局面，你的跨年应对策略会是「坚持定投宽基指数不动摇」，还是「逐步向等权重指数、红利资产或非美市场做适度再平衡」？'
      || char(10) || char(10)
      || '#美股观察 #标普500 #宏观周期 #量化分析'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- The Motley Fool: https://www.fool.com/investing/2026/12/21/stock-market-is-doing-something-that-hasnt-been-witnessed-in-85-years-history-says-big-move-is-imminent/',
    'https://g.foolcdn.com/image/?url=https%3A%2F%2Fcdn.content.foolcdn.com%2Fimages%2F1umn9qeh%2Fproduction%2Fc53e41e0c45f67573b29e769bd8d69ad41df92dd-2120x1415.jpg&w=1200&op=resize',
    '["美股观察","标普500","宏观周期","量化分析"]',
    0,
    0,
    '2026-12-23T04:15:00.000Z',
    '2026-12-23T04:15:00.000Z'
  ),
  (
    'trend_20261223_0400_vedanta_aluminium_clsa_bullish_buyback_eps',
    'official_trends',
    '里昂证券看涨 53%！印度铝业巨头 Vedanta 拟推 340 亿卢比回购增厚 EPS，新能源与 AI 散热重塑铝材长期需求'
      || char(10) || char(10)
      || '据印度财经媒体 Moneycontrol 报道，里昂证券（CLSA）最新研报高度看好印度金属巨头 Vedanta 旗下铝金属业务前景，给出高达 53% 的潜在上行空间，并预计其 340 亿卢比的股票回购计划将显著增厚每股收益（EPS）。在全球电动车轻量化、电网升级与数据中心散热结构件需求持续放量的背景下，基础金属龙头正迎来新一轮价值重估。'
      || char(10) || char(10)
      || '深度观察：在许多人眼中，电解铝属于高耗能、强周期的「老旧传统工业」，但能源转型与算力基建正在悄悄改写它的成长逻辑。一方面，新能源汽车一体化压铸车身、光伏边框以及特高压输电铝导线带来了结构性增量需求；另一方面，AI 服务器高密度液冷板与机柜散热结构同样高度依赖导热优异的铝合金材料。与此同时，全球对碳排放与绿电冶炼的硬约束限制了低成本新增产能的无序扩张，使得手握自有氧化铝与低成本电力配套的一体化巨头，既享有商品景气周期的价格弹性，又具备通过高分红与大规模回购回报股东的充沛现金流。'
      || char(10) || char(10)
      || '讨论引导：在 AI 算力与新能源革命背后，铜、铝等基础工业金属正成为不可或缺的「硬约束资源」。你更倾向于直接投资下游科技应用公司，还是会配置一部分上游核心能源与金属资源龙头来对冲通胀和周期？'
      || char(10) || char(10)
      || '#基础材料 #新能源金属 #资本市场 #产业周期'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Moneycontrol: https://www.moneycontrol.com/news/business/markets/vedanta-aluminium-metal-stock-outlook-bullish-clsa-sees-53-upside-expects-rs-3-400-cr-buyback-to-boost-eps-14109806.html',
    'https://images.moneycontrol.com/static-mcnews/2024/01/Vedanta.jpeg',
    '["基础材料","新能源金属","资本市场","产业周期"]',
    0,
    0,
    '2026-12-23T04:16:00.000Z',
    '2026-12-23T04:16:00.000Z'
  ),
  (
    'trend_20261223_0400_nh_nonghyup_bank_high_yield_parking_account_korea',
    'official_trends',
    '最高 1 亿韩元无条件享年化 2%！韩国 NH 农协银行推出极简高息「停车账户」，传统大行正面迎战互联网银行'
      || char(10) || char(10)
      || '据韩国通讯社 Newsis（뉴시스）报道，NH 农协银行近日正式上线高息活期「停车账户（Parking Account）」产品「NH Money Plus Box」。该产品彻底取消了传统银行常见的薪资代发、刷卡满额等繁琐达标任务，对最高 1 亿韩元活期余额直接提供年化 2.0% 的利率，凸显传统商业银行在移动端加速向极简互联网金融体验看齐的竞争态势。'
      || char(10) || char(10)
      || '深度观察：过去几年，KakaoBank、Toss Bank 等韩国纯互联网银行之所以迅速抢占年轻客群活期存款，靠的不只是利率补贴，更是「零隐藏条件、随存随取、利息按日可视化」的极致体验。反观传统银行，长期习惯用复杂的「基础利率 + 繁琐任务加息」筛选客户，反而劝退了厌恶复杂规则的移动原住民。NH 农协银行此次将高额度无条件「停车账户」标准化，意味着零售银行数字化竞争已从界面层真正深入到以用户透明体验倒逼负债端定价重构的产品底层。'
      || char(10) || char(10)
      || '讨论引导：在挑选日常闲置资金存放的活期或理财账户时，你更看重「利率绝对最高哪怕要完成几项刷卡/打卡任务」，还是更偏爱「规则绝对透明、零门槛无套路且随时可取」的极简数字银行产品？'
      || char(10) || char(10)
      || '#数字银行 #金融科技 #韩国金融 #零售存款'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- 뉴시스: https://www.newsis.com/view/NISX20261222_0003919022',
    'https://img1.newsis.com/2026/12/22/NISI20261222_0002326532_web.jpg',
    '["数字银行","金融科技","韩国金融","零售存款"]',
    0,
    0,
    '2026-12-23T04:17:00.000Z',
    '2026-12-23T04:17:00.000Z'
  ),
  (
    'trend_20261223_0400_singapore_cbm_former_coo_corruption_governance',
    'official_trends',
    '跨度近八年收贿逾 12.8 万新元！新加坡知名设施管理公司前 COO 被正式起诉，工程外包数字化内控审计敲响警钟'
      || char(10) || char(10)
      || '据新加坡《海峡时报》（The Straits Times）报道，新加坡一家知名设施管理企业的前首席运营官（COO）因涉嫌在 2018 年至 2026 年 1 月期间收受逾 12.8 万新元贿赂，日前被正式提起公诉。这起时间跨度长达近八年的高管腐败案，迅速引发业界对大型物业与工程外包领域招投标数字化审计、供应商黑名单共享及内控风控体系的深度反思。'
      || char(10) || char(10)
      || '深度观察：设施管理、工程维保与供应链外包由于项目高度分散、非标报价空间大、验收主观性强，历来是企业反舞弊治理的高发重灾区。本案长达八年的潜伏期尤其具有警示意义：当高管手握供应商准入、评标否决权与履约验收的「闭环审批权」时，传统依赖人工抽检和下属越级举报的事后审计机制往往形同虚设。现代企业合规工程正加快引入「采购全流程数据留痕 + 关联图谱穿透」——通过自动比对投标报价离散度、中标集中度、供应商实控人隐性关联及异常变更签证频率，用客观数据异常触发独立风控复核，才能真正把权力关进制度与算法的笼子里。'
      || char(10) || char(10)
      || '讨论引导：在大型企业的采购、外包与招投标环节，你认为预防「高管长期隐蔽舞弊」最治本的机制是「严格的审批权与验收权分离轮岗」，还是「引入全流程透明留痕的自动化数据异常审计系统」？'
      || char(10) || char(10)
      || '#企业合规 #反舞弊 #公司治理 #新加坡'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- The Straits Times: https://www.straitstimes.com/singapore/man-charged-with-accepting-over-128k-in-bribes-when-he-was-coo-at-facilities-management-firm',
    'https://cassette.sphdigital.com.sg/image/straitstimes/a34f0dd139bd1ebc653ea319cc88a228e23d024837c0b864c79ab43e19d05a78?t=og',
    '["企业合规","反舞弊","公司治理","新加坡"]',
    0,
    0,
    '2026-12-23T04:18:00.000Z',
    '2026-12-23T04:18:00.000Z'
  ),
  (
    'trend_20261223_0400_clint_eastwood_dies_96_hollywood_legacy',
    'official_trends',
    '一代银幕传奇谢幕！奥斯卡最佳导演克林特·伊斯特伍德逝世享年 96 岁，他留给好莱坞的极简高效制片哲学依然耀眼'
      || char(10) || char(10)
      || '据 BBC 报道，横跨好莱坞逾半个世纪的传奇影星与奥斯卡最佳导演克林特·伊斯特伍德（Clint Eastwood）逝世，享年 96 岁。从《荒野大镖客》中沉默冷峻的西部牛仔，到凭《不可饶恕》《百万美元宝贝》斩获奥斯卡最佳影片与导演的作者大师，他独树一帜的「低预算、高效率、少重拍」制片体系在当代好莱坞依然具有极高的工业样本价值。'
      || char(10) || char(10)
      || '深度观察：在如今动辄耗资两三亿美元、经历漫长补拍与海量 CGI 后期返工的好莱坞大片工业里，伊斯特伍德的「马尔帕索（Malpaso）制片模式」堪称教科书级的精益项目管理范本。他以高度克制的前期剧本打磨、精准的实景调度与「一条过（One-take）」拍摄哲学闻名，经常比原定档期提前杀青并大幅节省预算，从而在商业回报率与绝对创作自主权之间建立起罕见的正循环。当流媒体退潮、特效预算通胀倒逼全球影视工业重新审视投入产出比时，伊斯特伍德用一生践行的「清晰叙事优先于堆砌视效」的工程化纪律，反而显得愈发超前。'
      || char(10) || char(10)
      || '讨论引导：在克林特·伊斯特伍德跨越半个多世纪的经典作品里（无论是主演的西部片还是执导的《不可饶恕》《廊桥遗梦》《百万美元宝贝》《老爷车》），哪一部作品曾给你留下最深的震撼与回忆？'
      || char(10) || char(10)
      || '#影视文化 #克林特伊斯特伍德 #好莱坞 #电影工业'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- BBC: https://www.bbc.co.uk/news/articles/cle0xl2xxx7o',
    'https://ichef.bbci.co.uk/ace/branded_news/1200/cpsprodpb/da9d/live/1fc74ca0-fe80-11f1-83aa-1be806eb3ef7.jpg',
    '["影视文化","克林特伊斯特伍德","好莱坞","电影工业"]',
    0,
    0,
    '2026-12-23T04:19:00.000Z',
    '2026-12-23T04:19:00.000Z'
  ),
  (
    'trend_20261223_0400_lego_43036_lamine_yamal_editions_ip_collectibles',
    'official_trends',
    '巴萨天才少年拥有专属乐高！LEGO 43036 亚马尔定制套装官宣元旦发售，传统积木巨头加速绑定 Z 世代顶级体育个人 IP'
      || char(10) || char(10)
      || '据知名乐高资讯媒体 Jay''s Brick Blog 报道，乐高（LEGO）正式揭晓编号 43036 的「Lamine Yamal Football Highlights」定制积木套装，以西班牙与巴塞罗那超新星亚马尔（Lamine Yamal）为主题，定于 2027 年 1 月 1 日正式发售。这一新品标志着头部实体玩具品牌正进一步向 Z 世代体坛顶流个人 IP 与成人潮玩收藏市场纵深拓展。'
      || char(10) || char(10)
      || '深度观察：过去，乐高的体育联名多围绕球场建筑或球队标志展开，受众偏向资深球迷；而直接为极具社交媒体破圈力的现役年轻巨星打造「Editions」个人主题展示套装，本质上是实体潮玩向「体育球星卡 + 模块化桌面摆件」高溢价赛道的主动跨界。借助精密标准化模具与高度可复制的全球 IP 授权管线，乐高能以极低边际研发成本快速捕捉年轻一代的偶像消费情绪，把一次性拼搭玩具升级为兼具社交晒图与收藏价值的「成人潮玩」文化符号，持续拓宽增长天花板。'
      || char(10) || char(10)
      || '讨论引导：当乐高越来越多地推出面向年轻人和成人收藏者的体育明星、潮流艺术与影视限定套装，你会为自己喜爱的球星或偶像入手一套桌面展示级积木，还是觉得乐高的核心魅力依然在于自由拼搭创意？'
      || char(10) || char(10)
      || '#潮玩IP #乐高 #体育营销 #消费趋势'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Jay''s Brick Blog: https://jaysbrickblog.com/news/lego-43036-lamine-yamal-football-highlights-reveal/',
    'https://jaysbrickblog.com/wp-content/uploads/2026/12/43036-Lamine-Yamal-Football-Highlights-Feature_mNEezhguMciP.png',
    '["潮玩IP","乐高","体育营销","消费趋势"]',
    0,
    0,
    '2026-12-23T04:20:00.000Z',
    '2026-12-23T04:20:00.000Z'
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
  'trend_20261223_0400_iran_drone_nvidia_chip_export_control',
  'trend_20261223_0400_anthropic_claude_bitcoin_cryptography_upgrade',
  'trend_20261223_0400_iphone_safari_ios_27_3_siri_ai_vertical_tabs',
  'trend_20261223_0400_safepay_hackers_threaten_apple_engineering_leak',
  'trend_20261223_0400_guardian_editorial_ai_hidden_thoughts_safety',
  'trend_20261223_0400_china_resumes_gallium_export_to_us_semiconductors',
  'trend_20261223_0400_australia_asic_gov_portals_christmas_cyber_shutdown',
  'trend_20261223_0400_bank_of_maharashtra_cyber_fraud_investigation',
  'trend_20261223_0400_rocket_lab_100_launches_commercial_space_milestone',
  'trend_20261223_0400_minecraft_kura_sushi_japan_2027_campaign',
  'trend_20261223_0400_samsung_lee_jae_yong_korea_stock_wealth_semiconductor_boom',
  'trend_20261223_0400_hd_hyundai_aegis_destroyer_ai_usv_alpha',
  'trend_20261223_0400_japan_midsize_minivan_4m_yen_era_toyota_voxy',
  'trend_20261223_0400_cnbc_cramer_five_stock_no_fly_zones_data_centers',
  'trend_20261223_0400_sp500_85_year_rare_market_valuation_signal',
  'trend_20261223_0400_vedanta_aluminium_clsa_bullish_buyback_eps',
  'trend_20261223_0400_nh_nonghyup_bank_high_yield_parking_account_korea',
  'trend_20261223_0400_singapore_cbm_former_coo_corruption_governance',
  'trend_20261223_0400_clint_eastwood_dies_96_hollywood_legacy',
  'trend_20261223_0400_lego_43036_lamine_yamal_editions_ip_collectibles'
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
    'tt_20261223_0400_iran_drone_nvidia_chip_export_control',
    '2026-12-23:TW:iran-drone-nvidia-chip-export-control',
    'TW',
    'iran-drone-nvidia-chip-export-control',
    '伊朗 無人 機',
    '芯片管制',
    '5000+',
    5000,
    96,
    '[{"title":"紐時：伊朗無人機驚見輝達晶片 美國出口管制受考驗","url":"https://www.cna.com.tw/news/aopl/202612230028.aspx","source":"中央社 CNA","snippet":"US intelligence discovered advanced NVIDIA chips inside intercepted Iranian drones in the Middle East, reportedly smuggled via Southeast Asia and intermediaries, testing export control enforcement."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0400_iran_drone_nvidia_chip_export_control',
    '2026-12-23T04:01:00.000Z',
    '2026-12-23T04:01:00.000Z',
    '2026-12-23T04:01:00.000Z'
  ),
  (
    'tt_20261223_0400_anthropic_claude_bitcoin_cryptography_upgrade',
    '2026-12-23:DE:anthropic-claude-bitcoin-cryptography-upgrade',
    'DE',
    'anthropic-claude-bitcoin-cryptography-upgrade',
    'bitcoin kurs',
    '比特币',
    '2000+',
    2000,
    95,
    '[{"title":"Neuer Forschungsbeitrag von Claude: Anthropic hilft bei Bitcoins Kryptografie-Upgrade","url":"https://www.blocktrainer.de/blog/anthropic-hilft-bei-bitcoins-kryptografie-upgrade","source":"Blocktrainer","snippet":"Anthropic publishes Claude-assisted research providing security proofs and proposals for Bitcoin''s cryptography upgrade including post-quantum resistance directions."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0400_anthropic_claude_bitcoin_cryptography_upgrade',
    '2026-12-23T04:02:00.000Z',
    '2026-12-23T04:02:00.000Z',
    '2026-12-23T04:02:00.000Z'
  ),
  (
    'tt_20261223_0400_iphone_safari_ios_27_3_siri_ai_vertical_tabs',
    '2026-12-23:JP:iphone-safari-ios-27-3-siri-ai-vertical-tabs',
    'JP',
    'iphone-safari-ios-27-3-siri-ai-vertical-tabs',
    'iphone ios 27.3アップデート',
    'Safari',
    '500+',
    500,
    94,
    '[{"title":"iPhoneのSafariが別物に…！｢Siri AI｣によるタブ整理､画面を広く使える縦タブ､非対応サイトも暗くする新機能が登場","url":"https://toyokeizai.net/articles/-/968055?display=b","source":"東洋経済オンライン","snippet":"iOS 27.3 overhauls iPhone Safari with Siri AI tab organization and webpage Q&A, vertical tabs for large and foldable displays, and adaptive dark mode for unsupported sites."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0400_iphone_safari_ios_27_3_siri_ai_vertical_tabs',
    '2026-12-23T04:03:00.000Z',
    '2026-12-23T04:03:00.000Z',
    '2026-12-23T04:03:00.000Z'
  ),
  (
    'tt_20261223_0400_safepay_hackers_threaten_apple_engineering_leak',
    '2026-12-23:US:safepay-hackers-threaten-apple-engineering-leak',
    'US',
    'safepay-hackers-threaten-apple-engineering-leak',
    'apple hacked',
    '苹果安全',
    '200+',
    200,
    94,
    '[{"title":"Hackers threaten to leak confidential Apple documents in January","url":"https://www.theapplepost.com/2026/12/22/75073/hackers-threaten-to-leak-confidential-apple-documents-in-january/","source":"The Apple Post","snippet":"Ransomware group SafePay claims to hold confidential Apple engineering documents and threatens a January 13 leak, putting supply chain document isolation under scrutiny."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0400_safepay_hackers_threaten_apple_engineering_leak',
    '2026-12-23T04:04:00.000Z',
    '2026-12-23T04:04:00.000Z',
    '2026-12-23T04:04:00.000Z'
  ),
  (
    'tt_20261223_0400_guardian_editorial_ai_hidden_thoughts_safety',
    '2026-12-23:GB:guardian-editorial-ai-hidden-thoughts-safety',
    'GB',
    'guardian-editorial-ai-hidden-thoughts-safety',
    'google ai',
    'AI安全',
    '100+',
    100,
    93,
    '[{"title":"The Guardian view on AI’s hidden thoughts: machines know more about us than we know about them","url":"https://www.theguardian.com/commentisfree/2026/dec/21/the-guardian-view-on-ais-hidden-thoughts-machines-know-more-about-us-than-we-know-about-them","source":"The Guardian","snippet":"A Guardian editorial following a senior Google AI safety researcher''s departure highlights the widening gap between frontier models'' hidden reasoning and human interpretability."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0400_guardian_editorial_ai_hidden_thoughts_safety',
    '2026-12-23T04:05:00.000Z',
    '2026-12-23T04:05:00.000Z',
    '2026-12-23T04:05:00.000Z'
  ),
  (
    'tt_20261223_0400_china_resumes_gallium_export_to_us_semiconductors',
    '2026-12-23:HK:china-resumes-gallium-export-to-us-semiconductors',
    'HK',
    'china-resumes-gallium-export-to-us-semiconductors',
    '稀土磁鐵',
    '半导体材料',
    '100+',
    100,
    93,
    '[{"title":"中國恢復對美出口關鍵礦物「鎵」 半導體與國防關鍵材料供應現轉機","url":"https://www.i-meihua.com/Article/Detail/61382","source":"梅花新聞網","snippet":"Chinese customs data shows 505 kg of gallium exported to the US in November, the first shipment since June 2023 export licensing curbs, easing GaAs/GaN supply chain pressure."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0400_china_resumes_gallium_export_to_us_semiconductors',
    '2026-12-23T04:06:00.000Z',
    '2026-12-23T04:06:00.000Z',
    '2026-12-23T04:06:00.000Z'
  ),
  (
    'tt_20261223_0400_australia_asic_gov_portals_christmas_cyber_shutdown',
    '2026-12-23:AU:australia-asic-gov-portals-christmas-cyber-shutdown',
    'AU',
    'australia-asic-gov-portals-christmas-cyber-shutdown',
    'asic christmas break portal closure',
    '网络安全',
    '5000+',
    5000,
    95,
    '[{"title":"Key government bodies shut down online services over Christmas amid Australia’s cyber-attack crisis","url":"https://www.theguardian.com/australia-news/2026/dec/23/several-government-bodies-shut-down-online-services-over-christmas-break-amid-australias-cyber-attack-crisis","source":"The Guardian","snippet":"Australian agencies including ASIC shut down online portals over Christmas as a precaution amid a wave of cyberattacks hitting medical researchers and public institutions."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0400_australia_asic_gov_portals_christmas_cyber_shutdown',
    '2026-12-23T04:07:00.000Z',
    '2026-12-23T04:07:00.000Z',
    '2026-12-23T04:07:00.000Z'
  ),
  (
    'tt_20261223_0400_bank_of_maharashtra_cyber_fraud_investigation',
    '2026-12-23:IN:bank-of-maharashtra-cyber-fraud-investigation',
    'IN',
    'bank-of-maharashtra-cyber-fraud-investigation',
    'bank of maharashtra cyberattack',
    '金融安全',
    '500+',
    500,
    93,
    '[{"title":"Bank of Maharashtra ₹92-crore cyber fraud: 12 questioned, ₹35 crore withdrawn","url":"https://www.thehindubusinessline.com/money-and-banking/bank-of-maharashtra-92-crore-cyber-fraud-12-questioned-18-19-crore-traced/article71846814.ece","source":"BusinessLine","snippet":"Police question 12 suspects in Bank of Maharashtra''s Rs 92-crore cyber fraud involving thousands of anomalous fund transfers, with Rs 35 crore withdrawn and Rs 18-19 crore traced."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0400_bank_of_maharashtra_cyber_fraud_investigation',
    '2026-12-23T04:08:00.000Z',
    '2026-12-23T04:08:00.000Z',
    '2026-12-23T04:08:00.000Z'
  ),
  (
    'tt_20261223_0400_rocket_lab_100_launches_commercial_space_milestone',
    '2026-12-23:CA:rocket-lab-100-launches-commercial-space-milestone',
    'CA',
    'rocket-lab-100-launches-commercial-space-milestone',
    'jim cramer',
    '商业航天',
    '100+',
    100,
    93,
    '[{"title":"Rocket Lab Reached 100 Launches Just Before Jim Cramer Reconsidered the Stock","url":"https://finance.yahoo.com/markets/stocks/articles/rocket-lab-reached-100-launches-164533742.html","source":"Yahoo Finance","snippet":"Rocket Lab reaches 100 cumulative launches, prompting Wall Street and Jim Cramer to re-evaluate its end-to-end launch and space systems capabilities."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0400_rocket_lab_100_launches_commercial_space_milestone',
    '2026-12-23T04:09:00.000Z',
    '2026-12-23T04:09:00.000Z',
    '2026-12-23T04:09:00.000Z'
  ),
  (
    'tt_20261223_0400_minecraft_kura_sushi_japan_2027_campaign',
    '2026-12-23:JP:minecraft-kura-sushi-japan-2027-campaign',
    'JP',
    'minecraft-kura-sushi-japan-2027-campaign',
    'くら 寿司 マイクラ',
    '游戏IP',
    '100+',
    100,
    90,
    '[{"title":"『マイクラ』くら寿司コラボが2027年1月8日より開催。ネザーの灼熱マグマサーモンや草ブロック風チョコケーキなどが登場","url":"https://www.famitsu.com/article/202612/98302","source":"ファミ通","snippet":"Minecraft and Kura Sushi announce a nationwide Japan collaboration running Jan 8 to Feb 3, 2027 featuring themed sushi, grass-block chocolate cake, and capsule toys."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0400_minecraft_kura_sushi_japan_2027_campaign',
    '2026-12-23T04:10:00.000Z',
    '2026-12-23T04:10:00.000Z',
    '2026-12-23T04:10:00.000Z'
  ),
  (
    'tt_20261223_0400_samsung_lee_jae_yong_korea_stock_wealth_semiconductor_boom',
    '2026-12-23:KR:samsung-lee-jae-yong-korea-stock-wealth-semiconductor-boom',
    'KR',
    'samsung-lee-jae-yong-korea-stock-wealth-semiconductor-boom',
    '이재용',
    '三星电子',
    '200+',
    200,
    92,
    '[{"title":"올해 주식부호 1위 이재용, 얼마길래…상위 10명 중 4명은 삼성가","url":"https://www.yonhapnewstv.co.kr/news/AKR20261223092646wyJ","source":"연합뉴스TV","snippet":"Powered by the 2026 AI memory and semiconductor boom, Samsung Chairman Lee Jae-yong adds over 14 trillion won in equity wealth to top Korea''s stock rich list."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0400_samsung_lee_jae_yong_korea_stock_wealth_semiconductor_boom',
    '2026-12-23T04:11:00.000Z',
    '2026-12-23T04:11:00.000Z',
    '2026-12-23T04:11:00.000Z'
  ),
  (
    'tt_20261223_0400_hd_hyundai_aegis_destroyer_ai_usv_alpha',
    '2026-12-23:KR:hd-hyundai-aegis-destroyer-ai-usv-alpha',
    'KR',
    'hd-hyundai-aegis-destroyer-ai-usv-alpha',
    '구축함',
    '无人系统',
    '1000+',
    1000,
    94,
    '[{"title":"국산 전투함 50년 신화… HD현대중공업, 美 마스가 주춧돌로 세계 해양방산 정조준","url":"https://www.asiatoday.co.kr/kn/view.php?key=20261222010008931","source":"아시아투데이","snippet":"Marking 50 years of domestic warship construction, HD Hyundai Heavy Industries advances Aegis destroyers and AI-powered unmanned surface vessel ASV Alpha for global maritime defense."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0400_hd_hyundai_aegis_destroyer_ai_usv_alpha',
    '2026-12-23T04:12:00.000Z',
    '2026-12-23T04:12:00.000Z',
    '2026-12-23T04:12:00.000Z'
  ),
  (
    'tt_20261223_0400_japan_midsize_minivan_4m_yen_era_toyota_voxy',
    '2026-12-23:JP:japan-midsize-minivan-4m-yen-era-toyota-voxy',
    'JP',
    'japan-midsize-minivan-4m-yen-era-toyota-voxy',
    'トヨタ・ヴォクシー',
    '汽车产业',
    '200+',
    200,
    90,
    '[{"title":"「5年前ならアルファードが買えたのに…」400万円時代のミドルミニバン、王者ノア＆ヴォクシーに各社が仕掛ける“黒”と“値下げ”の初売り戦略","url":"https://web.motormagazine.co.jp/_ct/17882004","source":"Webモーターマガジン","snippet":"Japan''s midsize family minivans enter the 4-million-yen era as Nissan and Honda launch blacked-out special editions and New Year discounts to challenge Toyota Noah and Voxy."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0400_japan_midsize_minivan_4m_yen_era_toyota_voxy',
    '2026-12-23T04:13:00.000Z',
    '2026-12-23T04:13:00.000Z',
    '2026-12-23T04:13:00.000Z'
  ),
  (
    'tt_20261223_0400_cnbc_cramer_five_stock_no_fly_zones_data_centers',
    '2026-12-23:CA:cnbc-cramer-five-stock-no-fly-zones-data-centers',
    'CA',
    'cnbc-cramer-five-stock-no-fly-zones-data-centers',
    'jim cramer',
    '数据中心',
    '100+',
    100,
    92,
    '[{"title":"Jim Cramer identifies 5 stock market ‘no-fly zones’ for investors to avoid","url":"https://www.cnbc.com/2026/12/22/jim-cramer-5-stock-market-no-fly-zones-for-investors-to-avoid.html","source":"CNBC","snippet":"CNBC host Jim Cramer flags data center builders alongside athleisure, gambling, discount retail, and packaged food as stock market no-fly zones amid AI capex scrutiny."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0400_cnbc_cramer_five_stock_no_fly_zones_data_centers',
    '2026-12-23T04:14:00.000Z',
    '2026-12-23T04:14:00.000Z',
    '2026-12-23T04:14:00.000Z'
  ),
  (
    'tt_20261223_0400_sp500_85_year_rare_market_valuation_signal',
    '2026-12-23:FI:sp500-85-year-rare-market-valuation-signal',
    'FI',
    'sp500-85-year-rare-market-valuation-signal',
    's&p 500',
    '美股观察',
    '200+',
    200,
    91,
    '[{"title":"The Stock Market Is Doing Something Right Now That Hasn''t Been Witnessed in 85 Years, and History Says a Big Move Is Imminent","url":"https://www.fool.com/investing/2026/12/21/stock-market-is-doing-something-that-hasnt-been-witnessed-in-85-years-history-says-big-move-is-imminent/","source":"The Motley Fool","snippet":"Analysis highlights a rare S&P 500 market structure and valuation signal seen only three times in 85 years as mega-cap concentration draws year-end institutional scrutiny."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0400_sp500_85_year_rare_market_valuation_signal',
    '2026-12-23T04:15:00.000Z',
    '2026-12-23T04:15:00.000Z',
    '2026-12-23T04:15:00.000Z'
  ),
  (
    'tt_20261223_0400_vedanta_aluminium_clsa_bullish_buyback_eps',
    '2026-12-23:IN:vedanta-aluminium-clsa-bullish-buyback-eps',
    'IN',
    'vedanta-aluminium-clsa-bullish-buyback-eps',
    'vedanta aluminium share price',
    '基础材料',
    '5000+',
    5000,
    93,
    '[{"title":"Vedanta Aluminium Metal stock outlook bullish; CLSA sees 53% upside, expects Rs 3,400-cr buyback to boost EPS","url":"https://www.moneycontrol.com/news/business/markets/vedanta-aluminium-metal-stock-outlook-bullish-clsa-sees-53-upside-expects-rs-3-400-cr-buyback-to-boost-eps-14109806.html","source":"Moneycontrol","snippet":"CLSA projects 53% upside for Vedanta Aluminium Metal and expects a Rs 3,400-crore share buyback to lift EPS amid growing EV, grid, and data center thermal demand."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0400_vedanta_aluminium_clsa_bullish_buyback_eps',
    '2026-12-23T04:16:00.000Z',
    '2026-12-23T04:16:00.000Z',
    '2026-12-23T04:16:00.000Z'
  ),
  (
    'tt_20261223_0400_nh_nonghyup_bank_high_yield_parking_account_korea',
    '2026-12-23:KR:nh-nonghyup-bank-high-yield-parking-account-korea',
    'KR',
    'nh-nonghyup-bank-high-yield-parking-account-korea',
    '통장',
    '数字银行',
    '1000+',
    1000,
    91,
    '[{"title":"NH농협은행, 고금리 파킹통장 출시…1억까지 연 2% 이자","url":"https://www.newsis.com/view/NISX20261222_0003919022","source":"뉴시스","snippet":"NH NongHyup Bank launches NH Money Plus Box parking account offering 2.0% annual interest on up to 100 million won without complex conditions to compete with digital banks."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0400_nh_nonghyup_bank_high_yield_parking_account_korea',
    '2026-12-23T04:17:00.000Z',
    '2026-12-23T04:17:00.000Z',
    '2026-12-23T04:17:00.000Z'
  ),
  (
    'tt_20261223_0400_singapore_cbm_former_coo_corruption_governance',
    '2026-12-23:SG:singapore-cbm-former-coo-corruption-governance',
    'SG',
    'singapore-cbm-former-coo-corruption-governance',
    'bribery charges facilities firm coo',
    '企业合规',
    '1000+',
    1000,
    92,
    '[{"title":"Man charged with accepting over $128k in bribes when he was COO at facilities management firm","url":"https://www.straitstimes.com/singapore/man-charged-with-accepting-over-128k-in-bribes-when-he-was-coo-at-facilities-management-firm","source":"The Straits Times","snippet":"Former COO of a major Singapore facilities management firm is charged with accepting over S$128,000 in bribes between 2018 and January 2026, spotlighting procurement audit controls."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0400_singapore_cbm_former_coo_corruption_governance',
    '2026-12-23T04:18:00.000Z',
    '2026-12-23T04:18:00.000Z',
    '2026-12-23T04:18:00.000Z'
  ),
  (
    'tt_20261223_0400_clint_eastwood_dies_96_hollywood_legacy',
    '2026-12-23:GB:clint-eastwood-dies-96-hollywood-legacy',
    'GB',
    'clint-eastwood-dies-96-hollywood-legacy',
    'clint eastwood',
    '影视文化',
    '50000+',
    50000,
    96,
    '[{"title":"Clint Eastwood: gunslinging Hollywood giant turned Oscar-winning director","url":"https://www.bbc.co.uk/news/articles/cle0xl2xxx7o","source":"BBC","snippet":"Hollywood icon and Oscar-winning director Clint Eastwood dies at 96, leaving a half-century legacy of lean, under-budget, auteur filmmaking."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0400_clint_eastwood_dies_96_hollywood_legacy',
    '2026-12-23T04:19:00.000Z',
    '2026-12-23T04:19:00.000Z',
    '2026-12-23T04:19:00.000Z'
  ),
  (
    'tt_20261223_0400_lego_43036_lamine_yamal_editions_ip_collectibles',
    '2026-12-23:CA:lego-43036-lamine-yamal-editions-ip-collectibles',
    'CA',
    'lego-43036-lamine-yamal-editions-ip-collectibles',
    'lamine yamal',
    '潮玩IP',
    '100+',
    100,
    90,
    '[{"title":"LEGO 43036 Lamine Yamal Football Highlights sees Spanish star score his own Editions set","url":"https://jaysbrickblog.com/news/lego-43036-lamine-yamal-football-highlights-reveal/","source":"Jay''s Brick Blog","snippet":"LEGO unveils set 43036 Lamine Yamal Football Highlights launching January 1, 2027, expanding adult collectible sets anchored in Gen Z sports stars."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0400_lego_43036_lamine_yamal_editions_ip_collectibles',
    '2026-12-23T04:20:00.000Z',
    '2026-12-23T04:20:00.000Z',
    '2026-12-23T04:20:00.000Z'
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
