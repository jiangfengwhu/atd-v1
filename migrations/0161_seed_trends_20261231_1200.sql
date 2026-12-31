-- Idempotent seed migration for 2026-12-31 12:00 UTC batch of 20 AI-polished Chinese trend posts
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
    'trend_20261231_1200_intel_eyes_acquiring_chip_startup_rosaiclabs',
    'official_trends',
    '英特尔据传拟收购芯片初创公司 RosaicLabs，借外延并购提振 CPU 业务增长'
      || char(10) || char(10)
      || '据 Yahoo Finance 报道，英特尔（Intel）据传正考虑收购芯片初创企业 RosaicLabs，以期强化其核心 CPU 产品线并提振服务器与客户端处理器销售表现。报道同时提及，英特尔 CEO 陈立武（Lip-Bu Tan）此前在与投资人 Gavin Baker 的公开对谈中，曾释放出通过并购芯片初创公司补齐架构与研发拼图的信号。'
      || char(10) || char(10)
      || '深度观察：在 AI 算力资本开支高度向 GPU 与定制加速卡倾斜的当下，传统通用 CPU 厂商面临份额与利润率的双重挤压。通过并购高敏捷度芯片设计初创团队，英特尔有望缩短前沿微架构、异构互连或 AI 协同调度特性的落地周期，但后续如何避免并购整合内耗、确保新架构与自身先进制程及封装路线图紧密咬合，仍是检验管理层执行力的关键。'
      || char(10) || char(10)
      || '讨论引导：在英特尔推进战略转型的关键窗口期，你认为外延并购芯片初创公司能有效提振其 CPU 竞争力吗？抑或应该把资源更集中地投入代工良率与既有架构迭代？'
      || char(10) || char(10)
      || '#英特尔 #半导体 #AI芯片 #资本市场'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Yahoo Finance: https://finance.yahoo.com/technology/articles/intel-reportedly-eyes-acquiring-chip-180709761.html',
    'https://s.yimg.com/lo/mysterio/api/3ded621e735e9455e6120514c934b937bf016a02eea2349f53883abf82d9d709/lightyear_networkapi/resizefill_w1200%3Bquality_80%3Bformat_webp/https%3A%2F%2Fmedia.zenfs.com%2Fen%2Fstocktwits_383%2F4c04d80085474eb0b71af2e72547d383',
    '[{"url":"https://s.yimg.com/lo/mysterio/api/3ded621e735e9455e6120514c934b937bf016a02eea2349f53883abf82d9d709/lightyear_networkapi/resizefill_w1200%3Bquality_80%3Bformat_webp/https%3A%2F%2Fmedia.zenfs.com%2Fen%2Fstocktwits_383%2F4c04d80085474eb0b71af2e72547d383","alt":"英特尔拟收购芯片初创公司 RosaicLabs 以提振 CPU 业务新闻配图"}]',
    '["英特尔","半导体","AI芯片","资本市场"]',
    'zh',
    0,
    0,
    '2026-12-31T12:01:00.000Z',
    '2026-12-31T12:01:00.000Z'
  ),
  (
    'trend_20261231_1200_india_starlink_jio_oneweb_satellite_spectrum_wait',
    'official_trends',
    'Starlink、Jio 与 OneWeb 均已获印度卫星互联网牌照，但正式商用仍待频谱落地'
      || char(10) || char(10)
      || '据 The Policy Edge 报道，SpaceX 旗下 Starlink、印度本土巨头 Jio 以及 OneWeb 目前均已取得印度卫星互联网运营牌照，并证明满足当地安全与技术合规要求。不过，印度联邦院 12 月发布的官方答复显示，三家运营商距离全面商用仍卡在频谱分配规则与最终审批时间表环节。'
      || char(10) || char(10)
      || '深度观察：低轨卫星宽带（LEO）进入人口大国市场，牌照准入只是第一道门槛，频谱采用行政指配还是公开拍卖、地面信关站（Gateway）本地化合规以及与传统地面蜂窝运营商的频段共存协调，才是决定商业模型能否跑通的底层变量。频谱归属一日未落锤，星座在南亚地区的终端补贴、容量规划与回传网络建设就难以进入规模化冲刺阶段。'
      || char(10) || char(10)
      || '讨论引导：在人口密集且地面 4G/5G 资费极低的新兴市场中，你认为 Starlink 等卫星互联网服务主要承担偏远地区补盲角色，还是有机会切入主流宽带竞争？'
      || char(10) || char(10)
      || '#商业航天 #SpaceX #基础设施 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- The Policy Edge: https://www.policyedge.in/p/starlink-jio-and-oneweb-hold-satellite-internet-licences-but-launch-still-awaits-spectrum',
    'https://www.policyedge.in/images/og-image.png',
    '[{"url":"https://www.policyedge.in/images/og-image.png","alt":"Starlink、Jio 与 OneWeb 持有印度卫星互联网牌照但等待频谱分配专题配图"}]',
    '["商业航天","SpaceX","基础设施","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-31T12:02:00.000Z',
    '2026-12-31T12:02:00.000Z'
  ),
  (
    'trend_20261231_1200_russia_threatened_starlink_satellites_wsj',
    'official_trends',
    '《华尔街日报》曝俄方曾警告打击 Starlink 卫星，商业低轨星座安全边界引热议'
      || char(10) || char(10)
      || '据 Semafor 援引《华尔街日报》报道，俄罗斯方面此前曾向埃隆·马斯克发出警告，称由于乌克兰军队在战场上持续使用星链通信技术，俄方可能开始将 Starlink 低轨卫星列为反制打击目标。这一披露再度把商业航天基础设施卷入地缘冲突的风险推至聚光灯下。'
      || char(10) || char(10)
      || '深度观察：以 Starlink 为代表的巨型低轨星座，凭借数千颗分布式节点的冗余拓扑与快速补网发射能力，在抗毁性上远超传统高轨通信卫星，但也因其兼具民用宽带与高韧性应急通信属性，成为现代通信底座中最敏感的节点之一。从系统工程角度看，提升星间激光链路（ISL）动态重路由能力、抗电子干扰波形设计以及轨道碎片避碰自动化，已成为下一代商业航天基础设施的刚性需求。'
      || char(10) || char(10)
      || '讨论引导：当私营商业卫星星座承担起准国家级关键通信基础设施职能时，你认为国际社会应如何界定其安全边界与轨道资产保护准则？'
      || char(10) || char(10)
      || '#商业航天 #SpaceX #基础设施 #公共安全'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Semafor: https://www.semafor.com/article/12/30/2026/russia-threatened-starlink-satellites-wsj-reports',
    'https://img.semafor.com/5f52b707d09804263c12ce5869e7db8623c5687a-3810x2648.jpg?rect=0,324,3810,2000&w=1200&h=630&q=75&auto=format',
    '[{"url":"https://img.semafor.com/5f52b707d09804263c12ce5869e7db8623c5687a-3810x2648.jpg?rect=0,324,3810,2000&w=1200&h=630&q=75&auto=format","alt":"俄方曾警告 Starlink 卫星安全与商业低轨星座风险新闻配图"}]',
    '["商业航天","SpaceX","基础设施","公共安全"]',
    'zh',
    0,
    0,
    '2026-12-31T12:03:00.000Z',
    '2026-12-31T12:03:00.000Z'
  ),
  (
    'trend_20261231_1200_anthropic_targeted_cyberattack_ai_core_code',
    'official_trends',
    '继 Google 与 Mistral 后 Anthropic 亦遭定向网络攻击，目标直指 AI 核心代码'
      || char(10) || char(10)
      || '据希腊媒体 In.gr 报道，在 Google 与法国大模型厂商 Mistral 先后遭遇针对人工智能核心资产的入侵事件之后，Anthropic 也被曝成为高阶网络攻击者的目标，攻击方企图窃取其核心 AI 模型相关代码。Anthropic 方面更坦言，此次入侵能够被及时察觉并阻断存在一定“运气成分”。'
      || char(10) || char(10)
      || '深度观察：前沿基础模型的权重文件、训练管线脚本与对齐算法，已成为当前全球安全对抗中价值密度最高的数字资产。实验室承认“靠运气发现入侵”，暴露出研发高速迭代环境下代码仓权限收敛、CI/CD 凭据轮换以及异常数据外流检测（DLP）的现实短板。AI 安全不仅要防御外部提示词注入，更须在内部研发网建立硬件级密钥隔离、最小权限访问与全链路行为基线审计。'
      || char(10) || char(10)
      || '讨论引导：面对国家级与高级持续性威胁（APT）对大模型权重与核心代码的定向窃密，你认为头部 AI 实验室应该采取多高强度的物理与逻辑隔离措施？'
      || char(10) || char(10)
      || '#Anthropic #AI安全 #网络安全 #数据安全'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- In.gr: https://www.in.gr/2026/12/31/in-science/ai/kai-i-anthropic-stoxos-kyvernoepithesis-gia-ton-xryso-kodika-tis-ai/',
    'https://www.in.gr/wp-content/uploads/2026/12/2026-12-21T130002Z_2104864521_RC2CCPA6SOIA_RTRMADP_5_ANTHROPIC-IPO-ogimage.jpg',
    '[{"url":"https://www.in.gr/wp-content/uploads/2026/12/2026-12-21T130002Z_2104864521_RC2CCPA6SOIA_RTRMADP_5_ANTHROPIC-IPO-ogimage.jpg","alt":"Anthropic 成为针对 AI 核心代码网络攻击目标新闻配图"}]',
    '["Anthropic","AI安全","网络安全","数据安全"]',
    'zh',
    0,
    0,
    '2026-12-31T12:04:00.000Z',
    '2026-12-31T12:04:00.000Z'
  ),
  (
    'trend_20261231_1200_france_titres_intrusion_driving_license_portal_suspended',
    'official_trends',
    '法国国家证件平台 France Titres 遭入侵，驾照申请网站预防性暂停服务'
      || char(10) || char(10)
      || '据法国媒体 BFM 报道，法国内政部长 Laurent Nuñez 公开证实国家安全证件管理平台 France Titres 遭遇系统入侵事件。为防止潜在攻击面扩散并保护公民身份数据安全，法国政府已预防性暂停驾照申请处理门户网站，安全应急团队正在全面开展溯源取证与系统加固核查。'
      || char(10) || char(10)
      || '深度观察：身份证、护照与驾照等国家数字证件平台属于典型的“高价值集中式身份库”，一旦边界网关或第三方接入接口被突破，极易引发大规模公民 PII 数据泄露。预防性断网熔断虽会造成短期政务办理停摆，却是在未摸清攻击者持久化驻留路径前的务实止损手段；长远来看，数字政务平台需要通过微服务域隔离、只读静态降级页与自动化密钥吊销机制降低停服冲击半径。'
      || char(10) || char(10)
      || '讨论引导：当国家级数字政务系统检测到可疑入侵痕迹时，你认为应该优先全面熔断停服彻查，还是通过细粒度权限隔离维持部分便民查询在线？'
      || char(10) || char(10)
      || '#网络安全 #数字政务 #应急响应 #高可用架构'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- BFM: https://www.bfmtv.com/tech/cybersecurite/nous-avons-eu-une-intrusion-dans-le-systeme-de-france-titres-le-site-de-traitement-des-permis-de-conduire-suspendu-preventivement-apres-une-suspicion-de-cyberattaque_AD-202612310225.html',
    'https://io-fsly-bfmtv.cdn.nextradiotv.com/8P1SJeZtlMO94cS9O3Kiv8QHJ1c=/0x28:2048x1180/2048x0/images/France-Veranne-20-avril-2026-Une-cyberattaque-a-ete-lancee-ce-lundi-20-avril-2026-a-l-Agence-nationale-des-documents-securises-l-ANTS-2273909.jpg',
    '[{"url":"https://io-fsly-bfmtv.cdn.nextradiotv.com/8P1SJeZtlMO94cS9O3Kiv8QHJ1c=/0x28:2048x1180/2048x0/images/France-Veranne-20-avril-2026-Une-cyberattaque-a-ete-lancee-ce-lundi-20-avril-2026-a-l-Agence-nationale-des-documents-securises-l-ANTS-2273909.jpg","alt":"法国国家安全证件平台 France Titres 遭入侵并暂停驾照申请网站新闻配图"}]',
    '["网络安全","数字政务","应急响应","高可用架构"]',
    'zh',
    0,
    0,
    '2026-12-31T12:05:00.000Z',
    '2026-12-31T12:05:00.000Z'
  ),
  (
    'trend_20261231_1200_slovakia_bank_cyberattack_51_customers_over_1m_eur',
    'official_trends',
    '斯洛伐克一商业银行遭网络攻击，51 名客户超 100 万欧元存款被非法转走'
      || char(10) || char(10)
      || '据 iefimerida.gr 报道，斯洛伐克一家商业银行近日遭遇严重网络攻击，共有 51 名客户账户中的资金被异常划转，累计涉案金额超过 100 万欧元。事件迅速引发欧洲金融安全界关注，再次暴露出银行线上渠道身份校验与大额实时风控拦截环节的潜在漏洞。'
      || char(10) || char(10)
      || '深度观察：在即时支付（SEPA Instant）加速普及的欧洲银行业，资金清算时间被压缩至秒级，留给事后人工核查与资金追回的窗口几乎归零。这要求商业银行必须将风控防线大幅前移，结合设备指纹漂移检测、会话劫持识别、跨账户图谱异常关联以及高风险转账强二次生物/硬件签名（FIDO2/Passkey），并在毫秒级完成自动限额冻结与应急熔断。'
      || char(10) || char(10)
      || '讨论引导：在追求“秒级到账”的现代数字银行体验中，你是否愿意接受大额陌生收款人转账增加强制延迟冷静期或硬件密钥校验？'
      || char(10) || char(10)
      || '#网络安全 #金融安全 #数据泄露 #应急响应'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- iefimerida.gr: https://www.iefimerida.gr/kosmos/kybernoepithesi-trapeza-slobakia-katatheseis-pelaton',
    'https://www.iefimerida.gr/sites/default/files/styles/facebook/public/2026-11/hacker.jpg?itok=vKfEaduw',
    '[{"url":"https://www.iefimerida.gr/sites/default/files/styles/facebook/public/2026-11/hacker.jpg?itok=vKfEaduw","alt":"斯洛伐克商业银行遭网络攻击致 51 名客户超百万欧元存款被盗新闻配图"}]',
    '["网络安全","金融安全","数据泄露","应急响应"]',
    'zh',
    0,
    0,
    '2026-12-31T12:06:00.000Z',
    '2026-12-31T12:06:00.000Z'
  ),
  (
    'trend_20261231_1200_portugal_cga_pension_portal_outage_shared_infra',
    'official_trends',
    '葡萄牙公共养老金门户 CGA 服务中断，共享底层基础设施隐患浮出水面'
      || char(10) || char(10)
      || '据葡萄牙《晨邮报》（Correio da Manhã）报道，葡萄牙公共养老金管理机构 Caixa Geral de Aposentações（CGA）在线服务平台突发不可用故障，导致大批退休受益人无法核验养老金核算依据与待遇明细。报道指出，CGA 与当地国有银行体系共享部分底层技术基础设施组件。'
      || char(10) || char(10)
      || '深度观察：跨机构共用底层主机、身份认证目录或数据库集群虽然在早期能降低采购与运维成本，却极易埋下“隐性耦合与故障级联”的架构隐患——当某一关联系统的年末批处理、账务结息或变更发布触发资源争抢时，另一民生核心门户便可能同步失能。构建高可用数字政务底座，必须落实租户级故障域隔离（Blast Radius Isolation）、独立限流舱壁以及年末峰值前的混沌工程演练。'
      || char(10) || char(10)
      || '讨论引导：在政务与金融等关键民生系统中，你认为应该如何平衡“集约化共享基础设施降本”与“物理/逻辑独立部署防级联故障”？'
      || char(10) || char(10)
      || '#高可用架构 #数字政务 #基础设施 #企业运维'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Correio da Manhã: https://www.cmjornal.pt/economia/detalhe/caixa-geral-de-aposentacoes-indisponivel-trava-validacao-das-pensoes',
    'https://cdn.cmjornal.pt/images/2026-10/img_1280x721uu2026-10-29-18-23-35-2318074.jpg',
    '[{"url":"https://cdn.cmjornal.pt/images/2026-10/img_1280x721uu2026-10-29-18-23-35-2318074.jpg","alt":"葡萄牙公共养老金平台 CGA 服务中断影响养老金核算验证新闻配图"}]',
    '["高可用架构","数字政务","基础设施","企业运维"]',
    'zh',
    0,
    0,
    '2026-12-31T12:07:00.000Z',
    '2026-12-31T12:07:00.000Z'
  ),
  (
    'trend_20261231_1200_montgomery_911_emergency_communications_outage',
    'official_trends',
    '美国蒙哥马利市 911 应急通信系统一度中断，单点供电线路受损暴露调度脆弱性'
      || char(10) || char(10)
      || '据 Montgomery Independent 报道，美国阿拉巴马州蒙哥马利市政府发布官方声明证实，12 月 29 日一起商用车辆撞击供电线路的意外事故，直接导致该市 911 应急通信呼叫系统出现阶段性中断，凸显出关键公共安全调度链路对单一物理供电与传输节点的依赖风险。'
      || char(10) || char(10)
      || '深度观察：911 等生命线级应急通信网络在设计规范上本应满足最高等级的可用性目标，但在实际市政演进过程中，最后一公里的双路由光缆同沟敷设、接入机房单路市电引入或备用 UPS/柴油发电机切换链路老化，往往成为真实故障中的“阿喀琉斯之踵”。向下一代 IP 化应急调度系统（NG911）演进时，除了云端跨区域呼叫溢出路由，物理层异路双供电与定期带载断电演练同样不可或缺。'
      || char(10) || char(10)
      || '讨论引导：面对外力施工或交通事故引发的关键通信中断，你认为城市应急调度系统最该优先补齐的是异地云容灾路由，还是基层机房物理双冗余？'
      || char(10) || char(10)
      || '#高可用架构 #公共安全 #基础设施 #应急响应'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Montgomery Independent: https://www.montgomeryindependent.com/crime/city-of-montgomery-statement-regarding-december-29-emergency-communications-outage/article_33a26262-8ec5-4e39-9b56-03c0b6a3cde0.html',
    'https://bloximages.newyork1.vip.townnews.com/montgomeryindependent.com/content/tncms/assets/v3/editorial/c/98/c9847e46-4443-4db1-829a-ce9b22252b98/6b3584b4efe89.image.jpg?crop=1440%2C756%2C0%2C342&resize=1200%2C630&order=crop%2Cresize',
    '[{"url":"https://bloximages.newyork1.vip.townnews.com/montgomeryindependent.com/content/tncms/assets/v3/editorial/c/98/c9847e46-4443-4db1-829a-ce9b22252b98/6b3584b4efe89.image.jpg?crop=1440%2C756%2C0%2C342&resize=1200%2C630&order=crop%2Cresize","alt":"美国蒙哥马利市发布 12 月 29 日 911 应急通信中断事件官方声明配图"}]',
    '["高可用架构","公共安全","基础设施","应急响应"]',
    'zh',
    0,
    0,
    '2026-12-31T12:08:00.000Z',
    '2026-12-31T12:08:00.000Z'
  ),
  (
    'trend_20261231_1200_eth_zurich_dune_sandworm_seabed_burrowing_robot',
    'official_trends',
    '苏黎世联邦理工学院造出《沙丘》同款“沙虫”仿生机器人，瞄准海底线缆与深海作业'
      || char(10) || char(10)
      || '据芬兰科技媒体 Tekniikan Maailma 报道，瑞士苏黎世联邦理工学院（ETH Zürich）研究团队受科幻作品《沙丘》中沙虫运动机制的启发，成功研发出一款能够自主钻入土壤与松散沉积层并灵活转向的仿生钻地机器人，未来有望应用于海底通信线缆掩埋铺设、海上风电地基勘测及极端环境地质巡检。'
      || char(10) || char(10)
      || '深度观察：传统海底光缆与海缆掩埋作业高度依赖大型工程船拖曳重型犁具，不仅能耗高、对海床生态扰动大，在复杂礁石与深海高压区域更是受限。仿生钻地机器人通过流化前端颗粒介质与蠕动式推进结构大幅降低行进阻力，若后续能攻克深海耐压密封、水下无 GPS 惯性/声学定位以及长续航供能瓶颈，将为全球海底关键基础设施运维开辟低成本自动化新路径。'
      || char(10) || char(10)
      || '讨论引导：在海底光缆保护、深海矿产勘探与地下管网巡检这三大场景中，你最看好仿生钻地机器人在哪个领域率先实现商业化落地？'
      || char(10) || char(10)
      || '#机器人 #硬科技 #基础设施 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Tekniikan Maailma: https://tekniikanmaailma.fi/dyynin-hiekkamadot-saivat-todellisen-vastineen-sille-kaavaillaan-toita-merenpohjassa/',
    'https://tekniikanmaailma.fi/wp-content/uploads/2026/12/dyynihiekkamato1211.webp',
    '[{"url":"https://tekniikanmaailma.fi/wp-content/uploads/2026/12/dyynihiekkamato1211.webp","alt":"苏黎世联邦理工学院受《沙丘》沙虫启发研发的海底沉积层仿生钻地机器人配图"}]',
    '["机器人","硬科技","基础设施","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-31T12:09:00.000Z',
    '2026-12-31T12:09:00.000Z'
  ),
  (
    'trend_20261231_1200_eurogamer_gta6_must_not_be_last_game_of_its_kind',
    'official_trends',
    'Eurogamer 深度警示：绝不能让《GTA 6》成为超大型单人开放世界游戏的“绝唱”'
      || char(10) || char(10)
      || '据英国知名游戏媒体 Eurogamer 专栏评论，《GTA 6》虽被其评为 2027 年度游戏，但整个游戏产业正面临严峻的结构性忧虑——动辄十年以上的开发周期与十亿美元级研发预算，让外界担心这部现象级作品可能成为同类超大规模单人开放世界游戏的绝唱，文章呼吁行业探索更具可持续性的内容生产方式。'
      || char(10) || char(10)
      || '深度观察：3A 开放世界游戏的工业化军备竞赛已逼近人力与资本的边际极限，海量高精度美术资产、复杂 NPC 生态模拟与全平台性能优化令单一项目容错率几乎归零。要让大型单人开放世界继续繁荣，游戏引擎与工具链必须在程序化内容生成（PCG）、模块化世界资产复用、自动化 QA 回归测试以及 AI 辅助管线上实现数量级提效，把研发周期重新拉回可控区间。'
      || char(10) || char(10)
      || '讨论引导：作为玩家或开发者，你更期待厂商每十年憋出一款极致庞杂的“超级 3A”，还是通过更高效的管线每三四年推出体量适中、玩法更紧凑的开放世界新作？'
      || char(10) || char(10)
      || '#GTA6 #游戏开发 #开放世界 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Eurogamer.net: https://www.eurogamer.net/gta-6-game-of-the-year-cannot-be-last-game-of-its-kind',
    'https://assetsio.gnwcdn.com/gta-6-jason-and-lucia-clubbing.jpg?width=1200&height=630&fit=crop&enable=upscale&auto=webp',
    '[{"url":"https://assetsio.gnwcdn.com/gta-6-jason-and-lucia-clubbing.jpg?width=1200&height=630&fit=crop&enable=upscale&auto=webp","alt":"Eurogamer 关于《GTA 6》与超大型开放世界游戏研发可持续性的专栏配图"}]',
    '["GTA6","游戏开发","开放世界","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-31T12:10:00.000Z',
    '2026-12-31T12:10:00.000Z'
  ),
  (
    'trend_20261231_1200_fnatic_esports_sold_1_88m_gbp_cancelled_debt',
    'official_trends',
    '老牌电竞豪门 Fnatic 以 188 万英镑出售，其中 88% 为债务抵消折射行业估值回归'
      || char(10) || char(10)
      || '据电竞媒体 Pley.gg 披露，拥有二十余年历史的欧洲老牌电竞俱乐部 Fnatic 在破产托管程序中以 188 万英镑的总对价完成出售。值得注意的是，这笔交易中有高达 165 万英镑属于既有债务抵消，实际现金对价仅约 28.2 万英镑，直观折射出全球电竞俱乐部估值深度回调与商业变现承压的现状。'
      || char(10) || char(10)
      || '深度观察：过去数年间，资本曾将顶级电竞战队按传统职业体育联盟特许经营权逻辑给予高溢价，但现实中俱乐部既缺乏游戏版权主导权，又高度依赖品牌赞助周期与单点赛事奖金，现金流长期难以覆盖高昂选手薪酬与全球化运营成本。随着“电竞寒冬”出清，未来能活下来的俱乐部必须在自有外设硬件、数字会员社区、游戏内虚拟道具分成以及精益化成本结构上建立可验证的正向单位经济模型。'
      || char(10) || char(10)
      || '讨论引导：连 Fnatic 这样的老牌豪门都面临现金对价缩水，你认为电竞俱乐部未来最靠谱的商业化出路是游戏内数字分成、硬件周边，还是回归轻资产 MCN 模式？'
      || char(10) || char(10)
      || '#游戏开发 #资本市场 #行业观察 #内容生态'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Pley.gg: https://pley.gg/cs2/fnatic-sold-for-1-88m-mostly-cancelled-debt/',
    'https://pley.gg/app/uploads/2026/12/fnatic-sale-88-percent-debt.jpg',
    '[{"url":"https://pley.gg/app/uploads/2026/12/fnatic-sale-88-percent-debt.jpg","alt":"欧洲老牌电竞俱乐部 Fnatic 以 188 万英镑出售且大部分为债务抵消新闻配图"}]',
    '["游戏开发","资本市场","行业观察","内容生态"]',
    'zh',
    0,
    0,
    '2026-12-31T12:11:00.000Z',
    '2026-12-31T12:11:00.000Z'
  ),
  (
    'trend_20261231_1200_orange_poland_canal_plus_eight_channels_deal',
    'official_trends',
    'Orange 波兰跨年前夜与 CANAL+ 达成新协议，逆转下架计划保留 8 个热门频道'
      || char(10) || char(10)
      || '据波兰科技媒体 ITHardware 报道，电信运营商 Orange Polska 在 1 月 1 日合约到期大限前夕与媒体集团 CANAL+ 达成全新内容分销协议，正式撤销此前的频道下架通知，为 IPTV 与付费电视订阅用户保留了 8 个核心热门频道，避免新年伊始出现大规模内容断档。'
      || char(10) || char(10)
      || '深度观察：电信运营商 IPTV 业务正处在传统线性电视频道与流媒体聚合平台（Super-Aggregator）转型的夹缝期。版权方频繁在年度续约节点提高分销报价，而运营商则需在内容成本飙升与宽带捆绑用户流失（Churn）之间精准权衡。通过引入跨屏 OTT 权益捆绑、精细化按包计费与智能推荐数据回流，运营商与内容方正从零和博弈转向联合留存合作。'
      || char(10) || char(10)
      || '讨论引导：在流媒体应用遍地开花的今天，你还会因为宽带运营商赠送或捆绑的 IPTV 电视频道套餐而影响运营商选择吗？'
      || char(10) || char(10)
      || '#流媒体 #内容生态 #基础设施 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- ITHardware: https://ithardware.pl/aktualnosci/orange_canal_plus_osiem_kanalow_zostaje-57738.html',
    'https://ithardware.pl/artykuly/hd/57738_1.jpg',
    '[{"url":"https://ithardware.pl/artykuly/hd/57738_1.jpg","alt":"Orange Polska 与 CANAL+ 达成新分销协议保留 8 个电视频道新闻配图"}]',
    '["流媒体","内容生态","基础设施","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-31T12:12:00.000Z',
    '2026-12-31T12:12:00.000Z'
  ),
  (
    'trend_20261231_1200_nhk_one_kohaku_2026_simultaneous_catchup_streaming',
    'official_trends',
    'NHK 2026 红白歌合战全面打通 NHK ONE 实时并发流媒体与回看点播，迎战跨年流量峰值'
      || char(10) || char(10)
      || '据日本放送协会（NHK）官方公告，2026 年除夕《红白歌合战》在延续传统电视与广播播出的同时，同步通过全新整合数字平台 NHK ONE 及音频服务 らじる★らじる 提供全程实时并发流媒体直播与错峰回看（Catch-up）点播服务，全面覆盖手机、平板与智能电视等多终端跨年收视场景。'
      || char(10) || char(10)
      || '深度观察：国家级除夕晚会属于典型的“瞬时超高并发、极强时间同步性”直播负载，全网流量会在倒计时与压轴节目节点呈现阶跃式暴涨。传统公共广播机构向 NHK ONE 这类全媒体流平台演进，背后不仅需要多 CDN 厂商智能调度、低延迟自适应码率（ABR）切片与边缘缓存预热，更考验鉴权服务在百万级同时在线冲击下的降级弹性与零卡顿保障能力。'
      || char(10) || char(10)
      || '讨论引导：今年跨年晚会或倒计时直播，你是习惯守在客厅大屏前看实时直播，还是更偏好在手机端看回放与精选片段？'
      || char(10) || char(10)
      || '#流媒体 #内容生态 #数字化转型 #高可用架构'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- NHK: https://www.nhk.or.jp/a-room/articles/500/004/03/',
    'https://www.nhk.or.jp/a-room/articles/500/004/03/images/og.png',
    '[{"url":"https://www.nhk.or.jp/a-room/articles/500/004/03/images/og.png","alt":"NHK 2026 红白歌合战通过 NHK ONE 与音频平台提供同步直播与回看服务官方宣传图"}]',
    '["流媒体","内容生态","数字化转型","高可用架构"]',
    'zh',
    0,
    0,
    '2026-12-31T12:13:00.000Z',
    '2026-12-31T12:13:00.000Z'
  ),
  (
    'trend_20261231_1200_cnet_nye_2027_cord_cutting_streaming_guide',
    'official_trends',
    '告别有线电视看跨年：2027 时代广场落球直播全面转向 OTT 与免费流媒体（FAST）生态'
      || char(10) || char(10)
      || '据科技媒体 CNET 报道，针对即将到来的 2027 跨年倒计时特别节目，越来越多家庭彻底剪断传统有线电视线缆（Cord-Cutting），转而借助 OTT 直播聚合服务、免费广告支持流媒体频道（FAST）以及智能电视原生应用，在多终端收看纽约时代广场落球等全球跨年盛典。'
      || char(10) || char(10)
      || '深度观察：大型节日实况与体育赛事曾是传统有线电视维持订阅粘性的最后堡垒，但如今 FAST 频道与互联网直播平台已基本抹平内容获取门槛，甚至在多机位视角切换、4K HDR 画质与实时弹幕互动上反超广电渠道。不过，OTT 直播普遍存在 15 至 45 秒的端到端传输延迟，在“零点倒计时”这类强同步社交时刻，超低延迟 HLS/CMAF 协议优化正成为各平台技术比拼的焦点。'
      || char(10) || char(10)
      || '讨论引导：你在用网络流媒体看跨年倒计时或体育决赛时，有没有遇到过“窗外或朋友圈已经欢呼，自己屏幕还在倒数”的延迟尴尬？'
      || char(10) || char(10)
      || '#流媒体 #内容生态 #消费电子 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- CNET: https://www.cnet.com/tech/services-and-software/new-years-eve-2027-how-to-watch-ball-drop-without-cable/',
    'https://www.cnet.com/wp-content/uploads/sites/2/new-year-2027-numbers-time-square-GettyImages-2309675260.jpg',
    '[{"url":"https://www.cnet.com/wp-content/uploads/sites/2/new-year-2027-numbers-time-square-GettyImages-2309675260.jpg","alt":"2027 纽约时代广场跨年倒计时通过 OTT 与免费流媒体收看指南新闻配图"}]',
    '["流媒体","内容生态","消费电子","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-31T12:14:00.000Z',
    '2026-12-31T12:14:00.000Z'
  ),
  (
    'trend_20261231_1200_singapore_cpf_full_retirement_sum_2027_228200',
    'official_trends',
    '新加坡 2027 年公积金全额退休存款（FRS）上调至 228,200 新元，终身入息测算同步更新'
      || char(10) || char(10)
      || '据新加坡金融资讯平台 Beansprout 报道，新加坡中央公积金（CPF）全额退休存款（Full Retirement Sum，FRS）将于 2027 年正式从 2026 年的 220,400 新元上调至 228,200 新元，涨幅约 3.5%，直接影响年满 55 岁会员的账户提取额度以及 CPF LIFE 终身年金的月度给付测算。'
      || char(10) || char(10)
      || '深度观察：新加坡通过制度化、可预期的年度参数微调，将退休储备基准与长期通胀及预期寿命变化动态挂钩，大幅降低了养老金体系的长期精算缺口风险。在执行层面，CPF 官方数字化门户与民间金融科技测算工具的快速联动，使居民能实时模拟不同缴存与顶额填补（Top-up）策略下的复利回报，展现出高度透明的公共金融基础设施治理能力。'
      || char(10) || char(10)
      || '讨论引导：面对全球普遍存在的老龄化与通胀压力，你更看重强制储蓄型养老账户的稳健复利保障，还是更倾向保留更高比例的个人自主投资灵活性？'
      || char(10) || char(10)
      || '#新加坡 #金融科技 #全球经济 #数字政务'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Beansprout: https://growbeansprout.com/cpf-full-retirement-sum-2027',
    'https://cdn.growbeansprout.com/strapi-uploads/cpf_retirement_sum_higher_2027_15fdcac317.jpg',
    '[{"url":"https://cdn.growbeansprout.com/strapi-uploads/cpf_retirement_sum_higher_2027_15fdcac317.jpg","alt":"新加坡 2027 年公积金全额退休存款 FRS 上调至 228200 新元政策解读配图"}]',
    '["新加坡","金融科技","全球经济","数字政务"]',
    'zh',
    0,
    0,
    '2026-12-31T12:15:00.000Z',
    '2026-12-31T12:15:00.000Z'
  ),
  (
    'trend_20261231_1200_turkey_tmsf_deposit_insurance_limit_2027_1_6m_try',
    'official_trends',
    '土耳其 2027 元旦起将银行存款保险上限提高至 160 万里拉，应对通胀稳固金融信心'
      || char(10) || char(10)
      || '据土耳其财经媒体 Paratic Haber 报道，土耳其储蓄存款保险基金（TMSF）宣布自 2027 年 1 月 1 日起，将单家银行单人存款及参与基金的法定保险赔付上限从 120 万里拉上调至 160 万里拉，旨在匹配宏观物价与重估率变化，进一步稳固商业银行体系的储户信心。'
      || char(10) || char(10)
      || '深度观察：在高通胀经济体中，若存款保险名义赔付上限长期滞后于货币购买力变化，中产与中小企业账户的实际覆盖率会迅速稀释，进而诱发资金向非正式渠道外流。监管机构按年度重估系数动态调高法定保障阈值，同时要求银行核心账务与合规风控系统在跨年零点无缝完成账户分类、限额口径与保费计提切换，是维护新兴市场金融安全网的关键一环。'
      || char(10) || char(10)
      || '讨论引导：在个人资产配置中，你会刻意将大额现金分散存放在不同银行以完全处于法定存款保险上限之内，还是更看重单一主力银行的综合服务便利？'
      || char(10) || char(10)
      || '#金融安全 #金融科技 #全球经济 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Paratic Haber: https://paratic.com/bankada-parasi-olanlar-dikkat-mevduat-guvencesi-1-ocakta-basliyor/',
    'https://img.paratic.com/dosya/2026/12/bankada-parasi-olanlar-dikkat-mevduat-guvencesi-1-ocakta-basliyor.jpg',
    '[{"url":"https://img.paratic.com/dosya/2026/12/bankada-parasi-olanlar-dikkat-mevduat-guvencesi-1-ocakta-basliyor.jpg","alt":"土耳其储蓄存款保险基金 2027 元旦起上调存款保险上限至 160 万里拉新闻配图"}]',
    '["金融安全","金融科技","全球经济","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-31T12:16:00.000Z',
    '2026-12-31T12:16:00.000Z'
  ),
  (
    'trend_20261231_1200_poland_new_oki_investment_accounts_vs_ike_2027',
    'official_trends',
    '波兰 1 月 1 日推出免税个人投资账户 OKI，金融专家对比 IKE 提醒警惕隐性规则陷阱'
      || char(10) || char(10)
      || '据波兰财经媒体 Money.pl 报道，波兰将于 1 月 1 日正式落地新型个人投资账户（OKI），允许个人投资者在规定资产额度内享受资本利得税豁免。金融专家 Katarzyna Iwuć 将其与传统个人退休账户（IKE）深度对比后指出，OKI 在流动性上更具吸引力，但投资者必须警惕超额计税方式与资产类别限制等隐性规则陷阱。'
      || char(10) || char(10)
      || '深度观察：欧洲多国正竞相推出类似英国 ISA 或日本 NISA 的税收优惠投资账户，以引导居民储蓄流向本土资本市场。然而，多套免税账户并行往往带来复杂的税务边界计算——这为数字券商与财富科技（WealthTech）平台创造了差异化竞争空间：谁能将繁琐的免税额度追踪、跨账户税务优化与超额预警封装成直观的自动化体验，谁就能赢得长期零售资金留存。'
      || char(10) || char(10)
      || '讨论引导：在选择税收优惠类个人投资或养老账户时，你更看重“随时可支取的灵活性”，还是“长期锁定换取更高的免税额度与复利空间”？'
      || char(10) || char(10)
      || '#金融科技 #资本市场 #全球经济 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Money.pl: https://www.money.pl/horyzonty/nowe-konta-oki-lepsze-niz-ike-ekspertka-wskazuje-wielka-pulapke-7364694775699936v.html',
    'https://wptv.wphcdn.cloud/3114670-01prevb.jpg',
    '[{"url":"https://wptv.wphcdn.cloud/3114670-01prevb.jpg","alt":"波兰新型个人投资账户 OKI 与传统退休账户 IKE 规则对比分析配图"}]',
    '["金融科技","资本市场","全球经济","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-31T12:17:00.000Z',
    '2026-12-31T12:17:00.000Z'
  ),
  (
    'trend_20261231_1200_switzerland_new_laws_effective_jan_1_2027_rts',
    'official_trends',
    '瑞士 2027 年 1 月 1 日多项民生新法生效：医保、邮政、养老金与户籍登记全面更新'
      || char(10) || char(10)
      || '据瑞士法语广播电视台（RTS）系统梳理，自 2027 年 1 月 1 日起，瑞士联邦层面将同步实施一系列贴近民生的法律与费率新规，涵盖强制医疗保险保费调整、瑞士邮政资费更新、AVS 养老金给付上调，以及恢复已婚夫妇双姓登记选项等多项行政与政务流程变动。'
      || char(10) || char(10)
      || '深度观察：高度联邦制国家在跨年节点集中生效大批民生法规，背后是对跨州（Canton）政务信息系统、社保精算引擎、医保清算接口与户籍数据库字段兼容性的年度大考。尤其是恢复双姓登记这类看似细微的规则变更，往往牵动护照签发、税务识别、银行 KYC 与数字身份验证等多套下游系统的字段长度与字符校验规则，唯有前置推行标准化数据契约与灰度测试，才能避免元旦后出现大规模业务卡单。'
      || char(10) || char(10)
      || '讨论引导：对于每年元旦集中生效的社保、医保、税务与户籍新规，你认为政务服务平台最该提供哪类一站式“个人影响清单”查询功能？'
      || char(10) || char(10)
      || '#数字政务 #全球经济 #行业观察 #公共安全'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- rts.ch: https://www.rts.ch/info/suisse/2026/article/nouvelles-lois-en-suisse-ce-qui-change-au-1er-janvier-2027-29462540.html',
    'https://img.rts.ch/articles/2026/image/ce1b2403-29462606.image?w=1200&h=630',
    '[{"url":"https://img.rts.ch/articles/2026/image/ce1b2403-29462606.image?w=1200&h=630","alt":"瑞士 2027 年 1 月 1 日起实施医保、养老金与户籍新规梳理新闻配图"}]',
    '["数字政务","全球经济","行业观察","公共安全"]',
    'zh',
    0,
    0,
    '2026-12-31T12:18:00.000Z',
    '2026-12-31T12:18:00.000Z'
  ),
  (
    'trend_20261231_1200_us_16_states_minimum_wage_increases_2027_epi',
    'official_trends',
    '美国 16 州 2027 元旦上调最低工资惠及 660 万劳动者，倒逼企业加速数字化与自动化'
      || char(10) || char(10)
      || '据 Fox Business 援引美国经济政策研究所（EPI）测算报道，2027 年 1 月 1 日起美国共有 16 个州正式上调法定最低工资标准，预计将惠及约 660 万名一线劳动者，人均年收入增加约 645 美元。跨州薪酬政策的同步变动，也推动连锁零售、餐饮与物流企业密集升级人力与运营体系。'
      || char(10) || char(10)
      || '深度观察：对于跨多州运营的连锁企业而言，每逢新年节点面临的不仅是直接用工成本上行，还有涵盖州、县、市三级差异化最低时薪、加班倍率与小费抵扣规则的复杂薪酬合规工程。宏观劳动力成本的结构性抬升，正进一步加速自助结账终端、AI 智能排班优化、仓储自动化以及云端 SaaS 薪酬合规引擎在传统服务业中的渗透率。'
      || char(10) || char(10)
      || '讨论引导：当法定最低工资持续上调时，你认为零售与餐饮企业会更多通过涨价转嫁成本，还是加速引入自助点单与自动化设备来提升人效？'
      || char(10) || char(10)
      || '#全球经济 #行业观察 #数字化转型 #资本市场'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Fox Business: https://www.foxbusiness.com/economy/millions-americans-get-pay-bump-days-states-minimum-wage-increases-2027',
    'https://a57.foxnews.com/static.foxbusiness.com/foxbusiness.com/content/uploads/2021/12/0/0/State-Minimum-Wage-Tips.jpg?ve=1&tl=1',
    '[{"url":"https://a57.foxnews.com/static.foxbusiness.com/foxbusiness.com/content/uploads/2021/12/0/0/State-Minimum-Wage-Tips.jpg?ve=1&tl=1","alt":"美国 16 个州 2027 元旦上调最低工资标准惠及约 660 万劳动者新闻配图"}]',
    '["全球经济","行业观察","数字化转型","资本市场"]',
    'zh',
    0,
    0,
    '2026-12-31T12:19:00.000Z',
    '2026-12-31T12:19:00.000Z'
  ),
  (
    'trend_20261231_1200_laguardia_airport_frontier_bomb_threat_sweep',
    'official_trends',
    '纽约拉瓜迪亚机场一架边疆航空客机遭炸弹威胁引发大规模响应，排查确认虚惊一场'
      || char(10) || char(10)
      || '据 News12 Long Island 报道，纽约拉瓜迪亚机场（LaGuardia Airport）一架边疆航空（Frontier Airlines）客机降落后因收到炸弹威胁警报，触发港务局警方与多支应急救援力量大规模集结响应。执法与排爆人员将涉事客机引导至隔离区域并对机身与全部行李逐一排查后，确认未发现任何爆炸物。'
      || char(10) || char(10)
      || '深度观察：节假日航空出行高峰期，即便最终证实为虚惊一场的安全威胁，也会在枢纽机场引发跑道占用、机位周转延误与航站楼旅客疏散的连锁波纹效应。现代化大型机场应急指挥体系的核心在于“快速隔离处置与精准信息同步”——通过空管、地服、安保与航司签派系统的实时态势联动，在确保安全零妥协的前提下，把对其他航班起降与地面交通的次生延误压缩至最低。'
      || char(10) || char(10)
      || '讨论引导：在跨年等高密度航空出行高峰期，如果所乘航班或途经机场遇到突发安全排查延误，你最希望航司与机场优先做好哪项信息沟通与保障？'
      || char(10) || char(10)
      || '#航空出行 #公共安全 #应急响应 #基础设施'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- News12 | Long Island: https://longisland.news12.com/2026/12/30/possible-bomb-threat-aboard-plane-at-laguardia-airport/1RyO5roMj4aXtU7ipdNkId',
    'https://images-cf.news12static.com/3kqcuzntcg31/5ivshR2IodaLlSmzeEr8rU/c7b82b8d2e78d47555d20b0a2feb8679/Screenshot_2026-12-30_053906.png',
    '[{"url":"https://images-cf.news12static.com/3kqcuzntcg31/5ivshR2IodaLlSmzeEr8rU/c7b82b8d2e78d47555d20b0a2feb8679/Screenshot_2026-12-30_053906.png","alt":"纽约拉瓜迪亚机场边疆航空客机遭遇炸弹威胁引发警方应急排查现场配图"}]',
    '["航空出行","公共安全","应急响应","基础设施"]',
    'zh',
    0,
    0,
    '2026-12-31T12:20:00.000Z',
    '2026-12-31T12:20:00.000Z'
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
  'trend_20261231_1200_intel_eyes_acquiring_chip_startup_rosaiclabs',
  'trend_20261231_1200_india_starlink_jio_oneweb_satellite_spectrum_wait',
  'trend_20261231_1200_russia_threatened_starlink_satellites_wsj',
  'trend_20261231_1200_anthropic_targeted_cyberattack_ai_core_code',
  'trend_20261231_1200_france_titres_intrusion_driving_license_portal_suspended',
  'trend_20261231_1200_slovakia_bank_cyberattack_51_customers_over_1m_eur',
  'trend_20261231_1200_portugal_cga_pension_portal_outage_shared_infra',
  'trend_20261231_1200_montgomery_911_emergency_communications_outage',
  'trend_20261231_1200_eth_zurich_dune_sandworm_seabed_burrowing_robot',
  'trend_20261231_1200_eurogamer_gta6_must_not_be_last_game_of_its_kind',
  'trend_20261231_1200_fnatic_esports_sold_1_88m_gbp_cancelled_debt',
  'trend_20261231_1200_orange_poland_canal_plus_eight_channels_deal',
  'trend_20261231_1200_nhk_one_kohaku_2026_simultaneous_catchup_streaming',
  'trend_20261231_1200_cnet_nye_2027_cord_cutting_streaming_guide',
  'trend_20261231_1200_singapore_cpf_full_retirement_sum_2027_228200',
  'trend_20261231_1200_turkey_tmsf_deposit_insurance_limit_2027_1_6m_try',
  'trend_20261231_1200_poland_new_oki_investment_accounts_vs_ike_2027',
  'trend_20261231_1200_switzerland_new_laws_effective_jan_1_2027_rts',
  'trend_20261231_1200_us_16_states_minimum_wage_increases_2027_epi',
  'trend_20261231_1200_laguardia_airport_frontier_bomb_threat_sweep'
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
    'tt_20261231_1200_intel_eyes_acquiring_chip_startup_rosaiclabs',
    '2026-12-31:UA:intel-eyes-acquiring-chip-startup-rosaiclabs',
    'UA',
    'intel-eyes-acquiring-chip-startup-rosaiclabs',
    'intel reportedly eyes acquiring chip startup rosaiclabs to boost cpu sales',
    '英特尔',
    '100+',
    100,
    95,
    '[{"title":"Intel Reportedly Eyes Acquiring Chip Startup RosaicLabs To Boost CPU Sales","url":"https://finance.yahoo.com/technology/articles/intel-reportedly-eyes-acquiring-chip-180709761.html","source":"Yahoo Finance","snippet":"英特尔据传正考虑收购芯片初创公司 RosaicLabs 以提振 CPU 业务销售。"}]',
    'Yahoo Finance',
    'published',
    'trend_20261231_1200_intel_eyes_acquiring_chip_startup_rosaiclabs',
    '2026-12-31T12:01:00.000Z',
    '2026-12-31T12:01:00.000Z',
    '2026-12-31T12:01:00.000Z'
  ),
  (
    'tt_20261231_1200_india_starlink_jio_oneweb_satellite_spectrum_wait',
    '2026-12-31:UA:india-starlink-jio-oneweb-satellite-spectrum-wait',
    'UA',
    'india-starlink-jio-oneweb-satellite-spectrum-wait',
    'starlink jio and oneweb hold satellite internet licences launch awaits spectrum',
    '商业航天',
    '100+',
    100,
    94,
    '[{"title":"Starlink, Jio and OneWeb Hold Satellite Internet Licences, but Launch Still Awaits Spectrum","url":"https://www.policyedge.in/p/starlink-jio-and-oneweb-hold-satellite-internet-licences-but-launch-still-awaits-spectrum","source":"The Policy Edge","snippet":"Starlink、Jio 与 OneWeb 均已持有印度卫星互联网牌照，但正式商用仍待频谱分配落地。"}]',
    'The Policy Edge',
    'published',
    'trend_20261231_1200_india_starlink_jio_oneweb_satellite_spectrum_wait',
    '2026-12-31T12:02:00.000Z',
    '2026-12-31T12:02:00.000Z',
    '2026-12-31T12:02:00.000Z'
  ),
  (
    'tt_20261231_1200_russia_threatened_starlink_satellites_wsj',
    '2026-12-31:NO:russia-threatened-starlink-satellites-wsj',
    'NO',
    'russia-threatened-starlink-satellites-wsj',
    'russia threatened starlink satellites wsj reports',
    '商业航天',
    '500+',
    500,
    96,
    '[{"title":"Russia threatened Starlink satellites, WSJ reports","url":"https://www.semafor.com/article/12/30/2026/russia-threatened-starlink-satellites-wsj-reports","source":"Semafor","snippet":"《华尔街日报》披露俄方此前曾警告可能将 Starlink 卫星列为打击目标，凸显商业星座安全风险。"}]',
    'Semafor',
    'published',
    'trend_20261231_1200_russia_threatened_starlink_satellites_wsj',
    '2026-12-31T12:03:00.000Z',
    '2026-12-31T12:03:00.000Z',
    '2026-12-31T12:03:00.000Z'
  ),
  (
    'tt_20261231_1200_anthropic_targeted_cyberattack_ai_core_code',
    '2026-12-31:GR:anthropic-targeted-cyberattack-ai-core-code',
    'GR',
    'anthropic-targeted-cyberattack-ai-core-code',
    'anthropic targeted by cyberattack for core ai code',
    'Anthropic',
    '200+',
    200,
    98,
    '[{"title":"Και η Anthropic στόχος κυβερνοεπίθεσης για τον χρυσό κώδικα της ΑΙ","url":"https://www.in.gr/2026/12/31/in-science/ai/kai-i-anthropic-stoxos-kyvernoepithesis-gia-ton-xryso-kodika-tis-ai/","source":"In.gr","snippet":"继 Google 与 Mistral 后 Anthropic 亦遭针对 AI 核心代码的定向网络攻击。"}]',
    'In.gr',
    'published',
    'trend_20261231_1200_anthropic_targeted_cyberattack_ai_core_code',
    '2026-12-31T12:04:00.000Z',
    '2026-12-31T12:04:00.000Z',
    '2026-12-31T12:04:00.000Z'
  ),
  (
    'tt_20261231_1200_france_titres_intrusion_driving_license_portal_suspended',
    '2026-12-31:CH:france-titres-intrusion-driving-license-portal-suspended',
    'CH',
    'france-titres-intrusion-driving-license-portal-suspended',
    'intrusion france titres driving license portal suspended cyberattack',
    '网络安全',
    '1000+',
    1000,
    97,
    '[{"title":"\"Nous avons eu une intrusion dans le système de France Titres\": le site de traitement des permis de conduire suspendu préventivement après une suspicion de cyberattaque","url":"https://www.bfmtv.com/tech/cybersecurite/nous-avons-eu-une-intrusion-dans-le-systeme-de-france-titres-le-site-de-traitement-des-permis-de-conduire-suspendu-preventivement-apres-une-suspicion-de-cyberattaque_AD-202612310225.html","source":"BFM","snippet":"法国内政部长证实 France Titres 系统遭入侵，驾照处理网站已预防性暂停。"}]',
    'BFM',
    'published',
    'trend_20261231_1200_france_titres_intrusion_driving_license_portal_suspended',
    '2026-12-31T12:05:00.000Z',
    '2026-12-31T12:05:00.000Z',
    '2026-12-31T12:05:00.000Z'
  ),
  (
    'tt_20261231_1200_slovakia_bank_cyberattack_51_customers_over_1m_eur',
    '2026-12-31:GR:slovakia-bank-cyberattack-51-customers-over-1m-eur',
    'GR',
    'slovakia-bank-cyberattack-51-customers-over-1m-eur',
    'slovakia bank cyberattack 51 customers over 1 million euro stolen',
    '网络安全',
    '200+',
    200,
    96,
    '[{"title":"Θύμα κυβερνοεπίθεσης τράπεζα στη Σλοβακία: Οι καταθέσεις 51 πελατών της, ύψους άνω του 1 εκατ. ευρώ, έκαναν «φτερά","url":"https://www.iefimerida.gr/kosmos/kybernoepithesi-trapeza-slobakia-katatheseis-pelaton","source":"iefimerida.gr","snippet":"斯洛伐克一家商业银行遭网络攻击，51 名客户超 100 万欧元存款被非法转走。"}]',
    'iefimerida.gr',
    'published',
    'trend_20261231_1200_slovakia_bank_cyberattack_51_customers_over_1m_eur',
    '2026-12-31T12:06:00.000Z',
    '2026-12-31T12:06:00.000Z',
    '2026-12-31T12:06:00.000Z'
  ),
  (
    'tt_20261231_1200_portugal_cga_pension_portal_outage_shared_infra',
    '2026-12-31:PT:portugal-cga-pension-portal-outage-shared-infra',
    'PT',
    'portugal-cga-pension-portal-outage-shared-infra',
    'caixa geral de aposentacoes indisponivel trava validacao das pensoes',
    '高可用架构',
    '200+',
    200,
    94,
    '[{"title":"Caixa Geral de Aposentações indisponível trava validação das pensões","url":"https://www.cmjornal.pt/economia/detalhe/caixa-geral-de-aposentacoes-indisponivel-trava-validacao-das-pensoes","source":"Correio da Manhã","snippet":"葡萄牙公共养老金机构 CGA 在线服务中断，与国有银行共享底层基础设施引发关注。"}]',
    'Correio da Manhã',
    'published',
    'trend_20261231_1200_portugal_cga_pension_portal_outage_shared_infra',
    '2026-12-31T12:07:00.000Z',
    '2026-12-31T12:07:00.000Z',
    '2026-12-31T12:07:00.000Z'
  ),
  (
    'tt_20261231_1200_montgomery_911_emergency_communications_outage',
    '2026-12-31:TW:montgomery-911-emergency-communications-outage',
    'TW',
    'montgomery-911-emergency-communications-outage',
    'city of montgomery statement regarding december 29 emergency communications outage',
    '高可用架构',
    '200+',
    200,
    95,
    '[{"title":"City Of Montgomery Statement Regarding December 29 Emergency Communications Outage","url":"https://www.montgomeryindependent.com/crime/city-of-montgomery-statement-regarding-december-29-emergency-communications-outage/article_33a26262-8ec5-4e39-9b56-03c0b6a3cde0.html","source":"Montgomery Independent","snippet":"商用车辆撞击供电线路致美国蒙哥马利市 911 应急通信系统一度中断。"}]',
    'Montgomery Independent',
    'published',
    'trend_20261231_1200_montgomery_911_emergency_communications_outage',
    '2026-12-31T12:08:00.000Z',
    '2026-12-31T12:08:00.000Z',
    '2026-12-31T12:08:00.000Z'
  ),
  (
    'tt_20261231_1200_eth_zurich_dune_sandworm_seabed_burrowing_robot',
    '2026-12-31:FI:eth-zurich-dune-sandworm-seabed-burrowing-robot',
    'FI',
    'eth-zurich-dune-sandworm-seabed-burrowing-robot',
    'dyynin hiekkamadot saivat todellisen vastineen seabed burrowing robot eth zurich',
    '机器人',
    '1000+',
    1000,
    96,
    '[{"title":"Dyynin hiekkamadot saivat todellisen vastineen – Sille kaavaillaan töitä merenpohjassa","url":"https://tekniikanmaailma.fi/dyynin-hiekkamadot-saivat-todellisen-vastineen-sille-kaavaillaan-toita-merenpohjassa/","source":"Tekniikan Maailma","snippet":"苏黎世联邦理工学院受《沙丘》沙虫启发研发仿生钻地机器人，瞄准海底线缆与深海勘测。"}]',
    'Tekniikan Maailma',
    'published',
    'trend_20261231_1200_eth_zurich_dune_sandworm_seabed_burrowing_robot',
    '2026-12-31T12:09:00.000Z',
    '2026-12-31T12:09:00.000Z',
    '2026-12-31T12:09:00.000Z'
  ),
  (
    'tt_20261231_1200_eurogamer_gta6_must_not_be_last_game_of_its_kind',
    '2026-12-31:GB:eurogamer-gta6-must-not-be-last-game-of-its-kind',
    'GB',
    'eurogamer-gta6-must-not-be-last-game-of-its-kind',
    'we cannot allow grand theft auto 6 to be the last game of its kind',
    'GTA6',
    '100+',
    100,
    95,
    '[{"title":"We cannot allow Grand Theft Auto 6 to be the last game of its kind","url":"https://www.eurogamer.net/gta-6-game-of-the-year-cannot-be-last-game-of-its-kind","source":"Eurogamer.net","snippet":"Eurogamer 专栏呼吁游戏工业探索可持续研发管线，避免《GTA 6》成为超大型开放世界绝唱。"}]',
    'Eurogamer.net',
    'published',
    'trend_20261231_1200_eurogamer_gta6_must_not_be_last_game_of_its_kind',
    '2026-12-31T12:10:00.000Z',
    '2026-12-31T12:10:00.000Z',
    '2026-12-31T12:10:00.000Z'
  ),
  (
    'tt_20261231_1200_fnatic_esports_sold_1_88m_gbp_cancelled_debt',
    '2026-12-31:FR:fnatic-esports-sold-1-88m-gbp-cancelled-debt',
    'FR',
    'fnatic-esports-sold-1-88m-gbp-cancelled-debt',
    'fnatic were sold for 1 88m gbp mostly cancelled debt',
    '游戏开发',
    '100+',
    100,
    93,
    '[{"title":"Fnatic were sold for £1.88m, and most of it was cancelled debt","url":"https://pley.gg/cs2/fnatic-sold-for-1-88m-mostly-cancelled-debt/","source":"Pley.gg","snippet":"老牌电竞俱乐部 Fnatic 以 188 万英镑出售，其中 165 万英镑为债务抵消。"}]',
    'Pley.gg',
    'published',
    'trend_20261231_1200_fnatic_esports_sold_1_88m_gbp_cancelled_debt',
    '2026-12-31T12:11:00.000Z',
    '2026-12-31T12:11:00.000Z',
    '2026-12-31T12:11:00.000Z'
  ),
  (
    'tt_20261231_1200_orange_poland_canal_plus_eight_channels_deal',
    '2026-12-31:PL:orange-poland-canal-plus-eight-channels-deal',
    'PL',
    'orange-poland-canal-plus-eight-channels-deal',
    'orange polska canal plus eight channels deal january 1',
    '流媒体',
    '200+',
    200,
    92,
    '[{"title":"Orange zmienił decyzję. Nie będzie wielkiej czystki 1 stycznia","url":"https://ithardware.pl/aktualnosci/orange_canal_plus_osiem_kanalow_zostaje-57738.html","source":"ITHardware","snippet":"Orange Polska 在元旦大限前与 CANAL+ 达成新协议，保留 8 个热门电视频道。"}]',
    'ITHardware',
    'published',
    'trend_20261231_1200_orange_poland_canal_plus_eight_channels_deal',
    '2026-12-31T12:12:00.000Z',
    '2026-12-31T12:12:00.000Z',
    '2026-12-31T12:12:00.000Z'
  ),
  (
    'tt_20261231_1200_nhk_one_kohaku_2026_simultaneous_catchup_streaming',
    '2026-12-31:HK:nhk-one-kohaku-2026-simultaneous-catchup-streaming',
    'HK',
    'nhk-one-kohaku-2026-simultaneous-catchup-streaming',
    'nhk one kohaku 2026 simultaneous and catchup streaming',
    '流媒体',
    '200+',
    200,
    93,
    '[{"title":"いよいよ紅白！ラジオでもお楽しみください♪NHK ONEらじる★らじるで同時・聴き逃し配信！ことしの司会は浅田春奈アナと瀬戸光アナ","url":"https://www.nhk.or.jp/a-room/articles/500/004/03/","source":"NHK","snippet":"NHK 2026 红白歌合战同步通过 NHK ONE 与 らじる★らじる 提供实时并发直播与回看点播。"}]',
    'NHK',
    'published',
    'trend_20261231_1200_nhk_one_kohaku_2026_simultaneous_catchup_streaming',
    '2026-12-31T12:13:00.000Z',
    '2026-12-31T12:13:00.000Z',
    '2026-12-31T12:13:00.000Z'
  ),
  (
    'tt_20261231_1200_cnet_nye_2027_cord_cutting_streaming_guide',
    '2026-12-31:SG:cnet-nye-2027-cord-cutting-streaming-guide',
    'SG',
    'cnet-nye-2027-cord-cutting-streaming-guide',
    'new years eve 2027 how to watch countdown celebrations without cable',
    '流媒体',
    '200+',
    200,
    92,
    '[{"title":"New Year’s Eve 2027: How to Watch the Countdown Celebrations Without Cable","url":"https://www.cnet.com/tech/services-and-software/new-years-eve-2027-how-to-watch-ball-drop-without-cable/","source":"CNET","snippet":"2027 跨年倒计时直播全面转向 OTT 与免费广告支持流媒体（FAST）多终端生态。"}]',
    'CNET',
    'published',
    'trend_20261231_1200_cnet_nye_2027_cord_cutting_streaming_guide',
    '2026-12-31T12:14:00.000Z',
    '2026-12-31T12:14:00.000Z',
    '2026-12-31T12:14:00.000Z'
  ),
  (
    'tt_20261231_1200_singapore_cpf_full_retirement_sum_2027_228200',
    '2026-12-31:SG:singapore-cpf-full-retirement-sum-2027-228200',
    'SG',
    'singapore-cpf-full-retirement-sum-2027-228200',
    'cpf full retirement sum to rise to 228200 sgd in 2027',
    '新加坡',
    '2000+',
    2000,
    96,
    '[{"title":"CPF Full Retirement Sum to rise to S$228,200 in 2027. What it means for your CPF withdrawals and payouts","url":"https://growbeansprout.com/cpf-full-retirement-sum-2027","source":"Beansprout","snippet":"新加坡公积金全额退休存款（FRS）2027 年上调至 228,200 新元，影响 55 岁提取与终身入息测算。"}]',
    'Beansprout',
    'published',
    'trend_20261231_1200_singapore_cpf_full_retirement_sum_2027_228200',
    '2026-12-31T12:15:00.000Z',
    '2026-12-31T12:15:00.000Z',
    '2026-12-31T12:15:00.000Z'
  ),
  (
    'tt_20261231_1200_turkey_tmsf_deposit_insurance_limit_2027_1_6m_try',
    '2026-12-31:TR:turkey-tmsf-deposit-insurance-limit-2027-1-6m-try',
    'TR',
    'turkey-tmsf-deposit-insurance-limit-2027-1-6m-try',
    'turkey tmsf deposit insurance limit 1 6 million try jan 1 2027',
    '金融安全',
    '2000+',
    2000,
    95,
    '[{"title":"Bankada parası olanlar dikkat: Mevduat güvencesi 1 Ocak’ta başlıyor","url":"https://paratic.com/bankada-parasi-olanlar-dikkat-mevduat-guvencesi-1-ocakta-basliyor/","source":"Paratic Haber","snippet":"土耳其储蓄存款保险基金 2027 元旦起将单人存款保险上限由 120 万里拉提高至 160 万里拉。"}]',
    'Paratic Haber',
    'published',
    'trend_20261231_1200_turkey_tmsf_deposit_insurance_limit_2027_1_6m_try',
    '2026-12-31T12:16:00.000Z',
    '2026-12-31T12:16:00.000Z',
    '2026-12-31T12:16:00.000Z'
  ),
  (
    'tt_20261231_1200_poland_new_oki_investment_accounts_vs_ike_2027',
    '2026-12-31:PL:poland-new-oki-investment-accounts-vs-ike-2027',
    'PL',
    'poland-new-oki-investment-accounts-vs-ike-2027',
    'nowe konta oki lepsze niz ike poland investment accounts 2027',
    '金融科技',
    '200+',
    200,
    93,
    '[{"title":"Nowe konta OKI lepsze niż IKE? Ekspertka wskazuje wielką pułapkę","url":"https://www.money.pl/horyzonty/nowe-konta-oki-lepsze-niz-ike-ekspertka-wskazuje-wielka-pulapke-7364694775699936v.html","source":"Money.pl","snippet":"波兰 1 月 1 日推出免税个人投资账户 OKI，金融专家对比 IKE 提醒注意隐性规则陷阱。"}]',
    'Money.pl',
    'published',
    'trend_20261231_1200_poland_new_oki_investment_accounts_vs_ike_2027',
    '2026-12-31T12:17:00.000Z',
    '2026-12-31T12:17:00.000Z',
    '2026-12-31T12:17:00.000Z'
  ),
  (
    'tt_20261231_1200_switzerland_new_laws_effective_jan_1_2027_rts',
    '2026-12-31:CH:switzerland-new-laws-effective-jan-1-2027-rts',
    'CH',
    'switzerland-new-laws-effective-jan-1-2027-rts',
    'nouvelles lois en suisse ce qui change au 1er janvier 2027',
    '数字政务',
    '1000+',
    1000,
    94,
    '[{"title":"Nouvelles lois en Suisse : ce qui change au 1er janvier 2027","url":"https://www.rts.ch/info/suisse/2026/article/nouvelles-lois-en-suisse-ce-qui-change-au-1er-janvier-2027-29462540.html","source":"rts.ch","snippet":"瑞士 2027 年 1 月 1 日起实施多项民生新法，涉及医保保费、邮政资费、AVS 养老金与双姓登记。"}]',
    'rts.ch',
    'published',
    'trend_20261231_1200_switzerland_new_laws_effective_jan_1_2027_rts',
    '2026-12-31T12:18:00.000Z',
    '2026-12-31T12:18:00.000Z',
    '2026-12-31T12:18:00.000Z'
  ),
  (
    'tt_20261231_1200_us_16_states_minimum_wage_increases_2027_epi',
    '2026-12-31:GB:us-16-states-minimum-wage-increases-2027-epi',
    'GB',
    'us-16-states-minimum-wage-increases-2027-epi',
    'states with minimum wage increases for 2027 millions of americans pay bump',
    '全球经济',
    '200+',
    200,
    94,
    '[{"title":"Millions of Americans to get a pay bump in days — states with minimum wage increases for 2027","url":"https://www.foxbusiness.com/economy/millions-americans-get-pay-bump-days-states-minimum-wage-increases-2027","source":"Fox Business","snippet":"美国 16 个州 2027 元旦起上调最低工资标准，惠及约 660 万劳动者并倒逼企业薪酬合规升级。"}]',
    'Fox Business',
    'published',
    'trend_20261231_1200_us_16_states_minimum_wage_increases_2027_epi',
    '2026-12-31T12:19:00.000Z',
    '2026-12-31T12:19:00.000Z',
    '2026-12-31T12:19:00.000Z'
  ),
  (
    'tt_20261231_1200_laguardia_airport_frontier_bomb_threat_sweep',
    '2026-12-31:US:laguardia-airport-frontier-bomb-threat-sweep',
    'US',
    'laguardia-airport-frontier-bomb-threat-sweep',
    'bomb threat sparks major police response at laguardia airport frontier airlines',
    '航空出行',
    '1000+',
    1000,
    95,
    '[{"title":"Bomb threat sparks major police response at LaGuardia Airport. Here''s what travelers can expect today","url":"https://longisland.news12.com/2026/12/30/possible-bomb-threat-aboard-plane-at-laguardia-airport/1RyO5roMj4aXtU7ipdNkId","source":"News12 | Long Island","snippet":"纽约拉瓜迪亚机场一架边疆航空客机遭炸弹威胁引发大规模警方响应，全面排查后确认无爆炸物。"}]',
    'News12 | Long Island',
    'published',
    'trend_20261231_1200_laguardia_airport_frontier_bomb_threat_sweep',
    '2026-12-31T12:20:00.000Z',
    '2026-12-31T12:20:00.000Z',
    '2026-12-31T12:20:00.000Z'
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
