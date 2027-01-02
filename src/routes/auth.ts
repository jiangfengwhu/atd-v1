import { type Context, Hono } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import {
  normalizeAutoplayGifs,
  normalizeContrastModePreference,
  normalizeFontFamilyPreference,
  normalizeFontScalePreference,
  normalizeReduceMotionPreference,
} from '../../shared/accessibility-preferences';
import { normalizeCommentSort } from '../../shared/comments';
import {
  normalizeLabelPreferences,
  normalizeMediaDisplayMode,
  parseLabelPreferencesJson,
} from '../../shared/display-preferences';
import {
  normalizeLanguageCode,
  parsePreferredLanguagesJson,
} from '../../shared/languages';
import type {
  ProfileLink,
  ProfileLinkVerificationResult,
  ProfileLinkVerificationSummary,
} from '../../shared/profile-links';
import {
  buildDeleteUserAccountStatements,
  buildNewDeviceLoginNotificationPreview,
  hashEmailOtpCode,
  LOGIN_HISTORY_LIST_LIMIT,
  LOGIN_HISTORY_RETENTION_MS,
  type LoginAlertEmailStatus,
  type LoginAuthMethod,
  normalizeLoginAlertEmailStatus,
  normalizeLoginAuthMethod,
  OTP_COOLDOWN_MS,
  OTP_MAX_ATTEMPTS,
  OTP_TTL_MS,
  type OtpPurpose,
  parseSessionDeviceMeta,
  pruneUserLoginHistory,
  resolveLoginHistoryEffectiveStatus,
  type SessionClientType,
  sendNewDeviceLoginAlertEmail,
  shouldTouchSessionActivity,
  UNACKNOWLEDGED_NEW_DEVICE_ALERT_WINDOW_MS,
  verifyScopedOtp,
} from '../lib/account-security';
import { ensureAdminConfig } from '../lib/admin-config';
import { runInBackground } from '../lib/background';
import {
  isHttpsRequest,
  MAX_VAULT_SESSIONS,
  parseSessionVaultCookie,
  serializeSessionVault,
  USER_SESSION_COOKIE,
  USER_SESSION_VAULT_COOKIE,
} from '../lib/cookies';
import {
  buildTotpOtpauthUri,
  decryptAes256Gcm,
  encryptAes256Gcm,
  generateTotpSecret,
  randomSixDigitOtp,
  randomTokenHex,
  sha256Hex,
  verifyTotpCode,
} from '../lib/crypto';
import { normalizeDmPolicy, normalizeDmReadReceipts } from '../lib/dm-privacy';
import { createOrUpdateNotification } from '../lib/notifications';
import {
  isOfficialAccountEmail,
  isOfficialUserId,
  isReservedOfficialNickname,
} from '../lib/official';
import { getOrderedUserPinnedPostIds } from '../lib/pinned-posts';
import { normalizePostSubscriptionPolicy } from '../lib/post-subscriptions';
import { normalizePostVisibility } from '../lib/post-visibility';
import { verifyProfileLinksRelMe } from '../lib/profile-link-verify';
import { normalizeQuotePolicy } from '../lib/quote-policy';
import { normalizeReplyPolicy, parseReplyRulesJson } from '../lib/reply-policy';
import {
  buildModerationListGateSelectColumns,
  DISABLED_MODERATION_LIST_GATE,
  type ModerationListGateRow,
  type ModerationListSafetyGate,
  mapModerationListGateRow,
} from '../lib/safety';
import {
  buildReplaceRecoveryCodesStatements,
  createLoginMfaChallenge,
  getUserTotpFactor,
  getUserTwoFactorStatus,
  isFactorLocked,
  MFA_CHALLENGE_MAX_ATTEMPTS,
  recordFactorFailedAttempt,
  resolveTotpEncryptionKey,
  verifyUserSecondFactor,
} from '../lib/totp-2fa';
import {
  isProfileLinkUrlItem,
  isValidEmail,
  isValidImageUrl,
  parseProfileLinksJson,
  sanitizeProfileLinks,
} from '../lib/validation';
import type { AppEnv, AuthUser } from '../types';

const USER_SESSION_TTL_SECONDS = 30 * 24 * 60 * 60;
const PROFILE_LINK_VERIFY_COOLDOWN_MS = 30 * 1000;
const profileLinkVerifyCooldowns = new Map<string, number>();
const sessionModerationListGates = new WeakMap<
  AuthUser,
  Required<ModerationListSafetyGate>
>();

export function getSessionModerationListGate(
  user?: AuthUser | null,
): Required<ModerationListSafetyGate> | undefined {
  if (!user) return undefined;
  return sessionModerationListGates.get(user);
}

const AUTH_USER_SELECT_COLUMNS = `u.id, u.email, u.nickname, u.avatar_seed, u.created_at,
  COALESCE(u.is_bot, 0) AS is_bot,
  COALESCE(u.login_alert_new_device_email, 1) AS login_alert_new_device_email,
  COALESCE(u.is_private, 0) AS is_private,
  COALESCE(u.hide_collections, 0) AS hide_collections,
  COALESCE(u.noindex, 0) AS noindex,
  COALESCE(u.hide_from_logged_out, 0) AS hide_from_logged_out,
  COALESCE(u.post_subscription_policy, 'followers') AS post_subscription_policy,
  COALESCE(u.require_alt_text, 0) AS require_alt_text,
  COALESCE(u.autoplay_gifs, 1) AS autoplay_gifs,
  COALESCE(u.reduce_motion, 'system') AS reduce_motion,
  COALESCE(u.font_scale, 'md') AS font_scale,
  COALESCE(u.font_family, 'default') AS font_family,
  COALESCE(u.contrast_mode, 'system') AS contrast_mode,
  COALESCE(u.following_hide_reposts, 0) AS following_hide_reposts,
  COALESCE(u.following_hide_replies, 0) AS following_hide_replies,
  COALESCE(u.following_hide_quotes, 0) AS following_hide_quotes,
  COALESCE(u.preferred_languages_json, '[]') AS preferred_languages_json,
  u.default_post_language,
  COALESCE(u.default_post_visibility, 'public') AS default_post_visibility,
  COALESCE(u.default_reply_policy, 'everyone') AS default_reply_policy,
  u.default_reply_rules_json,
  COALESCE(u.default_quote_policy, 'everyone') AS default_quote_policy,
  COALESCE(u.default_sensitive_media, 0) AS default_sensitive_media,
  COALESCE(u.default_comment_sort, 'oldest') AS default_comment_sort,
  COALESCE(u.always_expand_cw, 0) AS always_expand_cw,
  COALESCE(u.media_display_mode, 'hide_sensitive') AS media_display_mode,
  COALESCE(u.confirm_before_unfollow, 0) AS confirm_before_unfollow,
  COALESCE(u.confirm_before_repost, 0) AS confirm_before_repost,
  COALESCE(u.label_preferences_json, '{}') AS label_preferences_json,
  COALESCE(up.avatar_url, '') AS avatar_url,
  COALESCE(up.bio, '') AS bio,
  COALESCE(up.banner_url, '') AS banner_url,
  COALESCE(up.links_json, '[]') AS links_json,
  COALESCE(up.dm_policy, 'everyone') AS dm_policy,
  COALESCE(up.dm_read_receipts, 1) AS dm_read_receipts`;

export function resetProfileLinkVerifyCooldownForTests(): void {
  profileLinkVerifyCooldowns.clear();
}

function buildUserProfileUrl(c: Context<AppEnv>, userId: string): string {
  const origin = new URL(c.req.url).origin;
  return `${origin}/users/${encodeURIComponent(userId)}`;
}

interface UserRow {
  id: string;
  email: string;
  nickname: string;
  avatar_seed: string;
  avatar_url?: string | null;
  bio?: string | null;
  banner_url?: string | null;
  links_json?: string | null;
  dm_policy?: string | null;
  dm_read_receipts?: number | null;
  is_bot?: number | null;
  login_alert_new_device_email?: number | null;
  is_private?: number | null;
  hide_collections?: number | null;
  noindex?: number | null;
  hide_from_logged_out?: number | null;
  post_subscription_policy?: string | null;
  require_alt_text?: number | null;
  autoplay_gifs?: number | null;
  reduce_motion?: string | null;
  font_scale?: string | null;
  font_family?: string | null;
  contrast_mode?: string | null;
  following_hide_reposts?: number | null;
  following_hide_replies?: number | null;
  following_hide_quotes?: number | null;
  preferred_languages_json?: string | null;
  default_post_language?: string | null;
  default_post_visibility?: string | null;
  default_reply_policy?: string | null;
  default_reply_rules_json?: string | null;
  default_quote_policy?: string | null;
  default_sensitive_media?: number | null;
  default_comment_sort?: string | null;
  always_expand_cw?: number | null;
  media_display_mode?: string | null;
  confirm_before_unfollow?: number | null;
  confirm_before_repost?: number | null;
  label_preferences_json?: string | null;
  status?: string | null;
  created_at: string;
}

interface SessionUserRow extends UserRow {
  session_id?: string;
  last_active_at?: string | null;
}

interface VaultSessionRow extends UserRow {
  token_hash: string;
}

interface ActiveSessionRow {
  id: string;
  token_hash: string;
  device_label: string;
  client_type: string;
  created_at: string;
  last_active_at: string;
  expires_at: string;
}

interface LoginHistoryRow {
  id: string;
  session_id: string | null;
  device_label: string;
  client_type: string;
  auth_method: string;
  is_new_device: number;
  status: string;
  alert_email_status: string;
  alert_email_sent_at: string | null;
  alert_acknowledged_at?: string | null;
  ended_at: string | null;
  expires_at: string;
  created_at: string;
  active_session_token_hash: string | null;
  active_session_expires_at: string | null;
}

interface VaultEntry {
  user: AuthUser;
  token: string;
  tokenHash: string;
  isActive: boolean;
}

function mapUserRow(row: UserRow): AuthUser {
  return {
    id: row.id,
    email: row.email,
    nickname: row.nickname,
    avatarSeed: row.avatar_seed,
    avatarUrl: row.avatar_url ?? '',
    bio: row.bio ?? '',
    bannerUrl: row.banner_url ?? '',
    links: parseProfileLinksJson(row.links_json),
    dmPolicy: normalizeDmPolicy(row.dm_policy),
    dmReadReceipts: normalizeDmReadReceipts(row.dm_read_receipts),
    isBot: Boolean(row.is_bot),
    loginAlertNewDeviceEmail:
      row.login_alert_new_device_email === undefined ||
      row.login_alert_new_device_email === null
        ? true
        : Number(row.login_alert_new_device_email) !== 0,
    isPrivate: Boolean(row.is_private),
    hideCollections: Boolean(row.hide_collections),
    noindex: Boolean(row.noindex),
    hideFromLoggedOut: Boolean(row.hide_from_logged_out),
    postSubscriptionPolicy: normalizePostSubscriptionPolicy(
      row.post_subscription_policy,
    ),
    requireAltText: Boolean(row.require_alt_text),
    autoplayGifs: normalizeAutoplayGifs(row.autoplay_gifs),
    reduceMotion: normalizeReduceMotionPreference(row.reduce_motion),
    fontScale: normalizeFontScalePreference(row.font_scale),
    fontFamily: normalizeFontFamilyPreference(row.font_family),
    contrastMode: normalizeContrastModePreference(row.contrast_mode),
    followingHideReposts: Boolean(row.following_hide_reposts),
    followingHideReplies: Boolean(row.following_hide_replies),
    followingHideQuotes: Boolean(row.following_hide_quotes),
    preferredLanguages: parsePreferredLanguagesJson(
      row.preferred_languages_json,
    ),
    defaultPostLanguage: normalizeLanguageCode(row.default_post_language),
    defaultPostVisibility: normalizePostVisibility(row.default_post_visibility),
    defaultReplyPolicy: normalizeReplyPolicy(row.default_reply_policy),
    defaultReplyRules: parseReplyRulesJson(row.default_reply_rules_json),
    defaultQuotePolicy: normalizeQuotePolicy(row.default_quote_policy),
    defaultSensitiveMedia: Boolean(row.default_sensitive_media),
    defaultCommentSort: normalizeCommentSort(row.default_comment_sort),
    alwaysExpandCw: Boolean(row.always_expand_cw),
    mediaDisplayMode: normalizeMediaDisplayMode(row.media_display_mode),
    confirmBeforeUnfollow: Boolean(row.confirm_before_unfollow),
    confirmBeforeRepost: Boolean(row.confirm_before_repost),
    labelPreferences: parseLabelPreferencesJson(row.label_preferences_json),
    createdAt: row.created_at,
  };
}

function serializeAuthUser(
  user: AuthUser,
  overrides?: Partial<AuthUser>,
): AuthUser {
  const merged = overrides ? { ...user, ...overrides } : user;
  return {
    id: merged.id,
    email: merged.email,
    nickname: merged.nickname,
    avatarSeed: merged.avatarSeed,
    avatarUrl: merged.avatarUrl,
    bio: merged.bio,
    bannerUrl: merged.bannerUrl,
    links: merged.links,
    dmPolicy: merged.dmPolicy ?? 'everyone',
    dmReadReceipts: merged.dmReadReceipts !== false,
    isBot: Boolean(merged.isBot),
    loginAlertNewDeviceEmail: merged.loginAlertNewDeviceEmail !== false,
    isPrivate: Boolean(merged.isPrivate),
    hideCollections: Boolean(merged.hideCollections),
    noindex: Boolean(merged.noindex),
    hideFromLoggedOut: Boolean(merged.hideFromLoggedOut),
    postSubscriptionPolicy: merged.postSubscriptionPolicy ?? 'followers',
    requireAltText: Boolean(merged.requireAltText),
    autoplayGifs: normalizeAutoplayGifs(merged.autoplayGifs),
    reduceMotion: normalizeReduceMotionPreference(merged.reduceMotion),
    fontScale: normalizeFontScalePreference(merged.fontScale),
    fontFamily: normalizeFontFamilyPreference(merged.fontFamily),
    contrastMode: normalizeContrastModePreference(merged.contrastMode),
    followingHideReposts: Boolean(merged.followingHideReposts),
    followingHideReplies: Boolean(merged.followingHideReplies),
    followingHideQuotes: Boolean(merged.followingHideQuotes),
    preferredLanguages: merged.preferredLanguages ?? [],
    defaultPostLanguage: merged.defaultPostLanguage ?? null,
    defaultPostVisibility: normalizePostVisibility(
      merged.defaultPostVisibility,
    ),
    defaultReplyPolicy: normalizeReplyPolicy(merged.defaultReplyPolicy),
    defaultReplyRules:
      merged.defaultReplyRules !== undefined ? merged.defaultReplyRules : null,
    defaultQuotePolicy: normalizeQuotePolicy(merged.defaultQuotePolicy),
    defaultSensitiveMedia: Boolean(merged.defaultSensitiveMedia),
    defaultCommentSort: normalizeCommentSort(merged.defaultCommentSort),
    alwaysExpandCw: Boolean(merged.alwaysExpandCw),
    mediaDisplayMode: normalizeMediaDisplayMode(merged.mediaDisplayMode),
    confirmBeforeUnfollow: Boolean(merged.confirmBeforeUnfollow),
    confirmBeforeRepost: Boolean(merged.confirmBeforeRepost),
    labelPreferences: normalizeLabelPreferences(merged.labelPreferences),
    ...(Array.isArray(merged.pinnedPostIds)
      ? { pinnedPostIds: merged.pinnedPostIds }
      : {}),
    createdAt: merged.createdAt,
  };
}

async function isOfficialAuthUser(
  db: AppEnv['Bindings']['DB'],
  user: Pick<AuthUser, 'id' | 'email'>,
): Promise<boolean> {
  return (
    (await isOfficialUserId(db, user.id)) ||
    (await isOfficialAccountEmail(db, user.email))
  );
}

type EmailRebindPreconditionResult =
  | {
      ok: true;
      newEmail: string;
      currentOtpId: string;
    }
  | {
      ok: false;
      status: 400 | 401 | 403 | 409 | 429;
      error: string;
    };

async function validateEmailRebindPreconditions(
  db: AppEnv['Bindings']['DB'],
  user: Pick<AuthUser, 'id' | 'email'>,
  params: {
    newEmail: string;
    currentCode: string;
    newCode?: string;
    requireNewCode?: boolean;
  },
): Promise<EmailRebindPreconditionResult> {
  const newEmail = params.newEmail.trim().toLowerCase();
  const currentCode = params.currentCode.trim();
  const newCode = (params.newCode ?? '').trim();

  if (!isValidEmail(newEmail)) {
    return { ok: false, status: 400, error: '请输入有效的新邮箱地址' };
  }
  if (newEmail === user.email.trim().toLowerCase()) {
    return { ok: false, status: 400, error: '新邮箱不能与当前绑定邮箱相同' };
  }
  if (params.requireNewCode) {
    if (!/^\d{6}$/.test(currentCode) || !/^\d{6}$/.test(newCode)) {
      return {
        ok: false,
        status: 400,
        error: '请输入完整的原邮箱与新邮箱 6 位验证码',
      };
    }
  } else if (!/^\d{6}$/.test(currentCode)) {
    return {
      ok: false,
      status: 400,
      error: '请先输入原邮箱收到的 6 位验证码',
    };
  }

  if (await isOfficialAccountEmail(db, newEmail)) {
    return {
      ok: false,
      status: 403,
      error: '该邮箱为官方系统保留邮箱，不可绑定',
    };
  }

  const occupied = await db
    .prepare('SELECT id FROM users WHERE LOWER(email) = ? AND id != ? LIMIT 1')
    .bind(newEmail, user.id)
    .first<{ id: string }>();
  if (occupied) {
    return { ok: false, status: 409, error: '该邮箱已被其他账号绑定' };
  }

  const currentCheck = await verifyScopedOtp({
    db,
    purpose: 'change_email_current',
    email: user.email,
    code: currentCode,
    userId: user.id,
    consume: false,
  });
  if (!currentCheck.ok || !currentCheck.otpId) {
    return {
      ok: false,
      status: currentCheck.status ?? 401,
      error: currentCheck.error ?? '原邮箱验证码无效，请重新获取',
    };
  }

  return {
    ok: true,
    newEmail,
    currentOtpId: currentCheck.otpId,
  };
}

async function verifyOptionalSecondFactorOrResponse(
  c: Context<AppEnv>,
  userId: string,
  params: {
    totpCode: string;
    recoveryCode: string;
  },
): Promise<Response | null> {
  const totpFactor = await getUserTotpFactor(c.env.DB, userId);
  if (!totpFactor || Number(totpFactor.enabled) !== 1) {
    return null;
  }

  const keyResult = resolveTotpEncryptionKey(c.env, c.req.url);
  if (!keyResult.ok) {
    return c.json({ error: keyResult.error }, 503);
  }

  const twoFactorCheck = await verifyUserSecondFactor({
    db: c.env.DB,
    userId,
    encryptionKey: keyResult.key,
    totpCode: params.recoveryCode ? undefined : params.totpCode,
    recoveryCode: params.recoveryCode || undefined,
    allowRecoveryCode: true,
  });
  if (!twoFactorCheck.ok) {
    return c.json(
      {
        error:
          twoFactorCheck.error ??
          '当前账号已开启双因素认证，请输入 6 位动态口令或备用恢复码',
      },
      twoFactorCheck.status ?? 401,
    );
  }

  return null;
}

async function consumeEmailOtpAtomically(
  db: AppEnv['Bindings']['DB'],
  otpId: string,
  nowIso: string,
): Promise<boolean> {
  const consumeRes = await db
    .prepare(
      `UPDATE email_otps
       SET consumed = 1
       WHERE id = ? AND consumed = 0 AND attempts < ? AND expires_at > ?`,
    )
    .bind(otpId, OTP_MAX_ATTEMPTS, nowIso)
    .run();
  return (consumeRes.meta.changes ?? 0) >= 1;
}

function touchSessionActivityIfNeeded(
  c: Context<AppEnv>,
  sessionId: string | undefined,
  lastActiveAt: string | null | undefined,
  nowIso: string,
): void {
  if (!sessionId || !shouldTouchSessionActivity(lastActiveAt)) {
    return;
  }
  const updateTask = async () => {
    await c.env.DB.prepare(
      'UPDATE sessions SET last_active_at = ? WHERE id = ?',
    )
      .bind(nowIso, sessionId)
      .run();
  };
  try {
    runInBackground(c, updateTask, 'session-touch-last-active');
  } catch {
    void updateTask().catch(() => {});
  }
}

async function resolveVaultAccounts(c: Context<AppEnv>): Promise<{
  activeUserId: string | null;
  activeTokenHash: string | null;
  entries: VaultEntry[];
}> {
  const activeToken = getCookie(c, USER_SESSION_COOKIE);
  const vaultTokens = parseSessionVaultCookie(
    getCookie(c, USER_SESSION_VAULT_COOKIE),
  );

  const candidateTokens: string[] = [];
  const seenTokens = new Set<string>();
  for (const t of [activeToken, ...vaultTokens]) {
    if (t && !seenTokens.has(t)) {
      seenTokens.add(t);
      candidateTokens.push(t);
    }
  }

  if (candidateTokens.length === 0) {
    return { activeUserId: null, activeTokenHash: null, entries: [] };
  }

  const tokenHashes = await Promise.all(
    candidateTokens.map((t) => sha256Hex(t)),
  );
  const activeTokenHash = activeToken ? tokenHashes[0] : null;
  const now = new Date().toISOString();
  const placeholders = tokenHashes.map(() => '?').join(', ');

  const rows = await c.env.DB.prepare(
    `SELECT s.token_hash, ${AUTH_USER_SELECT_COLUMNS}
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       LEFT JOIN user_profiles up ON up.user_id = u.id
       WHERE s.token_hash IN (${placeholders})
         AND s.expires_at > ?
         AND u.status = 'active'`,
  )
    .bind(...tokenHashes, now)
    .all<VaultSessionRow>();

  const byHash = new Map<string, VaultSessionRow>();
  for (const r of rows.results ?? []) {
    byHash.set(r.token_hash, r);
  }

  const activeRow = activeTokenHash ? byHash.get(activeTokenHash) : undefined;
  const activeUserId = activeRow ? activeRow.id : null;

  const entries: VaultEntry[] = [];
  const seenUsers = new Set<string>();
  for (let i = 0; i < candidateTokens.length; i += 1) {
    const token = candidateTokens[i];
    const tokenHash = tokenHashes[i];
    const row = byHash.get(tokenHash);
    if (!row || seenUsers.has(row.id)) continue;
    seenUsers.add(row.id);
    entries.push({
      user: mapUserRow(row),
      token,
      tokenHash,
      isActive: activeUserId === row.id,
    });
    if (entries.length >= MAX_VAULT_SESSIONS) break;
  }

  return { activeUserId, activeTokenHash, entries };
}

function serializeAccountSummaries(
  entries: VaultEntry[],
  activeUserId: string | null,
) {
  return entries.map((e) => ({
    ...serializeAuthUser(e.user),
    isActive: e.user.id === activeUserId,
  }));
}

function getUserSessionCookieBaseOptions(secure: boolean) {
  return {
    path: '/',
    httpOnly: true,
    sameSite: 'Lax' as const,
    secure,
  };
}

function setUserSessionCookies(
  c: Context<AppEnv>,
  activeToken: string,
  vaultTokens: string[],
  secure: boolean = isHttpsRequest(c.req.url, c.req.raw.headers),
): void {
  const options = {
    ...getUserSessionCookieBaseOptions(secure),
    maxAge: USER_SESSION_TTL_SECONDS,
  };
  setCookie(c, USER_SESSION_COOKIE, activeToken, options);
  setCookie(
    c,
    USER_SESSION_VAULT_COOKIE,
    serializeSessionVault(vaultTokens),
    options,
  );
}

function clearUserSessionCookies(
  c: Context<AppEnv>,
  secure: boolean = isHttpsRequest(c.req.url, c.req.raw.headers),
): void {
  const options = getUserSessionCookieBaseOptions(secure);
  deleteCookie(c, USER_SESSION_COOKIE, options);
  deleteCookie(c, USER_SESSION_VAULT_COOKIE, options);
}

function finalizeLogoutResponse(
  c: Context<AppEnv>,
  remaining: VaultEntry[],
  nextActive: VaultEntry | null,
  secure: boolean,
) {
  if (nextActive) {
    setUserSessionCookies(
      c,
      nextActive.token,
      remaining.map((e) => e.token),
      secure,
    );
  } else {
    clearUserSessionCookies(c, secure);
  }

  return c.json({
    ok: true,
    activeUser: nextActive?.user ?? null,
    accounts: serializeAccountSummaries(remaining, nextActive?.user.id ?? null),
  });
}

export async function getSessionUser(
  c: Context<AppEnv>,
): Promise<AuthUser | null> {
  const token = getCookie(c, USER_SESSION_COOKIE);
  if (!token) return null;
  const tokenHash = await sha256Hex(token);
  const now = new Date().toISOString();

  const row = await c.env.DB.prepare(
    `SELECT s.id AS session_id, s.last_active_at,
            ${AUTH_USER_SELECT_COLUMNS},
            ${buildModerationListGateSelectColumns('u.id')}
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       LEFT JOIN user_profiles up ON up.user_id = u.id
       WHERE s.token_hash = ? AND s.expires_at > ? AND u.status = 'active'
       LIMIT 1`,
  )
    .bind(tokenHash, now)
    .first<SessionUserRow & ModerationListGateRow>();

  if (!row) return null;
  touchSessionActivityIfNeeded(c, row.session_id, row.last_active_at, now);
  const user = mapUserRow(row);
  sessionModerationListGates.set(user, mapModerationListGateRow(row));
  return user;
}

interface SessionFollowedTagRow {
  session_id: string;
  last_active_at: string | null;
  user_id: string;
  followed_tag: string | null;
}

export async function getSessionFollowedTags(c: Context<AppEnv>): Promise<{
  userId: string | null;
  followedTagsLower: Set<string> | null;
}> {
  const token = getCookie(c, USER_SESSION_COOKIE);
  if (!token) {
    return { userId: null, followedTagsLower: null };
  }
  const tokenHash = await sha256Hex(token);
  const now = new Date().toISOString();

  try {
    const res = await c.env.DB.prepare(
      `SELECT s.id AS session_id,
              s.last_active_at,
              u.id AS user_id,
              uft.tag AS followed_tag
         FROM sessions s
         JOIN users u ON u.id = s.user_id
         LEFT JOIN user_followed_tags uft ON uft.user_id = u.id
         WHERE s.token_hash = ?
           AND s.expires_at > ?
           AND u.status = 'active'`,
    )
      .bind(tokenHash, now)
      .all<SessionFollowedTagRow>();

    const rows = res.results ?? [];
    if (rows.length === 0) {
      return { userId: null, followedTagsLower: null };
    }

    const firstRow = rows[0];
    touchSessionActivityIfNeeded(
      c,
      firstRow.session_id,
      firstRow.last_active_at,
      now,
    );

    const followedTagsLower = new Set<string>();
    for (const row of rows) {
      if (row.followed_tag) {
        followedTagsLower.add(row.followed_tag.toLowerCase());
      }
    }

    return {
      userId: firstRow.user_id,
      followedTagsLower,
    };
  } catch (err) {
    console.warn('Failed to query session followed tags:', err);
    return { userId: null, followedTagsLower: null };
  }
}

export async function getSessionUserForFeed(
  c: Context<AppEnv>,
  nowIso: string = new Date().toISOString(),
  options?: { listId?: string; bookmarkCollectionId?: string },
): Promise<{
  user: AuthUser | null;
  hasSessionCookie: boolean;
  hasActiveMutedWords: boolean;
  hasActiveHideMutedWords: boolean;
  hasActiveWarnMutedWords: boolean;
  hasExclusiveLists: boolean;
  moderationListGate: Required<ModerationListSafetyGate>;
  listRow: {
    id: string;
    owner_id: string;
    visibility: string;
    is_exclusive: number;
    replies_policy: string;
  } | null;
  bookmarkCollectionRow: { id: string; owner_id: string } | null;
}> {
  const token = getCookie(c, USER_SESSION_COOKIE);
  if (!token) {
    let guestListRow: {
      id: string;
      owner_id: string;
      visibility: string;
      is_exclusive: number;
      replies_policy: string;
    } | null = null;
    if (options?.listId) {
      guestListRow = await c.env.DB.prepare(
        `SELECT ul.id, ul.owner_id, ul.visibility, ul.is_exclusive, ul.replies_policy
         FROM user_lists ul
         JOIN users u ON u.id = ul.owner_id
         WHERE ul.id = ?
           AND u.status = 'active'
           AND COALESCE(u.hide_from_logged_out, 0) = 0
         LIMIT 1`,
      )
        .bind(options.listId)
        .first<{
          id: string;
          owner_id: string;
          visibility: string;
          is_exclusive: number;
          replies_policy: string;
        }>();
    }
    return {
      user: null,
      hasSessionCookie: false,
      hasActiveMutedWords: false,
      hasActiveHideMutedWords: false,
      hasActiveWarnMutedWords: false,
      hasExclusiveLists: false,
      moderationListGate: { ...DISABLED_MODERATION_LIST_GATE },
      listRow: guestListRow,
      bookmarkCollectionRow: null,
    };
  }
  const tokenHash = await sha256Hex(token);
  const sessionStmt = c.env.DB.prepare(
    `SELECT s.id AS session_id, s.last_active_at,
            ${AUTH_USER_SELECT_COLUMNS},
            EXISTS (
              SELECT 1
              FROM user_muted_words mw
              WHERE mw.user_id = u.id
                AND mw.action = 'hide'
                AND (mw.expires_at IS NULL OR mw.expires_at > ?)
            ) AS has_active_muted_words_hide,
            EXISTS (
              SELECT 1
              FROM user_muted_words mw
              WHERE mw.user_id = u.id
                AND mw.action = 'warn'
                AND (mw.expires_at IS NULL OR mw.expires_at > ?)
            ) AS has_active_muted_words_warn,
            EXISTS (
              SELECT 1
              FROM user_lists ul
              WHERE ul.owner_id = u.id
                AND ul.is_exclusive = 1
            ) AS has_exclusive_lists,
            ${buildModerationListGateSelectColumns('u.id')}
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       LEFT JOIN user_profiles up ON up.user_id = u.id
       WHERE s.token_hash = ? AND s.expires_at > ? AND u.status = 'active'
       LIMIT 1`,
  ).bind(nowIso, nowIso, tokenHash, nowIso);

  type SessionFeedRow = SessionUserRow &
    ModerationListGateRow & {
      has_active_muted_words_hide?: number;
      has_active_muted_words_warn?: number;
      has_exclusive_lists?: number;
    };

  let row: SessionFeedRow | null = null;
  let listRow: {
    id: string;
    owner_id: string;
    visibility: string;
    is_exclusive: number;
    replies_policy: string;
  } | null = null;
  let bookmarkCollectionRow: { id: string; owner_id: string } | null = null;

  const batchStmts = [sessionStmt];
  let listIdx = -1;
  let bookmarkCollectionIdx = -1;

  if (options?.listId) {
    listIdx = batchStmts.length;
    batchStmts.push(
      c.env.DB.prepare(
        'SELECT id, owner_id, visibility, is_exclusive, replies_policy FROM user_lists WHERE id = ? LIMIT 1',
      ).bind(options.listId),
    );
  }

  if (options?.bookmarkCollectionId) {
    bookmarkCollectionIdx = batchStmts.length;
    batchStmts.push(
      c.env.DB.prepare(
        'SELECT id, owner_id FROM bookmark_collections WHERE id = ? LIMIT 1',
      ).bind(options.bookmarkCollectionId),
    );
  }

  if (batchStmts.length > 1) {
    const batchResults = await c.env.DB.batch(batchStmts);
    row = (batchResults[0]?.results?.[0] as SessionFeedRow | undefined) ?? null;
    if (listIdx >= 0) {
      listRow =
        (batchResults[listIdx]?.results?.[0] as
          | {
              id: string;
              owner_id: string;
              visibility: string;
              is_exclusive: number;
              replies_policy: string;
            }
          | undefined) ?? null;
    }
    if (bookmarkCollectionIdx >= 0) {
      bookmarkCollectionRow =
        (batchResults[bookmarkCollectionIdx]?.results?.[0] as
          | { id: string; owner_id: string }
          | undefined) ?? null;
    }
  } else {
    row = await sessionStmt.first<SessionFeedRow>();
  }

  if (!row) {
    return {
      user: null,
      hasSessionCookie: true,
      hasActiveMutedWords: false,
      hasActiveHideMutedWords: false,
      hasActiveWarnMutedWords: false,
      hasExclusiveLists: false,
      moderationListGate: { ...DISABLED_MODERATION_LIST_GATE },
      listRow,
      bookmarkCollectionRow: null,
    };
  }
  touchSessionActivityIfNeeded(c, row.session_id, row.last_active_at, nowIso);
  const user = mapUserRow(row);
  const moderationListGate = mapModerationListGateRow(row);
  sessionModerationListGates.set(user, moderationListGate);
  const hasActiveHideMutedWords = Boolean(row.has_active_muted_words_hide);
  const hasActiveWarnMutedWords = Boolean(row.has_active_muted_words_warn);
  return {
    user,
    hasSessionCookie: true,
    hasActiveMutedWords: hasActiveHideMutedWords || hasActiveWarnMutedWords,
    hasActiveHideMutedWords,
    hasActiveWarnMutedWords,
    hasExclusiveLists: Boolean(row.has_exclusive_lists),
    moderationListGate,
    listRow,
    bookmarkCollectionRow,
  };
}

export async function getSessionUserForNotifications(
  c: Context<AppEnv>,
  nowIso: string = new Date().toISOString(),
): Promise<{
  user: AuthUser | null;
  hasNotificationMutedWords: boolean;
  hasMutedThreads: boolean;
  moderationListGate: Required<ModerationListSafetyGate>;
}> {
  const token = getCookie(c, USER_SESSION_COOKIE);
  if (!token) {
    return {
      user: null,
      hasNotificationMutedWords: false,
      hasMutedThreads: false,
      moderationListGate: { ...DISABLED_MODERATION_LIST_GATE },
    };
  }
  const tokenHash = await sha256Hex(token);

  const row = await c.env.DB.prepare(
    `SELECT ${AUTH_USER_SELECT_COLUMNS},
              EXISTS (
                SELECT 1
                FROM user_muted_words mw
                WHERE mw.user_id = u.id
                  AND mw.mute_notifications = 1
                  AND (mw.expires_at IS NULL OR mw.expires_at > ?)
              ) AS has_notification_muted_words,
              EXISTS (
                SELECT 1
                FROM user_muted_threads umt
                WHERE umt.user_id = u.id
              ) AS has_muted_threads,
              ${buildModerationListGateSelectColumns('u.id')}
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       LEFT JOIN user_profiles up ON up.user_id = u.id
       WHERE s.token_hash = ? AND s.expires_at > ?
       LIMIT 1`,
  )
    .bind(nowIso, tokenHash, nowIso)
    .first<
      UserRow &
        ModerationListGateRow & {
          has_notification_muted_words?: number;
          has_muted_threads?: number;
        }
    >();

  if (!row) {
    return {
      user: null,
      hasNotificationMutedWords: false,
      hasMutedThreads: false,
      moderationListGate: { ...DISABLED_MODERATION_LIST_GATE },
    };
  }
  const user = mapUserRow(row);
  const moderationListGate = mapModerationListGateRow(row);
  sessionModerationListGates.set(user, moderationListGate);
  return {
    user,
    hasNotificationMutedWords: Boolean(row.has_notification_muted_words),
    hasMutedThreads: Boolean(row.has_muted_threads),
    moderationListGate,
  };
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getOtpEmailCopy(
  purpose: OtpPurpose,
  siteName: string,
  code: string,
): { subject: string; description: string } {
  switch (purpose) {
    case 'change_email_current':
      return {
        subject: `${siteName} 更换绑定邮箱身份验证码：${code}`,
        description:
          '你正在申请更换社区账号的绑定邮箱，请使用下方 6 位一次性验证码确认当前邮箱身份（10 分钟内有效）：',
      };
    case 'change_email_new':
      return {
        subject: `${siteName} 新邮箱绑定验证码：${code}`,
        description:
          '你正在将此邮箱绑定为社区账号的新登录邮箱，请使用下方 6 位一次性验证码完成验证（10 分钟内有效）：',
      };
    case 'delete_account':
      return {
        subject: `${siteName} 永久注销账号验证码：${code}`,
        description:
          '你正在申请永久注销社区账号（此操作不可撤销）。如确认继续，请使用下方 6 位一次性验证码（10 分钟内有效）：',
      };
    default:
      return {
        subject: `${siteName} 登录验证码：${code}`,
        description:
          '你正在登录社区账号，请使用下方 6 位一次性验证码（10 分钟内有效）：',
      };
  }
}

async function invalidatePriorUnconsumedOtps(
  c: Context<AppEnv>,
  params: {
    email: string;
    purpose: OtpPurpose;
    userId?: string | null;
    excludeOtpId: string;
  },
): Promise<void> {
  if (params.purpose === 'login') {
    await c.env.DB.prepare(
      `UPDATE email_otps
       SET consumed = 1
       WHERE email = ? AND purpose = 'login' AND consumed = 0 AND id != ?`,
    )
      .bind(params.email, params.excludeOtpId)
      .run();
  } else {
    await c.env.DB.prepare(
      `UPDATE email_otps
       SET consumed = 1
       WHERE email = ? AND purpose = ? AND user_id = ? AND consumed = 0 AND id != ?`,
    )
      .bind(
        params.email,
        params.purpose,
        params.userId ?? '',
        params.excludeOtpId,
      )
      .run();
  }
}

async function issueAndDeliverOtp(
  c: Context<AppEnv>,
  params: {
    email: string;
    purpose: OtpPurpose;
    userId?: string | null;
  },
) {
  const rawEmail = params.email.trim().toLowerCase();
  const isLogin = params.purpose === 'login';

  // Enforce 60-second cooldown scoped by (email, purpose[, user_id])
  const latestOtp = isLogin
    ? await c.env.DB.prepare(
        `SELECT created_at FROM email_otps
         WHERE email = ? AND purpose = 'login'
         ORDER BY created_at DESC LIMIT 1`,
      )
        .bind(rawEmail)
        .first<{ created_at: string }>()
    : await c.env.DB.prepare(
        `SELECT created_at FROM email_otps
         WHERE email = ? AND purpose = ? AND user_id = ?
         ORDER BY created_at DESC LIMIT 1`,
      )
        .bind(rawEmail, params.purpose, params.userId ?? '')
        .first<{ created_at: string }>();

  if (latestOtp) {
    const elapsed = Date.now() - new Date(latestOtp.created_at).getTime();
    if (elapsed >= 0 && elapsed < OTP_COOLDOWN_MS) {
      const waitSec = Math.ceil((OTP_COOLDOWN_MS - elapsed) / 1000);
      return c.json({ error: `发送过于频繁，请 ${waitSec} 秒后再试` }, 429);
    }
  }

  const code = randomSixDigitOtp();
  const codeHash = await hashEmailOtpCode({
    purpose: params.purpose,
    email: rawEmail,
    code,
    userId: params.userId,
  });
  const now = new Date();
  const expiresAt = new Date(now.getTime() + OTP_TTL_MS).toISOString();
  const otpId = crypto.randomUUID();

  await c.env.DB.prepare(
    `INSERT INTO email_otps (id, email, code_hash, attempts, consumed, expires_at, created_at, purpose, user_id)
     VALUES (?, ?, ?, 0, 0, ?, ?, ?, ?)`,
  )
    .bind(
      otpId,
      rawEmail,
      codeHash,
      expiresAt,
      now.toISOString(),
      params.purpose,
      params.userId ?? null,
    )
    .run();

  const config = await ensureAdminConfig(
    c.env.DB,
    c.env.ADMIN_INITIAL_PASSWORD,
  );
  const resendApiKey =
    config.resend_api_key.trim() || (c.env.RESEND_API_KEY ?? '').trim();
  const fromEmail =
    config.resend_from_email.trim() ||
    (c.env.RESEND_FROM_EMAIL ?? '').trim() ||
    'onboarding@resend.dev';
  const siteName = config.site_name.trim() || 'dev社区';

  if (resendApiKey) {
    const copy = getOtpEmailCopy(params.purpose, siteName, code);
    const html = `
      <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:480px;margin:0 auto;padding:32px 24px;background:#faf8f5;border-radius:16px;color:#18181b;">
        <h2 style="margin:0 0 12px;font-size:20px;">${escapeHtml(siteName)}</h2>
        <p style="margin:0 0 20px;font-size:14px;color:#52525b;">${escapeHtml(copy.description)}</p>
        <div style="background:#ffffff;border:1px solid #e4e4e7;border-radius:12px;padding:18px;text-align:center;font-size:32px;font-weight:700;letter-spacing:8px;color:#18181b;">
          ${code}
        </div>
        <p style="margin:20px 0 0;font-size:12px;color:#a1a1aa;">如果这不是你的操作，请忽略此邮件。</p>
      </div>
    `;

    try {
      const resendRes = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [rawEmail],
          subject: copy.subject,
          html,
        }),
      });

      if (!resendRes.ok) {
        await c.env.DB.prepare('DELETE FROM email_otps WHERE id = ?')
          .bind(otpId)
          .run();
        return c.json({ error: '验证码发送失败，请稍后重试' }, 502);
      }

      await invalidatePriorUnconsumedOtps(c, {
        email: rawEmail,
        purpose: params.purpose,
        userId: params.userId,
        excludeOtpId: otpId,
      });

      return c.json({
        ok: true,
        expiresInSeconds: 600,
        deliveryMode: 'resend' as const,
      });
    } catch {
      await c.env.DB.prepare('DELETE FROM email_otps WHERE id = ?')
        .bind(otpId)
        .run();
      return c.json({ error: '邮件服务暂时不可用，请稍后重试' }, 502);
    }
  }

  let hostname = '';
  try {
    hostname = new URL(c.req.url).hostname.toLowerCase();
  } catch {
    hostname = '';
  }
  const allowDevFallback =
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname === '::1' ||
    c.env.ALLOW_DEV_OTP_FALLBACK === 'true';

  if (!allowDevFallback) {
    await c.env.DB.prepare('DELETE FROM email_otps WHERE id = ?')
      .bind(otpId)
      .run();
    return c.json(
      {
        error: '登录邮件服务暂不可用，请稍后重试或联系站点管理员',
      },
      503,
    );
  }

  await invalidatePriorUnconsumedOtps(c, {
    email: rawEmail,
    purpose: params.purpose,
    userId: params.userId,
    excludeOtpId: otpId,
  });

  return c.json({
    ok: true,
    expiresInSeconds: 600,
    deliveryMode: 'dev_fallback' as const,
    devCode: code,
  });
}

function applyVaultRemovalCookies(
  c: Context<AppEnv>,
  entries: VaultEntry[],
  removedUserId: string,
) {
  const secure = isHttpsRequest(c.req.url, c.req.raw.headers);
  const remaining = entries.filter((e) => e.user.id !== removedUserId);
  const nextActive = remaining[0] ?? null;

  if (nextActive) {
    setCookie(c, USER_SESSION_COOKIE, nextActive.token, {
      path: '/',
      httpOnly: true,
      sameSite: 'Lax',
      maxAge: USER_SESSION_TTL_SECONDS,
      secure,
    });
    setCookie(
      c,
      USER_SESSION_VAULT_COOKIE,
      serializeSessionVault(remaining.map((e) => e.token)),
      {
        path: '/',
        httpOnly: true,
        sameSite: 'Lax',
        maxAge: USER_SESSION_TTL_SECONDS,
        secure,
      },
    );
  } else {
    deleteCookie(c, USER_SESSION_COOKIE, {
      path: '/',
      httpOnly: true,
      sameSite: 'Lax',
      secure,
    });
    deleteCookie(c, USER_SESSION_VAULT_COOKIE, {
      path: '/',
      httpOnly: true,
      sameSite: 'Lax',
      secure,
    });
  }

  return {
    activeUser: nextActive?.user ?? null,
    accounts: serializeAccountSummaries(remaining, nextActive?.user.id ?? null),
  };
}

async function finalizeVaultAccountRemoval(
  c: Context<AppEnv>,
  removedUserId: string,
  statements: Parameters<AppEnv['Bindings']['DB']['batch']>[0],
): Promise<Response> {
  const { entries } = await resolveVaultAccounts(c);

  await c.env.DB.batch(statements);

  const vaultResult = applyVaultRemovalCookies(c, entries, removedUserId);

  return c.json({
    ok: true,
    activeUser: vaultResult.activeUser,
    accounts: vaultResult.accounts,
  });
}

async function issueLoginSessionResponse(
  c: Context<AppEnv>,
  user: UserRow,
  options: {
    isNewUser: boolean;
    reactivated: boolean;
    authMethod: LoginAuthMethod;
    usedRecoveryCode?: boolean;
    recoveryCodesRemaining?: number;
  },
) {
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const existingVault = await resolveVaultAccounts(c);

  const sessionId = crypto.randomUUID();
  const historyId = crypto.randomUUID();
  const rawToken = randomTokenHex(32);
  const tokenHash = await sha256Hex(rawToken);
  const sessionExpiresAt = new Date(
    nowMs + USER_SESSION_TTL_SECONDS * 1000,
  ).toISOString();
  const deviceMeta = parseSessionDeviceMeta(c.req.header('user-agent'));

  // Detect new device against recent 90-day login history (exempt first-time registration)
  let isNewDevice = false;
  if (!options.isNewUser) {
    const cutoffIso = new Date(
      nowMs - LOGIN_HISTORY_RETENTION_MS,
    ).toISOString();
    const knownDevice = await c.env.DB.prepare(
      `SELECT 1 AS matched
       FROM user_login_history
       WHERE user_id = ? AND device_label = ? AND created_at >= ?
       LIMIT 1`,
    )
      .bind(user.id, deviceMeta.deviceLabel, cutoffIso)
      .first<{ matched: number }>();
    isNewDevice = !knownDevice;
  }

  const alertEnabled =
    user.login_alert_new_device_email === undefined ||
    user.login_alert_new_device_email === null
      ? true
      : Number(user.login_alert_new_device_email) !== 0;

  const initialAlertEmailStatus: LoginAlertEmailStatus = !isNewDevice
    ? 'not_needed'
    : !alertEnabled
      ? 'skipped_disabled'
      : 'pending';

  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO sessions (id, user_id, token_hash, device_label, client_type, last_active_at, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(
      sessionId,
      user.id,
      tokenHash,
      deviceMeta.deviceLabel,
      deviceMeta.clientType,
      nowIso,
      sessionExpiresAt,
      nowIso,
    ),
    c.env.DB.prepare(
      `INSERT INTO user_login_history (
         id, user_id, session_id, device_label, client_type, auth_method,
         is_new_device, status, alert_email_status, expires_at, created_at
       )
       VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?)`,
    ).bind(
      historyId,
      user.id,
      sessionId,
      deviceMeta.deviceLabel,
      deviceMeta.clientType,
      options.authMethod,
      isNewDevice ? 1 : 0,
      initialAlertEmailStatus,
      sessionExpiresAt,
      nowIso,
    ),
  ]);

  // Deduplicate same-user tokens and enforce max 5 accounts in vault
  const replacedEntries = existingVault.entries.filter(
    (e) => e.user.id === user.id,
  );
  const keptEntries = existingVault.entries.filter(
    (e) => e.user.id !== user.id,
  );
  const overflowedEntries = keptEntries.slice(MAX_VAULT_SESSIONS - 1);
  const finalKeptEntries = keptEntries.slice(0, MAX_VAULT_SESSIONS - 1);

  const hashesToRevoke = [...replacedEntries, ...overflowedEntries].map(
    (e) => e.tokenHash,
  );
  if (hashesToRevoke.length > 0) {
    const placeholders = hashesToRevoke.map(() => '?').join(', ');
    await c.env.DB.batch([
      c.env.DB.prepare(
        `UPDATE user_login_history
         SET status = 'logged_out', ended_at = ?
         WHERE status = 'active'
           AND session_id IN (SELECT id FROM sessions WHERE token_hash IN (${placeholders}))`,
      ).bind(nowIso, ...hashesToRevoke),
      c.env.DB.prepare(
        `DELETE FROM sessions WHERE token_hash IN (${placeholders})`,
      ).bind(...hashesToRevoke),
    ]);
  }

  let securityUrl = '/settings/security?focus=sessions';
  try {
    securityUrl = `${new URL(c.req.url).origin}/settings/security?focus=sessions`;
  } catch {
    securityUrl = '/settings/security?focus=sessions';
  }

  if (isNewDevice) {
    try {
      await createOrUpdateNotification(c.env, {
        recipientId: user.id,
        actorId: user.id,
        type: 'security_new_device_login',
        contentPreview: buildNewDeviceLoginNotificationPreview({
          deviceLabel: deviceMeta.deviceLabel,
          authMethod: options.authMethod,
          loginAtIso: nowIso,
        }),
      });
    } catch (err) {
      console.error(
        `[auth] Failed to create security_new_device_login notification for user ${user.id}:`,
        err,
      );
    }
  }

  runInBackground(
    c,
    async () => {
      if (isNewDevice && alertEnabled) {
        const config = await ensureAdminConfig(
          c.env.DB,
          c.env.ADMIN_INITIAL_PASSWORD,
        );
        const resendApiKey =
          config.resend_api_key.trim() || (c.env.RESEND_API_KEY ?? '').trim();
        const fromEmail =
          config.resend_from_email.trim() ||
          (c.env.RESEND_FROM_EMAIL ?? '').trim() ||
          'onboarding@resend.dev';
        const siteName = config.site_name.trim() || 'dev社区';

        await sendNewDeviceLoginAlertEmail({
          db: c.env.DB,
          historyId,
          toEmail: user.email,
          resendApiKey,
          fromEmail,
          siteName,
          nickname: user.nickname,
          deviceLabel: deviceMeta.deviceLabel,
          authMethod: options.authMethod,
          loginAtIso: nowIso,
          securityUrl,
        });
      }

      await pruneUserLoginHistory(c.env.DB, user.id, nowMs);
    },
    'new-device-login-alert',
  );

  const nextVaultTokens = [rawToken, ...finalKeptEntries.map((e) => e.token)];
  setUserSessionCookies(c, rawToken, nextVaultTokens);

  const pinnedPostIds = await getOrderedUserPinnedPostIds(c.env.DB, user.id);

  return c.json({
    ok: true,
    isNewUser: options.isNewUser,
    ...(options.reactivated ? { reactivated: true } : {}),
    ...(options.usedRecoveryCode
      ? {
          usedRecoveryCode: true,
          recoveryCodesRemaining: options.recoveryCodesRemaining ?? 0,
        }
      : {}),
    user: {
      ...mapUserRow(user),
      pinnedPostIds,
    },
  });
}

export const authRoutes = new Hono<AppEnv>();

authRoutes.post('/send-code', async (c) => {
  const body = await c.req.json<{ email?: unknown }>().catch(() => null);
  const rawEmail =
    typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (!isValidEmail(rawEmail)) {
    return c.json({ error: '请输入有效的邮箱地址' }, 400);
  }

  if (await isOfficialAccountEmail(c.env.DB, rawEmail)) {
    return c.json({ error: '官方系统账号不支持直接登录' }, 403);
  }

  return issueAndDeliverOtp(c, { email: rawEmail, purpose: 'login' });
});

authRoutes.post('/verify-code', async (c) => {
  const body = await c.req
    .json<{ email?: unknown; code?: unknown; nickname?: unknown }>()
    .catch(() => null);
  const rawEmail =
    typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  const code = typeof body?.code === 'string' ? body.code.trim() : '';
  const requestedNickname =
    typeof body?.nickname === 'string' ? body.nickname.trim().slice(0, 30) : '';

  if (!isValidEmail(rawEmail) || !/^\d{6}$/.test(code)) {
    return c.json({ error: '请输入正确的邮箱和 6 位数字验证码' }, 400);
  }

  if (await isOfficialAccountEmail(c.env.DB, rawEmail)) {
    return c.json({ error: '官方系统账号不支持直接登录' }, 403);
  }
  if (requestedNickname && isReservedOfficialNickname(requestedNickname)) {
    return c.json(
      { error: '该昵称为系统保留官方账号名称，请更换其他昵称' },
      400,
    );
  }

  const verifyResult = await verifyScopedOtp({
    db: c.env.DB,
    purpose: 'login',
    email: rawEmail,
    code,
    consume: true,
  });
  if (!verifyResult.ok) {
    return c.json(
      { error: verifyResult.error ?? '验证码无效，请重新获取' },
      verifyResult.status ?? 401,
    );
  }

  const nowIso = new Date().toISOString();
  let isNewUser = false;
  let reactivated = false;
  let user = await c.env.DB.prepare(
    `SELECT u.status, ${AUTH_USER_SELECT_COLUMNS}
     FROM users u
     LEFT JOIN user_profiles up ON up.user_id = u.id
     WHERE u.email = ?
     LIMIT 1`,
  )
    .bind(rawEmail)
    .first<UserRow>();

  if (!user) {
    isNewUser = true;
    const userId = crypto.randomUUID();
    const rawDefaultNick =
      requestedNickname || rawEmail.split('@')[0].slice(0, 24) || '社区旅人';
    const defaultNick = isReservedOfficialNickname(rawDefaultNick)
      ? `${rawDefaultNick.slice(0, 20)}_user`
      : rawDefaultNick;
    const avatarSeed = (await sha256Hex(rawEmail)).slice(0, 12);

    await c.env.DB.prepare(
      `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'active', ?, ?)`,
    )
      .bind(
        userId,
        rawEmail,
        defaultNick,
        defaultNick.toLowerCase(),
        avatarSeed,
        nowIso,
        nowIso,
      )
      .run();

    user = {
      id: userId,
      email: rawEmail,
      nickname: defaultNick,
      avatar_seed: avatarSeed,
      avatar_url: '',
      bio: '',
      banner_url: '',
      links_json: '[]',
      dm_policy: 'everyone',
      login_alert_new_device_email: 1,
      is_private: 0,
      post_subscription_policy: 'followers',
      require_alt_text: 0,
      following_hide_reposts: 0,
      following_hide_replies: 0,
      following_hide_quotes: 0,
      preferred_languages_json: '[]',
      default_post_language: null,
      default_comment_sort: 'oldest',
      status: 'active',
      created_at: nowIso,
    };
  } else {
    const totpFactor = await getUserTotpFactor(c.env.DB, user.id);
    if (totpFactor && Number(totpFactor.enabled) === 1) {
      const challenge = await createLoginMfaChallenge({
        db: c.env.DB,
        userId: user.id,
        reactivated: user.status === 'deactivated',
      });
      return c.json({
        ok: true,
        requiresTwoFactor: true,
        challengeToken: challenge.challengeToken,
        expiresInSeconds: challenge.expiresInSeconds,
        methods: ['totp', 'recovery_code'] as const,
      });
    }

    if (user.status === 'deactivated') {
      reactivated = true;
      await c.env.DB.prepare(
        `UPDATE users
         SET status = 'active', deactivated_at = NULL, updated_at = ?
         WHERE id = ?`,
      )
        .bind(nowIso, user.id)
        .run();
      user = { ...user, status: 'active' };
    }
  }

  return issueLoginSessionResponse(c, user, {
    isNewUser,
    reactivated,
    authMethod: 'email_otp',
  });
});

authRoutes.post('/verify-2fa', async (c) => {
  const body = await c.req
    .json<{
      challengeToken?: unknown;
      code?: unknown;
      recoveryCode?: unknown;
    }>()
    .catch(() => null);

  const challengeToken =
    typeof body?.challengeToken === 'string' ? body.challengeToken.trim() : '';
  const totpCode = typeof body?.code === 'string' ? body.code.trim() : '';
  const recoveryCode =
    typeof body?.recoveryCode === 'string' ? body.recoveryCode.trim() : '';

  if (!challengeToken) {
    return c.json({ error: '登录验证会话无效，请重新获取邮箱验证码' }, 400);
  }
  if (!totpCode && !recoveryCode) {
    return c.json({ error: '请输入 6 位动态口令或一次性备用恢复码' }, 400);
  }

  const keyResult = resolveTotpEncryptionKey(c.env, c.req.url);
  if (!keyResult.ok) {
    return c.json({ error: keyResult.error }, 503);
  }

  const tokenHash = await sha256Hex(challengeToken);
  const challenge = await c.env.DB.prepare(
    `SELECT id, user_id, attempts, consumed, reactivated, expires_at
     FROM auth_mfa_challenges
     WHERE token_hash = ?
     LIMIT 1`,
  )
    .bind(tokenHash)
    .first<{
      id: string;
      user_id: string;
      attempts: number;
      consumed: number;
      reactivated: number;
      expires_at: string;
    }>();

  if (!challenge || Number(challenge.consumed) !== 0) {
    return c.json({ error: '二次验证会话无效或已失效，请重新登录' }, 401);
  }

  const nowMs = Date.now();
  if (new Date(challenge.expires_at).getTime() <= nowMs) {
    await c.env.DB.prepare(
      'UPDATE auth_mfa_challenges SET consumed = 1 WHERE id = ?',
    )
      .bind(challenge.id)
      .run();
    return c.json({ error: '二次验证已超时，请重新获取邮箱验证码登录' }, 401);
  }

  if (Number(challenge.attempts) >= MFA_CHALLENGE_MAX_ATTEMPTS) {
    await c.env.DB.prepare(
      'UPDATE auth_mfa_challenges SET consumed = 1 WHERE id = ?',
    )
      .bind(challenge.id)
      .run();
    return c.json(
      { error: '二次验证错误次数过多，请重新获取邮箱验证码登录' },
      429,
    );
  }

  const verifyResult = await verifyUserSecondFactor({
    db: c.env.DB,
    userId: challenge.user_id,
    encryptionKey: keyResult.key,
    totpCode: recoveryCode ? undefined : totpCode,
    recoveryCode: recoveryCode || undefined,
    allowRecoveryCode: true,
    trackFactorAttempts: false,
    nowMs,
  });

  if (!verifyResult.ok) {
    if (verifyResult.status === 401) {
      const attemptRes = await c.env.DB.prepare(
        `UPDATE auth_mfa_challenges
         SET attempts = attempts + 1,
             consumed = CASE WHEN attempts + 1 >= ? THEN 1 ELSE consumed END
         WHERE id = ? AND consumed = 0 AND attempts < ?`,
      )
        .bind(
          MFA_CHALLENGE_MAX_ATTEMPTS,
          challenge.id,
          MFA_CHALLENGE_MAX_ATTEMPTS,
        )
        .run();

      const nextAttempts = Number(challenge.attempts) + 1;
      if (
        !attemptRes.meta.changes ||
        attemptRes.meta.changes === 0 ||
        nextAttempts >= MFA_CHALLENGE_MAX_ATTEMPTS
      ) {
        return c.json(
          { error: '二次验证错误次数过多，请重新获取邮箱验证码登录' },
          429,
        );
      }
    }
    return c.json(
      { error: verifyResult.error ?? '双因素验证失败，请核对后重试' },
      verifyResult.status ?? 401,
    );
  }

  const nowIso = new Date(nowMs).toISOString();
  const consumeRes = await c.env.DB.prepare(
    `UPDATE auth_mfa_challenges
     SET consumed = 1
     WHERE id = ? AND consumed = 0 AND attempts < ? AND expires_at > ?`,
  )
    .bind(challenge.id, MFA_CHALLENGE_MAX_ATTEMPTS, nowIso)
    .run();

  if (!consumeRes.meta.changes || consumeRes.meta.changes < 1) {
    return c.json({ error: '二次验证会话已被使用或已过期，请重新登录' }, 401);
  }

  let user = await c.env.DB.prepare(
    `SELECT u.status, ${AUTH_USER_SELECT_COLUMNS}
     FROM users u
     LEFT JOIN user_profiles up ON up.user_id = u.id
     WHERE u.id = ?
     LIMIT 1`,
  )
    .bind(challenge.user_id)
    .first<UserRow>();

  if (!user) {
    return c.json({ error: '账号不存在或已被注销' }, 401);
  }

  let reactivated = false;
  if (Number(challenge.reactivated) === 1 || user.status === 'deactivated') {
    reactivated = true;
    await c.env.DB.prepare(
      `UPDATE users
       SET status = 'active', deactivated_at = NULL, updated_at = ?
       WHERE id = ?`,
    )
      .bind(nowIso, user.id)
      .run();
    user = { ...user, status: 'active' };
  }

  return issueLoginSessionResponse(c, user, {
    isNewUser: false,
    reactivated,
    authMethod:
      verifyResult.method === 'recovery_code' ? 'recovery_code' : 'totp',
    usedRecoveryCode: verifyResult.method === 'recovery_code',
    recoveryCodesRemaining: verifyResult.recoveryCodesRemaining,
  });
});

authRoutes.get('/me', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ authenticated: false, user: null });
  }
  const pinnedPostIds = await getOrderedUserPinnedPostIds(c.env.DB, user.id);
  return c.json({
    authenticated: true,
    user: serializeAuthUser(user, { pinnedPostIds }),
  });
});

authRoutes.get('/accounts', async (c) => {
  const { activeUserId, entries } = await resolveVaultAccounts(c);
  return c.json({
    activeUserId,
    accounts: serializeAccountSummaries(entries, activeUserId),
  });
});

authRoutes.post('/switch', async (c) => {
  const { activeUserId, entries } = await resolveVaultAccounts(c);
  if (!activeUserId) {
    return c.json({ error: '请先登录' }, 401);
  }

  const body = await c.req.json<{ userId?: unknown }>().catch(() => null);
  const targetUserId =
    typeof body?.userId === 'string' ? body.userId.trim() : '';
  if (!targetUserId) {
    return c.json({ error: '请提供要切换的账号 ID' }, 400);
  }

  const targetEntry = entries.find((e) => e.user.id === targetUserId);
  if (!targetEntry) {
    return c.json({ error: '目标账号未在当前浏览器登录或已退出' }, 403);
  }

  setUserSessionCookies(
    c,
    targetEntry.token,
    entries.map((e) => e.token),
  );

  const pinnedPostIds = await getOrderedUserPinnedPostIds(
    c.env.DB,
    targetEntry.user.id,
  );

  return c.json({
    ok: true,
    user: serializeAuthUser(targetEntry.user, { pinnedPostIds }),
    accounts: serializeAccountSummaries(entries, targetUserId),
  });
});

authRoutes.post('/logout', async (c) => {
  const body = await c.req
    .json<{ userId?: unknown; all?: unknown }>()
    .catch(() => ({}) as { userId?: unknown; all?: unknown });
  const logoutAll = Boolean(
    body && typeof body === 'object' && body.all === true,
  );
  const requestedUserId =
    body && typeof body === 'object' && typeof body.userId === 'string'
      ? body.userId.trim()
      : '';

  const { activeUserId, activeTokenHash, entries } =
    await resolveVaultAccounts(c);
  const secure = isHttpsRequest(c.req.url, c.req.raw.headers);
  const nowIso = new Date().toISOString();

  if (logoutAll) {
    const hashesToDelete = Array.from(
      new Set([
        ...entries.map((e) => e.tokenHash),
        ...(activeTokenHash ? [activeTokenHash] : []),
      ]),
    );
    if (hashesToDelete.length > 0) {
      const placeholders = hashesToDelete.map(() => '?').join(', ');
      await c.env.DB.batch([
        c.env.DB.prepare(
          `UPDATE user_login_history
           SET status = 'logged_out', ended_at = ?
           WHERE status = 'active'
             AND session_id IN (SELECT id FROM sessions WHERE token_hash IN (${placeholders}))`,
        ).bind(nowIso, ...hashesToDelete),
        c.env.DB.prepare(
          `DELETE FROM sessions WHERE token_hash IN (${placeholders})`,
        ).bind(...hashesToDelete),
      ]);
    }
    clearUserSessionCookies(c, secure);
    return c.json({ ok: true, activeUser: null, accounts: [] });
  }

  if (requestedUserId) {
    const targetEntry = entries.find((e) => e.user.id === requestedUserId);
    if (!targetEntry) {
      return c.json({ error: '无权退出未在当前浏览器登录的账号' }, 403);
    }

    await c.env.DB.batch([
      c.env.DB.prepare(
        `UPDATE user_login_history
         SET status = 'logged_out', ended_at = ?
         WHERE status = 'active'
           AND session_id IN (SELECT id FROM sessions WHERE token_hash = ?)`,
      ).bind(nowIso, targetEntry.tokenHash),
      c.env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(
        targetEntry.tokenHash,
      ),
    ]);

    const remaining = entries.filter((e) => e.user.id !== requestedUserId);
    const nextActive =
      requestedUserId === activeUserId
        ? (remaining[0] ?? null)
        : (remaining.find((e) => e.user.id === activeUserId) ??
          remaining[0] ??
          null);

    return finalizeLogoutResponse(c, remaining, nextActive, secure);
  }

  // Default: logout current active session and fall back to next remaining vault session if any
  const hashesToDelete = Array.from(
    new Set([
      ...(activeTokenHash ? [activeTokenHash] : []),
      ...entries
        .filter((e) => e.user.id === activeUserId)
        .map((e) => e.tokenHash),
    ]),
  );
  if (hashesToDelete.length > 0) {
    const placeholders = hashesToDelete.map(() => '?').join(', ');
    await c.env.DB.batch([
      c.env.DB.prepare(
        `UPDATE user_login_history
         SET status = 'logged_out', ended_at = ?
         WHERE status = 'active'
           AND session_id IN (SELECT id FROM sessions WHERE token_hash IN (${placeholders}))`,
      ).bind(nowIso, ...hashesToDelete),
      c.env.DB.prepare(
        `DELETE FROM sessions WHERE token_hash IN (${placeholders})`,
      ).bind(...hashesToDelete),
    ]);
  }

  const remaining = activeUserId
    ? entries.filter((e) => e.user.id !== activeUserId)
    : entries;
  const nextActive = remaining[0] ?? null;

  return finalizeLogoutResponse(c, remaining, nextActive, secure);
});

authRoutes.patch('/profile', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录' }, 401);
  }
  if (await isOfficialUserId(c.env.DB, user.id)) {
    return c.json({ error: '官方系统账号资料不可修改' }, 403);
  }

  const body = await c.req
    .json<{
      nickname?: unknown;
      bio?: unknown;
      avatarUrl?: unknown;
      bannerUrl?: unknown;
      links?: unknown;
      fields?: unknown;
      isBot?: unknown;
    }>()
    .catch(() => null);
  if (!body || typeof body !== 'object') {
    return c.json({ error: '请求格式错误' }, 400);
  }

  const hasNickname = body.nickname !== undefined;
  const hasBio = body.bio !== undefined;
  const hasAvatarUrl = body.avatarUrl !== undefined;
  const hasBannerUrl = body.bannerUrl !== undefined;
  const rawLinksPayload = body.links !== undefined ? body.links : body.fields;
  const hasLinks = body.links !== undefined || body.fields !== undefined;
  const hasIsBot = body.isBot !== undefined;

  if (
    !hasNickname &&
    !hasBio &&
    !hasAvatarUrl &&
    !hasBannerUrl &&
    !hasLinks &&
    !hasIsBot
  ) {
    return c.json({ error: '请至少提供一项需要更新的资料字段' }, 400);
  }

  let nextNickname = user.nickname;
  if (hasNickname) {
    if (typeof body.nickname !== 'string') {
      return c.json({ error: '昵称格式无效' }, 400);
    }
    const trimmed = body.nickname.trim();
    if (trimmed.length < 1 || trimmed.length > 30) {
      return c.json({ error: '昵称长度需在 1 到 30 个字符之间' }, 400);
    }
    if (isReservedOfficialNickname(trimmed)) {
      return c.json(
        { error: '该昵称为系统保留官方账号名称，请更换其他昵称' },
        400,
      );
    }
    nextNickname = trimmed;
  }

  let nextBio = user.bio;
  if (hasBio) {
    if (typeof body.bio !== 'string') {
      return c.json({ error: '个人简介格式无效' }, 400);
    }
    const trimmed = body.bio.trim();
    if (trimmed.length > 200) {
      return c.json({ error: '个人简介不能超过 200 个字符' }, 400);
    }
    nextBio = trimmed;
  }

  let nextAvatarUrl = user.avatarUrl;
  if (hasAvatarUrl) {
    if (typeof body.avatarUrl !== 'string') {
      return c.json({ error: '头像链接格式无效' }, 400);
    }
    const trimmed = body.avatarUrl.trim();
    if (!isValidImageUrl(trimmed)) {
      return c.json(
        { error: '头像链接仅支持站内上传路径或 http/https 地址' },
        400,
      );
    }
    nextAvatarUrl = trimmed;
  }

  let nextBannerUrl = user.bannerUrl;
  if (hasBannerUrl) {
    if (typeof body.bannerUrl !== 'string') {
      return c.json({ error: '封面图链接格式无效' }, 400);
    }
    const trimmed = body.bannerUrl.trim();
    if (!isValidImageUrl(trimmed)) {
      return c.json(
        { error: '封面图链接仅支持站内上传路径或 http/https 地址' },
        400,
      );
    }
    nextBannerUrl = trimmed;
  }

  let nextIsBot = Boolean(user.isBot);
  if (hasIsBot) {
    if (typeof body.isBot !== 'boolean') {
      return c.json({ error: '自动化账号标记格式无效' }, 400);
    }
    nextIsBot = body.isBot;
  }

  let nextLinks = user.links;
  let linkVerification:
    | {
        verificationResults: ProfileLinkVerificationResult[];
        summary: ProfileLinkVerificationSummary;
      }
    | undefined;
  const linksToVerify: ProfileLink[] = [];
  if (hasLinks) {
    const sanitizedLinks = sanitizeProfileLinks(rawLinksPayload);
    if (!sanitizedLinks.ok) {
      return c.json({ error: sanitizedLinks.error }, 400);
    }

    const existingByUrl = new Map<string, ProfileLink>();
    for (const existing of user.links) {
      if (!isProfileLinkUrlItem(existing)) continue;
      existingByUrl.set(existing.url.toLowerCase(), existing);
    }

    const mergedLinks: ProfileLink[] = [];
    const verificationResults: ProfileLinkVerificationResult[] = [];
    let verifiedCount = 0;

    for (const link of sanitizedLinks.links) {
      if (!isProfileLinkUrlItem(link)) {
        mergedLinks.push({ label: link.label, url: link.url, type: 'text' });
        continue;
      }
      const existing = existingByUrl.get(link.url.toLowerCase());
      if (existing) {
        if (existing.verifiedAt) {
          mergedLinks.push({
            label: link.label,
            url: link.url,
            verifiedAt: existing.verifiedAt,
          });
          verificationResults.push({
            url: link.url,
            verified: true,
            verifiedAt: existing.verifiedAt,
            checked: false,
          });
          verifiedCount += 1;
        } else {
          mergedLinks.push({ label: link.label, url: link.url });
          verificationResults.push({
            url: link.url,
            verified: false,
            checked: false,
          });
        }
      } else {
        const pendingLink: ProfileLink = { label: link.label, url: link.url };
        mergedLinks.push(pendingLink);
        linksToVerify.push(pendingLink);
        verificationResults.push({
          url: link.url,
          verified: false,
          checked: false,
        });
      }
    }

    nextLinks = mergedLinks;
    linkVerification = {
      verificationResults,
      summary: {
        total: verificationResults.length,
        verified: verifiedCount,
        unverified: verificationResults.length - verifiedCount,
      },
    };
  }

  const nowIso = new Date().toISOString();
  const statements = [];
  if (hasNickname && hasIsBot) {
    statements.push(
      c.env.DB.prepare(
        'UPDATE users SET nickname = ?, nickname_lower = ?, is_bot = ?, updated_at = ? WHERE id = ?',
      ).bind(
        nextNickname,
        nextNickname.toLowerCase(),
        nextIsBot ? 1 : 0,
        nowIso,
        user.id,
      ),
    );
  } else if (hasNickname) {
    statements.push(
      c.env.DB.prepare(
        'UPDATE users SET nickname = ?, nickname_lower = ?, updated_at = ? WHERE id = ?',
      ).bind(nextNickname, nextNickname.toLowerCase(), nowIso, user.id),
    );
  } else if (hasIsBot) {
    statements.push(
      c.env.DB.prepare(
        'UPDATE users SET is_bot = ?, updated_at = ? WHERE id = ?',
      ).bind(nextIsBot ? 1 : 0, nowIso, user.id),
    );
  }
  if (hasBio || hasAvatarUrl || hasBannerUrl || hasLinks) {
    statements.push(
      c.env.DB.prepare(
        `INSERT INTO user_profiles (user_id, avatar_url, bio, banner_url, links_json, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(user_id) DO UPDATE SET
           avatar_url = excluded.avatar_url,
           bio = excluded.bio,
           banner_url = excluded.banner_url,
           links_json = excluded.links_json,
           updated_at = excluded.updated_at`,
      ).bind(
        user.id,
        nextAvatarUrl,
        nextBio,
        nextBannerUrl,
        JSON.stringify(nextLinks),
        nowIso,
      ),
    );
  }

  await c.env.DB.batch(statements);

  if (linksToVerify.length > 0) {
    const profileUrl = buildUserProfileUrl(c, user.id);
    const db = c.env.DB;
    const userId = user.id;
    runInBackground(
      c,
      async () => {
        const verifiedBatch = await verifyProfileLinksRelMe(linksToVerify, {
          profileUrl,
        });
        const verifiedAtByUrl = new Map<string, string>();
        for (const item of verifiedBatch.links) {
          if (item.verifiedAt) {
            verifiedAtByUrl.set(item.url.toLowerCase(), item.verifiedAt);
          }
        }
        if (verifiedAtByUrl.size === 0) {
          return;
        }

        // Re-read the latest persisted links_json and merge verifiedAt only for
        // matching URLs that still exist, retrying once if a concurrent save
        // updated links_json between our SELECT and UPDATE.
        for (let attempt = 0; attempt < 2; attempt += 1) {
          const row = await db
            .prepare('SELECT links_json FROM user_profiles WHERE user_id = ?')
            .bind(userId)
            .first<{ links_json: string | null }>();
          if (!row || typeof row.links_json !== 'string') {
            return;
          }

          const latestLinks = parseProfileLinksJson(row.links_json);
          let changed = false;
          const updatedLinks = latestLinks.map((item) => {
            if (!isProfileLinkUrlItem(item) || item.verifiedAt) return item;
            const verifiedAt = verifiedAtByUrl.get(item.url.toLowerCase());
            if (!verifiedAt) return item;
            changed = true;
            return { ...item, verifiedAt };
          });

          if (!changed) {
            return;
          }

          const updateResult = await db
            .prepare(
              'UPDATE user_profiles SET links_json = ?, updated_at = ? WHERE user_id = ? AND links_json = ?',
            )
            .bind(
              JSON.stringify(updatedLinks),
              new Date().toISOString(),
              userId,
              row.links_json,
            )
            .run();

          if ((updateResult.meta?.changes ?? 0) > 0) {
            return;
          }
        }
      },
      'profile-link-verify',
    );
  }

  return c.json({
    ok: true,
    user: serializeAuthUser(user, {
      nickname: nextNickname,
      avatarUrl: nextAvatarUrl,
      bio: nextBio,
      bannerUrl: nextBannerUrl,
      links: nextLinks,
      isBot: nextIsBot,
    }),
    ...(linkVerification
      ? {
          verificationResults: linkVerification.verificationResults,
          summary: linkVerification.summary,
        }
      : {}),
  });
});

authRoutes.post('/profile/links/verify', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录' }, 401);
  }
  if (await isOfficialUserId(c.env.DB, user.id)) {
    return c.json({ error: '官方系统账号资料不可修改' }, 403);
  }

  const hasUrlLinks = user.links.some((link) => isProfileLinkUrlItem(link));
  if (!hasUrlLinks) {
    return c.json({
      ok: true,
      user: serializeAuthUser(user, { links: user.links }),
      verificationResults: [],
      summary: {
        total: 0,
        verified: 0,
        unverified: 0,
      },
    });
  }

  const nowMs = Date.now();
  const lastVerifiedAt = profileLinkVerifyCooldowns.get(user.id);
  if (
    lastVerifiedAt !== undefined &&
    nowMs - lastVerifiedAt < PROFILE_LINK_VERIFY_COOLDOWN_MS
  ) {
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil(
        (PROFILE_LINK_VERIFY_COOLDOWN_MS - (nowMs - lastVerifiedAt)) / 1000,
      ),
    );
    c.header('Retry-After', String(retryAfterSeconds));
    return c.json(
      {
        error: `外链验证过于频繁，请 ${retryAfterSeconds} 秒后再试`,
        retryAfterSeconds,
      },
      429,
    );
  }

  // Prune stale cooldown entries if map grows
  if (profileLinkVerifyCooldowns.size > 500) {
    for (const [uid, ts] of profileLinkVerifyCooldowns.entries()) {
      if (nowMs - ts >= PROFILE_LINK_VERIFY_COOLDOWN_MS) {
        profileLinkVerifyCooldowns.delete(uid);
      }
    }
  }
  profileLinkVerifyCooldowns.set(user.id, nowMs);

  const verifiedBatch = await verifyProfileLinksRelMe(user.links, {
    profileUrl: buildUserProfileUrl(c, user.id),
    forceReverify: true,
  });
  const verifiedLinks = verifiedBatch.links;

  const nowIso = new Date().toISOString();
  await c.env.DB.prepare(
    `INSERT INTO user_profiles (user_id, avatar_url, bio, banner_url, links_json, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET
       links_json = excluded.links_json,
       updated_at = excluded.updated_at`,
  )
    .bind(
      user.id,
      user.avatarUrl,
      user.bio,
      user.bannerUrl,
      JSON.stringify(verifiedLinks),
      nowIso,
    )
    .run();

  return c.json({
    ok: true,
    user: serializeAuthUser(user, { links: verifiedLinks }),
    verificationResults: verifiedBatch.verificationResults,
    summary: verifiedBatch.summary,
  });
});

// --- Account Security Center: Cross-device session management ---

authRoutes.get('/sessions', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录' }, 401);
  }
  const currentToken = getCookie(c, USER_SESSION_COOKIE);
  const currentTokenHash = currentToken ? await sha256Hex(currentToken) : null;
  const nowIso = new Date().toISOString();

  const rows = await c.env.DB.prepare(
    `SELECT id, token_hash,
            COALESCE(NULLIF(device_label, ''), '未知设备') AS device_label,
            COALESCE(NULLIF(client_type, ''), 'web') AS client_type,
            created_at,
            COALESCE(NULLIF(last_active_at, ''), created_at) AS last_active_at,
            expires_at
     FROM sessions
     WHERE user_id = ? AND expires_at > ?
     ORDER BY CASE WHEN token_hash = ? THEN 0 ELSE 1 END ASC,
              COALESCE(NULLIF(last_active_at, ''), created_at) DESC,
              created_at DESC`,
  )
    .bind(user.id, nowIso, currentTokenHash ?? '')
    .all<ActiveSessionRow>();

  const sessions = (rows.results ?? []).map((row) => ({
    id: row.id,
    deviceLabel: row.device_label || '未知设备',
    clientType: (row.client_type || 'web') as SessionClientType,
    createdAt: row.created_at,
    lastActiveAt: row.last_active_at || row.created_at,
    expiresAt: row.expires_at,
    isCurrent: Boolean(currentTokenHash && row.token_hash === currentTokenHash),
  }));

  return c.json({ sessions });
});

authRoutes.delete('/sessions/:sessionId', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录' }, 401);
  }
  const sessionId = (c.req.param('sessionId') ?? '').trim();
  if (!sessionId) {
    return c.json({ error: '无效的会话 ID' }, 400);
  }

  const currentToken = getCookie(c, USER_SESSION_COOKIE);
  const currentTokenHash = currentToken ? await sha256Hex(currentToken) : null;

  const target = await c.env.DB.prepare(
    'SELECT id, token_hash FROM sessions WHERE id = ? AND user_id = ? LIMIT 1',
  )
    .bind(sessionId, user.id)
    .first<{ id: string; token_hash: string }>();

  if (!target) {
    return c.json({ error: '会话不存在或已失效' }, 404);
  }

  if (currentTokenHash && target.token_hash === currentTokenHash) {
    return c.json({ error: '当前设备会话请通过「退出当前账号」操作结束' }, 400);
  }

  const nowIso = new Date().toISOString();
  await c.env.DB.batch([
    c.env.DB.prepare(
      `UPDATE user_login_history
       SET status = 'revoked',
           ended_at = ?,
           alert_acknowledged_at = COALESCE(alert_acknowledged_at, ?)
       WHERE user_id = ? AND session_id = ? AND status = 'active'`,
    ).bind(nowIso, nowIso, user.id, sessionId),
    c.env.DB.prepare('DELETE FROM sessions WHERE id = ? AND user_id = ?').bind(
      sessionId,
      user.id,
    ),
  ]);

  return c.json({ ok: true, revokedSessionId: sessionId });
});

authRoutes.post('/sessions/revoke-others', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录' }, 401);
  }
  const currentToken = getCookie(c, USER_SESSION_COOKIE);
  const currentTokenHash = currentToken ? await sha256Hex(currentToken) : null;
  if (!currentTokenHash) {
    return c.json({ error: '请先登录' }, 401);
  }

  const nowIso = new Date().toISOString();
  const [, res] = await c.env.DB.batch([
    c.env.DB.prepare(
      `UPDATE user_login_history
       SET status = 'revoked',
           ended_at = ?,
           alert_acknowledged_at = COALESCE(alert_acknowledged_at, ?)
       WHERE user_id = ? AND status = 'active'
         AND session_id IN (
           SELECT id FROM sessions WHERE user_id = ? AND token_hash != ?
         )`,
    ).bind(nowIso, nowIso, user.id, user.id, currentTokenHash),
    c.env.DB.prepare(
      'DELETE FROM sessions WHERE user_id = ? AND token_hash != ?',
    ).bind(user.id, currentTokenHash),
  ]);

  return c.json({
    ok: true,
    revokedCount: Number(res?.meta?.changes ?? 0),
  });
});

// --- Account Security Center: Login history & new-device alert preferences ---

authRoutes.get('/login-history', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录' }, 401);
  }
  const currentToken = getCookie(c, USER_SESSION_COOKIE);
  const currentTokenHash = currentToken ? await sha256Hex(currentToken) : null;
  const nowMs = Date.now();

  const rows = await c.env.DB.prepare(
    `SELECT h.id,
            h.session_id,
            COALESCE(NULLIF(h.device_label, ''), '未知设备') AS device_label,
            COALESCE(NULLIF(h.client_type, ''), 'web') AS client_type,
            COALESCE(NULLIF(h.auth_method, ''), 'email_otp') AS auth_method,
            COALESCE(h.is_new_device, 0) AS is_new_device,
            COALESCE(NULLIF(h.status, ''), 'active') AS status,
            COALESCE(NULLIF(h.alert_email_status, ''), 'not_needed') AS alert_email_status,
            h.alert_email_sent_at,
            h.alert_acknowledged_at,
            h.ended_at,
            h.expires_at,
            h.created_at,
            s.token_hash AS active_session_token_hash,
            s.expires_at AS active_session_expires_at
     FROM user_login_history h
     LEFT JOIN sessions s ON s.id = h.session_id AND s.user_id = h.user_id
     WHERE h.user_id = ?
     ORDER BY h.created_at DESC, h.id DESC
     LIMIT ?`,
  )
    .bind(user.id, LOGIN_HISTORY_LIST_LIMIT)
    .all<LoginHistoryRow>();

  const history = (rows.results ?? []).map((row) => {
    const effectiveStatus = resolveLoginHistoryEffectiveStatus(
      {
        status: row.status,
        expires_at: row.expires_at,
        active_session_exists: Boolean(row.active_session_token_hash),
        active_session_expires_at: row.active_session_expires_at,
      },
      nowMs,
    );
    const isCurrent = Boolean(
      effectiveStatus === 'active' &&
        currentTokenHash &&
        row.active_session_token_hash === currentTokenHash,
    );
    return {
      id: row.id,
      sessionId: row.session_id,
      deviceLabel: row.device_label || '未知设备',
      clientType: (row.client_type || 'web') as SessionClientType,
      authMethod: normalizeLoginAuthMethod(row.auth_method),
      isNewDevice: Number(row.is_new_device) === 1,
      status: effectiveStatus,
      isCurrent,
      alertEmailStatus: normalizeLoginAlertEmailStatus(row.alert_email_status),
      alertEmailSentAt: row.alert_email_sent_at,
      alertAcknowledgedAt: row.alert_acknowledged_at ?? null,
      endedAt: row.ended_at,
      expiresAt: row.expires_at,
      createdAt: row.created_at,
    };
  });

  return c.json({
    loginAlertNewDeviceEmail: user.loginAlertNewDeviceEmail !== false,
    history,
  });
});

authRoutes.get('/security/new-device-alerts', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录' }, 401);
  }
  const currentToken = getCookie(c, USER_SESSION_COOKIE);
  const currentTokenHash = currentToken ? await sha256Hex(currentToken) : null;
  const nowMs = Date.now();
  const cutoffIso = new Date(
    nowMs - UNACKNOWLEDGED_NEW_DEVICE_ALERT_WINDOW_MS,
  ).toISOString();

  const rows = await c.env.DB.prepare(
    `SELECT h.id,
            h.session_id,
            COALESCE(NULLIF(h.device_label, ''), '未知设备') AS device_label,
            COALESCE(NULLIF(h.client_type, ''), 'web') AS client_type,
            COALESCE(NULLIF(h.auth_method, ''), 'email_otp') AS auth_method,
            COALESCE(h.is_new_device, 0) AS is_new_device,
            COALESCE(NULLIF(h.status, ''), 'active') AS status,
            COALESCE(NULLIF(h.alert_email_status, ''), 'not_needed') AS alert_email_status,
            h.alert_email_sent_at,
            h.alert_acknowledged_at,
            h.ended_at,
            h.expires_at,
            h.created_at,
            s.token_hash AS active_session_token_hash,
            s.expires_at AS active_session_expires_at
     FROM user_login_history h
     LEFT JOIN sessions s ON s.id = h.session_id AND s.user_id = h.user_id
     WHERE h.user_id = ?
       AND h.is_new_device = 1
       AND h.alert_acknowledged_at IS NULL
       AND COALESCE(NULLIF(h.status, ''), 'active') != 'revoked'
       AND h.created_at >= ?
     ORDER BY h.created_at DESC, h.id DESC
     LIMIT 10`,
  )
    .bind(user.id, cutoffIso)
    .all<LoginHistoryRow>();

  const alerts = (rows.results ?? []).map((row) => {
    const effectiveStatus = resolveLoginHistoryEffectiveStatus(
      {
        status: row.status,
        expires_at: row.expires_at,
        active_session_exists: Boolean(row.active_session_token_hash),
        active_session_expires_at: row.active_session_expires_at,
      },
      nowMs,
    );
    const isCurrent = Boolean(
      effectiveStatus === 'active' &&
        currentTokenHash &&
        row.active_session_token_hash === currentTokenHash,
    );
    return {
      id: row.id,
      sessionId: row.session_id,
      deviceLabel: row.device_label || '未知设备',
      clientType: (row.client_type || 'web') as SessionClientType,
      authMethod: normalizeLoginAuthMethod(row.auth_method),
      status: effectiveStatus,
      isCurrent,
      alertEmailStatus: normalizeLoginAlertEmailStatus(row.alert_email_status),
      createdAt: row.created_at,
    };
  });

  return c.json({
    alerts,
    count: alerts.length,
  });
});

authRoutes.post('/security/new-device-alerts/acknowledge', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录' }, 401);
  }
  const body = await c.req
    .json<{ id?: unknown }>()
    .catch(() => ({ id: undefined }));
  const targetId =
    typeof body?.id === 'string' && body.id.trim().length > 0
      ? body.id.trim()
      : null;

  const nowIso = new Date().toISOString();
  const res = targetId
    ? await c.env.DB.prepare(
        `UPDATE user_login_history
         SET alert_acknowledged_at = ?
         WHERE user_id = ?
           AND id = ?
           AND is_new_device = 1
           AND alert_acknowledged_at IS NULL`,
      )
        .bind(nowIso, user.id, targetId)
        .run()
    : await c.env.DB.prepare(
        `UPDATE user_login_history
         SET alert_acknowledged_at = ?
         WHERE user_id = ?
           AND is_new_device = 1
           AND alert_acknowledged_at IS NULL`,
      )
        .bind(nowIso, user.id)
        .run();

  return c.json({
    ok: true,
    acknowledgedCount: Number(res.meta?.changes ?? 0),
    acknowledgedAt: nowIso,
  });
});

authRoutes.patch('/security/preferences', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录' }, 401);
  }
  const body = await c.req
    .json<{ loginAlertNewDeviceEmail?: unknown }>()
    .catch(() => null);
  if (typeof body?.loginAlertNewDeviceEmail !== 'boolean') {
    return c.json(
      { error: '请提供有效的新设备登录邮件提醒开关状态（布尔值）' },
      400,
    );
  }

  const enabled = body.loginAlertNewDeviceEmail;
  const nowIso = new Date().toISOString();
  await c.env.DB.prepare(
    `UPDATE users
     SET login_alert_new_device_email = ?, updated_at = ?
     WHERE id = ?`,
  )
    .bind(enabled ? 1 : 0, nowIso, user.id)
    .run();

  return c.json({
    ok: true,
    loginAlertNewDeviceEmail: enabled,
  });
});

// --- Account Security Center: TOTP 2FA & Recovery Codes ---

authRoutes.get('/2fa/status', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录' }, 401);
  }
  const isOfficial = await isOfficialAuthUser(c.env.DB, user);
  const status = await getUserTwoFactorStatus(c.env.DB, user.id);
  const keyResult = resolveTotpEncryptionKey(c.env, c.req.url);

  return c.json({
    enabled: status.enabled,
    enabledAt: status.enabledAt,
    recoveryCodesRemaining: status.recoveryCodesRemaining,
    isOfficial,
    configured: keyResult.ok,
  });
});

authRoutes.post('/2fa/totp/setup', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录' }, 401);
  }
  if (await isOfficialAuthUser(c.env.DB, user)) {
    return c.json({ error: '官方系统账号不支持配置双因素认证' }, 403);
  }

  const keyResult = resolveTotpEncryptionKey(c.env, c.req.url);
  if (!keyResult.ok) {
    return c.json({ error: keyResult.error }, 503);
  }

  const existing = await getUserTotpFactor(c.env.DB, user.id);
  if (existing && Number(existing.enabled) === 1) {
    return c.json(
      { error: '当前账号已开启双因素认证，请先关闭后再重新绑定' },
      409,
    );
  }
  if (existing && isFactorLocked(existing)) {
    return c.json({ error: '双因素验证失败次数过多，请 5 分钟后再试' }, 429);
  }

  const secret = generateTotpSecret(20);
  const encrypted = await encryptAes256Gcm(secret, keyResult.key);
  const nowIso = new Date().toISOString();

  await c.env.DB.prepare(
    `INSERT INTO user_totp_factors (
       user_id, secret_ciphertext, secret_iv, enabled, enabled_at,
       last_used_step, failed_attempts, locked_until, created_at, updated_at
     )
     VALUES (?, ?, ?, 0, NULL, NULL, 0, NULL, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET
       secret_ciphertext = excluded.secret_ciphertext,
       secret_iv = excluded.secret_iv,
       enabled = 0,
       enabled_at = NULL,
       last_used_step = NULL,
       failed_attempts = 0,
       locked_until = NULL,
       updated_at = excluded.updated_at`,
  )
    .bind(user.id, encrypted.ciphertext, encrypted.iv, nowIso, nowIso)
    .run();

  const config = await ensureAdminConfig(
    c.env.DB,
    c.env.ADMIN_INITIAL_PASSWORD,
  );
  const issuer = config.site_name.trim() || 'dev社区';
  const accountName = user.email.trim();
  const otpauthUri = buildTotpOtpauthUri({
    issuer,
    accountName,
    secretBase32: secret,
  });

  return c.json({
    ok: true,
    secret,
    otpauthUri,
    issuer,
    accountName,
  });
});

authRoutes.post('/2fa/totp/enable', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录' }, 401);
  }
  if (await isOfficialAuthUser(c.env.DB, user)) {
    return c.json({ error: '官方系统账号不支持配置双因素认证' }, 403);
  }

  const keyResult = resolveTotpEncryptionKey(c.env, c.req.url);
  if (!keyResult.ok) {
    return c.json({ error: keyResult.error }, 503);
  }

  const body = await c.req.json<{ code?: unknown }>().catch(() => null);
  const code = typeof body?.code === 'string' ? body.code.trim() : '';
  if (!/^\d{6}$/.test(code)) {
    return c.json({ error: '请输入验证器生成的 6 位数字动态口令' }, 400);
  }

  const factor = await getUserTotpFactor(c.env.DB, user.id);
  if (!factor) {
    return c.json({ error: '请先生成验证器密钥后再进行启用校验' }, 400);
  }
  if (Number(factor.enabled) === 1) {
    return c.json({ error: '当前账号已开启双因素认证' }, 409);
  }
  const nowMs = Date.now();
  if (isFactorLocked(factor, nowMs)) {
    return c.json({ error: '验证失败次数过多，请 5 分钟后再试' }, 429);
  }

  let secretBase32: string;
  try {
    secretBase32 = await decryptAes256Gcm(
      factor.secret_ciphertext,
      factor.secret_iv,
      keyResult.key,
    );
  } catch {
    return c.json(
      { error: '无法解密待激活的双因素密钥，请重新生成密钥后再试' },
      500,
    );
  }

  const verifyResult = await verifyTotpCode(secretBase32, code, {
    timestampMs: nowMs,
  });
  if (!verifyResult.valid || verifyResult.matchedStep === undefined) {
    const { locked } = await recordFactorFailedAttempt(
      c.env.DB,
      user.id,
      factor.failed_attempts,
      nowMs,
    );
    if (locked) {
      return c.json({ error: '验证失败次数过多，请 5 分钟后再试' }, 429);
    }
    return c.json(
      { error: '动态口令无效，请核对验证器时间与输入数字后重试' },
      401,
    );
  }

  const nowIso = new Date(nowMs).toISOString();
  const { plaintextCodes, statements: recoveryStatements } =
    await buildReplaceRecoveryCodesStatements(c.env.DB, user.id, nowIso);

  await c.env.DB.batch([
    c.env.DB.prepare(
      `UPDATE user_totp_factors
       SET enabled = 1,
           enabled_at = ?,
           last_used_step = ?,
           failed_attempts = 0,
           locked_until = NULL,
           updated_at = ?
       WHERE user_id = ?`,
    ).bind(nowIso, verifyResult.matchedStep, nowIso, user.id),
    ...recoveryStatements,
  ]);

  return c.json({
    ok: true,
    enabled: true,
    enabledAt: nowIso,
    recoveryCodes: plaintextCodes,
    recoveryCodesRemaining: plaintextCodes.length,
  });
});

authRoutes.post('/2fa/recovery-codes/regenerate', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录' }, 401);
  }
  if (await isOfficialAuthUser(c.env.DB, user)) {
    return c.json({ error: '官方系统账号不支持修改双因素认证配置' }, 403);
  }

  const keyResult = resolveTotpEncryptionKey(c.env, c.req.url);
  if (!keyResult.ok) {
    return c.json({ error: keyResult.error }, 503);
  }

  const body = await c.req.json<{ code?: unknown }>().catch(() => null);
  const code = typeof body?.code === 'string' ? body.code.trim() : '';

  const verifyResult = await verifyUserSecondFactor({
    db: c.env.DB,
    userId: user.id,
    encryptionKey: keyResult.key,
    totpCode: code,
    allowRecoveryCode: false,
  });
  if (!verifyResult.ok) {
    return c.json(
      { error: verifyResult.error ?? '动态口令校验失败' },
      verifyResult.status ?? 401,
    );
  }

  const nowIso = new Date().toISOString();
  const { plaintextCodes, statements } =
    await buildReplaceRecoveryCodesStatements(c.env.DB, user.id, nowIso);
  await c.env.DB.batch(statements);

  return c.json({
    ok: true,
    recoveryCodes: plaintextCodes,
    recoveryCodesRemaining: plaintextCodes.length,
  });
});

authRoutes.post('/2fa/totp/disable', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录' }, 401);
  }
  if (await isOfficialAuthUser(c.env.DB, user)) {
    return c.json({ error: '官方系统账号不支持修改双因素认证配置' }, 403);
  }

  const keyResult = resolveTotpEncryptionKey(c.env, c.req.url);
  if (!keyResult.ok) {
    return c.json({ error: keyResult.error }, 503);
  }

  const body = await c.req
    .json<{ code?: unknown; recoveryCode?: unknown }>()
    .catch(() => null);
  const totpCode = typeof body?.code === 'string' ? body.code.trim() : '';
  const recoveryCode =
    typeof body?.recoveryCode === 'string' ? body.recoveryCode.trim() : '';

  const verifyResult = await verifyUserSecondFactor({
    db: c.env.DB,
    userId: user.id,
    encryptionKey: keyResult.key,
    totpCode: recoveryCode ? undefined : totpCode,
    recoveryCode: recoveryCode || undefined,
    allowRecoveryCode: true,
  });
  if (!verifyResult.ok) {
    return c.json(
      { error: verifyResult.error ?? '双因素验证失败' },
      verifyResult.status ?? 401,
    );
  }

  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM auth_mfa_challenges WHERE user_id = ?').bind(
      user.id,
    ),
    c.env.DB.prepare('DELETE FROM user_recovery_codes WHERE user_id = ?').bind(
      user.id,
    ),
    c.env.DB.prepare('DELETE FROM user_totp_factors WHERE user_id = ?').bind(
      user.id,
    ),
  ]);

  return c.json({
    ok: true,
    enabled: false,
    recoveryCodesRemaining: 0,
  });
});

// --- Account Security Center: Email rebinding ---

authRoutes.post('/email/send-current-code', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录' }, 401);
  }
  if (await isOfficialAuthUser(c.env.DB, user)) {
    return c.json({ error: '官方系统账号不支持更换绑定邮箱' }, 403);
  }

  return issueAndDeliverOtp(c, {
    email: user.email,
    purpose: 'change_email_current',
    userId: user.id,
  });
});

authRoutes.post('/email/send-new-code', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录' }, 401);
  }
  if (await isOfficialAuthUser(c.env.DB, user)) {
    return c.json({ error: '官方系统账号不支持更换绑定邮箱' }, 403);
  }

  const body = await c.req
    .json<{ newEmail?: unknown; currentCode?: unknown }>()
    .catch(() => null);
  const precondition = await validateEmailRebindPreconditions(c.env.DB, user, {
    newEmail: typeof body?.newEmail === 'string' ? body.newEmail : '',
    currentCode: typeof body?.currentCode === 'string' ? body.currentCode : '',
  });
  if (!precondition.ok) {
    return c.json({ error: precondition.error }, precondition.status);
  }

  return issueAndDeliverOtp(c, {
    email: precondition.newEmail,
    purpose: 'change_email_new',
    userId: user.id,
  });
});

authRoutes.post('/email/confirm', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录' }, 401);
  }
  if (await isOfficialAuthUser(c.env.DB, user)) {
    return c.json({ error: '官方系统账号不支持更换绑定邮箱' }, 403);
  }

  const body = await c.req
    .json<{
      newEmail?: unknown;
      currentCode?: unknown;
      newCode?: unknown;
      totpCode?: unknown;
      recoveryCode?: unknown;
    }>()
    .catch(() => null);
  const newCode = typeof body?.newCode === 'string' ? body.newCode.trim() : '';
  const totpCode =
    typeof body?.totpCode === 'string' ? body.totpCode.trim() : '';
  const recoveryCode =
    typeof body?.recoveryCode === 'string' ? body.recoveryCode.trim() : '';

  const precondition = await validateEmailRebindPreconditions(c.env.DB, user, {
    newEmail: typeof body?.newEmail === 'string' ? body.newEmail : '',
    currentCode: typeof body?.currentCode === 'string' ? body.currentCode : '',
    newCode,
    requireNewCode: true,
  });
  if (!precondition.ok) {
    return c.json({ error: precondition.error }, precondition.status);
  }

  const { newEmail, currentOtpId } = precondition;

  const newCheck = await verifyScopedOtp({
    db: c.env.DB,
    purpose: 'change_email_new',
    email: newEmail,
    code: newCode,
    userId: user.id,
    consume: false,
  });
  if (!newCheck.ok || !newCheck.otpId) {
    return c.json(
      { error: newCheck.error ?? '新邮箱验证码无效，请重新获取' },
      newCheck.status ?? 401,
    );
  }

  const twoFactorError = await verifyOptionalSecondFactorOrResponse(
    c,
    user.id,
    {
      totpCode,
      recoveryCode,
    },
  );
  if (twoFactorError) {
    return twoFactorError;
  }

  const nowIso = new Date().toISOString();

  // Consume new-email OTP atomically
  if (!(await consumeEmailOtpAtomically(c.env.DB, newCheck.otpId, nowIso))) {
    return c.json({ error: '新邮箱验证码已被使用或已失效，请重新获取' }, 401);
  }

  // Consume current-email OTP atomically
  if (!(await consumeEmailOtpAtomically(c.env.DB, currentOtpId, nowIso))) {
    return c.json({ error: '原邮箱验证码已被使用或已失效，请重新获取' }, 401);
  }

  const currentToken = getCookie(c, USER_SESSION_COOKIE);
  const currentTokenHash = currentToken ? await sha256Hex(currentToken) : '';
  const oldEmail = user.email.trim().toLowerCase();

  const [, , , revokeRes] = await c.env.DB.batch([
    c.env.DB.prepare(
      'UPDATE users SET email = ?, updated_at = ? WHERE id = ?',
    ).bind(newEmail, nowIso, user.id),
    c.env.DB.prepare(
      'DELETE FROM email_otps WHERE (user_id = ? OR LOWER(email) = ?) AND consumed = 0',
    ).bind(user.id, oldEmail),
    c.env.DB.prepare(
      `UPDATE user_login_history
       SET status = 'revoked', ended_at = ?
       WHERE user_id = ? AND status = 'active'
         AND session_id IN (
           SELECT id FROM sessions WHERE user_id = ? AND token_hash != ?
         )`,
    ).bind(nowIso, user.id, user.id, currentTokenHash),
    c.env.DB.prepare(
      'DELETE FROM sessions WHERE user_id = ? AND token_hash != ?',
    ).bind(user.id, currentTokenHash),
  ]);

  return c.json({
    ok: true,
    revokedOtherSessionsCount: Number(revokeRes?.meta?.changes ?? 0),
    user: serializeAuthUser(user, { email: newEmail }),
  });
});

// --- Account Security Center: Temporary deactivation ---

authRoutes.post('/deactivate', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录' }, 401);
  }
  if (await isOfficialAuthUser(c.env.DB, user)) {
    return c.json({ error: '官方系统账号不可停用' }, 403);
  }

  const nowIso = new Date().toISOString();

  return finalizeVaultAccountRemoval(c, user.id, [
    c.env.DB.prepare(
      `UPDATE users
       SET status = 'deactivated', deactivated_at = ?, updated_at = ?
       WHERE id = ?`,
    ).bind(nowIso, nowIso, user.id),
    c.env.DB.prepare(
      `UPDATE user_login_history
       SET status = 'revoked', ended_at = ?
       WHERE user_id = ? AND status = 'active'`,
    ).bind(nowIso, user.id),
    c.env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(user.id),
  ]);
});

// --- Account Security Center: Permanent account deletion ---

authRoutes.post('/delete/send-code', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录' }, 401);
  }
  if (await isOfficialAuthUser(c.env.DB, user)) {
    return c.json({ error: '官方系统账号不可注销' }, 403);
  }

  return issueAndDeliverOtp(c, {
    email: user.email,
    purpose: 'delete_account',
    userId: user.id,
  });
});

authRoutes.post('/delete/confirm', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录' }, 401);
  }
  if (await isOfficialAuthUser(c.env.DB, user)) {
    return c.json({ error: '官方系统账号不可注销' }, 403);
  }

  const body = await c.req
    .json<{
      code?: unknown;
      confirmAcknowledge?: unknown;
      totpCode?: unknown;
      recoveryCode?: unknown;
    }>()
    .catch(() => null);
  const code = typeof body?.code === 'string' ? body.code.trim() : '';
  const confirmAcknowledge = body?.confirmAcknowledge === true;
  const totpCode =
    typeof body?.totpCode === 'string' ? body.totpCode.trim() : '';
  const recoveryCode =
    typeof body?.recoveryCode === 'string' ? body.recoveryCode.trim() : '';

  if (!confirmAcknowledge) {
    return c.json({ error: '请先勾选确认已知晓永久注销的不可逆风险' }, 400);
  }
  if (!/^\d{6}$/.test(code)) {
    return c.json({ error: '请输入 6 位注销专用数字验证码' }, 400);
  }

  const verifyResult = await verifyScopedOtp({
    db: c.env.DB,
    purpose: 'delete_account',
    email: user.email,
    code,
    userId: user.id,
    consume: false,
  });
  if (!verifyResult.ok || !verifyResult.otpId) {
    return c.json(
      { error: verifyResult.error ?? '注销验证码无效或已失效，请重新获取' },
      verifyResult.status ?? 401,
    );
  }

  const twoFactorError = await verifyOptionalSecondFactorOrResponse(
    c,
    user.id,
    {
      totpCode,
      recoveryCode,
    },
  );
  if (twoFactorError) {
    return twoFactorError;
  }

  const nowIso = new Date().toISOString();
  if (
    !(await consumeEmailOtpAtomically(c.env.DB, verifyResult.otpId, nowIso))
  ) {
    return c.json({ error: '注销验证码已被使用或已失效，请重新获取' }, 401);
  }

  return finalizeVaultAccountRemoval(
    c,
    user.id,
    buildDeleteUserAccountStatements(c.env.DB, user.id, user.email, nowIso),
  );
});
