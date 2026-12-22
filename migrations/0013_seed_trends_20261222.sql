-- Idempotent seed migration for 2026-12-22 first batch of 5 AI-polished Chinese trend posts
-- Authored by official_trends, synced with post_tags, trend_topics, topic_stats, and users.posts_count

-- 1. Seed 5 trend posts into posts table (idempotent via INSERT OR IGNORE)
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
    'trend_20261222_chatgpt_indie_dev',
    'official_trends',
    '五年心血被 11 美元 ChatGPT 方案 20 分钟克隆？独立游戏开发者宣布退圈引发 Vibe Coding 伦理大讨论'
      || char(10) || char(10)
      || '独立游戏工作室 Rozz Games 近日宣布退出游戏开发，引发海外开发者社区强烈震动。起因是该开发者耗费五年时间打磨一款原创赛车游戏，并在公开场合表达了对生成式 AI 的反对态度。随后有人仅花费约 11 美元调用 ChatGPT，在 20 分钟内生成了一个包含单条赛道的克隆原型用于「反击」，伴随而来的还有部分 Vibe Coding 社群成员的持续辱骂与威胁。'
      || char(10) || char(10)
      || '深度观察：从工程视角看，20 分钟生成的单赛道 Demo 远不能等同于五年持续迭代的关卡设计、物理手感与完整美术资产，但 AI 编程确实把「视觉与玩法外壳的模仿成本」压到了近乎为零。当技术能力被用于情绪化报复和恶意洗稿时，受伤的不仅是单个独立开发者，更是整个开源与独立创作生态的信任基础。'
      || char(10) || char(10)
      || '讨论引导：在 AI 极大降低代码与原型复刻门槛的今天，你认为独立开发者该如何构建难以被「20 分钟克隆」的产品护城河？社区又该如何界定 Vibe Coding 的创作边界？'
      || char(10) || char(10)
      || '#AI编程 #独立游戏 #ChatGPT #VibeCoding'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Tom''s Hardware: https://www.tomshardware.com/tech-industry/artificial-intelligence/indie-dev-quits-game-development-after-usd11-chatgpt-clone-copies-half-decade-labor-of-love-in-20-minutes-rozz-games-also-complains-of-abuse-and-threats-from-the-vibe-coding-community'
      || char(10)
      || '- Futurism: https://futurism.com/artificial-intelligence/ai-steal-video-game-anti-ai'
      || char(10)
      || '- Superpower Daily: https://superpowerdaily.com/posts/ai-racing-game-copy-had-one-track-rozz-says-the-original-took-five-years',
    'https://encrypted-tbn1.gstatic.com/images?q=tbn:ANd9GcSl3daN1ApE94YO3KU_1eT28QOM5FpxGUOfxb_4nQr_uIuF1gmuGw9XdscopEA',
    '["AI编程","独立游戏","ChatGPT","VibeCoding"]',
    0,
    0,
    '2026-12-22T12:10:00.000Z',
    '2026-12-22T12:10:00.000Z'
  ),
  (
    'trend_20261222_nvidia_jensen_letter',
    'official_trends',
    '黄仁勋罕见向英伟达全员致歉：「我让你们失望了」，承诺不懈努力赢回团队信任'
      || char(10) || char(10)
      || '年末将至，英伟达 CEO 黄仁勋在发给全体员工的节日内部信中罕见放低姿态，直言「I let you down（我让你们失望了）」，向团队诚恳致歉，并承诺将不懈努力重新赢回员工信任。该封内部信经 CNBC 与纽约时报等媒体披露后，迅速登上多地科技热搜。'
      || char(10) || char(10)
      || '深度观察：作为全球 AI 算力浪潮的核心引擎，英伟达过去几年在产品节奏与组织规模上都处于极高强度运转状态。高速扩张期的科技公司往往容易在高市值与高预期下忽视内部沟通摩擦，核心管理者选择在年终节点直面问题并公开担责，对稳住工程师文化与核心研发凝聚力具有风向标意义。'
      || char(10) || char(10)
      || '讨论引导：当技术团队长期处于高压冲刺与高速变化期时，你认为管理者最有效、最真诚的信任修复方式是什么？欢迎在评论区聊聊你的经历。'
      || char(10) || char(10)
      || '#英伟达 #黄仁勋 #科技管理 #AI行业'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- CNBC: https://www.cnbc.com/2026/12/21/nvidia-jensen-huang-holiday-letter-employees-trust.html'
      || char(10)
      || '- The New York Times: https://www.nytimes.com/2026/12/21/technology/jensen-huang-note-nvidia-employees.html'
      || char(10)
      || '- AASTOCKS: https://www.aastocks.com/en/mobile/news.aspx?newsid=NOW.1560645&newstype=71&newssource=AAFN',
    'https://encrypted-tbn1.gstatic.com/images?q=tbn:ANd9GcT1RSkfrZG7AaD26NFcPCMDBuCLA0HdQ7_Rl1vDFrFbZzUchzkQXicvMxhLpCk',
    '["英伟达","黄仁勋","科技管理","AI行业"]',
    0,
    0,
    '2026-12-22T12:20:00.000Z',
    '2026-12-22T12:20:00.000Z'
  ),
  (
    'trend_20261222_samsung_exynos_2700',
    'official_trends',
    '三星正式发布 Exynos 2700 旗舰芯片：CPU 最高提升 19%、GPU 暴涨 33%，将搭载于部分 Galaxy S27 机型'
      || char(10) || char(10)
      || '三星正式公布面向下一代 Galaxy S27 系列部分机型的旗舰移动处理器 Exynos 2700。根据官方公布的核心规格对比，相较于前代 Exynos 2600，Exynos 2700 在 CPU 计算性能上最高提升 19%，而 GPU 图形性能增幅更是达到 33%。'
      || char(10) || char(10)
      || '深度观察：对于移动应用与游戏开发者而言，高达 33% 的 GPU 跃升意味着端侧图形渲染、光追特效以及本地 AI 推理都能获得更充裕的算力余量。不过，回顾过往多代 Exynos 旗舰的市场反馈，纸面峰值性能之外，量产机的持续能效比、高负载温控表现以及基带功耗才是决定口碑成败的真正试金石。'
      || char(10) || char(10)
      || '讨论引导：面对 Exynos 2700 的大幅 GPU 升级，你在选购或适配旗舰机时，更看重峰值算力还是长时间高负载下的能效与发热控制？'
      || char(10) || char(10)
      || '#三星 #Exynos2700 #移动芯片 #硬件评测'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- GSMArena: https://www.gsmarena.com/samsung_exynos_2700_features_specs-news-76019.php'
      || char(10)
      || '- The Verge: https://www.theverge.com/gadgets/1060814/samsung-announces-the-chip-thatll-power-some-galaxy-s27-phones'
      || char(10)
      || '- SamMobile: https://www.sammobile.com/news/exynos-2600-vs-2700-specifications-compare-galaxy-s27/',
    'https://encrypted-tbn2.gstatic.com/images?q=tbn:ANd9GcQY_P2zzkGZEY69n9qj-_fuMAZh2NE9bjWOBJdN6X7bRPd1MButYtF0z8VcEGQ',
    '["三星","Exynos2700","移动芯片","硬件评测"]',
    0,
    0,
    '2026-12-22T12:30:00.000Z',
    '2026-12-22T12:30:00.000Z'
  ),
  (
    'trend_20261222_redmi_note18_promax',
    'official_trends',
    '13500mAh 电池配 7 英寸大屏！小米 REDMI Note 18 Pro Max 国补价 1784.15 元起把网友整不会了'
      || char(10) || char(10)
      || '小米最新发布的 REDMI Note 18 Pro Max 凭借极具冲击力的硬件组合刷屏数码圈：新机塞入高达 13500mAh 的超大电池，配备 7 英寸大屏，叠加国补后的起售价低至 1784.15 元，主打超长续航、耐用与安全防护，被不少媒体称作新一代「国民长续航机」。'
      || char(10) || char(10)
      || '深度观察：把接近常规充电宝容量的电池直接做进两千元内价位段的智能手机，精准击中了户外通勤、外卖骑手、出差人群与重度移动办公用户的核心痛点。另一方面，7 英寸大屏与超大电芯也必然带来尺寸与单手握持习惯的重新权衡，手机形态正在进一步向「轻薄主力机」与「极致续航工具机」两端分化。'
      || char(10) || char(10)
      || '讨论引导：如果两千元以内就能买到 13500mAh 超大电池手机，你会为了彻底告别续航焦虑接受 7 英寸大屏吗？还是更偏爱小屏轻薄手感？'
      || char(10) || char(10)
      || '#小米 #REDMI #大电池手机 #数码硬件'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- 手机新浪网: https://t.cj.sina.cn/articles/view/1826017320/6cd6d028040020tcd'
      || char(10)
      || '- 凤凰网科技: https://tech.ifeng.com/c/8z3P7iSK6Du'
      || char(10)
      || '- 178游戏网: https://android.tgbus.com/news/999000392',
    'https://encrypted-tbn1.gstatic.com/images?q=tbn:ANd9GcQrT6s_8lpCRJZoLfFZvXRvFbR4KXH61KRFb19q-OTYyP2U6_pJEpQ_QLICiuc',
    '["小米","REDMI","大电池手机","数码硬件"]',
    0,
    0,
    '2026-12-22T12:40:00.000Z',
    '2026-12-22T12:40:00.000Z'
  ),
  (
    'trend_20261222_ps_physical_games',
    'official_trends',
    '圣诞树下的光盘回忆翻车！PlayStation 怀旧贴遭玩家群嘲删帖，高赞吐槽逼近 16 万赞'
      || char(10) || char(10)
      || '圣诞节临近，索尼 PlayStation 官方社媒发布了一则怀旧互动贴，邀请玩家分享「在圣诞树下拆开 PlayStation 实体游戏光盘的美好记忆」。然而在 2028 年无光驱战略引发持续争议的背景下，这则推文迅速招致海量玩家反讽与吐槽，最终官方被迫删帖；其中一条直指索尼砍掉光盘支持的评论点赞量接近 16 万。'
      || char(10) || char(10)
      || '深度观察：Kotaku 与 GamesRadar+ 等媒体指出，尽管影视和音乐领域近年出现实体介质回暖，但游戏行业正加速向纯数字分发演进。数字版虽然省去了换盘与仓储成本，却也让玩家对「真正的所有权」、二手回血以及服务器关停后的作品长期保存产生强烈不安全感，这也是此次公关翻车迅速发酵的根源。'
      || char(10) || char(10)
      || '讨论引导：在全数字化发行趋势下，你现在买主机游戏还会坚持购入实体光盘吗？你更看重数字版的便利，还是实体盘的收藏与转卖价值？'
      || char(10) || char(10)
      || '#PlayStation #主机游戏 #实体光盘 #游戏行业'
      || char(10) || char(10)
      || '参考出处：'
      || char(10)
      || '- Tom''s Hardware: https://www.tomshardware.com/video-games/console-gaming/you-really-must-be-out-of-your-minds-playstation-tried-to-make-everyone-nostalgic-but-it-backfired-massively'
      || char(10)
      || '- Kotaku: https://kotaku.com/physical-disc-sales-are-surging-all-over-except-for-gaming-2001011422'
      || char(10)
      || '- GamesRadar+: https://www.gamesradar.com/games/sony-asks-about-your-best-playstation-physical-game-memories-with-no-concept-of-the-elephant-in-the-room/',
    'https://encrypted-tbn1.gstatic.com/images?q=tbn:ANd9GcRaCY3V1MY_JI_GHnSTAJAdejugkvD9YLh2e5vY5X4NGyirYG4D7eIFUNH-d2g',
    '["PlayStation","主机游戏","实体光盘","游戏行业"]',
    0,
    0,
    '2026-12-22T12:50:00.000Z',
    '2026-12-22T12:50:00.000Z'
  );

-- 2. Sync post_tags for the 5 seeded posts (idempotent via INSERT OR IGNORE + json_each)
INSERT OR IGNORE INTO post_tags (post_id, tag, post_created_at)
SELECT DISTINCT
  p.id,
  je.value,
  p.created_at
FROM posts p
JOIN json_each(CASE WHEN json_valid(p.tags_json) THEN p.tags_json ELSE '[]' END) je
WHERE p.id IN (
  'trend_20261222_chatgpt_indie_dev',
  'trend_20261222_nvidia_jensen_letter',
  'trend_20261222_samsung_exynos_2700',
  'trend_20261222_redmi_note18_promax',
  'trend_20261222_ps_physical_games'
)
  AND je.type = 'text'
  AND trim(je.value) != '';

-- 3. Record 5 trend metadata rows into trend_topics (idempotent via INSERT OR IGNORE)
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
    'tt_20261222_chatgpt_indie_dev',
    '2026-12-22:HK:chatgpt-indie-game-clone',
    'HK',
    'chatgpt-indie-game-clone',
    'chatgpt',
    'AI编程',
    '1000+',
    1000,
    95,
    '[{"title":"Indie dev quits game development after $11 ChatGPT clone copies half-decade labor of love in 20 minutes","url":"https://www.tomshardware.com/tech-industry/artificial-intelligence/indie-dev-quits-game-development-after-usd11-chatgpt-clone-copies-half-decade-labor-of-love-in-20-minutes-rozz-games-also-complains-of-abuse-and-threats-from-the-vibe-coding-community","source":"Tom''s Hardware","snippet":"Rozz Games announces exit from game development after an $11 ChatGPT clone prototype and backlash from vibe coding community members."},{"title":"AI Steal Video Game Anti-AI","url":"https://futurism.com/artificial-intelligence/ai-steal-video-game-anti-ai","source":"Futurism","snippet":"Coverage of the indie developer controversy surrounding an AI-generated clone created in response to anti-AI remarks."},{"title":"AI racing game copy had one track; Rozz says the original took five years","url":"https://superpowerdaily.com/posts/ai-racing-game-copy-had-one-track-rozz-says-the-original-took-five-years","source":"Superpower Daily","snippet":"Breakdown comparing the 20-minute single-track AI prototype with five years of indie game development."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_chatgpt_indie_dev',
    '2026-12-22T12:10:00.000Z',
    '2026-12-22T12:10:00.000Z',
    '2026-12-22T12:10:00.000Z'
  ),
  (
    'tt_20261222_nvidia_jensen_letter',
    '2026-12-22:HK:nvidia-jensen-holiday-letter',
    'HK',
    'nvidia-jensen-holiday-letter',
    'nvidia',
    '英伟达',
    '100+',
    100,
    92,
    '[{"title":"Nvidia CEO Jensen Huang sends holiday letter to employees apologizing and pledging to rebuild trust","url":"https://www.cnbc.com/2026/12/21/nvidia-jensen-huang-holiday-letter-employees-trust.html","source":"CNBC","snippet":"Jensen Huang wrote to Nvidia staff saying I let you down and vowed to work tirelessly to earn back employee trust."},{"title":"Jensen Huang Note to Nvidia Employees","url":"https://www.nytimes.com/2026/12/21/technology/jensen-huang-note-nvidia-employees.html","source":"The New York Times","snippet":"Report on the rare candid holiday memo sent by Nvidia CEO Jensen Huang to employees."},{"title":"Nvidia CEO Jensen Huang Holiday Letter Coverage","url":"https://www.aastocks.com/en/mobile/news.aspx?newsid=NOW.1560645&newstype=71&newssource=AAFN","source":"AASTOCKS","snippet":"Financial news brief covering Jensen Huang''s year-end internal letter to Nvidia employees."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_nvidia_jensen_letter',
    '2026-12-22T12:20:00.000Z',
    '2026-12-22T12:20:00.000Z',
    '2026-12-22T12:20:00.000Z'
  ),
  (
    'tt_20261222_samsung_exynos_2700',
    '2026-12-22:JP:samsung-exynos-2700',
    'JP',
    'samsung-exynos-2700',
    'exynos',
    '移动芯片',
    '100+',
    100,
    90,
    '[{"title":"Samsung Exynos 2700 features and specs announced","url":"https://www.gsmarena.com/samsung_exynos_2700_features_specs-news-76019.php","source":"GSMArena","snippet":"Samsung details the Exynos 2700 flagship mobile chip with up to 19% CPU and 33% GPU performance gains."},{"title":"Samsung announces the chip that will power some Galaxy S27 phones","url":"https://www.theverge.com/gadgets/1060814/samsung-announces-the-chip-thatll-power-some-galaxy-s27-phones","source":"The Verge","snippet":"Overview of Samsung''s Exynos 2700 announcement ahead of the Galaxy S27 lineup."},{"title":"Exynos 2600 vs 2700 specifications compare for Galaxy S27","url":"https://www.sammobile.com/news/exynos-2600-vs-2700-specifications-compare-galaxy-s27/","source":"SamMobile","snippet":"Generation-over-generation specification comparison between Exynos 2600 and Exynos 2700."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_samsung_exynos_2700',
    '2026-12-22T12:30:00.000Z',
    '2026-12-22T12:30:00.000Z',
    '2026-12-22T12:30:00.000Z'
  ),
  (
    'tt_20261222_redmi_note18_promax',
    '2026-12-22:HK:redmi-note-18-pro-max',
    'HK',
    'redmi-note-18-pro-max',
    '手机',
    '数码硬件',
    '100+',
    100,
    88,
    '[{"title":"小米 REDMI Note 18 Pro Max 搭载 13500mAh 超大电池与 7 英寸大屏","url":"https://t.cj.sina.cn/articles/view/1826017320/6cd6d028040020tcd","source":"手机新浪网","snippet":"REDMI Note 18 Pro Max 配备 13500mAh 电池与 7 英寸大屏，国补后起售价 1784.15 元。"},{"title":"REDMI Note 18 Pro Max 长续航新品发布引发热议","url":"https://tech.ifeng.com/c/8z3P7iSK6Du","source":"凤凰网科技","snippet":"解析 REDMI Note 18 Pro Max 的超大电池规格、定价策略与实用场景。"},{"title":"小米 REDMI Note 18 Pro Max 参数与售价详情","url":"https://android.tgbus.com/news/999000392","source":"178游戏网","snippet":"汇总 REDMI Note 18 Pro Max 屏幕、续航与防护特性。"}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_redmi_note18_promax',
    '2026-12-22T12:40:00.000Z',
    '2026-12-22T12:40:00.000Z',
    '2026-12-22T12:40:00.000Z'
  ),
  (
    'tt_20261222_ps_physical_games',
    '2026-12-22:US:playstation-physical-games-backlash',
    'US',
    'playstation-physical-games-backlash',
    'playstation physical games',
    '主机游戏',
    '200+',
    200,
    86,
    '[{"title":"PlayStation tried to make everyone nostalgic about physical games, but it backfired massively","url":"https://www.tomshardware.com/video-games/console-gaming/you-really-must-be-out-of-your-minds-playstation-tried-to-make-everyone-nostalgic-but-it-backfired-massively","source":"Tom''s Hardware","snippet":"PlayStation deleted a holiday nostalgia post about physical discs after widespread player backlash and a viral reply nearing 160K likes."},{"title":"Physical disc sales are surging all over except for gaming","url":"https://kotaku.com/physical-disc-sales-are-surging-all-over-except-for-gaming-2001011422","source":"Kotaku","snippet":"Analysis of why gaming is moving away from physical media while movies and music see renewed disc demand."},{"title":"Sony asks about your best PlayStation physical game memories","url":"https://www.gamesradar.com/games/sony-asks-about-your-best-playstation-physical-game-memories-with-no-concept-of-the-elephant-in-the-room/","source":"GamesRadar+","snippet":"Coverage of the player response to Sony''s deleted PlayStation physical games nostalgia post."}]',
    'Google Trends RSS',
    'published',
    'trend_20261222_ps_physical_games',
    '2026-12-22T12:50:00.000Z',
    '2026-12-22T12:50:00.000Z',
    '2026-12-22T12:50:00.000Z'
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
