-- Idempotent seed migration for 2026-12-24 18:00 UTC batch of 20 AI-polished Chinese trend posts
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
    'trend_20261224_1800_things_mcp_chatgpt_claude',
    'official_trends',
    '经典待办应用 Things 正式拥抱 MCP！现已支持直接通过 ChatGPT 与 Claude 创建任务、整理项目并管理日程'
      || char(10) || char(10)
      || '据 TechCrunch 报道，深受苹果生态用户喜爱的待办事项应用 Things 正式接入 Model Context Protocol（MCP）。用户现在可以直接在 ChatGPT 与 Claude 等 AI 助手中以自然语言调用 Things，完成新建待办、拆解项目清单、调整截止日期与整理每日日程等高频操作，无需再手动来回切换窗口复制粘贴。'
      || char(10) || char(10)
      || '深度观察：以克制、精雕细琢著称的独立生产力软件 Things 选择接入 MCP，本身就是协议层正在收敛为行业事实标准的重要信号。过去两年大量工具厂商试图在自家 App 里硬塞一个「侧边栏 AI 聊天框」，结果既割裂了原有交互体验，又让用户在十几个彼此孤立的 AI 入口里疲于奔命。通过暴露标准化的 MCP 接口，经典效率软件无需重造对话界面，就能把最核心的数据结构与本地状态安全地开放给用户最常用的大模型客户端——「应用做好确定性工作流与数据沉淀，AI 助手负责跨应用自然语言编排」正在成为桌面端最务实的协同范式。'
      || char(10) || char(10)
      || '讨论引导：你会放心把个人待办清单和日程管理权限通过 MCP 交给 ChatGPT 或 Claude 吗？除了任务管理，你最希望哪款高频效率软件尽快支持 MCP 协议？'
      || char(10) || char(10)
      || '#MCP #效率工具 #ChatGPT #Claude'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- TechCrunch: https://techcrunch.com/2026/12/24/popular-to-do-app-things-now-works-with-chatgpt-and-claude/',
    'https://techcrunch.com/wp-content/uploads/2026/12/mcp-hero-io80.jpg?resize=1200,749',
    '[{"url":"https://techcrunch.com/wp-content/uploads/2026/12/mcp-hero-io80.jpg?resize=1200,749","alt":"待办应用 Things 接入 MCP 并支持与 ChatGPT 和 Claude 协同管理任务配图"}]',
    '["MCP","效率工具","ChatGPT","Claude"]',
    'zh',
    0,
    0,
    '2026-12-24T18:01:00.000Z',
    '2026-12-24T18:01:00.000Z'
  ),
  (
    'trend_20261224_1800_rabbit_r1_os3_rebirth_multi_agent',
    'official_trends',
    '沉寂许久的 Rabbit R1 迎来 OS3 大重构！更长续航、多智能体协作与 Vibe Coding 能否助其「起死回生」？'
      || char(10) || char(10)
      || '据 The Verge 报道，曾因首发体验翻车而备受争议的掌上 AI 硬件 Rabbit R1 正式推送 OS3 系统大版本重构更新。此次升级不仅大幅优化了底层功耗与待机续航，还引入了多智能体协作调度与面向轻量创意开发的 Vibe Coding 能力，试图通过彻底的软件重塑挽回硬件口碑。'
      || char(10) || char(10)
      || '深度观察：Rabbit R1 的起伏几乎就是第一代消费级独立 AI 硬件的缩影——硬件工业设计可以靠滚轮与橙色机身迅速出圈，但决定用户是否愿意每天带出门的，终究是端云协同延迟、任务执行成功率与电池续航这三个硬指标。OS3 将重心转向多智能体编排与自然语言生成微应用，思路上明显顺应了 2026 年端侧 Agent 工具链成熟的大潮；然而在智能手机本身已深度集成系统级 AI 与丰富传感器的现实下，独立 AI 硬件要证明自己不是「玩具」，仍需在免掏手机的极速语音触发与低功耗常驻陪伴场景中打出不可替代的体验差。'
      || char(10) || char(10)
      || '讨论引导：看到 Rabbit R1 靠 OS3 大版本重构续命，你觉得独立 AI 硬件品类最终能站稳脚跟，还是注定会被手机与智能耳机/眼镜彻底吞并？'
      || char(10) || char(10)
      || '#AI硬件 #RabbitR1 #AIAgent #VibeCoding'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- The Verge: https://www.theverge.com/ai-artificial-intelligence/1062692/rabbit-r1-rebirth-os3-software-update',
    'https://platform.theverge.com/wp-content/uploads/sites/2/chorus/uploads/chorus_asset/file/25429570/Rabbit_R1_top.JPG?quality=90&strip=all&crop=0%2C10.732984293194%2C100%2C78.534031413613&w=1200',
    '[{"url":"https://platform.theverge.com/wp-content/uploads/sites/2/chorus/uploads/chorus_asset/file/25429570/Rabbit_R1_top.JPG?quality=90&strip=all&crop=0%2C10.732984293194%2C100%2C78.534031413613&w=1200","alt":"Rabbit R1 掌上 AI 硬件推送 OS3 系统重构升级配图"}]',
    '["AI硬件","RabbitR1","AIAgent","VibeCoding"]',
    'zh',
    0,
    0,
    '2026-12-24T18:02:00.000Z',
    '2026-12-24T18:02:00.000Z'
  ),
  (
    'trend_20261224_1800_meta_ai_answers_publisher_traffic_lawsuit',
    'official_trends',
    '诉讼未删节文件曝光！Meta 内部员工早已知晓 AI 直接回答会分流内容出版商网站流量'
      || char(10) || char(10)
      || '据 The Verge 报道，在《Entrepreneur》杂志起诉 Meta 的版权与商业纠纷案中，最新公开的未删节法庭文件披露了 Meta 内部沟通记录。文件显示，Meta 员工在推进 AI 问答功能时早已预见到，直接向用户输出 AI 摘要与答案将会截留原本流向新闻与内容出版商网站的点击流量。'
      || char(10) || char(10)
      || '深度观察：这批未删节证据触及了生成式 AI 时代最尖锐的「零点击（Zero-Click）」生态矛盾。过去二十年，搜索引擎与社交平台和内容出版商之间存在一套隐性契约——平台抓取索引内容，换取把真实点击与广告变现流量导回原站；而当大模型直接把整篇文章咀嚼成几段摘要呈现在对话流中，原站既失去了 PV 与订阅转化，却依然承担着采编、核查与服务器成本。如果平台与内容方不能尽快建立起按引用计费、内容授权分成或可验证回链导流的新机制，高质量原创内容供给萎缩最终也会反噬大模型自身的语料活水。'
      || char(10) || char(10)
      || '讨论引导：当你用 AI 搜资料或看新闻摘要时，还会点进原文链接支持原作者吗？你觉得平台应该如何与出版商建立更合理的 AI 引用收益分成？'
      || char(10) || char(10)
      || '#Meta #AI版权 #内容生态 #互联网法律'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- The Verge: https://www.theverge.com/ai-artificial-intelligence/1062683/meta-entrepreneur-lawsuit-unredacted-quotes',
    'https://platform.theverge.com/wp-content/uploads/sites/2/2025/10/STK043_VRG_Illo_N_Barclay_4_Meta.jpg?quality=90&strip=all&crop=0%2C10.732984293194%2C100%2C78.534031413613&w=1200',
    '[{"url":"https://platform.theverge.com/wp-content/uploads/sites/2/2025/10/STK043_VRG_Illo_N_Barclay_4_Meta.jpg?quality=90&strip=all&crop=0%2C10.732984293194%2C100%2C78.534031413613&w=1200","alt":"Meta 诉讼未删节文件披露内部早知 AI 回答将分流出版商流量插图"}]',
    '["Meta","AI版权","内容生态","互联网法律"]',
    'zh',
    0,
    0,
    '2026-12-24T18:03:00.000Z',
    '2026-12-24T18:03:00.000Z'
  ),
  (
    'trend_20261224_1800_meta_smart_glasses_netherlands_ban',
    'official_trends',
    '公共隐私红线拉响！荷兰法院裁定 Meta 智能眼镜存在不可接受隐私风险，下令暂停当地销售'
      || char(10) || char(10)
      || '据 The Verge 报道，荷兰法院近日作出裁决，认定 Meta 智能眼镜在公共场合对路人与旁观者的个人隐私构成了「不可接受的风险」，并正式下令要求 Meta 停止在荷兰市场销售相关智能眼镜产品。'
      || char(10) || char(10)
      || '深度观察：这起禁售令给正处于爆发前夜的 AI 智能眼镜赛道敲响了合规警钟。相比手持智能手机拍照，第一视角穿戴式摄像头具备极高的隐蔽性——即便镜框配备了录制指示灯，在强光环境、嘈杂人群中或面对遮挡改造时，旁观者依然难以第一时间察觉自己正被持续采集音视频并上传云端做多模态推理。欧洲 GDPR 体系向来将「旁观者知情同意与数据最小化」视为底线，未来智能眼镜厂商想要在欧盟市场规模化落地，必须在硬件防遮挡检测、端侧实时人脸/车牌脱敏以及更显眼的物理录制提示上拿出硬核工程方案，而不能仅靠免责条款过关。'
      || char(10) || char(10)
      || '讨论引导：如果在餐厅、地铁或健身房遇到有人戴着带摄像头的智能眼镜，你会感到被冒犯吗？你觉得智能眼镜怎样设计录制提示才能兼顾实用与路人隐私？'
      || char(10) || char(10)
      || '#智能眼镜 #Meta #隐私保护 #欧盟监管'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- The Verge: https://www.theverge.com/tech/1062676/meta-glasses-ban-sales-court-netherlands',
    'https://platform.theverge.com/wp-content/uploads/sites/2/2026/07/268640_RayBan_Meta_Gen2_AKrales_0059.jpg?quality=90&strip=all&crop=0%2C10.732984293194%2C100%2C78.534031413613&w=1200',
    '[{"url":"https://platform.theverge.com/wp-content/uploads/sites/2/2026/07/268640_RayBan_Meta_Gen2_AKrales_0059.jpg?quality=90&strip=all&crop=0%2C10.732984293194%2C100%2C78.534031413613&w=1200","alt":"荷兰法院因公共隐私风险下令暂停 Meta 智能眼镜销售配图"}]',
    '["智能眼镜","Meta","隐私保护","欧盟监管"]',
    'zh',
    0,
    0,
    '2026-12-24T18:04:00.000Z',
    '2026-12-24T18:04:00.000Z'
  ),
  (
    'trend_20261224_1800_whatsapp_quantum_resistant_encryption',
    'official_trends',
    '超二十亿用户迈入后量子时代！WhatsApp 在 iPhone、Android 与 Web 端全面推送抗量子端到端加密'
      || char(10) || char(10)
      || '据 MacRumors 报道，WhatsApp 正式宣布开始向 iPhone、Android 及 Web 端用户的一对一私聊全面推送抗量子端到端加密协议升级。此举旨在提前抵御「先窃取、后解密（Harvest Now, Decrypt Later）」的长期威胁，防止未来大规模实用化量子计算机破解今天被截获的密文通信记录。'
      || char(10) || char(10)
      || '深度观察：继 iMessage（PQ3）与 Signal（PQXDH）之后，全球装机量最大的即时通讯软件 WhatsApp 正式落地抗量子加密，意味着后量子密码（PQC）已经从实验室论文与小众极客圈彻底走进十亿级日活消费级基础设施。在如此庞大的异构终端矩阵（从老旧低端安卓机到浏览器 WebCrypto 环境）上无缝升级密钥交换协议，真正的工程难点在于握手包体积膨胀控制、前向兼容降级防护以及弱网环境下不拖慢首条消息送达延迟。对企业级安全架构师而言，消费级 IM 都已跑步完成 PQC 部署，长生命周期政企数据与金融通道的密码敏捷性改造更不容再拖。'
      || char(10) || char(10)
      || '讨论引导：面对「现在截获密文、等未来量子计算机破解」的长期风险，你日常更看重聊天工具的端到端加密与抗量子能力，还是更在意多端云同步便利性？'
      || char(10) || char(10)
      || '#WhatsApp #后量子加密 #信息安全 #密码学'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- MacRumors: https://www.macrumors.com/2026/12/24/whatsapp-rolls-out-quantum-resistant-encryption/',
    'https://images.macrumors.com/t/fatOLAKPuPsXdRd44K7MOqusq1A=/2500x/article-new/2026/05/Whatsapp-Feature.jpg',
    '[{"url":"https://images.macrumors.com/t/fatOLAKPuPsXdRd44K7MOqusq1A=/2500x/article-new/2026/05/Whatsapp-Feature.jpg","alt":"WhatsApp 在全平台一对一聊天中全面推送抗量子端到端加密配图"}]',
    '["WhatsApp","后量子加密","信息安全","密码学"]',
    'zh',
    0,
    0,
    '2026-12-24T18:05:00.000Z',
    '2026-12-24T18:05:00.000Z'
  ),
  (
    'trend_20261224_1800_walmart_apple_pay_rollout_2027',
    'official_trends',
    '死守自家扫码支付十年后终于松口！沃尔玛确认将于 2027 年初完成全美门店 Apple Pay 碰一碰覆盖'
      || char(10) || char(10)
      || '据 MacRumors 报道，长期在全美门店屏蔽 NFC 非接触支付以推广自家 Walmart Pay 的零售巨头沃尔玛，已明确将在 2027 年初完成全美所有门店对 Apple Pay 与 Google Pay 碰一碰支付的全面部署。这一转向终结了美国消费电子用户多年来在沃尔玛结账时「掏出 iPhone 却刷不了卡」的经典痛点。'
      || char(10) || char(10)
      || '深度观察：沃尔玛坚持关闭 POS 机 NFC 通道长达十余年，背后是极其现实的商业与数据账本——通过自有 App 扫码支付，零售商既能绕开部分传统卡组织与数字钱包生态博弈，又能把线下购物篮 SKU 明细精准绑定到用户账号体系做复购归因。然而当 NFC 碰一碰支付成为北美绝大多数消费者的肌肉记忆后，强行制造结账摩擦反而拉低了自助收银通道的翻台效率，也引发了年轻客群持续吐槽。沃尔玛最终选择拥抱开放支付标准，再次印证了线下零售数字化的铁律：会员留存应该靠价格力与履约体验，而不是靠卡住支付入口强迫用户装 App。'
      || char(10) || char(10)
      || '讨论引导：你在超市或便利店结账时，最偏爱 NFC 手机/手表碰一碰支付、扫码支付，还是无感刷脸/刷掌？遇到强迫下载自家 App 才能结账的商家你会怎么选？'
      || char(10) || char(10)
      || '#ApplePay #沃尔玛 #移动支付 #零售科技'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- MacRumors: https://www.macrumors.com/2026/12/24/walmart-apple-pay-rollout-by-early-2027/',
    'https://images.macrumors.com/t/OUFe6SCTOf7l9TmS70LKxyNevO4=/1600x/article-new/2025/01/Apple-Pay-Walmart-Feature.jpg',
    '[{"url":"https://images.macrumors.com/t/OUFe6SCTOf7l9TmS70LKxyNevO4=/1600x/article-new/2025/01/Apple-Pay-Walmart-Feature.jpg","alt":"沃尔玛将在 2027 年初完成全美门店 Apple Pay 碰一碰支付部署配图"}]',
    '["ApplePay","沃尔玛","移动支付","零售科技"]',
    'zh',
    0,
    0,
    '2026-12-24T18:06:00.000Z',
    '2026-12-24T18:06:00.000Z'
  ),
  (
    'trend_20261224_1800_roblox_75m_texas_child_safety_settlement',
    'official_trends',
    '儿童安全合规代价高昂！Roblox 同意支付 7500 万美元和解得州诉讼，并强制升级未成年人风控体系'
      || char(10) || char(10)
      || '据 TechCrunch 报道，全球头部 UGC 游戏与元宇宙平台 Roblox 已同意支付 7500 万美元，以和解美国得克萨斯州针对其儿童保护不力提起的诉讼。除巨额赔款外，和解协议还要求 Roblox 强制部署更严格的未成年人年龄分级、内容审核以及陌生人社交互动风控机制。'
      || char(10) || char(10)
      || '深度观察：对于日活高度集中于青少年的 UGC 开放沙盒平台而言，内容安全与社交信任不再是「上线后补救」的法务成本，而是决定商业模式存续的底层基础设施。UGC 地图、实时语音聊天、自定义虚拟形象与站外引流构成了极其复杂的审核面，传统关键词过滤早已无法应对黑产绕过和诱导行为。此次 7500 万美元和解释放出清晰信号：欧美监管机构正在把未成年人保护从「原则倡议」推向「可量化审计与高额罚单」阶段，平台必须在账号默认隐私策略、实时多模态语音/文本风控模型以及家长透明控制面板上持续重投入。'
      || char(10) || char(10)
      || '讨论引导：面对面向青少年的 UGC 游戏和社交社区，你认为最有效的保护手段是强制实名年龄核验、默认关闭陌生人私聊，还是依赖 AI 实时内容审核？'
      || char(10) || char(10)
      || '#Roblox #未成年人保护 #内容风控 #游戏行业'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- TechCrunch: https://techcrunch.com/2026/12/24/roblox-to-pay-75m-to-settle-texas-child-safety-lawsuit/',
    'https://techcrunch.com/wp-content/uploads/2024/11/Roblox-wallpaper-on-a-users-laptop.jpg?w=1200',
    '[{"url":"https://techcrunch.com/wp-content/uploads/2024/11/Roblox-wallpaper-on-a-users-laptop.jpg?w=1200","alt":"Roblox 同意支付 7500 万美元和解得州儿童安全诉讼并强化风控配图"}]',
    '["Roblox","未成年人保护","内容风控","游戏行业"]',
    'zh',
    0,
    0,
    '2026-12-24T18:07:00.000Z',
    '2026-12-24T18:07:00.000Z'
  ),
  (
    'trend_20261224_1800_iphone_18_18e_minimalist_design_dummy',
    'official_trends',
    '极简线条一目了然！iPhone 18 与 iPhone 18e 机模曝光，苹果标准版与入门线设计语言进一步分化'
      || char(10) || char(10)
      || '据 9to5Mac 报道，供应链最新流出的机模首次清晰展示了 iPhone 18 与入门定位 iPhone 18e 的外观轮廓。两款机型均延续了更加克制的极简工业设计取向，同时在背部相机模组排布、边框过渡与机身比例上展现出苹果下一代标准版与入门机型的清晰等级区分。'
      || char(10) || char(10)
      || '深度观察：随着苹果将产品线细化为 e 系列入门款、标准版、超薄款与 Pro 旗舰四条梯度，「如何用最小的模具和供应链复杂度做出肉眼可辨的层级区分」已经成为苹果硬件产品定义的核心学问。e 系列通过单摄极简背板与更成熟的机身结构有效压低 BOM 与良率成本，精准承接老机型换代与运营商合约机市场；而标准版则通过更均衡的影像配置与屏幕规格守住中高端基本盘。在智能手机形态高度成熟的今天，比参数堆料更能左右大众买单的，往往是拿在手里的轻薄配重、镜头凸起控制与日常辨识度。'
      || char(10) || char(10)
      || '讨论引导：如果下一代 iPhone 18e 主打极简单摄、更轻手感和亲民定价，你会为了轻便和性价比选择 e 系列，还是坚持一步到位买标准版或 Pro？'
      || char(10) || char(10)
      || '#iPhone18 #苹果 #消费数码 #工业设计'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- 9to5Mac: https://9to5mac.com/2026/12/24/our-best-look-yet-at-the-minimalist-iphone-18-and-18e-designs/',
    'https://9to5mac.com/wp-content/uploads/sites/6/2025/12/iphone-17-black.jpg?quality=82&strip=all&resize=1200,628',
    '[{"url":"https://9to5mac.com/wp-content/uploads/sites/6/2025/12/iphone-17-black.jpg?quality=82&strip=all&resize=1200,628","alt":"iPhone 18 与 iPhone 18e 极简外观设计机模曝光配图"}]',
    '["iPhone18","苹果","消费数码","工业设计"]',
    'zh',
    0,
    0,
    '2026-12-24T18:08:00.000Z',
    '2026-12-24T18:08:00.000Z'
  ),
  (
    'trend_20261224_1800_nothing_phone_4c_budget_teaser',
    'official_trends',
    '直言「它并不适合所有人」！Nothing 官方预热更亲民新机 Phone (4c)，押注极简差异化硬件取舍'
      || char(10) || char(10)
      || '据 9to5Google 报道，伦敦科技品牌 Nothing 正式发布官方预热，确认即将推出定位更加亲民的新机型 Nothing Phone (4c)。有趣的是，官方在预热文案中罕见地直言「这款手机并不适合所有人」，暗示其在硬件配置与外观设计上作出了鲜明的极简取舍，而非面面俱到的水桶机路线。'
      || char(10) || char(10)
      || '深度观察：在中低端安卓手机市场被大厂卷成「跑分与快充参数表」红海的当下，体量较小的新锐品牌如果跟巨头硬拼全能配置，几乎注定陷入亏损泥潭。Nothing 的聪明之处在于把「做减法」包装成鲜明的社区审美与产品态度——通过透明语言、克制的系统动画以及果断砍掉低频凑数副摄或冗余功能，把有限的物料成本集中在屏幕观感、系统流畅度与独特设计质感上。喊出「不适合所有人」本质上是一次精准的受众筛选，用明确的性格标签换取高粘性核心用户的口碑传播。'
      || char(10) || char(10)
      || '讨论引导：在千元至两千元价位段选手机时，你更偏好「参数拉满但缺乏个性」的性价比水桶机，还是像 Nothing 这样为了独特设计与干净系统敢于砍配置的个性机型？'
      || char(10) || char(10)
      || '#NothingPhone #安卓手机 #消费数码 #产品设计'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- 9to5Google: https://9to5google.com/2026/12/24/nothing-phone-4c-official-teaser-date/',
    'https://9to5google.com/wp-content/uploads/sites/4/2026/12/nothing-phone-4c-teaser.jpeg?quality=82&strip=all&resize=1200,628',
    '[{"url":"https://9to5google.com/wp-content/uploads/sites/4/2026/12/nothing-phone-4c-teaser.jpeg?quality=82&strip=all&resize=1200,628","alt":"Nothing 官方预热亲民定位新机 Phone 4c 海报配图"}]',
    '["NothingPhone","安卓手机","消费数码","产品设计"]',
    'zh',
    0,
    0,
    '2026-12-24T18:09:00.000Z',
    '2026-12-24T18:09:00.000Z'
  ),
  (
    'trend_20261224_1800_lawnchair_16_m3e_tablet_foldable',
    'official_trends',
    '开源安卓启动器标杆进化！Lawnchair 16 重磅发布：全面引入 Material 3 Expressive 并深度适配大屏与折叠屏'
      || char(10) || char(10)
      || '据 9to5Google 报道，被誉为「人人可用的开源 Pixel 启动器」的 Lawnchair 正式推送 16 大版本更新。本次升级不仅全面落地了谷歌最新的 Material 3 Expressive（M3E）视觉与动效语言，还补齐了平板电脑与折叠屏设备的多形态桌面布局、任务栏与大屏手势适配。'
      || char(10) || char(10)
      || '深度观察：在各家手机厂商深度魔改自家 ROM 且不断收紧第三方启动器手势动画权限的今天，像 Lawnchair 这样坚持开源、紧跟 AOSP 最新代码基线的社区项目显得尤为珍贵。折叠屏与安卓平板长期以来最大的体验割裂之一，就是第三方启动器往往只按直板手机网格缩放，一展开屏幕就出现图标错位、Dock 栏拉伸变形的尴尬；Lawnchair 16 补上大屏与折叠屏原生级布局支持，说明开源社区在维护跨形态 UI 规范与动态色彩体系上依然具备极强的工程生命力。'
      || char(10) || char(10)
      || '讨论引导：现在的安卓用户还有人在用 Lawnchair、Nova 等第三方桌面启动器吗？你最看重系统自带桌面的流畅手势，还是第三方启动器的高度自由定制？'
      || char(10) || char(10)
      || '#Android #开源项目 #Lawnchair #折叠屏'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- 9to5Google: https://9to5google.com/2026/12/23/lawnchair-16-launcher-update/',
    'https://9to5google.com/wp-content/uploads/sites/4/2026/12/lawnchair-launcher-16.jpg?quality=82&strip=all&resize=1200,628',
    '[{"url":"https://9to5google.com/wp-content/uploads/sites/4/2026/12/lawnchair-launcher-16.jpg?quality=82&strip=all&resize=1200,628","alt":"开源 Android 启动器 Lawnchair 16 支持 Material 3 Expressive 与折叠屏界面配图"}]',
    '["Android","开源项目","Lawnchair","折叠屏"]',
    'zh',
    0,
    0,
    '2026-12-24T18:10:00.000Z',
    '2026-12-24T18:10:00.000Z'
  ),
  (
    'trend_20261224_1800_singapore_megaspeed_nvidia_charges',
    'official_trends',
    'AI 算力跨境合规再收紧！新加坡拟对涉 NVIDIA 调查焦点企业 Megaspeed 提出两项刑事指控'
      || char(10) || char(10)
      || '据 Engadget 报道，新加坡检方计划对处于 NVIDIA 相关跨境算力调查中心的云与算力服务商 Megaspeed 提出两项涉及犯罪所得处置的刑事指控。此案的推进标志着东南亚关键数据中心枢纽对高端 AI 芯片流向、资金链路与最终用户合规核查的执法力度正在显著升级。'
      || char(10) || char(10)
      || '深度观察：过去两年，随着全球对高端 GPU 集群需求井喷，围绕转口贸易、离岸算力租赁与壳公司采购形成的灰色地带不断扩大，而新加坡作为亚太核心金融与算力中转枢纽自然成为监管焦点。此案的核心警示在于，执法手段已不再局限于传统的行政出口管制罚款，而是直接动用反洗钱与犯罪所得处置等刑事罪名穿透追责。对于跨国 AI 算力云厂商、服务器集成商与大模型企业而言，建立覆盖硬件序列号追踪、机房最终客户 KYC 核验以及资金合规审计的全链路治理体系，已经成为不可逾越的生存底线。'
      || char(10) || char(10)
      || '讨论引导：随着亚太核心节点对高端 AI 算力跨境流向的监管持续趋严，你认为这会加速国产算力生态的独立闭环，还是进一步推高全球云端 GPU 租赁成本？'
      || char(10) || char(10)
      || '#NVIDIA #AI算力 #供应链合规 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Engadget: https://www.engadget.com/2356265/singapore-plans-charges-against-megaspeed/',
    'https://www.engadget.com/img/gallery/singapore-plans-charges-against-megaspeed/l-intro-1798128726.jpg',
    '[{"url":"https://www.engadget.com/img/gallery/singapore-plans-charges-against-megaspeed/l-intro-1798128726.jpg","alt":"新加坡拟对处于 NVIDIA 相关调查中心的 Megaspeed 提出刑事指控配图"}]',
    '["NVIDIA","AI算力","供应链合规","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-24T18:11:00.000Z',
    '2026-12-24T18:11:00.000Z'
  ),
  (
    'trend_20261224_1800_samsung_mobile_chief_existing_galaxy_first',
    'official_trends',
    '换帅后首声定调！三星移动新掌门崔元俊表态「优先服务存量 Galaxy 用户」，力求重燃老机主换机热情'
      || char(10) || char(10)
      || '据 Engadget 报道，接替卢泰文执掌三星移动业务的新任负责人崔元俊公开表态，未来产品与软件策略将把「现有 Galaxy 老用户的体验」放在首位。在智能手机换机周期普遍拉长的背景下，三星希望通过对存量设备的持续体验打磨与差异化创新，重新点燃忠实用户升级新机的动力。'
      || char(10) || char(10)
      || '深度观察：这一表态直击过去几年三星旗舰产品线在社区里积攒的核心怨言——挤牙膏式的电池与快充策略、One UI 大版本向老旗舰下放节奏摇摆不定，以及部分 AI 功能按机型强行切分。智能手机早已进入高度存量博弈时代，获客成本远高于留存成本：当老机主觉得手里的 S23/S24 依然流畅却又在系统更新与核心体验上感受到「被背刺」，他们转投其他品牌的概率就会急剧上升。新掌门强调先服务好存量用户，本质上是在修复品牌信任资产；至于能否真正打动挑剔的极客与老粉，还要看下一代 Galaxy 在硅碳负极电池、影像算法与 One UI 更新承诺上是否动真格。'
      || char(10) || char(10)
      || '讨论引导：作为曾经或现在的 Galaxy 手机用户，你最希望三星新掌门优先改进哪一项痛点——电池快充、影像算法、One UI 流畅度，还是折叠屏耐用性？'
      || char(10) || char(10)
      || '#三星 #Galaxy #智能手机 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Engadget: https://www.engadget.com/2355975/samsung-mobile-chief-put-existing-galaxy-users-first/',
    'https://www.engadget.com/img/gallery/samsungs-new-mobile-chief-says-he-will-put-existing-galaxy-users-first/l-intro-1798064086.jpg',
    '[{"url":"https://www.engadget.com/img/gallery/samsungs-new-mobile-chief-says-he-will-put-existing-galaxy-users-first/l-intro-1798064086.jpg","alt":"三星移动新任负责人崔元俊表态优先服务存量 Galaxy 用户配图"}]',
    '["三星","Galaxy","智能手机","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-24T18:12:00.000Z',
    '2026-12-24T18:12:00.000Z'
  ),
  (
    'trend_20261224_1800_oracle_solaris_11_4_only_supported_version',
    'official_trends',
    '一代 Unix 传奇渐入终章！Oracle 自 2027 年 1 月起仅保留 Solaris 11.4 单版本维护，其余版本全面停更'
      || char(10) || char(10)
      || '据 The Register 报道，Oracle 确认自 2027 年 1 月起将全面终止除 Solaris 11.4 之外所有旧版 Solaris 操作系统的官方更新与支持。这意味着曾统治金融、电信与大型企业数据中心数十年的经典商业 Unix 家族，正式收束至仅剩最后一个持续维护分支，离最终落幕又近了一步。'
      || char(10) || char(10)
      || '深度观察：Solaris 在操作系统历史上留下了浓墨重彩的工程遗产——ZFS 文件系统、DTrace 动态追踪、Zones 容器隔离与 SMF 服务管理框架，至今仍在深刻影响着 Linux、FreeBSD 与现代云原生基础设施。但随着 x86/ARM 通用服务器与 Linux 内核生态在性价比、人才供给与云原生工具链上的全面胜出，商业 Unix 早已退守到少数「不敢动、重写风险极高」的传统核心账务与电信计费孤岛。Oracle 将维护面收窄到 Solaris 11.4 单版本，既是在控制老旧代码库的维护成本，也在倒逼仍在运行 Solaris 10 等古董系统的企业尽早启动容器化或 Linux 架构重构，避免陷入既无补丁又招不到维护工程师的双重困境。'
      || char(10) || char(10)
      || '讨论引导：你在职业生涯中接触过 Solaris、AIX 或 HP-UX 等经典商业 Unix 系统吗？ZFS 和 DTrace 这些当年惊艳业界的技术，你现在还在 Linux/BSD 上用着吗？'
      || char(10) || char(10)
      || '#Solaris #Unix #Oracle #企业运维'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- The Register: https://www.theregister.com/os-platforms/2026/12/24/solaris-gets-closer-to-a-final-sunset-as-oracle-ends-support-for-all-but-one-version/5316873',
    'https://image.theregister.com/5316892.jpg?imageId=5316892&x=0&y=0&cropw=100&croph=100&panox=0&panoy=0&panow=100&panoh=100&width=1200&height=683',
    '[{"url":"https://image.theregister.com/5316892.jpg?imageId=5316892&x=0&y=0&cropw=100&croph=100&panox=0&panoy=0&panow=100&panoh=100&width=1200&height=683","alt":"Oracle 将从 2027 年 1 月起仅保留 Solaris 11.4 单版本官方支持配图"}]',
    '["Solaris","Unix","Oracle","企业运维"]',
    'zh',
    0,
    0,
    '2026-12-24T18:13:00.000Z',
    '2026-12-24T18:13:00.000Z'
  ),
  (
    'trend_20261224_1800_microsoft_365_sign_in_loop_fix',
    'official_trends',
    '圣诞前夕终于松口气！困扰企业 IT 管理员逾一周的 Microsoft 365 桌面与网页端「无限重登」故障获修复'
      || char(10) || char(10)
      || '据 The Register 报道，微软终于正式修复了困扰全球企业用户与 IT 管理员超过一周的 Microsoft 365 登录循环故障。此前受影响用户在桌面客户端与网页版 Office 中反复弹出身份认证提示、频繁掉线重登，严重干扰日常办公并让企业服务台工单暴增。'
      || char(10) || char(10)
      || '深度观察：身份认证（Identity & SSO）是现代 SaaS 办公套件的命门，一旦令牌刷新链路、条件访问策略（Conditional Access）或客户端本地凭证缓存出现竞态回退，哪怕后端邮件与文档存储完全正常，在终端用户眼里也是「整个系统瘫痪」。这类持续一周以上的认证死循环往往最折磨企业 IT 运维：用户以为是自己密码输错或电脑中毒，管理员则不得不在客户端缓存清理、Entra ID 策略排查与微软服务健康通告之间来回救火。这也凸显了大型 SaaS 平台在身份鉴权发布流水线上建立更细粒度灰度回滚与客户端错误码自诊断提示的重要性。'
      || char(10) || char(10)
      || '讨论引导：你在公司用 Microsoft 365、Google Workspace 或飞书/钉钉时，遇到过最让人崩溃的 SSO 登录死循环或云端故障是什么？你们团队有没有离线应急预案？'
      || char(10) || char(10)
      || '#Microsoft365 #企业运维 #SSO #云计算'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- The Register: https://www.theregister.com/os-platforms/2026/12/24/microsoft-gives-admins-some-festive-cheer-with-a-long-awaited-office-sign-in-fix/5318379',
    'https://image.theregister.com/5318396.jpg?imageId=5318396&x=0&y=0&cropw=100&croph=100&panox=0&panoy=0&panow=100&panoh=100&width=1200&height=683',
    '[{"url":"https://image.theregister.com/5318396.jpg?imageId=5318396&x=0&y=0&cropw=100&croph=100&panox=0&panoy=0&panow=100&panoh=100&width=1200&height=683","alt":"微软修复持续逾一周的 Microsoft 365 桌面与网页端反复重登故障配图"}]',
    '["Microsoft365","企业运维","SSO","云计算"]',
    'zh',
    0,
    0,
    '2026-12-24T18:14:00.000Z',
    '2026-12-24T18:14:00.000Z'
  ),
  (
    'trend_20261224_1800_ceo_business_phone_sim_swap_social_engineering',
    'official_trends',
    '花言巧语绕过运营商客服！黑客情侣未提供 PIN 码即社工劫持软件公司 CEO 业务手机号，SMS 2FA 警钟再响'
      || char(10) || char(10)
      || '据 The Register 报道，软件公司 InfoLobby 的 CEO 披露了一起令人后怕的 SIM 卡劫持事件：一对黑客情侣仅凭话术套近乎，在运营商客服未严格核验账户安全 PIN 码的情况下，就成功将其绑定大量关键业务与双因素认证（2FA）的手机号转移控制。'
      || char(10) || char(10)
      || '深度观察：再坚固的密码学算法，往往也敌不过人工客服工位上一次松懈的「通融」。SIM Swap 攻击屡禁不止的根源在于，短信验证码（SMS 2FA）实际上把企业高管和开发者的数字身份主权外包给了电信运营商的呼叫中心流程——而客服人员同时背负着通话时长 KPI 与「帮焦虑客户快速解决问题」的服务压力，天然容易成为社会工程学攻击的最薄弱一环。对企业高管、运维管理员与核心开发者而言，最彻底的防线不是指望运营商永远不出错，而是将所有关键域名、云控制台、代码仓库与财务账号的 2FA 全面迁移至 FIDO2 硬件安全密钥（Passkey / YubiKey）或离线 TOTP 验证器，彻底摘除短信作为账户找回后门。'
      || char(10) || char(10)
      || '讨论引导：你的主力邮箱、云服务和代码仓库现在还在用短信验证码作为 2FA 吗？你更习惯用 Passkey、手机验证器 App，还是实体硬件安全密钥？'
      || char(10) || char(10)
      || '#网络安全 #社会工程学 #SIM劫持 #身份认证'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- The Register: https://www.theregister.com/security/2026/12/24/hacker-couple-stole-ceos-business-phone-number-by-sweet-talking-the-carriers-customer-service-agent/5318323',
    'https://image.theregister.com/5318327.jpg?imageId=5318327&x=0&y=0&cropw=100&croph=100&panox=0&panoy=0&panow=100&panoh=100&width=1200&height=683',
    '[{"url":"https://image.theregister.com/5318327.jpg?imageId=5318327&x=0&y=0&cropw=100&croph=100&panox=0&panoy=0&panow=100&panoh=100&width=1200&height=683","alt":"黑客通过社工运营商客服劫持企业 CEO 业务手机号安全事件配图"}]',
    '["网络安全","社会工程学","SIM劫持","身份认证"]',
    'zh',
    0,
    0,
    '2026-12-24T18:15:00.000Z',
    '2026-12-24T18:15:00.000Z'
  ),
  (
    'trend_20261224_1800_nasa_curiosity_breaks_opportunity_mars_record',
    'official_trends',
    '航天嵌入式工程的奇迹！NASA「好奇号」火星车正式打破「机遇号」纪录，成为火星表面服役最久探测器'
      || char(10) || char(10)
      || '据 The Register 报道，自 2012 年登陆火星盖尔撞击坑以来持续工作的 NASA「好奇号」（Curiosity）火星车，现已正式超越传奇前辈「机遇号」（Opportunity），创下人类探测器在火星表面持续运行时间最长的全新历史纪录。'
      || char(10) || char(10)
      || '深度观察：在昼夜温差超百摄氏度、充满强辐射与锐利玄武岩砂砾的火星荒漠中，一台原定设计寿命仅两年的核动力探测车能硬生生超期服役十余年，堪称人类软件与硬件冗余工程的巅峰教科书。好奇号搭载的是抗辐射的 RAD750 处理器与双机热备计算架构——当 A 侧闪存出现坏块时地面团队通过深空指令无缝切换至 B 侧，当钻头机械进给卡死或铝合金车轮被岩石扎穿时，工程师靠远程重写飞行软件算法、改用新的钻探姿态与倒车行驶策略一次次化险为夷。这种「硬件留足物理余量 + 软件支持全生命周期远程演进」的设计哲学，对所有追求高可靠性的工业与边缘系统都极具启发意义。'
      || char(10) || char(10)
      || '讨论引导：听到一台十多年前发射的火星车靠远程软件补丁和硬件冗余不断刷新人类纪录，你最佩服航天工程里的哪项设计？你维护过运行最久的线上系统或老硬件有多久？'
      || char(10) || char(10)
      || '#NASA #好奇号 #航天工程 #嵌入式系统'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- The Register: https://www.theregister.com/science/2026/12/24/curiosity-rover-breaks-opportunitys-record-for-longest-operating-mars-surface-mission/5318410',
    'https://image.theregister.com/5318414.jpg?imageId=5318414&x=0&y=0&cropw=100&croph=100&panox=0&panoy=0&panow=100&panoh=100&width=1200&height=683',
    '[{"url":"https://image.theregister.com/5318414.jpg?imageId=5318414&x=0&y=0&cropw=100&croph=100&panox=0&panoy=0&panow=100&panoh=100&width=1200&height=683","alt":"NASA 好奇号火星车打破机遇号火星表面最长服役纪录配图"}]',
    '["NASA","好奇号","航天工程","嵌入式系统"]',
    'zh',
    0,
    0,
    '2026-12-24T18:16:00.000Z',
    '2026-12-24T18:16:00.000Z'
  ),
  (
    'trend_20261224_1800_lg_gram_pro_core_ultra_355_ryzen_ai_450',
    'official_trends',
    '大屏超轻薄本双平台齐发！LG 日本推出 2027 款 gram Pro 16/17 英寸新品，可选 Core Ultra 7 355 或 Ryzen AI 7 450'
      || char(10) || char(10)
      || '据 PC Watch 报道，LG 日本正式发布新一代 LG gram Pro 16 英寸与 17 英寸超轻薄笔记本电脑。新品继续主打大视野与极致轻量化机身，并在处理器平台方面同时提供 Intel Core Ultra 7 355 与 AMD Ryzen AI 7 450 双版本，满足不同用户对移动办公续航与端侧 AI 算力的偏好。'
      || char(10) || char(10)
      || '深度观察：在 16/17 英寸大屏本普遍奔向两公斤以上的市场里，LG gram 系列凭借镁合金机身结构长期守住了「大屏却像 13 寸本一样轻」的独特生态位。此次同步覆盖 Intel 新一代 Core Ultra 与 AMD Ryzen AI 双平台，折射出 AI PC 时代 OEM 厂商对处理器供应链与能效比曲线的务实平衡——过去买大屏轻薄本往往面临「屏幕够大但续航崩盘」或「接口阉割严重」的妥协，如今随着新一代低功耗 x86 芯片在集成核显、NPU 推理能效与待机功耗上持续逼近 ARM 阵营，移动开发者与经常出差的文字/数据工作者终于能在 16/17 英寸护眼大屏与全天不插电之间兼得。'
      || char(10) || char(10)
      || '讨论引导：挑主力办公/开发笔记本时，你会优先选 13-14 英寸的小巧便携，还是像 LG gram Pro 这样把 16-17 英寸大屏做到极致轻薄的机型？Intel 和 AMD 移动平台你现在更看好谁？'
      || char(10) || char(10)
      || '#LGgram #AIPC #轻薄本 #硬件芯片'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- PC Watch: https://pc.watch.impress.co.jp/docs/news/2167821.html',
    'https://pc.watch.impress.co.jp/img/pcw/list/2167/821/01.jpg',
    '[{"url":"https://pc.watch.impress.co.jp/img/pcw/list/2167/821/01.jpg","alt":"LG 日本发布搭载 Core Ultra 7 355 与 Ryzen AI 7 450 的 16 和 17 英寸 gram Pro 轻薄本配图"}]',
    '["LGgram","AIPC","轻薄本","硬件芯片"]',
    'zh',
    0,
    0,
    '2026-12-24T18:17:00.000Z',
    '2026-12-24T18:17:00.000Z'
  ),
  (
    'trend_20261224_1800_nextorage_nu_semi_solid_battery_accessories',
    'official_trends',
    '前索尼存储团队跨界发力！Nextorage 推出 N/U 品牌 5 款移动配件，主打半固态移动电源与便携屏'
      || char(10) || char(10)
      || '据 PC Watch 报道，由前索尼存储工程团队创立的日本品牌 Nextorage 正式推出全新 N/U 配件系列，一次性带来 5 款新品，涵盖轻薄便携显示器、高速闪存盘以及采用更高安全标准半固态电芯技术的移动电源，面向移动办公与影像创作者群体。'
      || char(10) || char(10)
      || '深度观察：近两年传统液态锂电池充电宝因航空安检收紧、鼓包起火隐患频发，让「半固态电池」迅速从新能源汽车实验室下沉到消费级移动电源赛道。半固态电芯通过减少易燃液态电解液比例，在穿刺、挤压和高温工况下具备明显更优的热失控抑制能力，虽然短期内能量密度与单位瓦时成本仍高于成熟液态电芯，但对于频繁乘机出差、背包里塞满笔记本与相机电池的专业用户而言，为安全性多付一点溢价已具备清晰消费心智。Nextorage 从专业存储卡延伸至外设与安全电源，也反映出垂直硬件品牌正在围绕创作者「桌面到差旅」全场景构建高毛利配件矩阵。'
      || char(10) || char(10)
      || '讨论引导：为了更高的防鼓包与航空出行安全性，你愿意多花一笔预算把随身充电宝升级成半固态电池版本吗？你的差旅数码包里还有哪些离不开的高效小配件？'
      || char(10) || char(10)
      || '#半固态电池 #移动电源 #外设装备 #消费数码'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- PC Watch: https://pc.watch.impress.co.jp/docs/news/2167780.html',
    'https://pc.watch.impress.co.jp/img/pcw/list/2167/780/01.jpg',
    '[{"url":"https://pc.watch.impress.co.jp/img/pcw/list/2167/780/01.jpg","alt":"Nextorage 推出包含便携显示器与半固态移动电源在内的 5 款 N/U 配件产品图"}]',
    '["半固态电池","移动电源","外设装备","消费数码"]',
    'zh',
    0,
    0,
    '2026-12-24T18:18:00.000Z',
    '2026-12-24T18:18:00.000Z'
  ),
  (
    'trend_20261224_1800_aws_ssm_quick_setup_15_regions_taipei',
    'official_trends',
    '跨区多账号运维提效！AWS Systems Manager Quick Setup 新增含台北在内的 15 个区域，强化主机基线与漂移自动修复'
      || char(10) || char(10)
      || '据 iThome 报道，AWS 宣布旗下自动化运维服务 Systems Manager Quick Setup 一次性新增 15 个支持区域，其中包括 AWS 亚太（台北）区域。运维与安全团队现可通过统一模板在多账号与多区域范围内快速部署主机管理基线、补丁策略及默认权限配置，并持续检测与自动修复配置漂移。'
      || char(10) || char(10)
      || '深度观察：对于在亚太区开展合规落地与低延迟部署的跨国研发团队而言，新云区域上线初期最常见的隐性痛点并不是缺 EC2 实例，而是「周边治理与托管运维组件没跟齐」——如果 SSM Quick Setup 等基础治理服务尚未覆盖，运维团队就不得不为新区域单独维护一套手工脚本或割裂的 Terraform 例外分支。此次台北等 15 个区域同步补齐 Quick Setup 能力，让组织级安全基线（如强制 IMDSv2、统一补丁窗口、禁止公网裸露管理端口）得以用声明式方式一键下发并持续纠偏，大幅降低了多区域扩张期的配置漂移与合规审计风险。'
      || char(10) || char(10)
      || '讨论引导：你们团队在管理多账号、多区域云主机时，是偏好 AWS SSM / 云原生托管治理工具，还是坚持用 Ansible + Terraform 保持跨云中立？'
      || char(10) || char(10)
      || '#AWS #云原生运维 #DevOps #云计算'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- iThome: https://www.ithome.com.tw/news/181658',
    'https://www.ithome.com.tw/sites/default/files/field/image/04-1440x630.png',
    '[{"url":"https://www.ithome.com.tw/sites/default/files/field/image/04-1440x630.png","alt":"AWS Systems Manager Quick Setup 新增含台北在内 15 个支持区域报道配图"}]',
    '["AWS","云原生运维","DevOps","云计算"]',
    'zh',
    0,
    0,
    '2026-12-24T18:19:00.000Z',
    '2026-12-24T18:19:00.000Z'
  ),
  (
    'trend_20261224_1800_casio_fx_9750giii_ustm_1_98kb_ai_chat',
    'official_trends',
    '把 AI 聊天塞进 98KB！开发者在 Casio fx-9750GIII 图形计算器离线跑起 USTM-1 模型，仅 15.5 万参数'
      || char(10) || char(10)
      || '据 unwire.hk 报道，有硬核开发者成功在经典的 Casio fx-9750GIII 图形计算器上完全离线运行名为 USTM-1 的微型 AI 聊天模型。整个模型仅包含 155,472 个参数，权重文件连同分词器在内的总占用空间竟然只有 98.25 KiB，在极其受限的嵌入式内存与单色点阵屏上实现了实时离线对话演示。'
      || char(10) || char(10)
      || '深度观察：在动辄万亿参数、百卡 H200 集群的军备竞赛之外，这种「极客极限压榨」项目恰恰揭示了端侧推理工程最迷人的另一面——当可用内存被压缩到百 KB 级别、没有任何浮点加速器甚至连缓存都捉襟见肘时，工程师必须重新审视低比特量化、极简词表压缩、定点矩阵乘法与零动态内存分配的每一字节开销。虽然 15.5 万参数的微型语言模型不可能替代云端通用大模型，但它为超低功耗 MCU、离线语音关键词意图识别以及工业传感器边缘自检提供了极具想象力的架构范本：AI 并非只能活在耗电千瓦的机房里，也可以像固件一样安静地跑在纽扣电池设备上。'
      || char(10) || char(10)
      || '讨论引导：看到连图形计算器都能用 98KB 离线跑起 AI 聊天，你觉得未来最先普及超微型端侧 AI 的会是家电、手表耳机，还是工业物联网传感器？'
      || char(10) || char(10)
      || '#端侧AI #嵌入式开发 #大模型压缩 #极客项目'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- unwire.hk: https://unwire.hk/2026/12/24/casio-fx-9750giii-ustm-1-offline-ai-chat/ai/',
    'https://cdn.unwire.hk/wp-content/uploads/2026/12/fb_casio-fx-9750giii-ustm-1-offline-ai-chat.png',
    '[{"url":"https://cdn.unwire.hk/wp-content/uploads/2026/12/fb_casio-fx-9750giii-ustm-1-offline-ai-chat.png","alt":"开发者在 Casio fx-9750GIII 图形计算器上离线运行 98KB 微型 AI 聊天模型 USTM-1 配图"}]',
    '["端侧AI","嵌入式开发","大模型压缩","极客项目"]',
    'zh',
    0,
    0,
    '2026-12-24T18:20:00.000Z',
    '2026-12-24T18:20:00.000Z'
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
  'trend_20261224_1800_things_mcp_chatgpt_claude',
  'trend_20261224_1800_rabbit_r1_os3_rebirth_multi_agent',
  'trend_20261224_1800_meta_ai_answers_publisher_traffic_lawsuit',
  'trend_20261224_1800_meta_smart_glasses_netherlands_ban',
  'trend_20261224_1800_whatsapp_quantum_resistant_encryption',
  'trend_20261224_1800_walmart_apple_pay_rollout_2027',
  'trend_20261224_1800_roblox_75m_texas_child_safety_settlement',
  'trend_20261224_1800_iphone_18_18e_minimalist_design_dummy',
  'trend_20261224_1800_nothing_phone_4c_budget_teaser',
  'trend_20261224_1800_lawnchair_16_m3e_tablet_foldable',
  'trend_20261224_1800_singapore_megaspeed_nvidia_charges',
  'trend_20261224_1800_samsung_mobile_chief_existing_galaxy_first',
  'trend_20261224_1800_oracle_solaris_11_4_only_supported_version',
  'trend_20261224_1800_microsoft_365_sign_in_loop_fix',
  'trend_20261224_1800_ceo_business_phone_sim_swap_social_engineering',
  'trend_20261224_1800_nasa_curiosity_breaks_opportunity_mars_record',
  'trend_20261224_1800_lg_gram_pro_core_ultra_355_ryzen_ai_450',
  'trend_20261224_1800_nextorage_nu_semi_solid_battery_accessories',
  'trend_20261224_1800_aws_ssm_quick_setup_15_regions_taipei',
  'trend_20261224_1800_casio_fx_9750giii_ustm_1_98kb_ai_chat'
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
    'tt_20261224_1800_things_mcp_chatgpt_claude',
    '2026-12-24:US:things-mcp-chatgpt-claude',
    'US',
    'things-mcp-chatgpt-claude',
    'popular to-do app things now works with chatgpt and claude mcp',
    'MCP',
    '500+',
    500,
    96,
    '[{"title":"Popular to-do app Things now works with ChatGPT and Claude","url":"https://techcrunch.com/2026/12/24/popular-to-do-app-things-now-works-with-chatgpt-and-claude/","source":"TechCrunch","snippet":"Cultured Code added Model Context Protocol (MCP) support to Things, letting users create tasks, organize projects, and manage schedules directly via ChatGPT and Claude."}]',
    'TechCrunch',
    'published',
    'trend_20261224_1800_things_mcp_chatgpt_claude',
    '2026-12-24T18:01:00.000Z',
    '2026-12-24T18:01:00.000Z',
    '2026-12-24T18:01:00.000Z'
  ),
  (
    'tt_20261224_1800_rabbit_r1_os3_rebirth_multi_agent',
    '2026-12-24:US:rabbit-r1-os3-rebirth-multi-agent',
    'US',
    'rabbit-r1-os3-rebirth-multi-agent',
    'rabbit r1 gets a rebirth with os3 software overhaul multi-agent vibe coding',
    'AI硬件',
    '500+',
    500,
    94,
    '[{"title":"Rabbit R1 gets a rebirth with OS3 software overhaul","url":"https://www.theverge.com/ai-artificial-intelligence/1062692/rabbit-r1-rebirth-os3-software-update","source":"The Verge","snippet":"Rabbit rolled out a major OS3 software overhaul for the Rabbit R1 handheld AI device, delivering improved battery life, multi-agent coordination, and upgraded Vibe Coding capabilities."}]',
    'The Verge',
    'published',
    'trend_20261224_1800_rabbit_r1_os3_rebirth_multi_agent',
    '2026-12-24T18:02:00.000Z',
    '2026-12-24T18:02:00.000Z',
    '2026-12-24T18:02:00.000Z'
  ),
  (
    'tt_20261224_1800_meta_ai_answers_publisher_traffic_lawsuit',
    '2026-12-24:US:meta-ai-answers-publisher-traffic-lawsuit',
    'US',
    'meta-ai-answers-publisher-traffic-lawsuit',
    'meta employees knew ai answers might drive traffic away from publishers entrepreneur lawsuit',
    'AI版权',
    '500+',
    500,
    95,
    '[{"title":"Meta employees knew AI answers might drive traffic away from publishers","url":"https://www.theverge.com/ai-artificial-intelligence/1062683/meta-entrepreneur-lawsuit-unredacted-quotes","source":"The Verge","snippet":"Unredacted court filings from Entrepreneur Magazine''s lawsuit against Meta reveal internal employee discussions acknowledging that AI-generated answers could siphon web traffic away from publishers."}]',
    'The Verge',
    'published',
    'trend_20261224_1800_meta_ai_answers_publisher_traffic_lawsuit',
    '2026-12-24T18:03:00.000Z',
    '2026-12-24T18:03:00.000Z',
    '2026-12-24T18:03:00.000Z'
  ),
  (
    'tt_20261224_1800_meta_smart_glasses_netherlands_ban',
    '2026-12-24:US:meta-smart-glasses-netherlands-ban',
    'US',
    'meta-smart-glasses-netherlands-ban',
    'meta ordered to stop selling smart glasses in the netherlands court privacy ban',
    '智能眼镜',
    '500+',
    500,
    95,
    '[{"title":"Meta ordered to stop selling smart glasses in the Netherlands","url":"https://www.theverge.com/tech/1062676/meta-glasses-ban-sales-court-netherlands","source":"The Verge","snippet":"A Dutch court ordered Meta to halt sales of its smart glasses in the Netherlands, ruling that the camera-equipped wearables pose an unacceptable risk to public privacy."}]',
    'The Verge',
    'published',
    'trend_20261224_1800_meta_smart_glasses_netherlands_ban',
    '2026-12-24T18:04:00.000Z',
    '2026-12-24T18:04:00.000Z',
    '2026-12-24T18:04:00.000Z'
  ),
  (
    'tt_20261224_1800_whatsapp_quantum_resistant_encryption',
    '2026-12-24:US:whatsapp-quantum-resistant-encryption',
    'US',
    'whatsapp-quantum-resistant-encryption',
    'whatsapp rolls out quantum-resistant end-to-end encryption iphone android web',
    '后量子加密',
    '1000+',
    1000,
    97,
    '[{"title":"WhatsApp Rolls Out Quantum-Resistant Encryption","url":"https://www.macrumors.com/2026/12/24/whatsapp-rolls-out-quantum-resistant-encryption/","source":"MacRumors","snippet":"WhatsApp began rolling out quantum-resistant end-to-end encryption for one-on-one chats across iPhone, Android, and Web to protect conversations against future quantum decryption threats."}]',
    'MacRumors',
    'published',
    'trend_20261224_1800_whatsapp_quantum_resistant_encryption',
    '2026-12-24T18:05:00.000Z',
    '2026-12-24T18:05:00.000Z',
    '2026-12-24T18:05:00.000Z'
  ),
  (
    'tt_20261224_1800_walmart_apple_pay_rollout_2027',
    '2026-12-24:US:walmart-apple-pay-rollout-2027',
    'US',
    'walmart-apple-pay-rollout-2027',
    'walmart to complete apple pay google pay rollout by early 2027',
    'ApplePay',
    '1000+',
    1000,
    95,
    '[{"title":"Walmart to Complete Apple Pay Rollout by Early 2027","url":"https://www.macrumors.com/2026/12/24/walmart-apple-pay-rollout-by-early-2027/","source":"MacRumors","snippet":"After years of holding out in favor of Walmart Pay, Walmart plans to finish rolling out contactless Apple Pay and Google Pay tap-to-pay support across US stores by early 2027."}]',
    'MacRumors',
    'published',
    'trend_20261224_1800_walmart_apple_pay_rollout_2027',
    '2026-12-24T18:06:00.000Z',
    '2026-12-24T18:06:00.000Z',
    '2026-12-24T18:06:00.000Z'
  ),
  (
    'tt_20261224_1800_roblox_75m_texas_child_safety_settlement',
    '2026-12-24:US:roblox-75m-texas-child-safety-settlement',
    'US',
    'roblox-75m-texas-child-safety-settlement',
    'roblox to pay 75m to settle texas child safety lawsuit',
    'Roblox',
    '500+',
    500,
    94,
    '[{"title":"Roblox to pay $75M to settle Texas child safety lawsuit","url":"https://techcrunch.com/2026/12/24/roblox-to-pay-75m-to-settle-texas-child-safety-lawsuit/","source":"TechCrunch","snippet":"Roblox agreed to a $75 million settlement in Texas over child safety claims and committed to stricter content moderation and minor interaction safeguards."}]',
    'TechCrunch',
    'published',
    'trend_20261224_1800_roblox_75m_texas_child_safety_settlement',
    '2026-12-24T18:07:00.000Z',
    '2026-12-24T18:07:00.000Z',
    '2026-12-24T18:07:00.000Z'
  ),
  (
    'tt_20261224_1800_iphone_18_18e_minimalist_design_dummy',
    '2026-12-24:US:iphone-18-18e-minimalist-design-dummy',
    'US',
    'iphone-18-18e-minimalist-design-dummy',
    'minimalist iphone 18 and 18e designs dummy leak 9to5mac',
    'iPhone18',
    '500+',
    500,
    93,
    '[{"title":"Our best look yet at the minimalist iPhone 18 and 18e designs","url":"https://9to5mac.com/2026/12/24/our-best-look-yet-at-the-minimalist-iphone-18-and-18e-designs/","source":"9to5Mac","snippet":"New dummy units showcase minimalist hardware designs for Apple''s upcoming iPhone 18 and entry-level iPhone 18e, highlighting sharper visual differentiation across the lineup."}]',
    '9to5Mac',
    'published',
    'trend_20261224_1800_iphone_18_18e_minimalist_design_dummy',
    '2026-12-24T18:08:00.000Z',
    '2026-12-24T18:08:00.000Z',
    '2026-12-24T18:08:00.000Z'
  ),
  (
    'tt_20261224_1800_nothing_phone_4c_budget_teaser',
    '2026-12-24:US:nothing-phone-4c-budget-teaser',
    'US',
    'nothing-phone-4c-budget-teaser',
    'nothing officially teases cheaper phone 4c says it wont be for everyone',
    'NothingPhone',
    '500+',
    500,
    92,
    '[{"title":"Nothing officially teases cheaper Phone (4c), says it won''t be for everyone","url":"https://9to5google.com/2026/12/24/nothing-phone-4c-official-teaser-date/","source":"9to5Google","snippet":"Nothing teased its more affordable Phone (4c) smartphone, emphasizing opinionated minimalist hardware trade-offs and stating that the device will not be for everyone."}]',
    '9to5Google',
    'published',
    'trend_20261224_1800_nothing_phone_4c_budget_teaser',
    '2026-12-24T18:09:00.000Z',
    '2026-12-24T18:09:00.000Z',
    '2026-12-24T18:09:00.000Z'
  ),
  (
    'tt_20261224_1800_lawnchair_16_m3e_tablet_foldable',
    '2026-12-24:US:lawnchair-16-m3e-tablet-foldable',
    'US',
    'lawnchair-16-m3e-tablet-foldable',
    'lawnchair 16 open source android launcher material 3 expressive tablet foldable',
    'Android',
    '500+',
    500,
    93,
    '[{"title":"Lawnchair, the Pixel Launcher for everyone, gets major update with M3E, tablet & foldable support","url":"https://9to5google.com/2026/12/23/lawnchair-16-launcher-update/","source":"9to5Google","snippet":"Open-source Android launcher Lawnchair 16 shipped with Material 3 Expressive visual updates alongside dedicated layout and navigation support for tablets and foldables."}]',
    '9to5Google',
    'published',
    'trend_20261224_1800_lawnchair_16_m3e_tablet_foldable',
    '2026-12-24T18:10:00.000Z',
    '2026-12-24T18:10:00.000Z',
    '2026-12-24T18:10:00.000Z'
  ),
  (
    'tt_20261224_1800_singapore_megaspeed_nvidia_charges',
    '2026-12-24:US:singapore-megaspeed-nvidia-charges',
    'US',
    'singapore-megaspeed-nvidia-charges',
    'singapore plans charges against megaspeed nvidia investigation',
    'AI算力',
    '500+',
    500,
    95,
    '[{"title":"Singapore plans charges against Megaspeed","url":"https://www.engadget.com/2356265/singapore-plans-charges-against-megaspeed/","source":"Engadget","snippet":"Singapore plans to file two charges related to dealing with benefits of criminal conduct against Megaspeed, a company at the center of an NVIDIA-linked AI hardware probe."}]',
    'Engadget',
    'published',
    'trend_20261224_1800_singapore_megaspeed_nvidia_charges',
    '2026-12-24T18:11:00.000Z',
    '2026-12-24T18:11:00.000Z',
    '2026-12-24T18:11:00.000Z'
  ),
  (
    'tt_20261224_1800_samsung_mobile_chief_existing_galaxy_first',
    '2026-12-24:US:samsung-mobile-chief-existing-galaxy-first',
    'US',
    'samsung-mobile-chief-existing-galaxy-first',
    'samsung new mobile chief won-joon choi existing galaxy users first',
    '三星',
    '500+',
    500,
    92,
    '[{"title":"Samsung''s new mobile chief says he will put existing Galaxy users first","url":"https://www.engadget.com/2355975/samsung-mobile-chief-put-existing-galaxy-users-first/","source":"Engadget","snippet":"Samsung''s newly appointed mobile chief Won-Joon Choi pledged to prioritize existing Galaxy users as the company aims to revitalize upgrade enthusiasm."}]',
    'Engadget',
    'published',
    'trend_20261224_1800_samsung_mobile_chief_existing_galaxy_first',
    '2026-12-24T18:12:00.000Z',
    '2026-12-24T18:12:00.000Z',
    '2026-12-24T18:12:00.000Z'
  ),
  (
    'tt_20261224_1800_oracle_solaris_11_4_only_supported_version',
    '2026-12-24:GB:oracle-solaris-11-4-only-supported-version',
    'GB',
    'oracle-solaris-11-4-only-supported-version',
    'solaris gets closer to final sunset oracle ends support all but 11.4',
    'Solaris',
    '500+',
    500,
    94,
    '[{"title":"Solaris gets closer to a final sunset as Oracle ends support for all but one version","url":"https://www.theregister.com/os-platforms/2026/12/24/solaris-gets-closer-to-a-final-sunset-as-oracle-ends-support-for-all-but-one-version/5316873","source":"The Register","snippet":"Starting January 2027, Oracle will only continue updating Solaris 11.4 while ending support for all older releases, bringing the classic enterprise Unix platform closer to sunset."}]',
    'The Register',
    'published',
    'trend_20261224_1800_oracle_solaris_11_4_only_supported_version',
    '2026-12-24T18:13:00.000Z',
    '2026-12-24T18:13:00.000Z',
    '2026-12-24T18:13:00.000Z'
  ),
  (
    'tt_20261224_1800_microsoft_365_sign_in_loop_fix',
    '2026-12-24:GB:microsoft-365-sign-in-loop-fix',
    'GB',
    'microsoft-365-sign-in-loop-fix',
    'microsoft gives admins festive cheer office 365 sign-in loop fix',
    'Microsoft365',
    '500+',
    500,
    93,
    '[{"title":"Microsoft gives admins some festive cheer with a long-awaited Office sign-in fix","url":"https://www.theregister.com/os-platforms/2026/12/24/microsoft-gives-admins-some-festive-cheer-with-a-long-awaited-office-sign-in-fix/5318379","source":"The Register","snippet":"Microsoft resolved a week-long Microsoft 365 sign-in loop issue that repeatedly prompted enterprise users to re-authenticate across desktop and web apps."}]',
    'The Register',
    'published',
    'trend_20261224_1800_microsoft_365_sign_in_loop_fix',
    '2026-12-24T18:14:00.000Z',
    '2026-12-24T18:14:00.000Z',
    '2026-12-24T18:14:00.000Z'
  ),
  (
    'tt_20261224_1800_ceo_business_phone_sim_swap_social_engineering',
    '2026-12-24:GB:ceo-business-phone-sim-swap-social-engineering',
    'GB',
    'ceo-business-phone-sim-swap-social-engineering',
    'hacker couple stole ceo business phone number carrier social engineering sim swap',
    '网络安全',
    '500+',
    500,
    96,
    '[{"title":"Hacker couple stole CEO''s business phone number by sweet-talking the carrier''s customer service agent","url":"https://www.theregister.com/security/2026/12/24/hacker-couple-stole-ceos-business-phone-number-by-sweet-talking-the-carriers-customer-service-agent/5318323","source":"The Register","snippet":"InfoLobby''s CEO had his 2FA-linked business phone number hijacked after attackers socially engineered a telecom customer service agent who failed to verify the account PIN."}]',
    'The Register',
    'published',
    'trend_20261224_1800_ceo_business_phone_sim_swap_social_engineering',
    '2026-12-24T18:15:00.000Z',
    '2026-12-24T18:15:00.000Z',
    '2026-12-24T18:15:00.000Z'
  ),
  (
    'tt_20261224_1800_nasa_curiosity_breaks_opportunity_mars_record',
    '2026-12-24:GB:nasa-curiosity-breaks-opportunity-mars-record',
    'GB',
    'nasa-curiosity-breaks-opportunity-mars-record',
    'nasa curiosity rover breaks opportunity record longest mars surface mission',
    '航天工程',
    '500+',
    500,
    95,
    '[{"title":"Curiosity rover breaks Opportunity''s record for longest operating Mars surface mission","url":"https://www.theregister.com/science/2026/12/24/curiosity-rover-breaks-opportunitys-record-for-longest-operating-mars-surface-mission/5318410","source":"The Register","snippet":"NASA''s Curiosity rover surpassed Opportunity to become the longest-operating Mars surface mission, underscoring the resilience of spacecraft embedded engineering."}]',
    'The Register',
    'published',
    'trend_20261224_1800_nasa_curiosity_breaks_opportunity_mars_record',
    '2026-12-24T18:16:00.000Z',
    '2026-12-24T18:16:00.000Z',
    '2026-12-24T18:16:00.000Z'
  ),
  (
    'tt_20261224_1800_lg_gram_pro_core_ultra_355_ryzen_ai_450',
    '2026-12-24:JP:lg-gram-pro-core-ultra-355-ryzen-ai-450',
    'JP',
    'lg-gram-pro-core-ultra-355-ryzen-ai-450',
    'lg gram pro 16 17 inch core ultra 7 355 ryzen ai 7 450 pc watch',
    'LGgram',
    '200+',
    200,
    92,
    '[{"title":"LG、Core Ultra 7 355またはRyzen AI 7 450の軽量薄型16/17型ノートPC","url":"https://pc.watch.impress.co.jp/docs/news/2167821.html","source":"PC Watch","snippet":"LG Japan unveiled its 2027 LG gram Pro 16-inch and 17-inch ultralight laptops, offering both Intel Core Ultra 7 355 and AMD Ryzen AI 7 450 processor configurations."}]',
    'PC Watch',
    'published',
    'trend_20261224_1800_lg_gram_pro_core_ultra_355_ryzen_ai_450',
    '2026-12-24T18:17:00.000Z',
    '2026-12-24T18:17:00.000Z',
    '2026-12-24T18:17:00.000Z'
  ),
  (
    'tt_20261224_1800_nextorage_nu_semi_solid_battery_accessories',
    '2026-12-24:JP:nextorage-nu-semi-solid-battery-accessories',
    'JP',
    'nextorage-nu-semi-solid-battery-accessories',
    'nextorage nu portable monitor semi-solid battery accessories pc watch',
    '半固态电池',
    '200+',
    200,
    92,
    '[{"title":"Nextorage、モバイルモニターや半固体バッテリなどアクセサリ5製品","url":"https://pc.watch.impress.co.jp/docs/news/2167780.html","source":"PC Watch","snippet":"Nextorage introduced five new N/U-branded mobile accessories in Japan, spanning a portable monitor, high-speed USB flash drive, and safer semi-solid-state power banks."}]',
    'PC Watch',
    'published',
    'trend_20261224_1800_nextorage_nu_semi_solid_battery_accessories',
    '2026-12-24T18:18:00.000Z',
    '2026-12-24T18:18:00.000Z',
    '2026-12-24T18:18:00.000Z'
  ),
  (
    'tt_20261224_1800_aws_ssm_quick_setup_15_regions_taipei',
    '2026-12-24:TW:aws-ssm-quick-setup-15-regions-taipei',
    'TW',
    'aws-ssm-quick-setup-15-regions-taipei',
    'aws systems manager quick setup 15 new regions taipei ithome',
    'AWS',
    '500+',
    500,
    94,
    '[{"title":"AWS Systems Manager Quick Setup新增15個支援區域，臺北也入列","url":"https://www.ithome.com.tw/news/181658","source":"iThome","snippet":"AWS expanded Systems Manager Quick Setup to 15 additional regions including Taipei, enabling automated cross-account host configuration templates and continuous drift remediation."}]',
    'iThome',
    'published',
    'trend_20261224_1800_aws_ssm_quick_setup_15_regions_taipei',
    '2026-12-24T18:19:00.000Z',
    '2026-12-24T18:19:00.000Z',
    '2026-12-24T18:19:00.000Z'
  ),
  (
    'tt_20261224_1800_casio_fx_9750giii_ustm_1_98kb_ai_chat',
    '2026-12-24:HK:casio-fx-9750giii-ustm-1-98kb-ai-chat',
    'HK',
    'casio-fx-9750giii-ustm-1-98kb-ai-chat',
    'casio fx-9750giii calculator ustm-1 98kb offline ai chat unwire',
    '端侧AI',
    '500+',
    500,
    96,
    '[{"title":"Casio 計數機跑到 AI 聊天 15.5 萬參數僅 98KB","url":"https://unwire.hk/2026/12/24/casio-fx-9750giii-ustm-1-offline-ai-chat/ai/","source":"unwire.hk","snippet":"A developer ran the USTM-1 offline AI chat model on a Casio fx-9750GIII graphing calculator with just 155,472 parameters and 98.25 KiB total size including tokenizer and weights."}]',
    'unwire.hk',
    'published',
    'trend_20261224_1800_casio_fx_9750giii_ustm_1_98kb_ai_chat',
    '2026-12-24T18:20:00.000Z',
    '2026-12-24T18:20:00.000Z',
    '2026-12-24T18:20:00.000Z'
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
