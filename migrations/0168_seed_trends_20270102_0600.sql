-- Idempotent seed migration for 2027-01-02 06:00 UTC batch of 20 AI-polished Chinese trend posts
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
    'trend_20270102_0600_anthropic_claude_user_data_fraud_vendor',
    'official_trends',
    'Anthropic 承认部分 Claude 用户元数据被意外发送至第三方反欺诈厂商，AI 隐私治理再敲警钟'
      || char(10) || char(10)
      || '据 Engadget 报道，Anthropic 近期向受影响用户披露，旗下多款 Claude 应用中的部分元数据——包括聊天标题、访问页面地址以及设备地理位置等信息——在未经预期隔离的情况下被“意外”传输至一家第三方反欺诈检测供应商。尽管官方强调事件源于技术配置疏漏并已紧急修复，但此事仍引发社区对大模型应用数据流向透明度的广泛关注。'
      || char(10) || char(10)
      || '深度观察：这起事件精准暴露了当代 AI 应用在“业务安全风控”与“用户隐私最小化”之间的工程灰色地带。为了拦截批量注册、羊毛党与自动化 API 滥用，许多前端与客户端团队会直接集成成熟的第三方反欺诈遥测 SDK，而这类 SDK 默认采集的上下文往往包含完整 URL、页面标题甚至 DOM 语义线索——在传统电商站点里这些字段相对中性，但在 AI 对话产品中，聊天标题和路由参数本身就高度浓缩了用户的商业机密、代码路径或个人敏感诉求。更稳健的工程实践应当在客户端与网关层强制推行字段白名单（Allowlist）和确定性哈希脱敏，严禁将业务语义字段暴露给第三方风控 SDK，并在 CI/CD 管线中引入出站流量契约审计，把“意外泄露”拦在发版之前。'
      || char(10) || char(10)
      || '讨论引导：在日常使用 Claude 或其他 AI 助手处理敏感工作内容时，你更在意“聊天正文不用于训练”，还是同样警惕标题、设备与访问行为等元数据被第三方 SDK 采集？'
      || char(10) || char(10)
      || '#Anthropic #Claude #数据泄露 #隐私保护'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Engadget: https://www.engadget.com/2361715/anthropic-claude-user-data-unintentionally-sent-to-a-fraud-detection-vendor/',
    'https://www.engadget.com/img/gallery/anthropic-says-some-user-data-was-unintentionally-sent-to-a-fraud-detection-vendor/l-intro-1798828277.jpg',
    '[{"url":"https://www.engadget.com/img/gallery/anthropic-says-some-user-data-was-unintentionally-sent-to-a-fraud-detection-vendor/l-intro-1798828277.jpg","alt":"Anthropic 披露部分 Claude 用户元数据被意外发送至第三方反欺诈厂商新闻配图"}]',
    '["Anthropic","Claude","数据泄露","隐私保护"]',
    'zh',
    0,
    0,
    '2027-01-02T06:01:00.000Z',
    '2027-01-02T06:01:00.000Z'
  ),
  (
    'trend_20270102_0600_plaud_data_breach_recordings_ai_transcripts',
    'official_trends',
    'AI 录音硬件厂商 Plaud 披露安全事件，用户云端录音、转录文本与 AI 摘要遭未授权访问'
      || char(10) || char(10)
      || '据 9to5Google 报道，主打随身会议与通话记录的 AI 录音硬件厂商 Plaud 向订阅用户发布安全通告，承认一起网络安全事件导致部分用户的原始音频录音、转写文字以及 AI 生成的会议摘要遭到未授权访问。鉴于该类设备常被用于高管会议、法务沟通与个人私密备忘，事件迅速在科技与安全社区引发热议。'
      || char(10) || char(10)
      || '深度观察：随身 AI 硬件的本质是把原本转瞬即逝的物理世界声音与画面持续数字化、结构化并上传云端，这使其成为极具吸引力的“高密度数据蜜罐”。当前绝大多数消费级 AI 录音设备为了兼顾多端同步、长音频高精度转写与云端大模型摘要，普遍采用“传输加密 + 服务端明文/托管密钥存储”的架构，缺乏真正的端到端加密（E2EE），一旦云端对象存储或鉴权微服务出现漏洞，原始语音与提炼后的核心议题就会一次性裸奔。随着端侧 NPU 算力与轻量化语音识别模型日趋成熟，下一代随身 AI 硬件必须在“本地离线转写 + 用户自持密钥加密归档 + 可选阅后即焚云端推理”上交出硬核答卷，才能赢回企业与专业用户的信任。'
      || char(10) || char(10)
      || '讨论引导：你会把 AI 录音笔或智能穿戴设备带进高保密级别的业务会议吗？如果厂商提供“纯本地端侧转写但摘要质量略降”的选项，你会优先选择隐私还是效果？'
      || char(10) || char(10)
      || '#AI硬件 #数据泄露 #网络安全 #隐私保护'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- 9to5Google: https://9to5google.com/2027/01/01/plaud-says-data-breach-compromised-user-recordings-and-ai-transcripts/',
    'https://9to5google.com/wp-content/uploads/sites/4/2025/06/Desk-Roundup-2025-Plaud-Note-2.jpg?quality=82&strip=all&resize=1200,628',
    '[{"url":"https://9to5google.com/wp-content/uploads/sites/4/2025/06/Desk-Roundup-2025-Plaud-Note-2.jpg?quality=82&strip=all&resize=1200,628","alt":"Plaud Note 随身 AI 录音硬件桌面产品特写配图"}]',
    '["AI硬件","数据泄露","网络安全","隐私保护"]',
    'zh',
    0,
    0,
    '2027-01-02T06:02:00.000Z',
    '2027-01-02T06:02:00.000Z'
  ),
  (
    'trend_20270102_0600_adam_back_bitcoin_post_quantum_two_stage_signature',
    'official_trends',
    'Blockstream CEO Adam Back 回应美国加密迁移劝告，提议比特币长期保管采用抗量子两段式签名'
      || char(10) || char(10)
      || '据日本媒体 CoinPost 报道，面对 NSA 与 NIST 等美国机构近期加速推进后量子密码（PQC）迁移时间表的声明，密码学先驱、Blockstream CEO Adam Back 提出了一种面向比特币长期冷存储的“两段式签名”过渡思路：在沿用并强化现有椭圆曲线签名体系的同时，通过扩展路径提前预留抗量子签名验证能力，为持币者构建平滑演进的防御缓冲区。'
      || char(10) || char(10)
      || '深度观察：比特币网络面对量子计算威胁的核心矛盾，并不在于当下是否已有能破解 secp256k1 的容错量子计算机，而在于去中心化协议的“软分叉共识周期”极其漫长，且链上存在大量已暴露公钥的早期休眠地址。一旦未来量子算力出现非线性跃迁，临时仓促升级必然引发社区分裂与资产安全恐慌。然而，抗量子签名算法（如基于哈希或格密码的方案）普遍存在签名体积膨胀数倍乃至数十倍的工程硬伤，直接照搬会剧烈挤压区块容量并推高节点验证与带宽成本。采用渐进式两段签名或混合提交（Commit-Reveal）路径，既能在不破坏现有区块空间经济性的前提下为冷钱包提供额外保险，也把“何时强制淘汰旧输出类型”的治理难题争取到了更充裕的工程验证窗口。'
      || char(10) || char(10)
      || '讨论引导：面对后量子密码迁移这一长期命题，你认为比特币社区应该尽早通过软分叉引入抗量子签名选项，还是等量子计算硬件突破更明确后再行动？'
      || char(10) || char(10)
      || '#比特币 #后量子密码 #密码学 #加密货币'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- CoinPost: https://coinpost.jp/?p=754082',
    'https://coinpost.jp/wp-content/uploads/2026/12/last-bitcoin-1.jpg',
    '[{"url":"https://coinpost.jp/wp-content/uploads/2026/12/last-bitcoin-1.jpg","alt":"比特币后量子抗量子两段式签名与长期冷存储安全概念配图"}]',
    '["比特币","后量子密码","密码学","加密货币"]',
    'zh',
    0,
    0,
    '2027-01-02T06:03:00.000Z',
    '2027-01-02T06:03:00.000Z'
  ),
  (
    'trend_20270102_0600_uk_swindon_hospital_bath_clinic_cyber_incident',
    'official_trends',
    '英国 Swindon 医院与 Bath 诊所遭遇网络安全事件，医疗关键基础设施防护韧性再受考验'
      || char(10) || char(10)
      || '据英国 BBC 报道，位于英格兰的 Swindon 医院与 Bath 诊所近日遭到网络安全事件波及。院方在第一时间启动应急安全响应机制并联合网络安全专家开展系统隔离与溯源排查，同时尽力维持急诊与常规门诊的临床诊疗秩序，但部分数字化挂号与病历流转环节仍面临降级运行压力。'
      || char(10) || char(10)
      || '深度观察：医疗卫生体系一直是全球勒索软件与供应链攻击的“重灾区”，其背后有着深刻的历史架构成因。一方面，医院内网同时运行着海量无法轻易停机打补丁的影像设备（CT/MRI 工作站）、检验科仪器与老旧版医院信息系统（HIS/EMR），这些终端往往生命周期长达十年以上，极难直接套用互联网公司的现代 EDR 策略；另一方面，临床诊疗对“零停机”的刚性要求迫使运维团队在安全隔离与业务可用性之间如履薄冰。真正提升医疗关键基础设施韧性的关键，在于将不可更新的老旧医疗设备划入严格的零信任微隔离 VLAN、对核心病历库实施物理不可变（Immutable）离线快照，并常态化演练“全院断网纸质降级接诊”的业务连续性预案。'
      || char(10) || char(10)
      || '讨论引导：在医院、电网、交通等不能轻易停机的关键基础设施领域，你认为最紧迫的安全投入应该是淘汰老旧终端、建设零信任内网分段，还是强化离线灾备演练？'
      || char(10) || char(10)
      || '#网络安全 #基础设施 #应急响应 #公共安全'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- BBC: https://www.bbc.co.uk/news/articles/c6rmm38eek9wo',
    'https://ichef.bbci.co.uk/ace/branded_news/1200/cpsprodpb/ff86/live/1a92b9b0-052c-11f2-99bc-6bc8f8b395ce.png',
    '[{"url":"https://ichef.bbci.co.uk/ace/branded_news/1200/cpsprodpb/ff86/live/1a92b9b0-052c-11f2-99bc-6bc8f8b395ce.png","alt":"英国 Swindon 医院与 Bath 诊所遭遇网络安全事件 BBC 新闻报道配图"}]',
    '["网络安全","基础设施","应急响应","公共安全"]',
    'zh',
    0,
    0,
    '2027-01-02T06:04:00.000Z',
    '2027-01-02T06:04:00.000Z'
  ),
  (
    'trend_20270102_0600_google_pixel_11_pro_hilight_launch_potential',
    'official_trends',
    '谷歌 Pixel 11 Pro 的 HiLight 呼吸通知灯首发口碑翻车，硬件交互潜力为何未能释放'
      || char(10) || char(10)
      || '据 9to5Google 深度复盘，谷歌在 Pixel 11 Pro 系列上高调引入的 HiLight 硬件呼吸通知灯功能在首发阶段并未赢得预期口碑。不少用户吐槽其首发支持的系统场景过于局限、自定义规则匮乏，导致这一本应带来“低打扰优雅提醒”的硬件微创新显得鸡肋，但评测仍认为该功能在后续系统更新中具备可观的交互演进潜力。'
      || char(10) || char(10)
      || '深度观察：回顾智能手机过去十年的硬件微创新史——从机身副屏、压感边框到背部灯带——绝大多数设计并不是输在硬件工业美学上，而是折戟于“首发软件闭环残缺”与“第三方 API 长期封闭”。用户把手机反扣在桌面时，真正需要的不是千篇一律的闪灯，而是能按联系人重要程度、外卖/打车实时进度、专注模式倒计时或 AI 代理任务完成状态映射出直观的光效语义。如果平台方只把硬件灯效当成发布会上的差异化卖点，而没有同步提供类似 Live Activities 的标准化系统通知通道与开发者 SDK，再精致的硬件模组也会在尝鲜期过后迅速沦为关掉省电的“装饰件”。'
      || char(10) || char(10)
      || '讨论引导：对于手机背部呼吸灯、灵动岛或机身自定义快捷键这类硬件微交互，你平时真的会高频用起来吗？最希望它能接入哪些实用场景？'
      || char(10) || char(10)
      || '#Google #智能手机 #产品设计 #消费数码'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- 9to5Google: https://9to5google.com/2027/01/01/pixel-hilight-potential/',
    'https://9to5google.com/wp-content/uploads/sites/4/2026/08/Pixel-11-Pro-Hilight-Phone-Call.jpg?quality=82&strip=all&resize=1200,628',
    '[{"url":"https://9to5google.com/wp-content/uploads/sites/4/2026/08/Pixel-11-Pro-Hilight-Phone-Call.jpg?quality=82&strip=all&resize=1200,628","alt":"谷歌 Pixel 11 Pro 来电时背部 HiLight 呼吸通知灯亮起效果特写配图"}]',
    '["Google","智能手机","产品设计","消费数码"]',
    'zh',
    0,
    0,
    '2027-01-02T06:05:00.000Z',
    '2027-01-02T06:05:00.000Z'
  ),
  (
    'trend_20270102_0600_hong_kong_octopus_old_cards_2027_replacement',
    'official_trends',
    '香港八达通旧版实体卡 2027 年起分批失效，逾期未换将收行政费并加速推进数字化换卡'
      || char(10) || char(10)
      || '据香港01报道，香港八达通公司宣布多批次旧款实体卡将于 2027 年陆续到期失效，引发香港地区搜索热度飙升。官方提醒持卡市民尽早通过服务站或手机应用免费更换新版实体卡，或直接将余额与交通津贴记录迁移至手机八达通；若逾期未在宽限期内办理更换，后续将按规定扣除行政费用。'
      || char(10) || char(10)
      || '深度观察：作为全球最具代表性的城市级非接触式小额支付基础设施之一，八达通的大规模旧卡退市并非简单的“卡片到期”，而是一场横跨千万级存量用户的底层密码学与硬件代际迁移工程。早期发行的第一代 NFC 芯片在加密算法强度、防克隆能力以及与现代手机虚拟钱包（Apple Pay、Google Wallet 等）的双向协议互通上已逐渐触及安全与算力天花板。要在不中断每日数百万次地铁闸机、巴士与零售终端离线毫秒级扣款的前提下完成全城换卡，运营商必须长期并行维护新旧两套密钥体系，并借助阶梯式行政费与手机端一键迁移激励，把长尾存量卡片平稳收口到更安全、可远程升级的数字化载体上。'
      || char(10) || char(10)
      || '讨论引导：在日常通勤和小额支付中，你已经完全切换到手机 NFC 交通卡/移动支付，还是依然习惯随身保留一张不依赖电量的实体交通卡？'
      || char(10) || char(10)
      || '#金融科技 #数字化转型 #基础设施 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- 香港01: https://www.hk01.com/%E6%95%B8%E7%A2%BC%E7%94%9F%E6%B4%BB/60427802/%E5%85%AB%E9%81%94%E9%80%9A%E8%88%8A%E5%8D%A12027%E5%8D%B3%E5%B0%87%E5%A4%B1%E6%95%88%E5%BF%AB%E6%8F%9B-%E5%88%B0%E6%9C%9F%E4%B8%8D%E6%8F%9B%E5%B0%87%E4%BB%98%E8%A1%8C%E6%94%BF%E8%B2%BB-%E5%85%8D%E8%B2%BB%E6%8F%9B%E5%8D%A1%E6%94%BB%E7%95%A5',
    'https://cdn.hk01.com/di/media/images/dw/20261231/1215346081798295552016349.jpeg/DOmFpzS8Fuwux4zkilqY_AIeOS6SGLK8s78yr7O_Mq8',
    '[{"url":"https://cdn.hk01.com/di/media/images/dw/20261231/1215346081798295552016349.jpeg/DOmFpzS8Fuwux4zkilqY_AIeOS6SGLK8s78yr7O_Mq8","alt":"香港八达通旧版实体卡 2027 年分批失效及免费换卡提醒配图"}]',
    '["金融科技","数字化转型","基础设施","行业观察"]',
    'zh',
    0,
    0,
    '2027-01-02T06:06:00.000Z',
    '2027-01-02T06:06:00.000Z'
  ),
  (
    'trend_20270102_0600_google_raises_pixel_11_prices_up_to_350',
    'official_trends',
    '谷歌上调 Pixel 11 全系售价最高达 350 美元，旗舰手机定价策略承压'
      || char(10) || char(10)
      || '据 The Verge 报道，谷歌近期正式对 Pixel 11 全系产品实施价格上调，其中部分高配与大存储版本涨幅高达 350 美元。在消费者普遍对手机换机支出愈发敏感的当下，这一罕见的发售期后大幅调价迅速引发科技圈与潜在买家的激烈讨论。'
      || char(10) || char(10)
      || '深度观察：Pixel 11 全系提价的背后，是 2026—2027 年消费电子硬件 BOM 成本结构剧变的集中缩影。一方面，AI 数据中心对高带宽内存（HBM）与先进制程晶圆的疯狂虹吸，直接挤压了上游原厂面向移动端 LPDDR5X/UFS 存储与旗舰 SoC 的产能配额，推高了大内存版本的物料采购价；另一方面，关税波动与端侧多模态 AI 强依赖大容量 RAM 常驻权重，使得过去靠“128GB/256GB 起步低价走量、高配赚溢价”的定价模型难以为继。当旗舰手机普遍迈向更高价格带时，厂商若不能在端侧 AI 实用性、长期系统维护与二手残值上给出硬核支撑，只会进一步拉长大众用户的换机周期。'
      || char(10) || char(10)
      || '讨论引导：面对旗舰手机动辄涨价数百美元的趋势，你下一部手机会选择继续买单顶级旗舰、转向次旗舰/上代清仓机型，还是把手里的旧机再战两年？'
      || char(10) || char(10)
      || '#Google #智能手机 #消费电子 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- The Verge: https://www.theverge.com/tech/1063999/google-pixel-11-price-hike',
    'https://platform.theverge.com/wp-content/uploads/sites/2/2026/08/Google-Pixel-11-Pro-review-photos-5.jpg?quality=90&strip=all&crop=0%2C10.731298651824%2C100%2C78.537402696352&w=1200',
    '[{"url":"https://platform.theverge.com/wp-content/uploads/sites/2/2026/08/Google-Pixel-11-Pro-review-photos-5.jpg?quality=90&strip=all&crop=0%2C10.731298651824%2C100%2C78.537402696352&w=1200","alt":"谷歌 Pixel 11 Pro 旗舰智能手机实拍评测配图"}]',
    '["Google","智能手机","消费电子","行业观察"]',
    'zh',
    0,
    0,
    '2027-01-02T06:07:00.000Z',
    '2027-01-02T06:07:00.000Z'
  ),
  (
    'trend_20270102_0600_snap_350m_settlement_teen_safety_protections',
    'official_trends',
    'Snap 达成 3.5 亿美元和解协议并升级青少年防侵害机制，社交平台合规门槛再提高'
      || char(10) || char(10)
      || '据 Engadget 报道，美国北卡罗来纳州总检察长办公室披露了 Snap 近期达成的 3.5 亿美元和解协议关键细节。除巨额赔付外，协议明确要求平台面向未成年用户全面强化反网络诱骗防护，包括收紧陌生人主动触达路径、升级默认隐私设置以及提供更细粒度的家长监督与风险预警工具。'
      || char(10) || char(10)
      || '深度观察：近年来欧美多地针对社交平台的青少年保护诉讼与立法，正在把“安全设计（Safety by Design）”从公关口号变成具有强制约束力的产品与算法指标。对于以阅后即焚、私密即时通讯为核心卖点的社交产品而言，如何在“端到端隐私保护”与“精准拦截恶意成年人跨龄诱骗”之间取得技术平衡是一道极难的工程题。业内正加速从单纯的内容关键词事后审核，转向基于元数据的关系图谱异常检测（例如识别高频向无共同好友的未成年账号发送好友请求的行为模式）以及端侧轻量化风险分类提示，在不破坏正常隐私通信的前提下前置阻断高危接触链路。'
      || char(10) || char(10)
      || '讨论引导：对于社交平台保护未成年人，你认为最有效的抓手是更严格的实名/年龄核验、限制陌生人私信与推荐机制，还是把主导权交回家长管控工具？'
      || char(10) || char(10)
      || '#隐私保护 #内容生态 #AI治理 #数据安全'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Engadget: https://www.engadget.com/2361769/snaps-350-million-settlement-includes-increased-protections-from-online-predators/',
    'https://www.engadget.com/img/gallery/snaps-recent-350-million-settlement-includes-increased-protections-from-online-predators/l-intro-1798838986.jpg',
    '[{"url":"https://www.engadget.com/img/gallery/snaps-recent-350-million-settlement-includes-increased-protections-from-online-predators/l-intro-1798838986.jpg","alt":"Snap 达成 3.5 亿美元和解协议并升级青少年防侵害机制新闻配图"}]',
    '["隐私保护","内容生态","AI治理","数据安全"]',
    'zh',
    0,
    0,
    '2027-01-02T06:08:00.000Z',
    '2027-01-02T06:08:00.000Z'
  ),
  (
    'trend_20270102_0600_apple_threat_landscape_review_december',
    'official_trends',
    '苹果生态 12 月安全威胁全景复盘：恶意软件伪装与企业终端合规风险持续演进'
      || char(10) || char(10)
      || '据 9to5Mac Security Bite 栏目最新复盘报道，12 月份针对苹果 macOS 与 iOS 生态的安全威胁态势依然活跃。报告系统梳理了当月多起高危系统漏洞修复、伪装成常见工具软件的 macOS 信息窃取木马变种，以及企业在大规模混合办公场景下面临的苹果终端统一管理（MDM）与证书合规挑战。'
      || char(10) || char(10)
      || '深度观察：“Mac 不会中病毒”早已是十年前的过时迷思。随着苹果设备在研发、高管与创意岗位中的企业渗透率不断攀升，攻击者的投入产出比模型也随之转移——如今针对 macOS 的恶意软件往往绕过传统系统漏洞，转而利用钓鱼广告、伪造开发工具安装包与社交工程诱导用户手动绕过 Gatekeeper，直接窃取浏览器 Cookie、钥匙串凭证与加密货币钱包文件。对企业安全运维（SecOps）团队而言，单纯依赖系统自带的 XProtect 已远远不够，必须借助声明式设备管理（DDM）强制执行操作系统补丁基线、将设备健康状态与零信任身份网关（IdP）动态联动，才能把个人终端风险挡在企业核心代码库与云控制台之外。'
      || char(10) || char(10)
      || '讨论引导：在日常使用 Mac 或 iPhone 办公时，你是否遇到过伪装度极高的恶意下载链接或钓鱼弹窗？你所在团队对苹果终端的安全管控做得如何？'
      || char(10) || char(10)
      || '#苹果 #网络安全 #企业运维 #零信任'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- 9to5Mac: https://9to5mac.com/2027/01/01/security-bite-apple-threat-landscape-review-december/',
    'https://9to5mac.com/wp-content/uploads/sites/6/2026/07/sb-lg-27-dark.webp?resize=1200,628',
    '[{"url":"https://9to5mac.com/wp-content/uploads/sites/6/2026/07/sb-lg-27-dark.webp?resize=1200,628","alt":"9to5Mac Security Bite 苹果生态 12 月安全威胁全景复盘专题配图"}]',
    '["苹果","网络安全","企业运维","零信任"]',
    'zh',
    0,
    0,
    '2027-01-02T06:09:00.000Z',
    '2027-01-02T06:09:00.000Z'
  ),
  (
    'trend_20270102_0600_ces_2027_tvs_announced_micro_rgb_push',
    'official_trends',
    'CES 2027 电视新品抢先看：主流显示厂商全面加码 Micro RGB 技术路线'
      || char(10) || char(10)
      || '据 Engadget 汇总报道，随着 CES 2027 开幕临近，多家全球头部显示与电视厂商陆续提前揭晓年度旗舰阵容。与往年单纯比拼 Mini LED 分区数量或 OLED 峰值亮度不同，今年各大品牌不约而同地将技术重心押注在 Micro RGB 新型背光与显示架构上，力图在超高色域纯度、亮度上限与大尺寸量产成本之间找到新的突破口。'
      || char(10) || char(10)
      || '深度观察：过去数年客厅大屏一直处于 OLED 与 Mini LED 双雄缠斗的格局——OLED 拥有像素级控光与极致黑场，但大尺寸成本高企且长时静态画面仍有寿命焦虑；Mini LED 亮度与性价比占优，却受限于蓝光/白光背光叠加量子点滤光的串色与光晕瓶颈。Micro RGB 通过直接采用微米级红绿蓝三原色独立发光芯片作为背光矩阵，省去了传统色转换层的光效折损，在 Rec.2020 色域覆盖和暗场光晕抑制上实现了显著跃升。不过，从展台样机走向规模化客厅普及，厂商仍需攻克海量微米 LED 的巨量转移良率、三色芯片老化一致性校准以及实时多通道驱动 IC 的散热与功耗控制难题。'
      || char(10) || char(10)
      || '讨论引导：如果今年有计划升级客厅大屏电视，你会优先选择已经成熟降价的 OLED/Mini LED，还是愿意等待观望 Micro RGB 等新一代显示技术落地？'
      || char(10) || char(10)
      || '#消费电子 #硬科技 #消费数码 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Engadget: https://www.engadget.com/2360609/the-tvs-from-ces-2027-that-have-been-announced/',
    'https://www.engadget.com/img/gallery/the-tvs-from-ces-2027-that-have-been-announced-so-far/l-intro-1798671080.jpg',
    '[{"url":"https://www.engadget.com/img/gallery/the-tvs-from-ces-2027-that-have-been-announced-so-far/l-intro-1798671080.jpg","alt":"CES 2027 主流显示厂商提前发布的 Micro RGB 旗舰电视新品汇总配图"}]',
    '["消费电子","硬科技","消费数码","行业观察"]',
    'zh',
    0,
    0,
    '2027-01-02T06:10:00.000Z',
    '2027-01-02T06:10:00.000Z'
  ),
  (
    'trend_20270102_0600_social_media_next_evolution_user_controlled_algorithms',
    'official_trends',
    '社交媒体的下一阶段演进：用户如何通过可定制算法夺回信息流控制权'
      || char(10) || char(10)
      || '据 TechCrunch 专栏分析，随着用户对“黑盒推荐算法”制造的情绪极化、低质 AI 垃圾内容泛滥以及注意力劫持日益倦怠，社交媒体正迈向以“用户可控算法”为核心的新阶段。越来越多社区开始提供自定义 Feed 订阅、透明排序滑块乃至开放第三方排序器市场，试图将信息流的筛选主权重新交还给用户。'
      || char(10) || char(10)
      || '深度观察：把推荐系统从“平台单一黑盒”拆解为“可插拔排序协议（如 AT Protocol 的 Feed Generator 模式）”，在架构和商业层面都带来了耐人寻味的张力。工程上，允许第三方开发者实时消费全网 Firehose 事件流并构建垂直领域的语义索引与重排服务，意味着算力、存储和反垃圾识别成本将从单一巨头分散到社区生态中，如何通过轻量化向量检索与按需计算控制中小开发者的运维账单成为关键；商业上，传统信息流广告高度依赖平台对“停留时长”的绝对掌控，一旦用户普遍切换到无噪声、高信息密度的自定义时间线，社交产品的变现范式也势必从“纯粹收割注意力”转向订阅制、创作者分润或高意图垂直服务。'
      || char(10) || char(10)
      || '讨论引导：刷技术社区或社交媒体时，你更喜欢完全按时间倒序的“关注流”，还是希望平台开放透明的自定义算法开关，让你自己决定少看什么、多看什么？'
      || char(10) || char(10)
      || '#内容生态 #产品设计 #AI治理 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- TechCrunch: https://techcrunch.com/2027/01/01/social-medias-next-evolution-user-controlled-algorithms/',
    'https://techcrunch.com/wp-content/uploads/2024/06/social-media-icons.jpg?resize=1200,798',
    '[{"url":"https://techcrunch.com/wp-content/uploads/2024/06/social-media-icons.jpg?resize=1200,798","alt":"社交媒体下一阶段演进与用户可控推荐算法概念配图"}]',
    '["内容生态","产品设计","AI治理","行业观察"]',
    'zh',
    0,
    0,
    '2027-01-02T06:11:00.000Z',
    '2027-01-02T06:11:00.000Z'
  ),
  (
    'trend_20270102_0600_samsung_galaxy_s27_mid_february_launch_leak',
    'official_trends',
    '三星 Galaxy S27 系列发布时间曝光，传闻定档 2 月中旬领跑 2027 旗舰周期'
      || char(10) || char(10)
      || '据 9to5Google 援引供应链与爆料消息报道，三星有望于 2027 年 2 月中旬举行年度首场 Galaxy Unpacked 发布会，正式揭晓 Galaxy S27 系列旗舰智能手机。相较以往 1 月下旬的节奏略有微调，这一档期紧接 CES 2027 消费电子热潮并抢在 MWC 巴塞罗那展前卡位，正式拉开 2027 年全球安卓旗舰大战序幕。'
      || char(10) || char(10)
      || '深度观察：步入 2027 年，顶级安卓旗舰的竞争焦点已彻底从“单核跑分和参数表内卷”转向“端侧多模态 AI 持续推理能效”与“热设计功耗（TDP）极限压榨”。随着新一代 2nm 级移动 SoC 步入量产验证期，晶圆代工良率与内存带宽成本直接决定了各家旗舰能否在离线状态下流畅运行本地视觉理解与跨应用代理任务。对于三星而言，Galaxy S27 系列不仅要在芯片双平台策略、硅碳负极高密度电池与超薄均热板（VC）散热堆叠上给出诚意，更需要在系统层把 Galaxy AI 从“零散的修图与翻译按钮”升级为真正低延迟、可跨 App 协同的日常生产力中枢。'
      || char(10) || char(10)
      || '讨论引导：对于即将登场的 2027 年新一代安卓旗舰手机，你最期待看到哪一项实质性突破——是更大容量的电池续航、更强的端侧离线 AI，还是机身轻薄与影像均衡？'
      || char(10) || char(10)
      || '#三星 #智能手机 #消费电子 #消费数码'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- 9to5Google: https://9to5google.com/2026/12/30/samsungs-galaxy-s27-launch-could-be-set-for-mid-february-leak-suggests/',
    'https://9to5google.com/wp-content/uploads/sites/4/2026/08/galaxy-s27-pro-leak-onl-1.webp?resize=1200,628',
    '[{"url":"https://9to5google.com/wp-content/uploads/sites/4/2026/08/galaxy-s27-pro-leak-onl-1.webp?resize=1200,628","alt":"三星 Galaxy S27 系列旗舰智能手机外观爆料渲染配图"}]',
    '["三星","智能手机","消费电子","消费数码"]',
    'zh',
    0,
    0,
    '2027-01-02T06:12:00.000Z',
    '2027-01-02T06:12:00.000Z'
  ),
  (
    'trend_20270102_0600_motorola_razr_flex_qi2_charging_placement_leak',
    'official_trends',
    '摩托罗拉大折叠 Razr Flex 保护壳谍照流出，奇特 Qi2 无线充线圈布局引热议'
      || char(10) || char(10)
      || '据 9to5Google 报道，瞄准 Galaxy Z Fold 8 与折叠屏 iPhone 细分市场的摩托罗拉书本式大折叠新机 Razr Flex 近期流出多组配件保护壳谍照。其中最引人注目的细节在于其背部 Qi2 磁吸无线充电环的排布位置颇为反常规，迅速在硬件爱好者社区引发关于大折叠内部结构与磁吸配件兼容性的热议。'
      || char(10) || char(10)
      || '深度观察：将完整的原生 Qi2 磁吸阵列塞进一部展开厚度仅 4—5 毫米的大折叠手机，堪称消费电子结构工程里的“极限华容道”。相比直板机，大折叠内部不仅被精密水滴铰链和跨屏排线一分为二，还要同时容纳双电芯高密度电池、大底潜望影像 Deco 以及散热均热层；一旦磁吸铁环与大尺寸镜头模组距离过近，不仅会导致磁吸充电宝、车载支架发生物理顶撞，还可能干扰光学防抖（OIS）音圈马达甚至手写笔电磁感应层的精度。配件壳上看似“奇特”的偏置线圈布局，恰恰折射出硬件团队在磁屏蔽隔离、热流路径与工业重心平衡之间做出的精密妥协。'
      || char(10) || char(10)
      || '讨论引导：选购折叠屏或直板旗舰时，原生支持 Qi2 磁吸无线充电（兼容 MagSafe 生态配件）对你来说是刚需加分项，还是可有可无的配置？'
      || char(10) || char(10)
      || '#智能手机 #消费电子 #产品设计 #硬科技'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- 9to5Google: https://9to5google.com/2026/12/30/motorola-razr-flex-cases-qi2-leak/',
    'https://9to5google.com/wp-content/uploads/sites/4/2026/12/Motorola-Razr-Flex-accessories-11.jpg?quality=82&strip=all&resize=1200,628',
    '[{"url":"https://9to5google.com/wp-content/uploads/sites/4/2026/12/Motorola-Razr-Flex-accessories-11.jpg?quality=82&strip=all&resize=1200,628","alt":"摩托罗拉大折叠手机 Razr Flex 保护壳及 Qi2 磁吸线圈布局曝光图"}]',
    '["智能手机","消费电子","产品设计","硬科技"]',
    'zh',
    0,
    0,
    '2027-01-02T06:13:00.000Z',
    '2027-01-02T06:13:00.000Z'
  ),
  (
    'trend_20270102_0600_honor_800_magic_v7_wide_body_200mp_leak',
    'official_trends',
    '荣耀 800 与 Magic V7 渲染图曝光：宽屏机身搭配三颗 2 亿像素影像方案抢滩 2027 初'
      || char(10) || char(10)
      || '据 9to5Google 报道，最新流出的外观渲染图与规格爆料显示，荣耀计划于 2027 年初推出 Magic V7 折叠屏旗舰以及荣耀 800 系列新机。两款产品在形态上均采用更宽阔的机身宽高比设计，并传闻在影像系统上激进地引入三颗 2 亿像素传感器组合，试图在 2027 上半年旗舰竞争中建立鲜明辨识度。'
      || char(10) || char(10)
      || '深度观察：大折叠手机的屏幕比例演进，本质上是在“合盖单手打字舒适度”与“展开双应用平行分屏效率”之间反复校准黄金分割点。更宽的机身比例能显著改善外屏输入法误触与短视频裁切问题，展开后也更贴近小型平板的文档阅读与多任务分栏比例，同时为内部横向排布更大面积的电池和潜望长焦模组释放了宝贵空间。不过，多颗 2 亿像素传感器齐发对移动端影像管线提出了严峻的工程考验：超高像素 RAW 数据的瞬间吞吐极其吃 ISP 带宽与内存缓存，若不能在像素多合一（Pixel Binning）策略、端侧多帧降噪调度与快门零延迟（ZSL）之间做好功耗平衡，纸面高像素很容易在连拍发热与暗光成片速度上大打折扣。'
      || char(10) || char(10)
      || '讨论引导：在大折叠手机的机身比例选择上，你更偏爱像常规直板机一样修长趁手的外屏，还是更宽阔、展开后更接近迷你平板的宽屏形态？'
      || char(10) || char(10)
      || '#智能手机 #消费电子 #消费数码 #硬科技'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- 9to5Google: https://9to5google.com/2026/12/30/the-honor-800-and-honor-magic-v7-leak-and-both-are-looking-nice-and-wide/',
    'https://9to5google.com/wp-content/uploads/sites/4/2026/12/honor-magic-v6-space-wallpaper.jpg?quality=82&strip=all&resize=1200,628',
    '[{"url":"https://9to5google.com/wp-content/uploads/sites/4/2026/12/honor-magic-v6-space-wallpaper.jpg?quality=82&strip=all&resize=1200,628","alt":"荣耀折叠屏旗舰系列宽屏机身形态与系统界面展示配图"}]',
    '["智能手机","消费电子","消费数码","硬科技"]',
    'zh',
    0,
    0,
    '2027-01-02T06:14:00.000Z',
    '2027-01-02T06:14:00.000Z'
  ),
  (
    'trend_20270102_0600_aqara_smart_lights_matter_thread_adaptive_lighting',
    'official_trends',
    'Aqara 推出六款室内外智能灯具，全面支持 Matter over Thread 与苹果自适应照明'
      || char(10) || char(10)
      || '据 9to5Mac HomeKit Weekly 栏目报道，智能家居品牌 Aqara 一次性推出涵盖落地灯、氛围灯带、E12 烛泡与户外常驻装饰灯在内的六款全新智能照明产品。这批新品原生搭载 Matter over Thread 协议，并全面支持 Apple Home 自适应照明（Adaptive Lighting），能够依据日出日落节律自动平滑调节色温。'
      || char(10) || char(10)
      || '深度观察：全屋智能照明一直是检验智能家居底层通信协议成色的“终极试金石”——一个普通家庭动辄部署数十盏灯具，传统 Wi-Fi 方案极易拖垮家用路由器连接数并导致断网瘫痪，而私有 Zigbee 协议虽稳定却强绑定单一品牌网关，跨生态迁移成本高昂。Matter over Thread 的成熟正在从根本上改写这一局面：每一盏常电智能灯具天然充当 Thread 低功耗网状网络（Mesh）的路由中继节点，灯装得越多，全屋信号反而越稳固且具备自愈能力；叠加 Matter 标准的本地局域网直连特性，用户即使外网中断也能实现毫秒级多灯同步开关与色温渐变，真正迈向“去单点网关、去云端依赖”的跨生态本地化智能体验。'
      || char(10) || char(10)
      || '讨论引导：在搭建家庭智能灯光和传感器时，你现在会优先挑选原生支持 Matter over Thread 的跨生态设备，还是继续深耕米家、HomeKit 或 Home Assistant 等既有体系？'
      || char(10) || char(10)
      || '#苹果 #消费电子 #消费数码 #硬科技'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- 9to5Mac: https://9to5mac.com/2027/01/01/homekit-weekly-aqaras-new-smart-lights-bring-adaptive-lighting-indoors-and-out/',
    'https://9to5mac.com/wp-content/uploads/sites/6/2026/12/Aqara-adaptive-lighting.jpg?quality=82&strip=all&resize=1200,628',
    '[{"url":"https://9to5mac.com/wp-content/uploads/sites/6/2026/12/Aqara-adaptive-lighting.jpg?quality=82&strip=all&resize=1200,628","alt":"Aqara 支持 Matter over Thread 与苹果自适应照明的新款智能灯具实景配图"}]',
    '["苹果","消费电子","消费数码","硬科技"]',
    'zh',
    0,
    0,
    '2027-01-02T06:15:00.000Z',
    '2027-01-02T06:15:00.000Z'
  ),
  (
    'trend_20270102_0600_homepod_mini_2_default_mac_speaker_airplay_direct',
    'official_trends',
    'HomePod mini 2 设为 Mac 默认低延迟扬声器排障指南：5GHz/6GHz 与 AirPlay Direct 详解'
      || char(10) || char(10)
      || '据 9to5Mac 报道，HomePod mini 2 凭借全新低延迟无线音频链路，将“设为 Mac 默认桌面扬声器”作为核心体验升级之一。但在实际家庭与办公网络环境中，不少用户仍遭遇音频延迟回退或连接不稳定问题；实测排查指出，该特性高度依赖 5GHz/6GHz 高频段 Wi-Fi 环境与点对点 AirPlay Direct 直连机制的正常协商。'
      || char(10) || char(10)
      || '深度观察：将无线音箱从“只适合听歌的流媒体播放端”进化为“胜任视频剪辑、游戏与系统提示音的电脑默认声卡”，背后是一场极具挑战的实时网络协议工程。传统 AirPlay 音频为对抗无线丢包通常会预留长达 1—2 秒的接收缓冲区，这对音乐播放无伤大雅，却在桌面交互场景下完全不可用。想要把端到端音频时延压低至几十毫秒级且不产生爆音，必须借助 5GHz/6GHz 宽信道或点对点直连（AirPlay Direct）绕开拥堵的 2.4GHz 频段与路由器多跳转发，同时在系统 CoreAudio 层引入高精度时钟同步与动态抖动缓冲（Jitter Buffer）自适应收缩。这也提醒我们：无线外设体验的上限，往往不只取决于设备本身，更取决于底层射频环境与多设备链路协商的鲁棒性。'
      || char(10) || char(10)
      || '讨论引导：在桌面电脑办公或影音娱乐场景下，你愿意用支持低延迟无线直连的智能音箱替代传统有线桌面音响吗？还是认为有线连接依然不可取代？'
      || char(10) || char(10)
      || '#苹果 #消费数码 #产品设计 #软件工程'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- 9to5Mac: https://9to5mac.com/2026/12/31/homepod-mini-2-default-mac-speaker-low-latency-troubleshooting-help-5-ghz-6-ghz-airplay-direct/',
    'https://9to5mac.com/wp-content/uploads/sites/6/2026/12/HomePod-mini-2-as-default-Mac-speakers.jpg?quality=82&strip=all&resize=1200,628',
    '[{"url":"https://9to5mac.com/wp-content/uploads/sites/6/2026/12/HomePod-mini-2-as-default-Mac-speakers.jpg?quality=82&strip=all&resize=1200,628","alt":"HomePod mini 2 作为 Mac 桌面默认低延迟无线扬声器使用场景配图"}]',
    '["苹果","消费数码","产品设计","软件工程"]',
    'zh',
    0,
    0,
    '2027-01-02T06:16:00.000Z',
    '2027-01-02T06:16:00.000Z'
  ),
  (
    'trend_20270102_0600_ios_27_gymkit_iphone_airpods_fitness_sync',
    'official_trends',
    'iOS 27 将 GymKit 同步体验扩展至 iPhone 与 AirPods，重构无手表健身房交互生态'
      || char(10) || char(10)
      || '据 9to5Mac 报道，自 2017 年发布以来一直作为 Apple Watch 专属亮点的 GymKit 健身房器材一碰同步功能，在 iOS 27 中迎来了重大生态扩展：用户现可直接通过 iPhone 与 AirPods 组合完成与兼容跑步机、椭圆机及动感单车的实时运动数据双向同步，无需佩戴智能手表也能记录完整的有氧训练指标。'
      || char(10) || char(10)
      || '深度观察：这一看似温和的软件解绑，背后实则是苹果健康硬件矩阵从“手表单核心”迈向“多模态可穿戴协同”的战略信号。从生理传感工程角度来看，耳道内部毛细血管丰富且在跑步、举铁等剧烈运动中受肌肉摆动和汗液滑移造成的运动伪影（Motion Artifact）远低于手腕部位，使得集成了光学心率与体动传感器的 AirPods 天然具备极高的心率监测信噪比。将 GymKit NFC 鉴权与蓝牙双向遥测能力下放到保有量高出数倍的 iPhone + AirPods 组合，不仅大幅降低了普通用户踏入苹果健康数据闭环的硬件门槛，也为传统健身房器材厂商接入统一开放的运动数据标准提供了更强的商业动力。'
      || char(10) || char(10)
      || '讨论引导：去健身房锻炼时，如果你戴着支持心率监测的无线耳机和手机，还会觉得有必要专门佩戴一块运动手表来记录训练数据吗？'
      || char(10) || char(10)
      || '#苹果 #智能手机 #消费数码 #产品设计'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- 9to5Mac: https://9to5mac.com/2027/01/01/ios-27-basically-turns-your-iphone-and-airpods-into-an-apple-watch-at-the-gym/',
    'https://9to5mac.com/wp-content/uploads/sites/6/2026/06/iOS-27-GymKit-iPhone.webp?resize=1200,628',
    '[{"url":"https://9to5mac.com/wp-content/uploads/sites/6/2026/06/iOS-27-GymKit-iPhone.webp?resize=1200,628","alt":"iOS 27 支持 iPhone 与 AirPods 在健身房通过 GymKit 同步器材数据配图"}]',
    '["苹果","智能手机","消费数码","产品设计"]',
    'zh',
    0,
    0,
    '2027-01-02T06:17:00.000Z',
    '2027-01-02T06:17:00.000Z'
  ),
  (
    'trend_20270102_0600_google_wrong_year_premium_laptops_googlebooks_2026',
    'official_trends',
    '复盘谷歌 2026 年重返高端笔记本受挫：半成品系统与 MacBook Neo 夹击下的 Googlebooks 困局'
      || char(10) || char(10)
      || '据 Engadget 深度复盘报道，谷歌在 2026 年雄心勃勃推出高端笔记本产品线 Googlebooks，试图重返主流个人电脑战局，但市场反响却远不及预期。文章指出，宏观消费趋紧的大环境、桌面操作系统体验尚未打磨成熟的“半成品”状态，以及苹果同期推出 MacBook Neo 形成的正面夹击，共同构成了导致 Googlebooks 首战遇冷的“完美风暴”。'
      || char(10) || char(10)
      || '深度观察：桌面端生产力操作系统从来不是单靠硬件工业设计与 AI 概念就能一蹴而就的赛道，它考验的是长达十数年的窗口管理细节、外设驱动兼容、专业软件生态冷启动以及跨代软硬协同定力。Googlebooks 的教训在于，当用户花出高端笔记本的预算时，他们容忍不了键鼠快捷键割裂、离线专业应用缺失或系统级多任务卡顿——哪怕硬件做工再精致、云端 AI 演示再炫酷，也无法抵消日常办公中高频出现的“摩擦感”。面对苹果已经高度成熟的 Apple Silicon 芯片与 macOS 垂直整合壁垒，任何试图切入高端 PC 市场的后来者，都必须先用足够扎实的基础桌面体验和清晰明确的开发者迁移激励完成“过门槛”验证，再谈生态扩张。'
      || char(10) || char(10)
      || '讨论引导：在挑选主力生产力笔记本电脑时，你认为目前 Windows 和 macOS 之外的新桌面系统，最难逾越的门槛是专业软件生态、系统稳定性，还是硬件性价比？'
      || char(10) || char(10)
      || '#Google #消费电子 #产品设计 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Engadget: https://www.engadget.com/2360448/google-shouldnt-have-launched-googlebooks-in-2026/',
    'https://www.engadget.com/img/gallery/the-googlebook-launch-was-the-perfect-storm-of-rough-software-and-bad-timing/l-intro-1798663126.jpg',
    '[{"url":"https://www.engadget.com/img/gallery/the-googlebook-launch-was-the-perfect-storm-of-rough-software-and-bad-timing/l-intro-1798663126.jpg","alt":"谷歌 2026 年高端笔记本 Googlebooks 市场遇冷复盘配图"}]',
    '["Google","消费电子","产品设计","行业观察"]',
    'zh',
    0,
    0,
    '2027-01-02T06:18:00.000Z',
    '2027-01-02T06:18:00.000Z'
  ),
  (
    'trend_20270102_0600_oura_ring_5_vs_ringconn_gen_3_comparison',
    'official_trends',
    '智能戒指旗舰横评：Oura Ring 5 与 RingConn Gen 3 在订阅制与健康监测上的路线分化'
      || char(10) || char(10)
      || '据 TechCrunch 评测对比，随着无屏健康穿戴设备在 2026—2027 年加速普及，Oura Ring 5 与 RingConn Gen 3 两款新一代智能戒指旗舰展现出截然不同的产品与商业路线：前者继续深耕“硬件 + 月费订阅”的 AI 健康洞察与睡眠恢复生态，后者则凭借“一次性买断无月费”策略与长续航全天候健康监测持续抢占对订阅制疲劳的消费群体。'
      || char(10) || char(10)
      || '深度观察：智能戒指之所以能在智能手表普及率极高的当下撕开一片增量市场，核心在于它精准命中了“全天候无感佩戴（尤其是夜间睡眠监测）”的物理痛点。在直径仅两厘米、厚度不足三毫米的微型钛金属环体中，塞入多波长光学 PPG 传感器、皮温探头、三轴加速度计与弯曲微电池，极其考验超低功耗蓝牙（BLE）间歇采样调度与运动状态下的信号滤波算法。而从商业模式来看，Oura 与 RingConn 的分化折射出整个 AI 硬件赛道的终极拷问：消费者是否愿意为硬件背后持续迭代的云端 AI 健康分析算法按月付费？只有当订阅服务能持续交付不可替代的临床级趋势预警或个性化健康干预价值，而非把本应属于用户的基础数据锁进付费墙，订阅制才具备长期生命力。'
      || char(10) || char(10)
      || '讨论引导：对于智能戒指、运动手表等健康穿戴硬件，你能接受“买完硬件还要按月付订阅费才能看完整数据分析”的模式，还是坚决只选一次性买断的产品？'
      || char(10) || char(10)
      || '#AI硬件 #消费数码 #产品设计 #消费电子'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- TechCrunch: https://techcrunch.com/2026/12/30/treating-yourself-after-the-holidays-how-oura-ring-5-and-ringconn-gen-3-compare/',
    'https://techcrunch.com/wp-content/uploads/2026/12/oura-ringconn.jpg?resize=1200,900',
    '[{"url":"https://techcrunch.com/wp-content/uploads/2026/12/oura-ringconn.jpg?resize=1200,900","alt":"Oura Ring 5 与 RingConn Gen 3 两款旗舰智能戒指横评对比实拍配图"}]',
    '["AI硬件","消费数码","产品设计","消费电子"]',
    'zh',
    0,
    0,
    '2027-01-02T06:19:00.000Z',
    '2027-01-02T06:19:00.000Z'
  ),
  (
    'trend_20270102_0600_disrupt_21_fintech_proptech_smart_cities_startups',
    'official_trends',
    'TechCrunch Disrupt 创业竞技场精选：21 家金融科技、房产科技与智慧城市初创公司观察'
      || char(10) || char(10)
      || '据 TechCrunch 报道，在 Disrupt Startup Battlefield 200 创业竞技场评选中，共有 21 家深耕金融科技（Fintech）、房产科技（Proptech）与智慧城市领域的初创项目脱颖而出。这些入选团队不再停留在泛化的概念包装，而是聚焦 AI 自动化信贷与合规风控、商业建筑能效数字化改造以及市政基础设施智能调度等具体垂直痛点。'
      || char(10) || char(10)
      || '深度观察：这批入选项目的共同底色，印证了 2027 年早期风投审美与创业逻辑的深刻转向——随着通用基础大模型能力日趋商品化，单纯“套壳聊天框”的轻应用护城河迅速消解，资本与企业客户正在重新青睐“深扎脏活累活的垂直系统集成者”。金融合规审计、不动产产权与运维管理、城市能源与交通管网这类传统重资产行业，往往充斥着非结构化历史票据、碎片化老旧 ERP 接口以及严苛的监管留痕要求。初创公司只要能把 AI 代理深度嵌入这些高壁垒业务工作流，持续沉淀独家行业反馈数据并拿到合规准入资质，就能构筑起通用大模型巨头短期内难以复制的高粘性护城河。'
      || char(10) || char(10)
      || '讨论引导：在通用大模型能力越来越强的背景下，你认为垂直行业初创公司最稳固的护城河是什么——是行业专有数据与合规牌照、深度工作流集成，还是极致的线下交付能力？'
      || char(10) || char(10)
      || '#金融科技 #数字化转型 #资本市场 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- TechCrunch: https://techcrunch.com/2026/12/30/the-21-top-fintech-proptech-smart-cities-startups-from-disrupt-startup-battlefield/',
    'https://techcrunch.com/wp-content/uploads/2026/12/startup-ideas.png?resize=1200,600',
    '[{"url":"https://techcrunch.com/wp-content/uploads/2026/12/startup-ideas.png?resize=1200,600","alt":"TechCrunch Disrupt 创业竞技场金融科技、房产科技与智慧城市初创公司精选配图"}]',
    '["金融科技","数字化转型","资本市场","行业观察"]',
    'zh',
    0,
    0,
    '2027-01-02T06:20:00.000Z',
    '2027-01-02T06:20:00.000Z'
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
  'trend_20270102_0600_anthropic_claude_user_data_fraud_vendor',
  'trend_20270102_0600_plaud_data_breach_recordings_ai_transcripts',
  'trend_20270102_0600_adam_back_bitcoin_post_quantum_two_stage_signature',
  'trend_20270102_0600_uk_swindon_hospital_bath_clinic_cyber_incident',
  'trend_20270102_0600_google_pixel_11_pro_hilight_launch_potential',
  'trend_20270102_0600_hong_kong_octopus_old_cards_2027_replacement',
  'trend_20270102_0600_google_raises_pixel_11_prices_up_to_350',
  'trend_20270102_0600_snap_350m_settlement_teen_safety_protections',
  'trend_20270102_0600_apple_threat_landscape_review_december',
  'trend_20270102_0600_ces_2027_tvs_announced_micro_rgb_push',
  'trend_20270102_0600_social_media_next_evolution_user_controlled_algorithms',
  'trend_20270102_0600_samsung_galaxy_s27_mid_february_launch_leak',
  'trend_20270102_0600_motorola_razr_flex_qi2_charging_placement_leak',
  'trend_20270102_0600_honor_800_magic_v7_wide_body_200mp_leak',
  'trend_20270102_0600_aqara_smart_lights_matter_thread_adaptive_lighting',
  'trend_20270102_0600_homepod_mini_2_default_mac_speaker_airplay_direct',
  'trend_20270102_0600_ios_27_gymkit_iphone_airpods_fitness_sync',
  'trend_20270102_0600_google_wrong_year_premium_laptops_googlebooks_2026',
  'trend_20270102_0600_oura_ring_5_vs_ringconn_gen_3_comparison',
  'trend_20270102_0600_disrupt_21_fintech_proptech_smart_cities_startups'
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
    'tt_20270102_0600_anthropic_claude_user_data_fraud_vendor',
    '2027-01-02:TW:anthropic-claude-user-data-fraud-vendor',
    'TW',
    'anthropic-claude-user-data-fraud-vendor',
    'anthropic',
    'Anthropic',
    '500+',
    500,
    97,
    '[{"title":"Anthropic says some Claude user data was unintentionally sent to a fraud-detection vendor","url":"https://www.engadget.com/2361715/anthropic-claude-user-data-unintentionally-sent-to-a-fraud-detection-vendor/","source":"Engadget","snippet":"Anthropic 承认部分 Claude 用户的聊天标题、页面地址与设备位置等元数据被意外发送至第三方反欺诈厂商。"}]',
    'Engadget',
    'published',
    'trend_20270102_0600_anthropic_claude_user_data_fraud_vendor',
    '2027-01-02T06:01:00.000Z',
    '2027-01-02T06:01:00.000Z',
    '2027-01-02T06:01:00.000Z'
  ),
  (
    'tt_20270102_0600_plaud_data_breach_recordings_ai_transcripts',
    '2027-01-02:US:plaud-data-breach-recordings-ai-transcripts',
    'US',
    'plaud-data-breach-recordings-ai-transcripts',
    'plaud data breach',
    '数据泄露',
    '1000+',
    1000,
    97,
    '[{"title":"Plaud says data breach compromised user recordings and AI transcripts","url":"https://9to5google.com/2027/01/01/plaud-says-data-breach-compromised-user-recordings-and-ai-transcripts/","source":"9to5Google","snippet":"随身 AI 录音硬件厂商 Plaud 披露安全事件，部分用户的云端录音、转录文本与 AI 摘要遭未授权访问。"}]',
    '9to5Google',
    'published',
    'trend_20270102_0600_plaud_data_breach_recordings_ai_transcripts',
    '2027-01-02T06:02:00.000Z',
    '2027-01-02T06:02:00.000Z',
    '2027-01-02T06:02:00.000Z'
  ),
  (
    'tt_20270102_0600_adam_back_bitcoin_post_quantum_two_stage_signature',
    '2027-01-02:JP:adam-back-bitcoin-post-quantum-two-stage-signature',
    'JP',
    'adam-back-bitcoin-post-quantum-two-stage-signature',
    'アダム・バック',
    '后量子密码',
    '100+',
    100,
    96,
    '[{"title":"Blockstream CEO Adam Back proposes post-quantum two-stage signatures for long-term Bitcoin storage","url":"https://coinpost.jp/?p=754082","source":"CoinPost","snippet":"回应美国加密迁移劝告，Blockstream CEO Adam Back 提议比特币长期冷存储采用抗量子两段式签名过渡方案。"}]',
    'CoinPost',
    'published',
    'trend_20270102_0600_adam_back_bitcoin_post_quantum_two_stage_signature',
    '2027-01-02T06:03:00.000Z',
    '2027-01-02T06:03:00.000Z',
    '2027-01-02T06:03:00.000Z'
  ),
  (
    'tt_20270102_0600_uk_swindon_hospital_bath_clinic_cyber_incident',
    '2027-01-02:GB:uk-swindon-hospital-bath-clinic-cyber-incident',
    'GB',
    'uk-swindon-hospital-bath-clinic-cyber-incident',
    'swindon hospital cyber incident',
    '网络安全',
    '1000+',
    1000,
    96,
    '[{"title":"Swindon hospital and Bath clinic hit by cyber incident","url":"https://www.bbc.co.uk/news/articles/c6rmm38eek9wo","source":"BBC","snippet":"英国 Swindon 医院与 Bath 诊所遭遇网络安全事件，院方在维持诊疗的同时启动安全隔离与溯源排查。"}]',
    'BBC',
    'published',
    'trend_20270102_0600_uk_swindon_hospital_bath_clinic_cyber_incident',
    '2027-01-02T06:04:00.000Z',
    '2027-01-02T06:04:00.000Z',
    '2027-01-02T06:04:00.000Z'
  ),
  (
    'tt_20270102_0600_google_pixel_11_pro_hilight_launch_potential',
    '2027-01-02:US:google-pixel-11-pro-hilight-launch-potential',
    'US',
    'google-pixel-11-pro-hilight-launch-potential',
    'google pixel hilight',
    '产品设计',
    '1000+',
    1000,
    95,
    '[{"title":"Google Pixel 11 Pro HiLight had a rough launch, but still holds real potential","url":"https://9to5google.com/2027/01/01/pixel-hilight-potential/","source":"9to5Google","snippet":"9to5Google 复盘 Pixel 11 Pro HiLight 呼吸通知灯首发遇冷原因，分析其低打扰硬件交互的后续潜力。"}]',
    '9to5Google',
    'published',
    'trend_20270102_0600_google_pixel_11_pro_hilight_launch_potential',
    '2027-01-02T06:05:00.000Z',
    '2027-01-02T06:05:00.000Z',
    '2027-01-02T06:05:00.000Z'
  ),
  (
    'tt_20270102_0600_hong_kong_octopus_old_cards_2027_replacement',
    '2027-01-02:HK:hong-kong-octopus-old-cards-2027-replacement',
    'HK',
    'hong-kong-octopus-old-cards-2027-replacement',
    '八达通',
    '金融科技',
    '5000+',
    5000,
    97,
    '[{"title":"Hong Kong old Octopus cards to expire in batches from 2027 with admin fees for late replacement","url":"https://www.hk01.com/%E6%95%B8%E7%A2%BC%E7%94%9F%E6%B4%BB/60427802/%E5%85%AB%E9%81%94%E9%80%9A%E8%88%8A%E5%8D%A12027%E5%8D%B3%E5%B0%87%E5%A4%B1%E6%95%88%E5%BF%AB%E6%8F%9B-%E5%88%B0%E6%9C%9F%E4%B8%8D%E6%8F%9B%E5%B0%87%E4%BB%98%E8%A1%8C%E6%94%BF%E8%B2%BB-%E5%85%8D%E8%B2%BB%E6%8F%9B%E5%8D%A1%E6%94%BB%E7%95%A5","source":"香港01","snippet":"香港八达通旧版实体卡 2027 年起分批失效，逾期未换将收行政费并加速推进免费换卡与手机迁移。"}]',
    '香港01',
    'published',
    'trend_20270102_0600_hong_kong_octopus_old_cards_2027_replacement',
    '2027-01-02T06:06:00.000Z',
    '2027-01-02T06:06:00.000Z',
    '2027-01-02T06:06:00.000Z'
  ),
  (
    'tt_20270102_0600_google_raises_pixel_11_prices_up_to_350',
    '2027-01-02:US:google-raises-pixel-11-prices-up-to-350',
    'US',
    'google-raises-pixel-11-prices-up-to-350',
    'google pixel 11 price hike',
    'Google',
    '1000+',
    1000,
    96,
    '[{"title":"Google raises Pixel 11 prices by up to $350 across the lineup","url":"https://www.theverge.com/tech/1063999/google-pixel-11-price-hike","source":"The Verge","snippet":"谷歌上调 Pixel 11 全系产品售价，部分高配型号涨幅高达 350 美元，引发旗舰定价承压热议。"}]',
    'The Verge',
    'published',
    'trend_20270102_0600_google_raises_pixel_11_prices_up_to_350',
    '2027-01-02T06:07:00.000Z',
    '2027-01-02T06:07:00.000Z',
    '2027-01-02T06:07:00.000Z'
  ),
  (
    'tt_20270102_0600_snap_350m_settlement_teen_safety_protections',
    '2027-01-02:US:snap-350m-settlement-teen-safety-protections',
    'US',
    'snap-350m-settlement-teen-safety-protections',
    'snap 350 million settlement',
    'AI治理',
    '1000+',
    1000,
    96,
    '[{"title":"Snap 350 million settlement includes increased protections from online predators","url":"https://www.engadget.com/2361769/snaps-350-million-settlement-includes-increased-protections-from-online-predators/","source":"Engadget","snippet":"Snap 达成 3.5 亿美元和解协议并升级青少年防侵害机制，要求强化陌生人触达限制与家长管控工具。"}]',
    'Engadget',
    'published',
    'trend_20270102_0600_snap_350m_settlement_teen_safety_protections',
    '2027-01-02T06:08:00.000Z',
    '2027-01-02T06:08:00.000Z',
    '2027-01-02T06:08:00.000Z'
  ),
  (
    'tt_20270102_0600_apple_threat_landscape_review_december',
    '2027-01-02:US:apple-threat-landscape-review-december',
    'US',
    'apple-threat-landscape-review-december',
    'apple threat landscape december',
    '网络安全',
    '1000+',
    1000,
    96,
    '[{"title":"Security Bite: Apple threat landscape review for December","url":"https://9to5mac.com/2027/01/01/security-bite-apple-threat-landscape-review-december/","source":"9to5Mac","snippet":"9to5Mac 复盘 12 月苹果生态安全威胁态势，涵盖 macOS 信息窃取木马趋势与企业终端合规防护要点。"}]',
    '9to5Mac',
    'published',
    'trend_20270102_0600_apple_threat_landscape_review_december',
    '2027-01-02T06:09:00.000Z',
    '2027-01-02T06:09:00.000Z',
    '2027-01-02T06:09:00.000Z'
  ),
  (
    'tt_20270102_0600_ces_2027_tvs_announced_micro_rgb_push',
    '2027-01-02:US:ces-2027-tvs-announced-micro-rgb-push',
    'US',
    'ces-2027-tvs-announced-micro-rgb-push',
    'ces 2027 tvs micro rgb',
    '消费电子',
    '1000+',
    1000,
    95,
    '[{"title":"The TVs from CES 2027 that have been announced so far","url":"https://www.engadget.com/2360609/the-tvs-from-ces-2027-that-have-been-announced/","source":"Engadget","snippet":"CES 2027 开幕前夕，多家头部显示厂商抢先发布旗舰电视新品并集体押注 Micro RGB 技术路线。"}]',
    'Engadget',
    'published',
    'trend_20270102_0600_ces_2027_tvs_announced_micro_rgb_push',
    '2027-01-02T06:10:00.000Z',
    '2027-01-02T06:10:00.000Z',
    '2027-01-02T06:10:00.000Z'
  ),
  (
    'tt_20270102_0600_social_media_next_evolution_user_controlled_algorithms',
    '2027-01-02:US:social-media-next-evolution-user-controlled-algorithms',
    'US',
    'social-media-next-evolution-user-controlled-algorithms',
    'user controlled social media algorithms',
    '内容生态',
    '1000+',
    1000,
    95,
    '[{"title":"Social media next evolution: User-controlled algorithms","url":"https://techcrunch.com/2027/01/01/social-medias-next-evolution-user-controlled-algorithms/","source":"TechCrunch","snippet":"TechCrunch 剖析社交媒体演进新趋势，探讨用户如何通过自定义 Feed 与开放排序协议夺回信息流控制权。"}]',
    'TechCrunch',
    'published',
    'trend_20270102_0600_social_media_next_evolution_user_controlled_algorithms',
    '2027-01-02T06:11:00.000Z',
    '2027-01-02T06:11:00.000Z',
    '2027-01-02T06:11:00.000Z'
  ),
  (
    'tt_20270102_0600_samsung_galaxy_s27_mid_february_launch_leak',
    '2027-01-02:US:samsung-galaxy-s27-mid-february-launch-leak',
    'US',
    'samsung-galaxy-s27-mid-february-launch-leak',
    'samsung galaxy s27 launch',
    '三星',
    '1000+',
    1000,
    95,
    '[{"title":"Samsung Galaxy S27 launch could be set for mid-February, leak suggests","url":"https://9to5google.com/2026/12/30/samsungs-galaxy-s27-launch-could-be-set-for-mid-february-leak-suggests/","source":"9to5Google","snippet":"爆料称三星 Galaxy S27 系列有望定档 2027 年 2 月中旬发布，正式领跑新一轮安卓旗舰周期。"}]',
    '9to5Google',
    'published',
    'trend_20270102_0600_samsung_galaxy_s27_mid_february_launch_leak',
    '2027-01-02T06:12:00.000Z',
    '2027-01-02T06:12:00.000Z',
    '2027-01-02T06:12:00.000Z'
  ),
  (
    'tt_20270102_0600_motorola_razr_flex_qi2_charging_placement_leak',
    '2027-01-02:US:motorola-razr-flex-qi2-charging-placement-leak',
    'US',
    'motorola-razr-flex-qi2-charging-placement-leak',
    'motorola razr flex qi2',
    '智能手机',
    '1000+',
    1000,
    95,
    '[{"title":"Motorola Razr Flex cases leak with unusual Qi2 charging coil placement","url":"https://9to5google.com/2026/12/30/motorola-razr-flex-cases-qi2-leak/","source":"9to5Google","snippet":"摩托罗拉书本式大折叠新机 Razr Flex 保护壳谍照流出，独特的 Qi2 磁吸无线充线圈布局引发热议。"}]',
    '9to5Google',
    'published',
    'trend_20270102_0600_motorola_razr_flex_qi2_charging_placement_leak',
    '2027-01-02T06:13:00.000Z',
    '2027-01-02T06:13:00.000Z',
    '2027-01-02T06:13:00.000Z'
  ),
  (
    'tt_20270102_0600_honor_800_magic_v7_wide_body_200mp_leak',
    '2027-01-02:US:honor-800-magic-v7-wide-body-200mp-leak',
    'US',
    'honor-800-magic-v7-wide-body-200mp-leak',
    'honor magic v7 leak',
    '智能手机',
    '1000+',
    1000,
    95,
    '[{"title":"The Honor 800 and Honor Magic V7 leak with wide bodies and triple 200MP cameras","url":"https://9to5google.com/2026/12/30/the-honor-800-and-honor-magic-v7-leak-and-both-are-looking-nice-and-wide/","source":"9to5Google","snippet":"荣耀 800 与 Magic V7 折叠屏渲染图曝光，采用更宽机身比例并传闻配备三颗 2 亿像素影像组合。"}]',
    '9to5Google',
    'published',
    'trend_20270102_0600_honor_800_magic_v7_wide_body_200mp_leak',
    '2027-01-02T06:14:00.000Z',
    '2027-01-02T06:14:00.000Z',
    '2027-01-02T06:14:00.000Z'
  ),
  (
    'tt_20270102_0600_aqara_smart_lights_matter_thread_adaptive_lighting',
    '2027-01-02:US:aqara-smart-lights-matter-thread-adaptive-lighting',
    'US',
    'aqara-smart-lights-matter-thread-adaptive-lighting',
    'aqara matter over thread',
    '消费电子',
    '1000+',
    1000,
    95,
    '[{"title":"HomeKit Weekly: Aqara new smart lights bring Adaptive Lighting indoors and out","url":"https://9to5mac.com/2027/01/01/homekit-weekly-aqaras-new-smart-lights-bring-adaptive-lighting-indoors-and-out/","source":"9to5Mac","snippet":"Aqara 推出六款室内外智能照明新品，全面支持 Matter over Thread 协议与 Apple Home 自适应照明。"}]',
    '9to5Mac',
    'published',
    'trend_20270102_0600_aqara_smart_lights_matter_thread_adaptive_lighting',
    '2027-01-02T06:15:00.000Z',
    '2027-01-02T06:15:00.000Z',
    '2027-01-02T06:15:00.000Z'
  ),
  (
    'tt_20270102_0600_homepod_mini_2_default_mac_speaker_airplay_direct',
    '2027-01-02:US:homepod-mini-2-default-mac-speaker-airplay-direct',
    'US',
    'homepod-mini-2-default-mac-speaker-airplay-direct',
    'homepod mini 2 mac speaker',
    '苹果',
    '1000+',
    1000,
    95,
    '[{"title":"HomePod mini 2 as default Mac speaker: Low-latency 5GHz/6GHz and AirPlay Direct troubleshooting","url":"https://9to5mac.com/2026/12/31/homepod-mini-2-default-mac-speaker-low-latency-troubleshooting-help-5-ghz-6-ghz-airplay-direct/","source":"9to5Mac","snippet":"详析 HomePod mini 2 设为 Mac 默认低延迟扬声器的 5GHz/6GHz 频段要求与 AirPlay Direct 排障要点。"}]',
    '9to5Mac',
    'published',
    'trend_20270102_0600_homepod_mini_2_default_mac_speaker_airplay_direct',
    '2027-01-02T06:16:00.000Z',
    '2027-01-02T06:16:00.000Z',
    '2027-01-02T06:16:00.000Z'
  ),
  (
    'tt_20270102_0600_ios_27_gymkit_iphone_airpods_fitness_sync',
    '2027-01-02:US:ios-27-gymkit-iphone-airpods-fitness-sync',
    'US',
    'ios-27-gymkit-iphone-airpods-fitness-sync',
    'ios 27 gymkit iphone airpods',
    '苹果',
    '1000+',
    1000,
    95,
    '[{"title":"iOS 27 basically turns your iPhone and AirPods into an Apple Watch at the gym","url":"https://9to5mac.com/2027/01/01/ios-27-basically-turns-your-iphone-and-airpods-into-an-apple-watch-at-the-gym/","source":"9to5Mac","snippet":"iOS 27 将 GymKit 健身房器材同步体验扩展至 iPhone 与 AirPods，大幅降低无手表运动数据记录门槛。"}]',
    '9to5Mac',
    'published',
    'trend_20270102_0600_ios_27_gymkit_iphone_airpods_fitness_sync',
    '2027-01-02T06:17:00.000Z',
    '2027-01-02T06:17:00.000Z',
    '2027-01-02T06:17:00.000Z'
  ),
  (
    'tt_20270102_0600_google_wrong_year_premium_laptops_googlebooks_2026',
    '2027-01-02:US:google-wrong-year-premium-laptops-googlebooks-2026',
    'US',
    'google-wrong-year-premium-laptops-googlebooks-2026',
    'googlebooks 2026 launch',
    'Google',
    '1000+',
    1000,
    95,
    '[{"title":"Google picked the wrong year to launch premium laptops with Googlebooks","url":"https://www.engadget.com/2360448/google-shouldnt-have-launched-googlebooks-in-2026/","source":"Engadget","snippet":"Engadget 复盘谷歌 2026 年高端笔记本 Googlebooks 遇冷原因，剖析半成品桌面系统与 MacBook Neo 夹击困局。"}]',
    'Engadget',
    'published',
    'trend_20270102_0600_google_wrong_year_premium_laptops_googlebooks_2026',
    '2027-01-02T06:18:00.000Z',
    '2027-01-02T06:18:00.000Z',
    '2027-01-02T06:18:00.000Z'
  ),
  (
    'tt_20270102_0600_oura_ring_5_vs_ringconn_gen_3_comparison',
    '2027-01-02:US:oura-ring-5-vs-ringconn-gen-3-comparison',
    'US',
    'oura-ring-5-vs-ringconn-gen-3-comparison',
    'oura ring 5 vs ringconn gen 3',
    '消费数码',
    '1000+',
    1000,
    95,
    '[{"title":"How Oura Ring 5 and RingConn Gen 3 compare in health tracking and subscriptions","url":"https://techcrunch.com/2026/12/30/treating-yourself-after-the-holidays-how-oura-ring-5-and-ringconn-gen-3-compare/","source":"TechCrunch","snippet":"TechCrunch 横评 Oura Ring 5 与 RingConn Gen 3，呈现智能戒指在订阅制与买断制及健康监测上的路线分化。"}]',
    'TechCrunch',
    'published',
    'trend_20270102_0600_oura_ring_5_vs_ringconn_gen_3_comparison',
    '2027-01-02T06:19:00.000Z',
    '2027-01-02T06:19:00.000Z',
    '2027-01-02T06:19:00.000Z'
  ),
  (
    'tt_20270102_0600_disrupt_21_fintech_proptech_smart_cities_startups',
    '2027-01-02:US:disrupt-21-fintech-proptech-smart-cities-startups',
    'US',
    'disrupt-21-fintech-proptech-smart-cities-startups',
    'disrupt fintech smart cities startups',
    '金融科技',
    '1000+',
    1000,
    95,
    '[{"title":"The 21 top fintech, proptech, and smart cities startups from Disrupt Startup Battlefield","url":"https://techcrunch.com/2026/12/30/the-21-top-fintech-proptech-smart-cities-startups-from-disrupt-startup-battlefield/","source":"TechCrunch","snippet":"TechCrunch 公布 Disrupt 创业竞技场精选 21 家金融科技、房产科技与智慧城市初创公司及垂直 AI 落地趋势。"}]',
    'TechCrunch',
    'published',
    'trend_20270102_0600_disrupt_21_fintech_proptech_smart_cities_startups',
    '2027-01-02T06:20:00.000Z',
    '2027-01-02T06:20:00.000Z',
    '2027-01-02T06:20:00.000Z'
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
