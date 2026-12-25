import type { PostLanguageCode } from '@shared/languages';
import {
  Loader2,
  MessageSquareOff,
  Quote,
  RefreshCw,
  Repeat2,
  RotateCcw,
} from 'lucide-react';
import * as React from 'react';
import { AccessibilityPreferencesCard } from '@/components/AccessibilityPreferencesCard';
import { AvatarBadge } from '@/components/AvatarBadge';
import { LanguagePreferencesCard } from '@/components/LanguagePreferencesCard';
import { OfficialBadge } from '@/components/OfficialBadge';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import type { ShowToastFn } from '@/components/ui/toast';
import {
  ApiError,
  api,
  type HiddenRepostAccountItem,
  type UserProfile,
} from '@/lib/api';
import { emitSafetySync } from '@/lib/safetySync';
import { cn } from '@/lib/utils';

type FeedPreferenceKey =
  'followingHideReposts' | 'followingHideReplies' | 'followingHideQuotes';

interface FeedPreferenceState {
  followingHideReposts: boolean;
  followingHideReplies: boolean;
  followingHideQuotes: boolean;
}

const FEED_PREFERENCE_ITEMS: Array<{
  key: FeedPreferenceKey;
  label: string;
  description: string;
  testId: string;
  icon: typeof Repeat2;
}> = [
  {
    key: 'followingHideReposts',
    label: '隐藏关注流中的转发',
    description:
      '开启后，关注时间线将不再展示任何关注对象的转发动态，仅保留原创内容。',
    testId: 'feed-pref-hide-reposts',
    icon: Repeat2,
  },
  {
    key: 'followingHideReplies',
    label: '隐藏关注流中的回复帖',
    description: '开启后，关注时间线将自动过滤线程回复帖，聚焦主帖阅读。',
    testId: 'feed-pref-hide-replies',
    icon: MessageSquareOff,
  },
  {
    key: 'followingHideQuotes',
    label: '隐藏关注流中的引用帖',
    description: '开启后，关注时间线将不再展示包含引用原帖的动态。',
    testId: 'feed-pref-hide-quotes',
    icon: Quote,
  },
];

function FeedPreferenceSwitch({
  checked,
  disabled,
  saving,
  label,
  testId,
  onToggle,
}: {
  checked: boolean;
  disabled?: boolean;
  saving?: boolean;
  label: string;
  testId: string;
  onToggle: () => void;
}) {
  return (
    <div className="flex shrink-0 items-center gap-2">
      {saving && (
        <Loader2
          aria-hidden="true"
          className="h-3.5 w-3.5 animate-spin text-ink-muted"
        />
      )}
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-busy={saving || undefined}
        aria-label={label}
        data-testid={testId}
        data-saving={saving ? 'true' : undefined}
        disabled={disabled}
        onClick={onToggle}
        className={cn(
          'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50',
          checked
            ? 'border-accent bg-accent'
            : 'border-line-strong bg-surface-muted',
        )}
      >
        <span
          className={cn(
            'inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform',
            checked ? 'translate-x-5' : 'translate-x-1',
          )}
        />
      </button>
    </div>
  );
}

export interface FollowingFeedPreferencesPanelProps {
  active: boolean;
  user: UserProfile;
  onPreferencesUpdated: (next: FeedPreferenceState) => void;
  onLanguagePreferencesUpdated?: (prefs: {
    preferredLanguages: PostLanguageCode[];
    defaultPostLanguage: PostLanguageCode | null;
  }) => void;
  onAccessibilityUpdated?: (requireAltText: boolean) => void;
  onOpenUser: (userId: string) => void;
  onToast?: ShowToastFn;
}

export function FollowingFeedPreferencesPanel({
  active,
  user,
  onPreferencesUpdated,
  onLanguagePreferencesUpdated,
  onAccessibilityUpdated,
  onOpenUser,
  onToast,
}: FollowingFeedPreferencesPanelProps) {
  const [prefs, setPrefs] = React.useState<FeedPreferenceState>({
    followingHideReposts: Boolean(user.followingHideReposts),
    followingHideReplies: Boolean(user.followingHideReplies),
    followingHideQuotes: Boolean(user.followingHideQuotes),
  });
  const [savingKey, setSavingKey] = React.useState<FeedPreferenceKey | null>(
    null,
  );
  const [prefError, setPrefError] = React.useState<string | null>(null);

  const [accounts, setAccounts] = React.useState<HiddenRepostAccountItem[]>([]);
  const [accountsTotal, setAccountsTotal] = React.useState(0);
  const [accountsLoading, setAccountsLoading] = React.useState(false);
  const [accountsError, setAccountsError] = React.useState<string | null>(null);
  const [restoringUserId, setRestoringUserId] = React.useState<string | null>(
    null,
  );

  React.useEffect(() => {
    setPrefs({
      followingHideReposts: Boolean(user.followingHideReposts),
      followingHideReplies: Boolean(user.followingHideReplies),
      followingHideQuotes: Boolean(user.followingHideQuotes),
    });
  }, [
    user.followingHideReposts,
    user.followingHideReplies,
    user.followingHideQuotes,
  ]);

  const loadHiddenRepostAccounts = React.useCallback(async () => {
    setAccountsLoading(true);
    setAccountsError(null);
    try {
      const res = await api.listHiddenRepostAccounts(50, 0);
      setAccounts(res.accounts);
      setAccountsTotal(res.total);
    } catch (err) {
      setAccountsError(
        err instanceof ApiError ? err.message : '加载已隐藏转发账号列表失败',
      );
    } finally {
      setAccountsLoading(false);
    }
  }, []);

  React.useEffect(() => {
    if (!active) return;
    void loadHiddenRepostAccounts();
  }, [active, loadHiddenRepostAccounts]);

  const handleTogglePreference = async (key: FeedPreferenceKey) => {
    if (savingKey) return;
    const prevPrefs = prefs;
    const nextValue = !prefs[key];
    const optimisticPrefs: FeedPreferenceState = {
      ...prefs,
      [key]: nextValue,
    };
    setPrefs(optimisticPrefs);
    setSavingKey(key);
    setPrefError(null);

    try {
      const res = await api.updateFeedPreferences({ [key]: nextValue });
      const committed: FeedPreferenceState = {
        followingHideReposts: res.followingHideReposts,
        followingHideReplies: res.followingHideReplies,
        followingHideQuotes: res.followingHideQuotes,
      };
      setPrefs(committed);
      onPreferencesUpdated(committed);
      onToast?.('关注流偏好已保存', 'success');
    } catch (err) {
      setPrefs(prevPrefs);
      const msg = err instanceof ApiError ? err.message : '保存关注流偏好失败';
      setPrefError(msg);
      onToast?.(msg, 'error');
    } finally {
      setSavingKey(null);
    }
  };

  const handleRestoreReposts = async (account: HiddenRepostAccountItem) => {
    if (restoringUserId) return;
    setRestoringUserId(account.id);
    setAccountsError(null);
    try {
      await api.updateFollowPreferences(account.id, { hideReposts: false });
      emitSafetySync({
        userId: account.id,
        action: 'follow_show_reposts',
        nickname: account.nickname,
      });
      setAccounts((prev) => prev.filter((item) => item.id !== account.id));
      setAccountsTotal((prev) => Math.max(0, prev - 1));
      onToast?.(`已恢复显示 ${account.nickname} 的转发`, 'success');
    } catch (err) {
      const msg =
        err instanceof ApiError ? err.message : '恢复此人转发失败，请稍后重试';
      setAccountsError(msg);
      onToast?.(msg, 'error');
    } finally {
      setRestoringUserId(null);
    }
  };

  return (
    <div className="space-y-6" data-testid="following-feed-preferences-panel">
      <section className="space-y-3">
        <div>
          <h3 className="text-sm font-bold text-ink-primary">
            关注时间线全局过滤
          </h3>
          <p className="mt-1 text-xs leading-5 text-ink-muted">
            以下设置将同步至服务端并在多终端生效，仅作用于「我的关注」时间线，不影响广场最新流、热门流与个人主页。
          </p>
        </div>

        {prefError && <Banner variant="danger">{prefError}</Banner>}

        <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
          {FEED_PREFERENCE_ITEMS.map((item) => {
            const Icon = item.icon;
            const checked = prefs[item.key];
            const isSaving = savingKey === item.key;
            return (
              <div
                key={item.key}
                className="flex items-center justify-between gap-4 px-4 py-3.5"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-surface-muted text-accent-text">
                    <Icon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-ink-primary">
                      {item.label}
                    </p>
                    <p className="mt-0.5 text-xs leading-5 text-ink-muted">
                      {item.description}
                    </p>
                  </div>
                </div>
                <FeedPreferenceSwitch
                  checked={checked}
                  disabled={savingKey !== null}
                  saving={isSaving}
                  label={item.label}
                  testId={item.testId}
                  onToggle={() => {
                    void handleTogglePreference(item.key);
                  }}
                />
              </div>
            );
          })}
        </div>
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-ink-primary">
              已隐藏转发的账号
              {accountsTotal > 0 ? `（${accountsTotal}）` : ''}
            </h3>
            <p className="mt-1 text-xs leading-5 text-ink-muted">
              你仍关注以下账号并可阅读其原创动态，仅隐藏其转发内容。取消关注后重新关注将自动恢复显示转发。
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={accountsLoading}
            onClick={() => {
              void loadHiddenRepostAccounts();
            }}
            data-testid="hidden-repost-accounts-refresh"
          >
            <RefreshCw
              className={cn('h-3.5 w-3.5', accountsLoading && 'animate-spin')}
            />
            刷新
          </Button>
        </div>

        {accountsError && <Banner variant="danger">{accountsError}</Banner>}

        {accountsLoading && accounts.length === 0 ? (
          <div className="flex min-h-[120px] items-center justify-center gap-2 rounded-2xl border border-line bg-surface-subtle text-xs text-ink-muted">
            <Loader2 className="h-4 w-4 animate-spin text-accent-text" />
            <span>正在加载已隐藏转发的账号...</span>
          </div>
        ) : accounts.length === 0 ? (
          <div
            data-testid="hidden-repost-accounts-empty"
            className="rounded-2xl border border-dashed border-line-strong bg-surface-subtle px-4 py-8 text-center text-xs text-ink-muted"
          >
            暂无已隐藏转发的关注账号。你可以在任意已关注作者主页的「更多操作」菜单中开启隐藏此人转发。
          </div>
        ) : (
          <ul
            data-testid="hidden-repost-accounts-list"
            className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface"
          >
            {accounts.map((account) => {
              const isRestoring = restoringUserId === account.id;
              return (
                <li
                  key={account.id}
                  data-testid={`hidden-repost-account-${account.id}`}
                  className="flex items-center justify-between gap-3 px-4 py-3"
                >
                  <button
                    type="button"
                    onClick={() => onOpenUser(account.id)}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left transition hover:opacity-85"
                  >
                    <AvatarBadge
                      seed={account.avatarSeed}
                      nickname={account.nickname}
                      avatarUrl={account.avatarUrl}
                      size="md"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-sm font-bold text-ink-primary">
                          {account.nickname}
                        </span>
                        {account.isOfficial && (
                          <OfficialBadge label={account.officialBadge} />
                        )}
                      </div>
                      {account.bio && (
                        <p className="mt-0.5 truncate text-xs text-ink-muted">
                          {account.bio}
                        </p>
                      )}
                    </div>
                  </button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={restoringUserId !== null}
                    data-testid={`restore-reposts-${account.id}`}
                    onClick={() => {
                      void handleRestoreReposts(account);
                    }}
                  >
                    {isRestoring ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <RotateCcw className="h-3.5 w-3.5" />
                    )}
                    恢复转发
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="space-y-3">
        <LanguagePreferencesCard
          user={user}
          onLanguagePreferencesUpdated={onLanguagePreferencesUpdated}
          onNotify={(msg, tone = 'info') => onToast?.(msg, tone)}
        />
      </section>

      <section className="space-y-3">
        <AccessibilityPreferencesCard
          user={user}
          onAccessibilityUpdated={onAccessibilityUpdated}
          onNotify={(msg, tone = 'info') => onToast?.(msg, tone)}
        />
      </section>
    </div>
  );
}
