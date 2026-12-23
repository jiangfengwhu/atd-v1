-- Idempotent seed migration for 2026-12-23 06:00 UTC batch of 20 AI-polished Chinese trend posts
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
    'trend_20261223_0600_asml_warns_us_match_act_chip_export_rules',
    'official_trends',
    'ASML 罕见发出全球缺芯预警！美国《Match Act》拟再紧锁芯片设备出口，荷兰与欧盟联手反对单边长臂管辖'
      || char(10) || char(10)
      || '据比利时公共广播媒体 VRT 报道，光刻机巨头 ASML 针对美国国会最新推进的《Match Act》出口管制提案发出明确警告，指出进一步收紧芯片制造技术与设备出口规则不仅会冲击跨国研发协作，更可能诱发新一轮全球芯片短缺并扰动供应链稳定。荷兰政府与欧盟方面均已对此表示反对，强调半导体贸易政策应避免单边化升级。'
      || char(10) || char(10)
      || '深度观察：光刻机并非孤立的整机商品，而是横跨德国蔡司光学、美国光源与软件、荷兰系统集成及全球数千家精密零部件供应商的超复杂工程协作网络。过去几轮出口限制主要围绕极紫外（EUV）与高端浸润式 DUV 设备展开，而《Match Act》试图进一步向售后维护、备件支持与盟友合规口径对齐延伸，相当于把地缘规则直接嵌入半导体产线的全生命周期运维。一旦合规边界过度扩张，不仅会压缩设备商用于下一代 High-NA EUV 研发的现金流，还会迫使全球晶圆厂在成熟制程与车规芯片上重复建设「区域冗余产能」，最终推高全行业制造成本。'
      || char(10) || char(10)
      || '讨论引导：面对日益高频的半导体出口管制博弈，你认为全球芯片产业链最终会走向「成本高企的区域化平行体系」，还是会在商业利益与技术互补的倒逼下重新找到动态平衡点？'
      || char(10) || char(10)
      || '#ASML #芯片管制 #半导体供应链 #光刻机'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- VRT: https://www.vrt.be/vrtnws/nl/2026/12/22/asml-reactie-exportbeperkingen-match-act-vs/',
    'https://images.vrt.be/vrtnws_share/2026/12/22/67971c1c-192e-4d07-a9c3-55021c2f4d55.jpg',
    '["ASML","芯片管制","半导体供应链","光刻机"]',
    0,
    0,
    '2026-12-23T06:01:00.000Z',
    '2026-12-23T06:01:00.000Z'
  ),
  (
    'trend_20261223_0600_rolex_hong_kong_customer_data_breach',
    'official_trends',
    '劳力士香港客户系统惊传遭入侵！姓名、电话及电邮恐外泄，高端奢侈品 CRM 数据隔离与二次精准钓鱼风险拉响警报'
      || char(10) || char(10)
      || '据香港科技媒体 unwire 报道，劳力士（Rolex）香港近日向受影响客户发出安全通知，证实旗下客户管理系统遭到未经授权访问，可能导致客户姓名、联系电话及电子邮箱等个人联系资料外泄。劳力士方面强调，此次事件不涉及账户密码、银行户口或任何支付卡资料，并已启动应急调查与安全加固。'
      || char(10) || char(10)
      || '深度观察：许多企业往往误以为「未泄露密码与银行卡」就意味着风险可控，但在高净值奢侈品零售场景下，仅凭「真实姓名 + 手机号 + 邮箱 + 潜在名表客户标签」，就足以让黑产发起极高成功率的鱼叉式社会工程攻击（如伪造售后保养通知、虚假配货名额预约或冒充客服索要验证码）。近年来奢侈品与高端零售 CRM 频频成为攻击目标，根源在于门店预约、售后维修与总部会员系统之间接口林立且缺乏字段级加密与最小权限审计。对敏感 PII 实施静态脱敏、分段访问控制以及全链路异常查询熔断，已成高端零售数字化转型的必修课。'
      || char(10) || char(10)
      || '讨论引导：当品牌方在数据泄露通报中强调「仅泄露姓名和联系方式、未涉及财务信息」时，你认为监管机构是否应该对这类高危精准钓鱼素材的泄露施以同等严格的合规追责？'
      || char(10) || char(10)
      || '#数据泄露 #网络安全 #隐私保护 #劳力士'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- unwire: https://unwire.hk/2026/12/23/rolex-hong-kong-customer-data-breach/tech-secure/',
    'https://cdn.unwire.hk/wp-content/uploads/2026/12/fb_rolex-hong-kong-customer-data-breach.png',
    '["数据泄露","网络安全","隐私保护","劳力士"]',
    0,
    0,
    '2026-12-23T06:02:00.000Z',
    '2026-12-23T06:02:00.000Z'
  ),
  (
    'trend_20261223_0600_uob_kay_hian_data_breach_95000_clients',
    'official_trends',
    '大华继显数据泄露雪球越滚越大！新增约 1 万名客户受波及，累计影响升至 9.5 万人凸显券商事后取证与资产盘点之难'
      || char(10) || char(10)
      || '据新加坡《海峡时报》（The Straits Times）报道，区域知名券商大华继显（UOB Kay Hian）最新披露，针对 11 月 30 日发生的数据泄露事件进行深度取证复核后，发现新增约 1 万名客户资料受到波及，令本次安全事件累计受影响客户总数攀升至约 9.5 万人。'
      || char(10) || char(10)
      || '深度观察：安全事件爆发后出现「挤牙膏式」受影响人数上修，在大型金融与证券机构中屡见不鲜，背后暴露的往往不是隐瞒意愿，而是底层数据治理的工程债——当客户开户记录、历史归档表、区域分支库与第三方报表系统长期并存且缺乏统一的数据血缘（Data Lineage）映射时，应急响应团队很难在黄金 72 小时内精准定界攻击者的横向移动范围与外传文件清单。金融级基础设施只有把全量流量留存、不可篡改审计日志与自动化数据资产分类分级做到平时，才能在事故发生时实现分钟级影响面收敛。'
      || char(10) || char(10)
      || '讨论引导：券商与银行在遭遇数据泄露后屡次追加受影响客户名单，你认为最需要优先补齐的是「强制限时披露的监管罚则」，还是「要求金融机构定期演练数据资产血缘盘点与取证定界能力」？'
      || char(10) || char(10)
      || '#金融安全 #数据泄露 #券商合规 #信息安全'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- The Straits Times: https://www.straitstimes.com/business/uob-kay-hian-says-around-10000-more-clients-affected-in-nov-30-data-breach',
    'https://cassette.sphdigital.com.sg/image/straitstimes/003acfd3a4f185e390cca62141c9c2b00193fc44da42a6545b94afe54f2f2f60?t=og',
    '["金融安全","数据泄露","券商合规","信息安全"]',
    0,
    0,
    '2026-12-23T06:03:00.000Z',
    '2026-12-23T06:03:00.000Z'
  ),
  (
    'trend_20261223_0600_meta_muse_ai_whatsapp_privacy_backlash',
    'official_trends',
    '想删都删不掉！Meta 在 WhatsApp 强推全新 AI 助手「Muse」，欧洲用户掀隐私边界与「卸载攻略」搜索潮'
      || char(10) || char(10)
      || '据荷兰媒体 bnnvara 报道，Meta 近期在旗下即时通讯应用 WhatsApp 中强力推送全新 AI 助手「Muse」，且并未向普通用户提供彻底移除或关闭入口的选项。这一「默认常驻且渴望全面了解用户习惯」的设计在欧洲用户群体中迅速激起强烈反弹，「如何从 WhatsApp 移除 Muse AI」成为荷兰等地的热门搜索词。'
      || char(10) || char(10)
      || '深度观察：这起风波折射出消费级 AI 产品落地中最尖锐的冲突——「平台分发霸权」与「端到端加密通讯心理边界」的正面碰撞。WhatsApp 长期以私密、克制的端到端加密聊天工具立足，用户对聊天列表顶部常驻不可关闭的云端 AI 入口天然抱有极高警惕，担忧上下文元数据或误触交互被用于模型个性化画像。在欧盟 GDPR 与《数字市场法》（DMA）的高压审视下，大厂试图用「不可关闭的默认绑定」强拉 AI 日活（DAU），短期或许能刷出调用量，长期却在透支产品最核心的信任资产；把 AI 能力做成可显式开关、数据边界透明的「按需插件」，才是更可持续的工程与产品伦理。'
      || char(10) || char(10)
      || '讨论引导：当微信、WhatsApp 这类高频刚需通讯软件在界面核心位置强制塞入无法关闭的 AI 助手时，你会选择顺手尝鲜使用，还是会因为隐私焦虑与界面干扰而反感甚至寻找替代品？'
      || char(10) || char(10)
      || '#Meta #WhatsApp #AI隐私 #产品伦理'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- bnnvara: https://www.bnnvara.nl/joop/artikelen/muse-de-nieuwe-opdringerige-ai-assistent-van-meta-wil-alles-van-je-weten',
    'https://joop-bnnvara.cdn.prepr.io/28bjjzegucwu/w_1920,q_100/muse.jpg',
    '["Meta","WhatsApp","AI隐私","产品伦理"]',
    0,
    0,
    '2026-12-23T06:04:00.000Z',
    '2026-12-23T06:04:00.000Z'
  ),
  (
    'trend_20261223_0600_korea_first_arrest_ai_smart_glasses_exam_cheating',
    'official_trends',
    '佩戴 AI 智能眼镜连闯 7 场国考！韩国首例 AI 眼镜考场作弊拘捕案曝光，穿戴式多模态硬件正颠覆传统监考防线'
      || char(10) || char(10)
      || '据韩国《东亚日报》（동아일보）报道，庆尚南道梁山市一名 30 多岁男子涉嫌佩戴具备拍摄与实时通信功能的 AI 智能眼镜，在消防设备技师等国家职业资格考试中连续实施作弊多达 7 次，目前已被警方依法拘捕。这是韩国首次出现利用 AI 智能眼镜在国家级考试中作弊而被羁押的司法案例。'
      || char(10) || char(10)
      || '深度观察：从早期的微型耳机、针孔纽扣到如今外形与普通近视镜几乎无异的 AI 智能眼镜，消费级穿戴硬件的小型化与多模态大模型结合，正在让传统「肉眼巡考 + 金属探测器」的物理防作弊体系迅速失效。新一代智能眼镜不仅支持低功耗隐藏拍摄与第一视角 OCR 识题，还可配合骨传导或极微弱定向音频实时播报大模型解题答案，连无线频谱监测也面临蓝牙低功耗（BLE）与隐蔽中继的识别难题。未来高利害国家考试与专业认证考场，恐怕不得不引入光学镜架红外/反光特征检测、全频段微弱信号定位，甚至从命题机制上减少纯记忆题、转向实操与开放式问答评估。'
      || char(10) || char(10)
      || '讨论引导：随着外观几乎无法用肉眼分辨的 AI 智能眼镜走向大众普及，你认为未来重要考试应该「全面升级入场光学与频谱安检甚至统一配发考场平光/验光镜」，还是「彻底改革考核方式，从闭卷背诵转向重实操与面试」？'
      || char(10) || char(10)
      || '#AI眼镜 #智能穿戴 #考场反作弊 #科技治理'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- 동아일보: https://www.donga.com/news/Society/article/all/20261223/135253340/2',
    'https://dimg.donga.com/wps/NEWS/IMAGE/2026/12/23/135253328.3.jpg',
    '["AI眼镜","智能穿戴","考场反作弊","科技治理"]',
    0,
    0,
    '2026-12-23T06:05:00.000Z',
    '2026-12-23T06:05:00.000Z'
  ),
  (
    'trend_20261223_0600_us_federal_gov_joins_states_roblox_lawsuit',
    'official_trends',
    '美国联邦政府首次下场起诉 Roblox！联合犹他与宾夕法尼亚州直指未成年人防护失职，UGC 游戏平台安全合规全面升级'
      || char(10) || char(10)
      || '据英国《卫报》（The Guardian）报道，美国联邦政府首次正式加入犹他州与宾夕法尼亚州针对在线游戏创作平台 Roblox 的联合诉讼。诉状指控该平台在保护未成年人免受不当内容与恶意接触方面存在严重失职，并在安全防护宣传上误导家长，令全球 UGC 游戏生态的合规压力再度升级。'
      || char(10) || char(10)
      || '深度观察：Roblox 坐拥数千万日活未成年用户与数百万由社区生成的虚拟体验空间，本质上是一个实时并发的「超大规模三维社交与内容分发平台」。传统依赖关键词过滤与事后人工举报的审核管线，在面对实时语音聊天、自定义 3D 场景拼接以及隐蔽站外引流时存在天然滞后。此次联邦层面介入诉讼，意味着欧美对未成年人数字安全的监管正从「鼓励平台自律」转向「强制安全基线与算法问责」——包括更严格的年龄核验（Age Assurance）、实时多模态语音/图像风控拦截以及默认封闭陌生人社交权限，势必显著抬高所有 UGC 平台的安全工程投入门槛。'
      || char(10) || char(10)
      || '讨论引导：针对未成年人高度聚集的 UGC 游戏与社交平台，你认为最有效的保护防线应该是「平台端强制高精度年龄核验与默认禁用陌生人语音/私信」，还是「通过设备操作系统级家长控制统一管理权限」？'
      || char(10) || char(10)
      || '#Roblox #未成年人保护 #游戏监管 #内容审核'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- The Guardian: https://www.theguardian.com/games/2026/dec/22/roblox-utah-pennsylvania-federal-government-lawsuit',
    'https://i.guim.co.uk/img/media/67c33c227ffd552391b832c5ad3aaf6d71f98f49/47_0_4175_3340/master/4175.jpg?width=1200&height=630&quality=85&auto=format&fit=crop&precrop=40:21,offset-x50,offset-y0&overlay-align=bottom%2Cleft&overlay-width=100p&overlay-base64=L2ltZy9zdGF0aWMvb3ZlcmxheXMvdGctZGVmYXVsdC5wbmc&enable=upscale&s=efe163a3f8307146fc9169e29ee6e78f',
    '["Roblox","未成年人保护","游戏监管","内容审核"]',
    0,
    0,
    '2026-12-23T06:06:00.000Z',
    '2026-12-23T06:06:00.000Z'
  ),
  (
    'trend_20261223_0600_stripe_ireland_revenue_tax_structure_disclosure',
    'official_trends',
    '透视支付巨头 Stripe 爱尔兰财报！跨境营收、研发投入与税务架构细节浮出水面，全球金融科技独角兽的合规样本引热议'
      || char(10) || char(10)
      || '据《爱尔兰时报》（The Irish Times）报道，爱尔兰最新公开的企业财务申报文件罕见披露了全球支付基础设施巨头 Stripe 在当地运营实体的营收规模、研发开支及税务安排细节。作为由爱尔兰裔科里森兄弟创立并在都柏林设立双总部的超级独角兽，这份财报随即引发外界对跨境金融科技企业全球税负结构与合规透明度的深入讨论。'
      || char(10) || char(10)
      || '深度观察：对于服务全球数百万商户的支付清结算平台而言，跨境营收确认与税务架构从来不只是财务筹划问题，而是与金融牌照布局、多币种资金池调度及本地研发中心选址深度耦合的系统工程。在全球经合组织（OECD）推进 15% 全球最低企业税率（Pillar Two）的新周期里，过去依赖单一低税率洼地归集知识产权利润的模式正加速退场；像 Stripe 这样在爱尔兰重仓真实工程研发团队、合规风控中心与本地支付清算实体，将「实质性经济活动」与欧洲业务枢纽绑定，正成为新一代跨国科技巨头稳健应对全球税务透明化浪潮的标准范式。'
      || char(10) || char(10)
      || '讨论引导：在全球最低税率框架逐步落地的背景下，你认为跨国科技与金融科技巨头选择海外双总部时，最核心的考量会从「税收优惠」彻底转向「顶尖工程人才密度与监管牌照便利度」吗？'
      || char(10) || char(10)
      || '#Stripe #金融科技 #跨境支付 #企业税务'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- The Irish Times: https://www.irishtimes.com/business/2026/12/22/a-peek-inside-stripe/',
    'https://www.irishtimes.com/resizer/v2/5ZGRD32FE7MCY25DVBCIV37J4Q.jpg?smart=true&auth=37657bb6a148e1db785180dad048868c7247d3c4b737bbff6ca86f520ab96f26&width=1200&height=630',
    '["Stripe","金融科技","跨境支付","企业税务"]',
    0,
    0,
    '2026-12-23T06:07:00.000Z',
    '2026-12-23T06:07:00.000Z'
  ),
  (
    'trend_20261223_0600_australia_2b_wind_battery_project_fast_approval',
    'official_trends',
    '从递交到连闯三关仅数月！澳洲 20 亿澳元大型「风电+储能」一体化项目火速获批，刷新清洁能源基建审批纪录'
      || char(10) || char(10)
      || '据澳大利亚能源媒体 Renew Economy 报道，一项总投资高达 20 亿澳元的大型风电配储一体化项目，从今年 9 月正式递交规划申请到 12 月便迅速集齐州政府与联邦层面的三项关键审批绿灯，以远超行业常规周期的速度刷新了澳大利亚大型清洁能源基础设施的审批效率纪录。'
      || char(10) || char(10)
      || '深度观察：在全球能源转型进程中，限制新能源装机放量的往往早已不是风机或锂电成本，而是动辄三五年的环评审批与电网并网排队「软瓶颈」。此次澳洲 20 亿澳元项目得以闪电过关，关键在于两点工程与制度协同：一是采用「风电 + 大容量构网型电池储能（BESS）」原生一体化设计，主动消纳间歇性出力波动并提供电网调频支撑，大幅减轻了电网运营商的接入顾虑；二是州与联邦环评流程的并行化与前期社区生态数据前置透明化，证明只要打通审批堵点并配齐储能调节能力，大型可再生能源完全能跑出堪比基建冲刺的落地节奏。'
      || char(10) || char(10)
      || '讨论引导：在加速煤电退役与算力用电激增的双重压力下，你认为未来推动新能源项目提速最关键的一环是「标配大规模构网型储能解决并网难题」，还是「大幅精简跨部门环评与土地审批流程」？'
      || char(10) || char(10)
      || '#风电储能 #新能源基建 #清洁能源 #澳大利亚'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Renew Economy: https://reneweconomy.com.au/massive-2-billion-wind-and-battery-project-secures-state-and-federal-approvals-in-less-than-4-months/',
    'https://reneweconomy.com.au/wp-content/uploads/2026/12/DJI_0738-copy.jpeg',
    '["风电储能","新能源基建","清洁能源","澳大利亚"]',
    0,
    0,
    '2026-12-23T06:08:00.000Z',
    '2026-12-23T06:08:00.000Z'
  ),
  (
    'trend_20261223_0600_rockstar_gta6_legacy_character_narrative_design',
    'official_trends',
    'Rockstar 揭秘《GTA 6》经典角色回归幕后！顶级 3A 开放世界如何在「老玩家情怀」与「新世代叙事节奏」间走钢丝'
      || char(10) || char(10)
      || '据游戏媒体 IGN 报道，Rockstar Games 开发团队近日接受专访，揭秘了在《GTA 6》主线故事中安排系列经典角色重磅回归的创作考量。团队详述了这一角色为何能自然融入新作的时代语境与双主角情感弧线，迅速在全球玩家社区点燃关于 3A 开放世界叙事设计的深度讨论。'
      || char(10) || char(10)
      || '深度观察：对于跨越二十余年的超级游戏 IP 而言，引入前作经典角色历来是一把双刃剑——生硬客串容易沦为廉价的「粉丝向彩蛋（Fan Service）」，还会抬高新玩家的剧情理解门槛；而真正高明的叙事工程，是把老角色作为连接不同世代城市生态与时代讽刺的「活体坐标系」。在《GTA 6》这样拥有高度动态 NPC 生态与庞大支线状态机的现代开放世界里，叙事团队必须同时兼顾老粉的记忆触发点、新玩家的独立体验完整性以及主线/探索节奏的无缝衔接，这背后考验的不仅是编剧功力，更是工业级任务管线与演出资产的精密编排。'
      || char(10) || char(10)
      || '讨论引导：在游玩《GTA》这类长寿经典游戏系列的全新正统续作时，你更期待「前作人气角色深度参与主线带来情怀暴击」，还是更希望「彻底启用全新角色班底讲一个零包袱的新故事」？'
      || char(10) || char(10)
      || '#GTA6 #Rockstar #游戏叙事 #开放世界'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- IGN: https://www.ign.com/articles/rockstar-explains-why-it-brought-back-that-character-in-gta-6s-story',
    'https://assets-prd.ignimgs.com/2026/12/22/gta-6-jason-gun-1797959430619.jpg?width=1280&format=jpg&auto=webp&quality=80',
    '["GTA6","Rockstar","游戏叙事","开放世界"]',
    0,
    0,
    '2026-12-23T06:09:00.000Z',
    '2026-12-23T06:09:00.000Z'
  ),
  (
    'trend_20261223_0600_indonesia_commuter_rail_shift_japan_to_china',
    'official_trends',
    '从日本二手列车转向中国新造列车！日媒深度复盘印尼通勤铁路采购变局：全球轨交竞争已进入全生命周期效率决战'
      || char(10) || char(10)
      || '据日本财经媒体《钻石周刊 Online》（ダイヤモンド・オンライン）深度报道，随着印尼政府明确叫停日本二手通勤列车进口，雅加达都市圈通勤铁路的新造列车采购格局发生结构性逆转，中国轨交制造企业在新车订单中已拿下过半份额。日媒反思指出，一味抱怨竞争对手无法赢回市场，真正决定胜负的是交付周期、综合造价与本土化协作能力。'
      || char(10) || char(10)
      || '深度观察：长期以来，日本轨交凭借超高准点率与极佳的二手车残值在东南亚建立起稳固生态，但当雅加达等特大城市迈入日均百万级客流的高密度扩张期，老旧二手车在备件停产、空调能耗、车体寿命与信号系统现代化改造上的隐性运维成本开始急剧放大。反观中国轨交产业链，依托国内超大规模地铁与城际网络锤炼出的模块化平台、极速交付周期以及配套融资与技术转移方案，在「新车总拥有成本（TCO）+ 快速上量」维度形成了降维打击。全球高端装备出海的竞争，已彻底从单纯比拼历史口碑，转向比拼全产业链响应速度与本地化协同深度。'
      || char(10) || char(10)
      || '讨论引导：在发展中国家加速推进城市轨道交通现代化的进程中，你认为采购方最看重的核心指标会是「极具性价比与交付速度的新造列车方案」，还是「长期积累的品牌信誉与全周期维保体系」？'
      || char(10) || char(10)
      || '#轨道交通 #中国制造 #印尼铁路 #高端装备出海'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- ダイヤモンド・オンライン: https://diamond.jp/articles/-/406558',
    'https://dol.ismcdn.jp/mwimgs/b/1/-/img_b16ba643516b2ac5c7088a12ea88c7e3235650.jpg',
    '["轨道交通","中国制造","印尼铁路","高端装备出海"]',
    0,
    0,
    '2026-12-23T06:10:00.000Z',
    '2026-12-23T06:10:00.000Z'
  ),
  (
    'trend_20261223_0600_qatar_airways_cargo_31st_boeing_777_freighter',
    'official_trends',
    '第 31 架波音 777 全货机正式入列！卡塔尔航空货运逆势加码宽体机队，跨境电商与精密算力硬件重塑全球航空物流'
      || char(10) || char(10)
      || '据航空货运专业媒体 Air Cargo News 报道，全球领先的航空货运运营商卡塔尔航空货运（Qatar Airways Cargo）日前正式接收第 31 架全新波音 777F 全货机。依托多哈枢纽连接亚欧非美的区位优势，该公司正持续扩充远程宽体全货机运力，以承接跨境电商、医药冷链及高价值科技供应链的旺盛空运需求。'
      || char(10) || char(10)
      || '深度观察：在海运航线受地缘扰动频发、而 AI 服务器整机、半导体晶圆设备与跨境直邮小包对时效要求极致严苛的当下，具备百吨级业载与超远程航程的宽体全货机（尤其是高燃油效率的双发 777F）已成为全球供应链最稀缺的「硬通货」资产。相比客机腹舱受限于旅游淡旺季航线结构，全货机机队能按制造业与电商波峰灵活编排包机与高频定班，并支持温控、超重精密机柜等特种装载规范。持续押注全货机规模与数字化舱位动态定价系统，正是中东超级枢纽航司锁定全球高毛利物流份额的核心护城河。'
      || char(10) || char(10)
      || '讨论引导：随着跨境电商直邮与 AI 硬件全球交付对时效的极致追求，你认为未来五年航空货运会凭借「全货机扩编 + 数字化履约」持续抢占高价值贸易份额，还是会受制于高昂的燃油与碳排放合规成本？'
      || char(10) || char(10)
      || '#航空货运 #波音777 #跨境物流 #全球供应链'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Air Cargo News: https://www.aircargonews.net/freighter-operator/2026/12/qatar-airways-cargo-adds-31st-boeing-777-freighter/',
    'https://www.aircargonews.net/wp-content/uploads/2026/12/Qatar-Airways-Cargo-Boeing-777F-aerospace-livery.jpg',
    '["航空货运","波音777","跨境物流","全球供应链"]',
    0,
    0,
    '2026-12-23T06:11:00.000Z',
    '2026-12-23T06:11:00.000Z'
  ),
  (
    'trend_20261223_0600_south_australia_preventive_power_shutoff_fire_risk',
    'official_trends',
    '为防山火主动拉闸断电数千户！南澳电网运营商回应预警不足质疑，极端气候下「预防性断电」考验现代电网韧性'
      || char(10) || char(10)
      || '据澳大利亚广播公司 ABC News 报道，面对灾难级山火气象条件，南澳大利亚电网运营商 SA Power Networks 采取「最后手段」，紧急主动切断数千户居民与商业用户的供电，以防止强风吹断架空输电线路产生电弧引燃山火。然而部分民众与商户质疑停电提前通知不足，引发围绕极端天气下电网应急决策与告警触达机制的激烈讨论。'
      || char(10) || char(10)
      || '深度观察：「公共安全预防性断电（PSPS）」正在成为加州、澳洲等山火高发区电网的无奈常态——本质上是在「局部停电导致的民生与冷链损失」和「线路火花引爆毁灭性山火」之间做极限风险权衡。从电力系统工程角度看，仅靠粗放的整条馈线拉闸远远不够，真正的治本方向在于三层升级：一是高危林区逐步推进架空线绝缘包覆或入地改造；二是部署具备毫秒级故障电弧熄灭能力的智能重合闸与分段开关，缩小停电波及半径；三是打通气象数值预报与用户端多渠道实时告警系统，并鼓励家庭光储微电网在主动断电窗口期实现离网保电。'
      || char(10) || char(10)
      || '讨论引导：面对极端高温强风带来的山火隐患，你认为电网公司「宁可提前主动断电也要杜绝线路起火」是负责任的底线思维，还是应该优先通过加大地下电缆和社区微电网投入来避免动辄大面积停电？'
      || char(10) || char(10)
      || '#智能电网 #防灾应急 #极端气候 #能源韧性'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- ABC News: https://www.abc.net.au/news/2026-12-23/sa-power-outage-absolute-last-resort-catastrophic-fire-condition/107530822',
    'https://live-production.wcms.abc-cdn.net.au/7e7b45cdd8ba83621bf98bb40a1f89e8?impolicy=wcms_watermark_news&cropH=1080&cropW=1920&xPos=0&yPos=0&width=862&height=485&imformat=generic',
    '["智能电网","防灾应急","极端气候","能源韧性"]',
    0,
    0,
    '2026-12-23T06:12:00.000Z',
    '2026-12-23T06:12:00.000Z'
  ),
  (
    'trend_20261223_0600_germany_agnes_grid_fees_industrial_battery_storage',
    'official_trends',
    '新电网费机制几乎吞噬削峰红利！德媒警示 AgNes 规则重塑工商业储能账本，倒逼电池资产转向自动化电力现货交易'
      || char(10) || char(10)
      || '据德语区权威光伏储能媒体 pv magazine Deutschland 援引 Scale Energy 最新测算报道，计划自 2029 年起实施的德国新电网费机制（AgNes）将大幅压缩工商业电池储能系统原本依靠「削峰填谷减免需量电费」所获取的收益空间，倒逼工业储能运营商必须转向自动化电力现货交易与电网辅助服务套利以弥补回报缺口。'
      || char(10) || char(10)
      || '深度观察：这为全球工商业储能行业上了一堂极为硬核的商业模式课——凡是高度依赖单一政策补贴或静态电价套利（如传统削峰省容需电费）的硬件资产，一旦遇到电网费率机制改革，IRR 便可能瞬间腰斩。随着欧洲新能源渗透率走高、日内负电价与尖峰电价剧烈震荡，储能系统的核心价值正从「硬件电池堆砌」转向「能源管理系统（EMS）+ 算法交易能力」：能够基于电价预测模型、电池衰减成本约束与毫秒级响应接口，自动在日前/日内现货市场和一次调频（FCR）之间动态切换最优策略的软件驱动型储能，才能真正穿越政策周期。'
      || char(10) || char(10)
      || '讨论引导：当工商业储能从「装上就能靠固定峰谷价差躺赚」迈入「必须接入自动化电力交易与虚拟电厂（VPP）博弈」的新阶段，你认为未来行业胜出的会是电池硬件大厂，还是掌握顶尖电价预测与调度算法的能源软件公司？'
      || char(10) || char(10)
      || '#工商业储能 #电力市场 #德国能源 #虚拟电厂'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- pv magazine Deutschland: https://www.pv-magazine.de/2026/12/17/scale-energy-agnes-frisst-ersparnisse-bei-netzentgelten-fuer-industriespeicher-fast-auf-stromhandel-zur-kompensation-nutzen/',
    'https://www.pv-magazine.de/wp-content/uploads/2026/12/Abb3_Verteilung_Ersparnis_und_verbleibender_Anteil-scaled-e1797518953547.png',
    '["工商业储能","电力市场","德国能源","虚拟电厂"]',
    0,
    0,
    '2026-12-23T06:13:00.000Z',
    '2026-12-23T06:13:00.000Z'
  ),
  (
    'trend_20261223_0600_playstation_store_january_sale_digital_pricing',
    'official_trends',
    '数千款 PS5/PS4 游戏开启一月大促、多款高分佳作跌破 10 欧元！主机数字商店深度折扣背后的动态定价与长尾留存算盘'
      || char(10) || char(10)
      || '据西班牙游戏媒体 VidaExtra 报道，索尼 PlayStation Store 正式启动年度重磅「一月大促（Rebajas de enero）」，覆盖数千款 PS5 与 PS4 数字版游戏及 DLC，其中多款口碑极佳的精品大作直接跌破 10 欧元心理门槛，迅速点燃主机玩家年末囤货与补票热情。'
      || char(10) || char(10)
      || '深度观察：主机游戏数字发行占比早已突破七成，像 PlayStation Store「一月大促」这样的周期性大规模折扣，实质上是一套高度精细化的「价格歧视 + 生命周期变现（LTV）」系统。新发售阶段以 70 欧元原价收割核心首发玩家，发售半年至两年后通过阶梯折扣、会员叠加优惠以及 10 欧元以下超低门槛，精准激活价格敏感型长尾人群；更重要的是，老游戏低价「引流」能显著拉动玩家开机时长、续费 PS Plus 订阅服务，并为同 IP 续作或 DLC 预热用户池，让数字商店成为比硬件销售更稳健的现金牛引擎。'
      || char(10) || char(10)
      || '讨论引导：在主机数字商店动辄打折到「骨折价」的今天，面对心仪的 3A 大作，你是会在发售首日原价冲锋的「首发党」，还是淡定把游戏放进愿望单、静待年度大促 10 欧元档再入手的「等等党」？'
      || char(10) || char(10)
      || '#PlayStation #数字游戏 #游戏定价 #主机生态'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- VidaExtra: https://www.vidaextra.com/ps5/playstation-store-arranca-sus-rebajas-enero-miles-descuentos-estos-nueve-juegazos-ps5-ps4-10-euros',
    'https://i.blogs.es/975ce1/ball-x-pit/1366_2000.jpeg',
    '["PlayStation","数字游戏","游戏定价","主机生态"]',
    0,
    0,
    '2026-12-23T06:14:00.000Z',
    '2026-12-23T06:14:00.000Z'
  ),
  (
    'trend_20261223_0600_apple_tv_foundation_asimov_scifi_streaming',
    'official_trends',
    '弥补《我，机器人》二十年遗憾？影评盛赞 Apple TV+ 科幻史诗《基地》高水准还原阿西莫夫宇宙，凸显科技巨头长线 IP 打法'
      || char(10) || char(10)
      || '据影视娱乐媒体 ScreenRant 报道，海外影评界近期热议 Apple TV+ 旗舰科幻剧集《基地》（Foundation）在构建阿西莫夫宏大宇宙世界观、机器人法则思辨与顶级硬科幻视效上的出色表现，并将其与当年威尔·史密斯主演、斩获 3.53 亿美元票房但偏离原著内核的《我，机器人》形成鲜明对比。'
      || char(10) || char(10)
      || '深度观察：在流媒体普遍陷入「一季不火立刻砍剧」的短期流量焦虑时，Apple TV+ 却反其道而行之，持续砸下重金深耕《基地》《人生切割术》《羊毛战记》等高预算硬科幻长线剧集。这背后并非单纯的影视情怀，而是典型的「生态品牌溢价」策略：苹果并不指望流媒体订阅单独扛起集团利润，而是通过电影级杜比视界与空间音频制作的标杆级科幻内容，持续强化 Apple 硬件生态与高端科技审美的心智绑定。用极高工业标准慢慢熬出能穿越十年的旗舰 IP，或许正是科技巨头做内容最难以被传统片厂复制的耐心壁垒。'
      || char(10) || char(10)
      || '讨论引导：像阿西莫夫《基地》、刘慈欣《三体》这类时间跨度宏大、设定极其硬核的经典科幻名著，你认为更适合「拍成节奏紧凑的院线大片」，还是由流媒体投入重金「打磨多季长篇剧集」来徐徐展开？'
      || char(10) || char(10)
      || '#AppleTV #基地 #硬科幻 #流媒体战略'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- ScreenRant: https://screenrant.com/foundation-apple-tv-i-robot-will-smith-asimov-adaptation/',
    'https://static0.srcdn.com/wordpress/wp-content/uploads/2026/12/30293fd2-0d4b-407a-a7a4-735d14113ec2.jpeg?w=1600&h=900&fit=crop',
    '["AppleTV","基地","硬科幻","流媒体战略"]',
    0,
    0,
    '2026-12-23T06:15:00.000Z',
    '2026-12-23T06:15:00.000Z'
  ),
  (
    'trend_20261223_0600_cold_moon_2026_christmas_eve_supermoon',
    'official_trends',
    '2026 年最近满月登场！平安夜前夕迎来「寒月超级月亮（Cold Moon）」，年末天象奇观再成手机长焦与计算摄影大考'
      || char(10) || char(10)
      || '据英国广播公司 BBC 天气频道报道，2026 年全年距离地球最近的满月——「寒月超级月亮（Cold Moon）」将于平安夜前夕点亮夜空。由于满月时刻恰逢月球运行至近地点附近，其视直径比普通满月更大、视觉亮度显著提升，迅速引爆全球天文爱好者与摄影玩家的观月攻略热潮。'
      || char(10) || char(10)
      || '深度观察：每逢超级月亮登场，社交媒体都会同步上演一场「手机长焦计算摄影阅兵」。在极暗夜空与高亮度月面并存的超高动态范围（HDR）场景下，如何避免月面过曝成惨白圆盘、同时清晰还原环形山与月海纹理，高度考验潜望式长焦光学素质、多帧对齐降噪以及 AI 语义超分算法的边界控制。过去几年关于「手机拍月亮究竟是光学还原还是 AI 贴图」的争议不断，也促使影像厂商逐步转向更透明的物理光学 + 适度计算增强路线，让普通人抬头举起手机就能定格兼具真实感与细节的天文瞬间。'
      || char(10) || char(10)
      || '讨论引导：今晚或明晚你会抬头赏月并用手机拍下这轮年末「寒月超级月亮」吗？对于手机长焦拍月亮，你更看重「绝对忠于光学底片的真实质感」，还是不介意「AI 超分帮忙把环形山细节拉满」？'
      || char(10) || char(10)
      || '#超级月亮 #天文观测 #计算摄影 #寒月'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- BBC: https://www.bbc.co.uk/weather/articles/crly5zexykv0o',
    'https://ichef.bbci.co.uk/ace/branded_weather/1200/cpsprodpb/c1b8/live/e1234b20-ee35-11f1-9d3a-1beaa81e5006.jpg',
    '["超级月亮","天文观测","计算摄影","寒月"]',
    0,
    0,
    '2026-12-23T06:16:00.000Z',
    '2026-12-23T06:16:00.000Z'
  ),
  (
    'trend_20261223_0600_space_vacuum_temperature_thermal_engineering',
    'official_trends',
    '宇宙真空到底有多冷？法国科普拆解太空「温度」物理本质，揭开卫星与未来太空算力散热的硬核热控难题'
      || char(10) || char(10)
      || '据法国科普媒体 Ça m''intéresse（Caminteresse）报道，围绕「太空真空中究竟是多少度」这一经典物理问题，文章通俗解析了真空环境下「温度」的本质差异：尽管宇宙微波背景辐射温度低至约 -270.45°C，但由于深空几乎不存在空气分子进行对流与热传导，航天器向阳面受太阳直射可飙升至逾 +120°C，而背阴面则骤降至 -150°C 以下。'
      || char(10) || char(10)
      || '深度观察：这一看似基础的物理常识，恰恰是航天工程与当下热门的「太空数据中心/在轨 AI 算力」面临的最大物理瓶颈之一。很多人误以为把高功耗 GPU 服务器送上冰冷太空就能「免费液冷散热」，现实却恰恰相反——在真空中没有空气可吹走热量，芯片产生的废热唯一出路就是依靠热辐射（遵循斯特藩-玻尔兹曼定律，与绝对温度四次方成正比）。这意味着高功率卫星和轨道计算节点不仅需要昂贵的多层镀铝聚酰亚胺隔热毯（MLI）与两相流热管来均衡向阳/背阴面数百度的剧烈热冲击，还必须展开面积极其庞大的辐射散热翼板，热控系统往往直接决定了空间载荷的功耗上限与寿命。'
      || char(10) || char(10)
      || '讨论引导：了解了真空环境下「无法靠对流散热、只能靠辐射排热」的严苛热力学约束后，你认为近年科技界热议的「把高功耗 AI 数据中心搬到太空轨道运行」是可行的远期终局，还是短期内难以跨越热控与维护成本的科幻构想？'
      || char(10) || char(10)
      || '#航天热控 #物理科普 #太空算力 #卫星工程'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Caminteresse: https://www.caminteresse.fr/sciences/espace-quelle-temperature-fait-il-dans-le-vide-spatial-11206211/',
    'https://www.caminteresse.fr/imgre/fit/~1~cam~2026~11~30~09ff001a-433b-4314-918d-ed1488811ce1.jpg/1200x630/focus-point/50%2C50/espace-quelle-temperature-fait-il-dans-le-vide-spatial.jpg',
    '["航天热控","物理科普","太空算力","卫星工程"]',
    0,
    0,
    '2026-12-23T06:17:00.000Z',
    '2026-12-23T06:17:00.000Z'
  ),
  (
    'trend_20261223_0600_us_cdc_five_point_plan_measles_elimination',
    'official_trends',
    '麻疹病例创纪录倒逼防线重建！美国 CDC 公布五点行动计划，力拼通过数据联防与接种率修复重夺消除认证'
      || char(10) || char(10)
      || '据新加坡《海峡时报》（The Straits Times）报道，面对近期麻疹确诊病例创下新高及部分地区儿童常规疫苗接种率下滑的严峻形势，美国疾病控制与预防中心（CDC）正式推出五点行动计划，拟通过强化跨州疫情实时监测、扩大社区疫苗可及性与精准公卫沟通，力争重新赢回麻疹消除认证地位。'
      || char(10) || char(10)
      || '深度观察：麻疹是人类已知传染性最强的呼吸道病毒之一（基本传染数 R0 可达 12–18），维持群体免疫屏障通常需要超过 95% 的高覆盖接种率，哪怕局部社区接种率出现几个百分点的「免疫洼地」，极易迅速演变为跨区域聚集性暴发。从公共卫生数字化工程视角看，此次五点计划的成败不仅取决于疫苗供应链本身，更高度依赖底层传染病监测基础设施的现代化——包括打通联邦与各州医院电子病历（EHR）的自动病例上报接口、借助废水基因组监测实现无症状早期预警，以及通过数据透明化对抗社交媒体医疗谣言，重建公众对循证医学的信任。'
      || char(10) || char(10)
      || '讨论引导：在社交媒体信息高度碎片化的今天，面对疫苗接种率下滑带来的传染病反弹风险，你认为公共卫生体系最紧迫的是「升级跨区域疫情早期监测数据网络」，还是「创新面向普通家庭的透明科普与基层医疗信任机制」？'
      || char(10) || char(10)
      || '#公共卫生 #CDC #疫苗免疫 #疫情监测'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- The Straits Times: https://www.straitstimes.com/world/united-states/us-cdc-sets-out-plan-to-regain-measles-elimination-status',
    'https://cassette.sphdigital.com.sg/image/straitstimes/827e536c855fd72c6e9b93d3f4ea7e3ffd198b8b7b70d0d6bde3fccc6d4e896a?t=og',
    '["公共卫生","CDC","疫苗免疫","疫情监测"]',
    0,
    0,
    '2026-12-23T06:18:00.000Z',
    '2026-12-23T06:18:00.000Z'
  ),
  (
    'trend_20261223_0600_taiwan_central_bank_year_of_goat_coin_set',
    'official_trends',
    '2450 元维持天价、发行量骤减 2 万套！台湾央行「羊年生肖套币」缩量开抢，稀缺发售机制再考金融级高并发与防黄牛系统'
      || char(10) || char(10)
      || '据 Yahoo 股市报道，台湾央行正式亮相第三轮「羊年生肖纪念套币」，单套售价维持新台币 2,450 元的历史高位，但总发行量由去年的 9 万套大幅缩减 2 万套至 7 万套，并同步采用线上预购与临柜销售双轨模式，引发收藏玩家对中签难度攀升及二级市场溢价的热烈讨论。'
      || char(10) || char(10)
      || '深度观察：在金银贵金属价格高位震荡与实体钱币收藏群体代际更迭的背景下，发行方通过「稳高价 + 缩量 22%」主动管理供给稀缺性，意在稳住套币的收藏溢价与品牌口碑。而从互联网系统工程视角看，这种极具确定性套利预期的限量线上申购，历来是检验银行级高并发架构与反作弊风控的「压力试金石」——如何在瞬时流量洪峰下避免「排队卡死」，同时通过实名强校验、行为特征风控与公平抽签队列替代纯拼手速的「秒杀」来拦截脚本黄牛，决定了普通真实藏家能否获得体面、公平的申购体验。'
      || char(10) || char(10)
      || '讨论引导：面对限量纪念币、热门球鞋或演唱会门票这类供不应求的稀缺商品发售，你更支持「拼手速和网速的先到先得秒杀制」，还是「限期实名登记后全员公开摇号抽签制」？'
      || char(10) || char(10)
      || '#生肖套币 #限量发售 #防黄牛 #收藏投资'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Yahoo股市: https://tw.stock.yahoo.com/news/%E7%B6%AD%E6%8C%81%E5%A4%A9%E5%83%B9%E4%BD%86%E6%9B%B4%E9%9B%A3%E6%90%B6%EF%BC%9F%E5%A4%AE%E8%A1%8C%E7%BE%8A%E5%B9%B4%E5%A5%97%E5%B9%A32450%E5%85%83-%E5%A5%97%E6%95%B8%E5%A4%A7%E6%B8%9B2%E8%90%AC%E5%A5%97-021057152.html',
    'https://s.yimg.com/lo/mysterio/api/307e58f77ae411a30b8276cf8a2a18b25eca75f0ea8454259a836f94a2b77ebb/lightyear_networkapi/resizefill_w1200%3Bquality_80%3Bformat_jpg/https%3A%2F%2Fd29szjachogqwa.cloudfront.net%2Fimages%2Fuser-uploaded%2F2026-12-23-100708_2198.png',
    '["生肖套币","限量发售","防黄牛","收藏投资"]',
    0,
    0,
    '2026-12-23T06:19:00.000Z',
    '2026-12-23T06:19:00.000Z'
  ),
  (
    'trend_20261223_0600_dune_part_3_vieshow_imax_craft_poster_collectible',
    'official_trends',
    '砂皮纸质感 + IMAX 烫金打凹！威秀影城祭出《沙丘：第三部》工艺珍藏海报套票，线下院线以实体美学重构观影溢价'
      || char(10) || char(10)
      || '据台湾媒体《自由娱乐》报道，伴随科幻史诗终章《沙丘：第三部》热度飙升，威秀影城正式开卖影迷专属珍藏套票，随票附赠采用特制砂皮纸材质、结合 IMAX 标志局部烫金与主角轮廓精密打凹（Debossing）印刷工艺的 A3 限定工艺海报，在影迷与平面设计圈迅速掀起抢票收藏热潮。'
      || char(10) || char(10)
      || '深度观察：在流媒体高清点播高度普及的今天，线下影院单靠「提前两个月看片」的时间窗口已越来越难以支撑高票价溢价，真正能把观众拉回 IMAX 巨幕厅的，是「极致视听仪式感 + 不可复制的实体触感记忆」。威秀影城将《沙丘》标志性的厄拉科斯荒漠意象转译为真实可触摸的砂皮纸肌理、金属烫金光泽与立体凹凸压纹，实质上是把传统电影票根升级为具备高社交晒图价值与收藏属性的「轻量级艺术版画」。这种「特效厅体验 + 高工艺实体周边」的复合消费设计，正成为亚洲院线抵御流媒体冲击、拉升首周上座率与客单价的标杆打法。'
      || char(10) || char(10)
      || '讨论引导：为了高质感特种纸、烫金打凹的限定工艺海报或纪念票根，你是否愿意专门多花预算选择 IMAX/杜比影院的「影迷收藏套票」去电影院二刷甚至三刷心仪的大片？'
      || char(10) || char(10)
      || '#沙丘3 #IMAX #实体周边 #院线体验'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- 自由娛樂: https://ent.ltn.com.tw/news/breakingnews/5681313',
    'https://img.ltn.com.tw/Upload/ent/page/800/2026/12/23/5681313_1.jpg',
    '["沙丘3","IMAX","实体周边","院线体验"]',
    0,
    0,
    '2026-12-23T06:20:00.000Z',
    '2026-12-23T06:20:00.000Z'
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
  'trend_20261223_0600_asml_warns_us_match_act_chip_export_rules',
  'trend_20261223_0600_rolex_hong_kong_customer_data_breach',
  'trend_20261223_0600_uob_kay_hian_data_breach_95000_clients',
  'trend_20261223_0600_meta_muse_ai_whatsapp_privacy_backlash',
  'trend_20261223_0600_korea_first_arrest_ai_smart_glasses_exam_cheating',
  'trend_20261223_0600_us_federal_gov_joins_states_roblox_lawsuit',
  'trend_20261223_0600_stripe_ireland_revenue_tax_structure_disclosure',
  'trend_20261223_0600_australia_2b_wind_battery_project_fast_approval',
  'trend_20261223_0600_rockstar_gta6_legacy_character_narrative_design',
  'trend_20261223_0600_indonesia_commuter_rail_shift_japan_to_china',
  'trend_20261223_0600_qatar_airways_cargo_31st_boeing_777_freighter',
  'trend_20261223_0600_south_australia_preventive_power_shutoff_fire_risk',
  'trend_20261223_0600_germany_agnes_grid_fees_industrial_battery_storage',
  'trend_20261223_0600_playstation_store_january_sale_digital_pricing',
  'trend_20261223_0600_apple_tv_foundation_asimov_scifi_streaming',
  'trend_20261223_0600_cold_moon_2026_christmas_eve_supermoon',
  'trend_20261223_0600_space_vacuum_temperature_thermal_engineering',
  'trend_20261223_0600_us_cdc_five_point_plan_measles_elimination',
  'trend_20261223_0600_taiwan_central_bank_year_of_goat_coin_set',
  'trend_20261223_0600_dune_part_3_vieshow_imax_craft_poster_collectible'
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
    'tt_20261223_0600_asml_warns_us_match_act_chip_export_rules',
    '2026-12-23:BE:asml-warns-us-match-act-chip-export-rules',
    'BE',
    'asml-warns-us-match-act-chip-export-rules',
    'amerikaans congres',
    'ASML',
    '500+',
    500,
    96,
    '[{"title":"Chipmachinemaker ASML waarschuwt voor wereldwijde gevolgen van Amerikaanse chipwet, Nederland en EU verzetten zich","url":"https://www.vrt.be/vrtnws/nl/2026/12/22/asml-reactie-exportbeperkingen-match-act-vs/","source":"VRT","snippet":"ASML warns the proposed US Match Act tightening chipmaking export controls could worsen global chip shortages and disrupt supply chains, drawing opposition from the Netherlands and the EU."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0600_asml_warns_us_match_act_chip_export_rules',
    '2026-12-23T06:01:00.000Z',
    '2026-12-23T06:01:00.000Z',
    '2026-12-23T06:01:00.000Z'
  ),
  (
    'tt_20261223_0600_rolex_hong_kong_customer_data_breach',
    '2026-12-23:HK:rolex-hong-kong-customer-data-breach',
    'HK',
    'rolex-hong-kong-customer-data-breach',
    '駭客',
    '数据泄露',
    '500+',
    500,
    94,
    '[{"title":"Rolex 勞力士香港通知客戶系統遭入侵 姓名電話及電郵或外洩","url":"https://unwire.hk/2026/12/23/rolex-hong-kong-customer-data-breach/tech-secure/","source":"unwire","snippet":"Rolex Hong Kong notifies clients of unauthorized system access potentially exposing names, phone numbers, and emails, while stating passwords and banking details were unaffected."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0600_rolex_hong_kong_customer_data_breach',
    '2026-12-23T06:02:00.000Z',
    '2026-12-23T06:02:00.000Z',
    '2026-12-23T06:02:00.000Z'
  ),
  (
    'tt_20261223_0600_uob_kay_hian_data_breach_95000_clients',
    '2026-12-23:MY:uob-kay-hian-data-breach-95000-clients',
    'MY',
    'uob-kay-hian-data-breach-95000-clients',
    'uob',
    '金融安全',
    '200+',
    200,
    93,
    '[{"title":"UOB Kay Hian says around 10,000 more clients affected in Nov 30 data breach","url":"https://www.straitstimes.com/business/uob-kay-hian-says-around-10000-more-clients-affected-in-nov-30-data-breach","source":"The Straits Times","snippet":"UOB Kay Hian discloses about 10,000 additional clients were impacted by its November 30 data breach, bringing the cumulative total to roughly 95,000 clients."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0600_uob_kay_hian_data_breach_95000_clients',
    '2026-12-23T06:03:00.000Z',
    '2026-12-23T06:03:00.000Z',
    '2026-12-23T06:03:00.000Z'
  ),
  (
    'tt_20261223_0600_meta_muse_ai_whatsapp_privacy_backlash',
    '2026-12-23:NL:meta-muse-ai-whatsapp-privacy-backlash',
    'NL',
    'meta-muse-ai-whatsapp-privacy-backlash',
    'muse ai verwijderen uit whatsapp',
    'Meta',
    '200+',
    200,
    94,
    '[{"title":"Muse, de nieuwe opdringerige AI-assistent van Meta, wil alles van je weten","url":"https://www.bnnvara.nl/joop/artikelen/muse-de-nieuwe-opdringerige-ai-assistent-van-meta-wil-alles-van-je-weten","source":"bnnvara","snippet":"Meta pushes its new Muse AI assistant into WhatsApp without a full removal toggle, sparking European privacy backlash over messaging boundaries and default data collection."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0600_meta_muse_ai_whatsapp_privacy_backlash',
    '2026-12-23T06:04:00.000Z',
    '2026-12-23T06:04:00.000Z',
    '2026-12-23T06:04:00.000Z'
  ),
  (
    'tt_20261223_0600_korea_first_arrest_ai_smart_glasses_exam_cheating',
    '2026-12-23:KR:korea-first-arrest-ai-smart-glasses-exam-cheating',
    'KR',
    'korea-first-arrest-ai-smart-glasses-exam-cheating',
    '안경',
    'AI眼镜',
    '1000+',
    1000,
    95,
    '[{"title":"AI 안경 쓰고 국가자격시험 7차례 부정행위…30대男 첫 구속","url":"https://www.donga.com/news/Society/article/all/20261223/135253340/2","source":"동아일보","snippet":"A man in his 30s in Yangsan, South Korea becomes the country''s first arrest for cheating seven times on national licensing exams using AI smart glasses."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0600_korea_first_arrest_ai_smart_glasses_exam_cheating',
    '2026-12-23T06:05:00.000Z',
    '2026-12-23T06:05:00.000Z',
    '2026-12-23T06:05:00.000Z'
  ),
  (
    'tt_20261223_0600_us_federal_gov_joins_states_roblox_lawsuit',
    '2026-12-23:BE:us-federal-gov-joins-states-roblox-lawsuit',
    'BE',
    'us-federal-gov-joins-states-roblox-lawsuit',
    'roblox',
    'Roblox',
    '100+',
    100,
    93,
    '[{"title":"Federal government joins states for first time in lawsuit against Roblox","url":"https://www.theguardian.com/games/2026/dec/22/roblox-utah-pennsylvania-federal-government-lawsuit","source":"The Guardian","snippet":"The US federal government joins Utah and Pennsylvania for the first time in suing Roblox over alleged child safety failures and misleading parents."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0600_us_federal_gov_joins_states_roblox_lawsuit',
    '2026-12-23T06:06:00.000Z',
    '2026-12-23T06:06:00.000Z',
    '2026-12-23T06:06:00.000Z'
  ),
  (
    'tt_20261223_0600_stripe_ireland_revenue_tax_structure_disclosure',
    '2026-12-23:IE:stripe-ireland-revenue-tax-structure-disclosure',
    'IE',
    'stripe-ireland-revenue-tax-structure-disclosure',
    'revenue ireland',
    'Stripe',
    '200+',
    200,
    92,
    '[{"title":"A peek inside Stripe","url":"https://www.irishtimes.com/business/2026/12/22/a-peek-inside-stripe/","source":"The Irish Times","snippet":"New Irish corporate filings reveal Stripe''s local revenue, R&D investment, and tax structure details, fueling debate over cross-border fintech compliance."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0600_stripe_ireland_revenue_tax_structure_disclosure',
    '2026-12-23T06:07:00.000Z',
    '2026-12-23T06:07:00.000Z',
    '2026-12-23T06:07:00.000Z'
  ),
  (
    'tt_20261223_0600_australia_2b_wind_battery_project_fast_approval',
    '2026-12-23:AU:australia-2b-wind-battery-project-fast-approval',
    'AU',
    'australia-2b-wind-battery-project-fast-approval',
    'wind',
    '风电储能',
    '200+',
    200,
    92,
    '[{"title":"Massive $2 billion wind and battery project secures state and federal approvals in less than 9 months","url":"https://reneweconomy.com.au/massive-2-billion-wind-and-battery-project-secures-state-and-federal-approvals-in-less-than-4-months/","source":"Renew Economy","snippet":"A $2 billion Australian wind and battery storage project secures three state and federal approvals between September and December, setting a rapid permitting benchmark."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0600_australia_2b_wind_battery_project_fast_approval',
    '2026-12-23T06:08:00.000Z',
    '2026-12-23T06:08:00.000Z',
    '2026-12-23T06:08:00.000Z'
  ),
  (
    'tt_20261223_0600_rockstar_gta6_legacy_character_narrative_design',
    '2026-12-23:AU:rockstar-gta6-legacy-character-narrative-design',
    'AU',
    'rockstar-gta6-legacy-character-narrative-design',
    'rockstar games gta vi',
    'GTA6',
    '200+',
    200,
    93,
    '[{"title":"Rockstar Reveals Why [SPOILER] Was a Perfect Character to Bring Back in GTA 6","url":"https://www.ign.com/articles/rockstar-explains-why-it-brought-back-that-character-in-gta-6s-story","source":"IGN","snippet":"Rockstar Games discusses its narrative rationale for bringing back a classic franchise character in GTA 6, balancing fan nostalgia with next-generation storytelling."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0600_rockstar_gta6_legacy_character_narrative_design',
    '2026-12-23T06:09:00.000Z',
    '2026-12-23T06:09:00.000Z',
    '2026-12-23T06:09:00.000Z'
  ),
  (
    'tt_20261223_0600_indonesia_commuter_rail_shift_japan_to_china',
    '2026-12-23:JP:indonesia-commuter-rail-shift-japan-to-china',
    'JP',
    'indonesia-commuter-rail-shift-japan-to-china',
    '高速鉄道',
    '轨道交通',
    '200+',
    200,
    92,
    '[{"title":"残念ですが「だから中国が悪い」じゃ勝てません…インドネシアが日本製の中古電車→中国製の新造列車にシフトした深層","url":"https://diamond.jp/articles/-/406558","source":"ダイヤモンド・オンライン","snippet":"Diamond Online analyzes Indonesia''s shift from secondhand Japanese commuter trains to newly built Chinese rolling stock, highlighting cost, delivery, and lifecycle competitiveness."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0600_indonesia_commuter_rail_shift_japan_to_china',
    '2026-12-23T06:10:00.000Z',
    '2026-12-23T06:10:00.000Z',
    '2026-12-23T06:10:00.000Z'
  ),
  (
    'tt_20261223_0600_qatar_airways_cargo_31st_boeing_777_freighter',
    '2026-12-23:NO:qatar-airways-cargo-31st-boeing-777-freighter',
    'NO',
    'qatar-airways-cargo-31st-boeing-777-freighter',
    'boeing',
    '航空货运',
    '100+',
    100,
    90,
    '[{"title":"Qatar Airways Cargo adds 31st Boeing 777 freighter","url":"https://www.aircargonews.net/freighter-operator/2026/12/qatar-airways-cargo-adds-31st-boeing-777-freighter/","source":"Air Cargo News","snippet":"Qatar Airways Cargo takes delivery of its 31st Boeing 777 freighter to expand widebody air cargo capacity amid surging e-commerce and high-tech supply chain demand."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0600_qatar_airways_cargo_31st_boeing_777_freighter',
    '2026-12-23T06:11:00.000Z',
    '2026-12-23T06:11:00.000Z',
    '2026-12-23T06:11:00.000Z'
  ),
  (
    'tt_20261223_0600_south_australia_preventive_power_shutoff_fire_risk',
    '2026-12-23:AU:south-australia-preventive-power-shutoff-fire-risk',
    'AU',
    'south-australia-preventive-power-shutoff-fire-risk',
    'power outage',
    '智能电网',
    '500+',
    500,
    93,
    '[{"title":"SA Power Networks defends decision to cut power to thousands on fire risk day","url":"https://www.abc.net.au/news/2026-12-23/sa-power-outage-absolute-last-resort-catastrophic-fire-condition/107530822","source":"ABC News","snippet":"SA Power Networks defends cutting electricity to thousands under catastrophic fire danger conditions as residents question advance warning adequacy."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0600_south_australia_preventive_power_shutoff_fire_risk',
    '2026-12-23T06:12:00.000Z',
    '2026-12-23T06:12:00.000Z',
    '2026-12-23T06:12:00.000Z'
  ),
  (
    'tt_20261223_0600_germany_agnes_grid_fees_industrial_battery_storage',
    '2026-12-23:AT:germany-agnes-grid-fees-industrial-battery-storage',
    'AT',
    'germany-agnes-grid-fees-industrial-battery-storage',
    'solarstrom',
    '工商业储能',
    '100+',
    100,
    91,
    '[{"title":"Scale Energy: AgNes frisst Ersparnisse bei Netzentgelten für Industriespeicher fast auf – Stromhandel zur Kompensation nutzen","url":"https://www.pv-magazine.de/2026/12/17/scale-energy-agnes-frisst-ersparnisse-bei-netzentgelten-fuer-industriespeicher-fast-auf-stromhandel-zur-kompensation-nutzen/","source":"pv magazine Deutschland","snippet":"Germany''s upcoming 2029 AgNes grid fee reform threatens to erode peak-shaving savings for industrial battery storage, pushing operators toward automated electricity trading."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0600_germany_agnes_grid_fees_industrial_battery_storage',
    '2026-12-23T06:13:00.000Z',
    '2026-12-23T06:13:00.000Z',
    '2026-12-23T06:13:00.000Z'
  ),
  (
    'tt_20261223_0600_playstation_store_january_sale_digital_pricing',
    '2026-12-23:ES:playstation-store-january-sale-digital-pricing',
    'ES',
    'playstation-store-january-sale-digital-pricing',
    'playstation store',
    'PlayStation',
    '100+',
    100,
    90,
    '[{"title":"PlayStation Store arranca sus Rebajas de enero con miles de descuentos y estos nueve juegazos de PS5 y PS4 por menos de 10 euros","url":"https://www.vidaextra.com/ps5/playstation-store-arranca-sus-rebajas-enero-miles-descuentos-estos-nueve-juegazos-ps5-ps4-10-euros","source":"VidaExtra","snippet":"Sony launches the PlayStation Store January Sale with thousands of discounted PS5 and PS4 titles, including acclaimed games dropping below 10 euros."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0600_playstation_store_january_sale_digital_pricing',
    '2026-12-23T06:14:00.000Z',
    '2026-12-23T06:14:00.000Z',
    '2026-12-23T06:14:00.000Z'
  ),
  (
    'tt_20261223_0600_apple_tv_foundation_asimov_scifi_streaming',
    '2026-12-23:US:apple-tv-foundation-asimov-scifi-streaming',
    'US',
    'apple-tv-foundation-asimov-scifi-streaming',
    'will smith',
    'AppleTV',
    '200+',
    200,
    91,
    '[{"title":"Apple TV''s 3-Part Sci-Fi Epic Redeems Will Smith''s $353 Million Movie","url":"https://screenrant.com/foundation-apple-tv-i-robot-will-smith-asimov-adaptation/","source":"ScreenRant","snippet":"Critics highlight Apple TV+ sci-fi series Foundation for faithful Asimov world-building and visual ambition compared with the 2004 Will Smith film I, Robot."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0600_apple_tv_foundation_asimov_scifi_streaming',
    '2026-12-23T06:15:00.000Z',
    '2026-12-23T06:15:00.000Z',
    '2026-12-23T06:15:00.000Z'
  ),
  (
    'tt_20261223_0600_cold_moon_2026_christmas_eve_supermoon',
    '2026-12-23:GB:cold-moon-2026-christmas-eve-supermoon',
    'GB',
    'cold-moon-2026-christmas-eve-supermoon',
    'full moon supermoon',
    '超级月亮',
    '10000+',
    10000,
    96,
    '[{"title":"Cold Moon 2026: How and when to see the Christmas Eve supermoon","url":"https://www.bbc.co.uk/weather/articles/crly5zexykv0o","source":"BBC","snippet":"The closest full moon of 2026, the Christmas Eve Cold Moon supermoon, arrives larger and brighter as a global skywatching and telephoto photography highlight."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0600_cold_moon_2026_christmas_eve_supermoon',
    '2026-12-23T06:16:00.000Z',
    '2026-12-23T06:16:00.000Z',
    '2026-12-23T06:16:00.000Z'
  ),
  (
    'tt_20261223_0600_space_vacuum_temperature_thermal_engineering',
    '2026-12-23:FR:space-vacuum-temperature-thermal-engineering',
    'FR',
    'space-vacuum-temperature-thermal-engineering',
    'température',
    '航天热控',
    '100+',
    100,
    90,
    '[{"title":"Espace : quelle température fait-il dans le vide spatial ?","url":"https://www.caminteresse.fr/sciences/espace-quelle-temperature-fait-il-dans-le-vide-spatial-11206211/","source":"Caminteresse","snippet":"French science explainer breaks down temperature in space vacuum, where lack of convection creates extreme sunlit-vs-shadow thermal swings for spacecraft and orbital compute."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0600_space_vacuum_temperature_thermal_engineering',
    '2026-12-23T06:17:00.000Z',
    '2026-12-23T06:17:00.000Z',
    '2026-12-23T06:17:00.000Z'
  ),
  (
    'tt_20261223_0600_us_cdc_five_point_plan_measles_elimination',
    '2026-12-23:SG:us-cdc-five-point-plan-measles-elimination',
    'SG',
    'us-cdc-five-point-plan-measles-elimination',
    'cdc',
    '公共卫生',
    '100+',
    100,
    91,
    '[{"title":"US CDC sets out plan to regain measles elimination status","url":"https://www.straitstimes.com/world/united-states/us-cdc-sets-out-plan-to-regain-measles-elimination-status","source":"The Straits Times","snippet":"Facing record measles cases and declining vaccination rates, the US CDC unveils a five-point action plan focused on surveillance data coordination and immunization recovery."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0600_us_cdc_five_point_plan_measles_elimination',
    '2026-12-23T06:18:00.000Z',
    '2026-12-23T06:18:00.000Z',
    '2026-12-23T06:18:00.000Z'
  ),
  (
    'tt_20261223_0600_taiwan_central_bank_year_of_goat_coin_set',
    '2026-12-23:TW:taiwan-central-bank-year-of-goat-coin-set',
    'TW',
    'taiwan-central-bank-year-of-goat-coin-set',
    '羊年套幣',
    '生肖套币',
    '200+',
    200,
    91,
    '[{"title":"維持天價但更難搶？央行羊年套幣2450元 套數大減2萬套","url":"https://tw.stock.yahoo.com/news/%E7%B6%AD%E6%8C%81%E5%A4%A9%E5%83%B9%E4%BD%86%E6%9B%B4%E9%9B%A3%E6%90%B6%EF%BC%9F%E5%A4%AE%E8%A1%8C%E7%BE%8A%E5%B9%B4%E5%A5%97%E5%B9%A32450%E5%85%83-%E5%A5%97%E6%95%B8%E5%A4%A7%E6%B8%9B2%E8%90%AC%E5%A5%97-021057152.html","source":"Yahoo股市","snippet":"Taiwan''s central bank unveils its Year of the Goat commemorative coin set at NT$2,450 while cutting supply from 90,000 to 70,000 sets with online pre-orders."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0600_taiwan_central_bank_year_of_goat_coin_set',
    '2026-12-23T06:19:00.000Z',
    '2026-12-23T06:19:00.000Z',
    '2026-12-23T06:19:00.000Z'
  ),
  (
    'tt_20261223_0600_dune_part_3_vieshow_imax_craft_poster_collectible',
    '2026-12-23:TW:dune-part-3-vieshow-imax-craft-poster-collectible',
    'TW',
    'dune-part-3-vieshow-imax-craft-poster-collectible',
    '威秀',
    '沙丘3',
    '1000+',
    1000,
    93,
    '[{"title":"《沙丘：第三部》海報藏玄機！威秀祭出工藝海報 影迷收藏套票開賣","url":"https://ent.ltn.com.tw/news/breakingnews/5681313","source":"自由娛樂","snippet":"VieShow Cinemas launches collectible Dune: Part Three IMAX ticket bundles featuring special sand-textured A3 posters with foil stamping and debossed character silhouettes."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0600_dune_part_3_vieshow_imax_craft_poster_collectible',
    '2026-12-23T06:20:00.000Z',
    '2026-12-23T06:20:00.000Z',
    '2026-12-23T06:20:00.000Z'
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
