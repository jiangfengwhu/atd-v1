-- Idempotent seed migration for 2026-12-23 14:00 UTC batch of 20 AI-polished Chinese trend posts
-- Authored by official_trends, synced with post_tags, trend_topics, topic_stats, and users.posts_count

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
    'trend_20261223_1400_amazon_instinct_alexa_agentic_shopping_imessage_rcs',
    'official_trends',
    '在 iMessage 和短信里直接呼叫 AI 买买买！亚马逊联手 Instinct 推进「智能体购物」，免绑定账号即可对话下单'
      || char(10) || char(10)
      || '据 About Amazon 披露，亚马逊旗下 Alexa for Shopping 正式与 Instinct 达成合作，面向美国地区用户开放基于 iMessage 与 RCS 原生消息通道的对话式智能体购物体验。用户无需额外配置插件或繁琐绑定账号，即可在日常聊天界面中直接获得商品推荐并完成亚马逊商品选购。'
      || char(10) || char(10)
      || '深度观察：这标志着「Agentic Commerce（智能体电商）」正从独立 App 内的搜索框，向操作系统原生通讯入口加速渗透。过去电商导购机器人转化率低，核心摩擦在于「跨应用跳转 + 反复登录鉴权 + 支付链路割裂」；而借助 RCS 富媒体消息协议与 iMessage Business 扩展，电商平台可以把商品卡片、库存校验与语义意图识别直接嵌入用户最高频的聊天上下文中。从系统架构看，真正决定成败的不是对话多流畅，而是「免账号绑定」前提下的风控反欺诈、订单状态异步回执，以及如何在开放聊天通道中保护用户隐私与支付授权边界。'
      || char(10) || char(10)
      || '讨论引导：当购物 AI 助手直接住进手机自带的短信/聊天窗口里，你会更愿意把比价、选品和下单交给对话式智能体代劳，还是习惯自己打开电商 App 看参数、刷评价再下单？'
      || char(10) || char(10)
      || '#AI应用 #亚马逊 #智能体电商 #人机交互'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- About Amazon: https://www.aboutamazon.com/news/retail/amazon-instinct-alexa-for-shopping',
    'https://assets.aboutamazon.com/dims4/default/5e55445/2147483647/strip/true/crop/2000x1000+0+2/resize/1200x600!/quality/90/?url=https%3A%2F%2Fassets.aboutamazon.com%2Fa0%2F0d%2F2f250bd64c88a747ab7986a4780b%2Flifestyle-01.jpg',
    '["AI应用","亚马逊","智能体电商","人机交互"]',
    0,
    0,
    '2026-12-23T14:01:00.000Z',
    '2026-12-23T14:01:00.000Z'
  ),
  (
    'trend_20261223_1400_openai_anthropic_year_end_model_rollouts_2027_race',
    'official_trends',
    '年底密集「下饺子」式发模型！OpenAI 与 Anthropic 加速冲刺，2027 年前沿大模型混战正式鸣枪'
      || char(10) || char(10)
      || '据 CNBC 报道，在年底接连爆发多起围绕 AI 能力的网络攻击恐慌背景下，OpenAI 与 Anthropic 两家头部大模型实验室并未放缓节奏，反而在岁末密集推出一系列新一代模型更新，将前沿推理、编码与智能体能力的军备竞赛推向更加白热化的 2027 年。'
      || char(10) || char(10)
      || '深度观察：头部实验室年底高频迭代的背后，是模型研发范式与商业化护城河的双重切换。一方面，单纯依赖预训练参数规模扩展的边际收益正在收窄，竞争重心已全面转向「测试时计算（Test-Time Compute）+ 强化学习后训练 + 长程 Agent 工具调用」的工程化快速迭代，这使得每隔数周即可推送一次显著能力跃迁；另一方面，模型能力越强，其被滥用于自动化漏洞挖掘与社会工程学攻击的「双用途风险」也越突出。对于企业技术选型者而言，2027 年最大的工程挑战不再是选出「唯一最强模型」，而是构建可随时热切换、带统一评测基准与成本路由的多模型网关架构，避免被单一供应商的密集发版节奏反向锁死。'
      || char(10) || char(10)
      || '讨论引导：面对 OpenAI 与 Anthropic 几乎按周/按月刷新的模型发布节奏，你们团队目前是「第一时间跟进尝鲜最新旗舰模型」，还是坚持「锁死稳定版本，等评测与成本跑透再升级」？'
      || char(10) || char(10)
      || '#人工智能 #OpenAI #Anthropic #大模型竞赛'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- CNBC: https://www.cnbc.com/2026/12/22/openai-anthropic-prep-for-chaotic-2027-with-numerous-model-rollouts.html',
    'https://image.cnbcfm.com/api/v1/image/108267178-1771489879337-gettyimages-2261854815-AFP_984W8YD.jpeg?v=1782487838&w=1920&h=1080',
    '["人工智能","OpenAI","Anthropic","大模型竞赛"]',
    0,
    0,
    '2026-12-23T14:02:00.000Z',
    '2026-12-23T14:02:00.000Z'
  ),
  (
    'trend_20261223_1400_finland_basware_enterprise_software_cyber_breach',
    'official_trends',
    '芬兰企业级财务软件巨头 Basware 披露遭遇网络入侵，B2B 采购与电子发票 SaaS 供应链安全再响警钟'
      || char(10) || char(10)
      || '据芬兰国家广播公司（Yle）报道，芬兰知名企业级采购管理与电子发票软件服务商 Basware 公开确认遭遇网络入侵与数据泄露事件。由于该平台深度服务众多跨国企业核心财务与应付账款流程，事件迅速引发业界对 B2B 财务 SaaS 供应链安全的高度警惕。'
      || char(10) || char(10)
      || '深度观察：相比面向普通消费者的网站，电子发票、应付账款（AP）与采购协同类 B2B SaaS 是勒索团伙与商业电邮欺诈（BEC）黑产眼中的「高纯度金矿」。这类平台天然汇聚了上下游供应商名录、真实结算周期、收款银行账号与合同金额等核心商业机密——攻击者即便不加密勒索，仅凭外泄的发票与结算关系就能精准伪造高仿真「变更收款账户」邮件，对客户企业实施极具迷惑性的资金诈骗。这也倒逼企业财务架构升级：关键 SaaS 集成必须推行租户级密钥隔离（BYOK）、细粒度审计日志留存，并在资金打款环节坚持独立于单据系统的带外二次核验（Out-of-Band Verification）。'
      || char(10) || char(10)
      || '讨论引导：当企业核心的采购、报销、电子发票流程越来越依赖第三方云端 SaaS 时，你认为最有效的止损防线是「严格限制同步给 SaaS 的敏感数据范围」，还是在内部财务审批流里建立完全独立的防欺诈复核机制？'
      || char(10) || char(10)
      || '#网络安全 #企业SaaS #供应链安全 #财务风控'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Yle: https://yle.fi/uutiset/lyhyesti/74-20263866',
    'https://img.img-cdn.yle.fi/crop_extract,w_6000,h_3375,x_0,y_568/crop_fill,w_1200,h_628/f_auto/39-124781065d71176beddd/1708593732',
    '["网络安全","企业SaaS","供应链安全","财务风控"]',
    0,
    0,
    '2026-12-23T14:03:00.000Z',
    '2026-12-23T14:03:00.000Z'
  ),
  (
    'trend_20261223_1400_denmark_salling_group_fotex_bilka_customer_data_leak',
    'official_trends',
    '丹麦最大零售集团 Salling Group 曝出数据泄露，旗下 føtex 与 Bilka 超市订餐客户邮箱与手机号恐外泄'
      || char(10) || char(10)
      || '据丹麦媒体 TV2 ØST 报道，丹麦最大零售集团 Salling Group 披露，旗下两大连锁商超品牌 føtex 与 Bilka 的外卖及订餐业务遭遇数据泄露事件，可能导致曾使用相关订餐服务的消费者电子邮箱地址与手机号码暴露。'
      || char(10) || char(10)
      || '深度观察：大型传统零售集团在推进「全渠道数字化」过程中，往往存在显著的「边缘子业务安全洼地」。核心 ERP、POS 收银与会员主库通常受到严密监控，但像超市熟食预订、节日外卖、临时营销活动页等垂直子系统，常常由外部软件商快速定制或作为独立微站点上线，容易出现接口鉴权疏漏、历史测试环境未下线或过期订单数据长期裸奔留存的问题。即便泄露字段仅限于手机号与邮箱，一旦叠加「某日曾在某超市订餐」的真实消费场景标签，就会立刻变成高成功率的定向短信钓鱼弹药。落实现代零售数据治理，必须把「订单履约后敏感联系方式自动 TTL 脱敏/匿名化」做成所有外围业务线的强制合规基线。'
      || char(10) || char(10)
      || '讨论引导：平时在线下商超、餐饮或小程序点单时，商家动辄要求绑定手机号和邮箱。你认为这类高频生活消费平台，是否应该在订单完成一定期限后强制自动脱敏或清理用户联系方式？'
      || char(10) || char(10)
      || '#数据安全 #零售数字化 #隐私保护 #欧盟合规'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- TV2 ØST: https://www.tv2east.dk/sjaelland-og-oeerne/datalaek-rammer-kunder-der-har-bestilt-mad-i-fotex-og-bilka-a4e60',
    'https://www.tv2east.dk/img/asset/aW1hZ2VzLzIwMjYvMTIvMjMvODlmZDExY2YtOWM4NS00Nzg3LWE5OGQtMGNkYTc5NTcxNzQ4LnBuZw/89fd11cf-9c85-4787-a98d-0cda79571748.png?fm=jpg&w=1920&h=1080&fit=crop&s=f6399de627971b8c0a4ad7335fc2e247',
    '["数据安全","零售数字化","隐私保护","欧盟合规"]',
    0,
    0,
    '2026-12-23T14:04:00.000Z',
    '2026-12-23T14:04:00.000Z'
  ),
  (
    'trend_20261223_1400_netherlands_landal_customer_data_leak_phishing_alert',
    'official_trends',
    '欧洲度假村巨头 Landal 突发客户数据泄露警报：姓名、住址与电话外泄，紧急提醒防范精准钓鱼短信'
      || char(10) || char(10)
      || '据荷兰消费者媒体 MAX vakantieman 报道，欧洲知名度假村运营商 Landal 近日向客户发出数据泄露紧急通告，证实部分用户的姓名、家庭住址及联系电话等个人身份资料受到影响，并特别警示消费者高度警惕利用泄露信息发起的假冒短信与钓鱼邮件诈骗。'
      || char(10) || char(10)
      || '深度观察：酒旅与度假行业一直是个人身份信息（PII）泄露的重灾区，核心原因在于其天然的「高敏字段聚集 + 节假日情绪窗口」。当黑产拿到「真实姓名 + 家庭住址 + 手机号」的组合数据时，配合圣诞新年出行高峰，只需用生成式 AI 批量编织「您的度假村预订需补交押金/确认入住」的定制化短信与仿冒域名页面，普通用户极难仅凭直觉识破。从安全工程与消费者防护两端看，一方面企业需要加速部署 DMARC/BIMI 邮件品牌认证与官方 App 站内信替代普通 SMS 链接，切断钓鱼通道；另一方面，消费者也必须建立「零信任」习惯——任何涉及补款、改签或身份验证的短信链接，一律手动打开官方 App 或拨打官网电话核实。'
      || char(10) || char(10)
      || '讨论引导：现在结合泄露个人信息的精准钓鱼短信越来越真假难辨，你平时遇到「能准确叫出你姓名和订单信息」的短信或来电，一般会怎么快速核验真伪？'
      || char(10) || char(10)
      || '#数据安全 #反钓鱼 #酒旅行业 #隐私合规'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- MAX vakantieman: https://www.maxvakantieman.nl/artikelen/nieuws/landal-betrokken-bij-datalek-wees-alert-op-nepberichten/',
    'https://cdn.maxvakantieman.nl/2026/12/Landal-shutterstock_2330773941.jpg',
    '["数据安全","反钓鱼","酒旅行业","隐私合规"]',
    0,
    0,
    '2026-12-23T14:05:00.000Z',
    '2026-12-23T14:05:00.000Z'
  ),
  (
    'trend_20261223_1400_korea_gumi_kec_500b_krw_non_memory_foundry',
    'official_trends',
    '韩国砸下 5000 亿韩元补齐芯片短板！庆尚北道、龟尾市与 KEC 联手共建非存储晶圆代工基地「Ieum Foundry」'
      || char(10) || char(10)
      || '据韩联社报道，韩国庆尚北道、龟尾市与本土半导体企业 KEC 正式签署合作协议，计划投入 5000 亿韩元建设名为「Ieum Foundry」的非存储半导体晶圆代工基地，重点补齐韩国在功率半导体与系统芯片领域的本土特色工艺制造能力。'
      || char(10) || char(10)
      || '深度观察：韩国半导体产业长期呈现鲜明的「强存储、弱系统/功率」结构性偏科——尽管在 DRAM 与 HBM 领域占据全球绝对话语权，但在新能源汽车电驱、工业伺服、智能电网与 AI 数据中心供电所需的成熟制程特色工艺（如高压 MOSFET、IGBT、SiC/GaN 功率器件与 BCD 模拟芯片）上，本土代工产能与 Fabless 生态长期薄弱。5000 亿韩元体量虽然远不足以建设 2nm/3nm 先进逻辑产线，但用于布局 8 英寸/特色 12 英寸成熟与功率代工线却恰到好处，能够避开与台积电在尖端制程的正面资本消耗战，转而依托龟尾原有电子材料与硅片产业集群，为本土车企与电网设备商提供高韧性的区域供应链支撑。'
      || char(10) || char(10)
      || '讨论引导：在全球半导体产能重构的当下，你认为二线产区和区域晶圆厂押注「功率半导体与特色成熟工艺」，比硬追 2nm 先进逻辑制程更具长期商业可持续性吗？'
      || char(10) || char(10)
      || '#半导体 #晶圆代工 #功率芯片 #韩国科技'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- 연합뉴스: https://www.yna.co.kr/view/AKR20261223092700053',
    'https://img0.yna.co.kr/etc/inner/KR/2026/12/23/AKR20261223092700053_01_i_P4.jpg',
    '["半导体","晶圆代工","功率芯片","韩国科技"]',
    0,
    0,
    '2026-12-23T14:06:00.000Z',
    '2026-12-23T14:06:00.000Z'
  ),
  (
    'trend_20261223_1400_korea_china_oled_evaporation_equipment_supply_chain',
    'official_trends',
    '被誉为 OLED 界「EUV 光刻机」！中国面板厂万亿韩元级扫货韩系蒸镀设备，中韩高端显示代差攻防战升温'
      || char(10) || char(10)
      || '据《韩国经济》报道，作为 OLED 面板制造最核心瓶颈装备、被业内喻为 OLED 界「EUV 光刻机」的有机材料蒸镀设备身价水涨船高。中国主流显示面板企业正以万亿韩元级别大单加速采购韩系蒸镀设备以扩充高世代产线，而三星显示与 LG 显示则加快新一代串联结构与工艺革新，力图守住代际技术壁垒。'
      || char(10) || char(10)
      || '深度观察：这场中韩显示产业链博弈的焦点，正集中在面向平板、笔电与车载显示的 8.6 代（G8.6）IT OLED 产线军备竞赛。在超高真空腔体中将纳米级厚度的有机发光材料均匀蒸镀到大尺寸玻璃基板上，对精细金属掩膜版（FMM）重力下垂补偿、对准精度与良率爬坡提出了极高要求，长期由日本 Canon Tokki 与韩国 Sunic System 等极少数设备商垄断。当中国面板厂凭借充沛资本与本土终端出海需求大举采购韩系核心设备时，韩国显示产业陷入了典型的「设备商赚取丰厚外贸红利」与「本土面板巨头担忧技术护城河收窄」的内部张力——未来决定胜负的关键，将取决于谁能率先跑通无 FMM 掩膜光刻（eLEAP/ViP）等下一代革命性工艺。'
      || char(10) || char(10)
      || '讨论引导：从液晶 LCD 到如今的 8.6 代高端 OLED，全球显示面板产业链的格局不断改写。你认为未来五年，决定中韩高端 OLED 面板胜负的关键是「规模成本与良率」，还是「无掩膜蒸镀等下一代原创工艺」？'
      || char(10) || char(10)
      || '#硬件制造 #OLED #显示产业 #供应链博弈'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- 한국경제: https://www.hankyung.com/article/2026122387511',
    'https://img.hankyung.com/photo/202612/AA.46833120.1.jpg',
    '["硬件制造","OLED","显示产业","供应链博弈"]',
    0,
    0,
    '2026-12-23T14:07:00.000Z',
    '2026-12-23T14:07:00.000Z'
  ),
  (
    'trend_20261223_1400_bmw_ix1_neue_klasse_electric_suv_2028_platform',
    'official_trends',
    '告别「油改电」包袱！下一代宝马 iX1 全面换装 Neue Klasse 新世代纯电架构，续航与能效大跃升、锁定 2028 年初上市'
      || char(10) || char(10)
      || '据德国权威汽车媒体 Auto Motor und Sport 披露，下一代宝马 iX1 紧凑型纯电 SUV 将全面导入「Neue Klasse（新世代）」电子电气与第六代电驱平台技术，实现续航里程、充电速度与整车能效的跨越式升级，新车预计将于 2028 年初正式登陆市场。'
      || char(10) || char(10)
      || '深度观察：对于宝马而言，将走量的紧凑型 SUV iX1 全面迁入 Neue Klasse 架构，是其电动化转型从「兼容过渡」彻底迈入「原生代际」的分水岭。现款基于 FAAR 油电共享平台的 iX1 虽成功帮助宝马稳住了欧洲入门豪华纯电份额，但在 800V 高压架构、圆柱大电芯 Pack 集成度以及中央域控软件体验上，面对中美新势力已显露代差。Neue Klasse 引入的「大圆柱电芯 + 800V SiC 电驱 + 四个超级大脑中央电子架构 + 全景视域桥（Panoramic Vision）」如果能顺利下放至 iX1 所在的走量价位段，将大幅摊薄研发与供应链固定成本；但 2028 年初的上市节奏也意味着，宝马必须顶住未来两年全球新能源市场更激烈的智能化与价格战窗口期。'
      || char(10) || char(10)
      || '讨论引导：传统豪华品牌（如宝马 Neue Klasse）押注 2027-2028 年全面换代原生纯电平台。你觉得届时它们能凭借底盘调校与品牌积淀夺回失地，还是市场格局已经被现有的智能电动车头部玩家锁定？'
      || char(10) || char(10)
      || '#新能源汽车 #宝马 #纯电平台 #汽车架构'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Auto Motor und Sport: https://www.auto-motor-und-sport.de/elektroauto/bmw-ix1-neue-klasse-so-kommt-der-neue-elektro-suv-2028/',
    'https://img.auto-motor-und-sport.de/_/bg:FFFFFF/f:best/h:1238/rt:fill/w:2200/plain/2344777.jpg',
    '["新能源汽车","宝马","纯电平台","汽车架构"]',
    0,
    0,
    '2026-12-23T14:08:00.000Z',
    '2026-12-23T14:08:00.000Z'
  ),
  (
    'trend_20261223_1400_bmw_i7_m70_neue_klasse_flagship_ev_rollout',
    'official_trends',
    '旗舰纯电豪车如何平滑跨代？BMW i7 M70 逐步吸纳 Neue Klasse 新世代技术，引发豪华车企平台过渡策略热议'
      || char(10) || char(10)
      || '据奥地利《皇冠报》（Kronen Zeitung）评测报道，随着宝马 Neue Klasse 新世代架构率先向 iX3、i3 等主力车型铺开，现款顶级纯电豪华轿车 BMW i7 M70 也开始在改款周期中吸纳部分新世代交互与电控技术，引发市场对传统豪华车企「新老平台并行期」产品策略的广泛讨论。'
      || char(10) || char(10)
      || '深度观察：这精准折射出百年大型车企在架构换代期最棘手的「产品倒挂难题」。按照传统汽车研发规律，百万级旗舰轿车（如 7 系/i7）拥有长达 7 年的完整生命周期，无法像消费电子那样每年推倒重来；但当定位更低的中型车（iX3/i3）率先用上最新一代电子电气架构、座舱 OS 与 800V 平台时，老平台旗舰很容易在智能化与补能参数上被自家小弟「背刺」。宝马采取的解法是「软件与交互层解耦下放」——即便底盘与白车身仍留在 CLAR 架构上，也尽量通过域控制器升级和 HMI 系统统一，把 Neue Klasse 的视觉与交互体验反哺到旗舰车型，在重资产制造折旧与技术前沿形象之间寻找最大公约数。'
      || char(10) || char(10)
      || '讨论引导：如果你预算充足考虑购买豪华品牌旗舰纯电车，面对「老平台但做工气场顶级的旗舰」和「新技术首发但定位低一档的新平台主力车」，你会怎么选？'
      || char(10) || char(10)
      || '#新能源汽车 #豪华电动车 #宝马i7 #平台策略'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Kronen Zeitung: https://www.krone.at/4421199',
    'https://imgl.krone.at/scaled/4421527/v40015a/og_image.jpg',
    '["新能源汽车","豪华电动车","宝马i7","平台策略"]',
    0,
    0,
    '2026-12-23T14:09:00.000Z',
    '2026-12-23T14:09:00.000Z'
  ),
  (
    'trend_20261223_1400_ukraine_uforce_drone_japan_manufacturing_hub_2027',
    'official_trends',
    '乌克兰无人机企业 UForce 计划最早 2027 年在日建厂，瞄准亚太防务与工业级无人机出口市场'
      || char(10) || char(10)
      || '据日本时事通信社报道，乌克兰新兴无人机企业 UForce 的美国代表在东京接受采访时透露，公司计划最早于 2027 年在日本建立防务级无人机生产制造基地，并希望以日本为供应链与品控支点，进一步拓展对亚洲其他国家的出口业务。'
      || char(10) || char(10)
      || '深度观察：这桩跨国建厂动向背后，是「极端实战迭代算法」与「精密机电制造供应链」的深度互补。过去几年高强度对抗环境，催生了乌克兰无人机厂商在抗电子干扰通信、视觉末端自主导引、低成本模块化飞控以及按周迭代固件上的独特工程能力，但本土面临能源基础设施脆弱与规模化稳定交付瓶颈；而日本在高端伺服电机、光学传感器、碳纤维复合材料以及精密总装品控方面底蕴深厚，同时近年来正放宽防务装备联合研发与出口政策。将实战验证过的无人机架构落地日本本土制造，不仅能重构亚太低空安全装备的供应链格局，也将倒逼传统军工巨头放弃高价长周期的研发旧模式。'
      || char(10) || char(10)
      || '讨论引导：随着低成本、高迭代速度的无人机技术加速跨国设厂与扩散，你认为未来全球无人机产业的竞争核心会更偏向「底层光电与电机硬件制造」，还是「抗干扰通信与端侧自主飞控算法」？'
      || char(10) || char(10)
      || '#低空与无人机 #智能制造 #日本产业 #飞控技术'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- 時事ドットコム: https://www.jiji.com/jc/article?k=2026122200855&g=eco&p=20261222at50S&rel=pv',
    'https://www.jiji.com/news2/kiji_photos/202612/20261222at50S_o.jpg',
    '["低空与无人机","智能制造","日本产业","飞控技术"]',
    0,
    0,
    '2026-12-23T14:10:00.000Z',
    '2026-12-23T14:10:00.000Z'
  ),
  (
    'trend_20261223_1400_finland_air_force_intercepts_suspected_drone_airspace',
    'official_trends',
    '芬兰空军出动战机在中部空域拦截击落疑似不明无人机，欧洲低空监测与反无人机体系迎实战大考'
      || char(10) || char(10)
      || '据 Yahoo News 援引德新社报道，芬兰军方宣布空军在芬兰中部 Havukkamäki 空域出动战斗机，成功拦截并击落一架疑似闯入领空的不明无人机。此次罕见的本土空域实战拦截，再度凸显北欧与欧洲多国在低空空域态势感知与反无人机防御上的现实压力。'
      || char(10) || char(10)
      || '深度观察：动用造价数千万美元的现代喷气式战斗机去拦截一架低慢小（LSS）无人机，本身就深刻暴露了传统防空体系面临的「探测盲区」与「效费比失衡」。传统远程预警雷达通常滤除低速、极小雷达反射截面积（RCS）目标以减少飞鸟与地物杂波干扰，导致中低空复合材料无人机极易钻空子；而战机升空巡航与空空导弹拦截的单次边际成本高出目标数百倍。因此，全球航空与低空安全基础设施正在加速向「分层低空数字哨兵」演进——在重点空域与边境走廊部署多模态融合探测网（微多普勒低空雷达 + 射频频谱侦测 + 光电红外追踪），并配套高功率微波、定向激光或廉价拦截无人机，才能在安全与经济性之间建立可持续的防线。'
      || char(10) || char(10)
      || '讨论引导：无论是机场净空区保护还是边境低空防卫，面对越来越隐蔽的「低慢小」无人机，你认为最靠谱的长期治理方案是「全空域强制实名广播（Remote ID）+ 电子围栏」，还是在重点区域大规模铺设主动反制拦截系统？'
      || char(10) || char(10)
      || '#航空安全 #反无人机 #低空监测 #空域治理'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Yahoo News: https://www.yahoo.com/news/world/articles/suspected-drone-intercepted-central-finland-130328211.html',
    'https://s.yimg.com/lo/mysterio/api/4fb5c9255189d35e7f049d88a81a75981ed83b09670f8a3075c7b5ad56ec5d2b/lightyear_networkapi/resizefill_w1200%3Bquality_80%3Bformat_jpg/https%3A%2F%2Fmedia.zenfs.com%2Fen%2Fdpa_international_526%2Fb13c69aebce759b5591ce3b0e882bd1d.jpg',
    '["航空安全","反无人机","低空监测","空域治理"]',
    0,
    0,
    '2026-12-23T14:11:00.000Z',
    '2026-12-23T14:11:00.000Z'
  ),
  (
    'trend_20261223_1400_france_argona_tech_rnai_biodegradable_pesticide_award',
    'official_trends',
    '只杀害虫不伤蜜蜂！法国初创公司 Argona Tech 凭 RNA 干扰可降解精准生物农药斩获农业创新奖'
      || char(10) || char(10)
      || '据法国媒体 Actu.fr 报道，位于布列塔尼圣马洛的农业生物科技初创公司 Argona Tech，凭借其基于 RNA 干扰（RNAi）机制研发的可生物降解精准作物保护方案，荣获 Vegepolys Valley 创新大奖。该技术能够高度特异性地靶向特定农业害虫，同时避免对蜜蜂等传粉有益生物造成附带伤害。'
      || char(10) || char(10)
      || '深度观察：RNAi 生物农药被视为继化学合成农药与转基因抗虫作物之后的「第三代精准植保范式」。其底层分子生物学逻辑犹如给害虫写一段「精准基因静音补丁」：通过人工设计双链 RNA（dsRNA）序列，使其仅与目标害虫体内某个必需生存基因的 mRNA 互补配对并触发降解，从而阻断关键蛋白合成；由于序列高度特异，它对蜜蜂、益虫、鸟类及人类几乎零交叉毒性，且喷洒后在土壤和光照下极易自然降解、无长期化学残留。不过，这类技术从实验室走向大田商业化一直面临两大硬核工程瓶颈：一是 dsRNA 分子在野外紫外线和雨水冲刷下的稳定性递送载体设计，二是发酵合成的单位面积成本能否压低到与传统化学农药同台竞争的区间。'
      || char(10) || char(10)
      || '讨论引导：面对传统化学农药带来的生态残留担忧与全球粮食稳产需求，你看好这种「分子级精准靶向、可自然降解的 RNAi 生物农药」在未来十年成为现代农业的主流吗？'
      || char(10) || char(10)
      || '#生物科技 #RNA干扰 #精准农业 #绿色植保'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Actu.fr: https://actu.fr/bretagne/saint-malo_35288/a-saint-malo-la-start-up-argona-tech-recompensee-pour-son-projet-de-protection-des-cultures_65186155.html',
    'https://static.actu.fr/uploads/2026/12/3bf71faa522b61ff71faa522b03081v.jpeg',
    '["生物科技","RNA干扰","精准农业","绿色植保"]',
    0,
    0,
    '2026-12-23T14:12:00.000Z',
    '2026-12-23T14:12:00.000Z'
  ),
  (
    'trend_20261223_1400_malaysia_digital_arrival_card_mdac_singapore_border',
    'official_trends',
    '新马高频跨境通关迎新变化！1 月 1 日起新加坡护照入境马来西亚须提前提交新版数字入境卡（MDAC）'
      || char(10) || char(10)
      || '据新加坡亚洲新闻台（CNA）报道，马来西亚边境管制机构正式宣布，自 1 月 1 日起，新加坡护照持有者在入境马来西亚前三天内须在线提交新版马来西亚数字入境卡（MDAC），其中包含新增的健康申报项。对于日均数十万人次往返的新马陆路口岸而言，数字化通关体验迎来全新压力测试。'
      || char(10) || char(10)
      || '深度观察：新柔长堤与大士第二通道是全球最繁忙的陆路边境走廊之一，将此前豁免的新加坡护照群体纳入 MDAC 在线申报范围，本质上是一次面向超大并发跨境人流的「数字政务系统韧性大考」。在技术实现层面，电子入境卡最大的痛点从来不是表单本身，而是「高峰期瞬时并发稳定性、跨国证件 OCR/自动核验准确性，以及口岸弱网环境下的现场补填降级体验」——一旦节假日或通勤早晚高峰出现网关超时、验证码延迟或闸机数据同步滞后，几分钟的系统抖动就会在物理口岸瞬间演变为绵延数公里的车龙。长远来看，高频跨境口岸的终极形态必然走向双边可信数字身份互认与「一次预填、多次复用」的无感通关，而不是让日常通勤者反复填写静态网页表单。'
      || char(10) || char(10)
      || '讨论引导：你在出国旅行或跨境通关时，对各国推出的「在线电子入境卡（如 MDAC、SG Arrival Card 等）」体验如何？你觉得哪些产品细节优化（如护照信息复用、离线二维码、小程序集成）最能提升通关效率？'
      || char(10) || char(10)
      || '#数字政务 #跨境通关 #新加坡 #马来西亚'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- CNA: https://www.channelnewsasia.com/asia/singapore-malaysia-digital-arrival-card-6734306',
    'https://dam.mediacorp.sg/image/upload/s--3DPnvOTO--/c_fill,g_auto,h_676,w_1200/fl_relative,g_south_east,l_mediacorp:cna:watermark:2021-08:cna,w_0.1/f_auto,q_auto/v1/mediacorp/cna/image/2023/01/26/IMG_7018.jpg?itok=7Zn9GGUq',
    '["数字政务","跨境通关","新加坡","马来西亚"]',
    0,
    0,
    '2026-12-23T14:13:00.000Z',
    '2026-12-23T14:13:00.000Z'
  ),
  (
    'trend_20261223_1400_singapore_undisposed_deregistered_vehicles_double_coe',
    'official_trends',
    '高企拥车证叠加堆场告急！新加坡未按期处置的注销车辆激增近一倍，城市存量车循环治理承压'
      || char(10) || char(10)
      || '据新加坡亚洲新闻台（CNA）报道，受高企的拥车证（COE）成本与港口及堆场仓储空间紧张等多重因素叠加影响，新加坡约有 975 辆已注销登记的车辆未能在法定一个月期限内完成报废拆解或海外出口处置，较 2025 年的 496 辆激增近一倍，引发交通监管与行业关注。'
      || char(10) || char(10)
      || '深度观察：新加坡的拥车证（COE）机制是全球城市交通学中通过市场定价精确控制机动车总量的经典范本，但「10 年到期集中注销」也制造出极具周期性的存量车退出洪峰。当注销周期撞上高企的 COE 价格与国际二手车出口船期波动时，大量车商更倾向将车况尚佳的注销车辆暂存堆场等待海外买家以回收残值，而非直接送去压块报废；而城市核心区工业仓储用地高度稀缺，一旦出口周转放缓就会迅速引发「注销车滞留堰塞湖」甚至违规停放隐患。要化解这类周期性拥堵，既需要通过数字化全生命周期溯源系统实时追踪注销车去向与保证金扣缴，也考验城市在二手车跨境电商撮合与新能源车退役电池合规拆解上的配套基础设施能力。'
      || char(10) || char(10)
      || '讨论引导：面对特大城市的交通拥堵与环保压力，你认为新加坡这种「高门槛配额 + 十年强周期流转（COE）」的精细化管控模式，与国内的「限牌摇号/竞价 + 以旧换新补贴」相比，各有哪些利弊？'
      || char(10) || char(10)
      || '#智能出行 #城市治理 #新加坡 #汽车循环'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- CNA: https://www.channelnewsasia.com/singapore/deregistered-vehicles-cars-coe-dispose-illegal-6733916',
    'https://dam.mediacorp.sg/image/upload/s--Hnx0qusu--/c_fill,g_auto,h_676,w_1200/fl_relative,g_south_east,l_mediacorp:cna:watermark:2021-08:cna,w_0.1/f_auto,q_auto/v1/mediacorp/cna/image/2026/12/23/img_6272.jpg?itok=fQmS6K_B',
    '["智能出行","城市治理","新加坡","汽车循环"]',
    0,
    0,
    '2026-12-23T14:14:00.000Z',
    '2026-12-23T14:14:00.000Z'
  ),
  (
    'trend_20261223_1400_us_november_core_pce_3_4_percent_fed_rate_outlook',
    'official_trends',
    '通胀黏性超预期！美国 11 月核心 PCE 年升 3.4%，利率期货押注美联储 1 月维持鹰派紧缩立场'
      || char(10) || char(10)
      || '据钜亨网报道，美国最新公布的 11 月个人消费支出（PCE）物价指数显示，总体 PCE 同比上涨 3.8%、环比上升 0.3%；剔除食品与能源价格的核心 PCE 同比上涨 3.4%、环比上升 0.2%，通胀回落阻力超出市场预期，利率期货市场持续消化美联储明年 1 月维持紧缩甚至进一步加息的压力。'
      || char(10) || char(10)
      || '深度观察：作为美联储最看重的锚定通胀指标，核心 PCE 停留在 3% 上方且呈现明显黏性，对全球科技股与高资本开支行业构成直接的「估值折现率压制」。在高利率久期拉长的宏观环境下，资本市场对科技企业的定价逻辑会迅速从「远期营收增速与故事空间」收紧至「当期自由现金流（FCF）与资本回报率（ROIC）」。具体到 AI 基础设施与硬科技赛道，拥有充沛现金储备和云业务造血能力的超大规模巨头仍能穿越紧缩周期继续投资算力集群，但高度依赖外部债权与一级市场高估值融资的中小初创企业，将面临更严酷的融资窗口收缩与商业化兑现倒计时。'
      || char(10) || char(10)
      || '讨论引导：面对美国核心通胀反复、全球高利率周期可能拉长的背景，你认为 2027 年科技行业的投资与创业主线，会更利好「高现金流垄断巨头」还是「专注垂直降本增效的务实 AI 应用」？'
      || char(10) || char(10)
      || '#宏观财经 #美联储 #核心PCE #科技估值'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- 鉅亨網: https://news.cnyes.com/news/id/6702991',
    'https://cimg.cnyes.cool/prod/news/6702991/o/578d7058cdd4686845e4b01b67a97976.jpg',
    '["宏观财经","美联储","核心PCE","科技估值"]',
    0,
    0,
    '2026-12-23T14:15:00.000Z',
    '2026-12-23T14:15:00.000Z'
  ),
  (
    'trend_20261223_1400_india_airtel_family_unlimited_5g_ott_bundle_plan',
    'official_trends',
    '单卡月均约 425 卢比享无限 5G + 五大流媒体！印度电信巨头 Airtel 推出 1799 卢比家庭打包套餐抢占高粘性用户'
      || char(10) || char(10)
      || '据 Goodreturns Tamil 报道，印度主流电信运营商 Bharti Airtel 推出 1,799 卢比「Fast Lane」家庭后付费套餐，支持最多 5 位家庭成员共享同一账单，提供无限 5G 数据流量以及五大主流 OTT 流媒体应用订阅权益，折合单卡月均成本低至约 425 卢比。'
      || char(10) || char(10)
      || '深度观察：印度是全球移动数据单价最低、用户规模最庞大的电信试验场之一。在 5G 网络大规模资本开支落地后，印度运营商普遍面临「单纯卖流量管道难以拉升 ARPU（每用户平均收入）」的变现困局，而 Airtel 的解法是极具教科书意义的「家庭后付费 + OTT 内容超级捆绑（Super-Bundling）」。通过把 5 张手机卡绑定在同一张家庭账单下，并打包高频消费的影视流媒体会员，运营商不仅能将原本极易因几块钱差价携号转网的预付费散户转化为高留存、低流失率（Churn Rate）的后付费家庭客群，还能凭借庞大用户分发渠道向 OTT 平台换取极低的批发采购价，实现通信管道与数字内容生态的双向锁客。'
      || char(10) || char(10)
      || '讨论引导：国内运营商也普遍推行「全家享融合套餐 + 视频/音乐会员权益」，你平时更看重「全家共享流量和宽带的低总价」，还是倾向「独立极简保号套餐 + 按需单独买会员」？'
      || char(10) || char(10)
      || '#通信科技 #5G套餐 #印度市场 #商业模式'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Goodreturns Tamil: https://tamil.goodreturns.in/personal-finance/one-airtel-recharge-for-5-people-1-799-plan-offers-unlimited-5g-and-five-ott-apps-086433.html',
    'https://images.goodreturns.in/ta/img/2026/12/airtel7-49371798020559.jpg',
    '["通信科技","5G套餐","印度市场","商业模式"]',
    0,
    0,
    '2026-12-23T14:16:00.000Z',
    '2026-12-23T14:16:00.000Z'
  ),
  (
    'trend_20261223_1400_honda_elevate_wrv_compact_suv_epb_upgrade_india',
    'official_trends',
    '新增电子手刹、离地间隙超吉姆尼！本田印度改款 Elevate（日本兄弟车 WR-V）亮相，约 192 万日元起售引日本车市热议'
      || char(10) || char(10)
      || '据日本汽车媒体《くるまのニュース》报道，本田印度公司正式发布紧凑型方正风格 SUV「Elevate」（日本市场对应兄弟车型为 WR-V）的改款版本，重点补齐电子驻车制动（EPB）配置并升级内外饰质感细节。凭借超越铃木吉姆尼的充裕离地间隙与折合约 192 万日元起的亲民售价，新车迅速在日本车友圈引发热议。'
      || char(10) || char(10)
      || '深度观察：本田「印度研发制造 + 反向进口回流日本本土」的 WR-V/Elevate 案例，是全球汽车产业「新兴市场正向开发反哺发达市场」的典型样本。过去跨国车企习惯把本土淘汰的老平台下放到新兴市场，但如今面对通胀环境下日本本土年轻家庭对 200 万日元级高性价比实用 SUV 的刚需，直接依托印度低成本高规模供应链进行正向开发、再通过改款补齐电子手刹（EPB）与舒适配置回销日本，能够精准填补本土车型不断高端化、涨价后留下的价格真空。这种「全球单一低成本平台 + 区域配置微调」的反向全球化策略，正成为日系车企抵御成本通胀与新势力冲击的重要防线。'
      || char(10) || char(10)
      || '讨论引导：对于预算有限、主打代步与郊游的入门级紧凑型 SUV，你更看重「方正大空间 + 高离地间隙 + 机械可靠耐用」，还是宁愿多加预算追求「大屏智舱与高阶辅助驾驶」？'
      || char(10) || char(10)
      || '#汽车科技 #本田 #紧凑型SUV #全球供应链'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- くるまのニュース: https://kuruma-news.jp/post/1159444',
    'https://kuruma-news.jp/wp-content/uploads/2027/10/ee2873edbff171a710fe0c7206045afe.jpg?v=1791444801',
    '["汽车科技","本田","紧凑型SUV","全球供应链"]',
    0,
    0,
    '2026-12-23T14:17:00.000Z',
    '2026-12-23T14:17:00.000Z'
  ),
  (
    'trend_20261223_1400_qatar_airways_doubles_virgin_australia_doha_flights',
    'official_trends',
    '历时三年博弈尘埃落定！卡塔尔航空获批将维珍澳洲合作多哈航线运力翻倍，澳欧长途航权格局迎重塑'
      || char(10) || char(10)
      || '据《澳大利亚金融评论报》（AFR）报道，经过长达三年多的政策与商业博弈，卡塔尔航空正式赢得监管批准，将与维珍澳洲（Virgin Australia）合作运营的澳大利亚至多哈航线航班频次翻倍，大幅扩充澳洲往返中东及欧洲长途航线的座位供给。'
      || char(10) || char(10)
      || '深度观察：国际远程航空业的竞争，从来不只是机队先进程度与机上服务的比拼，核心壁垒在于「双边航权配额」与「中转枢纽网络效率」。澳洲至欧洲的「袋鼠航线」长期运力紧缺、票价高企，而卡塔尔航空通过战略入股与湿租/深度联营模式绑定本土航司维珍澳洲，巧妙突破了传统双边航权扩容的政治阻力，直接把澳洲主要干线客源接入多哈哈马德国际机场的全球放射状中转网络。此举不仅将对澳航（Qantas）及阿联酋航空在澳欧航线的传统定价权形成实质性冲击，也为跨洲际航空运力调配、常旅客积分生态互通与旅游贸易流量释放带来显著的溢出红利。'
      || char(10) || char(10)
      || '讨论引导：规划超过 12 小时的洲际长途飞行时，你更倾向多花一点预算选择「直飞省时」，还是愿意选择「中东/亚太大型枢纽中转一次、换取更低票价与更高机舱舒适度」？'
      || char(10) || char(10)
      || '#航空出行 #卡塔尔航空 #国际航线 #枢纽经济'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- AFR: https://www.afr.com/companies/transport/qatar-airways-wins-right-to-double-number-of-virgin-flights-to-doha-20261223-p61ojq',
    'https://static.ffx.io/images/$zoom_0.1317%2C$multiply_4%2C$ratio_1.777778%2C$width_1059%2C$x_0%2C$y_83/t_crop_custom/c_scale%2Cw_800%2Cq_88%2Cf_jpg/t_afr_no_label_no_age_social_wm/7d1d534628759979bdd8403b107cd60e1daac5fa',
    '["航空出行","卡塔尔航空","国际航线","枢纽经济"]',
    0,
    0,
    '2026-12-23T14:18:00.000Z',
    '2026-12-23T14:18:00.000Z'
  ),
  (
    'trend_20261223_1400_us_nbc_cbs_abc_2027_primetime_tv_streaming_shift',
    'official_trends',
    '黄金时段大洗牌！美国三大电视网 NBC、CBS、ABC 同步公布 2027 编排大调整，线性电视加速重构生存逻辑'
      || char(10) || char(10)
      || '据美国《新闻周刊》（Newsweek）报道，美国三大传统广播电视网 NBC、CBS 与 ABC 近日同步公布 2027 年黄金时段（Prime-Time）节目编排重大调整方案，全面重构周末剧集档期与大型直播内容布局，折射出传统线性电视在流媒体持续挤压下的深度转型。'
      || char(10) || char(10)
      || '深度观察：在 Netflix、YouTube 与各大点播流媒体彻底改写观众「随时随地按需追剧」的消费习惯后，传统广播电视网黄金时段的商业护城河正在经历结构性重组。过去依赖高成本剧本剧集按周固定排播、收割品牌开机广告的模式已难以为继，三大电视网的共同应对策略越来越清晰：一是将稀缺的黄金档资源进一步向「强实时性、不可剧透、社交话题度高」的顶级体育赛事、颁奖礼与大型新闻直播倾斜；二是对剧本剧集实行「线性台首播 + 自有流媒体（Peacock/Paramount+/Hulu）次日同步分账」的双轨发行，把传统电视网重新定位为高触达率的内容宣发放大器与中老年存量广告现金牛。'
      || char(10) || char(10)
      || '讨论引导：在短视频和流媒体点播全面普及的今天，除了春晚、世界杯或重大突发新闻直播外，你还会为了某档固定时间播出的电视节目守在屏幕前吗？'
      || char(10) || char(10)
      || '#数字媒体 #流媒体 #广电转型 #内容产业'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Newsweek: https://www.newsweek.com/entertainment/nbc-cbs-and-abc-announce-major-prime-time-changes-for-2027-12858500',
    'https://assets.newsweek.com/wp-content/uploads/2026/12/AP26106386561213.jpg?w=1200&crop=1',
    '["数字媒体","流媒体","广电转型","内容产业"]',
    0,
    0,
    '2026-12-23T14:19:00.000Z',
    '2026-12-23T14:19:00.000Z'
  ),
  (
    'trend_20261223_1400_wall_street_spacex_tesla_2027_valuation_outlook',
    'official_trends',
    '马斯克双雄 2027 估值大比拼！华尔街机构拆解 SpaceX 与特斯拉盈利前景，商业航天稀缺性正拉开估值叙事分化'
      || char(10) || char(10)
      || '据财经分析媒体 The Motley Fool 报道，华尔街分析机构近期对马斯克旗下的 SpaceX 与特斯拉（Tesla）在 2027 年底前的盈利预期与估值空间进行了深度对比评估。报告指出，商业航天高频可回收发射与星链（Starlink）订阅现金流的垄断稀缺性，正与智能电动车毛利压力及自动驾驶商业化兑现节奏形成鲜明分化。'
      || char(10) || char(10)
      || '深度观察：将 SpaceX 与特斯拉放在同一张资本市场估值天平上审视，能清晰看到「基础设施型垄断」与「消费制造+AI期权」两类资产的定价本质差异。SpaceX 凭借猎鹰火箭近乎绝对的成本与发射频次统治力，叠加星链在全球宽带与手机直连领域的规模化经常性订阅收入（ARR），构筑了短期内几乎无直接竞争对手的护城河；而特斯拉虽然在能源存储、FSD 端到端智驾、Robotaxi 与人形机器人上拥有极高的远期想象力，但短期财报仍不可避免受全球电动车价格战与产能周期波动牵制，市场正以越来越严苛的眼光检验其 AI 软件与自动驾驶业务的真实利润兑现时间表。'
      || char(10) || char(10)
      || '讨论引导：如果站在 2027-2030 年的中长期科技投资视角，你更看好「掌握近地轨道运力与全球星链通信垄断壁垒的 SpaceX」，还是押注「自动驾驶 Robotaxi 与人形机器人爆发潜力的特斯拉」？'
      || char(10) || char(10)
      || '#科技投资 #SpaceX #特斯拉 #商业航天'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- The Motley Fool: https://www.fool.com/investing/2026/12/22/prediction-these-will-be-spacexs-and-teslas-stock-prices-by-year-end-2027-hint-only-1-is-a-buy/',
    'https://g.foolcdn.com/image/?url=https%3A%2F%2Fcdn.content.foolcdn.com%2Fimages%2F1umn9qeh%2Fproduction%2Fc22dac9f9ad4c1ec3350bb60648e7604d1215fac-1301x867.jpg&w=1200&op=resize',
    '["科技投资","SpaceX","特斯拉","商业航天"]',
    0,
    0,
    '2026-12-23T14:20:00.000Z',
    '2026-12-23T14:20:00.000Z'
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
  'trend_20261223_1400_amazon_instinct_alexa_agentic_shopping_imessage_rcs',
  'trend_20261223_1400_openai_anthropic_year_end_model_rollouts_2027_race',
  'trend_20261223_1400_finland_basware_enterprise_software_cyber_breach',
  'trend_20261223_1400_denmark_salling_group_fotex_bilka_customer_data_leak',
  'trend_20261223_1400_netherlands_landal_customer_data_leak_phishing_alert',
  'trend_20261223_1400_korea_gumi_kec_500b_krw_non_memory_foundry',
  'trend_20261223_1400_korea_china_oled_evaporation_equipment_supply_chain',
  'trend_20261223_1400_bmw_ix1_neue_klasse_electric_suv_2028_platform',
  'trend_20261223_1400_bmw_i7_m70_neue_klasse_flagship_ev_rollout',
  'trend_20261223_1400_ukraine_uforce_drone_japan_manufacturing_hub_2027',
  'trend_20261223_1400_finland_air_force_intercepts_suspected_drone_airspace',
  'trend_20261223_1400_france_argona_tech_rnai_biodegradable_pesticide_award',
  'trend_20261223_1400_malaysia_digital_arrival_card_mdac_singapore_border',
  'trend_20261223_1400_singapore_undisposed_deregistered_vehicles_double_coe',
  'trend_20261223_1400_us_november_core_pce_3_4_percent_fed_rate_outlook',
  'trend_20261223_1400_india_airtel_family_unlimited_5g_ott_bundle_plan',
  'trend_20261223_1400_honda_elevate_wrv_compact_suv_epb_upgrade_india',
  'trend_20261223_1400_qatar_airways_doubles_virgin_australia_doha_flights',
  'trend_20261223_1400_us_nbc_cbs_abc_2027_primetime_tv_streaming_shift',
  'trend_20261223_1400_wall_street_spacex_tesla_2027_valuation_outlook'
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
    'tt_20261223_1400_amazon_instinct_alexa_agentic_shopping_imessage_rcs',
    '2026-12-23:SG:amazon-instinct-alexa-agentic-shopping-imessage-rcs',
    'SG',
    'amazon-instinct-alexa-agentic-shopping-imessage-rcs',
    'shopping',
    'AI应用',
    '500+',
    500,
    95,
    '[{"title":"Amazon and Instinct partner to make agentic shopping easier","url":"https://www.aboutamazon.com/news/retail/amazon-instinct-alexa-for-shopping","source":"About Amazon","snippet":"Amazon Alexa for Shopping partners with Instinct to enable conversational product discovery and shopping in the US directly via iMessage and RCS without account linking."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_1400_amazon_instinct_alexa_agentic_shopping_imessage_rcs',
    '2026-12-23T14:01:00.000Z',
    '2026-12-23T14:01:00.000Z',
    '2026-12-23T14:01:00.000Z'
  ),
  (
    'tt_20261223_1400_openai_anthropic_year_end_model_rollouts_2027_race',
    '2026-12-23:RO:openai-anthropic-year-end-model-rollouts-2027-race',
    'RO',
    'openai-anthropic-year-end-model-rollouts-2027-race',
    'dario amodei',
    '人工智能',
    '200+',
    200,
    96,
    '[{"title":"OpenAI and Anthropic end year with dizzying number of model rollouts, setting stage for chaotic 2027","url":"https://www.cnbc.com/2026/12/22/openai-anthropic-prep-for-chaotic-2027-with-numerous-model-rollouts.html","source":"CNBC","snippet":"Amid year-end cyberattack concerns, OpenAI and Anthropic accelerate rapid-fire model releases, setting up an intensified frontier AI race heading into 2027."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_1400_openai_anthropic_year_end_model_rollouts_2027_race',
    '2026-12-23T14:02:00.000Z',
    '2026-12-23T14:02:00.000Z',
    '2026-12-23T14:02:00.000Z'
  ),
  (
    'tt_20261223_1400_finland_basware_enterprise_software_cyber_breach',
    '2026-12-23:FI:finland-basware-enterprise-software-cyber-breach',
    'FI',
    'finland-basware-enterprise-software-cyber-breach',
    'yle uutiset',
    '网络安全',
    '500+',
    500,
    94,
    '[{"title":"Suomalainen ohjelmistoyritys Basware tietomurron kohteena","url":"https://yle.fi/uutiset/lyhyesti/74-20263866","source":"Yle","snippet":"Finnish enterprise procurement and e-invoicing software provider Basware discloses a cyber intrusion and data breach, highlighting B2B financial SaaS supply-chain risks."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_1400_finland_basware_enterprise_software_cyber_breach',
    '2026-12-23T14:03:00.000Z',
    '2026-12-23T14:03:00.000Z',
    '2026-12-23T14:03:00.000Z'
  ),
  (
    'tt_20261223_1400_denmark_salling_group_fotex_bilka_customer_data_leak',
    '2026-12-23:DK:denmark-salling-group-fotex-bilka-customer-data-leak',
    'DK',
    'denmark-salling-group-fotex-bilka-customer-data-leak',
    'cyberangreb',
    '数据安全',
    '1000+',
    1000,
    94,
    '[{"title":"Datalæk rammer madkunder hos to store supermarkedskæder","url":"https://www.tv2east.dk/sjaelland-og-oeerne/datalaek-rammer-kunder-der-har-bestilt-mad-i-fotex-og-bilka-a4e60","source":"TV2 ØST","snippet":"Denmark''s largest retailer Salling Group discloses a data leak affecting food-ordering customers at føtex and Bilka supermarkets, potentially exposing emails and phone numbers."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_1400_denmark_salling_group_fotex_bilka_customer_data_leak',
    '2026-12-23T14:04:00.000Z',
    '2026-12-23T14:04:00.000Z',
    '2026-12-23T14:04:00.000Z'
  ),
  (
    'tt_20261223_1400_netherlands_landal_customer_data_leak_phishing_alert',
    '2026-12-23:NL:netherlands-landal-customer-data-leak-phishing-alert',
    'NL',
    'netherlands-landal-customer-data-leak-phishing-alert',
    'datalek',
    '数据安全',
    '1000+',
    1000,
    93,
    '[{"title":"Landal betrokken bij datalek: wees alert op nepberichten","url":"https://www.maxvakantieman.nl/artikelen/nieuws/landal-betrokken-bij-datalek-wees-alert-op-nepberichten/","source":"MAX vakantieman","snippet":"European holiday park operator Landal alerts customers to a data leak involving names, home addresses, and phone numbers, warning of targeted phishing texts and emails."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_1400_netherlands_landal_customer_data_leak_phishing_alert',
    '2026-12-23T14:05:00.000Z',
    '2026-12-23T14:05:00.000Z',
    '2026-12-23T14:05:00.000Z'
  ),
  (
    'tt_20261223_1400_korea_gumi_kec_500b_krw_non_memory_foundry',
    '2026-12-23:KR:korea-gumi-kec-500b-krw-non-memory-foundry',
    'KR',
    'korea-gumi-kec-500b-krw-non-memory-foundry',
    '파운드리',
    '半导体',
    '1000+',
    1000,
    95,
    '[{"title":"경북도·구미시·KEC, 5천억원 규모 반도체 파운드리 구축","url":"https://www.yna.co.kr/view/AKR20261223092700053","source":"연합뉴스","snippet":"North Gyeongsang Province, Gumi City, and KEC sign a KRW 500 billion agreement to build the Ieum Foundry non-memory semiconductor fab for power and system chips."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_1400_korea_gumi_kec_500b_krw_non_memory_foundry',
    '2026-12-23T14:06:00.000Z',
    '2026-12-23T14:06:00.000Z',
    '2026-12-23T14:06:00.000Z'
  ),
  (
    'tt_20261223_1400_korea_china_oled_evaporation_equipment_supply_chain',
    '2026-12-23:KR:korea-china-oled-evaporation-equipment-supply-chain',
    'KR',
    'korea-china-oled-evaporation-equipment-supply-chain',
    '유기 발광 다이오드',
    '硬件制造',
    '200+',
    200,
    94,
    '[{"title":"''한국산'' 쓸어 담으며 맹추격…중국이 노리는 한국 ''텃밭''","url":"https://www.hankyung.com/article/2026122387511","source":"한국경제","snippet":"Chinese panel makers place trillion-won-scale orders for Korean OLED evaporation equipment as Samsung Display and LG Display push process innovation to defend their lead."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_1400_korea_china_oled_evaporation_equipment_supply_chain',
    '2026-12-23T14:07:00.000Z',
    '2026-12-23T14:07:00.000Z',
    '2026-12-23T14:07:00.000Z'
  ),
  (
    'tt_20261223_1400_bmw_ix1_neue_klasse_electric_suv_2028_platform',
    '2026-12-23:DE:bmw-ix1-neue-klasse-electric-suv-2028-platform',
    'DE',
    'bmw-ix1-neue-klasse-electric-suv-2028-platform',
    'bmw ix1 neue klasse',
    '新能源汽车',
    '500+',
    500,
    93,
    '[{"title":"BMW iX1 Neue Klasse: So kommt der neue Elektro-SUV 2028","url":"https://www.auto-motor-und-sport.de/elektroauto/bmw-ix1-neue-klasse-so-kommt-der-neue-elektro-suv-2028/","source":"Auto Motor und Sport","snippet":"The next-generation BMW iX1 electric SUV will adopt Neue Klasse E/E and powertrain architecture for major range and efficiency gains, slated for early 2028."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_1400_bmw_ix1_neue_klasse_electric_suv_2028_platform',
    '2026-12-23T14:08:00.000Z',
    '2026-12-23T14:08:00.000Z',
    '2026-12-23T14:08:00.000Z'
  ),
  (
    'tt_20261223_1400_bmw_i7_m70_neue_klasse_flagship_ev_rollout',
    '2026-12-23:AT:bmw-i7-m70-neue-klasse-flagship-ev-rollout',
    'AT',
    'bmw-i7-m70-neue-klasse-flagship-ev-rollout',
    'bmw neue klasse',
    '新能源汽车',
    '200+',
    200,
    91,
    '[{"title":"Reise im Topmodell - BMW i7 M70: Ist genug Neue Klasse im Luxusliner?","url":"https://www.krone.at/4421199","source":"Kronen Zeitung","snippet":"As BMW rolls out Neue Klasse across volume models like iX3 and i3, the flagship i7 M70 adopts selective next-gen UX and control tech amid platform transition debates."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_1400_bmw_i7_m70_neue_klasse_flagship_ev_rollout',
    '2026-12-23T14:09:00.000Z',
    '2026-12-23T14:09:00.000Z',
    '2026-12-23T14:09:00.000Z'
  ),
  (
    'tt_20261223_1400_ukraine_uforce_drone_japan_manufacturing_hub_2027',
    '2026-12-23:JP:ukraine-uforce-drone-japan-manufacturing-hub-2027',
    'JP',
    'ukraine-uforce-drone-japan-manufacturing-hub-2027',
    'テラドローン',
    '低空与无人机',
    '500+',
    500,
    94,
    '[{"title":"２７年にも日本に製造拠点 アジア輸出意欲―ウクライナのドローン企業","url":"https://www.jiji.com/jc/article?k=2026122200855&g=eco&p=20261222at50S&rel=pv","source":"時事ドットコム","snippet":"Ukrainian drone startup UForce reveals plans to establish a defense-grade drone manufacturing hub in Japan as early as 2027 to serve Asian export markets."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_1400_ukraine_uforce_drone_japan_manufacturing_hub_2027',
    '2026-12-23T14:10:00.000Z',
    '2026-12-23T14:10:00.000Z',
    '2026-12-23T14:10:00.000Z'
  ),
  (
    'tt_20261223_1400_finland_air_force_intercepts_suspected_drone_airspace',
    '2026-12-23:FI:finland-air-force-intercepts-suspected-drone-airspace',
    'FI',
    'finland-air-force-intercepts-suspected-drone-airspace',
    'drone',
    '航空安全',
    '100+',
    100,
    92,
    '[{"title":"Suspected drone intercepted in central Finland, military says","url":"https://www.yahoo.com/news/world/articles/suspected-drone-intercepted-central-finland-130328211.html","source":"Yahoo News","snippet":"Finland''s Air Force scrambles fighters to intercept and down a suspected unidentified drone over Havukkamäki, underscoring European low-altitude airspace security pressures."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_1400_finland_air_force_intercepts_suspected_drone_airspace',
    '2026-12-23T14:11:00.000Z',
    '2026-12-23T14:11:00.000Z',
    '2026-12-23T14:11:00.000Z'
  ),
  (
    'tt_20261223_1400_france_argona_tech_rnai_biodegradable_pesticide_award',
    '2026-12-23:FR:france-argona-tech-rnai-biodegradable-pesticide-award',
    'FR',
    'france-argona-tech-rnai-biodegradable-pesticide-award',
    'pesticide',
    '生物科技',
    '200+',
    200,
    93,
    '[{"title":"À Saint-Malo, la start-up Argona Tech récompensée pour son projet de protection des cultures","url":"https://actu.fr/bretagne/saint-malo_35288/a-saint-malo-la-start-up-argona-tech-recompensee-pour-son-projet-de-protection-des-cultures_65186155.html","source":"Actu.fr","snippet":"French agritech startup Argona Tech wins a Vegepolys Valley innovation award for its biodegradable RNAi-based precision crop protection targeting pests without harming bees."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_1400_france_argona_tech_rnai_biodegradable_pesticide_award',
    '2026-12-23T14:12:00.000Z',
    '2026-12-23T14:12:00.000Z',
    '2026-12-23T14:12:00.000Z'
  ),
  (
    'tt_20261223_1400_malaysia_digital_arrival_card_mdac_singapore_border',
    '2026-12-23:SG:malaysia-digital-arrival-card-mdac-singapore-border',
    'SG',
    'malaysia-digital-arrival-card-mdac-singapore-border',
    'mdac',
    '数字政务',
    '2000+',
    2000,
    95,
    '[{"title":"Singapore passport holders must submit Malaysia Digital Arrival Card from Jan 1, says border agency","url":"https://www.channelnewsasia.com/asia/singapore-malaysia-digital-arrival-card-6734306","source":"CNA","snippet":"Malaysia''s border agency announces Singapore passport holders must submit the updated Malaysia Digital Arrival Card with health declaration within three days before entry starting Jan 1."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_1400_malaysia_digital_arrival_card_mdac_singapore_border',
    '2026-12-23T14:13:00.000Z',
    '2026-12-23T14:13:00.000Z',
    '2026-12-23T14:13:00.000Z'
  ),
  (
    'tt_20261223_1400_singapore_undisposed_deregistered_vehicles_double_coe',
    '2026-12-23:SG:singapore-undisposed-deregistered-vehicles-double-coe',
    'SG',
    'singapore-undisposed-deregistered-vehicles-double-coe',
    'vehicle',
    '智能出行',
    '1000+',
    1000,
    93,
    '[{"title":"Number of undisposed deregistered vehicles nearly doubles amid high COEs, storage constraints","url":"https://www.channelnewsasia.com/singapore/deregistered-vehicles-cars-coe-dispose-illegal-6733916","source":"CNA","snippet":"About 975 deregistered vehicles in Singapore missed the one-month disposal deadline amid high COE costs and tight storage space, nearly double 2025''s 496."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_1400_singapore_undisposed_deregistered_vehicles_double_coe',
    '2026-12-23T14:14:00.000Z',
    '2026-12-23T14:14:00.000Z',
    '2026-12-23T14:14:00.000Z'
  ),
  (
    'tt_20261223_1400_us_november_core_pce_3_4_percent_fed_rate_outlook',
    '2026-12-23:TW:us-november-core-pce-3-4-percent-fed-rate-outlook',
    'TW',
    'us-november-core-pce-3-4-percent-fed-rate-outlook',
    'pce',
    '宏观财经',
    '2000+',
    2000,
    96,
    '[{"title":"美國11月核心PCE超預期年升3.4% 市場仍押注Fed明年1月升息","url":"https://news.cnyes.com/news/id/6702991","source":"鉅亨網","snippet":"US November headline PCE rose 3.8% YoY and core PCE rose 3.4% YoY, beating forecasts and keeping market pricing focused on a hawkish Fed in January."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_1400_us_november_core_pce_3_4_percent_fed_rate_outlook',
    '2026-12-23T14:15:00.000Z',
    '2026-12-23T14:15:00.000Z',
    '2026-12-23T14:15:00.000Z'
  ),
  (
    'tt_20261223_1400_india_airtel_family_unlimited_5g_ott_bundle_plan',
    '2026-12-23:IN:india-airtel-family-unlimited-5g-ott-bundle-plan',
    'IN',
    'india-airtel-family-unlimited-5g-ott-bundle-plan',
    'ஏர்டெல்',
    '通信科技',
    '200+',
    200,
    91,
    '[{"title":"Airtel ₹1,799 Fast Lane Family Postpaid Plan","url":"https://tamil.goodreturns.in/personal-finance/one-airtel-recharge-for-5-people-1-799-plan-offers-unlimited-5g-and-five-ott-apps-086433.html","source":"Goodreturns Tamil","snippet":"Indian telecom leader Airtel launches a ₹1,799 family postpaid bundle covering five members with unlimited 5G data and five major OTT streaming apps."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_1400_india_airtel_family_unlimited_5g_ott_bundle_plan',
    '2026-12-23T14:16:00.000Z',
    '2026-12-23T14:16:00.000Z',
    '2026-12-23T14:16:00.000Z'
  ),
  (
    'tt_20261223_1400_honda_elevate_wrv_compact_suv_epb_upgrade_india',
    '2026-12-23:JP:honda-elevate-wrv-compact-suv-epb-upgrade-india',
    'JP',
    'honda-elevate-wrv-compact-suv-epb-upgrade-india',
    'ホンダ アルファ',
    '汽车科技',
    '500+',
    500,
    92,
    '[{"title":"ホンダ新型「ちいさいカクカクSUV」印国モデル「エレベート」改良","url":"https://kuruma-news.jp/post/1159444","source":"くるまのニュース","snippet":"Honda India updates the compact Elevate SUV (sibling to Japan''s WR-V) with an electronic parking brake and interior refinements, sparking buzz in Japan."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_1400_honda_elevate_wrv_compact_suv_epb_upgrade_india',
    '2026-12-23T14:17:00.000Z',
    '2026-12-23T14:17:00.000Z',
    '2026-12-23T14:17:00.000Z'
  ),
  (
    'tt_20261223_1400_qatar_airways_doubles_virgin_australia_doha_flights',
    '2026-12-23:AU:qatar-airways-doubles-virgin-australia-doha-flights',
    'AU',
    'qatar-airways-doubles-virgin-australia-doha-flights',
    'qatar airways',
    '航空出行',
    '500+',
    500,
    93,
    '[{"title":"Qatar Airways wins right to double number of Virgin flights to Doha","url":"https://www.afr.com/companies/transport/qatar-airways-wins-right-to-double-number-of-virgin-flights-to-doha-20261223-p61ojq","source":"AFR","snippet":"After a three-year regulatory battle, Qatar Airways secures approval to double Virgin Australia-operated flights to Doha, reshaping Australia-Europe long-haul capacity."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_1400_qatar_airways_doubles_virgin_australia_doha_flights',
    '2026-12-23T14:18:00.000Z',
    '2026-12-23T14:18:00.000Z',
    '2026-12-23T14:18:00.000Z'
  ),
  (
    'tt_20261223_1400_us_nbc_cbs_abc_2027_primetime_tv_streaming_shift',
    '2026-12-23:US:us-nbc-cbs-abc-2027-primetime-tv-streaming-shift',
    'US',
    'us-nbc-cbs-abc-2027-primetime-tv-streaming-shift',
    '2027 prime-time tv lineup changes',
    '数字媒体',
    '2000+',
    2000,
    94,
    '[{"title":"NBC, CBS and ABC Announce Major Prime-Time Changes for 2027","url":"https://www.newsweek.com/entertainment/nbc-cbs-and-abc-announce-major-prime-time-changes-for-2027-12858500","source":"Newsweek","snippet":"Major US broadcast networks NBC, CBS, and ABC overhaul their 2027 prime-time schedules, reshaping weekend scripted blocks and live programming amid streaming pressure."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_1400_us_nbc_cbs_abc_2027_primetime_tv_streaming_shift',
    '2026-12-23T14:19:00.000Z',
    '2026-12-23T14:19:00.000Z',
    '2026-12-23T14:19:00.000Z'
  ),
  (
    'tt_20261223_1400_wall_street_spacex_tesla_2027_valuation_outlook',
    '2026-12-23:DK:wall-street-spacex-tesla-2027-valuation-outlook',
    'DK',
    'wall-street-spacex-tesla-2027-valuation-outlook',
    'tesla, inc.',
    '科技投资',
    '500+',
    500,
    95,
    '[{"title":"Prediction: These Will Be SpaceX''s and Tesla''s Stock Prices by Year-End 2027","url":"https://www.fool.com/investing/2026/12/22/prediction-these-will-be-spacexs-and-teslas-stock-prices-by-year-end-2027-hint-only-1-is-a-buy/","source":"The Motley Fool","snippet":"Wall Street analysts compare 2027 valuation outlooks for SpaceX and Tesla, contrasting commercial launch and Starlink cash flows with EV margins and autonomy timelines."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_1400_wall_street_spacex_tesla_2027_valuation_outlook',
    '2026-12-23T14:20:00.000Z',
    '2026-12-23T14:20:00.000Z',
    '2026-12-23T14:20:00.000Z'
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
