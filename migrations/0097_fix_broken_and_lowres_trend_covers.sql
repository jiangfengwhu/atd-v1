-- Idempotent migration to remediate broken (HTTP 404), coverless (0054), and priority <1200px historical trend covers.
-- All replacement URLs are live-verified HTTPS image/* covers with pixel width >= 1200px.
-- Every UPDATE statement includes an exact original image_url (or empty) guard so manual edits are never overwritten.

-- 1. [404] trend_20261222_2000_emtech_predics_rcs_stealth_sim (404 -> 1200x630 jpeg)
UPDATE posts
SET
  image_url = 'https://ssbulten.com.tr/images/og-default.jpg',
  images_json = '[{"url":"https://ssbulten.com.tr/images/og-default.jpg","alt":"工业软件自主化再进一步：土耳其 Emtech 推出自研高频雷达散射截面（RCS）仿真工具 Predics相关配图"}]',
  updated_at = '2026-12-26T14:00:00.000Z'
WHERE id = 'trend_20261222_2000_emtech_predics_rcs_stealth_sim'
  AND image_url = 'https://ssbulten.com.tr/gundem/kart/33809.jpg?v=55e71695';

-- 2. [0054-empty] trend_20261222_2300_zcash_jumps_22pct_anthropic_privacy_catalyst (0054-empty -> 1200x675 jpeg)
UPDATE posts
SET
  image_url = 'https://newsbit.nl/app/uploads/2025/05/AdobeStock_1055254738-scaled-1200x675.jpeg',
  images_json = '[{"url":"https://newsbit.nl/app/uploads/2025/05/AdobeStock_1055254738-scaled-1200x675.jpeg","alt":"比特币反弹突破 4.78 万美元，隐私币 Zcash 受 Anthropic 相关消息催化暴涨 22%，引爆「ZK + 配图"}]',
  updated_at = '2026-12-26T14:00:00.000Z'
WHERE id = 'trend_20261222_2300_zcash_jumps_22pct_anthropic_privacy_catalyst'
  AND (image_url IS NULL OR trim(image_url) = '');

-- 3. [0054-empty] trend_20261223_0100_keisei_oshiage_line_train_derailment_halt (0054-empty -> 1920x1080 avif)
UPDATE posts
SET
  image_url = 'https://imgu.web.nhk/news/u/news/nd/kiji/20261223de96046/20261223de96046_E0000305687_1_l.jpg',
  images_json = '[{"url":"https://imgu.web.nhk/news/u/news/nd/kiji/20261223de96046/20261223de96046_E0000305687_1_l.jpg","alt":"日本京成电铁押上线突发列车脱轨事故！全线紧急暂停运营，高密度都市圈轨交安全监测再受审视配图"}]',
  updated_at = '2026-12-26T14:00:00.000Z'
WHERE id = 'trend_20261223_0100_keisei_oshiage_line_train_derailment_halt'
  AND (image_url IS NULL OR trim(image_url) = '');

-- 4. [0054-empty] trend_20261223_0800_nexus_mods_warns_unofficial_gta6_pc_malware (0054-empty -> 1200x630 jpeg)
UPDATE posts
SET
  image_url = 'https://www.rockstargames.com/VI/_next/static/media/meta.0t8ty~nlmxq2s.jpg?F4FJbw2R5zU8m64tFK9Tz',
  images_json = '[{"url":"https://www.rockstargames.com/VI/_next/static/media/meta.0t8ty~nlmxq2s.jpg?F4FJbw2R5zU8m64tFK9Tz","alt":"千万别点！Nexus Mods 紧急拉响警报：网传「非官方 GTA 6 PC 版」实为高危恶意软件诱饵，玩家切勿冒险下载配图"}]',
  updated_at = '2026-12-26T14:00:00.000Z'
WHERE id = 'trend_20261223_0800_nexus_mods_warns_unofficial_gta6_pc_malware'
  AND (image_url IS NULL OR trim(image_url) = '');

-- 5. [0054-empty] trend_20261223_1600_mainly_miles_singapore_airlines_lounge_eligibility_finder (0054-empty -> 2000x1333 jpeg)
UPDATE posts
SET
  image_url = 'https://mainlymiles.com/wp-content/uploads/2026/12/Entrance-Sign-4.jpg',
  images_json = '[{"url":"https://mainlymiles.com/wp-content/uploads/2026/12/Entrance-Sign-4.jpg","alt":"把复杂航司规则做成「傻瓜式交互工具」！Mainly Miles 上线新加坡航空全球贵宾室资格查询器，垂直内容工具化再进化配图"}]',
  updated_at = '2026-12-26T14:00:00.000Z'
WHERE id = 'trend_20261223_1600_mainly_miles_singapore_airlines_lounge_eligibility_finder'
  AND (image_url IS NULL OR trim(image_url) = '');

-- 6. [0054-empty] trend_20261224_0000_samsung_display_ces_2027_5200_nit_qd_oled (0054-empty -> 1600x899 jpeg)
UPDATE posts
SET
  image_url = 'https://www.engadget.com/img/gallery/samsung-display-teases-bigger-and-brighter-qd-oled-tvs-for-ces-2027/l-intro-1798026288.jpg',
  images_json = '[{"url":"https://www.engadget.com/img/gallery/samsung-display-teases-bigger-and-brighter-qd-oled-tvs-for-ces-2027/l-intro-1798026288.jpg","alt":"峰值亮度飙升至 5,200 尼特！三星显示预热 CES 2027 新一代 QD-OLED 面板，并首次新增 83 英寸规配图"}]',
  updated_at = '2026-12-26T14:00:00.000Z'
WHERE id = 'trend_20261224_0000_samsung_display_ces_2027_5200_nit_qd_oled'
  AND (image_url IS NULL OR trim(image_url) = '');

-- 7. [low-width] trend_20261222_2300_aaoi_applied_optoelectronics_valuation_debate (600px -> 1600x900 webp)
UPDATE posts
SET
  image_url = 'https://res.cloudinary.com/tikr/images/w_1600,c_scale/f_webp,q_auto/v1786873474/images/AAOI-stock_124541605e9/AAOI-stock_124541605e9.png?_i=AA',
  images_json = '[{"url":"https://res.cloudinary.com/tikr/images/w_1600,c_scale/f_webp,q_auto/v1786873474/images/AAOI-stock_124541605e9/AAOI-stock_124541605e9.png?_i=AA","alt":"800G/1.6T 光模块热潮下的多空激辩：AAOI 还能再涨 42% 吗？华尔街机构围绕盈利兑现产生剧烈分歧相关配图"}]',
  updated_at = '2026-12-26T14:00:00.000Z'
WHERE id = 'trend_20261222_2300_aaoi_applied_optoelectronics_valuation_debate'
  AND image_url = 'https://res.cloudinary.com/tikr/images/w_600,h_400,c_scale/f_webp,q_auto/v1786873474/images/AAOI-stock_124541605e9/AAOI-stock_124541605e9.png?_i=AA';

-- 8. [low-width] trend_20261223_0200_nz_cyber_staff_leave_cancelled_holiday_risk (600px -> 1600x900 jpeg)
UPDATE posts
SET
  image_url = 'https://tvnz-1-news-prod.cdn.arcpublishing.com/resizer/v2/cyber-attacks-what-people-can-do-to-protect-their-data-G3L44D2HVRC4FL4QR72B6YSN4Y.png?auth=36bb5c922f2cbbfae859bbd4f7420d220dc4a2e5ab66a4f96ace0126b7470dd3&quality=70&width=1600&height=900&focal=0%2C0',
  images_json = '[{"url":"https://tvnz-1-news-prod.cdn.arcpublishing.com/resizer/v2/cyber-attacks-what-people-can-do-to-protect-their-data-G3L44D2HVRC4FL4QR72B6YSN4Y.png?auth=36bb5c922f2cbbfae859bbd4f7420d220dc4a2e5ab66a4f96ace0126b7470dd3&quality=70&width=1600&height=900&focal=0%2C0","alt":"全球网络攻击高发期严阵以待！新西兰紧急取消部分网安人员圣诞休假，总理称当前攻击风险可控相关配图"}]',
  updated_at = '2026-12-26T14:00:00.000Z'
WHERE id = 'trend_20261223_0200_nz_cyber_staff_leave_cancelled_holiday_risk'
  AND image_url = 'https://tvnz-1-news-prod.cdn.arcpublishing.com/resizer/v2/cyber-attacks-what-people-can-do-to-protect-their-data-G3L44D2HVRC4FL4QR72B6YSN4Y.png?auth=36bb5c922f2cbbfae859bbd4f7420d220dc4a2e5ab66a4f96ace0126b7470dd3&quality=70&width=600&height=315&focal=0%2C0';

-- 9. [low-width] trend_20261222_2200_hk_data_leak_precision_scam_privacy_law (618px -> 1280x960 jpeg)
UPDATE posts
SET
  image_url = 'https://newsstatic.rthk.hk/images/mfile_1882490_1_L_20261222193633.jpg',
  images_json = '[{"url":"https://newsstatic.rthk.hk/images/mfile_1882490_1_L_20261222193633.jpg","alt":"家品店消费后遭精准电骗损失逾 150 万港元！香港社会热议商户资料外泄问责与修订《私隐条例》相关配图"}]',
  updated_at = '2026-12-26T14:00:00.000Z'
WHERE id = 'trend_20261222_2200_hk_data_leak_precision_scam_privacy_law'
  AND image_url = 'https://newsstatic.rthk.hk/images/mfile_1882490_1_M_20261222193633.jpg';

-- 10. [low-width] trend_20261223_1000_tokyo_keisei_oshiage_train_derailment_rail_safety (618px -> 1280x960 jpeg)
UPDATE posts
SET
  image_url = 'https://newsstatic.rthk.hk/images/mfile_1882545_1_L_20261223091212.jpg',
  images_json = '[{"url":"https://newsstatic.rthk.hk/images/mfile_1882545_1_L_20261223091212.jpg","alt":"日本东京早高峰发生列车出轨意外！京成电铁押上线车厢偏移脱轨致 4 人受伤，高密度都市圈老旧轨交预警机制再受审视相关配图"}]',
  updated_at = '2026-12-26T14:00:00.000Z'
WHERE id = 'trend_20261223_1000_tokyo_keisei_oshiage_train_derailment_rail_safety'
  AND image_url = 'https://newsstatic.rthk.hk/images/mfile_1882545_1_M_20261223091212.jpg';

-- 11. [low-width] trend_20261223_1200_shenzhou_23_hong_kong_astronaut_lai_ka_ying_briefing (618px -> 1280x960 jpeg)
UPDATE posts
SET
  image_url = 'https://newsstatic.rthk.hk/images/mfile_1882593_1_L_20261223161101.jpg',
  images_json = '[{"url":"https://newsstatic.rthk.hk/images/mfile_1882593_1_L_20261223161101.jpg","alt":"神舟二十三号香港航天员黎家盈亮相国新办交流会，以「感恩、值得、责任」总结飞天任务相关配图"}]',
  updated_at = '2026-12-26T14:00:00.000Z'
WHERE id = 'trend_20261223_1200_shenzhou_23_hong_kong_astronaut_lai_ka_ying_briefing'
  AND image_url = 'https://newsstatic.rthk.hk/images/mfile_1882593_1_M_20261223161101.jpg';

-- 12. [low-width] trend_20261222_redmi_note18_promax (700px -> 1440x824 jpeg)
UPDATE posts
SET
  image_url = 'https://n.sinaimg.cn/sinakd/sni/664/w1440h824/20261222/7d2b-73df4275a842eba5fd4b72dd1b367987.jpg',
  images_json = '[{"url":"https://n.sinaimg.cn/sinakd/sni/664/w1440h824/20261222/7d2b-73df4275a842eba5fd4b72dd1b367987.jpg","alt":"13500mAh 电池配 7 英寸大屏！小米 REDMI Note 18 Pro Max 国补价 1784.15 元起把网友整不会了相关配图"}]',
  updated_at = '2026-12-26T14:00:00.000Z'
WHERE id = 'trend_20261222_redmi_note18_promax'
  AND image_url = 'https://k.sinaimg.cn/n/sinakd/sni/664/w1440h824/20261222/7d2b-73df4275a842eba5fd4b72dd1b367987.jpg/w700d1q75cms.jpg';

-- 13. [low-width] trend_20261222_2100_tesonet_zalgiris_acquire_utma_sportstech (710px -> 1200x800 jpeg)
UPDATE posts
SET
  image_url = 'https://images.delfi.lt/media-api-image-cropper/v1/7734445d-8335-43ae-b007-445cbfc3a940.jpg?w=1200&h=800',
  images_json = '[{"url":"https://images.delfi.lt/media-api-image-cropper/v1/7734445d-8335-43ae-b007-445cbfc3a940.jpg?w=1200&h=800","alt":"NordVPN 背后科技巨头跨界体育！Tesonet 联手 Žalgiris 控股格斗赛事 UTMA，用数字化重塑垂直体育 IP相关配图"}]',
  updated_at = '2026-12-26T14:00:00.000Z'
WHERE id = 'trend_20261222_2100_tesonet_zalgiris_acquire_utma_sportstech'
  AND image_url = 'https://tie2.lt/wp-content/uploads/2026/12/image-318.jpeg';

-- 14. [low-width] trend_20261223_1000_spain_dgt_sede_electronica_cyberattack_alert (720px -> 1920x1079 avif)
UPDATE posts
SET
  image_url = 'https://imagenes.atresplayer.com/atp/clipping/cmsimages01/2025/05/19/E61EBC22-A623-460A-84A4-21C8DE30F1D6/1920x1080.jpg',
  images_json = '[{"url":"https://imagenes.atresplayer.com/atp/clipping/cmsimages01/2025/05/19/E61EBC22-A623-460A-84A4-21C8DE30F1D6/1920x1080.jpg","alt":"西班牙交通总局（DGT）电子政务门户再成网络攻击目标！车主数据保护与公共服务连续性面临双重压力测试相关配图"}]',
  updated_at = '2026-12-26T14:00:00.000Z'
WHERE id = 'trend_20261223_1000_spain_dgt_sede_electronica_cyberattack_alert'
  AND image_url = 'https://imagenes.atresplayer.com/atp/clipping/cmsimages01/2025/05/19/E61EBC22-A623-460A-84A4-21C8DE30F1D6//720x540.jpg';

-- 15. [low-width] trend_20261222_2000_israel_thousands_businesses_cyber_wave (800px -> 5472x3648 jpeg)
UPDATE posts
SET
  image_url = 'https://res.cloudinary.com/globes/image/upload/v1731417883/direct/shutterstock_1331621687_kgdymo.jpg',
  images_json = '[{"url":"https://res.cloudinary.com/globes/image/upload/v1731417883/direct/shutterstock_1331621687_kgdymo.jpg","alt":"10 天内数千家企业遭密集网攻与诈骗！以色列商业界遭遇高强度数字欺诈浪潮相关配图"}]',
  updated_at = '2026-12-26T14:00:00.000Z'
WHERE id = 'trend_20261222_2000_israel_thousands_businesses_cyber_wave'
  AND image_url = 'https://res.cloudinary.com/globes/image/upload/t_800X392/v1731417883/direct/shutterstock_1331621687_kgdymo.jpg';

-- 16. [low-width] trend_20261223_0800_sekiro_anime_movie_tv_edit_fromsoftware_apology (800px -> 1200x630 jpeg)
UPDATE posts
SET
  image_url = 'https://static.invenglobal.com/upload/image/2026/12/22/i1797955213911292.jpeg',
  images_json = '[{"url":"https://static.invenglobal.com/upload/image/2026/12/22/i1797955213911292.jpeg","alt":"剧场版竟是 TV 动画剪辑版？《只狼》动画电影宣发翻车引众怒，FromSoftware 与制作委员会双双发布致歉声明相关配图"}]',
  updated_at = '2026-12-26T14:00:00.000Z'
WHERE id = 'trend_20261223_0800_sekiro_anime_movie_tv_edit_fromsoftware_apology'
  AND image_url = 'https://static.invenglobal.com/upload/thumb/2026/12/22/c/n1797955213911292.jpg';

-- 17. [low-width] trend_20261222_1700_movistar_router_rce_zero_day (840px -> 1205x460 jpeg)
UPDATE posts
SET
  image_url = 'https://i.blogs.es/914cab/router-hgu-o2/1366_521.jpeg',
  images_json = '[{"url":"https://i.blogs.es/914cab/router-hgu-o2/1366_521.jpeg","alt":"运营商宽带路由器曝高危远程命令注入零日漏洞：Exploit 已流出，补丁仍未全面推送相关配图"}]',
  updated_at = '2026-12-26T14:00:00.000Z'
WHERE id = 'trend_20261222_1700_movistar_router_rce_zero_day'
  AND image_url = 'https://i.blogs.es/914cab/router-hgu-o2/840_560.jpeg';

-- 18. [low-width] trend_20261222_1900_ai_agents_2026_review_2027_disruption (862px -> 1600x900 jpeg)
UPDATE posts
SET
  image_url = 'https://live-production.wcms.abc-cdn.net.au/3119dbfb1e6299bfb0fcd2052a9c62f3?impolicy=wcms_watermark_news&cropH=1688&cropW=3000&xPos=0&yPos=118&width=1600&height=900&imformat=generic',
  images_json = '[{"url":"https://live-production.wcms.abc-cdn.net.au/3119dbfb1e6299bfb0fcd2052a9c62f3?impolicy=wcms_watermark_news&cropH=1688&cropW=3000&xPos=0&yPos=118&width=1600&height=900&imformat=generic","alt":"2026 年 AI 年度复盘：从「失控智能体筹办婚礼」到 2027 年更剧烈的自动化冲击波相关配图"}]',
  updated_at = '2026-12-26T14:00:00.000Z'
WHERE id = 'trend_20261222_1900_ai_agents_2026_review_2027_disruption'
  AND image_url = 'https://live-production.wcms.abc-cdn.net.au/3119dbfb1e6299bfb0fcd2052a9c62f3?impolicy=wcms_watermark_news&cropH=1688&cropW=3000&xPos=0&yPos=118&width=862&height=485&imformat=generic';

-- 19. [low-width] trend_20261222_2200_australia_cyber_attacks_supply_chain_warning (862px -> 1600x900 jpeg)
UPDATE posts
SET
  image_url = 'https://live-production.wcms.abc-cdn.net.au/4d2d3e8e4d205878482228cf2cb7c0e2?impolicy=wcms_watermark_news&cropH=3934&cropW=6994&xPos=624&yPos=208&width=1600&height=900&imformat=generic',
  images_json = '[{"url":"https://live-production.wcms.abc-cdn.net.au/4d2d3e8e4d205878482228cf2cb7c0e2?impolicy=wcms_watermark_news&cropH=3934&cropW=6994&xPos=624&yPos=208&width=1600&height=900&imformat=generic","alt":"澳大利亚银行与商超连遭网络攻击，总理呼吁理性采购勿恐慌囤货：网络犯罪正精准打击民生供应链相关配图"}]',
  updated_at = '2026-12-26T14:00:00.000Z'
WHERE id = 'trend_20261222_2200_australia_cyber_attacks_supply_chain_warning'
  AND image_url = 'https://live-production.wcms.abc-cdn.net.au/4d2d3e8e4d205878482228cf2cb7c0e2?impolicy=wcms_watermark_news&cropH=3934&cropW=6994&xPos=624&yPos=208&width=862&height=485&imformat=generic';

-- 20. [low-width] trend_20261223_0600_south_australia_preventive_power_shutoff_fire_risk (862px -> 1600x900 jpeg)
UPDATE posts
SET
  image_url = 'https://live-production.wcms.abc-cdn.net.au/7e7b45cdd8ba83621bf98bb40a1f89e8?impolicy=wcms_watermark_news&cropH=1080&cropW=1920&xPos=0&yPos=0&width=1600&height=900&imformat=generic',
  images_json = '[{"url":"https://live-production.wcms.abc-cdn.net.au/7e7b45cdd8ba83621bf98bb40a1f89e8?impolicy=wcms_watermark_news&cropH=1080&cropW=1920&xPos=0&yPos=0&width=1600&height=900&imformat=generic","alt":"为防山火主动拉闸断电数千户！南澳电网运营商回应预警不足质疑，极端气候下「预防性断电」考验现代电网韧性相关配图"}]',
  updated_at = '2026-12-26T14:00:00.000Z'
WHERE id = 'trend_20261223_0600_south_australia_preventive_power_shutoff_fire_risk'
  AND image_url = 'https://live-production.wcms.abc-cdn.net.au/7e7b45cdd8ba83621bf98bb40a1f89e8?impolicy=wcms_watermark_news&cropH=1080&cropW=1920&xPos=0&yPos=0&width=862&height=485&imformat=generic';

-- 21. [low-width] trend_20261223_0800_bpost_cyberattack_300k_citizens_data_risk (900px -> 1600x900 jpeg)
UPDATE posts
SET
  image_url = 'https://www.lalibre.be/resizer/v2/EOLE45MQ6JFIFAYNKFIMXP5RR4.jpg?auth=5b66b7344602090eef4912014d6dc7b77fe06d890b18bbfddb2a7482fdc22df8&width=1600&height=900&quality=85&focal=2264%2C1508',
  images_json = '[{"url":"https://www.lalibre.be/resizer/v2/EOLE45MQ6JFIFAYNKFIMXP5RR4.jpg?auth=5b66b7344602090eef4912014d6dc7b77fe06d890b18bbfddb2a7482fdc22df8&width=1600&height=900&quality=85&focal=2264%2C1508","alt":"比利时国家邮政 bpost 证实遭网络攻击！近 30 万民众个人数据面临泄露风险，年末物流高峰期基础设施再受严峻考验相关配图"}]',
  updated_at = '2026-12-26T14:00:00.000Z'
WHERE id = 'trend_20261223_0800_bpost_cyberattack_300k_citizens_data_risk'
  AND image_url = 'https://www.lalibre.be/resizer/v2/EOLE45MQ6JFIFAYNKFIMXP5RR4.jpg?auth=5b66b7344602090eef4912014d6dc7b77fe06d890b18bbfddb2a7482fdc22df8&width=900&height=471&quality=85&focal=2264%2C1508';

-- 22. [low-width] trend_20261222_2100_midinero_uruguay_fintech_outage_bcu (912px -> 1200x800 webp)
UPDATE posts
SET
  image_url = 'https://ladiaria.com.uy/media/photologue/photos/cache/RS390813_20261222-RVA-RVA_2572-lpr_article_main.webp?r=LTQ07W0sDNjK4NJx',
  images_json = '[{"url":"https://ladiaria.com.uy/media/photologue/photos/cache/RS390813_20261222-RVA-RVA_2572-lpr_article_main.webp?r=LTQ07W0sDNjK4NJx","alt":"乌拉圭主流电子钱包 MiDinero 持续宕机引央行介入，拉美数字支付平台核心账务韧性迎大考相关配图"}]',
  updated_at = '2026-12-26T14:00:00.000Z'
WHERE id = 'trend_20261222_2100_midinero_uruguay_fintech_outage_bcu'
  AND image_url = 'https://imagenes.montevideo.com.uy/imgnoticias/202612/_W1200/983924.jpg';

-- 23. [low-width] trend_20261222_1800_aramco_stadium_leed_platinum (1000px -> 3200x1800 webp)
UPDATE posts
SET
  image_url = 'https://assets.goal.com/images/v3/getty-2305326738/crop/MM5DGMRQGA5DCOBQGA5G433XMU5DAORRGY3Q====/GettyImages-2305326738.jpg',
  images_json = '[{"url":"https://assets.goal.com/images/v3/getty-2305326738/crop/MM5DGMRQGA5DCOBQGA5G433XMU5DAORRGY3Q====/GettyImages-2305326738.jpg","alt":"沙特 4.7 万座「旋涡」阿美体育场斩获 LEED 铂金认证：高温沙漠中的微气候与智能制冷工程样本相关配图"}]',
  updated_at = '2026-12-26T14:00:00.000Z'
WHERE id = 'trend_20261222_1800_aramco_stadium_leed_platinum'
  AND image_url = 'https://media.caboodleai.net/civilengineering/19a/4f7625da-5bd5-4657-815d-429b939d7915.jpg';

-- 24. [low-width] trend_20261222_2200_gta6_pc_release_window_earlier_report (1000px -> 1200x720 jpeg)
UPDATE posts
SET
  image_url = 'https://www.muycomputer.com/wp-content/uploads/2026/12/GTA-VI-PC-lanzamiento.jpg',
  images_json = '[{"url":"https://www.muycomputer.com/wp-content/uploads/2026/12/GTA-VI-PC-lanzamiento.jpg","alt":"《GTA VI》官方 PC 版有望比预期更早到来！跨平台引擎优化、显卡硬件门槛与光追画质再引热议相关配图"}]',
  updated_at = '2026-12-26T14:00:00.000Z'
WHERE id = 'trend_20261222_2200_gta6_pc_release_window_earlier_report'
  AND image_url = 'https://www.muycomputer.com/wp-content/uploads/2026/12/GTA-VI-PC-lanzamiento-1000x600.jpg';

-- 25. [low-width] trend_20261223_0800_chatgpt_1_2_billion_users_multilingual_india_growth (1000px -> 1200x675 jpeg)
UPDATE posts
SET
  image_url = 'https://indiantelevision.com/wp-content/uploads/2026/11/OpenAI-1.jpg',
  images_json = '[{"url":"https://indiantelevision.com/wp-content/uploads/2026/11/OpenAI-1.jpg","alt":"ChatGPT 全球用户强势突破 12 亿！免费策略、多语言能力与非美市场成增长主引擎，印度周活领跑全球相关配图"}]',
  updated_at = '2026-12-26T14:00:00.000Z'
WHERE id = 'trend_20261223_0800_chatgpt_1_2_billion_users_multilingual_india_growth'
  AND image_url = 'https://indiantelevision.com/wp-content/uploads/2026/11/OpenAI-1-1000x600.jpg';

-- 26. [low-width] trend_20261223_1400_netherlands_landal_customer_data_leak_phishing_alert (1000px -> 2560x1707 jpeg)
UPDATE posts
SET
  image_url = 'https://cdn.maxvakantieman.nl/2026/12/Landal-ANP-346652440-scaled.jpg',
  images_json = '[{"url":"https://cdn.maxvakantieman.nl/2026/12/Landal-ANP-346652440-scaled.jpg","alt":"欧洲度假村巨头 Landal 突发客户数据泄露警报：姓名、住址与电话外泄，紧急提醒防范精准钓鱼短信相关配图"}]',
  updated_at = '2026-12-26T14:00:00.000Z'
WHERE id = 'trend_20261223_1400_netherlands_landal_customer_data_leak_phishing_alert'
  AND image_url = 'https://cdn.maxvakantieman.nl/2026/12/Landal-shutterstock_2330773941.jpg';

-- 27. [low-width] trend_20261222_1800_predator_spyware_greece_trial (1020px -> 1403x864 jpeg)
UPDATE posts
SET
  image_url = 'https://www.koutipandoras.gr/wp-content/uploads/2026/12/koukakis_kesses-1403x864-1.jpg',
  images_json = '[{"url":"https://www.koutipandoras.gr/wp-content/uploads/2026/12/koukakis_kesses-1403x864-1.jpg","alt":"希腊「捕食者（Predator）」商用间谍软件监听案关键开庭，移动端零日漏洞监管风暴再起相关配图"}]',
  updated_at = '2026-12-26T14:00:00.000Z'
WHERE id = 'trend_20261222_1800_predator_spyware_greece_trial'
  AND image_url = 'https://www.efsyn.gr/wp-content/uploads/2025/11/koukakis-thanassis-1020.jpg';

-- 28. [low-width] trend_20261222_1700_ftc_sues_roblox_safety (1024px -> 1200x630 webp)
UPDATE posts
SET
  image_url = 'https://media-cldnry.s-nbcnews.com/image/upload/t_nbcnews-fp-1200-630,f_auto,q_auto:best/rockcms/2026-04/260413-roblox-vl-239p-ecd637.jpg',
  images_json = '[{"url":"https://media-cldnry.s-nbcnews.com/image/upload/t_nbcnews-fp-1200-630,f_auto,q_auto:best/rockcms/2026-04/260413-roblox-vl-239p-ecd637.jpg","alt":"FTC 联合两州正式起诉 Roblox 及 CEO：指控儿童安全承诺沦为空谈，UGC 平台合规警钟拉响相关配图"}]',
  updated_at = '2026-12-26T14:00:00.000Z'
WHERE id = 'trend_20261222_1700_ftc_sues_roblox_safety'
  AND image_url = 'https://ichef.bbci.co.uk/news/1024/branded_news/ceb1/live/a9362ce0-fdf9-11f1-9c21-952c94c219bc.jpg';

-- 29. [low-width] trend_20261222_1900_canada_cash_offline_cyber_preparedness (1024px -> 1240x827 jpeg)
UPDATE posts
SET
  image_url = 'https://cdn.betakit.com/wp-content/uploads/2026/12/Lodge-Kit.jpg',
  images_json = '[{"url":"https://cdn.betakit.com/wp-content/uploads/2026/12/Lodge-Kit.jpg","alt":"加拿大呼吁民众留存应急现金应对「数字中断」，本土开发者迅速推出免费离线应急工具箱相关配图"}]',
  updated_at = '2026-12-26T14:00:00.000Z'
WHERE id = 'trend_20261222_1900_canada_cash_offline_cyber_preparedness'
  AND image_url = 'https://ichef.bbci.co.uk/news/1024/branded_news/e7f6/live/171e98a0-fd78-11f1-bba7-8df62552dfa9.jpg';

-- 30. [low-width] trend_20261223_0100_texas_40m_grant_tesla_austin_semiconductor_fab (1024px -> 1280x720 webp)
UPDATE posts
SET
  image_url = 'https://images.foxtv.com/static.fox7austin.com/www.fox7austin.com/content/uploads/2026/12/1280/720/gettyimages-2292811948-1.jpg?ve=1&tl=1',
  images_json = '[{"url":"https://images.foxtv.com/static.fox7austin.com/www.fox7austin.com/content/uploads/2026/12/1280/720/gettyimages-2292811948-1.jpg?ve=1&tl=1","alt":"获批 4000 万美元州级补助！得克萨斯州力挺特斯拉在奥斯汀超级工厂建设 200 万平方英尺半导体设施相关配图"}]',
  updated_at = '2026-12-26T14:00:00.000Z'
WHERE id = 'trend_20261223_0100_texas_40m_grant_tesla_austin_semiconductor_fab'
  AND image_url = 'https://images.foxtv.com/static.fox7austin.com/www.fox7austin.com/content/uploads/2026/12/1200/630/gettyimages-2292811948-1.jpg?ve=1&tl=1';

-- 31. [low-width] trend_20261222_1800_kia_brazil_plant_china_ev_rivalry (1036px -> 1200x800 jpeg)
UPDATE posts
SET
  image_url = 'https://img.khan.co.kr/news/2026/12/22/rcv.YNA.20260815.PYH2026081500100010800_P1.jpg',
  images_json = '[{"url":"https://img.khan.co.kr/news/2026/12/22/rcv.YNA.20260815.PYH2026081500100010800_P1.jpg","alt":"直面中国车企出海攻势：起亚拟在巴西建设首座本地工厂并化解 30 年税务难题相关配图"}]',
  updated_at = '2026-12-26T14:00:00.000Z'
WHERE id = 'trend_20261222_1800_kia_brazil_plant_china_ev_rivalry'
  AND image_url = 'https://img.hankyung.com/photo/202612/AA.46823243.1.jpg';

-- 32. [low-width] trend_20261222_1800_youtube_books_audiobooks_hub (1038px -> 1600x899 jpeg)
UPDATE posts
SET
  image_url = 'https://www.engadget.com/img/gallery/youtube-made-a-dedicated-hub-for-free-audiobooks-and-book-content/l-intro-1796926842.jpg',
  images_json = '[{"url":"https://www.engadget.com/img/gallery/youtube-made-a-dedicated-hub-for-free-audiobooks-and-book-content/l-intro-1796926842.jpg","alt":"YouTube 上线专属图书与有声书入口 youtube.com/books，正式向 Spotify 与亚马逊 Audible 宣战相关配图"}]',
  updated_at = '2026-12-26T14:00:00.000Z'
WHERE id = 'trend_20261222_1800_youtube_books_audiobooks_hub'
  AND image_url = 'https://storage.googleapis.com/gweb-uniblog-publish-prod/images/youtube-books-landing-page-desktop.max-1440x810.png';

-- 33. [low-width] trend_20261222_1800_nasa_commercial_lunar_command (1152px -> 2216x1466 jpeg)
UPDATE posts
SET
  image_url = 'https://cdn.arstechnica.net/wp-content/uploads/2017/04/13-230.jpg',
  images_json = '[{"url":"https://cdn.arstechnica.net/wp-content/uploads/2017/04/13-230.jpg","alt":"商业公司负责送宇航员登月，但谁说了算？NASA 更新探索架构重申牢牢掌握「指挥与控制权」相关配图"}]',
  updated_at = '2026-12-26T14:00:00.000Z'
WHERE id = 'trend_20261222_1800_nasa_commercial_lunar_command'
  AND image_url = 'https://cdn.arstechnica.net/wp-content/uploads/2017/04/13-230-1152x648.jpg';

-- 34. [low-width] trend_20261222_2300_dune_part_iii_scifi_trilogy_review (1152px -> 1200x868 jpeg)
UPDATE posts
SET
  image_url = 'https://cdn.arstechnica.net/wp-content/uploads/2026/12/dune6.jpg',
  images_json = '[{"url":"https://cdn.arstechnica.net/wp-content/uploads/2026/12/dune6.jpg","alt":"《沙丘 3》影评解禁！Ars Technica 盛赞其缔造「载入影史的科幻三部曲」，人物弧光与剧情逻辑同步引热议相关配图"}]',
  updated_at = '2026-12-26T14:00:00.000Z'
WHERE id = 'trend_20261222_2300_dune_part_iii_scifi_trilogy_review'
  AND image_url = 'https://cdn.arstechnica.net/wp-content/uploads/2026/12/dune6-1152x648-1797341751.jpg';

-- 35. [low-width] trend_20261222_2300_us_indicts_shinyhunters_key_hackers (1152px -> 2121x1414 jpeg)
UPDATE posts
SET
  image_url = 'https://cdn.arstechnica.net/wp-content/uploads/2026/12/GettyImages-1608428927.jpg',
  images_json = '[{"url":"https://cdn.arstechnica.net/wp-content/uploads/2026/12/GettyImages-1608428927.jpg","alt":"知名勒索黑客组织 ShinyHunters 两名核心成员身份曝光！美司法部解封起诉书，面临数十年监禁指控相关配图"}]',
  updated_at = '2026-12-26T14:00:00.000Z'
WHERE id = 'trend_20261222_2300_us_indicts_shinyhunters_key_hackers'
  AND image_url = 'https://cdn.arstechnica.net/wp-content/uploads/2026/12/GettyImages-1608428927-1152x648.jpg';

-- 36. [low-width] trend_20261223_1800_ecommerce_credit_card_skimmer_attacks_resurgence (1152px -> 1300x763 jpeg)
UPDATE posts
SET
  image_url = 'https://cdn.arstechnica.net/wp-content/uploads/2026/12/data-theft-online.jpg',
  images_json = '[{"url":"https://cdn.arstechnica.net/wp-content/uploads/2026/12/data-theft-online.jpg","alt":"电商结账页遭遇新型信用卡侧录攻击安全警示配图"}]',
  updated_at = '2026-12-26T14:00:00.000Z'
WHERE id = 'trend_20261223_1800_ecommerce_credit_card_skimmer_attacks_resurgence'
  AND image_url = 'https://cdn.arstechnica.net/wp-content/uploads/2026/12/data-theft-online-1152x648.jpg';

-- 37. [low-width] trend_20261223_1800_microsoft_president_warns_ai_models_unintelligible_language (1152px -> 5000x3333 jpeg)
UPDATE posts
SET
  image_url = 'https://cdn.arstechnica.net/wp-content/uploads/2026/06/GettyImages-2242817595.jpg',
  images_json = '[{"url":"https://cdn.arstechnica.net/wp-content/uploads/2026/06/GettyImages-2242817595.jpg","alt":"微软总裁就 AI 模型间不可读通信与高危模型前置审查发声配图"}]',
  updated_at = '2026-12-26T14:00:00.000Z'
WHERE id = 'trend_20261223_1800_microsoft_president_warns_ai_models_unintelligible_language'
  AND image_url = 'https://cdn.arstechnica.net/wp-content/uploads/2026/06/GettyImages-2242817595-1152x648.jpg';

-- 38. [low-width] trend_20261223_1800_nsa_advises_immediate_transition_quantum_safe_crypto (1152px -> 2737x1095 jpeg)
UPDATE posts
SET
  image_url = 'https://cdn.arstechnica.net/wp-content/uploads/2025/07/GettyImages-1952157610.jpg',
  images_json = '[{"url":"https://cdn.arstechnica.net/wp-content/uploads/2025/07/GettyImages-1952157610.jpg","alt":"NSA 敦促组织加速向后量子加密体系迁移概念配图"}]',
  updated_at = '2026-12-26T14:00:00.000Z'
WHERE id = 'trend_20261223_1800_nsa_advises_immediate_transition_quantum_safe_crypto'
  AND image_url = 'https://cdn.arstechnica.net/wp-content/uploads/2025/07/GettyImages-1952157610-1152x648-1753386930.jpg';

-- 39. [low-width] trend_20261224_0000_spacex_details_ukraine_starlink_restrictions (1152px -> 2880x1920 jpeg)
UPDATE posts
SET
  image_url = 'https://cdn.arstechnica.net/wp-content/uploads/2025/11/spacex-starshield.jpg',
  images_json = '[{"url":"https://cdn.arstechnica.net/wp-content/uploads/2025/11/spacex-starshield.jpg","alt":"SpaceX 详述 Starlink 与 Starshield 限制机制回应国会质询配图"}]',
  updated_at = '2026-12-26T14:00:00.000Z'
WHERE id = 'trend_20261224_0000_spacex_details_ukraine_starlink_restrictions'
  AND image_url = 'https://cdn.arstechnica.net/wp-content/uploads/2025/11/spacex-starshield-1152x648-1763068255.jpg';

-- 40. [low-width] trend_20261224_0600_chip_crunch_worsen_2027_trade_war_rare_earths (1152px -> 2119x1415 jpeg)
UPDATE posts
SET
  image_url = 'https://cdn.arstechnica.net/wp-content/uploads/2026/12/GettyImages-2170149237.jpg',
  images_json = '[{"url":"https://cdn.arstechnica.net/wp-content/uploads/2026/12/GettyImages-2170149237.jpg","alt":"分析预警贸易摩擦与稀土管制风险恐令 2027 年全球芯片短缺加剧配图"}]',
  updated_at = '2026-12-26T14:00:00.000Z'
WHERE id = 'trend_20261224_0600_chip_crunch_worsen_2027_trade_war_rare_earths'
  AND image_url = 'https://cdn.arstechnica.net/wp-content/uploads/2026/12/GettyImages-2170149237-1152x648.jpg';

-- 41. [low-width] trend_20261224_1200_arstechnica_anthropic_encryption_paper_analysis (1152px -> 1300x979 jpeg)
UPDATE posts
SET
  image_url = 'https://cdn.arstechnica.net/wp-content/uploads/2026/12/quantum-cryptography.jpg',
  images_json = '[{"url":"https://cdn.arstechnica.net/wp-content/uploads/2026/12/quantum-cryptography.jpg","alt":"Ars Technica 拆解 Anthropic 密码学研究论文与后量子加密评估配图"}]',
  updated_at = '2026-12-26T14:00:00.000Z'
WHERE id = 'trend_20261224_1200_arstechnica_anthropic_encryption_paper_analysis'
  AND image_url = 'https://cdn.arstechnica.net/wp-content/uploads/2026/12/quantum-cryptography-1152x648.jpg';

-- 42. [low-width] trend_20261224_1200_fcc_retroactively_bans_dji_white_label (1199px -> 1600x828 webp)
UPDATE posts
SET
  image_url = 'https://platform.theverge.com/wp-content/uploads/sites/2/2025/10/sean-hollister-verge-331A1409.jpg?quality=90&strip=all&crop=6%2C10.988783655458%2C94%2C73.822367063059&w=1600',
  images_json = '[{"url":"https://platform.theverge.com/wp-content/uploads/sites/2/2025/10/sean-hollister-verge-331A1409.jpg?quality=90&strip=all&crop=6%2C10.988783655458%2C94%2C73.822367063059&w=1600","alt":"美国 FCC 追溯性封禁大疆白牌贴牌衍生产品报道配图"}]',
  updated_at = '2026-12-26T14:00:00.000Z'
WHERE id = 'trend_20261224_1200_fcc_retroactively_bans_dji_white_label'
  AND image_url = 'https://platform.theverge.com/wp-content/uploads/sites/2/2025/10/sean-hollister-verge-331A1409.jpg?quality=90&strip=all&crop=6%2C10.988783655458%2C94%2C73.822367063059&w=1200';
