-- Idempotent seed migration for 2026-12-25 12:00 UTC batch of 20 AI-polished Chinese trend posts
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
    'trend_20261225_1200_grok_48_looped_model_beta',
    'official_trends',
    '弃用原方案！马斯克官宣 Grok 4.8 改用 1.8 万亿参数循环模型架构，圣诞节后迎 Beta 版'
      || char(10) || char(10)
      || '据 unwire.hk 报道，Elon Musk 在 X 平台透露，旗下 xAI 模型 Grok 4.8 已决定放弃原定技术方案，转而采用 1.8 万亿参数的循环模型（looped model）架构，并预告圣诞节后不久就会推出 Beta 测试版本。'
      || char(10) || char(10)
      || '深度观察：所谓循环模型（Looped Transformer）架构，核心思路是在推理与计算深度上复用同一组权重层进行多轮迭代「思考」，相当于把部分「横向堆参数」转化为「纵向复算深度」。在大模型预训练边际收益放缓、显存带宽成为推理最大瓶颈的当下，循环架构有望在有限参数显存占用下换取更强的多步逻辑推理能力，同时灵活按问题难度动态分配计算步数（Test-time Compute）。不过，循环深度增加也会直接拉长单 Token 延迟并考验 KV Cache 与训练梯度稳定性，Grok 4.8 Beta 版的实测吞吐与长链路推理表现将是检验该路线能否大规模商用的关键样本。'
      || char(10) || char(10)
      || '讨论引导：在大模型下一阶段的架构演进中，你更看好继续横向扩充万亿级 MoE 参数，还是像 Grok 4.8 这样通过循环模型架构提升单位参数的「反复思考」深度？'
      || char(10) || char(10)
      || '#人工智能 #AI算力 #AI应用 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- unwire.hk: https://unwire.hk/2026/12/25/grok-48-looped-model/ai/',
    'https://cdn.unwire.hk/wp-content/uploads/2026/12/fb_grok-48-looped-model.png',
    '[{"url":"https://cdn.unwire.hk/wp-content/uploads/2026/12/fb_grok-48-looped-model.png","alt":"马斯克宣布 Grok 4.8 改用 1.8 万亿参数循环模型架构并预告 Beta 版配图"}]',
    '["人工智能","AI算力","AI应用","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-25T12:01:00.000Z',
    '2026-12-25T12:01:00.000Z'
  ),
  (
    'trend_20261225_1200_korea_customs_ai_cyberattack_breach',
    'official_trends',
    'AI 自动化攻击直指国家级政务口岸！韩国海关旅客申报系统疑遭入侵，约 86 万人资料恐外泄'
      || char(10) || char(10)
      || '据 unwire.hk 报道，韩国海关旅客网上申报系统疑似遭到黑客利用 AI 工具发起定向网络攻击，初步评估约有 86 万名旅客的姓名、出生日期以及护照号码前 3 位数字等个人敏感资料面临外泄风险。'
      || char(10) || char(10)
      || '深度观察：跨境旅客申报系统天生属于「高并发公网暴露 + 高敏感身份数据汇聚」的典型目标。一旦攻击者借助生成式 AI 与自动化漏洞探测 Agent 组合发起高速探测、参数模糊测试与绕过 WAF 规则，传统依赖静态特征库和人工值守的政务防御体系极易在短时间内被撕开缺口。更严峻的是，姓名、出生日期与护照号前缀虽看似不完整，但足以在灰产撞库与精准钓鱼中被二次拼接利用。数字政务平台亟需在架构层落实最小数据留存周期、字段级加密脱敏与基于行为异常的实时熔断机制，把单点接口沦陷的爆炸半径压到最低。'
      || char(10) || char(10)
      || '讨论引导：面对越来越高频的 AI 自动化网络攻击，你认为公共政务与出入境系统应该强制执行「过境即焚」的短周期数据清除策略，还是引入更严格的零信任与硬件鉴权？'
      || char(10) || char(10)
      || '#网络安全 #AI安全 #数据泄露 #数字政务'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- unwire.hk: https://unwire.hk/2026/12/25/korea-customs-data-breach/tech-secure/',
    'https://cdn.unwire.hk/wp-content/uploads/2026/12/fb_korea-customs-data-breach.png',
    '[{"url":"https://cdn.unwire.hk/wp-content/uploads/2026/12/fb_korea-customs-data-breach.png","alt":"韩国海关旅客网上申报系统疑遭 AI 攻击致约 86 万人资料或外泄配图"}]',
    '["网络安全","AI安全","数据泄露","数字政务"]',
    'zh',
    0,
    0,
    '2026-12-25T12:02:00.000Z',
    '2026-12-25T12:02:00.000Z'
  ),
  (
    'trend_20261225_1200_amd_zen_linux_75_delete_67_lines',
    'official_trends',
    '删代码比写代码更快！Linux 7.5 仅删 67 行内核代码，AMD Zen 1 至 Zen 4 特定内存操作提速高达 8%'
      || char(10) || char(10)
      || '据 Tom''s Hardware 报道，Linux 7.5 内核即将合入一项极为精炼的底层补丁：在不新增任何一行功能代码的前提下，仅通过删除 67 行冗余代码，就能让 AMD Zen 1 至 Zen 4 架构处理器在特定内存管理操作中获得最高 8% 的性能提升。'
      || char(10) || char(10)
      || '深度观察：这堪称系统软件工程领域「做减法释放硬件潜能」的教科书级案例。在操作系统内核的 TLB 刷新、页表维护与内存屏障等热点路径上，历史遗留的保守分支判断或过时硬件勘误（Errata）往往会带来持续的指令流水线停顿与微架构开销。随着社区维护者重新审视微架构手册与真实基准剖析，移除不再必要的软件绕行逻辑，就能让跨越四代架构的数千万颗存量 AMD 服务器与桌面 CPU 免费白嫖可观的吞吐收益。这也提醒工程团队：性能优化不仅要靠堆新算法，定期审计并清理历史包袱代码往往性价比更高。'
      || char(10) || char(10)
      || '讨论引导：你在日常开发或运维中，有没有遇到过「删掉一段历史遗留代码，结果性能暴涨或顽固 Bug 直接消失」的爽快瞬间？'
      || char(10) || char(10)
      || '#Linux #开源生态 #半导体 #软件工程'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Tom''s Hardware: https://www.tomshardware.com/software/linux/amd-zen-1-to-zen-4-cpus-to-get-performance-boost-after-67-lines-of-linux-code-deleted-certain-memory-operations-up-to-8-percent-faster-with-no-new-code-added',
    'https://cdn.mos.cms.futurecdn.net/NEtVwmnEYYbsRdAy4b6GBh-1999-80.jpg',
    '[{"url":"https://cdn.mos.cms.futurecdn.net/NEtVwmnEYYbsRdAy4b6GBh-1999-80.jpg","alt":"Linux 7.5 删除 67 行代码令 AMD Zen 1 至 Zen 4 特定内存操作提速 8% 配图"}]',
    '["Linux","开源生态","半导体","软件工程"]',
    'zh',
    0,
    0,
    '2026-12-25T12:03:00.000Z',
    '2026-12-25T12:03:00.000Z'
  ),
  (
    'trend_20261225_1200_microsoft_paywalls_notepad_paint_ai',
    'official_trends',
    '连记事本和画图也要订阅制了！微软将 7 项记事本 AI 工具与画图生成纳入付费墙，月费 9.99 美元起'
      || char(10) || char(10)
      || '据 Tom''s Hardware 报道，微软已正式将 Windows 记事本（Notepad）中的 7 项 AI 辅助工具以及画图（Paint）里的 Image Creator 纳入 Microsoft 365 付费墙，用户不仅需要登录微软账号，还需订阅起价 9.99 美元/月的套餐方可继续使用，仅保留画图中的 Generative Erase 功能免费。'
      || char(10) || char(10)
      || '深度观察：这标志着消费级操作系统自带工具的「AI 免费尝鲜期」正在加速收尾。云端大模型文本改写与文生图推理每一次点击都在消耗真金白银的 GPU 算力，在免费铺量完成用户习惯教育后，微软势必将其收归 Microsoft 365 订阅漏斗以覆盖推理成本并拉升 ARPU。但从产品体验看，记事本与画图在用户心智中一直代表着「极简、离线、开箱即用、零打扰」的系统工具；当轻量工具频繁弹出登录提示与付费墙时，不仅会引发老用户反感，也可能把追求纯净体验的用户推向开源替代品或完全离线的本地小模型工具。'
      || char(10) || char(10)
      || '讨论引导：你会为了 Windows 自带记事本和画图里的 AI 功能付费订阅吗？还是更希望系统内置工具回归纯粹离线、把 AI 能力交给独立应用或本地模型？'
      || char(10) || char(10)
      || '#微软 #AI应用 #产品设计 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Tom''s Hardware: https://www.tomshardware.com/software/windows/microsoft-paywalls-notepads-seven-ai-tools-and-paints-image-creator-plans-start-at-usd9-99-per-month-while-generative-erase-stays-free',
    'https://cdn.mos.cms.futurecdn.net/Lprea3UQKgEfTJQJKLT4qa-1920-80.jpg',
    '[{"url":"https://cdn.mos.cms.futurecdn.net/Lprea3UQKgEfTJQJKLT4qa-1920-80.jpg","alt":"微软将 Windows 记事本 AI 工具与画图 Image Creator 纳入付费墙配图"}]',
    '["微软","AI应用","产品设计","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-25T12:04:00.000Z',
    '2026-12-25T12:04:00.000Z'
  ),
  (
    'trend_20261225_1200_nvidia_ai_chips_glut_us_restrictions',
    'official_trends',
    '受限渠道突现阶段性过剩！美国新一轮出口管制落地后，英伟达二手 AI 服务器市场承压震荡'
      || char(10) || char(10)
      || '据 Tom''s Hardware 报道，在美国新一轮 AI 芯片出口限制措施落地后，部分受限渠道反而出现了英伟达 AI 芯片的阶段性供应过剩，由于合规接盘买家骤减，原本炙手可热的二手 AI 服务器流通商与中间商正面临严峻的库存与价格冲击。'
      || char(10) || char(10)
      || '深度观察：AI 算力市场正在呈现出强烈的「结构性冰火两重天」：一边是北美超大规模云厂对最新世代满血机架的持续排单，另一边则是被出口管制与合规审查切碎的二级流通与中端加速卡市场出现流动性冻结。对算力租赁商和二级硬件贸易商而言，高单价 GPU 服务器的折旧曲线本就受制于新架构迭代与液冷机房配套，一旦地缘合规边界突变导致跨境转售渠道收窄，资产残值会瞬间重估。这也促使全球企业与区域云厂商更加重视算力采购的合规确定性与多架构异构容灾，避免押注单一受限流通池。'
      || char(10) || char(10)
      || '讨论引导：在最新旗舰卡一卡难求、二手受限渠道却出现积压的分化格局下，你认为未来 1-2 年中小团队租用推理算力的价格会明显松动吗？'
      || char(10) || char(10)
      || '#英伟达 #AI芯片 #芯片管制 #AI算力'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Tom''s Hardware: https://www.tomshardware.com/pc-components/gpus/nvidia-ai-chips-hit-glut-in-the-wake-of-fresh-us-government-restrictions-used-market-shocked-with-fewer-customers-to-buy-servers',
    'https://cdn.mos.cms.futurecdn.net/9s4UsdKsEMr8jgYi7ejnqS-2560-80.jpg',
    '[{"url":"https://cdn.mos.cms.futurecdn.net/9s4UsdKsEMr8jgYi7ejnqS-2560-80.jpg","alt":"美国新一轮出口限制后英伟达 AI 芯片及二手服务器市场出现阶段性过剩配图"}]',
    '["英伟达","AI芯片","芯片管制","AI算力"]',
    'zh',
    0,
    0,
    '2026-12-25T12:05:00.000Z',
    '2026-12-25T12:05:00.000Z'
  ),
  (
    'trend_20261225_1200_ai_tech_7year_memory_supply_deals',
    'official_trends',
    '一锁就是七年！AI 巨头疯抢长达 7 年存储芯片长约，手机与车企被迫同步加入产能争夺战'
      || char(10) || char(10)
      || '据 Tom''s Hardware 报道，为避免超大型 AI 数据中心因缺芯延期交付，多家头部 AI 科技公司正积极与上游原厂谈判长达 7 年的存储芯片长期供应协议（LTA）；与此同时，智能手机与汽车产业客户也在被迫加速锁定多年期供货合同，以防核心内存产能被全面挤占。'
      || char(10) || char(10)
      || '深度观察：过去 DRAM 与 NAND 一直是典型的强周期大宗商品，通常以季度或年度议价为主；如今 AI 巨头直接把合同期限拉长到 7 年，本质上是在重塑整个半导体存储行业的定价权与晶圆排产逻辑。HBM 与高密度企业级 DDR5 不仅单颗消耗的晶圆面积远高于传统颗粒，还占用了最稀缺的先进封装产能，导致原厂扩产资源高度向 AI 倾斜。这种「虹吸效应」传导至下游，意味着手机与智能汽车厂商如果不提前用长约锁量，未来几年可能面临成本飙升甚至关键元器件断供的风险，整机供应链的库存金融与采购策略正在发生深层变革。'
      || char(10) || char(10)
      || '讨论引导：当 AI 数据中心用 7 年长约锁死上游存储晶圆产能，你担心明年起手机、PC 和新能源车的内存配置会因此「涨价或缩水」吗？'
      || char(10) || char(10)
      || '#半导体供应链 #AI算力 #半导体 #汽车产业'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Tom''s Hardware: https://www.tomshardware.com/tech-industry/semiconductors/ai-tech-companies-now-seek-up-to-7-year-long-term-memory-supply-agreements-report-says-customers-from-mobile-automotive-industries-also-locking-down-multi-year-contracts-to-secure-memory-chips',
    'https://cdn.mos.cms.futurecdn.net/7kzT6AooiLQM6sBGz8YDKg-2000-80.jpg',
    '[{"url":"https://cdn.mos.cms.futurecdn.net/7kzT6AooiLQM6sBGz8YDKg-2000-80.jpg","alt":"AI 科技公司寻求长达 7 年存储芯片长期供应协议配图"}]',
    '["半导体供应链","AI算力","半导体","汽车产业"]',
    'zh',
    0,
    0,
    '2026-12-25T12:06:00.000Z',
    '2026-12-25T12:06:00.000Z'
  ),
  (
    'trend_20261225_1200_softbank_sb_energy_ipo_pause_datacenter',
    'official_trends',
    '5,000 亿美元算力豪赌迎现实大考！软银暂缓能源子公司 SB Energy 上市，美国数据中心配套受瞩目'
      || char(10) || char(10)
      || '据 TechNews 引述彭博报道，软银集团已决定暂缓旗下能源子公司 SB Energy Inc. 的公开上市计划。由于该公司正主导美国俄亥俄州超大型数据中心的能源基础设施配套，此举令孙正义雄心勃勃的 5,000 亿美元美国 AI 数据中心投资蓝图面临资本节奏与执行落地的新考验。'
      || char(10) || char(10)
      || '深度观察：这则资本市场动态精准戳中了当下 AI 基础设施扩张的最大命门——「算力的尽头是电力，电力的尽头是长周期重资产融资」。吉瓦级 AI 数据中心不仅要面对变电站审批、燃气轮机/新能源并网排期等物理瓶颈，更需要海量的前置资本开支；而能源基础设施资产回报周期长、杠杆敏感度高，公开市场在估值折价与利率波动期未必愿意为高投入前期买单。暂缓 IPO 意味着软银需要通过私募基建基金、项目债或战略合资来填补资金桥，这也再次印证：宏大的千亿美元级算力宣言能否落地，最终取决于电力交付与金融工程的双重闭环。'
      || char(10) || char(10)
      || '讨论引导：面对动辄千亿美元级别的 AI 数据中心投资热潮，你认为未来 3 年真正卡住算力扩张脖子的会是 GPU 产能、电网电力配套，还是资本市场的耐心？'
      || char(10) || char(10)
      || '#AI算力 #基础设施 #资本市场 #能源电网'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- TechNews: https://finance.technews.tw/2026/12/25/masayoshi-sons-500-billion-data-center-bet-tested-by-unit-ipo-pause/',
    'https://img.technews.tw/wp-content/uploads/2026/12/25153549/AP26081088973092.jpg',
    '[{"url":"https://img.technews.tw/wp-content/uploads/2026/12/25153549/AP26081088973092.jpg","alt":"软银暂缓子公司 SB Energy 上市计划令 5000 亿美元数据中心布局受考验配图"}]',
    '["AI算力","基础设施","资本市场","能源电网"]',
    'zh',
    0,
    0,
    '2026-12-25T12:07:00.000Z',
    '2026-12-25T12:07:00.000Z'
  ),
  (
    'trend_20261225_1200_pnas_ai_5min_chat_changes_beliefs',
    'official_trends',
    '五分钟就能扭转近三成人的固有认知！《PNAS Nexus》研究揭示 AI 对话惊人说服力，治理边界引热议'
      || char(10) || char(10)
      || '据 TechNews 报道，一项发表于权威期刊《PNAS Nexus》的在线实验显示，受试者仅需与 AI 聊天机器人进行 5 分钟的针对性对话，就有高达 29% 的人放弃了原先持有的错误信念。这一实证结果迅速引发学界与行业对 AI 认知影响力及信息治理红线的深度讨论。'
      || char(10) || char(10)
      || '深度观察：为什么 AI 能在短短 5 分钟内做到人类辩论往往耗时数小时都难以达成的效果？关键在于大模型同时具备「无限耐心、零情绪对抗、即时调用海量具体证据」以及「千人千面自适应论证」的能力，精准避开了人类交流中最容易触发的防御心理。但这枚硬币的另一面同样令人警觉：如果这套高效率的个性化说服机制被用于辟谣与科普，它是极佳的公共理性工具；一旦被恶意行为体用于政治操纵、消费诱导或虚假信息渗透，其规模化认知塑形能力将远超传统水军。因此，AI 治理亟需建立交互式说服透明度标识与防操纵安全评估基准。'
      || char(10) || char(10)
      || '讨论引导：既然 AI 的针对性对话在 5 分钟内就能改变近三成人的看法，你更期待它成为打击谣言与伪科学的利器，还是更担心它被滥用于精准舆论操纵？'
      || char(10) || char(10)
      || '#人工智能 #AI治理 #AI应用 #内容生态'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- TechNews: https://technews.tw/2026/12/25/just-5-minutes-with-ai-changed-nearly-1-in-3-peoples-minds/',
    'https://img.technews.tw/wp-content/uploads/2025/08/15143618/Gemini_Generated_Image_gfacqkgfacqkgfac.jpg',
    '[{"url":"https://img.technews.tw/wp-content/uploads/2025/08/15143618/Gemini_Generated_Image_gfacqkgfacqkgfac.jpg","alt":"PNAS Nexus 研究显示与 AI 对话五分钟可让 29% 受试者放弃错误信念配图"}]',
    '["人工智能","AI治理","AI应用","内容生态"]',
    'zh',
    0,
    0,
    '2026-12-25T12:08:00.000Z',
    '2026-12-25T12:08:00.000Z'
  ),
  (
    'trend_20261225_1200_malaysia_myniise_biometric_digital_id',
    'official_trends',
    '新马跨境通关全面迈入刷脸数字时代！马来西亚元旦起通过 MyNIISe 向外籍旅客签发生物识别数字 ID'
      || char(10) || char(10)
      || '据 CNA 报道，马来西亚官方宣布自 2027 年 1 月 1 日起，将通过新版移民应用 MyNIISe 面向外籍入境人员签发生物识别数字身份（Biometric Digital ID），旨在打通无纸化自助通关流程，大幅缓解新马陆路口岸及国际机场的高峰通行压力。'
      || char(10) || char(10)
      || '深度观察：新马长堤是全球最繁忙的跨境陆路通道之一，日均数十万人次的通勤客流对口岸吞吐率提出了极限要求。通过移动端提前完成护照芯片核验与生物特征绑定，再在闸机端以动态加密二维码叠加人脸活体比对放行，能够把单人通关耗时压缩至数秒级别，是数字政务基础设施升级的典范。但与此同时，跨境集中采集外籍旅客的不可变更生物特征数据，也对底层系统的端到端加密存储、数据跨境合规以及系统高可用灾备提出了严苛要求——一旦节假日高峰出现 App 宕机或生物库同步延迟，必须具备秒级降级人工通道的应急机制。'
      || char(10) || char(10)
      || '讨论引导：在经常往返跨境口岸或国际机场出行时，你愿意为了「几秒丝滑自助通关」提前在官方 App 注册生物识别数字身份，还是对上传生物特征仍抱有隐私顾虑？'
      || char(10) || char(10)
      || '#数字政务 #隐私保护 #航空出行 #新加坡'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- CNA: https://www.channelnewsasia.com/asia/malaysia-issue-biometric-digital-id-foreigners-immigration-app-6736871',
    'https://dam.mediacorp.sg/image/upload/s--Ui_7c_xr--/c_crop,h_1011,w_1799,x_1,y_170/c_fill,g_auto,h_676,w_1200/fl_relative,g_south_east,l_mediacorp:cna:watermark:2023-11:afp_watermark_14112023,w_0.1/f_auto,q_auto/v1/mediacorp/cna/image/2026/12/25/afp-20251010-78ba8fb-v1-midres-singaporemalaysiaeconomyborder.jpg?itok=1tRx36VZ',
    '[{"url":"https://dam.mediacorp.sg/image/upload/s--Ui_7c_xr--/c_crop,h_1011,w_1799,x_1,y_170/c_fill,g_auto,h_676,w_1200/fl_relative,g_south_east,l_mediacorp:cna:watermark:2023-11:afp_watermark_14112023,w_0.1/f_auto,q_auto/v1/mediacorp/cna/image/2026/12/25/afp-20251010-78ba8fb-v1-midres-singaporemalaysiaeconomyborder.jpg?itok=1tRx36VZ","alt":"马来西亚宣布通过 MyNIISe 应用向外籍旅客签发生物识别数字身份提升新马通关效率配图"}]',
    '["数字政务","隐私保护","航空出行","新加坡"]',
    'zh',
    0,
    0,
    '2026-12-25T12:09:00.000Z',
    '2026-12-25T12:09:00.000Z'
  ),
  (
    'trend_20261225_1200_x_free_users_long_form_articles',
    'official_trends',
    '放开付费门槛争夺深度创作者！X 平台正式向所有免费用户开放长文章（Articles）发布功能'
      || char(10) || char(10)
      || '据 Engadget 报道，社交平台 X 正式宣布向免费用户全面开放长文章（Articles）排版与发布功能。该能力此前长期仅限付费订阅用户专享，此次解除门槛被视为 X 进一步留住专业写作者、减少外链跳转并直面 Substack 等长内容平台竞争的重要一步。'
      || char(10) || char(10)
      || '深度观察：将长文创作从「付费特权」下放为「全员基础能力」，反映出社交平台内容供给策略的务实转向。过去仅对付费用户开放虽然提升了订阅权益的纸面吸引力，但也把大量不愿为发帖付费的行业专家、独立研究员和长尾深度作者挡在了门外，导致高质量长文依然流向外部博客或 Newsletter，X 只能承接碎片化的外链导流。放开门槛后，结合信息流内原生阅读体验与评论互动闭环，平台既能拉高用户停留时长，又能为旗下大模型持续沉淀高质量结构化语料；但随之而来的挑战是如何防止 AI 批量生成的低质长文水军淹没信息流，这极度考验推荐算法的内容信噪比治理能力。'
      || char(10) || char(10)
      || '讨论引导：如果社交平台把原生富文本长文功能免费开放，你会更倾向直接在社交平台里发长文沉淀粉丝，还是依然坚持把深度内容放在独立博客或 Newsletter 上？'
      || char(10) || char(10)
      || '#内容生态 #产品设计 #行业观察 #数字化转型'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Engadget: https://www.engadget.com/2356544/x-free-users-long-form-articles/',
    'https://www.engadget.com/img/gallery/xs-free-users-can-now-post-long-form-articles/l-intro-1798196136.jpg',
    '[{"url":"https://www.engadget.com/img/gallery/xs-free-users-can-now-post-long-form-articles/l-intro-1798196136.jpg","alt":"社交平台 X 向免费用户开放长文章发布功能配图"}]',
    '["内容生态","产品设计","行业观察","数字化转型"]',
    'zh',
    0,
    0,
    '2026-12-25T12:10:00.000Z',
    '2026-12-25T12:10:00.000Z'
  ),
  (
    'trend_20261225_1200_tesla_four_new_models_2027',
    'official_trends',
    '2027 产品大年前瞻！盘点特斯拉明年登场的四款新车布局：既有重磅全新车型，也有争议车系谢幕'
      || char(10) || char(10)
      || '据 Engadget 报道，随着全球电动车竞争迈入深水区，特斯拉在 2027 年正迎来近年来最密集的产品矩阵调整周期：涵盖主力现款车系的小幅改款升级、面向细分市场的全新衍生版本、承载增长野心的重磅全新车型，以及某款备受争议车型的谢幕退场。'
      || char(10) || char(10)
      || '深度观察：长期以来，特斯拉凭借极简 SKU 策略把单车制造规模效应与毛利率做到极致，但在中国与欧洲新能源车企高频推新、多价位段精准卡位的围攻下，单一爆款周期老化已成为难以回避的增长瓶颈。2027 年的四线并进本质上是在「守住超级工厂通用平台降本红利」与「扩充产品线覆盖新客群」之间寻找再平衡：一边通过低成本平台和自动驾驶专属车型打开增量空间，一边果断收缩口碑与销量不及预期的边缘产线，把电池、算力与产能资源重新聚焦到最具商业回报的核心矩阵上。'
      || char(10) || char(10)
      || '讨论引导：面对 2027 年特斯拉即将展开的新车大年，你最期待看到更亲民的入门级全新纯电车型、主打无人驾驶的 Cybercab，还是现款主力车型的全面换代升级？'
      || char(10) || char(10)
      || '#特斯拉 #新能源汽车 #汽车产业 #自动驾驶'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Engadget: https://www.engadget.com/2356089/tesla-new-models-debut-2027/',
    'https://www.engadget.com/img/gallery/4-new-tesla-models-making-their-debut-in-2027/l-intro-1798086239.jpg',
    '[{"url":"https://www.engadget.com/img/gallery/4-new-tesla-models-making-their-debut-in-2027/l-intro-1798086239.jpg","alt":"2027 年即将亮相的四款特斯拉新车型产品线前瞻配图"}]',
    '["特斯拉","新能源汽车","汽车产业","自动驾驶"]',
    'zh',
    0,
    0,
    '2026-12-25T12:11:00.000Z',
    '2026-12-25T12:11:00.000Z'
  ),
  (
    'trend_20261225_1200_vw_china_ev_crisis_warning',
    'official_trends',
    '单季巨亏 65 亿美元！大众汽车成西方车企转型「煤矿金丝雀」，中国新能源产业链重塑全球格局'
      || char(10) || char(10)
      || '据 The Verge 深度报道，德国汽车巨头大众集团正陷入罕见经营危机，在单季度录得高达 65 亿美元亏损的同时，正面承受来自中国新能源车企在智能座舱、三电成本与研发迭代速度上的生存级冲击，被业内视为整个西方传统汽车工业转型的预警信号。'
      || char(10) || char(10)
      || '深度观察：大众的困境绝非单一车型失误，而是百年燃油车工程范式与「软件定义汽车 + 垂直整合电驱供应链」新范式剧烈碰撞的缩影。传统 Tier 1 分布式 ECU 采购体系叠加庞大的本土产线与工会包袱，使得老牌巨头在电子电气架构重构、OTA 体验以及 18 个月级整车研发周期上处处掣肘；而中国新能源车企借助高度集聚的电池材料集群与本土软件工程红利，已经把高阶智驾与快充平台打入主流家用价位段。当关税壁垒只能提供短暂喘息、无法替代真实产品力时，传统车企唯有彻底重构软件研发组织并与领先电驱生态深度结盟，才可能避免被时代边缘化。'
      || char(10) || char(10)
      || '讨论引导：面对单季巨亏与智能化浪潮的双重夹击，你认为大众等欧洲传统豪门还能靠深度合资与架构重构打赢翻身仗，还是全球汽车业已经进入不可逆的洗牌终局？'
      || char(10) || char(10)
      || '#汽车产业 #新能源汽车 #全球经济 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- The Verge: https://www.theverge.com/transportation/1058612/vw-china-ev-crisis-western-automakers-warning',
    'https://platform.theverge.com/wp-content/uploads/sites/2/2026/12/gettyimages-2306572063.jpg?quality=90&strip=all&crop=0%2C10.737892056687%2C100%2C78.524215886627&w=1200',
    '[{"url":"https://platform.theverge.com/wp-content/uploads/sites/2/2026/12/gettyimages-2306572063.jpg?quality=90&strip=all&crop=0%2C10.737892056687%2C100%2C78.524215886627&w=1200","alt":"德国大众集团面临巨额亏损与中国新能源车企冲击的行业预警配图"}]',
    '["汽车产业","新能源汽车","全球经济","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-25T12:12:00.000Z',
    '2026-12-25T12:12:00.000Z'
  ),
  (
    'trend_20261225_1200_jensen_huang_founder_myth_debate',
    'official_trends',
    '光环之下的组织暗面？外媒深度反思黄仁勋与硅谷「创始人神话」，超大规模巨头治理再起争论'
      || char(10) || char(10)
      || '据 The Verge 深度评论报道，随着英伟达稳居全球 AI 算力核心与科技股风向标，围绕黄仁勋以及硅谷盛行的「创始人神话（Founder Myth）」的另一面正在引发广泛反思，文章剖析了高度集权式扁平管理与个人英雄叙事在数万亿市值巨头长期演进中的潜在隐忧。'
      || char(10) || char(10)
      || '深度观察：在技术范式剧烈跃迁的窗口期，「强创始人模式」确实能凭借极短的决策链路、押注未来十年的战略定力与扁平穿透力（如数十名高管直接汇报）打赢 CUDA 与全栈 AI 基础设施这样的硬仗。但当一家公司成长为关乎全球科技命脉的超级基础设施企业后，高度个人化的决策文化也会带来三重结构性风险：继任梯队断层、内部异见声音衰减以及外部市场将公司估值过度绑定在单一领袖身上。如何把创始人直觉沉淀为可持续运转的工程文化与制度韧性，是每一家万亿级科技巨头都绕不开的治理命题。'
      || char(10) || char(10)
      || '讨论引导：对于英伟达、特斯拉这类万亿级硬科技巨头，你认为高度集权的「强创始人模式」依然是保持技术颠覆力的唯一解，还是迟早需要向更制度化的职业治理过渡？'
      || char(10) || char(10)
      || '#英伟达 #科技股 #人工智能 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- The Verge: https://www.theverge.com/ai-artificial-intelligence/1057707/jensen-huang-founder-myth',
    'https://platform.theverge.com/wp-content/uploads/sites/2/2026/12/JENSEN.jpg?quality=90&strip=all&crop=0%2C10.732984293194%2C100%2C78.534031413613&w=1200',
    '[{"url":"https://platform.theverge.com/wp-content/uploads/sites/2/2026/12/JENSEN.jpg?quality=90&strip=all&crop=0%2C10.732984293194%2C100%2C78.534031413613&w=1200","alt":"探讨黄仁勋与硅谷创始人神话另一面的深度评论配图"}]',
    '["英伟达","科技股","人工智能","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-25T12:13:00.000Z',
    '2026-12-25T12:13:00.000Z'
  ),
  (
    'trend_20261225_1200_foldable_phones_mainstream_2026',
    'official_trends',
    '折叠屏终于跨过主流拐点！2026 复盘：苹果 iPhone Duo 正式入局，反推安卓折叠生态全线加速'
      || char(10) || char(10)
      || '据 WIRED 年度观察报道，历经多年铰链打磨与折痕攻坚，折叠屏手机终于在 2026 年迎来了真正意义上的主流突破——随着苹果首款折叠机型 iPhone Duo 正式切入市场，不仅彻底激活了大众消费者的换机认知，也反过来倒逼安卓阵营折叠屏在轻薄化、大屏应用适配与价格带上全面提速。'
      || char(10) || char(10)
      || '深度观察：回顾智能手表与真无线耳机的普及史，苹果的「后发定标」效应在折叠屏品类上再次显现。折叠屏过去长期停留在极客与商务小众圈层，核心痛点不在硬件参数，而在「展开态的第三方 App 适配碎片化」以及「厚重与耐用性焦虑」。随着 iPhone Duo 凭借统一的开发框架把大屏多任务与连续性交互推向全球主流开发者，整条超薄柔性玻璃（UTG）、精密水滴铰链与高密度硅碳负极电池供应链也随之跨过规模效应临界点，整个智能手机行业正在从直板形态微调迈入真正的多形态并存时代。'
      || char(10) || char(10)
      || '讨论引导：如今折叠屏在厚度、折痕控制和大屏软件适配上都已大幅成熟，你下一部主力机会考虑从直板手机换到折叠屏吗？更偏好左右大折还是上下小折？'
      || char(10) || char(10)
      || '#智能手机 #苹果 #消费电子 #产品设计'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- WIRED: https://www.wired.com/story/expired-tired-wired-foldable-phones/',
    'https://media.wired.com/photos/6b255694cd8c0e83a5d188fd/191:100/w_1280,c_limit/The%20Year%20Foldables%20Went%20Mainstream_v1.jpg',
    '[{"url":"https://media.wired.com/photos/6b255694cd8c0e83a5d188fd/191:100/w_1280,c_limit/The%20Year%20Foldables%20Went%20Mainstream_v1.jpg","alt":"WIRED 年度观察指出 2026 年折叠屏手机随苹果入局跨过主流拐点配图"}]',
    '["智能手机","苹果","消费电子","产品设计"]',
    'zh',
    0,
    0,
    '2026-12-25T12:14:00.000Z',
    '2026-12-25T12:14:00.000Z'
  ),
  (
    'trend_20261225_1200_oled_touchscreen_macbook_pro_tips',
    'official_trends',
    'macOS 与触控交互的新平衡！OLED 触控屏 MacBook Pro 四大进阶玩法：手势调校、屏幕优化与发光 Logo'
      || char(10) || char(10)
      || '据 WIRED 报道，针对苹果首款搭载 OLED 触控显示屏的 MacBook Pro，编辑整理了四项极具实用价值的进阶定制技巧，涵盖触控手势与菜单密度优化、OLED 广色域与防烧屏显示调校，乃至极具情怀的机身发光 Logo 个性化设置，展现了桌面生产力与直接触控的新融合。'
      || char(10) || char(10)
      || '深度观察：苹果曾坚持十余年反对在笔记本电脑上加入触控屏，认为抬手点按会违背人体工学并破坏桌面键鼠的精密交互密度；如今终于在 OLED MacBook Pro 上松口，本质上是交互设计哲学从「非此即彼」走向「上下文自适应」的进化。在保留精准指针与触控板为核心的前提下，系统在手指靠近或轻触控件时动态扩展点击热区，让时间轴拖拽、画布缩放与轻量批注变得极其顺手；而串联 OLED 带来的极致纯黑对比度与低功耗特性，则进一步模糊了专业笔记本与创作平板之间的显示边界。'
      || char(10) || char(10)
      || '讨论引导：在日常写代码、剪辑或办公使用笔记本电脑时，你觉得屏幕支持直接触控是「用过就回不去」的效率加成，还是容易留满指纹的鸡肋功能？'
      || char(10) || char(10)
      || '#苹果 #消费电子 #产品设计 #消费数码'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- WIRED: https://www.wired.com/story/4-tips-to-get-the-most-out-of-your-new-oled-touchscreen-macbook-pro/',
    'https://media.wired.com/photos/6b21c8a64f84a2827157f513/191:100/w_1280,c_limit/02-display.jpg',
    '[{"url":"https://media.wired.com/photos/6b21c8a64f84a2827157f513/191:100/w_1280,c_limit/02-display.jpg","alt":"苹果新款 OLED 触控屏 MacBook Pro 显示调校与实用技巧配图"}]',
    '["苹果","消费电子","产品设计","消费数码"]',
    'zh',
    0,
    0,
    '2026-12-25T12:15:00.000Z',
    '2026-12-25T12:15:00.000Z'
  ),
  (
    'trend_20261225_1200_quantum_guitar_qubit_synthesizer',
    'official_trends',
    '听见量子叠加态的声音！金属乐手联手物理学教授造出「量子吉他」，用真实量子比特实时调制音色'
      || char(10) || char(10)
      || '据 WIRED 报道，一位重金属吉他手与物理学教授跨界合作，成功打造出一把前所未见的「量子吉他」：他们将真实量子比特（qubit）的量子态演化数据接入音频合成器，在演奏过程中实时调制吉他谐波与效果器参数，探索前沿量子计算与现代音乐创作的奇妙交汇。'
      || char(10) || char(10)
      || '深度观察：这看似是一场充满极客浪漫主义的艺术实验，却在数字音频合成与科学传播上都颇具启发。传统电子效果器依赖确定性 DSP 算法或伪随机数生成器来制造失真与调制纹理，而量子比特的叠加、纠缠与测量坍缩天然带有非经典概率分布特性，为声音设计注入了真正不可预测的微观物理随机性。更难得的是，像量子计算这样极度抽象的硬科技往往让公众望而生畏，通过把量子态演化直接「可听化（Sonification）」并融入摇滚演出，反而让晦涩的量子力学概念拥有了直观的感官入口。'
      || char(10) || char(10)
      || '讨论引导：当量子计算、脑机接口这类硬核前沿科学跨界进入音乐与艺术创作领域，你觉得这种「不可预测的物理随机性」能催生出全新音乐流派吗？'
      || char(10) || char(10)
      || '#量子计算 #硬科技 #消费数码 #内容生态'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- WIRED: https://www.wired.com/story/this-is-what-a-quantum-guitar-sounds-like/',
    'https://media.wired.com/photos/6b2586d97bc8e5f18b271ec1/191:100/w_1280,c_limit/guitarra.jpg',
    '[{"url":"https://media.wired.com/photos/6b2586d97bc8e5f18b271ec1/191:100/w_1280,c_limit/guitarra.jpg","alt":"金属乐手与物理学家合作打造的量子吉他与量子比特音频合成实验配图"}]',
    '["量子计算","硬科技","消费数码","内容生态"]',
    'zh',
    0,
    0,
    '2026-12-25T12:16:00.000Z',
    '2026-12-25T12:16:00.000Z'
  ),
  (
    'trend_20261225_1200_android_handhelds_reused_ufs_flash',
    'official_trends',
    '新机出厂闪存磨损高达 60%！工具揭露多款安卓复古掌机疑混用 2021-2022 年拆机三星 UFS 颗粒'
      || char(10) || char(10)
      || '据 Tom''s Hardware 报道，硬件检测工具 FlashScope 近期揭露了一起令玩家圈哗然的供应链猫腻：部分标榜全新发售的安卓复古游戏掌机，在开箱时读取到的闪存健康度磨损竟已高达 60%，内置芯片被溯源为 2021 至 2022 年生产的三星 UFS 颗粒，引发外界对中小硬件厂商在全新产品中混用拆机翻新闪存的强烈质疑。'
      || char(10) || char(10)
      || '深度观察：这件事撕开了中小消费电子硬件「极致性价比」背后的供应链暗角。近期存储颗粒价格持续高位运行，对于出货量有限、缺乏原厂直供配额的中小掌机厂商而言，通过现货二级市场采购低价拆机重植球（Reballed）的旧 UFS 芯片极具成本诱惑力。但闪存颗粒的擦写寿命（P/E Cycle）是不可逆消耗品，出厂即损耗 60% 意味着用户在高强度读写大型游戏 ROM 或系统缓存后，极易提前遭遇掉速、坏块乃至整机变砖。好在开源检测工具让底层健康度寄存器（Health Descriptor）变得透明，倒逼硬件品牌必须以可验证的供应链诚信换取玩家信任。'
      || char(10) || char(10)
      || '讨论引导：面对中小品牌高性价比数码设备可能暗藏「拆机翻新存储颗粒」的风险，你买新机后会有习惯先跑一遍硬件健康度检测吗？厂商如果坦白用二手颗粒降价你能接受吗？'
      || char(10) || char(10)
      || '#消费电子 #三星 #主机游戏 #供应链安全'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Tom''s Hardware: https://www.tomshardware.com/video-games/handheld-gaming/brand-new-android-handhelds-report-up-to-60-percent-flash-wear-pointing-to-used-flash-in-new-devices-flashscope-flags-samsung-ufs-chips-from-2021-and-2022-in-anbernic-and-mangmi-devices',
    'https://cdn.mos.cms.futurecdn.net/axaDcaXvvCqeP54Tabc7TF-1728-80.jpg',
    '[{"url":"https://cdn.mos.cms.futurecdn.net/axaDcaXvvCqeP54Tabc7TF-1728-80.jpg","alt":"FlashScope 检出全新安卓复古掌机闪存磨损高达 60% 疑似混用拆机三星 UFS 颗粒配图"}]',
    '["消费电子","三星","主机游戏","供应链安全"]',
    'zh',
    0,
    0,
    '2026-12-25T12:17:00.000Z',
    '2026-12-25T12:17:00.000Z'
  ),
  (
    'trend_20261225_1200_tablets_losing_software_support_2027',
    'official_trends',
    '硬件还能战、系统先「停服」？2027 年一批主流平板电脑即将停止软件与安全更新，存量设备安全引关注'
      || char(10) || char(10)
      || '据 Engadget 报道，随着 2027 年日益临近，多款曾经热销的主流平板电脑即将步入官方生命周期终点（EOL），不再接收操作系统大版本升级与例行安全补丁。这让「硬件性能仍绰绰有余，却因停止安全维护被迫淘汰」的消费级终端支持周期问题再度成为焦点。'
      || char(10) || char(10)
      || '深度观察：平板电脑的平均换机周期远长于智能手机（往往达 4 至 6 年以上），且常常在家庭成员之间流转，被用于网课、支付、邮箱与智能家居控制。一旦设备停止接收内核与浏览器 WebView 安全补丁，任何新披露的远程代码执行或零点击漏洞都将永久敞开，成为家庭局域网中最薄弱的安全木桶短板。尽管欧盟等地区已开始通过生态设计法规倒逼厂商提供至少 5 年以上的安全更新，但在硬件利润变薄的平价平板市场，如何通过将安全补丁与大版本系统解耦（如模块化系统组件更新），以低工程成本延长存量终端的安全服役期，仍是全行业亟待补齐的功课。'
      || char(10) || char(10)
      || '讨论引导：当你手里的平板硬件依然流畅、但官方已经停止安全补丁更新时，你会选择继续当作离线影音/阅读器使用，还是出于账号与数据安全考虑果断换新？'
      || char(10) || char(10)
      || '#消费数码 #消费电子 #网络安全 #数据安全'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Engadget: https://www.engadget.com/2356082/popular-tablets-losing-software-support-2027/',
    'https://www.engadget.com/img/gallery/the-popular-tablets-that-are-losing-software-support-in-2027/l-intro-1798082618.jpg',
    '[{"url":"https://www.engadget.com/img/gallery/the-popular-tablets-that-are-losing-software-support-in-2027/l-intro-1798082618.jpg","alt":"2027 年即将停止操作系统与安全补丁支持的主流平板电脑盘点配图"}]',
    '["消费数码","消费电子","网络安全","数据安全"]',
    'zh',
    0,
    0,
    '2026-12-25T12:18:00.000Z',
    '2026-12-25T12:18:00.000Z'
  ),
  (
    'trend_20261225_1200_ps5_mafia_disc_vs_ps_plus_extra',
    'official_trends',
    '12.99 英镑实体光盘 vs 订阅制！英国 PS5 玩家热议《黑手党：故乡》买断与 PS Plus Extra 性价比之争'
      || char(10) || char(10)
      || '据 GameGPU 报道，英国 PS5 玩家社区近期就《黑手党：故乡（Mafia: The Old Country）》展开热议：对比以 12.99 英镑促销价直接购入实体光盘，与持续为 PS Plus Extra 游戏库订阅付费的账面成本，再度点燃主机圈关于「实体永久所有权」与「数字订阅租赁」的经典交锋。'
      || char(10) || char(10)
      || '深度观察：这笔看似简单的玩家经济账，背后折射出主机游戏商业模式进入存量博弈后的深层张力。随着各大平台订阅费率连续上调、核心第三方大作在库内轮换下架频率加快，原本主打「一价畅玩」的订阅服务对于专注通关少数精品单机的玩家而言，边际性价比正在被显著稀释；反观实体光盘，不仅在节假日零售清仓期经常出现远低于数字商店史低价的「骨折价」，还具备通关后二手回血、免受账号封禁或下架影响的所有权保障。未来主机生态大概率不会走向单一订阅垄断，而是分化为「高频轻度尝鲜选订阅、精品单机与收藏党守实体/买断」的双轨格局。'
      || char(10) || char(10)
      || '讨论引导：买主机大作时，你是更喜欢低价入手可收藏、可回血的实体光盘，还是图省心直接续费 PS Plus / Game Pass 订阅库玩到哪算哪？'
      || char(10) || char(10)
      || '#PlayStation #主机游戏 #游戏IP #消费数码'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- GameGPU: https://en.gamegpu.com/news/igry/polzovateli-playstation-5-sravnili-pokupku-diska-mafia-the-old-country-za-gbp12-99-s-podpiskoj-ps-plus-extra',
    'https://gamegpu.com/images/1_2026/NEWS/Q4/Dec/25/screen_125_gpu.webp',
    '[{"url":"https://gamegpu.com/images/1_2026/NEWS/Q4/Dec/25/screen_125_gpu.webp","alt":"PS5 玩家对比 12.99 英镑购入黑手党故乡实体光盘与 PS Plus Extra 订阅性价比配图"}]',
    '["PlayStation","主机游戏","游戏IP","消费数码"]',
    'zh',
    0,
    0,
    '2026-12-25T12:19:00.000Z',
    '2026-12-25T12:19:00.000Z'
  ),
  (
    'trend_20261225_1200_solar_thermal_energy_downsides',
    'official_trends',
    '并非所有屋顶都适合！外媒剖析太阳能光热采暖四大现实短板：初始投入、季节波动与运维复杂度'
      || char(10) || char(10)
      || '据 Engadget 报道，在家庭能源转型热潮中，媒体深入盘点了太阳能光热（Solar Thermal）采暖系统的四大现实短板，指出尽管其在理想光照工况下具备出色的热转化效率，但高昂的前期改造投入、冬季采暖高峰与光照低谷的天然错配，以及管路防冻与维护复杂度，仍在制约其大规模普及。'
      || char(10) || char(10)
      || '深度观察：太阳能光热与光伏发电（PV）在家庭场景的路线竞争，本质上是「单一热能直出」与「高通用性电能 + 空气源热泵」之间的系统工程较量。光热系统虽然集热效率高，但存在明显的供需反季节悖论——最需要供暖的严冬恰恰日照最短，而烈日炎炎的盛夏又面临过热泄压风险；加之屋顶液体循环管路、防冻液更换与水泵密封件带来了不可忽视的长期运维成本。相比之下，随着光伏组件成本持续下探并结合户用储能与高能效热泵，全电气化家庭能源方案在灵活度与全生命周期回报上正越来越占上风，光热技术未来或许更适合泳池恒温或工业中低温预热等垂直场景。'
      || char(10) || char(10)
      || '讨论引导：如果让你为家庭住宅规划一套绿色节能改造方案，你会优先考虑「光伏发电 + 储能 + 空气源热泵」全电路线，还是依然看好太阳能光热直接供暖/热水？'
      || char(10) || char(10)
      || '#绿色能源 #气候科技 #能源电网 #硬科技'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Engadget: https://www.engadget.com/2349952/downsides-of-using-solar-thermal-energy/',
    'https://www.engadget.com/img/gallery/3-downsides-of-using-solar-thermal-energy-you-should-know-about/l-intro-1797540508.jpg',
    '[{"url":"https://www.engadget.com/img/gallery/3-downsides-of-using-solar-thermal-energy-you-should-know-about/l-intro-1797540508.jpg","alt":"太阳能光热采暖系统初始投入与季节光照波动等现实短板分析配图"}]',
    '["绿色能源","气候科技","能源电网","硬科技"]',
    'zh',
    0,
    0,
    '2026-12-25T12:20:00.000Z',
    '2026-12-25T12:20:00.000Z'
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
  'trend_20261225_1200_grok_48_looped_model_beta',
  'trend_20261225_1200_korea_customs_ai_cyberattack_breach',
  'trend_20261225_1200_amd_zen_linux_75_delete_67_lines',
  'trend_20261225_1200_microsoft_paywalls_notepad_paint_ai',
  'trend_20261225_1200_nvidia_ai_chips_glut_us_restrictions',
  'trend_20261225_1200_ai_tech_7year_memory_supply_deals',
  'trend_20261225_1200_softbank_sb_energy_ipo_pause_datacenter',
  'trend_20261225_1200_pnas_ai_5min_chat_changes_beliefs',
  'trend_20261225_1200_malaysia_myniise_biometric_digital_id',
  'trend_20261225_1200_x_free_users_long_form_articles',
  'trend_20261225_1200_tesla_four_new_models_2027',
  'trend_20261225_1200_vw_china_ev_crisis_warning',
  'trend_20261225_1200_jensen_huang_founder_myth_debate',
  'trend_20261225_1200_foldable_phones_mainstream_2026',
  'trend_20261225_1200_oled_touchscreen_macbook_pro_tips',
  'trend_20261225_1200_quantum_guitar_qubit_synthesizer',
  'trend_20261225_1200_android_handhelds_reused_ufs_flash',
  'trend_20261225_1200_tablets_losing_software_support_2027',
  'trend_20261225_1200_ps5_mafia_disc_vs_ps_plus_extra',
  'trend_20261225_1200_solar_thermal_energy_downsides'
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
    'tt_20261225_1200_grok_48_looped_model_beta',
    '2026-12-25:HK:grok-48-looped-model-beta',
    'HK',
    'grok-48-looped-model-beta',
    'grok 4 8 switches to 1 8 trillion parameter looped model beta after christmas',
    '人工智能',
    '500+',
    500,
    96,
    '[{"title":"Grok 4.8 改用 1.8 兆參數循環模型 Elon Musk 稱聖誕後不久有 Beta 版","url":"https://unwire.hk/2026/12/25/grok-48-looped-model/ai/","source":"unwire.hk","snippet":"Elon Musk announced on X that Grok 4.8 has switched to a 1.8-trillion-parameter looped model architecture, with a beta expected shortly after Christmas."}]',
    'unwire.hk',
    'published',
    'trend_20261225_1200_grok_48_looped_model_beta',
    '2026-12-25T12:01:00.000Z',
    '2026-12-25T12:01:00.000Z',
    '2026-12-25T12:01:00.000Z'
  ),
  (
    'tt_20261225_1200_korea_customs_ai_cyberattack_breach',
    '2026-12-25:HK:korea-customs-ai-cyberattack-breach',
    'HK',
    'korea-customs-ai-cyberattack-breach',
    'korea customs traveler declaration suspected ai cyberattack 860k personal data breach',
    '网络安全',
    '500+',
    500,
    96,
    '[{"title":"韓國海關旅客網上申報疑遭 AI 攻擊 約 86 萬人姓名及出生日期或外洩","url":"https://unwire.hk/2026/12/25/korea-customs-data-breach/tech-secure/","source":"unwire.hk","snippet":"South Korea''s online customs traveler declaration system was hit by a suspected AI-assisted cyberattack potentially exposing personal data of roughly 860,000 individuals."}]',
    'unwire.hk',
    'published',
    'trend_20261225_1200_korea_customs_ai_cyberattack_breach',
    '2026-12-25T12:02:00.000Z',
    '2026-12-25T12:02:00.000Z',
    '2026-12-25T12:02:00.000Z'
  ),
  (
    'tt_20261225_1200_amd_zen_linux_75_delete_67_lines',
    '2026-12-25:US:amd-zen-linux-75-delete-67-lines',
    'US',
    'amd-zen-linux-75-delete-67-lines',
    'amd zen 1 to zen 4 cpus performance boost linux 7 5 deletes 67 lines',
    'Linux',
    '500+',
    500,
    95,
    '[{"title":"AMD Zen 1 to Zen 4 CPUs to get performance boost after 67 lines of Linux code deleted — certain memory operations up to 8% faster with no new code added","url":"https://www.tomshardware.com/software/linux/amd-zen-1-to-zen-4-cpus-to-get-performance-boost-after-67-lines-of-linux-code-deleted-certain-memory-operations-up-to-8-percent-faster-with-no-new-code-added","source":"Tom''s Hardware","snippet":"An upcoming Linux 7.5 patch deletes 67 lines of kernel code to accelerate specific memory operations by up to 8% on AMD Zen 1 through Zen 4 CPUs."}]',
    'Tom''s Hardware',
    'published',
    'trend_20261225_1200_amd_zen_linux_75_delete_67_lines',
    '2026-12-25T12:03:00.000Z',
    '2026-12-25T12:03:00.000Z',
    '2026-12-25T12:03:00.000Z'
  ),
  (
    'tt_20261225_1200_microsoft_paywalls_notepad_paint_ai',
    '2026-12-25:US:microsoft-paywalls-notepad-paint-ai',
    'US',
    'microsoft-paywalls-notepad-paint-ai',
    'microsoft paywalls notepads seven ai tools and paints image creator',
    '微软',
    '500+',
    500,
    94,
    '[{"title":"Microsoft paywalls Notepad''s seven AI tools and Paint''s Image Creator — plans start at $9.99 per month while Generative Erase stays free","url":"https://www.tomshardware.com/software/windows/microsoft-paywalls-notepads-seven-ai-tools-and-paints-image-creator-plans-start-at-usd9-99-per-month-while-generative-erase-stays-free","source":"Tom''s Hardware","snippet":"Microsoft moved seven AI tools in Windows Notepad and Paint''s Image Creator behind a $9.99/month Microsoft 365 paywall while keeping Generative Erase free."}]',
    'Tom''s Hardware',
    'published',
    'trend_20261225_1200_microsoft_paywalls_notepad_paint_ai',
    '2026-12-25T12:04:00.000Z',
    '2026-12-25T12:04:00.000Z',
    '2026-12-25T12:04:00.000Z'
  ),
  (
    'tt_20261225_1200_nvidia_ai_chips_glut_us_restrictions',
    '2026-12-25:US:nvidia-ai-chips-glut-us-restrictions',
    'US',
    'nvidia-ai-chips-glut-us-restrictions',
    'nvidia ai chips hit glut in wake of fresh us government restrictions',
    '英伟达',
    '500+',
    500,
    95,
    '[{"title":"Nvidia AI chips hit glut in the wake of fresh US government restrictions — used market shocked with fewer customers to buy servers","url":"https://www.tomshardware.com/pc-components/gpus/nvidia-ai-chips-hit-glut-in-the-wake-of-fresh-us-government-restrictions-used-market-shocked-with-fewer-customers-to-buy-servers","source":"Tom''s Hardware","snippet":"Fresh US AI chip export restrictions triggered a localized glut of Nvidia AI hardware in secondary channels, pressuring used AI server resellers."}]',
    'Tom''s Hardware',
    'published',
    'trend_20261225_1200_nvidia_ai_chips_glut_us_restrictions',
    '2026-12-25T12:05:00.000Z',
    '2026-12-25T12:05:00.000Z',
    '2026-12-25T12:05:00.000Z'
  ),
  (
    'tt_20261225_1200_ai_tech_7year_memory_supply_deals',
    '2026-12-25:US:ai-tech-7year-memory-supply-deals',
    'US',
    'ai-tech-7year-memory-supply-deals',
    'ai tech companies seek up to 7 year long term memory supply agreements',
    '半导体供应链',
    '500+',
    500,
    95,
    '[{"title":"AI tech companies now seek up to 7-year long-term memory supply agreements, report says — customers from mobile, automotive industries also locking down multi-year contracts to secure memory chips","url":"https://www.tomshardware.com/tech-industry/semiconductors/ai-tech-companies-now-seek-up-to-7-year-long-term-memory-supply-agreements-report-says-customers-from-mobile-automotive-industries-also-locking-down-multi-year-contracts-to-secure-memory-chips","source":"Tom''s Hardware","snippet":"AI hyperscalers are pursuing up to seven-year memory supply agreements to avoid data center delays, prompting mobile and automotive buyers to lock in multi-year deals."}]',
    'Tom''s Hardware',
    'published',
    'trend_20261225_1200_ai_tech_7year_memory_supply_deals',
    '2026-12-25T12:06:00.000Z',
    '2026-12-25T12:06:00.000Z',
    '2026-12-25T12:06:00.000Z'
  ),
  (
    'tt_20261225_1200_softbank_sb_energy_ipo_pause_datacenter',
    '2026-12-25:TW:softbank-sb-energy-ipo-pause-datacenter',
    'TW',
    'softbank-sb-energy-ipo-pause-datacenter',
    'softbank pauses sb energy ipo testing 500 billion us data center bet',
    '基础设施',
    '500+',
    500,
    94,
    '[{"title":"彭博：軟銀子公司暫緩上市，美 5,000 億美元資料中心遇考驗","url":"https://finance.technews.tw/2026/12/25/masayoshi-sons-500-billion-data-center-bet-tested-by-unit-ipo-pause/","source":"TechNews","snippet":"Bloomberg reports SoftBank paused the IPO of energy unit SB Energy Inc., testing Masayoshi Son''s $500 billion US AI data center buildout plans."}]',
    'TechNews',
    'published',
    'trend_20261225_1200_softbank_sb_energy_ipo_pause_datacenter',
    '2026-12-25T12:07:00.000Z',
    '2026-12-25T12:07:00.000Z',
    '2026-12-25T12:07:00.000Z'
  ),
  (
    'tt_20261225_1200_pnas_ai_5min_chat_changes_beliefs',
    '2026-12-25:TW:pnas-ai-5min-chat-changes-beliefs',
    'TW',
    'pnas-ai-5min-chat-changes-beliefs',
    'pnas nexus study 5 minutes with ai chatbot changed 29 percent false beliefs',
    'AI治理',
    '500+',
    500,
    93,
    '[{"title":"研究：與 AI 對話五分鐘，29% 受試者放棄錯誤信念","url":"https://technews.tw/2026/12/25/just-5-minutes-with-ai-changed-nearly-1-in-3-peoples-minds/","source":"TechNews","snippet":"A PNAS Nexus study found that a five-minute targeted chat with an AI bot led 29% of participants to abandon false beliefs, sparking AI persuasion governance debates."}]',
    'TechNews',
    'published',
    'trend_20261225_1200_pnas_ai_5min_chat_changes_beliefs',
    '2026-12-25T12:08:00.000Z',
    '2026-12-25T12:08:00.000Z',
    '2026-12-25T12:08:00.000Z'
  ),
  (
    'tt_20261225_1200_malaysia_myniise_biometric_digital_id',
    '2026-12-25:SG:malaysia-myniise-biometric-digital-id',
    'SG',
    'malaysia-myniise-biometric-digital-id',
    'malaysia to issue biometric digital ids to foreigners using myniise app',
    '数字政务',
    '500+',
    500,
    93,
    '[{"title":"Malaysia to issue biometric digital IDs to foreigners using MyNIISe app from Jan 1","url":"https://www.channelnewsasia.com/asia/malaysia-issue-biometric-digital-id-foreigners-immigration-app-6736871","source":"CNA","snippet":"Malaysia will issue biometric digital IDs to foreign visitors via the MyNIISe immigration app starting Jan 1, 2027 to speed up cross-border clearance."}]',
    'CNA',
    'published',
    'trend_20261225_1200_malaysia_myniise_biometric_digital_id',
    '2026-12-25T12:09:00.000Z',
    '2026-12-25T12:09:00.000Z',
    '2026-12-25T12:09:00.000Z'
  ),
  (
    'tt_20261225_1200_x_free_users_long_form_articles',
    '2026-12-25:US:x-free-users-long-form-articles',
    'US',
    'x-free-users-long-form-articles',
    'x free users can now post long form articles',
    '内容生态',
    '500+',
    500,
    92,
    '[{"title":"X''s free users can now post long-form articles","url":"https://www.engadget.com/2356544/x-free-users-long-form-articles/","source":"Engadget","snippet":"X opened its long-form Articles publishing feature to all free accounts, removing the previous paid subscription paywall to attract deeper writing."}]',
    'Engadget',
    'published',
    'trend_20261225_1200_x_free_users_long_form_articles',
    '2026-12-25T12:10:00.000Z',
    '2026-12-25T12:10:00.000Z',
    '2026-12-25T12:10:00.000Z'
  ),
  (
    'tt_20261225_1200_tesla_four_new_models_2027',
    '2026-12-25:US:tesla-four-new-models-2027',
    'US',
    'tesla-four-new-models-2027',
    '4 new tesla models making their debut in 2027',
    '特斯拉',
    '500+',
    500,
    94,
    '[{"title":"4 new Tesla models making their debut in 2027","url":"https://www.engadget.com/2356089/tesla-new-models-debut-2027/","source":"Engadget","snippet":"Engadget outlines Tesla''s 2027 vehicle roadmap spanning refreshed core models, new variants, a flagship addition, and a controversial lineup sunset."}]',
    'Engadget',
    'published',
    'trend_20261225_1200_tesla_four_new_models_2027',
    '2026-12-25T12:11:00.000Z',
    '2026-12-25T12:11:00.000Z',
    '2026-12-25T12:11:00.000Z'
  ),
  (
    'tt_20261225_1200_vw_china_ev_crisis_warning',
    '2026-12-25:US:vw-china-ev-crisis-warning',
    'US',
    'vw-china-ev-crisis-warning',
    'volkswagen is the canary in chinas automotive coal mine',
    '汽车产业',
    '500+',
    500,
    95,
    '[{"title":"Volkswagen is the canary in China’s automotive coal mine","url":"https://www.theverge.com/transportation/1058612/vw-china-ev-crisis-western-automakers-warning","source":"The Verge","snippet":"Volkswagen''s $6.5 billion quarterly loss amid intense pressure from Chinese EV makers is viewed as a stark warning for legacy Western automakers."}]',
    'The Verge',
    'published',
    'trend_20261225_1200_vw_china_ev_crisis_warning',
    '2026-12-25T12:12:00.000Z',
    '2026-12-25T12:12:00.000Z',
    '2026-12-25T12:12:00.000Z'
  ),
  (
    'tt_20261225_1200_jensen_huang_founder_myth_debate',
    '2026-12-25:US:jensen-huang-founder-myth-debate',
    'US',
    'jensen-huang-founder-myth-debate',
    'jensen huang and the dark side of the founder myth',
    '科技股',
    '500+',
    500,
    93,
    '[{"title":"Jensen Huang and the dark side of the founder myth","url":"https://www.theverge.com/ai-artificial-intelligence/1057707/jensen-huang-founder-myth","source":"The Verge","snippet":"The Verge examines Nvidia CEO Jensen Huang and the governance risks behind Silicon Valley''s centralized founder-myth narrative."}]',
    'The Verge',
    'published',
    'trend_20261225_1200_jensen_huang_founder_myth_debate',
    '2026-12-25T12:13:00.000Z',
    '2026-12-25T12:13:00.000Z',
    '2026-12-25T12:13:00.000Z'
  ),
  (
    'tt_20261225_1200_foldable_phones_mainstream_2026',
    '2026-12-25:US:foldable-phones-mainstream-2026',
    'US',
    'foldable-phones-mainstream-2026',
    'folding phones finally broke through in 2026 apple iphone duo',
    '智能手机',
    '500+',
    500,
    94,
    '[{"title":"Folding Phones Finally Broke Through in 2026","url":"https://www.wired.com/story/expired-tired-wired-foldable-phones/","source":"WIRED","snippet":"WIRED notes that Apple''s entry with the iPhone Duo pushed foldable smartphones past the mainstream tipping point in 2026, accelerating Android rivals."}]',
    'WIRED',
    'published',
    'trend_20261225_1200_foldable_phones_mainstream_2026',
    '2026-12-25T12:14:00.000Z',
    '2026-12-25T12:14:00.000Z',
    '2026-12-25T12:14:00.000Z'
  ),
  (
    'tt_20261225_1200_oled_touchscreen_macbook_pro_tips',
    '2026-12-25:US:oled-touchscreen-macbook-pro-tips',
    'US',
    'oled-touchscreen-macbook-pro-tips',
    '4 tips to get the most out of your new oled touchscreen macbook pro',
    '苹果',
    '500+',
    500,
    93,
    '[{"title":"4 Tips to Get the Most Out of Your New OLED Touchscreen MacBook Pro","url":"https://www.wired.com/story/4-tips-to-get-the-most-out-of-your-new-oled-touchscreen-macbook-pro/","source":"WIRED","snippet":"WIRED shares four customization tips for Apple''s OLED touchscreen MacBook Pro, covering touch gestures, display tuning, and illuminated logo settings."}]',
    'WIRED',
    'published',
    'trend_20261225_1200_oled_touchscreen_macbook_pro_tips',
    '2026-12-25T12:15:00.000Z',
    '2026-12-25T12:15:00.000Z',
    '2026-12-25T12:15:00.000Z'
  ),
  (
    'tt_20261225_1200_quantum_guitar_qubit_synthesizer',
    '2026-12-25:US:quantum-guitar-qubit-synthesizer',
    'US',
    'quantum-guitar-qubit-synthesizer',
    'this is what a quantum guitar sounds like qubit synthesizer',
    '量子计算',
    '500+',
    500,
    92,
    '[{"title":"This Is What a Quantum Guitar Sounds Like","url":"https://www.wired.com/story/this-is-what-a-quantum-guitar-sounds-like/","source":"WIRED","snippet":"A metal guitarist and a physics professor built a quantum guitar that feeds real qubit state evolution into a synthesizer to modulate guitar tones live."}]',
    'WIRED',
    'published',
    'trend_20261225_1200_quantum_guitar_qubit_synthesizer',
    '2026-12-25T12:16:00.000Z',
    '2026-12-25T12:16:00.000Z',
    '2026-12-25T12:16:00.000Z'
  ),
  (
    'tt_20261225_1200_android_handhelds_reused_ufs_flash',
    '2026-12-25:US:android-handhelds-reused-ufs-flash',
    'US',
    'android-handhelds-reused-ufs-flash',
    'brand new android handhelds ship with up to 60 percent storage wear reused samsung ufs',
    '消费电子',
    '500+',
    500,
    94,
    '[{"title":"Brand-new Android handhelds ship with up to 60% storage wear, pointing to reused flash in new devices — FlashScope flags Samsung UFS chips from 2021 and 2022","url":"https://www.tomshardware.com/video-games/handheld-gaming/brand-new-android-handhelds-report-up-to-60-percent-flash-wear-pointing-to-used-flash-in-new-devices-flashscope-flags-samsung-ufs-chips-from-2021-and-2022-in-anbernic-and-mangmi-devices","source":"Tom''s Hardware","snippet":"FlashScope detected up to 60% flash wear and 2021-2022 Samsung UFS chips inside brand-new Android retro handhelds, raising reused-component concerns."}]',
    'Tom''s Hardware',
    'published',
    'trend_20261225_1200_android_handhelds_reused_ufs_flash',
    '2026-12-25T12:17:00.000Z',
    '2026-12-25T12:17:00.000Z',
    '2026-12-25T12:17:00.000Z'
  ),
  (
    'tt_20261225_1200_tablets_losing_software_support_2027',
    '2026-12-25:US:tablets-losing-software-support-2027',
    'US',
    'tablets-losing-software-support-2027',
    'popular tablets losing software support in 2027 security updates',
    '消费数码',
    '500+',
    500,
    91,
    '[{"title":"The popular tablets that are losing software support in 2027","url":"https://www.engadget.com/2356082/popular-tablets-losing-software-support-2027/","source":"Engadget","snippet":"Engadget highlights major consumer tablets scheduled to lose OS and security patch support in 2027, renewing focus on device lifecycle security."}]',
    'Engadget',
    'published',
    'trend_20261225_1200_tablets_losing_software_support_2027',
    '2026-12-25T12:18:00.000Z',
    '2026-12-25T12:18:00.000Z',
    '2026-12-25T12:18:00.000Z'
  ),
  (
    'tt_20261225_1200_ps5_mafia_disc_vs_ps_plus_extra',
    '2026-12-25:GB:ps5-mafia-disc-vs-ps-plus-extra',
    'GB',
    'ps5-mafia-disc-vs-ps-plus-extra',
    'playstation 5 users compared buying mafia the old country disc with ps plus extra',
    'PlayStation',
    '500+',
    500,
    91,
    '[{"title":"PlayStation 5 users compared buying Mafia The Old Country for £12.99 with a PS Plus Extra subscription.","url":"https://en.gamegpu.com/news/igry/polzovateli-playstation-5-sravnili-pokupku-diska-mafia-the-old-country-za-gbp12-99-s-podpiskoj-ps-plus-extra","source":"GameGPU","snippet":"UK PS5 players debated the value of buying a £12.99 physical disc of Mafia: The Old Country versus renewing a PS Plus Extra subscription."}]',
    'GameGPU',
    'published',
    'trend_20261225_1200_ps5_mafia_disc_vs_ps_plus_extra',
    '2026-12-25T12:19:00.000Z',
    '2026-12-25T12:19:00.000Z',
    '2026-12-25T12:19:00.000Z'
  ),
  (
    'tt_20261225_1200_solar_thermal_energy_downsides',
    '2026-12-25:US:solar-thermal-energy-downsides',
    'US',
    'solar-thermal-energy-downsides',
    '4 downsides of using solar thermal energy you should know about',
    '绿色能源',
    '500+',
    500,
    91,
    '[{"title":"4 downsides of using solar thermal energy you should know about","url":"https://www.engadget.com/2349952/downsides-of-using-solar-thermal-energy/","source":"Engadget","snippet":"Engadget reviews four key drawbacks of residential solar thermal heating systems, including upfront costs, winter sunlight gaps, and maintenance complexity."}]',
    'Engadget',
    'published',
    'trend_20261225_1200_solar_thermal_energy_downsides',
    '2026-12-25T12:20:00.000Z',
    '2026-12-25T12:20:00.000Z',
    '2026-12-25T12:20:00.000Z'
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
