import type { MediaDisplayMode } from '@shared/display-preferences';
import { AlertTriangle, Eye, EyeOff, ShieldAlert } from 'lucide-react';
import * as React from 'react';
import { Banner } from '@/components/ui/banner';
import { Switch } from '@/components/ui/Switch';
import { ApiError, api, type UserProfile } from '@/lib/api';
import {
  type DisplayPreferences,
  setCachedDisplayPreferences,
  useDisplayPreferences,
} from '@/lib/displayPreferences';
import { cn } from '@/lib/utils';

export interface DisplayPreferencesCardProps {
  user: UserProfile | null;
  onDisplayPreferencesUpdated?: (prefs: DisplayPreferences) => void;
  onNotify?: (message: string, tone?: 'info' | 'success' | 'error') => void;
}

const MEDIA_DISPLAY_OPTIONS: ReadonlyArray<{
  value: MediaDisplayMode;
  label: string;
  description: string;
  icon: typeof Eye;
}> = [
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
  const [mediaDisplayMode, setMediaDisplayMode] =
    React.useState<MediaDisplayMode>(syncedPrefs.mediaDisplayMode);
  const [alwaysExpandCw, setAlwaysExpandCw] = React.useState<boolean>(
    syncedPrefs.alwaysExpandCw,
  );
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    setMediaDisplayMode(syncedPrefs.mediaDisplayMode);
    setAlwaysExpandCw(syncedPrefs.alwaysExpandCw);
    setError(null);
  }, [syncedPrefs.mediaDisplayMode, syncedPrefs.alwaysExpandCw]);

  if (!user) return null;

  const handleSelectMediaMode = async (nextMode: MediaDisplayMode) => {
    if (saving || nextMode === mediaDisplayMode) return;
    const prevMode = mediaDisplayMode;
    setMediaDisplayMode(nextMode);
    setSaving(true);
    setError(null);
    try {
      const res = await api.updateDisplayPreferences({
        mediaDisplayMode: nextMode,
      });
      const nextPrefs: DisplayPreferences = {
        alwaysExpandCw: res.alwaysExpandCw,
        mediaDisplayMode: res.mediaDisplayMode,
      };
      setMediaDisplayMode(nextPrefs.mediaDisplayMode);
      setAlwaysExpandCw(nextPrefs.alwaysExpandCw);
      setCachedDisplayPreferences(nextPrefs, user.id);
      onDisplayPreferencesUpdated?.(nextPrefs);
      onNotify?.(
        `敏感媒体展示策略已切换为「${MEDIA_DISPLAY_TOAST_LABELS[nextPrefs.mediaDisplayMode]}」`,
        'success',
      );
    } catch (err) {
      setMediaDisplayMode(prevMode);
      setError(
        err instanceof ApiError
          ? err.message
          : '更新内容展示偏好失败，请稍后重试',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleToggleAlwaysExpandCw = async () => {
    if (saving) return;
    const prevValue = alwaysExpandCw;
    const nextValue = !prevValue;
    setAlwaysExpandCw(nextValue);
    setSaving(true);
    setError(null);
    try {
      const res = await api.updateDisplayPreferences({
        alwaysExpandCw: nextValue,
      });
      const nextPrefs: DisplayPreferences = {
        alwaysExpandCw: res.alwaysExpandCw,
        mediaDisplayMode: res.mediaDisplayMode,
      };
      setAlwaysExpandCw(nextPrefs.alwaysExpandCw);
      setMediaDisplayMode(nextPrefs.mediaDisplayMode);
      setCachedDisplayPreferences(nextPrefs, user.id);
      onDisplayPreferencesUpdated?.(nextPrefs);
      onNotify?.(
        nextPrefs.alwaysExpandCw
          ? '已开启「始终展开内容警告」'
          : '已关闭「始终展开内容警告」',
        'success',
      );
    } catch (err) {
      setAlwaysExpandCw(prevValue);
      setError(
        err instanceof ApiError
          ? err.message
          : '更新内容展示偏好失败，请稍后重试',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      data-testid="display-preferences-card"
      className="space-y-4 rounded-2xl border border-line-subtle bg-surface p-4"
    >
      <div className="space-y-0.5">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
          内容与媒体展示偏好
        </p>
      </div>

      <div className="space-y-2.5">
        <div className="space-y-0.5">
          <h3 className="text-sm font-bold text-ink-primary">
            敏感媒体展示策略
          </h3>
          <p className="text-xs leading-relaxed text-ink-muted">
            设置将云端同步并在信息流、帖子详情、引用卡片与个人主页媒体墙统一生效。
          </p>
        </div>

        <fieldset
          aria-label="敏感媒体展示策略"
          data-testid="media-display-mode-group"
          className="grid grid-cols-1 gap-2 sm:grid-cols-3"
        >
          {MEDIA_DISPLAY_OPTIONS.map((option) => {
            const Icon = option.icon;
            const selected = mediaDisplayMode === option.value;
            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={selected}
                disabled={saving}
                data-testid={`media-display-mode-${option.value}`}
                onClick={() => {
                  void handleSelectMediaMode(option.value);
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

      <div className="flex items-center justify-between gap-3 border-t border-line-subtle pt-3.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-warning-bg text-warning-fg">
            <AlertTriangle className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-ink-primary">
              始终展开内容警告（CW）
            </h3>
            <p className="text-xs leading-relaxed text-ink-muted">
              开启后，带内容警告的动态、串联与引用卡片默认展开正文，仍可手动收起单条动态；屏蔽词折叠不受此开关影响。
            </p>
          </div>
        </div>
        <Switch
          checked={alwaysExpandCw}
          disabled={saving}
          saving={saving}
          aria-label="始终展开内容警告"
          data-testid="always-expand-cw-switch"
          onCheckedChange={() => {
            void handleToggleAlwaysExpandCw();
          }}
        />
      </div>

      {error && <Banner variant="danger">{error}</Banner>}
    </div>
  );
}
