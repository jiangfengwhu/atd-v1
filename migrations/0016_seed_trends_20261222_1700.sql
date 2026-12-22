-- Idempotent seed migration for 2026-12-22 17:00 batch of 20 AI-polished Chinese trend posts
-- Authored by official_trends, synced with post_tags, trend_topics, topic_stats, and users.posts_count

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
    'trend_20261222_1700_us_ai_chip_export_bill',
    'official_trends',
    '美众议院 331-0 全票通过新一轮 AI 芯片出口管制法案，英伟达盘前跳水、ASML 警告恐适得其反'
      || char(10) || char(10)
      || '美国众议院以 331 票赞成、0 票反对的压倒性票数通过新一轮收紧 AI 芯片出口管制的法案，并正式提交总统签署。消息迅速冲击全球半导体产业链，英伟达、AMD、博通盘前普跌，台指期与纳指期货同步承压。光刻机巨头 ASML 公开警告称，新法案可能进一步限制其对中国存量设备提供维护与备件服务，不仅会加剧全球芯片产能与供应紧张，还可能倒逼中国本土替代方案加速成熟。'
      || char(10) || char(10)
      || '深度观察：此次管制焦点已从单一高端 GPU 禁售延伸至上游光刻设备维护与合规审查，意味着全球算力硬件供应链的地缘割裂正在向设备全生命周期渗透。对于跨国半导体与云厂商而言，硬件采购成本、交付周期与区域合规风险都将显著抬升，而端侧推理优化与异构算力适配的重要性也会进一步放大。'
      || char(10) || char(10)
      || '讨论引导：面对不断收紧的算力芯片出口与设备维护限制，你认为全球 AI 基础设施会加速走向多架构分化吗？对开发者日常选型与部署又会带来哪些长期影响？'
      || char(10) || char(10)
      || '#半导体 #AI芯片 #英伟达 #ASML'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- CNBC: https://www.cnbc.com/2026/12/22/asml-us-export-chip-rules-match-act-china.html'
      || char(10)
      || '- Yahoo股市: https://tw.stock.yahoo.com/news/%E5%B7%9D%E6%99%AE%E9%82%84%E6%B2%92%E7%B0%BD%E5%AD%97-%E6%99%B6%E7%89%87%E8%82%A1%E5%85%88%E5%80%92-%E7%89%87-%E8%BC%9D%E9%81%94%E7%9B%A4%E5%89%8D%E8%B7%8C%E9%80%BE4-asml%E8%AD%A6%E5%91%8A%E6%81%90%E9%81%A9%E5%BE%97%E5%85%B6%E5%8F%8D-141319515.html'
      || char(10)
      || '- UDN: https://udn.com/news/story/6809/9956569',
    'https://image.cnbcfm.com/api/v1/image/107424722-17176127832024-06-05t103157z_1642672601_rc2v48ab8fg0_rtrmadp_0_taiwan-computex.jpeg?v=1719332827&w=1920&h=1080',
    '["半导体","AI芯片","英伟达","ASML"]',
    0,
    0,
    '2026-12-22T17:01:00.000Z',
    '2026-12-22T17:01:00.000Z'
  ),
  (
    'trend_20261222_1700_nvidia_200m_chip_heist',
    'official_trends',
    '价值 2 亿美元英伟达芯片货运劫案细节曝光：嫌疑人企图甩开安保车队，AI 算力物流成犯罪新靶点'
      || char(10) || char(10)
      || '一起涉及价值高达 2 亿美元英伟达高端 AI 芯片的货运未遂劫案近日披露更多执法细节。涉案司机受雇将满载高端 GPU 的重型卡车从加州卡森仓库运往内华达州里诺，运输途中两名嫌疑人试图甩开尾随护卫的安保车队实施窃取，最终在警方协同拦截下未能得逞。美联社等媒体指出，高单价、易转手的算力芯片正成为有组织货运犯罪的新目标。'
      || char(10) || char(10)
      || '深度观察：过去行业谈论 AI 安全大多聚焦于模型权重泄露与云端入侵，但单车货值数亿美元的 GPU 运输已经堪比运钞车级别。这起案件暴露出算力供应链在物理交付、承运商背景审查、在途遥测与硬件级激活锁定等方面的明显短板，未来高端芯片出厂溯源与防盗锁机制或许会成为数据中心采购标配。'
      || char(10) || char(10)
      || '讨论引导：随着高端算力芯片单价飙升，你认为硬件厂商是否应该在 GPU 固件层引入类似手机的远程锁定与防盗激活验证机制？'
      || char(10) || char(10)
      || '#AI供应链 #英伟达 #硬件安全 #算力基建'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- East Bay Times: https://www.eastbaytimes.com/2026/12/22/2-men-in-thwarted-200-million-nvidia-heist-tried-to-foil-tailing-security-detail-authorities-say/'
      || char(10)
      || '- San Bernardino Sun: https://www.sbsun.com/2026/12/18/feds-says-2-suspects-in-case-of-200-million-of-stolen-nvidia-chips-are-illegally-in-the-u-s/'
      || char(10)
      || '- AP News: https://apnews.com/article/cargo-theft-california-nvidia-chips-trucks-0d60556fcfed530db41f08f87ab1cc41',
    'https://www.eastbaytimes.com/wp-content/uploads/2026/12/SBS-L-CHIPS-1222-ASP-02.jpg?w=2000&h=1332',
    '["AI供应链","英伟达","硬件安全","算力基建"]',
    0,
    0,
    '2026-12-22T17:02:00.000Z',
    '2026-12-22T17:02:00.000Z'
  ),
  (
    'trend_20261222_1700_artex_agentic_ai_defense',
    'official_trends',
    '开源诊断工具 ARTEX 被改造成自动化攻击武器：微软与 Unit 42 联合发布智能体防御方案'
      || char(10) || char(10)
      || '原本面向网络诊断与故障修复的开源 AI 工具 ARTEX，近期被全球多支黑客组织改造成自动化渗透武器，引发安全行业高度警觉。Palo Alto Networks 旗下 Unit 42 与微软安全团队同日发布深度技术报告，系统拆解了智能体攻击框架（AOF）如何利用自主规划能力，将信息侦察、漏洞利用到内网横向移动的周期大幅压缩，并提出以 AI 驱动的自动化检测与响应体系来对抗机器速度的网络入侵。'
      || char(10) || char(10)
      || '深度观察：开源运维与安全测试工具天然具备「双刃剑」属性，而当它们与 Agentic AI 的自主闭环执行结合后，攻防双方的响应时间差被彻底改写。传统依赖人工工单和静态规则的安全运营中心（SOC）已难以跟上秒级演进的自动化攻击，防御侧必须同步引入可控权限隔离与智能体协同处置能力。'
      || char(10) || char(10)
      || '讨论引导：面对「AI 攻、AI 防」加速成为常态，你的团队目前在生产环境中对开源 Agent 工具的权限边界与沙箱审计做了哪些防护措施？'
      || char(10) || char(10)
      || '#网络安全 #AI安全 #AgenticAI #开源安全'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Unit 42: https://unit42.paloaltonetworks.com/defense-against-agentic-offensive-frameworks/'
      || char(10)
      || '- Microsoft Security Blog: https://www.microsoft.com/en-us/security/blog/2026/12/21/meeting-the-pace-of-ai-powered-attacks-new-agentic-defenses-against-artex/'
      || char(10)
      || '- WSJ: https://www.wsj.com/tech/cybersecurity/how-artex-became-the-open-source-weapon-for-global-hackers-543613fc',
    'https://unit42.paloaltonetworks.com/wp-content/uploads/2026/12/03_Opinion_Category_1505x922-2.jpg',
    '["网络安全","AI安全","AgenticAI","开源安全"]',
    0,
    0,
    '2026-12-22T17:03:00.000Z',
    '2026-12-22T17:03:00.000Z'
  ),
  (
    'trend_20261222_1700_xbox_live_global_outage',
    'official_trends',
    'Xbox Live 爆发全球大规模故障：海量玩家无法登录游戏，强在线鉴权机制再遭质疑'
      || char(10) || char(10)
      || '12 月 22 日，微软 Xbox Live 服务出现全球范围大规模宕机，覆盖主机、PC 与移动端，导致大量玩家无法登录账号并启动绝大多数已购游戏。监测平台 Downdetector 仅在美国区的峰值故障报告就超过 3600 起。微软官方确认修复耗时超出预期，事件迅速引爆游戏社区对强在线鉴权与数字版游戏离线可用性的激烈争论。'
      || char(10) || char(10)
      || '深度观察：从云架构视角看，登录与数字版权校验（DRM）一旦成为强依赖单点，哪怕单机游戏也会在认证服务波动时整体不可用。高可用系统设计除了追求云端多活与快速回滚外，更应在客户端提供优雅的离线凭证宽限期与降级模式，避免把云端故障直接传导为用户本地的「完全锁死」。'
      || char(10) || char(10)
      || '讨论引导：经历过多次平台级鉴权宕机后，你认为数字内容平台应该如何平衡防盗版校验与本地离线容灾体验？'
      || char(10) || char(10)
      || '#Xbox #云服务运维 #高可用架构 #主机游戏'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- The Verge: https://www.theverge.com/games/1060896/xbox-live-down-outage-sign-in-issues'
      || char(10)
      || '- VICE: https://www.vice.com/en/article/is-the-xbox-network-down-december-22-202/'
      || char(10)
      || '- Pure Xbox: https://www.purexbox.com/guides/if-your-xbox-games-dont-work-offline-theres-a-way-to-change-that-in-the-future',
    'https://platform.theverge.com/wp-content/uploads/sites/2/2026/11/STK048_XBOX_3_C.jpg?quality=90&strip=all&crop=0%2C10.728364100735%2C100%2C78.54327179853&w=1200',
    '["Xbox","云服务运维","高可用架构","主机游戏"]',
    0,
    0,
    '2026-12-22T17:04:00.000Z',
    '2026-12-22T17:04:00.000Z'
  ),
  (
    'trend_20261222_1700_ftc_sues_roblox_safety',
    'official_trends',
    'FTC 联合两州正式起诉 Roblox 及 CEO：指控儿童安全承诺沦为空谈，UGC 平台合规警钟拉响'
      || char(10) || char(10)
      || '美国联邦贸易委员会（FTC）联合宾夕法尼亚州与犹他州正式对游戏创作平台 Roblox 及其 CEO 提起诉讼，指控该公司在未成年人安全保护与隐私合规问题上向家长做出「空头承诺」，为了商业营收增长而忽视儿童安全防线。作为全球规模最大的 UGC 游戏与社交生态之一，Roblox 的内容审核机制与年龄验证系统正面临前所未有的监管追责。'
      || char(10) || char(10)
      || '深度观察：开放式 UGC 平台的增长飞轮建立在极低的创作与社交门槛之上，但当海量用户是未成年人时，事后举报与宽松的年龄自报机制已无法满足全球监管底线。此次将平台高管一并纳入追责范围，意味着信任与安全（Trust & Safety）工程、隐私最小化采集以及可验证的年龄分层保护，已从合规附加项升级为产品生死线。'
      || char(10) || char(10)
      || '讨论引导：在保护未成年人与避免过度收集用户生物/身份信息之间，你认为社交与 UGC 平台最可行的年龄验证技术方案是什么？'
      || char(10) || char(10)
      || '#Roblox #合规与隐私 #内容安全 #游戏平台'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- BBC: https://www.bbc.com/news/articles/c6zxxg4n80wvo'
      || char(10)
      || '- NBC News: https://www.nbcnews.com/tech/tech-news/ftc-suing-roblox-misleading-parents-child-safety-rcna615876'
      || char(10)
      || '- The Canberra Times: https://www.canberratimes.com.au/story/9413141/roblox-sued-over-child-safety-and-privacy/',
    'https://ichef.bbci.co.uk/news/1024/branded_news/ceb1/live/a9362ce0-fdf9-11f1-9c21-952c94c219bc.jpg',
    '["Roblox","合规与隐私","内容安全","游戏平台"]',
    0,
    0,
    '2026-12-22T17:05:00.000Z',
    '2026-12-22T17:05:00.000Z'
  ),
  (
    'trend_20261222_1700_zelda_movie_first_trailer',
    'official_trends',
    '《塞尔达传说》真人电影首支预告正式发布：视觉基调致敬《旷野之息》，加侬多夫选角揭晓'
      || char(10) || char(10)
      || '任天堂通过专场直面会正式发布《塞尔达传说》真人电影首支预告片，并同步确认由 Uli Latukefu 出演经典反派加侬多夫。预告片在镜头语言、自然光影与广袤开放世界氛围上明显致敬《旷野之息》，发布后迅速在欧美与亚太游戏社区刷屏，成为任天堂继《超级马力欧兄弟大电影》之后推进跨媒体 IP 战略的又一关键落子。'
      || char(10) || char(10)
      || '深度观察：相比高度风格化的动画改编，真人化改编对游戏美术资产、角色还原度与叙事留白提出了更高难度——尤其《塞尔达传说》系列历来以「沉默主角」和探索驱动见长。任天堂选择以《旷野之息》的美学共识作为最大公约数，既能稳住核心老玩家预期，也降低了院线大众观众的认知门槛。'
      || char(10) || char(10)
      || '讨论引导：看完首支预告后，你对真人版海拉鲁世界的还原度打几分？你更期待电影忠实还原游戏名场面，还是讲一个全新的原创冒险故事？'
      || char(10) || char(10)
      || '#任天堂 #塞尔达传说 #游戏IP #影视改编'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- The Guardian: https://www.theguardian.com/games/2026/dec/22/first-trailer-for-the-legend-of-zelda-movie-released'
      || char(10)
      || '- Nintendo Life: https://www.nintendolife.com/news/2026/12/watch-the-legend-of-zelda-movie-direct-live'
      || char(10)
      || '- Kotaku: https://kotaku.com/the-legend-of-zelda-movie-trailer-sure-is-leaning-on-breath-of-the-wild-2001012171',
    'https://images.nintendolife.com/94e1d878734c7/1280x720.jpg',
    '["任天堂","塞尔达传说","游戏IP","影视改编"]',
    0,
    0,
    '2026-12-22T17:06:00.000Z',
    '2026-12-22T17:06:00.000Z'
  ),
  (
    'trend_20261222_1700_galaxy_s27_ultra_camera',
    'official_trends',
    '三星 Galaxy S27 Ultra 影像路线图曝光：3 倍数字变焦优化与 24fps 电影人像模式能否夺回口碑？'
      || char(10) || char(10)
      || '随着三星新一代年度旗舰临近，Galaxy S27 Ultra 的影像升级细节成为数码圈热议焦点。外媒爆料称新机正在测试 3 倍数字变焦优化方案，同时 One UI 9.5 的人像视频新增 24fps 电影模式滤镜。CNET 等评测机构指出，在 iPhone 18 Pro 与 Pixel 11 强势夹击下，三星亟需借助新一代大底传感器与计算摄影管线重构旗舰影像优势。'
      || char(10) || char(10)
      || '深度观察：当前高端手机影像竞争早已超越单纯堆砌像素与焦段参数，真正拉开观感差距的是全焦段一致性、抓拍快门延迟以及视频防抖与色彩科学。在长焦端以算法补足物理光学焦段空档虽能节省机身空间，但如何在暗光与复杂纹理下避免过度锐化和 AI 涂抹感，仍是计算摄影最难啃的骨头。'
      || char(10) || char(10)
      || '讨论引导：你在挑选主力拍照手机时，更看重多枚独立光学长焦镜头，还是大底传感器配合 AI 计算变焦的综合成片效率？'
      || char(10) || char(10)
      || '#三星 #GalaxyS27 #移动影像 #计算摄影'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- CNET: https://www.cnet.com/tech/ive-tested-the-best-phone-cameras-around-heres-how-samsungs-s27-ultra-can-win/'
      || char(10)
      || '- Tech Advisor: https://www.techadvisor.com/article/3313534/samsung-galaxy-s27-ultra-3x-digital-zoom-revealed.html'
      || char(10)
      || '- SamMobile: https://www.sammobile.com/news/first-look-24fps-cinematic-mode-filters-one-ui-9-5-portrait-video/',
    'https://www.cnet.com/wp-content/uploads/sites/2/iphone-18-pro-pixel-11-s26-ultra-lanxon.jpg',
    '["三星","GalaxyS27","移动影像","计算摄影"]',
    0,
    0,
    '2026-12-22T17:07:00.000Z',
    '2026-12-22T17:07:00.000Z'
  ),
  (
    'trend_20261222_1700_erebor_bank_hardtech_funding',
    'official_trends',
    'Palmer Luckey 联合创立的 Erebor Bank 资产突破 100 亿美元，押注机器人与硅谷硬科技制造'
      || char(10) || char(10)
      || '由知名科技创业者 Palmer Luckey 联合创立的风险支持型银行 Erebor Bank 资产规模正式突破 100 亿美元，并对外喊出万亿级长期目标。与传统商业银行普遍回避重资产、长周期早期硬科技项目不同，Erebor 专注为硅谷机器人、智能工厂、前沿硬件与防务制造初创公司提供定制化信贷与融资工具，精准填补了硬件创业生态的金融空白。'
      || char(10) || char(10)
      || '深度观察：过去十年硅谷金融体系高度适配高毛利、轻资产的 SaaS 软件模式，但新一轮具身智能、算力基础设施与先进制造需要庞大的厂房、设备与供应链垫资。专门面向硬科技资产定价与现金流风控的新型银行崛起，某种程度上正在重塑硬科技公司从实验室走向规模量产的资本底座。'
      || char(10) || char(10)
      || '讨论引导：面对周期长、资本开支高的机器人与硬件创业浪潮，你认为专业硬科技信贷机构能否有效缓解早期团队过度稀释股权的困境？'
      || char(10) || char(10)
      || '#硬科技创投 #机器人 #硅谷银行 #前沿制造'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Yahoo Finance: https://finance.yahoo.com/markets/article/palmer-luckeys-10-billion-bank-has-trillion-dollar-ambitions-113656382.html'
      || char(10)
      || '- New York Post: https://nypost.com/2026/12/22/business/the-99-how-erebor-is-changing-banking-funding-silicon-valleys-hottest-companies-to-build-robots-factories-and-more/'
      || char(10)
      || '- Fox Business: https://www.foxbusiness.com/video/6409809855112',
    'https://s.yimg.com/lo/mysterio/api/c713c0e14df2a02203fd0b2972cef763a716248740297081491fecf05cbf5d21/lightyear_networkapi/resizefill_w1200%3Bquality_80%3Bformat_webp/https%3A%2F%2Fd29szjachogqwa.cloudfront.net%2Fimages%2F2026-12%2F5945530e-f2b0-4759-90af-92bca320ab08',
    '["硬科技创投","机器人","硅谷银行","前沿制造"]',
    0,
    0,
    '2026-12-22T17:08:00.000Z',
    '2026-12-22T17:08:00.000Z'
  ),
  (
    'trend_20261222_1700_us_hospital_ai_nurse_backlash',
    'official_trends',
    '美国多家医院强推 AI 排班与临床软件遭护士抵制：提效工具为何变成连轴转 6 个 12 小时班？'
      || char(10) || char(10)
      || '《卫报》深度调查披露，美国多家大型医疗集团强力推行 AI 排班与临床辅助系统，却遭到一线医护人员强烈反弹。不少护士反映，这些原本号称「提效减负」的软件反而加剧了工作混乱、压榨感与隐私担忧；部分采用 Palantir 排班工具的医院甚至出现护士被连续安排 6 个 12 小时轮班、同时照护 15 名患者的极端情况。'
      || char(10) || char(10)
      || '深度观察：这并非单纯的算法失误，而是典型的「优化目标错配」问题。当企业级 AI 系统的目标函数被设定为极限压缩人力成本与床位周转率，却缺乏对医护疲劳度、突发抢救冗余及一线否决权的硬性约束时，技术就会从辅助工具异化为精细化压榨引擎，最终反噬医疗质量与安全底线。'
      || char(10) || char(10)
      || '讨论引导：在医疗、交通等高风险行业落地 AI 调度系统时，软件工程团队应该如何将「人类安全阈值」和一线干预权写进系统硬约束？'
      || char(10) || char(10)
      || '#医疗AI #人机协同 #企业软件 #AI落地'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- The Guardian: https://www.theguardian.com/technology/2026/dec/22/hospitals-ai-nurses-concerns'
      || char(10)
      || '- shattered.io: https://shattered.io/hospital-ai-nurses-timpani-palantir-hca-15-patients-six-12-hour-days-dec-22/',
    'https://i.guim.co.uk/img/media/807f20449a9b5c6201188506713d74cfb9f10c69/0_0_3000_2400/master/3000.jpg?width=1200&height=630&quality=85&auto=format&fit=crop&precrop=40:21,offset-x50,offset-y0&overlay-align=bottom%2Cleft&overlay-width=100p&overlay-base64=L2ltZy9zdGF0aWMvb3ZlcmxheXMvdGctZGVmYXVsdC5wbmc&enable=upscale&s=c61b17ac21163c8c98c98508af3d703d',
    '["医疗AI","人机协同","企业软件","AI落地"]',
    0,
    0,
    '2026-12-22T17:09:00.000Z',
    '2026-12-22T17:09:00.000Z'
  ),
  (
    'trend_20261222_1700_quantum_fears_coinbase_downgrade',
    'official_trends',
    '投行 KBW 腰斩 Coinbase 目标价至 104 美元：量子计算威胁论成为压制加密估值的新变量'
      || char(10) || char(10)
      || '美国专业金融投行 Keefe, Bruyette & Woods（KBW）宣布将 Coinbase 股票评级由「跑赢大盘」下调至「与大盘持平」，并将目标价从 221 美元大幅下调至 104 美元，同时调低多家加密交易及矿企概念股的盈利预期。研报特别指出，市场对量子计算潜在威胁传统非对称加密体系的担忧，正在成为压制 2027 年数字资产估值的关键风险因子。'
      || char(10) || char(10)
      || '深度观察：虽然实用级容错量子计算机距离真正攻破主流椭圆曲线签名尚有工程距离，但资本市场向来提前为尾部风险定价。对底层公链与托管平台而言，后量子密码（PQC）迁移并非简单的算法替换，而是涉及密钥体系升级、签名体积膨胀、旧地址资产安全与全网共识协调的长期系统工程。'
      || char(10) || char(10)
      || '讨论引导：你认为主流公链和金融基础设施现在就应该加速推进后量子密码迁移，还是资本市场对量子威胁的定价过于超前了？'
      || char(10) || char(10)
      || '#量子计算 #密码学 #Coinbase #Web3安全'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- bloomingbit: https://en.bloomingbit.io/feed/news/127127'
      || char(10)
      || '- TradingView: https://www.tradingview.com/news/stocktwits:6bbb25960094b:0-keel-cifr-corz-gemi-clsk-riot-keefe-bruyette-turns-cautious-on-crypto-stocks-slashes-price-targets-as-quantum-fears-cloud-2027-outlook/',
    'https://media.bloomingbit.io/news/6c1919ba-96d5-4243-896c-378afdeff3de.webp',
    '["量子计算","密码学","Coinbase","Web3安全"]',
    0,
    0,
    '2026-12-22T17:10:00.000Z',
    '2026-12-22T17:10:00.000Z'
  ),
  (
    'trend_20261222_1700_tokenized_stocks_solana_rwa',
    'official_trends',
    'DEX 回调期「链上代币化股票」逆势暴涨：Solana 等公链加速摆脱 Meme 币单一依赖'
      || char(10) || char(10)
      || '尽管近期加密市场整体承压、去中心化交易所（DEX）成交量明显回落，但「链上代币化股票（Tokenized Stocks）」却逆势迎来爆发式增长。荷兰科技与加密媒体分析指出，以 Solana 为代表的高吞吐公链生态正逐步弱化对 Meme 币投机潮的单一依赖，转而向稳定币结算、链上借贷以及美股/AI 概念股现实世界资产（RWA）等多元化基础设施延伸。'
      || char(10) || char(10)
      || '深度观察：链上股票的吸引力在于 7×24 小时可组合清算与极低门槛的碎片化持有，但其真正的工程与合规难点始终在链下——包括托管资产的实时审计证明、跨司法辖区证券合规边界以及传统休市时段的价格发现机制。若能跑通托管透明与流动性闭环，RWA 有望成为公链沉淀真实资金的重要抓手。'
      || char(10) || char(10)
      || '讨论引导：如果能在链上实现 7×24 小时交易主流科技股的代币化映射，你最担心的是托管合规风险，还是休市期间的流动性滑点？'
      || char(10) || char(10)
      || '#链上金融 #RWA #Solana #Web3'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- BLOX Nieuws: https://nieuws.btcdirect.eu/is-solana-nog-altijd-afhankelijk-van-de-populariteit-van-memecoins/'
      || char(10)
      || '- Newsbit: https://newsbit.nl/aandelentokens-groeien-590-met-onverwachte-hulp-van-memecoins/',
    'https://nieuws.btcdirect.eu/wp-content/uploads/2026/12/is-solana-nog-altijd-afhankelijk-van-de-populariteit-van-memecoins.jpg',
    '["链上金融","RWA","Solana","Web3"]',
    0,
    0,
    '2026-12-22T17:11:00.000Z',
    '2026-12-22T17:11:00.000Z'
  ),
  (
    'trend_20261222_1700_movistar_router_rce_zero_day',
    'official_trends',
    '运营商宽带路由器曝高危远程命令注入零日漏洞：Exploit 已流出，补丁仍未全面推送'
      || char(10) || char(10)
      || '安全研究人员近日披露，西班牙与拉美主流运营商 Movistar 及 O2 广泛部署的光纤路由器（涵盖 MitraStar GPT-2741GNAC 等搭载 Broadcom Wi-Fi 芯片的 HGU 机型）存在高危远程命令注入漏洞，攻击者可利用该缺陷直接接管设备控制权。更严峻的是，公开利用代码（Exploit）已在网络传播，而官方固件修复补丁尚未实现全面推送。'
      || char(10) || char(10)
      || '深度观察：家用与中小微企业光猫/路由器长期处于「无人值守、长年不更新」的灰色地带，一旦底层管理接口或芯片 SDK 暴露 RCE 漏洞，极易被迅速收编为大规模 DDoS 僵尸网络或住宅代理跳板。运营商定制设备的固件签名、灰度自动热更新与默认关闭公网管理端口，至今仍是物联网安全最薄弱的一环。'
      || char(10) || char(10)
      || '讨论引导：面对运营商光猫固件更新滞后的老问题，你平时会选择改桥接配合自购开源/可刷机路由器，还是直接依赖运营商默认设备？'
      || char(10) || char(10)
      || '#物联网安全 #路由器漏洞 #零日漏洞 #网络安全'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Xataka: https://www.xataka.com/telecomunicaciones/se-ha-descubierto-fallo-seguridad-router-hgu-movistar-o2'
      || char(10)
      || '- RedesZone: https://www.redeszone.net/noticias/seguridad/mitrastar-gpt-2741gnac-vulnerabilidad-critica/'
      || char(10)
      || '- The Clinic: https://www.theclinic.cl/2026/12/22/falla-router-movistar-seguridad-wifi-chile/',
    'https://i.blogs.es/914cab/router-hgu-o2/840_560.jpeg',
    '["物联网安全","路由器漏洞","零日漏洞","网络安全"]',
    0,
    0,
    '2026-12-22T17:12:00.000Z',
    '2026-12-22T17:12:00.000Z'
  ),
  (
    'trend_20261222_1700_nemesiis_web_server_attack',
    'official_trends',
    '单个 HTTP 请求即可接管主机！高危漏洞 NemesIIS 遭大规模扫描，捷克多城政务系统遇袭瘫痪'
      || char(10) || char(10)
      || '捷克多座城市政务服务系统突发网络攻击陷入瘫痪，同期全球安全监测显示，名为 NemesIIS 的高危 Web 服务器漏洞正遭遇自动化大规模扫描与利用。攻击者只需构造单个特制 HTTP 请求即可直接夺取目标服务器控制权，进而植入恶意程序窃取敏感数据；仅越南一地就已监测到超过 1.16 万台未及时打补丁的暴露主机。'
      || char(10) || char(10)
      || '深度观察：这类「单包即控、零交互」的 Web 服务器漏洞往往在公开后数小时内就会触发全网自动化收割，远快于传统政企 IT 团队的月度补丁窗口。对于仍依赖老旧 Web 运行时的存量业务，短期内必须依托 WAF 虚拟补丁、最小权限隔离与外联流量白名单止血，长期则要建立清晰的资产暴露面盘点机制。'
      || char(10) || char(10)
      || '讨论引导：当遇到这种单 HTTP 请求即可接管的紧急高危漏洞时，你们团队从收到预警到完成全量边界防护/热修复通常需要多久？'
      || char(10) || char(10)
      || '#漏洞预警 #Web安全 #服务器运维 #网络安全'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Vietnam.vn: https://www.vietnam.vn/cs/tin-tac-nham-vao-hon-11-600-may-chu-chua-va-loi-tai-viet-nam-de-cai-ma-doc-danh-cap-du-lieu'
      || char(10)
      || '- ITBiz.cz: https://www.itbiz.cz/nemesiis-webovy-server-lze-ovladnout-jedinym-http-pozadavkem-jak-se-branit-nez-se-podari-nasadit-zaplatu/'
      || char(10)
      || '- Novinky: https://www.novinky.cz/clanek/domaci-kyberutok-ochromil-nekolik-ceskych-mest-40615224',
    'https://vstatic.vietnam.vn/vietnam/resource/IMAGE/2026/12/17/1797511215098_1000056867-1797502966661436155687-194-0-945-1434-crop-17975033076521604932423.png',
    '["漏洞预警","Web安全","服务器运维","网络安全"]',
    0,
    0,
    '2026-12-22T17:13:00.000Z',
    '2026-12-22T17:13:00.000Z'
  ),
  (
    'trend_20261222_1700_finland_ai_youth_unemployment',
    'official_trends',
    '芬兰青年失业率飙至 26.5% 创本世纪新高，劳动部长坦言 AI 正加速替代「新人练手岗位」'
      || char(10) || char(10)
      || '芬兰最新公布的劳动力市场数据显示，尽管 11 月整体就业人数出现小幅回升，但青年群体失业率趋势值却攀升至 26.5%，刷新本世纪以来最高纪录。芬兰劳动部长公开坦言，人工智能工具的快速普及是青年就业持续承压的重要诱因之一，初级研发、基础文案、客服与数据分析等传统「新人练手岗位」正在被自动化流程迅速压缩。'
      || char(10) || char(10)
      || '深度观察：这折射出 AI 时代一个极具结构性的「人才梯队断层」隐患——如果企业因为 Copilot 和 Agent 能完成 80% 的初级工作而大幅缩减应届生与初级岗位招聘，短期确实节省了培训成本，但三到五年后，能够负责复杂系统架构、代码审校与业务兜底的资深工程师又将从何而来？'
      || char(10) || char(10)
      || '讨论引导：在 AI 工具大幅抬高初级岗位门槛的背景下，你认为新人开发者应该重点补强哪些能力，才能在团队中形成不可替代的价值？'
      || char(10) || char(10)
      || '#AI与就业 #职场趋势 #科技政策 #欧洲经济'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Yle: https://yle.fi/a/74-20263658'
      || char(10)
      || '- Ilta-Sanomat: https://www.is.fi/politiikka/art-2000012496549.html'
      || char(10)
      || '- Iltalehti: https://www.iltalehti.fi/politiikka/a/2d9908a4-6529-481e-9d2a-d1ad7ab1f843',
    'https://img.img-cdn.yle.fi/crop_extract,w_1919,h_1080,x_0,y_0/crop_fill,w_1200,h_628/f_auto/39-154248468f9e4d337808/1761207883',
    '["AI与就业","职场趋势","科技政策","欧洲经济"]',
    0,
    0,
    '2026-12-22T17:14:00.000Z',
    '2026-12-22T17:14:00.000Z'
  ),
  (
    'trend_20261222_1700_korea_gyeongbuk_ai_robotics_hub',
    'official_trends',
    '韩国庆尚北道押注 2 万亿韩元推进 AI 产业转型：浦项龟尾落地机器人园区并首设「AX 研究生院」'
      || char(10) || char(10)
      || '韩国庆尚北道正式公布 2027 年施政蓝图，宣布全面推进以人工智能为核心的行政与产业革新，并筹设总规模达 2 万亿韩元的产业投资金融计划。与此同时，当地将在浦项与龟尾打造机器人特化产业园区，并联合高校设立直面企业实战痛点的「AX（AI 转型）研究生院」，探索传统制造业基地向智能体与具身智能升级的系统路径。'
      || char(10) || char(10)
      || '深度观察：相较于单纯补贴算力中心建设，将「产业金融 + 垂直机器人园区 + 面向真实产线痛点的产学研培养」打包落地，直击了传统制造业 AI 转型中「懂算法的不懂工艺、懂产线的缺资金与工程人才」的核心梗阻。这种区域级产业集群打法，对传统制造大省的数字化跃迁颇具参考价值。'
      || char(10) || char(10)
      || '讨论引导：在制造业推进「AI 转型（AX）」的过程中，你觉得最难跨过的坎是工业数据采集标准化，还是既懂产线又懂 AI 的复合型人才？'
      || char(10) || char(10)
      || '#产业AI化 #机器人 #韩国科技 #政企数字化'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- 연합뉴스: https://www.yna.co.kr/view/AKR20261222088300053'
      || char(10)
      || '- 뉴시스: https://www.newsis.com/view/NISX20261222_0003919562'
      || char(10)
      || '- 전자신문: https://www.etnews.com/20261221000347',
    'https://img0.yna.co.kr/photo/yna/YH/2026/12/22/PYH2026122218930005300_P4.jpg',
    '["产业AI化","机器人","韩国科技","政企数字化"]',
    0,
    0,
    '2026-12-22T17:15:00.000Z',
    '2026-12-22T17:15:00.000Z'
  ),
  (
    'trend_20261222_1700_eve_evtol_transition_flight',
    'official_trends',
    '巴航工业旗下 Eve eVTOL 原型机完成全翼巡航过渡试飞，巡航速度达 85 节迈过关键工程门槛'
      || char(10) || char(10)
      || '巴西航空工业旗下城市空中交通公司 Eve Air Mobility 宣布，其全尺寸工程原型机已成功完成从垂直起飞到固定翼全翼巡航的完整过渡试飞，巡航速度达到 85 节，巴西国家开发银行（BNDES）代表亦亲临现场观摩。过渡飞行历来被视为 eVTOL 飞控算法与气动构型设计中最具挑战性的核心里程碑之一。'
      || char(10) || char(10)
      || '深度观察：在多旋翼悬停向固定翼前飞切换的瞬间，飞行器需要同时应对气动升力重心突变、非线性扰动与多推进单元协同冗余，飞控律的鲁棒性直接决定适航取证成败。背靠传统航空制造巨头在适航认证、供应链与维修网络上的深厚积累，Eve 迈过过渡试飞节点后，全球低空经济赛道将更快进入「拼适航、拼交付」的下半场。'
      || char(10) || char(10)
      || '讨论引导：随着多家 eVTOL 厂商陆续跨过全尺寸过渡试飞门槛，你预计城市「空中出租车」距离真正进入大众日常通勤还有多远？'
      || char(10) || char(10)
      || '#低空经济 #eVTOL #航空工程 #硬科技'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Aviation International News: https://www.ainonline.com/aviation-news/futureflight/2026-12-22/eve-achieves-full-evtol-wing-borne-transition-flight'
      || char(10)
      || '- Aerospace Manufacturing and Design: https://www.aerospacemanufacturinganddesign.com/news/bndes-visits-eve-air-mobility-attends-evtol-flight-demonstration/'
      || char(10)
      || '- sUAS News: https://www.suasnews.com/2026/12/eve-air-mobility-completes-full-evtol-transition-to-wing-borne-flight/',
    'https://www.ainonline.com/cdn-cgi/image/width=1200,format=webp,quality=85/https://backend.ainonline.com/sites/default/files/styles/original/public/2026-12/Eve-s-engineering-prototype_full-transition-flight.jpg?itok=7n-Seltl',
    '["低空经济","eVTOL","航空工程","硬科技"]',
    0,
    0,
    '2026-12-22T17:16:00.000Z',
    '2026-12-22T17:16:00.000Z'
  ),
  (
    'trend_20261222_1700_embedded_finance_software_banks',
    'official_trends',
    '嵌入式金融加速演进：未来头部金融机构或将从第一天就以软件公司的 API 架构起步'
      || char(10) || char(10)
      || '行业媒体 International Banker 与 Bizcommunity 近日集中聚焦嵌入式金融（Embedded Finance）的新一轮演进：从电商结账分期、零工经济实时结算到供应链 SaaS 内置企业信贷，越来越多金融能力不再要求用户跳转传统银行 App，而是通过标准化 API 无缝融入各类数字业务工作流，新一代金融机构正从诞生之初就采用软件优先（Software-First）的工程架构。'
      || char(10) || char(10)
      || '深度观察：当金融服务下沉为可编程的 API 能力后，核心竞争壁垒便从线下网点转向高并发账务内核、实时风控引擎与开发者体验（DX）。对 SaaS 产品而言，嵌入支付与信贷能显著提升客单价与留存，但也必须同步承接 KYC、反洗钱与资金清算对账等强一致性工程挑战。'
      || char(10) || char(10)
      || '讨论引导：在你的 B 端 SaaS 或电商项目开发中，接入嵌入式支付/分期/对账 API 时，最让你头疼的工程痛点是什么？'
      || char(10) || char(10)
      || '#金融科技 #嵌入式金融 #API经济 #SaaS架构'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Bizcommunity: https://www.bizcommunity.com/article/3-trends-driving-embedded-finance-solutions-forward-293947a'
      || char(10)
      || '- International Banker: https://internationalbanker.com/technology/why-tomorrows-financial-institutions-may-begin-life-as-software-companies/',
    'https://biz-file.com/c/2612/831111-1200x624.jpg?2',
    '["金融科技","嵌入式金融","API经济","SaaS架构"]',
    0,
    0,
    '2026-12-22T17:17:00.000Z',
    '2026-12-22T17:17:00.000Z'
  ),
  (
    'trend_20261222_1700_safaricom_my_safari_2026',
    'official_trends',
    '东非支付巨头 Safaricom 上线「My Safari 2026」年度账单，类 Wrapped 玩法引爆肯尼亚社交圈'
      || char(10) || char(10)
      || '东非电信与移动支付巨头 Safaricom 在旗下超级应用 MyOneApp 中推出类似 Spotify Wrapped 的年度数据回顾功能「My Safari 2026」。该功能将用户全年的 M-PESA 收付款流水、通话时长与移动流量消耗转化为高颜值、可一键分享的视觉卡片，上线后迅速在肯尼亚社交网络刷屏，带动当地搜索热度突破 2000+。'
      || char(10) || char(10)
      || '深度观察：「年度数据回顾」之所以能在音乐、支付、外卖等不同赛道反复跑出低成本裂变奇迹，关键在于把冰冷的交易与行为日志重新叙事化，赋予用户强烈的身份共鸣与社交货币属性。同时，将高热度回顾入口独家绑定到 MyOneApp，也成为运营商引导存量 USSD/老渠道用户向超级应用迁移的高效增长杠杆。'
      || char(10) || char(10)
      || '讨论引导：作为产品或开发，你做过或最欣赏哪款产品的「年度报告」设计？在展示消费/行为数据时，如何兼顾传播趣味与隐私脱敏？'
      || char(10) || char(10)
      || '#产品增长 #移动支付 #超级应用 #年度报告'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Techish Kenya: https://tech-ish.com/2026/12/22/safaricom-my-safari-2026-my-oneapp/'
      || char(10)
      || '- People Daily: https://peopledaily.digital/business/safaricom-directs-customers-to-myoneapp-to-access-2026-spending-recap'
      || char(10)
      || '- Techweez: https://techweez.com/2026/12/22/safaricom-my-safari-2026-recap/',
    'https://tech-ish.com/wp-content/uploads/2026/12/my-safari-2026-hero-1280x720.jpg',
    '["产品增长","移动支付","超级应用","年度报告"]',
    0,
    0,
    '2026-12-22T17:18:00.000Z',
    '2026-12-22T17:18:00.000Z'
  ),
  (
    'trend_20261222_1700_taiwan_vti_no_dividend_etf',
    'official_trends',
    '「台版 VTI」全市场不配息 ETF 规则出炉：覆盖 98% 市值自动复利，台积电权重超四成引热议'
      || char(10) || char(10)
      || '台湾指数公司正式发布「台湾全市场核心指数」编制规则，备受散户与长期投资者关注的「台版 VTI」全市场不配息 ETF 预计最快于 2027 年第一季度挂牌。该产品覆盖上市柜超过 98% 市值，并通过股息自动再投入机制降低现金分红带来的税费与再投资摩擦；但分析师同时提示两大隐忧：台积电单一成分股权重仍超四成，且发行初期的内扣费用率与小型股追踪误差仍有待实战检验。'
      || char(10) || char(10)
      || '深度观察：对于长期定投科技与宽基指数的投资者而言，不配息（积累型）设计在复利效率上具有天然优势，尤其适合追求长期资本增值而非现金流的群体。但在半导体产业链高度集中的市场结构下，「全市场覆盖」在风险敞口上依然深度绑定头部晶圆代工周期，资产配置时仍需结合跨市场相关性做分散。'
      || char(10) || char(10)
      || '讨论引导：如果是长期定投科技或宽基指数 ETF，你更偏爱「不配息自动再投入」的复利省心模式，还是定期领现金股息的落袋为安？'
      || char(10) || char(10)
      || '#科技投资 #台积电 #指数ETF #量化分析'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- 風傳媒: https://www.storm.mg/article/11193469'
      || char(10)
      || '- 東森電視: https://fnc.ebc.net.tw/fncnews/stock/224866'
      || char(10)
      || '- 鏡週刊Mirror Media: https://www.mirrormedia.mg/external/setn_1957197',
    'https://images.storm.mg/cloud/c21058e84471bf72c407d4167741a48a9a880b98.jpg?url=s3%3A%2F%2Fnew-storm-public-resource%2Fgallery%2F2268948%2FjejEmsbQlovB4PN7NAAWlt9erhU2LcvZOPJtppSL.jpeg&g=fp&h=900&resize=fill&w=1600&x=0.5&y=0.4221&zoom=1&format=jpg',
    '["科技投资","台积电","指数ETF","量化分析"]',
    0,
    0,
    '2026-12-22T17:19:00.000Z',
    '2026-12-22T17:19:00.000Z'
  ),
  (
    'trend_20261222_1700_ai_aurora_space_weather',
    'official_trends',
    'AI 能否精准预报极光与太阳风暴？NOAA 年末预警背后，空间天气预测卡在「上游数据密度」'
      || char(10) || char(10)
      || '伴随美国国家海洋和大气管理局（NOAA）发布年末地磁活动预警，Space.com 深度探讨了人类究竟能否实现对极光与太阳风暴的高精度预报。空间物理学家指出，虽然机器学习与 AI 代理模型已经大幅加快了地磁扰动的推演计算速度，但真正卡住预报准确率的瓶颈在于上游空间探测任务的数据采集密度——这不仅决定极光能否如期现身，更直接关乎低轨卫星星座、GPS 导航与高压电网的抗磁暴冗余。'
      || char(10) || char(10)
      || '深度观察：这是「AI for Science」领域极具代表性的现实写照：当神经网络替代传统偏微分方程把推演耗时从数小时压到秒级后，决定上限的往往不再是算力或模型架构，而是物理世界稀疏观测点的采样质量。随着低轨通信卫星数量激增，空间天气监测网络与物理引导 AI 模型的结合正成为关键基础设施的隐形护盾。'
      || char(10) || char(10)
      || '讨论引导：在气象、空间天气等复杂物理系统预测中，你认为 AI 模型最大的突破口是纯数据驱动，还是物理方程与传感网络协同升级？'
      || char(10) || char(10)
      || '#科学计算 #AI预测 #空间天气 #卫星通信'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Space.com: https://www.space.com/stargazing/auroras/will-we-ever-be-able-to-accurately-predict-the-northern-lights'
      || char(10)
      || '- The Economic Times: https://m.economictimes.com/news/international/world-news/northern-lights-forecast-want-to-spot-the-aurora-across-the-us-find-out-where-to-look-when-to-step-outside-how-to-improve-your-chances/articleshow/136921216.cms',
    'https://cdn.mos.cms.futurecdn.net/34DKtUPGsreAGLAgY4upNK-1280-80.jpg',
    '["科学计算","AI预测","空间天气","卫星通信"]',
    0,
    0,
    '2026-12-22T17:20:00.000Z',
    '2026-12-22T17:20:00.000Z'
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
  'trend_20261222_1700_us_ai_chip_export_bill',
  'trend_20261222_1700_nvidia_200m_chip_heist',
  'trend_20261222_1700_artex_agentic_ai_defense',
  'trend_20261222_1700_xbox_live_global_outage',
  'trend_20261222_1700_ftc_sues_roblox_safety',
  'trend_20261222_1700_zelda_movie_first_trailer',
  'trend_20261222_1700_galaxy_s27_ultra_camera',
  'trend_20261222_1700_erebor_bank_hardtech_funding',
  'trend_20261222_1700_us_hospital_ai_nurse_backlash',
  'trend_20261222_1700_quantum_fears_coinbase_downgrade',
  'trend_20261222_1700_tokenized_stocks_solana_rwa',
  'trend_20261222_1700_movistar_router_rce_zero_day',
  'trend_20261222_1700_nemesiis_web_server_attack',
  'trend_20261222_1700_finland_ai_youth_unemployment',
  'trend_20261222_1700_korea_gyeongbuk_ai_robotics_hub',
  'trend_20261222_1700_eve_evtol_transition_flight',
  'trend_20261222_1700_embedded_finance_software_banks',
  'trend_20261222_1700_safaricom_my_safari_2026',
  'trend_20261222_1700_taiwan_vti_no_dividend_etf',
  'trend_20261222_1700_ai_aurora_space_weather'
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
    'tt_20261222_1700_us_ai_chip_export_bill',
    '2026-12-22:US:us-ai-chip-export-controls-bill',
    'US',
    'us-ai-chip-export-controls-bill',
    'nvidia news',
    '半导体',
    '1000+',
    1000,
    98,
    '[{"title":"ASML warns US chip export rules bill could backfire and limit China equipment servicing","url":"https://www.cnbc.com/2026/12/22/asml-us-export-chip-rules-match-act-china.html","source":"CNBC","snippet":"US House passes tighter AI chip export controls 331-0 as ASML warns servicing restrictions could accelerate domestic Chinese alternatives."},{"title":"晶片股先倒一片！輝達盤前跌逾4% ASML警告恐適得其反","url":"https://tw.stock.yahoo.com/news/%E5%B7%9D%E6%99%AE%E9%82%84%E6%B2%92%E7%B0%BD%E5%AD%97-%E6%99%B6%E7%89%87%E8%82%A1%E5%85%88%E5%80%92-%E7%89%87-%E8%BC%9D%E9%81%94%E7%9B%A4%E5%89%8D%E8%B7%8C%E9%80%BE4-asml%E8%AD%A6%E5%91%8A%E6%81%90%E9%81%A9%E5%BE%97%E5%85%B6%E5%8F%8D-141319515.html","source":"Yahoo股市","snippet":"Semiconductor stocks including Nvidia, AMD, and Broadcom slide in premarket trading after House passage of new export curbs."},{"title":"美國眾院通過新一輪 AI 晶片出口管制法案送交總統簽署","url":"https://udn.com/news/story/6809/9956569","source":"UDN","snippet":"Coverage of the 331-0 US House vote tightening AI chip export rules and its impact on global semiconductor markets."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_1700_us_ai_chip_export_bill',
    '2026-12-22T17:01:00.000Z',
    '2026-12-22T17:01:00.000Z',
    '2026-12-22T17:01:00.000Z'
  ),
  (
    'tt_20261222_1700_nvidia_200m_chip_heist',
    '2026-12-22:BE:nvidia-200m-chip-heist',
    'BE',
    'nvidia-200m-chip-heist',
    'heist',
    'AI供应链',
    '200+',
    200,
    94,
    '[{"title":"2 men in thwarted $200 million Nvidia heist tried to foil tailing security detail, authorities say","url":"https://www.eastbaytimes.com/2026/12/22/2-men-in-thwarted-200-million-nvidia-heist-tried-to-foil-tailing-security-detail-authorities-say/","source":"East Bay Times","snippet":"Suspects hauling $200M in Nvidia AI chips from Carson to Reno attempted to shake a trailing security convoy before being intercepted."},{"title":"Feds say 2 suspects in case of $200 million of stolen Nvidia chips face federal charges","url":"https://www.sbsun.com/2026/12/18/feds-says-2-suspects-in-case-of-200-million-of-stolen-nvidia-chips-are-illegally-in-the-u-s/","source":"San Bernardino Sun","snippet":"Federal prosecutors detail the thwarted cargo theft involving high-value Nvidia GPU shipments."},{"title":"Cargo theft rings target high-value Nvidia AI chip shipments across California","url":"https://apnews.com/article/cargo-theft-california-nvidia-chips-trucks-0d60556fcfed530db41f08f87ab1cc41","source":"AP News","snippet":"AP report highlighting physical supply-chain security gaps as high-value AI accelerators become prime targets for organized cargo crime."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_1700_nvidia_200m_chip_heist',
    '2026-12-22T17:02:00.000Z',
    '2026-12-22T17:02:00.000Z',
    '2026-12-22T17:02:00.000Z'
  ),
  (
    'tt_20261222_1700_artex_agentic_ai_defense',
    '2026-12-22:CH:artex-agentic-ai-offensive-defense',
    'CH',
    'artex-agentic-ai-offensive-defense',
    'hacker',
    '网络安全',
    '200+',
    200,
    96,
    '[{"title":"Defense Against Agentic Offensive Frameworks","url":"https://unit42.paloaltonetworks.com/defense-against-agentic-offensive-frameworks/","source":"Unit 42","snippet":"Palo Alto Networks Unit 42 breaks down how Agentic Offensive Frameworks compress reconnaissance-to-lateral-movement timelines."},{"title":"Meeting the pace of AI-powered attacks: New agentic defenses against ARTEX","url":"https://www.microsoft.com/en-us/security/blog/2026/12/21/meeting-the-pace-of-ai-powered-attacks-new-agentic-defenses-against-artex/","source":"Microsoft Security Blog","snippet":"Microsoft details AI-driven automated detection and response defenses to counter machine-speed ARTEX intrusions."},{"title":"How ARTEX Became the Open-Source Weapon for Global Hackers","url":"https://www.wsj.com/tech/cybersecurity/how-artex-became-the-open-source-weapon-for-global-hackers-543613fc","source":"WSJ","snippet":"Investigation into how an open-source network diagnostics AI tool was repurposed into an automated cyberattack weapon."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_1700_artex_agentic_ai_defense',
    '2026-12-22T17:03:00.000Z',
    '2026-12-22T17:03:00.000Z',
    '2026-12-22T17:03:00.000Z'
  ),
  (
    'tt_20261222_1700_xbox_live_global_outage',
    '2026-12-22:PH:xbox-live-global-outage',
    'PH',
    'xbox-live-global-outage',
    'xbox outage',
    '云服务运维',
    '1000+',
    1000,
    95,
    '[{"title":"Xbox Live is down in a major global outage affecting sign-ins and game launches","url":"https://www.theverge.com/games/1060896/xbox-live-down-outage-sign-in-issues","source":"The Verge","snippet":"Global Xbox Live outage prevents console, PC, and mobile players from signing in or launching titles as Downdetector reports top 3,600 in the US."},{"title":"Is the Xbox Network Down December 22?","url":"https://www.vice.com/en/article/is-the-xbox-network-down-december-22-202/","source":"VICE","snippet":"Live coverage of the December 22 Xbox Network disruption and Microsoft''s longer-than-expected recovery timeline."},{"title":"If your Xbox games don''t work offline, there''s a way to change that in the future","url":"https://www.purexbox.com/guides/if-your-xbox-games-dont-work-offline-theres-a-way-to-change-that-in-the-future","source":"Pure Xbox","snippet":"Guide and discussion on Home Xbox offline settings sparked by widespread frustration over always-online authentication."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_1700_xbox_live_global_outage',
    '2026-12-22T17:04:00.000Z',
    '2026-12-22T17:04:00.000Z',
    '2026-12-22T17:04:00.000Z'
  ),
  (
    'tt_20261222_1700_ftc_sues_roblox_safety',
    '2026-12-22:AU:ftc-sues-roblox-child-safety',
    'AU',
    'ftc-sues-roblox-child-safety',
    'roblox',
    '合规与隐私',
    '1000+',
    1000,
    93,
    '[{"title":"FTC and US states sue Roblox over child safety and privacy failures","url":"https://www.bbc.com/news/articles/c6zxxg4n80wvo","source":"BBC","snippet":"The FTC, Pennsylvania, and Utah sue Roblox and its CEO, alleging empty promises to parents on child safety and privacy compliance."},{"title":"FTC suing Roblox for misleading parents on child safety","url":"https://www.nbcnews.com/tech/tech-news/ftc-suing-roblox-misleading-parents-child-safety-rcna615876","source":"NBC News","snippet":"Regulators accuse Roblox of prioritizing revenue over child protection across its massive UGC gaming community."},{"title":"Roblox sued over child safety and privacy","url":"https://www.canberratimes.com.au/story/9413141/roblox-sued-over-child-safety-and-privacy/","source":"The Canberra Times","snippet":"Report on heightened regulatory scrutiny facing Roblox''s moderation and age-verification systems."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_1700_ftc_sues_roblox_safety',
    '2026-12-22T17:05:00.000Z',
    '2026-12-22T17:05:00.000Z',
    '2026-12-22T17:05:00.000Z'
  ),
  (
    'tt_20261222_1700_zelda_movie_first_trailer',
    '2026-12-22:AU:legend-of-zelda-movie-trailer',
    'AU',
    'legend-of-zelda-movie-trailer',
    'sam neill',
    '游戏IP',
    '500+',
    500,
    90,
    '[{"title":"First trailer for The Legend of Zelda live-action movie released","url":"https://www.theguardian.com/games/2026/dec/22/first-trailer-for-the-legend-of-zelda-movie-released","source":"The Guardian","snippet":"Nintendo debuts the first live-action Legend of Zelda trailer and confirms Uli Latukefu as Ganondorf."},{"title":"Watch The Legend of Zelda Movie Direct Live","url":"https://www.nintendolife.com/news/2026/12/watch-the-legend-of-zelda-movie-direct-live","source":"Nintendo Life","snippet":"Recap of Nintendo''s dedicated Direct showcasing the live-action Zelda film and casting details."},{"title":"The Legend of Zelda movie trailer sure is leaning on Breath of the Wild","url":"https://kotaku.com/the-legend-of-zelda-movie-trailer-sure-is-leaning-on-breath-of-the-wild-2001012171","source":"Kotaku","snippet":"Analysis of how the movie trailer channels Breath of the Wild''s visual tone and open-world atmosphere."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_1700_zelda_movie_first_trailer',
    '2026-12-22T17:06:00.000Z',
    '2026-12-22T17:06:00.000Z',
    '2026-12-22T17:06:00.000Z'
  ),
  (
    'tt_20261222_1700_galaxy_s27_ultra_camera',
    '2026-12-22:PH:galaxy-s27-ultra-camera-upgrades',
    'PH',
    'galaxy-s27-ultra-camera-upgrades',
    'galaxy s27 ultra',
    '移动影像',
    '200+',
    200,
    89,
    '[{"title":"I''ve tested the best phone cameras around: Here''s how Samsung''s S27 Ultra can win","url":"https://www.cnet.com/tech/ive-tested-the-best-phone-cameras-around-heres-how-samsungs-s27-ultra-can-win/","source":"CNET","snippet":"Camera roadmap analysis on how Samsung''s Galaxy S27 Ultra can challenge iPhone 18 Pro and Pixel 11 with larger sensors and computational photography."},{"title":"Samsung Galaxy S27 Ultra 3x digital zoom revealed","url":"https://www.techadvisor.com/article/3313534/samsung-galaxy-s27-ultra-3x-digital-zoom-revealed.html","source":"Tech Advisor","snippet":"Leaks point to Samsung testing an upgraded 3x digital zoom pipeline for the upcoming Galaxy S27 Ultra."},{"title":"First look: 24fps cinematic mode filters in One UI 9.5 portrait video","url":"https://www.sammobile.com/news/first-look-24fps-cinematic-mode-filters-one-ui-9-5-portrait-video/","source":"SamMobile","snippet":"Preview of new 24fps cinematic mode filters arriving in One UI 9.5 portrait video."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_1700_galaxy_s27_ultra_camera',
    '2026-12-22T17:07:00.000Z',
    '2026-12-22T17:07:00.000Z',
    '2026-12-22T17:07:00.000Z'
  ),
  (
    'tt_20261222_1700_erebor_bank_hardtech_funding',
    '2026-12-22:AU:erebor-bank-silicon-valley-funding',
    'AU',
    'erebor-bank-silicon-valley-funding',
    'funding',
    '硬科技创投',
    '200+',
    200,
    91,
    '[{"title":"Palmer Luckey''s $10 billion bank has trillion-dollar ambitions","url":"https://finance.yahoo.com/markets/article/palmer-luckeys-10-billion-bank-has-trillion-dollar-ambitions-113656382.html","source":"Yahoo Finance","snippet":"Erebor Bank surpasses $10B in assets while targeting long-term trillion-dollar scale for hard-tech financing."},{"title":"How Erebor is changing banking, funding Silicon Valley''s hottest companies to build robots, factories and more","url":"https://nypost.com/2026/12/22/business/the-99-how-erebor-is-changing-banking-funding-silicon-valleys-hottest-companies-to-build-robots-factories-and-more/","source":"New York Post","snippet":"Profile of Erebor Bank''s tailored credit offerings for robotics, smart factories, and defense manufacturing startups."},{"title":"Erebor Bank expansion and Silicon Valley hard-tech lending","url":"https://www.foxbusiness.com/video/6409809855112","source":"Fox Business","snippet":"Broadcast segment covering Erebor Bank''s rapid growth and focus on capital-intensive hardware founders."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_1700_erebor_bank_hardtech_funding',
    '2026-12-22T17:08:00.000Z',
    '2026-12-22T17:08:00.000Z',
    '2026-12-22T17:08:00.000Z'
  ),
  (
    'tt_20261222_1700_us_hospital_ai_nurse_backlash',
    '2026-12-22:CO:us-hospitals-ai-nurses-backlash',
    'CO',
    'us-hospitals-ai-nurses-backlash',
    'hospital',
    '医疗AI',
    '200+',
    200,
    92,
    '[{"title":"US hospitals push AI scheduling and clinical software amid mounting nurse backlash","url":"https://www.theguardian.com/technology/2026/dec/22/hospitals-ai-nurses-concerns","source":"The Guardian","snippet":"Investigation finds frontline nurses reporting chaos, burnout, and privacy concerns from hospital-mandated AI tools."},{"title":"Hospital AI nurses, Timpani, Palantir, and HCA: 15 patients and six 12-hour days","url":"https://shattered.io/hospital-ai-nurses-timpani-palantir-hca-15-patients-six-12-hour-days-dec-22/","source":"shattered.io","snippet":"Detailed report on extreme scheduling outcomes including six consecutive 12-hour shifts and 15-patient assignments."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_1700_us_hospital_ai_nurse_backlash',
    '2026-12-22T17:09:00.000Z',
    '2026-12-22T17:09:00.000Z',
    '2026-12-22T17:09:00.000Z'
  ),
  (
    'tt_20261222_1700_quantum_fears_coinbase_downgrade',
    '2026-12-22:CH:quantum-fears-crypto-stocks-coinbase',
    'CH',
    'quantum-fears-crypto-stocks-coinbase',
    'coinbase',
    '量子计算',
    '200+',
    200,
    91,
    '[{"title":"KBW downgrades Coinbase and slashes price target from $221 to $104","url":"https://en.bloomingbit.io/feed/news/127127","source":"bloomingbit","snippet":"Keefe, Bruyette & Woods lowers Coinbase to Market Perform and cuts its target price amid cautious 2027 digital asset expectations."},{"title":"Keefe Bruyette turns cautious on crypto stocks, slashes price targets as quantum fears cloud 2027 outlook","url":"https://www.tradingview.com/news/stocktwits:6bbb25960094b:0-keel-cifr-corz-gemi-clsk-riot-keefe-bruyette-turns-cautious-on-crypto-stocks-slashes-price-targets-as-quantum-fears-cloud-2027-outlook/","source":"TradingView","snippet":"Analyst note citing rising market concern over quantum computing threats to traditional asymmetric cryptography."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_1700_quantum_fears_coinbase_downgrade',
    '2026-12-22T17:10:00.000Z',
    '2026-12-22T17:10:00.000Z',
    '2026-12-22T17:10:00.000Z'
  ),
  (
    'tt_20261222_1700_tokenized_stocks_solana_rwa',
    '2026-12-22:NL:tokenized-stocks-solana-rwa-surge',
    'NL',
    'tokenized-stocks-solana-rwa-surge',
    'cryptovaluta',
    '链上金融',
    '200+',
    200,
    87,
    '[{"title":"Is Solana nog altijd afhankelijk van de populariteit van memecoins?","url":"https://nieuws.btcdirect.eu/is-solana-nog-altijd-afhankelijk-van-de-populariteit-van-memecoins/","source":"BLOX Nieuws","snippet":"Analysis of Solana diversifying beyond memecoin speculation toward stablecoin payments, lending, and tokenized stocks."},{"title":"Aandelentokens groeien 590% met onverwachte hulp van memecoins","url":"https://newsbit.nl/aandelentokens-groeien-590-met-onverwachte-hulp-van-memecoins/","source":"Newsbit","snippet":"Report on tokenized stocks surging despite broader crypto pullback and lower DEX trading volumes."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_1700_tokenized_stocks_solana_rwa',
    '2026-12-22T17:11:00.000Z',
    '2026-12-22T17:11:00.000Z',
    '2026-12-22T17:11:00.000Z'
  ),
  (
    'tt_20261222_1700_movistar_router_rce_zero_day',
    '2026-12-22:CL:movistar-o2-router-critical-rce',
    'CL',
    'movistar-o2-router-critical-rce',
    'router movistar',
    '物联网安全',
    '100+',
    100,
    92,
    '[{"title":"Se ha descubierto un fallo de seguridad en el router HGU de Movistar y O2","url":"https://www.xataka.com/telecomunicaciones/se-ha-descubierto-fallo-seguridad-router-hgu-movistar-o2","source":"Xataka","snippet":"Critical remote command injection flaw uncovered in widely deployed Movistar and O2 HGU fiber routers."},{"title":"MitraStar GPT-2741GNAC: vulnerabilidad critica con exploit publico","url":"https://www.redeszone.net/noticias/seguridad/mitrastar-gpt-2741gnac-vulnerabilidad-critica/","source":"RedesZone","snippet":"Technical alert on Broadcom-based MitraStar HGU routers where public exploit code is circulating ahead of full firmware patching."},{"title":"Falla en router Movistar enciende alertas de seguridad Wi-Fi en Chile","url":"https://www.theclinic.cl/2026/12/22/falla-router-movistar-seguridad-wifi-chile/","source":"The Clinic","snippet":"Coverage of consumer security risks in Latin America while official router patches remain pending."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_1700_movistar_router_rce_zero_day',
    '2026-12-22T17:12:00.000Z',
    '2026-12-22T17:12:00.000Z',
    '2026-12-22T17:12:00.000Z'
  ),
  (
    'tt_20261222_1700_nemesiis_web_server_attack',
    '2026-12-22:CZ:nemesiis-web-server-cyberattack',
    'CZ',
    'nemesiis-web-server-cyberattack',
    'kybernetický útok',
    '漏洞预警',
    '200+',
    200,
    93,
    '[{"title":"Hackers target over 11,600 unpatched servers in Vietnam to deploy data-stealing malware","url":"https://www.vietnam.vn/cs/tin-tac-nham-vao-hon-11-600-may-chu-chua-va-loi-tai-viet-nam-de-cai-ma-doc-danh-cap-du-lieu","source":"Vietnam.vn","snippet":"Global telemetry detects over 11,600 exposed unpatched servers in Vietnam alone targeted by NemesIIS exploitation."},{"title":"NemesIIS: Web server can be taken over with a single HTTP request","url":"https://www.itbiz.cz/nemesiis-webovy-server-lze-ovladnout-jedinym-http-pozadavkem-jak-se-branit-nez-se-podari-nasadit-zaplatu/","source":"ITBiz.cz","snippet":"Technical breakdown and mitigation advice for defending against single-HTTP-request NemesIIS takeover attacks."},{"title":"Kyberutok ochromil nekolik ceskych mest","url":"https://www.novinky.cz/clanek/domaci-kyberutok-ochromil-nekolik-ceskych-mest-40615224","source":"Novinky","snippet":"Report on cyberattacks disrupting municipal IT systems across several Czech cities."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_1700_nemesiis_web_server_attack',
    '2026-12-22T17:13:00.000Z',
    '2026-12-22T17:13:00.000Z',
    '2026-12-22T17:13:00.000Z'
  ),
  (
    'tt_20261222_1700_finland_ai_youth_unemployment',
    '2026-12-22:FI:finland-ai-youth-unemployment',
    'FI',
    'finland-ai-youth-unemployment',
    'työllisyys',
    'AI与就业',
    '100+',
    100,
    88,
    '[{"title":"Finland youth unemployment trend hits 26.5% century high despite overall employment uptick","url":"https://yle.fi/a/74-20263658","source":"Yle","snippet":"Latest Finnish labor data shows youth unemployment climbing to 26.5% even as aggregate employment edged higher in November."},{"title":"Labor minister points to AI adoption as a factor pressuring entry-level youth jobs","url":"https://www.is.fi/politiikka/art-2000012496549.html","source":"Ilta-Sanomat","snippet":"Finland''s labor minister acknowledges automation tools are shrinking traditional entry-level engineering, copywriting, and support roles."},{"title":"Debate intensifies in Finland over AI impact on young workers","url":"https://www.iltalehti.fi/politiikka/a/2d9908a4-6529-481e-9d2a-d1ad7ab1f843","source":"Iltalehti","snippet":"Policy discussion on how rapid AI deployment is reshaping career entry ladders in Europe."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_1700_finland_ai_youth_unemployment',
    '2026-12-22T17:14:00.000Z',
    '2026-12-22T17:14:00.000Z',
    '2026-12-22T17:14:00.000Z'
  ),
  (
    'tt_20261222_1700_korea_gyeongbuk_ai_robotics_hub',
    '2026-12-22:KR:korea-gyeongbuk-ai-robotics-plan',
    'KR',
    'korea-gyeongbuk-ai-robotics-plan',
    '이차 전지',
    '产业AI化',
    '100+',
    100,
    87,
    '[{"title":"경북도 2027년 AI 중심 행정·산업 혁신 청사진 및 2조원 투자금융 계획 발표","url":"https://www.yna.co.kr/view/AKR20261222088300053","source":"연합뉴스","snippet":"North Gyeongsang Province unveils its 2027 AI-centered governance and industrial transformation plan backed by 2 trillion won in financing."},{"title":"포항·구미 로봇 특화 산업단지 조성 및 제조 AI 고도화 추진","url":"https://www.newsis.com/view/NISX20261222_0003919562","source":"뉴시스","snippet":"Coverage of specialized robotics industrial complexes launching in Pohang and Gumi to upgrade regional manufacturing."},{"title":"기업 현장형 AX(AI 전환) 대학원 설립 추진","url":"https://www.etnews.com/20261221000347","source":"전자신문","snippet":"Regional universities partner with industry to open practical AX graduate schools targeting enterprise AI transformation."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_1700_korea_gyeongbuk_ai_robotics_hub',
    '2026-12-22T17:15:00.000Z',
    '2026-12-22T17:15:00.000Z',
    '2026-12-22T17:15:00.000Z'
  ),
  (
    'tt_20261222_1700_eve_evtol_transition_flight',
    '2026-12-22:BR:eve-air-mobility-evtol-transition',
    'BR',
    'eve-air-mobility-evtol-transition',
    'eve air mobility',
    '低空经济',
    '100+',
    100,
    90,
    '[{"title":"Eve achieves full eVTOL wing-borne transition flight","url":"https://www.ainonline.com/aviation-news/futureflight/2026-12-22/eve-achieves-full-evtol-wing-borne-transition-flight","source":"Aviation International News","snippet":"Embraer-backed Eve Air Mobility completes full vertical-to-wing-borne cruise transition at 85 knots with its full-scale prototype."},{"title":"BNDES visits Eve Air Mobility, attends eVTOL flight demonstration","url":"https://www.aerospacemanufacturinganddesign.com/news/bndes-visits-eve-air-mobility-attends-evtol-flight-demonstration/","source":"Aerospace Manufacturing and Design","snippet":"Brazil''s development bank BNDES attends Eve Air Mobility''s milestone transition flight test."},{"title":"Eve Air Mobility completes full eVTOL transition to wing-borne flight","url":"https://www.suasnews.com/2026/12/eve-air-mobility-completes-full-evtol-transition-to-wing-borne-flight/","source":"sUAS News","snippet":"Report on Eve''s flight-control and aerodynamic milestone toward eVTOL certification."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_1700_eve_evtol_transition_flight',
    '2026-12-22T17:16:00.000Z',
    '2026-12-22T17:16:00.000Z',
    '2026-12-22T17:16:00.000Z'
  ),
  (
    'tt_20261222_1700_embedded_finance_software_banks',
    '2026-12-22:ZA:embedded-finance-software-first',
    'ZA',
    'embedded-finance-software-first',
    'finance',
    '金融科技',
    '200+',
    200,
    86,
    '[{"title":"3 trends driving embedded finance solutions forward","url":"https://www.bizcommunity.com/article/3-trends-driving-embedded-finance-solutions-forward-293947a","source":"Bizcommunity","snippet":"Overview of how checkout financing and supply-chain SaaS lending are moving financial services directly into digital workflows via APIs."},{"title":"Why tomorrow''s financial institutions may begin life as software companies","url":"https://internationalbanker.com/technology/why-tomorrows-financial-institutions-may-begin-life-as-software-companies/","source":"International Banker","snippet":"Analysis of why next-generation financial institutions are being built from day one on software-first API architectures."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_1700_embedded_finance_software_banks',
    '2026-12-22T17:17:00.000Z',
    '2026-12-22T17:17:00.000Z',
    '2026-12-22T17:17:00.000Z'
  ),
  (
    'tt_20261222_1700_safaricom_my_safari_2026',
    '2026-12-22:KE:safaricom-my-safari-2026-wrapped',
    'KE',
    'safaricom-my-safari-2026-wrapped',
    'my safari 2026',
    '产品增长',
    '2000+',
    2000,
    85,
    '[{"title":"Safaricom launches My Safari 2026 recap inside MyOneApp","url":"https://tech-ish.com/2026/12/22/safaricom-my-safari-2026-my-oneapp/","source":"Techish Kenya","snippet":"Safaricom rolls out a Spotify Wrapped-style annual summary of M-PESA spending, calls, and data usage in MyOneApp."},{"title":"Safaricom directs customers to MyOneApp to access 2026 spending recap","url":"https://peopledaily.digital/business/safaricom-directs-customers-to-myoneapp-to-access-2026-spending-recap","source":"People Daily","snippet":"Viral social sharing of My Safari 2026 cards drives surge in MyOneApp engagement across Kenya."},{"title":"How to view your Safaricom My Safari 2026 recap","url":"https://techweez.com/2026/12/22/safaricom-my-safari-2026-recap/","source":"Techweez","snippet":"Walkthrough of Safaricom''s shareable 2026 activity cards and super-app growth strategy."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_1700_safaricom_my_safari_2026',
    '2026-12-22T17:18:00.000Z',
    '2026-12-22T17:18:00.000Z',
    '2026-12-22T17:18:00.000Z'
  ),
  (
    'tt_20261222_1700_taiwan_vti_no_dividend_etf',
    '2026-12-22:TW:taiwan-vti-no-dividend-etf',
    'TW',
    'taiwan-vti-no-dividend-etf',
    'etf 不配 息',
    '科技投资',
    '500+',
    500,
    88,
    '[{"title":"台版 VTI 全市場不配息 ETF 規則出爐，最快 2027 年 Q1 掛牌","url":"https://www.storm.mg/article/11193469","source":"風傳媒","snippet":"Taiwan Index Plus unveils the all-market core index covering over 98% market cap with automatic dividend reinvestment."},{"title":"不配息全市場 ETF 來了！分析師點出兩大結構隱憂","url":"https://fnc.ebc.net.tw/fncnews/stock/224866","source":"東森電視","snippet":"Analysts highlight TSMC''s 40%+ single-stock weight alongside early-stage expense ratio and small-cap tracking error risks."},{"title":"台股全市場核心指數公布，不配息複利模式掀討論","url":"https://www.mirrormedia.mg/external/setn_1957197","source":"鏡週刊Mirror Media","snippet":"Coverage of investor debate comparing accumulating all-market ETFs with dividend-paying funds."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_1700_taiwan_vti_no_dividend_etf',
    '2026-12-22T17:19:00.000Z',
    '2026-12-22T17:19:00.000Z',
    '2026-12-22T17:19:00.000Z'
  ),
  (
    'tt_20261222_1700_ai_aurora_space_weather',
    '2026-12-22:IN:ai-northern-lights-space-weather',
    'IN',
    'ai-northern-lights-space-weather',
    'northern lights',
    '科学计算',
    '200+',
    200,
    86,
    '[{"title":"Will we ever be able to accurately predict the northern lights?","url":"https://www.space.com/stargazing/auroras/will-we-ever-be-able-to-accurately-predict-the-northern-lights","source":"Space.com","snippet":"Scientists explain that while AI accelerates geomagnetic modeling, sparse upstream space-weather observations remain the true bottleneck."},{"title":"Northern lights forecast: NOAA year-end geomagnetic activity alert","url":"https://m.economictimes.com/news/international/world-news/northern-lights-forecast-want-to-spot-the-aurora-across-the-us-find-out-where-to-look-when-to-step-outside-how-to-improve-your-chances/articleshow/136921216.cms","source":"The Economic Times","snippet":"Coverage of NOAA''s year-end aurora alert and the stakes for LEO satellite constellations, GPS, and power grids."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_1700_ai_aurora_space_weather',
    '2026-12-22T17:20:00.000Z',
    '2026-12-22T17:20:00.000Z',
    '2026-12-22T17:20:00.000Z'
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
