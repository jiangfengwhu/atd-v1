import { formatLanguageLabel } from '@shared/languages';
import {
  AtSign,
  Ban,
  BarChart2,
  Bookmark,
  Clock,
  Globe,
  Image as ImageIcon,
  Link2,
  Search,
  User as UserIcon,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';

const CONTENT_TYPE_CHIP_META: Record<
  string,
  { label: string; icon: typeof ImageIcon }
> = {
  image: { label: '含图', icon: ImageIcon },
  media: { label: '含媒体', icon: ImageIcon },
  link: { label: '含链接', icon: Link2 },
  poll: { label: '含投票', icon: BarChart2 },
};

export interface ActiveFeedFilterBarProps {
  activeQuery: string;
  authorFilter: string;
  sinceFilter: string;
  untilFilter: string;
  langFilter: string;
  hasFilter?: string;
  excludeFilter?: string;
  mentionsFilter?: string;
  domainFilter?: string;
  loading: boolean;
  error: string | null;
  total: number;
  isSaved: boolean;
  saveDisabled: boolean;
  onClearSearch: () => void;
  onClearAuthorFilter: () => void;
  onClearSinceFilter: () => void;
  onClearUntilFilter: () => void;
  onClearLangFilter: () => void;
  onRemoveHasFilterItem?: (item: string) => void;
  onClearExcludeFilter?: () => void;
  onClearMentionsFilter?: () => void;
  onClearDomainFilter?: () => void;
  onToggleSaveCurrentSearch: () => void;
  onResetAllFilters: () => void;
}

export function ActiveFeedFilterBar({
  activeQuery,
  authorFilter,
  sinceFilter,
  untilFilter,
  langFilter,
  hasFilter = '',
  excludeFilter = '',
  mentionsFilter = '',
  domainFilter = '',
  loading,
  error,
  total,
  isSaved,
  saveDisabled,
  onClearSearch,
  onClearAuthorFilter,
  onClearSinceFilter,
  onClearUntilFilter,
  onClearLangFilter,
  onRemoveHasFilterItem,
  onClearExcludeFilter,
  onClearMentionsFilter,
  onClearDomainFilter,
  onToggleSaveCurrentSearch,
  onResetAllFilters,
}: ActiveFeedFilterBarProps) {
  const hasItems = hasFilter
    .split(',')
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);

  return (
    <div
      data-testid="active-filter-bar"
      className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-info-border bg-info-bg px-3.5 py-2 text-xs"
    >
      <div className="flex flex-wrap items-center gap-2 text-ink-primary">
        <span className="font-semibold">当前筛选：</span>
        {activeQuery && (
          <button
            type="button"
            onClick={onClearSearch}
            className="inline-flex items-center gap-1 rounded-full bg-surface-elevated border border-line-strong px-2.5 py-0.5 font-semibold text-ink-primary"
          >
            <Search className="h-3 w-3" />
            {activeQuery}
            <X className="h-3 w-3" />
          </button>
        )}
        {hasItems.map((item) => {
          const meta = CONTENT_TYPE_CHIP_META[item];
          const Icon = meta?.icon ?? ImageIcon;
          return (
            <button
              key={item}
              type="button"
              data-testid={`active-filter-has-${item}-chip`}
              onClick={() => onRemoveHasFilterItem?.(item)}
              className="inline-flex items-center gap-1 rounded-full bg-surface-elevated border border-line-strong px-2.5 py-0.5 font-semibold text-ink-primary"
            >
              <Icon className="h-3 w-3" />
              {meta?.label ?? `类型:${item}`}
              <X className="h-3 w-3" />
            </button>
          );
        })}
        {authorFilter && (
          <button
            type="button"
            onClick={onClearAuthorFilter}
            className="inline-flex items-center gap-1 rounded-full bg-surface-elevated border border-line-strong px-2.5 py-0.5 font-semibold text-ink-primary"
          >
            <UserIcon className="h-3 w-3" />
            作者:
            {authorFilter.toLowerCase() === 'me' ? '我自己' : authorFilter}
            <X className="h-3 w-3" />
          </button>
        )}
        {excludeFilter && (
          <button
            type="button"
            data-testid="active-filter-exclude-chip"
            onClick={onClearExcludeFilter}
            className="inline-flex items-center gap-1 rounded-full bg-surface-elevated border border-line-strong px-2.5 py-0.5 font-semibold text-ink-primary"
          >
            <Ban className="h-3 w-3" />
            排除:{excludeFilter}
            <X className="h-3 w-3" />
          </button>
        )}
        {mentionsFilter && (
          <button
            type="button"
            data-testid="active-filter-mentions-chip"
            onClick={onClearMentionsFilter}
            className="inline-flex items-center gap-1 rounded-full bg-surface-elevated border border-line-strong px-2.5 py-0.5 font-semibold text-ink-primary"
          >
            <AtSign className="h-3 w-3" />
            提及:
            {mentionsFilter.toLowerCase() === 'me' ? '我自己' : mentionsFilter}
            <X className="h-3 w-3" />
          </button>
        )}
        {domainFilter && (
          <button
            type="button"
            data-testid="active-filter-domain-chip"
            onClick={onClearDomainFilter}
            className="inline-flex items-center gap-1 rounded-full bg-surface-elevated border border-line-strong px-2.5 py-0.5 font-semibold text-ink-primary"
          >
            <Link2 className="h-3 w-3" />
            域名:{domainFilter}
            <X className="h-3 w-3" />
          </button>
        )}
        {sinceFilter && (
          <button
            type="button"
            onClick={onClearSinceFilter}
            className="inline-flex items-center gap-1 rounded-full bg-surface-elevated border border-line-strong px-2.5 py-0.5 font-semibold text-ink-primary"
          >
            <Clock className="h-3 w-3" />
            起始:{sinceFilter}
            <X className="h-3 w-3" />
          </button>
        )}
        {untilFilter && (
          <button
            type="button"
            onClick={onClearUntilFilter}
            className="inline-flex items-center gap-1 rounded-full bg-surface-elevated border border-line-strong px-2.5 py-0.5 font-semibold text-ink-primary"
          >
            <Clock className="h-3 w-3" />
            截止:{untilFilter}
            <X className="h-3 w-3" />
          </button>
        )}
        {langFilter && (
          <button
            type="button"
            data-testid="active-filter-lang-chip"
            onClick={onClearLangFilter}
            className="inline-flex items-center gap-1 rounded-full bg-surface-elevated border border-line-strong px-2.5 py-0.5 font-semibold text-ink-primary"
          >
            <Globe className="h-3 w-3" />
            语言:
            {langFilter.trim().toLowerCase() === 'all'
              ? '全部语言'
              : formatLanguageLabel(langFilter) || langFilter}
            <X className="h-3 w-3" />
          </button>
        )}
        {!loading && !error && (
          <span className="text-ink-secondary">共 {total} 条动态</span>
        )}
      </div>
      <div className="flex items-center gap-3">
        <button
          type="button"
          data-testid="save-current-search-button"
          disabled={saveDisabled}
          onClick={onToggleSaveCurrentSearch}
          className={cn(
            'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-semibold transition-colors disabled:opacity-60',
            isSaved
              ? 'border-accent/40 bg-accent/10 text-accent-text hover:bg-accent/15'
              : 'border-line-strong bg-surface-elevated text-ink-primary hover:border-accent/40 hover:text-accent-text',
          )}
        >
          <Bookmark className={cn('h-3 w-3', isSaved && 'fill-current')} />
          {isSaved ? '已保存' : '保存当前搜索'}
        </button>
        <button
          type="button"
          onClick={onResetAllFilters}
          className="font-semibold text-accent-text hover:underline"
        >
          清除全部
        </button>
      </div>
    </div>
  );
}
