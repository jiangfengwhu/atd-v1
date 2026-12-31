-- Idempotent seed migration for 2026-12-31 00:00 UTC batch of 20 AI-polished Chinese trend posts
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
    'trend_20261231_0000_spacex_tesla_anthropic_claude_agreement',
    'official_trends',
    '马斯克回应 SpaceX 使用 Claude 训练传闻，称特斯拉与 Anthropic 签有长期协议'
      || char(10) || char(10)
      || '据 Business Insider 报道，针对《纽约时报》称 SpaceX 曾私下使用 Anthropic 旗下 Claude 模型辅助训练 Grok 的报道，埃隆·马斯克公开作出回应，披露特斯拉早已与 Anthropic 签署长期人工智能合作协议，并围绕模型使用边界与商业条款争议展开隔空交锋。'
      || char(10) || char(10)
      || '深度观察：头部大模型厂商之间的竞争已从参数规模延伸至商业许可条款、API 蒸馏防线与跨公司合规边界。在多主体交叉持股与工程团队协作日益紧密的科技生态中，企业如何通过细粒度 API 审计日志、数据隔离网关与合规调用白名单界定“合法工程辅助”与“违约模型蒸馏”，正成为 AI 商业协议落地的核心治理难题。'
      || char(10) || char(10)
      || '讨论引导：在大模型服务条款普遍禁止“将输出用于训练竞品模型”的背景下，你认为跨公司共享工程工具链时应如何有效划定合规边界？'
      || char(10) || char(10)
      || '#Anthropic #Claude #特斯拉 #SpaceX'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Business Insider: https://www.businessinsider.com/tesla-anthropic-dispute-ai-agreement-elon-musk-spacex-nyt-report-2026-12',
    'https://i.insider.com/6b354fa0616bd8d572a4704d?width=1200&format=jpeg',
    '[{"url":"https://i.insider.com/6b354fa0616bd8d572a4704d?width=1200&format=jpeg","alt":"马斯克回应特斯拉与 Anthropic 长期 AI 协议及 SpaceX 相关争议新闻配图"}]',
    '["Anthropic","Claude","特斯拉","SpaceX"]',
    'zh',
    0,
    0,
    '2026-12-31T00:01:00.000Z',
    '2026-12-31T00:01:00.000Z'
  ),
  (
    'trend_20261231_0000_sg_spf_e_services_config_error_breach',
    'official_trends',
    '新加坡警察部队电子政务因承包商配置失误遭未授权访问，超 200 人信息受波及'
      || char(10) || char(10)
      || '据亚洲新闻台（CNA）报道，新加坡警察部队（SPF）披露其两项面向公众的电子政务服务因外部承包商在系统配置过程中出现失误，导致部分数据面临未授权访问风险，超过 200 名公众的个人信息受到波及。警方在发现异常后已紧急下线修复配置并启动问责审查。'
      || char(10) || char(10)
      || '深度观察：相较于高难度的零日漏洞利用，权限策略配置错误与第三方外包变更失控往往是数字政务系统最常见的薄弱环节。要防止单点人工误操作演变为公共信任危机，政务云基础设施必须全面推行基础设施即代码（IaC）策略校验、变更前自动化安全门禁（Policy-as-Code）以及对外包运维账号的最小权限与双人复核机制。'
      || char(10) || char(10)
      || '讨论引导：面对频繁因外包商配置失误引发的政务安全事故，你认为监管部门更应强化自动化配置审计工具，还是提高承包商违约问责标准？'
      || char(10) || char(10)
      || '#新加坡 #网络安全 #数据泄露 #数字政务'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- CNA: https://www.channelnewsasia.com/singapore/spf-e-services-cybersecurity-incident-personal-information-6743491',
    'https://dam.mediacorp.sg/image/upload/s---UlA7Tmh--/c_crop,h_1125,w_2000,x_0,y_123/c_fill,g_auto,h_676,w_1200/f_auto,q_auto/v1/mediacorp/cna/image/2026/12/30/spf-npp.jpeg?itok=p06FJBC6',
    '[{"url":"https://dam.mediacorp.sg/image/upload/s---UlA7Tmh--/c_crop,h_1125,w_2000,x_0,y_123/c_fill,g_auto,h_676,w_1200/f_auto,q_auto/v1/mediacorp/cna/image/2026/12/30/spf-npp.jpeg?itok=p06FJBC6","alt":"新加坡警察部队邻里警岗外景与电子政务网络安全通报配图"}]',
    '["新加坡","网络安全","数据泄露","数字政务"]',
    'zh',
    0,
    0,
    '2026-12-31T00:02:00.000Z',
    '2026-12-31T00:02:00.000Z'
  ),
  (
    'trend_20261231_0000_baylor_scott_white_7_9m_healthcare_breach',
    'official_trends',
    '美国医疗巨头 Baylor Scott & White 通报数据泄露，近 790 万民众信息曝光'
      || char(10) || char(10)
      || '据 KWTX 报道，美国得克萨斯州最大非营利医疗体系之一 Baylor Scott & White Health 正式通报一起重大数据泄露事件，近 790 万名得州居民的个人身份与健康相关信息可能遭到曝光，成为年末美国医疗健康领域影响范围最广的隐私安全事件之一。'
      || char(10) || char(10)
      || '深度观察：大型区域医疗集团在多年并购扩张过程中，往往沉淀了海量跨院区历史病历、医保结算与患者身份主数据，一旦集中式数据湖或第三方接口出现访问控制缺口，便会产生千万级的级联泄露放大效应。医疗 IT 架构亟需将字段级加密、数据脱敏分级存储与异常批量查询实时熔断作为默认基线，而非事后补救手段。'
      || char(10) || char(10)
      || '讨论引导：近 800 万级医疗隐私泄露再次敲响警钟，你认为医疗机构在数据安全上最迫切需要落实的是强制字段加密，还是严格限制历史患者数据的留存年限？'
      || char(10) || char(10)
      || '#数据泄露 #网络安全 #数据安全 #隐私保护'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- KWTX: https://www.kwtx.com/2026/12/30/cbs-texas-personal-information-nearly-8-million-texans-exposed-baylor-scott-white-data-breach/',
    'https://gray-kwtx-prod.gtv-cdn.com/resizer/v2/C7K22I75QJBVRA5VF7NOKR2RB4.jpg?auth=bb86513190c0d76c629656da493de3d1f77e09aab8dcbb962d3f88a1c36ffff9&width=1200&height=600&smart=true',
    '[{"url":"https://gray-kwtx-prod.gtv-cdn.com/resizer/v2/C7K22I75QJBVRA5VF7NOKR2RB4.jpg?auth=bb86513190c0d76c629656da493de3d1f77e09aab8dcbb962d3f88a1c36ffff9&width=1200&height=600&smart=true","alt":"美国 Baylor Scott & White 医疗体系近 790 万人数据泄露事件新闻配图"}]',
    '["数据泄露","网络安全","数据安全","隐私保护"]',
    'zh',
    0,
    0,
    '2026-12-31T00:03:00.000Z',
    '2026-12-31T00:03:00.000Z'
  ),
  (
    'trend_20261231_0000_hyundai_kia_80m_engine_fire_settlement',
    'official_trends',
    '现代与起亚就发动机起火隐患达成 8000 万美元和解，汽车安全合规再敲警钟'
      || char(10) || char(10)
      || '据 KCRG 报道，现代汽车（Hyundai）与起亚（Kia）围绕多款车型长期存在的发动机故障及起火安全隐患，与美国多州总检察长达成总额达 8000 万美元的跨州和解协议，仅艾奥瓦州就有超过 700 名车主将获得相应赔偿与维修补偿。'
      || char(10) || char(10)
      || '深度观察：这起耗时多年、代价高昂的跨州和解暴露出传统汽车产业链在关键动力总成质量追溯、早期故障遥测预警以及召回响应透明度上的系统性短板。随着软件定义汽车与车联网远程诊断普及，车企能否建立覆盖二级/三级零部件供应商的批次级数字孪生台账，并在异常热失控或机油压力偏离阶段通过云端主动预警，将直接决定品牌合规成本与公共安全底线。'
      || char(10) || char(10)
      || '讨论引导：无论是燃油车发动机隐患还是电动车电池热失控，你认为监管机构是否应该要求车企强制公开核心安全故障的实时云端监测统计数据？'
      || char(10) || char(10)
      || '#汽车产业 #公共安全 #行业观察 #供应链安全'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- KCRG: https://www.kcrg.com/2026/12/30/more-than-700-iowans-will-get-part-hyundai-kia-settlement/',
    'https://gray-kcrg-prod.gtv-cdn.com/resizer/v2/VQOTPJJ6CJABPIGSTJHCSAWZTM.png?auth=a8bdfa8d761cd38afe6f808576163d17f1f96e57f0b900aa107a2069d46aaf46&width=1200&height=600&smart=false&focal=432%2C170',
    '[{"url":"https://gray-kcrg-prod.gtv-cdn.com/resizer/v2/VQOTPJJ6CJABPIGSTJHCSAWZTM.png?auth=a8bdfa8d761cd38afe6f808576163d17f1f96e57f0b900aa107a2069d46aaf46&width=1200&height=600&smart=false&focal=432%2C170","alt":"现代与起亚发动机起火隐患 8000 万美元跨州和解协议新闻配图"}]',
    '["汽车产业","公共安全","行业观察","供应链安全"]',
    'zh',
    0,
    0,
    '2026-12-31T00:04:00.000Z',
    '2026-12-31T00:04:00.000Z'
  ),
  (
    'trend_20261231_0000_ai_capitalism_democracy_governance_warning',
    'official_trends',
    '德国哲学家警示“AI 资本主义”权力集中风险，呼吁重构人工智能治理框架'
      || char(10) || char(10)
      || '据德国媒体 T-Online 报道，德国哲学家 Dorothea Winter 在最新访谈中发出警告，指出当前由少数算力巨头、基础模型垄断者与政治资本深度绑定形成的“AI 资本主义”，正在加剧公共议程与信息分发权力的高度集中，对现代民主制度与社会韧性构成深远挑战。'
      || char(10) || char(10)
      || '深度观察：人工智能治理早已超越单纯的“模型防幻觉”或“内容过滤”技术范畴，演变为涵盖算力基础设施开放度、基础模型算法审计透明度与公共数字空间多元性的制度博弈。如何在鼓励前沿大模型创新的同时，通过开源生态制衡、独立第三方红队评估及跨国治理协定防止少数平台垄断全社会认知入口，将成为 2027 年全球科技政策的核心议题。'
      || char(10) || char(10)
      || '讨论引导：面对算力与基础模型向少数科技巨头高度集中的趋势，你认为更有力的制衡手段是强化反垄断立法，还是由公共资金支持高质量开源基础模型？'
      || char(10) || char(10)
      || '#人工智能 #AI治理 #AI安全 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- T-Online: https://www.t-online.de/nachrichten/ausland/krisen/id_101521236/gefahr-durch-ki-und-donald-trump-verheerend-fuer-die-interessen-der-usa-.html',
    'https://images.t-online.de/2026/12/pTNVKZdbBjPX/925x83:1890x1063/fit-in/1200x0/donald-trump-mit-elon-musk-und-jensen-huang-die-philosophin-dorothea-winter-warnt-vor-der-gefahr-fuer-die-demokratie-durch-die-ki.jpg',
    '[{"url":"https://images.t-online.de/2026/12/pTNVKZdbBjPX/925x83:1890x1063/fit-in/1200x0/donald-trump-mit-elon-musk-und-jensen-huang-die-philosophin-dorothea-winter-warnt-vor-der-gefahr-fuer-die-demokratie-durch-die-ki.jpg","alt":"德国哲学家警示 AI 资本主义权力集中与人工智能治理风险新闻配图"}]',
    '["人工智能","AI治理","AI安全","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-31T00:05:00.000Z',
    '2026-12-31T00:05:00.000Z'
  ),
  (
    'trend_20261231_0000_fed_minutes_rate_hike_signals_2027',
    'official_trends',
    '美联储 12 月纪要释放后续加息信号且不排除更大动作，高利率冲击科技估值'
      || char(10) || char(10)
      || '据 CNBC 报道，美联储公布的 12 月联邦公开市场委员会（FOMC）会议纪要显示，多位决策官员认为后续仍需进一步加息以遏制顽固通胀压力，且部分官员对采取更大幅度的紧缩动作持开放态度，强鹰派信号迅速引发全球债市与科技股重新定价。'
      || char(10) || char(10)
      || '深度观察：高利率环境持续时间超预期，对长久期科技资产与重资本开支的 AI 基础设施投资构成直接估值折现压力。一方面，一级市场风险投资与初创企业融资门槛进一步抬升，倒逼 AI 应用层加速验证正向现金流；另一方面，金融科技与量化资管平台也面临更高的宏观因子波动率，对实时风控引擎和跨资产流动性定价提出了更严苛的要求。'
      || char(10) || char(10)
      || '讨论引导：在美联储释放进一步加息预期的宏观背景下，你认为 2027 年资金会继续抱团具备强劲自由现金流的科技巨头，还是会转向防御性价值板块？'
      || char(10) || char(10)
      || '#全球经济 #资本市场 #科技股 #金融科技'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- CNBC: https://www.cnbc.com/2026/12/30/fed-officials-see-more-rate-hikes-ahead-with-some-open-to-bigger-moves-minutes-show.html',
    'https://image.cnbcfm.com/api/v1/image/108567671-1796847003198-gettyimages-2308477161-AFP_E2239B4.jpeg?v=1796847026&w=1920&h=1080',
    '[{"url":"https://image.cnbcfm.com/api/v1/image/108567671-1796847003198-gettyimages-2308477161-AFP_E2239B4.jpeg?v=1796847026&w=1920&h=1080","alt":"美联储 12 月会议纪要释放加息预期与货币政策新闻发布会配图"}]',
    '["全球经济","资本市场","科技股","金融科技"]',
    'zh',
    0,
    0,
    '2026-12-31T00:06:00.000Z',
    '2026-12-31T00:06:00.000Z'
  ),
  (
    'trend_20261231_0000_cnbc_2026_final_trading_day_stock_futures',
    'official_trends',
    '2026 最后一个交易日美股期货走平，科技股在年末流动性收紧下静待开年方向'
      || char(10) || char(10)
      || '据 CNBC 报道，在 2026 年最后一个交易日来临之际，美股三大股指期货整体维持窄幅走平格局。面对年末假期成交量萎缩与宏观利率预期博弈，华尔街机构资金普遍采取观望姿态，科技权重股与大盘在收官阶段等待 2027 年首周新的流动性与财报指引。'
      || char(10) || char(10)
      || '深度观察：年末收官交易日往往伴随着机构调仓、税务亏损收割（Tax-Loss Harvesting）以及做市商流动性收缩，盘口深度变浅极易放大单笔程序化大单的价格滑点。纵观 2026 全年，美股科技板块完成了从“纯概念算力狂热”向“盈利兑现与资本开支纪律”的深层换挡，2027 年开局的机构资金流向将成为检验科技主线成色的关键窗口。'
      || char(10) || char(10)
      || '讨论引导：回顾 2026 年美股与科技板块的起伏，你对 2027 年第一季度科技股走势持乐观、震荡还是谨慎态度？'
      || char(10) || char(10)
      || '#资本市场 #科技股 #全球经济 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- CNBC: https://www.cnbc.com/2026/12/30/stock-market-today-live-updates.html',
    'https://image.cnbcfm.com/api/v1/image/108576904-1798046336836-NYSE_Traders-OB-Photo-AS-20261222-PRESS-02.jpg?v=1798046422&w=1920&h=1080',
    '[{"url":"https://image.cnbcfm.com/api/v1/image/108576904-1798046336836-NYSE_Traders-OB-Photo-AS-20261222-PRESS-02.jpg?v=1798046422&w=1920&h=1080","alt":"纽约证券交易所交易大厅 2026 最后一个交易日现场实景配图"}]',
    '["资本市场","科技股","全球经济","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-31T00:07:00.000Z',
    '2026-12-31T00:07:00.000Z'
  ),
  (
    'trend_20261231_0000_twse_2026_year_end_closing_settlement',
    'official_trends',
    '2026 台股迎年度封关日：跨年连假致交割顺延至 1 月 5 日，半导体权值稳收官'
      || char(10) || char(10)
      || '据 Yahoo新聞 报道，台湾股市迎来 2026 年最后一个交易日（封关日）。受元旦跨年及周末连假安排影响，按照 T+2 结算规则，投资者于封关日买入的股票资金交割日将顺延至 2027 年 1 月 5 日，交易所与券商提醒市场参与者提前做好账户资金流动性安排。'
      || char(10) || char(10)
      || '深度观察：作为全球半导体制造与 AI 硬件供应链的核心晴雨表，台股封关日的资金承接力度不仅反映本地投资者风险偏好，也折射外资对先进制程与封装产能景气度的跨年押注。从金融工程视角看，跨年长假叠加 T+2 结算顺延对券商清算系统、保证金风控与跨行自动扣款作业提出了更高稳定性要求，也再次凸显全球资本市场向 T+1 乃至实时结算演进的长期趋势。'
      || char(10) || char(10)
      || '讨论引导：在全球主要市场陆续推进缩短股票结算周期（如 T+1）的背景下，你认为更短的交割周期对个人投资者资金效率与风控是利大于弊吗？'
      || char(10) || char(10)
      || '#资本市场 #半导体 #金融科技 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Yahoo新聞: https://tw.news.yahoo.com/2026%E5%8F%B0%E8%82%A1%E4%BB%8A%E5%B0%81%E9%97%9C-%E4%BB%8A%E5%A4%A9%E8%B2%B7%E8%82%A1%E7%A5%A8%E8%A6%81%E7%AD%89%E5%88%B01%E6%9C%885%E6%97%A5%E4%BA%A4%E5%89%B2-211000772.html',
    'https://s.yimg.com/lo/mysterio/api/52ed47459a4df4c5177161597e63a1487e51570463fbd81343f96ff1d24ae619/lightyear_networkapi/resizefill_w1200%3Bquality_80%3Bformat_jpg/https%3A%2F%2Fmedia.zenfs.com%2Fzh-tw%2Fsetn.com.tw%2F250d39f186707cf5c805a64e1189fb76.jpg',
    '[{"url":"https://s.yimg.com/lo/mysterio/api/52ed47459a4df4c5177161597e63a1487e51570463fbd81343f96ff1d24ae619/lightyear_networkapi/resizefill_w1200%3Bquality_80%3Bformat_jpg/https%3A%2F%2Fmedia.zenfs.com%2Fzh-tw%2Fsetn.com.tw%2F250d39f186707cf5c805a64e1189fb76.jpg","alt":"2026 台股年度封关日行情与股票交割结算日程新闻配图"}]',
    '["资本市场","半导体","金融科技","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-31T00:08:00.000Z',
    '2026-12-31T00:08:00.000Z'
  ),
  (
    'trend_20261231_0000_california_el_nino_new_year_storm_flooding',
    'official_trends',
    '厄尔尼诺强风暴逼近加州跨年夜，暴雨洪涝预警升级考验城市防灾与电网韧性'
      || char(10) || char(10)
      || '据《洛杉矶时报》（Los Angeles Times）报道，受强厄尔尼诺环流推动，一股携带充沛水汽的灾害性风暴系统正迅速逼近美国加州及洛杉矶大都会区，气象部门已针对跨年夜及元旦假期升级暴雨与城市洪涝预警，山体滑坡、道路积水及局部停电风险显著攀升。'
      || char(10) || char(10)
      || '深度观察：高频极端降水事件正在持续突破加州传统城市排水管网与架空配电线路的设计承载上限。面对“短时强降雨 + 山区泥石流 + 大风倒树断线”的复合灾害场景，现代城市韧性工程不仅依赖高分辨率数值气象预测，更需要配电网自动化故障隔离、分布式储能微电网兜底以及基于低洼路段传感器的实时交通封控协同。'
      || char(10) || char(10)
      || '讨论引导：面对日益频繁的跨年极端暴雨灾害，你认为大城市防灾基建应优先投入地下排水管网扩容，还是全面推进电力线路入地与社区微电网建设？'
      || char(10) || char(10)
      || '#极端天气 #公共安全 #基础设施 #电网韧性'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Los Angeles Times: https://www.latimes.com/california/story/2026-12-30/catastrophic-new-years-rain-california',
    'https://ca-times.brightspotcdn.com/dims4/default/d0216ec/2147483647/strip/true/crop/7796x4093+0+552/resize/1200x630!/quality/75/?url=https%3A%2F%2Fcalifornia-times-brightspot.s3.amazonaws.com%2Fa4%2Fda%2Ff99e411646628ba70c567652df23%2Fap26364177161860.jpg',
    '[{"url":"https://ca-times.brightspotcdn.com/dims4/default/d0216ec/2147483647/strip/true/crop/7796x4093+0+552/resize/1200x630!/quality/75/?url=https%3A%2F%2Fcalifornia-times-brightspot.s3.amazonaws.com%2Fa4%2Fda%2Ff99e411646628ba70c567652df23%2Fap26364177161860.jpg","alt":"美国加州跨年夜面临厄尔尼诺强风暴与暴雨洪涝预警实景配图"}]',
    '["极端天气","公共安全","基础设施","电网韧性"]',
    'zh',
    0,
    0,
    '2026-12-31T00:09:00.000Z',
    '2026-12-31T00:09:00.000Z'
  ),
  (
    'trend_20261231_0000_death_valley_winter_storm_flash_flood_warning',
    'official_trends',
    '美国死亡谷国家公园发布冬季风暴山洪预警，干旱地貌实时气象监测面临考验'
      || char(10) || char(10)
      || '据 Yahoo 报道，随着强冬季风暴携大范围降雨横扫美国西南部，北美最干旱地区之一的死亡谷国家公园（Death Valley National Park）紧急发布山洪暴发预警，提醒游客避开低洼峡谷与冲积扇区域，并做好部分园区道路随时封闭的应急准备。'
      || char(10) || char(10)
      || '深度观察：极端干旱荒漠地表土壤致密、几乎缺乏植被蓄水能力，哪怕中等强度降水也能在数十分钟内汇集成极具破坏力的瞬时山洪与碎屑流。在蜂窝网络覆盖稀薄的广袤国家公园内，如何结合卫星直连应急广播、太阳能低功耗河道水位传感节点与 AI 径流预测模型，在山洪抵达公路前向孤立区域游客推送精准避险告警，是气候科技落地荒野公共安全的关键课题。'
      || char(10) || char(10)
      || '讨论引导：在无手机信号的国家公园与野外景区，你认为手机卫星直连应急告警功能是否应该成为未来户外安全预警的标配通道？'
      || char(10) || char(10)
      || '#极端天气 #应急响应 #公共安全 #气候科技'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Yahoo: https://www.yahoo.com/news/weather-news/articles/death-valley-national-park-issues-165117666.html',
    'https://s.yimg.com/lo/mysterio/api/5a0236129443bed8537d18a63ffcbb2da16077240cc20ec8bdff17c978dc3604/lightyear_networkapi/resizefill_w1200%3Bquality_80%3Bformat_jpg/https%3A%2F%2Fmedia.zenfs.com%2Fen%2Fftw_outdoors_usa_today_article_609%2F833b8c33f6da1cd4e840c3617aa9d661.jpg_up.jpg',
    '[{"url":"https://s.yimg.com/lo/mysterio/api/5a0236129443bed8537d18a63ffcbb2da16077240cc20ec8bdff17c978dc3604/lightyear_networkapi/resizefill_w1200%3Bquality_80%3Bformat_jpg/https%3A%2F%2Fmedia.zenfs.com%2Fen%2Fftw_outdoors_usa_today_article_609%2F833b8c33f6da1cd4e840c3617aa9d661.jpg_up.jpg","alt":"美国死亡谷国家公园地貌与冬季风暴山洪预警新闻配图"}]',
    '["极端天气","应急响应","公共安全","气候科技"]',
    'zh',
    0,
    0,
    '2026-12-31T00:10:00.000Z',
    '2026-12-31T00:10:00.000Z'
  ),
  (
    'trend_20261231_0000_paso_robles_cancels_nye_storm_safety',
    'official_trends',
    '加州帕索罗布尔斯因强风暴取消跨年庆典，极端天气预警联动城市应急机制'
      || char(10) || char(10)
      || '据 KSBY News 报道，面对迅速逼近的强风暴及强风降雨风险，美国加州中部城市帕索罗布尔斯（Paso Robles）市政当局宣布提前取消原定的户外跨年夜大型庆典与篝火活动，以优先保障市民、游客及一线应急保障人员的公共安全。'
      || char(10) || char(10)
      || '深度观察：大型户外节庆活动的“提前熔断决策”往往面临文旅商业损失与公众安全风险之间的艰难权衡。随着高精短临气象预警（Nowcasting）与应急管理平台打通，越来越多中小城市正建立起量化触发阈值——当阵风风速、小时降雨量或闪电密度越过安全红线时自动启动分级取消与交通疏导预案，避免临时仓促疏散引发二次踩踏或次生事故。'
      || char(10) || char(10)
      || '讨论引导：当气象预报显示跨年或大型露天活动期间有强风暴风险时，你更支持城市管理部门提前一天果断取消，还是视当天临近天气再动态决定？'
      || char(10) || char(10)
      || '#极端天气 #公共安全 #应急响应 #基础设施'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- KSBY News: https://www.ksby.com/paso-robles/paso-robles-cancels-new-years-eve-celebration-as-powerful-storm-approaches',
    'https://ewscripps.brightspotcdn.com/dims4/default/48ec59a/2147483647/strip/true/crop/3000x1575+0+202/resize/1200x630!/quality/90/?url=http%3A%2F%2Fewscripps-brightspot.s3.amazonaws.com%2F4b%2F40%2F5668666a428e9a1d1a977731ab7a%2Fbonfire2.jpg',
    '[{"url":"https://ewscripps.brightspotcdn.com/dims4/default/48ec59a/2147483647/strip/true/crop/3000x1575+0+202/resize/1200x630!/quality/90/?url=http%3A%2F%2Fewscripps-brightspot.s3.amazonaws.com%2F4b%2F40%2F5668666a428e9a1d1a977731ab7a%2Fbonfire2.jpg","alt":"加州帕索罗布尔斯跨年篝火庆典因强风暴取消新闻配图"}]',
    '["极端天气","公共安全","应急响应","基础设施"]',
    'zh',
    0,
    0,
    '2026-12-31T00:11:00.000Z',
    '2026-12-31T00:11:00.000Z'
  ),
  (
    'trend_20261231_0000_storm_eric_france_rail_ferry_disruption',
    'official_trends',
    '风暴“Eric”席卷法国致铁路停运与渡轮取消，欧洲跨年轨道交通调度承压'
      || char(10) || char(10)
      || '据法国《费加罗报》（Le Figaro）报道，强风暴“Eric”携狂风暴雨侵袭法国多地，导致沿海海滩紧急关闭、多条跨海渡轮航线被迫取消，部分区域铁路干线也因倒树与供电故障中断运行，给年末跨年假期集中出行的欧洲旅客带来大面积延误。'
      || char(10) || char(10)
      || '深度观察：欧洲高度互联的跨国轨道交通与海陆联运网络在节假日处于满负荷运转状态，极端大风触发的接触网断电或轨旁异物入侵极易造成跨区域车底周转连锁瘫痪。强化轨旁风速传感器与列车运行图自动重排系统（TMS）的实时耦合，并向旅客手机端秒级推送替代接驳与退改签方案，已成为衡量现代交通基础设施抗冲击韧性的关键指标。'
      || char(10) || char(10)
      || '讨论引导：在节假日出行遭遇极端风暴导致铁路与渡轮大面积停运时，你认为交通运营商最应优先完善的是实时精准的延误预估推送，还是跨交通方式的自动联运改签？'
      || char(10) || char(10)
      || '#极端天气 #轨道交通 #基础设施 #应急响应'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Le Figaro: https://www.lefigaro.fr/voyages/conseils/plages-fermees-traversees-annulees-trains-a-l-arret-la-tempete-eric-contrarie-les-vacances-du-nouvel-an-20261230',
    'https://i.f1g.fr/media/cms/1200x630_crop/2026/12/30/5a2a771109726abdb5ddaf1b82d6fc56f5a6b50a8c2f32b0aa7f46bfec337541.JPG',
    '[{"url":"https://i.f1g.fr/media/cms/1200x630_crop/2026/12/30/5a2a771109726abdb5ddaf1b82d6fc56f5a6b50a8c2f32b0aa7f46bfec337541.JPG","alt":"风暴 Eric 袭击法国导致沿海封闭与铁路渡轮出行受阻新闻配图"}]',
    '["极端天气","轨道交通","基础设施","应急响应"]',
    'zh',
    0,
    0,
    '2026-12-31T00:12:00.000Z',
    '2026-12-31T00:12:00.000Z'
  ),
  (
    'trend_20261231_0000_apple_tv_stick_season_3_creator_update',
    'official_trends',
    'Apple TV+ 热播剧《Stick》主创披露第三季进展，精品长线排播巩固留存'
      || char(10) || char(10)
      || '据 ScreenRant 报道，Apple TV+ 备受好评的原创剧集《Stick》主创 Jason Keller 在最新采访中披露了第三季的创作进展与角色回归动向，引发剧迷对核心人物 Amanda 故事线延续的热议，也再次印证了该剧在苹果流媒体矩阵中的稳固人气。'
      || char(10) || char(10)
      || '深度观察：在流媒体行业普遍面临用户“看完即退订（Churn and Burn）”难题的周期里，Apple TV+ 正通过清晰的多季叙事规划与稳定回归节奏，把高口碑中体量原创剧集打造成低流失率的长期留存引擎。相较于一次性押注高风险天价特效大片，持续培育具备高角色粘性的长线剧集 IP，不仅能平滑年度制作现金流，也能显著提升订阅生命周期价值（LTV）。'
      || char(10) || char(10)
      || '讨论引导：追一部喜爱的流媒体原创剧集时，你能接受最长多久的季间等待周期？如果超过一年半才更新下一季，你还会继续保留该平台会员吗？'
      || char(10) || char(10)
      || '#苹果 #流媒体 #影视工业 #内容生态'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- ScreenRant: https://screenrant.com/stick-season-3-rhea-seehorn-amanda-return-future-update-jason-keller/',
    'https://static0.srcdn.com/wordpress/wp-content/uploads/2026/12/rhea-seehorn-s-amanda-smiling-sweetly-in-stick-season-2-2aa06e9960485dce308f8120952c5d03.jpg?w=1600&h=900&fit=crop',
    '[{"url":"https://static0.srcdn.com/wordpress/wp-content/uploads/2026/12/rhea-seehorn-s-amanda-smiling-sweetly-in-stick-season-2-2aa06e9960485dce308f8120952c5d03.jpg?w=1600&h=900&fit=crop","alt":"Apple TV+ 原创剧集 Stick 剧照与第三季主创回归进展新闻配图"}]',
    '["苹果","流媒体","影视工业","内容生态"]',
    'zh',
    0,
    0,
    '2026-12-31T00:13:00.000Z',
    '2026-12-31T00:13:00.000Z'
  ),
  (
    'trend_20261231_0000_prime_video_verity_streaming_number_one',
    'official_trends',
    '安妮·海瑟薇主演《Verity》上线 Prime Video 迅速登顶，流媒体窗口策略见效'
      || char(10) || char(10)
      || '据 MovieWeb 报道，由安妮·海瑟薇（Anne Hathaway）主演、改编自畅销悬疑小说的惊悚新片《Verity》在 12 月末登陆亚马逊 Prime Video 后迅速冲上平台观看榜单首位，凭借强劲的明星号召力与原著书迷基本盘点燃年末家庭观影热潮。'
      || char(10) || char(10)
      || '深度观察：好莱坞制片厂与大型流媒体平台正越来越精细地运筹“院线窗口期 + 年末假期流媒体上线”的接力发行模式。对于中等预算、强话题性与高社交讨论度的畅销书改编惊悚片而言，在院线完成第一波口碑发酵后精准卡位圣诞至跨年居家流量高峰上线，能够最大化摊薄宣发成本并直接拉动平台活跃时长与电商会员留存。'
      || char(10) || char(10)
      || '讨论引导：面对明星主演的热门悬疑惊悚新片，你会选择第一时间走进影院观影，还是等几周后直接在家里用流媒体平台观看？'
      || char(10) || char(10)
      || '#流媒体 #影视工业 #内容生态 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- MovieWeb: https://movieweb.com/verity-anne-hathaway-stream-prime-video-december-2026/',
    'https://static0.moviewebimages.com/wordpress/wp-content/uploads/2026/12/instar55838921.jpg?w=1600&h=900&fit=crop',
    '[{"url":"https://static0.moviewebimages.com/wordpress/wp-content/uploads/2026/12/instar55838921.jpg?w=1600&h=900&fit=crop","alt":"安妮海瑟薇主演惊悚片 Verity 上线 Prime Video 登顶榜单新闻配图"}]',
    '["流媒体","影视工业","内容生态","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-31T00:14:00.000Z',
    '2026-12-31T00:14:00.000Z'
  ),
  (
    'trend_20261231_0000_prime_video_beast_games_season_3_global',
    'official_trends',
    'Prime Video《Beast Games》第三季揭晓十强国家，创作者经济迈向全球化工业制作'
      || char(10) || char(10)
      || '据 The Direct 报道，亚马逊 Prime Video 头部大型竞技真人秀《Beast Games》第三季正式揭晓晋级十强的国家与核心参赛选手名单，跨国对抗赛制与高额奖金悬念在社交媒体引发全球观众密集讨论。'
      || char(10) || char(10)
      || '深度观察：《Beast Games》系列连续三季保持超高全球热度，标志着 YouTube 头部创作者驱动的“高节奏挑战类内容”已彻底完成向好莱坞级工业化制播体系的跃迁。通过引入多国选手代表队、同步多语种本地化字幕配音以及短视频二创切片分发，流媒体平台得以用低于传统科幻剧集的单集成本撬动跨洲社交裂变，正在重塑全球综艺内容生态的生产范式。'
      || char(10) || char(10)
      || '讨论引导：当顶级短视频/YouTube 创作者携高节奏玩法进军主流流媒体平台，你认为这种模式会长期取代传统电视台真人秀综艺吗？'
      || char(10) || char(10)
      || '#流媒体 #内容生态 #影视工业 #数字化转型'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- The Direct: https://thedirect.com/article/beast-games-season-3-top-ten-countries-players',
    'https://images.thedirect.com/media/article_full/beast3_1.jpg',
    '[{"url":"https://images.thedirect.com/media/article_full/beast3_1.jpg","alt":"Prime Video 竞技真人秀 Beast Games 第三季全球十强赛视觉配图"}]',
    '["流媒体","内容生态","影视工业","数字化转型"]',
    'zh',
    0,
    0,
    '2026-12-31T00:15:00.000Z',
    '2026-12-31T00:15:00.000Z'
  ),
  (
    'trend_20261231_0000_su57d_twin_seat_drone_control_ops',
    'official_trends',
    '俄罗斯测试双座版 Su-57D 隐身战机协同控制无人机，有人/无人编队架构受关注'
      || char(10) || char(10)
      || '据 Military Watch Magazine 报道，俄罗斯正在测试双座改进型 Su-57D 隐身战斗机作为空中战术指挥节点，由后座武器系统官专门负责多架无人作战飞机（UCAV）的协同任务调度与态势融合，标志着有人/无人编队协同（MUM-T）架构进入新的工程验证阶段。'
      || char(10) || char(10)
      || '深度观察：现代高强度空战电磁环境下，单座飞行员同时处理本机隐身突防与多架“忠诚僚机”任务分配面临极高认知过载。引入双座分工架构，本质上是在全自主 AI 决策尚未完全获得战场信任前的务实工程过渡：通过低截获概率定向数据链、机载边缘计算融合与半自主任务授权，在“人的战术判断”与“无人机的分布式感知/耗材优势”之间寻找最优解。'
      || char(10) || char(10)
      || '讨论引导：在有人机与无人机协同作战体系中，你认为未来主导趋势会是“双座有人机作为空中指挥官”，还是单座机直接依托高度自主的机载 AI 协同僚机？'
      || char(10) || char(10)
      || '#无人机 #硬科技 #航空出行 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Military Watch Magazine: https://militarywatchmagazine.com/article/russia-testing-su57d-drone-control',
    'https://militarywatchmagazine.com/storage/media/0026/26306/conversions/IMG_4948-og.jpg',
    '[{"url":"https://militarywatchmagazine.com/storage/media/0026/26306/conversions/IMG_4948-og.jpg","alt":"俄罗斯测试双座版 Su-57D 隐身战机执行无人机协同控制测试新闻配图"}]',
    '["无人机","硬科技","航空出行","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-31T00:16:00.000Z',
    '2026-12-31T00:16:00.000Z'
  ),
  (
    'trend_20261231_0000_russia_a50u_airborne_radar_fleet_crisis',
    'official_trends',
    '俄军仅存 6 架 A-50U 预警机承压，现代空中雷达传感网络与无人机攻防演进'
      || char(10) || char(10)
      || '据 Military Watch Magazine 报道，受高强度损耗与特种航空电子产能瓶颈制约，俄罗斯空天军目前可用 A-50U 空中预警机规模已缩减至约 6 架，大范围空情态势感知与低空目标探测网络面临严峻运维压力。'
      || char(10) || char(10)
      || '深度观察：传统大型预警机集成了高功率机载雷达、复杂信号处理阵与指挥通信中枢，单机制造成本高昂、航电升级周期漫长，在远程防空导弹与远程察打无人机普及的时代正成为高价值脆弱单点。这正在加速全球航空防务领域向“分布式传感网络”演进——即通过低轨遥感星座、高空长航时预警无人机与多平台无源雷达数据融合，以去中心化冗余替代单一大型平台。'
      || char(10) || char(10)
      || '讨论引导：在远程无人机与低轨卫星网络快速发展的今天，你认为传统大型载人空中预警机在未来十年内会被分布式无人传感网逐步取代吗？'
      || char(10) || char(10)
      || '#无人机 #硬科技 #基础设施 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Military Watch Magazine: https://militarywatchmagazine.com/article/russia-flying-radar-fleet-in-crisis-six-a50u',
    'https://militarywatchmagazine.com/storage/media/0026/26333/conversions/0f565e40c959ad3e-og.jpg',
    '[{"url":"https://militarywatchmagazine.com/storage/media/0026/26333/conversions/0f565e40c959ad3e-og.jpg","alt":"俄罗斯 A-50U 空中预警机机队规模承压与雷达传感网络分析配图"}]',
    '["无人机","硬科技","基础设施","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-31T00:17:00.000Z',
    '2026-12-31T00:17:00.000Z'
  ),
  (
    'trend_20261231_0000_egyptair_australia_long_haul_route',
    'official_trends',
    '埃及航空筹划开通直飞澳大利亚航线，中东—大洋洲长途航空网络竞争升级'
      || char(10) || char(10)
      || '据《悉尼先驱晨报》（SMH.com.au）报道，埃及航空（EgyptAir）正积极筹划开通连接开罗与澳大利亚的远程航线，试图借助新一代远程宽体机队切入澳洲往返欧洲及中东的高客流中转市场，打破海湾航司长期主导的“袋鼠航线”格局。'
      || char(10) || char(10)
      || '深度观察：超远程直飞与高效率枢纽中转的背后，本质是民航业在航油经济性、宽体机队利用率与数字化收益管理上的综合比拼。借助波音 787 与空客 A350 等新一代复材双发宽体机，原本缺乏直飞经济性的二线跨洲航点正具备商业可行性；而航司能否同步升级在线选座、动态票价算法与跨联盟行李追踪体验，将决定其在新航线能否真正扭转品牌口碑并留住高价值商务客源。'
      || char(10) || char(10)
      || '讨论引导：预订跨洲长途国际航班时，你会更看重直飞/少中转的时间效率、机上硬件与数字化服务口碑，还是优先选择票价更具竞争力的中转航司？'
      || char(10) || char(10)
      || '#航空出行 #全球经济 #数字化转型 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- SMH.com.au: https://www.smh.com.au/traveller/reviews-and-advice/egyptair-wants-to-fly-to-australia-the-airline-s-not-as-bad-as-its-reputation-20261229-p61oyx.html',
    'https://static.ffx.io/images/$zoom_0.46430000000000005%2C$multiply_0.7554%2C$ratio_1.777778%2C$width_1059%2C$x_0%2C$y_24/t_crop_custom/q_86%2Cf_auto/t_metro_traveller_no_label_no_age_social_wm/8aab09a0cdbfff218c7e194f4c00aa58879dd387',
    '[{"url":"https://static.ffx.io/images/$zoom_0.46430000000000005%2C$multiply_0.7554%2C$ratio_1.777778%2C$width_1059%2C$x_0%2C$y_24/t_crop_custom/q_86%2Cf_auto/t_metro_traveller_no_label_no_age_social_wm/8aab09a0cdbfff218c7e194f4c00aa58879dd387","alt":"埃及航空远程宽体客机筹划开通澳大利亚长途航线新闻配图"}]',
    '["航空出行","全球经济","数字化转型","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-31T00:18:00.000Z',
    '2026-12-31T00:18:00.000Z'
  ),
  (
    'trend_20261231_0000_vietnam_2027_household_business_tax_reform',
    'official_trends',
    '越南 2027 年起允许个体商户自主选择计税方式，财税数字化申报迎升级潮'
      || char(10) || char(10)
      || '据越南主流媒体《青年报》（Thanh Niên）报道，越南税务政策迎来重要调整：自 2027 年起，符合条件的个体工商户将拥有自主选择个人所得税计税方式的权利，不再受限于单一核定征收模式，此举旨在降低小微经营者税负摩擦并提升财税透明度。'
      || char(10) || char(10)
      || '深度观察：允许数百万个体商户在“按营收定额”与“按净利核算”之间自主切换，必然对基层电子发票普及率、移动端记账 SaaS 以及税务部门的实时稽核接口提出全新要求。随着东南亚数字政务与移动支付基础设施日趋完善，这类财税精细化改革正直接催生庞大的中小企业云财务、自动化报税与开放银行对账市场机遇。'
      || char(10) || char(10)
      || '讨论引导：在电子发票与移动支付高度普及的今天，你认为针对个体工商户推行更灵活的数字化自主计税，能有效减轻小微企业合规负担吗？'
      || char(10) || char(10)
      || '#数字政务 #数字化转型 #金融科技 #全球经济'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Thanh Niên: https://thanhnien.vn/ho-kinh-doanh-duoc-chon-cach-tinh-thue-185261230211043939.htm',
    'https://images2.thanhnien.vn/zoom/1200_630/528068263637045248/2026/12/30/tnw-hkd-co-quyen-lua-chon-hinh-thuc-dong-thue-thu-nhap-ca-nhan-tu-2027anh-ngnga-17986391465281855007400-59-0-699-1024-crop-17986391762611177419167-1798639201650771587854.jpg',
    '[{"url":"https://images2.thanhnien.vn/zoom/1200_630/528068263637045248/2026/12/30/tnw-hkd-co-quyen-lua-chon-hinh-thuc-dong-thue-thu-nhap-ca-nhan-tu-2027anh-ngnga-17986391465281855007400-59-0-699-1024-crop-17986391762611177419167-1798639201650771587854.jpg","alt":"越南 2027 年个体工商户自主计税改革与财税数字化申报新闻配图"}]',
    '["数字政务","数字化转型","金融科技","全球经济"]',
    'zh',
    0,
    0,
    '2026-12-31T00:19:00.000Z',
    '2026-12-31T00:19:00.000Z'
  ),
  (
    'trend_20261231_0000_google_spain_2026_year_in_search',
    'official_trends',
    'Google 2026 西班牙年度热搜揭晓：搜索趋势折射数字文化与跨代内容消费变迁'
      || char(10) || char(10)
      || '据西班牙媒体《加泰罗尼亚报》（El Periódico）报道，Google 正式发布 2026 年西班牙年度热搜趋势榜单，经典音乐人 Joan Manuel Serrat 意外登顶年度最受搜索歌手前列，凸显出在短视频流媒体主导的时代，经典文化符号与跨代际公众记忆仍具备强劲的搜索穿透力。'
      || char(10) || char(10)
      || '深度观察：尽管 AI 对话式搜索与社交平台内搜索正在分流传统网页查询，Google 年度热搜榜单依然是观察区域社会情绪与公共文化共振的高置信度样本。当算法推荐流不断强化信息茧房时，主动搜索行为反而成为衡量“真正破圈文化事件”的试金石——这也促使内容平台与数字发行商重新审视经典版权库的长尾复利与跨代际再分发价值。'
      || char(10) || char(10)
      || '讨论引导：在 AI 问答和短视频推荐越来越普及的 2026 年，你现在查热点新闻或文化人物时，最常使用的第一入口还是传统搜索引擎吗？'
      || char(10) || char(10)
      || '#Google #内容生态 #数字化转型 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- El Periódico: https://www.elperiodico.com/es/gente/20261230/google-2026-serrat-cantante-buscado-dv-137396693',
    'https://estaticos-cdn.prensaiberica.es/clip/d4172c10-e8e8-4e11-8606-6aabcd218fd2_16-9-discover-aspect-ratio_default_0.jpg',
    '[{"url":"https://estaticos-cdn.prensaiberica.es/clip/d4172c10-e8e8-4e11-8606-6aabcd218fd2_16-9-discover-aspect-ratio_default_0.jpg","alt":"Google 2026 西班牙年度热搜趋势榜单与数字文化人物新闻配图"}]',
    '["Google","内容生态","数字化转型","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-31T00:20:00.000Z',
    '2026-12-31T00:20:00.000Z'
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
  'trend_20261231_0000_spacex_tesla_anthropic_claude_agreement',
  'trend_20261231_0000_sg_spf_e_services_config_error_breach',
  'trend_20261231_0000_baylor_scott_white_7_9m_healthcare_breach',
  'trend_20261231_0000_hyundai_kia_80m_engine_fire_settlement',
  'trend_20261231_0000_ai_capitalism_democracy_governance_warning',
  'trend_20261231_0000_fed_minutes_rate_hike_signals_2027',
  'trend_20261231_0000_cnbc_2026_final_trading_day_stock_futures',
  'trend_20261231_0000_twse_2026_year_end_closing_settlement',
  'trend_20261231_0000_california_el_nino_new_year_storm_flooding',
  'trend_20261231_0000_death_valley_winter_storm_flash_flood_warning',
  'trend_20261231_0000_paso_robles_cancels_nye_storm_safety',
  'trend_20261231_0000_storm_eric_france_rail_ferry_disruption',
  'trend_20261231_0000_apple_tv_stick_season_3_creator_update',
  'trend_20261231_0000_prime_video_verity_streaming_number_one',
  'trend_20261231_0000_prime_video_beast_games_season_3_global',
  'trend_20261231_0000_su57d_twin_seat_drone_control_ops',
  'trend_20261231_0000_russia_a50u_airborne_radar_fleet_crisis',
  'trend_20261231_0000_egyptair_australia_long_haul_route',
  'trend_20261231_0000_vietnam_2027_household_business_tax_reform',
  'trend_20261231_0000_google_spain_2026_year_in_search'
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
    'tt_20261231_0000_spacex_tesla_anthropic_claude_agreement',
    '2026-12-31:US:spacex-tesla-anthropic-claude-agreement',
    'US',
    'spacex-tesla-anthropic-claude-agreement',
    'elon musk responds to spacex claude report tesla anthropic ai agreement',
    'Anthropic',
    '2000+',
    2000,
    99,
    '[{"title":"Elon Musk responds to SpaceX Claude report and says Tesla has a long-term AI agreement with Anthropic","url":"https://www.businessinsider.com/tesla-anthropic-dispute-ai-agreement-elon-musk-spacex-nyt-report-2026-12","source":"Business Insider","snippet":"马斯克回应 SpaceX 使用 Claude 训练 Grok 报道，称特斯拉早已与 Anthropic 签署长期 AI 协议，引发大模型商业许可边界讨论。"}]',
    'Business Insider',
    'published',
    'trend_20261231_0000_spacex_tesla_anthropic_claude_agreement',
    '2026-12-31T00:01:00.000Z',
    '2026-12-31T00:01:00.000Z',
    '2026-12-31T00:01:00.000Z'
  ),
  (
    'tt_20261231_0000_sg_spf_e_services_config_error_breach',
    '2026-12-31:SG:sg-spf-e-services-config-error-breach',
    'SG',
    'sg-spf-e-services-config-error-breach',
    'singapore police force e services cybersecurity incident personal information',
    '新加坡',
    '1000+',
    1000,
    97,
    '[{"title":"SPF e-services hit by cybersecurity incident due to vendor configuration error","url":"https://www.channelnewsasia.com/singapore/spf-e-services-cybersecurity-incident-personal-information-6743491","source":"CNA","snippet":"新加坡警察部队两项电子政务服务因承包商配置错误遭未授权访问，超 200 人个人信息受波及。"}]',
    'CNA',
    'published',
    'trend_20261231_0000_sg_spf_e_services_config_error_breach',
    '2026-12-31T00:02:00.000Z',
    '2026-12-31T00:02:00.000Z',
    '2026-12-31T00:02:00.000Z'
  ),
  (
    'tt_20261231_0000_baylor_scott_white_7_9m_healthcare_breach',
    '2026-12-31:US:baylor-scott-white-7-9m-healthcare-breach',
    'US',
    'baylor-scott-white-7-9m-healthcare-breach',
    'personal information nearly 8 million texans exposed baylor scott white data breach',
    '数据泄露',
    '2000+',
    2000,
    98,
    '[{"title":"Personal information of nearly 8 million Texans exposed in Baylor Scott & White data breach","url":"https://www.kwtx.com/2026/12/30/cbs-texas-personal-information-nearly-8-million-texans-exposed-baylor-scott-white-data-breach/","source":"KWTX","snippet":"美国大型医疗体系 Baylor Scott & White 通报数据泄露事件，近 790 万民众个人信息曝光。"}]',
    'KWTX',
    'published',
    'trend_20261231_0000_baylor_scott_white_7_9m_healthcare_breach',
    '2026-12-31T00:03:00.000Z',
    '2026-12-31T00:03:00.000Z',
    '2026-12-31T00:03:00.000Z'
  ),
  (
    'tt_20261231_0000_hyundai_kia_80m_engine_fire_settlement',
    '2026-12-31:US:hyundai-kia-80m-engine-fire-settlement',
    'US',
    'hyundai-kia-80m-engine-fire-settlement',
    'hyundai kia 80 million multistate engine fire settlement',
    '汽车产业',
    '1000+',
    1000,
    94,
    '[{"title":"More than 700 Iowans will get part of Hyundai-Kia $80M engine fire settlement","url":"https://www.kcrg.com/2026/12/30/more-than-700-iowans-will-get-part-hyundai-kia-settlement/","source":"KCRG","snippet":"现代与起亚就发动机起火隐患达成 8000 万美元跨州和解，车辆安全监测与合规治理再敲警钟。"}]',
    'KCRG',
    'published',
    'trend_20261231_0000_hyundai_kia_80m_engine_fire_settlement',
    '2026-12-31T00:04:00.000Z',
    '2026-12-31T00:04:00.000Z',
    '2026-12-31T00:04:00.000Z'
  ),
  (
    'tt_20261231_0000_ai_capitalism_democracy_governance_warning',
    '2026-12-31:DE:ai-capitalism-democracy-governance-warning',
    'DE',
    'ai-capitalism-democracy-governance-warning',
    'gefahr durch ki dorothea winter warns of ai capitalism democracy risk',
    '人工智能',
    '1000+',
    1000,
    95,
    '[{"title":"Philosophin Dorothea Winter warnt vor Gefahr fuer die Demokratie durch KI-Kapitalismus","url":"https://www.t-online.de/nachrichten/ausland/krisen/id_101521236/gefahr-durch-ki-und-donald-trump-verheerend-fuer-die-interessen-der-usa-.html","source":"T-Online","snippet":"德国哲学家 Dorothea Winter 警示 AI 资本主义权力集中与民主风险，呼吁完善人工智能治理框架。"}]',
    'T-Online',
    'published',
    'trend_20261231_0000_ai_capitalism_democracy_governance_warning',
    '2026-12-31T00:05:00.000Z',
    '2026-12-31T00:05:00.000Z',
    '2026-12-31T00:05:00.000Z'
  ),
  (
    'tt_20261231_0000_fed_minutes_rate_hike_signals_2027',
    '2026-12-31:US:fed-minutes-rate-hike-signals-2027',
    'US',
    'fed-minutes-rate-hike-signals-2027',
    'fed officials see more rate hikes ahead with some open to bigger moves minutes show',
    '全球经济',
    '2000+',
    2000,
    98,
    '[{"title":"Fed officials see more rate hikes ahead, with some open to bigger moves, minutes show","url":"https://www.cnbc.com/2026/12/30/fed-officials-see-more-rate-hikes-ahead-with-some-open-to-bigger-moves-minutes-show.html","source":"CNBC","snippet":"美联储 12 月会议纪要显示官员预期后续加息且不排除更大幅度动作，高利率预期冲击科技与资本市场。"}]',
    'CNBC',
    'published',
    'trend_20261231_0000_fed_minutes_rate_hike_signals_2027',
    '2026-12-31T00:06:00.000Z',
    '2026-12-31T00:06:00.000Z',
    '2026-12-31T00:06:00.000Z'
  ),
  (
    'tt_20261231_0000_cnbc_2026_final_trading_day_stock_futures',
    '2026-12-31:US:cnbc-2026-final-trading-day-stock-futures',
    'US',
    'cnbc-2026-final-trading-day-stock-futures',
    'stock market today live updates 2026 final trading day futures',
    '资本市场',
    '2000+',
    2000,
    95,
    '[{"title":"Stock market today: Live updates on the final trading day of 2026","url":"https://www.cnbc.com/2026/12/30/stock-market-today-live-updates.html","source":"CNBC","snippet":"2026 最后一个交易日美股期货走平，科技股与大盘在年末流动性收紧下静待新年开局。"}]',
    'CNBC',
    'published',
    'trend_20261231_0000_cnbc_2026_final_trading_day_stock_futures',
    '2026-12-31T00:07:00.000Z',
    '2026-12-31T00:07:00.000Z',
    '2026-12-31T00:07:00.000Z'
  ),
  (
    'tt_20261231_0000_twse_2026_year_end_closing_settlement',
    '2026-12-31:TW:twse-2026-year-end-closing-settlement',
    'TW',
    'twse-2026-year-end-closing-settlement',
    '2026 taiwan stock market year end closing settlement jan 5',
    '资本市场',
    '1000+',
    1000,
    94,
    '[{"title":"2026台股今封關 今天買股票要等到1月5日交割","url":"https://tw.news.yahoo.com/2026%E5%8F%B0%E8%82%A1%E4%BB%8A%E5%B0%81%E9%97%9C-%E4%BB%8A%E5%A4%A9%E8%B2%B7%E8%82%A1%E7%A5%A8%E8%A6%81%E7%AD%89%E5%88%B01%E6%9C%885%E6%97%A5%E4%BA%A4%E5%89%B2-211000772.html","source":"Yahoo新聞","snippet":"2026 台股迎年度封关日，跨年连假致股票交割顺延至 1 月 5 日，半导体权值与清算系统平稳收官。"}]',
    'Yahoo新聞',
    'published',
    'trend_20261231_0000_twse_2026_year_end_closing_settlement',
    '2026-12-31T00:08:00.000Z',
    '2026-12-31T00:08:00.000Z',
    '2026-12-31T00:08:00.000Z'
  ),
  (
    'tt_20261231_0000_california_el_nino_new_year_storm_flooding',
    '2026-12-31:US:california-el-nino-new-year-storm-flooding',
    'US',
    'california-el-nino-new-year-storm-flooding',
    'catastrophic new years rain california el nino storm flooding',
    '极端天气',
    '2000+',
    2000,
    96,
    '[{"title":"Catastrophic New Year''s rain threatens California as El Nino storm approaches","url":"https://www.latimes.com/california/story/2026-12-30/catastrophic-new-years-rain-california","source":"Los Angeles Times","snippet":"厄尔尼诺强风暴逼近加州与洛杉矶跨年夜，暴雨洪涝预警升级考验城市防灾与电网韧性。"}]',
    'Los Angeles Times',
    'published',
    'trend_20261231_0000_california_el_nino_new_year_storm_flooding',
    '2026-12-31T00:09:00.000Z',
    '2026-12-31T00:09:00.000Z',
    '2026-12-31T00:09:00.000Z'
  ),
  (
    'tt_20261231_0000_death_valley_winter_storm_flash_flood_warning',
    '2026-12-31:US:death-valley-winter-storm-flash-flood-warning',
    'US',
    'death-valley-winter-storm-flash-flood-warning',
    'death valley national park issues winter storm flash flood warning',
    '极端天气',
    '1000+',
    1000,
    93,
    '[{"title":"Death Valley National Park issues flash flood warning ahead of winter storm","url":"https://www.yahoo.com/news/weather-news/articles/death-valley-national-park-issues-165117666.html","source":"Yahoo","snippet":"美国死亡谷国家公园发布冬季风暴山洪预警，极端干旱地貌的实时气象与应急监测面临考验。"}]',
    'Yahoo',
    'published',
    'trend_20261231_0000_death_valley_winter_storm_flash_flood_warning',
    '2026-12-31T00:10:00.000Z',
    '2026-12-31T00:10:00.000Z',
    '2026-12-31T00:10:00.000Z'
  ),
  (
    'tt_20261231_0000_paso_robles_cancels_nye_storm_safety',
    '2026-12-31:US:paso-robles-cancels-nye-storm-safety',
    'US',
    'paso-robles-cancels-nye-storm-safety',
    'paso robles cancels new years eve celebration as powerful storm approaches',
    '极端天气',
    '1000+',
    1000,
    92,
    '[{"title":"Paso Robles cancels New Year''s Eve celebration as powerful storm approaches","url":"https://www.ksby.com/paso-robles/paso-robles-cancels-new-years-eve-celebration-as-powerful-storm-approaches","source":"KSBY News","snippet":"加州帕索罗布尔斯因强风暴逼近取消跨年庆典，极端天气预警联动城市公共安全应急机制。"}]',
    'KSBY News',
    'published',
    'trend_20261231_0000_paso_robles_cancels_nye_storm_safety',
    '2026-12-31T00:11:00.000Z',
    '2026-12-31T00:11:00.000Z',
    '2026-12-31T00:11:00.000Z'
  ),
  (
    'tt_20261231_0000_storm_eric_france_rail_ferry_disruption',
    '2026-12-31:FR:storm-eric-france-rail-ferry-disruption',
    'FR',
    'storm-eric-france-rail-ferry-disruption',
    'la tempete eric contrarie les vacances du nouvel an trains a l arret',
    '极端天气',
    '1000+',
    1000,
    94,
    '[{"title":"Plages fermees, traversees annulees, trains a l''arret : la tempete Eric contrarie les vacances du Nouvel An","url":"https://www.lefigaro.fr/voyages/conseils/plages-fermees-traversees-annulees-trains-a-l-arret-la-tempete-eric-contrarie-les-vacances-du-nouvel-an-20261230","source":"Le Figaro","snippet":"风暴 Eric 席卷法国引发铁路停运与渡轮取消，欧洲跨年轨道交通与气象联动调度承压。"}]',
    'Le Figaro',
    'published',
    'trend_20261231_0000_storm_eric_france_rail_ferry_disruption',
    '2026-12-31T00:12:00.000Z',
    '2026-12-31T00:12:00.000Z',
    '2026-12-31T00:12:00.000Z'
  ),
  (
    'tt_20261231_0000_apple_tv_stick_season_3_creator_update',
    '2026-12-31:US:apple-tv-stick-season-3-creator-update',
    'US',
    'apple-tv-stick-season-3-creator-update',
    'stick season 3 rhea seehorn amanda return future update jason keller',
    '苹果',
    '1000+',
    1000,
    92,
    '[{"title":"Stick Season 3 Update: Creator Jason Keller Addresses Rhea Seehorn''s Amanda Return","url":"https://screenrant.com/stick-season-3-rhea-seehorn-amanda-return-future-update-jason-keller/","source":"ScreenRant","snippet":"Apple TV+ 热播剧《Stick》主创披露第三季回归进展，精品原创长线排播巩固流媒体留存。"}]',
    'ScreenRant',
    'published',
    'trend_20261231_0000_apple_tv_stick_season_3_creator_update',
    '2026-12-31T00:13:00.000Z',
    '2026-12-31T00:13:00.000Z',
    '2026-12-31T00:13:00.000Z'
  ),
  (
    'tt_20261231_0000_prime_video_verity_streaming_number_one',
    '2026-12-31:US:prime-video-verity-streaming-number-one',
    'US',
    'prime-video-verity-streaming-number-one',
    'verity anne hathaway stream prime video december 2026 number one',
    '流媒体',
    '1000+',
    1000,
    92,
    '[{"title":"Anne Hathaway''s Verity Rockets to #1 on Prime Video Streaming Charts","url":"https://movieweb.com/verity-anne-hathaway-stream-prime-video-december-2026/","source":"MovieWeb","snippet":"安妮·海瑟薇主演惊悚片《Verity》上线 Prime Video 迅速登顶榜单，流媒体发行窗口期策略见效。"}]',
    'MovieWeb',
    'published',
    'trend_20261231_0000_prime_video_verity_streaming_number_one',
    '2026-12-31T00:14:00.000Z',
    '2026-12-31T00:14:00.000Z',
    '2026-12-31T00:14:00.000Z'
  ),
  (
    'tt_20261231_0000_prime_video_beast_games_season_3_global',
    '2026-12-31:US:prime-video-beast-games-season-3-global',
    'US',
    'prime-video-beast-games-season-3-global',
    'beast games season 3 top ten countries players prime video',
    '流媒体',
    '1000+',
    1000,
    93,
    '[{"title":"Beast Games Season 3 Reveals Top Ten Countries and Competing Players","url":"https://thedirect.com/article/beast-games-season-3-top-ten-countries-players","source":"The Direct","snippet":"Prime Video 真人秀《Beast Games》第三季揭晓十强国家与选手，创作者经济迈向全球化工业制作。"}]',
    'The Direct',
    'published',
    'trend_20261231_0000_prime_video_beast_games_season_3_global',
    '2026-12-31T00:15:00.000Z',
    '2026-12-31T00:15:00.000Z',
    '2026-12-31T00:15:00.000Z'
  ),
  (
    'tt_20261231_0000_su57d_twin_seat_drone_control_ops',
    '2026-12-31:US:su57d-twin-seat-drone-control-ops',
    'US',
    'su57d-twin-seat-drone-control-ops',
    'russia testing twin seat su 57d stealth fighter drone control',
    '无人机',
    '1000+',
    1000,
    94,
    '[{"title":"Russia Testing Twin-Seat Su-57D Stealth Fighter as Airborne Drone Control Node","url":"https://militarywatchmagazine.com/article/russia-testing-su57d-drone-control","source":"Military Watch Magazine","snippet":"俄罗斯测试双座版 Su-57D 隐身战机作为无人机协同指挥节点，有人/无人编队控制架构受关注。"}]',
    'Military Watch Magazine',
    'published',
    'trend_20261231_0000_su57d_twin_seat_drone_control_ops',
    '2026-12-31T00:16:00.000Z',
    '2026-12-31T00:16:00.000Z',
    '2026-12-31T00:16:00.000Z'
  ),
  (
    'tt_20261231_0000_russia_a50u_airborne_radar_fleet_crisis',
    '2026-12-31:US:russia-a50u-airborne-radar-fleet-crisis',
    'US',
    'russia-a50u-airborne-radar-fleet-crisis',
    'russia flying radar fleet in crisis six a 50u airborne early warning',
    '无人机',
    '1000+',
    1000,
    93,
    '[{"title":"Russia''s Flying Radar Fleet in Crisis With Only Six A-50U Aircraft Remaining","url":"https://militarywatchmagazine.com/article/russia-flying-radar-fleet-in-crisis-six-a50u","source":"Military Watch Magazine","snippet":"俄军仅存 6 架 A-50U 预警机承压，现代空中雷达传感网络与远程无人机攻防演进引发关注。"}]',
    'Military Watch Magazine',
    'published',
    'trend_20261231_0000_russia_a50u_airborne_radar_fleet_crisis',
    '2026-12-31T00:17:00.000Z',
    '2026-12-31T00:17:00.000Z',
    '2026-12-31T00:17:00.000Z'
  ),
  (
    'tt_20261231_0000_egyptair_australia_long_haul_route',
    '2026-12-31:AU:egyptair-australia-long-haul-route',
    'AU',
    'egyptair-australia-long-haul-route',
    'egyptair wants to fly to australia long haul route',
    '航空出行',
    '1000+',
    1000,
    92,
    '[{"title":"EgyptAir wants to fly to Australia: The airline''s not as bad as its reputation","url":"https://www.smh.com.au/traveller/reviews-and-advice/egyptair-wants-to-fly-to-australia-the-airline-s-not-as-bad-as-its-reputation-20261229-p61oyx.html","source":"SMH.com.au","snippet":"埃及航空筹划开通直飞澳大利亚航线，中东—大洋洲长途航空网络与宽体机队调度竞争升级。"}]',
    'SMH.com.au',
    'published',
    'trend_20261231_0000_egyptair_australia_long_haul_route',
    '2026-12-31T00:18:00.000Z',
    '2026-12-31T00:18:00.000Z',
    '2026-12-31T00:18:00.000Z'
  ),
  (
    'tt_20261231_0000_vietnam_2027_household_business_tax_reform',
    '2026-12-31:VN:vietnam-2027-household-business-tax-reform',
    'VN',
    'vietnam-2027-household-business-tax-reform',
    'ho kinh doanh duoc chon cach tinh thue tu 2027 vietnam',
    '数字政务',
    '1000+',
    1000,
    93,
    '[{"title":"Ho kinh doanh duoc chon cach tinh thue tu nam 2027","url":"https://thanhnien.vn/ho-kinh-doanh-duoc-chon-cach-tinh-thue-185261230211043939.htm","source":"Thanh Niên","snippet":"越南 2027 年起允许个体商户自主选择计税方式，财税数字化申报与政务系统迎升级潮。"}]',
    'Thanh Niên',
    'published',
    'trend_20261231_0000_vietnam_2027_household_business_tax_reform',
    '2026-12-31T00:19:00.000Z',
    '2026-12-31T00:19:00.000Z',
    '2026-12-31T00:19:00.000Z'
  ),
  (
    'tt_20261231_0000_google_spain_2026_year_in_search',
    '2026-12-31:ES:google-spain-2026-year-in-search',
    'ES',
    'google-spain-2026-year-in-search',
    'google 2026 serrat cantante buscado spain year in search',
    'Google',
    '1000+',
    1000,
    92,
    '[{"title":"Google 2026: Joan Manuel Serrat, entre los cantantes mas buscados en Espana","url":"https://www.elperiodico.com/es/gente/20261230/google-2026-serrat-cantante-buscado-dv-137396693","source":"El Periódico","snippet":"Google 2026 西班牙年度热搜趋势揭晓，搜索热度榜单折射数字文化与跨代内容消费变迁。"}]',
    'El Periódico',
    'published',
    'trend_20261231_0000_google_spain_2026_year_in_search',
    '2026-12-31T00:20:00.000Z',
    '2026-12-31T00:20:00.000Z',
    '2026-12-31T00:20:00.000Z'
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
