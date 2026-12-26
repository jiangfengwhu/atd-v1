import type {
  D1Database,
  D1PreparedStatement,
} from '@cloudflare/workers-types';
import { serializeCsv } from './csv';
import { type DmPolicy, normalizeDmPolicy } from './dm-privacy';
import {
  type MutedWordAction,
  type MutedWordContext,
  normalizeMutedWordAction,
  parseMutedWordContexts,
} from './safety';
import {
  computeWindowStartIso,
  evaluateSlidingWindowRateLimit,
} from './sliding-window-rate-limit';

export const EXPORT_SCHEMA_VERSION = '1.0';
export const EXPORT_BATCH_SIZE = 200;
export const EXPORT_MAX_CONCURRENCY = 4;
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
      pinnedPostIds: string[];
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
      action: MutedWordAction;
      contexts: MutedWordContext[];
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

export interface KeysetQuerySpec<TRow, TItem, TCursor> {
  preparePage: (limit: number, cursor: TCursor | null) => D1PreparedStatement;
  getCursor: (row: TRow) => TCursor;
  mapRow: (row: TRow) => TItem;
}

export interface ArchiveBuildOptions {
  batchSize?: number;
  maxConcurrency?: number;
}

/**
 * Runs async tasks with a bounded concurrency cap while preserving result order.
 */
export async function runWithConcurrency<T>(
  tasks: Array<() => Promise<T>>,
  maxConcurrency = EXPORT_MAX_CONCURRENCY,
): Promise<T[]> {
  if (tasks.length === 0) return [];
  const concurrency = Math.max(1, Math.min(maxConcurrency, tasks.length));
  const results = new Array<T>(tasks.length);
  let nextIndex = 0;

  async function worker() {
    while (true) {
      const current = nextIndex;
      if (current >= tasks.length) return;
      nextIndex += 1;
      results[current] = await tasks[current]();
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  return results;
}

/**
 * Fetches all rows for a deterministic keyset-paginated query in batches of
 * `batchSize`, stopping cleanly at `maxRecords` and reporting whether more
 * records exist beyond the cap.
 *
 * When `initialRows` is supplied (from a batched first-page query), page 1 is
 * consumed without issuing an additional D1 round-trip.
 */
export async function queryAllByKeyset<TRow, TItem, TCursor>(
  spec: KeysetQuerySpec<TRow, TItem, TCursor>,
  maxRecords: number,
  batchSize = EXPORT_BATCH_SIZE,
  initialRows?: TRow[],
): Promise<BatchedQueryResult<TItem>> {
  const items: TItem[] = [];
  let cursor: TCursor | null = null;
  let pendingInitialRows = initialRows;

  while (items.length < maxRecords) {
    const remaining = maxRecords - items.length;
    const pageLimit = Math.min(batchSize, remaining);

    let rows: TRow[];
    if (pendingInitialRows !== undefined) {
      rows = pendingInitialRows;
      pendingInitialRows = undefined;
    } else {
      // Request one extra row to detect truncation or continuation accurately.
      const res = await spec.preparePage(pageLimit + 1, cursor).all<TRow>();
      rows = res.results ?? [];
    }

    if (rows.length === 0) {
      return { items, truncated: false };
    }

    if (rows.length > pageLimit) {
      const pageRows = rows.slice(0, pageLimit);
      for (const row of pageRows) {
        items.push(spec.mapRow(row));
      }
      if (items.length >= maxRecords) {
        return { items, truncated: true };
      }
      cursor = spec.getCursor(pageRows[pageRows.length - 1]);
      continue;
    }

    for (const row of rows) {
      items.push(spec.mapRow(row));
    }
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
  const windowStartIso = computeWindowStartIso(nowMs, windowSeconds);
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

  const timestamps = (recent.results ?? []).map((row) => row.created_at);
  const evaluation = evaluateSlidingWindowRateLimit(
    timestamps,
    windowSeconds,
    maxPerWindow,
    nowMs,
  );

  return {
    ...evaluation,
    lastExportAt:
      timestamps.length > 0 ? timestamps[timestamps.length - 1] : null,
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

type Cursor2 = readonly [string, string];
type Cursor3 = readonly [string, string, string];

interface FollowExportRow {
  user_id: string;
  nickname: string;
  bio: string;
  avatar_url: string;
  followed_at: string;
}

interface BlockExportRow {
  user_id: string;
  nickname: string;
  blocked_at: string;
}

interface MuteExportRow {
  user_id: string;
  nickname: string;
  mute_notifications: number;
  expires_at: string | null;
  muted_at: string;
}

interface MutedWordExportRow {
  id: string;
  keyword: string;
  target: string;
  actor_scope: string;
  action?: string | null;
  contexts?: string | null;
  mute_notifications: number;
  expires_at: string | null;
  created_at: string;
}

interface ListExportRow {
  id: string;
  name: string;
  description: string;
  created_at: string;
  updated_at: string;
}

interface ListMemberExportRow {
  list_id: string;
  member_user_id: string;
  member_nickname: string;
  added_at: string;
}

interface PostExportRow {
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
}

interface EditHistoryExportRow {
  id: string;
  post_id: string;
  previous_content: string;
  previous_image_url: string;
  previous_images_json: string;
  previous_tags_json: string;
  edited_at: string;
}

interface CommentExportRow {
  id: string;
  post_id: string;
  content: string;
  created_at: string;
}

interface CommentReplyExportRow {
  id: string;
  comment_id: string;
  post_id: string;
  reply_to_user_id: string | null;
  content: string;
  created_at: string;
}

interface BookmarkExportRow {
  post_id: string;
  bookmarked_at: string;
  post_author_id: string | null;
  post_author_nickname: string | null;
  post_created_at: string | null;
}

interface LikeExportRow {
  post_id: string;
  liked_at: string;
}

interface RepostExportRow {
  post_id: string;
  reposted_at: string;
}

function createFollowsSpec(
  db: D1Database,
  userId: string,
): KeysetQuerySpec<
  FollowExportRow,
  PersonalDataArchive['social']['follows'][number],
  Cursor2
> {
  return {
    preparePage: (limit, cursor) => {
      if (cursor) {
        return db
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
               AND (uf.created_at, uf.following_id) < (?, ?)
             ORDER BY uf.created_at DESC, uf.following_id DESC
             LIMIT ?`,
          )
          .bind(userId, cursor[0], cursor[1], limit);
      }
      return db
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
           LIMIT ?`,
        )
        .bind(userId, limit);
    },
    getCursor: (r) => [r.followed_at, r.user_id],
    mapRow: (r) => ({
      userId: r.user_id,
      nickname: r.nickname,
      bio: r.bio ?? '',
      avatarUrl: r.avatar_url ?? '',
      followedAt: r.followed_at,
    }),
  };
}

function createFollowersSpec(
  db: D1Database,
  userId: string,
): KeysetQuerySpec<
  FollowExportRow,
  PersonalDataArchive['social']['followers'][number],
  Cursor2
> {
  return {
    preparePage: (limit, cursor) => {
      if (cursor) {
        return db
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
               AND (uf.created_at, uf.follower_id) < (?, ?)
             ORDER BY uf.created_at DESC, uf.follower_id DESC
             LIMIT ?`,
          )
          .bind(userId, cursor[0], cursor[1], limit);
      }
      return db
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
           LIMIT ?`,
        )
        .bind(userId, limit);
    },
    getCursor: (r) => [r.followed_at, r.user_id],
    mapRow: (r) => ({
      userId: r.user_id,
      nickname: r.nickname,
      bio: r.bio ?? '',
      avatarUrl: r.avatar_url ?? '',
      followedAt: r.followed_at,
    }),
  };
}

function createBlocksSpec(
  db: D1Database,
  userId: string,
): KeysetQuerySpec<
  BlockExportRow,
  PersonalDataArchive['safety']['blocks'][number],
  Cursor2
> {
  return {
    preparePage: (limit, cursor) => {
      if (cursor) {
        return db
          .prepare(
            `SELECT u.id AS user_id,
                    u.nickname,
                    ub.created_at AS blocked_at
             FROM user_blocks ub
             JOIN users u ON u.id = ub.blocked_id
             WHERE ub.blocker_id = ?
               AND (ub.created_at, ub.blocked_id) < (?, ?)
             ORDER BY ub.created_at DESC, ub.blocked_id DESC
             LIMIT ?`,
          )
          .bind(userId, cursor[0], cursor[1], limit);
      }
      return db
        .prepare(
          `SELECT u.id AS user_id,
                  u.nickname,
                  ub.created_at AS blocked_at
           FROM user_blocks ub
           JOIN users u ON u.id = ub.blocked_id
           WHERE ub.blocker_id = ?
           ORDER BY ub.created_at DESC, ub.blocked_id DESC
           LIMIT ?`,
        )
        .bind(userId, limit);
    },
    getCursor: (r) => [r.blocked_at, r.user_id],
    mapRow: (r) => ({
      userId: r.user_id,
      nickname: r.nickname,
      blockedAt: r.blocked_at,
    }),
  };
}

function createMutesSpec(
  db: D1Database,
  userId: string,
  nowIso: string,
): KeysetQuerySpec<
  MuteExportRow,
  PersonalDataArchive['safety']['mutes'][number],
  Cursor2
> {
  return {
    preparePage: (limit, cursor) => {
      if (cursor) {
        return db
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
               AND (um.created_at, um.muted_id) < (?, ?)
             ORDER BY um.created_at DESC, um.muted_id DESC
             LIMIT ?`,
          )
          .bind(userId, nowIso, cursor[0], cursor[1], limit);
      }
      return db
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
           LIMIT ?`,
        )
        .bind(userId, nowIso, limit);
    },
    getCursor: (r) => [r.muted_at, r.user_id],
    mapRow: (r) => ({
      userId: r.user_id,
      nickname: r.nickname,
      muteNotifications: r.mute_notifications !== 0,
      expiresAt: r.expires_at ?? null,
      mutedAt: r.muted_at,
    }),
  };
}

function createMutedWordsSpec(
  db: D1Database,
  userId: string,
  nowIso: string,
): KeysetQuerySpec<
  MutedWordExportRow,
  PersonalDataArchive['safety']['mutedWords'][number],
  Cursor2
> {
  return {
    preparePage: (limit, cursor) => {
      if (cursor) {
        return db
          .prepare(
            `SELECT id, keyword, target, actor_scope, action, contexts, mute_notifications, expires_at, created_at
             FROM user_muted_words
             WHERE user_id = ?
               AND (expires_at IS NULL OR expires_at > ?)
               AND (created_at, id) < (?, ?)
             ORDER BY created_at DESC, id DESC
             LIMIT ?`,
          )
          .bind(userId, nowIso, cursor[0], cursor[1], limit);
      }
      return db
        .prepare(
          `SELECT id, keyword, target, actor_scope, action, contexts, mute_notifications, expires_at, created_at
           FROM user_muted_words
           WHERE user_id = ?
             AND (expires_at IS NULL OR expires_at > ?)
           ORDER BY created_at DESC, id DESC
           LIMIT ?`,
        )
        .bind(userId, nowIso, limit);
    },
    getCursor: (r) => [r.created_at, r.id],
    mapRow: (r) => ({
      id: r.id,
      keyword: r.keyword,
      target: r.target,
      actorScope: r.actor_scope,
      action: normalizeMutedWordAction(r.action),
      contexts: parseMutedWordContexts(r.contexts),
      muteNotifications: r.mute_notifications !== 0,
      expiresAt: r.expires_at ?? null,
      createdAt: r.created_at,
    }),
  };
}

function createListsSpec(
  db: D1Database,
  userId: string,
): KeysetQuerySpec<
  ListExportRow,
  PersonalDataArchive['social']['lists'][number],
  Cursor2
> {
  return {
    preparePage: (limit, cursor) => {
      if (cursor) {
        return db
          .prepare(
            `SELECT id, name, description, created_at, updated_at
             FROM user_lists
             WHERE owner_id = ?
               AND (created_at, id) < (?, ?)
             ORDER BY created_at DESC, id DESC
             LIMIT ?`,
          )
          .bind(userId, cursor[0], cursor[1], limit);
      }
      return db
        .prepare(
          `SELECT id, name, description, created_at, updated_at
           FROM user_lists
           WHERE owner_id = ?
           ORDER BY created_at DESC, id DESC
           LIMIT ?`,
        )
        .bind(userId, limit);
    },
    getCursor: (r) => [r.created_at, r.id],
    mapRow: (r) => ({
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
    }),
  };
}

function createListMembersSpec(
  db: D1Database,
  userId: string,
): KeysetQuerySpec<ListMemberExportRow, ListMemberExportRow, Cursor3> {
  return {
    preparePage: (limit, cursor) => {
      if (cursor) {
        return db
          .prepare(
            `SELECT ulm.list_id,
                    ulm.member_user_id,
                    u.nickname AS member_nickname,
                    ulm.added_at
             FROM user_list_members ulm
             JOIN user_lists ul ON ul.id = ulm.list_id
             JOIN users u ON u.id = ulm.member_user_id
             WHERE ul.owner_id = ?
               AND (ulm.added_at, ulm.list_id, ulm.member_user_id) < (?, ?, ?)
             ORDER BY ulm.added_at DESC, ulm.list_id DESC, ulm.member_user_id DESC
             LIMIT ?`,
          )
          .bind(userId, cursor[0], cursor[1], cursor[2], limit);
      }
      return db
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
           LIMIT ?`,
        )
        .bind(userId, limit);
    },
    getCursor: (r) => [r.added_at, r.list_id, r.member_user_id],
    mapRow: (r) => r,
  };
}

function createPostsSpec(
  db: D1Database,
  userId: string,
): KeysetQuerySpec<
  PostExportRow,
  PersonalDataArchive['content']['posts'][number],
  Cursor2
> {
  return {
    preparePage: (limit, cursor) => {
      if (cursor) {
        return db
          .prepare(
            `SELECT id, content, image_url, images_json, tags_json,
                    content_warning, is_sensitive, reply_policy, quoted_post_id,
                    likes_count, comments_count, created_at, updated_at, edited_at
             FROM posts
             WHERE author_id = ?
               AND (created_at, id) < (?, ?)
             ORDER BY created_at DESC, id DESC
             LIMIT ?`,
          )
          .bind(userId, cursor[0], cursor[1], limit);
      }
      return db
        .prepare(
          `SELECT id, content, image_url, images_json, tags_json,
                  content_warning, is_sensitive, reply_policy, quoted_post_id,
                  likes_count, comments_count, created_at, updated_at, edited_at
           FROM posts
           WHERE author_id = ?
           ORDER BY created_at DESC, id DESC
           LIMIT ?`,
        )
        .bind(userId, limit);
    },
    getCursor: (r) => [r.created_at, r.id],
    mapRow: (r) => ({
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
    }),
  };
}

function createEditHistorySpec(
  db: D1Database,
  userId: string,
): KeysetQuerySpec<
  EditHistoryExportRow,
  PersonalDataArchive['content']['postEditHistory'][number],
  Cursor2
> {
  return {
    preparePage: (limit, cursor) => {
      if (cursor) {
        return db
          .prepare(
            `SELECT id, post_id, previous_content, previous_image_url,
                    previous_images_json, previous_tags_json, edited_at
             FROM post_edit_history
             WHERE editor_id = ?
               AND (edited_at, id) < (?, ?)
             ORDER BY edited_at DESC, id DESC
             LIMIT ?`,
          )
          .bind(userId, cursor[0], cursor[1], limit);
      }
      return db
        .prepare(
          `SELECT id, post_id, previous_content, previous_image_url,
                  previous_images_json, previous_tags_json, edited_at
           FROM post_edit_history
           WHERE editor_id = ?
           ORDER BY edited_at DESC, id DESC
           LIMIT ?`,
        )
        .bind(userId, limit);
    },
    getCursor: (r) => [r.edited_at, r.id],
    mapRow: (r) => ({
      id: r.id,
      postId: r.post_id,
      previousContent: r.previous_content,
      previousImageUrl: r.previous_image_url ?? '',
      previousImages: safeParseImagesArray(r.previous_images_json),
      previousTags: safeParseStringArray(r.previous_tags_json),
      editedAt: r.edited_at,
    }),
  };
}

function createCommentsSpec(
  db: D1Database,
  userId: string,
): KeysetQuerySpec<
  CommentExportRow,
  PersonalDataArchive['content']['comments'][number],
  Cursor2
> {
  return {
    preparePage: (limit, cursor) => {
      if (cursor) {
        return db
          .prepare(
            `SELECT id, post_id, content, created_at
             FROM comments
             WHERE author_id = ?
               AND (created_at, id) < (?, ?)
             ORDER BY created_at DESC, id DESC
             LIMIT ?`,
          )
          .bind(userId, cursor[0], cursor[1], limit);
      }
      return db
        .prepare(
          `SELECT id, post_id, content, created_at
           FROM comments
           WHERE author_id = ?
           ORDER BY created_at DESC, id DESC
           LIMIT ?`,
        )
        .bind(userId, limit);
    },
    getCursor: (r) => [r.created_at, r.id],
    mapRow: (r) => ({
      id: r.id,
      postId: r.post_id,
      content: r.content,
      createdAt: r.created_at,
    }),
  };
}

function createCommentRepliesSpec(
  db: D1Database,
  userId: string,
): KeysetQuerySpec<
  CommentReplyExportRow,
  PersonalDataArchive['content']['commentReplies'][number],
  Cursor2
> {
  return {
    preparePage: (limit, cursor) => {
      if (cursor) {
        return db
          .prepare(
            `SELECT id, comment_id, post_id, reply_to_user_id, content, created_at
             FROM comment_replies
             WHERE author_id = ?
               AND (created_at, id) < (?, ?)
             ORDER BY created_at DESC, id DESC
             LIMIT ?`,
          )
          .bind(userId, cursor[0], cursor[1], limit);
      }
      return db
        .prepare(
          `SELECT id, comment_id, post_id, reply_to_user_id, content, created_at
           FROM comment_replies
           WHERE author_id = ?
           ORDER BY created_at DESC, id DESC
           LIMIT ?`,
        )
        .bind(userId, limit);
    },
    getCursor: (r) => [r.created_at, r.id],
    mapRow: (r) => ({
      id: r.id,
      commentId: r.comment_id,
      postId: r.post_id,
      replyToUserId: r.reply_to_user_id ?? null,
      content: r.content,
      createdAt: r.created_at,
    }),
  };
}

function createBookmarksSpec(
  db: D1Database,
  userId: string,
): KeysetQuerySpec<
  BookmarkExportRow,
  PersonalDataArchive['content']['bookmarks'][number],
  Cursor2
> {
  return {
    preparePage: (limit, cursor) => {
      if (cursor) {
        return db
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
               AND (pb.created_at, pb.post_id) < (?, ?)
             ORDER BY pb.created_at DESC, pb.post_id DESC
             LIMIT ?`,
          )
          .bind(userId, cursor[0], cursor[1], limit);
      }
      return db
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
           LIMIT ?`,
        )
        .bind(userId, limit);
    },
    getCursor: (r) => [r.bookmarked_at, r.post_id],
    mapRow: (r) => ({
      postId: r.post_id,
      bookmarkedAt: r.bookmarked_at,
      postAuthorId: r.post_author_id ?? null,
      postAuthorNickname: r.post_author_nickname ?? null,
      postCreatedAt: r.post_created_at ?? null,
    }),
  };
}

function createLikesSpec(
  db: D1Database,
  userId: string,
): KeysetQuerySpec<
  LikeExportRow,
  PersonalDataArchive['content']['likes'][number],
  Cursor2
> {
  return {
    preparePage: (limit, cursor) => {
      if (cursor) {
        return db
          .prepare(
            `SELECT post_id, created_at AS liked_at
             FROM post_likes
             WHERE user_id = ?
               AND (created_at, post_id) < (?, ?)
             ORDER BY created_at DESC, post_id DESC
             LIMIT ?`,
          )
          .bind(userId, cursor[0], cursor[1], limit);
      }
      return db
        .prepare(
          `SELECT post_id, created_at AS liked_at
           FROM post_likes
           WHERE user_id = ?
           ORDER BY created_at DESC, post_id DESC
           LIMIT ?`,
        )
        .bind(userId, limit);
    },
    getCursor: (r) => [r.liked_at, r.post_id],
    mapRow: (r) => ({
      postId: r.post_id,
      likedAt: r.liked_at,
    }),
  };
}

function createRepostsSpec(
  db: D1Database,
  userId: string,
): KeysetQuerySpec<
  RepostExportRow,
  PersonalDataArchive['content']['reposts'][number],
  Cursor2
> {
  return {
    preparePage: (limit, cursor) => {
      if (cursor) {
        return db
          .prepare(
            `SELECT post_id, created_at AS reposted_at
             FROM post_reposts
             WHERE user_id = ?
               AND (created_at, post_id) < (?, ?)
             ORDER BY created_at DESC, post_id DESC
             LIMIT ?`,
          )
          .bind(userId, cursor[0], cursor[1], limit);
      }
      return db
        .prepare(
          `SELECT post_id, created_at AS reposted_at
           FROM post_reposts
           WHERE user_id = ?
           ORDER BY created_at DESC, post_id DESC
           LIMIT ?`,
        )
        .bind(userId, limit);
    },
    getCursor: (r) => [r.reposted_at, r.post_id],
    mapRow: (r) => ({
      postId: r.post_id,
      repostedAt: r.reposted_at,
    }),
  };
}

function attachMembersToLists(
  lists: PersonalDataArchive['social']['lists'],
  members: ListMemberExportRow[],
) {
  const listMap = new Map(lists.map((l) => [l.id, l]));
  for (const m of members) {
    const target = listMap.get(m.list_id);
    if (target) {
      target.members.push({
        userId: m.member_user_id,
        nickname: m.member_nickname,
        addedAt: m.added_at,
      });
    }
  }
}

async function fetchFollowsBatched(
  db: D1Database,
  userId: string,
  maxRecords: number,
  batchSize = EXPORT_BATCH_SIZE,
) {
  return queryAllByKeyset(createFollowsSpec(db, userId), maxRecords, batchSize);
}

async function fetchBlocksBatched(
  db: D1Database,
  userId: string,
  maxRecords: number,
  batchSize = EXPORT_BATCH_SIZE,
) {
  return queryAllByKeyset(createBlocksSpec(db, userId), maxRecords, batchSize);
}

async function fetchMutesBatched(
  db: D1Database,
  userId: string,
  nowIso: string,
  maxRecords: number,
  batchSize = EXPORT_BATCH_SIZE,
) {
  return queryAllByKeyset(
    createMutesSpec(db, userId, nowIso),
    maxRecords,
    batchSize,
  );
}

async function fetchMutedWordsBatched(
  db: D1Database,
  userId: string,
  nowIso: string,
  maxRecords: number,
  batchSize = EXPORT_BATCH_SIZE,
) {
  return queryAllByKeyset(
    createMutedWordsSpec(db, userId, nowIso),
    maxRecords,
    batchSize,
  );
}

async function fetchListsAndMembersBatched(
  db: D1Database,
  userId: string,
  maxRecords: number,
  batchSize = EXPORT_BATCH_SIZE,
  maxConcurrency = EXPORT_MAX_CONCURRENCY,
) {
  const listsSpec = createListsSpec(db, userId);
  const membersSpec = createListMembersSpec(db, userId);
  const firstPageLimit = Math.min(batchSize, maxRecords);

  const [listsFirstBatch, membersFirstBatch] = await db.batch([
    listsSpec.preparePage(firstPageLimit + 1, null),
    membersSpec.preparePage(firstPageLimit + 1, null),
  ]);

  const listsInitialRows = (listsFirstBatch?.results ?? []) as ListExportRow[];
  const membersInitialRows = (membersFirstBatch?.results ??
    []) as ListMemberExportRow[];

  const [listsRes, membersRes] = await runWithConcurrency<
    | BatchedQueryResult<PersonalDataArchive['social']['lists'][number]>
    | BatchedQueryResult<ListMemberExportRow>
  >(
    [
      () =>
        queryAllByKeyset(listsSpec, maxRecords, batchSize, listsInitialRows),
      () =>
        queryAllByKeyset(
          membersSpec,
          maxRecords,
          batchSize,
          membersInitialRows,
        ),
    ],
    maxConcurrency,
  );

  const typedListsRes = listsRes as BatchedQueryResult<
    PersonalDataArchive['social']['lists'][number]
  >;
  const typedMembersRes = membersRes as BatchedQueryResult<ListMemberExportRow>;

  attachMembersToLists(typedListsRes.items, typedMembersRes.items);

  return {
    lists: typedListsRes.items,
    listsTruncated: typedListsRes.truncated,
    membersCount: typedMembersRes.items.length,
    membersTruncated: typedMembersRes.truncated,
  };
}

export async function buildFullUserArchive(
  db: D1Database,
  userId: string,
  config: ExportRuntimeConfig,
  now = new Date(),
  options?: ArchiveBuildOptions,
): Promise<PersonalDataArchive> {
  const nowIso = now.toISOString();
  const maxRecords = config.maxRecordsPerCategory;
  const batchSize = Math.max(1, options?.batchSize ?? EXPORT_BATCH_SIZE);
  const maxConcurrency = Math.max(
    1,
    options?.maxConcurrency ?? EXPORT_MAX_CONCURRENCY,
  );

  // Round-trip 1: fetch account profile, pinned posts, and notification preferences in a single D1 batch.
  const [profileBatchRes, notifPrefBatchRes, pinnedPostsBatchRes] =
    await db.batch([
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
        .bind(userId),
      db
        .prepare(
          `SELECT allow_like, allow_comment, allow_mention, allow_repost,
                allow_quote, allow_follow, only_from_following, updated_at
         FROM user_notification_preferences
         WHERE user_id = ?
         LIMIT 1`,
        )
        .bind(userId),
      db
        .prepare(
          `SELECT upp.post_id
         FROM user_pinned_posts upp
         JOIN posts p ON p.id = upp.post_id AND p.author_id = upp.user_id
         WHERE upp.user_id = ?
         ORDER BY upp.pin_order ASC, upp.pinned_at DESC`,
        )
        .bind(userId),
    ]);

  const pinnedPostRows = (pinnedPostsBatchRes?.results ?? []) as Array<{
    post_id: string;
  }>;
  const exportedPinnedPostIds = pinnedPostRows.map((row) => row.post_id);

  const profileRow = (profileBatchRes?.results?.[0] ?? null) as {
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
  } | null;

  const notifPrefRow = (notifPrefBatchRes?.results?.[0] ?? null) as {
    allow_like: number;
    allow_comment: number;
    allow_mention: number;
    allow_repost: number;
    allow_quote: number;
    allow_follow: number;
    only_from_following: number;
    updated_at: string;
  } | null;

  if (!profileRow) {
    throw new Error('User not found');
  }

  const postsSpec = createPostsSpec(db, userId);
  const editHistorySpec = createEditHistorySpec(db, userId);
  const commentsSpec = createCommentsSpec(db, userId);
  const repliesSpec = createCommentRepliesSpec(db, userId);
  const bookmarksSpec = createBookmarksSpec(db, userId);
  const likesSpec = createLikesSpec(db, userId);
  const repostsSpec = createRepostsSpec(db, userId);
  const followsSpec = createFollowsSpec(db, userId);
  const followersSpec = createFollowersSpec(db, userId);
  const listsSpec = createListsSpec(db, userId);
  const listMembersSpec = createListMembersSpec(db, userId);
  const blocksSpec = createBlocksSpec(db, userId);
  const mutesSpec = createMutesSpec(db, userId, nowIso);
  const mutedWordsSpec = createMutedWordsSpec(db, userId, nowIso);

  // Round-trip 2: batch the first page of all 14 independent categories together.
  const firstPageLimit = Math.min(batchSize, maxRecords);
  const firstPageQueryLimit = firstPageLimit + 1;
  const firstPageBatch = await db.batch([
    postsSpec.preparePage(firstPageQueryLimit, null),
    editHistorySpec.preparePage(firstPageQueryLimit, null),
    commentsSpec.preparePage(firstPageQueryLimit, null),
    repliesSpec.preparePage(firstPageQueryLimit, null),
    bookmarksSpec.preparePage(firstPageQueryLimit, null),
    likesSpec.preparePage(firstPageQueryLimit, null),
    repostsSpec.preparePage(firstPageQueryLimit, null),
    followsSpec.preparePage(firstPageQueryLimit, null),
    followersSpec.preparePage(firstPageQueryLimit, null),
    listsSpec.preparePage(firstPageQueryLimit, null),
    listMembersSpec.preparePage(firstPageQueryLimit, null),
    blocksSpec.preparePage(firstPageQueryLimit, null),
    mutesSpec.preparePage(firstPageQueryLimit, null),
    mutedWordsSpec.preparePage(firstPageQueryLimit, null),
  ]);

  let postsRes!: BatchedQueryResult<
    PersonalDataArchive['content']['posts'][number]
  >;
  let editHistoryRes!: BatchedQueryResult<
    PersonalDataArchive['content']['postEditHistory'][number]
  >;
  let commentsRes!: BatchedQueryResult<
    PersonalDataArchive['content']['comments'][number]
  >;
  let repliesRes!: BatchedQueryResult<
    PersonalDataArchive['content']['commentReplies'][number]
  >;
  let bookmarksRes!: BatchedQueryResult<
    PersonalDataArchive['content']['bookmarks'][number]
  >;
  let likesRes!: BatchedQueryResult<
    PersonalDataArchive['content']['likes'][number]
  >;
  let repostsRes!: BatchedQueryResult<
    PersonalDataArchive['content']['reposts'][number]
  >;
  let followsRes!: BatchedQueryResult<
    PersonalDataArchive['social']['follows'][number]
  >;
  let followersRes!: BatchedQueryResult<
    PersonalDataArchive['social']['followers'][number]
  >;
  let listsRes!: BatchedQueryResult<
    PersonalDataArchive['social']['lists'][number]
  >;
  let listMembersRes!: BatchedQueryResult<ListMemberExportRow>;
  let blocksRes!: BatchedQueryResult<
    PersonalDataArchive['safety']['blocks'][number]
  >;
  let mutesRes!: BatchedQueryResult<
    PersonalDataArchive['safety']['mutes'][number]
  >;
  let mutedWordsRes!: BatchedQueryResult<
    PersonalDataArchive['safety']['mutedWords'][number]
  >;

  const continuationTasks: Array<() => Promise<void>> = [];

  function scheduleCategory<TRow, TItem, TCursor>(
    spec: KeysetQuerySpec<TRow, TItem, TCursor>,
    batchIndex: number,
    assign: (result: BatchedQueryResult<TItem>) => void,
  ) {
    const initialRows = (firstPageBatch[batchIndex]?.results ?? []) as TRow[];
    const needsContinuation =
      initialRows.length > firstPageLimit && firstPageLimit < maxRecords;

    if (!needsContinuation) {
      if (initialRows.length === 0) {
        assign({ items: [], truncated: false });
      } else if (initialRows.length > firstPageLimit) {
        assign({
          items: initialRows.slice(0, firstPageLimit).map(spec.mapRow),
          truncated: true,
        });
      } else {
        assign({
          items: initialRows.map(spec.mapRow),
          truncated: false,
        });
      }
      return;
    }

    continuationTasks.push(async () => {
      assign(await queryAllByKeyset(spec, maxRecords, batchSize, initialRows));
    });
  }

  scheduleCategory(postsSpec, 0, (r) => {
    postsRes = r;
  });
  scheduleCategory(editHistorySpec, 1, (r) => {
    editHistoryRes = r;
  });
  scheduleCategory(commentsSpec, 2, (r) => {
    commentsRes = r;
  });
  scheduleCategory(repliesSpec, 3, (r) => {
    repliesRes = r;
  });
  scheduleCategory(bookmarksSpec, 4, (r) => {
    bookmarksRes = r;
  });
  scheduleCategory(likesSpec, 5, (r) => {
    likesRes = r;
  });
  scheduleCategory(repostsSpec, 6, (r) => {
    repostsRes = r;
  });
  scheduleCategory(followsSpec, 7, (r) => {
    followsRes = r;
  });
  scheduleCategory(followersSpec, 8, (r) => {
    followersRes = r;
  });
  scheduleCategory(listsSpec, 9, (r) => {
    listsRes = r;
  });
  scheduleCategory(listMembersSpec, 10, (r) => {
    listMembersRes = r;
  });
  scheduleCategory(blocksSpec, 11, (r) => {
    blocksRes = r;
  });
  scheduleCategory(mutesSpec, 12, (r) => {
    mutesRes = r;
  });
  scheduleCategory(mutedWordsSpec, 13, (r) => {
    mutedWordsRes = r;
  });

  if (continuationTasks.length > 0) {
    await runWithConcurrency(continuationTasks, maxConcurrency);
  }

  attachMembersToLists(listsRes.items, listMembersRes.items);

  const listsBundle = {
    lists: listsRes.items,
    listsTruncated: listsRes.truncated,
    membersCount: listMembersRes.items.length,
    membersTruncated: listMembersRes.truncated,
  };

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
        pinnedPostId:
          exportedPinnedPostIds[0] ?? profileRow.pinned_post_id ?? null,
        pinnedPostIds:
          exportedPinnedPostIds.length > 0
            ? exportedPinnedPostIds
            : profileRow.pinned_post_id
              ? [profileRow.pinned_post_id]
              : [],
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
          'action',
          'contexts',
        ],
        res.items.map((item) => [
          item.keyword,
          item.target,
          item.actorScope,
          item.muteNotifications ? 'true' : 'false',
          item.expiresAt ?? '',
          item.createdAt,
          item.action,
          item.contexts.join('|'),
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
