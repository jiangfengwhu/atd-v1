import type { ReduceMotionPreference } from '@shared/accessibility-preferences';
import { Eye, Film, Monitor, Sparkles, ZapOff } from 'lucide-react';
import * as React from 'react';
import { Banner } from '@/components/ui/banner';
import { Switch } from '@/components/ui/Switch';
import {
  type AccessibilityPreferences,
  setCachedAccessibilityPreferences,
  useAccessibilityPreferences,
} from '@/lib/accessibilityPreferences';
import { ApiError, api, type UserProfile } from '@/lib/api';
import { cn } from '@/lib/utils';

export interface AccessibilityPreferencesCardProps {
  user: UserProfile | null;
  onAccessibilityUpdated?: (prefs: AccessibilityPreferences) => void;
  onNotify?: (message: string, tone?: 'info' | 'success' | 'error') => void;
}

const REDUCE_MOTION_OPTIONS: ReadonlyArray<{
  value: ReduceMotionPreference;
  label: string;
  description: string;
  icon: typeof Monitor;
}> = [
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
  const [requireAltText, setRequireAltText] = React.useState(
    syncedPrefs.requireAltText,
  );
  const [autoplayGifs, setAutoplayGifs] = React.useState(
    syncedPrefs.autoplayGifs,
  );
  const [reduceMotion, setReduceMotion] =
    React.useState<ReduceMotionPreference>(syncedPrefs.reduceMotion);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    setRequireAltText(syncedPrefs.requireAltText);
    setAutoplayGifs(syncedPrefs.autoplayGifs);
    setReduceMotion(syncedPrefs.reduceMotion);
    setError(null);
  }, [
    syncedPrefs.requireAltText,
    syncedPrefs.autoplayGifs,
    syncedPrefs.reduceMotion,
  ]);

  if (!user) return null;

  const commitUpdate = async (
    payload: {
      requireAltText?: boolean;
      autoplayGifs?: boolean;
      reduceMotion?: ReduceMotionPreference;
    },
    successMessage: (next: AccessibilityPreferences) => string,
  ) => {
    if (saving) return;
    const prevPrefs: AccessibilityPreferences = {
      requireAltText,
      autoplayGifs,
      reduceMotion,
    };
    if (payload.requireAltText !== undefined) {
      setRequireAltText(payload.requireAltText);
    }
    if (payload.autoplayGifs !== undefined) {
      setAutoplayGifs(payload.autoplayGifs);
    }
    if (payload.reduceMotion !== undefined) {
      setReduceMotion(payload.reduceMotion);
    }
    setSaving(true);
    setError(null);
    try {
      const res = await api.updateAccessibilityPreferences(payload);
      const nextPrefs: AccessibilityPreferences = {
        requireAltText: res.requireAltText,
        autoplayGifs: res.autoplayGifs,
        reduceMotion: res.reduceMotion,
      };
      setRequireAltText(nextPrefs.requireAltText);
      setAutoplayGifs(nextPrefs.autoplayGifs);
      setReduceMotion(nextPrefs.reduceMotion);
      setCachedAccessibilityPreferences(nextPrefs, user.id);
      onAccessibilityUpdated?.(nextPrefs);
      onNotify?.(successMessage(nextPrefs), 'success');
    } catch (err) {
      setRequireAltText(prevPrefs.requireAltText);
      setAutoplayGifs(prevPrefs.autoplayGifs);
      setReduceMotion(prevPrefs.reduceMotion);
      setError(
        err instanceof ApiError
          ? err.message
          : '更新无障碍偏好失败，请稍后重试',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      data-testid="accessibility-preferences-card"
      className="space-y-4 rounded-2xl border border-line-subtle bg-surface p-4"
    >
      <div className="space-y-0.5">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
          无障碍与动效偏好
        </p>
      </div>

      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-text">
            <Eye className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-ink-primary">
              发布前强制填写图片 Alt 文本
            </h3>
            <p className="text-xs text-ink-muted">
              开启后，发布动态、串联多帖、定时发布或编辑配图前需为每张图片填写描述文本，帮助屏幕阅读器用户理解图片内容
            </p>
          </div>
        </div>
        <Switch
          checked={requireAltText}
          disabled={saving}
          saving={saving}
          aria-label="发布前强制填写图片 Alt 文本"
          data-testid="require-alt-text-switch"
          onCheckedChange={() => {
            void commitUpdate({ requireAltText: !requireAltText }, (next) =>
              next.requireAltText
                ? '已开启「发布前强制填写图片 Alt 文本」'
                : '已关闭「发布前强制填写图片 Alt 文本」',
            );
          }}
        />
      </div>

      <div className="flex items-center justify-between gap-3 border-t border-line-subtle pt-3.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-text">
            <Film className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-ink-primary">
              自动播放 GIF 动图
            </h3>
            <p className="text-xs text-ink-muted">
              关闭后，全站图片与缩略图中的 GIF
              动图将默认停留在静态首帧，点击角落 GIF
              按钮或查看大图即可按需播放或暂停
            </p>
          </div>
        </div>
        <Switch
          checked={autoplayGifs}
          disabled={saving}
          saving={saving}
          aria-label="自动播放 GIF 动图"
          data-testid="autoplay-gifs-switch"
          onCheckedChange={() => {
            void commitUpdate({ autoplayGifs: !autoplayGifs }, (next) =>
              next.autoplayGifs
                ? '已开启「自动播放 GIF 动图」'
                : '已关闭「自动播放 GIF 动图」',
            );
          }}
        />
      </div>

      <div className="space-y-2.5 border-t border-line-subtle pt-3.5">
        <div className="space-y-0.5">
          <h3 className="text-sm font-bold text-ink-primary">减弱界面动画</h3>
          <p className="text-xs leading-relaxed text-ink-muted">
            控制全站过渡动画、浮动效果与平滑滚动的降级策略，云端同步并在所有页面实时生效。
          </p>
        </div>

        <fieldset
          aria-label="减弱界面动画"
          data-testid="reduce-motion-group"
          className="grid grid-cols-1 gap-2 sm:grid-cols-3"
        >
          {REDUCE_MOTION_OPTIONS.map((option) => {
            const Icon = option.icon;
            const selected = reduceMotion === option.value;
            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={selected}
                disabled={saving}
                data-testid={`reduce-motion-${option.value}`}
                onClick={() => {
                  if (option.value === reduceMotion) return;
                  void commitUpdate(
                    { reduceMotion: option.value },
                    (next) =>
                      `减弱界面动画已切换为「${REDUCE_MOTION_TOAST_LABELS[next.reduceMotion]}」`,
                  );
                }}
                className={cn(
                  'flex flex-col items-start gap-1.5 rounded-xl border p-3 text-left transition focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-60',
                  selected
                    ? 'border-accent bg-accent-soft/50 text-ink-primary shadow-sm'
                    : 'border-line-subtle bg-surface-subtle/40 text-ink-secondary hover:border-line-strong hover:bg-surface-muted/60',
                )}
              >
                <div className="flex items-center gap-2">
                  <span
                    className={cn(
                      'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg',
                      selected
                        ? 'bg-accent text-white'
                        : 'bg-surface-muted text-ink-muted',
                    )}
                  >
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                  <span className="text-xs font-bold text-ink-primary">
                    {option.label}
                  </span>
                </div>
                <p className="text-[11px] leading-relaxed text-ink-muted">
                  {option.description}
                </p>
              </button>
            );
          })}
        </fieldset>
      </div>

      {error && <Banner variant="danger">{error}</Banner>}
    </div>
  );
}
