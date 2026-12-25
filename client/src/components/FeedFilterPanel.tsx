import { SUPPORTED_LANGUAGES } from '@shared/languages';
import { Calendar, Globe, User as UserIcon } from 'lucide-react';
import * as React from 'react';
import {
  FeedFilterTrigger,
  type StructuredFilterValues,
} from '@/components/FeedFilterTrigger';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

export { FeedFilterTrigger, type StructuredFilterValues };

const DATE_ONLY_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

function isValidDateString(value: string): boolean {
  const match = value.match(DATE_ONLY_REGEX);
  if (!match) return false;
  const year = Number.parseInt(match[1], 10);
  const month = Number.parseInt(match[2], 10);
  const day = Number.parseInt(match[3], 10);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() + 1 === month &&
    date.getUTCDate() === day
  );
}

function toDateInputValue(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (isValidDateString(trimmed)) return trimmed;
  const prefix = trimmed.slice(0, 10);
  return isValidDateString(prefix) ? prefix : '';
}

export function validateStructuredFilterDates(
  since: string,
  until: string,
): string | null {
  const cleanSince = since.trim();
  const cleanUntil = until.trim();
  if (cleanSince && !isValidDateString(cleanSince)) {
    return '起始日期格式不正确，请使用 年-月-日，例如 2026-05-01';
  }
  if (cleanUntil && !isValidDateString(cleanUntil)) {
    return '截止日期格式不正确，请使用 年-月-日，例如 2026-05-31';
  }
  if (cleanSince && cleanUntil && cleanSince > cleanUntil) {
    return '起始日期不能晚于截止日期';
  }
  return null;
}

interface FeedFilterPanelProps {
  variant: 'desktop' | 'mobile';
  open: boolean;
  isAuthenticated: boolean;
  authorFilter: string;
  sinceFilter: string;
  untilFilter: string;
  langFilter: string;
  onApply: (values: StructuredFilterValues) => void;
  onClose?: () => void;
}

export function FeedFilterPanel({
  variant,
  open,
  isAuthenticated,
  authorFilter,
  sinceFilter,
  untilFilter,
  langFilter,
  onApply,
  onClose,
}: FeedFilterPanelProps) {
  const [authorDraft, setAuthorDraft] = React.useState(authorFilter);
  const [sinceDraft, setSinceDraft] = React.useState(() =>
    toDateInputValue(sinceFilter),
  );
  const [untilDraft, setUntilDraft] = React.useState(() =>
    toDateInputValue(untilFilter),
  );
  const [langDraft, setLangDraft] = React.useState(langFilter);
  const [validationError, setValidationError] = React.useState<string | null>(
    null,
  );

  React.useEffect(() => {
    setAuthorDraft(authorFilter);
    setSinceDraft(toDateInputValue(sinceFilter));
    setUntilDraft(toDateInputValue(untilFilter));
    setLangDraft(langFilter);
    setValidationError(null);
  }, [authorFilter, sinceFilter, untilFilter, langFilter]);

  if (!open) return null;

  const isOnlyMe = authorDraft.trim().toLowerCase() === 'me';

  const handleToggleOnlyMe = () => {
    setValidationError(null);
    setAuthorDraft((prev) => (prev.trim().toLowerCase() === 'me' ? '' : 'me'));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const error = validateStructuredFilterDates(sinceDraft, untilDraft);
    if (error) {
      setValidationError(error);
      return;
    }
    setValidationError(null);
    onApply({
      author: authorDraft.trim(),
      since: sinceDraft.trim(),
      until: untilDraft.trim(),
      lang: langDraft.trim().toLowerCase(),
    });
    onClose?.();
  };

  const handleReset = () => {
    setAuthorDraft('');
    setSinceDraft('');
    setUntilDraft('');
    setLangDraft('');
    setValidationError(null);
    if (authorFilter || sinceFilter || untilFilter || langFilter) {
      onApply({ author: '', since: '', until: '', lang: '' });
    }
  };

  const authorId = `${variant}-filter-author`;
  const sinceId = `${variant}-filter-since`;
  const untilId = `${variant}-filter-until`;
  const langId = `${variant}-filter-lang`;

  return (
    <form
      id={`${variant}-filter-panel`}
      data-testid={`${variant}-filter-panel`}
      onSubmit={handleSubmit}
      className="rounded-2xl border border-line-subtle bg-surface p-3.5 shadow-card space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold text-ink-primary">高级筛选</span>
        {isAuthenticated && (
          <button
            type="button"
            data-testid={`${variant}-filter-only-me`}
            aria-pressed={isOnlyMe}
            onClick={handleToggleOnlyMe}
            className={cn(
              'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition',
              isOnlyMe
                ? 'border-accent bg-accent text-accent-foreground'
                : 'border-line-subtle bg-surface-subtle text-ink-secondary hover:border-line-strong hover:text-ink-primary',
            )}
          >
            <UserIcon className="h-3 w-3" />
            仅看我自己
          </button>
        )}
      </div>

      <div className="space-y-2.5">
        <div>
          <label
            htmlFor={authorId}
            className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-ink-secondary"
          >
            <UserIcon className="h-3 w-3" />
            作者
          </label>
          <Input
            id={authorId}
            data-testid={`${variant}-filter-author`}
            value={authorDraft}
            onChange={(e) => {
              setAuthorDraft(e.target.value);
              if (validationError) setValidationError(null);
            }}
            placeholder="输入作者昵称或 ID"
            className="h-8 rounded-xl text-xs"
          />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label
              htmlFor={sinceId}
              className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-ink-secondary"
            >
              <Calendar className="h-3 w-3" />
              起始日期
            </label>
            <Input
              id={sinceId}
              data-testid={`${variant}-filter-since`}
              type="date"
              value={sinceDraft}
              onChange={(e) => {
                setSinceDraft(e.target.value);
                if (validationError) setValidationError(null);
              }}
              className="h-8 rounded-xl px-2 text-xs"
            />
          </div>
          <div>
            <label
              htmlFor={untilId}
              className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-ink-secondary"
            >
              <Calendar className="h-3 w-3" />
              截止日期
            </label>
            <Input
              id={untilId}
              data-testid={`${variant}-filter-until`}
              type="date"
              value={untilDraft}
              onChange={(e) => {
                setUntilDraft(e.target.value);
                if (validationError) setValidationError(null);
              }}
              className="h-8 rounded-xl px-2 text-xs"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor={langId}
            className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-ink-secondary"
          >
            <Globe className="h-3 w-3" />
            语言
          </label>
          <select
            id={langId}
            data-testid={`${variant}-filter-lang`}
            value={langDraft}
            onChange={(e) => {
              setLangDraft(e.target.value);
              if (validationError) setValidationError(null);
            }}
            className="flex h-8 w-full rounded-xl border border-line-subtle bg-surface px-2.5 text-xs text-ink-primary transition focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
          >
            <option value="">默认（首页按语言偏好）</option>
            <option value="all">全部语言（忽略偏好）</option>
            {SUPPORTED_LANGUAGES.map((item) => (
              <option key={item.code} value={item.code}>
                {item.label}（{item.nativeLabel} · {item.code}）
              </option>
            ))}
          </select>
        </div>
      </div>

      {validationError && (
        <p
          role="alert"
          data-testid={`${variant}-filter-error`}
          className="rounded-xl border border-danger-border bg-danger-bg/60 px-2.5 py-1.5 text-[11px] font-medium text-danger-fg"
        >
          {validationError}
        </p>
      )}

      <div className="flex items-center justify-end gap-2 pt-0.5">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={handleReset}
          className="h-8 px-2.5 text-xs"
        >
          重置
        </Button>
        <Button
          type="submit"
          variant="gradient"
          size="sm"
          data-testid={`${variant}-filter-apply`}
          className="h-8 px-3 text-xs"
        >
          应用筛选
        </Button>
      </div>

      <div
        data-testid={`${variant}-search-syntax-hint`}
        className="rounded-xl bg-surface-subtle px-2.5 py-2 text-[11px] leading-relaxed text-ink-muted"
      >
        <span className="font-semibold text-ink-secondary">语法提示：</span>
        支持{' '}
        <code className="whitespace-nowrap rounded bg-surface px-1 py-0.5 text-[10px] text-ink-primary">
          from:作者
        </code>
        、
        <code className="whitespace-nowrap rounded bg-surface px-1 py-0.5 text-[10px] text-ink-primary">
          lang:en
        </code>
        、
        <code className="whitespace-nowrap rounded bg-surface px-1 py-0.5 text-[10px] text-ink-primary">
          in:bookmarks
        </code>
        、
        <code className="whitespace-nowrap rounded bg-surface px-1 py-0.5 text-[10px] text-ink-primary">
          #话题
        </code>
        、
        <code className="whitespace-nowrap rounded bg-surface px-1 py-0.5 text-[10px] text-ink-primary">
          since:2026-05-01
        </code>
        、
        <code className="whitespace-nowrap rounded bg-surface px-1 py-0.5 text-[10px] text-ink-primary">
          until:2026-05-31
        </code>{' '}
        与{' '}
        <code className="whitespace-nowrap rounded bg-surface px-1 py-0.5 text-[10px] text-ink-primary">
          &quot;精确短语&quot;
        </code>
      </div>
    </form>
  );
}
