-- Idempotent seed migration for 2026-12-23 00:00 UTC batch of 20 AI-polished Chinese trend posts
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
    'trend_20261223_0000_openai_gpt_6_2_cyber_daybreak',
    'official_trends',
    'OpenAI 发布网络安全专用模型 GPT-6.2 Cyber！携手 Daybreak 计划切入漏洞研究与二进制逆向工程'
      || char(10) || char(10)
      || '据 OpenAI 官方公告，OpenAI 正式推出全新网络安全专用模型 GPT-6.2 Cyber 以及 Daybreak 计划下的关键网络防御模型。新模型重点强化了漏洞挖掘研究与二进制逆向工程等高难度安全任务能力，并已通过 Daybreak Red 通道面向受信任的安全研究人员与防御团队开放早期访问。'
      || char(10) || char(10)
      || '深度观察：通用大模型在安全领域长期面临「双重用途（Dual-use）」与「深度代码推理不足」的双重掣肘，而 OpenAI 此次将网络攻防能力拆分为专用模型并绑定分级准入计划（Daybreak Red），标志着前沿 AI 安全从「一刀切式内容拒答」走向「面向防御者的受控赋能」。从安全工程实践看，二进制逆向与深层内存/逻辑漏洞审计高度依赖跨函数控制流重建与符号推演，专用模型的成熟将大幅压缩防御方从补丁比对（Patch Diffing）到零日复现的响应周期，同时也倒逼企业建立更自动化的 CI/CD 安全门禁。'
      || char(10) || char(10)
      || '讨论引导：当漏洞研究与二进制逆向能力被封装进专用前沿模型并通过分级白名单向防御团队开放，你认为这会显著扩大防守方的先发优势，还是会让攻防对抗的自动化门槛整体跃升一个量级？'
      || char(10) || char(10)
      || '#OpenAI #网络安全 #漏洞研究 #逆向工程'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- OpenAI: https://openai.com/index/introducing-gpt-6-2-cyber/',
    'https://images.ctfassets.net/kftzwdyauwt9/5C62B5WttiYAEpHKVDuw3C/f6a54e387803ef737a81d1465a9a0cbd/gpt-6-2-cyber-open-graph.png?w=1600&h=900&fit=fill',
    '["OpenAI","网络安全","漏洞研究","逆向工程"]',
    0,
    0,
    '2026-12-23T00:01:00.000Z',
    '2026-12-23T00:01:00.000Z'
  ),
  (
    'trend_20261223_0000_tesla_terafab_chip_fab_8b_cost',
    'official_trends',
    '不到八个月成本暴涨 167% 至 80 亿美元！特斯拉 200 万平方英尺 Terafab 研发晶圆厂规模刷新美国纪录'
      || char(10) || char(10)
      || '据 Tom''s Hardware 报道，特斯拉正在推进的研发型芯片制造设施 Terafab 预估建设成本在不到八个月内飙升 167%，已攀升至 80 亿美元。该设施占地面积高达 200 万平方英尺，建成后规模将超过美国现存最大的芯片研发综合体，显示出特斯拉在自研算力芯片与底层制造验证上的激进投入。'
      || char(10) || char(10)
      || '深度观察：先进制程晶圆厂建设从来都是资本开支与供应链工程的「深水区」。在不到八个月内预算翻倍有余，既折射出洁净室基建、极紫外/深紫外光刻机及配套特种气体水电系统的通胀现实，也凸显了车企与 AI 巨头跨界介入半导体制程研发的极高门槛。即便定位为 R&D 研发型晶圆厂而非大规模量产代工厂，80 亿美元的投入也意味着特斯拉希望将自动驾驶与人形机器人算力芯片的架构迭代、先进封装与工艺试产牢牢掌握在内部闭环，以摆脱对外部代工排期的单点依赖。'
      || char(10) || char(10)
      || '讨论引导：面对动辄数十亿美元且极易超支的芯片制造设施投入，你认为特斯拉自建 Terafab 研发晶圆厂是构筑 AI 硬件护城河的必要重注，还是不如继续专注芯片架构设计、把制造彻底交给专业晶圆代工厂？'
      || char(10) || char(10)
      || '#特斯拉 #芯片制造 #半导体 #AI算力'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Tom''s Hardware: https://www.tomshardware.com/tech-industry/semiconductors/teslas-r-and-d-terafab-chip-fab-cost-jumps-167-percent-to-usd8-billion-in-under-eight-months-massive-2-million-square-foot-fab-is-larger-than-americas-largest-chip-research-complex',
    'https://cdn.mos.cms.futurecdn.net/XSmGCAUBerwsBhZgUEkxS-2560-80.jpg',
    '["特斯拉","芯片制造","半导体","AI算力"]',
    0,
    0,
    '2026-12-23T00:02:00.000Z',
    '2026-12-23T00:02:00.000Z'
  ),
  (
    'trend_20261223_0000_openai_anthropic_100m_top_model_gate',
    'official_trends',
    '想用最顶级未公开模型先交 1 亿美元？OpenAI 与 Anthropic 抬高企业准入门槛，闭源双雄定价权加速扩张'
      || char(10) || char(10)
      || '据韩国《每日经济》报道，OpenAI 与 Anthropic 正显著提高旗下顶级未公开前沿模型（如 GPT-Ada 等）的企业接入壁垒，部分面向大客户的顶级性能专属服务合作门槛高达 1 亿美元。随着最前沿智能能力向少数巨头高度集中，闭源大模型双雄在高端企业级市场的议价权与商业变现姿态正变得愈发强硬。'
      || char(10) || char(10)
      || '深度观察：这标志着大模型商业化正式进入「分层定价 + 算力特权」的深水阶段。对头部 AI 实验室而言，新一代前沿模型不仅训练成本高昂，其高强度测试时计算（Test-time Compute）推理开销更是普通按 Token 计费 API 难以覆盖的；通过亿级美元年框锁定金融、医药、国防或超大型科技客户，既能直接回笼巨额研发 CapEx，又能将最稀缺的推理算力优先分配给高毛利大客户。但硬币的另一面是，一旦前沿智能变成只有巨头买得起的「奢侈品」，中小企业与独立开发者将更有动力倒向开源模型微调与领域小模型路线。'
      || char(10) || char(10)
      || '讨论引导：如果最顶尖闭源模型逐步走向「高门槛大客户专属」的分层供应格局，你认为这会加速开源模型在广大中小企业和开发者群体中的生态反超，还是会进一步拉大巨头与创业公司之间的生产力鸿沟？'
      || char(10) || char(10)
      || '#OpenAI #Anthropic #大模型商业化 #企业级AI'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- 매일경제: https://www.mk.co.kr/news/world/12240736',
    'https://pimg.mk.co.kr/news/cms/202612/22/news-p.v1.20261201.676ce3287d844fc4836526233d6fb75f_R.jpg',
    '["OpenAI","Anthropic","大模型商业化","企业级AI"]',
    0,
    0,
    '2026-12-23T00:03:00.000Z',
    '2026-12-23T00:03:00.000Z'
  ),
  (
    'trend_20261223_0000_uob_kay_hian_data_breach_95k',
    'official_trends',
    '大华继显（UOB Kay Hian）数据泄露影响范围再扩大：新增约 1 万名受影响客户，累计总数升至约 9.5 万'
      || char(10) || char(10)
      || '据新加坡《商业时报》（The Business Times）报道，新加坡知名券商大华继显（UOB Kay Hian）最新披露，其 11 月 30 日发生的数据泄露事件调查范围进一步扩大，新确认约 1 万名额外客户受到波及，使得此次安全事件累计受影响个人总数由原先披露的约 8.5 万人上升至约 9.5 万人。'
      || char(10) || char(10)
      || '深度观察：金融券商的数据泄露事件往往呈现出「先低估、后追加披露」的典型取证曲线——原因在于现代金融机构客户身份与交易资料高度分散在 CRM、开户 KYC 归档、报表导出中间件及第三方外包接口中，完整溯源被访问的表与历史备份需要数周的日志关联分析。从数据安全架构看，金融系统不仅要在边界做访问控制，更必须对核心 PII 字段实施列级加密、动态脱敏与严格的数据血缘审计（Data Lineage），否则一旦某个旁路导出权限沦陷，就极易演变为数万人规模的合规与信任危机。'
      || char(10) || char(10)
      || '讨论引导：在金融、券商这类高敏感行业发生数据泄露后，你认为企业更应该「先快速披露初步范围、再随取证进展持续滚动更新」，还是等彻底查清全部受影响名单后再一次性通报？'
      || char(10) || char(10)
      || '#数据泄露 #金融安全 #网络安全 #合规审计'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- The Business Times: https://www.businesstimes.com.sg/companies-markets/uob-kay-hian-says-around-10000-more-clients-affected-nov-30-data-breach',
    'https://cassette.sphdigital.com.sg/image/businesstimes/0eff8de258f9d74caf7444782a739e63092f3fbea31d7a441359c80b1e813c36?t=og&f=webp&w=1200',
    '["数据泄露","金融安全","网络安全","合规审计"]',
    0,
    0,
    '2026-12-23T00:04:00.000Z',
    '2026-12-23T00:04:00.000Z'
  ),
  (
    'trend_20261223_0000_five_eyes_nz_ai_cyber_threats',
    'official_trends',
    '五眼联盟连续八个月发出预警！敦促新西兰网络防御部门「做好冲击准备」，直面 AI 自动化网络攻击浪潮'
      || char(10) || char(10)
      || '据新西兰国家广播电台（RNZ）披露，五眼联盟情报与安全合作机制在过去八个月中持续向新西兰网络防御部门发出严厉警告，呼吁其「做好冲击准备（brace for impact）」，以应对由人工智能赋能的新一代自动化网络攻击威胁。相关警示再次把国家级关键基础设施与公共部门的 AI 防御短板推向聚光灯下。'
      || char(10) || char(10)
      || '深度观察：AI 赋能网络攻击最致命的变化并非发明了某种前所未见的密码学破译术，而是将传统攻击链中的「信息侦察、鱼叉钓鱼定制、漏洞扫描与横向移动脚本编写」彻底规模化与低成本化。过去需要资深红队耗费数周定制的针对性社工与渗透流程，如今在自动化 Agent 加持下可以分钟级并发试探成千上万个政务与企业暴露面。面对机器速度发起的攻击，防守方单纯依赖人工 SOC 告警值守已经失效，必须将安全运营中心升级为「SOAR 自动化编排 + AI 辅助威胁狩猎 + 零信任微隔离」的纵深防御架构。'
      || char(10) || char(10)
      || '讨论引导：当 AI 让自动化渗透与精准钓鱼的边际成本趋近于零，你认为政府与企业最急需优先补齐的防御底座是什么——全员抗钓鱼硬件身份认证、自动化补丁治理，还是引入 AI 驱动的实时检测与响应？'
      || char(10) || char(10)
      || '#AI安全 #网络安全 #五眼联盟 #零信任'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- RNZ: https://www.rnz.co.nz/news/politics/3315689/five-eyes-warned-nz-to-brace-for-impact-from-ai-cyber-threats',
    'https://media.rnztools.nz/rnz/image/upload/s--RRjDSbCd--/t_tohu-badge-facebook/f_auto/q_auto/4JD82IH_Image_4_jpg',
    '["AI安全","网络安全","五眼联盟","零信任"]',
    0,
    0,
    '2026-12-23T00:05:00.000Z',
    '2026-12-23T00:05:00.000Z'
  ),
  (
    'trend_20261223_0000_fpt_pasqal_vietnam_100_qubit_quantum',
    'official_trends',
    '越南迎来首台超 100 量子比特计算机！FPT 携手法国中性原子量子先锋 Pasqal 加速亚洲量子生态布局'
      || char(10) || char(10)
      || '据越南权威媒体 VnExpress 报道，越南最大科技企业 FPT 已与法国知名中性原子量子计算公司 Pasqal 正式签署合作协议，计划在越南落地部署该国首台超过 100 量子比特（qubit）的量子计算机。双方希望借此构建面向东南亚乃至亚洲区域的量子计算研发、人才培养与行业应用生态。'
      || char(10) || char(10)
      || '深度观察：在超导、离子阱与中性原子（Neutral Atom）多条量子计算技术路线并行竞速的当下，Pasqal 代表的中性原子方案凭借无需极低温稀释制冷机、室温光镊阵列扩展性好以及在组合优化与分子模拟上的天然优势，正成为新兴科技经济体切入量子硬件基础设施的热门选择。对 FPT 而言，提前在本地引入百比特级真实量子硬件并与现有云计算/AI 算力中心融合，核心价值不在于立刻取代经典服务器，而在于抢占「量子-经典混合算法（Hybrid Quantum-Classical）」的工程开发入口与区域产业标准话语权。'
      || char(10) || char(10)
      || '讨论引导：面对超导、离子阱与中性原子等多种量子计算路线，你更看好哪一类场景率先实现超越经典算力的商业实用价值——药物分子模拟、物流路径组合优化，还是金融衍生品定价？'
      || char(10) || char(10)
      || '#量子计算 #中性原子 #Pasqal #前沿科技'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- VnExpress: https://vnexpress.net/fpt-bat-tay-hang-phap-trien-khai-may-tinh-luong-tu-hon-100-qubit-5158626.html',
    'https://i2-vnexpress.vnecdn.net/2026/12/21/fpt-va-pasqal-ky-ke-t-bie-n-ba-6682-3621-1797857409.png?w=1200&h=675&q=100&dpr=1&fit=crop&s=kw3HkVEHWyKUu9PoJJl-Og',
    '["量子计算","中性原子","Pasqal","前沿科技"]',
    0,
    0,
    '2026-12-23T00:06:00.000Z',
    '2026-12-23T00:06:00.000Z'
  ),
  (
    'trend_20261223_0000_samsung_sdi_hungary_battery_plant_halt',
    'official_trends',
    '公布 2028 新产线计划仅三天即遇阻！三星 SDI 匈牙利核心电池工厂两座扩建建筑使用审批被叫停'
      || char(10) || char(10)
      || '据韩国媒体《SafeTimes》独家报道，三星 SDI 位于欧洲核心电动车电池生产基地——匈牙利格德（Göd）工厂的扩建项目突遭监管「急刹车」。当地建筑监管部门已正式暂停该厂区两座扩建建筑的使用审批程序，而就在短短三天前，三星 SDI 才刚刚对外公布 2028 年新产线投产规划，此事迅速引发产业链对欧洲本土电池产能落地节奏的关注。'
      || char(10) || char(10)
      || '深度观察：欧洲动力电池建厂潮正在经历从「招商引资热」向「严苛环保、消防与建筑合规审查」的现实回归。格德基地是三星 SDI 辐射欧洲主流车企的核心桥头堡，此类使用审批程序一旦被叫停，不仅直接推迟设备进场调试与良率爬坡时间表，还会放大跨国制造企业在海外 CapEx 排期中的合规不确定性。对于所有出海欧洲的动力电池与新能源制造企业而言，前期工程总包（EPC）标准本地化、环境安全透明沟通以及与地方监管机构的常态化合规协同，正成为与电芯研发同等重要的核心竞争力。'
      || char(10) || char(10)
      || '讨论引导：在欧洲动力电池本土化扩产频频遭遇环保与建筑审批阻力的背景下，你认为跨国电池巨头应该在当地建立更重资产的合规与工程团队，还是转向与欧洲本土车企合资共担政策与基建风险？'
      || char(10) || char(10)
      || '#三星SDI #动力电池 #新能源汽车 #欧洲制造'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- 세이프타임즈: https://www.safetimes.co.kr/news/articleView.html?idxno=248783',
    'https://cdn.safetimes.co.kr/news/photo/202612/248783_160061_4019.jpg',
    '["三星SDI","动力电池","新能源汽车","欧洲制造"]',
    0,
    0,
    '2026-12-23T00:07:00.000Z',
    '2026-12-23T00:07:00.000Z'
  ),
  (
    'trend_20261223_0000_trump_hesitation_chip_export_control_bill',
    'official_trends',
    '芯片出口管制法案再生变数！特朗普释放签署犹豫信号，全球 AI 算力供应链重新评估政策落地节奏'
      || char(10) || char(10)
      || '据 Yahoo Finance 报道，美国总统特朗普近日对是否签署新一轮芯片出口管制法案释放出犹豫信号。在市场刚刚因严厉出口限制预期而剧烈震荡之际，白宫层面的态度微妙变化令本已高度紧绷的全球 AI 算力芯片供应链、半导体设备商与资本市场不得不重新评估政策落地的节奏与最终条款。'
      || char(10) || char(10)
      || '深度观察：半导体产业的资本开支周期通常以 3 到 5 年计，而地缘政策与立法博弈的信号却可能在一周内反复摇摆，这种「长周期重资产制造 vs 高频政策不确定性」的剧烈错配，是当前全球算力供应链最大的隐性摩擦成本。对芯片设计商、晶圆代工厂与云基础设施采购方来说，无论单一法案最终是如期落地还是折中微调，合规边界的动态化已成常态——企业架构上越来越倾向于采用「多区域供应链冗余 + 可配置算力规格分层 + 跨芯片架构推理适配层」来对冲单一政策突变带来的业务中断风险。'
      || char(10) || char(10)
      || '讨论引导：面对高频摇摆的芯片出口管制政策预期，你认为 AI 基础设施团队在技术选型上应该更早投入「异构算力兼容层（降低对单一 GPU 生态绑定）」，还是继续押注当前软件生态最成熟的主流方案？'
      || char(10) || char(10)
      || '#芯片出口管制 #半导体 #AI算力 #供应链'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Yahoo Finance: https://finance.yahoo.com/markets/article/trump-signals-hesitation-over-signing-chip-export-control-bill-230811228.html',
    'https://s.yimg.com/lo/mysterio/api/801f6364fa87860e7a3ba799ab669fbaeb072a730c533c9b075ab124b77d0aa9/lightyear_networkapi/resizefill_w1200%3Bquality_80%3Bformat_webp/https%3A%2F%2Fd29szjachogqwa.cloudfront.net%2Fimages%2F2026-12%2Faaef8bd0-52c0-46c2-a733-b5f47cd6cf35',
    '["芯片出口管制","半导体","AI算力","供应链"]',
    0,
    0,
    '2026-12-23T00:08:00.000Z',
    '2026-12-23T00:08:00.000Z'
  ),
  (
    'trend_20261223_0000_nvidia_stock_41pct_drawdown_valuation',
    'official_trends',
    '自 10 月高点回撤约 41%！英伟达（NVDA）进入重新定价区间，算力增速、毛利率与合规预期激烈交织'
      || char(10) || char(10)
      || '据投资研究平台 Trefis 分析指出，AI 算力龙头英伟达（NASDAQ: NVDA）股价自 10 月初创下收盘高点以来累计回撤已达约 41%。在云巨头 AI 基础设施资本开支增速预期、产品毛利率韧性以及半导体出口合规风波等多重变量交织下，二级市场正对这位全球算力霸主展开一轮深度的估值重锚。'
      || char(10) || char(10)
      || '深度观察：当一家硬科技巨头经历爆发式增长后，市场定价逻辑往往会从「单纯追逐订单增速」切换为「审视周期顶点与护城河持久度」。英伟达的核心壁垒依然在于 CUDA 软件栈、NVLink 机柜级互连以及每年一代的架构迭代节奏，但随着超大规模云厂商自研 ASIC（如 TPU、Trainium 等）在推理侧占比提升，叠加地缘出口合规带来的区域市场收缩预期，投资者必然会对远期毛利率给出更审慎的安全边际折价。技术护城河与股票估值水位，从来都是两套既有联系又存在节奏错位的坐标系。'
      || char(10) || char(10)
      || '讨论引导：面对英伟达股价自高点回撤约 41% 的深度调整，你认为支撑其长期核心估值的最关键变量是「新一代推理算力需求持续爆发」，还是「云厂商自研 ASIC 能否真正撼动其数据中心份额」？'
      || char(10) || char(10)
      || '#英伟达 #AI芯片 #科技股估值 #算力基础设施'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Trefis: https://www.trefis.com/stock/nvda/articles/637568/is-nvidia-stock-a-buy-right-now-2/2026-12-22',
    'https://s3.amazonaws.com/wp-uploads-trefis/articles/wp-content/uploads/2025/08/06043906/nvidia-2202279_1280.jpg',
    '["英伟达","AI芯片","科技股估值","算力基础设施"]',
    0,
    0,
    '2026-12-23T00:09:00.000Z',
    '2026-12-23T00:09:00.000Z'
  ),
  (
    'trend_20261223_0000_ai_era_digital_privacy_illusion_debate',
    'official_trends',
    'AI 时代的数字隐私已彻底沦为幻觉？大模型从碎片化元数据与日常交互中反推敏感信息引发热议'
      || char(10) || char(10)
      || '据荷兰科技与隐私评论平台 Koneksa Mondo（Upstream.nl）撰文探讨，随着新一代大模型跨模态推理与侧信道重建能力的跃升，围绕「AI 时代数字隐私是否已彻底成为幻觉」的争论在欧洲科技圈持续升温。文章引用记者 Max Fisher 的警示指出，先进 AI 能够将看似无害的碎片化元数据、行为轨迹与日常对话片段拼合重组，从而高精度反推出用户的真实身份与敏感隐私，严重冲击传统隐私保护边界。'
      || char(10) || char(10)
      || '深度观察：传统隐私合规（如 GDPR 下的匿名化与去标识化）建立在一个隐含假设之上——「把不同渠道的弱关联碎片拼回个人画像的人力与算力成本极高」。但大模型将非结构化语义关联与跨源推理的边际成本打到了近乎为零，使得「假名化（Pseudonymization）」在强推理模型面前几乎等同于明文。对隐私工程团队而言，未来的防线不能再停留在简单的字段脱敏，而必须推进「端侧本地推理优先、差分隐私噪声注入、最小化日志留存周期以及可验证的机密计算（Confidential Computing）」等底层技术升级。'
      || char(10) || char(10)
      || '讨论引导：当你日常向各类 AI 助手输入工作文档、代码片段或生活问题时，你会刻意对敏感上下文做人工脱敏，还是已经默认「端侧部署 + 本地开源模型」才是真正保住个人与企业隐私的终极出路？'
      || char(10) || char(10)
      || '#数字隐私 #AI伦理 #数据安全 #端侧AI'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Koneksa Mondo (Upstream.nl): https://upstream.nl/2026/12/18/is-privacy-in-het-ai-tijdperk-definitief-een-illusie/',
    'https://upstream.nl/wp-content/uploads/2026/12/AI-Surveillance-Dialogue-Reconstruction.jpg',
    '["数字隐私","AI伦理","数据安全","端侧AI"]',
    0,
    0,
    '2026-12-23T00:10:00.000Z',
    '2026-12-23T00:10:00.000Z'
  ),
  (
    'trend_20261223_0000_ai_sparks_unexpected_paper_printing_revival',
    'official_trends',
    'AI 浪潮意外带火「纸张复兴」？企业防篡改与离网审阅需求激增，传统打印科技巨头股价迎来大反弹'
      || char(10) || char(10)
      || '据匈牙利财经媒体 Portfolio.hu 报道，科技界出现了一幕令人意想不到的反转：在生成式 AI 推动企业文档产出量呈指数级增长的背景下，出于防篡改归档、物理隔离保密与深度离线审阅等现实需求，越来越多企业重新回归纸质打印，竟意外拉动多家传统打印科技巨头的股价出现大幅反弹。'
      || char(10) || char(10)
      || '深度观察：这堪称科技史上又一个经典的「杰文斯悖论 + 物理空气隔离（Air-Gap）」案例。一方面，AI 大幅降低了长篇报告、合同与技术方案的生成成本，导致需要人工签核与合规留痕的文档基数暴涨；另一方面，当数字世界充斥着难以辨别真伪的 AI 篡改风险与云端数据抓取担忧时，物理纸质文档反而成了最直观、零网络攻击面的「不可变快照（Immutable Snapshot）」与专注阅读载体。对企业软件产品经理来说，这也提醒我们：真正的数字化转型不是强行消灭物理介质，而是打通电子签章、可信存证与离线审阅之间的无缝体验。'
      || char(10) || char(10)
      || '讨论引导：在 AI 生成文档满天飞的今天，面对冗长的重要合同、架构评审方案或深度论文，你依然会选择打印成纸质版拿笔批注，还是已经完全习惯在平板或大屏上纯无纸化审阅？'
      || char(10) || char(10)
      || '#人工智能 #企业办公 #数字化转型 #科技趋势'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Portfolio.hu: https://www.portfolio.hu/befektetes/20261222/varatlan-fordulat-a-mesterseges-intelligencia-hozhatja-vissza-a-papir-korszakat-885235',
    'https://pcdn.hu/articles/images-xl/n/y/o/nyomtato-879523.jpg',
    '["人工智能","企业办公","数字化转型","科技趋势"]',
    0,
    0,
    '2026-12-23T00:11:00.000Z',
    '2026-12-23T00:11:00.000Z'
  ),
  (
    'trend_20261223_0000_amazon_aws_secret_weapon_2027',
    'official_trends',
    '展望 2027 亚马逊核心护城河：AWS 云计算与企业级 AI 基础设施仍是利润引擎与估值压舱石'
      || char(10) || char(10)
      || '据 Yahoo Finance 市场分析报道，随着市场目光投向 2027 年，AWS 云计算平台及其持续加码的企业级 AI 基础设施服务依然被视为亚马逊最核心的「秘密武器」。在零售与广告业务之外，AWS 展现出的高利润率护城河与企业级云迁移韧性，正直接决定亚马逊的长期增长动能与估值中枢。'
      || char(10) || char(10)
      || '深度观察：在 AI 军备竞赛从「模型刷榜」转向「企业生产落地」的下半场，超大规模云厂商（Hyperscalers）的真正壁垒并非单一闭源模型，而是「数据引力（Data Gravity）+ 全栈托管服务」。大量核心企业的数据库、数据湖与身份权限早已沉淀在 AWS 之上，通过 Bedrock 托管多模型路由、自研 Trainium/Inferentia 芯片压低推理单位成本，再叠加成熟的 IAM 安全与 VPC 网络隔离，AWS 得以把客户的 AI 预算自然转化为高粘性的云基础设施消费。对于技术架构师而言，云厂商在模型中立性与推理性价比上的平衡，正是企业选型的核心考量。'
      || char(10) || char(10)
      || '讨论引导：当企业把 AI 应用大规模搬上云端，你认为 AWS 这种「多模型中立托管 + 自研芯片降本 + 深厚企业数据沉淀」的打法，相比垂直闭源模型厂商直供 API 哪一种更有长期胜算？'
      || char(10) || char(10)
      || '#亚马逊 #AWS #云计算 #AI基础设施'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Yahoo Finance: https://finance.yahoo.com/markets/stocks/articles/amazons-secret-weapon-2027-110801248.html',
    'https://s.yimg.com/lo/mysterio/api/a458481c1f72be1be33dadea684ca4b1499f09bf5992e8f6b042d3be46f162e3/lightyear_networkapi/resizefill_w1200%3Bquality_80%3Bformat_webp/https%3A%2F%2Fmedia.zenfs.com%2Fen%2Fmotleyfool.com%2F845effb45b08cd9d65605a6a0d8f8d36.jpg',
    '["亚马逊","AWS","云计算","AI基础设施"]',
    0,
    0,
    '2026-12-23T00:12:00.000Z',
    '2026-12-23T00:12:00.000Z'
  ),
  (
    'trend_20261223_0000_iran_bans_gta_6_content_regulation',
    'official_trends',
    '伊朗正式禁售《GTA 6》！司法部门以涉暴力与毒品内容为由下达禁令，数字发行时代监管落地引热议'
      || char(10) || char(10)
      || '据德国《明镜周刊》（Der Spiegel）报道，尽管 Rockstar 打造的《GTA 6》在伊朗年轻玩家群体中拥有极高人气，伊朗司法部门仍以游戏内容涉及「暴力、裸露与毒品消费」为由，正式宣布禁止该作在当地销售。不过报道同时指出，在数字游戏商店、跨境外服账号与点卡渠道高度普及的今天，单一地区的行政禁售令在实际执行层面面临巨大挑战。'
      || char(10) || char(10)
      || '深度观察：这起事件折射出全球数字娱乐分发架构与属地内容监管之间的结构性张力。在实体光盘主导的年代，海关与线下零售渠道能够相对有效地拦截违禁游戏；但在 PlayStation Store、Xbox 与 PC 数字平台全面主导分发的当下，跨区账号、礼品卡充值与加密网络传输让「地理围栏（Geo-blocking）」的边界变得极具渗透性。对全球化游戏发行商而言，如何在不同法域的分级制度、本地化合规审核与核心创意表达之间取得平衡，依然是 3A 大作全球发行中绕不开的复杂课题。'
      || char(10) || char(10)
      || '讨论引导：在数字商店与跨境账号高度普及的今天，针对高热度 3A 游戏大作的地区性「一刀切禁售」与精细化的「年龄分级与家长控制」相比，你认为哪种内容治理机制在现实中更有效？'
      || char(10) || char(10)
      || '#GTA6 #游戏监管 #数字发行 #游戏行业'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Spiegel: https://www.spiegel.de/netzwelt/games/gta-6-iran-untersagt-verkauf-wegen-gewalt-nacktheit-und-drogenkonsum-a-3701757b-7c05-4563-8a44-662ef3f21584',
    'https://cdn.prod.www.spiegel.de/images/cd0d2294-cab6-4152-a3c3-f6a32b2e89ba_w1200_r1.778_fpx39_fpy51.jpg',
    '["GTA6","游戏监管","数字发行","游戏行业"]',
    0,
    0,
    '2026-12-23T00:13:00.000Z',
    '2026-12-23T00:13:00.000Z'
  ),
  (
    'trend_20261223_0000_gta_6_vice_city_snow_weather_catch',
    'official_trends',
    '罪恶都市下雪了，但有个前提！《GTA 6》动态降雪彩蛋曝光，开放世界天气渲染引擎细节引爆玩家讨论'
      || char(10) || char(10)
      || '据 Mashable SEA 报道，部分《GTA 6》玩家发现以阳光海滩著称的罪恶都市（Vice City）竟然迎来了降雪天气效果。不过这一降雪场景并非随时触发，而是附带了特定的触发条件与限制机制，这一充满仪式感的动态气候彩蛋迅速在游戏圈点燃了对开放世界天气系统与引擎表现力的热烈讨论。'
      || char(10) || char(10)
      || '深度观察：在以迈阿密为原型的热带滨海开放世界中实现令人信服的降雪效果，绝不仅仅是屏幕前叠加一层粒子雪花那么简单。从图形学与游戏引擎工程视角看，高质量的动态降雪需要整套「材质着色器动态覆盖（Dynamic Snow Accumulation Shader）、路面湿滑摩擦系数物理联动、NPC 穿衣与行为状态机切换，以及大气体积雾与光照色温重构」的协同支持。将这类高成本渲染特性做成带条件的限定气候彩蛋，既避免了破坏热带城市的常规美学基调，又在节日节点制造了极佳的社区传播爆发力。'
      || char(10) || char(10)
      || '讨论引导：在大型开放世界游戏中，你是更喜欢像动态降雪、极端风暴这样会真实改变路面物理手感与 NPC 行为的「硬核气候系统」，还是更偏爱偏向氛围感、不干扰正常跑图节奏的轻量天气特效？'
      || char(10) || char(10)
      || '#GTA6 #游戏引擎 #开放世界 #图形渲染'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Mashable SEA: https://sea.mashable.com/games/57778/gta-6-has-snow-but-theres-a-catch',
    'https://sm.mashable.com/t/mashable_sea/article/g/gta-6-has-/gta-6-has-snow-but-theres-a-catch_652p.1200.jpg',
    '["GTA6","游戏引擎","开放世界","图形渲染"]',
    0,
    0,
    '2026-12-23T00:14:00.000Z',
    '2026-12-23T00:14:00.000Z'
  ),
  (
    'trend_20261223_0000_saudi_absher_digital_vehicle_services',
    'official_trends',
    '行驶证遗失一键在线申报！沙特电子政务超级平台 Absher 上线交通数字化新服务，加速全流程无纸化'
      || char(10) || char(10)
      || '据沙特媒体《Ajel》（صحيفة عاجل）报道，沙特核心电子政务平台 Absher 近日推出全新交通数字化服务功能，允许沙特公民与外籍居民直接在线一键申报车辆行驶证遗失，并同步在线办理相关车辆与驾照衍生业务，无需再前往线下交通部门排队，进一步推进沙特公共政务的全流程无纸化转型。'
      || char(10) || char(10)
      || '深度观察：沙特 Absher 是中东地区极具代表性的「国家级统一数字身份 + 政务超级入口（Super-App）」样本。把原本分散在交管、户籍、出入境与司法部门的线下柜台流程全部收敛到统一身份认证底座之上，工程难点从来不在前端表单页面，而在于打通跨部委的底层数据总线、确保高并发下的实名生物特征/OTP 强认证，以及建立与实体证件具备同等法律效力的电子证照核验接口。这种「先建统一数字身份底座、再高频叠加民生微场景」的演进路径，是全球数字政府建设公认的高效率范式。'
      || char(10) || char(10)
      || '讨论引导：在体验各类线上政务与交管服务 App 时，你觉得最能提升办事幸福感的改进是什么——「彻底免跑线下窗口的一站式补办」，还是「跨部门数据自动填充、告别重复提交证明材料」？'
      || char(10) || char(10)
      || '#电子政务 #数字身份 #沙特Absher #数字化转型'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- صحيفة عاجل (Ajel): https://ajel.sa/thehour/ofdgxy4ha',
    'https://ajel.sa/cdn-cgi/image/width=1200,height=675,fit=cover,gravity=auto,format=jpeg/https://cdn.ajel.sa/articles/2026-12/template-person-1-1797932087304-_X0kKyNA.jpg',
    '["电子政务","数字身份","沙特Absher","数字化转型"]',
    0,
    0,
    '2026-12-23T00:15:00.000Z',
    '2026-12-23T00:15:00.000Z'
  ),
  (
    'trend_20261223_0000_adac_50_tires_wet_braking_24_9m_gap',
    'official_trends',
    '80 km/h 湿地刹车差距竟高达 24.9 米！ADAC 横评 50 款主流轮胎：顶级与廉价胎之间隔着五个车身的安全鸿沟'
      || char(10) || char(10)
      || '据意大利汽车轮胎专业媒体 GommeBlog.it 报道，德国汽车俱乐部 ADAC 对 50 款常见 205/55 R16 规格夏季轮胎进行了湿滑路面紧急制动横评。测试显示，大众高尔夫在 80 km/h 车速下，表现最优的马牌（Continental）仅需 34.4 米即可完全刹停，而垫底的经济型轮胎则需要长达 59.3 米，首尾差距高达惊人的 24.9 米；与此同时，测试也发现部分中端型号（如 Falken）的实际表现甚至超越了价格更高的竞品。'
      || char(10) || char(10)
      || '深度观察：24.9 米的制动距离差，意味着当装备顶级轮胎的车辆已经完全停稳时，装有劣质经济胎的车辆仍可能以超过 50 km/h 的高速撞向障碍物。从汽车底盘与材料工程视角看，轮胎是整车唯一与地面接触的物理界面，湿地抓地力高度依赖高比例硅胶（Silica）胎面配方、排水沟槽流体力学设计与胎体刚度平衡——而这些恰好是最容易在超低价轮胎中被偷工减料的隐性成本。更值得理性消费者关注的是「非绝对正相关」规律：看懂独立第三方权威实测数据，往往能以中端价格买到一线安全性能。'
      || char(10) || char(10)
      || '讨论引导：在给爱车更换轮胎时，你是会毫不犹豫优先看湿地刹车成绩选一线大牌，还是会对照 ADAC 这类第三方实测榜单去挖掘高性价比中端「黑马」型号？'
      || char(10) || char(10)
      || '#汽车安全 #轮胎评测 #ADAC #机械工程'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- GommeBlog.it: https://www.gommeblog.it/test-pneumatici-auto/1900005/pneumatici-premium-ed-economici-da-80-km-h-sul-bagnato-ci-sono-249-metri-fra-i-due-estremi/',
    'https://www.gommeblog.it/wp-content/uploads/2026/12/strada-bagnata.webp',
    '["汽车安全","轮胎评测","ADAC","机械工程"]',
    0,
    0,
    '2026-12-23T00:16:00.000Z',
    '2026-12-23T00:16:00.000Z'
  ),
  (
    'trend_20261223_0000_ukraine_fp7_ballistic_missile_debut',
    'official_trends',
    '乌克兰本土新型弹道导弹 FP-7 宣称首次实战命中目标！本土导弹工业链与防空拦截博弈再成焦点'
      || char(10) || char(10)
      || '据 BBC 报道，乌克兰总统泽连斯基公开宣称，由乌克兰本土自主研发的新型弹道导弹 FP-7 已在实战中首次成功命中俄方目标。这一进展迅速引发外界对乌克兰本土军工供应链恢复能力、弹道导弹惯性/卫星复合制导精度以及现代防空系统拦截效能的高度关注。'
      || char(10) || char(10)
      || '深度观察：相较于亚音速巡航导弹与远程自杀式无人机，弹道导弹凭借极高的末端俯冲速度与陡峭再入弹道，大幅压缩了防空雷达的探测预警窗口与拦截弹的火控解算时间。从航天与制导工程角度看，在强电子战卫星导航拒止环境下实现有效远程打击，极度考验固体火箭发动机药柱一致性、抗干扰惯性导航单元（INS）以及末端修正算法等全链路工业能力。本土化远程打击武器的出现，意味着攻防双方在纵深预警、分布式防空拦截成本与供应链抗毁伤能力上的工程博弈将进一步升级。'
      || char(10) || char(10)
      || '讨论引导：在现代高强度对抗中，远程巡航无人机主打「低成本饱和消耗」，弹道导弹主打「高突防纵深打击」。从防空防御系统的工程架构来看，你认为应对这两类截然不同轨迹与速度的目标，最大的技术瓶颈在哪里？'
      || char(10) || char(10)
      || '#航空航天 #制导技术 #防空系统 #全球热点'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- BBC: https://www.bbc.com/news/videos/c9lyylzgen4xo',
    'https://ichef.bbci.co.uk/news/1024/branded_news/c52d/live/4c430a20-fe40-11f1-b462-6bbda1ac84cb.jpg',
    '["航空航天","制导技术","防空系统","全球热点"]',
    0,
    0,
    '2026-12-23T00:17:00.000Z',
    '2026-12-23T00:17:00.000Z'
  ),
  (
    'trend_20261223_0000_argentina_crossborder_ecommerce_christmas_record',
    'official_trends',
    '价格仅为当地商场一半！阿根廷圣诞季海外跨境直邮订单创历史新高，本土实体零售直呼承压'
      || char(10) || char(10)
      || '据阿根廷国家通讯社（Agencia Noticias Argentinas）报道，今年圣诞消费季期间，阿根廷消费者的海外直邮电商订单数量创下历史新高。由于在亚洲跨境电商 App 上购买同类商品的价格往往仅为当地商场的一半，大量节日采购需求加速向跨境平台转移，阿根廷中小商业联合会（CAME）直言当地传统实体商铺正面临严峻的价格竞争冲击。'
      || char(10) || char(10)
      || '深度观察：亚洲跨境电商平台在拉美等新兴市场势如破竹，背后本质是一场「柔性供应链数字化 + 跨境小包干线履约」对传统多级分销零售的效率降维打击。通过把工厂直连消费者（M2C）、算法实时预测爆款需求并动态拼箱清关，跨境平台将传统进口贸易中层层叠加的代理加价与库存损耗大幅压缩；但与此同时，这种极致性价比也必然触动当地中小零售商的生存空间与本国税制/海关小额免税门槛的政策博弈。未来跨境电商在海外能否走远，除了拼价格，更要看本地化合规仓配与售后体验升级。'
      || char(10) || char(10)
      || '讨论引导：当跨境电商凭借极致的供应链效率把海外商品价格打到当地实体商场的一半，你认为当地传统零售商最可行的突围路径是转向「体验与即时服务」，还是借助政策关税壁垒争取缓冲期？'
      || char(10) || char(10)
      || '#跨境电商 #全球供应链 #零售转型 #拉美市场'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Agencia Noticias Argentinas: https://noticiasargentinas.com/economia/papa-noel-chino--hay-record-de-pedidos-al-exterior-para-navidad-y-los-comercios-locales-sienten-el-golpe_a6b2ae342eb91485e96939639',
    'https://alpha-app.tadevel-cdn.com/hostname/noticiasargentinas.com/api/v1/image/article/6b2ae342eb91485e96939639/facebook?v=e2498949e2c0c098fcadb2e951047095&s=43b5f0a319206141a01aecf751c0157f',
    '["跨境电商","全球供应链","零售转型","拉美市场"]',
    0,
    0,
    '2026-12-23T00:18:00.000Z',
    '2026-12-23T00:18:00.000Z'
  ),
  (
    'trend_20261223_0000_aeon_okada_10m_shares_waseda_env_center',
    'official_trends',
    '个人豪捐 1000 万股永旺股票！冈田卓也注资永旺环境财团，支持早稻田大学明春新设「环境中心」'
      || char(10) || char(10)
      || '据日本《读卖新闻》报道，日本零售巨头永旺集团名誉会长咨询役冈田卓也宣布，将其个人持有的 1000 万股永旺股票捐赠给公益财团法人「永旺环境财团」。据悉，这批股权所产生的长期运作与分红收益，将被定向用于支持该财团与早稻田大学合作、计划于明年春季新设的「环境中心」研究基地的持续运营。'
      || char(10) || char(10)
      || '深度观察：这起巨额股权捐赠展现了非常经典的「永续留本基金（Endowment Fund）+ 产学研长周期绑定」公益治理模式。与一次性现金资助不同，将大额蓝筹股权注入公益财团并以分红收益反哺高校研究机构，能够为气候变化、生物多样性与循环经济这类周期动辄十年以上的基础环境科研提供稳定、抗经济周期波动的资金流；同时，零售巨头本身掌握着庞大的物流包装、冷链能耗与消费端碳足迹场景，与早稻田大学共建研究基地，也为科研成果反哺真实商业减碳提供了天然试验田。'
      || char(10) || char(10)
      || '讨论引导：对比企业直接做一次性公益捐款，你更看好这种「股权留本分红 + 高校共建长期研究基地」的产学研可持续资助模式吗？它在环保与科研落地方面还有哪些值得借鉴之处？'
      || char(10) || char(10)
      || '#永旺集团 #可持续发展 #产学研 #ESG'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- 読売新聞: https://www.yomiuri.co.jp/economy/20261222-GYT1T00421/',
    'https://www.yomiuri.co.jp/media/2026/12/20261222-GYT1I00422-1.jpg?type=ogpw',
    '["永旺集团","可持续发展","产学研","ESG"]',
    0,
    0,
    '2026-12-23T00:19:00.000Z',
    '2026-12-23T00:19:00.000Z'
  ),
  (
    'trend_20261223_0000_japan_hokkaido_m74_quake_megaquake_warning',
    'official_trends',
    '北海道近海发生 7.4 级强震！日本气象厅发布后续更大规模地震警戒提示，海沟型地震监测与基础设施韧性再受关注'
      || char(10) || char(10)
      || '据加拿大 CTV News 报道，日本北海道近海发生强烈地震（报道提及 7.4 级 / 初报 7.2 级，未引发海啸危险）。震后，日本气象厅随即发布后续可能发生更大规模地震的警戒提示，提醒相关沿海与内陆区域民众未来数日保持高度戒备，再度引发全球对海沟型地震监测预警及关键基础设施抗震韧性的广泛讨论。'
      || char(10) || char(10)
      || '深度观察：这类「强震后发布后续更大地震概率上升警戒」的机制，核心依托的是海底地震仪与海啸压力计光纤观测网（如日本 S-net）与统计地震学模型——虽然现代科学依然无法精准预测下一次大震的精确时刻，但高密度实时传感网络能够将断层应力迁移与 P 波到达后的秒级自动紧急制动（新干线降速、电网与燃气阀门联锁切断、数据中心灾备切换）做到极致。对分布式系统与云基础设施架构师而言，这同样是一次现实警示：真正的高可用必须经得起「整个可用区甚至地理区域突发物理灾害」的异地多活考验。'
      || char(10) || char(10)
      || '讨论引导：无论是城市电网交通的抗震联锁保护，还是互联网服务的跨区域异地容灾，你认为防灾工程中最容易被日常忽视、却在极端灾害发生时最致命的薄弱环节是什么？'
      || char(10) || char(10)
      || '#地震预警 #防灾科技 #基础设施韧性 #日本北海道'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- CTV News: https://www.ctvnews.ca/climate-and-environment/article/japan-warns-of-possible-major-earthquake-after-magnitude-74-quake-off-hokkaido/',
    'https://www.ctvnews.ca/resizer/v2/D5RETDLZTNDGFHXVXBAR3IR3KQ.jpg?smart=true&auth=e9fd30fbd6c0caacfff1b9812a3e3124226472db95adac822c98dd7d4ff7c761&width=1200&height=630',
    '["地震预警","防灾科技","基础设施韧性","日本北海道"]',
    0,
    0,
    '2026-12-23T00:20:00.000Z',
    '2026-12-23T00:20:00.000Z'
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
  'trend_20261223_0000_openai_gpt_6_2_cyber_daybreak',
  'trend_20261223_0000_tesla_terafab_chip_fab_8b_cost',
  'trend_20261223_0000_openai_anthropic_100m_top_model_gate',
  'trend_20261223_0000_uob_kay_hian_data_breach_95k',
  'trend_20261223_0000_five_eyes_nz_ai_cyber_threats',
  'trend_20261223_0000_fpt_pasqal_vietnam_100_qubit_quantum',
  'trend_20261223_0000_samsung_sdi_hungary_battery_plant_halt',
  'trend_20261223_0000_trump_hesitation_chip_export_control_bill',
  'trend_20261223_0000_nvidia_stock_41pct_drawdown_valuation',
  'trend_20261223_0000_ai_era_digital_privacy_illusion_debate',
  'trend_20261223_0000_ai_sparks_unexpected_paper_printing_revival',
  'trend_20261223_0000_amazon_aws_secret_weapon_2027',
  'trend_20261223_0000_iran_bans_gta_6_content_regulation',
  'trend_20261223_0000_gta_6_vice_city_snow_weather_catch',
  'trend_20261223_0000_saudi_absher_digital_vehicle_services',
  'trend_20261223_0000_adac_50_tires_wet_braking_24_9m_gap',
  'trend_20261223_0000_ukraine_fp7_ballistic_missile_debut',
  'trend_20261223_0000_argentina_crossborder_ecommerce_christmas_record',
  'trend_20261223_0000_aeon_okada_10m_shares_waseda_env_center',
  'trend_20261223_0000_japan_hokkaido_m74_quake_megaquake_warning'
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
    'tt_20261223_0000_openai_gpt_6_2_cyber_daybreak',
    '2026-12-23:PK:openai-gpt-6-2-cyber-daybreak',
    'PK',
    'openai-gpt-6-2-cyber-daybreak',
    'gpt 6.2 cyber',
    'OpenAI',
    '100+',
    100,
    96,
    '[{"title":"Introducing GPT-6.2 Cyber and cyber-critical models in Daybreak","url":"https://openai.com/index/introducing-gpt-6-2-cyber/","source":"OpenAI","snippet":"OpenAI unveils GPT-6.2 Cyber and cyber-critical defense models under the Daybreak program, focusing on vulnerability research and binary reverse engineering with early access via Daybreak Red."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0000_openai_gpt_6_2_cyber_daybreak',
    '2026-12-23T00:01:00.000Z',
    '2026-12-23T00:01:00.000Z',
    '2026-12-23T00:01:00.000Z'
  ),
  (
    'tt_20261223_0000_tesla_terafab_chip_fab_8b_cost',
    '2026-12-23:TW:tesla-terafab-chip-fab-8b-cost',
    'TW',
    'tesla-terafab-chip-fab-8b-cost',
    'terafab',
    '特斯拉',
    '100+',
    100,
    95,
    '[{"title":"Tesla’s R&D Terafab chip fab cost jumps 167% to $8 billion in under eight months — massive 2-million-square-foot fab is larger than America’s largest chip research complex","url":"https://www.tomshardware.com/tech-industry/semiconductors/teslas-r-and-d-terafab-chip-fab-cost-jumps-167-percent-to-usd8-billion-in-under-eight-months-massive-2-million-square-foot-fab-is-larger-than-americas-largest-chip-research-complex","source":"Tom''s Hardware","snippet":"Estimated costs for Tesla''s 2-million-square-foot R&D Terafab semiconductor facility jump 167% to $8 billion in less than eight months."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0000_tesla_terafab_chip_fab_8b_cost',
    '2026-12-23T00:02:00.000Z',
    '2026-12-23T00:02:00.000Z',
    '2026-12-23T00:02:00.000Z'
  ),
  (
    'tt_20261223_0000_openai_anthropic_100m_top_model_gate',
    '2026-12-23:KR:openai-anthropic-100m-top-model-gate',
    'KR',
    'openai-anthropic-100m-top-model-gate',
    '오픈ai',
    'OpenAI',
    '1000+',
    1000,
    95,
    '[{"title":"“최고 성능 쓰고 싶으면 1억달러 내라”...본색 드러낸 오픈AI·앤트로픽","url":"https://www.mk.co.kr/news/world/12240736","source":"매일경제","snippet":"OpenAI and Anthropic raise enterprise access barriers for top unreleased frontier models such as GPT-Ada, with elite service thresholds reaching $100 million."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0000_openai_anthropic_100m_top_model_gate',
    '2026-12-23T00:03:00.000Z',
    '2026-12-23T00:03:00.000Z',
    '2026-12-23T00:03:00.000Z'
  ),
  (
    'tt_20261223_0000_uob_kay_hian_data_breach_95k',
    '2026-12-23:SG:uob-kay-hian-data-breach-95k',
    'SG',
    'uob-kay-hian-data-breach-95k',
    'uob kay hian data breach',
    '数据泄露',
    '100+',
    100,
    92,
    '[{"title":"UOB Kay Hian says around 10,000 more clients affected in Nov 30 data breach","url":"https://www.businesstimes.com.sg/companies-markets/uob-kay-hian-says-around-10000-more-clients-affected-nov-30-data-breach","source":"The Business Times","snippet":"Singapore brokerage UOB Kay Hian discloses about 10,000 additional clients were affected by its Nov 30 data breach, bringing the total from around 85,000 to 95,000."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0000_uob_kay_hian_data_breach_95k',
    '2026-12-23T00:04:00.000Z',
    '2026-12-23T00:04:00.000Z',
    '2026-12-23T00:04:00.000Z'
  ),
  (
    'tt_20261223_0000_five_eyes_nz_ai_cyber_threats',
    '2026-12-23:NZ:five-eyes-nz-ai-cyber-threats',
    'NZ',
    'five-eyes-nz-ai-cyber-threats',
    'nz cyber security luxon',
    'AI安全',
    '100+',
    100,
    93,
    '[{"title":"Five Eyes warned NZ to ''brace for impact'' from AI cyber threats","url":"https://www.rnz.co.nz/news/politics/3315689/five-eyes-warned-nz-to-brace-for-impact-from-ai-cyber-threats","source":"RNZ","snippet":"RNZ reports Five Eyes partners repeatedly warned New Zealand cyber defense agencies over the past eight months to brace for AI-powered automated cyber threats."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0000_five_eyes_nz_ai_cyber_threats',
    '2026-12-23T00:05:00.000Z',
    '2026-12-23T00:05:00.000Z',
    '2026-12-23T00:05:00.000Z'
  ),
  (
    'tt_20261223_0000_fpt_pasqal_vietnam_100_qubit_quantum',
    '2026-12-23:VN:fpt-pasqal-vietnam-100-qubit-quantum',
    'VN',
    'fpt-pasqal-vietnam-100-qubit-quantum',
    'máy tính',
    '量子计算',
    '200+',
    200,
    92,
    '[{"title":"FPT bắt tay hãng Pháp triển khai máy tính lượng tử hơn 100 qubit","url":"https://vnexpress.net/fpt-bat-tay-hang-phap-trien-khai-may-tinh-luong-tu-hon-100-qubit-5158626.html","source":"VnExpress","snippet":"Vietnamese tech leader FPT partners with French neutral-atom quantum firm Pasqal to deploy Vietnam''s first quantum computer exceeding 100 qubits."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0000_fpt_pasqal_vietnam_100_qubit_quantum',
    '2026-12-23T00:06:00.000Z',
    '2026-12-23T00:06:00.000Z',
    '2026-12-23T00:06:00.000Z'
  ),
  (
    'tt_20261223_0000_samsung_sdi_hungary_battery_plant_halt',
    '2026-12-23:KR:samsung-sdi-hungary-battery-plant-halt',
    'KR',
    'samsung-sdi-hungary-battery-plant-halt',
    '삼성sdi',
    '三星SDI',
    '500+',
    500,
    93,
    '[{"title":"[단독] 삼성SDI 헝가리 공장 증설 ''제동'' … 2개 건물 사용승인 절차 정지","url":"https://www.safetimes.co.kr/news/articleView.html?idxno=248783","source":"세이프타임즈","snippet":"Samsung SDI''s Göd EV battery plant expansion in Hungary hits a snag as local regulators halt occupancy approval for two expansion buildings just days after announcing 2028 production plans."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0000_samsung_sdi_hungary_battery_plant_halt',
    '2026-12-23T00:07:00.000Z',
    '2026-12-23T00:07:00.000Z',
    '2026-12-23T00:07:00.000Z'
  ),
  (
    'tt_20261223_0000_trump_hesitation_chip_export_control_bill',
    '2026-12-23:HK:trump-hesitation-chip-export-control-bill',
    'HK',
    'trump-hesitation-chip-export-control-bill',
    'ai',
    '芯片出口管制',
    '100+',
    100,
    94,
    '[{"title":"Trump signals hesitation over signing chip export control bill","url":"https://finance.yahoo.com/markets/article/trump-signals-hesitation-over-signing-chip-export-control-bill-230811228.html","source":"Yahoo Finance","snippet":"US President Donald Trump signals hesitation over signing a chip export control bill, prompting global AI chip supply chains and markets to reassess policy timing."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0000_trump_hesitation_chip_export_control_bill',
    '2026-12-23T00:08:00.000Z',
    '2026-12-23T00:08:00.000Z',
    '2026-12-23T00:08:00.000Z'
  ),
  (
    'tt_20261223_0000_nvidia_stock_41pct_drawdown_valuation',
    '2026-12-23:KR:nvidia-stock-41pct-drawdown-valuation',
    'KR',
    'nvidia-stock-41pct-drawdown-valuation',
    'nvda',
    '英伟达',
    '200+',
    200,
    94,
    '[{"title":"Is Nvidia Stock A Buy Right Now?","url":"https://www.trefis.com/stock/nvda/articles/637568/is-nvidia-stock-a-buy-right-now-2/2026-12-22","source":"Trefis","snippet":"Trefis highlights Nvidia''s roughly 41% drawdown from its early October closing peak as investors reprice AI infrastructure growth, margin resilience, and export compliance risks."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0000_nvidia_stock_41pct_drawdown_valuation',
    '2026-12-23T00:09:00.000Z',
    '2026-12-23T00:09:00.000Z',
    '2026-12-23T00:09:00.000Z'
  ),
  (
    'tt_20261223_0000_ai_era_digital_privacy_illusion_debate',
    '2026-12-23:NL:ai-era-digital-privacy-illusion-debate',
    'NL',
    'ai-era-digital-privacy-illusion-debate',
    'pincode ontcijferen chatgpt',
    '数字隐私',
    '1000+',
    1000,
    93,
    '[{"title":"Is privacy in het AI-tijdperk definitief een illusie?","url":"https://upstream.nl/2026/12/18/is-privacy-in-het-ai-tijdperk-definitief-een-illusie/","source":"Koneksa Mondo (Upstream.nl)","snippet":"Dutch privacy commentators examine how frontier AI inference and side-channel reconstruction can infer sensitive user data from fragmented metadata and daily interactions."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0000_ai_era_digital_privacy_illusion_debate',
    '2026-12-23T00:10:00.000Z',
    '2026-12-23T00:10:00.000Z',
    '2026-12-23T00:10:00.000Z'
  ),
  (
    'tt_20261223_0000_ai_sparks_unexpected_paper_printing_revival',
    '2026-12-23:HU:ai-sparks-unexpected-paper-printing-revival',
    'HU',
    'ai-sparks-unexpected-paper-printing-revival',
    'mesterséges intelligencia',
    '人工智能',
    '500+',
    500,
    91,
    '[{"title":"Váratlan fordulat, a mesterséges intelligencia hozhatja vissza a papír korszakát","url":"https://www.portfolio.hu/befektetes/20261222/varatlan-fordulat-a-mesterseges-intelligencia-hozhatja-vissza-a-papir-korszakat-885235","source":"Portfolio.hu","snippet":"Surging AI-generated document volumes and enterprise demand for tamper-proof offline review unexpectedly revive paper printing and lift legacy printer makers'' shares."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0000_ai_sparks_unexpected_paper_printing_revival',
    '2026-12-23T00:11:00.000Z',
    '2026-12-23T00:11:00.000Z',
    '2026-12-23T00:11:00.000Z'
  ),
  (
    'tt_20261223_0000_amazon_aws_secret_weapon_2027',
    '2026-12-23:PH:amazon-aws-secret-weapon-2027',
    'PH',
    'amazon-aws-secret-weapon-2027',
    'amazon',
    '亚马逊',
    '200+',
    200,
    91,
    '[{"title":"This Is Amazon''s Secret Weapon for 2027","url":"https://finance.yahoo.com/markets/stocks/articles/amazons-secret-weapon-2027-110801248.html","source":"Yahoo Finance","snippet":"Market analysis points to AWS cloud computing and enterprise AI infrastructure services as Amazon''s core profit moat and growth engine heading into 2027."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0000_amazon_aws_secret_weapon_2027',
    '2026-12-23T00:12:00.000Z',
    '2026-12-23T00:12:00.000Z',
    '2026-12-23T00:12:00.000Z'
  ),
  (
    'tt_20261223_0000_iran_bans_gta_6_content_regulation',
    '2026-12-23:DE:iran-bans-gta-6-content-regulation',
    'DE',
    'iran-bans-gta-6-content-regulation',
    'gta6',
    'GTA6',
    '200+',
    200,
    90,
    '[{"title":"Iran verbietet »GTA 6« – wegen »Gewalt, Nacktheit und Drogenkonsum«","url":"https://www.spiegel.de/netzwelt/games/gta-6-iran-untersagt-verkauf-wegen-gewalt-nacktheit-und-drogenkonsum-a-3701757b-7c05-4563-8a44-662ef3f21584","source":"Spiegel","snippet":"Iran''s judiciary formally bans sales of GTA 6 over violence, nudity, and drug use, though enforcement faces hurdles in an era of digital storefronts and cross-border accounts."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0000_iran_bans_gta_6_content_regulation',
    '2026-12-23T00:13:00.000Z',
    '2026-12-23T00:13:00.000Z',
    '2026-12-23T00:13:00.000Z'
  ),
  (
    'tt_20261223_0000_gta_6_vice_city_snow_weather_catch',
    '2026-12-23:PH:gta-6-vice-city-snow-weather-catch',
    'PH',
    'gta-6-vice-city-snow-weather-catch',
    'gta 6',
    'GTA6',
    '200+',
    200,
    90,
    '[{"title":"''GTA 6'' has snow, but there''s a catch","url":"https://sea.mashable.com/games/57778/gta-6-has-snow-but-theres-a-catch","source":"Mashable SEA","snippet":"Players discover a conditional snow weather effect in GTA 6''s Vice City, sparking widespread discussion about open-world dynamic climate rendering."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0000_gta_6_vice_city_snow_weather_catch',
    '2026-12-23T00:14:00.000Z',
    '2026-12-23T00:14:00.000Z',
    '2026-12-23T00:14:00.000Z'
  ),
  (
    'tt_20261223_0000_saudi_absher_digital_vehicle_services',
    '2026-12-23:SA:saudi-absher-digital-vehicle-services',
    'SA',
    'saudi-absher-digital-vehicle-services',
    'ابشر',
    '电子政务',
    '2000+',
    2000,
    90,
    '[{"title":"عبر منصة أبشر.. كيفية الإبلاغ عن فقدان رخصة سير المركبة","url":"https://ajel.sa/thehour/ofdgxy4ha","source":"صحيفة عاجل (Ajel)","snippet":"Saudi Arabia''s Absher e-government platform launches new digital traffic services allowing residents and citizens to report lost vehicle registrations and manage license workflows online."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0000_saudi_absher_digital_vehicle_services',
    '2026-12-23T00:15:00.000Z',
    '2026-12-23T00:15:00.000Z',
    '2026-12-23T00:15:00.000Z'
  ),
  (
    'tt_20261223_0000_adac_50_tires_wet_braking_24_9m_gap',
    '2026-12-23:IT:adac-50-tires-wet-braking-24-9m-gap',
    'IT',
    'adac-50-tires-wet-braking-24-9m-gap',
    'pneumatico',
    '汽车安全',
    '200+',
    200,
    91,
    '[{"title":"Pneumatici premium ed economici, da 80 km/h sul bagnato ci sono 24,9 metri fra i due estremi","url":"https://www.gommeblog.it/test-pneumatici-auto/1900005/pneumatici-premium-ed-economici-da-80-km-h-sul-bagnato-ci-sono-249-metri-fra-i-due-estremi/","source":"GommeBlog.it","snippet":"ADAC tests 50 205/55 R16 summer tires in 80 km/h wet braking, finding a 24.9-meter gap between Continental (34.4m) and the worst budget tire (59.3m), with some mid-range models like Falken outperforming pricier rivals."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0000_adac_50_tires_wet_braking_24_9m_gap',
    '2026-12-23T00:16:00.000Z',
    '2026-12-23T00:16:00.000Z',
    '2026-12-23T00:16:00.000Z'
  ),
  (
    'tt_20261223_0000_ukraine_fp7_ballistic_missile_debut',
    '2026-12-23:US:ukraine-fp7-ballistic-missile-debut',
    'US',
    'ukraine-fp7-ballistic-missile-debut',
    'fp-7',
    '航空航天',
    '200+',
    200,
    90,
    '[{"title":"What we know about Ukraine''s new ballistic missile","url":"https://www.bbc.com/news/videos/c9lyylzgen4xo","source":"BBC","snippet":"Ukrainian President Zelensky claims the domestically developed FP-7 ballistic missile struck a Russian target for the first time, drawing attention to domestic missile production and guidance tech."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0000_ukraine_fp7_ballistic_missile_debut',
    '2026-12-23T00:17:00.000Z',
    '2026-12-23T00:17:00.000Z',
    '2026-12-23T00:17:00.000Z'
  ),
  (
    'tt_20261223_0000_argentina_crossborder_ecommerce_christmas_record',
    '2026-12-23:AR:argentina-crossborder-ecommerce-christmas-record',
    'AR',
    'argentina-crossborder-ecommerce-christmas-record',
    'comercio',
    '跨境电商',
    '200+',
    200,
    90,
    '[{"title":"Papá Noel chino: hay récord de pedidos al exterior para Navidad y los comercios locales sienten el golpe","url":"https://noticiasargentinas.com/economia/papa-noel-chino--hay-record-de-pedidos-al-exterior-para-navidad-y-los-comercios-locales-sienten-el-golpe_a6b2ae342eb91485e96939639","source":"Agencia Noticias Argentinas","snippet":"Argentina sees record Christmas cross-border e-commerce orders as Asian shopping apps offer goods at half the price of local malls, pressuring domestic retailers."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0000_argentina_crossborder_ecommerce_christmas_record',
    '2026-12-23T00:18:00.000Z',
    '2026-12-23T00:18:00.000Z',
    '2026-12-23T00:18:00.000Z'
  ),
  (
    'tt_20261223_0000_aeon_okada_10m_shares_waseda_env_center',
    '2026-12-23:JP:aeon-okada-10m-shares-waseda-env-center',
    'JP',
    'aeon-okada-10m-shares-waseda-env-center',
    'イオン環境財団',
    '永旺集团',
    '100+',
    100,
    89,
    '[{"title":"イオン岡田卓也名誉会長相談役、１０００万株をイオン環境財団に寄付…早大に来春新設「環境センター」運営に活用","url":"https://www.yomiuri.co.jp/economy/20261222-GYT1T00421/","source":"読売新聞","snippet":"Aeon Honorary Chairman Takuya Okada donates 10 million personal Aeon shares to the Aeon Environmental Foundation to fund an Environmental Center opening next spring with Waseda University."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0000_aeon_okada_10m_shares_waseda_env_center',
    '2026-12-23T00:19:00.000Z',
    '2026-12-23T00:19:00.000Z',
    '2026-12-23T00:19:00.000Z'
  ),
  (
    'tt_20261223_0000_japan_hokkaido_m74_quake_megaquake_warning',
    '2026-12-23:CA:japan-hokkaido-m74-quake-megaquake-warning',
    'CA',
    'japan-hokkaido-m74-quake-megaquake-warning',
    'earthquake japan',
    '地震预警',
    '200+',
    200,
    92,
    '[{"title":"Japan warns of possible major earthquake after magnitude 7.4 quake off Hokkaido","url":"https://www.ctvnews.ca/climate-and-environment/article/japan-warns-of-possible-major-earthquake-after-magnitude-74-quake-off-hokkaido/","source":"CTV News","snippet":"After a magnitude 7.4 (preliminary 7.2) earthquake strikes off Hokkaido without a tsunami threat, the Japan Meteorological Agency issues an advisory warning of a potentially larger subsequent quake."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0000_japan_hokkaido_m74_quake_megaquake_warning',
    '2026-12-23T00:20:00.000Z',
    '2026-12-23T00:20:00.000Z',
    '2026-12-23T00:20:00.000Z'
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
