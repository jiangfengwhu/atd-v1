import {
  DEFAULT_POST_CLEANUP_POLICY,
  getPostCleanupAgeLabel,
  MAX_POST_CLEANUP_ENGAGEMENT_THRESHOLD,
  POST_CLEANUP_AGE_OPTIONS,
  type PostCleanupPolicy,
  type PostCleanupPolicyInput,
  type PostCleanupPreviewResult,
} from '@shared/post-cleanup';
import { AlertTriangle, Clock, Loader2, ShieldCheck } from 'lucide-react';
import * as React from 'react';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ApiError, api } from '@/lib/api';
import { cn, formatRelativeTime } from '@/lib/utils';

export interface PostAutoCleanupCardProps {
  active: boolean;
  userId: string;
  onNotify?: (message: string, tone?: 'info' | 'success' | 'error') => void;
}

interface DraftCleanupFormState {
  enabled: boolean;
  minPostAgeSeconds: number;
  keepPinned: boolean;
  keepPolls: boolean;
  keepMedia: boolean;
  keepSelfLiked: boolean;
  keepSelfBookmarked: boolean;
  minLikesText: string;
  minRepostsText: string;
}

function policyToDraft(policy: PostCleanupPolicy): DraftCleanupFormState {
  return {
    enabled: policy.enabled,
    minPostAgeSeconds: policy.minPostAgeSeconds,
    keepPinned: policy.keepPinned,
    keepPolls: policy.keepPolls,
    keepMedia: policy.keepMedia,
    keepSelfLiked: policy.keepSelfLiked,
    keepSelfBookmarked: policy.keepSelfBookmarked,
    minLikesText: policy.minLikes === null ? '' : String(policy.minLikes),
    minRepostsText: policy.minReposts === null ? '' : String(policy.minReposts),
  };
}

function parseThresholdText(
  raw: string,
  label: string,
): { ok: true; value: number | null } | { ok: false; error: string } {
  const trimmed = raw.trim();
  if (trimmed === '') {
    return { ok: true, value: null };
  }
  if (!/^\d+$/.test(trimmed)) {
    return { ok: false, error: `${label}必须为非负整数` };
  }
  const num = Number(trimmed);
  if (
    !Number.isSafeInteger(num) ||
    num < 0 ||
    num > MAX_POST_CLEANUP_ENGAGEMENT_THRESHOLD
  ) {
    return { ok: false, error: `${label}超出允许范围` };
  }
  return { ok: true, value: num };
}

function isThresholdMorePermissiveForDeletion(
  prev: number | null,
  next: number | null,
): boolean {
  if (prev === null) return false;
  if (next === null) return true;
  return next > prev;
}

function doesSaveRequireConfirmation(
  saved: PostCleanupPolicy,
  next: PostCleanupPolicyInput,
): boolean {
  if (!next.enabled) {
    return false;
  }
  // First-time enabling (or re-enabling from disabled)
  if (!saved.enabled) {
    return true;
  }
  // Tightening retention window (shorter age = more posts deleted)
  if (next.minPostAgeSeconds < saved.minPostAgeSeconds) {
    return true;
  }
  // Removing any previously enabled keep exception
  if (
    (saved.keepPinned && !next.keepPinned) ||
    (saved.keepPolls && !next.keepPolls) ||
    (saved.keepMedia && !next.keepMedia) ||
    (saved.keepSelfLiked && !next.keepSelfLiked) ||
    (saved.keepSelfBookmarked && !next.keepSelfBookmarked)
  ) {
    return true;
  }
  // Raising or removing engagement exemption thresholds
  if (
    isThresholdMorePermissiveForDeletion(saved.minLikes, next.minLikes) ||
    isThresholdMorePermissiveForDeletion(saved.minReposts, next.minReposts)
  ) {
    return true;
  }
  return false;
}

function formatDateLabel(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
}

const EXCEPTION_OPTIONS: Array<{
  key:
    | 'keepPinned'
    | 'keepMedia'
    | 'keepPolls'
    | 'keepSelfLiked'
    | 'keepSelfBookmarked';
  testId: string;
  label: string;
  description: string;
}> = [
  {
    key: 'keepPinned',
    testId: 'post-cleanup-keep-pinned',
    label: '保留置顶动态',
    description: '跳过个人主页中全部已置顶的动态',
  },
  {
    key: 'keepMedia',
    testId: 'post-cleanup-keep-media',
    label: '保留带图动态',
    description: '跳过包含图片附件的历史动态',
  },
  {
    key: 'keepPolls',
    testId: 'post-cleanup-keep-polls',
    label: '保留投票动态',
    description: '跳过附带投票的历史动态',
  },
  {
    key: 'keepSelfLiked',
    testId: 'post-cleanup-keep-self-liked',
    label: '保留本人点赞',
    description: '跳过你自己点过赞的历史动态',
  },
  {
    key: 'keepSelfBookmarked',
    testId: 'post-cleanup-keep-self-bookmarked',
    label: '保留本人收藏',
    description: '跳过你自己收藏过的历史动态',
  },
];

export function PostAutoCleanupCard({
  active,
  userId,
  onNotify,
}: PostAutoCleanupCardProps) {
  const [savedPolicy, setSavedPolicy] = React.useState<PostCleanupPolicy>(
    DEFAULT_POST_CLEANUP_POLICY,
  );
  const [draft, setDraft] = React.useState<DraftCleanupFormState>(() =>
    policyToDraft(DEFAULT_POST_CLEANUP_POLICY),
  );
  const [loading, setLoading] = React.useState(false);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [saveError, setSaveError] = React.useState<string | null>(null);

  const [preview, setPreview] = React.useState<PostCleanupPreviewResult | null>(
    null,
  );
  const [previewLoading, setPreviewLoading] = React.useState(false);
  const [previewError, setPreviewError] = React.useState<string | null>(null);
  const [previewKey, setPreviewKey] = React.useState<string>('');

  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const [confirmPayload, setConfirmPayload] =
    React.useState<PostCleanupPolicyInput | null>(null);
  const [confirmPreview, setConfirmPreview] =
    React.useState<PostCleanupPreviewResult | null>(null);

  const previewSeqRef = React.useRef(0);
  const loadedOnceRef = React.useRef(false);

  const minLikesParsed = React.useMemo(
    () => parseThresholdText(draft.minLikesText, '最低点赞数阈值'),
    [draft.minLikesText],
  );
  const minRepostsParsed = React.useMemo(
    () => parseThresholdText(draft.minRepostsText, '最低转发数阈值'),
    [draft.minRepostsText],
  );

  const validationError = !minLikesParsed.ok
    ? minLikesParsed.error
    : !minRepostsParsed.ok
      ? minRepostsParsed.error
      : null;

  const candidateInput = React.useMemo<PostCleanupPolicyInput | null>(() => {
    if (!minLikesParsed.ok || !minRepostsParsed.ok) return null;
    return {
      enabled: draft.enabled,
      minPostAgeSeconds: draft.minPostAgeSeconds,
      keepPinned: draft.keepPinned,
      keepPolls: draft.keepPolls,
      keepMedia: draft.keepMedia,
      keepSelfLiked: draft.keepSelfLiked,
      keepSelfBookmarked: draft.keepSelfBookmarked,
      minLikes: minLikesParsed.value,
      minReposts: minRepostsParsed.value,
    };
  }, [draft, minLikesParsed, minRepostsParsed]);

  const candidateRulesKey = React.useMemo(() => {
    if (!candidateInput) return '';
    return JSON.stringify({
      minPostAgeSeconds: candidateInput.minPostAgeSeconds,
      keepPinned: candidateInput.keepPinned,
      keepPolls: candidateInput.keepPolls,
      keepMedia: candidateInput.keepMedia,
      keepSelfLiked: candidateInput.keepSelfLiked,
      keepSelfBookmarked: candidateInput.keepSelfBookmarked,
      minLikes: candidateInput.minLikes,
      minReposts: candidateInput.minReposts,
    });
  }, [candidateInput]);

  const isDirty = React.useMemo(() => {
    if (!candidateInput) return true;
    return (
      candidateInput.enabled !== savedPolicy.enabled ||
      candidateInput.minPostAgeSeconds !== savedPolicy.minPostAgeSeconds ||
      candidateInput.keepPinned !== savedPolicy.keepPinned ||
      candidateInput.keepPolls !== savedPolicy.keepPolls ||
      candidateInput.keepMedia !== savedPolicy.keepMedia ||
      candidateInput.keepSelfLiked !== savedPolicy.keepSelfLiked ||
      candidateInput.keepSelfBookmarked !== savedPolicy.keepSelfBookmarked ||
      candidateInput.minLikes !== savedPolicy.minLikes ||
      candidateInput.minReposts !== savedPolicy.minReposts
    );
  }, [candidateInput, savedPolicy]);

  const loadPolicy = React.useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    setSaveError(null);
    try {
      const res = await api.getPostCleanupPolicy();
      setSavedPolicy(res.policy);
      setDraft(policyToDraft(res.policy));
      loadedOnceRef.current = true;
    } catch (err) {
      setLoadError(
        err instanceof ApiError ? err.message : '加载历史动态自动清理策略失败',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    if (!active || !userId) {
      setConfirmOpen(false);
      return;
    }
    loadedOnceRef.current = false;
    void loadPolicy();
  }, [active, userId, loadPolicy]);

  // Debounced live preview whenever candidate rules change
  React.useEffect(() => {
    if (!active || !userId || !loadedOnceRef.current || !candidateInput) {
      return;
    }
    const seq = ++previewSeqRef.current;
    const currentKey = candidateRulesKey;
    setPreviewLoading(true);
    setPreviewError(null);

    const timer = window.setTimeout(() => {
      void api
        .previewPostCleanupPolicy({
          minPostAgeSeconds: candidateInput.minPostAgeSeconds,
          keepPinned: candidateInput.keepPinned,
          keepPolls: candidateInput.keepPolls,
          keepMedia: candidateInput.keepMedia,
          keepSelfLiked: candidateInput.keepSelfLiked,
          keepSelfBookmarked: candidateInput.keepSelfBookmarked,
          minLikes: candidateInput.minLikes,
          minReposts: candidateInput.minReposts,
        })
        .then((res) => {
          if (previewSeqRef.current !== seq) return;
          setPreview({
            matchedCount: res.matchedCount,
            oldestMatchedAt: res.oldestMatchedAt,
            cutoffIso: res.cutoffIso,
          });
          setPreviewKey(currentKey);
        })
        .catch((err) => {
          if (previewSeqRef.current !== seq) return;
          setPreviewError(
            err instanceof ApiError ? err.message : '预览待清理动态数量失败',
          );
        })
        .finally(() => {
          if (previewSeqRef.current === seq) {
            setPreviewLoading(false);
          }
        });
    }, 220);

    return () => {
      window.clearTimeout(timer);
    };
  }, [active, userId, candidateInput, candidateRulesKey]);

  const executeSave = async (payload: PostCleanupPolicyInput) => {
    setSaving(true);
    setSaveError(null);
    try {
      const res = await api.updatePostCleanupPolicy(payload);
      setSavedPolicy(res.policy);
      setDraft(policyToDraft(res.policy));
      setConfirmOpen(false);
      setConfirmPayload(null);
      if (res.policy.enabled) {
        onNotify?.(
          `已保存并开启历史动态自动清理（超过 ${getPostCleanupAgeLabel(res.policy.minPostAgeSeconds)}）`,
          'success',
        );
      } else {
        onNotify?.('已关闭历史动态自动清理，原有例外配置已保留', 'info');
      }
    } catch (err) {
      setSaveError(
        err instanceof ApiError ? err.message : '保存历史动态自动清理策略失败',
      );
      setConfirmOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveClick = async () => {
    if (!candidateInput || saving) return;
    setSaveError(null);

    if (!doesSaveRequireConfirmation(savedPolicy, candidateInput)) {
      await executeSave(candidateInput);
      return;
    }

    // Ensure the confirmation modal always shows an up-to-date preview count
    let latestPreview = previewKey === candidateRulesKey ? preview : null;
    if (!latestPreview) {
      setPreviewLoading(true);
      setPreviewError(null);
      try {
        const res = await api.previewPostCleanupPolicy({
          minPostAgeSeconds: candidateInput.minPostAgeSeconds,
          keepPinned: candidateInput.keepPinned,
          keepPolls: candidateInput.keepPolls,
          keepMedia: candidateInput.keepMedia,
          keepSelfLiked: candidateInput.keepSelfLiked,
          keepSelfBookmarked: candidateInput.keepSelfBookmarked,
          minLikes: candidateInput.minLikes,
          minReposts: candidateInput.minReposts,
        });
        latestPreview = {
          matchedCount: res.matchedCount,
          oldestMatchedAt: res.oldestMatchedAt,
          cutoffIso: res.cutoffIso,
        };
        setPreview(latestPreview);
        setPreviewKey(candidateRulesKey);
      } catch (err) {
        setSaveError(
          err instanceof ApiError
            ? err.message
            : '获取最新预览计数失败，请重试',
        );
        return;
      } finally {
        setPreviewLoading(false);
      }
    }

    setConfirmPayload(candidateInput);
    setConfirmPreview(latestPreview);
    setConfirmOpen(true);
  };

  const handleReset = () => {
    setDraft(policyToDraft(savedPolicy));
    setSaveError(null);
  };

  const isEnabling = !savedPolicy.enabled && Boolean(confirmPayload?.enabled);

  return (
    <div
      data-testid="post-cleanup-policy-card"
      className="space-y-4 rounded-2xl border border-line-subtle bg-surface p-4"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-text">
            <Clock className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-ink-primary">
              历史动态自动清理
            </h3>
            <p className="text-xs text-ink-muted">
              按发布时间定时分批删除过期动态，支持多维例外保护
            </p>
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={draft.enabled}
          aria-label="历史动态自动清理开关"
          data-testid="post-cleanup-enabled-switch"
          disabled={loading || saving}
          onClick={() =>
            setDraft((prev) => ({ ...prev, enabled: !prev.enabled }))
          }
          className={cn(
            'relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 disabled:opacity-60',
            draft.enabled ? 'bg-accent' : 'bg-line-strong',
          )}
        >
          <span
            className={cn(
              'pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition duration-200',
              draft.enabled ? 'translate-x-5' : 'translate-x-0',
            )}
          />
        </button>
      </div>

      {loadError && (
        <Banner variant="danger">
          <div className="flex items-center justify-between gap-2">
            <span>{loadError}</span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void loadPolicy()}
              className="h-7 px-2.5 text-xs"
            >
              重试
            </Button>
          </div>
        </Banner>
      )}

      {saveError && <Banner variant="danger">{saveError}</Banner>}

      {loading && !loadedOnceRef.current ? (
        <div className="flex items-center justify-center gap-2 rounded-xl border border-line-subtle bg-surface-muted/40 py-6 text-xs text-ink-muted">
          <Loader2 className="h-4 w-4 animate-spin" />
          正在加载自动清理策略...
        </div>
      ) : (
        <div className="space-y-4">
          {savedPolicy.lastRunAt && (
            <div
              data-testid="post-cleanup-last-run-info"
              className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-line-subtle bg-surface-muted/40 px-3 py-2 text-xs text-ink-muted"
            >
              <span>最近执行：{formatRelativeTime(savedPolicy.lastRunAt)}</span>
              <span>上次清理：{savedPolicy.lastDeletedCount} 条</span>
              <span>累计清理：{savedPolicy.totalDeletedCount} 条</span>
            </div>
          )}

          <div className="space-y-1.5">
            <label
              htmlFor="post-cleanup-age-select"
              className="block text-xs font-semibold text-ink-primary"
            >
              保留时长（自动清理早于此时长的动态）
            </label>
            <select
              id="post-cleanup-age-select"
              data-testid="post-cleanup-age-select"
              disabled={saving}
              value={draft.minPostAgeSeconds}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  minPostAgeSeconds: Number(e.target.value),
                }))
              }
              className="w-full rounded-xl border border-line-subtle bg-surface px-3 py-2 text-xs text-ink-primary transition focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20 disabled:opacity-60"
            >
              {POST_CLEANUP_AGE_OPTIONS.map((option) => (
                <option key={option.seconds} value={option.seconds}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-ink-primary">
              <ShieldCheck className="h-3.5 w-3.5 text-accent-text" />
              <span>保留例外（命中以下任一条件的动态不会被自动删除）</span>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {EXCEPTION_OPTIONS.map((item) => {
                const checked = draft[item.key];
                return (
                  <label
                    key={item.key}
                    className={cn(
                      'flex cursor-pointer items-start gap-2.5 rounded-xl border p-2.5 transition',
                      checked
                        ? 'border-accent/40 bg-accent-soft/30'
                        : 'border-line-subtle bg-surface-muted/30 hover:bg-surface-muted/60',
                    )}
                  >
                    <input
                      type="checkbox"
                      data-testid={item.testId}
                      checked={checked}
                      disabled={saving}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          [item.key]: e.target.checked,
                        }))
                      }
                      className="mt-0.5 h-4 w-4 shrink-0 rounded border-line-strong text-accent focus:ring-accent"
                    />
                    <span className="min-w-0">
                      <span className="block text-xs font-semibold text-ink-primary">
                        {item.label}
                      </span>
                      <span className="block text-[11px] leading-snug text-ink-muted">
                        {item.description}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label
                htmlFor="post-cleanup-min-likes"
                className="block text-xs font-semibold text-ink-primary"
              >
                最低点赞数豁免
              </label>
              <input
                id="post-cleanup-min-likes"
                data-testid="post-cleanup-min-likes"
                type="number"
                inputMode="numeric"
                min={0}
                step={1}
                placeholder="留空表示不限"
                disabled={saving}
                value={draft.minLikesText}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    minLikesText: e.target.value,
                  }))
                }
                className="w-full rounded-xl border border-line-subtle bg-surface px-3 py-2 text-xs text-ink-primary placeholder:text-ink-muted/70 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20 disabled:opacity-60"
              />
              <p className="text-[11px] text-ink-muted">
                点赞数达到或超过此值的动态将被保留
              </p>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="post-cleanup-min-reposts"
                className="block text-xs font-semibold text-ink-primary"
              >
                最低转发数豁免
              </label>
              <input
                id="post-cleanup-min-reposts"
                data-testid="post-cleanup-min-reposts"
                type="number"
                inputMode="numeric"
                min={0}
                step={1}
                placeholder="留空表示不限"
                disabled={saving}
                value={draft.minRepostsText}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    minRepostsText: e.target.value,
                  }))
                }
                className="w-full rounded-xl border border-line-subtle bg-surface px-3 py-2 text-xs text-ink-primary placeholder:text-ink-muted/70 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20 disabled:opacity-60"
              />
              <p className="text-[11px] text-ink-muted">
                转发数达到或超过此值的动态将被保留
              </p>
            </div>
          </div>

          {validationError && (
            <Banner variant="danger">{validationError}</Banner>
          )}

          <div
            data-testid="post-cleanup-preview-banner"
            className={cn(
              'rounded-xl border px-3.5 py-2.5 text-xs',
              preview && preview.matchedCount > 0 && draft.enabled
                ? 'border-warning-border bg-warning-bg/40 text-ink-primary'
                : 'border-line-subtle bg-surface-muted/40 text-ink-secondary',
            )}
          >
            {previewLoading ? (
              <div className="flex items-center gap-2 text-ink-muted">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                正在计算当前规则预计影响的历史动态数量...
              </div>
            ) : previewError ? (
              <span className="text-danger">{previewError}</span>
            ) : preview ? (
              <div className="space-y-0.5">
                <p>
                  按当前条件预览：预计将清理{' '}
                  <span
                    data-testid="post-cleanup-preview-count"
                    className="font-bold text-ink-primary"
                  >
                    {preview.matchedCount}
                  </span>{' '}
                  条历史动态
                  {!draft.enabled && (
                    <span className="text-ink-muted">
                      （当前未启用，开启并保存后由后台定时任务分批执行）
                    </span>
                  )}
                </p>
                {preview.oldestMatchedAt && (
                  <p className="text-[11px] text-ink-muted">
                    最早命中动态发布于：
                    {formatDateLabel(preview.oldestMatchedAt)}
                  </p>
                )}
              </div>
            ) : (
              <span className="text-ink-muted">
                调整保留时长或例外条件后将自动预览影响范围
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="text-[11px] text-ink-muted">
              {draft.enabled
                ? '后台定时任务将按配额分批清理，删除后不可恢复'
                : '关闭后立即停止后台清理，已配置的例外条件仍会保留'}
            </span>
            <div className="flex items-center gap-2">
              {isDirty && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  data-testid="post-cleanup-reset-btn"
                  disabled={saving}
                  onClick={handleReset}
                  className="h-8 px-3 text-xs"
                >
                  重置
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                data-testid="post-cleanup-save-btn"
                disabled={!isDirty || saving || Boolean(validationError)}
                onClick={() => void handleSaveClick()}
                className="h-8 px-4 text-xs"
              >
                {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                保存策略
              </Button>
            </div>
          </div>
        </div>
      )}

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent
          data-testid="post-cleanup-confirm-dialog"
          className="max-w-md space-y-4"
        >
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <AlertTriangle className="h-4 w-4 text-warning-text" />
              {isEnabling ? '确认开启历史动态自动清理' : '确认收紧自动清理策略'}
            </DialogTitle>
            <DialogDescription className="text-xs leading-relaxed">
              开启或收紧条件后，后台定时任务将按配额自动分批永久删除符合条件的历史动态，且删除操作不可恢复。
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2 rounded-xl border border-warning-border bg-warning-bg/40 p-3.5 text-xs text-ink-primary">
            <p>
              清理规则：自动清理早于{' '}
              <span className="font-bold">
                {confirmPayload
                  ? getPostCleanupAgeLabel(confirmPayload.minPostAgeSeconds)
                  : ''}
              </span>{' '}
              且未命中保留例外的动态
            </p>
            <p>
              当前预计命中：{' '}
              <span
                data-testid="post-cleanup-confirm-count"
                className="font-bold text-danger"
              >
                {confirmPreview?.matchedCount ?? 0}
              </span>{' '}
              条历史动态
            </p>
            {confirmPreview?.oldestMatchedAt && (
              <p className="text-[11px] text-ink-muted">
                最早命中动态发布于：
                {formatDateLabel(confirmPreview.oldestMatchedAt)}
              </p>
            )}
          </div>

          <div className="flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              data-testid="post-cleanup-confirm-cancel-btn"
              disabled={saving}
              onClick={() => setConfirmOpen(false)}
              className="h-8 px-3 text-xs"
            >
              取消
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              data-testid="post-cleanup-confirm-submit-btn"
              disabled={saving || !confirmPayload}
              onClick={() => {
                if (confirmPayload) {
                  void executeSave(confirmPayload);
                }
              }}
              className="h-8 px-4 text-xs"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {isEnabling ? '确认开启并保存' : '确认保存策略'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
