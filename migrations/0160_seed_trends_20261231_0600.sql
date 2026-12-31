-- Idempotent seed migration for 2026-12-31 06:00 UTC batch of 20 AI-polished Chinese trend posts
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
    'trend_20261231_0600_samsung_ces_2027_tv_sized_oled_odyssey_gaming_monitor',
    'official_trends',
    '三星将在 CES 2027 推出电视级大尺寸 OLED 与 57 英寸超宽屏 Odyssey 电竞显示器'
      || char(10) || char(10)
      || '据 Engadget 报道，三星正式预热 CES 2027 显示器新品矩阵，计划带来一款接近电视尺寸的大屏 OLED 电竞显示器，并同步更新 57 英寸超宽曲面 Odyssey 系列产品，进一步模糊桌面高端显示设备与客厅旗舰大屏之间的形态边界。'
      || char(10) || char(10)
      || '深度观察：大尺寸高刷新率 OLED 面板向桌面场景下探，对显示接口带宽（如 DisplayPort 2.1 UHBR20）、GPU 渲染吞吐以及防烧屏散热算法提出了系统级协同要求。随着 32:9 超宽屏与 4K+ 高刷逐步成为高端玩家与影视后期工作站标配，游戏引擎的 UI 自适应布局与可变刷新率（VRR）低闪烁调光也正成为体验分水岭。'
      || char(10) || char(10)
      || '讨论引导：在桌面空间允许的前提下，你会优先选择电视级大尺寸 OLED 屏幕，还是 57 英寸 32:9 超宽带鱼屏作为主力显示设备？'
      || char(10) || char(10)
      || '#三星 #消费电子 #游戏开发 #消费数码'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Engadget: https://www.engadget.com/2360357/samsung-is-bringing-a-tv-sized-oled-gaming-monitor-to-ces/',
    'https://www.engadget.com/img/gallery/samsung-is-bringing-a-tv-sized-oled-gaming-monitor-to-ces/l-intro-1798661539.jpg',
    '[{"url":"https://www.engadget.com/img/gallery/samsung-is-bringing-a-tv-sized-oled-gaming-monitor-to-ces/l-intro-1798661539.jpg","alt":"三星将于 CES 2027 推出的电视级大尺寸 OLED 与 Odyssey 电竞显示器新品配图"}]',
    '["三星","消费电子","游戏开发","消费数码"]',
    'zh',
    0,
    0,
    '2026-12-31T06:01:00.000Z',
    '2026-12-31T06:01:00.000Z'
  ),
  (
    'trend_20261231_0600_ps_plus_january_2027_ghost_of_yotei_legends_kena',
    'official_trends',
    'PS Plus 2027 年 1 月会免阵容公布：《羊蹄山之魂：奇谭》领衔四款佳作'
      || char(10) || char(10)
      || '据 PlayStation.Blog 报道，索尼正式揭晓 2027 年 1 月 PlayStation Plus 会员免费游戏阵容，将于 1 月 5 日起向订阅用户开放领取，包含《羊蹄山之魂：奇谭》《柯娜：精神之桥》《猛兽派对》以及《钢铁之尾 2：冬日胡须》四款风格各异的作品。'
      || char(10) || char(10)
      || '深度观察：将第一方核心 IP 的多人协作衍生模式《羊蹄山之魂：奇谭》直接纳入新年首月基础会免，折射出主机平台利用订阅制拉动联机日活与延长 IP 生命周期的运营策略。对于中腰部与独立工作室而言，借助主机订阅库触达千万级存量玩家并配套跨平台匹配、服务器弹性扩容与后续 DLC 转化，已成为平衡研发风险的重要发行路径。'
      || char(10) || char(10)
      || '讨论引导：2027 年 1 月的这四款 PS Plus 会免游戏中，哪一款最能吸引你第一时间下载体验？你如何评价第一方多人模式进会免的策略？'
      || char(10) || char(10)
      || '#PlayStation #主机游戏 #游戏IP #游戏开发'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- PlayStation.Blog: https://blog.playstation.com/2026/12/30/playstation-plus-monthly-games-for-january-ghost-of-yotei-legends-kena-bridge-of-spirits-party-animals-tails-of-iron-2-whiskers-of-winter/',
    'https://blog.playstation.com/tachyon/2026/12/28dedf9cdd3d160debca86f37d18345284a5d4c8.jpg',
    '[{"url":"https://blog.playstation.com/tachyon/2026/12/28dedf9cdd3d160debca86f37d18345284a5d4c8.jpg","alt":"PlayStation Plus 2027 年 1 月会免游戏阵容官方宣传视觉图"}]',
    '["PlayStation","主机游戏","游戏IP","游戏开发"]',
    'zh',
    0,
    0,
    '2026-12-31T06:02:00.000Z',
    '2026-12-31T06:02:00.000Z'
  ),
  (
    'trend_20261231_0600_germany_phoenix_contact_cyberattack_production_halt',
    'official_trends',
    '德国工业巨头菲尼克斯电气遭网络攻击，内部数据被盗且总部生产停摆'
      || char(10) || char(10)
      || '据德国西德广播公司（WDR）报道，德国工业自动化与电气连接巨头菲尼克斯电气（Phoenix Contact）遭遇严重网络攻击，攻击者不仅窃取了部分内部数据，还迫使企业紧急隔离系统，导致其布隆贝格（Blomberg）总部生产作业陷入停摆。'
      || char(10) || char(10)
      || '深度观察：工业电气与自动化核心供应商一旦遭遇勒索或入侵停产，冲击将沿着工控元器件与装配供应链迅速向下游制造业传导。在 IT 办公网络与 OT 生产制造执行系统（MES）加速融合的背景下，制造企业亟需建立严格的南北向与东西向微隔离、不可变离线备份以及可快速切换的最小化产线孤岛运行预案，以缩短平均恢复时间（MTTR）。'
      || char(10) || char(10)
      || '讨论引导：面对频繁针对大型制造业的勒索与窃密攻击，你认为企业最该优先加固的是 IT/OT 物理逻辑隔离，还是全员零信任身份认证？'
      || char(10) || char(10)
      || '#网络安全 #数据泄露 #供应链安全 #应急响应'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- WDR: https://www1.wdr.de/nrw/ostwestfalen-lippe/kreis-lippe/blomberg-cyberangriff-hacker-phoenix-contact-100.html',
    'https://www1.wdr.de/nrw/ostwestfalen-lippe/kreis-lippe/blomberg-cyberangriff-phoenix-contact-102~_v-gseagaleriexl.jpg',
    '[{"url":"https://www1.wdr.de/nrw/ostwestfalen-lippe/kreis-lippe/blomberg-cyberangriff-phoenix-contact-102~_v-gseagaleriexl.jpg","alt":"德国工业自动化巨头菲尼克斯电气布隆贝格总部遭网络攻击事件配图"}]',
    '["网络安全","数据泄露","供应链安全","应急响应"]',
    'zh',
    0,
    0,
    '2026-12-31T06:03:00.000Z',
    '2026-12-31T06:03:00.000Z'
  ),
  (
    'trend_20261231_0600_nz_police_servers_suspicious_activity_apps_offline',
    'official_trends',
    '新西兰警方服务器检测到“可疑活动”，多项核心警务应用紧急下线排查'
      || char(10) || char(10)
      || '据新西兰媒体 Stuff 报道，新西兰警方（NZ Police）在例行安全监测中发现部分服务器出现“可疑活动”，出于遏制潜在横向移动风险的考量，警方已主动将多项核心警务应用临时下线，并联合网络安全应急团队展开取证排查。'
      || char(10) || char(10)
      || '深度观察：公共安全与执法机构的政务系统同时承载高敏感度公民档案与 7×24 小时一线勤务调度，如何在“第一时间断网止损”与“保障基本警务连续性”之间取得平衡，是数字政务安全架构设计的核心考题。通过将高敏感数据面与一线移动终端作业面解耦，并预置降级应急通道，可在安全隔离排查期间最大限度降低对公共服务的影响。'
      || char(10) || char(10)
      || '讨论引导：当关键政务或公共安全系统检测到异常访问时，你更支持果断全面下线彻底排查，还是分级限流维持核心业务在线？'
      || char(10) || char(10)
      || '#网络安全 #数字政务 #公共安全 #应急响应'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Stuff: https://www.stuff.co.nz/nz-news/361075845/suspicious-activity-detected-nz-police-servers-applications-taken-offline',
    'https://www.stuff.co.nz/media/images/9Tzi8ywRz924XE3uHaD6DZ3Ef+IdbOiYlvIROR5vlqUeRrexTocZGobKRJ9od%2Fgnk3B%2FCeKTmTAsIjj6Q0YaYR6kDH7ifK0bnqXpYAUpaZqsrabJAXfX1MeP4G6tSrkutnV82Wrv691MZtE%2FzhnrwBGePeXWkXehWraKZMDcXpapp4fzC2PTItian%2FOD0%2FJax2IXx0FHt7JtmtrxvnqjM9986Nw8RcF0LqGc27gOWdGdp3n2c%2F3p0cDuvs%2F2uefuNHz2biVs8eCjYzYscBHd62wPaJtYLDmvX0GkvvCJQzO5mjslB3hwCdJ9FhmS5uHwoqmGVfrxRd7x9jiwaYn4odTwLNGBDht6dzSyku8cPcS5oddIKvDwJ66pt7tr2e2L5ZfnQi9JxPbXIrYLtaXxRcVq3bHS7uVzyJ5rKWAxE+brpmdZxuvPXyPcibZY0DQwkhlyuJFFIODJsg4lwzlsfEzfOzHLiciNfFj9CVEtD+%2FyRdUJblNqd7Gbd7Z+Ep8SwGb2IpMcK0QpWK4LjhEjrg==',
    '[{"url":"https://www.stuff.co.nz/media/images/9Tzi8ywRz924XE3uHaD6DZ3Ef+IdbOiYlvIROR5vlqUeRrexTocZGobKRJ9od%2Fgnk3B%2FCeKTmTAsIjj6Q0YaYR6kDH7ifK0bnqXpYAUpaZqsrabJAXfX1MeP4G6tSrkutnV82Wrv691MZtE%2FzhnrwBGePeXWkXehWraKZMDcXpapp4fzC2PTItian%2FOD0%2FJax2IXx0FHt7JtmtrxvnqjM9986Nw8RcF0LqGc27gOWdGdp3n2c%2F3p0cDuvs%2F2uefuNHz2biVs8eCjYzYscBHd62wPaJtYLDmvX0GkvvCJQzO5mjslB3hwCdJ9FhmS5uHwoqmGVfrxRd7x9jiwaYn4odTwLNGBDht6dzSyku8cPcS5oddIKvDwJ66pt7tr2e2L5ZfnQi9JxPbXIrYLtaXxRcVq3bHS7uVzyJ5rKWAxE+brpmdZxuvPXyPcibZY0DQwkhlyuJFFIODJsg4lwzlsfEzfOzHLiciNfFj9CVEtD+%2FyRdUJblNqd7Gbd7Z+Ep8SwGb2IpMcK0QpWK4LjhEjrg==","alt":"新西兰警方服务器检测到可疑活动并下线核心应用新闻配图"}]',
    '["网络安全","数字政务","公共安全","应急响应"]',
    'zh',
    0,
    0,
    '2026-12-31T06:04:00.000Z',
    '2026-12-31T06:04:00.000Z'
  ),
  (
    'trend_20261231_0600_line_dec31_phone_binding_deadline_account_deletion',
    'official_trends',
    'LINE 12 月 31 日账号绑定最后期限将至：仅绑 Facebook 未设手机号账号将被清理'
      || char(10) || char(10)
      || '据 Yahoo新聞 报道，即时通讯平台 LINE 此前发布的账号登录机制调整迎来 12 月 31 日最后期限。若用户账号仍停留在仅绑定 Facebook 登录、且未补齐手机号或苹果/谷歌账号等强验证方式的状态，届时将面临系统清理，关联聊天记录、好友列表及付费贴图资产将无法恢复。'
      || char(10) || char(10)
      || '深度观察：大型社交与通讯应用淘汰历史遗留的第三方 OAuth 登录入口，本质上是在降低外部身份提供商（IdP）变更带来的断联与风控隐患。但在涉及不可逆账号清理的迁移工程中，产品设计必须提供多轮应用内强弹窗、跨端冷启动拦截引导以及账号冷冻结宽限期，否则极易让低频或老年用户承受永久数据损失。'
      || char(10) || char(10)
      || '讨论引导：对于通讯软件逐步取消第三方社交账号登录、强制绑定手机号或系统账号的做法，你在“账号安全”与“隐私便利”之间更看重哪一端？'
      || char(10) || char(10)
      || '#网络安全 #数据安全 #隐私保护 #产品设计'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Yahoo新聞: https://tw.news.yahoo.com/%E4%BB%8A%E5%A4%A9%E6%9C%80%E5%BE%8C1%E5%A4%A9-line%E7%99%BC%E5%B8%83-%E7%B7%8A%E6%80%A5%E9%80%9A%E7%9F%A5-%E6%B2%92%E5%81%9A1%E8%A8%AD%E5%AE%9A%E5%B8%B3%E8%99%9F%E7%A7%92%E8%A2%AB%E5%88%AA-013400984.html',
    'https://s.yimg.com/lo/mysterio/api/744111e8c894466690fdb52e2711c9a3411b48bffaba20a94d82b7b991c46c7f/lightyear_networkapi/resizefill_w1200%3Bquality_80%3Bformat_jpg/https%3A%2F%2Fmedia.zenfs.com%2Fca%2Fsetn.com.tw%2F730e8379cce6b42376cb97e010ba8ee3.jpg_up.jpg',
    '[{"url":"https://s.yimg.com/lo/mysterio/api/744111e8c894466690fdb52e2711c9a3411b48bffaba20a94d82b7b991c46c7f/lightyear_networkapi/resizefill_w1200%3Bquality_80%3Bformat_jpg/https%3A%2F%2Fmedia.zenfs.com%2Fca%2Fsetn.com.tw%2F730e8379cce6b42376cb97e010ba8ee3.jpg_up.jpg","alt":"LINE 12 月 31 日账号绑定最后期限与未设手机号清理提醒新闻配图"}]',
    '["网络安全","数据安全","隐私保护","产品设计"]',
    'zh',
    0,
    0,
    '2026-12-31T06:05:00.000Z',
    '2026-12-31T06:05:00.000Z'
  ),
  (
    'trend_20261231_0600_malaysia_mdac_digital_arrival_card_singapore_2027',
    'official_trends',
    '马来西亚 2027 元旦起取消新加坡旅客豁免，入境须强制填报 MDAC 数字入境卡'
      || char(10) || char(10)
      || '据 AsiaOne.com 报道，自 2027 年 1 月 1 日起，马来西亚将正式取消此前对新加坡旅客的电子入境卡豁免安排，所有符合条件的新加坡出入境旅客均须提前通过官方网页或新版 MyNIISe 移动应用完成马来西亚数字入境卡（MDAC）填报。'
      || char(10) || char(10)
      || '深度观察：新柔长堤与樟宜—吉隆坡航线是全球最繁忙的跨境通勤与航空走廊之一，全面强制数字化入境申报对政务系统的瞬时并发承载力与通关核验延迟是一次实战大考。要避免节假日口岸因验证码拥堵或接口超时引发排长队，出入境数字底座必须具备多活容灾、护照 OCR 自动预填以及离线二维码快速核验能力。'
      || char(10) || char(10)
      || '讨论引导：跨境旅行全面迈向电子入境卡与移动应用预申报后，你觉得通关效率整体更顺畅了，还是增加了行前操作与网络依赖负担？'
      || char(10) || char(10)
      || '#新加坡 #数字政务 #数字化转型 #航空出行'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- AsiaOne.com: https://www.asiaone.com/singapore/singapore-malaysia-digital-arrival-card-requirement',
    'https://www.asiaone.com/sites/default/files/styles/article_top_image/public/original_images/Dec2026/Singaporeans%20need%20to%20fill%20up%20Malaysia%20Digital%20Arrival%20Card%20from%20Jan%201%202027.jpg?itok=I6Snf3fW',
    '[{"url":"https://www.asiaone.com/sites/default/files/styles/article_top_image/public/original_images/Dec2026/Singaporeans%20need%20to%20fill%20up%20Malaysia%20Digital%20Arrival%20Card%20from%20Jan%201%202027.jpg?itok=I6Snf3fW","alt":"马来西亚 2027 元旦起要求新加坡旅客强制填报 MDAC 数字入境卡配图"}]',
    '["新加坡","数字政务","数字化转型","航空出行"]',
    'zh',
    0,
    0,
    '2026-12-31T06:06:00.000Z',
    '2026-12-31T06:06:00.000Z'
  ),
  (
    'trend_20261231_0600_india_trai_2027_4g_5g_speed_disclosure_rules',
    'official_trends',
    '印度电信监管局 2027 元旦施行移动套餐透明化新规，须分列 4G/5G 速率与覆盖图'
      || char(10) || char(10)
      || '据 Jagran Josh 报道，印度电信监管局（TRAI）将于 2027 年 1 月 1 日起正式执行新版移动通信套餐与服务质量披露规定，要求 Jio、Airtel、Vi 等主流电信运营商明确区分展示 4G 与 5G 实际预期速率，并向用户公开更精细的地理空间信号覆盖地图。'
      || char(10) || char(10)
      || '深度观察：在全球 5G 网络建设步入深水区后，“理论峰值速率宣传”与“实际蜂窝小区吞吐”之间的落差已成为消费者投诉重灾区。强制运营商按频段公开真实速率指标与网格化覆盖热力图，本质上是把底层基站运维遥测数据转化为透明的市场化竞争标尺，也将倒逼电信基础设施加快室分补盲与核心网动态切片优化。'
      || char(10) || char(10)
      || '讨论引导：你是否希望国内与全球运营商都强制在套餐页面公示“日常实测中位速率”和“精细化小区 5G 覆盖地图”，而非只写理论最高网速？'
      || char(10) || char(10)
      || '#基础设施 #数字化转型 #智能手机 #消费数码'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Jagran Josh: https://www.jagranjosh.com/general-knowledge/mobile-recharge-new-rules-from-january-1-2027-check-trais-key-changes-for-jio-airtel-vi-users-will-prices-rise-1820015404-1',
    'https://img.jagranjosh.com/images/2026/12/30/template/image/stakeholderjio-(26)-1798644114667.webp',
    '[{"url":"https://img.jagranjosh.com/images/2026/12/30/template/image/stakeholderjio-(26)-1798644114667.webp","alt":"印度电信监管局 TRAI 2027 元旦移动套餐 4G 与 5G 速率透明化新规配图"}]',
    '["基础设施","数字化转型","智能手机","消费数码"]',
    'zh',
    0,
    0,
    '2026-12-31T06:07:00.000Z',
    '2026-12-31T06:07:00.000Z'
  ),
  (
    'trend_20261231_0600_ai_discovers_hidden_nuclear_detonation_apollo_8_photo',
    'official_trends',
    'AI 计算机视觉重检 1968 年阿波罗 8 号胶片，发现尘封 58 年的太空视角核爆闪光'
      || char(10) || char(10)
      || '据西班牙媒体 ABC 报道，研究团队利用现代人工智能与计算机视觉算法对 1968 年 NASA 阿波罗 8 号任务拍摄的高清数字化历史胶片进行逐帧重检，意外识别出一段尘封 58 年、此前肉眼分析未曾注意到的地球表面核爆瞬间闪光特征。'
      || char(10) || char(10)
      || '深度观察：这起跨越半个多世纪的科学新发现，展现了 AI 视觉模型在海量历史科研档案“二次挖掘”中的独特价值。当高动态范围扫描技术与异常亮斑检测、时空轨道反演算法相结合，早期航天任务留存的模拟胶片与遥感底片不再只是静态纪念品，而成为能够与现代卫星观测序列交叉印证的高价值科学数据集。'
      || char(10) || char(10)
      || '讨论引导：除了航天历史影像，你认为 AI 计算机视觉在古籍修复、天文巡天还是地质遥感档案重检中，最有可能带来下一个突破性发现？'
      || char(10) || char(10)
      || '#人工智能 #AI应用 #商业航天 #硬科技'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- ABC: https://www.abc.es/ciencia/ia-encuentra-detonacion-nuclear-oculta-plena-vista-20261230010758-nt.html',
    'https://s1.abcstatics.com/abc/www/multimedia/ciencia/2026/12/30/Foto%20Apolo%208%20Bomba-U85575323158Cym-1200x630@diario_abc.jpg',
    '[{"url":"https://s1.abcstatics.com/abc/www/multimedia/ciencia/2026/12/30/Foto%20Apolo%208%20Bomba-U85575323158Cym-1200x630@diario_abc.jpg","alt":"AI 计算机视觉在 1968 年 NASA 阿波罗 8 号历史胶片中识别出核爆闪光配图"}]',
    '["人工智能","AI应用","商业航天","硬科技"]',
    'zh',
    0,
    0,
    '2026-12-31T06:08:00.000Z',
    '2026-12-31T06:08:00.000Z'
  ),
  (
    'trend_20261231_0600_ai_creators_warn_about_unchecked_model_risks_2027',
    'official_trends',
    '“连缔造者都心存敬畏”：前沿 AI 安全警钟再起，模型失控风险与治理权成焦点'
      || char(10) || char(10)
      || '据《中东报》（الشرق الأوسط）深度报道，随着通用大模型在自主推理与工具调用能力上持续跃升，包括多位核心技术缔造者在内的业界人士再次公开警示前沿模型失控风险，围绕安全护栏有效性、商业竞速压力以及全球 AI 治理权归属的争论正迅速升温为 2027 年核心议题。'
      || char(10) || char(10)
      || '深度观察：当前 AI 安全工程的核心矛盾在于，模型能力迭代周期以季度计，而可解释性研究、形式化对齐验证与跨国监管立法周期却以年计。构建具备硬约束力的安全防线，需要从单一的“输出内容过滤”升级为覆盖训练数据溯源、发布前独立红队压力测试、高危能力阈值熔断及运行时沙箱审计的全生命周期治理体系。'
      || char(10) || char(10)
      || '讨论引导：面对前沿大模型能力增速远超安全评估工具的现状，你认为行业更需要强制第三方安全审计准入，还是依靠开源社区透明监督？'
      || char(10) || char(10)
      || '#人工智能 #AI安全 #AI治理 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- الشرق الأوسط: https://aawsat.com/%D9%81%D9%8A-%D8%A7%D9%84%D8%B9%D9%85%D9%82/%D8%AA%D8%AD%D9%82%D9%8A%D9%82%D8%A7%D8%AA-%D9%88%D9%82%D8%B6%D8%A7%D9%8A%D8%A7/5358500-%D8%AD%D8%AA%D9%89-%D8%B5%D8%A7%D9%86%D8%B9%D9%88-%D8%A7%D9%84%D8%B0%D9%83%D8%A7%D8%A1-%D8%A7%D9%84%D8%A7%D8%B5%D8%B7%D9%86%D8%A7%D8%B9%D9%8A-%D9%8A%D8%AE%D8%B4%D9%88%D9%86-%D9%85%D8%A7-%D8%B5%D9%86%D8%B9%D9%88%D9%87',
    'https://static.srpcdigital.com/styles/1200x600/public/2026-12/1921748.jpeg.webp?VersionId=CLVgTuLVxoIRRSBcBUAh3mMLoV5EYrNc',
    '[{"url":"https://static.srpcdigital.com/styles/1200x600/public/2026-12/1921748.jpeg.webp?VersionId=CLVgTuLVxoIRRSBcBUAh3mMLoV5EYrNc","alt":"前沿人工智能安全警钟与模型失控风险治理议题深度报道配图"}]',
    '["人工智能","AI安全","AI治理","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-31T06:09:00.000Z',
    '2026-12-31T06:09:00.000Z'
  ),
  (
    'trend_20261231_0600_bitcoin_surges_6_59_pct_crypto_market_cap_1_87t',
    'official_trends',
    '比特币短线急涨 6.59% 带动加密总市值重回 1.87 万亿美元，空头集中清算'
      || char(10) || char(10)
      || '据 TOKENPOST 报道，比特币在年末交易时段出现短线急拉行情，单日涨幅一度达到 6.59%，带动全球加密货币总市值迅速重返 1.87 万亿美元上方。剧烈的单边波动触发多家主流衍生品交易所高杠杆空头仓位集中强平，市场多空博弈陡然升温。'
      || char(10) || char(10)
      || '深度观察：年末传统金融市场休市或流动性偏薄阶段，7×24 小时运转的加密衍生品盘口深度往往同步收缩，少量主动买盘便可能引爆止损链条与资金费率急剧反转。对交易所撮合引擎与量化风控系统而言，如何在插针行情中保持保证金强平队列公平、防止穿仓分摊与行情延迟，仍是数字资产基础设施可靠性的核心试金石。'
      || char(10) || char(10)
      || '讨论引导：面对年末低流动性环境下的剧烈拉升与连环清算，你认为这波反弹是跨年趋势启动信号，还是典型的衍生品轧空行情？'
      || char(10) || char(10)
      || '#比特币 #加密货币 #资本市场 #金融科技'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- TOKENPOST: https://www.tokenpost.com/news/investing/84518',
    'https://mzwrodgsdjfdyvnraeya.supabase.co/storage/v1/object/public/article-media/articles/5fde4f15fa7e7028a30ae1e42a697ae7efc95615ba806591723421809c154d72.webp',
    '[{"url":"https://mzwrodgsdjfdyvnraeya.supabase.co/storage/v1/object/public/article-media/articles/5fde4f15fa7e7028a30ae1e42a697ae7efc95615ba806591723421809c154d72.webp","alt":"比特币短线急涨带动加密货币总市值重回 1.87 万亿美元行情配图"}]',
    '["比特币","加密货币","资本市场","金融科技"]',
    'zh',
    0,
    0,
    '2026-12-31T06:10:00.000Z',
    '2026-12-31T06:10:00.000Z'
  ),
  (
    'trend_20261231_0600_glassnode_week52_bitcoin_range_high_51k_spot_demand',
    'official_trends',
    'Glassnode 第 52 周链上报告：比特币试探 5.1 万美元后回踩，现货承接成关键'
      || char(10) || char(10)
      || '据 Glassnode Research 发布的 2026 年第 52 周链上周报显示，比特币价格在试探 5.1 万美元区间上沿阻力后回踩至 4.8 万美元附近震荡整固。链上筹码分布与交易所净流入数据表明，后续能否有效突破箱体，关键取决于真实现货买盘的持续承接力度。'
      || char(10) || char(10)
      || '深度观察：相较于传统股市季度财报滞后披露，链上数据分析（On-chain Analytics）通过实时追踪 UTXO 持仓成本带、长期持有者派发斜率与稳定币净铸造量，构建起高度透明的资金行为观测维度。随着机构研究框架日趋成熟，将链上微观结构指标与宏观利率流动性因子融合建模，正成为数字资产投研的主流工程实践。'
      || char(10) || char(10)
      || '讨论引导：在研判加密资产中期走势时，你更看重链上筹码成本与现货流向数据，还是美联储利率等传统宏观流动性指标？'
      || char(10) || char(10)
      || '#比特币 #加密货币 #金融科技 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Glassnode Research: https://research.glassnode.com/the-week-onchain-week-52-2026/',
    'https://storage.ghost.io/c/25/7e/257e6d23-09bb-4d1c-b3ed-16ff70eb3f9f/content/images/size/w1200/2026/12/cover-solid2-candles.png',
    '[{"url":"https://storage.ghost.io/c/25/7e/257e6d23-09bb-4d1c-b3ed-16ff70eb3f9f/content/images/size/w1200/2026/12/cover-solid2-candles.png","alt":"Glassnode 2026 第 52 周比特币链上数据与价格区间分析报告配图"}]',
    '["比特币","加密货币","金融科技","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-31T06:11:00.000Z',
    '2026-12-31T06:11:00.000Z'
  ),
  (
    'trend_20261231_0600_twse_retail_investors_drop_2_11m_liquidity_chill',
    'official_trends',
    '台股年末有交易人数较年内峰值骤减 211 万，散户高位套牢凸显交投降温'
      || char(10) || char(10)
      || '据 ETtoday財經雲 报道，最新交易统计显示，台湾股市年末实际参与交易人数较年内高点大幅减少约 211 万人。随着前期热门科技与权值板块步入高位震荡，部分追高散户选择被动锁仓观望，市场整体换手率与短线活跃度出现明显降温。'
      || char(10) || char(10)
      || '深度观察：散户活跃度大幅回落往往意味着市场定价权进一步向机构资金与量化程序集中，盘面风格也更容易从“情绪驱动普涨”切换为“盈利确定性分化”。对于券商零售交易平台而言，交投降温期恰恰暴露出单一佣金模式的周期脆弱性，加速向智能投顾、ETF 定期定额配置与跨市场资产托管转型已成为行业共识。'
      || char(10) || char(10)
      || '讨论引导：当市场成交活跃度明显回落、散户参与度降至低谷时，你认为这更偏向风险出清后的布局窗口，还是流动性进一步萎缩的前兆？'
      || char(10) || char(10)
      || '#资本市场 #科技股 #全球经济 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- ETtoday財經雲: https://finance.ettoday.net/news/3297669',
    'https://cdn2.ettoday.net/images/7500/e7500992.jpg',
    '[{"url":"https://cdn2.ettoday.net/images/7500/e7500992.jpg","alt":"台股年末有交易人数较峰值减少 211 万与散户交投降温新闻配图"}]',
    '["资本市场","科技股","全球经济","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-31T06:12:00.000Z',
    '2026-12-31T06:12:00.000Z'
  ),
  (
    'trend_20261231_0600_france_banks_2026_savings_interest_payout_schedule',
    'official_trends',
    '法国各大银行公布 2026 年度储蓄结息时间表，传统大行与数字银行清算效率对比凸显'
      || char(10) || char(10)
      || '据法国财经媒体 MoneyVox 报道，包括法国农业信贷银行（Crédit Agricole）、兴业银行（SG）、BoursoBank 及法国邮政银行在内的多家法国金融机构陆续公布 2026 年度储蓄账户（Livret）利息入账时间表，不同银行从元旦当日到 1 月初不等的入账时差引发储户广泛关注。'
      || char(10) || char(10)
      || '深度观察：年度集中结息看似只是常规金融业务，实则是检验银行核心账务系统现代化程度的年度大考。基于云原生分布式核心账本的纯数字银行能够近实时完成千万级账户批处理与并发记账，而仍运行传统大型机日终批处理（EOD Batch）的老牌银行往往需跨工作日分段入账，这直观映射出欧洲银行业核心系统重构的代际差距。'
      || char(10) || char(10)
      || '讨论引导：在日常存款与资金管理中，你会更看重纯数字银行的实时清算体验，还是传统大型银行的线下网点与综合信用背书？'
      || char(10) || char(10)
      || '#金融科技 #全球经济 #数字化转型 #金融安全'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- MoneyVox: https://www.moneyvox.fr/livret/actualites/111831/credit-agricole-sg-boursobank-banque-postale-quand-vos-interets-2026-seront-verses-sur-vos-livrets',
    'https://assets.moneyvox.fr/image/upload/f_jpg,q_85,c_fill,w_1600,ar_16:9/illustrations/20261221_171725_6.jpg',
    '[{"url":"https://assets.moneyvox.fr/image/upload/f_jpg,q_85,c_fill,w_1600,ar_16:9/illustrations/20261221_171725_6.jpg","alt":"法国各大银行 2026 年度储蓄账户结息时间表与清算效率对比配图"}]',
    '["金融科技","全球经济","数字化转型","金融安全"]',
    'zh',
    0,
    0,
    '2026-12-31T06:13:00.000Z',
    '2026-12-31T06:13:00.000Z'
  ),
  (
    'trend_20261231_0600_indonesia_stock_market_manipulation_enforcement_probe',
    'official_trends',
    '印尼监管与警方联合查处证券市场操纵案，新兴市场交易风控稽查再升级'
      || char(10) || char(10)
      || '据印尼权威媒体 Kompas.id 报道，印尼金融监管机构与警方近期强化跨部门协作，针对涉嫌证券价格操纵、异常对倒拉抬等违法交易行为启动刑事级联合执法调查，意在净化资本市场生态并修复海内外机构投资者的信心。'
      || char(10) || char(10)
      || '深度观察：新兴资本市场在流动性扩张阶段，往往容易滋生跨账户关联交易、高频幌骗挂单及小盘股坐庄操纵。单靠事后人工举报已难以应对复杂隐蔽的资金网，监管科技（RegTech）正加速引入图神经网络（GNN）关联账户穿透、毫秒级委托流异常检测与交易所—执法部门实时证据链互通，将事后追责前移为盘中预警拦截。'
      || char(10) || char(10)
      || '讨论引导：在打击股市操纵与异常交易方面，你认为更关键的是升级自动化盘中风控监测算法，还是大幅提高违法违规的刑事与罚没成本？'
      || char(10) || char(10)
      || '#资本市场 #金融安全 #全球经济 #数字政务'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Kompas.id: https://www.kompas.id/artikel/bagaimana-penindakan-hukum-terhadap-kasus-manipulasi-perdagangan-saham',
    'https://assetd.kompas.id/l6dXH9Z3kTpkJRFRTv8fE60gSrU=/1280x960/smart/filters:format(webp):quality(80)/https://cdn-dam.kompas.id/images/2026/12/30/82efe9c1f8ed6bebe366aa73b77e47da-WhatsApp_Image_2026_12_30_at_18.36.59.jpeg',
    '[{"url":"https://assetd.kompas.id/l6dXH9Z3kTpkJRFRTv8fE60gSrU=/1280x960/smart/filters:format(webp):quality(80)/https://cdn-dam.kompas.id/images/2026/12/30/82efe9c1f8ed6bebe366aa73b77e47da-WhatsApp_Image_2026_12_30_at_18.36.59.jpeg","alt":"印尼证券监管机构与警方联合查处股票市场操纵案新闻配图"}]',
    '["资本市场","金融安全","全球经济","数字政务"]',
    'zh',
    0,
    0,
    '2026-12-31T06:14:00.000Z',
    '2026-12-31T06:14:00.000Z'
  ),
  (
    'trend_20261231_0600_marvel_builds_official_mcu_lore_database_complexity',
    'official_trends',
    'MCU 设定过于庞杂，漫威影业搭建官方内部设定数据库辅助编剧追踪正史与时间线'
      || char(10) || char(10)
      || '据 Polygon.com 报道，由于漫威电影宇宙（MCU）横跨数十部院线电影、流媒体剧集及多元宇宙分支，角色关系与因果时间线已日趋庞杂，漫威影业正式搭建官方内部设定数据库（Lore Bible），供各项目编剧与制片团队实时检索核对正史设定。'
      || char(10) || char(10)
      || '深度观察：当超大型内容 IP 演化为多团队并行开发、跨媒介同步连载的“巨型单仓（Monorepo）”，仅靠资深制片人的大脑记忆必然出现设定冲突与“剧情 Bug”。影视工业引入结构化知识图谱与版本化设定库，本质上与软件工程中的 Schema 约束、依赖追踪和变更评审异曲同工，正在重塑好莱坞超大规模 IP 的工业化协作底座。'
      || char(10) || char(10)
      || '讨论引导：面对动辄横跨十几年的庞大电影宇宙，你认为官方设定数据库能彻底消除吃书和逻辑漏洞，还是说适度精简支线作品才是根本解法？'
      || char(10) || char(10)
      || '#影视工业 #内容生态 #软件工程 #数字化转型'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Polygon.com: https://www.polygon.com/marvel-cinematic-universe-complicated-canon-map-database-lore-bible/',
    'https://static0.polygonimages.com/wordpress/wp-content/uploads/2026/12/doomsday-poster.jpg?w=1600&h=900&fit=crop',
    '[{"url":"https://static0.polygonimages.com/wordpress/wp-content/uploads/2026/12/doomsday-poster.jpg?w=1600&h=900&fit=crop","alt":"漫威影业搭建官方 MCU 内部设定数据库与多元宇宙时间线新闻配图"}]',
    '["影视工业","内容生态","软件工程","数字化转型"]',
    'zh',
    0,
    0,
    '2026-12-31T06:15:00.000Z',
    '2026-12-31T06:15:00.000Z'
  ),
  (
    'trend_20261231_0600_disney_confirms_daredevil_born_again_s3_mcu_timeline',
    'official_trends',
    '迪士尼确认《夜魔侠：重生》第三季 MCU 时间线定位，衔接《复联：毁灭日》大事件'
      || char(10) || char(10)
      || '据 Murphy''s Multiverse 报道，迪士尼官方正式明确了剧集《夜魔侠：重生》（Daredevil: Born Again）第三季在漫威电影宇宙中的时间线坐标，确认其叙事节点将与院线重磅大事件《复仇者联盟：毁灭日》形成直接衔接，进一步强化剧影联动格局。'
      || char(10) || char(10)
      || '深度观察：流媒体平台在经历“广撒网高投入”阶段后，正回归以头部长青 IP 为轴心的精细化排播周期。通过将高口碑街头英雄剧集精准锚定在院线大片前后的时间线窗口，平台既能利用剧集长尾效应为院线预热导流，又能借院线热度反哺流媒体会员留存，最大化跨终端内容资产的复利回报。'
      || char(10) || char(10)
      || '讨论引导：你更喜欢剧集与院线电影紧密联动、互相埋下伏笔的叙事模式，还是希望流媒体剧集保持相对独立、降低观影门槛？'
      || char(10) || char(10)
      || '#流媒体 #影视工业 #内容生态 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Murphy''s Multiverse: https://www.murphysmultiverse.com/disney-confirms-daredevil-born-again-season-3-place-on-the-mcu-timeline/',
    'https://assets.murphysmultiverse.com/uploads/2026/03/OTK-201-01280_R-scaled.jpg',
    '[{"url":"https://assets.murphysmultiverse.com/uploads/2026/03/OTK-201-01280_R-scaled.jpg","alt":"迪士尼确认《夜魔侠：重生》第三季 MCU 时间线与剧影联动新闻配图"}]',
    '["流媒体","影视工业","内容生态","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-31T06:16:00.000Z',
    '2026-12-31T06:16:00.000Z'
  ),
  (
    'trend_20261231_0600_jr_hokkaido_blizzard_planned_train_suspensions_2027',
    'official_trends',
    '“数年一遇强暴风雪”来袭，JR 北海道宣布跨年至元旦大规模计划停运与减班'
      || char(10) || char(10)
      || '据日本 TBS NEWS DIG 报道，受“数年一遇”级别强冷空气与暴风雪天气影响，JR 北海道正式宣布于 12 月 31 日至 1 月 3 日期间实施大规模计划停运，并对札幌都市圈线路采取减班措施，提醒返乡与跨年旅客提前调整行程。'
      || char(10) || char(10)
      || '深度观察：近年来日本轨道交通在极端暴雪面前普遍从“尽力勉强维持运营”转向“提前 24 至 48 小时发布计划停运”，背后是一套以安全冗余优先的韧性调度逻辑。通过前置停运窗口，既能避免列车中途滞留雪原引发次生险情，也为道岔融雪设备检修、除雪机车编组作业与跨部门客流分流留出确定性时间。'
      || char(10) || char(10)
      || '讨论引导：面对极端暴雪或台风等灾害天气，你认为铁路部门提前一两天果断宣布“计划停运”，是否比临时视雪情逐趟延误取消更利于旅客避险？'
      || char(10) || char(10)
      || '#极端天气 #轨道交通 #应急响应 #公共安全'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- TBS NEWS DIG: https://newsdig.tbs.co.jp/articles/-/3190860',
    'https://newsdig.ismcdn.jp/mwimgs/6/2/1200w/img_6214350c3d72c0e3e3bef1dfc79f539480824.jpg',
    '[{"url":"https://newsdig.ismcdn.jp/mwimgs/6/2/1200w/img_6214350c3d72c0e3e3bef1dfc79f539480824.jpg","alt":"JR 北海道应对数年一遇强暴风雪宣布跨年计划停运与减班新闻配图"}]',
    '["极端天气","轨道交通","应急响应","公共安全"]',
    'zh',
    0,
    0,
    '2026-12-31T06:17:00.000Z',
    '2026-12-31T06:17:00.000Z'
  ),
  (
    'trend_20261231_0600_ireland_storm_eric_nye_snowfall_weather_alert',
    'official_trends',
    '风暴“埃里克”跨年夜携雨雪逼近爱尔兰，多地山地率先降雪并拉响出行预警'
      || char(10) || char(10)
      || '据《爱尔兰时报》（The Irish Times）报道，随着冬季风暴“埃里克”（Storm Eric）在跨年夜前夕逼近爱尔兰，全国多处高地与山峰已率先出现明显降雪，气象与交通部门同步发布强降雨、雨夹雪及道路结冰预警，呼吁民众警惕跨年夜间出行风险。'
      || char(10) || char(10)
      || '深度观察：大西洋温带气旋叠加低温冷槽形成的雨雪混杂天气，对欧洲岛国公路融冰调度与山区通信基站供电构成严峻考验。借助高时空分辨率数值预报与 AI 临近预报（Nowcasting）模型，气象机构正将预警粒度从“郡级粗放提示”细化至“重点路段与海拔分层告警”，为除雪车前置布防与电力抢修争取宝贵提前量。'
      || char(10) || char(10)
      || '讨论引导：在雨雪冰冻等复杂跨年天气里，你最依赖手机导航的实时路况预警、官方气象告警推送，还是本地交通广播信息？'
      || char(10) || char(10)
      || '#极端天气 #气候科技 #应急响应 #基础设施'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- The Irish Times: https://www.irishtimes.com/ireland/2026/12/30/snowfall-on-irish-peaks-ahead-of-risk-of-rain-and-snow-from-storm-eric-on-new-years-eve/',
    'https://www.irishtimes.com/resizer/v2/MIKB4CKYE6EZ3VWORSLJ4EXEUQ.jpg?smart=true&auth=b5e181283d8bcb074ac4d210de0c1d2aa5ed56189aaa105601eda377b6fd1312&width=1200&height=630',
    '[{"url":"https://www.irishtimes.com/resizer/v2/MIKB4CKYE6EZ3VWORSLJ4EXEUQ.jpg?smart=true&auth=b5e181283d8bcb074ac4d210de0c1d2aa5ed56189aaa105601eda377b6fd1312&width=1200&height=630","alt":"风暴埃里克跨年夜携雨雪逼近爱尔兰引发多地降雪与气象预警配图"}]',
    '["极端天气","气候科技","应急响应","基础设施"]',
    'zh',
    0,
    0,
    '2026-12-31T06:18:00.000Z',
    '2026-12-31T06:18:00.000Z'
  ),
  (
    'trend_20261231_0600_tucson_airport_two_f16_ground_collision_fire',
    'official_trends',
    '两架 F-16 战机在图森国际机场停机坪碰撞起火，军民合用机场地面防撞受关注'
      || char(10) || char(10)
      || '据 NBC News 报道，两架在美受训的 F-16 战斗机在亚利桑那州图森国际机场（Tucson International Airport）地面滑行与停机坪区域发生碰撞并引发火情，机场消防与应急救援力量迅速到场处置，事件再次引发外界对军民合用机场地面安全管控的广泛关注。'
      || char(10) || char(10)
      || '深度观察：相较于空中防撞系统（TCAS）的高度成熟，繁忙机场的停机坪、联络滑行道与军民合用过渡区长期是航空地面冲突的高发盲区。随着机场场面监视雷达（SMR）、多点定位系统（MLAT）以及基于毫米波与视觉融合的翼尖防撞告警方案逐步普及，如何打通军民塔台协同数据链并降低地面人工指挥疏漏，已成为提升航空基建安全韧性的重要工程方向。'
      || char(10) || char(10)
      || '讨论引导：对于军民合用或高密度国际枢纽机场，你认为提升地面滑行安全最有效的技术手段是自动化场面防撞告警，还是更严格的物理分区调度？'
      || char(10) || char(10)
      || '#航空出行 #公共安全 #应急响应 #基础设施'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- NBC News: https://www.nbcnews.com/news/us-news/2-taiwanese-military-jets-catch-fire-ground-tucson-international-rcna617048',
    'https://media-cldnry.s-nbcnews.com/image/upload/t_nbcnews-fp-1200-630,f_auto,q_auto:best/rockcms/2026-12/261230-jets-rs-d4b7f7.jpg',
    '[{"url":"https://media-cldnry.s-nbcnews.com/image/upload/t_nbcnews-fp-1200-630,f_auto,q_auto:best/rockcms/2026-12/261230-jets-rs-d4b7f7.jpg","alt":"两架 F-16 战机在图森国际机场地面碰撞起火与应急救援新闻配图"}]',
    '["航空出行","公共安全","应急响应","基础设施"]',
    'zh',
    0,
    0,
    '2026-12-31T06:19:00.000Z',
    '2026-12-31T06:19:00.000Z'
  ),
  (
    'trend_20261231_0600_dubai_nye_2027_smart_transit_metro_road_closures',
    'official_trends',
    '迪拜公布 2027 跨年夜全城分阶段封路与地铁连续运营方案，智慧疏散调度迎大考'
      || char(10) || char(10)
      || '据阿联酋媒体 The National 报道，为应对哈利法塔周边等核心地标的百万级跨年客流，迪拜道路与交通管理局（RTA）正式发布 2027 跨年夜全城交通保障方案，涵盖多条主干道分阶段动态封控、地铁红绿线超长连续不间断运营以及大规模免费接驳巴士调度。'
      || char(10) || char(10)
      || '深度观察：超大型国际都市跨年夜的瞬时客流密度往往突破日常通勤峰值数倍，核心挑战在于烟花散场后 90 分钟内的极限疏散吞吐。迪拜依托统一智能交通控制中心（EC3），将道路卡口信号配时、地铁无人驾驶加密发车间隔、接驳车动态热力调度与移动端实时引导深度耦合，是智慧城市多模态交通协同工程的典型样本。'
      || char(10) || char(10)
      || '讨论引导：在大城市跨年、演唱会等超大规模活动散场时，你觉得最提升体验的措施是地铁通宵加密运营，还是外围免费接驳巴士分流？'
      || char(10) || char(10)
      || '#轨道交通 #基础设施 #公共安全 #数字化转型'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- The National: https://www.thenationalnews.com/news/uae/2026/12/31/dubai-new-years-eve-guide-to-road-closures-metro-times-and-free-buses/',
    'https://www.thenationalnews.com/resizer/v2/FD2Z54G7ZFHSZGN63IBJBRSCMU?auth=5f0bafa29c3d7bca65311cb1ab6e049416d1bce7883b3a6f06440a72f709e445&smart=true&width=1200&height=630',
    '[{"url":"https://www.thenationalnews.com/resizer/v2/FD2Z54G7ZFHSZGN63IBJBRSCMU?auth=5f0bafa29c3d7bca65311cb1ab6e049416d1bce7883b3a6f06440a72f709e445&smart=true&width=1200&height=630","alt":"迪拜 2027 跨年夜分阶段封路与地铁连续运营交通保障方案配图"}]',
    '["轨道交通","基础设施","公共安全","数字化转型"]',
    'zh',
    0,
    0,
    '2026-12-31T06:20:00.000Z',
    '2026-12-31T06:20:00.000Z'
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
  'trend_20261231_0600_samsung_ces_2027_tv_sized_oled_odyssey_gaming_monitor',
  'trend_20261231_0600_ps_plus_january_2027_ghost_of_yotei_legends_kena',
  'trend_20261231_0600_germany_phoenix_contact_cyberattack_production_halt',
  'trend_20261231_0600_nz_police_servers_suspicious_activity_apps_offline',
  'trend_20261231_0600_line_dec31_phone_binding_deadline_account_deletion',
  'trend_20261231_0600_malaysia_mdac_digital_arrival_card_singapore_2027',
  'trend_20261231_0600_india_trai_2027_4g_5g_speed_disclosure_rules',
  'trend_20261231_0600_ai_discovers_hidden_nuclear_detonation_apollo_8_photo',
  'trend_20261231_0600_ai_creators_warn_about_unchecked_model_risks_2027',
  'trend_20261231_0600_bitcoin_surges_6_59_pct_crypto_market_cap_1_87t',
  'trend_20261231_0600_glassnode_week52_bitcoin_range_high_51k_spot_demand',
  'trend_20261231_0600_twse_retail_investors_drop_2_11m_liquidity_chill',
  'trend_20261231_0600_france_banks_2026_savings_interest_payout_schedule',
  'trend_20261231_0600_indonesia_stock_market_manipulation_enforcement_probe',
  'trend_20261231_0600_marvel_builds_official_mcu_lore_database_complexity',
  'trend_20261231_0600_disney_confirms_daredevil_born_again_s3_mcu_timeline',
  'trend_20261231_0600_jr_hokkaido_blizzard_planned_train_suspensions_2027',
  'trend_20261231_0600_ireland_storm_eric_nye_snowfall_weather_alert',
  'trend_20261231_0600_tucson_airport_two_f16_ground_collision_fire',
  'trend_20261231_0600_dubai_nye_2027_smart_transit_metro_road_closures'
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
    'tt_20261231_0600_samsung_ces_2027_tv_sized_oled_odyssey_gaming_monitor',
    '2026-12-31:US:samsung-ces-2027-tv-sized-oled-odyssey-gaming-monitor',
    'US',
    'samsung-ces-2027-tv-sized-oled-odyssey-gaming-monitor',
    'samsung is bringing a tv sized oled gaming monitor to ces',
    '三星',
    '2000+',
    2000,
    97,
    '[{"title":"Samsung is bringing a TV-sized OLED gaming monitor to CES","url":"https://www.engadget.com/2360357/samsung-is-bringing-a-tv-sized-oled-gaming-monitor-to-ces/","source":"Engadget","snippet":"三星将在 CES 2027 推出电视级大尺寸 OLED 与 57 英寸超宽屏 Odyssey 电竞显示器。"}]',
    'Engadget',
    'published',
    'trend_20261231_0600_samsung_ces_2027_tv_sized_oled_odyssey_gaming_monitor',
    '2026-12-31T06:01:00.000Z',
    '2026-12-31T06:01:00.000Z',
    '2026-12-31T06:01:00.000Z'
  ),
  (
    'tt_20261231_0600_ps_plus_january_2027_ghost_of_yotei_legends_kena',
    '2026-12-31:US:ps-plus-january-2027-ghost-of-yotei-legends-kena',
    'US',
    'ps-plus-january-2027-ghost-of-yotei-legends-kena',
    'playstation plus monthly games for january ghost of yotei legends kena',
    'PlayStation',
    '2000+',
    2000,
    96,
    '[{"title":"PlayStation Plus Monthly Games for January: Ghost of Yotei Legends, Kena: Bridge of Spirits, Party Animals, Tails of Iron 2","url":"https://blog.playstation.com/2026/12/30/playstation-plus-monthly-games-for-january-ghost-of-yotei-legends-kena-bridge-of-spirits-party-animals-tails-of-iron-2-whiskers-of-winter/","source":"PlayStation.Blog","snippet":"PlayStation Plus 2027 年 1 月会免阵容公布，《羊蹄山之魂：奇谭》领衔四款佳作将于 1 月 5 日起开放。"}]',
    'PlayStation.Blog',
    'published',
    'trend_20261231_0600_ps_plus_january_2027_ghost_of_yotei_legends_kena',
    '2026-12-31T06:02:00.000Z',
    '2026-12-31T06:02:00.000Z',
    '2026-12-31T06:02:00.000Z'
  ),
  (
    'tt_20261231_0600_germany_phoenix_contact_cyberattack_production_halt',
    '2026-12-31:DE:germany-phoenix-contact-cyberattack-production-halt',
    'DE',
    'germany-phoenix-contact-cyberattack-production-halt',
    'blomberg cyberangriff hacker phoenix contact production halt',
    '网络安全',
    '2000+',
    2000,
    98,
    '[{"title":"Cyberangriff auf Phoenix Contact in Blomberg: Daten gestohlen, Produktion steht still","url":"https://www1.wdr.de/nrw/ostwestfalen-lippe/kreis-lippe/blomberg-cyberangriff-hacker-phoenix-contact-100.html","source":"WDR","snippet":"德国工业自动化巨头菲尼克斯电气遭网络攻击，内部数据被盗且布隆贝格总部生产停摆。"}]',
    'WDR',
    'published',
    'trend_20261231_0600_germany_phoenix_contact_cyberattack_production_halt',
    '2026-12-31T06:03:00.000Z',
    '2026-12-31T06:03:00.000Z',
    '2026-12-31T06:03:00.000Z'
  ),
  (
    'tt_20261231_0600_nz_police_servers_suspicious_activity_apps_offline',
    '2026-12-31:NZ:nz-police-servers-suspicious-activity-apps-offline',
    'NZ',
    'nz-police-servers-suspicious-activity-apps-offline',
    'suspicious activity detected nz police servers applications taken offline',
    '网络安全',
    '1000+',
    1000,
    96,
    '[{"title":"Suspicious activity detected on NZ Police servers, applications taken offline","url":"https://www.stuff.co.nz/nz-news/361075845/suspicious-activity-detected-nz-police-servers-applications-taken-offline","source":"Stuff","snippet":"新西兰警方服务器检测到可疑活动，多项核心警务应用紧急下线排查。"}]',
    'Stuff',
    'published',
    'trend_20261231_0600_nz_police_servers_suspicious_activity_apps_offline',
    '2026-12-31T06:04:00.000Z',
    '2026-12-31T06:04:00.000Z',
    '2026-12-31T06:04:00.000Z'
  ),
  (
    'tt_20261231_0600_line_dec31_phone_binding_deadline_account_deletion',
    '2026-12-31:TW:line-dec31-phone-binding-deadline-account-deletion',
    'TW',
    'line-dec31-phone-binding-deadline-account-deletion',
    'line december 31 phone binding deadline facebook account deletion',
    '网络安全',
    '2000+',
    2000,
    95,
    '[{"title":"今天最後1天！LINE發布緊急通知 沒做1設定帳號秒被刪","url":"https://tw.news.yahoo.com/%E4%BB%8A%E5%A4%A9%E6%9C%80%E5%BE%8C1%E5%A4%A9-line%E7%99%BC%E5%B8%83-%E7%B7%8A%E6%80%A5%E9%80%9A%E7%9F%A5-%E6%B2%92%E5%81%9A1%E8%A8%AD%E5%AE%9A%E5%B8%B3%E8%99%9F%E7%A7%92%E8%A2%AB%E5%88%AA-013400984.html","source":"Yahoo新聞","snippet":"LINE 12 月 31 日账号绑定最后期限将至，仅绑 Facebook 未设手机号账号将被清理且无法恢复。"}]',
    'Yahoo新聞',
    'published',
    'trend_20261231_0600_line_dec31_phone_binding_deadline_account_deletion',
    '2026-12-31T06:05:00.000Z',
    '2026-12-31T06:05:00.000Z',
    '2026-12-31T06:05:00.000Z'
  ),
  (
    'tt_20261231_0600_malaysia_mdac_digital_arrival_card_singapore_2027',
    '2026-12-31:SG:malaysia-mdac-digital-arrival-card-singapore-2027',
    'SG',
    'malaysia-mdac-digital-arrival-card-singapore-2027',
    'singapore malaysia digital arrival card requirement mdac jan 1 2027',
    '新加坡',
    '1000+',
    1000,
    94,
    '[{"title":"Singaporeans need to fill up Malaysia Digital Arrival Card from Jan 1, 2027","url":"https://www.asiaone.com/singapore/singapore-malaysia-digital-arrival-card-requirement","source":"AsiaOne.com","snippet":"马来西亚 2027 元旦起取消新加坡旅客豁免，入境须强制填报 MDAC 数字入境卡。"}]',
    'AsiaOne.com',
    'published',
    'trend_20261231_0600_malaysia_mdac_digital_arrival_card_singapore_2027',
    '2026-12-31T06:06:00.000Z',
    '2026-12-31T06:06:00.000Z',
    '2026-12-31T06:06:00.000Z'
  ),
  (
    'tt_20261231_0600_india_trai_2027_4g_5g_speed_disclosure_rules',
    '2026-12-31:IN:india-trai-2027-4g-5g-speed-disclosure-rules',
    'IN',
    'india-trai-2027-4g-5g-speed-disclosure-rules',
    'mobile recharge new rules from january 1 2027 trai jio airtel vi',
    '基础设施',
    '2000+',
    2000,
    94,
    '[{"title":"Mobile recharge new rules from January 1, 2027: Check TRAI''s key changes for Jio, Airtel, Vi users","url":"https://www.jagranjosh.com/general-knowledge/mobile-recharge-new-rules-from-january-1-2027-check-trais-key-changes-for-jio-airtel-vi-users-will-prices-rise-1820015404-1","source":"Jagran Josh","snippet":"印度电信监管局 2027 元旦施行移动套餐透明化新规，运营商须分列 4G/5G 速率与精细覆盖地图。"}]',
    'Jagran Josh',
    'published',
    'trend_20261231_0600_india_trai_2027_4g_5g_speed_disclosure_rules',
    '2026-12-31T06:07:00.000Z',
    '2026-12-31T06:07:00.000Z',
    '2026-12-31T06:07:00.000Z'
  ),
  (
    'tt_20261231_0600_ai_discovers_hidden_nuclear_detonation_apollo_8_photo',
    '2026-12-31:ES:ai-discovers-hidden-nuclear-detonation-apollo-8-photo',
    'ES',
    'ai-discovers-hidden-nuclear-detonation-apollo-8-photo',
    'ia encuentra detonacion nuclear oculta plena vista apolo 8',
    '人工智能',
    '1000+',
    1000,
    96,
    '[{"title":"La IA encuentra una detonacion nuclear oculta a plena vista en una foto del Apolo 8","url":"https://www.abc.es/ciencia/ia-encuentra-detonacion-nuclear-oculta-plena-vista-20261230010758-nt.html","source":"ABC","snippet":"AI 计算机视觉重检 1968 年 NASA 阿波罗 8 号历史胶片，发现尘封 58 年的太空视角核爆闪光。"}]',
    'ABC',
    'published',
    'trend_20261231_0600_ai_discovers_hidden_nuclear_detonation_apollo_8_photo',
    '2026-12-31T06:08:00.000Z',
    '2026-12-31T06:08:00.000Z',
    '2026-12-31T06:08:00.000Z'
  ),
  (
    'tt_20261231_0600_ai_creators_warn_about_unchecked_model_risks_2027',
    '2026-12-31:SA:ai-creators-warn-about-unchecked-model-risks-2027',
    'SA',
    'ai-creators-warn-about-unchecked-model-risks-2027',
    'ai creators fear what they built unchecked model risks governance 2027',
    '人工智能',
    '1000+',
    1000,
    95,
    '[{"title":"Even the creators of artificial intelligence fear what they have built","url":"https://aawsat.com/%D9%81%D9%8A-%D8%A7%D9%84%D8%B9%D9%85%D9%82/%D8%AA%D8%AD%D9%82%D9%8A%D9%82%D8%A7%D8%AA-%D9%88%D9%82%D8%B6%D8%A7%D9%8A%D8%A7/5358500-%D8%AD%D8%AA%D9%89-%D8%B5%D8%A7%D9%86%D8%B9%D9%88-%D8%A7%D9%84%D8%B0%D9%83%D8%A7%D8%A1-%D8%A7%D9%84%D8%A7%D8%B5%D8%B7%D9%86%D8%A7%D8%B9%D9%8A-%D9%8A%D8%AE%D8%B4%D9%88%D9%86-%D9%85%D8%A7-%D8%B5%D9%86%D8%B9%D9%88%D9%87","source":"الشرق الأوسط","snippet":"前沿 AI 安全警钟再起，模型失控风险与全球治理权归属成为 2027 年核心议题。"}]',
    'الشرق الأوسط',
    'published',
    'trend_20261231_0600_ai_creators_warn_about_unchecked_model_risks_2027',
    '2026-12-31T06:09:00.000Z',
    '2026-12-31T06:09:00.000Z',
    '2026-12-31T06:09:00.000Z'
  ),
  (
    'tt_20261231_0600_bitcoin_surges_6_59_pct_crypto_market_cap_1_87t',
    '2026-12-31:KR:bitcoin-surges-6-59-pct-crypto-market-cap-1-87t',
    'KR',
    'bitcoin-surges-6-59-pct-crypto-market-cap-1-87t',
    'bitcoin surges 6 59 percent crypto market cap 1 87 trillion short liquidations',
    '比特币',
    '2000+',
    2000,
    96,
    '[{"title":"Bitcoin surges 6.59% as global crypto market cap rebounds to $1.87 trillion","url":"https://www.tokenpost.com/news/investing/84518","source":"TOKENPOST","snippet":"比特币短线急涨 6.59% 带动加密总市值重回 1.87 万亿美元，多家交易所空头集中清算。"}]',
    'TOKENPOST',
    'published',
    'trend_20261231_0600_bitcoin_surges_6_59_pct_crypto_market_cap_1_87t',
    '2026-12-31T06:10:00.000Z',
    '2026-12-31T06:10:00.000Z',
    '2026-12-31T06:10:00.000Z'
  ),
  (
    'tt_20261231_0600_glassnode_week52_bitcoin_range_high_51k_spot_demand',
    '2026-12-31:US:glassnode-week52-bitcoin-range-high-51k-spot-demand',
    'US',
    'glassnode-week52-bitcoin-range-high-51k-spot-demand',
    'the week onchain week 52 2026 bitcoin 51k 48k spot demand',
    '比特币',
    '1000+',
    1000,
    95,
    '[{"title":"The Week On-Chain: Week 52, 2026","url":"https://research.glassnode.com/the-week-onchain-week-52-2026/","source":"Glassnode Research","snippet":"Glassnode 2026 第 52 周链上报告显示比特币试探 5.1 万美元阻力后回踩 4.8 万美元，现货承接成破局关键。"}]',
    'Glassnode Research',
    'published',
    'trend_20261231_0600_glassnode_week52_bitcoin_range_high_51k_spot_demand',
    '2026-12-31T06:11:00.000Z',
    '2026-12-31T06:11:00.000Z',
    '2026-12-31T06:11:00.000Z'
  ),
  (
    'tt_20261231_0600_twse_retail_investors_drop_2_11m_liquidity_chill',
    '2026-12-31:TW:twse-retail-investors-drop-2-11m-liquidity-chill',
    'TW',
    'twse-retail-investors-drop-2-11m-liquidity-chill',
    'twse retail investors drop 2 11 million liquidity chill year end',
    '资本市场',
    '1000+',
    1000,
    93,
    '[{"title":"台股年末有交易人數較年內峰值驟減211萬 散戶高位套牢交投降溫","url":"https://finance.ettoday.net/news/3297669","source":"ETtoday財經雲","snippet":"台股年末有交易人数较年内峰值骤减 211 万，散户高位套牢凸显市场交投降温。"}]',
    'ETtoday財經雲',
    'published',
    'trend_20261231_0600_twse_retail_investors_drop_2_11m_liquidity_chill',
    '2026-12-31T06:12:00.000Z',
    '2026-12-31T06:12:00.000Z',
    '2026-12-31T06:12:00.000Z'
  ),
  (
    'tt_20261231_0600_france_banks_2026_savings_interest_payout_schedule',
    '2026-12-31:FR:france-banks-2026-savings-interest-payout-schedule',
    'FR',
    'france-banks-2026-savings-interest-payout-schedule',
    'credit agricole sg boursobank banque postale interets 2026 livrets',
    '金融科技',
    '1000+',
    1000,
    93,
    '[{"title":"Credit Agricole, SG, BoursoBank, Banque Postale : quand vos interets 2026 seront verses sur vos livrets","url":"https://www.moneyvox.fr/livret/actualites/111831/credit-agricole-sg-boursobank-banque-postale-quand-vos-interets-2026-seront-verses-sur-vos-livrets","source":"MoneyVox","snippet":"法国各大银行公布 2026 年度储蓄账户结息时间表，传统大行与纯数字银行清算效率对比凸显。"}]',
    'MoneyVox',
    'published',
    'trend_20261231_0600_france_banks_2026_savings_interest_payout_schedule',
    '2026-12-31T06:13:00.000Z',
    '2026-12-31T06:13:00.000Z',
    '2026-12-31T06:13:00.000Z'
  ),
  (
    'tt_20261231_0600_indonesia_stock_market_manipulation_enforcement_probe',
    '2026-12-31:ID:indonesia-stock-market-manipulation-enforcement-probe',
    'ID',
    'indonesia-stock-market-manipulation-enforcement-probe',
    'penindakan hukum kasus manipulasi perdagangan saham indonesia',
    '资本市场',
    '1000+',
    1000,
    93,
    '[{"title":"Bagaimana Penindakan Hukum terhadap Kasus Manipulasi Perdagangan Saham","url":"https://www.kompas.id/artikel/bagaimana-penindakan-hukum-terhadap-kasus-manipulasi-perdagangan-saham","source":"Kompas.id","snippet":"印尼监管与警方联合强力查处证券市场操纵案，新兴市场交易风控稽查再升级。"}]',
    'Kompas.id',
    'published',
    'trend_20261231_0600_indonesia_stock_market_manipulation_enforcement_probe',
    '2026-12-31T06:14:00.000Z',
    '2026-12-31T06:14:00.000Z',
    '2026-12-31T06:14:00.000Z'
  ),
  (
    'tt_20261231_0600_marvel_builds_official_mcu_lore_database_complexity',
    '2026-12-31:US:marvel-builds-official-mcu-lore-database-complexity',
    'US',
    'marvel-builds-official-mcu-lore-database-complexity',
    'marvel cinematic universe complicated canon map database lore bible',
    '影视工业',
    '1000+',
    1000,
    94,
    '[{"title":"Marvel built an official internal lore database to keep track of the MCU''s complicated canon","url":"https://www.polygon.com/marvel-cinematic-universe-complicated-canon-map-database-lore-bible/","source":"Polygon.com","snippet":"MCU 宇宙设定过于庞杂，漫威影业正式搭建官方内部设定数据库辅助编剧追踪正史与时间线。"}]',
    'Polygon.com',
    'published',
    'trend_20261231_0600_marvel_builds_official_mcu_lore_database_complexity',
    '2026-12-31T06:15:00.000Z',
    '2026-12-31T06:15:00.000Z',
    '2026-12-31T06:15:00.000Z'
  ),
  (
    'tt_20261231_0600_disney_confirms_daredevil_born_again_s3_mcu_timeline',
    '2026-12-31:US:disney-confirms-daredevil-born-again-s3-mcu-timeline',
    'US',
    'disney-confirms-daredevil-born-again-s3-mcu-timeline',
    'disney confirms daredevil born again season 3 place on the mcu timeline',
    '流媒体',
    '1000+',
    1000,
    92,
    '[{"title":"Disney Confirms Daredevil: Born Again Season 3''s Place on the MCU Timeline","url":"https://www.murphysmultiverse.com/disney-confirms-daredevil-born-again-season-3-place-on-the-mcu-timeline/","source":"Murphy''s Multiverse","snippet":"迪士尼官方确认《夜魔侠：重生》第三季时间线定位，衔接《复联：毁灭日》大事件。"}]',
    'Murphy''s Multiverse',
    'published',
    'trend_20261231_0600_disney_confirms_daredevil_born_again_s3_mcu_timeline',
    '2026-12-31T06:16:00.000Z',
    '2026-12-31T06:16:00.000Z',
    '2026-12-31T06:16:00.000Z'
  ),
  (
    'tt_20261231_0600_jr_hokkaido_blizzard_planned_train_suspensions_2027',
    '2026-12-31:JP:jr-hokkaido-blizzard-planned-train-suspensions-2027',
    'JP',
    'jr-hokkaido-blizzard-planned-train-suspensions-2027',
    'jr hokkaido blizzard planned train suspensions dec 31 jan 3 sapporo',
    '极端天气',
    '2000+',
    2000,
    95,
    '[{"title":"JR北海道 数年に一度の猛吹雪見込みで12月31日から1月3日まで大規模計画運休へ","url":"https://newsdig.tbs.co.jp/articles/-/3190860","source":"TBS NEWS DIG","snippet":"数年一遇强暴风雪来袭，JR 北海道宣布 12 月 31 日至 1 月 3 日大规模计划停运与札幌圈减班。"}]',
    'TBS NEWS DIG',
    'published',
    'trend_20261231_0600_jr_hokkaido_blizzard_planned_train_suspensions_2027',
    '2026-12-31T06:17:00.000Z',
    '2026-12-31T06:17:00.000Z',
    '2026-12-31T06:17:00.000Z'
  ),
  (
    'tt_20261231_0600_ireland_storm_eric_nye_snowfall_weather_alert',
    '2026-12-31:IE:ireland-storm-eric-nye-snowfall-weather-alert',
    'IE',
    'ireland-storm-eric-nye-snowfall-weather-alert',
    'snowfall on irish peaks storm eric new years eve rain and snow',
    '极端天气',
    '1000+',
    1000,
    93,
    '[{"title":"Snowfall on Irish peaks ahead of risk of rain and snow from Storm Eric on New Year''s Eve","url":"https://www.irishtimes.com/ireland/2026/12/30/snowfall-on-irish-peaks-ahead-of-risk-of-rain-and-snow-from-storm-eric-on-new-years-eve/","source":"The Irish Times","snippet":"风暴埃里克跨年夜携雨雪逼近爱尔兰，多地山地率先降雪并拉响气象与出行预警。"}]',
    'The Irish Times',
    'published',
    'trend_20261231_0600_ireland_storm_eric_nye_snowfall_weather_alert',
    '2026-12-31T06:18:00.000Z',
    '2026-12-31T06:18:00.000Z',
    '2026-12-31T06:18:00.000Z'
  ),
  (
    'tt_20261231_0600_tucson_airport_two_f16_ground_collision_fire',
    '2026-12-31:US:tucson-airport-two-f16-ground-collision-fire',
    'US',
    'tucson-airport-two-f16-ground-collision-fire',
    'two military jets f16 catch fire ground tucson international airport',
    '航空出行',
    '2000+',
    2000,
    95,
    '[{"title":"2 military jets catch fire on the ground at Tucson International Airport","url":"https://www.nbcnews.com/news/us-news/2-taiwanese-military-jets-catch-fire-ground-tucson-international-rcna617048","source":"NBC News","snippet":"两架驻美受训 F-16 战机在图森国际机场停机坪碰撞起火，军民合用机场地面防碰撞安全受关注。"}]',
    'NBC News',
    'published',
    'trend_20261231_0600_tucson_airport_two_f16_ground_collision_fire',
    '2026-12-31T06:19:00.000Z',
    '2026-12-31T06:19:00.000Z',
    '2026-12-31T06:19:00.000Z'
  ),
  (
    'tt_20261231_0600_dubai_nye_2027_smart_transit_metro_road_closures',
    '2026-12-31:AE:dubai-nye-2027-smart-transit-metro-road-closures',
    'AE',
    'dubai-nye-2027-smart-transit-metro-road-closures',
    'dubai new years eve guide to road closures metro times and free buses',
    '轨道交通',
    '1000+',
    1000,
    94,
    '[{"title":"Dubai New Year''s Eve guide to road closures, Metro times and free buses","url":"https://www.thenationalnews.com/news/uae/2026/12/31/dubai-new-years-eve-guide-to-road-closures-metro-times-and-free-buses/","source":"The National","snippet":"迪拜公布 2027 跨年夜全城分阶段封路与地铁连续运营方案，智慧城市大客流疏散调度迎大考。"}]',
    'The National',
    'published',
    'trend_20261231_0600_dubai_nye_2027_smart_transit_metro_road_closures',
    '2026-12-31T06:20:00.000Z',
    '2026-12-31T06:20:00.000Z',
    '2026-12-31T06:20:00.000Z'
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
