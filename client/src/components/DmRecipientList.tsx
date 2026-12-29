import { Loader2, Lock, Search, Users, X } from 'lucide-react';
import type * as React from 'react';
import { AvatarBadge } from '@/components/AvatarBadge';
import { UserIdentityBadges } from '@/components/UserIdentityBadges';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { getRelationshipTag } from '@/hooks/useDmRecipientSearch';
import type { ShareRecipientItem } from '@/lib/api';
import { cn } from '@/lib/utils';

export interface DmRecipientListProps {
  searchQuery: string;
  onSearchQueryChange: (value: string) => void;
  recipients: ShareRecipientItem[];
  loading: boolean;
  loadError: string | null;
  onRetry: () => void;
  onSelectRecipient: (candidate: ShareRecipientItem) => void;
  searchInputRef?: React.Ref<HTMLInputElement>;
  searchPlaceholder?: string;
  emptySearchText?: string;
  emptyListText?: string;
  defaultBioText?: string;
  listClassName?: string;
  stateContainerClassName?: string;
  isRecipientSelected?: (candidate: ShareRecipientItem) => boolean;
  renderTrailing?: (
    candidate: ShareRecipientItem,
    state: { isSelected: boolean; canMessage: boolean },
  ) => React.ReactNode;
  searchInputTestId?: string;
  listTestId?: string;
  getCandidateTestId?: (candidate: ShareRecipientItem) => string;
  className?: string;
}

export function DmRecipientList({
  searchQuery,
  onSearchQueryChange,
  recipients,
  loading,
  loadError,
  onRetry,
  onSelectRecipient,
  searchInputRef,
  searchPlaceholder = '输入用户昵称搜索...',
  emptySearchText = '未找到匹配昵称的用户',
  emptyListText = '暂无可私信的社区用户',
  defaultBioText = '点击选择该用户',
  listClassName = 'max-h-72',
  stateContainerClassName = 'h-40',
  isRecipientSelected,
  renderTrailing,
  searchInputTestId,
  listTestId,
  getCandidateTestId,
  className,
}: DmRecipientListProps) {
  return (
    <div className={cn('space-y-3', className)}>
      {/* Search Input */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
        <Input
          ref={searchInputRef}
          data-testid={searchInputTestId}
          value={searchQuery}
          onChange={(e) => onSearchQueryChange(e.target.value)}
          placeholder={searchPlaceholder}
          maxLength={30}
          className="h-9 rounded-xl pl-9 pr-8 text-xs"
        />
        {searchQuery && (
          <button
            type="button"
            aria-label="清空搜索"
            onClick={() => onSearchQueryChange('')}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink-primary"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* Candidate List */}
      <div
        data-testid={listTestId}
        className={cn(
          'overflow-y-auto rounded-2xl border border-line-subtle bg-surface',
          listClassName,
        )}
      >
        {loading ? (
          <div
            className={cn(
              'flex items-center justify-center',
              stateContainerClassName,
            )}
          >
            <Loader2 className="h-5 w-5 animate-spin text-accent-text" />
          </div>
        ) : loadError ? (
          <div
            className={cn(
              'flex flex-col items-center justify-center gap-2 px-4 text-center',
              stateContainerClassName,
            )}
          >
            <p className="text-xs text-danger-fg">{loadError}</p>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onRetry}
              className="h-7 text-xs"
            >
              重试
            </Button>
          </div>
        ) : recipients.length === 0 ? (
          <div
            className={cn(
              'flex flex-col items-center justify-center gap-1.5 px-4 text-center',
              stateContainerClassName,
            )}
          >
            <Users className="h-6 w-6 text-ink-muted/60" />
            <p className="text-xs font-medium text-ink-muted">
              {searchQuery.trim() ? emptySearchText : emptyListText}
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-line-subtle">
            {recipients.map((candidate) => {
              const isSelected = isRecipientSelected?.(candidate) ?? false;
              const canMessage = candidate.canMessage !== false;
              const relTag = getRelationshipTag(candidate);
              return (
                <li key={candidate.id}>
                  <button
                    type="button"
                    data-testid={getCandidateTestId?.(candidate)}
                    disabled={!canMessage}
                    onClick={() => onSelectRecipient(candidate)}
                    className={cn(
                      'flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition',
                      !canMessage
                        ? 'cursor-not-allowed bg-surface-subtle/60 opacity-65'
                        : isSelected
                          ? 'bg-accent-soft/70'
                          : 'hover:bg-surface-muted/60',
                    )}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <AvatarBadge
                        nickname={candidate.nickname}
                        seed={candidate.avatarSeed}
                        avatarUrl={candidate.avatarUrl}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                          <span className="min-w-0 truncate text-xs font-semibold text-ink-primary">
                            {candidate.nickname}
                          </span>
                          <UserIdentityBadges
                            isOfficial={candidate.isOfficial}
                            officialBadge={candidate.officialBadge}
                            isBot={candidate.isBot}
                            size="sm"
                          />
                          {relTag && (
                            <span className="rounded-full bg-surface-muted px-2 py-0.5 text-[10px] font-medium text-ink-secondary">
                              {relTag}
                            </span>
                          )}
                          {!canMessage && (
                            <span className="inline-flex items-center gap-0.5 rounded-full border border-warning-border/70 bg-warning-bg px-2 py-0.5 text-[10px] font-medium text-warning-fg">
                              <Lock className="h-2.5 w-2.5" />
                              暂不接收私信
                            </span>
                          )}
                        </div>
                        <p className="truncate text-[11px] text-ink-muted">
                          {!canMessage
                            ? candidate.dmBlockedReason || '对方暂不接收私信'
                            : candidate.bio || defaultBioText}
                        </p>
                      </div>
                    </div>
                    {canMessage ? (
                      renderTrailing?.(candidate, { isSelected, canMessage })
                    ) : (
                      <Lock className="h-3.5 w-3.5 shrink-0 text-ink-muted" />
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
