import type { D1Database } from '@cloudflare/workers-types';
import { serializeCsv } from './csv';
import { type DmPolicy, normalizeDmPolicy } from './dm-privacy';

export const EXPORT_SCHEMA_VERSION = '1.0';
export const EXPORT_BATCH_SIZE = 200;
export const DEFAULT_MAX_RECORDS_PER_CATEGORY = 5000;
export const DEFAULT_FULL_JSON_COOLDOWN_SECONDS = 24 * 60 * 60;
export const DEFAULT_CSV_WINDOW_SECONDS = 60;
export const DEFAULT_CSV_MAX_PER_WINDOW = 5;

export const EXPORT_CSV_CATEGORIES = [
  'follows',
  'blocks',
  'mutes',
  'muted_words',
  'lists',
] as const;

export type ExportCsvCategory = (typeof EXPORT_CSV_CATEGORIES)[number];

export type ExportLogType =
  | 'full_json'
  | 'csv_follows'
  | 'csv_blocks'
  | 'csv_mutes'
  | 'csv_muted_words'
  | 'csv_lists';

export interface ExportRuntimeConfig {
  fullJsonCooldownSeconds: number;
  csvWindowSeconds: number;
  csvMaxPerWindow: number;
  maxRecordsPerCategory: number;
}

export interface ExportRateLimitCheck {
  allowed: boolean;
  retryAfterSeconds: number;
  nextAvailableAt: string | null;
  lastExportAt: string | null;
}

export interface ExportStatusSummary {
  fullJson: {
    available: boolean;
    cooldownSeconds: number;
    retryAfterSeconds: number;
    nextAvailableAt: string | null;
    lastExportAt: string | null;
  };
  csv: {
    windowSeconds: number;
    maxPerWindow: number;
    categories: readonly ExportCsvCategory[];
  };
}

export interface BatchedQueryResult<T> {
  items: T[];
  truncated: boolean;
}

export interface PersonalDataArchive {
  schemaVersion: string;
  exportedAt: string;
  truncated: boolean;
  limits: {
    batchSize: number;
    maxRecordsPerCategory: number;
  };
  summary: {
    posts: number;
    postEditHistory: number;
    comments: number;
    commentReplies: number;
    bookmarks: number;
    likes: number;
    reposts: number;
    follows: number;
    followers: number;
    lists: number;
    listMembers: number;
    blocks: number;
    mutes: number;
    mutedWords: number;
    totalRecords: number;
    truncatedCategories: string[];
  };
  account: {
    profile: {
      id: string;
      email: string;
      nickname: string;
      avatarSeed: string;
      avatarUrl: string;
      bio: string;
      pinnedPostId: string | null;
      isOfficial: boolean;
      officialBadge: string;
      createdAt: string;
      updatedAt: string;
    };
    preferences: {
      dmPolicy: DmPolicy;
      notifications: {
        allowLike: boolean;
        allowComment: boolean;
        allowMention: boolean;
        allowRepost: boolean;
        allowQuote: boolean;
        allowFollow: boolean;
        onlyFromFollowing: boolean;
        updatedAt: string | null;
      };
    };
  };
  content: {
    posts: Array<{
      id: string;
      content: string;
      tags: string[];
      imageUrl: string;
      images: Array<{ url: string; alt: string }>;
      contentWarning: string;
      isSensitive: boolean;
      replyPolicy: string;
      quotedPostId: string | null;
      likesCount: number;
      commentsCount: number;
      createdAt: string;
      updatedAt: string;
      editedAt: string | null;
    }>;
    postEditHistory: Array<{
      id: string;
      postId: string;
      previousContent: string;
      previousImageUrl: string;
      previousImages: Array<{ url: string; alt: string }>;
      previousTags: string[];
      editedAt: string;
    }>;
    comments: Array<{
      id: string;
      postId: string;
      content: string;
      createdAt: string;
    }>;
    commentReplies: Array<{
      id: string;
      commentId: string;
      postId: string;
      replyToUserId: string | null;
      content: string;
      createdAt: string;
    }>;
    bookmarks: Array<{
      postId: string;
      bookmarkedAt: string;
      postAuthorId: string | null;
      postAuthorNickname: string | null;
      postCreatedAt: string | null;
    }>;
    likes: Array<{
      postId: string;
      likedAt: string;
    }>;
    reposts: Array<{
      postId: string;
      repostedAt: string;
    }>;
  };
  social: {
    follows: Array<{
      userId: string;
      nickname: string;
      bio: string;
      avatarUrl: string;
      followedAt: string;
    }>;
    followers: Array<{
      userId: string;
      nickname: string;
      bio: string;
      avatarUrl: string;
      followedAt: string;
    }>;
    lists: Array<{
      id: string;
      name: string;
      description: string;
      createdAt: string;
      updatedAt: string;
      members: Array<{
        userId: string;
        nickname: string;
        addedAt: string;
      }>;
    }>;
  };
  safety: {
    blocks: Array<{
      userId: string;
      nickname: string;
      blockedAt: string;
    }>;
    mutes: Array<{
      userId: string;
      nickname: string;
      muteNotifications: boolean;
      expiresAt: string | null;
      mutedAt: string;
    }>;
    mutedWords: Array<{
      id: string;
      keyword: string;
      target: string;
      actorScope: string;
      muteNotifications: boolean;
      expiresAt: string | null;
      createdAt: string;
    }>;
  };
}

function parsePositiveInt(
  raw: string | undefined,
  fallback: number,
  min = 1,
): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < min) {
    return fallback;
  }
  return parsed;
}

export function resolveExportConfig(env: {
  EXPORT_JSON_COOLDOWN_SECONDS?: string;
  EXPORT_CSV_WINDOW_SECONDS?: string;
  EXPORT_CSV_MAX_PER_WINDOW?: string;
  EXPORT_MAX_RECORDS_PER_CATEGORY?: string;
}): ExportRuntimeConfig {
  return {
    fullJsonCooldownSeconds: parsePositiveInt(
      env.EXPORT_JSON_COOLDOWN_SECONDS,
      DEFAULT_FULL_JSON_COOLDOWN_SECONDS,
      1,
    ),
    csvWindowSeconds: parsePositiveInt(
      env.EXPORT_CSV_WINDOW_SECONDS,
      DEFAULT_CSV_WINDOW_SECONDS,
      1,
    ),
    csvMaxPerWindow: parsePositiveInt(
      env.EXPORT_CSV_MAX_PER_WINDOW,
      DEFAULT_CSV_MAX_PER_WINDOW,
      1,
    ),
    maxRecordsPerCategory: parsePositiveInt(
      env.EXPORT_MAX_RECORDS_PER_CATEGORY,
      DEFAULT_MAX_RECORDS_PER_CATEGORY,
      1,
    ),
  };
}

export function isValidCsvCategory(value: string): value is ExportCsvCategory {
  return (EXPORT_CSV_CATEGORIES as readonly string[]).includes(value);
}

export function csvCategoryToLogType(
  category: ExportCsvCategory,
): ExportLogType {
  return `csv_${category}`;
}

export function formatFilenameTimestamp(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return [
    date.getUTCFullYear(),
    pad(date.getUTCMonth() + 1),
    pad(date.getUTCDate()),
    '-',
    pad(date.getUTCHours()),
    pad(date.getUTCMinutes()),
    pad(date.getUTCSeconds()),
  ].join('');
}

function safeParseStringArray(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is string => typeof item === 'string');
  } catch {
    return [];
  }
}

function safeParseImagesArray(
  raw: string | null | undefined,
): Array<{ url: string; alt: string }> {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is { url: string; alt?: string } =>
          typeof item === 'object' &&
          item !== null &&
          typeof (item as { url?: unknown }).url === 'string',
      )
      .map((item) => ({
        url: item.url,
        alt: typeof item.alt === 'string' ? item.alt : '',
      }));
  } catch {
    return [];
  }
}

/**
 * Fetches all rows for a deterministic paginated query in batches of
 * `batchSize`, stopping cleanly at `maxRecords` and reporting whether more
 * records exist beyond the cap.
 */
async function queryAllBatched<TRow>(
  fetchBatch: (limit: number, offset: number) => Promise<TRow[]>,
  maxRecords: number,
  batchSize = EXPORT_BATCH_SIZE,
): Promise<BatchedQueryResult<TRow>> {
  const items: TRow[] = [];
  let offset = 0;

  while (items.length < maxRecords) {
    const remaining = maxRecords - items.length;
    const pageLimit = Math.min(batchSize, remaining);
    // Request one extra row to detect truncation or continuation accurately.
    const rows = await fetchBatch(pageLimit + 1, offset);

    if (rows.length === 0) {
      return { items, truncated: false };
    }

    if (rows.length > pageLimit) {
      items.push(...rows.slice(0, pageLimit));
      offset += pageLimit;
      if (items.length >= maxRecords) {
        return { items, truncated: true };
      }
      continue;
    }

    items.push(...rows);
    return { items, truncated: false };
  }

  return { items, truncated: false };
}

export async function checkFullArchiveCooldown(
  db: D1Database,
  userId: string,
  cooldownSeconds: number,
  nowMs = Date.now(),
): Promise<ExportRateLimitCheck> {
  const latest = await db
    .prepare(
      `SELECT created_at
       FROM user_export_logs
       WHERE user_id = ?
         AND export_type = 'full_json'
         AND status = 'completed'
       ORDER BY created_at DESC
       LIMIT 1`,
    )
    .bind(userId)
    .first<{ created_at: string }>();

  if (!latest?.created_at) {
    return {
      allowed: true,
      retryAfterSeconds: 0,
      nextAvailableAt: null,
      lastExportAt: null,
    };
  }

  const lastMs = Date.parse(latest.created_at);
  if (!Number.isFinite(lastMs)) {
    return {
      allowed: true,
      retryAfterSeconds: 0,
      nextAvailableAt: null,
      lastExportAt: latest.created_at,
    };
  }

  const nextMs = lastMs + cooldownSeconds * 1000;
  if (nowMs < nextMs) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((nextMs - nowMs) / 1000)),
      nextAvailableAt: new Date(nextMs).toISOString(),
      lastExportAt: latest.created_at,
    };
  }

  return {
    allowed: true,
    retryAfterSeconds: 0,
    nextAvailableAt: null,
    lastExportAt: latest.created_at,
  };
}

export async function checkCsvRateLimit(
  db: D1Database,
  userId: string,
  category: ExportCsvCategory,
  windowSeconds: number,
  maxPerWindow: number,
  nowMs = Date.now(),
): Promise<ExportRateLimitCheck> {
  const windowStartIso = new Date(nowMs - windowSeconds * 1000).toISOString();
  const logType = csvCategoryToLogType(category);

  const recent = await db
    .prepare(
      `SELECT created_at
       FROM user_export_logs
       WHERE user_id = ?
         AND export_type = ?
         AND status = 'completed'
         AND created_at >= ?
       ORDER BY created_at ASC`,
    )
    .bind(userId, logType, windowStartIso)
    .all<{ created_at: string }>();

  const rows = recent.results ?? [];
  if (rows.length < maxPerWindow) {
    return {
      allowed: true,
      retryAfterSeconds: 0,
      nextAvailableAt: null,
      lastExportAt: rows.length > 0 ? rows[rows.length - 1].created_at : null,
    };
  }

  const oldestMs = Date.parse(rows[0].created_at);
  const nextMs = Number.isFinite(oldestMs)
    ? oldestMs + windowSeconds * 1000
    : nowMs + windowSeconds * 1000;

  return {
    allowed: false,
    retryAfterSeconds: Math.max(1, Math.ceil((nextMs - nowMs) / 1000)),
    nextAvailableAt: new Date(nextMs).toISOString(),
    lastExportAt: rows[rows.length - 1].created_at,
  };
}

export async function recordExportLog(
  db: D1Database,
  params: {
    userId: string;
    exportType: ExportLogType;
    recordCount: number;
    createdAt?: string;
  },
): Promise<void> {
  const nowIso = params.createdAt ?? new Date().toISOString();
  await db
    .prepare(
      `INSERT INTO user_export_logs (id, user_id, export_type, status, record_count, created_at)
       VALUES (?, ?, ?, 'completed', ?, ?)`,
    )
    .bind(
      `exp_${crypto.randomUUID()}`,
      params.userId,
      params.exportType,
      params.recordCount,
      nowIso,
    )
    .run();
}

export async function getExportStatus(
  db: D1Database,
  userId: string,
  config: ExportRuntimeConfig,
  nowMs = Date.now(),
): Promise<ExportStatusSummary> {
  const fullCheck = await checkFullArchiveCooldown(
    db,
    userId,
    config.fullJsonCooldownSeconds,
    nowMs,
  );

  return {
    fullJson: {
      available: fullCheck.allowed,
      cooldownSeconds: config.fullJsonCooldownSeconds,
      retryAfterSeconds: fullCheck.retryAfterSeconds,
      nextAvailableAt: fullCheck.nextAvailableAt,
      lastExportAt: fullCheck.lastExportAt,
    },
    csv: {
      windowSeconds: config.csvWindowSeconds,
      maxPerWindow: config.csvMaxPerWindow,
      categories: EXPORT_CSV_CATEGORIES,
    },
  };
}

async function fetchFollowsBatched(
  db: D1Database,
  userId: string,
  maxRecords: number,
) {
  return queryAllBatched(async (limit, offset) => {
    const res = await db
      .prepare(
        `SELECT u.id AS user_id,
                  u.nickname,
                  COALESCE(up.bio, '') AS bio,
                  COALESCE(up.avatar_url, '') AS avatar_url,
                  uf.created_at AS followed_at
           FROM user_follows uf
           JOIN users u ON u.id = uf.following_id
           LEFT JOIN user_profiles up ON up.user_id = u.id
           WHERE uf.follower_id = ?
           ORDER BY uf.created_at DESC, uf.following_id DESC
           LIMIT ? OFFSET ?`,
      )
      .bind(userId, limit, offset)
      .all<{
        user_id: string;
        nickname: string;
        bio: string;
        avatar_url: string;
        followed_at: string;
      }>();
    return (res.results ?? []).map((r) => ({
      userId: r.user_id,
      nickname: r.nickname,
      bio: r.bio ?? '',
      avatarUrl: r.avatar_url ?? '',
      followedAt: r.followed_at,
    }));
  }, maxRecords);
}

async function fetchFollowersBatched(
  db: D1Database,
  userId: string,
  maxRecords: number,
) {
  return queryAllBatched(async (limit, offset) => {
    const res = await db
      .prepare(
        `SELECT u.id AS user_id,
                  u.nickname,
                  COALESCE(up.bio, '') AS bio,
                  COALESCE(up.avatar_url, '') AS avatar_url,
                  uf.created_at AS followed_at
           FROM user_follows uf
           JOIN users u ON u.id = uf.follower_id
           LEFT JOIN user_profiles up ON up.user_id = u.id
           WHERE uf.following_id = ?
           ORDER BY uf.created_at DESC, uf.follower_id DESC
           LIMIT ? OFFSET ?`,
      )
      .bind(userId, limit, offset)
      .all<{
        user_id: string;
        nickname: string;
        bio: string;
        avatar_url: string;
        followed_at: string;
      }>();
    return (res.results ?? []).map((r) => ({
      userId: r.user_id,
      nickname: r.nickname,
      bio: r.bio ?? '',
      avatarUrl: r.avatar_url ?? '',
      followedAt: r.followed_at,
    }));
  }, maxRecords);
}

async function fetchBlocksBatched(
  db: D1Database,
  userId: string,
  maxRecords: number,
) {
  return queryAllBatched(async (limit, offset) => {
    const res = await db
      .prepare(
        `SELECT u.id AS user_id,
                  u.nickname,
                  ub.created_at AS blocked_at
           FROM user_blocks ub
           JOIN users u ON u.id = ub.blocked_id
           WHERE ub.blocker_id = ?
           ORDER BY ub.created_at DESC, ub.blocked_id DESC
           LIMIT ? OFFSET ?`,
      )
      .bind(userId, limit, offset)
      .all<{
        user_id: string;
        nickname: string;
        blocked_at: string;
      }>();
    return (res.results ?? []).map((r) => ({
      userId: r.user_id,
      nickname: r.nickname,
      blockedAt: r.blocked_at,
    }));
  }, maxRecords);
}

async function fetchMutesBatched(
  db: D1Database,
  userId: string,
  nowIso: string,
  maxRecords: number,
) {
  return queryAllBatched(async (limit, offset) => {
    const res = await db
      .prepare(
        `SELECT u.id AS user_id,
                  u.nickname,
                  um.mute_notifications,
                  um.expires_at,
                  um.created_at AS muted_at
           FROM user_mutes um
           JOIN users u ON u.id = um.muted_id
           WHERE um.muter_id = ?
             AND (um.expires_at IS NULL OR um.expires_at > ?)
           ORDER BY um.created_at DESC, um.muted_id DESC
           LIMIT ? OFFSET ?`,
      )
      .bind(userId, nowIso, limit, offset)
      .all<{
        user_id: string;
        nickname: string;
        mute_notifications: number;
        expires_at: string | null;
        muted_at: string;
      }>();
    return (res.results ?? []).map((r) => ({
      userId: r.user_id,
      nickname: r.nickname,
      muteNotifications: r.mute_notifications !== 0,
      expiresAt: r.expires_at ?? null,
      mutedAt: r.muted_at,
    }));
  }, maxRecords);
}

async function fetchMutedWordsBatched(
  db: D1Database,
  userId: string,
  nowIso: string,
  maxRecords: number,
) {
  return queryAllBatched(async (limit, offset) => {
    const res = await db
      .prepare(
        `SELECT id, keyword, target, actor_scope, mute_notifications, expires_at, created_at
           FROM user_muted_words
           WHERE user_id = ?
             AND (expires_at IS NULL OR expires_at > ?)
           ORDER BY created_at DESC, id DESC
           LIMIT ? OFFSET ?`,
      )
      .bind(userId, nowIso, limit, offset)
      .all<{
        id: string;
        keyword: string;
        target: string;
        actor_scope: string;
        mute_notifications: number;
        expires_at: string | null;
        created_at: string;
      }>();
    return (res.results ?? []).map((r) => ({
      id: r.id,
      keyword: r.keyword,
      target: r.target,
      actorScope: r.actor_scope,
      muteNotifications: r.mute_notifications !== 0,
      expiresAt: r.expires_at ?? null,
      createdAt: r.created_at,
    }));
  }, maxRecords);
}

async function fetchListsAndMembersBatched(
  db: D1Database,
  userId: string,
  maxRecords: number,
) {
  const listsRes = await queryAllBatched(async (limit, offset) => {
    const res = await db
      .prepare(
        `SELECT id, name, description, created_at, updated_at
           FROM user_lists
           WHERE owner_id = ?
           ORDER BY created_at DESC, id DESC
           LIMIT ? OFFSET ?`,
      )
      .bind(userId, limit, offset)
      .all<{
        id: string;
        name: string;
        description: string;
        created_at: string;
        updated_at: string;
      }>();
    return (res.results ?? []).map((r) => ({
      id: r.id,
      name: r.name,
      description: r.description ?? '',
      createdAt: r.created_at,
      updatedAt: r.updated_at,
      members: [] as Array<{
        userId: string;
        nickname: string;
        addedAt: string;
      }>,
    }));
  }, maxRecords);

  const membersRes = await queryAllBatched(async (limit, offset) => {
    const res = await db
      .prepare(
        `SELECT ulm.list_id,
                  ulm.member_user_id,
                  u.nickname AS member_nickname,
                  ulm.added_at
           FROM user_list_members ulm
           JOIN user_lists ul ON ul.id = ulm.list_id
           JOIN users u ON u.id = ulm.member_user_id
           WHERE ul.owner_id = ?
           ORDER BY ulm.added_at DESC, ulm.list_id DESC, ulm.member_user_id DESC
           LIMIT ? OFFSET ?`,
      )
      .bind(userId, limit, offset)
      .all<{
        list_id: string;
        member_user_id: string;
        member_nickname: string;
        added_at: string;
      }>();
    return res.results ?? [];
  }, maxRecords);

  const listMap = new Map(listsRes.items.map((l) => [l.id, l]));
  for (const m of membersRes.items) {
    const target = listMap.get(m.list_id);
    if (target) {
      target.members.push({
        userId: m.member_user_id,
        nickname: m.member_nickname,
        addedAt: m.added_at,
      });
    }
  }

  return {
    lists: listsRes.items,
    listsTruncated: listsRes.truncated,
    membersCount: membersRes.items.length,
    membersTruncated: membersRes.truncated,
  };
}

export async function buildFullUserArchive(
  db: D1Database,
  userId: string,
  config: ExportRuntimeConfig,
  now = new Date(),
): Promise<PersonalDataArchive> {
  const nowIso = now.toISOString();
  const maxRecords = config.maxRecordsPerCategory;

  const [profileRow, notifPrefRow] = await Promise.all([
    db
      .prepare(
        `SELECT u.id, u.email, u.nickname, u.avatar_seed, u.created_at, u.updated_at,
                COALESCE(up.avatar_url, '') AS avatar_url,
                COALESCE(up.bio, '') AS bio,
                COALESCE(up.dm_policy, 'everyone') AS dm_policy,
                up.pinned_post_id,
                CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS is_official,
                COALESCE(oa.badge_label, '') AS official_badge
         FROM users u
         LEFT JOIN user_profiles up ON up.user_id = u.id
         LEFT JOIN official_accounts oa ON oa.user_id = u.id
         WHERE u.id = ?
         LIMIT 1`,
      )
      .bind(userId)
      .first<{
        id: string;
        email: string;
        nickname: string;
        avatar_seed: string;
        created_at: string;
        updated_at: string;
        avatar_url: string;
        bio: string;
        dm_policy: string;
        pinned_post_id: string | null;
        is_official: number;
        official_badge: string;
      }>(),
    db
      .prepare(
        `SELECT allow_like, allow_comment, allow_mention, allow_repost,
                allow_quote, allow_follow, only_from_following, updated_at
         FROM user_notification_preferences
         WHERE user_id = ?
         LIMIT 1`,
      )
      .bind(userId)
      .first<{
        allow_like: number;
        allow_comment: number;
        allow_mention: number;
        allow_repost: number;
        allow_quote: number;
        allow_follow: number;
        only_from_following: number;
        updated_at: string;
      }>(),
  ]);

  if (!profileRow) {
    throw new Error('User not found');
  }

  const postsRes = await queryAllBatched(async (limit, offset) => {
    const res = await db
      .prepare(
        `SELECT id, content, image_url, images_json, tags_json,
                  content_warning, is_sensitive, reply_policy, quoted_post_id,
                  likes_count, comments_count, created_at, updated_at, edited_at
           FROM posts
           WHERE author_id = ?
           ORDER BY created_at DESC, id DESC
           LIMIT ? OFFSET ?`,
      )
      .bind(userId, limit, offset)
      .all<{
        id: string;
        content: string;
        image_url: string;
        images_json: string;
        tags_json: string;
        content_warning: string;
        is_sensitive: number;
        reply_policy: string;
        quoted_post_id: string | null;
        likes_count: number;
        comments_count: number;
        created_at: string;
        updated_at: string;
        edited_at: string | null;
      }>();
    return (res.results ?? []).map((r) => ({
      id: r.id,
      content: r.content,
      tags: safeParseStringArray(r.tags_json),
      imageUrl: r.image_url ?? '',
      images: safeParseImagesArray(r.images_json),
      contentWarning: r.content_warning ?? '',
      isSensitive: r.is_sensitive !== 0,
      replyPolicy: r.reply_policy ?? 'everyone',
      quotedPostId: r.quoted_post_id ?? null,
      likesCount: r.likes_count ?? 0,
      commentsCount: r.comments_count ?? 0,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
      editedAt: r.edited_at ?? null,
    }));
  }, maxRecords);

  const editHistoryRes = await queryAllBatched(async (limit, offset) => {
    const res = await db
      .prepare(
        `SELECT id, post_id, previous_content, previous_image_url,
                  previous_images_json, previous_tags_json, edited_at
           FROM post_edit_history
           WHERE editor_id = ?
           ORDER BY edited_at DESC, id DESC
           LIMIT ? OFFSET ?`,
      )
      .bind(userId, limit, offset)
      .all<{
        id: string;
        post_id: string;
        previous_content: string;
        previous_image_url: string;
        previous_images_json: string;
        previous_tags_json: string;
        edited_at: string;
      }>();
    return (res.results ?? []).map((r) => ({
      id: r.id,
      postId: r.post_id,
      previousContent: r.previous_content,
      previousImageUrl: r.previous_image_url ?? '',
      previousImages: safeParseImagesArray(r.previous_images_json),
      previousTags: safeParseStringArray(r.previous_tags_json),
      editedAt: r.edited_at,
    }));
  }, maxRecords);

  const commentsRes = await queryAllBatched(async (limit, offset) => {
    const res = await db
      .prepare(
        `SELECT id, post_id, content, created_at
           FROM comments
           WHERE author_id = ?
           ORDER BY created_at DESC, id DESC
           LIMIT ? OFFSET ?`,
      )
      .bind(userId, limit, offset)
      .all<{
        id: string;
        post_id: string;
        content: string;
        created_at: string;
      }>();
    return (res.results ?? []).map((r) => ({
      id: r.id,
      postId: r.post_id,
      content: r.content,
      createdAt: r.created_at,
    }));
  }, maxRecords);

  const repliesRes = await queryAllBatched(async (limit, offset) => {
    const res = await db
      .prepare(
        `SELECT id, comment_id, post_id, reply_to_user_id, content, created_at
           FROM comment_replies
           WHERE author_id = ?
           ORDER BY created_at DESC, id DESC
           LIMIT ? OFFSET ?`,
      )
      .bind(userId, limit, offset)
      .all<{
        id: string;
        comment_id: string;
        post_id: string;
        reply_to_user_id: string | null;
        content: string;
        created_at: string;
      }>();
    return (res.results ?? []).map((r) => ({
      id: r.id,
      commentId: r.comment_id,
      postId: r.post_id,
      replyToUserId: r.reply_to_user_id ?? null,
      content: r.content,
      createdAt: r.created_at,
    }));
  }, maxRecords);

  const bookmarksRes = await queryAllBatched(async (limit, offset) => {
    const res = await db
      .prepare(
        `SELECT pb.post_id,
                  pb.created_at AS bookmarked_at,
                  p.author_id AS post_author_id,
                  u.nickname AS post_author_nickname,
                  p.created_at AS post_created_at
           FROM post_bookmarks pb
           LEFT JOIN posts p ON p.id = pb.post_id
           LEFT JOIN users u ON u.id = p.author_id
           WHERE pb.user_id = ?
           ORDER BY pb.created_at DESC, pb.post_id DESC
           LIMIT ? OFFSET ?`,
      )
      .bind(userId, limit, offset)
      .all<{
        post_id: string;
        bookmarked_at: string;
        post_author_id: string | null;
        post_author_nickname: string | null;
        post_created_at: string | null;
      }>();
    return (res.results ?? []).map((r) => ({
      postId: r.post_id,
      bookmarkedAt: r.bookmarked_at,
      postAuthorId: r.post_author_id ?? null,
      postAuthorNickname: r.post_author_nickname ?? null,
      postCreatedAt: r.post_created_at ?? null,
    }));
  }, maxRecords);

  const likesRes = await queryAllBatched(async (limit, offset) => {
    const res = await db
      .prepare(
        `SELECT post_id, created_at AS liked_at
           FROM post_likes
           WHERE user_id = ?
           ORDER BY created_at DESC, post_id DESC
           LIMIT ? OFFSET ?`,
      )
      .bind(userId, limit, offset)
      .all<{ post_id: string; liked_at: string }>();
    return (res.results ?? []).map((r) => ({
      postId: r.post_id,
      likedAt: r.liked_at,
    }));
  }, maxRecords);

  const repostsRes = await queryAllBatched(async (limit, offset) => {
    const res = await db
      .prepare(
        `SELECT post_id, created_at AS reposted_at
           FROM post_reposts
           WHERE user_id = ?
           ORDER BY created_at DESC, post_id DESC
           LIMIT ? OFFSET ?`,
      )
      .bind(userId, limit, offset)
      .all<{ post_id: string; reposted_at: string }>();
    return (res.results ?? []).map((r) => ({
      postId: r.post_id,
      repostedAt: r.reposted_at,
    }));
  }, maxRecords);

  const followsRes = await fetchFollowsBatched(db, userId, maxRecords);
  const followersRes = await fetchFollowersBatched(db, userId, maxRecords);
  const listsBundle = await fetchListsAndMembersBatched(db, userId, maxRecords);
  const blocksRes = await fetchBlocksBatched(db, userId, maxRecords);
  const mutesRes = await fetchMutesBatched(db, userId, nowIso, maxRecords);
  const mutedWordsRes = await fetchMutedWordsBatched(
    db,
    userId,
    nowIso,
    maxRecords,
  );

  const truncatedCategories: string[] = [];
  if (postsRes.truncated) truncatedCategories.push('posts');
  if (editHistoryRes.truncated) truncatedCategories.push('postEditHistory');
  if (commentsRes.truncated) truncatedCategories.push('comments');
  if (repliesRes.truncated) truncatedCategories.push('commentReplies');
  if (bookmarksRes.truncated) truncatedCategories.push('bookmarks');
  if (likesRes.truncated) truncatedCategories.push('likes');
  if (repostsRes.truncated) truncatedCategories.push('reposts');
  if (followsRes.truncated) truncatedCategories.push('follows');
  if (followersRes.truncated) truncatedCategories.push('followers');
  if (listsBundle.listsTruncated) truncatedCategories.push('lists');
  if (listsBundle.membersTruncated) truncatedCategories.push('listMembers');
  if (blocksRes.truncated) truncatedCategories.push('blocks');
  if (mutesRes.truncated) truncatedCategories.push('mutes');
  if (mutedWordsRes.truncated) truncatedCategories.push('mutedWords');

  const totalRecords =
    postsRes.items.length +
    editHistoryRes.items.length +
    commentsRes.items.length +
    repliesRes.items.length +
    bookmarksRes.items.length +
    likesRes.items.length +
    repostsRes.items.length +
    followsRes.items.length +
    followersRes.items.length +
    listsBundle.lists.length +
    listsBundle.membersCount +
    blocksRes.items.length +
    mutesRes.items.length +
    mutedWordsRes.items.length;

  return {
    schemaVersion: EXPORT_SCHEMA_VERSION,
    exportedAt: nowIso,
    truncated: truncatedCategories.length > 0,
    limits: {
      batchSize: EXPORT_BATCH_SIZE,
      maxRecordsPerCategory: maxRecords,
    },
    summary: {
      posts: postsRes.items.length,
      postEditHistory: editHistoryRes.items.length,
      comments: commentsRes.items.length,
      commentReplies: repliesRes.items.length,
      bookmarks: bookmarksRes.items.length,
      likes: likesRes.items.length,
      reposts: repostsRes.items.length,
      follows: followsRes.items.length,
      followers: followersRes.items.length,
      lists: listsBundle.lists.length,
      listMembers: listsBundle.membersCount,
      blocks: blocksRes.items.length,
      mutes: mutesRes.items.length,
      mutedWords: mutedWordsRes.items.length,
      totalRecords,
      truncatedCategories,
    },
    account: {
      profile: {
        id: profileRow.id,
        email: profileRow.email,
        nickname: profileRow.nickname,
        avatarSeed: profileRow.avatar_seed,
        avatarUrl: profileRow.avatar_url ?? '',
        bio: profileRow.bio ?? '',
        pinnedPostId: profileRow.pinned_post_id ?? null,
        isOfficial: profileRow.is_official !== 0,
        officialBadge: profileRow.official_badge ?? '',
        createdAt: profileRow.created_at,
        updatedAt: profileRow.updated_at,
      },
      preferences: {
        dmPolicy: normalizeDmPolicy(profileRow.dm_policy),
        notifications: {
          allowLike: notifPrefRow ? notifPrefRow.allow_like !== 0 : true,
          allowComment: notifPrefRow ? notifPrefRow.allow_comment !== 0 : true,
          allowMention: notifPrefRow ? notifPrefRow.allow_mention !== 0 : true,
          allowRepost: notifPrefRow ? notifPrefRow.allow_repost !== 0 : true,
          allowQuote: notifPrefRow ? notifPrefRow.allow_quote !== 0 : true,
          allowFollow: notifPrefRow ? notifPrefRow.allow_follow !== 0 : true,
          onlyFromFollowing: notifPrefRow
            ? notifPrefRow.only_from_following !== 0
            : false,
          updatedAt: notifPrefRow?.updated_at ?? null,
        },
      },
    },
    content: {
      posts: postsRes.items,
      postEditHistory: editHistoryRes.items,
      comments: commentsRes.items,
      commentReplies: repliesRes.items,
      bookmarks: bookmarksRes.items,
      likes: likesRes.items,
      reposts: repostsRes.items,
    },
    social: {
      follows: followsRes.items,
      followers: followersRes.items,
      lists: listsBundle.lists,
    },
    safety: {
      blocks: blocksRes.items,
      mutes: mutesRes.items,
      mutedWords: mutedWordsRes.items,
    },
  };
}

export async function buildCategoryCsv(
  db: D1Database,
  userId: string,
  category: ExportCsvCategory,
  config: ExportRuntimeConfig,
  now = new Date(),
): Promise<{ csv: string; recordCount: number; truncated: boolean }> {
  const nowIso = now.toISOString();
  const maxRecords = config.maxRecordsPerCategory;

  switch (category) {
    case 'follows': {
      const res = await fetchFollowsBatched(db, userId, maxRecords);
      const csv = serializeCsv(
        ['user_id', 'nickname', 'bio', 'followed_at'],
        res.items.map((item) => [
          item.userId,
          item.nickname,
          item.bio,
          item.followedAt,
        ]),
      );
      return {
        csv,
        recordCount: res.items.length,
        truncated: res.truncated,
      };
    }

    case 'blocks': {
      const res = await fetchBlocksBatched(db, userId, maxRecords);
      const csv = serializeCsv(
        ['user_id', 'nickname', 'blocked_at'],
        res.items.map((item) => [item.userId, item.nickname, item.blockedAt]),
      );
      return {
        csv,
        recordCount: res.items.length,
        truncated: res.truncated,
      };
    }

    case 'mutes': {
      const res = await fetchMutesBatched(db, userId, nowIso, maxRecords);
      const csv = serializeCsv(
        ['user_id', 'nickname', 'mute_notifications', 'expires_at', 'muted_at'],
        res.items.map((item) => [
          item.userId,
          item.nickname,
          item.muteNotifications ? 'true' : 'false',
          item.expiresAt ?? '',
          item.mutedAt,
        ]),
      );
      return {
        csv,
        recordCount: res.items.length,
        truncated: res.truncated,
      };
    }

    case 'muted_words': {
      const res = await fetchMutedWordsBatched(db, userId, nowIso, maxRecords);
      const csv = serializeCsv(
        [
          'keyword',
          'target',
          'actor_scope',
          'mute_notifications',
          'expires_at',
          'created_at',
        ],
        res.items.map((item) => [
          item.keyword,
          item.target,
          item.actorScope,
          item.muteNotifications ? 'true' : 'false',
          item.expiresAt ?? '',
          item.createdAt,
        ]),
      );
      return {
        csv,
        recordCount: res.items.length,
        truncated: res.truncated,
      };
    }

    case 'lists': {
      const bundle = await fetchListsAndMembersBatched(db, userId, maxRecords);
      const rows: Array<Array<string>> = [];
      for (const list of bundle.lists) {
        if (list.members.length === 0) {
          rows.push([list.id, list.name, list.description, '', '', '']);
        } else {
          for (const member of list.members) {
            rows.push([
              list.id,
              list.name,
              list.description,
              member.userId,
              member.nickname,
              member.addedAt,
            ]);
          }
        }
      }
      const csv = serializeCsv(
        [
          'list_id',
          'list_name',
          'list_description',
          'member_user_id',
          'member_nickname',
          'added_at',
        ],
        rows,
      );
      return {
        csv,
        recordCount: rows.length,
        truncated: bundle.listsTruncated || bundle.membersTruncated,
      };
    }
  }
}
