import * as React from 'react';
import type { PostVisibility, QuotePolicy, ReplyPolicy } from '@/lib/apiTypes';
import {
  getDefaultPostVisibility,
  getStoredDefaultPostVisibility,
  isLegacyDefaultPostVisibilityMigrated,
  markLegacyDefaultPostVisibilityMigrated,
  setDefaultPostVisibility,
} from '@/lib/postVisibility';

export const POSTING_DEFAULTS_EVENT = 'atd:posting-defaults-updated';

export interface PostingDefaults {
  defaultPostVisibility: PostVisibility;
  defaultReplyPolicy: ReplyPolicy;
  defaultQuotePolicy: QuotePolicy;
  defaultSensitiveMedia: boolean;
}

export interface PostingDefaultsUserLike {
  id?: string | null;
  defaultPostVisibility?: PostVisibility | null;
  defaultReplyPolicy?: ReplyPolicy | null;
  defaultQuotePolicy?: QuotePolicy | null;
  defaultSensitiveMedia?: boolean | null;
}

export interface PostingDefaultsEventDetail {
  userId?: string | null;
  defaultPostVisibility?: PostVisibility;
  defaultReplyPolicy?: ReplyPolicy;
  defaultQuotePolicy?: QuotePolicy;
  defaultSensitiveMedia?: boolean;
}

export const DEFAULT_POSTING_DEFAULTS: Readonly<PostingDefaults> = {
  defaultPostVisibility: 'public',
  defaultReplyPolicy: 'everyone',
  defaultQuotePolicy: 'everyone',
  defaultSensitiveMedia: false,
};

export function normalizeClientPostVisibility(
  value: unknown,
): PostVisibility | null {
  if (value === 'public' || value === 'unlisted' || value === 'followers') {
    return value;
  }
  return null;
}

export function normalizeClientReplyPolicy(value: unknown): ReplyPolicy {
  if (
    value === 'everyone' ||
    value === 'following' ||
    value === 'mentioned' ||
    value === 'none'
  ) {
    return value;
  }
  return 'everyone';
}

export function normalizeClientQuotePolicy(value: unknown): QuotePolicy {
  if (value === 'everyone' || value === 'followers' || value === 'nobody') {
    return value;
  }
  return 'everyone';
}

export function resolvePostingDefaults(
  user?: PostingDefaultsUserLike | null,
): PostingDefaults {
  const userId = user?.id ?? null;
  const serverVisibility = normalizeClientPostVisibility(
    user?.defaultPostVisibility,
  );
  let defaultPostVisibility: PostVisibility;
  if (serverVisibility) {
    if (
      userId &&
      serverVisibility === 'public' &&
      !isLegacyDefaultPostVisibilityMigrated(userId)
    ) {
      const legacyVisibility = getStoredDefaultPostVisibility(userId);
      defaultPostVisibility =
        legacyVisibility && legacyVisibility !== 'public'
          ? legacyVisibility
          : serverVisibility;
    } else {
      defaultPostVisibility = serverVisibility;
    }
  } else {
    defaultPostVisibility = getDefaultPostVisibility(userId);
  }

  return {
    defaultPostVisibility,
    defaultReplyPolicy: normalizeClientReplyPolicy(user?.defaultReplyPolicy),
    defaultQuotePolicy: normalizeClientQuotePolicy(user?.defaultQuotePolicy),
    defaultSensitiveMedia: Boolean(user?.defaultSensitiveMedia),
  };
}

export function resolveComposerDraftPolicies(params: {
  defaults: PostingDefaults;
  draft?: {
    visibility?: PostVisibility;
    replyPolicy?: ReplyPolicy;
    quotePolicy?: QuotePolicy;
  } | null;
  isQuotingFollowersOnly: boolean;
}): {
  visibility: PostVisibility;
  replyPolicy: ReplyPolicy;
  quotePolicy: QuotePolicy;
} {
  const { defaults, draft, isQuotingFollowersOnly } = params;
  return {
    visibility: isQuotingFollowersOnly
      ? 'followers'
      : (draft?.visibility ?? defaults.defaultPostVisibility),
    replyPolicy: draft?.replyPolicy ?? defaults.defaultReplyPolicy,
    quotePolicy: draft?.quotePolicy ?? defaults.defaultQuotePolicy,
  };
}

export function shouldAutoMarkSensitiveMedia(params: {
  cwEnabled: boolean;
  contentWarning: string;
  defaultSensitiveMedia: boolean;
}): boolean {
  return (
    (params.cwEnabled && params.contentWarning.trim().length > 0) ||
    params.defaultSensitiveMedia
  );
}

export function broadcastPostingDefaultsUpdated(
  detail: PostingDefaultsEventDetail,
): void {
  const normalizedVisibility = normalizeClientPostVisibility(
    detail.defaultPostVisibility,
  );
  if (normalizedVisibility) {
    setDefaultPostVisibility(normalizedVisibility, detail.userId);
    if (detail.userId) {
      markLegacyDefaultPostVisibilityMigrated(detail.userId);
    }
  }
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(
      new CustomEvent<PostingDefaultsEventDetail>(POSTING_DEFAULTS_EVENT, {
        detail,
      }),
    );
  } catch {
    // ignore event errors
  }
}

type PersistPostingDefaultsFn = (payload: {
  defaultPostVisibility: PostVisibility;
}) => Promise<{
  defaultPostVisibility: PostVisibility;
  defaultReplyPolicy: ReplyPolicy;
  defaultQuotePolicy: QuotePolicy;
  defaultSensitiveMedia: boolean;
}>;

const inFlightVisibilityMigrations = new Set<string>();

export async function migrateLegacyDefaultPostVisibility(
  user?: PostingDefaultsUserLike | null,
  persistFn?: PersistPostingDefaultsFn,
): Promise<PostVisibility | null> {
  const userId = user?.id?.trim();
  if (!userId) return null;

  const serverVisibility = normalizeClientPostVisibility(
    user?.defaultPostVisibility,
  );
  if (!serverVisibility) return null;

  if (isLegacyDefaultPostVisibilityMigrated(userId)) {
    return null;
  }

  if (serverVisibility !== 'public') {
    setDefaultPostVisibility(serverVisibility, userId);
    markLegacyDefaultPostVisibilityMigrated(userId);
    return null;
  }

  const legacyVisibility = getStoredDefaultPostVisibility(userId);
  if (!legacyVisibility || legacyVisibility === 'public') {
    markLegacyDefaultPostVisibilityMigrated(userId);
    return null;
  }

  if (inFlightVisibilityMigrations.has(userId)) {
    return null;
  }
  inFlightVisibilityMigrations.add(userId);

  try {
    const updater: PersistPostingDefaultsFn =
      persistFn ??
      (async (payload) => {
        const mod = await import('@/lib/userApi');
        return mod.updatePostingDefaults(payload);
      });
    const res = await updater({ defaultPostVisibility: legacyVisibility });
    setDefaultPostVisibility(res.defaultPostVisibility, userId);
    markLegacyDefaultPostVisibilityMigrated(userId);
    broadcastPostingDefaultsUpdated({
      userId,
      defaultPostVisibility: res.defaultPostVisibility,
      defaultReplyPolicy: res.defaultReplyPolicy,
      defaultQuotePolicy: res.defaultQuotePolicy,
      defaultSensitiveMedia: res.defaultSensitiveMedia,
    });
    return res.defaultPostVisibility;
  } catch {
    // Graceful fallback: keep local preference without blocking posting.
    return null;
  } finally {
    inFlightVisibilityMigrations.delete(userId);
  }
}

export function usePostingDefaultsPreference(
  user?: PostingDefaultsUserLike | null,
): PostingDefaults {
  const userId = user?.id ?? null;
  const serverVisibility = user?.defaultPostVisibility ?? null;
  const serverReplyPolicy = user?.defaultReplyPolicy ?? null;
  const serverQuotePolicy = user?.defaultQuotePolicy ?? null;
  const serverSensitiveMedia = user?.defaultSensitiveMedia ?? null;

  const resolved = React.useMemo(
    () =>
      resolvePostingDefaults({
        id: userId,
        defaultPostVisibility: serverVisibility,
        defaultReplyPolicy: serverReplyPolicy,
        defaultQuotePolicy: serverQuotePolicy,
        defaultSensitiveMedia: serverSensitiveMedia,
      }),
    [
      userId,
      serverVisibility,
      serverReplyPolicy,
      serverQuotePolicy,
      serverSensitiveMedia,
    ],
  );

  const [defaults, setDefaults] = React.useState<PostingDefaults>(resolved);

  React.useEffect(() => {
    setDefaults(resolved);
  }, [resolved]);

  React.useEffect(() => {
    if (!userId || !serverVisibility) return;
    void migrateLegacyDefaultPostVisibility({
      id: userId,
      defaultPostVisibility: serverVisibility,
    });
  }, [userId, serverVisibility]);

  React.useEffect(() => {
    const handleEvent = (ev: Event) => {
      const detail = (ev as CustomEvent<PostingDefaultsEventDetail>).detail;
      if (!detail) return;
      if (detail.userId && userId && detail.userId !== userId) return;
      setDefaults((prev) => ({
        defaultPostVisibility:
          normalizeClientPostVisibility(detail.defaultPostVisibility) ??
          prev.defaultPostVisibility,
        defaultReplyPolicy:
          detail.defaultReplyPolicy !== undefined
            ? normalizeClientReplyPolicy(detail.defaultReplyPolicy)
            : prev.defaultReplyPolicy,
        defaultQuotePolicy:
          detail.defaultQuotePolicy !== undefined
            ? normalizeClientQuotePolicy(detail.defaultQuotePolicy)
            : prev.defaultQuotePolicy,
        defaultSensitiveMedia:
          typeof detail.defaultSensitiveMedia === 'boolean'
            ? detail.defaultSensitiveMedia
            : prev.defaultSensitiveMedia,
      }));
    };
    window.addEventListener(POSTING_DEFAULTS_EVENT, handleEvent);
    return () =>
      window.removeEventListener(POSTING_DEFAULTS_EVENT, handleEvent);
  }, [userId]);

  return defaults;
}
