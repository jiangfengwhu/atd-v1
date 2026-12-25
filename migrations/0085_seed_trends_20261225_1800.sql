-- Idempotent seed migration for 2026-12-25 18:00 UTC batch of 20 AI-polished Chinese trend posts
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
    'trend_20261225_1800_aia_hk_3m_customer_data_dark_web_claim',
    'official_trends',
    '暗网叫卖 800 美元？友邦香港回应「300 万客户资料外泄」传闻：暂未发现证据并已报警'
      || char(10) || char(10)
      || '据 unwire.hk 报道，近日暗网论坛流传一则帖子，声称以仅 800 美元低价兜售多达 300 万名友邦保险（AIA）香港客户的个人资料。友邦香港随即发表声明回应，称经初步核查目前并未发现系统遭入侵或客户资料外泄的证据，且已第一时间向香港警方报案并持续跟进。'
      || char(10) || char(10)
      || '深度观察：暗网市场上「低价兜售数百万级金融客户库」的帖文，往往呈现两种截然不同的风险形态：要么是真实拖库后的甩卖，要么是灰产把多年旧库、第三方营销中介泄露表与撞库数据重新拼接包装的「炒冷饭」样本。但对大型保险与金融机构而言，哪怕最终证实核心生产库未遭直接攻破，只要样本中包含真实保单号或高净值客户联系方式，就会立刻放大精准钓鱼与冒充理赔诈骗的次生危害。成熟的安全应急响应不仅要第一时间排查内部数据库与审计日志，更需主动采购或核验暗网样本、对受影响特征字段做溯源比对，并在信息透明与防止恐慌之间拿捏好对外披露节奏。'
      || char(10) || char(10)
      || '讨论引导：当金融或保险机构遭遇暗网兜售客户资料传闻时，你认为机构除了报警和否认外，是否应该公布样本核验结果并主动向可能受影响的用户发出防诈骗预警？'
      || char(10) || char(10)
      || '#网络安全 #数据泄露 #金融安全 #应急响应'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- unwire.hk: https://unwire.hk/2026/12/25/aia-hong-kong-dark-web-data-claims/tech-secure',
    'https://cdn.unwire.hk/wp-content/uploads/2026/12/fb_aia-hong-kong-dark-web-data-claims.png',
    '[{"url":"https://cdn.unwire.hk/wp-content/uploads/2026/12/fb_aia-hong-kong-dark-web-data-claims.png","alt":"友邦香港回应暗网 800 美元兜售 300 万客户资料传闻并报警配图"}]',
    '["网络安全","数据泄露","金融安全","应急响应"]',
    'zh',
    0,
    0,
    '2026-12-25T18:01:00.000Z',
    '2026-12-25T18:01:00.000Z'
  ),
  (
    'trend_20261225_1800_second_street_japan_54k_credit_card_breach',
    'official_trends',
    '连安全码都被日志记了半年！日本 Second Street 网店遭入侵，54,059 笔信用卡完整资料外泄'
      || char(10) || char(10)
      || '据 unwire.hk 报道，日本知名大型二手连锁品牌 Second Street 披露其线上商店系统遭到黑客入侵，导致高达 54,059 笔用户的信用卡完整卡号、有效期乃至背面安全码（CVV）外泄；更令人震惊的是，调查发现涉事系统日志此前曾违规留存相关敏感记录长达 6 个月。'
      || char(10) || char(10)
      || '深度观察：在 PCI-DSS 支付卡行业数据安全标准中，「绝对禁止在授权交易完成后以任何形式留存 CVV/CVC 安全码」是最基础的红线之一。此次事故暴露出传统零售电商在自建支付对接链路时的典型工程隐患：为了排查支付接口偶发报错，开发或运维往往随手开启了全量请求体日志打印，却未在网关层或日志采集管线中配置敏感字段脱敏过滤器，导致原本只在内存中一闪而过的明文卡号与安全码被静默落盘并保留半年，一旦 Web 应用出现漏洞即被攻击者整包打包带走。现代电商支付架构应尽可能采用发卡行/支付网关托管的 Tokenization 或嵌入式 iframe 收银台，从源头杜绝敏感卡数据触碰业务服务器与日志落盘。'
      || char(10) || char(10)
      || '讨论引导：在跨境海淘或中小型电商网站结账时，你是习惯直接输入信用卡号，还是会优先使用 Apple Pay、PayPal 或虚拟一次性卡号来隔离盗刷风险？'
      || char(10) || char(10)
      || '#网络安全 #数据泄露 #数据安全 #金融安全'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- unwire.hk: https://unwire.hk/2026/12/25/second-street-online-store-card-data-breach/tech-secure',
    'https://cdn.unwire.hk/wp-content/uploads/2026/12/fb_second-street-online-store-card-data-breach.png',
    '[{"url":"https://cdn.unwire.hk/wp-content/uploads/2026/12/fb_second-street-online-store-card-data-breach.png","alt":"日本二手连锁 Second Street 线上商店遭入侵致 54059 笔信用卡完整资料外泄配图"}]',
    '["网络安全","数据泄露","数据安全","金融安全"]',
    'zh',
    0,
    0,
    '2026-12-25T18:02:00.000Z',
    '2026-12-25T18:02:00.000Z'
  ),
  (
    'trend_20261225_1800_pope_leo_xiv_christmas_ai_ethics_warning',
    'official_trends',
    '圣诞弥撒再敲警钟！教宗良十四世谈 AI 伦理，呼吁警惕技术竞赛将人类尊严置于经济利益之下'
      || char(10) || char(10)
      || '据 unwire.hk 报道，教宗良十四世在圣诞弥撒致辞中再次聚焦人工智能伦理议题，严正警告全球科技与资本力量切勿在算法自动化与效率崇拜中迷失方向，强调任何技术演进都不能将人的生命价值与尊严置于纯粹的经济利益之下。'
      || char(10) || char(10)
      || '深度观察：梵蒂冈近年持续深度介入全球 AI 治理对话（如推动《罗马 AI 伦理呼吁》），并非停留在抽象道德宣讲，而是敏锐捕捉到了技术落地进入深水区后的社会撕裂点：当医疗分诊、信贷审批、用工裁员乃至军事目标识别越来越多地交由黑盒算法决策时，商业 KPI 与人类基本权益之间的摩擦正在急剧放大。相比于各国科技政策常受限于地缘竞争与产业护航，宗教与跨国伦理机构发出的价值警示，正在成为全球 AI 治理拼图中推动「人类最终决策权（Human-in-the-loop）」与可解释性底线的重要公共舆论锚点。'
      || char(10) || char(10)
      || '讨论引导：在医疗诊断、就业筛选和自动驾驶等直接关乎人身与生计的场景中，你认为哪些最终决策权必须由法规永久保留给人类，绝不能完全交给 AI？'
      || char(10) || char(10)
      || '#人工智能 #AI治理 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- unwire.hk: https://unwire.hk/2026/12/25/pope-leo-ai-christmas/ai',
    'https://cdn.unwire.hk/wp-content/uploads/2026/12/fb_pope-leo-ai-christmas.png',
    '[{"url":"https://cdn.unwire.hk/wp-content/uploads/2026/12/fb_pope-leo-ai-christmas.png","alt":"教宗良十四世圣诞弥撒再谈 AI 伦理警告不可将生命置于经济利益之下配图"}]',
    '["人工智能","AI治理","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-25T18:03:00.000Z',
    '2026-12-25T18:03:00.000Z'
  ),
  (
    'trend_20261225_1800_leverkusen_christmas_market_ai_music_300eur',
    'official_trends',
    '300 欧元买断整场背景音乐！德国勒沃库森圣诞市集改用 AI 生成配乐，商业版权生态迎冲击'
      || char(10) || char(10)
      || '据 unwire.hk 报道，德国勒沃库森一处圣诞市集今年宣布放弃传统商业版权曲库，转而全面采用 AI 生成的节日背景音乐；主办方仅花费约 300 欧元便买断整批定制歌曲，借此大幅削减原本高昂的公共场所音乐版权授权费（GEMA 费用）。'
      || char(10) || char(10)
      || '深度观察：这起发生在欧洲传统节日市集的小切口案例，精准映射出生成式 AI 音乐在 B 端商用公播场景的「降维打击」。在商场、咖啡馆、展会和市集等对背景音的「氛围合格度」要求高于「明星单曲辨识度」的场所，传统集体版权管理组织的阶梯收费长期是主办方的痛点。如今 AI 音乐工具让无版权负担的定制配乐边际成本骤降至数百欧元，极易在餐饮零售与线下活动领域引发连锁替代效应。但长远来看，这也将倒逼音乐版权协会重构长尾公播定价机制，同时引发欧盟监管机构对 AI 音乐训练集版权溯源与人类音乐人分润补偿的新一轮博弈。'
      || char(10) || char(10)
      || '讨论引导：如果在商场、咖啡馆或节日市集里听到的都是 AI 生成的无版权背景音乐，只要旋律好听氛围到位，你会在意它不是人类作曲家创作的吗？'
      || char(10) || char(10)
      || '#人工智能 #AI应用 #内容生态 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- unwire.hk: https://unwire.hk/2026/12/25/germany-leverkusen-christmas-market-ai-music-licensing/ai',
    'https://cdn.unwire.hk/wp-content/uploads/2026/12/fb_germany-leverkusen-christmas-market-ai-music-licensing.png',
    '[{"url":"https://cdn.unwire.hk/wp-content/uploads/2026/12/fb_germany-leverkusen-christmas-market-ai-music-licensing.png","alt":"德国勒沃库森圣诞市集花 300 欧元买断 AI 生成配乐替代传统版权曲库配图"}]',
    '["人工智能","AI应用","内容生态","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-25T18:04:00.000Z',
    '2026-12-25T18:04:00.000Z'
  ),
  (
    'trend_20261225_1800_shaanxi_zhenba_snow_drones_carry_coffin',
    'official_trends',
    '大雪封山 3 分钟直达！陕西镇巴家属出动 4 架无人机协同吊运 900 斤棺木上山引热议'
      || char(10) || char(10)
      || '据 unwire.hk 报道，陕西汉中镇巴县因大雪封山导致崎岖山路湿滑难行，当地一户丧事家属斥资 1.6 万元聘请专业团队，出动 4 架大载重工业无人机协同作业，仅耗时近 3 分钟便将重达 900 斤的棺木平稳吊运至山上安葬点，打破了传统山区人力抬运的艰难困境。'
      || char(10) || char(10)
      || '深度观察：这看似是一则极具地域烟火气的奇闻，背后实则是中国重载多旋翼无人机供应链极度成熟后向县域非标场景渗透的生动缩影。单机吊运 900 斤（450 公斤）往往需要昂贵的重型无人直升机，而通过 4 架成熟农用/物流大载重无人机进行多机协同吊挂，既摊薄了单机硬件采购成本，又能在山地低温、侧风与复杂起降点灵活展开。不过，多机刚性/柔性联吊对飞控同步姿态解算、载荷重心偏移抑制以及单机动力失效时的冗余安全策略要求极高，如何为这类民间低空重物吊运建立标准化的空域报备与安全作业规程，将是低空经济下沉基层必须补齐的一课。'
      || char(10) || char(10)
      || '讨论引导：从高山运果、基建吊建材到如今大雪封山协同吊运重物，你觉得大载重无人机在乡村与山区还有哪些意想不到的刚需应用场景？'
      || char(10) || char(10)
      || '#无人机 #硬科技 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- unwire.hk: https://unwire.hk/2026/12/25/shaanxi-zhenba-snow-funeral-drones-carry-coffin/life-tech',
    'https://cdn.unwire.hk/wp-content/uploads/2026/12/fb_shaanxi-zhenba-snow-funeral-drones-carry-coffin.png',
    '[{"url":"https://cdn.unwire.hk/wp-content/uploads/2026/12/fb_shaanxi-zhenba-snow-funeral-drones-carry-coffin.png","alt":"陕西镇巴大雪封山出动 4 架无人机协同吊运 900 斤棺木上山配图"}]',
    '["无人机","硬科技","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-25T18:05:00.000Z',
    '2026-12-25T18:05:00.000Z'
  ),
  (
    'trend_20261225_1800_diy_270usd_microwave_anti_drone_system',
    'official_trends',
    '270 美元手搓 500 米反无人机武器！极客自制高功率微波装置，实测击落四架四旋翼无人机'
      || char(10) || char(10)
      || '据 Tom''s Hardware 报道，一名硬件极客仅花费约 270 美元采购民用部件，自行组装出一套有效射程号称可达 500 米（1,640 英尺）的定向微波反无人机装置，并在演示视频中成功干扰并击落了四架四旋翼无人机，引发工程圈与安全界对低成本定向能技术扩散的强烈关注。'
      || char(10) || char(10)
      || '深度观察：高功率微波（HPM）反制无人机的核心原理并非烧毁机身结构，而是利用定向聚焦的强电磁脉冲耦合进无人机飞控板、电调与未屏蔽的传感器走线，瞬时诱发芯片复位、锁死甚至过压击穿，其最大优势在于「对蜂群目标具面杀伤能力且单次发射近乎零弹药成本」。但把原本属于军工级的定向电磁干扰原理用 270 美元的民用磁控管与反射天线复现出来，也敲响了严峻的公共安全警钟：高功率微波不仅会误伤周边合法民航通信、心脏起搏器等医疗设备，且对操作者自身也存在严重的射频辐射与高压触电风险，全球无线电频谱与低空安防监管正面临极客 DIY 门槛断崖式下降的新挑战。'
      || char(10) || char(10)
      || '讨论引导：随着民用无人机普及与低成本 DIY 电磁反制技术双双门槛大降，你认为未来针对城市低空安全应更侧重于源头飞行器实名管控，还是建设合规的城市级反无人机防御网？'
      || char(10) || char(10)
      || '#无人机 #硬科技 #公共安全'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Tom''s Hardware: https://www.tomshardware.com/tech-industry/drones/homemade-1-640ft-range-microwave-drone-defense-system-costs-just-usd270-to-make-video-demonstrates-large-contraption-downing-four-quadcopters',
    'https://cdn.mos.cms.futurecdn.net/ZAKr5P477BEHmzgL45dSdM-2560-80.jpg',
    '[{"url":"https://cdn.mos.cms.futurecdn.net/ZAKr5P477BEHmzgL45dSdM-2560-80.jpg","alt":"极客花 270 美元自制 500 米射程微波反无人机系统实测击落四架四旋翼无人机配图"}]',
    '["无人机","硬科技","公共安全"]',
    'zh',
    0,
    0,
    '2026-12-25T18:06:00.000Z',
    '2026-12-25T18:06:00.000Z'
  ),
  (
    'trend_20261225_1800_japan_residents_sue_52m_data_center_factory',
    'official_trends',
    '拒绝算力巨兽紧贴家门口！日本居民起诉社区旁 52 米高数据中心，因黑烟与废热要求将其定性为工厂'
      || char(10) || char(10)
      || '据 Tom''s Hardware 报道，日本多地居民联合提起诉讼，抗议开发商在紧邻住宅区的地块兴建高达 52 米（约 170 英尺）的大型数据中心。居民控诉备用柴油发电机测试排放黑烟、24 小时散热塔噪音与持续废热严重破坏生活环境，要求官方停止放任开发商自行定性，必须依法将其归类为「工业工厂」进行严格环评与选址隔离。'
      || char(10) || char(10)
      || '深度观察：这起诉讼折射出 AI 与云计算基建狂飙突进背后日益尖锐的「城市邻避效应（NIMBY）」。过去很多城市的土地规划法规尚未跟上高密度 AI 机房的演进节奏，往往把数据中心模糊归类为「商业办公」或「仓储物流」设施，从而绕开了重工业用地的环评门槛。但如今一座百兆瓦级 AI 数据中心在电力负荷、冷却塔低频噪音、热岛效应与柴油备电排放上，其物理环境影响早已等同甚至超过传统中型工厂。未来算力基建要想顺利落地，除了在规划层明确独立分类与缓冲距离，更需要通过液冷余热回收（如接入区域供暖）与电池储能替代柴油备电，真正做到与周边社区共生。'
      || char(10) || char(10)
      || '讨论引导：如果一座大型 AI 数据中心计划建在你家小区隔壁，你认为将其按「工业工厂」标准强制远离住宅区更合理，还是可以通过余热供暖、电费补贴等方式与居民达成补偿共生？'
      || char(10) || char(10)
      || '#云计算 #基础设施 #能源电网 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Tom''s Hardware: https://www.tomshardware.com/tech-industry/data-centers/japanese-residents-sue-over-170-foot-tall-data-center-in-neighborhood-demand-it-be-classified-as-a-factory-residents-complain-about-black-smoke-and-heat-but-govt-leaves-judgment-call-to-developers-others',
    'https://cdn.mos.cms.futurecdn.net/SbNvBWUfbPVkt2pAPk8Ccm-1920-80.png',
    '[{"url":"https://cdn.mos.cms.futurecdn.net/SbNvBWUfbPVkt2pAPk8Ccm-1920-80.png","alt":"日本居民起诉社区旁 52 米高数据中心因黑烟废热要求定性为工厂配图"}]',
    '["云计算","基础设施","能源电网","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-25T18:07:00.000Z',
    '2026-12-25T18:07:00.000Z'
  ),
  (
    'trend_20261225_1800_maxell_uk_cd_dvd_sales_jump_47_percent',
    'official_trends',
    '流媒体时代的实体逆袭！存储老厂 Maxell 称英国线下渠道 CD 与 DVD 销量暴涨 47%'
      || char(10) || char(10)
      || '据 Tom''s Hardware 报道，老牌空白存储介质厂商 Maxell 透露，其在英国线下零售渠道的空白 CD 与 DVD 盘片销量逆势大涨 47%。面对这波出人意料的实体回潮，Maxell 表示正密切关注磁带、蓝光光盘（Blu-ray）以及 U 盘等传统离线存储品类的需求动向。'
      || char(10) || char(10)
      || '深度观察：在云盘订阅与流媒体几乎接管一切数字娱乐的今天，空白 CD/DVD 销量突然反弹近五成，背后叠加了年轻一代的复古情绪与消费者对「数字租赁脆弱性」的觉醒。一方面，各大流媒体平台频繁涨价、删减下架版权剧集与压缩码率，让越来越多影音与音乐爱好者开始把心爱内容刻录归档，重新夺回真正不受账号封禁和网络断联影响的「物理所有权」；另一方面，Z 世代掀起的 Y2K 复古数码风潮也让老式 CD 机、刻录专辑礼盒重新成为潮流文化符号。不过从冷数据备份工程视角看，普通染料层 CD-R/DVD-R 长期保存仍有氧化衰减风险，高价值冷数据归档仍需优先选择无机层的 M-DISC 蓝光盘或遵循 3-2-1 异地冗余备份原则。'
      || char(10) || char(10)
      || '讨论引导：在流媒体涨价与内容随时下架的当下，你会重新考虑购买实体 CD/蓝光光盘，或者用本地 NAS 和刻录盘把喜欢的音乐影视永久存下来吗？'
      || char(10) || char(10)
      || '#消费数码 #消费电子 #内容生态 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Tom''s Hardware: https://www.tomshardware.com/pc-components/storage/media-maker-maxell-cheers-47-percent-boom-in-cd-and-dvd-sales-iconic-blank-media-maker-is-also-on-the-lookout-for-good-news-about-cassettes-blu-rays-and-flash-drives',
    'https://cdn.mos.cms.futurecdn.net/ham7YNNptEDdKwBvCDFpQ7-1920-80.jpg',
    '[{"url":"https://cdn.mos.cms.futurecdn.net/ham7YNNptEDdKwBvCDFpQ7-1920-80.jpg","alt":"Maxell 宣布英国线下渠道空白 CD 与 DVD 销量逆势暴涨 47% 配图"}]',
    '["消费数码","消费电子","内容生态","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-25T18:08:00.000Z',
    '2026-12-25T18:08:00.000Z'
  ),
  (
    'trend_20261225_1800_xqc_clones_indie_game_claude_20_minutes',
    'official_trends',
    '20 分钟 Vibe Coding 克隆未发售独游！主播 xQc 用 Claude 复刻引爆 AI 编程抄袭与版权争议'
      || char(10) || char(10)
      || '据 Tom''s Hardware 报道，顶流游戏主播 xQc 近日在直播中展示了借助 Anthropic 的 Claude 模型，仅用约 20 分钟便直接复刻出一款尚未正式发售的独立游戏的核心玩法原型，并半开玩笑地问道「如果我偷了这家伙的游戏会怎样」，此举瞬间激怒独立开发者社区，引发关于 AI 编程助推低成本抄袭的激烈争议。'
      || char(10) || char(10)
      || '深度观察：这件事戳破了 Vibe Coding 热潮下独立游戏与中小软件行业最脆弱的护城河。在传统版权法体系中，法律保护的是具体的代码实现、美术资源与剧情文本，却很难保护抽象的「核心玩法机制（Game Mechanics）」。过去小团队之所以敢在开发早期发 Demo 或实机预告来预热攒愿望单，很大程度依赖的是「对手就算想抄，写代码打磨原型也要花上几个月」的时间壁垒；而当 AI 编程 Agent 把玩法原型复刻周期从数月压缩到 20 分钟，再叠加顶流网红自带的巨大分发流量，独立开发者耗费数月试错打磨出的创意极易在发售前就被「抢跑截胡」。未来游戏商店平台或许不得不引入基于创意溯源的下架申诉机制，而小团队的差异化壁垒也将进一步向强艺术风格、深度数值叙事与社区共创转移。'
      || char(10) || char(10)
      || '讨论引导：当 AI 编程能在几十分钟内复刻出一款独立游戏的核心玩法，你认为平台和法律应该收紧对「玩法克隆」的版权界定，还是独立开发者只能靠保密和更深的艺术内容筑墙？'
      || char(10) || char(10)
      || '#Claude #AI编程 #VibeCoding #游戏开发'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Tom''s Hardware: https://www.tomshardware.com/tech-industry/artificial-intelligence/streamer-clones-unreleased-indie-game-with-claude-in-20-minutes-spurring-backlash-what-if-i-stole-this-guys-game-dev-fears-more-ai-copycats-will-follow',
    'https://cdn.mos.cms.futurecdn.net/cwHz8y8jDJUPaRwz7BnnaM-2220-80.jpg',
    '[{"url":"https://cdn.mos.cms.futurecdn.net/cwHz8y8jDJUPaRwz7BnnaM-2220-80.jpg","alt":"主播 xQc 使用 Claude 20 分钟复刻未发售独立游戏引发 AI 编程抄袭与版权争议配图"}]',
    '["Claude","AI编程","VibeCoding","游戏开发"]',
    'zh',
    0,
    0,
    '2026-12-25T18:09:00.000Z',
    '2026-12-25T18:09:00.000Z'
  ),
  (
    'trend_20261225_1800_sanotts_voice_ai_model_in_2795byte_qr_code',
    'official_trends',
    '把 AI 语音模型塞进一张二维码！尼泊尔实验室开源 sanoTTS，仅 2,795 字节完全离线运行'
      || char(10) || char(10)
      || '据 Tom''s Hardware 报道，一家来自尼泊尔的 AI 实验室推出了一项令人叹为观止的极限端侧压缩实验——开源文本转语音（TTS）模型 sanoTTS。该模型仅有 8,979 个参数，经极致量化与编码后整套权重与运行逻辑仅占 2,795 字节，可直接编码进单张高密度二维码中，扫码即可在本地完全离线加载发声，无需任何外部模型下载。'
      || char(10) || char(10)
      || '深度观察：在全行业动辄追捧万亿参数、百 GB 显存的巨无霸模型之时，sanoTTS 用不到 3 KB 的体量证明了「极端约束下的工程美学」依然充满想象力。要在 2,795 字节（刚好逼近 Version 40 二维码 2,953 字节的二进制容量上限）内塞进声学建模与合成能力，团队必须在极低比特权重压缩、精简神经网络拓扑与零依赖轻量推理引擎上做到极致抠字节。虽然如此微型模型的音质无法与云端大模型媲美，但它在无网应急播报、低算力嵌入式物联网设备、视障辅助纸质印刷品「一扫即读」等边缘场景中打开了全新思路——让静态印刷载体本身直接携带可执行 AI 模型，而不仅仅是一个指向云端服务器的脆弱链接。'
      || char(10) || char(10)
      || '讨论引导：当一个 AI 模型小到可以直接印在一张纸质二维码上离线运行，你觉得这种「超微型端侧 AI」最先会在药品说明书语音播报、工业物联网还是极客玩具领域落地？'
      || char(10) || char(10)
      || '#端侧AI #开源生态 #人工智能 #软件工程'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Tom''s Hardware: https://www.tomshardware.com/tech-industry/artificial-intelligence/nepal-based-ai-lab-squeezes-a-text-to-speech-model-into-a-single-qr-code-all-2-795-bytes-load-from-the-square-itself-with-no-model-download',
    'https://cdn.mos.cms.futurecdn.net/mqvfhvfjCPxMrnSopyQXVd-2560-80.jpg',
    '[{"url":"https://cdn.mos.cms.futurecdn.net/mqvfhvfjCPxMrnSopyQXVd-2560-80.jpg","alt":"尼泊尔 AI 实验室将 8979 参数开源语音模型 sanoTTS 塞进 2795 字节二维码离线运行配图"}]',
    '["端侧AI","开源生态","人工智能","软件工程"]',
    'zh',
    0,
    0,
    '2026-12-25T18:10:00.000Z',
    '2026-12-25T18:10:00.000Z'
  ),
  (
    'trend_20261225_1800_us_sweeping_ai_chip_tool_export_bill',
    'official_trends',
    '顶着经济预警落锤！美国拟签署全面 AI 芯片与半导体设备出口管制法案，全球供应链再迎震荡'
      || char(10) || char(10)
      || '据 Tom''s Hardware 报道，美国白宫预计将正式签署一项覆盖范围广泛的 AI 芯片与半导体制造设备出口管制法案。尽管美方自身亦承认此举并非毫无代价且可能给本土芯片及设备商带来显著经济冲击，但立法层面的强硬限制仍将落地，中方则明确警告将采取坚决反制措施。'
      || char(10) || char(10)
      || '深度观察：将出口管制从以往相对灵活的行政令升级为刚性国会立法，意味着全球半导体产业的「合规不确定性」正加速演变为长期结构性壁垒。对美国头部 GPU 设计商与光刻/刻蚀设备巨头而言，失去高毛利海外增量市场不仅直接侵蚀短期营收，更会削弱用于投入下一代先进制程研发的现金流飞轮；而从反向推演看，越是严密的设备与算力封锁，越会倒逼受限市场以举国与产业链合力加速成熟制程优化、国产替代设备验证以及软件栈自主化。全球半导体供应链正不可逆地从「单一最优效率分工」滑向「高冗余、区域化平行体系」，下游算力与电子终端的隐性合规成本将长期维持高位。'
      || char(10) || char(10)
      || '讨论引导：随着 AI 芯片与半导体设备出口管制进一步立法固化，你认为未来 3-5 年全球算力生态会彻底分裂成两套互不兼容的软硬件标准，还是仍会保留某种中间层互通？'
      || char(10) || char(10)
      || '#芯片管制 #半导体供应链 #AI芯片 #全球经济'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Tom''s Hardware: https://www.tomshardware.com/tech-industry/policy/trump-to-sign-sweeping-ai-chip-and-tool-export-bill-despite-economic-warnings-calls-it-unnecessary-as-china-threatens-resolute-countermeasures',
    'https://cdn.mos.cms.futurecdn.net/BzZHce3ENXr3ovHF9F4yVh-1920-80.jpg',
    '[{"url":"https://cdn.mos.cms.futurecdn.net/BzZHce3ENXr3ovHF9F4yVh-1920-80.jpg","alt":"美国拟签署全面 AI 芯片与半导体设备出口管制法案引发供应链震荡配图"}]',
    '["芯片管制","半导体供应链","AI芯片","全球经济"]',
    'zh',
    0,
    0,
    '2026-12-25T18:11:00.000Z',
    '2026-12-25T18:11:00.000Z'
  ),
  (
    'trend_20261225_1800_cerebras_wafer_chip_lifespan_power_lawsuit',
    'official_trends',
    '寿命仅 1.5-2.5 年、待机耗电 80%？晶圆级 AI 芯片巨头 Cerebras 陷投资者诉讼风波'
      || char(10) || char(10)
      || '据 Tom''s Hardware 报道，以打造全球最大晶圆级 AI 芯片（Wafer-Scale Engine）闻名的 Cerebras 正面临严峻的投资者诉讼与做空机构质疑。诉状指控其芯片实际高负载服役寿命远短于向投资人披露的预期（仅约 1.5 至 2.5 年），且整套晶圆级系统在空闲待机状态下的实测功耗竟高达额定功率的 80%，远高于英伟达 GPU 约 20% 的待机水平。'
      || char(10) || char(10)
      || '深度观察：晶圆级芯片通过把整片 300mm 硅晶圆直接做成单一巨型处理器，消除了传统芯片间的高延迟板级互连，在超高速大模型推理吞吐上确实独树一帜。但物理规律从不免费：把数万亿晶体管与超大片上 SRAM 高度集成在单一封装内，不仅在热膨胀系数匹配与电迁移老化上承受远超常规 Die 的长期热应力，而且为了维持庞大片上SRAM 供电与高速同步时钟域，系统极难像离散 GPU 集群那样做细粒度的动态降频与核心休眠（Power Gating）。对数据中心买家而言，算力采购拼的从来不只是峰值 Token/s 跑分，而是全生命周期总拥有成本（TCO）——如果硬件折旧周期缩短一半叠加高昂待机空转电费，任何非主流 AI 芯片架构都将面临极其残酷的商业兑现大考。'
      || char(10) || char(10)
      || '讨论引导：在挑战英伟达的众多 AI 算力新架构中，你认为晶圆级芯片（Cerebras）的极致低延迟推理优势足以抵消散热折旧与待机能耗短板吗？'
      || char(10) || char(10)
      || '#AI芯片 #AI算力 #半导体 #资本市场'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Tom''s Hardware: https://www.tomshardware.com/tech-industry/artificial-intelligence/worlds-largest-chip-is-wearing-out-far-faster-than-cerebras-told-investors-lawsuit-alleges-short-seller-pegs-real-lifespan-at-1-5-to-2-5-years-wafer-scale-system-measured-idling-at-80-percent-of-its-rated-power-versus-20-percent-for-nvidia-gpus',
    'https://cdn.mos.cms.futurecdn.net/TYHar4cKk6op3UJSMcj3Qn-1422-80.jpg',
    '[{"url":"https://cdn.mos.cms.futurecdn.net/TYHar4cKk6op3UJSMcj3Qn-1422-80.jpg","alt":"Cerebras 晶圆级 AI 芯片遭诉讼指控实际寿命仅 1.5 至 2.5 年且待机功耗达 80% 配图"}]',
    '["AI芯片","AI算力","半导体","资本市场"]',
    'zh',
    0,
    0,
    '2026-12-25T18:12:00.000Z',
    '2026-12-25T18:12:00.000Z'
  ),
  (
    'trend_20261225_1800_radeon_vii_thermal_pad_plastic_seven_years',
    'official_trends',
    '带膜硬扛了七年！玩家拆解二手 AMD Radeon VII 显卡，保修贴完好却惊现导热垫保护膜未撕'
      || char(10) || char(10)
      || '据 Tom''s Hardware 报道，一名硬件玩家在拆解一张服役长达七年的二手 AMD Radeon VII 显卡准备清灰换硅脂时，在确认原厂螺丝保修防拆贴完好无损的前提下，赫然发现供电模块（VRM）导热垫上印有「REMOVE」字样的出厂透明塑料保护膜竟从未被撕除。'
      || char(10) || char(10)
      || '深度观察：这出跨越七年的代工产线乌龙，既是一场令人哭笑不得的品控翻车，也从侧面印证了当年公版显卡供电用料的冗余余量。塑料离型膜本身是极佳的隔热绝缘体，夹在 VRM 功率器件与金属散热模组之间会大幅拉高供电热阻；这张卡之所以能顶着「穿棉袄散热」平安运行七年未烧毁，多半归功于 AMD 为首款 7nm 消费级旗舰堆砌了较高的供电相数与过温保护降频策略。但从精密电子制造质检（QA）视角看，导热垫撕膜属于产线高度依赖人工目检的高发漏检环节，现代高端显卡与服务器主板产线正越来越多地引入 AOI 自动光学检测与带高对比度荧光色标离型膜，以消除这类低级装配隐患。'
      || char(10) || char(10)
      || '讨论引导：你在装机或者拆解二手数码硬件时，遇到过最离谱的「忘记撕散热保护膜」或原厂品控乌龙是什么？'
      || char(10) || char(10)
      || '#半导体 #消费电子 #硬科技'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Tom''s Hardware: https://www.tomshardware.com/pc-components/gpus/apparent-factory-blunder-left-plastic-on-radeon-viis-thermal-pads-for-seven-years-film-printed-with-remove-was-behind-an-intact-amd-warranty-sticker',
    'https://cdn.mos.cms.futurecdn.net/647JyWQmcf8XicFXN9oVcM-2560-80.jpg',
    '[{"url":"https://cdn.mos.cms.futurecdn.net/647JyWQmcf8XicFXN9oVcM-2560-80.jpg","alt":"拆解七年二手 AMD Radeon VII 显卡发现保修贴完好但 VRM 导热垫保护膜未撕配图"}]',
    '["半导体","消费电子","硬科技"]',
    'zh',
    0,
    0,
    '2026-12-25T18:13:00.000Z',
    '2026-12-25T18:13:00.000Z'
  ),
  (
    'trend_20261225_1800_apple_tv_cancels_nine_original_shows',
    'official_trends',
    '连苹果也开始严控烧钱！Apple TV 据报一次性砍掉《Dark Matter》《Loot》等 9 部原创剧集'
      || char(10) || char(10)
      || '据 9to5Mac 报道，在流媒体行业整体步入降本增效周期的背景下，一向以「不计成本打磨精品剧」著称的 Apple TV 据报近期一次性砍掉了包括科幻悬疑剧《Dark Matter》与喜剧《Loot》在内的多达 9 部原创剧集，释放出内容预算明显收紧的信号。'
      || char(10) || char(10)
      || '深度观察：过去几年，Apple TV 凭借苹果充沛的现金储备，走的是「高举高打、好莱坞大咖云集、单集制作费动辄破千万美元」的精英精品路线，迅速建立起了极高的口碑辨识度。但流媒体生意的残酷现实在于：单纯依靠口碑高分而缺乏高频破圈爆款与庞大经典片库，很难将高昂的内容资本开支转化为足够低的退订率（Churn Rate）与正向现金流。一次性大刀阔斧砍掉 9 部剧集，标志着苹果流媒体正式从「不计回报换声量」的扩张期，切换为强调「单部剧集拉新 ROI 与完播率」的精细化运营阶段——未来只有能持续撬动订阅留存的头部 IP 才配得上高昂续订预算。'
      || char(10) || char(10)
      || '讨论引导：Apple TV 曾靠高水准科幻与精品剧赢得不少好评，面对流媒体平台越来越频繁地「砍剧烂尾」，你会选择等全剧完结再开一个月会员一口气刷完吗？'
      || char(10) || char(10)
      || '#苹果 #流媒体 #影视工业 #内容生态'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- 9to5Mac: https://9to5mac.com/2026/12/24/apple-tv-reportedly-cancels-multiple-shows-including-dark-matter-and-loot',
    'https://9to5mac.com/wp-content/uploads/sites/6/2025/10/apple-tv-02.jpg?quality=82&strip=all&resize=1200,628',
    '[{"url":"https://9to5mac.com/wp-content/uploads/sites/6/2025/10/apple-tv-02.jpg?quality=82&strip=all&resize=1200,628","alt":"Apple TV 流媒体预算收紧据报一次性砍掉 Dark Matter 等 9 部原创剧集配图"}]',
    '["苹果","流媒体","影视工业","内容生态"]',
    'zh',
    0,
    0,
    '2026-12-25T18:14:00.000Z',
    '2026-12-25T18:14:00.000Z'
  ),
  (
    'trend_20261225_1800_android_auto_youtube_app_workaround',
    'official_trends',
    '车机大屏刷视频需求难挡！Android Auto 新方案让更多车载中控支持 YouTube，安全边界引热议'
      || char(10) || char(10)
      || '据 9to5Google 报道，近期社区与第三方生态浮现出一种新的 Android Auto 适配方案，使得更多原本受限的车载中控屏能够直接运行 YouTube 视频应用。尽管该方案迅速在车主群体中走红，但围绕车机娱乐自由度与行车安全红线的讨论也随之升温。'
      || char(10) || char(10)
      || '深度观察：新能源车普及带来的「充电桩 30 分钟等待」以及「接娃/午休车内驻车」场景，彻底改变了用户对车载中控屏的期待——它不再只是行车时的导航仪，而是越来越像移动第三空间的影音终端。然而传统 Android Auto 与 CarPlay 长期采取一刀切的严格白名单限制，官方原生视频能力推进缓慢且高度依赖车企底层挡位信号（P 挡驻车状态）的合规上报，才催生了层出不穷的第三方「破解盒」与绕过方案。从产品工程角度看，堵不如疏：平台方更应加速与主流车企打通可靠的「驻车态解锁、行车态强制息屏/切纯音频」硬件级安全联动，把用户需求留在可控的官方沙盒之内。'
      || char(10) || char(10)
      || '讨论引导：你在车内充电或等人的时候，习惯直接用大尺寸车载中控屏刷视频，还是觉得捧着手机/平板看更顺手？你支持在严格限制 P 挡驻车的前提下开放车机视频应用吗？'
      || char(10) || char(10)
      || '#Google #汽车产业 #产品设计 #流媒体'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- 9to5Google: https://9to5google.com/2026/12/25/android-auto-youtube-app-workaround',
    'https://9to5google.com/wp-content/uploads/sites/4/2026/12/youtube-android-auto-6.jpg?quality=82&strip=all&resize=1200,628',
    '[{"url":"https://9to5google.com/wp-content/uploads/sites/4/2026/12/youtube-android-auto-6.jpg?quality=82&strip=all&resize=1200,628","alt":"Android Auto 新方案让更多车载中控屏支持运行 YouTube 应用配图"}]',
    '["Google","汽车产业","产品设计","流媒体"]',
    'zh',
    0,
    0,
    '2026-12-25T18:15:00.000Z',
    '2026-12-25T18:15:00.000Z'
  ),
  (
    'trend_20261225_1800_google_messages_december_2026_rcs_features',
    'official_trends',
    '跨平台短信体验持续补齐！Google Messages 2026 年 12 月多款 RCS 与隐私交互新特性汇总'
      || char(10) || char(10)
      || '据 9to5Google 报道，Google Messages 在 2026 年 12 月陆续推送了多项围绕 RCS 富通信与日常聊天的实用更新，涵盖更细腻的交互动画、群聊管理优化、媒体分享体验改进以及面向陌生消息与敏感内容的隐私安全防护增强。'
      || char(10) || char(10)
      || '深度观察：随着苹果在 iOS 端全面拥抱 RCS 并推动跨平台端到端加密（E2EE）标准演进，传统运营商短信（SMS）正真正步入历史终章，Google Messages 也借势从系统默认「验证码接收器」向现代化全功能即时通讯工具加速蜕变。值得关注的是，Google 在这一轮高频迭代中刻意平衡了「表达趣味性」与「端侧隐私反诈」：既通过丰富表情回应与高清媒体无损传输拉近与 iMessage/WhatsApp 的交互质感，又利用端侧轻量化模型做垃圾短信与诈骗链接拦截。这种「系统级入口 + 开放协议标准 + 端侧隐私防护」的组合，正在重塑海外智能手机原生通信生态的竞争格局。'
      || char(10) || char(10)
      || '讨论引导：在微信、WhatsApp 等第三方聊天软件已经高度普及的今天，如果手机自带的 RCS 短信支持高清发图、已读回执和端到端加密，你会重新把它当作日常主力聊天工具吗？'
      || char(10) || char(10)
      || '#Google #智能手机 #产品设计 #隐私保护'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- 9to5Google: https://9to5google.com/2026/12/24/new-google-messages-features',
    'https://9to5google.com/wp-content/uploads/sites/4/2026/12/Google-Messages-gradient-icon-cover.jpg?quality=82&strip=all&resize=1200,628',
    '[{"url":"https://9to5google.com/wp-content/uploads/sites/4/2026/12/Google-Messages-gradient-icon-cover.jpg?quality=82&strip=all&resize=1200,628","alt":"Google Messages 2026 年 12 月推送多项 RCS 与隐私交互新特性配图"}]',
    '["Google","智能手机","产品设计","隐私保护"]',
    'zh',
    0,
    0,
    '2026-12-25T18:16:00.000Z',
    '2026-12-25T18:16:00.000Z'
  ),
  (
    'trend_20261225_1800_applecare_2020_vs_2026_subscription_cost',
    'official_trends',
    '六年暴涨约 50%！AppleCare 2020 与 2026 价格大对比：全面转向订阅制后 Pro 机型保修更贵了'
      || char(10) || char(10)
      || '据 Engadget 对比梳理，从 2020 年到 2026 年，苹果官方硬件保障服务 AppleCare+ 在全面向按月/按年连续订阅制转型后，主力 Pro 系列机型的综合保障持有成本较六年前上涨了约 50%，成为苹果硬件之外不可忽视的隐性使用门槛。'
      || char(10) || char(10)
      || '深度观察：AppleCare 价格与商业模式的六年变迁，精准体现了苹果「服务营收（Services）」战略的深层逻辑。一方面，如今旗舰手机与笔记本的串联 OLED 屏幕、钛合金中框、高集成度主板让单次官方维修零件成本水涨船高，理赔通胀自然转嫁到保费上；另一方面，把原本一次性买断两年的延保改造成自动续费订阅制（甚至整合进多设备全家桶），极大降低了单次掏钱的心理阻力，同时大幅拉长了用户生命周期价值（LTV）。对精打细算的消费者而言，当两年保费叠加单次维修服务费已经逼近整机残值的三分之一时，「买保险求心安」与「裸奔靠手机壳硬扛」之间的性价比天平正在悄然倾斜。'
      || char(10) || char(10)
      || '讨论引导：买新款 iPhone 或 MacBook 时，面对越来越贵的订阅制 AppleCare+，你会坚持购买图个裸机手感与售后省心，还是直接套壳贴膜省下这笔保费？'
      || char(10) || char(10)
      || '#苹果 #智能手机 #消费电子 #产品设计'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Engadget: https://www.engadget.com/2356416/how-much-applecare-cost-2020-vs-2026',
    'https://www.engadget.com/img/gallery/heres-how-much-applecare-cost-in-2020-vs-2026/l-intro-1797103241.jpg',
    '[{"url":"https://www.engadget.com/img/gallery/heres-how-much-applecare-cost-in-2020-vs-2026/l-intro-1797103241.jpg","alt":"2020 年与 2026 年 AppleCare 价格对比转向订阅制后 Pro 机型保障成本上涨约 50% 配图"}]',
    '["苹果","智能手机","消费电子","产品设计"]',
    'zh',
    0,
    0,
    '2026-12-25T18:17:00.000Z',
    '2026-12-25T18:17:00.000Z'
  ),
  (
    'trend_20261225_1800_ios_27_five_accessibility_upgrades_watch',
    'official_trends',
    '科技向善的硬核细节！iOS 27 无障碍五大升级：视觉辅助阅读增强，Apple Watch 可监听个人姓名'
      || char(10) || char(10)
      || '据 Engadget 报道，苹果在 iOS 27 与配套系统更新中带来了五项重磅无障碍功能升级，涵盖更智能的视觉辅助阅读排版与朗读增强，并让 Apple Watch 新增支持在本地实时监听环境中的特定声音乃至他人呼喊佩戴者的个人姓名，第一时间通过触觉震动提醒听障用户。'
      || char(10) || char(10)
      || '深度观察：无障碍功能（Accessibility）往往最能检验一家硬件生态厂商的底层技术积累与产品同理心。在极度受限的手表电量与算力包络下，要实现全天候低功耗、高准确率且完全不上传云端的「自定义人声关键词（姓名）与环境音识别」，背后依赖的是高度剪枝的端侧声学神经网络与协处理器常驻监听管线。更有意思的是，历史一再证明优秀的无障碍设计最终都会「反哺」全体普通用户（即经典的 Curb-Cut 效应）——无论是在嘈杂咖啡馆戴着降噪耳机怕漏听叫号，还是在通勤路上需要高对比度专注阅读模式，这些看似面向少数群体的细腻交互，终将成为提升所有人生活质量的日常利器。'
      || char(10) || char(10)
      || '讨论引导：在手机或手表的系统设置里，有没有哪项原本为「无障碍」设计的功能（比如实时字幕、背景音、声音识别或轻点背面），成了你日常高频依赖的宝藏功能？'
      || char(10) || char(10)
      || '#苹果 #智能手机 #端侧AI #产品设计'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Engadget: https://www.engadget.com/2356414/apple-accessibility-features-updated-with-ios-27',
    'https://www.engadget.com/img/gallery/5-ways-apples-accessibility-features-have-updated-with-ios-27/l-intro-1797282668.jpg',
    '[{"url":"https://www.engadget.com/img/gallery/5-ways-apples-accessibility-features-have-updated-with-ios-27/l-intro-1797282668.jpg","alt":"iOS 27 无障碍功能五大升级视觉辅助阅读增强与 Apple Watch 声音监听配图"}]',
    '["苹果","智能手机","端侧AI","产品设计"]',
    'zh',
    0,
    0,
    '2026-12-25T18:18:00.000Z',
    '2026-12-25T18:18:00.000Z'
  ),
  (
    'trend_20261225_1800_geo_japan_2027_new_year_sale_switch_2',
    'official_trends',
    '日本新年大促直降名单出炉！连锁零售商 GEO 官宣 2027 元旦特卖将 Nintendo Switch 2 纳入促销'
      || char(10) || char(10)
      || '据 PHILE WEB 报道，日本大型影音游戏零售连锁 GEO 正式公布了 2027 年新年特卖（1 月 1 日至 1 月 3 日）的促销清单，最引爆日本玩家搜索热度的焦点在于任天堂新一代主机 Nintendo Switch 2 也被纳入了新春促销阵营，成为今年日本线下「初売り」商战的头号引流利器。'
      || char(10) || char(10)
      || '深度观察：游戏主机进入大型连锁渠道的新年直降促销清单，通常标志着硬件生命周期正式迈过「首发一机难求的产能爬坡期」，步入拼装机量规模与软件附带率（Attach Rate）的常规零售竞争阶段。对 GEO 这类以二手游戏卡带流转与线下门店为核心优势的日本零售商而言，在元旦黄金三天以紧俏主机作为「亏损/微利引流锚品」，本质上是用主机折扣撬动玩家到店顺手选购多款实体大作、手柄配件与二手盘，从而拉升整单毛利。与此同时，这也反映出任天堂在全球消费电子承压背景下，对新一代主机供应链交付节奏的把控已足够稳健。'
      || char(10) || char(10)
      || '讨论引导：面对任天堂 Switch 2 这类新一代掌机/主机，你是会趁着新年促销果断入手，还是打算继续观望更多独占第一方大作发售或等后续续航/OLED 改良版？'
      || char(10) || char(10)
      || '#主机游戏 #消费电子 #消费数码'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- PHILE WEB: https://www.phileweb.com/news/hobby/202612/25/8852.html',
    'https://www.phileweb.com/news/ogp/hobby/88/1eb3a24950a20df40cd33c624b5ef6ee.jpg',
    '[{"url":"https://www.phileweb.com/news/ogp/hobby/88/1eb3a24950a20df40cd33c624b5ef6ee.jpg","alt":"日本 GEO 2027 新年促销官宣将 Nintendo Switch 2 纳入直降名单配图"}]',
    '["主机游戏","消费电子","消费数码"]',
    'zh',
    0,
    0,
    '2026-12-25T18:19:00.000Z',
    '2026-12-25T18:19:00.000Z'
  ),
  (
    'trend_20261225_1800_singapore_passport_malaysia_mdac_2027',
    'official_trends',
    '新马跨境出行新规落地！新加坡护照持有人自 2027 年元旦起入境马来西亚须提前提交 MDAC 电子卡'
      || char(10) || char(10)
      || '据《海峡时报》（The Straits Times）报道，随着新马出入境数字化流程升级，自 2027 年 1 月 1 日起，原本享有豁免待遇的新加坡护照持有人在入境马来西亚前，也须强制提前在线填报马来西亚电子入境卡（MDAC），这一政策变动迅速冲上新加坡本地搜索热榜。'
      || char(10) || char(10)
      || '深度观察：新加坡与马来西亚柔佛之间拥有全球客流量最密集的跨境通勤走廊，平日与周末往返人次极高。此前新加坡护照享有的 MDAC 豁免虽然省去了填表步骤，但也造成了口岸数据采集口径不统一。此次全面拉齐电子入境卡申报要求，本质上是配合马来西亚新版移民系统与生物识别自助闸机（E-Gate）进行前置数据清洗与风险预审，将原本在口岸窗口发生的核验耗时前移到出发前的移动端完成。不过，对于大量高频当日往返的通勤族与银发旅客而言，新政落地的成败关键在于官方申报网站的高并发承载能力、多程自动预填体验以及能否杜绝山寨收费钓鱼网站趁机行骗。'
      || char(10) || char(10)
      || '讨论引导：随着越来越多国家推行强制在线电子入境卡（MDAC/SGAC 等）取代纸质表格，你觉得行前手机填报确实让通关更丝滑，还是对高频跨境出行和多国中转反而增加了一道记忆负担？'
      || char(10) || char(10)
      || '#新加坡 #数字政务 #数字化转型 #航空出行'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- The Straits Times: https://www.straitstimes.com/singapore/singapore-passport-holders-must-submit-malaysia-digital-arrival-card-from-jan-1',
    'https://cassette.sphdigital.com.sg/image/straitstimes/034c3bcf791107e22986a50f6909c63b88149adb60256b160bb86ba912755d66?t=og',
    '[{"url":"https://cassette.sphdigital.com.sg/image/straitstimes/034c3bcf791107e22986a50f6909c63b88149adb60256b160bb86ba912755d66?t=og","alt":"新加坡护照持有人自 2027 年 1 月 1 日起入境马来西亚须强制提前提交电子入境卡 MDAC 配图"}]',
    '["新加坡","数字政务","数字化转型","航空出行"]',
    'zh',
    0,
    0,
    '2026-12-25T18:20:00.000Z',
    '2026-12-25T18:20:00.000Z'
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
  'trend_20261225_1800_aia_hk_3m_customer_data_dark_web_claim',
  'trend_20261225_1800_second_street_japan_54k_credit_card_breach',
  'trend_20261225_1800_pope_leo_xiv_christmas_ai_ethics_warning',
  'trend_20261225_1800_leverkusen_christmas_market_ai_music_300eur',
  'trend_20261225_1800_shaanxi_zhenba_snow_drones_carry_coffin',
  'trend_20261225_1800_diy_270usd_microwave_anti_drone_system',
  'trend_20261225_1800_japan_residents_sue_52m_data_center_factory',
  'trend_20261225_1800_maxell_uk_cd_dvd_sales_jump_47_percent',
  'trend_20261225_1800_xqc_clones_indie_game_claude_20_minutes',
  'trend_20261225_1800_sanotts_voice_ai_model_in_2795byte_qr_code',
  'trend_20261225_1800_us_sweeping_ai_chip_tool_export_bill',
  'trend_20261225_1800_cerebras_wafer_chip_lifespan_power_lawsuit',
  'trend_20261225_1800_radeon_vii_thermal_pad_plastic_seven_years',
  'trend_20261225_1800_apple_tv_cancels_nine_original_shows',
  'trend_20261225_1800_android_auto_youtube_app_workaround',
  'trend_20261225_1800_google_messages_december_2026_rcs_features',
  'trend_20261225_1800_applecare_2020_vs_2026_subscription_cost',
  'trend_20261225_1800_ios_27_five_accessibility_upgrades_watch',
  'trend_20261225_1800_geo_japan_2027_new_year_sale_switch_2',
  'trend_20261225_1800_singapore_passport_malaysia_mdac_2027'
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
    'tt_20261225_1800_aia_hk_3m_customer_data_dark_web_claim',
    '2026-12-25:HK:aia-hk-3m-customer-data-dark-web-claim',
    'HK',
    'aia-hk-3m-customer-data-dark-web-claim',
    'aia hong kong 3 million customer data dark web 800 usd claim police report',
    '网络安全',
    '500+',
    500,
    95,
    '[{"title":"友邦香港 300 萬客戶資料傳暗網 800 美元兜售 公司稱未有證據並已報警","url":"https://unwire.hk/2026/12/25/aia-hong-kong-dark-web-data-claims/tech-secure","source":"unwire.hk","snippet":"AIA Hong Kong said it found no evidence of a data breach and has reported the incident to police after a dark web post claimed to sell 3 million customer records for $800."}]',
    'unwire.hk',
    'published',
    'trend_20261225_1800_aia_hk_3m_customer_data_dark_web_claim',
    '2026-12-25T18:01:00.000Z',
    '2026-12-25T18:01:00.000Z',
    '2026-12-25T18:01:00.000Z'
  ),
  (
    'tt_20261225_1800_second_street_japan_54k_credit_card_breach',
    '2026-12-25:HK:second-street-japan-54k-credit-card-breach',
    'HK',
    'second-street-japan-54k-credit-card-breach',
    'second street online store breach 54059 credit card numbers and security codes leaked',
    '网络安全',
    '500+',
    500,
    95,
    '[{"title":"日本二手連鎖 Second Street 線上商店遭入侵 54,059 筆信用卡完整卡號與安全碼外洩","url":"https://unwire.hk/2026/12/25/second-street-online-store-card-data-breach/tech-secure","source":"unwire.hk","snippet":"Japanese secondhand retail chain Second Street disclosed an online store intrusion exposing 54,059 full credit card numbers and CVV codes that had been retained in system logs for six months."}]',
    'unwire.hk',
    'published',
    'trend_20261225_1800_second_street_japan_54k_credit_card_breach',
    '2026-12-25T18:02:00.000Z',
    '2026-12-25T18:02:00.000Z',
    '2026-12-25T18:02:00.000Z'
  ),
  (
    'tt_20261225_1800_pope_leo_xiv_christmas_ai_ethics_warning',
    '2026-12-25:HK:pope-leo-xiv-christmas-ai-ethics-warning',
    'HK',
    'pope-leo-xiv-christmas-ai-ethics-warning',
    'pope leo xiv christmas mass ai ethics warning human life above economic profit',
    '人工智能',
    '500+',
    500,
    92,
    '[{"title":"教宗良十四世聖誕彌撒再談 AI 倫理 警告不可將生命置於經濟利益之下","url":"https://unwire.hk/2026/12/25/pope-leo-ai-christmas/ai","source":"unwire.hk","snippet":"Pope Leo XIV addressed artificial intelligence ethics during Christmas Mass, warning that human life and dignity must never be subordinated to economic interests."}]',
    'unwire.hk',
    'published',
    'trend_20261225_1800_pope_leo_xiv_christmas_ai_ethics_warning',
    '2026-12-25T18:03:00.000Z',
    '2026-12-25T18:03:00.000Z',
    '2026-12-25T18:03:00.000Z'
  ),
  (
    'tt_20261225_1800_leverkusen_christmas_market_ai_music_300eur',
    '2026-12-25:HK:leverkusen-christmas-market-ai-music-300eur',
    'HK',
    'leverkusen-christmas-market-ai-music-300eur',
    'germany leverkusen christmas market switches to ai generated music 300 euros buyout',
    '人工智能',
    '500+',
    500,
    92,
    '[{"title":"德國勒沃庫森聖誕市集改用 AI 生成配樂 主辦方花約 300 歐元買斷整批歌曲","url":"https://unwire.hk/2026/12/25/germany-leverkusen-christmas-market-ai-music-licensing/ai","source":"unwire.hk","snippet":"Organizers of a Christmas market in Leverkusen, Germany replaced licensed holiday tracks with AI-generated background music bought out for roughly 300 euros."}]',
    'unwire.hk',
    'published',
    'trend_20261225_1800_leverkusen_christmas_market_ai_music_300eur',
    '2026-12-25T18:04:00.000Z',
    '2026-12-25T18:04:00.000Z',
    '2026-12-25T18:04:00.000Z'
  ),
  (
    'tt_20261225_1800_shaanxi_zhenba_snow_drones_carry_coffin',
    '2026-12-25:HK:shaanxi-zhenba-snow-drones-carry-coffin',
    'HK',
    'shaanxi-zhenba-snow-drones-carry-coffin',
    'shaanxi zhenba snow blocked mountain four drones carry 450kg coffin in 3 minutes',
    '无人机',
    '500+',
    500,
    91,
    '[{"title":"陝西鎮巴大雪封山 家屬斥資 1.6 萬元出動 4 架無人機協同吊運 900 斤棺木上山","url":"https://unwire.hk/2026/12/25/shaanxi-zhenba-snow-funeral-drones-carry-coffin/life-tech","source":"unwire.hk","snippet":"After heavy snow blocked mountain roads in Zhenba, Shaanxi, a family spent 16,000 yuan to deploy four heavy-lift drones that airlifted a 450kg coffin up the mountain in nearly three minutes."}]',
    'unwire.hk',
    'published',
    'trend_20261225_1800_shaanxi_zhenba_snow_drones_carry_coffin',
    '2026-12-25T18:05:00.000Z',
    '2026-12-25T18:05:00.000Z',
    '2026-12-25T18:05:00.000Z'
  ),
  (
    'tt_20261225_1800_diy_270usd_microwave_anti_drone_system',
    '2026-12-25:US:diy-270usd-microwave-anti-drone-system',
    'US',
    'diy-270usd-microwave-anti-drone-system',
    'homemade 1640ft range microwave drone defense system costs 270 usd downs four quadcopters',
    '无人机',
    '500+',
    500,
    94,
    '[{"title":"Homemade 1,640ft-range microwave drone defense system costs just $270 to make — video demonstrates large contraption downing four quadcopters","url":"https://www.tomshardware.com/tech-industry/drones/homemade-1-640ft-range-microwave-drone-defense-system-costs-just-usd270-to-make-video-demonstrates-large-contraption-downing-four-quadcopters","source":"Tom''s Hardware","snippet":"A DIY hardware builder assembled a 500-meter-range microwave counter-drone contraption for $270 and demonstrated it disabling four quadcopters."}]',
    'Tom''s Hardware',
    'published',
    'trend_20261225_1800_diy_270usd_microwave_anti_drone_system',
    '2026-12-25T18:06:00.000Z',
    '2026-12-25T18:06:00.000Z',
    '2026-12-25T18:06:00.000Z'
  ),
  (
    'tt_20261225_1800_japan_residents_sue_52m_data_center_factory',
    '2026-12-25:US:japan-residents-sue-52m-data-center-factory',
    'US',
    'japan-residents-sue-52m-data-center-factory',
    'japanese residents sue over 170 foot tall data center demand factory classification',
    '云计算',
    '500+',
    500,
    93,
    '[{"title":"Japanese residents sue over 170-foot-tall data center in neighborhood, demand it be classified as a factory","url":"https://www.tomshardware.com/tech-industry/data-centers/japanese-residents-sue-over-170-foot-tall-data-center-in-neighborhood-demand-it-be-classified-as-a-factory-residents-complain-about-black-smoke-and-heat-but-govt-leaves-judgment-call-to-developers-others","source":"Tom''s Hardware","snippet":"Residents in Japan filed suit against a 52-meter-tall neighborhood data center over black smoke and waste heat, seeking to classify it legally as a factory."}]',
    'Tom''s Hardware',
    'published',
    'trend_20261225_1800_japan_residents_sue_52m_data_center_factory',
    '2026-12-25T18:07:00.000Z',
    '2026-12-25T18:07:00.000Z',
    '2026-12-25T18:07:00.000Z'
  ),
  (
    'tt_20261225_1800_maxell_uk_cd_dvd_sales_jump_47_percent',
    '2026-12-25:US:maxell-uk-cd-dvd-sales-jump-47-percent',
    'US',
    'maxell-uk-cd-dvd-sales-jump-47-percent',
    'media maker maxell cheers 47 percent boom in uk cd and dvd sales',
    '消费数码',
    '500+',
    500,
    91,
    '[{"title":"Media maker Maxell cheers 47% boom in CD and DVD sales","url":"https://www.tomshardware.com/pc-components/storage/media-maker-maxell-cheers-47-percent-boom-in-cd-and-dvd-sales-iconic-blank-media-maker-is-also-on-the-lookout-for-good-news-about-cassettes-blu-rays-and-flash-drives","source":"Tom''s Hardware","snippet":"Blank media maker Maxell reported a 47% surge in UK retail CD and DVD sales as physical media interest rebounds alongside attention on cassettes and Blu-rays."}]',
    'Tom''s Hardware',
    'published',
    'trend_20261225_1800_maxell_uk_cd_dvd_sales_jump_47_percent',
    '2026-12-25T18:08:00.000Z',
    '2026-12-25T18:08:00.000Z',
    '2026-12-25T18:08:00.000Z'
  ),
  (
    'tt_20261225_1800_xqc_clones_indie_game_claude_20_minutes',
    '2026-12-25:US:xqc-clones-indie-game-claude-20-minutes',
    'US',
    'xqc-clones-indie-game-claude-20-minutes',
    'streamer xqc clones unreleased indie game with claude in 20 minutes backlash',
    'Claude',
    '500+',
    500,
    95,
    '[{"title":"Streamer clones unreleased indie game with Claude in 20 minutes, spurring backlash","url":"https://www.tomshardware.com/tech-industry/artificial-intelligence/streamer-clones-unreleased-indie-game-with-claude-in-20-minutes-spurring-backlash-what-if-i-stole-this-guys-game-dev-fears-more-ai-copycats-will-follow","source":"Tom''s Hardware","snippet":"Streamer xQc used Claude to clone an unreleased indie game in 20 minutes on stream, sparking intense developer backlash over AI copycats and copyright boundaries."}]',
    'Tom''s Hardware',
    'published',
    'trend_20261225_1800_xqc_clones_indie_game_claude_20_minutes',
    '2026-12-25T18:09:00.000Z',
    '2026-12-25T18:09:00.000Z',
    '2026-12-25T18:09:00.000Z'
  ),
  (
    'tt_20261225_1800_sanotts_voice_ai_model_in_2795byte_qr_code',
    '2026-12-25:US:sanotts-voice-ai-model-in-2795byte-qr-code',
    'US',
    'sanotts-voice-ai-model-in-2795byte-qr-code',
    'nepal ai lab squeezes sanotts text to speech model into 2795 byte qr code',
    '端侧AI',
    '500+',
    500,
    96,
    '[{"title":"Nepal-based AI lab squeezes a text-to-speech model into a single QR code — all 2,795 bytes load from the square itself with no model download","url":"https://www.tomshardware.com/tech-industry/artificial-intelligence/nepal-based-ai-lab-squeezes-a-text-to-speech-model-into-a-single-qr-code-all-2-795-bytes-load-from-the-square-itself-with-no-model-download","source":"Tom''s Hardware","snippet":"A Nepal-based AI lab compressed open-source TTS model sanoTTS (8,979 parameters) into 2,795 bytes inside a single QR code that runs fully offline."}]',
    'Tom''s Hardware',
    'published',
    'trend_20261225_1800_sanotts_voice_ai_model_in_2795byte_qr_code',
    '2026-12-25T18:10:00.000Z',
    '2026-12-25T18:10:00.000Z',
    '2026-12-25T18:10:00.000Z'
  ),
  (
    'tt_20261225_1800_us_sweeping_ai_chip_tool_export_bill',
    '2026-12-25:US:us-sweeping-ai-chip-tool-export-bill',
    'US',
    'us-sweeping-ai-chip-tool-export-bill',
    'us to sign sweeping ai chip and semiconductor tool export control bill despite warnings',
    '芯片管制',
    '500+',
    500,
    96,
    '[{"title":"Trump to sign sweeping AI chip and tool export bill despite economic warnings","url":"https://www.tomshardware.com/tech-industry/policy/trump-to-sign-sweeping-ai-chip-and-tool-export-bill-despite-economic-warnings-calls-it-unnecessary-as-china-threatens-resolute-countermeasures","source":"Tom''s Hardware","snippet":"The White House is set to sign a sweeping AI chip and semiconductor manufacturing equipment export control bill despite economic impact warnings and threats of countermeasures."}]',
    'Tom''s Hardware',
    'published',
    'trend_20261225_1800_us_sweeping_ai_chip_tool_export_bill',
    '2026-12-25T18:11:00.000Z',
    '2026-12-25T18:11:00.000Z',
    '2026-12-25T18:11:00.000Z'
  ),
  (
    'tt_20261225_1800_cerebras_wafer_chip_lifespan_power_lawsuit',
    '2026-12-25:US:cerebras-wafer-chip-lifespan-power-lawsuit',
    'US',
    'cerebras-wafer-chip-lifespan-power-lawsuit',
    'cerebras wafer scale ai chip lawsuit alleges 1 5 to 2 5 year lifespan and 80 percent idle power',
    'AI芯片',
    '500+',
    500,
    95,
    '[{"title":"World''s largest chip is wearing out far faster than Cerebras told investors, lawsuit alleges","url":"https://www.tomshardware.com/tech-industry/artificial-intelligence/worlds-largest-chip-is-wearing-out-far-faster-than-cerebras-told-investors-lawsuit-alleges-short-seller-pegs-real-lifespan-at-1-5-to-2-5-years-wafer-scale-system-measured-idling-at-80-percent-of-its-rated-power-versus-20-percent-for-nvidia-gpus","source":"Tom''s Hardware","snippet":"An investor lawsuit and short-seller claims allege Cerebras wafer-scale AI chips last only 1.5 to 2.5 years and idle at 80% of rated power compared to 20% for Nvidia GPUs."}]',
    'Tom''s Hardware',
    'published',
    'trend_20261225_1800_cerebras_wafer_chip_lifespan_power_lawsuit',
    '2026-12-25T18:12:00.000Z',
    '2026-12-25T18:12:00.000Z',
    '2026-12-25T18:12:00.000Z'
  ),
  (
    'tt_20261225_1800_radeon_vii_thermal_pad_plastic_seven_years',
    '2026-12-25:US:radeon-vii-thermal-pad-plastic-seven-years',
    'US',
    'radeon-vii-thermal-pad-plastic-seven-years',
    'apparent factory blunder left plastic on amd radeon vii thermal pads for seven years',
    '半导体',
    '500+',
    500,
    91,
    '[{"title":"Apparent factory blunder left plastic on Radeon VII''s thermal pads for seven years","url":"https://www.tomshardware.com/pc-components/gpus/apparent-factory-blunder-left-plastic-on-radeon-viis-thermal-pads-for-seven-years-film-printed-with-remove-was-behind-an-intact-amd-warranty-sticker","source":"Tom''s Hardware","snippet":"A teardown of a seven-year-old AMD Radeon VII with an intact warranty sticker revealed protective plastic film still attached to its VRM thermal pads."}]',
    'Tom''s Hardware',
    'published',
    'trend_20261225_1800_radeon_vii_thermal_pad_plastic_seven_years',
    '2026-12-25T18:13:00.000Z',
    '2026-12-25T18:13:00.000Z',
    '2026-12-25T18:13:00.000Z'
  ),
  (
    'tt_20261225_1800_apple_tv_cancels_nine_original_shows',
    '2026-12-25:US:apple-tv-cancels-nine-original-shows',
    'US',
    'apple-tv-cancels-nine-original-shows',
    'apple tv reportedly cancels nine original shows including dark matter and loot',
    '苹果',
    '500+',
    500,
    93,
    '[{"title":"Apple TV reportedly cancels multiple shows including Dark Matter and Loot","url":"https://9to5mac.com/2026/12/24/apple-tv-reportedly-cancels-multiple-shows-including-dark-matter-and-loot","source":"9to5Mac","snippet":"Apple TV has reportedly canceled nine original series including Dark Matter and Loot as streaming platforms tighten content budgets."}]',
    '9to5Mac',
    'published',
    'trend_20261225_1800_apple_tv_cancels_nine_original_shows',
    '2026-12-25T18:14:00.000Z',
    '2026-12-25T18:14:00.000Z',
    '2026-12-25T18:14:00.000Z'
  ),
  (
    'tt_20261225_1800_android_auto_youtube_app_workaround',
    '2026-12-25:US:android-auto-youtube-app-workaround',
    'US',
    'android-auto-youtube-app-workaround',
    'android auto youtube app workaround expands in car video support',
    'Google',
    '500+',
    500,
    92,
    '[{"title":"Android Auto YouTube app workaround lets more car displays run video","url":"https://9to5google.com/2026/12/25/android-auto-youtube-app-workaround","source":"9to5Google","snippet":"A new workaround enables YouTube playback on a broader range of Android Auto vehicle displays, reigniting debate over in-car infotainment boundaries."}]',
    '9to5Google',
    'published',
    'trend_20261225_1800_android_auto_youtube_app_workaround',
    '2026-12-25T18:15:00.000Z',
    '2026-12-25T18:15:00.000Z',
    '2026-12-25T18:15:00.000Z'
  ),
  (
    'tt_20261225_1800_google_messages_december_2026_rcs_features',
    '2026-12-25:US:google-messages-december-2026-rcs-features',
    'US',
    'google-messages-december-2026-rcs-features',
    'new google messages rcs and interaction features rolled out december 2026',
    'Google',
    '500+',
    500,
    91,
    '[{"title":"New Google Messages RCS and interaction features rolled out in December 2026","url":"https://9to5google.com/2026/12/24/new-google-messages-features","source":"9to5Google","snippet":"9to5Google rounds up the December 2026 wave of RCS messaging, UX, and privacy enhancements rolling out to Google Messages."}]',
    '9to5Google',
    'published',
    'trend_20261225_1800_google_messages_december_2026_rcs_features',
    '2026-12-25T18:16:00.000Z',
    '2026-12-25T18:16:00.000Z',
    '2026-12-25T18:16:00.000Z'
  ),
  (
    'tt_20261225_1800_applecare_2020_vs_2026_subscription_cost',
    '2026-12-25:US:applecare-2020-vs-2026-subscription-cost',
    'US',
    'applecare-2020-vs-2026-subscription-cost',
    'how much applecare cost 2020 vs 2026 subscription shift pro models 50 percent higher',
    '苹果',
    '500+',
    500,
    92,
    '[{"title":"Here''s how much AppleCare cost in 2020 vs. 2026","url":"https://www.engadget.com/2356416/how-much-applecare-cost-2020-vs-2026","source":"Engadget","snippet":"Engadget compares AppleCare pricing between 2020 and 2026, showing Pro device protection costs jumped roughly 50% following the shift to subscription billing."}]',
    'Engadget',
    'published',
    'trend_20261225_1800_applecare_2020_vs_2026_subscription_cost',
    '2026-12-25T18:17:00.000Z',
    '2026-12-25T18:17:00.000Z',
    '2026-12-25T18:17:00.000Z'
  ),
  (
    'tt_20261225_1800_ios_27_five_accessibility_upgrades_watch',
    '2026-12-25:US:ios-27-five-accessibility-upgrades-watch',
    'US',
    'ios-27-five-accessibility-upgrades-watch',
    '5 ways apples accessibility features updated with ios 27 apple watch sound name listening',
    '苹果',
    '500+',
    500,
    93,
    '[{"title":"5 ways Apple''s accessibility features have updated with iOS 27","url":"https://www.engadget.com/2356414/apple-accessibility-features-updated-with-ios-27","source":"Engadget","snippet":"iOS 27 introduces five major accessibility updates including enhanced visual reading assistance and Apple Watch on-device listening for specific sounds and the wearer''s name."}]',
    'Engadget',
    'published',
    'trend_20261225_1800_ios_27_five_accessibility_upgrades_watch',
    '2026-12-25T18:18:00.000Z',
    '2026-12-25T18:18:00.000Z',
    '2026-12-25T18:18:00.000Z'
  ),
  (
    'tt_20261225_1800_geo_japan_2027_new_year_sale_switch_2',
    '2026-12-25:JP:geo-japan-2027-new-year-sale-switch-2',
    'JP',
    'geo-japan-2027-new-year-sale-switch-2',
    'japan geo 2027 new year sale january 1 to 3 nintendo switch 2 discount',
    '主机游戏',
    '500+',
    500,
    94,
    '[{"title":"日本 GEO 2027 新年促销（1/1–1/3）官宣 Nintendo Switch 2 主机纳入直降名单","url":"https://www.phileweb.com/news/hobby/202612/25/8852.html","source":"PHILE WEB","snippet":"Japanese retailer GEO announced its January 1-3, 2027 New Year sale lineup featuring Nintendo Switch 2 console discounts, trending on Google Trends JP."}]',
    'PHILE WEB',
    'published',
    'trend_20261225_1800_geo_japan_2027_new_year_sale_switch_2',
    '2026-12-25T18:19:00.000Z',
    '2026-12-25T18:19:00.000Z',
    '2026-12-25T18:19:00.000Z'
  ),
  (
    'tt_20261225_1800_singapore_passport_malaysia_mdac_2027',
    '2026-12-25:SG:singapore-passport-malaysia-mdac-2027',
    'SG',
    'singapore-passport-malaysia-mdac-2027',
    'singapore passport holders must submit malaysia digital arrival card mdac from jan 1 2027',
    '新加坡',
    '500+',
    500,
    95,
    '[{"title":"Singapore passport holders must submit Malaysia Digital Arrival Card from Jan 1","url":"https://www.straitstimes.com/singapore/singapore-passport-holders-must-submit-malaysia-digital-arrival-card-from-jan-1","source":"The Straits Times","snippet":"Starting January 1, 2027, Singapore passport holders entering Malaysia will be required to submit the Malaysia Digital Arrival Card (MDAC) in advance, trending on Google Trends SG."}]',
    'The Straits Times',
    'published',
    'trend_20261225_1800_singapore_passport_malaysia_mdac_2027',
    '2026-12-25T18:20:00.000Z',
    '2026-12-25T18:20:00.000Z',
    '2026-12-25T18:20:00.000Z'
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
