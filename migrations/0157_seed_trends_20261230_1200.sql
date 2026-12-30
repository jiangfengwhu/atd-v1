-- Idempotent seed migration for 2026-12-30 12:00 UTC batch of 20 AI-polished Chinese trend posts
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
    'trend_20261230_1200_asml_sk_hynix_6_5b_order',
    'official_trends',
    'ASML 获 SK 海力士 65 亿欧元芯片设备大单，AI 存储扩产潮持续升温'
      || char(10) || char(10)
      || '据荷兰媒体 Omroep Brabant 报道，半导体光刻设备巨头 ASML 宣布收到韩国存储芯片制造商 SK 海力士超过 65 亿欧元的芯片制造设备订单。在人工智能算力需求爆发的推动下，这笔重磅订单有效对冲了部分区域出口限制带来的增长压力，显示高端存储扩产周期仍在加速。'
      || char(10) || char(10)
      || '深度观察：HBM 高带宽内存已成为 AI 训练与推理集群的核心瓶颈，存储大厂围绕先进制程与 EUV 光刻产能展开的资本开支竞赛正直接转化为上游设备厂商的长期订单确定性。面对地缘出口管制带来的区域收入波动，ASML 通过深度绑定头部存储与逻辑代工客户的扩产路线图，进一步巩固了其在全球半导体供应链中的不可替代地位。'
      || char(10) || char(10)
      || '讨论引导：随着存储巨头持续加码数十亿欧元采购高端光刻设备，你认为本轮由 AI 算力驱动的半导体资本开支周期能维持多久？'
      || char(10) || char(10)
      || '#半导体 #半导体供应链 #AI算力 #AI芯片'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Omroep Brabant: https://www.omroepbrabant.nl/nieuws/6041489/dankzij-de-ai-gekte-krijgt-asml-een-bestelling-van-65-miljard-euro',
    'https://api.omroepbrabant.nl/img/f/1280/720/0.50/0.50/cmV2aXNpb25zLzUwMjAyNjAtMS5qcGc_c2U9MjA0NS0wMS0wMVQxMCUzQTQwJTNBMDBaJnNpZz1URGJMNThmdEZaV3AwZ1clMkZNdUNUNEt5SmxaYklRJTJCdHVOSDNlMllxUFUlMkJVJTNEJnNwPXImc3ByPWh0dHBzJnNyPWImc3Q9MjAyNS0wMS0wMVQxMCUzQTQwJTNBMDBaJnN2PTIwMjYtMTItMDY=',
    '[{"url":"https://api.omroepbrabant.nl/img/f/1280/720/0.50/0.50/cmV2aXNpb25zLzUwMjAyNjAtMS5qcGc_c2U9MjA0NS0wMS0wMVQxMCUzQTQwJTNBMDBaJnNpZz1URGJMNThmdEZaV3AwZ1clMkZNdUNUNEt5SmxaYklRJTJCdHVOSDNlMllxUFUlMkJVJTNEJnNwPXImc3ByPWh0dHBzJnNyPWImc3Q9MjAyNS0wMS0wMVQxMCUzQTQwJTNBMDBaJnN2PTIwMjYtMTItMDY=","alt":"ASML 荷兰费尔德霍芬总部与高端半导体光刻设备制造场景"}]',
    '["半导体","半导体供应链","AI算力","AI芯片"]',
    'zh',
    0,
    0,
    '2026-12-30T12:01:00.000Z',
    '2026-12-30T12:01:00.000Z'
  ),
  (
    'trend_20261230_1200_ces_2027_hon_hai_edge_ai',
    'official_trends',
    'CES 2027 迎一甲子聚焦智慧时代，鸿海首度参展引领台厂端侧 AI 布局'
      || char(10) || char(10)
      || '据 Yahoo股市 报道，2027 年全球消费电子展（CES）即将迎来开办 60 周年里程碑，本届大会以“Next Starts Here”和“智慧时代（Age of Intelligence）”为主轴。值得关注的是，制造巨头鸿海首度亲自下场参展，带动台湾网通、AI 服务器与端侧 AI 硬件供应链集中亮相。'
      || char(10) || char(10)
      || '深度观察：代工与供应链巨头从幕后走向 CES 前台，标志着 AI 硬件竞争正从单一算力板卡延伸至“云边端协同 + 整机系统集成”的全栈能力展示。随着端侧大模型量化压缩与低功耗 NPU 逐步成熟，2027 年消费电子新品的核心差异化将不再只是屏幕或外观，而是本地推理延迟、隐私隔离与跨设备智能体协同体验。'
      || char(10) || char(10)
      || '讨论引导：在即将到来的 CES 2027 上，你最期待看到哪类端侧 AI 硬件真正走出概念演示、成为日常高频刚需产品？'
      || char(10) || char(10)
      || '#端侧AI #AI硬件 #半导体供应链 #消费电子'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Yahoo股市: https://tw.stock.yahoo.com/news/ces%E9%96%8B%E8%BE%A6%E4%B8%80%E7%94%B2%E5%AD%90-%E5%8F%B0%E5%BB%A0%E5%8F%83%E6%88%B0%E4%BA%94%E5%A4%A7%E6%8A%95%E8%B3%87%E4%BA%AE%E9%BB%9E%EF%BC%81%E9%B4%BB%E6%B5%B7%E9%A6%96%E5%BA%A6%E4%B8%8B%E5%A0%B4%E5%8F%83%E5%B1%95%EF%BC%81%E9%BB%83%E4%BB%81%E5%8B%B3%E9%80%99%E5%B1%86%E6%9C%83%E4%BE%86%E5%97%8E%EF%BC%9F%EF%BD%9C%E7%9B%A4%E9%BB%9E%E6%A6%82%E5%BF%B5%E8%82%A1-100000040.html',
    'https://s.yimg.com/lo/mysterio/api/ad66420ad049bdeb8924e44513ee51cdead3c6942d3c8be6a5f6dbd7e339c64c/lightyear_networkapi/resizefill_w1200%3Bquality_80%3Bformat_jpg/https%3A%2F%2Fd29szjachogqwa.cloudfront.net%2Fimages%2F2026-12%2F750828c0-027b-4413-9106-cdf2fba1208b',
    '[{"url":"https://s.yimg.com/lo/mysterio/api/ad66420ad049bdeb8924e44513ee51cdead3c6942d3c8be6a5f6dbd7e339c64c/lightyear_networkapi/resizefill_w1200%3Bquality_80%3Bformat_jpg/https%3A%2F%2Fd29szjachogqwa.cloudfront.net%2Fimages%2F2026-12%2F750828c0-027b-4413-9106-cdf2fba1208b","alt":"CES 2027 全球消费电子展智慧时代主题与科技供应链展区视觉"}]',
    '["端侧AI","AI硬件","半导体供应链","消费电子"]',
    'zh',
    0,
    0,
    '2026-12-30T12:02:00.000Z',
    '2026-12-30T12:02:00.000Z'
  ),
  (
    'trend_20261230_1200_sg_nhg_health_246k_breach',
    'official_trends',
    '新加坡 NHG Health 医疗数据泄露扩大，24.6 万人健康筛查信息疑遭访问'
      || char(10) || char(10)
      || '据新加坡亚洲新闻台（CNA）报道，新加坡国家健保集团（NHG Health）继上周披露客户关系管理系统遭入侵、波及约 110 万人个人数据后，最新排查进一步确认约 24.6 万人的 Healthier SG 计划及健康筛查记录同样遭到未授权访问。'
      || char(10) || char(10)
      || '深度观察：医疗健康系统往往同时承载公共卫生项目、CRM 运营平台与临床辅助系统，一旦外围业务库与核心患者档案之间缺乏严格的域间隔离与字段级加密，单点凭证沦陷便极易演化为跨系统级联泄露。针对高敏感健康筛查数据，架构设计必须坚持最小化留存、脱敏索引与独立密钥管理，防止 CRM 类系统成为高价值医疗数据的薄弱入口。'
      || char(10) || char(10)
      || '讨论引导：面对大型医疗集团频发的外围系统波及核心健康数据事件，你认为最有效的治理手段是物理隔离核心病历库，还是全面推行字段级加密与零信任访问？'
      || char(10) || char(10)
      || '#数据泄露 #网络安全 #隐私保护 #新加坡'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- CNA: https://www.channelnewsasia.com/singapore/nhg-health-cybersecurity-incident-data-breach-6742701',
    'https://dam.mediacorp.sg/image/upload/s--dbnwOBCs--/c_crop,h_1125,w_2000,x_0,y_238/c_fill,g_auto,h_676,w_1200/fl_relative,g_south_east,l_mediacorp:cna:watermark:2021-08:cna,w_0.1/f_auto,q_auto/v1/mediacorp/cna/image/2026/10/13/_wal7822.jpg?itok=6MYyClq0',
    '[{"url":"https://dam.mediacorp.sg/image/upload/s--dbnwOBCs--/c_crop,h_1125,w_2000,x_0,y_238/c_fill,g_auto,h_676,w_1200/fl_relative,g_south_east,l_mediacorp:cna:watermark:2021-08:cna,w_0.1/f_auto,q_auto/v1/mediacorp/cna/image/2026/10/13/_wal7822.jpg?itok=6MYyClq0","alt":"新加坡国家健保集团医疗机构外景与医疗信息安全事件配图"}]',
    '["数据泄露","网络安全","隐私保护","新加坡"]',
    'zh',
    0,
    0,
    '2026-12-30T12:03:00.000Z',
    '2026-12-30T12:03:00.000Z'
  ),
  (
    'trend_20261230_1200_asia_banks_20m_cyberattacks',
    'official_trends',
    '亚洲多家银行遭网络攻击致 2000 万美元未授权转账，新加坡银行业拟降限额'
      || char(10) || char(10)
      || '据 CNBC 报道，亚洲银行业近期遭遇多起高强度网络攻击，已导致约 2000 万美元的未授权资金转账。对此，新加坡银行公会（ABS）表示成员行可能采取下调默认交易限额、强化身份校验以及对部分转账引入延迟生效等风控措施，同时承诺赔付因网络攻击造成的客户损失。'
      || char(10) || char(10)
      || '深度观察：即时清算网络虽然极大提升了零售与企业支付体验，但也压缩了异常交易拦截与人工复核的时间窗口。新加坡银行业主动引入“降限额 + 延迟清算 + 强化认证”的动态风控策略，本质上是用可控的交易摩擦换取资金安全缓冲区，未来银行风控引擎将更加依赖实时设备指纹、行为异常评分与跨行威胁情报联动。'
      || char(10) || char(10)
      || '讨论引导：为了防范大规模未授权盗刷与网络攻击，你能接受银行对大额或陌生收款方转账默认设置冷却延迟期吗？'
      || char(10) || char(10)
      || '#金融安全 #网络安全 #应急响应 #新加坡'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- CNBC: https://www.cnbc.com/2026/12/30/asia-bank-cyberattacks-transfer-delays.html',
    'https://image.cnbcfm.com/api/v1/image/101620191-486200643.jpg?v=1532564498&w=1920&h=1080',
    '[{"url":"https://image.cnbcfm.com/api/v1/image/101620191-486200643.jpg?v=1532564498&w=1920&h=1080","alt":"新加坡金融区银行大楼与亚洲银行业网络安全防护配图"}]',
    '["金融安全","网络安全","应急响应","新加坡"]',
    'zh',
    0,
    0,
    '2026-12-30T12:04:00.000Z',
    '2026-12-30T12:04:00.000Z'
  ),
  (
    'trend_20261230_1200_india_jio_payments_bank_cyber',
    'official_trends',
    '印度 Jio Financial 旗下支付银行通报网络安全事件，金融基础设施防护再受考验'
      || char(10) || char(10)
      || '据亚洲新闻台（CNA）报道，印度 Jio Financial Services 正式通报其支付银行子公司发生一起网络安全事件。这是近期接连冲击印度金融机构的一系列网络入侵中的最新案例，再度引发市场与监管层对高速扩张数字支付底层安全架构的广泛担忧。'
      || char(10) || char(10)
      || '深度观察：印度数字支付生态凭借超高并发与海量普惠用户实现了跨越式增长，但高频迭代的 API 网关、第三方清算集成与庞大的终端入口也在无形中放大了攻击面。支付银行作为资金清算与账户托管的关键节点，必须在灰度发布、供应链依赖审计以及异常清算熔断机制上建立与大型商业银行同等严苛的防御纵深。'
      || char(10) || char(10)
      || '讨论引导：在数字支付追求极速开户与低门槛接入的背景下，你认为金融科技平台最容易忽视的安全短板是什么？'
      || char(10) || char(10)
      || '#金融安全 #金融科技 #网络安全 #应急响应'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- CNA: https://www.channelnewsasia.com/asia/india-jio-financial-services-cyber-incident-payments-bank-unit-6742646',
    'https://dam.mediacorp.sg/image/upload/s--Dz8iYhIL--/c_fill,g_auto,h_676,w_1200/fl_relative,g_south_east,l_mediacorp:cna:watermark:2024-04:reuters_1,w_0.1/f_auto,q_auto/v1/one-cms/core/2026-12-30T064936Z_1_LYNXMPEMBT0AR_RTROPTP_3_JIO-FINANCIAL-SERVICES-LISTING.JPG?itok=l1Tifq5R',
    '[{"url":"https://dam.mediacorp.sg/image/upload/s--Dz8iYhIL--/c_fill,g_auto,h_676,w_1200/fl_relative,g_south_east,l_mediacorp:cna:watermark:2024-04:reuters_1,w_0.1/f_auto,q_auto/v1/one-cms/core/2026-12-30T064936Z_1_LYNXMPEMBT0AR_RTROPTP_3_JIO-FINANCIAL-SERVICES-LISTING.JPG?itok=l1Tifq5R","alt":"印度 Jio Financial Services 标识与支付银行网络安全事件配图"}]',
    '["金融安全","金融科技","网络安全","应急响应"]',
    'zh',
    0,
    0,
    '2026-12-30T12:05:00.000Z',
    '2026-12-30T12:05:00.000Z'
  ),
  (
    'trend_20261230_1200_france_monoprix_cyberattack',
    'official_trends',
    '法国零售巨头 Monoprix 遭网络攻击，官方称银行数据与密码未受波及'
      || char(10) || char(10)
      || '据法国《世界报》（Le Monde.fr）报道，法国知名连锁零售商 Monoprix 证实近日遭遇网络攻击并造成部分客户个人数据泄露。官方在通报中强调，客户的银行支付信息与账户密码均未受到波及，目前相关安全事件已得到控制并处于持续排查阶段。'
      || char(10) || char(10)
      || '深度观察：大型全渠道零售商普遍将支付网关通过 PCI-DSS 合规托管与令牌化处理实现隔离，从而在遭遇入侵时守住了银行卡与密码底线；但会员姓名、联系方式与消费偏好等 PII 数据一旦外泄，仍极易被攻击者用于高仿真社工钓鱼。零售企业的数据安全治理正从“守住支付核心”向“全链路会员数据最小化与脱敏”演进。'
      || char(10) || char(10)
      || '讨论引导：即使零售平台确认支付信息和密码未泄露，单是手机号与消费记录外泄，会让你停止使用该商家的会员服务吗？'
      || char(10) || char(10)
      || '#网络安全 #数据安全 #隐私保护 #应急响应'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Le Monde.fr: https://www.lemonde.fr/pixels/article/2026/12/29/monoprix-vise-par-une-cyberattaque_6826318_4408996.html',
    'https://img.lemde.fr/2026/12/29/0/53/5118/3412/1440/960/60/0/83b7015_upload-1-zvwhvwqygbm3-2019-11-21t000000z-613796691-rc2ufd9mtyol-rtrmadp-3-monoprix-results.JPG',
    '[{"url":"https://img.lemde.fr/2026/12/29/0/53/5118/3412/1440/960/60/0/83b7015_upload-1-zvwhvwqygbm3-2019-11-21t000000z-613796691-rc2ufd9mtyol-rtrmadp-3-monoprix-results.JPG","alt":"法国连锁零售商 Monoprix 门店标识与零售数据安全事件配图"}]',
    '["网络安全","数据安全","隐私保护","应急响应"]',
    'zh',
    0,
    0,
    '2026-12-30T12:06:00.000Z',
    '2026-12-30T12:06:00.000Z'
  ),
  (
    'trend_20261230_1200_swiss_mobiliar_portal_offline',
    'official_trends',
    '瑞士保险巨头 Mobiliar 遭网络攻击波及 70 万人，客户门户离线已达三周'
      || char(10) || char(10)
      || '据瑞士媒体 Watson 报道，瑞士大型保险集团 Mobiliar 此前遭遇的网络攻击影响规模远超最初预期，约 70 万名客户受到波及。截至目前，事发已过去三周，其 Meine Mobiliar 移动应用与在线客户门户仍处于离线维护状态，业务恢复进程备受关注。'
      || char(10) || char(10)
      || '深度观察：面向数十万用户的金融保险门户连续三周无法恢复在线服务，往往意味着攻击已触及底层身份认证或核心业务依赖，运维与安全团队不得不在“彻底清查取证、重建干净环境”与“尽快恢复可用性”之间做出艰难权衡。这也再次印证了不可变基础设施、离线气隙备份以及定期灾难恢复演练在大型金融架构中的决定性价值。'
      || char(10) || char(10)
      || '讨论引导：在大型金融或保险平台遭遇严重网络入侵后，你认为企业更应该优先确保 100% 清查无隐患再缓慢上线，还是尽快提供降级只读服务？'
      || char(10) || char(10)
      || '#网络安全 #金融安全 #高可用架构 #应急响应'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Watson: https://www.watson.ch/schweiz/digital/786504144-cyberangriff-auf-mobiliar-schlimmer-als-befuerchtet-700-000-kunden-betroffen',
    'https://www.watson.ch/imgdb2/5af4/1200x675/filters:focal(988x789:1252x1053)/8609864317311649',
    '[{"url":"https://www.watson.ch/imgdb2/5af4/1200x675/filters:focal(988x789:1252x1053)/8609864317311649","alt":"瑞士 Mobiliar 保险集团数字门户停服与网络安全恢复进展配图"}]',
    '["网络安全","金融安全","高可用架构","应急响应"]',
    'zh',
    0,
    0,
    '2026-12-30T12:07:00.000Z',
    '2026-12-30T12:07:00.000Z'
  ),
  (
    'trend_20261230_1200_norway_dnb_finans_data_breach',
    'official_trends',
    '挪威最大银行 DNB 旗下消费金融子公司通报数据入侵，部分客户信息疑外泄'
      || char(10) || char(10)
      || '据挪威财经媒体 E24 报道，挪威最大银行集团 DNB 旗下消费金融子公司 DNB Finans 发现一起数据入侵事件，部分客户的个人敏感信息可能已被未授权访问或外泄。目前该机构已紧急启动内部安全排查、监管通报及受影响客户通知流程。'
      || char(10) || char(10)
      || '深度观察：大型金融控股集团通常由核心银行与多家细分业务子公司构成，母公司核心账务系统往往防护严密，但消费金融、车贷或租赁等独立运营子公司的 IT 资产却容易成为安全水位不均的突破口。推动集团级统一安全基线、共享 SOC 威胁检测与跨子公司数据防泄漏（DLP）审计，已成为现代银行架构治理的必修课。'
      || char(10) || char(10)
      || '讨论引导：面对大型银行集团子公司频发数据入侵，你认为监管机构是否应该要求所有金融子公司强制接入与母行同等级的安全审计体系？'
      || char(10) || char(10)
      || '#数据泄露 #金融安全 #网络安全 #隐私保护'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- E24: https://e24.no/boers-og-finans/i/2v3zax/dnb-datter-rammet-av-datainnbrudd',
    'https://akamai.vgc.no/v2/images/795cf458-9c44-3518-827e-24728836435e?fit=crop&h=675&upscale=true&w=1200&s=006a9fd0657d86d41d3aeb615984d5994c6dc8eb',
    '[{"url":"https://akamai.vgc.no/v2/images/795cf458-9c44-3518-827e-24728836435e?fit=crop&h=675&upscale=true&w=1200&s=006a9fd0657d86d41d3aeb615984d5994c6dc8eb","alt":"挪威 DNB 银行总部建筑外景与金融子公司数据入侵事件配图"}]',
    '["数据泄露","金融安全","网络安全","隐私保护"]',
    'zh',
    0,
    0,
    '2026-12-30T12:08:00.000Z',
    '2026-12-30T12:08:00.000Z'
  ),
  (
    'trend_20261230_1200_france_spain_gov_cyberattacks',
    'official_trends',
    '法国国民议会与西班牙税务局网站接连遭袭，欧洲数字政务防线承压'
      || char(10) || char(10)
      || '据意大利媒体 Tgcom24 报道，法国国民议会官方网站与西班牙税务局（Agenzia delle Entrate）门户网站在年末关键时间节点接连遭遇网络攻击。这一连串事件凸显欧洲公共部门面向公众的 Web 门户正持续承受高强度网络攻防压力。'
      || char(10) || char(10)
      || '深度观察：节假日与财年交替期往往是组织值守人力相对薄弱、而公众报税与政务查询需求集中的敏感窗口，因而频繁成为黑客组织发起 DDoS 或 Web 漏洞利用的首选时机。政务网站在强化边缘流量清洗与 WAF 防护之外，更需要通过前后端静态化剥离、只读镜像降级以及自动化应急切换机制，保障核心公共信息发布通道不被轻易打断。'
      || char(10) || char(10)
      || '讨论引导：针对公共政务网站在节假日频遭网络攻击的现象，你认为最值得推广的工程防线是全站边缘缓存降级，还是跨国联防的威胁情报共享？'
      || char(10) || char(10)
      || '#数字政务 #网络安全 #基础设施 #应急响应'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Tgcom24: https://www.tgcom24.mediaset.it/mondo/francia-attacco-informatico-sito-assemblea-nazionale_120683668-202602k.shtml',
    'https://img-api.cloud.mediaset.net/api/images/kn/v1/image_main/1200/675/120683669?r=19',
    '[{"url":"https://img-api.cloud.mediaset.net/api/images/kn/v1/image_main/1200/675/120683669?r=19","alt":"法国国民议会建筑与欧洲政务网站遭遇网络攻击新闻配图"}]',
    '["数字政务","网络安全","基础设施","应急响应"]',
    'zh',
    0,
    0,
    '2026-12-30T12:09:00.000Z',
    '2026-12-30T12:09:00.000Z'
  ),
  (
    'trend_20261230_1200_portugal_pj_gov_site_shutdown',
    'official_trends',
    '葡萄牙司法警察警告：临时关停政府网站无法根治国家级网络攻击漏洞'
      || char(10) || char(10)
      || '据 CNN Portugal 报道，葡萄牙司法警察（PJ）网络犯罪部门负责人 José Ribeiro 公开警告称，面对针对国家机构的持续网络攻击，单纯采取临时下线政府网站的“止血”做法无法消除底层系统漏洞，公共部门必须转向持续安全加固与主动治理。'
      || char(10) || char(10)
      || '深度观察：“拔网线”或临时关停门户虽然能在事发初期阻断数据外泄扩散，但如果遗留的未修补组件、弱口令管理与横向移动通道没有得到根治，服务恢复上线后仍将迅速沦为二次入侵目标。真正的政务安全韧性依赖于常态化的漏洞生命周期管理、零信任微隔离与自动化红蓝对抗演练，而非被动响应式的临时停服。'
      || char(10) || char(10)
      || '讨论引导：在政务系统普遍存在历史技术债的现实下，你认为优先推进零信任访问改造，还是彻底淘汰老旧外包系统更切实际？'
      || char(10) || char(10)
      || '#数字政务 #网络安全 #零信任 #应急响应'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- CNN Portugal: https://cnnportugal.iol.pt/ciberataques/policia-judiciaria/pj-alerta-que-suspender-sites-nao-resolve-ciberataques-ao-estado/20261229/6b336df70cf26fcef58b9fb8',
    'https://img.iol.pt/preset/6b336c210cf2c49bb0c8f567/og/cnn',
    '[{"url":"https://img.iol.pt/preset/6b336c210cf2c49bb0c8f567/og/cnn","alt":"葡萄牙司法警察网络犯罪部门针对政务系统漏洞治理发布警示配图"}]',
    '["数字政务","网络安全","零信任","应急响应"]',
    'zh',
    0,
    0,
    '2026-12-30T12:10:00.000Z',
    '2026-12-30T12:10:00.000Z'
  ),
  (
    'trend_20261230_1200_malaysia_ai_cybersecurity_norm',
    'official_trends',
    '马来西亚呼吁确立“安全优先于便捷”新常态，应对 AI 驱动的网络威胁'
      || char(10) || char(10)
      || '据马来西亚媒体 NST Online 报道，在金融市场经历安全事件考验并面对 AI 驱动网络威胁持续升级的背景下，马来西亚官方公开呼吁公众与各类机构确立“网络安全优先于交易速度与便捷性”的新常态，在风险防控与数字化体验之间重新校准平衡点。'
      || char(10) || char(10)
      || '深度观察：生成式 AI 显著降低了自动化漏洞探测、多语种精准钓鱼与语音伪造的实施门槛，传统“无感极速交易”的产品设计逻辑正面临前所未有的滥用风险。在资本市场与线上金融场景中，适当引入分级强认证（如硬件密钥与生物特征二次确认）并辅以 AI 异常行为防御，正成为各国监管与产品架构的共同转向。'
      || char(10) || char(10)
      || '讨论引导：在 AI 钓鱼与深度伪造愈发逼真的当下，你在日常金融或工作账号登录中，愿意为更高安全性接受多少额外的验证步骤？'
      || char(10) || char(10)
      || '#AI安全 #网络安全 #AI治理 #资本市场'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- NST Online: https://www.nst.com.my/news/nation/2026/12/1609258/embrace-cybersecurity-new-norm-stay-vigilant-says-johan',
    'https://storage.googleapis.com/origin-awsassets.nst.com.my/images/socialmedia/4B51BDE75AD6F7AD1997DF6D48B25CBD_data.jpg',
    '[{"url":"https://storage.googleapis.com/origin-awsassets.nst.com.my/images/socialmedia/4B51BDE75AD6F7AD1997DF6D48B25CBD_data.jpg","alt":"马来西亚吉隆坡金融科技与 AI 时代网络安全治理研讨场景"}]',
    '["AI安全","网络安全","AI治理","资本市场"]',
    'zh',
    0,
    0,
    '2026-12-30T12:11:00.000Z',
    '2026-12-30T12:11:00.000Z'
  ),
  (
    'trend_20261230_1200_austria_easybank_banking_outage',
    'official_trends',
    '奥地利 easybank 网银与证券 App 再度发生技术故障，金融高可用架构受关注'
      || char(10) || char(10)
      || '据奥地利媒体 Kurier 报道，奥地利 BAWAG 集团旗下数字银行 easybank 于周一晚间再度出现技术故障，导致 Web 端网银登录无法访问，移动端 App 中的证券托管账户查询与交易操作也同步陷入中断，引发大量客户不满。'
      || char(10) || char(10)
      || '深度观察：数字银行同时承载日常支付与证券托管等高时效金融服务，一旦统一身份网关或核心聚合接口发生单点退化，就会同时瘫痪 Web 与 App 双端入口。金融级高可用架构不仅要求底层多活容灾，更需要在业务域之间实施严格的舱壁隔离与降级兜底，避免登录认证波动或单一子系统变更波及证券交易等关键路径。'
      || char(10) || char(10)
      || '讨论引导：对于完全依赖线上渠道的纯数字银行，你认为最不可容忍的是短时登录中断，还是故障期间缺乏透明的实时状态页与恢复预期？'
      || char(10) || char(10)
      || '#高可用架构 #金融科技 #企业运维 #数字化转型'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Kurier: https://kurier.at/wirtschaft/online-banking-probleme-easybank-bawag/403216019',
    'https://image.kurier.at/images/facebook/9401949/46-224202849.jpg?versionId=220e06d057d1',
    '[{"url":"https://image.kurier.at/images/facebook/9401949/46-224202849.jpg?versionId=220e06d057d1","alt":"奥地利 easybank 移动网银登录异常与金融系统运维保障配图"}]',
    '["高可用架构","金融科技","企业运维","数字化转型"]',
    'zh',
    0,
    0,
    '2026-12-30T12:12:00.000Z',
    '2026-12-30T12:12:00.000Z'
  ),
  (
    'trend_20261230_1200_uk_bt_copper_landline_switchoff',
    'official_trends',
    '英国电信 BT 加速关停传统铜缆固话网，数千未迁移家庭将转入应急备份'
      || char(10) || char(10)
      || '据英国《卫报》（The Guardian）报道，随着英国电信（BT）计划于 1 月 31 日关停部分传统铜缆固话服务，目前仍有数千户使用老旧线路的家庭尚未完成数字化迁移。为避免彻底断联，运营商正将受影响用户转入应急备份方案，以确保紧急呼叫服务在过渡期保持可用。'
      || char(10) || char(10)
      || '深度观察：国家级公共交换电话网（PSTN）向全 IP 光纤数字语音的切换，是基础设施现代化中最棘手的“长尾迁移”工程。传统铜缆固话自带局端供电，在市电中断时仍可拨打急救电话，而光纤宽带语音高度依赖本地路由器供电与备电电池——如何在推进基础设施降本升级的同时兜底老年群体与极端停电场景的通信生命线，是所有电信运营商必须回答的架构考题。'
      || char(10) || char(10)
      || '讨论引导：在传统铜缆固话全面退网、转向全光纤 IP 语音的进程中，你认为运营商应当为脆弱家庭标配离线备电设备还是蜂窝应急终端？'
      || char(10) || char(10)
      || '#基础设施 #数字化转型 #公共安全 #高可用架构'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- The Guardian: https://www.theguardian.com/business/2026/dec/30/digital-deadline-looms-uk-landline-customers-bt',
    'https://i.guim.co.uk/img/media/d3555c264355ddd0a1b7078b86e2203239bc0d1f/480_0_4800_3840/master/4800.jpg?width=1200&height=630&quality=85&auto=format&fit=crop&precrop=40:21,offset-x50,offset-y0&overlay-align=bottom%2Cleft&overlay-width=100p&overlay-base64=L2ltZy9zdGF0aWMvb3ZlcmxheXMvdGctZGVmYXVsdC5wbmc&enable=upscale&s=4a62c0da620c7413e90bc1d2df9756ad',
    '[{"url":"https://i.guim.co.uk/img/media/d3555c264355ddd0a1b7078b86e2203239bc0d1f/480_0_4800_3840/master/4800.jpg?width=1200&height=630&quality=85&auto=format&fit=crop&precrop=40:21,offset-x50,offset-y0&overlay-align=bottom%2Cleft&overlay-width=100p&overlay-base64=L2ltZy9zdGF0aWMvb3ZlcmxheXMvdGctZGVmYXVsdC5wbmc&enable=upscale&s=4a62c0da620c7413e90bc1d2df9756ad","alt":"英国传统固定电话线路切换全光纤数字语音网络与应急通信保障配图"}]',
    '["基础设施","数字化转型","公共安全","高可用架构"]',
    'zh',
    0,
    0,
    '2026-12-30T12:13:00.000Z',
    '2026-12-30T12:13:00.000Z'
  ),
  (
    'trend_20261230_1200_gbr_national_rail_ticketing_app',
    'official_trends',
    '英国国有铁路 GBR 推进全国统一票务网站与 App，拟整合 14 家运营商系统'
      || char(10) || char(10)
      || '据英国交通媒体 ianVisits 报道，英国大不列颠铁路（Great British Railways，GBR）正式公布全国统一票务服务计划，拟通过一个国家级网站和移动应用逐步取代目前 14 家国有铁路运营商各自为政的购票系统，相关消息随即引发公众对大型公共软件工程预算与跨系统整合难度的热议。'
      || char(10) || char(10)
      || '深度观察：将 14 套历史演进各异、票价规则错综复杂的铁路零售系统收敛为统一平台，真正的工程瓶颈往往不在前端界面重构，而在底层复杂票价计算引擎、跨线路清算对账以及历史遗留闸机协议的兼容治理。若不能先在数据模型与票价规则层面完成标准化简化，单纯做前端大一统极易陷入公共 IT 项目常见的延期与超支陷阱。'
      || char(10) || char(10)
      || '讨论引导：面对国家级轨道交通票务大一统改造，你认为应该先大刀阔斧简化底层票价规则，还是优先通过聚合 API 统一用户体验？'
      || char(10) || char(10)
      || '#轨道交通 #数字化转型 #数字政务 #基础设施'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- ianVisits: https://www.ianvisits.co.uk/articles/one-railway-one-website-gbr-sets-out-plans-for-national-ticketing-service-95308/',
    'https://www.ianvisits.co.uk/wp-content/uploads/sites/2/social-cards/95308/facebook.jpg',
    '[{"url":"https://www.ianvisits.co.uk/wp-content/uploads/sites/2/social-cards/95308/facebook.jpg","alt":"英国大不列颠铁路 GBR 全国统一铁路票务数字平台规划配图"}]',
    '["轨道交通","数字化转型","数字政务","基础设施"]',
    'zh',
    0,
    0,
    '2026-12-30T12:14:00.000Z',
    '2026-12-30T12:14:00.000Z'
  ),
  (
    'trend_20261230_1200_gta6_holiday_console_sales',
    'official_trends',
    'GTA 6 圣诞假期横扫 PS5 与 Xbox 榜单，CS2 在 Steam 创收超前五付费游戏总和'
      || char(10) || char(10)
      || '据行业分析机构 The Alinea Insight newsletter 发布的最新圣诞假期周报显示，《GTA 6》在 PS5 与 Xbox 两大主机平台占据统治级地位，全面领跑假期畅销榜单；而在 PC 端 Steam 平台，长青免费竞技游戏《Counter-Strike 2》的同期收入甚至超过了前五名付费游戏的总和。'
      || char(10) || char(10)
      || '深度观察：这组跨平台假期数据清晰折射出当下游戏产业的两极分化格局：主机生态依然高度依赖顶级买断制 3A 超级 IP 驱动硬件装机与周期性爆发，而 PC 生态的商业引擎则被具备高频社交互动、虚拟经济闭环与极低上手门槛的长线免费服务型游戏牢牢掌控。对研发团队而言，平台受众的付费结构差异正直接决定立项与商业化架构选择。'
      || char(10) || char(10)
      || '讨论引导：这个圣诞跨年假期，你的游戏时间更多花在了《GTA 6》这类主机重磅买断大作，还是《CS2》等 PC 长青联机竞技游戏上？'
      || char(10) || char(10)
      || '#GTA6 #主机游戏 #PlayStation #Xbox'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- The Alinea Insight newsletter: https://alineaanalytics.substack.com/p/who-won-holiday-week-on-xbox-playstation',
    'https://substackcdn.com/image/fetch/$s_!m4BV!,w_1200,h_675,c_fill,f_jpg,q_auto:good,fl_progressive:steep,g_auto/https%3A%2F%2Fsubstack-post-media.s3.amazonaws.com%2Fpublic%2Fimages%2Fb2014a03-7048-499a-9fdd-323cd672bd71_1240x724.png',
    '[{"url":"https://substackcdn.com/image/fetch/$s_!m4BV!,w_1200,h_675,c_fill,f_jpg,q_auto:good,fl_progressive:steep,g_auto/https%3A%2F%2Fsubstack-post-media.s3.amazonaws.com%2Fpublic%2Fimages%2Fb2014a03-7048-499a-9fdd-323cd672bd71_1240x724.png","alt":"圣诞假期 PlayStation、Xbox 与 Steam 平台游戏销量与收入对比图表"}]',
    '["GTA6","主机游戏","PlayStation","Xbox"]',
    'zh',
    0,
    0,
    '2026-12-30T12:15:00.000Z',
    '2026-12-30T12:15:00.000Z'
  ),
  (
    'trend_20261230_1200_rockstar_sued_gta6_likeness',
    'official_trends',
    '演员起诉 Rockstar Games，指控《GTA 6》主要角色未经授权使用其肖像'
      || char(10) || char(10)
      || '据科技媒体 Beebom 报道，一名演员正式向法院起诉游戏开发商 Rockstar Games，指控其在热门大作《Grand Theft Auto VI》中为主要角色“Boobie Ike”未经授权使用了其本人形象与特征，再度将 3A 游戏写实建模与数字肖像权边界推上舆论风口。'
      || char(10) || char(10)
      || '深度观察：随着超写实扫描、动作捕捉与生成式美术管线在顶级游戏工业中全面普及，虚拟角色的面部特征、声线与神态正越来越逼近真实人物。这一方面极大提升了叙事沉浸感，另一方面也让美术资产合规溯源与数字肖像授权管理变得更加复杂——大型工作室未来必须在角色概念设计到终版资产入库的全流程中引入严格的知识产权与相似度合规审查。'
      || char(10) || char(10)
      || '讨论引导：在超写实 3A 游戏与 AI 辅助建模时代，你认为法律应如何界定“艺术创作致敬”与“侵犯真人数字肖像权”的边界？'
      || char(10) || char(10)
      || '#GTA6 #游戏开发 #游戏IP #隐私保护'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Beebom: https://beebom.com/gta-6-actor-sues-rockstar-games-over-boobie-ike/',
    'https://static.beebom.com/wp-content/uploads/2026/12/actor-sues-rockstar-over-gta-6-boobie-ike.jpeg',
    '[{"url":"https://static.beebom.com/wp-content/uploads/2026/12/actor-sues-rockstar-over-gta-6-boobie-ike.jpeg","alt":"Rockstar Games 遭遇 GTA 6 角色肖像权诉讼事件新闻配图"}]',
    '["GTA6","游戏开发","游戏IP","隐私保护"]',
    'zh',
    0,
    0,
    '2026-12-30T12:16:00.000Z',
    '2026-12-30T12:16:00.000Z'
  ),
  (
    'trend_20261230_1200_nl_solar_feed_in_tariff_2027',
    'official_trends',
    '荷兰 2027 年起终结户用光伏净计量政策，余电上网补贴价差引爆能源账单重算'
      || char(10) || char(10)
      || '据荷兰能源比价平台 Energievergelijk.nl 报道，自 2027 年 1 月 1 日起，荷兰将正式取消长期实施的户用太阳能净计量政策（salderingsregeling）。此后家庭回馈电网的每一度余电将不再按购电价等额抵扣，而是改由各电力供应商按差异化上网补贴独立结算，引发屋顶光伏用户全面重算家庭能源账单。'
      || char(10) || char(10)
      || '深度观察：户用光伏渗透率突破临界点后，午间集中反送电会导致配电网电压抬升与负电价频发，取消净计量本质上是倒逼分布式能源从“粗放并网”走向“本地消纳与弹性调度”。在这一政策拐点下，户用储能电池、双向充电桩（V2H）以及基于分时电价的家庭能源管理系统（HEMS）将从锦上添花变为提升光伏投资回报率的关键硬件与软件基础设施。'
      || char(10) || char(10)
      || '讨论引导：当户用光伏余电上网补贴大幅收窄，你认为家庭用户更划算的投资方向是加装户用储能电池，还是配置智能家电定时错峰用电？'
      || char(10) || char(10)
      || '#绿色能源 #能源电网 #电网韧性 #气候科技'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Energievergelijk.nl: https://www.energievergelijk.nl/nieuws/terugleververgoeding-in-2027-hier-houd-je-het-meest-over-en-hier-bijna-niets',
    'https://www.energievergelijk.nl/wp-content/uploads/2026/12/Teruglevering-zonnepanelen-2027.jpg',
    '[{"url":"https://www.energievergelijk.nl/wp-content/uploads/2026/12/Teruglevering-zonnepanelen-2027.jpg","alt":"荷兰住宅屋顶光伏发电板与 2027 年余电上网结算机制变化配图"}]',
    '["绿色能源","能源电网","电网韧性","气候科技"]',
    'zh',
    0,
    0,
    '2026-12-30T12:17:00.000Z',
    '2026-12-30T12:17:00.000Z'
  ),
  (
    'trend_20261230_1200_solar_ev_energy_transition_resilience',
    'official_trends',
    '地缘冲击放大化石燃料脆弱性，光伏与电动车正重塑全球能源转型韧性'
      || char(10) || char(10)
      || '据清洁能源媒体 Canary Media 分析报道，中东地缘局势引发的能源供应冲击再次暴露了高度依赖进口化石燃料的脆弱性。分析指出，凭借“阳光无法被封锁”的本地化发电特性，分布式光伏与新能源汽车的组合正成为越来越多国家对冲国际油价波动、增强能源独立性的核心抓手。'
      || char(10) || char(10)
      || '深度观察：能源转型正从单一的“减碳环保议题”加速演变为关乎宏观经济与国家安全的“供应链韧性工程”。当光伏组件与动力电池成本持续下探，能源进口国只需一次性投入资本购置制造设备与电站资产，即可换取长达数十年的本地零边际燃料成本电力供给，这种由“持续进口消耗品”向“本地化基础设施资产”的范式切换，正在深刻改写全球能源地缘格局。'
      || char(10) || char(10)
      || '讨论引导：在你看来，当前推动全球新能源车与光伏加速普及的最强驱动力，已经是能源安全与经济账，还是环保减碳政策？'
      || char(10) || char(10)
      || '#绿色能源 #新能源汽车 #气候科技 #全球经济'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Canary Media: https://www.canarymedia.com/articles/clean-energy/iran-war-energy-transition-solar-oil-electric-vehicles',
    'https://img.canarymedia.com/content/uploads/Thailand-EV-charging_GettyImages-2267854094_2026-12-23-220423_jqej.jpg?auto=compress%2Cformat&crop=focalpoint&fit=crop&fp-x=0.5&fp-y=0.5&h=630&q=82&w=1200&s=bd4198337c61254bb79d1fa3e6e27437',
    '[{"url":"https://img.canarymedia.com/content/uploads/Thailand-EV-charging_GettyImages-2267854094_2026-12-23-220423_jqej.jpg?auto=compress%2Cformat&crop=focalpoint&fit=crop&fp-x=0.5&fp-y=0.5&h=630&q=82&w=1200&s=bd4198337c61254bb79d1fa3e6e27437","alt":"新能源汽车充电站与光伏清洁能源提升能源供应韧性场景"}]',
    '["绿色能源","新能源汽车","气候科技","全球经济"]',
    'zh',
    0,
    0,
    '2026-12-30T12:18:00.000Z',
    '2026-12-30T12:18:00.000Z'
  ),
  (
    'trend_20261230_1200_nato_space_nuclear_satellite_warning',
    'official_trends',
    '北约与英国官员警示太空核威胁，低轨卫星与关键航天基础设施安全成焦点'
      || char(10) || char(10)
      || '据英国《独立报》（The Independent）报道，围绕俄罗斯太空核能力动向的相关报告引发北约与英国高层公开警示。尽管俄方对此予以否认，但事件已促使各国安全与通信部门重新审视近地轨道卫星网络在现代社会中的抗毁能力与战略脆弱性。'
      || char(10) || char(10)
      || '深度观察：现代通信互联网、全球导航定位（GNSS）以及金融交易高精度授时都高度依赖在轨卫星群，高空核电磁脉冲或轨道碎片级联碰撞对无屏蔽商用低轨星座具有毁灭性威胁。从系统工程视角看，未来关键天基基础设施将加速向“多轨道异构冗余 + 抗辐射加固设计 + 地面原子钟/光纤授时备份”演进，以降低单一轨道层失效带来的系统性停摆风险。'
      || char(10) || char(10)
      || '讨论引导：随着全球通信与导航越来越依赖近地轨道商业卫星星座，你认为地面关键行业是否必须强制保留非卫星依赖的离线备份通道？'
      || char(10) || char(10)
      || '#商业航天 #基础设施 #公共安全 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- The Independent: https://www.independent.co.uk/news/uk/home-news/nuclear-satellite-wes-streeting-russia-putin-b3109927.html',
    'https://static.independent.co.uk/2026/12/04/8/46/GettyImages-139770002.jpeg?trim=0,1,0,0&width=1200&height=800&crop=1200:800',
    '[{"url":"https://static.independent.co.uk/2026/12/04/8/46/GettyImages-139770002.jpeg?trim=0,1,0,0&width=1200&height=800&crop=1200:800","alt":"近地轨道卫星通信网络与太空基础设施安全警示配图"}]',
    '["商业航天","基础设施","公共安全","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-30T12:19:00.000Z',
    '2026-12-30T12:19:00.000Z'
  ),
  (
    'trend_20261230_1200_hbo_harry_potter_46m_viewers',
    'official_trends',
    'HBO《哈利·波特》剧集全球观众达 4680 万，大幅刷新流媒体顶级 IP 纪录'
      || char(10) || char(10)
      || '据英国广播公司（BBC）报道，Skydance 最新披露的收视数据显示，HBO 出品的《哈利·波特》剧集全球累计观看人数已达到 4680 万，比此前由《权力的游戏》衍生剧《龙之家族》保持的平台纪录高出近 2000 万，展现出超级 IP 在全球流媒体分发生态中的强劲拉新号召力。'
      || char(10) || char(10)
      || '深度观察：在流媒体行业普遍进入存量竞争与会员流失率承压的阶段，具备跨代际全球认知度的头部 IP 仍是降低获客成本、支撑全球同步首播与高并发 CDN 流量变现的最稳妥筹码。同时，周播剧集制造的持续社交话题长尾效应，也再次验证了“精品化大制作 + 精细化排播节奏”在提升订阅留存上的商业优势。'
      || char(10) || char(10)
      || '讨论引导：在流媒体平台纷纷重金翻拍经典超级 IP 的趋势下，你更看重作品对原著细节的高还原度，还是期待看到全新的视角改编？'
      || char(10) || char(10)
      || '#流媒体 #影视工业 #内容生态 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- BBC: https://www.bbc.co.uk/news/articles/cqvggpd4z5dvo',
    'https://ichef.bbci.co.uk/ace/branded_news/1200/cpsprodpb/0781/live/f7486040-0396-11f2-b462-6bbda1ac84cb.jpg',
    '[{"url":"https://ichef.bbci.co.uk/ace/branded_news/1200/cpsprodpb/0781/live/f7486040-0396-11f2-b462-6bbda1ac84cb.jpg","alt":"HBO《哈利·波特》剧集全球热播刷新流媒体收视纪录新闻配图"}]',
    '["流媒体","影视工业","内容生态","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-30T12:20:00.000Z',
    '2026-12-30T12:20:00.000Z'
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
  'trend_20261230_1200_asml_sk_hynix_6_5b_order',
  'trend_20261230_1200_ces_2027_hon_hai_edge_ai',
  'trend_20261230_1200_sg_nhg_health_246k_breach',
  'trend_20261230_1200_asia_banks_20m_cyberattacks',
  'trend_20261230_1200_india_jio_payments_bank_cyber',
  'trend_20261230_1200_france_monoprix_cyberattack',
  'trend_20261230_1200_swiss_mobiliar_portal_offline',
  'trend_20261230_1200_norway_dnb_finans_data_breach',
  'trend_20261230_1200_france_spain_gov_cyberattacks',
  'trend_20261230_1200_portugal_pj_gov_site_shutdown',
  'trend_20261230_1200_malaysia_ai_cybersecurity_norm',
  'trend_20261230_1200_austria_easybank_banking_outage',
  'trend_20261230_1200_uk_bt_copper_landline_switchoff',
  'trend_20261230_1200_gbr_national_rail_ticketing_app',
  'trend_20261230_1200_gta6_holiday_console_sales',
  'trend_20261230_1200_rockstar_sued_gta6_likeness',
  'trend_20261230_1200_nl_solar_feed_in_tariff_2027',
  'trend_20261230_1200_solar_ev_energy_transition_resilience',
  'trend_20261230_1200_nato_space_nuclear_satellite_warning',
  'trend_20261230_1200_hbo_harry_potter_46m_viewers'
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
    'tt_20261230_1200_asml_sk_hynix_6_5b_order',
    '2026-12-30:NL:asml-sk-hynix-6-5b-order',
    'NL',
    'asml-sk-hynix-6-5b-order',
    'dankzij de ai gekte krijgt asml een bestelling van 6 5 miljard euro',
    '半导体',
    '2000+',
    2000,
    99,
    '[{"title":"Dankzij de AI-gekte krijgt ASML een bestelling van 6,5 miljard euro","url":"https://www.omroepbrabant.nl/nieuws/6041489/dankzij-de-ai-gekte-krijgt-asml-een-bestelling-van-65-miljard-euro","source":"Omroep Brabant","snippet":"荷兰半导体设备巨头 ASML 宣布收到韩国存储芯片制造商 SK 海力士超过 65 亿欧元的芯片制造设备订单，在 AI 算力需求爆发背景下有效对冲了部分区域出口限制带来的增长压力。"}]',
    'Omroep Brabant',
    'published',
    'trend_20261230_1200_asml_sk_hynix_6_5b_order',
    '2026-12-30T12:01:00.000Z',
    '2026-12-30T12:01:00.000Z',
    '2026-12-30T12:01:00.000Z'
  ),
  (
    'tt_20261230_1200_ces_2027_hon_hai_edge_ai',
    '2026-12-30:TW:ces-2027-hon-hai-edge-ai',
    'TW',
    'ces-2027-hon-hai-edge-ai',
    'ces 2027 hon hai edge ai age of intelligence',
    '端侧AI',
    '1000+',
    1000,
    97,
    '[{"title":"CES開辦一甲子 台廠參戰五大投資亮點！鴻海首度下場參展！","url":"https://tw.stock.yahoo.com/news/ces%E9%96%8B%E8%BE%A6%E4%B8%80%E7%94%B2%E5%AD%90-%E5%8F%B0%E5%BB%A0%E5%8F%83%E6%88%B0%E4%BA%94%E5%A4%A7%E6%8A%95%E8%B3%87%E4%BA%AE%E9%BB%9E%EF%BC%81%E9%B4%BB%E6%B5%B7%E9%A6%96%E5%BA%A6%E4%B8%8B%E5%A0%B4%E5%8F%83%E5%B1%95%EF%BC%81%E9%BB%83%E4%BB%81%E5%8B%B3%E9%80%99%E5%B1%86%E6%9C%83%E4%BE%86%E5%97%8E%EF%BC%9F%EF%BD%9C%E7%9B%A4%E9%BB%9E%E6%A6%82%E5%BF%B5%E8%82%A1-100000040.html","source":"Yahoo股市","snippet":"2027 年 CES 迎来开办 60 周年，以“Next Starts Here”和“智慧时代（Age of Intelligence）”为主轴；鸿海首度亲自参展，带动台湾网通、服务器与端侧 AI 硬件供应链集中亮相。"}]',
    'Yahoo股市',
    'published',
    'trend_20261230_1200_ces_2027_hon_hai_edge_ai',
    '2026-12-30T12:02:00.000Z',
    '2026-12-30T12:02:00.000Z',
    '2026-12-30T12:02:00.000Z'
  ),
  (
    'tt_20261230_1200_sg_nhg_health_246k_breach',
    '2026-12-30:SG:sg-nhg-health-246k-breach',
    'SG',
    'sg-nhg-health-246k-breach',
    'nhg health cybersecurity incident data breach 246k healthier sg',
    '数据泄露',
    '1000+',
    1000,
    98,
    '[{"title":"NHG Health cybersecurity incident: 246,000 Healthier SG and screening records accessed","url":"https://www.channelnewsasia.com/singapore/nhg-health-cybersecurity-incident-data-breach-6742701","source":"CNA","snippet":"新加坡 NHG Health 继上周披露客户关系管理系统遭入侵涉及约 110 万人个人数据后，进一步确认约 24.6 万人的 Healthier SG 计划及健康筛查记录同样遭到未授权访问。"}]',
    'CNA',
    'published',
    'trend_20261230_1200_sg_nhg_health_246k_breach',
    '2026-12-30T12:03:00.000Z',
    '2026-12-30T12:03:00.000Z',
    '2026-12-30T12:03:00.000Z'
  ),
  (
    'tt_20261230_1200_asia_banks_20m_cyberattacks',
    '2026-12-30:SG:asia-banks-20m-cyberattacks',
    'SG',
    'asia-banks-20m-cyberattacks',
    'asia bank cyberattacks 20m unauthorized transfers singapore transfer delays',
    '金融安全',
    '2000+',
    2000,
    98,
    '[{"title":"Asia bank cyberattacks prompt Singapore banks to weigh lower limits and transfer delays","url":"https://www.cnbc.com/2026/12/30/asia-bank-cyberattacks-transfer-delays.html","source":"CNBC","snippet":"亚洲银行业近期遭遇多起网络攻击，导致约 2000 万美元未授权转账；新加坡银行公会（ABS）表示成员行可能下调交易限额、强化身份校验并延迟部分转账，同时承诺赔付因网络攻击造成的客户损失。"}]',
    'CNBC',
    'published',
    'trend_20261230_1200_asia_banks_20m_cyberattacks',
    '2026-12-30T12:04:00.000Z',
    '2026-12-30T12:04:00.000Z',
    '2026-12-30T12:04:00.000Z'
  ),
  (
    'tt_20261230_1200_india_jio_payments_bank_cyber',
    '2026-12-30:SG:india-jio-payments-bank-cyber',
    'SG',
    'india-jio-payments-bank-cyber',
    'india jio financial services cyber incident payments bank unit',
    '金融安全',
    '500+',
    500,
    96,
    '[{"title":"India''s Jio Financial Services reports cyber incident at payments bank unit","url":"https://www.channelnewsasia.com/asia/india-jio-financial-services-cyber-incident-payments-bank-unit-6742646","source":"CNA","snippet":"印度 Jio Financial Services 通报其支付银行子公司发生网络安全事件，成为近期冲击印度金融机构的一连串网络入侵中的最新一例，引发外界对数字支付底层安全架构的担忧。"}]',
    'CNA',
    'published',
    'trend_20261230_1200_india_jio_payments_bank_cyber',
    '2026-12-30T12:05:00.000Z',
    '2026-12-30T12:05:00.000Z',
    '2026-12-30T12:05:00.000Z'
  ),
  (
    'tt_20261230_1200_france_monoprix_cyberattack',
    '2026-12-30:FR:france-monoprix-cyberattack',
    'FR',
    'france-monoprix-cyberattack',
    'monoprix vise par une cyberattaque',
    '网络安全',
    '1000+',
    1000,
    95,
    '[{"title":"Monoprix visé par une cyberattaque","url":"https://www.lemonde.fr/pixels/article/2026/12/29/monoprix-vise-par-une-cyberattaque_6826318_4408996.html","source":"Le Monde.fr","snippet":"法国知名连锁零售商 Monoprix 证实遭遇网络攻击并造成部分客户个人数据泄露，但强调客户银行支付信息与账户密码均未受影响，目前安全事件已得到控制。"}]',
    'Le Monde.fr',
    'published',
    'trend_20261230_1200_france_monoprix_cyberattack',
    '2026-12-30T12:06:00.000Z',
    '2026-12-30T12:06:00.000Z',
    '2026-12-30T12:06:00.000Z'
  ),
  (
    'tt_20261230_1200_swiss_mobiliar_portal_offline',
    '2026-12-30:CH:swiss-mobiliar-portal-offline',
    'CH',
    'swiss-mobiliar-portal-offline',
    'cyberangriff auf mobiliar schlimmer als befuerchtet 700 000 kunden betroffen',
    '网络安全',
    '1000+',
    1000,
    96,
    '[{"title":"Cyberangriff auf Mobiliar schlimmer als befürchtet: 700''000 Kunden betroffen","url":"https://www.watson.ch/schweiz/digital/786504144-cyberangriff-auf-mobiliar-schlimmer-als-befuerchtet-700-000-kunden-betroffen","source":"Watson","snippet":"瑞士大型保险公司 Mobiliar 遭遇的网络攻击影响规模超出预期，约 70 万客户受波及，事发三周后其 Meine Mobiliar 应用与在线客户门户仍处于离线状态。"}]',
    'Watson',
    'published',
    'trend_20261230_1200_swiss_mobiliar_portal_offline',
    '2026-12-30T12:07:00.000Z',
    '2026-12-30T12:07:00.000Z',
    '2026-12-30T12:07:00.000Z'
  ),
  (
    'tt_20261230_1200_norway_dnb_finans_data_breach',
    '2026-12-30:NO:norway-dnb-finans-data-breach',
    'NO',
    'norway-dnb-finans-data-breach',
    'dnb datter rammet av datainnbrudd',
    '数据泄露',
    '500+',
    500,
    95,
    '[{"title":"DNB-datter rammet av datainnbrudd","url":"https://e24.no/boers-og-finans/i/2v3zax/dnb-datter-rammet-av-datainnbrudd","source":"E24","snippet":"挪威最大银行集团 DNB 旗下子公司 DNB Finans 发现一起数据入侵事件，部分客户的个人敏感信息可能已被未授权访问或泄露，机构已启动安全排查与客户通知流程。"}]',
    'E24',
    'published',
    'trend_20261230_1200_norway_dnb_finans_data_breach',
    '2026-12-30T12:08:00.000Z',
    '2026-12-30T12:08:00.000Z',
    '2026-12-30T12:08:00.000Z'
  ),
  (
    'tt_20261230_1200_france_spain_gov_cyberattacks',
    '2026-12-30:IT:france-spain-gov-cyberattacks',
    'IT',
    'france-spain-gov-cyberattacks',
    'francia attacco informatico sito assemblea nazionale spagna fisco',
    '数字政务',
    '500+',
    500,
    94,
    '[{"title":"Francia, attacco informatico al sito dell''Assemblea nazionale","url":"https://www.tgcom24.mediaset.it/mondo/francia-attacco-informatico-sito-assemblea-nazionale_120683668-202602k.shtml","source":"Tgcom24","snippet":"法国国民议会官网与西班牙税务局（Agenzia delle Entrate）网站接连遭到网络攻击，凸显年末关键节点欧洲公共部门面向公众的 Web 门户持续面临高强度攻击压力。"}]',
    'Tgcom24',
    'published',
    'trend_20261230_1200_france_spain_gov_cyberattacks',
    '2026-12-30T12:09:00.000Z',
    '2026-12-30T12:09:00.000Z',
    '2026-12-30T12:09:00.000Z'
  ),
  (
    'tt_20261230_1200_portugal_pj_gov_site_shutdown',
    '2026-12-30:PT:portugal-pj-gov-site-shutdown',
    'PT',
    'portugal-pj-gov-site-shutdown',
    'pj alerta que suspender sites nao resolve ciberataques ao estado',
    '数字政务',
    '200+',
    200,
    94,
    '[{"title":"PJ alerta que suspender sites não resolve ciberataques ao Estado","url":"https://cnnportugal.iol.pt/ciberataques/policia-judiciaria/pj-alerta-que-suspender-sites-nao-resolve-ciberataques-ao-estado/20261229/6b336df70cf26fcef58b9fb8","source":"CNN Portugal","snippet":"葡萄牙司法警察（PJ）网络犯罪部门负责人 José Ribeiro 指出，面对针对国家机构的网络攻击，单纯采取临时下线政府网站的“止血”做法无法消除底层系统漏洞，必须推动持续加固与主动治理。"}]',
    'CNN Portugal',
    'published',
    'trend_20261230_1200_portugal_pj_gov_site_shutdown',
    '2026-12-30T12:10:00.000Z',
    '2026-12-30T12:10:00.000Z',
    '2026-12-30T12:10:00.000Z'
  ),
  (
    'tt_20261230_1200_malaysia_ai_cybersecurity_norm',
    '2026-12-30:MY:malaysia-ai-cybersecurity-norm',
    'MY',
    'malaysia-ai-cybersecurity-norm',
    'embrace cybersecurity as new norm stay vigilant says johan',
    'AI安全',
    '500+',
    500,
    95,
    '[{"title":"Embrace cybersecurity as new norm, stay vigilant, says Johan","url":"https://www.nst.com.my/news/nation/2026/12/1609258/embrace-cybersecurity-new-norm-stay-vigilant-says-johan","source":"NST Online","snippet":"面对 AI 驱动的网络威胁持续升级，马来西亚官方在金融市场经历安全事件考验后呼吁公众与机构确立“网络安全优先于交易速度与便捷性”的新常态，在风险控制与数字体验之间重新平衡。"}]',
    'NST Online',
    'published',
    'trend_20261230_1200_malaysia_ai_cybersecurity_norm',
    '2026-12-30T12:11:00.000Z',
    '2026-12-30T12:11:00.000Z',
    '2026-12-30T12:11:00.000Z'
  ),
  (
    'tt_20261230_1200_austria_easybank_banking_outage',
    '2026-12-30:AT:austria-easybank-banking-outage',
    'AT',
    'austria-easybank-banking-outage',
    'online banking probleme easybank bawag',
    '高可用架构',
    '500+',
    500,
    93,
    '[{"title":"Online-Banking-Probleme bei easybank und BAWAG","url":"https://kurier.at/wirtschaft/online-banking-probleme-easybank-bawag/403216019","source":"Kurier","snippet":"奥地利 BAWAG 集团旗下数字银行 easybank 周一晚间再度出现技术故障，Web 网银登录无法访问，移动端 App 中的证券托管账户查询与操作亦出现中断。"}]',
    'Kurier',
    'published',
    'trend_20261230_1200_austria_easybank_banking_outage',
    '2026-12-30T12:12:00.000Z',
    '2026-12-30T12:12:00.000Z',
    '2026-12-30T12:12:00.000Z'
  ),
  (
    'tt_20261230_1200_uk_bt_copper_landline_switchoff',
    '2026-12-30:DK:uk-bt-copper-landline-switchoff',
    'DK',
    'uk-bt-copper-landline-switchoff',
    'digital deadline looms uk landline customers bt',
    '基础设施',
    '1000+',
    1000,
    94,
    '[{"title":"Digital deadline looms for UK landline customers as BT accelerates copper switch-off","url":"https://www.theguardian.com/business/2026/dec/30/digital-deadline-looms-uk-landline-customers-bt","source":"The Guardian","snippet":"随着英国电信（BT）计划于 1 月 31 日关停部分传统铜缆固话服务，仍有数千户使用老旧线路的家庭面临断联风险，运营商正将受影响用户迁移至应急备份方案以确保紧急呼叫可用。"}]',
    'The Guardian',
    'published',
    'trend_20261230_1200_uk_bt_copper_landline_switchoff',
    '2026-12-30T12:13:00.000Z',
    '2026-12-30T12:13:00.000Z',
    '2026-12-30T12:13:00.000Z'
  ),
  (
    'tt_20261230_1200_gbr_national_rail_ticketing_app',
    '2026-12-30:GB:gbr-national-rail-ticketing-app',
    'GB',
    'gbr-national-rail-ticketing-app',
    'one railway one website gbr sets out plans for national ticketing service',
    '轨道交通',
    '500+',
    500,
    93,
    '[{"title":"One railway, one website: GBR sets out plans for national ticketing service","url":"https://www.ianvisits.co.uk/articles/one-railway-one-website-gbr-sets-out-plans-for-national-ticketing-service-95308/","source":"ianVisits","snippet":"英国大不列颠铁路（Great British Railways）公布全国统一票务平台计划，将逐步用一个国家级网站和手机 App 取代现有 14 家国有铁路运营商各自为政的购票系统，引发对大型公共软件工程预算与整合难度的讨论。"}]',
    'ianVisits',
    'published',
    'trend_20261230_1200_gbr_national_rail_ticketing_app',
    '2026-12-30T12:14:00.000Z',
    '2026-12-30T12:14:00.000Z',
    '2026-12-30T12:14:00.000Z'
  ),
  (
    'tt_20261230_1200_gta6_holiday_console_sales',
    '2026-12-30:FR:gta6-holiday-console-sales',
    'FR',
    'gta6-holiday-console-sales',
    'who won holiday week on xbox playstation and steam gta 6 cs2',
    'GTA6',
    '2000+',
    2000,
    97,
    '[{"title":"Who won holiday week on Xbox, PlayStation, and Steam?","url":"https://alineaanalytics.substack.com/p/who-won-holiday-week-on-xbox-playstation","source":"The Alinea Insight newsletter","snippet":"Alinea Analytics 最新假期周报显示，《GTA 6》在 PS5 和 Xbox 两大主机平台占据统治级地位；而在 PC 端 Steam 平台，长青免费竞技游戏《Counter-Strike 2》的收入超过前五名付费游戏总和。"}]',
    'The Alinea Insight newsletter',
    'published',
    'trend_20261230_1200_gta6_holiday_console_sales',
    '2026-12-30T12:15:00.000Z',
    '2026-12-30T12:15:00.000Z',
    '2026-12-30T12:15:00.000Z'
  ),
  (
    'tt_20261230_1200_rockstar_sued_gta6_likeness',
    '2026-12-30:MX:rockstar-sued-gta6-likeness',
    'MX',
    'rockstar-sued-gta6-likeness',
    'rockstar games sued by actor over gta vi character likeness',
    'GTA6',
    '1000+',
    1000,
    95,
    '[{"title":"GTA 6 Actor Sues Rockstar Games, Claims Studio Used His Likeness for Boobie Ike","url":"https://beebom.com/gta-6-actor-sues-rockstar-games-over-boobie-ike/","source":"Beebom","snippet":"一名演员正式起诉游戏开发商 Rockstar Games，指控其在《Grand Theft Auto VI》中为主要角色“Boobie Ike”未经授权使用了其本人形象，再次引发 3A 游戏写实建模与数字肖像权边界的行业争议。"}]',
    'Beebom',
    'published',
    'trend_20261230_1200_rockstar_sued_gta6_likeness',
    '2026-12-30T12:16:00.000Z',
    '2026-12-30T12:16:00.000Z',
    '2026-12-30T12:16:00.000Z'
  ),
  (
    'tt_20261230_1200_nl_solar_feed_in_tariff_2027',
    '2026-12-30:NL:nl-solar-feed-in-tariff-2027',
    'NL',
    'nl-solar-feed-in-tariff-2027',
    'terugleververgoeding in 2027 hier houd je het meest over',
    '绿色能源',
    '1000+',
    1000,
    94,
    '[{"title":"Terugleververgoeding in 2027: hier houd je het meest over en hier bijna niets","url":"https://www.energievergelijk.nl/nieuws/terugleververgoeding-in-2027-hier-houd-je-het-meest-over-en-hier-bijna-niets","source":"Energievergelijk.nl","snippet":"自 2027 年 1 月 1 日起，荷兰将正式取消户用太阳能净计量（salderingsregeling），家庭回馈电网的每一度余电改按各电力供应商差异化的上网补贴计价，推动户用储能与智能用电调度加速普及。"}]',
    'Energievergelijk.nl',
    'published',
    'trend_20261230_1200_nl_solar_feed_in_tariff_2027',
    '2026-12-30T12:17:00.000Z',
    '2026-12-30T12:17:00.000Z',
    '2026-12-30T12:17:00.000Z'
  ),
  (
    'tt_20261230_1200_solar_ev_energy_transition_resilience',
    '2026-12-30:PT:solar-ev-energy-transition-resilience',
    'PT',
    'solar-ev-energy-transition-resilience',
    'energy transition solar oil electric vehicles resilience',
    '绿色能源',
    '500+',
    500,
    93,
    '[{"title":"How solar and EVs strengthen energy transition resilience against oil shocks","url":"https://www.canarymedia.com/articles/clean-energy/iran-war-energy-transition-solar-oil-electric-vehicles","source":"Canary Media","snippet":"Canary Media 分析指出，中东局势引发的能源供应冲击再次暴露了进口化石燃料的脆弱性，而“阳光无法被封锁”的分布式光伏与电动车组合正成为各国对冲油价波动、提升能源独立性的核心抓手。"}]',
    'Canary Media',
    'published',
    'trend_20261230_1200_solar_ev_energy_transition_resilience',
    '2026-12-30T12:18:00.000Z',
    '2026-12-30T12:18:00.000Z',
    '2026-12-30T12:18:00.000Z'
  ),
  (
    'tt_20261230_1200_nato_space_nuclear_satellite_warning',
    '2026-12-30:NL:nato-space-nuclear-satellite-warning',
    'NL',
    'nato-space-nuclear-satellite-warning',
    'nuclear satellite warning nato uk space infrastructure',
    '商业航天',
    '1000+',
    1000,
    95,
    '[{"title":"NATO and UK officials warn over space nuclear threat to satellite infrastructure","url":"https://www.independent.co.uk/news/uk/home-news/nuclear-satellite-wes-streeting-russia-putin-b3109927.html","source":"The Independent","snippet":"围绕俄罗斯太空核能力动向的报告引发北约与英国高层公开警示，虽然俄方予以否认，但事件已促使各国重新审视通信、导航与金融授时等关键低轨卫星基础设施的抗毁与冗余设计。"}]',
    'The Independent',
    'published',
    'trend_20261230_1200_nato_space_nuclear_satellite_warning',
    '2026-12-30T12:19:00.000Z',
    '2026-12-30T12:19:00.000Z',
    '2026-12-30T12:19:00.000Z'
  ),
  (
    'tt_20261230_1200_hbo_harry_potter_46m_viewers',
    '2026-12-30:GB:hbo-harry-potter-46m-viewers',
    'GB',
    'hbo-harry-potter-46m-viewers',
    'hbo harry potter tv series reaches 46 8 million global viewers',
    '流媒体',
    '2000+',
    2000,
    96,
    '[{"title":"HBO Harry Potter series reaches 46.8 million viewers globally","url":"https://www.bbc.co.uk/news/articles/cqvggpd4z5dvo","source":"BBC","snippet":"Skydance 披露数据显示，HBO《哈利·波特》剧集全球观看人数已达 4680 万，比此前由《权力的游戏》衍生剧《龙之家族》保持的纪录高出近 2000 万，展现超级 IP 在流媒体分发生态中的强劲拉新能力。"}]',
    'BBC',
    'published',
    'trend_20261230_1200_hbo_harry_potter_46m_viewers',
    '2026-12-30T12:20:00.000Z',
    '2026-12-30T12:20:00.000Z',
    '2026-12-30T12:20:00.000Z'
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
