-- Idempotent seed migration for 2026-12-22 20:00 UTC batch of 20 AI-polished Chinese trend posts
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
    'trend_20261222_2000_spacex_starship_flight16_double_catch',
    'official_trends',
    '载入航天史册！SpaceX 星舰第 16 次试飞首创「双筷子捕获」，助推器与飞船本体同任务双双回收'
      || char(10) || char(10)
      || '据 Space.com 与 CNN 报道，SpaceX 星舰第 16 次试飞（Starship Flight 16，也是 2026 年最后一次星舰发射任务）刚刚创下商业航天史里程碑：在同一次飞行任务中，发射台塔架机械臂首次同时完成了超重型助推器（Super Heavy）与星舰飞船本体（Starship）的「筷子」捕获回收，标志着轨道级重型运载火箭正式迈向完全可复用的「圣杯」目标。'
      || char(10) || char(10)
      || '深度观察：如果说此前单独捕获助推器验证了一级精准着陆的可行性，那么同任务实现上级飞船本体的塔架捕获，则彻底打通了「热防护再入—气动减速—亚米级姿态制导—发射台快速复飞」的全链路工程闭环。一旦上下级均无需海上打捞与长周期翻修，单公斤入轨成本与发射周转周期将被压缩至全新量级，深刻改写低轨星座部署、深空货运与轨道基础设施的经济学模型。'
      || char(10) || char(10)
      || '讨论引导：随着星舰验证「双捕获」完全可复用闭环，你认为未来 3 至 5 年最先被低成本重型运力彻底重构的领域，会是近地轨道算力/通信星座、深空探测，还是太空制造与点对点洲际货运？'
      || char(10) || char(10)
      || '#商业航天 #SpaceX #星舰 #火箭回收'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Space.com: https://www.space.com/news/live/spacex-starship-flight-16-live-updates-december-22-2026-starship-launch-double-landing-attempt'
      || char(10)
      || '- CNN: https://www.cnn.com/2026/12/21/science/live-news/spacex-starship-flight-16-double-catch-attempt',
    'https://cdn.mos.cms.futurecdn.net/Jkcf4vREwVndatuiiyXndd-1920-80.png',
    '["商业航天","SpaceX","星舰","火箭回收"]',
    0,
    0,
    '2026-12-22T20:01:00.000Z',
    '2026-12-22T20:01:00.000Z'
  ),
  (
    'trend_20261222_2000_x_global_outage_downdetector',
    'official_trends',
    '社交平台 X 突发全球大范围宕机：Downdetector 涌入数万故障上报，高可用架构韧性再受拷问'
      || char(10) || char(10)
      || '据 Lifehacker 与 NBC 5 报道，社交平台 X（原 Twitter）于 12 月 22 日遭遇全球范围大面积服务中断，多国用户反映无法刷新时间线或正常加载网页与客户端页面。故障监测平台 Downdetector 在短时间内涌入数万条异常上报，此次中断再度引发技术圈对超大型社交网络边缘容灾、流量调度与核心基础设施韧性的广泛讨论。'
      || char(10) || char(10)
      || '深度观察：全球级实时信息流平台一旦出现跨区域同步不可用，根因往往集中在边缘网关路由配置、全局鉴权服务、时间线扇出缓存或核心配置下发链路中的单点放大效应。在高并发社交场景下，除了跨可用区与多区域容灾，更重要的是在极端故障时保留「只读静态降级」能力与灰度发布熔断机制，避免单次配置变更或底层抖动演变为全球范围的全站雪崩。'
      || char(10) || char(10)
      || '讨论引导：在设计面向全球用户的实时内容流系统时，你认为最值得优先投入成本的防线是自动化灰度回滚与混沌演练，还是核心读链路的边缘静态缓存降级？'
      || char(10) || char(10)
      || '#互联网基础设施 #X平台 #系统宕机 #高可用架构'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Lifehacker: https://lifehacker.com/tech/x-is-down-for-everyone'
      || char(10)
      || '- NBC 5: https://www.nbcdfw.com/news/national-international/x-down-thousands-report-outages-social-media-app-downdetector-shows/4120900/',
    'https://lifehacker.com/imagery/articles/01MAFJ19E293BB3C3TSAEZZT41/hero-image.fill.size_1200x675.jpg',
    '["互联网基础设施","X平台","系统宕机","高可用架构"]',
    0,
    0,
    '2026-12-22T20:02:00.000Z',
    '2026-12-22T20:02:00.000Z'
  ),
  (
    'trend_20261222_2000_x_2027_tos_tightening_liability',
    'official_trends',
    'X 宣布 2027 年 1 月起收紧新版服务条款：扩大用户内容法律责任，争议管辖规则全面收窄'
      || char(10) || char(10)
      || '据 Vietnam.vn 报道，马斯克旗下社交网络 X 正式宣布，将自 2027 年 1 月起施行新版服务条款（Terms of Service）。新条款进一步扩大了用户对其在平台发布内容所承担的法律责任边界，并同步收紧了用户与平台之间的争议解决流程及司法管辖机制，迅速引发个人创作者、企业官方账号运营团队及数字合规领域的高度关注。'
      || char(10) || char(10)
      || '深度观察：大型内容平台通过更新 ToS 将合规与法律敞口进一步前移至发布者一侧，折射出全球社交网络在跨境监管趋严背景下的防御性治理趋势。对于依赖单一中心化社交平台做品牌传播与开发者布道的企业及独立创作者而言，账号主权、内容存证与多渠道分发不再只是运营技巧，而是必须前置纳入数字资产风控体系的刚性需求。'
      || char(10) || char(10)
      || '讨论引导：面对主流社交平台不断收紧的服务条款与争议管辖规则，你在运营个人技术品牌或企业官号时，会如何平衡公域流量红利与自有官网/订阅列表的阵地沉淀？'
      || char(10) || char(10)
      || '#平台治理 #X平台 #数字合规 #社交网络'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Vietnam.vn: https://www.vietnam.vn/tr/mang-xa-hoi-x-siet-dieu-khoan-su-dung-tu-nam-2027',
    'https://vstatic.vietnam.vn/vietnam/resource/IMAGE/2026/12/22/1797953500761_1797953090140-jpg.webp',
    '["平台治理","X平台","数字合规","社交网络"]',
    0,
    0,
    '2026-12-22T20:03:00.000Z',
    '2026-12-22T20:03:00.000Z'
  ),
  (
    'trend_20261222_2000_oppo_a7_ultra_12000mah_battery',
    'official_trends',
    '12000mAh 巨无霸电池来了！OPPO A7 Ultra 定档 12 月 24 日发布，天玑 7400 Max 主打耐用续航'
      || char(10) || char(10)
      || '据驱动之家报道，OPPO 官方已正式宣布将于 12 月 24 日 14:30 发布定位「新一代耐用传奇」的新机 OPPO A7 Ultra。该机最引人注目的硬件亮点在于配备高达 12000mAh 的超大容量电池，同时搭载联发科天玑 7400 Max 处理器，并提供 6GB 起步内存配置，将高密度硅碳负极电池的容量竞赛进一步下探至主流耐用机型市场。'
      || char(10) || char(10)
      || '深度观察：手机电池跨入 12000mAh 时代，背后是高硅负极材料体系、电芯封装堆叠以及中端 SoC 能效比的协同演进。在旗舰机仍在影像模组与轻薄机身之间艰难博弈时，主流大众及户外高频使用场景（如外卖骑手、差旅人士、移动外勤）正用真金白银投票给「多日续航 + 抗摔耐用」的实用主义路线，这也倒逼电源管理芯片与快充热控算法进入新一轮优化周期。'
      || char(10) || char(10)
      || '讨论引导：如果一台手机能塞进 12000mAh 电池实现数天一充，你愿意为这种极致续航接受略厚重的手感与中端性能定位，还是更看重轻薄旗舰与快充补能的平衡？'
      || char(10) || char(10)
      || '#消费电子 #OPPO #电池技术 #智能手机'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- 驱动之家: https://news.mydrivers.com/1/1175/1175071.htm',
    'https://img1.mydrivers.com/img/20261222/c2b6a893492743ef97a117ff7d0bebcf.png',
    '["消费电子","OPPO","电池技术","智能手机"]',
    0,
    0,
    '2026-12-22T20:04:00.000Z',
    '2026-12-22T20:04:00.000Z'
  ),
  (
    'trend_20261222_2000_trm_labs_9b_crypto_thefts_2026',
    'official_trends',
    '2026 年全球加密货币被盗损失飙至 90 亿美元创新高！TRM Labs 预警 AI 渗透与国家级黑客合流'
      || char(10) || char(10)
      || '据法国《费加罗报》（Le Figaro）援引区块链安全机构 TRM Labs 的最新统计数据报道，2026 年全球加密货币被盗损失总额飙升至 90 亿美元，创下历史新高，同比暴增 210%。报告指出，朝鲜背景黑客组织持续活跃，叠加 AI 自动化漏洞渗透与高度拟真的社工钓鱼工具普及，成为引爆本年度链上窃密规模骤增的核心推手。'
      || char(10) || char(10)
      || '深度观察：90 亿美元的年度损失与 210% 的同比增幅表明，传统依靠人工代码审计与事后黑名单追踪的 Web3 防护范式已明显落后于攻防演进速度。当攻击方利用 AI 批量挖掘合约逻辑缺陷、自动构造个性化社工话术并快速混币洗钱时，防守端必须转向「硬件级多签隔离 + 交易前实时模拟风控 + 基于行为图谱的链上异常拦截」，将安全防线前移到签名执行之前。'
      || char(10) || char(10)
      || '讨论引导：面对 AI 赋能的自动化社工与链上窃密攻击，你认为加密生态最迫切需要补齐的底层能力是更安全的智能合约钱包与多签交互标准，还是链上实时风控拦截机制？'
      || char(10) || char(10)
      || '#网络安全 #加密货币 #AI安全 #链上风控'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Le Figaro: https://www.lefigaro.fr/secteur/high-tech/ombre-de-la-coree-du-nord-ia-les-vols-de-cryptomonnaies-ont-atteint-des-records-en-2026-20261222',
    'https://i.f1g.fr/media/cms/1200x630_crop/2026/12/22/8dcff31d88e290ea55ce921c125b06324b3e044938aacd35de8f9688b747446d.jpg',
    '["网络安全","加密货币","AI安全","链上风控"]',
    0,
    0,
    '2026-12-22T20:05:00.000Z',
    '2026-12-22T20:05:00.000Z'
  ),
  (
    'trend_20261222_2000_malaysia_epf_iakaun_cyber_halt',
    'official_trends',
    '马来西亚雇员公积金局（EPF）紧急限制 i-Akaun 在线访问，主动隔离应对升级网络威胁'
      || char(10) || char(10)
      || '据 The Edge Malaysia 报道，马来西亚雇员公积金局（EPF）宣布即刻起临时限制马来西亚本土用户访问其 i-Akaun 在线平台及官方网站。EPF 方面表示，该措施系针对近期持续升级的网络安全威胁所采取的预防性主动隔离行动，旨在优先保护全国缴存人账户与资金安全，但也再度凸显了国家级民生金融平台在安全防护与业务连续性之间的艰难平衡。'
      || char(10) || char(10)
      || '深度观察：在面对高烈度未知威胁时，「主动熔断外部入口」是金融与政务系统防止数据大规模泄露的终极止损手段，但同时也会直接冲击数百万民众的日常查询与业务办理。更成熟的应急架构应当支持细粒度的功能级降级（例如保留静态公告与只读查询，仅阻断高危写操作与敏感接口），并通过透明的状态页与时间线通报降低公众恐慌与次生诈骗风险。'
      || char(10) || char(10)
      || '讨论引导：当国家级民生或金融系统侦测到升级中的网络威胁时，你更认同「宁可暂停服务也要立刻断网隔离」的保守策略，还是通过动态风控与功能级限流尽量维持核心业务在线？'
      || char(10) || char(10)
      || '#网络安全 #金融科技 #政务系统 #应急响应'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- The Edge Malaysia: https://theedgemalaysia.com/node/830760',
    'https://assets.theedgemarkets.com/EPF_20230517175242_theedgemalaysia_5.jpg',
    '["网络安全","金融科技","政务系统","应急响应"]',
    0,
    0,
    '2026-12-22T20:06:00.000Z',
    '2026-12-22T20:06:00.000Z'
  ),
  (
    'trend_20261222_2000_cajamar_bank_security_incident',
    'official_trends',
    '西班牙 Cajamar 银行集团确认遭遇网络安全事件：紧急启动隔离协议并上报监管，核心账户未受波及'
      || char(10) || char(10)
      || '据西班牙媒体 Ideal 报道，西班牙大型合作银行集团 Grupo Cooperativo Cajamar 正式确认监测到一起网络安全事件。该集团在发现异常后第一时间启动应急安全协议与网络防护隔离措施，并按合规流程向主管监管机构完成正式通报；银行方面同时强调，截至目前的内部核查结果显示，事件并未波及客户的银行核心账户数据。'
      || char(10) || char(10)
      || '深度观察：欧洲银行业在 DORA（数字运营韧性法案）等严格金融监管框架下，对安全事件的检测响应时效与强制通报机制提出了极高要求。Cajamar 能够将事件影响控制在核心账务区之外，体现出银行业「外围办公/营销系统与核心账务内网严格物理/逻辑分域」纵深防御架构的价值——即便边缘节点出现突破，核心账务域的强隔离与零信任鉴权仍是守住底线的最后一道防火墙。'
      || char(10) || char(10)
      || '讨论引导：在金融机构的日常研发与运维中，如何在确保外围业务系统快速迭代的同时，防止第三方供应商接口或办公网成为渗透核心数据区的跳板？'
      || char(10) || char(10)
      || '#网络安全 #银行业安全 #安全合规 #数据防护'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Ideal: https://www.ideal.es/almeria/almeria/grupo-cooperativo-cajamar-detecta-incidente-seguridad-afecte-20261222201516-nt.html',
    'https://s3.ppllstatics.com/ideal/www/multimedia/local/2026/12/22/1521850818.jpg',
    '["网络安全","银行业安全","安全合规","数据防护"]',
    0,
    0,
    '2026-12-22T20:07:00.000Z',
    '2026-12-22T20:07:00.000Z'
  ),
  (
    'trend_20261222_2000_israel_thousands_businesses_cyber_wave',
    'official_trends',
    '10 天内数千家企业遭密集网攻与诈骗！以色列商业界遭遇高强度数字欺诈浪潮'
      || char(10) || char(10)
      || '据以色列财经媒体 Globes 报道，过去短短 10 天内，以色列已有数千家企业接连遭遇密集的网络攻击与线上欺诈浪潮。本轮攻击涵盖账号凭证窃取、商业邮件入侵与高仿真业务欺诈等多种手段，攻击自动化程度与欺骗性全面升级，给广大中小企业的身份认证管理、邮件防钓鱼与零信任边界建设敲响了严峻警钟。'
      || char(10) || char(10)
      || '深度观察：与大型金融机构拥有专职 SOC 团队不同，中小企业往往是大规模自动化攻击浪潮中最脆弱的「长尾软肋」——弱口令复用、缺乏多因素认证（MFA）以及财务审批全靠单一邮件/即时通讯确认，极易被批量收割。从工程落地看，中小团队投入产出比最高的止血组合是强制推行 FIDO2/Passkey 无密码认证、部署 DMARC/DKIM 邮件防伪造策略，以及对对外打款流程引入带外二次核验。'
      || char(10) || char(10)
      || '讨论引导：对于没有专职安全团队的中小企业和初创公司，你认为最应该优先落地的三项低成本、高收益安全基线配置是什么？'
      || char(10) || char(10)
      || '#网络安全 #企业防护 #反欺诈 #零信任'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Globes: https://www.globes.co.il/news/article.aspx?did=1001568581',
    'https://res.cloudinary.com/globes/image/upload/t_800X392/v1731417883/direct/shutterstock_1331621687_kgdymo.jpg',
    '["网络安全","企业防护","反欺诈","零信任"]',
    0,
    0,
    '2026-12-22T20:08:00.000Z',
    '2026-12-22T20:08:00.000Z'
  ),
  (
    'trend_20261222_2000_korea_ai_drone_disaster_platform',
    'official_trends',
    '韩国启动气候灾难预测 AI 平台建设：深化无人机实时遥测与应急指挥联动'
      || char(10) || char(10)
      || '据韩联社（Yonhap News）报道，韩国行政安全部正式宣布启动明年度智慧安全管理核心项目，重点建设面向极端天气与自然灾害的气候灾难预测 AI 平台，并大幅扩大无人机现场遥测数据与各级应急指挥系统的实时联动能力，力图借助人工智能和多源空间感知技术，全面缩短灾害研判与提前预警的时间窗口。'
      || char(10) || char(10)
      || '深度观察：将 AI 气候预测模型与无人机前端遥测打通，本质上是在构建应急场景的「空地一体化数字孪生闭环」。气象与水文模型负责宏观趋势预警，而无人机搭载的高清可见光、热成像与激光雷达则在灾情初现时回传厘米级现场态势，弥补传统固定传感器盲区；不过该体系真正的工程难点在于极端暴雨强风下的无人机抗干扰飞行、弱网视频流压缩回传，以及多部门指挥系统的数据标准统一。'
      || char(10) || char(10)
      || '讨论引导：在极端天气频发的背景下，你认为 AI 预测平台与无人机集群在智慧应急中最具落地潜力的环节，是灾前风险巡检、灾中实时态势回传，还是灾后损毁评估？'
      || char(10) || char(10)
      || '#AI应用 #无人机 #智慧应急 #气候科技'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Yonhap News: https://www.yna.co.kr/view/AKR20261222062700530',
    'https://img9.yna.co.kr/photo/yna/YH/2026/07/30/PYH2026073009890001300_P4.jpg',
    '["AI应用","无人机","智慧应急","气候科技"]',
    0,
    0,
    '2026-12-22T20:09:00.000Z',
    '2026-12-22T20:09:00.000Z'
  ),
  (
    'trend_20261222_2000_emtech_predics_rcs_stealth_sim',
    'official_trends',
    '工业软件自主化再进一步：土耳其 Emtech 推出自研高频雷达散射截面（RCS）仿真工具 Predics'
      || char(10) || char(10)
      || '据 ssbulten.com.tr 报道，土耳其科技公司 Emtech Bilişim 正式发布完全自主研发的高频雷达散射截面（RCS）仿真软件 Predics。该软件专为隐身飞行器及特种装备的电磁特性建模与隐身性能分析而设计，它的落地也折射出全球高端工业级电磁 CAE 仿真软件正加速向自主可控方向演进。'
      || char(10) || char(10)
      || '深度观察：高频电磁与 RCS 仿真长期属于工业软件金字塔尖的「硬骨头」，涉及物理光学法（PO）、射线追踪（SBR）以及超大规模电大尺寸网格的高性能并行求解。过去这一赛道高度依赖欧美少数商业 CAE 巨头，一旦面临出口许可限制便会卡住研发命脉；随着 GPU 异构加速计算普及与底层数值算法开源生态成熟，越来越多区域科技力量正通过垂直细分求解器切入并突破核心工业软件壁垒。'
      || char(10) || char(10)
      || '讨论引导：在国产或区域自研工业 CAE/EDA 仿真软件突围的过程中，你认为最难跨越的门槛是底层数学物理求解器精度、GPU 并行计算性能，还是与既有工程设计工作流的生态兼容？'
      || char(10) || char(10)
      || '#工业软件 #电磁仿真 #雷达技术 #硬科技'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- ssbulten.com.tr: https://ssbulten.com.tr/en/gundem/detay/emtech-bilisim-launches-predics-a-domestic-radar-cross-section-simulation-tool-for-stealth-analysis--33809',
    'https://ssbulten.com.tr/gundem/kart/33809.jpg?v=55e71695',
    '["工业软件","电磁仿真","雷达技术","硬科技"]',
    0,
    0,
    '2026-12-22T20:10:00.000Z',
    '2026-12-22T20:10:00.000Z'
  ),
  (
    'trend_20261222_2000_emirates_dxb_electric_high_loader',
    'official_trends',
    '沙漠高温迎考！阿联酋航空配餐在迪拜机场投运中东首台全电动高空配餐升降车'
      || char(10) || char(10)
      || '据 AeroTime 报道，阿联酋航空配餐公司（Emirates Flight Catering）在迪拜国际机场（DXB）正式投入运营中东地区首台全电动高空配餐升降车（Electric High-Loader）。该特种车辆将在迪拜沙漠极端高温以及全球最繁忙枢纽之一的 24 小时高频停机坪作业环境下，全面实测电动冷藏配餐设备的实际续航、热管理系统与全天候运营可靠性。'
      || char(10) || char(10)
      || '深度观察：机场地面保障特种车辆（GSE）是航空业减碳中极易被忽视却最适合率先电动化的场景——行驶路线高度固定、停靠频次可预测、集中充电桩部署成本可控。但在迪拜夏季超过 45℃ 的停机坪沥青热辐射叠加厢体持续制冷、液压高位举升的双重高功率负载下，动力电池热失控防护与电驱系统持续散热将成为检验工业电动化含金量的真正试金石。'
      || char(10) || char(10)
      || '讨论引导：除了乘用车之外，你看好哪些封闭场景特种车辆（如机场地勤、港口集卡、矿区重载车）最快实现全电动化与无人化规模替换？'
      || char(10) || char(10)
      || '#电动化 #绿色航空 #特种车辆 #热管理'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- AeroTime: https://www.aerotime.aero/articles/emirates-flight-catering-puts-first-fully-electric-high-loader-in-service-at-dxb',
    'https://www.aerotime.aero/images/2026/12/Untitled-Design-2026-12-21T195735.763-1200x675.jpg',
    '["电动化","绿色航空","特种车辆","热管理"]',
    0,
    0,
    '2026-12-22T20:11:00.000Z',
    '2026-12-22T20:11:00.000Z'
  ),
  (
    'trend_20261222_2000_us_weather_forecasting_modernization_act',
    'official_trends',
    '美国国会通过《2026 年气象研究与预报创新再授权法案》：加码下一代雷达与 AI 融合预报'
      || char(10) || char(10)
      || '据地球与空间科学媒体 Eos 报道，美国国会众议院正式通过《2026 年气象研究与预报创新再授权法案》（Weather Research and Forecasting Innovation Reauthorization Act of 2026）并送交总统签署。该法案将定向投入专项资金，重点推进下一代气象雷达升级换代、传统数值天气预报与 AI 模型的深度融合，以及龙卷风和极端强降水预警体系的现代化改造。'
      || char(10) || char(10)
      || '深度观察：近年来各类数据驱动的 AI 气象大模型在中期全球环流预测上大放异彩，但面对龙卷风、强对流短临降水等中小尺度极端天气，高时空分辨率的多普勒/相控阵雷达观测数据仍是不可替代的「真值底座」。将物理方程驱动的数值模式与深度学习推理相结合，并同步升级前端观测硬件，正成为国家级科学计算与公共防灾基础设施演进的标准范式。'
      || char(10) || char(10)
      || '讨论引导：在气象预报这类高生命财产敏感度的科学计算场景中，你认为 AI 模型更适合作为传统物理数值模式的「加速代理与集成补充」，还是有望在未来独立主导短临灾害预警？'
      || char(10) || char(10)
      || '#气象科技 #多普勒雷达 #科学计算 #灾害预警'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Eos: https://eos.org/research-and-developments/congress-passes-weather-forecasting-modernization-act',
    'https://eos.org/wp-content/uploads/2026/12/Evolution_of_a_Tornado.jpg',
    '["气象科技","多普勒雷达","科学计算","灾害预警"]',
    0,
    0,
    '2026-12-22T20:12:00.000Z',
    '2026-12-22T20:12:00.000Z'
  ),
  (
    'trend_20261222_2000_ps5_pro_900_upgrade_debate',
    'official_trends',
    'PS5 上市五周年热议：为何越来越多老玩家放弃 900 美元的 PS5 Pro，选择直接等下一代主机？'
      || char(10) || char(10)
      || '据科技媒体 BGR 在 PS5 上市满五年之际发布的深度评测指出，面对高达 900 美元的 PS5 Pro 升级价格门槛、默认取消光驱对实体光盘收藏玩家造成的不便，以及本世代游戏中期改款在常规客厅观看距离下有限的画质边际收益，越来越多核心主机老玩家正理性选择跳过 Pro 机型，直接持币等待下一代主机架构换代。'
      || char(10) || char(10)
      || '深度观察：这轮争议折射出传统主机「中期半代升级」策略正在遭遇摩尔定律放缓与软件开发周期拉长的双重挤压。当 3A 大作研发动辄 5 至 7 年、画面提升高度依赖超分算法（如 PSSR/DLSS）而非单纯光栅算力翻倍时，高昂的芯片制造成本推高了 Pro 主机定价，却难以给普通玩家带来一眼震撼的代际跃迁感，硬件定价与体验增量的剪刀差正在倒逼主机厂商反思产品节奏。'
      || char(10) || char(10)
      || '讨论引导：作为主机或 PC 玩家，如果现有设备还能流畅游玩绝大多数新作，什么级别的硬件升级（如稳定 4K 120 帧、全路径追踪，还是全新独占大作）才会让你真正下决心掏钱换机？'
      || char(10) || char(10)
      || '#主机游戏 #PS5Pro #硬件评测 #消费电子'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- BGR: https://www.bgr.com/2347242/reasons-why-wont-upgrade-ps5-pro/',
    'https://www.bgr.com/img/gallery/after-5-years-with-the-ps5-these-are-the-4-reasons-why-i-wont-upgrade-to-the-pro/l-intro-1797366784.jpg',
    '["主机游戏","PS5Pro","硬件评测","消费电子"]',
    0,
    0,
    '2026-12-22T20:13:00.000Z',
    '2026-12-22T20:13:00.000Z'
  ),
  (
    'trend_20261222_2000_gta6_story_dlc_unused_areas',
    'official_trends',
    '《GTA 6》地图惊现多处疑似预留未启用区域，演员发声引爆单人剧情 DLC 回归猜想'
      || char(10) || char(10)
      || '据 CNET 报道，《GTA 6》玩家社区近期在深入探索游戏地图时，陆续发现了多处边界完整但尚未启用的疑似预留区域；与此同时，参与该作演出的相关演员也在公开场合谈及潜在剧情扩展内容。这一系列线索迅速点燃玩家热议：Rockstar 是否会打破《GTA 5》时代取消单人扩展、全面押注 Online 模式的惯例，在《GTA 6》中重新推出大型单人剧情 DLC？'
      || char(10) || char(10)
      || '深度观察：在超大型开放世界工程管线中，地图上留存未激活区域既可能是早期裁剪遗留，也常常是现代模块化世界流式加载（World Partition）架构下为后续扩展包预埋的接口与地形骨架。从商业模式看，长线 Online 微交易虽能带来极高利润率，但高品质单人剧情 DLC 对延长 IP 文化生命力、召回核心买断制玩家具有不可替代的口碑杠杆效应。'
      || char(10) || char(10)
      || '讨论引导：对于《GTA 6》这类超长生命周期的开放世界大作，你更期待厂商持续推出收费的高质量单人剧情 DLC，还是免费更新的线上多人玩法与地图扩展？'
      || char(10) || char(10)
      || '#游戏开发 #GTA6 #开放世界 #DLC设计'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- CNET: https://www.cnet.com/tech/gaming/gta-6-story-expansion/',
    'https://www.cnet.com/wp-content/uploads/sites/2/Jason_and_Lucia_08.jpg',
    '["游戏开发","GTA6","开放世界","DLC设计"]',
    0,
    0,
    '2026-12-22T20:14:00.000Z',
    '2026-12-22T20:14:00.000Z'
  ),
  (
    'trend_20261222_2000_avengers_doomsday_post_credits_backlash',
    'official_trends',
    '彩蛋搞「影厅分级」翻车！《复联：毁灭日》口碑承压，迪士尼紧急向普通银幕全面开放片尾彩蛋'
      || char(10) || char(10)
      || '据 BBC 与烂番茄（Rotten Tomatoes）报道，漫威新作《复仇者联盟：毁灭日》（Avengers: Doomsday）上映后，因将片尾关键彩蛋限定在迪士尼高端影厅格式（Infinity Vision）独家放映，迅速在全球影迷群体中引发强烈抵制与吐槽。在烂番茄观众口碑同步走低的压力下，迪士尼最终选择紧急妥协，宣布向所有普通标准银幕全面开放该片尾彩蛋。'
      || char(10) || char(10)
      || '深度观察：这起公关反转是一堂极具警示意义的产品分层定价课。高端放映格式（如更高动态范围、全景声或专属画幅）本应依靠「视听体验增量」说服用户支付溢价，一旦试图通过「阉割标准版核心剧情内容」来倒逼消费升级，就会立刻触发用户的被剥夺感与社区反噬——无论在院线电影还是软件 SaaS 订阅中，拿核心体验完整性做付费墙都是风险极高的短视策略。'
      || char(10) || char(10)
      || '讨论引导：无论是院线高端影厅还是互联网产品的 VIP 分层，你认为「合理的溢价增值体验」和「令人反感的吃相难看阉割」之间，最清晰的界线划在哪里？'
      || char(10) || char(10)
      || '#数字娱乐 #院线技术 #迪士尼 #用户口碑'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- BBC: https://www.bbc.com/news/articles/cwy7780gjj2do'
      || char(10)
      || '- Rotten Tomatoes: https://editorial.rottentomatoes.com/article/avengers-doomsday-audience-reviews/',
    'https://ichef.bbci.co.uk/news/1024/branded_news/3e46/live/ceb2f2a0-fe0d-11f1-83aa-1be806eb3ef7.jpg',
    '["数字娱乐","院线技术","迪士尼","用户口碑"]',
    0,
    0,
    '2026-12-22T20:15:00.000Z',
    '2026-12-22T20:15:00.000Z'
  ),
  (
    'trend_20261222_2000_lucy_guo_givespree_p2p_wishes',
    'official_trends',
    'Scale AI 联创 Lucy Guo 豪掷近 2.2 万美元替陌生人买单，点对点许愿应用 GiveSpree 凭社交裂变出圈'
      || char(10) || char(10)
      || '据《财富》（Fortune）报道，Scale AI 联合创始人、亿万富豪 Lucy Guo 自 12 月 1 日以来，已通过新兴点对点许愿平台 GiveSpree 为素昧平生的网友支付了近 2.2 万美元的心愿账单，涵盖房租、日常开销等各类现实需求。借助科技名人的高频互动与圣诞季情绪传播，这类去中介化的直接资助型社交应用正快速在海外消费互联网出圈。'
      || char(10) || char(10)
      || '深度观察：点对点心愿资助产品本质上结合了「社交内容信息流 + 轻量级即时支付 + 情绪价值反馈」，名人下场「翻牌买单」能以极低的获客成本引爆病毒式增长。但这类产品在度过冷启动狂欢后，几乎必然面临严峻的信任与风控考验：如何防范批量羊毛党与虚假求助脚本、如何平衡资金流转的支付合规与税务边界，以及如何在没有名人补贴时维持普通用户间的供需留存，将决定它究竟是昙花一现的营销工具还是可持续的新型社交网络。'
      || char(10) || char(10)
      || '讨论引导：如果从产品经理与风控工程师视角审视 GiveSpree 这类点对点直接资助应用，你会如何设计反欺诈审核机制与可持续的商业化抽佣模式？'
      || char(10) || char(10)
      || '#硅谷创投 #社交产品 #金融科技 #ScaleAI'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Fortune: https://fortune.com/2026/12/19/billionaire-lucy-guo-granting-strangers-christmas-wishes-from-rent-botox-designer-shoes-givespree/',
    'https://fortune.com/img-assets/wp-content/uploads/2026/12/GettyImages-2304083150-e1797629511129.jpg?resize=1200,600',
    '["硅谷创投","社交产品","金融科技","ScaleAI"]',
    0,
    0,
    '2026-12-22T20:16:00.000Z',
    '2026-12-22T20:16:00.000Z'
  ),
  (
    'trend_20261222_2000_brazil_cnh_digital_reform_bottleneck',
    'official_trends',
    '报考暴增 220% 但发证增幅不足 15%！巴西驾照数字化改革一周年暴露「前端放量、后端拥堵」瓶颈'
      || char(10) || char(10)
      || '据巴西媒体 G1 报道，巴西推行驾照制度与数字化流程改革（CNH do Brasil）已满一周年。官方统计显示，新政切实大幅降低了准入门槛，已帮助驾驶人累计节省高达 82 亿雷亚尔成本，并推动报考人数同比激增 220%；但与之形成鲜明反差的是，实际完成核发的驾照数量增长却不足 15%，暴露出前端数字申请放量与后端线下核验、路考产能严重错配的典型政务系统瓶颈。'
      || char(10) || char(10)
      || '深度观察：巴西 CNH 改革是系统工程中经典的「局部优化反致全局排队」案例。当线上报名、缴费与理论学习被高度数字化并大幅降价后，入口吞吐量瞬间放大 3 倍以上，但后端强依赖物理考场、考官人力与生物特征核验的瓶颈环节未能同步弹性扩容，结果就是大量积压请求在队列中无限拉长端到端交付延迟（Lead Time）。真正的政务数字化绝不只是「把表单搬上网」，而是必须依据约束理论同步重构线下履约与自动化考评产能。'
      || char(10) || char(10)
      || '讨论引导：你在做企业数字化或政务系统改造时，是否也遇到过「前端线上化极其丝滑，后端人工审批或线下履约彻底堵死」的场景？后来是通过什么工程或流程手段破局的？'
      || char(10) || char(10)
      || '#政务数字化 #流程优化 #系统瓶颈 #数字治理'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- G1: https://g1.globo.com/carros/noticia/2026/12/22/cnh-do-brasil.ghtml',
    'https://s2-g1.glbimg.com/c28I7nbRGWAhRH1KI2H11gljVbA=/1920x0/filters:format(jpeg)/https://i.s3.glbimg.com/v1/AUTH_59edd422c0c84a879bd37670ae4f538a/internal_photos/bs/2026/0/A/fobDk3RxuhAXyq2msKFg/dthgjmhk.png',
    '["政务数字化","流程优化","系统瓶颈","数字治理"]',
    0,
    0,
    '2026-12-22T20:17:00.000Z',
    '2026-12-22T20:17:00.000Z'
  ),
  (
    'trend_20261222_2000_japan_korea_oecd_gdp_per_capita',
    'official_trends',
    '仅差 6 美元！日本 OECD 人均 GDP 跌至第 23 位却时隔 3 年反超韩国，东亚科技生产率转型引热议'
      || char(10) || char(10)
      || '据韩国《京乡新闻》（Kyunghyang Shinmun）援引日本内阁府 12 月 22 日公布的最新统计报道，日本按美元计价的人均名义 GDP 为 36,414 美元，在 38 个 OECD 成员国中仅排在第 23 位，较 2012 年的第 10 位明显下滑；但即便如此，日本仍以 6 美元的微弱优势时隔 3 年再度反超韩国。这一数字随即在日韩产业界掀起关于汇率波动、人口老龄化与科技生产率转型的深度讨论。'
      || char(10) || char(10)
      || '深度观察：6 美元的细微座次交替背后，其实是日韩两个东亚制造业强国面临的共同结构性考题：当传统汽车、消费电子硬件与成熟制程制造面临全球激烈竞争，叠加汇率剧烈波动与劳动力持续萎缩，单纯依靠工时堆积与存量硬件出口已难以拉高美元计价的人均产出。下一阶段谁能在 AI 软件服务、半导体高附加值环节以及企业级数字化自动化上率先跑出全要素生产率跃升，才是真正决定长期排名的底层变量。'
      || char(10) || char(10)
      || '讨论引导：面对老龄化与传统制造业红利见顶，你认为 AI 自动化与软件服务化在多大程度上能够对冲东亚经济体的人口结构压力？'
      || char(10) || char(10)
      || '#全球经济 #东亚产业 #宏观数据 #生产率'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Kyunghyang Shinmun: https://www.khan.co.kr/article/202612222243001',
    'https://img.khan.co.kr/news/2026/12/22/news-p.v1.20261222.b74ea854af814c75ade8f4076ae68cb1_P1.png',
    '["全球经济","东亚产业","宏观数据","生产率"]',
    0,
    0,
    '2026-12-22T20:18:00.000Z',
    '2026-12-22T20:18:00.000Z'
  ),
  (
    'trend_20261222_2000_korea_seocheon_m42_earthquake_alert',
    'official_trends',
    '韩国忠清南道舒川深夜突发 4.2 级地震，秒级应急灾难短信引发全网关注小区广播预警机制'
      || char(10) || char(10)
      || '据《韩国经济新闻》（Hankyung）报道，韩国气象厅紧急通报，忠清南道舒川郡以东区域深夜突发 4.2 级地震，并伴随 3.6 级震感报告。震后当地迅速向受影响区域民众秒级推送应急灾难短信，消息瞬间冲上韩国全网热搜，同时也让移动端小区广播（Cell Broadcast）在高并发地震预警场景下的触达速度、地理围栏精度与误报/扰民平衡再度成为技术焦点。'
      || char(10) || char(10)
      || '深度观察：地震预警是与地震波（P 波与破坏力更强的 S 波）赛跑的毫秒级通信系统。与传统点对点 SMS 容易在灾时因基站信令风暴拥塞不同，基于蜂窝网广播信道的小区广播（CBS）可在秒级内无阻塞覆盖数百万终端；但如何在震后最初几秒内精准划定烈度阈值与多边形地理围栏，做到既不漏报致灾区、又不因过度扩大范围导致公众对深夜警报产生「狼来了」疲劳，考验的是地震速报算法与通信核心网的深度协同。'
      || char(10) || char(10)
      || '讨论引导：你在手机上收到过地震预警推送吗？从体验与安全角度看，你认为强提示音警报的触发门槛应该更偏向「宁可多报」还是「严格按预估震感分级静默/响铃」？'
      || char(10) || char(10)
      || '#地震预警 #通信技术 #应急推送 #公共安全'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Hankyung: https://www.hankyung.com/article/2026122265067',
    'https://img.hankyung.com/photo/202612/01.46742439.1.jpg',
    '["地震预警","通信技术","应急推送","公共安全"]',
    0,
    0,
    '2026-12-22T20:19:00.000Z',
    '2026-12-22T20:19:00.000Z'
  ),
  (
    'trend_20261222_2000_line_39_free_stickers_holiday_growth',
    'official_trends',
    '冬至圣诞季 39 组 LINE 免费贴图刷屏台湾！解析即时通讯「表情包任务解锁」私域增长引擎'
      || char(10) || char(10)
      || '据台湾媒体 NOWnews 报道，适逢冬至与圣诞节日季，台湾社交生态围绕 LINE 官方贴图小铺最新上架及各类隐藏活动渠道的 39 组免费节日贴图掀起一波下载热潮。各大品牌方依然密集采用「加入官方账号好友或完成指定轻量任务即可免费解锁节日贴图」的玩法，借高频社交问候场景收割节日流量。'
      || char(10) || char(10)
      || '深度观察：尽管广告投放算法与短视频信息流已迭代数轮，但在以 LINE 为核心日常通信基础设施的区域市场，免费品牌贴图依然是 ROI 极高的私域拉新引擎。其底层增长飞轮非常清晰：贴图本身是低门槛、高实用性的节日社交货币，用户在群聊与私聊中的每一次发送都在替品牌完成一次天然背书的免费曝光，而「加好友即领」则顺滑打通了从公域社交裂变到私域可反复触达沉淀的最短转化路径。'
      || char(10) || char(10)
      || '讨论引导：在买量成本越来越高的当下，除了表情包/贴图任务解锁之外，你还见过哪些在即时通讯生态中既不令用户反感、又具备极强自传播力的私域拉新玩法？'
      || char(10) || char(10)
      || '#社交产品 #增长黑客 #LINE #私域运营'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- NOWnews: https://www.nownews.com/news/6902724',
    'https://media.nownews.com/nn_media/thumbnail/2026/12/1797909546374-d423232fc9f147a98621cbdf9d882776-927x524.webp?unShow=false',
    '["社交产品","增长黑客","LINE","私域运营"]',
    0,
    0,
    '2026-12-22T20:20:00.000Z',
    '2026-12-22T20:20:00.000Z'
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
  'trend_20261222_2000_spacex_starship_flight16_double_catch',
  'trend_20261222_2000_x_global_outage_downdetector',
  'trend_20261222_2000_x_2027_tos_tightening_liability',
  'trend_20261222_2000_oppo_a7_ultra_12000mah_battery',
  'trend_20261222_2000_trm_labs_9b_crypto_thefts_2026',
  'trend_20261222_2000_malaysia_epf_iakaun_cyber_halt',
  'trend_20261222_2000_cajamar_bank_security_incident',
  'trend_20261222_2000_israel_thousands_businesses_cyber_wave',
  'trend_20261222_2000_korea_ai_drone_disaster_platform',
  'trend_20261222_2000_emtech_predics_rcs_stealth_sim',
  'trend_20261222_2000_emirates_dxb_electric_high_loader',
  'trend_20261222_2000_us_weather_forecasting_modernization_act',
  'trend_20261222_2000_ps5_pro_900_upgrade_debate',
  'trend_20261222_2000_gta6_story_dlc_unused_areas',
  'trend_20261222_2000_avengers_doomsday_post_credits_backlash',
  'trend_20261222_2000_lucy_guo_givespree_p2p_wishes',
  'trend_20261222_2000_brazil_cnh_digital_reform_bottleneck',
  'trend_20261222_2000_japan_korea_oecd_gdp_per_capita',
  'trend_20261222_2000_korea_seocheon_m42_earthquake_alert',
  'trend_20261222_2000_line_39_free_stickers_holiday_growth'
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
    'tt_20261222_2000_spacex_starship_flight16_double_catch',
    '2026-12-22:AU:spacex-starship-flight16-double-catch',
    'AU',
    'spacex-starship-flight16-double-catch',
    'spacex',
    '商业航天',
    '500+',
    500,
    98,
    '[{"title":"SpaceX Starship Flight 16 live updates: Double landing catch attempt","url":"https://www.space.com/news/live/spacex-starship-flight-16-live-updates-december-22-2026-starship-launch-double-landing-attempt","source":"Space.com","snippet":"SpaceX achieves a historic double catch of both Super Heavy booster and Starship upper stage during Flight 16."},{"title":"SpaceX Starship Flight 16 double catch attempt live news","url":"https://www.cnn.com/2026/12/21/science/live-news/spacex-starship-flight-16-double-catch-attempt","source":"CNN","snippet":"Coverage of SpaceX''s final 2026 Starship flight achieving full orbital rocket reusability milestone with twin tower catches."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_2000_spacex_starship_flight16_double_catch',
    '2026-12-22T20:01:00.000Z',
    '2026-12-22T20:01:00.000Z',
    '2026-12-22T20:01:00.000Z'
  ),
  (
    'tt_20261222_2000_x_global_outage_downdetector',
    '2026-12-22:HK:x-global-outage-downdetector',
    'HK',
    'x-global-outage-downdetector',
    'x',
    '互联网基础设施',
    '2000+',
    2000,
    96,
    '[{"title":"X Is Down for Everyone","url":"https://lifehacker.com/tech/x-is-down-for-everyone","source":"Lifehacker","snippet":"Social media platform X suffers a widespread global outage preventing users from loading timelines and pages."},{"title":"X down: Thousands report outages on social media app, Downdetector shows","url":"https://www.nbcdfw.com/news/national-international/x-down-thousands-report-outages-social-media-app-downdetector-shows/4120900/","source":"NBC 5","snippet":"Tens of thousands of outage reports flood Downdetector as X experiences major global service disruption."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_2000_x_global_outage_downdetector',
    '2026-12-22T20:02:00.000Z',
    '2026-12-22T20:02:00.000Z',
    '2026-12-22T20:02:00.000Z'
  ),
  (
    'tt_20261222_2000_x_2027_tos_tightening_liability',
    '2026-12-22:VN:x-2027-tos-tightening-liability',
    'VN',
    'x-2027-tos-tightening-liability',
    'twitter',
    '平台治理',
    '100+',
    100,
    90,
    '[{"title":"Social network X tightens terms of service starting in 2027","url":"https://www.vietnam.vn/tr/mang-xa-hoi-x-siet-dieu-khoan-su-dung-tu-nam-2027","source":"Vietnam.vn","snippet":"X announces updated 2027 terms of service expanding user legal liability for posted content and tightening dispute jurisdiction rules."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_2000_x_2027_tos_tightening_liability',
    '2026-12-22T20:03:00.000Z',
    '2026-12-22T20:03:00.000Z',
    '2026-12-22T20:03:00.000Z'
  ),
  (
    'tt_20261222_2000_oppo_a7_ultra_12000mah_battery',
    '2026-12-22:HK:oppo-a7-ultra-12000mah-battery',
    'HK',
    'oppo-a7-ultra-12000mah-battery',
    '手机',
    '消费电子',
    '200+',
    200,
    92,
    '[{"title":"OPPO A7 Ultra 定档 12 月 24 日发布：主打 12000mAh 超大电池与天玑 7400 Max","url":"https://news.mydrivers.com/1/1175/1175071.htm","source":"驱动之家","snippet":"OPPO schedules the launch of the durable A7 Ultra smartphone featuring a massive 12000mAh battery and Dimensity 7400 Max processor."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_2000_oppo_a7_ultra_12000mah_battery',
    '2026-12-22T20:04:00.000Z',
    '2026-12-22T20:04:00.000Z',
    '2026-12-22T20:04:00.000Z'
  ),
  (
    'tt_20261222_2000_trm_labs_9b_crypto_thefts_2026',
    '2026-12-22:FR:trm-labs-9b-crypto-thefts-2026',
    'FR',
    'trm-labs-9b-crypto-thefts-2026',
    'corée du nord',
    '网络安全',
    '500+',
    500,
    96,
    '[{"title":"Ombre de la Coree du Nord, IA : les vols de cryptomonnaies ont atteint des records en 2026","url":"https://www.lefigaro.fr/secteur/high-tech/ombre-de-la-coree-du-nord-ia-les-vols-de-cryptomonnaies-ont-atteint-des-records-en-2026-20261222","source":"Le Figaro","snippet":"TRM Labs reports global cryptocurrency thefts hit a record $9 billion in 2026, up 210% YoY, driven by North Korea-linked hackers and AI-assisted attacks."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_2000_trm_labs_9b_crypto_thefts_2026',
    '2026-12-22T20:05:00.000Z',
    '2026-12-22T20:05:00.000Z',
    '2026-12-22T20:05:00.000Z'
  ),
  (
    'tt_20261222_2000_malaysia_epf_iakaun_cyber_halt',
    '2026-12-22:MY:malaysia-epf-iakaun-cyber-halt',
    'MY',
    'malaysia-epf-iakaun-cyber-halt',
    'epf',
    '网络安全',
    '2000+',
    2000,
    95,
    '[{"title":"EPF temporarily restricts access to i-Akaun and website amid escalating cyber threats","url":"https://theedgemalaysia.com/node/830760","source":"The Edge Malaysia","snippet":"Malaysia''s Employees Provident Fund temporarily restricts domestic access to i-Akaun and its website as a precautionary cybersecurity measure."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_2000_malaysia_epf_iakaun_cyber_halt',
    '2026-12-22T20:06:00.000Z',
    '2026-12-22T20:06:00.000Z',
    '2026-12-22T20:06:00.000Z'
  ),
  (
    'tt_20261222_2000_cajamar_bank_security_incident',
    '2026-12-22:PL:cajamar-bank-security-incident',
    'PL',
    'cajamar-bank-security-incident',
    'brecha',
    '网络安全',
    '500+',
    500,
    92,
    '[{"title":"Grupo Cooperativo Cajamar detecta un incidente de seguridad sin afectar a cuentas bancarias","url":"https://www.ideal.es/almeria/almeria/grupo-cooperativo-cajamar-detecta-incidente-seguridad-afecte-20261222201516-nt.html","source":"Ideal","snippet":"Spanish banking group Cajamar activates emergency security protocols and notifies regulators after detecting a cyber incident, reporting no impact to core customer accounts."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_2000_cajamar_bank_security_incident',
    '2026-12-22T20:07:00.000Z',
    '2026-12-22T20:07:00.000Z',
    '2026-12-22T20:07:00.000Z'
  ),
  (
    'tt_20261222_2000_israel_thousands_businesses_cyber_wave',
    '2026-12-22:IL:israel-thousands-businesses-cyber-wave',
    'IL',
    'israel-thousands-businesses-cyber-wave',
    'הונאה',
    '网络安全',
    '500+',
    500,
    93,
    '[{"title":"Thousands of Israeli businesses hit by wave of cyberattacks and online fraud in 10 days","url":"https://www.globes.co.il/news/article.aspx?did=1001568581","source":"Globes","snippet":"Globes reports a 10-day surge of cyberattacks and digital fraud targeting thousands of Israeli businesses, raising alarms over SME security."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_2000_israel_thousands_businesses_cyber_wave',
    '2026-12-22T20:08:00.000Z',
    '2026-12-22T20:08:00.000Z',
    '2026-12-22T20:08:00.000Z'
  ),
  (
    'tt_20261222_2000_korea_ai_drone_disaster_platform',
    '2026-12-22:KR:korea-ai-drone-disaster-platform',
    'KR',
    'korea-ai-drone-disaster-platform',
    '재난문자',
    'AI应用',
    '200+',
    200,
    92,
    '[{"title":"South Korea launches AI climate disaster prediction platform and drone telemetry integration","url":"https://www.yna.co.kr/view/AKR20261222062700530","source":"Yonhap News","snippet":"South Korea''s Ministry of the Interior and Safety unveils next-year smart safety initiatives centered on an AI climate disaster platform and real-time drone data links."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_2000_korea_ai_drone_disaster_platform',
    '2026-12-22T20:09:00.000Z',
    '2026-12-22T20:09:00.000Z',
    '2026-12-22T20:09:00.000Z'
  ),
  (
    'tt_20261222_2000_emtech_predics_rcs_stealth_sim',
    '2026-12-22:AU:emtech-predics-rcs-stealth-sim',
    'AU',
    'emtech-predics-rcs-stealth-sim',
    'radar',
    '工业软件',
    '100+',
    100,
    91,
    '[{"title":"Emtech Bilisim launches Predics, a domestic radar cross-section simulation tool for stealth analysis","url":"https://ssbulten.com.tr/en/gundem/detay/emtech-bilisim-launches-predics-a-domestic-radar-cross-section-simulation-tool-for-stealth-analysis--33809","source":"ssbulten.com.tr","snippet":"Turkish tech firm Emtech Bilisim unveils Predics, an indigenous high-frequency RCS electromagnetic simulation tool for stealth engineering."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_2000_emtech_predics_rcs_stealth_sim',
    '2026-12-22T20:10:00.000Z',
    '2026-12-22T20:10:00.000Z',
    '2026-12-22T20:10:00.000Z'
  ),
  (
    'tt_20261222_2000_emirates_dxb_electric_high_loader',
    '2026-12-22:ZA:emirates-dxb-electric-high-loader',
    'ZA',
    'emirates-dxb-electric-high-loader',
    'emirates',
    '电动化',
    '100+',
    100,
    89,
    '[{"title":"Emirates Flight Catering puts first fully electric high-loader in service at DXB","url":"https://www.aerotime.aero/articles/emirates-flight-catering-puts-first-fully-electric-high-loader-in-service-at-dxb","source":"AeroTime","snippet":"Emirates Flight Catering deploys the Middle East''s first fully electric catering high-loader at Dubai International Airport to test electric GSE in extreme heat."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_2000_emirates_dxb_electric_high_loader',
    '2026-12-22T20:11:00.000Z',
    '2026-12-22T20:11:00.000Z',
    '2026-12-22T20:11:00.000Z'
  ),
  (
    'tt_20261222_2000_us_weather_forecasting_modernization_act',
    '2026-12-22:AU:us-weather-forecasting-modernization-act',
    'AU',
    'us-weather-forecasting-modernization-act',
    'weather radar',
    '气象科技',
    '200+',
    200,
    92,
    '[{"title":"Congress Passes Weather Forecasting Modernization Act","url":"https://eos.org/research-and-developments/congress-passes-weather-forecasting-modernization-act","source":"Eos","snippet":"U.S. House passes the Weather Research and Forecasting Innovation Reauthorization Act of 2026 funding next-generation weather radar and AI-integrated forecasting."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_2000_us_weather_forecasting_modernization_act',
    '2026-12-22T20:12:00.000Z',
    '2026-12-22T20:12:00.000Z',
    '2026-12-22T20:12:00.000Z'
  ),
  (
    'tt_20261222_2000_ps5_pro_900_upgrade_debate',
    '2026-12-22:SE:ps5-pro-900-upgrade-debate',
    'SE',
    'ps5-pro-900-upgrade-debate',
    'ps5 pro',
    '主机游戏',
    '100+',
    100,
    89,
    '[{"title":"After 5 years with the PS5, these are the 4 reasons why I won''t upgrade to the Pro","url":"https://www.bgr.com/2347242/reasons-why-wont-upgrade-ps5-pro/","source":"BGR","snippet":"BGR examines why many five-year PS5 owners are skipping the $900 disc-less PS5 Pro mid-cycle refresh to wait for the next generation."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_2000_ps5_pro_900_upgrade_debate',
    '2026-12-22T20:13:00.000Z',
    '2026-12-22T20:13:00.000Z',
    '2026-12-22T20:13:00.000Z'
  ),
  (
    'tt_20261222_2000_gta6_story_dlc_unused_areas',
    '2026-12-22:DK:gta6-story-dlc-unused-areas',
    'DK',
    'gta6-story-dlc-unused-areas',
    'grand theft auto vi',
    '游戏开发',
    '100+',
    100,
    90,
    '[{"title":"GTA 6 Story Expansion Clues: Unused Map Areas and Actor Comments Spark DLC Speculation","url":"https://www.cnet.com/tech/gaming/gta-6-story-expansion/","source":"CNET","snippet":"Discovery of unused map zones in GTA 6 alongside cast remarks fuels speculation that Rockstar may return to single-player story DLC."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_2000_gta6_story_dlc_unused_areas',
    '2026-12-22T20:14:00.000Z',
    '2026-12-22T20:14:00.000Z',
    '2026-12-22T20:14:00.000Z'
  ),
  (
    'tt_20261222_2000_avengers_doomsday_post_credits_backlash',
    '2026-12-22:IT:avengers-doomsday-post-credits-backlash',
    'IT',
    'avengers-doomsday-post-credits-backlash',
    'infinity',
    '数字娱乐',
    '500+',
    500,
    90,
    '[{"title":"Disney opens Avengers: Doomsday post-credits scene to standard screens after fan backlash","url":"https://www.bbc.com/news/articles/cwy7780gjj2do","source":"BBC","snippet":"Disney reverses course and unlocks the Avengers: Doomsday post-credits scene for all standard theaters after restricting it to premium Infinity Vision screens sparked outrage."},{"title":"Avengers: Doomsday Audience Reviews","url":"https://editorial.rottentomatoes.com/article/avengers-doomsday-audience-reviews/","source":"Rotten Tomatoes","snippet":"Audience review roundup tracking viewer reactions and backlash surrounding Avengers: Doomsday."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_2000_avengers_doomsday_post_credits_backlash',
    '2026-12-22T20:15:00.000Z',
    '2026-12-22T20:15:00.000Z',
    '2026-12-22T20:15:00.000Z'
  ),
  (
    'tt_20261222_2000_lucy_guo_givespree_p2p_wishes',
    '2026-12-22:CA:lucy-guo-givespree-p2p-wishes',
    'CA',
    'lucy-guo-givespree-p2p-wishes',
    'lucy guo',
    '硅谷创投',
    '100+',
    100,
    89,
    '[{"title":"Billionaire Lucy Guo is granting strangers'' Christmas wishes on GiveSpree","url":"https://fortune.com/2026/12/19/billionaire-lucy-guo-granting-strangers-christmas-wishes-from-rent-botox-designer-shoes-givespree/","source":"Fortune","snippet":"Scale AI cofounder Lucy Guo pays nearly $22,000 in strangers'' bills via peer-to-peer wish-granting app GiveSpree since December 1."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_2000_lucy_guo_givespree_p2p_wishes',
    '2026-12-22T20:16:00.000Z',
    '2026-12-22T20:16:00.000Z',
    '2026-12-22T20:16:00.000Z'
  ),
  (
    'tt_20261222_2000_brazil_cnh_digital_reform_bottleneck',
    '2026-12-22:BR:brazil-cnh-digital-reform-bottleneck',
    'BR',
    'brazil-cnh-digital-reform-bottleneck',
    'carteira de motorista',
    '政务数字化',
    '100+',
    100,
    90,
    '[{"title":"CNH do Brasil completa um ano com economia bilionaria, alta nas inscricoes e gargalo na emissao","url":"https://g1.globo.com/carros/noticia/2026/12/22/cnh-do-brasil.ghtml","source":"G1","snippet":"One year into Brazil''s digital driver''s license reform, citizens saved R$8.2B and applications surged 220%, yet issued licenses grew under 15% due to offline bottlenecks."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_2000_brazil_cnh_digital_reform_bottleneck',
    '2026-12-22T20:17:00.000Z',
    '2026-12-22T20:17:00.000Z',
    '2026-12-22T20:17:00.000Z'
  ),
  (
    'tt_20261222_2000_japan_korea_oecd_gdp_per_capita',
    '2026-12-22:KR:japan-korea-oecd-gdp-per-capita',
    'KR',
    'japan-korea-oecd-gdp-per-capita',
    '국내총생산',
    '全球经济',
    '200+',
    200,
    89,
    '[{"title":"Japan''s nominal GDP per capita ranks 23rd in OECD at $36,414, edging past South Korea by $6","url":"https://www.khan.co.kr/article/202612222243001","source":"Kyunghyang Shinmun","snippet":"Japan Cabinet Office data shows Japan''s dollar-denominated GDP per capita at $36,414—23rd among 38 OECD countries—narrowly overtaking South Korea by $6 after three years."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_2000_japan_korea_oecd_gdp_per_capita',
    '2026-12-22T20:18:00.000Z',
    '2026-12-22T20:18:00.000Z',
    '2026-12-22T20:18:00.000Z'
  ),
  (
    'tt_20261222_2000_korea_seocheon_m42_earthquake_alert',
    '2026-12-22:KR:korea-seocheon-m42-earthquake-alert',
    'KR',
    'korea-seocheon-m42-earthquake-alert',
    '한국 지진',
    '地震预警',
    '10000+',
    10000,
    95,
    '[{"title":"Magnitude 4.2 earthquake strikes Seocheon, South Chungcheong; emergency alerts sent nationwide","url":"https://www.hankyung.com/article/2026122265067","source":"Hankyung","snippet":"A late-night magnitude 4.2 earthquake near Seocheon triggers rapid emergency disaster text alerts across South Korea."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_2000_korea_seocheon_m42_earthquake_alert',
    '2026-12-22T20:19:00.000Z',
    '2026-12-22T20:19:00.000Z',
    '2026-12-22T20:19:00.000Z'
  ),
  (
    'tt_20261222_2000_line_39_free_stickers_holiday_growth',
    '2026-12-22:TW:line-39-free-stickers-holiday-growth',
    'TW',
    'line-39-free-stickers-holiday-growth',
    '免費 貼圖',
    '社交产品',
    '100+',
    100,
    88,
    '[{"title":"冬至聖誕季 LINE 39 組免費貼圖限時下載整理","url":"https://www.nownews.com/news/6902724","source":"NOWnews","snippet":"39 free holiday LINE sticker packs spark downloads across Taiwan as brands leverage friend-add unlock mechanics for private-domain growth."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_2000_line_39_free_stickers_holiday_growth',
    '2026-12-22T20:20:00.000Z',
    '2026-12-22T20:20:00.000Z',
    '2026-12-22T20:20:00.000Z'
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
