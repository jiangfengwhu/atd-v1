import { SUPPORTED_LANGUAGES } from '@shared/languages';
import {
  AtSign,
  Ban,
  BarChart2,
  Calendar,
  ChevronDown,
  Globe,
  Image as ImageIcon,
  Link2,
  User as UserIcon,
} from 'lucide-react';
import * as React from 'react';
import {
  FeedFilterTrigger,
  type StructuredFilterValues,
} from '@/components/FeedFilterTrigger';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

export { FeedFilterTrigger, type StructuredFilterValues };

const CONTENT_TYPE_OPTIONS = [
  { value: 'image', label: '含图', icon: ImageIcon },
  { value: 'link', label: '含链接', icon: Link2 },
  { value: 'poll', label: '含投票', icon: BarChart2 },
] as const;

export interface SyntaxHintItem {
  id: string;
  label: string;
  description: string;
  action:
    | { type: 'toggleHas'; value: 'image' | 'link' | 'poll' }
    | { type: 'setField'; field: 'domain' | 'lang' | 'since'; value: string }
    | { type: 'insertQuery'; snippet: string };
}

export const SEARCH_SYNTAX_HINT_ITEMS: readonly SyntaxHintItem[] = [
  {
    id: 'has-image',
    label: 'has:image',
    description: '切换「含图」筛选',
    action: { type: 'toggleHas', value: 'image' },
  },
  {
    id: 'has-link',
    label: 'has:link',
    description: '切换「含链接」筛选',
    action: { type: 'toggleHas', value: 'link' },
  },
  {
    id: 'has-poll',
    label: 'has:poll',
    description: '切换「含投票」筛选',
    action: { type: 'toggleHas', value: 'poll' },
  },
  {
    id: 'mentions',
    label: 'mentions:用户',
    description: '插入提及用户语法到搜索框',
    action: { type: 'insertQuery', snippet: 'mentions:' },
  },
  {
    id: 'domain',
    label: 'domain:github.com',
    description: '填入示例外链域名 github.com',
    action: { type: 'setField', field: 'domain', value: 'github.com' },
  },
  {
    id: 'exclude',
    label: '-排除词',
    description: '插入排除词语法到搜索框',
    action: { type: 'insertQuery', snippet: '-' },
  },
  {
    id: 'from',
    label: 'from:作者',
    description: '插入指定作者语法到搜索框',
    action: { type: 'insertQuery', snippet: 'from:' },
  },
  {
    id: 'lang',
    label: 'lang:en',
    description: '将语言筛选设为英语 (en)',
    action: { type: 'setField', field: 'lang', value: 'en' },
  },
  {
    id: 'topic',
    label: '#话题',
    description: '插入话题前缀 # 到搜索框',
    action: { type: 'insertQuery', snippet: '#' },
  },
  {
    id: 'since',
    label: 'since:2026-05-01',
    description: '填入示例起始日期 2026-05-01',
    action: { type: 'setField', field: 'since', value: '2026-05-01' },
  },
  {
    id: 'phrase',
    label: '"精确短语"',
    description: '插入精确短语引号到搜索框',
    action: { type: 'insertQuery', snippet: '""' },
  },
] as const;

function normalizeHasToken(token: string): string {
  const cleaned = token.trim().toLowerCase();
  if (cleaned === 'media') return 'image';
  return cleaned;
}

export function parseHasList(raw: string): string[] {
  return raw
    .split(',')
    .map(normalizeHasToken)
    .filter(Boolean)
    .filter((item, idx, arr) => arr.indexOf(item) === idx);
}

export function toggleContentType(prev: string[], value: string): string[] {
  const normalized = normalizeHasToken(value);
  if (!normalized) return prev;
  if (normalized === 'image') {
    const hasImageOrMedia = prev.includes('image') || prev.includes('media');
    if (hasImageOrMedia) {
      return prev.filter((item) => item !== 'image' && item !== 'media');
    }
    return [...prev, 'image'];
  }
  return prev.includes(normalized)
    ? prev.filter((item) => item !== normalized)
    : [...prev, normalized];
}

function isMeToken(raw: string): boolean {
  return raw.trim().toLowerCase() === 'me';
}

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

export interface FeedFilterPanelProps {
  variant: 'desktop' | 'mobile' | 'modal';
  open: boolean;
  isAuthenticated: boolean;
  authorFilter: string;
  sinceFilter: string;
  untilFilter: string;
  langFilter: string;
  hasFilter?: string;
  excludeFilter?: string;
  mentionsFilter?: string;
  domainFilter?: string;
  onApply: (values: StructuredFilterValues) => void;
  onInsertSyntax?: (snippet: string) => void;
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
  hasFilter = '',
  excludeFilter = '',
  mentionsFilter = '',
  domainFilter = '',
  onApply,
  onInsertSyntax,
  onClose,
}: FeedFilterPanelProps) {
  const [isOnlyMe, setIsOnlyMe] = React.useState(() => isMeToken(authorFilter));
  const [authorDraft, setAuthorDraft] = React.useState(() =>
    isMeToken(authorFilter) ? '' : authorFilter,
  );
  const [sinceDraft, setSinceDraft] = React.useState(() =>
    toDateInputValue(sinceFilter),
  );
  const [untilDraft, setUntilDraft] = React.useState(() =>
    toDateInputValue(untilFilter),
  );
  const [langDraft, setLangDraft] = React.useState(langFilter);
  const [hasDraftList, setHasDraftList] = React.useState<string[]>(() =>
    parseHasList(hasFilter),
  );
  const [excludeDraft, setExcludeDraft] = React.useState(excludeFilter);
  const [isMentionsMe, setIsMentionsMe] = React.useState(() =>
    isMeToken(mentionsFilter),
  );
  const [mentionsDraft, setMentionsDraft] = React.useState(() =>
    isMeToken(mentionsFilter) ? '' : mentionsFilter,
  );
  const [domainDraft, setDomainDraft] = React.useState(domainFilter);
  const [syntaxHelpOpen, setSyntaxHelpOpen] = React.useState(false);
  const [validationError, setValidationError] = React.useState<string | null>(
    null,
  );

  React.useEffect(() => {
    const authorMe = isMeToken(authorFilter);
    const mentionsMe = isMeToken(mentionsFilter);
    setIsOnlyMe(authorMe);
    setAuthorDraft(authorMe ? '' : authorFilter);
    setSinceDraft(toDateInputValue(sinceFilter));
    setUntilDraft(toDateInputValue(untilFilter));
    setLangDraft(langFilter);
    setHasDraftList(parseHasList(hasFilter));
    setExcludeDraft(excludeFilter);
    setIsMentionsMe(mentionsMe);
    setMentionsDraft(mentionsMe ? '' : mentionsFilter);
    setDomainDraft(domainFilter);
    setValidationError(null);
  }, [
    authorFilter,
    sinceFilter,
    untilFilter,
    langFilter,
    hasFilter,
    excludeFilter,
    mentionsFilter,
    domainFilter,
  ]);

  if (!open) return null;

  const handleToggleOnlyMe = () => {
    setValidationError(null);
    setIsOnlyMe((prev) => {
      const next = !prev;
      if (next) {
        setAuthorDraft('');
      }
      return next;
    });
  };

  const handleToggleMentionsMe = () => {
    setValidationError(null);
    setIsMentionsMe((prev) => {
      const next = !prev;
      if (next) {
        setMentionsDraft('');
      }
      return next;
    });
  };

  const handleToggleContentType = (value: string) => {
    setValidationError(null);
    setHasDraftList((prev) => toggleContentType(prev, value));
  };

  const handleSyntaxChipClick = (item: SyntaxHintItem) => {
    setValidationError(null);
    const { action } = item;
    if (action.type === 'toggleHas') {
      setHasDraftList((prev) => toggleContentType(prev, action.value));
      return;
    }
    if (action.type === 'setField') {
      if (action.field === 'domain') {
        setDomainDraft(action.value);
      } else if (action.field === 'lang') {
        setLangDraft(action.value);
      } else if (action.field === 'since') {
        setSinceDraft(action.value);
      }
      return;
    }
    onInsertSyntax?.(action.snippet);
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
      author: isOnlyMe ? 'me' : authorDraft.trim(),
      since: sinceDraft.trim(),
      until: untilDraft.trim(),
      lang: langDraft.trim().toLowerCase(),
      has: hasDraftList.join(','),
      exclude: excludeDraft.trim(),
      mentions: isMentionsMe ? 'me' : mentionsDraft.trim().replace(/^@+/, ''),
      domain: domainDraft.trim().toLowerCase(),
    });
    onClose?.();
  };

  const handleReset = () => {
    setIsOnlyMe(false);
    setAuthorDraft('');
    setSinceDraft('');
    setUntilDraft('');
    setLangDraft('');
    setHasDraftList([]);
    setExcludeDraft('');
    setIsMentionsMe(false);
    setMentionsDraft('');
    setDomainDraft('');
    setValidationError(null);
    if (
      authorFilter ||
      sinceFilter ||
      untilFilter ||
      langFilter ||
      hasFilter ||
      excludeFilter ||
      mentionsFilter ||
      domainFilter
    ) {
      onApply({
        author: '',
        since: '',
        until: '',
        lang: '',
        has: '',
        exclude: '',
        mentions: '',
        domain: '',
      });
    }
  };

  const authorId = `${variant}-filter-author`;
  const sinceId = `${variant}-filter-since`;
  const untilId = `${variant}-filter-until`;
  const langId = `${variant}-filter-lang`;
  const excludeId = `${variant}-filter-exclude`;
  const mentionsId = `${variant}-filter-mentions`;
  const domainId = `${variant}-filter-domain`;
  const isMobile = variant === 'mobile';

  return (
    <form
      id={`${variant}-filter-panel`}
      data-testid={`${variant}-filter-panel`}
      onSubmit={handleSubmit}
      className={cn(
        'flex flex-col rounded-2xl border border-line-subtle bg-surface shadow-card',
        isMobile && 'max-h-[calc(100dvh-14.5rem)] overflow-hidden',
      )}
    >
      <div className="flex shrink-0 items-center justify-between gap-2 px-3.5 pt-3.5 pb-2.5">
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

      <div
        data-testid={`${variant}-filter-scroll-body`}
        className="flex-1 space-y-3 overflow-y-auto overscroll-contain px-3.5 pb-3"
      >
        <div className="space-y-2.5">
          <div>
            <span className="mb-1 block text-[11px] font-semibold text-ink-secondary">
              内容类型
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {CONTENT_TYPE_OPTIONS.map((option) => {
                const Icon = option.icon;
                const active =
                  hasDraftList.includes(option.value) ||
                  (option.value === 'image' && hasDraftList.includes('media'));
                return (
                  <button
                    key={option.value}
                    type="button"
                    data-testid={`${variant}-filter-has-${option.value}`}
                    aria-pressed={active}
                    onClick={() => handleToggleContentType(option.value)}
                    className={cn(
                      'inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition',
                      active
                        ? 'border-accent bg-accent text-accent-foreground'
                        : 'border-line-subtle bg-surface-subtle text-ink-secondary hover:border-line-strong hover:text-ink-primary',
                    )}
                  >
                    <Icon className="h-3 w-3" />
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between gap-1">
              <label
                htmlFor={authorId}
                className="flex items-center gap-1 text-[11px] font-semibold text-ink-secondary"
              >
                <UserIcon className="h-3 w-3" />
                作者
              </label>
              {isOnlyMe && (
                <span
                  data-testid={`${variant}-filter-only-me-status`}
                  className="text-[10px] font-medium text-accent-text"
                >
                  已限定：仅看我自己
                </span>
              )}
            </div>
            <Input
              id={authorId}
              data-testid={`${variant}-filter-author`}
              value={authorDraft}
              onChange={(e) => {
                if (isOnlyMe) setIsOnlyMe(false);
                setAuthorDraft(e.target.value);
                if (validationError) setValidationError(null);
              }}
              placeholder={
                isOnlyMe
                  ? '已开启「仅看我自己」，输入其他昵称可切换'
                  : '输入作者昵称或 ID'
              }
              className="h-8 rounded-xl text-xs"
            />
          </div>

          <div>
            <label
              htmlFor={excludeId}
              className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-ink-secondary"
            >
              <Ban className="h-3 w-3" />
              排除关键词
            </label>
            <Input
              id={excludeId}
              data-testid={`${variant}-filter-exclude`}
              value={excludeDraft}
              onChange={(e) => {
                setExcludeDraft(e.target.value);
                if (validationError) setValidationError(null);
              }}
              placeholder="空格分隔要排除的词，如 广告 抽奖"
              className="h-8 rounded-xl text-xs"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <div className="mb-1 flex flex-wrap items-center justify-between gap-1">
                <label
                  htmlFor={mentionsId}
                  className="flex items-center gap-1 text-[11px] font-semibold text-ink-secondary"
                >
                  <AtSign className="h-3 w-3" />
                  提及用户
                </label>
                {isAuthenticated && (
                  <button
                    type="button"
                    data-testid={`${variant}-filter-mentions-me`}
                    aria-pressed={isMentionsMe}
                    onClick={handleToggleMentionsMe}
                    className={cn(
                      'inline-flex items-center rounded-full border px-1.5 py-0.5 text-[10px] font-semibold leading-none transition',
                      isMentionsMe
                        ? 'border-accent bg-accent text-accent-foreground'
                        : 'border-line-subtle bg-surface-subtle text-ink-secondary hover:border-line-strong hover:text-ink-primary',
                    )}
                  >
                    提及我自己
                  </button>
                )}
              </div>
              <Input
                id={mentionsId}
                data-testid={`${variant}-filter-mentions`}
                value={mentionsDraft}
                onChange={(e) => {
                  if (isMentionsMe) setIsMentionsMe(false);
                  setMentionsDraft(e.target.value);
                  if (validationError) setValidationError(null);
                }}
                placeholder={
                  isMentionsMe ? '已限定：提及我自己' : '输入用户昵称或 ID'
                }
                className="h-8 rounded-xl text-xs"
              />
            </div>
            <div>
              <label
                htmlFor={domainId}
                className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-ink-secondary"
              >
                <Link2 className="h-3 w-3" />
                外链域名
              </label>
              <Input
                id={domainId}
                data-testid={`${variant}-filter-domain`}
                value={domainDraft}
                onChange={(e) => {
                  setDomainDraft(e.target.value);
                  if (validationError) setValidationError(null);
                }}
                placeholder="如 github.com"
                className="h-8 rounded-xl text-xs"
              />
            </div>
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

        <div
          data-testid={`${variant}-search-syntax-hint`}
          className="rounded-xl bg-surface-subtle px-2.5 py-2 text-[11px] text-ink-muted"
        >
          <button
            type="button"
            data-testid={`${variant}-search-syntax-toggle`}
            aria-expanded={syntaxHelpOpen}
            onClick={() => setSyntaxHelpOpen((prev) => !prev)}
            className="flex w-full items-center justify-between gap-2 text-left font-semibold text-ink-secondary transition hover:text-ink-primary"
          >
            <span>高级搜索语法</span>
            <ChevronDown
              className={cn(
                'h-3.5 w-3.5 shrink-0 transition-transform',
                syntaxHelpOpen && 'rotate-180',
              )}
            />
          </button>
          {syntaxHelpOpen && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {SEARCH_SYNTAX_HINT_ITEMS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  data-testid={`${variant}-syntax-chip-${item.id}`}
                  title={item.description}
                  onClick={() => handleSyntaxChipClick(item)}
                  className="inline-flex items-center whitespace-nowrap rounded-md border border-line-subtle bg-surface px-1.5 py-0.5 font-mono text-[10px] text-ink-primary transition hover:border-accent/60 hover:text-accent-text"
                >
                  {item.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <div
        data-testid={`${variant}-filter-footer`}
        className="flex shrink-0 items-center justify-end gap-2 border-t border-line-subtle bg-surface px-3.5 py-2.5"
      >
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
    </form>
  );
}
