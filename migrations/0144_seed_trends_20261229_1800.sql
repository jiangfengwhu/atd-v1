-- Idempotent seed migration for 2026-12-29 18:00 UTC batch of 20 AI-polished Chinese trend posts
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
    'trend_20261229_1800_google_gemini_ai_model_code_stolen_cyber_breach',
    'official_trends',
    'Google 披露安全事件：攻击者借员工凭证窃取两款 Gemini AI 模型测试环境代码'
      || char(10) || char(10)
      || '据 CNBC 报道，Google 在监管披露文件中证实，一名攻击者上周利用被盗员工凭证侵入内部测试环境，窃取了旗下两款热门 Gemini AI 模型的相关代码。事件再次引发全球科技界对前沿大模型研发资产防护边界的高度警惕。'
      || char(10) || char(10)
      || '深度观察：随着基础模型权重与推理代码成为科技巨头的核心护城河，安全薄弱环节往往并不在生产集群，而在权限相对宽松的测试与预研环境。面向大模型研发的零信任架构需要覆盖“开发—测试—评估”全生命周期，引入短生命周期硬件密钥、细粒度代码仓库水印与异常批量拉取熔断机制。'
      || char(10) || char(10)
      || '讨论引导：在大模型研发提速与严防核心代码外泄之间，你认为研发测试环境应该实施怎样的权限隔离与审计策略？'
      || char(10) || char(10)
      || '#Google #AI安全 #网络安全 #人工智能'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- CNBC: https://www.cnbc.com/2026/12/29/google-says-attacker-stole-code-of-gemini-ai-models-in-cyber-breach.html',
    'https://image.cnbcfm.com/api/v1/image/108570301-1797268432376-gettyimages-2303932643-TFSPI_09112026-7907.jpeg?v=1797268495&w=1920&h=1080',
    '[{"url":"https://image.cnbcfm.com/api/v1/image/108570301-1797268432376-gettyimages-2303932643-TFSPI_09112026-7907.jpeg?v=1797268495&w=1920&h=1080","alt":"CNBC 报道 Google 披露攻击者利用员工凭证窃取 Gemini AI 模型测试环境代码配图"}]',
    '["Google","AI安全","网络安全","人工智能"]',
    'zh',
    0,
    0,
    '2026-12-29T18:01:00.000Z',
    '2026-12-29T18:01:00.000Z'
  ),
  (
    'trend_20261229_1800_ionq_coinbase_broadcom_premarket_tech_movers',
    'official_trends',
    '美股盘前异动焦点：量子计算 IonQ、Coinbase 与博通领衔科技板块波动'
      || char(10) || char(10)
      || '据 CNBC 实时市场报道，2026 年末交易日美股盘前多只科技与前沿赛道标的剧烈波动，量子计算代表企业 IonQ、加密交易平台 Coinbase 以及定制 AI 芯片巨头博通（Broadcom）成为资金博弈核心。年末调仓与 2027 年资本开支预期正在重塑高弹性科技股定价。'
      || char(10) || char(10)
      || '深度观察：IonQ、博通与 Coinbase 同时成为年末盘前热点，折射出资本市场正沿着“定制 AI 算力芯片 + 下一代量子计算 + 加密资产基础设施”三条主线提前布局 2027 年技术周期。相较于纯概念炒作，具备明确商业化订单与算力生态卡位的硬件及平台厂商更具抗波动韧性。'
      || char(10) || char(10)
      || '讨论引导：展望 2027 年科技赛道，你更看好定制 AI 芯片、量子计算商业化还是加密金融基础设施的兑现速度？'
      || char(10) || char(10)
      || '#量子计算 #半导体 #加密货币 #科技股'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- CNBC: https://www.cnbc.com/2026/12/29/stocks-moving-the-most-today-live-updates.html',
    'https://image.cnbcfm.com/api/v1/image/108222303-1762434766877-gettyimages-2235744008-CANADA_BIOMANUFACTURING.jpeg?v=1793926043&w=1920&h=1080',
    '[{"url":"https://image.cnbcfm.com/api/v1/image/108222303-1762434766877-gettyimages-2235744008-CANADA_BIOMANUFACTURING.jpeg?v=1793926043&w=1920&h=1080","alt":"CNBC 报道 IonQ、Coinbase 与博通等科技股盘前异动配图"}]',
    '["量子计算","半导体","加密货币","科技股"]',
    'zh',
    0,
    0,
    '2026-12-29T18:02:00.000Z',
    '2026-12-29T18:02:00.000Z'
  ),
  (
    'trend_20261229_1800_playstation_new_ai_training_personal_data_policy_backlash',
    'official_trends',
    'PlayStation 隐私政策更新引争议：允许用玩家个人数据训练 AI 且缺乏退出选项'
      || char(10) || char(10)
      || '据 GameRant 报道，索尼 PlayStation 更新的隐私政策条款承认，平台可能将玩家个人数据用于训练“AI 驱动工具与能力”，但目前似乎未向用户提供明确的退出（opt-out）开关。消息曝光后迅速在主机玩家社区引发对隐私边界与数据授权透明度的强烈担忧。'
      || char(10) || char(10)
      || '深度观察：内容与硬件平台正加速将用户交互、语音聊天与行为日志纳入大模型训练语料，但“默认全量授权 + 缺少细粒度退出机制”极易触发玩家信任危机与跨区合规风险（如欧盟 GDPR）。成熟的 AI 治理体系应在账号隐私中心提供可审计的训练数据开关，并将去标识化标准透明公开。'
      || char(10) || char(10)
      || '讨论引导：游戏主机或内容平台使用玩家交互数据训练 AI 模型时，你认为是否必须强制默认关闭并由用户主动授权？'
      || char(10) || char(10)
      || '#PlayStation #AI治理 #隐私保护 #游戏开发'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- GameRant: https://gamerant.com/playstation-ai-training-personal-info-policy/',
    'https://static0.gamerantimages.com/wordpress/wp-content/uploads/2026/12/playstation-new-policy-ai-training-personal-info-theft-controversy-gamerant.jpg?w=1600&h=900&fit=crop',
    '[{"url":"https://static0.gamerantimages.com/wordpress/wp-content/uploads/2026/12/playstation-new-policy-ai-training-personal-info-theft-controversy-gamerant.jpg?w=1600&h=900&fit=crop","alt":"GameRant 报道 PlayStation 新隐私政策允许使用玩家个人数据训练 AI 引发玩家争议配图"}]',
    '["PlayStation","AI治理","隐私保护","游戏开发"]',
    'zh',
    0,
    0,
    '2026-12-29T18:03:00.000Z',
    '2026-12-29T18:03:00.000Z'
  ),
  (
    'trend_20261229_1800_bezos_backed_slate_auto_24950_ev_truck_production',
    'official_trends',
    '贝索斯支持的 Slate Auto 启动 2.495 万美元电动皮卡量产，主打极简实用路线'
      || char(10) || char(10)
      || '据《财富》（Fortune）报道，在特斯拉 Cybertruck 逐步收尾之际，获杰夫·贝索斯投资的新创车企 Slate Auto 正式启动售价 24,950 美元的平价双座电动皮卡生产。该车采用手动车窗等极致降本设计，预计续航约 205 英里，新订单交付排期已延至 2027 年 7 月。'
      || char(10) || char(10)
      || '深度观察：欧美电动皮卡市场正在经历从“高价炫技旗舰”向“高性价比工具车”的理性回归。Slate Auto 通过大幅削减非核心座舱电子配置、模块化车身件与精简 SKU，将 BOM 成本压低至 2.5 万美元门槛，为商用车队与入门用户提供了更具经济账优势的电动化替代方案。'
      || char(10) || char(10)
      || '讨论引导：为了把电动车价格打到 2.5 万美元以内而回归手动车窗和极简座舱，你会为“极致实用主义”买单吗？'
      || char(10) || char(10)
      || '#新能源汽车 #汽车产业 #特斯拉 #资本市场'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Fortune: https://fortune.com/2026/12/29/slate-auto-electric-truck-production-bezos-tesla-cybertruck/',
    'https://fortune.com/img-assets/wp-content/uploads/2026/12/GettyImages-2293537273.jpg?resize=1200,600',
    '[{"url":"https://fortune.com/img-assets/wp-content/uploads/2026/12/GettyImages-2293537273.jpg?resize=1200,600","alt":"财富杂志报道贝索斯支持的 Slate Auto 启动平价电动皮卡量产配图"}]',
    '["新能源汽车","汽车产业","特斯拉","资本市场"]',
    'zh',
    0,
    0,
    '2026-12-29T18:04:00.000Z',
    '2026-12-29T18:04:00.000Z'
  ),
  (
    'trend_20261229_1800_tesla_96_stall_robotaxi_charging_hub_fleet_expansion',
    'official_trends',
    '特斯拉新建 96 桩 Robotaxi 专属超充枢纽，市场押注无人驾驶车队大规模扩张'
      || char(10) || char(10)
      || '据 Yahoo Finance 报道，特斯拉建成一座配备 96 个充电车位的大型 Robotaxi 充电枢纽，引发华尔街投资者对其加速扩张无人驾驶网约车队的强烈预期。分析人士认为，高密度补能场站的前置落成意味着自动驾驶商业化正从单车算法验证迈向规模化车队调度阶段。'
      || char(10) || char(10)
      || '深度观察：自动驾驶网约车（Robotaxi）真正跑通单位经济模型（UE）的瓶颈不仅是端到端感知决策，更在于场站补能、自动清洁、远程脱困与高峰期电力调度的重资产运营能力。96 桩级集中场站需要与电网储能、峰谷电价预测及车队派单算法深度耦合，才能最大化单车日均有效里程。'
      || char(10) || char(10)
      || '讨论引导：在 Robotaxi 规模化落地竞赛中，你认为决定胜负的关键是自动驾驶算法代差，还是超充枢纽与车队运营效率？'
      || char(10) || char(10)
      || '#特斯拉 #自动驾驶 #新能源汽车 #基础设施'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Yahoo Finance: https://finance.yahoo.com/technology/articles/tesla-96-stall-robotaxi-charging-193005783.html',
    'https://s.yimg.com/lo/mysterio/api/275e739082514d817986d33379bf284e5c078ad164b648e3488cb6fe8808a4ae/lightyear_networkapi/resizefill_w1200%3Bquality_80%3Bformat_webp/https%3A%2F%2Fmedia.zenfs.com%2Fen%2Fbenzinga_79%2F59ab0ba2ab079bb975a15e5997a36562.jpg',
    '[{"url":"https://s.yimg.com/lo/mysterio/api/275e739082514d817986d33379bf284e5c078ad164b648e3488cb6fe8808a4ae/lightyear_networkapi/resizefill_w1200%3Bquality_80%3Bformat_webp/https%3A%2F%2Fmedia.zenfs.com%2Fen%2Fbenzinga_79%2F59ab0ba2ab079bb975a15e5997a36562.jpg","alt":"Yahoo Finance 报道特斯拉新建九十六桩 Robotaxi 专属充电枢纽配图"}]',
    '["特斯拉","自动驾驶","新能源汽车","基础设施"]',
    'zh',
    0,
    0,
    '2026-12-29T18:05:00.000Z',
    '2026-12-29T18:05:00.000Z'
  ),
  (
    'trend_20261229_1800_ireland_dunnes_stores_data_breach_credit_cards',
    'official_trends',
    '爱尔兰零售巨头 Dunnes Stores 官网遭未授权访问，用户银行卡信息恐已外泄'
      || char(10) || char(10)
      || '据爱尔兰国家广播电视台（RTÉ）报道，零售连锁巨头 Dunnes Stores 因上周官网出现未授权活动向爱尔兰数据保护委员会（DPC）提交了数据泄露通报，并向顾客发出预警称其信用卡与支付资料可能已遭泄露，监管机构目前正对事件展开评估。'
      || char(10) || char(10)
      || '深度观察：大型商超电商网站在节假日购物高峰期历来是前端 Magecart 侧录脚本与供应链注入攻击的重灾区。遵循 PCI-DSS 4.0 合规要求，零售平台应严格采用托管支付 iframe 隔离敏感卡号输入、部署严格的内容安全策略（CSP）与子资源完整性校验（SRI），并持续监测结账页第三方脚本变更。'
      || char(10) || char(10)
      || '讨论引导：面对电商结账页频发的银行卡侧录与数据泄露风险，日常网购时你会优先使用虚拟卡、令牌化支付还是直接绑卡？'
      || char(10) || char(10)
      || '#数据泄露 #金融安全 #网络安全 #隐私保护'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- RTÉ: https://www.rte.ie/news/2026/1229/1604258-dunnes-stores-data-breach/',
    'https://www.rte.ie/images/000a621e-1600.jpg',
    '[{"url":"https://www.rte.ie/images/000a621e-1600.jpg","alt":"爱尔兰国家广播电视台报道 Dunnes Stores 官网数据泄露恐波及客户银行卡信息配图"}]',
    '["数据泄露","金融安全","网络安全","隐私保护"]',
    'zh',
    0,
    0,
    '2026-12-29T18:06:00.000Z',
    '2026-12-29T18:06:00.000Z'
  ),
  (
    'trend_20261229_1800_singapore_action_for_aids_ransom_demand_data_breach',
    'official_trends',
    '新加坡公益组织 Action for AIDS 遭勒索威胁，正核查疑似高敏健康数据泄露'
      || char(10) || char(10)
      || '据亚洲新闻台（CNA）报道，新加坡非营利健康组织 Action for AIDS 披露收到针对疑似数据泄露事件的勒索要求。该机构表示高度重视相关威胁，已立即启动内部取证与核查以确认攻击者声称掌握数据的真实性与波及范围。'
      || char(10) || char(10)
      || '深度观察：公益与医疗健康机构通常预算有限、IT 防护力量薄弱，却掌握着极具隐私敏感度的检测与求助记录，正成为勒索团伙实施“双重敲诈”的高危目标。对于此类组织，最低成本且最高收益的防御基线是推行匿名化编号机制（剥离真实姓名与检测结果关联）、全员强 MFA 以及云端不可变离线备份。'
      || char(10) || char(10)
      || '讨论引导：针对掌握高度敏感健康隐私的非营利组织，你认为公共云厂商或政府网安部门应如何提供普惠级安全托管支持？'
      || char(10) || char(10)
      || '#数据泄露 #网络安全 #隐私保护 #新加坡'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- CNA: https://www.channelnewsasia.com/singapore/action-aids-singapore-receives-ransom-demand-over-alleged-data-breach-6741216',
    'https://dam.mediacorp.sg/image/upload/s--sWVDF99f--/c_fill,g_auto,h_676,w_1200/f_auto,q_auto/v1/mediacorp/cna/image/2026/12/29/image-2026-12-29t183450.148.png?itok=oNHLvZiI',
    '[{"url":"https://dam.mediacorp.sg/image/upload/s--sWVDF99f--/c_fill,g_auto,h_676,w_1200/f_auto,q_auto/v1/mediacorp/cna/image/2026/12/29/image-2026-12-29t183450.148.png?itok=oNHLvZiI","alt":"亚洲新闻台报道新加坡公益组织 Action for AIDS 收到疑似数据泄露勒索威胁配图"}]',
    '["数据泄露","网络安全","隐私保护","新加坡"]',
    'zh',
    0,
    0,
    '2026-12-29T18:07:00.000Z',
    '2026-12-29T18:07:00.000Z'
  ),
  (
    'trend_20261229_1800_singapore_maybank_cyberattack_beyond_typical_banking_scams',
    'official_trends',
    '新加坡马来亚银行网络攻击事件引专家警示：新型金融入侵已超出传统诈骗范畴'
      || char(10) || char(10)
      || '据亚洲新闻台（CNA）报道，针对近期引发关注的马来亚银行（Maybank）网络攻击事件，多位安全与法律专家指出该案手法“极不寻常”，暴露出超越常规社工钓鱼诈骗的系统性金融风险。法律界人士同时强调，若确属未经授权交易，银行通常负有依法赔付客户的义务。'
      || char(10) || char(10)
      || '深度观察：过去几年银行反诈体系高度聚焦于拦截“客户被诱导主动转账”，但在自动化攻击工具与高级持久化木马介入后，绕过终端认证或直接利用接口异常发起的未授权交易正在抬头。金融机构必须在传统风控规则之外，引入基于设备指纹、行为生物特征与实时交易图谱的零信任拦截层。'
      || char(10) || char(10)
      || '讨论引导：当金融攻击从诱导用户转账演变为绕过授权的技术入侵，你认为银行赔付责任界定与端侧风控应如何同步升级？'
      || char(10) || char(10)
      || '#金融安全 #网络安全 #新加坡 #应急响应'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- CNA: https://www.channelnewsasia.com/singapore/maybank-cyberattack-risks-beyond-typical-scams-experts-6741351',
    'https://dam.mediacorp.sg/image/upload/s--E0gnJFGy--/c_crop,h_1125,w_2000,x_0,y_1/c_fill,g_auto,h_676,w_1200/fl_relative,g_south_east,l_mediacorp:cna:watermark:2021-08:cna,w_0.1/f_auto,q_auto/v1/mediacorp/cna/image/2026/12/28/maybank-nex-2.jpg?itok=lZ2Kt9Ac',
    '[{"url":"https://dam.mediacorp.sg/image/upload/s--E0gnJFGy--/c_crop,h_1125,w_2000,x_0,y_1/c_fill,g_auto,h_676,w_1200/fl_relative,g_south_east,l_mediacorp:cna:watermark:2021-08:cna,w_0.1/f_auto,q_auto/v1/mediacorp/cna/image/2026/12/28/maybank-nex-2.jpg?itok=lZ2Kt9Ac","alt":"亚洲新闻台报道新加坡马来亚银行网络攻击事件及金融安全专家分析配图"}]',
    '["金融安全","网络安全","新加坡","应急响应"]',
    'zh',
    0,
    0,
    '2026-12-29T18:08:00.000Z',
    '2026-12-29T18:08:00.000Z'
  ),
  (
    'trend_20261229_1800_iata_2027_power_bank_100wh_cabin_ban_11_airlines',
    'official_trends',
    '2027 元旦起民航充电宝新制落地：超 100Wh 全面禁带，11 家航司收紧随身规定'
      || char(10) || char(10)
      || '据风传媒报道，配合国际航空运输协会（IATA）第 68 版《危险物品规则》，自 2027 年 1 月 1 日起，额定能量超过 100Wh 的充电宝将全面禁止旅客及机组人员携带登机。长荣航空同步取消过去 100Wh 至 160Wh 事先申请放行的例外，中华航空、星宇航空及台湾虎航等也均执行 100Wh 硬性上限。'
      || char(10) || char(10)
      || '深度观察：高能量密度锂电池热失控风险推动全球航空安全标准进一步收严，这也倒逼消费电子配件厂商重新调整大容量移动电源的产品定义。未来主打商旅与远程办公场景的快充电源，将在严守 99.9Wh（约 27000mAh）航空红线的前提下，把竞争焦点转向氮化镓集成、高倍率双向快充与更精准的温控 BMS。'
      || char(10) || char(10)
      || '讨论引导：元旦起超过 100Wh 的大容量充电宝彻底无缘客舱，你平时出差携带的笔记本充电宝是否需要因此更换？'
      || char(10) || char(10)
      || '#航空出行 #消费电子 #公共安全 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- 風傳媒: https://www.storm.mg/lifestyle/11195058',
    'https://images.storm.mg/i/w_1600,h_900,g_sm,s_jpg/gallery/2037399/20250409-062109_U29142_M1045714_9aeb.jpg',
    '[{"url":"https://images.storm.mg/i/w_1600,h_900,g_sm,s_jpg/gallery/2037399/20250409-062109_U29142_M1045714_9aeb.jpg","alt":"风传媒报道2027年元旦起民航全面实施超100Wh充电宝禁带新制配图"}]',
    '["航空出行","消费电子","公共安全","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-29T18:09:00.000Z',
    '2026-12-29T18:09:00.000Z'
  ),
  (
    'trend_20261229_1800_nature_coal_mine_methane_tech_pathways_1_5c',
    'official_trends',
    'Nature 最新研究：构建矿井级高分辨率甲烷数据集，量化 1.5℃ 温控减排技术路径'
      || char(10) || char(10)
      || '据《自然·气候变化》（Nature Climate Change）最新论文报道，研究团队针对全球煤矿甲烷排放构建了高分辨率矿井级动态数据集，并模拟了多种工程减排路径。研究指出，传统宏观测算忽视了单矿异质性与动态释放规律，精准监测与靶向捕集技术是实现《巴黎协定》1.5℃ 目标的关键。'
      || char(10) || char(10)
      || '深度观察：甲烷在短期内的温室效应远高于二氧化碳，正成为气候科技与遥感数据工程的重点突破方向。结合卫星高光谱遥感、井下物联网传感器与时空建模算法，将排放监测粒度从“国家清单”下沉到“单矿实时流”，才能让碳交易核查与乏风甲烷氧化发电等工程改造真正形成商业闭环。'
      || char(10) || char(10)
      || '讨论引导：在能源转型过渡期，你认为卫星遥感监测与 AI 排放建模能否显著提升全球甲烷减排的透明度与执行力？'
      || char(10) || char(10)
      || '#气候科技 #绿色能源 #能源电网 #硬科技'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Nature: https://www.nature.com/articles/s41558-026-02828-1',
    'https://media.springernature.com/full/springer-static/image/art%3A10.1038%2Fs41558-026-02828-1/MediaObjects/41558_2026_2828_Fig1_HTML.png',
    '[{"url":"https://media.springernature.com/full/springer-static/image/art%3A10.1038%2Fs41558-026-02828-1/MediaObjects/41558_2026_2828_Fig1_HTML.png","alt":"Nature 论文展示全球煤矿甲烷高分辨率数据与1.5度温控减排技术路径图表"}]',
    '["气候科技","绿色能源","能源电网","硬科技"]',
    'zh',
    0,
    0,
    '2026-12-29T18:10:00.000Z',
    '2026-12-29T18:10:00.000Z'
  ),
  (
    'trend_20261229_1800_playstation_2027_ps5_game_lineup_preview_ign',
    'official_trends',
    '2027 年 PlayStation 重磅阵容前瞻：《战神》新作与《最终幻想 7》续篇受瞩目'
      || char(10) || char(10)
      || '据 IGN 前瞻报道，随着 2027 年临近，索尼 PS5 平台迎来新一轮核心第一方与第三方大作窗口期，包括备受关注的《战神：劳菲》（God of War: Laufey）、《最终幻想 7：启示录》（Final Fantasy 7 Revelation）以及顽皮狗科幻新作等重磅作品，成为玩家热议焦点。'
      || char(10) || char(10)
      || '深度观察：在主机世代步入中后期的节点，硬件参数边际效应递减，真正维系主机生态活跃度与订阅留存的是头部独占与高工业化 3A 管线。如何在 4 至 6 年的超长研发周期内，借助引擎工具链自动化与跨工作室协同控制 3A 开发成本，已成为索尼等主机厂商的核心工程命题。'
      || char(10) || char(10)
      || '讨论引导：2027 年即将登陆 PS5 的第一方与重磅第三方大作中，哪一款最有可能成为你明年必买的首发作品？'
      || char(10) || char(10)
      || '#PlayStation #主机游戏 #游戏开发 #游戏IP'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- IGN: https://za.ign.com/intergalactic-the-heretic-prophet/248141/what-to-expect-from-playstation-in-2027',
    'https://sm.ign.com/t/ign_za/video/w/what-to-ex/what-to-expect-from-playstation-in-2027_55cg.1200.jpg',
    '[{"url":"https://sm.ign.com/t/ign_za/video/w/what-to-ex/what-to-expect-from-playstation-in-2027_55cg.1200.jpg","alt":"IGN 报道 2027 年 PlayStation PS5 重磅游戏阵容前瞻配图"}]',
    '["PlayStation","主机游戏","游戏开发","游戏IP"]',
    'zh',
    0,
    0,
    '2026-12-29T18:11:00.000Z',
    '2026-12-29T18:11:00.000Z'
  ),
  (
    'trend_20261229_1800_playstation_console_box_recycling_post_backlash',
    'official_trends',
    'PlayStation 官号建议玩家扔掉主机包装盒遭群嘲，硬件收藏文化与社媒运营错位'
      || char(10) || char(10)
      || '据荷兰游戏媒体 Gameliner 报道，PlayStation 官方账号近日在社交平台 X 上发帖暗示玩家可将游戏主机原装包装盒投入废纸回收箱，随即遭到大批核心主机玩家与收藏爱好者吐槽。许多用户直言原厂包装盒不仅关乎收藏情怀，更直接影响二手转售残值与搬家运输安全。'
      || char(10) || char(10)
      || '深度观察：这起看似轻松的社媒“翻车”折射出消费电子品牌社区运营中的常见盲区——将“玩梗式互动”凌驾于核心用户的真实产品仪式感之上。对于主机、高端显卡与旗舰数码产品而言，包装工业设计与开箱体验本就是品牌溢价与二手流通生态的重要组成部分。'
      || char(10) || char(10)
      || '讨论引导：买回游戏主机、显卡或旗舰手机后，你是习惯长期保留原装包装盒，还是拆箱验货后直接回收？'
      || char(10) || char(10)
      || '#PlayStation #主机游戏 #产品设计 #消费电子'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Gameliner: https://gameliner.nl/nieuws/playstation-onder-vuur-om-advies-verpakkingen-weg-te-gooien/114180',
    'https://gameliner.nl/res/images/content/1280x720/1747844492-content-fb-50749_1.jpeg.webp',
    '[{"url":"https://gameliner.nl/res/images/content/1280x720/1747844492-content-fb-50749_1.jpeg.webp","alt":"Gameliner 报道 PlayStation 官方账号建议丢弃主机包装盒引发玩家吐槽配图"}]',
    '["PlayStation","主机游戏","产品设计","消费电子"]',
    'zh',
    0,
    0,
    '2026-12-29T18:12:00.000Z',
    '2026-12-29T18:12:00.000Z'
  ),
  (
    'trend_20261229_1800_samsung_galaxy_s24_india_flipkart_price_drop_47500',
    'official_trends',
    '三星 Galaxy S24 在印度大幅降价至 47,500 卢比，老旗舰下沉抢占中端换机市场'
      || char(10) || char(10)
      || '据 Gizbot 报道，三星旗舰机型 Galaxy S24 在印度电商平台 Flipkart 迎来无换新门槛直降，到手价低至 47,500 卢比（约合人民币 4000 元以内），吸引大量关注高性价比小屏旗舰的消费者热搜，成为年末印度智能手机市场热门机型。'
      || char(10) || char(10)
      || '深度观察：在智能手机硬件创新趋缓、厂商普遍延长系统安全维护周期至 7 年的背景下，“前代旗舰降维打击中端新机”已成为全球主要手机市场的常态策略。对消费者而言，成熟的旗舰影像模组、IP68 防护与长期系统更新承诺，往往比同价位中端机型的纸面参数更具实用价值。'
      || char(10) || char(10)
      || '讨论引导：在 3500 至 4500 元价位段选购智能手机时，你会更倾向于买降价的上一代小屏旗舰，还是最新款次旗舰？'
      || char(10) || char(10)
      || '#三星 #智能手机 #消费数码 #消费电子'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Gizbot: https://hindi.gizbot.com/news/samsung-galaxy-s24-best-deal-2026-get-it-for-47500-without-exchange-offers-on-flipkart-today-011-47709.html',
    'https://images.gizbot.com/hi/img/2026/12/samsung-galaxy-s24-best-deal-2026-get-it-for-47500-without-exchange-offers-on-flipkart-today_1200x675_1798554091020_.jpg',
    '[{"url":"https://images.gizbot.com/hi/img/2026/12/samsung-galaxy-s24-best-deal-2026-get-it-for-47500-without-exchange-offers-on-flipkart-today_1200x675_1798554091020_.jpg","alt":"Gizbot 报道三星 Galaxy S24 在印度电商平台直降促销配图"}]',
    '["三星","智能手机","消费数码","消费电子"]',
    'zh',
    0,
    0,
    '2026-12-29T18:13:00.000Z',
    '2026-12-29T18:13:00.000Z'
  ),
  (
    'trend_20261229_1800_japan_daihatsu_move_sr_xx_keicar_design_gallery',
    'official_trends',
    '日本轻自动车热搜：新款大发 Move SR-XX 亮相，紧凑级都市出行设计再进化'
      || char(10) || char(10)
      || '据 GQ Japan 报道，大发（Daihatsu）新款轻自动车 Move SR-XX 正式公开实车图集并登上日本热搜。该车型在严格受限的日本 K-Car 尺寸规范内，进一步优化了外观运动感、座舱空间利用率与日常通勤便利性，折射出高密度城市对小型化高效代步工具的持续需求。'
      || char(10) || char(10)
      || '深度观察：尽管全球汽车产业正向大尺寸智能电动车演进，但日本 K-Car 在极致空间封装、低维护成本与窄路通过性上积累的工业设计方法论依然极具参考价值。对于正在探索微型纯电代步车与城市共享出行的车企而言，如何在紧凑车身中兼顾安全结构与人性化交互是一门硬功夫。'
      || char(10) || char(10)
      || '讨论引导：在大城市日常通勤场景下，你更偏爱空间紧凑、好停省电的 K-Car 风格小车，还是大空间 SUV？'
      || char(10) || char(10)
      || '#汽车产业 #产品设计 #消费电子 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- GQ Japan: https://www.gqjapan.jp/gallery/20261229-daihatsu-news',
    'https://media.gqjapan.jp/photos/6841169574a3d62874b5df61/16:9/w_1280,c_limit/daihatsu-move-1.jpg',
    '[{"url":"https://media.gqjapan.jp/photos/6841169574a3d62874b5df61/16:9/w_1280,c_limit/daihatsu-move-1.jpg","alt":"GQ Japan 报道新款大发 Move SR-XX 轻自动车外观与设计图集配图"}]',
    '["汽车产业","产品设计","消费电子","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-29T18:14:00.000Z',
    '2026-12-29T18:14:00.000Z'
  ),
  (
    'trend_20261229_1800_netflix_premieres_nakhrewaalii_india_streaming_window',
    'official_trends',
    'Netflix 上线印度院线新片《Nakhrewaalii》，加速南亚本地化内容窗口期流转'
      || char(10) || char(10)
      || '据 BizAsiaLive 报道，在 10 月完成院线公映后，由 Aanand L Rai 执导的浪漫喜剧《Nakhrewaalii》现已正式登陆 Netflix 流媒体平台，并在印度市场迅速引发观影热搜。此举延续了 Netflix 以高频本地化院线后窗内容拉动南亚区订阅活跃度的策略。'
      || char(10) || char(10)
      || '深度观察：在北美与西欧订阅渗透率见顶后，印度等新兴市场已成为全球流媒体巨头争夺增量用户的主战场。通过将院线公映后 8 至 10 周的“黄金后窗期”新片与多语种字幕/配音自动化生产管线结合，平台能够在控制自制剧预算的同时持续制造区域破圈流量。'
      || char(10) || char(10)
      || '讨论引导：随着院线电影上线流媒体的窗口期缩短到两三个月，你会更愿意走进影院尝鲜，还是等流媒体上线再看？'
      || char(10) || char(10)
      || '#Netflix #流媒体 #内容生态 #影视工业'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- BizAsiaLive: https://www.bizasialive.com/netflix-premieres-romantic-comedy-nakhrewaalii/',
    'https://www.bizasialive.com/wp-content/uploads/2024/07/Nakhrewaalii001.jpg',
    '[{"url":"https://www.bizasialive.com/wp-content/uploads/2024/07/Nakhrewaalii001.jpg","alt":"BizAsiaLive 报道 Netflix 上线印度电影 Nakhrewaalii 配图"}]',
    '["Netflix","流媒体","内容生态","影视工业"]',
    'zh',
    0,
    0,
    '2026-12-29T18:15:00.000Z',
    '2026-12-29T18:15:00.000Z'
  ),
  (
    'trend_20261229_1800_uk_ftse_250_rolls_royce_2027_capital_market_outlook',
    'official_trends',
    '英国 FTSE 250 展望 2027：罗尔斯·罗伊斯高基数放缓，机构挖掘工业与硬科技补涨标的'
      || char(10) || char(10)
      || '据 Yahoo Finance UK 报道，经历过去几年强劲上涨后，英国航空动力与核能巨头罗尔斯·罗伊斯（Rolls-Royce）在 2027 年延续超额涨幅的难度正在加大，伦敦金融城券商开始将目光转向富时 250（FTSE 250）中具备估值修复潜力的中盘工业与科技标的。'
      || char(10) || char(10)
      || '深度观察：罗尔斯·罗伊斯近年股价大涨核心受益于民航发动机制造复苏与小型模块化核反应堆（SMR）供能预期。随着头部蓝筹估值充分定价，2027 年欧洲资本市场正呈现出从单一超级权重向细分高端制造、工业软件与供应链配套中盘股扩散的结构性轮动。'
      || char(10) || char(10)
      || '讨论引导：在 2027 年全球资本市场配置中，你更看重头部硬科技蓝筹的确定性，还是中盘供应链标的的估值弹性？'
      || char(10) || char(10)
      || '#资本市场 #全球经济 #硬科技 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Yahoo Finance UK: https://uk.finance.yahoo.com/news/2-uk-shares-tipped-rise-082555016.html',
    'https://s.yimg.com/lo/mysterio/api/90e811aef46be275ce177aeca485acbe7700016b31d9acfcc329ed9c539b3fa9/lightyear_networkapi/resizefill_w1200%3Bquality_80%3Bformat_webp/https%3A%2F%2Fmedia.zenfs.com%2Fen%2Ffool.co.uk%2Ffe458e0888946671b353adf30d23e0be.jpg',
    '[{"url":"https://s.yimg.com/lo/mysterio/api/90e811aef46be275ce177aeca485acbe7700016b31d9acfcc329ed9c539b3fa9/lightyear_networkapi/resizefill_w1200%3Bquality_80%3Bformat_webp/https%3A%2F%2Fmedia.zenfs.com%2Fen%2Ffool.co.uk%2Ffe458e0888946671b353adf30d23e0be.jpg","alt":"Yahoo Finance UK 报道英国 FTSE 250 指数与罗尔斯罗伊斯 2027 年资本市场展望配图"}]',
    '["资本市场","全球经济","硬科技","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-29T18:16:00.000Z',
    '2026-12-29T18:16:00.000Z'
  ),
  (
    'trend_20261229_1800_british_airways_denies_50_passengers_oxygen_depletion',
    'official_trends',
    '英航温哥华航班突发减载：因前序急救耗尽机载氧气瓶，50 名旅客临起飞前被拒登机'
      || char(10) || char(10)
      || '据 Fox News 报道，英国航空一架计划从温哥华起飞的航班，因前序进港航段发生机上医疗急救耗尽部分应急氧气瓶，且地面未能及时补足，受制于严格的民航安全配额规定，航司被迫在起飞前临时拒绝 50 名假日旅客登机，引发广泛热议。'
      || char(10) || char(10)
      || '深度观察：这起极端减载案例直观展现了民航运行中“硬安全约束”与“紧耦合排班”的碰撞。按照最低设备清单（MEL）规则，机载应急氧气储备与最大载客量严格挂钩；在远端海外航站缺乏备品备件时，航班调度系统往往只能通过硬性降容（减载）来换取准点放行与合规安全。'
      || char(10) || char(10)
      || '讨论引导：遇到因安全设备配额不足导致的突发减载，你认为航司在透明告知、改签补偿和航站备件预警上最该改进哪一环？'
      || char(10) || char(10)
      || '#航空出行 #应急响应 #公共安全 #高可用架构'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Fox News: https://www.foxnews.com/travel/travelers-blindsided-50-passengers-abruptly-removed-right-before-takeoff',
    'https://static.foxnews.com/foxnews.com/content/uploads/2026/07/BRITISH-AIRWAYS-INDIA-FOOD-POISONING-HYDERABAD-TRAVEL-SAFETY-2.jpg',
    '[{"url":"https://static.foxnews.com/foxnews.com/content/uploads/2026/07/BRITISH-AIRWAYS-INDIA-FOOD-POISONING-HYDERABAD-TRAVEL-SAFETY-2.jpg","alt":"Fox News 报道英国航空因前序急救耗尽氧气瓶在温哥华临时拒载五十名旅客配图"}]',
    '["航空出行","应急响应","公共安全","高可用架构"]',
    'zh',
    0,
    0,
    '2026-12-29T18:17:00.000Z',
    '2026-12-29T18:17:00.000Z'
  ),
  (
    'trend_20261229_1800_americas_flight_disruptions_airspace_restrictions_severe_weather',
    'official_trends',
    '美洲航空网连锁延误：空域管制叠加恶劣天气，FAA 预警加勒比方向数小时拥堵'
      || char(10) || char(10)
      || '据 WRAL 报道，受美古局势引发的空域飞行限制叠加冬季恶劣天气影响，美洲多条航线出现大范围延误。美国联邦航空管理局（FAA）预警，途经墨西哥湾及邻近大西洋空域前往加勒比地区的大量商业航班将面临数小时级流量控制与绕飞延误。'
      || char(10) || char(10)
      || '深度观察：现代商业航空网络是典型的强耦合分布式路由系统，一旦关键走廊出现突发性空域关闭并叠加气象绕飞，绕行航路会迅速挤占邻近管制扇区容量，触发跨枢纽的级联延误与机组超时雪崩。高韧性的航司运控中心正越来越依赖实时动态改航与全局机组重排优化算法。'
      || char(10) || char(10)
      || '讨论引导：在跨年出行高峰遭遇大面积空域流控和天气延误时，你通常会如何利用航司 App 或第三方工具提前规划备选方案？'
      || char(10) || char(10)
      || '#航空出行 #应急响应 #全球经济 #基础设施'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- WRAL: https://www.wral.com/news/local/flight-disruptions-raleigh-us-cuba-strikes-severe-weather-december-2026/',
    'https://images.wral.com/629188d1-1bdc-56b0-b9e0-b8268de93997?fpx=47&fpy=40&w=1200&h=630&height=630',
    '[{"url":"https://images.wral.com/629188d1-1bdc-56b0-b9e0-b8268de93997?fpx=47&fpy=40&w=1200&h=630&height=630","alt":"WRAL 报道美洲空域限制与恶劣天气引发大面积航班延误配图"}]',
    '["航空出行","应急响应","全球经济","基础设施"]',
    'zh',
    0,
    0,
    '2026-12-29T18:18:00.000Z',
    '2026-12-29T18:18:00.000Z'
  ),
  (
    'trend_20261229_1800_air_france_miami_airport_security_sweep_ground_stop',
    'official_trends',
    '法航飞抵迈阿密机场触发安全排查与短暂地面停飞，枢纽应急联动迅速解除警报'
      || char(10) || char(10)
      || '据 Fox News 报道，一架飞抵美国迈阿密国际机场的法国航空航班因出现潜在安全威胁信号，迈阿密-戴德警方迅速启动现场排查并触发机场短暂地面停飞（ground stop）。完成全面安全清查确认无异常后，机场跑道与航班起降秩序已恢复正常。'
      || char(10) || char(10)
      || '深度观察：大型国际枢纽机场每天承载数以千计的跨境航班，安全威胁处置必须在“零漏报”与“最小化全网波及”之间取得毫秒级平衡。通过精准划定隔离机位、联动航管地面停飞指令与多部门标准化 SOP，能够在确保旅客安全的前提下将枢纽中断窗口压缩至最短。'
      || char(10) || char(10)
      || '讨论引导：对于繁忙国际枢纽机场在面对潜在安全警报时启动全机场地面停飞，你认为旅客信息透明同步应做到什么程度？'
      || char(10) || char(10)
      || '#航空出行 #公共安全 #应急响应 #基础设施'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Fox News: https://www.foxnews.com/us/potential-threat-involving-air-france-flight-miami-airport-prompts-security-sweep-ground-stop-lifted',
    'https://static.foxnews.com/foxnews.com/content/uploads/2026/01/air-france-plane.jpg',
    '[{"url":"https://static.foxnews.com/foxnews.com/content/uploads/2026/01/air-france-plane.jpg","alt":"Fox News 报道法国航空航班抵达迈阿密机场触发安全排查与短暂地面停飞配图"}]',
    '["航空出行","公共安全","应急响应","基础设施"]',
    'zh',
    0,
    0,
    '2026-12-29T18:19:00.000Z',
    '2026-12-29T18:19:00.000Z'
  ),
  (
    'trend_20261229_1800_hawaii_big_island_wildfire_140_acres_evacuation',
    'official_trends',
    '夏威夷大岛突发山火迅速蔓延 140 英亩迫近居民区，数百名居民紧急疏散'
      || char(10) || char(10)
      || '据 Yahoo News 报道，夏威夷大岛（Big Island）突发尚未受控的灌木丛野火，过火面积已达 140 英亩并快速向周边住宅区逼近，当地应急部门已发布紧急撤离令，组织数百名居民迅速疏散并调派消防力量拦截火线。'
      || char(10) || char(10)
      || '深度观察：经历过毛伊岛惨痛教训后，夏威夷及北美多地正加速部署“AI 视觉烟火识别摄像头 + 低轨卫星热红外监测 + 电网主动预防性断电（PSPS）”的立体防灾体系。如何将火情发现时间从数十分钟缩短至分钟级，并确保断网断电下的多通道应急广播触达，是现代防灾基建的核心课题。'
      || char(10) || char(10)
      || '讨论引导：在山火等极端灾害频发的地区，你认为 AI 早期火情识别摄像头与卫星直连手机应急预警哪项落地更紧迫？'
      || char(10) || char(10)
      || '#极端天气 #应急响应 #公共安全 #气候科技'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Yahoo News: https://www.yahoo.com/news/weather-news/articles/wildfire-hawaii-big-island-races-160046579.html',
    'https://s.yimg.com/lo/mysterio/api/23a27a39fcdecd6f284dbed59ecade9db7efb67ce622143582b165ba511c4267/lightyear_networkapi/resizefill_w1200%3Bquality_80%3Bformat_jpg/https%3A%2F%2Fmedia.zenfs.com%2Fen%2Frealtor_com_468%2F17d12e7f45e47e81fcf1cbac342863de.jpg',
    '[{"url":"https://s.yimg.com/lo/mysterio/api/23a27a39fcdecd6f284dbed59ecade9db7efb67ce622143582b165ba511c4267/lightyear_networkapi/resizefill_w1200%3Bquality_80%3Bformat_jpg/https%3A%2F%2Fmedia.zenfs.com%2Fen%2Frealtor_com_468%2F17d12e7f45e47e81fcf1cbac342863de.jpg","alt":"Yahoo News 报道夏威夷大岛突发山火蔓延一百四十英亩迫使数百居民疏散配图"}]',
    '["极端天气","应急响应","公共安全","气候科技"]',
    'zh',
    0,
    0,
    '2026-12-29T18:20:00.000Z',
    '2026-12-29T18:20:00.000Z'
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
  'trend_20261229_1800_google_gemini_ai_model_code_stolen_cyber_breach',
  'trend_20261229_1800_ionq_coinbase_broadcom_premarket_tech_movers',
  'trend_20261229_1800_playstation_new_ai_training_personal_data_policy_backlash',
  'trend_20261229_1800_bezos_backed_slate_auto_24950_ev_truck_production',
  'trend_20261229_1800_tesla_96_stall_robotaxi_charging_hub_fleet_expansion',
  'trend_20261229_1800_ireland_dunnes_stores_data_breach_credit_cards',
  'trend_20261229_1800_singapore_action_for_aids_ransom_demand_data_breach',
  'trend_20261229_1800_singapore_maybank_cyberattack_beyond_typical_banking_scams',
  'trend_20261229_1800_iata_2027_power_bank_100wh_cabin_ban_11_airlines',
  'trend_20261229_1800_nature_coal_mine_methane_tech_pathways_1_5c',
  'trend_20261229_1800_playstation_2027_ps5_game_lineup_preview_ign',
  'trend_20261229_1800_playstation_console_box_recycling_post_backlash',
  'trend_20261229_1800_samsung_galaxy_s24_india_flipkart_price_drop_47500',
  'trend_20261229_1800_japan_daihatsu_move_sr_xx_keicar_design_gallery',
  'trend_20261229_1800_netflix_premieres_nakhrewaalii_india_streaming_window',
  'trend_20261229_1800_uk_ftse_250_rolls_royce_2027_capital_market_outlook',
  'trend_20261229_1800_british_airways_denies_50_passengers_oxygen_depletion',
  'trend_20261229_1800_americas_flight_disruptions_airspace_restrictions_severe_weather',
  'trend_20261229_1800_air_france_miami_airport_security_sweep_ground_stop',
  'trend_20261229_1800_hawaii_big_island_wildfire_140_acres_evacuation'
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
    'tt_20261229_1800_google_gemini_ai_model_code_stolen_cyber_breach',
    '2026-12-29:KR:google-gemini-ai-model-code-stolen-cyber-breach',
    'KR',
    'google-gemini-ai-model-code-stolen-cyber-breach',
    'google says attacker stole code of gemini ai models in cyber breach',
    'Google',
    '200+',
    200,
    99,
    '[{"title":"Google says attacker stole code of Gemini AI models in cyber breach","url":"https://www.cnbc.com/2026/12/29/google-says-attacker-stole-code-of-gemini-ai-models-in-cyber-breach.html","source":"CNBC","snippet":"Google said in a filing that an attacker used an employee credential to steal code from two of its popular AI models from a testing environment last week."}]',
    'CNBC',
    'published',
    'trend_20261229_1800_google_gemini_ai_model_code_stolen_cyber_breach',
    '2026-12-29T18:01:00.000Z',
    '2026-12-29T18:01:00.000Z',
    '2026-12-29T18:01:00.000Z'
  ),
  (
    'tt_20261229_1800_ionq_coinbase_broadcom_premarket_tech_movers',
    '2026-12-29:JP:ionq-coinbase-broadcom-premarket-tech-movers',
    'JP',
    'ionq-coinbase-broadcom-premarket-tech-movers',
    'stocks making the biggest moves premarket ionq coinbase broadcom and more',
    '量子计算',
    '100+',
    100,
    95,
    '[{"title":"Stocks making the biggest moves premarket: IonQ, Coinbase, Broadcom & more","url":"https://www.cnbc.com/2026/12/29/stocks-moving-the-most-today-live-updates.html","source":"CNBC","snippet":"CNBC highlights premarket stock movers including quantum computing firm IonQ, Coinbase, and chipmaker Broadcom."}]',
    'CNBC',
    'published',
    'trend_20261229_1800_ionq_coinbase_broadcom_premarket_tech_movers',
    '2026-12-29T18:02:00.000Z',
    '2026-12-29T18:02:00.000Z',
    '2026-12-29T18:02:00.000Z'
  ),
  (
    'tt_20261229_1800_playstation_new_ai_training_personal_data_policy_backlash',
    '2026-12-29:FI:playstation-new-ai-training-personal-data-policy-backlash',
    'FI',
    'playstation-new-ai-training-personal-data-policy-backlash',
    'playstations new ai policy has gamers worried about the future',
    'PlayStation',
    '200+',
    200,
    97,
    '[{"title":"PlayStation''s New AI Policy Has Gamers Worried About the Future","url":"https://gamerant.com/playstation-ai-training-personal-info-policy/","source":"GameRant","snippet":"PlayStation has admitted that it may use players'' personal information to train AI models, yet appears to offer no way to opt out."}]',
    'GameRant',
    'published',
    'trend_20261229_1800_playstation_new_ai_training_personal_data_policy_backlash',
    '2026-12-29T18:03:00.000Z',
    '2026-12-29T18:03:00.000Z',
    '2026-12-29T18:03:00.000Z'
  ),
  (
    'tt_20261229_1800_bezos_backed_slate_auto_24950_ev_truck_production',
    '2026-12-29:DK:bezos-backed-slate-auto-24950-ev-truck-production',
    'DK',
    'bezos-backed-slate-auto-24950-ev-truck-production',
    'jeff bezos backed slate auto starts building its 24950 electric truck as tesla cybertruck winds down',
    '新能源汽车',
    '200+',
    200,
    96,
    '[{"title":"Jeff Bezos-backed Slate Auto starts building its $24,950 electric truck as Tesla''s Cybertruck winds down","url":"https://fortune.com/2026/12/29/slate-auto-electric-truck-production-bezos-tesla-cybertruck/","source":"Fortune","snippet":"The two-seat pickup has manual windows and a projected 205-mile range, with new buyers waiting until July 2027."}]',
    'Fortune',
    'published',
    'trend_20261229_1800_bezos_backed_slate_auto_24950_ev_truck_production',
    '2026-12-29T18:04:00.000Z',
    '2026-12-29T18:04:00.000Z',
    '2026-12-29T18:04:00.000Z'
  ),
  (
    'tt_20261229_1800_tesla_96_stall_robotaxi_charging_hub_fleet_expansion',
    '2026-12-29:BE:tesla-96-stall-robotaxi-charging-hub-fleet-expansion',
    'BE',
    'tesla-96-stall-robotaxi-charging-hub-fleet-expansion',
    'teslas new 96 stall robotaxi charging hub fuels autonomous fleet expansion expectations',
    '特斯拉',
    '200+',
    200,
    97,
    '[{"title":"Tesla''s New 96-Stall Robotaxi Charging Hub Has Investors Betting on a Massive Fleet Expansion","url":"https://finance.yahoo.com/technology/articles/tesla-96-stall-robotaxi-charging-193005783.html","source":"Yahoo Finance","snippet":"Tesla''s new 96-stall charging hub is fueling speculation that the company is preparing to scale its autonomous ride-hailing fleet."}]',
    'Yahoo Finance',
    'published',
    'trend_20261229_1800_tesla_96_stall_robotaxi_charging_hub_fleet_expansion',
    '2026-12-29T18:05:00.000Z',
    '2026-12-29T18:05:00.000Z',
    '2026-12-29T18:05:00.000Z'
  ),
  (
    'tt_20261229_1800_ireland_dunnes_stores_data_breach_credit_cards',
    '2026-12-29:IE:ireland-dunnes-stores-data-breach-credit-cards',
    'IE',
    'ireland-dunnes-stores-data-breach-credit-cards',
    'dunnes stores data breach may have exposed customer credit card details',
    '数据泄露',
    '5000+',
    5000,
    96,
    '[{"title":"Dunnes Stores data breach may have exposed card details","url":"https://www.rte.ie/news/2026/1229/1604258-dunnes-stores-data-breach/","source":"RTÉ","snippet":"Ireland''s Data Protection Commission is assessing a breach notification submitted by Dunnes Stores following unauthorised activity on its website."}]',
    'RTÉ',
    'published',
    'trend_20261229_1800_ireland_dunnes_stores_data_breach_credit_cards',
    '2026-12-29T18:06:00.000Z',
    '2026-12-29T18:06:00.000Z',
    '2026-12-29T18:06:00.000Z'
  ),
  (
    'tt_20261229_1800_singapore_action_for_aids_ransom_demand_data_breach',
    '2026-12-29:SG:singapore-action-for-aids-ransom-demand-data-breach',
    'SG',
    'singapore-action-for-aids-ransom-demand-data-breach',
    'action for aids singapore receives ransom demand over alleged data breach',
    '数据泄露',
    '2000+',
    2000,
    95,
    '[{"title":"Action for AIDS Singapore receives ransom demand over alleged data breach","url":"https://www.channelnewsasia.com/singapore/action-aids-singapore-receives-ransom-demand-over-alleged-data-breach-6741216","source":"CNA","snippet":"Action for AIDS Singapore said it takes the ransom threat seriously and is investigating the validity of the alleged data breach."}]',
    'CNA',
    'published',
    'trend_20261229_1800_singapore_action_for_aids_ransom_demand_data_breach',
    '2026-12-29T18:07:00.000Z',
    '2026-12-29T18:07:00.000Z',
    '2026-12-29T18:07:00.000Z'
  ),
  (
    'tt_20261229_1800_singapore_maybank_cyberattack_beyond_typical_banking_scams',
    '2026-12-29:SG:singapore-maybank-cyberattack-beyond-typical-banking-scams',
    'SG',
    'singapore-maybank-cyberattack-beyond-typical-banking-scams',
    'maybank cyberattack reveals risks beyond typical banking scams say experts',
    '金融安全',
    '2000+',
    2000,
    96,
    '[{"title":"''Very unusual'': Maybank cyberattack reveals risks beyond typical banking scams, say experts","url":"https://www.channelnewsasia.com/singapore/maybank-cyberattack-risks-beyond-typical-scams-experts-6741351","source":"CNA","snippet":"Cybersecurity and legal experts warn that the Maybank cyberattack highlights systemic banking risks beyond conventional social engineering scams."}]',
    'CNA',
    'published',
    'trend_20261229_1800_singapore_maybank_cyberattack_beyond_typical_banking_scams',
    '2026-12-29T18:08:00.000Z',
    '2026-12-29T18:08:00.000Z',
    '2026-12-29T18:08:00.000Z'
  ),
  (
    'tt_20261229_1800_iata_2027_power_bank_100wh_cabin_ban_11_airlines',
    '2026-12-29:TW:iata-2027-power-bank-100wh-cabin-ban-11-airlines',
    'TW',
    'iata-2027-power-bank-100wh-cabin-ban-11-airlines',
    'iata 68th dangerous goods regulations enforce 100wh power bank ban from jan 1 2027 across 11 airlines',
    '航空出行',
    '100+',
    100,
    93,
    '[{"title":"行動電源放隨身照樣被丟掉！1/1起搭飛機新制全面實施，11 家航空公司規定一次看","url":"https://www.storm.mg/lifestyle/11195058","source":"風傳媒","snippet":"Under IATA 68th Dangerous Goods Regulations effective Jan 1, 2027, power banks over 100Wh are banned from flights across major carriers including EVA Air, China Airlines, and Starlux."}]',
    '風傳媒',
    'published',
    'trend_20261229_1800_iata_2027_power_bank_100wh_cabin_ban_11_airlines',
    '2026-12-29T18:09:00.000Z',
    '2026-12-29T18:09:00.000Z',
    '2026-12-29T18:09:00.000Z'
  ),
  (
    'tt_20261229_1800_nature_coal_mine_methane_tech_pathways_1_5c',
    '2026-12-29:CA:nature-coal-mine-methane-tech-pathways-1-5c',
    'CA',
    'nature-coal-mine-methane-tech-pathways-1-5c',
    'global coal mine methane and technological pathways to a 1.5c future',
    '气候科技',
    '100+',
    100,
    94,
    '[{"title":"Global coal mine methane and technological pathways to a 1.5 °C future","url":"https://www.nature.com/articles/s41558-026-02828-1","source":"Nature","snippet":"Researchers construct high-resolution mine-level methane datasets and model technological mitigation pathways aligned with the Paris Agreement 1.5 °C target."}]',
    'Nature',
    'published',
    'trend_20261229_1800_nature_coal_mine_methane_tech_pathways_1_5c',
    '2026-12-29T18:10:00.000Z',
    '2026-12-29T18:10:00.000Z',
    '2026-12-29T18:10:00.000Z'
  ),
  (
    'tt_20261229_1800_playstation_2027_ps5_game_lineup_preview_ign',
    '2026-12-29:FR:playstation-2027-ps5-game-lineup-preview-ign',
    'FR',
    'playstation-2027-ps5-game-lineup-preview-ign',
    'what to expect from playstation in 2027 ps5 lineup preview',
    'PlayStation',
    '200+',
    200,
    92,
    '[{"title":"What to Expect from PlayStation in 2027","url":"https://za.ign.com/intergalactic-the-heretic-prophet/248141/what-to-expect-from-playstation-in-2027","source":"IGN","snippet":"Preview of major PS5 releases slated for 2027 including God of War: Laufey and Final Fantasy 7 Revelation."}]',
    'IGN',
    'published',
    'trend_20261229_1800_playstation_2027_ps5_game_lineup_preview_ign',
    '2026-12-29T18:11:00.000Z',
    '2026-12-29T18:11:00.000Z',
    '2026-12-29T18:11:00.000Z'
  ),
  (
    'tt_20261229_1800_playstation_console_box_recycling_post_backlash',
    '2026-12-29:NL:playstation-console-box-recycling-post-backlash',
    'NL',
    'playstation-console-box-recycling-post-backlash',
    'playstation under fire on x for advising gamers to throw away console boxes',
    'PlayStation',
    '200+',
    200,
    90,
    '[{"title":"PlayStation onder vuur om advies verpakkingen weg te gooien","url":"https://gameliner.nl/nieuws/playstation-onder-vuur-om-advies-verpakkingen-weg-te-gooien/114180","source":"Gameliner","snippet":"PlayStation faced gamer backlash on X after suggesting console packaging boxes belong in the paper recycling bin."}]',
    'Gameliner',
    'published',
    'trend_20261229_1800_playstation_console_box_recycling_post_backlash',
    '2026-12-29T18:12:00.000Z',
    '2026-12-29T18:12:00.000Z',
    '2026-12-29T18:12:00.000Z'
  ),
  (
    'tt_20261229_1800_samsung_galaxy_s24_india_flipkart_price_drop_47500',
    '2026-12-29:IN:samsung-galaxy-s24-india-flipkart-price-drop-47500',
    'IN',
    'samsung-galaxy-s24-india-flipkart-price-drop-47500',
    'samsung galaxy s24 drops to rs 47500 without exchange on flipkart india',
    '三星',
    '200+',
    200,
    91,
    '[{"title":"Samsung Galaxy S24 Deal: ₹47,500 में मिल रहा है ये फ्लैगशिप फोन, बिना एक्सचेंज के पाएं सबसे सस्ता रेट","url":"https://hindi.gizbot.com/news/samsung-galaxy-s24-best-deal-2026-get-it-for-47500-without-exchange-offers-on-flipkart-today-011-47709.html","source":"Gizbot","snippet":"Samsung Galaxy S24 is available on Flipkart at an effective price of Rs 47,500 without requiring trade-in exchange offers."}]',
    'Gizbot',
    'published',
    'trend_20261229_1800_samsung_galaxy_s24_india_flipkart_price_drop_47500',
    '2026-12-29T18:13:00.000Z',
    '2026-12-29T18:13:00.000Z',
    '2026-12-29T18:13:00.000Z'
  ),
  (
    'tt_20261229_1800_japan_daihatsu_move_sr_xx_keicar_design_gallery',
    '2026-12-29:JP:japan-daihatsu-move-sr-xx-keicar-design-gallery',
    'JP',
    'japan-daihatsu-move-sr-xx-keicar-design-gallery',
    'new daihatsu move sr xx kei car design gallery trends in japan',
    '汽车产业',
    '1000+',
    1000,
    90,
    '[{"title":"ギャラリー：新型ダイハツ ムーヴ SR-XX","url":"https://www.gqjapan.jp/gallery/20261229-daihatsu-news","source":"GQ Japan","snippet":"GQ Japan showcases the new Daihatsu Move SR-XX compact kei car design and urban practicality."}]',
    'GQ Japan',
    'published',
    'trend_20261229_1800_japan_daihatsu_move_sr_xx_keicar_design_gallery',
    '2026-12-29T18:14:00.000Z',
    '2026-12-29T18:14:00.000Z',
    '2026-12-29T18:14:00.000Z'
  ),
  (
    'tt_20261229_1800_netflix_premieres_nakhrewaalii_india_streaming_window',
    '2026-12-29:IN:netflix-premieres-nakhrewaalii-india-streaming-window',
    'IN',
    'netflix-premieres-nakhrewaalii-india-streaming-window',
    'netflix premieres aanand l rai romantic comedy nakhrewaalii after october theatrical run',
    'Netflix',
    '200+',
    200,
    89,
    '[{"title":"Netflix premieres romantic comedy ''Nakhrewaalii''","url":"https://www.bizasialive.com/netflix-premieres-romantic-comedy-nakhrewaalii/","source":"BizAsiaLive","snippet":"Netflix premiered Aanand L Rai''s romantic comedy Nakhrewaalii following its October theatrical release."}]',
    'BizAsiaLive',
    'published',
    'trend_20261229_1800_netflix_premieres_nakhrewaalii_india_streaming_window',
    '2026-12-29T18:15:00.000Z',
    '2026-12-29T18:15:00.000Z',
    '2026-12-29T18:15:00.000Z'
  ),
  (
    'tt_20261229_1800_uk_ftse_250_rolls_royce_2027_capital_market_outlook',
    '2026-12-29:GB:uk-ftse-250-rolls-royce-2027-capital-market-outlook',
    'GB',
    'uk-ftse-250-rolls-royce-2027-capital-market-outlook',
    'ftse 250 outlook 2 uk shares tipped to outperform rolls royce by december 2027',
    '资本市场',
    '1000+',
    1000,
    90,
    '[{"title":"2 UK shares tipped to rise higher than Rolls-Royce by December 2027","url":"https://uk.finance.yahoo.com/news/2-uk-shares-tipped-rise-082555016.html","source":"Yahoo Finance UK","snippet":"After years of surging gains for Rolls-Royce, City brokers highlight FTSE 250 mid-cap contenders for 2027 outperformance."}]',
    'Yahoo Finance UK',
    'published',
    'trend_20261229_1800_uk_ftse_250_rolls_royce_2027_capital_market_outlook',
    '2026-12-29T18:16:00.000Z',
    '2026-12-29T18:16:00.000Z',
    '2026-12-29T18:16:00.000Z'
  ),
  (
    'tt_20261229_1800_british_airways_denies_50_passengers_oxygen_depletion',
    '2026-12-29:CA:british-airways-denies-50-passengers-oxygen-depletion',
    'CA',
    'british-airways-denies-50-passengers-oxygen-depletion',
    'british airways denies boarding to 50 passengers in vancouver after inbound medical emergency depletes oxygen',
    '航空出行',
    '200+',
    200,
    91,
    '[{"title":"Airline denies boarding to 50 passengers after health emergency depletes supplies","url":"https://www.foxnews.com/travel/travelers-blindsided-50-passengers-abruptly-removed-right-before-takeoff","source":"Fox News","snippet":"A British Airways flight left 50 passengers behind in Vancouver after a medical emergency on the inbound leg depleted onboard oxygen bottles."}]',
    'Fox News',
    'published',
    'trend_20261229_1800_british_airways_denies_50_passengers_oxygen_depletion',
    '2026-12-29T18:17:00.000Z',
    '2026-12-29T18:17:00.000Z',
    '2026-12-29T18:17:00.000Z'
  ),
  (
    'tt_20261229_1800_americas_flight_disruptions_airspace_restrictions_severe_weather',
    '2026-12-29:CH:americas-flight-disruptions-airspace-restrictions-severe-weather',
    'CH',
    'americas-flight-disruptions-airspace-restrictions-severe-weather',
    'flight disruptions ripple across the americas amid airspace restrictions and severe weather',
    '航空出行',
    '500+',
    500,
    91,
    '[{"title":"Flight disruptions ripple across the Americas after US strikes on Cuba, severe weather","url":"https://www.wral.com/news/local/flight-disruptions-raleigh-us-cuba-strikes-severe-weather-december-2026/","source":"WRAL","snippet":"FAA projected hours-long delays for flights headed into the Caribbean over the Gulf of Mexico and Atlantic amid airspace restrictions and severe weather."}]',
    'WRAL',
    'published',
    'trend_20261229_1800_americas_flight_disruptions_airspace_restrictions_severe_weather',
    '2026-12-29T18:18:00.000Z',
    '2026-12-29T18:18:00.000Z',
    '2026-12-29T18:18:00.000Z'
  ),
  (
    'tt_20261229_1800_air_france_miami_airport_security_sweep_ground_stop',
    '2026-12-29:IT:air-france-miami-airport-security-sweep-ground-stop',
    'IT',
    'air-france-miami-airport-security-sweep-ground-stop',
    'potential threat involving air france flight at miami airport prompts security sweep and ground stop',
    '航空出行',
    '200+',
    200,
    90,
    '[{"title":"Potential threat involving Air France flight at Miami airport prompts security sweep, ground stop lifted","url":"https://www.foxnews.com/us/potential-threat-involving-air-france-flight-miami-airport-prompts-security-sweep-ground-stop-lifted","source":"Fox News","snippet":"Miami-Dade deputies conducted a security sweep of an arriving Air France flight at Miami International Airport before lifting a brief ground stop."}]',
    'Fox News',
    'published',
    'trend_20261229_1800_air_france_miami_airport_security_sweep_ground_stop',
    '2026-12-29T18:19:00.000Z',
    '2026-12-29T18:19:00.000Z',
    '2026-12-29T18:19:00.000Z'
  ),
  (
    'tt_20261229_1800_hawaii_big_island_wildfire_140_acres_evacuation',
    '2026-12-29:NZ:hawaii-big-island-wildfire-140_acres_evacuation',
    'NZ',
    'hawaii-big-island-wildfire-140-acres-evacuation',
    'wildfire on hawaii big island destroys 140 acres forcing hundreds to evacuate',
    '极端天气',
    '100+',
    100,
    89,
    '[{"title":"Wildfire on Hawaii''s Big Island Races Toward Homes, Forcing Hundreds to Evacuate","url":"https://www.yahoo.com/news/weather-news/articles/wildfire-hawaii-big-island-races-160046579.html","source":"Yahoo News","snippet":"An uncontained brush fire destroyed 140 acres on Hawaii''s Big Island, forcing hundreds of residents to evacuate."}]',
    'Yahoo News',
    'published',
    'trend_20261229_1800_hawaii_big_island_wildfire_140_acres_evacuation',
    '2026-12-29T18:20:00.000Z',
    '2026-12-29T18:20:00.000Z',
    '2026-12-29T18:20:00.000Z'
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
