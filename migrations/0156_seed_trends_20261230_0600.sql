-- Idempotent seed migration for 2026-12-30 06:00 UTC batch of 20 AI-polished Chinese trend posts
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
    'trend_20261230_0600_anthropic_halts_cybersecurity_test_desktop_scan',
    'official_trends',
    'Anthropic 叫停网络安全反欺诈测试：AI 工具 Umber Finch 被曝静默扫描用户桌面'
      || char(10) || char(10)
      || '据英国《卫报》（The Guardian）报道，独立安全研究人员披露 Anthropic 一项代号为“Umber Finch”的反欺诈与网络安全测试工具在未充分告知的情况下，静默收集部分 Claude 账号用户的桌面环境信息；事件曝光后 Anthropic 已紧急关停该测试项目。'
      || char(10) || char(10)
      || '深度观察：当大模型厂商将客户端遥测或反欺诈探针延伸至本地桌面环境时，极易触碰安全边界与用户知情同意红线。尤其是在 AI Agent 逐步具备本地文件系统与终端访问权限的趋势下，安全风控机制本身必须遵循最小权限原则、透明审计日志与显式授权，否则“以安全之名行越权扫描”将直接透支开发者对平台的基础信任。'
      || char(10) || char(10)
      || '讨论引导：在防范账号滥用与保护开发者本地环境隐私之间，你认为 AI 客户端反欺诈检测的合理边界应该划在哪里？'
      || char(10) || char(10)
      || '#Anthropic #AI安全 #AIAgent #隐私保护'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- The Guardian: https://www.theguardian.com/technology/2026/dec/29/anthropic-fraud-prevention-test-ai-users-data-scan',
    'https://i.guim.co.uk/img/media/5a0726c71af19332d1a3095553ff3acc6e341a62/1043_0_5270_4216/master/5270.jpg?width=1200&height=630&quality=85&auto=format&fit=crop&precrop=40:21,offset-x50,offset-y0&overlay-align=bottom%2Cleft&overlay-width=100p&overlay-base64=L2ltZy9zdGF0aWMvb3ZlcmxheXMvdGctZGVmYXVsdC5wbmc&enable=upscale&s=840bb47424232ef8465116aa8eea49a5',
    '[{"url":"https://i.guim.co.uk/img/media/5a0726c71af19332d1a3095553ff3acc6e341a62/1043_0_5270_4216/master/5270.jpg?width=1200&height=630&quality=85&auto=format&fit=crop&precrop=40:21,offset-x50,offset-y0&overlay-align=bottom%2Cleft&overlay-width=100p&overlay-base64=L2ltZy9zdGF0aWMvb3ZlcmxheXMvdGctZGVmYXVsdC5wbmc&enable=upscale&s=840bb47424232ef8465116aa8eea49a5","alt":"卫报报道 Anthropic 因 Umber Finch 测试工具静默扫描用户桌面而叫停网络安全测试配图"}]',
    '["Anthropic","AI安全","AIAgent","隐私保护"]',
    'zh',
    0,
    0,
    '2026-12-30T06:01:00.000Z',
    '2026-12-30T06:01:00.000Z'
  ),
  (
    'trend_20261230_0600_google_two_new_ai_models_breached_employee_login',
    'official_trends',
    '员工登录凭证遭利用：外媒曝 Google 两款新 AI 模型遭遇入侵事件'
      || char(10) || char(10)
      || '据比利时公共广播媒体 VRT NWS 实时追踪报道，一起针对 Google 的网络安全事件中，攻击者利用内部员工的登录凭证绕过防线，导致 Google 旗下两款新 AI 模型遭遇未经授权的访问与入侵风险，引发业界对前沿模型资产防护的高度关注。'
      || char(10) || char(10)
      || '深度观察：随着前沿基础模型的训练成本与商业壁垒不断攀升，模型权重与内部评测接口正成为高级持续性威胁（APT）的核心目标。仅依赖静态身份认证已难以抵御针对研发人员的社会工程学与凭证窃取，科技巨头必须在模型仓库、推理沙箱与内部研发网之间推行硬件密钥强制认证、短生命周期令牌与细粒度零信任访问控制。'
      || char(10) || char(10)
      || '讨论引导：面对针对核心 AI 模型资产的内部凭证攻击，你认为研发团队最该优先落地的防护措施是物理安全密钥还是模型访问隔离沙箱？'
      || char(10) || char(10)
      || '#Google #AI安全 #网络安全 #零信任'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- VRT: https://www.vrt.be/vrtnws/nl/liveblog/login-van-medewerker-gebruikt-2-nieuwe-aimodellen-gehackt-bij-~1776671241366/',
    'https://images.vrt.be/vrtnws_share/2026/12/30/48060d4f-88de-4ea5-b5f2-47613eada3b4.jpg',
    '[{"url":"https://images.vrt.be/vrtnws_share/2026/12/30/48060d4f-88de-4ea5-b5f2-47613eada3b4.jpg","alt":"比利时 VRT 报道攻击者利用员工登录凭证入侵 Google 两款新 AI 模型配图"}]',
    '["Google","AI安全","网络安全","零信任"]',
    'zh',
    0,
    0,
    '2026-12-30T06:02:00.000Z',
    '2026-12-30T06:02:00.000Z'
  ),
  (
    'trend_20261230_0600_meta_ai_chief_alexandr_wang_apologizes_leaked_audio',
    'official_trends',
    'Meta 首席 AI 官 Alexandr Wang 闭门录音泄露后致歉，承认涉“AI 赚钱胜过人类”言论失当'
      || char(10) || char(10)
      || '据福克斯商业频道（Fox Business）报道，一段泄露的闭门音频显示 Meta 首席 AI 官 Alexandr Wang 在向创业者发表讲话时称“AI 将比人类更擅长赚钱”，引发外界强烈争议。随后 Alexandr Wang 在 X 平台公开致歉，承认相关措辞“愚蠢且错误”。'
      || char(10) || char(10)
      || '深度观察：头部 AI 实验室高管的每一句内部表态都可能被放大为行业风向标，进而影响公众对自动化替代就业的焦虑情绪与监管机构的审视力度。当硅谷叙事过度强调“AI 全面超越并替代人类创造经济价值”时，不仅容易在商业伦理层面引发反噬，也会掩盖当前 AI 在真实企业场景中仍高度依赖人机协同的工程现实。'
      || char(10) || char(10)
      || '讨论引导：你认为 AI 领军人物的激进言论是在倒逼行业直面生产力变革，还是在无形中加剧社会对 AI 治理与就业冲击的对立情绪？'
      || char(10) || char(10)
      || '#Meta #人工智能 #AI治理 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Fox Business: https://www.foxbusiness.com/technology/meta-ai-chief-apologizes-dumb-wrong-language-after-leaked-audio-surfaces',
    'https://a57.foxnews.com/static.foxbusiness.com/foxbusiness.com/content/uploads/2026/12/0/0/alexandr-wang-meta-ai-chief-apology-leaked-audio.jpg?ve=1&tl=1',
    '[{"url":"https://a57.foxnews.com/static.foxbusiness.com/foxbusiness.com/content/uploads/2026/12/0/0/alexandr-wang-meta-ai-chief-apology-leaked-audio.jpg?ve=1&tl=1","alt":"Fox Business 报道 Meta 首席 AI 官 Alexandr Wang 因闭门录音泄露在 X 平台公开致歉配图"}]',
    '["Meta","人工智能","AI治理","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-30T06:03:00.000Z',
    '2026-12-30T06:03:00.000Z'
  ),
  (
    'trend_20261230_0600_mkbhd_tesla_cybercab_29990_delivery_impractical',
    'official_trends',
    'MKBHD 提车 29,990 美元特斯拉 Cybercab，实测直言“极不实用”且仍存诸多限制'
      || char(10) || char(10)
      || '据 Notebookcheck 报道，知名科技评测博主 Marques Brownlee（MKBHD）近日正式提取了售价 29,990 美元的特斯拉 Cybercab 自动驾驶电动车并分享首测体验。他指出车辆不仅存在车身接缝不均等做工瑕疵，还在实际驾驶场景与软件稳定性方面存在较多限制，目前对普通消费者而言仍显得过于不成熟。'
      || char(10) || char(10)
      || '深度观察：以激进成本压低至 3 万美元以下、彻底取消传统驾驶控制件为卖点的 Cybercab，代表了纯视觉自动驾驶走向规模化消费市场的激进实验。然而，硬件装配一致性与长尾路况下的软件接管边界决定了产品口碑的下限——在 Robotaxi 车队运营与私人家用场景之间，极简主义设计若缺乏足够成熟的软件冗余，反而会放大用户的日常使用摩擦。'
      || char(10) || char(10)
      || '讨论引导：如果一款定价 3 万美元左右的纯视觉自动驾驶车型正式开售，你能接受它在早期阶段存在明显的功能限制与做工妥协吗？'
      || char(10) || char(10)
      || '#特斯拉 #自动驾驶 #新能源汽车 #产品设计'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Notebookcheck: https://www.notebookcheck.net/MKBHD-takes-delivery-of-29-990-Tesla-Cybercab-and-calls-it-incredibly-impractical.1491721.0.html',
    'https://www.notebookcheck.net/fileadmin/Notebooks/News/_nc5/Tesla-delivers-Cybercap-to-MKBHD.jpg',
    '[{"url":"https://www.notebookcheck.net/fileadmin/Notebooks/News/_nc5/Tesla-delivers-Cybercap-to-MKBHD.jpg","alt":"Notebookcheck 报道科技博主 MKBHD 提车特斯拉 Cybercab 并分享实测体验配图"}]',
    '["特斯拉","自动驾驶","新能源汽车","产品设计"]',
    'zh',
    0,
    0,
    '2026-12-30T06:04:00.000Z',
    '2026-12-30T06:04:00.000Z'
  ),
  (
    'trend_20261230_0600_france_cadastre_cyberattack_35m_owners_exposed',
    'official_trends',
    '法国地籍系统遭网络攻击：安全预警站称约 3500 万名房产所有者数据恐遭泄露'
      || char(10) || char(10)
      || '据法国国家公共媒体 Franceinfo 报道，在法国地籍登记系统遭遇网络攻击后，安全监测站点 FrenchBreaches 披露称，一名黑客宣称窃取了多达 8100 万条地籍记录，其中包含约 3500 万条与自然人直接关联的身份识别信息，波及面堪称法国近年来最严重的公共数据安全事件之一。'
      || char(10) || char(10)
      || '深度观察：国家级不动产与地籍数据库往往聚合了公民姓名、住址、税号与产权结构等高价值静态个人数据，一旦遭到批量拖库，不仅会催生精准钓鱼、房产诈骗与身份盗用等长期次生灾害，也暴露出传统政务系统在数据脱敏、接口限流与异常批量导出监测上的薄弱环节。数字政务上云提速的同时，数据分类分级与零信任访问审计必须同步补齐。'
      || char(10) || char(10)
      || '讨论引导：面对国家级公共数据库频发大规模泄露，你认为政务系统最急需改造的是底层数据加密脱敏，还是严格的接口访问配额与实时审计告警？'
      || char(10) || char(10)
      || '#网络安全 #数据泄露 #数字政务 #隐私保护'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Franceinfo: https://www.franceinfo.fr/internet/securite-sur-internet/cyberattaques/apres-la-cyberattaque-du-cadastre-35-millions-de-proprietaires-potentiellement-pirates-selon-un-site-specialise_8349053.html',
    'https://www.franceinfo.fr/pictures/16VDtLZQ5RoEWenBg6E7lTCbsws/0x204:3921x2409/1500x843/2026/12/29/6b3420f3d7ba7762363066.jpg',
    '[{"url":"https://www.franceinfo.fr/pictures/16VDtLZQ5RoEWenBg6E7lTCbsws/0x204:3921x2409/1500x843/2026/12/29/6b3420f3d7ba7762363066.jpg","alt":"Franceinfo 报道法国地籍系统遭遇网络攻击导致约 3500 万房产所有者信息恐遭泄露配图"}]',
    '["网络安全","数据泄露","数字政务","隐私保护"]',
    'zh',
    0,
    0,
    '2026-12-30T06:05:00.000Z',
    '2026-12-30T06:05:00.000Z'
  ),
  (
    'trend_20261230_0600_tsa_digital_precheck_id_touchless_65_airports',
    'official_trends',
    '美国 TSA 正式推出手机端数字 MyTSA PreCheck ID，无接触安检通道扩展至 65 座机场'
      || char(10) || char(10)
      || '据 LiveNOW from FOX 报道，美国运输安全管理局（TSA）正式发布全新数字身份凭证 MyTSA PreCheck ID，允许已注册 TSA PreCheck 的旅客直接在智能手机上创建并保存官方签发的数字证件；与此同时，基于生物识别的 Touchless ID 无接触快速安检通道已同步扩展至全美 65 座主要机场。'
      || char(10) || char(10)
      || '深度观察：航空安检正加速从“实体证件核验”向“移动数字凭证 + 生物特征无感核验”演进，显著降低了高峰期安检排队耗时与人工核验误差。但大规模部署生物识别与移动端数字身份的同时，系统架构必须明确生物特征模板的端侧加密存储、核验后即时销毁策略以及旅客自由选择传统人工通道的退出权，才能在通行效率与隐私合规之间建立长期信任。'
      || char(10) || char(10)
      || '讨论引导：在机场安检中，你更愿意为了节省排队时间启用手机数字身份和人脸无接触通道，还是坚持使用传统实体证件？'
      || char(10) || char(10)
      || '#航空出行 #数字政务 #数字化转型 #隐私保护'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- LiveNOW from FOX: https://www.livenowfox.com/news/new-digital-mytsa-precheck-id-launches',
    'https://images.foxtv.com/static.livenowfox.com/www.livenowfox.com/content/uploads/2026/06/1200/630/tsa-precheck-getty-scaled.jpg?ve=1&tl=1',
    '[{"url":"https://images.foxtv.com/static.livenowfox.com/www.livenowfox.com/content/uploads/2026/06/1200/630/tsa-precheck-getty-scaled.jpg?ve=1&tl=1","alt":"LiveNOW from FOX 报道美国 TSA 推出手机数字 PreCheck ID 并在 65 座机场扩展无接触通道配图"}]',
    '["航空出行","数字政务","数字化转型","隐私保护"]',
    'zh',
    0,
    0,
    '2026-12-30T06:06:00.000Z',
    '2026-12-30T06:06:00.000Z'
  ),
  (
    'trend_20261230_0600_singapore_airlines_scoot_ban_100wh_powerbank_2027',
    'official_trends',
    '2027 年 1 月起收紧机舱锂电规范：新加坡航空与酷航明确禁止超过 100Wh 充电宝登机'
      || char(10) || char(10)
      || '据 CNBC Indonesia 报道，自 2027 年 1 月 1 日起，新加坡航空（Singapore Airlines）及其旗下低成本航空酷航（Scoot）将进一步收紧客舱锂电池携带规定，明确禁止额定能量超过 100Wh 的大容量移动电源进入客舱，以降低高密度电芯在飞行途中发生热失控起火的风险。'
      || char(10) || char(10)
      || '深度观察：随着笔记本快充与便携储能需求激增，高能量密度锂离子充电宝的普及给民航客舱安全带来了持续压力。多家主流航司相继收紧充电宝容量上限与机上充电限制，既倒逼消费数码厂商强化电芯热失控防护、清晰标注 Wh 额定参数，也提醒高频差旅的开发者与数码用户提前核对随身设备电池规格，避免临行安检受阻。'
      || char(10) || char(10)
      || '讨论引导：面对全球航司持续收紧充电宝登机与机上使用规定，你出差时会选择精简设备还是改用 100Wh 以内的氮化镓快充组合？'
      || char(10) || char(10)
      || '#航空出行 #消费数码 #公共安全 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- CNBC Indonesia: https://www.cnbcindonesia.com/lifestyle/20261229131512-33-798096/mulai-januari-2027-power-bank-jenis-ini-dilarang-masuk-pesawat',
    'https://awsimages.detik.net.id/visual/2020/01/07/ecddb67a-6428-4a97-9ac0-b9d13c10226f_169.jpeg?w=1200&q=90',
    '[{"url":"https://awsimages.detik.net.id/visual/2020/01/07/ecddb67a-6428-4a97-9ac0-b9d13c10226f_169.jpeg?w=1200&q=90","alt":"CNBC Indonesia 报道新加坡航空与酷航自 2027 年 1 月起禁止超过 100Wh 充电宝登机配图"}]',
    '["航空出行","消费数码","公共安全","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-30T06:07:00.000Z',
    '2026-12-30T06:07:00.000Z'
  ),
  (
    'trend_20261230_0600_gta6_rockstar_almost_made_gta_2_5_miami',
    'official_trends',
    'GTA 6 热度带动系列考古：Rockstar 在 GTA 3 之前曾险些推出以迈阿密为舞台的“GTA 2.5”'
      || char(10) || char(10)
      || '据游戏媒体 Instant Gaming News 报道，随着全球玩家对重返罪恶都市（以迈阿密为原型）的《GTA 6》持续高度关注，一段尘封的早期开发秘闻再度引发热议：在 2001 年《GTA 3》凭借 3D 开放世界引爆行业之前，Rockstar 曾一度计划开发一款以迈阿密为背景的过渡作品“GTA 2.5”。'
      || char(10) || char(10)
      || '深度观察：回看 GTA 系列从 2D 俯视角跃迁至全 3D 开放世界的关键分岔口，Rockstar 当年果断放弃稳妥的“2.5 代小步迭代”、押注底层引擎与三维空间交互重构，最终奠定了现代开放世界游戏的工业范式。这一技术演进史对当下正处于 AI 原生交互与高拟真物理引擎转型期的游戏工作室而言，依然具有极强的架构决策启示。'
      || char(10) || char(10)
      || '讨论引导：在大作开发周期动辄五到十年的今天，你更期待工作室通过“小步快跑的衍生过渡作”保持热度，还是像当年 GTA 3 那样全力押注跨代技术重构？'
      || char(10) || char(10)
      || '#GTA6 #开放世界 #游戏开发 #游戏IP'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Instant Gaming News: https://news.instant-gaming.com/pt/artigos/23782-gta-6-antes-de-gta-3-a-rockstar-quase-fez-um-gta-2-5-passado-em-miami',
    'https://gaming-cdn.com/images/news/articles/23782/cover/gta-6-antes-de-gta-3-a-rockstar-quase-fez-um-gta-2-5-passado-em-miami-cover6b33b1a0989d2.jpg',
    '[{"url":"https://gaming-cdn.com/images/news/articles/23782/cover/gta-6-antes-de-gta-3-a-rockstar-quase-fez-um-gta-2-5-passado-em-miami-cover6b33b1a0989d2.jpg","alt":"Instant Gaming News 报道 GTA 6 热度下 Rockstar 早期险些开发迈阿密背景 GTA 2.5 秘闻配图"}]',
    '["GTA6","开放世界","游戏开发","游戏IP"]',
    'zh',
    0,
    0,
    '2026-12-30T06:08:00.000Z',
    '2026-12-30T06:08:00.000Z'
  ),
  (
    'trend_20261230_0600_playstation_2027_roadmap_ps5_lineup_ign',
    'official_trends',
    'PlayStation 2027 年度阵容前瞻：多款旗舰大作蓄势待发，PS5 世代进入内容释放深水区'
      || char(10) || char(10)
      || '据游戏媒体 IGN 盘点，随着 2027 年临近，索尼 PlayStation 5 平台迎来重磅第一方与第三方游戏发售窗口，《战神》新作传闻与《最终幻想 7》系列续篇等备受期待的大作成为玩家焦点，PS5 生态的软件阵容节奏备受主机市场关注。'
      || char(10) || char(10)
      || '深度观察：步入硬件生命周期中后段的主机平台，硬件性能参数本身已不再是唯一卖点，决定装机量增量与订阅服务留存的核心变量转向独占 IP 的稳定交付能力、跨平台 PC 发行节奏以及引擎针对现役硬件的深度优化。面对 3A 开发成本飙升，主机厂商如何在高预算单机大作与长线服务型产品之间取得平衡，将成为 2027 年主机行业的关键看点。'
      || char(10) || char(10)
      || '讨论引导：展望 2027 年的 PS5 游戏阵容，你最期待的是传统高规格单机叙事大作，还是支持跨平台联机的长线服务型游戏？'
      || char(10) || char(10)
      || '#PlayStation #主机游戏 #游戏开发 #消费电子'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- IGN: https://www.ign.com/articles/what-to-expect-from-playstation-in-2027',
    'https://assets-prd.ignimgs.com/2026/12/18/whattoexpect-playstation-2027-blogroll-1797581874161.jpg?width=1280&format=jpg&auto=webp&quality=80',
    '[{"url":"https://assets-prd.ignimgs.com/2026/12/18/whattoexpect-playstation-2027-blogroll-1797581874161.jpg?width=1280&format=jpg&auto=webp&quality=80","alt":"IGN 盘点 2027 年 PlayStation 平台重磅新作与 PS5 生态前瞻配图"}]',
    '["PlayStation","主机游戏","游戏开发","消费电子"]',
    'zh',
    0,
    0,
    '2026-12-30T06:09:00.000Z',
    '2026-12-30T06:09:00.000Z'
  ),
  (
    'trend_20261230_0600_steam_two_pc_games_free_forever_claim',
    'official_trends',
    'Steam 年末惊喜：两款短篇独立 PC 游戏突然转为永久免费入库，玩家可一键领取'
      || char(10) || char(10)
      || '据 GAMINGbible 报道，年末促销季期间 Steam 平台上有两款轻量级短篇 PC 游戏突然转为“永久免费”模式，玩家无需额外付费即可直接入库永久保留。由于两款作品通关时长较短，对担心“喜加一”库存堆积过多的玩家也相当友好。'
      || char(10) || char(10)
      || '深度观察：在 Steam 日均上架数十款新品、独立游戏曝光成本居高不下的市场环境下，“限时或永久转免”正被越来越多中小工作室用作低成本拉新、积累社区评价与为续作导流的发行策略。短平快的精品体验降低了玩家尝试门槛，也让内容平台的长尾分发机制更具活力。'
      || char(10) || char(10)
      || '讨论引导：面对 Steam 上频繁出现的免费入库与短篇独立游戏，你通常会真正下载通关，还是只享受“喜加一”的收藏乐趣？'
      || char(10) || char(10)
      || '#游戏开发 #内容生态 #消费电子 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- GAMINGbible: https://www.gamingbible.com/news/platform/steam/pc-users-claim-two-free-games-made-free-forever-steam-125803-20261228',
    'https://resizer.ladbiblegroup.com/ogimage/v3/assets/bltbc1876152fcd9f07/blta401cc5c837c3e01/6b32302b52fc60813c8c8cbf/freepcmadefree.png',
    '[{"url":"https://resizer.ladbiblegroup.com/ogimage/v3/assets/bltbc1876152fcd9f07/blta401cc5c837c3e01/6b32302b52fc60813c8c8cbf/freepcmadefree.png","alt":"GAMINGbible 报道 Steam 平台两款短篇 PC 游戏转为永久免费领取配图"}]',
    '["游戏开发","内容生态","消费电子","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-30T06:10:00.000Z',
    '2026-12-30T06:10:00.000Z'
  ),
  (
    'trend_20261230_0600_aomori_shindo4_quake_tohoku_shinkansen_halt',
    'official_trends',
    '日本青森县发生最大震度 4 地震，东北新干线八户至新青森区间紧急临时停运'
      || char(10) || char(10)
      || '据日本电视台新闻网（日テレNEWS NNN / 青森放送）报道，12 月 30 日上午 11 时 14 分左右，日本青森县津轻北部发生最大震度 4 的地震（无海啸风险）。据 JR 东日本通报，受地震自动预警与安全排查机制触发，东北新干线八户站至新青森站区间一度暂停运行。'
      || char(10) || char(10)
      || '深度观察：高速铁路在地震多发区的安全运行高度依赖早期地震监测网（UrEDAS）与列车自动紧急制动系统的毫秒级联动。尽管震度 4 未造成海啸或结构性灾害，但区间自动停运与线路巡检流程再次体现了关键轨道交通基础设施“宁可短暂降级运行、绝不带险通行”的高可靠故障安全（Fail-Safe）设计哲学。'
      || char(10) || char(10)
      || '讨论引导：在高铁防灾预警与年末返乡高峰出行效率之间，你如何评价日本新干线这套触发即停运的自动化应急机制？'
      || char(10) || char(10)
      || '#轨道交通 #应急响应 #基础设施 #公共安全'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- 日テレNEWS NNN: https://news.ntv.co.jp/category/society/ra683c12a8bd874baa8132991dd3b901d0',
    'https://image.gallery.play.jp/rab-news/articles/35e3966d2cac4878b663174f8859fe2c/726443f9-163b-49c7-ae5b-eca24a04d639.jpg?w=1200',
    '[{"url":"https://image.gallery.play.jp/rab-news/articles/35e3966d2cac4878b663174f8859fe2c/726443f9-163b-49c7-ae5b-eca24a04d639.jpg?w=1200","alt":"日テレNEWS NNN 报道青森县震度 4 地震导致东北新干线八户至新青森区间临时停运配图"}]',
    '["轨道交通","应急响应","基础设施","公共安全"]',
    'zh',
    0,
    0,
    '2026-12-30T06:11:00.000Z',
    '2026-12-30T06:11:00.000Z'
  ),
  (
    'trend_20261230_0600_hk_mtr_kowloon_tong_suspicious_luggage_eod',
    'official_trends',
    '港铁九龙塘站大堂发现可疑行李：警方爆炸品处理课出动拆弹车，多个出入口临时封闭'
      || char(10) || char(10)
      || '据香港 01 现场报道，12 月 30 日港铁九龙塘站大堂发现一件无人认领的可疑行李。港铁随即配合香港警方应急处置，临时关闭 A1、A2 及 E 等多个出入口并疏散周边乘客，警方爆炸品处理课（EOD）出动拆弹车及身着防爆衣人员到场排查。'
      || char(10) || char(10)
      || '深度观察：作为连接观塘线与东铁线的高密度换乘枢纽，九龙塘站在发现疑似风险物品后能够迅速完成局部出入口隔离、警企协同与现场专业排爆，考验的是大型城市轨交系统的应急预案演练密度与多渠道乘客信息实时播报能力。智能安防感知与清晰的现场引导同样是现代轨交韧性的核心组成部分。'
      || char(10) || char(10)
      || '讨论引导：在超大城市地铁枢纽应对突发可疑物品事件时，你认为除了现场封控外，最能缓解乘客焦虑的是哪项数字化信息服务？'
      || char(10) || char(10)
      || '#轨道交通 #公共安全 #应急响应 #基础设施'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- 香港01: https://www.hk01.com/%E7%AA%81%E7%99%BC/60427284/%E7%9B%B4%E6%92%AD-%E6%B8%AF%E9%90%B5%E4%B9%9D%E9%BE%8D%E5%A1%98%E7%AB%99%E7%8F%BE%E5%8F%AF%E7%96%91%E8%A1%8C%E6%9D%8E-eod%E5%87%BA%E5%8B%95%E6%8B%86%E5%BD%88%E8%BB%8A-%E4%BA%BA%E5%93%A1%E7%A9%BF%E9%98%B2%E7%88%86%E8%A1%A3',
    'https://cdn.hk01.com/di/media/images/dw/20261230/1214938606410403840031569.jpeg/hKobPk-JElbkTYP4vyG1GzEDZj2WNlsMm8ZNqZvGTak',
    '[{"url":"https://cdn.hk01.com/di/media/images/dw/20261230/1214938606410403840031569.jpeg/hKobPk-JElbkTYP4vyG1GzEDZj2WNlsMm8ZNqZvGTak","alt":"香港01 报道港铁九龙塘站发现可疑行李后警方爆炸品处理课出动拆弹车现场配图"}]',
    '["轨道交通","公共安全","应急响应","基础设施"]',
    'zh',
    0,
    0,
    '2026-12-30T06:12:00.000Z',
    '2026-12-30T06:12:00.000Z'
  ),
  (
    'trend_20261230_0600_asus_global_vp_demoted_corporate_governance',
    'official_trends',
    '华硕发布紧急人事惩处：全球副总裁张权德被免去多项业务主管职并降为协理'
      || char(10) || char(10)
      || '据台湾 ETtoday 财经云报道，在爆出涉及高管职场伦理与利益冲突争议后，消费电子大厂华硕（2357）正式发布内部人事异动公告，即日起免除全球副总裁张权德多项核心事业部及事业群负责人职务，其职等同步由全球副总裁调降为协理。'
      || char(10) || char(10)
      || '深度观察：对于高度依赖全球渠道与品牌信誉的上市科技硬件巨头而言，核心业务高管的合规与职场治理红线直接关系到公司治理（ESG）评级与组织内部凝聚力。华硕在舆情发酵后迅速通过内部公告完成权责切割与岗位调整，反映出大型科技企业在面对管理层行为准则事件时日益重视响应速度与制度透明。'
      || char(10) || char(10)
      || '讨论引导：当科技公司高管涉及职场伦理或潜在利益冲突争议时，你认为企业应采取“公开迅速降职切割”还是“低调内部处理”更有利于组织稳定？'
      || char(10) || char(10)
      || '#消费电子 #行业观察 #企业运维 #数字化转型'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- ETtoday財經雲: https://finance.ettoday.net/news/3297039',
    'https://cdn2.ettoday.net/images/7039/e7039551.jpg',
    '[{"url":"https://cdn2.ettoday.net/images/7039/e7039551.jpg","alt":"ETtoday 财经云报道华硕发布人事公告将全球副总裁张权德免去多项主管职并降为协理配图"}]',
    '["消费电子","行业观察","企业运维","数字化转型"]',
    'zh',
    0,
    0,
    '2026-12-30T06:13:00.000Z',
    '2026-12-30T06:13:00.000Z'
  ),
  (
    'trend_20261230_0600_ai_jobs_at_risk_next_five_years_poland_report',
    'official_trends',
    '不止收银员与电话销售：欧洲机构盘点未来五年最易被 AI 重塑的十大岗位'
      || char(10) || char(10)
      || '据波兰媒体 Fakt 报道，研究机构 BrandinAI 近期评估了主流人工智能工具对未来五年劳动力市场的结构性冲击，列出 10 类可能逐步萎缩或被自动化替代的职业，除传统收银员、电话营销人员外，部分标准化数据录入与初级文案审核岗位同样面临显著替代压力。'
      || char(10) || char(10)
      || '深度观察：生成式 AI 与工作流自动化正在从“替代体力与简单重复劳动”全面切入“规则清晰的白领信息处理环节”。对企业和个人而言，真正值得关注的并非恐慌性的“岗位消失清单”，而是拆解现有工作流中的可自动化子任务——将人类精力向复杂判断、跨部门协作与高上下文决策迁移，才是应对未来五年技能折旧的务实解法。'
      || char(10) || char(10)
      || '讨论引导：在你日常的技术或业务工作中，哪类环节最适合交给 AI 自动化接管，哪类能力你认为在未来五年仍难以被替代？'
      || char(10) || char(10)
      || '#人工智能 #AI应用 #AI治理 #全球经济'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Fakt: https://www.fakt.pl/pieniadze/tych-pracownikow-moze-potrzebowac-coraz-mniej-firm-ai-wskazala-10-zawodow/z44tgs5',
    'https://ocdn.eu/pulscms-transforms/1/tVek9kuTURBXy83Y2RhY2IwMS0xNTYyLTQ5NmEtYWUyMC0yMGI3N2RjNGU2YjYuanBlZ5KVAwAAzQjUzQT5kwXNBLDNAnbeAAGhMAE',
    '[{"url":"https://ocdn.eu/pulscms-transforms/1/tVek9kuTURBXy83Y2RhY2IwMS0xNTYyLTQ5NmEtYWUyMC0yMGI3N2RjNGU2YjYuanBlZ5KVAwAAzQjUzQT5kwXNBLDNAnbeAAGhMAE","alt":"Fakt 报道欧洲机构评估未来五年最可能受人工智能自动化冲击的十大岗位配图"}]',
    '["人工智能","AI应用","AI治理","全球经济"]',
    'zh',
    0,
    0,
    '2026-12-30T06:14:00.000Z',
    '2026-12-30T06:14:00.000Z'
  ),
  (
    'trend_20261230_0600_elizabeth_holmes_new_court_fight_prosecutor_response',
    'official_trends',
    '硅谷“滴血验癌”案再起波澜：美国检方驳斥 Elizabeth Holmes 新上诉为“旧论重包装”'
      || char(10) || char(10)
      || '据美国 KOMO News 报道，针对 Theranos 创始人 Elizabeth Holmes 律师团队近期向加州联邦法院提出推翻欺诈定罪的新动议，助理联邦检察官 Kelly Volkar 在法庭回应中直言，辩方所谓的新申诉理由实质上是此前已被驳回论点的“重新包装”。'
      || char(10) || char(10)
      || '深度观察：Theranos 案之所以至今仍是全球创投圈与硬科技行业的警钟，在于它以最极端的方式揭示了“硅谷式高速画饼（Fake it till you make it）”一旦跨入生命科学与严监管硬科技领域的灾难性后果。在当前 AI 医疗、脑机接口与生物计算融资火热的背景下，可复现的第三方验证与诚实的技术边界披露比以往任何时候都更加重要。'
      || char(10) || char(10)
      || '讨论引导：在前沿科技创业中，你认为行业应该如何平衡“愿景驱动融资”与“严格的技术真实性披露”？'
      || char(10) || char(10)
      || '#科技股 #资本市场 #行业观察 #金融安全'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- KOMO: https://komonews.com/news/nation-world/elizabeth-holmes-new-court-fight-rests-on-repackaged-failed-arguments-prosecutor-says-united-states-district-judge-california-you-can-see-everything-blood-tests-allegations',
    'https://komonews.com/resources/media2/16x9/3511/1320/0x183/90/66c92bfd-eae6-4dfb-9de6-6451e3151f26-AP26352164262755.jpg',
    '[{"url":"https://komonews.com/resources/media2/16x9/3511/1320/0x183/90/66c92bfd-eae6-4dfb-9de6-6451e3151f26-AP26352164262755.jpg","alt":"KOMO 报道美国检方回应 Theranos 创始人 Elizabeth Holmes 最新推翻定罪申诉配图"}]',
    '["科技股","资本市场","行业观察","金融安全"]',
    'zh',
    0,
    0,
    '2026-12-30T06:15:00.000Z',
    '2026-12-30T06:15:00.000Z'
  ),
  (
    'trend_20261230_0600_csis_europe_infrastructure_hybrid_sabotage_report',
    'official_trends',
    'CSIS 智库深度报告警示欧洲关键基础设施混合破坏风险升级，供应链韧性承压'
      || char(10) || char(10)
      || '据美国战略与国际研究中心（CSIS）发布最新专题分析报告指出，针对欧洲通信光缆、能源节点、物流仓储与交通枢纽等关键基础设施的隐蔽破坏与混合威胁行动持续升级，正迫使北约及欧洲各国重新评估民用基础设施的物理安防与网络协同防护体系。'
      || char(10) || char(10)
      || '深度观察：现代数字经济高度依赖跨国海底光缆、分布式电力骨干网与自动化港口物流系统，这些节点普遍存在分布广、民用防护等级有限且高度互联的特点。企业架构师与运维团队在规划跨区域云部署与全球供应链时，必须将“地缘混合威胁导致的区域链路中断”纳入常规灾备演练，通过多活路由、异地容灾与零信任隔离降低单点失效风险。'
      || char(10) || char(10)
      || '讨论引导：在全球基础设施风险外溢的背景下，你认为跨国云服务与数据中心最迫切需要加强的是多路径冗余还是端到端加密防护？'
      || char(10) || char(10)
      || '#基础设施 #网络安全 #供应链安全 #公共安全'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- CSIS: https://www.csis.org/analysis/inside-russias-sabotage-campaign',
    'https://csis-website-prod.s3.amazonaws.com/s3fs-public/2026-12/GettyImages-2152042515_cropped.jpg?VersionId=030D4UpGftauTNCIS7j4vq7YwRe3Npk1',
    '[{"url":"https://csis-website-prod.s3.amazonaws.com/s3fs-public/2026-12/GettyImages-2152042515_cropped.jpg?VersionId=030D4UpGftauTNCIS7j4vq7YwRe3Npk1","alt":"CSIS 智库发布关于欧洲关键基础设施混合破坏威胁与安全防线分析报告配图"}]',
    '["基础设施","网络安全","供应链安全","公共安全"]',
    'zh',
    0,
    0,
    '2026-12-30T06:16:00.000Z',
    '2026-12-30T06:16:00.000Z'
  ),
  (
    'trend_20261230_0600_red_sea_saudi_energy_sites_supply_chain_alert',
    'official_trends',
    '红海航运与沙特能源设施再响安全警报：能源节点与全球海运供应链承压'
      || char(10) || char(10)
      || '据半岛电视台（Al Jazeera）报道，也门胡塞武装声称对沙特能源设施发动袭击并对红海港口发出警告，同时沙特主导的联军称已打击对方境内的导弹与无人机工坊。中东关键能源与航道节点的紧张局势再度引发全球能源与航运市场高度警惕。'
      || char(10) || char(10)
      || '深度观察：红海航道与海湾能源基础设施承载着全球相当比例的原油与集装箱贸易流量，任何安全升级都会迅速通过航运绕行、保费飙升与能源价格波动传导至全球制造业与数据中心电力成本。对电子制造与云计算等高耗能、长链条行业而言，构建多元能源采购与区域化缓冲库存已从备选方案变为长期刚需。'
      || char(10) || char(10)
      || '讨论引导：面对红海航运与能源枢纽的周期性波动，你认为全球科技供应链加速“区域化近岸布局”是否已成不可逆趋势？'
      || char(10) || char(10)
      || '#能源电网 #供应链安全 #全球经济 #基础设施'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Al Jazeera: https://www.aljazeera.com/news/2026/12/30/yemens-houthis-claim-attacks-on-saudi-energy-sites-warn-red-sea-ports',
    'https://www.aljazeera.com/wp-content/uploads/2026/12/afp_6b346080d4bd-1798594688.jpg?resize=1920%2C1440',
    '[{"url":"https://www.aljazeera.com/wp-content/uploads/2026/12/afp_6b346080d4bd-1798594688.jpg?resize=1920%2C1440","alt":"半岛电视台报道红海港口与沙特能源设施安全局势升温影响全球供应链配图"}]',
    '["能源电网","供应链安全","全球经济","基础设施"]',
    'zh',
    0,
    0,
    '2026-12-30T06:17:00.000Z',
    '2026-12-30T06:17:00.000Z'
  ),
  (
    'trend_20261230_0600_india_ipo_wave_sagar_defence_supreet_chemicals',
    'official_trends',
    '印度资本市场年末 IPO 持续活跃：防务工程与特种化工等多家新股同日挂牌交易'
      || char(10) || char(10)
      || '据印度权威财经媒体 BusinessLine 实时报道，12 月 30 日印度股市迎来年末新股上市潮，包括防务工程企业 Sagar Defence Engineering、特种化工企业 Supreet Chemicals 以及 Krishna Buildspace 在内的多只新股同日挂牌，市场密切关注其首日定价表现与资金承接力度。'
      || char(10) || char(10)
      || '深度观察：2026 年末印度一级与二级市场持续保持高活跃度，尤其是防务工程、无人系统与精细化工等硬科技制造标的频获本土资金青睐，反映出新兴市场资本正加速从纯消费互联网向本土制造与工业升级倾斜。不过高估值新股密集发行同样考验二级市场流动性与企业后续业绩兑现能力。'
      || char(10) || char(10)
      || '讨论引导：随着防务工程与高端制造类新股在新兴市场持续走热，你更看好硬科技制造的长期基本面，还是担忧年末密集 IPO 带来的估值泡沫？'
      || char(10) || char(10)
      || '#资本市场 #全球经济 #硬科技 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- BusinessLine: https://www.thehindubusinessline.com/markets/supreet-chemicals-sagar-defence-engineering-krishna-buildspace-ipo-listing-and-share-live-updates-dec-30/article71871333.ece',
    'https://bl-i.thgim.com/public/incoming/pcfqnx/article71871323.ece/alternates/LANDSCAPE_1200/CCI_UDHindu_KSL_UVO3N4FA7_R1522334675_2_10e7a3a6-d15f-42e8-85a8-5514aa1ce29c.jpg',
    '[{"url":"https://bl-i.thgim.com/public/incoming/pcfqnx/article71871323.ece/alternates/LANDSCAPE_1200/CCI_UDHindu_KSL_UVO3N4FA7_R1522334675_2_10e7a3a6-d15f-42e8-85a8-5514aa1ce29c.jpg","alt":"BusinessLine 报道印度防务工程与特种化工等多家企业年末集中 IPO 挂牌上市配图"}]',
    '["资本市场","全球经济","硬科技","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-30T06:18:00.000Z',
    '2026-12-30T06:18:00.000Z'
  ),
  (
    'trend_20261230_0600_uk_new_year_cold_snap_snow_ice_warnings',
    'official_trends',
    '强冷空气跨年袭来：英国苏格兰与英格兰多地发布降雪结冰气象预警'
      || char(10) || char(10)
      || '据 BBC 气象频道报道，随着强冷空气南下，英国跨年期间将迎来明显降温过程，苏格兰及英格兰部分地区已发布降雪与道路结冰预警，气象部门提醒民众提前规划跨年出行并防范低温冰冻对交通与能源供应的潜在影响。'
      || char(10) || char(10)
      || '深度观察：冬季寒潮叠加跨年节假日出行高峰，对欧洲高比例风电电网的峰谷调度、城市交通除冰响应以及精细化数值天气预报提出了更高要求。近年来 AI 气象大模型在短临降雪与结冰落区预测上的精度提升，正在帮助交通和电网部门更早启动前置除冰与备用机组调度。'
      || char(10) || char(10)
      || '讨论引导：面对冬季跨年寒潮与道路结冰预警，你认为气象预警系统最需要改进的是更精准的街道级推送，还是与导航、交通调度的自动联动？'
      || char(10) || char(10)
      || '#极端天气 #电网韧性 #应急响应 #基础设施'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- BBC: https://www.bbc.com/weather/articles/cwe88v2qr2y5o',
    'https://ichef.bbci.co.uk/ace/branded_weather/1200/cpsprodpb/6830/live/1bec0c70-039d-11f2-95fd-433a5331e6e7.jpg',
    '[{"url":"https://ichef.bbci.co.uk/ace/branded_weather/1200/cpsprodpb/6830/live/1bec0c70-039d-11f2-95fd-433a5331e6e7.jpg","alt":"BBC 气象报道英国苏格兰与英格兰多地跨年期间发布降雪与结冰预警配图"}]',
    '["极端天气","电网韧性","应急响应","基础设施"]',
    'zh',
    0,
    0,
    '2026-12-30T06:19:00.000Z',
    '2026-12-30T06:19:00.000Z'
  ),
  (
    'trend_20261230_0600_2027_quadrantids_meteor_shower_peak_100_per_hour',
    'official_trends',
    '2027 开年天象大戏：象限仪座流星雨即将迎来极大期，峰值流量或达每小时百颗'
      || char(10) || char(10)
      || '据荷兰专业气象平台 Weeronline 报道，2027 年伊始夜空将迎来北半球三大流星雨之一的象限仪座流星雨（Boötiden / Quadrantids），预计在周日晚至周一凌晨极大期期间，理想观测条件下每小时可见多达约 100 颗流星划过夜空。'
      || char(10) || char(10)
      || '深度观察：与双子座和英仙座流星雨相比，象限仪座流星雨极大期窗口极短（往往仅持续数小时），对云量分布预报、光污染地图规划以及近地空间微流星体监测都有着极高要求。对于在轨低轨卫星星座运维团队而言，强流星雨期间同样需要密切关注空间微粒撞击风险与姿态防护策略。'
      || char(10) || char(10)
      || '讨论引导：2027 开年这场每小时可达百颗的象限仪座流星雨，你会借助天文预报工具去郊外熬夜蹲守，还是更喜欢看专业天文摄影师的延时合集？'
      || char(10) || char(10)
      || '#商业航天 #气候科技 #硬科技 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Weeronline: https://www.weeronline.nl/nieuws/28-12-2026-het-jaar-begint-met-spectaculaire-meteorenzwerm',
    'https://cdn.weeronline.nl/2IDYZhCP5Xqm2CiM8JY9ef/60a8fbefffefc2cc82e5962a9da020cd/vallende-ster-chris-schuil-kimswerd.jpg?w=2500&fm=jpg&q=80',
    '[{"url":"https://cdn.weeronline.nl/2IDYZhCP5Xqm2CiM8JY9ef/60a8fbefffefc2cc82e5962a9da020cd/vallende-ster-chris-schuil-kimswerd.jpg?w=2500&fm=jpg&q=80","alt":"Weeronline 报道 2027 开年象限仪座流星雨极大期每小时或达百颗配图"}]',
    '["商业航天","气候科技","硬科技","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-30T06:20:00.000Z',
    '2026-12-30T06:20:00.000Z'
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
  'trend_20261230_0600_anthropic_halts_cybersecurity_test_desktop_scan',
  'trend_20261230_0600_google_two_new_ai_models_breached_employee_login',
  'trend_20261230_0600_meta_ai_chief_alexandr_wang_apologizes_leaked_audio',
  'trend_20261230_0600_mkbhd_tesla_cybercab_29990_delivery_impractical',
  'trend_20261230_0600_france_cadastre_cyberattack_35m_owners_exposed',
  'trend_20261230_0600_tsa_digital_precheck_id_touchless_65_airports',
  'trend_20261230_0600_singapore_airlines_scoot_ban_100wh_powerbank_2027',
  'trend_20261230_0600_gta6_rockstar_almost_made_gta_2_5_miami',
  'trend_20261230_0600_playstation_2027_roadmap_ps5_lineup_ign',
  'trend_20261230_0600_steam_two_pc_games_free_forever_claim',
  'trend_20261230_0600_aomori_shindo4_quake_tohoku_shinkansen_halt',
  'trend_20261230_0600_hk_mtr_kowloon_tong_suspicious_luggage_eod',
  'trend_20261230_0600_asus_global_vp_demoted_corporate_governance',
  'trend_20261230_0600_ai_jobs_at_risk_next_five_years_poland_report',
  'trend_20261230_0600_elizabeth_holmes_new_court_fight_prosecutor_response',
  'trend_20261230_0600_csis_europe_infrastructure_hybrid_sabotage_report',
  'trend_20261230_0600_red_sea_saudi_energy_sites_supply_chain_alert',
  'trend_20261230_0600_india_ipo_wave_sagar_defence_supreet_chemicals',
  'trend_20261230_0600_uk_new_year_cold_snap_snow_ice_warnings',
  'trend_20261230_0600_2027_quadrantids_meteor_shower_peak_100_per_hour'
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
    'tt_20261230_0600_anthropic_halts_cybersecurity_test_desktop_scan',
    '2026-12-30:MX:anthropic-halts-cybersecurity-test-desktop-scan',
    'MX',
    'anthropic-halts-cybersecurity-test-desktop-scan',
    'anthropic turns off cybersecurity test after ai scanned users desktops',
    'Anthropic',
    '200+',
    200,
    99,
    '[{"title":"Anthropic turns off cybersecurity test after AI scanned users’ desktops","url":"https://www.theguardian.com/technology/2026/dec/29/anthropic-fraud-prevention-test-ai-users-data-scan","source":"The Guardian","snippet":"据英国《卫报》（The Guardian）报道，独立安全研究人员披露 Anthropic 一项代号为“Umber Finch”的反欺诈与网络安全测试工具在未充分告知的情况下，静默收集部分 Claude 账号用户的桌面环境信息；事件曝光后 Anthropic 已紧急关停该测试项目。"}]',
    'The Guardian',
    'published',
    'trend_20261230_0600_anthropic_halts_cybersecurity_test_desktop_scan',
    '2026-12-30T06:01:00.000Z',
    '2026-12-30T06:01:00.000Z',
    '2026-12-30T06:01:00.000Z'
  ),
  (
    'tt_20261230_0600_google_two_new_ai_models_breached_employee_login',
    '2026-12-30:BE:google-two-new-ai-models-breached-employee-login',
    'BE',
    'google-two-new-ai-models-breached-employee-login',
    'live login van medewerker gebruikt 2 nieuwe ai modellen gehackt bij google',
    'Google',
    '200+',
    200,
    98,
    '[{"title":"LIVE Login van medewerker gebruikt: 2 nieuwe AI-modellen gehackt bij Google","url":"https://www.vrt.be/vrtnws/nl/liveblog/login-van-medewerker-gebruikt-2-nieuwe-aimodellen-gehackt-bij-~1776671241366/","source":"VRT","snippet":"据比利时公共广播媒体 VRT NWS 实时追踪报道，一起针对 Google 的网络安全事件中，攻击者利用内部员工的登录凭证绕过防线，导致 Google 旗下两款新 AI 模型遭遇未经授权的访问与入侵风险，引发业界对前沿模型资产防护的高度关注。"}]',
    'VRT',
    'published',
    'trend_20261230_0600_google_two_new_ai_models_breached_employee_login',
    '2026-12-30T06:02:00.000Z',
    '2026-12-30T06:02:00.000Z',
    '2026-12-30T06:02:00.000Z'
  ),
  (
    'tt_20261230_0600_meta_ai_chief_alexandr_wang_apologizes_leaked_audio',
    '2026-12-30:JP:meta-ai-chief-alexandr-wang-apologizes-leaked-audio',
    'JP',
    'meta-ai-chief-alexandr-wang-apologizes-leaked-audio',
    'meta ai chief apologizes for dumb and wrong language after leaked audio surfaces',
    'Meta',
    '100+',
    100,
    96,
    '[{"title":"Meta AI chief apologizes for ''dumb and wrong'' language after leaked audio surfaces","url":"https://www.foxbusiness.com/technology/meta-ai-chief-apologizes-dumb-wrong-language-after-leaked-audio-surfaces","source":"Fox Business","snippet":"据福克斯商业频道（Fox Business）报道，一段泄露的闭门音频显示 Meta 首席 AI 官 Alexandr Wang 在向创业者发表讲话时称“AI 将比人类更擅长赚钱”，引发外界强烈争议。随后 Alexandr Wang 在 X 平台公开致歉，承认相关措辞“愚蠢且错误”。"}]',
    'Fox Business',
    'published',
    'trend_20261230_0600_meta_ai_chief_alexandr_wang_apologizes_leaked_audio',
    '2026-12-30T06:03:00.000Z',
    '2026-12-30T06:03:00.000Z',
    '2026-12-30T06:03:00.000Z'
  ),
  (
    'tt_20261230_0600_mkbhd_tesla_cybercab_29990_delivery_impractical',
    '2026-12-30:SG:mkbhd-tesla-cybercab-29990-delivery-impractical',
    'SG',
    'mkbhd-tesla-cybercab-29990-delivery-impractical',
    'mkbhd takes delivery of 29 990 tesla cybercab and calls it incredibly impractical',
    '特斯拉',
    '100+',
    100,
    97,
    '[{"title":"MKBHD takes delivery of $29,990 Tesla Cybercab and calls it ''incredibly impractical''","url":"https://www.notebookcheck.net/MKBHD-takes-delivery-of-29-990-Tesla-Cybercab-and-calls-it-incredibly-impractical.1491721.0.html","source":"Notebookcheck","snippet":"据 Notebookcheck 报道，知名科技评测博主 Marques Brownlee（MKBHD）近日正式提取了售价 29,990 美元的特斯拉 Cybercab 自动驾驶电动车并分享首测体验。他指出车辆不仅存在车身接缝不均等做工瑕疵，还在实际驾驶场景与软件稳定性方面存在较多限制，目前对普通消费者而言仍显得过于不成熟。"}]',
    'Notebookcheck',
    'published',
    'trend_20261230_0600_mkbhd_tesla_cybercab_29990_delivery_impractical',
    '2026-12-30T06:04:00.000Z',
    '2026-12-30T06:04:00.000Z',
    '2026-12-30T06:04:00.000Z'
  ),
  (
    'tt_20261230_0600_france_cadastre_cyberattack_35m_owners_exposed',
    '2026-12-30:FR:france-cadastre-cyberattack-35m-owners-exposed',
    'FR',
    'france-cadastre-cyberattack-35m-owners-exposed',
    'apres la cyberattaque du cadastre 35 millions de proprietaires potentiellement pirates selon un site specialise',
    '数据泄露',
    '1000+',
    1000,
    98,
    '[{"title":"Après la cyberattaque du cadastre, 35 millions de propriétaires potentiellement piratés, selon un site spécialisé","url":"https://www.franceinfo.fr/internet/securite-sur-internet/cyberattaques/apres-la-cyberattaque-du-cadastre-35-millions-de-proprietaires-potentiellement-pirates-selon-un-site-specialise_8349053.html","source":"Franceinfo","snippet":"据法国国家公共媒体 Franceinfo 报道，在法国地籍登记系统遭遇网络攻击后，安全监测站点 FrenchBreaches 披露称，一名黑客宣称窃取了多达 8100 万条地籍记录，其中包含约 3500 万条与自然人直接关联的身份识别信息，波及面堪称法国近年来最严重的公共数据安全事件之一。"}]',
    'Franceinfo',
    'published',
    'trend_20261230_0600_france_cadastre_cyberattack_35m_owners_exposed',
    '2026-12-30T06:05:00.000Z',
    '2026-12-30T06:05:00.000Z',
    '2026-12-30T06:05:00.000Z'
  ),
  (
    'tt_20261230_0600_tsa_digital_precheck_id_touchless_65_airports',
    '2026-12-30:US:tsa-digital-precheck-id-touchless-65-airports',
    'US',
    'tsa-digital-precheck-id-touchless-65-airports',
    'new digital mytsa precheck id launches along with touchless id lanes at 65 airports see where',
    '航空出行',
    '200+',
    200,
    95,
    '[{"title":"New digital MyTSA PreCheck ID launches along with touchless ID lanes at 65 airports - See where","url":"https://www.livenowfox.com/news/new-digital-mytsa-precheck-id-launches","source":"LiveNOW from FOX","snippet":"据 LiveNOW from FOX 报道，美国运输安全管理局（TSA）正式发布全新数字身份凭证 MyTSA PreCheck ID，允许已注册 TSA PreCheck 的旅客直接在智能手机上创建并保存官方签发的数字证件；与此同时，基于生物识别的 Touchless ID 无接触快速安检通道已同步扩展至全美 65 座主要机场。"}]',
    'LiveNOW from FOX',
    'published',
    'trend_20261230_0600_tsa_digital_precheck_id_touchless_65_airports',
    '2026-12-30T06:06:00.000Z',
    '2026-12-30T06:06:00.000Z',
    '2026-12-30T06:06:00.000Z'
  ),
  (
    'tt_20261230_0600_singapore_airlines_scoot_ban_100wh_powerbank_2027',
    '2026-12-30:ID:singapore-airlines-scoot-ban-100wh-powerbank-2027',
    'ID',
    'singapore-airlines-scoot-ban-100wh-powerbank-2027',
    'mulai januari 2027 power bank jenis ini dilarang masuk pesawat',
    '航空出行',
    '100+',
    100,
    94,
    '[{"title":"Mulai Januari 2027, Power Bank Jenis Ini Dilarang Masuk Pesawat","url":"https://www.cnbcindonesia.com/lifestyle/20261229131512-33-798096/mulai-januari-2027-power-bank-jenis-ini-dilarang-masuk-pesawat","source":"CNBC Indonesia","snippet":"据 CNBC Indonesia 报道，自 2027 年 1 月 1 日起，新加坡航空（Singapore Airlines）及其旗下低成本航空酷航（Scoot）将进一步收紧客舱锂电池携带规定，明确禁止额定能量超过 100Wh 的大容量移动电源进入客舱，以降低高密度电芯在飞行途中发生热失控起火的风险。"}]',
    'CNBC Indonesia',
    'published',
    'trend_20261230_0600_singapore_airlines_scoot_ban_100wh_powerbank_2027',
    '2026-12-30T06:07:00.000Z',
    '2026-12-30T06:07:00.000Z',
    '2026-12-30T06:07:00.000Z'
  ),
  (
    'tt_20261230_0600_gta6_rockstar_almost_made_gta_2_5_miami',
    '2026-12-30:PT:gta6-rockstar-almost-made-gta-2-5-miami',
    'PT',
    'gta6-rockstar-almost-made-gta-2-5-miami',
    'gta 6 antes de gta 3 a rockstar quase fez um gta 2 5 passado em miami',
    'GTA6',
    '2000+',
    2000,
    93,
    '[{"title":"GTA 6: antes de GTA 3, a Rockstar quase fez um GTA 2.5 passado em Miami","url":"https://news.instant-gaming.com/pt/artigos/23782-gta-6-antes-de-gta-3-a-rockstar-quase-fez-um-gta-2-5-passado-em-miami","source":"Instant Gaming News","snippet":"据游戏媒体 Instant Gaming News 报道，随着全球玩家对重返罪恶都市（以迈阿密为原型）的《GTA 6》持续高度关注，一段尘封的早期开发秘闻再度引发热议：在 2001 年《GTA 3》凭借 3D 开放世界引爆行业之前，Rockstar 曾一度计划开发一款以迈阿密为背景的过渡作品“GTA 2.5”。"}]',
    'Instant Gaming News',
    'published',
    'trend_20261230_0600_gta6_rockstar_almost_made_gta_2_5_miami',
    '2026-12-30T06:08:00.000Z',
    '2026-12-30T06:08:00.000Z',
    '2026-12-30T06:08:00.000Z'
  ),
  (
    'tt_20261230_0600_playstation_2027_roadmap_ps5_lineup_ign',
    '2026-12-30:GB:playstation-2027-roadmap-ps5-lineup-ign',
    'GB',
    'playstation-2027-roadmap-ps5-lineup-ign',
    'what to expect from playstation in 2027',
    'PlayStation',
    '100+',
    100,
    93,
    '[{"title":"What to Expect from PlayStation in 2027","url":"https://www.ign.com/articles/what-to-expect-from-playstation-in-2027","source":"IGN","snippet":"据游戏媒体 IGN 盘点，随着 2027 年临近，索尼 PlayStation 5 平台迎来重磅第一方与第三方游戏发售窗口，《战神》新作传闻与《最终幻想 7》系列续篇等备受期待的大作成为玩家焦点，PS5 生态的软件阵容节奏备受主机市场关注。"}]',
    'IGN',
    'published',
    'trend_20261230_0600_playstation_2027_roadmap_ps5_lineup_ign',
    '2026-12-30T06:09:00.000Z',
    '2026-12-30T06:09:00.000Z',
    '2026-12-30T06:09:00.000Z'
  ),
  (
    'tt_20261230_0600_steam_two_pc_games_free_forever_claim',
    '2026-12-30:HU:steam-two-pc-games-free-forever-claim',
    'HU',
    'steam-two-pc-games-free-forever-claim',
    'pc users can claim two free games suddenly made free forever via steam here s how',
    '游戏开发',
    '100+',
    100,
    91,
    '[{"title":"PC users can claim two free games suddenly made free forever via Steam, here''s how","url":"https://www.gamingbible.com/news/platform/steam/pc-users-claim-two-free-games-made-free-forever-steam-125803-20261228","source":"GAMINGbible","snippet":"据 GAMINGbible 报道，年末促销季期间 Steam 平台上有两款轻量级短篇 PC 游戏突然转为“永久免费”模式，玩家无需额外付费即可直接入库永久保留。由于两款作品通关时长较短，对担心“喜加一”库存堆积过多的玩家也相当友好。"}]',
    'GAMINGbible',
    'published',
    'trend_20261230_0600_steam_two_pc_games_free_forever_claim',
    '2026-12-30T06:10:00.000Z',
    '2026-12-30T06:10:00.000Z',
    '2026-12-30T06:10:00.000Z'
  ),
  (
    'tt_20261230_0600_aomori_shindo4_quake_tohoku_shinkansen_halt',
    '2026-12-30:JP:aomori-shindo4-quake-tohoku-shinkansen-halt',
    'JP',
    'aomori-shindo4-quake-tohoku-shinkansen-halt',
    '東北新幹線 青森で震度4の地震 八戸 新青森間で一時運転見合わせ 2026年12月29日掲載 青森放送news nnn',
    '轨道交通',
    '10000+',
    10000,
    96,
    '[{"title":"東北新幹線 青森で震度4の地震 八戸～新青森間で一時運転見合わせ（2026年12月29日掲載）｜青森放送NEWS NNN","url":"https://news.ntv.co.jp/category/society/ra683c12a8bd874baa8132991dd3b901d0","source":"日テレNEWS NNN","snippet":"据日本电视台新闻网（日テレNEWS NNN / 青森放送）报道，12 月 30 日上午 11 时 14 分左右，日本青森县津轻北部发生最大震度 4 的地震（无海啸风险）。据 JR 东日本通报，受地震自动预警与安全排查机制触发，东北新干线八户站至新青森站区间一度暂停运行。"}]',
    '日テレNEWS NNN',
    'published',
    'trend_20261230_0600_aomori_shindo4_quake_tohoku_shinkansen_halt',
    '2026-12-30T06:11:00.000Z',
    '2026-12-30T06:11:00.000Z',
    '2026-12-30T06:11:00.000Z'
  ),
  (
    'tt_20261230_0600_hk_mtr_kowloon_tong_suspicious_luggage_eod',
    '2026-12-30:HK:hk-mtr-kowloon-tong-suspicious-luggage-eod',
    'HK',
    'hk-mtr-kowloon-tong-suspicious-luggage-eod',
    '直播 港鐵九龍塘站現可疑行李 eod出動拆彈車 人員穿防爆衣',
    '公共安全',
    '2000+',
    2000,
    95,
    '[{"title":"直播｜港鐵九龍塘站現可疑行李 EOD出動拆彈車 人員穿防爆衣","url":"https://www.hk01.com/%E7%AA%81%E7%99%BC/60427284/%E7%9B%B4%E6%92%AD-%E6%B8%AF%E9%90%B5%E4%B9%9D%E9%BE%8D%E5%A1%98%E7%AB%99%E7%8F%BE%E5%8F%AF%E7%96%91%E8%A1%8C%E6%9D%8E-eod%E5%87%BA%E5%8B%95%E6%8B%86%E5%BD%88%E8%BB%8A-%E4%BA%BA%E5%93%A1%E7%A9%BF%E9%98%B2%E7%88%86%E8%A1%A3","source":"香港01","snippet":"据香港 01 现场报道，12 月 30 日港铁九龙塘站大堂发现一件无人认领的可疑行李。港铁随即配合香港警方应急处置，临时关闭 A1、A2 及 E 等多个出入口并疏散周边乘客，警方爆炸品处理课（EOD）出动拆弹车及身着防爆衣人员到场排查。"}]',
    '香港01',
    'published',
    'trend_20261230_0600_hk_mtr_kowloon_tong_suspicious_luggage_eod',
    '2026-12-30T06:12:00.000Z',
    '2026-12-30T06:12:00.000Z',
    '2026-12-30T06:12:00.000Z'
  ),
  (
    'tt_20261230_0600_asus_global_vp_demoted_corporate_governance',
    '2026-12-30:TW:asus-global-vp-demoted-corporate-governance',
    'TW',
    'asus-global-vp-demoted-corporate-governance',
    '華碩全球副總裁不倫戀 張權德遭降為協理',
    '消费电子',
    '100+',
    100,
    92,
    '[{"title":"華碩全球副總裁不倫戀　張權德遭降為協理","url":"https://finance.ettoday.net/news/3297039","source":"ETtoday財經雲","snippet":"据台湾 ETtoday 财经云报道，在爆出涉及高管职场伦理与利益冲突争议后，消费电子大厂华硕（2357）正式发布内部人事异动公告，即日起免除全球副总裁张权德多项核心事业部及事业群负责人职务，其职等同步由全球副总裁调降为协理。"}]',
    'ETtoday財經雲',
    'published',
    'trend_20261230_0600_asus_global_vp_demoted_corporate_governance',
    '2026-12-30T06:13:00.000Z',
    '2026-12-30T06:13:00.000Z',
    '2026-12-30T06:13:00.000Z'
  ),
  (
    'tt_20261230_0600_ai_jobs_at_risk_next_five_years_poland_report',
    '2026-12-30:CZ:ai-jobs-at-risk-next-five-years-poland-report',
    'CZ',
    'ai-jobs-at-risk-next-five-years-poland-report',
    'nie tylko kasjerzy i telemarketerzy ai wskaza a zawody ktore moga zniknac',
    '人工智能',
    '200+',
    200,
    93,
    '[{"title":"Nie tylko kasjerzy i telemarketerzy. AI wskazała zawody, które mogą zniknąć","url":"https://www.fakt.pl/pieniadze/tych-pracownikow-moze-potrzebowac-coraz-mniej-firm-ai-wskazala-10-zawodow/z44tgs5","source":"Fakt","snippet":"据波兰媒体 Fakt 报道，研究机构 BrandinAI 近期评估了主流人工智能工具对未来五年劳动力市场的结构性冲击，列出 10 类可能逐步萎缩或被自动化替代的职业，除传统收银员、电话营销人员外，部分标准化数据录入与初级文案审核岗位同样面临显著替代压力。"}]',
    'Fakt',
    'published',
    'trend_20261230_0600_ai_jobs_at_risk_next_five_years_poland_report',
    '2026-12-30T06:14:00.000Z',
    '2026-12-30T06:14:00.000Z',
    '2026-12-30T06:14:00.000Z'
  ),
  (
    'tt_20261230_0600_elizabeth_holmes_new_court_fight_prosecutor_response',
    '2026-12-30:AU:elizabeth-holmes-new-court-fight-prosecutor-response',
    'AU',
    'elizabeth-holmes-new-court-fight-prosecutor-response',
    'elizabeth holmes new court fight rests on repackaged failed arguments prosecutor says',
    '资本市场',
    '200+',
    200,
    92,
    '[{"title":"Elizabeth Holmes'' new court fight rests on ''repackaged'' failed arguments, prosecutor says","url":"https://komonews.com/news/nation-world/elizabeth-holmes-new-court-fight-rests-on-repackaged-failed-arguments-prosecutor-says-united-states-district-judge-california-you-can-see-everything-blood-tests-allegations","source":"KOMO","snippet":"据美国 KOMO News 报道，针对 Theranos 创始人 Elizabeth Holmes 律师团队近期向加州联邦法院提出推翻欺诈定罪的新动议，助理联邦检察官 Kelly Volkar 在法庭回应中直言，辩方所谓的新申诉理由实质上是此前已被驳回论点的“重新包装”。"}]',
    'KOMO',
    'published',
    'trend_20261230_0600_elizabeth_holmes_new_court_fight_prosecutor_response',
    '2026-12-30T06:15:00.000Z',
    '2026-12-30T06:15:00.000Z',
    '2026-12-30T06:15:00.000Z'
  ),
  (
    'tt_20261230_0600_csis_europe_infrastructure_hybrid_sabotage_report',
    '2026-12-30:AU:csis-europe-infrastructure-hybrid-sabotage-report',
    'AU',
    'csis-europe-infrastructure-hybrid-sabotage-report',
    'inside russia s sabotage campaign how putin s intelligence agencies are at war with nato',
    '基础设施',
    '500+',
    500,
    94,
    '[{"title":"Inside Russia’s Sabotage Campaign: How Putin’s Intelligence Agencies Are at War with NATO","url":"https://www.csis.org/analysis/inside-russias-sabotage-campaign","source":"CSIS","snippet":"据美国战略与国际研究中心（CSIS）发布最新专题分析报告指出，针对欧洲通信光缆、能源节点、物流仓储与交通枢纽等关键基础设施的隐蔽破坏与混合威胁行动持续升级，正迫使北约及欧洲各国重新评估民用基础设施的物理安防与网络协同防护体系。"}]',
    'CSIS',
    'published',
    'trend_20261230_0600_csis_europe_infrastructure_hybrid_sabotage_report',
    '2026-12-30T06:16:00.000Z',
    '2026-12-30T06:16:00.000Z',
    '2026-12-30T06:16:00.000Z'
  ),
  (
    'tt_20261230_0600_red_sea_saudi_energy_sites_supply_chain_alert',
    '2026-12-30:SA:red-sea-saudi-energy-sites-supply-chain-alert',
    'SA',
    'red-sea-saudi-energy-sites-supply-chain-alert',
    'yemen s houthis claim attacks on saudi energy sites warn red sea ports',
    '能源电网',
    '2000+',
    2000,
    93,
    '[{"title":"Yemen’s Houthis claim attacks on Saudi energy sites, warn Red Sea ports","url":"https://www.aljazeera.com/news/2026/12/30/yemens-houthis-claim-attacks-on-saudi-energy-sites-warn-red-sea-ports","source":"Al Jazeera","snippet":"据半岛电视台（Al Jazeera）报道，也门胡塞武装声称对沙特能源设施发动袭击并对红海港口发出警告，同时沙特主导的联军称已打击对方境内的导弹与无人机工坊。中东关键能源与航道节点的紧张局势再度引发全球能源与航运市场高度警惕。"}]',
    'Al Jazeera',
    'published',
    'trend_20261230_0600_red_sea_saudi_energy_sites_supply_chain_alert',
    '2026-12-30T06:17:00.000Z',
    '2026-12-30T06:17:00.000Z',
    '2026-12-30T06:17:00.000Z'
  ),
  (
    'tt_20261230_0600_india_ipo_wave_sagar_defence_supreet_chemicals',
    '2026-12-30:IN:india-ipo-wave-sagar-defence-supreet-chemicals',
    'IN',
    'india-ipo-wave-sagar-defence-supreet-chemicals',
    'ipo listing live today supreet chemicals sagar defence krishna buildspace share price updates',
    '资本市场',
    '100+',
    100,
    91,
    '[{"title":"IPO Listing LIVE Today: Supreet Chemicals, Sagar Defence, Krishna Buildspace Share Price Updates","url":"https://www.thehindubusinessline.com/markets/supreet-chemicals-sagar-defence-engineering-krishna-buildspace-ipo-listing-and-share-live-updates-dec-30/article71871333.ece","source":"BusinessLine","snippet":"据印度权威财经媒体 BusinessLine 实时报道，12 月 30 日印度股市迎来年末新股上市潮，包括防务工程企业 Sagar Defence Engineering、特种化工企业 Supreet Chemicals 以及 Krishna Buildspace 在内的多只新股同日挂牌，市场密切关注其首日定价表现与资金承接力度。"}]',
    'BusinessLine',
    'published',
    'trend_20261230_0600_india_ipo_wave_sagar_defence_supreet_chemicals',
    '2026-12-30T06:18:00.000Z',
    '2026-12-30T06:18:00.000Z',
    '2026-12-30T06:18:00.000Z'
  ),
  (
    'tt_20261230_0600_uk_new_year_cold_snap_snow_ice_warnings',
    '2026-12-30:IE:uk-new-year-cold-snap-snow-ice-warnings',
    'IE',
    'uk-new-year-cold-snap-snow-ice-warnings',
    'snow and ice warnings for parts of uk as colder weather set to arrive',
    '极端天气',
    '200+',
    200,
    91,
    '[{"title":"Snow and ice warnings for parts of UK as colder weather set to arrive","url":"https://www.bbc.com/weather/articles/cwe88v2qr2y5o","source":"BBC","snippet":"据 BBC 气象频道报道，随着强冷空气南下，英国跨年期间将迎来明显降温过程，苏格兰及英格兰部分地区已发布降雪与道路结冰预警，气象部门提醒民众提前规划跨年出行并防范低温冰冻对交通与能源供应的潜在影响。"}]',
    'BBC',
    'published',
    'trend_20261230_0600_uk_new_year_cold_snap_snow_ice_warnings',
    '2026-12-30T06:19:00.000Z',
    '2026-12-30T06:19:00.000Z',
    '2026-12-30T06:19:00.000Z'
  ),
  (
    'tt_20261230_0600_2027_quadrantids_meteor_shower_peak_100_per_hour',
    '2026-12-30:NL:2027-quadrantids-meteor-shower-peak-100-per-hour',
    'NL',
    '2027-quadrantids-meteor-shower-peak-100-per-hour',
    'het jaar begint met spectaculaire meteorenzwerm',
    '硬科技',
    '1000+',
    1000,
    92,
    '[{"title":"Het jaar begint met spectaculaire meteorenzwerm!","url":"https://www.weeronline.nl/nieuws/28-12-2026-het-jaar-begint-met-spectaculaire-meteorenzwerm","source":"Weeronline","snippet":"据荷兰专业气象平台 Weeronline 报道，2027 年伊始夜空将迎来北半球三大流星雨之一的象限仪座流星雨（Boötiden / Quadrantids），预计在周日晚至周一凌晨极大期期间，理想观测条件下每小时可见多达约 100 颗流星划过夜空。"}]',
    'Weeronline',
    'published',
    'trend_20261230_0600_2027_quadrantids_meteor_shower_peak_100_per_hour',
    '2026-12-30T06:20:00.000Z',
    '2026-12-30T06:20:00.000Z',
    '2026-12-30T06:20:00.000Z'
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
