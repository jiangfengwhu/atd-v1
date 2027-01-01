-- Idempotent seed migration for 2027-01-01 06:00 UTC batch of 20 AI-polished Chinese trend posts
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
    'trend_20270101_0600_plaud_ai_recorder_intruder_customer_recordings_transcripts',
    'official_trends',
    'Plaud AI 录音硬件遭入侵者访问客户录音与 AI 转写文本，引发端云隐私警钟'
      || char(10) || char(10)
      || '据 Startup Fortune 报道，知名随身 AI 录音硬件厂商 Plaud 披露发生安全入侵事件，未经授权的攻击者访问了部分客户的云端语音录音及对应的 AI 转写文本记录。随着随身录音卡片、会议纪要硬件加速渗透商务与个人场景，这起事件再次将“全天候采集型 AI 硬件”的云端数据边界推上风口浪尖。'
      || char(10) || char(10)
      || '深度观察：随身 AI 硬件天然汇聚了高密度的商业机密、法律沟通与个人敏感对话，其安全风险远高于普通消费电子。若厂商将原始音频与转写文本以可由服务端解密的方式集中存储在公有云对象存储中，一旦云端 IAM 权限配置失误、密钥泄露或后台接口被攻破，就会瞬间演变为高烈度隐私灾难。真正面向严肃办公场景的 AI 录音产品，必须将端到端加密（E2EE）、用户自持密钥（BYOK）、端侧本地语音转写与极短周期的云端瞬时处理作为默认安全基线，而不是事后补丁。'
      || char(10) || char(10)
      || '讨论引导：你会放心在重要商务谈判或日常会议中使用带云端同步功能的 AI 录音硬件吗？你觉得“纯端侧离线转写”应该是这类产品的硬性标配吗？'
      || char(10) || char(10)
      || '#AI安全 #AI硬件 #数据泄露 #隐私保护'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Startup Fortune: https://startupfortune.com/plaud-says-an-intruder-accessed-customer-recordings-and-ai-transcripts/',
    'https://startupfortune.com/wp-content/uploads/2027/01/plaud-amazon-web-services-72-hour-breach-notice.jpg',
    '[{"url":"https://startupfortune.com/wp-content/uploads/2027/01/plaud-amazon-web-services-72-hour-breach-notice.jpg","alt":"Plaud AI 录音硬件披露遭入侵者访问客户录音与 AI 转写文本安全事件配图"}]',
    '["AI安全","AI硬件","数据泄露","隐私保护"]',
    'zh',
    0,
    0,
    '2027-01-01T06:01:00.000Z',
    '2027-01-01T06:01:00.000Z'
  ),
  (
    'trend_20270101_0600_spacex_super_intelligence_releases_grok_5_coding_work',
    'official_trends',
    'SpaceX Super Intelligence 发布前沿模型 Grok 5，主打代码生成与复杂知识工作'
      || char(10) || char(10)
      || '据 spacexsi.com 官方发布公告，SpaceX Super Intelligence 正式推出新一代前沿大模型 Grok 5，重点强化软件工程代码生成、长上下文代码库理解以及跨领域专业知识工作流能力，旨在正面切入高端研发与企业级生产力赛道。'
      || char(10) || char(10)
      || '深度观察：前沿大模型的竞争重心正从通用对话问答全面转向“高价值可执行产出”，而代码生成与复杂知识工作正是商业付费意愿最强、结果最易量化验证的核心场景。对于工程团队而言，新一代编程模型能否在真实生产环境站稳脚跟，关键不再只是单文件算法题跑分，而是跨多仓库依赖推理、自动化测试修复、工具调用稳定性以及推理延迟与 Token 成本的综合性价比。随着多巨头在 AI 编程底座上持续加码，软件研发范式正加速从“人写代码、AI 补全”演进为“人定架构与验收、AI 端到端交付”。'
      || char(10) || char(10)
      || '讨论引导：在日常编码和复杂技术方案设计中，你更看重模型的超长上下文推理深度，还是极速响应与更低的 API 调用成本？你准备第一时间实测 Grok 5 吗？'
      || char(10) || char(10)
      || '#人工智能 #AI编程 #SpaceX #软件工程'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- spacexsi.com: https://spacexsi.com/news/grok-5',
    'https://spacexsi.com/images/news-covers/cards/grok-5.png',
    '[{"url":"https://spacexsi.com/images/news-covers/cards/grok-5.png","alt":"SpaceX Super Intelligence 发布主打代码生成与知识工作的前沿模型 Grok 5 官方配图"}]',
    '["人工智能","AI编程","SpaceX","软件工程"]',
    'zh',
    0,
    0,
    '2027-01-01T06:02:00.000Z',
    '2027-01-01T06:02:00.000Z'
  ),
  (
    'trend_20270101_0600_snap_reaches_500m_us_teen_privacy_safety_settlement',
    'official_trends',
    'Snapchat 母公司 Snap 就美国青少年隐私与安全诉讼达成最高 5 亿美元和解'
      || char(10) || char(10)
      || '据英国《卫报》（The Guardian）报道，Snapchat 母公司 Snap 已就美国多起针对未成年人隐私保护与社交安全机制的集体诉讼达成和解协议，潜在赔付金额最高可达 5 亿美元，同时面临更严格的未成年人产品防护与合规整改要求。'
      || char(10) || char(10)
      || '深度观察：高达数亿美元的和解账单，标志着全球监管与司法体系正将“默认安全（Safety by Design）”和“隐私最小化”直接转化为社交平台的核心财务风险。过去社交产品普遍依赖无限下滑、阅后即焚、算法推荐与高频提醒来最大化青少年日活与留存，但这些增长飞轮如今正逐一受到年龄核验、默认私密账号、限制陌生人私信及关闭成瘾性推荐等合规红线的刚性约束。对内容与社交产品团队而言，将未成年人保护内嵌到推荐排序、身份校验与风控架构中，已成为全球化运营的生死线。'
      || char(10) || char(10)
      || '讨论引导：为了保护青少年隐私与心理健康，你支持社交平台强制引入严格的年龄验证与家长监护默认开关吗？这会不会反过来带来新的身份隐私担忧？'
      || char(10) || char(10)
      || '#隐私保护 #AI治理 #产品设计 #内容生态'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- The Guardian: https://www.theguardian.com/technology/2026/dec/30/snapchat-child-privacy-lawsuit-settlement',
    'https://i.guim.co.uk/img/media/e8a578d89c3d333db6d84fe7baf65980ebc54b3a/921_488_4491_3593/master/4491.jpg?width=1200&height=630&quality=85&auto=format&fit=crop&precrop=40:21,offset-x50,offset-y0&overlay-align=bottom%2Cleft&overlay-width=100p&overlay-base64=L2ltZy9zdGF0aWMvb3ZlcmxheXMvdGctZGVmYXVsdC5wbmc&enable=upscale&s=feddb38ee1e36ba40d114e0767120581',
    '[{"url":"https://i.guim.co.uk/img/media/e8a578d89c3d333db6d84fe7baf65980ebc54b3a/921_488_4491_3593/master/4491.jpg?width=1200&height=630&quality=85&auto=format&fit=crop&precrop=40:21,offset-x50,offset-y0&overlay-align=bottom%2Cleft&overlay-width=100p&overlay-base64=L2ltZy9zdGF0aWMvb3ZlcmxheXMvdGctZGVmYXVsdC5wbmc&enable=upscale&s=feddb38ee1e36ba40d114e0767120581","alt":"Snapchat 母公司 Snap 就美国青少年隐私与安全诉讼达成最高 5 亿美元和解新闻配图"}]',
    '["隐私保护","AI治理","产品设计","内容生态"]',
    'zh',
    0,
    0,
    '2027-01-01T06:03:00.000Z',
    '2027-01-01T06:03:00.000Z'
  ),
  (
    'trend_20270101_0600_india_sbi_digital_banking_restored_after_overnight_outage',
    'official_trends',
    '印度最大银行 SBI 数字银行服务隔夜宕机后恢复，股价承压引发金融系统韧性关注'
      || char(10) || char(10)
      || '据《印度教徒报》（The Hindu）报道，印度最大商业银行印度国家银行（SBI）在经历隔夜数字银行与在线支付服务中断后已逐步恢复正常，但受系统可用性波动影响，该行股价在交易日承压下行超 1%，再度引发市场对大型金融机构核心系统稳定性的高度关注。'
      || char(10) || char(10)
      || '深度观察：在高度无现金化与实时支付普及的市场中，头部国有大行的数字银行 App 与 UPI 通道本质上等同于国家级金融水电煤，任何一次跨夜停服都会在数亿储户端放大为信任震荡，并迅速传导至二级市场估值。大型传统银行在向云原生与高并发实时清算演进过程中，最大的架构痛点往往在于新旧核心账务系统紧耦合、变更窗口发布回滚慢以及异地多活切换未经过常态化混沌演练。唯有建设真正隔离的单元化架构、自动化熔断降级与全链路可观测性，才能将单点故障锁死在最小爆炸半径内。'
      || char(10) || char(10)
      || '讨论引导：平时遇到手机银行或常用支付通道突发宕机时，你的第一反应是备用卡救急还是担心资金安全？你觉得大型银行应该公开更透明的故障复盘报告吗？'
      || char(10) || char(10)
      || '#金融科技 #高可用架构 #金融安全 #企业运维'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- The Hindu: https://www.thehindu.com/business/Industry/sbi-digital-services-restored-after-overnight-outage-shares-slip-over-1/article71867774.ece',
    'https://th-i.thgim.com/public/incoming/u9gw9j/article71867822.ece/alternates/LANDSCAPE_1200/2026-02-09T051403Z_61520111_RC2XG0ARUMZB_RTRMADP_3_SBI-STOCKS.JPG',
    '[{"url":"https://th-i.thgim.com/public/incoming/u9gw9j/article71867822.ece/alternates/LANDSCAPE_1200/2026-02-09T051403Z_61520111_RC2XG0ARUMZB_RTRMADP_3_SBI-STOCKS.JPG","alt":"印度国家银行 SBI 数字银行服务隔夜宕机后恢复且股价承压新闻配图"}]',
    '["金融科技","高可用架构","金融安全","企业运维"]',
    'zh',
    0,
    0,
    '2027-01-01T06:04:00.000Z',
    '2027-01-01T06:04:00.000Z'
  ),
  (
    'trend_20270101_0600_new_zealand_police_system_hacked_sensitive_info_retrieved',
    'official_trends',
    '新西兰警方核心行动情报系统遭黑客攻击并窃取敏感信息，政务零信任防线受考'
      || char(10) || char(10)
      || '据新西兰国家广播电台（RNZ）报道，新西兰警方证实其内部核心行动情报系统遭到黑客侵入，攻击者已从系统中提取部分敏感信息。警方目前正联合网络安全应急机构全面评估外泄数据范围、溯源攻击路径并强化系统隔离。'
      || char(10) || char(10)
      || '深度观察：执法与政务情报系统一旦遭突破，其危害不仅限于数据资产本身，更可能危及在办案件线索、线人安全与一线警务人员隐私。长期以来，许多政务内网过度依赖“物理隔离”或“静态边界 VPN”，一旦终端被社工钓鱼突破或第三方运维接口存在未修补漏洞，攻击者便可凭借横向移动长驱直入。面向高敏政务核心库，必须彻底落实零信任微隔离、基于属性的动态最小权限（ABAC）、高危批量查询实时阻断以及全字段级审计水印，把“假设边界已被突破”作为安全设计的出发点。'
      || char(10) || char(10)
      || '讨论引导：面对日益专业化的国家级与勒索型网络攻击，你认为政务与执法数字化系统最薄弱的环节通常是软件漏洞、第三方外包运维，还是内部人员安全意识？'
      || char(10) || char(10)
      || '#网络安全 #数据泄露 #数字政务 #零信任'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- RNZ: https://www.rnz.co.nz/news/crime-and-justice/3372393/hackers-retrieve-information-in-attack-on-police-system',
    'https://media.rnztools.nz/rnz/image/upload/s--Zwe61uTO--/t_tohu-badge-facebook/f_auto/q_auto/4KBP4NB_78600356_l_jpg',
    '[{"url":"https://media.rnztools.nz/rnz/image/upload/s--Zwe61uTO--/t_tohu-badge-facebook/f_auto/q_auto/4KBP4NB_78600356_l_jpg","alt":"新西兰警方核心行动情报系统遭黑客入侵并窃取敏感信息新闻配图"}]',
    '["网络安全","数据泄露","数字政务","零信任"]',
    'zh',
    0,
    0,
    '2027-01-01T06:05:00.000Z',
    '2027-01-01T06:05:00.000Z'
  ),
  (
    'trend_20270101_0600_chemist_warehouse_nz_hack_personal_details_site_down',
    'official_trends',
    '新西兰连锁药房 Chemist Warehouse 遭黑客入侵，用户个人资料被访问且官网紧急下线'
      || char(10) || char(10)
      || '据新西兰主流媒体 Stuff 报道，知名大型连锁药房品牌 Chemist Warehouse 新西兰站点遭遇网络攻击，部分在线用户的个人资料已被黑客未授权访问。为阻断进一步数据外流并配合取证排查，企业已第一时间将官方网站紧急下线维护。'
      || char(10) || char(10)
      || '深度观察：医药零售电商兼具“高频消费会员库”与“健康购药敏感画像”双重特征，一直是数据窃取与撞库诈骗团伙的高价值靶点。紧急下线官网虽是典型的应急止损（Containment）动作，但也直接折射出部分零售电商在 Web 应用防火墙（WAF）、API 速率限制、数据库异常导出检测及敏感字段加密脱敏上的纵深防御不足。事件之后，除了快速修复入口漏洞，企业更需透明通知受影响用户防范定向钓鱼邮件与二次诈骗，并建立常态化红蓝对抗机制。'
      || char(10) || char(10)
      || '讨论引导：当日常高频使用的电商或医药平台发生用户资料泄露时，你会立即修改全网关联密码并注销账号，还是只要平台修复就继续使用？'
      || char(10) || char(10)
      || '#网络安全 #数据泄露 #隐私保护 #应急响应'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Stuff: https://www.stuff.co.nz/nz-news/361076148/chemist-warehouse-hack-personal-details-accessed-website-taken-down',
    'https://www.stuff.co.nz/media/images/9Tzi8ywRz924XE3uHaD6DZ3Ef+IdbOiYlvIROR5vlqUeRrexTocZGobKRJ9od%2Fgnk3B%2FCeKTmTAsIjj6Q0YaYVeh1LYsQl3tHdtAI3L7oZu2UfrVV+fI3BzJxBsu%2FPNYNnynSnaxIgQurWQ601xjcpv1XOPuPm4BykOzC%2FRN4Ae9lZ6QF2VgM6y4KAyGV+aHepYv1JkNjMMEM0123FbkO%2FWjwU%2F57yZ%2Fzw2QmNZDrbRA8yKFVOSnhzePbdEiRoC2d606ru7kFQEx4jTvtCKwfHZeknJVsacZFSfJJt7uA1z8KITpm%2F7hx%2F7wVa9jC08O0L1KQohJUkzh2XSQOcrUhJll1VeAQJw57c8ulaX30%2F9FTOYjj6CxT5T+oHmKFYkHoQXXbJwRYWvMF7eQl11TbLB5SvRYZt%2Fc9wl4PZmA5ICzWTMHgqivmrA2kNk58eFPtgTyeiteooStqY+RvMHxDTX5GLRF8YBdq1raRU4GDHksMONzkf+BOHPh+667Y+u7UrtN3OtwqJESJcJuMC+ZeA==',
    '[{"url":"https://www.stuff.co.nz/media/images/9Tzi8ywRz924XE3uHaD6DZ3Ef+IdbOiYlvIROR5vlqUeRrexTocZGobKRJ9od%2Fgnk3B%2FCeKTmTAsIjj6Q0YaYVeh1LYsQl3tHdtAI3L7oZu2UfrVV+fI3BzJxBsu%2FPNYNnynSnaxIgQurWQ601xjcpv1XOPuPm4BykOzC%2FRN4Ae9lZ6QF2VgM6y4KAyGV+aHepYv1JkNjMMEM0123FbkO%2FWjwU%2F57yZ%2Fzw2QmNZDrbRA8yKFVOSnhzePbdEiRoC2d606ru7kFQEx4jTvtCKwfHZeknJVsacZFSfJJt7uA1z8KITpm%2F7hx%2F7wVa9jC08O0L1KQohJUkzh2XSQOcrUhJll1VeAQJw57c8ulaX30%2F9FTOYjj6CxT5T+oHmKFYkHoQXXbJwRYWvMF7eQl11TbLB5SvRYZt%2Fc9wl4PZmA5ICzWTMHgqivmrA2kNk58eFPtgTyeiteooStqY+RvMHxDTX5GLRF8YBdq1raRU4GDHksMONzkf+BOHPh+667Y+u7UrtN3OtwqJESJcJuMC+ZeA==","alt":"新西兰连锁药房 Chemist Warehouse 遭黑客入侵导致个人资料被访问且官网下线配图"}]',
    '["网络安全","数据泄露","隐私保护","应急响应"]',
    'zh',
    0,
    0,
    '2027-01-01T06:06:00.000Z',
    '2027-01-01T06:06:00.000Z'
  ),
  (
    'trend_20270101_0600_apple_iphone_17_series_potential_price_hike_india',
    'official_trends',
    '苹果 iPhone 17 系列在印度市场或将上调售价 1 万至 2 万卢比，供应链成本压力显现'
      || char(10) || char(10)
      || '据印度新闻平台 Inshorts 报道，受元器件采购成本上行、先进制程芯片与存储颗粒涨价以及区域汇率波动等多重因素叠加影响，苹果 iPhone 17 系列在印度市场的零售价格或将面临 10,000 至 20,000 卢比的上调空间，引发当地消费电子市场广泛讨论。'
      || char(10) || char(10)
      || '深度观察：过去几年苹果持续加码印度本土组装布局，本意是通过关税优惠与产能多元化对冲地缘风险并拉动新兴市场份额，但智能手机 BOM（物料清单）中最核心的先进制程 SoC、高容量 LPDDR5X/NAND 存储及 AI 端侧算力配套硬件仍高度依赖东亚与全球上游晶圆厂。当 AI 服务器需求虹吸上游存储与先进封装产能时，消费电子终端被迫承受成本外溢。对高价格敏感度的新兴市场而言，提价策略将直接考验苹果在高端心智溢价与分期金融补贴之间的精细平衡。'
      || char(10) || char(10)
      || '讨论引导：如果新一代旗舰智能手机因为芯片和存储成本上涨而明显提价，你会选择延长现有手机的使用周期，还是转向性价比更高的中高端机型？'
      || char(10) || char(10)
      || '#苹果 #智能手机 #消费电子 #半导体供应链'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Inshorts: https://inshorts.com/en/news/iphones-may-get-costlier-in-india-1798557306339',
    'https://media.inshorts.com/inshorts/images/v1/variants/jpg/l/2026/12_dec/29_tue/img_1798555367071_257.jpg',
    '[{"url":"https://media.inshorts.com/inshorts/images/v1/variants/jpg/l/2026/12_dec/29_tue/img_1798555367071_257.jpg","alt":"苹果 iPhone 17 系列在印度市场传出可能上调售价 1 万至 2 万卢比新闻配图"}]',
    '["苹果","智能手机","消费电子","半导体供应链"]',
    'zh',
    0,
    0,
    '2027-01-01T06:07:00.000Z',
    '2027-01-01T06:07:00.000Z'
  ),
  (
    'trend_20270101_0600_lord_of_the_rings_crossover_fortnite_next_update',
    'official_trends',
    '《指环王》顶级奇幻 IP 联动即将登陆《堡垒之夜》下一轮版本更新'
      || char(10) || char(10)
      || '据游戏媒体 Nintendo Life 报道，经典奇幻巨著《指环王》（The Lord of the Rings）正式确认与 Epic Games 旗下热门游戏《堡垒之夜》（Fortnite）展开重磅跨界联动，相关角色外观、主题道具及玩法内容预计将在下一轮版本更新中陆续上线。'
      || char(10) || char(10)
      || '深度观察：《堡垒之夜》早已从单一战术竞技游戏演变为全球最大的“实时交互式数字娱乐平台”，而不断吸纳电影、动漫、音乐与经典文学顶级 IP，正是其维持长青生命周期（GaaS）的核心引擎。从游戏工程与内容生态视角看，高频引入风格迥异的外部 IP 背后，需要高度模块化的资产管线、跨平台统一着色器规范以及灵活的赛季活动热更新架构支撑。当经典奇幻世界观与年轻世代的沙盒社交空间深度融合，既能盘活老牌 IP 的数字变现，也再次证明“平台化+生态联动”在内容产业的强劲护城河。'
      || char(10) || char(10)
      || '讨论引导：对于《指环王》这类经典史诗 IP 登陆《堡垒之夜》展开联动，你是期待在游戏里体验中土世界元素，还是觉得不同画风混搭有些出戏？'
      || char(10) || char(10)
      || '#游戏IP #游戏开发 #内容生态 #开放世界'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Nintendo Life: https://www.nintendolife.com/news/2026/12/the-lord-of-the-rings-journeys-into-fortnites-next-update',
    'https://images.nintendolife.com/d9d840401e03d/1280x720.jpg',
    '[{"url":"https://images.nintendolife.com/d9d840401e03d/1280x720.jpg","alt":"经典奇幻 IP 指环王即将联动登陆堡垒之夜下一轮版本更新游戏配图"}]',
    '["游戏IP","游戏开发","内容生态","开放世界"]',
    'zh',
    0,
    0,
    '2027-01-01T06:08:00.000Z',
    '2027-01-01T06:08:00.000Z'
  ),
  (
    'trend_20270101_0600_npr_2026_year_in_ai_agents_and_record_ipos',
    'official_trends',
    'NPR 盘点 2026 年 AI 转折时刻：从智能体越界争议到 AI 巨头破纪录上市潮'
      || char(10) || char(10)
      || '据美国国家公共电台（NPR）年终深度专题盘点，2026 年成为人工智能发展的关键分水岭——一方面，具备自主规划与工具执行能力的 AI Agent 加速渗透办公与个人生活，但也接连引发权限越界与责任归属争议；另一方面，头部 AI 实验室掀起破纪录 IPO 上市潮，行业全面进入公开市场业绩大考阶段。'
      || char(10) || char(10)
      || '深度观察：回顾 2026 年 AI 演进轨迹，技术重心已经彻底告别单纯比拼“聊天流畅度”的 1.0 阶段，步入“自主执行（Agentic）”与“资本闭环”双轮驱动的深水区。当智能体获得读写邮件、操作浏览器、调用支付或提交代码的实际权限后，提示词注入（Prompt Injection）与不可预测的链式动作将把安全边界从内容合规升级为系统执行沙箱治理。与此同时，上市潮意味着华尔街不再只为算力故事买单，2027 年 AI 企业必须用真实的推理毛利率、企业续费率与可量化 ROI 证明长期价值。'
      || char(10) || char(10)
      || '讨论引导：回看刚刚过去的 2026 年，哪一个 AI 突破或争议事件给你留下的印象最深？进入 2027 年，你最希望 AI Agent 帮你彻底接管哪项繁琐工作？'
      || char(10) || char(10)
      || '#人工智能 #AIAgent #AI治理 #资本市场'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- NPR: https://www.npr.org/2026/12/31/nx-s1-6085750/2026-year-in-ai',
    'https://npr.brightspotcdn.com/dims3/default/strip/false/crop/6307x3548+0+329/resize/1400/quality/85/format/webp/?url=https%3A%2F%2Fnpr-production-npr.s3.us-east-1.amazonaws.com%2Fbrightspot%2F48%2Fdb%2F804368ac4591b22c04a1bb13fdc0%2Fap26361049086126.jpg',
    '[{"url":"https://npr.brightspotcdn.com/dims3/default/strip/false/crop/6307x3548+0+329/resize/1400/quality/85/format/webp/?url=https%3A%2F%2Fnpr-production-npr.s3.us-east-1.amazonaws.com%2Fbrightspot%2F48%2Fdb%2F804368ac4591b22c04a1bb13fdc0%2Fap26361049086126.jpg","alt":"NPR 盘点 2026 年人工智能转折时刻涵盖 AI 智能体与科技巨头 IPO 新闻配图"}]',
    '["人工智能","AIAgent","AI治理","资本市场"]',
    'zh',
    0,
    0,
    '2027-01-01T06:09:00.000Z',
    '2027-01-01T06:09:00.000Z'
  ),
  (
    'trend_20270101_0600_hyundai_kia_80m_anti_theft_settlement_missouri',
    'official_trends',
    '现代与起亚就车辆防盗安全漏洞达成 8000 万美元全美和解，密苏里州获赔 120 万美元'
      || char(10) || char(10)
      || '据美国地方媒体 KOMU 8 报道，现代（Hyundai）与起亚（Kia）就部分车型因未标配电子防盗芯片（Engine Immobilizer）引发全美大规模车辆失窃潮一事，与多州检方达成总额 8000 万美元的全国性和解协议，其中密苏里州将获得 120 万美元专项赔付用于消费者补偿与执法支持。'
      || char(10) || char(10)
      || '深度观察：这起旷日持久的汽车防盗风波，堪称消费制造业“为节省单车几十美元硬件成本而付出天价品牌与合规代价”的经典反面教材。在短视频社交平台极速放大漏洞利用手法的时代，物理层面的防盗减配不再是隐蔽的边缘缺陷，而会在极短时间内演变为波及全美城市治安、保险拒保与集体诉讼的系统性危机。随着汽车全面步入软件定义汽车（SDV）与车联网时代，整车厂在硬件安全模块（HSM）、防盗认证与 OTA 应急修补上的前置投入，早已是不可妥协的安全底线。'
      || char(10) || char(10)
      || '讨论引导：买车时你会特别留意车辆的电子防盗机制、车联网安全认证或 OTA 安全更新承诺吗？你觉得对这类明显的安全减配，8000 万美元的罚单够有威慑力吗？'
      || char(10) || char(10)
      || '#汽车产业 #供应链安全 #公共安全 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- KOMU 8: https://www.komu.com/news/state/missouri-secures-1-2-million-from-nationwide-hyundai-and-kia-settlement/article_c7e4aa5f-0bde-47c2-a5f0-d23295423c3f.html',
    'https://bloximages.newyork1.vip.townnews.com/komu.com/content/tncms/assets/v3/editorial/c/7e/c7e4aa5f-0bde-47c2-a5f0-d23295423c3f/6b353febc248f.preview.png?crop=1652%2C867%2C0%2C28&resize=1200%2C630&order=crop%2Cresize',
    '[{"url":"https://bloximages.newyork1.vip.townnews.com/komu.com/content/tncms/assets/v3/editorial/c/7e/c7e4aa5f-0bde-47c2-a5f0-d23295423c3f/6b353febc248f.preview.png?crop=1652%2C867%2C0%2C28&resize=1200%2C630&order=crop%2Cresize","alt":"现代与起亚就车辆防盗安全漏洞达成 8000 万美元全美和解协议新闻配图"}]',
    '["汽车产业","供应链安全","公共安全","行业观察"]',
    'zh',
    0,
    0,
    '2027-01-01T06:10:00.000Z',
    '2027-01-01T06:10:00.000Z'
  ),
  (
    'trend_20270101_0600_taiwan_2026_gdp_1_trillion_ai_semiconductor_boom',
    'official_trends',
    'AI 与半导体强劲拉动台湾 2026 年名目 GDP 突破 1 万亿美元，台股市值创 143 兆元新高'
      || char(10) || char(10)
      || '据台湾媒体《风传媒》报道，受全球人工智能算力基建狂飙及先进制程晶圆代工、CoWoS 封装与 AI 服务器供应链出货强劲拉动，台湾 2026 年名目 GDP 历史性突破 1 万亿美元大关，台北股市总市值亦同步攀升至 143 兆新台币的新高纪录。'
      || char(10) || char(10)
      || '深度观察：单一经济体在短周期内实现宏观总量与资本市场市值的双重跃升，直观印证了全球 AI 硬件产业链高度集中的结构性红利。从先进制程芯片、高带宽内存互联封装到液冷散热与整机代工，AI 算力军备竞赛将巨额资本开支精准传导至上游核心制造节点。不过，高集中度增长同样伴随着周期波动与结构失衡风险——如何在算力资本开支高景气窗口期，同步夯实电网电力供给韧性、扩大非科技传统产业的数字化溢价并防范地缘关税冲击，将决定下一阶段增长的含金量。'
      || char(10) || char(10)
      || '讨论引导：展望 2027 年，你认为全球 AI 算力与半导体资本开支还能继续维持高速扩张，还是会随着下游软件变现节奏迎来阶段性消化调整？'
      || char(10) || char(10)
      || '#半导体 #人工智能 #全球经济 #资本市场'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- 風傳媒: https://www.storm.mg/article/11195512',
    'https://images.storm.mg/i/w_1600,h_900,g_sm,s_jpeg/gallery/2274467/8RoegIGWOs6lxseQVamJq0elRt9uHIN2rKbWa4DO.jpg',
    '[{"url":"https://images.storm.mg/i/w_1600,h_900,g_sm,s_jpeg/gallery/2274467/8RoegIGWOs6lxseQVamJq0elRt9uHIN2rKbWa4DO.jpg","alt":"AI 与半导体产业拉动台湾 2026 年名目 GDP 突破 1 万亿美元与台股市值创新高配图"}]',
    '["半导体","人工智能","全球经济","资本市场"]',
    'zh',
    0,
    0,
    '2027-01-01T06:11:00.000Z',
    '2027-01-01T06:11:00.000Z'
  ),
  (
    'trend_20270101_0600_taoyuan_airport_cathay_cx407_10_hour_delay_kiosks',
    'official_trends',
    '2027 元旦桃园机场国泰航空 CX407 机务故障延误逾 10 小时，自助报到设备暂关'
      || char(10) || char(10)
      || '据 TVBS 新闻报道，2027 年元旦假期出行高峰期间，国泰航空由台北桃园机场起飞的 CX407 航班因突发机务故障大幅延误超过 10 小时，现场一度暂停部分自助报到机台以集中引导旅客改签与分流，大批假期旅客行程受到连锁影响。'
      || char(10) || char(10)
      || '深度观察：节假日航空枢纽最怕的不是单架飞机出现机械告警，而是“机务排故不确定性”叠加“地面值机与改签信息流拥堵”所引发的级联雪崩。自助值机终端在常态下极大提升了吞吐效率，但在超长延误与大规模签转场景下，由于涉及联程航班保护、行李退运重挂与餐宿补偿核销，系统往往不得不回退至人工柜台兜底。提升枢纽机场的韧性，需要航司与机场在旅客端推送更透明的动态预计起飞窗口（ETD）、自助一键改签与自动化餐券发放能力，用数字化分流缓解现场焦虑。'
      || char(10) || char(10)
      || '讨论引导：你在节假日坐飞机遇到过超长时间延误吗？遇到航班突变时，你觉得航司做好“实时透明告知原因”更重要，还是快速提供一键自助改签通道更实用？'
      || char(10) || char(10)
      || '#航空出行 #应急响应 #基础设施 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- TVBS新聞: https://news.tvbs.com.tw/life/4073804',
    'https://news-images.tvbs.com.tw/api/v1/image/01a2c739-d4fb-7d0e-bc4e-480e38f31b0c.jpg?t=16x9&c=0,407,7800,4795&w=1200&h=675',
    '[{"url":"https://news-images.tvbs.com.tw/api/v1/image/01a2c739-d4fb-7d0e-bc4e-480e38f31b0c.jpg?t=16x9&c=0,407,7800,4795&w=1200&h=675","alt":"2027 年元旦桃园机场国泰航空 CX407 航班因机务故障延误逾 10 小时新闻配图"}]',
    '["航空出行","应急响应","基础设施","行业观察"]',
    'zh',
    0,
    0,
    '2027-01-01T06:12:00.000Z',
    '2027-01-01T06:12:00.000Z'
  ),
  (
    'trend_20270101_0600_two_f16_jets_collide_tucson_airport_pilots_eject',
    'official_trends',
    '两架 F-16 战机在美国亚利桑那州图森机场跑道相撞起火，两名飞行员安全弹射'
      || char(10) || char(10)
      || '据英国广播公司（BBC）报道，两架 F-16 战斗机在美国亚利桑那州图森机场跑道区域发生相撞并起火冒烟，所幸机上两名飞行员在危急关头果断启动零-零弹射座椅安全逃生，机场应急消防力量迅速赶赴现场扑灭火势并封锁涉事跑道展开事故调查。'
      || char(10) || char(10)
      || '深度观察：军民合用机场或高密度训练基地的跑道与滑行道区域，历来是航空地面防侵入（Runway Incursion）管理的重中之重。双机编队起降间隔极短，对塔台指令复诵精度、地面场面监视雷达（ASDE-X）告警以及飞行员态势感知提出了极高要求。此次两名飞行员在地面/低速极端工况下成功弹射保命，一方面验证了现代弹射救生系统在零高度零速度包线下的高可靠工程冗余，另一方面也促使军民航管理方重新审视密集训练场站的地面防撞预警与应急联动响应机制。'
      || char(10) || char(10)
      || '讨论引导：近年来机场跑道侵入与地面刮碰事件屡见报端，你认为在繁忙军民合用机场强制普及自动化跑道防撞灯光与实时地面雷达告警系统有多紧迫？'
      || char(10) || char(10)
      || '#航空出行 #公共安全 #应急响应 #基础设施'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- BBC: https://www.bbc.co.uk/news/videos/cmq880kd3g8go',
    'https://ichef.bbci.co.uk/ace/branded_news/1200/cpsprodpb/5a33/live/4c356580-0496-11f2-857b-116d6e26972c.jpg',
    '[{"url":"https://ichef.bbci.co.uk/ace/branded_news/1200/cpsprodpb/5a33/live/4c356580-0496-11f2-857b-116d6e26972c.jpg","alt":"两架 F-16 战机在美国亚利桑那州图森机场跑道相撞起火且飞行员安全弹射新闻配图"}]',
    '["航空出行","公共安全","应急响应","基础设施"]',
    'zh',
    0,
    0,
    '2027-01-01T06:13:00.000Z',
    '2027-01-01T06:13:00.000Z'
  ),
  (
    'trend_20270101_0600_taiwan_2027_digital_culture_points_instant_credit',
    'official_trends',
    '台湾 2027 年元旦起开放申领最高 2400 元数字化文化币，符合资格即时入账'
      || char(10) || char(10)
      || '据《风传媒》报道，台湾 2027 年新一轮数字化文化币自元旦起正式开放线上申领，符合年龄资格的青少年群体可通过专属 App 完成实名核验并即时领取最高 2400 元额度，直接用于购书、观影、演出及艺文场馆消费，助力文化消费市场开门红。'
      || char(10) || char(10)
      || '深度观察：定向电子消费券与数字化文化补贴，正成为各地数字政务与财政精准投放的成熟范式。相较于传统纸质代金券高昂的印制核销成本与黄牛套现隐患，基于实名钱包与限定商户白名单的数字化发放架构，能够实现“申领即入账、扫码即核销、资金实时清分”，同时沉淀细粒度的文化消费流向数据以反哺政策评估。但面对元旦零点集中涌入的峰值并发流量，后台身份认证网关、限流排队机制与防刷单风控策略的稳定性，仍是决定民众数字化政务体验口碑的关键。'
      || char(10) || char(10)
      || '讨论引导：如果给你一笔只能用于阅读、观影、看展或现场演出的定向数字文化消费金，你会优先花在买书、看电影还是线下演出上？'
      || char(10) || char(10)
      || '#数字政务 #数字化转型 #金融科技 #内容生态'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- 風傳媒: https://www.storm.mg/lifestyle/11196011',
    'https://images.storm.mg/i/w_1600,h_900,g_sm,s_jpg/gallery/2054383/VBWcmTGyhrD4rYAlCCu5uUvyKei8Ny61ky9TzFTW.jpg',
    '[{"url":"https://images.storm.mg/i/w_1600,h_900,g_sm,s_jpg/gallery/2054383/VBWcmTGyhrD4rYAlCCu5uUvyKei8Ny61ky9TzFTW.jpg","alt":"台湾 2027 年元旦起开放申领最高 2400 元数字化文化币即时入账配图"}]',
    '["数字政务","数字化转型","金融科技","内容生态"]',
    'zh',
    0,
    0,
    '2027-01-01T06:14:00.000Z',
    '2027-01-01T06:14:00.000Z'
  ),
  (
    'trend_20270101_0600_philippines_bsp_puts_5_major_banks_crisis_watch',
    'official_trends',
    '菲律宾央行（BSP）将五大主要商业银行纳入危机应急处置重点观察名单'
      || char(10) || char(10)
      || '据菲律宾主流媒体 Philstar.com 报道，菲律宾中央银行（BSP）宣布将国内五家主要商业银行纳入危机应急准备与处置能力重点观察名单，要求相关系统重要性机构进一步完善极端流动性压力、运营中断及金融危机场景下的恢复与处置预案（RRP）。'
      || char(10) || char(10)
      || '深度观察：在数字化银行与实时跨行转账普及的今天，储户挤兑不再需要去线下网点排队，往往在社交媒体谣言与手机 App 一键划转的叠加下数小时内即可演变为系统性流动性冲击。菲律宾央行前置强化头部银行的危机处置演练，正是顺应国际巴塞尔协议与金融稳定理事会（FSB）的审慎监管趋势——不仅检验资本充足率与拨备覆盖，更着重审查核心支付清算系统的业务连续性（BCP）、极端行情下的资产快速处置能力以及跨部门紧急流动性支持通道，力求防患于未然。'
      || char(10) || char(10)
      || '讨论引导：在数字银行资金秒级流转的时代，你认为央行提前公开点名并强化大行危机演练，是能增强储户信心，还是容易引发市场过度联想？'
      || char(10) || char(10)
      || '#金融安全 #金融科技 #资本市场 #应急响应'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Philstar.com: https://www.philstar.com/business/2027/01/01/2580234/bsp-puts-5-major-banks-watch-crisis-readiness',
    'https://media.philstar.com/photos/2026/12/31/bs_2026-12-31_16-55-31.jpg',
    '[{"url":"https://media.philstar.com/photos/2026/12/31/bs_2026-12-31_16-55-31.jpg","alt":"菲律宾央行 BSP 将五大主要商业银行纳入危机应急处置重点观察名单新闻配图"}]',
    '["金融安全","金融科技","资本市场","应急响应"]',
    'zh',
    0,
    0,
    '2027-01-01T06:15:00.000Z',
    '2027-01-01T06:15:00.000Z'
  ),
  (
    'trend_20270101_0600_malaysia_jpj_cracks_down_luxury_car_road_tax_loophole',
    'official_trends',
    '马来西亚陆路交通局元旦起严打豪车跨区续缴路税漏洞，违规者面临五倍罚款'
      || char(10) || char(10)
      || '据马来西亚主流媒体 The Star 报道，马来西亚陆路交通局（JPJ）自 2027 年 1 月 1 日起启动专项严查行动，重点打击豪华车车主利用区域费率差异跨区续缴路税的套利漏洞，明确违规者将面临高达五倍差额的重罚及相应行政追责。'
      || char(10) || char(10)
      || '深度观察：区域差异化税费政策在纸质登记与数据孤岛时代极易催生“跨区注册套利”灰色地带，但随着电子路税、车牌自动识别（ANPR）与跨州车辆登记数据库全面联网，这类套利漏洞正被数字政务精准封堵。通过打通车辆日常通行轨迹、保险保单地址、年检站点与税务登记信息的交叉比对，交通监管部门无需投入海量路面警力即可自动筛查高风险异常车辆。这既是对税收公平性的制度纠偏，也是传统交管部门借助数据治理降本增效的典型缩影。'
      || char(10) || char(10)
      || '讨论引导：随着电子车牌、智慧交管和跨区数据库打通，你觉得这种依靠数据比对精准堵住税费漏洞、重罚违规套利的做法，是否能有效提升公共治理公平性？'
      || char(10) || char(10)
      || '#数字政务 #汽车产业 #数字化转型 #公共安全'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- The Star: https://www.thestar.com.my/news/nation/2027/01/01/luxury-vehicle-owners-renewing-licences-outside-designated-region-to-face-heavy-fines',
    'https://apicms.thestar.com.my/uploads/images/2027/01/01/4288405.jpg',
    '[{"url":"https://apicms.thestar.com.my/uploads/images/2027/01/01/4288405.jpg","alt":"马来西亚陆路交通局元旦起严打豪车跨区续缴路税漏洞并处以高额罚款新闻配图"}]',
    '["数字政务","汽车产业","数字化转型","公共安全"]',
    'zh',
    0,
    0,
    '2027-01-01T06:16:00.000Z',
    '2027-01-01T06:16:00.000Z'
  ),
  (
    'trend_20270101_0600_southern_california_new_year_storm_evacuation_orders',
    'official_trends',
    '潜在灾难性新年风暴逼近美国南加州，多地发布撤离令防范山洪泥石流与龙卷风'
      || char(10) || char(10)
      || '据英国《卫报》（The Guardian）报道，一场强度罕见的太平洋冬季风暴正携强降雨与强对流系统在新年之际逼近美国南加州，当地气象与应急部门警告其具备潜在灾难性破坏力，已对多处低洼及山火过火区发布紧急撤离令，全力防范城市内涝、泥石流及局地龙卷风风险。'
      || char(10) || char(10)
      || '深度观察：南加州近年来反复遭遇“极旱山火—强降雨大气河—泥石流次生灾害”的复合气候链条，地表植被在山火后失去固土蓄水能力，令短时强降雨的致灾阈值大幅降低。面对日益极端的冬季大气河系统，单纯依靠传统防洪堤坝已捉襟见肘，城市应急体系正越来越依赖高分辨率数值气象与 AI 降雨短临预测模型、实时土壤含水量传感网络以及基于地理围栏的精准撤离警报推送，将防灾关口从灾后抢险前移至灾前小时级精准疏散。'
      || char(10) || char(10)
      || '讨论引导：在极端气候事件愈发频繁的背景下，你觉得城市防灾最该优先投入的是地下排水与防洪硬件扩容，还是更精准的 AI 气象预警与应急撤离体系？'
      || char(10) || char(10)
      || '#极端天气 #气候科技 #公共安全 #应急响应'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- The Guardian: https://www.theguardian.com/us-news/2026/dec/31/southern-california-storm-new-year',
    'https://i.guim.co.uk/img/media/96ebfc93135187c09831d41447470593efac5840/598_0_2403_1923/master/2403.jpg?width=1200&height=630&quality=85&auto=format&fit=crop&precrop=40:21,offset-x50,offset-y0&overlay-align=bottom%2Cleft&overlay-width=100p&overlay-base64=L2ltZy9zdGF0aWMvb3ZlcmxheXMvdGctZGVmYXVsdC5wbmc&enable=upscale&s=68874af9b7af8d4cedf602f3165502c3',
    '[{"url":"https://i.guim.co.uk/img/media/96ebfc93135187c09831d41447470593efac5840/598_0_2403_1923/master/2403.jpg?width=1200&height=630&quality=85&auto=format&fit=crop&precrop=40:21,offset-x50,offset-y0&overlay-align=bottom%2Cleft&overlay-width=100p&overlay-base64=L2ltZy9zdGF0aWMvb3ZlcmxheXMvdGctZGVmYXVsdC5wbmc&enable=upscale&s=68874af9b7af8d4cedf602f3165502c3","alt":"潜在灾难性新年风暴逼近美国南加州多地发布紧急撤离令新闻配图"}]',
    '["极端天气","气候科技","公共安全","应急响应"]',
    'zh',
    0,
    0,
    '2027-01-01T06:17:00.000Z',
    '2027-01-01T06:17:00.000Z'
  ),
  (
    'trend_20270101_0600_queensland_tropical_low_downgraded_flash_flood_warning',
    'official_trends',
    '澳大利亚昆士兰北部热带低压降级后强降雨持续，局部山洪预警维持'
      || char(10) || char(10)
      || '据英国《卫报》（The Guardian）报道，尽管影响澳大利亚昆士兰北部的热带低压系统发展为热带气旋的概率已明显下降并获降级评估，但系统残余云团仍在该地区引发持续性强降雨，气象与应急部门继续维持局部山洪暴发预警，提醒沿河与低洼社区保持高度戒备。'
      || char(10) || char(10)
      || '深度观察：气象灾害防控中存在一个极易被忽视的认知误区——公众往往将“气旋降级或未登陆”等同于危险解除，却忽略了滞留型热带低压携带的巨量暖湿水汽同样能制造破纪录的局地暴雨与山洪。昆士兰北部地广人稀、公路干线与供电走廊穿越大量河谷与低洼盆地，一旦强降雨引发道路冲毁与桥梁漫水，极易形成孤岛效应。这就要求水文气象预警系统不仅播报风力等级，更应联动流域水位传感器与交通导航地图，实现积水路段与断电风险的实时可视化避险引导。'
      || char(10) || char(10)
      || '讨论引导：遇到台风或热带低压“降级但暴雨不停”的天气时，你平时会通过哪些渠道关注家附近的实时雨量、路面积水和山洪预警信息？'
      || char(10) || char(10)
      || '#极端天气 #气候科技 #应急响应 #基础设施'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- The Guardian: https://www.theguardian.com/australia-news/2026/dec/28/queensland-tropical-low-downgraded-cyclone-unlikely-weather',
    'https://i.guim.co.uk/img/media/1eba36fe1929361c90668a7f36d77ac54d921e32/61_0_1149_919/master/1149.jpg?width=1200&height=630&quality=85&auto=format&fit=crop&precrop=40:21,offset-x50,offset-y0&overlay-align=bottom%2Cleft&overlay-width=100p&overlay-base64=L2ltZy9zdGF0aWMvb3ZlcmxheXMvdGctZGVmYXVsdC5wbmc&enable=upscale&s=5514eb72ae175ab080018b3f4d12b07d',
    '[{"url":"https://i.guim.co.uk/img/media/1eba36fe1929361c90668a7f36d77ac54d921e32/61_0_1149_919/master/1149.jpg?width=1200&height=630&quality=85&auto=format&fit=crop&precrop=40:21,offset-x50,offset-y0&overlay-align=bottom%2Cleft&overlay-width=100p&overlay-base64=L2ltZy9zdGF0aWMvb3ZlcmxheXMvdGctZGVmYXVsdC5wbmc&enable=upscale&s=5514eb72ae175ab080018b3f4d12b07d","alt":"澳大利亚昆士兰北部热带低压降级后强降雨持续并维持局部山洪预警新闻配图"}]',
    '["极端天气","气候科技","应急响应","基础设施"]',
    'zh',
    0,
    0,
    '2027-01-01T06:18:00.000Z',
    '2027-01-01T06:18:00.000Z'
  ),
  (
    'trend_20270101_0600_hiroshima_shrine_tree_collapse_new_year_injures_three',
    'official_trends',
    '日本广岛福山草户稻荷神社新年初诣突发大树倒塌压毁灯笼，致 3 名参拜者受伤送医'
      || char(10) || char(10)
      || '据日本《读卖新闻》报道，2027 年元旦新年初诣人流高峰期间，广岛县福山市著名的草户稻荷神社境内突发一棵高大树木倒塌事故，倒下树干砸毁沿途石灯笼并波及排队参拜民众，造成 3 名参拜者受伤送医救治，当地警方与消防部门随即封锁事发区域展开安全排查。'
      || char(10) || char(10)
      || '深度观察：古刹神社、历史景区与城市公园在节庆高峰承载着极高瞬时人流密度，但其周边老龄古树根系腐朽、土壤松动以及石质构筑物风化等隐蔽隐患，往往在日常静态巡检中难以被肉眼察觉。在大型文旅与民俗活动安全管理中，正逐步引入声波断层扫描古树健康体检、倾斜角物联网传感器以及人流热力实时疏导等精细化巡检手段；同时，景区在节前必须落实高危枯枝清理与硬隔离缓冲带，避免自然老化隐患在高密度人群聚集节点演变为意外伤亡。'
      || char(10) || char(10)
      || '讨论引导：元旦春节期间去热门景区、古建庙宇或公园祈福游玩时，你最在意主办方在哪些细节上的安全保障——人流限流疏导、老旧设施排查，还是现场医疗应急响应？'
      || char(10) || char(10)
      || '#公共安全 #应急响应 #基础设施 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- 読売新聞: https://www.yomiuri.co.jp/national/20270101-GYT1T00109/',
    'https://www.yomiuri.co.jp/media/2027/01/20270101-GYT1I00110-1.jpg?type=ogp',
    '[{"url":"https://www.yomiuri.co.jp/media/2027/01/20270101-GYT1I00110-1.jpg?type=ogp","alt":"日本广岛福山草户稻荷神社新年初诣突发大树倒塌砸毁灯笼致 3 人受伤现场配图"}]',
    '["公共安全","应急响应","基础设施","行业观察"]',
    'zh',
    0,
    0,
    '2027-01-01T06:19:00.000Z',
    '2027-01-01T06:19:00.000Z'
  ),
  (
    'trend_20270101_0600_world_enters_2027_geopolitics_ai_risks_governance',
    'official_trends',
    '全球多地迈入 2027 年：回顾 2026 地缘动荡、AI 风险与全球治理新挑战'
      || char(10) || char(10)
      || '据美国全国广播公司新闻台（NBC News）跨年专题报道，随着全球多地陆续迎来 2027 年新年钟声，国际社会在欢庆之余普遍回望极不平静的 2026 年——地区地缘冲突延宕、全球经贸与政治格局重塑，以及生成式 AI 迅猛扩张带来的虚假信息、就业冲击与治理难题，正共同塑造新一年的核心议程。'
      || char(10) || char(10)
      || '深度观察：步入 2027 年，技术演进与地缘宏观变量已深度交织，很难再将科技行业视作脱离宏观环境的孤岛。一方面，前沿大模型、先进芯片与跨境数据流已成为大国战略博弈与产业政策的核心抓手，供应链合规、算力主权与出口管制常态化正在重塑全球科技企业的研发与部署版图；另一方面，深度伪造内容、自动化网络攻击与算法治理分歧也迫切呼唤跨国技术标准与透明审计机制。对开发者与企业决策者而言，在不确定性中保持架构弹性与合规前瞻性，将是 2027 年的必修课。'
      || char(10) || char(10)
      || '讨论引导：正式迈入 2027 年，面对快速演进的 AI 技术与复杂多变的全球宏观环境，你对新一年最期待的变化是什么，又最关注哪项风险挑战？'
      || char(10) || char(10)
      || '#AI治理 #人工智能 #全球经济 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- NBC News: https://www.nbcnews.com/world/north-america/new-year-eve-day-iran-war-ukraine-russia-ai-political-upheaval-trump-rcna617207',
    'https://media-cldnry.s-nbcnews.com/image/upload/t_nbcnews-fp-1200-630,f_auto,q_auto:best/rockcms/2026-12/261231-new-yrs-rs-169a1c.jpg',
    '[{"url":"https://media-cldnry.s-nbcnews.com/image/upload/t_nbcnews-fp-1200-630,f_auto,q_auto:best/rockcms/2026-12/261231-new-yrs-rs-169a1c.jpg","alt":"全球多地迈入 2027 年回顾 2026 地缘动荡与 AI 治理挑战新闻配图"}]',
    '["AI治理","人工智能","全球经济","行业观察"]',
    'zh',
    0,
    0,
    '2027-01-01T06:20:00.000Z',
    '2027-01-01T06:20:00.000Z'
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
  'trend_20270101_0600_plaud_ai_recorder_intruder_customer_recordings_transcripts',
  'trend_20270101_0600_spacex_super_intelligence_releases_grok_5_coding_work',
  'trend_20270101_0600_snap_reaches_500m_us_teen_privacy_safety_settlement',
  'trend_20270101_0600_india_sbi_digital_banking_restored_after_overnight_outage',
  'trend_20270101_0600_new_zealand_police_system_hacked_sensitive_info_retrieved',
  'trend_20270101_0600_chemist_warehouse_nz_hack_personal_details_site_down',
  'trend_20270101_0600_apple_iphone_17_series_potential_price_hike_india',
  'trend_20270101_0600_lord_of_the_rings_crossover_fortnite_next_update',
  'trend_20270101_0600_npr_2026_year_in_ai_agents_and_record_ipos',
  'trend_20270101_0600_hyundai_kia_80m_anti_theft_settlement_missouri',
  'trend_20270101_0600_taiwan_2026_gdp_1_trillion_ai_semiconductor_boom',
  'trend_20270101_0600_taoyuan_airport_cathay_cx407_10_hour_delay_kiosks',
  'trend_20270101_0600_two_f16_jets_collide_tucson_airport_pilots_eject',
  'trend_20270101_0600_taiwan_2027_digital_culture_points_instant_credit',
  'trend_20270101_0600_philippines_bsp_puts_5_major_banks_crisis_watch',
  'trend_20270101_0600_malaysia_jpj_cracks_down_luxury_car_road_tax_loophole',
  'trend_20270101_0600_southern_california_new_year_storm_evacuation_orders',
  'trend_20270101_0600_queensland_tropical_low_downgraded_flash_flood_warning',
  'trend_20270101_0600_hiroshima_shrine_tree_collapse_new_year_injures_three',
  'trend_20270101_0600_world_enters_2027_geopolitics_ai_risks_governance'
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
    'tt_20270101_0600_plaud_ai_recorder_intruder_customer_recordings_transcripts',
    '2027-01-01:SG:plaud-ai-recorder-intruder-customer-recordings-transcripts',
    'SG',
    'plaud-ai-recorder-intruder-customer-recordings-transcripts',
    'plaud ai breach',
    'AI安全',
    '500+',
    500,
    98,
    '[{"title":"Plaud says an intruder accessed customer recordings and AI transcripts","url":"https://startupfortune.com/plaud-says-an-intruder-accessed-customer-recordings-and-ai-transcripts/","source":"Startup Fortune","snippet":"Plaud 披露安全入侵事件，攻击者访问了部分客户的语音录音与 AI 转写文本，引发随身 AI 硬件云端隐私边界讨论。"}]',
    'Startup Fortune',
    'published',
    'trend_20270101_0600_plaud_ai_recorder_intruder_customer_recordings_transcripts',
    '2027-01-01T06:01:00.000Z',
    '2027-01-01T06:01:00.000Z',
    '2027-01-01T06:01:00.000Z'
  ),
  (
    'tt_20270101_0600_spacex_super_intelligence_releases_grok_5_coding_work',
    '2027-01-01:GB:spacex-super-intelligence-releases-grok-5-coding-work',
    'GB',
    'spacex-super-intelligence-releases-grok-5-coding-work',
    'grok 5',
    '人工智能',
    '2000+',
    2000,
    99,
    '[{"title":"SpaceX Super Intelligence Releases Grok 5","url":"https://spacexsi.com/news/grok-5","source":"spacexsi.com","snippet":"SpaceX Super Intelligence 正式发布新一代前沿大模型 Grok 5，主打软件工程代码生成与复杂知识工作场景。"}]',
    'spacexsi.com',
    'published',
    'trend_20270101_0600_spacex_super_intelligence_releases_grok_5_coding_work',
    '2027-01-01T06:02:00.000Z',
    '2027-01-01T06:02:00.000Z',
    '2027-01-01T06:02:00.000Z'
  ),
  (
    'tt_20270101_0600_snap_reaches_500m_us_teen_privacy_safety_settlement',
    '2027-01-01:GB:snap-reaches-500m-us-teen-privacy-safety-settlement',
    'GB',
    'snap-reaches-500m-us-teen-privacy-safety-settlement',
    'snapchat lawsuit',
    '隐私保护',
    '1000+',
    1000,
    96,
    '[{"title":"Snapchat parent Snap agrees to up to $500m settlement in US child privacy lawsuits","url":"https://www.theguardian.com/technology/2026/dec/30/snapchat-child-privacy-lawsuit-settlement","source":"The Guardian","snippet":"Snapchat 母公司 Snap 就美国青少年隐私与安全诉讼达成最高 5 亿美元和解协议。"}]',
    'The Guardian',
    'published',
    'trend_20270101_0600_snap_reaches_500m_us_teen_privacy_safety_settlement',
    '2027-01-01T06:03:00.000Z',
    '2027-01-01T06:03:00.000Z',
    '2027-01-01T06:03:00.000Z'
  ),
  (
    'tt_20270101_0600_india_sbi_digital_banking_restored_after_overnight_outage',
    '2027-01-01:IN:india-sbi-digital-banking-restored-after-overnight-outage',
    'IN',
    'india-sbi-digital-banking-restored-after-overnight-outage',
    'sbi outage',
    '金融科技',
    '2000+',
    2000,
    95,
    '[{"title":"SBI digital services restored after overnight outage; shares slip over 1%","url":"https://www.thehindu.com/business/Industry/sbi-digital-services-restored-after-overnight-outage-shares-slip-over-1/article71867774.ece","source":"The Hindu","snippet":"印度最大银行 SBI 数字银行服务经历隔夜宕机后恢复，股价承压下跌超 1%，引发金融系统高可用与安全关注。"}]',
    'The Hindu',
    'published',
    'trend_20270101_0600_india_sbi_digital_banking_restored_after_overnight_outage',
    '2027-01-01T06:04:00.000Z',
    '2027-01-01T06:04:00.000Z',
    '2027-01-01T06:04:00.000Z'
  ),
  (
    'tt_20270101_0600_new_zealand_police_system_hacked_sensitive_info_retrieved',
    '2027-01-01:NZ:new-zealand-police-system-hacked-sensitive-info-retrieved',
    'NZ',
    'new-zealand-police-system-hacked-sensitive-info-retrieved',
    'nz police hack',
    '网络安全',
    '1000+',
    1000,
    97,
    '[{"title":"Hackers retrieve information in attack on police system","url":"https://www.rnz.co.nz/news/crime-and-justice/3372393/hackers-retrieve-information-in-attack-on-police-system","source":"RNZ","snippet":"新西兰警方核心行动情报系统遭黑客攻击并被窃取敏感信息，警方正联合安全机构排查影响范围。"}]',
    'RNZ',
    'published',
    'trend_20270101_0600_new_zealand_police_system_hacked_sensitive_info_retrieved',
    '2027-01-01T06:05:00.000Z',
    '2027-01-01T06:05:00.000Z',
    '2027-01-01T06:05:00.000Z'
  ),
  (
    'tt_20270101_0600_chemist_warehouse_nz_hack_personal_details_site_down',
    '2027-01-01:NZ:chemist-warehouse-nz-hack-personal-details-site-down',
    'NZ',
    'chemist-warehouse-nz-hack-personal-details-site-down',
    'chemist warehouse hack',
    '网络安全',
    '1000+',
    1000,
    96,
    '[{"title":"Chemist Warehouse hack: personal details accessed, website taken down","url":"https://www.stuff.co.nz/nz-news/361076148/chemist-warehouse-hack-personal-details-accessed-website-taken-down","source":"Stuff","snippet":"新西兰连锁药房 Chemist Warehouse 遭黑客入侵，用户个人资料被未授权访问，官网已紧急下线处置。"}]',
    'Stuff',
    'published',
    'trend_20270101_0600_chemist_warehouse_nz_hack_personal_details_site_down',
    '2027-01-01T06:06:00.000Z',
    '2027-01-01T06:06:00.000Z',
    '2027-01-01T06:06:00.000Z'
  ),
  (
    'tt_20270101_0600_apple_iphone_17_series_potential_price_hike_india',
    '2027-01-01:IN:apple-iphone-17-series-potential-price-hike-india',
    'IN',
    'apple-iphone-17-series-potential-price-hike-india',
    'iphone 17 price india',
    '苹果',
    '1000+',
    1000,
    94,
    '[{"title":"iPhones may get costlier in India","url":"https://inshorts.com/en/news/iphones-may-get-costlier-in-india-1798557306339","source":"Inshorts","snippet":"受供应链元器件与存储芯片成本压力影响，苹果 iPhone 17 系列在印度市场或将上调售价 1 万至 2 万卢比。"}]',
    'Inshorts',
    'published',
    'trend_20270101_0600_apple_iphone_17_series_potential_price_hike_india',
    '2027-01-01T06:07:00.000Z',
    '2027-01-01T06:07:00.000Z',
    '2027-01-01T06:07:00.000Z'
  ),
  (
    'tt_20270101_0600_lord_of_the_rings_crossover_fortnite_next_update',
    '2027-01-01:CA:lord-of-the-rings-crossover-fortnite-next-update',
    'CA',
    'lord-of-the-rings-crossover-fortnite-next-update',
    'fortnite lord of the rings',
    '游戏IP',
    '1000+',
    1000,
    93,
    '[{"title":"The Lord of the Rings Journeys Into Fortnite''s Next Update","url":"https://www.nintendolife.com/news/2026/12/the-lord-of-the-rings-journeys-into-fortnites-next-update","source":"Nintendo Life","snippet":"经典奇幻 IP《指环王》联动即将登陆《堡垒之夜》下一轮版本更新，带来中土主题角色与内容生态扩展。"}]',
    'Nintendo Life',
    'published',
    'trend_20270101_0600_lord_of_the_rings_crossover_fortnite_next_update',
    '2027-01-01T06:08:00.000Z',
    '2027-01-01T06:08:00.000Z',
    '2027-01-01T06:08:00.000Z'
  ),
  (
    'tt_20270101_0600_npr_2026_year_in_ai_agents_and_record_ipos',
    '2027-01-01:VN:npr-2026-year-in-ai-agents-and-record-ipos',
    'VN',
    'npr-2026-year-in-ai-agents-and-record-ipos',
    '2026 year in ai',
    '人工智能',
    '500+',
    500,
    96,
    '[{"title":"2026: The Year in AI","url":"https://www.npr.org/2026/12/31/nx-s1-6085750/2026-year-in-ai","source":"NPR","snippet":"NPR 盘点 2026 年 AI 转折时刻，涵盖 AI 智能体权限越界争议与头部 AI 实验室破纪录 IPO 上市潮。"}]',
    'NPR',
    'published',
    'trend_20270101_0600_npr_2026_year_in_ai_agents_and_record_ipos',
    '2027-01-01T06:09:00.000Z',
    '2027-01-01T06:09:00.000Z',
    '2027-01-01T06:09:00.000Z'
  ),
  (
    'tt_20270101_0600_hyundai_kia_80m_anti_theft_settlement_missouri',
    '2027-01-01:TW:hyundai-kia-80m-anti-theft-settlement-missouri',
    'TW',
    'hyundai-kia-80m-anti-theft-settlement-missouri',
    'hyundai kia settlement',
    '汽车产业',
    '200+',
    200,
    93,
    '[{"title":"Missouri secures $1.2 million from nationwide Hyundai and Kia settlement","url":"https://www.komu.com/news/state/missouri-secures-1-2-million-from-nationwide-hyundai-and-kia-settlement/article_c7e4aa5f-0bde-47c2-a5f0-d23295423c3f.html","source":"KOMU 8","snippet":"现代与起亚就车辆防盗安全漏洞达成 8000 万美元全美和解协议，密苏里州获赔 120 万美元。"}]',
    'KOMU 8',
    'published',
    'trend_20270101_0600_hyundai_kia_80m_anti_theft_settlement_missouri',
    '2027-01-01T06:10:00.000Z',
    '2027-01-01T06:10:00.000Z',
    '2027-01-01T06:10:00.000Z'
  ),
  (
    'tt_20270101_0600_taiwan_2026_gdp_1_trillion_ai_semiconductor_boom',
    '2027-01-01:TW:taiwan-2026-gdp-1-trillion-ai-semiconductor-boom',
    'TW',
    'taiwan-2026-gdp-1-trillion-ai-semiconductor-boom',
    '台灣GDP破兆',
    '半导体',
    '1000+',
    1000,
    97,
    '[{"title":"AI 與半導體強勁拉動台灣 2026 年名目 GDP 突破 1 兆美元，台股市值創 143 兆元新高","url":"https://www.storm.mg/article/11195512","source":"風傳媒","snippet":"在 AI 算力与半导体供应链强劲出货带动下，台湾 2026 年名目 GDP 突破 1 万亿美元，台股总市值创 143 兆元新高。"}]',
    '風傳媒',
    'published',
    'trend_20270101_0600_taiwan_2026_gdp_1_trillion_ai_semiconductor_boom',
    '2027-01-01T06:11:00.000Z',
    '2027-01-01T06:11:00.000Z',
    '2027-01-01T06:11:00.000Z'
  ),
  (
    'tt_20270101_0600_taoyuan_airport_cathay_cx407_10_hour_delay_kiosks',
    '2027-01-01:TW:taoyuan-airport-cathay-cx407-10-hour-delay-kiosks',
    'TW',
    'taoyuan-airport-cathay-cx407-10-hour-delay-kiosks',
    'CX407 延誤',
    '航空出行',
    '500+',
    500,
    93,
    '[{"title":"元旦桃園機場國泰航空 CX407 機務故障延誤逾 10 小時，自助報到設備暫關","url":"https://news.tvbs.com.tw/life/4073804","source":"TVBS新聞","snippet":"2027 年元旦桃园机场国泰航空 CX407 航班因机务故障延误超过 10 小时，现场一度暂关自助报到设备引导分流。"}]',
    'TVBS新聞',
    'published',
    'trend_20270101_0600_taoyuan_airport_cathay_cx407_10_hour_delay_kiosks',
    '2027-01-01T06:12:00.000Z',
    '2027-01-01T06:12:00.000Z',
    '2027-01-01T06:12:00.000Z'
  ),
  (
    'tt_20270101_0600_two_f16_jets_collide_tucson_airport_pilots_eject',
    '2027-01-01:GB:two-f16-jets-collide-tucson-airport-pilots-eject',
    'GB',
    'two-f16-jets-collide-tucson-airport-pilots-eject',
    'f16 tucson crash',
    '航空出行',
    '2000+',
    2000,
    95,
    '[{"title":"Two F-16 fighter jets collide on runway at Tucson airport, pilots eject safely","url":"https://www.bbc.co.uk/news/videos/cmq880kd3g8go","source":"BBC","snippet":"两架 F-16 战机在美国亚利桑那州图森机场跑道相撞起火，两名飞行员启动弹射座椅安全逃生。"}]',
    'BBC',
    'published',
    'trend_20270101_0600_two_f16_jets_collide_tucson_airport_pilots_eject',
    '2027-01-01T06:13:00.000Z',
    '2027-01-01T06:13:00.000Z',
    '2027-01-01T06:13:00.000Z'
  ),
  (
    'tt_20270101_0600_taiwan_2027_digital_culture_points_instant_credit',
    '2027-01-01:TW:taiwan-2027-digital-culture-points-instant-credit',
    'TW',
    'taiwan-2027-digital-culture-points-instant-credit',
    '2027 文化幣',
    '数字政务',
    '1000+',
    1000,
    94,
    '[{"title":"台灣 2027 年元旦起開放申領最高 2400 元數位文化幣，符合資格即時入帳","url":"https://www.storm.mg/lifestyle/11196011","source":"風傳媒","snippet":"台湾 2027 年元旦起开放线上申领最高 2400 元数字化文化币，符合资格者实名核验后即时入账消费。"}]',
    '風傳媒',
    'published',
    'trend_20270101_0600_taiwan_2027_digital_culture_points_instant_credit',
    '2027-01-01T06:14:00.000Z',
    '2027-01-01T06:14:00.000Z',
    '2027-01-01T06:14:00.000Z'
  ),
  (
    'tt_20270101_0600_philippines_bsp_puts_5_major_banks_crisis_watch',
    '2027-01-01:PH:philippines-bsp-puts-5-major-banks-crisis-watch',
    'PH',
    'philippines-bsp-puts-5-major-banks-crisis-watch',
    'bsp major banks watch',
    '金融安全',
    '500+',
    500,
    95,
    '[{"title":"BSP puts 5 major banks on watch for crisis readiness","url":"https://www.philstar.com/business/2027/01/01/2580234/bsp-puts-5-major-banks-watch-crisis-readiness","source":"Philstar.com","snippet":"菲律宾央行（BSP）将五大主要商业银行纳入危机应急处置重点观察名单，强化系统重要性银行风险应对准备。"}]',
    'Philstar.com',
    'published',
    'trend_20270101_0600_philippines_bsp_puts_5_major_banks_crisis_watch',
    '2027-01-01T06:15:00.000Z',
    '2027-01-01T06:15:00.000Z',
    '2027-01-01T06:15:00.000Z'
  ),
  (
    'tt_20270101_0600_malaysia_jpj_cracks_down_luxury_car_road_tax_loophole',
    '2027-01-01:MY:malaysia-jpj-cracks-down-luxury-car-road-tax-loophole',
    'MY',
    'malaysia-jpj-cracks-down-luxury-car-road-tax-loophole',
    'jpj road tax luxury car',
    '数字政务',
    '500+',
    500,
    93,
    '[{"title":"Luxury vehicle owners renewing licences outside designated region to face heavy fines","url":"https://www.thestar.com.my/news/nation/2027/01/01/luxury-vehicle-owners-renewing-licences-outside-designated-region-to-face-heavy-fines","source":"The Star","snippet":"马来西亚陆路交通局元旦起严打豪车跨区续缴路税漏洞，违规车主将面临五倍重罚。"}]',
    'The Star',
    'published',
    'trend_20270101_0600_malaysia_jpj_cracks_down_luxury_car_road_tax_loophole',
    '2027-01-01T06:16:00.000Z',
    '2027-01-01T06:16:00.000Z',
    '2027-01-01T06:16:00.000Z'
  ),
  (
    'tt_20270101_0600_southern_california_new_year_storm_evacuation_orders',
    '2027-01-01:CH:southern-california-new-year-storm-evacuation-orders',
    'CH',
    'southern-california-new-year-storm-evacuation-orders',
    'california storm',
    '极端天气',
    '1000+',
    1000,
    95,
    '[{"title":"Southern California braces for potentially catastrophic New Year storm with evacuation orders","url":"https://www.theguardian.com/us-news/2026/dec/31/southern-california-storm-new-year","source":"The Guardian","snippet":"潜在灾难性新年风暴逼近美国南加州，多地发布紧急撤离令防范洪涝、泥石流与龙卷风风险。"}]',
    'The Guardian',
    'published',
    'trend_20270101_0600_southern_california_new_year_storm_evacuation_orders',
    '2027-01-01T06:17:00.000Z',
    '2027-01-01T06:17:00.000Z',
    '2027-01-01T06:17:00.000Z'
  ),
  (
    'tt_20270101_0600_queensland_tropical_low_downgraded_flash_flood_warning',
    '2027-01-01:AU:queensland-tropical-low-downgraded-flash-flood-warning',
    'AU',
    'queensland-tropical-low-downgraded-flash-flood-warning',
    'queensland weather',
    '极端天气',
    '1000+',
    1000,
    94,
    '[{"title":"Queensland tropical low downgraded as cyclone unlikely, but heavy rain and flash flood warnings remain","url":"https://www.theguardian.com/australia-news/2026/dec/28/queensland-tropical-low-downgraded-cyclone-unlikely-weather","source":"The Guardian","snippet":"澳大利亚昆士兰北部热带低压降级后强降雨依然持续，局部山洪预警维持。"}]',
    'The Guardian',
    'published',
    'trend_20270101_0600_queensland_tropical_low_downgraded_flash_flood_warning',
    '2027-01-01T06:18:00.000Z',
    '2027-01-01T06:18:00.000Z',
    '2027-01-01T06:18:00.000Z'
  ),
  (
    'tt_20270101_0600_hiroshima_shrine_tree_collapse_new_year_injures_three',
    '2027-01-01:JP:hiroshima-shrine-tree-collapse-new-year-injures-three',
    'JP',
    'hiroshima-shrine-tree-collapse-new-year-injures-three',
    '草戸稲荷神社 倒木',
    '公共安全',
    '2000+',
    2000,
    94,
    '[{"title":"広島・福山の草戸稲荷神社で初詣客に倒木、灯籠壊れ３人けが","url":"https://www.yomiuri.co.jp/national/20270101-GYT1T00109/","source":"読売新聞","snippet":"日本广岛福山草户稻荷神社新年初诣突发大树倒塌压毁灯笼，造成 3 名参拜者受伤送医。"}]',
    '読売新聞',
    'published',
    'trend_20270101_0600_hiroshima_shrine_tree_collapse_new_year_injures_three',
    '2027-01-01T06:19:00.000Z',
    '2027-01-01T06:19:00.000Z',
    '2027-01-01T06:19:00.000Z'
  ),
  (
    'tt_20270101_0600_world_enters_2027_geopolitics_ai_risks_governance',
    '2027-01-01:AR:world-enters-2027-geopolitics-ai-risks-governance',
    'AR',
    'world-enters-2027-geopolitics-ai-risks-governance',
    'new year 2027',
    'AI治理',
    '2000+',
    2000,
    95,
    '[{"title":"World rings in 2027 after a year of geopolitical turmoil, AI risks and political upheaval","url":"https://www.nbcnews.com/world/north-america/new-year-eve-day-iran-war-ukraine-russia-ai-political-upheaval-trump-rcna617207","source":"NBC News","snippet":"全球多地迈入 2027 年，回顾 2026 年地缘动荡、AI 风险与全球治理面临的新挑战。"}]',
    'NBC News',
    'published',
    'trend_20270101_0600_world_enters_2027_geopolitics_ai_risks_governance',
    '2027-01-01T06:20:00.000Z',
    '2027-01-01T06:20:00.000Z',
    '2027-01-01T06:20:00.000Z'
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
