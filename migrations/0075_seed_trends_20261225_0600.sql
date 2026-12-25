-- Idempotent seed migration for 2026-12-25 06:00 UTC batch of 20 AI-polished Chinese trend posts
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
    'trend_20261225_0600_toyota_solid_state_battery_production',
    'official_trends',
    '2027-2028 装车时间表不变！丰田正式启动全固态电池量产筹备，电动化终极路线进入工艺攻坚期'
      || char(10) || char(10)
      || '据 CNET Japan 报道，丰田汽车宣布正式启动电动汽车用全固态电池的量产准备工作，目前团队正全力推进量产产线的工艺设计与设备验证，并重申 2027 至 2028 年实现装车商用的既定时间表「按计划推进」。'
      || char(10) || char(10)
      || '深度观察：全固态电池从实验室样品走向规模化装车，真正的「死亡之谷」从来不在电芯能量密度指标，而在制造工艺与成本曲线。硫化物固态电解质对环境湿度极度敏感，叠片加压精度、固-固界面接触阻抗控制以及极片卷绕良率都会直接决定单瓦时成本。丰田联合上游材料商提前切入量产工艺设计，本质上是在抢占下一代动力电池的制造工程标准；不过在 2027-2028 年节点，半固态与高镍/磷酸锰铁锂快充体系仍将高速迭代，全固态电池大概率先从高端旗舰车型切入，再逐步向下渗透。'
      || char(10) || char(10)
      || '讨论引导：如果全固态电池如期在 2027-2028 年实现首批装车，你认为它最先颠覆的是超长续航体验、10 分钟极速补能，还是电动车在极端低温下的可靠性？'
      || char(10) || char(10)
      || '#新能源汽车 #汽车产业 #硬科技 #绿色能源'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- CNET Japan: https://japan.cnet.com/article/35256888/',
    'https://japan.cnet.com/storage/2026/12/23/d153eb790c2203e53eb0527c8b217056/large.jpg',
    '[{"url":"https://japan.cnet.com/storage/2026/12/23/d153eb790c2203e53eb0527c8b217056/large.jpg","alt":"丰田汽车启动电动汽车用全固态电池量产准备工作配图"}]',
    '["新能源汽车","汽车产业","硬科技","绿色能源"]',
    'zh',
    0,
    0,
    '2026-12-25T06:01:00.000Z',
    '2026-12-25T06:01:00.000Z'
  ),
  (
    'trend_20261225_0600_spacex_starlink_ukraine_speed_limit',
    'official_trends',
    'SpaceX 证实刻意限制乌克兰部分 Starlink 速率：「防止滥用」背后的商业卫星治理难题'
      || char(10) || char(10)
      || '据 The Verge 报道，SpaceX 近日正式证实，出于防止 Starlink 卫星终端被用于无人机控制等非授权用途的考量，公司刻意对乌克兰地区部分终端实施了传输速率限制，并同步调整了相关服务套餐与接入策略。'
      || char(10) || char(10)
      || '深度观察：低轨卫星宽带正从民用应急通信演变为地缘冲突中的关键基础设施，这也把商业航天公司推上了前所未有的治理与合规风口。从网络架构看，SpaceX 能够基于地理围栏、终端遥测与速度/海拔特征动态下发 QoS 限速或阻断策略，展现出极强的软件定义卫星网络控制力；但与此同时，单一商业实体掌握区域性通信带宽的「开关权」，也引发了各国政府对主权通信冗余、军民两用边界与多星座互备架构的深刻反思。'
      || char(10) || char(10)
      || '讨论引导：当商业低轨卫星成为关键区域的通信生命线，你认为服务商以「防止滥用」为由动态限速是合理的合规自保，还是暴露了单一商业基础设施的过度集中风险？'
      || char(10) || char(10)
      || '#SpaceX #商业航天 #无人机 #网络安全'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- The Verge: https://www.theverge.com/news/1062395/spacex-starlink-ukraine-slowdown',
    'https://platform.theverge.com/wp-content/uploads/sites/2/2025/05/STKB355_SPACEX_C.jpg?quality=90&strip=all&crop=0%2C9.9676601489831%2C100%2C80.064679702034&w=1200',
    '[{"url":"https://platform.theverge.com/wp-content/uploads/sites/2/2025/05/STKB355_SPACEX_C.jpg?quality=90&strip=all&crop=0%2C9.9676601489831%2C100%2C80.064679702034&w=1200","alt":"SpaceX 证实刻意限制乌克兰部分 Starlink 终端传输速率配图"}]',
    '["SpaceX","商业航天","无人机","网络安全"]',
    'zh',
    0,
    0,
    '2026-12-25T06:02:00.000Z',
    '2026-12-25T06:02:00.000Z'
  ),
  (
    'trend_20261225_0600_tesla_cybercab_29990_investor_wakeup',
    'official_trends',
    '29,990 美元 Cybercab 成华尔街试金石！特斯拉无人出租车 2027 产线节奏或引发资本市场重估'
      || char(10) || char(10)
      || '据 Yahoo Finance 报道，围绕马斯克提出的 29,990 美元 Tesla Cybercab 无人驾驶出租车及 2027 年工厂下线节奏，市场分析指出，极致的整车成本控制与无方向盘纯视觉自动驾驶的规模化落地，将成为资本市场重新评估特斯拉估值的关键检验点。'
      || char(10) || char(10)
      || '深度观察：将无方向盘、无踏板的 Robotaxi 整车售价压到 3 万美元以内，考验的不只是「开箱工艺（Unboxed Process）」等制造降本能力，更在于纯视觉端到端神经网络能否跨过无安全员商业运营的法规与长尾安全门槛。相比依赖多激光雷达与高精地图的竞品，特斯拉选择了硬件 BOM 极致精简、算力与数据闭环重投入的路线；一旦 2027 年交付或监管审批出现延期，市场对其「从车企转向 AI 与出行平台」的溢价叙事将直接面临重估压力。'
      || char(10) || char(10)
      || '讨论引导：29,990 美元的无人驾驶 Cybercab 如果真能在 2027 年量产落地，你认为最大的不确定性在纯视觉自动驾驶的长尾安全性、各地法规牌照，还是产能爬坡？'
      || char(10) || char(10)
      || '#特斯拉 #自动驾驶 #新能源汽车 #资本市场'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Yahoo Finance: https://finance.yahoo.com/markets/stocks/article/elon-musks-29990-tesla-cybercab-could-be-a-wake-up-call-for-investors-150000284.html',
    'https://s.yimg.com/lo/mysterio/api/ac43a14fdc126badb27795da939bcc11cd2360d724ef8e91e1aaa77b631216fc/lightyear_networkapi/resizefill_w1200%3Bquality_80%3Bformat_webp/https%3A%2F%2Fd29szjachogqwa.cloudfront.net%2Fimages%2F2026-12%2Fffd6985f-91e3-48cc-95b6-a1616a3e741d',
    '[{"url":"https://s.yimg.com/lo/mysterio/api/ac43a14fdc126badb27795da939bcc11cd2360d724ef8e91e1aaa77b631216fc/lightyear_networkapi/resizefill_w1200%3Bquality_80%3Bformat_webp/https%3A%2F%2Fd29szjachogqwa.cloudfront.net%2Fimages%2F2026-12%2Fffd6985f-91e3-48cc-95b6-a1616a3e741d","alt":"马斯克与 29990 美元特斯拉 Cybercab 无人出租车估值分析配图"}]',
    '["特斯拉","自动驾驶","新能源汽车","资本市场"]',
    'zh',
    0,
    0,
    '2026-12-25T06:03:00.000Z',
    '2026-12-25T06:03:00.000Z'
  ),
  (
    'trend_20261225_0600_renesas_atom_humanoid_robot_chips',
    'official_trends',
    '进军具身智能底座！瑞萨电子携手东京新创 Atom 研发人形机器人专用芯片，瞄准半导体产线落地'
      || char(10) || char(10)
      || '据 TechNews 报道，日本半导体大厂瑞萨电子（Renesas）宣布与东京机器人新创公司 Atom 签署合作备忘录（MOU），双方将联合研发面向人形机器人的专用芯片方案，并探索在半导体制造产线中率先导入人形机器人执行协同作业。'
      || char(10) || char(10)
      || '深度观察：人形机器人要走出演示舞台进入工业现场，底层芯片架构正迎来从「通用 GPU 硬堆」向「大小脑异构协同」的分化。视觉语言规划（大脑）固然需要高算力 AI 加速，但全身数十个关节的毫秒级力矩控制、多模态触觉融合与功能安全监控（小脑）同样极度考验实时 MCU/SoC 的确定性延迟与能效比。瑞萨将车规级高可靠实时控制与电源管理积累切入机器人专用芯片，并直接以高洁净度、强规范化的半导体晶圆厂作为首批验证场景，为日系芯片与具身智能结合开辟了极具落地价值的切口。'
      || char(10) || char(10)
      || '讨论引导：在人形机器人的芯片赛道中，你更看好云边通用的大算力 AI 芯片平台，还是像瑞萨这样深耕实时控制与功能安全的专用异构芯片方案？'
      || char(10) || char(10)
      || '#机器人 #半导体 #AI芯片 #硬科技'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- TechNews: https://technews.tw/2026/12/25/renesas-and-robotics-startup-atom-agree-to-develop-humanoid-robot-chips/',
    'https://img.technews.tw/wp-content/uploads/2026/12/25100615/renesas-atom-pr-photo-ja.jpg',
    '[{"url":"https://img.technews.tw/wp-content/uploads/2026/12/25100615/renesas-atom-pr-photo-ja.jpg","alt":"瑞萨电子与东京新创 Atom 合作研发人形机器人专用芯片签约配图"}]',
    '["机器人","半导体","AI芯片","硬科技"]',
    'zh',
    0,
    0,
    '2026-12-25T06:04:00.000Z',
    '2026-12-25T06:04:00.000Z'
  ),
  (
    'trend_20261225_0600_google_messages_remove_sms_only_toggle',
    'official_trends',
    '彻底告别传统短信开关！Google 信息弹出官方警讯，「仅发送 SMS/MMS」切换选项即将下线'
      || char(10) || char(10)
      || '据 TechNews 报道，Google 信息（Google Messages）近日开始向用户弹出官方提示，宣布单个对话设置中的「仅发送 SMS 和 MMS 短信」切换开关即将被移除，标志着 Android 原生通信生态进一步把 RCS 确立为不可逆转的默认标准。'
      || char(10) || char(10)
      || '深度观察：这看似是一次微小的设置项精简，实则是通信协议演进中经典的「双轨维护成本收口」。长期以来，客户端同时维护 RCS 与手动降级 SMS 两套状态机，极易在跨运营商漫游、弱网重试与端到端加密协商中产生消息乱序或送达状态错乱。随着主流移动操作系统全面打通 RCS 互通，Google 移除单对话强切 SMS 开关有助于统一传输协议栈、提升富媒体与加密覆盖率；但产品设计上仍需做好自动无感回退策略，避免在信号极差的边缘场景下影响紧急文本的可靠触达。'
      || char(10) || char(10)
      || '讨论引导：平时收到或发送系统短信时，你更看重 RCS 带来的高清图片、已读回执与端到端加密，还是希望保留手动强制切回传统 SMS 短信的控制权？'
      || char(10) || char(10)
      || '#Google #智能手机 #软件工程 #产品设计'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- TechNews: https://technews.tw/2026/12/25/google-messages-warns-users-that-only-send-sms-toggle-is-going-away/',
    'https://img.technews.tw/wp-content/uploads/2026/12/22172257/Google-Messages1.png',
    '[{"url":"https://img.technews.tw/wp-content/uploads/2026/12/22172257/Google-Messages1.png","alt":"Google 信息官方提示将移除仅发送 SMS 短信切换选项配图"}]',
    '["Google","智能手机","软件工程","产品设计"]',
    'zh',
    0,
    0,
    '2026-12-25T06:05:00.000Z',
    '2026-12-25T06:05:00.000Z'
  ),
  (
    'trend_20261225_0600_iss_cooling_pump_christmas_spacewalk',
    'official_trends',
    '平安夜硬核在轨抢修！国际空间站冷却泵突现故障，两名宇航员完成逾 6 小时太空漫步'
      || char(10) || char(10)
      || '据 TechNews 报道，国际空间站（ISS）热控系统冷却泵日前出现故障，加拿大宇航员 Joshua Kutryk 与 NASA 宇航员 Anil Menon 在平安夜身穿舱外航天服出舱，历时超过 6 小时顺利完成首阶段舱外太空漫步，为热控散热回路的全面修复奠定基础。'
      || char(10) || char(10)
      || '深度观察：在近地轨道的真空极端温差环境下，热控冷却回路与电力系统一样属于空间站的「零容忍核心基础设施」——一旦散热能力受限，舱内科学机柜、生命保障与航电设备就必须被迫降载关机。国际空间站之所以能在超期服役二十余年后依然顶住关键部件老化，核心在于设计之初确立的「双冗余独立回路 + 在轨可更换单元（ORU）」高可用架构，配合地面控制中心严密的故障隔离与应急响应预案。这种为可维护性与容错冗余留足余量的工程设计，正是面向下一代商业空间站最宝贵的遗产。'
      || char(10) || char(10)
      || '讨论引导：随着国际空间站步入服役尾声、商业空间站陆续提上日程，你认为未来轨道基础设施的运维应该更依赖宇航员出舱维修，还是彻底转向模块化机械臂自动换件？'
      || char(10) || char(10)
      || '#商业航天 #基础设施 #高可用架构 #应急响应'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- TechNews: https://technews.tw/2026/12/25/astronauts-complete-first-spacewalk-for-thermal-repairs/',
    'https://img.technews.tw/wp-content/uploads/2026/12/25112551/Astronauts-Complete-First-Spacewalk-for-Thermal-Repairs.jpg',
    '[{"url":"https://img.technews.tw/wp-content/uploads/2026/12/25112551/Astronauts-Complete-First-Spacewalk-for-Thermal-Repairs.jpg","alt":"宇航员在平安夜执行国际空间站热控冷却泵舱外修复太空漫步配图"}]',
    '["商业航天","基础设施","高可用架构","应急响应"]',
    'zh',
    0,
    0,
    '2026-12-25T06:06:00.000Z',
    '2026-12-25T06:06:00.000Z'
  ),
  (
    'trend_20261225_0600_sony_cfi_zct3_controller_ps6_rumor',
    'official_trends',
    'PS6 世代脚步近了？Sony 神秘新款手柄 CFI-ZCT3 现身 FCC 数据库，保密期直指 2027 年 6 月'
      || char(10) || char(10)
      || '据 unwire.hk 报道，一款型号为 CFI-ZCT3 的 Sony 全新无线游戏手柄近日现身美国 FCC 认证数据库，其外部照片与说明书保密期限标注将于 2027 年 6 月 20 日解封。由于命名延续 DualSense 的 CFI-ZCT 序列，迅速引发玩家社区对 PS6 世代主机发布窗口的热烈猜想。'
      || char(10) || char(10)
      || '深度观察：按照消费电子与主机硬件的研发惯例，FCC 无线射频认证往往出现在工程机定型与量产前夕，但也并不必然等同于全新世代主机同步登场——在 DualSense 历经 CFI-ZCT1 与小改款周期后，CFI-ZCT3 既可能是面向 PS5 生命后期优化电池续航、霍尔摇杆防漂移或低功耗蓝牙的新版手柄，也可能承担跨世代兼容 PS6 的先行外设角色。不过保密解封日期落在 2027 年夏季节点，确实高度吻合业内对索尼七年一代主机换代节奏的普遍预期。'
      || char(10) || char(10)
      || '讨论引导：如果 Sony 推出新一代 PlayStation 手柄，你最希望优先升级的是根治摇杆漂移、翻倍电池续航，还是进一步强化触觉反馈与自适应扳机？'
      || char(10) || char(10)
      || '#PlayStation #主机游戏 #消费电子 #游戏IP'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- unwire.hk: https://unwire.hk/2026/12/25/sony-cfi-zct3-controller-fcc-ps6-speculation/game-channel/',
    'https://cdn.unwire.hk/wp-content/uploads/2026/12/fb_sony-cfi-zct3-controller-fcc-ps6-speculation.png',
    '[{"url":"https://cdn.unwire.hk/wp-content/uploads/2026/12/fb_sony-cfi-zct3-controller-fcc-ps6-speculation.png","alt":"Sony 神秘新款无线手柄 CFI-ZCT3 现身 FCC 数据库引发 PS6 猜想配图"}]',
    '["PlayStation","主机游戏","消费电子","游戏IP"]',
    'zh',
    0,
    0,
    '2026-12-25T06:07:00.000Z',
    '2026-12-25T06:07:00.000Z'
  ),
  (
    'trend_20261225_0600_nasa_moonfall_lunar_drone_prototype',
    'official_trends',
    '没有空气也能飞！NASA MoonFall 月球无人机启动原型机制造，拟靠 6 台火箭引擎在月球南极跳跃起降'
      || char(10) || char(10)
      || '据 unwire.hk 报道，NASA 旗下的 MoonFall 月球无人机项目正式迈入原型机制造与飞控软件测试阶段。该项目计划在 2028 年底前向月球南极投送 3 架飞行器，依托 6 台小型火箭引擎的推力控制，在单个月昼周期内完成多达 4 次短距跳跃飞行与陨石坑勘探。'
      || char(10) || char(10)
      || '深度观察：与火星上还能靠稀薄大气驱动旋翼的「机智号」不同，月球几乎处于超高真空环境，任何螺旋桨都完全失效，因此「火箭推进式跳跃飞行器（Hopper）」成为跨越月表陡峭陨石坑与永久阴影区的最优解。但工程挑战极其硬核：低重力叠加无空气阻尼，意味着姿态稳定完全依赖多台微型推力器的毫秒级闭环节流与视觉惯性导航融合，同时还要抵御喷流扬起的尖锐静电月尘对光学传感器的遮蔽。一旦验证成功，这种多机协同跳跃探测范式将极大拓宽月球水冰资源勘查半径。'
      || char(10) || char(10)
      || '讨论引导：相比传统轮式月球车，靠火箭引擎跳跃起降的月球无人机可以轻松翻越峭壁直达永久阴影区。你觉得未来深空探测会全面走向「飞行/跳跃集群」吗？'
      || char(10) || char(10)
      || '#商业航天 #无人机 #机器人 #硬科技'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- unwire.hk: https://unwire.hk/2026/12/25/nasa-moonfall-lunar-drones/fun-tech/',
    'https://cdn.unwire.hk/wp-content/uploads/2026/12/fb_nasa-moonfall-lunar-drones.png',
    '[{"url":"https://cdn.unwire.hk/wp-content/uploads/2026/12/fb_nasa-moonfall-lunar-drones.png","alt":"NASA MoonFall 月球无人机原型机依托 6 台火箭引擎跳跃起降概念配图"}]',
    '["商业航天","无人机","机器人","硬科技"]',
    'zh',
    0,
    0,
    '2026-12-25T06:08:00.000Z',
    '2026-12-25T06:08:00.000Z'
  ),
  (
    'trend_20261225_0600_xbox_series_s_modded_handheld_gta6',
    'official_trends',
    '极客爆改 Xbox Series S 变身掌机！塞进 7 寸 AMOLED 与双 SSD，作者估算玩 GTA 6 续航约 1 小时'
      || char(10) || char(10)
      || '据 unwire.hk 报道，硬件极客近日展示了一台由 Xbox Series S 主板魔改而成的掌机「Xbox Series P」。机身集成了 7 英寸 1080p AMOLED 显示屏与双 NVMe SSD 扩展，不含手柄重量控制在约 870 克，作者估算在内置电池供电下运行《GTA 6》这类高负载大作可坚持约 1 小时。'
      || char(10) || char(10)
      || '深度观察：这台硬核 DIY 作品恰好用最直观的方式揭示了「桌面主机小型化」与「原生掌机架构」之间的物理鸿沟。Xbox Series S 的定制 APU 原本面向 70W-90W 级插电热设计功耗打造，强行塞入掌机机身不仅需要重构铜管风道与定制电源转换电路，更受限于航空随身电池 99Wh 的能量上限，满载续航天然卡在 1 小时左右。这也解释了为何真正可量产的次世代掌机必须在 15W-30W 甜点功耗区间依赖先进制程、超分插帧与云串流协同，而非简单把家用机主板做小。'
      || char(10) || char(10)
      || '讨论引导：如果未来微软真的推出官方原生 Xbox 掌机，为了随时随地流畅玩《GTA 6》级别的大作，你最低能接受多重的机身与几个小时的满载续航？'
      || char(10) || char(10)
      || '#Xbox #GTA6 #主机游戏 #消费数码'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- unwire.hk: https://unwire.hk/2026/12/25/xbox-series-p-handheld/game-channel/',
    'https://cdn.unwire.hk/wp-content/uploads/2026/12/fb_xbox-series-p-handheld.png',
    '[{"url":"https://cdn.unwire.hk/wp-content/uploads/2026/12/fb_xbox-series-p-handheld.png","alt":"硬件极客将 Xbox Series S 魔改为掌机形态的 Xbox Series P 实拍配图"}]',
    '["Xbox","GTA6","主机游戏","消费数码"]',
    'zh',
    0,
    0,
    '2026-12-25T06:09:00.000Z',
    '2026-12-25T06:09:00.000Z'
  ),
  (
    'trend_20261225_0600_dutch_court_bans_meta_smart_glasses',
    'official_trends',
    '公共隐私红线拉响！荷兰法院下令禁售 Meta 智能眼镜，直指路人「无法选择退出录制」'
      || char(10) || char(10)
      || '据 TechCrunch 报道，荷兰法院近日作出重磅裁决，以严重侵犯公共场所路人隐私、被拍摄者难以察觉且无法行使选择退出权为由，下令禁止在当地销售 Meta 旗下联网智能眼镜。这一判决迅速让 AI 可穿戴视觉设备的隐私边界成为欧洲科技监管焦点。'
      || char(10) || char(10)
      || '深度观察：带有第一视角摄像头的 AI 眼镜正遭遇比当年 Google Glass 更严峻的法律与社会审视——不仅因为外观越来越接近普通眼镜、弱光下微小 LED 指示灯极易被忽略，更因为实时多模态大模型赋予了设备「瞬时人脸关联、语音转写与语义检索」的强大能力。在欧盟 GDPR 与严格肖像权框架下，硬件厂商仅靠一盏录制提示灯显然难以过关；未来 AI 穿戴硬件若要在全球市场合规扩张，可能不得不引入硬件级快门声音、端侧人脸自动脱敏与地理围栏禁拍等「隐私默认内嵌（Privacy by Design）」机制。'
      || char(10) || char(10)
      || '讨论引导：在地铁、咖啡馆等公共场所，如果对面有人戴着可随时录像的 AI 智能眼镜，你会觉得反感吗？你支持法院直接禁售，还是要求硬件强制加入更明显的防偷拍限制？'
      || char(10) || char(10)
      || '#Meta #隐私保护 #AI硬件 #AI治理'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- TechCrunch: https://techcrunch.com/2026/12/24/dutch-court-bans-sale-of-meta-pervert-glasses-citing-public-privacy-risks/',
    'https://techcrunch.com/wp-content/uploads/2026/12/zuckerberg-2173579243.jpg?resize=1200,704',
    '[{"url":"https://techcrunch.com/wp-content/uploads/2026/12/zuckerberg-2173579243.jpg?resize=1200,704","alt":"荷兰法院以公共场所隐私风险为由下令禁售 Meta 智能眼镜配图"}]',
    '["Meta","隐私保护","AI硬件","AI治理"]',
    'zh',
    0,
    0,
    '2026-12-25T06:10:00.000Z',
    '2026-12-25T06:10:00.000Z'
  ),
  (
    'trend_20261225_0600_google_antigravity_holiday_quota_reset',
    'official_trends',
    '开发者的平安夜彩蛋！Google Antigravity 临时重置 Gemini 调用配额，点燃假期 AI 编程热潮'
      || char(10) || char(10)
      || '据 9to5Google 报道，Google 在平安夜为旗下 AI 开发工具 Antigravity 的用户送上节日惊喜，宣布临时重置 Gemini 模型调用配额，让开发者在年末假期可以无顾虑地推进个人 Side Project 与前沿 AI 编程实验。'
      || char(10) || char(10)
      || '深度观察：这波看似轻松的节日福利，背后其实是一次极其精准的「闲时算力变现与开发者心智争夺」。年末欧美企业级研发流量普遍进入低谷，云端推理集群恰好存在显著的波谷冗余；此时向高活跃度的独立开发者与开源社区临时释放免费配额，边际推理成本极低，却能换来极高的社区口碑、真实 Agentic 编程轨迹反馈与工具迁移黏性。在 AI IDE 与编码智能体激烈肉搏的当下，谁能抓住开发者假期「搓原型」的黄金窗口，谁就更容易成为节后带回公司团队的默认生产力工具。'
      || char(10) || char(10)
      || '讨论引导：趁着假期拿到额外的 AI 编程额度，你最想拿来从零「搓」一个什么类型的个人工具或应用？平时选 AI 编程工具时你最看重额度慷慨度还是代码准确率？'
      || char(10) || char(10)
      || '#Google #AI编程 #AI应用 #软件工程'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- 9to5Google: https://9to5google.com/2026/12/24/google-antigravity-holiday-quota-reset/',
    'https://9to5google.com/wp-content/uploads/sites/4/2026/12/Google-Antigravity-holiday-reset.webp?resize=1200,628',
    '[{"url":"https://9to5google.com/wp-content/uploads/sites/4/2026/12/Google-Antigravity-holiday-reset.webp?resize=1200,628","alt":"Google Antigravity 平安夜临时重置 Gemini 配额节日活动配图"}]',
    '["Google","AI编程","AI应用","软件工程"]',
    'zh',
    0,
    0,
    '2026-12-25T06:11:00.000Z',
    '2026-12-25T06:11:00.000Z'
  ),
  (
    'trend_20261225_0600_pebble_smartwatch_reboot_major_update',
    'official_trends',
    '极客情怀仍在高能进化！Pebble 智能手表重启项目发布年末重磅更新，新增查找手机与深色模式'
      || char(10) || char(10)
      || '据 9to5Google 报道，经典极客智能手表 Pebble 重启项目近日推出 2026 年末重要固件与配套应用更新，一口气带来「查找手机」、全局深色模式及多项稳定性优化，进一步打磨以超长续航电子墨水屏和物理按键为核心的差异化穿戴体验。'
      || char(10) || char(10)
      || '深度观察：在主流智能手表普遍走向高刷 OLED、重度健康监测与「一天一充」的今天，Pebble 重启项目之所以还能保持惊人的死忠黏性，源于它坚持了截然不同的「克制型硬件产品哲学」——阳光下常亮可读的低功耗屏幕、盲操精准的实体按键、以周计的续航以及高度开放的开发者生态。通过持续高频的软件固件迭代补齐查找手机等日常刚需，这种「小而美、聚焦核心通知与时间工具属性」的路线证明了消费电子市场并非只有巨头同质化内卷一条出路。'
      || char(10) || char(10)
      || '讨论引导：面对功能拉满但几乎一天一充的主流智能手表，和屏幕朴素却能续航一两周、实体按键盲操的 Pebble 风格手表，你会把哪一种长期戴在手腕上？'
      || char(10) || char(10)
      || '#消费电子 #消费数码 #产品设计 #软件工程'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- 9to5Google: https://9to5google.com/2026/12/24/pebble-smartwatch-major-update/',
    'https://9to5google.com/wp-content/uploads/sites/4/2026/01/pebble-time-2-7.jpg?quality=82&strip=all&resize=1200,628',
    '[{"url":"https://9to5google.com/wp-content/uploads/sites/4/2026/01/pebble-time-2-7.jpg?quality=82&strip=all&resize=1200,628","alt":"Pebble 智能手表重启项目发布年末重大固件更新实拍配图"}]',
    '["消费电子","消费数码","产品设计","软件工程"]',
    'zh',
    0,
    0,
    '2026-12-25T06:12:00.000Z',
    '2026-12-25T06:12:00.000Z'
  ),
  (
    'trend_20261225_0600_iphone_20_pro_quad_curved_glass_leak',
    'official_trends',
    '二十周年真·无边框前瞻！疑似 iPhone 20 Pro 四曲面盖板玻璃组件曝光，工业设计或迎大改'
      || char(10) || char(10)
      || '据 9to5Mac 报道，最新供应链谍照曝光了一组疑似 iPhone 20 Pro 的四曲面盖板玻璃组件，进一步印证苹果 2027 年二十周年纪念旗舰可能采用四边微曲「全玻璃无边框」视觉方案，为近年来相对稳健的 iPhone 外观语言带来久违的形态突破。'
      || char(10) || char(10)
      || '深度观察：将手机正面做成四边等深微曲的无边框形态，在结构工程上是典型的「美学与可靠性极限拉扯」。一方面，3D 热弯玻璃四角的应力集中会显著拉低贴合良率并放大跌落碎屏风险，对中框包裹缓冲与超瓷晶配方提出更高要求；另一方面，曲面边缘的触控防误触算法、贴膜兼容性以及屏下前置镜头/Face ID 透光封装都必须同步成熟。如果苹果真在二十周年节点押注这一形态，其成败将取决于能否把「握持温润感与沉浸视野」做到极致，同时不牺牲日常耐摔与操控精准度。'
      || char(10) || char(10)
      || '讨论引导：在直屏好贴膜、防误触，与四曲面微曲屏极致的视觉无边框手感之间，如果 iPhone 20 Pro 真的转向四曲面玻璃设计，你会觉得惊艳还是担心易碎难贴膜？'
      || char(10) || char(10)
      || '#苹果 #智能手机 #消费电子 #产品设计'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- 9to5Mac: https://9to5mac.com/2026/12/24/iphone-20-pro-quad-curved-leak/',
    'https://9to5mac.com/wp-content/uploads/sites/6/2026/09/john-ternus-apple-fifth-avenue-store-iphone-launch.jpg?quality=82&strip=all&resize=1200,628',
    '[{"url":"https://9to5mac.com/wp-content/uploads/sites/6/2026/09/john-ternus-apple-fifth-avenue-store-iphone-launch.jpg?quality=82&strip=all&resize=1200,628","alt":"疑似 iPhone 20 Pro 四曲面盖板玻璃组件曝光与苹果发布会配图"}]',
    '["苹果","智能手机","消费电子","产品设计"]',
    'zh',
    0,
    0,
    '2026-12-25T06:13:00.000Z',
    '2026-12-25T06:13:00.000Z'
  ),
  (
    'trend_20261225_0600_apple_age_assurance_california_compliance',
    'official_trends',
    '各州立法碎片化下的合规大考！苹果公布加州年龄验证细则，同时暂缓阿拉巴马州部署'
      || char(10) || char(10)
      || '据 9to5Mac 报道，苹果正式公布面向 2027 年生效的美国加州未成年人年龄验证（Age Assurance）合规细则与配套开发者 API 支持方案，并同时宣布暂缓阿拉巴马州相关验证流程的上线部署，反映出不同法域数字保护监管节奏的显著分化。'
      || char(10) || char(10)
      || '深度观察：未成年人上网年龄核验已成为全球互联网平台最具争议的架构与隐私交叉题。如果要求每个独立 App 各自收集用户身份证件，不仅中小企业难以承受合规成本，还会人为制造海量敏感身份数据泄漏面；而苹果推动将年龄段信号下沉至操作系统与应用商店层，以最小化零知识/分级令牌形式向开发者吐出「是否成年」结果，在工程上更符合隐私最小化原则。但在美国各州立法标准不一、司法禁令频出的现实下，全球化应用生态正被迫构建高度参数化的区域合规路由引擎。'
      || char(10) || char(10)
      || '讨论引导：为了保护未成年人上网安全，你认为年龄验证应该由手机操作系统和应用商店统一做「分级匿名授权」，还是交由各个社交与内容平台自行核验？'
      || char(10) || char(10)
      || '#苹果 #隐私保护 #数字政务 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- 9to5Mac: https://9to5mac.com/2026/12/23/apple-details-age-assurance-requirements-for-california-alabama-rollout-paused/',
    'https://9to5mac.com/wp-content/uploads/sites/6/2026/06/app-store-app-icon-ios-27.jpg?quality=82&strip=all&resize=1200,628',
    '[{"url":"https://9to5mac.com/wp-content/uploads/sites/6/2026/06/app-store-app-icon-ios-27.jpg?quality=82&strip=all&resize=1200,628","alt":"苹果公布加州 App Store 年龄验证合规要求与开发者方案配图"}]',
    '["苹果","隐私保护","数字政务","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-25T06:14:00.000Z',
    '2026-12-25T06:14:00.000Z'
  ),
  (
    'trend_20261225_0600_apple_epic_document_review_dispute',
    'official_trends',
    'App Store 反垄断拉锯战再升级！苹果硬刚 Epic Games，反驳「不当隐瞒数百份关键文件」指控'
      || char(10) || char(10)
      || '据 9to5Mac 报道，苹果近日正式向法院提交回应文件，强硬反驳 Epic Games 关于其在证据开示阶段「不当隐瞒数百份关键内部记录」的指控。双方围绕 App Store 外链导流、抽成费率与反垄断整改执行的司法博弈仍在持续发酵。'
      || char(10) || char(10)
      || '深度观察：苹果与 Epic 长达数年的诉讼早已超越两家公司的商业恩怨，成为重塑全球移动软件分发与支付结算规则的标志性判例。从商业模式看，即便平台被迫放开外部支付链接，如何界定「合理的技术服务费」、弹窗警告提示的措辞边界以及合规审计透明度，仍是决定开发者真实减负幅度的核心博弈点。对广大软件工程团队而言，欧美日韩等主要市场围绕应用商店开放的差异化合规要求，正在倒逼跨平台应用重构支付路由与订阅计费体系，以灵活应对不断演变的平台政策。'
      || char(10) || char(10)
      || '讨论引导：随着欧美多地持续施压开放第三方支付与应用商店，你认为移动应用生态最终会走向更健康的低抽成竞争，还是会因为渠道割裂增加用户的安全与付费成本？'
      || char(10) || char(10)
      || '#苹果 #软件工程 #行业观察 #全球经济'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- 9to5Mac: https://9to5mac.com/2026/12/23/apple-says-epics-document-review-fails-to-prove-it-withheld-key-records/',
    'https://9to5mac.com/wp-content/uploads/sites/6/2024/03/epic-app-store.jpg?quality=82&strip=all&resize=1200,628',
    '[{"url":"https://9to5mac.com/wp-content/uploads/sites/6/2024/03/epic-app-store.jpg?quality=82&strip=all&resize=1200,628","alt":"苹果回应 Epic Games 关于 App Store 诉讼文件审查争议配图"}]',
    '["苹果","软件工程","行业观察","全球经济"]',
    'zh',
    0,
    0,
    '2026-12-25T06:15:00.000Z',
    '2026-12-25T06:15:00.000Z'
  ),
  (
    'trend_20261225_0600_ios_27_4_release_date_preview',
    'official_trends',
    '年度中段关键大版本前瞻！iOS 27.4 发布时间窗口梳理，端侧智能与系统级交互成最大看点'
      || char(10) || char(10)
      || '据 9to5Mac 报道，随着苹果年度系统更新步入中段节奏，媒体系统梳理了 iOS 27.4 公开版的预计发布时间窗口与新特性交付路线。作为春季核心功能版本，其端侧智能能力深化、系统级交互打磨以及合规特性适配正受到 iPhone 用户与开发者的高度关注。'
      || char(10) || char(10)
      || '深度观察：近几年苹果的操作系统工程交付模式已经明显从「秋季 9 月一次性全量交付」演进为「全年分阶段滚动发布（Staged Rollout）」——尤其是 `.4` 春季大版本，往往承担着补齐 WWDC 重磅 AI 特性、落地区域监管适配与深化跨应用 Intent 能力的关键任务。这种节奏虽然降低了大版本首发时的稳定性风险，但也考验用户耐心与第三方开发者的 API 跟进周期；如何在端侧内存受限的机型上稳住模型推理延迟与日常续航，将是检验 iOS 27.4 口碑的真正标尺。'
      || char(10) || char(10)
      || '讨论引导：对于 iOS 这种把重磅新特性拆到春季 `.4` 版本陆续推送的发布节奏，你是觉得更稳妥少踩 Bug，还是更怀念以前秋季发布即完整体的爽快感？'
      || char(10) || char(10)
      || '#苹果 #智能手机 #端侧AI #产品设计'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- 9to5Mac: https://9to5mac.com/2026/12/23/ios-27-4-release-date-heres-when-to-expect-new-iphone-features/',
    'https://9to5mac.com/wp-content/uploads/sites/6/2026/12/ios-27-4-icon-dark-fi.jpg?quality=82&strip=all&resize=1200,628',
    '[{"url":"https://9to5mac.com/wp-content/uploads/sites/6/2026/12/ios-27-4-icon-dark-fi.jpg?quality=82&strip=all&resize=1200,628","alt":"iOS 27.4 公开版发布时间窗口与新功能前瞻图标配图"}]',
    '["苹果","智能手机","端侧AI","产品设计"]',
    'zh',
    0,
    0,
    '2026-12-25T06:16:00.000Z',
    '2026-12-25T06:16:00.000Z'
  ),
  (
    'trend_20261225_0600_nothing_phone_4c_design_leak',
    'official_trends',
    '放弃标志性透明背盖？Nothing Phone (4c) 首批爆料显露平价妥协，品牌差异化定位迎考验'
      || char(10) || char(10)
      || '据 9to5Google 报道，面向 2027 年入门级市场的 Nothing Phone (4c) 首批外观与规格爆料流出，消息称该机或将放弃品牌最具辨识度的透明背盖与灯带语言，转向更低成本的常规机身结构，随即引发科技圈对其设计灵魂被稀释的热议。'
      || char(10) || char(10)
      || '深度观察：中小新锐硬件品牌在从「极客小众爆款」走向「全价位段扩量」的过程中，几乎都会撞上同一道战略难题——设计溢价与 BOM 成本的残酷博弈。透明背盖、定制排线视觉装饰与 Glyph 灯带虽然造就了极高的街头辨识度，但也显著增加了开模公差、内部器件规整与良率成本；一旦下探超平价区间被迫砍掉标志性设计，产品就会瞬间失去「一眼认出」的品牌护城河，沦入与大厂拼渠道和极致性价比的红海绞杀。如何在守住设计基因与控制入门成本之间找到精巧解法，将决定其扩圈成败。'
      || char(10) || char(10)
      || '讨论引导：如果一个以独特外观设计起家的手机品牌，在平价入门款上为了压低售价取消了最招牌的设计元素，你还会因为系统风格和品牌调性买单吗？'
      || char(10) || char(10)
      || '#智能手机 #消费电子 #产品设计 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- 9to5Google: https://9to5google.com/2026/12/23/nothing-phone-4c-ditches-transparent-design-and-sounds-cheap-in-first-leak/',
    'https://9to5google.com/wp-content/uploads/sites/4/2026/12/nothing-phone-4c-1.webp?resize=1200,628',
    '[{"url":"https://9to5google.com/wp-content/uploads/sites/4/2026/12/nothing-phone-4c-1.webp?resize=1200,628","alt":"Nothing Phone (4c) 首批爆料外观与平价设计路线争议配图"}]',
    '["智能手机","消费电子","产品设计","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-25T06:17:00.000Z',
    '2026-12-25T06:17:00.000Z'
  ),
  (
    'trend_20261225_0600_hkma_christmas_targeted_scam_campaign',
    'official_trends',
    '喊得出你全名也别轻信！香港金管局启动圣诞防骗攻势，直击精准社工诈骗新套路'
      || char(10) || char(10)
      || '据 unwire.hk 报道，香港金融管理局（HKMA）于圣诞节日期间发起新一轮针对性防骗宣传，重点提醒市民在个人数据泄露与精准社工诈骗高发的环境下，即便陌生来电或短信能准确说出你的真实姓名与部分信息，也必须通过官方渠道二次核实，牢记不点击、不透露、不转账原则。'
      || char(10) || char(10)
      || '深度观察：传统反诈教育常依赖「陌生号码、群发话术」作为识别特征，但在历史灰产库碰撞与 AI 自动化社工脚本普及后，诈骗分子只需极低成本就能拼出包含姓名、购物记录甚至语音克隆的「高可信剧本」，轻易击穿普通用户的第一道心理防线。金融安全防线必须从单纯的事后宣教转向「技术风控 + 交互阻断」协同：包括推广官方认证短信发送者登记、大额异常转账冷静期与双向身份回拨核验，把「默认不信任任何单向主动来电」变成全社会通用的安全肌肉记忆。'
      || char(10) || char(10)
      || '讨论引导：你或身边亲友最近有没有遇到过能准确报出真实姓名、快递单号甚至航班信息的精准诈骗电话？你觉得银行和运营商还应该补上哪些技术防骗关卡？'
      || char(10) || char(10)
      || '#金融安全 #金融科技 #网络安全 #公共安全'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- unwire.hk: https://unwire.hk/2026/12/25/hkma-christmas-targeted-scam-prevention-campaign/tech-secure/',
    'https://cdn.unwire.hk/wp-content/uploads/2026/12/fb_hkma-christmas-targeted-scam-prevention-campaign.png',
    '[{"url":"https://cdn.unwire.hk/wp-content/uploads/2026/12/fb_hkma-christmas-targeted-scam-prevention-campaign.png","alt":"香港金管局推出圣诞精准防骗宣传提醒市民二次核实身份配图"}]',
    '["金融安全","金融科技","网络安全","公共安全"]',
    'zh',
    0,
    0,
    '2026-12-25T06:18:00.000Z',
    '2026-12-25T06:18:00.000Z'
  ),
  (
    'trend_20261225_0600_jetway_edge_ai_global_expansion',
    'official_trends',
    '营业利润同比大增 37.83%！捷波资讯借集团综效全面冲刺全球边缘 AI 硬件市场'
      || char(10) || char(10)
      || '据 TechNews 报道，工业主板与嵌入式运算厂商捷波资讯（Jetway）公布 2026 年亮眼财报进展：前三季营业利益同比大增 37.83%，前十月累计营收年增 12.66%。公司表示正全面依托研扬科技集团的资源整合综效，加速向全球边缘 AI 运算市场扩张。'
      || char(10) || char(10)
      || '深度观察：当云端大模型训练集群的军备竞赛趋于集中，真正把 AI 算力铺进千行百业毛细血管的正是工业级边缘 AI 硬件。无论是智能工厂的产线视觉质检、智慧交通路口分析，还是零售与医疗终端的本地隐私推理，都要求工控主机在宽温、无风扇、长生命周期供货与低功耗约束下稳定运行高密度推理负载。捷波这类深耕工控主板多年的厂商通过集团供应链协同，把标准化硬件平台与主流 NPU/GPU 加速模组快速产品化，正迎来从「传统工控硬件」向「高毛利边缘 AI 底座」升级的景气红利期。'
      || char(10) || char(10)
      || '讨论引导：在工业质检、智慧零售与安防等垂直场景里，你认为未来 3 年是「全量上云推理」占主导，还是本地低延迟、数据不出场的「边缘 AI 盒子」会迎来更大爆发？'
      || char(10) || char(10)
      || '#端侧AI #AI硬件 #AI算力 #科技股'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- TechNews: https://finance.technews.tw/2026/12/25/jetway-information-fr-26q1toq3/',
    'https://img.technews.tw/wp-content/uploads/2026/12/23161347/assets_MS2056990_000001_20261220104521EST_image_1_1.jpg',
    '[{"url":"https://img.technews.tw/wp-content/uploads/2026/12/23161347/assets_MS2056990_000001_20261220104521EST_image_1_1.jpg","alt":"捷波资讯 2026 业绩增长并全面启动全球边缘 AI 市场扩张配图"}]',
    '["端侧AI","AI硬件","AI算力","科技股"]',
    'zh',
    0,
    0,
    '2026-12-25T06:19:00.000Z',
    '2026-12-25T06:19:00.000Z'
  ),
  (
    'trend_20261225_0600_fcc_bans_rebranded_dji_drones_cameras',
    'official_trends',
    '监管穿透至 OEM/ODM 衍生链！美国 FCC 禁售多款「贴牌」大疆无人机与影像设备'
      || char(10) || char(10)
      || '据 Engadget 报道，美国联邦通信委员会（FCC）正式宣布禁止进口及销售被认定为「贴牌（rebranded）」大疆方案的 Xtra 影像设备以及 8 家无人机厂商的相关产品，标志着美国对涉事硬件的合规审查已从单一主体延伸至贴牌代工与衍生供应链。'
      || char(10) || char(10)
      || '深度观察：这一禁令释放出清晰的监管信号——跨国硬件出口与认证合规正在从「看品牌名」全面转向「穿透式拆解底层芯片、射频模块与固件血缘」。过去消费数码与无人机行业普遍存在的换壳贴牌（White-label / ODM）规避路径，在更严密的 FCC 射频授权与供应链溯源机制下已难以为继。对于高度依赖大疆生态的北美影视航拍、农业测绘与公共巡检行业而言，短期内不仅面临设备替换成本激增与备件断档压力，更将倒逼全球无人机与手持影像供应链加速重构独立软硬件方案。'
      || char(10) || char(10)
      || '讨论引导：面对监管穿透至 OEM/ODM 供应链的趋势，你认为消费级无人机与运动影像市场会因此催生出具备竞争力的本土替代品牌，还是最终由行业用户承担更高的采购成本？'
      || char(10) || char(10)
      || '#无人机 #消费数码 #芯片管制 #全球经济'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Engadget: https://www.engadget.com/2356219/fcc-bans-imports-and-sales-of-rebranded-dji-drones-and-cameras/',
    'https://www.engadget.com/img/gallery/fcc-bans-imports-and-sales-of-rebranded-dji-drones-and-cameras/l-intro-1798120451.jpg',
    '[{"url":"https://www.engadget.com/img/gallery/fcc-bans-imports-and-sales-of-rebranded-dji-drones-and-cameras/l-intro-1798120451.jpg","alt":"美国 FCC 禁止进口及销售贴牌大疆无人机与影像设备配图"}]',
    '["无人机","消费数码","芯片管制","全球经济"]',
    'zh',
    0,
    0,
    '2026-12-25T06:20:00.000Z',
    '2026-12-25T06:20:00.000Z'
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
  'trend_20261225_0600_toyota_solid_state_battery_production',
  'trend_20261225_0600_spacex_starlink_ukraine_speed_limit',
  'trend_20261225_0600_tesla_cybercab_29990_investor_wakeup',
  'trend_20261225_0600_renesas_atom_humanoid_robot_chips',
  'trend_20261225_0600_google_messages_remove_sms_only_toggle',
  'trend_20261225_0600_iss_cooling_pump_christmas_spacewalk',
  'trend_20261225_0600_sony_cfi_zct3_controller_ps6_rumor',
  'trend_20261225_0600_nasa_moonfall_lunar_drone_prototype',
  'trend_20261225_0600_xbox_series_s_modded_handheld_gta6',
  'trend_20261225_0600_dutch_court_bans_meta_smart_glasses',
  'trend_20261225_0600_google_antigravity_holiday_quota_reset',
  'trend_20261225_0600_pebble_smartwatch_reboot_major_update',
  'trend_20261225_0600_iphone_20_pro_quad_curved_glass_leak',
  'trend_20261225_0600_apple_age_assurance_california_compliance',
  'trend_20261225_0600_apple_epic_document_review_dispute',
  'trend_20261225_0600_ios_27_4_release_date_preview',
  'trend_20261225_0600_nothing_phone_4c_design_leak',
  'trend_20261225_0600_hkma_christmas_targeted_scam_campaign',
  'trend_20261225_0600_jetway_edge_ai_global_expansion',
  'trend_20261225_0600_fcc_bans_rebranded_dji_drones_cameras'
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
    'tt_20261225_0600_toyota_solid_state_battery_production',
    '2026-12-25:JP:toyota-solid-state-battery-production',
    'JP',
    'toyota-solid-state-battery-production',
    'toyota begins production preparations for all solid state batteries 2027 2028 on schedule',
    '新能源汽车',
    '100+',
    100,
    95,
    '[{"title":"トヨタ、全固体電池の生産準備に着手 2027～28年の実用化へ「予定どおり」","url":"https://japan.cnet.com/article/35256888/","source":"CNET Japan","snippet":"Toyota began production preparations and manufacturing line design for EV all-solid-state batteries, maintaining its 2027-2028 commercialization schedule."}]',
    'CNET Japan',
    'published',
    'trend_20261225_0600_toyota_solid_state_battery_production',
    '2026-12-25T06:01:00.000Z',
    '2026-12-25T06:01:00.000Z',
    '2026-12-25T06:01:00.000Z'
  ),
  (
    'tt_20261225_0600_spacex_starlink_ukraine_speed_limit',
    '2026-12-25:GB:spacex-starlink-ukraine-speed-limit',
    'GB',
    'spacex-starlink-ukraine-speed-limit',
    'spacex says it deliberately slowed starlink in ukraine to prevent misuse',
    'SpaceX',
    '100+',
    100,
    95,
    '[{"title":"SpaceX says it deliberately slowed Starlink in Ukraine ''to prevent misuse''","url":"https://www.theverge.com/news/1062395/spacex-starlink-ukraine-slowdown","source":"The Verge","snippet":"SpaceX confirmed it deliberately throttled selected Starlink satellite terminals in Ukraine and adjusted service tiers to prevent unauthorized drone misuse."}]',
    'The Verge',
    'published',
    'trend_20261225_0600_spacex_starlink_ukraine_speed_limit',
    '2026-12-25T06:02:00.000Z',
    '2026-12-25T06:02:00.000Z',
    '2026-12-25T06:02:00.000Z'
  ),
  (
    'tt_20261225_0600_tesla_cybercab_29990_investor_wakeup',
    '2026-12-25:SG:tesla-cybercab-29990-investor-wakeup',
    'SG',
    'tesla-cybercab-29990-investor-wakeup',
    'elon musks 29990 tesla cybercab could be a wake up call for investors',
    '特斯拉',
    '100+',
    100,
    94,
    '[{"title":"Elon Musk''s $29,990 Tesla Cybercab could be a wake-up call for investors","url":"https://finance.yahoo.com/markets/stocks/article/elon-musks-29990-tesla-cybercab-could-be-a-wake-up-call-for-investors-150000284.html","source":"Yahoo Finance","snippet":"Analysts highlight that hitting the $29,990 Cybercab cost target and scaling vision-only autonomy toward 2027 production will be a pivotal valuation test for Tesla."}]',
    'Yahoo Finance',
    'published',
    'trend_20261225_0600_tesla_cybercab_29990_investor_wakeup',
    '2026-12-25T06:03:00.000Z',
    '2026-12-25T06:03:00.000Z',
    '2026-12-25T06:03:00.000Z'
  ),
  (
    'tt_20261225_0600_renesas_atom_humanoid_robot_chips',
    '2026-12-25:TW:renesas-atom-humanoid-robot-chips',
    'TW',
    'renesas-atom-humanoid-robot-chips',
    'renesas electronics partners with tokyo startup atom to develop humanoid robot chips',
    '机器人',
    '500+',
    500,
    94,
    '[{"title":"瑞薩電子攜手東京新創 Atom，開發人型機器人專用晶片","url":"https://technews.tw/2026/12/25/renesas-and-robotics-startup-atom-agree-to-develop-humanoid-robot-chips/","source":"TechNews","snippet":"Renesas Electronics signed an MOU with Tokyo robotics startup Atom to co-develop dedicated humanoid robot chips and explore fab-floor deployment."}]',
    'TechNews',
    'published',
    'trend_20261225_0600_renesas_atom_humanoid_robot_chips',
    '2026-12-25T06:04:00.000Z',
    '2026-12-25T06:04:00.000Z',
    '2026-12-25T06:04:00.000Z'
  ),
  (
    'tt_20261225_0600_google_messages_remove_sms_only_toggle',
    '2026-12-25:TW:google-messages-remove-sms-only-toggle',
    'TW',
    'google-messages-remove-sms-only-toggle',
    'google messages warns users that only send sms toggle is going away',
    'Google',
    '500+',
    500,
    93,
    '[{"title":"Google 訊息顯示官方最新警訊，「僅傳送 SMS 簡訊」的切換選項即將移除","url":"https://technews.tw/2026/12/25/google-messages-warns-users-that-only-send-sms-toggle-is-going-away/","source":"TechNews","snippet":"Google Messages began notifying users that the per-conversation ''Only send SMS and MMS'' toggle will be removed, further cementing RCS as the default."}]',
    'TechNews',
    'published',
    'trend_20261225_0600_google_messages_remove_sms_only_toggle',
    '2026-12-25T06:05:00.000Z',
    '2026-12-25T06:05:00.000Z',
    '2026-12-25T06:05:00.000Z'
  ),
  (
    'tt_20261225_0600_iss_cooling_pump_christmas_spacewalk',
    '2026-12-25:TW:iss-cooling-pump-christmas-spacewalk',
    'TW',
    'iss-cooling-pump-christmas-spacewalk',
    'iss cooling pump failure astronauts complete christmas eve spacewalk thermal repairs',
    '商业航天',
    '500+',
    500,
    94,
    '[{"title":"國際太空站冷卻泵故障，太空人平安夜出艙漫步維修","url":"https://technews.tw/2026/12/25/astronauts-complete-first-spacewalk-for-thermal-repairs/","source":"TechNews","snippet":"Astronauts Joshua Kutryk and Anil Menon completed a six-hour Christmas Eve spacewalk outside the ISS to begin thermal cooling pump repairs."}]',
    'TechNews',
    'published',
    'trend_20261225_0600_iss_cooling_pump_christmas_spacewalk',
    '2026-12-25T06:06:00.000Z',
    '2026-12-25T06:06:00.000Z',
    '2026-12-25T06:06:00.000Z'
  ),
  (
    'tt_20261225_0600_sony_cfi_zct3_controller_ps6_rumor',
    '2026-12-25:HK:sony-cfi-zct3-controller-ps6-rumor',
    'HK',
    'sony-cfi-zct3-controller-ps6-rumor',
    'sony cfi zct3 wireless controller fcc filing ps6 june 2027 speculation',
    'PlayStation',
    '500+',
    500,
    93,
    '[{"title":"PS6 傳 2027 年 6 月發表 Sony 神秘新手掣曝光引發猜測","url":"https://unwire.hk/2026/12/25/sony-cfi-zct3-controller-fcc-ps6-speculation/game-channel/","source":"unwire.hk","snippet":"A new Sony wireless controller carrying model number CFI-ZCT3 appeared in FCC filings with confidentiality expiring in June 2027, fueling PS6 timeline speculation."}]',
    'unwire.hk',
    'published',
    'trend_20261225_0600_sony_cfi_zct3_controller_ps6_rumor',
    '2026-12-25T06:07:00.000Z',
    '2026-12-25T06:07:00.000Z',
    '2026-12-25T06:07:00.000Z'
  ),
  (
    'tt_20261225_0600_nasa_moonfall_lunar_drone_prototype',
    '2026-12-25:HK:nasa-moonfall-lunar-drone-prototype',
    'HK',
    'nasa-moonfall-lunar-drone-prototype',
    'nasa moonfall lunar drone prototype six rocket engines hopping south pole',
    '商业航天',
    '500+',
    500,
    94,
    '[{"title":"NASA 月球無人機開始造原型 擬靠 6 台火箭引擎跳躍起降","url":"https://unwire.hk/2026/12/25/nasa-moonfall-lunar-drones/fun-tech/","source":"unwire.hk","snippet":"NASA''s MoonFall lunar drone program entered prototype fabrication and flight-software testing, targeting three six-thruster hopping vehicles at the lunar south pole by late 2028."}]',
    'unwire.hk',
    'published',
    'trend_20261225_0600_nasa_moonfall_lunar_drone_prototype',
    '2026-12-25T06:08:00.000Z',
    '2026-12-25T06:08:00.000Z',
    '2026-12-25T06:08:00.000Z'
  ),
  (
    'tt_20261225_0600_xbox_series_s_modded_handheld_gta6',
    '2026-12-25:HK:xbox-series-s-modded-handheld-gta6',
    'HK',
    'xbox-series-s-modded-handheld-gta6',
    'xbox series s modded into xbox series p handheld 7 inch amoled gta 6 battery',
    'Xbox',
    '500+',
    500,
    92,
    '[{"title":"Xbox Series S 改成掌機 作者估用內置電池玩 GTA 6 約 1 小時","url":"https://unwire.hk/2026/12/25/xbox-series-p-handheld/game-channel/","source":"unwire.hk","snippet":"A hardware modder converted an Xbox Series S into the 870g Xbox Series P handheld with a 7-inch 1080p AMOLED display and dual NVMe SSDs, estimating about one hour of GTA 6 battery life."}]',
    'unwire.hk',
    'published',
    'trend_20261225_0600_xbox_series_s_modded_handheld_gta6',
    '2026-12-25T06:09:00.000Z',
    '2026-12-25T06:09:00.000Z',
    '2026-12-25T06:09:00.000Z'
  ),
  (
    'tt_20261225_0600_dutch_court_bans_meta_smart_glasses',
    '2026-12-25:US:dutch-court-bans-meta-smart-glasses',
    'US',
    'dutch-court-bans-meta-smart-glasses',
    'dutch court bans sale of meta smart glasses citing public privacy risks',
    'Meta',
    '500+',
    500,
    96,
    '[{"title":"Dutch court bans sale of Meta ''pervert glasses,'' citing public privacy risks","url":"https://techcrunch.com/2026/12/24/dutch-court-bans-sale-of-meta-pervert-glasses-citing-public-privacy-risks/","source":"TechCrunch","snippet":"A Dutch court ordered a sales ban on Meta''s connected smart glasses, citing severe public privacy risks and the inability of bystanders to opt out of recording."}]',
    'TechCrunch',
    'published',
    'trend_20261225_0600_dutch_court_bans_meta_smart_glasses',
    '2026-12-25T06:10:00.000Z',
    '2026-12-25T06:10:00.000Z',
    '2026-12-25T06:10:00.000Z'
  ),
  (
    'tt_20261225_0600_google_antigravity_holiday_quota_reset',
    '2026-12-25:US:google-antigravity-holiday-quota-reset',
    'US',
    'google-antigravity-holiday-quota-reset',
    'google antigravity resets gemini quota as holiday surprise',
    'Google',
    '500+',
    500,
    94,
    '[{"title":"Google Antigravity resets Gemini quota as holiday surprise","url":"https://9to5google.com/2026/12/24/google-antigravity-holiday-quota-reset/","source":"9to5Google","snippet":"Google surprised Antigravity developers on Christmas Eve with a temporary Gemini usage quota reset to encourage holiday side projects and AI coding experimentation."}]',
    '9to5Google',
    'published',
    'trend_20261225_0600_google_antigravity_holiday_quota_reset',
    '2026-12-25T06:11:00.000Z',
    '2026-12-25T06:11:00.000Z',
    '2026-12-25T06:11:00.000Z'
  ),
  (
    'tt_20261225_0600_pebble_smartwatch_reboot_major_update',
    '2026-12-25:US:pebble-smartwatch-reboot-major-update',
    'US',
    'pebble-smartwatch-reboot-major-update',
    'pebble smartwatch reboot gets major update with find my phone dark mode',
    '消费电子',
    '500+',
    500,
    92,
    '[{"title":"Pebble smartwatch reboot gets a major update with ''Find My Phone,'' dark mode, more","url":"https://9to5google.com/2026/12/24/pebble-smartwatch-major-update/","source":"9to5Google","snippet":"The revived Pebble smartwatch platform rolled out a major late-2026 firmware and companion update adding Find My Phone, dark mode, and broader usability refinements."}]',
    '9to5Google',
    'published',
    'trend_20261225_0600_pebble_smartwatch_reboot_major_update',
    '2026-12-25T06:12:00.000Z',
    '2026-12-25T06:12:00.000Z',
    '2026-12-25T06:12:00.000Z'
  ),
  (
    'tt_20261225_0600_iphone_20_pro_quad_curved_glass_leak',
    '2026-12-25:US:iphone-20-pro-quad-curved-glass-leak',
    'US',
    'iphone-20-pro-quad-curved-glass-leak',
    'iphone 20 pro leak offers closer look at rumored quad curved glass',
    '苹果',
    '500+',
    500,
    94,
    '[{"title":"iPhone 20 Pro leak offers a closer look at rumored quad-curved glass","url":"https://9to5mac.com/2026/12/24/iphone-20-pro-quad-curved-leak/","source":"9to5Mac","snippet":"Leaked cover-glass components attributed to the 2027 iPhone 20 Pro highlight Apple''s rumored quad-curved edge-to-edge display design for its 20th anniversary flagship."}]',
    '9to5Mac',
    'published',
    'trend_20261225_0600_iphone_20_pro_quad_curved_glass_leak',
    '2026-12-25T06:13:00.000Z',
    '2026-12-25T06:13:00.000Z',
    '2026-12-25T06:13:00.000Z'
  ),
  (
    'tt_20261225_0600_apple_age_assurance_california_compliance',
    '2026-12-25:US:apple-age-assurance-california-compliance',
    'US',
    'apple-age-assurance-california-compliance',
    'apple details age assurance requirements for california alabama rollout paused',
    '苹果',
    '500+',
    500,
    93,
    '[{"title":"Apple details age assurance requirements for California, Alabama rollout paused","url":"https://9to5mac.com/2026/12/23/apple-details-age-assurance-requirements-for-california-alabama-rollout-paused/","source":"9to5Mac","snippet":"Apple outlined California age-assurance compliance rules and developer APIs ahead of 2027 enforcement while pausing its planned Alabama rollout."}]',
    '9to5Mac',
    'published',
    'trend_20261225_0600_apple_age_assurance_california_compliance',
    '2026-12-25T06:14:00.000Z',
    '2026-12-25T06:14:00.000Z',
    '2026-12-25T06:14:00.000Z'
  ),
  (
    'tt_20261225_0600_apple_epic_document_review_dispute',
    '2026-12-25:US:apple-epic-document-review-dispute',
    'US',
    'apple-epic-document-review-dispute',
    'apple says epics document review fails to prove it withheld key records',
    '苹果',
    '500+',
    500,
    93,
    '[{"title":"Apple says Epic''s document review fails to prove it withheld key records","url":"https://9to5mac.com/2026/12/23/apple-says-epics-document-review-fails-to-prove-it-withheld-key-records/","source":"9to5Mac","snippet":"Apple filed a court response disputing Epic Games'' allegations that it improperly withheld hundreds of key internal App Store compliance documents."}]',
    '9to5Mac',
    'published',
    'trend_20261225_0600_apple_epic_document_review_dispute',
    '2026-12-25T06:15:00.000Z',
    '2026-12-25T06:15:00.000Z',
    '2026-12-25T06:15:00.000Z'
  ),
  (
    'tt_20261225_0600_ios_27_4_release_date_preview',
    '2026-12-25:US:ios-27-4-release-date-preview',
    'US',
    'ios-27-4-release-date-preview',
    'ios 27 4 release date preview new iphone features on device ai',
    '苹果',
    '500+',
    500,
    92,
    '[{"title":"iOS 27.4 release date: Here''s when to expect new iPhone features","url":"https://9to5mac.com/2026/12/23/ios-27-4-release-date-heres-when-to-expect-new-iphone-features/","source":"9to5Mac","snippet":"9to5Mac mapped out the expected public release window and upcoming on-device intelligence and system refinements slated for iOS 27.4."}]',
    '9to5Mac',
    'published',
    'trend_20261225_0600_ios_27_4_release_date_preview',
    '2026-12-25T06:16:00.000Z',
    '2026-12-25T06:16:00.000Z',
    '2026-12-25T06:16:00.000Z'
  ),
  (
    'tt_20261225_0600_nothing_phone_4c_design_leak',
    '2026-12-25:US:nothing-phone-4c-design-leak',
    'US',
    'nothing-phone-4c-design-leak',
    'nothing phone 4c ditches transparent design and sounds cheap in first leak',
    '智能手机',
    '500+',
    500,
    92,
    '[{"title":"Nothing Phone (4c) ditches transparent design and sounds cheap in first leak","url":"https://9to5google.com/2026/12/23/nothing-phone-4c-ditches-transparent-design-and-sounds-cheap-in-first-leak/","source":"9to5Google","snippet":"Early leaks around the 2027 Nothing Phone (4c) suggest a budget chassis dropping the brand''s signature transparent back, sparking debate over brand differentiation."}]',
    '9to5Google',
    'published',
    'trend_20261225_0600_nothing_phone_4c_design_leak',
    '2026-12-25T06:17:00.000Z',
    '2026-12-25T06:17:00.000Z',
    '2026-12-25T06:17:00.000Z'
  ),
  (
    'tt_20261225_0600_hkma_christmas_targeted_scam_campaign',
    '2026-12-25:HK:hkma-christmas-targeted-scam-campaign',
    'HK',
    'hkma-christmas-targeted-scam-campaign',
    'hkma christmas targeted scam prevention campaign verify caller identity',
    '金融安全',
    '500+',
    500,
    93,
    '[{"title":"金管局推聖誕防騙宣傳 講得出你個名都要核實","url":"https://unwire.hk/2026/12/25/hkma-christmas-targeted-scam-prevention-campaign/tech-secure/","source":"unwire.hk","snippet":"The Hong Kong Monetary Authority launched a Christmas anti-scam campaign warning residents to verify callers even when scammers know their real names."}]',
    'unwire.hk',
    'published',
    'trend_20261225_0600_hkma_christmas_targeted_scam_campaign',
    '2026-12-25T06:18:00.000Z',
    '2026-12-25T06:18:00.000Z',
    '2026-12-25T06:18:00.000Z'
  ),
  (
    'tt_20261225_0600_jetway_edge_ai_global_expansion',
    '2026-12-25:TW:jetway-edge-ai-global-expansion',
    'TW',
    'jetway-edge-ai-global-expansion',
    'jetway information 2026 operating profit surges 37 83 percent global edge ai expansion',
    '端侧AI',
    '500+',
    500,
    93,
    '[{"title":"捷波資訊 2026 前三季營業利益大增 37.83%、前十月營收年增 12.66%，全面啟動全球邊緣 AI 市場擴張","url":"https://finance.technews.tw/2026/12/25/jetway-information-fr-26q1toq3/","source":"TechNews","snippet":"Industrial computing specialist Jetway reported a 37.83% jump in Q1-Q3 2026 operating profit and 12.66% ten-month revenue growth as it expands in global edge AI."}]',
    'TechNews',
    'published',
    'trend_20261225_0600_jetway_edge_ai_global_expansion',
    '2026-12-25T06:19:00.000Z',
    '2026-12-25T06:19:00.000Z',
    '2026-12-25T06:19:00.000Z'
  ),
  (
    'tt_20261225_0600_fcc_bans_rebranded_dji_drones_cameras',
    '2026-12-25:US:fcc-bans-rebranded-dji-drones-cameras',
    'US',
    'fcc-bans-rebranded-dji-drones-cameras',
    'fcc bans imports and sales of rebranded dji drones and cameras',
    '无人机',
    '500+',
    500,
    95,
    '[{"title":"FCC bans imports and sales of ''rebranded'' DJI drones and cameras","url":"https://www.engadget.com/2356219/fcc-bans-imports-and-sales-of-rebranded-dji-drones-and-cameras/","source":"Engadget","snippet":"The US FCC barred imports and sales of Xtra imaging devices and products from eight drone makers deemed to be rebranded DJI hardware, extending enforcement to OEM/ODM channels."}]',
    'Engadget',
    'published',
    'trend_20261225_0600_fcc_bans_rebranded_dji_drones_cameras',
    '2026-12-25T06:20:00.000Z',
    '2026-12-25T06:20:00.000Z',
    '2026-12-25T06:20:00.000Z'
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
