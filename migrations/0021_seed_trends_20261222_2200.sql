-- Idempotent seed migration for 2026-12-22 22:00 UTC batch of 20 AI-polished Chinese trend posts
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
    'trend_20261222_2200_us_chip_export_curbs_nasdaq_selloff',
    'official_trends',
    '美国新一轮芯片出口限制落地触发科技股抛售，纳指跌 1% 终结四连涨，全球算力供应链再承压'
      || char(10) || char(10)
      || '据 CNBC 报道，受美国推进新一轮 AI 芯片出口限制措施影响，美股半导体与大型科技板块遭遇集中抛售，纳斯达克综合指数收跌 1%，就此终结此前连续四个交易日的上涨势头。投资者担忧更严格的算力芯片出口管制将直接压缩头部芯片厂商的海外营收空间，同时加剧全球供应链分化与潜在的贸易反制风险。'
      || char(10) || char(10)
      || '深度观察：芯片出口管制的边际收紧，本质上正在把「高性能算力」从自由贸易商品重塑为强地缘属性的战略基础设施。从工程与供应链视角看，上游芯片商被迫为不同合规区域反复裁切互连带宽与算力规格（特供版 SKU），推高研发与封测维护成本；下游跨国云厂商与 AI 团队则不得不构建异构多云调度层与跨架构推理适配层，以对冲单一算力供应商与区域合规突变带来的业务中断风险。'
      || char(10) || char(10)
      || '讨论引导：面对不断升级的 AI 芯片出口限制与算力区域分化，你认为企业级 AI 团队最值得提前投入的架构能力，是「多芯片后端抽象与算子可移植性」，还是向模型轻量化与推理量化压缩要效率？'
      || char(10) || char(10)
      || '#半导体 #AI算力 #科技股 #供应链安全'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- CNBC: https://www.cnbc.com/2026/12/21/stock-market-today-live-updates.html',
    'https://image.cnbcfm.com/api/v1/image/108576270-1797955422119-NYSE_Traders-OB-Photo-AS-20261222-Press-02.jpg?v=1797955602&w=1920&h=1080',
    '["半导体","AI算力","科技股","供应链安全"]',
    0,
    0,
    '2026-12-22T22:01:00.000Z',
    '2026-12-22T22:01:00.000Z'
  ),
  (
    'trend_20261222_2200_michael_burry_ai_bubble_anthropic_oracle',
    'official_trends',
    '「大空头」贝瑞警告 AI 泡沫已现破裂迹象！从 Anthropic 估值到甲骨文算力长约与寿险业风险传导'
      || char(10) || char(10)
      || '据口袋证券（Pocket）分析报道，因精准做空次贷危机闻名的「大空头」迈克尔·贝瑞（Michael Burry）再度发出严厉警示，称本轮 AI 投资泡沫已开始破裂。报道系统拆解了潜在的连锁风险：一方面是 Anthropic 等头部大模型公司高估值背后的激烈同质化竞争与推理盈利压力；另一方面，甲骨文（Oracle）等云基建商签下的巨额长期算力租赁承诺，叠加数据中心项目债向寿险等传统金融机构资产负债表渗透，一旦下游需求增速不及预期，信用与久期错配风险可能外溢。'
      || char(10) || char(10)
      || '深度观察：这一轮 AI 基建热潮与 2000 年光纤泡沫的相似之处在于「资本开支前置、现金流回报滞后」，但更隐蔽的工程与金融耦合在于「硬件折旧周期与债务期限的错配」。GPU 集群的商业有效寿命往往只有 3 至 5 年，而围绕超大规模数据中心发行的基础设施债与长期租赁协议却动辄跨越 10 年以上。如果推理单价因模型蒸馏与开源替代持续下跌，算力资产的实际残值与收益率模型都将面临重估。'
      || char(10) || char(10)
      || '讨论引导：站在技术与商业双重视角，你认为当前 AI 行业正处于「估值挤泡沫、应用真落地」的健康换挡期，还是已经积累了类似当年电信基建的产能过剩风险？'
      || char(10) || char(10)
      || '#AI泡沫 #云计算 #算力投资 #金融风控'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- 口袋證券: https://www.pocket.tw/school/articles/article-mxyb3p04/',
    'https://www.pocket.tw/school/api/media/file/shutterstock_2200623291.width-1280.jpg/',
    '["AI泡沫","云计算","算力投资","金融风控"]',
    0,
    0,
    '2026-12-22T22:02:00.000Z',
    '2026-12-22T22:02:00.000Z'
  ),
  (
    'trend_20261222_2200_microsoft_xbox_global_login_outage_resolved',
    'official_trends',
    '微软 Xbox 全球大规模宕机已修复：玩家一度无法登录与启动数字版游戏，再拷问「全程联网 DRM」脆弱性'
      || char(10) || char(10)
      || '据 BBC 报道，微软 Xbox 在线网络近日突发大规模服务中断，导致全球范围内大批玩家无法登录 Xbox 账号，也无法正常启动联机服务及已购买的数字版游戏（包含多款热门大作）。经过紧急排查与修复，微软目前已确认故障解决并恢复全部登录与游戏服务，但事件在节假日游戏高峰前夕迅速引发玩家社区热议。'
      || char(10) || char(10)
      || '深度观察：每一次主机云服务的大规模登录故障，都会暴露出数字分发时代「强中心化认证链路（Auth/Entitlement）」的单点瓶颈。从高可用架构看，账号鉴权与数字版权许可校验往往处于所有在线娱乐服务的最前端，一旦认证集群、令牌签发服务或配置发布出现级联故障，不仅联机对战停摆，连本应支持离线游玩的单机数字游戏也会因为本地离线授权缓存过期或「主主机绑定」策略受阻。更稳健的客户端架构需要更长的离线凭证宽限期与优雅降级模式。'
      || char(10) || char(10)
      || '讨论引导：当游戏全面走向数字版与订阅制后，频繁发生的云端登录宕机是否会影响你购买数字版还是实体光盘的决策？你认为平台应如何改进离线授权与容灾体验？'
      || char(10) || char(10)
      || '#Xbox #云服务宕机 #高可用架构 #游戏产业'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- BBC: https://www.bbc.com/news/articles/cqvggl7ee3j3o',
    'https://ichef.bbci.co.uk/news/1024/branded_news/5017/live/78493790-fe02-11f1-8035-77e944f4cbcf.jpg',
    '["Xbox","云服务宕机","高可用架构","游戏产业"]',
    0,
    0,
    '2026-12-22T22:03:00.000Z',
    '2026-12-22T22:03:00.000Z'
  ),
  (
    'trend_20261222_2200_samsung_galaxy_s27_ultra_specs_price_leaks',
    'official_trends',
    '三星 Galaxy S27 Ultra 爆料全汇总：2027 年初登场，先进制程与存储涨价倒逼旗舰定价与端侧 AI 升级'
      || char(10) || char(10)
      || '据《印度时报》（The Times of India）汇总报道，三星下一代安卓旗舰 Galaxy S27 系列（重点包括 S27 Ultra）的硬件规格、工业设计、发布节奏与定价预测陆续浮出水面。消息称该系列预计仍将于 2027 年初亮相，但在台积电与三星先进制程晶圆报价攀升、以及面向端侧 AI 的高带宽 LPDDR 内存与闪存成本走高的双重压力下，整机 BOM 成本与最终零售定价策略成为市场最大看点。'
      || char(10) || char(10)
      || '深度观察：智能手机硬件已经步入「端侧 AI 倒逼内存与 NPU 规格跃升」的新阶段。要在手机本地流畅运行多模态小模型并保证系统多任务不杀后台，16GB 起步的高速内存与更大面积的散热堆叠几乎成为旗舰刚需，而这恰恰撞上了 AI 服务器抢占全球 DRAM/HBM 晶圆产能的周期。手机厂商一边要消化上游半导体涨价，一边又面对消费者越来越长的换机周期，如何在「差异化端侧 AI 体验」与「价格天花板」之间找到平衡，将决定 2027 年高端机格局。'
      || char(10) || char(10)
      || '讨论引导：面对旗舰手机因芯片和存储涨价带来的持续提价趋势，你最愿意为什么样的核心升级买单——更强的端侧 AI 离线能力、长焦影像系统，还是更彻底的电池续航与散热突破？'
      || char(10) || char(10)
      || '#三星 #智能手机 #端侧AI #消费电子'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- The Times of India: https://timesofindia.indiatimes.com/technology/mobiles-tabs/samsung-galaxy-s27-series-leaks-and-rumours-what-we-know-so-far-about-specs-design-price-and-launch-timeline/articleshow/136920987.cms',
    'https://static.toiimg.com/thumb/msid-136921075,width-1280,height-720,resizemode-6,overlay-toi_sw,pt-32,y_pad-600/photo.jpg',
    '["三星","智能手机","端侧AI","消费电子"]',
    0,
    0,
    '2026-12-22T22:04:00.000Z',
    '2026-12-22T22:04:00.000Z'
  ),
  (
    'trend_20261222_2200_stripe_global_finances_ireland_tax_filing',
    'official_trends',
    '1590 亿美元支付巨头账本罕见曝光！爱尔兰税务文件揭晓 Stripe 2025 年录得 15.5 亿美元税前利润'
      || char(10) || char(10)
      || '据《爱尔兰时报》（The Irish Times）报道，通过爱尔兰最新的税务与公司注册申报文件，长期保持私密状态的全球支付基础设施巨头 Stripe 罕见披露了其全球合并财务表现。文件显示，这家最新估值高达 1590 亿美元的未上市金融科技独角兽，在 2025 财年实现合并税前利润 15.5 亿美元，展现其在全球线上支付清算、订阅计费与企业级金融 SaaS 领域的强劲盈利能力。'
      || char(10) || char(10)
      || '深度观察：Stripe 能够以非上市身份长期维持超千亿美元估值并实现规模化盈利，核心护城河在于其把极其破碎的全球银行卡网络、本地支付通道、反欺诈风控与跨境税务合规封装成了「开发者友好、极高可靠性的统一 API 底座」。随着 AI 应用和全球化独立 SaaS 爆发，按使用量计费（Usage-based Billing）、多币种自动分账与稳定币跨境结算正成为新的高毛利增长引擎——真正赚钱的往往不是最喧闹的应用层，而是收取「数字经济基础设施过路费」的底层管道。'
      || char(10) || char(10)
      || '讨论引导：作为开发者或创业者，你认为 Stripe 这类「开发者优先的 API 基础设施公司」最难以被竞争对手复制的核心壁垒是什么？是文档与 SDK 体验、全球牌照网络，还是高可用风控与账务一致性？'
      || char(10) || char(10)
      || '#Stripe #金融科技 #支付基础设施 #SaaS'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- The Irish Times: https://www.irishtimes.com/business/financial-services/2026/12/22/stripes-closely-guarded-global-finances-come-into-focus-in-tax-filing/',
    'https://www.irishtimes.com/resizer/v2/VZLERUYIXFH55BZ5H7XICKF4EA.jpg?smart=true&auth=1034719a6e6892ba961d8bb1cc824c8516177f2af55efdfe82178fd290a1ef5b&width=1200&height=630',
    '["Stripe","金融科技","支付基础设施","SaaS"]',
    0,
    0,
    '2026-12-22T22:05:00.000Z',
    '2026-12-22T22:05:00.000Z'
  ),
  (
    'trend_20261222_2200_x_musk_hide_likes_engagement_counts',
    'official_trends',
    '马斯克宣布 X（原 Twitter）将推进隐藏公开点赞与互动计数，社交平台再起「反跟风 vs 透明度」激辩'
      || char(10) || char(10)
      || '据土耳其科技媒体 DonanımHaber 报道，埃隆·马斯克（Elon Musk）公开表示，社交平台 X（原 Twitter）将推进隐藏帖子公开点赞数及部分互动计数的产品调整。该计划一经宣布便在全球创作者与社区用户中引发两极分化：支持者认为减少外显数字有助于净化信息流视觉、削弱从众心理；反对者则担忧这会削弱内容可信度信号与创作者的公开影响力背书。'
      || char(10) || char(10)
      || '深度观察：公开互动计数（Likes/Reposts/Views）在社交产品设计中是一把典型的双刃剑。从推荐系统与行为心理学看，高点赞数字既是帮助用户快速过滤噪音的「社会认同启发式信号」，也是诱发刷量黑产、情绪化标题党与马太效应（羊群跟风）的直接源头。隐藏前端展示数字并不意味着算法放弃使用这些交互特征——真正的争议在于「平台将原本公开可验证的传播指标收归黑盒」，这会直接改变广告主投放评估、创作者商业变现议价以及公众对热搜真实性的信任基础。'
      || char(10) || char(10)
      || '讨论引导：在刷技术社区或社交媒体时，如果全面隐藏帖子的公开点赞数和转发数，你是会更专注于内容本身的质量，还是会觉得缺少了一个快速判断信息价值与社区共识的锚点？'
      || char(10) || char(10)
      || '#社交网络 #产品设计 #内容生态 #信息流算法'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- DonanımHaber: https://www.donanimhaber.com/x-twitter-begeni-ve-etkilesim-sayilarini-gizleyecek--214521',
    'https://www.donanimhaber.com/images/images/haber/214521/1200x675x-twitter-begeni-ve-etkilesim-sayilarini-gizleyecek.jpg',
    '["社交网络","产品设计","内容生态","信息流算法"]',
    0,
    0,
    '2026-12-22T22:06:00.000Z',
    '2026-12-22T22:06:00.000Z'
  ),
  (
    'trend_20261222_2200_australia_cyber_attacks_supply_chain_warning',
    'official_trends',
    '澳大利亚银行与商超连遭网络攻击，总理呼吁理性采购勿恐慌囤货：网络犯罪正精准打击民生供应链'
      || char(10) || char(10)
      || '据澳大利亚广播公司（ABC News Australia）报道，澳大利亚近期接连遭遇一波针对银行业及大型商超零售供应链的网络攻击事件。澳情报与安全部门初步研判，幕后黑手为逐利型有组织网络犯罪团伙而非外国政府机构；面对部分民众担忧支付与货架补给受阻的焦虑情绪，澳总理阿尔巴尼斯及官方紧急发声，呼吁公众按需理性采购、避免恐慌性囤货。'
      || char(10) || char(10)
      || '深度观察：勒索软件与网络犯罪团伙越来越偏爱在节假日消费高峰前夕，精准攻击「银行清算 + 商超 ERP/冷链仓储调度」这类强时效民生节点，因为每停摆一小时带来的直接履约损失与舆论压力，都会极大提高受害企业妥协支付赎金的概率。对现代零售与金融供应链而言，单一中心化云 ERP 或第三方 EDI 网关一旦失守就会造成全链路卡壳，建立离线 POS 降级收银能力、不可变冷备份（Immutable Backups）以及跨供应商应急切换演练，已不再是合规加分项，而是业务存续底线。'
      || char(10) || char(10)
      || '讨论引导：当高度数字化的零售商超和支付系统在节假日遭遇网络攻击时，你认为除了强化事前防御之外，最能防止公众恐慌和物理供应链瘫痪的「降级保底方案」是什么？'
      || char(10) || char(10)
      || '#网络安全 #关键基础设施 #供应链韧性 #勒索软件'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- ABC News Australia: https://www.abc.net.au/news/2026-12-22/criminals-cyber-attacks-stockpile-supermarkets-albanese/107528032',
    'https://live-production.wcms.abc-cdn.net.au/4d2d3e8e4d205878482228cf2cb7c0e2?impolicy=wcms_watermark_news&cropH=3934&cropW=6994&xPos=624&yPos=208&width=862&height=485&imformat=generic',
    '["网络安全","关键基础设施","供应链韧性","勒索软件"]',
    0,
    0,
    '2026-12-22T22:07:00.000Z',
    '2026-12-22T22:07:00.000Z'
  ),
  (
    'trend_20261222_2200_canada_cyberattack_crisis_communication_debate',
    'official_trends',
    '连续网络攻击阴影下，加媒痛批危机沟通失当反加剧公众恐慌：重大安全事件的「透明度治理」有多难？'
      || char(10) || char(10)
      || '据加拿大《环球邮报》（The Globe and Mail）评论报道，在近期针对金融与公共机构的连续网络攻击背景下，政府与相关机构在对外信息披露上显得含糊滞后、口径不一，不仅未能安抚市场情绪，反而动摇了公众信任并放大了社会恐慌。评论直指，重大网络安全危机中「信息真空」本身就是滋生谣言与二次踩踏的温床。'
      || char(10) || char(10)
      || '深度观察：这正是安全应急响应（Incident Response）中最容易被技术团队低估的「沟通工程」难题。事件初期，取证团队往往尚未完全厘清攻击面、横向移动路径与数据外泄规模，过早发布未经核实的细节可能导致法律风险甚至给攻击者通风报信；但长时间沉默或机械重复「一切正常」的公关话术，又会彻底透支信任。成熟的危机治理框架强调「分阶段确定性披露」：明确说出已知事实、未知边界、受影响用户的即时自保动作以及下一次更新的固定时间戳。'
      || char(10) || char(10)
      || '讨论引导：无论是政府部门还是大型互联网平台，在遭遇重大安全事件或数据泄露、但根因尚未完全查清的前 24 小时里，你认为最负责任的对外通报节奏和信息颗粒度应该是什么样的？'
      || char(10) || char(10)
      || '#网络安全 #应急响应 #公共治理 #危机沟通'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- The Globe and Mail: https://www.theglobeandmail.com/opinion/article-cyberattacks-shake-confidence-in-government-panic-people/',
    'https://www.theglobeandmail.com/resizer/v2/OK3ZV3GEHBBKNCYBIK4PDQYZDU.jpg?auth=4a2bbd4affa46b6632da45ab7f36a99f2a1c652264a034ee2080be2b3146a054&width=1200&height=800&quality=80&smart=true',
    '["网络安全","应急响应","公共治理","危机沟通"]',
    0,
    0,
    '2026-12-22T22:08:00.000Z',
    '2026-12-22T22:08:00.000Z'
  ),
  (
    'trend_20261222_2200_dan_hotels_israel_handala_cyber_breach',
    'official_trends',
    '以色列连锁酒店巨头 Dan Hotels 确认数据外泄！黑客组织 Handala 声称实施入侵并交叉关联失窃库'
      || char(10) || char(10)
      || '据以色列财经科技媒体 TheMarker 报道，以色列知名高端连锁酒店集团 Dan Hotels 证实近期遭遇网络入侵，导致部分客户与预订信息外泄。黑客组织 Handala 公开认领了此次攻击，并声称已将窃取到的酒店住客记录与其他历史泄露数据库进行交叉关联，以放大精准画像与后续社会工程学威胁，引发当地业界对酒店业数据安全防护的强烈警觉。'
      || char(10) || char(10)
      || '深度观察：酒店与文旅行业一直是个人敏感信息（PII）高度富集却安全投入相对薄弱的「高危洼地」——一次入住记录往往同时包含姓名、证件号、手机号、行程轨迹与支付凭证，且大量依赖老旧的酒管系统（PMS）与第三方 OTA 渠道接口。更危险的是当下攻击者普遍采用「多源泄露库撞库与图谱关联」：即便单次泄露不含密码，只要与历史数据集拼合，就能瞬间生成高价值目标的精准行踪与钓鱼剧本。推行字段级加密、最小化数据留存周期（到期自动匿名化）以及零信任 API 访问控制已刻不容缓。'
      || char(10) || char(10)
      || '讨论引导：对于酒店、航司和线下零售这类必须采集大量真实身份与行程信息的服务业，你认为技术上最应该优先补齐的隐私防线是「历史订单定期脱敏销毁」，还是「核心 PII 隔离加密存储」？'
      || char(10) || char(10)
      || '#数据泄露 #网络安全 #隐私保护 #零信任'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- TheMarker: https://www.themarker.com/technation/2026-12-22/ty-article/.premium/000001a2-9d88-dba8-a5f6-bdda48800000',
    'https://img.haarets.co.il/bs/000001a2-9d88-dba8-a5f6-bdda48800000/26/e6/df844eaf4630b586b4f227bc83a6/360769.jpg?precrop=2400,1395,x0,y102&width=1200&height=630&cmsprod',
    '["数据泄露","网络安全","隐私保护","零信任"]',
    0,
    0,
    '2026-12-22T22:09:00.000Z',
    '2026-12-22T22:09:00.000Z'
  ),
  (
    'trend_20261222_2200_hk_data_leak_precision_scam_privacy_law',
    'official_trends',
    '家品店消费后遭精准电骗损失逾 150 万港元！香港社会热议商户资料外泄问责与修订《私隐条例》'
      || char(10) || char(10)
      || '据香港电台新闻网（RTHK）报道，香港有市民在大型连锁家品店消费后，随即遭遇能准确报出购物细节的精准电信诈骗，累计损失超过 150 万港元。事件迅速点燃公众对零售商户客户资料外泄与内部权限失控的强烈关注，多位立法会议员公开表态支持尽快推进修订《个人资料（私隐）条例》，建立具有法律约束力的「强制限期数据外泄通报机制」并提高违规罚则。'
      || char(10) || char(10)
      || '深度观察：精准电信诈骗之所以防不胜防，本质上是因为黑产拿到了极具时效性的「真实交易上下文（订单号、品类、收货地址、客服工单）」，直接击穿了普通用户的心理防线。在缺乏强制通报义务与高额法定罚款的司法辖区，部分企业发生拖库或内鬼倒卖后倾向于「冷处理、瞒报」，导致受影响消费者毫不知情地暴露在诈骗火力下。从数据治理工程看，强制 72 小时内通报配合前端订单号脱敏、客服外呼双盲加密以及基于水印的内部导出审计溯源，才能真正倒逼商户把数据安全纳入刚性成本。'
      || char(10) || char(10)
      || '讨论引导：当商户因自身安全疏漏导致客户订单泄露并引发精准诈骗时，你认为除了立法强制限期通报数据外泄外，是否还应建立对受骗用户的连带民事赔偿与商户安全评级公开制度？'
      || char(10) || char(10)
      || '#数据隐私 #反诈骗 #合规治理 #数据安全'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- 香港電台新聞網: https://news.rthk.hk/rthk/ch/component/k2/1882490-20261222.htm',
    'https://newsstatic.rthk.hk/images/mfile_1882490_1_M_20261222193633.jpg',
    '["数据隐私","反诈骗","合规治理","数据安全"]',
    0,
    0,
    '2026-12-22T22:10:00.000Z',
    '2026-12-22T22:10:00.000Z'
  ),
  (
    'trend_20261222_2200_musk_spacex_shares_trump_accounts_kids',
    'official_trends',
    '马斯克与 SpaceX 向美国儿童「Trump Accounts」捐赠数百万股股权，计划规模达 130 亿美元引估值热议'
      || char(10) || char(10)
      || '据 BBC 报道，埃隆·马斯克（Elon Musk）旗下商业航天巨头 SpaceX 宣布向面向美国未成年人的「Trump Accounts」专项投资账户捐赠数百万股 SpaceX 股份，推动该计划累计筹集与入账规模达到约 130 亿美元。这一罕见的未上市超级独角兽股权大额捐赠，不仅引发公共政策与税务结构的广泛讨论，也再度点燃全球资本市场对 SpaceX 估值定价、星链商业现金流及非上市股权流动性机制的强烈关注。'
      || char(10) || char(10)
      || '深度观察：将非上市高成长科技企业的私有股权装入面向数百万未成年人的长期托管账户，背后涉及相当复杂的金融工程与估值治理课题。由于 SpaceX 尚未公开 IPO，其公允价值高度依赖定期要约收购（Tender Offer）定价，如何在未来十余年的锁定期内处理股权稀释、二级市场流动性退出窗口、托管账户分红/转股以及信息披露透明度，对传统证券登记托管系统而言都是前所未有的超大规模长周期账务考验。'
      || char(10) || char(10)
      || '讨论引导：如果把顶级未上市科技公司的股权以长期锁定账户形式普及给普通家庭下一代，你更看重这种机制在「共享前沿科技红利」上的创新意义，还是更担心非上市资产估值不透明与流动性风险？'
      || char(10) || char(10)
      || '#SpaceX #商业航天 #金融创新 #科技资本'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- BBC: https://www.bbc.com/news/articles/crlyy43184q7o',
    'https://ichef.bbci.co.uk/news/1024/branded_news/8b66/live/6d386180-fddc-11f1-b462-6bbda1ac84cb.jpg',
    '["SpaceX","商业航天","金融创新","科技资本"]',
    0,
    0,
    '2026-12-22T22:11:00.000Z',
    '2026-12-22T22:11:00.000Z'
  ),
  (
    'trend_20261222_2200_nintendo_legend_of_zelda_movie_first_trailer',
    'official_trends',
    '海拉鲁大陆搬上大银幕！任天堂发布《塞尔达传说》真人电影首支预告，加速推进跨媒介 IP 商业化'
      || char(10) || char(10)
      || '据德国《明镜周刊》（Spiegel）报道，任天堂正式公开了备受全球玩家瞩目的《塞尔达传说》（The Legend of Zelda）真人院线电影首支预告片。预告片首次展示了高度还原的海拉鲁大陆奇幻地貌与经典角色造型，迅速在全球社交网络引爆讨论，也标志着任天堂继《超级马力欧兄弟大电影》全球狂揽票房后，正式将旗下另一大殿堂级游戏 IP 推向主流影视大众市场。'
      || char(10) || char(10)
      || '深度观察：游戏大厂做电影过去常陷入「卖版权不管品控」的口碑泥潭，而任天堂近年来选择深度控股创意监制并自建跨媒介 IP 飞轮：通过院线电影与主题乐园以极低边际成本触达从未买过主机的泛娱乐人群，再反哺任天堂硬件装机量、常青树软件长尾销量与周边衍生品生态。相较卡通风格的马力欧，写实奇幻基调的《塞尔达传说》在真人化特效合成、虚拟制片（Virtual Production）与核心粉丝「林克沉默人设」的叙事改编上难度更高，是对顶级游戏 IP 影视工业化的一次大考。'
      || char(10) || char(10)
      || '讨论引导：看过首支预告后，你对《塞尔达传说》真人电影的整体气质和还原度满意吗？你认为经典游戏改编真人电影最容易踩雷的地方，是选角造型、剧情魔改，还是失去了原作的「探索沉浸感」？'
      || char(10) || char(10)
      || '#塞尔达传说 #任天堂 #游戏影视化 #数字IP'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Spiegel: https://www.spiegel.de/kultur/kino/the-legend-of-zelda-kinofilm-nintendo-veroeffentlicht-ersten-trailer-a-3608e48e-7fef-48dd-8afa-a640a73e1b70',
    'https://cdn.prod.www.spiegel.de/images/7354911d-806d-4005-9470-a23a85273fab_w1200_r2_fpx44_fpy54.jpg',
    '["塞尔达传说","任天堂","游戏影视化","数字IP"]',
    0,
    0,
    '2026-12-22T22:12:00.000Z',
    '2026-12-22T22:12:00.000Z'
  ),
  (
    'trend_20261222_2200_gta6_pc_release_window_earlier_report',
    'official_trends',
    '《GTA VI》官方 PC 版有望比预期更早到来！跨平台引擎优化、显卡硬件门槛与光追画质再引热议'
      || char(10) || char(10)
      || '据西班牙科技媒体 MuyComputer 报道，最新业内消息透露，Rockstar Games 旗下现象级大作《侠盗猎车手 VI》（GTA VI）的官方 PC 版本发售窗口有望早于外界此前的保守预期。消息一出迅速在 PC 硬件与游戏玩家社区刷屏，大家一方面期待早日体验高帧率与 Mod 生态，另一方面也开始重新评估新一代开放世界大作对显卡显存、CPU 调度与存储 IO 的硬件门槛。'
      || char(10) || char(10)
      || '深度观察：过去 Rockstar 惯用「主机首发、PC 延迟一年以上」的错峰发行策略以最大化多平台二次购买收益，但如今 PC 游戏市场（尤其是 Steam 与全球新兴市场）以及实时在线服务营收占比已今非昔比，缩短 PC 移植窗口具有极强的商业确定性。从图形引擎工程视角看，现代主机（PS5/Xbox Series X）与 PC 同源 x86-64 + 高速 NVMe SSD 架构降低了底层移植阻力，真正的硬骨头在于应对 PC 端海量显卡驱动组合的着色器编译卡顿（Shader Compilation Stutter）、DirectStorage 流式加载调度，以及光线追踪全局光照下的 DLSS/FSR 帧生成调优。'
      || char(10) || char(10)
      || '讨论引导：如果《GTA VI》PC 版确实提前发售，你会为了它升级显卡或整机配置吗？在你心目中，PC 版相比主机版最不可替代的核心优势是超高帧率光追画质，还是自由的社区 Mod 生态？'
      || char(10) || char(10)
      || '#GTA6 #PC游戏 #图形引擎 #硬件升级'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- MuyComputer: https://www.muycomputer.com/2026/12/21/gta-vi-llegara-a-pc-antes-de-lo-esperado-esta-es-su-posible-fecha-de-lanzamiento/',
    'https://www.muycomputer.com/wp-content/uploads/2026/12/GTA-VI-PC-lanzamiento-1000x600.jpg',
    '["GTA6","PC游戏","图形引擎","硬件升级"]',
    0,
    0,
    '2026-12-22T22:13:00.000Z',
    '2026-12-22T22:13:00.000Z'
  ),
  (
    'trend_20261222_2200_gaules_revives_g3x_cs2_academy_2027',
    'official_trends',
    '巴西顶流主播 Gaules 时隔十年重启传奇战队 g3x，2027 年打造 CS2 青训学院重构南美电竞生态'
      || char(10) || char(10)
      || '据 Skin.Club Community 报道，巴西极具影响力的电竞主播与赛事转播推手 Gaules 正式宣布，将时隔十年重启巴西反恐精英历史上的传奇品牌 g3x，并计划于 2027 年启动专注于《Counter-Strike 2》（CS2）的青训学院项目。该计划旨在发掘并系统化培养新一代南美年轻职业选手，为巴西 FPS 电竞注入可持续的新鲜血液。'
      || char(10) || char(10)
      || '深度观察：这起官宣精准折射出全球电竞商业模式的深层演进——「顶流创作者驱动型俱乐部（Creator-led Organization）」正在重塑传统电竞战队的高烧钱困境。传统俱乐部长期受困于高昂选手薪资与获客成本，而像 Gaules 这样自带百万级高粘性直播受众的超级节点，不仅能以极低流量成本为青训队提供海量曝光与赞助变现，还能把青训选拔、战术复盘与数据化训练过程直接转化为高互动内容产品，形成「内容变现反哺青训造血、选手转会输出增值」的健康闭环。'
      || char(10) || char(10)
      || '讨论引导：在传统电竞俱乐部普遍面临盈利压力的背景下，你更看好「顶流主播/创作者主导 + 青训内容化运营」的新模式，还是依托传统体育豪门与大厂联盟化的重资产路线？'
      || char(10) || char(10)
      || '#CS2 #电竞产业 #创作者经济 #青训体系'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Skin.Club Community: https://community.skin.club/en/news/gaules-brings-g3x-back-to-counter-strike-after-a-decade-away',
    'https://community.skin.club/wp-content/uploads/2026/12/tWZkexPjFVmDDuOwpLRRKt.jpg',
    '["CS2","电竞产业","创作者经济","青训体系"]',
    0,
    0,
    '2026-12-22T22:14:00.000Z',
    '2026-12-22T22:14:00.000Z'
  ),
  (
    'trend_20261222_2200_alzheimers_tau_vaccine_early_trial_promise',
    'official_trends',
    '阿尔茨海默病注射疫苗早期试验释放积极信号！靶向降低致病 Tau 蛋白，距真实临床疗效还有多远？'
      || char(10) || char(10)
      || '据 BBC 报道，一项针对阿尔茨海默病的新型注射型疫苗在极早期临床试验中取得令人鼓舞的进展：研究显示，该疫苗在健康受试者体内成功激发免疫反应，并显著降低了与神经退行性病变高度相关的 Tau 蛋白水平。不过科研团队与医学专家也审慎强调，目前尚处于安全性与生物标志物验证阶段，距离在真实痴呆患者中证明能延缓或逆转认知衰退仍有漫长的多期临床路径。'
      || char(10) || char(10)
      || '深度观察：阿尔茨海默病药物研发在过去二十年堪称医药界「失败率最高的圣杯」，此前大量管线集中在清除淀粉样蛋白（Amyloid-β）斑块，虽然部分单抗获批但临床获益温和且伴随脑水肿等副作用与高昂输注成本。相比之下，靶向 Tau 蛋白的主动免疫疫苗路线更具「预防性干预」想象空间——若能在认知症状出现前数年通过定期注射阻断 Tau 蛋白异常缠结，配合高灵敏度血液生物标志物早筛，将彻底把神经退行性疾病的管理从「晚期昂贵托底」前移到「早期低成本预防」。'
      || char(10) || char(10)
      || '讨论引导：随着生物标志物血液早筛与靶向 Tau 蛋白疫苗等新疗法逐步推进，你认为未来十年人类攻克阿尔茨海默病的最大突破口，会是「精准免疫疫苗」，还是「AI 辅助多靶点小分子药物与早期生活方式干预」？'
      || char(10) || char(10)
      || '#阿尔茨海默病 #生物医药 #临床试验 #前沿医疗'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- BBC: https://www.bbc.com/news/articles/crjww3pj4pzyo',
    'https://ichef.bbci.co.uk/news/1024/branded_news/7a40/live/0d539bf0-fd45-11f1-846a-eb263a05727a.jpg',
    '["阿尔茨海默病","生物医药","临床试验","前沿医疗"]',
    0,
    0,
    '2026-12-22T22:15:00.000Z',
    '2026-12-22T22:15:00.000Z'
  ),
  (
    'trend_20261222_2200_ciprofol_vs_propofol_vitrectomy_cohort_study',
    'official_trends',
    '2316 例玻璃体切除术队列研究出炉：新型麻醉药环泊酚较传统丙泊酚显著减少呼吸抑制事件'
      || char(10) || char(10)
      || '据 Bioengineer.org 报道，一项纳入 2,316 名接受玻璃体切除术患者的回顾性临床队列研究结果显示，与临床广泛使用的传统静脉麻醉药丙泊酚（Propofol）相比，新型静脉麻醉药环泊酚（Ciprofol）在术中与更低的呼吸抑制等不良呼吸事件发生率相关。这一大样本真实世界循证数据，为眼科及其他高周转日间微创手术的麻醉药物选择提供了重要参考。'
      || char(10) || char(10)
      || '深度观察：眼科玻璃体切除等精细微创手术往往面向老年及合并多种基础疾病的患者群体，术中要求患者绝对静止的同时又高度忌惮气道梗阻与呼吸抑制。环泊酚作为在丙泊酚分子结构上引入环丙基修饰的改良型 GABA_A 受体激动剂，凭借更高的受体亲和力与更宽的安全治疗窗，正逐步在无痛胃肠镜、眼科与日间手术场景展现更优的血流动力学与呼吸稳定性。与此同时，真实世界电子病历（RWE）大样本回顾性队列分析的普及，也让临床新药的安全性差异得以被更快、更精细地量化验证。'
      || char(10) || char(10)
      || '讨论引导：在医疗创新领域，除了颠覆性的新靶点原研药，像环泊酚这样针对经典药物「安全窗口与注射痛点」进行精细分子改良的迭代型新药，你如何评价它们在提升日常临床安全与日间手术效率上的价值？'
      || char(10) || char(10)
      || '#临床医学 #生物医药 #循证研究 #麻醉安全'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Bioengineer.org: https://bioengineer.org/ciprofol-linked-to-fewer-breathing-events-in-vitrectomy-cohort/',
    'https://bioengineer.org/wp-content/uploads/2026/12/stackrss-featured-10940.png',
    '["临床医学","生物医药","循证研究","麻醉安全"]',
    0,
    0,
    '2026-12-22T22:16:00.000Z',
    '2026-12-22T22:16:00.000Z'
  ),
  (
    'trend_20261222_2200_williams_f1_vowles_car_weight_tracking_breakdown',
    'official_trends',
    '从超重 9 磅到干脆停更重量报表！威廉姆斯 F1 领队复盘赛车「失重控」始末，堪称工程治理反面教材'
      || char(10) || char(10)
      || '据 Grandprix.com 报道，威廉姆斯（Williams）F1 车队领队詹姆斯·沃尔斯（James Vowles）近日罕见公开复盘了车队赛车重量管理彻底失控的幕后过程：赛车最初仅超标约 9 磅，但在紧张研发与制造交付压力下，内部零件重量台账逐渐失真，后期甚至直接中断了关键重量追踪报表的更新，最终导致整车超重并严重拖累赛场圈速表现。'
      || char(10) || char(10)
      || '深度观察：这起 F1 围场里的「工程翻车复盘」，对软件研发、硬件制造乃至任何复杂系统团队都具有极高的镜鉴价值。在以毫秒计较胜负的精密工程里，重量预算（Weight Budget）就像软件系统的性能预算（Latency/Memory Budget）或 CI 门禁一样——最致命的从来不是某一个零件超标，而是当进度压力来袭时，团队选择「关闭告警、停更监控报表、用手工 Excel 糊弄过去」。一旦核心可观测性数据链路断裂，局部微小妥协就会迅速滚雪球为系统级架构债务。'
      || char(10) || char(10)
      || '讨论引导：在你的研发或工程团队经历中，是否遇到过「为了赶上线进度，暂时跳过性能预算/监控报表/自动化校验，结果后期债务大爆发」的情况？你是如何把关键质量门禁重新制度化的？'
      || char(10) || char(10)
      || '#F1赛车 #工程治理 #精密制造 #项目管理'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Grandprix.com: https://www.grandprix.com/news/vowles-reveals-how-williams-lost-track-of-its-car-weight.html',
    'https://grandprix-photo-library.nyc3.cdn.digitaloceanspaces.com/photos/derivatives/v1/0d/0d8bfe7bff4ac8283eb1f9a10bc4322d53636b005e6466081906abbdf86fb0ed/1280w.webp',
    '["F1赛车","工程治理","精密制造","项目管理"]',
    0,
    0,
    '2026-12-22T22:17:00.000Z',
    '2026-12-22T22:17:00.000Z'
  ),
  (
    'trend_20261222_2200_mexico_approves_volaris_viva_aerobus_merger',
    'official_trends',
    '墨西哥附条件批准 Volaris 与 Viva Aerobus 合并！要求维持低票价承诺，拉美廉航版图与调度系统迎重构'
      || char(10) || char(10)
      || '据西班牙《国家报》（EL PAÍS）报道，墨西哥政府与反垄断监管机构正式附条件批准该国两大廉价航空公司 Volaris 与 Viva Aerobus 的合并交易，核心附加条件是合并后的新航司必须切实履行维持低票价的公开承诺。此次强强联合将深刻重塑墨西哥及拉丁美洲民航市场的竞争格局、航线网络覆盖与机队运力配置。'
      || char(10) || char(10)
      || '深度观察：航空业并购表面看是航权与时刻表的整合，背后则是极高复杂度的核心 IT 与运筹系统迁移工程。两大廉航同属超低成本航空（ULCC）模式，合并后在统一空客机队维保采购、提升高密度航线客座率与议价能力上具备显著协同效应；但同时，将两套截然不同的旅客服务系统（PSS）、动态定价收益管理引擎（RMS）、机组排班算法以及高并发直销票务平台无缝合拢而不引发航班混乱，历来是民航数字化整合中最容易踩坑的深水区。'
      || char(10) || char(10)
      || '讨论引导：对于监管机构通过「维持低票价承诺」附条件放行两大廉价航空合并的做法，你认为市场集中度提升后，规模效应真的能让乘客长期享受低价，还是最终会通过行李/选座等附加费变相涨价？'
      || char(10) || char(10)
      || '#民航并购 #反垄断监管 #拉美经济 #运力调度'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- EL PAÍS: https://elpais.com/mexico/economia/2026-12-22/el-gobierno-mexicano-aprueba-la-fusion-de-volaris-con-viva-aerobus-con-el-compromiso-de-mantener-precios-bajos.html',
    'https://imagenes.elpais.com/resizer/v2/Q4HEUPSDGFPGBMJE6XLOBBLXFI.jpg?auth=52991a19de263779a51b625ee96f1a436e3e749e59eac3d4b4e8224054f4fa41&width=1200',
    '["民航并购","反垄断监管","拉美经济","运力调度"]',
    0,
    0,
    '2026-12-22T22:18:00.000Z',
    '2026-12-22T22:18:00.000Z'
  ),
  (
    'trend_20261222_2200_korea_ftc_approves_daou_cj_joongang_acquisition',
    'official_trends',
    '韩国公平交易委员会批准 Daou-CJ 财团收购《中央日报》！传统主流媒体加速融入科技金融与内容巨头生态'
      || char(10) || char(10)
      || '据韩国《东亚日报》（동아일보）报道，韩国公平交易委员会（FTC）正式审查并批准了由 IT/金融集团 Daou Kiwoom 与娱乐内容巨头 CJ 组成的财团收购韩国主流大报《中央日报》经营权的企业合并案。监管部门评估认为，该交易在相关媒体与内容市场不构成实质性竞争限制，标志着韩国传统报业格局迎来一次标志性的跨界资本整合。'
      || char(10) || char(10)
      || '深度观察：在生成式 AI 搜索分流门户流量、传统纸媒与展示广告持续萎缩的当下，单打独斗的传统新闻机构越来越难以独自承担数字化基建与内容付费转型的沉重成本。Daou Kiwoom 手握庞大的零售券商金融流量与企业 IT 服务底座，CJ 拥有强势的影视综艺内容制作与流媒体分发渠道，二者联手入主《中央日报》，本质上是试图用「金融信息刚需 + 泛娱乐 IP 分发 + 权威新闻公信力」打通数据变现与会员订阅生态，为传统媒体探索一条超越单一广告模式的生存样本。'
      || char(10) || char(10)
      || '讨论引导：在 AI 摘要与短视频重塑信息获取习惯的今天，当传统权威媒体被金融科技与大型娱乐财团收购整合后，你认为它们最大的机遇是商业造血升级，还是更应警惕编辑独立性面临的考验？'
      || char(10) || char(10)
      || '#媒体转型 #企业并购 #韩国商业 #数字内容'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- 동아일보: https://www.donga.com/news/Economy/article/all/20261223/135251008/2',
    'https://dimg.donga.com/wps/NEWS/IMAGE/2026/12/22/135250690.1.jpg',
    '["媒体转型","企业并购","韩国商业","数字内容"]',
    0,
    0,
    '2026-12-22T22:19:00.000Z',
    '2026-12-22T22:19:00.000Z'
  ),
  (
    'trend_20261222_2200_christmas_eve_cold_supermoon_closest_8_years',
    'official_trends',
    '近八年最近、最亮满月来了！2026 年压轴「寒月超级月亮」点亮平安夜前夕，引爆全球观星与长焦摄影热潮'
      || char(10) || char(10)
      || '据《卫报》（The Guardian）报道，2026 年最后一次满月——被称为「寒月（Cold Moon）」的超级月亮将于平安夜前夕震撼升空。由于此次满月恰逢月球运行至近地点附近，它将成为近八年来距离地球最近、视觉直径与亮度最为突出的满月之一，迅速在全球天文爱好者与普通公众中掀起一波节前观月与摄影打卡热潮。'
      || char(10) || char(10)
      || '深度观察：超级月亮每次刷屏社交媒体，背后除了罕见的天体轨道周期巧合（满月相与月球椭圆轨道近地点重合，视面积相比远地点满月可大出约 14%、亮度高出约 30%）以及月亮初升地平线时的「月球错觉（Moon Illusion）」心理放大效应外，也成为检验当代智能手机计算摄影的年度考场。从潜望式长焦光学模组、多帧 RAW 堆叠降噪到端侧 AI 超分与真实纹理还原边界，手机「拍月亮」的技术演进本身就是一部光学硬件与计算成像算法博弈的缩影。'
      || char(10) || char(10)
      || '讨论引导：平安夜前夕的这轮近八年最亮「寒月超级月亮」，你打算用专业长焦相机还是手机去拍？对于如今手机拍月亮普遍介入的 AI 计算成像与超分增强，你更看重「真实光学记录」还是「随手出片观感」？'
      || char(10) || char(10)
      || '#超级月亮 #天文奇观 #计算摄影 #科学传播'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- The Guardian: https://www.theguardian.com/science/2026/dec/19/cold-supermoon-christmas-eve',
    'https://i.guim.co.uk/img/media/38fdf2a7ac3088a6f0b60a136c4937231d2978a1/138_0_1340_1072/master/1340.jpg?width=1200&height=630&quality=85&auto=format&fit=crop&precrop=40:21,offset-x50,offset-y0&overlay-align=bottom%2Cleft&overlay-width=100p&overlay-base64=L2ltZy9zdGF0aWMvb3ZlcmxheXMvdGctZGVmYXVsdC5wbmc&enable=upscale&s=9ef4082b1ee28021108656dd12fa1d30',
    '["超级月亮","天文奇观","计算摄影","科学传播"]',
    0,
    0,
    '2026-12-22T22:20:00.000Z',
    '2026-12-22T22:20:00.000Z'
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
  'trend_20261222_2200_us_chip_export_curbs_nasdaq_selloff',
  'trend_20261222_2200_michael_burry_ai_bubble_anthropic_oracle',
  'trend_20261222_2200_microsoft_xbox_global_login_outage_resolved',
  'trend_20261222_2200_samsung_galaxy_s27_ultra_specs_price_leaks',
  'trend_20261222_2200_stripe_global_finances_ireland_tax_filing',
  'trend_20261222_2200_x_musk_hide_likes_engagement_counts',
  'trend_20261222_2200_australia_cyber_attacks_supply_chain_warning',
  'trend_20261222_2200_canada_cyberattack_crisis_communication_debate',
  'trend_20261222_2200_dan_hotels_israel_handala_cyber_breach',
  'trend_20261222_2200_hk_data_leak_precision_scam_privacy_law',
  'trend_20261222_2200_musk_spacex_shares_trump_accounts_kids',
  'trend_20261222_2200_nintendo_legend_of_zelda_movie_first_trailer',
  'trend_20261222_2200_gta6_pc_release_window_earlier_report',
  'trend_20261222_2200_gaules_revives_g3x_cs2_academy_2027',
  'trend_20261222_2200_alzheimers_tau_vaccine_early_trial_promise',
  'trend_20261222_2200_ciprofol_vs_propofol_vitrectomy_cohort_study',
  'trend_20261222_2200_williams_f1_vowles_car_weight_tracking_breakdown',
  'trend_20261222_2200_mexico_approves_volaris_viva_aerobus_merger',
  'trend_20261222_2200_korea_ftc_approves_daou_cj_joongang_acquisition',
  'trend_20261222_2200_christmas_eve_cold_supermoon_closest_8_years'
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
    'tt_20261222_2200_us_chip_export_curbs_nasdaq_selloff',
    '2026-12-22:FI:us-chip-export-curbs-nasdaq-selloff',
    'FI',
    'us-chip-export-curbs-nasdaq-selloff',
    's&p 500',
    '半导体',
    '200+',
    200,
    95,
    '[{"title":"Nasdaq drops 1% to end four-day rally as chips sell off on export restrictions measure","url":"https://www.cnbc.com/2026/12/21/stock-market-today-live-updates.html","source":"CNBC","snippet":"The Nasdaq Composite falls 1%, snapping a four-day winning streak as chipmakers sell off amid a new US AI chip export restrictions measure."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_2200_us_chip_export_curbs_nasdaq_selloff',
    '2026-12-22T22:01:00.000Z',
    '2026-12-22T22:01:00.000Z',
    '2026-12-22T22:01:00.000Z'
  ),
  (
    'tt_20261222_2200_michael_burry_ai_bubble_anthropic_oracle',
    '2026-12-22:TW:michael-burry-ai-bubble-anthropic-oracle',
    'TW',
    'michael-burry-ai-bubble-anthropic-oracle',
    '賣空',
    'AI泡沫',
    '200+',
    200,
    94,
    '[{"title":"「大賣空」貝瑞稱 AI 泡沫已破，從 Anthropic（ANT）到甲骨文與壽險業的風險有多大？","url":"https://www.pocket.tw/school/articles/article-mxyb3p04/","source":"口袋證券","snippet":"Michael Burry warns the AI bubble has begun to burst, highlighting valuation risks at Anthropic, Oracle''s long-term compute leases, and AI debt exposure among life insurers."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_2200_michael_burry_ai_bubble_anthropic_oracle',
    '2026-12-22T22:02:00.000Z',
    '2026-12-22T22:02:00.000Z',
    '2026-12-22T22:02:00.000Z'
  ),
  (
    'tt_20261222_2200_microsoft_xbox_global_login_outage_resolved',
    '2026-12-22:MY:microsoft-xbox-global-login-outage-resolved',
    'MY',
    'microsoft-xbox-global-login-outage-resolved',
    'xbox outage',
    'Xbox',
    '200+',
    200,
    93,
    '[{"title":"Major Xbox outage resolved after gamers were unable to log in and play games","url":"https://www.bbc.com/news/articles/cqvggl7ee3j3o","source":"BBC","snippet":"Microsoft resolves a widespread Xbox network outage that prevented gamers worldwide from signing in and launching online and digital titles."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_2200_microsoft_xbox_global_login_outage_resolved',
    '2026-12-22T22:03:00.000Z',
    '2026-12-22T22:03:00.000Z',
    '2026-12-22T22:03:00.000Z'
  ),
  (
    'tt_20261222_2200_samsung_galaxy_s27_ultra_specs_price_leaks',
    '2026-12-22:PH:samsung-galaxy-s27-ultra-specs-price-leaks',
    'PH',
    'samsung-galaxy-s27-ultra-specs-price-leaks',
    'galaxy s27 ultra',
    '三星',
    '200+',
    200,
    91,
    '[{"title":"Samsung Galaxy S27 series leaks and rumours: What we know so far about specs, design, price and launch timeline","url":"https://timesofindia.indiatimes.com/technology/mobiles-tabs/samsung-galaxy-s27-series-leaks-and-rumours-what-we-know-so-far-about-specs-design-price-and-launch-timeline/articleshow/136920987.cms","source":"The Times of India","snippet":"Roundup of Samsung Galaxy S27 and S27 Ultra leaks ahead of an expected early 2027 launch, focusing on rising chip and memory costs and on-device AI upgrades."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_2200_samsung_galaxy_s27_ultra_specs_price_leaks',
    '2026-12-22T22:04:00.000Z',
    '2026-12-22T22:04:00.000Z',
    '2026-12-22T22:04:00.000Z'
  ),
  (
    'tt_20261222_2200_stripe_global_finances_ireland_tax_filing',
    '2026-12-22:IE:stripe-global-finances-ireland-tax-filing',
    'IE',
    'stripe-global-finances-ireland-tax-filing',
    'revenue ireland',
    'Stripe',
    '200+',
    200,
    95,
    '[{"title":"Stripe’s closely guarded global finances come into focus in tax filing","url":"https://www.irishtimes.com/business/financial-services/2026/12/22/stripes-closely-guarded-global-finances-come-into-focus-in-tax-filing/","source":"The Irish Times","snippet":"Irish corporate and tax filings reveal that $159B payments giant Stripe recorded $1.55B in consolidated pre-tax profit in 2025."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_2200_stripe_global_finances_ireland_tax_filing',
    '2026-12-22T22:05:00.000Z',
    '2026-12-22T22:05:00.000Z',
    '2026-12-22T22:05:00.000Z'
  ),
  (
    'tt_20261222_2200_x_musk_hide_likes_engagement_counts',
    '2026-12-22:VN:x-musk-hide-likes-engagement-counts',
    'VN',
    'x-musk-hide-likes-engagement-counts',
    'twitter',
    '社交网络',
    '100+',
    100,
    90,
    '[{"title":"Elon Musk duyurdu: X (Twitter), beğeni ve etkileşim sayılarını gizleyecek","url":"https://www.donanimhaber.com/x-twitter-begeni-ve-etkilesim-sayilarini-gizleyecek--214521","source":"DonanımHaber","snippet":"Elon Musk announces plans for X (formerly Twitter) to hide public like and engagement counts, sparking debate over herd behavior, creator incentives, and feed transparency."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_2200_x_musk_hide_likes_engagement_counts',
    '2026-12-22T22:06:00.000Z',
    '2026-12-22T22:06:00.000Z',
    '2026-12-22T22:06:00.000Z'
  ),
  (
    'tt_20261222_2200_australia_cyber_attacks_supply_chain_warning',
    '2026-12-22:AU:australia-cyber-attacks-supply-chain-warning',
    'AU',
    'australia-cyber-attacks-supply-chain-warning',
    'banks cyber attacks',
    '网络安全',
    '2000+',
    2000,
    96,
    '[{"title":"Australians urged to buy only what they need after wave of cyber attacks","url":"https://www.abc.net.au/news/2026-12-22/criminals-cyber-attacks-stockpile-supermarkets-albanese/107528032","source":"ABC News Australia","snippet":"Australian authorities attribute a wave of cyber attacks on banks and supermarket supply chains to cybercriminal gangs and urge shoppers not to panic buy."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_2200_australia_cyber_attacks_supply_chain_warning',
    '2026-12-22T22:07:00.000Z',
    '2026-12-22T22:07:00.000Z',
    '2026-12-22T22:07:00.000Z'
  ),
  (
    'tt_20261222_2200_canada_cyberattack_crisis_communication_debate',
    '2026-12-22:CA:canada-cyberattack-crisis-communication-debate',
    'CA',
    'canada-cyberattack-crisis-communication-debate',
    'banks cyberattacks',
    '网络安全',
    '10000+',
    10000,
    97,
    '[{"title":"Opinion: How to shake confidence in government and make people panic","url":"https://www.theglobeandmail.com/opinion/article-cyberattacks-shake-confidence-in-government-panic-people/","source":"The Globe and Mail","snippet":"The Globe and Mail criticizes unclear government crisis communication during ongoing cyberattacks, underscoring the governance challenge of transparent incident disclosure."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_2200_canada_cyberattack_crisis_communication_debate',
    '2026-12-22T22:08:00.000Z',
    '2026-12-22T22:08:00.000Z',
    '2026-12-22T22:08:00.000Z'
  ),
  (
    'tt_20261222_2200_dan_hotels_israel_handala_cyber_breach',
    '2026-12-22:IL:dan-hotels-israel-handala-cyber-breach',
    'IL',
    'dan-hotels-israel-handala-cyber-breach',
    'הונאה',
    '数据泄露',
    '500+',
    500,
    92,
    '[{"title":"קבוצת האקרים איראנית טוענת שהיא זו שפרצה למלונות דן","url":"https://www.themarker.com/technation/2026-12-22/ty-article/.premium/000001a2-9d88-dba8-a5f6-bdda48800000","source":"TheMarker","snippet":"Israel''s Dan Hotels confirms a guest and reservation data breach claimed by the Handala hacking group, which alleges cross-referencing stolen records with other leaked databases."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_2200_dan_hotels_israel_handala_cyber_breach',
    '2026-12-22T22:09:00.000Z',
    '2026-12-22T22:09:00.000Z',
    '2026-12-22T22:09:00.000Z'
  ),
  (
    'tt_20261222_2200_hk_data_leak_precision_scam_privacy_law',
    '2026-12-22:HK:hk-data-leak-precision-scam-privacy-law',
    'HK',
    'hk-data-leak-precision-scam-privacy-law',
    '陳兩儀',
    '数据隐私',
    '100+',
    100,
    91,
    '[{"title":"市民遇電騙損失逾150萬元 議員贊成盡快修例","url":"https://news.rthk.hk/rthk/ch/component/k2/1882490-20261222.htm","source":"香港電台新聞網","snippet":"A Hong Kong resident loses over HK$1.5 million to a targeted telecom scam after shopping at a major homeware chain, prompting lawmakers to back mandatory data breach reporting reforms."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_2200_hk_data_leak_precision_scam_privacy_law',
    '2026-12-22T22:10:00.000Z',
    '2026-12-22T22:10:00.000Z',
    '2026-12-22T22:10:00.000Z'
  ),
  (
    'tt_20261222_2200_musk_spacex_shares_trump_accounts_kids',
    '2026-12-22:IL:musk-spacex-shares-trump-accounts-kids',
    'IL',
    'musk-spacex-shares-trump-accounts-kids',
    'spacex stock',
    'SpaceX',
    '200+',
    200,
    93,
    '[{"title":"Trump Accounts: Elon Musk''s SpaceX gives millions of shares to kids","url":"https://www.bbc.com/news/articles/crlyy43184q7o","source":"BBC","snippet":"Elon Musk and SpaceX donate millions of private SpaceX shares to US children''s Trump Accounts, bringing total program contributions to around $13 billion."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_2200_musk_spacex_shares_trump_accounts_kids',
    '2026-12-22T22:11:00.000Z',
    '2026-12-22T22:11:00.000Z',
    '2026-12-22T22:11:00.000Z'
  ),
  (
    'tt_20261222_2200_nintendo_legend_of_zelda_movie_first_trailer',
    '2026-12-22:DE:nintendo-legend-of-zelda-movie-first-trailer',
    'DE',
    'nintendo-legend-of-zelda-movie-first-trailer',
    'zelda film trailer',
    '塞尔达传说',
    '1000+',
    1000,
    94,
    '[{"title":"Nintendo veröffentlicht ersten Trailer von »The Legend of Zelda«-Kinofilm","url":"https://www.spiegel.de/kultur/kino/the-legend-of-zelda-kinofilm-nintendo-veroeffentlicht-ersten-trailer-a-3608e48e-7fef-48dd-8afa-a640a73e1b70","source":"Spiegel","snippet":"Nintendo debuts the first official trailer for its live-action The Legend of Zelda theatrical film, showcasing Hyrule and accelerating its cross-media IP strategy."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_2200_nintendo_legend_of_zelda_movie_first_trailer',
    '2026-12-22T22:12:00.000Z',
    '2026-12-22T22:12:00.000Z',
    '2026-12-22T22:12:00.000Z'
  ),
  (
    'tt_20261222_2200_gta6_pc_release_window_earlier_report',
    '2026-12-22:ES:gta6-pc-release-window-earlier-report',
    'ES',
    'gta6-pc-release-window-earlier-report',
    'gta 6 para pc',
    'GTA6',
    '100+',
    100,
    90,
    '[{"title":"GTA VI llegará a PC antes de lo esperado: esta es su posible fecha de lanzamiento","url":"https://www.muycomputer.com/2026/12/21/gta-vi-llegara-a-pc-antes-de-lo-esperado-esta-es-su-posible-fecha-de-lanzamiento/","source":"MuyComputer","snippet":"Industry reports suggest Rockstar''s official PC version of GTA VI could arrive earlier than previously expected, fueling discussion over GPU requirements and engine optimization."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_2200_gta6_pc_release_window_earlier_report',
    '2026-12-22T22:13:00.000Z',
    '2026-12-22T22:13:00.000Z',
    '2026-12-22T22:13:00.000Z'
  ),
  (
    'tt_20261222_2200_gaules_revives_g3x_cs2_academy_2027',
    '2026-12-22:BR:gaules-revives-g3x-cs2-academy-2027',
    'BR',
    'gaules-revives-g3x-cs2-academy-2027',
    'counter-strike',
    'CS2',
    '100+',
    100,
    88,
    '[{"title":"Gaules announces g3x CS2 academy for 2027","url":"https://community.skin.club/en/news/gaules-brings-g3x-back-to-counter-strike-after-a-decade-away","source":"Skin.Club Community","snippet":"Brazilian esports streamer Gaules revives the iconic g3x brand after a decade away to launch a Counter-Strike 2 youth academy in 2027."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_2200_gaules_revives_g3x_cs2_academy_2027',
    '2026-12-22T22:14:00.000Z',
    '2026-12-22T22:14:00.000Z',
    '2026-12-22T22:14:00.000Z'
  ),
  (
    'tt_20261222_2200_alzheimers_tau_vaccine_early_trial_promise',
    '2026-12-22:IE:alzheimers-tau-vaccine-early-trial-promise',
    'IE',
    'alzheimers-tau-vaccine-early-trial-promise',
    'alzheimer''s jab',
    '阿尔茨海默病',
    '200+',
    200,
    92,
    '[{"title":"Why a very early Alzheimer''s jab trial is showing promise","url":"https://www.bbc.com/news/articles/crjww3pj4pzyo","source":"BBC","snippet":"An early-stage injectable Alzheimer''s vaccine trial shows promising reductions in disease-linked Tau protein levels in healthy volunteers."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_2200_alzheimers_tau_vaccine_early_trial_promise',
    '2026-12-22T22:15:00.000Z',
    '2026-12-22T22:15:00.000Z',
    '2026-12-22T22:15:00.000Z'
  ),
  (
    'tt_20261222_2200_ciprofol_vs_propofol_vitrectomy_cohort_study',
    '2026-12-22:FR:ciprofol-vs-propofol-vitrectomy-cohort-study',
    'FR',
    'ciprofol-vs-propofol-vitrectomy-cohort-study',
    'propofol',
    '临床医学',
    '100+',
    100,
    89,
    '[{"title":"Ciprofol Linked to Fewer Breathing Events in Vitrectomy Cohort","url":"https://bioengineer.org/ciprofol-linked-to-fewer-breathing-events-in-vitrectomy-cohort/","source":"Bioengineer.org","snippet":"A retrospective cohort study of 2,316 vitrectomy patients links the newer anesthetic ciprofol to fewer respiratory depression events than propofol."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_2200_ciprofol_vs_propofol_vitrectomy_cohort_study',
    '2026-12-22T22:16:00.000Z',
    '2026-12-22T22:16:00.000Z',
    '2026-12-22T22:16:00.000Z'
  ),
  (
    'tt_20261222_2200_williams_f1_vowles_car_weight_tracking_breakdown',
    '2026-12-22:AU:williams-f1-vowles-car-weight-tracking-breakdown',
    'AU',
    'williams-f1-vowles-car-weight-tracking-breakdown',
    'james vowles',
    'F1赛车',
    '100+',
    100,
    91,
    '[{"title":"Vowles reveals how Williams lost track of its car weight","url":"https://www.grandprix.com/news/vowles-reveals-how-williams-lost-track-of-its-car-weight.html","source":"Grandprix.com","snippet":"Williams F1 team principal James Vowles explains how an initial 9-pound car weight overrun escalated after internal weight-tracking reports were discontinued."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_2200_williams_f1_vowles_car_weight_tracking_breakdown',
    '2026-12-22T22:17:00.000Z',
    '2026-12-22T22:17:00.000Z',
    '2026-12-22T22:17:00.000Z'
  ),
  (
    'tt_20261222_2200_mexico_approves_volaris_viva_aerobus_merger',
    '2026-12-22:MX:mexico-approves-volaris-viva-aerobus-merger',
    'MX',
    'mexico-approves-volaris-viva-aerobus-merger',
    'viva',
    '民航并购',
    '200+',
    200,
    90,
    '[{"title":"El Gobierno mexicano aprueba la fusión de Volaris con Viva Aerobus con el compromiso de mantener precios bajos","url":"https://elpais.com/mexico/economia/2026-12-22/el-gobierno-mexicano-aprueba-la-fusion-de-volaris-con-viva-aerobus-con-el-compromiso-de-mantener-precios-bajos.html","source":"EL PAÍS","snippet":"Mexican regulators conditionally approve the merger of budget airlines Volaris and Viva Aerobus with commitments to preserve low fares."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_2200_mexico_approves_volaris_viva_aerobus_merger',
    '2026-12-22T22:18:00.000Z',
    '2026-12-22T22:18:00.000Z',
    '2026-12-22T22:18:00.000Z'
  ),
  (
    'tt_20261222_2200_korea_ftc_approves_daou_cj_joongang_acquisition',
    '2026-12-22:KR:korea-ftc-approves-daou-cj-joongang-acquisition',
    'KR',
    'korea-ftc-approves-daou-cj-joongang-acquisition',
    '중앙일보',
    '媒体转型',
    '100+',
    100,
    89,
    '[{"title":"공정위, 다우-CJ 컨소시엄의 중앙일보 인수 승인","url":"https://www.donga.com/news/Economy/article/all/20261223/135251008/2","source":"동아일보","snippet":"South Korea''s Fair Trade Commission approves the Daou Kiwoom and CJ consortium acquisition of JoongAng Ilbo, finding no anti-competitive harm."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_2200_korea_ftc_approves_daou_cj_joongang_acquisition',
    '2026-12-22T22:19:00.000Z',
    '2026-12-22T22:19:00.000Z',
    '2026-12-22T22:19:00.000Z'
  ),
  (
    'tt_20261222_2200_christmas_eve_cold_supermoon_closest_8_years',
    '2026-12-22:PH:christmas-eve-cold-supermoon-closest-8-years',
    'PH',
    'christmas-eve-cold-supermoon-closest-8-years',
    'christmas eve supermoon',
    '超级月亮',
    '200+',
    200,
    90,
    '[{"title":"‘A closer moon, a brighter moon’: cold supermoon to usher in Christmas Eve","url":"https://www.theguardian.com/science/2026/dec/19/cold-supermoon-christmas-eve","source":"The Guardian","snippet":"The final full moon of 2026, a cold supermoon, arrives on Christmas Eve as one of the closest and brightest full moons in nearly eight years."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_2200_christmas_eve_cold_supermoon_closest_8_years',
    '2026-12-22T22:20:00.000Z',
    '2026-12-22T22:20:00.000Z',
    '2026-12-22T22:20:00.000Z'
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
