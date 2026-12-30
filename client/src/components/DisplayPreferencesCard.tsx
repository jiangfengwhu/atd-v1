import type { MediaDisplayMode } from '@shared/display-preferences';
import {
  AlertTriangle,
  Eye,
  EyeOff,
  Repeat2,
  ShieldAlert,
  UserMinus,
} from 'lucide-react';
import {
  PreferenceCardShell,
  PreferenceOptionCardGroup,
  type PreferenceOptionCardItem,
  PreferenceSwitchRow,
} from '@/components/PreferenceCardPrimitives';
import { useOptimisticPreferences } from '@/hooks/useOptimisticPreferences';
import type { UserProfile } from '@/lib/api';
import {
  type DisplayPreferences,
  setCachedDisplayPreferences,
  useDisplayPreferences,
} from '@/lib/displayPreferences';
import { updateDisplayPreferences } from '@/lib/userApi';

export interface DisplayPreferencesCardProps {
  user: UserProfile | null;
  onDisplayPreferencesUpdated?: (prefs: DisplayPreferences) => void;
  onNotify?: (message: string, tone?: 'info' | 'success' | 'error') => void;
}

const MEDIA_DISPLAY_OPTIONS: ReadonlyArray<
  PreferenceOptionCardItem<MediaDisplayMode>
> = [
  {
    value: 'hide_sensitive',
    label: '隐藏敏感媒体（默认）',
    description: '仅对作者标记为敏感的配图进行模糊遮罩，点击后可单条查看。',
    icon: ShieldAlert,
  },
  {
    value: 'show_all',
    label: '始终显示全部媒体',
    description: '直接展示全部动态配图，不再对敏感媒体施加默认模糊遮罩。',
    icon: Eye,
  },
  {
    value: 'hide_all',
    label: '始终隐藏全部媒体',
    description: '默认模糊所有动态与引用配图，适合公共场所或专注阅读场景。',
    icon: EyeOff,
  },
];

const MEDIA_DISPLAY_TOAST_LABELS: Record<MediaDisplayMode, string> = {
  hide_sensitive: '隐藏敏感媒体',
  show_all: '始终显示全部媒体',
  hide_all: '始终隐藏全部媒体',
};

export function DisplayPreferencesCard({
  user,
  onDisplayPreferencesUpdated,
  onNotify,
}: DisplayPreferencesCardProps) {
  const syncedPrefs = useDisplayPreferences(user);
  const { prefs, saving, error, commitUpdate } =
    useOptimisticPreferences<DisplayPreferences>({
      syncedPrefs,
      save: async (payload) => {
        const res = await updateDisplayPreferences(payload);
        return {
          alwaysExpandCw: res.alwaysExpandCw,
          mediaDisplayMode: res.mediaDisplayMode,
          confirmBeforeUnfollow: res.confirmBeforeUnfollow,
          confirmBeforeRepost: res.confirmBeforeRepost,
        };
      },
      syncCache: (nextPrefs) => {
        if (user) {
          setCachedDisplayPreferences(nextPrefs, user.id);
        }
      },
      onUpdated: onDisplayPreferencesUpdated,
      onNotify,
      fallbackErrorMessage: '更新内容展示偏好失败，请稍后重试',
    });

  if (!user) return null;

  return (
    <PreferenceCardShell
      title="内容与媒体展示偏好"
      testId="display-preferences-card"
      error={error}
    >
      <PreferenceOptionCardGroup
        title="敏感媒体展示策略"
        description="设置将云端同步并在信息流、帖子详情、引用卡片与个人主页媒体墙统一生效。"
        ariaLabel="敏感媒体展示策略"
        groupTestId="media-display-mode-group"
        testIdPrefix="media-display-mode"
        options={MEDIA_DISPLAY_OPTIONS}
        value={prefs.mediaDisplayMode}
        disabled={saving}
        onChange={(nextMode) => {
          void commitUpdate(
            { mediaDisplayMode: nextMode },
            (next) =>
              `敏感媒体展示策略已切换为「${MEDIA_DISPLAY_TOAST_LABELS[next.mediaDisplayMode]}」`,
          );
        }}
      />

      <PreferenceSwitchRow
        icon={AlertTriangle}
        iconTone="warning"
        title="始终展开内容警告（CW）"
        description="开启后，带内容警告的动态、串联与引用卡片默认展开正文，仍可手动收起单条动态；屏蔽词折叠不受此开关影响。"
        checked={prefs.alwaysExpandCw}
        disabled={saving}
        saving={saving}
        ariaLabel="始终展开内容警告"
        testId="always-expand-cw-switch"
        withTopDivider
        onCheckedChange={() => {
          void commitUpdate(
            { alwaysExpandCw: !prefs.alwaysExpandCw },
            (next) =>
              next.alwaysExpandCw
                ? '已开启「始终展开内容警告」'
                : '已关闭「始终展开内容警告」',
          );
        }}
      />

      <PreferenceSwitchRow
        icon={UserMinus}
        iconTone="warning"
        title="取消关注前弹窗确认"
        description="开启后，点击已关注用户的「取消关注」按钮前会弹出确认对话框，避免误触清空推荐、隐藏转发或发帖订阅等偏好；关闭则恢复立即取消关注。"
        checked={prefs.confirmBeforeUnfollow}
        disabled={saving}
        saving={saving}
        ariaLabel="取消关注前弹窗确认"
        testId="confirm-before-unfollow-switch"
        withTopDivider
        onCheckedChange={() => {
          void commitUpdate(
            { confirmBeforeUnfollow: !prefs.confirmBeforeUnfollow },
            (next) =>
              next.confirmBeforeUnfollow
                ? '已开启「取消关注前弹窗确认」'
                : '已关闭「取消关注前弹窗确认」',
          );
        }}
      />

      <PreferenceSwitchRow
        icon={Repeat2}
        iconTone="accent"
        title="转发动态前弹窗确认"
        description="开启后，点击「一键转发」前会弹出确认对话框，避免误触扩散；取消转发与会进入编辑器的引用转发不受影响，关闭则恢复立即转发。"
        checked={prefs.confirmBeforeRepost}
        disabled={saving}
        saving={saving}
        ariaLabel="转发动态前弹窗确认"
        testId="confirm-before-repost-switch"
        withTopDivider
        onCheckedChange={() => {
          void commitUpdate(
            { confirmBeforeRepost: !prefs.confirmBeforeRepost },
            (next) =>
              next.confirmBeforeRepost
                ? '已开启「转发动态前弹窗确认」'
                : '已关闭「转发动态前弹窗确认」',
          );
        }}
      />
    </PreferenceCardShell>
  );
}
