-- Idempotent seed migration for 2026-12-23 02:00 UTC batch of 20 AI-polished Chinese trend posts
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
    'trend_20261223_0200_apple_ios_27_3_1_zero_day_targeted_attack',
    'official_trends',
    '立刻升级 iPhone！苹果紧急推送 iOS 27.3.1 修复 3 项高危漏洞，MobileBackup 零日缺陷疑遭高度复杂定向攻击'
      || char(10) || char(10)
      || '据 PCMag 报道，苹果（Apple）日前紧急发布 iOS 27.3.1 安全更新，集中修补包括 MobileBackup 漏洞在内的 3 项高危安全缺陷。苹果官方在安全公告中罕见披露，相关漏洞可能已被用于在 iOS 27.3 之前的系统版本上，针对特定高价值个人发起「高度复杂的定向攻击」，敦促所有兼容设备用户尽快完成升级。'
      || char(10) || char(10)
      || '深度观察：MobileBackup 模块直接触达设备本地备份快照、敏感配置与跨沙箱文件系统边界，一直是商业间谍软件与高级持续性威胁（APT）组织重点挖掘的提权入口。从移动终端安全工程视角看，单靠系统底层的硬件内存标签（MTE）与指针认证（PAC）并不能完全消除逻辑越界或权限校验缺陷；苹果近年来持续通过「快速安全响应（RSR）」与紧急点版本更新压缩补丁窗口，但企业 MDM（移动设备管理）与个人用户若长期推迟 OTA 升级，依然会暴露在已知 N-day 武器化利用的敞口之下。'
      || char(10) || char(10)
      || '讨论引导：面对官方披露「已在野外遭定向利用」的紧急系统安全更新，你平时是会第一时间立即安装，还是会先观望几天确认没有续航或兼容性 Bug 再升级？'
      || char(10) || char(10)
      || '#苹果安全 #iOS更新 #零日漏洞 #移动安全'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- PCMag: https://www.pcmag.com/news/update-your-iphone-now-ios-2731-patches-3-big-flaws',
    'https://i.pcmag.com/imagery/articles/04AGwUaEbBAsfylMSPVSt43-1.fit_lim.size_1200x630.v1797932924.webp',
    '["苹果安全","iOS更新","零日漏洞","移动安全"]',
    0,
    0,
    '2026-12-23T02:01:00.000Z',
    '2026-12-23T02:01:00.000Z'
  ),
  (
    'trend_20261223_0200_apple_japanese_siri_ai_homepod_apple_tv_4k',
    'official_trends',
    '日语 Siri AI 登陆 HomePod 与 Apple TV 4K 实测！多设备语音联动更顺滑，但每日 13–16 次调用上限暴露算力成本瓶颈'
      || char(10) || char(10)
      || '据日本科技媒体 ASCII.jp 实测报道，支持日语 Siri AI（Beta）的 HomePod mini 2 与第四代 Apple TV 4K 在客厅多设备协同与内置麦克风自然语言交互上体验明显提升。然而深度体验也暴露了诸多痛点：不仅存在儿童账号权限受限、家庭影院模式行为差异等权限割裂问题，即便订阅了 iCloud+ 200GB 方案，每日也仅约 13–16 次 AI 调用便会触及配额上限。'
      || char(10) || char(10)
      || '深度观察：这组实测数据非常直观地揭示了智能家居硬件接入大模型的「端云算力账本」难题。与手机端偶发查询不同，客厅里的智能音箱和机顶盒是高频、多人共享的常驻入口；当端侧 NPU 内存与算力不足以完全承载复杂意图理解与多轮推理时，大量请求必须路由至苹果 Private Cloud Compute（PCC）私有云节点，单次推理边际成本远高于传统规则引擎。如何在「不破坏家庭共享体验」与「控制云端推理成本、避免订阅制穿底」之间设计合理的分层模型路由（本地小模型兜底 + 云端大模型按需升级），将是端侧 AI 硬件普及的必答题。'
      || char(10) || char(10)
      || '讨论引导：如果智能音箱或电视盒子上的 AI 语音助手因为云端推理成本高昂而设置每日调用次数上限，你愿意为此升级更高档位的订阅套餐，还是宁愿退回响应快、不限次的传统指令式语音控制？'
      || char(10) || char(10)
      || '#SiriAI #智能家居 #苹果生态 #端侧AI'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- ASCII.jp: https://ascii.jp/elem/000/004/463/4463033/',
    'https://ascii.jp/img/2026/12/22/4569056/xl/241316d21a2e7aa5.jpg?20200122',
    '["SiriAI","智能家居","苹果生态","端侧AI"]',
    0,
    0,
    '2026-12-23T02:02:00.000Z',
    '2026-12-23T02:02:00.000Z'
  ),
  (
    'trend_20261223_0200_anthropic_claude_opus_5_6_3d_video_gaming',
    'official_trends',
    'Anthropic 发布 Claude Opus 5.6 与 Sonnet 5.6！实时 3D 场景构建与 Shader 代码生成迈入新次元'
      || char(10) || char(10)
      || '据 ASCII.jp 报道，Anthropic 于美东时间 12 月 21 日正式推出新一代旗舰模型「Claude Opus 5.6」与主力模型「Claude Sonnet 5.6」。实测显示，新模型在复杂空间推理与代码生成上实现大幅跃升，尤其在实时 3D 场景构建、GLSL/WebGL 着色器（Shader）编写以及可交互游戏原型一键生成等高难度图形领域展现出突破性水准。'
      || char(10) || char(10)
      || '深度观察：长期以来，大模型写常规 CRUD 业务代码已驾轻就熟，但在 3D 图形学领域却屡屡受挫——因为写出可运行且视觉正确的 3D 场景，要求模型同时精确掌握线性代数矩阵变换、光照渲染管线、碰撞物理引擎状态机以及帧率性能约束。Claude Opus 5.6 在实时 3D 与交互原型上的突破，意味着大模型正从「二维文本与 UI 组件生成器」进化为具备空间几何一致性的「多模态程序化内容（PCG）引擎」。对中小游戏团队与创意开发者而言，玩法验证（Playable Prototype）周期将从数周被压缩至小时级，真正稀缺的竞争力将加速向核心玩法设计、美术风格统筹与系统平衡性迁移。'
      || char(10) || char(10)
      || '讨论引导：当 AI 已经能够直接生成包含复杂 Shader 光影与物理交互的 3D 游戏原型，你认为独立开发者与中小游戏工作室最应该优先把 AI 嵌入到哪个环节——前期玩法验证、关卡程序化生成，还是渲染管线与性能优化？'
      || char(10) || char(10)
      || '#Anthropic #Claude #3D图形 #游戏开发'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- ASCII.jp: https://ascii.jp/elem/000/004/463/4463270/',
    'https://ascii.jp/img/2026/12/22/4569267/xl/e224ca9bcdfad25e.png?20200122',
    '["Anthropic","Claude","3D图形","游戏开发"]',
    0,
    0,
    '2026-12-23T02:03:00.000Z',
    '2026-12-23T02:03:00.000Z'
  ),
  (
    'trend_20261223_0200_anthropic_ai_self_evolving_2027_plan',
    'official_trends',
    '最快 2027 年夏天实现 AI「自我进化」？日经援引 FT 披露 Anthropic 内部路线图，自动化研发迭代引安全护栏激辩'
      || char(10) || char(10)
      || '据《日本经济新闻》援引《金融时报》（FT）报道，Anthropic 内部研发路线图预测，最快有望在 2027 年夏天实现 AI「自我进化（Self-Improvement）」能力——在保留人类高层监督的前提下，由 AI 自主主导自身架构实验、数据合成与训练代码迭代。该消息一经传出，迅速在全球 AI 产业界与政策圈引发关于安全护栏滞后与失控风险的高度警觉。'
      || char(10) || char(10)
      || '深度观察：在 AI 工程演进史中，「递归式自我改进（RSI）」一直是从线性进步跃迁至指数级加速的临界点。从工程落地看，所谓「研发少人化」并非模型凭空修改自身权重，而是由高阶 Coding/Research Agent 闭环接管算子核函数优化、超参数搜索、合成评测集构造与训练集群故障自愈，把原本需要数百名顶尖研究员数月试错的周期压缩到数天。然而，当模型迭代速度远超人类安全对齐团队（Alignment Team）的红队测试与可解释性审计带宽时，如何构建机器可验证的形式化安全边界（Formal Guardrails）与强制人类审批门禁，将成为决定前沿实验室能否守住底线的核心命题。'
      || char(10) || char(10)
      || '讨论引导：对于前沿实验室规划在未来一两年内让 AI 主导自身研发与进化迭代，你认为当前最迫切需要落地的约束机制是「强制第三方独立安全审计门禁」，还是「对自主研发算力集群实施分级物理熔断」？'
      || char(10) || char(10)
      || '#Anthropic #AI自我进化 #AI安全 #大模型演进'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- 日本経済新聞: https://www.nikkei.com/article/DGXZQOGN22CNC0S6A221C2000000/',
    'https://article-image-ix.nikkei.com/https%3A%2F%2Fimgix-proxy.n8s.jp%2FDSXZQO4074320022122026000000-1.jpg?auto=compress&bg=FFFF&crop=focalpoint&fit=crop&fm=jpg&fp-x=0.09&fp-y=0.68&h=630&w=1200&s=0cedf81d516826f270438dadf0ad1ed4',
    '["Anthropic","AI自我进化","AI安全","大模型演进"]',
    0,
    0,
    '2026-12-23T02:04:00.000Z',
    '2026-12-23T02:04:00.000Z'
  ),
  (
    'trend_20261223_0200_anthropic_claude_pretraining_restriction_debate',
    'official_trends',
    '限制 Claude 辅助预训练研究，Anthropic 正在「过河拆桥」吗？韩国开发者社区 GeekNews 激辩开源科研门槛'
      || char(10) || char(10)
      || '据韩国知名开发者社区 GeekNews 讨论，Anthropic 对使用 Claude 辅助开展模型预训练研究的限制条款近期引发广泛争议。社区成员回顾当年 DeepMind 通过训练 400 多个不同规模模型才总结出 Chinchilla Scaling Law 的科研史，质疑头部闭源实验室是否正以安全合规为名行「过河拆桥（Kicking away the ladder）」之实，变相抬高高校实验室与中小团队探索底层预训练技术的门槛。'
      || char(10) || char(10)
      || '深度观察：这场争议本质上是「商业护城河防御」与「开放科学公地精神」的正面交锋。对闭源模型厂商而言，服务条款中禁止用自家前沿模型蒸馏输出或辅助训练竞品底座，属于保护巨额资本开支与模型安全扩散控制的常见商业合规策略；但当顶级 Coding Agent 已经成为现代科研人员编写分布式训练框架（如 Megatron/FSDP）、排查数值不稳定与自动化消融实验的基础设施工具时，将「预训练辅助」一刀切划入禁区，客观上会加速算力与基础模型研究向少数巨头寡头化集中。这也进一步凸显了高质量开源权重模型与本地化科研工具链对维系学术独立性的战略价值。'
      || char(10) || char(10)
      || '讨论引导：你怎么看闭源大模型厂商在服务条款中限制用户利用其模型辅助开展预训练或竞品研发——这是合理的商业知识产权与安全防线，还是会实质性扼杀学界与中小团队的底层技术创新？'
      || char(10) || char(10)
      || '#Anthropic #预训练研究 #开源生态 #AI治理'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- GeekNews: https://news.hada.io/article/anthropic-kicking-away-the-ladder',
    'https://social.news.hada.io/article/anthropic-kicking-away-the-ladder',
    '["Anthropic","预训练研究","开源生态","AI治理"]',
    0,
    0,
    '2026-12-23T02:05:00.000Z',
    '2026-12-23T02:05:00.000Z'
  ),
  (
    'trend_20261223_0200_xqc_vibe_coding_indie_game_clone_backlash',
    'official_trends',
    '顶级主播直播用 AI「Vibe Coding」当众复刻独立游戏！独游圈集体愤怒，为何越来越多团队不敢再放免费 Demo'
      || char(10) || char(10)
      || '据 PC Gamer 报道，头部 Twitch 主播 xQc 在直播中使用 AI「Vibe Coding」工具，直接对着一款独立游戏的试玩版现场复刻出高度相似的可玩版本，引发独立游戏开发者社区强烈反弹。颇具深意的是，涉事独立开发者本人并不排斥使用 AI 工具，但直言亲眼目睹千万级流量主播当众用 AI 克隆自己打磨许久的心血令人极度沮丧，这也解释了为何越来越多独游团队开始放弃公开发布免费 Demo。'
      || char(10) || char(10)
      || '深度观察：这起事件精准暴露了生成式编程时代数字创意产业最脆弱的软肋——「玩法创意与核心循环的法律真空」。在现行著作权法框架下，源代码、美术贴图与音频受版权保护，但「游戏规则、数值手感与核心玩法机制」通常不被纳入直接保护范围。过去，独立开发者敢在 Steam 新品节大方放出免费 Demo 换取愿望单，是因为即便有人想抄袭，从零复刻完整可玩原型也需要数月工程投入；而当 Vibe Coding 把「看一眼 Demo 就仿出一个 70% 相似度的原型」的门槛压低到几小时后，中小创作者的先发时间窗口被瞬间击穿，行业亟需平台级原创溯源机制与社区契约伦理的重塑。'
      || char(10) || char(10)
      || '讨论引导：当 AI 编程让「复刻一款独立游戏试玩版」的成本骤降至几小时，你认为平台（如 Steam、Twitch）和社区应该如何保护独立开发者的原创玩法心血，而不至于让免费试玩 Demo 彻底消失？'
      || char(10) || char(10)
      || '#VibeCoding #独立游戏 #AI版权 #游戏开发'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- PC Gamer: https://www.pcgamer.com/software/ai/xqc-streams-himself-cloning-someone-elses-game-with-ai-demonstrating-why-some-indies-no-longer-release-demos/',
    'https://cdn.mos.cms.futurecdn.net/EseeswoR9VzDrHJkKe8LmU-1920-80.jpg',
    '["VibeCoding","独立游戏","AI版权","游戏开发"]',
    0,
    0,
    '2026-12-23T02:06:00.000Z',
    '2026-12-23T02:06:00.000Z'
  ),
  (
    'trend_20261223_0200_accton_us_export_control_limit_down_taiwan',
    'official_trends',
    'AI 交换机龙头智邦连吞两根跌停！美国出口管制实体清单争议发酵，中环斥资 3 亿抄底暂时被套'
      || char(10) || char(10)
      || '据 ETtoday 财经云报道，受美国出口管制实体清单列名争议冲击，AI 数据中心高速交换机大厂智邦（Accton）连续第二个交易日触及跌停，盘中股价失守 1500 元新台币关口；此前斥资逾 3 亿元新台币逢低承接的中环也暂时面临账面套牢。智邦随后紧急澄清，强调自身与涉事受管制主体无关、现有营运未受实质影响，并已委托美国法律顾问向主管机关申请名单更正。'
      || char(10) || char(10)
      || '深度观察：作为全球 400G/800G 白牌数据中心交换机与 AI 算力集群网络互联的核心 ODM 厂商，智邦的股价剧烈反应折射出资本市场对「出口管制二级合规风险」的极度敏感。哪怕只是涉及关联地址或同名实体的误列争议，在完成 BIS（美国商务部工业与安全局）冗长的行政复核与除名程序前，上游美系交换机芯片原厂（如 Broadcom、Marvell）与云厂商客户都可能基于审慎合规原则暂停发货或启动额外尽调。对深度嵌入全球 AI 硬件供应链的科技制造企业而言，建立常态化的出口管制合规官（ECCO）体系、供应链主体穿透核查与危机法务响应预案，已与研发能力同等关键。'
      || char(10) || char(10)
      || '讨论引导：在科技供应链高度受地缘合规影响的当下，面对优质硬科技龙头因「疑似误列管制清单」引发的连续跌停，你认为机构与投资者应该等待官方正式除名公告再决策，还是把这类事件视为典型的情绪错杀窗口？'
      || char(10) || char(10)
      || '#智邦科技 #出口管制 #AI供应链 #半导体'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- ETtoday財經雲: https://finance.ettoday.net/news/3293308',
    'https://cdn2.ettoday.net/images/5676/e5676968.jpg',
    '["智邦科技","出口管制","AI供应链","半导体"]',
    0,
    0,
    '2026-12-23T02:07:00.000Z',
    '2026-12-23T02:07:00.000Z'
  ),
  (
    'trend_20261223_0200_taiwan_export_control_urgency_technews',
    'official_trends',
    '从硬件禁运升级到云端算力监管！美商务部 BIS 推远程算力访问新规，亚洲半导体与服务器供应链面临 KYC 大考'
      || char(10) || char(10)
      || '据 TechNews 科技新报深度分析，随着辉达（NVIDIA）与新加坡商 Megaspeed 相关交易牵出先进 AI 芯片疑似经由第三地转运的争议，美国商务部工业与安全局（BIS）顺势推出针对先进半导体远程算力访问的新规（Addressing Remote Access to Advanced Semiconductors）。结合美国商务部长在国会的最新证词，业界普遍认为亚洲半导体代工、AI 服务器组装与区域云算力中心正面临前所未有的终端客户溯源与合规审查压力。'
      || char(10) || char(10)
      || '深度观察：此前出口管制主要卡在物理芯片的「海关物流环节」，但云服务商通过海外机房部署 GPU 集群并对外提供 API/裸金属租赁，形成了绕过物理运输的「云端算力通道」。新规的实质是将金融反洗钱领域成熟的 KYC（了解你的客户）与 KYT（了解你的交易）机制全面移植到 IaaS 云算力与 AI 服务器出货链条中——从服务器主板序列号绑定、机房地理围栏审计到租户实控人穿透校验，合规成本与架构改造开销将显著抬升。未来，具备可信硬件遥测（Hardware Attestation）与透明合规审计能力的云与代工厂，反而可能在洗牌中获得更高的客户溢价。'
      || char(10) || char(10)
      || '讨论引导：当芯片出口管制从「物理设备出货审查」延伸至「云端远程 GPU 算力访问 KYC 审计」，你认为这会对全球中小 AI 创业团队获取算力的成本和便利性造成怎样的连锁冲击？'
      || char(10) || char(10)
      || '#芯片管制 #算力合规 #半导体供应链 #云计算'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- TechNews 科技新報: https://finance.technews.tw/2026/12/22/us-commerce-secretary-testimony-taiwan-export-controls-urgency/',
    'https://img.technews.tw/wp-content/uploads/2026/02/03182927/shutterstock_2185656459.jpg',
    '["芯片管制","算力合规","半导体供应链","云计算"]',
    0,
    0,
    '2026-12-23T02:08:00.000Z',
    '2026-12-23T02:08:00.000Z'
  ),
  (
    'trend_20261223_0200_chunghwa_security_stock_surges_600_ntd',
    'official_trends',
    '后量子密码浪潮引爆资安板块！中华资安股价翻倍冲破 600 元大关，中华电信董事长直言「PQC 越早导入越好」'
      || char(10) || char(10)
      || '据 Yahoo 股市报道，受后量子密码（PQC）迁移与企业级网络安全防御升级需求强劲驱动，中华电信旗下子公司中华资安（7765）股价近期翻倍飙升，强势突破 600 元新台币大关并创下历史新高。中华电信董事长简志诚对此表示，面对日益严峻的跨境网络威胁，区域整体资安防御能力与专业能量仍须持续提升，并明确强调「后量子密码（PQC）一定是越早导入越好」。'
      || char(10) || char(10)
      || '深度观察：为何电信与大型企业安全服务商都在反复强调「PQC 越早导入越好」？核心威胁在于密码学界高度警惕的「先窃取、后解密（Harvest Now, Decrypt Later, HNDL）」攻击模型——即便容错通用量子计算机尚未完全实用化，国家级或高阶攻击者今天就能截获并囤积采用 RSA/ECC 加密的长期高敏政务、金融与医疗通信流量，待未来量子算力突破后再一举解密。对于拥有庞大存量系统的政企机构而言，PQC 迁移绝非换一个 SSL 证书那么简单，而是涵盖密码资产清点（CBOM）、混合加密协议平滑过渡与密码敏捷性（Crypto-Agility）架构改造的数年期长尾工程，这正是头部资安服务商获得高估值溢价的底层逻辑。'
      || char(10) || char(10)
      || '讨论引导：面对「先窃取、后解密」的潜在量子威胁，你认为普通互联网企业和金融机构现在就应该启动后量子密码（PQC）资产盘点与混合加密试点，还是等 NIST 与主流 TLS/云厂商全面默认开启后再顺势跟随？'
      || char(10) || char(10)
      || '#后量子密码 #网络安全 #企业安全 #资安产业'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Yahoo股市: https://tw.stock.yahoo.com/news/%E5%B0%8F%E9%87%91%E9%9B%9E%E4%B8%AD%E8%8F%AF%E8%B3%87%E5%AE%89%E9%A3%862%E5%80%8D%E7%A0%B4600%E5%85%83%E5%A4%A7%E9%97%9C%EF%BC%81%E4%B8%AD%E8%8F%AF%E9%9B%BB%E4%BF%A1%E7%B0%A1%E5%BF%97%E8%AA%A0%EF%BC%9A%E5%8F%B0%E7%81%A3%E8%B3%87%E5%AE%89%E8%83%BD%E5%8A%9B%E8%83%BD%E9%87%8F%E9%82%84%E8%A6%81%E6%8F%90%E5%8D%87-042145887.html',
    'https://s.yimg.com/lo/mysterio/api/a9133b6e87e3146b614779f21ad5002772e75d17d62dff27ae60d04694b12ed5/lightyear_networkapi/resizefill_w1200%3Bquality_80%3Bformat_jpg/https%3A%2F%2Fd29szjachogqwa.cloudfront.net%2Fimages%2Fuser-uploaded%2Fs-85270535_0069.jpg',
    '["后量子密码","网络安全","企业安全","资安产业"]',
    0,
    0,
    '2026-12-23T02:09:00.000Z',
    '2026-12-23T02:09:00.000Z'
  ),
  (
    'trend_20261223_0200_nuvoton_pqc_bmc_security_chips',
    'official_trends',
    '数据中心信任根全面抗量子化！新唐推出支持 PQC 安全启动的 NPCM8mnx 系列 BMC 芯片，抢占服务器底层安全换代周期'
      || char(10) || char(10)
      || '据 MoneyDJ 理财网报道，随着英特尔（Intel）明确规划在 2030 年前于所有新平台全面导入后量子密码学（PQC），数据中心服务器底层硬件与固件安全迎来新一轮换代浪潮。芯片厂商新唐（Nuvoton）依托在服务器基板管理控制器（BMC）与安全 MCU 领域的深厚积累，正式拓展 PQC 应用并推出支持抗量子安全启动（Secure Boot）的 NPCM8mnx 系列方案，加速卡位云端基础设施硬件安全底座。'
      || char(10) || char(10)
      || '深度观察：在现代数据中心服务器架构中，BMC（Baseboard Management Controller）与平台固件韧性芯片（PFR）构成了比操作系统更底层的硬件信任根（Hardware Root of Trust）。服务器主机生命周期往往长达 5–8 年，如果现在出货的 AI 服务器芯片仍仅支持传统非对称签名验签，未来在固件 OTA 升级时就会面临无法通过硬件级抗量子校验的硬伤。将 ML-DSA/LMS 等后量子算法直接硬件加速化并固化进 BMC 与安全 MCU，既能避免纯软件验签拖慢服务器冷启动耗时，也能从芯片级筑牢供应链固件防篡改防线。'
      || char(10) || char(10)
      || '讨论引导：在 AI 数据中心算力集群规模呈指数级扩张的背景下，你认为服务器底层安全最容易被忽视、但一旦失守破坏力最大的薄弱环节是「BMC 固件与信任根安全」、「带外管理网络隔离」，还是「GPU/互联总线加密」？'
      || char(10) || char(10)
      || '#后量子密码 #硬件安全 #BMC芯片 #固件安全'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- MoneyDJ理財網: https://www.moneydj.com/kmdj/news/newsviewer.aspx?a=89419d36-0031-421e-8849-86bf72bfffb9',
    'https://www.moneydj.com/infoSvc/thumbnail.aspx?id=89419d36-0031-421e-8849-86bf72bfffb9',
    '["后量子密码","硬件安全","BMC芯片","固件安全"]',
    0,
    0,
    '2026-12-23T02:10:00.000Z',
    '2026-12-23T02:10:00.000Z'
  ),
  (
    'trend_20261223_0200_taiwan_puhong_fintech_security_stock_surge',
    'official_trends',
    '90 天暴涨 301%、市盈率破 50 倍再遭处置！金融资安股普鸿领衔 42 档注意股，后量子题材炒作暗藏高估值博弈'
      || char(10) || char(10)
      || '据 Newtalk 新闻报道，主攻金融资安与支付密码硬件加密设备的概念股普鸿（6590），在最近 90 个交易日内股价累计飙涨高达 301.25%，本益比（市盈率）突破 50 倍大关并再度触发交易所处置交易机制；与此同时，盘面多达 42 档个股被列入注意股名单，折射出资金在后量子金融加密升级预期下的高烈度博弈与短期情绪过热信号。'
      || char(10) || char(10)
      || '深度观察：银行核心支付清算系统与硬件安全模块（HSM）确实是后量子密码升级的刚性高壁垒赛道，客户黏性极强、替换周期稳健。但从技术商业化节奏看，金融级 HSM 固件与加密机改造需要经历漫长的央行/银行业合规认证、双轨并行压测与分批次机房割接，其营收与利润兑现必然是按年计的「慢变量」；而二级市场往往习惯在几个月内把未来三五年的预期一次性打满。当细分硬件软件服务商的估值被推升至 50 倍以上并频繁触发流动性处置限制时，基本面兑现速度能否追上估值透支，将成为检验真成长与题材炒作的试金石。'
      || char(10) || char(10)
      || '讨论引导：面对后量子加密、AI 安全这类长期逻辑扎实、但短期股价已被炒高至 50 倍以上市盈率的热门科技概念股，你更看重「订单与财报兑现节奏」还是「产业政策催化下的估值弹性」？'
      || char(10) || char(10)
      || '#金融资安 #科技股估值 #资本市场 #网络安全'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Newtalk新聞: https://newtalk.tw/news/view/2026-12-22/1078153',
    'https://s.newtalk.tw/album/album/1/6b29cbcaf32c9.png',
    '["金融资安","科技股估值","资本市场","网络安全"]',
    0,
    0,
    '2026-12-23T02:11:00.000Z',
    '2026-12-23T02:11:00.000Z'
  ),
  (
    'trend_20261223_0200_sony_life_sells_sony_hq_building_270b_yen',
    'official_trends',
    '套现 2700 亿日元对冲债市浮亏！索尼人寿拟出售索尼集团总部大楼「Sony City」，回租背后折射日本加息周期资产重配'
      || char(10) || char(10)
      || '据《日本经济新闻》报道，索尼金融集团旗下的索尼人寿（Sony Life）宣布已就出售位于东京品川的索尼集团总部大楼「Sony City」授予外部竞标方优先谈判权。该笔交易预计于 2027 年 2 至 3 月完成交割，有望为索尼人寿带来约 2700 亿日元的巨额转让收益，用以对冲日本利率上行所造成的超长期债券账面浮亏；出售完成后，索尼集团将继续以售后回租方式使用该总部大楼。'
      || char(10) || char(10)
      || '深度观察：这笔教科书级的「售后回租（Sale and Leaseback）」交易，精准映照出日本告别超低利率时代后大型险企面临的资产负债表压力测试。过去十余年，日本寿险机构持有大量低票息超长期国债，随着日本央行货币政策正常化、长端收益率攀升，存量债券账面估值承压；通过高位变现核心商业地产的隐藏含益（Unrealized Gains），不仅能迅速增厚资本充足率（ESR）与当期损益缓冲垫，也能将资金重新配置到更高收益率的新发行债券与成长性资产中。对科技巨头而言，轻资产化总部运营同样有助于提升资本回报率（ROE）。'
      || char(10) || char(10)
      || '讨论引导：在利率周期切换与资本效率优先的商业环境下，你如何看待索尼等大型科技与金融集团选择「卖掉自持地标总部再长期回租」的轻资产财务操作？'
      || char(10) || char(10)
      || '#索尼 #资产重组 #日本经济 #金融风控'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- 日本経済新聞: https://www.nikkei.com/article/DGXZQOUB227WE0S6A221C2000000/',
    'https://article-image-ix.nikkei.com/https%3A%2F%2Fimgix-proxy.n8s.jp%2FDSXZQO4073650022122026000000-1.jpg?auto=compress&bg=FFFF&crop=focalpoint&fit=crop&fm=jpg&h=630&w=1200&s=80658aaab9f61e5791e491b565aee2a0',
    '["索尼","资产重组","日本经济","金融风控"]',
    0,
    0,
    '2026-12-23T02:12:00.000Z',
    '2026-12-23T02:12:00.000Z'
  ),
  (
    'trend_20261223_0200_nz_cyber_staff_leave_cancelled_holiday_risk',
    'official_trends',
    '全球网络攻击高发期严阵以待！新西兰紧急取消部分网安人员圣诞休假，总理称当前攻击风险可控'
      || char(10) || char(10)
      || '据新西兰 1News 报道，在近期全球多地关键基础设施与公共部门频遭网络攻击的严峻背景下，新西兰部分政府与关键机构网络安全团队被紧急取消圣诞及南半球暑期休假，以维持全天候高戒备值守。新西兰总理卢克森（Christopher Luxon）公开表态称，政府对网络安全绝不会掉以轻心，当前整体攻击风险处于可控且良好管理的状态。'
      || char(10) || char(10)
      || '深度观察：欧美及南半球圣诞新年长假历来是勒索软件与国家级黑客组织的「黄金攻击窗口」——组织审批链路变慢、核心运维工程师休假、值班轮换人员对冷门遗留系统不熟，导致平均检测时间（MTTD）与平均响应时间（MTTR）在节假日往往大幅拉长。取消休假固然能解燃眉之急，但从安全运维工程（SecOps）的长期健康度看，过度依赖「人肉 7×24 熬夜值守」不仅极易引发安全团队职业倦怠与核心人才流失，更暴露了自动化响应能力的不足。构建具备自动隔离、SOAR 剧本编排与「节假日只读冻结变更窗」的自愈防御体系，才是降低人工值守压力的治本之策。'
      || char(10) || char(10)
      || '讨论引导：在你的研发或运维工作经历中，每逢春节、圣诞等长假前，团队通常会采取哪些最有效的「封网、值守轮班或自动化告警降噪」机制，既能守住系统安全又不让 On-call 工程师精疲力竭？'
      || char(10) || char(10)
      || '#网络安全 #安全运维 #应急响应 #节假日值守'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- 1News: https://www.1news.co.nz/2026/12/22/cyber-staffs-leave-cancelled-as-luxon-says-attack-risk-well-managed/',
    'https://tvnz-1-news-prod.cdn.arcpublishing.com/resizer/v2/cyber-attacks-what-people-can-do-to-protect-their-data-G3L44D2HVRC4FL4QR72B6YSN4Y.png?auth=36bb5c922f2cbbfae859bbd4f7420d220dc4a2e5ab66a4f96ace0126b7470dd3&quality=70&width=600&height=315&focal=0%2C0',
    '["网络安全","安全运维","应急响应","节假日值守"]',
    0,
    0,
    '2026-12-23T02:13:00.000Z',
    '2026-12-23T02:13:00.000Z'
  ),
  (
    'trend_20261223_0200_steam_winter_sale_4_free_games_holiday',
    'official_trends',
    '圣诞周喜加一！Steam 冬季特卖再添 4 款免费 PC 游戏，假期流量红利如何重塑 PC 游戏生态分发逻辑'
      || char(10) || char(10)
      || '据 PC Guide 报道，随着 2026 年圣诞周与 Steam 冬季特卖同步进入流量高峰，Steam 平台再度上新 4 款可免费下载游玩的 PC 游戏，涵盖四人合作潜行、多人在线（MMO）等多元细分品类。在大型促销叠加免费新作的双重拉动下，平台假期联机活跃度与社区讨论热度持续攀升。'
      || char(10) || char(10)
      || '深度观察：每逢 Steam 冬促，外界目光往往聚焦在 3A 大作的「史低折扣」，但「免费入库 + 多人合作联机」的组合实际上承担着最强的社交裂变引擎角色。四人合作潜行与轻量化 MMO 作品具备极低的尝试摩擦成本，只要好友列表里有一人开麦组队，就能在圣诞假期迅速拉动整个小圈子的同时在线人数（CCU）回流 Steam 客户端；而一旦用户打开客户端完成联机，Steam 商店首页的个性化特卖推荐与愿望单降价提醒便顺理成章地完成付费转化。这种「免费联机造场景、冬促算法做收割」的闭环，正是 Valve 长期稳居 PC 数字发行霸主地位的生态护城河。'
      || char(10) || char(10)
      || '讨论引导：今年 Steam 冬季特卖期间，你更倾向于趁史低补票购物车里躺了一年的 3A 单机大作，还是更喜欢和朋友一起下载几款免费的联机合作游戏打发假期时光？'
      || char(10) || char(10)
      || '#Steam #PC游戏 #冬季特卖 #游戏生态'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- PC Guide: https://www.pcguide.com/news/steam-adds-4-more-free-games-to-download-as-christmas-week-arrives-amid-the-winter-sale/',
    'https://www.pcguide.com/wp-content/uploads/2026/12/Steam-logo-with-Winter-Sale-2026-backdrop.jpg',
    '["Steam","PC游戏","冬季特卖","游戏生态"]',
    0,
    0,
    '2026-12-23T02:14:00.000Z',
    '2026-12-23T02:14:00.000Z'
  ),
  (
    'trend_20261223_0200_nanoparticle_tech_alzheimers_breakthrough',
    'official_trends',
    '精准穿越血脑屏障！新型纳米颗粒递送技术为逆转阿尔茨海默病带来新曙光，神经退行性疾病迎生物工程突破'
      || char(10) || char(10)
      || '据 The News International 报道，前沿科研团队近日在阿尔茨海默病治疗领域公布了一项新型纳米颗粒（Nanoparticle）靶向递送技术突破。该技术通过精密设计的纳米载体高效穿越血脑屏障，直接干预大脑内部的神经退行性病变机制，为延缓甚至逆转阿尔茨海默病引发的认知衰退开辟了全新的生物医学工程路径。'
      || char(10) || char(10)
      || '深度观察：在中枢神经系统（CNS）药物研发中，血脑屏障（BBB）就像一道极其严苛的「生物防火墙」，拦截了超过 98% 的小分子药物和几乎所有大分子蛋白药物，导致许多在体外细胞实验表现惊艳的疗法在体内折戟。纳米颗粒递送系统的真正突破在于「可编程的跨膜传输与病灶微环境响应释放」——通过表面配体修饰模拟内源性转运信号，把治疗载荷精准送达受损神经元区域，大幅提升有效脑内浓度并降低全身毒副作用。当然，从临床前突破走向大规模临床应用，纳米载体的长期生物降解安全性、批次放大生产一致性（CMC）与人体药代动力学验证仍是必须跨越的硬门槛。'
      || char(10) || char(10)
      || '讨论引导：近年来从基因编辑、mRNA 到靶向纳米颗粒递送，生物医学工程不断向阿尔茨海默病等疑难杂症发起总攻。你认为在老龄化加速的社会里，前沿生物医药技术最先能让人普通家庭切实感受到的改变会是什么？'
      || char(10) || char(10)
      || '#纳米技术 #阿尔茨海默病 #前沿医学 #生物工程'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- The News International: https://www.thenews.com.pk/latest/1427782-new-nanoparticle-technology-gives-hope-to-reverse-alzheimers-disease',
    'https://www.thenews.com.pk/assets/uploads/2026-12-15/1427782_030023_updates.jpg',
    '["纳米技术","阿尔茨海默病","前沿医学","生物工程"]',
    0,
    0,
    '2026-12-23T02:15:00.000Z',
    '2026-12-23T02:15:00.000Z'
  ),
  (
    'trend_20261223_0200_japan_mlit_accelerates_platform_screen_doors',
    'official_trends',
    'JR 马喰町站推落悲剧敲响警钟！日本国土交通省拟设专项协议会，加速全路网智能站台屏蔽门部署与成本分摊'
      || char(10) || char(10)
      || '据 TBS NEWS DIG 报道，针对日前东京 JR 马喰町站发生的乘客被推落轨道致死悲剧，日本国土交通省正式宣布，将联合各大铁路运营公司成立专项协议会，全面加速全国铁路站台屏蔽门（Platform Screen Doors）的普及进程，并重点协商老旧车站改造的技术标准与巨额建设成本分摊机制。'
      || char(10) || char(10)
      || '深度观察：日本虽然拥有全球最发达的都市圈轨道交通网，但既有线路站台屏蔽门普及率长期面临三大硬核工程瓶颈：一是同一站台常有不同编组、不同车门间距的跨线直通列车混跑，传统固定门位难以兼容；二是大量修建于上世纪的地下或高架站台承重结构老化，安装重型屏蔽门前必须耗时加固土木基座；三是单站动辄数亿日元的改造成本令私铁与地方线路望而却步。近年来，轻量化升降式绳索护栏、基于毫米波雷达与视觉识别的智能大开口屏蔽门（Smart Home Door）以及与车载信号无线联动（QR 码/无线同步开关）的新一代硬件方案，正成为破解老旧线网改造僵局的关键技术抓手。'
      || char(10) || char(10)
      || '讨论引导：在应对老旧地铁和火车站台安全隐患时，你觉得最务实的过渡方案是「优先推广轻量化智能升降/大开口屏蔽门降低改造成本」，还是「先在未装门站台全面部署 AI 视觉越界预警与列车紧急联锁制动」？'
      || char(10) || char(10)
      || '#轨道交通 #公共安全 #基础设施 #智能硬件'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- TBS NEWS DIG: https://newsdig.tbs.co.jp/articles/-/3174390',
    'https://newsdig.ismcdn.jp/mwimgs/1/1/1200w/img_1198cae023e850c7228ecdbf31db696d457155.jpg',
    '["轨道交通","公共安全","基础设施","智能硬件"]',
    0,
    0,
    '2026-12-23T02:16:00.000Z',
    '2026-12-23T02:16:00.000Z'
  ),
  (
    'trend_20261223_0200_china_steel_24yr_low_retail_rotation_to_ai',
    'official_trends',
    '中钢股价跌回 24 年前牵动 129 万股东！AI 算力虹吸全球资金，传统周期龙头深陷估值重构与散户换仓两难'
      || char(10) || char(10)
      || '据《工商时报》报道，曾被无数台湾散户视为「定存股」代表的传统制造业龙头中钢（China Steel）近期股价跌回 24 年前价位，牵动近 129 万名股东情绪，被市场达人形容宛如陷入漫长的「慢性病」。市场分析指出，在全球资本高度向 AI 算力、半导体与科技成长股集中的结构性分化下，传统钢铁等周期股正经历残酷的估值重构，而此时盲目割肉追高热门 AI 题材的散户，也极易在指数剧烈回调中遭遇双重打击。'
      || char(10) || char(10)
      || '深度观察：中钢 24 年股价轮回，本质上是「旧经济周期产能过剩」与「新经济 AI 资本开支虹吸」叠加后的资产重定价样本。当全球股市增量资金高度聚焦在少数高增长科技与算力龙头上时，缺乏高毛利技术壁垒与产能出清机制的传统重工业，即便拥有庞大的实体资产与股息历史，也会面临持续的估值折价与流动性边缘化。对个人投资者而言，最危险的误区往往不是买错一只传统股，而是在周期底部失去耐心割肉后，恰好在情绪狂热的高点追进高波动 AI 概念股——在产业范式剧烈切换期，理解「均值回归」与「结构性衰退」的边界比追逐热点更重要。'
      || char(10) || char(10)
      || '讨论引导：在 AI 与科技股吸走市场绝大多数注意力和流动性的当下，面对长期低迷的传统行业龙头股，你的资产配置策略会是「彻底转向科技成长赛道」，还是坚持保留一定比例的高股息防御与跨周期资产做平衡？'
      || char(10) || char(10)
      || '#资本市场 #AI热潮 #产业转型 #投资观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- 工商時報: https://www.ctee.com.tw/news/20261223700673-430201',
    'https://images.ctee.com.tw/newsphoto/2026-12-18/1024/A26AB2_PictureItem_Clipping_01_4.jpg',
    '["资本市场","AI热潮","产业转型","投资观察"]',
    0,
    0,
    '2026-12-23T02:17:00.000Z',
    '2026-12-23T02:17:00.000Z'
  ),
  (
    'trend_20261223_0200_hk_banks_year_end_high_yield_deposit_race',
    'official_trends',
    '跨年揽储大战升温！香港汇丰上调定存息兼推特选客 3.6 厘，长年期高息冲上 3.65 厘背后的流动性与数字获客暗战'
      || char(10) || char(10)
      || '据《香港 01》报道，临近年末跨年资金结算关键节点，香港银行业再度打响高息定期存款揽储战。传统发钞大行汇丰（HSBC）上调港元定存利率，并向特选客户推出 3.6 厘优惠利率，部分银行更将 3 年期定存利率推高至 3.65 厘新高，充分折射出高利率尾声阶段传统大行与数字银行围绕零售资金沉淀与优质客群展开的激烈争夺。'
      || char(10) || char(10)
      || '深度观察：香港银行在年底密集推出「特选客户定向高息」与「手机 App 新资金专属加息」，背后是利率周期与零售银行数字化运营的双重博弈。一方面，年末香港银行同业拆息（HIBOR）受季结与跨年流动性需求推动往往阶段性走高，银行有动力用短期高息锁定稳定存款以优化贷存比；另一方面，与过去无差别大水漫灌式加息不同，如今大行普遍依托大数据客户分层引擎，精准针对具备跨境理财、财富管理转化潜力的「特选新资金」给出差异化定价，用略高的利息支出换取极低的综合获客成本（CAC）与后续投资理财交叉销售空间。'
      || char(10) || char(10)
      || '讨论引导：在当前利率波动与权益市场震荡并存的环境下，如果有 3.6% 左右的稳健定期存款利率，你会选择把相当一部分流动资金锁定在中长期定存吃息，还是保持高流动性等待权益或科技资产的回调机会？'
      || char(10) || char(10)
      || '#金融科技 #香港银行 #利率走势 #个人理财'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- 香港01: https://www.hk01.com/%E8%B2%A1%E7%B6%93%E5%BF%AB%E8%A8%8A/60424594/%E5%AE%9A%E6%9C%9F%E5%AD%98%E6%AC%BE-%E6%BB%99%E8%B1%90%E5%8A%A0%E5%AE%9A%E5%AD%98%E6%81%AF%E5%85%BC%E6%8E%A8%E7%89%B9%E9%81%B8%E5%AE%A23-6%E5%8E%98%E5%84%AA%E6%83%A0-%E5%A4%A7%E8%B1%A13%E5%B9%B43-65%E5%8E%98%E7%A0%B4%E9%A0%82',
    'https://cdn.hk01.com/di/media/images/dw/20200420/328880999578603520.jpeg/gN_C6k2fdE5KWWh11U9UzO_huv0TRjeL-J-lNPifpTQ?v=w1280r16_9',
    '["金融科技","香港银行","利率走势","个人理财"]',
    0,
    0,
    '2026-12-23T02:18:00.000Z',
    '2026-12-23T02:18:00.000Z'
  ),
  (
    'trend_20261223_0200_netflix_black_rabbit_crime_thriller_streaming',
    'official_trends',
    '8 集限定剧反超经典长剧《黑钱胜地》！Netflix《Black Rabbit》口碑长尾发酵，流媒体全面转向「高密度短剧」策略'
      || char(10) || char(10)
      || '据 Collider 报道，Netflix 推出的 8 集限定犯罪惊悚剧《Black Rabbit》在上线后口碑与长尾播放表现持续走强，不仅凭借极高密度的剧情张力斩获艾美奖表演与导演提名，更被外媒评价在类型叙事完成度上超越了平台昔日王牌多季长剧《黑钱胜地（Ozark）》，成为流媒体「精品限定剧」路线的又一代表作。'
      || char(10) || char(10)
      || '深度观察：从动辄四季、数十小时的《Ozark》到 8 集一气呵成的《Black Rabbit》，背后反映的是流媒体平台内容投资回报模型（Content ROI）的深刻重构。在订阅用户增长趋缓、观众注意力被短视频高度碎片化的当下，多季长剧面临严峻的「跨季留存衰减」与演员续约片酬飙升风险，一旦中途烂尾或被砍更会反噬平台口碑；相反，6–8 集的电影级限定剧（Limited Series）能够把全部预算与顶级主创精力集中在极短篇幅内，大幅拉高「全剧完播率（Completion Rate）」与口碑冲奖概率，同时作为一个完整闭环的资产长期留在片库中持续贡献长尾播放。'
      || char(10) || char(10)
      || '讨论引导：在追剧时间越来越碎片化的今天，你更偏爱《Black Rabbit》这种 6–8 集节奏紧凑、结局完整的电影级限定短剧，还是依然怀念《黑钱胜地》《绝命毒师》那种横跨四季、深度铺陈人物弧光的长篇美剧？'
      || char(10) || char(10)
      || '#Netflix #流媒体 #内容生态 #影视观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Collider: https://collider.com/netflix-crime-thriller-beats-ozark-black-rabbit-series/',
    'https://static0.colliderimages.com/wordpress/wp-content/uploads/2026/03/black-rabbit-troy-kotsur.jpg?w=1600&h=900&fit=crop',
    '["Netflix","流媒体","内容生态","影视观察"]',
    0,
    0,
    '2026-12-23T02:19:00.000Z',
    '2026-12-23T02:19:00.000Z'
  ),
  (
    'trend_20261223_0200_us_severe_winter_storm_holiday_travel',
    'official_trends',
    '圣诞出行高峰遭遇强冬季风暴！全美航空枢纽与陆路干线承压，极端天气再考民航排班与气象预报系统韧性'
      || char(10) || char(10)
      || '据 BBC 报道，在圣诞节前夕全美出行客流达到年度峰值的关键窗口，一股强冬季风暴正席卷美国大片地区，带来大范围强降雨、暴雪与强风天气，直接冲击主要航空枢纽起降效率与跨州公路铁路运力。这场极端天气再次将民航机组排班系统、短临气象预报精度以及跨区域应急运力调度的抗压能力推向实战大考。'
      || char(10) || char(10)
      || '深度观察：大型假日叠加极端暴风雪，对民航运营而言是最典型的「级联故障（Cascading Failure）」场景——单个枢纽机场除冰延误 2 小时，就可能触发机组人员法定执勤时长超时、飞机周转错位，进而演变为跨区域大面积取消。过去几年北美航司曾多次因老旧排班调度系统崩溃而陷入数日瘫痪；如今，头部航司与空管部门正加速将 AI 气象大模型（如高分辨率集合预报）直接接入航班恢复优化引擎（Irregular Operations / IROPS Solver），在风暴登陆前 24–48 小时就主动执行「预防性削减与机组重排」，用可控的提前改签换取整个航网不发生雪崩式死锁。'
      || char(10) || char(10)
      || '讨论引导：如果在节假日出行高峰遇到暴风雪或台风等极端天气，你更希望航空公司「提前 24 小时果断主动取消并提供免费改签方案」，还是「尽量维持计划、到机场后视实时天气动态决定是否延误」？'
      || char(10) || char(10)
      || '#极端天气 #航空调度 #智慧出行 #气象预测'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- BBC: https://www.bbc.com/news/articles/crn88j3z3w00o',
    'https://ichef.bbci.co.uk/news/1024/branded_news/611b/live/91704330-fe48-11f1-8cef-45f1626873d5.jpg',
    '["极端天气","航空调度","智慧出行","气象预测"]',
    0,
    0,
    '2026-12-23T02:20:00.000Z',
    '2026-12-23T02:20:00.000Z'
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
  'trend_20261223_0200_apple_ios_27_3_1_zero_day_targeted_attack',
  'trend_20261223_0200_apple_japanese_siri_ai_homepod_apple_tv_4k',
  'trend_20261223_0200_anthropic_claude_opus_5_6_3d_video_gaming',
  'trend_20261223_0200_anthropic_ai_self_evolving_2027_plan',
  'trend_20261223_0200_anthropic_claude_pretraining_restriction_debate',
  'trend_20261223_0200_xqc_vibe_coding_indie_game_clone_backlash',
  'trend_20261223_0200_accton_us_export_control_limit_down_taiwan',
  'trend_20261223_0200_taiwan_export_control_urgency_technews',
  'trend_20261223_0200_chunghwa_security_stock_surges_600_ntd',
  'trend_20261223_0200_nuvoton_pqc_bmc_security_chips',
  'trend_20261223_0200_taiwan_puhong_fintech_security_stock_surge',
  'trend_20261223_0200_sony_life_sells_sony_hq_building_270b_yen',
  'trend_20261223_0200_nz_cyber_staff_leave_cancelled_holiday_risk',
  'trend_20261223_0200_steam_winter_sale_4_free_games_holiday',
  'trend_20261223_0200_nanoparticle_tech_alzheimers_breakthrough',
  'trend_20261223_0200_japan_mlit_accelerates_platform_screen_doors',
  'trend_20261223_0200_china_steel_24yr_low_retail_rotation_to_ai',
  'trend_20261223_0200_hk_banks_year_end_high_yield_deposit_race',
  'trend_20261223_0200_netflix_black_rabbit_crime_thriller_streaming',
  'trend_20261223_0200_us_severe_winter_storm_holiday_travel'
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
    'tt_20261223_0200_apple_ios_27_3_1_zero_day_targeted_attack',
    '2026-12-23:SG:apple-ios-27-3-1-zero-day-targeted-attack',
    'SG',
    'apple-ios-27-3-1-zero-day-targeted-attack',
    'apple',
    '苹果安全',
    '100+',
    100,
    96,
    '[{"title":"Update Your iPhone Now: iOS 27.3.1 Patches 3 Big Flaws","url":"https://www.pcmag.com/news/update-your-iphone-now-ios-2731-patches-3-big-flaws","source":"PCMag","snippet":"Apple releases urgent iOS 27.3.1 security update patching three high-severity flaws including a MobileBackup bug potentially exploited in sophisticated targeted attacks."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0200_apple_ios_27_3_1_zero_day_targeted_attack',
    '2026-12-23T02:01:00.000Z',
    '2026-12-23T02:01:00.000Z',
    '2026-12-23T02:01:00.000Z'
  ),
  (
    'tt_20261223_0200_apple_japanese_siri_ai_homepod_apple_tv_4k',
    '2026-12-23:JP:apple-japanese-siri-ai-homepod-apple-tv-4k',
    'JP',
    'apple-japanese-siri-ai-homepod-apple-tv-4k',
    'iphone アップデート',
    'SiriAI',
    '1000+',
    1000,
    94,
    '[{"title":"日本語Siri AI対応でHomePodとApple TV 4Kがどう変わる!? 便利になること・気をつけたいこと","url":"https://ascii.jp/elem/000/004/463/4463033/","source":"ASCII.jp","snippet":"Hands-on review of Japanese Siri AI (Beta) on HomePod mini 2 and 4th-gen Apple TV 4K highlights smoother multi-device interaction alongside child account limits and daily usage caps of 13-16 queries."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0200_apple_japanese_siri_ai_homepod_apple_tv_4k',
    '2026-12-23T02:02:00.000Z',
    '2026-12-23T02:02:00.000Z',
    '2026-12-23T02:02:00.000Z'
  ),
  (
    'tt_20261223_0200_anthropic_claude_opus_5_6_3d_video_gaming',
    '2026-12-23:JP:anthropic-claude-opus-5-6-3d-video-gaming',
    'JP',
    'anthropic-claude-opus-5-6-3d-video-gaming',
    'アンソロ ピック',
    'Anthropic',
    '100+',
    100,
    95,
    '[{"title":"Anthropic「Claude Opus 5.6」がすごい 3D映像やゲームが新次元に","url":"https://ascii.jp/elem/000/004/463/4463270/","source":"ASCII.jp","snippet":"Anthropic launches Claude Opus 5.6 and Claude Sonnet 5.6, showcasing major breakthroughs in real-time 3D scene construction, shader generation, and interactive game prototyping."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0200_anthropic_claude_opus_5_6_3d_video_gaming',
    '2026-12-23T02:03:00.000Z',
    '2026-12-23T02:03:00.000Z',
    '2026-12-23T02:03:00.000Z'
  ),
  (
    'tt_20261223_0200_anthropic_ai_self_evolving_2027_plan',
    '2026-12-23:JP:anthropic-ai-self-evolving-2027-plan',
    'JP',
    'anthropic-ai-self-evolving-2027-plan',
    'アンソロ ピック',
    'Anthropic',
    '100+',
    100,
    96,
    '[{"title":"AIが「自ら進化」、開発で人間不要に 2027年夏にアンソロピック計画","url":"https://www.nikkei.com/article/DGXZQOGN22CNC0S6A221C2000000/","source":"日本経済新聞","snippet":"Nikkei cites FT reporting that Anthropic''s internal roadmap anticipates AI self-improvement capabilities as early as summer 2027 under human oversight, raising safety guardrail concerns."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0200_anthropic_ai_self_evolving_2027_plan',
    '2026-12-23T02:04:00.000Z',
    '2026-12-23T02:04:00.000Z',
    '2026-12-23T02:04:00.000Z'
  ),
  (
    'tt_20261223_0200_anthropic_claude_pretraining_restriction_debate',
    '2026-12-23:KR:anthropic-claude-pretraining-restriction-debate',
    'KR',
    'anthropic-claude-pretraining-restriction-debate',
    '앤 트로픽',
    'Anthropic',
    '500+',
    500,
    94,
    '[{"title":"Claude의 사전학습 연구 제한, Anthropic은 사다리를 걷어차고 있나","url":"https://news.hada.io/article/anthropic-kicking-away-the-ladder","source":"GeekNews","snippet":"Korean developer community GeekNews debates Anthropic''s restrictions on using Claude for pretraining research, questioning whether frontier labs are kicking away the ladder for smaller teams."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0200_anthropic_claude_pretraining_restriction_debate',
    '2026-12-23T02:05:00.000Z',
    '2026-12-23T02:05:00.000Z',
    '2026-12-23T02:05:00.000Z'
  ),
  (
    'tt_20261223_0200_xqc_vibe_coding_indie_game_clone_backlash',
    '2026-12-23:NL:xqc-vibe-coding-indie-game-clone-backlash',
    'NL',
    'xqc-vibe-coding-indie-game-clone-backlash',
    'twitch',
    'VibeCoding',
    '100+',
    100,
    93,
    '[{"title":"xQc streams himself cloning someone else''s game with AI, demonstrating why some indies no longer release demos","url":"https://www.pcgamer.com/software/ai/xqc-streams-himself-cloning-someone-elses-game-with-ai-demonstrating-why-some-indies-no-longer-release-demos/","source":"PC Gamer","snippet":"Top Twitch streamer xQc livestreams using AI Vibe Coding to clone an indie developer''s demo, sparking backlash and illustrating why indie studios hesitate to publish free demos."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0200_xqc_vibe_coding_indie_game_clone_backlash',
    '2026-12-23T02:06:00.000Z',
    '2026-12-23T02:06:00.000Z',
    '2026-12-23T02:06:00.000Z'
  ),
  (
    'tt_20261223_0200_accton_us_export_control_limit_down_taiwan',
    '2026-12-23:TW:accton-us-export-control-limit-down-taiwan',
    'TW',
    'accton-us-export-control-limit-down-taiwan',
    '智邦',
    '智邦科技',
    '1000+',
    1000,
    95,
    '[{"title":"智邦連2天觸跌停！美晶片管制利空未解 中環砸3億抄底現套","url":"https://finance.ettoday.net/news/3293308","source":"ETtoday財經雲","snippet":"AI data center switch maker Accton hits limit-down for a second straight session amid US export control entity list controversy while clarifying operations remain unaffected."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0200_accton_us_export_control_limit_down_taiwan',
    '2026-12-23T02:07:00.000Z',
    '2026-12-23T02:07:00.000Z',
    '2026-12-23T02:07:00.000Z'
  ),
  (
    'tt_20261223_0200_taiwan_export_control_urgency_technews',
    '2026-12-23:TW:taiwan-export-control-urgency-technews',
    'TW',
    'taiwan-export-control-urgency-technews',
    '智邦',
    '芯片管制',
    '1000+',
    1000,
    95,
    '[{"title":"從美國商務部長的國會證詞，說明台灣應做好出口管制的迫切性","url":"https://finance.technews.tw/2026/12/22/us-commerce-secretary-testimony-taiwan-export-controls-urgency/","source":"TechNews 科技新報","snippet":"Following scrutiny over NVIDIA and Singapore-based Megaspeed chip transfers, US BIS introduces rules addressing remote access to advanced semiconductors, raising cloud KYC and supply chain compliance stakes."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0200_taiwan_export_control_urgency_technews',
    '2026-12-23T02:08:00.000Z',
    '2026-12-23T02:08:00.000Z',
    '2026-12-23T02:08:00.000Z'
  ),
  (
    'tt_20261223_0200_chunghwa_security_stock_surges_600_ntd',
    '2026-12-23:TW:chunghwa-security-stock-surges-600-ntd',
    'TW',
    'chunghwa-security-stock-surges-600-ntd',
    '中華資安',
    '后量子密码',
    '500+',
    500,
    93,
    '[{"title":"小金雞中華資安飆2倍破600元大關！中華電信簡志誠：台灣資安能力能量還要提升","url":"https://tw.stock.yahoo.com/news/%E5%B0%8F%E9%87%91%E9%9B%9E%E4%B8%AD%E8%8F%AF%E8%B3%87%E5%AE%89%E9%A3%862%E5%80%8D%E7%A0%B4600%E5%85%83%E5%A4%A7%E9%97%9C%EF%BC%81%E4%B8%AD%E8%8F%AF%E9%9B%BB%E4%BF%A1%E7%B0%A1%E5%BF%97%E8%AA%A0%EF%BC%9A%E5%8F%B0%E7%81%A3%E8%B3%87%E5%AE%89%E8%83%BD%E5%8A%9B%E8%83%BD%E9%87%8F%E9%82%84%E8%A6%81%E6%8F%90%E5%8D%87-042145887.html","source":"Yahoo股市","snippet":"Chunghwa Telecom subsidiary CHT Security doubles past NT$600 on PQC and enterprise cybersecurity demand as chairman emphasizes early PQC adoption."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0200_chunghwa_security_stock_surges_600_ntd',
    '2026-12-23T02:09:00.000Z',
    '2026-12-23T02:09:00.000Z',
    '2026-12-23T02:09:00.000Z'
  ),
  (
    'tt_20261223_0200_nuvoton_pqc_bmc_security_chips',
    '2026-12-23:TW:nuvoton-pqc-bmc-security-chips',
    'TW',
    'nuvoton-pqc-bmc-security-chips',
    '新唐',
    '后量子密码',
    '100+',
    100,
    93,
    '[{"title":"資安升級，新唐拓PQC應用","url":"https://www.moneydj.com/kmdj/news/newsviewer.aspx?a=89419d36-0031-421e-8849-86bf72bfffb9","source":"MoneyDJ理財網","snippet":"As Intel targets platform-wide PQC adoption by 2030, Nuvoton expands post-quantum hardware security with its NPCM8mnx BMC series supporting PQC Secure Boot."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0200_nuvoton_pqc_bmc_security_chips',
    '2026-12-23T02:10:00.000Z',
    '2026-12-23T02:10:00.000Z',
    '2026-12-23T02:10:00.000Z'
  ),
  (
    'tt_20261223_0200_taiwan_puhong_fintech_security_stock_surge',
    '2026-12-23:TW:taiwan-puhong-fintech-security-stock-surge',
    'TW',
    'taiwan-puhong-fintech-security-stock-surge',
    '浩鼎',
    '金融资安',
    '100+',
    100,
    90,
    '[{"title":"90天股價飆漲301%！普鴻本益比逾50倍再遭處置 42檔注意股一次看","url":"https://newtalk.tw/news/view/2026-12-22/1078153","source":"Newtalk新聞","snippet":"Fintech security and payment cryptography firm Puhong surges 301.25% in 90 trading days with a P/E above 50x, triggering trading disposition curbs amid heightened thematic speculation."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0200_taiwan_puhong_fintech_security_stock_surge',
    '2026-12-23T02:11:00.000Z',
    '2026-12-23T02:11:00.000Z',
    '2026-12-23T02:11:00.000Z'
  ),
  (
    'tt_20261223_0200_sony_life_sells_sony_hq_building_270b_yen',
    '2026-12-23:JP:sony-life-sells-sony-hq-building-270b-yen',
    'JP',
    'sony-life-sells-sony-hq-building-270b-yen',
    'ソニーフィナンシャルグループ 株価',
    '索尼',
    '100+',
    100,
    92,
    '[{"title":"ソニー生命がソニーG本社ビル売却へ 譲渡益2700億円、優先交渉権付与","url":"https://www.nikkei.com/article/DGXZQOUB227WE0S6A221C2000000/","source":"日本経済新聞","snippet":"Sony Life grants preferential negotiation rights to sell Sony Group''s Sony City headquarters for an estimated 270 billion yen gain to offset bond valuation losses as Sony continues leasing the building."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0200_sony_life_sells_sony_hq_building_270b_yen',
    '2026-12-23T02:12:00.000Z',
    '2026-12-23T02:12:00.000Z',
    '2026-12-23T02:12:00.000Z'
  ),
  (
    'tt_20261223_0200_nz_cyber_staff_leave_cancelled_holiday_risk',
    '2026-12-23:NZ:nz-cyber-staff-leave-cancelled-holiday-risk',
    'NZ',
    'nz-cyber-staff-leave-cancelled-holiday-risk',
    'nz cyber security luxon',
    '网络安全',
    '500+',
    500,
    92,
    '[{"title":"Cyber staff''s leave cancelled as Luxon says attack risk well managed","url":"https://www.1news.co.nz/2026/12/22/cyber-staffs-leave-cancelled-as-luxon-says-attack-risk-well-managed/","source":"1News","snippet":"New Zealand cancels holiday leave for some government and critical agency cyber staff amid heightened global cyberattack activity while PM Christopher Luxon says attack risk remains well managed."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0200_nz_cyber_staff_leave_cancelled_holiday_risk',
    '2026-12-23T02:13:00.000Z',
    '2026-12-23T02:13:00.000Z',
    '2026-12-23T02:13:00.000Z'
  ),
  (
    'tt_20261223_0200_steam_winter_sale_4_free_games_holiday',
    '2026-12-23:PH:steam-winter-sale-4-free-games-holiday',
    'PH',
    'steam-winter-sale-4-free-games-holiday',
    'december 2026 holidays',
    'Steam',
    '100+',
    100,
    89,
    '[{"title":"Steam adds 4 more free games to download as Christmas week arrives amid the Winter Sale","url":"https://www.pcguide.com/news/steam-adds-4-more-free-games-to-download-as-christmas-week-arrives-amid-the-winter-sale/","source":"PC Guide","snippet":"Steam adds four more free-to-download PC games including co-op stealth and MMO titles during Christmas week and the 2026 Winter Sale."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0200_steam_winter_sale_4_free_games_holiday',
    '2026-12-23T02:14:00.000Z',
    '2026-12-23T02:14:00.000Z',
    '2026-12-23T02:14:00.000Z'
  ),
  (
    'tt_20261223_0200_nanoparticle_tech_alzheimers_breakthrough',
    '2026-12-23:AU:nanoparticle-tech-alzheimers-breakthrough',
    'AU',
    'nanoparticle-tech-alzheimers-breakthrough',
    'sciencedaily',
    '纳米技术',
    '200+',
    200,
    92,
    '[{"title":"New nanoparticle technology gives hope to reverse Alzheimer''s disease","url":"https://www.thenews.com.pk/latest/1427782-new-nanoparticle-technology-gives-hope-to-reverse-alzheimers-disease","source":"The News International","snippet":"Researchers unveil a nanoparticle delivery technology designed to cross the blood-brain barrier and intervene in Alzheimer''s disease pathology, offering a new bioengineering avenue."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0200_nanoparticle_tech_alzheimers_breakthrough',
    '2026-12-23T02:15:00.000Z',
    '2026-12-23T02:15:00.000Z',
    '2026-12-23T02:15:00.000Z'
  ),
  (
    'tt_20261223_0200_japan_mlit_accelerates_platform_screen_doors',
    '2026-12-23:JP:japan-mlit-accelerates-platform-screen-doors',
    'JP',
    'japan-mlit-accelerates-platform-screen-doors',
    '馬喰町駅',
    '轨道交通',
    '500+',
    500,
    91,
    '[{"title":"ホームドア設置加速で鉄道会社との協議会設置へ JR馬喰町駅の突き落とし事件を受け 国土交通省","url":"https://newsdig.tbs.co.jp/articles/-/3174390","source":"TBS NEWS DIG","snippet":"Following the fatal platform pushing incident at Tokyo''s JR Bakurocho Station, Japan''s MLIT announces a joint council with rail operators to accelerate platform screen door deployment and cost sharing."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0200_japan_mlit_accelerates_platform_screen_doors',
    '2026-12-23T02:16:00.000Z',
    '2026-12-23T02:16:00.000Z',
    '2026-12-23T02:16:00.000Z'
  ),
  (
    'tt_20261223_0200_china_steel_24yr_low_retail_rotation_to_ai',
    '2026-12-23:TW:china-steel-24yr-low-retail-rotation-to-ai',
    'TW',
    'china-steel-24yr-low-retail-rotation-to-ai',
    '中國鋼鐵',
    '资本市场',
    '200+',
    200,
    90,
    '[{"title":"中鋼股價跌回24年前！達人形容129萬人得「慢性病」","url":"https://www.ctee.com.tw/news/20261223700673-430201","source":"工商時報","snippet":"China Steel shares slide back to 24-year lows affecting 1.29 million shareholders as capital concentrates in AI and semiconductors, highlighting valuation resets and retail rotation risks."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0200_china_steel_24yr_low_retail_rotation_to_ai',
    '2026-12-23T02:17:00.000Z',
    '2026-12-23T02:17:00.000Z',
    '2026-12-23T02:17:00.000Z'
  ),
  (
    'tt_20261223_0200_hk_banks_year_end_high_yield_deposit_race',
    '2026-12-23:HK:hk-banks-year-end-high-yield-deposit-race',
    'HK',
    'hk-banks-year-end-high-yield-deposit-race',
    '定期存款',
    '金融科技',
    '200+',
    200,
    89,
    '[{"title":"定期存款｜滙豐加定存息兼推特選客3.6厘優惠 大象3年3.65厘破頂","url":"https://www.hk01.com/%E8%B2%A1%E7%B6%93%E5%BF%AB%E8%A8%8A/60424594/%E5%AE%9A%E6%9C%9F%E5%AD%98%E6%AC%BE-%E6%BB%99%E8%B1%90%E5%8A%A0%E5%AE%9A%E5%AD%98%E6%81%AF%E5%85%BC%E6%8E%A8%E7%89%B9%E9%81%B8%E5%AE%A23-6%E5%8E%98%E5%84%AA%E6%83%A0-%E5%A4%A7%E8%B1%A13%E5%B9%B43-65%E5%8E%98%E7%A0%B4%E9%A0%82","source":"香港01","snippet":"Ahead of year-end liquidity settlement, HSBC raises HKD time deposit rates with a 3.6% select-customer offer while long-term rates hit 3.65% amid intense retail deposit competition."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0200_hk_banks_year_end_high_yield_deposit_race',
    '2026-12-23T02:18:00.000Z',
    '2026-12-23T02:18:00.000Z',
    '2026-12-23T02:18:00.000Z'
  ),
  (
    'tt_20261223_0200_netflix_black_rabbit_crime_thriller_streaming',
    '2026-12-23:IT:netflix-black-rabbit-crime-thriller-streaming',
    'IT',
    'netflix-black-rabbit-crime-thriller-streaming',
    'ozark',
    'Netflix',
    '200+',
    200,
    89,
    '[{"title":"Netflix''s 8-Episode Crime Thriller Beats Ozark at Its Own Game","url":"https://collider.com/netflix-crime-thriller-beats-ozark-black-rabbit-series/","source":"Collider","snippet":"Netflix''s eight-episode limited crime thriller Black Rabbit earns Emmy acting and directing nominations and sustained viewership, signaling streaming''s pivot toward tighter limited series."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0200_netflix_black_rabbit_crime_thriller_streaming',
    '2026-12-23T02:19:00.000Z',
    '2026-12-23T02:19:00.000Z',
    '2026-12-23T02:19:00.000Z'
  ),
  (
    'tt_20261223_0200_us_severe_winter_storm_holiday_travel',
    '2026-12-23:CA:us-severe-winter-storm-holiday-travel',
    'CA',
    'us-severe-winter-storm-holiday-travel',
    'weather tomorrow',
    '极端天气',
    '20000+',
    20000,
    93,
    '[{"title":"Severe weather threatens busy US holiday travel","url":"https://www.bbc.com/news/articles/crn88j3z3w00o","source":"BBC","snippet":"A major winter storm bringing heavy snow and rain hits wide swaths of the US ahead of peak Christmas travel, testing airline scheduling systems and weather forecasting resilience."}]',
    'Google Trends RSS',
    'published',
    'trend_20261223_0200_us_severe_winter_storm_holiday_travel',
    '2026-12-23T02:20:00.000Z',
    '2026-12-23T02:20:00.000Z',
    '2026-12-23T02:20:00.000Z'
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
