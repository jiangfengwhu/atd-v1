-- Idempotent seed migration for 2026-12-23 10:00 UTC batch of 20 AI-polished Chinese trend posts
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
    'trend_20261223_1000_ai_enabled_cyberattacks_exponential_surge_bloomberg',
    'official_trends',
    'AI 驱动网络攻击呈指数级激增！安全厂商与政企机构不堪重负，银行业深陷「快补怕宕机、慢补遭入侵」两难'
      || char(10) || char(10)
      || '据 Yahoo 財經引述彭博社报道，Palo Alto Networks 等头部网络安全厂商监测显示，借助 AI 辅助漏洞挖掘与自动化武器化的网络攻击正呈指数级攀升，全年披露与发现的漏洞总量较 2025 年（约 48,150 个）大幅跃升。当 PHP 等核心基础设施曝出高危漏洞时，不少政企机构甚至被迫临时关停业务以抢在自动化攻击落地前完成修补，银行业则面临「修补慢被攻破、修补快引发生产宕机」的严峻两难。'
      || char(10) || char(10)
      || '深度观察：这轮安全危机最本质的变化，是「漏洞披露到全网自动化利用」的时间窗口（Time-to-Exploit）已被大模型压缩至小时级甚至分钟级。过去依赖人工逆向 PoC、按月度维护窗口推进变更的传统漏洞治理（Patch Management）彻底失灵：一旦上游基础组件出现远程代码执行漏洞，攻击方的 AI Agent 就能批量生成扫描与利用脚本并对公网资产实施地毯式打击。对于银行与关键基础设施而言，破局之道在于把「热补丁/虚拟补丁（WAF/RASP 规则秒级下发）」、不可变基础设施蓝绿滚动发布与自动化灰度回滚做成常态化工程能力，才能在不牺牲可用性的前提下跑赢 AI 攻击节奏。'
      || char(10) || char(10)
      || '讨论引导：面对 AI 自动化漏洞利用把修补窗口压到极致的新常态，你认为关键业务系统更应该优先建设「WAF/RASP 虚拟补丁与纵深隔离」，还是把核心精力投入到「零停机自动化灰度发布与快速回滚」流水线？'
      || char(10) || char(10)
      || '#网络安全 #AI攻防 #漏洞治理 #企业防护'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Yahoo 財經（引述彭博）: https://hk.finance.yahoo.com/news/%E5%80%9F%E5%8A%A9ai%E7%9A%84%E7%B6%B2%E7%B5%A1%E6%94%BB%E6%93%8A%E5%91%88%E6%8C%87%E6%95%B8%E7%B4%9A%E6%88%90%E9%95%B7-%E7%B6%B2%E7%B5%A1%E5%AE%89%E5%85%A8%E5%85%AC%E5%8F%B8%E5%92%8C%E5%8F%97%E5%AE%B3%E6%A9%9F%E6%A7%8B%E4%B8%8D%E5%A0%AA%E9%87%8D%E8%B2%A0-185035957.html',
    'https://s.yimg.com/lo/mysterio/api/853e1b5e163982442e75099e1a387783ea96e852a702cefc54ab0393332568df/lightyear_networkapi/resizefill_w1200%3Bquality_80%3Bformat_webp/https%3A%2F%2Fmedia.zenfs.com%2Fko%2Fbloomberg_chinese_traditional_757%2F9afde91bb34bbe649283d24c6e4291ac.jpg',
    '["网络安全","AI攻防","漏洞治理","企业防护"]',
    0,
    0,
    '2026-12-23T10:01:00.000Z',
    '2026-12-23T10:01:00.000Z'
  ),
  (
    'trend_20261223_1000_deutsche_telekom_email_credential_stuffing_protection',
    'official_trends',
    '德国电信（Deutsche Telekom）紧急锁定部分客户邮箱！海量被盗凭证在暗网流通引发高频撞库，官方敦促用户升级认证'
      || char(10) || char(10)
      || '据德国主流门户媒体 T-Online 报道，德国电信（Deutsche Telekom）近期监测到针对旗下电子邮箱账户的恶意登录尝试显著激增。由于互联网与黑灰产渠道流通着大量来自其他平台泄露的被盗账号密码，德国电信已主动对部分高风险客户邮箱采取限制访问保护措施，并要求受影响用户尽快更换密码、切换至更安全的身份认证配置。'
      || char(10) || char(10)
      || '深度观察：电子邮箱在现代数字身份体系中扮演着「万能重置枢纽」的角色——一旦邮箱被撞库攻破，攻击者便可顺藤摸瓜重置网银、电商、云服务与社交媒体的登录凭证，造成连锁失陷。运营商邮箱尤其容易沦为撞库重灾区，一方面因为许多老用户长期在多个站点复用同一套密码，另一方面传统的 IMAP/SMTP 客户端协议往往不支持交互式双因素认证（2FA），容易成为绕过网页端风控的侧翼通道。彻底根治撞库，必须在服务端落地泄露凭证库实时比对（Breached Password Detection）、异常地理位置与设备指纹熔断，并逐步淘汰明文协议密码、全面过渡到 Passkey 与 OAuth2 专属应用令牌。'
      || char(10) || char(10)
      || '讨论引导：你现在的核心主邮箱是否已经开启了硬件密钥/Passkey 或独立验证器 App？面对很多老旧邮件客户端仍依赖传统 IMAP/SMTP 密码的现状，你会选择停用传统协议还是使用独立应用专用密码？'
      || char(10) || char(10)
      || '#账号安全 #德国电信 #撞库防护 #身份认证'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- T-Online: https://www.t-online.de/digital/aktuelles/id_101590040/telekom-beobachtet-vermehrt-angriffe-auf-e-mail-postfaecher.html',
    'https://images.t-online.de/2026/12/-yQwTS98Uykp/0x230:4409x2480/fit-in/1200x0/image.jpg',
    '["账号安全","德国电信","撞库防护","身份认证"]',
    0,
    0,
    '2026-12-23T10:02:00.000Z',
    '2026-12-23T10:02:00.000Z'
  ),
  (
    'trend_20261223_1000_poland_kir_clearing_house_cyberattack_pesel_breach',
    'official_trends',
    '波兰国家清算所（KIR）证实遭遇黑客攻击！国民识别号 PESEL 与身份证件号码面临泄露风险，欧洲金融外围服务隔离引热议'
      || char(10) || char(10)
      || '据波兰财经媒体 Money.pl 报道，承担波兰银行业核心资金清算与数字信任服务的波兰国家清算所（Krajowa Izba Rozliczeniowa，简称 KIR）披露，其系统于 2026 年 12 月 15 日遭遇黑客攻击，导致旗下部分服务的客户数据机密性受损，波兰国民识别号（PESEL）与身份证件号码等高敏身份信息面临外泄风险。'
      || char(10) || char(10)
      || '深度观察：国家级金融清算机构的核心支付账本通常运行在高度隔离的专网与硬件加密机（HSM）之后，但围绕主清算网络衍生出的电子签名、身份核验、客户门户等「外围增值服务」却常常面向公网开放，成为攻击者「绕道侧翼、直取高敏 PII 数据」的突破口。更棘手的是，像 PESEL 国民识别号与证件编号这类法定身份标识属于「终身不可变更凭据」——不像银行卡号可以挂失重发，一旦泄露便会长期滋生身份冒用与远程信贷欺诈风险。这也印证了欧盟《数字运营韧性法案》（DORA）为何反复强调金融基础设施必须对周边子系统实施零信任微隔离与最小化明文落盘。'
      || char(10) || char(10)
      || '讨论引导：当国家级清算机构的外围服务也难以独善其身，你认为面向公众的身份核验体系是否应该全面推行「可撤销的匿名化凭证/零知识证明」，以彻底替代直接流转终身不变的身份证号？'
      || char(10) || char(10)
      || '#网络安全 #金融基础设施 #数据泄露 #波兰'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Money.pl: https://www.money.pl/gospodarka/hakerzy-uderzyli-w-serwis-kir-zagrozone-pesel-e-i-numery-dowodow-7364634400037344a.html',
    'https://v.wpimg.pl/MjliOGQyYgsNCzl0fgJvHk5TbS44W2FIGUt1ZX5IdFhcEWAhOBUoGAkZIGk2CzgaDR4_aSEVYgscAGAxYFYpAx8ZIyYoVigHDgwraDNOeAgJXHh2fEF_Xg1EeyVmSGBSWlp8ajcaLlhVC3cjY0opC04U',
    '["网络安全","金融基础设施","数据泄露","波兰"]',
    0,
    0,
    '2026-12-23T10:03:00.000Z',
    '2026-12-23T10:03:00.000Z'
  ),
  (
    'trend_20261223_1000_spain_dgt_sede_electronica_cyberattack_alert',
    'official_trends',
    '西班牙交通总局（DGT）电子政务门户再成网络攻击目标！车主数据保护与公共服务连续性面临双重压力测试'
      || char(10) || char(10)
      || '据西班牙主流新闻台 laSexta Noticias（atresplayer）报道，西班牙交通总局（DGT）电子政务门户（Sede Electrónica）近日遭遇新一轮网络攻击警报。作为承载全国驾照管理、车辆登记与罚单缴纳的核心政务入口，此次事件再度引发公众对车主敏感数据防护以及公共数字服务连续性的高度关注。'
      || char(10) || char(10)
      || '深度观察：交通管理部门的电子政务系统是典型的「高集中度、高关联度」数据金库——一张表里往往同时聚合了车主的真实姓名、家庭住址、驾照状态、车辆识别码（VIN）与保单记录，且面向全国数千万驾驶人提供全天候线上办理接口。从工程架构看，许多政务门户历经十余年迭代，存在大量遗留组件、第三方外包接口与复杂的跨部门权限委托链条；一旦前端认证网关或查询 API 缺乏严格的细粒度速率限制与单次返回脱敏策略，就容易遭遇批量拖库或勒索中断。政务云现代化不仅要「上云」，更需要把静态敏感库与面向公众的业务查询面做彻底的读写隔离与审计追踪。'
      || char(10) || char(10)
      || '讨论引导：电子政务「一网通办」极大方便了民众办事，但也让敏感民生数据高度集中。你认为政务系统应该如何在「极致办事便捷度」与「分库隔离、强实名鉴权」之间划出最合理的安全红线？'
      || char(10) || char(10)
      || '#政务安全 #网络安全 #西班牙 #数字基础设施'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- atresplayer (laSexta Noticias): https://www.atresplayer.com/lasexta/noticias/noticias-2/clips/nuevo-ataque-ciberseguridad-esta-vez-dgt_6b29ae699a8bb0e4f5bdd90c/',
    'https://imagenes.atresplayer.com/atp/clipping/cmsimages01/2025/05/19/E61EBC22-A623-460A-84A4-21C8DE30F1D6//720x540.jpg',
    '["政务安全","网络安全","西班牙","数字基础设施"]',
    0,
    0,
    '2026-12-23T10:04:00.000Z',
    '2026-12-23T10:04:00.000Z'
  ),
  (
    'trend_20261223_1000_nvidia_jensen_huang_israel_mega_ai_conference',
    'official_trends',
    '黄仁勋或亲赴以色列出席大型技术峰会！英伟达评估在以举办重量级 AI 盛会，高速互连研发心脏地位再获凸显'
      || char(10) || char(10)
      || '据以色列财经媒体 Globes（גלובס）报道，英伟达（NVIDIA）正在评估于以色列举办一场超大规模技术峰会，并计划由 CEO 黄仁勋亲自出席。消息人士指出，这一动向充分凸显了以色列研发中心及持续扩张的本地园区在英伟达全球 AI 基础设施版图中的核心战略地位。'
      || char(10) || char(10)
      || '深度观察：外界谈论英伟达时往往聚焦于 GPU 算力本身，但真正让英伟达在万卡、十万卡级 AI 超级集群时代构筑护城河的，很大程度上源于其收购 Mellanox 后在以色列深耕的高速网络互连体系——包括 InfiniBand、Spectrum-X 以太网交换芯片、BlueField DPU 以及下一代硅光（CPO）互连研发。随着大模型训练与推理全面进入「集群即计算机（Data Center as a Computer）」阶段，单卡算力瓶颈正快速向卡间通信带宽与网络拥塞控制转移。英伟达持续重注以色列研发重镇并考虑举办旗舰级开发者大会，既是在稳固核心网络芯片人才底座，也是在强化从芯片、网络到软件栈（CUDA/NCCL）的全栈生态向心力。'
      || char(10) || char(10)
      || '讨论引导：在十万卡级 AI 算力集群竞赛中，你认为决定英伟达长期护城河的最硬壁垒，究竟是「GPU 芯片与 CUDA 软件生态」，还是以 InfiniBand/NVLink/Spectrum-X 为代表的「全栈高速网络互连能力」？'
      || char(10) || char(10)
      || '#英伟达 #黄仁勋 #AI算力 #研发生态'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Globes (גלובס): https://www.globes.co.il/news/article.aspx?did=1001568372',
    'https://res.cloudinary.com/globes/image/upload/v1797857279/800_azfu3u.jpg',
    '["英伟达","黄仁勋","AI算力","研发生态"]',
    0,
    0,
    '2026-12-23T10:05:00.000Z',
    '2026-12-23T10:05:00.000Z'
  ),
  (
    'trend_20261223_1000_samsung_tsmc_foundry_demand_semiconductor_cycle',
    'official_trends',
    '三星电子与台积电同步释放产能积极信号！全球先进制程仍在追赶 AI 芯片需求，上游光刻与晶圆设备预期持续升温'
      || char(10) || char(10)
      || '据财经分析媒体 The Motley Fool 报道，全球两大晶圆代工巨头三星电子（005930）与台积电最新释放的产能规划与订单信号显示，面向 AI 加速器与高性能计算（HPC）的先进制程产能依然处于追赶强劲需求的紧平衡状态。这一趋势正持续传导至上游半导体设备端，带动 EUV 光刻机、刻蚀与先进封装设备产业链预期升温。'
      || char(10) || char(10)
      || '深度观察：半导体产业的资本开支（CapEx）周期与 AI 算力基础设施扩张正在形成罕见的强共振。在 2nm/GAA 晶体管架构演进、背面供电网络（BSPDN）引入以及 CoWoS/HBM 堆叠封装复杂度飙升的背景下，每一代先进制程对单座晶圆厂的设备密度与资本投入要求都在成倍抬升。即便消费电子需求存在季节性波动，云厂商自研 ASIC 与新一代 AI GPU 的持续流片依然把台积电与三星的尖端节点排产拉满，而真正的「卖水人」——掌握高数值孔径（High-NA）EUV、原子层沉积与先进检测设备的上游寡头——正享有极高的订单能见度与议价权。'
      || char(10) || char(10)
      || '讨论引导：在 2nm 先进制程与 AI 芯片扩产大潮下，你认为未来两到三年半导体产业链中确定性最高、最抗波动的环节是「晶圆代工龙头」、「HBM 存储芯片」还是「上游光刻与晶圆制造设备商」？'
      || char(10) || char(10)
      || '#半导体 #三星电子 #台积电 #先进制程'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- The Motley Fool: https://www.fool.com/investing/2026/12/21/samsung-and-tsmc-just-shared-great-news-for-this-top-semiconductor-stock/',
    'https://g.foolcdn.com/image/?url=https%3A%2F%2Fcdn.content.foolcdn.com%2Fimages%2F1umn9qeh%2Fproduction%2F869430aff29dc8775c5eb3a838beaa995d37de2d-1280x853.jpg&w=1200&op=resize',
    '["半导体","三星电子","台积电","先进制程"]',
    0,
    0,
    '2026-12-23T10:06:00.000Z',
    '2026-12-23T10:06:00.000Z'
  ),
  (
    'trend_20261223_1000_taiwan_abf_substrate_trio_pcb_morgan_stanley_warning',
    'official_trends',
    '台股「ABF 载板三雄」全面重挫！南电跌停、景硕大跌 8%，摩根士丹利点名 PCB 营运隐忧触发供应链估值重估'
      || char(10) || char(10)
      || '据 Yahoo 股市引述 FTNN 新闻网报道，受美股科技板块回调及摩根士丹利最新研报点名部分 PCB 厂存在三项营运隐忧影响，台股 12 月 23 日盘中硬件供应链显著承压。其中素有「载板三雄」之称的 ABF 载板龙头全线走弱，景硕盘中大跌 8%、南电更遭掼压至跌停，被大摩点名的 PCB 个股亦重挫逾 9%。'
      || char(10) || char(10)
      || '深度观察：这波剧烈回调揭示了 AI 硬件供应链一个残酷却真实的工程规律——「需求爆发」并不自动等于「载板与 PCB 厂商立刻兑现高毛利」。随着 AI 服务器主芯片向超大尺寸封装与多芯粒（Chiplet）演进，高多层 ABF 载板的面积、层数与布线密度急剧拉升，直接带来了良率爬坡困难、材料热翘曲控制挑战以及前期昂贵设备折旧压力；与此同时，下游消费级 PC 与传统服务器需求修复偏缓，导致中低端载板产能仍面临价格竞争。资本市场正在从「只要沾边 AI 概念就给高估值」，转向严苛检验良率曲线、高端产能利用率与实际毛利率兑现周期。'
      || char(10) || char(10)
      || '讨论引导：AI 服务器对高端 ABF 载板和超多层 PCB 的技术门槛越提越高，你认为这轮回调是「良率与扩产阵痛带来的短期错杀」，还是说明 AI 硬件中游封装载板环节正进入产能消化与分化期？'
      || char(10) || char(10)
      || '#半导体封装 #ABF载板 #台股 #硬件供应链'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Yahoo 股市（FTNN 新闻网）: https://tw.stock.yahoo.com/news/%E8%BC%89%E6%9D%BF%E4%B8%89%E9%9B%84-%E5%85%A8%E9%9D%A2%E8%B5%B0%E5%BC%B1-%E6%99%AF%E7%A2%A9%E5%A4%A7%E8%B7%8C8-%E5%8D%97%E9%9B%BB%E6%91%9C%E8%B7%8C%E5%81%9C-%E5%A4%A7%E6%91%A9%E9%BB%9E%E5%90%8Dpcb-021500374.html',
    'https://s.yimg.com/lo/mysterio/api/1a3973a9ac3b7da292f8b1e196c97f93f5cb330b209fdcaa85d3dcf7ea9ad5e8/lightyear_networkapi/resizefill_w1200%3Bquality_80%3Bformat_jpg/https%3A%2F%2Fmedia.zenfs.com%2Fzh-tw%2Fftnn_com_tw_939%2F8f813de1749cf5a17e4e747d3f38eaa8.jpg_up.jpg',
    '["半导体封装","ABF载板","台股","硬件供应链"]',
    0,
    0,
    '2026-12-23T10:07:00.000Z',
    '2026-12-23T10:07:00.000Z'
  ),
  (
    'trend_20261223_1000_rare_earth_export_restrictions_chip_controls_reuters',
    'official_trends',
    '芯片管制博弈再升级！路透称中方正评估更严格稀土出口限制选项，全球精密制造与半导体上游供应链拉响警报'
      || char(10) || char(10)
      || '据挪威财经媒体 E24 引述路透社报道，在美国国会推动加码芯片出口管制措施的背景下，中方正在评估针对稀土材料采取更严格出口限制的政策选项。消息一出立即引发全球半导体、新能源汽车电机与精密制造产业链的高度警觉，上游关键矿产的供应稳定性再度成为市场焦点。'
      || char(10) || char(10)
      || '深度观察：在高度全球化的高科技制造体系中，「先进制程芯片/EDA 工具」与「关键矿产/冶炼分离产能」构成了相互钳制的供应链双锚。稀土并非地壳中绝对稀缺，真正难以在短期内复制的是高纯度萃取分离工艺、环保合规成本以及完整的永磁体加工集群——而这些材料恰恰深度嵌入半导体抛光液、光刻机精密电磁驱动、数据中心散热与风电/电动车永磁电机之中。当出口管制从终端成品延伸至最底层元素周期表，跨国硬件企业不得不重新评估安全库存周期、推动无稀土或低重稀土替代材料研发，并承受更高的「去风险化」供应链溢价。'
      || char(10) || char(10)
      || '讨论引导：随着半导体出口管制与稀土等关键矿产限制相互交织，你认为全球高科技硬件产业最终会加速走向「两套平行独立供应链」，还是会倒逼材料科学与无稀土电机/替代工艺迎来跨越式突破？'
      || char(10) || char(10)
      || '#半导体供应链 #稀土出口 #科技博弈 #关键矿产'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- E24（引述路透社）: https://e24.no/boers-og-finans/i/j3z7me/reuters-vurderer-eksportforbud-paa-sjeldne-jordarter',
    'https://akamai.vgc.no/v2/images/b8fb58e8-5903-3882-95e6-9c928f5b1d49?fit=crop&h=675&upscale=true&w=1200&s=e729944680f2fa8c41312261aa402b3f3ffa19c1',
    '["半导体供应链","稀土出口","科技博弈","关键矿产"]',
    0,
    0,
    '2026-12-23T10:08:00.000Z',
    '2026-12-23T10:08:00.000Z'
  ),
  (
    'trend_20261223_1000_bravida_atnorth_stockholm_kista_datacenter_order',
    'official_trends',
    '超 18 亿瑞典克朗大单落地！Bravida 携手 atNorth 承建斯德哥尔摩 Kista 新数据中心，北欧绿色 AI 算力基建全速扩张'
      || char(10) || char(10)
      || '据瑞典主流资讯平台 Omni 报道，北欧机电与建筑安装巨头 Bravida 已与北欧数据中心运营商 atNorth 正式签署总包协议，将为后者位于斯德哥尔摩北部 Kista 科技园的新建数据中心提供全套机电安装与土建工程服务，合同总金额超过 18 亿瑞典克朗，彰显欧洲 AI 与高性能计算算力基建的强劲扩张势头。'
      || char(10) || char(10)
      || '深度观察：当欧洲核心枢纽（如法兰克福、阿姆斯特丹、都柏林）频频遭遇电网接入排队与能耗指标紧缺时，北欧正凭借三大工程红利成为欧洲 AI 算力与 HPC 集群的首选承载地：一是水电、风电与核电构成的低成本零碳电力供给；二是常年凉爽气候带来的天然自由冷却（Free Cooling）优势与极低 PUE；三是完善的区域供热管网，可直接将液冷机柜排出的高品位余热回收用于城市冬季供暖，把 AI 算力中心的「散热成本」转化为社区热力资产。像 Bravida 这类具备高压配电、液冷管道与暖通一体化交付能力的机电工程商，正成为 AI 基建周期里最稳健的受益者之一。'
      || char(10) || char(10)
      || '讨论引导：在单机柜功耗动辄突破 100kW 的 AI 算力时代，把大型训练集群建在北欧这类「低温 + 零碳水电 + 城市余热回收」地区已经成为大趋势。你认为未来国内外的算力中心布局，核心制约因素会是「芯片供给」还是「绿电与液冷基础设施」？'
      || char(10) || char(10)
      || '#数据中心 #AI基础设施 #北欧算力 #绿色能源'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Omni: https://omni.se/bravida-far-miljardorder-pa-datacenter-i-kista/a/pMp566',
    'https://gfx.omni.se/images/29121b6a-96ed-3b7f-9d49-7ef86591d619?h=720&tight=false&w=1280',
    '["数据中心","AI基础设施","北欧算力","绿色能源"]',
    0,
    0,
    '2026-12-23T10:09:00.000Z',
    '2026-12-23T10:09:00.000Z'
  ),
  (
    'trend_20261223_1000_korea_geochang_physical_ai_drone_robot_hub',
    'official_trends',
    '韩国居昌郡发力「物理 AI」赛道！正式组建 AI·无人机·机器人实证顾问团，航空航天与国防科研专家罕见齐聚'
      || char(10) || char(10)
      || '据韩联社（연합뉴스）报道，韩国庆尚南道居昌郡于 12 月 23 日正式启动「AI·无人机·机器人产业实证之都」顾问团，汇集了韩国航空宇宙产业（KAI）、大韩航空、国防科学研究所及多所高校的 16 位重量级专家。项目将以「物理 AI（Physical AI）」为核心抓手，全力打通技术研发、复杂实景测试与商业化落地生态。'
      || char(10) || char(10)
      || '深度观察：大语言模型在数字世界里已经卷到极致，下一场硬科技竞赛的主战场正全面转向能够感知并与真实物理世界交互的「物理 AI / 具身智能」。与纯软件模型不同，无人机与工业/特种机器人的最大瓶颈从来不是实验室里的仿真跑分，而是「Sim-to-Real（仿真到现实）」的巨大鸿沟——真实环境里的侧风扰动、复杂地形、电磁干扰、空域合规与极端工况失效恢复，必须依托开放空域与大规模实景测试场反复打磨。韩国地方政府联合航宇巨头与国防科研院所共建实证基地，本质上是用「低空空域资源 + 真实场景数据闭环」来抢占具身智能产业化的先发阵地。'
      || char(10) || char(10)
      || '讨论引导：从低空物流无人机到人形/工业机器人，你认为「物理 AI（具身智能）」要实现大规模商业落地，最先需要攻克的是「端侧多模态决策大模型」，还是「高可靠执行硬件与真实场景实证测试体系」？'
      || char(10) || char(10)
      || '#具身智能 #无人机 #机器人 #产学研实证'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- 韩联社（연합뉴스）: https://www.yna.co.kr/view/RPR20261223006600353',
    'https://img6.yna.co.kr/etc/inner/PR/2026/12/23/RPR20261223006600353_01_i_P4.jpg',
    '["具身智能","无人机","机器人","产学研实证"]',
    0,
    0,
    '2026-12-23T10:10:00.000Z',
    '2026-12-23T10:10:00.000Z'
  ),
  (
    'trend_20261223_1000_byd_uzbekistan_yuan_up_ckd_flash_charging_2027',
    'official_trends',
    '比亚迪乌兹别克斯坦工厂启动元 UP 全散件本地生产！年产能剑指 10 万辆翻倍，2027 年将铺开超快「闪充」网络'
      || char(10) || char(10)
      || '据中亚财经新闻网 UzDaily.uz 报道，比亚迪在乌兹别克斯坦吉扎克（Jizzakh）的本地制造基地已正式启动畅销纯电 SUV 车型元 UP（YUAN UP）的 CKD（全散件组装）本地化生产。比亚迪同时披露了雄心勃勃的扩张计划：拟将该工厂年产能翻倍至 10 万辆，并预计于 2027 年在乌兹别克斯坦全面铺开超快「闪充（Flash Charging）」补能网络。'
      || char(10) || char(10)
      || '深度观察：中国新能源车企的出海逻辑正在经历从「整车贸易出口（CBU）」向「本地化深度制造（CKD）+ 补能基础设施生态输出」的代际跃迁。从半散件（SKD）升级至全散件（CKD）本地冲压/焊接/总装，不仅能有效享受当地关税优惠与产业政策红利、降低跨国整车物流成本，更能辐射整个中亚及独联体周边市场；而配套输出 2027 年超快「闪充」网络更是点睛之笔——在电网改造相对滞后的新兴市场，通过「储能缓冲 + 高压超充桩」组合拳直接消除消费者的里程与补能焦虑，能将单一卖车生意升级为高粘性的能源与出行生态壁垒。'
      || char(10) || char(10)
      || '讨论引导：中国新能源车企出海已从单纯卖车升级到「本地 CKD 建厂 + 自建超充闪充网络」。你认为在中亚、东南亚、拉美等新兴市场，决定中国车企能否长期站稳脚跟的关键是「极致性价比车型」，还是「本地化售后与补能生态布局」？'
      || char(10) || char(10)
      || '#新能源汽车 #比亚迪 #出海制造 #超充技术'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- UzDaily.uz: https://www.uzdaily.uz/en/byd-begins-ckd-production-of-the-yuan-up-in-uzbekistan-plans-to-double-plant-capacity-to-100000-vehicles/',
    'https://www.uzdaily.uz/media/filer_public/04/20/042068d3-66e8-4eff-b9b4-54d37c1da98a/bydyuanupckd4_20261221143729.webp',
    '["新能源汽车","比亚迪","出海制造","超充技术"]',
    0,
    0,
    '2026-12-23T10:11:00.000Z',
    '2026-12-23T10:11:00.000Z'
  ),
  (
    'trend_20261223_1000_volkswagen_ig_metall_warning_strikes_2027',
    'official_trends',
    '大众汽车劳资谈判陷僵局！德国金属工业工会（IG Metall）宣布新年发起警告性罢工，欧洲传统车企转型阵痛加剧'
      || char(10) || char(10)
      || '据德国公共广播新闻网 tagesschau.de 报道，德国汽车巨头大众汽车（Volkswagen）与德国金属工业工会（IG Metall）之间的集体劳资谈判彻底陷入僵局。面对盈利承压，大众管理层力推大幅成本削减与组织架构重组；工会方面则坚持加薪诉求并已正式铺平道路，计划在新年伊始于多家工厂发起警告性罢工。'
      || char(10) || char(10)
      || '深度观察：大众汽车的劳资僵局，本质上是欧洲百年燃油车工业体系在「电动化 + 软件定义汽车（SDV）」双重浪潮下的结构性惯性冲突。燃油时代高度依赖精密发动机、变速箱产线与庞大本土高薪制造工人，而纯电平台零部件数量大幅缩减、价值重心向电池电化学与车载软件架构迁移，导致传统工厂产能过剩与高固定人力成本的矛盾集中爆发。叠加德国本土高昂的能源价格与劳资共决制度下极高的关厂与裁员摩擦成本，管理层的降本求生与工会的就业保障诉求形成尖锐对立，如何以更敏捷的研发组织与平台化降本跑赢转型窗口期，成为欧洲车企的生死考题。'
      || char(10) || char(10)
      || '讨论引导：传统工业巨头在向电动化与智能化转型时，往往背负着庞大的旧产能与刚性人力成本。你认为像大众这样的欧洲老牌车企，最终能通过深度重组与外部技术合作成功转身，还是会不可避免地让出全球主流市场份额？'
      || char(10) || char(10)
      || '#汽车工业 #大众汽车 #欧洲制造 #产业转型'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- tagesschau.de: https://www.tagesschau.de/wirtschaft/ig-metall-macht-weg-fuer-warnstreiks-frei-100.html',
    'https://images.tagesschau.de/image/6db64259-385e-4a9c-9d46-a79fe7a7aaf1/AAABopkYw90/AAABnSSvrFg/16x9-big/volkswagen-demonstration-100.jpg?width=1280',
    '["汽车工业","大众汽车","欧洲制造","产业转型"]',
    0,
    0,
    '2026-12-23T10:12:00.000Z',
    '2026-12-23T10:12:00.000Z'
  ),
  (
    'trend_20261223_1000_singapore_coe_cat_b_plunge_30_percent',
    'official_trends',
    '新加坡 B 组拥车证（COE）骤降 30% 至 90,001 新元！多数组别价格全线回落，配额调节与高价抑制效应显现拐点'
      || char(10) || char(10)
      || '据新加坡《海峡时报》（The Straits Times）报道，新加坡最新一轮拥车证（COE）公开投标结果揭晓，绝大多数车型组别中标价显著回落。其中涵盖中大型燃油车以及高功率纯电动车的 B 组（Cat B）拥车证价格单轮大跌 30%，一举回落至 90,001 新元，创下近期罕见跌幅，引发本地车市与购车族热议。'
      || char(10) || char(10)
      || '深度观察：新加坡的拥车证（COE）体系堪称全球城市交通治理中最精密的「总量封顶 + 动态拍卖定价（Cap-and-Trade）」市场机制——一张有效期十年的铁皮配额往往比车价本身更贵。此次 B 组价格大幅回调 30%，背后是三重市场力量的交汇：一是陆路交通管理局（LTA）通过提前释放未来报废周期配额平抑供需峰谷；二是前期飙破 10 万新元的极端高价直接劝退了大批刚需买家，造成车商展厅订单蓄水池见底；三是越来越多新能源车企针对新加坡市场专门推出 110kW 以下的「Cat A 定制动力版」，有效分流了原本挤在 B 组的电动车需求。'
      || char(10) || char(10)
      || '讨论引导：为了控制超大城市拥堵，新加坡用「十年期公开竞拍拥车证 + 极度发达的公共交通」替代了摇号与限行。你认为在超大城市交通治理中，「市场化高价竞拍（价高者得）」和「摇号/限行」哪种机制在效率与公平之间平衡得更好？'
      || char(10) || char(10)
      || '#智慧出行 #新加坡 #拥车证 #市场机制'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- The Straits Times: https://www.straitstimes.com/singapore/transport/most-coe-premiums-fall-cat-b-prices-down-30-to-90001',
    'https://cassette.sphdigital.com.sg/image/straitstimes/1c2a085dfe1896d5ab506c1a7a5e20c440398c42f46fabc445650850568f0968?t=og',
    '["智慧出行","新加坡","拥车证","市场机制"]',
    0,
    0,
    '2026-12-23T10:13:00.000Z',
    '2026-12-23T10:13:00.000Z'
  ),
  (
    'trend_20261223_1000_hang_seng_index_rebound_tech_ai_stocks_lead',
    'official_trends',
    '港股放量强势反弹！恒生指数收涨 1.63% 逼近 22,600 点，大市成交突破 1,825 亿港元、科技与 AI 概念领涨全场'
      || char(10) || char(10)
      || '据 Yahoo 財經引述鉅亨網报道，12 月 23 日香港股市迎来集体强势反弹：恒生指数全天走高，收涨 1.63% 报 22,593.49 点；恒生科技指数同步上扬 1.32% 报 3,592.58 点。值得注意的是，大市全日成交额显著放大至 1,825.86 亿港元，科技权重股与 AI 应用概念板块成为资金回流的核心主线。'
      || char(10) || char(10)
      || '深度观察：在年末海外圣诞假期临近、外资交投通常趋于清淡的窗口期，港股依然能打出逾 1,825 亿港元的放量阳线，释放了清晰的资金结构信号。一方面，经过前期震荡消化后，港股头部互联网与平台科技股兼具「低估值安全垫 + 高比例回购分红 + 充沛自由现金流」三重属性，对南向资金与长线配置盘具备极强吸引力；另一方面，市场对科技巨头的估值逻辑正从单纯的「电商/广告存量内卷」转向「云业务 AI 推理渗透率提升 + 原生 AI Agent 商业化变现」，一旦业绩端验证 AI 资本开支能够转化为云与生态增量收入，估值修复空间往往极具弹性。'
      || char(10) || char(10)
      || '讨论引导：面向 2027 年的科技股投资主线，你认为港股互联网与科技龙头能凭借「AI 应用落地 + 业绩回购」走出一轮持续性的估值重塑行情，还是仍以阶段性波段博弈为主？'
      || char(10) || char(10)
      || '#港股 #科技股 #AI概念 #资本市场'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Yahoo 財經（鉅亨網）: https://hk.finance.yahoo.com/news/%E6%B8%AF%E8%82%A1%E7%9B%A4%E5%BE%8C-%E5%BC%B7%E5%8B%A2%E5%8F%8D%E5%BD%88-%E6%81%92%E6%8C%87%E6%BC%B21-63-%E7%A7%91%E6%8A%80%E9%A1%9E%E8%82%A1%E8%88%87ai%E6%A6%82%E5%BF%B5%E5%BC%B7%E5%8B%A2%E9%A0%98%E6%BC%B2-083648041.html',
    'https://s.yimg.com/lo/mysterio/api/287074c0da60b4ab35247f0e04f94497fd41937c6d7b4dc962875be05c697211/lightyear_networkapi/resizefill_w1200%3Bquality_80%3Bformat_webp/https%3A%2F%2Fmedia.zenfs.com%2Fko%2Fcnyes_hk_559%2F0de7ade9e311a1ddf740b1a3c774f145.jpg',
    '["港股","科技股","AI概念","资本市场"]',
    0,
    0,
    '2026-12-23T10:14:00.000Z',
    '2026-12-23T10:14:00.000Z'
  ),
  (
    'trend_20261223_1000_bitcoin_2026_nearly_50_percent_drop_etf_slowdown',
    'official_trends',
    '比特币 2026 年累计跌幅逼近 47%！现货 ETF 与 Strategy 增持步伐放缓，加密资产与美股走势罕见脱钩'
      || char(10) || char(10)
      || '据 Yahoo Finance France 引述加密研究机构 OAK Research 最新报告报道，尽管机构采用范围仍在持续拓宽且全球主要股市整体表现稳健，但随着比特币现货 ETF 净流入以及大买家 Strategy 的增持节奏明显放缓，比特币在 2026 年年内累计跌幅已逼近 47%，较历史高点最大回撤达 63%，市场流动性结构正经历深刻重估。'
      || char(10) || char(10)
      || '深度观察：这轮深度回调彻底打破了「只要现货 ETF 获批、比特币就会单边慢牛且波动率永久消失」的线性幻想。恰恰相反，机构化与 ETF 化让比特币的边际定价权高度集中于少数合规资金通道和杠杆财库公司——当增量买盘（ETF 净申购与企业发债买币）处于高速扩张期时，流动性稀缺会迅速放大涨幅；而一旦机构再平衡、套利资金撤离或财库公司融资溢价收敛导致买盘放缓，缺乏内生现金流锚定的加密资产就会在衍生品去杠杆循环中暴露极高弹性。与此同时，比特币与走强的科技股出现明显背离，也说明市场在年末风险预算分配上更青睐具备真实盈利与 AI 成长逻辑的权益资产。'
      || char(10) || char(10)
      || '讨论引导：在比特币年内回撤近半、较历史高点跌去 63% 的背景下，你认为这只是加密市场四年周期与机构资金换手中的常规深度洗盘，还是说明数字资产在无现金流支撑下正面临长期估值重定价？'
      || char(10) || char(10)
      || '#加密货币 #比特币 #ETF资金流 #数字资产'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Yahoo Finance France（引述 OAK Research）: https://fr.finance.yahoo.com/actualites/bitcoin-passe-chuter-pr%C3%A8s-50-000544889.html',
    'https://s.yimg.com/lo/mysterio/api/0135c5135d2b0cb765ccb52cbe897de0ec72365705c68219d50f0b5170740fe1/lightyear_networkapi/resizefill_w1200%3Bquality_80%3Bformat_webp/https%3A%2F%2Fmedia.zenfs.com%2Ffr%2Fbenzinga_fr_221%2F19de9d08247882e855378c591391ee6a.jpg',
    '["加密货币","比特币","ETF资金流","数字资产"]',
    0,
    0,
    '2026-12-23T10:15:00.000Z',
    '2026-12-23T10:15:00.000Z'
  ),
  (
    'trend_20261223_1000_netflix_stock_death_cross_2027_targets_cut',
    'official_trends',
    'Netflix 股价腰斩逼近技术面「死亡交叉」！华尔街密集下调 2027 目标价，流媒体巨头再迎增长与内容投入大考'
      || char(10) || char(10)
      || '据财经分析机构 Invezz 报道，流媒体巨头 Netflix 股价已从 2025 年 6 月的阶段性高点（134.60 美元）大幅回落至 60.48 美元附近，技术形态上正逼近 50 日均线下穿 200 日均线的「死亡交叉」。面对增长放缓信号，多位华尔街分析师相继下调了 Netflix 的 2027 年目标价，市场重新审视其长期盈利模型。'
      || char(10) || char(10)
      || '深度观察：Netflix 过去两年依靠「打击密码共享 + 含广告低价套餐」打出了一波亮眼的付费用户红利，但随着一次性合规转化红利逐步消化，流媒体商业模式最底层的结构性难题再次浮出水面：内容是典型的「高固定成本、强时效折旧」资产——要留住全球数亿订阅用户的续费率并抵御 YouTube 短视频与体育直播平台的时长争夺，平台就必须年复一年投入巨额内容制作与版权采购预算。一旦用户净增放缓或广告变现单价（CPM）爬坡不及预期，高企的内容摊销就会立刻压制利润率预期，促使资本市场将流媒体估值从「高成长科技股」向「传统成熟传媒股」靠拢。'
      || char(10) || char(10)
      || '讨论引导：在短视频免费抢占注意力、各大流媒体轮番涨价的今天，你现在还会常年续订 Netflix 等长视频流媒体会员，还是只在有爆款剧集上线时「按月临时订阅、看完即取消」？'
      || char(10) || char(10)
      || '#流媒体 #Netflix #科技股 #商业模式'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Invezz: https://invezz.com/fi/uutiset/2026/12/18/netflixin-osake-lahestyy-kuolemanristia-analyytikot-leikkaavat-2027-tavoitehintoja/',
    'https://invezz-wp-media.lon1.digitaloceanspaces.com/2026/12/Netflix-HQ.png',
    '["流媒体","Netflix","科技股","商业模式"]',
    0,
    0,
    '2026-12-23T10:16:00.000Z',
    '2026-12-23T10:16:00.000Z'
  ),
  (
    'trend_20261223_1000_ea_play_xbox_annual_membership_subscription_pricing',
    'official_trends',
    '29.99 美元畅玩一整年！Xbox 平台 EA Play 12 个月数字年卡岁末大促，拆解主机游戏订阅制的分层定价与留存博弈'
      || char(10) || char(10)
      || '据科技消费导购媒体 The Inventory 报道，岁末假日促销季期间，面向 Xbox Series X|S 与 Xbox One 主机的 EA Play 12 个月数字会员在零售商 Target 降至 29.99 美元。该会员支持 EA 旗下海量游戏库畅玩、热门新作长达 10 小时的抢先试玩以及数字购买折扣，引发主机玩家对游戏订阅性价比的新一轮讨论。'
      || char(10) || char(10)
      || '深度观察：折合每月仅 2.5 美元的年卡促销，精准展现了游戏发行商订阅服务的底层商业逻辑——EA Play 早已不只是单纯靠会费赚钱的「游戏自助餐」，而是高效的「低门槛获客漏斗 + 长尾内容变现引擎」。对于《EA Sports FC》《Madden》《战地》等强内购与年货属性的作品，用极低年费把玩家拉入生态系统并开放 10 小时新作试玩，不仅能大幅降低玩家尝鲜门槛、提升全价新作转化率，更能把旧作长尾流量持续导流至高毛利的终极球队（UT）等服务型内购（Live Service）环节；而与微软 Xbox Game Pass 的深度捆绑与独立年卡分级并存，则兼顾了全平台重度玩家与价格敏感型轻度玩家的分层收割。'
      || char(10) || char(10)
      || '讨论引导：现在各大主机与发行商都在力推游戏订阅制（XGP、PS Plus、EA Play 等），你平时玩游戏更习惯「买断心仪大作永久入库」，还是「低价囤订阅年卡把游戏库当自助餐刷」？'
      || char(10) || char(10)
      || '#游戏订阅 #Xbox生态 #EAPlay #数字分发'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- The Inventory: https://theinventory.com/ea-play-12-month-membership-xbox-series-x-s-xbox-one-digital-4da6c9b4',
    'https://theinventory.com/cdn-cgi/image/width=1200,quality=85,format=auto/https://assets.theinventory.com/media/ea-play-12-month-membership-xbox-series-x-s-xbox-one-digital-4da6c9b4-1797620636004-1200x630.png',
    '["游戏订阅","Xbox生态","EAPlay","数字分发"]',
    0,
    0,
    '2026-12-23T10:17:00.000Z',
    '2026-12-23T10:17:00.000Z'
  ),
  (
    'trend_20261223_1000_marvel_avengers_doomsday_post_credits_policy_reversal',
    'official_trends',
    '遭影迷强烈反弹后紧急撤回！漫威宣布《复仇者联盟：末日》片尾彩蛋不再仅限高端格式，全部标准银幕场次同步开放'
      || char(10) || char(10)
      || '据影视媒体 SlashFilm 报道，漫威影业此前因决定仅在特定高端放映格式（Infinity Vision）场次附带《复仇者联盟：末日》（Avengers: Doomsday）的片尾彩蛋，引发全球影迷与社交媒体的强烈抗议。面对汹涌的舆论压力，漫威已正式宣布撤回该项争议政策，将片尾彩蛋同步恢复至所有普通标准银幕场次。'
      || char(10) || char(10)
      || '深度观察：这起堪称教科书级别的「产品定价翻车与火速回滚」事件，触碰了消费者心理中最敏感的一条底线——「增量体验溢价」与「核心内容阉割」的本质区别。观众完全愿意为了更大画幅、更高亮度或杜比全景声这类视听硬件升级支付高端厅溢价，因为标准厅依然提供完整叙事；但漫威电影宇宙（MCU）经营十余年早已把「片尾彩蛋」塑造成了正片叙事与粉丝仪式感不可分割的一部分。一旦发行方试图通过「把标准版变残缺」来倒逼观众购买高价票，就瞬间把正向的增值服务扭曲成了令人反感的「付费墙绑架（Paywall Gating）」，其口碑折损远非几场高端厅票房增量所能弥补。'
      || char(10) || char(10)
      || '讨论引导：无论是电影院的「高端厅独占彩蛋」，还是软件/游戏里的「基础功能拆成 VIP 专属」，你觉得品牌在做分层商业化时，最不能逾越的用户体验红线是什么？'
      || char(10) || char(10)
      || '#影视发行 #漫威 #用户体验 #放映格式'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- SlashFilm: https://www.slashfilm.com/2354187/marvel-avengers-doomsday-post-credits-scene-regular-screenings/',
    'https://www.slashfilm.com/img/gallery/marvel-officially-reverses-controversial-avengers-doomsday-post-credits-scene-decision/l-intro-1797958328.jpg',
    '["影视发行","漫威","用户体验","放映格式"]',
    0,
    0,
    '2026-12-23T10:18:00.000Z',
    '2026-12-23T10:18:00.000Z'
  ),
  (
    'trend_20261223_1000_centerpoint_houston_emergency_grid_resilience_1400_crews',
    'official_trends',
    '大休斯顿严阵以待！电力运营商 CenterPoint 提前启动应急指挥中心，预置近 1,400 支抢修队伍迎战两波强对流风暴'
      || char(10) || char(10)
      || '据美国地方电视台 FOX 26 Houston 报道，面对即将接连袭击大休斯顿地区的两波强对流冷锋与大风雷暴天气，当地主要电力运营商 CenterPoint Energy 宣布提前激活应急指挥中心（EOC），并在重点受影响区域预先部署近 1,400 支电力抢修队伍与作业装备，力求在极端天气触发线路故障时第一时间恢复供电。'
      || char(10) || char(10)
      || '深度观察：休斯顿所在的美南墨西哥湾沿岸近年屡遭飓风、极端寒潮与强雷暴考验，传统「等停电报警再派车巡线」的被动运维模式早已无法满足现代城市与居民对电力可用性（SLA）的底线要求。现代电网韧性建设正在全面向「气象预测驱动的前置调度 + 自动化配网自愈」演进：通过将高精度短临气象预报模型与输配电 GIS 资产图谱叠加，电力公司可以在风暴登陆前 24 小时精准测算断线高发区并完成抢修车队预置；再结合智能分段开关（Recloser）与高级计量基础设施（AMI）的毫秒级故障定位，把故障隔离范围从整条馈线缩小到单个街区，大幅压缩平均停电恢复时长（CAIDI）。'
      || char(10) || char(10)
      || '讨论引导：在极端天气日益频繁的背景下，你认为提升城市电网韧性最有效的长期投入方向，是「大规模架空线入地与智能自愈开关改造」，还是鼓励社区与家庭普及「分布式光伏 + 户用储能微电网」？'
      || char(10) || char(10)
      || '#电网韧性 #应急调度 #基础设施 #极端天气'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- FOX 26 Houston: https://www.fox26houston.com/news/centerpoint-emergency-operations-center-severe-weather-12-22-2026',
    'https://images.foxtv.com/static.fox26houston.com/www.fox26houston.com/content/uploads/2026/09/1200/630/vlcsnap-2026-09-15-19h35m27s212.png?ve=1&tl=1',
    '["电网韧性","应急调度","基础设施","极端天气"]',
    0,
    0,
    '2026-12-23T10:19:00.000Z',
    '2026-12-23T10:19:00.000Z'
  ),
  (
    'trend_20261223_1000_tokyo_keisei_oshiage_train_derailment_rail_safety',
    'official_trends',
    '日本东京早高峰发生列车出轨意外！京成电铁押上线车厢偏移脱轨致 4 人受伤，高密度都市圈老旧轨交预警机制再受审视'
      || char(10) || char(10)
      || '据香港电台新闻网（RTHK）报道，日本东京当地时间 12 月 23 日早上 8 时 40 分许早高峰期间，京成电铁押上线一列普通列车在行驶至押上站与京成曳舟站区间时发生出轨意外，导致列车车厢偏移脱轨，事件共造成 4 人受伤，并引发沿线大面积通勤受阻与临时停运。'
      || char(10) || char(10)
      || '深度观察：东京都市圈拥有全球发车间隔最密、直通运转网络最复杂的通勤铁路网，京成押上线更是串联都营浅草线、京急线与机场快线的咽喉走廊。在这类建成年代久远、日均承载极高轴重负荷的高密度线路上，道岔转辙机机械磨损、小半径曲线轨距细微形变以及列车转向架异常振动往往是隐蔽风险源。面对传统「夜间有限天窗期人工巡检」难以覆盖全天候高频疲劳的局限，全球顶尖轨交系统正加速部署「车载动态轨检传感器 + 轨旁声学/光纤分布式监测（DAS）+ 预测性维护（PdM）算法」，通过实时捕捉每一次经过时的异常轮轨冲击波，在微小隐患演变为脱轨事故前主动触发限速与检修工单。'
      || char(10) || char(10)
      || '讨论引导：超高密度都市圈地铁与通勤铁路每天都在高负荷运转，你认为保障运行安全更依赖「严苛的夜间天窗人工检修与标准化规程」，还是「全线布设实时传感器与 AI 预测性维护预警系统」？'
      || char(10) || char(10)
      || '#轨道交通 #东京 #运行安全 #基础设施'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- 香港电台新闻网（RTHK）: https://news.rthk.hk/rthk/ch/component/k2/1882545-20261223.htm',
    'https://newsstatic.rthk.hk/images/mfile_1882545_1_M_20261223091212.jpg',
    '["轨道交通","东京","运行安全","基础设施"]',
    0,
    0,
    '2026-12-23T10:20:00.000Z',
    '2026-12-23T10:20:00.000Z'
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
  'trend_20261223_1000_ai_enabled_cyberattacks_exponential_surge_bloomberg',
  'trend_20261223_1000_deutsche_telekom_email_credential_stuffing_protection',
  'trend_20261223_1000_poland_kir_clearing_house_cyberattack_pesel_breach',
  'trend_20261223_1000_spain_dgt_sede_electronica_cyberattack_alert',
  'trend_20261223_1000_nvidia_jensen_huang_israel_mega_ai_conference',
  'trend_20261223_1000_samsung_tsmc_foundry_demand_semiconductor_cycle',
  'trend_20261223_1000_taiwan_abf_substrate_trio_pcb_morgan_stanley_warning',
  'trend_20261223_1000_rare_earth_export_restrictions_chip_controls_reuters',
  'trend_20261223_1000_bravida_atnorth_stockholm_kista_datacenter_order',
  'trend_20261223_1000_korea_geochang_physical_ai_drone_robot_hub',
  'trend_20261223_1000_byd_uzbekistan_yuan_up_ckd_flash_charging_2027',
  'trend_20261223_1000_volkswagen_ig_metall_warning_strikes_2027',
  'trend_20261223_1000_singapore_coe_cat_b_plunge_30_percent',
  'trend_20261223_1000_hang_seng_index_rebound_tech_ai_stocks_lead',
  'trend_20261223_1000_bitcoin_2026_nearly_50_percent_drop_etf_slowdown',
  'trend_20261223_1000_netflix_stock_death_cross_2027_targets_cut',
  'trend_20261223_1000_ea_play_xbox_annual_membership_subscription_pricing',
  'trend_20261223_1000_marvel_avengers_doomsday_post_credits_policy_reversal',
  'trend_20261223_1000_centerpoint_houston_emergency_grid_resilience_1400_crews',
  'trend_20261223_1000_tokyo_keisei_oshiage_train_derailment_rail_safety'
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
    'tt_20261223_1000_ai_enabled_cyberattacks_exponential_surge_bloomberg',
    '2026-12-23:HK:ai-enabled-cyberattacks-exponential-surge-bloomberg',
    'HK',
    'ai-enabled-cyberattacks-exponential-surge-bloomberg',
    '駭客',
    '网络安全',
    '1000+',
    1000,
    97,
    '[{"title":"借助AI的網絡攻擊呈指數級成長 網絡安全公司和受害機構不堪重負","url":"https://hk.finance.yahoo.com/news/%E5%80%9F%E5%8A%A9ai%E7%9A%84%E7%B6%B2%E7%B5%A1%E6%94%BB%E6%93%8A%E5%91%88%E6%8C%87%E6%95%B8%E7%B4%9A%E6%88%90%E9%95%B7-%E7%B6%B2%E7%B5%A1%E5%AE%89%E5%85%A8%E5%85%AC%E5%8F%B8%E5%92%8C%E5%8F%97%E5%AE%B3%E6%A9%9F%E6%A7%8B%E4%B8%8D%E5%A0%AA%E9%87%8D%E8%B2%A0-185035957.html","source":"Yahoo 財經（引述彭博）","snippet":"彭博报道指出，Palo Alto Networks 等安全厂商监测到 AI 辅助漏洞挖掘与自动化网络攻击呈指数级激增，全年漏洞量较 2025 年大幅攀升。"}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_1000_ai_enabled_cyberattacks_exponential_surge_bloomberg',
    '2026-12-23T10:01:00.000Z',
    '2026-12-23T10:01:00.000Z',
    '2026-12-23T10:01:00.000Z'
  ),
  (
    'tt_20261223_1000_deutsche_telekom_email_credential_stuffing_protection',
    '2026-12-23:DE:deutsche-telekom-email-credential-stuffing-protection',
    'DE',
    'deutsche-telekom-email-credential-stuffing-protection',
    't-online de',
    '账号安全',
    '500+',
    500,
    94,
    '[{"title":"Gestohlene Logins im Umlauf: Telekom schützt Postfächer – Kunden müssen umstellen","url":"https://www.t-online.de/digital/aktuelles/id_101590040/telekom-beobachtet-vermehrt-angriffe-auf-e-mail-postfaecher.html","source":"T-Online","snippet":"Deutsche Telekom observes rising attacks on email inboxes fueled by circulated stolen credentials and restricts access on affected accounts."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_1000_deutsche_telekom_email_credential_stuffing_protection',
    '2026-12-23T10:02:00.000Z',
    '2026-12-23T10:02:00.000Z',
    '2026-12-23T10:02:00.000Z'
  ),
  (
    'tt_20261223_1000_poland_kir_clearing_house_cyberattack_pesel_breach',
    '2026-12-23:PL:poland-kir-clearing-house-cyberattack-pesel-breach',
    'PL',
    'poland-kir-clearing-house-cyberattack-pesel-breach',
    'krajowa izba rozliczeniowa',
    '网络安全',
    '1000+',
    1000,
    96,
    '[{"title":"Hakerzy uderzyli w serwis KIR. Zagrożone PESEL-e i numery dowodów","url":"https://www.money.pl/gospodarka/hakerzy-uderzyli-w-serwis-kir-zagrozone-pesel-e-i-numery-dowodow-7364634400037344a.html","source":"Money.pl","snippet":"Poland''s National Clearing House (KIR) discloses a Dec 15, 2026 cyberattack compromising customer data confidentiality including PESEL and ID numbers."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_1000_poland_kir_clearing_house_cyberattack_pesel_breach',
    '2026-12-23T10:03:00.000Z',
    '2026-12-23T10:03:00.000Z',
    '2026-12-23T10:03:00.000Z'
  ),
  (
    'tt_20261223_1000_spain_dgt_sede_electronica_cyberattack_alert',
    '2026-12-23:ES:spain-dgt-sede-electronica-cyberattack-alert',
    'ES',
    'spain-dgt-sede-electronica-cyberattack-alert',
    'dgt sede electronica',
    '政务安全',
    '200+',
    200,
    93,
    '[{"title":"Nuevo ataque de ciberseguridad: esta vez a la DGT","url":"https://www.atresplayer.com/lasexta/noticias/noticias-2/clips/nuevo-ataque-ciberseguridad-esta-vez-dgt_6b29ae699a8bb0e4f5bdd90c/","source":"atresplayer (laSexta Noticias)","snippet":"Spain''s Directorate-General for Traffic (DGT) e-government portal becomes the target of a new cybersecurity attack, raising concerns over driver data protection."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_1000_spain_dgt_sede_electronica_cyberattack_alert',
    '2026-12-23T10:04:00.000Z',
    '2026-12-23T10:04:00.000Z',
    '2026-12-23T10:04:00.000Z'
  ),
  (
    'tt_20261223_1000_nvidia_jensen_huang_israel_mega_ai_conference',
    '2026-12-23:IL:nvidia-jensen-huang-israel-mega-ai-conference',
    'IL',
    'nvidia-jensen-huang-israel-mega-ai-conference',
    'ג''נסן הואנג',
    '英伟达',
    '200+',
    200,
    95,
    '[{"title":"אנבידיה בוחנת קיום כנס ענק בישראל בהשתתפות המנכ\"ל ג''נסן הואנג","url":"https://www.globes.co.il/news/article.aspx?did=1001568372","source":"Globes (גלובס)","snippet":"NVIDIA is evaluating hosting a major technical conference in Israel featuring CEO Jensen Huang, highlighting its Israeli networking and AI R&D hub."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_1000_nvidia_jensen_huang_israel_mega_ai_conference',
    '2026-12-23T10:05:00.000Z',
    '2026-12-23T10:05:00.000Z',
    '2026-12-23T10:05:00.000Z'
  ),
  (
    'tt_20261223_1000_samsung_tsmc_foundry_demand_semiconductor_cycle',
    '2026-12-23:KR:samsung-tsmc-foundry-demand-semiconductor-cycle',
    'KR',
    'samsung-tsmc-foundry-demand-semiconductor-cycle',
    '005930',
    '半导体',
    '2000+',
    2000,
    96,
    '[{"title":"Samsung and TSMC Just Shared Great News for This Top Semiconductor Stock","url":"https://www.fool.com/investing/2026/12/21/samsung-and-tsmc-just-shared-great-news-for-this-top-semiconductor-stock/","source":"The Motley Fool","snippet":"Capacity and order signals from Samsung Electronics and TSMC show advanced-node and AI chip demand remains strong, boosting upstream equipment expectations."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_1000_samsung_tsmc_foundry_demand_semiconductor_cycle',
    '2026-12-23T10:06:00.000Z',
    '2026-12-23T10:06:00.000Z',
    '2026-12-23T10:06:00.000Z'
  ),
  (
    'tt_20261223_1000_taiwan_abf_substrate_trio_pcb_morgan_stanley_warning',
    '2026-12-23:TW:taiwan-abf-substrate-trio-pcb-morgan-stanley-warning',
    'TW',
    'taiwan-abf-substrate-trio-pcb-morgan-stanley-warning',
    '概念股',
    '半导体封装',
    '1000+',
    1000,
    94,
    '[{"title":"「載板三雄」全面走弱！景碩大跌8%、南電摜跌停 大摩點名PCB「這檔」營運3隱憂、盤中挫逾9%","url":"https://tw.stock.yahoo.com/news/%E8%BC%89%E6%9D%BF%E4%B8%89%E9%9B%84-%E5%85%A8%E9%9D%A2%E8%B5%B0%E5%BC%B1-%E6%99%AF%E7%A2%A9%E5%A4%A7%E8%B7%8C8-%E5%8D%97%E9%9B%BB%E6%91%9C%E8%B7%8C%E5%81%9C-%E5%A4%A7%E6%91%A9%E9%BB%9E%E5%90%8Dpcb-021500374.html","source":"Yahoo 股市（FTNN 新闻网）","snippet":"Taiwan ABF substrate leaders Kinsus and Nan Ya PCB drop sharply amid US tech pullback and Morgan Stanley''s warning on PCB operational risks."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_1000_taiwan_abf_substrate_trio_pcb_morgan_stanley_warning',
    '2026-12-23T10:07:00.000Z',
    '2026-12-23T10:07:00.000Z',
    '2026-12-23T10:07:00.000Z'
  ),
  (
    'tt_20261223_1000_rare_earth_export_restrictions_chip_controls_reuters',
    '2026-12-23:NO:rare-earth-export-restrictions-chip-controls-reuters',
    'NO',
    'rare-earth-export-restrictions-chip-controls-reuters',
    'e24',
    '半导体供应链',
    '500+',
    500,
    95,
    '[{"title":"Reuters: Vurderer eksportforbud på sjeldne jordarter","url":"https://e24.no/boers-og-finans/i/j3z7me/reuters-vurderer-eksportforbud-paa-sjeldne-jordarter","source":"E24（引述路透社）","snippet":"Citing Reuters, E24 reports China is weighing stricter rare-earth export restrictions as US lawmakers advance tighter chip export controls."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_1000_rare_earth_export_restrictions_chip_controls_reuters',
    '2026-12-23T10:08:00.000Z',
    '2026-12-23T10:08:00.000Z',
    '2026-12-23T10:08:00.000Z'
  ),
  (
    'tt_20261223_1000_bravida_atnorth_stockholm_kista_datacenter_order',
    '2026-12-23:SE:bravida-atnorth-stockholm-kista-datacenter-order',
    'SE',
    'bravida-atnorth-stockholm-kista-datacenter-order',
    'bravida',
    '数据中心',
    '100+',
    100,
    93,
    '[{"title":"Bravida får miljardorder på datacenter i Kista","url":"https://omni.se/bravida-far-miljardorder-pa-datacenter-i-kista/a/pMp566","source":"Omni","snippet":"Bravida signs a turnkey agreement worth over SEK 1.8 billion with Nordic data center operator atNorth for a new facility in Kista, Stockholm."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_1000_bravida_atnorth_stockholm_kista_datacenter_order',
    '2026-12-23T10:09:00.000Z',
    '2026-12-23T10:09:00.000Z',
    '2026-12-23T10:09:00.000Z'
  ),
  (
    'tt_20261223_1000_korea_geochang_physical_ai_drone_robot_hub',
    '2026-12-23:KR:korea-geochang-physical-ai-drone-robot-hub',
    'KR',
    'korea-geochang-physical-ai-drone-robot-hub',
    '거창군',
    '具身智能',
    '2000+',
    2000,
    94,
    '[{"title":"거창군, AI·드론·로봇 실증수도 조성 본격화…항공우주·방산 전문가 총집결","url":"https://www.yna.co.kr/view/RPR20261223006600353","source":"韩联社（연합뉴스）","snippet":"Geochang County launches an advisory group of 16 aerospace, defense, and academic experts to build a Physical AI, drone, and robotics testing hub."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_1000_korea_geochang_physical_ai_drone_robot_hub',
    '2026-12-23T10:10:00.000Z',
    '2026-12-23T10:10:00.000Z',
    '2026-12-23T10:10:00.000Z'
  ),
  (
    'tt_20261223_1000_byd_uzbekistan_yuan_up_ckd_flash_charging_2027',
    '2026-12-23:SG:byd-uzbekistan-yuan-up-ckd-flash-charging-2027',
    'SG',
    'byd-uzbekistan-yuan-up-ckd-flash-charging-2027',
    'byd',
    '新能源汽车',
    '100+',
    100,
    93,
    '[{"title":"BYD Begins CKD Production of the YUAN UP in Uzbekistan, Plans to Double Plant Capacity to 100,000 Vehicles","url":"https://www.uzdaily.uz/en/byd-begins-ckd-production-of-the-yuan-up-in-uzbekistan-plans-to-double-plant-capacity-to-100000-vehicles/","source":"UzDaily.uz","snippet":"BYD launches CKD local production of YUAN UP at its Jizzakh plant in Uzbekistan, targeting 100,000 annual capacity and a 2027 Flash Charging rollout."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_1000_byd_uzbekistan_yuan_up_ckd_flash_charging_2027',
    '2026-12-23T10:11:00.000Z',
    '2026-12-23T10:11:00.000Z',
    '2026-12-23T10:11:00.000Z'
  ),
  (
    'tt_20261223_1000_volkswagen_ig_metall_warning_strikes_2027',
    '2026-12-23:DE:volkswagen-ig-metall-warning-strikes-2027',
    'DE',
    'volkswagen-ig-metall-warning-strikes-2027',
    'volkswagen ag',
    '汽车工业',
    '2000+',
    2000,
    95,
    '[{"title":"IG Metall will zum Jahresanfang zu Warnstreiks bei VW aufrufen","url":"https://www.tagesschau.de/wirtschaft/ig-metall-macht-weg-fuer-warnstreiks-frei-100.html","source":"tagesschau.de","snippet":"Deadlocked talks between Volkswagen and IG Metall over cost cuts and wage demands set the stage for warning strikes at the start of the new year."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_1000_volkswagen_ig_metall_warning_strikes_2027',
    '2026-12-23T10:12:00.000Z',
    '2026-12-23T10:12:00.000Z',
    '2026-12-23T10:12:00.000Z'
  ),
  (
    'tt_20261223_1000_singapore_coe_cat_b_plunge_30_percent',
    '2026-12-23:SG:singapore-coe-cat-b-plunge-30-percent',
    'SG',
    'singapore-coe-cat-b-plunge-30-percent',
    'coe price',
    '智慧出行',
    '5000+',
    5000,
    95,
    '[{"title":"Most COE premiums fall, Cat B prices down 30% to $90,001","url":"https://www.straitstimes.com/singapore/transport/most-coe-premiums-fall-cat-b-prices-down-30-to-90001","source":"The Straits Times","snippet":"Singapore''s latest COE tender sees broad declines with Category B premiums dropping 30% to S$90,001."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_1000_singapore_coe_cat_b_plunge_30_percent',
    '2026-12-23T10:13:00.000Z',
    '2026-12-23T10:13:00.000Z',
    '2026-12-23T10:13:00.000Z'
  ),
  (
    'tt_20261223_1000_hang_seng_index_rebound_tech_ai_stocks_lead',
    '2026-12-23:HK:hang-seng-index-rebound-tech-ai-stocks-lead',
    'HK',
    'hang-seng-index-rebound-tech-ai-stocks-lead',
    '恒生指數',
    '港股',
    '200+',
    200,
    92,
    '[{"title":"〈港股盤後〉強勢反彈 恒指漲1.63% 科技類股與AI概念強勢領漲","url":"https://hk.finance.yahoo.com/news/%E6%B8%AF%E8%82%A1%E7%9B%A4%E5%BE%8C-%E5%BC%B7%E5%8B%A2%E5%8F%8D%E5%BD%88-%E6%81%92%E6%8C%87%E6%BC%B21-63-%E7%A7%91%E6%8A%80%E9%A1%9E%E8%82%A1%E8%88%87ai%E6%A6%82%E5%BF%B5%E5%BC%B7%E5%8B%A2%E9%A0%98%E6%BC%B2-083648041.html","source":"Yahoo 財經（鉅亨網）","snippet":"Hong Kong''s Hang Seng Index rebounds 1.63% to 22,593.49 on HK$182.59B turnover as technology and AI concept stocks lead gains."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_1000_hang_seng_index_rebound_tech_ai_stocks_lead',
    '2026-12-23T10:14:00.000Z',
    '2026-12-23T10:14:00.000Z',
    '2026-12-23T10:14:00.000Z'
  ),
  (
    'tt_20261223_1000_bitcoin_2026_nearly_50_percent_drop_etf_slowdown',
    '2026-12-23:FR:bitcoin-2026-nearly-50-percent-drop-etf-slowdown',
    'FR',
    'bitcoin-2026-nearly-50-percent-drop-etf-slowdown',
    'cryptomonnaie',
    '加密货币',
    '1000+',
    1000,
    94,
    '[{"title":"Bitcoin en passe de chuter de près de 50 % en 2026 alors que les achats d’ETF et de Strategy marquent le pas","url":"https://fr.finance.yahoo.com/actualites/bitcoin-passe-chuter-pr%C3%A8s-50-000544889.html","source":"Yahoo Finance France（引述 OAK Research）","snippet":"OAK Research reports Bitcoin is down nearly 47% in 2026 and 63% from its all-time high as spot ETF and Strategy accumulation slows."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_1000_bitcoin_2026_nearly_50_percent_drop_etf_slowdown',
    '2026-12-23T10:15:00.000Z',
    '2026-12-23T10:15:00.000Z',
    '2026-12-23T10:15:00.000Z'
  ),
  (
    'tt_20261223_1000_netflix_stock_death_cross_2027_targets_cut',
    '2026-12-23:FI:netflix-stock-death-cross-2027-targets-cut',
    'FI',
    'netflix-stock-death-cross-2027-targets-cut',
    'osake',
    '流媒体',
    '100+',
    100,
    91,
    '[{"title":"Netflixin osake lähestyy kuolemanristiä – analyytikot leikkaavat 2027-tavoitehintoja","url":"https://invezz.com/fi/uutiset/2026/12/18/netflixin-osake-lahestyy-kuolemanristia-analyytikot-leikkaavat-2027-tavoitehintoja/","source":"Invezz","snippet":"Netflix shares retreat to ~$60.48 from their June 2025 peak of $134.60, nearing a technical death cross as analysts cut 2027 price targets."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_1000_netflix_stock_death_cross_2027_targets_cut',
    '2026-12-23T10:16:00.000Z',
    '2026-12-23T10:16:00.000Z',
    '2026-12-23T10:16:00.000Z'
  ),
  (
    'tt_20261223_1000_ea_play_xbox_annual_membership_subscription_pricing',
    '2026-12-23:US:ea-play-xbox-annual-membership-subscription-pricing',
    'US',
    'ea-play-xbox-annual-membership-subscription-pricing',
    'ea',
    '游戏订阅',
    '100+',
    100,
    90,
    '[{"title":"EA Play 12-Month Membership for Xbox: $29.99 at Target","url":"https://theinventory.com/ea-play-12-month-membership-xbox-series-x-s-xbox-one-digital-4da6c9b4","source":"The Inventory","snippet":"Target discounts the 12-month digital EA Play membership for Xbox to $29.99, highlighting tiered console subscription retention strategies."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_1000_ea_play_xbox_annual_membership_subscription_pricing',
    '2026-12-23T10:17:00.000Z',
    '2026-12-23T10:17:00.000Z',
    '2026-12-23T10:17:00.000Z'
  ),
  (
    'tt_20261223_1000_marvel_avengers_doomsday_post_credits_policy_reversal',
    '2026-12-23:CA:marvel-avengers-doomsday-post-credits-policy-reversal',
    'CA',
    'marvel-avengers-doomsday-post-credits-policy-reversal',
    'is there a post credit scene in doomsday',
    '影视发行',
    '200+',
    200,
    92,
    '[{"title":"Marvel Officially Reverses Controversial Avengers: Doomsday Post-Credits Scene Decision","url":"https://www.slashfilm.com/2354187/marvel-avengers-doomsday-post-credits-scene-regular-screenings/","source":"SlashFilm","snippet":"Following fan backlash, Marvel reverses its decision to restrict the Avengers: Doomsday post-credits scene to premium Infinity Vision screenings."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_1000_marvel_avengers_doomsday_post_credits_policy_reversal',
    '2026-12-23T10:18:00.000Z',
    '2026-12-23T10:18:00.000Z',
    '2026-12-23T10:18:00.000Z'
  ),
  (
    'tt_20261223_1000_centerpoint_houston_emergency_grid_resilience_1400_crews',
    '2026-12-23:US:centerpoint-houston-emergency-grid-resilience-1400-crews',
    'US',
    'centerpoint-houston-emergency-grid-resilience-1400-crews',
    'centerpoint outage',
    '电网韧性',
    '1000+',
    1000,
    94,
    '[{"title":"CenterPoint activated Emergency Operations Center, deploying nearly 1,400 crews","url":"https://www.fox26houston.com/news/centerpoint-emergency-operations-center-severe-weather-12-22-2026","source":"FOX 26 Houston","snippet":"CenterPoint Energy activates its Emergency Operations Center and pre-stages nearly 1,400 crews ahead of two severe storm waves approaching Greater Houston."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_1000_centerpoint_houston_emergency_grid_resilience_1400_crews',
    '2026-12-23T10:19:00.000Z',
    '2026-12-23T10:19:00.000Z',
    '2026-12-23T10:19:00.000Z'
  ),
  (
    'tt_20261223_1000_tokyo_keisei_oshiage_train_derailment_rail_safety',
    '2026-12-23:HK:tokyo-keisei-oshiage-train-derailment-rail-safety',
    'HK',
    'tokyo-keisei-oshiage-train-derailment-rail-safety',
    '乘客',
    '轨道交通',
    '500+',
    500,
    93,
    '[{"title":"日本東京發生列車出軌意外 4人受傷","url":"https://news.rthk.hk/rthk/ch/component/k2/1882545-20261223.htm","source":"香港电台新闻网（RTHK）","snippet":"A Keisei Oshiage Line local train derails between Oshiage and Keisei-Hikifune stations in Tokyo during the Dec 23 morning commute, injuring four."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_1000_tokyo_keisei_oshiage_train_derailment_rail_safety',
    '2026-12-23T10:20:00.000Z',
    '2026-12-23T10:20:00.000Z',
    '2026-12-23T10:20:00.000Z'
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
