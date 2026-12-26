import { DEFAULT_PUSH_ALERTS } from '@shared/web-push';
import {
  AtSign,
  BarChart3,
  Bell,
  BellOff,
  BellRing,
  Clock,
  Heart,
  Loader2,
  Mail,
  MessageCircle,
  Pencil,
  Quote,
  RefreshCw,
  Repeat2,
  ShieldCheck,
  UserCheck,
  UserCircle2,
  UserPlus,
  Users,
} from 'lucide-react';
import * as React from 'react';
import { AvatarBadge } from '@/components/AvatarBadge';
import { OfficialBadge } from '@/components/OfficialBadge';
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
  type NotificationFilterAction,
  type NotificationPreferences,
  type PostSubscribedAccountItem,
  type PushAlertKey,
  type PushAlerts,
  type PushSubscriptionItem,
} from '@/lib/api';
import {
  type BooleanNotificationPreferenceKey,
  createNotificationPreferencesController,
  type PolicyNotificationPreferenceKey,
  type SavingPreferenceKeys,
} from '@/lib/notificationPreferencesQueue';
import {
  mergeSubscribedAccountsPage,
  POST_SUBSCRIPTIONS_PAGE_SIZE,
  removeSubscribedAccount,
} from '@/lib/postSubscriptionsPagination';
import {
  createPushAlertsController,
  type SavingPushAlertKeys,
} from '@/lib/pushAlertsQueue';
import { cn } from '@/lib/utils';
import {
  type BrowserPushPermission,
  getBrowserNotificationPermission,
  getExistingPushSubscription,
  isWebPushBrowserSupported,
  subscribeBrowserNotificationPermissionChange,
  subscribeBrowserPush,
  unsubscribeBrowserPushAndSync,
} from '@/lib/webPush';

type PushLoadStatus = 'idle' | 'loading' | 'ready' | 'load_error';

const DEFAULT_PREFERENCES: NotificationPreferences = {
  like: true,
  comment: true,
  mention: true,
  repost: true,
  quote: true,
  follow: true,
  newPost: true,
  poll: true,
  postEdit: true,
  onlyFromFollowing: false,
  forNotFollowing: 'accept',
  forNotFollowers: 'accept',
  forNewAccounts: 'accept',
  forNoAvatar: 'accept',
};

const POLICY_ACTION_OPTIONS: Array<{
  value: NotificationFilterAction;
  label: string;
}> = [
  { value: 'accept', label: '正常接收' },
  { value: 'filter', label: '移入已过滤' },
  { value: 'drop', label: '直接丢弃' },
];

const SOURCE_POLICY_ITEMS: Array<{
  key: PolicyNotificationPreferenceKey;
  label: string;
  description: string;
  icon: typeof UserCheck;
}> = [
  {
    key: 'forNotFollowing',
    label: '未关注的人',
    description: '你尚未关注的账号发来的互动与关注提醒',
    icon: UserCheck,
  },
  {
    key: 'forNotFollowers',
    label: '非粉丝账号',
    description: '尚未关注你的账号发来的互动提醒',
    icon: Users,
  },
  {
    key: 'forNewAccounts',
    label: '新注册账号',
    description: '注册时间在 30 天内的新账号发来的提醒',
    icon: Clock,
  },
  {
    key: 'forNoAvatar',
    label: '无自定义头像账号',
    description: '尚未设置自定义头像的账号发来的提醒',
    icon: UserCircle2,
  },
];

const PREFERENCE_TYPE_ITEMS: Array<{
  key: Exclude<BooleanNotificationPreferenceKey, 'onlyFromFollowing'>;
  label: string;
  description: string;
  icon: typeof AtSign;
}> = [
  {
    key: 'newPost',
    label: '关注账号新帖',
    description: '已开启铃铛订阅的关注账号发布新动态时提醒',
    icon: Bell,
  },
  {
    key: 'poll',
    label: '投票结果',
    description: '你发起或参与的投票截止后提醒查看最终结果',
    icon: BarChart3,
  },
  {
    key: 'postEdit',
    label: '动态编辑更新',
    description: '你转发或收藏的动态被原作者编辑正文、配图或标签时提醒',
    icon: Pencil,
  },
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

const WEB_PUSH_ALERT_ITEMS: Array<{
  key: PushAlertKey;
  label: string;
  description: string;
  icon: typeof Mail;
}> = [
  {
    key: 'dm',
    label: '私信消息',
    description: '离线收到新私信或动态私信分享时弹窗提醒',
    icon: Mail,
  },
  {
    key: 'mention',
    label: '@提及',
    description: '离线有人在动态或评论中 @提及你时提醒',
    icon: AtSign,
  },
  {
    key: 'comment',
    label: '评论与回复',
    description: '离线有人评论你的动态或回复你时提醒',
    icon: MessageCircle,
  },
  {
    key: 'new_post',
    label: '关注账号新帖',
    description: '离线时已订阅的关注账号发布新动态时提醒',
    icon: Bell,
  },
  {
    key: 'poll',
    label: '投票结果',
    description: '离线时你发起或参与的投票截止后推送结果提醒',
    icon: BarChart3,
  },
  {
    key: 'post_edit',
    label: '动态编辑更新',
    description: '离线时你转发或收藏的动态被原作者编辑时推送提醒',
    icon: Pencil,
  },
  {
    key: 'follow',
    label: '关注与关注申请',
    description: '离线收到新关注或私密账号关注申请时提醒',
    icon: UserPlus,
  },
  {
    key: 'quote',
    label: '引用',
    description: '离线有人引用你的动态时提醒',
    icon: Quote,
  },
  {
    key: 'repost',
    label: '转发',
    description: '离线有人转发你的动态时提醒',
    icon: Repeat2,
  },
  {
    key: 'like',
    label: '点赞',
    description: '离线有人点赞你的动态时提醒',
    icon: Heart,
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

export interface NotificationPreferencesPanelProps {
  active: boolean;
  onClose?: () => void;
  onOpenUser?: (userId: string) => void;
  onToast?: ShowToastFn;
}

export interface NotificationPreferencesDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onOpenUser?: (userId: string) => void;
  onToast?: ShowToastFn;
}

export function NotificationPreferencesPanel({
  active,
  onClose,
  onOpenUser,
  onToast,
}: NotificationPreferencesPanelProps) {
  const [preferences, setPreferences] =
    React.useState<NotificationPreferences>(DEFAULT_PREFERENCES);
  const [savingKeys, setSavingKeys] = React.useState<SavingPreferenceKeys>({});
  const [loadingPreferences, setLoadingPreferences] = React.useState(false);
  const [preferencesError, setPreferencesError] = React.useState<string | null>(
    null,
  );
  const [saveError, setSaveError] = React.useState<string | null>(null);
  const [subscribedAccounts, setSubscribedAccounts] = React.useState<
    PostSubscribedAccountItem[]
  >([]);
  const [subscribedTotal, setSubscribedTotal] = React.useState(0);
  const [loadingSubscriptions, setLoadingSubscriptions] = React.useState(false);
  const [loadingMoreSubscriptions, setLoadingMoreSubscriptions] =
    React.useState(false);
  const [subscriptionsError, setSubscriptionsError] = React.useState<
    string | null
  >(null);
  const [loadMoreSubscriptionsError, setLoadMoreSubscriptionsError] =
    React.useState<string | null>(null);
  const [subscriptionsExhausted, setSubscriptionsExhausted] =
    React.useState(false);
  const [unsubscribingUserId, setUnsubscribingUserId] = React.useState<
    string | null
  >(null);
  const [browserPushSupported, setBrowserPushSupported] = React.useState(() =>
    isWebPushBrowserSupported(),
  );
  const [browserPushPermission, setBrowserPushPermission] =
    React.useState<BrowserPushPermission>(() =>
      getBrowserNotificationPermission(),
    );
  const [pushServerSupported, setPushServerSupported] = React.useState<
    boolean | null
  >(null);
  const [pushVapidPublicKey, setPushVapidPublicKey] = React.useState<
    string | null
  >(null);
  const [pushSubscription, setPushSubscription] =
    React.useState<PushSubscriptionItem | null>(null);
  const [pushAlerts, setPushAlerts] = React.useState<PushAlerts>({
    ...DEFAULT_PUSH_ALERTS,
  });
  const [pushLoadStatus, setPushLoadStatus] =
    React.useState<PushLoadStatus>('idle');
  const [pushStatusError, setPushStatusError] = React.useState<string | null>(
    null,
  );
  const [togglingPush, setTogglingPush] = React.useState(false);
  const [savingPushAlertKeys, setSavingPushAlertKeys] =
    React.useState<SavingPushAlertKeys>({});

  const isMountedRef = React.useRef(true);
  const loadRequestIdRef = React.useRef(0);
  const pushRequestIdRef = React.useRef(0);
  const subscriptionsRequestIdRef = React.useRef(0);
  const subscribedAccountsRef = React.useRef<PostSubscribedAccountItem[]>([]);
  const loadingSubscriptionsRef = React.useRef(false);
  const loadingMoreSubscriptionsRef = React.useRef(false);
  const pushSubscriptionRef = React.useRef<PushSubscriptionItem | null>(null);
  const togglingPushRef = React.useRef(false);
  const browserPushPermissionRef = React.useRef<BrowserPushPermission>(
    browserPushPermission,
  );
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

  const pushAlertsControllerRef = React.useRef<ReturnType<
    typeof createPushAlertsController
  > | null>(null);

  if (!pushAlertsControllerRef.current) {
    pushAlertsControllerRef.current = createPushAlertsController({
      initialAlerts: DEFAULT_PUSH_ALERTS,
      canEnqueue: () =>
        Boolean(pushSubscriptionRef.current) && !togglingPushRef.current,
      saveAlert: async (patch) => {
        const currentSubscription = pushSubscriptionRef.current;
        if (!currentSubscription) {
          throw new Error('当前设备尚未开启浏览器离线推送');
        }
        const res = await api.updatePushSubscriptionAlerts({
          endpoint: currentSubscription.endpoint,
          alerts: patch,
        });
        return res.subscription.alerts;
      },
      onCommitted: (alerts) => {
        if (!isMountedRef.current) return;
        setPushSubscription((prev) => {
          if (!prev) return prev;
          const updated = { ...prev, alerts };
          pushSubscriptionRef.current = updated;
          return updated;
        });
      },
      onStateChange: (state) => {
        if (!isMountedRef.current) return;
        setPushAlerts(state.alerts);
        setSavingPushAlertKeys(state.savingKeys);
      },
      onError: (err) => {
        if (!isMountedRef.current) return;
        const message =
          err instanceof ApiError
            ? err.message
            : '保存离线推送告警开关失败，请稍后重试';
        setPushStatusError(message);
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

  const loadSubscribedAccounts = React.useCallback(
    async (mode: 'reset' | 'more' = 'reset') => {
      if (mode === 'more') {
        if (
          loadingSubscriptionsRef.current ||
          loadingMoreSubscriptionsRef.current
        ) {
          return;
        }
        const requestId = ++subscriptionsRequestIdRef.current;
        const offset = subscribedAccountsRef.current.length;
        loadingMoreSubscriptionsRef.current = true;
        setLoadingMoreSubscriptions(true);
        setLoadMoreSubscriptionsError(null);
        try {
          const res = await api.listPostSubscriptions(
            POST_SUBSCRIPTIONS_PAGE_SIZE,
            offset,
          );
          if (
            !isMountedRef.current ||
            requestId !== subscriptionsRequestIdRef.current
          ) {
            return;
          }
          const merged = mergeSubscribedAccountsPage(
            subscribedAccountsRef.current,
            res.accounts,
            res.total,
          );
          subscribedAccountsRef.current = merged.accounts;
          setSubscribedAccounts(merged.accounts);
          setSubscribedTotal(merged.total);
          setSubscriptionsExhausted(merged.exhausted);
        } catch (err) {
          if (
            !isMountedRef.current ||
            requestId !== subscriptionsRequestIdRef.current
          ) {
            return;
          }
          setLoadMoreSubscriptionsError(
            err instanceof ApiError
              ? err.message
              : '加载更多已订阅账号失败，请稍后重试',
          );
        } finally {
          if (requestId === subscriptionsRequestIdRef.current) {
            loadingMoreSubscriptionsRef.current = false;
            if (isMountedRef.current) {
              setLoadingMoreSubscriptions(false);
            }
          }
        }
        return;
      }

      const requestId = ++subscriptionsRequestIdRef.current;
      loadingSubscriptionsRef.current = true;
      loadingMoreSubscriptionsRef.current = false;
      setLoadingSubscriptions(true);
      setLoadingMoreSubscriptions(false);
      setSubscriptionsError(null);
      setLoadMoreSubscriptionsError(null);
      try {
        const res = await api.listPostSubscriptions(
          POST_SUBSCRIPTIONS_PAGE_SIZE,
          0,
        );
        if (
          !isMountedRef.current ||
          requestId !== subscriptionsRequestIdRef.current
        ) {
          return;
        }
        const merged = mergeSubscribedAccountsPage([], res.accounts, res.total);
        subscribedAccountsRef.current = merged.accounts;
        setSubscribedAccounts(merged.accounts);
        setSubscribedTotal(merged.total);
        setSubscriptionsExhausted(merged.exhausted);
      } catch (err) {
        if (
          !isMountedRef.current ||
          requestId !== subscriptionsRequestIdRef.current
        ) {
          return;
        }
        setSubscriptionsError(
          err instanceof ApiError
            ? err.message
            : '加载已订阅账号列表失败，请稍后重试',
        );
      } finally {
        if (requestId === subscriptionsRequestIdRef.current) {
          loadingSubscriptionsRef.current = false;
          if (isMountedRef.current) {
            setLoadingSubscriptions(false);
          }
        }
      }
    },
    [],
  );

  const loadPushStatus = React.useCallback(async () => {
    const requestId = ++pushRequestIdRef.current;
    const supported = isWebPushBrowserSupported();
    const permission = getBrowserNotificationPermission();
    setBrowserPushSupported(supported);
    browserPushPermissionRef.current = permission;
    setBrowserPushPermission(permission);
    setPushLoadStatus('loading');
    setPushStatusError(null);
    try {
      const existingBrowserSub = supported
        ? await getExistingPushSubscription().catch(() => null)
        : null;
      const res = await api.getPushSubscription(
        existingBrowserSub?.endpoint ?? undefined,
      );
      if (!isMountedRef.current || requestId !== pushRequestIdRef.current) {
        return;
      }
      setPushServerSupported(res.supported);
      setPushVapidPublicKey(res.vapidPublicKey);
      pushSubscriptionRef.current = res.subscription;
      setPushSubscription(res.subscription);
      pushAlertsControllerRef.current?.reset(
        res.subscription?.alerts
          ? { ...res.subscription.alerts }
          : { ...res.defaultAlerts },
      );
      setPushLoadStatus('ready');
    } catch (err) {
      if (!isMountedRef.current || requestId !== pushRequestIdRef.current) {
        return;
      }
      setPushLoadStatus('load_error');
      setPushStatusError(
        err instanceof ApiError
          ? err.message
          : '加载浏览器离线推送状态失败，请稍后重试',
      );
    }
  }, []);

  const syncBrowserPushPermission = React.useCallback(
    (nextPermission?: BrowserPushPermission) => {
      if (!isMountedRef.current) return;
      const supported = isWebPushBrowserSupported();
      const resolved = nextPermission ?? getBrowserNotificationPermission();
      const previous = browserPushPermissionRef.current;
      setBrowserPushSupported(supported);
      browserPushPermissionRef.current = resolved;
      setBrowserPushPermission(resolved);

      if (
        previous === 'denied' &&
        (resolved === 'granted' || resolved === 'default')
      ) {
        setPushStatusError(null);
        if (resolved === 'granted') {
          void loadPushStatus();
        }
      }
    },
    [loadPushStatus],
  );

  const handleRecheckPushPermission = React.useCallback(() => {
    const resolved = getBrowserNotificationPermission();
    const wasDenied = browserPushPermissionRef.current === 'denied';
    syncBrowserPushPermission(resolved);
    if (!wasDenied && resolved === 'granted') {
      void loadPushStatus();
    }
  }, [loadPushStatus, syncBrowserPushPermission]);

  React.useEffect(() => {
    if (active) {
      void loadPreferences();
      void loadPushStatus();
      void loadSubscribedAccounts('reset');
    } else {
      loadRequestIdRef.current += 1;
      pushRequestIdRef.current += 1;
      subscriptionsRequestIdRef.current += 1;
      loadingSubscriptionsRef.current = false;
      loadingMoreSubscriptionsRef.current = false;
      pushSubscriptionRef.current = null;
      togglingPushRef.current = false;
      setSaveError(null);
      setPushStatusError(null);
      setPushLoadStatus('idle');
      setPushServerSupported(null);
      setTogglingPush(false);
      pushAlertsControllerRef.current?.reset(DEFAULT_PUSH_ALERTS);
    }
  }, [active, loadPreferences, loadPushStatus, loadSubscribedAccounts]);

  React.useEffect(() => {
    if (!active) return;
    return subscribeBrowserNotificationPermissionChange((nextPermission) => {
      syncBrowserPushPermission(nextPermission);
    });
  }, [active, syncBrowserPushPermission]);

  const handleToggleBrowserPush = async () => {
    if (
      togglingPush ||
      pushLoadStatus !== 'ready' ||
      !browserPushSupported ||
      pushServerSupported !== true
    ) {
      return;
    }
    setPushStatusError(null);
    togglingPushRef.current = true;
    setTogglingPush(true);
    try {
      if (pushSubscription) {
        pushAlertsControllerRef.current?.reset();
        await unsubscribeBrowserPushAndSync((endpoint) =>
          api.deletePushSubscription(endpoint),
        );
        // Ensure server record is removed even if browser already dropped the subscription
        await api
          .deletePushSubscription(pushSubscription.endpoint)
          .catch(() => undefined);
        if (!isMountedRef.current) return;
        pushSubscriptionRef.current = null;
        setPushSubscription(null);
        pushAlertsControllerRef.current?.reset();
        const latestPermission = getBrowserNotificationPermission();
        browserPushPermissionRef.current = latestPermission;
        setBrowserPushPermission(latestPermission);
        onToastRef.current?.('已关闭当前设备的浏览器离线推送', 'info');
      } else {
        if (!pushVapidPublicKey) {
          throw new Error('服务端尚未配置浏览器推送密钥');
        }
        const browserSub = await subscribeBrowserPush(pushVapidPublicKey);
        const res = await api.savePushSubscription({
          endpoint: browserSub.endpoint,
          keys: browserSub.keys,
          alerts: pushAlerts,
        });
        if (!isMountedRef.current) return;
        pushSubscriptionRef.current = res.subscription;
        setPushSubscription(res.subscription);
        pushAlertsControllerRef.current?.reset(res.subscription.alerts);
        const latestPermission = getBrowserNotificationPermission();
        browserPushPermissionRef.current = latestPermission;
        setBrowserPushPermission(latestPermission);
        onToastRef.current?.('已开启浏览器离线推送', 'success');
      }
    } catch (err) {
      if (!isMountedRef.current) return;
      const latestPermission = getBrowserNotificationPermission();
      browserPushPermissionRef.current = latestPermission;
      setBrowserPushPermission(latestPermission);
      const message =
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : '更新浏览器离线推送失败，请稍后重试';
      setPushStatusError(message);
      onToastRef.current?.(message, 'error');
    } finally {
      togglingPushRef.current = false;
      if (isMountedRef.current) {
        setTogglingPush(false);
      }
    }
  };

  const handleTogglePushAlert = (key: PushAlertKey) => {
    if (!pushSubscription || savingPushAlertKeys[key] || togglingPush) {
      return;
    }
    setPushStatusError(null);
    pushAlertsControllerRef.current?.toggle(key);
  };

  const handleUnsubscribeAccount = async (
    account: PostSubscribedAccountItem,
  ) => {
    if (unsubscribingUserId) return;
    setUnsubscribingUserId(account.id);
    try {
      await api.updatePostSubscription(account.id, false);
      if (!isMountedRef.current) return;
      const next = removeSubscribedAccount(
        subscribedAccountsRef.current,
        subscribedTotal,
        account.id,
      );
      subscribedAccountsRef.current = next.accounts;
      setSubscribedAccounts(next.accounts);
      setSubscribedTotal(next.total);
      if (next.accounts.length >= next.total) {
        setSubscriptionsExhausted(true);
      }
      onToastRef.current?.(`已取消订阅 ${account.nickname} 的发帖提醒`, 'info');
    } catch (err) {
      if (!isMountedRef.current) return;
      const message =
        err instanceof ApiError ? err.message : '取消订阅失败，请稍后重试';
      onToastRef.current?.(message, 'error');
    } finally {
      if (isMountedRef.current) {
        setUnsubscribingUserId(null);
      }
    }
  };

  const handleTogglePreference = (key: BooleanNotificationPreferenceKey) => {
    if (loadingPreferences || savingKeys[key]) return;
    setSaveError(null);
    controllerRef.current?.toggle(key);
  };

  const handleSelectPolicy = (
    key: PolicyNotificationPreferenceKey,
    action: NotificationFilterAction,
  ) => {
    if (loadingPreferences || savingKeys[key]) return;
    if (preferences[key] === action) return;
    setSaveError(null);
    controllerRef.current?.setValue(key, action);
  };

  const hasSavingKeys =
    Object.values(savingKeys).some(Boolean) ||
    Object.values(savingPushAlertKeys).some(Boolean);
  const isPushLoading =
    pushLoadStatus === 'idle' || pushLoadStatus === 'loading';
  const isPushLoadError = pushLoadStatus === 'load_error';
  const isPushServerUnavailable =
    pushLoadStatus === 'ready' && pushServerSupported === false;
  const isPushServerReady =
    pushLoadStatus === 'ready' && pushServerSupported === true;
  const displaySubscribedTotal = Math.max(
    subscribedTotal,
    subscribedAccounts.length,
  );
  const hasMoreSubscriptions =
    !subscriptionsExhausted &&
    subscribedAccounts.length < displaySubscribedTotal;

  return (
    <>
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

          <div className="space-y-1.5" data-testid="web-push-settings-section">
            <div className="flex items-center justify-between px-1">
              <p className="text-xs font-semibold text-ink-muted">
                浏览器离线推送
              </p>
              <span className="text-[11px] text-ink-muted">
                关闭标签页后仍可接收提醒
              </span>
            </div>
            <div className="rounded-2xl border border-line-subtle bg-surface">
              {isPushLoading ? (
                <div className="flex items-center justify-center py-6">
                  <Loader2 className="h-4 w-4 animate-spin text-accent-text" />
                </div>
              ) : isPushLoadError ? (
                <div className="space-y-2.5 p-3">
                  <Banner
                    variant="danger"
                    data-testid="web-push-error-banner"
                    className="rounded-xl px-3 py-2 text-xs"
                  >
                    {pushStatusError ??
                      '加载浏览器离线推送状态失败，请稍后重试'}
                  </Banner>
                  <div className="flex justify-end">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      data-testid="web-push-retry-btn"
                      onClick={() => void loadPushStatus()}
                      className="h-8 rounded-full px-3 text-xs"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      重新加载
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="divide-y divide-line-subtle">
                  <div className="space-y-2.5 px-3.5 py-3">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-surface-muted text-ink-secondary">
                          <BellRing className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-ink-primary">
                            开启此设备的浏览器离线推送
                          </p>
                          <p className="text-xs text-ink-muted">
                            {isPushServerUnavailable
                              ? '服务端暂未配置浏览器推送服务'
                              : !browserPushSupported
                                ? '当前浏览器不支持 Web Push 离线推送'
                                : browserPushPermission === 'denied'
                                  ? '浏览器已禁止此站点的通知权限'
                                  : pushSubscription
                                    ? '已开启，将按下方分类型开关发送离线加密提醒'
                                    : '授权后可在关闭网页时接收私信、@提及与新帖提醒'}
                          </p>
                        </div>
                      </div>
                      <PreferenceSwitch
                        checked={Boolean(pushSubscription)}
                        disabled={
                          togglingPush ||
                          !browserPushSupported ||
                          !isPushServerReady ||
                          (!pushSubscription &&
                            browserPushPermission === 'denied')
                        }
                        saving={togglingPush}
                        label="浏览器离线推送总开关"
                        testId="web-push-master-switch"
                        onToggle={() => void handleToggleBrowserPush()}
                      />
                    </div>

                    {pushStatusError && (
                      <Banner
                        variant="danger"
                        data-testid="web-push-error-banner"
                        onDismiss={() => setPushStatusError(null)}
                        className="rounded-xl px-3 py-2 text-xs"
                      >
                        {pushStatusError}
                      </Banner>
                    )}

                    {isPushServerUnavailable && (
                      <div
                        data-testid="web-push-server-unavailable"
                        className="rounded-xl bg-surface-subtle px-3 py-2 text-xs leading-relaxed text-ink-muted"
                      >
                        当前环境尚未启用服务端 Web Push
                        配置，站内实时通知与私信功能不受影响。
                      </div>
                    )}

                    {isPushServerReady && !browserPushSupported && (
                      <div
                        data-testid="web-push-browser-unsupported"
                        className="rounded-xl bg-surface-subtle px-3 py-2 text-xs leading-relaxed text-ink-muted"
                      >
                        当前浏览器不支持 Service Worker 或 Push API，请使用新版
                        Chrome、Edge、Firefox 或已添加到主屏幕的 Safari。
                      </div>
                    )}

                    {isPushServerReady &&
                      browserPushSupported &&
                      browserPushPermission === 'denied' && (
                        <div
                          data-testid="web-push-permission-denied"
                          className="space-y-2 rounded-xl border border-amber-500/20 bg-amber-500/5 px-3 py-2 text-xs leading-relaxed text-ink-secondary"
                        >
                          <p>
                            通知权限已被浏览器拦截。请点击地址栏左侧的站点信息图标，将“通知”权限修改为“允许”，然后重新开启开关。
                          </p>
                          <div className="flex justify-end">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              data-testid="web-push-recheck-permission-btn"
                              onClick={handleRecheckPushPermission}
                              className="h-7 rounded-full px-3 text-xs"
                            >
                              <RefreshCw className="h-3 w-3" />
                              重新检测权限
                            </Button>
                          </div>
                        </div>
                      )}
                  </div>

                  {pushSubscription && (
                    <div
                      data-testid="web-push-alerts-list"
                      className="divide-y divide-line-subtle"
                    >
                      {WEB_PUSH_ALERT_ITEMS.map((item) => {
                        const Icon = item.icon;
                        const isSavingAlert = Boolean(
                          savingPushAlertKeys[item.key],
                        );
                        return (
                          <div
                            key={item.key}
                            data-testid={`web-push-alert-row-${item.key}`}
                            className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-surface-muted text-ink-secondary">
                                <Icon className="h-3.5 w-3.5" />
                              </div>
                              <div className="min-w-0">
                                <p className="text-sm font-medium text-ink-primary">
                                  {item.label}
                                </p>
                                <p className="truncate text-xs text-ink-muted">
                                  {item.description}
                                </p>
                              </div>
                            </div>
                            <PreferenceSwitch
                              checked={pushAlerts[item.key]}
                              disabled={isSavingAlert || togglingPush}
                              saving={isSavingAlert}
                              label={`离线推送：${item.label}`}
                              testId={`web-push-alert-switch-${item.key}`}
                              onToggle={() => handleTogglePushAlert(item.key)}
                            />
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between px-1">
              <p className="text-xs font-semibold text-ink-muted">
                来源分级策略
              </p>
              <span className="text-[11px] text-ink-muted">
                最严优先：丢弃 &gt; 过滤 &gt; 接收
              </span>
            </div>
            <div className="divide-y divide-line-subtle rounded-2xl border border-line-subtle bg-surface">
              {SOURCE_POLICY_ITEMS.map((item) => {
                const Icon = item.icon;
                const currentAction = preferences[item.key];
                const isSavingItem = Boolean(savingKeys[item.key]);
                return (
                  <div
                    key={item.key}
                    data-testid={`pref-policy-row-${item.key}`}
                    className="space-y-2.5 px-3.5 py-3"
                  >
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex min-w-0 items-start gap-2.5">
                        <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-surface-muted text-ink-secondary">
                          <Icon className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-ink-primary">
                            {item.label}
                          </p>
                          <p className="mt-0.5 text-xs leading-relaxed text-ink-muted">
                            {item.description}
                          </p>
                        </div>
                      </div>
                      {isSavingItem && (
                        <Loader2
                          aria-hidden="true"
                          className="mt-1 h-3.5 w-3.5 shrink-0 animate-spin text-ink-muted"
                        />
                      )}
                    </div>
                    <fieldset
                      aria-label={`${item.label}处理策略`}
                      aria-busy={isSavingItem || undefined}
                      data-testid={`pref-policy-group-${item.key}`}
                      data-saving={isSavingItem ? 'true' : undefined}
                      className="m-0 grid grid-cols-3 gap-1 rounded-xl border border-line-subtle bg-surface-subtle p-1"
                    >
                      {POLICY_ACTION_OPTIONS.map((option) => {
                        const selected = currentAction === option.value;
                        return (
                          <button
                            key={option.value}
                            type="button"
                            aria-pressed={selected}
                            disabled={isSavingItem}
                            data-testid={`pref-policy-${item.key}-${option.value}`}
                            onClick={() =>
                              handleSelectPolicy(item.key, option.value)
                            }
                            className={cn(
                              'rounded-lg px-2 py-1.5 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-50',
                              selected
                                ? option.value === 'drop'
                                  ? 'bg-danger text-white shadow-sm'
                                  : option.value === 'filter'
                                    ? 'bg-surface text-ink-primary shadow-sm ring-1 ring-line-strong'
                                    : 'bg-accent text-accent-foreground shadow-sm'
                                : 'text-ink-secondary hover:bg-surface/70 hover:text-ink-primary',
                            )}
                          >
                            {option.label}
                          </button>
                        );
                      })}
                    </fieldset>
                  </div>
                );
              })}
            </div>
            <p className="flex items-start gap-1.5 px-1 text-[11px] leading-relaxed text-ink-muted">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent-text" />
              <span>
                移入“已过滤”的通知不会增加主未读红点，可在通知中心“已过滤”页签随时放行或忽略；私密账号的关注申请不受此策略限制。
              </span>
            </p>
          </div>

          <div className="space-y-1">
            <p className="px-1 text-xs font-semibold text-ink-muted">
              通知类型
            </p>
            <div className="divide-y divide-line-subtle rounded-2xl border border-line-subtle bg-surface">
              {PREFERENCE_TYPE_ITEMS.map((item) => {
                const Icon = item.icon;
                const isSavingItem = Boolean(savingKeys[item.key]);
                return (
                  <div
                    key={item.key}
                    data-testid={`pref-row-${item.key}`}
                    className="flex items-center justify-between gap-3 px-3.5 py-3"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-surface-muted text-ink-secondary">
                        <Icon className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-ink-primary">
                          {item.label}
                        </p>
                        <p className="truncate text-xs text-ink-muted">
                          {item.description}
                        </p>
                      </div>
                    </div>
                    <PreferenceSwitch
                      checked={preferences[item.key]}
                      disabled={isSavingItem}
                      saving={isSavingItem}
                      label={item.label}
                      testId={`pref-switch-${item.key}`}
                      onToggle={() => handleTogglePreference(item.key)}
                    />
                  </div>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between px-1">
              <p
                data-testid="post-subscriptions-heading"
                className="text-xs font-semibold text-ink-muted"
              >
                已开启发帖订阅的账号（{displaySubscribedTotal}）
              </p>
              <button
                type="button"
                data-testid="post-subscriptions-refresh-btn"
                disabled={loadingSubscriptions || loadingMoreSubscriptions}
                onClick={() => void loadSubscribedAccounts('reset')}
                className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium text-ink-secondary transition hover:bg-surface-muted hover:text-ink-primary disabled:opacity-50"
              >
                <RefreshCw
                  className={cn(
                    'h-3 w-3',
                    loadingSubscriptions && 'animate-spin',
                  )}
                />
                刷新
              </button>
            </div>
            <div className="rounded-2xl border border-line-subtle bg-surface">
              {loadingSubscriptions ? (
                <div className="flex items-center justify-center py-6">
                  <Loader2 className="h-4 w-4 animate-spin text-accent-text" />
                </div>
              ) : subscriptionsError ? (
                <div className="space-y-2.5 p-3">
                  <Banner variant="danger">{subscriptionsError}</Banner>
                  <div className="flex justify-end">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      data-testid="post-subscriptions-retry-btn"
                      onClick={() => void loadSubscribedAccounts('reset')}
                      className="h-8 rounded-full px-3 text-xs"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      重新加载
                    </Button>
                  </div>
                </div>
              ) : subscribedAccounts.length === 0 && !hasMoreSubscriptions ? (
                <div
                  data-testid="post-subscriptions-empty"
                  className="px-4 py-5 text-center text-xs text-ink-muted"
                >
                  暂未开启任何账号的发帖提醒，可在已关注账号的个人主页点击铃铛订阅。
                </div>
              ) : (
                <>
                  {subscribedAccounts.length > 0 && (
                    <ul
                      data-testid="post-subscriptions-list"
                      className="divide-y divide-line-subtle"
                    >
                      {subscribedAccounts.map((account) => {
                        const isUnsubscribing =
                          unsubscribingUserId === account.id;
                        return (
                          <li
                            key={account.id}
                            data-testid={`post-subscription-item-${account.id}`}
                            className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                          >
                            <button
                              type="button"
                              data-testid={`post-subscription-open-user-${account.id}`}
                              onClick={() => onOpenUser?.(account.id)}
                              disabled={!onOpenUser}
                              className="flex min-w-0 flex-1 items-center gap-2.5 text-left disabled:cursor-default"
                            >
                              <AvatarBadge
                                nickname={account.nickname}
                                seed={account.avatarSeed}
                                avatarUrl={account.avatarUrl}
                                size="sm"
                              />
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="truncate text-sm font-medium text-ink-primary">
                                    {account.nickname}
                                  </span>
                                  {account.isOfficial && (
                                    <OfficialBadge
                                      label={account.officialBadge}
                                    />
                                  )}
                                  {account.isSubscriptionDisabled && (
                                    <span className="shrink-0 rounded-full bg-surface-muted px-2 py-0.5 text-[10px] font-medium text-ink-muted">
                                      作者已关闭订阅
                                    </span>
                                  )}
                                </div>
                                {account.bio && (
                                  <p className="truncate text-xs text-ink-muted">
                                    {account.bio}
                                  </p>
                                )}
                              </div>
                            </button>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              data-testid={`post-subscription-unsubscribe-${account.id}`}
                              disabled={Boolean(unsubscribingUserId)}
                              onClick={() =>
                                void handleUnsubscribeAccount(account)
                              }
                              className="h-8 shrink-0 rounded-full px-3 text-xs"
                            >
                              {isUnsubscribing ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <BellOff className="h-3.5 w-3.5" />
                              )}
                              取消订阅
                            </Button>
                          </li>
                        );
                      })}
                    </ul>
                  )}

                  {(hasMoreSubscriptions ||
                    loadMoreSubscriptionsError ||
                    subscribedAccounts.length >
                      POST_SUBSCRIPTIONS_PAGE_SIZE) && (
                    <div className="border-t border-line-subtle px-3.5 py-2.5">
                      {loadMoreSubscriptionsError ? (
                        <div className="space-y-2">
                          <Banner
                            variant="danger"
                            data-testid="post-subscriptions-load-more-error"
                            className="rounded-xl px-3 py-2 text-xs"
                          >
                            {loadMoreSubscriptionsError}
                          </Banner>
                          <div className="flex items-center justify-between gap-2">
                            <span
                              data-testid="post-subscriptions-progress"
                              className="text-[11px] tabular-nums text-ink-muted"
                            >
                              已加载 {subscribedAccounts.length} /{' '}
                              {displaySubscribedTotal}
                            </span>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              data-testid="post-subscriptions-load-more-retry-btn"
                              disabled={
                                loadingMoreSubscriptions ||
                                Boolean(unsubscribingUserId)
                              }
                              onClick={() =>
                                void loadSubscribedAccounts('more')
                              }
                              className="h-8 rounded-full px-3 text-xs"
                            >
                              {loadingMoreSubscriptions ? (
                                <>
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  加载中...
                                </>
                              ) : (
                                <>
                                  <RefreshCw className="h-3.5 w-3.5" />
                                  重试加载
                                </>
                              )}
                            </Button>
                          </div>
                        </div>
                      ) : hasMoreSubscriptions ? (
                        <div className="flex items-center justify-between gap-2">
                          <span
                            data-testid="post-subscriptions-progress"
                            className="text-[11px] tabular-nums text-ink-muted"
                          >
                            已加载 {subscribedAccounts.length} /{' '}
                            {displaySubscribedTotal}
                          </span>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            data-testid="post-subscriptions-load-more-btn"
                            disabled={
                              loadingMoreSubscriptions ||
                              Boolean(unsubscribingUserId)
                            }
                            onClick={() => void loadSubscribedAccounts('more')}
                            className="h-8 rounded-full px-3.5 text-xs"
                          >
                            {loadingMoreSubscriptions ? (
                              <>
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                加载中...
                              </>
                            ) : (
                              '加载更多'
                            )}
                          </Button>
                        </div>
                      ) : (
                        <p
                          data-testid="post-subscriptions-all-loaded"
                          className="text-center text-[11px] tabular-nums text-ink-muted"
                        >
                          已显示全部 {subscribedAccounts.length} 个已订阅账号
                        </p>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between pt-1 text-xs text-ink-muted">
            <span>
              {hasSavingKeys ? '正在保存设置...' : '修改将自动保存并即时生效'}
            </span>
            {onClose && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onClose}
                className="h-8 rounded-full px-4 text-xs"
              >
                完成
              </Button>
            )}
          </div>
        </div>
      )}
    </>
  );
}

export function NotificationPreferencesDialog({
  open,
  onOpenChange,
  onOpenUser,
  onToast,
}: NotificationPreferencesDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <SettingsDialogContent
        data-testid="notification-preferences-dialog"
        className="sm:max-w-lg"
      >
        <DialogHeader className="shrink-0 pr-8">
          <DialogTitle>通知设置</DialogTitle>
          <DialogDescription>
            按来源维度与通知类型管理互动提醒，可选择正常接收、移入已过滤隔离箱或直接丢弃。
          </DialogDescription>
        </DialogHeader>

        <SettingsDialogBody className="mt-4">
          <NotificationPreferencesPanel
            active={open}
            onClose={() => onOpenChange(false)}
            onOpenUser={onOpenUser}
            onToast={onToast}
          />
        </SettingsDialogBody>
      </SettingsDialogContent>
    </Dialog>
  );
}
