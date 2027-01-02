import { AlertCircle, Check, Loader2, SlidersHorizontal } from 'lucide-react';
import * as React from 'react';
import {
  PostPolicySelectPill,
  type ReplyRuleUserListOption,
} from '@/components/PostPolicySelectPill';
import { Banner } from '@/components/ui/banner';
import { Switch } from '@/components/ui/Switch';
import { useOptimisticPreferences } from '@/hooks/useOptimisticPreferences';
import type { PostVisibility, QuotePolicy, UserProfile } from '@/lib/api';
import { ApiError } from '@/lib/apiClient';
import { listUserLists } from '@/lib/feedApi';
import {
  broadcastPostingDefaultsUpdated,
  type PostingDefaults,
  resolvePostingDefaults,
} from '@/lib/postingDefaults';
import { POST_VISIBILITY_OPTIONS } from '@/lib/postVisibility';
import { QUOTE_POLICY_OPTIONS } from '@/lib/quotePolicy';
import { legacyPolicyToReplyRules } from '@/lib/replyPolicy';
import { updatePostingDefaults } from '@/lib/userApi';

export interface PostingDefaultsCardProps {
  user: UserProfile | null;
  onPostingDefaultsUpdated?: (defaults: PostingDefaults) => void;
  onPendingChange?: (pending: boolean) => void;
  onNotify?: (message: string, tone?: 'info' | 'success' | 'error') => void;
}

export function PostingDefaultsCard({
  user,
  onPostingDefaultsUpdated,
  onPendingChange,
  onNotify,
}: PostingDefaultsCardProps) {
  const serverDefaults = React.useMemo(
    () => resolvePostingDefaults(user),
    [user],
  );

  const [userLists, setUserLists] = React.useState<ReplyRuleUserListOption[]>(
    [],
  );
  const [userListsLoaded, setUserListsLoaded] = React.useState(false);
  const [userListsLoading, setUserListsLoading] = React.useState(false);
  const [userListsError, setUserListsError] = React.useState<string | null>(
    null,
  );

  const { prefs, saving, hasPendingChanges, saveStatus, error, commitUpdate } =
    useOptimisticPreferences<PostingDefaults>({
      syncedPrefs: serverDefaults,
      queueConcurrent: true,
      notifyOnError: true,
      save: async (_patch, nextDefaults) => {
        const res = await updatePostingDefaults({
          defaultPostVisibility: nextDefaults.defaultPostVisibility,
          defaultReplyPolicy: nextDefaults.defaultReplyPolicy,
          defaultReplyRules: nextDefaults.defaultReplyRules ?? null,
          defaultQuotePolicy: nextDefaults.defaultQuotePolicy,
          defaultSensitiveMedia: nextDefaults.defaultSensitiveMedia,
        });
        return {
          defaultPostVisibility: res.defaultPostVisibility,
          defaultReplyPolicy: res.defaultReplyPolicy,
          defaultReplyRules: res.defaultReplyRules ?? null,
          defaultQuotePolicy: res.defaultQuotePolicy,
          defaultSensitiveMedia: res.defaultSensitiveMedia,
        };
      },
      syncCache: (nextDefaults) => {
        if (user) {
          broadcastPostingDefaultsUpdated({
            userId: user.id,
            ...nextDefaults,
          });
        }
      },
      onUpdated: onPostingDefaultsUpdated,
      onPendingChange,
      onNotify,
      fallbackErrorMessage: '保存默认发帖策略失败，请稍后重试',
    });

  const loadUserLists = React.useCallback(() => {
    if (userListsLoaded || userListsLoading) return;
    setUserListsLoading(true);
    setUserListsError(null);
    void listUserLists()
      .then((res) => {
        setUserLists(
          res.lists.map((l) => ({
            id: l.id,
            name: l.name,
            visibility: l.visibility,
            membersCount: l.membersCount,
          })),
        );
        setUserListsLoaded(true);
      })
      .catch((err) => {
        setUserListsError(
          err instanceof ApiError ? err.message : '加载列表失败',
        );
      })
      .finally(() => {
        setUserListsLoading(false);
      });
  }, [userListsLoaded, userListsLoading]);

  if (!user) return null;

  return (
    <div
      data-testid="posting-defaults-card"
      className="space-y-4 rounded-2xl border border-line-subtle bg-surface p-4"
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
          默认发帖策略
        </p>
        <span
          data-testid="posting-defaults-save-status"
          aria-live="polite"
          className="inline-flex items-center gap-1 text-[11px] font-medium text-ink-muted"
        >
          {saving || hasPendingChanges ? (
            <>
              <Loader2 className="h-3 w-3 animate-spin text-accent-text" />
              <span>正在保存...</span>
            </>
          ) : saveStatus === 'saved' ? (
            <>
              <Check className="h-3 w-3 text-success-fg" />
              <span className="text-success-fg">已自动保存</span>
            </>
          ) : saveStatus === 'error' ? (
            <>
              <AlertCircle className="h-3 w-3 text-danger-fg" />
              <span className="text-danger-fg">保存失败，已恢复</span>
            </>
          ) : (
            <span>修改即自动保存</span>
          )}
        </span>
      </div>

      <div className="flex items-start gap-2.5">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-text">
          <SlidersHorizontal className="h-4 w-4" />
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-bold text-ink-primary">
            新动态默认权限与敏感媒体标记
          </h3>
          <p className="mt-0.5 text-xs leading-relaxed text-ink-muted">
            设置将跨设备同步并自动应用于后续新建动态，发帖时仍可按单条动态随时覆盖。
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="space-y-1.5">
          <label
            htmlFor="default-post-visibility-select"
            className="block text-xs font-semibold text-ink-primary"
          >
            默认可见范围
          </label>
          <select
            id="default-post-visibility-select"
            data-testid="default-post-visibility-select"
            value={prefs.defaultPostVisibility}
            onChange={(e) => {
              const nextVisibility = e.target.value as PostVisibility;
              void commitUpdate(
                { defaultPostVisibility: nextVisibility },
                () => '默认发帖策略已保存并同步至账号',
              );
            }}
            className="h-9 w-full rounded-xl border border-line-subtle bg-surface px-3 text-xs text-ink-primary focus:border-accent focus:outline-none disabled:opacity-60"
          >
            {POST_VISIBILITY_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <span className="block text-xs font-semibold text-ink-primary">
            默认评论权限
          </span>
          <PostPolicySelectPill
            kind="reply"
            variant="field"
            value={prefs.defaultReplyPolicy}
            onChange={(next) => {
              void commitUpdate(
                {
                  defaultReplyPolicy: next,
                  defaultReplyRules: legacyPolicyToReplyRules(next),
                },
                () => '默认发帖策略已保存并同步至账号',
              );
            }}
            replyRules={prefs.defaultReplyRules ?? null}
            onReplyRulesChange={(nextRules, derivedPolicy) => {
              void commitUpdate(
                {
                  defaultReplyRules: nextRules,
                  defaultReplyPolicy: derivedPolicy,
                },
                () => '默认发帖策略已保存并同步至账号',
              );
            }}
            userLists={userLists}
            userListsLoading={userListsLoading}
            userListsError={userListsError}
            onLoadUserLists={loadUserLists}
            onRetryUserLists={loadUserLists}
            testId="default-reply-policy-select"
            ariaLabel="默认评论权限"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="default-quote-policy-select"
            className="block text-xs font-semibold text-ink-primary"
          >
            默认引用权限
          </label>
          <select
            id="default-quote-policy-select"
            data-testid="default-quote-policy-select"
            value={prefs.defaultQuotePolicy}
            onChange={(e) => {
              const nextPolicy = e.target.value as QuotePolicy;
              void commitUpdate(
                { defaultQuotePolicy: nextPolicy },
                () => '默认发帖策略已保存并同步至账号',
              );
            }}
            className="h-9 w-full rounded-xl border border-line-subtle bg-surface px-3 text-xs text-ink-primary focus:border-accent focus:outline-none disabled:opacity-60"
          >
            {QUOTE_POLICY_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex items-center justify-between gap-3 rounded-xl border border-line-subtle bg-surface-subtle/50 px-3 py-2.5">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold text-ink-primary">
            默认将新附图标记为敏感媒体
          </p>
          <p className="mt-0.5 text-[11px] leading-relaxed text-ink-muted">
            开启后，发帖添加图片时会自动勾选敏感媒体遮罩，可按单条动态手动取消。
          </p>
        </div>
        <Switch
          checked={prefs.defaultSensitiveMedia}
          saving={saving}
          aria-label="默认将新附图标记为敏感媒体"
          data-testid="default-sensitive-media-switch"
          onCheckedChange={(checked) => {
            void commitUpdate({ defaultSensitiveMedia: checked }, (next) =>
              next.defaultSensitiveMedia
                ? '已开启「默认将新附图标记为敏感媒体」'
                : '已关闭「默认将新附图标记为敏感媒体」',
            );
          }}
        />
      </div>

      {error && <Banner variant="danger">{error}</Banner>}

      <div className="pt-0.5">
        <span className="text-[11px] text-ink-muted">
          已恢复的草稿与定时编辑不会被新默认值覆盖
        </span>
      </div>
    </div>
  );
}
