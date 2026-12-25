-- Idempotent seed migration for 2026-12-25 00:00 UTC batch of 20 AI-polished Chinese trend posts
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
    'trend_20261225_0000_safepay_apple_radar_ransomware_claims',
    'official_trends',
    '勒索软件组织 SafePay 声称掌握逾 5000 条苹果 Radar 研发机密记录，设 1 月 14 日最后通牒'
      || char(10) || char(10)
      || '据 unwire.hk 报道，勒索软件组织 SafePay 近日在暗网泄密站点宣称已窃取超过 5000 条涉及苹果内部缺陷追踪系统 Radar 的研发机密记录，并放出倒计时威胁若未获回应将于 1 月 14 日公开数据。由于 Radar 承载着苹果软硬件工程团队的缺陷报告、未发布特性线索与安全漏洞修复进度，这一宣称迅速引发安全界高度关注。'
      || char(10) || char(10)
      || '深度观察：无论此次宣称最终被证实源于苹果自身边界还是第三方外包与供应链合作方，问题追踪系统（Issue Tracker）正成为勒索团伙眼中的高价值「富矿」。相比单纯的代码仓库，缺陷追踪库往往同时包含未修补漏洞的复现步骤、硬件代号、芯片试产良率以及内部架构拓扑说明，一旦外泄极易被二次武器化。对大型科技企业而言，研发协同平台必须纳入与生产核心同等严苛的零信任治理——包括细粒度项目级最小权限隔离、第三方承包商独立沙箱视图、异常批量导出熔断以及文档隐形水印溯源，才能把单点账号沦陷的爆炸半径压到最低。'
      || char(10) || char(10)
      || '讨论引导：在大型研发组织里，缺陷追踪系统往往为了跨团队协作而开放较宽的内部只读权限。你认为应该如何在研发效率与核心机密防泄漏之间划清安全边界？'
      || char(10) || char(10)
      || '#网络安全 #数据泄露 #苹果 #供应链安全'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- unwire.hk: https://unwire.hk/2026/12/25/safepay-apple-radar-ransomware-claims-deadline/tech-secure/',
    'https://cdn.unwire.hk/wp-content/uploads/2026/12/fb_safepay-apple-radar-ransomware-claims-deadline.png',
    '[{"url":"https://cdn.unwire.hk/wp-content/uploads/2026/12/fb_safepay-apple-radar-ransomware-claims-deadline.png","alt":"勒索软件组织 SafePay 声称窃取苹果 Radar 研发记录并设最后期限配图"}]',
    '["网络安全","数据泄露","苹果","供应链安全"]',
    'zh',
    0,
    0,
    '2026-12-25T00:01:00.000Z',
    '2026-12-25T00:01:00.000Z'
  ),
  (
    'trend_20261225_0000_trump_sweeping_ai_chips_export_bill',
    'official_trends',
    '特朗普拟签署全面 AI 芯片出口管制法案，全球算力供应链与半导体科技股再迎政策大考'
      || char(10) || char(10)
      || '据 Yahoo Finance 报道，特朗普表态将签署一项覆盖面更广的全面 AI 芯片出口管制法案，进一步收紧高端算力加速卡与相关制造生态的跨境流向监管。消息传出后，全球算力供应链上下游厂商与资本市场高度聚焦，芯片设计、先进封装及云基础设施板块面临新一轮合规与估值重估。'
      || char(10) || char(10)
      || '深度观察：出口管制从行政令走向更具长期刚性的立法框架，意味着全球 AI 算力供应链正式进入「结构性分区」常态。对头部芯片厂商而言，单纯依靠「卡着算力或互联带宽阈值定制特供版」的缓冲空间将持续收窄，订单结构与毛利率预期都将更依赖本土超大规模云厂商的资本开支；而对跨国云服务商与 AI 基础设施运营商来说，硬件采购溯源、数据中心合规审计以及多架构异构算力（GPU、ASIC、国产加速卡）软件栈抽象层建设，正从加分项变成必须提前落地的生存工程。'
      || char(10) || char(10)
      || '讨论引导：当 AI 芯片出口管制进一步立法化，你认为全球算力生态会加速走向区域割裂，还是倒逼算法效率与异构推理框架出现新一轮技术突破？'
      || char(10) || char(10)
      || '#芯片管制 #AI芯片 #半导体供应链 #全球经济'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Yahoo Finance: https://finance.yahoo.com/markets/article/trump-says-he-will-sign-sweeping-ai-chips-export-bill-report-183342997.html',
    'https://s.yimg.com/lo/mysterio/api/b3405cbcd39f05eb00c20056fcc1c68153c40c36aee31ea83307910236b25f80/lightyear_networkapi/resizefill_w1200%3Bquality_80%3Bformat_webp/https%3A%2F%2Fd29szjachogqwa.cloudfront.net%2Fimages%2F2026-12%2F30f4f38c-4fce-493a-a36b-66f733a747b2',
    '[{"url":"https://s.yimg.com/lo/mysterio/api/b3405cbcd39f05eb00c20056fcc1c68153c40c36aee31ea83307910236b25f80/lightyear_networkapi/resizefill_w1200%3Bquality_80%3Bformat_webp/https%3A%2F%2Fd29szjachogqwa.cloudfront.net%2Fimages%2F2026-12%2F30f4f38c-4fce-493a-a36b-66f733a747b2","alt":"特朗普拟签署全面 AI 芯片出口管制法案引发半导体供应链关注配图"}]',
    '["芯片管制","AI芯片","半导体供应链","全球经济"]',
    'zh',
    0,
    0,
    '2026-12-25T00:02:00.000Z',
    '2026-12-25T00:02:00.000Z'
  ),
  (
    'trend_20261225_0000_gigabyte_ai_server_growth_outlook',
    'official_trends',
    '无惧宏观与消费端逆风！技嘉董事长叶培城力挺 AI 服务器需求，明年继续瞄准高度成长'
      || char(10) || char(10)
      || '据 TechNews 报道，面对外界对消费电子景气波动与 AI 资本开支见顶的担忧，技嘉董事长叶培城最新发声回应称，全球 AI 服务器订单需求依然十分强劲，技嘉凭借液冷整机柜方案与多平台系统集成能力，明年仍将瞄准高度成长目标。'
      || char(10) || char(10)
      || '深度观察：台系服务器 OEM/ODM 厂商的产能指引往往是观察全球 AI 基础设施真实温度的「先行晴雨表」。相比早期只拼单机主板出货，如今百千瓦级机柜已经把竞争维度全面拉升到整机柜液冷散热、高速铜缆与光互连布线、供电冗余以及全球多地合规组装交付。谁能在热设计功耗持续飙升、芯片世代快速迭代的节奏里稳住良率与交付周期，谁就能在云厂商和主权 AI 采购潮中锁定更高附加值，而非陷入低毛利代工内卷。'
      || char(10) || char(10)
      || '讨论引导：在 AI 服务器迈向高密度液冷整机柜的时代，你认为系统集成商最核心的护城河是液冷散热工程能力、芯片原厂紧密协作，还是全球供应链快速交付？'
      || char(10) || char(10)
      || '#AI算力 #半导体供应链 #硬科技 #科技股'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- TechNews: https://finance.technews.tw/2026/12/24/2026-gigabyte/',
    'https://img.technews.tw/wp-content/uploads/2026/12/24174359/GIGABYTE1.jpeg',
    '[{"url":"https://img.technews.tw/wp-content/uploads/2026/12/24174359/GIGABYTE1.jpeg","alt":"技嘉董事长叶培城回应市场逆风并看好 AI 服务器高成长配图"}]',
    '["AI算力","半导体供应链","硬科技","科技股"]',
    'zh',
    0,
    0,
    '2026-12-25T00:03:00.000Z',
    '2026-12-25T00:03:00.000Z'
  ),
  (
    'trend_20261225_0000_cathay_ai_bubble_three_indicators_tw_market',
    'official_trends',
    'AI 到底有没有泡沫？国泰证期亮出三大核心观察指标，逆势看好台股 2027 挑战 47,000 点'
      || char(10) || char(10)
      || '据 TechNews 报道，针对市场反复争论的「AI 投资是否已出现泡沫」议题，国泰证期研究团队提出三大核心观察指标，从云厂商资本开支兑现度、AI 应用商业化变现斜率以及供应链获利质量出发进行量化拆解，并基于半导体与算力产业链基本面，给出台股 2027 年挑战 47,000 点的乐观展望。'
      || char(10) || char(10)
      || '深度观察：判断一轮科技周期是「健康基建扩张」还是「非理性泡沫」，不能只看静态市盈率，更要盯紧自由现金流与真实推理负载的匹配度。2000 年互联网泡沫破裂的重要原因在于光纤等基础设施大幅超前于带宽变现，而本轮 AI 周期的特殊之处在于，超大规模云厂商主要用自有经营现金流投入算力建设，同时推理侧 Token 消耗与企业级 Agent 工作流正在持续抬升利用率。真正需要警惕的风险并非技术停滞，而是资本开支折旧节奏与下游软件付费转化之间若出现阶段性错配，势必引发剧烈的估值震荡。'
      || char(10) || char(10)
      || '讨论引导：站在 2026 年底回看过去三年的 AI 资本狂潮，你认为当前更接近「泡沫中后期」，还是「基础设施刚铺好、应用爆发前夜」？你最看重哪项检验指标？'
      || char(10) || char(10)
      || '#人工智能 #资本市场 #科技股 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- TechNews: https://finance.technews.tw/2026/12/24/observation-indicators/',
    'https://img.technews.tw/wp-content/uploads/2026/12/24164617/DB142F97-4B5E-48DC-8E81-0497FCF310A8-1.jpg',
    '[{"url":"https://img.technews.tw/wp-content/uploads/2026/12/24164617/DB142F97-4B5E-48DC-8E81-0497FCF310A8-1.jpg","alt":"国泰证期提出三大指标评估 AI 泡沫并展望台股走势配图"}]',
    '["人工智能","资本市场","科技股","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-25T00:04:00.000Z',
    '2026-12-25T00:04:00.000Z'
  ),
  (
    'trend_20261225_0000_costco_870_member_data_leak',
    'official_trends',
    '好市多（Costco）披露 870 笔会员个资外泄事件，已紧急通知受影响会员并启动权益保障'
      || char(10) || char(10)
      || '据 TechNews 报道，知名仓储零售商好市多（Costco）正式披露一起涉及 870 笔会员个人资料的外泄事件。官方表示已在确认受影响范围后第一时间逐一通知相关会员，并同步启动安全排查与后续权益保障措施，提醒消费者警惕冒充客服的钓鱼与电信诈骗。'
      || char(10) || char(10)
      || '深度观察：虽然 870 笔记录在动辄千万级的泄密新闻中看似规模不大，但会员制零售商掌握的往往是高度精准的真实姓名、电话、住址与消费偏好画像，极易成为精准社工诈骗的「高转化名单」。这类小规模精准泄漏通常源自局部接口越权、第三方营销/物流对接疏漏或客服后台权限失控。对零售与电商技术团队而言，合规披露只是底线，更关键的是在架构层落实个人敏感信息（PII）分级加密存储、客服端脱敏展示、高频查询实时风控告警与第三方数据最小化同步，从源头杜绝「小口子渗漏」演变成品牌信任危机。'
      || char(10) || char(10)
      || '讨论引导：当商家发生规模不大但涉及真实个人信息的资料外泄时，除了及时告知和提醒防诈骗，你认为企业还应该向受影响会员提供哪些实质性的补救与保障？'
      || char(10) || char(10)
      || '#数据泄露 #隐私保护 #数据安全 #网络安全'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- TechNews: https://infosecu.technews.tw/2026/12/24/costco-870-member-data-leak-notified/',
    'https://img.technews.tw/wp-content/uploads/2022/07/06140643/marques-thomas-OtLb_qyRvdY-unsplash-e1657087625143.jpg',
    '[{"url":"https://img.technews.tw/wp-content/uploads/2022/07/06140643/marques-thomas-OtLb_qyRvdY-unsplash-e1657087625143.jpg","alt":"好市多披露 870 笔会员个人资料外泄并通知受影响会员配图"}]',
    '["数据泄露","隐私保护","数据安全","网络安全"]',
    'zh',
    0,
    0,
    '2026-12-25T00:05:00.000Z',
    '2026-12-25T00:05:00.000Z'
  ),
  (
    'trend_20261225_0000_nasa_curiosity_valle_grande_record_tw',
    'official_trends',
    '跨越十余载火星孤旅！NASA 好奇号值勤天数正式超越机遇号，刷新人类火星巡视器最长服役纪录'
      || char(10) || char(10)
      || '据 TechNews 报道，自 2012 年登陆火星盖尔撞击坑以来持续奋战的 NASA 好奇号（Curiosity）火星车，目前正在 Valle Grande 区域开展新一轮地质勘探，其累计值勤天数正式超越传奇前辈机遇号（Opportunity），成为人类航天史上服役时间最长的火星表面巡视器。'
      || char(10) || char(10)
      || '深度观察：一台原本设计寿命仅两年左右的火星车能够超期服役十余年，是深空高可靠系统工程的巅峰范本。除了采用不受火星沙尘暴遮蔽影响的放射性同位素热电发生器（MMRTG）这一硬件先手，更令人惊叹的是地面工程团队持续十多年的「在轨软件续命术」——从针对铝合金车轮破损演进出的自适应牵引力控制算法，到钻头进给机构失灵后重写无稳定架钻探流程，再到主备计算机内存故障后的远程切换与内存屏蔽。这种「把硬件物理退化当作常态、用远程软件重构与容错架构持续延长生命周期」的工程哲学，对今天的自主机器人与长周期基础设施运维同样极具启发。'
      || char(10) || char(10)
      || '讨论引导：好奇号靠核电池与十余年远程软件演进打破火星服役纪录，在你心中，哪一项深空探测器或机器人工程设计最能体现人类工程学的极致浪漫？'
      || char(10) || char(10)
      || '#商业航天 #机器人 #硬科技 #高可用架构'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- TechNews: https://technews.tw/2026/12/24/curiosity-rover-valle-grande-nasa-mars/',
    'https://img.technews.tw/wp-content/uploads/2026/12/24173740/Curiosity-Mars-rover-selfie-picture.jpg',
    '[{"url":"https://img.technews.tw/wp-content/uploads/2026/12/24173740/Curiosity-Mars-rover-selfie-picture.jpg","alt":"NASA 好奇号火星车在火星表面自拍并刷新最长服役纪录配图"}]',
    '["商业航天","机器人","硬科技","高可用架构"]',
    'zh',
    0,
    0,
    '2026-12-25T00:06:00.000Z',
    '2026-12-25T00:06:00.000Z'
  ),
  (
    'trend_20261225_0000_hubble_haumea_egg_shaped_dwarf_planet',
    'official_trends',
    '跨越 20 年观测拼图！哈勃太空望远镜揭开蛋形矮行星妊神星内部奥秘：岩核外裹 160 公里厚冰层'
      || char(10) || char(10)
      || '据 TechNews 报道，天文学家综合分析哈勃太空望远镜长达 20 年的珍贵观测档案，首次精准推演出柯伊伯带蛋形高速自转矮行星「妊神星（Haumea）」的内部结构——它拥有一颗致密的岩石核心，外层则包裹着约 160 公里厚的水冰外壳。'
      || char(10) || char(10)
      || '深度观察：在无法发射探测器近距离飞掠的遥远柯伊伯带，科学家之所以能「透视」数十亿公里外天体的内部构造，靠的是长达二十年的高精度天体测量积累与轨道摄动反演建模——通过持续追踪妊神星两颗卫星极其微小的轨道进动变化，再结合物理力学模型反推出内部质量分布。这项成果再次凸显了长周期科学仪器与开放数据归档的复利价值：许多重大科学发现并非来自单次观测的灵光一现，而是几十年稳定运行的数据资产与新一代计算分析方法碰撞后的厚积薄发。'
      || char(10) || char(10)
      || '讨论引导：服役三十多年的哈勃望远镜至今仍在靠历史档案持续产出重磅发现，你觉得未来在深空探索中，大型太空望远镜与近距离无人探测器该如何分工互补？'
      || char(10) || char(10)
      || '#商业航天 #硬科技 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- TechNews: https://technews.tw/2026/12/25/nasas-hubble-data-helps-crack-egg-shaped-dwarf-planets-interior/',
    'https://img.technews.tw/wp-content/uploads/2026/12/23115740/NASA%E2%80%99s-Hubble-Data-Helps-Crack-Egg-Shaped-Dwarf-Planet%E2%80%99s-Interior-2.jpg',
    '[{"url":"https://img.technews.tw/wp-content/uploads/2026/12/23115740/NASA%E2%80%99s-Hubble-Data-Helps-Crack-Egg-Shaped-Dwarf-Planet%E2%80%99s-Interior-2.jpg","alt":"哈勃太空望远镜 20 年观测数据揭示蛋形矮行星妊神星岩石核心与冰层结构示意图"}]',
    '["商业航天","硬科技","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-25T00:07:00.000Z',
    '2026-12-25T00:07:00.000Z'
  ),
  (
    'trend_20261225_0000_spacex_orbital_data_centers_astronomy_debate',
    'official_trends',
    '「夜空不是你的服务器机房」！SpaceX 轨道数据中心构想引发天文学界激烈反弹'
      || char(10) || char(10)
      || '据 The Verge 报道，随着 AI 算力能耗与地面电网瓶颈愈演愈烈，SpaceX 探索在近地轨道部署太阳能驱动「轨道数据中心」的计划浮出水面，随即招致全球天文学界的强烈抗议。学者警告称，大规模算力卫星星座带来的光污染条纹与射电干扰，将严重破坏地基光学与射电天文观测。'
      || char(10) || char(10)
      || '深度观察：把算力搬上太空听起来充满科幻感——轨道上拥有几乎不间断的高效太阳能，且无需占用地面土地与淡水资源；但从硬核热力学与工程现实看，真空中不存在空气对流，所有高功耗芯片的热量只能依靠庞大的辐射散热板向宇宙排散，叠加空间辐射抗单粒子翻转（SEU）开销、硬件无法现场换件维护以及星地激光链路带宽限制，其全生命周期单位算力成本仍面临严峻拷问。更深层的矛盾在于公地治理：近地轨道与暗夜星空属于全人类共享资源，在商业航天高密度发射时代，轨道容量、反光亮度上限与频谱退让机制亟需具有约束力的国际标准。'
      || char(10) || char(10)
      || '讨论引导：如果地面电力与散热真的成为 AI 算力扩张的天花板，你支持把数据中心建到太空轨道上吗？商业算力扩张与保护天文暗夜星空之间该如何平衡？'
      || char(10) || char(10)
      || '#SpaceX #商业航天 #AI算力 #基础设施'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- The Verge: https://www.theverge.com/science/1058124/spacex-orbital-data-centers-starmind-astronomy-night-sky',
    'https://platform.theverge.com/wp-content/uploads/sites/2/2026/03/STKS529_DATA_CENTERS_IN_SPACE_B.jpg?quality=90&strip=all&crop=0%2C10.732984293194%2C100%2C78.534031413613&w=1200',
    '[{"url":"https://platform.theverge.com/wp-content/uploads/sites/2/2026/03/STKS529_DATA_CENTERS_IN_SPACE_B.jpg?quality=90&strip=all&crop=0%2C10.732984293194%2C100%2C78.534031413613&w=1200","alt":"SpaceX 轨道数据中心构想引发天文学界光污染争议插图"}]',
    '["SpaceX","商业航天","AI算力","基础设施"]',
    'zh',
    0,
    0,
    '2026-12-25T00:08:00.000Z',
    '2026-12-25T00:08:00.000Z'
  ),
  (
    'trend_20261225_0000_cloudflare_tepd_disaggregation_multimodal',
    'official_trends',
    '超越 Prefill-Decode 分离！Cloudflare 提出 TEPD 解耦架构，全面提速开源多模态大模型推理'
      || char(10) || char(10)
      || '据 Cloudflare Blog 介绍，针对开源多模态大模型（VLM）在线推理中的资源错配瓶颈，Cloudflare 工程团队在经典的 Prefill-Decode（PD）分离架构基础上更进一步，提出将分词/预处理（Tokenization）、视觉编码（Encoding）、预填充（Prefill）与解码（Decode）四阶段彻底拆分的 TEPD 解耦架构，显著提升集群吞吐与尾延迟稳定性。'
      || char(10) || char(10)
      || '深度观察：纯文本大模型的 PD 分离已经证明了把计算密集型 Prefill 与显存带宽密集型 Decode 拆到不同节点池的巨大收益；但在多模态场景下，高清图像/视频帧的解码、切片与 Vision Encoder 前向计算具有极强的突发性与异构算力特征，若与语言模型主干混部，极易造成 GPU 空转或长尾 TTFT（首字延迟）抖动。TEPD 把预处理下沉至 CPU 池、把视觉编码独立弹性扩缩容，再配合高效的中间特征张量与 KV Cache 传输调度，本质上是把微服务与流水线并行思想彻底贯彻到 AI 推理基础设施中，为开源多模态模型的大规模低成本商用铺平了道路。'
      || char(10) || char(10)
      || '讨论引导：在你们团队的多模态或大模型推理服务中，目前最大的性能瓶颈是视觉编码、Prefill 排队还是 KV Cache 显存占用？你会考虑引入类似 TEPD 的多阶段解耦架构吗？'
      || char(10) || char(10)
      || '#AI算力 #开源生态 #高可用架构 #云计算'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Cloudflare Blog: https://blog.cloudflare.com/tepd-disaggregation/',
    'https://blog.cloudflare.com/_emdash/api/media/file/01MAJ6HV0WYQWZKG79CXS8XZ7X.png',
    '[{"url":"https://blog.cloudflare.com/_emdash/api/media/file/01MAJ6HV0WYQWZKG79CXS8XZ7X.png","alt":"Cloudflare 提出 TEPD 解耦架构优化开源多模态大模型推理流程图"}]',
    '["AI算力","开源生态","高可用架构","云计算"]',
    'zh',
    0,
    0,
    '2026-12-25T00:09:00.000Z',
    '2026-12-25T00:09:00.000Z'
  ),
  (
    'trend_20261225_0000_cloudflare_autonomous_waf',
    'official_trends',
    '告别疲于奔命写规则！Cloudflare 发布 Autonomous WAF，以攻击行为模式识别实现自主防护'
      || char(10) || char(10)
      || '据 Cloudflare Blog 报道，Cloudflare 正式推出 Autonomous WAF（自主 Web 应用防火墙）。不同于传统依赖静态正则签名与人工紧急补丁的防护思路，该系统能够基于全网海量请求中的攻击行为模式与语义异常进行自主识别与动态阻断，大幅缩短面对新型零日漏洞与变形载荷时的响应窗口。'
      || char(10) || char(10)
      || '深度观察：传统 WAF 长期困在「攻防不对称」的死循环里——安全团队等 CVE 披露后再写特征规则，攻击者只需做轻微编码混淆或借助大模型批量生成语义等价的绕过载荷就能轻松穿墙。Autonomous WAF 的核心演进在于把检测粒度从「单一字符串特征」升级为「请求意图与跨会话行为模式」，并在边缘侧以极低推理延迟完成判定。对企业安全运维来说，引入自主防护的同时，更需要关注误报可解释性、灰度观察模式（Shadow/Log-only）以及一键回滚护栏，才能真正放心地让安全网关从「人工值守」迈向「自动驾驶」。'
      || char(10) || char(10)
      || '讨论引导：在生产环境接入具备自主拦截能力的智能 WAF 时，你最担心误杀正常业务流量、规则黑盒不可解释，还是性能延迟？你会先跑多久观察模式再切拦截？'
      || char(10) || char(10)
      || '#网络安全 #AI安全 #云计算 #基础设施'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Cloudflare Blog: https://blog.cloudflare.com/autonomous-waf/',
    'https://blog.cloudflare.com/_emdash/api/media/file/01MAFQB43SQNKB7JKCEXRGAAV7.png',
    '[{"url":"https://blog.cloudflare.com/_emdash/api/media/file/01MAFQB43SQNKB7JKCEXRGAAV7.png","alt":"Cloudflare 发布基于攻击行为模式识别的 Autonomous WAF 架构插图"}]',
    '["网络安全","AI安全","云计算","基础设施"]',
    'zh',
    0,
    0,
    '2026-12-25T00:10:00.000Z',
    '2026-12-25T00:10:00.000Z'
  ),
  (
    'trend_20261225_0000_cloudflare_dos_protection_stun_turn',
    'official_trends',
    '实时音视频防洪实战！Cloudflare 揭秘如何为 STUN/TURN 网络构筑毫秒级 UDP 洪水防护'
      || char(10) || char(10)
      || '据 Cloudflare Blog 分享的工程实录，面向 WebRTC 实时音视频通话的 STUN/TURN 基础设施极易成为大流量 UDP 洪水与放大攻击的靶心。Cloudflare 详细披露了其在全球边缘节点上利用底层数据包过滤与协议状态校验机制，在不增加通话首帧延迟的前提下精准丢弃恶意 UDP 流量的架构实践。'
      || char(10) || char(10)
      || '深度观察：与基于 TCP/HTTP 的普通 Web 业务不同，WebRTC 实时通信依赖无连接的 UDP 传输且对抖动和丢包极为敏感——传统的三次握手校验或挑战页面完全无法套用，稍有激进限流就会直接导致正常用户的视频会议卡顿掉线。工程团队通过将 STUN/TURN 协议报文格式校验、合法凭证绑定与 XDP/eBPF 内核旁路清洗深度结合，在网卡入口层就以线速剥离伪造源 IP 与非法载荷，把宝贵的用户态算力留给真正建立媒体中继的合法会话。这套「协议感知 + 内核前置清洗」思路，对游戏联机服、VoIP 及物联网 UDP 网关都具有极高的复用价值。'
      || char(10) || char(10)
      || '讨论引导：在做 WebRTC、在线游戏或实时物联网 UDP 服务时，你们遇到过最棘手的 DDoS 或 UDP 洪水攻击是什么？平时是如何兼顾抗攻击与低延迟体验的？'
      || char(10) || char(10)
      || '#网络安全 #高可用架构 #基础设施 #软件工程'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Cloudflare Blog: https://blog.cloudflare.com/dos-protection-stun-turn/',
    'https://blog.cloudflare.com/_emdash/api/media/file/01MAFFRPR2K4WF7WW1R77VWVXS.png',
    '[{"url":"https://blog.cloudflare.com/_emdash/api/media/file/01MAFFRPR2K4WF7WW1R77VWVXS.png","alt":"Cloudflare Realtime 为 STUN 和 TURN 网络构建 UDP 洪水防护工程配图"}]',
    '["网络安全","高可用架构","基础设施","软件工程"]',
    'zh',
    0,
    0,
    '2026-12-25T00:11:00.000Z',
    '2026-12-25T00:11:00.000Z'
  ),
  (
    'trend_20261225_0000_cloudflare_defending_ai_powered_cyber_attacks',
    'official_trends',
    '一线攻防硬核复盘！Cloudflare 分享对抗 AI 驱动网络攻击的防御策略与实战教训'
      || char(10) || char(10)
      || '据 Cloudflare Blog 报道，面对攻击者越来越熟练地借助大模型与自动化 Agent 开展资产测绘、漏洞利用链拼接与高频变形钓鱼，Cloudflare 安全团队系统复盘了近期在一线实战中对抗 AI 驱动网络攻击的经验教训，并给出面向企业安全团队的架构级防御建议。'
      || char(10) || char(10)
      || '深度观察：AI 带给进攻方的最大红利不是凭空发明外星级零日漏洞，而是把「侦察—尝试—改写载荷—横向移动」整个杀伤链的时间尺度从以天计压缩到以分钟甚至秒计，并让中等水平攻击者也能同时对成千上万个暴露面发起定制化试探。这意味着传统的「工单流转 + 人工研判」应急响应节奏已经彻底失效。防守方必须以架构确定性对冲攻击速度：一方面通过零信任网络与短期凭证消除静态凭据与内网扁平信任，另一方面把自动化遥测关联、隔离剧本与 AI 辅助研判前置到秒级闭环，真正做到「用机器速度对抗机器速度」。'
      || char(10) || char(10)
      || '讨论引导：当自动化 AI 攻击脚本把漏洞扫描和利用周期压到分钟级，你觉得企业安全团队最紧迫的补课方向是收紧暴露面、全面推行零信任，还是建设自动化应急响应？'
      || char(10) || char(10)
      || '#AI安全 #网络安全 #应急响应 #零信任'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Cloudflare Blog: https://blog.cloudflare.com/defending-against-ai-powered-cyber-attacks/',
    'https://blog.cloudflare.com/_emdash/api/media/file/01MAFBE3Z6B1SDZQH6HYH0PT2D.png',
    '[{"url":"https://blog.cloudflare.com/_emdash/api/media/file/01MAFBE3Z6B1SDZQH6HYH0PT2D.png","alt":"Cloudflare 一线复盘对抗 AI 驱动网络攻击的防御架构与实战策略插图"}]',
    '["AI安全","网络安全","应急响应","零信任"]',
    'zh',
    0,
    0,
    '2026-12-25T00:12:00.000Z',
    '2026-12-25T00:12:00.000Z'
  ),
  (
    'trend_20261225_0000_cloudflare_global_rate_limiting',
    'official_trends',
    '堵死分布式爬虫与刷接口漏洞！Cloudflare 推出全局限流，跨全球边缘节点统一精准控速'
      || char(10) || char(10)
      || '据 Cloudflare Blog 公告，Cloudflare 正式发布全局限流（Global Rate Limiting）能力。以往边缘限流多按单个数据中心局部计数，攻击者只需借助分布在全球的代理池分散打向不同边缘 PoP 就能绕过阈值；如今新架构可在全球边缘网络间统一聚合与同步计数状态，实现真正意义上的全局精准速率控制。'
      || char(10) || char(10)
      || '深度观察：分布式全局限流是高并发架构里的经典难题——如果在每次请求路径上强一致同步全球计数器，跨洋 RTT 延迟会直接拖垮边缘网关体验；如果只做各 PoP 独立计数，又会在面对全球僵尸网络、分布式 API 撞库与大模型批量爬虫时被轻松「化整为零」击穿。成熟的工程解法通常在一致性与延迟之间寻找黄金平衡点：在本地节点保持毫秒级无锁判定，同时通过异步增量状态汇聚、分层协调或概率计数结构在极短窗口内将全局配额水位同步回边缘，让业务接口既守住低延迟 SLA，又能精准拦截跨区域协同刷量。'
      || char(10) || char(10)
      || '讨论引导：在你们的线上 API 或登录注册接口防刷体系中，遇到过攻击者靠海量海外代理绕过单机房限流的情况吗？你们是如何设计分布式限流与配额同步的？'
      || char(10) || char(10)
      || '#高可用架构 #云计算 #基础设施 #企业运维'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Cloudflare Blog: https://blog.cloudflare.com/global-rate-limiting/',
    'https://blog.cloudflare.com/_emdash/api/media/file/01MA5RPSS37N76E9EDWWFNHQVF.png',
    '[{"url":"https://blog.cloudflare.com/_emdash/api/media/file/01MA5RPSS37N76E9EDWWFNHQVF.png","alt":"Cloudflare 推出跨全球边缘节点统一速率控制的全局限流架构配图"}]',
    '["高可用架构","云计算","基础设施","企业运维"]',
    'zh',
    0,
    0,
    '2026-12-25T00:13:00.000Z',
    '2026-12-25T00:13:00.000Z'
  ),
  (
    'trend_20261225_0000_cloudflare_oidc_workers_bindings',
    'official_trends',
    '向硬编码静态密钥说再见！Cloudflare Workers 原生支持 OIDC 绑定，代码全程不接触原始密钥'
      || char(10) || char(10)
      || '据 Cloudflare Blog 介绍，Cloudflare Workers 正式引入原生 OIDC（OpenID Connect）身份绑定能力。开发者在调用 AWS、GCP 等外部云服务或受保护 API 时，不再需要在环境变量中手动存放长期有效的静态 AK/SK 或私钥，而是由运行时按需签发短期联邦身份令牌，让业务代码彻底远离原始长期密钥。'
      || char(10) || char(10)
      || '深度观察：静态长期密钥泄漏常年位居云安全事故榜首——从误提交到公开 Git 仓库、CI 日志打印溢出，到依赖包供应链投毒读取 `process.env`，只要应用进程能直接触碰永久密钥，风险就永远存在。将 OIDC 联邦身份下沉为 Serverless 运行时原生绑定（Binding），本质上是把「应用自己管密码」升级为「平台基于工作负载身份动态换取短期令牌」，既天然具备分钟级自动过期与最小权限作用域，又极大减轻了企业轮换密钥的运维负担。无密化（Secretless）工作负载认证正在成为现代云原生与边缘计算的标配基线。'
      || char(10) || char(10)
      || '讨论引导：你们团队的后端服务和 CI/CD 流水线目前还有多少静态 AK/SK 或长期 API Token 存在环境变量里？全面迁移到 OIDC 短期联邦认证最大的阻力是什么？'
      || char(10) || char(10)
      || '#零信任 #网络安全 #云计算 #软件工程'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Cloudflare Blog: https://blog.cloudflare.com/oidc-workers-bindings/',
    'https://blog.cloudflare.com/_emdash/api/media/file/01M9Y49ZS85M83HP79W72V1HSP.png',
    '[{"url":"https://blog.cloudflare.com/_emdash/api/media/file/01M9Y49ZS85M83HP79W72V1HSP.png","alt":"Cloudflare Workers 原生 OIDC 绑定实现无密云端身份认证示意图"}]',
    '["零信任","网络安全","云计算","软件工程"]',
    'zh',
    0,
    0,
    '2026-12-25T00:14:00.000Z',
    '2026-12-25T00:14:00.000Z'
  ),
  (
    'trend_20261225_0000_cloudflare_radar_2026_year_in_review',
    'official_trends',
    '全球互联网年度体检出炉！Cloudflare 发布 2026 Radar 年度报告，全景透视流量、AI 爬虫与安全演进'
      || char(10) || char(10)
      || '据 Cloudflare Blog 报道，Cloudflare 正式发布 2026 Radar 年度互联网回顾报告。依托覆盖全球的边缘网络观测视角，报告以海量真实流量数据全景复盘了过去一年全球互联网流量增长曲线、AI 训练与检索爬虫占比飙升、HTTP/3 与后量子加密普及率，以及创纪录 DDoS 攻击与区域断网事件。'
      || char(10) || char(10)
      || '深度观察：互联网底层流量结构在 2026 年呈现出前所未有的「人机比例重构」——自动化 AI 爬虫、实时检索 Agent 与 API 机器调用正以远超人类浏览器的增速重塑全球 Web 流量分布。这不仅直接推高了中小型独立站点的带宽与源站计算成本，也在加速推动 robots.txt 演进为具备机器可读授权、速率分级与付费微结算能力的下一代内容访问协议。与此同时，TLS 后量子密钥交换与更现代传输协议在边缘基础设施侧的静默普及，再次证明了互联网基础协议升级最有效的推进器正是头部 CDN 与浏览器生态的协同默认开启。'
      || char(10) || char(10)
      || '讨论引导：过去一年你在维护网站或开源文档时，是否明显感受到 AI 爬虫流量暴涨带来的源站压力？你对 AI 爬虫采取的是完全放行、限速治理还是全面拦截？'
      || char(10) || char(10)
      || '#基础设施 #网络安全 #人工智能 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Cloudflare Blog: https://blog.cloudflare.com/radar-2026-year-in-review/',
    'https://blog.cloudflare.com/_emdash/api/media/file/01M9XX59W4C2Y41AKC939Q99GG.png',
    '[{"url":"https://blog.cloudflare.com/_emdash/api/media/file/01M9XX59W4C2Y41AKC939Q99GG.png","alt":"Cloudflare 2026 Radar 年度互联网报告全景呈现全球流量与 AI 爬虫趋势配图"}]',
    '["基础设施","网络安全","人工智能","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-25T00:15:00.000Z',
    '2026-12-25T00:15:00.000Z'
  ),
  (
    'trend_20261225_0000_aws_ops_agent_finops_preview',
    'official_trends',
    '云账单治理迎来智能体助手！AWS 发布 Ops Agent for FinOps 预览版，支持跨组织多账号自然语言查账'
      || char(10) || char(10)
      || '据 AWS News Blog 报道，AWS 正式推出 AWS Ops Agent for FinOps 预览版。该智能体深度集成 AWS Organizations，支持 FinOps 工程师与架构师通过自然语言直接提问，跨组织内成百上千个云账号快速分析支出异常、定位闲置资源、拆解成本归因并生成可落地的优化建议。'
      || char(10) || char(10)
      || '深度观察：在中大型企业多云与多账号治理实践中，FinOps 最大的痛点从来不是缺少账单明细数据，而是 CUR（成本与使用报告）维度极其庞杂，非专业财务或数据工程师很难快速写出跨账号、跨标签、跨预留实例分摊逻辑的复杂 SQL 查询。将 AI Agent 引入 FinOps 场景天然契合「高维结构化数据探索 + 领域知识推理」的优势区间——但要真正从「会聊天查账」走向「能闭环降本」，仍离不开企业内部规范的资源标签（Tagging）治理、严谨的只读/审批权限边界以及可追溯的口径校验，避免模型幻觉误导预算决策。'
      || char(10) || char(10)
      || '讨论引导：在你们公司的云成本管控中，目前最大的浪费通常来自未释放的测试算力、GPU 空转还是跨区流量费？你愿意用自然语言 FinOps Agent 来做日常账单巡检吗？'
      || char(10) || char(10)
      || '#AIAgent #云计算 #企业运维 #AI应用'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- AWS News Blog: https://aws.amazon.com/blogs/aws/aws-ops-agent-for-finops-preview-analyze-costs-across-your-organization-in-aws-organizations-and-ask-cost-questions-from-aws-ops-agent/',
    'https://d2908q01vomqb2.cloudfront.net/da4b9237bacccdf19c0760cab7aec4a8359010b0/2026/12/07/Screenshot-2026-12-07-120507.png',
    '[{"url":"https://d2908q01vomqb2.cloudfront.net/da4b9237bacccdf19c0760cab7aec4a8359010b0/2026/12/07/Screenshot-2026-12-07-120507.png","alt":"AWS Ops Agent for FinOps 预览版跨组织云成本分析界面截图"}]',
    '["AIAgent","云计算","企业运维","AI应用"]',
    'zh',
    0,
    0,
    '2026-12-25T00:16:00.000Z',
    '2026-12-25T00:16:00.000Z'
  ),
  (
    'trend_20261225_0000_ios_27_icloud_photos_sync_immediately',
    'official_trends',
    '告别干等「正在优化电池性能」！iOS 27 为 iCloud 照片新增「立即同步」按钮，直击跨设备传图痛点'
      || char(10) || char(10)
      || '据 9to5Mac 报道，苹果在 iOS 27 的照片应用中新增了一项虽小却极其呼应民意的实用特性——「立即同步（Sync Immediately）」。当用户在节假日聚会或工作现场拍完照片、急需在 Mac 或 iPad 上立刻调用时，不再需要被系统后台省电策略卡住干等，一键即可强制触发即时云端上传。'
      || char(10) || char(10)
      || '深度观察：这正是操作系统「自动化黑盒」与「用户显式掌控权」之间经典博弈的缩影。过去 iOS 为了续航与热控制，把 iCloud 照片同步做成高度不透明的后台机会调度，经常在电量未满、低电量模式或蜂窝网络下静默暂停，让急着导出素材的用户只能反复切网络或干脆用 AirDrop 救急。优秀的系统体验设计应当遵循「默认智能省心、关键时刻留出手动逃生阀」的原则——给高频痛点提供一个清晰可控的显式触发入口，往往比堆砌十个花哨的新动画更能赢得老用户的真实好感。'
      || char(10) || char(10)
      || '讨论引导：你平时有没有遇到过「手机刚拍完照，电脑端 iCloud 半天刷不出来」的抓狂瞬间？除了照片立即同步，iOS 还有哪些藏得太深的后台策略最该加个手动开关？'
      || char(10) || char(10)
      || '#苹果 #智能手机 #产品设计 #消费数码'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- 9to5Mac: https://9to5mac.com/2026/12/24/ios-27-icloud-photos-sync-immediately/',
    'https://9to5mac.com/wp-content/uploads/sites/6/2026/08/ios-27-photos-app-icon-fi-purple.jpg?quality=82&strip=all&resize=1200,628',
    '[{"url":"https://9to5mac.com/wp-content/uploads/sites/6/2026/08/ios-27-photos-app-icon-fi-purple.jpg?quality=82&strip=all&resize=1200,628","alt":"iOS 27 为 iCloud 照片新增立即同步快捷功能配图"}]',
    '["苹果","智能手机","产品设计","消费数码"]',
    'zh',
    0,
    0,
    '2026-12-25T00:17:00.000Z',
    '2026-12-25T00:17:00.000Z'
  ),
  (
    'trend_20261225_0000_iphone_20_pro_spec_adjustment_debate',
    'official_trends',
    '旗舰堆料竞赛迎来拐点？爆料称 iPhone 20 Pro 或现部分规格调整，引发「参数是否还重要」热议'
      || char(10) || char(10)
      || '据 9to5Mac 报道，最新供应链爆料指出，作为二十周年重要节点的 iPhone 20 Pro 可能在部分硬件规格上做出克制调整，而非一味追求纸面参数全面拉满。消息随即在数码圈引发热议：当旗舰手机性能普遍大幅过剩时，局部规格回调究竟是「诚意缩水」，还是向轻薄手感与形态革新让路的必然取舍？'
      || char(10) || char(10)
      || '深度观察：智能手机工业设计早已越过「每代芯片翻倍、镜头越凸越厚」的蛮荒扩张期，正式进入物理体积、散热极限与电池能量密度相互掣肘的「帕累托前沿」。如果为了追求极致形态一体化、更轻握持重心或全新全屏结构，而在某些边际感知极低的纸面参数上做取舍，从产品工程角度看反而可能换来更均衡的日常体验；但消费电子市场历来对 Pro 系列的心理预期极高——一旦调整触及影像焦段、续航或高刷等核心感知区，就会瞬间触发用户的「刀法」反弹。决定成败的关键，永远在于减法之后是否拿出了肉眼可见的跨代体验增量。'
      || char(10) || char(10)
      || '讨论引导：假设下一代旗舰手机为了把机身做得更轻薄、镜头不再突兀，而在长焦倍率或峰值性能上略有克制，你会买账，还是觉得 Pro 旗舰必须无妥协堆满？'
      || char(10) || char(10)
      || '#苹果 #智能手机 #消费电子 #产品设计'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- 9to5Mac: https://9to5mac.com/2026/12/24/would-a-spec-reduction-for-the-iphone-20-pro-even-matter/',
    'https://9to5mac.com/wp-content/uploads/sites/6/2025/06/iPhone-20th-anniversary-mockup-ios26-01.jpg?quality=82&strip=all&resize=1200,628',
    '[{"url":"https://9to5mac.com/wp-content/uploads/sites/6/2025/06/iPhone-20th-anniversary-mockup-ios26-01.jpg?quality=82&strip=all&resize=1200,628","alt":"iPhone 二十周年旗舰机型概念外观与规格调整讨论配图"}]',
    '["苹果","智能手机","消费电子","产品设计"]',
    'zh',
    0,
    0,
    '2026-12-25T00:18:00.000Z',
    '2026-12-25T00:18:00.000Z'
  ),
  (
    'trend_20261225_0000_pixel_11_pro_extended_review',
    'official_trends',
    '稳健进化还是略显保守？Pixel 11 Pro 深度体验评测：端侧 AI 与计算影像能否撬动换机意愿'
      || char(10) || char(10)
      || '据 9to5Google 发布的深度体验评测，Google Pixel 11 Pro 在延续极具辨识度的家族化稳健工业设计的同时，将升级重心放在了更深度的端侧 AI 助理体验、计算摄影成片一致性以及日常能效表现上。评测也直指核心疑问：在硬件外观变化有限的前提下，软件与 AI 体验升级是否足以说服老旗舰用户掏钱换机？'
      || char(10) || char(10)
      || '深度观察：Pixel 系列一直是观察「软件定义智能手机」能走多远的最佳样本。Google 放弃了与供应链大厂死磕极限跑分，转而通过自研芯片 NPU 与 Android 系统底层打通，把端侧实时翻译、通话筛选、跨应用上下文理解与计算影像做成差异化招牌。但深度评测也折射出整个端侧 AI 手机赛道共同的现实考题——当新机与前两代老机同样能通过系统更新获得大部分 AI 功能时，厂商必须把端侧模型延迟、长上下文隐私记忆与高频刚需场景做到真正「离了它就回不去」，才能重新激活已经拉长到三至四年的消费者换机周期。'
      || char(10) || char(10)
      || '讨论引导：现在让你下定决心换一台新手机的最大动力是什么？是更强的续航和影像硬件，还是真正融入系统日常的端侧 AI 能力？'
      || char(10) || char(10)
      || '#Google #智能手机 #消费数码 #端侧AI'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- 9to5Google: https://9to5google.com/2026/12/23/pixel-11-pro-extended-look/',
    'https://9to5google.com/wp-content/uploads/sites/4/2026/10/Pixel-11-Pro-Canyon-9.jpg?quality=82&strip=all&resize=1200,628',
    '[{"url":"https://9to5google.com/wp-content/uploads/sites/4/2026/10/Pixel-11-Pro-Canyon-9.jpg?quality=82&strip=all&resize=1200,628","alt":"Google Pixel 11 Pro 机身设计与端侧 AI 深度评测配图"}]',
    '["Google","智能手机","消费数码","端侧AI"]',
    'zh',
    0,
    0,
    '2026-12-25T00:19:00.000Z',
    '2026-12-25T00:19:00.000Z'
  ),
  (
    'trend_20261225_0000_ecoflow_titan_5000_plus_review',
    'official_trends',
    '极端天气时代的家庭电力防线！EcoFlow Titan 5000 Plus 全屋储能系统深度评测'
      || char(10) || char(10)
      || '据 Wired 深度评测，EcoFlow 推出的 Titan 5000 Plus 全屋储能系统以模块化大容量电池、高功率并离网无缝切换与智能负载管理能力，瞄准北美及全球家庭在暴风雪、热浪与电网波动频发背景下的应急备电与峰谷套利需求，展现出消费级能源硬件向家庭基础设施演进的新趋势。'
      || char(10) || char(10)
      || '深度观察：家庭储能正在经历从「户外露营大号充电宝」到「分布式微电网节点」的关键跃迁。面对老化电网难以独自扛住极端气候与 AI 数据中心抢电的双重压力，新一代全屋储能的核心竞争力已不只是电芯容量和逆变器功率，而是软硬件一体的能源编排能力——能否在市电中断瞬间实现毫秒级 UPS 无缝接管、能否自动结合次日极端天气预警提前充满备用电量、能否在平时联动屋顶光伏与分时电价自动削峰填谷。当越来越多家庭装上可调度的储能节点，户用能源硬件也将从单纯的应急消费品演化为提升社会电网韧性的重要拼图。'
      || char(10) || char(10)
      || '讨论引导：随着极端天气与电价波动增多，你会考虑在家里配置便携大容量电源或全屋储能系统吗？你更看重停电应急安全感，还是峰谷电价省钱回本周期？'
      || char(10) || char(10)
      || '#绿色能源 #电网韧性 #极端天气 #消费电子'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Wired: https://www.wired.com/review/ecoflow-titan-5000-plus/',
    'https://media.wired.com/photos/6b2b1915edb0dafcbefd56af/191:100/w_1280,c_limit/Review--EcoFlow-Titan-5000-Plus-Whole-Home-Battery-Storage.jpg',
    '[{"url":"https://media.wired.com/photos/6b2b1915edb0dafcbefd56af/191:100/w_1280,c_limit/Review--EcoFlow-Titan-5000-Plus-Whole-Home-Battery-Storage.jpg","alt":"EcoFlow Titan 5000 Plus 全屋储能系统深度评测实拍配图"}]',
    '["绿色能源","电网韧性","极端天气","消费电子"]',
    'zh',
    0,
    0,
    '2026-12-25T00:20:00.000Z',
    '2026-12-25T00:20:00.000Z'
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
  'trend_20261225_0000_safepay_apple_radar_ransomware_claims',
  'trend_20261225_0000_trump_sweeping_ai_chips_export_bill',
  'trend_20261225_0000_gigabyte_ai_server_growth_outlook',
  'trend_20261225_0000_cathay_ai_bubble_three_indicators_tw_market',
  'trend_20261225_0000_costco_870_member_data_leak',
  'trend_20261225_0000_nasa_curiosity_valle_grande_record_tw',
  'trend_20261225_0000_hubble_haumea_egg_shaped_dwarf_planet',
  'trend_20261225_0000_spacex_orbital_data_centers_astronomy_debate',
  'trend_20261225_0000_cloudflare_tepd_disaggregation_multimodal',
  'trend_20261225_0000_cloudflare_autonomous_waf',
  'trend_20261225_0000_cloudflare_dos_protection_stun_turn',
  'trend_20261225_0000_cloudflare_defending_ai_powered_cyber_attacks',
  'trend_20261225_0000_cloudflare_global_rate_limiting',
  'trend_20261225_0000_cloudflare_oidc_workers_bindings',
  'trend_20261225_0000_cloudflare_radar_2026_year_in_review',
  'trend_20261225_0000_aws_ops_agent_finops_preview',
  'trend_20261225_0000_ios_27_icloud_photos_sync_immediately',
  'trend_20261225_0000_iphone_20_pro_spec_adjustment_debate',
  'trend_20261225_0000_pixel_11_pro_extended_review',
  'trend_20261225_0000_ecoflow_titan_5000_plus_review'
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
    'tt_20261225_0000_safepay_apple_radar_ransomware_claims',
    '2026-12-25:HK:safepay-apple-radar-ransomware-claims',
    'HK',
    'safepay-apple-radar-ransomware-claims',
    'safepay ransomware claims over 5000 apple radar records jan 14 deadline',
    '网络安全',
    '500+',
    500,
    96,
    '[{"title":"SafePay 勒索软件组织声称掌握 Apple 研发机密（逾 5000 条 Radar 记录，限期 1 月 14 日公开）","url":"https://unwire.hk/2026/12/25/safepay-apple-radar-ransomware-claims-deadline/tech-secure/","source":"unwire.hk","snippet":"Ransomware group SafePay claims possession of over 5,000 internal Apple Radar engineering records and set a January 14 leak deadline."}]',
    'unwire.hk',
    'published',
    'trend_20261225_0000_safepay_apple_radar_ransomware_claims',
    '2026-12-25T00:01:00.000Z',
    '2026-12-25T00:01:00.000Z',
    '2026-12-25T00:01:00.000Z'
  ),
  (
    'tt_20261225_0000_trump_sweeping_ai_chips_export_bill',
    '2026-12-25:HK:trump-sweeping-ai-chips-export-bill',
    'HK',
    'trump-sweeping-ai-chips-export-bill',
    'trump says he will sign sweeping ai chips export bill',
    '芯片管制',
    '2000+',
    2000,
    97,
    '[{"title":"Trump says he will sign sweeping AI chips export bill","url":"https://finance.yahoo.com/markets/article/trump-says-he-will-sign-sweeping-ai-chips-export-bill-report-183342997.html","source":"Yahoo Finance","snippet":"Donald Trump signaled plans to sign a sweeping AI chip export control bill, drawing intense focus across global compute supply chains and semiconductor equities."}]',
    'Yahoo Finance',
    'published',
    'trend_20261225_0000_trump_sweeping_ai_chips_export_bill',
    '2026-12-25T00:02:00.000Z',
    '2026-12-25T00:02:00.000Z',
    '2026-12-25T00:02:00.000Z'
  ),
  (
    'tt_20261225_0000_gigabyte_ai_server_growth_outlook',
    '2026-12-25:TW:gigabyte-ai-server-growth-outlook',
    'TW',
    'gigabyte-ai-server-growth-outlook',
    'gigabyte chairman ai server demand strong high growth outlook',
    'AI算力',
    '500+',
    500,
    93,
    '[{"title":"技嘉董事长叶培城回应市场逆风：AI 服务器需求强劲，明年仍瞄准高度成长","url":"https://finance.technews.tw/2026/12/24/2026-gigabyte/","source":"TechNews","snippet":"Gigabyte chairman Pei-Cheng Yeh addressed market headwinds, emphasizing sustained AI server order momentum and targeting strong growth next year."}]',
    'TechNews',
    'published',
    'trend_20261225_0000_gigabyte_ai_server_growth_outlook',
    '2026-12-25T00:03:00.000Z',
    '2026-12-25T00:03:00.000Z',
    '2026-12-25T00:03:00.000Z'
  ),
  (
    'tt_20261225_0000_cathay_ai_bubble_three_indicators_tw_market',
    '2026-12-25:TW:cathay-ai-bubble-three-indicators-tw-market',
    'TW',
    'cathay-ai-bubble-three-indicators-tw-market',
    'ai bubble three observation indicators cathay taiwan stock 47000',
    '人工智能',
    '500+',
    500,
    92,
    '[{"title":"AI 是否存在泡沫？国泰证期提出三大核心观察指标，逆势看台股 2027 挑战 47,000 点","url":"https://finance.technews.tw/2026/12/24/observation-indicators/","source":"TechNews","snippet":"Cathay Futures research outlined three core indicators to evaluate AI bubble concerns while forecasting Taiwan equities could challenge 47,000 points in 2027."}]',
    'TechNews',
    'published',
    'trend_20261225_0000_cathay_ai_bubble_three_indicators_tw_market',
    '2026-12-25T00:04:00.000Z',
    '2026-12-25T00:04:00.000Z',
    '2026-12-25T00:04:00.000Z'
  ),
  (
    'tt_20261225_0000_costco_870_member_data_leak',
    '2026-12-25:TW:costco-870-member-data-leak',
    'TW',
    'costco-870-member-data-leak',
    'costco discloses 870 member personal data leak notified',
    '数据泄露',
    '500+',
    500,
    94,
    '[{"title":"好市多（Costco）披露 870 笔会员个资外泄事件，已通知受影响会员并启动权益保障","url":"https://infosecu.technews.tw/2026/12/24/costco-870-member-data-leak-notified/","source":"TechNews","snippet":"Costco disclosed a personal data leak affecting 870 member records, notifying impacted customers and activating protection measures."}]',
    'TechNews',
    'published',
    'trend_20261225_0000_costco_870_member_data_leak',
    '2026-12-25T00:05:00.000Z',
    '2026-12-25T00:05:00.000Z',
    '2026-12-25T00:05:00.000Z'
  ),
  (
    'tt_20261225_0000_nasa_curiosity_valle_grande_record_tw',
    '2026-12-25:TW:nasa-curiosity-valle-grande-record-tw',
    'TW',
    'nasa-curiosity-valle-grande-record-tw',
    'nasa curiosity rover valle grande surpasses opportunity longest mars mission',
    '商业航天',
    '500+',
    500,
    94,
    '[{"title":"NASA 好奇号火星车值勤天数正式突破机遇号，成为人类史上服役时间最长火星巡视器","url":"https://technews.tw/2026/12/24/curiosity-rover-valle-grande-nasa-mars/","source":"TechNews","snippet":"NASA''s Curiosity rover surpassed Opportunity''s operating duration on Mars while exploring Valle Grande, setting a new longevity record."}]',
    'TechNews',
    'published',
    'trend_20261225_0000_nasa_curiosity_valle_grande_record_tw',
    '2026-12-25T00:06:00.000Z',
    '2026-12-25T00:06:00.000Z',
    '2026-12-25T00:06:00.000Z'
  ),
  (
    'tt_20261225_0000_hubble_haumea_egg_shaped_dwarf_planet',
    '2026-12-25:TW:hubble-haumea-egg-shaped-dwarf-planet',
    'TW',
    'hubble-haumea-egg-shaped-dwarf-planet',
    'nasa hubble 20 year data egg shaped dwarf planet haumea interior',
    '商业航天',
    '500+',
    500,
    92,
    '[{"title":"哈勃太空望远镜 20 年观测数据揭开蛋形矮行星妊神星内部结构：岩石核心外裹约 160 公里厚冰层","url":"https://technews.tw/2026/12/25/nasas-hubble-data-helps-crack-egg-shaped-dwarf-planets-interior/","source":"TechNews","snippet":"Two decades of Hubble Space Telescope observations revealed that egg-shaped dwarf planet Haumea has a rocky core encased in roughly 160 km of ice."}]',
    'TechNews',
    'published',
    'trend_20261225_0000_hubble_haumea_egg_shaped_dwarf_planet',
    '2026-12-25T00:07:00.000Z',
    '2026-12-25T00:07:00.000Z',
    '2026-12-25T00:07:00.000Z'
  ),
  (
    'tt_20261225_0000_spacex_orbital_data_centers_astronomy_debate',
    '2026-12-25:US:spacex-orbital-data-centers-astronomy-debate',
    'US',
    'spacex-orbital-data-centers-astronomy-debate',
    'spacex orbital data centers starmind astronomy night sky controversy',
    'SpaceX',
    '1000+',
    1000,
    96,
    '[{"title":"SpaceX orbital data centers spark astronomy backlash over night sky pollution","url":"https://www.theverge.com/science/1058124/spacex-orbital-data-centers-starmind-astronomy-night-sky","source":"The Verge","snippet":"Astronomers pushed back against SpaceX''s orbital data center ambitions, warning that massive compute satellite constellations threaten dark skies and astronomical research."}]',
    'The Verge',
    'published',
    'trend_20261225_0000_spacex_orbital_data_centers_astronomy_debate',
    '2026-12-25T00:08:00.000Z',
    '2026-12-25T00:08:00.000Z',
    '2026-12-25T00:08:00.000Z'
  ),
  (
    'tt_20261225_0000_cloudflare_tepd_disaggregation_multimodal',
    '2026-12-25:US:cloudflare-tepd-disaggregation-multimodal',
    'US',
    'cloudflare-tepd-disaggregation-multimodal',
    'cloudflare tepd disaggregation beyond prefill decode open source multimodal inference',
    'AI算力',
    '500+',
    500,
    96,
    '[{"title":"Beyond Prefill-Decode: TEPD disaggregation for scaling open-source multimodal inference","url":"https://blog.cloudflare.com/tepd-disaggregation/","source":"Cloudflare Blog","snippet":"Cloudflare introduced TEPD disaggregation, splitting tokenization, vision encoding, prefill, and decode stages to scale open-source multimodal LLM inference efficiently."}]',
    'Cloudflare Blog',
    'published',
    'trend_20261225_0000_cloudflare_tepd_disaggregation_multimodal',
    '2026-12-25T00:09:00.000Z',
    '2026-12-25T00:09:00.000Z',
    '2026-12-25T00:09:00.000Z'
  ),
  (
    'tt_20261225_0000_cloudflare_autonomous_waf',
    '2026-12-25:US:cloudflare-autonomous-waf',
    'US',
    'cloudflare-autonomous-waf',
    'cloudflare autonomous waf attack pattern recognition',
    '网络安全',
    '500+',
    500,
    95,
    '[{"title":"Introducing Cloudflare Autonomous WAF","url":"https://blog.cloudflare.com/autonomous-waf/","source":"Cloudflare Blog","snippet":"Cloudflare unveiled Autonomous WAF, leveraging behavioral attack pattern recognition to autonomously detect and mitigate novel web application threats."}]',
    'Cloudflare Blog',
    'published',
    'trend_20261225_0000_cloudflare_autonomous_waf',
    '2026-12-25T00:10:00.000Z',
    '2026-12-25T00:10:00.000Z',
    '2026-12-25T00:10:00.000Z'
  ),
  (
    'tt_20261225_0000_cloudflare_dos_protection_stun_turn',
    '2026-12-25:US:cloudflare-dos-protection-stun-turn',
    'US',
    'cloudflare-dos-protection-stun-turn',
    'cloudflare realtime dos protection stun turn udp flood',
    '网络安全',
    '500+',
    500,
    94,
    '[{"title":"DoS protection for STUN/TURN in Cloudflare Realtime","url":"https://blog.cloudflare.com/dos-protection-stun-turn/","source":"Cloudflare Blog","snippet":"Cloudflare detailed how its Realtime engineering team built low-latency UDP flood protection for global STUN and TURN media relay infrastructure."}]',
    'Cloudflare Blog',
    'published',
    'trend_20261225_0000_cloudflare_dos_protection_stun_turn',
    '2026-12-25T00:11:00.000Z',
    '2026-12-25T00:11:00.000Z',
    '2026-12-25T00:11:00.000Z'
  ),
  (
    'tt_20261225_0000_cloudflare_defending_ai_powered_cyber_attacks',
    '2026-12-25:US:cloudflare-defending-ai-powered-cyber-attacks',
    'US',
    'cloudflare-defending-ai-powered-cyber-attacks',
    'cloudflare defending against ai powered cyber attacks lessons learned',
    'AI安全',
    '500+',
    500,
    96,
    '[{"title":"Defending against AI-powered cyber attacks: strategies and lessons learned","url":"https://blog.cloudflare.com/defending-against-ai-powered-cyber-attacks/","source":"Cloudflare Blog","snippet":"Cloudflare shared frontline defensive strategies and operational lessons from countering automated AI-assisted cyber attacks at scale."}]',
    'Cloudflare Blog',
    'published',
    'trend_20261225_0000_cloudflare_defending_ai_powered_cyber_attacks',
    '2026-12-25T00:12:00.000Z',
    '2026-12-25T00:12:00.000Z',
    '2026-12-25T00:12:00.000Z'
  ),
  (
    'tt_20261225_0000_cloudflare_global_rate_limiting',
    '2026-12-25:US:cloudflare-global-rate-limiting',
    'US',
    'cloudflare-global-rate-limiting',
    'cloudflare global rate limiting unified edge enforcement',
    '高可用架构',
    '500+',
    500,
    95,
    '[{"title":"Global Rate Limiting across Cloudflare''s edge network","url":"https://blog.cloudflare.com/global-rate-limiting/","source":"Cloudflare Blog","snippet":"Cloudflare introduced Global Rate Limiting to enforce consistent, precise request rate controls across its worldwide edge network."}]',
    'Cloudflare Blog',
    'published',
    'trend_20261225_0000_cloudflare_global_rate_limiting',
    '2026-12-25T00:13:00.000Z',
    '2026-12-25T00:13:00.000Z',
    '2026-12-25T00:13:00.000Z'
  ),
  (
    'tt_20261225_0000_cloudflare_oidc_workers_bindings',
    '2026-12-25:US:cloudflare-oidc-workers-bindings',
    'US',
    'cloudflare-oidc-workers-bindings',
    'cloudflare workers native oidc bindings secretless cloud authentication',
    '零信任',
    '500+',
    500,
    95,
    '[{"title":"Native OIDC bindings for Cloudflare Workers","url":"https://blog.cloudflare.com/oidc-workers-bindings/","source":"Cloudflare Blog","snippet":"Cloudflare launched native OIDC bindings for Workers, enabling secretless cloud authentication without exposing raw long-lived credentials to application code."}]',
    'Cloudflare Blog',
    'published',
    'trend_20261225_0000_cloudflare_oidc_workers_bindings',
    '2026-12-25T00:14:00.000Z',
    '2026-12-25T00:14:00.000Z',
    '2026-12-25T00:14:00.000Z'
  ),
  (
    'tt_20261225_0000_cloudflare_radar_2026_year_in_review',
    '2026-12-25:US:cloudflare-radar-2026-year-in-review',
    'US',
    'cloudflare-radar-2026-year-in-review',
    'cloudflare radar 2026 year in review global traffic ai bots security',
    '基础设施',
    '1000+',
    1000,
    96,
    '[{"title":"Cloudflare Radar 2026 Year in Review","url":"https://blog.cloudflare.com/radar-2026-year-in-review/","source":"Cloudflare Blog","snippet":"Cloudflare''s 2026 Radar Year in Review analyzed global internet traffic patterns, surging AI crawler activity, protocol adoption, and major cybersecurity shifts."}]',
    'Cloudflare Blog',
    'published',
    'trend_20261225_0000_cloudflare_radar_2026_year_in_review',
    '2026-12-25T00:15:00.000Z',
    '2026-12-25T00:15:00.000Z',
    '2026-12-25T00:15:00.000Z'
  ),
  (
    'tt_20261225_0000_aws_ops_agent_finops_preview',
    '2026-12-25:US:aws-ops-agent-finops-preview',
    'US',
    'aws-ops-agent-finops-preview',
    'aws ops agent for finops preview organizations cost analysis',
    'AIAgent',
    '500+',
    500,
    95,
    '[{"title":"AWS Ops Agent for FinOps (Preview): Analyze costs across your organization in AWS Organizations","url":"https://aws.amazon.com/blogs/aws/aws-ops-agent-for-finops-preview-analyze-costs-across-your-organization-in-aws-organizations-and-ask-cost-questions-from-aws-ops-agent/","source":"AWS News Blog","snippet":"AWS previewed Ops Agent for FinOps, enabling cross-account cloud cost analysis and natural-language cost investigations across AWS Organizations."}]',
    'AWS News Blog',
    'published',
    'trend_20261225_0000_aws_ops_agent_finops_preview',
    '2026-12-25T00:16:00.000Z',
    '2026-12-25T00:16:00.000Z',
    '2026-12-25T00:16:00.000Z'
  ),
  (
    'tt_20261225_0000_ios_27_icloud_photos_sync_immediately',
    '2026-12-25:US:ios-27-icloud-photos-sync-immediately',
    'US',
    'ios-27-icloud-photos-sync-immediately',
    'ios 27 icloud photos sync immediately button',
    '苹果',
    '500+',
    500,
    93,
    '[{"title":"iOS 27 adds Sync Immediately shortcut for iCloud Photos","url":"https://9to5mac.com/2026/12/24/ios-27-icloud-photos-sync-immediately/","source":"9to5Mac","snippet":"Apple introduced a Sync Immediately action for iCloud Photos in iOS 27, letting users force instant cross-device photo uploads without waiting on background scheduling."}]',
    '9to5Mac',
    'published',
    'trend_20261225_0000_ios_27_icloud_photos_sync_immediately',
    '2026-12-25T00:17:00.000Z',
    '2026-12-25T00:17:00.000Z',
    '2026-12-25T00:17:00.000Z'
  ),
  (
    'tt_20261225_0000_iphone_20_pro_spec_adjustment_debate',
    '2026-12-25:US:iphone-20-pro-spec-adjustment-debate',
    'US',
    'iphone-20-pro-spec-adjustment-debate',
    'would a spec reduction for iphone 20 pro even matter',
    '苹果',
    '500+',
    500,
    92,
    '[{"title":"Would a spec reduction for the iPhone 20 Pro even matter?","url":"https://9to5mac.com/2026/12/24/would-a-spec-reduction-for-the-iphone-20-pro-even-matter/","source":"9to5Mac","snippet":"Rumors of selective hardware adjustments for the iPhone 20 Pro sparked debate over whether flagship smartphone spec escalation has reached an inflection point."}]',
    '9to5Mac',
    'published',
    'trend_20261225_0000_iphone_20_pro_spec_adjustment_debate',
    '2026-12-25T00:18:00.000Z',
    '2026-12-25T00:18:00.000Z',
    '2026-12-25T00:18:00.000Z'
  ),
  (
    'tt_20261225_0000_pixel_11_pro_extended_review',
    '2026-12-25:US:pixel-11-pro-extended-review',
    'US',
    'pixel-11-pro-extended-review',
    'pixel 11 pro extended look review on device ai camera',
    'Google',
    '500+',
    500,
    93,
    '[{"title":"Pixel 11 Pro extended look review","url":"https://9to5google.com/2026/12/23/pixel-11-pro-extended-look/","source":"9to5Google","snippet":"An extended look at Google''s Pixel 11 Pro evaluates whether refined on-device AI and computational photography justify upgrading under a familiar design."}]',
    '9to5Google',
    'published',
    'trend_20261225_0000_pixel_11_pro_extended_review',
    '2026-12-25T00:19:00.000Z',
    '2026-12-25T00:19:00.000Z',
    '2026-12-25T00:19:00.000Z'
  ),
  (
    'tt_20261225_0000_ecoflow_titan_5000_plus_review',
    '2026-12-25:US:ecoflow-titan-5000-plus-review',
    'US',
    'ecoflow-titan-5000-plus-review',
    'ecoflow titan 5000 plus whole home battery storage review wired',
    '绿色能源',
    '500+',
    500,
    93,
    '[{"title":"EcoFlow Titan 5000 Plus Review: Whole-Home Battery Storage","url":"https://www.wired.com/review/ecoflow-titan-5000-plus/","source":"Wired","snippet":"Wired reviewed the EcoFlow Titan 5000 Plus whole-home battery storage system, assessing its backup resilience and smart energy management for extreme weather."}]',
    'Wired',
    'published',
    'trend_20261225_0000_ecoflow_titan_5000_plus_review',
    '2026-12-25T00:20:00.000Z',
    '2026-12-25T00:20:00.000Z',
    '2026-12-25T00:20:00.000Z'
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
