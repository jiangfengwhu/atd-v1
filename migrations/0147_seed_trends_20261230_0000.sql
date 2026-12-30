-- Idempotent seed migration for 2026-12-30 00:00 UTC batch of 20 AI-polished Chinese trend posts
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
    'trend_20261230_0000_google_gemini_restricts_math_cryptography_research',
    'official_trends',
    '继 Claude 之后，Google 限制 Gemini 参与可能威胁现代密码学的数学研究'
      || char(10) || char(10)
      || '据意大利科技媒体 DDay.it 报道，继 Anthropic 对 Claude 实施类似安全护栏后，Google 已在旗下 Gemini（Carbon 与 Neon 等模型）中启用新的安全过滤机制，限制用户利用大模型开展可能动摇主流加密体系的理论数学研究，即便相关推导尚不足以直接构成可执行的网络攻击。'
      || char(10) || char(10)
      || '深度观察：前沿推理模型在数论、代数与复杂约束求解上的能力跃迁，正在模糊“基础科研辅助”与“密码学攻击面发现”的边界。模型厂商主动在能力层前置安全策略，虽有助于降低零日级加密漏洞被批量自动化挖掘的风险，但也引发学术界对“过度审查合法密码学研究”的讨论，未来大概率会走向面向认证研究机构的白名单分级开放模式。'
      || char(10) || char(10)
      || '讨论引导：在大模型数学推理能力持续增强的背景下，你认为对密码学相关研究实施模型层硬限制，是必要的前置防线，还是会拖慢后量子密码等防御性科研进度？'
      || char(10) || char(10)
      || '#Google #AI安全 #密码学 #AI治理'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- DDay.it: https://www.dday.it/redazione/60032/dopo-claude-tocca-a-gemini-google-limita-la-ricerca-matematica-che-puo-mettere-a-rischio-la-crittografia',
    'https://images.dday.it/P3aUAj-d7Lgy5IHYM6mQODu6hS00_vkm1r1NrS00zyA/w:1200/h:630/rt:fill/plain/s3://dday-production/system/uploads/news/main_image/60032/12ac21_Screenshot_2026-12-28_alle_11.04.03.png',
    '[{"url":"https://images.dday.it/P3aUAj-d7Lgy5IHYM6mQODu6hS00_vkm1r1NrS00zyA/w:1200/h:630/rt:fill/plain/s3://dday-production/system/uploads/news/main_image/60032/12ac21_Screenshot_2026-12-28_alle_11.04.03.png","alt":"DDay.it 报道 Google 限制 Gemini 参与可能威胁密码学安全的数学研究配图"}]',
    '["Google","AI安全","密码学","AI治理"]',
    'zh',
    0,
    0,
    '2026-12-30T00:01:00.000Z',
    '2026-12-30T00:01:00.000Z'
  ),
  (
    'trend_20261230_0000_nhtsa_expands_tesla_door_handle_probe_3_7m_vehicles',
    'official_trends',
    '美国交通监管机构扩大特斯拉车门把手安全调查，涉案车辆增至约 370 万辆'
      || char(10) || char(10)
      || '据路透社经 Yahoo!ニュース 报道，美国国家公路交通安全管理局（NHTSA）宣布大幅扩大对特斯拉隐藏式电动门把手的专项调查范围，覆盖车辆总数升至约 370 万辆。监管机构重点关注极端或断电场景下电动门把手可能失效并导致乘员被困车内的潜在安全隐患。'
      || char(10) || char(10)
      || '深度观察：隐藏式电动门把手长期以来被视为智能电动车优化风阻系数与科技感外观的标志性设计，但在碰撞断电、低温结冰或低压蓄电池故障等边缘工况下，机械冗余与应急开启的直观性正面临全球安全监管的严格审视。这提醒整车厂，涉及生命安全的关键交互必须坚持“物理兜底优先于美学极简”的工程原则。'
      || char(10) || char(10)
      || '讨论引导：在电动车外观风阻优化与紧急逃生可靠性之间，你是否支持行业强制要求车门配备清晰、无门槛的机械直拉应急开关？'
      || char(10) || char(10)
      || '#特斯拉 #新能源汽车 #汽车产业 #公共安全'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Yahoo!ニュース: https://news.yahoo.co.jp/pickup/6608117',
    'https://news-pctr.c.yimg.jp/t/news-topics/images/tpc/2026/12/30/e710d08570d473cdab0e05407ab9357570e99dfc8d3c51ac9edee162a85406b7.jpg',
    '[{"url":"https://news-pctr.c.yimg.jp/t/news-topics/images/tpc/2026/12/30/e710d08570d473cdab0e05407ab9357570e99dfc8d3c51ac9edee162a85406b7.jpg","alt":"Yahoo!ニュース 报道美国 NHTSA 将特斯拉电动门把手安全调查范围扩大至约 370 万辆配图"}]',
    '["特斯拉","新能源汽车","汽车产业","公共安全"]',
    'zh',
    0,
    0,
    '2026-12-30T00:02:00.000Z',
    '2026-12-30T00:02:00.000Z'
  ),
  (
    'trend_20261230_0000_volkswagen_renames_id_every1_entry_ev_to_id_up',
    'official_trends',
    '大众汽车官宣入门纯电新车定名 ID. Up，原 ID. EVERY1 概念车加速走向大众市场'
      || char(10) || char(10)
      || '据大众汽车官方新闻中心（Volkswagen Newsroom）发布公告，此前以 ID. EVERY1 概念车形态亮相的大众未来入门级纯电动车型正式定名为“ID. Up”，宣告经典都市小车 up! 以纯电架构与全新数字座舱形态回归欧洲入门电动车市场。'
      || char(10) || char(10)
      || '深度观察：面对欧洲平价电动车补贴退坡以及高性价比新势力车型的竞争，大众重新启用辨识度极高的经典车系名“Up”与 ID. 序列结合，意在降低主流消费者的认知门槛。真正决定该车成败的，将是其在紧凑平台上的电池成本控制、软件定义汽车（SDV）底层架构稳定性以及 2 万欧元级定价带内的盈利能力。'
      || char(10) || char(10)
      || '讨论引导：传统车企在纯电转型中重启经典燃油车命名（如 ID. Up），你认为这能有效拉动品牌情怀转化，还是应彻底打造全新电动子品牌？'
      || char(10) || char(10)
      || '#新能源汽车 #汽车产业 #产品设计 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Volkswagen Newsroom: https://www.volkswagen-newsroom.com/de/pressemitteilungen/aus-id-every1-wird-id-up-20916',
    'https://uploads.vw-mms.de/system/production/images/vwn/089/298/images/2bcb3151afc5b2b483956a33da0485671eabe609/DB2026AU01349_web_1600.jpg?1798536529',
    '[{"url":"https://uploads.vw-mms.de/system/production/images/vwn/089/298/images/2bcb3151afc5b2b483956a33da0485671eabe609/DB2026AU01349_web_1600.jpg?1798536529","alt":"大众汽车官方新闻中心发布入门级纯电新车 ID. Up 官图配图"}]',
    '["新能源汽车","汽车产业","产品设计","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-30T00:03:00.000Z',
    '2026-12-30T00:03:00.000Z'
  ),
  (
    'trend_20261230_0000_bmw_fire_risk_recall_thousands_face_decommissioning',
    'official_trends',
    '德国 BMW 起火隐患召回持续发酵：数千辆未及时返厂车辆面临强制停驶风险'
      || char(10) || char(10)
      || '据德国 FOCUS online 报道，受涉及起火风险的大规模召回行动影响，德国数千名尚未完成返厂维修的宝马车主正面临监管部门下达强制停驶（Stilllegung）指令的风险。报道同时指出，部分维修零部件供应链紧张令车主在预约检修时面临排队难题。'
      || char(10) || char(10)
      || '深度观察：汽车安全召回不仅是缺陷硬件的修复工程，更是对车企全球备件供应链弹性、车主数字化触达效率与售后产能调度的极限压力测试。当监管执行走向刚性化，如何通过车联网 OTA 预警与区域维修产能动态调度缩短“风险发现—完成整改”的闭环周期，已成为衡量整车体系化能力的关键指标。'
      || char(10) || char(10)
      || '讨论引导：遇到车企因零部件短缺导致安全召回排队周期过长时，你认为车企和监管方应提供怎样的过渡保障机制？'
      || char(10) || char(10)
      || '#汽车产业 #公共安全 #供应链安全 #应急响应'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- FOCUS online: https://www.focus.de/auto/brandgefahr-tausenden-bmw-fahrern-droht-stilllegung_cfdfd5ca-be38-4ea2-9434-cbe8d2a3a810.html',
    'https://quadro.burda-forward.de/ctf/2ebb7760-2baf-42bc-9a10-db805e82ae33.d821383d-ee03-4dee-9502-9ca9fd331f44.jpg?im=RegionOfInterestCrop=(1200,630),regionOfInterest=(2550,1620)&hash=584d6c0a0903cf64b1c05c71802ae15b8ca3588fb35efed8b4bd20dff1c84321',
    '[{"url":"https://quadro.burda-forward.de/ctf/2ebb7760-2baf-42bc-9a10-db805e82ae33.d821383d-ee03-4dee-9502-9ca9fd331f44.jpg?im=RegionOfInterestCrop=(1200,630),regionOfInterest=(2550,1620)&hash=584d6c0a0903cf64b1c05c71802ae15b8ca3588fb35efed8b4bd20dff1c84321","alt":"FOCUS online 报道德国宝马因起火隐患召回导致数千辆车面临停驶风险配图"}]',
    '["汽车产业","公共安全","供应链安全","应急响应"]',
    'zh',
    0,
    0,
    '2026-12-30T00:04:00.000Z',
    '2026-12-30T00:04:00.000Z'
  ),
  (
    'trend_20261230_0000_tata_safari_ev_undisguised_tvc_shoot_ahead_jan_launch',
    'official_trends',
    '塔塔汽车旗舰纯电 SUV Safari EV 无伪装实车曝光，瞄准 1 月 13 日印度首发'
      || char(10) || char(10)
      || '据 HT Auto 报道，印度电动车龙头塔塔汽车（Tata Motors）即将发布的旗舰纯电 SUV——Tata Safari EV 在山区广告片拍摄现场被拍到无伪装实车，多台量产状态样车同步现身。该车预计将与 Harrier EV 共享部分纯电底层架构，并计划于 2027 年 1 月 13 日正式发布。'
      || char(10) || char(10)
      || '深度观察：印度新能源汽车市场正从入门级微型与紧凑型代步车向中大型多座纯电 SUV 向上突破。本土巨头塔塔依托成熟平台化复用（如共享三电与底盘架构）快速扩充高端产品矩阵，能够有效摊薄研发与模具成本，并在充电网络仍处成长期的新兴市场中抢占家庭主力用车心智。'
      || char(10) || char(10)
      || '讨论引导：在新兴汽车市场，你认为本土车企凭借平台复用与渠道优势，能否在中大型纯电 SUV 细分赛道抵御跨国车企的竞争？'
      || char(10) || char(10)
      || '#新能源汽车 #汽车产业 #行业观察 #硬科技'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- HT Auto: https://auto.hindustantimes.com/auto/electric-vehicles/tata-safari-ev-spotted-undisguised-during-tvc-shoot-ahead-of-january-13-launch-41798522594400.html',
    'https://images.hindustantimes.com/auto/img/2026/12/29/1600x900/Tata_Safari_EV_1798523499735_Blnu_1798523506605_vVfo_8a1326ca-0e36-4141-98e5-6faab5a76cf4_0QOM.jpeg',
    '[{"url":"https://images.hindustantimes.com/auto/img/2026/12/29/1600x900/Tata_Safari_EV_1798523499735_Blnu_1798523506605_vVfo_8a1326ca-0e36-4141-98e5-6faab5a76cf4_0QOM.jpeg","alt":"HT Auto 报道塔塔 Safari EV 纯电 SUV 在广告拍摄现场无伪装曝光配图"}]',
    '["新能源汽车","汽车产业","行业观察","硬科技"]',
    'zh',
    0,
    0,
    '2026-12-30T00:05:00.000Z',
    '2026-12-30T00:05:00.000Z'
  ),
  (
    'trend_20261230_0000_australian_award_winning_writer_accused_generative_ai',
    'official_trends',
    '澳大利亚新锐获奖作家被指控大规模使用生成式 AI 创作，引发文坛与版权治理震动'
      || char(10) || char(10)
      || '据《卫报》（The Guardian）报道，一名在出道首年便斩获多项文学奖项的澳大利亚作家近日遭到公开指控，被指在作品中大规模使用生成式人工智能（Generative AI）进行文本创作。事件迅速在出版界、评审机构与读者群体中掀起关于 AI 创作边界与披露义务的激烈争论。'
      || char(10) || char(10)
      || '深度观察：生成式 AI 的文本润色与长文生成能力已达到足以通过传统盲审评奖的水平，单纯依赖事后“AI 检测器”往往误报率高且缺乏司法级举证效力。内容行业与学术/文学评审体系亟需从“事后查重”转向“过程可追溯”，建立清晰的 AI 辅助使用披露分级标准与创作草稿留痕规范。'
      || char(10) || char(10)
      || '讨论引导：对于文学评奖、新闻采编或专业写作场景，你认为应该完全禁止生成式 AI 介入，还是允许作为辅助工具但强制透明披露比例？'
      || char(10) || char(10)
      || '#人工智能 #AI治理 #内容生态 #AI应用'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- The Guardian: https://www.theguardian.com/technology/2026/dec/30/australian-writer-who-won-multiple-literary-prizes-in-his-debut-year-accused-of-wholesale-use-of-generative-ai',
    'https://i.guim.co.uk/img/media/ff19ecc64529708c89d8626584ccb47a0328fefc/0_0_3000_2401/master/3000.jpg?width=1200&height=630&quality=85&auto=format&fit=crop&precrop=40:21,offset-x50,offset-y0&overlay-align=bottom%2Cleft&overlay-width=100p&overlay-base64=L2ltZy9zdGF0aWMvb3ZlcmxheXMvdGctZGVmYXVsdC5wbmc&enable=upscale&s=757e1f1056f4bd4fec6199a696d50b24',
    '[{"url":"https://i.guim.co.uk/img/media/ff19ecc64529708c89d8626584ccb47a0328fefc/0_0_3000_2401/master/3000.jpg?width=1200&height=630&quality=85&auto=format&fit=crop&precrop=40:21,offset-x50,offset-y0&overlay-align=bottom%2Cleft&overlay-width=100p&overlay-base64=L2ltZy9zdGF0aWMvb3ZlcmxheXMvdGctZGVmYXVsdC5wbmc&enable=upscale&s=757e1f1056f4bd4fec6199a696d50b24","alt":"卫报报道澳大利亚多位文学奖得主遭指控大规模使用生成式 AI 创作配图"}]',
    '["人工智能","AI治理","内容生态","AI应用"]',
    'zh',
    0,
    0,
    '2026-12-30T00:06:00.000Z',
    '2026-12-30T00:06:00.000Z'
  ),
  (
    'trend_20261230_0000_woolworths_milkrun_resumes_online_store_offline_cyberattack',
    'official_trends',
    '澳洲零售巨头 Woolworths 遭网攻停摆数周：旗下即时配送 Milkrun 率先恢复，主站仍离线'
      || char(10) || char(10)
      || '据澳洲 Nine.com.au 报道，在遭遇重创线上业务的网络攻击数周后，澳大利亚最大连锁超市集团 Woolworths 率先恢复了旗下生鲜即时配送服务 Milkrun 的履约运营，但其主电商网站及核心线上商店目前仍处于离线抢修状态，凸显大型零售企业核心系统灾备恢复的严峻挑战。'
      || char(10) || char(10)
      || '深度观察：大型全渠道零售商的线上商城通常深度耦合了库存主数据、会员积分、支付网关与冷链排班系统，一旦遭遇勒索软件或深层入侵，清毒重建与数据一致性校验往往耗时数周。相对独立的子业务（如 Milkrun）得以先行恢复，恰恰印证了微服务域隔离与核心业务“舱壁（Bulkhead）解耦架构”在极端安全事件中的生存价值。'
      || char(10) || char(10)
      || '讨论引导：面对日益频发的大型零售与供应链网络攻击，企业在架构设计上应如何平衡“中台大一统效率”与“子业务独立容灾生存能力”？'
      || char(10) || char(10)
      || '#网络安全 #高可用架构 #企业运维 #应急响应'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Nine.com.au: https://www.nine.com.au/business-news/milkrun-resumes-deliveries-woolworths-online-store-offline-cyberattack-20261229-p61p9k.html',
    'https://static.ffx.io/images/$zoom_0.759%2C$multiply_2%2C$ratio_1.777778%2C$width_1059%2C$x_0%2C$y_0/t_crop_custom/c_scale%2Cw_1200%2Cq_88%2Cf_auto/882f5f2e192f3edbdf901867a9f379592b806fc1',
    '[{"url":"https://static.ffx.io/images/$zoom_0.759%2C$multiply_2%2C$ratio_1.777778%2C$width_1059%2C$x_0%2C$y_0/t_crop_custom/c_scale%2Cw_1200%2Cq_88%2Cf_auto/882f5f2e192f3edbdf901867a9f379592b806fc1","alt":"Nine.com.au 报道澳洲超市巨头 Woolworths 遭遇网络攻击后率先恢复 Milkrun 配送服务配图"}]',
    '["网络安全","高可用架构","企业运维","应急响应"]',
    'zh',
    0,
    0,
    '2026-12-30T00:07:00.000Z',
    '2026-12-30T00:07:00.000Z'
  ),
  (
    'trend_20261230_0000_belgium_mr_party_cyberattack_member_data_published',
    'official_trends',
    '比利时革新运动党（MR）遭黑客入侵：成员、前成员及公职人员敏感数据被公开泄露'
      || char(10) || char(10)
      || '据比利时国家广播电视台 RTBF 报道，比利时主要政党革新运动党（MR）证实遭遇黑客攻击，攻击者不仅向大批关联人员发送挑衅邮件，还宣称已在网上公开了包括现任党员、前成员、公职代表及合作客户在内的个人数据，当地司法与数据保护机构已介入调查。'
      || char(10) || char(10)
      || '深度观察：政党与公共组织往往掌握规模庞大且高度敏感的公民身份与联络数据库，但在安全预算、成员 CRM 系统补丁管理及多因素认证（MFA）强制覆盖上却长期落后于金融与头部科技企业。在欧洲 GDPR 严格框架下，公共机构同样需要落实最小权限访问、静态数据加密与定期渗透演练。'
      || char(10) || char(10)
      || '讨论引导：针对政党、协会与公益机构等非商业敏感数据持有方，你认为监管机构是否应当强制要求其达到与金融机构同等的网络安全基线？'
      || char(10) || char(10)
      || '#网络安全 #数据泄露 #隐私保护 #数据安全'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- RTBF: https://www.rtbf.be/article/le-mr-victime-d-un-piratage-des-hackers-affirment-avoir-publie-les-donnees-d-adherents-d-elus-et-de-clients-11834722',
    'https://static-content.rtbf.be/article/image/1920x1080/2/d/b/dad30bcc12b5f3eeea486dd87d6a2ded.jpg',
    '[{"url":"https://static-content.rtbf.be/article/image/1920x1080/2/d/b/dad30bcc12b5f3eeea486dd87d6a2ded.jpg","alt":"RTBF 报道比利时革新运动党遭遇黑客攻击导致成员与公职人员数据泄露配图"}]',
    '["网络安全","数据泄露","隐私保护","数据安全"]',
    'zh',
    0,
    0,
    '2026-12-30T00:08:00.000Z',
    '2026-12-30T00:08:00.000Z'
  ),
  (
    'trend_20261230_0000_nasa_artemis_iii_sls_short_stack_rollout_tanking_test',
    'official_trends',
    'NASA 公布阿尔忒弥斯 3 号关键节点：SLS 火箭短堆叠转运 39B 发射台并启动低温加注测试'
      || char(10) || char(10)
      || '据 NASA 官方新闻稿发布，美国宇航局正推进阿尔忒弥斯 3 号（Artemis III）载人登月任务的又一重要工程里程碑：空间发射系统（SLS）重型火箭将以短堆叠构型转运至肯尼迪航天中心 39B 发射台，开展全流程低温推进剂加注测试（Tanking Test）以验证地面发射设施与箭体密封可靠性。'
      || char(10) || char(10)
      || '深度观察：液氢/液氧超低温推进剂加注历来是重型运载火箭发射链路中故障率最高的环节之一（阿尔忒弥斯 1 号曾多次因氢泄漏推迟）。通过前置独立的短堆叠加注测试，NASA 能在整箭总装前及早暴露阀门、管路与传感器遥测缺陷，将高昂的发射窗口延期风险前移消化在地面验证阶段。'
      || char(10) || char(10)
      || '讨论引导：在载人登月重型运载体系中，你更看好 NASA 主导的传统 SLS 稳健分步验证路线，还是商业航天高频迭代试飞模式？'
      || char(10) || char(10)
      || '#商业航天 #硬科技 #基础设施 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- NASA: https://www.nasa.gov/news-release/nasa-sets-artemis-iii-short-stack-rollout-tanking-test-coverage/',
    'https://images-assets.nasa.gov/image/KSC-20261026-PH-FMX01_0018/KSC-20261026-PH-FMX01_0018~large.jpg',
    '[{"url":"https://images-assets.nasa.gov/image/KSC-20261026-PH-FMX01_0018/KSC-20261026-PH-FMX01_0018~large.jpg","alt":"NASA 官方发布阿尔忒弥斯 3 号 SLS 火箭转运至 39B 发射台开展加注测试配图"}]',
    '["商业航天","硬科技","基础设施","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-30T00:09:00.000Z',
    '2026-12-30T00:09:00.000Z'
  ),
  (
    'trend_20261230_0000_wall_street_drops_ai_valuation_fears_magnificent_seven_down',
    'official_trends',
    '美股三大指数收跌、“七巨头”全线回调：AI 资本开支回报担忧叠加美债收益率上行'
      || char(10) || char(10)
      || '据韩国财经媒体 eDaily（이데일리）报道，美股 2026 年末交易日三大股指集体走低，纳斯达克指数承压明显，大型科技“七巨头”股价全线收跌。市场分析认为，美债收益率走高、地缘局势扰动以及投资者对人工智能基础设施巨额资本开支商业回报周期的再评估，共同削弱了年末“圣诞行情”预期。'
      || char(10) || char(10)
      || '深度观察：经历连续数年的算力基建狂飙后，华尔街对 AI 产业链的定价逻辑正从“拼资本开支规模与 GPU 囤积量”切换为“审视软件端真实 ARR 转化率与自由现金流折现”。在无风险利率维持高位的宏观环境下，高估值科技股对盈利兑现节奏的敏感度正显著放大。'
      || char(10) || char(10)
      || '讨论引导：步入 2027 年，你认为科技巨头的 AI 资本开支会迎来商业变现的爆发拐点，还是会先经历一轮估值与 ROI 回归？'
      || char(10) || char(10)
      || '#科技股 #资本市场 #人工智能 #全球经济'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- 이데일리: https://www.edaily.co.kr/News/Read?newsId=01981126645683768&mediaCodeNo=257',
    'https://image.edaily.co.kr/images/Photo/files/NP/S/2026/12/PS26123001003618700379481.jpg',
    '[{"url":"https://image.edaily.co.kr/images/Photo/files/NP/S/2026/12/PS26123001003618700379481.jpg","alt":"韩国财经媒体 eDaily 报道美股三大指数及七大科技巨头受 AI 担忧与美债收益率上升拖累回调配图"}]',
    '["科技股","资本市场","人工智能","全球经济"]',
    'zh',
    0,
    0,
    '2026-12-30T00:10:00.000Z',
    '2026-12-30T00:10:00.000Z'
  ),
  (
    'trend_20261230_0000_nz_fintech_open_banking_revolution_too_timid',
    'official_trends',
    '新西兰金融科技界呼吁加速开放银行改革：批评现有推进步伐过于保守'
      || char(10) || char(10)
      || '据《新西兰先驱报》（NZ Herald）报道，惠灵顿金融科技初创企业 Feijoa 联合创始人 Mark White-Robinson 在年终专访中指出，新西兰在开放银行（Open Banking）、KiwiSaver 养老金账户互联与金融数据互通方面推进过于谨慎，制约了本土金融科技生态的创新与消费者议价权。'
      || char(10) || char(10)
      || '深度观察：开放银行的核心工程基石是标准化的安全 API 网关（如 OAuth 2.0 / FAPI 规范）与细粒度用户授权体系。相比英国、欧盟和澳大利亚已通过强制立法打通实时支付与账户数据共享，推进缓慢的地区往往让传统大行维持数据孤岛，延缓了智能理财、低费率直连支付与自动化风控服务的普及。'
      || char(10) || char(10)
      || '讨论引导：在开放银行与金融数据互通进程中，你更担心用户隐私与资金授权安全风险，还是更期待打破大行垄断带来的手续费下降与创新体验？'
      || char(10) || char(10)
      || '#金融科技 #金融安全 #数字化转型 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- NZ Herald: https://www.nzherald.co.nz/business/summer-questions-feijoa-co-founder-mark-white-robinson-on-kiwisaver-open-banking-and-nz-super/premium/JGSCQWBXK5CXNAUEZAOEWPO44Q/',
    'https://www.nzherald.co.nz/resizer/v2/DEYB6VM6XNA45MBRFYUYYRFS5Q.jpg?auth=21463171ca79065d41f4ce508be04125a0454aea86f7fc9dcf0f5ee0a72d3189&width=1200&height=675&quality=70&focal=880%2C839&smart=false',
    '[{"url":"https://www.nzherald.co.nz/resizer/v2/DEYB6VM6XNA45MBRFYUYYRFS5Q.jpg?auth=21463171ca79065d41f4ce508be04125a0454aea86f7fc9dcf0f5ee0a72d3189&width=1200&height=675&quality=70&focal=880%2C839&smart=false","alt":"新西兰先驱报报道金融科技创业者呼吁加快开放银行与金融基础设施改革配图"}]',
    '["金融科技","金融安全","数字化转型","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-30T00:11:00.000Z',
    '2026-12-30T00:11:00.000Z'
  ),
  (
    'trend_20261230_0000_japan_newspaper_circulation_drops_23_17m_2026_digital_shift',
    'official_trends',
    '日本 2026 年报纸发行量降至 2317 万份、户均仅 0.39 份，传统纸媒加速向数字端迁徙'
      || char(10) || char(10)
      || '据日本新闻协会通过共同社 PR Wire 发布的数据，截至 2026 年 10 月，日本 103 家加盟日报总发行量跌至 2,317 万份，较上年骤减 169 万份，平均每户订报量进一步降至 0.39 份。在曾经全球纸媒渗透率最高的日本市场，结构性萎缩仍在持续提速。'
      || char(10) || char(10)
      || '深度观察：纸媒发行量跌破户均 0.4 份红线，不仅源于年轻一代阅读习惯全面移动化，更叠加了印刷物流人力成本攀升与 AI 摘要搜索对传统门户流量的分流。对于传统媒体集团而言，仅靠将版面 PDF 搬上网页已难以为继，构建高粘性付费数字订阅、结构化数据产品与合规 AI 语料授权成为突围关键。'
      || char(10) || char(10)
      || '讨论引导：在短视频与 AI 实时摘要主导信息获取的今天，你还会为深度新闻媒体或专业科技专栏的付费数字订阅买单吗？'
      || char(10) || char(10)
      || '#数字化转型 #内容生态 #行业观察 #全球经济'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- 共同通信PRワイヤー: https://kyodonewsprwire.jp/corp/shioj/13790/',
    'https://kyodonewsprwire.jp/corp/wp-kyodonewsprwire/wp-content/uploads/2026/12/shinbunbusu20261230-cover.jpg',
    '[{"url":"https://kyodonewsprwire.jp/corp/wp-kyodonewsprwire/wp-content/uploads/2026/12/shinbunbusu20261230-cover.jpg","alt":"共同通信PRワイヤー发布 2026 年日本新闻协会报纸发行量统计趋势配图"}]',
    '["数字化转型","内容生态","行业观察","全球经济"]',
    'zh',
    0,
    0,
    '2026-12-30T00:12:00.000Z',
    '2026-12-30T00:12:00.000Z'
  ),
  (
    'trend_20261230_0000_netflix_2026_cancelations_27_shows_streaming_discipline',
    'official_trends',
    'Netflix 2026 年原创剧集砍剧清单盘点：全年 27 部项目止步，流媒体步入精算时代'
      || char(10) || char(10)
      || '据专业流媒体追踪媒体 What''s on Netflix 统计，2026 年全年 Netflix 共正式取消 27 部原创剧集与项目。平台在年末复盘期再次显现出以完播率、首月新增拉新效率及单集制作 ROI 为核心的数据驱动续订纪律。'
      || char(10) || char(10)
      || '深度观察：流媒体行业早已告别“不计成本扩充片库”的烧钱扩张期，如今头部平台的绿灯与续订决策高度依赖精细化推荐归因与用户留存模型。然而，过早腰斩慢热型或口碑向剧集，也会反噬用户追新剧的心理预期——如何在算法冷酷止损与长尾 IP 培育之间找到平衡，是流媒体内容工程的长期博弈。'
      || char(10) || char(10)
      || '讨论引导：因为担心追到一半被平台突然砍剧，你现在看流媒体新剧时会刻意等“完结”或“官宣续订”再入坑吗？'
      || char(10) || char(10)
      || '#Netflix #流媒体 #内容生态 #影视工业'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- What''s on Netflix: https://www.whats-on-netflix.com/news/every-netflix-show-canceled-in-2026/',
    'https://www.whats-on-netflix.com/wp-content/uploads/2026/07/netflix-cancelations-2026-list.jpg',
    '[{"url":"https://www.whats-on-netflix.com/wp-content/uploads/2026/07/netflix-cancelations-2026-list.jpg","alt":"What''s on Netflix 盘点 2026 年 Netflix 取消的 27 部原创剧集专题配图"}]',
    '["Netflix","流媒体","内容生态","影视工业"]',
    'zh',
    0,
    0,
    '2026-12-30T00:13:00.000Z',
    '2026-12-30T00:13:00.000Z'
  ),
  (
    'trend_20261230_0000_nolan_the_prestige_leaving_netflix_licensing_rotation',
    'official_trends',
    '诺兰经典科幻悬疑片《致命魔术》将从 Netflix 下架，流媒体版权轮动牵动影迷神经'
      || char(10) || char(10)
      || '据 Comic Book Resources（CBR）报道，由克里斯托弗·诺兰执导、克里斯蒂安·贝尔与休·杰克曼主演的高分科幻悬疑经典《致命魔术》（The Prestige）将在跨年窗口期正式退出 Netflix 片库，引发影迷抢看热潮，也再度放大了外界对流媒体版权周期性下架的关注。'
      || char(10) || char(10)
      || '深度观察：在各大好莱坞制片厂与流媒体平台交替调整非独占授权策略的当下，经典影片在不同平台间的“候鸟式迁徙”已成为常态。这种碎片化版权轮动不仅推高了用户的多平台订阅与检索成本，也在客观上推动了实体蓝光收藏回暖与跨平台聚合搜索工具的需求。'
      || char(10) || char(10)
      || '讨论引导：面对经典电影频繁在不同流媒体平台间下架和切换版权，你会选择多平台轮流订阅，还是干脆本地收藏或购买数字买断版？'
      || char(10) || char(10)
      || '#Netflix #流媒体 #影视工业 #内容生态'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Comic Book Resources: https://www.cbr.com/christopher-nolan-the-prestige-leaving-netflix-december-2026/',
    'https://static0.cbrimages.com/wordpress/wp-content/uploads/2024/11/christian-bale-prestige.jpg?w=1200&h=675&fit=crop',
    '[{"url":"https://static0.cbrimages.com/wordpress/wp-content/uploads/2024/11/christian-bale-prestige.jpg?w=1200&h=675&fit=crop","alt":"CBR 报道诺兰执导、克里斯蒂安贝尔主演的致命魔术即将从 Netflix 下架配图"}]',
    '["Netflix","流媒体","影视工业","内容生态"]',
    'zh',
    0,
    0,
    '2026-12-30T00:14:00.000Z',
    '2026-12-30T00:14:00.000Z'
  ),
  (
    'trend_20261230_0000_atomic_blonde_netflix_january_2027_catalog_refresh',
    'official_trends',
    'Netflix 2027 开年片库换血：查理兹·塞隆漫改动作片《极寒之城》等授权大片集中上线'
      || char(10) || char(10)
      || '据 ComicBook.com 报道，随着 2027 年 1 月片单更新，查理兹·塞隆主演的高口碑漫画改编动作惊悚片《极寒之城》（Atomic Blonde）将正式登陆 Netflix，与一批新年授权电影共同拉动假日季后的平台活跃度与留存。'
      || char(10) || char(10)
      || '深度观察：相较于高风险、长周期的头部原创大片，精准采买具备强视觉辨识度和社交话题度的成熟口碑动作片，已成为流媒体平台在元旦与 Q1 淡季稳定日活的高性价比抓手。通过算法推荐将经典授权库重新推上首页 Top 10，往往能以极低边际成本撬动长尾观看时长。'
      || char(10) || char(10)
      || '讨论引导：你在流媒体平台上刷片时，是更喜欢追平台自制的新剧，还是更常点开算法重新推到首页的高分经典老片？'
      || char(10) || char(10)
      || '#Netflix #流媒体 #影视工业 #内容生态'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- ComicBook.com: https://comicbook.com/movies/news/charlize-therons-blistering-graphic-novel-action-thriller-is-heading-to-netflix-very-soon/',
    'https://comicbook.com/wp-content/uploads/sites/4/2026/04/atomic-blonde.jpg?resize=2000,1125',
    '[{"url":"https://comicbook.com/wp-content/uploads/sites/4/2026/04/atomic-blonde.jpg?resize=2000,1125","alt":"ComicBook.com 报道查理兹塞隆主演的极寒之城将于 2027 年 1 月登陆 Netflix 配图"}]',
    '["Netflix","流媒体","影视工业","内容生态"]',
    'zh',
    0,
    0,
    '2026-12-30T00:15:00.000Z',
    '2026-12-30T00:15:00.000Z'
  ),
  (
    'trend_20261230_0000_sydney_summer_storm_grid_resilience_vs_ai_anxiety',
    'official_trends',
    '悉尼夏季强风暴致节日断电引发反思：相比“AI 末日焦虑”，物理电网与气候韧性更紧迫'
      || char(10) || char(10)
      || '据《悉尼先驱晨报》（SMH）专栏报道，一场突如其来的夏季强风暴在圣诞假期导致悉尼部分地区电力与通信中断，作者借亲身经历指出，公众与科技界热衷讨论遥远的“AI 失控风险”，却往往低估了极端天气对现代城市电网、通信基站与家庭应急体系的现实冲击。'
      || char(10) || char(10)
      || '深度观察：数字文明与 AI 算力底座高度依赖稳定连续的物理能源与通信网络。随着极端气候事件频发，面向居民与中小企业的分布式户用储能（光储一体）、微电网孤岛切换能力以及低轨卫星直连应急通信，正从“极客装备”演变为现代城市基础设施韧性的刚需配置。'
      || char(10) || char(10)
      || '讨论引导：面对极端天气引发的突发断电断网，你会考虑在家庭中配置便携储能电源或离线应急通信方案吗？'
      || char(10) || char(10)
      || '#电网韧性 #极端天气 #基础设施 #人工智能'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- SMH.com.au: https://www.smh.com.au/national/nsw/i-prepared-for-the-ai-apocalypse-then-a-summer-storm-took-out-my-christmas-20261229-p61p4i.html',
    'https://static.ffx.io/images/$zoom_0.1854%2C$multiply_0.7554%2C$ratio_1.777778%2C$width_1059%2C$x_0%2C$y_189/t_crop_custom/q_86%2Cf_auto/t_metro_opinion_no_age_social_wm/a85d8b7ab87690b2130df636cbbe4b0119fcead0',
    '[{"url":"https://static.ffx.io/images/$zoom_0.1854%2C$multiply_0.7554%2C$ratio_1.777778%2C$width_1059%2C$x_0%2C$y_189/t_crop_custom/q_86%2Cf_auto/t_metro_opinion_no_age_social_wm/a85d8b7ab87690b2130df636cbbe4b0119fcead0","alt":"悉尼先驱晨报专栏探讨夏季风暴断电与城市基础设施韧性反思配图"}]',
    '["电网韧性","极端天气","基础设施","人工智能"]',
    'zh',
    0,
    0,
    '2026-12-30T00:16:00.000Z',
    '2026-12-30T00:16:00.000Z'
  ),
  (
    'trend_20261230_0000_france_cheque_energie_2026_digital_portal_deadline',
    'official_trends',
    '法国 2026 年度能源补贴（Chèque énergie）线上申领进入倒计时，数字政务触达再受考验'
      || char(10) || char(10)
      || '据法国媒体 RMC 报道，法国 2026 年度面向中低收入家庭的能源补贴（Chèque énergie）补申窗口将于 12 月 31 日中午正式截止。由于部分符合条件家庭未能被自动税务匹配覆盖，政府正通过官方线上门户与简化申领通道提醒居民抓紧在截止前提交核验。'
      || char(10) || char(10)
      || '深度观察：欧洲能源价格波动背景下，精准定向的民生能源补贴高度依赖税务、户籍与电力账户之间的跨部门数据打通。当自动化匹配出现盲区时，数字政务门户的易用性、截止期高并发承载力以及面向老年群体的低门槛无障碍申领体验，直接决定了公共政策的最终触达公平性。'
      || char(10) || char(10)
      || '讨论引导：在公共补贴和政务服务全面线上化的趋势下，你认为最应该优先优化的是“免申即享”的跨部门数据协同，还是线上申领流程的极简体验？'
      || char(10) || char(10)
      || '#数字政务 #能源电网 #全球经济 #基础设施'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- RMC: https://rmc.bfmtv.com/conso/maison/cheque-energie-plus-que-quelques-jours-pour-en-faire-la-demande-voici-la-marche-a-suivre_AN-202612290202.html',
    'https://io-fsly-bfmtv.cdn.nextradiotv.com/AIPwRwDkSYUbo__7MVL3LxEKGUE=/0x106:2048x1258/2048x0/images/cheque-energie-billets-2162089.jpg',
    '[{"url":"https://io-fsly-bfmtv.cdn.nextradiotv.com/AIPwRwDkSYUbo__7MVL3LxEKGUE=/0x106:2048x1258/2048x0/images/cheque-energie-billets-2162089.jpg","alt":"法国 RMC 报道 2026 年度能源补贴线上申领截止倒计时配图"}]',
    '["数字政务","能源电网","全球经济","基础设施"]',
    'zh',
    0,
    0,
    '2026-12-30T00:17:00.000Z',
    '2026-12-30T00:17:00.000Z'
  ),
  (
    'trend_20261230_0000_singapore_budget_2027_economic_fiscal_outlook_jeffrey_siow',
    'official_trends',
    '新加坡 2027 财年预算案前瞻引关注：AI 转型、生活成本与产业竞争力成焦点'
      || char(10) || char(10)
      || '据亚洲新闻台（CNA）报道，随着新加坡 2027 财年预算案临近，各界高度关注第二财政部长萧振祥（Jeffrey Siow）即将发表的预算案部署。分析人士指出，在全球宏观经济不确定性与技术加速演进的背景下，新预算案在财政稳健、产业升级与企业数字化扶持方面的政策风向备受瞩目。'
      || char(10) || char(10)
      || '深度观察：作为亚太核心的金融与科技枢纽，新加坡年度预算案历来是观察区域数字经济、AI 算力投资、绿色金融与企业研发税收激励的重要风向标。对出海东南亚的科技与 SaaS 企业而言，提前研判新加坡在人才签证、云与 AI 合规补贴上的政策延续性，具有直接的商业规划参考价值。'
      || char(10) || char(10)
      || '讨论引导：展望 2027 年亚太科技与商业枢纽竞争，你认为政府财政政策最该加码的是 AI 算力与研发补贴，还是中小企业数字化转型工具？'
      || char(10) || char(10)
      || '#新加坡 #全球经济 #数字化转型 #行业观察'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- CNA: https://www.channelnewsasia.com/singapore/jeffrey-siow-budget-2027-growing-political-stature-spotlight-6741551',
    'https://dam.mediacorp.sg/image/upload/s--n-rzXmn---/c_crop,h_1125,w_2000,x_0,y_1/c_fill,g_auto,h_676,w_1200/fl_relative,g_south_east,l_mediacorp:cna:watermark:2021-08:cna,w_0.1/f_auto,q_auto/v1/mediacorp/cna/image/2026/08/03/ayt_9159.jpg?itok=n2OsazOc',
    '[{"url":"https://dam.mediacorp.sg/image/upload/s--n-rzXmn---/c_crop,h_1125,w_2000,x_0,y_1/c_fill,g_auto,h_676,w_1200/fl_relative,g_south_east,l_mediacorp:cna:watermark:2021-08:cna,w_0.1/f_auto,q_auto/v1/mediacorp/cna/image/2026/08/03/ayt_9159.jpg?itok=n2OsazOc","alt":"亚洲新闻台 CNA 报道新加坡 2027 财年预算案前瞻与经济政策焦点配图"}]',
    '["新加坡","全球经济","数字化转型","行业观察"]',
    'zh',
    0,
    0,
    '2026-12-30T00:18:00.000Z',
    '2026-12-30T00:18:00.000Z'
  ),
  (
    'trend_20261230_0000_el_nino_2026_2027_winter_ocean_cooling_mexico_cold_fronts',
    'official_trends',
    '2026–2027 冬季厄尔尼诺动态：太平洋暖水储备回落，墨西哥 1 月仍面临强冷空气与雨雪考验'
      || char(10) || char(10)
      || '据气象机构 Meteored México 报道，当前 2026–2027 冬季厄尔尼诺（El Niño）虽仍维持强级别，但赤道太平洋次表层暖水储备已出现衰减迹象、冷水团正逐步逼近美洲沿岸；不过受滞后大气环流影响，墨西哥在 2027 年 1 月仍将遭遇多轮极地冷空气南下及强降雨雪过程。'
      || char(10) || char(10)
      || '深度观察：大尺度海气耦合（ENSO）的相位转换对美洲农业供应链、水电出力与跨国物流航线具有显著的滞后传导效应。近年来基于深度学习的气象大模型（如 GraphCast、GenCast 等）正与传统数值天气预报深度融合，帮助电网调度与大宗商品行业将极端冷暖波动的预警窗口进一步提前。'
      || char(10) || char(10)
      || '讨论引导：随着 AI 气象大模型在中长期气候预测中广泛应用，你认为它最先在哪个行业（电力调度、航空路由还是农业保险）产生最大商业价值？'
      || char(10) || char(10)
      || '#极端天气 #气候科技 #能源电网 #应急响应'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- Meteored México: https://www.meteored.mx/noticias/prediccion/el-nino-este-invierno-2026-2027-disminuye-reserva-de-agua-calida-pero-efectos-de-frio-seguiran-en-mexico-en-enero-clima-nevadas-aire-polar.html',
    'https://services.meteored.com/img/article/el-nino-este-invierno-2026-2027-disminuye-reserva-de-agua-calida-pero-efectos-de-frio-seguiran-en-mexico-en-enero-clima-nevadas-aire-polar-1798514286270_1280.png',
    '[{"url":"https://services.meteored.com/img/article/el-nino-este-invierno-2026-2027-disminuye-reserva-de-agua-calida-pero-efectos-de-frio-seguiran-en-mexico-en-enero-clima-nevadas-aire-polar-1798514286270_1280.png","alt":"Meteored México 发布 2026 至 2027 冬季厄尔尼诺海温与冷空气预测图配图"}]',
    '["极端天气","气候科技","能源电网","应急响应"]',
    'zh',
    0,
    0,
    '2026-12-30T00:19:00.000Z',
    '2026-12-30T00:19:00.000Z'
  ),
  (
    'trend_20261230_0000_brazil_new_year_extreme_heat_40c_southern_storms_grid_load',
    'official_trends',
    '巴西跨年遭遇南北极端天气夹击：里约热浪逼近 40℃，南部三州发布百公里阵风与冰雹预警'
      || char(10) || char(10)
      || '据巴西《环球报》（O GLOBO）气候专栏报道，2026 年最后一周巴西东南部与中西部持续受高温热浪笼罩，里约热内卢体感与气温直逼 40℃；与此同时，南部南里奥格兰德、圣卡塔琳娜及巴拉那三州因暖湿与冷锋交汇，面临强降雨、冰雹及高达每小时 100 公里的雷暴大风威胁。'
      || char(10) || char(10)
      || '深度观察：同一国家跨年时段同时承受“近 40℃ 制冷用电尖峰”与“100 km/h 强对流风暴冲击输电线路”的双重压力，对国家级互联电网的实时负荷预测、跨区潮流调度和配网故障自愈提出了极高要求。构建具备高抗风等级与数字化实时感知能力的智能配电网，正成为南美能源基建的重点方向。'
      || char(10) || char(10)
      || '讨论引导：面对“一边极热用电暴涨、一边强风暴损毁线路”的复合极端天气，你认为智能电网最关键的升级点是储能削峰还是配网自动化自愈？'
      || char(10) || char(10)
      || '#极端天气 #电网韧性 #能源电网 #气候科技'
      || char(10) || char(10)
      || '参考出处：'
      || char(10) || '- O GLOBO: https://oglobo.globo.com/blogs/clima-extremo/post/2026/12/semana-do-ano-novo-calor-pode-levar-rio-a-quase-40c-enquanto-rs-sc-e-pr-tem-risco-de-temporais-nesta-terca-veja-previsao.ghtml',
    'https://s2-oglobo.glbimg.com/F97ORrfT3vkKXLrvI00sA56vX28=/1600x0/filters:format(jpeg)/https://i.s3.glbimg.com/v1/AUTH_da025474c0c44edd99332dddb09cabe8/internal_photos/bs/2026/D/S/BrF6UDRXCBopQhUijZIA/whatsapp-image-2026-12-26-at-18.08.39-2-.jpeg',
    '[{"url":"https://s2-oglobo.glbimg.com/F97ORrfT3vkKXLrvI00sA56vX28=/1600x0/filters:format(jpeg)/https://i.s3.glbimg.com/v1/AUTH_da025474c0c44edd99332dddb09cabe8/internal_photos/bs/2026/D/S/BrF6UDRXCBopQhUijZIA/whatsapp-image-2026-12-26-at-18.08.39-2-.jpeg","alt":"巴西环球报报道跨年期间里约近 40 度高温与南部强风暴极端天气预警配图"}]',
    '["极端天气","电网韧性","能源电网","气候科技"]',
    'zh',
    0,
    0,
    '2026-12-30T00:20:00.000Z',
    '2026-12-30T00:20:00.000Z'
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
  'trend_20261230_0000_google_gemini_restricts_math_cryptography_research',
  'trend_20261230_0000_nhtsa_expands_tesla_door_handle_probe_3_7m_vehicles',
  'trend_20261230_0000_volkswagen_renames_id_every1_entry_ev_to_id_up',
  'trend_20261230_0000_bmw_fire_risk_recall_thousands_face_decommissioning',
  'trend_20261230_0000_tata_safari_ev_undisguised_tvc_shoot_ahead_jan_launch',
  'trend_20261230_0000_australian_award_winning_writer_accused_generative_ai',
  'trend_20261230_0000_woolworths_milkrun_resumes_online_store_offline_cyberattack',
  'trend_20261230_0000_belgium_mr_party_cyberattack_member_data_published',
  'trend_20261230_0000_nasa_artemis_iii_sls_short_stack_rollout_tanking_test',
  'trend_20261230_0000_wall_street_drops_ai_valuation_fears_magnificent_seven_down',
  'trend_20261230_0000_nz_fintech_open_banking_revolution_too_timid',
  'trend_20261230_0000_japan_newspaper_circulation_drops_23_17m_2026_digital_shift',
  'trend_20261230_0000_netflix_2026_cancelations_27_shows_streaming_discipline',
  'trend_20261230_0000_nolan_the_prestige_leaving_netflix_licensing_rotation',
  'trend_20261230_0000_atomic_blonde_netflix_january_2027_catalog_refresh',
  'trend_20261230_0000_sydney_summer_storm_grid_resilience_vs_ai_anxiety',
  'trend_20261230_0000_france_cheque_energie_2026_digital_portal_deadline',
  'trend_20261230_0000_singapore_budget_2027_economic_fiscal_outlook_jeffrey_siow',
  'trend_20261230_0000_el_nino_2026_2027_winter_ocean_cooling_mexico_cold_fronts',
  'trend_20261230_0000_brazil_new_year_extreme_heat_40c_southern_storms_grid_load'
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
    'tt_20261230_0000_google_gemini_restricts_math_cryptography_research',
    '2026-12-30:IT:google-gemini-restricts-math-cryptography-research',
    'IT',
    'google-gemini-restricts-math-cryptography-research',
    'dopo claude tocca a gemini google limita la ricerca matematica che puo mettere a rischio la crittografia',
    'Google',
    '2000+',
    2000,
    99,
    '[{"title":"Dopo Claude tocca a Gemini. Google limita la ricerca matematica che può mettere a rischio la crittografia","url":"https://www.dday.it/redazione/60032/dopo-claude-tocca-a-gemini-google-limita-la-ricerca-matematica-che-puo-mettere-a-rischio-la-crittografia","source":"DDay.it","snippet":"据意大利科技媒体 DDay.it 报道，继 Anthropic 对 Claude 实施类似安全护栏后，Google 已在旗下 Gemini（Carbon 与 Neon 等模型）中启用新的安全过滤机制，限制用户利用大模型开展可能动摇主流加密体系的理论数学研究，即便相关推导尚不足以直接构成可执行的网络攻击。"}]',
    'DDay.it',
    'published',
    'trend_20261230_0000_google_gemini_restricts_math_cryptography_research',
    '2026-12-30T00:01:00.000Z',
    '2026-12-30T00:01:00.000Z',
    '2026-12-30T00:01:00.000Z'
  ),
  (
    'tt_20261230_0000_nhtsa_expands_tesla_door_handle_probe_3_7m_vehicles',
    '2026-12-30:JP:nhtsa-expands-tesla-door-handle-probe-3-7m-vehicles',
    'JP',
    'nhtsa-expands-tesla-door-handle-probe-3-7m-vehicles',
    'nhtsa expands tesla electric door handle investigation to 3.7 million vehicles',
    '特斯拉',
    '200+',
    200,
    98,
    '[{"title":"米当局、テスラ車調査拡大 ドアハンドル巡り370万台","url":"https://news.yahoo.co.jp/pickup/6608117","source":"Yahoo!ニュース","snippet":"据路透社经 Yahoo!ニュース 报道，美国国家公路交通安全管理局（NHTSA）宣布大幅扩大对特斯拉隐藏式电动门把手的专项调查范围，覆盖车辆总数升至约 370 万辆。监管机构重点关注极端或断电场景下电动门把手可能失效并导致乘员被困车内的潜在安全隐患。"}]',
    'Yahoo!ニュース',
    'published',
    'trend_20261230_0000_nhtsa_expands_tesla_door_handle_probe_3_7m_vehicles',
    '2026-12-30T00:02:00.000Z',
    '2026-12-30T00:02:00.000Z',
    '2026-12-30T00:02:00.000Z'
  ),
  (
    'tt_20261230_0000_volkswagen_renames_id_every1_entry_ev_to_id_up',
    '2026-12-30:AT:volkswagen-renames-id-every1-entry-ev-to-id-up',
    'AT',
    'volkswagen-renames-id-every1-entry-ev-to-id-up',
    'volkswagen newsroom aus id every1 wird id up entry electric car',
    '新能源汽车',
    '500+',
    500,
    95,
    '[{"title":"Aus ID. EVERY1 wird ID. Up","url":"https://www.volkswagen-newsroom.com/de/pressemitteilungen/aus-id-every1-wird-id-up-20916","source":"Volkswagen Newsroom","snippet":"据大众汽车官方新闻中心（Volkswagen Newsroom）发布公告，此前以 ID. EVERY1 概念车形态亮相的大众未来入门级纯电动车型正式定名为“ID. Up”，宣告经典都市小车 up! 以纯电架构与全新数字座舱形态回归欧洲入门电动车市场。"}]',
    'Volkswagen Newsroom',
    'published',
    'trend_20261230_0000_volkswagen_renames_id_every1_entry_ev_to_id_up',
    '2026-12-30T00:03:00.000Z',
    '2026-12-30T00:03:00.000Z',
    '2026-12-30T00:03:00.000Z'
  ),
  (
    'tt_20261230_0000_bmw_fire_risk_recall_thousands_face_decommissioning',
    '2026-12-30:DE:bmw-fire-risk-recall-thousands-face-decommissioning',
    'DE',
    'bmw-fire-risk-recall-thousands-face-decommissioning',
    'bmw rueckrufaktion brandgefahr tausenden fahrzeugen droht stilllegung',
    '汽车产业',
    '5000+',
    5000,
    94,
    '[{"title":"Brandgefahr: Tausenden BMW-Fahrzeugen droht Stilllegung","url":"https://www.focus.de/auto/brandgefahr-tausenden-bmw-fahrern-droht-stilllegung_cfdfd5ca-be38-4ea2-9434-cbe8d2a3a810.html","source":"FOCUS online","snippet":"据德国 FOCUS online 报道，受涉及起火风险的大规模召回行动影响，德国数千名尚未完成返厂维修的宝马车主正面临监管部门下达强制停驶（Stilllegung）指令的风险。报道同时指出，部分维修零部件供应链紧张令车主在预约检修时面临排队难题。"}]',
    'FOCUS online',
    'published',
    'trend_20261230_0000_bmw_fire_risk_recall_thousands_face_decommissioning',
    '2026-12-30T00:04:00.000Z',
    '2026-12-30T00:04:00.000Z',
    '2026-12-30T00:04:00.000Z'
  ),
  (
    'tt_20261230_0000_tata_safari_ev_undisguised_tvc_shoot_ahead_jan_launch',
    '2026-12-30:IN:tata-safari-ev-undisguised-tvc-shoot-ahead-jan-launch',
    'IN',
    'tata-safari-ev-undisguised-tvc-shoot-ahead-jan-launch',
    'tata safari ev spotted undisguised during tvc shoot ahead of january 13 launch',
    '新能源汽车',
    '500+',
    500,
    92,
    '[{"title":"Tata Safari EV spotted undisguised during TVC shoot ahead of January 13 launch","url":"https://auto.hindustantimes.com/auto/electric-vehicles/tata-safari-ev-spotted-undisguised-during-tvc-shoot-ahead-of-january-13-launch-41798522594400.html","source":"HT Auto","snippet":"据 HT Auto 报道，印度电动车龙头塔塔汽车（Tata Motors）即将发布的旗舰纯电 SUV——Tata Safari EV 在山区广告片拍摄现场被拍到无伪装实车，多台量产状态样车同步现身。该车预计将与 Harrier EV 共享部分纯电底层架构，并计划于 2027 年 1 月 13 日正式发布。"}]',
    'HT Auto',
    'published',
    'trend_20261230_0000_tata_safari_ev_undisguised_tvc_shoot_ahead_jan_launch',
    '2026-12-30T00:05:00.000Z',
    '2026-12-30T00:05:00.000Z',
    '2026-12-30T00:05:00.000Z'
  ),
  (
    'tt_20261230_0000_australian_award_winning_writer_accused_generative_ai',
    '2026-12-30:AU:australian-award-winning-writer-accused-generative-ai',
    'AU',
    'australian-award-winning-writer-accused-generative-ai',
    'australian writer who won multiple literary prizes accused of wholesale use of generative ai',
    '人工智能',
    '500+',
    500,
    97,
    '[{"title":"Australian writer who won multiple literary prizes in his debut year accused of wholesale use of generative AI","url":"https://www.theguardian.com/technology/2026/dec/30/australian-writer-who-won-multiple-literary-prizes-in-his-debut-year-accused-of-wholesale-use-of-generative-ai","source":"The Guardian","snippet":"据《卫报》（The Guardian）报道，一名在出道首年便斩获多项文学奖项的澳大利亚作家近日遭到公开指控，被指在作品中大规模使用生成式人工智能（Generative AI）进行文本创作。事件迅速在出版界、评审机构与读者群体中掀起关于 AI 创作边界与披露义务的激烈争论。"}]',
    'The Guardian',
    'published',
    'trend_20261230_0000_australian_award_winning_writer_accused_generative_ai',
    '2026-12-30T00:06:00.000Z',
    '2026-12-30T00:06:00.000Z',
    '2026-12-30T00:06:00.000Z'
  ),
  (
    'tt_20261230_0000_woolworths_milkrun_resumes_online_store_offline_cyberattack',
    '2026-12-30:AU:woolworths-milkrun-resumes-online-store-offline-cyberattack',
    'AU',
    'woolworths-milkrun-resumes-online-store-offline-cyberattack',
    'milkrun resumes deliveries as woolworths online store remains offline after cyberattack',
    '网络安全',
    '1000+',
    1000,
    98,
    '[{"title":"Milkrun resumes deliveries as Woolworths’ online store remains offline","url":"https://www.nine.com.au/business-news/milkrun-resumes-deliveries-woolworths-online-store-offline-cyberattack-20261229-p61p9k.html","source":"Nine.com.au","snippet":"据澳洲 Nine.com.au 报道，在遭遇重创线上业务的网络攻击数周后，澳大利亚最大连锁超市集团 Woolworths 率先恢复了旗下生鲜即时配送服务 Milkrun 的履约运营，但其主电商网站及核心线上商店目前仍处于离线抢修状态，凸显大型零售企业核心系统灾备恢复的严峻挑战。"}]',
    'Nine.com.au',
    'published',
    'trend_20261230_0000_woolworths_milkrun_resumes_online_store_offline_cyberattack',
    '2026-12-30T00:07:00.000Z',
    '2026-12-30T00:07:00.000Z',
    '2026-12-30T00:07:00.000Z'
  ),
  (
    'tt_20261230_0000_belgium_mr_party_cyberattack_member_data_published',
    '2026-12-30:BE:belgium-mr-party-cyberattack-member-data-published',
    'BE',
    'belgium-mr-party-cyberattack-member-data-published',
    'belgium mr party cyberattack hackers publish member and elected official data',
    '网络安全',
    '500+',
    500,
    96,
    '[{"title":"Le MR victime d''un piratage : les données de membres, anciens membres et mandataires publiées par des hackers","url":"https://www.rtbf.be/article/le-mr-victime-d-un-piratage-des-hackers-affirment-avoir-publie-les-donnees-d-adherents-d-elus-et-de-clients-11834722","source":"RTBF","snippet":"据比利时国家广播电视台 RTBF 报道，比利时主要政党革新运动党（MR）证实遭遇黑客攻击，攻击者不仅向大批关联人员发送挑衅邮件，还宣称已在网上公开了包括现任党员、前成员、公职代表及合作客户在内的个人数据，当地司法与数据保护机构已介入调查。"}]',
    'RTBF',
    'published',
    'trend_20261230_0000_belgium_mr_party_cyberattack_member_data_published',
    '2026-12-30T00:08:00.000Z',
    '2026-12-30T00:08:00.000Z',
    '2026-12-30T00:08:00.000Z'
  ),
  (
    'tt_20261230_0000_nasa_artemis_iii_sls_short_stack_rollout_tanking_test',
    '2026-12-30:IE:nasa-artemis-iii-sls-short-stack-rollout-tanking-test',
    'IE',
    'nasa-artemis-iii-sls-short-stack-rollout-tanking-test',
    'nasa sets artemis iii short stack rollout and tanking test coverage',
    '商业航天',
    '200+',
    200,
    98,
    '[{"title":"NASA Sets Artemis III Short Stack Rollout, Tanking Test Coverage","url":"https://www.nasa.gov/news-release/nasa-sets-artemis-iii-short-stack-rollout-tanking-test-coverage/","source":"NASA","snippet":"据 NASA 官方新闻稿发布，美国宇航局正推进阿尔忒弥斯 3 号（Artemis III）载人登月任务的又一重要工程里程碑：空间发射系统（SLS）重型火箭将以短堆叠构型转运至肯尼迪航天中心 39B 发射台，开展全流程低温推进剂加注测试（Tanking Test）以验证地面发射设施与箭体密封可靠性。"}]',
    'NASA',
    'published',
    'trend_20261230_0000_nasa_artemis_iii_sls_short_stack_rollout_tanking_test',
    '2026-12-30T00:09:00.000Z',
    '2026-12-30T00:09:00.000Z',
    '2026-12-30T00:09:00.000Z'
  ),
  (
    'tt_20261230_0000_wall_street_drops_ai_valuation_fears_magnificent_seven_down',
    '2026-12-30:KR:wall-street-drops-ai-valuation-fears-magnificent-seven-down',
    'KR',
    'wall-street-drops-ai-valuation-fears-magnificent-seven-down',
    'nasdaq falls on ai sustainability concerns and rising treasury yields magnificent 7 down',
    '科技股',
    '500+',
    500,
    96,
    '[{"title":"[속보] AI 우려·국채금리 상승에 뉴욕증시 하락…7대 기술주 일제히↓","url":"https://www.edaily.co.kr/News/Read?newsId=01981126645683768&mediaCodeNo=257","source":"이데일리","snippet":"据韩国财经媒体 eDaily（이데일리）报道，美股 2026 年末交易日三大股指集体走低，纳斯达克指数承压明显，大型科技“七巨头”股价全线收跌。市场分析认为，美债收益率走高、地缘局势扰动以及投资者对人工智能基础设施巨额资本开支商业回报周期的再评估，共同削弱了年末“圣诞行情”预期。"}]',
    '이데일리',
    'published',
    'trend_20261230_0000_wall_street_drops_ai_valuation_fears_magnificent_seven_down',
    '2026-12-30T00:10:00.000Z',
    '2026-12-30T00:10:00.000Z',
    '2026-12-30T00:10:00.000Z'
  ),
  (
    'tt_20261230_0000_nz_fintech_open_banking_revolution_too_timid',
    '2026-12-30:NZ:nz-fintech-open-banking-revolution-too-timid',
    'NZ',
    'nz-fintech-open-banking-revolution-too-timid',
    'new zealand open banking fintech revolution feijoa co founder mark white robinson',
    '金融科技',
    '500+',
    500,
    92,
    '[{"title":"The financial revolution NZ is being too timid about","url":"https://www.nzherald.co.nz/business/summer-questions-feijoa-co-founder-mark-white-robinson-on-kiwisaver-open-banking-and-nz-super/premium/JGSCQWBXK5CXNAUEZAOEWPO44Q/","source":"NZ Herald","snippet":"据《新西兰先驱报》（NZ Herald）报道，惠灵顿金融科技初创企业 Feijoa 联合创始人 Mark White-Robinson 在年终专访中指出，新西兰在开放银行（Open Banking）、KiwiSaver 养老金账户互联与金融数据互通方面推进过于谨慎，制约了本土金融科技生态的创新与消费者议价权。"}]',
    'NZ Herald',
    'published',
    'trend_20261230_0000_nz_fintech_open_banking_revolution_too_timid',
    '2026-12-30T00:11:00.000Z',
    '2026-12-30T00:11:00.000Z',
    '2026-12-30T00:11:00.000Z'
  ),
  (
    'tt_20261230_0000_japan_newspaper_circulation_drops_23_17m_2026_digital_shift',
    '2026-12-30:TW:japan-newspaper-circulation-drops-23-17m-2026-digital-shift',
    'TW',
    'japan-newspaper-circulation-drops-23-17m-2026-digital-shift',
    'japan newspaper circulation drops to 23.17 million in 2026 down 1.69 million',
    '数字化转型',
    '500+',
    500,
    91,
    '[{"title":"2026年の新聞発行部数は2,317万部、前年より169万部減 1世帯当たりは0.39部（日本新聞協会）","url":"https://kyodonewsprwire.jp/corp/shioj/13790/","source":"共同通信PRワイヤー","snippet":"据日本新闻协会通过共同社 PR Wire 发布的数据，截至 2026 年 10 月，日本 103 家加盟日报总发行量跌至 2,317 万份，较上年骤减 169 万份，平均每户订报量进一步降至 0.39 份。在曾经全球纸媒渗透率最高的日本市场，结构性萎缩仍在持续提速。"}]',
    '共同通信PRワイヤー',
    'published',
    'trend_20261230_0000_japan_newspaper_circulation_drops_23_17m_2026_digital_shift',
    '2026-12-30T00:12:00.000Z',
    '2026-12-30T00:12:00.000Z',
    '2026-12-30T00:12:00.000Z'
  ),
  (
    'tt_20261230_0000_netflix_2026_cancelations_27_shows_streaming_discipline',
    '2026-12-30:US:netflix-2026-cancelations-27-shows-streaming-discipline',
    'US',
    'netflix-2026-cancelations-27-shows-streaming-discipline',
    'netflix cancelations 2026 full list of 27 axed original shows',
    'Netflix',
    '200+',
    200,
    92,
    '[{"title":"Netflix Cancelations 2026: The Full List of All 27 Axed Shows","url":"https://www.whats-on-netflix.com/news/every-netflix-show-canceled-in-2026/","source":"What''s on Netflix","snippet":"据专业流媒体追踪媒体 What''s on Netflix 统计，2026 年全年 Netflix 共正式取消 27 部原创剧集与项目。平台在年末复盘期再次显现出以完播率、首月新增拉新效率及单集制作 ROI 为核心的数据驱动续订纪律。"}]',
    'What''s on Netflix',
    'published',
    'trend_20261230_0000_netflix_2026_cancelations_27_shows_streaming_discipline',
    '2026-12-30T00:13:00.000Z',
    '2026-12-30T00:13:00.000Z',
    '2026-12-30T00:13:00.000Z'
  ),
  (
    'tt_20261230_0000_nolan_the_prestige_leaving_netflix_licensing_rotation',
    '2026-12-30:GB:nolan-the-prestige-leaving-netflix-licensing-rotation',
    'GB',
    'nolan-the-prestige-leaving-netflix-licensing-rotation',
    'christopher nolan sci fi masterpiece the prestige leaving netflix ahead of theatrical release',
    'Netflix',
    '100+',
    100,
    89,
    '[{"title":"Christopher Nolan''s Sci-Fi Masterpiece Is Leaving Netflix Ahead of Historic Theatrical Release","url":"https://www.cbr.com/christopher-nolan-the-prestige-leaving-netflix-december-2026/","source":"Comic Book Resources","snippet":"据 Comic Book Resources（CBR）报道，由克里斯托弗·诺兰执导、克里斯蒂安·贝尔与休·杰克曼主演的高分科幻悬疑经典《致命魔术》（The Prestige）将在跨年窗口期正式退出 Netflix 片库，引发影迷抢看热潮，也再度放大了外界对流媒体版权周期性下架的关注。"}]',
    'Comic Book Resources',
    'published',
    'trend_20261230_0000_nolan_the_prestige_leaving_netflix_licensing_rotation',
    '2026-12-30T00:14:00.000Z',
    '2026-12-30T00:14:00.000Z',
    '2026-12-30T00:14:00.000Z'
  ),
  (
    'tt_20261230_0000_atomic_blonde_netflix_january_2027_catalog_refresh',
    '2026-12-30:GB:atomic-blonde-netflix-january-2027-catalog-refresh',
    'GB',
    'atomic-blonde-netflix-january-2027-catalog-refresh',
    'charlize theron graphic novel action thriller atomic blonde heading to netflix january 2027',
    'Netflix',
    '100+',
    100,
    88,
    '[{"title":"Charlize Theron’s Blistering Graphic Novel Action Thriller Is Heading to Netflix Very Soon","url":"https://comicbook.com/movies/news/charlize-therons-blistering-graphic-novel-action-thriller-is-heading-to-netflix-very-soon/","source":"ComicBook.com","snippet":"据 ComicBook.com 报道，随着 2027 年 1 月片单更新，查理兹·塞隆主演的高口碑漫画改编动作惊悚片《极寒之城》（Atomic Blonde）将正式登陆 Netflix，与一批新年授权电影共同拉动假日季后的平台活跃度与留存。"}]',
    'ComicBook.com',
    'published',
    'trend_20261230_0000_atomic_blonde_netflix_january_2027_catalog_refresh',
    '2026-12-30T00:15:00.000Z',
    '2026-12-30T00:15:00.000Z',
    '2026-12-30T00:15:00.000Z'
  ),
  (
    'tt_20261230_0000_sydney_summer_storm_grid_resilience_vs_ai_anxiety',
    '2026-12-30:AU:sydney-summer-storm-grid-resilience-vs-ai-anxiety',
    'AU',
    'sydney-summer-storm-grid-resilience-vs-ai-anxiety',
    'sydney storms i prepared for ai apocalypse then a summer storm took out my christmas',
    '电网韧性',
    '200+',
    200,
    93,
    '[{"title":"I prepared for the AI apocalypse, then a summer storm took out my Christmas","url":"https://www.smh.com.au/national/nsw/i-prepared-for-the-ai-apocalypse-then-a-summer-storm-took-out-my-christmas-20261229-p61p4i.html","source":"SMH.com.au","snippet":"据《悉尼先驱晨报》（SMH）专栏报道，一场突如其来的夏季强风暴在圣诞假期导致悉尼部分地区电力与通信中断，作者借亲身经历指出，公众与科技界热衷讨论遥远的“AI 失控风险”，却往往低估了极端天气对现代城市电网、通信基站与家庭应急体系的现实冲击。"}]',
    'SMH.com.au',
    'published',
    'trend_20261230_0000_sydney_summer_storm_grid_resilience_vs_ai_anxiety',
    '2026-12-30T00:16:00.000Z',
    '2026-12-30T00:16:00.000Z',
    '2026-12-30T00:16:00.000Z'
  ),
  (
    'tt_20261230_0000_france_cheque_energie_2026_digital_portal_deadline',
    '2026-12-30:FR:france-cheque-energie-2026-digital-portal-deadline',
    'FR',
    'france-cheque-energie-2026-digital-portal-deadline',
    'france cheque energie 2026 online application deadline dec 31',
    '数字政务',
    '200+',
    200,
    90,
    '[{"title":"Chèque énergie: plus que quelques jours pour en faire la demande, voici la marche à suivre","url":"https://rmc.bfmtv.com/conso/maison/cheque-energie-plus-que-quelques-jours-pour-en-faire-la-demande-voici-la-marche-a-suivre_AN-202612290202.html","source":"RMC","snippet":"据法国媒体 RMC 报道，法国 2026 年度面向中低收入家庭的能源补贴（Chèque énergie）补申窗口将于 12 月 31 日中午正式截止。由于部分符合条件家庭未能被自动税务匹配覆盖，政府正通过官方线上门户与简化申领通道提醒居民抓紧在截止前提交核验。"}]',
    'RMC',
    'published',
    'trend_20261230_0000_france_cheque_energie_2026_digital_portal_deadline',
    '2026-12-30T00:17:00.000Z',
    '2026-12-30T00:17:00.000Z',
    '2026-12-30T00:17:00.000Z'
  ),
  (
    'tt_20261230_0000_singapore_budget_2027_economic_fiscal_outlook_jeffrey_siow',
    '2026-12-30:SG:singapore-budget-2027-economic-fiscal-outlook-jeffrey-siow',
    'SG',
    'singapore-budget-2027-economic-fiscal-outlook-jeffrey-siow',
    'singapore budget 2027 jeffrey siow economic policy spotlight cna',
    '新加坡',
    '2000+',
    2000,
    91,
    '[{"title":"All eyes on Jeffrey Siow as Budget 2027 puts his growing political stature in spotlight: Analysts","url":"https://www.channelnewsasia.com/singapore/jeffrey-siow-budget-2027-growing-political-stature-spotlight-6741551","source":"CNA","snippet":"据亚洲新闻台（CNA）报道，随着新加坡 2027 财年预算案临近，各界高度关注第二财政部长萧振祥（Jeffrey Siow）即将发表的预算案部署。分析人士指出，在全球宏观经济不确定性与技术加速演进的背景下，新预算案在财政稳健、产业升级与企业数字化扶持方面的政策风向备受瞩目。"}]',
    'CNA',
    'published',
    'trend_20261230_0000_singapore_budget_2027_economic_fiscal_outlook_jeffrey_siow',
    '2026-12-30T00:18:00.000Z',
    '2026-12-30T00:18:00.000Z',
    '2026-12-30T00:18:00.000Z'
  ),
  (
    'tt_20261230_0000_el_nino_2026_2027_winter_ocean_cooling_mexico_cold_fronts',
    '2026-12-30:MX:el-nino-2026-2027-winter-ocean-cooling-mexico-cold-fronts',
    'MX',
    'el-nino-2026-2027-winter-ocean-cooling-mexico-cold-fronts',
    'el nino winter 2026 2027 warm water reserve declines cold air mexico january',
    '极端天气',
    '200+',
    200,
    90,
    '[{"title":"El Niño este invierno 2026-2027: disminuye reserva de agua cálida, pero efectos de frío seguirán en México en enero","url":"https://www.meteored.mx/noticias/prediccion/el-nino-este-invierno-2026-2027-disminuye-reserva-de-agua-calida-pero-efectos-de-frio-seguiran-en-mexico-en-enero-clima-nevadas-aire-polar.html","source":"Meteored México","snippet":"据气象机构 Meteored México 报道，当前 2026–2027 冬季厄尔尼诺（El Niño）虽仍维持强级别，但赤道太平洋次表层暖水储备已出现衰减迹象、冷水团正逐步逼近美洲沿岸；不过受滞后大气环流影响，墨西哥在 2027 年 1 月仍将遭遇多轮极地冷空气南下及强降雨雪过程。"}]',
    'Meteored México',
    'published',
    'trend_20261230_0000_el_nino_2026_2027_winter_ocean_cooling_mexico_cold_fronts',
    '2026-12-30T00:19:00.000Z',
    '2026-12-30T00:19:00.000Z',
    '2026-12-30T00:19:00.000Z'
  ),
  (
    'tt_20261230_0000_brazil_new_year_extreme_heat_40c_southern_storms_grid_load',
    '2026-12-30:BR:brazil-new-year-extreme-heat-40c-southern-storms-grid-load',
    'BR',
    'brazil-new-year-extreme-heat-40c-southern-storms-grid-load',
    'brazil new year heatwave rio 40c southern states severe storms hail 100kmh',
    '极端天气',
    '500+',
    500,
    90,
    '[{"title":"Semana do Ano Novo: Calor pode levar Rio a quase 40°C, enquanto RS, SC e PR têm risco de temporais nesta terça; veja previsão","url":"https://oglobo.globo.com/blogs/clima-extremo/post/2026/12/semana-do-ano-novo-calor-pode-levar-rio-a-quase-40c-enquanto-rs-sc-e-pr-tem-risco-de-temporais-nesta-terca-veja-previsao.ghtml","source":"O GLOBO","snippet":"据巴西《环球报》（O GLOBO）气候专栏报道，2026 年最后一周巴西东南部与中西部持续受高温热浪笼罩，里约热内卢体感与气温直逼 40℃；与此同时，南部南里奥格兰德、圣卡塔琳娜及巴拉那三州因暖湿与冷锋交汇，面临强降雨、冰雹及高达每小时 100 公里的雷暴大风威胁。"}]',
    'O GLOBO',
    'published',
    'trend_20261230_0000_brazil_new_year_extreme_heat_40c_southern_storms_grid_load',
    '2026-12-30T00:20:00.000Z',
    '2026-12-30T00:20:00.000Z',
    '2026-12-30T00:20:00.000Z'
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
