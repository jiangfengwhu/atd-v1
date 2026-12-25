export interface PostCleanupAgeOption {
  seconds: number;
  label: string;
}

export const POST_CLEANUP_AGE_OPTIONS: readonly PostCleanupAgeOption[] = [
  { seconds: 7 * 86400, label: '1 周' },
  { seconds: 14 * 86400, label: '2 周' },
  { seconds: 30 * 86400, label: '1 个月' },
  { seconds: 60 * 86400, label: '2 个月' },
  { seconds: 90 * 86400, label: '3 个月' },
  { seconds: 180 * 86400, label: '6 个月' },
  { seconds: 365 * 86400, label: '1 年' },
  { seconds: 730 * 86400, label: '2 年' },
] as const;

export const VALID_POST_CLEANUP_AGE_SECONDS: ReadonlySet<number> = new Set(
  POST_CLEANUP_AGE_OPTIONS.map((opt) => opt.seconds),
);

export const DEFAULT_POST_CLEANUP_AGE_SECONDS = 14 * 86400; // 2 weeks (1209600)

export const MAX_POST_CLEANUP_ENGAGEMENT_THRESHOLD = 1_000_000_000;

export function isValidPostCleanupAgeSeconds(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    VALID_POST_CLEANUP_AGE_SECONDS.has(value)
  );
}

export interface PostCleanupPolicyRules {
  minPostAgeSeconds: number;
  keepPinned: boolean;
  keepPolls: boolean;
  keepMedia: boolean;
  keepSelfLiked: boolean;
  keepSelfBookmarked: boolean;
  minLikes: number | null;
  minReposts: number | null;
}

export interface PostCleanupPolicyInput extends PostCleanupPolicyRules {
  enabled: boolean;
}

export interface PostCleanupPolicy extends PostCleanupPolicyInput {
  lastRunAt: string | null;
  lastDeletedCount: number;
  totalDeletedCount: number;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface PostCleanupPreviewResult {
  matchedCount: number;
  oldestMatchedAt: string | null;
  cutoffIso: string;
}

export const DEFAULT_POST_CLEANUP_POLICY: PostCleanupPolicy = {
  enabled: false,
  minPostAgeSeconds: DEFAULT_POST_CLEANUP_AGE_SECONDS,
  keepPinned: true,
  keepPolls: false,
  keepMedia: false,
  keepSelfLiked: false,
  keepSelfBookmarked: false,
  minLikes: null,
  minReposts: null,
  lastRunAt: null,
  lastDeletedCount: 0,
  totalDeletedCount: 0,
  createdAt: null,
  updatedAt: null,
};

export function getPostCleanupAgeLabel(seconds: number): string {
  return (
    POST_CLEANUP_AGE_OPTIONS.find((opt) => opt.seconds === seconds)?.label ??
    `${Math.round(seconds / 86400)} 天`
  );
}
