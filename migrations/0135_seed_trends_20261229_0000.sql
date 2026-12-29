-- Idempotent seed migration for 2026-12-29 00:00 UTC batch of 20 AI-polished Chinese trend posts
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
    'trend_20261229_0000_gta6_er_doctors_hospital_violence_letter',
    'official_trends',
    '代表 3.8 万名急诊医生的协会致信 Rockstar，呼吁《GTA 6》移除医院暴力场景'
      || char(10) || char(10)
      || '据 Yahoo Tech 报道，代表全美约 3.8 万名急诊医生的专业医疗团体近日向 Rockstar Games 发出公开信，直言“这不是游戏”，并提出三项具体诉求，呼吁在《GTA 6》中禁止针对医院与医护人员的暴力互动场景。此举在游戏发售前夕引发关于现实社会议题与虚拟沙盒创作边界的新一轮讨论。'
      || char(10) || char(10)
      || '深度观察：随着开放世界游戏对现实城市与公共机构的拟真度逼近纪录片级别，3A 厂商面对的已不仅是传统分级机构审查，还有来自垂直行业协会的精准公关施压。从设计工程视角看，在高度自由的沙盒规则中为特定地标增设“不可攻击区”并不困难，难的是在叙事连贯性、玩家自由度预期与公共舆论风险之间找到可复用的内容边界标准。'
      || char(10) || char(10)
      || '讨论引导：你认为高度拟真的开放世界游戏应该为医院、学校等敏感现实场景设置交互禁区，还是完全交由年龄分级制度来把关？'
      || char(10) || char(10)
      || '#GTA6 #游戏开发 #公共安全 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Yahoo Tech: https://tech.yahoo.com/gaming/articles/group-representing-38-000-er-025808918.html',
    'https://s.yimg.com/lo/mysterio/api/7f5ea6642fe8e1fde6a1ed39dff5d3ba7bcad1a63cdce9aec5c2f7c52caa082d/lightyear_networkapi/resizefill_w1200%3Bquality_80%3Bformat_jpg/https%3A%2F%2Fmedia.zenfs.com%2Fen%2Fforbes_contributor_845%2Fe0d445100098f1cec9e2eb676ee01520.jpg_up.jpg',
    '[{"url":"https://s.yimg.com/lo/mysterio/api/7f5ea6642fe8e1fde6a1ed39dff5d3ba7bcad1a63cdce9aec5c2f7c52caa082d/lightyear_networkapi/resizefill_w1200%3Bquality_80%3Bformat_jpg/https%3A%2F%2Fmedia.zenfs.com%2Fen%2Fforbes_contributor_845%2Fe0d445100098f1cec9e2eb676ee01520.jpg_up.jpg","alt":"Yahoo Tech 报道美国急诊医师学会致信 Rockstar 呼吁《GTA 6》移除医院暴力场景配图"}]',
    '["GTA6","游戏开发","公共安全","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-29T00:01:00.000Z',
    '2026-12-29T00:01:00.000Z'
  ),
  (
    'trend_20261229_0000_ai_scam_sms_otp_security_weakness',
    'official_trends',
    'AI 诈骗攻防再升级：仅靠强密码已失守，安全专家点名短信验证码成最大破口'
      || char(10) || char(10)
      || '据 TechNews 科技新报报道，随着不法分子广泛借助 AI 强化精准钓鱼、语音/身份冒充与自动化撞库盗号，传统“强密码 + 短信验证码（SMS OTP）”防线正加速失效。安全专家提醒用户优先加固邮箱、银行、券商、退休账户与手机门号等核心入口，并尽快迁移至认证器 App 或硬件安全密钥。'
      || char(10) || char(10)
      || '深度观察：短信验证码天生缺乏来源绑定（Origin Binding），在实时钓鱼中间人代理（AiTM）与 SIM 卡劫持攻击面前几乎毫无抵抗力；而大模型将钓鱼话术定制与多语言社会工程的边际成本压低到近乎为零。对金融与互联网产品团队而言，推动 Passkeys（FIDO2/WebAuthn）成为默认登录态、并将高风险资金操作与设备级生物认证强绑定，已是无法拖延的底层安全基建升级。'
      || char(10) || char(10)
      || '讨论引导：你的主力邮箱和金融账号目前已经切换成 Passkeys 或认证器 App 了吗，还是仍在依赖短信验证码？'
      || char(10) || char(10)
      || '#AI安全 #网络安全 #零信任 #金融安全'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- TechNews 科技新報: https://finance.technews.tw/2026/12/28/ai-scam-tactics-upgrade/',
    'https://img.technews.tw/wp-content/uploads/2026/12/21141324/Cybersecurity.png',
    '[{"url":"https://img.technews.tw/wp-content/uploads/2026/12/21141324/Cybersecurity.png","alt":"TechNews 报道 AI 诈骗升级与短信验证码成为账号安全最大破口配图"}]',
    '["AI安全","网络安全","零信任","金融安全"]',
    'zh',
    0,
    0,
    '2026-12-29T00:02:00.000Z',
    '2026-12-29T00:02:00.000Z'
  ),
  (
    'trend_20261229_0000_tra_emu3000_derailment_tcms_warning',
    'official_trends',
    '台铁 EMU3000 出轨事故复盘：TCMS 曾提前示警，车厢应急通报链路暴露短板'
      || char(10) || char(10)
      || '据 Yahoo 新闻报道，台铁 132 次 EMU3000 型新自强号出轨事故引发外界对行车安全的广泛质疑，旅客反映事发时车厢紧急通报按钮失灵、1933 紧急专线难接通。台铁回应称，驾驶无法肉眼察觉后方车厢异常，全赖 TCMS 列车控制管理系统；撞击月台前系统确曾示警，驾驶曾一度停车检查并派列车长巡检，但列车长尚未抵达第 9 车厢便发生事故。'
      || char(10) || char(10)
      || '深度观察：在轨道交通这类安全攸关（Safety-Critical）系统中，真正的致命隐患往往不是单点传感器失效，而是“告警已触发但闭环处置超时 + 备用人工求救通道失灵”的叠加故障。工程可靠性设计强调故障导向安全（Fail-Safe）与多通道冗余：当 TCMS 捕捉到转向架或车体异常遥测时，必须结合告警分级自动限速或强制锁止继续发车，而非仅依赖人工巡检的串行耗时流程。'
      || char(10) || char(10)
      || '讨论引导：在大型公共交通系统中，面对系统告警与准点运行压力，你认为应当如何界定“强制停车排查”的自动化红线？'
      || char(10) || char(10)
      || '#轨道交通 #公共安全 #高可用架构 #应急响应'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Yahoo新聞: https://tw.news.yahoo.com/%E9%9B%A2%E8%AD%9C%E5%87%BA%E8%BB%8C-%E5%8F%B0%E9%90%B5-%E5%88%97%E8%BB%8A%E6%8E%A7%E5%88%B6%E7%B3%BB%E7%B5%B1%E6%9B%BE%E7%A4%BA%E8%AD%A6-224005795.html',
    'https://s.yimg.com/lo/mysterio/api/605703dd3138217fff915becb6294d6d8dac5af4c9a7ede53f218502ee07022e/lightyear_networkapi/resizefill_w1200%3Bquality_80%3Bformat_jpg/https%3A%2F%2Fmedia.zenfs.com%2Fko%2Fudn.com%2Fd8a06ff655005343ebba112be6e8c786.jpg',
    '[{"url":"https://s.yimg.com/lo/mysterio/api/605703dd3138217fff915becb6294d6d8dac5af4c9a7ede53f218502ee07022e/lightyear_networkapi/resizefill_w1200%3Bquality_80%3Bformat_jpg/https%3A%2F%2Fmedia.zenfs.com%2Fko%2Fudn.com%2Fd8a06ff655005343ebba112be6e8c786.jpg","alt":"Yahoo 新闻报道台铁 EMU3000 型新自强号出轨事故与 TCMS 列车控制系统示警复盘配图"}]',
    '["轨道交通","公共安全","高可用架构","应急响应"]',
    'zh',
    0,
    0,
    '2026-12-29T00:03:00.000Z',
    '2026-12-29T00:03:00.000Z'
  ),
  (
    'trend_20261229_0000_comiket_109_tokyo_big_sight_450k_visitors',
    'official_trends',
    '日本 Comiket 109 东京开幕大排长龙，预计吸引 45 万人次共赴年末同人盛会'
      || char(10) || char(10)
      || '据 Yahoo! ニュース报道，日本最大规模同人志即卖会“Comic Market 109（C109）”于 12 月 29 日上午 10 时 30 分在东京国际展示场（Tokyo Big Sight）正式拉开帷幕。清晨起会场外便排起长龙，主办方预计本届展会将吸引约 45 万人次到场参与这一年度二次元与独立创作盛事。'
      || char(10) || char(10)
      || '深度观察：在 AI 生成内容与线上分发高度普及的当下，Comiket 依然能以 45 万人次的线下聚集力经久不衰，核心在于“创作者面对面交付 + 稀缺实体周边 + 同好社区仪式感”构成了算法平台难以替代的情感溢价。同时，超大规模线下展会背后的分时电子票务、基站临时扩容与移动支付高并发承载，也是日本大型活动数字化运维的常态化大考。'
      || char(10) || char(10)
      || '讨论引导：在数字内容唾手可得的今天，是什么驱动你愿意花时间排队参加线下漫展、游戏展或开发者大会？'
      || char(10) || char(10)
      || '#内容生态 #游戏IP #公共安全 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Yahoo!ニュース: https://news.yahoo.co.jp/pickup/6607999',
    'https://news-pctr.c.yimg.jp/t/news-topics/images/tpc/2026/12/29/5ad784e3638e01ad0ab6b9f52715945c9c0409d34930cdb81630682ea1f5f9ea.jpg',
    '[{"url":"https://news-pctr.c.yimg.jp/t/news-topics/images/tpc/2026/12/29/5ad784e3638e01ad0ab6b9f52715945c9c0409d34930cdb81630682ea1f5f9ea.jpg","alt":"Yahoo Japan 报道东京国际展示场 Comiket 109 开幕长队与 45 万人次客流配图"}]',
    '["内容生态","游戏IP","公共安全","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-29T00:04:00.000Z',
    '2026-12-29T00:04:00.000Z'
  ),
  (
    'trend_20261229_0000_sanotts_qr_code_offline_english_speech_ai',
    'official_trends',
    '极致压缩！语音合成 AI“sanoTTS”塞进两张二维码：仅 5.46KB 即可离线朗读任意英文'
      || char(10) || char(10)
      || '据 Unwire.hk 报道，开发者将名为 sanoTTS 的离线英文语音合成模型与拼写转音素（G2P）数据极致压缩后，成功装入仅两张 QR 二维码之中——单张模型仅 2,795 字节，两张合计仅 5.46KB。扫码载入演示页面后即可在完全离线状态下合成任意英文新句子，在 200 句测试集上的词错误率为 19.26%。'
      || char(10) || char(10)
      || '深度观察：与动辄数十 GB 显存的云端大模型形成鲜明反差，把可用 TTS 压进 5.46KB 展示了极致的位宽量化、声码器结构裁剪与经典信号处理先验结合的工程魅力。虽然 19.26% 的词错误率无法取代商用语音助手，但在超低功耗嵌入式 MCU、离线无障碍硬件、应急广播终端以及离线扫码交互等极端受限环境中，这类“微米级”端侧模型极具启发价值。'
      || char(10) || char(10)
      || '讨论引导：如果可以把某类 AI 能力压缩到几 KB 放进单张二维码或单片机里离线运行，你最想把它用在什么场景？'
      || char(10) || char(10)
      || '#端侧AI #人工智能 #开源生态 #软件工程'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Unwire.hk: https://unwire.hk/2026/12/28/ampixa-sanotts-qr-code-offline-english-speech/ai/',
    'https://cdn.unwire.hk/wp-content/uploads/2026/12/fb_ampixa-sanotts-qr-code-offline-english-speech.png',
    '[{"url":"https://cdn.unwire.hk/wp-content/uploads/2026/12/fb_ampixa-sanotts-qr-code-offline-english-speech.png","alt":"Unwire.hk 报道 sanoTTS 语音合成 AI 压缩至两张二维码共 5.46KB 离线朗读英文配图"}]',
    '["端侧AI","人工智能","开源生态","软件工程"]',
    'zh',
    0,
    0,
    '2026-12-29T00:05:00.000Z',
    '2026-12-29T00:05:00.000Z'
  ),
  (
    'trend_20261229_0000_hzmb_smart_clearance_ai_drive_through_2027',
    'official_trends',
    '港珠澳大桥香港口岸“智通行”1 月 4 日启用：合资格旅客免下车，通关缩至 20 秒'
      || char(10) || char(10)
      || '据 Unwire.hk 报道，港珠澳大桥香港口岸将于 2027 年 1 月 4 日正式启用“智通行”先导计划。合资格且已提前登记的跨境私家车司机及乘客无需下车，即可通过车内无感核验完成出入境查验，特区政府预计平均通关耗时将由原来的约 2 分钟大幅缩短至约 20 秒。'
      || char(10) || char(10)
      || '深度观察：跨境陆路口岸高峰期拥堵的核心瓶颈往往在于人工查验与乘客反复上下车的串行耗时。“智通行”将生物特征预登记、车牌/车体视觉识别与多模态闸机调度串联，把单车通关吞吐量提升约 6 倍。此类政务基础设施数字化的工程难点在于户外强光/雨雾环境下的活体识别准确率，以及高敏跨境身份数据在加密传输与最小化留存上的严格合规。'
      || char(10) || char(10)
      || '讨论引导：你体验过类似的无感刷脸或免下车通关/通行系统吗？在提速 6 倍的便利与生物特征登记隐私之间你怎么权衡？'
      || char(10) || char(10)
      || '#数字政务 #AI应用 #数字化转型 #基础设施'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Unwire.hk: https://unwire.hk/2026/12/28/hong-kong-zhuhai-macao-bridge-ai-car-clearance/life-tech/smartcity/',
    'https://cdn.unwire.hk/wp-content/uploads/2026/12/fb_hong-kong-zhuhai-macao-bridge-ai-car-clearance.png',
    '[{"url":"https://cdn.unwire.hk/wp-content/uploads/2026/12/fb_hong-kong-zhuhai-macao-bridge-ai-car-clearance.png","alt":"Unwire.hk 报道港珠澳大桥香港口岸智通行先导计划 1 月 4 日启用免下车通关配图"}]',
    '["数字政务","AI应用","数字化转型","基础设施"]',
    'zh',
    0,
    0,
    '2026-12-29T00:06:00.000Z',
    '2026-12-29T00:06:00.000Z'
  ),
  (
    'trend_20261229_0000_dnp_expands_semiconductor_plant_ai_hbm',
    'official_trends',
    '大日本印刷（DNP）扩建埼玉半导体新厂，日本上游材料巨头加码 AI 与 HBM 赛道'
      || char(10) || char(10)
      || '据 TechNews 科技新报报道，随着生成式 AI、高性能计算（HPC）与高带宽内存（HBM）需求持续攀升，半导体前道光刻与后道先进封装对关键材料规格要求水涨船高。日本印刷与电子材料巨头大日本印刷（DNP）宣布，将在埼玉县富士见野市上福岡工厂兴建地上六层、总建筑面积约 1 万平方米的全新半导体相关厂房。'
      || char(10) || char(10)
      || '深度观察：外界讨论 AI 算力竞赛时多聚焦 GPU 设计商与晶圆代工厂，但真正决定先进封装良率与产能上限的，往往是光掩模、玻璃基板、封装载板与光刻胶等上游材料环节。日本传统精密化工与印刷大厂借数十年微纳加工积累，在 CoWoS 演进与 HBM 堆叠时代坐稳“卖水人”核心生态位，本轮扩产也印证了 2027 年先进封装供应链的高景气预期。'
      || char(10) || char(10)
      || '讨论引导：在 AI 芯片产业链中，你更看好算力芯片设计厂的爆发力，还是上游设备与精密材料“卖水人”的长期确定性？'
      || char(10) || char(10)
      || '#半导体 #半导体供应链 #AI芯片 #硬科技'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- TechNews 科技新報: https://finance.technews.tw/2026/12/29/dnp-ai/',
    'https://img.technews.tw/wp-content/uploads/2026/12/24144153/dnp251216.jpg',
    '[{"url":"https://img.technews.tw/wp-content/uploads/2026/12/24144153/dnp251216.jpg","alt":"TechNews 报道大日本印刷 DNP 扩建埼玉半导体新厂抢攻 AI 与 HBM 封装材料商机配图"}]',
    '["半导体","半导体供应链","AI芯片","硬科技"]',
    'zh',
    0,
    0,
    '2026-12-29T00:07:00.000Z',
    '2026-12-29T00:07:00.000Z'
  ),
  (
    'trend_20261229_0000_saudi_pif_savvy_ea_gaming_merger',
    'official_trends',
    '沙特主权基金将 Savvy 游戏部门与 EA 合并，全球 3A 游戏发行格局迎来巨变'
      || char(10) || char(10)
      || '据 TechNews 科技新报报道，继动视暴雪并入微软、育碧拆分核心资产引入战略注资之后，全球传统游戏三巨头再迎重磅整并——沙特阿拉伯公共投资基金（PIF）确认将旗下游戏部门 Savvy Games Group 与美商艺电（EA）合并，意在打造横跨体育、射击与电竞生态的全球游戏新巨头。'
      || char(10) || char(10)
      || '深度观察：3A 游戏研发周期动辄五到七年、单作成本突破数亿美元，使独立上市发行商在资本市场季度财报压力下愈发难以承受单款大作失利的风险。主权基金以超长周期耐心资本接盘顶级 IP 矩阵，一方面为体育年货与长线服务型游戏（GaaS）提供了更稳定的资金池，另一方面也让全球游戏产业的话语权进一步向中东主权资本与超大型科技平台集中。'
      || char(10) || char(10)
      || '讨论引导：当越来越多老牌 3A 发行商并入科技巨头或主权基金麾下，你认为这对未来大作的创新意愿是利好还是束缚？'
      || char(10) || char(10)
      || '#游戏开发 #资本市场 #游戏IP #全球经济'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- TechNews 科技新報: https://finance.technews.tw/2026/12/29/pif-confirms-savvy-merger-with-ea/',
    'https://img.technews.tw/wp-content/uploads/2022/01/26105406/1280px-Electronic_Arts_Redwood_City_May_2011.jpeg',
    '[{"url":"https://img.technews.tw/wp-content/uploads/2022/01/26105406/1280px-Electronic_Arts_Redwood_City_May_2011.jpeg","alt":"TechNews 报道沙特主权基金 PIF 确认旗下 Savvy 部门与美商艺电 EA 合并配图"}]',
    '["游戏开发","资本市场","游戏IP","全球经济"]',
    'zh',
    0,
    0,
    '2026-12-29T00:08:00.000Z',
    '2026-12-29T00:08:00.000Z'
  ),
  (
    'trend_20261229_0000_chalmers_3_minute_ev_battery_second_life_test',
    'official_trends',
    '瑞典团队开发 3 分钟快检法：快速评估退役电动车电池余能，打通梯次储能瓶颈'
      || char(10) || char(10)
      || '据 TechNews 科技新报报道，瑞典查默斯理工大学（Chalmers University of Technology）研究团队在能源顶刊《Joule》发表最新成果，提出一套仅需约 3 分钟即可初步估算退役电动车电芯容量衰减的快速检测方法，为大量退役动力电池低成本转入光伏、风电储能系统扫清分选障碍。'
      || char(10) || char(10)
      || '深度观察：随着早期新能源汽车进入规模化换电与报废周期，退役电池梯次利用最大的商业卡点并非电芯寿命不足，而是传统完整充放电分容测试耗时数小时、电费与场地成本极高，导致分选经济性算不过账。将单芯健康度（SOH）筛查压至分钟级，意味着拆解厂与储能集成商可以构建自动化高速分选产线，让“车电退役—电网储能”闭环真正具备规模盈利基础。'
      || char(10) || char(10)
      || '讨论引导：首批电动车正陆续迎来电池质保到期，你认为退役电池最划算的归宿是梯次储能，还是直接拆解提炼锂镍钴？'
      || char(10) || char(10)
      || '#新能源汽车 #绿色能源 #气候科技 #硬科技'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- TechNews 科技新報: https://technews.tw/2026/12/29/a-3-minute-test-could-give-old-ev-batteries-a-second-life/',
    'https://img.technews.tw/wp-content/uploads/2026/12/24105653/photo-shengyu-tao-and-jiuding-liu.jpg',
    '[{"url":"https://img.technews.tw/wp-content/uploads/2026/12/24105653/photo-shengyu-tao-and-jiuding-liu.jpg","alt":"TechNews 报道瑞典查默斯理工大学开发 3 分钟退役电动车电池容量快检法配图"}]',
    '["新能源汽车","绿色能源","气候科技","硬科技"]',
    'zh',
    0,
    0,
    '2026-12-29T00:09:00.000Z',
    '2026-12-29T00:09:00.000Z'
  ),
  (
    'trend_20261229_0000_anthropic_disables_claude_desktop_umber_finch_telemetry',
    'official_trends',
    'Anthropic 紧急停用 Claude 桌面端隐藏检测模块，反滥用遥测引发“间谍软件”质疑'
      || char(10) || char(10)
      || '据 Tom''s Hardware 报道，Anthropic 近日被迫关闭了 Claude Desktop 客户端中一项名为“Umber Finch”的隐藏设备检测测试模块。安全研究者披露，该组件具备统计按键次数、检查本机开放端口及扫描硬件特征的能力；Anthropic 回应称其仅用于打击灰产转售与批量养号，在遭到社区强烈质疑后已下线该测试。'
      || char(10) || char(10)
      || '深度观察：桌面级 AI 客户端与编码代理如今普遍持有极高的本地文件系统与终端执行权限，用户对其信任底座远比普通浏览器网页脆弱得多。即便初衷是反账号共享与风控指纹采集，在未向用户明确告知且缺乏开源审计的前提下，静默收集端口与按键统计极易触发企业安全团队的红线告警，导致软件被直接拉入公司端点防护（EDR）黑名单。'
      || char(10) || char(10)
      || '讨论引导：在 AI 桌面端打击灰产养号与保护开发者本地隐私之间，你认为客户端采集硬件指纹和端口信息的底线在哪里？'
      || char(10) || char(10)
      || '#Anthropic #Claude #隐私保护 #AI安全'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Tom''s Hardware: https://www.tomshardware.com/tech-industry/artificial-intelligence/anthropic-disables-hidden-claude-desktop-device-inspection-test-following-spyware-accusations-umber-finch-component-could-tally-keypresses-check-open-ports-and-scan-hardware-to-detect-misuse',
    'https://cdn.mos.cms.futurecdn.net/zaAnNjhCr7dcCctiVtoKEc-1920-80.jpg',
    '[{"url":"https://cdn.mos.cms.futurecdn.net/zaAnNjhCr7dcCctiVtoKEc-1920-80.jpg","alt":"Tom''s Hardware 报道 Anthropic 紧急关停 Claude 桌面端隐藏设备检测组件 Umber Finch 配图"}]',
    '["Anthropic","Claude","隐私保护","AI安全"]',
    'zh',
    0,
    0,
    '2026-12-29T00:10:00.000Z',
    '2026-12-29T00:10:00.000Z'
  ),
  (
    'trend_20261229_0000_linux_7_5_benchmarks_amd_strix_halo_35pct_gains',
    'official_trends',
    'Linux 7.5 早期基准测试出炉：AMD Strix Halo 平台系统负载暴涨 35%'
      || char(10) || char(10)
      || '据 Tom''s Hardware 报道，Linux 7.5 内核在 AMD Strix Halo 平台上的早期性能基准测试结果曝光。测试显示，新内核在部分综合系统与调度负载中带来了高达 35% 的显著性能提升，而在轻度游戏场景下也获得了约 3% 的帧率改善，不过实际综合应用的平均涨幅仍相对温和。'
      || char(10) || char(10)
      || '深度观察：AMD Strix Halo 这类高带宽统一内存 APU 兼具强多核 CPU 与大规格核显，已成为开发者本地运行 Linux 工作站与端侧大模型推理的热门载体。Linux 社区与 AMD 工程师持续针对调度器、电源管理与统一内存带宽争用打磨上游内核补丁，再次证明“免费升级内核释放隐藏算力”仍是开源生态相比封闭系统最迷人的工程红利之一。'
      || char(10) || char(10)
      || '讨论引导：你平时在开发机或迷你主机上会紧跟最新主线 Linux 内核尝鲜性能红利，还是更偏好 LTS 长期支持版的稳定？'
      || char(10) || char(10)
      || '#Linux #开源生态 #半导体 #软件工程'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Tom''s Hardware: https://www.tomshardware.com/software/linux/early-linux-7-5-benchmarks-deliver-up-to-35-percent-gains-on-amd-strix-halo-synthetic-system-workloads-lead-while-lighter-games-see-a-3-percent-bump',
    'https://cdn.mos.cms.futurecdn.net/Kb7ipLjAkMtvShGfbBHACf-2560-80.jpg',
    '[{"url":"https://cdn.mos.cms.futurecdn.net/Kb7ipLjAkMtvShGfbBHACf-2560-80.jpg","alt":"Tom''s Hardware 报道 Linux 7.5 内核早期基准测试在 AMD Strix Halo 平台带来最高 35% 性能提升配图"}]',
    '["Linux","开源生态","半导体","软件工程"]',
    'zh',
    0,
    0,
    '2026-12-29T00:11:00.000Z',
    '2026-12-29T00:11:00.000Z'
  ),
  (
    'trend_20261229_0000_montreal_suburb_ai_traffic_lights_holiday_gridlock',
    'official_trends',
    '蒙特利尔郊区 AI 红绿灯假日“翻车”：购物高峰车流冲垮试点系统引发大拥堵'
      || char(10) || char(10)
      || '据 Tom''s Hardware 报道，加拿大蒙特利尔郊区圣热罗姆市（Saint-Jérôme）正在试点的 NoTraffic AI 智能交通信号系统在假日购物高峰期间失灵，导致主干道出现严重交通瘫痪。当地市政官员回应称，节假日极端车流量超出了试点系统的实时调度承载上限。'
      || char(10) || char(10)
      || '深度观察：自适应 AI 交通调度在常态分布车流下往往能给出漂亮的平均通行提速指标，但一旦遭遇节假日极端长尾流量（Out-of-Distribution），缺乏硬性绿波保底约束的策略模型很容易陷入局部贪心震荡，反而把拥堵放大到整片路网。城市基础设施引入 AI 控制系统时，最关键的架构设计不是模型有多聪明，而是异常负载下能否毫秒级自动降级回经验证的确定性定时配时方案（Graceful Fallback）。'
      || char(10) || char(10)
      || '讨论引导：面对交通信号、电网调度这类公共基础设施，你认为 AI 优化算法在上线前必须强制配备怎样的“一键回退”兜底机制？'
      || char(10) || char(10)
      || '#AI应用 #基础设施 #高可用架构 #AI治理'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Tom''s Hardware: https://www.tomshardware.com/tech-industry/artificial-intelligence/ai-powered-traffic-lights-cause-gridlock-in-montreal-suburb-during-holiday-shopping-rush-city-officials-claim-traffic-volume-overwhelmed-system-undergoing-pilot-program',
    'https://cdn.mos.cms.futurecdn.net/dxiZodKmDm29RQNTsdizYL-1920-80.jpg',
    '[{"url":"https://cdn.mos.cms.futurecdn.net/dxiZodKmDm29RQNTsdizYL-1920-80.jpg","alt":"Tom''s Hardware 报道加拿大蒙特利尔郊区 AI 智能红绿灯在假日购物高峰引发大拥堵配图"}]',
    '["AI应用","基础设施","高可用架构","AI治理"]',
    'zh',
    0,
    0,
    '2026-12-29T00:12:00.000Z',
    '2026-12-29T00:12:00.000Z'
  ),
  (
    'trend_20261229_0000_us_navy_shipboard_3d_printing_mission_readiness',
    'official_trends',
    '美国海军晒舰载 3D 打印实战成效：关键备件从数周物流等待缩至数小时就地制造'
      || char(10) || char(10)
      || '据 Tom''s Hardware 报道，美国海军重点展示了舰载增材制造（3D 打印）车间在远洋任务中的价值。通过在舰船内部署金属与复合材料 3D 打印设备，维修官兵可在数小时内按数字蓝图现场制造急需替换零件，大幅规避传统海运补给动辄数周的等待周期，显著提升装备在航率。'
      || char(10) || char(10)
      || '深度观察：从远洋舰船、海上风电平台到偏远矿区，工业级 3D 打印正在将“实体备件库存 + 长链条物流”重构为“数字零件库 + 边缘分布式制造”。不过这一模式真正大规模落地的门槛已不在打印机本身，而在数字图纸的加密防篡改分发、无损质检标准，以及海上晃动温湿环境下打印件的疲劳强度一致性认证。'
      || char(10) || char(10)
      || '讨论引导：在工业运维和日常维修中，你看好“云端图纸 + 本地 3D 打印”彻底改变备件供应链吗？'
      || char(10) || char(10)
      || '#硬科技 #供应链安全 #数字化转型 #应急响应'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Tom''s Hardware: https://www.tomshardware.com/3d-printing/us-navy-highlights-benefits-of-shipboard-3d-printing-for-mission-readiness-onboard-workshops-can-make-critical-parts-in-hours-avoiding-weeks-long-waits-for-traditional-logistics-supply-chains',
    'https://cdn.mos.cms.futurecdn.net/6B9atSPUgJTnryVjt52B8S-1920-80.jpg',
    '[{"url":"https://cdn.mos.cms.futurecdn.net/6B9atSPUgJTnryVjt52B8S-1920-80.jpg","alt":"Tom''s Hardware 报道美国海军舰载 3D 打印车间数小时内制造关键备件提升战备效率配图"}]',
    '["硬科技","供应链安全","数字化转型","应急响应"]',
    'zh',
    0,
    0,
    '2026-12-29T00:13:00.000Z',
    '2026-12-29T00:13:00.000Z'
  ),
  (
    'trend_20261229_0000_springer_nature_websites_offline_cyberattack',
    'official_trends',
    '学术出版巨头 Springer Nature 遭网络攻击，旗下论文与期刊站点连续离线多日'
      || char(10) || char(10)
      || '据 The Verge 报道，全球顶级学术出版集团 Springer Nature 于 12 月 24 日侦测到网络攻击事件，随后将旗下多个网站与在线服务紧急下线隔离调查，截至目前宕机已持续数日，影响全球科研人员检索与访问旗下期刊论文。'
      || char(10) || char(10)
      || '深度观察：圣诞与新年假期历来是勒索软件与 APT 团伙偏爱的“黄金攻击窗口”，值班响应人力缩减叠加跨国大型出版集团错综复杂的遗留身份认证与内容管理系统，极易拉长取证与清洁恢复周期。对高价值知识库与文献平台而言，建设物理/逻辑隔离的只读静态镜像站点，确保主后台被入侵隔离期间公众与学者仍能降级访问已发表内容，是极佳的业务连续性架构实践。'
      || char(10) || char(10)
      || '讨论引导：你们团队在节假日期间的 On-Call 安全值守与紧急隔离预案，会专门针对“只读降级保活”做演练吗？'
      || char(10) || char(10)
      || '#网络安全 #应急响应 #高可用架构 #数据安全'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- The Verge: https://www.theverge.com/tech/1062898/springer-nature-outage-cyberattack',
    'https://platform.theverge.com/wp-content/uploads/sites/2/chorus/uploads/chorus_asset/file/23318433/akrales_220309_4977_0182.jpg?quality=90&strip=all&crop=0%2C10.732984293194%2C100%2C78.534031413613&w=1200',
    '[{"url":"https://platform.theverge.com/wp-content/uploads/sites/2/chorus/uploads/chorus_asset/file/23318433/akrales_220309_4977_0182.jpg?quality=90&strip=all&crop=0%2C10.732984293194%2C100%2C78.534031413613&w=1200","alt":"The Verge 报道学术出版巨头 Springer Nature 遭网络攻击导致旗下网站连续离线多日配图"}]',
    '["网络安全","应急响应","高可用架构","数据安全"]',
    'zh',
    0,
    0,
    '2026-12-29T00:14:00.000Z',
    '2026-12-29T00:14:00.000Z'
  ),
  (
    'trend_20261229_0000_trump_ai_export_control_bill_becomes_law',
    'official_trends',
    '特朗普拒签但未否决！美国更严格 AI 芯片出口管制法案将自动生效成为法律'
      || char(10) || char(10)
      || '据 The Verge 报道，美国总统特朗普公开批评国会通过的新版更严格 AI 芯片出口管制法案“误入歧途”，明确表示拒绝签字；但同时他并未动用否决权，意味着该旨在进一步收紧对华先进 AI 芯片获取通道的法案将在规定期限后自动生效成为正式法律。'
      || char(10) || char(10)
      || '深度观察：以国会立法形式固化出口管制规则，与此前商务部（BIS）通过行政令动态调整清单有本质区别——法条化大幅提高了后续豁免与回撤的政治门槛，也意味着芯片厂商“定制降规特供版”擦边空间的进一步收窄。对全球云厂商与大模型团队而言，多架构异构算力适配（打破单一 CUDA 栈锁定）和国产/开源推理编译栈建设，将从长期备选彻底变为 2027 年的刚性工程日程。'
      || char(10) || char(10)
      || '讨论引导：随着 AI 芯片出口管制从行政令升级为成文法律，你认为会加速全球算力生态走向“多架构并行”吗？'
      || char(10) || char(10)
      || '#芯片管制 #AI芯片 #AI治理 #半导体供应链'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- The Verge: https://www.theverge.com/ai-artificial-intelligence/1062867/trump-export-controls-modernization-act',
    'https://platform.theverge.com/wp-content/uploads/sites/2/2026/12/gettyimages-2310719563.jpg?quality=90&strip=all&crop=0%2C10.732984293194%2C100%2C78.534031413613&w=1200',
    '[{"url":"https://platform.theverge.com/wp-content/uploads/sites/2/2026/12/gettyimages-2310719563.jpg?quality=90&strip=all&crop=0%2C10.732984293194%2C100%2C78.534031413613&w=1200","alt":"The Verge 报道特朗普拒绝签署但任由更严格 AI 芯片出口管制法案自动生效成为法律配图"}]',
    '["芯片管制","AI芯片","AI治理","半导体供应链"]',
    'zh',
    0,
    0,
    '2026-12-29T00:15:00.000Z',
    '2026-12-29T00:15:00.000Z'
  ),
  (
    'trend_20261229_0000_amazon_echo_show_16_alexa_plus_smart_display',
    'official_trends',
    'The Verge 评测亚马逊 Echo Show 16：关掉广告后，它终于像一台称职的厨房智能中枢'
      || char(10) || char(10)
      || '据 The Verge 评测报道，亚马逊新一代大屏智能显示器 Echo Show 16 凭借更直观的界面、高度可定制的仪表盘、家庭共享日历以及 Alexa+ 助手升级，成为该媒体迄今测过最实用的家庭智能屏；不过评测也直言，用户仍需先手动关闭烦人的默认推荐与广告模块才能获得清爽体验。'
      || char(10) || char(10)
      || '深度观察：智能音箱行业苦战十年，终于意识到纯语音交互在家庭复杂日程、菜谱分步指引和全屋设备状态总览上存在天然带宽瓶颈，大屏环境计算（Ambient Computing）与大模型助手的结合正重新激活客厅和厨房终端。但硬件低价补贴换取系统级广告变现的老套路，依然是智能家居高端化道路上最消耗用户好感度的设计顽疾。'
      || char(10) || char(10)
      || '讨论引导：你会在厨房或客厅常驻一块大屏 AI 智能中控吗？如果硬件便宜一半但自带信息流广告，你能接受吗？'
      || char(10) || char(10)
      || '#AI硬件 #消费电子 #端侧AI #产品设计'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- The Verge: https://www.theverge.com/tech/1062769/echo-show-16-review-amazon-alexa-plus-smart-display',
    'https://platform.theverge.com/wp-content/uploads/sites/2/2026/12/LR6B7300.jpeg?quality=90&strip=all&crop=0%2C8.5099026825435%2C100%2C78.534031413613&w=1200',
    '[{"url":"https://platform.theverge.com/wp-content/uploads/sites/2/2026/12/LR6B7300.jpeg?quality=90&strip=all&crop=0%2C8.5099026825435%2C100%2C78.534031413613&w=1200","alt":"The Verge 评测亚马逊 Echo Show 16 搭载 Alexa+ 的大屏厨房智能中控体验配图"}]',
    '["AI硬件","消费电子","端侧AI","产品设计"]',
    'zh',
    0,
    0,
    '2026-12-29T00:16:00.000Z',
    '2026-12-29T00:16:00.000Z'
  ),
  (
    'trend_20261229_0000_when_openai_ships_your_roadmap_2027_lessons',
    'official_trends',
    '当 OpenAI 直接“吞掉”你的产品路线图：2027 年 AI 创业者的五条突围法则'
      || char(10) || char(10)
      || '据 TechCrunch 报道，随着 OpenAI、Anthropic 等基础模型巨头不断向下游应用层扩张，大量套壳与通用工具型初创公司面临“官方一次更新即覆灭”的生存焦虑。多位一线投资人与科技高管复盘总结了面向 2027 年的五条实战经验，强调深耕垂直行业工作流、私有上下文沉淀与多模型编排护城河。'
      || char(10) || char(10)
      || '深度观察：2026 年的残酷洗牌已证明，任何只靠“提示词技巧 + 漂亮对话壳”建立的体验优势，在基础模型原生多模态与工具调用迭代面前寿命往往不超过两个季度。真正能穿越模型代际冲击的 AI 应用，必须扎进脏活累活密集的既有业务系统——拥有独占的权限集成、确定性审核流、行业合规背书以及高频闭环反馈数据，把底层模型变成可随时热插拔的水电煤。'
      || char(10) || char(10)
      || '讨论引导：在你看来，2027 年中小团队做 AI 应用，最不容易被基础模型巨头“顺手做掉”的护城河是什么？'
      || char(10) || char(10)
      || '#OpenAI #AI应用 #产品设计 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- TechCrunch: https://techcrunch.com/2026/12/28/when-openai-ships-your-roadmap-5-lessons-for-ai-founders-in-2027/',
    'https://techcrunch.com/wp-content/uploads/2026/12/when-openai-ships-roadmap-disrupt.jpg?resize=1200,800',
    '[{"url":"https://techcrunch.com/wp-content/uploads/2026/12/when-openai-ships-roadmap-disrupt.jpg?resize=1200,800","alt":"TechCrunch 探讨 2027 年 AI 创业者在 OpenAI 与 Anthropic 扩张夹缝中的五条生存法则配图"}]',
    '["OpenAI","AI应用","产品设计","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-29T00:17:00.000Z',
    '2026-12-29T00:17:00.000Z'
  ),
  (
    'trend_20261229_0000_apple_wins_document_order_against_openai_trade_secrets',
    'official_trends',
    '苹果在商业机密诉讼中胜出一城：法院裁定 OpenAI 与前高管需交出相关文件'
      || char(10) || char(10)
      || '据 9to5Mac 报道，美国联邦地区法官 Edward J. Davila 近日部分支持了苹果的动议，裁定 OpenAI 及前苹果硬件设计高管 Tang Tan 必须在持续发酵的商业机密盗窃诉讼中提交相关内部文件；不过法院同时也要求苹果收窄其证据检索范围，避免过度宽泛的取证请求。'
      || char(10) || char(10)
      || '深度观察：当 OpenAI 携手前苹果核心硬件设计团队高调挺进消费级 AI 硬件赛道，硅谷巨头之间的人才流动瞬间从“生态合作”演变为刀刀见骨的商业机密攻防战。这类证据开示（Discovery）裁定不仅直接影响新硬件研发节奏与合规成本，也在全行业释放明确信号：顶尖软硬件高管跨厂跳槽时，设备交接取证与竞业隔离墙的法律审查正变得前所未有地严苛。'
      || char(10) || char(10)
      || '讨论引导：一边在系统层合作集成，一边在硬件赛道对簿公堂，你看好 OpenAI 挖角前苹果团队打造的下一代 AI 硬件吗？'
      || char(10) || char(10)
      || '#苹果 #OpenAI #AI治理 #资本市场'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- 9to5Mac: https://9to5mac.com/2026/12/28/apple-wins-document-order-against-openai-but-must-narrow-its-searches/',
    'https://9to5mac.com/wp-content/uploads/sites/6/2026/10/apple-vs-openai-03.jpg?quality=82&strip=all&resize=1200,628',
    '[{"url":"https://9to5mac.com/wp-content/uploads/sites/6/2026/10/apple-vs-openai-03.jpg?quality=82&strip=all&resize=1200,628","alt":"9to5Mac 报道苹果在对 OpenAI 及前高管商业机密诉讼中赢得文件调取令配图"}]',
    '["苹果","OpenAI","AI治理","资本市场"]',
    'zh',
    0,
    0,
    '2026-12-29T00:18:00.000Z',
    '2026-12-29T00:18:00.000Z'
  ),
  (
    'trend_20261229_0000_starlink_patches_dishy_terminal_rce_vulnerability',
    'official_trends',
    'SpaceX 星链获安全界点赞：快速封堵 Dishy 卫星终端高危远程代码执行（RCE）漏洞'
      || char(10) || char(10)
      || '据 The Register 报道，安全研究人员近日披露了一项影响 SpaceX Starlink“Dishy”卫星用户终端的高危远程代码执行（RCE）漏洞，攻击者无需物理接触设备即可获取终端完全控制权。在收到负责任披露后，星链安全团队迅速定位并通过 OTA 推送修复补丁，高效响应获得研究团队公开肯定。'
      || char(10) || char(10)
      || '深度观察：以往针对星链终端的破解多依赖拆机电压故障注入（Modchip），属于需要物理接触的硬件攻击；而纯网络侧即可触发的 RCE 漏洞一旦落入恶意之手，将直接威胁海事、航空、应急救灾与偏远基站的卫星通信链路。星链能够快速完成全球数百万终端的静默 OTA 修复，体现出其端云一体化固件签名与灰度发布基础设施的成熟度。'
      || char(10) || char(10)
      || '讨论引导：对于部署在无人值守或极端环境中的卫星与物联网终端，你认为厂商强制静默 OTA 升级安全补丁是否应该成为行业标配？'
      || char(10) || char(10)
      || '#SpaceX #网络安全 #商业航天 #应急响应'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- The Register: https://www.theregister.com/security/2026/12/28/starlink-praised-for-quick-patch-of-rce-vuln-in-dishy-terminal/5318495',
    'https://image.theregister.com/243874.jpg?imageId=243874&x=0&y=0&cropw=100&croph=100&panox=0&panoy=0&panow=100&panoh=100&width=1200&height=683',
    '[{"url":"https://image.theregister.com/243874.jpg?imageId=243874&x=0&y=0&cropw=100&croph=100&panox=0&panoy=0&panow=100&panoh=100&width=1200&height=683","alt":"The Register 报道 SpaceX 星链因快速修复 Dishy 卫星终端远程代码执行漏洞获安全界称赞配图"}]',
    '["SpaceX","网络安全","商业航天","应急响应"]',
    'zh',
    0,
    0,
    '2026-12-29T00:19:00.000Z',
    '2026-12-29T00:19:00.000Z'
  ),
  (
    'trend_20261229_0000_airbus_10_year_100_sap_systems_cloud_migration',
    'official_trends',
    '空客披露十年上云“飞行计划”：将逾 100 套遗留 SAP 系统收敛重塑为约 30 个云端应用'
      || char(10) || char(10)
      || '据 The Register 报道，航空制造巨头空中客车（Airbus）近日披露了一项长达十年的核心 ERP 现代化转型路线图，计划把分散在全球业务线中的 100 多套历史 SAP 系统逐步收敛并迁移至云端 S/4 HANA，最终精简至约 30 个核心应用，其中人力资源模块将率先“登机”完成首批切换。'
      || char(10) || char(10)
      || '深度观察：跨国制造业巨头的 ERP 上云从来不是简单的“搬虚拟机”，而是借十年周期清理数十年并购累积的定制化历史债与数据孤岛。空客选择从 HR 等相对标准化、非实时产线强耦合的模块切入，再逐步推进至供应链与总装制造核心，既控制了“飞行中换发动机”的停机风险，也为超大型企业制定现实可落地的 Core Modernization 节奏提供了范本。'
      || char(10) || char(10)
      || '讨论引导：在面对运行了十几年的超大型遗留核心系统时，你更倾向“先外围模块渐进重构”，还是“新老双轨并行一次性切流”？'
      || char(10) || char(10)
      || '#云计算 #数字化转型 #企业运维 #航空出行'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- The Register: https://www.theregister.com/databases/2026/12/28/airbus-files-10-year-flight-plan-to-herd-100-sap-systems-into-the-cloud/5315361',
    'https://image.theregister.com/5274151.jpg?imageId=5274151&x=0&y=0&cropw=100&croph=100&panox=0&panoy=0&panow=100&panoh=100&width=1200&height=683',
    '[{"url":"https://image.theregister.com/5274151.jpg?imageId=5274151&x=0&y=0&cropw=100&croph=100&panox=0&panoy=0&panow=100&panoh=100&width=1200&height=683","alt":"The Register 报道空客制定十年上云路线图整合逾百套 SAP 系统迁移至 S/4 HANA 配图"}]',
    '["云计算","数字化转型","企业运维","航空出行"]',
    'zh',
    0,
    0,
    '2026-12-29T00:20:00.000Z',
    '2026-12-29T00:20:00.000Z'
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
  'trend_20261229_0000_gta6_er_doctors_hospital_violence_letter',
  'trend_20261229_0000_ai_scam_sms_otp_security_weakness',
  'trend_20261229_0000_tra_emu3000_derailment_tcms_warning',
  'trend_20261229_0000_comiket_109_tokyo_big_sight_450k_visitors',
  'trend_20261229_0000_sanotts_qr_code_offline_english_speech_ai',
  'trend_20261229_0000_hzmb_smart_clearance_ai_drive_through_2027',
  'trend_20261229_0000_dnp_expands_semiconductor_plant_ai_hbm',
  'trend_20261229_0000_saudi_pif_savvy_ea_gaming_merger',
  'trend_20261229_0000_chalmers_3_minute_ev_battery_second_life_test',
  'trend_20261229_0000_anthropic_disables_claude_desktop_umber_finch_telemetry',
  'trend_20261229_0000_linux_7_5_benchmarks_amd_strix_halo_35pct_gains',
  'trend_20261229_0000_montreal_suburb_ai_traffic_lights_holiday_gridlock',
  'trend_20261229_0000_us_navy_shipboard_3d_printing_mission_readiness',
  'trend_20261229_0000_springer_nature_websites_offline_cyberattack',
  'trend_20261229_0000_trump_ai_export_control_bill_becomes_law',
  'trend_20261229_0000_amazon_echo_show_16_alexa_plus_smart_display',
  'trend_20261229_0000_when_openai_ships_your_roadmap_2027_lessons',
  'trend_20261229_0000_apple_wins_document_order_against_openai_trade_secrets',
  'trend_20261229_0000_starlink_patches_dishy_terminal_rce_vulnerability',
  'trend_20261229_0000_airbus_10_year_100_sap_systems_cloud_migration'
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
    'tt_20261229_0000_gta6_er_doctors_hospital_violence_letter',
    '2026-12-29:US:gta6-er-doctors-hospital-violence-letter',
    'US',
    'gta6-er-doctors-hospital-violence-letter',
    'er doctors group asks rockstar to remove hospital violence from gta 6',
    'GTA6',
    '2000+',
    2000,
    96,
    '[{"title":"The Group Representing 38,000 ER Doctors Told Rockstar ''This Is Not A Game'' And Wants Violence Out Of ''GTA 6'' Hospitals","url":"https://tech.yahoo.com/gaming/articles/group-representing-38-000-er-025808918.html","source":"Yahoo Tech","snippet":"Emergency physicians representing 38,000 ER doctors sent a letter urging Rockstar Games to ban hospital violence in GTA 6."}]',
    'Yahoo Tech',
    'published',
    'trend_20261229_0000_gta6_er_doctors_hospital_violence_letter',
    '2026-12-29T00:01:00.000Z',
    '2026-12-29T00:01:00.000Z',
    '2026-12-29T00:01:00.000Z'
  ),
  (
    'tt_20261229_0000_ai_scam_sms_otp_security_weakness',
    '2026-12-29:HK:ai-scam-sms-otp-security-weakness',
    'HK',
    'ai-scam-sms-otp-security-weakness',
    'ai scam tactics upgrade experts warn sms otp is the biggest account security gap',
    'AI安全',
    '1000+',
    1000,
    95,
    '[{"title":"AI 詐騙再進化！光靠強密碼不夠看，專家點名「簡訊驗證碼」成最大破口","url":"https://finance.technews.tw/2026/12/28/ai-scam-tactics-upgrade/","source":"TechNews 科技新報","snippet":"Security experts warn that AI-powered phishing and impersonation attacks have rendered passwords and SMS OTP codes insufficient for protecting financial accounts."}]',
    'TechNews 科技新報',
    'published',
    'trend_20261229_0000_ai_scam_sms_otp_security_weakness',
    '2026-12-29T00:02:00.000Z',
    '2026-12-29T00:02:00.000Z',
    '2026-12-29T00:02:00.000Z'
  ),
  (
    'tt_20261229_0000_tra_emu3000_derailment_tcms_warning',
    '2026-12-29:TW:tra-emu3000-derailment-tcms-warning',
    'TW',
    'tra-emu3000-derailment-tcms-warning',
    'taiwan railway emu3000 derailment tcms train control system issued warning prior to crash',
    '轨道交通',
    '2000+',
    2000,
    93,
    '[{"title":"離譜出軌 台鐵：列車控制系統曾示警","url":"https://tw.news.yahoo.com/%E9%9B%A2%E8%AD%9C%E5%87%BA%E8%BB%8C-%E5%8F%B0%E9%90%B5-%E5%88%97%E8%BB%8A%E6%8E%A7%E5%88%B6%E7%B3%BB%E7%B5%B1%E6%9B%BE%E7%A4%BA%E8%AD%A6-224005795.html","source":"Yahoo新聞","snippet":"Taiwan Railways acknowledged that the TCMS train control management system alerted the driver before the EMU3000 derailment, while passengers reported failed emergency intercoms."}]',
    'Yahoo新聞',
    'published',
    'trend_20261229_0000_tra_emu3000_derailment_tcms_warning',
    '2026-12-29T00:03:00.000Z',
    '2026-12-29T00:03:00.000Z',
    '2026-12-29T00:03:00.000Z'
  ),
  (
    'tt_20261229_0000_comiket_109_tokyo_big_sight_450k_visitors',
    '2026-12-29:JP:comiket-109-tokyo-big-sight-450k-visitors',
    'JP',
    'comiket-109-tokyo-big-sight-450k-visitors',
    'comic market 109 opens at tokyo big sight with long queues expecting 450000 attendees',
    '内容生态',
    '5000+',
    5000,
    90,
    '[{"title":"コミケに長蛇の列 45万人来場想定","url":"https://news.yahoo.co.jp/pickup/6607999","source":"Yahoo!ニュース","snippet":"Japan''s largest doujinshi event Comic Market 109 opened at Tokyo Big Sight with long morning queues and an expected turnout of 450,000 visitors."}]',
    'Yahoo!ニュース',
    'published',
    'trend_20261229_0000_comiket_109_tokyo_big_sight_450k_visitors',
    '2026-12-29T00:04:00.000Z',
    '2026-12-29T00:04:00.000Z',
    '2026-12-29T00:04:00.000Z'
  ),
  (
    'tt_20261229_0000_sanotts_qr_code_offline_english_speech_ai',
    '2026-12-29:HK:sanotts-qr-code-offline-english-speech-ai',
    'HK',
    'sanotts-qr-code-offline-english-speech-ai',
    'sanotts offline english speech synthesis ai fits inside two qr codes totaling 5.46kb',
    '端侧AI',
    '500+',
    500,
    95,
    '[{"title":"語音合成 AI 塞入 1 張 QR 碼僅 2795 字節 2 張合共 5.46KB 讀任意英文","url":"https://unwire.hk/2026/12/28/ampixa-sanotts-qr-code-offline-english-speech/ai/","source":"Unwire.hk","snippet":"An extreme compression project packs the sanoTTS speech synthesis model and English grapheme-to-phoneme data into two QR codes totaling 5.46KB for offline synthesis."}]',
    'Unwire.hk',
    'published',
    'trend_20261229_0000_sanotts_qr_code_offline_english_speech_ai',
    '2026-12-29T00:05:00.000Z',
    '2026-12-29T00:05:00.000Z',
    '2026-12-29T00:05:00.000Z'
  ),
  (
    'tt_20261229_0000_hzmb_smart_clearance_ai_drive_through_2027',
    '2026-12-29:HK:hzmb-smart-clearance-ai-drive-through-2027',
    'HK',
    'hzmb-smart-clearance-ai-drive-through-2027',
    'hong kong zhuhai macao bridge smart clearance drive through pilot launches january 4',
    '数字政务',
    '1000+',
    1000,
    92,
    '[{"title":"港珠澳大橋「智通行」1 月 4 日啟用 合資格旅客免下車","url":"https://unwire.hk/2026/12/28/hong-kong-zhuhai-macao-bridge-ai-car-clearance/life-tech/smartcity/","source":"Unwire.hk","snippet":"The Hong Kong-Zhuhai-Macao Bridge Hong Kong Port launches its Smart Clearance drive-through pilot on January 4, 2027, cutting average clearance time from 2 minutes to 20 seconds."}]',
    'Unwire.hk',
    'published',
    'trend_20261229_0000_hzmb_smart_clearance_ai_drive_through_2027',
    '2026-12-29T00:06:00.000Z',
    '2026-12-29T00:06:00.000Z',
    '2026-12-29T00:06:00.000Z'
  ),
  (
    'tt_20261229_0000_dnp_expands_semiconductor_plant_ai_hbm',
    '2026-12-29:TW:dnp-expands-semiconductor-plant-ai-hbm',
    'TW',
    'dnp-expands-semiconductor-plant-ai-hbm',
    'dai nippon printing expands saitama semiconductor plant for ai and hbm materials',
    '半导体',
    '500+',
    500,
    93,
    '[{"title":"大日本印刷擴建半導體生產基地，日本材料大廠看準 AI 世代商機","url":"https://finance.technews.tw/2026/12/29/dnp-ai/","source":"TechNews 科技新報","snippet":"Dai Nippon Printing (DNP) announced a new six-story 10,000-square-meter semiconductor facility at its Kamifukuoka plant in Saitama to meet surging AI, HPC, and HBM material demand."}]',
    'TechNews 科技新報',
    'published',
    'trend_20261229_0000_dnp_expands_semiconductor_plant_ai_hbm',
    '2026-12-29T00:07:00.000Z',
    '2026-12-29T00:07:00.000Z',
    '2026-12-29T00:07:00.000Z'
  ),
  (
    'tt_20261229_0000_saudi_pif_savvy_ea_gaming_merger',
    '2026-12-29:TW:saudi-pif-savvy-ea-gaming-merger',
    'TW',
    'saudi-pif-savvy-ea-gaming-merger',
    'saudi pif confirms merger of savvy games group with electronic arts',
    '游戏开发',
    '1000+',
    1000,
    94,
    '[{"title":"沙烏地阿拉伯主權基金將旗下遊戲部門與美商藝電合併為全球遊戲新巨頭","url":"https://finance.technews.tw/2026/12/29/pif-confirms-savvy-merger-with-ea/","source":"TechNews 科技新報","snippet":"Saudi Arabia''s Public Investment Fund (PIF) confirmed plans to merge its gaming arm Savvy Games Group with Electronic Arts (EA), reshaping the global AAA publishing landscape."}]',
    'TechNews 科技新報',
    'published',
    'trend_20261229_0000_saudi_pif_savvy_ea_gaming_merger',
    '2026-12-29T00:08:00.000Z',
    '2026-12-29T00:08:00.000Z',
    '2026-12-29T00:08:00.000Z'
  ),
  (
    'tt_20261229_0000_chalmers_3_minute_ev_battery_second_life_test',
    '2026-12-29:TW:chalmers-3-minute-ev-battery-second-life-test',
    'TW',
    'chalmers-3-minute-ev-battery-second-life-test',
    'chalmers university develops 3 minute test to estimate retired ev battery capacity',
    '新能源汽车',
    '500+',
    500,
    92,
    '[{"title":"瑞典團隊開發 3 分鐘檢測法，快速估算退役電動車電池剩餘容量","url":"https://technews.tw/2026/12/29/a-3-minute-test-could-give-old-ev-batteries-a-second-life/","source":"TechNews 科技新報","snippet":"Researchers at Sweden''s Chalmers University of Technology published a method in Joule that estimates capacity loss in retired EV battery cells in about 3 minutes."}]',
    'TechNews 科技新報',
    'published',
    'trend_20261229_0000_chalmers_3_minute_ev_battery_second_life_test',
    '2026-12-29T00:09:00.000Z',
    '2026-12-29T00:09:00.000Z',
    '2026-12-29T00:09:00.000Z'
  ),
  (
    'tt_20261229_0000_anthropic_disables_claude_desktop_umber_finch_telemetry',
    '2026-12-29:US:anthropic-disables-claude-desktop-umber-finch-telemetry',
    'US',
    'anthropic-disables-claude-desktop-umber-finch-telemetry',
    'anthropic disables hidden claude desktop device inspection test umber finch',
    'Anthropic',
    '2000+',
    2000,
    98,
    '[{"title":"Anthropic disables hidden Claude Desktop device-inspection test following ''spyware'' accusations","url":"https://www.tomshardware.com/tech-industry/artificial-intelligence/anthropic-disables-hidden-claude-desktop-device-inspection-test-following-spyware-accusations-umber-finch-component-could-tally-keypresses-check-open-ports-and-scan-hardware-to-detect-misuse","source":"Tom''s Hardware","snippet":"Anthropic disabled its hidden Umber Finch telemetry component in Claude Desktop—which could tally keypresses, inspect open ports, and scan hardware—saying it was an anti-abuse test."}]',
    'Tom''s Hardware',
    'published',
    'trend_20261229_0000_anthropic_disables_claude_desktop_umber_finch_telemetry',
    '2026-12-29T00:10:00.000Z',
    '2026-12-29T00:10:00.000Z',
    '2026-12-29T00:10:00.000Z'
  ),
  (
    'tt_20261229_0000_linux_7_5_benchmarks_amd_strix_halo_35pct_gains',
    '2026-12-29:US:linux-7-5-benchmarks-amd-strix-halo-35pct-gains',
    'US',
    'linux-7-5-benchmarks-amd-strix-halo-35pct-gains',
    'early linux 7.5 benchmarks show up to 35 percent gains on amd strix halo',
    'Linux',
    '1000+',
    1000,
    94,
    '[{"title":"Early Linux 7.5 benchmarks deliver up to 35% gains on AMD Strix Halo — synthetic system workloads lead while lighter games see a 3% bump","url":"https://www.tomshardware.com/software/linux/early-linux-7-5-benchmarks-deliver-up-to-35-percent-gains-on-amd-strix-halo-synthetic-system-workloads-lead-while-lighter-games-see-a-3-percent-bump","source":"Tom''s Hardware","snippet":"Early Linux 7.5 kernel benchmarks on AMD Strix Halo show up to 35% gains in synthetic system workloads and around a 3% uplift in lighter games."}]',
    'Tom''s Hardware',
    'published',
    'trend_20261229_0000_linux_7_5_benchmarks_amd_strix_halo_35pct_gains',
    '2026-12-29T00:11:00.000Z',
    '2026-12-29T00:11:00.000Z',
    '2026-12-29T00:11:00.000Z'
  ),
  (
    'tt_20261229_0000_montreal_suburb_ai_traffic_lights_holiday_gridlock',
    '2026-12-29:US:montreal-suburb-ai-traffic-lights-holiday-gridlock',
    'US',
    'montreal-suburb-ai-traffic-lights-holiday-gridlock',
    'ai powered traffic lights cause gridlock in montreal suburb during holiday shopping rush',
    'AI应用',
    '1000+',
    1000,
    93,
    '[{"title":"AI-powered traffic lights cause gridlock in Montréal suburb during holiday shopping rush — city officials claim traffic volume overwhelmed system undergoing pilot program","url":"https://www.tomshardware.com/tech-industry/artificial-intelligence/ai-powered-traffic-lights-cause-gridlock-in-montreal-suburb-during-holiday-shopping-rush-city-officials-claim-traffic-volume-overwhelmed-system-undergoing-pilot-program","source":"Tom''s Hardware","snippet":"An AI-powered NoTraffic signal pilot in Saint-Jérôme near Montréal caused severe holiday gridlock after extreme shopping traffic overwhelmed the adaptive system."}]',
    'Tom''s Hardware',
    'published',
    'trend_20261229_0000_montreal_suburb_ai_traffic_lights_holiday_gridlock',
    '2026-12-29T00:12:00.000Z',
    '2026-12-29T00:12:00.000Z',
    '2026-12-29T00:12:00.000Z'
  ),
  (
    'tt_20261229_0000_us_navy_shipboard_3d_printing_mission_readiness',
    '2026-12-29:US:us-navy-shipboard-3d-printing-mission-readiness',
    'US',
    'us-navy-shipboard-3d-printing-mission-readiness',
    'us navy highlights shipboard 3d printing cutting critical part wait times to hours',
    '硬科技',
    '500+',
    500,
    89,
    '[{"title":"US Navy highlights benefits of shipboard 3D printing for mission readiness — onboard workshops can make critical parts in hours, avoiding weeks-long waits and keeping units operational","url":"https://www.tomshardware.com/3d-printing/us-navy-highlights-benefits-of-shipboard-3d-printing-for-mission-readiness-onboard-workshops-can-make-critical-parts-in-hours-avoiding-weeks-long-waits-for-traditional-logistics-supply-chains","source":"Tom''s Hardware","snippet":"The U.S. Navy highlighted how onboard 3D printing workshops manufacture critical replacement parts in hours rather than waiting weeks for traditional maritime supply chains."}]',
    'Tom''s Hardware',
    'published',
    'trend_20261229_0000_us_navy_shipboard_3d_printing_mission_readiness',
    '2026-12-29T00:13:00.000Z',
    '2026-12-29T00:13:00.000Z',
    '2026-12-29T00:13:00.000Z'
  ),
  (
    'tt_20261229_0000_springer_nature_websites_offline_cyberattack',
    '2026-12-29:US:springer-nature-websites-offline-cyberattack',
    'US',
    'springer-nature-websites-offline-cyberattack',
    'springer nature websites offline for days following december 24 cyberattack',
    '网络安全',
    '2000+',
    2000,
    96,
    '[{"title":"Springer Nature’s websites have been offline for days after a cyberattack","url":"https://www.theverge.com/tech/1062898/springer-nature-outage-cyberattack","source":"The Verge","snippet":"Academic publisher Springer Nature kept its websites offline for three days while investigating a cyberattack detected on December 24."}]',
    'The Verge',
    'published',
    'trend_20261229_0000_springer_nature_websites_offline_cyberattack',
    '2026-12-29T00:14:00.000Z',
    '2026-12-29T00:14:00.000Z',
    '2026-12-29T00:14:00.000Z'
  ),
  (
    'tt_20261229_0000_trump_ai_export_control_bill_becomes_law',
    '2026-12-29:US:trump-ai-export-control-bill-becomes-law',
    'US',
    'trump-ai-export-control-bill-becomes-law',
    'trump refuses to sign tougher ai chip export control bill but lets it become law',
    '芯片管制',
    '5000+',
    5000,
    98,
    '[{"title":"Trump refuses to sign tougher AI export control bill — but will let it become law","url":"https://www.theverge.com/ai-artificial-intelligence/1062867/trump-export-controls-modernization-act","source":"The Verge","snippet":"President Donald Trump called the tougher AI chip export controls legislation misguided and refused to sign it, yet opted not to veto it, allowing it to become law."}]',
    'The Verge',
    'published',
    'trend_20261229_0000_trump_ai_export_control_bill_becomes_law',
    '2026-12-29T00:15:00.000Z',
    '2026-12-29T00:15:00.000Z',
    '2026-12-29T00:15:00.000Z'
  ),
  (
    'tt_20261229_0000_amazon_echo_show_16_alexa_plus_smart_display',
    '2026-12-29:US:amazon-echo-show-16-alexa-plus-smart-display',
    'US',
    'amazon-echo-show-16-alexa-plus-smart-display',
    'amazon echo show 16 review alexa plus smart display for kitchen',
    'AI硬件',
    '500+',
    500,
    90,
    '[{"title":"With the Echo Show 16, Amazon finally put a computer in my kitchen","url":"https://www.theverge.com/tech/1062769/echo-show-16-review-amazon-alexa-plus-smart-display","source":"The Verge","snippet":"The Verge reviews Amazon''s Echo Show 16, praising its intuitive dashboard, family calendar, and Alexa+ integration while criticizing its default ad clutter."}]',
    'The Verge',
    'published',
    'trend_20261229_0000_amazon_echo_show_16_alexa_plus_smart_display',
    '2026-12-29T00:16:00.000Z',
    '2026-12-29T00:16:00.000Z',
    '2026-12-29T00:16:00.000Z'
  ),
  (
    'tt_20261229_0000_when_openai_ships_your_roadmap_2027_lessons',
    '2026-12-29:US:when-openai-ships-your-roadmap-2027-lessons',
    'US',
    'when-openai-ships-your-roadmap-2027-lessons',
    'when openai ships your roadmap 5 lessons for ai founders in 2027',
    'OpenAI',
    '1000+',
    1000,
    94,
    '[{"title":"When OpenAI ships your roadmap: 5 lessons for AI founders in 2027","url":"https://techcrunch.com/2026/12/28/when-openai-ships-your-roadmap-5-lessons-for-ai-founders-in-2027/","source":"TechCrunch","snippet":"As OpenAI and Anthropic expand directly into application layers, investors and tech executives share five survival lessons for AI startup founders heading into 2027."}]',
    'TechCrunch',
    'published',
    'trend_20261229_0000_when_openai_ships_your_roadmap_2027_lessons',
    '2026-12-29T00:17:00.000Z',
    '2026-12-29T00:17:00.000Z',
    '2026-12-29T00:17:00.000Z'
  ),
  (
    'tt_20261229_0000_apple_wins_document_order_against_openai_trade_secrets',
    '2026-12-29:US:apple-wins-document-order-against-openai-trade-secrets',
    'US',
    'apple-wins-document-order-against-openai-trade-secrets',
    'apple wins document order against openai in trade secret lawsuit',
    '苹果',
    '1000+',
    1000,
    95,
    '[{"title":"Apple wins document order against OpenAI, but must narrow its searches","url":"https://9to5mac.com/2026/12/28/apple-wins-document-order-against-openai-but-must-narrow-its-searches/","source":"9to5Mac","snippet":"U.S. District Judge Edward J. Davila partially granted Apple''s motion compelling OpenAI and former Apple executive Tang Tan to turn over documents in their trade secret lawsuit."}]',
    '9to5Mac',
    'published',
    'trend_20261229_0000_apple_wins_document_order_against_openai_trade_secrets',
    '2026-12-29T00:18:00.000Z',
    '2026-12-29T00:18:00.000Z',
    '2026-12-29T00:18:00.000Z'
  ),
  (
    'tt_20261229_0000_starlink_patches_dishy_terminal_rce_vulnerability',
    '2026-12-29:GB:starlink-patches-dishy-terminal-rce-vulnerability',
    'GB',
    'starlink-patches-dishy-terminal-rce-vulnerability',
    'starlink praised for quick patch of rce vulnerability in dishy terminal',
    'SpaceX',
    '1000+',
    1000,
    96,
    '[{"title":"Starlink praised for quick patch of RCE vuln in Dishy terminal","url":"https://www.theregister.com/security/2026/12/28/starlink-praised-for-quick-patch-of-rce-vuln-in-dishy-terminal/5318495","source":"The Register","snippet":"Security researchers praised SpaceX Starlink for rapidly patching a remote code execution vulnerability that allowed full control of Dishy terminals without physical access."}]',
    'The Register',
    'published',
    'trend_20261229_0000_starlink_patches_dishy_terminal_rce_vulnerability',
    '2026-12-29T00:19:00.000Z',
    '2026-12-29T00:19:00.000Z',
    '2026-12-29T00:19:00.000Z'
  ),
  (
    'tt_20261229_0000_airbus_10_year_100_sap_systems_cloud_migration',
    '2026-12-29:GB:airbus-10-year-100-sap-systems-cloud-migration',
    'GB',
    'airbus-10-year-100-sap-systems-cloud-migration',
    'airbus unveils 10 year plan to migrate over 100 sap systems to s4 hana cloud',
    '云计算',
    '500+',
    500,
    91,
    '[{"title":"Airbus files 10-year flight plan to herd 100+ SAP systems into the cloud","url":"https://www.theregister.com/databases/2026/12/28/airbus-files-10-year-flight-plan-to-herd-100-sap-systems-into-the-cloud/5315361","source":"The Register","snippet":"Airbus laid out a 10-year modernization plan to consolidate more than 100 legacy SAP instances down to around 30 cloud-based S/4 HANA applications, starting with HR."}]',
    'The Register',
    'published',
    'trend_20261229_0000_airbus_10_year_100_sap_systems_cloud_migration',
    '2026-12-29T00:20:00.000Z',
    '2026-12-29T00:20:00.000Z',
    '2026-12-29T00:20:00.000Z'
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
