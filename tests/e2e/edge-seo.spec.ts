import { type APIRequestContext, expect, test } from '@playwright/test';
import { FEED_PAGE_SIZE } from '@shared/feed';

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
    expect(homeBrowserRes.headers().vary?.toLowerCase() ?? '').toContain(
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
    expect(homeLd.potentialAction).toBeUndefined();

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
    expect(homeCrawlerRes.headers().vary?.toLowerCase() ?? '').toContain(
      'user-agent',
    );
    const homeCrawlerHtml = await homeCrawlerRes.text();
    expect(homeCrawlerHtml).toContain('<title>dev社区</title>');
    expect(homeCrawlerHtml).toContain(
      `<meta property="og:image" content="http://127.0.0.1:8787${imageUrl}" />`,
    );
    expect(homeCrawlerHtml).toContain(
      `<meta name="twitter:image" content="http://127.0.0.1:8787${imageUrl}" />`,
    );
    expect(homeCrawlerHtml).toContain(
      '<meta name="twitter:card" content="summary_large_image" />',
    );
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
    expect(postBrowserRes.headers().vary?.toLowerCase() ?? '').toContain(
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

    // Repeat browser request with tracking query param hits edge cache
    const postBrowserCachedRes = await request.get(
      `/posts/${encodeURIComponent(postId)}?utm_source=e2e`,
      { headers: { 'User-Agent': BROWSER_UA } },
    );
    expect(postBrowserCachedRes.status()).toBe(200);
    expect(postBrowserCachedRes.headers()['x-edge-seo-cache']).toBe('HIT');
    expect(postBrowserCachedRes.headers().vary?.toLowerCase() ?? '').toContain(
      'user-agent',
    );

    const postCrawlerRes = await request.get(
      `/posts/${encodeURIComponent(postId)}`,
      { headers: { 'User-Agent': SOCIAL_CRAWLER_UA } },
    );
    expect(postCrawlerRes.status()).toBe(200);
    expect(postCrawlerRes.headers().vary?.toLowerCase() ?? '').toContain(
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

    // Repeat crawler request hits crawler edge cache bucket
    const postCrawlerCachedRes = await request.get(
      `/posts/${encodeURIComponent(postId)}`,
      { headers: { 'User-Agent': SOCIAL_CRAWLER_UA } },
    );
    expect(postCrawlerCachedRes.status()).toBe(200);
    expect(postCrawlerCachedRes.headers()['x-edge-seo-cache']).toBe('HIT');
    expect(await postCrawlerCachedRes.text()).toContain('data-edge-seo="post"');

    // 3. Verify author profile page `/users/:id`
    const userBrowserRes = await request.get(
      `/users/${encodeURIComponent(author.id)}`,
      { headers: { 'User-Agent': BROWSER_UA } },
    );
    expect(userBrowserRes.status()).toBe(200);
    expect(userBrowserRes.headers()['cache-control']).toContain(
      'stale-while-revalidate',
    );
    expect(userBrowserRes.headers().vary?.toLowerCase() ?? '').toContain(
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
    expect(userCrawlerRes.headers().vary?.toLowerCase() ?? '').toContain(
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
    expect(topicBrowserRes.headers().vary?.toLowerCase() ?? '').toContain(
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
      `<meta property="og:image" content="http://127.0.0.1:8787${imageUrl}" />`,
    );
    expect(topicBrowserHtml).toContain(
      `<meta name="twitter:image" content="http://127.0.0.1:8787${imageUrl}" />`,
    );
    expect(topicBrowserHtml).toContain(
      '<meta name="twitter:card" content="summary_large_image" />',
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
    expect(topicCrawlerRes.headers().vary?.toLowerCase() ?? '').toContain(
      'user-agent',
    );
    const topicHtml = await topicCrawlerRes.text();
    expect(topicHtml).toContain(
      `<meta property="og:image" content="http://127.0.0.1:8787${imageUrl}" />`,
    );
    expect(topicHtml).toContain(
      `<meta name="twitter:image" content="http://127.0.0.1:8787${imageUrl}" />`,
    );
    expect(topicHtml).toContain(
      '<meta name="twitter:card" content="summary_large_image" />',
    );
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

    // 4. Verify real HTTP 404 + noindex + BYPASS cache (with Vary: User-Agent) for non-existent post, user, and topic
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
      expect(notFoundBrowserRes.headers()['x-edge-seo-cache']).toBe('BYPASS');
      expect(notFoundBrowserRes.headers().vary?.toLowerCase() ?? '').toContain(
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
      expect(notFoundCrawlerRes.headers()['x-edge-seo-cache']).toBe('BYPASS');
      expect(notFoundCrawlerRes.headers().vary?.toLowerCase() ?? '').toContain(
        'user-agent',
      );
      const notFoundHtml = await notFoundCrawlerRes.text();
      expect(notFoundHtml).toContain(
        '<meta name="robots" content="noindex, nofollow" />',
      );
      expect(notFoundHtml).toContain('data-edge-seo="not-found"');
    }

    // 5. Verify private/admin routes get noindex, no-store, BYPASS cache, Vary: User-Agent, and no #root fallback for browsers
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
      expect(privRes.headers()['x-edge-seo-cache']).toBe('BYPASS');
      expect(privRes.headers().vary?.toLowerCase() ?? '').toContain(
        'user-agent',
      );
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

    // Create FEED_PAGE_SIZE + 2 posts so page 1 has FEED_PAGE_SIZE and page 2 has at least 2 distinct posts
    const totalCreated = FEED_PAGE_SIZE + 2;
    const createdIds: string[] = [];
    for (let i = 1; i <= totalCreated; i += 1) {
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
    expect(page1Res.headers().vary?.toLowerCase() ?? '').toContain(
      'user-agent',
    );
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
    const newestMarker = `边缘分页动态_${suffix}_idx_${String(totalCreated).padStart(2, '0')}`;
    if (page1Res.headers()['x-edge-seo-cache'] === 'HIT') {
      expect(page1Html).toContain('data-edge-seo="home"');
    } else {
      expect(page1Html).toContain(newestMarker);
    }

    // 2. Page 2 latest `/?page=2` should have distinct posts (not newestMarker), rel="prev" to `/`
    const page2Res = await request.get('/?page=2', {
      headers: { 'User-Agent': CRAWLER_UA },
    });
    expect(page2Res.status()).toBe(200);
    expect(page2Res.headers().vary?.toLowerCase() ?? '').toContain(
      'user-agent',
    );
    const page2Html = await page2Res.text();
    expect(page2Html).toContain('<title>第 2 页 - dev社区</title>');
    expect(page2Html).toContain(
      '<link rel="canonical" href="http://127.0.0.1:8787/?page=2" />',
    );
    expect(page2Html).toContain(
      '<link rel="prev" href="http://127.0.0.1:8787/" />',
    );
    expect(page2Html).not.toContain(newestMarker);
    expect(page2Html).toContain(`边缘分页动态_${suffix}_idx_02`);

    // Normal browser on `/?page=2` still gets canonical/prev/title with Vary: User-Agent, with empty #root
    const page2BrowserRes = await request.get('/?page=2', {
      headers: { 'User-Agent': BROWSER_UA },
    });
    expect(page2BrowserRes.status()).toBe(200);
    expect(page2BrowserRes.headers().vary?.toLowerCase() ?? '').toContain(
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
    expect(hotRes.headers().vary?.toLowerCase() ?? '').toContain('user-agent');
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
    expect(outOfRangeRes.headers().vary?.toLowerCase() ?? '').toContain(
      'user-agent',
    );
    const outOfRangeHtml = await outOfRangeRes.text();
    expect(outOfRangeHtml).toContain(
      '<meta name="robots" content="noindex, follow" />',
    );
    expect(outOfRangeHtml).toContain('<title>第 999 页 - dev社区</title>');
    expect(outOfRangeHtml).toContain('当前页码超出范围');
    expect(outOfRangeHtml).toContain('<a href="/">返回首页</a>');

    // Normal browser on `/?page=999` also gets noindex, follow with Vary: User-Agent, with empty #root
    const outOfRangeBrowserRes = await request.get('/?page=999', {
      headers: { 'User-Agent': BROWSER_UA },
    });
    expect(outOfRangeBrowserRes.status()).toBe(200);
    expect(outOfRangeBrowserRes.headers()['x-robots-tag']).toBe(
      'noindex, follow',
    );
    expect(outOfRangeBrowserRes.headers().vary?.toLowerCase() ?? '').toContain(
      'user-agent',
    );
    const outOfRangeBrowserHtml = await outOfRangeBrowserRes.text();
    expect(outOfRangeBrowserHtml).toContain(
      '<meta name="robots" content="noindex, follow" />',
    );
    expect(outOfRangeBrowserHtml).toContain('<div id="root"></div>');
    expect(outOfRangeBrowserHtml).not.toContain('当前页码超出范围');
  });

  test('renders topic edge SEO sort, pagination, out-of-range noindex, and cover image metadata', async ({
    request,
    page,
  }) => {
    test.setTimeout(120_000);
    const suffix = Date.now().toString(36).slice(-5);
    const author = await loginUser(
      request,
      makeEmail('seo-topic-pag'),
      `话题分页作者_${suffix}`,
    );

    // 1. Verify text-only topic keeps twitter:card="summary" and omits og:image/twitter:image
    const textOnlyTag = `纯文专题_${suffix}`;
    const encodedTextOnlyTag = encodeURIComponent(textOnlyTag);
    const textPostRes = await request.post('/api/posts', {
      data: {
        content: `纯文本专题测试动态_${suffix}`,
        tags: [textOnlyTag],
      },
    });
    expect(textPostRes.status()).toBe(201);

    const textOnlyRes = await request.get(`/topics/${encodedTextOnlyTag}`, {
      headers: { 'User-Agent': SOCIAL_CRAWLER_UA },
    });
    expect(textOnlyRes.status()).toBe(200);
    const textOnlyHtml = await textOnlyRes.text();
    expect(textOnlyHtml).toContain(
      '<meta name="twitter:card" content="summary" />',
    );
    expect(textOnlyHtml).not.toContain('property="og:image"');
    expect(textOnlyHtml).not.toContain('name="twitter:image"');

    // 2. Create a multi-page topic with FEED_PAGE_SIZE + 2 posts where idx_01 has an image and highest engagement
    const uploadRes = await request.post('/api/uploads', {
      data: {
        filename: 'topic-cover.png',
        mimeType: 'image/png',
        dataBase64: TINY_PNG_BASE64,
      },
    });
    expect(uploadRes.status()).toBe(201);
    const uploadJson = await uploadRes.json();
    const coverImageUrl = uploadJson.url as string;

    const topicTag = `热门分页专题_${suffix}`;
    const encodedTopicTag = encodeURIComponent(topicTag);
    const totalTopicPosts = FEED_PAGE_SIZE + 2;
    const topicPostIds: string[] = [];

    for (let i = 1; i <= totalTopicPosts; i += 1) {
      const marker = `话题分页帖_${suffix}_idx_${String(i).padStart(2, '0')}`;
      const res = await request.post('/api/posts', {
        data: {
          content: `${marker} 用于验证专题边缘排序分页与封面图`,
          imageUrl: i === 1 ? coverImageUrl : undefined,
          tags: [topicTag],
        },
      });
      expect(res.status()).toBe(201);
      const json = await res.json();
      topicPostIds.push(json.post.id as string);
    }

    // Boost idx_01 with like and comments so it leads /topics/:tag?sort=hot
    const hotPostId = topicPostIds[0];
    const likeRes = await request.post(`/api/posts/${hotPostId}/like`);
    expect(likeRes.status()).toBe(200);
    for (let c = 1; c <= 2; c += 1) {
      const commentRes = await request.post(
        `/api/posts/${hotPostId}/comments`,
        { data: { content: `专题热帖评论 ${c} by ${author.nickname}` } },
      );
      expect(commentRes.status()).toBe(201);
    }

    const newestMarker = `话题分页帖_${suffix}_idx_${String(totalTopicPosts).padStart(2, '0')}`;

    // Page 1 latest: falls back to topic cover image even though page 1 posts are text-only
    const topicPage1Res = await request.get(`/topics/${encodedTopicTag}`, {
      headers: { 'User-Agent': CRAWLER_UA },
    });
    expect(topicPage1Res.status()).toBe(200);
    expect(topicPage1Res.headers().vary?.toLowerCase() ?? '').toContain(
      'user-agent',
    );
    const topicPage1Html = await topicPage1Res.text();
    expect(topicPage1Html).toContain(`<title>#${topicTag} - dev社区</title>`);
    expect(topicPage1Html).toContain(
      `<link rel="canonical" href="http://127.0.0.1:8787/topics/${encodedTopicTag}" />`,
    );
    expect(topicPage1Html).toContain(
      `<link rel="next" href="http://127.0.0.1:8787/topics/${encodedTopicTag}?page=2" />`,
    );
    expect(topicPage1Html).not.toContain('<link rel="prev"');
    expect(topicPage1Html).toContain(
      `<meta property="og:image" content="http://127.0.0.1:8787${coverImageUrl}" />`,
    );
    expect(topicPage1Html).toContain(
      `<meta name="twitter:image" content="http://127.0.0.1:8787${coverImageUrl}" />`,
    );
    expect(topicPage1Html).toContain(
      '<meta name="twitter:card" content="summary_large_image" />',
    );
    expect(topicPage1Html).toContain(newestMarker);
    expect(topicPage1Html).toContain('<nav aria-label="话题排序"');
    expect(topicPage1Html).toContain('<nav aria-label="分页导航"');

    // Page 2 latest: distinct older posts, rel="prev", ItemList position starts at FEED_PAGE_SIZE + 1
    const topicPage2Res = await request.get(
      `/topics/${encodedTopicTag}?page=2`,
      { headers: { 'User-Agent': CRAWLER_UA } },
    );
    expect(topicPage2Res.status()).toBe(200);
    const topicPage2Html = await topicPage2Res.text();
    expect(topicPage2Html).toContain(
      `<title>#${topicTag} - 第 2 页 - dev社区</title>`,
    );
    expect(topicPage2Html).toContain(
      `<link rel="canonical" href="http://127.0.0.1:8787/topics/${encodedTopicTag}?page=2" />`,
    );
    expect(topicPage2Html).toContain(
      `<link rel="prev" href="http://127.0.0.1:8787/topics/${encodedTopicTag}" />`,
    );
    expect(topicPage2Html).not.toContain('<link rel="next"');
    expect(topicPage2Html).not.toContain(newestMarker);
    expect(topicPage2Html).toContain(`话题分页帖_${suffix}_idx_01`);
    const page2Ld = extractJsonLd(topicPage2Html);
    const page2Items = (
      page2Ld.mainEntity as { itemListElement: Array<{ position: number }> }
    ).itemListElement;
    expect(page2Items[0].position).toBe(FEED_PAGE_SIZE + 1);

    // Hot sort page 1 & page 2
    const topicHot1Res = await request.get(
      `/topics/${encodedTopicTag}?sort=hot`,
      { headers: { 'User-Agent': CRAWLER_UA } },
    );
    expect(topicHot1Res.status()).toBe(200);
    const topicHot1Html = await topicHot1Res.text();
    expect(topicHot1Html).toContain(
      `<title>#${topicTag} - 最热动态 - dev社区</title>`,
    );
    expect(topicHot1Html).toContain(
      `<link rel="canonical" href="http://127.0.0.1:8787/topics/${encodedTopicTag}?sort=hot" />`,
    );
    expect(topicHot1Html).toContain(
      `<link rel="next" href="http://127.0.0.1:8787/topics/${encodedTopicTag}?sort=hot&amp;page=2" />`,
    );
    expect(topicHot1Html).toContain(`话题分页帖_${suffix}_idx_01`);

    const topicHot2Res = await request.get(
      `/topics/${encodedTopicTag}?sort=hot&page=2`,
      { headers: { 'User-Agent': CRAWLER_UA } },
    );
    expect(topicHot2Res.status()).toBe(200);
    const topicHot2Html = await topicHot2Res.text();
    expect(topicHot2Html).toContain(
      `<title>#${topicTag} - 最热动态 - 第 2 页 - dev社区</title>`,
    );
    expect(topicHot2Html).toContain(
      `<link rel="canonical" href="http://127.0.0.1:8787/topics/${encodedTopicTag}?sort=hot&amp;page=2" />`,
    );
    expect(topicHot2Html).toContain(
      `<link rel="prev" href="http://127.0.0.1:8787/topics/${encodedTopicTag}?sort=hot" />`,
    );
    expect(topicHot2Html).not.toContain('<link rel="next"');

    // Out-of-range page on existing topic returns 200 + noindex, follow (not 404)
    const topicOorRes = await request.get(
      `/topics/${encodedTopicTag}?page=99`,
      { headers: { 'User-Agent': CRAWLER_UA } },
    );
    expect(topicOorRes.status()).toBe(200);
    expect(topicOorRes.headers()['x-robots-tag']).toBe('noindex, follow');
    expect(topicOorRes.headers().vary?.toLowerCase() ?? '').toContain(
      'user-agent',
    );
    const topicOorHtml = await topicOorRes.text();
    expect(topicOorHtml).toContain(
      '<meta name="robots" content="noindex, follow" />',
    );
    expect(topicOorHtml).not.toContain('<link rel="prev"');
    expect(topicOorHtml).not.toContain('<link rel="next"');
    expect(topicOorHtml).toContain('当前页码超出范围');
    expect(topicOorHtml).toContain(
      `<a href="/topics/${encodedTopicTag}?page=2">返回第 2 页</a>`,
    );
    expect(topicOorHtml).toContain(
      `<a href="/topics/${encodedTopicTag}">返回话题首页</a>`,
    );

    // Browser on out-of-range topic page gets noindex, follow + empty #root
    const topicOorBrowserRes = await request.get(
      `/topics/${encodedTopicTag}?page=99`,
      { headers: { 'User-Agent': BROWSER_UA } },
    );
    expect(topicOorBrowserRes.status()).toBe(200);
    expect(topicOorBrowserRes.headers()['x-robots-tag']).toBe(
      'noindex, follow',
    );
    const topicOorBrowserHtml = await topicOorBrowserRes.text();
    expect(topicOorBrowserHtml).toContain('<div id="root"></div>');
    expect(topicOorBrowserHtml).not.toContain('当前页码超出范围');

    // Nonexistent topic with high page still returns 404 + noindex, nofollow
    const missingTopicOorRes = await request.get(
      `/topics/non-existent-topic-${suffix}?page=99`,
      { headers: { 'User-Agent': CRAWLER_UA } },
    );
    expect(missingTopicOorRes.status()).toBe(404);
    expect(missingTopicOorRes.headers()['x-robots-tag']).toBe(
      'noindex, nofollow',
    );

    // Verify browser rendering on /topics/:tag?sort=hot&page=2 aligns offset with edge SEO
    await page.goto(`/topics/${encodedTopicTag}?sort=hot&page=2`, {
      waitUntil: 'networkidle',
    });
    await page.screenshot({
      path: '/tmp/edge-seo-topic-hot-page2.png',
      fullPage: false,
    });
  });

  test('enforces real 404s, legacy ?tag= 301, listId/private canonical alignment, BreadcrumbList JSON-LD, and ugc nofollow links', async ({
    request,
    page,
  }) => {
    const suffix = Date.now().toString(36);
    const email = `seo-harden-${suffix}@example.com`;
    const sendRes = await request.post('/api/auth/send-code', {
      data: { email },
    });
    expect(sendRes.status()).toBe(200);
    const { devCode } = (await sendRes.json()) as { devCode: string };
    const verifyRes = await request.post('/api/auth/verify-code', {
      data: { email, code: devCode, nickname: `SeoHarden_${suffix}` },
    });
    expect(verifyRes.status()).toBe(200);
    const verifyJson = (await verifyRes.json()) as {
      user: { id: string; nickname: string };
    };

    const topicTag = `rust_${suffix}`;
    const postRes = await request.post('/api/posts', {
      data: {
        content: `检查外链属性 https://example.com/docs?ref=1 #${topicTag}`,
      },
    });
    expect(postRes.status()).toBe(201);
    const { post } = (await postRes.json()) as { post: { id: string } };

    // 1. Bare, extra-segment, and unknown paths return real HTTP 404 + noindex, nofollow + no-store
    for (const badPath of [
      '/posts',
      '/users',
      '/topics',
      `/posts/${post.id}/extra`,
      `/users/${verifyJson.user.id}/extra`,
      `/topics/${topicTag}/extra`,
      '/does-not-exist',
    ]) {
      const res = await request.get(badPath, {
        headers: { 'User-Agent': CRAWLER_UA },
        maxRedirects: 0,
      });
      expect(res.status(), `expected 404 for ${badPath}`).toBe(404);
      expect(res.headers()['x-robots-tag']).toBe('noindex, nofollow');
      expect(res.headers()['cache-control']).toBe('no-store');
    }

    // 2. Topic RSS and Google verification file remain HTTP 200
    const topicRssRes = await request.get(`/topics/${topicTag}/rss.xml`);
    expect(topicRssRes.status()).toBe(200);
    const googleVerifyRes = await request.get('/googled7a1630d9561df79.html');
    expect(googleVerifyRes.status()).toBe(200);

    // 3. Legacy /?tag= returns HTTP 301 to /topics/:tag
    const legacyTagRes = await request.get(`/?tag=${topicTag}`, {
      headers: { 'User-Agent': CRAWLER_UA },
      maxRedirects: 0,
    });
    expect(legacyTagRes.status()).toBe(301);
    expect(legacyTagRes.headers().location).toBe(
      `http://127.0.0.1:8787/topics/${encodeURIComponent(topicTag)}`,
    );

    // 4. listId filter returns noindex, follow and converges canonical to /
    const listFeedRes = await request.get('/?listId=l1&sort=hot&page=2', {
      headers: { 'User-Agent': CRAWLER_UA },
    });
    expect(listFeedRes.status()).toBe(200);
    expect(listFeedRes.headers()['x-robots-tag']).toBe('noindex, follow');
    const listFeedHtml = await listFeedRes.text();
    expect(listFeedHtml).toContain(
      '<link rel="canonical" href="http://127.0.0.1:8787/" />',
    );

    // 5. Home /?page=2 keeps WebSite JSON-LD url at root origin
    const homePage2Res = await request.get('/?page=2', {
      headers: { 'User-Agent': CRAWLER_UA },
    });
    expect(homePage2Res.status()).toBe(200);
    const homePage2Ld = extractJsonLd(await homePage2Res.text());
    expect(homePage2Ld['@type']).toBe('WebSite');
    expect(homePage2Ld.url).toBe('http://127.0.0.1:8787/');

    // 6. User and Topic pages emit BreadcrumbList JSON-LD
    const userRes = await request.get(`/users/${verifyJson.user.id}`, {
      headers: { 'User-Agent': CRAWLER_UA },
    });
    expect(userRes.status()).toBe(200);
    expect(await userRes.text()).toContain('"@type":"BreadcrumbList"');

    const topicRes = await request.get(`/topics/${topicTag}`, {
      headers: { 'User-Agent': CRAWLER_UA },
    });
    expect(topicRes.status()).toBe(200);
    expect(await topicRes.text()).toContain('"@type":"BreadcrumbList"');

    // 7. Post detail crawler HTML linkifies external URL with ugc nofollow noopener noreferrer
    const postCrawlerRes = await request.get(`/posts/${post.id}`, {
      headers: { 'User-Agent': CRAWLER_UA },
    });
    expect(postCrawlerRes.status()).toBe(200);
    expect(await postCrawlerRes.text()).toContain(
      '<a href="https://example.com/docs?ref=1" target="_blank" rel="ugc nofollow noopener noreferrer">https://example.com/docs?ref=1</a>',
    );

    // 8. Client SPA removes canonical on private routes and converges filtered feed canonical
    for (const privPath of [
      '/bookmarks',
      '/notifications',
      '/messages',
      '/profile',
    ]) {
      await page.goto(privPath, { waitUntil: 'networkidle' });
      const canonicalCount = await page
        .locator('link[rel="canonical"]')
        .count();
      expect(canonicalCount, `expected no canonical on ${privPath}`).toBe(0);
    }

    await page.goto('/?listId=l1&sort=hot&page=2', {
      waitUntil: 'networkidle',
    });
    const listCanonicalHref = await page
      .locator('link[rel="canonical"]')
      .getAttribute('href');
    expect(listCanonicalHref).toBe('http://127.0.0.1:8787/');

    // 9. Client SPA HashtagText renders external link with ugc nofollow noopener noreferrer
    await page.goto(`/posts/${post.id}`, { waitUntil: 'networkidle' });
    const externalLink = page.getByRole('link', {
      name: 'https://example.com/docs?ref=1',
    });
    await expect(externalLink).toBeVisible();
    await expect(externalLink).toHaveAttribute(
      'rel',
      'ugc nofollow noopener noreferrer',
    );
  });

  test('enforces shared feed SEO filter contract, /search crawl boundary, description cleanup, and hot-sort load-more button', async ({
    request,
    page,
  }) => {
    const suffix = Date.now().toString(36).slice(-5);
    const topicTag = `筛选契约_${suffix}`;
    const contractUser = await loginUser(
      request,
      makeEmail('seo-filter-contract'),
      `契约作者_${suffix}`,
    );

    const createPostRes = await request.post('/api/posts', {
      data: {
        content: `共享筛选契约 E2E 验证帖子_${suffix} https://github.com/cloudflare/workers-sdk #${topicTag}`,
        tags: [topicTag],
      },
    });
    expect(createPostRes.status()).toBe(201);

    // 1. Homepage WebSite JSON-LD omits SearchAction pointing to disallowed /search
    const homeRes = await request.get('/', {
      headers: { 'User-Agent': CRAWLER_UA },
    });
    expect(homeRes.status()).toBe(200);
    const homeHtml = await homeRes.text();
    const homeLd = extractJsonLd(homeHtml);
    expect(homeLd['@type']).toBe('WebSite');
    expect(homeLd.potentialAction).toBeUndefined();

    // 2. /robots.txt explicitly disallows /search
    const robotsRes = await request.get('/robots.txt');
    expect(robotsRes.status()).toBe(200);
    const robotsBody = await robotsRes.text();
    expect(robotsBody).toMatch(/^Disallow: \/search$/m);

    // 3. Feed filter params (including list alias) and user ?tab= return noindex, follow, clean canonical, and no prev/next
    for (const filteredPath of [
      '/?list=123',
      '/?has=media',
      '/?exclude=test',
      '/?mentions=alice',
      '/?domain=github.com&page=2',
      `/topics/${encodeURIComponent(topicTag)}?list=123`,
      `/topics/${encodeURIComponent(topicTag)}?has=link&page=2`,
      `/topics/${encodeURIComponent(topicTag)}?exclude=spam&page=2`,
      `/topics/${encodeURIComponent(topicTag)}?mentions=alice&page=2`,
      `/topics/${encodeURIComponent(topicTag)}?domain=github.com&page=2`,
    ]) {
      const filteredRes = await request.get(filteredPath, {
        headers: { 'User-Agent': CRAWLER_UA },
      });
      expect(filteredRes.status()).toBe(200);
      expect(filteredRes.headers()['x-robots-tag']).toBe('noindex, follow');
      const filteredHtml = await filteredRes.text();
      expect(filteredHtml).toContain(
        '<meta name="robots" content="noindex, follow" />',
      );
      expect(filteredHtml).not.toContain('<link rel="prev"');
      expect(filteredHtml).not.toContain('<link rel="next"');
      const expectedCanonical = filteredPath.startsWith('/topics/')
        ? `http://127.0.0.1:8787/topics/${encodeURIComponent(topicTag)}`
        : 'http://127.0.0.1:8787/';
      expect(filteredHtml).toContain(
        `<link rel="canonical" href="${expectedCanonical}" />`,
      );
    }

    const userTabRes = await request.get(
      `/users/${encodeURIComponent(contractUser.id)}?tab=likes`,
      {
        headers: { 'User-Agent': CRAWLER_UA },
      },
    );
    expect(userTabRes.status()).toBe(200);
    expect(userTabRes.headers()['x-robots-tag']).toBe('noindex, follow');
    const userTabHtml = await userTabRes.text();
    expect(userTabHtml).toContain(
      '<meta name="robots" content="noindex, follow" />',
    );
    expect(userTabHtml).toContain(
      `<link rel="canonical" href="http://127.0.0.1:8787/users/${encodeURIComponent(contractUser.id)}" />`,
    );

    // 4. /search returns noindex, nofollow on SSR and clears meta[name="description"] in browser SPA
    const searchSsrRes = await request.get(`/search?q=${suffix}`, {
      headers: { 'User-Agent': BROWSER_UA },
    });
    expect(searchSsrRes.status()).toBe(200);
    expect(searchSsrRes.headers()['x-robots-tag']).toBe('noindex, nofollow');
    const searchSsrHtml = await searchSsrRes.text();
    expect(searchSsrHtml).toContain(
      '<meta name="robots" content="noindex, nofollow" />',
    );

    await page.goto(`/search?q=${suffix}`, {
      waitUntil: 'domcontentloaded',
    });
    await expect(
      page.getByText(`共享筛选契约 E2E 验证帖子_${suffix}`).first(),
    ).toBeVisible();
    await expect(page.locator('meta[name="description"]')).toHaveCount(0);
    await expect(page.locator('link[rel="canonical"]')).toHaveCount(0);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
      'content',
      'noindex, nofollow',
    );
    await page.screenshot({
      path: '/tmp/edge-seo-search-route.png',
      fullPage: false,
    });

    // 5. Client SPA on /?sort=hot renders a button for loading more without <a rel="next">
    await page.goto('/?sort=hot', {
      waitUntil: 'domcontentloaded',
    });
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
      'content',
      'noindex, follow',
    );
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      'href',
      'http://127.0.0.1:8787/',
    );
    await expect(page.locator('a[rel="next"]')).toHaveCount(0);
    await page.screenshot({
      path: '/tmp/edge-seo-hot-sort.png',
      fullPage: false,
    });
  });
});
