import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { D1Database } from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import { MAX_HOME_PINNED_TABS } from '../shared/home-pinned-tabs';
import { USER_SESSION_COOKIE } from '../src/lib/cookies';
import { sha256Hex } from '../src/lib/crypto';
import { homePinnedTabRoutes } from '../src/routes/home-pinned-tabs';
import { listRoutes } from '../src/routes/lists';
import { savedSearchRoutes } from '../src/routes/saved-searches';
import { topicRoutes } from '../src/routes/topics';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/home-pinned-tabs', homePinnedTabRoutes);
app.route('/api/lists', listRoutes);
app.route('/api/topics', topicRoutes);
app.route('/api/saved-searches', savedSearchRoutes);

interface HomePinnedTabRowResponse {
  id: string;
  targetType: 'list' | 'topic' | 'saved_search';
  targetId: string;
  label: string;
  pinOrder: number;
  createdAt: string;
  updatedAt: string;
  list?: {
    id: string;
    name: string;
    visibility: 'private' | 'public';
    isSubscribed: boolean;
  };
  topic?: {
    tag: string;
    followedAt: string;
  };
  savedSearch?: {
    id: string;
    label: string;
    q: string;
    normalizedKey: string;
  };
}

describe('Unified home pinned tabs API integration tests', () => {
  let proxy: Awaited<ReturnType<typeof getPlatformProxy<AppEnv['Bindings']>>>;
  let db: D1Database;
  let env: AppEnv['Bindings'];

  const suffix = crypto.randomUUID().slice(0, 8);
  const userAId = `hpt_user_a_${suffix}`;
  const userBId = `hpt_user_b_${suffix}`;
  const limitUserId = `hpt_limit_${suffix}`;

  const tokenA = `tok_hpt_a_${suffix}`;
  const tokenB = `tok_hpt_b_${suffix}`;
  const tokenLimit = `tok_hpt_limit_${suffix}`;

  const createdUserIds = [userAId, userBId, limitUserId];

  async function seedUser(id: string, nickname: string, sessionToken: string) {
    const nowIso = new Date().toISOString();
    const tokenHash = await sha256Hex(sessionToken);
    const expiresAt = new Date(Date.now() + 7 * 86400_000).toISOString();
    await db.batch([
      db
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, status, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 'active', ?, ?)`,
        )
        .bind(
          id,
          `${id}@example.com`,
          nickname,
          nickname.toLowerCase(),
          id,
          nowIso,
          nowIso,
        ),
      db
        .prepare(
          `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(crypto.randomUUID(), id, tokenHash, expiresAt, nowIso),
    ]);
  }

  function authedHeaders(token?: string): Record<string, string> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (token) {
      headers.Cookie = `${USER_SESSION_COOKIE}=${token}`;
    }
    return headers;
  }

  async function req(
    urlPath: string,
    options: { method?: string; token?: string; body?: unknown } = {},
  ) {
    return app.request(
      urlPath,
      {
        method: options.method ?? 'GET',
        headers: authedHeaders(options.token),
        body:
          options.body !== undefined ? JSON.stringify(options.body) : undefined,
      },
      env,
    );
  }

  before(async () => {
    proxy = await getPlatformProxy<AppEnv['Bindings']>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
      persist: {
        path: path.resolve(process.cwd(), '.wrangler/state/v3'),
      },
    });
    db = proxy.env.DB;
    env = proxy.env;

    await seedUser(userAId, `HomePinA_${suffix}`, tokenA);
    await seedUser(userBId, `HomePinB_${suffix}`, tokenB);
    await seedUser(limitUserId, `HomePinLimit_${suffix}`, tokenLimit);
  });

  after(async () => {
    try {
      const placeholders = createdUserIds.map(() => '?').join(', ');
      await db.batch([
        db
          .prepare(
            `DELETE FROM user_home_pinned_tabs WHERE user_id IN (${placeholders})`,
          )
          .bind(...createdUserIds),
        db
          .prepare(
            `DELETE FROM user_list_subscriptions WHERE subscriber_id IN (${placeholders})`,
          )
          .bind(...createdUserIds),
        db
          .prepare(`DELETE FROM user_lists WHERE owner_id IN (${placeholders})`)
          .bind(...createdUserIds),
        db
          .prepare(
            `DELETE FROM user_followed_tags WHERE user_id IN (${placeholders})`,
          )
          .bind(...createdUserIds),
        db
          .prepare(
            `DELETE FROM user_saved_searches WHERE user_id IN (${placeholders})`,
          )
          .bind(...createdUserIds),
        db
          .prepare(`DELETE FROM sessions WHERE user_id IN (${placeholders})`)
          .bind(...createdUserIds),
        db
          .prepare(`DELETE FROM users WHERE id IN (${placeholders})`)
          .bind(...createdUserIds),
      ]);
    } finally {
      await proxy.dispose();
    }
  });

  it('rejects unauthenticated requests with 401 and private no-store headers', async () => {
    const res = await req('/api/home-pinned-tabs');
    assert.equal(res.status, 401);
    assert.equal(res.headers.get('cache-control'), 'private, no-store');
    assert.match(res.headers.get('vary') ?? '', /Cookie/i);
  });

  it('supports pinning lists, followed topics, and saved searches with cross-type atomic reorder and bidirectional sync', async () => {
    // 1. User A creates an owned list (unpinned initially)
    const createOwnListRes = await req('/api/lists', {
      method: 'POST',
      token: tokenA,
      body: { name: '核心架构师', visibility: 'private' },
    });
    assert.equal(createOwnListRes.status, 201);
    const ownList = (await createOwnListRes.json()) as {
      list: { id: string; isPinned: boolean };
    };
    assert.equal(ownList.list.isPinned, false);

    // 2. User B creates a public list and a private list
    const createPublicBRes = await req('/api/lists', {
      method: 'POST',
      token: tokenB,
      body: { name: '开源前沿清单', visibility: 'public' },
    });
    assert.equal(createPublicBRes.status, 201);
    const publicListB = (await createPublicBRes.json()) as {
      list: { id: string };
    };

    const createPrivateBRes = await req('/api/lists', {
      method: 'POST',
      token: tokenB,
      body: { name: 'B的私密列表', visibility: 'private' },
    });
    assert.equal(createPrivateBRes.status, 201);
    const privateListB = (await createPrivateBRes.json()) as {
      list: { id: string };
    };

    // 3. Permission validation: User A cannot pin User B's private list or unsubscribed public list
    const pinPrivateB = await req('/api/home-pinned-tabs', {
      method: 'POST',
      token: tokenA,
      body: { targetType: 'list', targetId: privateListB.list.id },
    });
    assert.equal(pinPrivateB.status, 403);

    const pinUnsubscribedB = await req('/api/home-pinned-tabs', {
      method: 'POST',
      token: tokenA,
      body: { targetType: 'list', targetId: publicListB.list.id },
    });
    assert.equal(pinUnsubscribedB.status, 403);

    // 4. Permission validation: User A cannot pin unfollowed topic or another user's saved search
    const pinUnfollowedTopic = await req('/api/home-pinned-tabs', {
      method: 'POST',
      token: tokenA,
      body: { targetType: 'topic', targetId: `RustLang_${suffix}` },
    });
    assert.equal(pinUnfollowedTopic.status, 400);

    const createSavedSearchB = await req('/api/saved-searches', {
      method: 'POST',
      token: tokenB,
      body: { label: 'B的搜索', query: 'cloudflare' },
    });
    assert.equal(createSavedSearchB.status, 201);
    const savedSearchB = (await createSavedSearchB.json()) as {
      savedSearch: { id: string };
    };

    const pinOtherSavedSearch = await req('/api/home-pinned-tabs', {
      method: 'POST',
      token: tokenA,
      body: {
        targetType: 'saved_search',
        targetId: savedSearchB.savedSearch.id,
      },
    });
    assert.equal(pinOtherSavedSearch.status, 403);

    // 5. User A subscribes to User B's public list, follows a topic, and saves a search
    const subRes = await req(`/api/lists/${publicListB.list.id}/subscribe`, {
      method: 'POST',
      token: tokenA,
    });
    assert.equal(subRes.status, 200);

    const topicName = `Cloudflare_${suffix}`;
    const followTopicRes = await req(
      `/api/topics/${encodeURIComponent(topicName)}/follow`,
      {
        method: 'POST',
        token: tokenA,
      },
    );
    assert.equal(followTopicRes.status, 200);

    const createSavedSearchA = await req('/api/saved-searches', {
      method: 'POST',
      token: tokenA,
      body: { label: 'Workers 精选', query: 'workers d1' },
    });
    assert.equal(createSavedSearchA.status, 201);
    const savedSearchA = (await createSavedSearchA.json()) as {
      savedSearch: { id: string };
    };

    // 6. Pin all 4 targets via unified API
    const pinOwnListRes = await req('/api/home-pinned-tabs', {
      method: 'POST',
      token: tokenA,
      body: { targetType: 'list', targetId: ownList.list.id },
    });
    assert.equal(pinOwnListRes.status, 201);
    const pinOwnBody = (await pinOwnListRes.json()) as {
      tab: HomePinnedTabRowResponse;
    };

    const pinTopicRes = await req('/api/home-pinned-tabs', {
      method: 'POST',
      token: tokenA,
      body: { targetType: 'topic', targetId: topicName },
    });
    assert.equal(pinTopicRes.status, 201);
    const pinTopicBody = (await pinTopicRes.json()) as {
      tab: HomePinnedTabRowResponse;
    };
    assert.equal(pinTopicBody.tab.targetType, 'topic');
    assert.equal(pinTopicBody.tab.targetId, topicName.toLowerCase());

    const pinSearchRes = await req('/api/home-pinned-tabs', {
      method: 'POST',
      token: tokenA,
      body: {
        targetType: 'saved_search',
        targetId: savedSearchA.savedSearch.id,
      },
    });
    assert.equal(pinSearchRes.status, 201);
    const pinSearchBody = (await pinSearchRes.json()) as {
      tab: HomePinnedTabRowResponse;
    };
    assert.equal(pinSearchBody.tab.targetType, 'saved_search');
    assert.equal(pinSearchBody.tab.label, 'Workers 精选');

    const pinSubListRes = await req('/api/home-pinned-tabs', {
      method: 'POST',
      token: tokenA,
      body: { targetType: 'list', targetId: publicListB.list.id },
    });
    assert.equal(pinSubListRes.status, 201);
    const pinSubBody = (await pinSubListRes.json()) as {
      tab: HomePinnedTabRowResponse;
    };

    // Verify bidirectional sync: /api/lists reflects both owned and subscribed list as pinned
    const listsAfterPinRes = await req('/api/lists', { token: tokenA });
    assert.equal(listsAfterPinRes.status, 200);
    const listsAfterPin = (await listsAfterPinRes.json()) as {
      lists: Array<{ id: string; isPinned: boolean }>;
      subscribedLists: Array<{ id: string; isPinned: boolean }>;
    };
    assert.equal(
      listsAfterPin.lists.find((item) => item.id === ownList.list.id)?.isPinned,
      true,
    );
    assert.equal(
      listsAfterPin.subscribedLists.find(
        (item) => item.id === publicListB.list.id,
      )?.isPinned,
      true,
    );

    // 7. Cross-type atomic reorder: [saved_search, subscribed_list, topic, own_list]
    const desiredOrder = [
      pinSearchBody.tab.id,
      pinSubBody.tab.id,
      pinTopicBody.tab.id,
      pinOwnBody.tab.id,
    ];
    const reorderRes = await req('/api/home-pinned-tabs/order', {
      method: 'PUT',
      token: tokenA,
      body: { tabIds: desiredOrder },
    });
    assert.equal(reorderRes.status, 200);
    const reorderBody = (await reorderRes.json()) as {
      tabs: HomePinnedTabRowResponse[];
    };
    assert.deepEqual(
      reorderBody.tabs.map((item) => item.id),
      desiredOrder,
    );
    assert.deepEqual(
      reorderBody.tabs.map((item) => item.pinOrder),
      [1, 2, 3, 4],
    );

    // Verify GET persists the exact cross-type order and sets private no-store headers
    const getTabsRes = await req('/api/home-pinned-tabs', { token: tokenA });
    assert.equal(getTabsRes.status, 200);
    assert.equal(getTabsRes.headers.get('cache-control'), 'private, no-store');
    assert.match(getTabsRes.headers.get('vary') ?? '', /Cookie/i);
    const getTabsBody = (await getTabsRes.json()) as {
      tabs: HomePinnedTabRowResponse[];
      maxLimit: number;
    };
    assert.equal(getTabsBody.maxLimit, MAX_HOME_PINNED_TABS);
    assert.deepEqual(
      getTabsBody.tabs.map((item) => item.id),
      desiredOrder,
    );

    // 8. Automatic cleanup tests:
    // 8a. Unfollowing the topic removes the pinned topic tab
    const unfollowRes = await req(
      `/api/topics/${encodeURIComponent(topicName)}/follow`,
      {
        method: 'DELETE',
        token: tokenA,
      },
    );
    assert.equal(unfollowRes.status, 200);

    // 8b. Deleting the saved search removes the pinned saved_search tab
    const delSearchRes = await req(
      `/api/saved-searches/${savedSearchA.savedSearch.id}`,
      {
        method: 'DELETE',
        token: tokenA,
      },
    );
    assert.equal(delSearchRes.status, 200);

    // 8c. User B making their public list private removes User A's pinned tab for that subscribed list
    const makePrivateRes = await req(`/api/lists/${publicListB.list.id}`, {
      method: 'PATCH',
      token: tokenB,
      body: { visibility: 'private' },
    });
    assert.equal(makePrivateRes.status, 200);

    const tabsAfterCleanupRes = await req('/api/home-pinned-tabs', {
      token: tokenA,
    });
    assert.equal(tabsAfterCleanupRes.status, 200);
    const tabsAfterCleanup = (await tabsAfterCleanupRes.json()) as {
      tabs: HomePinnedTabRowResponse[];
    };
    assert.deepEqual(
      tabsAfterCleanup.tabs.map(
        (item) => `${item.targetType}:${item.targetId}`,
      ),
      [`list:${ownList.list.id}`],
    );

    // 8d. Unpinning via /api/lists/:id PATCH syncs removal in user_home_pinned_tabs
    const unpinOwnViaListsRes = await req(`/api/lists/${ownList.list.id}`, {
      method: 'PATCH',
      token: tokenA,
      body: { isPinned: false },
    });
    assert.equal(unpinOwnViaListsRes.status, 200);

    const tabsEmptyRes = await req('/api/home-pinned-tabs', { token: tokenA });
    const tabsEmpty = (await tabsEmptyRes.json()) as {
      tabs: HomePinnedTabRowResponse[];
    };
    assert.equal(tabsEmpty.tabs.length, 0);
  });

  it('enforces the 12-tab maximum cap across mixed resource types', async () => {
    for (let i = 0; i < MAX_HOME_PINNED_TABS; i += 1) {
      const topicTag = `CapTopic_${suffix}_${i}`;
      const followRes = await req(
        `/api/topics/${encodeURIComponent(topicTag)}/follow`,
        {
          method: 'POST',
          token: tokenLimit,
        },
      );
      assert.equal(followRes.status, 200);

      const pinRes = await req('/api/home-pinned-tabs', {
        method: 'POST',
        token: tokenLimit,
        body: { targetType: 'topic', targetId: topicTag },
      });
      assert.equal(pinRes.status, 201);
    }

    // 13th tab (saved search) must be rejected with 400
    const createExtraSearch = await req('/api/saved-searches', {
      method: 'POST',
      token: tokenLimit,
      body: { label: '超限搜索', query: 'overflow query' },
    });
    assert.equal(createExtraSearch.status, 201);
    const extraSearch = (await createExtraSearch.json()) as {
      savedSearch: { id: string };
    };

    const overflowRes = await req('/api/home-pinned-tabs', {
      method: 'POST',
      token: tokenLimit,
      body: {
        targetType: 'saved_search',
        targetId: extraSearch.savedSearch.id,
      },
    });
    assert.equal(overflowRes.status, 400);
    const overflowBody = (await overflowRes.json()) as { error: string };
    assert.match(overflowBody.error, /12/);
  });

  it('supports unpinning by query params and by tab ID with validation, auth, and bidirectional list reset', async () => {
    // 1. Unauthenticated DELETE requests return 401 with private no-store headers
    const unauthByQuery = await req(
      '/api/home-pinned-tabs?targetType=invalid&targetId=',
      { method: 'DELETE' },
    );
    assert.equal(unauthByQuery.status, 401);
    assert.equal(
      unauthByQuery.headers.get('cache-control'),
      'private, no-store',
    );
    assert.match(unauthByQuery.headers.get('vary') ?? '', /Cookie/i);
    assert.deepEqual(await unauthByQuery.json(), { error: '请先登录' });

    const unauthById = await req('/api/home-pinned-tabs/nonexistent', {
      method: 'DELETE',
    });
    assert.equal(unauthById.status, 401);
    assert.equal(unauthById.headers.get('cache-control'), 'private, no-store');
    assert.match(unauthById.headers.get('vary') ?? '', /Cookie/i);
    assert.deepEqual(await unauthById.json(), { error: '请先登录' });

    // 2. Parameter validation (400) and not-found / malformed percent-encoding (404)
    const invalidTypeRes = await req(
      '/api/home-pinned-tabs?targetType=unknown&targetId=abc',
      { method: 'DELETE', token: tokenA },
    );
    assert.equal(invalidTypeRes.status, 400);
    assert.deepEqual(await invalidTypeRes.json(), {
      error: '置顶标签类型无效',
    });

    const invalidTargetIdRes = await req(
      '/api/home-pinned-tabs?targetType=topic&targetId=%20%20',
      { method: 'DELETE', token: tokenA },
    );
    assert.equal(invalidTargetIdRes.status, 400);
    assert.deepEqual(await invalidTargetIdRes.json(), {
      error: '置顶目标标识无效',
    });

    const blankIdRes = await req('/api/home-pinned-tabs/%20%20', {
      method: 'DELETE',
      token: tokenA,
    });
    assert.equal(blankIdRes.status, 400);
    assert.deepEqual(await blankIdRes.json(), { error: '缺少置顶标签 ID' });

    const malformedIdRes = await req('/api/home-pinned-tabs/%E0%A4%A', {
      method: 'DELETE',
      token: tokenA,
    });
    assert.equal(malformedIdRes.status, 404);
    assert.deepEqual(await malformedIdRes.json(), {
      error: '未找到该置顶标签',
    });

    const missingQueryRes = await req(
      '/api/home-pinned-tabs?targetType=list&targetId=missing_list_id',
      { method: 'DELETE', token: tokenA },
    );
    assert.equal(missingQueryRes.status, 404);
    assert.deepEqual(await missingQueryRes.json(), {
      error: '未找到该置顶标签',
    });

    // 3. Seed owned list, subscribed list, topic, and saved search and pin all 4 for userA
    const createOwnListRes = await req('/api/lists', {
      method: 'POST',
      token: tokenA,
      body: { name: '取消置顶自建列表', visibility: 'private' },
    });
    assert.equal(createOwnListRes.status, 201);
    const ownList = (await createOwnListRes.json()) as {
      list: { id: string };
    };

    const createSubListBRes = await req('/api/lists', {
      method: 'POST',
      token: tokenB,
      body: { name: '取消置顶订阅列表', visibility: 'public' },
    });
    assert.equal(createSubListBRes.status, 201);
    const subListB = (await createSubListBRes.json()) as {
      list: { id: string };
    };

    const subRes = await req(`/api/lists/${subListB.list.id}/subscribe`, {
      method: 'POST',
      token: tokenA,
    });
    assert.equal(subRes.status, 200);

    const unpinTopic = `UnpinTopic_${suffix}`;
    const followRes = await req(
      `/api/topics/${encodeURIComponent(unpinTopic)}/follow`,
      { method: 'POST', token: tokenA },
    );
    assert.equal(followRes.status, 200);

    const createSearchRes = await req('/api/saved-searches', {
      method: 'POST',
      token: tokenA,
      body: { label: '取消置顶搜索', query: 'unpin test' },
    });
    assert.equal(createSearchRes.status, 201);
    const savedSearch = (await createSearchRes.json()) as {
      savedSearch: { id: string };
    };

    const pinOwn = (await (
      await req('/api/home-pinned-tabs', {
        method: 'POST',
        token: tokenA,
        body: { targetType: 'list', targetId: ownList.list.id },
      })
    ).json()) as { tab: HomePinnedTabRowResponse };

    const pinSub = (await (
      await req('/api/home-pinned-tabs', {
        method: 'POST',
        token: tokenA,
        body: { targetType: 'list', targetId: subListB.list.id },
      })
    ).json()) as { tab: HomePinnedTabRowResponse };

    const pinTopic = (await (
      await req('/api/home-pinned-tabs', {
        method: 'POST',
        token: tokenA,
        body: { targetType: 'topic', targetId: unpinTopic },
      })
    ).json()) as { tab: HomePinnedTabRowResponse };

    const pinSearch = (await (
      await req('/api/home-pinned-tabs', {
        method: 'POST',
        token: tokenA,
        body: {
          targetType: 'saved_search',
          targetId: savedSearch.savedSearch.id,
        },
      })
    ).json()) as { tab: HomePinnedTabRowResponse };

    // 4. Unpin owned list by query params (DELETE /) -> resets user_lists.is_pinned & pin_order
    const delOwnRes = await req(
      `/api/home-pinned-tabs?targetType=list&targetId=${encodeURIComponent(ownList.list.id)}`,
      { method: 'DELETE', token: tokenA },
    );
    assert.equal(delOwnRes.status, 200);
    assert.equal(delOwnRes.headers.get('cache-control'), 'private, no-store');
    assert.match(delOwnRes.headers.get('vary') ?? '', /Cookie/i);
    const delOwnBody = (await delOwnRes.json()) as {
      ok: boolean;
      id: string;
      tabs: HomePinnedTabRowResponse[];
      total: number;
      maxLimit: number;
    };
    assert.equal(delOwnBody.ok, true);
    assert.equal(delOwnBody.id, pinOwn.tab.id);
    assert.equal(delOwnBody.total, 3);
    assert.equal(delOwnBody.maxLimit, MAX_HOME_PINNED_TABS);
    assert.deepEqual(
      delOwnBody.tabs.map((t) => t.id),
      [pinSub.tab.id, pinTopic.tab.id, pinSearch.tab.id],
    );

    const ownListRow = await db
      .prepare('SELECT is_pinned, pin_order FROM user_lists WHERE id = ?')
      .bind(ownList.list.id)
      .first<{ is_pinned: number; pin_order: number }>();
    assert.deepEqual(ownListRow, { is_pinned: 0, pin_order: 0 });

    // 5. Unpin subscribed list by tab ID (DELETE /:id) -> resets user_list_subscriptions
    const delSubRes = await req(
      `/api/home-pinned-tabs/${encodeURIComponent(pinSub.tab.id)}`,
      { method: 'DELETE', token: tokenA },
    );
    assert.equal(delSubRes.status, 200);
    const delSubBody = (await delSubRes.json()) as {
      ok: boolean;
      id: string;
      tabs: HomePinnedTabRowResponse[];
      total: number;
      maxLimit: number;
    };
    assert.equal(delSubBody.ok, true);
    assert.equal(delSubBody.id, pinSub.tab.id);
    assert.equal(delSubBody.total, 2);
    assert.deepEqual(
      delSubBody.tabs.map((t) => t.id),
      [pinTopic.tab.id, pinSearch.tab.id],
    );

    const subListRow = await db
      .prepare(
        'SELECT is_pinned, pinned_order FROM user_list_subscriptions WHERE list_id = ? AND subscriber_id = ?',
      )
      .bind(subListB.list.id, userAId)
      .first<{ is_pinned: number; pinned_order: number }>();
    assert.deepEqual(subListRow, { is_pinned: 0, pinned_order: 0 });

    // 6. Unpin topic by query params (case-insensitive) & saved_search by tab ID
    const delTopicRes = await req(
      `/api/home-pinned-tabs?targetType=topic&targetId=${encodeURIComponent(unpinTopic.toUpperCase())}`,
      { method: 'DELETE', token: tokenA },
    );
    assert.equal(delTopicRes.status, 200);
    const delTopicBody = (await delTopicRes.json()) as {
      ok: boolean;
      id: string;
      tabs: HomePinnedTabRowResponse[];
      total: number;
    };
    assert.equal(delTopicBody.ok, true);
    assert.equal(delTopicBody.id, pinTopic.tab.id);
    assert.equal(delTopicBody.total, 1);
    assert.deepEqual(
      delTopicBody.tabs.map((t) => t.id),
      [pinSearch.tab.id],
    );

    const delSearchRes = await req(
      `/api/home-pinned-tabs/${encodeURIComponent(pinSearch.tab.id)}`,
      { method: 'DELETE', token: tokenA },
    );
    assert.equal(delSearchRes.status, 200);
    const delSearchBody = (await delSearchRes.json()) as {
      ok: boolean;
      id: string;
      tabs: HomePinnedTabRowResponse[];
      total: number;
    };
    assert.equal(delSearchBody.ok, true);
    assert.equal(delSearchBody.id, pinSearch.tab.id);
    assert.equal(delSearchBody.total, 0);
    assert.deepEqual(delSearchBody.tabs, []);
  });
});
