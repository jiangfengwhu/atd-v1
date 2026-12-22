-- Idempotent seed migration for 2026-12-22 21:00 UTC batch of 20 AI-polished Chinese trend posts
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
    'trend_20261222_2100_meta_muse_ai_agent_network',
    'official_trends',
    '让我的 AI 找你的 AI 约饭！Meta 推出 Muse 智能体互联网络，开启 Agent-to-Agent 社交新范式'
      || char(10) || char(10)
      || '据 TechCrunch 与 The Verge 报道，Meta 正式推出 Muse AI 智能体互联网络（Muse Network），首次允许用户的个人 AI 代理与亲友的 AI 代理在共享数字空间中直接对话、交换偏好并自动协调日程与聚会安排。用户只需向自己的 Muse 下达高层意图，双方代理即可在后台完成时间槽比对、地点筛选与细节确认，把繁琐的多方沟通交给智能体协作完成。'
      || char(10) || char(10)
      || '深度观察：这标志着消费级 AI 正从「单人对话助手」迈向「多智能体网络（Agent-to-Agent Network）」。从系统架构看，A2A 社交网络真正的工程挑战并不在对话流畅度，而在于细粒度权限边界（哪些日历空闲、位置或偏好可以暴露给对方代理）、防提示词注入的跨代理安全沙箱，以及多轮异步协商的状态一致性与最终人工确认（Human-in-the-loop）机制。一旦社交图谱沉淀为代理间协议，平台护城河将从「人类关系链」升级为「代理互操作网络」。'
      || char(10) || char(10)
      || '讨论引导：如果个人 AI 代理可以代表你在共享空间里和朋友、同事的 AI 自动沟通排期，你会愿意开放多大程度的日历与个人偏好权限？最担心哪些隐私或「越权替你做决定」的风险？'
      || char(10) || char(10)
      || '#AI智能体 #Meta #社交网络 #多智能体协作'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- TechCrunch: https://techcrunch.com/2026/12/22/have-your-muse-talk-to-my-muse-and-well-get-something-on-the-calendar/'
      || char(10)
      || '- The Verge: https://www.theverge.com/tech/1060822/meta-muse-agent-network-shared-spaces',
    'https://techcrunch.com/wp-content/uploads/2026/09/muse-ai-meta.jpg?w=1200',
    '["AI智能体","Meta","社交网络","多智能体协作"]',
    0,
    0,
    '2026-12-22T21:01:00.000Z',
    '2026-12-22T21:01:00.000Z'
  ),
  (
    'trend_20261222_2100_chatgpt_voice_mode_mercotte_recipes',
    'official_trends',
    '双手沾满面粉也能跟着大师做甜点！法国烘焙名家 Mercotte 联手 ChatGPT 免费语音模式落地厨房场景'
      || char(10) || char(10)
      || '据法国科技媒体 Clubic 与 The Media Leader 报道，法国知名烘焙评论家兼节目评委 Mercotte 正式与 OpenAI 达成合作，将其精选的 10 道节日传统甜点食谱深度接入 ChatGPT 免费语音模式。用户在厨房忙碌、双手沾满面粉或奶油而不便触碰屏幕时，可直接通过自然语音实时提问、控制步骤节奏并获取火候与替代食材建议，体验全程「免手操作」的交互式烹饪指导。'
      || char(10) || char(10)
      || '深度观察：这起跨界合作精准踩中了多模态语音 AI 的黄金落地场景——「手眼被占用、容错窗口短、需要动态纠偏」的垂直生活任务。相比静态图文菜谱或需要反复暂停拖拽的视频教程，全双工低延迟语音交互配合领域专家的结构化知识注入，不仅降低了 AI 在烹饪配比与工艺细节上的幻觉率，也为专业内容 IP 探索出一条「从内容出版走向实时交互式体验授权」的新商业化路径。'
      || char(10) || char(10)
      || '讨论引导：除了厨房烘焙之外，你认为还有哪些日常或专业场景（例如汽修排障、健身纠姿、硬件装机、乐器练习）最适合通过「低延迟实时语音 AI + 领域专家知识库」实现体验跃升？'
      || char(10) || char(10)
      || '#语音AI #ChatGPT #多模态交互 #AI应用'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Clubic: https://www.clubic.com/actualite-645208-mercotte-chatgpt-dix-recettes-noel-mode-vocal-gratuit.html'
      || char(10)
      || '- The Media Leader: https://fr.themedialeader.com/mercotte-sinvite-dans-chatgpt-pour-accompagner-les-desserts-de-fetes/',
    'https://pic.clubic.com/v1/images/2488378/raw',
    '["语音AI","ChatGPT","多模态交互","AI应用"]',
    0,
    0,
    '2026-12-22T21:02:00.000Z',
    '2026-12-22T21:02:00.000Z'
  ),
  (
    'trend_20261222_2100_nvidia_stock_margin_scrutiny_rebound',
    'official_trends',
    '高位回撤 41% 后迎来反弹，华尔街却开始审视英伟达「异常平滑的利润率」：AI 算力周期迎来分水岭？'
      || char(10) || char(10)
      || '据 Yahoo Finance 与《华尔街日报》（WSJ）报道，英伟达股价在自 10 月初历史高点累计回撤约 41% 后，近期出现明显反弹修复，市场围绕「当下是否是抄底窗口」分歧加剧。与此同时，WSJ 发文指出英伟达近年来异常平稳的高毛利率曲线值得投资者更审慎地拆解，资本市场正重新评估超大规模云厂商 AI 资本开支（CapEx）持续性、自研 ASIC 替代节奏与算力估值锚点。'
      || char(10) || char(10)
      || '深度观察：英伟达股价剧烈波动的底层逻辑，是 AI 基础设施正从「不计成本抢卡训练」过渡到「推理单位 Token 成本精算」的新周期。虽然 CUDA 生态、NVLink 集群互联与软件栈仍在通用训练端维持极强护城河，但随着云巨头加速部署自研定制芯片（TPU/Trainium/MTIA）并在推理端引入激进量化与稀疏架构，硬件溢价空间必然面临周期性回归压力——这也倒逼上游芯片商从单卖加速卡转向整机柜系统与全栈软件订阅。'
      || char(10) || char(10)
      || '讨论引导：站在开发者与技术决策者视角，你认为未来两年企业级 AI 算力采购会继续向英伟达生态高度集中，还是会在推理侧加速向自研 ASIC 与开源异构算力分流？'
      || char(10) || char(10)
      || '#英伟达 #AI算力 #半导体 #科技股'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Yahoo Finance: https://finance.yahoo.com/markets/stocks/articles/nvidia-stock-buy-now-191708921.html'
      || char(10)
      || '- WSJ: https://www.wsj.com/finance/investing/nvidias-smooth-profit-margins-deserve-more-scrutiny-3e3d8138',
    'https://s.yimg.com/lo/mysterio/api/8dcf6ef0e5803e4e27ef777cbf08192fe68d8b2e3d5a55ea42444a4707e195fc/lightyear_networkapi/resizefill_w1200%3Bquality_80%3Bformat_webp/https%3A%2F%2Fmedia.zenfs.com%2Fen%2Ftrefis_142%2Fcde9273399eaf3f2ee471abdfcc48a8e.jpg',
    '["英伟达","AI算力","半导体","科技股"]',
    0,
    0,
    '2026-12-22T21:03:00.000Z',
    '2026-12-22T21:03:00.000Z'
  ),
  (
    'trend_20261222_2100_canadian_blood_services_cyber_breach',
    'official_trends',
    '加拿大血液服务局确认遭遇网络入侵：应急响应全面启动，线下献血与核心供血业务顶住冲击保持运转'
      || char(10) || char(10)
      || '据 CTV News 与 Global News 报道，负责加拿大全国大部分地区血液及血浆供应的加拿大血液服务局（Canadian Blood Services）正式确认遭遇一起网络安全入侵事件，目前已联合外部安全专家与执法机构启动应急响应与取证排查。值得庆幸的是，该机构强调全国线下献血中心与医院核心供血配送链条目前均维持正常运转，未发生临床用血中断。'
      || char(10) || char(10)
      || '深度观察：医疗与生命支持类关键基础设施屡屡成为勒索软件与数据窃取组织的高价值目标，因为停摆代价直接关乎患者生命。本次事件中「信息系统遇袭但线下采集与临床供血未停摆」，恰恰印证了关键行业架构设计中「IT 办公/预约网络与 OT 核心业务/冷链履约链路严格隔离」以及离线纸质/本地冗余应急预案的重要性。面向未来，如何在确保敏感医疗献血者隐私零泄露的同时，建立可演练、可验证的降级运行机制，是医疗信息化不可回避的底线工程。'
      || char(10) || char(10)
      || '讨论引导：对于医院、血站、水电等生命线级关键基础设施，你认为在遭遇网络攻击时，最值得提前演练和投入预算的保底机制是物理隔离与离线容灾，还是零信任微隔离与全天候 SOC 主动狩猎？'
      || char(10) || char(10)
      || '#网络安全 #医疗信息化 #关键基础设施 #应急响应'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- CTV News: https://www.ctvnews.ca/health/article/canadian-blood-services-responding-to-cybersecurity-breach-donor-centres-still-open/'
      || char(10)
      || '- Global News: https://globalnews.ca/news/12203172/canadian-blood-services-cybersecurity-breach/',
    'https://www.ctvnews.ca/resizer/v2/GQFAIRCDZURQ6TS5A336XSHGHQ.jpg?smart=true&auth=5ec6f109f546669438c041d9475a124495dad7db27cd56776a21ed403d794854&width=1200&height=630',
    '["网络安全","医疗信息化","关键基础设施","应急响应"]',
    0,
    0,
    '2026-12-22T21:04:00.000Z',
    '2026-12-22T21:04:00.000Z'
  ),
  (
    'trend_20261222_2100_japan_banks_old_ios_app_fraud_halt',
    'official_trends',
    '旧版 iPhone 银行 App 疑遭远程盗刷数百万日元！瑞穗与三菱 UFJ 紧急停用旧 iOS 端应用'
      || char(10) || char(10)
      || '据《日本经济新闻》与《产经新闻》报道，日本近期曝出多起搭载老旧版本 iOS 系统的手机银行 App 疑似遭到远程不正当操作、导致储户数百万日元存款流出的恶性安全事件。事发后，瑞穗银行（Mizuho）与三菱 UFJ 银行（MUFG）等大型金融机构紧急宣布停止对旧版 iOS 终端的银行 App 支持；日本全国银行协会（全银协）同时重申既定指引，原则上在客户无重大过失的情况下应对非授权损失予以赔付。'
      || char(10) || char(10)
      || '深度观察：这起事件深刻揭示了移动金融安全中的「长尾旧系统债」。大量普通用户尤其是年长储户长期使用已停止官方安全补丁支持的旧机型或旧版操作系统，一旦公开的内核提权或远程代码执行漏洞被黑产武器化，仅靠 App 层自身的登录密码与短信验证码便形同虚设。对金融科技研发团队而言，建立动态的「最低安全 OS 基线强制校验（Device Attestation + 风险引擎熔断）」，同时为老旧设备用户提供平滑的替代认证或限额保护方案，是平衡安全底线与普惠金融体验的必修课。'
      || char(10) || char(10)
      || '讨论引导：当发现老旧手机系统存在高危漏洞可能威胁资金安全时，你认为银行 App 应该果断「一刀切」强制停止旧系统登录，还是采取降级限额 + 硬件安全密钥等过渡保护策略？'
      || char(10) || char(10)
      || '#移动安全 #金融风控 #iOS安全 #银行业'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- 日本経済新聞: https://www.nikkei.com/article/DGXZQOUB220XE0S6A221C2000000/'
      || char(10)
      || '- 産経ニュース: https://www.sankei.com/article/20261222-JNCEFX2C2NMGLPSYAWK4NJWWMA/',
    'https://article-image-ix.nikkei.com/https%3A%2F%2Fimgix-proxy.n8s.jp%2FDSXZQO4069458022122026000000-1.jpg?auto=compress&bg=FFFF&crop=focalpoint&fit=crop&fm=jpg&h=630&w=1200&s=6b574535f71f50179b280ca0d39bb5f2',
    '["移动安全","金融风控","iOS安全","银行业"]',
    0,
    0,
    '2026-12-22T21:05:00.000Z',
    '2026-12-22T21:05:00.000Z'
  ),
  (
    'trend_20261222_2100_midinero_uruguay_fintech_outage_bcu',
    'official_trends',
    '乌拉圭主流电子钱包 MiDinero 持续宕机引央行介入，拉美数字支付平台核心账务韧性迎大考'
      || char(10) || char(10)
      || '据乌拉圭媒体 Montevideo Portal 与 la diaria 报道，Prosegur 旗下乌拉圭主流电子钱包与预付卡平台 MiDinero 自上周末起发生 App 与网页端数字化服务持续中断，大量用户无法进行线上转账与账户管理。事件迅速引起乌拉圭中央银行（BCU）介入并发布官方公告，MiDinero 方面亦向监管上报信息系统受影响情况并对外说明实体卡线下消费等仍可使用的受限服务清单。'
      || char(10) || char(10)
      || '深度观察：对于已深度渗透日常薪资发放与零售消费的区域数字钱包而言，跨越整个周末的长周期核心系统中断不仅会直接侵蚀用户信任，还极易在社交网络发酵为挤兑恐慌。从分布式支付架构看，发卡授权网关、实体卡清算通道与面向用户的数字钱包前端理应实现彻底解耦与多活容灾；此外，在发生严重基础设施故障时，第一时间开放透明的状态页（Status Page）、明确告知「资金安全边界」与「可用降级通道」，往往比事后公关更能稳住市场预期。'
      || char(10) || char(10)
      || '讨论引导：你认为在高频民生支付系统发生长时间核心故障时，技术团队除了紧急恢复服务之外，最关键的故障透明度规范和用户资金保障机制应该包含哪些要素？'
      || char(10) || char(10)
      || '#金融科技 #数字支付 #系统宕机 #高可用架构'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Montevideo Portal: https://www.montevideo.com.uy/Noticias/Caida-de-MiDinero-BCU-emitio-comunicado-y-la-empresa-detallo-que-servicios-funcionan-uc986475'
      || char(10)
      || '- la diaria: https://ladiaria.com.uy/politica/articulo/2026/12/operaciones-digitales-de-mi-dinero-estan-suspendidas-y-la-empresa-reporto-afectacion-de-los-sistemas-informaticos-al-bcu/',
    'https://imagenes.montevideo.com.uy/imgnoticias/202612/_W1200/983924.jpg',
    '["金融科技","数字支付","系统宕机","高可用架构"]',
    0,
    0,
    '2026-12-22T21:06:00.000Z',
    '2026-12-22T21:06:00.000Z'
  ),
  (
    'trend_20261222_2100_uk_ebike_escooter_battery_fire_warning',
    'official_trends',
    '圣诞节礼季拉响锂电火警！英国消防与新加坡媒体联手警示电动滑板车与电助力车劣质电池热失控风险'
      || char(10) || char(10)
      || '据 BBC 与亚洲新闻台（CNA）报道，随着岁末节礼季电动滑板车（e-scooter）与电助力自行车（e-bike）成为热门礼单，英国多地消防部门与新加坡媒体同步发出安全预警，提醒消费者高度警惕劣质锂离子电池在室内充电引发的爆燃事故。报道直指部分跨境低价产品、非原装改装电芯以及缺失合格电池管理系统（BMS）的充电器，一旦发生过充或物理磕碰，极易在数十秒内演变为难以扑灭的热失控大火。'
      || char(10) || char(10)
      || '深度观察：微出行（Micro-mobility）电动化在降低城市短途通勤碳排的同时，正暴露出消费级电池供应链「标准碎片化与监管滞后」的硬伤。与经过严苛车规级认证的新能源汽车动力电池包不同，低价两轮锂电池组往往为了压低 BOM 成本而缩减电芯一致性筛选、温度传感器与独立过充保护电路，且长期缺乏强制性的 UL/CE 认证溯源与社区集中安全充电设施，本质上是硬件工程安全红线让位于恶性价格战的典型后果。'
      || char(10) || char(10)
      || '讨论引导：要从根本上降低电动滑板车与电助力车的室内锂电火灾隐患，你认为最有效的抓手是强制推行带芯片鉴权的原厂安全认证标准，还是普及社区户外集中智能换电/充电柜？'
      || char(10) || char(10)
      || '#电池安全 #硬件工程 #微出行 #公共安全'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- BBC: https://www.bbc.co.uk/news/articles/cj755nyvwxz2o'
      || char(10)
      || '- CNA: https://www.channelnewsasia.com/watch/cna-explains-what-happens-when-lithium-ion-battery-catches-fire-your-gift-risk-6727216',
    'https://ichef.bbci.co.uk/ace/branded_news/1200/cpsprodpb/add6/live/54a7b730-fd4e-11f1-846a-eb263a05727a.png',
    '["电池安全","硬件工程","微出行","公共安全"]',
    0,
    0,
    '2026-12-22T21:07:00.000Z',
    '2026-12-22T21:07:00.000Z'
  ),
  (
    'trend_20261222_2100_tesla_autopilot_semi_truck_crash_lawsuit',
    'official_trends',
    '持续追踪半挂卡车 11 秒仍发生致命钻底碰撞！特斯拉 Autopilot 诉讼案再拷问纯视觉边界与人机接管'
      || char(10) || char(10)
      || '据 Jalopnik 与彭博社（Bloomberg）报道，美国伊利诺伊州一起针对特斯拉 Autopilot 的致命车祸诉讼细节近日曝光。诉状称，涉事车辆在开启辅助驾驶状态下，系统传感器已持续追踪前方半挂卡车长达 11 秒，却最终未能有效制动而发生惨烈钻底碰撞。这起案件再度将纯视觉辅助驾驶在大型商用车特殊轮廓下的长尾感知缺陷、L2 级人机共驾中的注意力疲劳以及产品营销命名边界推上行业舆论风口。'
      || char(10) || char(10)
      || '深度观察：大型半挂卡车尾部离地间隙高、反光与阴影结构复杂，历来是自动驾驶感知与规划链路中最危险的经典 Corner Case 之一。即使感知模型成功框出了目标，一旦下游轨迹预测、占用网络（Occupancy Network）或紧急制动（AEB）融合策略对静止/低速跨车道大型障碍物存在置信度抖动，就可能在关键窗口错失减速时机。从工程伦理与系统安全角度看，L2 辅助驾驶不仅需要更扎实的冗余感知与极端场景仿真闭环，更必须在人机交互（HMI）层面杜绝过度自信诱导，强化驾驶员状态监测与及时接管机制。'
      || char(10) || char(10)
      || '讨论引导：在高阶辅助驾驶快速普及的今天，你认为降低这类致命长尾事故的关键，在于多传感器融合（如引入激光雷达/4D 毫米波雷达作为物理冗余），还是更严格的 L2 命名监管与驾驶员接管约束？'
      || char(10) || char(10)
      || '#自动驾驶 #特斯拉 #汽车安全 #纯视觉方案'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Jalopnik: https://www.jalopnik.com/2354046/doctor-decapitated-tesla-autopilot-slammed-semi/'
      || char(10)
      || '- Bloomberg: https://www.bloomberg.com/features/2026-tesla-autopilot-trucks/',
    'https://www.jalopnik.com/img/gallery/doctor-decapitated-after-tesla-autopilot-slammed-into-semi-after-tracking-the-truck-for-11-seconds-lawsuit-claims/l-intro-1797953878.jpg',
    '["自动驾驶","特斯拉","汽车安全","纯视觉方案"]',
    0,
    0,
    '2026-12-22T21:08:00.000Z',
    '2026-12-22T21:08:00.000Z'
  ),
  (
    'trend_20261222_2100_nj_agrivoltaics_solar_farmland_program',
    'official_trends',
    '一边发电一边种地放牧！美国新泽西州启动「农光互补」新计划，破解清洁能源与耕地保护之争'
      || char(10) || char(10)
      || '据 WHYY 与 Resilience 报道，美国新泽西州正式启动一项名为「农光互补（Agrivoltaics）」的双重用途光伏示范与推广计划，探索在活跃农田上方部署高架或单轴跟踪光伏阵列，让太阳能发电与耐阴作物种植、牧场放牧在同一块土地上并行运转。该计划旨在推动州内清洁能源装机目标的同时，正面化解光伏扩张与优质耕地保护之间日益尖锐的土地竞争矛盾。'
      || char(10) || char(10)
      || '深度观察：农光互补并非简单的「地里架板子」，而是一套跨学科的微气候协同工程。光伏板适度遮阴能够降低夏季地表蒸腾作用、缓解牧草与耐阴作物的热胁迫，而下方植被蒸腾带来的局部降温又能反过来提升光伏组件的光电转换效率（硅电池在高温下效率会明显衰减）。不过其规模化推广仍面临更高支架钢材成本、大型农机通行净空设计以及并网电价收益分成模式等现实经济账考验。'
      || char(10) || char(10)
      || '讨论引导：在新能源装机持续狂飙、土地资源日趋紧张的背景下，你更看好「农光互补/渔光互补」这类复合土地利用模式，还是向荒漠戈壁与海上漂浮光伏进一步要空间？'
      || char(10) || char(10)
      || '#新能源 #光伏技术 #气候科技 #智慧农业'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- WHYY: https://whyy.org/articles/new-jersey-solar-energy-agrivoltaics/'
      || char(10)
      || '- Resilience: https://www.resilience.org/stories/2026-12-22/agrivoltaics-the-good-the-bad-and-the-ugly/',
    'https://d1fw4rghwibahr.cloudfront.net/wp-content/uploads/2026/12/new-jersey-farms-animals-JD-121526-04.jpg',
    '["新能源","光伏技术","气候科技","智慧农业"]',
    0,
    0,
    '2026-12-22T21:09:00.000Z',
    '2026-12-22T21:09:00.000Z'
  ),
  (
    'trend_20261222_2100_refurbished_ps5_holiday_market_pricing',
    'official_trends',
    '圣诞季 PS5 现货紧俏，认证翻新机成香饽饽：主机生命周期后半段的理性消费与循环硬件经济学'
      || char(10) || char(10)
      || '据 Engadget 与 Tom''s Guide 报道，临近圣诞购物高峰，多渠道全新 PlayStation 5 主机再度出现缺货或价格坚挺现象，推动越来越多玩家将目光转向官方认证翻新（Certified Refurbished）及正规平台翻新主机。Engadget 详细盘点了不同渠道翻新 PS5 的典型定价区间、保修覆盖与翻新品控门槛，为预算敏感型玩家提供了极具参考价值的避坑指南。'
      || char(10) || char(10)
      || '深度观察：传统上游戏主机在发售五年后往往会迎来大幅官方降价，但在本世代受制于先进制程晶圆成本居高不下、关税与通胀压力，全新主机不仅鲜有降价甚至在部分地区逆势提价。这种反常定价曲线直接催生了「官翻循环硬件市场」的繁荣：对厂商而言，通过官方翻新体系回收质检、重配原厂保修并二次销售，既能以更低门槛吸收价格敏感的新增用户、扩大 PSN 订阅与软件抽成基数，也能减少电子废弃物并把利润留在官方生态内。'
      || char(10) || char(10)
      || '讨论引导：在消费电子新品定价普遍走高的今天，购买游戏主机、笔记本或显示器等大件硬件时，你是否会优先考虑提供完整质保的「官方认证翻新机」？最看重哪些翻新品控细节？'
      || char(10) || char(10)
      || '#消费电子 #PS5 #循环经济 #硬件选购'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Engadget: https://www.engadget.com/2346276/how-much-refurbished-ps5-costs/'
      || char(10)
      || '- Tom''s Guide: https://www.tomsguide.com/gaming/playstation/ps5-restocks-latest-updates-where-to-buy',
    'https://www.engadget.com/img/gallery/how-much-does-a-refurbished-playstation-5-typically-cost/l-intro-1797326181.jpg',
    '["消费电子","PS5","循环经济","硬件选购"]',
    0,
    0,
    '2026-12-22T21:10:00.000Z',
    '2026-12-22T21:10:00.000Z'
  ),
  (
    'trend_20261222_2100_bbc_2026_scientific_breakthroughs_artemis',
    'official_trends',
    '从阿尔忒弥斯二号绕月到「仄米宇宙」探测！BBC 与纽约时报同步盘点 2026 年度硬核科学突破'
      || char(10) || char(10)
      || '据 BBC 与《纽约时报》（The New York Times）年终科学特辑盘点，2026 年成为基础科学与大工程探索的丰收之年：人类在半个多世纪后凭借阿尔忒弥斯二号（Artemis II）载人绕月任务重返深空轨道，微观物理界则在「仄米宇宙（zeptoverse，10⁻²¹ 米尺度）」粒子探测上取得关键突破，此外深海古沉船精准探测、生物医学与天文观测亦捷报频传。'
      || char(10) || char(10)
      || '深度观察：纵观 2026 年的重大科学里程碑，一个清晰的底层趋势是大科学装置与高性能计算/AI 辅助分析的深度耦合。无论是载人深空任务的精密轨道力学仿真与自主容错航电，还是高能粒子对撞机海量实时数据流中的极端稀有信号过滤，现代基础科学早已离不开软件工程、分布式数据处理与高精度传感器阵列的协同突破，工程能力正在直接决定人类认知边界的推进速度。'
      || char(10) || char(10)
      || '讨论引导：回望 2026 年的众多前沿科学进展，哪一项突破（深空探索、粒子物理、AI 辅助生命科学或能源材料）最让你感到震撼，并认为将在未来十年深刻改变普通人的生活？'
      || char(10) || char(10)
      || '#前沿科学 #深空探索 #粒子物理 #年度盘点'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- BBC: https://www.bbc.com/news/articles/cwlym70y08n7o'
      || char(10)
      || '- The New York Times: https://www.nytimes.com/2026/12/22/science/scientific-achievements-2026.html',
    'https://ichef.bbci.co.uk/news/1024/branded_news/5243/live/4dc14cf0-f872-11f1-aaf2-df08abe20933.jpg',
    '["前沿科学","深空探索","粒子物理","年度盘点"]',
    0,
    0,
    '2026-12-22T21:11:00.000Z',
    '2026-12-22T21:11:00.000Z'
  ),
  (
    'trend_20261222_2100_egypt_saqqara_ramses_ii_son_tomb',
    'official_trends',
    '埃及萨卡拉惊现拉美西斯二世王室新墓葬！竖井珍宝出土，科技考古解锁古埃及新王国密码'
      || char(10) || char(10)
      || '据 CBS News 与 BBC 报道，联合考古团队在埃及著名的萨卡拉（Saqqara）古墓群发掘出一座全新的深层竖井墓葬及大批保存完好的珍贵陪葬文物，初步铭文与形制考证显示该墓葬与古埃及传奇法老拉美西斯二世（Ramses II）之子及王室成员高度相关，为还原三千多年前古埃及新王国时期的宫廷礼制与社会图景提供了重量级实物证据。'
      || char(10) || char(10)
      || '深度观察：近几年埃及萨卡拉等核心遗址频频涌现重大发现，背后离不开现代无损探测与数字孪生技术在田野考古中的大规模普及。从探地雷达（GPR）、多光谱遥感成像到出土前的亚毫米级三维激光扫描与数字建模，科技手段让考古团队能够在「不开挖即感知地下空腔结构」的前提下制定精准发掘方案，并第一时间将脆弱文物转化为永久可共享的高精度 3D 数字资产，极大拓展了全球跨学科研究的协作边界。'
      || char(10) || char(10)
      || '讨论引导：随着三维扫描、遥感探测和 AI 古文字破译等技术深度介入考古学，你最期待科技考古在未来帮人类揭开哪一处历史遗迹或失落文明的未解之谜？'
      || char(10) || char(10)
      || '#科技考古 #古埃及 #数字孪生 #文化遗产'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- CBS News: https://www.cbsnews.com/news/burial-shaft-treasures-king-ramses-ii-son-found-egypt/'
      || char(10)
      || '- BBC: https://www.bbc.com/news/articles/cme881ll69r7o',
    'https://assets2.cbsnewsstatic.com/hub/i/r/2026/12/21/cfe350fe-ad66-4850-9627-f2c7c908f356/thumbnail/1200x630g8/deab3e80d5f335f890446284e4418922/ap26355452076472.jpg',
    '["科技考古","古埃及","数字孪生","文化遗产"]',
    0,
    0,
    '2026-12-22T21:12:00.000Z',
    '2026-12-22T21:12:00.000Z'
  ),
  (
    'trend_20261222_2100_japan_hokkaido_m74_aftershock_advisory',
    'official_trends',
    '北海道以东 7.4 级强震触发史上第三次「后发地震注意信息」，海沟型大震预警与防灾供应链承压'
      || char(10) || char(10)
      || '据韩国 KBS 灾难门户与《京乡新闻》报道，日本北海道以东海域突发 7.4 级强震后，日本气象厅随即发布制度设立以来的第三次「后发地震注意信息」，提醒民众未来一周内保持高度防灾戒备。与此同时，学界与媒体再度援引南海海槽等板块俯冲带地震能量持续累积的评估报告，引发东亚地区对 8.5 级以上特大海沟型地震监测预警与应急物资准备的广泛关注。'
      || char(10) || char(10)
      || '深度观察：「后发地震注意信息」本质上是一种基于概率风险评估的「前置窗口期社会协同机制」——它并不等同于精确的临震预报，而是在强震发生后将全社会防灾准备度从常态拉升至准应急状态。从技术基础设施看，日本近年来持续密布海底电缆地震海啸实时观测网（如 S-net、DONET），通过海底压力计与加速度计将海啸波与地震波的捕捉时间提前数十秒至数分钟，为高铁自动紧急制动、核电与半导体晶圆厂安全停机以及沿海人员疏散争取宝贵的黄金逃生窗口。'
      || char(10) || char(10)
      || '讨论引导：在地震这类目前仍无法精确短临预测的自然灾害面前，你认为「概率型风险注意预警」与海底实时监测网在多大程度上能提升普通民众与关键产业链的防灾韧性？'
      || char(10) || char(10)
      || '#地震预警 #防灾科技 #公共安全 #地球科学'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- KBS 재난포털: https://d.kbs.co.kr/news/view?newsCode=8745321&category=D'
      || char(10)
      || '- 경향신문: https://www.khan.co.kr/article/202612211501011',
    'https://news.kbs.co.kr/data/news/title_image/newsmp4/world24/2026/12/22/70_8745321.jpg',
    '["地震预警","防灾科技","公共安全","地球科学"]',
    0,
    0,
    '2026-12-22T21:13:00.000Z',
    '2026-12-22T21:13:00.000Z'
  ),
  (
    'trend_20261222_2100_us_christmas_severe_winter_storm_travel',
    'official_trends',
    '强冬季风暴正撞圣诞出行峰值！超 15 英寸暴雪与强风横扫美国中东部，航空调度与电网迎极限压力测试'
      || char(10) || char(10)
      || '据 BBC 与《卫报》（The Guardian）报道，一场强冬季风暴正席卷美国中东部广大地区，局部降雪量预计突破 15 英寸（约 38 厘米），并伴随时速 50 英里的强阵风与南部局地山洪预警。数百万正值圣诞节前出行最高峰的民众面临大面积航班延误取消、公路结冰封堵与潜在断电风险，全美交通运力网络与能源电网同步进入极限承压状态。'
      || char(10) || char(10)
      || '深度观察：极端天气叠加年度客流峰值，是对现代航空排班系统、机组资源重优化算法与区域配电网韧性的终极压力测试。历史经验表明，单点枢纽机场暴雪停摆并不可怕，真正导致全网大瘫痪的是「航班取消—机组滞留—排班系统状态失同步」的级联雪崩效应。近年来头部航司与物流网络正加快将实时气象图层、运筹优化求解器与自动化改签引擎打通，力求在风暴抵达前 24 至 48 小时完成主动削峰与机组预置，将系统崩溃风险降到最低。'
      || char(10) || char(10)
      || '讨论引导：面对极端天气频发对节假日大规模出行的冲击，你在日常出行或系统架构设计中，最看重哪类实时动态重规划与「提前主动降级」机制？'
      || char(10) || char(10)
      || '#极端天气 #航空调度 #基础设施韧性 #气象预警'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- BBC: https://www.bbc.co.uk/news/videos/cvwyy98zn3yeo'
      || char(10)
      || '- The Guardian: https://www.theguardian.com/us-news/2026/dec/22/christmas-travel-weather-storms',
    'https://ichef.bbci.co.uk/ace/branded_news/1200/cpsprodpb/cfe4/live/db051390-fe39-11f1-b462-6bbda1ac84cb.jpg',
    '["极端天气","航空调度","基础设施韧性","气象预警"]',
    0,
    0,
    '2026-12-22T21:14:00.000Z',
    '2026-12-22T21:14:00.000Z'
  ),
  (
    'trend_20261222_2100_lion_finance_acquires_citadele_bank_580m',
    'official_trends',
    '5.8 亿欧元创拉脱维亚银行业史上最大并购！英国 Lion Finance 拟控股波罗的海数字银行标杆 Citadele'
      || char(10) || char(10)
      || '据拉脱维亚权威媒体 DELFI 与国家广播电视台 LSM 报道，在伦敦证券交易所上市的金融集团 Lion Finance Group 宣布计划斥资 5.8 亿欧元，收购波罗的海地区数字银行标杆 Citadele 银行高达 90% 的股权。这笔交易不仅创下拉脱维亚银行业历史上最大单笔并购纪录，也迅速引发欧洲金融界对区域数字银行跨境整合及后续监管合规审批的高度关注。'
      || char(10) || char(10)
      || '深度观察：在欧洲利率环境趋于正常化与数字合规成本（如反洗钱、开放银行 API 与 DORA 数字韧性要求）持续攀升的双重驱动下，区域中型银行的规模效应愈发关键。Citadele 近年来凭借敏捷的移动银行体验、即时支付能力与云原生风控体系在波罗的海三国脱颖而出，成为跨境金融资本眼中的稀缺「数字化底座资产」。收购完成后，如何在保持 Citadele 原有产品迭代速度的同时实现跨国核心账务协同与严格合规治理，将是决定并购协同效应成败的关键。'
      || char(10) || char(10)
      || '讨论引导：你认为在银行业数字化浪潮中，区域敏捷型数字银行被大型跨国金融集团并购后，最大的挑战是技术栈整合的复杂性，还是组织官僚化导致的产品体验退化？'
      || char(10) || char(10)
      || '#金融科技 #数字银行 #跨境并购 #欧洲金融'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- DELFI: https://www.delfi.lv/bizness/37293360/bankas_un_finanses/120147433/lielakais-darijums-latvijas-banku-vesture-kas-jazina-par-citadeles-jauno-pirceju'
      || char(10)
      || '- LSM: https://www.lsm.lv/raksts/zinas/ekonomika/21.12.2026-lielbritanijas-lion-finance-group-par-580-miljoniem-eiro-plano-iegadaties-lidz-90-bankas-citadele-akciju.a677035/',
    'https://images.delfi.lv/media-api-image-cropper/v1/06587149-41b3-4a38-9d6c-7e07c7f00d2e.jpg?w=1200&h=675',
    '["金融科技","数字银行","跨境并购","欧洲金融"]',
    0,
    0,
    '2026-12-22T21:15:00.000Z',
    '2026-12-22T21:15:00.000Z'
  ),
  (
    'trend_20261222_2100_tesonet_zalgiris_acquire_utma_sportstech',
    'official_trends',
    'NordVPN 背后科技巨头跨界体育！Tesonet 联手 Žalgiris 控股格斗赛事 UTMA，用数字化重塑垂直体育 IP'
      || char(10) || char(10)
      || '据立陶宛媒体 Tie2 与 Delfi 报道，由立陶宛知名科技加速器 Tesonet（全球知名网络安全产品 NordVPN 的背后科技集团）与传统体育豪门 Žalgiris Group 联合成立的体育基础设施基金 Confluence Valley，已正式申请收购格斗赛事组织 UTMA 33.34% 股权以实现共同控股，标志着欧洲科技资本正加速向区域高粘性垂直体育 IP 纵深布局。'
      || char(10) || char(10)
      || '深度观察：网络安全与 SaaS 科技集团跨界控股体育赛事，绝非单纯的品牌曝光玩票，而是看中了「高情绪密度线下内容 + 全球化数字分发」的商业倍增效应。借助 Tesonet 擅长的全球订阅增长（DTC）、低延迟 OTT 直播基础设施、反盗播版权保护与数据化票务运营，原本局限于区域场馆的格斗赛事能够迅速蜕变为覆盖全欧乃至全球的按次付费（PPV）与会员制数字娱乐产品，展现「科技资本赋能实体文体 IP」的新样本。'
      || char(10) || char(10)
      || '讨论引导：当互联网与科技巨头跨界接手传统体育赛事 IP 时，你认为它们最能带来颠覆性体验升级的环节，是低延迟多视角互动直播、数字化票务周边，还是基于数据的赛事编排与社区运营？'
      || char(10) || char(10)
      || '#体育科技 #流媒体 #欧洲创投 #数字IP'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Tie2: https://tie2.lt/zalgirio-ir-tesonet-imone-perka-kovos-menu-organizacija-utma/'
      || char(10)
      || '- Delfi: https://www.delfi.lt/sportas/kitos-sporto-sakos/zalgirio-bendrasavininkai-tapo-utma-grupes-akcininkais-120352014',
    'https://tie2.lt/wp-content/uploads/2026/12/image-318.jpeg',
    '["体育科技","流媒体","欧洲创投","数字IP"]',
    0,
    0,
    '2026-12-22T21:16:00.000Z',
    '2026-12-22T21:16:00.000Z'
  ),
  (
    'trend_20261222_2100_france_record_340b_eur_borrowing_2027',
    'official_trends',
    '法国 2027 年将被迫发债 3400 亿欧元创历史新高！公债率逼近 120% 敲响欧洲财政与产业投入警钟'
      || char(10) || char(10)
      || '据法国《费加罗报》（Le Figaro）与 Laodong 报道，随着法国公共债务占 GDP 比重攀升至 119.6%，法国财政部预计将在 2027 年被迫向资本市场发行高达 3400 亿欧元的中长期国债，刷新历史最高年度融资纪录。在欧洲整体利率水平仍显著高于过去十年低息周期的背景下，巨额再融资与利息支出正成为欧洲核心经济体无法回避的财政紧箍咒。'
      || char(10) || char(10)
      || '深度观察：主权债务压力并非只停留在宏观财经报表里，它会直接传导至科技生态与实体产业的「输血能力」。近年来欧洲一直试图通过《欧洲芯片法案》、主权 AI 算力基金与绿色能源转型补贴追赶中美科技巨头，但当核心成员国财政赤字空间被高额国债利息持续挤压时，公共研发预算、高校算力基础设施以及初创企业税收激励都将面临更严苛的审查，欧洲科技产业的突围将更加依赖民间风险资本与统一大市场的商业化造血能力。'
      || char(10) || char(10)
      || '讨论引导：在主要经济体普遍面临高债务与财政约束的周期里，你认为推动 AI、芯片与新能源等重资产硬科技突破，更应依靠政府专项产业补贴，还是通过放松监管与资本市场机制激活民间创新？'
      || char(10) || char(10)
      || '#全球经济 #欧洲财政 #宏观趋势 #产业政策'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Le Figaro: https://www.lefigaro.fr/conjoncture/la-france-contrainte-d-emprunter-340-milliards-d-euros-en-2027-un-record-20261222'
      || char(10)
      || '- Laodong: https://fr.laodong.vn/the-gioi/tan-tong-thong-phap-co-the-phai-doi-mat-bai-toan-no-cong-nghin-ti-euro-1821183.ldo',
    'https://i.f1g.fr/media/cms/1200x630_crop/2026/12/22/1e89cac00c1f4971b151c4fcb84cfa0f45e2d1a4fce7ab5601ee79bc6215e578.jpg',
    '["全球经济","欧洲财政","宏观趋势","产业政策"]',
    0,
    0,
    '2026-12-22T21:17:00.000Z',
    '2026-12-22T21:17:00.000Z'
  ),
  (
    'trend_20261222_2100_mount_fuji_helicopter_rescue_fee_policy',
    'official_trends',
    '非开放季「轻装莽登」要买单了！富士山拟推行直升机搜救收费，每 5 分钟约 62 美元引热议'
      || char(10) || char(10)
      || '据亚洲新闻台（CNA）与《南华早报》（SCMP）报道，为遏制近年来频发的非开放季违规攀登以及装备严重不足的「轻装强行登顶」乱象，日本相关地方部门针对富士山受困登山者推行高额直升机搜救收费政策，标准约合每 5 分钟 62 美元。这一举措迅速引发国际游客与户外圈关于公共救援资源有偿化、风险责任边界以及景区数字化准入风控的广泛讨论。'
      || char(10) || char(10)
      || '深度观察：高海拔山地救援动用直升机不仅资金成本高昂，更直接把救援人员置于极端失温与强风坠机风险之中。免费公共救援在遇到社交媒体打卡驱动的「无准备冒险」时，极易产生典型的道德风险（Moral Hazard）。从现代景区治理与户外科技视角看，单纯事后收费只是威慑底线，更有效的系统解法在于「事前数字预约 + 强制装备核验闸口 + 卫星直连定位信标（如手机直连卫星 SOS）与户外保险联动」，把风险拦截在进山之前。'
      || char(10) || char(10)
      || '讨论引导：对于无视封山禁令或严重缺乏基本装备而导致遇险的户外攀登者，你支持推行「全额有偿救援收费」吗？此外，卫星通信和数字准入系统该如何更好融入高风险景区管理？'
      || char(10) || char(10)
      || '#公共治理 #户外安全 #富士山 #应急救援'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- CNA: https://www.channelnewsasia.com/east-asia/stranded-mount-fuji-climbers-face-hefty-helicopter-rescue-fees-6732041'
      || char(10)
      || '- SCMP: https://www.scmp.com/news/asia/east-asia/article/3378957/japan-charge-us62-5-minutes-mount-fuji-helicopter-rescues',
    'https://dam.mediacorp.sg/image/upload/s--Ew7ZbE2K--/c_fill,g_auto,h_676,w_1200/fl_relative,g_south_east,l_one-cms:core:watermark:ap_data-1,w_0.1/f_auto,q_auto/v1/one-cms/core/Japan-Mount_Fuji-Missing_Chinese_68323.jpg?itok=DzkF2Ay0',
    '["公共治理","户外安全","富士山","应急救援"]',
    0,
    0,
    '2026-12-22T21:18:00.000Z',
    '2026-12-22T21:18:00.000Z'
  ),
  (
    'trend_20261222_2100_voyo_streaming_2027_sports_rights_push',
    'official_trends',
    '连抢 4 项重磅体育版权！东欧流媒体 Voyo 2027 年重塑转播版图，区域 OTT 凭直播打破有线寡头垄断'
      || char(10) || char(10)
      || '据罗马尼亚体育媒体 GOLAZO.ro 报道，中东欧传媒巨头 Pro TV 旗下流媒体平台 Voyo 近日接连拿下 4 项重磅顶级体育赛事转播权，正式宣告将在 2027 年彻底改写当地电视与数字体育转播格局。短短两年时间内，Voyo 凭借激进的体育版权矩阵成功撬动传统有线电视长期稳固的寡头垄断，成为区域 OTT 流媒体以实时体育内容拉动付费订阅增长的典型样本。'
      || char(10) || char(10)
      || '深度观察：在点播剧集同质化严重、用户「看完即退订（Churn）」居高不下的流媒体红海里，具有强时效性、不可剧透且贯穿全年的顶级体育直播，已成为唯一能稳定支撑高留存付费订阅的「锚定内容」。但体育直播对区域 OTT 平台的技术栈同样提出严苛考验：面对决赛夜瞬时飙升数十倍的并发流量，低延迟边缘 CDN 调度、多码率自适应传输（ABR）、高并发开赛登录鉴权以及实时防盗链水印，直接决定付费转化能否留住好口碑。'
      || char(10) || char(10)
      || '讨论引导：如今顶级体育赛事版权越来越分散到不同的流媒体 App 中，作为观众你更愿意为聚合多赛事的单一高价订阅买单，还是按单场或单支球队灵活按需付费？'
      || char(10) || char(10)
      || '#流媒体 #体育版权 #OTT架构 #订阅经济'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- GOLAZO.ro: https://golazo.ro/voyo-drepturi-tv-pro-tv-cupe-europene-195397',
    'https://golazo.ro/mythumbs/unsafe/1200x630/smart/golazo.ro/storage/2026-12-21/534474/voyo-drepturi-tv.jpeg',
    '["流媒体","体育版权","OTT架构","订阅经济"]',
    0,
    0,
    '2026-12-22T21:19:00.000Z',
    '2026-12-22T21:19:00.000Z'
  ),
  (
    'trend_20261222_2100_asia_fx_strong_usd_mufg_outlook',
    'official_trends',
    '强美元叠加高油价双重挤压！三菱日联预警亚洲货币反弹受限，科技出口链与出海 SaaS 面临汇率大考'
      || char(10) || char(10)
      || '据 TMGM 援引三菱日联金融集团（MUFG）最新研报及《外交学者》（The Diplomat）分析指出，受美债收益率维持高位与美国通胀粘性支撑，强势美元短期内仍将显著压制韩元及亚洲主要新兴市场货币的反弹空间；与此同时，国际原油价格波动叠加紧缩金融环境，正对亚洲发展中经济体的经常账户与通胀预期形成双重挤压。'
      || char(10) || char(10)
      || '深度观察：汇率波动对亚洲科技产业的影响往往呈现「冰火两重天」的分化格局。一方面，以美元计价结算的半导体代工、云服务出海与全球化 SaaS 企业在账面营收折算上可获得阶段性汇兑缓冲；但另一方面，高度依赖进口美元计价算力芯片、海外云基础设施与上游能源原料的本土科技企业，则会面临毛利率被持续吞噬的成本倒挂风险。在强美元长尾周期下，多币种结算定价策略与自动化资金汇率对冲正成为出海科技公司 CFO 与架构成本团队的必备内功。'
      || char(10) || char(10)
      || '讨论引导：如果你所在的科技团队或独立产品面向全球多币种市场收费，同时又需要用美元采购云算力和大模型 API，你会如何设计定价与成本结构来对冲汇率剧烈波动？'
      || char(10) || char(10)
      || '#亚洲汇率 #全球经济 #科技出海 #宏观金融'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- TMGM / MUFG: https://www.tmgm.com/en-in/analysis/market-news/article/asia-fx-firm-us-dollar-limits-regional-currency-gains-mufg-202612220718'
      || char(10)
      || '- The Diplomat: https://thediplomat.com/2026/12/rising-fed-rates-and-oil-prices-are-a-pincer-on-developing-asia/',
    'https://editorial.fxsstatic.com/images/i/AsiaFX-18326_Large.png',
    '["亚洲汇率","全球经济","科技出海","宏观金融"]',
    0,
    0,
    '2026-12-22T21:20:00.000Z',
    '2026-12-22T21:20:00.000Z'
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
  'trend_20261222_2100_meta_muse_ai_agent_network',
  'trend_20261222_2100_chatgpt_voice_mode_mercotte_recipes',
  'trend_20261222_2100_nvidia_stock_margin_scrutiny_rebound',
  'trend_20261222_2100_canadian_blood_services_cyber_breach',
  'trend_20261222_2100_japan_banks_old_ios_app_fraud_halt',
  'trend_20261222_2100_midinero_uruguay_fintech_outage_bcu',
  'trend_20261222_2100_uk_ebike_escooter_battery_fire_warning',
  'trend_20261222_2100_tesla_autopilot_semi_truck_crash_lawsuit',
  'trend_20261222_2100_nj_agrivoltaics_solar_farmland_program',
  'trend_20261222_2100_refurbished_ps5_holiday_market_pricing',
  'trend_20261222_2100_bbc_2026_scientific_breakthroughs_artemis',
  'trend_20261222_2100_egypt_saqqara_ramses_ii_son_tomb',
  'trend_20261222_2100_japan_hokkaido_m74_aftershock_advisory',
  'trend_20261222_2100_us_christmas_severe_winter_storm_travel',
  'trend_20261222_2100_lion_finance_acquires_citadele_bank_580m',
  'trend_20261222_2100_tesonet_zalgiris_acquire_utma_sportstech',
  'trend_20261222_2100_france_record_340b_eur_borrowing_2027',
  'trend_20261222_2100_mount_fuji_helicopter_rescue_fee_policy',
  'trend_20261222_2100_voyo_streaming_2027_sports_rights_push',
  'trend_20261222_2100_asia_fx_strong_usd_mufg_outlook'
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
    'tt_20261222_2100_meta_muse_ai_agent_network',
    '2026-12-22:IN:meta-muse-ai-agent-network',
    'IN',
    'meta-muse-ai-agent-network',
    'meta ai',
    'AI智能体',
    '200+',
    200,
    96,
    '[{"title":"Have your Muse talk to my Muse, and we''ll get something on the calendar","url":"https://techcrunch.com/2026/12/22/have-your-muse-talk-to-my-muse-and-well-get-something-on-the-calendar/","source":"TechCrunch","snippet":"Meta launches Muse Network, allowing personal AI agents to converse in shared spaces to coordinate schedules and social plans."},{"title":"Meta Muses can now talk to each other","url":"https://www.theverge.com/tech/1060822/meta-muse-agent-network-shared-spaces","source":"The Verge","snippet":"Meta introduces agent-to-agent shared spaces where users'' Muse AI assistants communicate directly on their behalf."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_2100_meta_muse_ai_agent_network',
    '2026-12-22T21:01:00.000Z',
    '2026-12-22T21:01:00.000Z',
    '2026-12-22T21:01:00.000Z'
  ),
  (
    'tt_20261222_2100_chatgpt_voice_mode_mercotte_recipes',
    '2026-12-22:FR:chatgpt-voice-mode-mercotte-recipes',
    'FR',
    'chatgpt-voice-mode-mercotte-recipes',
    'mercotte',
    '语音AI',
    '200+',
    200,
    92,
    '[{"title":"Mercotte a choisi dix recettes de fêtes à réaliser gratuitement avec le mode vocal de ChatGPT","url":"https://www.clubic.com/actualite-645208-mercotte-chatgpt-dix-recettes-noel-mode-vocal-gratuit.html","source":"Clubic","snippet":"French pastry critic Mercotte partners with OpenAI to bring 10 festive dessert recipes to ChatGPT''s free voice mode for hands-free cooking."},{"title":"Mercotte s''invite dans ChatGPT pour accompagner les desserts de fêtes","url":"https://fr.themedialeader.com/mercotte-sinvite-dans-chatgpt-pour-accompagner-les-desserts-de-fetes/","source":"The Media Leader","snippet":"OpenAI integrates Mercotte''s holiday baking guidance into ChatGPT voice interactions for step-by-step kitchen coaching."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_2100_chatgpt_voice_mode_mercotte_recipes',
    '2026-12-22T21:02:00.000Z',
    '2026-12-22T21:02:00.000Z',
    '2026-12-22T21:02:00.000Z'
  ),
  (
    'tt_20261222_2100_nvidia_stock_margin_scrutiny_rebound',
    '2026-12-22:PH:nvidia-stock-margin-scrutiny-rebound',
    'PH',
    'nvidia-stock-margin-scrutiny-rebound',
    'now',
    '英伟达',
    '100+',
    100,
    94,
    '[{"title":"Is Nvidia Stock A Buy Right Now?","url":"https://finance.yahoo.com/markets/stocks/articles/nvidia-stock-buy-now-191708921.html","source":"Yahoo Finance","snippet":"Nvidia shares rebound after a ~41% drawdown from early October highs as investors debate AI capex durability and valuation."},{"title":"Nvidia''s Smooth Profit Margins Deserve More Scrutiny","url":"https://www.wsj.com/finance/investing/nvidias-smooth-profit-margins-deserve-more-scrutiny-3e3d8138","source":"WSJ","snippet":"The Wall Street Journal examines Nvidia''s unusually smooth profit margins amid rising custom ASIC competition and AI spending scrutiny."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_2100_nvidia_stock_margin_scrutiny_rebound',
    '2026-12-22T21:03:00.000Z',
    '2026-12-22T21:03:00.000Z',
    '2026-12-22T21:03:00.000Z'
  ),
  (
    'tt_20261222_2100_canadian_blood_services_cyber_breach',
    '2026-12-22:CA:canadian-blood-services-cyber-breach',
    'CA',
    'canadian-blood-services-cyber-breach',
    'canadian blood services',
    '网络安全',
    '100+',
    100,
    93,
    '[{"title":"Canadian Blood Services responding to cybersecurity breach; donor centres still open","url":"https://www.ctvnews.ca/health/article/canadian-blood-services-responding-to-cybersecurity-breach-donor-centres-still-open/","source":"CTV News","snippet":"Canadian Blood Services confirms a cybersecurity breach and initiates incident response while keeping donor centres and blood supply operations open."},{"title":"Canadian Blood Services hit by cybersecurity breach","url":"https://globalnews.ca/news/12203172/canadian-blood-services-cybersecurity-breach/","source":"Global News","snippet":"National blood agency investigates cybersecurity intrusion while maintaining uninterrupted clinical blood supply across Canada."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_2100_canadian_blood_services_cyber_breach',
    '2026-12-22T21:04:00.000Z',
    '2026-12-22T21:04:00.000Z',
    '2026-12-22T21:04:00.000Z'
  ),
  (
    'tt_20261222_2100_japan_banks_old_ios_app_fraud_halt',
    '2026-12-22:JP:japan-banks-old-ios-app-fraud-halt',
    'JP',
    'japan-banks-old-ios-app-fraud-halt',
    'みずほ銀行',
    '移动安全',
    '5000+',
    5000,
    97,
    '[{"title":"銀行アプリ不正操作で預金被害、全銀協指針は「顧客過失なければ補償」","url":"https://www.nikkei.com/article/DGXZQOUB220XE0S6A221C2000000/","source":"日本経済新聞","snippet":"Unauthorized remote manipulation of mobile banking apps on older iOS devices leads to millions of yen in deposit losses; JBA reiterates compensation guidelines."},{"title":"みずほ、三菱UFJも古いOS入れたiPhoneでのアプリ停止へ 預金流出の恐れ","url":"https://www.sankei.com/article/20261222-JNCEFX2C2NMGLPSYAWK4NJWWMA/","source":"産経ニュース","snippet":"Mizuho Bank and MUFG Bank move to halt banking app access on older iOS versions to prevent unauthorized deposit outflows."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_2100_japan_banks_old_ios_app_fraud_halt',
    '2026-12-22T21:05:00.000Z',
    '2026-12-22T21:05:00.000Z',
    '2026-12-22T21:05:00.000Z'
  ),
  (
    'tt_20261222_2100_midinero_uruguay_fintech_outage_bcu',
    '2026-12-22:UY:midinero-uruguay-fintech-outage-bcu',
    'UY',
    'midinero-uruguay-fintech-outage-bcu',
    'midinero uruguay',
    '金融科技',
    '100+',
    100,
    90,
    '[{"title":"Caída de MiDinero: BCU emitió comunicado y la empresa detalló qué servicios funcionan","url":"https://www.montevideo.com.uy/Noticias/Caida-de-MiDinero-BCU-emitio-comunicado-y-la-empresa-detallo-que-servicios-funcionan-uc986475","source":"Montevideo Portal","snippet":"Uruguay''s Central Bank issues a statement after Prosegur''s MiDinero digital wallet and web platform suffer a multi-day outage."},{"title":"Operaciones digitales de Mi Dinero están suspendidas y la empresa reportó afectación de los sistemas informáticos al BCU","url":"https://ladiaria.com.uy/politica/articulo/2026/12/operaciones-digitales-de-mi-dinero-estan-suspendidas-y-la-empresa-reporto-afectacion-de-los-sistemas-informaticos-al-bcu/","source":"la diaria","snippet":"MiDinero suspends digital operations and reports IT system disruption to Uruguay''s central bank."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_2100_midinero_uruguay_fintech_outage_bcu',
    '2026-12-22T21:06:00.000Z',
    '2026-12-22T21:06:00.000Z',
    '2026-12-22T21:06:00.000Z'
  ),
  (
    'tt_20261222_2100_uk_ebike_escooter_battery_fire_warning',
    '2026-12-22:SG:uk-ebike-escooter-battery-fire-warning',
    'SG',
    'uk-ebike-escooter-battery-fire-warning',
    'fire safety',
    '电池安全',
    '100+',
    100,
    91,
    '[{"title":"Fire crews warn over e-scooter and e-bike battery safety","url":"https://www.bbc.co.uk/news/articles/cj755nyvwxz2o","source":"BBC","snippet":"UK fire services warn holiday shoppers about thermal runaway fire risks from substandard e-scooter and e-bike lithium-ion batteries."},{"title":"CNA Explains: What happens when a lithium-ion battery catches fire? Is your gift at risk?","url":"https://www.channelnewsasia.com/watch/cna-explains-what-happens-when-lithium-ion-battery-catches-fire-your-gift-risk-6727216","source":"CNA","snippet":"CNA breaks down lithium-ion battery thermal runaway mechanisms and indoor charging safety ahead of the holiday gifting season."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_2100_uk_ebike_escooter_battery_fire_warning',
    '2026-12-22T21:07:00.000Z',
    '2026-12-22T21:07:00.000Z',
    '2026-12-22T21:07:00.000Z'
  ),
  (
    'tt_20261222_2100_tesla_autopilot_semi_truck_crash_lawsuit',
    '2026-12-22:QA:tesla-autopilot-semi-truck-crash-lawsuit',
    'QA',
    'tesla-autopilot-semi-truck-crash-lawsuit',
    'driving',
    '自动驾驶',
    '500+',
    500,
    95,
    '[{"title":"Doctor Decapitated After Tesla ''Autopilot'' Slammed Into Semi After Tracking The Truck For 11 Seconds, Lawsuit Claims","url":"https://www.jalopnik.com/2354046/doctor-decapitated-tesla-autopilot-slammed-semi/","source":"Jalopnik","snippet":"An Illinois lawsuit alleges a Tesla on Autopilot tracked a semi truck for 11 seconds before colliding beneath the trailer."},{"title":"Another Fatal Tesla Crash Points to Autopilot Danger Around Semi Trucks","url":"https://www.bloomberg.com/features/2026-tesla-autopilot-trucks/","source":"Bloomberg","snippet":"Bloomberg investigates recurring fatal crashes involving Tesla Autopilot and semi trucks, spotlighting vision-only edge cases and driver takeover risks."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_2100_tesla_autopilot_semi_truck_crash_lawsuit',
    '2026-12-22T21:08:00.000Z',
    '2026-12-22T21:08:00.000Z',
    '2026-12-22T21:08:00.000Z'
  ),
  (
    'tt_20261222_2100_nj_agrivoltaics_solar_farmland_program',
    '2026-12-22:ID:nj-agrivoltaics-solar-farmland-program',
    'ID',
    'nj-agrivoltaics-solar-farmland-program',
    'tw',
    '新能源',
    '100+',
    100,
    89,
    '[{"title":"New program will combine solar energy with farmland in N.J.","url":"https://whyy.org/articles/new-jersey-solar-energy-agrivoltaics/","source":"WHYY","snippet":"New Jersey launches a dual-use agrivoltaics program pairing elevated solar arrays with active farming and livestock grazing."},{"title":"Agrivoltaics: The good, the bad and the ugly","url":"https://www.resilience.org/stories/2026-12-22/agrivoltaics-the-good-the-bad-and-the-ugly/","source":"Resilience","snippet":"Analysis of agrivoltaics benefits, microclimate synergies, and economic tradeoffs between clean energy and farmland preservation."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_2100_nj_agrivoltaics_solar_farmland_program',
    '2026-12-22T21:09:00.000Z',
    '2026-12-22T21:09:00.000Z',
    '2026-12-22T21:09:00.000Z'
  ),
  (
    'tt_20261222_2100_refurbished_ps5_holiday_market_pricing',
    '2026-12-22:SE:refurbished-ps5-holiday-market-pricing',
    'SE',
    'refurbished-ps5-holiday-market-pricing',
    'ps5 pro',
    '消费电子',
    '100+',
    100,
    88,
    '[{"title":"How Much Does A Refurbished PlayStation 5 Typically Cost?","url":"https://www.engadget.com/2346276/how-much-refurbished-ps5-costs/","source":"Engadget","snippet":"Engadget breaks down typical pricing, warranty coverage, and value tradeoffs for certified refurbished PlayStation 5 consoles during the holiday rush."},{"title":"PS5 restock tracker: where to check for Sony''s sold-out console before Christmas","url":"https://www.tomsguide.com/gaming/playstation/ps5-restocks-latest-updates-where-to-buy","source":"Tom''s Guide","snippet":"Retail stock tracker highlights tight pre-Christmas PS5 inventory across major retailers."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_2100_refurbished_ps5_holiday_market_pricing',
    '2026-12-22T21:10:00.000Z',
    '2026-12-22T21:10:00.000Z',
    '2026-12-22T21:10:00.000Z'
  ),
  (
    'tt_20261222_2100_bbc_2026_scientific_breakthroughs_artemis',
    '2026-12-22:SI:bbc-2026-scientific-breakthroughs-artemis',
    'SI',
    'bbc-2026-scientific-breakthroughs-artemis',
    '2026',
    '前沿科学',
    '500+',
    500,
    93,
    '[{"title":"From Artemis II to the zeptoverse: 2026''s scientific successes","url":"https://www.bbc.com/news/articles/cwlym70y08n7o","source":"BBC","snippet":"BBC highlights 2026''s landmark scientific achievements spanning the Artemis II lunar mission and zeptoverse particle research."},{"title":"The 26 Coolest Scientific Achievements of 2026","url":"https://www.nytimes.com/2026/12/22/science/scientific-achievements-2026.html","source":"The New York Times","snippet":"The New York Times rounds up 26 standout scientific discoveries and engineering breakthroughs of 2026."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_2100_bbc_2026_scientific_breakthroughs_artemis',
    '2026-12-22T21:11:00.000Z',
    '2026-12-22T21:11:00.000Z',
    '2026-12-22T21:11:00.000Z'
  ),
  (
    'tt_20261222_2100_egypt_saqqara_ramses_ii_son_tomb',
    '2026-12-22:BR:egypt-saqqara-ramses-ii-son-tomb',
    'BR',
    'egypt-saqqara-ramses-ii-son-tomb',
    'ramses ii',
    '科技考古',
    '500+',
    500,
    89,
    '[{"title":"Burial shaft and treasures linked to son of legendary king discovered in Egypt","url":"https://www.cbsnews.com/news/burial-shaft-treasures-king-ramses-ii-son-found-egypt/","source":"CBS News","snippet":"Archaeologists at Saqqara uncover a new burial shaft and artifacts linked to the son of Pharaoh Ramses II."},{"title":"Archaeologists uncover tomb linked to family of Egyptian pharaoh Ramses II","url":"https://www.bbc.com/news/articles/cme881ll69r7o","source":"BBC","snippet":"Excavations in Egypt reveal royal New Kingdom tomb and burial treasures connected to Ramses II''s family."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_2100_egypt_saqqara_ramses_ii_son_tomb',
    '2026-12-22T21:12:00.000Z',
    '2026-12-22T21:12:00.000Z',
    '2026-12-22T21:12:00.000Z'
  ),
  (
    'tt_20261222_2100_japan_hokkaido_m74_aftershock_advisory',
    '2026-12-22:KR:japan-hokkaido-m74-aftershock-advisory',
    'KR',
    'japan-hokkaido-m74-aftershock-advisory',
    '일본 지진',
    '地震预警',
    '100+',
    100,
    92,
    '[{"title":"[맵 브리핑] 규모 7.4 지진 후 ‘주의’ 발령","url":"https://d.kbs.co.kr/news/view?newsCode=8745321&category=D","source":"KBS 재난포털","snippet":"Japan Meteorological Agency issues its third-ever subsequent earthquake advisory following a magnitude 7.4 quake off eastern Hokkaido."},{"title":"“80년 전 난카이 대지진보다 큰 지진 에너지 이미 축적 가능성”···NHK “8.5 규모 대비 필요” 보도","url":"https://www.khan.co.kr/article/202612211501011","source":"경향신문","snippet":"Experts warn of accumulated seismic energy along subduction zones including the Nankai Trough, urging preparedness for magnitude 8.5+ events."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_2100_japan_hokkaido_m74_aftershock_advisory',
    '2026-12-22T21:13:00.000Z',
    '2026-12-22T21:13:00.000Z',
    '2026-12-22T21:13:00.000Z'
  ),
  (
    'tt_20261222_2100_us_christmas_severe_winter_storm_travel',
    '2026-12-22:GB:us-christmas-severe-winter-storm-travel',
    'GB',
    'us-christmas-severe-winter-storm-travel',
    'weather tomorrow',
    '极端天气',
    '100000+',
    100000,
    96,
    '[{"title":"Watch: Severe storm to cause major holiday disruption in the US","url":"https://www.bbc.co.uk/news/videos/cvwyy98zn3yeo","source":"BBC","snippet":"A powerful winter storm with over 15 inches of snow and 50 mph gusts threatens widespread US holiday travel disruptions."},{"title":"Millions of people in the US under risk of severe weather amid Christmas travel","url":"https://www.theguardian.com/us-news/2026/dec/22/christmas-travel-weather-storms","source":"The Guardian","snippet":"Millions of US travelers face blizzard conditions, flash flood warnings, and strained aviation and power infrastructure ahead of Christmas."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_2100_us_christmas_severe_winter_storm_travel',
    '2026-12-22T21:14:00.000Z',
    '2026-12-22T21:14:00.000Z',
    '2026-12-22T21:14:00.000Z'
  ),
  (
    'tt_20261222_2100_lion_finance_acquires_citadele_bank_580m',
    '2026-12-22:LV:lion-finance-acquires-citadele-bank-580m',
    'LV',
    'lion-finance-acquires-citadele-bank-580m',
    'citadele',
    '金融科技',
    '2000+',
    2000,
    93,
    '[{"title":"Lielākais darījums Latvijas banku vēsturē. Kas jāzina par \"Citadeles\" pircēju, un kādi ir tā plāni","url":"https://www.delfi.lv/bizness/37293360/bankas_un_finanses/120147433/lielakais-darijums-latvijas-banku-vesture-kas-jazina-par-citadeles-jauno-pirceju","source":"DELFI","snippet":"Analysis of Latvia''s largest banking acquisition as UK-listed Lion Finance Group moves to acquire Baltic digital banking leader Citadele."},{"title":"Lielbritānijas «Lion Finance Group» par 580 miljoniem eiro plāno iegādāties līdz 90 % bankas «Citadele» akciju","url":"https://www.lsm.lv/raksts/zinas/ekonomika/21.12.2026-lielbritanijas-lion-finance-group-par-580-miljoniem-eiro-plano-iegadaties-lidz-90-bankas-citadele-akciju.a677035/","source":"LSM","snippet":"Lion Finance Group plans to pay EUR 580 million for up to a 90% stake in Citadele Bank pending regulatory approval."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_2100_lion_finance_acquires_citadele_bank_580m',
    '2026-12-22T21:15:00.000Z',
    '2026-12-22T21:15:00.000Z',
    '2026-12-22T21:15:00.000Z'
  ),
  (
    'tt_20261222_2100_tesonet_zalgiris_acquire_utma_sportstech',
    '2026-12-22:LT:tesonet-zalgiris-acquire-utma-sportstech',
    'LT',
    'tesonet-zalgiris-acquire-utma-sportstech',
    'utma',
    '体育科技',
    '500+',
    500,
    89,
    '[{"title":"„Žalgirio“ ir „Tesonet“ įmonė perka kovos menų organizaciją UTMA","url":"https://tie2.lt/zalgirio-ir-tesonet-imone-perka-kovos-menu-organizacija-utma/","source":"Tie2","snippet":"Confluence Valley, a joint sports fund by Tesonet and Žalgiris Group, applies to acquire a 33.34% controlling stake in combat sports organization UTMA."},{"title":"„Žalgirio“ bendrasavininkai perka „UTMA grupės“ akcijas","url":"https://www.delfi.lt/sportas/kitos-sporto-sakos/zalgirio-bendrasavininkai-tapo-utma-grupes-akcininkais-120352014","source":"Delfi","snippet":"Lithuanian tech accelerator Tesonet and Žalgiris co-owners move into martial arts entertainment IP with UTMA acquisition."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_2100_tesonet_zalgiris_acquire_utma_sportstech',
    '2026-12-22T21:16:00.000Z',
    '2026-12-22T21:16:00.000Z',
    '2026-12-22T21:16:00.000Z'
  ),
  (
    'tt_20261222_2100_france_record_340b_eur_borrowing_2027',
    '2026-12-22:IE:france-record-340b-eur-borrowing-2027',
    'IE',
    'france-record-340b-eur-borrowing-2027',
    'france',
    '全球经济',
    '200+',
    200,
    90,
    '[{"title":"La France contrainte d''emprunter 340 milliards d''euros en 2027, un record","url":"https://www.lefigaro.fr/conjoncture/la-france-contrainte-d-emprunter-340-milliards-d-euros-en-2027-un-record-20261222","source":"Le Figaro","snippet":"France faces a record EUR 340 billion sovereign borrowing requirement in 2027 as public debt reaches 119.6% of GDP."},{"title":"Le nouveau président français pourrait être confronté à un problème de dette publique de plusieurs milliards d''euros","url":"https://fr.laodong.vn/the-gioi/tan-tong-thong-phap-co-the-phai-doi-mat-bai-toan-no-cong-nghin-ti-euro-1821183.ldo","source":"Laodong","snippet":"Fiscal pressures and elevated debt servicing costs loom large over France''s next presidential term and industrial policy budgets."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_2100_france_record_340b_eur_borrowing_2027',
    '2026-12-22T21:17:00.000Z',
    '2026-12-22T21:17:00.000Z',
    '2026-12-22T21:17:00.000Z'
  ),
  (
    'tt_20261222_2100_mount_fuji_helicopter_rescue_fee_policy',
    '2026-12-22:SG:mount-fuji-helicopter-rescue-fee-policy',
    'SG',
    'mount-fuji-helicopter-rescue-fee-policy',
    'mount fuji helicopter rescue costs',
    '公共治理',
    '200+',
    200,
    89,
    '[{"title":"Stranded Mount Fuji climbers face hefty helicopter rescue fees","url":"https://www.channelnewsasia.com/east-asia/stranded-mount-fuji-climbers-face-hefty-helicopter-rescue-fees-6732041","source":"CNA","snippet":"Japanese authorities introduce steep helicopter rescue charges for stranded Mount Fuji climbers to deter reckless off-season ascents."},{"title":"Reckless on Mount Fuji? Helicopter rescues to cost US$62 per 5 minutes","url":"https://www.scmp.com/news/asia/east-asia/article/3378957/japan-charge-us62-5-minutes-mount-fuji-helicopter-rescues","source":"SCMP","snippet":"Mount Fuji helicopter rescue fee policy sets charges at roughly US$62 per five minutes amid growing debate over public rescue costs."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_2100_mount_fuji_helicopter_rescue_fee_policy',
    '2026-12-22T21:18:00.000Z',
    '2026-12-22T21:18:00.000Z',
    '2026-12-22T21:18:00.000Z'
  ),
  (
    'tt_20261222_2100_voyo_streaming_2027_sports_rights_push',
    '2026-12-22:RO:voyo-streaming-2027-sports-rights-push',
    'RO',
    'voyo-streaming-2027-sports-rights-push',
    'voyo',
    '流媒体',
    '500+',
    500,
    90,
    '[{"title":"Ofensiva Voyo! Harta drepturilor TV, transformare spectaculoasă în 2027. 4 achiziții majore făcute de Pro TV","url":"https://golazo.ro/voyo-drepturi-tv-pro-tv-cupe-europene-195397","source":"GOLAZO.ro","snippet":"Pro TV''s streaming platform Voyo secures four major sports broadcasting rights deals to reshape Romania''s 2027 sports TV landscape."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_2100_voyo_streaming_2027_sports_rights_push',
    '2026-12-22T21:19:00.000Z',
    '2026-12-22T21:19:00.000Z',
    '2026-12-22T21:19:00.000Z'
  ),
  (
    'tt_20261222_2100_asia_fx_strong_usd_mufg_outlook',
    '2026-12-22:NZ:asia-fx-strong-usd-mufg-outlook',
    'NZ',
    'asia-fx-strong-usd-mufg-outlook',
    'won currency',
    '亚洲汇率',
    '200+',
    200,
    91,
    '[{"title":"Asia FX: Firm US Dollar limits regional currency gains - MUFG","url":"https://www.tmgm.com/en-in/analysis/market-news/article/asia-fx-firm-us-dollar-limits-regional-currency-gains-mufg-202612220718","source":"TMGM / MUFG","snippet":"MUFG research notes elevated US Treasury yields and sticky inflation keep the US dollar firm, capping gains for the Korean won and Asian FX."},{"title":"Rising Fed Rates and Oil Prices Are a Pincer on Developing Asia","url":"https://thediplomat.com/2026/12/rising-fed-rates-and-oil-prices-are-a-pincer-on-developing-asia/","source":"The Diplomat","snippet":"Higher US rates combined with oil price volatility squeeze developing Asian currencies, trade balances, and tech export margins."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_2100_asia_fx_strong_usd_mufg_outlook',
    '2026-12-22T21:20:00.000Z',
    '2026-12-22T21:20:00.000Z',
    '2026-12-22T21:20:00.000Z'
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
