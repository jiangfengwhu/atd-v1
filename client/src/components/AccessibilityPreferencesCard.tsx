import type {
  ContrastModePreference,
  FontFamilyPreference,
  FontScalePreference,
  ReduceMotionPreference,
} from '@shared/accessibility-preferences';
import {
  ALargeSmall,
  Contrast,
  Eye,
  Film,
  Monitor,
  Sparkles,
  SunMedium,
  Type,
  ZapOff,
} from 'lucide-react';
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
  useEffectiveHighContrast,
} from '@/lib/accessibilityPreferences';
import type { UserProfile } from '@/lib/api';
import { updateAccessibilityPreferences } from '@/lib/userApi';

export interface AccessibilityPreferencesCardProps {
  user: UserProfile | null;
  onAccessibilityUpdated?: (prefs: AccessibilityPreferences) => void;
  onPendingChange?: (pending: boolean) => void;
  onNotify?: (message: string, tone?: 'info' | 'success' | 'error') => void;
}

const FONT_SCALE_OPTIONS: ReadonlyArray<
  PreferenceOptionCardItem<FontScalePreference>
> = [
  {
    value: 'sm',
    label: '较小',
    description: '87.5% 紧凑字号，单屏展示更多内容。',
    icon: ALargeSmall,
  },
  {
    value: 'md',
    label: '标准',
    description: '100% 默认字号，平衡阅读密度与舒适度。',
    icon: ALargeSmall,
  },
  {
    value: 'lg',
    label: '较大',
    description: '112.5% 放大字号，降低长时间阅读疲劳。',
    icon: ALargeSmall,
  },
  {
    value: 'xl',
    label: '特大',
    description: '125% 无障碍大字号，提升低视力可读性。',
    icon: ALargeSmall,
  },
];

const FONT_SCALE_TOAST_LABELS: Record<FontScalePreference, string> = {
  sm: '较小（87.5%）',
  md: '标准（100%）',
  lg: '较大（112.5%）',
  xl: '特大（125%）',
};

const FONT_FAMILY_OPTIONS: ReadonlyArray<
  PreferenceOptionCardItem<FontFamilyPreference>
> = [
  {
    value: 'default',
    label: '默认字体',
    description: '使用社区默认无衬线排版字体栈，兼顾中英文混排观感。',
    icon: Type,
  },
  {
    value: 'system',
    label: '系统无障碍字体',
    description: '切换为操作系统原生无衬线字体，增强字形清晰度与辨识度。',
    icon: Monitor,
  },
];

const FONT_FAMILY_TOAST_LABELS: Record<FontFamilyPreference, string> = {
  default: '默认字体',
  system: '系统无障碍字体',
};

const CONTRAST_MODE_OPTIONS: ReadonlyArray<
  PreferenceOptionCardItem<ContrastModePreference>
> = [
  {
    value: 'system',
    label: '跟随系统（默认）',
    description: '自动同步操作系统的「增强对比度」无障碍偏好。',
    icon: Monitor,
  },
  {
    value: 'high',
    label: '开启高对比度',
    description: '启用 WCAG AAA 高对比度配色，强化正文、链接、边框与焦点轮廓。',
    icon: Contrast,
  },
  {
    value: 'normal',
    label: '标准对比度',
    description: '始终使用标准浅色或深色主题配色，忽略系统对比度偏好。',
    icon: SunMedium,
  },
];

const CONTRAST_MODE_TOAST_LABELS: Record<ContrastModePreference, string> = {
  system: '跟随系统',
  high: '开启高对比度',
  normal: '标准对比度',
};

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
  onPendingChange,
  onNotify,
}: AccessibilityPreferencesCardProps) {
  const syncedPrefs = useAccessibilityPreferences(user);
  const effectiveHighContrast = useEffectiveHighContrast(user);
  const { prefs, saving, error, commitUpdate } =
    useOptimisticPreferences<AccessibilityPreferences>({
      syncedPrefs,
      save: async (payload) => {
        const res = await updateAccessibilityPreferences(payload);
        return {
          requireAltText: res.requireAltText,
          autoplayGifs: res.autoplayGifs,
          reduceMotion: res.reduceMotion,
          fontScale: res.fontScale,
          fontFamily: res.fontFamily,
          contrastMode: res.contrastMode,
        };
      },
      syncCache: (nextPrefs) => {
        if (user) {
          setCachedAccessibilityPreferences(nextPrefs, user.id);
        }
      },
      onUpdated: onAccessibilityUpdated,
      onPendingChange,
      onNotify,
      fallbackErrorMessage: '更新无障碍偏好失败，请稍后重试',
    });

  if (!user) return null;

  return (
    <PreferenceCardShell
      title="无障碍、阅读排版与动效偏好"
      testId="accessibility-preferences-card"
      error={error}
    >
      <PreferenceOptionCardGroup
        title="全局字号缩放"
        description="按比例调节全站正文与界面文字大小，云端同步并在所有页面实时生效。"
        ariaLabel="全局字号缩放"
        groupTestId="font-scale-group"
        testIdPrefix="font-scale"
        columns={4}
        options={FONT_SCALE_OPTIONS}
        value={prefs.fontScale}
        disabled={saving}
        onChange={(nextScale) => {
          void commitUpdate(
            { fontScale: nextScale },
            (next) =>
              `全局字号缩放已切换为「${FONT_SCALE_TOAST_LABELS[next.fontScale]}」`,
          );
        }}
      />

      <PreferenceOptionCardGroup
        title="阅读字体"
        description="选择社区默认字体或操作系统原生无衬线字体，提升长文与界面文字辨识度。"
        ariaLabel="阅读字体"
        groupTestId="font-family-group"
        testIdPrefix="font-family"
        columns={2}
        options={FONT_FAMILY_OPTIONS}
        value={prefs.fontFamily}
        disabled={saving}
        withTopDivider
        onChange={(nextFamily) => {
          void commitUpdate(
            { fontFamily: nextFamily },
            (next) =>
              `阅读字体已切换为「${FONT_FAMILY_TOAST_LABELS[next.fontFamily]}」`,
          );
        }}
      />

      <PreferenceOptionCardGroup
        title="高对比度模式"
        description="提升浅色与深色主题下的正文、次要文本、链接及边框对比度至 WCAG AAA 标准。"
        ariaLabel="高对比度模式"
        groupTestId="contrast-mode-group"
        testIdPrefix="contrast-mode"
        options={CONTRAST_MODE_OPTIONS}
        value={prefs.contrastMode}
        disabled={saving}
        withTopDivider
        onChange={(nextContrast) => {
          void commitUpdate(
            { contrastMode: nextContrast },
            (next) =>
              `高对比度模式已切换为「${CONTRAST_MODE_TOAST_LABELS[next.contrastMode]}」`,
          );
        }}
      />

      <div
        data-testid="accessibility-live-preview"
        className="space-y-2 rounded-xl border border-line-strong bg-surface-subtle p-3.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold text-ink-primary">
            实时排版与对比度预览
          </span>
          <span className="inline-flex items-center rounded-full border border-success-border bg-success-bg px-2 py-0.5 text-[11px] font-semibold text-success-fg">
            {effectiveHighContrast ? 'WCAG AAA 高对比度生效中' : '标准对比度'}
          </span>
        </div>
        <p className="text-sm leading-relaxed text-ink-primary">
          清晰的排版与充足的文字对比度能够显著缓解长时间阅读带来的视觉疲劳。
        </p>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line-subtle pt-2 text-xs">
          <span className="text-ink-secondary">
            当前：{FONT_SCALE_TOAST_LABELS[prefs.fontScale]} ·{' '}
            {FONT_FAMILY_TOAST_LABELS[prefs.fontFamily]}
          </span>
          <span className="font-semibold text-accent-text underline decoration-1 underline-offset-2">
            #无障碍阅读示例链接
          </span>
        </div>
      </div>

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
        withTopDivider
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
