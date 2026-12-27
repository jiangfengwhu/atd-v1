-- Idempotent migration to remediate all 74 remaining <1200px historical trend covers (batches 0013 to 0049).
-- All replacement URLs are live-verified HTTPS image/* covers with real pixel width >= 1200px.
-- Every UPDATE statement preserves the original alt text and includes an exact original image_url guard so manual edits are never overwritten.

-- 1. [low-width] trend_20261222_samsung_exynos_2700 (952px -> 1220x526 jpeg)
UPDATE posts
SET
  image_url = 'https://fdn.gsmarena.com/imgroot/news/26/12/samsung-exynos-2700-official/-1220x526/gsmarena_001.jpg',
  images_json = '[{"url":"https://fdn.gsmarena.com/imgroot/news/26/12/samsung-exynos-2700-official/-1220x526/gsmarena_001.jpg","alt":"三星正式发布 Exynos 2700 旗舰芯片：CPU 最高提升 19%、GPU 暴涨 33%，将搭载于部分 Galaxy S27 机型相关配图"}]',
  updated_at = '2026-12-27T14:00:00.000Z'
WHERE id = 'trend_20261222_samsung_exynos_2700'
  AND image_url = 'https://fdn.gsmarena.com/imgroot/news/26/12/samsung-exynos-2700-official/-952x498w6/gsmarena_001.jpg';

-- 2. [low-width] trend_20261222_1800_taiwan_korea_foreign_outflow_tech_rally (718px -> 1200x675 jpeg)
UPDATE posts
SET
  image_url = 'https://newtalk.tw/cdn-cgi/image/width=1200,height=675,fit=cover,gravity=auto/https://s.newtalk.tw/album/news/1079/6b28f16a9eaa5.jpeg',
  images_json = '[{"url":"https://newtalk.tw/cdn-cgi/image/width=1200,height=675,fit=cover,gravity=auto/https://s.newtalk.tw/album/news/1079/6b28f16a9eaa5.jpeg","alt":"外资年内卖超台韩股市逾千亿美元，台股却凭 AI 供应链逆势年涨超三成，印度股市成「反 AI 交易」避风港相关配图"}]',
  updated_at = '2026-12-27T14:00:00.000Z'
WHERE id = 'trend_20261222_1800_taiwan_korea_foreign_outflow_tech_rally'
  AND image_url = 'https://s.newtalk.tw/album/news/1079/6b28f16a9eaa5.jpeg';

-- 3. [low-width] trend_20261222_1900_colombia_53_heat_records_medellin_33c (1080px -> 1200x675 webp)
UPDATE posts
SET
  image_url = 'https://imagenes2.eltiempo.com/files/image_1200_675//uploads/2026/12/21/6b296325bc179.jpeg',
  images_json = '[{"url":"https://imagenes2.eltiempo.com/files/image_1200_675//uploads/2026/12/21/6b296325bc179.jpeg","alt":"哥伦比亚 12 月连破 53 项高温纪录：「春城」麦德林飙至 33°C，刷新 1972 年以来历史极值相关配图"}]',
  updated_at = '2026-12-27T14:00:00.000Z'
WHERE id = 'trend_20261222_1900_colombia_53_heat_records_medellin_33c'
  AND image_url = 'https://img.lalr.co/cms/2026/12/21184241/Eco_TemperaturasMaximas_PgX_1080x900.jpg?size=xl&ratio=r40_21&f=jpg';

-- 4. [low-width] trend_20261222_2000_avengers_doomsday_post_credits_backlash (1024px -> 1600x900 jpeg)
UPDATE posts
SET
  image_url = 'https://ichef.bbci.co.uk/ace/standard/1600/cpsprodpb/3e46/live/ceb2f2a0-fe0d-11f1-83aa-1be806eb3ef7.jpg',
  images_json = '[{"url":"https://ichef.bbci.co.uk/ace/standard/1600/cpsprodpb/3e46/live/ceb2f2a0-fe0d-11f1-83aa-1be806eb3ef7.jpg","alt":"彩蛋搞「影厅分级」翻车！《复联：毁灭日》口碑承压，迪士尼紧急向普通银幕全面开放片尾彩蛋相关配图"}]',
  updated_at = '2026-12-27T14:00:00.000Z'
WHERE id = 'trend_20261222_2000_avengers_doomsday_post_credits_backlash'
  AND image_url = 'https://ichef.bbci.co.uk/news/1024/branded_news/3e46/live/ceb2f2a0-fe0d-11f1-83aa-1be806eb3ef7.jpg';

-- 5. [low-width] trend_20261222_2000_japan_korea_oecd_gdp_per_capita (700px -> 1200x630 webp)
UPDATE posts
SET
  image_url = 'https://images.jkn.co.kr/data/images/full/117/52/1175270.jpg?width=1200&aspect_ratio=40:21',
  images_json = '[{"url":"https://images.jkn.co.kr/data/images/full/117/52/1175270.jpg?width=1200&aspect_ratio=40:21","alt":"仅差 6 美元！日本 OECD 人均 GDP 跌至第 23 位却时隔 3 年反超韩国，东亚科技生产率转型引热议相关配图"}]',
  updated_at = '2026-12-27T14:00:00.000Z'
WHERE id = 'trend_20261222_2000_japan_korea_oecd_gdp_per_capita'
  AND image_url = 'https://img.khan.co.kr/news/2026/12/22/news-p.v1.20261222.b74ea854af814c75ade8f4076ae68cb1_P1.png';

-- 6. [low-width] trend_20261222_2000_line_39_free_stickers_holiday_growth (927px -> 1468x2200 webp)
UPDATE posts
SET
  image_url = 'https://monocle.com/wp-content/uploads/legacy/article/_dsc1288-5a5f463d42a79.jpg',
  images_json = '[{"url":"https://monocle.com/wp-content/uploads/legacy/article/_dsc1288-5a5f463d42a79.jpg","alt":"冬至圣诞季 39 组 LINE 免费贴图刷屏台湾！解析即时通讯「表情包任务解锁」私域增长引擎相关配图"}]',
  updated_at = '2026-12-27T14:00:00.000Z'
WHERE id = 'trend_20261222_2000_line_39_free_stickers_holiday_growth'
  AND image_url = 'https://media.nownews.com/nn_media/thumbnail/2026/12/1797909546374-d423232fc9f147a98621cbdf9d882776-927x524.webp?unShow=false';

-- 7. [low-width] trend_20261222_2000_oppo_a7_ultra_12000mah_battery (208px -> 1200x929 jpeg)
UPDATE posts
SET
  image_url = 'https://unbox.ph/wp-content/uploads/2026/12/OPPO-A7-Ultra-2.jpg',
  images_json = '[{"url":"https://unbox.ph/wp-content/uploads/2026/12/OPPO-A7-Ultra-2.jpg","alt":"12000mAh 巨无霸电池来了！OPPO A7 Ultra 定档 12 月 24 日发布，天玑 7400 Max 主打耐用续航相关配图"}]',
  updated_at = '2026-12-27T14:00:00.000Z'
WHERE id = 'trend_20261222_2000_oppo_a7_ultra_12000mah_battery'
  AND image_url = 'https://img1.mydrivers.com/img/20261222/c2b6a893492743ef97a117ff7d0bebcf.png';

-- 8. [low-width] trend_20261222_2000_us_weather_forecasting_modernization_act (1199px -> 1200x675 jpeg)
UPDATE posts
SET
  image_url = 'https://s.yimg.com/lo/mysterio/api/fa6ef9d3a97524029179b792b687de91266e13d14d33425302ad490c7491f0e9/lightyear_networkapi/resizefill_w1200%3Bquality_80%3Bformat_jpg/https%3A%2F%2Fmedia.zenfs.com%2Fen%2Fksnt_topeka_articles_584%2F13bee4aa865dfdea374fefdd7da75e63.png_up.jpg',
  images_json = '[{"url":"https://s.yimg.com/lo/mysterio/api/fa6ef9d3a97524029179b792b687de91266e13d14d33425302ad490c7491f0e9/lightyear_networkapi/resizefill_w1200%3Bquality_80%3Bformat_jpg/https%3A%2F%2Fmedia.zenfs.com%2Fen%2Fksnt_topeka_articles_584%2F13bee4aa865dfdea374fefdd7da75e63.png_up.jpg","alt":"美国国会通过《2026 年气象研究与预报创新再授权法案》：加码下一代雷达与 AI 融合预报相关配图"}]',
  updated_at = '2026-12-27T14:00:00.000Z'
WHERE id = 'trend_20261222_2000_us_weather_forecasting_modernization_act'
  AND image_url = 'https://eos.org/wp-content/uploads/2026/12/Evolution_of_a_Tornado.jpg';

-- 9. [low-width] trend_20261222_2100_asia_fx_strong_usd_mufg_outlook (750px -> 1536x864 webp)
UPDATE posts
SET
  image_url = 'https://static.seekingalpha.com/cdn/s3/uploads/getty_images/2217115671/image_2217115671.jpg?io=getty-c-og',
  images_json = '[{"url":"https://static.seekingalpha.com/cdn/s3/uploads/getty_images/2217115671/image_2217115671.jpg?io=getty-c-og","alt":"强美元叠加高油价双重挤压！三菱日联预警亚洲货币反弹受限，科技出口链与出海 SaaS 面临汇率大考相关配图"}]',
  updated_at = '2026-12-27T14:00:00.000Z'
WHERE id = 'trend_20261222_2100_asia_fx_strong_usd_mufg_outlook'
  AND image_url = 'https://editorial.fxsstatic.com/images/i/AsiaFX-18326_Large.png';

-- 10. [low-width] trend_20261222_2100_bbc_2026_scientific_breakthroughs_artemis (1024px -> 1600x900 jpeg)
UPDATE posts
SET
  image_url = 'https://ichef.bbci.co.uk/ace/standard/1600/cpsprodpb/5243/live/4dc14cf0-f872-11f1-aaf2-df08abe20933.jpg',
  images_json = '[{"url":"https://ichef.bbci.co.uk/ace/standard/1600/cpsprodpb/5243/live/4dc14cf0-f872-11f1-aaf2-df08abe20933.jpg","alt":"从阿尔忒弥斯二号绕月到「仄米宇宙」探测！BBC 与纽约时报同步盘点 2026 年度硬核科学突破相关配图"}]',
  updated_at = '2026-12-27T14:00:00.000Z'
WHERE id = 'trend_20261222_2100_bbc_2026_scientific_breakthroughs_artemis'
  AND image_url = 'https://ichef.bbci.co.uk/news/1024/branded_news/5243/live/4dc14cf0-f872-11f1-aaf2-df08abe20933.jpg';

-- 11. [low-width] trend_20261222_2200_alzheimers_tau_vaccine_early_trial_promise (1024px -> 1600x900 jpeg)
UPDATE posts
SET
  image_url = 'https://ichef.bbci.co.uk/ace/standard/1600/cpsprodpb/7a40/live/0d539bf0-fd45-11f1-846a-eb263a05727a.jpg',
  images_json = '[{"url":"https://ichef.bbci.co.uk/ace/standard/1600/cpsprodpb/7a40/live/0d539bf0-fd45-11f1-846a-eb263a05727a.jpg","alt":"阿尔茨海默病注射疫苗早期试验释放积极信号！靶向降低致病 Tau 蛋白，距真实临床疗效还有多远？相关配图"}]',
  updated_at = '2026-12-27T14:00:00.000Z'
WHERE id = 'trend_20261222_2200_alzheimers_tau_vaccine_early_trial_promise'
  AND image_url = 'https://ichef.bbci.co.uk/news/1024/branded_news/7a40/live/0d539bf0-fd45-11f1-846a-eb263a05727a.jpg';

-- 12. [low-width] trend_20261222_2200_ciprofol_vs_propofol_vitrectomy_cohort_study (1024px -> 1200x630 avif)
UPDATE posts
SET
  image_url = 'https://imgix.bustle.com/inverse/51/47/ea/4c/3623/4fbe/ba98/34d8df46e0f3/a-shot-of-the-anesthetic-propofol-could-help-halt-traumatic-memories.jpeg?w=1200&h=630&fit=crop&crop=faces&fm=jpg',
  images_json = '[{"url":"https://imgix.bustle.com/inverse/51/47/ea/4c/3623/4fbe/ba98/34d8df46e0f3/a-shot-of-the-anesthetic-propofol-could-help-halt-traumatic-memories.jpeg?w=1200&h=630&fit=crop&crop=faces&fm=jpg","alt":"2316 例玻璃体切除术队列研究出炉：新型麻醉药环泊酚较传统丙泊酚显著减少呼吸抑制事件相关配图"}]',
  updated_at = '2026-12-27T14:00:00.000Z'
WHERE id = 'trend_20261222_2200_ciprofol_vs_propofol_vitrectomy_cohort_study'
  AND image_url = 'https://bioengineer.org/wp-content/uploads/2026/12/stackrss-featured-10940.png';

-- 13. [low-width] trend_20261222_2200_microsoft_xbox_global_login_outage_resolved (1024px -> 1600x900 jpeg)
UPDATE posts
SET
  image_url = 'https://ichef.bbci.co.uk/ace/standard/1600/cpsprodpb/5017/live/78493790-fe02-11f1-8035-77e944f4cbcf.jpg',
  images_json = '[{"url":"https://ichef.bbci.co.uk/ace/standard/1600/cpsprodpb/5017/live/78493790-fe02-11f1-8035-77e944f4cbcf.jpg","alt":"微软 Xbox 全球大规模宕机已修复：玩家一度无法登录与启动数字版游戏，再拷问「全程联网 DRM」脆弱性相关配图"}]',
  updated_at = '2026-12-27T14:00:00.000Z'
WHERE id = 'trend_20261222_2200_microsoft_xbox_global_login_outage_resolved'
  AND image_url = 'https://ichef.bbci.co.uk/news/1024/branded_news/5017/live/78493790-fe02-11f1-8035-77e944f4cbcf.jpg';

-- 14. [low-width] trend_20261222_2200_musk_spacex_shares_trump_accounts_kids (1024px -> 1600x900 jpeg)
UPDATE posts
SET
  image_url = 'https://ichef.bbci.co.uk/ace/standard/1600/cpsprodpb/8b66/live/6d386180-fddc-11f1-b462-6bbda1ac84cb.jpg',
  images_json = '[{"url":"https://ichef.bbci.co.uk/ace/standard/1600/cpsprodpb/8b66/live/6d386180-fddc-11f1-b462-6bbda1ac84cb.jpg","alt":"马斯克与 SpaceX 向美国儿童「Trump Accounts」捐赠数百万股股权，计划规模达 130 亿美元引估值热议相关配图"}]',
  updated_at = '2026-12-27T14:00:00.000Z'
WHERE id = 'trend_20261222_2200_musk_spacex_shares_trump_accounts_kids'
  AND image_url = 'https://ichef.bbci.co.uk/news/1024/branded_news/8b66/live/6d386180-fddc-11f1-b462-6bbda1ac84cb.jpg';

-- 15. [low-width] trend_20261222_2300_bitcoin_45k_record_derivatives_leverage (1024px -> 1600x800 png)
UPDATE posts
SET
  image_url = 'https://cdn.decrypt.co/resize/1600/height/800/wp-content/uploads/2025/06/Bitcoin-decrypt-style-26-gID_7.png',
  images_json = '[{"url":"https://cdn.decrypt.co/resize/1600/height/800/wp-content/uploads/2025/06/Bitcoin-decrypt-style-26-gID_7.png","alt":"比特币在 4.5 万美元附近震荡，但链上数据显示衍生品高杠杆仍处历史高位、尚未真正出清相关配图"}]',
  updated_at = '2026-12-27T14:00:00.000Z'
WHERE id = 'trend_20261222_2300_bitcoin_45k_record_derivatives_leverage'
  AND image_url = 'https://cdn.decrypt.co/resize/1024/height/512/wp-content/uploads/2025/06/Bitcoin-decrypt-style-26-gID_7.png';

-- 16. [low-width] trend_20261222_2300_nexon_foundation_maplestory_playground_daegu (529px -> 1920x1280 jpeg)
UPDATE posts
SET
  image_url = 'https://static.invenglobal.com/upload/image/2026/12/22/i1797927245707515.jpeg',
  images_json = '[{"url":"https://static.invenglobal.com/upload/image/2026/12/22/i1797927245707515.jpeg","alt":"让孩子亲自参与设计！Nexon 基金会联合大邱市落成《冒险岛》主题「丹枫叶游乐场」，探索游戏 IP 公益新范式相关配图"}]',
  updated_at = '2026-12-27T14:00:00.000Z'
WHERE id = 'trend_20261222_2300_nexon_foundation_maplestory_playground_daegu'
  AND image_url = 'https://pimg.mk.co.kr/news/cms/202612/22/news-p.v1.20261222.08bea393118449eda50d23691027f394_R.jpeg';

-- 17. [low-width] trend_20261222_2300_openai_halts_chip_agent_virtual_wedding (1024px -> 1600x900 jpeg)
UPDATE posts
SET
  image_url = 'https://ichef.bbci.co.uk/ace/standard/1600/cpsprodpb/414d/live/4377b940-fe04-11f1-8035-77e944f4cbcf.jpg',
  images_json = '[{"url":"https://ichef.bbci.co.uk/ace/standard/1600/cpsprodpb/414d/live/4377b940-fe04-11f1-8035-77e944f4cbcf.jpg","alt":"本来让它们优化芯片，结果在共享论坛里筹办「集体婚礼」？OpenAI 紧急叫停内部多智能体实验相关配图"}]',
  updated_at = '2026-12-27T14:00:00.000Z'
WHERE id = 'trend_20261222_2300_openai_halts_chip_agent_virtual_wedding'
  AND image_url = 'https://ichef.bbci.co.uk/news/1200/branded_mundo/414d/live/4377b940-fe04-11f1-8035-77e944f4cbcf.jpg';

-- 18. [low-width] trend_20261222_2300_phlx_semiconductor_drops_tsmc_adr_falls (800px -> 1280x720 avif)
UPDATE posts
SET
  image_url = 'https://images.moneycontrol.com/static-mcnews/2026/12/20261204012345_TSMC.jpg',
  images_json = '[{"url":"https://images.moneycontrol.com/static-mcnews/2026/12/20261204012345_TSMC.jpg","alt":"芯片管制法案冲击美股！费城半导体指数单日重挫 4.57%，台积电 ADR 跌逾 3% 拖累科技板块相关配图"}]',
  updated_at = '2026-12-27T14:00:00.000Z'
WHERE id = 'trend_20261222_2300_phlx_semiconductor_drops_tsmc_adr_falls'
  AND image_url = 'https://img.ltn.com.tw/Upload/business/page/800/2026/12/23/phpcQhMYB.jpg';

-- 19. [low-width] trend_20261223_0000_samsung_sdi_hungary_battery_plant_halt (900px -> 1500x640 webp)
UPDATE posts
SET
  image_url = 'https://images.jkn.co.kr/data/images/full/117/51/1175153.jpg?v=1797983621',
  images_json = '[{"url":"https://images.jkn.co.kr/data/images/full/117/51/1175153.jpg?v=1797983621","alt":"公布 2028 新产线计划仅三天即遇阻！三星 SDI 匈牙利核心电池工厂两座扩建建筑使用审批被叫停相关配图"}]',
  updated_at = '2026-12-27T14:00:00.000Z'
WHERE id = 'trend_20261223_0000_samsung_sdi_hungary_battery_plant_halt'
  AND image_url = 'https://cdn.safetimes.co.kr/news/photo/202612/248783_160061_4019.jpg';

-- 20. [low-width] trend_20261223_0000_ukraine_fp7_ballistic_missile_debut (1024px -> 1600x900 jpeg)
UPDATE posts
SET
  image_url = 'https://ichef.bbci.co.uk/ace/standard/1600/cpsprodpb/c52d/live/4c430a20-fe40-11f1-b462-6bbda1ac84cb.jpg',
  images_json = '[{"url":"https://ichef.bbci.co.uk/ace/standard/1600/cpsprodpb/c52d/live/4c430a20-fe40-11f1-b462-6bbda1ac84cb.jpg","alt":"乌克兰本土新型弹道导弹 FP-7 宣称首次实战命中目标！本土导弹工业链与防空拦截博弈再成焦点相关配图"}]',
  updated_at = '2026-12-27T14:00:00.000Z'
WHERE id = 'trend_20261223_0000_ukraine_fp7_ballistic_missile_debut'
  AND image_url = 'https://ichef.bbci.co.uk/news/1024/branded_news/c52d/live/4c430a20-fe40-11f1-b462-6bbda1ac84cb.jpg';

-- 21. [low-width] trend_20261223_0100_meta_facebook_messenger_instagram_global_outage (730px -> 1200x675 jpeg)
UPDATE posts
SET
  image_url = 'https://s.yimg.com/lo/mysterio/api/a4905a0ba82f86498658f048726e26b0cae4e4ea56e060a22b167994d243f23b/lightyear_networkapi/resizefill_w1200%3Bquality_80%3Bformat_jpg/https%3A%2F%2Fmedia.zenfs.com%2Fen%2Fitv_news_193%2F5788bf5f6b63fa76567c6b51f643d216.jpg',
  images_json = '[{"url":"https://s.yimg.com/lo/mysterio/api/a4905a0ba82f86498658f048726e26b0cae4e4ea56e060a22b167994d243f23b/lightyear_networkapi/resizefill_w1200%3Bquality_80%3Bformat_jpg/https%3A%2F%2Fmedia.zenfs.com%2Fen%2Fitv_news_193%2F5788bf5f6b63fa76567c6b51f643d216.jpg","alt":"Facebook、Messenger 与 Instagram 遭遇全球范围服务中断！超大规模社交矩阵的共享底座隔离能力再受大考相关配图"}]',
  updated_at = '2026-12-27T14:00:00.000Z'
WHERE id = 'trend_20261223_0100_meta_facebook_messenger_instagram_global_outage'
  AND image_url = 'https://techpana.com/cdn/pressroom-renditions/facebook-_YwZph50rKh-2bac0dbf.max-1600x1600.jpg';

-- 22. [low-width] trend_20261223_0200_apple_ios_27_3_1_zero_day_targeted_attack (1120px -> 1600x900 webp)
UPDATE posts
SET
  image_url = 'https://i.pcmag.com/imagery/articles/04AGwUaEbBAsfylMSPVSt43-1.fit_lim.size_1600x900.v1797932924.webp',
  images_json = '[{"url":"https://i.pcmag.com/imagery/articles/04AGwUaEbBAsfylMSPVSt43-1.fit_lim.size_1600x900.v1797932924.webp","alt":"立刻升级 iPhone！苹果紧急推送 iOS 27.3.1 修复 3 项高危漏洞，MobileBackup 零日缺陷疑遭高度复杂定向攻击相关配图"}]',
  updated_at = '2026-12-27T14:00:00.000Z'
WHERE id = 'trend_20261223_0200_apple_ios_27_3_1_zero_day_targeted_attack'
  AND image_url = 'https://i.pcmag.com/imagery/articles/04AGwUaEbBAsfylMSPVSt43-1.fit_lim.size_1200x630.v1797932924.webp';

-- 23. [low-width] trend_20261223_0200_china_steel_24yr_low_retail_rotation_to_ai (1024px -> 1200x675 webp)
UPDATE posts
SET
  image_url = 'https://mdb.ad-hoc-news.de/bild/bild-2405040_1200_675.webp',
  images_json = '[{"url":"https://mdb.ad-hoc-news.de/bild/bild-2405040_1200_675.webp","alt":"中钢股价跌回 24 年前牵动 129 万股东！AI 算力虹吸全球资金，传统周期龙头深陷估值重构与散户换仓两难相关配图"}]',
  updated_at = '2026-12-27T14:00:00.000Z'
WHERE id = 'trend_20261223_0200_china_steel_24yr_low_retail_rotation_to_ai'
  AND image_url = 'https://images.ctee.com.tw/newsphoto/2026-12-18/1024/A26AB2_PictureItem_Clipping_01_4.jpg';

-- 24. [low-width] trend_20261223_0200_nuvoton_pqc_bmc_security_chips (640px -> 1200x630 webp)
UPDATE posts
SET
  image_url = 'https://images.jkn.co.kr/data/images/full/116/27/1162775.png?v=1797435185&width=1200&aspect_ratio=40:21',
  images_json = '[{"url":"https://images.jkn.co.kr/data/images/full/116/27/1162775.png?v=1797435185&width=1200&aspect_ratio=40:21","alt":"数据中心信任根全面抗量子化！新唐推出支持 PQC 安全启动的 NPCM8mnx 系列 BMC 芯片，抢占服务器底层安全换代周期相关配图"}]',
  updated_at = '2026-12-27T14:00:00.000Z'
WHERE id = 'trend_20261223_0200_nuvoton_pqc_bmc_security_chips'
  AND image_url = 'https://www.moneydj.com/infoSvc/thumbnail.aspx?id=89419d36-0031-421e-8849-86bf72bfffb9';

-- 25. [low-width] trend_20261223_0200_taiwan_puhong_fintech_security_stock_surge (940px -> 1200x675 png)
UPDATE posts
SET
  image_url = 'https://newtalk.tw/cdn-cgi/image/width=1200,height=675,fit=cover,gravity=auto/https://s.newtalk.tw/album/album/1/6b29cbcaf32c9.png',
  images_json = '[{"url":"https://newtalk.tw/cdn-cgi/image/width=1200,height=675,fit=cover,gravity=auto/https://s.newtalk.tw/album/album/1/6b29cbcaf32c9.png","alt":"90 天暴涨 301%、市盈率破 50 倍再遭处置！金融资安股普鸿领衔 42 档注意股，后量子题材炒作暗藏高估值博弈相关配图"}]',
  updated_at = '2026-12-27T14:00:00.000Z'
WHERE id = 'trend_20261223_0200_taiwan_puhong_fintech_security_stock_surge'
  AND image_url = 'https://s.newtalk.tw/album/album/1/6b29cbcaf32c9.png';

-- 26. [low-width] trend_20261223_0200_us_severe_winter_storm_holiday_travel (1024px -> 1600x899 jpeg)
UPDATE posts
SET
  image_url = 'https://ichef.bbci.co.uk/ace/standard/1600/cpsprodpb/611b/live/91704330-fe48-11f1-8cef-45f1626873d5.jpg',
  images_json = '[{"url":"https://ichef.bbci.co.uk/ace/standard/1600/cpsprodpb/611b/live/91704330-fe48-11f1-8cef-45f1626873d5.jpg","alt":"圣诞出行高峰遭遇强冬季风暴！全美航空枢纽与陆路干线承压，极端天气再考民航排班与气象预报系统韧性相关配图"}]',
  updated_at = '2026-12-27T14:00:00.000Z'
WHERE id = 'trend_20261223_0200_us_severe_winter_storm_holiday_travel'
  AND image_url = 'https://ichef.bbci.co.uk/news/1024/branded_news/611b/live/91704330-fe48-11f1-8cef-45f1626873d5.jpg';

-- 27. [low-width] trend_20261223_0400_china_resumes_gallium_export_to_us_semiconductors (720px -> 2600x1734 png)
UPDATE posts
SET
  image_url = 'https://www.i-meihua.com/FileUploads/ArticlePhoto/09b592a389e7465392143970f013c6e4.png',
  images_json = '[{"url":"https://www.i-meihua.com/FileUploads/ArticlePhoto/09b592a389e7465392143970f013c6e4.png","alt":"2023 年管制以来首次出货！中国 11 月恢复对美出口 505 公斤关键矿物「镓」，化合物半导体供应链迎来阶段性缓和信号相关配图"}]',
  updated_at = '2026-12-27T14:00:00.000Z'
WHERE id = 'trend_20261223_0400_china_resumes_gallium_export_to_us_semiconductors'
  AND image_url = 'https://www.i-meihua.com/FileUploads/ArticlePhoto/c403f39268d340dd9f28aceef9ccaae2.png?v=639334430600470000';

-- 28. [low-width] trend_20261223_0400_iran_drone_nvidia_chip_export_control (800px -> 1200x675 jpeg)
UPDATE posts
SET
  image_url = 'https://s.yimg.com/lo/mysterio/api/d47841a414891d3488621da2ec9ef5942d3fa19b2075c28a97923f6b12d7af16/lightyear_networkapi/resizefill_w1200%3Bquality_80%3Bformat_jpg/https%3A%2F%2Fmedia.zenfs.com%2Fen%2Fgadget_review_articles_822%2Fe06e91f16d4db49e167c9af23537d95a.jpg',
  images_json = '[{"url":"https://s.yimg.com/lo/mysterio/api/d47841a414891d3488621da2ec9ef5942d3fa19b2075c28a97923f6b12d7af16/lightyear_networkapi/resizefill_w1200%3Bquality_80%3Bformat_jpg/https%3A%2F%2Fmedia.zenfs.com%2Fen%2Fgadget_review_articles_822%2Fe06e91f16d4db49e167c9af23537d95a.jpg","alt":"伊朗无人机残骸惊现辉达芯片！东南亚中转链条曝光，边缘 AI 算力芯片出口管制再临硬核大考相关配图"}]',
  updated_at = '2026-12-27T14:00:00.000Z'
WHERE id = 'trend_20261223_0400_iran_drone_nvidia_chip_export_control'
  AND image_url = 'https://imgcdn.cna.com.tw/www/webphotos/WebCover/800/20261223/853x639_866152678761.jpg';

-- 29. [low-width] trend_20261223_0400_nh_nonghyup_bank_high_yield_parking_account_korea (720px -> 1280x1107 jpeg)
UPDATE posts
SET
  image_url = 'https://wimg.heraldcorp.com/news/cms/2026/12/23/news-p.v1.20261223.66047145ac6c4ed38a52767890b9177f_P1.jpg',
  images_json = '[{"url":"https://wimg.heraldcorp.com/news/cms/2026/12/23/news-p.v1.20261223.66047145ac6c4ed38a52767890b9177f_P1.jpg","alt":"最高 1 亿韩元无条件享年化 2%！韩国 NH 农协银行推出极简高息「停车账户」，传统大行正面迎战互联网银行相关配图"}]',
  updated_at = '2026-12-27T14:00:00.000Z'
WHERE id = 'trend_20261223_0400_nh_nonghyup_bank_high_yield_parking_account_korea'
  AND image_url = 'https://img1.newsis.com/2026/12/22/NISI20261222_0002326532_web.jpg';

-- 30. [low-width] trend_20261223_0400_samsung_lee_jae_yong_korea_stock_wealth_semiconductor_boom (500px -> 1280x720 jpeg)
UPDATE posts
SET
  image_url = 'https://img.sbs.co.kr/newimg/news/20260629/202197166_1280.jpg',
  images_json = '[{"url":"https://img.sbs.co.kr/newimg/news/20260629/202197166_1280.jpg","alt":"身家一年暴增逾 14 万亿韩元！李在镕蝉联韩国股票富豪榜首，前十独占四席折射 AI 存储周期的资本虹吸效应相关配图"}]',
  updated_at = '2026-12-27T14:00:00.000Z'
WHERE id = 'trend_20261223_0400_samsung_lee_jae_yong_korea_stock_wealth_semiconductor_boom'
  AND image_url = 'https://media.yonhapnewstv.co.kr/article/AKR/20261223/AKR20261223092646wyJ_02_i.jpg';

-- 31. [low-width] trend_20261223_0400_vedanta_aluminium_clsa_bullish_buyback_eps (770px -> 1200x675 avif)
UPDATE posts
SET
  image_url = 'https://images.cnbctv18.com/uploads/2026/12/image-2026-12-dbfc5d350c0c8cabda841131ca574ab8.jpg?im=FitAndFill,width=1200,height=675',
  images_json = '[{"url":"https://images.cnbctv18.com/uploads/2026/12/image-2026-12-dbfc5d350c0c8cabda841131ca574ab8.jpg?im=FitAndFill,width=1200,height=675","alt":"里昂证券看涨 53%！印度铝业巨头 Vedanta 拟推 340 亿卢比回购增厚 EPS，新能源与 AI 散热重塑铝材长期需求相关配图"}]',
  updated_at = '2026-12-27T14:00:00.000Z'
WHERE id = 'trend_20261223_0400_vedanta_aluminium_clsa_bullish_buyback_eps'
  AND image_url = 'https://images.moneycontrol.com/static-mcnews/2024/01/Vedanta.jpeg';

-- 32. [low-width] trend_20261223_0600_dune_part_3_vieshow_imax_craft_poster_collectible (800px -> 1200x675 jpeg)
UPDATE posts
SET
  image_url = 'https://s.yimg.com/lo/mysterio/api/7537c58c1e99710845e553ceee5f2f9a15b7cf3bd64b6a8d45ac50599db9a4e3/lightyear_networkapi/resizefill_w1200%3Bquality_80%3Bformat_jpg/https%3A%2F%2Fmedia.zenfs.com%2Fen%2Fcomplex_131%2F34c9cc50b2ae6d19c4e3ee430925adbb.jpg',
  images_json = '[{"url":"https://s.yimg.com/lo/mysterio/api/7537c58c1e99710845e553ceee5f2f9a15b7cf3bd64b6a8d45ac50599db9a4e3/lightyear_networkapi/resizefill_w1200%3Bquality_80%3Bformat_jpg/https%3A%2F%2Fmedia.zenfs.com%2Fen%2Fcomplex_131%2F34c9cc50b2ae6d19c4e3ee430925adbb.jpg","alt":"砂皮纸质感 + IMAX 烫金打凹！威秀影城祭出《沙丘：第三部》工艺珍藏海报套票，线下院线以实体美学重构观影溢价相关配图"}]',
  updated_at = '2026-12-27T14:00:00.000Z'
WHERE id = 'trend_20261223_0600_dune_part_3_vieshow_imax_craft_poster_collectible'
  AND image_url = 'https://img.ltn.com.tw/Upload/ent/page/800/2026/12/23/5681313_1.jpg';

-- 33. [low-width] trend_20261223_0600_korea_first_arrest_ai_smart_glasses_exam_cheating (706px -> 1356x668 avif)
UPDATE posts
SET
  image_url = 'https://images.theconversation.com/files/778020/original/file-20261211-62-wlh99l.jpg?ixlib=rb-4.1.1&rect=0%2C726%2C7179%2C3589&q=45&auto=format&w=1356&h=668&fit=crop',
  images_json = '[{"url":"https://images.theconversation.com/files/778020/original/file-20261211-62-wlh99l.jpg?ixlib=rb-4.1.1&rect=0%2C726%2C7179%2C3589&q=45&auto=format&w=1356&h=668&fit=crop","alt":"佩戴 AI 智能眼镜连闯 7 场国考！韩国首例 AI 眼镜考场作弊拘捕案曝光，穿戴式多模态硬件正颠覆传统监考防线相关配图"}]',
  updated_at = '2026-12-27T14:00:00.000Z'
WHERE id = 'trend_20261223_0600_korea_first_arrest_ai_smart_glasses_exam_cheating'
  AND image_url = 'https://dimg.donga.com/wps/NEWS/IMAGE/2026/12/23/135253328.3.jpg';

-- 34. [low-width] trend_20261223_0600_qatar_airways_cargo_31st_boeing_777_freighter (960px -> 1200x675 jpeg)
UPDATE posts
SET
  image_url = 'https://www.aerotime.aero/images/2026/12/Untitled-Design-2026-12-23T195103.963-1200x675.jpg',
  images_json = '[{"url":"https://www.aerotime.aero/images/2026/12/Untitled-Design-2026-12-23T195103.963-1200x675.jpg","alt":"第 31 架波音 777 全货机正式入列！卡塔尔航空货运逆势加码宽体机队，跨境电商与精密算力硬件重塑全球航空物流相关配图"}]',
  updated_at = '2026-12-27T14:00:00.000Z'
WHERE id = 'trend_20261223_0600_qatar_airways_cargo_31st_boeing_777_freighter'
  AND image_url = 'https://www.aircargonews.net/wp-content/uploads/2026/12/Qatar-Airways-Cargo-Boeing-777F-aerospace-livery.jpg';

-- 35. [low-width] trend_20261223_0800_brazil_central_bank_neon_pagamentos_pix_security_incident (614px -> 1312x765 jpeg)
UPDATE posts
SET
  image_url = 'https://cdn.atarde.com.br/img/Artigo-Destaque/1410000/dados-de-471-mil-chaves-pix-da-neon-ficam-expostos0141358800202612230817.jpg?xid=7529909',
  images_json = '[{"url":"https://cdn.atarde.com.br/img/Artigo-Destaque/1410000/dados-de-471-mil-chaves-pix-da-neon-ficam-expostos0141358800202612230817.jpg?xid=7529909","alt":"巴西央行通报 Neon Pagamentos 安全事件！涉及 Pix 即时支付密钥关联个人数据，普惠实时清算网络迎来接口治理大考相关配图"}]',
  updated_at = '2026-12-27T14:00:00.000Z'
WHERE id = 'trend_20261223_0800_brazil_central_bank_neon_pagamentos_pix_security_incident'
  AND image_url = 'https://storage.googleapis.com/bucket.timesbrasil.com.br/sites/2026/12/9e0ca561-images-4.webp';

-- 36. [low-width] trend_20261223_0800_ecommerce_oversized_parcels_bin_packing_tradeoffs (768px -> 1200x800 webp)
UPDATE posts
SET
  image_url = 'https://s.yimg.com/lo/mysterio/api/cd454ef2ab9045be47e0c63895f10ebc6df5cfc86fd641704d09d217832ffa01/lightyear_networkapi/resizefill_w1200%3Bquality_80%3Bformat_webp/https%3A%2F%2Fmedia.zenfs.com%2Fen%2Fglobenewswire.com%2Fa1daa1992540edcd5c9e71e6c8299da5',
  images_json = '[{"url":"https://s.yimg.com/lo/mysterio/api/cd454ef2ab9045be47e0c63895f10ebc6df5cfc86fd641704d09d217832ffa01/lightyear_networkapi/resizefill_w1200%3Bquality_80%3Bformat_webp/https%3A%2F%2Fmedia.zenfs.com%2Fen%2Fglobenewswire.com%2Fa1daa1992540edcd5c9e71e6c8299da5","alt":"一根数据线发个大纸箱？欧洲消费者吐槽电商「运空气」惹众怒，拆解 3D 装箱优化算法与仓储吞吐率的硬核博弈相关配图"}]',
  updated_at = '2026-12-27T14:00:00.000Z'
WHERE id = 'trend_20261223_0800_ecommerce_oversized_parcels_bin_packing_tradeoffs'
  AND image_url = 'https://static.deutschlandfunknova.de/transformations/editorial/_entryImage/tn-imago0861807469h.jpg';

-- 37. [low-width] trend_20261223_0800_europe_2026_discontinued_cars_fiat_tipo_audi_a1 (1134px -> 1200x798 jpeg)
UPDATE posts
SET
  image_url = 'https://www.businessonline.it/cdn-cgi/image/width=1200,quality=85/img/news/original/le-10-auto-che-spariscono-nel-2026-da-ford-focus-a-toyota-supra-e-audi-a1-perch-escono-e-cosa-arriva-dopo-3017918.png',
  images_json = '[{"url":"https://www.businessonline.it/cdn-cgi/image/width=1200,quality=85/img/news/original/le-10-auto-che-spariscono-nel-2026-da-ford-focus-a-toyota-supra-e-audi-a1-perch-escono-e-cosa-arriva-dopo-3017918.png","alt":"告别菲亚特 Tipo 与奥迪 A1！2026 欧洲车市停产车型盘点：经典入门燃油小车集体谢幕，利润重构与电动化浪潮提速相关配图"}]',
  updated_at = '2026-12-27T14:00:00.000Z'
WHERE id = 'trend_20261223_0800_europe_2026_discontinued_cars_fiat_tipo_audi_a1'
  AND image_url = 'https://immagini.alvolante.it/sites/default/files/styles/image_gallery_big/public/news_anteprima/2026/12/gallery-uscite-da-listino-2026.jpg';

-- 38. [low-width] trend_20261223_0800_us_new_car_monthly_payment_record_855_dollars (1120px -> 2000x1212 webp)
UPDATE posts
SET
  image_url = 'https://www.pymnts.com/wp-content/uploads/2026/12/car-sales-prices.jpeg',
  images_json = '[{"url":"https://www.pymnts.com/wp-content/uploads/2026/12/car-sales-prices.jpeg","alt":"买辆新车月供飙上 855 美元创历史纪录！美国七年期长车贷渐成常态，高车价与高利率共振折射家庭消费金融承压相关配图"}]',
  updated_at = '2026-12-27T14:00:00.000Z'
WHERE id = 'trend_20261223_0800_us_new_car_monthly_payment_record_855_dollars'
  AND image_url = 'https://www.autotecnica.org/wp-content/uploads/2026/12/234.jpg';

-- 39. [low-width] trend_20261223_1000_nvidia_jensen_huang_israel_mega_ai_conference (800px -> 1280x627 jpeg)
UPDATE posts
SET
  image_url = 'https://res.cloudinary.com/globes/image/upload/w_1280,c_scale/v1797857279/800_azfu3u.jpg',
  images_json = '[{"url":"https://res.cloudinary.com/globes/image/upload/w_1280,c_scale/v1797857279/800_azfu3u.jpg","alt":"黄仁勋或亲赴以色列出席大型技术峰会！英伟达评估在以举办重量级 AI 盛会，高速互连研发心脏地位再获凸显相关配图"}]',
  updated_at = '2026-12-27T14:00:00.000Z'
WHERE id = 'trend_20261223_1000_nvidia_jensen_huang_israel_mega_ai_conference'
  AND image_url = 'https://res.cloudinary.com/globes/image/upload/v1797857279/800_azfu3u.jpg';

-- 40. [low-width] trend_20261223_1200_ecb_switzerland_bank_cyberattack_cash_resilience_guide (960px -> 1280x720 jpeg)
UPDATE posts
SET
  image_url = 'https://www.srf.ch/static/cms/images/1280w/9df44db.jpg',
  images_json = '[{"url":"https://www.srf.ch/static/cms/images/1280w/9df44db.jpg","alt":"银行网攻频发引发支付宕机担忧！欧洲央行与瑞士当局发布应急指引：无现金时代为何仍需家庭现金冗余相关配图"}]',
  updated_at = '2026-12-27T14:00:00.000Z'
WHERE id = 'trend_20261223_1200_ecb_switzerland_bank_cyberattack_cash_resilience_guide'
  AND image_url = 'https://www.srf.ch/static/cms/images/960w/9df44db.jpg';

-- 41. [low-width] trend_20261223_1200_europe_2026_car_sales_tesla_vs_dacia_showdown (1024px -> 1920x1280 jpeg)
UPDATE posts
SET
  image_url = 'https://ynet-pic1.yit.co.il/picserver6/crop_images/2025/03/31/Sk11zpthDaJg/Sk11zpthDaJg_0_0_3000_2000_0_xx-large.jpg',
  images_json = '[{"url":"https://ynet-pic1.yit.co.il/picserver6/crop_images/2025/03/31/Sk11zpthDaJg/Sk11zpthDaJg_0_0_3000_2000_0_xx-large.jpg","alt":"极致性价比 vs 科技先锋！2026 欧洲车市年终决战：Dacia 与特斯拉争夺最畅销桂冠，中国品牌加速改写格局相关配图"}]',
  updated_at = '2026-12-27T14:00:00.000Z'
WHERE id = 'trend_20261223_1200_europe_2026_car_sales_tesla_vs_dacia_showdown'
  AND image_url = 'https://ynet-pic1.yit.co.il/picserver6/crop_images/2025/03/31/Sk11zpthDaJg/Sk11zpthDaJg_0_0_3000_2000_0_x-large.jpg';

-- 42. [low-width] trend_20261223_1200_groove_x_lovot_tokyo_dome_city_companion_robot (600px -> 2000x1125 jpeg)
UPDATE posts
SET
  image_url = 'https://cdn.mos.cms.futurecdn.net/2QpHbsPt8a5tWx5uro5Gih-2000-80.jpg',
  images_json = '[{"url":"https://cdn.mos.cms.futurecdn.net/2QpHbsPt8a5tWx5uro5Gih-2000-80.jpg","alt":"带机器人坐摩天轮！GROOVE X 联手东京巨蛋城开启 LOVOT 游乐园联动，探索消费级陪伴机器人线下新场景相关配图"}]',
  updated_at = '2026-12-27T14:00:00.000Z'
WHERE id = 'trend_20261223_1200_groove_x_lovot_tokyo_dome_city_companion_robot'
  AND image_url = 'https://robotstart.info/imgs/ogp_f/111099.jpg';

-- 43. [low-width] trend_20261223_1200_ikea_switzerland_third_party_vendor_723k_data_breach (960px -> 1280x720 jpeg)
UPDATE posts
SET
  image_url = 'https://www.srf.ch/static/cms/images/1280w/3514f3.jpg',
  images_json = '[{"url":"https://www.srf.ch/static/cms/images/1280w/3514f3.jpg","alt":"宜家瑞士 72.3 万名客户数据遭窃！第三方外部服务商失守再度敲响供应链数据合规警钟相关配图"}]',
  updated_at = '2026-12-27T14:00:00.000Z'
WHERE id = 'trend_20261223_1200_ikea_switzerland_third_party_vendor_723k_data_breach'
  AND image_url = 'https://www.srf.ch/static/cms/images/960w/3514f3.jpg';

-- 44. [low-width] trend_20261223_1200_ivanti_breach_microsoft_tenant_app_secrets_persistence (900px -> 1600x836 jpeg)
UPDATE posts
SET
  image_url = 'https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEjVun_beq5IZAYU_P78Bku1Us-xrBv17HsAPif8v_BQN1rHLAUcpY-QJVrPYQv5zsHqbPN-bs0IDlSbyheKCHR1vdAHE3bQ-VpdMl6dIoynj-ozMPSsFGXw4J__l55GLTKtwRuFxbXnRukwSYm3OsJ8VeFcg0LN1sG1BYfzCAPXCNXTPkXLuGeu7eTBPZ0/w1600-h836-p/ivanti-ms.jpg',
  images_json = '[{"url":"https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEjVun_beq5IZAYU_P78Bku1Us-xrBv17HsAPif8v_BQN1rHLAUcpY-QJVrPYQv5zsHqbPN-bs0IDlSbyheKCHR1vdAHE3bQ-VpdMl6dIoynj-ozMPSsFGXw4J__l55GLTKtwRuFxbXnRukwSYm3OsJ8VeFcg0LN1sG1BYfzCAPXCNXTPkXLuGeu7eTBPZ0/w1600-h836-p/ivanti-ms.jpg","alt":"仅重置密码已无法清场！微软警告：Ivanti 漏洞攻击者通过自建应用密钥长期潜伏企业云租户相关配图"}]',
  updated_at = '2026-12-27T14:00:00.000Z'
WHERE id = 'trend_20261223_1200_ivanti_breach_microsoft_tenant_app_secrets_persistence'
  AND image_url = 'https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEjVun_beq5IZAYU_P78Bku1Us-xrBv17HsAPif8v_BQN1rHLAUcpY-QJVrPYQv5zsHqbPN-bs0IDlSbyheKCHR1vdAHE3bQ-VpdMl6dIoynj-ozMPSsFGXw4J__l55GLTKtwRuFxbXnRukwSYm3OsJ8VeFcg0LN1sG1BYfzCAPXCNXTPkXLuGeu7eTBPZ0/s1700-nu-rw-lo-l85-e365/ivanti-ms.jpg';

-- 45. [low-width] trend_20261223_1200_kgm_rexton_phev_141km_ev_range_global_80k_target (640px -> 1200x675 webp)
UPDATE posts
SET
  image_url = 'https://mdb.ad-hoc-news.de/bild/bild-2405045_1200_675.webp',
  images_json = '[{"url":"https://mdb.ad-hoc-news.de/bild/bild-2405045_1200_675.webp","alt":"纯电续航 141 公里、定价 4390 万韩元！KG Mobility 推出 Rexton PHEV，押注插混 SUV 剑指全球 8 万辆销量相关配图"}]',
  updated_at = '2026-12-27T14:00:00.000Z'
WHERE id = 'trend_20261223_1200_kgm_rexton_phev_141km_ev_range_global_80k_target'
  AND image_url = 'https://image.zdnet.co.kr/2026/12/23/7d1d40871269da38787d22799580e720.jpg';

-- 46. [low-width] trend_20261223_1400_honda_elevate_wrv_compact_suv_epb_upgrade_india (1199px -> 1200x795 avif)
UPDATE posts
SET
  image_url = 'https://cdn-s3.autocarindia.com/legacy/cdni/ExtraImages/20250807082422_Honda%20Elevate%20front%20tracking%20.jpg',
  images_json = '[{"url":"https://cdn-s3.autocarindia.com/legacy/cdni/ExtraImages/20250807082422_Honda%20Elevate%20front%20tracking%20.jpg","alt":"新增电子手刹、离地间隙超吉姆尼！本田印度改款 Elevate（日本兄弟车 WR-V）亮相，约 192 万日元起售引日本车市热议相关配图"}]',
  updated_at = '2026-12-27T14:00:00.000Z'
WHERE id = 'trend_20261223_1400_honda_elevate_wrv_compact_suv_epb_upgrade_india'
  AND image_url = 'https://kuruma-news.jp/wp-content/uploads/2027/10/ee2873edbff171a710fe0c7206045afe.jpg?v=1791444801';

-- 47. [low-width] trend_20261223_1400_korea_china_oled_evaporation_equipment_supply_chain (1088px -> 1280x720 jpeg)
UPDATE posts
SET
  image_url = 'https://cdn.ecoustics.com/db0/wblob/17BA35E873D594/380A/46DC3/BHBuuvWlGbK2Wn9D-bD33FMRHM0o7EXfF9i3rRZZGPA/tcl-apex-ijp-oled-ces-2025.jpg',
  images_json = '[{"url":"https://cdn.ecoustics.com/db0/wblob/17BA35E873D594/380A/46DC3/BHBuuvWlGbK2Wn9D-bD33FMRHM0o7EXfF9i3rRZZGPA/tcl-apex-ijp-oled-ces-2025.jpg","alt":"被誉为 OLED 界「EUV 光刻机」！中国面板厂万亿韩元级扫货韩系蒸镀设备，中韩高端显示代差攻防战升温相关配图"}]',
  updated_at = '2026-12-27T14:00:00.000Z'
WHERE id = 'trend_20261223_1400_korea_china_oled_evaporation_equipment_supply_chain'
  AND image_url = 'https://img.hankyung.com/photo/202612/AA.46833120.1.jpg';

-- 48. [low-width] trend_20261223_1600_nasa_voyager_1_resumes_science_data_45_year_old_fix (800px -> 1600x900 jpeg)
UPDATE posts
SET
  image_url = 'https://media.cnn.com/api/v1/images/stellar/prod/pia17462.jpg?c=16x9&q=w_1600,c_fill',
  images_json = '[{"url":"https://media.cnn.com/api/v1/images/stellar/prod/pia17462.jpg?c=16x9&q=w_1600,c_fill","alt":"NASA 旅行者 1 号深空探测器艺术示意图"}]',
  updated_at = '2026-12-27T14:00:00.000Z'
WHERE id = 'trend_20261223_1600_nasa_voyager_1_resumes_science_data_45_year_old_fix'
  AND image_url = 'https://media.cnn.com/api/v1/images/stellar/prod/pia17462.jpg?c=16x9&q=w_800,c_fill';

-- 49. [low-width] trend_20261223_1600_us_local_voters_reject_ai_data_centers_2027_siting (1024px -> 1200x800 png)
UPDATE posts
SET
  image_url = 'https://washingtonmonthly.com/wp-content/uploads/2026/12/Demgovs.png',
  images_json = '[{"url":"https://washingtonmonthly.com/wp-content/uploads/2026/12/Demgovs.png","alt":"美国地方选民抵制大型 AI 数据中心建设配图"}]',
  updated_at = '2026-12-27T14:00:00.000Z'
WHERE id = 'trend_20261223_1600_us_local_voters_reject_ai_data_centers_2027_siting'
  AND image_url = 'https://cdn.arstechnica.net/wp-content/uploads/2026/12/GettyImages-2298538510-1024x648.jpg';

-- 50. [low-width] trend_20261223_1800_backblaze_tracking_pixel_leaked_filenames_to_linkedin (1024px -> 1536x864 webp)
UPDATE posts
SET
  image_url = 'https://static.seekingalpha.com/cdn/s3/uploads/getty_images/2265127178/image_2265127178.jpg?io=getty-c-og',
  images_json = '[{"url":"https://static.seekingalpha.com/cdn/s3/uploads/getty_images/2265127178/image_2265127178.jpg?io=getty-c-og","alt":"Backblaze 网页端追踪像素泄露用户文件名隐私争议配图"}]',
  updated_at = '2026-12-27T14:00:00.000Z'
WHERE id = 'trend_20261223_1800_backblaze_tracking_pixel_leaked_filenames_to_linkedin'
  AND image_url = 'https://cdn.arstechnica.net/wp-content/uploads/2026/12/GettyImages-2213358269-1024x648.jpg';

-- 51. [low-width] trend_20261223_1800_friend_ai_pendant_errands_999_monthly_subscription (1000px -> 1605x1070 webp)
UPDATE posts
SET
  image_url = 'https://www.cnet.com/wp-content/uploads/sites/2/Friend-Pendant.jpg',
  images_json = '[{"url":"https://www.cnet.com/wp-content/uploads/sites/2/Friend-Pendant.jpg","alt":"Friend AI 可穿戴吊坠广告与高价订阅服务配图"}]',
  updated_at = '2026-12-27T14:00:00.000Z'
WHERE id = 'trend_20261223_1800_friend_ai_pendant_errands_999_monthly_subscription'
  AND image_url = 'https://techcrunch.com/wp-content/uploads/2026/12/00_08_NYC_Subway_TwoSheet_Walking_Silhouett.webp?w=1000';

-- 52. [low-width] trend_20261223_1800_nine_pbs_50tb_cloud_data_loss_disaster_recovery_lessons (1024px -> 1200x800 jpeg)
UPDATE posts
SET
  image_url = 'https://s.yimg.com/lo/mysterio/api/8a7ed193c57ddd75426fa8e417332a1753c8b7f936a6da3ce9f129bb71792b06/lightyear_networkapi/resizefill_w1200%3Bquality_80%3Bformat_jpg/https%3A%2F%2Fmedia.zenfs.com%2Fen%2Fafrotech_articles_589%2F80bfa371cc547532a12f99ca65590a83.jpg',
  images_json = '[{"url":"https://s.yimg.com/lo/mysterio/api/8a7ed193c57ddd75426fa8e417332a1753c8b7f936a6da3ce9f129bb71792b06/lightyear_networkapi/resizefill_w1200%3Bquality_80%3Bformat_jpg/https%3A%2F%2Fmedia.zenfs.com%2Fen%2Fafrotech_articles_589%2F80bfa371cc547532a12f99ca65590a83.jpg","alt":"美国 Nine PBS 电视台复盘 50TB 云端数据失联灾备教训配图"}]',
  updated_at = '2026-12-27T14:00:00.000Z'
WHERE id = 'trend_20261223_1800_nine_pbs_50tb_cloud_data_loss_disaster_recovery_lessons'
  AND image_url = 'https://cdn.arstechnica.net/wp-content/uploads/2026/12/GettyImages-2269291981-1024x648.jpg';

-- 53. [low-width] trend_20261223_1800_samsung_ces_induction_cooktop_vibration_boiling_alert (900px -> 1556x931 jpeg)
UPDATE posts
SET
  image_url = 'https://www.gadgetreview.com/wp-content/uploads/Samsungs-New-Induction-Cooktop.jpg',
  images_json = '[{"url":"https://www.gadgetreview.com/wp-content/uploads/Samsungs-New-Induction-Cooktop.jpg","alt":"三星 CES 前瞻内置振动传感器防溢锅智能电磁炉产品图"}]',
  updated_at = '2026-12-27T14:00:00.000Z'
WHERE id = 'trend_20261223_1800_samsung_ces_induction_cooktop_vibration_boiling_alert'
  AND image_url = 'https://platform.theverge.com/wp-content/uploads/sites/2/2026/12/samsung.jpg?quality=90&strip=all&crop=0,10.667430009877,100,78.665139980246';

-- 54. [low-width] trend_20261223_1800_vmware_support_articles_entitlement_verified_logins (1024px -> 1200x675 webp)
UPDATE posts
SET
  image_url = 'https://heise.cloudimg.io/v7/_www-heise-de_/imgs/18/5/2/2/0/0/3/5/shutterstock_1224746881_ausschnitt-6d8ca485c287a365.jpg?func=bound&height=1200&org_if_sml=1&q=85&width=1200',
  images_json = '[{"url":"https://heise.cloudimg.io/v7/_www-heise-de_/imgs/18/5/2/2/0/0/3/5/shutterstock_1224746881_ausschnitt-6d8ca485c287a365.jpg?func=bound&height=1200&org_if_sml=1&q=85&width=1200","alt":"VMware 收紧技术支持知识库付费授权登录门槛配图"}]',
  updated_at = '2026-12-27T14:00:00.000Z'
WHERE id = 'trend_20261223_1800_vmware_support_articles_entitlement_verified_logins'
  AND image_url = 'https://cdn.arstechnica.net/wp-content/uploads/2026/02/GettyImages-2188662122-1024x648.jpg';

-- 55. [low-width] trend_20261223_1800_windows_nemesiis_critical_vulnerability_mass_exploitation (1000px -> 1200x674 jpeg)
UPDATE posts
SET
  image_url = 'https://sm.pcmag.com/t/pcmag_uk/news/n/nemesiis-w/nemesiis-windows-server-flaw-used-to-breach-antivirus-provid_e7dz.1200.jpg',
  images_json = '[{"url":"https://sm.pcmag.com/t/pcmag_uk/news/n/nemesiis-w/nemesiis-windows-server-flaw-used-to-breach-antivirus-provid_e7dz.1200.jpg","alt":"Windows 高危漏洞 NemesIIS 遭大规模扫描与利用安全配图"}]',
  updated_at = '2026-12-27T14:00:00.000Z'
WHERE id = 'trend_20261223_1800_windows_nemesiis_critical_vulnerability_mass_exploitation'
  AND image_url = 'https://cdn.arstechnica.net/wp-content/uploads/2023/09/code-vulnerability-security-1000x648.jpg';

-- 56. [low-width] trend_20261224_0000_548_linux_kernel_cves_land_in_one_day (900px -> 1600x836 jpeg)
UPDATE posts
SET
  image_url = 'https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEjGvqn6S_IkpV5t-PU3-D4jnqFEr7rWpPTO4Mv-cmlQikqf6Gq2AMEZ1LMuwTBL4dhHlC7bU_I77tG0eBl-NeBdDFmtSgOdvcz8l0_2QKmSOiAFtSkrU3g9DWOWCeZITVbbTkiltmd8Do2nkZiUVel1Jw9F7a7hDc6nOoQixPDYaWp98LdP63euPhNNhVo/w1600-h836-p/linux-kernel.jpg',
  images_json = '[{"url":"https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEjGvqn6S_IkpV5t-PU3-D4jnqFEr7rWpPTO4Mv-cmlQikqf6Gq2AMEZ1LMuwTBL4dhHlC7bU_I77tG0eBl-NeBdDFmtSgOdvcz8l0_2QKmSOiAFtSkrU3g9DWOWCeZITVbbTkiltmd8Do2nkZiUVel1Jw9F7a7hDc6nOoQixPDYaWp98LdP63euPhNNhVo/w1600-h836-p/linux-kernel.jpg","alt":"Linux 内核单日集中公布 548 个 CVE 漏洞安全播报配图"}]',
  updated_at = '2026-12-27T14:00:00.000Z'
WHERE id = 'trend_20261224_0000_548_linux_kernel_cves_land_in_one_day'
  AND image_url = 'https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEjGvqn6S_IkpV5t-PU3-D4jnqFEr7rWpPTO4Mv-cmlQikqf6Gq2AMEZ1LMuwTBL4dhHlC7bU_I77tG0eBl-NeBdDFmtSgOdvcz8l0_2QKmSOiAFtSkrU3g9DWOWCeZITVbbTkiltmd8Do2nkZiUVel1Jw9F7a7hDc6nOoQixPDYaWp98LdP63euPhNNhVo/s1700-nu-rw-lo-l85-e365/linux-kernel.jpg';

-- 57. [low-width] trend_20261224_0000_anthropic_oss_scanner_21337_open_source_bugs_fixed (900px -> 1600x836 jpeg)
UPDATE posts
SET
  image_url = 'https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEjuZv_Vw8WsU21XLRTAXnt8GLdDb3j9ln9Qs5GCPPuLR2wQWbeRxhoyMh9rBhqYz65Md_gPVHucgVeeCgk-zmyV2f3aWXd6cd2XbALPIe5xa-CTbdMsBfVwjAebkU_x4l451Xwm03CeONGPzUY24OkNqdkDg2zpxyCLm-6e-v1h_NC9WdolKsmvAiDN3l-A/w1600-h836-p/oss-scanner.jpg',
  images_json = '[{"url":"https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEjuZv_Vw8WsU21XLRTAXnt8GLdDb3j9ln9Qs5GCPPuLR2wQWbeRxhoyMh9rBhqYz65Md_gPVHucgVeeCgk-zmyV2f3aWXd6cd2XbALPIe5xa-CTbdMsBfVwjAebkU_x4l451Xwm03CeONGPzUY24OkNqdkDg2zpxyCLm-6e-v1h_NC9WdolKsmvAiDN3l-A/w1600-h836-p/oss-scanner.jpg","alt":"Anthropic OSS Scanner 助力开源社区修复超两万个漏洞配图"}]',
  updated_at = '2026-12-27T14:00:00.000Z'
WHERE id = 'trend_20261224_0000_anthropic_oss_scanner_21337_open_source_bugs_fixed'
  AND image_url = 'https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEjuZv_Vw8WsU21XLRTAXnt8GLdDb3j9ln9Qs5GCPPuLR2wQWbeRxhoyMh9rBhqYz65Md_gPVHucgVeeCgk-zmyV2f3aWXd6cd2XbALPIe5xa-CTbdMsBfVwjAebkU_x4l451Xwm03CeONGPzUY24OkNqdkDg2zpxyCLm-6e-v1h_NC9WdolKsmvAiDN3l-A/s1700-nu-rw-lo-l85-e365/oss-scanner.jpg';

-- 58. [low-width] trend_20261224_0000_dnssec_flaw_tricks_bind_knot_powerdns_resolvers (900px -> 1600x836 jpeg)
UPDATE posts
SET
  image_url = 'https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEgKSCynIuNbXm-43phJhhIp1x-kJKrVoGSNt_cBiygzxv_7lkYzNb973NSjSIv6HBkVp0A03EjYpmtiGQmeyyBoMALYS4nttM1XGqFHudwQACBZfXQEfxN9AIrVfCT5Wv5h-Y8Oa1p4vgDsK8Ee8The2CFaTg97P98VB3xEAxUMPKGmoDyDgAzNbJolW2I/w1600-h836-p/dnssec.jpg',
  images_json = '[{"url":"https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEgKSCynIuNbXm-43phJhhIp1x-kJKrVoGSNt_cBiygzxv_7lkYzNb973NSjSIv6HBkVp0A03EjYpmtiGQmeyyBoMALYS4nttM1XGqFHudwQACBZfXQEfxN9AIrVfCT5Wv5h-Y8Oa1p4vgDsK8Ee8The2CFaTg97P98VB3xEAxUMPKGmoDyDgAzNbJolW2I/w1600-h836-p/dnssec.jpg","alt":"DNSSEC 验证漏洞影响三大主流 DNS 解析器安全警示配图"}]',
  updated_at = '2026-12-27T14:00:00.000Z'
WHERE id = 'trend_20261224_0000_dnssec_flaw_tricks_bind_knot_powerdns_resolvers'
  AND image_url = 'https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEgKSCynIuNbXm-43phJhhIp1x-kJKrVoGSNt_cBiygzxv_7lkYzNb973NSjSIv6HBkVp0A03EjYpmtiGQmeyyBoMALYS4nttM1XGqFHudwQACBZfXQEfxN9AIrVfCT5Wv5h-Y8Oa1p4vgDsK8Ee8The2CFaTg97P98VB3xEAxUMPKGmoDyDgAzNbJolW2I/s1700-nu-rw-lo-l85-e365/dnssec.jpg';

-- 59. [low-width] trend_20261224_0000_grafana_patches_critical_sql_expressions_rce (900px -> 1600x836 jpeg)
UPDATE posts
SET
  image_url = 'https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEgEO8WRdCTZoeeenkxoAL7mi1mp_PdB4O58c0nYj-mCTm8omixTOP1rGVo_ttvQ_Fd_djlc-OowxNIu5uhRS20xHE52M_Gvf1iPmj83EOmg-8HyZhyMtqk9E0Mz_V7BLbqWTQ3j67q2TcRE6gGZ6yM3UWvzkoBD8imhgFnrijyJoEXFyH0N5QoldPArb_k/w1600-h836-p/grafana.jpg',
  images_json = '[{"url":"https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEgEO8WRdCTZoeeenkxoAL7mi1mp_PdB4O58c0nYj-mCTm8omixTOP1rGVo_ttvQ_Fd_djlc-OowxNIu5uhRS20xHE52M_Gvf1iPmj83EOmg-8HyZhyMtqk9E0Mz_V7BLbqWTQ3j67q2TcRE6gGZ6yM3UWvzkoBD8imhgFnrijyJoEXFyH0N5QoldPArb_k/w1600-h836-p/grafana.jpg","alt":"Grafana 修复 SQL Expressions 严重安全漏洞公告配图"}]',
  updated_at = '2026-12-27T14:00:00.000Z'
WHERE id = 'trend_20261224_0000_grafana_patches_critical_sql_expressions_rce'
  AND image_url = 'https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEgEO8WRdCTZoeeenkxoAL7mi1mp_PdB4O58c0nYj-mCTm8omixTOP1rGVo_ttvQ_Fd_djlc-OowxNIu5uhRS20xHE52M_Gvf1iPmj83EOmg-8HyZhyMtqk9E0Mz_V7BLbqWTQ3j67q2TcRE6gGZ6yM3UWvzkoBD8imhgFnrijyJoEXFyH0N5QoldPArb_k/s1700-nu-rw-lo-l85-e365/grafana.jpg';

-- 60. [low-width] trend_20261224_0000_mongodb_ops_manager_critical_password_reset_flaw (900px -> 1600x836 jpeg)
UPDATE posts
SET
  image_url = 'https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEjDAp3AjT6ltxu-JJd8fd0IeufuUEvDNng8oMM14ZygGock-WHHopgyFB_YQww1C_8wKDfr1XGsF6dqTWbplTSus_Cf2QzFegwAF7M5s6NddyuvSmig8M7jXZOuzJ9AslnqJRbkIzqoLD-RBAXCInUSh4250_A5PdU12LxgaRksieFkLUSDBsSSfS6snTU/w1600-h836-p/mongodb.jpg',
  images_json = '[{"url":"https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEjDAp3AjT6ltxu-JJd8fd0IeufuUEvDNng8oMM14ZygGock-WHHopgyFB_YQww1C_8wKDfr1XGsF6dqTWbplTSus_Cf2QzFegwAF7M5s6NddyuvSmig8M7jXZOuzJ9AslnqJRbkIzqoLD-RBAXCInUSh4250_A5PdU12LxgaRksieFkLUSDBsSSfS6snTU/w1600-h836-p/mongodb.jpg","alt":"MongoDB Ops Manager 高危未授权密码重置漏洞安全预警配图"}]',
  updated_at = '2026-12-27T14:00:00.000Z'
WHERE id = 'trend_20261224_0000_mongodb_ops_manager_critical_password_reset_flaw'
  AND image_url = 'https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEjDAp3AjT6ltxu-JJd8fd0IeufuUEvDNng8oMM14ZygGock-WHHopgyFB_YQww1C_8wKDfr1XGsF6dqTWbplTSus_Cf2QzFegwAF7M5s6NddyuvSmig8M7jXZOuzJ9AslnqJRbkIzqoLD-RBAXCInUSh4250_A5PdU12LxgaRksieFkLUSDBsSSfS6snTU/s1700-nu-rw-lo-l85-e365/mongodb.jpg';

-- 61. [low-width] trend_20261224_0000_redis_confirms_stolen_dev_credentials_exploited (900px -> 1600x836 jpeg)
UPDATE posts
SET
  image_url = 'https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEhwu9JBtJ4Zy24fZbnYtgzJjOPoUXvEjB72KAFKGaYOm2EtXFyxYXH2QJ39-_4wSjsFICl7NrRAJz0oXR8qBYc233EeXTOZmXL_lSxMEEl45LBqfCMMgcjXtX49OpUekrjff-_CNsD7Zq9gGhU2GdszlCVwSWYr-OwXlE9vRYDxRtBDU-P1mUsWbnLPpOQ/w1600-h836-p/redis-hack.jpg',
  images_json = '[{"url":"https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEhwu9JBtJ4Zy24fZbnYtgzJjOPoUXvEjB72KAFKGaYOm2EtXFyxYXH2QJ39-_4wSjsFICl7NrRAJz0oXR8qBYc233EeXTOZmXL_lSxMEEl45LBqfCMMgcjXtX49OpUekrjff-_CNsD7Zq9gGhU2GdszlCVwSWYr-OwXlE9vRYDxRtBDU-P1mUsWbnLPpOQ/w1600-h836-p/redis-hack.jpg","alt":"Redis 证实开发环境被盗凭证遭未授权访问安全事件配图"}]',
  updated_at = '2026-12-27T14:00:00.000Z'
WHERE id = 'trend_20261224_0000_redis_confirms_stolen_dev_credentials_exploited'
  AND image_url = 'https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEhwu9JBtJ4Zy24fZbnYtgzJjOPoUXvEjB72KAFKGaYOm2EtXFyxYXH2QJ39-_4wSjsFICl7NrRAJz0oXR8qBYc233EeXTOZmXL_lSxMEEl45LBqfCMMgcjXtX49OpUekrjff-_CNsD7Zq9gGhU2GdszlCVwSWYr-OwXlE9vRYDxRtBDU-P1mUsWbnLPpOQ/s1700-nu-rw-lo-l85-e365/redis-hack.jpg';

-- 62. [low-width] trend_20261224_0000_sam_altman_proposes_new_federal_ai_safety_agency (594px -> 1200x675 jpeg)
UPDATE posts
SET
  image_url = 'https://s.yimg.com/lo/mysterio/api/4cf768223c7de33e05b8ae5154f9b7a2b7c3468cdd4297084a16cb1dc8cbdd04/lightyear_networkapi/resizefill_w1200%3Bquality_80%3Bformat_jpg/https%3A%2F%2Fmedia.zenfs.com%2Fen%2FBenzinga%2F659726bd3897502aced13b11e5598ad2.jpg',
  images_json = '[{"url":"https://s.yimg.com/lo/mysterio/api/4cf768223c7de33e05b8ae5154f9b7a2b7c3468cdd4297084a16cb1dc8cbdd04/lightyear_networkapi/resizefill_w1200%3Bquality_80%3Bformat_jpg/https%3A%2F%2Fmedia.zenfs.com%2Fen%2FBenzinga%2F659726bd3897502aced13b11e5598ad2.jpg","alt":"OpenAI CEO Sam Altman 呼吁设立美国联邦 AI 安全监管机构配图"}]',
  updated_at = '2026-12-27T14:00:00.000Z'
WHERE id = 'trend_20261224_0000_sam_altman_proposes_new_federal_ai_safety_agency'
  AND image_url = 'https://techcrunch.com/wp-content/uploads/2026/11/GettyImages-2305723022.jpg?w=594';

-- 63. [low-width] trend_20261224_0000_scylladb_cloud_breach_deleted_jenkins_credentials (900px -> 1600x836 jpeg)
UPDATE posts
SET
  image_url = 'https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEg9BYLKcoVpejTNfxdyqTT0AvgH-HdJC_5lS5ovRqLran5O-mUfHlcgdN47BL6fZ1wAGQKzg8ldHT2nmlQqpOQqlTxGGV4_PSlNa3At9Yhya2ZAQXUmF32snkseGbI02pJaA8z_3m7tVHbbkqnBy7QEUz3y6Nv8SX6omlPekafj8LdKeCuoV7fvOY-3Pps/w1600-h836-p/scylladb.jpg',
  images_json = '[{"url":"https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEg9BYLKcoVpejTNfxdyqTT0AvgH-HdJC_5lS5ovRqLran5O-mUfHlcgdN47BL6fZ1wAGQKzg8ldHT2nmlQqpOQqlTxGGV4_PSlNa3At9Yhya2ZAQXUmF32snkseGbI02pJaA8z_3m7tVHbbkqnBy7QEUz3y6Nv8SX6omlPekafj8LdKeCuoV7fvOY-3Pps/w1600-h836-p/scylladb.jpg","alt":"ScyllaDB 云入侵复盘暴露已删 Jenkins 密钥未吊销盲区配图"}]',
  updated_at = '2026-12-27T14:00:00.000Z'
WHERE id = 'trend_20261224_0000_scylladb_cloud_breach_deleted_jenkins_credentials'
  AND image_url = 'https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEg9BYLKcoVpejTNfxdyqTT0AvgH-HdJC_5lS5ovRqLran5O-mUfHlcgdN47BL6fZ1wAGQKzg8ldHT2nmlQqpOQqlTxGGV4_PSlNa3At9Yhya2ZAQXUmF32snkseGbI02pJaA8z_3m7tVHbbkqnBy7QEUz3y6Nv8SX6omlPekafj8LdKeCuoV7fvOY-3Pps/s1700-nu-rw-lo-l85-e365/scylladb.jpg';

-- 64. [low-width] trend_20261224_0000_whatsapp_rolls_out_hybrid_post_quantum_encryption (900px -> 1600x836 jpeg)
UPDATE posts
SET
  image_url = 'https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEi41Fie7giF0gQcCBsD6SHEX8JINQtaXBKyC_u3eSP5RnhttKzW4PXKJy21t3cFTjAaG-y9iXNksx6AM9fSodHXGYQPiWwVc14c63HxPfzRtOkNkivuDz-OQIMmpsND7_De2dTb5IYeyPfbIrCpmP_21EU-KZkawQsBiyf9A2Nm8-qmHe2caFs8ufwUtOc/w1600-h836-p/whatsapp-post-quantum.jpg',
  images_json = '[{"url":"https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEi41Fie7giF0gQcCBsD6SHEX8JINQtaXBKyC_u3eSP5RnhttKzW4PXKJy21t3cFTjAaG-y9iXNksx6AM9fSodHXGYQPiWwVc14c63HxPfzRtOkNkivuDz-OQIMmpsND7_De2dTb5IYeyPfbIrCpmP_21EU-KZkawQsBiyf9A2Nm8-qmHe2caFs8ufwUtOc/w1600-h836-p/whatsapp-post-quantum.jpg","alt":"WhatsApp 面向移动端与网页端推送混合后量子端到端加密配图"}]',
  updated_at = '2026-12-27T14:00:00.000Z'
WHERE id = 'trend_20261224_0000_whatsapp_rolls_out_hybrid_post_quantum_encryption'
  AND image_url = 'https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEi41Fie7giF0gQcCBsD6SHEX8JINQtaXBKyC_u3eSP5RnhttKzW4PXKJy21t3cFTjAaG-y9iXNksx6AM9fSodHXGYQPiWwVc14c63HxPfzRtOkNkivuDz-OQIMmpsND7_De2dTb5IYeyPfbIrCpmP_21EU-KZkawQsBiyf9A2Nm8-qmHe2caFs8ufwUtOc/s1700-nu-rw-lo-l85-e365/whatsapp-post-quantum.jpg';

-- 65. [low-width] trend_20261224_0600_ai_assistant_uncovers_gcc_optimizations_amd_bulldozer (900px -> 1200x675 png)
UPDATE posts
SET
  image_url = 'https://247wallst.com/wp-content/uploads/2026/04/AMD-EPYC.png',
  images_json = '[{"url":"https://247wallst.com/wp-content/uploads/2026/04/AMD-EPYC.png","alt":"开发者借助 AI 编程助手为老款 AMD Bulldozer 处理器挖掘 GCC 编译优化补丁配图"}]',
  updated_at = '2026-12-27T14:00:00.000Z'
WHERE id = 'trend_20261224_0600_ai_assistant_uncovers_gcc_optimizations_amd_bulldozer'
  AND image_url = 'https://www.phoronix.net/image.php?id=2026&image=amd_bdver2_bdver4';

-- 66. [low-width] trend_20261224_0600_ai_pentestcode_hijacks_five_download_sites_malware (900px -> 1600x836 jpeg)
UPDATE posts
SET
  image_url = 'https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEgDiZsi-6HASuhGFt5o8BnlcRpMvfdrK6PAMpHXtPIne4u4J8WcWL_LpT9OtywMPqYwCd1vQEzxsr9bxJLBNbRhFct_UWmaFiBJCflqLheNLK2fqMROoHXpEZ4h_I7ejHZSaJ7mGCJ8LCSGRfWWmNpwTtHmz8RsTB8mrTn3KS4rSgTeng5bxkNA54paWj7O/w1600-h836-p/zips.jpg',
  images_json = '[{"url":"https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEgDiZsi-6HASuhGFt5o8BnlcRpMvfdrK6PAMpHXtPIne4u4J8WcWL_LpT9OtywMPqYwCd1vQEzxsr9bxJLBNbRhFct_UWmaFiBJCflqLheNLK2fqMROoHXpEZ4h_I7ejHZSaJ7mGCJ8LCSGRfWWmNpwTtHmz8RsTB8mrTn3KS4rSgTeng5bxkNA54paWj7O/w1600-h836-p/zips.jpg","alt":"黑客利用 AI 工具 PentestCode 劫持软件下载站分发 Windows 窃密木马配图"}]',
  updated_at = '2026-12-27T14:00:00.000Z'
WHERE id = 'trend_20261224_0600_ai_pentestcode_hijacks_five_download_sites_malware'
  AND image_url = 'https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEgDiZsi-6HASuhGFt5o8BnlcRpMvfdrK6PAMpHXtPIne4u4J8WcWL_LpT9OtywMPqYwCd1vQEzxsr9bxJLBNbRhFct_UWmaFiBJCflqLheNLK2fqMROoHXpEZ4h_I7ejHZSaJ7mGCJ8LCSGRfWWmNpwTtHmz8RsTB8mrTn3KS4rSgTeng5bxkNA54paWj7O/s1700-nu-rw-lo-l85-e365/zips.jpg';

-- 67. [low-width] trend_20261224_0600_anthropic_100_claude_opus_agents_3d_manhattan (1024px -> 1920x1080 jpeg)
UPDATE posts
SET
  image_url = 'https://static.invenglobal.com/upload/image/2026/12/21/i1797894626531934.jpeg',
  images_json = '[{"url":"https://static.invenglobal.com/upload/image/2026/12/21/i1797894626531934.jpeg","alt":"使用 100 余个 Claude Opus 5.6 智能体构建的 3D 曼哈顿浏览器骑行模拟器画面"}]',
  updated_at = '2026-12-27T14:00:00.000Z'
WHERE id = 'trend_20261224_0600_anthropic_100_claude_opus_agents_3d_manhattan'
  AND image_url = 'https://www.notebookcheck.net/fileadmin/Notebooks/News/_nc5/Bike-Around-NYC-Bicycle-Sim-created-using-Claude-Opus-5.6-image-Source-AISI-with-Daniel-YouTube.jpg.jpeg';

-- 68. [low-width] trend_20261224_0600_ddr5_spot_prices_drop_16_percent_december_trendforce (1130px -> 1920x1280 jpeg)
UPDATE posts
SET
  image_url = 'https://cdn.wccftech.com/wp-content/uploads/2026/08/Crucial-DDR5-Memory-1920x1280.jpg',
  images_json = '[{"url":"https://cdn.wccftech.com/wp-content/uploads/2026/08/Crucial-DDR5-Memory-1920x1280.jpg","alt":"TrendForce 报告显示 12 月 DDR5 现货价格下跌 16% 与 NAND 市场走势配图"}]',
  updated_at = '2026-12-27T14:00:00.000Z'
WHERE id = 'trend_20261224_0600_ddr5_spot_prices_drop_16_percent_december_trendforce'
  AND image_url = 'https://pc.watch.impress.co.jp/img/pcw/list/2167/542/1.jpg';

-- 69. [low-width] trend_20261224_0600_gnu_coreutils_9_13_released_performance (900px -> 1456x816 webp)
UPDATE posts
SET
  image_url = 'https://img.helpnetsecurity.com/wp-content/uploads/2025/11/11140721/gnu-1500.webp',
  images_json = '[{"url":"https://img.helpnetsecurity.com/wp-content/uploads/2025/11/11140721/gnu-1500.webp","alt":"GNU Coreutils 9.13 正式发布带来基础命令行工具性能优化配图"}]',
  updated_at = '2026-12-27T14:00:00.000Z'
WHERE id = 'trend_20261224_0600_gnu_coreutils_9_13_released_performance'
  AND image_url = 'https://www.phoronix.net/image.php?id=2026&image=gnu_coreutils_913';

-- 70. [low-width] trend_20261224_0600_wa_sync_malware_steals_whatsapp_web_sessions (900px -> 1600x836 jpeg)
UPDATE posts
SET
  image_url = 'https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEitUHAP-RV31klMw9DjbaH9o8qwzd8zfbJe6uiwAxebyeSGdstCfu4cfsuBoLiWqt-LtoHGlgeeeop_kT3W2Zk8iZoTbOXEijTKFAOixA6Hak6KXTTacaGXqHMcMGZCAuTqXk3R8p-jJZLUjVCzSOPYUPiK0CeQo7FbMqB2SYs1PJlngTKsTk2pEpGqICE/w1600-h836-p/whatup.jpg',
  images_json = '[{"url":"https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEitUHAP-RV31klMw9DjbaH9o8qwzd8zfbJe6uiwAxebyeSGdstCfu4cfsuBoLiWqt-LtoHGlgeeeop_kT3W2Zk8iZoTbOXEijTKFAOixA6Hak6KXTTacaGXqHMcMGZCAuTqXk3R8p-jJZLUjVCzSOPYUPiK0CeQo7FbMqB2SYs1PJlngTKsTk2pEpGqICE/w1600-h836-p/whatup.jpg","alt":"WA Sync 恶意软件劫持 WhatsApp Web 会话与窃取浏览器凭证安全预警配图"}]',
  updated_at = '2026-12-27T14:00:00.000Z'
WHERE id = 'trend_20261224_0600_wa_sync_malware_steals_whatsapp_web_sessions'
  AND image_url = 'https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEitUHAP-RV31klMw9DjbaH9o8qwzd8zfbJe6uiwAxebyeSGdstCfu4cfsuBoLiWqt-LtoHGlgeeeop_kT3W2Zk8iZoTbOXEijTKFAOixA6Hak6KXTTacaGXqHMcMGZCAuTqXk3R8p-jJZLUjVCzSOPYUPiK0CeQo7FbMqB2SYs1PJlngTKsTk2pEpGqICE/s1700-nu-rw-lo-l85-e365/whatup.jpg';

-- 71. [low-width] trend_20261224_1200_jfrog_40_malicious_huggingface_repos_ai_infra (900px -> 1600x836 jpeg)
UPDATE posts
SET
  image_url = 'https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEgf3vssbBX93M_FaTd-YThGeLxMkWKkykTg22m0Km31x26Sa13DPsc9kFyfjnJCyUXXUHyg5ifloutC3BeHZLe0wzezxh_vA48Mgg4mfaYgy_VOK_0IM_ses76_wc2fCnZ816z3n4Z_Emw_K09wIRoPtZFnqxwcgEQOfbXY0kjnzX0JxloX9j9cDjIZCetW/w1600-h836-p/hug-ai.jpg',
  images_json = '[{"url":"https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEgf3vssbBX93M_FaTd-YThGeLxMkWKkykTg22m0Km31x26Sa13DPsc9kFyfjnJCyUXXUHyg5ifloutC3BeHZLe0wzezxh_vA48Mgg4mfaYgy_VOK_0IM_ses76_wc2fCnZ816z3n4Z_Emw_K09wIRoPtZFnqxwcgEQOfbXY0kjnzX0JxloX9j9cDjIZCetW/w1600-h836-p/hug-ai.jpg","alt":"JFrog 在 Hugging Face 发现 40 余个针对 AI 基础设施的恶意攻击测试仓库配图"}]',
  updated_at = '2026-12-27T14:00:00.000Z'
WHERE id = 'trend_20261224_1200_jfrog_40_malicious_huggingface_repos_ai_infra'
  AND image_url = 'https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEgf3vssbBX93M_FaTd-YThGeLxMkWKkykTg22m0Km31x26Sa13DPsc9kFyfjnJCyUXXUHyg5ifloutC3BeHZLe0wzezxh_vA48Mgg4mfaYgy_VOK_0IM_ses76_wc2fCnZ816z3n4Z_Emw_K09wIRoPtZFnqxwcgEQOfbXY0kjnzX0JxloX9j9cDjIZCetW/s1700-nu-rw-lo-l85-e365/hug-ai.jpg';

-- 72. [low-width] trend_20261224_1200_microsoft_unpatched_smb_signing_bypass_flaw (900px -> 1600x836 jpeg)
UPDATE posts
SET
  image_url = 'https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEjixtVS-S8PMc0nVQ04Htqshse1AlakB-hd0dax2NEHLVX5CsB-_l0Be57NO_PdTdC12VvJym4NyjjNBAkoJjUHI-2nmewYOOVKDwi7s2RLDRQeeTgeonzbR3HEZKEXHM2Xu6yQgxRGh7J_OtR2GdCG8GCIud-3nnX1zas4sYtiCeuqwCDnUwZ4er4obSk/w1600-h836-p/windows-smb.jpg',
  images_json = '[{"url":"https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEjixtVS-S8PMc0nVQ04Htqshse1AlakB-hd0dax2NEHLVX5CsB-_l0Be57NO_PdTdC12VvJym4NyjjNBAkoJjUHI-2nmewYOOVKDwi7s2RLDRQeeTgeonzbR3HEZKEXHM2Xu6yQgxRGh7J_OtR2GdCG8GCIud-3nnX1zas4sYtiCeuqwCDnUwZ4er4obSk/w1600-h836-p/windows-smb.jpg","alt":"微软预警 Windows 11 与 Windows Server 未修补 SMB 签名绕过漏洞安全配图"}]',
  updated_at = '2026-12-27T14:00:00.000Z'
WHERE id = 'trend_20261224_1200_microsoft_unpatched_smb_signing_bypass_flaw'
  AND image_url = 'https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEjixtVS-S8PMc0nVQ04Htqshse1AlakB-hd0dax2NEHLVX5CsB-_l0Be57NO_PdTdC12VvJym4NyjjNBAkoJjUHI-2nmewYOOVKDwi7s2RLDRQeeTgeonzbR3HEZKEXHM2Xu6yQgxRGh7J_OtR2GdCG8GCIud-3nnX1zas4sYtiCeuqwCDnUwZ4er4obSk/s1700-nu-rw-lo-l85-e365/windows-smb.jpg';

-- 73. [low-width] trend_20261224_1200_openai_dot_webmcp_website_ai_agent_interaction (960px -> 1600x642 png)
UPDATE posts
SET
  image_url = 'https://www.ithome.com.tw/sites/default/files/images/Screenshot%202026-12-24%20180454.png',
  images_json = '[{"url":"https://www.ithome.com.tw/sites/default/files/images/Screenshot%202026-12-24%20180454.png","alt":"OpenAI 开发者博客演示网站通过 WebMCP 与外部 AI 助理 dot 协作完成预约流程图"}]',
  updated_at = '2026-12-27T14:00:00.000Z'
WHERE id = 'trend_20261224_1200_openai_dot_webmcp_website_ai_agent_interaction'
  AND image_url = 'https://www.ithome.com.tw/sites/default/files/field/image/screenshot_2026-12-24_180336.png';

-- 74. [low-width] trend_20261224_1200_trellix_hx_three_critical_flaws_cvss_10_exploited (900px -> 1600x836 jpeg)
UPDATE posts
SET
  image_url = 'https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEhYVVMKV3BW5gdqSApL-NrHTGZ2vYMWhWORGAk02NGkVl5Ia8HYcDY5jA-AbCh5kAwd2mJ8tm1U9bUZW25L1OF7p9cNf-lQH4uoGnUJ3AJvM4PvSfHDfEEQjH-Gr58KEWP5OSgWyHcNZL8iYryieXb_jfc0ziqGX_mjleL-geco5YXZuc0FC3HekgaNSjxK/w1600-h836-p/trellix.jpg',
  images_json = '[{"url":"https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEhYVVMKV3BW5gdqSApL-NrHTGZ2vYMWhWORGAk02NGkVl5Ia8HYcDY5jA-AbCh5kAwd2mJ8tm1U9bUZW25L1OF7p9cNf-lQH4uoGnUJ3AJvM4PvSfHDfEEQjH-Gr58KEWP5OSgWyHcNZL8iYryieXb_jfc0ziqGX_mjleL-geco5YXZuc0FC3HekgaNSjxK/w1600-h836-p/trellix.jpg","alt":"欧洲安全机构预警攻击者野外利用 Trellix HX 三个高危漏洞配图"}]',
  updated_at = '2026-12-27T14:00:00.000Z'
WHERE id = 'trend_20261224_1200_trellix_hx_three_critical_flaws_cvss_10_exploited'
  AND image_url = 'https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEhYVVMKV3BW5gdqSApL-NrHTGZ2vYMWhWORGAk02NGkVl5Ia8HYcDY5jA-AbCh5kAwd2mJ8tm1U9bUZW25L1OF7p9cNf-lQH4uoGnUJ3AJvM4PvSfHDfEEQjH-Gr58KEWP5OSgWyHcNZL8iYryieXb_jfc0ziqGX_mjleL-geco5YXZuc0FC3HekgaNSjxK/s1700-nu-rw-lo-l85-e365/trellix.jpg';
