-- Idempotent seed migration for 2027-01-01 00:00 UTC batch of 20 AI-polished Chinese trend posts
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
    'trend_20270101_0000_hacker_steals_google_gemini_ai_code_feds_search',
    'official_trends',
    '黑客窃取员工凭证盗走 Google Gemini 核心 AI 代码，美联邦机构介入追查'
      || char(10) || char(10)
      || '据 NPR 报道，一名黑客通过窃取 Google 员工访问凭证，成功侵入并盗走了 Google 旗舰大模型 Gemini 相关的核心软件代码。目前美国联邦调查机构已正式介入，全力追查攻击者身份与外泄代码的潜在流向，引发硅谷对顶级 AI 研发基础设施安全边界的高度警觉。'
      || char(10) || char(10)
      || '深度观察：这起事件再次印证，哪怕是拥有全球顶级安全工程团队的科技巨头，身份凭证与内部代码仓库权限管理依然是攻防博弈中最脆弱的环节。前沿大模型的核心代码与模型权重兼具极高商业壁垒与国家级战略敏感度，仅靠传统边界防火墙已不足以兜底，必须在研发全链路落地硬件级 FIDO2/WebAuthn 密钥认证、短生命周期凭证、细粒度代码库按需授权以及异常拉取行为的实时阻断与水印溯源。'
      || char(10) || char(10)
      || '讨论引导：在 AI 研发节奏极快、跨团队高频协作的环境下，你认为企业应该如何在“极致开发效率”与“零信任代码防泄漏”之间划定合理红线？'
      || char(10) || char(10)
      || '#Google #AI安全 #网络安全 #数据泄露'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- NPR: https://www.npr.org/2026/12/30/nx-s1-6096162/hacker-steals-googles-powerful-ai-code-feds-search-for-attacker',
    'https://npr.brightspotcdn.com/dims3/default/strip/false/crop/7593x4271+0+395/resize/1400/quality/85/format/webp/?url=https%3A%2F%2Fnpr-production-npr.s3.us-east-1.amazonaws.com%2Fbrightspot%2F0d%2F26%2F8b36db0b4d6cb005c48292ceb165%2Fap26343571520430.jpg',
    '[{"url":"https://npr.brightspotcdn.com/dims3/default/strip/false/crop/7593x4271+0+395/resize/1400/quality/85/format/webp/?url=https%3A%2F%2Fnpr-production-npr.s3.us-east-1.amazonaws.com%2Fbrightspot%2F0d%2F26%2F8b36db0b4d6cb005c48292ceb165%2Fap26343571520430.jpg","alt":"黑客窃取 Google 员工凭证盗走 Gemini 核心 AI 代码引发美国联邦调查新闻配图"}]',
    '["Google","AI安全","网络安全","数据泄露"]',
    'zh',
    0,
    0,
    '2027-01-01T00:01:00.000Z',
    '2027-01-01T00:01:00.000Z'
  ),
  (
    'trend_20270101_0000_ai_warnings_push_replace_worlds_cryptography',
    'official_trends',
    'AI 与前沿算力安全预警频发，全球正加速替换传统数字密码学基础设施'
      || char(10) || char(10)
      || '据马来西亚主流媒体 The Star 报道，近期多方安全专家与监管机构接连发出警示，指出人工智能自动化漏洞挖掘能力与前沿算力演进正持续削弱现有数字加密体系的安全余量，正倒逼全球金融、政务与云基础设施运营方加快向新一代抗量子密码学底座迁移。'
      || char(10) || char(10)
      || '深度观察：现代互联网建立在 RSA、ECC 等公钥密码算法之上，而替换全球密码基础设施并非简单的库版本升级，而是横跨 TLS 握手、硬件安全模块（HSM）、芯片安全启动与数字签名体系的系统级重构。由于后量子算法在密钥尺寸与计算开销上显著高于传统算法，企业必须尽早推进“密码敏捷性（Crypto-Agility）”架构抽象，让底层算法切换能够平滑灰度推进，而非等到算法被实质攻破才仓促应急。'
      || char(10) || char(10)
      || '讨论引导：在你的日常开发或企业安全架构中，目前是否已经开始盘点遗留加密算法并尝试引入混合后量子 TLS 方案？你最担心哪类兼容性问题？'
      || char(10) || char(10)
      || '#密码学 #后量子密码 #AI安全 #网络安全'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- The Star: https://www.thestar.com.my/tech/tech-news/2026/12/31/ai-warnings-trigger-a-push-to-replace-worlds-cryptography',
    'https://apicms.thestar.com.my/uploads/images/2026/12/31/4286513.jpg',
    '[{"url":"https://apicms.thestar.com.my/uploads/images/2026/12/31/4286513.jpg","alt":"AI 安全预警推动全球加速替换传统数字密码学基础设施新闻配图"}]',
    '["密码学","后量子密码","AI安全","网络安全"]',
    'zh',
    0,
    0,
    '2027-01-01T00:02:00.000Z',
    '2027-01-01T00:02:00.000Z'
  ),
  (
    'trend_20270101_0000_faa_deal_potential_stake_air_space_intelligence',
    'official_trends',
    '美国 FAA 与航空 AI 创企 Air Space Intelligence 达成协议，探索股权合作升级空管'
      || char(10) || char(10)
      || '据 CNBC 报道，美国联邦航空局（FAA）宣布与航空人工智能创业公司 Air Space Intelligence 达成协议，双方将探索潜在股权合作模式，旨在借助 AI 预测与实时流量优化技术升级美国老化的空中交通管制与航空调度基础设施。'
      || char(10) || char(10)
      || '深度观察：将 AI 深度引入空管这类“安全关键型（Safety-Critical）”国家基础设施，最大的工程门槛从来不是预测模型精度本身，而是确定性边界、可解释性与人在回路（Human-in-the-Loop）的容错机制。FAA 尝试以潜在股权绑定技术供应商，一方面意在打破传统政府采购周期漫长、外包系统迭代僵化的困局，另一方面也意味着航迹优化算法必须与现役雷达、气象及 ADS-B 数据流完成高可靠低延迟耦合，经受极端天气与大面积备降场景的压力考验。'
      || char(10) || char(10)
      || '讨论引导：对于用 AI 辅助优化空中交通调度与航路规划，你认为它能显著减少航班延误，还是对安全关键系统引入 AI 持审慎态度？'
      || char(10) || char(10)
      || '#航空出行 #AI应用 #基础设施 #人工智能'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- CNBC: https://www.cnbc.com/2026/12/31/faa-air-space-intelligence-deal-equity-stake.html',
    'https://image.cnbcfm.com/api/v1/image/108551470-17946086502026-11-13t221602z_198840201_rc24noan3kug_rtrmadp_0_usa-faa-ground-stop.jpeg?v=1794608746&w=1920&h=1080',
    '[{"url":"https://image.cnbcfm.com/api/v1/image/108551470-17946086502026-11-13t221602z_198840201_rc24noan3kug_rtrmadp_0_usa-faa-ground-stop.jpeg?v=1794608746&w=1920&h=1080","alt":"美国联邦航空局 FAA 与航空 AI 公司 Air Space Intelligence 达成合作协议新闻配图"}]',
    '["航空出行","AI应用","基础设施","人工智能"]',
    'zh',
    0,
    0,
    '2027-01-01T00:03:00.000Z',
    '2027-01-01T00:03:00.000Z'
  ),
  (
    'trend_20270101_0000_apple_2027_roadmap_ai_glasses_iphone_20_homeview',
    'official_trends',
    '2027 苹果新品路线图曝光：AI 智能眼镜、20 周年 iPhone 20 与桌面机器人 HomeView 齐发'
      || char(10) || char(10)
      || '据 MacRumors 综合供应链与行业消息梳理，2027 年恰逢 iPhone 问世 20 周年，苹果正筹备近年来最具雄心的硬件大年——预计推出首款轻量化 AI 智能眼镜、年初常规更新的 iPhone 18、重磅纪念版 iPhone 20，以及带机械臂屏幕的家庭桌面机器人 HomeView 等多款新品。'
      || char(10) || char(10)
      || '深度观察：从单一智能手机到智能眼镜与家庭桌面机器人，苹果 2027 年的产品矩阵本质上是在构建“多模态端侧 AI 硬件入口群”。相较于纯云端硬件，苹果的核心筹码在于自研低功耗芯片、隐私优先的端云协同推理，以及跨设备无缝接力体验；但眼镜端面临光学模组重量与全天续航的物理极限，桌面机器人则要跨越家庭场景的高频刚需门槛，能否真正重演 iPhone 式的生态跃迁，将直接决定苹果未来十年的增长曲线。'
      || char(10) || char(10)
      || '讨论引导：在苹果 2027 年传闻的 AI 智能眼镜、20 周年特别版 iPhone 20 和桌面机器人 HomeView 中，哪一款最有可能让你真正掏钱升级？'
      || char(10) || char(10)
      || '#苹果 #AI硬件 #智能手机 #机器人'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- MacRumors: https://www.macrumors.com/guide/what-to-expect-from-apple-2027/',
    'https://images.macrumors.com/t/9GFvUXQ9rkhhDHPM7rM5kLFRB30=/2500x/article-new/2026/12/What-to-Expect-From-Apple-in-2027-Feature.jpg',
    '[{"url":"https://images.macrumors.com/t/9GFvUXQ9rkhhDHPM7rM5kLFRB30=/2500x/article-new/2026/12/What-to-Expect-From-Apple-in-2027-Feature.jpg","alt":"2027 年苹果新品路线图曝光涵盖 AI 智能眼镜、iPhone 20 与桌面机器人 HomeView 配图"}]',
    '["苹果","AI硬件","智能手机","机器人"]',
    'zh',
    0,
    0,
    '2027-01-01T00:04:00.000Z',
    '2027-01-01T00:04:00.000Z'
  ),
  (
    'trend_20270101_0000_apple_epic_submit_50_documents_judge_app_store',
    'official_trends',
    '苹果与 Epic 诉讼再升级：美法官勒令限期提交 50 份内部文件审查外链抽成争议'
      || char(10) || char(10)
      || '据 MacRumors 报道，围绕 App Store 外部支付链接抽成政策的执行合规性，以及 Epic Games 指控苹果不当隐匿关键内部沟通记录的争议，美国联邦治安法官已下达最后通牒，勒令双方在截止日期前向法庭提交 50 份苹果内部文件接受私下审查（In Camera Review）。'
      || char(10) || char(10)
      || '深度观察：苹果与 Epic 旷日持久的法律拉锯，已远超两家企业的商业恩怨，而是全球移动应用分发平台“抽成权与开放边界”的标杆判例。当法院此前要求放开外链支付后，平台通过费率设计与合规摩擦维持商业护城河的做法，正面临司法证据开示（Discovery）的强力穿透。一旦内部决策文件坐实规避禁令的意图，不仅可能触发更严厉的合规整改，也将深远影响全球手游、订阅制 SaaS 与 AI 应用的移动端变现架构。'
      || char(10) || char(10)
      || '讨论引导：对于应用商店对外部跳转支付仍收取高额技术服务费的做法，你站在维护平台统一安全体验的苹果一边，还是支持更彻底开放支付竞争的 Epic 一边？'
      || char(10) || char(10)
      || '#苹果 #游戏开发 #行业观察 #软件工程'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- MacRumors: https://www.macrumors.com/2026/12/29/apple-and-epic-have-until-tomorrow-for-documents/',
    'https://images.macrumors.com/t/-CV6eWobN2rZ-9lCcbnibyTCe2I=/1794x/article-new/2021/05/app-store-blue-banner-epic-1.jpg',
    '[{"url":"https://images.macrumors.com/t/-CV6eWobN2rZ-9lCcbnibyTCe2I=/1794x/article-new/2021/05/app-store-blue-banner-epic-1.jpg","alt":"苹果与 Epic Games 因 App Store 外链支付争议被法官勒令限期提交内部文件新闻配图"}]',
    '["苹果","游戏开发","行业观察","软件工程"]',
    'zh',
    0,
    0,
    '2027-01-01T00:05:00.000Z',
    '2027-01-01T00:05:00.000Z'
  ),
  (
    'trend_20270101_0000_ai_training_data_fight_spreads_to_ai_rivals_claude_grok',
    'official_trends',
    'AI 训练数据战火烧向同行内部：传马斯克团队曾用 Claude 输出数据辅助训练 Grok'
      || char(10) || char(10)
      || '据 K-EnterTech Hub 综合外媒报道，消息指埃隆·马斯克旗下 AI 团队曾利用竞争对手 Anthropic 旗下 Claude 模型的回答输出，作为合成与对齐数据辅助训练 Grok。随着高质量公开人类语料日益枯竭，AI 训练数据的版权与服务条款博弈正从传统媒体出版商迅速蔓延至头部大模型厂商之间。'
      || char(10) || char(10)
      || '深度观察：模型蒸馏（Model Distillation）与合成数据生成在技术上能以极低成本快速补齐推理与指令遵循短板，但商业上却直接触及竞争对手 API 服务条款中“禁止用于训练竞品模型”的红线。随着前沿实验室普遍部署输出风格指纹（Output Fingerprinting）、高频异常调用审计与统计水印检测，未来大模型行业的护城河竞争将从单纯的算力军备竞赛，转向数据血缘可追溯性、合规语料壁垒以及跨厂商知识产权诉讼的新战场。'
      || char(10) || char(10)
      || '讨论引导：在大模型普遍依赖合成数据迭代的今天，你认为“参考竞品模型输出进行蒸馏训练”属于行业默认的技术借鉴，还是必须严厉追责的违约抄袭？'
      || char(10) || char(10)
      || '#Anthropic #Claude #AI治理 #数据安全'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- K-EnterTech Hub: https://www.kentertechhub.com/ai-training-data-musk-nyt-en/',
    'https://cdn.media.bluedot.so/bluedot.kentertechhub/2026/12/c7z8ye_202612312013.jpg',
    '[{"url":"https://cdn.media.bluedot.so/bluedot.kentertechhub/2026/12/c7z8ye_202612312013.jpg","alt":"AI 训练数据争议从出版商蔓延至 Claude 与 Grok 等大模型竞品之间新闻配图"}]',
    '["Anthropic","Claude","AI治理","数据安全"]',
    'zh',
    0,
    0,
    '2027-01-01T00:06:00.000Z',
    '2027-01-01T00:06:00.000Z'
  ),
  (
    'trend_20270101_0000_five_storylines_defined_markets_2026_spacex_anthropic_bitcoin',
    'official_trends',
    '复盘 2026 全球资本市场五大主线：SpaceX 与 Anthropic IPO、存储芯片飙升与比特币大回撤'
      || char(10) || char(10)
      || '据 Business Insider 年终复盘报道，2026 年全球资本市场在多重变量交织下演绎出五大核心主线：SpaceX 与 Anthropic 两大超级独角兽登陆公开市场、AI 基础设施拉动存储芯片股大幅飙升、国际油价冲击引发通胀反复、传统价值股跑赢高估值成长股，以及比特币在经历狂热后遭遇深度回调。'
      || char(10) || char(10)
      || '深度观察：这五条主线共同勾勒出资本市场从“宏大叙事定价”向“现金流与硬供给约束定价”的深刻切换。无论是 AI 推理与训练爆发倒逼 HBM 高带宽存储产能紧俏，还是商业航天与头部 AI 实验室通过 IPO 接受二级市场季度财报检验，都说明基础设施的真实资本回报率（ROIC）正重新成为估值锚点；而高波动风险资产在通胀与利率预期摇摆期的剧烈回撤，也再次凸显跨资产相关性管理的重要性。'
      || char(10) || char(10)
      || '讨论引导：回顾 2026 年资本市场的大起大落，哪一条主线最超出你的年初预期？面向 2027 年，你更看好硬科技供应链、AI 应用变现还是防御性价值资产？'
      || char(10) || char(10)
      || '#资本市场 #SpaceX #Anthropic #比特币'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Business Insider: https://www.businessinsider.com/stock-market-2026-review-spacex-anthropic-ipos-ai-oil-bitcoin-2026-12',
    'https://i.insider.com/6b363bb40d57e526fdfcfb07?width=1200&format=jpeg',
    '[{"url":"https://i.insider.com/6b363bb40d57e526fdfcfb07?width=1200&format=jpeg","alt":"Business Insider 复盘 2026 年全球资本市场五大主线涵盖 SpaceX、Anthropic 与比特币配图"}]',
    '["资本市场","SpaceX","Anthropic","比特币"]',
    'zh',
    0,
    0,
    '2027-01-01T00:07:00.000Z',
    '2027-01-01T00:07:00.000Z'
  ),
  (
    'trend_20270101_0000_gta_vi_rockstar_tightened_jason_lucia_relationship_system',
    'official_trends',
    '《GTA 6》最新补丁引热议：玩家反馈 Rockstar 收紧 Jason 与 Lucia 双主角关系判定'
      || char(10) || char(10)
      || '据 Instant Gaming News 报道，大量《GTA 6》玩家社区反馈显示，Rockstar 在最新一轮游戏更新补丁中悄然收紧了双主角 Jason 与 Lucia 之间的关系系统数值与好感判定逻辑，令原本就因高门槛而颇具争议的双人互动与信任维持机制变得更加严苛。'
      || char(10) || char(10)
      || '深度观察：在超高自由度的开放世界沙盒中引入强耦合的“双主角动态关系状态机”，本质上是叙事沉浸感与沙盒混乱乐趣之间的微妙走钢丝。当玩家的自由探索行为（如任务抉择、日常行动甚至随机冲突）都会反向惩罚关系数值并锁定部分剧情分支时，数值曲线哪怕微调 10%，也会在百万级玩家社群中引发体验分化。这反映出顶级 3A 团队在发售后的长期平衡性调优中，如何通过遥测数据兼顾硬核拟真与休闲爽感的持续挑战。'
      || char(10) || char(10)
      || '讨论引导：在《GTA 6》这类强调高自由度的开放世界游戏中，你更喜欢像双主角关系系统这样严苛拟真的角色养成约束，还是更偏爱无拘无束的纯粹沙盒体验？'
      || char(10) || char(10)
      || '#GTA6 #开放世界 #游戏开发 #主机游戏'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Instant Gaming News: https://news.instant-gaming.com/en/articles/23790-gta-vi-rockstar-seems-to-have-tightened-the-relationship-system-between-jason-and-lucia',
    'https://gaming-cdn.com/images/news/articles/23790/cover/gta-vi-rockstar-seems-to-have-tightened-the-relationship-system-between-jason-and-lucia-cover6b34ca4de9757.jpg',
    '[{"url":"https://gaming-cdn.com/images/news/articles/23790/cover/gta-vi-rockstar-seems-to-have-tightened-the-relationship-system-between-jason-and-lucia-cover6b34ca4de9757.jpg","alt":"Rockstar 在最新更新中收紧《GTA 6》双主角 Jason 与 Lucia 关系系统新闻配图"}]',
    '["GTA6","开放世界","游戏开发","主机游戏"]',
    'zh',
    0,
    0,
    '2027-01-01T00:08:00.000Z',
    '2027-01-01T00:08:00.000Z'
  ),
  (
    'trend_20270101_0000_india_six_tech_rules_change_jan_1_2027_whatsapp_upi',
    'official_trends',
    '1 月 1 日起印度六大科技与数字新规生效：直击 WhatsApp 合规、UPI 支付风控与通信实名'
      || char(10) || char(10)
      || '据印度主流媒体 AajTak 报道，自 2027 年 1 月 1 日起，印度多项涉及科技与数字生活的监管新规同步落地生效，覆盖 WhatsApp 等即时通讯平台合规治理、UPI 统一支付接口风控限额与反欺诈、电信网络实名核验以及电商消费者权益保障等六大核心场景。'
      || char(10) || char(10)
      || '深度观察：印度拥有全球最庞大的移动互联网与即时支付用户基数，UPI 月度交易量早已突破百亿笔量级，高渗透率背后随之而来的是电信诈骗、冒名账号与自动化恶意扣款的高发。此次跨通信、支付与平台的打包监管升级，体现出新兴超级数字经济体正从“野蛮生长换规模”转向“基础设施级实时风控与强实名溯源”。对出海金融科技与社交应用而言，动态适配本地合规 API 与实名链路已成为不可回避的架构底座。'
      || char(10) || char(10)
      || '讨论引导：在移动支付与即时通讯反诈治理上，你认为加强实名核验与交易风控拦截带来的“安全感”，是否足以抵消操作步骤变多带来的摩擦感？'
      || char(10) || char(10)
      || '#WhatsApp #金融科技 #数字政务 #金融安全'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- AajTak: https://www.aajtak.in/technology/tech-news/story/technology-rules-changing-from-january-1-2027-prym-dskc-2735599-2026-12-31',
    'https://akm-img-a-in.tosshub.com/aajtak/images/story/202612/6b3620f18bdcb-1----6-31312862-16x9.jpg',
    '[{"url":"https://akm-img-a-in.tosshub.com/aajtak/images/story/202612/6b3620f18bdcb-1----6-31312862-16x9.jpg","alt":"2027 年 1 月 1 日起印度六项科技与数字监管新规生效涉及 WhatsApp 与 UPI 配图"}]',
    '["WhatsApp","金融科技","数字政务","金融安全"]',
    'zh',
    0,
    0,
    '2027-01-01T00:09:00.000Z',
    '2027-01-01T00:09:00.000Z'
  ),
  (
    'trend_20270101_0000_cambodian_scam_compound_escape_using_chatgpt',
    'official_trends',
    '被困柬埔寨电诈园区借 ChatGPT 制定逃生方案脱困：生成式 AI 的双刃剑效应引关注'
      || char(10) || char(10)
      || '据 Yahoo News 报道，一名被拐骗并困于柬埔寨电诈园区的受害者，在高压监控环境下巧妙借助 ChatGPT 翻译信息、梳理求助渠道并规划撤离路线，最终成功逃离魔窟。然而报道同时指出，同一类生成式 AI 工具也正被跨国电诈团伙规模化用于编写多语种诈骗话术与伪造身份，凸显 AI 技术的强烈双刃剑属性。'
      || char(10) || char(10)
      || '深度观察：这起极具戏剧性的真实案例，直观揭示了通用大模型“能力中性、场景两极分化”的治理难题。一方面，多语言实时理解与结构化规划能力在极端孤立环境下能成为普通人的信息生命线；另一方面，黑灰产利用越狱提示词或无审查开源模型批量生成高仿真社工脚本，已大幅降低跨国诈骗的语言与人力成本。大模型安全护栏不能只停留在简单关键词拦截，而须结合行为模式识别、反欺诈生态联防与精准安全对齐来压缩滥用空间。'
      || char(10) || char(10)
      || '讨论引导：当同一套生成式 AI 既能帮受害者跨越语言障碍自救，又被黑产拿来批量升级诈骗话术时，你认为模型厂商与监管机构最该优先堵住哪一环？'
      || char(10) || char(10)
      || '#ChatGPT #AI安全 #AI治理 #公共安全'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Yahoo: https://www.yahoo.com/news/world/articles/trapped-cambodian-scam-compound-turned-161914731.html',
    'https://s.yimg.com/lo/mysterio/api/71d5a195b1627817c3079aeccef60c2960007b9901ca4b6e8adad46298ac6907/lightyear_networkapi/resizefill_w1200%3Bquality_80%3Bformat_jpg/https%3A%2F%2Fmedia.zenfs.com%2Fen%2Fgadget_review_articles_822%2F57636dbf5d244ad8d094cb9174aa230b.jpg',
    '[{"url":"https://s.yimg.com/lo/mysterio/api/71d5a195b1627817c3079aeccef60c2960007b9901ca4b6e8adad46298ac6907/lightyear_networkapi/resizefill_w1200%3Bquality_80%3Bformat_jpg/https%3A%2F%2Fmedia.zenfs.com%2Fen%2Fgadget_review_articles_822%2F57636dbf5d244ad8d094cb9174aa230b.jpg","alt":"被困柬埔寨电诈园区受害者借助 ChatGPT 成功逃生引发 AI 双刃剑讨论配图"}]',
    '["ChatGPT","AI安全","AI治理","公共安全"]',
    'zh',
    0,
    0,
    '2027-01-01T00:10:00.000Z',
    '2027-01-01T00:10:00.000Z'
  ),
  (
    'trend_20270101_0000_france_gers_village_violent_wind_storm_eric_evacuation',
    'official_trends',
    '风暴 Eric 横扫欧洲西南部：法国热尔省村庄突遭强阵风掀翻屋顶，居民紧急疏散'
      || char(10) || char(10)
      || '据法国地方媒体 ladepeche.fr 报道，受冬季风暴 Eric 横扫欧洲西南部影响，法国热尔省（Gers）一座村庄突遭局部极端强阵风袭击，造成多栋民宅屋顶被掀翻损毁、部分电力与道路设施受阻，当地消防与应急救援部门迅速介入并紧急疏散安置受灾居民。'
      || char(10) || char(10)
      || '深度观察：近年来欧洲冬季温带气旋叠加局地微下击暴流或窄带强阵风的极端事件频次显著抬升，对农村与小城镇的传统坡屋顶建筑结构以及架空配电网构成严峻考验。相比大尺度风暴路径预报，这类持续时间仅数分钟、影响半径数公里的局地强风极难提前精准锁定，倒逼气象部门加密相控阵雷达网格与短临 AI 气象预报模型，同时推动基层市政完善灾前加固补贴与断电断网状态下的应急广播联动能力。'
      || char(10) || char(10)
      || '讨论引导：面对近年来愈发频繁的突发大风与极端天气，你觉得手机小区级实时预警推送和社区应急避难指引目前够及时、够实用吗？'
      || char(10) || char(10)
      || '#极端天气 #应急响应 #公共安全 #基础设施'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- ladepeche.fr: https://www.ladepeche.fr/2026/12/31/un-violent-coup-de-vent-endommage-les-toitures-de-plusieurs-maisons-dans-un-petit-village-du-gers-les-habitants-evacues-13726507.php',
    'https://images.ladepeche.fr/api/v1/images/view/6b366ca19f9ae634c4016cae/hd/image.jpg?v=1',
    '[{"url":"https://images.ladepeche.fr/api/v1/images/view/6b366ca19f9ae634c4016cae/hd/image.jpg?v=1","alt":"风暴 Eric 袭击法国热尔省村庄导致多栋民宅屋顶受损与居民紧急疏散现场配图"}]',
    '["极端天气","应急响应","公共安全","基础设施"]',
    'zh',
    0,
    0,
    '2027-01-01T00:11:00.000Z',
    '2027-01-01T00:11:00.000Z'
  ),
  (
    'trend_20270101_0000_trident_refit_bangor_first_plasma_blasting_submarine',
    'official_trends',
    '美海军潜艇维护首用等离子体喷射除漆：电离气体精准剥离涂层且零损伤基材'
      || char(10) || char(10)
      || '据 Ocean News & Technology 报道，美国海军班戈三叉戟改装设施（Trident Refit Facility-Bangor）首次在实艇维护中成功应用等离子体喷射（Plasma Blasting）除漆技术，利用受控电离气体精准清除潜艇柴油机底座表面旧涂层，在完整保留金属基材与关键设备标识的同时，大幅减少传统工艺的废料排放。'
      || char(10) || char(10)
      || '深度观察：大型舰船、航空发动机与高端工业装备的大修维护（MRO）长期受困于传统喷砂与化学脱漆的痛点——既会产生海量含重金属与有害溶剂的危废，又容易在密闭舱室内引发粉尘爆炸或基材微损伤。等离子体喷射通过精确调控能量密度，使表层漆膜瞬间气化剥离而不改变底层金属金相结构，并可配合真空抽吸系统实现闭环净化，不仅压缩停场检修工期，也为绿色高端制造与工业运维提供了极具推广价值的工艺范式。'
      || char(10) || char(10)
      || '讨论引导：从激光清洗到等离子体喷射除漆，你看好这类高精度无损表面处理技术加速替代传统化学与喷砂工艺，在汽车、航空等民用维修领域普及吗？'
      || char(10) || char(10)
      || '#硬科技 #基础设施 #企业运维 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Ocean News & Technology: https://oceannews.com/news/science-technology/trident-refit-facility-bangor-achieves-first-plasma-blasting-use-in-submarine-maintenance/',
    'https://oceannews.com/wp-content/uploads/2026/12/trident-refit-facility-bangor-achieves-first-plasma-blasting.jpg.webp',
    '[{"url":"https://oceannews.com/wp-content/uploads/2026/12/trident-refit-facility-bangor-achieves-first-plasma-blasting.jpg.webp","alt":"美国海军班戈三叉戟改装设施首次在潜艇维护中应用等离子体喷射除漆技术配图"}]',
    '["硬科技","基础设施","企业运维","行业观察"]',
    'zh',
    0,
    0,
    '2027-01-01T00:12:00.000Z',
    '2027-01-01T00:12:00.000Z'
  ),
  (
    'trend_20270101_0000_netflix_prime_video_new_year_streaming_additions',
    'official_trends',
    '跨年元旦档期流媒体激战：Netflix 与 Prime Video 密集上线新片剧集抢夺假期时长'
      || char(10) || char(10)
      || '据科技消费媒体 T3 报道，围绕 12 月底至 1 月初的跨年与元旦黄金假期窗口，Netflix 与 Amazon Prime Video 集中释放多部全新原创电影与热门剧集，力图在家庭客厅观影峰值期锁定用户连续追剧时长，降低新年账单周期的会员退订率。'
      || char(10) || char(10)
      || '深度观察：流媒体平台的排播策略已高度数据化与金融化——年末年初既是新购智能电视激活与礼品卡兑换的高峰，也是订阅用户盘点年度开支、集中清理“闲置会员”的关键节点。相比单纯追求全年片库总量，平台如今更看重在假期节点投放高完播率、强社交讨论度的头部作品，同时配合多层级广告会员套餐与 CDN 边缘节点峰值扩容，在控制单部内容预算的前提下最大化用户留存与广告填充率。'
      || char(10) || char(10)
      || '讨论引导：这个跨年元旦假期，你准备在流媒体平台集中刷完哪部新剧或电影？面对年底各种续费账单，你会保留哪几家视频会员？'
      || char(10) || char(10)
      || '#Netflix #流媒体 #影视工业 #内容生态'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- T3: https://www.t3.com/entertainment/streaming/3-best-all-new-netflix-and-prime-video-additions-for-a-mid-week-binge-dec-28-jan-1',
    'https://cdn.mos.cms.futurecdn.net/3XrVJvJAzXHKzNva2bKZYE-1920-80.jpg',
    '[{"url":"https://cdn.mos.cms.futurecdn.net/3XrVJvJAzXHKzNva2bKZYE-1920-80.jpg","alt":"Netflix 与 Amazon Prime Video 跨年元旦档期密集上线新片剧集新闻配图"}]',
    '["Netflix","流媒体","影视工业","内容生态"]',
    'zh',
    0,
    0,
    '2027-01-01T00:13:00.000Z',
    '2027-01-01T00:13:00.000Z'
  ),
  (
    'trend_20270101_0000_svt_play_tiktok_vertical_video_algorithm_shift',
    'official_trends',
    '瑞典国家电视台 SVT Play 全面向 TikTok 看齐：力推竖屏信息流与创作者式短视频新闻'
      || char(10) || char(10)
      || '据瑞典主流大报《每日新闻》（Dagens Nyheter）报道，面对传统电视观众老龄化以及年轻一代加速流向短视频平台的现实压力，瑞典国家电视台旗下流媒体服务 SVT Play 正大刀阔斧改造产品形态，引入类 TikTok 的竖屏滑动流与个性化算法推荐，并鼓励记者以更贴近创作者的叙事节奏制作短视频新闻。'
      || char(10) || char(10)
      || '深度观察：公共广播机构“TikTok 化”的背后，是产品交互范式与编辑价值观的深层碰撞。竖屏全屏沉浸流与兴趣推荐算法确实能大幅拉升首屏完播率与年轻用户日活，但传统公共媒体的核心使命是打破信息茧房、呈现复杂公共议题的全貌。如果算法目标函数仅围绕停留时长与点击率优化，极易滑向标题党与情绪碎片化；如何在移动端现代交互体验与公共价值排序权重之间做好产品设计平衡，是全球传统媒体数字化转型的共同考题。'
      || char(10) || char(10)
      || '讨论引导：你会习惯在传统新闻或电视 App 里刷类似 TikTok 的竖屏短视频新闻吗？你更喜欢快节奏短视频拆解，还是系统性的深度长报道？'
      || char(10) || char(10)
      || '#流媒体 #内容生态 #产品设计 #数字化转型'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Dagens Nyheter: https://www.dn.se/kultur/darfor-ser-svt-play-alltmer-ut-som-tiktok/',
    'https://static.bonniernews.se/ba/e357237c-714e-4d77-b1fc-dad5f105a4a8.jpeg?io=1&auto=webp&quality=80&crop=1200:630%2Csmart&width=1200&height=630',
    '[{"url":"https://static.bonniernews.se/ba/e357237c-714e-4d77-b1fc-dad5f105a4a8.jpeg?io=1&auto=webp&quality=80&crop=1200:630%2Csmart&width=1200&height=630","alt":"瑞典国家电视台流媒体 SVT Play 引入类 TikTok 竖屏与算法推荐形态新闻配图"}]',
    '["流媒体","内容生态","产品设计","数字化转型"]',
    'zh',
    0,
    0,
    '2027-01-01T00:14:00.000Z',
    '2027-01-01T00:14:00.000Z'
  ),
  (
    'trend_20270101_0000_claro_tv_satellite_shutdown_january_2027_brazil',
    'official_trends',
    '巴西 Claro 敲定 2027 年 1 月底关停传统卫星电视并下线 6 频道，全面转向 IP 流媒体'
      || char(10) || char(10)
      || '据巴西科技媒体 Oficina da Net 报道，拉美电信巨头 Claro 正式确定将于 2027 年 1 月 31 日彻底关停其传统卫星电视（DTH）广播服务，并率先从节目单中下线 6 个电视频道，引导存量家庭用户向基于光纤宽带的 IP 电视盒子与流媒体应用架构全面迁移。'
      || char(10) || char(10)
      || '深度观察：传统卫星直播电视退场并非单一运营商的收缩，而是全球视听传输基础设施向全 IP 化（All-IP）演进的必然节点。卫星转发器租赁、老旧机顶盒运维与单向广播频谱的固定成本居高不下，在光纤与 5G 固定无线接入（FWA）快速普及后已失去规模经济优势。转向 IPTV 与 OTT 融合架构后，运营商不仅能复用宽带骨干网与 CDN 分发体系，还能解锁回看、4K 自适应码率、精准广告与跨终端同步等现代增值能力，但偏远低宽带区域的平滑过渡仍需妥善兜底。'
      || char(10) || char(10)
      || '讨论引导：你家里现在还保留着传统的有线或卫星电视机顶盒吗，还是已经彻底切到了智能电视加各类流媒体 App 的纯网络方案？'
      || char(10) || char(10)
      || '#流媒体 #数字化转型 #基础设施 #内容生态'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Oficina da Net: https://www.oficinadanet.com.br/noticias/75274-claro-tv-via-satelite-data-desligado-janeiro-2027',
    'https://www.oficinadanet.com.br/imagens/post/75274/claro-tv-via-satelite-ja-tem-data-para-ser-desligado-em-janeiro-de-2027-e-6-canais-saem-antes-veja-a-lista.jpg',
    '[{"url":"https://www.oficinadanet.com.br/imagens/post/75274/claro-tv-via-satelite-ja-tem-data-para-ser-desligado-em-janeiro-de-2027-e-6-canais-saem-antes-veja-a-lista.jpg","alt":"巴西 Claro 宣布将于 2027 年 1 月底关停传统卫星电视服务并迁移至 IP 流媒体配图"}]',
    '["流媒体","数字化转型","基础设施","内容生态"]',
    'zh',
    0,
    0,
    '2027-01-01T00:15:00.000Z',
    '2027-01-01T00:15:00.000Z'
  ),
  (
    'trend_20270101_0000_us_rotor_act_aviation_safety_reforms_dc_midair_crash',
    'official_trends',
    '波托马克河空难后美国签署《ROTOR 法案》：强制军民航器升级防相撞航电与空域监测'
      || char(10) || char(10)
      || '据 Fox News 报道，在华盛顿波托马克河造成 67 人遇难的致命军民航空器空中相撞事故发生近两年后，美国正式签署《ROTOR 法案》推进全面航空安全改革，强制要求相关军民用航空器加装新一代防相撞航电设备，并全面升级繁忙终端区空域的军民协同实时监测机制。'
      || char(10) || char(10)
      || '深度观察：航空安全史上的重大制度跃迁，几乎都源于对“军民空域接口盲区”与“通信协议割裂”的惨痛复盘。在首都圈等高密度复合空域内，低空军用直升机走廊与民航客机进近下滑道高度交错，如果双方广播式自动相关监视（ADS-B）发射与接收标准未能强制互通，仅靠目视间隔（Visual Separation）和语音陆空通话极易在夜间或高负荷下酿成灾难。通过立法补齐航电互联标准与自动防撞告警冗余，正是用确定性工程护栏替代人为目视容错的关键一步。'
      || char(10) || char(10)
      || '讨论引导：随着未来城市低空直升机、eVTOL 电动垂直起降飞行器与传统民航共享空域越来越多，你认为强制统一实时防相撞通信标准有多迫切？'
      || char(10) || char(10)
      || '#航空出行 #公共安全 #基础设施 #应急响应'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Fox News: https://www.foxnews.com/politics/trump-signs-sweeping-aviation-safety-reforms-dc-midair-crash-killed-67-exposed-failures',
    'https://static.foxnews.com/foxnews.com/content/uploads/2026/12/dc-plane-crash-potomac-river-us-capitol.png',
    '[{"url":"https://static.foxnews.com/foxnews.com/content/uploads/2026/12/dc-plane-crash-potomac-river-us-capitol.png","alt":"波托马克河空难后美国签署 ROTOR 法案强制军民航空器升级防相撞航电新闻配图"}]',
    '["航空出行","公共安全","基础设施","应急响应"]',
    'zh',
    0,
    0,
    '2027-01-01T00:16:00.000Z',
    '2027-01-01T00:16:00.000Z'
  ),
  (
    'trend_20270101_0000_alaska_airlines_embraer_175_san_jose_avionics_diversion',
    'official_trends',
    '阿拉斯加航空 Embraer 175 客机空中遭遇多重航电故障，机组果断处置安全备降圣何塞'
      || char(10) || char(10)
      || '据巴西媒体 BH 24 Horas 报道，阿拉斯加航空一架由 Horizon Air 执飞的巴西航空工业 Embraer 175 支线客机在巡航飞行途中，突发自动驾驶、自动油门及无线电通信等多重航电系统故障。机组第一时间宣布紧急情况并切换备用人工操纵与应急通联预案，最终驾驶客机平稳备降加州圣何塞机场，机上人员全部平安。'
      || char(10) || char(10)
      || '深度观察：同时波及自动驾驶、自动油门与主无线电的复合航电告警，往往指向共享供电汇流条（Bus）、核心综合模块化航电（IMA）机柜或传感器数据总线的共因故障。现代民航高可用架构的精髓，在于严格遵循“故障安全降级（Graceful Degradation）”与异构冗余隔离原则——即便高级自动化子系统集体离线，基本飞行仪表、直接操纵律与独立应急电台仍能维持物理隔离运行，让训练有素的机组从容完成人工着陆。'
      || char(10) || char(10)
      || '讨论引导：无论是飞机航电还是云端高可用系统，当自动化组件意外“集体罢工”时，你觉得最可靠的防线是更深的硬件冗余，还是定期演练人工接管预案？'
      || char(10) || char(10)
      || '#航空出行 #公共安全 #高可用架构 #应急响应'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- BH 24 Horas: https://bh24horas.com.br/economia/alaska-airlines-desvia-voo-para-san-jose-apos-falhas-em-sistemas-da-aeronave/',
    'https://i0.wp.com/bh24horas.com.br/wp-content/uploads/2026/12/cover-4829.jpg?fit=1600%2C1066&ssl=1',
    '[{"url":"https://i0.wp.com/bh24horas.com.br/wp-content/uploads/2026/12/cover-4829.jpg?fit=1600%2C1066&ssl=1","alt":"阿拉斯加航空 Embraer 175 支线客机遭遇多重航电系统故障后安全备降圣何塞配图"}]',
    '["航空出行","公共安全","高可用架构","应急响应"]',
    'zh',
    0,
    0,
    '2027-01-01T00:17:00.000Z',
    '2027-01-01T00:17:00.000Z'
  ),
  (
    'trend_20270101_0000_hong_kong_2026_review_gdp_growth_youth_unemployment',
    'official_trends',
    '2026 香港经济回顾：GDP 增 5.1% 与青年失业率 15% 并存，宏观数据与微观体感现结构性温差'
      || char(10) || char(10)
      || '据香港 01 年终专题回顾报道，2026 年香港宏观经济交出颇为亮眼的成绩单，前三季度 GDP 增长达 5.1%，外贸出口与新股 IPO 市场同步回暖；但与之形成鲜明反差的是，本地青年失业率攀升至约 15%，且失业群体中约三分之一待业超过半年，不少市民对宏观增长缺乏切实获得感。'
      || char(10) || char(10)
      || '深度观察：总量增长与青年就业承压并存，是成熟服务型国际都会在产业结构与技术范式转型期的典型“K 型分化”。一方面，金融市场回暖、跨境贸易及高附加值专业服务拉动了 GDP 总量，但其新增就业弹性相对有限；另一方面，零售餐饮承压叠加 AI 自动化对初级文案、基础分析与入门级白领岗位的替代效应，正显著拉长应届毕业生的求职匹配周期。如何通过职业技能再培训、创科产业落地与中小企业数字化升级创造新的中高端吸纳池，是 2027 年的核心课题。'
      || char(10) || char(10)
      || '讨论引导：在 AI 工具普及和行业加速洗牌的当下，你觉得年轻人破局“求职周期拉长”最有效的策略是深耕细分实操技能、跨区域寻找机会，还是拥抱 AI 成为超级个体？'
      || char(10) || char(10)
      || '#全球经济 #资本市场 #行业观察 #数字化转型'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- 香港01: https://www.hk01.com/%E8%B2%A1%E7%B6%93%E5%BF%AB%E8%A8%8A/60427427/%E9%9D%92%E5%B9%B4%E5%A4%B1%E6%A5%AD%E7%8E%8715-gdp%E5%8D%875-%E5%B8%82%E6%B0%91%E7%84%A1%E6%84%9F-3%E5%80%8B%E5%A4%B1%E6%A5%AD1%E5%80%8B%E9%BD%8B%E7%AD%89%E5%8D%8A%E5%B9%B4-2026%E5%9B%9E%E9%A1%A7',
    'https://cdn.hk01.com/di/media/images/dw/20261231/1215266536269287424061328.jpeg/E55vi-P6lJbKlk65K4xqOl9wGtK5uK0m1CcYatQnGGo',
    '[{"url":"https://cdn.hk01.com/di/media/images/dw/20261231/1215266536269287424061328.jpeg/E55vi-P6lJbKlk65K4xqOl9wGtK5uK0m1CcYatQnGGo","alt":"香港 2026 年经济回顾对比 GDP 增长与青年失业率攀升的结构性温差新闻配图"}]',
    '["全球经济","资本市场","行业观察","数字化转型"]',
    'zh',
    0,
    0,
    '2027-01-01T00:18:00.000Z',
    '2027-01-01T00:18:00.000Z'
  ),
  (
    'trend_20270101_0000_taiwan_west_coast_expressway_lukang_rest_area_2027',
    'official_trends',
    '台湾西滨快速公路拍板彰化鹿港增设新休息站，最快 2027 年启用补齐西部补能短板'
      || char(10) || char(10)
      || '据台湾 Yahoo 新闻报道，贯穿台湾西部滨海的台 61 线西滨快速公路正式拍板在彰化鹿港增设全新休息站，预计最快于 2027 年建成迎客。此举不仅将显著改善长途重卡与跨城自驾沿线休憩供给不足的痛点，也有望进一步织密西部交通大动脉的新能源汽车快充补能网络。'
      || char(10) || char(10)
      || '深度观察：现代公路服务区早已从单纯的“停车+卫生间+便利店”节点，演进为集超充站、微电网光储协同、重卡换电与区域文旅消费于一体的综合能源与交通枢纽。西滨快速公路因免收通行费而承载着极高比例的货运物流与沿海休闲车流，选址鹿港既能有效承接中部核心路段的分流负荷，也为高功率直流超充桩搭配储能削峰填谷提供了极佳的商业化场景，直接缓解节假日新能源车长途出行的里程焦虑。'
      || char(10) || char(10)
      || '讨论引导：在你长途自驾或开新能源车跑高速时，最看重沿途服务区的哪项配置——大功率超充桩数量、充足的停车位，还是有特色的本地餐饮与休息环境？'
      || char(10) || char(10)
      || '#基础设施 #新能源汽车 #汽车产业 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Yahoo新聞: https://tw.news.yahoo.com/%E8%A5%BF%E6%BF%B1-%E6%9C%89%E6%96%B0%E4%BC%91%E6%81%AF%E7%AB%99%E4%BA%86-%E6%8B%8D%E6%9D%BF%E5%BD%B0%E5%8C%96%E9%B9%BF%E6%B8%AF-%E6%9C%80%E5%BF%AB2027%E5%B9%B4%E8%BF%8E%E5%AE%A2-094300486.html',
    'https://s.yimg.com/lo/mysterio/api/824814cca2d0a6b4fb23aa502761e32b5865d00852a749b60f42949d9a668601/lightyear_networkapi/resizefill_w1200%3Bquality_80%3Bformat_jpg/https%3A%2F%2Fmedia.zenfs.com%2Fko%2Febc.net.tw%2F8a336ac1461ab5ec869e66d7c1cedea8.jpg_up.jpg',
    '[{"url":"https://s.yimg.com/lo/mysterio/api/824814cca2d0a6b4fb23aa502761e32b5865d00852a749b60f42949d9a668601/lightyear_networkapi/resizefill_w1200%3Bquality_80%3Bformat_jpg/https%3A%2F%2Fmedia.zenfs.com%2Fko%2Febc.net.tw%2F8a336ac1461ab5ec869e66d7c1cedea8.jpg_up.jpg","alt":"台湾西滨快速公路拍板在彰化鹿港增设全新休息站最快 2027 年启用新闻配图"}]',
    '["基础设施","新能源汽车","汽车产业","行业观察"]',
    'zh',
    0,
    0,
    '2027-01-01T00:19:00.000Z',
    '2027-01-01T00:19:00.000Z'
  ),
  (
    'trend_20270101_0000_bbc_dominates_top_50_uk_tv_shows_2026_funding_debate',
    'official_trends',
    '历经牌照费筹资激辩后，BBC 仍强势霸榜 2026 英国年度电视收视前 50 强'
      || char(10) || char(10)
      || '据 Yahoo News UK 报道，尽管 2026 年围绕电视牌照费存废与公共广播长期筹资模式经历了激烈政治与舆论博弈，英国广播公司（BBC）依然凭借头部剧集、大型体育与全国性文化盛事，在 2026 年英国电视年度收视前 50 强榜单中占据压倒性主导地位，展现出极强的国民级内容号召力。'
      || char(10) || char(10)
      || '深度观察：在全球流媒体巨头凭借资本优势疯狂争夺用户注意力的时代，BBC 依然能牢牢把持本土最具共鸣的“公共广场时刻（Watercooler Moments）”，证明本土原创制片工业、纪录片与重大直播生态仍具不可替代的文化凝聚力。然而高收视与筹资压力的剪刀差也暴露出公共媒体的深层困境：如何在坚持普遍服务与无广告公信力的前提下，通过 iPlayer 数字化升级、国际版权出海与分层商业合作找到可持续的财务模型，正成为欧美公共广播机构共同的长期命题。'
      || char(10) || char(10)
      || '讨论引导：在 Netflix、YouTube 等全球化流媒体占据主流的今天，你认为像 BBC 这样由公共资金支持、主打本土优质原创的公共媒体还有必要继续存在吗？'
      || char(10) || char(10)
      || '#影视工业 #流媒体 #内容生态 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Yahoo News UK: https://uk.news.yahoo.com/bbc-dominates-list-50-most-151942755.html',
    'https://s.yimg.com/lo/mysterio/api/ab20db70d95e96f6a2555d7d796b7a021942266d28e2c467823900b5e007f10b/lightyear_networkapi/resizefill_w1200%3Bquality_80%3Bformat_jpg/https%3A%2F%2Fmedia.zenfs.com%2Fen%2Fdeadline.com%2F607e51a922b61f5550cf027ce4e72001.jpg',
    '[{"url":"https://s.yimg.com/lo/mysterio/api/ab20db70d95e96f6a2555d7d796b7a021942266d28e2c467823900b5e007f10b/lightyear_networkapi/resizefill_w1200%3Bquality_80%3Bformat_jpg/https%3A%2F%2Fmedia.zenfs.com%2Fen%2Fdeadline.com%2F607e51a922b61f5550cf027ce4e72001.jpg","alt":"BBC 在经历筹资模式争议后仍主导 2026 年英国电视收视前 50 强榜单新闻配图"}]',
    '["影视工业","流媒体","内容生态","行业观察"]',
    'zh',
    0,
    0,
    '2027-01-01T00:20:00.000Z',
    '2027-01-01T00:20:00.000Z'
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
  'trend_20270101_0000_hacker_steals_google_gemini_ai_code_feds_search',
  'trend_20270101_0000_ai_warnings_push_replace_worlds_cryptography',
  'trend_20270101_0000_faa_deal_potential_stake_air_space_intelligence',
  'trend_20270101_0000_apple_2027_roadmap_ai_glasses_iphone_20_homeview',
  'trend_20270101_0000_apple_epic_submit_50_documents_judge_app_store',
  'trend_20270101_0000_ai_training_data_fight_spreads_to_ai_rivals_claude_grok',
  'trend_20270101_0000_five_storylines_defined_markets_2026_spacex_anthropic_bitcoin',
  'trend_20270101_0000_gta_vi_rockstar_tightened_jason_lucia_relationship_system',
  'trend_20270101_0000_india_six_tech_rules_change_jan_1_2027_whatsapp_upi',
  'trend_20270101_0000_cambodian_scam_compound_escape_using_chatgpt',
  'trend_20270101_0000_france_gers_village_violent_wind_storm_eric_evacuation',
  'trend_20270101_0000_trident_refit_bangor_first_plasma_blasting_submarine',
  'trend_20270101_0000_netflix_prime_video_new_year_streaming_additions',
  'trend_20270101_0000_svt_play_tiktok_vertical_video_algorithm_shift',
  'trend_20270101_0000_claro_tv_satellite_shutdown_january_2027_brazil',
  'trend_20270101_0000_us_rotor_act_aviation_safety_reforms_dc_midair_crash',
  'trend_20270101_0000_alaska_airlines_embraer_175_san_jose_avionics_diversion',
  'trend_20270101_0000_hong_kong_2026_review_gdp_growth_youth_unemployment',
  'trend_20270101_0000_taiwan_west_coast_expressway_lukang_rest_area_2027',
  'trend_20270101_0000_bbc_dominates_top_50_uk_tv_shows_2026_funding_debate'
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
    'tt_20270101_0000_hacker_steals_google_gemini_ai_code_feds_search',
    '2027-01-01:BR:hacker-steals-google-gemini-ai-code-feds-search',
    'BR',
    'hacker-steals-google-gemini-ai-code-feds-search',
    'gemini google',
    'Google',
    '200+',
    200,
    98,
    '[{"title":"Hacker steals Google''s powerful AI code, feds search for attacker","url":"https://www.npr.org/2026/12/30/nx-s1-6096162/hacker-steals-googles-powerful-ai-code-feds-search-for-attacker","source":"NPR","snippet":"黑客窃取 Google 员工凭证并盗走 Gemini AI 核心软件代码，美国联邦调查机构已介入追查攻击者。"}]',
    'NPR',
    'published',
    'trend_20270101_0000_hacker_steals_google_gemini_ai_code_feds_search',
    '2027-01-01T00:01:00.000Z',
    '2027-01-01T00:01:00.000Z',
    '2027-01-01T00:01:00.000Z'
  ),
  (
    'tt_20270101_0000_ai_warnings_push_replace_worlds_cryptography',
    '2027-01-01:MY:ai-warnings-push-replace-worlds-cryptography',
    'MY',
    'ai-warnings-push-replace-worlds-cryptography',
    'p',
    '密码学',
    '200+',
    200,
    96,
    '[{"title":"AI warnings trigger a push to replace world’s cryptography","url":"https://www.thestar.com.my/tech/tech-news/2026/12/31/ai-warnings-trigger-a-push-to-replace-worlds-cryptography","source":"The Star","snippet":"近期关于 AI 与前沿算力可能削弱现有数字加密体系的安全预警，正推动全球加快替换传统密码学基础设施。"}]',
    'The Star',
    'published',
    'trend_20270101_0000_ai_warnings_push_replace_worlds_cryptography',
    '2027-01-01T00:02:00.000Z',
    '2027-01-01T00:02:00.000Z',
    '2027-01-01T00:02:00.000Z'
  ),
  (
    'tt_20270101_0000_faa_deal_potential_stake_air_space_intelligence',
    '2027-01-01:TH:faa-deal-potential-stake-air-space-intelligence',
    'TH',
    'faa-deal-potential-stake-air-space-intelligence',
    'ai',
    '航空出行',
    '500+',
    500,
    95,
    '[{"title":"FAA strikes deal for potential stake in AI firm Air Space Intelligence","url":"https://www.cnbc.com/2026/12/31/faa-air-space-intelligence-deal-equity-stake.html","source":"CNBC","snippet":"美国联邦航空局（FAA）宣布与航空 AI 创业公司 Air Space Intelligence 达成协议，探索潜在股权合作以借助 AI 升级空管与航空基础设施。"}]',
    'CNBC',
    'published',
    'trend_20270101_0000_faa_deal_potential_stake_air_space_intelligence',
    '2027-01-01T00:03:00.000Z',
    '2027-01-01T00:03:00.000Z',
    '2027-01-01T00:03:00.000Z'
  ),
  (
    'tt_20270101_0000_apple_2027_roadmap_ai_glasses_iphone_20_homeview',
    '2027-01-01:PT:apple-2027-roadmap-ai-glasses-iphone-20-homeview',
    'PT',
    'apple-2027-roadmap-ai-glasses-iphone-20-homeview',
    'iphone 16',
    '苹果',
    '200+',
    200,
    97,
    '[{"title":"Everything Apple is Releasing in 2027: AI Glasses, iPhone 20, Robot HomeView and More","url":"https://www.macrumors.com/guide/what-to-expect-from-apple-2027/","source":"MacRumors","snippet":"2027 年适逢 iPhone 20 周年，苹果新品路线图曝光：预计推出首款 AI 智能眼镜、年初发布 iPhone 18、20 周年特别版 iPhone 20 以及桌面机器人形态的 HomeView 等多款重磅硬件。"}]',
    'MacRumors',
    'published',
    'trend_20270101_0000_apple_2027_roadmap_ai_glasses_iphone_20_homeview',
    '2027-01-01T00:04:00.000Z',
    '2027-01-01T00:04:00.000Z',
    '2027-01-01T00:04:00.000Z'
  ),
  (
    'tt_20270101_0000_apple_epic_submit_50_documents_judge_app_store',
    '2027-01-01:VN:apple-epic-submit-50-documents-judge-app-store',
    'VN',
    'apple-epic-submit-50-documents-judge-app-store',
    'epic game',
    '苹果',
    '100+',
    100,
    94,
    '[{"title":"Apple and Epic Have Until Tomorrow to Submit 50 Documents to Judge","url":"https://www.macrumors.com/2026/12/29/apple-and-epic-have-until-tomorrow-for-documents/","source":"MacRumors","snippet":"围绕 App Store 外链支付抽成争议及隐藏证据指控，美国联邦治安法官勒令苹果与 Epic Games 在截止日前提交 50 份苹果内部文件接受私下审查。"}]',
    'MacRumors',
    'published',
    'trend_20270101_0000_apple_epic_submit_50_documents_judge_app_store',
    '2027-01-01T00:05:00.000Z',
    '2027-01-01T00:05:00.000Z',
    '2027-01-01T00:05:00.000Z'
  ),
  (
    'tt_20270101_0000_ai_training_data_fight_spreads_to_ai_rivals_claude_grok',
    '2027-01-01:CH:ai-training-data-fight-spreads-to-ai-rivals-claude-grok',
    'CH',
    'ai-training-data-fight-spreads-to-ai-rivals-claude-grok',
    'elon musk',
    'Anthropic',
    '1000+',
    1000,
    97,
    '[{"title":"The Fight Over AI Training Data Spreads From Publishers to AI Rivals","url":"https://www.kentertechhub.com/ai-training-data-musk-nyt-en/","source":"K-EnterTech Hub","snippet":"据报道马斯克旗下团队曾用 Anthropic 的 Claude 回答数据辅助训练 Grok，AI 训练数据版权与合规博弈正从传统出版商蔓延至头部大模型竞品之间。"}]',
    'K-EnterTech Hub',
    'published',
    'trend_20270101_0000_ai_training_data_fight_spreads_to_ai_rivals_claude_grok',
    '2027-01-01T00:06:00.000Z',
    '2027-01-01T00:06:00.000Z',
    '2027-01-01T00:06:00.000Z'
  ),
  (
    'tt_20270101_0000_five_storylines_defined_markets_2026_spacex_anthropic_bitcoin',
    '2027-01-01:AE:five-storylines-defined-markets-2026-spacex-anthropic-bitcoin',
    'AE',
    'five-storylines-defined-markets-2026-spacex-anthropic-bitcoin',
    '2026',
    '资本市场',
    '100+',
    100,
    95,
    '[{"title":"5 storylines that defined markets in 2026, from the SpaceX and Anthropic IPOs to bitcoin''s bust","url":"https://www.businessinsider.com/stock-market-2026-review-spacex-anthropic-ipos-ai-oil-bitcoin-2026-12","source":"Business Insider","snippet":"复盘 2026 年全球资本市场五大主线：SpaceX 与 Anthropic IPO、存储芯片股飙升、油价冲击与通胀反复、价值股跑赢成长股以及比特币大幅回撤。"}]',
    'Business Insider',
    'published',
    'trend_20270101_0000_five_storylines_defined_markets_2026_spacex_anthropic_bitcoin',
    '2027-01-01T00:07:00.000Z',
    '2027-01-01T00:07:00.000Z',
    '2027-01-01T00:07:00.000Z'
  ),
  (
    'tt_20270101_0000_gta_vi_rockstar_tightened_jason_lucia_relationship_system',
    '2027-01-01:AU:gta-vi-rockstar-tightened-jason-lucia-relationship-system',
    'AU',
    'gta-vi-rockstar-tightened-jason-lucia-relationship-system',
    'gta vi game',
    'GTA6',
    '500+',
    500,
    95,
    '[{"title":"GTA VI: Rockstar seems to have tightened the relationship system between Jason and Lucia","url":"https://news.instant-gaming.com/en/articles/23790-gta-vi-rockstar-seems-to-have-tightened-the-relationship-system-between-jason-and-lucia","source":"Instant Gaming News","snippet":"玩家反馈 Rockstar 在最新《GTA 6》补丁中收紧了双主角 Jason 与 Lucia 之间的关系系统判定机制，令原本就争议颇多的互动难度进一步提高。"}]',
    'Instant Gaming News',
    'published',
    'trend_20270101_0000_gta_vi_rockstar_tightened_jason_lucia_relationship_system',
    '2027-01-01T00:08:00.000Z',
    '2027-01-01T00:08:00.000Z',
    '2027-01-01T00:08:00.000Z'
  ),
  (
    'tt_20270101_0000_india_six_tech_rules_change_jan_1_2027_whatsapp_upi',
    '2027-01-01:IN:india-six-tech-rules-change-jan-1-2027-whatsapp-upi',
    'IN',
    'india-six-tech-rules-change-jan-1-2027-whatsapp-upi',
    'व्हाट्सएप',
    'WhatsApp',
    '1000+',
    1000,
    96,
    '[{"title":"Rule Change: 1 जनवरी से बदल जाएंगे टेक्नोलॉजी से जुड़े ये 6 नियम, WhatsApp-UPI पर भी असर!","url":"https://www.aajtak.in/technology/tech-news/story/technology-rules-changing-from-january-1-2027-prym-dskc-2735599-2026-12-31","source":"AajTak","snippet":"2027 年 1 月 1 日起印度多项科技与数字监管新规正式生效，涵盖 WhatsApp 即时通讯合规、UPI 数字支付风控、移动网络实名与电商消费体验等六大领域。"}]',
    'AajTak',
    'published',
    'trend_20270101_0000_india_six_tech_rules_change_jan_1_2027_whatsapp_upi',
    '2027-01-01T00:09:00.000Z',
    '2027-01-01T00:09:00.000Z',
    '2027-01-01T00:09:00.000Z'
  ),
  (
    'tt_20270101_0000_cambodian_scam_compound_escape_using_chatgpt',
    '2027-01-01:ZA:cambodian-scam-compound-escape-using-chatgpt',
    'ZA',
    'cambodian-scam-compound-escape-using-chatgpt',
    'chatgpt',
    'ChatGPT',
    '2000+',
    2000,
    97,
    '[{"title":"Trapped in a Cambodian Scam Compound, He Turned to ChatGPT to Escape","url":"https://www.yahoo.com/news/world/articles/trapped-cambodian-scam-compound-turned-161914731.html","source":"Yahoo","snippet":"一名被困柬埔寨电诈园区的幸存者借助 ChatGPT 制定求助与逃生方案成功脱困，而同一类生成式 AI 工具也正被诈骗团伙用于编写话术，凸显 AI 双刃剑效应。"}]',
    'Yahoo',
    'published',
    'trend_20270101_0000_cambodian_scam_compound_escape_using_chatgpt',
    '2027-01-01T00:10:00.000Z',
    '2027-01-01T00:10:00.000Z',
    '2027-01-01T00:10:00.000Z'
  ),
  (
    'tt_20270101_0000_france_gers_village_violent_wind_storm_eric_evacuation',
    '2027-01-01:BR:france-gers-village-violent-wind-storm-eric-evacuation',
    'BR',
    'france-gers-village-violent-wind-storm-eric-evacuation',
    'météo demain',
    '极端天气',
    '200+',
    200,
    93,
    '[{"title":"Un violent coup de vent endommage les toitures de plusieurs maisons dans un petit village du Gers, les habitants évacués","url":"https://www.ladepeche.fr/2026/12/31/un-violent-coup-de-vent-endommage-les-toitures-de-plusieurs-maisons-dans-un-petit-village-du-gers-les-habitants-evacues-13726507.php","source":"ladepeche.fr","snippet":"风暴 Eric 横扫欧洲西南部，法国热尔省一村庄遭遇突发强阵风袭击，多栋民宅屋顶严重受损，当地应急部门紧急疏散受灾居民。"}]',
    'ladepeche.fr',
    'published',
    'trend_20270101_0000_france_gers_village_violent_wind_storm_eric_evacuation',
    '2027-01-01T00:11:00.000Z',
    '2027-01-01T00:11:00.000Z',
    '2027-01-01T00:11:00.000Z'
  ),
  (
    'tt_20270101_0000_trident_refit_bangor_first_plasma_blasting_submarine',
    '2027-01-01:US:trident-refit-bangor-first-plasma-blasting-submarine',
    'US',
    'trident-refit-bangor-first-plasma-blasting-submarine',
    'submarine',
    '硬科技',
    '200+',
    200,
    94,
    '[{"title":"Trident Refit Facility-Bangor Achieves First Plasma Blasting Use In Submarine Maintenance","url":"https://oceannews.com/news/science-technology/trident-refit-facility-bangor-achieves-first-plasma-blasting-use-in-submarine-maintenance/","source":"Ocean News & Technology","snippet":"美国海军班戈三叉戟改装设施首次在潜艇实艇维护中成功应用等离子体喷射除漆技术，以电离气体精准清除柴油机底座涂层且不损伤基材与关键标识。"}]',
    'Ocean News & Technology',
    'published',
    'trend_20270101_0000_trident_refit_bangor_first_plasma_blasting_submarine',
    '2027-01-01T00:12:00.000Z',
    '2027-01-01T00:12:00.000Z',
    '2027-01-01T00:12:00.000Z'
  ),
  (
    'tt_20270101_0000_netflix_prime_video_new_year_streaming_additions',
    '2027-01-01:US:netflix-prime-video-new-year-streaming-additions',
    'US',
    'netflix-prime-video-new-year-streaming-additions',
    'new movies to stream',
    'Netflix',
    '1000+',
    1000,
    93,
    '[{"title":"3 Best all-new Netflix and Prime Video additions for a mid-week binge (Dec 28-Jan 1)","url":"https://www.t3.com/entertainment/streaming/3-best-all-new-netflix-and-prime-video-additions-for-a-mid-week-binge-dec-28-jan-1","source":"T3","snippet":"跨年档期 Netflix 与 Amazon Prime Video 集中上线多部重磅新片与剧集，流媒体平台围绕元旦假期展开内容留存与会员时长争夺战。"}]',
    'T3',
    'published',
    'trend_20270101_0000_netflix_prime_video_new_year_streaming_additions',
    '2027-01-01T00:13:00.000Z',
    '2027-01-01T00:13:00.000Z',
    '2027-01-01T00:13:00.000Z'
  ),
  (
    'tt_20270101_0000_svt_play_tiktok_vertical_video_algorithm_shift',
    '2027-01-01:SE:svt-play-tiktok-vertical-video-algorithm-shift',
    'SE',
    'svt-play-tiktok-vertical-video-algorithm-shift',
    'svt play',
    '流媒体',
    '1000+',
    1000,
    95,
    '[{"title":"Därför ser SVT Play alltmer ut som Tiktok","url":"https://www.dn.se/kultur/darfor-ser-svt-play-alltmer-ut-som-tiktok/","source":"Dagens Nyheter","snippet":"面对受众老龄化与年轻群体流向短视频平台，瑞典国家电视台流媒体服务 SVT Play 正全面借鉴 TikTok 竖屏与算法推荐形态，并鼓励记者以创作者视角制作短视频新闻。"}]',
    'Dagens Nyheter',
    'published',
    'trend_20270101_0000_svt_play_tiktok_vertical_video_algorithm_shift',
    '2027-01-01T00:14:00.000Z',
    '2027-01-01T00:14:00.000Z',
    '2027-01-01T00:14:00.000Z'
  ),
  (
    'tt_20270101_0000_claro_tv_satellite_shutdown_january_2027_brazil',
    '2027-01-01:BR:claro-tv-satellite-shutdown-january-2027-brazil',
    'BR',
    'claro-tv-satellite-shutdown-january-2027-brazil',
    'claro tv',
    '流媒体',
    '100+',
    100,
    93,
    '[{"title":"Claro TV via satélite já tem data para ser desligado em janeiro de 2027 e 6 canais saem da grade; veja a lista","url":"https://www.oficinadanet.com.br/noticias/75274-claro-tv-via-satelite-data-desligado-janeiro-2027","source":"Oficina da Net","snippet":"巴西电信运营商 Claro 敲定 2027 年 1 月 31 日正式关停传统卫星电视服务并率先下线 6 个频道，加速向 IP 流媒体与宽带盒子架构迁移。"}]',
    'Oficina da Net',
    'published',
    'trend_20270101_0000_claro_tv_satellite_shutdown_january_2027_brazil',
    '2027-01-01T00:15:00.000Z',
    '2027-01-01T00:15:00.000Z',
    '2027-01-01T00:15:00.000Z'
  ),
  (
    'tt_20270101_0000_us_rotor_act_aviation_safety_reforms_dc_midair_crash',
    '2027-01-01:FR:us-rotor-act-aviation-safety-reforms-dc-midair-crash',
    'FR',
    'us-rotor-act-aviation-safety-reforms-dc-midair-crash',
    '67',
    '航空出行',
    '500+',
    500,
    96,
    '[{"title":"Trump signs sweeping aviation safety reforms after DC midair crash killed 67, exposed failures","url":"https://www.foxnews.com/politics/trump-signs-sweeping-aviation-safety-reforms-dc-midair-crash-killed-67-exposed-failures","source":"Fox News","snippet":"华盛顿波托马克河致命空中相撞事故近两年后，美国签署《ROTOR 法案》推进全面航空安全改革，强制军民航空器加装新一代防相撞航电与空域协同监测技术。"}]',
    'Fox News',
    'published',
    'trend_20270101_0000_us_rotor_act_aviation_safety_reforms_dc_midair_crash',
    '2027-01-01T00:16:00.000Z',
    '2027-01-01T00:16:00.000Z',
    '2027-01-01T00:16:00.000Z'
  ),
  (
    'tt_20270101_0000_alaska_airlines_embraer_175_san_jose_avionics_diversion',
    '2027-01-01:BR:alaska-airlines-embraer-175-san-jose-avionics-diversion',
    'BR',
    'alaska-airlines-embraer-175-san-jose-avionics-diversion',
    'embraer 175',
    '航空出行',
    '200+',
    200,
    94,
    '[{"title":"Alaska Airlines desvia voo para San Jose após falhas em sistemas da aeronave","url":"https://bh24horas.com.br/economia/alaska-airlines-desvia-voo-para-san-jose-apos-falhas-em-sistemas-da-aeronave/","source":"BH 24 Horas","snippet":"阿拉斯加航空一架由 Horizon Air 执飞的 Embraer 175 支线客机在飞行途中遭遇自动驾驶、自动油门及无线电等多重航电系统故障，机组果断宣布紧急情况并安全备降圣何塞。"}]',
    'BH 24 Horas',
    'published',
    'trend_20270101_0000_alaska_airlines_embraer_175_san_jose_avionics_diversion',
    '2027-01-01T00:17:00.000Z',
    '2027-01-01T00:17:00.000Z',
    '2027-01-01T00:17:00.000Z'
  ),
  (
    'tt_20270101_0000_hong_kong_2026_review_gdp_growth_youth_unemployment',
    '2027-01-01:HK:hong-kong-2026-review-gdp-growth-youth-unemployment',
    'HK',
    'hong-kong-2026-review-gdp-growth-youth-unemployment',
    '2026回顧',
    '全球经济',
    '200+',
    200,
    95,
    '[{"title":"青年失業率15% GDP升5%市民無感！3個失業1個齋等半年｜2026回顧","url":"https://www.hk01.com/%E8%B2%A1%E7%B6%93%E5%BF%AB%E8%A8%8A/60427427/%E9%9D%92%E5%B9%B4%E5%A4%B1%E6%A5%AD%E7%8E%8715-gdp%E5%8D%875-%E5%B8%82%E6%B0%91%E7%84%A1%E6%84%9F-3%E5%80%8B%E5%A4%B1%E6%A5%AD1%E5%80%8B%E9%BD%8B%E7%AD%89%E5%8D%8A%E5%B9%B4-2026%E5%9B%9E%E9%A1%A7","source":"香港01","snippet":"2026 年香港宏观数据亮眼（前三季 GDP 增长 5.1%、出口与 IPO 回暖），但青年失业率攀升至 15% 且长期失业比例走高，折射出宏观增长与微观就业体感之间的结构性温差。"}]',
    '香港01',
    'published',
    'trend_20270101_0000_hong_kong_2026_review_gdp_growth_youth_unemployment',
    '2027-01-01T00:18:00.000Z',
    '2027-01-01T00:18:00.000Z',
    '2027-01-01T00:18:00.000Z'
  ),
  (
    'tt_20270101_0000_taiwan_west_coast_expressway_lukang_rest_area_2027',
    '2027-01-01:TW:taiwan-west-coast-expressway-lukang-rest-area-2027',
    'TW',
    'taiwan-west-coast-expressway-lukang-rest-area-2027',
    '西濱休息站',
    '基础设施',
    '200+',
    200,
    93,
    '[{"title":"「西濱」有新休息站了！拍板彰化鹿港 最快2027年迎客","url":"https://tw.news.yahoo.com/%E8%A5%BF%E6%BF%B1-%E6%9C%89%E6%96%B0%E4%BC%91%E6%81%AF%E7%AB%99%E4%BA%86-%E6%8B%8D%E6%9D%BF%E5%BD%B0%E5%8C%96%E9%B9%BF%E6%B8%AF-%E6%9C%80%E5%BF%AB2027%E5%B9%B4%E8%BF%8E%E5%AE%A2-094300486.html","source":"Yahoo新聞","snippet":"台湾西滨快速公路（台 61 线）拍板在彰化鹿港增设全新休息站，最快 2027 年启用，进一步完善西部滨海货运干线与新能源车长途补能基础设施网络。"}]',
    'Yahoo新聞',
    'published',
    'trend_20270101_0000_taiwan_west_coast_expressway_lukang_rest_area_2027',
    '2027-01-01T00:19:00.000Z',
    '2027-01-01T00:19:00.000Z',
    '2027-01-01T00:19:00.000Z'
  ),
  (
    'tt_20270101_0000_bbc_dominates_top_50_uk_tv_shows_2026_funding_debate',
    '2027-01-01:GB:bbc-dominates-top-50-uk-tv-shows-2026-funding-debate',
    'GB',
    'bbc-dominates-top-50-uk-tv-shows-2026-funding-debate',
    'bbc',
    '影视工业',
    '5000+',
    5000,
    96,
    '[{"title":"BBC Dominates List Of 50 Most-Watched Shows On British TV In 2026 After Bruising Funding Debate","url":"https://uk.news.yahoo.com/bbc-dominates-list-50-most-151942755.html","source":"Yahoo News UK","snippet":"在经历围绕牌照费与公共广播筹资模式的激烈争议后，BBC 仍在 2026 年英国电视年度收视前 50 强榜单中占据主导地位，引发公共媒体在流媒体时代商业化与公共性平衡的新思考。"}]',
    'Yahoo News UK',
    'published',
    'trend_20270101_0000_bbc_dominates_top_50_uk_tv_shows_2026_funding_debate',
    '2027-01-01T00:20:00.000Z',
    '2027-01-01T00:20:00.000Z',
    '2027-01-01T00:20:00.000Z'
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
