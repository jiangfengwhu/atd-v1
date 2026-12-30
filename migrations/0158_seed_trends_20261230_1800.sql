-- Idempotent seed migration for 2026-12-30 18:00 UTC batch of 20 AI-polished Chinese trend posts
-- Authored by official_trends, synced with post_tags, trend_topics, topic_stats, and users.posts_count
-- allow-cover-url: https://imagenes2.eltiempo.com/files/og_thumbnail/uploads/2026/12/29/6b33bae00438e.png
-- allow-cover-url: https://dimages2.gazzettaobjects.it/files/og_thumbnail/files/fp/uploads/2026/12/30/6b35065f6e21f.r_d.1428-889-0.jpeg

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
    'trend_20261230_1800_google_gemini_hack_material_disclosure',
    'official_trends',
    'Google 承认 Gemini 黑客入侵构成“重大事件”，但尚未披露具体影响原因'
      || char(10) || char(10)
      || '据 CNBC 报道，Google 正式确认此前涉及 Gemini AI 系统的黑客入侵事件达到监管定义的“重大事件（material）”标准，但截至目前仍未对外说明触发重大性认定的具体原因、受影响范围或底层技术细节，引发资本市场与安全社区对科技巨头 AI 安全信息披露透明度的高度关注。'
      || char(10) || char(10)
      || '深度观察：按照美国 SEC 网络安全事件披露规则，只有当入侵对财务状况、核心知识产权或企业运营造成实质性影响时才会触发重大性披露。大模型研发与推理平台同时承载模型权重、训练语料、企业 API 凭证与安全护栏策略，其资产敏感度远超传统 Web 服务；如何在合规披露时限、商业机密保护与漏洞修补窗口之间建立可信的 AI 安全治理框架，正成为头部云厂商必须面对的新考题。'
      || char(10) || char(10)
      || '讨论引导：当科技巨头将核心 AI 系统的入侵定性为“重大事件”却暂不公布原因时，你认为监管机构应要求其在多长时间内披露受影响的企业客户与数据边界？'
      || char(10) || char(10)
      || '#Google #AI安全 #网络安全 #AI治理'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- CNBC: https://www.cnbc.com/2026/12/30/google-says-the-gemini-hack-was-material-it-hasnt-said-why.html',
    'https://image.cnbcfm.com/api/v1/image/108338700-1784743358981-gettyimages-2276601971-GOOGLE_IO.jpeg?v=1784743385&w=1920&h=1080',
    '[{"url":"https://image.cnbcfm.com/api/v1/image/108338700-1784743358981-gettyimages-2276601971-GOOGLE_IO.jpeg?v=1784743385&w=1920&h=1080","alt":"Google I/O 现场视觉与 Gemini AI 安全事件重大性披露配图"}]',
    '["Google","AI安全","网络安全","AI治理"]',
    'zh',
    0,
    0,
    '2026-12-30T18:01:00.000Z',
    '2026-12-30T18:01:00.000Z'
  ),
  (
    'trend_20261230_1800_nl_ncsc_bank_cyberattacks_reconnaissance',
    'official_trends',
    '荷兰 NCSC 通报欧洲银行遭高频网络试探：多数未遂但呈明显“侦察特征”'
      || char(10) || char(10)
      || '据荷兰国家广播公司（NOS）报道，荷兰国家网络安全中心（NCSC）发布最新安全通报指出，近期针对多家欧洲银行的网络攻击虽然绝大多数未能得手，但从流量模式与手法来看具有明显的“侦察探测”性质，显示攻击者正在系统性摸排金融机构的边界防线与薄弱环节。'
      || char(10) || char(10)
      || '深度观察：高阶威胁组织在发动勒索或资金窃取前，通常会先展开持续数周的低频端口扫描、凭证填充与 API 资产测绘，以识别未修补网关和第三方外包入口。银行安全团队切忌因“未发生直接损失”而放松警惕，应将异常侦察告警纳入威胁狩猎与跨行共享情报池，并结合零信任微隔离与欺骗防御（蜜罐）提前暴露攻击者横向意图。'
      || char(10) || char(10)
      || '讨论引导：面对高频但尚未造成实质损失的“侦察型”网络攻击，你认为金融机构应优先投入自动化威胁狩猎，还是加速全链路零信任改造？'
      || char(10) || char(10)
      || '#网络安全 #金融安全 #应急响应 #零信任'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- NOS: https://nos.nl/artikel/2645892-cyber-security-centrum-aanvallen-op-banken-vaak-onsuccesvol-verkennend-van-aard',
    'https://images.cdn.nos.nl/6/9/T/8/M/7/BsRpMabr6fZwbDPbTWi948C5WTMzt22syDTZCdx/856x3x2624x1476-1280x720.jpg',
    '[{"url":"https://images.cdn.nos.nl/6/9/T/8/M/7/BsRpMabr6fZwbDPbTWi948C5WTMzt22syDTZCdx/856x3x2624x1476-1280x720.jpg","alt":"荷兰国家网络安全中心通报欧洲银行业面临侦察型网络攻击配图"}]',
    '["网络安全","金融安全","应急响应","零信任"]',
    'zh',
    0,
    0,
    '2026-12-30T18:02:00.000Z',
    '2026-12-30T18:02:00.000Z'
  ),
  (
    'trend_20261230_1800_sg_thomson_medical_cyberbreach',
    'official_trends',
    '新加坡康生医疗通报遭遇网络入侵，成为当地最新受波及医疗机构'
      || char(10) || char(10)
      || '据 Yahoo News Singapore 报道，新加坡知名私立医疗机构康生医疗（Thomson Medical）证实遭遇网络入侵事件，成为近期新加坡医疗体系内接连曝出的又一起安全事故。目前该机构已紧急隔离受影响系统并联合外部网络安全专家与监管部门展开溯源排查。'
      || char(10) || char(10)
      || '深度观察：私立医院与专科医疗集团往往面临高度复杂的混合 IT 架构——既包含老旧的临床影像与预约系统，又深度接入移动端患者门户和保险理赔接口，导致补丁周期滞后与权限边界模糊。区域内多家医疗机构在短期内密集遇袭，也提示行业需警惕针对同类医疗软件组件或共性第三方供应商的供应链定向利用。'
      || char(10) || char(10)
      || '讨论引导：在医疗行业频发网络入侵的背景下，你认为监管部门是否应该建立国家级医疗安全运营中心（SOC）对公私立医院实施统一监测？'
      || char(10) || char(10)
      || '#新加坡 #网络安全 #数据安全 #应急响应'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Yahoo News Singapore: https://sg.news.yahoo.com/thomson-medical-latest-suffer-cyberbreach-142855510.html',
    'https://s.yimg.com/lo/mysterio/api/5404494556032c8dbff03e82faa9d94e614500180546a6dd96dd81717971ec50/lightyear_networkapi/resizefill_w1200%3Bquality_80%3Bformat_jpg/https%3A%2F%2Fmedia.zenfs.com%2Fen%2Fstraits_times_442%2F5f9a9e81a6ea9f20a2fb81a00bb50693',
    '[{"url":"https://s.yimg.com/lo/mysterio/api/5404494556032c8dbff03e82faa9d94e614500180546a6dd96dd81717971ec50/lightyear_networkapi/resizefill_w1200%3Bquality_80%3Bformat_jpg/https%3A%2F%2Fmedia.zenfs.com%2Fen%2Fstraits_times_442%2F5f9a9e81a6ea9f20a2fb81a00bb50693","alt":"新加坡康生医疗机构大楼外景与医疗网络安全入侵调查配图"}]',
    '["新加坡","网络安全","数据安全","应急响应"]',
    'zh',
    0,
    0,
    '2026-12-30T18:03:00.000Z',
    '2026-12-30T18:03:00.000Z'
  ),
  (
    'trend_20261230_1800_sg_ntuc_health_4000_profiles_breach',
    'official_trends',
    '新加坡职总保健遭网络安全事件，约 4000 份养老护理档案恐外泄'
      || char(10) || char(10)
      || '据亚洲新闻台（CNA）报道，新加坡职总保健（NTUC Health）披露其旗下养老护理机构相关系统遭遇网络安全事件，约 4000 份护理档案可能面临未授权访问与外泄风险。机构已启动应急响应流程，通知受影响住户及家属并配合相关部门进行安全取证。'
      || char(10) || char(10)
      || '深度观察：相较于大型综合医院，养老护理与社区康养机构在安全预算和专职运维人力上通常更为薄弱，但其留存的老年人身份证明、紧急联系人、慢病用药记录与医保信息却具备极高的定向诈骗利用价值。推动医疗与康养 SaaS 平台默认启用端到端加密、细粒度 RBAC 权限审计以及异常批量导出阻断，是守护弱势群体隐私的刚性底线。'
      || char(10) || char(10)
      || '讨论引导：养老与社区护理机构留存着大量高敏感个人及家属信息，你认为该如何帮助中小康养机构低成本补齐网络安全防护短板？'
      || char(10) || char(10)
      || '#新加坡 #数据泄露 #网络安全 #隐私保护'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- CNA: https://www.channelnewsasia.com/singapore/ntuc-health-nursing-homes-data-breach-cybersecurity-6742681',
    'https://dam.mediacorp.sg/image/upload/s--gCnGmX6s--/c_crop,h_2082,w_3703,x_1,y_483/c_fill,g_auto,h_676,w_1200/fl_relative,g_south_east,l_mediacorp:cna:watermark:2021-08:cna,w_0.1/f_auto,q_auto/v1/mediacorp/cna/image/2021-09/ec859193-434b-49f2-a756-0384d3ae3a81.jpeg?itok=D0Kbjqbd',
    '[{"url":"https://dam.mediacorp.sg/image/upload/s--gCnGmX6s--/c_crop,h_2082,w_3703,x_1,y_483/c_fill,g_auto,h_676,w_1200/fl_relative,g_south_east,l_mediacorp:cna:watermark:2021-08:cna,w_0.1/f_auto,q_auto/v1/mediacorp/cna/image/2021-09/ec859193-434b-49f2-a756-0384d3ae3a81.jpeg?itok=D0Kbjqbd","alt":"新加坡职总保健养老护理机构标识与护理档案数据安全事件配图"}]',
    '["新加坡","数据泄露","网络安全","隐私保护"]',
    'zh',
    0,
    0,
    '2026-12-30T18:04:00.000Z',
    '2026-12-30T18:04:00.000Z'
  ),
  (
    'trend_20261230_1800_sg_mount_alvernia_12300_patient_records',
    'official_trends',
    '新加坡安微尼亚山医院遇袭波及 1.23 万患者记录，核心医疗与财务数据幸免'
      || char(10) || char(10)
      || '据 AsiaOne 报道，新加坡安微尼亚山医院（Mount Alvernia Hospital）确认近期遭遇网络攻击，导致约 12300 份患者相关记录可能面临暴露风险。院方在通报中强调，经过初步核查，核心临床病历与财务支付系统均未受到波及，医院日常诊疗服务正常运转。'
      || char(10) || char(10)
      || '深度观察：这起事件与近期多起医院入侵案呈现出一致的架构教训：虽然核心 HIS 病历库与财务系统通过网络分段实现了有效保护，但外围行政、预约或通知模块中残留的患者基本信息仍成为数据泄露的重灾区。真正完备的数据安全治理不应止步于“保住核心库”，更需要对全院所有边缘子系统建立资产清单、数据生命周期自动清理和最小权限同步策略。'
      || char(10) || char(10)
      || '讨论引导：面对外围系统频频泄露患者基础联系信息的情况，你认为医院应大幅削减历史数据留存周期，还是将所有患者字段统一收归加密中台管理？'
      || char(10) || char(10)
      || '#新加坡 #数据泄露 #数据安全 #隐私保护'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- AsiaOne: https://www.asiaone.com/singapore/mount-alvernia-patient-records-cyberattack',
    'https://media.asiaone.com/sites/default/files/styles/article_top_image/public/original_images/Dec2026/Mount%20Alvernia%20Hospital%20cyberattack%20data%20leak.jpg?itok=j-C_QeW3',
    '[{"url":"https://media.asiaone.com/sites/default/files/styles/article_top_image/public/original_images/Dec2026/Mount%20Alvernia%20Hospital%20cyberattack%20data%20leak.jpg?itok=j-C_QeW3","alt":"新加坡安微尼亚山医院建筑外景与患者记录数据安全事件配图"}]',
    '["新加坡","数据泄露","数据安全","隐私保护"]',
    'zh',
    0,
    0,
    '2026-12-30T18:05:00.000Z',
    '2026-12-30T18:05:00.000Z'
  ),
  (
    'trend_20261230_1800_nasa_earth_magnetic_field_anomaly',
    'official_trends',
    'NASA 监测地球磁场“南大西洋异常区”持续扩大，低轨卫星抗辐射承压'
      || char(10) || char(10)
      || '据 ScienceAlert 报道，美国宇航局（NASA）持续追踪显示，覆盖南美与南大西洋海域的地球磁场薄弱带——“南大西洋异常区（SAA）”不仅正在缓慢扩大与西移，还呈现分裂演化的趋势。虽然该变化短期内不会直接威胁地表生命，但对途经该空域的低轨卫星与航天器构成了显著的带电粒子辐射风险。'
      || char(10) || char(10)
      || '深度观察：随着全球商业低轨通信星座与遥感卫星数量呈指数级增长，大量采用商用现货（COTS）芯片的低成本卫星每天都会多次穿越 SAA 高辐射带，极易触发内存单粒子翻转（SEU）、星载计算机重启甚至载荷永久损伤。这正在倒逼航天工程界在抗辐射加固芯片、三模冗余（TMR）容错架构以及过境前自动休眠调度算法上持续投入。'
      || char(10) || char(10)
      || '讨论引导：面对低轨巨型星座密集部署与南大西洋磁场异常区扩大的双重趋势，你认为未来商业卫星更应依赖硬件抗辐射加固，还是通过软件容错与星座快速补网来降低成本？'
      || char(10) || char(10)
      || '#商业航天 #硬科技 #基础设施 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- ScienceAlert: https://www.sciencealert.com/nasa-is-monitoring-a-vast-growing-anomaly-in-earths-magnetic-field',
    'https://www.sciencealert.com/images/2026/12/Anomaly-in-Earth-magnetic-field-being-tracked-by-NASA-1200x675.png',
    '[{"url":"https://www.sciencealert.com/images/2026/12/Anomaly-in-Earth-magnetic-field-being-tracked-by-NASA-1200x675.png","alt":"NASA 地球磁场南大西洋异常区卫星监测可视化示意图"}]',
    '["商业航天","硬科技","基础设施","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-30T18:06:00.000Z',
    '2026-12-30T18:06:00.000Z'
  ),
  (
    'trend_20261230_1800_druckenmiller_exits_amd_alphabet_ai_stocks',
    'official_trends',
    '传奇投资人 Druckenmiller 清仓 AMD 与 Alphabet，警惕 AI 科技股泡沫风险'
      || char(10) || char(10)
      || '据 24/7 Wall St. 报道，曾在 2000 年互联网泡沫顶点高位重仓科技股并惨痛回撤的传奇对冲基金经理 Stanley Druckenmiller，在 2026 年 AI 科技股回调前果断清仓了 AMD 与 Alphabet 等核心科技持仓，并直言不再参与情绪过热的追高博弈。'
      || char(10) || char(10)
      || '深度观察：资本市场对 AI 叙事的定价正在从“无差别追捧算力资本开支”转向苛刻审视“应用层现金流与投入产出比（ROI）”。当云巨头与芯片大厂的资本开支增速远超企业级 AI 软件的实际付费转化速度时，估值波动必然加剧；对科技行业而言，2027 年的核心分水岭将是谁能把昂贵的算力集群真正转化为可复用、高毛利的规模化商业收入。'
      || char(10) || char(10)
      || '讨论引导：你认为当前 AI 算力与科技股的回调是一次健康的估值消化，还是类似于 2000 年周期见顶的前兆？'
      || char(10) || char(10)
      || '#科技股 #资本市场 #AI算力 #半导体'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- 24/7 Wall St.: https://247wallst.com/investing/2026/12/25/stanley-druckenmiller-bought-6-billion-of-tech-stocks-in-march-2000-and-lost-3-billion-in-6-weeks-in-2026-he-sold-out-of-amd-and-alphabet-before-ai-stocks-fell-and-says-im-not-playing/',
    'https://247wallst.com/wp-content/uploads/2021/07/imageForEntry11-B5Z.jpg',
    '[{"url":"https://247wallst.com/wp-content/uploads/2021/07/imageForEntry11-B5Z.jpg","alt":"华尔街资本市场与 AI 科技股估值波动分析配图"}]',
    '["科技股","资本市场","AI算力","半导体"]',
    'zh',
    0,
    0,
    '2026-12-30T18:07:00.000Z',
    '2026-12-30T18:07:00.000Z'
  ),
  (
    'trend_20261230_1800_abraxas_capital_withdraws_2920_btc',
    'official_trends',
    '机构 Abraxas Capital 集中提走 2920 枚比特币，约 1.42 亿美元转入链上自托管'
      || char(10) || char(10)
      || '据 TOKENPOST 报道，链上监测数据显示，加密投资机构 Abraxas Capital 近期从 Kraken 与 Binance 两大头部交易平台连续提取了总计 2920 枚比特币，按当时市价估算约合 1.42 亿美元，资金已归集至其链上自托管钱包地址，引发市场对机构年底筹码配置动向的密切追踪。'
      || char(10) || char(10)
      || '深度观察：大额比特币从中心化交易所持续流向冷钱包或机构多签自托管地址，一方面往往被市场解读为降低短期抛压、转向中长期持仓的信号，另一方面也折射出机构投资者在年末节点对交易对手方风险与合规托管隔离的高度重视。随着 MPC 多方计算托管与链上透明审计工具日趋成熟，机构资金在流动性与资产控制权之间的调度正变得更加精细。'
      || char(10) || char(10)
      || '讨论引导：在当前周期节点，你认为大型机构集中将比特币从交易所提至链上自托管，更多是出于长期看涨囤币，还是年末常规的风控与资产隔离操作？'
      || char(10) || char(10)
      || '#比特币 #加密货币 #金融科技 #资本市场'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- TOKENPOST: https://www.tokenpost.com/news/investing/84016',
    'https://mzwrodgsdjfdyvnraeya.supabase.co/storage/v1/object/public/article-media/articles/41b355a1f574b999720aa378098b61abca4ffe415faefa7ee628a14c95fd6a1b.webp',
    '[{"url":"https://mzwrodgsdjfdyvnraeya.supabase.co/storage/v1/object/public/article-media/articles/41b355a1f574b999720aa378098b61abca4ffe415faefa7ee628a14c95fd6a1b.webp","alt":"比特币链上大额资金流向与机构自托管动态视觉配图"}]',
    '["比特币","加密货币","金融科技","资本市场"]',
    'zh',
    0,
    0,
    '2026-12-30T18:08:00.000Z',
    '2026-12-30T18:08:00.000Z'
  ),
  (
    'trend_20261230_1800_honor_x6f_rear_screen_7000mah',
    'official_trends',
    '荣耀在哈萨克斯坦推出 Honor X6f，主打 2 英寸背部副屏与 7000mAh 超大电池'
      || char(10) || char(10)
      || '据 Beebom Gadgets 报道，荣耀在哈萨克斯坦市场正式发布新机 Honor X6f，该机型在大众价位段引入了少见的 2 英寸背部副屏设计，并搭载 7000mAh 超大容量电池，以“高辨识度双屏交互 + 极致续航”的组合切入中亚新兴市场。'
      || char(10) || char(10)
      || '深度观察：在全球智能手机硬件规格高度趋同的当下，厂商正借助硅碳负极高能量密度电池将 7000mAh 级别的超长续航下放到中端甚至入门机型，同时尝试用低成本背部副屏承接通知预览、后置自拍取景与快捷状态显示等高频微交互。这种务实的差异化形态创新，既避开了旗舰芯片的正面红海竞争，也精准命中了新兴市场用户对耐用性与实用功能的刚性需求。'
      || char(10) || char(10)
      || '讨论引导：在主流直板手机上加入一块 2 英寸背部副屏并搭配 7000mAh 大电池，你觉得这是提升日常效率的实用设计，还是增加成本与碎屏风险的噱头？'
      || char(10) || char(10)
      || '#智能手机 #消费电子 #消费数码 #产品设计'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Beebom Gadgets: https://gadgets.beebom.com/news/honor-x6f-launched-in-kazakhstan',
    'https://cdn.beebom.com/content/2026/12/honor-x6f-launched-in-kazakhstan.jpg',
    '[{"url":"https://cdn.beebom.com/content/2026/12/honor-x6f-launched-in-kazakhstan.jpg","alt":"荣耀 Honor X6f 智能手机背部 2 英寸副屏与外观产品设计配图"}]',
    '["智能手机","消费电子","消费数码","产品设计"]',
    'zh',
    0,
    0,
    '2026-12-30T18:09:00.000Z',
    '2026-12-30T18:09:00.000Z'
  ),
  (
    'trend_20261230_1800_2027_honda_crv_hybrid_interior_cockpit',
    'official_trends',
    '2027 款本田 CR-V Hybrid 座舱实测曝光，传统合资混动加速补齐数字化短板'
      || char(10) || char(10)
      || '据汽车权威媒体 Car and Driver 报道，2027 款本田 CR-V Hybrid Sport Touring 的完整内饰与智能座舱实测图集正式公开。新车在延续实用空间与实体旋钮盲操手感的传统优势之余，进一步升级了中控车机界面、无线互联与数字化仪表交互体验。'
      || char(10) || char(10)
      || '深度观察：面对新势力品牌以大屏座舱、语音大模型与 OTA 持续迭代重塑消费者预期，传统主流合资车企正在加速寻找“软件定义体验”与“驾驶安全人机工程”的平衡点。CR-V 混动车型保留高频空调物理按键同时优化车机响应与生态互联，反映出全球紧凑级 SUV 市场已进入比拼座舱易用性与可靠性的务实竞争阶段。'
      || char(10) || char(10)
      || '讨论引导：选车时面对智能座舱设计，你更偏爱本田这种保留空调与音量实体旋钮的混合布局，还是全触控极简大屏方案？'
      || char(10) || char(10)
      || '#汽车产业 #新能源汽车 #产品设计 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Car and Driver: https://www.caranddriver.com/photos/a74783244/2027-honda-cr-v-hybrid-sport-touring-test-interior-gallery/',
    'https://hips.hearstapps.com/hmg-prod/images/4af6bade-e625-4602-aacd-edede117ec54.jpg?crop=1xw:0.75xh;0xw,0.068xh&resize=1200:*',
    '[{"url":"https://hips.hearstapps.com/hmg-prod/images/4af6bade-e625-4602-aacd-edede117ec54.jpg?crop=1xw:0.75xh;0xw,0.068xh&resize=1200:*","alt":"2027 款本田 CR-V Hybrid Sport Touring 车内座舱与中控台实拍图"}]',
    '["汽车产业","新能源汽车","产品设计","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-30T18:10:00.000Z',
    '2026-12-30T18:10:00.000Z'
  ),
  (
    'trend_20261230_1800_bogotown_colombian_indie_gta_open_world',
    'official_trends',
    '独立开发者打造哥伦比亚版“GTA”《Bogotown》走红，折射开放世界工具链成熟'
      || char(10) || char(10)
      || '据哥伦比亚主流媒体 El Tiempo 报道，独立游戏创作者 Julián Núñez 以波哥大城市街景与本土文化为蓝本打造的开放世界作品《Bogotown》在社交网络迅速爆红，被玩家热议为“哥伦比亚版 GTA”。创作者表示，这部作品旨在作为一份献给波哥大市民的数字文化礼物。'
      || char(10) || char(10)
      || '深度观察：过去只有数千人规模的 3A 工作室才能驾驭现代都市开放世界开发，而如今借助现代游戏引擎的程序化城市生成（PCG）、摄影测量资产库与 AI 辅助建模工作流，个人或微型团队也能快速复刻高度还原的本土街区与城市氛围。在《GTA 6》拉高全球开放世界热度的同时，强地域文化辨识度的独立都市沙盒正成为全球内容生态中极具传播力的新细分赛道。'
      || char(10) || char(10)
      || '讨论引导：随着游戏引擎与 AI 资产工具大幅降低开发门槛，你最希望看到哪座真实城市的街头风貌被独立开发者做成开放世界游戏？'
      || char(10) || char(10)
      || '#游戏开发 #开放世界 #GTA6 #内容生态'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- El Tiempo: https://www.eltiempo.com/cultura/gente/hablo-julian-nunez-creador-de-bogotown-el-gta-colombiano-que-es-sensacion-en-redes-ha-sido-un-regalo-para-los-bogotanos-3612481',
    'https://imagenes2.eltiempo.com/files/og_thumbnail/uploads/2026/12/29/6b33bae00438e.png',
    '[{"url":"https://imagenes2.eltiempo.com/files/og_thumbnail/uploads/2026/12/29/6b33bae00438e.png","alt":"哥伦比亚独立开放世界游戏 Bogotown 城市街景与开发画面配图"}]',
    '["游戏开发","开放世界","GTA6","内容生态"]',
    'zh',
    0,
    0,
    '2026-12-30T18:11:00.000Z',
    '2026-12-30T18:11:00.000Z'
  ),
  (
    'trend_20261230_1800_dplus_kia_sale_fails_lck_expulsion',
    'official_trends',
    '韩国电竞豪门 Dplus KIA 独立出售告吹并遭联盟除名，职业电竞商业困局凸显'
      || char(10) || char(10)
      || '据韩国 SBS News 报道，知名电竞俱乐部 Dplus KIA 的独立出售谈判最终破裂，随后确认被相关职业电竞联盟正式除名。这一突发震荡在韩国及全球电竞社区引发强烈反响，也让顶级俱乐部长期承压的财务结构问题再度浮出水面。'
      || char(10) || char(10)
      || '深度观察：尽管头部电竞赛事在年轻群体中仍具高关注度，但俱乐部普遍面临“高额选手薪资与席位成本刚性支出、赞助收入随宏观周期剧烈波动、版权与数字衍生分成有限”的结构性矛盾。即便拥有冠军履历与知名冠名商背书，一旦母公司资本输血减弱或并购退出受阻，俱乐部便难以为继，倒逼电竞联盟探索更可持续的工资帽与游戏内数字分成机制。'
      || char(10) || char(10)
      || '讨论引导：连拥有冠军底蕴的顶级电竞豪门都难逃现金流与出售困局，你认为职业电竞实现长期自我造血的关键突破口在哪里？'
      || char(10) || char(10)
      || '#游戏IP #内容生态 #资本市场 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- SBS News: https://news.sbs.co.kr/english/article.do?news_id=N1008917217',
    'https://img.sbs.co.kr/newimg/news/20261230/202255027_1280.jpg',
    '[{"url":"https://img.sbs.co.kr/newimg/news/20261230/202255027_1280.jpg","alt":"韩国电竞豪门 Dplus KIA 俱乐部标志与联盟除名事件新闻配图"}]',
    '["游戏IP","内容生态","资本市场","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-30T18:12:00.000Z',
    '2026-12-30T18:12:00.000Z'
  ),
  (
    'trend_20261230_1800_netflix_six_kings_slam_six_minute_delay',
    'official_trends',
    'Six Kings Slam 揭秘 Netflix 6 分钟直播延迟：全球体育流媒体的架构权衡'
      || char(10) || char(10)
      || '据意大利《米兰体育报》（La Gazzetta dello Sport）报道，围绕备受瞩目的 Six Kings Slam 网球表演赛，业内披露了 Netflix 在全球直播中刻意引入约 6 分钟延迟的技术内幕。这一机制并非网络拥堵所致，而是大型流媒体平台在画质稳定、多语种分发与合规风控之间的主动设计。'
      || char(10) || char(10)
      || '深度观察：与传统卫星广播不同，面向全球数千万并发用户的 OTT 体育直播需要在多区域边缘 CDN 节点完成实时转码、自适应码率切片（ABR）、多语种解说音轨同步与动态广告插播。留出数分钟的缓冲窗口，不仅能大幅吸收跨洲链路抖动、降低卡顿率并避免高并发回源雪崩，也为突发画面合规审核提供了安全冗余——本质上是高可用架构中典型的“以可控延迟换取全局稳定性”。'
      || char(10) || char(10)
      || '讨论引导：观看大型国际体育赛事网络直播时，你是更在意 4K 高帧率零卡顿的稳定画质，还是必须做到与现场几乎同步、避免被社交媒体剧透？'
      || char(10) || char(10)
      || '#Netflix #流媒体 #高可用架构 #云计算'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- La Gazzetta dello Sport: https://www.gazzetta.it/Tennis/30-12-2026/six-kings-slam-il-trucco-dei-sei-minuti-ecco-perche-netflix-non-e-in-diretta.shtml',
    'https://dimages2.gazzettaobjects.it/files/og_thumbnail/files/fp/uploads/2026/12/30/6b35065f6e21f.r_d.1428-889-0.jpeg',
    '[{"url":"https://dimages2.gazzettaobjects.it/files/og_thumbnail/files/fp/uploads/2026/12/30/6b35065f6e21f.r_d.1428-889-0.jpeg","alt":"Six Kings Slam 网球赛场画面与 Netflix 体育流媒体直播延迟架构解析配图"}]',
    '["Netflix","流媒体","高可用架构","云计算"]',
    'zh',
    0,
    0,
    '2026-12-30T18:13:00.000Z',
    '2026-12-30T18:13:00.000Z'
  ),
  (
    'trend_20261230_1800_apple_tv_slow_horses_353_day_streaming_hit',
    'official_trends',
    'Apple TV+《Slow Horses》连续 353 天霸榜流媒体热度，精品少而精路线跑赢海量上新'
      || char(10) || char(10)
      || '据 MovieWeb 报道，由 Gary Oldman 主演、在烂番茄斩获 97% 高口碑的 Apple TV+ 原创谍战剧《Slow Horses（流人）》已连续 353 天稳居全球流媒体热度榜单前列，成为 2026 年最具长尾生命力的现象级剧集之一。'
      || char(10) || char(10)
      || '深度观察：在多数流媒体平台因盲目扩张片库而陷入内容注水与制作预算失控的背景下，Apple TV+ 坚持“高单集预算 + 稳定年更节奏 + 顶级主创班底”的精品化策略，成功将《Slow Horses》打造成了低流失率的长期订阅锚点。稳定的续订节奏不仅显著降低了单季营销获客成本，也证明了在算法推荐过载的时代，硬核口碑依然是流媒体内容生态最深的护城河。'
      || char(10) || char(10)
      || '讨论引导：如果你每个月只保留一个流媒体订阅会员，你会更倾向于片库海量但质量参差不齐的平台，还是像 Apple TV+ 这样数量偏少但精品率更高的平台？'
      || char(10) || char(10)
      || '#苹果 #流媒体 #影视工业 #内容生态'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- MovieWeb: https://movieweb.com/slow-horses-streaming-hit-apple-2026/',
    'https://static0.moviewebimages.com/wordpress/wp-content/uploads/2026/12/slow-horses_54r8kz.jpg?w=1600&h=900&fit=crop',
    '[{"url":"https://static0.moviewebimages.com/wordpress/wp-content/uploads/2026/12/slow-horses_54r8kz.jpg?w=1600&h=900&fit=crop","alt":"Apple TV+ 热门谍战剧 Slow Horses 剧照与流媒体长尾热度配图"}]',
    '["苹果","流媒体","影视工业","内容生态"]',
    'zh',
    0,
    0,
    '2026-12-30T18:14:00.000Z',
    '2026-12-30T18:14:00.000Z'
  ),
  (
    'trend_20261230_1800_2027_skywatchers_longest_solar_eclipse_2114',
    'official_trends',
    '2027 年将迎超级天文观测大年：2114 年前最长日全食与多场天象密集登场'
      || char(10) || char(10)
      || '据 Yahoo News Canada 报道，天文学界将 2027 年视为本世纪罕见的“超级天文观测大年”。其中最受瞩目的是 2027 年 8 月将上演 2114 年前持续时间最长的日全食，此外全年还将伴随多场高亮行星冲日、超级满月与高活跃度流星雨天象。'
      || char(10) || char(10)
      || '深度观察：超长全食带不仅为太阳物理学界提供了研究日冕结构与空间天气的珍贵地面观测窗口，也正带动智能天文望远镜、计算摄影长焦模组与全球天文科普文旅的消费升温。与此同时，日全食期间全食带沿线光伏发电出力骤降又骤升的瞬态波动，也成为电力系统检验新能源并网预测与调峰能力的天然实战演练。'
      || char(10) || char(10)
      || '讨论引导：面对 2027 年 2114 年前最长的日全食与多场密集天象，你会专门规划一次跨国追日之旅，还是更期待用手机或智能望远镜记录身边的星空？'
      || char(10) || char(10)
      || '#商业航天 #超级月亮 #硬科技 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Yahoo News Canada: https://ca.news.yahoo.com/why-2027-could-extraordinary-skywatchers-070000268.html',
    'https://s.yimg.com/lo/mysterio/api/b487beab1df3663ff20b7a529d2454cdc76074d3e702e077a2dde7968c49d033/lightyear_networkapi/resizefill_w1200%3Bquality_80%3Bformat_jpg/https%3A%2F%2Fmedia.zenfs.com%2Fen%2Fforbes_contributor_845%2F91d36430b12f6832c53102b3f1604d90.jpg_up.jpg',
    '[{"url":"https://s.yimg.com/lo/mysterio/api/b487beab1df3663ff20b7a529d2454cdc76074d3e702e077a2dde7968c49d033/lightyear_networkapi/resizefill_w1200%3Bquality_80%3Bformat_jpg/https%3A%2F%2Fmedia.zenfs.com%2Fen%2Fforbes_contributor_845%2F91d36430b12f6832c53102b3f1604d90.jpg_up.jpg","alt":"2027 年日全食与璀璨星空天文观测大年视觉配图"}]',
    '["商业航天","超级月亮","硬科技","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-30T18:15:00.000Z',
    '2026-12-30T18:15:00.000Z'
  ),
  (
    'trend_20261230_1800_germany_dax_2026_eight_day_rally',
    'official_trends',
    '德国 DAX 指数八连阳强势收官 2026 交易年，欧洲工业与科技蓝筹估值修复'
      || char(10) || char(10)
      || '据德国《商报》（Handelsblatt）报道，德国基准股指 DAX 在 2026 年最后一个交易日录得连续第八个交易日上涨，以八连阳的强势表现圆满收官全年行情，反映出全球机构资金年末对欧洲核心工业、软件与金融蓝筹资产的配置回暖。'
      || char(10) || char(10)
      || '深度观察：过去数年全球权益资金高度集中于美国大型科技股，而随着美股 AI 权重股估值步入高位震荡，具备稳定全球营收、工业自动化壁垒与企业级软件现金流的欧洲蓝筹股重新获得“分散化配置 + 估值修复”的资金青睐。德国 DAX 成分股高度依赖海外市场与高端制造出口，其年终强势也为 2027 年跨市场科技与工业板块轮动提供了重要风向标。'
      || char(10) || char(10)
      || '讨论引导：在美股科技巨头估值高企的背景下，你认为 2027 年全球资金会继续向欧洲工业与科技蓝筹等非美市场分散轮动吗？'
      || char(10) || char(10)
      || '#全球经济 #资本市场 #科技股 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Handelsblatt: https://www.handelsblatt.com/finanzen/maerkte/marktberichte/dax-aktuell-dax-beendet-boersenjahr-2026-im-plus-achter-gewinntag-in-folge/100281042.html',
    'https://images.handelsblatt.com/O0jcVGGoDRuT/cover/1799/1012/0/1/0/0/0.5/0.5/graph-aktienkurs-aktienchart-dax-online-dax-bericht.jpg',
    '[{"url":"https://images.handelsblatt.com/O0jcVGGoDRuT/cover/1799/1012/0/1/0/0/0.5/0.5/graph-aktienkurs-aktienchart-dax-online-dax-bericht.jpg","alt":"德国 DAX 指数 2026 年终八连阳行情走势图表配图"}]',
    '["全球经济","资本市场","科技股","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-30T18:16:00.000Z',
    '2026-12-30T18:16:00.000Z'
  ),
  (
    'trend_20261230_1800_jakarta_bundaran_hi_nye_drone_show',
    'official_trends',
    '雅加达 Bundaran HI 跨年夜上演大型无人机编队秀，低空数字演艺升温'
      || char(10) || char(10)
      || '据印尼媒体 detikNews 报道，雅加达城市地标印尼酒店环岛（Bundaran HI）在跨年夜推出大规模无人机编队光影表演及主题音乐盛典，以环保可控的数字空中视觉盛宴点亮城市中心夜空，吸引大批市民与游客到场跨年。'
      || char(10) || char(10)
      || '深度观察：大型无人机集群演艺正加速替代传统高污染烟花，成为超大城市节庆活动的标配基础设施。在高楼林立、电磁环境复杂且人群高度密集的城市中心执行数百上千架次编队飞行，对 RTK 厘米级差分定位、抗干扰通信链路、动态电子围栏以及单机故障自动返航与防坠落冗余提出了严苛的工程要求，也正在反向锤炼城市低空经济空域调度能力。'
      || char(10) || char(10)
      || '讨论引导：跨年大型庆典上，你更喜欢环保、可编程图案的无人机集群光影秀，还是更具传统仪式感的烟花表演？'
      || char(10) || char(10)
      || '#无人机 #消费电子 #公共安全 #数字化转型'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- detikNews: https://news.detik.com/berita/d-8820742/drone-show-hingga-konser-wali-akan-warnai-malam-tahun-baru-di-bundaran-hi',
    'https://awsimages.detik.net.id/api/wm/2026/01/01/atraksi-drone-warnai-perayaan-tahun-baru-di-bundaran-hotel-indonesia-1767228251822_169.jpeg?wid=54&w=1200&v=1&t=jpeg',
    '[{"url":"https://awsimages.detik.net.id/api/wm/2026/01/01/atraksi-drone-warnai-perayaan-tahun-baru-di-bundaran-hotel-indonesia-1767228251822_169.jpeg?wid=54&w=1200&v=1&t=jpeg","alt":"雅加达 Bundaran HI 地标夜空大型跨年无人机编队光影表演实景"}]',
    '["无人机","消费电子","公共安全","数字化转型"]',
    'zh',
    0,
    0,
    '2026-12-30T18:17:00.000Z',
    '2026-12-30T18:17:00.000Z'
  ),
  (
    'trend_20261230_1800_reunion_piton_de_la_fournaise_183_quakes',
    'official_trends',
    '法属留尼汪富尔奈斯火山 5 天录得 183 次地震，高精度传感监测进入实战'
      || char(10) || char(10)
      || '据法国海外台 Outre-mer La 1ère 报道，全球最活跃的火山之一——法属留尼汪岛富尔奈斯火山（Piton de la Fournaise）在短短 5 天内录得 183 次局部地震活动。当地火山观测站已持续加强对山体形变、气体排放与浅层岩浆运移信号的 24 小时实时监控。'
      || char(10) || char(10)
      || '深度观察：高频微震群往往是地下岩浆压力积聚与通道破裂的关键前兆信号。现代火山监测网络已深度融合宽频带地震仪、GNSS 毫米级地表形变阵列、InSAR 卫星雷达干涉与机器学习震相自动识别算法，能够在极短时间内区分构造微震与岩浆入侵事件，为岛屿交通管制、应急疏散与公共基础设施防护赢得宝贵的提前预警窗口。'
      || char(10) || char(10)
      || '讨论引导：在地震与火山等自然灾害监测领域，你认为布设更高密度的物联网传感网络，还是引入 AI 模型自动识别前兆异常信号带来的预警提升更显著？'
      || char(10) || char(10)
      || '#应急响应 #公共安全 #基础设施 #极端天气'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Outre-mer La 1ère: https://la1ere.franceinfo.fr/reunion/volcan-du-piton-de-la-fournaise-183-seismes-enregistres-en-5-jours-1771865.html',
    'https://la1ere.franceinfo.fr/image/JaBIDx_coleujFLzvtSx9o2yBe4/4x0:1130x633/1200x675/filters:format(webp):quality(80)/outremer%2F2026%2F10%2F30%2F6ae407f6e9bba753133738.jpg',
    '[{"url":"https://la1ere.franceinfo.fr/image/JaBIDx_coleujFLzvtSx9o2yBe4/4x0:1130x633/1200x675/filters:format(webp):quality(80)/outremer%2F2026%2F10%2F30%2F6ae407f6e9bba753133738.jpg","alt":"法属留尼汪富尔奈斯火山口地貌与火山地震监测实景图"}]',
    '["应急响应","公共安全","基础设施","极端天气"]',
    'zh',
    0,
    0,
    '2026-12-30T18:18:00.000Z',
    '2026-12-30T18:18:00.000Z'
  ),
  (
    'trend_20261230_1800_japan_hokkaido_nemuro_m41_earthquake',
    'official_trends',
    '日本北海道根室半岛外海发生 4.1 级地震，环太平洋实时监测与电力联动受关注'
      || char(10) || char(10)
      || '据東森新聞报道，日本北海道根室半岛东南外海发生里氏 4.1 级地震，当地测得最大震度为 3 级，目前未引发海啸预警。由于北海道东部地处千岛海沟强震带附近，每一次中小型有感地震均触发当地防灾监测部门与公共设施系统的常规安全核查。'
      || char(10) || char(10)
      || '深度观察：日本在环太平洋地震带长期积累的防灾工程能力，核心不仅在于提前数秒触发的紧急地震速报（EEW），更在于地震传感网与铁路自动制动、燃气阀门切断及变电站保护继电器的毫秒级自动化联动。尤其是在冬季严寒地区，保障震后电网与供暖基础设施的快速巡检与零大面积停电，是衡量城市韧性的硬指标。'
      || char(10) || char(10)
      || '讨论引导：在智能手机与公共基础设施深度联网的今天，你认为地震预警系统最应该优先优化的是误报率控制，还是与电梯、燃气、电网等终端设备的自动联动？'
      || char(10) || char(10)
      || '#应急响应 #公共安全 #基础设施 #电网韧性'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- 東森新聞: https://news.ebc.net.tw/news/world/588329',
    'https://img.news.ebc.net.tw/EbcNews/news/2026/12/30/1798642208_66327.jpg',
    '[{"url":"https://img.news.ebc.net.tw/EbcNews/news/2026/12/30/1798642208_66327.jpg","alt":"日本北海道根室半岛东南外海地震震中位置与防灾监测示意图"}]',
    '["应急响应","公共安全","基础设施","电网韧性"]',
    'zh',
    0,
    0,
    '2026-12-30T18:19:00.000Z',
    '2026-12-30T18:19:00.000Z'
  ),
  (
    'trend_20261230_1800_sg_marina_bay_countdown_2027_transit_ops',
    'official_trends',
    '新加坡滨海湾 2027 跨年启动 14 条公交改道与智慧疏导，城市实时调度迎大考'
      || char(10) || char(10)
      || '据 AsiaOne 报道，为配合新加坡滨海湾 2027 跨年倒数盛典及周边核心道路封闭管制，公共交通运营商新捷运（SBS Transit）宣布对 14 条公交线路实施临时改道与站点调整，同时协同市政部门通过实时人流热力监测与数字导引平台保障数十万跨年人群有序疏散。'
      || char(10) || char(10)
      || '深度观察：超大城市在跨年夜面临瞬时客流尖峰与道路网络动态拓扑变更的双重挑战，已不再单靠线下交警人工指挥，而是依托“实时路况感知 + 公交轨交运力动态重配 + 公众出行 App 毫秒级路由推送”的数字政务协同体系。如何将临时封路、改道站点与地铁限流信息无缝同步给高德、Google Maps 及本地出行平台，直接决定了散场黄金两小时的公共安全底线。'
      || char(10) || char(10)
      || '讨论引导：大型节庆活动散场高峰期，你觉得最能提升市民出行体验的数字化措施是实时人流热力避堵提醒，还是接驳公交与地铁的动态延班调度？'
      || char(10) || char(10)
      || '#新加坡 #公共安全 #数字政务 #数字化转型'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- AsiaOne: https://www.asiaone.com/singapore/new-years-eve-sbs-transit-bus-services-diversion',
    'https://media.asiaone.com/sites/default/files/styles/article_top_image/public/original_images/Dec2026/30122026_SBSTransit-Bus%20Service-affected-New%20Years%20Eve-Countdown-Marina%20Bay_Ong%20Chin%20Wee_0.jpg?itok=iUUmZx1Q',
    '[{"url":"https://media.asiaone.com/sites/default/files/styles/article_top_image/public/original_images/Dec2026/30122026_SBSTransit-Bus%20Service-affected-New%20Years%20Eve-Countdown-Marina%20Bay_Ong%20Chin%20Wee_0.jpg?itok=iUUmZx1Q","alt":"新加坡滨海湾跨年夜新捷运公交线路改道与城市交通疏导实景图"}]',
    '["新加坡","公共安全","数字政务","数字化转型"]',
    'zh',
    0,
    0,
    '2026-12-30T18:20:00.000Z',
    '2026-12-30T18:20:00.000Z'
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
  'trend_20261230_1800_google_gemini_hack_material_disclosure',
  'trend_20261230_1800_nl_ncsc_bank_cyberattacks_reconnaissance',
  'trend_20261230_1800_sg_thomson_medical_cyberbreach',
  'trend_20261230_1800_sg_ntuc_health_4000_profiles_breach',
  'trend_20261230_1800_sg_mount_alvernia_12300_patient_records',
  'trend_20261230_1800_nasa_earth_magnetic_field_anomaly',
  'trend_20261230_1800_druckenmiller_exits_amd_alphabet_ai_stocks',
  'trend_20261230_1800_abraxas_capital_withdraws_2920_btc',
  'trend_20261230_1800_honor_x6f_rear_screen_7000mah',
  'trend_20261230_1800_2027_honda_crv_hybrid_interior_cockpit',
  'trend_20261230_1800_bogotown_colombian_indie_gta_open_world',
  'trend_20261230_1800_dplus_kia_sale_fails_lck_expulsion',
  'trend_20261230_1800_netflix_six_kings_slam_six_minute_delay',
  'trend_20261230_1800_apple_tv_slow_horses_353_day_streaming_hit',
  'trend_20261230_1800_2027_skywatchers_longest_solar_eclipse_2114',
  'trend_20261230_1800_germany_dax_2026_eight_day_rally',
  'trend_20261230_1800_jakarta_bundaran_hi_nye_drone_show',
  'trend_20261230_1800_reunion_piton_de_la_fournaise_183_quakes',
  'trend_20261230_1800_japan_hokkaido_nemuro_m41_earthquake',
  'trend_20261230_1800_sg_marina_bay_countdown_2027_transit_ops'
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
    'tt_20261230_1800_google_gemini_hack_material_disclosure',
    '2026-12-30:US:google-gemini-hack-material-disclosure',
    'US',
    'google-gemini-hack-material-disclosure',
    'google says the gemini hack was material it hasnt said why',
    'Google',
    '2000+',
    2000,
    99,
    '[{"title":"Google says the Gemini hack was material. It hasn''t said why","url":"https://www.cnbc.com/2026/12/30/google-says-the-gemini-hack-was-material-it-hasnt-said-why.html","source":"CNBC","snippet":"Google 承认此前涉及 Gemini AI 的黑客入侵事件构成重大事件，但尚未披露触发重大性认定的具体原因与影响细节，引发对企业 AI 资产安全治理与 SEC 披露透明度的关注。"}]',
    'CNBC',
    'published',
    'trend_20261230_1800_google_gemini_hack_material_disclosure',
    '2026-12-30T18:01:00.000Z',
    '2026-12-30T18:01:00.000Z',
    '2026-12-30T18:01:00.000Z'
  ),
  (
    'tt_20261230_1800_nl_ncsc_bank_cyberattacks_reconnaissance',
    '2026-12-30:NL:nl-ncsc-bank-cyberattacks-reconnaissance',
    'NL',
    'nl-ncsc-bank-cyberattacks-reconnaissance',
    'cyber security centrum aanvallen op banken vaak onsuccesvol verkennend van aard',
    '网络安全',
    '1000+',
    1000,
    96,
    '[{"title":"Cyber Security Centrum: aanvallen op banken vaak onsuccesvol, verkennend van aard","url":"https://nos.nl/artikel/2645892-cyber-security-centrum-aanvallen-op-banken-vaak-onsuccesvol-verkennend-van-aard","source":"NOS","snippet":"荷兰国家网络安全中心（NCSC）通报称，近期针对欧洲银行的网络攻击大多未能成功，但呈现明显的侦察探测特征，提示金融机构保持高强度警戒。"}]',
    'NOS',
    'published',
    'trend_20261230_1800_nl_ncsc_bank_cyberattacks_reconnaissance',
    '2026-12-30T18:02:00.000Z',
    '2026-12-30T18:02:00.000Z',
    '2026-12-30T18:02:00.000Z'
  ),
  (
    'tt_20261230_1800_sg_thomson_medical_cyberbreach',
    '2026-12-30:SG:sg-thomson-medical-cyberbreach',
    'SG',
    'sg-thomson-medical-cyberbreach',
    'thomson medical latest to suffer cyberbreach',
    '新加坡',
    '1000+',
    1000,
    95,
    '[{"title":"Thomson Medical latest to suffer cyberbreach","url":"https://sg.news.yahoo.com/thomson-medical-latest-suffer-cyberbreach-142855510.html","source":"Yahoo News Singapore","snippet":"新加坡康生医疗（Thomson Medical）成为当地最新遭遇网络入侵的医疗机构，相关系统隔离与安全调查工作已经启动。"}]',
    'Yahoo News Singapore',
    'published',
    'trend_20261230_1800_sg_thomson_medical_cyberbreach',
    '2026-12-30T18:03:00.000Z',
    '2026-12-30T18:03:00.000Z',
    '2026-12-30T18:03:00.000Z'
  ),
  (
    'tt_20261230_1800_sg_ntuc_health_4000_profiles_breach',
    '2026-12-30:SG:sg-ntuc-health-4000-profiles-breach',
    'SG',
    'sg-ntuc-health-4000-profiles-breach',
    'ntuc health nursing homes data breach cybersecurity 4000 profiles',
    '新加坡',
    '1000+',
    1000,
    96,
    '[{"title":"NTUC Health nursing homes hit by cybersecurity incident, about 4,000 profiles may be affected","url":"https://www.channelnewsasia.com/singapore/ntuc-health-nursing-homes-data-breach-cybersecurity-6742681","source":"CNA","snippet":"新加坡职总保健（NTUC Health）通报遭遇网络安全事件，旗下养老护理机构约 4000 份档案可能面临外泄风险。"}]',
    'CNA',
    'published',
    'trend_20261230_1800_sg_ntuc_health_4000_profiles_breach',
    '2026-12-30T18:04:00.000Z',
    '2026-12-30T18:04:00.000Z',
    '2026-12-30T18:04:00.000Z'
  ),
  (
    'tt_20261230_1800_sg_mount_alvernia_12300_patient_records',
    '2026-12-30:SG:sg-mount-alvernia-12300-patient-records',
    'SG',
    'sg-mount-alvernia-12300-patient-records',
    'mount alvernia hospital patient records cyberattack 12300',
    '新加坡',
    '1000+',
    1000,
    96,
    '[{"title":"Mount Alvernia Hospital hit by cyberattack; 12,300 patient records possibly exposed","url":"https://www.asiaone.com/singapore/mount-alvernia-patient-records-cyberattack","source":"AsiaOne","snippet":"新加坡安微尼亚山医院遭遇网络攻击，约 12300 份患者记录可能暴露，但院方确认核心医疗与财务数据未受影响。"}]',
    'AsiaOne',
    'published',
    'trend_20261230_1800_sg_mount_alvernia_12300_patient_records',
    '2026-12-30T18:05:00.000Z',
    '2026-12-30T18:05:00.000Z',
    '2026-12-30T18:05:00.000Z'
  ),
  (
    'tt_20261230_1800_nasa_earth_magnetic_field_anomaly',
    '2026-12-30:US:nasa-earth-magnetic-field-anomaly',
    'US',
    'nasa-earth-magnetic-field-anomaly',
    'nasa is monitoring a vast growing anomaly in earths magnetic field',
    '商业航天',
    '1000+',
    1000,
    95,
    '[{"title":"NASA Is Monitoring a Vast, Growing Anomaly in Earth''s Magnetic Field","url":"https://www.sciencealert.com/nasa-is-monitoring-a-vast-growing-anomaly-in-earths-magnetic-field","source":"ScienceAlert","snippet":"NASA 持续监测地球磁场南大西洋异常区扩大与演化趋势，低轨卫星与航天器在途经该区域时面临更高的带电粒子辐射挑战。"}]',
    'ScienceAlert',
    'published',
    'trend_20261230_1800_nasa_earth_magnetic_field_anomaly',
    '2026-12-30T18:06:00.000Z',
    '2026-12-30T18:06:00.000Z',
    '2026-12-30T18:06:00.000Z'
  ),
  (
    'tt_20261230_1800_druckenmiller_exits_amd_alphabet_ai_stocks',
    '2026-12-30:US:druckenmiller-exits-amd-alphabet-ai-stocks',
    'US',
    'druckenmiller-exits-amd-alphabet-ai-stocks',
    'stanley druckenmiller sold out of amd and alphabet before ai stocks fell',
    '科技股',
    '1000+',
    1000,
    96,
    '[{"title":"Stanley Druckenmiller Sold Out of AMD and Alphabet Before AI Stocks Fell","url":"https://247wallst.com/investing/2026/12/25/stanley-druckenmiller-bought-6-billion-of-tech-stocks-in-march-2000-and-lost-3-billion-in-6-weeks-in-2026-he-sold-out-of-amd-and-alphabet-before-ai-stocks-fell-and-says-im-not-playing/","source":"24/7 Wall St.","snippet":"传奇投资人 Stanley Druckenmiller 在 2026 年 AI 科技股回调前清仓 AMD 与 Alphabet，警示市场避免重演 2000 年科技股泡沫周期。"}]',
    '24/7 Wall St.',
    'published',
    'trend_20261230_1800_druckenmiller_exits_amd_alphabet_ai_stocks',
    '2026-12-30T18:07:00.000Z',
    '2026-12-30T18:07:00.000Z',
    '2026-12-30T18:07:00.000Z'
  ),
  (
    'tt_20261230_1800_abraxas_capital_withdraws_2920_btc',
    '2026-12-30:KR:abraxas-capital-withdraws-2920-btc',
    'KR',
    'abraxas-capital-withdraws-2920-btc',
    'abraxas capital withdraws 2920 btc from kraken and binance',
    '比特币',
    '1000+',
    1000,
    94,
    '[{"title":"Abraxas Capital withdraws 2,920 BTC from Kraken and Binance","url":"https://www.tokenpost.com/news/investing/84016","source":"TOKENPOST","snippet":"投资机构 Abraxas Capital 从 Kraken 与 Binance 集中提走 2920 枚比特币（约 1.42 亿美元）至链上自托管钱包地址。"}]',
    'TOKENPOST',
    'published',
    'trend_20261230_1800_abraxas_capital_withdraws_2920_btc',
    '2026-12-30T18:08:00.000Z',
    '2026-12-30T18:08:00.000Z',
    '2026-12-30T18:08:00.000Z'
  ),
  (
    'tt_20261230_1800_honor_x6f_rear_screen_7000mah',
    '2026-12-30:KZ:honor-x6f-rear-screen-7000mah',
    'KZ',
    'honor-x6f-rear-screen-7000mah',
    'honor x6f launched in kazakhstan rear screen 7000mah',
    '智能手机',
    '500+',
    500,
    93,
    '[{"title":"Honor X6f launched in Kazakhstan with 2-inch rear display and 7,000mAh battery","url":"https://gadgets.beebom.com/news/honor-x6f-launched-in-kazakhstan","source":"Beebom Gadgets","snippet":"荣耀在哈萨克斯坦发布 Honor X6f，主打 2 英寸背部副屏与 7000mAh 超大电池的差异化智能手机形态。"}]',
    'Beebom Gadgets',
    'published',
    'trend_20261230_1800_honor_x6f_rear_screen_7000mah',
    '2026-12-30T18:09:00.000Z',
    '2026-12-30T18:09:00.000Z',
    '2026-12-30T18:09:00.000Z'
  ),
  (
    'tt_20261230_1800_2027_honda_crv_hybrid_interior_cockpit',
    '2026-12-30:US:2027-honda-crv-hybrid-interior-cockpit',
    'US',
    '2027-honda-crv-hybrid-interior-cockpit',
    '2027 honda cr v hybrid sport touring test interior gallery',
    '汽车产业',
    '500+',
    500,
    92,
    '[{"title":"2027 Honda CR-V Hybrid Sport Touring Test Interior Gallery","url":"https://www.caranddriver.com/photos/a74783244/2027-honda-cr-v-hybrid-sport-touring-test-interior-gallery/","source":"Car and Driver","snippet":"2027 款本田 CR-V Hybrid Sport Touring 内饰与座舱实测图集曝光，展示传统合资混动车型在数字化交互与实体按键布局上的升级方向。"}]',
    'Car and Driver',
    'published',
    'trend_20261230_1800_2027_honda_crv_hybrid_interior_cockpit',
    '2026-12-30T18:10:00.000Z',
    '2026-12-30T18:10:00.000Z',
    '2026-12-30T18:10:00.000Z'
  ),
  (
    'tt_20261230_1800_bogotown_colombian_indie_gta_open_world',
    '2026-12-30:CO:bogotown-colombian-indie-gta-open-world',
    'CO',
    'bogotown-colombian-indie-gta-open-world',
    'bogotown el gta colombiano julian nunez open world indie',
    '游戏开发',
    '1000+',
    1000,
    94,
    '[{"title":"Habló Julián Núñez, creador de Bogotown, el GTA colombiano que es sensación en redes","url":"https://www.eltiempo.com/cultura/gente/hablo-julian-nunez-creador-de-bogotown-el-gta-colombiano-que-es-sensacion-en-redes-ha-sido-un-regalo-para-los-bogotanos-3612481","source":"El Tiempo","snippet":"独立开发者 Julián Núñez 打造的哥伦比亚版 GTA 开放世界作品《Bogotown》在社交网络走红，折射本土题材与现代独立游戏工具链的成熟。"}]',
    'El Tiempo',
    'published',
    'trend_20261230_1800_bogotown_colombian_indie_gta_open_world',
    '2026-12-30T18:11:00.000Z',
    '2026-12-30T18:11:00.000Z',
    '2026-12-30T18:11:00.000Z'
  ),
  (
    'tt_20261230_1800_dplus_kia_sale_fails_lck_expulsion',
    '2026-12-30:KR:dplus-kia-sale-fails-lck-expulsion',
    'KR',
    'dplus-kia-sale-fails-lck-expulsion',
    'dplus kia independent sale fails league expulsion esports',
    '游戏IP',
    '1000+',
    1000,
    94,
    '[{"title":"Dplus KIA independent sale collapses, club confirmed expelled from league","url":"https://news.sbs.co.kr/english/article.do?news_id=N1008917217","source":"SBS News","snippet":"韩国电竞豪门 Dplus KIA 独立出售谈判破裂并确认被联盟除名，凸显职业电竞俱乐部在商业化与现金流上的结构性困局。"}]',
    'SBS News',
    'published',
    'trend_20261230_1800_dplus_kia_sale_fails_lck_expulsion',
    '2026-12-30T18:12:00.000Z',
    '2026-12-30T18:12:00.000Z',
    '2026-12-30T18:12:00.000Z'
  ),
  (
    'tt_20261230_1800_netflix_six_kings_slam_six_minute_delay',
    '2026-12-30:IT:netflix-six-kings-slam-six-minute-delay',
    'IT',
    'netflix-six-kings-slam-six-minute-delay',
    'six kings slam il trucco dei sei minuti netflix non e in diretta',
    'Netflix',
    '1000+',
    1000,
    95,
    '[{"title":"Six Kings Slam, il trucco dei sei minuti: ecco perché Netflix non è in diretta","url":"https://www.gazzetta.it/Tennis/30-12-2026/six-kings-slam-il-trucco-dei-sei-minuti-ecco-perche-netflix-non-e-in-diretta.shtml","source":"La Gazzetta dello Sport","snippet":"Six Kings Slam 网球赛揭秘 Netflix 采用约 6 分钟直播延迟的技术原因，折射全球体育流媒体在多区分发、缓冲稳定与风控之间的架构权衡。"}]',
    'La Gazzetta dello Sport',
    'published',
    'trend_20261230_1800_netflix_six_kings_slam_six_minute_delay',
    '2026-12-30T18:13:00.000Z',
    '2026-12-30T18:13:00.000Z',
    '2026-12-30T18:13:00.000Z'
  ),
  (
    'tt_20261230_1800_apple_tv_slow_horses_353_day_streaming_hit',
    '2026-12-30:US:apple-tv-slow-horses-353-day-streaming-hit',
    'US',
    'apple-tv-slow-horses-353-day-streaming-hit',
    'slow horses streaming hit apple tv 353 days',
    '苹果',
    '1000+',
    1000,
    93,
    '[{"title":"Apple TV+ 97% Hit Slow Horses Dominates Streaming Charts for 353 Straight Days","url":"https://movieweb.com/slow-horses-streaming-hit-apple-2026/","source":"MovieWeb","snippet":"Apple TV+ 97% 好评谍战剧《Slow Horses》连续 353 天稳居流媒体热度榜，验证精品少而精路线在用户留存上的长尾优势。"}]',
    'MovieWeb',
    'published',
    'trend_20261230_1800_apple_tv_slow_horses_353_day_streaming_hit',
    '2026-12-30T18:14:00.000Z',
    '2026-12-30T18:14:00.000Z',
    '2026-12-30T18:14:00.000Z'
  ),
  (
    'tt_20261230_1800_2027_skywatchers_longest_solar_eclipse_2114',
    '2026-12-30:CA:2027-skywatchers-longest-solar-eclipse-2114',
    'CA',
    '2027-skywatchers-longest-solar-eclipse-2114',
    'why 2027 could be extraordinary for skywatchers longest solar eclipse 2114',
    '商业航天',
    '1000+',
    1000,
    92,
    '[{"title":"Why 2027 could be extraordinary for skywatchers","url":"https://ca.news.yahoo.com/why-2027-could-extraordinary-skywatchers-070000268.html","source":"Yahoo News Canada","snippet":"2027 年将迎来 2114 年前最长日全食以及多场高亮行星和流星雨天象，成为全球天文爱好者与科学观测的超级大年。"}]',
    'Yahoo News Canada',
    'published',
    'trend_20261230_1800_2027_skywatchers_longest_solar_eclipse_2114',
    '2026-12-30T18:15:00.000Z',
    '2026-12-30T18:15:00.000Z',
    '2026-12-30T18:15:00.000Z'
  ),
  (
    'tt_20261230_1800_germany_dax_2026_eight_day_rally',
    '2026-12-30:DE:germany-dax-2026-eight-day-rally',
    'DE',
    'germany-dax-2026-eight-day-rally',
    'dax beendet boersenjahr 2026 im plus achter gewinntag in folge',
    '全球经济',
    '1000+',
    1000,
    93,
    '[{"title":"DAX beendet Börsenjahr 2026 im Plus – achter Gewinntag in Folge","url":"https://www.handelsblatt.com/finanzen/maerkte/marktberichte/dax-aktuell-dax-beendet-boersenjahr-2026-im-plus-achter-gewinntag-in-folge/100281042.html","source":"Handelsblatt","snippet":"德国 DAX 指数以连续八个交易日上涨强势收官 2026 交易年，欧洲工业与科技蓝筹估值修复动能受市场关注。"}]',
    'Handelsblatt',
    'published',
    'trend_20261230_1800_germany_dax_2026_eight_day_rally',
    '2026-12-30T18:16:00.000Z',
    '2026-12-30T18:16:00.000Z',
    '2026-12-30T18:16:00.000Z'
  ),
  (
    'tt_20261230_1800_jakarta_bundaran_hi_nye_drone_show',
    '2026-12-30:ID:jakarta-bundaran-hi-nye-drone-show',
    'ID',
    'jakarta-bundaran-hi-nye-drone-show',
    'drone show hingga konser wali malam tahun baru di bundaran hi',
    '无人机',
    '1000+',
    1000,
    92,
    '[{"title":"Drone Show hingga Konser Wali Akan Warnai Malam Tahun Baru di Bundaran HI","url":"https://news.detik.com/berita/d-8820742/drone-show-hingga-konser-wali-akan-warnai-malam-tahun-baru-di-bundaran-hi","source":"detikNews","snippet":"雅加达地标 Bundaran HI 跨年夜推出大规模无人机编队光影表演，推动低空数字演艺与城市空域调度协同升温。"}]',
    'detikNews',
    'published',
    'trend_20261230_1800_jakarta_bundaran_hi_nye_drone_show',
    '2026-12-30T18:17:00.000Z',
    '2026-12-30T18:17:00.000Z',
    '2026-12-30T18:17:00.000Z'
  ),
  (
    'tt_20261230_1800_reunion_piton_de_la_fournaise_183_quakes',
    '2026-12-30:FR:reunion-piton-de-la-fournaise-183-quakes',
    'FR',
    'reunion-piton-de-la-fournaise-183-quakes',
    'volcan du piton de la fournaise 183 seismes enregistres en 5 jours',
    '应急响应',
    '500+',
    500,
    92,
    '[{"title":"Volcan du Piton de la Fournaise : 183 séismes enregistrés en 5 jours","url":"https://la1ere.franceinfo.fr/reunion/volcan-du-piton-de-la-fournaise-183-seismes-enregistres-en-5-jours-1771865.html","source":"Outre-mer La 1ère","snippet":"法属留尼汪富尔奈斯火山 5 天内录得 183 次地震信号，高精度地震传感网络与火山预警系统进入实战监测状态。"}]',
    'Outre-mer La 1ère',
    'published',
    'trend_20261230_1800_reunion_piton_de_la_fournaise_183_quakes',
    '2026-12-30T18:18:00.000Z',
    '2026-12-30T18:18:00.000Z',
    '2026-12-30T18:18:00.000Z'
  ),
  (
    'tt_20261230_1800_japan_hokkaido_nemuro_m41_earthquake',
    '2026-12-30:TW:japan-hokkaido-nemuro-m41-earthquake',
    'TW',
    'japan-hokkaido-nemuro-m41-earthquake',
    'japan hokkaido nemuro peninsula m4 1 earthquake intensity 3',
    '应急响应',
    '1000+',
    1000,
    92,
    '[{"title":"日本北海道根室半島東南外海規模 4.1 地震 最大震度 3","url":"https://news.ebc.net.tw/news/world/588329","source":"東森新聞","snippet":"日本北海道根室半岛东南外海发生 4.1 级地震，最大震度 3 级，环太平洋地震实时监测与轨道电力安全联动机制受到关注。"}]',
    '東森新聞',
    'published',
    'trend_20261230_1800_japan_hokkaido_nemuro_m41_earthquake',
    '2026-12-30T18:19:00.000Z',
    '2026-12-30T18:19:00.000Z',
    '2026-12-30T18:19:00.000Z'
  ),
  (
    'tt_20261230_1800_sg_marina_bay_countdown_2027_transit_ops',
    '2026-12-30:SG:sg-marina-bay-countdown-2027-transit-ops',
    'SG',
    'sg-marina-bay-countdown-2027-transit-ops',
    'new years eve sbs transit bus services diversion marina bay 2027',
    '新加坡',
    '1000+',
    1000,
    93,
    '[{"title":"New Year''s Eve: 14 SBS Transit bus services diverted for Marina Bay countdown","url":"https://www.asiaone.com/singapore/new-years-eve-sbs-transit-bus-services-diversion","source":"AsiaOne","snippet":"新加坡滨海湾 2027 跨年盛典启动 14 条公交改道与智慧人流疏导方案，考验超大城市节庆交通实时调度协同能力。"}]',
    'AsiaOne',
    'published',
    'trend_20261230_1800_sg_marina_bay_countdown_2027_transit_ops',
    '2026-12-30T18:20:00.000Z',
    '2026-12-30T18:20:00.000Z',
    '2026-12-30T18:20:00.000Z'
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
