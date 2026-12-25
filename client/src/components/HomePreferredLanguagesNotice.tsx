import { formatLanguageLabel, type PostLanguageCode } from '@shared/languages';
import { Globe, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';

export interface HomePreferredLanguagesNoticeProps {
  variant: 'banner' | 'empty-feed' | 'empty-following';
  preferredLanguages: readonly PostLanguageCode[];
  onViewAllLanguages: () => void;
  onOpenLanguageSettings: () => void;
  onOpenCompose?: () => void;
  onBrowseLatest?: () => void;
}

function formatPreferredLanguagesSummary(
  codes: readonly PostLanguageCode[],
): string {
  return codes
    .map((code) => formatLanguageLabel(code) || code)
    .filter(Boolean)
    .join('、');
}

export function HomePreferredLanguagesNotice({
  variant,
  preferredLanguages,
  onViewAllLanguages,
  onOpenLanguageSettings,
  onOpenCompose,
  onBrowseLatest,
}: HomePreferredLanguagesNoticeProps) {
  const summary = formatPreferredLanguagesSummary(preferredLanguages);

  if (variant === 'banner') {
    return (
      <div
        data-testid="home-preferred-languages-banner"
        className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-line-subtle bg-surface-subtle/80 px-3.5 py-2 text-xs"
      >
        <div className="flex flex-wrap items-center gap-1.5 text-ink-secondary">
          <Globe className="h-3.5 w-3.5 shrink-0 text-accent-text" />
          <span>
            当前首页已按偏好语言过滤（
            <span className="font-semibold text-ink-primary">{summary}</span>
            ，未标记语言默认保留）
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            data-testid="home-view-all-languages-btn"
            onClick={onViewAllLanguages}
            className="font-semibold text-accent-text hover:underline"
          >
            临时查看全部语言
          </button>
          <button
            type="button"
            data-testid="home-language-settings-btn"
            onClick={onOpenLanguageSettings}
            className="font-medium text-ink-secondary hover:text-ink-primary hover:underline"
          >
            语言设置
          </button>
        </div>
      </div>
    );
  }

  if (variant === 'empty-following') {
    return (
      <>
        <p
          data-testid="empty-following-preferred-languages-hint"
          className="mt-2 max-w-md text-xs leading-relaxed text-ink-muted"
        >
          当前首页偏好语言已启用（
          <span className="font-semibold text-ink-primary">{summary}</span>
          ），其他语言的关注动态会被隐藏。
        </p>
        <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
          <Button
            variant="gradient"
            size="sm"
            data-testid="empty-following-view-all-languages-btn"
            onClick={onViewAllLanguages}
          >
            临时查看全部语言
          </Button>
          <Button
            variant="outline"
            size="sm"
            data-testid="empty-following-language-settings-btn"
            onClick={onOpenLanguageSettings}
          >
            语言设置
          </Button>
          {onBrowseLatest && (
            <Button variant="outline" size="sm" onClick={onBrowseLatest}>
              浏览最新动态
            </Button>
          )}
        </div>
      </>
    );
  }

  return (
    <>
      <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-ink-secondary">
        当前已启用首页偏好语言过滤（{summary}），其他语言的动态暂未显示。
      </p>
      <div className="mt-5 flex flex-wrap justify-center gap-2.5">
        <Button
          variant="gradient"
          data-testid="empty-feed-view-all-languages-btn"
          onClick={onViewAllLanguages}
        >
          临时查看全部语言
        </Button>
        <Button
          variant="outline"
          data-testid="empty-feed-language-settings-btn"
          onClick={onOpenLanguageSettings}
        >
          语言设置
        </Button>
        {onOpenCompose && (
          <Button variant="outline" onClick={onOpenCompose}>
            <Plus className="h-4 w-4" />
            发布第一条动态
          </Button>
        )}
      </div>
    </>
  );
}
