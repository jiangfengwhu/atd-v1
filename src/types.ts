import type {
  D1Database,
  DurableObjectNamespace,
  Fetcher,
} from '@cloudflare/workers-types';
import type {
  ContrastModePreference,
  FontFamilyPreference,
  FontScalePreference,
  ReduceMotionPreference,
} from '../shared/accessibility-preferences';
import type { CommentSortMode } from '../shared/comments';
import type {
  LabelPreferences,
  MediaDisplayMode,
} from '../shared/display-preferences';
import type { PostLanguageCode } from '../shared/languages';
import type { ProfileLink } from '../shared/profile-links';
import type { DmPolicy } from './lib/dm-privacy';
import type { PostSubscriptionPolicy } from './lib/post-subscriptions';
import type { PostVisibility } from './lib/post-visibility';
import type { QuotePolicy } from './lib/quote-policy';
import type { ReplyPolicy, ReplyRule } from './lib/reply-policy';

export interface WorkersAiBinding {
  run(model: string, inputs: Record<string, unknown>): Promise<unknown>;
}

export interface Bindings {
  DB: D1Database;
  USER_REALTIME?: DurableObjectNamespace;
  ASSETS?: Fetcher;
  AI?: WorkersAiBinding;
  TRANSLATION_PROVIDER?: string;
  TRANSLATION_API_URL?: string;
  TRANSLATION_API_KEY?: string;
  TRANSLATION_WORKERS_AI_MODEL?: string;
  TRANSLATION_TIMEOUT_MS?: string | number;
  TRANSLATION_RATE_LIMIT_WINDOW_SECONDS?: string | number;
  TRANSLATION_RATE_LIMIT_MAX_PER_WINDOW?: string | number;
  RESEND_API_KEY?: string;
  RESEND_FROM_EMAIL?: string;
  ADMIN_INITIAL_PASSWORD?: string;
  ALLOW_DEV_OTP_FALLBACK?: string;
  AUTODEV_STUDIO_URL?: string;
  AUTODEV_INGEST_TOKEN?: string;
  MIN_INDEXABLE_TOPIC_POSTS?: string | number;
  MIN_INDEXABLE_NON_PILLAR_TOPIC_POSTS?: string | number;
  EXPORT_JSON_COOLDOWN_SECONDS?: string;
  EXPORT_CSV_WINDOW_SECONDS?: string;
  EXPORT_CSV_MAX_PER_WINDOW?: string;
  EXPORT_MAX_RECORDS_PER_CATEGORY?: string;
  IMPORT_CSV_WINDOW_SECONDS?: string;
  IMPORT_CSV_MAX_PER_WINDOW?: string;
  REALTIME_PUSH_BUDGET_SINGLE?: string | number;
  REALTIME_PUSH_BUDGET_SCHEDULED?: string | number;
  VAPID_PUBLIC_KEY?: string;
  VAPID_PRIVATE_KEY?: string;
  VAPID_SUBJECT?: string;
  WEB_PUSH_FANOUT_BUDGET?: string | number;
  TOTP_ENCRYPTION_KEY?: string;
}

export type {
  ContrastModePreference,
  FontFamilyPreference,
  FontScalePreference,
  ReduceMotionPreference,
};

export interface AuthUser {
  id: string;
  email: string;
  nickname: string;
  avatarSeed: string;
  avatarUrl: string;
  bio: string;
  bannerUrl: string;
  links: ProfileLink[];
  dmPolicy?: DmPolicy;
  dmReadReceipts?: boolean;
  isPrivate?: boolean;
  hideCollections?: boolean;
  noindex?: boolean;
  hideFromLoggedOut?: boolean;
  postSubscriptionPolicy?: PostSubscriptionPolicy;
  requireAltText?: boolean;
  autoplayGifs?: boolean;
  reduceMotion?: ReduceMotionPreference;
  fontScale?: FontScalePreference;
  fontFamily?: FontFamilyPreference;
  contrastMode?: ContrastModePreference;
  followingHideReposts?: boolean;
  followingHideReplies?: boolean;
  followingHideQuotes?: boolean;
  preferredLanguages?: PostLanguageCode[];
  defaultPostLanguage?: PostLanguageCode | null;
  defaultPostVisibility?: PostVisibility;
  defaultReplyPolicy?: ReplyPolicy;
  defaultReplyRules?: ReplyRule[] | null;
  defaultQuotePolicy?: QuotePolicy;
  defaultSensitiveMedia?: boolean;
  defaultCommentSort?: CommentSortMode;
  alwaysExpandCw?: boolean;
  mediaDisplayMode?: MediaDisplayMode;
  confirmBeforeUnfollow?: boolean;
  confirmBeforeRepost?: boolean;
  labelPreferences?: LabelPreferences;
  isOfficial?: boolean;
  officialBadge?: string;
  isBot?: boolean;
  loginAlertNewDeviceEmail?: boolean;
  pinnedPostIds?: string[];
  createdAt: string;
}

export interface AppEnv {
  Bindings: Bindings;
  Variables: {
    user: AuthUser | null;
  };
}
