import { type PostLanguageCode, SUPPORTED_LANGUAGES } from '@shared/languages';
import { AlertCircle, Check, Globe, Loader2 } from 'lucide-react';
import * as React from 'react';
import { Banner } from '@/components/ui/banner';
import { useOptimisticPreferences } from '@/hooks/useOptimisticPreferences';
import type { UserProfile } from '@/lib/api';
import { broadcastLanguagePreferencesUpdated } from '@/lib/languagePreferences';
import { updateLanguagePreferences } from '@/lib/userApi';
import { cn } from '@/lib/utils';

interface LanguagePreferencesState {
  preferredLanguages: PostLanguageCode[];
  defaultPostLanguage: PostLanguageCode | null;
}

const LANGUAGE_AUTOSAVE_DEBOUNCE_MS = 250;

export interface LanguagePreferencesCardProps {
  user: UserProfile | null;
  onLanguagePreferencesUpdated?: (prefs: LanguagePreferencesState) => void;
  onPendingChange?: (pending: boolean) => void;
  onNotify?: (message: string, tone?: 'info' | 'success' | 'error') => void;
}

export function LanguagePreferencesCard({
  user,
  onLanguagePreferencesUpdated,
  onPendingChange,
  onNotify,
}: LanguagePreferencesCardProps) {
  const syncedPrefs = React.useMemo<LanguagePreferencesState>(
    () => ({
      preferredLanguages: user?.preferredLanguages ?? [],
      defaultPostLanguage: user?.defaultPostLanguage ?? null,
    }),
    [user?.preferredLanguages, user?.defaultPostLanguage],
  );

  const { prefs, saving, hasPendingChanges, saveStatus, error, commitUpdate } =
    useOptimisticPreferences<LanguagePreferencesState>({
      syncedPrefs,
      debounceMs: LANGUAGE_AUTOSAVE_DEBOUNCE_MS,
      queueConcurrent: true,
      notifyOnError: true,
      save: async (_patch, nextPrefs) => {
        const res = await updateLanguagePreferences({
          preferredLanguages: nextPrefs.preferredLanguages,
          defaultPostLanguage: nextPrefs.defaultPostLanguage,
        });
        return {
          preferredLanguages: res.preferredLanguages,
          defaultPostLanguage: res.defaultPostLanguage,
        };
      },
      syncCache: (nextPrefs) => {
        if (user) {
          broadcastLanguagePreferencesUpdated({
            userId: user.id,
            preferredLanguages: nextPrefs.preferredLanguages,
            defaultPostLanguage: nextPrefs.defaultPostLanguage,
          });
        }
      },
      onUpdated: onLanguagePreferencesUpdated,
      onPendingChange,
      onNotify,
      fallbackErrorMessage: '保存语言偏好失败，请稍后重试',
    });

  if (!user) return null;

  const togglePreferredLanguage = (code: PostLanguageCode) => {
    const nextLanguages = prefs.preferredLanguages.includes(code)
      ? prefs.preferredLanguages.filter((item) => item !== code)
      : [...prefs.preferredLanguages, code];
    void commitUpdate(
      { preferredLanguages: nextLanguages },
      () => '语言偏好设置已保存',
    );
  };

  return (
    <div
      data-testid="language-preferences-card"
      className="space-y-4 rounded-2xl border border-line-subtle bg-surface p-4"
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
          内容语言偏好
        </p>
        <span
          data-testid="language-preferences-save-status"
          aria-live="polite"
          className="inline-flex items-center gap-1 text-[11px] font-medium text-ink-muted"
        >
          {saving || hasPendingChanges ? (
            <>
              <Loader2 className="h-3 w-3 animate-spin text-accent-text" />
              <span>正在保存...</span>
            </>
          ) : saveStatus === 'saved' ? (
            <>
              <Check className="h-3 w-3 text-success-fg" />
              <span className="text-success-fg">已自动保存</span>
            </>
          ) : saveStatus === 'error' ? (
            <>
              <AlertCircle className="h-3 w-3 text-danger-fg" />
              <span className="text-danger-fg">保存失败，已恢复</span>
            </>
          ) : (
            <span>修改即自动保存</span>
          )}
        </span>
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
          {prefs.preferredLanguages.length > 0 && (
            <button
              type="button"
              data-testid="clear-preferred-languages-btn"
              onClick={() => {
                void commitUpdate(
                  { preferredLanguages: [] },
                  () => '语言偏好设置已保存',
                );
              }}
              className="text-[11px] font-medium text-ink-muted transition-colors hover:text-accent-text"
            >
              清空（显示全部语言）
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {SUPPORTED_LANGUAGES.map((lang) => {
            const selected = prefs.preferredLanguages.includes(lang.code);
            return (
              <button
                key={lang.code}
                type="button"
                aria-pressed={selected}
                data-testid={`preferred-language-toggle-${lang.code}`}
                onClick={() => togglePreferredLanguage(lang.code)}
                className={cn(
                  'inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors',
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
          value={prefs.defaultPostLanguage ?? ''}
          onChange={(e) => {
            const nextLang = (e.target.value ||
              null) as PostLanguageCode | null;
            void commitUpdate(
              { defaultPostLanguage: nextLang },
              () => '语言偏好设置已保存',
            );
          }}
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

      <div className="pt-0.5">
        <span className="text-[11px] text-ink-muted">
          {prefs.preferredLanguages.length > 0
            ? `已选 ${prefs.preferredLanguages.length} 种偏好阅读语言`
            : '当前展示全部语言的动态'}
        </span>
      </div>
    </div>
  );
}
