-- Idempotent seed migration for 2027-01-01 18:00 UTC batch of 20 AI-polished Chinese trend posts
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
    'trend_20270101_1800_anthropic_unintentionally_sent_chat_location_data_sift',
    'official_trends',
    'Anthropic 承认“意外”将用户对话与定位数据发送给第三方风控平台 Sift'
      || char(10) || char(10)
      || '据 The Verge 报道，人工智能公司 Anthropic 公开承认，由于内部数据链路配置存在疏漏，“意外”将部分 Claude 用户的对话内容与地理位置信息传输给了第三方反欺诈与风控服务商 Sift。Anthropic 随后回应称，本不该向该第三方平台发送此类高度敏感的用户数据，并已着手排查与整改相关数据出站流程。'
      || char(10) || char(10)
      || '深度观察：这起事件精准暴露了大模型平台在“反滥用风控”与“隐私最小化采集”之间的工程治理盲区。为了识别批量注册、黑产盗刷与提示词注入攻击，AI 平台通常会接入第三方风控 SDK 或 Webhook，将请求上下文透传给外部风险评分引擎；但如果缺乏严格的字段白名单契约（Schema Allowlist）和出站 PII 脱敏网关，原本用于风控的元数据埋点就极易把完整的对话载荷与精确定位一并“打包外泄”。对于以安全与对齐为品牌护城河的 AI 厂商而言，第三方数据出站必须纳入与核心代码同等严格的 CI 契约测试与实时 DLP 审计，绝不能靠人工配置碰运气。'
      || char(10) || char(10)
      || '讨论引导：在使用主流大模型对话产品时，你会在意平台后台接入第三方风控或分析服务吗？你认为 AI 厂商应该如何透明披露第三方数据流向？'
      || char(10) || char(10)
      || '#Anthropic #Claude #数据泄露 #隐私保护'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- The Verge: https://www.theverge.com/ai-artificial-intelligence/1063985/anthropic-claude-chat-location-data-sift',
    'https://platform.theverge.com/wp-content/uploads/sites/2/2026/03/STK269_ANTHROPIC_2_A.jpg?quality=90&strip=all&crop=0%2C10.732984293194%2C100%2C78.534031413613&w=1200',
    '[{"url":"https://platform.theverge.com/wp-content/uploads/sites/2/2026/03/STK269_ANTHROPIC_2_A.jpg?quality=90&strip=all&crop=0%2C10.732984293194%2C100%2C78.534031413613&w=1200","alt":"Anthropic 承认意外将部分 Claude 用户对话与地理位置数据发送给第三方风控平台 Sift 配图"}]',
    '["Anthropic","Claude","数据泄露","隐私保护"]',
    'zh',
    0,
    0,
    '2027-01-01T18:01:00.000Z',
    '2027-01-01T18:01:00.000Z'
  ),
  (
    'trend_20270101_1800_plaud_data_breach_recordings_transcripts_ai_summaries',
    'official_trends',
    'AI 录音硬件厂商 Plaud 披露数据泄露事件：部分用户录音、转写文本与 AI 摘要遭未授权访问'
      || char(10) || char(10)
      || '据 9to5Mac 报道，主打 AI 会议录音与智能笔记总结的随身硬件厂商 Plaud 向受影响用户发出安全通报，确认公司近期遭遇一起网络安全事件并波及部分客户工作区。通报显示，未授权攻击者在入侵期间访问了用户的原始音频录音、语音转写文本以及由 AI 自动生成的会议摘要。'
      || char(10) || char(10)
      || '深度观察：Plaud 此次失守，直接击中了当前所有随身 AI 硬件“全天候高频采集 + 云端明文托管”架构的信任软肋。不同于普通消费电子，AI 录音笔与会议助手往往直接沉淀了企业未公开的商业谈判、薪酬决策、医疗问诊乃至个人私密对话，一旦云端租户隔离或对象存储鉴权出现缺口，泄露的不是几条静态密码，而是高度结构化、连重点都已被 AI 提炼好的“高价值情报包”。随着 NPU 算力向手机与端侧设备下沉，未来随身 AI 硬件的真正分水岭将不再只是外观轻薄或摘要模板多丰富，而是能否提供真正的端到端加密（E2EE）、用户自持密钥以及默认端侧本地转写的可信架构。'
      || char(10) || char(10)
      || '讨论引导：你会放心在涉及商业机密或敏感沟通的会议中使用云端同步的 AI 录音硬件吗？端侧离线转写会成为你选购 AI 硬件的硬指标吗？'
      || char(10) || char(10)
      || '#AI硬件 #数据泄露 #隐私保护 #网络安全'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- 9to5Mac: https://9to5mac.com/2027/01/01/plaud-discloses-data-breach-says-recordings-transcriptions-and-ai-summaries-were-accessed/',
    'https://9to5mac.com/wp-content/uploads/sites/6/2027/01/plaud.jpg?quality=82&strip=all&resize=1200,628',
    '[{"url":"https://9to5mac.com/wp-content/uploads/sites/6/2027/01/plaud.jpg?quality=82&strip=all&resize=1200,628","alt":"AI 录音硬件厂商 Plaud 披露数据泄露事件部分用户录音与转写摘要遭未授权访问配图"}]',
    '["AI硬件","数据泄露","隐私保护","网络安全"]',
    'zh',
    0,
    0,
    '2027-01-01T18:02:00.000Z',
    '2027-01-01T18:02:00.000Z'
  ),
  (
    'trend_20270101_1800_singapore_counselling_centre_mindlistic_data_breach_ransom',
    'official_trends',
    '新加坡辅导中心心理健康平台 Mindlistic 遭勒索软件攻击与数据泄露，黑客索要 5 万美元赎金'
      || char(10) || char(10)
      || '据新加坡亚洲新闻台（CNA）报道，新加坡辅导中心（Singapore Counselling Centre）发布安全通报，证实旗下心理健康服务平台 Mindlistic 遭遇勒索软件网络攻击并发生数据泄露，攻击者向机构索要 5 万美元赎金。中心同时说明，其核心内部 IT 系统与主干业务网络未受此次事件波及，风险被控制在相对独立的平台环境中。'
      || char(10) || char(10)
      || '深度观察：心理咨询记录与医疗健康档案属于最高敏感级别数据，近年来频繁成为勒索组织“双重勒索（加密业务 + 威胁公开来访者隐私）”的精准猎物。本案中“独立平台受袭而核心内网未沦陷”，从侧面印证了安全域物理/逻辑隔离与最小权限凭据拆分在止损阶段的关键价值；但同时也要看到，中小型公益组织与医疗咨询机构普遍缺乏专职安全运维团队，高度依赖外包建站或第三方托管 SaaS 平台。要堵住这类供应链短板，必须在系统采购阶段强制引入零信任访问控制、数据库字段级加密与不可变离线备份，而不是等到赎金信发来才被动应对。'
      || char(10) || char(10)
      || '讨论引导：面对涉及心理健康或医疗隐私等超敏感数据的线上平台，你认为监管机构是否应该强制要求其通过更高等级的安全审计并实行数据最小化留存？'
      || char(10) || char(10)
      || '#新加坡 #网络安全 #数据泄露 #隐私保护'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- CNA: https://www.channelnewsasia.com/singapore/singapore-counselling-centre-data-breach-mindlistic-incident-ransom-6745726',
    'https://dam.mediacorp.sg/image/upload/s--v3yLCt9M--/c_fill,g_auto,h_676,w_1200/fl_relative,g_south_east,l_mediacorp:cna:watermark:2024-04:reuters_1,w_0.1/f_auto,q_auto/v1/mediacorp/cna/image/2026/12/03/file_photo_hackers_ransomware.jpg?itok=veUSORGr',
    '[{"url":"https://dam.mediacorp.sg/image/upload/s--v3yLCt9M--/c_fill,g_auto,h_676,w_1200/fl_relative,g_south_east,l_mediacorp:cna:watermark:2024-04:reuters_1,w_0.1/f_auto,q_auto/v1/mediacorp/cna/image/2026/12/03/file_photo_hackers_ransomware.jpg?itok=veUSORGr","alt":"新加坡辅导中心旗下心理健康平台 Mindlistic 遭勒索软件攻击与数据泄露配图"}]',
    '["新加坡","网络安全","数据泄露","隐私保护"]',
    'zh',
    0,
    0,
    '2027-01-01T18:03:00.000Z',
    '2027-01-01T18:03:00.000Z'
  ),
  (
    'trend_20270101_1800_virginia_governor_state_of_emergency_cyber_ai_threats',
    'official_trends',
    '弗吉尼亚州长因“升级的网络与 AI 安全威胁”宣布进入紧急状态，成当月第五个跟进的美国州'
      || char(10) || char(10)
      || '据 NBC News 报道，美国弗吉尼亚州州长正式签署行政令，以“持续升级的网络攻击与 AI 驱动型安全威胁”为由宣布全州进入紧急状态，以便快速调动跨部门网络防御与应急响应资源。此举也让弗吉尼亚州成为当月第五个因网络与 AI 威胁启动紧急状态机制的美国州。'
      || char(10) || char(10)
      || '深度观察：地方政府接连把“网络与 AI 威胁”提升至与自然灾害同级的紧急状态响应层级，标志着 AI 赋能攻防不对称性已从安全实验室演变为真实的公共基础设施危机。当攻击者开始利用大语言模型与自动化智能体批量扫描老旧市政系统暴露面、自动拼装零日利用链，并结合深度伪造（Deepfake）语音与高度定制化钓鱼邮件突破公职人员防线时，传统按季度打补丁、靠人工工单流转的政务防御节奏已全面滞后。跨部门威胁情报秒级共享、自动化暴露面收敛以及常态化 AI 红蓝对抗演练，正成为现代数字政务的底层生存配置。'
      || char(10) || char(10)
      || '讨论引导：随着 AI 自动化漏洞挖掘和深度伪造社会工程攻击门槛大幅降低，你认为当前防御方最急需补齐的是技术工具、应急联动机制，还是全员安全意识？'
      || char(10) || char(10)
      || '#网络安全 #AI安全 #数字政务 #应急响应'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- NBC News: https://www.nbcnews.com/news/us-news/virginia-governor-declares-state-emergency-escalating-cyber-threats-rcna617261',
    'https://media-cldnry.s-nbcnews.com/image/upload/t_nbcnews-fp-1200-630,f_auto,q_auto:best/rockcms/2026-12/261231-Abigail-Spanberger-ch-1302-c3c9eb.jpg',
    '[{"url":"https://media-cldnry.s-nbcnews.com/image/upload/t_nbcnews-fp-1200-630,f_auto,q_auto:best/rockcms/2026-12/261231-Abigail-Spanberger-ch-1302-c3c9eb.jpg","alt":"美国弗吉尼亚州长因升级的网络与 AI 安全威胁宣布进入紧急状态新闻配图"}]',
    '["网络安全","AI安全","数字政务","应急响应"]',
    'zh',
    0,
    0,
    '2027-01-01T18:04:00.000Z',
    '2027-01-01T18:04:00.000Z'
  ),
  (
    'trend_20270101_1800_google_raises_pixel_11_prices_start_2027',
    'official_trends',
    '谷歌新年大幅上调 Pixel 11 系列售价，部分配置涨幅高达 350 美元'
      || char(10) || char(10)
      || '据 9to5Google 报道，2027 年元旦伊始，谷歌正式对旗下旗舰手机 Pixel 11 系列进行了新一轮价格调整，部分高配与大容量存储版本的零售价上调幅度高达 350 美元。新年开局便大幅提价，迅速在消费电子市场引发关于旗舰机定价天花板与供应链成本传导的热议。'
      || char(10) || char(10)
      || '深度观察：Pixel 11 系列开年跳涨绝非孤立的营销策略调整，而是消费电子供应链正在承受“AI 算力虹吸效应”与关税壁垒双重挤压的直观写照。为了支撑本地端侧大模型（On-device LLM）常驻内存运行，旗舰手机对高带宽 LPDDR 内存容量、高速闪存规格以及先进制程 SoC 的需求持续攀升，而上游存储晶圆厂却正将大量产能优先倾斜给利润更高的云端 AI 服务器 HBM 芯片，直接推高了手机 BOM 物料成本。在换机周期拉长的存量市场里，硬件涨价如果不能伴随肉眼可见的端侧 AI 生产力跃升，反而可能进一步抑制用户的升级意愿。'
      || char(10) || char(10)
      || '讨论引导：面对旗舰手机动辄上涨数百美元的新一轮涨价潮，你会选择咬牙为端侧 AI 和大内存买单，还是延长现有手机的使用周期、转投性价比机型？'
      || char(10) || char(10)
      || '#Google #智能手机 #消费电子 #供应链安全'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- 9to5Google: https://9to5google.com/2027/01/01/google-raises-pixel-11-prices-to-start-2027/',
    'https://9to5google.com/wp-content/uploads/sites/4/2026/10/Pixel-11-Pro-and-Googlebook.jpg?quality=82&strip=all&resize=1200,628',
    '[{"url":"https://9to5google.com/wp-content/uploads/sites/4/2026/10/Pixel-11-Pro-and-Googlebook.jpg?quality=82&strip=all&resize=1200,628","alt":"谷歌 2027 年初大幅上调 Pixel 11 系列旗舰手机售价新闻配图"}]',
    '["Google","智能手机","消费电子","供应链安全"]',
    'zh',
    0,
    0,
    '2027-01-01T18:05:00.000Z',
    '2027-01-01T18:05:00.000Z'
  ),
  (
    'trend_20270101_1800_google_antigravity_android_hits_1_million_downloads',
    'official_trends',
    'Google Antigravity Android 应用上线一周 Play 商店下载量突破 100 万次'
      || char(10) || char(10)
      || '据 9to5Google 报道，谷歌推出不久的 Antigravity Android 客户端在 Google Play 商店上线仅约一周，累计下载量便迅速突破 100 万次大关。这一爆发式增长清晰反映出开发者与前沿效率用户对在移动端随时驱动智能体（Agent）工作流的强烈需求。'
      || char(10) || char(10)
      || '深度观察：Antigravity 移动端迅速破百万，背后是软件工程与 AI 编程范式正在发生的“交互解耦”。过去开发者写代码高度绑定桌面 IDE 和物理键盘，但随着自主编码智能体（Coding Agent）能够独立完成数十分钟甚至数小时的需求拆解、代码修改、沙盒单测与 PR 提交，人类工程师的核心动作正从“逐行敲键盘”转向“派发任务 + 异步审查差异 + 审批高危操作”。智能手机天然是最适合承载“异步调度、进度推送与移动端 Code Review 确认”的随身控制台——当云端沙盒承担了重度计算，移动客户端就成了释放全天候 Agent 生产力的最后一块拼图。'
      || char(10) || char(10)
      || '讨论引导：你会习惯在通勤或离开电脑时，用手机 App 远程给 AI 编程智能体派发任务、查看执行日志并审批 PR 吗？最看重移动端的哪些交互能力？'
      || char(10) || char(10)
      || '#Google #AIAgent #AI编程 #AI应用'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- 9to5Google: https://9to5google.com/2026/12/30/google-antigravity-million-downloads/',
    'https://9to5google.com/wp-content/uploads/sites/4/2026/12/Google-Antigravity-million.jpg?quality=82&strip=all&resize=1200,628',
    '[{"url":"https://9to5google.com/wp-content/uploads/sites/4/2026/12/Google-Antigravity-million.jpg?quality=82&strip=all&resize=1200,628","alt":"Google Antigravity Android 应用上线迅速突破 Google Play 100 万次下载配图"}]',
    '["Google","AIAgent","AI编程","AI应用"]',
    'zh',
    0,
    0,
    '2027-01-01T18:06:00.000Z',
    '2027-01-01T18:06:00.000Z'
  ),
  (
    'trend_20270101_1800_apple_pushes_back_openai_document_discovery_delay',
    'official_trends',
    '苹果在诉讼中强硬回击 OpenAI 延期提交文件请求，指控其未履行法院取证检索义务'
      || char(10) || char(10)
      || '据 9to5Mac 报道，在最新提交给法院的法律文件中，苹果对 OpenAI 申请延长证据文件移交期限的动议予以强硬回击。苹果在诉状中直指 OpenAI 拒绝按期执行其此前已书面同意、且经法院正式裁定的文档检索与披露义务，呼吁法庭驳回其拖延请求。'
      || char(10) || char(10)
      || '深度观察：大型科技巨头在 AI 时代的关系正呈现出高度复杂的“竞合撕裂”——一方面在系统级入口与模型分发上彼此借力，另一方面却围绕商业机密边界、用户流量主导权以及模型协议归属在法庭上寸土必争。在英美法系的证据开示（Discovery）阶段，每一份内部邮件、架构评审纪要与合作谈判备忘录都可能左右最终的商业定性与赔偿天平，因此围绕检索范围与交付时限的拉锯往往比庭审辩论本身更具杀伤力。这也提醒所有深度嵌入巨头生态的 AI 企业：从合作第一天起，技术隔离文档与合规留痕就必须作为战略资产来管理。'
      || char(10) || char(10)
      || '讨论引导：在操作系统的 AI 入口争夺战中，你认为苹果和 OpenAI 这类终端巨头与模型巨头之间，长期来看是走向深度绑定还是不可避免地分道扬镳？'
      || char(10) || char(10)
      || '#苹果 #OpenAI #AI治理 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- 9to5Mac: https://9to5mac.com/2026/12/31/apple-pushes-back-as-openai-seeks-more-time-to-turn-over-documents/',
    'https://9to5mac.com/wp-content/uploads/sites/6/2026/10/apple-vs-openai-01.jpg?quality=82&strip=all&resize=1200,628',
    '[{"url":"https://9to5mac.com/wp-content/uploads/sites/6/2026/10/apple-vs-openai-01.jpg?quality=82&strip=all&resize=1200,628","alt":"苹果在诉讼中强硬回击 OpenAI 延期移交证据文件请求新闻配图"}]',
    '["苹果","OpenAI","AI治理","行业观察"]',
    'zh',
    0,
    0,
    '2027-01-01T18:07:00.000Z',
    '2027-01-01T18:07:00.000Z'
  ),
  (
    'trend_20270101_1800_new_us_state_tech_ai_laws_take_effect_2027',
    'official_trends',
    '2027 年美国多州科技与 AI 新法元旦生效，算法透明与合规治理进入实操期'
      || char(10) || char(10)
      || '据 The Verge 梳理报道，随着 2027 年 1 月 1 日钟声敲响，美国多个州针对人工智能算法透明与风险披露、青少年社交媒体防沉迷、个人生物与位置数据隐私以及数字消费保护的一揽子新法规正式落地生效。在联邦层面统一 AI 立法尚未明朗的背景下，各州的实际执法效果正成为全美乃至全球监管观察的风向标。'
      || char(10) || char(10)
      || '深度观察：对于跨区域运营的互联网与 AI 应用研发团队而言，2027 年最大的工程挑战之一不再是“有没有合规要求”，而是“碎片化州法带来的策略组合爆炸”。不同司法辖区对年龄验证、合成内容水印、自动化决策申诉权以及训练数据退出机制（Opt-out）的规定各不相同，如果靠业务代码里硬编码 `if (region === ...)` 来应付，系统很快就会陷入难以维护的泥潭。成熟的工程实践正在走向“声明式合规策略引擎（Policy-as-Code）+ 不可篡改模型审计日志”：将区域法规抽象为可热更新的策略规则层，在网关、推理路由与数据落盘阶段统一拦截与留痕，从而以最小研发摩擦应对持续演进的监管版图。'
      || char(10) || char(10)
      || '讨论引导：面对各地陆续落地的 AI 透明披露与隐私新规，你觉得这会倒逼行业走向更健康的可信发展，还是会让中小 AI 初创团队背上过重的合规负担？'
      || char(10) || char(10)
      || '#AI治理 #隐私保护 #数字政务 #人工智能'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- The Verge: https://www.theverge.com/policy/1062472/state-tech-ai-laws-2027',
    'https://platform.theverge.com/wp-content/uploads/sites/2/2025/05/STK470_AI_LAW_CVIRGINIA_D.jpg?quality=90&strip=all&crop=0%2C10.732984293194%2C100%2C78.534031413613&w=1200',
    '[{"url":"https://platform.theverge.com/wp-content/uploads/sites/2/2025/05/STK470_AI_LAW_CVIRGINIA_D.jpg?quality=90&strip=all&crop=0%2C10.732984293194%2C100%2C78.534031413613&w=1200","alt":"2027 年美国多州科技与人工智能新法规于元旦正式生效合规治理配图"}]',
    '["AI治理","隐私保护","数字政务","人工智能"]',
    'zh',
    0,
    0,
    '2027-01-01T18:08:00.000Z',
    '2027-01-01T18:08:00.000Z'
  ),
  (
    'trend_20270101_1800_ai_coming_up_with_strange_new_math_experts',
    'official_trends',
    'AI 正在推导出令数学家都感到“陌生”的新型数学结构，引发推理可验证性讨论'
      || char(10) || char(10)
      || '据 TechCrunch 报道，前沿人工智能推理系统在基础数学研究中正展现出前所未有的探索能力——它们开始构造出连资深专业数学家都觉得反直觉、极其“陌生”的新型证明路径与数学结构。这一现象既让学界对机器辅助科学发现感到振奋，也迅速引发了关于推理过程可读性与严格可验证性的深度讨论。'
      || char(10) || char(10)
      || '深度观察：就像当年 AlphaGo 下出令人类棋手费解的“第 37 手”，当搜索空间足够庞大的推理模型摆脱人类既有教科书的直觉路径依赖时，产出“外星风格”的数学构造几乎是必然结果。但数学与围棋最大的不同在于：数学不仅追求结论正确，更要求每一步逻辑推导都经得起零歧义的严密核验。这也让“神经推理模型 + 形式化定理证明器（如 Lean 4 / Coq）”的神经符号（Neuro-Symbolic）闭环架构变得无比关键——由大模型负责在浩瀚空间中天马行空地提出猜想与构造，再由确定性的形式化内核充当绝对客观的裁判，将“不可理解的黑盒灵感”转化为可机械验证、可复用的硬核知识资产。'
      || char(10) || char(10)
      || '讨论引导：如果未来某个重大数学猜想由 AI 给出了一个人类难以直观理解、但通过 Lean 等形式化工具 100% 验证无误的证明，你认为它算真正意义上的“数学突破”吗？'
      || char(10) || char(10)
      || '#人工智能 #AI应用 #软件工程 #硬科技'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- TechCrunch: https://techcrunch.com/2026/12/31/ai-is-coming-up-with-math-that-even-experts-find-strange/',
    'https://techcrunch.com/wp-content/uploads/2021/10/GettyImages-1194975129.jpg?resize=1200,900',
    '[{"url":"https://techcrunch.com/wp-content/uploads/2021/10/GettyImages-1194975129.jpg?resize=1200,900","alt":"人工智能推理系统推导出令专业数学家感到陌生的新型数学结构概念配图"}]',
    '["人工智能","AI应用","软件工程","硬科技"]',
    'zh',
    0,
    0,
    '2027-01-01T18:09:00.000Z',
    '2027-01-01T18:09:00.000Z'
  ),
  (
    'trend_20270101_1800_ai_data_centers_reshape_us_electricity_grids_power_play',
    'official_trends',
    '科技巨头变身能源巨头：AI 数据中心算力扩张正重塑美国电力电网话语权'
      || char(10) || char(10)
      || '据 The Verge 深度报告披露，随着超大规模 AI 训练与推理数据中心在全美加速圈地扩建，头部科技巨头已不再只是被动的用电大户，而是深度介入区域电力规划、长期直购电协议（PPA）、变电站投资乃至电网监管游说，“科技公司如今本质上也是能源公司”。'
      || char(10) || char(10)
      || '深度观察：算力的尽头是电力，而 GW（吉瓦）级智算集群对传统电网的冲击远不止“总用电量变大”这么简单。大模型同步训练任务的功耗特征呈现出极端的瞬时阶跃波动——数万张 GPU 同时进入梯度同步或检查点（Checkpoint）写入时，兆瓦级的功率骤升骤降会直接考验区域配电网的频率稳定与变压器热裕度。为了避免并网审批动辄排队五到七年，科技巨头正加速推进“表后自备微电网（Behind-the-Meter）+ 大容量电化学储能削峰填谷 + 燃气/核电基荷直供”的复合能源架构，电力工程与调度算法正在成为云计算护城河的新核心。'
      || char(10) || char(10)
      || '讨论引导：当 AI 数据中心的巨额电力需求开始直接影响区域电网扩容和居民电价预期时，你认为科技巨头应该强制自建配套绿电与储能设施吗？'
      || char(10) || char(10)
      || '#AI算力 #能源电网 #电网韧性 #基础设施'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- The Verge: https://www.theverge.com/report/1057753/ai-tech-data-center-influence-energy-electricity-grids',
    'https://platform.theverge.com/wp-content/uploads/sites/2/2026/12/POWER-DATA.jpg?quality=90&strip=all&crop=0%2C10.732984293194%2C100%2C78.534031413613&w=1200',
    '[{"url":"https://platform.theverge.com/wp-content/uploads/sites/2/2026/12/POWER-DATA.jpg?quality=90&strip=all&crop=0%2C10.732984293194%2C100%2C78.534031413613&w=1200","alt":"AI 超大规模数据中心算力扩张深度重塑美国电力电网规划与话语权配图"}]',
    '["AI算力","能源电网","电网韧性","基础设施"]',
    'zh',
    0,
    0,
    '2027-01-01T18:10:00.000Z',
    '2027-01-01T18:10:00.000Z'
  ),
  (
    'trend_20270101_1800_fusion_power_startups_ai_cheaper_faster_commercial_plants',
    'official_trends',
    'AI 赋能新一代核聚变初创公司提速商业化进程，主打更低成本与更短工程周期'
      || char(10) || char(10)
      || '据 TechCrunch 报道，新一波核聚变能源初创公司正借助 AI 等离子体物理仿真、高温超导磁体材料以及模块化紧凑型装置路线，向投资界与能源行业提出更具野心的商业化蓝图——力图以显著低于传统巨型科研装置的资本开支和更短的工程迭代周期，率先跑通可并网的商用聚变电站。'
      || char(10) || char(10)
      || '深度观察：长期被调侃“永远还有 50 年”的可控核聚变，近年来之所以迎来资本与工程的双重提速，AI 实时控制闭环功不可没。在托卡马克或仿星器内部，上亿摄氏度的等离子体极易在毫秒级发生撕裂模不稳定性甚至破裂，传统基于简化物理方程的控制器很难兼顾精度与响应延迟；而经过海量数字孪生仿真预训练的强化学习控制网络，能够在微秒级动态微调磁场线圈电流，把等离子体稳稳“托”在约束甜点区。不过，从实验室实现单次净能量增益（Q>1）到建成 7×24 小时稳定发电、抗中子辐照材料寿命达标且度电成本具备竞争力的商用电厂，依然隔着极其厚重的材料与热工工程鸿沟。'
      || char(10) || char(10)
      || '讨论引导：在 AI 算力爆发倒逼人类寻找终极清洁能源的背景下，你乐观地认为未来 10 到 15 年内我们能看到首座真正商业化并网供电的核聚变电站吗？'
      || char(10) || char(10)
      || '#绿色能源 #气候科技 #硬科技 #人工智能'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- TechCrunch: https://techcrunch.com/2026/12/31/the-next-wave-of-fusion-power-startups-promise-to-do-it-cheaper-and-faster/',
    'https://techcrunch.com/wp-content/uploads/2022/12/GettyImages-1092180978.jpg?resize=1200,850',
    '[{"url":"https://techcrunch.com/wp-content/uploads/2022/12/GettyImages-1092180978.jpg?resize=1200,850","alt":"AI 赋能新一代核聚变初创公司以更低成本和更快迭代周期推进商用化配图"}]',
    '["绿色能源","气候科技","硬科技","人工智能"]',
    'zh',
    0,
    0,
    '2027-01-01T18:11:00.000Z',
    '2027-01-01T18:11:00.000Z'
  ),
  (
    'trend_20270101_1800_spacs_return_robot_makers_line_up_public_markets',
    'official_trends',
    'SPAC 上市潮卷土重来，多家机器人制造商排队借壳冲刺公开资本市场'
      || char(10) || char(10)
      || '据 TechCrunch 报道，在沉寂数年后，特殊目的收购公司（SPAC）合并上市通道在近期明显回暖，一批处于研发烧钱与量产爬坡关键期的机器人制造商正密集排队，试图借助 SPAC 捷径快速登陆公开资本市场，以募集支撑供应链建设与规模化交付的巨额资金。'
      || char(10) || char(10)
      || '深度观察：机器人厂商集体青睐 SPAC，本质上是“硬科技重资产长周期”与“一级市场风投退出焦虑”碰撞下的现实选择。不同于纯软件 SaaS，人形与通用具身智能机器人在精密减速器、灵巧手执行器、仿真训练数据采集和整机产线爬坡上都需要极高的前置资本开支（CapEx），单靠私募轮次越来越难独自托举；而 SPAC 相对宽松的远期财务预测披露窗口，能让尚未大规模盈利的机器人公司更快接通二级市场流动性。但历史教训历历在目——上一轮电动垂直起降飞行器（eVTOL）与激光雷达 SPAC 潮中，凡是量产良率与单位经济模型（Unit Economics）未能如期兑现的企业都经历了惨烈的市值腰斩，2027 年二级市场势必会用真实的工厂交付量来检验每一份机器人故事。'
      || char(10) || char(10)
      || '讨论引导：看到多家机器人公司排队通过 SPAC 登陆公开市场，你觉得这会加速具身智能的量产普及，还是会重演上一轮硬科技借壳上市后的泡沫出清？'
      || char(10) || char(10)
      || '#机器人 #资本市场 #硬科技 #科技股'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- TechCrunch: https://techcrunch.com/2027/01/01/spacs-are-back-and-robot-makers-are-lining-up-to-use-them/',
    'https://techcrunch.com/wp-content/uploads/2018/02/tc-backlight-e1689786273147.png?w=1200',
    '[{"url":"https://techcrunch.com/wp-content/uploads/2018/02/tc-backlight-e1689786273147.png?w=1200","alt":"SPAC 上市渠道回暖多家机器人制造商排队借壳冲刺公开资本市场配图"}]',
    '["机器人","资本市场","硬科技","科技股"]',
    'zh',
    0,
    0,
    '2027-01-01T18:12:00.000Z',
    '2027-01-01T18:12:00.000Z'
  ),
  (
    'trend_20270101_1800_nearly_190_new_unicorns_minted_in_2026_ai_boom',
    'official_trends',
    '2026 年全球新晋近 190 家独角兽企业，AI 基础设施与应用浪潮主导创投估值'
      || char(10) || char(10)
      || '据 TechCrunch 年度统计，在人工智能基础设施扩张与垂直行业应用爆发的强力驱动下，2026 年全年共有近 190 家初创企业成功跨越 10 亿美元估值门槛，跻身新晋独角兽行列，几乎每个月都有大批 AI 编程、算力云、安全与企业级智能体公司刷新融资纪录。'
      || char(10) || char(10)
      || '深度观察：一年诞生近 190 家独角兽，表面看是全球创投信心全面回暖，但拆解背后的财务结构却能看到极其显著的“冰火两重天”。这一代 AI 独角兽普遍具备极快的前期 ARR（年度经常性收入）增速，但受限于昂贵的推理算力 Token 成本、模型底座快速迭代带来的“套壳贬值风险”以及企业客户试点后的续约率考验，不少公司的真实软件毛利率仍远低于传统 SaaS 的 75%～80% 基准线。步入 2027 年，随着资本从“为增速买单”转向“为留存与毛利买单”，这批新晋独角兽极可能迎来剧烈的估值分化，缺乏私有工作流护城河的腰部玩家将面临被巨头并购整合的现实命运。'
      || char(10) || char(10)
      || '讨论引导：2026 年一口气跑出近 190 家新晋独角兽，你认为哪些细分赛道（算力基建、AI 编程、垂直行业 Agent、具身智能）最容易诞生真正长青的千亿巨头？'
      || char(10) || char(10)
      || '#人工智能 #资本市场 #科技股 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- TechCrunch: https://techcrunch.com/2026/12/31/nearly-190-new-unicorns-were-minted-in-2026-here-they-are/',
    'https://techcrunch.com/wp-content/uploads/2025/01/GettyImages-1158546750-e1738235238998.jpg?resize=1200,801',
    '[{"url":"https://techcrunch.com/wp-content/uploads/2025/01/GettyImages-1158546750-e1738235238998.jpg?resize=1200,801","alt":"2026 年全球新晋近 190 家独角兽企业人工智能浪潮主导创投估值配图"}]',
    '["人工智能","资本市场","科技股","行业观察"]',
    'zh',
    0,
    0,
    '2027-01-01T18:13:00.000Z',
    '2027-01-01T18:13:00.000Z'
  ),
  (
    'trend_20270101_1800_faa_us_government_stake_air_traffic_ai_startup',
    'official_trends',
    '美国联邦航空局（FAA）拟入股空管 AI 初创公司最高 10% 股权，公私协同重塑航空调度'
      || char(10) || char(10)
      || '据 TechCrunch 报道，美国政府在 2027 年前夕再推关键技术资本布局：此前已采购某人工智能初创公司系统用于缓解空中交通拥堵的美国联邦航空局（FAA），获得了最高可持有该公司 10% 股权的认购安排，探索以“大客户采购 + 战略持股”模式深度绑定关键空管技术供给。'
      || char(10) || char(10)
      || '深度观察：空中交通管制属于典型的安全关键型（Safety-Critical）基础设施，长期面临老旧雷达与主机系统维护艰难、空管员人手紧缺以及恶劣天气下航路级联延误的痛点。将 AI 引入空管领域，绝对不是让概率型大模型直接替代人类发指令，而是在航路流量预测、多机场放行排班优化与气象绕飞动态协同上充当“高维度决策副驾”——所有 AI 建议都必须经过确定性物理安全边界校验（Deterministic Safety Envelope）与人类管制员最终确认，确保可解释、可追溯、可瞬间降级。而 FAA 通过持股换取长期路线图话语权与公共财政回报，也预示着政府采购正在从纯买断合同转向更深度的产业共担模式。'
      || char(10) || char(10)
      || '讨论引导：对于航空管制、电网调度这类零容错的安全关键基础设施，你支持引入 AI 做辅助排班与拥堵预测吗？政府机构入股核心技术供应商是利大于弊还是存在利益冲突隐忧？'
      || char(10) || char(10)
      || '#航空出行 #人工智能 #基础设施 #数字政务'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- TechCrunch: https://techcrunch.com/2026/12/31/the-government-squeezes-in-one-more-startup-stake-before-2027/',
    'https://techcrunch.com/wp-content/uploads/2026/05/american-airlines-airbus.jpg?resize=1200,800',
    '[{"url":"https://techcrunch.com/wp-content/uploads/2026/05/american-airlines-airbus.jpg?resize=1200,800","alt":"美国联邦航空局 FAA 拟入股空管人工智能初创公司最高 10% 股权航空配图"}]',
    '["航空出行","人工智能","基础设施","数字政务"]',
    'zh',
    0,
    0,
    '2027-01-01T18:14:00.000Z',
    '2027-01-01T18:14:00.000Z'
  ),
  (
    'trend_20270101_1800_honor_confirms_wide_foldable_magic_v7_mwc_2027',
    'official_trends',
    '荣耀确认全新宽屏折叠旗舰 Magic V7 将于 MWC 2027 正式亮相'
      || char(10) || char(10)
      || '据 9to5Google 报道，荣耀官方已正式确认其全新形态的宽屏大折叠旗舰手机（外界预计命名为 Honor Magic V7）将于 2027 年 3 月举办的世界移动通信大会（MWC 2027）上全球首发，标志着大折叠屏赛道正式围绕屏幕宽高比与交互形态展开新一轮正面交锋。'
      || char(10) || char(10)
      || '深度观察：过去几年横向大折叠屏在把机身做轻做薄之后，逐渐暴露出一个核心体验瓶颈——展开后的内屏过于接近“正方形（约 1:1）”，导致看 16:9 横屏视频上下留出大片黑边、与普通直板大屏手机相比有效观影面积提升有限，同时不少应用在方形比例下仅做简单拉伸。转向更宽比例的折叠形态，一方面能显著提升横屏影音、文档双栏对照以及左右分屏多任务的实用面积，另一方面也对铰链抗扭刚度、内屏超薄柔性玻璃（UTG）折痕控制以及单手外屏握持宽度提出了更苛刻的结构工程权衡。谁能把硬件比例创新与安卓大屏应用自适应生态打通，谁就能真正把折叠屏从极客玩具推向主力生产力终端。'
      || char(10) || char(10)
      || '讨论引导：如果选购横向大折叠屏手机，你更偏爱外屏接近普通直板机的修长机身，还是展开后更适合分屏办公和看视频的宽比例形态？'
      || char(10) || char(10)
      || '#智能手机 #消费电子 #产品设计 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- 9to5Google: https://9to5google.com/2026/12/31/honor-confirms-its-wide-foldable-will-debut-at-mwc-2027/',
    'https://9to5google.com/wp-content/uploads/sites/4/2026/12/weibo-9.jpg?quality=82&strip=all&resize=1200,628',
    '[{"url":"https://9to5google.com/wp-content/uploads/sites/4/2026/12/weibo-9.jpg?quality=82&strip=all&resize=1200,628","alt":"荣耀官方确认全新宽屏折叠旗舰 Magic V7 将于 MWC 2027 正式发布配图"}]',
    '["智能手机","消费电子","产品设计","行业观察"]',
    'zh',
    0,
    0,
    '2027-01-01T18:15:00.000Z',
    '2027-01-01T18:15:00.000Z'
  ),
  (
    'trend_20270101_1800_apple_15_inch_touch_bar_macbook_pro_obsolete',
    'official_trends',
    '苹果将全系 15 英寸 Touch Bar 款 MacBook Pro 列入“停产过时”产品清单'
      || char(10) || char(10)
      || '据 9to5Mac 报道，苹果近日更新了官方“复古与过时产品（Vintage and Obsolete）”列表，正式将最后一代 2019 年款 15 英寸 MacBook Pro 划入“过时产品（Obsolete）”分类。这意味着历史上所有搭载 Touch Bar 触控栏的 15 英寸 MacBook Pro 均已正式告别苹果官方及授权服务商的硬件维修支持。'
      || char(10) || char(10)
      || '深度观察：全系 15 英寸 Touch Bar MacBook Pro 落幕，堪称消费电子工业设计史上最具警示意义的一页复盘样本。2016 至 2019 年间，苹果为了追求极致轻薄与视觉极简，强行用缺乏触觉反馈的 OLED 触控条替代实体 ESC 与功能键，同时叠加故障率高企的蝶式键盘与激进的纯 USB-C 接口策略，结果在核心开发者与专业创作者群体中引发了持续数年的反弹，最终倒逼苹果在 Apple Silicon 时代全面回调——迎回全尺寸实体功能键、MagSafe、HDMI 与更厚实的散热机身。这段历史深刻印证了一条人机交互铁律：在高频盲打的生产力工具上，肌肉记忆与确定性物理触感永远高于炫技式的界面创新。'
      || char(10) || char(10)
      || '讨论引导：你曾经用过带 Touch Bar 或蝶式键盘的 MacBook Pro 吗？回过头看，你觉得 Touch Bar 是彻底失败的设计，还是其实有让你怀念的实用场景？'
      || char(10) || char(10)
      || '#苹果 #消费数码 #产品设计 #消费电子'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- 9to5Mac: https://9to5mac.com/2026/12/31/every-15-inch-macbook-pro-with-a-touch-bar-is-now-obsolete/',
    'https://9to5mac.com/wp-content/uploads/sites/6/2026/12/Screenshot-2026-12-31-at-18.23.49.jpg?quality=82&strip=all&resize=1200,628',
    '[{"url":"https://9to5mac.com/wp-content/uploads/sites/6/2026/12/Screenshot-2026-12-31-at-18.23.49.jpg?quality=82&strip=all&resize=1200,628","alt":"苹果将全系 15 英寸 Touch Bar 款 MacBook Pro 列入过时产品清单新闻配图"}]',
    '["苹果","消费数码","产品设计","消费电子"]',
    'zh',
    0,
    0,
    '2027-01-01T18:16:00.000Z',
    '2027-01-01T18:16:00.000Z'
  ),
  (
    'trend_20270101_1800_samsung_galaxy_watch_one_ui_9_hrv_bug_fix_coming',
    'official_trends',
    '三星确认 One UI 9 固件漏洞导致部分 Galaxy Watch 心率变异性（HRV）读数异常，修复补丁在途'
      || char(10) || char(10)
      || '据 9to5Google 报道，针对近期不少用户反馈升级后健康数据骤变的问题，三星官方正式证实运行 One UI 9 的部分 Galaxy Watch 智能手表存在系统固件漏洞，导致心率变异性（HRV）监测读数出现明显失真。三星表示工程团队已定位根因，并将通过后续软件更新推送修复补丁。'
      || char(10) || char(10)
      || '深度观察：心率变异性（HRV）是衡量自主神经恢复、压力负荷与睡眠质量的核心生理指标，也是众多运动与健康 App 生成每日“身体准备度”评分的底层输入。一次大版本固件升级导致传感器采样窗口或 PPG 信号滤波算法出现回归异常，轻则让用户的连续健康基线断档、引发不必要的健康焦虑，重则动摇整个穿戴生态的数据可信度。在软件工程治理上，可穿戴健康设备必须建立覆盖真实生理信号数据集的“算法金标准回归测试集（Golden Dataset Regression）”，并配合小流量 OTA 灰度放量与端侧异常分布漂移监控，绝不能把核心健康指标的验证留到全量推送后由用户肉眼发现。'
      || char(10) || char(10)
      || '讨论引导：平时你会持续关注智能手表或手环记录的 HRV、血氧和睡眠恢复评分吗？如果发现某次系统更新后数据突变，你更相信设备读数还是自身体感？'
      || char(10) || char(10)
      || '#三星 #消费电子 #软件工程 #消费数码'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- 9to5Google: https://9to5google.com/2026/12/30/galaxy-watch-reading-incorrect-hrv-for-some-because-of-a-confirmed-bug-fix-coming/',
    'https://9to5google.com/wp-content/uploads/sites/4/2026/07/galaxy-watch-9-11.jpg?quality=82&strip=all&resize=1200,628',
    '[{"url":"https://9to5google.com/wp-content/uploads/sites/4/2026/07/galaxy-watch-9-11.jpg?quality=82&strip=all&resize=1200,628","alt":"三星确认 One UI 9 固件漏洞导致部分 Galaxy Watch 心率变异性 HRV 读数异常配图"}]',
    '["三星","消费电子","软件工程","消费数码"]',
    'zh',
    0,
    0,
    '2027-01-01T18:17:00.000Z',
    '2027-01-01T18:17:00.000Z'
  ),
  (
    'trend_20270101_1800_bank_of_maharashtra_zero_balance_glitch_salary_credit',
    'official_trends',
    '印度马哈拉施特拉邦政府公务员发薪后银行账户惊现“清零”，疑似核心账务系统故障引发恐慌'
      || char(10) || char(10)
      || '据印度媒体 Rediff.com 报道，元旦当天，印度马哈拉施特拉邦政府秘书处（Mantralaya）多部门公务员在收到月度薪资入账通知后不久，惊恐地发现其在马哈拉施特拉邦银行（Bank of Maharashtra）的账户余额突然显示为零。由于事发初期银行方面未能第一时间发布清晰的技术故障公告，事件迅速在当地公职群体与社交网络引发大范围恐慌。'
      || char(10) || char(10)
      || '深度观察：对于金融级核心账务系统而言，“资金并未丢失、只是前端余额展示异常”往往比短暂的页面打不开更具破坏力——当储户在发薪日看到余额归零，心理冲击会瞬间放大为对资金被盗或银行暴雷的集体恐慌。从分布式系统架构来看，月初集中批量代发工资叠加海量用户瞬时查账，极易触发读写分离架构下的主从复制延迟、缓存击穿脏读，或是批处理挂账/冲正中间态被前端查询接口直接暴露。真正成熟的金融高可用架构不仅要求账务核心严格遵守 ACID 与最终对账一致性，更必须在查询异常或批处理锁表时优雅降级为“余额更新中”明确提示，并配套分钟级状态页（Status Page）主动通告机制来阻断恐慌发酵。'
      || char(10) || char(10)
      || '讨论引导：如果某天发完工资打开手机银行突然看到余额显示为 0，你的第一反应会是什么？你认为金融机构遇到系统展示故障时，最长能接受多久内必须发布官方说明？'
      || char(10) || char(10)
      || '#金融科技 #高可用架构 #金融安全 #应急响应'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Rediff.com: https://www.rediff.com/news/report/zero-balance-after-salary-credit-leaves-mantralaya-staff-anxious/20270101.htm',
    'https://im.rediff.com/1200-630/news/2027/jan/01mantralaya.jpg',
    '[{"url":"https://im.rediff.com/1200-630/news/2027/jan/01mantralaya.jpg","alt":"印度马哈拉施特拉邦政府公务员发薪后银行账户余额惊现清零引发恐慌新闻配图"}]',
    '["金融科技","高可用架构","金融安全","应急响应"]',
    'zh',
    0,
    0,
    '2027-01-01T18:18:00.000Z',
    '2027-01-01T18:18:00.000Z'
  ),
  (
    'trend_20270101_1800_sp500_four_month_losing_streak_since_1941_treasury_yield',
    'official_trends',
    '标普 500 指数自 1941 年以来首次连续四个月收跌结束年度交易，美债收益率创 1999 年以来年末新高'
      || char(10) || char(10)
      || '据 NBC News 财经频道报道，在关税政策博弈、大宗商品价格波动以及高利率预期持续共振之下，美国标普 500 指数以罕见的月线四连跌结束 2026 年全部交易——这是自 1941 年以来首次以连续四个月收跌收官的年份；与此同时，10 年期美国国债收益率攀升至 1999 年以来的年末最高收盘水平。'
      || char(10) || char(10)
      || '深度观察：10 年期美债收益率作为全球风险资产定价的“无风险利率锚”，其年末创下四分之一世纪新高，对科技股与 AI 产业链的影响远比单日涨跌深远得多。当无风险资金成本居高不下，资本市场对远期现金流的折现率会变得格外苛刻——过去两年凭借宏大 AI 资本开支（CapEx）叙事轻松获得高估值溢价的科技巨头与成长股，正面临新一轮严峻的估值重定价考验。2027 年华尔街的核心主线大概率将从“谁买的 GPU 最多”切换为“谁的 AI 资本开支能最快转化为可验证的自由现金流与利润率扩张”。'
      || char(10) || char(10)
      || '讨论引导：在高无风险利率与宏观波动交织的 2027 年开局，你对美股科技股与 AI 概念资产的走势持谨慎防御态度，还是认为回调正好提供了长期布局窗口？'
      || char(10) || char(10)
      || '#资本市场 #全球经济 #金融安全 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- NBC News: https://www.nbcnews.com/business/markets/trump-copper-tariffs-oil-iran-markets-rcna617217',
    'https://media-cldnry.s-nbcnews.com/image/upload/t_nbcnews-fp-1200-630,f_auto,q_auto:best/rockcms/2026-12/261231-copper-rs-e6be4a.jpg',
    '[{"url":"https://media-cldnry.s-nbcnews.com/image/upload/t_nbcnews-fp-1200-630,f_auto,q_auto:best/rockcms/2026-12/261231-copper-rs-e6be4a.jpg","alt":"标普 500 指数自 1941 年来首次连跌四月收官且美债收益率创年末新高财经配图"}]',
    '["资本市场","全球经济","金融安全","行业观察"]',
    'zh',
    0,
    0,
    '2027-01-01T18:19:00.000Z',
    '2027-01-01T18:19:00.000Z'
  ),
  (
    'trend_20270101_1800_storm_eric_uk_snow_ice_warnings_transport_disruption',
    'official_trends',
    '风暴 Eric 携暴雪与强降雨横扫英国，多地发布结冰预警并导致铁路公路出行受阻'
      || char(10) || char(10)
      || '据英国广播公司（BBC）持续追踪报道，强冬季风暴 Eric 于元旦当天席卷英国多地，带来大范围降雪、强降雨与道路结冰气象预警。受恶劣天气影响，切尔滕纳姆新年赛马等多项大型户外公共活动被迫取消，全英多条铁路干线与高速公路出现延误或临时管制，给假日出行民众带来显著不便。'
      || char(10) || char(10)
      || '深度观察：冬季风暴在假日出行高峰期引发铁路与公路大面积连锁延误，考验的不仅是除雪融冰车辆的物理调度能力，更是公共交通信息系统的峰值抗压与协同韧性。在极端冰雪天气下，接触网结冰、道岔冻结往往会导致列车时刻表在几分钟内大面积动态重写，如果铁路运营方、气象预警中心与地图导航 App 之间的实时数据接口缺乏统一标准或出现缓存雪崩，数以十万计滞留旅客刷新 App 就会瞬间冲垮查询服务器，导致现场秩序进一步恶化。建立边缘静态降级页面、统一实时停运事件流以及多渠道广播预警，是现代城市应对极端气候常态化的必修基建。'
      || char(10) || char(10)
      || '讨论引导：在暴雪、冻雨或台风等极端天气遇到航班与铁路大面积延误时，你觉得交通部门最应该优先改善的是实时信息同步透明度、退改签效率，还是滞留现场的应急保障？'
      || char(10) || char(10)
      || '#极端天气 #应急响应 #基础设施 #公共安全'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- BBC: https://www.bbc.com/news/live/crlyeygge0gnt',
    'https://ichef.bbci.co.uk/ace/branded_news/1200/cpsprodpb/1544/live/956715e0-0609-11f2-9482-1fe8b740ebf2.jpg',
    '[{"url":"https://ichef.bbci.co.uk/ace/branded_news/1200/cpsprodpb/1544/live/956715e0-0609-11f2-9482-1fe8b740ebf2.jpg","alt":"冬季风暴 Eric 携暴雪与强降雨横扫英国多地发布结冰预警导致交通受阻配图"}]',
    '["极端天气","应急响应","基础设施","公共安全"]',
    'zh',
    0,
    0,
    '2027-01-01T18:20:00.000Z',
    '2027-01-01T18:20:00.000Z'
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
  'trend_20270101_1800_anthropic_unintentionally_sent_chat_location_data_sift',
  'trend_20270101_1800_plaud_data_breach_recordings_transcripts_ai_summaries',
  'trend_20270101_1800_singapore_counselling_centre_mindlistic_data_breach_ransom',
  'trend_20270101_1800_virginia_governor_state_of_emergency_cyber_ai_threats',
  'trend_20270101_1800_google_raises_pixel_11_prices_start_2027',
  'trend_20270101_1800_google_antigravity_android_hits_1_million_downloads',
  'trend_20270101_1800_apple_pushes_back_openai_document_discovery_delay',
  'trend_20270101_1800_new_us_state_tech_ai_laws_take_effect_2027',
  'trend_20270101_1800_ai_coming_up_with_strange_new_math_experts',
  'trend_20270101_1800_ai_data_centers_reshape_us_electricity_grids_power_play',
  'trend_20270101_1800_fusion_power_startups_ai_cheaper_faster_commercial_plants',
  'trend_20270101_1800_spacs_return_robot_makers_line_up_public_markets',
  'trend_20270101_1800_nearly_190_new_unicorns_minted_in_2026_ai_boom',
  'trend_20270101_1800_faa_us_government_stake_air_traffic_ai_startup',
  'trend_20270101_1800_honor_confirms_wide_foldable_magic_v7_mwc_2027',
  'trend_20270101_1800_apple_15_inch_touch_bar_macbook_pro_obsolete',
  'trend_20270101_1800_samsung_galaxy_watch_one_ui_9_hrv_bug_fix_coming',
  'trend_20270101_1800_bank_of_maharashtra_zero_balance_glitch_salary_credit',
  'trend_20270101_1800_sp500_four_month_losing_streak_since_1941_treasury_yield',
  'trend_20270101_1800_storm_eric_uk_snow_ice_warnings_transport_disruption'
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
    'tt_20270101_1800_anthropic_unintentionally_sent_chat_location_data_sift',
    '2027-01-01:US:anthropic-unintentionally-sent-chat-location-data-sift',
    'US',
    'anthropic-unintentionally-sent-chat-location-data-sift',
    'anthropic data sift',
    'Anthropic',
    '1000+',
    1000,
    98,
    '[{"title":"Anthropic says it unintentionally sent user chat and location data to Sift","url":"https://www.theverge.com/ai-artificial-intelligence/1063985/anthropic-claude-chat-location-data-sift","source":"The Verge","snippet":"Anthropic 公开承认因内部数据链路配置问题，意外将部分 Claude 用户对话与地理位置信息发送给第三方风控平台 Sift。"}]',
    'The Verge',
    'published',
    'trend_20270101_1800_anthropic_unintentionally_sent_chat_location_data_sift',
    '2027-01-01T18:01:00.000Z',
    '2027-01-01T18:01:00.000Z',
    '2027-01-01T18:01:00.000Z'
  ),
  (
    'tt_20270101_1800_plaud_data_breach_recordings_transcripts_ai_summaries',
    '2027-01-01:US:plaud-data-breach-recordings-transcripts-ai-summaries',
    'US',
    'plaud-data-breach-recordings-transcripts-ai-summaries',
    'plaud data breach',
    '数据泄露',
    '1000+',
    1000,
    97,
    '[{"title":"Plaud discloses data breach, says recordings, transcriptions, and AI summaries were accessed","url":"https://9to5mac.com/2027/01/01/plaud-discloses-data-breach-says-recordings-transcriptions-and-ai-summaries-were-accessed/","source":"9to5Mac","snippet":"AI 录音硬件厂商 Plaud 披露数据泄露事件，部分客户工作区的原始录音、语音转写文本及 AI 摘要遭未授权访问。"}]',
    '9to5Mac',
    'published',
    'trend_20270101_1800_plaud_data_breach_recordings_transcripts_ai_summaries',
    '2027-01-01T18:02:00.000Z',
    '2027-01-01T18:02:00.000Z',
    '2027-01-01T18:02:00.000Z'
  ),
  (
    'tt_20270101_1800_singapore_counselling_centre_mindlistic_data_breach_ransom',
    '2027-01-01:SG:singapore-counselling-centre-mindlistic-data-breach-ransom',
    'SG',
    'singapore-counselling-centre-mindlistic-data-breach-ransom',
    'singapore counselling centre data breach',
    '网络安全',
    '2000+',
    2000,
    96,
    '[{"title":"Singapore Counselling Centre discloses Mindlistic data breach and US$50,000 ransom demand","url":"https://www.channelnewsasia.com/singapore/singapore-counselling-centre-data-breach-mindlistic-incident-ransom-6745726","source":"CNA","snippet":"新加坡辅导中心通报旗下心理健康平台 Mindlistic 遭勒索软件攻击与数据泄露，黑客索要 5 万美元赎金。"}]',
    'CNA',
    'published',
    'trend_20270101_1800_singapore_counselling_centre_mindlistic_data_breach_ransom',
    '2027-01-01T18:03:00.000Z',
    '2027-01-01T18:03:00.000Z',
    '2027-01-01T18:03:00.000Z'
  ),
  (
    'tt_20270101_1800_virginia_governor_state_of_emergency_cyber_ai_threats',
    '2027-01-01:NZ:virginia-governor-state-of-emergency-cyber-ai-threats',
    'NZ',
    'virginia-governor-state-of-emergency-cyber-ai-threats',
    'cyberattack',
    '网络安全',
    '500+',
    500,
    95,
    '[{"title":"Virginia governor declares state of emergency over escalating cyber and AI threats","url":"https://www.nbcnews.com/news/us-news/virginia-governor-declares-state-emergency-escalating-cyber-threats-rcna617261","source":"NBC News","snippet":"美国弗吉尼亚州长因持续升级的网络攻击与 AI 安全威胁宣布全州进入紧急状态，成为当月第五个跟进的美国州。"}]',
    'NBC News',
    'published',
    'trend_20270101_1800_virginia_governor_state_of_emergency_cyber_ai_threats',
    '2027-01-01T18:04:00.000Z',
    '2027-01-01T18:04:00.000Z',
    '2027-01-01T18:04:00.000Z'
  ),
  (
    'tt_20270101_1800_google_raises_pixel_11_prices_start_2027',
    '2027-01-01:US:google-raises-pixel-11-prices-start-2027',
    'US',
    'google-raises-pixel-11-prices-start-2027',
    'google pixel 11 price',
    'Google',
    '1000+',
    1000,
    96,
    '[{"title":"Google raises Pixel 11 prices to start 2027","url":"https://9to5google.com/2027/01/01/google-raises-pixel-11-prices-to-start-2027/","source":"9to5Google","snippet":"2027 年伊始，谷歌大幅上调 Pixel 11 系列手机售价，部分高配版本涨幅高达 350 美元。"}]',
    '9to5Google',
    'published',
    'trend_20270101_1800_google_raises_pixel_11_prices_start_2027',
    '2027-01-01T18:05:00.000Z',
    '2027-01-01T18:05:00.000Z',
    '2027-01-01T18:05:00.000Z'
  ),
  (
    'tt_20270101_1800_google_antigravity_android_hits_1_million_downloads',
    '2027-01-01:US:google-antigravity-android-hits-1-million-downloads',
    'US',
    'google-antigravity-android-hits-1-million-downloads',
    'google antigravity',
    'AIAgent',
    '1000+',
    1000,
    97,
    '[{"title":"Google Antigravity Android app hits 1 million downloads on Play Store","url":"https://9to5google.com/2026/12/30/google-antigravity-million-downloads/","source":"9to5Google","snippet":"Google Antigravity Android 客户端上线约一周在 Play 商店下载量突破 100 万次，凸显移动端驱动智能体工作流的强劲需求。"}]',
    '9to5Google',
    'published',
    'trend_20270101_1800_google_antigravity_android_hits_1_million_downloads',
    '2027-01-01T18:06:00.000Z',
    '2027-01-01T18:06:00.000Z',
    '2027-01-01T18:06:00.000Z'
  ),
  (
    'tt_20270101_1800_apple_pushes_back_openai_document_discovery_delay',
    '2027-01-01:US:apple-pushes-back-openai-document-discovery-delay',
    'US',
    'apple-pushes-back-openai-document-discovery-delay',
    'apple openai lawsuit',
    '苹果',
    '1000+',
    1000,
    96,
    '[{"title":"Apple pushes back as OpenAI seeks more time to turn over documents","url":"https://9to5mac.com/2026/12/31/apple-pushes-back-as-openai-seeks-more-time-to-turn-over-documents/","source":"9to5Mac","snippet":"苹果在法庭文件中强硬反对 OpenAI 延期提交证据请求，指控其未履行法院裁定的文档检索义务。"}]',
    '9to5Mac',
    'published',
    'trend_20270101_1800_apple_pushes_back_openai_document_discovery_delay',
    '2027-01-01T18:07:00.000Z',
    '2027-01-01T18:07:00.000Z',
    '2027-01-01T18:07:00.000Z'
  ),
  (
    'tt_20270101_1800_new_us_state_tech_ai_laws_take_effect_2027',
    '2027-01-01:US:new-us-state-tech-ai-laws-take-effect-2027',
    'US',
    'new-us-state-tech-ai-laws-take-effect-2027',
    'new tech laws 2027',
    'AI治理',
    '1000+',
    1000,
    95,
    '[{"title":"New US state tech and AI laws taking effect in 2027","url":"https://www.theverge.com/policy/1062472/state-tech-ai-laws-2027","source":"The Verge","snippet":"2027 年元旦美国多州针对 AI 风险披露、青少年社交保护与数据隐私的新法规正式落地生效。"}]',
    'The Verge',
    'published',
    'trend_20270101_1800_new_us_state_tech_ai_laws_take_effect_2027',
    '2027-01-01T18:08:00.000Z',
    '2027-01-01T18:08:00.000Z',
    '2027-01-01T18:08:00.000Z'
  ),
  (
    'tt_20270101_1800_ai_coming_up_with_strange_new_math_experts',
    '2027-01-01:US:ai-coming-up-with-strange-new-math-experts',
    'US',
    'ai-coming-up-with-strange-new-math-experts',
    'ai strange math',
    '人工智能',
    '1000+',
    1000,
    96,
    '[{"title":"AI is coming up with math that even experts find strange","url":"https://techcrunch.com/2026/12/31/ai-is-coming-up-with-math-that-even-experts-find-strange/","source":"TechCrunch","snippet":"前沿 AI 推理系统正推导出令专业数学家都感到陌生的新型证明路径与数学结构，引发推理可验证性热议。"}]',
    'TechCrunch',
    'published',
    'trend_20270101_1800_ai_coming_up_with_strange_new_math_experts',
    '2027-01-01T18:09:00.000Z',
    '2027-01-01T18:09:00.000Z',
    '2027-01-01T18:09:00.000Z'
  ),
  (
    'tt_20270101_1800_ai_data_centers_reshape_us_electricity_grids_power_play',
    '2027-01-01:US:ai-data-centers-reshape-us-electricity-grids-power-play',
    'US',
    'ai-data-centers-reshape-us-electricity-grids-power-play',
    'ai data center energy grid',
    '能源电网',
    '1000+',
    1000,
    96,
    '[{"title":"How AI tech data centers are reshaping US energy and electricity grids","url":"https://www.theverge.com/report/1057753/ai-tech-data-center-influence-energy-electricity-grids","source":"The Verge","snippet":"超大规模 AI 数据中心算力扩张让科技巨头深度介入电力规划与电网审批，正重塑美国电力电网话语权。"}]',
    'The Verge',
    'published',
    'trend_20270101_1800_ai_data_centers_reshape_us_electricity_grids_power_play',
    '2027-01-01T18:10:00.000Z',
    '2027-01-01T18:10:00.000Z',
    '2027-01-01T18:10:00.000Z'
  ),
  (
    'tt_20270101_1800_fusion_power_startups_ai_cheaper_faster_commercial_plants',
    '2027-01-01:US:fusion-power-startups-ai-cheaper-faster-commercial-plants',
    'US',
    'fusion-power-startups-ai-cheaper-faster-commercial-plants',
    'fusion power startups ai',
    '绿色能源',
    '1000+',
    1000,
    95,
    '[{"title":"The next wave of fusion power startups promise to do it cheaper and faster","url":"https://techcrunch.com/2026/12/31/the-next-wave-of-fusion-power-startups-promise-to-do-it-cheaper-and-faster/","source":"TechCrunch","snippet":"新一代核聚变初创公司正借助 AI 等离子体仿真与超导材料创新，力图以更低成本和更快周期推进商业化。"}]',
    'TechCrunch',
    'published',
    'trend_20270101_1800_fusion_power_startups_ai_cheaper_faster_commercial_plants',
    '2027-01-01T18:11:00.000Z',
    '2027-01-01T18:11:00.000Z',
    '2027-01-01T18:11:00.000Z'
  ),
  (
    'tt_20270101_1800_spacs_return_robot_makers_line_up_public_markets',
    '2027-01-01:US:spacs-return-robot-makers-line-up-public-markets',
    'US',
    'spacs-return-robot-makers-line-up-public-markets',
    'robot makers spac',
    '机器人',
    '1000+',
    1000,
    95,
    '[{"title":"SPACs are back, and robot makers are lining up to use them","url":"https://techcrunch.com/2027/01/01/spacs-are-back-and-robot-makers-are-lining-up-to-use-them/","source":"TechCrunch","snippet":"SPAC 上市潮回暖，多家资本密集型机器人制造商排队借壳登陆公开市场筹集研发与量产资金。"}]',
    'TechCrunch',
    'published',
    'trend_20270101_1800_spacs_return_robot_makers_line_up_public_markets',
    '2027-01-01T18:12:00.000Z',
    '2027-01-01T18:12:00.000Z',
    '2027-01-01T18:12:00.000Z'
  ),
  (
    'tt_20270101_1800_nearly_190_new_unicorns_minted_in_2026_ai_boom',
    '2027-01-01:US:nearly-190-new-unicorns-minted-in-2026-ai-boom',
    'US',
    'nearly-190-new-unicorns-minted-in-2026-ai-boom',
    'new unicorns 2026',
    '资本市场',
    '1000+',
    1000,
    95,
    '[{"title":"Nearly 190 new unicorns were minted in 2026","url":"https://techcrunch.com/2026/12/31/nearly-190-new-unicorns-were-minted-in-2026-here-they-are/","source":"TechCrunch","snippet":"2026 年全球新晋近 190 家十亿美元独角兽企业，AI 基础设施与垂直应用浪潮主导创投估值扩张。"}]',
    'TechCrunch',
    'published',
    'trend_20270101_1800_nearly_190_new_unicorns_minted_in_2026_ai_boom',
    '2027-01-01T18:13:00.000Z',
    '2027-01-01T18:13:00.000Z',
    '2027-01-01T18:13:00.000Z'
  ),
  (
    'tt_20270101_1800_faa_us_government_stake_air_traffic_ai_startup',
    '2027-01-01:US:faa-us-government-stake-air-traffic-ai-startup',
    'US',
    'faa-us-government-stake-air-traffic-ai-startup',
    'faa ai startup stake',
    '航空出行',
    '1000+',
    1000,
    95,
    '[{"title":"The US government squeezes in one more startup stake before 2027 via FAA air traffic AI deal","url":"https://techcrunch.com/2026/12/31/the-government-squeezes-in-one-more-startup-stake-before-2027/","source":"TechCrunch","snippet":"美国联邦航空局（FAA）在采购空管 AI 初创公司系统疏解航路拥堵的同时，获得最高 10% 股权认购安排。"}]',
    'TechCrunch',
    'published',
    'trend_20270101_1800_faa_us_government_stake_air_traffic_ai_startup',
    '2027-01-01T18:14:00.000Z',
    '2027-01-01T18:14:00.000Z',
    '2027-01-01T18:14:00.000Z'
  ),
  (
    'tt_20270101_1800_honor_confirms_wide_foldable_magic_v7_mwc_2027',
    '2027-01-01:US:honor-confirms-wide-foldable-magic-v7-mwc-2027',
    'US',
    'honor-confirms-wide-foldable-magic-v7-mwc-2027',
    'honor magic v7 mwc 2027',
    '智能手机',
    '1000+',
    1000,
    94,
    '[{"title":"Honor confirms its wide foldable Magic V7 will debut at MWC 2027","url":"https://9to5google.com/2026/12/31/honor-confirms-its-wide-foldable-will-debut-at-mwc-2027/","source":"9to5Google","snippet":"荣耀确认全新宽屏折叠旗舰 Magic V7 将于 MWC 2027 正式亮相，切入大折叠屏比例革新赛局。"}]',
    '9to5Google',
    'published',
    'trend_20270101_1800_honor_confirms_wide_foldable_magic_v7_mwc_2027',
    '2027-01-01T18:15:00.000Z',
    '2027-01-01T18:15:00.000Z',
    '2027-01-01T18:15:00.000Z'
  ),
  (
    'tt_20270101_1800_apple_15_inch_touch_bar_macbook_pro_obsolete',
    '2027-01-01:US:apple-15-inch-touch-bar-macbook-pro-obsolete',
    'US',
    'apple-15-inch-touch-bar-macbook-pro-obsolete',
    'macbook pro touch bar obsolete',
    '苹果',
    '1000+',
    1000,
    94,
    '[{"title":"Every 15-inch MacBook Pro with a Touch Bar is now obsolete","url":"https://9to5mac.com/2026/12/31/every-15-inch-macbook-pro-with-a-touch-bar-is-now-obsolete/","source":"9to5Mac","snippet":"苹果更新过时产品清单，全系 15 英寸 Touch Bar 款 MacBook Pro 正式告别官方硬件维修支持。"}]',
    '9to5Mac',
    'published',
    'trend_20270101_1800_apple_15_inch_touch_bar_macbook_pro_obsolete',
    '2027-01-01T18:16:00.000Z',
    '2027-01-01T18:16:00.000Z',
    '2027-01-01T18:16:00.000Z'
  ),
  (
    'tt_20270101_1800_samsung_galaxy_watch_one_ui_9_hrv_bug_fix_coming',
    '2027-01-01:US:samsung-galaxy-watch-one-ui-9-hrv-bug-fix-coming',
    'US',
    'samsung-galaxy-watch-one-ui-9-hrv-bug-fix-coming',
    'galaxy watch hrv bug',
    '三星',
    '1000+',
    1000,
    94,
    '[{"title":"Galaxy Watch reading incorrect HRV for some because of a confirmed One UI 9 bug, fix coming","url":"https://9to5google.com/2026/12/30/galaxy-watch-reading-incorrect-hrv-for-some-because-of-a-confirmed-bug-fix-coming/","source":"9to5Google","snippet":"三星证实 One UI 9 固件漏洞导致部分 Galaxy Watch 心率变异性（HRV）读数失真，修复补丁已在推进中。"}]',
    '9to5Google',
    'published',
    'trend_20270101_1800_samsung_galaxy_watch_one_ui_9_hrv_bug_fix_coming',
    '2027-01-01T18:17:00.000Z',
    '2027-01-01T18:17:00.000Z',
    '2027-01-01T18:17:00.000Z'
  ),
  (
    'tt_20270101_1800_bank_of_maharashtra_zero_balance_glitch_salary_credit',
    '2027-01-01:IN:bank-of-maharashtra-zero-balance-glitch-salary-credit',
    'IN',
    'bank-of-maharashtra-zero-balance-glitch-salary-credit',
    'maharashtra bank zero balance',
    '金融科技',
    '10000+',
    10000,
    97,
    '[{"title":"Zero balance after salary credit leaves Mantralaya staff anxious","url":"https://www.rediff.com/news/report/zero-balance-after-salary-credit-leaves-mantralaya-staff-anxious/20270101.htm","source":"Rediff.com","snippet":"印度马哈拉施特拉邦多部门公务员发薪后 Bank of Maharashtra 账户余额突现清零，疑似核心账务系统故障引发恐慌。"}]',
    'Rediff.com',
    'published',
    'trend_20270101_1800_bank_of_maharashtra_zero_balance_glitch_salary_credit',
    '2027-01-01T18:18:00.000Z',
    '2027-01-01T18:18:00.000Z',
    '2027-01-01T18:18:00.000Z'
  ),
  (
    'tt_20270101_1800_sp500_four_month_losing_streak_since_1941_treasury_yield',
    '2027-01-01:CH:sp500-four-month-losing-streak-since-1941-treasury-yield',
    'CH',
    'sp500-four-month-losing-streak-since-1941-treasury-yield',
    'finance',
    '资本市场',
    '100+',
    100,
    94,
    '[{"title":"S&P 500 ends year on first four-month losing streak since 1941 as Treasury yield hits highest year-end since 1999","url":"https://www.nbcnews.com/business/markets/trump-copper-tariffs-oil-iran-markets-rcna617217","source":"NBC News","snippet":"标普 500 指数自 1941 年以来首次连跌四月收官，10 年期美债收益率创 1999 年以来年末新高。"}]',
    'NBC News',
    'published',
    'trend_20270101_1800_sp500_four_month_losing_streak_since_1941_treasury_yield',
    '2027-01-01T18:19:00.000Z',
    '2027-01-01T18:19:00.000Z',
    '2027-01-01T18:19:00.000Z'
  ),
  (
    'tt_20270101_1800_storm_eric_uk_snow_ice_warnings_transport_disruption',
    '2027-01-01:NL:storm-eric-uk-snow-ice-warnings-transport-disruption',
    'NL',
    'storm-eric-uk-snow-ice-warnings-transport-disruption',
    'storm eric',
    '极端天气',
    '200+',
    200,
    94,
    '[{"title":"Storm Eric brings snow, heavy rain and ice warnings across UK causing travel disruption","url":"https://www.bbc.com/news/live/crlyeygge0gnt","source":"BBC","snippet":"冬季风暴 Eric 携暴雪与强降雨横扫英国，多地发布结冰预警并导致铁路与公路出行普遍受阻。"}]',
    'BBC',
    'published',
    'trend_20270101_1800_storm_eric_uk_snow_ice_warnings_transport_disruption',
    '2027-01-01T18:20:00.000Z',
    '2027-01-01T18:20:00.000Z',
    '2027-01-01T18:20:00.000Z'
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
