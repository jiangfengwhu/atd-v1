import { type APIRequestContext, expect, test } from '@playwright/test';

const TINY_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const CRAWLER_UA =
  'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)';
const SOCIAL_CRAWLER_UA = 'Twitterbot/1.0';

function makeEmail(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 7);
  return `${prefix}-${Date.now()}-${rand}@example.com`;
}

async function loginUser(
  request: APIRequestContext,
  email: string,
  nickname: string,
): Promise<{ id: string; email: string; nickname: string }> {
  const sendRes = await request.post('/api/auth/send-code', {
    data: { email },
  });
  expect(sendRes.status()).toBe(200);
  const sendJson = await sendRes.json();
  expect(sendJson.devCode).toMatch(/^\d{6}$/);

  const verifyRes = await request.post('/api/auth/verify-code', {
    data: { email, code: sendJson.devCode, nickname },
  });
  expect(verifyRes.status()).toBe(200);
  const verifyJson = await verifyRes.json();
  expect(verifyJson.ok).toBe(true);
  return verifyJson.user;
}

function extractJsonLd(html: string): Record<string, unknown> {
  const match = html.match(
    /<script type="application\/ld\+json">([\s\S]*?)<\/script>/,
  );
  expect(match, 'JSON-LD script tag should be present').not.toBeNull();
  if (!match) {
    throw new Error('JSON-LD script tag not found');
  }
  return JSON.parse(match[1]) as Record<string, unknown>;
}

test.describe('Edge SEO HTMLRewriter injection', () => {
  test('injects metadata, JSON-LD, semantic fallback, 404/noindex, and preserves React takeover', async ({
    request,
    page,
  }) => {
    const secretEmail = makeEmail('seo-author');
    const authorNickname = `边缘作者_${Date.now().toString(36).slice(-4)}`;
    const author = await loginUser(request, secretEmail, authorNickname);

    // Upload a valid PNG image for OG/Twitter card verification
    const uploadRes = await request.post('/api/uploads', {
      data: {
        filename: 'seo-cover.png',
        mimeType: 'image/png',
        dataBase64: TINY_PNG_BASE64,
      },
    });
    expect(uploadRes.status()).toBe(201);
    const uploadJson = await uploadRes.json();
    const imageUrl = uploadJson.url as string;
    expect(imageUrl).toMatch(/^\/api\/uploads\//);

    // Update bio and avatar for author profile SEO verification
    const bioText = '专注 Cloudflare Workers 与全栈架构设计。';
    const bioRes = await request.patch('/api/auth/profile', {
      data: { nickname: authorNickname, bio: bioText, avatarUrl: imageUrl },
    });
    expect(bioRes.status()).toBe(200);

    // Create a post containing Chinese text, hashtag, and XSS payload characters
    const chineseTopicTag = `边缘专题_${Date.now().toString(36).slice(-4)}`;
    const xssPayload = `</script><script>window.__SEO_XSS__=1</script>"quotes"`;
    const postContent = `Workers HTMLRewriter 边缘 SEO 实践分享。包含特殊字符 ${xssPayload} 以及更多技术细节 #Cloudflare`;
    const createPostRes = await request.post('/api/posts', {
      data: {
        content: postContent,
        imageUrl,
        tags: ['SEO', chineseTopicTag],
      },
    });
    expect(createPostRes.status()).toBe(201);
    const postJson = await createPostRes.json();
    const postId = postJson.post.id as string;

    // Add a first-page comment to verify semantic comment rendering
    const commentText = '这条评论应该出现在首屏语义化 HTML 和 JSON-LD 中！';
    const commentRes = await request.post(`/api/posts/${postId}/comments`, {
      data: { content: commentText },
    });
    expect(commentRes.status()).toBe(201);

    // 1. Verify home page `/` for both normal browser and search crawler
    const homeBrowserRes = await request.get('/', {
      headers: { 'User-Agent': BROWSER_UA },
    });
    expect(homeBrowserRes.status()).toBe(200);
    expect(homeBrowserRes.headers()['cache-control']).toContain(
      'stale-while-revalidate',
    );
    expect(homeBrowserRes.headers().vary?.toLowerCase()).toContain(
      'user-agent',
    );
    const homeHtml = await homeBrowserRes.text();
    expect(homeHtml).toContain('<title>dev社区</title>');
    expect(homeHtml).toContain('<meta name="description"');
    expect(homeHtml).toContain(
      '<link rel="canonical" href="http://127.0.0.1:8787/" />',
    );
    expect(homeHtml).toContain('<meta property="og:type" content="website" />');
    expect(homeHtml).toContain(
      `<meta property="og:image" content="http://127.0.0.1:8787${imageUrl}" />`,
    );
    expect(homeHtml).toContain(
      `<meta name="twitter:image" content="http://127.0.0.1:8787${imageUrl}" />`,
    );
    expect(homeHtml).toContain(
      '<meta name="twitter:card" content="summary_large_image" />',
    );
    expect(homeHtml).toContain('<div id="root"></div>');
    expect(homeHtml).not.toContain('data-edge-seo="home"');
    expect(homeHtml).not.toContain(secretEmail);
    const homeLd = extractJsonLd(homeHtml);
    expect(homeLd['@type']).toBe('WebSite');
    expect(homeLd.potentialAction).toEqual({
      '@type': 'SearchAction',
      target: 'http://127.0.0.1:8787/?q={search_term_string}',
      'query-input': 'required name=search_term_string',
    });

    // Verify /?q= returns noindex, follow on edge SEO response
    const homeSearchRes = await request.get('/?q=Cloudflare', {
      headers: { 'User-Agent': BROWSER_UA },
    });
    expect(homeSearchRes.status()).toBe(200);
    expect(homeSearchRes.headers()['x-robots-tag']).toBe('noindex, follow');
    const homeSearchHtml = await homeSearchRes.text();
    expect(homeSearchHtml).toContain(
      '<meta name="robots" content="noindex, follow" />',
    );

    const homeCrawlerRes = await request.get('/', {
      headers: { 'User-Agent': CRAWLER_UA },
    });
    expect(homeCrawlerRes.status()).toBe(200);
    expect(homeCrawlerRes.headers().vary?.toLowerCase()).toContain(
      'user-agent',
    );
    const homeCrawlerHtml = await homeCrawlerRes.text();
    expect(homeCrawlerHtml).toContain('<title>dev社区</title>');
    expect(homeCrawlerHtml).toContain('data-edge-seo="home"');
    expect(homeCrawlerHtml).toContain(
      `href="/posts/${encodeURIComponent(postId)}"`,
    );
    expect(homeCrawlerHtml).toContain(
      `href="/topics/${encodeURIComponent(chineseTopicTag)}"`,
    );
    expect(homeCrawlerHtml).not.toContain(secretEmail);
    expect(extractJsonLd(homeCrawlerHtml)['@type']).toBe('WebSite');

    // 2. Verify post detail page `/posts/:id` for browser and social/search crawler
    const postBrowserRes = await request.get(
      `/posts/${encodeURIComponent(postId)}`,
      { headers: { 'User-Agent': BROWSER_UA } },
    );
    expect(postBrowserRes.status()).toBe(200);
    expect(postBrowserRes.headers()['cache-control']).toContain(
      'stale-while-revalidate',
    );
    expect(postBrowserRes.headers().vary?.toLowerCase()).toContain(
      'user-agent',
    );
    const postBrowserHtml = await postBrowserRes.text();
    expect(postBrowserHtml).toContain(
      `<title>Workers HTMLRewriter 边缘 SEO 实践分享 - ${authorNickname} | dev社区</title>`,
    );
    expect(postBrowserHtml).toContain(
      `<link rel="canonical" href="http://127.0.0.1:8787/posts/${encodeURIComponent(postId)}" />`,
    );
    expect(postBrowserHtml).toContain(
      '<meta property="og:type" content="article" />',
    );
    expect(postBrowserHtml).toContain(
      `<meta property="og:image" content="http://127.0.0.1:8787${imageUrl}" />`,
    );
    expect(postBrowserHtml).toContain(
      '<meta name="twitter:card" content="summary_large_image" />',
    );
    expect(postBrowserHtml).toContain('<div id="root"></div>');
    expect(postBrowserHtml).not.toContain('data-edge-seo="post"');
    expect(postBrowserHtml).not.toContain(
      '<script>window.__SEO_XSS__=1</script>',
    );
    expect(postBrowserHtml).not.toContain(secretEmail);
    const postLd = extractJsonLd(postBrowserHtml);
    expect(postLd['@type']).toBe('DiscussionForumPosting');
    expect(postLd.headline).toBe('Workers HTMLRewriter 边缘 SEO 实践分享');

    const postCrawlerRes = await request.get(
      `/posts/${encodeURIComponent(postId)}`,
      { headers: { 'User-Agent': SOCIAL_CRAWLER_UA } },
    );
    expect(postCrawlerRes.status()).toBe(200);
    expect(postCrawlerRes.headers().vary?.toLowerCase()).toContain(
      'user-agent',
    );
    const postHtml = await postCrawlerRes.text();
    expect(postHtml).toContain('data-edge-seo="post"');
    expect(postHtml).toContain(commentText);
    expect(postHtml).toContain('#Cloudflare');
    expect(postHtml).toContain(
      `<a href="/topics/${encodeURIComponent(chineseTopicTag)}">#${chineseTopicTag}</a>`,
    );
    expect(postHtml).not.toContain('<script>window.__SEO_XSS__=1</script>');
    expect(postHtml).not.toContain(secretEmail);
    expect(extractJsonLd(postHtml)['@type']).toBe('DiscussionForumPosting');

    // 3. Verify author profile page `/users/:id`
    const userBrowserRes = await request.get(
      `/users/${encodeURIComponent(author.id)}`,
      { headers: { 'User-Agent': BROWSER_UA } },
    );
    expect(userBrowserRes.status()).toBe(200);
    expect(userBrowserRes.headers()['cache-control']).toContain(
      'stale-while-revalidate',
    );
    expect(userBrowserRes.headers().vary?.toLowerCase()).toContain(
      'user-agent',
    );
    const userBrowserHtml = await userBrowserRes.text();
    expect(userBrowserHtml).toContain(
      `<title>${authorNickname}的主页 - dev社区</title>`,
    );
    expect(userBrowserHtml).toContain(
      `<link rel="canonical" href="http://127.0.0.1:8787/users/${encodeURIComponent(author.id)}" />`,
    );
    expect(userBrowserHtml).toContain(
      '<meta property="og:type" content="profile" />',
    );
    expect(userBrowserHtml).toContain(
      `<meta property="og:image" content="http://127.0.0.1:8787${imageUrl}" />`,
    );
    expect(userBrowserHtml).toContain('<div id="root"></div>');
    expect(userBrowserHtml).not.toContain('data-edge-seo="user"');
    expect(userBrowserHtml).not.toContain(secretEmail);
    const userLd = extractJsonLd(userBrowserHtml);
    expect(userLd['@type']).toBe('ProfilePage');

    const userCrawlerRes = await request.get(
      `/users/${encodeURIComponent(author.id)}`,
      { headers: { 'User-Agent': CRAWLER_UA } },
    );
    expect(userCrawlerRes.status()).toBe(200);
    expect(userCrawlerRes.headers().vary?.toLowerCase()).toContain(
      'user-agent',
    );
    const userHtml = await userCrawlerRes.text();
    expect(userHtml).toContain('data-edge-seo="user"');
    expect(userHtml).toContain(bioText);
    expect(userHtml).toContain(`href="/posts/${encodeURIComponent(postId)}"`);
    expect(userHtml).toContain(
      `<a href="/topics/${encodeURIComponent(chineseTopicTag)}">#${chineseTopicTag}</a>`,
    );
    expect(userHtml).not.toContain(secretEmail);

    // 3b. Verify topic page `/topics/:tag` (Chinese tag) edge SEO & sitemap inclusion
    const encodedTopicTag = encodeURIComponent(chineseTopicTag);
    const topicBrowserRes = await request.get(`/topics/${encodedTopicTag}`, {
      headers: { 'User-Agent': BROWSER_UA },
    });
    expect(topicBrowserRes.status()).toBe(200);
    expect(topicBrowserRes.headers()['cache-control']).toContain(
      'stale-while-revalidate',
    );
    expect(topicBrowserRes.headers().vary?.toLowerCase()).toContain(
      'user-agent',
    );
    const topicBrowserHtml = await topicBrowserRes.text();
    expect(topicBrowserHtml).toContain(
      `<title>#${chineseTopicTag} - dev社区</title>`,
    );
    expect(topicBrowserHtml).toContain(
      `<link rel="canonical" href="http://127.0.0.1:8787/topics/${encodedTopicTag}" />`,
    );
    expect(topicBrowserHtml).toContain(
      '<meta property="og:type" content="website" />',
    );
    expect(topicBrowserHtml).toContain(
      '<meta name="twitter:card" content="summary" />',
    );
    expect(topicBrowserHtml).toContain('<div id="root"></div>');
    expect(topicBrowserHtml).not.toContain('data-edge-seo="topic"');
    expect(topicBrowserHtml).not.toContain(secretEmail);
    const topicLd = extractJsonLd(topicBrowserHtml);
    expect(topicLd['@type']).toBe('CollectionPage');
    expect(topicLd.name).toBe(`#${chineseTopicTag}`);

    const topicCrawlerRes = await request.get(`/topics/${encodedTopicTag}`, {
      headers: { 'User-Agent': CRAWLER_UA },
    });
    expect(topicCrawlerRes.status()).toBe(200);
    expect(topicCrawlerRes.headers().vary?.toLowerCase()).toContain(
      'user-agent',
    );
    const topicHtml = await topicCrawlerRes.text();
    expect(topicHtml).toContain('data-edge-seo="topic"');
    expect(topicHtml).toContain(`href="/posts/${encodeURIComponent(postId)}"`);
    expect(topicHtml).toContain(
      `href="/users/${encodeURIComponent(author.id)}"`,
    );
    expect(topicHtml).not.toContain('<script>window.__SEO_XSS__=1</script>');
    expect(topicHtml).not.toContain(secretEmail);

    // Verify /sitemap.xml returns <sitemapindex> and sharded sitemaps include topic & image post
    const sitemapRes = await request.get('/sitemap.xml');
    expect(sitemapRes.status()).toBe(200);
    const sitemapXml = await sitemapRes.text();
    expect(sitemapXml).toContain('<sitemapindex ');
    expect(sitemapXml).toContain(
      '<loc>http://127.0.0.1:8787/sitemap-static.xml</loc>',
    );
    expect(sitemapXml).toContain(
      '<loc>http://127.0.0.1:8787/sitemap-topics.xml</loc>',
    );
    expect(sitemapXml).toContain(
      '<loc>http://127.0.0.1:8787/sitemap-users-1.xml</loc>',
    );
    expect(sitemapXml).toContain(
      '<loc>http://127.0.0.1:8787/sitemap-posts-1.xml</loc>',
    );

    const topicsSitemapRes = await request.get('/sitemap-topics.xml');
    expect(topicsSitemapRes.status()).toBe(200);
    const topicsSitemapXml = await topicsSitemapRes.text();
    expect(topicsSitemapXml).toContain(
      `<loc>http://127.0.0.1:8787/topics/${encodedTopicTag}</loc>`,
    );

    const postsSitemapRes = await request.get('/sitemap-posts-1.xml');
    expect(postsSitemapRes.status()).toBe(200);
    const postsSitemapXml = await postsSitemapRes.text();
    expect(postsSitemapXml).toContain(
      'xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"',
    );
    expect(postsSitemapXml).toContain(
      `<loc>http://127.0.0.1:8787/posts/${encodeURIComponent(postId)}</loc>`,
    );
    expect(postsSitemapXml).toContain(
      `<image:loc>http://127.0.0.1:8787${imageUrl}</image:loc>`,
    );

    const invalidShardRes = await request.get('/sitemap-posts-abc.xml');
    expect(invalidShardRes.status()).toBe(404);
    expect(invalidShardRes.headers()['cache-control']).toBe('no-store');

    const outOfRangeShardRes = await request.get('/sitemap-posts-9999.xml');
    expect(outOfRangeShardRes.status()).toBe(404);
    expect(outOfRangeShardRes.headers()['cache-control']).toBe('no-store');

    // 4. Verify real HTTP 404 + noindex + Vary for non-existent post, user, and topic
    for (const missingPath of [
      '/posts/non-existent-id-404',
      '/users/non-existent-id-404',
      '/topics/non-existent-topic-404',
    ]) {
      const notFoundBrowserRes = await request.get(missingPath, {
        headers: { 'User-Agent': BROWSER_UA },
      });
      expect(notFoundBrowserRes.status()).toBe(404);
      expect(notFoundBrowserRes.headers()['x-robots-tag']).toContain('noindex');
      expect(notFoundBrowserRes.headers()['cache-control']).toContain(
        'no-store',
      );
      expect(notFoundBrowserRes.headers().vary?.toLowerCase()).toContain(
        'user-agent',
      );
      const notFoundBrowserHtml = await notFoundBrowserRes.text();
      expect(notFoundBrowserHtml).toContain(
        '<meta name="robots" content="noindex, nofollow" />',
      );
      expect(notFoundBrowserHtml).toContain('<div id="root"></div>');
      expect(notFoundBrowserHtml).not.toContain('data-edge-seo="not-found"');

      const notFoundCrawlerRes = await request.get(missingPath, {
        headers: { 'User-Agent': CRAWLER_UA },
      });
      expect(notFoundCrawlerRes.status()).toBe(404);
      expect(notFoundCrawlerRes.headers()['x-robots-tag']).toContain('noindex');
      expect(notFoundCrawlerRes.headers().vary?.toLowerCase()).toContain(
        'user-agent',
      );
      const notFoundHtml = await notFoundCrawlerRes.text();
      expect(notFoundHtml).toContain(
        '<meta name="robots" content="noindex, nofollow" />',
      );
      expect(notFoundHtml).toContain('data-edge-seo="not-found"');
    }

    // 5. Verify private/admin routes get noindex, no-store, Vary, and no #root fallback for browsers
    for (const privatePath of [
      '/admin',
      '/bookmarks',
      '/notifications',
      '/messages',
      '/profile',
    ]) {
      const privRes = await request.get(privatePath, {
        headers: { 'User-Agent': BROWSER_UA },
      });
      expect(privRes.status()).toBe(200);
      expect(privRes.headers()['x-robots-tag']).toContain('noindex');
      expect(privRes.headers()['cache-control']).toContain('no-store');
      expect(privRes.headers().vary?.toLowerCase()).toContain('user-agent');
      const privHtml = await privRes.text();
      expect(privHtml).toContain(
        '<meta name="robots" content="noindex, nofollow" />',
      );
      expect(privHtml).toContain('<div id="root"></div>');
      expect(privHtml).not.toContain('data-edge-seo="private"');
      expect(privHtml).not.toContain(secretEmail);
    }

    // 6. Verify static assets continue to be served directly by Assets
    const jsAssetMatch = homeHtml.match(/src="(\/assets\/[^"]+\.js)"/);
    expect(jsAssetMatch).not.toBeNull();
    if (!jsAssetMatch) {
      throw new Error('JS asset path not found in home HTML');
    }
    const jsAssetRes = await request.get(jsAssetMatch[1]);
    expect(jsAssetRes.status()).toBe(200);
    expect(jsAssetRes.headers()['content-type']).toContain('javascript');

    // Verify Google Search Console ownership verification file is served verbatim without redirect
    const gscRes = await request.get('/googled7a1630d9561df79.html', {
      maxRedirects: 0,
    });
    expect(gscRes.status()).toBe(200);
    expect(gscRes.headers()['x-robots-tag']).toBeUndefined();
    const gscBody = await gscRes.text();
    expect(gscBody).toBe(
      'google-site-verification: googled7a1630d9561df79.html',
    );
    expect(gscBody).not.toContain('<!doctype html>');

    // 7. Verify browser React takeover, zero console/page errors, XSS safety, and dynamic title updates
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });
    page.on('pageerror', (err) => {
      pageErrors.push(err.message);
    });

    await page.goto(`/posts/${encodeURIComponent(postId)}`, {
      waitUntil: 'networkidle',
    });
    const xssExecuted = await page.evaluate(
      () => (window as unknown as { __SEO_XSS__?: number }).__SEO_XSS__,
    );
    expect(xssExecuted).toBeUndefined();
    await expect(page).toHaveTitle(
      `Workers HTMLRewriter 边缘 SEO 实践分享 - ${authorNickname} | dev社区`,
    );
    await expect(page.getByText(commentText)).toBeVisible();
    await page.screenshot({
      path: '/tmp/edge-seo-post-detail.png',
      fullPage: false,
    });

    // Return from post detail page -> returns to `/` and updates title to siteName
    await page
      .getByTestId('post-detail-view')
      .getByRole('button', { name: '返回' })
      .click();
    await expect(page).toHaveURL('http://127.0.0.1:8787/');
    await expect(page).toHaveTitle('dev社区');
    await page.screenshot({
      path: '/tmp/edge-seo-home.png',
      fullPage: false,
    });

    // Navigate directly to author profile -> updates title to author's profile
    await page.goto(`/users/${encodeURIComponent(author.id)}`, {
      waitUntil: 'networkidle',
    });
    await expect(page).toHaveTitle(`${authorNickname}的主页 - dev社区`);
    await expect(page.getByText(bioText)).toBeVisible();
    await page.screenshot({
      path: '/tmp/edge-seo-user-profile.png',
      fullPage: false,
    });

    // Navigate directly to topic page -> React takeover works cleanly with zero errors
    await page.goto(`/topics/${encodedTopicTag}`, {
      waitUntil: 'networkidle',
    });
    await expect(page).toHaveTitle(new RegExp(`#${chineseTopicTag}`));
    await expect(
      page.getByText('Workers HTMLRewriter 边缘 SEO 实践分享'),
    ).toBeVisible();
    await page.screenshot({
      path: '/tmp/edge-seo-topic.png',
      fullPage: false,
    });

    // Navigate directly to /?q=... -> SearchAction target initializes search input & results
    await page.goto('/?q=HTMLRewriter', {
      waitUntil: 'networkidle',
    });
    await expect(
      page.getByPlaceholder(/搜索/).filter({ visible: true }).first(),
    ).toHaveValue('HTMLRewriter');
    await expect(
      page.getByText('Workers HTMLRewriter 边缘 SEO 实践分享').first(),
    ).toBeVisible();
    await page.screenshot({
      path: '/tmp/edge-seo-home-search.png',
      fullPage: false,
    });

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('renders distinct edge SEO content, canonical, and prev/next tags for /?sort=hot and /?page=2', async ({
    request,
  }) => {
    test.setTimeout(90_000);
    const suffix = Date.now().toString(36).slice(-5);
    const author = await loginUser(
      request,
      makeEmail('seo-pag'),
      `分页作者_${suffix}`,
    );

    // Create 14 posts so page 1 has 12 and page 2 has at least 2 distinct posts
    const createdIds: string[] = [];
    for (let i = 1; i <= 14; i += 1) {
      const marker = `边缘分页动态_${suffix}_idx_${String(i).padStart(2, '0')}`;
      const res = await request.post('/api/posts', {
        data: { content: `${marker} 用于验证边缘端排序与分页渲染` },
      });
      expect(res.status()).toBe(201);
      const json = await res.json();
      createdIds.push(json.post.id as string);
    }

    // Boost the oldest created post with likes & comments so it ranks at top of /?sort=hot
    const oldestPostId = createdIds[0];
    const likeRes = await request.post(`/api/posts/${oldestPostId}/like`);
    expect(likeRes.status()).toBe(200);
    for (let c = 1; c <= 3; c += 1) {
      const commentRes = await request.post(
        `/api/posts/${oldestPostId}/comments`,
        { data: { content: `热帖互动评论 ${c} by ${author.nickname}` } },
      );
      expect(commentRes.status()).toBe(201);
    }

    // 1. Page 1 latest `/` should include newest post (idx_14) and rel="next" to /?page=2 for crawler
    const page1Res = await request.get('/', {
      headers: { 'User-Agent': CRAWLER_UA },
    });
    expect(page1Res.status()).toBe(200);
    expect(page1Res.headers().vary?.toLowerCase()).toContain('user-agent');
    const page1Html = await page1Res.text();
    expect(page1Html).toContain(
      '<link rel="canonical" href="http://127.0.0.1:8787/" />',
    );
    expect(page1Html).toContain(
      '<link rel="next" href="http://127.0.0.1:8787/?page=2" />',
    );
    expect(page1Html).not.toContain('<link rel="prev"');
    expect(page1Html).toContain('<a href="/?sort=hot">最热</a>');
    expect(page1Html).toContain('<nav aria-label="分页导航"');
    expect(page1Html).toContain(`边缘分页动态_${suffix}_idx_14`);

    // 2. Page 2 latest `/?page=2` should have distinct posts (not idx_14), rel="prev" to `/`
    const page2Res = await request.get('/?page=2', {
      headers: { 'User-Agent': CRAWLER_UA },
    });
    expect(page2Res.status()).toBe(200);
    expect(page2Res.headers().vary?.toLowerCase()).toContain('user-agent');
    const page2Html = await page2Res.text();
    expect(page2Html).toContain('<title>第 2 页 - dev社区</title>');
    expect(page2Html).toContain(
      '<link rel="canonical" href="http://127.0.0.1:8787/?page=2" />',
    );
    expect(page2Html).toContain(
      '<link rel="prev" href="http://127.0.0.1:8787/" />',
    );
    expect(page2Html).not.toContain(`边缘分页动态_${suffix}_idx_14`);
    expect(page2Html).toContain(`边缘分页动态_${suffix}_idx_02`);

    // Normal browser on `/?page=2` still gets canonical/prev/title and Vary: User-Agent, with empty #root
    const page2BrowserRes = await request.get('/?page=2', {
      headers: { 'User-Agent': BROWSER_UA },
    });
    expect(page2BrowserRes.status()).toBe(200);
    expect(page2BrowserRes.headers().vary?.toLowerCase()).toContain(
      'user-agent',
    );
    const page2BrowserHtml = await page2BrowserRes.text();
    expect(page2BrowserHtml).toContain('<title>第 2 页 - dev社区</title>');
    expect(page2BrowserHtml).toContain(
      '<link rel="canonical" href="http://127.0.0.1:8787/?page=2" />',
    );
    expect(page2BrowserHtml).toContain(
      '<link rel="prev" href="http://127.0.0.1:8787/" />',
    );
    expect(page2BrowserHtml).toContain('<div id="root"></div>');
    expect(page2BrowserHtml).not.toContain('<nav aria-label="分页导航"');

    // 3. Hot sort `/?sort=hot` should surface the liked/commented oldest post on page 1 for crawler
    const hotRes = await request.get('/?sort=hot', {
      headers: { 'User-Agent': CRAWLER_UA },
    });
    expect(hotRes.status()).toBe(200);
    expect(hotRes.headers().vary?.toLowerCase()).toContain('user-agent');
    const hotHtml = await hotRes.text();
    expect(hotHtml).toContain('<title>最热动态 - dev社区</title>');
    expect(hotHtml).toContain(
      '<link rel="canonical" href="http://127.0.0.1:8787/?sort=hot" />',
    );
    expect(hotHtml).toContain(
      '<link rel="next" href="http://127.0.0.1:8787/?sort=hot&amp;page=2" />',
    );
    expect(hotHtml).toContain(
      '<a href="/?sort=hot" aria-current="page">最热</a>',
    );
    expect(hotHtml).toContain(`边缘分页动态_${suffix}_idx_01`);

    // 4. Out-of-range page `/?page=999` returns noindex, follow and empty post list for crawler
    const outOfRangeRes = await request.get('/?page=999', {
      headers: { 'User-Agent': CRAWLER_UA },
    });
    expect(outOfRangeRes.status()).toBe(200);
    expect(outOfRangeRes.headers()['x-robots-tag']).toBe('noindex, follow');
    expect(outOfRangeRes.headers().vary?.toLowerCase()).toContain('user-agent');
    const outOfRangeHtml = await outOfRangeRes.text();
    expect(outOfRangeHtml).toContain(
      '<meta name="robots" content="noindex, follow" />',
    );
    expect(outOfRangeHtml).toContain('<title>第 999 页 - dev社区</title>');
    expect(outOfRangeHtml).toContain('当前页码超出范围');
    expect(outOfRangeHtml).toContain('<a href="/">返回首页</a>');

    // Normal browser on `/?page=999` also gets noindex, follow and Vary: User-Agent, with empty #root
    const outOfRangeBrowserRes = await request.get('/?page=999', {
      headers: { 'User-Agent': BROWSER_UA },
    });
    expect(outOfRangeBrowserRes.status()).toBe(200);
    expect(outOfRangeBrowserRes.headers()['x-robots-tag']).toBe(
      'noindex, follow',
    );
    expect(outOfRangeBrowserRes.headers().vary?.toLowerCase()).toContain(
      'user-agent',
    );
    const outOfRangeBrowserHtml = await outOfRangeBrowserRes.text();
    expect(outOfRangeBrowserHtml).toContain(
      '<meta name="robots" content="noindex, follow" />',
    );
    expect(outOfRangeBrowserHtml).toContain('<div id="root"></div>');
    expect(outOfRangeBrowserHtml).not.toContain('当前页码超出范围');
  });
});
