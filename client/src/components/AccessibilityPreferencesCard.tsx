import { Eye } from 'lucide-react';
import * as React from 'react';
import { Banner } from '@/components/ui/banner';
import {
  setCachedRequireAltText,
  useRequireAltTextPreference,
} from '@/lib/accessibilityPreferences';
import { ApiError, api, type UserProfile } from '@/lib/api';
import { cn } from '@/lib/utils';

export interface AccessibilityPreferencesCardProps {
  user: UserProfile | null;
  onAccessibilityUpdated?: (requireAltText: boolean) => void;
  onNotify?: (message: string, tone?: 'info' | 'success' | 'error') => void;
}

export function AccessibilityPreferencesCard({
  user,
  onAccessibilityUpdated,
  onNotify,
}: AccessibilityPreferencesCardProps) {
  const syncedRequireAltText = useRequireAltTextPreference(user);
  const [checked, setChecked] = React.useState(syncedRequireAltText);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    setChecked(syncedRequireAltText);
    setError(null);
  }, [syncedRequireAltText]);

  if (!user) return null;

  const handleToggle = async () => {
    if (saving) return;
    const prevValue = checked;
    const nextValue = !prevValue;
    setChecked(nextValue);
    setSaving(true);
    setError(null);
    try {
      const res = await api.updateAccessibilityPreferences({
        requireAltText: nextValue,
      });
      setChecked(res.requireAltText);
      setCachedRequireAltText(res.requireAltText, user.id);
      onAccessibilityUpdated?.(res.requireAltText);
      onNotify?.(
        res.requireAltText
          ? '已开启「发布前强制填写图片 Alt 文本」'
          : '已关闭「发布前强制填写图片 Alt 文本」',
        'success',
      );
    } catch (err) {
      setChecked(prevValue);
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
      className="space-y-3 rounded-2xl border border-line-subtle bg-surface p-4"
    >
      <div className="space-y-0.5">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
          无障碍与发帖偏好
        </p>
      </div>
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-text">
            <Eye className="h-4 w-4" />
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
        <button
          type="button"
          role="switch"
          aria-checked={checked}
          aria-label="发布前强制填写图片 Alt 文本"
          data-testid="require-alt-text-switch"
          disabled={saving}
          onClick={() => void handleToggle()}
          className={cn(
            'relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 disabled:opacity-60',
            checked ? 'bg-accent' : 'bg-line-strong',
          )}
        >
          <span
            className={cn(
              'pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition duration-200',
              checked ? 'translate-x-5' : 'translate-x-0',
            )}
          />
        </button>
      </div>

      {error && <Banner variant="danger">{error}</Banner>}
    </div>
  );
}
