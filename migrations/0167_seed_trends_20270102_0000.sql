-- Idempotent seed migration for 2027-01-02 00:00 UTC batch of 20 AI-polished Chinese trend posts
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
    'trend_20270102_0000_ai_graveyard_projects_startups_didnt_make_it',
    'official_trends',
    'AI 行业“墓地”年度盘点：复盘 2026 年退场、延期或未达预期的 AI 项目与初创公司'
      || char(10) || char(10)
      || '据 TechCrunch 年终盘点报道，2026 年人工智能浪潮在催生巨额融资的同时，也留下了大批未能兑现预期的项目与退场初创公司。这份持续更新的“AI 墓地”清单既包括苹果屡次跳票、落地进度不及预期的 Siri AI 升级，也涵盖了 OpenAI 争议不断的“超级应用”探索，以及一批因推理成本高企与留存断崖而悄然关停的消费级与工具型 AI 初创产品。'
      || char(10) || char(10)
      || '深度观察：复盘这份退场名单，最核心的教训在于“Demo 惊艳”与“规模化留存”之间横亘着巨大的工程与商业鸿沟。许多 AI 应用在发布周凭借一段精心编排的视频就能引爆社媒，但一旦进入真实工作流，长尾场景幻觉、延迟抖动以及缺乏工作流闭环的问题便迅速暴露，导致次月留存跌破及格线。更致命的是单位算力经济性（Unit Economics）倒挂：与传统 SaaS 边际成本趋近于零不同，重度调用前沿大模型的产品越是活跃，Token 账单越高，如果无法通过模型路由分层、语义缓存和垂直场景提价形成正毛利，用户增长反而会加速现金流枯竭。'
      || char(10) || char(10)
      || '讨论引导：过去一年里，有哪些曾经让你眼前一亮、最后却彻底吃灰或关停的 AI 产品？你觉得一款 AI 应用能留住用户的最关键门槛是什么？'
      || char(10) || char(10)
      || '#人工智能 #AI应用 #苹果 #OpenAI'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- TechCrunch: https://techcrunch.com/2026/12/31/the-ai-graveyard-a-running-list-of-projects-and-startups-that-didnt-make-it/',
    'https://techcrunch.com/wp-content/uploads/2019/12/GettyImages-95927766-1.jpg?resize=1200,797',
    '[{"url":"https://techcrunch.com/wp-content/uploads/2019/12/GettyImages-95927766-1.jpg?resize=1200,797","alt":"2026 年退场、延期或未达预期的 AI 项目与初创公司年度复盘概念配图"}]',
    '["人工智能","AI应用","苹果","OpenAI"]',
    'zh',
    0,
    0,
    '2027-01-02T00:01:00.000Z',
    '2027-01-02T00:01:00.000Z'
  ),
  (
    'trend_20270102_0000_worst_hacks_breaches_cyberattacks_of_2026',
    'official_trends',
    '2026 年度最严重网络攻击与数据泄露盘点：联邦机构失陷与关键基础设施警报频发'
      || char(10) || char(10)
      || '据 TechCrunch 安全频道年度回顾报道，2026 年全球网络空间高危事件频发，多起极具破坏力的入侵与数据泄露事件波及大规模政务数据库、头部零售巨头业务系统以及关键基础设施和联邦机构。攻击手法呈现出高度组织化与隐蔽化特征，从身份凭证窃取到第三方供应链渗透，令传统边界防线屡屡承压。'
      || char(10) || char(10)
      || '深度观察：纵观 2026 年的重大失陷案例，绝大多数攻击并非依靠昂贵的零日漏洞正面强攻，而是利用被盗的长期有效 API Token、配置疏漏的云身份权限以及第三方外包商的信任通道“合法登录”内网，再借助活体寄生（Living-off-the-Land）工具完成静默横向移动。这暴露出许多政企在推行零信任架构时的实战落差：口头上完成了网关替换，但东西向微隔离、短生命周期凭据签发以及异常会话的自动化熔断依然流于形式。未来安全建设的胜负手，在于能否将“默认已失陷（Assume Breach）”真正落实到分钟级检测与自动隔离的应急演练中。'
      || char(10) || char(10)
      || '讨论引导：在 2026 年频发的大型数据泄露事件中，你认为最难补齐的短板是第三方供应链管控、内部权限收敛，还是员工日常安全习惯？'
      || char(10) || char(10)
      || '#网络安全 #数据泄露 #基础设施 #应急响应'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- TechCrunch: https://techcrunch.com/2026/12/30/the-worst-hacks-breaches-and-cyberattacks-of-2026/',
    'https://techcrunch.com/wp-content/uploads/2026/12/woolworths-cyberattack-2310433944.jpg?resize=1200,712',
    '[{"url":"https://techcrunch.com/wp-content/uploads/2026/12/woolworths-cyberattack-2310433944.jpg?resize=1200,712","alt":"2026 年度最严重网络攻击与数据泄露事件年度盘点新闻配图"}]',
    '["网络安全","数据泄露","基础设施","应急响应"]',
    'zh',
    0,
    0,
    '2027-01-02T00:02:00.000Z',
    '2027-01-02T00:02:00.000Z'
  ),
  (
    'trend_20270102_0000_geothermal_power_reshaping_grid_2027',
    'official_trends',
    '地热发电技术 2026 年取得实质突破，2027 年有望成为重塑全天候清洁电网的新基荷'
      || char(10) || char(10)
      || '据 TechCrunch 气候科技频道报道，得益于油气行业迁移而来的深层定向钻井工艺与增强型地热系统（EGS）在 2026 年取得实质性工程突破，下一代地热发电正走出小众示范阶段。随着多个商业化项目推进并网，地热能有望在 2027 年起为高负荷 AI 数据中心与区域电网提供 24/7 全天候稳定零碳基荷电力。'
      || char(10) || char(10)
      || '深度观察：在风光发电渗透率快速提升的当下，电网真正的痛点早已不是“中午发不出电”，而是缺乏不受气象波动影响的可靠清洁基荷与跨日调峰能力。相比“光伏/风电 + 超大规模长时储能”的高昂系统平准化成本，增强型地热系统一旦通过水力压裂与闭环换热突破传统地热资源带限制，就能以极小的占地面积提供 90% 以上容量因子的连续出力，且具备灵活压降功率参与电网调频的潜力。对于急需快速兑现零碳承诺又等不起十年核电建设周期的云计算巨头而言，地热正成为兼具选址弹性与交付速度的黄金能源拼图。'
      || char(10) || char(10)
      || '讨论引导：面对 AI 算力爆发带来的全天候清洁电力缺口，你更看好增强型地热、小型模块化核电（SMR），还是风光配超大储能的组合路线？'
      || char(10) || char(10)
      || '#绿色能源 #能源电网 #气候科技 #电网韧性'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- TechCrunch: https://techcrunch.com/2026/12/30/geothermal-promises-to-start-reshaping-the-grid-in-2027/',
    'https://techcrunch.com/wp-content/uploads/2026/11/mazama-project-athena-rig-sunset.jpeg?resize=1200,675',
    '[{"url":"https://techcrunch.com/wp-content/uploads/2026/11/mazama-project-athena-rig-sunset.jpeg?resize=1200,675","alt":"增强型地热发电深层钻井项目现场夕阳实景配图"}]',
    '["绿色能源","能源电网","气候科技","电网韧性"]',
    'zh',
    0,
    0,
    '2027-01-02T00:03:00.000Z',
    '2027-01-02T00:03:00.000Z'
  ),
  (
    'trend_20270102_0000_google_antigravity_2027_gemini_quota_reset',
    'official_trends',
    'Google Antigravity 迎来 2027 新年 Gemini 配额重置，开发者智能体工作流热度延续'
      || char(10) || char(10)
      || '据 9to5Google 报道，继圣诞平安夜放宽限额之后，谷歌旗下智能体开发平台 Google Antigravity 在 2027 年元旦再次面向用户推送了 Gemini 模型使用配额重置福利。此次新年重置迅速点燃了开发者社区的体验热情，也让多步自主编码与自动化任务编排工作流在假期保持高活跃度。'
      || char(10) || char(10)
      || '深度观察：高频次的配额重置与弹性限流策略，本质上反映了 AI 编程平台正在探索“算力峰谷调度”与“开发者习惯养成”之间的最优平衡。自主编码智能体（Coding Agent）单次任务动辄消耗数十万级输入上下文与多轮工具调用 Token，节假日期间企业级 API 生产负载回落，恰好为云厂商释放闲置 TPU/GPU 推理集群、回馈个人开发者提供了天然窗口。从工程演进角度看，未来 AI 编程平台的竞争力不仅取决于底层模型上限，更取决于前缀上下文缓存（Prompt Caching）命中率、增量 Diff 传输效率以及按任务复杂度自动切换快慢模型的动态路由成本控制。'
      || char(10) || char(10)
      || '讨论引导：在日常使用 AI 编程智能体时，你最容易被哪类限制卡脖子——是高频任务的配额上限、长上下文响应速度，还是复杂仓库的修改准确率？'
      || char(10) || char(10)
      || '#Google #AIAgent #AI编程 #AI应用'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- 9to5Google: https://9to5google.com/2027/01/01/google-antigravity-2027-quota-reset/',
    'https://9to5google.com/wp-content/uploads/sites/4/2026/09/Googlebook-Antigravity-Macro.jpg?quality=82&strip=all&resize=1200,628',
    '[{"url":"https://9to5google.com/wp-content/uploads/sites/4/2026/09/Googlebook-Antigravity-Macro.jpg?quality=82&strip=all&resize=1200,628","alt":"Google Antigravity 2027 新年 Gemini 模型配额重置新闻配图"}]',
    '["Google","AIAgent","AI编程","AI应用"]',
    'zh',
    0,
    0,
    '2027-01-02T00:04:00.000Z',
    '2027-01-02T00:04:00.000Z'
  ),
  (
    'trend_20270102_0000_gmail_android_material_3_expressive_settings_redesign',
    'official_trends',
    'Android 版 Gmail 推送 Material 3 Expressive 设置界面大改版，提升高频配置效率'
      || char(10) || char(10)
      || '据 9to5Google 报道，谷歌正面向 Android 版 Gmail 逐步推送基于 Material 3 Expressive 设计语言的设置页面重构。新版界面摒弃了延续多年的扁平纯文本长列表，引入更具视觉呼吸感的圆角卡片分组、清晰层级对比与触控反馈，显著降低了用户在多账号与深层偏好项中查找配置的摩擦成本。'
      || char(10) || char(10)
      || '深度观察：对于像 Gmail 这样拥有数十亿月活、历经十余年功能堆叠的国民级成熟应用，设置页往往是最容易演变为“信息垃圾场”的角落。超大规模产品进行设计系统迁移时，真正的难点从来不是换一套圆角和配色，而是如何在不破坏老用户肌肉记忆与无障碍读屏兼容性的前提下，完成信息架构（IA）的重新归类与服务端 Feature Flag 渐进式灰度。通过将高频开关上浮、低频高级项归组为独立容器，再辅以组件化 Token 体系隔离主题变更，团队既能收拢历史 UI 债，也能为后续折叠屏与平板大屏自适应打下一致的交互底座。'
      || char(10) || char(10)
      || '讨论引导：对于日常高频使用的邮件或办公类 App，你更欢迎 Material 3 Expressive 这类更具现代卡片层次的改版，还是希望设置界面尽量保持经典不变？'
      || char(10) || char(10)
      || '#Google #产品设计 #智能手机 #消费数码'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- 9to5Google: https://9to5google.com/2026/12/30/gmail-settings-redesign-android/',
    'https://9to5google.com/wp-content/uploads/sites/4/2026/05/gmail-1.jpg?quality=82&strip=all&resize=1200,628',
    '[{"url":"https://9to5google.com/wp-content/uploads/sites/4/2026/05/gmail-1.jpg?quality=82&strip=all&resize=1200,628","alt":"Android 版 Gmail 推送 Material 3 Expressive 设置界面改版配图"}]',
    '["Google","产品设计","智能手机","消费数码"]',
    'zh',
    0,
    0,
    '2027-01-02T00:05:00.000Z',
    '2027-01-02T00:05:00.000Z'
  ),
  (
    'trend_20270102_0000_samsung_galaxy_s28_ultra_major_telephoto_upgrade',
    'official_trends',
    '爆料称三星 Galaxy S28 Ultra 将迎来“重大”长焦镜头升级，扭转连续两代影像妥协'
      || char(10) || char(10)
      || '据 9to5Google 援引供应链最新爆料报道，在经历连续两代 Ultra 旗舰长焦规格趋于保守甚至引发用户“挤牙膏”争议之后，三星计划在下一代 Galaxy S28 Ultra 上带来一次“重大”的长焦影像模组升级，重点强化远摄传感器底面积与高倍率变焦下的进光表现。'
      || char(10) || char(10)
      || '深度观察：旗舰智能手机的影像军备竞赛早已进入“物理极限与机身厚度博弈”的深水区。在 8 至 9 毫米的纤薄机身内，想要同时塞入大底长焦传感器、大光圈镜头组与长焦微距对焦行程，传统直立模组早已无解，必须依赖潜望式折射光路、W 型多重反射棱镜以及超高像素传感器内裁切（In-Sensor Zoom）的协同设计。与此同时，纯硬件堆料如果没有匹配新一代 ISP 管线与端侧多帧语义降噪算法，暗光长焦依然容易出现涂抹与紫边；三星若想在 Ultra 阵营重新夺回远摄标杆口碑，光学堆叠与计算摄影必须同步跃迁。'
      || char(10) || char(10)
      || '讨论引导：选购顶级影像旗舰手机时，你最看重的是高倍率潜望长焦的远摄清晰度、主摄的夜景宽容度，还是机身轻薄与镜头凸起控制？'
      || char(10) || char(10)
      || '#三星 #智能手机 #消费电子 #硬科技'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- 9to5Google: https://9to5google.com/2026/12/30/samsung-galaxy-s28-ultra-gets-a-major-telephoto-camera-upgrade-report/',
    'https://9to5google.com/wp-content/uploads/sites/4/2026/03/S26-Ultra-camera.jpg?quality=82&strip=all&resize=1200,628',
    '[{"url":"https://9to5google.com/wp-content/uploads/sites/4/2026/03/S26-Ultra-camera.jpg?quality=82&strip=all&resize=1200,628","alt":"三星 Galaxy Ultra 系列旗舰手机后置多摄与潜望长焦模组特写配图"}]',
    '["三星","智能手机","消费电子","硬科技"]',
    'zh',
    0,
    0,
    '2027-01-02T00:06:00.000Z',
    '2027-01-02T00:06:00.000Z'
  ),
  (
    'trend_20270102_0000_google_android_12_quantum_ai_era_security_updates',
    'official_trends',
    '谷歌将安全加固补丁下探至 Android 12 旧设备，提前应对 AI 与后量子时代安全挑战'
      || char(10) || char(10)
      || '据 9to5Google 报道，面对 AI 驱动型自动化攻击激增以及“先窃取、后解密”的后量子密码威胁逼近，谷歌宣布进一步扩大底层安全加固覆盖范围，通过独立于整机大版本升级的模块化更新机制，将新一代加密与防护能力下探推送至最低 Android 12 的海量存量旧设备。'
      || char(10) || char(10)
      || '深度观察：长期以来，Android 生态最棘手的安全顽疾并非内核本身缺乏设计，而是芯片商、OEM 手机厂商与运营商多层适配导致的碎片化延迟——大量上市三四年以上的旧机型早已停止系统大版本维护，却仍在金融支付与日常通信中高频服役。谷歌持续打磨的 Project Mainline 模块化系统组件架构（以 APEX/APK 形态经由 Google Play 系统更新直达底层加密库、媒体编解码与证书管理模块），本质上是把操作系统核心安全面与硬件抽象层解耦。这种绕开 OEM 碎片化瓶颈的“手术刀式热更新”能力，正是数十亿存量终端平稳过渡到后量子密码算法的关键底座。'
      || char(10) || char(10)
      || '讨论引导：对于仍在日常使用的三四年前旧款 Android 手机，你认为官方持续推送底层安全与加密补丁，能在多大程度上延长你的换机周期？'
      || char(10) || char(10)
      || '#Google #网络安全 #后量子密码 #智能手机'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- 9to5Google: https://9to5google.com/2026/12/30/android-quantum-era-security-updates/',
    'https://9to5google.com/wp-content/uploads/sites/4/2026/03/android-figures-mwc-2026-5.jpg?quality=82&strip=all&resize=1200,628',
    '[{"url":"https://9to5google.com/wp-content/uploads/sites/4/2026/03/android-figures-mwc-2026-5.jpg?quality=82&strip=all&resize=1200,628","alt":"谷歌将 AI 与后量子时代安全加固补丁下探至 Android 12 旧设备新闻配图"}]',
    '["Google","网络安全","后量子密码","智能手机"]',
    'zh',
    0,
    0,
    '2027-01-02T00:07:00.000Z',
    '2027-01-02T00:07:00.000Z'
  ),
  (
    'trend_20270102_0000_california_storms_el_nino_postpone_rose_parade',
    'official_trends',
    '厄尔尼诺叠加异常风暴系统迫使加州玫瑰花车游行延期，极端天气考验城市防灾韧性'
      || char(10) || char(10)
      || '据 The Verge 报道，受强厄尔尼诺气候背景与异常大气河流（Atmospheric River）风暴系统叠加影响，美国南加州在新年之际遭遇罕见强降水与局部山洪风险，迫使延续逾百年的帕萨迪纳玫瑰花车游行罕见延期。极端气象事件再次将城市基础设施抗灾能力与大型活动安全预警推上风口浪尖。'
      || char(10) || char(10)
      || '深度观察：过去大型城市庆典与市政调度往往依赖历史同期气候均值来做经验预案，但在气候异常频发的当下，“百年一遇”的短时强降雨正迅速常态化。要在数十万观众集结前及时触发活动熔断决策、同时兼顾交通疏散与排涝蓄水，极其依赖高时空分辨率的数值天气预报与新一代 AI 气象大模型（如集合预报加速引擎）的融合应用——它们能将强降水落区与径流洪峰的预警窗口大幅提前，为市政泵站预排空、电力抢修队前置布防和公众多渠道分流争取宝贵的数小时决策红利。'
      || char(10) || char(10)
      || '讨论引导：面对越来越频繁的极端暴雨与反常气候，你认为城市管理方在大型公共活动面前，应该更果断地执行提前熔断延期，还是优先投入硬件防灾改造？'
      || char(10) || char(10)
      || '#极端天气 #气候科技 #应急响应 #公共安全'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- The Verge: https://www.theverge.com/news/1063877/california-storms-el-nino-rose-parade-new-year',
    'https://platform.theverge.com/wp-content/uploads/sites/2/2026/12/gettyimages-2311456333.jpg?quality=90&strip=all&crop=0%2C10.736894961026%2C100%2C78.526210077947&w=1200',
    '[{"url":"https://platform.theverge.com/wp-content/uploads/sites/2/2026/12/gettyimages-2311456333.jpg?quality=90&strip=all&crop=0%2C10.736894961026%2C100%2C78.526210077947&w=1200","alt":"厄尔尼诺叠加异常风暴系统迫使美国加州玫瑰花车游行延期现场配图"}]',
    '["极端天气","气候科技","应急响应","公共安全"]',
    'zh',
    0,
    0,
    '2027-01-02T00:08:00.000Z',
    '2027-01-02T00:08:00.000Z'
  ),
  (
    'trend_20270102_0000_apple_stock_closes_2026_up_24_longest_streak',
    'official_trends',
    '苹果 2026 年股价收涨 24%，领跑同类科技巨头并延续 2014 年以来最长年度连涨纪录'
      || char(10) || char(10)
      || '据 9to5Mac 报道，尽管过去一年外界对苹果 AI 功能落地节奏颇有争议，且全球宏观经济持续处于高利率与关税博弈环境中，苹果股价在 2026 年收官时仍录得约 24% 的年度涨幅，在大型科技同业中表现领跑，并成功延续自 2014 年以来最长的年度连涨势头。'
      || char(10) || char(10)
      || '深度观察：苹果的稳健走强，精准映射出华尔街对大型科技股估值逻辑的一次深刻再平衡。过去两年，多家云巨头为了争夺大模型算力制高点，将数千亿美元投入数据中心与 GPU 采购，沉重的资本开支（CapEx）折旧开始对自由现金流与短期利润率形成肉眼可见的挤压；反观苹果，凭借相对克制的“轻资本开支”策略、庞大存量硬件生态筑起的高毛利服务收入以及稳定的股票回购节奏，在宏观波动期反而成了资金眼中的“防御性科技压舱石”。2027 年资本市场的核心拷问仍在于：终端入口分发权与重资产算力基建，究竟谁能率先兑现可持续的 AI 利润增量。'
      || char(10) || char(10)
      || '讨论引导：在科技巨头的长期投资逻辑里，你更看重“重金押注 AI 算力基建抢占未来”，还是像苹果这样“稳健控制开支、守住现金流与终端生态”？'
      || char(10) || char(10)
      || '#苹果 #科技股 #资本市场 #全球经济'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- 9to5Mac: https://9to5mac.com/2026/12/31/apple-stock-closes-2026-up-24-continues-longest-positive-streak-since-2014/',
    'https://9to5mac.com/wp-content/uploads/sites/6/2026/09/john-ternus-sep-2026-keynote.jpg?quality=82&strip=all&resize=1200,628',
    '[{"url":"https://9to5mac.com/wp-content/uploads/sites/6/2026/09/john-ternus-sep-2026-keynote.jpg?quality=82&strip=all&resize=1200,628","alt":"苹果 2026 年股价收涨 24% 延续 2014 年以来最长年度连涨纪录配图"}]',
    '["苹果","科技股","资本市场","全球经济"]',
    'zh',
    0,
    0,
    '2027-01-02T00:09:00.000Z',
    '2027-01-02T00:09:00.000Z'
  ),
  (
    'trend_20270102_0000_apple_wallet_car_keys_chevrolet_gmc_rollout',
    'official_trends',
    'Apple Wallet 数字车钥匙扩展至雪佛兰与 GMC，无感车联生态加速渗透主流燃油与电车'
      || char(10) || char(10)
      || '据 9to5Mac 报道，苹果 Apple Wallet 汽车钥匙（Car Keys）功能正式向通用汽车旗下雪佛兰（Chevrolet）与 GMC 两大主流品牌推送。符合条件的车主现可将数字车钥匙直接存入 iPhone 或 Apple Watch 的钱包应用中，实现靠近无感解锁、一键启动以及通过信息安全共享临时用车权限。'
      || char(10) || char(10)
      || '深度观察：手机数字车钥匙从早期“车企自研 App 蓝牙保活”走向“系统级钱包原生集成”，背后是车联网连接联盟（CCC）Digital Key 3.0 标准在工程层面的全面胜出。早期蓝牙方案极易受手机后台杀进程、信号中继放大攻击以及地下车库弱网环境困扰；而系统级 Car Keys 依托超宽带（UWB）厘米级飞行时间测距防范中继盗车，并结合手机内置安全元件（Secure Element）实现断网乃至手机没电后数小时内的 NFC 离线鉴权。对传统车企而言，拥抱统一底层标准而非重复造轮子，正在成为提升主流车型智能化体验的最高性价比路径。'
      || char(10) || char(10)
      || '讨论引导：日常开车出门时，你已经彻底告别实体车钥匙、完全依赖手机和手表无感解锁了吗？还是仍然习惯兜里揣一把备用物理钥匙才踏实？'
      || char(10) || char(10)
      || '#苹果 #汽车产业 #消费电子 #新能源汽车'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- 9to5Mac: https://9to5mac.com/2026/12/31/car-keys-in-apple-wallet-rolling-out-for-two-major-new-vehicle-brands/',
    'https://9to5mac.com/wp-content/uploads/sites/6/2026/12/apple-wallet-27.jpg?quality=82&strip=all&resize=1200,628',
    '[{"url":"https://9to5mac.com/wp-content/uploads/sites/6/2026/12/apple-wallet-27.jpg?quality=82&strip=all&resize=1200,628","alt":"Apple Wallet 数字车钥匙扩展支持雪佛兰与 GMC 车型配图"}]',
    '["苹果","汽车产业","消费电子","新能源汽车"]',
    'zh',
    0,
    0,
    '2027-01-02T00:10:00.000Z',
    '2027-01-02T00:10:00.000Z'
  ),
  (
    'trend_20270102_0000_hbo_max_paramount_plus_cross_access_shows',
    'official_trends',
    'HBO Max 与 Paramount+ 率先开启跨平台剧集互通，流媒体巨头合并迈出内容整合第一步'
      || char(10) || char(10)
      || '据 9to5Mac 报道，在 HBO Max 与 Paramount+ 推进最终业务合并之前，双方已率先迈出内容打通的第一步：两家平台的订阅用户现已可直接在各自现有 App 内跨平台观看对方的部分精选热门剧集，无需额外切换应用或重复注册账号。'
      || char(10) || char(10)
      || '深度观察：这标志着北美流媒体大战彻底告别“各立山头、烧钱抢独占”的草莽期，正式进入“超级捆绑（Super-Bundling）与片库深度整合”的存量博弈阶段。在工程架构层面，跨平台剧集互通远不只是前端挂几个海报入口——它需要打通两套异构平台的账号联邦鉴权（Federated Entitlement）、多区版权地理围栏、DRM 许可证签发、统一 CDN 边缘分发策略以及跨应用播放进度与推荐画像同步。谁能以更低的用户迁移摩擦和更稳定的高码率播放体验完成后台合并，谁就能在降低退订率（Churn）的战役中占据先机。'
      || char(10) || char(10)
      || '讨论引导：面对越来越多流媒体平台走向合并与内容互通，你觉得这最终会让观众省去反复切 App 的麻烦，还是会引发新一轮会员涨价潮？'
      || char(10) || char(10)
      || '#流媒体 #内容生态 #影视工业 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- 9to5Mac: https://9to5mac.com/2026/12/31/hbo-max-paramount-subscribers-can-now-access-select-shows-from-both-streamers/',
    'https://9to5mac.com/wp-content/uploads/sites/6/2026/03/hbo-max-paramount-plus-apps.jpg?quality=82&strip=all&resize=1200,628',
    '[{"url":"https://9to5mac.com/wp-content/uploads/sites/6/2026/03/hbo-max-paramount-plus-apps.jpg?quality=82&strip=all&resize=1200,628","alt":"HBO Max 与 Paramount+ 开启跨平台精选剧集互通应用图标配图"}]',
    '["流媒体","内容生态","影视工业","行业观察"]',
    'zh',
    0,
    0,
    '2027-01-02T00:11:00.000Z',
    '2027-01-02T00:11:00.000Z'
  ),
  (
    'trend_20270102_0000_fcc_second_approval_orbital_ai_data_center_88000_satellites',
    'official_trends',
    'FCC 批准第二个轨道 AI 数据中心许可，获准部署高达 88,000 颗太空算力卫星'
      || char(10) || char(10)
      || '据 Engadget 报道，美国联邦通信委员会（FCC）近日正式发放了第二张轨道 AI 数据中心部署牌照，批准相关商业航天与算力企业发射并运营多达 88,000 颗近地轨道卫星，以探索在太空中直接利用全天候太阳能构建分布式人工智能计算集群的可行性。'
      || char(10) || char(10)
      || '深度观察：将 AI 数据中心搬上太空的构想之所以屡屡吸引资本与监管放行，核心诱因是地面电网扩容瓶颈与土地审批阻力日益严峻；但从硬核工程视角审视，轨道算力集群距离规模化商用仍有几座难以绕过的大山。首先，太空真空环境缺乏空气对流，数千瓦级算力载荷只能依靠巨大面积的辐射散热板排热，热控重量代价极高；其次，高能宇宙射线导致的单粒子翻转（SEU）会迫使芯片引入严苛的抗辐射加固与三模冗余纠错，大幅拉低有效算力密度；再加上数万颗卫星带来的星间激光通信拓扑调度、轨道碎片碰撞避让与离轨清理监管，轨道数据中心短期内更适合承担遥感边缘推理，而非替代地面超算中心。'
      || char(10) || char(10)
      || '讨论引导：对于部署数万颗卫星打造“太空 AI 数据中心”的构想，你认为它是破解地面能源上限的终极方案，还是过度透支近地轨道资源的激进豪赌？'
      || char(10) || char(10)
      || '#AI算力 #商业航天 #云计算 #基础设施'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Engadget: https://www.engadget.com/2361524/fcc-grants-second-approval-orbital-ai-data-center/',
    'https://www.engadget.com/img/gallery/fcc-grants-second-approval-for-an-orbital-ai-data-center/l-intro-1798774575.jpg',
    '[{"url":"https://www.engadget.com/img/gallery/fcc-grants-second-approval-for-an-orbital-ai-data-center/l-intro-1798774575.jpg","alt":"FCC 批准第二个轨道 AI 数据中心许可计划部署太空算力卫星概念配图"}]',
    '["AI算力","商业航天","云计算","基础设施"]',
    'zh',
    0,
    0,
    '2027-01-02T00:12:00.000Z',
    '2027-01-02T00:12:00.000Z'
  ),
  (
    'trend_20270102_0000_every_browser_must_add_privacy_switch_2027_opt_me_out',
    'official_trends',
    '2027 年所有主流浏览器须新增一键隐私退出开关，“Opt Me Out Act”倒逼全网数据合规'
      || char(10) || char(10)
      || '据 Engadget 报道，随着加州《Opt Me Out Act》正式迈入 2027 年实施窗口，所有主流桌面与移动浏览器都必须在设置中内置全局一键隐私退出开关。用户开启后，浏览器将自动向所访问的每一个网站发送拒绝出售或共享个人数据的标准化信号，无需再逐一点击繁琐的 Cookie 弹窗。'
      || char(10) || char(10)
      || '深度观察：与早年缺乏法律约束力而形同虚设的 DNT（Do Not Track）不同，此次立法将全局隐私控制（GPC）信号直接绑定了法定合规义务，对全网前端工程与广告技术栈都将产生立竿见影的冲击。网站服务端与边缘网关必须能够实时解析 HTTP `Sec-GPC: 1` 请求头以及客户端 `navigator.globalPrivacyControl` 标志，并在渲染首屏前动态拦截第三方追踪像素、阻断数据经纪商同步队列，同时留存可审计的合规状态日志。这也将加速整个数字营销生态从“跨站隐蔽画像追踪”向第一方上下文定向与隐私保护归因 API 彻底转型。'
      || char(10) || char(10)
      || '讨论引导：当浏览器自带一键全局拒绝数据追踪的法定开关后，你会第一时间打开它吗？作为开发者，你觉得这对中小网站的广告变现与合规改造影响有多大？'
      || char(10) || char(10)
      || '#隐私保护 #数据安全 #AI治理 #软件工程'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Engadget: https://www.engadget.com/2360471/every-web-browser-has-to-add-privacy-switch-2027/',
    'https://www.engadget.com/img/gallery/every-browser-has-to-add-this-privacy-switch-in-2027/l-intro-1798664697.jpg',
    '[{"url":"https://www.engadget.com/img/gallery/every-browser-has-to-add-this-privacy-switch-in-2027/l-intro-1798664697.jpg","alt":"2027 年主流网页浏览器须新增一键隐私退出开关数据合规新闻配图"}]',
    '["隐私保护","数据安全","AI治理","软件工程"]',
    'zh',
    0,
    0,
    '2027-01-02T00:13:00.000Z',
    '2027-01-02T00:13:00.000Z'
  ),
  (
    'trend_20270102_0000_google_meta_tiktok_fail_block_california_kids_social_law',
    'official_trends',
    '谷歌、Meta 与 TikTok 阻挠加州青少年社交防沉迷法案败诉，平台推荐算法合规承压'
      || char(10) || char(10)
      || '据 Engadget 报道，美国联邦法官近日驳回了谷歌、Meta 与 TikTok 等科技巨头试图叫停加州未成年人社交媒体保护法案的诉讼动议。该法案明确限制平台在未经家长明确同意的情况下，向未成年用户默认推送容易诱发强迫性使用的成瘾性推荐信息流与高频夜间通知功能。'
      || char(10) || char(10)
      || '深度观察：这项裁决意味着大型内容平台在青少年保护问题上已经很难再单纯依靠“言论自由”抗辩绕开算法治理，推荐系统“去成瘾化”正式进入硬性工程落地期。平台面临双重技术考题：其一是在年龄核验（Age Assurance）环节，如何在精准识别未成年人与避免过度收集全体用户身份证件/生物特征之间守住隐私红线，这正推动零知识证明年龄令牌与操作系统级年龄信号成为业界共识；其二是在推荐引擎内部，必须把面向青少年的信息流从“停留时长最大化”的多巴胺强化学习目标，彻底切换为按时间序排列、低频推送且可由家长审计的独立排序链路。'
      || char(10) || char(10)
      || '讨论引导：为了防止青少年沉迷短视频与社交媒体，你认为更合理的落地方式是由手机操作系统统一提供隐私友好的年龄分层信号，还是交由每个 App 各自核验？'
      || char(10) || char(10)
      || '#Google #Meta #内容生态 #AI治理'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Engadget: https://www.engadget.com/2360828/google-meta-and-tiktok-fail-to-block-california-social-media-law-intended-to-protect-kids/',
    'https://www.engadget.com/img/gallery/google-meta-and-tiktok-fail-to-block-california-social-media-law-intended-to-protect-kids/l-intro-1798717002.jpg',
    '[{"url":"https://www.engadget.com/img/gallery/google-meta-and-tiktok-fail-to-block-california-social-media-law-intended-to-protect-kids/l-intro-1798717002.jpg","alt":"谷歌、Meta 与 TikTok 阻挠加州青少年社交防沉迷法案败诉配图"}]',
    '["Google","Meta","内容生态","AI治理"]',
    'zh',
    0,
    0,
    '2027-01-02T00:14:00.000Z',
    '2027-01-02T00:14:00.000Z'
  ),
  (
    'trend_20270102_0000_us_lists_cybersecurity_standards_most_at_risk_ai_cracking',
    'official_trends',
    '美国发布高风险网络安全标准清单，预警最易遭 AI 自动化破解的协议与防护薄弱点'
      || char(10) || char(10)
      || '据 Engadget 报道，继上月发布人工智能驱动网络威胁专项预警后，美国官方安全机构进一步公布了在 AI 自动化漏洞挖掘与密码分析冲击下风险最高的现有网络安全标准与协议清单，提醒关键基础设施运营商与软件厂商加快淘汰存在结构性弱点的老旧机制。'
      || char(10) || char(10)
      || '深度观察：自主式 AI 渗透代理（Autonomous Pentest Agents）的成熟，正在从根本上改写安全攻防的时间经济学。过去依赖“隐蔽即安全”的非标准私有协议、弱口令挑战机制、静态特征码 WAF 规则以及依赖复杂人工逆向才能串起的低危漏洞利用链，在能够 7×24 小时并发阅读协议 RFC、自动生成模糊测试（Fuzzing）畸形报文并动态绕过语义检测的 AI 攻击面前面，几乎失去了防护纵深。企业安全团队必须趁早盘点存量资产中的协议清单（Cryptographic & Protocol Inventory），制定从弱认证向硬件绑定 FIDO2/Passkey、强前向保密传输与自动化红队验证演进的刚性迁移路线图。'
      || char(10) || char(10)
      || '讨论引导：当 AI 自动化漏洞挖掘与协议破解能力快速普及，你觉得企业最应该优先排查和升级哪一类历史遗留系统？'
      || char(10) || char(10)
      || '#AI安全 #网络安全 #密码学 #AI治理'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Engadget: https://www.engadget.com/2360813/us-lists-cybersecurity-standards-ai-risk/',
    'https://www.engadget.com/img/gallery/us-lists-which-cybersecurity-standards-are-most-at-risk-from-ai-cracking/l-intro-1798713722.jpg',
    '[{"url":"https://www.engadget.com/img/gallery/us-lists-which-cybersecurity-standards-are-most-at-risk-from-ai-cracking/l-intro-1798713722.jpg","alt":"美国发布最易遭 AI 自动化破解的高风险网络安全标准清单配图"}]',
    '["AI安全","网络安全","密码学","AI治理"]',
    'zh',
    0,
    0,
    '2027-01-02T00:15:00.000Z',
    '2027-01-02T00:15:00.000Z'
  ),
  (
    'trend_20270102_0000_trump_signs_death_bets_act_banning_prediction_market_wagers',
    'official_trends',
    '美国签署《Death Bets Act》，明令禁止预测市场就战争与死亡事件开设赌局'
      || char(10) || char(10)
      || '据 Engadget 报道，美国正式签署《Death Bets Act》使其成为法律，明令禁止受监管及面向美国用户的预测市场平台开设涉及战争结果、武装冲突伤亡以及个人死亡事件的事件合约与投注盘口，为近年来高速扩张的线上预测市场划下明确的伦理与合规红线。'
      || char(10) || char(10)
      || '深度观察：预测市场近年因在选举、宏观数据与科技发布预测中的高灵敏度而备受追捧，支持者常以“群体智慧定价”与“信息发现效率”为其背书；但一旦标的触及战争伤亡与个人生命，机制便会迅速滑向道德风险（Moral Hazard）甚至内幕操纵的危险边缘——掌握敏感军政情报或能影响局部事态的参与者将获得巨大的非对称套利动机。随着禁令落地，预测市场平台在工程治理上必须补齐自动化合约上新审核（结合语义风控模型识别变相隐晦盘口）、异常大额资金与关联地址内幕监测，以及面向不同司法辖区的精细化合规地理拦截能力。'
      || char(10) || char(10)
      || '讨论引导：对于金融化运作的预测市场，你认为应该严格限定在经济指标、体育与选举等合规议题内，还是应当允许市场自由探索更广泛的公共事件？'
      || char(10) || char(10)
      || '#金融科技 #金融安全 #数字政务 #AI治理'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Engadget: https://www.engadget.com/2360764/trump-signs-death-bets-act/',
    'https://www.engadget.com/img/gallery/trump-signs-bill-banning-prediction-market-bets-on-deaths-and-wars-into-law/l-intro-1798693155.jpg',
    '[{"url":"https://www.engadget.com/img/gallery/trump-signs-bill-banning-prediction-market-bets-on-deaths-and-wars-into-law/l-intro-1798693155.jpg","alt":"美国签署法案明令禁止预测市场就战争与死亡事件开设赌局配图"}]',
    '["金融科技","金融安全","数字政务","AI治理"]',
    'zh',
    0,
    0,
    '2027-01-02T00:16:00.000Z',
    '2027-01-02T00:16:00.000Z'
  ),
  (
    'trend_20270102_0000_spacex_reportedly_used_anthropic_models_train_grok',
    'official_trends',
    'SpaceX 被曝曾使用 Anthropic 模型数据训练 Grok，AI 模型蒸馏与竞争合规边界再起波澜'
      || char(10) || char(10)
      || '据 Engadget 报道，外媒披露 SpaceX 及关联 AI 团队曾借助竞争对手 Anthropic 旗下大模型的输出数据来辅助训练 Grok 模型。截至报道发布时，Anthropic 尚未就此传闻发表公开回应，但消息已迅速引发大模型业界对“跨厂模型蒸馏”与服务条款合规边界的新一轮热议。'
      || char(10) || char(10)
      || '深度观察：在高质量人类公开语料逐渐逼近枯竭的背景下，利用头部前沿模型的推理轨迹与高质量合成回答来蒸馏（Distillation）自家模型，已成为行业心照不宣的“捷径诱惑”。但几乎所有主流商业大模型均在服务条款（ToS）中明确禁止将 API 输出用于训练竞争性基础模型。由于纯靠法律声明难以震慑大规模灰产采集，前沿 AI 实验室正加速部署技术反制手段：包括在推理采样阶段嵌入难以察觉的统计指纹水印（Statistical Watermarking）、对高频结构化提示词探测流量实施行为风控与限流，以及建立合成数据血缘溯源审计，模型知识产权的攻防正从法庭延伸至底层算法层。'
      || char(10) || char(10)
      || '讨论引导：在顶尖大模型竞争白热化的今天，你认为用竞品模型输出做合成数据蒸馏属于“行业常规技术借鉴”，还是必须严厉打击的知识产权越界？'
      || char(10) || char(10)
      || '#SpaceX #Anthropic #人工智能 #AI治理'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Engadget: https://www.engadget.com/2360256/spacex-reportedly-used-anthropics-ai-models-to-train-grok/',
    'https://www.engadget.com/img/gallery/spacex-reportedly-used-anthropics-ai-models-to-train-grok/l-intro-1798656793.jpg',
    '[{"url":"https://www.engadget.com/img/gallery/spacex-reportedly-used-anthropics-ai-models-to-train-grok/l-intro-1798656793.jpg","alt":"外媒曝 SpaceX 相关团队曾借助 Anthropic 模型输出辅助训练 Grok 新闻配图"}]',
    '["SpaceX","Anthropic","人工智能","AI治理"]',
    'zh',
    0,
    0,
    '2027-01-02T00:17:00.000Z',
    '2027-01-02T00:17:00.000Z'
  ),
  (
    'trend_20270102_0000_17_best_evs_coming_in_2027_global_lineup',
    'official_trends',
    '2027 年最值得期待的 17 款新能源电动车前瞻：福特、奔驰、宝马、比亚迪与小米同场竞技'
      || char(10) || char(10)
      || '据 Wired 汽车科技频道前瞻盘点，2027 年全球新能源车市将迎来产品密集爆发期，精选的 17 款重磅纯电车型涵盖福特、奔驰、宝马等老牌跨国车企，主打极简平价的新兴品牌 Slate，以及在海外市场强势推进的比亚迪、小米等中国新能源劲旅，产品线横跨高性价比代步车与豪华旗舰轿跑。'
      || char(10) || char(10)
      || '深度观察：这份 2027 年度新车清单清晰折射出全球电动车竞争已经跨越“单纯拼续航里程”的 1.0 阶段，全面进入“800V 高压快充普及 + 中央计算电子电气架构（EEA）+ 极致成本下探”的 2.0 淘汰赛。传统跨国车企虽然在底盘调校与全球渠道上底蕴深厚，但长期受困于分布式 ECU 历史包袱与电池供应链垂直整合度不足，软件 OTA 迭代节奏与 BOM 成本控制普遍承压；而以比亚迪、小米为代表的垂直整合与生态型新势力，凭借自研三电、区域控制器（Zonal Architecture）与消费电子级座舱交互体验，正把高配科技配置不断下放至主流价位段，倒逼全行业加速洗牌。'
      || char(10) || char(10)
      || '讨论引导：如果 2027 年打算入手一辆纯电新车，你会更倾向于传统豪华品牌的新一代纯电平台，还是比亚迪、小米等在快充和智能座舱上迭代更快的选手？'
      || char(10) || char(10)
      || '#新能源汽车 #汽车产业 #消费电子 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Wired: https://www.wired.com/story/best-evs-coming-in-2027/',
    'https://media.wired.com/photos/6b197dc07d6b2fd301d227d7/191:100/w_1280,c_limit/120926-Best%20EV%2027.jpg',
    '[{"url":"https://media.wired.com/photos/6b197dc07d6b2fd301d227d7/191:100/w_1280,c_limit/120926-Best%20EV%2027.jpg","alt":"2027 年最值得期待的 17 款全球新能源电动车前瞻专题配图"}]',
    '["新能源汽车","汽车产业","消费电子","行业观察"]',
    'zh',
    0,
    0,
    '2027-01-02T00:18:00.000Z',
    '2027-01-02T00:18:00.000Z'
  ),
  (
    'trend_20270102_0000_spacex_makes_more_from_ai_than_rockets_starlink',
    'official_trends',
    'SpaceX 人工智能业务营收据称已超越火箭发射与星链总和，2 万亿美元估值逻辑转向 AI'
      || char(10) || char(10)
      || '据财经媒体 24/7 Wall St. 报道（引发台湾地区热搜关注），相关财务分析指出 SpaceX 当前来自人工智能关联业务的营收规模据称已经超过其传统火箭发射服务与星链（Starlink）卫星互联网收入之和，成为推动其冲击 2 万亿美元超级估值叙事的核心引擎；但报道同时也提醒，该部分 AI 收入高度依赖少数大客户且存在 90 天可解约条款，而真正稳定贡献高质量自由现金流与利润的仍是航天发射与星链网络。'
      || char(10) || char(10)
      || '深度观察：将高增长的 AI 算力与模型叙事叠加到重资产航天基建之上，确实能在短期内大幅抬升市销率（P/S）想象空间，但资本市场最终仍会用“收入质量”与“护城河可持续性”来严苛定价。90 天可终止的大客户算力或服务合约意味着营收可见度相对脆弱，一旦下游模型商业化不及预期或竞争格局突变，高弹性收入便可能迅速收缩；相比之下，可回收火箭的发射成本壁垒与覆盖全球的低轨星链通信网络，是竞争对手即便砸下数百亿美元也难以在短期复制的物理基础设施护城河。在超级估值光环下，识别“高波动叙事营收”与“高壁垒底盘利润”的权重差异至关重要。'
      || char(10) || char(10)
      || '讨论引导：在你看待 SpaceX 这类超级科技独角兽的价值时，你觉得最值钱的核心资产是可回收火箭与星链物理网络，还是新切入的 AI 算力与生态业务？'
      || char(10) || char(10)
      || '#SpaceX #人工智能 #资本市场 #科技股'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- 24/7 Wall St.: https://247wallst.com/investing/2026/12/30/spacex-now-makes-more-from-ai-than-from-rockets-and-starlink-combined/',
    'https://247wallst.com/wp-content/uploads/2022/06/imageForEntry9-HAY.jpg',
    '[{"url":"https://247wallst.com/wp-content/uploads/2022/06/imageForEntry9-HAY.jpg","alt":"SpaceX 人工智能业务营收超越火箭发射与星链总和估值分析配图"}]',
    '["SpaceX","人工智能","资本市场","科技股"]',
    'zh',
    0,
    0,
    '2027-01-02T00:19:00.000Z',
    '2027-01-02T00:19:00.000Z'
  ),
  (
    'trend_20270102_0000_jr_east_overnight_shinkansen_amanecer_komachi_debut',
    'official_trends',
    'JR 东日本首班夜行新干线「Amanecer Komachi」成功试运行，凌晨直达秋田探索铁路新场景'
      || char(10) || char(10)
      || '据日本《读卖新闻》报道，JR 东日本于年末返乡高峰期间首次开行由东京开往秋田的夜行新干线特别列车「アマネセルこまち（Amanecer Komachi）」。列车在夜间运行并于次日清晨早于首班常规列车抵达秋田，成功为岁末返乡与跨城深度旅游人群开辟了全新的高效率出行时段，在日本社交网络引发热议。'
      || char(10) || char(10)
      || '深度观察：高速铁路长期实行“凌晨停运天窗期”，核心原因在于接触网巡检、轨道几何精调与信号系统维护必须依靠无车窗口完成，这也是全球绝大多数高铁难以常态化开行夜行车的工程硬约束。JR 东日本此次敢于在东京至秋田的跨线区段（包含高速干线与迷你新干线既有线并轨段）试水夜行新干线，背后依赖的是智能化轨检车高频采集、数字孪生预测性维护以及跨线信号调度系统的精密时间窗压缩——在确保安全冗余不降级的前提下，盘活原本在深夜闲置的昂贵动车组与线路资产，同时精准承接“省一晚住宿、清晨即达目的地”的细分客流，为老龄化与客流结构变化下的轨道交通运营提供了极有价值的数字化增效样本。'
      || char(10) || char(10)
      || '讨论引导：如果国内主要干线也推出睡一觉、清晨早于首班车直达目的地的“夜行高铁/动卧新场景”，你会愿意选择夜间出行来省下白天时间和酒店费用吗？'
      || char(10) || char(10)
      || '#轨道交通 #基础设施 #数字化转型 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- 読売新聞: https://www.yomiuri.co.jp/economy/20261229-GYT1T00272/',
    'https://www.yomiuri.co.jp/media/2026/12/20261229-GYT1I00273-1.jpg?type=ogp',
    '[{"url":"https://www.yomiuri.co.jp/media/2026/12/20261229-GYT1I00273-1.jpg?type=ogp","alt":"JR 东日本首班夜行新干线 Amanecer Komachi 凌晨直达秋田试运行现场配图"}]',
    '["轨道交通","基础设施","数字化转型","行业观察"]',
    'zh',
    0,
    0,
    '2027-01-02T00:20:00.000Z',
    '2027-01-02T00:20:00.000Z'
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
  'trend_20270102_0000_ai_graveyard_projects_startups_didnt_make_it',
  'trend_20270102_0000_worst_hacks_breaches_cyberattacks_of_2026',
  'trend_20270102_0000_geothermal_power_reshaping_grid_2027',
  'trend_20270102_0000_google_antigravity_2027_gemini_quota_reset',
  'trend_20270102_0000_gmail_android_material_3_expressive_settings_redesign',
  'trend_20270102_0000_samsung_galaxy_s28_ultra_major_telephoto_upgrade',
  'trend_20270102_0000_google_android_12_quantum_ai_era_security_updates',
  'trend_20270102_0000_california_storms_el_nino_postpone_rose_parade',
  'trend_20270102_0000_apple_stock_closes_2026_up_24_longest_streak',
  'trend_20270102_0000_apple_wallet_car_keys_chevrolet_gmc_rollout',
  'trend_20270102_0000_hbo_max_paramount_plus_cross_access_shows',
  'trend_20270102_0000_fcc_second_approval_orbital_ai_data_center_88000_satellites',
  'trend_20270102_0000_every_browser_must_add_privacy_switch_2027_opt_me_out',
  'trend_20270102_0000_google_meta_tiktok_fail_block_california_kids_social_law',
  'trend_20270102_0000_us_lists_cybersecurity_standards_most_at_risk_ai_cracking',
  'trend_20270102_0000_trump_signs_death_bets_act_banning_prediction_market_wagers',
  'trend_20270102_0000_spacex_reportedly_used_anthropic_models_train_grok',
  'trend_20270102_0000_17_best_evs_coming_in_2027_global_lineup',
  'trend_20270102_0000_spacex_makes_more_from_ai_than_rockets_starlink',
  'trend_20270102_0000_jr_east_overnight_shinkansen_amanecer_komachi_debut'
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
    'tt_20270102_0000_ai_graveyard_projects_startups_didnt_make_it',
    '2027-01-02:US:ai-graveyard-projects-startups-didnt-make-it',
    'US',
    'ai-graveyard-projects-startups-didnt-make-it',
    'ai graveyard 2026',
    '人工智能',
    '1000+',
    1000,
    97,
    '[{"title":"The AI graveyard: A running list of projects and startups that failed in 2026","url":"https://techcrunch.com/2026/12/31/the-ai-graveyard-a-running-list-of-projects-and-startups-that-didnt-make-it/","source":"TechCrunch","snippet":"TechCrunch 梳理 2026 年退场、延期或未达预期的 AI 项目与初创公司清单，涵盖 Siri AI 延期与高成本推理淘汰赛。"}]',
    'TechCrunch',
    'published',
    'trend_20270102_0000_ai_graveyard_projects_startups_didnt_make_it',
    '2027-01-02T00:01:00.000Z',
    '2027-01-02T00:01:00.000Z',
    '2027-01-02T00:01:00.000Z'
  ),
  (
    'tt_20270102_0000_worst_hacks_breaches_cyberattacks_of_2026',
    '2027-01-02:US:worst-hacks-breaches-cyberattacks-of-2026',
    'US',
    'worst-hacks-breaches-cyberattacks-of-2026',
    'worst cyberattacks 2026',
    '网络安全',
    '1000+',
    1000,
    97,
    '[{"title":"The worst hacks, breaches, and cyberattacks of 2026","url":"https://techcrunch.com/2026/12/30/the-worst-hacks-breaches-and-cyberattacks-of-2026/","source":"TechCrunch","snippet":"TechCrunch 盘点 2026 年最具破坏力的网络攻击与数据泄露事件，波及联邦机构、零售巨头与关键基础设施。"}]',
    'TechCrunch',
    'published',
    'trend_20270102_0000_worst_hacks_breaches_cyberattacks_of_2026',
    '2027-01-02T00:02:00.000Z',
    '2027-01-02T00:02:00.000Z',
    '2027-01-02T00:02:00.000Z'
  ),
  (
    'tt_20270102_0000_geothermal_power_reshaping_grid_2027',
    '2027-01-02:US:geothermal-power-reshaping-grid-2027',
    'US',
    'geothermal-power-reshaping-grid-2027',
    'geothermal energy grid 2027',
    '绿色能源',
    '1000+',
    1000,
    96,
    '[{"title":"Geothermal promises to start reshaping the grid in 2027","url":"https://techcrunch.com/2026/12/30/geothermal-promises-to-start-reshaping-the-grid-in-2027/","source":"TechCrunch","snippet":"增强型地热系统与深层钻井工艺在 2026 年取得实质突破，2027 年有望为数据中心与电网提供全天候清洁基荷。"}]',
    'TechCrunch',
    'published',
    'trend_20270102_0000_geothermal_power_reshaping_grid_2027',
    '2027-01-02T00:03:00.000Z',
    '2027-01-02T00:03:00.000Z',
    '2027-01-02T00:03:00.000Z'
  ),
  (
    'tt_20270102_0000_google_antigravity_2027_gemini_quota_reset',
    '2027-01-02:US:google-antigravity-2027-gemini-quota-reset',
    'US',
    'google-antigravity-2027-gemini-quota-reset',
    'google antigravity quota reset',
    'AIAgent',
    '1000+',
    1000,
    96,
    '[{"title":"Google Antigravity rolls out 2027 New Year Gemini quota reset","url":"https://9to5google.com/2027/01/01/google-antigravity-2027-quota-reset/","source":"9to5Google","snippet":"Google Antigravity 在 2027 年元旦再次向用户推送 Gemini 配额重置福利，延续开发者智能体编程热度。"}]',
    '9to5Google',
    'published',
    'trend_20270102_0000_google_antigravity_2027_gemini_quota_reset',
    '2027-01-02T00:04:00.000Z',
    '2027-01-02T00:04:00.000Z',
    '2027-01-02T00:04:00.000Z'
  ),
  (
    'tt_20270102_0000_gmail_android_material_3_expressive_settings_redesign',
    '2027-01-02:US:gmail-android-material-3-expressive-settings-redesign',
    'US',
    'gmail-android-material-3-expressive-settings-redesign',
    'gmail android settings redesign',
    '产品设计',
    '1000+',
    1000,
    95,
    '[{"title":"Gmail for Android rolls out Material 3 Expressive settings redesign","url":"https://9to5google.com/2026/12/30/gmail-settings-redesign-android/","source":"9to5Google","snippet":"Android 版 Gmail 推送 Material 3 Expressive 设置界面大改版，以清晰卡片层级提升高频配置效率。"}]',
    '9to5Google',
    'published',
    'trend_20270102_0000_gmail_android_material_3_expressive_settings_redesign',
    '2027-01-02T00:05:00.000Z',
    '2027-01-02T00:05:00.000Z',
    '2027-01-02T00:05:00.000Z'
  ),
  (
    'tt_20270102_0000_samsung_galaxy_s28_ultra_major_telephoto_upgrade',
    '2027-01-02:US:samsung-galaxy-s28-ultra-major-telephoto-upgrade',
    'US',
    'samsung-galaxy-s28-ultra-major-telephoto-upgrade',
    'galaxy s28 ultra telephoto',
    '三星',
    '1000+',
    1000,
    95,
    '[{"title":"Samsung Galaxy S28 Ultra reportedly gets a major telephoto camera upgrade","url":"https://9to5google.com/2026/12/30/samsung-galaxy-s28-ultra-gets-a-major-telephoto-camera-upgrade-report/","source":"9to5Google","snippet":"供应链消息称三星计划为 Galaxy S28 Ultra 带来重大潜望长焦镜头升级，扭转连续两代影像规格保守局面。"}]',
    '9to5Google',
    'published',
    'trend_20270102_0000_samsung_galaxy_s28_ultra_major_telephoto_upgrade',
    '2027-01-02T00:06:00.000Z',
    '2027-01-02T00:06:00.000Z',
    '2027-01-02T00:06:00.000Z'
  ),
  (
    'tt_20270102_0000_google_android_12_quantum_ai_era_security_updates',
    '2027-01-02:US:google-android-12-quantum-ai-era-security-updates',
    'US',
    'google-android-12-quantum-ai-era-security-updates',
    'android 12 security update quantum',
    '网络安全',
    '1000+',
    1000,
    96,
    '[{"title":"Google expands quantum and AI-era security updates down to Android 12 devices","url":"https://9to5google.com/2026/12/30/android-quantum-era-security-updates/","source":"9to5Google","snippet":"谷歌通过模块化系统组件更新机制，将应对 AI 与后量子威胁的安全加固补丁下探至 Android 12 存量设备。"}]',
    '9to5Google',
    'published',
    'trend_20270102_0000_google_android_12_quantum_ai_era_security_updates',
    '2027-01-02T00:07:00.000Z',
    '2027-01-02T00:07:00.000Z',
    '2027-01-02T00:07:00.000Z'
  ),
  (
    'tt_20270102_0000_california_storms_el_nino_postpone_rose_parade',
    '2027-01-02:US:california-storms-el-nino-postpone-rose-parade',
    'US',
    'california-storms-el-nino-postpone-rose-parade',
    'california storms rose parade',
    '极端天气',
    '1000+',
    1000,
    95,
    '[{"title":"California storms fueled by El Nino force postponement of Rose Parade","url":"https://www.theverge.com/news/1063877/california-storms-el-nino-rose-parade-new-year","source":"The Verge","snippet":"厄尔尼诺叠加异常大气河流风暴引发强降水与洪涝风险，迫使加州百年传统玫瑰花车游行罕见延期。"}]',
    'The Verge',
    'published',
    'trend_20270102_0000_california_storms_el_nino_postpone_rose_parade',
    '2027-01-02T00:08:00.000Z',
    '2027-01-02T00:08:00.000Z',
    '2027-01-02T00:08:00.000Z'
  ),
  (
    'tt_20270102_0000_apple_stock_closes_2026_up_24_longest_streak',
    '2027-01-02:US:apple-stock-closes-2026-up-24-longest-streak',
    'US',
    'apple-stock-closes-2026-up-24-longest-streak',
    'apple stock 2026',
    '苹果',
    '1000+',
    1000,
    96,
    '[{"title":"Apple stock closes 2026 up 24%, continues longest positive streak since 2014","url":"https://9to5mac.com/2026/12/31/apple-stock-closes-2026-up-24-continues-longest-positive-streak-since-2014/","source":"9to5Mac","snippet":"苹果股价 2026 年收涨 24%，领跑同类科技巨头并延续自 2014 年以来最长年度连涨纪录。"}]',
    '9to5Mac',
    'published',
    'trend_20270102_0000_apple_stock_closes_2026_up_24_longest_streak',
    '2027-01-02T00:09:00.000Z',
    '2027-01-02T00:09:00.000Z',
    '2027-01-02T00:09:00.000Z'
  ),
  (
    'tt_20270102_0000_apple_wallet_car_keys_chevrolet_gmc_rollout',
    '2027-01-02:US:apple-wallet-car-keys-chevrolet-gmc-rollout',
    'US',
    'apple-wallet-car-keys-chevrolet-gmc-rollout',
    'apple wallet car keys chevrolet gmc',
    '苹果',
    '1000+',
    1000,
    95,
    '[{"title":"Car Keys in Apple Wallet rolling out for Chevrolet and GMC vehicles","url":"https://9to5mac.com/2026/12/31/car-keys-in-apple-wallet-rolling-out-for-two-major-new-vehicle-brands/","source":"9to5Mac","snippet":"Apple Wallet 数字车钥匙扩展支持雪佛兰与 GMC 两大主流品牌，无感车联生态加速渗透主流车型。"}]',
    '9to5Mac',
    'published',
    'trend_20270102_0000_apple_wallet_car_keys_chevrolet_gmc_rollout',
    '2027-01-02T00:10:00.000Z',
    '2027-01-02T00:10:00.000Z',
    '2027-01-02T00:10:00.000Z'
  ),
  (
    'tt_20270102_0000_hbo_max_paramount_plus_cross_access_shows',
    '2027-01-02:US:hbo-max-paramount-plus-cross-access-shows',
    'US',
    'hbo-max-paramount-plus-cross-access-shows',
    'hbo max paramount plus',
    '流媒体',
    '1000+',
    1000,
    95,
    '[{"title":"HBO Max and Paramount+ subscribers can now access select shows from both streamers","url":"https://9to5mac.com/2026/12/31/hbo-max-paramount-subscribers-can-now-access-select-shows-from-both-streamers/","source":"9to5Mac","snippet":"HBO Max 与 Paramount+ 率先开启精选剧集跨平台互通，流媒体巨头合并迈出内容整合第一步。"}]',
    '9to5Mac',
    'published',
    'trend_20270102_0000_hbo_max_paramount_plus_cross_access_shows',
    '2027-01-02T00:11:00.000Z',
    '2027-01-02T00:11:00.000Z',
    '2027-01-02T00:11:00.000Z'
  ),
  (
    'tt_20270102_0000_fcc_second_approval_orbital_ai_data_center_88000_satellites',
    '2027-01-02:US:fcc-second-approval-orbital-ai-data-center-88000-satellites',
    'US',
    'fcc-second-approval-orbital-ai-data-center-88000-satellites',
    'fcc orbital ai data center',
    'AI算力',
    '1000+',
    1000,
    97,
    '[{"title":"FCC grants second approval for an orbital AI data center with up to 88,000 satellites","url":"https://www.engadget.com/2361524/fcc-grants-second-approval-orbital-ai-data-center/","source":"Engadget","snippet":"FCC 批准第二个轨道 AI 数据中心许可，获准部署高达 88,000 颗卫星探索太空太阳能算力集群。"}]',
    'Engadget',
    'published',
    'trend_20270102_0000_fcc_second_approval_orbital_ai_data_center_88000_satellites',
    '2027-01-02T00:12:00.000Z',
    '2027-01-02T00:12:00.000Z',
    '2027-01-02T00:12:00.000Z'
  ),
  (
    'tt_20270102_0000_every_browser_must_add_privacy_switch_2027_opt_me_out',
    '2027-01-02:US:every-browser-must-add-privacy-switch-2027-opt-me-out',
    'US',
    'every-browser-must-add-privacy-switch-2027-opt-me-out',
    'browser privacy switch 2027',
    '隐私保护',
    '1000+',
    1000,
    96,
    '[{"title":"Every web browser has to add a universal privacy switch in 2027","url":"https://www.engadget.com/2360471/every-web-browser-has-to-add-privacy-switch-2027/","source":"Engadget","snippet":"加州 Opt Me Out Act 步入 2027 年实施期，所有主流浏览器须内置一键全局隐私退出开关。"}]',
    'Engadget',
    'published',
    'trend_20270102_0000_every_browser_must_add_privacy_switch_2027_opt_me_out',
    '2027-01-02T00:13:00.000Z',
    '2027-01-02T00:13:00.000Z',
    '2027-01-02T00:13:00.000Z'
  ),
  (
    'tt_20270102_0000_google_meta_tiktok_fail_block_california_kids_social_law',
    '2027-01-02:US:google-meta-tiktok-fail-block-california-kids-social-law',
    'US',
    'google-meta-tiktok-fail-block-california-kids-social-law',
    'california kids social media law',
    'AI治理',
    '1000+',
    1000,
    96,
    '[{"title":"Google, Meta and TikTok fail to block California social media law intended to protect kids","url":"https://www.engadget.com/2360828/google-meta-and-tiktok-fail-to-block-california-social-media-law-intended-to-protect-kids/","source":"Engadget","snippet":"联邦法官驳回谷歌、Meta 与 TikTok 叫停加州青少年社交防沉迷法案动议，平台推荐算法合规承压。"}]',
    'Engadget',
    'published',
    'trend_20270102_0000_google_meta_tiktok_fail_block_california_kids_social_law',
    '2027-01-02T00:14:00.000Z',
    '2027-01-02T00:14:00.000Z',
    '2027-01-02T00:14:00.000Z'
  ),
  (
    'tt_20270102_0000_us_lists_cybersecurity_standards_most_at_risk_ai_cracking',
    '2027-01-02:US:us-lists-cybersecurity-standards-most-at-risk-ai-cracking',
    'US',
    'us-lists-cybersecurity-standards-most-at-risk-ai-cracking',
    'cybersecurity standards ai cracking',
    'AI安全',
    '1000+',
    1000,
    96,
    '[{"title":"US lists which cybersecurity standards are most at risk from AI cracking","url":"https://www.engadget.com/2360813/us-lists-cybersecurity-standards-ai-risk/","source":"Engadget","snippet":"美国官方发布高风险网络安全标准清单，预警在 AI 自动化漏洞挖掘与密码分析冲击下最脆弱的协议环节。"}]',
    'Engadget',
    'published',
    'trend_20270102_0000_us_lists_cybersecurity_standards_most_at_risk_ai_cracking',
    '2027-01-02T00:15:00.000Z',
    '2027-01-02T00:15:00.000Z',
    '2027-01-02T00:15:00.000Z'
  ),
  (
    'tt_20270102_0000_trump_signs_death_bets_act_banning_prediction_market_wagers',
    '2027-01-02:US:trump-signs-death-bets-act-banning-prediction-market-wagers',
    'US',
    'trump-signs-death-bets-act-banning-prediction-market-wagers',
    'death bets act prediction market',
    '金融科技',
    '1000+',
    1000,
    95,
    '[{"title":"Trump signs Death Bets Act banning prediction market wagers on wars and deaths","url":"https://www.engadget.com/2360764/trump-signs-death-bets-act/","source":"Engadget","snippet":"美国正式签署 Death Bets Act，明令禁止预测市场平台上线涉及战争伤亡与死亡事件的投注合约。"}]',
    'Engadget',
    'published',
    'trend_20270102_0000_trump_signs_death_bets_act_banning_prediction_market_wagers',
    '2027-01-02T00:16:00.000Z',
    '2027-01-02T00:16:00.000Z',
    '2027-01-02T00:16:00.000Z'
  ),
  (
    'tt_20270102_0000_spacex_reportedly_used_anthropic_models_train_grok',
    '2027-01-02:US:spacex-reportedly-used-anthropic-models-train-grok',
    'US',
    'spacex-reportedly-used-anthropic-models-train-grok',
    'spacex anthropic train grok',
    'Anthropic',
    '1000+',
    1000,
    97,
    '[{"title":"SpaceX reportedly used Anthropic AI models to help train Grok","url":"https://www.engadget.com/2360256/spacex-reportedly-used-anthropics-ai-models-to-train-grok/","source":"Engadget","snippet":"外媒曝 SpaceX 相关团队曾使用 Anthropic 模型输出辅助训练 Grok，引发 AI 模型蒸馏与合规边界热议。"}]',
    'Engadget',
    'published',
    'trend_20270102_0000_spacex_reportedly_used_anthropic_models_train_grok',
    '2027-01-02T00:17:00.000Z',
    '2027-01-02T00:17:00.000Z',
    '2027-01-02T00:17:00.000Z'
  ),
  (
    'tt_20270102_0000_17_best_evs_coming_in_2027_global_lineup',
    '2027-01-02:US:17-best-evs-coming-in-2027-global-lineup',
    'US',
    '17-best-evs-coming-in-2027-global-lineup',
    'best evs 2027',
    '新能源汽车',
    '1000+',
    1000,
    95,
    '[{"title":"The 17 best EVs coming in 2027","url":"https://www.wired.com/story/best-evs-coming-in-2027/","source":"Wired","snippet":"Wired 盘点 2027 年最值得期待的 17 款新能源电动车，福特、奔驰、宝马、比亚迪与小米同场竞技。"}]',
    'Wired',
    'published',
    'trend_20270102_0000_17_best_evs_coming_in_2027_global_lineup',
    '2027-01-02T00:18:00.000Z',
    '2027-01-02T00:18:00.000Z',
    '2027-01-02T00:18:00.000Z'
  ),
  (
    'tt_20270102_0000_spacex_makes_more_from_ai_than_rockets_starlink',
    '2027-01-02:TW:spacex-makes-more-from-ai-than-rockets-starlink',
    'TW',
    'spacex-makes-more-from-ai-than-rockets-starlink',
    'spacex',
    'SpaceX',
    '1000+',
    1000,
    96,
    '[{"title":"SpaceX now makes more from AI than from rockets and Starlink combined","url":"https://247wallst.com/investing/2026/12/30/spacex-now-makes-more-from-ai-than-from-rockets-and-starlink-combined/","source":"24/7 Wall St.","snippet":"分析称 SpaceX 人工智能业务营收已超越火箭发射与星链总和，2 万亿美元估值逻辑向 AI 倾斜。"}]',
    '24/7 Wall St.',
    'published',
    'trend_20270102_0000_spacex_makes_more_from_ai_than_rockets_starlink',
    '2027-01-02T00:19:00.000Z',
    '2027-01-02T00:19:00.000Z',
    '2027-01-02T00:19:00.000Z'
  ),
  (
    'tt_20270102_0000_jr_east_overnight_shinkansen_amanecer_komachi_debut',
    '2027-01-02:JP:jr-east-overnight-shinkansen-amanecer-komachi-debut',
    'JP',
    'jr-east-overnight-shinkansen-amanecer-komachi-debut',
    'こまち',
    '轨道交通',
    '2000+',
    2000,
    95,
    '[{"title":"JR East debuts overnight Shinkansen Amanecer Komachi reaching Akita before first morning train","url":"https://www.yomiuri.co.jp/economy/20261229-GYT1T00272/","source":"読売新聞","snippet":"JR 东日本首班夜行新干线 Amanecer Komachi 成功试运行，凌晨直达秋田探索高速铁路新出行场景。"}]',
    '読売新聞',
    'published',
    'trend_20270102_0000_jr_east_overnight_shinkansen_amanecer_komachi_debut',
    '2027-01-02T00:20:00.000Z',
    '2027-01-02T00:20:00.000Z',
    '2027-01-02T00:20:00.000Z'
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
