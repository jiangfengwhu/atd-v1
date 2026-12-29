-- Idempotent seed migration for 2026-12-29 06:00 UTC batch of 20 AI-polished Chinese trend posts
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
    'trend_20261229_0600_michael_burry_ai_bubble_nvidia_infra_financing',
    'official_trends',
    '“大空头”Michael Burry 发声：称 AI 泡沫已破，英伟达动向正动摇算力基建融资'
      || char(10) || char(10)
      || '据动区动趋（BlockTempo）援引《纽约客》专访报道，知名对冲基金经理、“大空头”原型 Michael Burry 公开表示 AI 泡沫已被戳破，并指出英伟达面临的竞争与估值压力正动摇数据中心建设背后的融资逻辑。尽管他不排除市场短期内仍会出现强劲反弹，但判断超大规模 AI 资本支出（CapEx）恐将在一年内见顶。'
      || char(10) || char(10)
      || '深度观察：过去两年全球 AI 算力基建高度依赖“GPU 芯片估值—债权/租赁融资—云厂商资本开支”的正向飞轮。一旦资本市场开始重新审视算力折旧周期与终端推理 ROI，数据中心项目融资成本将迅速抬升。对基础设施与云架构团队而言，未来 12 个月的胜负手将从“盲目抢卡扩集群”转向“提升推理吞吐性价比、混合精度量化与异构算力调度”。'
      || char(10) || char(10)
      || '讨论引导：你认为 2027 年全球 AI 数据中心资本开支会如 Burry 预测那样见顶回落，还是会在推理应用爆发下继续加速扩张？'
      || char(10) || char(10)
      || '#英伟达 #AI算力 #基础设施 #资本市场'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- 動區動趨: https://www.blocktempo.com/michael-burry-new-yorker-ai-bubble-busted-nvidia-financing/',
    'https://image.blocktempo.com/2026/12/image-44.jpg',
    '[{"url":"https://image.blocktempo.com/2026/12/image-44.jpg","alt":"动区动趋报道大空头 Michael Burry 评论 AI 泡沫与英伟达算力基建融资风险配图"}]',
    '["英伟达","AI算力","基础设施","资本市场"]',
    'zh',
    0,
    0,
    '2026-12-29T06:01:00.000Z',
    '2026-12-29T06:01:00.000Z'
  ),
  (
    'trend_20261229_0600_ai_hackers_target_china_payment_institutions_banks_pqc',
    'official_trends',
    'AI 骇客冲击金融支付链路：逾 50 家支付结算账户受波及，大型银行加码 PQC 与资安投入'
      || char(10) || char(10)
      || '据钜亨网（cnyes）报道，AI 驱动的自动化网络攻击正加速威胁金融体系，报道称已有超过 50 家第三方支付结算账户遭遇入侵波及，部分企业损失达数百万元人民币。面对新型威胁，工行、农行、建行等大型商业银行计划在 2027 年将信息安全预算提升 10% 至 15%，并加快布局抗量子加密（PQC）技术。'
      || char(10) || char(10)
      || '深度观察：AI 攻击工具将漏洞扫描、社会工程与资金链路试探压缩到分钟级，第三方支付接口与外围结算通道往往成为整个金融防线中最薄弱的环节。头部银行同步追加安全预算并提前部署后量子密码（PQC），反映出金融安全架构正在从“事后补丁”转向“抗 AI 自动化对抗 + 抗量子长期加密”的双重升级。'
      || char(10) || char(10)
      || '讨论引导：面对 AI 自动化渗透与“先窃取、后解密”的量子威胁，支付与金融科技团队应优先改造哪一层风控或加密基建？'
      || char(10) || char(10)
      || '#AI安全 #金融安全 #后量子密码 #网络安全'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- 鉅亨網: https://m.cnyes.com/news/id/6706851',
    'https://cimg.cnyes.cool/prod/news/6706851/o/eb133f408d5c866e516a2c52b6c443da.jpg',
    '[{"url":"https://cimg.cnyes.cool/prod/news/6706851/o/eb133f408d5c866e516a2c52b6c443da.jpg","alt":"钜亨网报道 AI 骇客波及逾五十家支付机构及大型银行加码抗量子加密投入配图"}]',
    '["AI安全","金融安全","后量子密码","网络安全"]',
    'zh',
    0,
    0,
    '2026-12-29T06:02:00.000Z',
    '2026-12-29T06:02:00.000Z'
  ),
  (
    'trend_20261229_0600_singapore_endowus_third_party_vendor_data_breach',
    'official_trends',
    '新加坡数字理财平台 Endowus 披露数据泄露：第三方安全事件致客户姓名与券商账号遭未授权下载'
      || char(10) || char(10)
      || '据亚洲新闻台（CNA）报道，新加坡知名数字财富管理平台 Endowus 向受影响客户发送通知，确认因第三方供应商安全事件，包括客户电子邮箱、姓名及券商账户编号在内的资料遭到未授权访问与下载。事件迅速引发新加坡金融科技行业对供应链安全的高度关注。'
      || char(10) || char(10)
      || '深度观察：金融科技平台自身的核心账务系统往往防护严密，但客户关系管理、文档处理、邮件推送与 KYC 等外包 SaaS 供应商却频繁成为“供应链侧翼突破口”。工程落地层面，企业必须在对外同步客户数据时严格执行最小化原则（Data Minimization）、字段级令牌化（Tokenization）与短期访问凭证，避免单家外围供应商失陷演变为全量客户资料外泄。'
      || char(10) || char(10)
      || '讨论引导：在金融与 SaaS 架构中，你认为限制第三方供应商数据访问半径最有效的工程手段是什么？'
      || char(10) || char(10)
      || '#数据泄露 #供应链安全 #金融科技 #新加坡'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- CNA: https://www.channelnewsasia.com/singapore/endowus-data-breach-personal-information-funds-6740586',
    'https://dam.mediacorp.sg/image/upload/s--chb9hOVB--/c_crop,h_1125,w_2000,x_0,y_39/c_fill,g_auto,h_676,w_1200/f_auto,q_auto/v1/mediacorp/cna/image/2026/12/29/endowus.jpg?itok=DX_Q3dMd',
    '[{"url":"https://dam.mediacorp.sg/image/upload/s--chb9hOVB--/c_crop,h_1125,w_2000,x_0,y_39/c_fill,g_auto,h_676,w_1200/f_auto,q_auto/v1/mediacorp/cna/image/2026/12/29/endowus.jpg?itok=DX_Q3dMd","alt":"亚洲新闻台报道新加坡理财平台 Endowus 因第三方供应商安全事件发生客户数据泄露配图"}]',
    '["数据泄露","供应链安全","金融科技","新加坡"]',
    'zh',
    0,
    0,
    '2026-12-29T06:03:00.000Z',
    '2026-12-29T06:03:00.000Z'
  ),
  (
    'trend_20261229_0600_singapore_cna_agentic_offensive_frameworks_cyberattacks',
    'official_trends',
    '新加坡点名 ARTEX、CyberStrikeAI 与 Cairn：拆解“智能体攻击框架”如何武器化'
      || char(10) || char(10)
      || '据亚洲新闻台（CNA）深度解析，新加坡监管与安全机构近期将 ARTEX、CyberStrikeAI 及 Cairn 点名为卷入多起数据泄露事件的 AI 赋能攻击工具。安全专家向 CNA 详细解释了这类智能体攻击框架（Agentic Offensive Frameworks）如何自主串联侦察、漏洞利用与横向移动步骤，大幅降低复杂入侵门槛。'
      || char(10) || char(10)
      || '深度观察：当攻防对抗从“单次脚本自动化”迈入“AI 智能体自主编排（Agentic Orchestration）”，攻击者不再需要手动编写每一条渗透命令，而是由大模型根据目标环境实时反馈动态调整攻击路径。防御侧若仍停留在静态规则与人工工单响应，将在响应时间（MTTR）上全面落败，亟需以同等自治度的 AI 防御编排与零信任微隔离来压缩攻击驻留窗口。'
      || char(10) || char(10)
      || '讨论引导：面对 ARTEX 这类自主决策的 AI 攻击框架，企业安全运营中心（SOC）是否必须引入 AI 自动阻断来对抗 AI 攻击？'
      || char(10) || char(10)
      || '#AI安全 #AIAgent #网络安全 #新加坡'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- CNA: https://www.channelnewsasia.com/singapore/agentic-offensive-frameworks-ai-hack-cyberattack-6740691',
    'https://dam.mediacorp.sg/image/upload/s--nmfW7Cmb--/c_crop,h_1111,w_1975,x_13,y_1/c_fill,g_auto,h_676,w_1200/f_auto,q_auto/v1/mediacorp/cna/image/2026/12/16/istock-2235335137.jpg?itok=6OXuuDMS',
    '[{"url":"https://dam.mediacorp.sg/image/upload/s--nmfW7Cmb--/c_crop,h_1111,w_1975,x_13,y_1/c_fill,g_auto,h_676,w_1200/f_auto,q_auto/v1/mediacorp/cna/image/2026/12/16/istock-2235335137.jpg?itok=6OXuuDMS","alt":"亚洲新闻台解析 ARTEX 等智能体攻击框架如何用于自动化网络入侵配图"}]',
    '["AI安全","AIAgent","网络安全","新加坡"]',
    'zh',
    0,
    0,
    '2026-12-29T06:04:00.000Z',
    '2026-12-29T06:04:00.000Z'
  ),
  (
    'trend_20261229_0600_wyoming_governor_state_of_emergency_cyberattacks',
    'official_trends',
    '美国怀俄明州因持续网络攻击宣布进入紧急状态，多处州政府网站被迫下线'
      || char(10) || char(10)
      || '据 WyomingNews.com 报道，美国怀俄明州州长 Mark Gordon 在周一召开的新闻发布会上正式宣布全州进入紧急状态，以应对最新一波导致包括州政府门户在内的多个公共服务网站被迫下线的网络攻击事件，从而调动跨部门应急资源展开溯源与系统恢复。'
      || char(10) || char(10)
      || '深度观察：地方政府数字政务门户通常面临预算有限、遗留 Web 应用繁多与运维团队精简的结构性矛盾，极易在节假日期间成为勒索软件或分布式拒绝服务攻击的目标。将网络安全事件提升至州级紧急状态，既能打通跨机构隔离与备份恢复授权，也再次提醒公共基础设施运维方必须将离线不可变备份（Immutable Backup）与最小可用静态降级页纳入常态演练。'
      || char(10) || char(10)
      || '讨论引导：公共政务网站在遭遇持续网络攻击时，你认为应优先彻底断网止损，还是通过边缘 CDN 降级为只读静态服务维持基本信息发布？'
      || char(10) || char(10)
      || '#网络安全 #数字政务 #应急响应 #公共安全'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- WyomingNews.com: https://www.wyomingnews.com/news/local_news/gordon-declares-state-of-emergency-in-response-to-cyberattacks/article_bbf92ec9-1fa8-46a6-9582-4ef95e09568f.html',
    'https://bloximages.chicago2.vip.townnews.com/wyomingnews.com/content/tncms/assets/v3/editorial/7/39/73924b40-12ef-43b5-8554-aa027667485b/6b32f52124347.image.jpg?crop=1765%2C927%2C0%2C123&resize=1200%2C630&order=crop%2Cresize',
    '[{"url":"https://bloximages.chicago2.vip.townnews.com/wyomingnews.com/content/tncms/assets/v3/editorial/7/39/73924b40-12ef-43b5-8554-aa027667485b/6b32f52124347.image.jpg?crop=1765%2C927%2C0%2C123&resize=1200%2C630&order=crop%2Cresize","alt":"WyomingNews 报道怀俄明州州长因多处政府网站遭遇网络攻击宣布进入紧急状态配图"}]',
    '["网络安全","数字政务","应急响应","公共安全"]',
    'zh',
    0,
    0,
    '2026-12-29T06:05:00.000Z',
    '2026-12-29T06:05:00.000Z'
  ),
  (
    'trend_20261229_0600_gta6_unreleased_reduce_vignette_setting_patch',
    'official_trends',
    '《GTA 6》未发布“降低暗角”画质选项曝光，预计随后续补丁回应玩家高频吐槽'
      || char(10) || char(10)
      || '据 Beebom 报道，《GTA 6》一项尚未正式发布的“降低暗角（Reduce Vignetting）”显示设置片段近日在社区流出，据称将在未来版本更新中推送，以直接回应大量玩家对画面边缘暗角过重影响视野清晰度的集中反馈。'
      || char(10) || char(10)
      || '深度观察：现代 3A 大作的后处理管线（Post-Processing Pipeline）为了追求电影感，常默认叠加暗角、色差、胶片颗粒与动态模糊，但高刷新率 OLED 与超宽屏普及后，这类强制滤镜反而更容易诱发视觉疲劳。将每一项后处理特效拆分为独立可调开关，不仅几乎零性能开销，更是提升无障碍体验（Accessibility）与玩家口碑性价比最高的产品工程细节。'
      || char(10) || char(10)
      || '讨论引导：玩大型 3A 游戏时，你进设置菜单第一个关掉的后处理特效通常是暗角、动态模糊，还是胶片颗粒？'
      || char(10) || char(10)
      || '#GTA6 #游戏开发 #开放世界 #产品设计'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Beebom: https://beebom.com/gta-6-unreleased-reduce-vignette-setting-revealed/',
    'https://static.beebom.com/wp-content/uploads/2026/12/jason-and-lucia-with-gta-6-settings.jpeg',
    '[{"url":"https://static.beebom.com/wp-content/uploads/2026/12/jason-and-lucia-with-gta-6-settings.jpeg","alt":"Beebom 报道《GTA 6》未发布降低暗角画质选项曝光预计随补丁上线配图"}]',
    '["GTA6","游戏开发","开放世界","产品设计"]',
    'zh',
    0,
    0,
    '2026-12-29T06:06:00.000Z',
    '2026-12-29T06:06:00.000Z'
  ),
  (
    'trend_20261229_0600_twitch_marbles_on_stream_review_bombed_generative_ai',
    'official_trends',
    'Twitch 热门互动游戏《Marbles on Stream》披露使用生成式 AI 后遭差评轰炸与主播抵制'
      || char(10) || char(10)
      || '据 OpenCritic 报道，深受直播社区欢迎的互动游戏《Marbles on Stream》在圣诞节期间披露其开发流程引入了生成式 AI 后，迅速遭遇玩家大规模差评轰炸，并引发多名 Twitch 主播公开抵制，再次点燃游戏圈围绕 AI 资产合规与透明度的争议。'
      || char(10) || char(10)
      || '深度观察：依赖主播生态与社区粘性的轻量化互动游戏，其核心壁垒并非高昂引擎技术，而是创作者与观众的信任关系。在平台逐步强制要求披露生成式 AI 使用比例的当下，若开发商仅在事后被动披露而缺乏清晰的原创美术边界与社区沟通，极易触发创作者群体性“用脚投票”。如何在降本增效与维护社区创作伦理之间划定透明规范，已成为独立与中小工作室的必答题。'
      || char(10) || char(10)
      || '讨论引导：如果一款游戏的非核心配图或文案使用了生成式 AI，只要明确标注披露，你能接受吗，还是更倾向完全禁用？'
      || char(10) || char(10)
      || '#游戏开发 #人工智能 #内容生态 #AI治理'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- OpenCritic: https://opencritic.com/news/42295/popular-twitch-game-marbles-on-stream-is-being-review-bombed',
    'https://img.opencritic.com/article/o/DYuhaITISg9bFHXyACZmY4PccV8nNRWk.jpg',
    '[{"url":"https://img.opencritic.com/article/o/DYuhaITISg9bFHXyACZmY4PccV8nNRWk.jpg","alt":"OpenCritic 报道 Twitch 热门游戏 Marbles on Stream 披露使用生成式 AI 后遭差评轰炸配图"}]',
    '["游戏开发","人工智能","内容生态","AI治理"]',
    'zh',
    0,
    0,
    '2026-12-29T06:07:00.000Z',
    '2026-12-29T06:07:00.000Z'
  ),
  (
    'trend_20261229_0600_pokemon_winds_and_waves_gameplay_leak_game_freak',
    'official_trends',
    '圣诞节实机片段泄露后，Game Freak 回应《宝可梦 风与浪》开发“势头强劲”'
      || char(10) || char(10)
      || '据 Eurogamer 报道，在疑似《宝可梦 风与浪》（Pokémon Winds and Waves）的实机演示视频于圣诞节当天在网络流传后，Game Freak 核心制作人大森滋（Shigeru Ohmori）对外表示新作开发目前正“势头强劲（going strong）”，试图在泄露风波后稳住玩家预期。'
      || char(10) || char(10)
      || '深度观察：顶级游戏 IP 在研发中后期屡遭构建包或实机视频泄露，暴露出跨地域外包协作、测试机分发与内部构建流水线在水印溯源与权限隔离上的长期难题。与此同时，早期未优化的开发构建往往画面粗糙，一旦在社交平台脱离语境传播，极易提前透支玩家信心，促使大厂不得不加快建立更严格的二进制隐式水印（Forensic Watermarking）与快速公关响应机制。'
      || char(10) || char(10)
      || '讨论引导：看到尚未完成优化的早期游戏泄露片段时，你会把它当作提前解馋的参考，还是认为泄露反而破坏了正式发布的惊喜感？'
      || char(10) || char(10)
      || '#游戏开发 #游戏IP #数据安全 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Eurogamer.net: https://www.eurogamer.net/pokemon-winds-waves-development-going-strong-gameplay-leak',
    'https://assetsio.gnwcdn.com/pokemon-winds-waves-starters.jpg?width=1200&height=630&fit=crop&enable=upscale&auto=webp',
    '[{"url":"https://assetsio.gnwcdn.com/pokemon-winds-waves-starters.jpg?width=1200&height=630&fit=crop&enable=upscale&auto=webp","alt":"Eurogamer 报道 Game Freak 回应《宝可梦 风与浪》圣诞节实机泄露事件配图"}]',
    '["游戏开发","游戏IP","数据安全","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-29T06:08:00.000Z',
    '2026-12-29T06:08:00.000Z'
  ),
  (
    'trend_20261229_0600_actor_sues_rockstar_games_gta6_boobie_likeness',
    'official_trends',
    '演员起诉 Rockstar Games：指控《GTA 6》主要角色“Boobie”违约使用其肖像'
      || char(10) || char(10)
      || '据 TMZ 报道，一名演员近日正式起诉游戏大厂 Rockstar Games，指控对方在《Grand Theft Auto VI》中将自己的肖像特征用于主要角色“Boobie”，并称该做法违反了双方此前签署的协议条款。这起诉讼让超写实数字角色制作中的肖像权边界再次成为焦点。'
      || char(10) || char(10)
      || '深度观察：随着 3D 面部扫描、动捕数据复刻与高拟真渲染成为 3A 游戏标配，演员的“数字替身”与声音/肖像授权早已超越传统演艺合同的覆盖范围。对游戏与数字人研发团队而言，建立覆盖角色二次改编、衍生宣传、跨代引擎重制及 AI 驱动表情的精细化数字资产版权台账（Asset Rights Ledger），正成为规避高额发售前夕诉讼的必要工程与法务基建。'
      || char(10) || char(10)
      || '讨论引导：在超写实游戏角色与数字人时代，你认为演员的动捕与面部扫描授权应当按单个作品严格限定，还是允许厂商跨衍生内容复用？'
      || char(10) || char(10)
      || '#GTA6 #游戏开发 #隐私保护 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- TMZ: https://www.tmz.com/2026/12/28/rockstar-games-sued-by-actor-over-gta-vi/',
    'https://imagez.tmz.com/image/dc/16by9/2026/12/28/dcd608cbf30148c79a45f5b405a40d57_xl.jpg',
    '[{"url":"https://imagez.tmz.com/image/dc/16by9/2026/12/28/dcd608cbf30148c79a45f5b405a40d57_xl.jpg","alt":"TMZ 报道演员起诉 Rockstar Games 指控《GTA 6》角色 Boobie 违约使用其肖像配图"}]',
    '["GTA6","游戏开发","隐私保护","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-29T06:09:00.000Z',
    '2026-12-29T06:09:00.000Z'
  ),
  (
    'trend_20261229_0600_google_maps_timeline_chatgpt_travel_wrapped_2026',
    'official_trends',
    'Google Maps Timeline 年终回顾走红：用户用 ChatGPT 提示词生成 2026 电影感旅行轨迹'
      || char(10) || char(10)
      || '据 Jagran Josh 报道，岁末年初之际，“Google Maps Timeline 年终旅行回顾（Travel Wrapped 2026）”在社交平台迅速走红。大量用户导出自己的地图时间线足迹，并借助结构化 ChatGPT 提示词生成电影感、公路旅行或浪漫主题的年度旅程摘要与短视频脚本。'
      || char(10) || char(10)
      || '深度观察：从 Spotify Wrapped 到 Google Maps + ChatGPT 二创热潮，“个人历史行为数据 + 生成式 AI 叙事包装”已成为消费级应用年末最强的自然裂变引擎。但值得产品与隐私工程师警惕的是，位置时间线属于高度敏感的个人轨迹数据——用户若将原始 JSON 直接粘贴进公有云对话窗口，极易暴露常驻家庭与办公坐标，未来端侧 AI 本地脱敏汇总将是更安全的演进方向。'
      || char(10) || char(10)
      || '讨论引导：你会把自己的年度地图轨迹或消费记录交给 AI 生成年终总结吗，还是更在意位置隐私留在本地设备？'
      || char(10) || char(10)
      || '#Google #ChatGPT #AI应用 #内容生态'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Jagran Josh: https://www.jagranjosh.com/general-knowledge/google-maps-timeline-trend-chatgpt-prompts-to-create-viral-google-maps-timeline-in-different-themes-1820015338-1',
    'https://img.jagranjosh.com/images/2026/12/28/template/image/chatgpt-prompt-to-create-Google-Maps-Timeline-Trend-1798455766319.webp',
    '[{"url":"https://img.jagranjosh.com/images/2026/12/28/template/image/chatgpt-prompt-to-create-Google-Maps-Timeline-Trend-1798455766319.webp","alt":"Jagran Josh 报道用户结合 Google Maps Timeline 与 ChatGPT 提示词制作 2026 旅行回顾配图"}]',
    '["Google","ChatGPT","AI应用","内容生态"]',
    'zh',
    0,
    0,
    '2026-12-29T06:10:00.000Z',
    '2026-12-29T06:10:00.000Z'
  ),
  (
    'trend_20261229_0600_spider_man_brand_new_day_extended_cut_netflix',
    'official_trends',
    '2026 漫威年度票房冠军《蜘蛛侠：崭新之日》加长版登陆 Netflix，新增 10 分钟剧情联动'
      || char(10) || char(10)
      || '据 Collider 报道，作为 2026 年漫威票房最高影片，《蜘蛛侠：崭新之日》（Spider-Man: Brand New Day）于 12 月 29 日正式上线美国区 Netflix，并附带长达 10 分钟的新增未公映片段，其中包含与后续大片《复仇者联盟：末日》的新剧情衔接。'
      || char(10) || char(10)
      || '深度观察：流媒体平台与好莱坞制片厂的窗口期博弈正在演化出新玩法——不再只是简单把院线公映版搬上流媒体，而是通过“流媒体独占加长剪辑版 + 宇宙联动彩蛋”制造二次传播高峰，精准拉动圣诞与元旦档期的会员续费与老片回流观看时长。'
      || char(10) || char(10)
      || '讨论引导：你更支持流媒体上线院线大片的“独占加长版”，还是希望在电影院就能一次性看到最完整的导演剪辑内容？'
      || char(10) || char(10)
      || '#Netflix #流媒体 #影视工业 #内容生态'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Collider: https://collider.com/spider-man-brand-new-day-extended-cut-release-date-netflix/',
    'https://static0.colliderimages.com/wordpress/wp-content/uploads/2026/08/spider-man-brand-new-day-sadie-sink-jean-gray-1.jpeg?w=1200&h=675&fit=crop',
    '[{"url":"https://static0.colliderimages.com/wordpress/wp-content/uploads/2026/08/spider-man-brand-new-day-sadie-sink-jean-gray-1.jpeg?w=1200&h=675&fit=crop","alt":"Collider 报道《蜘蛛侠：崭新之日》加长版登陆 Netflix 新增十分钟联动片段配图"}]',
    '["Netflix","流媒体","影视工业","内容生态"]',
    'zh',
    0,
    0,
    '2026-12-29T06:11:00.000Z',
    '2026-12-29T06:11:00.000Z'
  ),
  (
    'trend_20261229_0600_fed_rate_hike_room_limited_gold_2027_outlook',
    'official_trends',
    '机构展望 2027 黄金走势：美联储进一步紧缩空间受限，金价或先整理后重启多头'
      || char(10) || char(10)
      || '据 Yahoo 股市援引 MoneyDJ 新闻报道，GraniteShares 执行长 Will Rhind 指出，由于美联储短期内仍维持偏紧缩倾向，预计 2027 年初国际金价将在每盎司 3,600 美元下方震荡整理；但随着继续加息空间逐渐受限、叠加能源价格回落缓和通胀压力，货币政策年内转向有望为黄金重开多头行情创造条件。'
      || char(10) || char(10)
      || '深度观察：在高利率尾声与地缘不确定性交织的宏观环境下，黄金与科技成长股的定价均高度敏感于实际利率预期与美联储路径信号。对于跨境科技企业与研发投入密集型公司而言，利率周期拐点不仅影响贵金属避险配置，更直接决定 2027 年二级市场估值折现率与一级市场美元融资窗口的冷暖。'
      || char(10) || char(10)
      || '讨论引导：展望 2027 年宏观环境，你更看好黄金等避险资产的防御价值，还是认为利率企稳后科技成长板块弹性更大？'
      || char(10) || char(10)
      || '#资本市场 #全球经济 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Yahoo股市: https://tw.stock.yahoo.com/news/%E8%81%AF%E6%BA%96%E6%9C%83%E5%8D%87%E6%81%AF%E7%A9%BA%E9%96%93%E9%80%90%E6%BC%B8%E5%8F%97%E9%99%90-%E9%BB%83%E9%87%91%E6%88%96%E9%87%8D%E5%95%9F%E5%A4%9A%E9%A0%AD%E8%A1%8C%E6%83%85-021700227.html',
    'https://s.yimg.com/lo/mysterio/api/82e30c40a462646bbda8d745313fab3f1cbd81b9d0d43e6d80ce020e68736ecb/lightyear_networkapi/resizefill_w1200%3Bquality_80%3Bformat_jpg/https%3A%2F%2Fmedia.zenfs.com%2Fko%2Fmoneydj.tw%2F518d8a49990176e01a06b23ac0407a7b.png_up.jpg',
    '[{"url":"https://s.yimg.com/lo/mysterio/api/82e30c40a462646bbda8d745313fab3f1cbd81b9d0d43e6d80ce020e68736ecb/lightyear_networkapi/resizefill_w1200%3Bquality_80%3Bformat_jpg/https%3A%2F%2Fmedia.zenfs.com%2Fko%2Fmoneydj.tw%2F518d8a49990176e01a06b23ac0407a7b.png_up.jpg","alt":"Yahoo 股市报道美联储升息空间受限与 2027 年黄金走势展望配图"}]',
    '["资本市场","全球经济","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-29T06:12:00.000Z',
    '2026-12-29T06:12:00.000Z'
  ),
  (
    'trend_20261229_0600_hk_winter_dehumidifier_drying_power_cost_test',
    'official_trends',
    '冬季抽湿机干衣电费实测低至 3 港元：控湿策略与压缩机能效成家电省电关键'
      || char(10) || char(10)
      || '据香港 01 报道，冬季日照不足且室内通风减慢，厚重外套与卫衣难干易生霉味。实测显示，在密闭小空间内搭配合理湿度阈值与空气循环，使用高能效抽湿机进行干衣的单次电费可低至约 3 港元，引发香港市民对家庭除湿干衣能效比的热议。'
      || char(10) || char(10)
      || '深度观察：随着变频压缩机、温湿度闭环传感与智能家居联动普及，家用除湿设备已从“高耗电粗放运转”升级为按露点与相对湿度自动调频的精细温控终端。通过将目标湿度精准锚定在 45%–55% 黄金区间并结合离线定时/功率监测，既能显著压低家庭冬季用电峰值，也体现出绿色节能消费电子在高频生活场景中的实用价值。'
      || char(10) || char(10)
      || '讨论引导：在潮湿或冬季难干衣的季节，你家里更常用抽湿机干衣、热泵烘干机，还是洗烘一体机？'
      || char(10) || char(10)
      || '#消费电子 #消费数码 #气候科技 #绿色能源'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- 香港01: https://global.hk01.com/%E6%95%B0%E7%A0%81%E7%94%9F%E6%B4%BB/60426600/%E5%86%AC%E5%A4%A9%E6%8A%BD%E6%B9%BF%E6%9C%BA%E5%B9%B2%E8%A1%A3%E7%94%B5%E8%B4%B9%E7%82%B9%E8%AE%A1-%E5%AE%9E%E6%B5%8B%E7%94%B5%E8%B4%B9%E4%BD%8E%E8%87%B33%E5%85%83-%E9%BB%84%E9%87%91%E6%B9%BF%E5%BA%A6%E5%8E%BB%E5%99%8F%E5%91%B3%E5%85%A8%E6%94%BB%E7%95%A5',
    'https://cdn.hk01.com/di/media/images/dw/20261228/1214281996302290944943750.jpeg/1X9IzfUe2XagEoEOiJMZniJQDY2D5HPVcJqp1nCaqdY',
    '[{"url":"https://cdn.hk01.com/di/media/images/dw/20261228/1214281996302290944943750.jpeg/1X9IzfUe2XagEoEOiJMZniJQDY2D5HPVcJqp1nCaqdY","alt":"香港01实测冬季抽湿机干衣电费与室内黄金湿度控制攻略配图"}]',
    '["消费电子","消费数码","气候科技","绿色能源"]',
    'zh',
    0,
    0,
    '2026-12-29T06:13:00.000Z',
    '2026-12-29T06:13:00.000Z'
  ),
  (
    'trend_20261229_0600_hk_new_years_eve_fireworks_special_transport_plan',
    'official_trends',
    '香港运输署公布 2026 除夕维港烟花汇演特别交通方案：分阶段封路与通宵轨交疏散'
      || char(10) || char(10)
      || '据香港特区政府新闻公报（info.gov.hk）消息，香港运输署于 12 月 28 日发布除夕（12 月 31 日）维多利亚港烟花汇演及跨年庆典特别交通与公共运输安排，涵盖港岛及九龙核心区多阶段道路封闭、巴士改道以及轨道交通延长/加密服务措施。'
      || char(10) || char(10)
      || '深度观察：跨年维港烟花汇演属于典型的“瞬时高密度峰值客流”城市调度场景，相当于现实世界中的百万级并发洪峰。香港交通管理部门通过提前 72 小时发布分时分区封控图层、引导市民优先使用大运量轨道交通，并结合实时客流监控动态切流，为高密度都市大型活动的公共安全与数字交通协同提供了成熟样板。'
      || char(10) || char(10)
      || '讨论引导：参加跨年烟花或大型演唱会后，你觉得最影响散场体验的是轨交运力、实时封路导航同步，还是现场人流分批引导？'
      || char(10) || char(10)
      || '#公共安全 #轨道交通 #数字政务 #基础设施'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- www.info.gov.hk: https://www.info.gov.hk/gia/general/202612/28/P2026122800521.htm',
    'https://gia.info.gov.hk/general/202612/28/P2026122800521_photo_1346906.jpg',
    '[{"url":"https://gia.info.gov.hk/general/202612/28/P2026122800521_photo_1346906.jpg","alt":"香港运输署公布 2026 除夕维多利亚港烟花汇演特别交通与封路安排示意图"}]',
    '["公共安全","轨道交通","数字政务","基础设施"]',
    'zh',
    0,
    0,
    '2026-12-29T06:14:00.000Z',
    '2026-12-29T06:14:00.000Z'
  ),
  (
    'trend_20261229_0600_aldi_sued_bresser_home_weather_station_tech',
    'official_trends',
    '德国 Aldi Süd 上架高性价比家用气象监测站：低门槛室内外环境传感硬件走红'
      || char(10) || char(10)
      || '据德国科技媒体 Giga 报道，零售巨头 Aldi Süd 近日推出一款平价 Bresser 室内外气象监测站，帮助家庭用户实时掌握室内外温湿度与天气趋势，凭借高实用性与亲民定价迅速登上德国热搜。'
      || char(10) || char(10)
      || '深度观察：在欧洲能源成本敏感与冬季供暖精细化管理的大背景下，能够直观监测室内外温湿度与通风时机的独立环境传感硬件持续热销。相比强依赖云端订阅的复杂智能家居方案，这类开箱即用、低功耗、本地直显的环境传感终端在家庭节能、防霉与老人友好体验上反而展现出极强的生命力。'
      || char(10) || char(10)
      || '讨论引导：在家用温湿度和环境监测设备上，你更喜欢带独立屏幕的本地小硬件，还是接入手机 App 的物联网传感器？'
      || char(10) || char(10)
      || '#消费电子 #消费数码 #硬科技 #气候科技'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Giga: https://www.giga.de/tech/aldi-verkauft-heute-ein-geraet-das-in-jedem-haushalt-mindestens-einmal-stehen-sollte--01MA260J8XGV886MG30N14QHNN',
    'https://static.giga.de/02/73/66/b1fd7118f93a7facf904ec3a13_ZmMgODAwMDgwMDBmZmZmIDEyMDAgNjc1IHUDMDNiZDE5N2MwYzE=.png',
    '[{"url":"https://static.giga.de/02/73/66/b1fd7118f93a7facf904ec3a13_ZmMgODAwMDgwMDBmZmZmIDEyMDAgNjc1IHUDMDNiZDE5N2MwYzE=.png","alt":"Giga 报道德国 Aldi Süd 推出平价 Bresser 家用室内外气象监测站配图"}]',
    '["消费电子","消费数码","硬科技","气候科技"]',
    'zh',
    0,
    0,
    '2026-12-29T06:15:00.000Z',
    '2026-12-29T06:15:00.000Z'
  ),
  (
    'trend_20261229_0600_daily_walnuts_ldl_cholesterol_study_4600_adults',
    'official_trends',
    '逾 4,600 名成人医学研究证实：每日一小把核桃可显著改善三项血脂指标'
      || char(10) || char(10)
      || '据香港 01 报道，一项涵盖超过 4,600 名成人的大型医学研究证实，每天规律食用一小把核桃可显著降低体内“坏胆固醇（LDL）”并改善多项心血管相关指标，临床医生亦在报道中给出了更易坚持的日常搭配建议。'
      || char(10) || char(10)
      || '深度观察：对长期久坐、高频熬夜排障的工程师与互联网从业者而言，体检报告中的低密度脂蛋白（LDL）偏高几乎是最常见的健康预警信号。相比复杂难坚持的极端节食方案，借助大样本循证营养学结论，在日常工位零食中用定量坚果替代高糖精制碳水，是典型的“低摩擦、高复利”个人健康习惯优化。'
      || char(10) || char(10)
      || '讨论引导：平时写代码或加班时，你的工位常备健康零食是原味坚果、黑咖啡，还是水果酸奶？'
      || char(10) || char(10)
      || '#行业观察 #内容生态'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- 香港01: https://global.hk01.com/%E5%81%A5%E5%BA%B7Easy/60395824/%E6%AF%8F%E6%97%A5%E4%B8%80%E6%8A%8A%E6%A0%B8%E6%A1%83%E9%99%8D%E5%9D%8F%E8%83%86%E5%9B%BA%E9%86%87-%E7%A0%94%E7%A9%B6%E5%AE%9E%E6%B5%8B3%E6%8C%87%E6%A0%87%E6%98%BE%E8%91%97%E6%94%B9%E5%96%84-%E5%8C%BB%E7%94%9F%E6%95%99%E4%B8%A4%E6%AC%BE%E5%90%83%E6%B3%95',
    'https://cdn.hk01.com/di/media/images/dw/20261002/1182737808532443136029317.jpeg/p9d2P-pCEizolIOwyZ5dsL7tDObu37H6a5pvzWuab80',
    '[{"url":"https://cdn.hk01.com/di/media/images/dw/20261002/1182737808532443136029317.jpeg/p9d2P-pCEizolIOwyZ5dsL7tDObu37H6a5pvzWuab80","alt":"香港01报道逾四千六百人研究证实每日食用核桃有助降低坏胆固醇配图"}]',
    '["行业观察","内容生态"]',
    'zh',
    0,
    0,
    '2026-12-29T06:16:00.000Z',
    '2026-12-29T06:16:00.000Z'
  ),
  (
    'trend_20261229_0600_japan_anime_trend_awards_2026_jujutsu_kaisen_grand_prize',
    'official_trends',
    '日本 2026 年度动画趋势大奖揭晓：《咒术回战》力压群雄夺得年度第一大奖'
      || char(10) || char(10)
      || '据 Comic Book Resources（CBR）报道，日本 2026 年度动画趋势大奖（Japan Anime Trend Awards）正式揭晓最终结果，人气作品《咒术回战》（Jujutsu Kaisen）凭借全年居高不下的社交讨论度与播出表现，击败多部热门番剧摘得年度总冠军大奖。'
      || char(10) || char(10)
      || '深度观察：如今日本动画产业的商业衡量标尺已从传统的 BD/DVD 光盘销量，彻底迁移至“全球流媒体同步播映 + 社媒实时热搜趋势 + 跨媒介联名变现”。能够在全球多个地区同时维持高强度话题裂变的头部 IP，正吸引越来越多海外流媒体资本直接介入制作委员会，重塑动画工业的制作周期与宣发节奏。'
      || char(10) || char(10)
      || '讨论引导：回顾 2026 年追过的动画番剧，你心目中的年度最佳是《咒术回战》，还是另有其他黑马作品？'
      || char(10) || char(10)
      || '#内容生态 #影视工业 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Comic Book Resources: https://www.cbr.com/japan-anime-trend-awards-grand-prize-jujutsu-kaisen/',
    'https://static0.cbrimages.com/wordpress/wp-content/uploads/2026/12/frieren-beyond-journey-s-end-jujutsu-kaisen-my-hero-academia.jpg?w=1600&h=900&fit=crop',
    '[{"url":"https://static0.cbrimages.com/wordpress/wp-content/uploads/2026/12/frieren-beyond-journey-s-end-jujutsu-kaisen-my-hero-academia.jpg?w=1600&h=900&fit=crop","alt":"CBR 报道《咒术回战》荣获日本 2026 年度动画趋势大奖第一名配图"}]',
    '["内容生态","影视工业","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-29T06:17:00.000Z',
    '2026-12-29T06:17:00.000Z'
  ),
  (
    'trend_20261229_0600_singapore_budget_2027_feb_12_livestream_mof',
    'official_trends',
    '新加坡宣布 2027 财年预算案将于 2 月 12 日发表，全程电视与官网同步直播'
      || char(10) || char(10)
      || '据亚洲新闻台（CNA）报道，新加坡财政部宣布，财政部第二部长 Jeffrey Siow 将于 2027 年 2 月 12 日发表新加坡 2027 财年政府预算案（Budget 2027）。届时预算案声明将通过电视、广播以及新加坡预算案官方网站进行全程同步直播。'
      || char(10) || char(10)
      || '深度观察：作为亚太地区重要的科技总部与金融枢纽，新加坡年度财政预算案历来是观察区域 AI 产业补贴、企业数字化转型激励、数据中心绿色能源政策以及科技人才签证风向的关键风向标。官网同步流媒体直播与结构化数字政务发布机制，也让跨国企业与研究机构能够第一时间解析政策条款并调整年度资源配置。'
      || char(10) || char(10)
      || '讨论引导：对于即将到来的新加坡 2027 财年预算案，你最关注 AI 与数字经济补贴、企业税务激励，还是民生生活成本支持？'
      || char(10) || char(10)
      || '#新加坡 #全球经济 #数字政务 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- CNA: https://www.channelnewsasia.com/singapore/budget-2027-feb-12-mof-jeffrey-siow-6740496',
    'https://dam.mediacorp.sg/image/upload/s--Xi0aMag0--/c_crop,h_720,w_1280,x_0,y_0/c_fill,g_auto,h_676,w_1200/f_auto,q_auto/v1/mediacorp/cna/image/2026/11/03/1793681234-image.jpg?itok=co4idjHx',
    '[{"url":"https://dam.mediacorp.sg/image/upload/s--Xi0aMag0--/c_crop,h_720,w_1280,x_0,y_0/c_fill,g_auto,h_676,w_1200/f_auto,q_auto/v1/mediacorp/cna/image/2026/11/03/1793681234-image.jpg?itok=co4idjHx","alt":"亚洲新闻台报道新加坡宣布 2027 财年政府预算案将于 2 月 12 日发表配图"}]',
    '["新加坡","全球经济","数字政务","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-29T06:18:00.000Z',
    '2026-12-29T06:18:00.000Z'
  ),
  (
    'trend_20261229_0600_detroit_lions_hold_off_giants_gibbs_nfc_north_showdown',
    'official_trends',
    'NFL 周一焦点战：Jahmyr Gibbs 两度达阵助底特律雄狮力克巨人，锁定 NFC 北区榜首对决'
      || char(10) || char(10)
      || '据《卫报》（The Guardian）报道，在最新一场 NFL 周一橄榄球之夜（Monday Night Football）较量中，跑卫 Jahmyr Gibbs 冲球 94 码并贡献两次达阵，帮助底特律雄狮队（Detroit Lions）顶住纽约巨人队（New York Giants）末节反扑，成功赢得与芝加哥熊队争夺 NFC 北区头名的关键卡位战。'
      || char(10) || char(10)
      || '深度观察：现代 NFL 赛事已深度融合次世代运动传感（Next Gen Stats）与实时战术分析——从跑卫冲球路线加速曲线到四档进攻胜率模型，高频数据采集与低延迟流媒体转播叠加，正把传统体育观赛改造成高度交互的“数据可视化 + 实时讨论”综合内容体验。'
      || char(10) || char(10)
      || '讨论引导：观看顶级职业体育直播时，你更喜欢纯净的现场转播画面，还是叠加实时胜率、跑动热图等数据面板的增强视图？'
      || char(10) || char(10)
      || '#内容生态 #流媒体 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- The Guardian: https://www.theguardian.com/sport/2026/dec/28/detroit-lions-new-york-giants-jahmyr-gibbs-monday-night-football',
    'https://i.guim.co.uk/img/media/95f366a7d552b93d780a9fcd4fe5be976324c61c/169_0_3305_2644/master/3305.jpg?width=1200&height=630&quality=85&auto=format&fit=crop&precrop=40:21,offset-x50,offset-y0&overlay-align=bottom%2Cleft&overlay-width=100p&overlay-base64=L2ltZy9zdGF0aWMvb3ZlcmxheXMvdGctZGVmYXVsdC5wbmc&enable=upscale&s=b19e03e9b683d948ba1844013a4809ea',
    '[{"url":"https://i.guim.co.uk/img/media/95f366a7d552b93d780a9fcd4fe5be976324c61c/169_0_3305_2644/master/3305.jpg?width=1200&height=630&quality=85&auto=format&fit=crop&precrop=40:21,offset-x50,offset-y0&overlay-align=bottom%2Cleft&overlay-width=100p&overlay-base64=L2ltZy9zdGF0aWMvb3ZlcmxheXMvdGctZGVmYXVsdC5wbmc&enable=upscale&s=b19e03e9b683d948ba1844013a4809ea","alt":"卫报报道 Jahmyr Gibbs 两度达阵助底特律雄狮队力克纽约巨人队配图"}]',
    '["内容生态","流媒体","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-29T06:19:00.000Z',
    '2026-12-29T06:19:00.000Z'
  ),
  (
    'trend_20261229_0600_wtt_commentators_award_harimoto_sun_yingsha_transparency',
    'official_trends',
    '乒乓球年度最佳评选引争议：张本美和力压孙颖莎获奖，球迷呼吁公开透明评选准则'
      || char(10) || char(10)
      || '据星岛头条报道，一档 WTT 官方评述员节目近日评选 2026 年度最佳奖项，世界排名第三的日本选手张本美和压倒女单“一姐”孙颖莎获评女子最佳，迅速在华语体育社区引发强烈争议。尽管该评选并非 WTT 官方正式奖项，但大批网民仍呼吁主办方公开具体评分维度与投票权重。'
      || char(10) || char(10)
      || '深度观察：在社交媒体高度放大争议的体育内容生态中，任何挂钩“官方评述”背书的榜单或年度奖项，只要缺乏公开可复现的评分公式与权重说明，就会在粉丝圈层引发信任反噬。从内容产品与社区运营视角看，将主观评选与客观数据指标（胜率、积分、大赛权重）清晰分栏展示，远比抛出一个黑箱结果更能建立长期公信力。'
      || char(10) || char(10)
      || '讨论引导：对于体育或科技领域的“年度最佳”评选，你更信任公开透明的量化数据榜单，还是专业评委的主观投票结果？'
      || char(10) || char(10)
      || '#内容生态 #产品设计 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- 星島頭條: https://www.stheadline.com/zh-hans/football-tips/3652550/%E4%B8%93%E6%A0%8F-%E4%BD%93%E5%9D%9B%E6%9D%82%E8%AE%BA%E5%BC%A0%E6%9C%AC%E7%BE%8E%E5%92%8C%E5%8E%8B%E5%AD%99%E9%A2%96%E8%8E%8E%E5%A4%BA%E5%B9%B4%E5%BA%A6%E6%9C%80%E4%BD%B3%E6%83%B9%E4%BA%89%E8%AE%AE-%E3%80%8CA%E8%B4%A7%E3%80%8D%E5%A5%96%E9%A1%B9%E4%B8%8D%E9%80%89%E4%B9%9F%E7%BD%A2',
    'https://image.hkhl.hk/f/1200p0/0x0/100/none/e86c7c8102a931660e6d3292313cc4e0/2026-12/Copy_of_KF_-_2026-12-28T102116_743.png',
    '[{"url":"https://image.hkhl.hk/f/1200p0/0x0/100/none/e86c7c8102a931660e6d3292313cc4e0/2026-12/Copy_of_KF_-_2026-12-28T102116_743.png","alt":"星岛头条报道乒乓球年度最佳评选争议与网民呼吁公开评选准则配图"}]',
    '["内容生态","产品设计","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-29T06:20:00.000Z',
    '2026-12-29T06:20:00.000Z'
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
  'trend_20261229_0600_michael_burry_ai_bubble_nvidia_infra_financing',
  'trend_20261229_0600_ai_hackers_target_china_payment_institutions_banks_pqc',
  'trend_20261229_0600_singapore_endowus_third_party_vendor_data_breach',
  'trend_20261229_0600_singapore_cna_agentic_offensive_frameworks_cyberattacks',
  'trend_20261229_0600_wyoming_governor_state_of_emergency_cyberattacks',
  'trend_20261229_0600_gta6_unreleased_reduce_vignette_setting_patch',
  'trend_20261229_0600_twitch_marbles_on_stream_review_bombed_generative_ai',
  'trend_20261229_0600_pokemon_winds_and_waves_gameplay_leak_game_freak',
  'trend_20261229_0600_actor_sues_rockstar_games_gta6_boobie_likeness',
  'trend_20261229_0600_google_maps_timeline_chatgpt_travel_wrapped_2026',
  'trend_20261229_0600_spider_man_brand_new_day_extended_cut_netflix',
  'trend_20261229_0600_fed_rate_hike_room_limited_gold_2027_outlook',
  'trend_20261229_0600_hk_winter_dehumidifier_drying_power_cost_test',
  'trend_20261229_0600_hk_new_years_eve_fireworks_special_transport_plan',
  'trend_20261229_0600_aldi_sued_bresser_home_weather_station_tech',
  'trend_20261229_0600_daily_walnuts_ldl_cholesterol_study_4600_adults',
  'trend_20261229_0600_japan_anime_trend_awards_2026_jujutsu_kaisen_grand_prize',
  'trend_20261229_0600_singapore_budget_2027_feb_12_livestream_mof',
  'trend_20261229_0600_detroit_lions_hold_off_giants_gibbs_nfc_north_showdown',
  'trend_20261229_0600_wtt_commentators_award_harimoto_sun_yingsha_transparency'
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
    'tt_20261229_0600_michael_burry_ai_bubble_nvidia_infra_financing',
    '2026-12-29:TW:michael-burry-ai-bubble-nvidia-infra-financing',
    'TW',
    'michael-burry-ai-bubble-nvidia-infra-financing',
    'michael burry warns ai bubble busted and nvidia threatens data center financing',
    '英伟达',
    '200+',
    200,
    96,
    '[{"title":"大賣空 Michael Burry：AI 泡沫已破，輝達已動搖 AI 基建融資","url":"https://www.blocktempo.com/michael-burry-new-yorker-ai-bubble-busted-nvidia-financing/","source":"動區動趨","snippet":"Michael Burry told The New Yorker that the AI bubble has burst and Nvidia''s challenges threaten data center financing, warning CapEx may peak within a year."}]',
    '動區動趨',
    'published',
    'trend_20261229_0600_michael_burry_ai_bubble_nvidia_infra_financing',
    '2026-12-29T06:01:00.000Z',
    '2026-12-29T06:01:00.000Z',
    '2026-12-29T06:01:00.000Z'
  ),
  (
    'tt_20261229_0600_ai_hackers_target_china_payment_institutions_banks_pqc',
    '2026-12-29:TW:ai-hackers-target-china-payment-institutions-banks-pqc',
    'TW',
    'ai-hackers-target-china-payment-institutions-banks-pqc',
    'ai hackers hit over 50 chinese payment institutions major banks boost pqc security spend',
    'AI安全',
    '200+',
    200,
    97,
    '[{"title":"AI駭客殺進中國金融圈！逾50家支付機構受波及 三大銀行急砸錢防堵","url":"https://m.cnyes.com/news/id/6706851","source":"鉅亨網","snippet":"AI-driven cyberattacks affected settlement accounts across over 50 payment institutions, prompting major Chinese banks to boost 2027 security spend and PQC adoption."}]',
    '鉅亨網',
    'published',
    'trend_20261229_0600_ai_hackers_target_china_payment_institutions_banks_pqc',
    '2026-12-29T06:02:00.000Z',
    '2026-12-29T06:02:00.000Z',
    '2026-12-29T06:02:00.000Z'
  ),
  (
    'tt_20261229_0600_singapore_endowus_third_party_vendor_data_breach',
    '2026-12-29:SG:singapore-endowus-third-party-vendor-data-breach',
    'SG',
    'singapore-endowus-third-party-vendor-data-breach',
    'endowus customer data downloaded without authorisation in third party security breach',
    '数据泄露',
    '2000+',
    2000,
    97,
    '[{"title":"Endowus customer data downloaded without authorisation in third-party security breach","url":"https://www.channelnewsasia.com/singapore/endowus-data-breach-personal-information-funds-6740586","source":"CNA","snippet":"Endowus notified affected customers that email addresses, names, and broker account numbers were accessed without authorisation in a third-party vendor breach."}]',
    'CNA',
    'published',
    'trend_20261229_0600_singapore_endowus_third_party_vendor_data_breach',
    '2026-12-29T06:03:00.000Z',
    '2026-12-29T06:03:00.000Z',
    '2026-12-29T06:03:00.000Z'
  ),
  (
    'tt_20261229_0600_singapore_cna_agentic_offensive_frameworks_cyberattacks',
    '2026-12-29:SG:singapore-cna-agentic-offensive-frameworks-cyberattacks',
    'SG',
    'singapore-cna-agentic-offensive-frameworks-cyberattacks',
    'cna explains agentic offensive frameworks artex cyberstrikeai cairn used in cyberattacks',
    'AI安全',
    '2000+',
    2000,
    98,
    '[{"title":"CNA Explains: What are agentic offensive frameworks and how are they used as weapons in cyberattacks?","url":"https://www.channelnewsasia.com/singapore/agentic-offensive-frameworks-ai-hack-cyberattack-6740691","source":"CNA","snippet":"Singapore pointed to ARTEX, CyberStrikeAI, and Cairn as AI-enabled agentic offensive frameworks involved in recent data breaches, with experts explaining how they operate."}]',
    'CNA',
    'published',
    'trend_20261229_0600_singapore_cna_agentic_offensive_frameworks_cyberattacks',
    '2026-12-29T06:04:00.000Z',
    '2026-12-29T06:04:00.000Z',
    '2026-12-29T06:04:00.000Z'
  ),
  (
    'tt_20261229_0600_wyoming_governor_state_of_emergency_cyberattacks',
    '2026-12-29:IN:wyoming-governor-state-of-emergency-cyberattacks',
    'IN',
    'wyoming-governor-state-of-emergency-cyberattacks',
    'wyoming governor mark gordon declares state of emergency in response to cyberattacks',
    '网络安全',
    '200+',
    200,
    95,
    '[{"title":"Gordon declares state of emergency in response to cyberattacks","url":"https://www.wyomingnews.com/news/local_news/gordon-declares-state-of-emergency-in-response-to-cyberattacks/article_bbf92ec9-1fa8-46a6-9582-4ef95e09568f.html","source":"WyomingNews.com","snippet":"Wyoming Governor Mark Gordon declared a state of emergency after a cyberattack forced multiple state government websites offline."}]',
    'WyomingNews.com',
    'published',
    'trend_20261229_0600_wyoming_governor_state_of_emergency_cyberattacks',
    '2026-12-29T06:05:00.000Z',
    '2026-12-29T06:05:00.000Z',
    '2026-12-29T06:05:00.000Z'
  ),
  (
    'tt_20261229_0600_gta6_unreleased_reduce_vignette_setting_patch',
    '2026-12-29:GB:gta6-unreleased-reduce-vignette-setting-patch',
    'GB',
    'gta6-unreleased-reduce-vignette-setting-patch',
    'gta 6 unreleased reduce vignette setting revealed coming in future update',
    'GTA6',
    '200+',
    200,
    93,
    '[{"title":"GTA 6’s Unreleased Reduce Vignette Setting Revealed, Coming in Future Update","url":"https://beebom.com/gta-6-unreleased-reduce-vignette-setting-revealed/","source":"Beebom","snippet":"Footage of GTA 6''s unreleased Reduce Vignetting graphics setting surfaced online, expected to ship in an upcoming patch addressing player complaints."}]',
    'Beebom',
    'published',
    'trend_20261229_0600_gta6_unreleased_reduce_vignette_setting_patch',
    '2026-12-29T06:06:00.000Z',
    '2026-12-29T06:06:00.000Z',
    '2026-12-29T06:06:00.000Z'
  ),
  (
    'tt_20261229_0600_twitch_marbles_on_stream_review_bombed_generative_ai',
    '2026-12-29:GB:twitch-marbles-on-stream-review-bombed-generative-ai',
    'GB',
    'twitch-marbles-on-stream-review-bombed-generative-ai',
    'popular twitch game marbles on stream review bombed after generative ai disclosure',
    '游戏开发',
    '200+',
    200,
    95,
    '[{"title":"Popular Twitch Game Marbles on Stream is Being Review Bombed","url":"https://opencritic.com/news/42295/popular-twitch-game-marbles-on-stream-is-being-review-bombed","source":"OpenCritic","snippet":"Twitch interactive hit Marbles on Stream faced review bombing and creator boycotts after disclosing its use of generative AI over Christmas."}]',
    'OpenCritic',
    'published',
    'trend_20261229_0600_twitch_marbles_on_stream_review_bombed_generative_ai',
    '2026-12-29T06:07:00.000Z',
    '2026-12-29T06:07:00.000Z',
    '2026-12-29T06:07:00.000Z'
  ),
  (
    'tt_20261229_0600_pokemon_winds_and_waves_gameplay_leak_game_freak',
    '2026-12-29:US:pokemon-winds-and-waves-gameplay-leak-game-freak',
    'US',
    'pokemon-winds-and-waves-gameplay-leak-game-freak',
    'game freak says pokemon winds and waves development going strong after christmas gameplay leak',
    '游戏开发',
    '200+',
    200,
    94,
    '[{"title":"Game Freak says Pokémon Winds and Waves development is \"going strong\" as gameplay leaks over Christmas","url":"https://www.eurogamer.net/pokemon-winds-waves-development-going-strong-gameplay-leak","source":"Eurogamer.net","snippet":"Game Freak''s Shigeru Ohmori said Pokémon Winds and Waves development is going strong after purported gameplay footage leaked online on Christmas Day."}]',
    'Eurogamer.net',
    'published',
    'trend_20261229_0600_pokemon_winds_and_waves_gameplay_leak_game_freak',
    '2026-12-29T06:08:00.000Z',
    '2026-12-29T06:08:00.000Z',
    '2026-12-29T06:08:00.000Z'
  ),
  (
    'tt_20261229_0600_actor_sues_rockstar_games_gta6_boobie_likeness',
    '2026-12-29:CA:actor-sues-rockstar-games-gta6-boobie-likeness',
    'CA',
    'actor-sues-rockstar-games-gta6-boobie-likeness',
    'actor sues rockstar games over alleged unauthorized likeness used for gta 6 character boobie',
    'GTA6',
    '1000+',
    1000,
    93,
    '[{"title":"Rockstar Games Sued By Actor Who Claims His Likeness Was Used in ''GTA 6''","url":"https://www.tmz.com/2026/12/28/rockstar-games-sued-by-actor-over-gta-vi/","source":"TMZ","snippet":"An actor filed a lawsuit against Rockstar Games alleging the studio violated their agreement by using his likeness for GTA 6 character Boobie."}]',
    'TMZ',
    'published',
    'trend_20261229_0600_actor_sues_rockstar_games_gta6_boobie_likeness',
    '2026-12-29T06:09:00.000Z',
    '2026-12-29T06:09:00.000Z',
    '2026-12-29T06:09:00.000Z'
  ),
  (
    'tt_20261229_0600_google_maps_timeline_chatgpt_travel_wrapped_2026',
    '2026-12-29:IN:google-maps-timeline-chatgpt-travel-wrapped-2026',
    'IN',
    'google-maps-timeline-chatgpt-travel-wrapped-2026',
    'google maps timeline trend chatgpt prompts to create viral 2026 travel wrapped videos',
    'Google',
    '200+',
    200,
    94,
    '[{"title":"Google Maps Timeline Trend: ChatGPT Prompts to Create Viral Google Maps Timeline in Different Themes","url":"https://www.jagranjosh.com/general-knowledge/google-maps-timeline-trend-chatgpt-prompts-to-create-viral-google-maps-timeline-in-different-themes-1820015338-1","source":"Jagran Josh","snippet":"Users are turning their 2026 Google Maps Timeline data into viral cinematic travel recap videos using curated ChatGPT prompt templates."}]',
    'Jagran Josh',
    'published',
    'trend_20261229_0600_google_maps_timeline_chatgpt_travel_wrapped_2026',
    '2026-12-29T06:10:00.000Z',
    '2026-12-29T06:10:00.000Z',
    '2026-12-29T06:10:00.000Z'
  ),
  (
    'tt_20261229_0600_spider_man_brand_new_day_extended_cut_netflix',
    '2026-12-29:US:spider-man-brand-new-day-extended-cut-netflix',
    'US',
    'spider-man-brand-new-day-extended-cut-netflix',
    'spider man brand new day extended cut hits netflix with 10 minutes extra footage',
    'Netflix',
    '500+',
    500,
    91,
    '[{"title":"Marvel’s Highest-Grossing Movie of 2026 Officially Hits Netflix This Week With Up to 10 Minutes of Extra Footage","url":"https://collider.com/spider-man-brand-new-day-extended-cut-release-date-netflix/","source":"Collider","snippet":"Spider-Man: Brand New Day debuts on Netflix in the US on December 29 with up to 10 minutes of extra footage and Avengers: Doomsday tie-ins."}]',
    'Collider',
    'published',
    'trend_20261229_0600_spider_man_brand_new_day_extended_cut_netflix',
    '2026-12-29T06:11:00.000Z',
    '2026-12-29T06:11:00.000Z',
    '2026-12-29T06:11:00.000Z'
  ),
  (
    'tt_20261229_0600_fed_rate_hike_room_limited_gold_2027_outlook',
    '2026-12-29:TW:fed-rate-hike-room-limited-gold-2027-outlook',
    'TW',
    'fed-rate-hike-room-limited-gold-2027-outlook',
    'graniteshares ceo says fed rate hike room limited gold poised to resume bull run in 2027',
    '资本市场',
    '1000+',
    1000,
    90,
    '[{"title":"聯準會升息空間逐漸受限 黃金或重啟多頭行情","url":"https://tw.stock.yahoo.com/news/%E8%81%AF%E6%BA%96%E6%9C%83%E5%8D%87%E6%81%AF%E7%A9%BA%E9%96%93%E9%80%90%E6%BC%B8%E5%8F%97%E9%99%90-%E9%BB%83%E9%87%91%E6%88%96%E9%87%8D%E5%95%9F%E5%A4%9A%E9%A0%AD%E8%A1%8C%E6%83%85-021700227.html","source":"Yahoo股市","snippet":"GraniteShares CEO Will Rhind expects gold to consolidate below $3,600 early in 2027 before resuming a bull trend as Fed tightening room narrows."}]',
    'Yahoo股市',
    'published',
    'trend_20261229_0600_fed_rate_hike_room_limited_gold_2027_outlook',
    '2026-12-29T06:12:00.000Z',
    '2026-12-29T06:12:00.000Z',
    '2026-12-29T06:12:00.000Z'
  ),
  (
    'tt_20261229_0600_hk_winter_dehumidifier_drying_power_cost_test',
    '2026-12-29:HK:hk-winter-dehumidifier-drying-power-cost-test',
    'HK',
    'hk-winter-dehumidifier-drying-power-cost-test',
    'winter dehumidifier clothes drying electricity cost test and optimal humidity guide',
    '消费电子',
    '200+',
    200,
    89,
    '[{"title":"冬天抽湿机干衣电费点计？实测电费低至3元 黄金湿度去噏味全攻略","url":"https://global.hk01.com/%E6%95%B0%E7%A0%81%E7%94%9F%E6%B4%BB/60426600/%E5%86%AC%E5%A4%A9%E6%8A%BD%E6%B9%BF%E6%9C%BA%E5%B9%B2%E8%A1%A3%E7%94%B5%E8%B4%B9%E7%82%B9%E8%AE%A1-%E5%AE%9E%E6%B5%8B%E7%94%B5%E8%B4%B9%E4%BD%8E%E8%87%B33%E5%85%83-%E9%BB%84%E9%87%91%E6%B9%BF%E5%BA%A6%E5%8E%BB%E5%99%8F%E5%91%B3%E5%85%A8%E6%94%BB%E7%95%A5","source":"香港01","snippet":"HK01 tested winter dehumidifier clothes-drying electricity costs, showing energy bills as low as HK$3 per cycle with proper humidity targeting."}]',
    '香港01',
    'published',
    'trend_20261229_0600_hk_winter_dehumidifier_drying_power_cost_test',
    '2026-12-29T06:13:00.000Z',
    '2026-12-29T06:13:00.000Z',
    '2026-12-29T06:13:00.000Z'
  ),
  (
    'tt_20261229_0600_hk_new_years_eve_fireworks_special_transport_plan',
    '2026-12-29:HK:hk-new-years-eve-fireworks-special-transport-plan',
    'HK',
    'hk-new-years-eve-fireworks-special-transport-plan',
    'hong kong transport department announces 2026 new years eve special traffic and transit arrangements',
    '公共安全',
    '100+',
    100,
    88,
    '[{"title":"除夕特別交通及運輸安排（附圖）","url":"https://www.info.gov.hk/gia/general/202612/28/P2026122800521.htm","source":"www.info.gov.hk","snippet":"Hong Kong Transport Department announced phased road closures and special public transit arrangements for the New Year''s Eve Victoria Harbour fireworks."}]',
    'www.info.gov.hk',
    'published',
    'trend_20261229_0600_hk_new_years_eve_fireworks_special_transport_plan',
    '2026-12-29T06:14:00.000Z',
    '2026-12-29T06:14:00.000Z',
    '2026-12-29T06:14:00.000Z'
  ),
  (
    'tt_20261229_0600_aldi_sued_bresser_home_weather_station_tech',
    '2026-12-29:DE:aldi-sued-bresser-home-weather-station-tech',
    'DE',
    'aldi-sued-bresser-home-weather-station-tech',
    'aldi sued launches affordable bresser indoor outdoor home weather station',
    '消费电子',
    '10000+',
    10000,
    90,
    '[{"title":"Aldi verkauft heute ein Gerät, das in jedem Haushalt mindestens einmal stehen sollte","url":"https://www.giga.de/tech/aldi-verkauft-heute-ein-geraet-das-in-jedem-haushalt-mindestens-einmal-stehen-sollte--01MA260J8XGV886MG30N14QHNN","source":"Giga","snippet":"German retailer Aldi Süd is offering an affordable Bresser indoor/outdoor weather station, drawing strong consumer interest for home climate tracking."}]',
    'Giga',
    'published',
    'trend_20261229_0600_aldi_sued_bresser_home_weather_station_tech',
    '2026-12-29T06:15:00.000Z',
    '2026-12-29T06:15:00.000Z',
    '2026-12-29T06:15:00.000Z'
  ),
  (
    'tt_20261229_0600_daily_walnuts_ldl_cholesterol_study_4600_adults',
    '2026-12-29:HK:daily-walnuts-ldl-cholesterol-study-4600-adults',
    'HK',
    'daily-walnuts-ldl-cholesterol-study-4600-adults',
    'daily walnuts lower ldl cholesterol medical study across 4600 adults shows 3 improved markers',
    '行业观察',
    '200+',
    200,
    87,
    '[{"title":"每日一把核桃降坏胆固醇？研究实测3指标显著改善 医生教两款吃法","url":"https://global.hk01.com/%E5%81%A5%E5%BA%B7Easy/60395824/%E6%AF%8F%E6%97%A5%E4%B8%80%E6%8A%8A%E6%A0%B8%E6%A1%83%E9%99%8D%E5%9D%8F%E8%83%86%E5%9B%BA%E9%86%87-%E7%A0%94%E7%A9%B6%E5%AE%9E%E6%B5%8B3%E6%8C%87%E6%A0%87%E6%98%BE%E8%91%97%E6%94%B9%E5%96%84-%E5%8C%BB%E7%94%9F%E6%95%99%E4%B8%A4%E6%AC%BE%E5%90%83%E6%B3%95","source":"香港01","snippet":"A medical study covering over 4,600 adults found that eating a daily handful of walnuts significantly lowered LDL cholesterol and improved three lipid markers."}]',
    '香港01',
    'published',
    'trend_20261229_0600_daily_walnuts_ldl_cholesterol_study_4600_adults',
    '2026-12-29T06:16:00.000Z',
    '2026-12-29T06:16:00.000Z',
    '2026-12-29T06:16:00.000Z'
  ),
  (
    'tt_20261229_0600_japan_anime_trend_awards_2026_jujutsu_kaisen_grand_prize',
    '2026-12-29:AU:japan-anime-trend-awards-2026-jujutsu-kaisen-grand-prize',
    'AU',
    'japan-anime-trend-awards-2026-jujutsu-kaisen-grand-prize',
    'japan officially names jujutsu kaisen its number one anime of 2026 at anime trend awards',
    '内容生态',
    '100+',
    100,
    89,
    '[{"title":"Japan Officially Names Its No. 1 Anime of 2026","url":"https://www.cbr.com/japan-anime-trend-awards-grand-prize-jujutsu-kaisen/","source":"Comic Book Resources","snippet":"Jujutsu Kaisen took home the grand prize as Japan''s No. 1 Anime of 2026 at the Japan Anime Trend Awards."}]',
    'Comic Book Resources',
    'published',
    'trend_20261229_0600_japan_anime_trend_awards_2026_jujutsu_kaisen_grand_prize',
    '2026-12-29T06:17:00.000Z',
    '2026-12-29T06:17:00.000Z',
    '2026-12-29T06:17:00.000Z'
  ),
  (
    'tt_20261229_0600_singapore_budget_2027_feb_12_livestream_mof',
    '2026-12-29:SG:singapore-budget-2027-feb-12-livestream-mof',
    'SG',
    'singapore-budget-2027-feb-12-livestream-mof',
    'singapore second minister for finance jeffrey siow to deliver budget 2027 on feb 12',
    '新加坡',
    '1000+',
    1000,
    90,
    '[{"title":"Second Minister for Finance Jeffrey Siow to deliver Budget 2027 on Feb 12","url":"https://www.channelnewsasia.com/singapore/budget-2027-feb-12-mof-jeffrey-siow-6740496","source":"CNA","snippet":"Singapore''s Second Minister for Finance Jeffrey Siow will deliver the Budget 2027 statement on February 12 with live broadcast and online streaming."}]',
    'CNA',
    'published',
    'trend_20261229_0600_singapore_budget_2027_feb_12_livestream_mof',
    '2026-12-29T06:18:00.000Z',
    '2026-12-29T06:18:00.000Z',
    '2026-12-29T06:18:00.000Z'
  ),
  (
    'tt_20261229_0600_detroit_lions_hold_off_giants_gibbs_nfc_north_showdown',
    '2026-12-29:GB:detroit-lions-hold-off-giants-gibbs-nfc-north-showdown',
    'GB',
    'detroit-lions-hold-off-giants-gibbs-nfc-north-showdown',
    'jahmyr gibbs scores twice as detroit lions hold off new york giants for nfc north showdown',
    '内容生态',
    '200+',
    200,
    87,
    '[{"title":"Jahmyr Gibbs scores twice as Lions hold off Giants to book NFC North showdown","url":"https://www.theguardian.com/sport/2026/dec/28/detroit-lions-new-york-giants-jahmyr-gibbs-monday-night-football","source":"The Guardian","snippet":"Jahmyr Gibbs rushed for 94 yards and two touchdowns as the Detroit Lions held off the New York Giants to set up an NFC North showdown."}]',
    'The Guardian',
    'published',
    'trend_20261229_0600_detroit_lions_hold_off_giants_gibbs_nfc_north_showdown',
    '2026-12-29T06:19:00.000Z',
    '2026-12-29T06:19:00.000Z',
    '2026-12-29T06:19:00.000Z'
  ),
  (
    'tt_20261229_0600_wtt_commentators_award_harimoto_sun_yingsha_transparency',
    '2026-12-29:HK:wtt-commentators-award-harimoto-sun-yingsha-transparency',
    'HK',
    'wtt-commentators-award-harimoto-sun-yingsha-transparency',
    'table tennis annual award controversy after miwa harimoto edges out sun yingsha',
    '内容生态',
    '500+',
    500,
    88,
    '[{"title":"乒乓球｜张本美和压倒颖莎夺年度最佳惹争议 网民不满吁公开评选准则","url":"https://www.stheadline.com/zh-hans/football-tips/3652550/%E4%B8%93%E6%A0%8F-%E4%BD%93%E5%9D%9B%E6%9D%82%E8%AE%BA%E5%BC%A0%E6%9C%AC%E7%BE%8E%E5%92%8C%E5%8E%8B%E5%AD%99%E9%A2%96%E8%8E%8E%E5%A4%BA%E5%B9%B4%E5%BA%A6%E6%9C%80%E4%BD%B3%E6%83%B9%E4%BA%89%E8%AE%AE-%E3%80%8CA%E8%B4%A7%E3%80%8D%E5%A5%96%E9%A1%B9%E4%B8%8D%E9%80%89%E4%B9%9F%E7%BD%A2","source":"星島頭條","snippet":"A WTT commentators'' show sparked fan backlash after naming Miwa Harimoto over world No. 1 Sun Yingsha as top female player of 2026, prompting calls for transparent criteria."}]',
    '星島頭條',
    'published',
    'trend_20261229_0600_wtt_commentators_award_harimoto_sun_yingsha_transparency',
    '2026-12-29T06:20:00.000Z',
    '2026-12-29T06:20:00.000Z',
    '2026-12-29T06:20:00.000Z'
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
