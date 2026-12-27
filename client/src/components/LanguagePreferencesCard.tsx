import { type PostLanguageCode, SUPPORTED_LANGUAGES } from '@shared/languages';
import { Check, Globe, Loader2 } from 'lucide-react';
import * as React from 'react';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import type { UserProfile } from '@/lib/api';
import { ApiError } from '@/lib/apiClient';
import { broadcastLanguagePreferencesUpdated } from '@/lib/languagePreferences';
import { updateLanguagePreferences } from '@/lib/userApi';
import { cn } from '@/lib/utils';

export interface LanguagePreferencesCardProps {
  user: UserProfile | null;
  onLanguagePreferencesUpdated?: (prefs: {
    preferredLanguages: PostLanguageCode[];
    defaultPostLanguage: PostLanguageCode | null;
  }) => void;
  onNotify?: (message: string, tone?: 'info' | 'success' | 'error') => void;
}

export function LanguagePreferencesCard({
  user,
  onLanguagePreferencesUpdated,
  onNotify,
}: LanguagePreferencesCardProps) {
  const [preferredLanguages, setPreferredLanguages] = React.useState<
    PostLanguageCode[]
  >(() => user?.preferredLanguages ?? []);
  const [defaultPostLanguage, setDefaultPostLanguage] = React.useState<
    PostLanguageCode | ''
  >(() => user?.defaultPostLanguage ?? '');
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const serverPreferredKey = (user?.preferredLanguages ?? []).join(',');
  const serverDefault = user?.defaultPostLanguage ?? '';

  React.useEffect(() => {
    setPreferredLanguages(
      serverPreferredKey
        ? (serverPreferredKey.split(',') as PostLanguageCode[])
        : [],
    );
    setDefaultPostLanguage(serverDefault);
    setError(null);
  }, [serverPreferredKey, serverDefault]);

  if (!user) return null;

  const currentPreferredKey = preferredLanguages.join(',');
  const isDirty =
    currentPreferredKey !== serverPreferredKey ||
    defaultPostLanguage !== serverDefault;

  const togglePreferredLanguage = (code: PostLanguageCode) => {
    setPreferredLanguages((prev) =>
      prev.includes(code)
        ? prev.filter((item) => item !== code)
        : [...prev, code],
    );
    setError(null);
  };

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      const res = await updateLanguagePreferences({
        preferredLanguages,
        defaultPostLanguage: defaultPostLanguage || null,
      });
      setPreferredLanguages(res.preferredLanguages);
      setDefaultPostLanguage(res.defaultPostLanguage ?? '');
      broadcastLanguagePreferencesUpdated({
        userId: user.id,
        preferredLanguages: res.preferredLanguages,
        defaultPostLanguage: res.defaultPostLanguage,
      });
      onLanguagePreferencesUpdated?.({
        preferredLanguages: res.preferredLanguages,
        defaultPostLanguage: res.defaultPostLanguage,
      });
      onNotify?.('语言偏好设置已保存', 'success');
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : '保存语言偏好失败，请稍后重试',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      data-testid="language-preferences-card"
      className="space-y-4 rounded-2xl border border-line-subtle bg-surface p-4"
    >
      <div className="space-y-0.5">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
          内容语言偏好
        </p>
      </div>

      <div className="flex items-start gap-2.5">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-text">
          <Globe className="h-4 w-4" />
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-bold text-ink-primary">
            偏好阅读语言与默认发帖语言
          </h3>
          <p className="mt-0.5 text-xs leading-relaxed text-ink-muted">
            勾选偏好阅读语言后，首页时间线会优先展示所选语言的动态（未标记语言的历史动态默认保留展示）；不勾选任何语言则显示全部语言。
          </p>
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-ink-primary">
            偏好阅读语言
          </span>
          {preferredLanguages.length > 0 && (
            <button
              type="button"
              data-testid="clear-preferred-languages-btn"
              onClick={() => setPreferredLanguages([])}
              className="text-[11px] font-medium text-ink-muted transition-colors hover:text-accent-text"
            >
              清空（显示全部语言）
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {SUPPORTED_LANGUAGES.map((lang) => {
            const selected = preferredLanguages.includes(lang.code);
            return (
              <button
                key={lang.code}
                type="button"
                aria-pressed={selected}
                data-testid={`preferred-language-toggle-${lang.code}`}
                disabled={saving}
                onClick={() => togglePreferredLanguage(lang.code)}
                className={cn(
                  'inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors disabled:opacity-60',
                  selected
                    ? 'border-info-border bg-accent-soft text-accent-text'
                    : 'border-line-subtle bg-surface-subtle text-ink-secondary hover:border-line-strong hover:text-ink-primary',
                )}
              >
                {selected && <Check className="h-3 w-3 shrink-0" />}
                <span>{lang.label}</span>
                <span className="text-[10px] opacity-70">
                  {lang.shortLabel}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="default-post-language-select"
          className="block text-xs font-semibold text-ink-primary"
        >
          默认发帖语言
        </label>
        <select
          id="default-post-language-select"
          data-testid="default-post-language-select"
          value={defaultPostLanguage}
          disabled={saving}
          onChange={(e) =>
            setDefaultPostLanguage(e.target.value as PostLanguageCode | '')
          }
          className="h-9 w-full rounded-xl border border-line-subtle bg-surface px-3 text-xs text-ink-primary focus:border-accent focus:outline-none disabled:opacity-60"
        >
          <option value="">不设置默认语言（记住上次发帖选择）</option>
          {SUPPORTED_LANGUAGES.map((lang) => (
            <option key={lang.code} value={lang.code}>
              {lang.label} ({lang.nativeLabel})
            </option>
          ))}
        </select>
      </div>

      {error && <Banner variant="danger">{error}</Banner>}

      <div className="flex items-center justify-between gap-2 pt-1">
        <span className="text-[11px] text-ink-muted">
          {preferredLanguages.length > 0
            ? `已选 ${preferredLanguages.length} 种偏好阅读语言`
            : '当前展示全部语言的动态'}
        </span>
        <Button
          type="button"
          size="sm"
          data-testid="save-language-preferences-btn"
          disabled={saving || !isDirty}
          onClick={() => void handleSave()}
          className="h-8 px-3.5 text-xs"
        >
          {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
          保存语言偏好
        </Button>
      </div>
    </div>
  );
}
