-- Idempotent seed migration for 2026-12-23 01:00 UTC batch of 20 AI-polished Chinese trend posts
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
    'trend_20261223_0100_safepay_ransomware_apple_icloud_claim',
    'official_trends',
    'SafePay 勒索团伙宣称攻破苹果 iCloud 服务器！真实泄露还是心理施压，云端安全溯源再成焦点'
      || char(10) || char(10)
      || '据 Cybersecurity Insiders 报道，勒索软件团伙 SafePay 近日公开宣称已入侵苹果（Apple）iCloud 服务器并窃取数据。该团伙声称，由于未获得苹果方面的积极回应，才选择对外公开此次事件。消息传出后，迅速引发业界对超大规模云存储架构安全防线，以及勒索组织「真实入侵」与「虚张声势（Bluffing）」甄别机制的广泛讨论。'
      || char(10) || char(10)
      || '深度观察：近年来勒索团伙越来越倾向于利用顶级科技品牌的公信力进行舆论杠杆勒索——即便实际拿到的只是第三方外包商、旧测试环境或公开拼凑的凭证集，也常被包装成「核心云端服务器失守」。从云安全工程视角看，类似 iCloud 的高敏数据平台通常采用端到端加密（Advanced Data Protection）、硬件安全模块（HSM）分片密钥托管与零信任服务间鉴权，单点服务器入侵往往难以直接还原用户明文数据。但对企业安全响应团队（PSIRT）而言，真正的考验在于建立透明且可验证的遥测取证链条，在第一时间区分核心资产受损与外围供应链泄露。'
      || char(10) || char(10)
      || '讨论引导：面对勒索团伙频频喊话「攻破巨头云服务」的公开宣称，你在日常使用云盘与云同步服务时，会主动开启端到端高级数据保护并自己管理恢复密钥，还是更信赖平台默认的托管加密机制？'
      || char(10) || char(10)
      || '#苹果安全 #勒索软件 #云端数据安全 #网络安全'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Cybersecurity Insiders: https://www.cybersecurity-insiders.com/safepay-ransomware-gang-claims-apple-icloud-servers-data-breach/',
    'https://www.cybersecurity-insiders.com/wp-content/uploads/Hackers-20.jpeg',
    '["苹果安全","勒索软件","云端数据安全","网络安全"]',
    0,
    0,
    '2026-12-23T01:01:00.000Z',
    '2026-12-23T01:01:00.000Z'
  ),
  (
    'trend_20261223_0100_anthropic_claude_bitcoin_quantum_crypto_notes',
    'official_trends',
    'Anthropic 发布 222 篇「By Claude」密码学评审笔记！深度审查比特币抗量子升级提案引发市场热议'
      || char(10) || char(10)
      || '据 Bitcoin Magazine 报道，Anthropic 近日公开了 222 篇明确标注为「By Claude」的密码学评审笔记，其中包含对比特币拟议抗量子密码（Post-Quantum Cryptography）升级方案的深度技术审查。评审指出，如果升级路径中贸然禁用常规椭圆曲线签名选项，可能会给历史地址与休眠钱包带来潜在的资金冻结风险，相关讨论迅速在加密社区发酵并带动市场波动。'
      || char(10) || char(10)
      || '深度观察：这件事包含两层极具标志性的技术信号。第一，AI 辅助形式化审查正在进入密码学协议与区块链核心提案（BIP）这种极低容错率领域——大模型不仅能批量扫描边界条件，还能系统性梳理向后兼容性与状态迁移陷阱；第二，比特币抗量子迁移本身是一道典型的「分布式共识治理难题」：后量子签名（如基于格或哈希的方案）体积远大于传统 ECDSA/Schnorr 签名，直接牵动区块空间经济模型，而如何处理长期未动用的早期公钥地址更是触及去中心化产权边界的终极博弈。'
      || char(10) || char(10)
      || '讨论引导：当 AI 深度参与比特币等底层金融协议的密码学安全审计，你认为这会显著提升开源核心协议的评审严谨度，还是会在共识社区引入新的权威依赖与市场情绪放大风险？'
      || char(10) || char(10)
      || '#Anthropic #比特币 #后量子密码 #密码学'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Bitcoin Magazine: https://bitcoinmagazine.com/news/anthropics-claude-publishes-notes',
    'https://bitcoinmagazine.com/wp-content/uploads/2026/12/Anthropic-Bans-Claude-From-Breaking-Cryptography-Including-Bitcoins-Post-Quantum-Replacements.jpg',
    '["Anthropic","比特币","后量子密码","密码学"]',
    0,
    0,
    '2026-12-23T01:02:00.000Z',
    '2026-12-23T01:02:00.000Z'
  ),
  (
    'trend_20261223_0100_capitaland_capitastar_app_outage_checks',
    'official_trends',
    '新加坡凯德 CapitaStar 会员应用突发临时不可用！官方启动安全检查，零售积分生态直面可用性与安全权衡'
      || char(10) || char(10)
      || '据新加坡《海峡时报》（The Straits Times）报道，凯德集团（CapitaLand）旗下覆盖众多购物中心的会员积分与电子支付生态应用 CapitaStar 突发临时不可用。官方随后回应称，团队正在开展安全检查以确保会员账户与积分权益不受影响，此次停服也再次凸显大型零售会员系统在安全应急响应与线下消费连续性之间的两难处境。'
      || char(10) || char(10)
      || '深度观察：对于绑定了电子代金券、停车抵扣与高价值积分资产的 O2O 零售超级应用而言，一旦安全监控捕获异常调用或潜在凭证撞库风险，架构团队往往必须在「带病运行但面临资产盗刷风险」与「主动熔断停服做全量核查」之间做出痛苦抉择。成熟的零售金融级架构通常会将「积分核销/代金券交易」与「门店导览/静态权益展示」进行彻底的微服务域隔离，通过精细化功能降级（Graceful Degradation）只冻结高危交易链路，而非整站不可用，从而将安全处置对线下客流体验的冲击降至最低。'
      || char(10) || char(10)
      || '讨论引导：当日常高频使用的商场会员或支付 App 监测到疑似安全隐患时，你更支持运营方「宁可暂时全面停服也要先保资金与积分安全」，还是希望通过「保留基础功能、仅限流交易接口」实现无感处置？'
      || char(10) || char(10)
      || '#凯德集团 #系统可用性 #零售数字化 #安全运维'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- The Straits Times: https://www.straitstimes.com/singapore/capitaland-rewards-app-capitastar-temporarily-unavailable',
    'https://cassette.sphdigital.com.sg/image/straitstimes/5db309a6b489fa073b3c670d8c25edf521fe0abccc4a90419e2071a62abbe736?t=og',
    '["凯德集团","系统可用性","零售数字化","安全运维"]',
    0,
    0,
    '2026-12-23T01:03:00.000Z',
    '2026-12-23T01:03:00.000Z'
  ),
  (
    'trend_20261223_0100_ben_affleck_netflix_animals_ai_backlash',
    'official_trends',
    '律师最初要求「把所有 AI 内容全部移除」！本·阿弗莱克正面回应 Netflix 新片《Animals》AI 争议'
      || char(10) || char(10)
      || '据 MovieWeb 报道，知名演员兼导演本·阿弗莱克（Ben Affleck）近日公开回应其执导的 Netflix 动作惊悚片《Animals》所引发的 AI 使用争议。他坦言，在项目推进过程中，法务律师最初甚至直接要求「将所有 AI 生成或辅助内容全部移除」，这一幕直观折射出好莱坞影视工业在生成式 AI 版权合规与制作效率红利之间的激烈碰撞。'
      || char(10) || char(10)
      || '深度观察：影视制作管线（VFX Pipeline）引入生成式 AI 的真正卡点，如今已不再是「画面能不能以假乱真」，而是「版权溯源与保险承保（E&O Insurance）合规」。一部由流媒体巨头全球发行的商业长片，每一个镜头都必须具备清晰可审计的权利链条（Chain of Title）；而当前主流生成式模型在训练数据版权与作品可版权性上仍存在跨法域灰色地带，导致法务与制片保险团队往往倾向于采取「零容忍一刀切」来规避潜在集体诉讼。未来谁能率先跑通「清洁授权数据集 + 镜头级 AI 血缘水印审计」的影视级工作流，谁就能真正解锁好莱坞的 AI 生产力。'
      || char(10) || char(10)
      || '讨论引导：对于电影与剧集制作中引入生成式 AI，你认为观众和行业最应该划清的红线在哪里——是「完全禁止替代真人表演」，还是「允许用于背景特效与前期概念，但必须透明披露并确保训练版权合规」？'
      || char(10) || char(10)
      || '#Netflix #生成式AI #版权合规 #影视工业'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- MovieWeb: https://movieweb.com/ben-affleck-ai-backlash-animals/',
    'https://static0.moviewebimages.com/wordpress/wp-content/uploads/2026/09/ben-affleck-in-animals.png?w=1600&h=900&fit=crop',
    '["Netflix","生成式AI","版权合规","影视工业"]',
    0,
    0,
    '2026-12-23T01:04:00.000Z',
    '2026-12-23T01:04:00.000Z'
  ),
  (
    'trend_20261223_0100_ionq_resale_filing_stock_drop_9pct',
    'official_trends',
    '未增发新股仍单日重挫 9%！IonQ 现有股东登记转售 345 万股，叠加芯片管制情绪引发量子概念股剧烈回调'
      || char(10) || char(10)
      || '据 24/7 Wall St. 报道，美国离子阱量子计算代表企业 IonQ 股价单日下挫 9%。尽管该公司此次并未增发新股，也不会从相关交易中募集新资金，但因现有股东提交了 345 万股股票的转售登记文件，叠加芯片出口管制消息对整体科技板块的拖累，以及该股在过去一个月大涨 60% 后的集中获利回吐压力，引发二级市场剧烈波动。'
      || char(10) || char(10)
      || '深度观察：这一波动生动诠释了前沿硬科技标的在「技术兑现长周期」与「资本市场高 Beta 流动性」之间的典型剪刀差。从基本面看，现有股东转售登记（Secondary Resale Registration）并不稀释公司总股本，也不直接改变 IonQ 在离子阱量子比特保真度与商业化算力云上的研发节奏；但对前期短期涨幅高达 60% 的主题成长股而言，潜在流通盘供给增加信号一旦叠加宏观半导体管制情绪，就极易触发量化与动量资金的踩踏式止盈。观察量子计算赛道，更应穿透短期筹码波动，紧盯逻辑量子比特纠错突破与真实商业订单转化率。'
      || char(10) || char(10)
      || '讨论引导：面对量子计算这类尚处早期商业化、但股价经常大起大落的前沿硬科技板块，你更倾向于以「技术里程碑（如纠错与逻辑比特数）」做长线跟踪，还是认为当前二级市场定价已明显透支未来数年的工程落地进度？'
      || char(10) || char(10)
      || '#IonQ #量子计算 #科技股 #芯片出口管制'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- 24/7 Wall St.: https://247wallst.com/investing/2026/12/22/ionq-sinks-9-after-registering-3-45-million-shares-for-resale-by-an-existing-holder-as-chip-curbs-weigh-on-tech-stocks/',
    'https://247wallst.com/wp-content/uploads/2021/10/ionq-box-1.jpg',
    '["IonQ","量子计算","科技股","芯片出口管制"]',
    0,
    0,
    '2026-12-23T01:05:00.000Z',
    '2026-12-23T01:05:00.000Z'
  ),
  (
    'trend_20261223_0100_sam_altman_napa_compound_silicon_valley_bunkers',
    'official_trends',
    '斥资逾 1400 万美元扩建纳帕谷庄园！Sam Altman 增设发电机与大型蓄水设施，硅谷科技领袖「离网备灾潮」再引热议'
      || char(10) || char(10)
      || '据 Fox Business 报道，OpenAI CEO Sam Altman 被披露斥资超过 1400 万美元扩建其位于加州纳帕谷的大型庄园，工程内容包括增设柴油发电机与大型蓄水基础设施。该报道同时盘点了硅谷多位科技巨头的类似布局，再次将硅谷顶层圈层持续升温的「末日备灾与离网（Off-grid）自给基础设施」热潮推上舆论风口。'
      || char(10) || char(10)
      || '深度观察：抛开八卦式的「末日地堡」标签，硅谷科技领袖在加州庄园普遍加装独立发电、微电网储能与大容量蓄水系统，其实交织着现实工程考量与风险对冲心理：一方面，加州近年来频发野火与公共电网预防性断电（PSPS），高净值郊区物业配置独立能源与消防蓄水本就是高可用生活基建的刚需；另一方面，这群最接近通用人工智能（AGI）与全球金融/生物技术前沿的决策者，对「极端尾部风险（Tail Risk）」有着远高于常人的敏感度。颇具讽刺意味的是，当最顶尖的工程师一边构建高度互联的 AI 云端社会，一边却在物理世界里追求彻底解耦的「单点自给韧性」。'
      || char(10) || char(10)
      || '讨论引导：你怎么看待硅谷科技领袖纷纷打造高度离网化的私人庄园与备灾设施——这是面对加州气候灾害与电网脆弱性的理性基建投资，还是反映出他们内心对前沿技术失控或社会剧变的深层焦虑？'
      || char(10) || char(10)
      || '#SamAltman #硅谷科技圈 #离网基建 #风险韧性'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Fox Business: https://www.foxbusiness.com/technology/inside-sam-altmans-massive-napa-valley-compound-silicon-valleys-tech-titan-bunker-boom',
    'https://a57.foxnews.com/static.foxbusiness.com/foxbusiness.com/content/uploads/2026/12/0/0/sam-altman-san-francisco-house.jpg?ve=1&tl=1',
    '["SamAltman","硅谷科技圈","离网基建","风险韧性"]',
    0,
    0,
    '2026-12-23T01:06:00.000Z',
    '2026-12-23T01:06:00.000Z'
  ),
  (
    'trend_20261223_0100_vibe_hacking_gpt_6_2_cyber_router_firmware',
    'official_trends',
    '「Vibe Hacking」实测震撼安全圈！GPT-6.2 Cyber 几乎零人工干预破解路由器固件并定位修复漏洞'
      || char(10) || char(10)
      || '据 The Decoder 实测报道，在所谓「Vibe Hacking」自主交互工作流下，OpenAI 新发布的网络安全专用模型 GPT-6.2 Cyber 展现出惊人的底层逆向能力：即便在缺乏可读源代码、仅有已编译二进制文件与路由器固件镜像的苛刻条件下，模型也能在几乎不需要人工干预的情况下，自主拆解分析固件、定位深层安全漏洞并给出修复方案。'
      || char(10) || char(10)
      || '深度观察：从「Vibe Coding」到「Vibe Hacking」，本质上是 AI Agent 将「反编译工具链（如 Ghidra/IDA）调用、汇编控制流推理、模糊测试（Fuzzing）用例生成与沙箱动态验证」整合成了一个完全自主的闭环循环。过去，嵌入式设备与家用/企业路由器之所以长期存在大量未修补的陈年固件漏洞，核心原因在于人工逆向无源码二进制的门槛极高、耗时长；而当专用安全模型把二进制审计的边际成本骤降后，海量存量 IoT 与边缘网络设备的暴露面将被迅速「照亮」，厂商若不建立自动化固件 SBOM 扫描与 OTA 强制更新机制，将面临前所未有的窗口期压力。'
      || char(10) || char(10)
      || '讨论引导：当 AI Agent 可以几乎全自动地逆向无源码路由器固件并挖出漏洞，你认为网络硬件厂商最迫切需要改变的是「全面转向内存安全语言（如 Rust）重写底层固件」，还是「强制接入自动化 AI 安全审计门禁再发布」？'
      || char(10) || char(10)
      || '#GPT-6.2 #VibeHacking #固件安全 #AI安全'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- The Decoder: https://the-decoder.com/vibe-hacking-let-gpt-6-2-cyber-crack-a-routers-firmware-with-almost-no-human-help/',
    'https://the-decoder.com/wp-content/uploads/2026/07/openai_red_Logo.png',
    '["GPT-6.2","VibeHacking","固件安全","AI安全"]',
    0,
    0,
    '2026-12-23T01:07:00.000Z',
    '2026-12-23T01:07:00.000Z'
  ),
  (
    'trend_20261223_0100_meta_facebook_messenger_instagram_global_outage',
    'official_trends',
    'Facebook、Messenger 与 Instagram 遭遇全球范围服务中断！超大规模社交矩阵的共享底座隔离能力再受大考'
      || char(10) || char(10)
      || '据 TechPana 报道，Meta 旗下三大核心社交与即时通讯应用——Facebook、Messenger 与 Instagram 同时遭遇全球范围服务中断，多地用户反馈无法正常登录账号、刷新动态或收发消息。这一跨产品线同步瘫痪事件，再次将超大规模互联网平台在共享基础设施与故障爆炸半径（Blast Radius）控制上的工程难题摆在台前。'
      || char(10) || char(10)
      || '深度观察：每当 Meta 系多款独立 App 出现「一损俱损」的全球级宕机，背后往往指向最底层的共享控制面——例如全局统一身份认证（SSO/Token 校验）、BGP 边缘路由配置推送、分布式配置中心或全局 API 网关层。为了追求跨产品账号互通与研发复用效率，科技巨头普遍将基础设施高度收敛；但共享底座越厚，单次错误配置或级联重试风暴（Retry Storm）穿透所有业务单元的风险就越大。现代高可用架构的核心课题之一，正是在「统一平台效率」与「基于 Cell 单元化架构的硬隔离故障域」之间找到可演练、可秒级回滚的平衡点。'
      || char(10) || char(10)
      || '讨论引导：当一家巨头旗下的多款核心社交和通讯 App 共用底层认证与网关基础设施时，你认为架构上应该为了极端情况强制拆分出独立容灾链路，还是说这类低频全球宕机本身就是追求极致规模效率必须承担的工程代价？'
      || char(10) || char(10)
      || '#Meta #全球宕机 #故障隔离 #高可用架构'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- TechPana: https://techpana.com/en/facebook-down-in-nepal/',
    'https://techpana.com/cdn/pressroom-renditions/facebook-_YwZph50rKh-2bac0dbf.max-1600x1600.jpg',
    '["Meta","全球宕机","故障隔离","高可用架构"]',
    0,
    0,
    '2026-12-23T01:08:00.000Z',
    '2026-12-23T01:08:00.000Z'
  ),
  (
    'trend_20261223_0100_ps_store_holiday_free_ps5_ps4_games',
    'official_trends',
    '假日季福利加码！PlayStation Store 集中上新一批 PS5/PS4 免费游戏，主机平台发力 F2P 流量入口'
      || char(10) || char(10)
      || '据 PlayStation LifeStyle 报道，临近 2026 年底圣诞与新年假日季，索尼 PlayStation Store 面向 PS5 与 PS4 玩家集中上架了一批新的免费可领与免费游玩（Free-to-Play）游戏。此举不仅为年底入手新主机的玩家提供了零门槛开箱体验，也折射出主机生态在传统买断制与订阅付费墙之外的新一轮拉新打法。'
      || char(10) || char(10)
      || '深度观察：年底假日季是游戏主机硬件出货与新账号注册的绝对高峰，但面对越来越高昂的 70 美元买断制大作与阶梯式 PS Plus 订阅费，新玩家的「冷启动门槛」正在抬升。索尼通过 PlayStation Store 持续扩充高质量免费游戏与试玩矩阵，核心商业逻辑在于把 F2P 作品打造为低摩擦的「生态漏斗入口」——先用零门槛下载激活海量 PS5/PS4 装机用户的日活与社交联机黏性，再通过应用内购分成（30% 平台抽成）以及向高阶订阅与 3A 独占大作的自然转化，拉长整个主机世代的生命周期价值（LTV）。'
      || char(10) || char(10)
      || '讨论引导：在如今的主机游戏消费模式中，你的时间更多花在「买断制精品单机大作」、「PS Plus/XGP 这类会员库轮换游戏」，还是「零门槛下载、靠赛季更新留人的免费联机游戏」上？'
      || char(10) || char(10)
      || '#PlayStation #PS5 #游戏生态 #数字分发'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- PlayStation LifeStyle: https://www.playstationlifestyle.net/2026/12/22/free-ps5-ps4-games-ps-store-december-22-2026',
    'https://www.playstationlifestyle.net/wp-content/uploads/sites/9/2026/12/free-ps5-and-ps4-games-on-playstation-store.jpg?resize=1200,630',
    '["PlayStation","PS5","游戏生态","数字分发"]',
    0,
    0,
    '2026-12-23T01:09:00.000Z',
    '2026-12-23T01:09:00.000Z'
  ),
  (
    'trend_20261223_0100_brain_protein_boost_clears_alzheimers_plaques',
    'official_trends',
    '激活大脑自带「清道夫」！最新小鼠研究：提升单一关键蛋白水平可清除阿尔茨海默病淀粉样斑块并保护认知'
      || char(10) || char(10)
      || '据 ScienceDaily 报道，科研团队在最新小鼠模型实验中发现，通过提升大脑内一种关键蛋白质的表达水平，能够有效激活大脑自身的天然清理机制，清除已经形成的阿尔茨海默病相关淀粉样蛋白斑块，并在行为学测试中显著保护认知功能。这一发现为神经退行性疾病的创新药物研发开辟了极具潜力的新靶点。'
      || char(10) || char(10)
      || '深度观察：过去十余年，阿尔茨海默病药物研发大多集中于借助外源性单克隆抗体去直接结合并清除淀粉样蛋白，不仅治疗成本高昂，还伴随脑水肿等影像学异常（ARIA）风险。而「调动大脑内源性清理通路」的策略，相当于从「外部空降清洁工」转向「修复并唤醒机体内建的垃圾回收（GC）机制」。当然，从生命科学转化医学规律看，小鼠模型的突破只是万里长征第一步——如何设计能够高效穿透血脑屏障（BBB）的小分子激动剂或基因递送载体，并在人体长期临床试验中验证安全性与认知改善终点，仍是接下来最硬核的工程与临床考验。'
      || char(10) || char(10)
      || '讨论引导：随着 AI 蛋白质结构预测与基因递送技术的突飞猛进，你认为未来十年内，阿尔茨海默病等神经退行性疾病是否有望像部分慢性病一样，实现早期精准干预与长期可控？'
      || char(10) || char(10)
      || '#阿尔茨海默病 #生命科学 #神经退行 #前沿科研'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- ScienceDaily: https://www.sciencedaily.com/releases/2026/12/261221073127.htm',
    'https://www.sciencedaily.com/images/1920/tau-tangles-amyloid-beta-neuron-cells-in-brain-alzheimers-dementia.webp',
    '["阿尔茨海默病","生命科学","神经退行","前沿科研"]',
    0,
    0,
    '2026-12-23T01:10:00.000Z',
    '2026-12-23T01:10:00.000Z'
  ),
  (
    'trend_20261223_0100_kospi_rebounds_187pct_foreign_buying_returns',
    'official_trends',
    '无视隔夜美股芯片抛售！韩国 KOSPI 逆势劲扬 1.87%，外资连卖 14 个交易日后首度回流净买入'
      || char(10) || char(10)
      || '据 bloomingbit 报道，尽管隔夜美股半导体板块普遍承压走弱，韩国综合股价指数（KOSPI）于 12 月 23 日却走出强势独立反弹行情，收盘大涨 1.87%。更令市场瞩目的是，此前已连续 14 个交易日净卖出韩股的外资机构当日首度转为净买入，释放出亚太核心科技与半导体资产估值修复及跨境资金轮动的重要信号。'
      || char(10) || char(10)
      || '深度观察：韩国 KOSPI 指数因权重高度集中于存储芯片与高端制造巨头，历来被称为全球半导体景气度与跨境流动性的「金丝雀」。在连续 14 个交易日遭遇外资单边抛售后，面对美股芯片股回调却出现「利空不跌反涨」的背离走势，通常意味着前期悲观的出口管制与周期见顶预期已在估值中得到较充分的提前定价（Priced-in）。在全球机构跨市场再平衡的视角下，当美股头部科技股估值高企且波动加剧时，具备 HBM 高带宽内存产能优势且估值处于低位的亚太核心供应链资产，正重新成为跨境资金逢低配置的对冲选项。'
      || char(10) || char(10)
      || '讨论引导：当美股芯片龙头剧烈震荡、而韩国等亚太半导体核心市场开始出现外资止跌回流信号，你认为这代表全球 AI 硬件产业链正在迎来区域估值再平衡，还是仅仅是年底机构调仓带来的短暂技术性反弹？'
      || char(10) || char(10)
      || '#韩国股市 #KOSPI #半导体 #跨境资金'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- bloomingbit: https://en.bloomingbit.io/feed/news/127165',
    'https://media.bloomingbit.io/news/a785c86d-a0a2-4073-91eb-00b94cc051cf.webp',
    '["韩国股市","KOSPI","半导体","跨境资金"]',
    0,
    0,
    '2026-12-23T01:11:00.000Z',
    '2026-12-23T01:11:00.000Z'
  ),
  (
    'trend_20261223_0100_kotra_db_insurance_sme_tech_dispute_support',
    'official_trends',
    '为出海硬科技撑起「专利保护伞」！韩国 KOTRA 联合 DB 财险补贴中小企业海外技术纠纷诉讼保险费'
      || char(10) || char(10)
      || '据韩联社（연합뉴스）报道，大韩贸易投资振兴公社（KOTRA）近日宣布与 DB 损害保险（DB Insurance）合作启动专项扶持计划，将为 5 家拓展海外市场的韩国中小科技企业提供海外技术与知识产权纠纷诉讼保险的保费补贴，帮助研发型中小企业有效降低出海后遭遇跨国专利侵权诉讼时的财务与合规风险。'
      || char(10) || char(10)
      || '深度观察：对于技术驱动型中小企业而言，产品打入欧美日等成熟市场后，往往最致命的绊脚石不是产品力不够，而是突如其来的跨国专利诉讼或「专利流氓（NPE）」狙击——动辄数百万美元的海外律师费与禁售令威胁，足以让一家现金流健康的成长型企业瞬间失血。KOTRA 携手商业保险机构引入「政策补贴 + 知识产权诉讼保险」的风险共担机制，实质上是用极低的公共杠杆撬动商业风控工具，把不可预测的海外法律尾部风险转化为可预算的保费成本。这套「政保协同」的护航模式，对所有正在加速全球化的亚洲硬科技与软件出海企业都极具参考价值。'
      || char(10) || char(10)
      || '讨论引导：对于资金和法务团队都相对有限的中小科技企业来说，在出海前期做知识产权风险防控时，你觉得最务实的投入顺序是「提前布局核心海外专利池」、「做 FTO 自由实施排查」，还是「借助诉讼保险转移极端赔付风险」？'
      || char(10) || char(10)
      || '#知识产权 #专利诉讼 #硬科技出海 #合规治理'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- 연합뉴스: https://www.yna.co.kr/view/AKR20261223024500003',
    'https://img0.yna.co.kr/photo/cms/2026/10/02/83/PCM20261002000183003_P4.jpg',
    '["知识产权","专利诉讼","硬科技出海","合规治理"]',
    0,
    0,
    '2026-12-23T01:12:00.000Z',
    '2026-12-23T01:12:00.000Z'
  ),
  (
    'trend_20261223_0100_keisei_oshiage_line_train_derailment_halt',
    'official_trends',
    '日本京成电铁押上线突发列车脱轨事故！全线紧急暂停运营，高密度都市圈轨交安全监测再受审视'
      || char(10) || char(10)
      || '据日本放送协会（NHK）报道，12 月 23 日早间，日本京成电铁押上线一列普通列车发生脱轨事故，导致押上线全线被迫暂停运营，初步通报约有 4 人受伤。由于该线路是串联东京都市圈核心通勤与直通机场换乘的重要动脉，事故迅速引发当地公众及工程界对高密度轨道交通信号联锁、道岔维护与在线监测系统的高度关注。'
      || char(10) || char(10)
      || '深度观察：东京都市圈私铁与地铁网络以极高的发车密度、多公司跨线直通运行和严苛准点率著称，但高度耦合的运行图也意味着任何一处道岔转辙机故障、轮轨几何形变或信号联锁异常，都可能引发大范围连锁停运。从现代轨道交通工程趋势看，传统依赖夜间「天窗期」人工巡检的预防性维护（PM）模式，正加速向基于车载高频加速度传感器、轨旁光纤声学监测（DAS）与边缘 AI 异常诊断的「状态修与预测性维护（CBM/PdM）」演进——在微小轮轨异常演化为脱轨事故前实现毫秒级预警与限速联锁，是超大城市轨交安全升级的核心方向。'
      || char(10) || char(10)
      || '讨论引导：在超大城市高密度运行的轨道交通系统中，你认为最值得优先投入升级的智能运维技术是「全线轨旁实时传感监测」、「列车自主障碍物与脱轨早期感知」，还是「发生突发中断时的跨线路自动化应急调度与客流引导」？'
      || char(10) || char(10)
      || '#轨道交通 #京成押上线 #交通安全 #智能运维'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- NHK: https://news.web.nhk/newsweb/na/nd-20261223de96046',
    'https://imgu.web.nhk/news/u/news/nd/kiji/20261223de96046/20261223de96046_E0000303869_1_l.jpg',
    '["轨道交通","京成押上线","交通安全","智能运维"]',
    0,
    0,
    '2026-12-23T01:13:00.000Z',
    '2026-12-23T01:13:00.000Z'
  ),
  (
    'trend_20261223_0100_nippon_steel_blast_furnace_consolidation_2027',
    'official_trends',
    '本土高炉整合箭在弦上！日媒前瞻日本制铁 2027 产能收缩路径：老龄化内需萎缩倒逼低碳电炉转型'
      || char(10) || char(10)
      || '据日本商业媒体《钻石周刊》在线版（ダイヤモンド・オンライン）深度分析，受日本本土人口持续减少、基建与制造内需长期萎缩的影响，以日本制铁（Nippon Steel）为代表的头部钢铁巨头尽管通过拓展海外市场改善了整体盈利结构，但在 2027 年前后进一步关停整合日本本土传统高炉产能、加速向低碳电炉炼钢转型已势在必行。'
      || char(10) || char(10)
      || '深度观察：高炉—转炉长流程炼钢属于典型的重资产、高固定成本与高碳排工业体系，一旦本土粗钢需求跌破盈亏平衡线，维持多座老旧高炉低负荷运转就会严重吞噬现金流。日本制铁的战略路径非常清晰——「国内做减法与绿色升级（关停冗余高炉、用大型电炉结合直接还原铁攻克高端汽车板质量瓶颈），海外做增量（切入印度、北美等高增长市场）」。从能源与工业脱碳工程角度看，大型电炉替代传统高炉不仅是产能出清，更是对绿电供应稳定性、废钢精分回收体系与冶金工艺数字孪生控制的系统性重构。'
      || char(10) || char(10)
      || '讨论引导：面对传统重工业在成熟经济体普遍遭遇的「内需见顶 + 碳中和刚性约束」双重挤压，你认为老牌制造巨头更成功的转型范式是「断臂收缩本土产能、全力出海并购」，还是「押注氢冶金与绿色电炉技术输出标准」？'
      || char(10) || char(10)
      || '#日本制铁 #低碳冶金 #钢铁行业 #产业转型'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- ダイヤモンド・オンライン: https://diamond.jp/articles/-/404900',
    'https://dol.ismcdn.jp/mwimgs/b/d/-/img_bd8936bb85eeecb5f28a727af5d2eb56318351.jpg',
    '["日本制铁","低碳冶金","钢铁行业","产业转型"]',
    0,
    0,
    '2026-12-23T01:14:00.000Z',
    '2026-12-23T01:14:00.000Z'
  ),
  (
    'trend_20261223_0100_disney_plus_hulu_holiday_streaming_trends',
    'official_trends',
    '从《小鬼当家》到《虎胆龙威》！迪士尼发布假日流媒体观影洞察：经典老片库成 Disney+ 与 Hulu 留存王牌'
      || char(10) || char(10)
      || '据华特迪士尼公司（The Walt Disney Company）官方发布的假日季流媒体观影洞察，从合家欢经典《小鬼当家》（Home Alone）到硬核动作片《虎胆龙威》（Die Hard），大批经典节庆老片在 Disney+ 与 Hulu 平台上再度领跑播放榜单，充分印证了高辨识度经典版权库在节日高峰期的持久号召力。'
      || char(10) || char(10)
      || '深度观察：在流媒体行业普遍从「疯狂烧钱卷新剧」转向「严控内容摊销成本与提升订阅留存（Retention）」的当下，经典老片库的「季节性长尾复利」价值被严重低估了。一部拍摄于数十年前的国民级节日电影，其摊销成本早已归零，却能在每年 12 月借由 Disney+ 与 Hulu 的跨平台捆绑入口、季节性专题编排与个性化推荐算法，重新精准触达多代家庭用户并大幅降低年底退订率（Churn Rate）。这本质上是把「百年 IP 资产」与「现代推荐系统周期性召回策略」结合后的高毛利飞轮。'
      || char(10) || char(10)
      || '讨论引导：每到年底假日季，你是更喜欢在流媒体平台上重温《小鬼当家》《哈利·波特》这类陪伴多年的经典老片，还是更期待平台集中上线全新的高预算原创贺岁大片？'
      || char(10) || char(10)
      || '#迪士尼 #流媒体 #推荐算法 #版权运营'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- The Walt Disney Company: https://thewaltdisneycompany.com/news/holiday-movies-streaming/',
    'https://thewaltdisneycompany.com/app/uploads/2026/12/Holidays-synergy-DOOH-16x9-1.png',
    '["迪士尼","流媒体","推荐算法","版权运营"]',
    0,
    0,
    '2026-12-23T01:15:00.000Z',
    '2026-12-23T01:15:00.000Z'
  ),
  (
    'trend_20261223_0100_korea_second_public_agency_relocation_350',
    'official_trends',
    '覆盖首都圈约 350 家机构！韩国正式公布第二轮公共机构地方迁移计划，力破首尔都市圈过度集聚困局'
      || char(10) || char(10)
      || '据韩联社（연합뉴스）报道，韩国政府于 12 月 23 日正式发布第二轮公共机构地方迁移方案，将位于首都圈内的约 350 家公共机构纳入迁移目标名单。此举旨在进一步缓解首尔及周边首都圈的人口、资源与公共服务过度集中问题，同时带动非首都圈地方城市的区域产业集群升级与数字政务基础设施均衡布局。'
      || char(10) || char(10)
      || '深度观察：将数百家公共机构从超级都市圈迁往地方，绝非简单的「办公楼搬家」，而是一项涉及区域经济地理与数字政务底座的系统工程。回顾韩国第一轮创新城市（Innovation City）迁移经验，若仅靠行政指令物理搬迁、缺乏配套科研生态与高品质远程协同能力，极易出现大量员工「周末双城通勤」的空心化现象。在云计算、统一电子政务云与跨区域高速光纤网络全面成熟的今天，第二轮迁移能否真正成功，关键在于能否把公共机构的数据采购、科研外包与地方高校/科技园区深度绑定，让「数字政务需求」真正在地方孵化出可持续的本土产业生态。'
      || char(10) || char(10)
      || '讨论引导：在远程办公与数字政务高度普及的今天，你认为通过「大规模将公共机构迁出核心超大城市」来带动区域均衡发展，配合哪些产业或数字化配套措施才能避免沦为「人留首都、牌子下乡」？'
      || char(10) || char(10)
      || '#韩国政策 #区域协同 #数字政务 #产业集群'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- 연합뉴스: https://www.yna.co.kr/view/AKR20261222168700001',
    'https://img4.yna.co.kr/photo/cms/2026/12/23/04/PCM20261223000004990_P4.jpg',
    '["韩国政策","区域协同","数字政务","产业集群"]',
    0,
    0,
    '2026-12-23T01:16:00.000Z',
    '2026-12-23T01:16:00.000Z'
  ),
  (
    'trend_20261223_0100_twitch_new_ceo_stephen_gillett_streaming_noob',
    'official_trends',
    '新任 Twitch CEO 坦承自己是直播「新手」竟不知可送订阅！跨界高管入主引发创作者社区热议'
      || char(10) || char(10)
      || '据 Dexerto 报道，即将执掌亚马逊旗下游戏直播巨头 Twitch 的新任 CEO Stephen Gillett 公开坦言，自己在直播领域还是个「新手（noob）」，甚至在此前并不了解平台最核心的互动与变现机制之一——「赠送订阅（Gifted Subs）」。这一坦率表态迅速在 Twitch 主播与观众社区引发激烈讨论，外界普遍关注跨界职业经理人能否真正理解并守护创作者文化。'
      || char(10) || char(10)
      || '深度观察：这起舆论风波戳中了内容与社区平台治理中一个经典悖论：「懂财报与企业运营的职业高管」与「懂社区亚文化与产品细节的原生掌舵者」之间的断层。对于 Twitch 这样长期面临高昂视频带宽/转码成本（CDN 与边缘推流开销）、同时又高度依赖主播与核心粉丝情感纽带变现的平台而言，Gifted Subs 不只是一个支付按钮，更是驱动直播间狂欢、裂变拉新与高分成收入的底层社交货币。跨界 CEO 坦承无知虽展现了一定真诚，但要赢得创作者信任，必须尽快通过「深度吃狗粮（Dogfooding）」补齐社区直觉，在降本增效与不伤创作者生态之间走稳钢丝。'
      || char(10) || char(10)
      || '讨论引导：对于 Twitch、B 站或 GitHub 这类强社区属性的产品，你觉得新任 CEO 是「必须本身就是重度核心用户、深谙社区文化」更重要，还是「具备强商业化与组织管理能力、把产品细节交给专业团队」更现实？'
      || char(10) || char(10)
      || '#Twitch #直播平台 #创作者经济 #产品治理'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Dexerto: https://www.dexerto.com/twitch/new-twitch-ceo-admits-hes-a-streaming-noob-and-didnt-know-you-can-gift-subs-3437645/',
    'https://www.dexerto.com/cdn-image/wp-content/uploads/2026/12/17/New-Twitch-CEO-admits-hes-a-streaming-noob-and-didnt-know-you-can-gift-subs.jpg',
    '["Twitch","直播平台","创作者经济","产品治理"]',
    0,
    0,
    '2026-12-23T01:17:00.000Z',
    '2026-12-23T01:17:00.000Z'
  ),
  (
    'trend_20261223_0100_texas_40m_grant_tesla_austin_semiconductor_fab',
    'official_trends',
    '获批 4000 万美元州级补助！得克萨斯州力挺特斯拉在奥斯汀超级工厂建设 200 万平方英尺半导体设施'
      || char(10) || char(10)
      || '据 FOX 7 Austin 报道，美国得克萨斯州正式批准向特斯拉（Tesla）提供 4000 万美元的州级补助资金，用于支持特斯拉在其奥斯汀超级工厂（Gigafactory Texas）园区内建设一座占地达 200 万平方英尺的半导体设施。这一补贴落地，凸显出美国地方政府围绕 AI 算力芯片制造与先进研发集群展开的激烈政策激励竞逐。'
      || char(10) || char(10)
      || '深度观察：相对于动辄数十亿美元的半导体设施总投资，4000 万美元的州级直接补助在绝对金额上只是「撬动杠杆」，但其背后的战略信号却极为清晰——得州正试图在奥斯汀打造横跨「整车制造 + 自动驾驶 AI 芯片研发 + 先进封装与制造验证」的垂直一体化硬科技超级走廊。对地方政府而言，通过现金补助、电力水务基建配套与税收减免绑定龙头企业的研发级晶圆设施，不仅能带来高薪半导体工程师岗位，更能吸引上游光刻设备维护、特种化学品与测试封装供应链就近聚集，形成极难被迁移的产业集群护城河。'
      || char(10) || char(10)
      || '讨论引导：在各国和各州纷纷砸出补贴争夺 AI 芯片与半导体制造项目的浪潮下，你认为最能决定一座半导体产业集群长期成败的核心要素，是「地方财政与税收补贴力度」，还是「稳定的电力水资源与顶尖工程人才密度」？'
      || char(10) || char(10)
      || '#特斯拉 #半导体制造 #产业政策 #AI芯片'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- FOX 7 Austin: https://www.fox7austin.com/news/tesla-gets-40m-texas-grant-build-semiconductor-facility',
    'https://images.foxtv.com/static.fox7austin.com/www.fox7austin.com/content/uploads/2026/12/1200/630/gettyimages-2292811948-1.jpg?ve=1&tl=1',
    '["特斯拉","半导体制造","产业政策","AI芯片"]',
    0,
    0,
    '2026-12-23T01:18:00.000Z',
    '2026-12-23T01:18:00.000Z'
  ),
  (
    'trend_20261223_0100_michael_fassbender_hope_netflix_scifi_hit',
    'official_trends',
    '上线 Netflix 即成现象级黑马！迈克尔·法斯宾德 R 级科幻片《Hope》引爆流媒体榜单，验证算法二次分发威力'
      || char(10) || char(10)
      || '据 Collider 报道，由迈克尔·法斯宾德（Michael Fassbender）主演的 R 级科幻电影《Hope》在登陆 Netflix 后凭借强劲的观众口碑发酵，迅速冲上平台热门排行榜并成为即刻爆款。该片的走红再次证明，极具风格化的类型片在流媒体「院线后窗口期」依然拥有巨大的二次引爆与长尾商业空间。'
      || char(10) || char(10)
      || '深度观察：在传统院线排片体系下，中等预算、硬核 R 级科幻片往往因分级受众受限和宣发预算不足，极易在首周末被超级英雄大片挤压排片；但进入 Netflix 这类全球化订阅流媒体后，分发逻辑从「抢占有限影厅银幕」切换为「基于观看完播率与兴趣标签的精准算法冷启动」。只要前 48 小时在核心科幻受众中跑出高完播率与社交讨论度，推荐引擎就会自动将其推向首页焦点位与全球多语种市场，实现几乎零边际宣发成本的跨区破圈。这种机制正在重塑制片厂对 R 级硬核类型片的绿灯评估模型。'
      || char(10) || char(10)
      || '讨论引导：你会因为流媒体平台的热门榜单或个性化算法推荐，去点开一部原本在院线阶段错过的 R 级科幻或小众类型片吗？你觉得算法分发是在「拯救好口碑佳作」，还是会让观影口味越来越趋同？'
      || char(10) || char(10)
      || '#Netflix #科幻电影 #内容分发 #流媒体'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Collider: https://collider.com/michael-fassbender-hope-netflix-streaming-success-december-2026/',
    'https://static0.colliderimages.com/wordpress/wp-content/uploads/2026/04/michael-fassbender.jpg?w=1600&h=900&fit=crop',
    '["Netflix","科幻电影","内容分发","流媒体"]',
    0,
    0,
    '2026-12-23T01:19:00.000Z',
    '2026-12-23T01:19:00.000Z'
  ),
  (
    'trend_20261223_0100_netflix_top10_bad_day_23_5m_live_boxing',
    'official_trends',
    '首周 2350 万次观看登顶！Netflix 全球榜单见证《Bad Day》爆火与重量级拳击直播破纪录，「点播 + 直播」双引擎发威'
      || char(10) || char(10)
      || '据 What''s on Netflix 公布的 Netflix 最新一周全球 Top 10 榜单数据，卡梅隆·迪亚兹（Cameron Diaz）回归主演的新作《Bad Day》首周便斩获 2350 万次观看强势登顶；与此同时，同期播出的 Fury 对阵 Joshua 重量级拳击直播赛事也刷新平台观看纪录，全面印证了流媒体巨头「高人气原创电影 + 顶级体育实时直播」双引擎战略的爆发力。'
      || char(10) || char(10)
      || '深度观察：从流媒体系统工程与商业变现双视角看，点播（VOD）与超大规模实时体育直播（Live Streaming）对基础设施的要求截然不同：点播依靠 Open Connect 边缘缓存节点在闲时预分发即可从容削峰，而数千万全球观众在同一秒涌入拳击大战现场，则会直接把低延迟直播推流、实时转码集群、动态广告插播（SSAI）与瞬时并发鉴权推向极限。Netflix 敢于在圣诞档期同时打响头部原创电影与重量级拳赛直播，不仅说明其全球直播 CDN 与容灾架构日趋成熟，也标志着大型实时赛事正成为流媒体拉升广告套餐（Ad-tier）变现效率的最强抓手。'
      || char(10) || char(10)
      || '讨论引导：当 Netflix 等流媒体平台越来越频繁地引入重量级体育直播与大型真人秀现场，你愿意为了「独家体育赛事直播」继续为流媒体订阅买单，还是更希望平台把预算集中在高质量影视剧点播内容上？'
      || char(10) || char(10)
      || '#Netflix #体育直播 #流媒体架构 #全球榜单'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- What''s on Netflix: https://www.whats-on-netflix.com/news/top-10-reports/netflix-top-10s-bad-day-opens-to-23-5m-views-as-the-murder-of-jonbenet-ramsey-starts-solidly/',
    'https://www.whats-on-netflix.com/wp-content/uploads/2026/12/netflix-top-10s-the-murder-of-jonbenet-ramsey-bad-day.jpg',
    '["Netflix","体育直播","流媒体架构","全球榜单"]',
    0,
    0,
    '2026-12-23T01:20:00.000Z',
    '2026-12-23T01:20:00.000Z'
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
  'trend_20261223_0100_safepay_ransomware_apple_icloud_claim',
  'trend_20261223_0100_anthropic_claude_bitcoin_quantum_crypto_notes',
  'trend_20261223_0100_capitaland_capitastar_app_outage_checks',
  'trend_20261223_0100_ben_affleck_netflix_animals_ai_backlash',
  'trend_20261223_0100_ionq_resale_filing_stock_drop_9pct',
  'trend_20261223_0100_sam_altman_napa_compound_silicon_valley_bunkers',
  'trend_20261223_0100_vibe_hacking_gpt_6_2_cyber_router_firmware',
  'trend_20261223_0100_meta_facebook_messenger_instagram_global_outage',
  'trend_20261223_0100_ps_store_holiday_free_ps5_ps4_games',
  'trend_20261223_0100_brain_protein_boost_clears_alzheimers_plaques',
  'trend_20261223_0100_kospi_rebounds_187pct_foreign_buying_returns',
  'trend_20261223_0100_kotra_db_insurance_sme_tech_dispute_support',
  'trend_20261223_0100_keisei_oshiage_line_train_derailment_halt',
  'trend_20261223_0100_nippon_steel_blast_furnace_consolidation_2027',
  'trend_20261223_0100_disney_plus_hulu_holiday_streaming_trends',
  'trend_20261223_0100_korea_second_public_agency_relocation_350',
  'trend_20261223_0100_twitch_new_ceo_stephen_gillett_streaming_noob',
  'trend_20261223_0100_texas_40m_grant_tesla_austin_semiconductor_fab',
  'trend_20261223_0100_michael_fassbender_hope_netflix_scifi_hit',
  'trend_20261223_0100_netflix_top10_bad_day_23_5m_live_boxing'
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
    'tt_20261223_0100_safepay_ransomware_apple_icloud_claim',
    '2026-12-23:US:safepay-ransomware-apple-icloud-claim',
    'US',
    'safepay-ransomware-apple-icloud-claim',
    'apple hack',
    '苹果安全',
    '200+',
    200,
    95,
    '[{"title":"SafePay Ransomware Gang claims Apple iCloud Servers Data Breach","url":"https://www.cybersecurity-insiders.com/safepay-ransomware-gang-claims-apple-icloud-servers-data-breach/","source":"Cybersecurity Insiders","snippet":"SafePay ransomware gang claims it breached Apple iCloud servers and exfiltrated data, going public after allegedly receiving no active response from Apple."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0100_safepay_ransomware_apple_icloud_claim',
    '2026-12-23T01:01:00.000Z',
    '2026-12-23T01:01:00.000Z',
    '2026-12-23T01:01:00.000Z'
  ),
  (
    'tt_20261223_0100_anthropic_claude_bitcoin_quantum_crypto_notes',
    '2026-12-23:DE:anthropic-claude-bitcoin-quantum-crypto-notes',
    'DE',
    'anthropic-claude-bitcoin-quantum-crypto-notes',
    'btc',
    'Anthropic',
    '5000+',
    5000,
    96,
    '[{"title":"Anthropic''s Claude Publishes Notes Reviewing Bitcoin''s Proposed Quantum Cryptography Upgrade","url":"https://bitcoinmagazine.com/news/anthropics-claude-publishes-notes","source":"Bitcoin Magazine","snippet":"Anthropic publishes 222 cryptography review notes labeled By Claude, including an analysis of Bitcoin''s proposed post-quantum upgrade warning of potential fund-freeze risks if standard signing options are disabled."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0100_anthropic_claude_bitcoin_quantum_crypto_notes',
    '2026-12-23T01:02:00.000Z',
    '2026-12-23T01:02:00.000Z',
    '2026-12-23T01:02:00.000Z'
  ),
  (
    'tt_20261223_0100_capitaland_capitastar_app_outage_checks',
    '2026-12-23:SG:capitaland-capitastar-app-outage-checks',
    'SG',
    'capitaland-capitastar-app-outage-checks',
    'capitastar',
    '凯德集团',
    '100+',
    100,
    90,
    '[{"title":"CapitaLand rewards app, CapitaStar, temporarily unavailable","url":"https://www.straitstimes.com/singapore/capitaland-rewards-app-capitastar-temporarily-unavailable","source":"The Straits Times","snippet":"CapitaLand''s CapitaStar rewards and payment app in Singapore becomes temporarily unavailable as the operator conducts security checks to safeguard member accounts."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0100_capitaland_capitastar_app_outage_checks',
    '2026-12-23T01:03:00.000Z',
    '2026-12-23T01:03:00.000Z',
    '2026-12-23T01:03:00.000Z'
  ),
  (
    'tt_20261223_0100_ben_affleck_netflix_animals_ai_backlash',
    '2026-12-23:US:ben-affleck-netflix-animals-ai-backlash',
    'US',
    'ben-affleck-netflix-animals-ai-backlash',
    'netflix movies',
    'Netflix',
    '200+',
    200,
    91,
    '[{"title":"Ben Affleck Addresses AI Backlash Over Netflix Action Thriller","url":"https://movieweb.com/ben-affleck-ai-backlash-animals/","source":"MovieWeb","snippet":"Ben Affleck responds to AI backlash surrounding his Netflix action thriller Animals, revealing lawyers initially demanded all AI elements be removed."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0100_ben_affleck_netflix_animals_ai_backlash',
    '2026-12-23T01:04:00.000Z',
    '2026-12-23T01:04:00.000Z',
    '2026-12-23T01:04:00.000Z'
  ),
  (
    'tt_20261223_0100_ionq_resale_filing_stock_drop_9pct',
    '2026-12-23:KR:ionq-resale-filing-stock-drop-9pct',
    'KR',
    'ionq-resale-filing-stock-drop-9pct',
    'ionq',
    'IonQ',
    '100+',
    100,
    92,
    '[{"title":"IonQ Sinks 9% After Registering 3.45 Million Shares for Resale by an Existing Holder","url":"https://247wallst.com/investing/2026/12/22/ionq-sinks-9-after-registering-3-45-million-shares-for-resale-by-an-existing-holder-as-chip-curbs-weigh-on-tech-stocks/","source":"24/7 Wall St.","snippet":"IonQ shares fall 9% following a 3.45 million share resale registration by an existing holder, compounded by chip export curbs and profit-taking after a 60% monthly rally."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0100_ionq_resale_filing_stock_drop_9pct',
    '2026-12-23T01:05:00.000Z',
    '2026-12-23T01:05:00.000Z',
    '2026-12-23T01:05:00.000Z'
  ),
  (
    'tt_20261223_0100_sam_altman_napa_compound_silicon_valley_bunkers',
    '2026-12-23:NL:sam-altman-napa-compound-silicon-valley-bunkers',
    'NL',
    'sam-altman-napa-compound-silicon-valley-bunkers',
    'bunker',
    'SamAltman',
    '200+',
    200,
    91,
    '[{"title":"Inside Sam Altman''s massive Napa Valley compound and Silicon Valley''s tech titan bunker boom","url":"https://www.foxbusiness.com/technology/inside-sam-altmans-massive-napa-valley-compound-silicon-valleys-tech-titan-bunker-boom","source":"Fox Business","snippet":"OpenAI CEO Sam Altman invests over $14 million expanding his Napa Valley compound with diesel generators and large water storage, renewing debate over Silicon Valley off-grid preparedness."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0100_sam_altman_napa_compound_silicon_valley_bunkers',
    '2026-12-23T01:06:00.000Z',
    '2026-12-23T01:06:00.000Z',
    '2026-12-23T01:06:00.000Z'
  ),
  (
    'tt_20261223_0100_vibe_hacking_gpt_6_2_cyber_router_firmware',
    '2026-12-23:PK:vibe-hacking-gpt-6-2-cyber-router-firmware',
    'PK',
    'vibe-hacking-gpt-6-2-cyber-router-firmware',
    'gpt 6.2 cyber',
    'GPT-6.2',
    '200+',
    200,
    96,
    '[{"title":"''Vibe hacking'' let GPT-6.2 Cyber crack a router''s firmware with almost no human help","url":"https://the-decoder.com/vibe-hacking-let-gpt-6-2-cyber-crack-a-routers-firmware-with-almost-no-human-help/","source":"The Decoder","snippet":"The Decoder reports that an autonomous Vibe Hacking workflow enabled GPT-6.2 Cyber to analyze compiled binaries and router firmware without readable source code to find and fix vulnerabilities."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0100_vibe_hacking_gpt_6_2_cyber_router_firmware',
    '2026-12-23T01:07:00.000Z',
    '2026-12-23T01:07:00.000Z',
    '2026-12-23T01:07:00.000Z'
  ),
  (
    'tt_20261223_0100_meta_facebook_messenger_instagram_global_outage',
    '2026-12-23:PL:meta-facebook-messenger-instagram-global-outage',
    'PL',
    'meta-facebook-messenger-instagram-global-outage',
    'messenger',
    'Meta',
    '100+',
    100,
    94,
    '[{"title":"Facebook, Messenger, and Instagram are down globally","url":"https://techpana.com/en/facebook-down-in-nepal/","source":"TechPana","snippet":"Meta''s Facebook, Messenger, and Instagram suffer a global service outage disrupting logins and messaging across regions, testing shared authentication and gateway fault isolation."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0100_meta_facebook_messenger_instagram_global_outage',
    '2026-12-23T01:08:00.000Z',
    '2026-12-23T01:08:00.000Z',
    '2026-12-23T01:08:00.000Z'
  ),
  (
    'tt_20261223_0100_ps_store_holiday_free_ps5_ps4_games',
    '2026-12-23:CL:ps-store-holiday-free-ps5-ps4-games',
    'CL',
    'ps-store-holiday-free-ps5-ps4-games',
    'playstation store',
    'PlayStation',
    '200+',
    200,
    89,
    '[{"title":"PS Store Adds Batch of Free PS5, PS4 Games Ahead of Holiday","url":"https://www.playstationlifestyle.net/2026/12/22/free-ps5-ps4-games-ps-store-december-22-2026","source":"PlayStation LifeStyle","snippet":"Sony''s PlayStation Store rolls out a new batch of free PS5 and PS4 games ahead of the 2026 holiday season to boost console engagement beyond paid subscriptions."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0100_ps_store_holiday_free_ps5_ps4_games',
    '2026-12-23T01:09:00.000Z',
    '2026-12-23T01:09:00.000Z',
    '2026-12-23T01:09:00.000Z'
  ),
  (
    'tt_20261223_0100_brain_protein_boost_clears_alzheimers_plaques',
    '2026-12-23:CA:brain-protein-boost-clears-alzheimers-plaques',
    'CA',
    'brain-protein-boost-clears-alzheimers-plaques',
    'sciencedaily',
    '阿尔茨海默病',
    '100+',
    100,
    93,
    '[{"title":"Boosting one protein helps the brain clear its own Alzheimer''s plaques","url":"https://www.sciencedaily.com/releases/2026/12/261221073127.htm","source":"ScienceDaily","snippet":"Mouse studies show boosting a single key brain protein activates natural clearance mechanisms that remove existing Alzheimer''s amyloid plaques and protect cognitive function."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0100_brain_protein_boost_clears_alzheimers_plaques',
    '2026-12-23T01:10:00.000Z',
    '2026-12-23T01:10:00.000Z',
    '2026-12-23T01:10:00.000Z'
  ),
  (
    'tt_20261223_0100_kospi_rebounds_187pct_foreign_buying_returns',
    '2026-12-23:TW:kospi-rebounds-187pct-foreign-buying-returns',
    'TW',
    'kospi-rebounds-187pct-foreign-buying-returns',
    'kospi',
    '韩国股市',
    '100+',
    100,
    92,
    '[{"title":"Kospi Gains 1.87% Despite US Chip Selloff as Foreign Investors Buy for First Time in 14 Sessions","url":"https://en.bloomingbit.io/feed/news/127165","source":"bloomingbit","snippet":"South Korea''s KOSPI rebounds 1.87% on Dec 23 despite overnight US chip weakness, with foreign investors turning net buyers for the first time in 14 sessions."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0100_kospi_rebounds_187pct_foreign_buying_returns',
    '2026-12-23T01:11:00.000Z',
    '2026-12-23T01:11:00.000Z',
    '2026-12-23T01:11:00.000Z'
  ),
  (
    'tt_20261223_0100_kotra_db_insurance_sme_tech_dispute_support',
    '2026-12-23:KR:kotra-db-insurance-sme-tech-dispute-support',
    'KR',
    'kotra-db-insurance-sme-tech-dispute-support',
    '보험',
    '知识产权',
    '200+',
    200,
    90,
    '[{"title":"코트라, DB손해보험과 수출기업 해외 기술분쟁 소송보험료 지원","url":"https://www.yna.co.kr/view/AKR20261223024500003","source":"연합뉴스","snippet":"KOTRA partners with DB Insurance to subsidize overseas technology and IP dispute litigation insurance premiums for five exporting Korean tech SMEs."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0100_kotra_db_insurance_sme_tech_dispute_support',
    '2026-12-23T01:12:00.000Z',
    '2026-12-23T01:12:00.000Z',
    '2026-12-23T01:12:00.000Z'
  ),
  (
    'tt_20261223_0100_keisei_oshiage_line_train_derailment_halt',
    '2026-12-23:JP:keisei-oshiage-line-train-derailment-halt',
    'JP',
    'keisei-oshiage-line-train-derailment-halt',
    '京成押上線',
    '轨道交通',
    '20000+',
    20000,
    95,
    '[{"title":"京成電鉄 運転見合わせ 脱線の情報も","url":"https://news.web.nhk/newsweb/na/nd-20261223de96046","source":"NHK","snippet":"A local train derails on Japan''s Keisei Oshiage Line on the morning of Dec 23, halting full-line service with preliminary reports of about four injuries."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0100_keisei_oshiage_line_train_derailment_halt',
    '2026-12-23T01:13:00.000Z',
    '2026-12-23T01:13:00.000Z',
    '2026-12-23T01:13:00.000Z'
  ),
  (
    'tt_20261223_0100_nippon_steel_blast_furnace_consolidation_2027',
    '2026-12-23:JP:nippon-steel-blast-furnace-consolidation-2027',
    'JP',
    'nippon-steel-blast-furnace-consolidation-2027',
    '日本製鉄',
    '日本制铁',
    '100+',
    100,
    90,
    '[{"title":"日本製鉄が「次に止める高炉」を大胆予測","url":"https://diamond.jp/articles/-/404900","source":"ダイヤモンド・オンライン","snippet":"Diamond Online analyzes how shrinking domestic demand in Japan makes further blast furnace consolidation and low-carbon electric arc furnace transition inevitable for Nippon Steel by 2027."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0100_nippon_steel_blast_furnace_consolidation_2027',
    '2026-12-23T01:14:00.000Z',
    '2026-12-23T01:14:00.000Z',
    '2026-12-23T01:14:00.000Z'
  ),
  (
    'tt_20261223_0100_disney_plus_hulu_holiday_streaming_trends',
    '2026-12-23:US:disney-plus-hulu-holiday-streaming-trends',
    'US',
    'disney-plus-hulu-holiday-streaming-trends',
    'home alone streaming',
    '迪士尼',
    '200+',
    200,
    89,
    '[{"title":"From ''Home Alone'' to ''Die Hard'': The Holiday Movies Fans Are Streaming on Disney+ and Hulu","url":"https://thewaltdisneycompany.com/news/holiday-movies-streaming/","source":"The Walt Disney Company","snippet":"Disney shares holiday streaming insights showing classic titles like Home Alone and Die Hard continuing to drive top viewership and retention across Disney+ and Hulu."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0100_disney_plus_hulu_holiday_streaming_trends',
    '2026-12-23T01:15:00.000Z',
    '2026-12-23T01:15:00.000Z',
    '2026-12-23T01:15:00.000Z'
  ),
  (
    'tt_20261223_0100_korea_second_public_agency_relocation_350',
    '2026-12-23:KR:korea-second-public-agency-relocation-350',
    'KR',
    'korea-second-public-agency-relocation-350',
    '공공기관 지방이전',
    '韩国政策',
    '1000+',
    1000,
    92,
    '[{"title":"정부, 2차 공공기관 지방이전 발표…수도권 소재 350곳 대상","url":"https://www.yna.co.kr/view/AKR20261222168700001","source":"연합뉴스","snippet":"South Korea''s government announces its second-phase public agency relocation plan targeting roughly 350 agencies in the Seoul metropolitan area to promote balanced regional growth."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0100_korea_second_public_agency_relocation_350',
    '2026-12-23T01:16:00.000Z',
    '2026-12-23T01:16:00.000Z',
    '2026-12-23T01:16:00.000Z'
  ),
  (
    'tt_20261223_0100_twitch_new_ceo_stephen_gillett_streaming_noob',
    '2026-12-23:NL:twitch-new-ceo-stephen-gillett-streaming-noob',
    'NL',
    'twitch-new-ceo-stephen-gillett-streaming-noob',
    'twitch',
    'Twitch',
    '100+',
    100,
    90,
    '[{"title":"New Twitch CEO admits he''s a streaming ''noob'' and didn''t know you can gift subs","url":"https://www.dexerto.com/twitch/new-twitch-ceo-admits-hes-a-streaming-noob-and-didnt-know-you-can-gift-subs-3437645/","source":"Dexerto","snippet":"Incoming Twitch CEO Stephen Gillett admits he is a streaming novice who previously did not know users could gift subscriptions, sparking creator community debate."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0100_twitch_new_ceo_stephen_gillett_streaming_noob',
    '2026-12-23T01:17:00.000Z',
    '2026-12-23T01:17:00.000Z',
    '2026-12-23T01:17:00.000Z'
  ),
  (
    'tt_20261223_0100_texas_40m_grant_tesla_austin_semiconductor_fab',
    '2026-12-23:TW:texas-40m-grant-tesla-austin-semiconductor-fab',
    'TW',
    'texas-40m-grant-tesla-austin-semiconductor-fab',
    'terafab',
    '特斯拉',
    '100+',
    100,
    94,
    '[{"title":"Tesla gets $40M grant from Texas to build semiconductor facility at Gigafactory","url":"https://www.fox7austin.com/news/tesla-gets-40m-texas-grant-build-semiconductor-facility","source":"FOX 7 Austin","snippet":"Texas approves a $40 million state grant supporting Tesla''s 2-million-square-foot semiconductor facility at Gigafactory Texas in Austin."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0100_texas_40m_grant_tesla_austin_semiconductor_fab',
    '2026-12-23T01:18:00.000Z',
    '2026-12-23T01:18:00.000Z',
    '2026-12-23T01:18:00.000Z'
  ),
  (
    'tt_20261223_0100_michael_fassbender_hope_netflix_scifi_hit',
    '2026-12-23:GB:michael-fassbender-hope-netflix-scifi-hit',
    'GB',
    'michael-fassbender-hope-netflix-scifi-hit',
    'michael fassbender',
    'Netflix',
    '200+',
    200,
    89,
    '[{"title":"Michael Fassbender''s Very R-Rated Sci-Fi Movie Is Officially an Instant Hit on Netflix","url":"https://collider.com/michael-fassbender-hope-netflix-streaming-success-december-2026/","source":"Collider","snippet":"Michael Fassbender''s R-rated sci-fi film Hope climbs Netflix charts rapidly via word-of-mouth and algorithmic post-theatrical distribution."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0100_michael_fassbender_hope_netflix_scifi_hit',
    '2026-12-23T01:19:00.000Z',
    '2026-12-23T01:19:00.000Z',
    '2026-12-23T01:19:00.000Z'
  ),
  (
    'tt_20261223_0100_netflix_top10_bad_day_23_5m_live_boxing',
    '2026-12-23:CZ:netflix-top10-bad-day-23-5m-live-boxing',
    'CZ',
    'netflix-top10-bad-day-23-5m-live-boxing',
    'cameron diaz',
    'Netflix',
    '100+',
    100,
    91,
    '[{"title":"Netflix Top 10s: Cameron Diaz'' ''Bad Day'' Opens to 23.5M Views","url":"https://www.whats-on-netflix.com/news/top-10-reports/netflix-top-10s-bad-day-opens-to-23-5m-views-as-the-murder-of-jonbenet-ramsey-starts-solidly/","source":"What''s on Netflix","snippet":"Cameron Diaz''s Bad Day opens at #1 on Netflix''s global Top 10 with 23.5 million views while the live Fury vs. Joshua boxing event sets a new viewership record."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0100_netflix_top10_bad_day_23_5m_live_boxing',
    '2026-12-23T01:20:00.000Z',
    '2026-12-23T01:20:00.000Z',
    '2026-12-23T01:20:00.000Z'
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
