import { type APIRequestContext, expect, test } from '@playwright/test';

const TINY_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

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

    // 1. Verify home page `/`
    const homeRes = await request.get('/');
    expect(homeRes.status()).toBe(200);
    expect(homeRes.headers()['cache-control']).toContain(
      'stale-while-revalidate',
    );
    const homeHtml = await homeRes.text();
    expect(homeHtml).toContain('<title>dev社区</title>');
    expect(homeHtml).toContain('<meta name="description"');
    expect(homeHtml).toContain(
      '<link rel="canonical" href="http://127.0.0.1:8787/" />',
    );
    expect(homeHtml).toContain('<meta property="og:type" content="website" />');
    expect(homeHtml).toContain(
      '<meta name="twitter:card" content="summary" />',
    );
    expect(homeHtml).toContain(`href="/posts/${encodeURIComponent(postId)}"`);
    expect(homeHtml).toContain(
      `href="/topics/${encodeURIComponent(chineseTopicTag)}"`,
    );
    expect(homeHtml).not.toContain(secretEmail);
    const homeLd = extractJsonLd(homeHtml);
    expect(homeLd['@type']).toBe('WebSite');

    // 2. Verify post detail page `/posts/:id`
    const postRes = await request.get(`/posts/${encodeURIComponent(postId)}`);
    expect(postRes.status()).toBe(200);
    expect(postRes.headers()['cache-control']).toContain(
      'stale-while-revalidate',
    );
    const postHtml = await postRes.text();
    expect(postHtml).toContain(
      `<title>Workers HTMLRewriter 边缘 SEO 实践分享 - ${authorNickname} | dev社区</title>`,
    );
    expect(postHtml).toContain(
      `<link rel="canonical" href="http://127.0.0.1:8787/posts/${encodeURIComponent(postId)}" />`,
    );
    expect(postHtml).toContain('<meta property="og:type" content="article" />');
    expect(postHtml).toContain(
      `<meta property="og:image" content="http://127.0.0.1:8787${imageUrl}" />`,
    );
    expect(postHtml).toContain(
      '<meta name="twitter:card" content="summary_large_image" />',
    );
    expect(postHtml).toContain(commentText);
    expect(postHtml).toContain('#Cloudflare');
    expect(postHtml).toContain(
      `<a href="/topics/${encodeURIComponent(chineseTopicTag)}">#${chineseTopicTag}</a>`,
    );
    expect(postHtml).not.toContain('<script>window.__SEO_XSS__=1</script>');
    expect(postHtml).not.toContain(secretEmail);
    const postLd = extractJsonLd(postHtml);
    expect(postLd['@type']).toBe('DiscussionForumPosting');
    expect(postLd.headline).toBe('Workers HTMLRewriter 边缘 SEO 实践分享');

    // 3. Verify author profile page `/users/:id`
    const userRes = await request.get(
      `/users/${encodeURIComponent(author.id)}`,
    );
    expect(userRes.status()).toBe(200);
    expect(userRes.headers()['cache-control']).toContain(
      'stale-while-revalidate',
    );
    const userHtml = await userRes.text();
    expect(userHtml).toContain(
      `<title>${authorNickname}的主页 - dev社区</title>`,
    );
    expect(userHtml).toContain(
      `<link rel="canonical" href="http://127.0.0.1:8787/users/${encodeURIComponent(author.id)}" />`,
    );
    expect(userHtml).toContain('<meta property="og:type" content="profile" />');
    expect(userHtml).toContain(
      `<meta property="og:image" content="http://127.0.0.1:8787${imageUrl}" />`,
    );
    expect(userHtml).toContain(bioText);
    expect(userHtml).toContain(`href="/posts/${encodeURIComponent(postId)}"`);
    expect(userHtml).toContain(
      `<a href="/topics/${encodeURIComponent(chineseTopicTag)}">#${chineseTopicTag}</a>`,
    );
    expect(userHtml).not.toContain(secretEmail);
    const userLd = extractJsonLd(userHtml);
    expect(userLd['@type']).toBe('ProfilePage');

    // 3b. Verify topic page `/topics/:tag` (Chinese tag) edge SEO & sitemap inclusion
    const encodedTopicTag = encodeURIComponent(chineseTopicTag);
    const topicRes = await request.get(`/topics/${encodedTopicTag}`);
    expect(topicRes.status()).toBe(200);
    expect(topicRes.headers()['cache-control']).toContain(
      'stale-while-revalidate',
    );
    const topicHtml = await topicRes.text();
    expect(topicHtml).toContain(`<title>#${chineseTopicTag} - dev社区</title>`);
    expect(topicHtml).toContain(
      `<link rel="canonical" href="http://127.0.0.1:8787/topics/${encodedTopicTag}" />`,
    );
    expect(topicHtml).toContain(
      '<meta property="og:type" content="website" />',
    );
    expect(topicHtml).toContain(
      '<meta name="twitter:card" content="summary" />',
    );
    expect(topicHtml).toContain('data-edge-seo="topic"');
    expect(topicHtml).toContain(`href="/posts/${encodeURIComponent(postId)}"`);
    expect(topicHtml).toContain(
      `href="/users/${encodeURIComponent(author.id)}"`,
    );
    expect(topicHtml).not.toContain('<script>window.__SEO_XSS__=1</script>');
    expect(topicHtml).not.toContain(secretEmail);
    const topicLd = extractJsonLd(topicHtml);
    expect(topicLd['@type']).toBe('CollectionPage');
    expect(topicLd.name).toBe(`#${chineseTopicTag}`);

    // Verify /sitemap.xml includes the topic URL
    const sitemapRes = await request.get('/sitemap.xml');
    expect(sitemapRes.status()).toBe(200);
    const sitemapXml = await sitemapRes.text();
    expect(sitemapXml).toContain(
      `<loc>http://127.0.0.1:8787/topics/${encodedTopicTag}</loc>`,
    );

    // 4. Verify real HTTP 404 + noindex for non-existent post, user, and topic
    for (const missingPath of [
      '/posts/non-existent-id-404',
      '/users/non-existent-id-404',
      '/topics/non-existent-topic-404',
    ]) {
      const notFoundRes = await request.get(missingPath);
      expect(notFoundRes.status()).toBe(404);
      expect(notFoundRes.headers()['x-robots-tag']).toContain('noindex');
      expect(notFoundRes.headers()['cache-control']).toContain('no-store');
      const notFoundHtml = await notFoundRes.text();
      expect(notFoundHtml).toContain(
        '<meta name="robots" content="noindex, nofollow" />',
      );
      expect(notFoundHtml).toContain('data-edge-seo="not-found"');
    }

    // 5. Verify private/admin routes get noindex and no-store
    for (const privatePath of [
      '/admin',
      '/bookmarks',
      '/notifications',
      '/messages',
      '/profile',
    ]) {
      const privRes = await request.get(privatePath);
      expect(privRes.status()).toBe(200);
      expect(privRes.headers()['x-robots-tag']).toContain('noindex');
      expect(privRes.headers()['cache-control']).toContain('no-store');
      const privHtml = await privRes.text();
      expect(privHtml).toContain(
        '<meta name="robots" content="noindex, nofollow" />',
      );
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

    // 1. Page 1 latest `/` should include newest post (idx_14) and rel="next" to /?page=2
    const page1Res = await request.get('/');
    expect(page1Res.status()).toBe(200);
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
    const page2Res = await request.get('/?page=2');
    expect(page2Res.status()).toBe(200);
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

    // 3. Hot sort `/?sort=hot` should surface the liked/commented oldest post on page 1
    const hotRes = await request.get('/?sort=hot');
    expect(hotRes.status()).toBe(200);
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

    // 4. Out-of-range page `/?page=999` returns noindex, follow and empty post list
    const outOfRangeRes = await request.get('/?page=999');
    expect(outOfRangeRes.status()).toBe(200);
    expect(outOfRangeRes.headers()['x-robots-tag']).toBe('noindex, follow');
    const outOfRangeHtml = await outOfRangeRes.text();
    expect(outOfRangeHtml).toContain(
      '<meta name="robots" content="noindex, follow" />',
    );
    expect(outOfRangeHtml).toContain('<title>第 999 页 - dev社区</title>');
    expect(outOfRangeHtml).toContain('当前页码超出范围');
    expect(outOfRangeHtml).toContain('<a href="/">返回首页</a>');
  });
});
