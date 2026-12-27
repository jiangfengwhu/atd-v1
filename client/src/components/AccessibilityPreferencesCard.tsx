import type { ReduceMotionPreference } from '@shared/accessibility-preferences';
import { Eye, Film, Monitor, Sparkles, ZapOff } from 'lucide-react';
import {
  PreferenceCardShell,
  PreferenceOptionCardGroup,
  type PreferenceOptionCardItem,
  PreferenceSwitchRow,
} from '@/components/PreferenceCardPrimitives';
import { useOptimisticPreferences } from '@/hooks/useOptimisticPreferences';
import {
  type AccessibilityPreferences,
  setCachedAccessibilityPreferences,
  useAccessibilityPreferences,
} from '@/lib/accessibilityPreferences';
import type { UserProfile } from '@/lib/api';
import { updateAccessibilityPreferences } from '@/lib/userApi';

export interface AccessibilityPreferencesCardProps {
  user: UserProfile | null;
  onAccessibilityUpdated?: (prefs: AccessibilityPreferences) => void;
  onNotify?: (message: string, tone?: 'info' | 'success' | 'error') => void;
}

const REDUCE_MOTION_OPTIONS: ReadonlyArray<
  PreferenceOptionCardItem<ReduceMotionPreference>
> = [
  {
    value: 'system',
    label: '跟随系统（默认）',
    description: '自动同步操作系统的「减弱动态效果」无障碍设置。',
    icon: Monitor,
  },
  {
    value: 'on',
    label: '开启',
    description: '始终减弱全站过渡动画、浮动动效与平滑滚动，并默认暂停 GIF。',
    icon: ZapOff,
  },
  {
    value: 'off',
    label: '关闭',
    description: '保留标准界面过渡与动效，即使系统开启减弱动态也不受限制。',
    icon: Sparkles,
  },
];

const REDUCE_MOTION_TOAST_LABELS: Record<ReduceMotionPreference, string> = {
  system: '跟随系统',
  on: '开启',
  off: '关闭',
};

export function AccessibilityPreferencesCard({
  user,
  onAccessibilityUpdated,
  onNotify,
}: AccessibilityPreferencesCardProps) {
  const syncedPrefs = useAccessibilityPreferences(user);
  const { prefs, saving, error, commitUpdate } =
    useOptimisticPreferences<AccessibilityPreferences>({
      syncedPrefs,
      save: async (payload) => {
        const res = await updateAccessibilityPreferences(payload);
        return {
          requireAltText: res.requireAltText,
          autoplayGifs: res.autoplayGifs,
          reduceMotion: res.reduceMotion,
        };
      },
      syncCache: (nextPrefs) => {
        if (user) {
          setCachedAccessibilityPreferences(nextPrefs, user.id);
        }
      },
      onUpdated: onAccessibilityUpdated,
      onNotify,
      fallbackErrorMessage: '更新无障碍偏好失败，请稍后重试',
    });

  if (!user) return null;

  return (
    <PreferenceCardShell
      title="无障碍与动效偏好"
      testId="accessibility-preferences-card"
      error={error}
    >
      <PreferenceSwitchRow
        icon={Eye}
        iconTone="accent"
        title="发布前强制填写图片 Alt 文本"
        description="开启后，发布动态、串联多帖、定时发布或编辑配图前需为每张图片填写描述文本，帮助屏幕阅读器用户理解图片内容"
        checked={prefs.requireAltText}
        disabled={saving}
        saving={saving}
        ariaLabel="发布前强制填写图片 Alt 文本"
        testId="require-alt-text-switch"
        onCheckedChange={() => {
          void commitUpdate(
            { requireAltText: !prefs.requireAltText },
            (next) =>
              next.requireAltText
                ? '已开启「发布前强制填写图片 Alt 文本」'
                : '已关闭「发布前强制填写图片 Alt 文本」',
          );
        }}
      />

      <PreferenceSwitchRow
        icon={Film}
        iconTone="accent"
        title="自动播放 GIF 动图"
        description="关闭后，全站图片与缩略图中的 GIF 动图将默认停留在静态首帧，点击角落 GIF 按钮或查看大图即可按需播放或暂停"
        checked={prefs.autoplayGifs}
        disabled={saving}
        saving={saving}
        ariaLabel="自动播放 GIF 动图"
        testId="autoplay-gifs-switch"
        withTopDivider
        onCheckedChange={() => {
          void commitUpdate({ autoplayGifs: !prefs.autoplayGifs }, (next) =>
            next.autoplayGifs
              ? '已开启「自动播放 GIF 动图」'
              : '已关闭「自动播放 GIF 动图」',
          );
        }}
      />

      <PreferenceOptionCardGroup
        title="减弱界面动画"
        description="控制全站过渡动画、浮动效果与平滑滚动的降级策略，云端同步并在所有页面实时生效。"
        ariaLabel="减弱界面动画"
        groupTestId="reduce-motion-group"
        testIdPrefix="reduce-motion"
        options={REDUCE_MOTION_OPTIONS}
        value={prefs.reduceMotion}
        disabled={saving}
        withTopDivider
        onChange={(nextMode) => {
          void commitUpdate(
            { reduceMotion: nextMode },
            (next) =>
              `减弱界面动画已切换为「${REDUCE_MOTION_TOAST_LABELS[next.reduceMotion]}」`,
          );
        }}
      />
    </PreferenceCardShell>
  );
}
