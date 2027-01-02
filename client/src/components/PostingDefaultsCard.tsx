import { Loader2, SlidersHorizontal } from 'lucide-react';
import * as React from 'react';
import {
  PostPolicySelectPill,
  type ReplyRuleUserListOption,
} from '@/components/PostPolicySelectPill';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/Switch';
import type {
  PostVisibility,
  QuotePolicy,
  ReplyPolicy,
  ReplyRule,
  UserProfile,
} from '@/lib/api';
import { ApiError } from '@/lib/apiClient';
import { listUserLists } from '@/lib/feedApi';
import {
  broadcastPostingDefaultsUpdated,
  type PostingDefaults,
  resolvePostingDefaults,
} from '@/lib/postingDefaults';
import { POST_VISIBILITY_OPTIONS } from '@/lib/postVisibility';
import { QUOTE_POLICY_OPTIONS } from '@/lib/quotePolicy';
import {
  areReplyRulesEqual,
  legacyPolicyToReplyRules,
} from '@/lib/replyPolicy';
import { updatePostingDefaults } from '@/lib/userApi';

export interface PostingDefaultsCardProps {
  user: UserProfile | null;
  onPostingDefaultsUpdated?: (defaults: PostingDefaults) => void;
  onNotify?: (message: string, tone?: 'info' | 'success' | 'error') => void;
}

export function PostingDefaultsCard({
  user,
  onPostingDefaultsUpdated,
  onNotify,
}: PostingDefaultsCardProps) {
  const serverDefaults = React.useMemo(
    () => resolvePostingDefaults(user),
    [user],
  );

  const [defaultPostVisibility, setDefaultPostVisibility] =
    React.useState<PostVisibility>(serverDefaults.defaultPostVisibility);
  const [defaultReplyPolicy, setDefaultReplyPolicy] =
    React.useState<ReplyPolicy>(serverDefaults.defaultReplyPolicy);
  const [defaultReplyRules, setDefaultReplyRules] = React.useState<
    ReplyRule[] | null
  >(serverDefaults.defaultReplyRules ?? null);
  const [defaultQuotePolicy, setDefaultQuotePolicy] =
    React.useState<QuotePolicy>(serverDefaults.defaultQuotePolicy);
  const [defaultSensitiveMedia, setDefaultSensitiveMedia] =
    React.useState<boolean>(serverDefaults.defaultSensitiveMedia);
  const [userLists, setUserLists] = React.useState<ReplyRuleUserListOption[]>(
    [],
  );
  const [userListsLoaded, setUserListsLoaded] = React.useState(false);
  const [userListsLoading, setUserListsLoading] = React.useState(false);
  const [userListsError, setUserListsError] = React.useState<string | null>(
    null,
  );
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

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

  React.useEffect(() => {
    setDefaultPostVisibility(serverDefaults.defaultPostVisibility);
    setDefaultReplyPolicy(serverDefaults.defaultReplyPolicy);
    setDefaultReplyRules(serverDefaults.defaultReplyRules ?? null);
    setDefaultQuotePolicy(serverDefaults.defaultQuotePolicy);
    setDefaultSensitiveMedia(serverDefaults.defaultSensitiveMedia);
    setError(null);
  }, [
    serverDefaults.defaultPostVisibility,
    serverDefaults.defaultReplyPolicy,
    serverDefaults.defaultReplyRules,
    serverDefaults.defaultQuotePolicy,
    serverDefaults.defaultSensitiveMedia,
  ]);

  if (!user) return null;

  const isDirty =
    defaultPostVisibility !== serverDefaults.defaultPostVisibility ||
    defaultReplyPolicy !== serverDefaults.defaultReplyPolicy ||
    !areReplyRulesEqual(
      defaultReplyRules,
      serverDefaults.defaultReplyRules ?? null,
    ) ||
    defaultQuotePolicy !== serverDefaults.defaultQuotePolicy ||
    defaultSensitiveMedia !== serverDefaults.defaultSensitiveMedia;

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      const res = await updatePostingDefaults({
        defaultPostVisibility,
        defaultReplyPolicy,
        defaultReplyRules,
        defaultQuotePolicy,
        defaultSensitiveMedia,
      });
      const nextDefaults: PostingDefaults = {
        defaultPostVisibility: res.defaultPostVisibility,
        defaultReplyPolicy: res.defaultReplyPolicy,
        defaultReplyRules: res.defaultReplyRules ?? null,
        defaultQuotePolicy: res.defaultQuotePolicy,
        defaultSensitiveMedia: res.defaultSensitiveMedia,
      };
      setDefaultPostVisibility(nextDefaults.defaultPostVisibility);
      setDefaultReplyPolicy(nextDefaults.defaultReplyPolicy);
      setDefaultReplyRules(nextDefaults.defaultReplyRules ?? null);
      setDefaultQuotePolicy(nextDefaults.defaultQuotePolicy);
      setDefaultSensitiveMedia(nextDefaults.defaultSensitiveMedia);
      broadcastPostingDefaultsUpdated({
        userId: user.id,
        ...nextDefaults,
      });
      onPostingDefaultsUpdated?.(nextDefaults);
      onNotify?.('默认发帖策略已保存并同步至账号', 'success');
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : '保存默认发帖策略失败，请稍后重试',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      data-testid="posting-defaults-card"
      className="space-y-4 rounded-2xl border border-line-subtle bg-surface p-4"
    >
      <div className="space-y-0.5">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
          默认发帖策略
        </p>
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
            value={defaultPostVisibility}
            disabled={saving}
            onChange={(e) => {
              setDefaultPostVisibility(e.target.value as PostVisibility);
              setError(null);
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
            value={defaultReplyPolicy}
            onChange={(next) => {
              setDefaultReplyPolicy(next);
              setDefaultReplyRules(legacyPolicyToReplyRules(next));
              setError(null);
            }}
            replyRules={defaultReplyRules}
            onReplyRulesChange={(nextRules, derivedPolicy) => {
              setDefaultReplyRules(nextRules);
              setDefaultReplyPolicy(derivedPolicy);
              setError(null);
            }}
            userLists={userLists}
            userListsLoading={userListsLoading}
            userListsError={userListsError}
            onLoadUserLists={loadUserLists}
            onRetryUserLists={loadUserLists}
            disabled={saving}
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
            value={defaultQuotePolicy}
            disabled={saving}
            onChange={(e) => {
              setDefaultQuotePolicy(e.target.value as QuotePolicy);
              setError(null);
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
          checked={defaultSensitiveMedia}
          disabled={saving}
          aria-label="默认将新附图标记为敏感媒体"
          data-testid="default-sensitive-media-switch"
          onCheckedChange={(checked) => {
            setDefaultSensitiveMedia(checked);
            setError(null);
          }}
        />
      </div>

      {error && <Banner variant="danger">{error}</Banner>}

      <div className="flex items-center justify-between gap-2 pt-1">
        <span className="text-[11px] text-ink-muted">
          已恢复的草稿与定时编辑不会被新默认值覆盖
        </span>
        <Button
          type="button"
          size="sm"
          data-testid="save-posting-defaults-btn"
          disabled={saving || !isDirty}
          onClick={() => void handleSave()}
          className="h-8 px-3.5 text-xs"
        >
          {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
          保存发帖策略
        </Button>
      </div>
    </div>
  );
}
