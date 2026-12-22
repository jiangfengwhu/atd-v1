-- Idempotent seed migration for 2026-12-22 18:00 UTC batch of 20 AI-polished Chinese trend posts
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
    'trend_20261222_1800_credit_mutuel_arkea_cyber_heist',
    'official_trends',
    '法国银行 Crédit Mutuel Arkéa 遭 2.2 亿欧元网络劫案，AI 驱动金融入侵警钟拉响'
      || char(10) || char(10)
      || '法国大型银行集团 Crédit Mutuel Arkéa 近日确认遭遇大规模网络攻击，法国检方初步估算涉案损失高达约 2.2 亿欧元（折合约 2.35 亿美元）。这起罕见的巨额金融网络劫案迅速震动欧美银行业，也引发全球安全与监管机构对人工智能辅助自动化渗透、社会工程学欺诈以及核心清算链路防护能力的高度警觉。'
      || char(10) || char(10)
      || '深度观察：传统金融机构的防御重心往往落在外围防火墙与单点交易风控上，但当攻击者开始借助 AI 工具链批量挖掘内部凭证、自动化测绘内网权限并精准规避异常检测规则时，单靠静态规则与人工复核已难以拦截高烈度定向劫案。零信任微隔离、大额资金多方硬件签名以及针对异常行为基线的实时熔断机制，正成为银行核心系统的必选项。'
      || char(10) || char(10)
      || '讨论引导：面对损失动辄上亿美元的自动化金融网络攻击，你认为银行核心系统最应该优先补强的是零信任内网隔离，还是基于行为特征的实时资金熔断机制？'
      || char(10) || char(10)
      || '#网络安全 #金融安全 #AI攻防 #零信任'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Futurism: https://futurism.com/future-society/bank-loses-235-million-cyberattack'
      || char(10)
      || '- Reuters: https://www.reuters.com/legal/government/nbull-french-prosecutors-put-credit-mutuel-arkea-cyber-heist-220-million-euros-2026-12-20/'
      || char(10)
      || '- Yahoo: https://www.yahoo.com/news/world/articles/hackers-hit-french-bank-massive-192113130.html',
    'https://futurism.com/wp-content/uploads/2026/12/bank-loses-235-million-cyberattack.jpg?w=1200',
    '["网络安全","金融安全","AI攻防","零信任"]',
    0,
    0,
    '2026-12-22T18:01:00.000Z',
    '2026-12-22T18:01:00.000Z'
  ),
  (
    'trend_20261222_1800_italy_probes_google_microsoft_subs',
    'official_trends',
    '意大利监管机构正式调查谷歌与微软：云游戏时长设限与 AI 订阅门槛变更是否侵害消费者权益？'
      || char(10) || char(10)
      || '意大利竞争与消费者保护监管机构宣布对谷歌与微软启动专项调查，重点审查两家科技巨头在 AI 增值服务及 Xbox Cloud Gaming 订阅方案中动态调整权益门槛、限制云游戏可用时长的做法，是否涉嫌信息披露不透明以及侵害存量付费用户的知情权与公平交易权。消息一出，Xbox Game Pass 等订阅制产品的定价与限额策略在欧洲游戏与科技社区引发广泛讨论。'
      || char(10) || char(10)
      || '深度观察：随着大模型推理与云端 GPU 渲染成本居高不下，科技巨头普遍试图通过「分级配额 + 软性限流」来修正早期不限量订阅的单位经济模型。但在欧洲严苛的消费者保护框架下，平台不能仅靠格式条款单方面收紧已售权益，而需要在计费系统设计之初就建立清晰的配额计量、显著变更告知与无损退订路径。'
      || char(10) || char(10)
      || '讨论引导：当云游戏或 AI 订阅服务因算力成本压力需要调整配额时，你认为怎样的提示方式与老用户过渡方案才是相对公平且可接受的？'
      || char(10) || char(10)
      || '#科技监管 #云游戏 #Xbox #订阅经济'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- The Register: https://www.theregister.com/saas/2026/12/22/italy-probes-google-and-microsoft-over-moving-subscription-goalposts/5318161'
      || char(10)
      || '- Notebookcheck: https://www.notebookcheck.net/Xbox-Game-Pass-could-be-in-trouble-as-investigators-look-into-limited-Xbox-Cloud-Gaming-hours.1486325.0.html'
      || char(10)
      || '- Game World Observer: https://gameworldobserver.com/2026/12/22/in-italy-an-investigation-has-been-launched-against-microsoft-over-cloud-gaming-limits',
    'https://image.theregister.com/5318169.jpg?imageId=5318169&x=0&y=0&cropw=100&croph=100&panox=0&panoy=0&panow=100&panoh=100&width=1200&height=683',
    '["科技监管","云游戏","Xbox","订阅经济"]',
    0,
    0,
    '2026-12-22T18:02:00.000Z',
    '2026-12-22T18:02:00.000Z'
  ),
  (
    'trend_20261222_1800_vaudoise_insurance_ai_data_theft',
    'official_trends',
    '瑞士保险巨头 Vaudoise 遭 AI 智能体自动化窃密：客户敏感信息外泄并拉响反钓鱼警报'
      || char(10) || char(10)
      || '瑞士知名保险集团 Vaudoise Assurances 正式证实遭遇网络入侵事件，且攻击者在本次行动中动用了 AI 智能体（AI agents）实施自动化探测与客户个人敏感信息窃取。由于外泄数据极易被二次利用于精准诈骗，该公司已紧急向受影响客户发布反钓鱼安全预警，瑞士法语区及金融保险界对此高度关注。'
      || char(10) || char(10)
      || '深度观察：这起事件释放出一个危险信号——AI 智能体不仅降低了入侵门槛，还能将「数据拖库—字段分类—定制化钓鱼话术生成」串联成全自动流水线。对于掌握海量身份、保单与财务信息的保险与金融企业而言，传统的速率限制与基础 WAF 已经不够，必须同步升级针对自动化异常访问序列的实体行为分析（UEBA）与数据脱敏隔离。'
      || char(10) || char(10)
      || '讨论引导：在 AI 智能体能够自动解析页面结构并批量提取数据的背景下，企业面向客户的 Web 与 API 门户应该如何识别并阻断这类「类人化」自动窃密行为？'
      || char(10) || char(10)
      || '#AI安全 #数据泄露 #网络安全 #反钓鱼'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Le Matin: https://www.lematin.ch/story/cyberattaque-la-vaudoise-assurances-victime-d-un-vol-de-donnees-par-ia-103690233'
      || char(10)
      || '- 24 Heures: https://www.24heures.ch/vaudoise-assurances-donnees-volees-lors-dune-cyberattaque-113568854242'
      || char(10)
      || '- Blick: https://www.blick.ch/fr/economie/finance-des-donnees-clients-de-la-vaudoise-volees-par-des-hackers/47hr6nl',
    'https://image.lematin.ch/2026/12/22/4a604840-196f-42ae-a711-601eef4a3f26.jpg?auto=format%2Ccompress%2Cenhance&fit=max&w=1200&h=1200&rect=0%2C0%2C5492%2C3648&s=a9381decdf3ad416d63f6df3d69e88f4',
    '["AI安全","数据泄露","网络安全","反钓鱼"]',
    0,
    0,
    '2026-12-22T18:03:00.000Z',
    '2026-12-22T18:03:00.000Z'
  ),
  (
    'trend_20261222_1800_unit42_agentic_offensive_defense',
    'official_trends',
    'Unit 42 拆解智能体攻击框架（AOF）战术生命周期：安全运营团队如何用遥测与实时阻断破局？'
      || char(10) || char(10)
      || 'Palo Alto Networks 旗下威胁情报研究机构 Unit 42 发布专项战术防御报告，系统剖析了智能体攻击框架（Agentic Offensive Frameworks, AOF）在真实渗透场景中的自动化执行链路。报告指出，这类框架可将资产侦察、漏洞验证、权限提升与横向移动压缩到极短窗口内完成，并面向安全运营中心（SOC）提出了一套涵盖高精度遥测采集、行为基线检测与自动化实时阻断的防御策略。'
      || char(10) || char(10)
      || '深度观察：过去蓝队依赖「告警聚合—人工研判—工单处置」的分钟级乃至小时级响应流程，但 AOF 的出现把攻防对抗推入了秒级机器节奏。防御工程化的关键不再只是堆叠更多静态特征签名，而是把端点、身份与网络遥测统一沉淀为可实时关联的上下文图谱，并在高置信度异常链条触发时执行最小爆炸半径的自动隔离。'
      || char(10) || char(10)
      || '讨论引导：在你的安全工程实践中，面对高度自动化的渗透工具，你们团队更倾向于优先投入高精度遥测观测，还是引入自动化的响应编排（SOAR）策略？'
      || char(10) || char(10)
      || '#安全工程 #AgenticAI #威胁情报 #蓝队防御'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Unit 42: https://unit42.paloaltonetworks.com/defense-against-agentic-offensive-frameworks/',
    'https://unit42.paloaltonetworks.com/wp-content/uploads/2026/12/03_Opinion_Category_1505x922-2.jpg',
    '["安全工程","AgenticAI","威胁情报","蓝队防御"]',
    0,
    0,
    '2026-12-22T18:04:00.000Z',
    '2026-12-22T18:04:00.000Z'
  ),
  (
    'trend_20261222_1800_moonshot_kimi_domestic_chips',
    'official_trends',
    '月之暗面发布面向国产算力芯片优化的轻量多模态模型 Kimi Flash，单一上下文统一理解文档、图像与视频'
      || char(10) || char(10)
      || '中国大模型企业月之暗面（Moonshot AI）正式推出面向国产算力芯片深度优化的轻量级多模态模型 Kimi Flash。该模型支持在同一个上下文窗口内统一处理长文档、高分辨率图像与视频流，在保证推理吞吐与延迟表现的同时，展现了大模型算法与本土硬件栈协同适配的最新进展，在中东及全球科技媒体中引发高度关注。'
      || char(10) || char(10)
      || '深度观察：在高端 GPU 出口管制持续收紧的背景下，大模型竞争正从单纯拼参数规模转向「算法架构—算子编译—异构芯片」的软硬协同效率战。通过从模型设计阶段就贴合国产芯片的内存带宽与并行特性，不仅能显著降低单次推理的 TCO 成本，也为多模态长上下文能力在企业级私有化与边缘侧落地打开了更务实的路径。'
      || char(10) || char(10)
      || '讨论引导：如果你正在评估私有化部署多模态大模型，国产算力芯片上的算子兼容度、推理吞吐和工具链成熟度，哪一项最影响你的最终选型？'
      || char(10) || char(10)
      || '#人工智能 #国产算力 #多模态大模型 #Kimi'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Euronews: https://arabic.euronews.com/2026/12/22/chinas-moonshot-unveils-ai-model-built-for-homegrown-chips'
      || char(10)
      || '- Al Bayan: https://www.albayan.ae/economy/business/world-economy/1573702'
      || char(10)
      || '- AITNews: https://aitnews.com/2026/12/22/%D9%83%D9%8A%D9%85%D9%8A-%D9%81%D9%84%D8%A7%D8%B4-%D8%B1%D9%82%D8%A7%D9%82%D8%A7%D8%AA-%D9%87%D9%88%D8%A7%D9%88%D9%8A/',
    'https://images.euronews.com/articles/stories/10/04/46/62/1200x675_cmsv2_64353d19-1003-5801-ad58-384225aba15c-10044662.jpg',
    '["人工智能","国产算力","多模态大模型","Kimi"]',
    0,
    0,
    '2026-12-22T18:05:00.000Z',
    '2026-12-22T18:05:00.000Z'
  ),
  (
    'trend_20261222_1800_youtube_books_audiobooks_hub',
    'official_trends',
    'YouTube 上线专属图书与有声书入口 youtube.com/books，正式向 Spotify 与亚马逊 Audible 宣战'
      || char(10) || char(10)
      || 'YouTube 官方宣布推出全新的图书与有声书专属中心 `youtube.com/books`，一站式聚合免费有声书、创作者读书会、书评专栏以及作者共读节目。此举标志着 YouTube 不再局限于视频与播客赛道，而是凭借庞大的创作者社区与推荐分发网络，正式切入全球有声书市场，与 Spotify 和亚马逊 Audible 展开正面竞争。'
      || char(10) || char(10)
      || '深度观察：有声书过去长期受限于高昂的版权采购和单点付费门槛，而 YouTube 的差异化打法在于把「单向听书」升级为「视频化伴读 + 评论区共读 + 创作者二次解读」的复合内容生态。若能把长音频后台播放、章节跳转与跨端续播体验打磨顺滑，YouTube 在用户时长与广告/会员双变现上将具备极强破坏力。'
      || char(10) || char(10)
      || '讨论引导：日常通勤或写代码间隙，你平时会用有声书或播客作为背景输入吗？相比 Audible 和 Spotify，YouTube 的免费+社区互动模式能吸引你迁移吗？'
      || char(10) || char(10)
      || '#内容平台 #YouTube #有声书 #产品策略'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- YouTube Official Blog: https://blog.youtube/news-and-events/new-chapter-books-youtube/'
      || char(10)
      || '- Engadget: https://www.engadget.com/2342448/youtube-made-a-dedicated-hub-for-free-audiobooks-and-book-content/'
      || char(10)
      || '- Bloomberg: https://www.bloomberg.com/news/articles/2026-12-10/youtube-enters-audiobook-market-to-take-on-spotify-amazon',
    'https://storage.googleapis.com/gweb-uniblog-publish-prod/images/youtube-books-landing-page-desktop.max-1440x810.png',
    '["内容平台","YouTube","有声书","产品策略"]',
    0,
    0,
    '2026-12-22T18:06:00.000Z',
    '2026-12-22T18:06:00.000Z'
  ),
  (
    'trend_20261222_1800_twitch_ceo_no_ai_slop',
    'official_trends',
    'Twitch 候任 CEO 公开表态拒绝「AI 垃圾内容」：谨慎对待 AI 审核，优先用 AI 扶持中小主播曝光与提速结算'
      || char(10) || char(10)
      || 'Twitch 候任 CEO Stephen Gillett 近日在公开交流中明确表示，平台将坚决抵制低质批量生成的「AI 垃圾内容（AI Slop）」，同时对全面交由 AI 负责社区内容审核保持高度谨慎。他透露，Twitch 未来在 AI 领域的研发投入将优先服务于长尾与中小主播的内容推荐与冷启动发现，并同步优化创作者收益的结算速度。'
      || char(10) || char(10)
      || '深度观察：当不少内容平台盲目追捧 AI 生成内容填充流量池时，直播社区的核心护城河恰恰是「真实人格与实时互动关系」。把 AI 放在幕后做精准分发、高光切片辅助与反作弊风控，而不是用廉价生成内容稀释人类创作者的注意力，同时用更快的现金流结算稳住创作者基本盘，是一次相当清醒的产品价值取向。'
      || char(10) || char(10)
      || '讨论引导：在各大内容与社交社区普遍涌现 AI 生成内容的当下，你认为平台最应该把 AI 用在哪些环节，又应该在哪些体验上明确划出「反 AI Slop」红线？'
      || char(10) || char(10)
      || '#创作者经济 #Twitch #AISlop #内容生态'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- The Loadout: https://theloadout.com/twitchs-next-ceo-says-no-to-ai-slop-yes-to-faster-payouts'
      || char(10)
      || '- The Times of India: https://timesofindia.indiatimes.com/world/us-streamers/twitchs-incoming-ceo-stephen-gillett-learns-about-gifted-subscriptions-during-world-of-warcraft-stream-with-lacy/articleshow/136862944.cms',
    'https://theloadout.com/wp-content/uploads/2026/12/twitchs-next-ceo-says-no-to-ai-slop-yes-to-faster-payouts.jpg',
    '["创作者经济","Twitch","AISlop","内容生态"]',
    0,
    0,
    '2026-12-22T18:07:00.000Z',
    '2026-12-22T18:07:00.000Z'
  ),
  (
    'trend_20261222_1800_nasa_commercial_lunar_command',
    'official_trends',
    '商业公司负责送宇航员登月，但谁说了算？NASA 更新探索架构重申牢牢掌握「指挥与控制权」'
      || char(10) || char(10)
      || '随着 SpaceX、Blue Origin 等商业航天企业深度承担重返月球任务的核心运载与着陆器研发，NASA 近日正式更新了月球探索整体架构，以对接最新太空政策。NASA 在声明中明确划定责任边界：即便载人登月硬件与运载服务由私营企业提供，任务执行期间的最高「指挥与控制权（command and control）」仍必须牢牢掌握在 NASA 手中。'
      || char(10) || char(10)
      || '深度观察：这本质上是复杂高危系统中「硬件外包」与「系统控制权」的经典架构权衡。商业航天极大地降低了发射成本并加快了硬件迭代周期，但多厂商异构飞船、深空测控链路与宇航员生命安全兜底必须拥有统一的权威调度中枢与标准化遥测协议，避免在极端工况下出现决策权责模糊。'
      || char(10) || char(10)
      || '讨论引导：在载人深空探索走向公私合营的新阶段，你认为由政府航天机构把控任务指挥权与安全标准、商业公司主攻低成本硬件迭代，是最优解吗？'
      || char(10) || char(10)
      || '#商业航天 #NASA #载人登月 #系统架构'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Ars Technica: https://arstechnica.com/space/2026/12/private-companies-will-land-astronauts-on-the-moon-but-whos-calling-the-shots/'
      || char(10)
      || '- NASA: https://www.nasa.gov/general/nasa-updates-exploration-architecture-to-align-with-space-policy/',
    'https://cdn.arstechnica.net/wp-content/uploads/2017/04/13-230-1152x648.jpg',
    '["商业航天","NASA","载人登月","系统架构"]',
    0,
    0,
    '2026-12-22T18:08:00.000Z',
    '2026-12-22T18:08:00.000Z'
  ),
  (
    'trend_20261222_1800_gta6_pregnancy_test_esp32',
    'official_trends',
    '硬核极客用 ESP32-S3 魔改电子验孕棒，以 12fps 串流实机游玩《GTA 6》惊艳全网'
      || char(10) || char(10)
      || '海外硬件创客近日完成了一项令人拍案叫绝的嵌入式魔改：他拆解了一支 Clearblue 电子验孕棒，在极度局促的壳体空间内塞入 ESP32-S3 微控制器与微型 OLED 屏幕，并编写了自定义低带宽串流固件，成功将 Xbox Series X 上运行的《GTA 6》实机画面以约 12 fps 实时串流至验孕棒屏幕并实现手柄操控，瞬间引爆极客与游戏社区。'
      || char(10) || char(10)
      || '深度观察：虽然本质上是「主控替换 + 无线视频帧压缩串流」而非芯片本地渲染，但在 ESP32-S3 有限的 SRAM、Wi-Fi 吞吐与微型单色/低分辨率 OLED 刷新瓶颈下，把实时游戏画面压到可辨识且低延迟可操控的状态，依然展现了出色的嵌入式通信优化与硬件封装功力——这也是「万物皆可跑 Doom」精神在串流时代的延续。'
      || char(10) || char(10)
      || '讨论引导：你还见过哪些让你印象深刻的 ESP32 或树莓派脑洞魔改项目？如果给你一块 ESP32-S3，你最想把什么离谱设备改造成迷你终端？'
      || char(10) || char(10)
      || '#极客硬件 #ESP32 #嵌入式 #GTA6'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Beebom: https://beebom.com/modder-plays-gta-6-on-pregnancy-test/'
      || char(10)
      || '- Gadget Review: https://www.gadgetreview.com/someone-streamed-gta-6-to-a-pregnancy-test-it-worked-barely'
      || char(10)
      || '- Unboxholics: https://unboxholics.com/en/news/gaming/141171-gta-vi-on-a-pregnancy-test-yes-it-actually-worked',
    'https://static.beebom.com/wp-content/uploads/2026/12/gta-6-pregnancy-test-playing-game.jpg',
    '["极客硬件","ESP32","嵌入式","GTA6"]',
    0,
    0,
    '2026-12-22T18:09:00.000Z',
    '2026-12-22T18:09:00.000Z'
  ),
  (
    'trend_20261222_1800_volvo_ex50_chinese_tech',
    'official_trends',
    '沃尔沃 CEO 确认明年推出走量纯电车型 EX50，将更深度共享吉利体系与中国电动车技术'
      || char(10) || char(10)
      || '沃尔沃汽车 CEO 近日正式确认，面向主流消费市场的走量纯电新车 EX50 将于明年亮相。更引人注目的是，他在接受瑞典汽车媒体采访时直言，沃尔沃未来将在吉利集团内部更深入地共享底层平台零部件与中国电动车核心技术，彻底打破以往集团内各品牌各自为战、重复研发所带来的巨额成本冗余。'
      || char(10) || char(10)
      || '深度观察：在欧洲电动车增速放缓与全球价格战白热化的双重挤压下，软件定义汽车（SDV）时代的研发分摊逻辑已经彻底改写。电子电气架构、三电系统与智能座舱底层只有通过跨品牌高频复用才能摊薄研发与供应链成本，而沃尔沃则可以把有限的工程预算集中到安全标定、北欧设计与品牌调性差异化上。'
      || char(10) || char(10)
      || '讨论引导：传统欧洲豪华品牌在三电和电子电气架构上更深度采用中国成熟平台技术，你认为这对消费者而言是性价比利好，还是会稀释原本的品牌独特性？'
      || char(10) || char(10)
      || '#智能汽车 #沃尔沃 #新能源汽车 #汽车架构'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Vi Bilägare: https://www.vibilagare.se/nyheter/volvochefen-bekraftar-nya-ex50-och-mer-kinesisk-teknik'
      || char(10)
      || '- Allt om Elbil: https://alltomelbil.se/volvo-bekraftar-nya-elbilen-ex50-kommer-nasta-ar/'
      || char(10)
      || '- Elbilen: https://elbilen.se/nyheter/volvo-cars-bekraftar-da-kommer-volymmodellen-ex50/',
    'https://www.vibilagare.se/public/styles/facebook/public/2026-12/volvo_2.jpg?itok=rA0RLY0_',
    '["智能汽车","沃尔沃","新能源汽车","汽车架构"]',
    0,
    0,
    '2026-12-22T18:10:00.000Z',
    '2026-12-22T18:10:00.000Z'
  ),
  (
    'trend_20261222_1800_kia_brazil_plant_china_ev_rivalry',
    'official_trends',
    '直面中国车企出海攻势：起亚拟在巴西建设首座本地工厂并化解 30 年税务难题'
      || char(10) || char(10)
      || '据韩国主流财经媒体报道，面对 BYD、奇瑞与上汽等中国车企在欧洲和拉美市场的迅猛扩张（现代汽车欧洲销量近期亦承受明显压力），起亚正计划在巴西兴建其首座本地整车工厂，并同步推动解决困扰公司长达 30 年的历史税务争议，试图借本地化产能布局巩固拉美市场阵地。'
      || char(10) || char(10)
      || '深度观察：全球汽车产业的竞争正在从单纯的「整车出口贸易」转向「区域本地化制造 + 供应链就近配套」。关税壁垒、汇率波动与本地产业政策都在倒逼跨国车企把产线前移，而谁能在拉美、东南亚与欧洲更快跑通本土化制造、电池配套与渠道服务闭环，谁就能在下一轮洗牌中守住份额。'
      || char(10) || char(10)
      || '讨论引导：随着中国新能源车企和韩系、欧系车企在拉美及欧洲展开全方位的本地化建厂竞赛，你认为未来五年决定海外胜负的核心是产品力还是本地供应链效率？'
      || char(10) || char(10)
      || '#全球制造 #起亚 #中国车企出海 #新能源汽车'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- 韩国经济: https://www.hankyung.com/article/2026122262161'
      || char(10)
      || '- 京乡新闻: https://www.khan.co.kr/article/202612221533001'
      || char(10)
      || '- IT Chosun: https://it.chosun.com/news/articleView.html?idxno=3000000003866',
    'https://img.hankyung.com/photo/202612/AA.46823243.1.jpg',
    '["全球制造","起亚","中国车企出海","新能源汽车"]',
    0,
    0,
    '2026-12-22T18:11:00.000Z',
    '2026-12-22T18:11:00.000Z'
  ),
  (
    'trend_20261222_1800_stellantis_2027_price_hike_ai',
    'official_trends',
    'Stellantis 拟于 2027 年全系涨价：AI 数据中心疯狂抢产能，正间接推高新车制造成本'
      || char(10) || char(10)
      || '跨国汽车巨头 Stellantis 被曝计划在 2027 年对旗下全系车型上调售价。业内供应链分析指出，此轮涨价背后除了传统通胀与关税压力外，还有一个容易被忽视的新变量——全球 AI 数据中心建设热潮正在剧烈挤占高端存储芯片、车规级电子元件与上游晶圆封装产能，进而推高 Jeep、Ram 等传统燃油与电动车型的 BOM 成本。'
      || char(10) || char(10)
      || '深度观察：这揭示了 AI 算力基建狂飙的跨行业「虹吸效应」。随着汽车座舱与智驾域控制器对 DRAM、NAND 及先进制程芯片的依赖度越来越高，车企不再只是在汽车行业内部采购，而是不得不与云巨头在同一个上游半导体与存储产能池里竞价，车规供应链的长期锁价与多源备份能力正变得前所未有地重要。'
      || char(10) || char(10)
      || '讨论引导：当 AI 数据中心开始与消费电子、智能汽车正面争夺存储和芯片产能，你认为未来两年消费级硬件和智能汽车会迎来新一轮普遍涨价吗？'
      || char(10) || char(10)
      || '#汽车供应链 #Stellantis #AI算力 #半导体'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Jalopnik: https://www.jalopnik.com/2354013/stellantis-raise-prices-entire-lineup-2027/'
      || char(10)
      || '- Autoblog: https://www.autoblog.com/news/ai-demand-may-make-new-jeeps-and-rams-more-expensive-in-the-us',
    'https://www.jalopnik.com/img/gallery/stellantis-set-to-raise-prices-across-its-entire-lineup-in-2027-because-you-cant-keep-a-good-man-down/l-intro-1797953111.jpg',
    '["汽车供应链","Stellantis","AI算力","半导体"]',
    0,
    0,
    '2026-12-22T18:12:00.000Z',
    '2026-12-22T18:12:00.000Z'
  ),
  (
    'trend_20261222_1800_colombia_ev_19pct_vat_tax',
    'official_trends',
    '哥伦比亚税改拟对纯电乘用车加征 19% 增值税，两轮电摩获豁免、太阳能装机成本恐同步承压'
      || char(10) || char(10)
      || '哥伦比亚最新披露的税改协调法案拟对纯电动乘用车征收 19% 的增值税（IVA），而电动摩托车与电动滑板车等轻型电动出行工具则继续获得豁免。该提案在当地迅速引发争议，多家环保与清洁能源行业组织警告，相关税制调整不仅会抬高电动车购置门槛，还可能连带推高太阳能光伏装机成本，拖慢拉美地区的能源转型节奏。'
      || char(10) || char(10)
      || '深度观察：新兴市场在推进绿色转型时普遍面临「财政增收」与「新能源普及」的两难平衡。对电动两轮车保持豁免反映出政策制定者优先兜底中低收入群体日常通勤的考量，但如果对光伏与四轮新能源车骤然加税，很容易在充电网络与分布式能源尚未跨过规模拐点前打断产业正向循环。'
      || char(10) || char(10)
      || '讨论引导：在新能源普及率尚处爬坡期的新兴市场，你认为政策更应该优先补贴大众轻型电动出行，还是维持光伏与新能源乘用车的长期税收优惠？'
      || char(10) || char(10)
      || '#新能源政策 #电动汽车 #太阳能 #拉美市场'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- El Colombiano: https://www.elcolombiano.com/negocios/carros-electricos-pagaran-iva-y-motos-patinetas-electricas-se-salvan-JD45136834'
      || char(10)
      || '- El Tiempo: https://www.eltiempo.com/vida/medio-ambiente/organizaciones-advierten-que-reforma-tributaria-del-gobierno-de-la-espriella-podria-encarecer-la-energia-solar-y-afectar-la-transicion-energetica-3611033',
    'https://estaticos.elcolombiano.com/binrepository/1281x854/0c121/1280d720/none/11101/NBAA/foto-carros-electricos-pagaran-iva-d_52438043_20261221184622.jpg',
    '["新能源政策","电动汽车","太阳能","拉美市场"]',
    0,
    0,
    '2026-12-22T18:13:00.000Z',
    '2026-12-22T18:13:00.000Z'
  ),
  (
    'trend_20261222_1800_taiwan_korea_foreign_outflow_tech_rally',
    'official_trends',
    '外资年内卖超台韩股市逾千亿美元，台股却凭 AI 供应链逆势年涨超三成，印度股市成「反 AI 交易」避风港'
      || char(10) || char(10)
      || '最新亚洲市场资金流向数据显示，尽管外资今年累计卖超台湾与韩国股市超过千亿美元，台股仍依托 AI 服务器、先进制程代工与封装测试供应链的强劲业绩支撑，全年累计涨幅逾三成，上周更随美股科技板块反弹单周大涨 4.41% 领跑亚股。与此同时，另一部分寻求规避 AI 估值波动的「反 AI 交易」资金正持续涌入，推动印度股市连续 9 周录得净流入。'
      || char(10) || char(10)
      || '深度观察：这组看似矛盾的数据清晰折射出全球资本对 AI 周期的「哑铃式配置」：一边是深度绑定真实资本开支订单的硬核硬件供应链（算力芯片、先进封装、液冷与服务器整机）依然具备强劲盈利兑现能力；另一边，资金也在主动配置与 AI 资本周期相关性较低的内需型市场以对冲潜在估值回撤。'
      || char(10) || char(10)
      || '讨论引导：面向 2027 年，你认为 AI 硬件供应链的高景气度还能延续多久？科技投资应该继续紧盯上游算力卖水人，还是逐步向应用层与非 AI 资产分散？'
      || char(10) || char(10)
      || '#科技财经 #AI供应链 #半导体 #亚太股市'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Newtalk新闻: https://newtalk.tw/news/view/2026-12-21/1078121'
      || char(10)
      || '- LINE TODAY: https://today.line.me/tw/v3/article/Kwvykg0',
    'https://s.newtalk.tw/album/news/1079/6b28f16a9eaa5.jpeg',
    '["科技财经","AI供应链","半导体","亚太股市"]',
    0,
    0,
    '2026-12-22T18:14:00.000Z',
    '2026-12-22T18:14:00.000Z'
  ),
  (
    'trend_20261222_1800_france_ai_anti_drunk_driving',
    'official_trends',
    '法国初创推出「劝阻酒驾」对话式 AI 实战模拟器：让大模型扮演执拗亲友，提前演练关键话术'
      || char(10) || char(10)
      || '值此年底节庆聚会高峰，法国初创公司 Engramm 推出了一款颇具社会温度的对话式 AI 模拟训练工具。该工具利用大语言模型扮演「喝了酒却执意要自己开车」的亲友，在高压且充满推诿借口的模拟对话中与用户反复交锋，帮助普通人提前演练有效劝阻与化解尴尬的话术，成功将生成式 AI 落地到公共安全公益场景。'
      || char(10) || char(10)
      || '深度观察：过去很多公益安全宣传停留在单向海报和口号，真到饭局现场面对熟人面子与情绪抵触时，人们往往不知如何开口。对话式 AI 的独特价值在于提供一个「零社会成本的对抗性排练场」——通过角色扮演、情绪升级模拟与实时复盘反馈，让高难度沟通训练变得随时随地可触达。'
      || char(10) || char(10)
      || '讨论引导：除了劝阻酒驾，你觉得对话式 AI 的「高难场景角色扮演」还可以应用在哪些真实生活或职场沟通训练中（如危机公关、心理急救、面试谈判）？'
      || char(10) || char(10)
      || '#AI应用 #大模型 #公共安全 #交互设计'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- TF1+: https://www.tf1.fr/lci/la-matinale-618/videos/il-faut-contrecarrer-tous-ses-arguments-une-ia-developpee-pour-sentrainer-a-convaincre-ses-proches-alcoolises-de-ne-pas-prendre-la-route-pendant-les-fetes_xt-20261222-8784.html'
      || char(10)
      || '- franceinfo: https://www.franceinfo.fr/internet/intelligence-artificielle/comment-retenir-un-proche-qui-a-trop-bu-une-intelligence-artificielle-vous-aide-a-trouver-les-bons-mots_8338649.html',
    'https://photos.tf1.fr/1200/720/il-faut-contrecarrer-tous-ses-arguments-une-ia-developpee-pour-s-entrainer-a-convaincre-ses-proches-alcoolises-de-ne-pas-prendre-la-route-21686a-0@1x.jpg',
    '["AI应用","大模型","公共安全","交互设计"]',
    0,
    0,
    '2026-12-22T18:15:00.000Z',
    '2026-12-22T18:15:00.000Z'
  ),
  (
    'trend_20261222_1800_eu_infringement_germany_heating_law',
    'official_trends',
    '欧盟正式就德国新版《供暖法》启动违约程序：热泵脱碳约束松动引发绿色建筑政策震荡'
      || char(10) || char(10)
      || '欧盟委员会宣布正式就德国新版建筑现代化及供暖法（Heizungsgesetz）启动违约审查程序，认为德国政府弱化原有热泵推广与建筑供暖脱碳硬约束的修订内容，与欧盟既定气候法规存在明显冲突。此举不仅令德国数以百万计天然气供暖家庭面临政策反复，也给欧洲热泵、智能温控与绿色建筑产业链带来显著不确定性。'
      || char(10) || char(10)
      || '深度观察：建筑供暖改造是典型的重资本、长周期基础设施工程，设备制造商的产能规划与居民的置换决策高度依赖稳定的跨年度政策预期。当成员国国内民生成本压力与欧盟层面的碳减排法律刚性发生正面碰撞时，反复摇摆的补贴与法规只会抬高整个绿色能源产业链的观望成本。'
      || char(10) || char(10)
      || '讨论引导：在推动居民供暖与建筑低碳改造时，你认为单靠法规硬性淘汰传统设备更有效，还是通过电价机制与高效热泵补贴让市场自然切换？'
      || char(10) || char(10)
      || '#能源转型 #热泵 #欧盟政策 #绿色建筑'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- T-Online: https://www.t-online.de/finanzen/energie/id_101587086/aerger-fuer-neues-heizungsgesetz-in-bruessel-eu-leitet-nun-verfahren-ein.html'
      || char(10)
      || '- Berliner Zeitung: https://www.berliner-zeitung.de/article/bruessel-droht-deutschland-mit-klage-was-das-fuer-ihre-gasheizung-bedeutet-10728838',
    'https://images.t-online.de/2026/08/G7cbLe1edGcG/0x218:3166x1781/fit-in/1200x0/berlin-deutschland-11-062026-abgeordnete-waehrend-der-83-sitzung-des-deutschen-bundestages-im-plenarsaal-des-reichstagsgebaeudes-foto-katherina-reiche-bundesministerin-fuer-wirtschaft-und-energie-cdu-berlin-germany-11-06-2026-members-of-parliament-during-the-83rd-session-of-the-german-bundestag-in-the-plenary-chamber-of-the-reichstag-building-photo-katherina-reiche-federal-minister-for-economic-affairs-and-energy-cdu-copyright-hmbxmedia-xmarcoxbader.jpg',
    '["能源转型","热泵","欧盟政策","绿色建筑"]',
    0,
    0,
    '2026-12-22T18:16:00.000Z',
    '2026-12-22T18:16:00.000Z'
  ),
  (
    'trend_20261222_1800_aramco_stadium_leed_platinum',
    'official_trends',
    '沙特 4.7 万座「旋涡」阿美体育场斩获 LEED 铂金认证：高温沙漠中的微气候与智能制冷工程样本'
      || char(10) || char(10)
      || '沙特阿拉伯面向 2034 年世界杯打造的 4.7 万座地标性场馆——「旋涡」造型阿美体育场（Aramco Stadium），近日以 84 分的高分成功拿下国际绿色建筑最高级别 LEED 铂金级可持续认证。项目在极端高温干旱环境下融合了空气动力学遮阳立面、微气候数字孪生建模与高效分区智能制冷系统，成为中东大型公共基建节能运维的代表作。'
      || char(10) || char(10)
      || '深度观察：在沙漠气候中运营数万人级体育场，传统粗放式空调不仅能耗惊人，还会形成严重热岛回流。通过流体力学仿真优化建筑形态引导自然通风，再配合传感器驱动的精细化分区送风与能源管理系统（EMS），将「被动式建筑设计」与「主动式智能运维」结合，为高热地区的超大型公共设施与数据中心园区提供了极有价值的工程参考。'
      || char(10) || char(10)
      || '讨论引导：对于极端高温地区的大型场馆或工业园区，你觉得建筑物理形态的被动节能设计，和基于传感器与算法的智能温控系统，哪一环的降耗潜力更大？'
      || char(10) || char(10)
      || '#绿色工程 #可持续建筑 #数字孪生 #智能制冷'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Trending Now Infrastructure: https://www.infrastructure-now.co.uk/article/513401/aramco-stadium-secures-leed-platinum-sustainability-certification'
      || char(10)
      || '- Goal.com: https://www.goal.com/en/news/spanish-newspaper-saudi-arabia-speeding-up-2034-world-cup-preparations-with-huge-investment/blt1ba1be2283b6b9b6',
    'https://media.caboodleai.net/civilengineering/19a/4f7625da-5bd5-4657-815d-429b939d7915.jpg',
    '["绿色工程","可持续建筑","数字孪生","智能制冷"]',
    0,
    0,
    '2026-12-22T18:17:00.000Z',
    '2026-12-22T18:17:00.000Z'
  ),
  (
    'trend_20261222_1800_cold_supermoon_2026_closest',
    'official_trends',
    '2026 年最大最亮「冷超级月亮」将现身圣诞前夜：近地点 356,740 公里创 2018 年以来最近纪录'
      || char(10) || char(10)
      || '2026 年压轴天象「冷超级月亮（Cold Supermoon）」将在圣诞前夜点亮夜空。天文测算显示，此次满月恰逢月球运行至椭圆轨道近地点，地月距离缩短至约 356,740 公里，刷新了自 2018 年 1 月以来的最近满月纪录。新西兰及全球多地天文机构已陆续发布观测指南，引发天文摄影爱好者与近地引力潮汐研究者的广泛关注。'
      || char(10) || char(10)
      || '深度观察：除了肉眼可见的视直径增大与亮度提升，近地点满月叠加冬季天文大潮也是海洋水文观测的重要时间窗口。对于天文摄影与计算摄影爱好者而言，利用星历软件提前规划地景方位角、结合长焦堆栈与多帧降噪算法拍摄月面环形山细节，也是检验现代传感器动态范围与光学防抖能力的绝佳实战场景。'
      || char(10) || char(10)
      || '讨论引导：今年圣诞前夜你打算举起相机或望远镜拍一张「冷超级月亮」吗？平时拍摄月亮或深空天体，你最常用的星历规划 App 或参数组合是什么？'
      || char(10) || char(10)
      || '#天文科学 #超级月亮 #天文摄影 #科学观测'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- NZ Herald: https://www.nzherald.co.nz/nz/supermoon-the-years-biggest-brightest-full-moon-lights-up-nz-before-christmas/BT2MXAUBGVELPLENDY4CFKBS5U/'
      || char(10)
      || '- Stuff: https://www.stuff.co.nz/nz-news/361073934/rare-cold-supermoon-brings-closest-full-moon-2018-christmas-eve'
      || char(10)
      || '- RNZ: https://www.rnz.co.nz/news/science-and-technology/3314410/how-to-see-the-supermoon-this-christmas',
    'https://www.nzherald.co.nz/resizer/v2/7TLCFGU5GBB7RAU3LSTASGAXRU.jpg?auth=6f01b7d5e4531c56cc0619a0101c66a144b1af16b78f8bf699a02ac832ed5979&width=1200&height=675&quality=70&focal=505%2C363&smart=false',
    '["天文科学","超级月亮","天文摄影","科学观测"]',
    0,
    0,
    '2026-12-22T18:18:00.000Z',
    '2026-12-22T18:18:00.000Z'
  ),
  (
    'trend_20261222_1800_wmo_el_nino_2027_peak',
    'official_trends',
    'WMO 预警本轮厄尔尼诺将于 2027 年 1 月达峰并延续全年，极端高温与区域电网韧性面临大考'
      || char(10) || char(10)
      || '世界气象组织（WMO）发布最新气候监测通报称，本轮厄尔尼诺现象预计将于 2027 年 1 月达到峰值，且其气候滞后效应将贯穿整个 2027 年，并具备演变为有记录以来最强级别之一的潜力。巴西及南美多地已提前拉响高温热浪预警，全球范围内的极端干旱、强降雨与农业减产风险同步走高。'
      || char(10) || char(10)
      || '深度观察：强厄尔尼诺周期不仅考验气象学界的长期气候 AI 预测模型，更直接冲击现代数字基础设施的物理底座——持续极端高温会导致水电出力骤降、空调制冷负荷飙升与数据中心液冷/风冷 PUE 恶化。将中长期气候预测数据提前接入区域电网调度、储能充放策略与云厂商跨区算力容灾规划，正变得越来越具现实意义。'
      || char(10) || char(10)
      || '讨论引导：面对越来越频繁的极端气候事件，你认为气候 AI 大模型和分布式微电网/储能系统，哪一项在提升城市与算力中心韧性方面更迫切？'
      || char(10) || char(10)
      || '#气候科技 #厄尔尼诺 #电网韧性 #AI气象'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- G1: https://g1.globo.com/meio-ambiente/noticia/2026/12/22/el-nino-deve-atingir-pico-em-janeiro-mas-efeitos-vao-continuar-ao-longo-de-2027-preve-omm.ghtml'
      || char(10)
      || '- INMET: https://portal.inmet.gov.br/noticias/ver%C3%A3o',
    'https://s2-g1.glbimg.com/QyJf7xVGQfIUGqZCT257QrvcYKA=/2909x0/filters:format(jpeg)/https://i.s3.glbimg.com/v1/AUTH_59edd422c0c84a879bd37670ae4f538a/internal_photos/bs/2026/T/F/EcyguTTBmhBJLCE5vzEA/elninocomp-sen6-20261012-lrg.jpg',
    '["气候科技","厄尔尼诺","电网韧性","AI气象"]',
    0,
    0,
    '2026-12-22T18:19:00.000Z',
    '2026-12-22T18:19:00.000Z'
  ),
  (
    'trend_20261222_1800_predator_spyware_greece_trial',
    'official_trends',
    '希腊「捕食者（Predator）」商用间谍软件监听案关键开庭，移动端零日漏洞监管风暴再起'
      || char(10) || char(10)
      || '震动欧洲政商与新闻界的希腊「捕食者（Predator）」商用间谍软件监听案近日进入关键庭审阶段。受害调查记者 Thanassis Koukakis 出庭作证称，这款由 Intellexa 联盟研发的零点击间谍软件在运作上具备完整的勒索与全方位监控机制。随着数十名新证人与内部文件浮出水面，欧洲关于商用移动端零日漏洞交易与监控供应链立法的争论再度白热化。'
      || char(10) || char(10)
      || '深度观察：以 Predator、Pegasus 为代表的商用雇佣兵间谍软件，把原本仅限于国家级情报对抗的零点击漏洞利用链条商品化，直接威胁移动操作系统安全生态与公民隐私底线。在技术侧，手机厂商的硬件级内存隔离、锁定模式（Lockdown Mode）与系统日志取证接口已成为高危人群对抗零日植入的最后一道技术防线。'
      || char(10) || char(10)
      || '讨论引导：面对商业化的移动端零点击间谍软件威胁，你认为操作系统厂商应该默认开启更激进的沙箱与攻击面缩减，还是交由高危用户按需启用锁定模式？'
      || char(10) || char(10)
      || '#隐私安全 #间谍软件 #移动安全 #零日漏洞'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- EFSYN: https://www.efsyn.gr/ellada/1536047/koykakis-to-predator-leitoyrgise-me-ola-ta-haraktiristika-poy-tha-eihe-enas-mihanismos-ekviasis/'
      || char(10)
      || '- To Kouti tis Pandoras: https://www.koutipandoras.gr/article/koukakis-gia-ypoklopes-kathartiki-imera-meta-apo-tessera-chronia-ston-zofo-sto-epikentro-oi-59-neoi-martyres-kai-ta-engrafa-tis-intellexa/',
    'https://www.efsyn.gr/wp-content/uploads/2025/11/koukakis-thanassis-1020.jpg',
    '["隐私安全","间谍软件","移动安全","零日漏洞"]',
    0,
    0,
    '2026-12-22T18:20:00.000Z',
    '2026-12-22T18:20:00.000Z'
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
  'trend_20261222_1800_credit_mutuel_arkea_cyber_heist',
  'trend_20261222_1800_italy_probes_google_microsoft_subs',
  'trend_20261222_1800_vaudoise_insurance_ai_data_theft',
  'trend_20261222_1800_unit42_agentic_offensive_defense',
  'trend_20261222_1800_moonshot_kimi_domestic_chips',
  'trend_20261222_1800_youtube_books_audiobooks_hub',
  'trend_20261222_1800_twitch_ceo_no_ai_slop',
  'trend_20261222_1800_nasa_commercial_lunar_command',
  'trend_20261222_1800_gta6_pregnancy_test_esp32',
  'trend_20261222_1800_volvo_ex50_chinese_tech',
  'trend_20261222_1800_kia_brazil_plant_china_ev_rivalry',
  'trend_20261222_1800_stellantis_2027_price_hike_ai',
  'trend_20261222_1800_colombia_ev_19pct_vat_tax',
  'trend_20261222_1800_taiwan_korea_foreign_outflow_tech_rally',
  'trend_20261222_1800_france_ai_anti_drunk_driving',
  'trend_20261222_1800_eu_infringement_germany_heating_law',
  'trend_20261222_1800_aramco_stadium_leed_platinum',
  'trend_20261222_1800_cold_supermoon_2026_closest',
  'trend_20261222_1800_wmo_el_nino_2027_peak',
  'trend_20261222_1800_predator_spyware_greece_trial'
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
    'tt_20261222_1800_credit_mutuel_arkea_cyber_heist',
    '2026-12-22:US:credit-mutuel-arkea-cyber-heist',
    'US',
    'credit-mutuel-arkea-cyber-heist',
    'artificial intelligence financial institution hacks',
    '网络安全',
    '200+',
    200,
    96,
    '[{"title":"French bank loses $235 million in massive cyberattack","url":"https://futurism.com/future-society/bank-loses-235-million-cyberattack","source":"Futurism","snippet":"Credit Mutuel Arkea suffers a massive cyberattack with estimated losses of around 220 million euros ($235 million)."},{"title":"French prosecutors put Credit Mutuel Arkea cyber heist at 220 million euros","url":"https://www.reuters.com/legal/government/nbull-french-prosecutors-put-credit-mutuel-arkea-cyber-heist-220-million-euros-2026-12-20/","source":"Reuters","snippet":"French prosecutors estimate damages from the cyber heist targeting Credit Mutuel Arkea at roughly 220 million euros."},{"title":"Hackers hit French bank in massive cyberattack","url":"https://www.yahoo.com/news/world/articles/hackers-hit-french-bank-massive-192113130.html","source":"Yahoo","snippet":"Global financial institutions heighten security scrutiny amid growing concerns over AI-assisted cyber intrusions."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_1800_credit_mutuel_arkea_cyber_heist',
    '2026-12-22T18:01:00.000Z',
    '2026-12-22T18:01:00.000Z',
    '2026-12-22T18:01:00.000Z'
  ),
  (
    'tt_20261222_1800_italy_probes_google_microsoft_subs',
    '2026-12-22:NL:italy-probes-google-microsoft-subs',
    'NL',
    'italy-probes-google-microsoft-subs',
    'xbox cloud gaming',
    '科技监管',
    '100+',
    100,
    92,
    '[{"title":"Italy probes Google and Microsoft over moving subscription goalposts","url":"https://www.theregister.com/saas/2026/12/22/italy-probes-google-and-microsoft-over-moving-subscription-goalposts/5318161","source":"The Register","snippet":"Italian regulators investigate Google and Microsoft over subscription tier changes affecting AI and cloud gaming perks."},{"title":"Xbox Game Pass could be in trouble as investigators look into limited Xbox Cloud Gaming hours","url":"https://www.notebookcheck.net/Xbox-Game-Pass-could-be-in-trouble-as-investigators-look-into-limited-Xbox-Cloud-Gaming-hours.1486325.0.html","source":"Notebookcheck","snippet":"Probe examines whether capping Xbox Cloud Gaming hours violates consumer transparency and fair-dealing rules."},{"title":"In Italy, an investigation has been launched against Microsoft over cloud gaming limits","url":"https://gameworldobserver.com/2026/12/22/in-italy-an-investigation-has-been-launched-against-microsoft-over-cloud-gaming-limits","source":"Game World Observer","snippet":"Italian antitrust and consumer authorities review Microsoft''s cloud gaming usage limits for paid subscribers."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_1800_italy_probes_google_microsoft_subs',
    '2026-12-22T18:02:00.000Z',
    '2026-12-22T18:02:00.000Z',
    '2026-12-22T18:02:00.000Z'
  ),
  (
    'tt_20261222_1800_vaudoise_insurance_ai_data_theft',
    '2026-12-22:CH:vaudoise-insurance-ai-data-theft',
    'CH',
    'vaudoise-insurance-ai-data-theft',
    'vol de données',
    'AI安全',
    '500+',
    500,
    95,
    '[{"title":"Cyberattaque: la Vaudoise Assurances victime d''un vol de donnees par IA","url":"https://www.lematin.ch/story/cyberattaque-la-vaudoise-assurances-victime-d-un-vol-de-donnees-par-ia-103690233","source":"Le Matin","snippet":"Swiss insurer Vaudoise Assurances confirms attackers used AI agents to automate theft of sensitive customer data."},{"title":"Vaudoise Assurances: donnees volees lors d''une cyberattaque","url":"https://www.24heures.ch/vaudoise-assurances-donnees-volees-lors-dune-cyberattaque-113568854242","source":"24 Heures","snippet":"Vaudoise issues anti-phishing alerts to policyholders following confirmation of the AI-assisted intrusion."},{"title":"Des donnees clients de la Vaudoise volees par des hackers","url":"https://www.blick.ch/fr/economie/finance-des-donnees-clients-de-la-vaudoise-volees-par-des-hackers/47hr6nl","source":"Blick","snippet":"Coverage of the Swiss insurance data breach and heightened phishing risk for affected customers."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_1800_vaudoise_insurance_ai_data_theft',
    '2026-12-22T18:03:00.000Z',
    '2026-12-22T18:03:00.000Z',
    '2026-12-22T18:03:00.000Z'
  ),
  (
    'tt_20261222_1800_unit42_agentic_offensive_defense',
    '2026-12-22:CH:unit42-agentic-offensive-defense',
    'CH',
    'unit42-agentic-offensive-defense',
    'hacker',
    '安全工程',
    '1000+',
    1000,
    96,
    '[{"title":"Defense Against Agentic Offensive Frameworks","url":"https://unit42.paloaltonetworks.com/defense-against-agentic-offensive-frameworks/","source":"Unit 42","snippet":"Palo Alto Networks Unit 42 dissects the automated AI intrusion lifecycle and outlines real-time blocking and telemetry detection strategies for SOC teams."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_1800_unit42_agentic_offensive_defense',
    '2026-12-22T18:04:00.000Z',
    '2026-12-22T18:04:00.000Z',
    '2026-12-22T18:04:00.000Z'
  ),
  (
    'tt_20261222_1800_moonshot_kimi_domestic_chips',
    '2026-12-22:AE:moonshot-kimi-domestic-chips',
    'AE',
    'moonshot-kimi-domestic-chips',
    'ذكاء اصطناعي',
    '人工智能',
    '100+',
    100,
    94,
    '[{"title":"China''s Moonshot unveils AI model built for homegrown chips","url":"https://arabic.euronews.com/2026/12/22/chinas-moonshot-unveils-ai-model-built-for-homegrown-chips","source":"Euronews","snippet":"Moonshot AI debuts lightweight multimodal model Kimi Flash optimized for domestic Chinese AI chips."},{"title":"Moonshot AI launches Kimi Flash for domestic compute ecosystem","url":"https://www.albayan.ae/economy/business/world-economy/1573702","source":"Al Bayan","snippet":"Report on Kimi Flash processing documents, images, and video in a unified context window amid tighter chip export rules."},{"title":"Kimi Flash multimodal model optimized for domestic hardware","url":"https://aitnews.com/2026/12/22/%D9%83%D9%8A%D9%85%D9%8A-%D9%81%D9%84%D8%A7%D8%B4-%D8%B1%D9%82%D8%A7%D9%82%D8%A7%D8%AA-%D9%87%D9%88%D8%A7%D9%88%D9%8A/","source":"AITNews","snippet":"Technical highlights of Moonshot AI''s hardware-aware adaptation for homegrown accelerators."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_1800_moonshot_kimi_domestic_chips',
    '2026-12-22T18:05:00.000Z',
    '2026-12-22T18:05:00.000Z',
    '2026-12-22T18:05:00.000Z'
  ),
  (
    'tt_20261222_1800_youtube_books_audiobooks_hub',
    '2026-12-22:ID:youtube-books-audiobooks-hub',
    'ID',
    'youtube-books-audiobooks-hub',
    'youtube.com',
    '内容平台',
    '100+',
    100,
    90,
    '[{"title":"A new chapter for books on YouTube","url":"https://blog.youtube/news-and-events/new-chapter-books-youtube/","source":"YouTube Official Blog","snippet":"YouTube launches youtube.com/books combining free audiobooks, creator book clubs, and author read-alongs."},{"title":"YouTube made a dedicated hub for free audiobooks and book content","url":"https://www.engadget.com/2342448/youtube-made-a-dedicated-hub-for-free-audiobooks-and-book-content/","source":"Engadget","snippet":"Overview of YouTube''s new dedicated destination for audiobooks and literary video programming."},{"title":"YouTube enters audiobook market to take on Spotify, Amazon","url":"https://www.bloomberg.com/news/articles/2026-12-10/youtube-enters-audiobook-market-to-take-on-spotify-amazon","source":"Bloomberg","snippet":"YouTube expands into audiobooks to challenge Spotify and Amazon Audible using its creator ecosystem."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_1800_youtube_books_audiobooks_hub',
    '2026-12-22T18:06:00.000Z',
    '2026-12-22T18:06:00.000Z',
    '2026-12-22T18:06:00.000Z'
  ),
  (
    'tt_20261222_1800_twitch_ceo_no_ai_slop',
    '2026-12-22:CZ:twitch-ceo-no-ai-slop',
    'CZ',
    'twitch-ceo-no-ai-slop',
    'twitch',
    '创作者经济',
    '1000+',
    1000,
    92,
    '[{"title":"Twitch''s next CEO says no to AI slop, yes to faster payouts","url":"https://theloadout.com/twitchs-next-ceo-says-no-to-ai-slop-yes-to-faster-payouts","source":"The Loadout","snippet":"Incoming Twitch CEO Stephen Gillett rejects low-quality AI slop, urges caution on AI moderation, and prioritizes small-creator discovery and faster payouts."},{"title":"Twitch''s incoming CEO Stephen Gillett joins World of Warcraft stream","url":"https://timesofindia.indiatimes.com/world/us-streamers/twitchs-incoming-ceo-stephen-gillett-learns-about-gifted-subscriptions-during-world-of-warcraft-stream-with-lacy/articleshow/136862944.cms","source":"The Times of India","snippet":"Coverage of Stephen Gillett''s public livestream appearance discussing creator monetization and community priorities."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_1800_twitch_ceo_no_ai_slop',
    '2026-12-22T18:07:00.000Z',
    '2026-12-22T18:07:00.000Z',
    '2026-12-22T18:07:00.000Z'
  ),
  (
    'tt_20261222_1800_nasa_commercial_lunar_command',
    '2026-12-22:CZ:nasa-commercial-lunar-command',
    'CZ',
    'nasa-commercial-lunar-command',
    'nasa',
    '商业航天',
    '100+',
    100,
    91,
    '[{"title":"Private companies will land astronauts on the Moon, but who''s calling the shots?","url":"https://arstechnica.com/space/2026/12/private-companies-will-land-astronauts-on-the-moon-but-whos-calling-the-shots/","source":"Ars Technica","snippet":"Analysis of NASA''s updated lunar governance ensuring the agency retains command and control over commercial crewed landings."},{"title":"NASA updates exploration architecture to align with space policy","url":"https://www.nasa.gov/general/nasa-updates-exploration-architecture-to-align-with-space-policy/","source":"NASA","snippet":"Official NASA release detailing updated lunar exploration architecture and mission authority."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_1800_nasa_commercial_lunar_command',
    '2026-12-22T18:08:00.000Z',
    '2026-12-22T18:08:00.000Z',
    '2026-12-22T18:08:00.000Z'
  ),
  (
    'tt_20261222_1800_gta6_pregnancy_test_esp32',
    '2026-12-22:DK:gta6-pregnancy-test-esp32',
    'DK',
    'gta6-pregnancy-test-esp32',
    'grand theft auto vi',
    '极客硬件',
    '100+',
    100,
    91,
    '[{"title":"Modder plays GTA 6 on a pregnancy test","url":"https://beebom.com/modder-plays-gta-6-on-pregnancy-test/","source":"Beebom","snippet":"Hardware modder fits an ESP32-S3 and micro OLED inside a Clearblue digital pregnancy test to stream GTA 6 from Xbox Series X at 12 fps."},{"title":"Someone streamed GTA 6 to a pregnancy test — it worked, barely","url":"https://www.gadgetreview.com/someone-streamed-gta-6-to-a-pregnancy-test-it-worked-barely","source":"Gadget Review","snippet":"Breakdown of the custom streaming firmware and embedded display hack behind the viral GTA 6 mod."},{"title":"GTA VI on a pregnancy test: yes, it actually worked","url":"https://unboxholics.com/en/news/gaming/141171-gta-vi-on-a-pregnancy-test-yes-it-actually-worked","source":"Unboxholics","snippet":"Report on the viral embedded hardware stunt showcasing playable GTA 6 streaming on a modified pregnancy test."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_1800_gta6_pregnancy_test_esp32',
    '2026-12-22T18:09:00.000Z',
    '2026-12-22T18:09:00.000Z',
    '2026-12-22T18:09:00.000Z'
  ),
  (
    'tt_20261222_1800_volvo_ex50_chinese_tech',
    '2026-12-22:SE:volvo-ex50-chinese-tech',
    'SE',
    'volvo-ex50-chinese-tech',
    'volvo ex50',
    '智能汽车',
    '100+',
    100,
    89,
    '[{"title":"Volvochefen bekraftar nya EX50 och mer kinesisk teknik","url":"https://www.vibilagare.se/nyheter/volvochefen-bekraftar-nya-ex50-och-mer-kinesisk-teknik","source":"Vi Bilägare","snippet":"Volvo Cars CEO confirms the upcoming volume EV EX50 and deeper platform and Chinese EV tech sharing within Geely Group."},{"title":"Volvo bekraftar nya elbilen EX50 kommer nasta ar","url":"https://alltomelbil.se/volvo-bekraftar-nya-elbilen-ex50-kommer-nasta-ar/","source":"Allt om Elbil","snippet":"Volvo confirms next-year launch of its mainstream EX50 electric model to cut duplicate R&D costs."},{"title":"Volvo Cars bekraftar: da kommer volymmodellen EX50","url":"https://elbilen.se/nyheter/volvo-cars-bekraftar-da-kommer-volymmodellen-ex50/","source":"Elbilen","snippet":"Coverage of Volvo''s timeline and platform sharing strategy for the EX50."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_1800_volvo_ex50_chinese_tech',
    '2026-12-22T18:10:00.000Z',
    '2026-12-22T18:10:00.000Z',
    '2026-12-22T18:10:00.000Z'
  ),
  (
    'tt_20261222_1800_kia_brazil_plant_china_ev_rivalry',
    '2026-12-22:KR:kia-brazil-plant-china-ev-rivalry',
    'KR',
    'kia-brazil-plant-china-ev-rivalry',
    '자동차',
    '全球制造',
    '2000+',
    2000,
    92,
    '[{"title":"기아, 브라질 첫 현지 공장 건설 추진 및 30년 세금 분쟁 해소","url":"https://www.hankyung.com/article/2026122262161","source":"韩国经济","snippet":"Kia moves to build its first local manufacturing plant in Brazil while resolving a 30-year tax dispute amid rapid Chinese EV expansion."},{"title":"중국 전기차 유럽·남미 공세 속 현대차·기아 현지화 전략 가속","url":"https://www.khan.co.kr/article/202612221533001","source":"京乡新闻","snippet":"Analysis of Hyundai and Kia''s localization push as BYD, Chery, and SAIC gain ground in Europe and Latin America."},{"title":"글로벌 전기차 격전지 남미, 완성차 현지 생산 경쟁 본격화","url":"https://it.chosun.com/news/articleView.html?idxno=3000000003866","source":"IT Chosun","snippet":"Report on intensifying EV manufacturing competition across Latin American markets."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_1800_kia_brazil_plant_china_ev_rivalry',
    '2026-12-22T18:11:00.000Z',
    '2026-12-22T18:11:00.000Z',
    '2026-12-22T18:11:00.000Z'
  ),
  (
    'tt_20261222_1800_stellantis_2027_price_hike_ai',
    '2026-12-22:SK:stellantis-2027-price-hike-ai',
    'SK',
    'stellantis-2027-price-hike-ai',
    'stellantis',
    '汽车供应链',
    '200+',
    200,
    90,
    '[{"title":"Stellantis set to raise prices across its entire lineup in 2027","url":"https://www.jalopnik.com/2354013/stellantis-raise-prices-entire-lineup-2027/","source":"Jalopnik","snippet":"Stellantis plans lineup-wide vehicle price increases in 2027 amid rising component and manufacturing costs."},{"title":"AI demand may make new Jeeps and Rams more expensive in the US","url":"https://www.autoblog.com/news/ai-demand-may-make-new-jeeps-and-rams-more-expensive-in-the-us","source":"Autoblog","snippet":"Industry analysts note surging AI data center demand is squeezing memory and automotive-grade electronics supply."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_1800_stellantis_2027_price_hike_ai',
    '2026-12-22T18:12:00.000Z',
    '2026-12-22T18:12:00.000Z',
    '2026-12-22T18:12:00.000Z'
  ),
  (
    'tt_20261222_1800_colombia_ev_19pct_vat_tax',
    '2026-12-22:CO:colombia-ev-19pct-vat-tax',
    'CO',
    'colombia-ev-19pct-vat-tax',
    'vehículo',
    '新能源政策',
    '100+',
    100,
    87,
    '[{"title":"Carros electricos pagaran IVA y motos y patinetas electricas se salvan","url":"https://www.elcolombiano.com/negocios/carros-electricos-pagaran-iva-y-motos-patinetas-electricas-se-salvan-JD45136834","source":"El Colombiano","snippet":"Colombia''s tax reform conciliation bill proposes a 19% VAT on electric passenger cars while exempting e-motorcycles and e-scooters."},{"title":"Organizaciones advierten que reforma tributaria podria encarecer la energia solar y afectar la transicion energetica","url":"https://www.eltiempo.com/vida/medio-ambiente/organizaciones-advierten-que-reforma-tributaria-del-gobierno-de-la-espriella-podria-encarecer-la-energia-solar-y-afectar-la-transicion-energetica-3611033","source":"El Tiempo","snippet":"Clean energy and environmental groups warn tax provisions could raise solar installation costs and slow Latin America''s energy transition."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_1800_colombia_ev_19pct_vat_tax',
    '2026-12-22T18:13:00.000Z',
    '2026-12-22T18:13:00.000Z',
    '2026-12-22T18:13:00.000Z'
  ),
  (
    'tt_20261222_1800_taiwan_korea_foreign_outflow_tech_rally',
    '2026-12-22:TW:taiwan-korea-foreign-outflow-tech-rally',
    'TW',
    'taiwan-korea-foreign-outflow-tech-rally',
    '股市',
    '科技财经',
    '1000+',
    1000,
    93,
    '[{"title":"外資今年賣超台韓逾千億美元，台股憑 AI 供應鏈仍大漲逾三成","url":"https://newtalk.tw/news/view/2026-12-21/1078121","source":"Newtalk新闻","snippet":"Despite over $100B in foreign outflows from Taiwan and South Korea equities, Taiwan''s AI server and foundry supply chain drove a 30%+ annual gain and 4.41% weekly surge."},{"title":"反 AI 交易升溫！印度股市連 9 週吸金，亞洲資金呈兩極分化","url":"https://today.line.me/tw/v3/article/Kwvykg0","source":"LINE TODAY","snippet":"Anti-AI diversification flows push Indian equities to nine consecutive weeks of inflows alongside Taiwan''s tech rally."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_1800_taiwan_korea_foreign_outflow_tech_rally',
    '2026-12-22T18:14:00.000Z',
    '2026-12-22T18:14:00.000Z',
    '2026-12-22T18:14:00.000Z'
  ),
  (
    'tt_20261222_1800_france_ai_anti_drunk_driving',
    '2026-12-22:FR:france-ai-anti-drunk-driving',
    'FR',
    'france-ai-anti-drunk-driving',
    'theo curin',
    'AI应用',
    '200+',
    200,
    89,
    '[{"title":"Une IA developpee pour s''entrainer a convaincre ses proches alcoolises de ne pas prendre la route","url":"https://www.tf1.fr/lci/la-matinale-618/videos/il-faut-contrecarrer-tous-ses-arguments-une-ia-developpee-pour-sentrainer-a-convaincre-ses-proches-alcoolises-de-ne-pas-prendre-la-route-pendant-les-fetes_xt-20261222-8784.html","source":"TF1+","snippet":"French startup Engramm launches a holiday conversational AI simulator that role-plays stubborn drunk friends so users can practice intervening."},{"title":"Comment retenir un proche qui a trop bu: une intelligence artificielle vous aide a trouver les bons mots","url":"https://www.franceinfo.fr/internet/intelligence-artificielle/comment-retenir-un-proche-qui-a-trop-bu-une-intelligence-artificielle-vous-aide-a-trouver-les-bons-mots_8338649.html","source":"franceinfo","snippet":"Feature on how LLMs are being applied to public safety awareness and real-world persuasive rehearsal."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_1800_france_ai_anti_drunk_driving',
    '2026-12-22T18:15:00.000Z',
    '2026-12-22T18:15:00.000Z',
    '2026-12-22T18:15:00.000Z'
  ),
  (
    'tt_20261222_1800_eu_infringement_germany_heating_law',
    '2026-12-22:DE:eu-infringement-germany-heating-law',
    'DE',
    'eu-infringement-germany-heating-law',
    'eu heizungsgesetz',
    '能源转型',
    '1000+',
    1000,
    91,
    '[{"title":"Aerger fuer neues Heizungsgesetz in Bruessel: EU leitet nun Verfahren ein","url":"https://www.t-online.de/finanzen/energie/id_101587086/aerger-fuer-neues-heizungsgesetz-in-bruessel-eu-leitet-nun-verfahren-ein.html","source":"T-Online","snippet":"European Commission initiates formal infringement proceedings over Germany''s revised building heating law weakening heat-pump mandates."},{"title":"Bruessel droht Deutschland mit Klage: Was das fuer Ihre Gasheizung bedeutet","url":"https://www.berliner-zeitung.de/article/bruessel-droht-deutschland-mit-klage-was-das-fuer-ihre-gasheizung-bedeutet-10728838","source":"Berliner Zeitung","snippet":"Analysis of policy uncertainty facing German gas-heating households and the green building supply chain."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_1800_eu_infringement_germany_heating_law',
    '2026-12-22T18:16:00.000Z',
    '2026-12-22T18:16:00.000Z',
    '2026-12-22T18:16:00.000Z'
  ),
  (
    'tt_20261222_1800_aramco_stadium_leed_platinum',
    '2026-12-22:MY:aramco-stadium-leed-platinum',
    'MY',
    'aramco-stadium-leed-platinum',
    'stadium',
    '绿色工程',
    '200+',
    200,
    88,
    '[{"title":"Aramco Stadium secures LEED Platinum sustainability certification","url":"https://www.infrastructure-now.co.uk/article/513401/aramco-stadium-secures-leed-platinum-sustainability-certification","source":"Trending Now Infrastructure","snippet":"Saudi Arabia''s 47,000-seat vortex-inspired Aramco Stadium achieves LEED Platinum with 84 points via smart cooling and microclimate engineering."},{"title":"Saudi Arabia speeding up 2034 World Cup preparations with huge investment","url":"https://www.goal.com/en/news/spanish-newspaper-saudi-arabia-speeding-up-2034-world-cup-preparations-with-huge-investment/blt1ba1be2283b6b9b6","source":"Goal.com","snippet":"Report on Saudi Arabia''s accelerated stadium and sustainable infrastructure rollout ahead of the 2034 World Cup."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_1800_aramco_stadium_leed_platinum',
    '2026-12-22T18:17:00.000Z',
    '2026-12-22T18:17:00.000Z',
    '2026-12-22T18:17:00.000Z'
  ),
  (
    'tt_20261222_1800_cold_supermoon_2026_closest',
    '2026-12-22:NZ:cold-supermoon-2026-closest',
    'NZ',
    'cold-supermoon-2026-closest',
    'full moon nz',
    '天文科学',
    '100+',
    100,
    86,
    '[{"title":"Supermoon: The year''s biggest, brightest full moon lights up NZ before Christmas","url":"https://www.nzherald.co.nz/nz/supermoon-the-years-biggest-brightest-full-moon-lights-up-nz-before-christmas/BT2MXAUBGVELPLENDY4CFKBS5U/","source":"NZ Herald","snippet":"2026''s biggest and brightest Cold Supermoon arrives on Christmas Eve at roughly 356,740 km perigee."},{"title":"Rare cold supermoon brings closest full moon since 2018 on Christmas Eve","url":"https://www.stuff.co.nz/nz-news/361073934/rare-cold-supermoon-brings-closest-full-moon-2018-christmas-eve","source":"Stuff","snippet":"The Christmas Eve supermoon marks the closest lunar approach to Earth since January 2018."},{"title":"How to see the supermoon this Christmas","url":"https://www.rnz.co.nz/news/science-and-technology/3314410/how-to-see-the-supermoon-this-christmas","source":"RNZ","snippet":"Viewing and astrophotography guide for observing the December 2026 Cold Supermoon and spring tides."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_1800_cold_supermoon_2026_closest',
    '2026-12-22T18:18:00.000Z',
    '2026-12-22T18:18:00.000Z',
    '2026-12-22T18:18:00.000Z'
  ),
  (
    'tt_20261222_1800_wmo_el_nino_2027_peak',
    '2026-12-22:BR:wmo-el-nino-2027-peak',
    'BR',
    'wmo-el-nino-2027-peak',
    'calor excessivo',
    '气候科技',
    '1000+',
    1000,
    92,
    '[{"title":"El Nino deve atingir pico em janeiro, mas efeitos vao continuar ao longo de 2027, preve OMM","url":"https://g1.globo.com/meio-ambiente/noticia/2026/12/22/el-nino-deve-atingir-pico-em-janeiro-mas-efeitos-vao-continuar-ao-longo-de-2027-preve-omm.ghtml","source":"G1","snippet":"WMO forecasts the current El Nino to peak in January 2027 with impacts lasting all year and potential to rank among the strongest on record."},{"title":"INMET divulga prognostico climatico para o verao","url":"https://portal.inmet.gov.br/noticias/ver%C3%A3o","source":"INMET","snippet":"Brazil''s national meteorology institute warns of elevated heatwave, drought, and heavy rainfall risks stressing regional grids."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_1800_wmo_el_nino_2027_peak',
    '2026-12-22T18:19:00.000Z',
    '2026-12-22T18:19:00.000Z',
    '2026-12-22T18:19:00.000Z'
  ),
  (
    'tt_20261222_1800_predator_spyware_greece_trial',
    '2026-12-22:GR:predator-spyware-greece-trial',
    'GR',
    'predator-spyware-greece-trial',
    'θανάσησ κουκάκησ',
    '隐私安全',
    '200+',
    200,
    93,
    '[{"title":"Koukakis: Predator operated with all the characteristics of an extortion mechanism","url":"https://www.efsyn.gr/ellada/1536047/koykakis-to-predator-leitoyrgise-me-ola-ta-haraktiristika-poy-tha-eihe-enas-mihanismos-ekviasis/","source":"EFSYN","snippet":"Investigative journalist Thanassis Koukakis testifies in Greece''s Predator spyware trial on the commercial zero-click tool''s surveillance and extortion capabilities."},{"title":"Koukakis on wiretapping trial: 59 new witnesses and Intellexa documents in focus","url":"https://www.koutipandoras.gr/article/koukakis-gia-ypoklopes-kathartiki-imera-meta-apo-tessera-chronia-ston-zofo-sto-epikentro-oi-59-neoi-martyres-kai-ta-engrafa-tis-intellexa/","source":"To Kouti tis Pandoras","snippet":"Key testimony and Intellexa documents reignite European debate over regulating commercial mobile zero-day surveillance supply chains."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_1800_predator_spyware_greece_trial',
    '2026-12-22T18:20:00.000Z',
    '2026-12-22T18:20:00.000Z',
    '2026-12-22T18:20:00.000Z'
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
