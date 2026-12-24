import {
  AtSign,
  Heart,
  Loader2,
  MessageCircle,
  Quote,
  RefreshCw,
  Repeat2,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import * as React from 'react';
import { Badge } from '@/components/ui/badge';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  SettingsDialogBody,
  SettingsDialogContent,
} from '@/components/ui/dialog';
import type { ShowToastFn } from '@/components/ui/toast';
import {
  ApiError,
  api,
  type NotificationPreferences,
  type NotificationType,
} from '@/lib/api';
import {
  createNotificationPreferencesController,
  type NotificationPreferenceKey,
  type SavingPreferenceKeys,
} from '@/lib/notificationPreferencesQueue';
import { cn } from '@/lib/utils';

const DEFAULT_PREFERENCES: NotificationPreferences = {
  like: true,
  comment: true,
  mention: true,
  repost: true,
  quote: true,
  follow: true,
  onlyFromFollowing: false,
};

const PREFERENCE_TYPE_ITEMS: Array<{
  key: Exclude<NotificationType, 'follow_request'>;
  label: string;
  description: string;
  icon: typeof AtSign;
}> = [
  {
    key: 'mention',
    label: '@提及',
    description: '在动态或评论中 @提及你时提醒',
    icon: AtSign,
  },
  {
    key: 'comment',
    label: '评论与回复',
    description: '有人评论你的动态或回复你的评论时提醒',
    icon: MessageCircle,
  },
  {
    key: 'like',
    label: '点赞',
    description: '有人赞了你的动态时提醒',
    icon: Heart,
  },
  {
    key: 'repost',
    label: '转发',
    description: '有人转发你的动态时提醒',
    icon: Repeat2,
  },
  {
    key: 'quote',
    label: '引用',
    description: '有人引用转发你的动态时提醒',
    icon: Quote,
  },
  {
    key: 'follow',
    label: '关注',
    description: '有新用户关注你时提醒',
    icon: UserPlus,
  },
];

function PreferenceSwitch({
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
  testId?: string;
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
            'pointer-events-none inline-block h-[18px] w-[18px] rounded-full bg-white shadow-sm transition-transform',
            checked ? 'translate-x-[22px]' : 'translate-x-[2px]',
          )}
        />
      </button>
    </div>
  );
}

export interface NotificationPreferencesDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onToast?: ShowToastFn;
}

export function NotificationPreferencesDialog({
  open,
  onOpenChange,
  onToast,
}: NotificationPreferencesDialogProps) {
  const [preferences, setPreferences] =
    React.useState<NotificationPreferences>(DEFAULT_PREFERENCES);
  const [savingKeys, setSavingKeys] = React.useState<SavingPreferenceKeys>({});
  const [loadingPreferences, setLoadingPreferences] = React.useState(false);
  const [preferencesError, setPreferencesError] = React.useState<string | null>(
    null,
  );
  const [saveError, setSaveError] = React.useState<string | null>(null);

  const isMountedRef = React.useRef(true);
  const loadRequestIdRef = React.useRef(0);
  const onToastRef = React.useRef(onToast);
  onToastRef.current = onToast;

  React.useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const controllerRef = React.useRef<ReturnType<
    typeof createNotificationPreferencesController
  > | null>(null);

  if (!controllerRef.current) {
    controllerRef.current = createNotificationPreferencesController({
      initialPreferences: DEFAULT_PREFERENCES,
      savePreferences: async (next) => {
        const res = await api.updateNotificationPreferences(next);
        return res.preferences;
      },
      onStateChange: (state) => {
        if (!isMountedRef.current) return;
        setPreferences(state.preferences);
        setSavingKeys(state.savingKeys);
      },
      onError: (err) => {
        if (!isMountedRef.current) return;
        const message =
          err instanceof ApiError
            ? err.message
            : '保存通知设置失败，请稍后重试';
        setSaveError(message);
        onToastRef.current?.(message, 'error');
      },
    });
  }

  const loadPreferences = React.useCallback(async () => {
    const requestId = ++loadRequestIdRef.current;
    setLoadingPreferences(true);
    setPreferencesError(null);
    setSaveError(null);
    try {
      const res = await api.getNotificationPreferences();
      if (!isMountedRef.current || requestId !== loadRequestIdRef.current) {
        return;
      }
      controllerRef.current?.reset(res.preferences);
    } catch (err) {
      if (!isMountedRef.current || requestId !== loadRequestIdRef.current) {
        return;
      }
      setPreferencesError(
        err instanceof ApiError ? err.message : '加载通知设置失败，请稍后重试',
      );
    } finally {
      if (isMountedRef.current && requestId === loadRequestIdRef.current) {
        setLoadingPreferences(false);
      }
    }
  }, []);

  React.useEffect(() => {
    if (open) {
      void loadPreferences();
    } else {
      loadRequestIdRef.current += 1;
      setSaveError(null);
    }
  }, [open, loadPreferences]);

  const handleTogglePreference = (key: NotificationPreferenceKey) => {
    if (loadingPreferences || savingKeys[key]) return;
    setSaveError(null);
    controllerRef.current?.toggle(key);
  };

  const hasSavingKeys = Object.values(savingKeys).some(Boolean);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <SettingsDialogContent
        data-testid="notification-preferences-dialog"
        className="sm:max-w-md"
      >
        <DialogHeader className="shrink-0 pr-8">
          <DialogTitle>通知设置</DialogTitle>
          <DialogDescription>
            按类型与关注关系管理互动提醒，关闭后仅拦截新通知，不影响已有记录。
          </DialogDescription>
        </DialogHeader>

        <SettingsDialogBody className="mt-4">
          {loadingPreferences ? (
            <div className="flex h-44 items-center justify-center">
              <Loader2 className="h-5 w-5 animate-spin text-accent-text" />
            </div>
          ) : preferencesError ? (
            <div className="space-y-3">
              <Banner variant="danger" className="rounded-2xl px-4">
                {preferencesError}
              </Banner>
              <div className="flex justify-end">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void loadPreferences()}
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  重新加载
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {saveError && (
                <Banner
                  variant="danger"
                  data-testid="notification-preferences-save-error"
                  onDismiss={() => setSaveError(null)}
                  className="rounded-2xl px-4"
                >
                  {saveError}
                </Banner>
              )}

              <div className="rounded-2xl border border-line-subtle bg-surface-subtle p-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-surface text-accent-text">
                      <UserCheck className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-ink-primary">
                        仅接收我关注的人的通知
                      </p>
                      <p className="mt-0.5 text-xs leading-relaxed text-ink-muted">
                        开启后仅接收你已关注用户的互动提醒，未关注用户产生的新互动与关注提醒将不会推送。
                      </p>
                    </div>
                  </div>
                  <PreferenceSwitch
                    checked={preferences.onlyFromFollowing}
                    disabled={Boolean(savingKeys.onlyFromFollowing)}
                    saving={Boolean(savingKeys.onlyFromFollowing)}
                    label="仅接收我关注的人的通知"
                    testId="pref-switch-onlyFromFollowing"
                    onToggle={() => handleTogglePreference('onlyFromFollowing')}
                  />
                </div>
              </div>

              <div className="space-y-1">
                <p className="px-1 text-xs font-semibold text-ink-muted">
                  通知类型
                </p>
                <div className="divide-y divide-line-subtle rounded-2xl border border-line-subtle bg-surface">
                  {PREFERENCE_TYPE_ITEMS.map((item) => {
                    const Icon = item.icon;
                    const isSavingItem = Boolean(savingKeys[item.key]);
                    const isFollowRestricted =
                      item.key === 'follow' && preferences.onlyFromFollowing;
                    return (
                      <div
                        key={item.key}
                        data-testid={`pref-row-${item.key}`}
                        className={cn(
                          'flex justify-between gap-3 px-3.5 py-3',
                          isFollowRestricted ? 'items-start' : 'items-center',
                        )}
                      >
                        <div
                          className={cn(
                            'flex min-w-0 gap-2.5',
                            isFollowRestricted ? 'items-start' : 'items-center',
                          )}
                        >
                          <div
                            className={cn(
                              'flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-surface-muted text-ink-secondary',
                              isFollowRestricted && 'mt-0.5',
                            )}
                          >
                            <Icon className="h-4 w-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="text-sm font-medium text-ink-primary">
                                {item.label}
                              </p>
                              {isFollowRestricted && (
                                <Badge
                                  variant="warning"
                                  data-testid="follow-preference-restricted-badge"
                                  className="px-2 py-0 text-[10px]"
                                >
                                  仅已关注用户生效
                                </Badge>
                              )}
                            </div>
                            {isFollowRestricted ? (
                              <p
                                data-testid="follow-preference-restricted-note"
                                className="mt-0.5 text-xs leading-relaxed text-warning-fg"
                              >
                                已开启“仅接收我关注的人的通知”：当前仅对已关注用户生效，未关注新粉丝的关注提醒将被拦截。
                              </p>
                            ) : (
                              <p className="truncate text-xs text-ink-muted">
                                {item.description}
                              </p>
                            )}
                          </div>
                        </div>
                        <div className={cn(isFollowRestricted && 'pt-1')}>
                          <PreferenceSwitch
                            checked={preferences[item.key]}
                            disabled={isSavingItem}
                            saving={isSavingItem}
                            label={item.label}
                            testId={`pref-switch-${item.key}`}
                            onToggle={() => handleTogglePreference(item.key)}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-between pt-1 text-xs text-ink-muted">
                <span>
                  {hasSavingKeys
                    ? '正在保存设置...'
                    : '修改将自动保存并即时生效'}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => onOpenChange(false)}
                  className="h-8 rounded-full px-4 text-xs"
                >
                  完成
                </Button>
              </div>
            </div>
          )}
        </SettingsDialogBody>
      </SettingsDialogContent>
    </Dialog>
  );
}
