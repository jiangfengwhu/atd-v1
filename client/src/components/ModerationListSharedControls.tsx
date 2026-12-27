import { Check, Copy, UserMinus, UserPlus } from 'lucide-react';
import { AvatarBadge } from '@/components/AvatarBadge';
import { OfficialBadge } from '@/components/OfficialBadge';
import { UserCandidateSearchPicker } from '@/components/UserCandidateSearchPicker';
import { Button } from '@/components/ui/button';
import type { MentionCandidateItem, ModerationListMemberItem } from '@/lib/api';
import { cn } from '@/lib/utils';

export interface ModerationListCopyLinkButtonProps {
  copied: boolean;
  onClick: () => void;
  idleLabel: string;
  copiedLabel: string;
  testId?: string;
  className?: string;
  iconClassName?: string;
}

export function ModerationListCopyLinkButton({
  copied,
  onClick,
  idleLabel,
  copiedLabel,
  testId,
  className,
  iconClassName = 'h-3 w-3',
}: ModerationListCopyLinkButtonProps) {
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      data-testid={testId}
      onClick={onClick}
      className={className}
    >
      {copied ? (
        <>
          <Check className={cn(iconClassName, 'text-success')} />
          {copiedLabel}
        </>
      ) : (
        <>
          <Copy className={iconClassName} />
          {idleLabel}
        </>
      )}
    </Button>
  );
}

export interface ModerationListMemberSearchPickerProps {
  query: string;
  onQueryChange: (query: string) => void;
  results: MentionCandidateItem[];
  searching: boolean;
  error: string | null;
  isCandidateMember: (candidateId: string) => boolean;
  memberBusyId: string | null;
  onAddMember: (candidate: MentionCandidateItem) => void;
  placeholder: string;
  loadingText: string;
  emptyText: string;
  inputTestId?: string;
  getAddButtonTestId?: (candidate: MentionCandidateItem) => string;
  searchIconClassName?: string;
  inputClassName?: string;
  listClassName?: string;
  rowClassName?: string;
  stateTextClassName?: string;
  actionButtonClassName?: string;
}

export function ModerationListMemberSearchPicker({
  query,
  onQueryChange,
  results,
  searching,
  error,
  isCandidateMember,
  memberBusyId,
  onAddMember,
  placeholder,
  loadingText,
  emptyText,
  inputTestId,
  getAddButtonTestId,
  searchIconClassName,
  inputClassName,
  listClassName,
  rowClassName,
  stateTextClassName,
  actionButtonClassName = 'h-6 shrink-0 px-2 text-[11px]',
}: ModerationListMemberSearchPickerProps) {
  return (
    <UserCandidateSearchPicker
      query={query}
      onQueryChange={onQueryChange}
      results={results}
      searching={searching}
      error={error}
      placeholder={placeholder}
      loadingText={loadingText}
      emptyText={emptyText}
      inputTestId={inputTestId}
      searchIconClassName={searchIconClassName}
      inputClassName={inputClassName}
      listClassName={listClassName}
      rowClassName={rowClassName}
      stateTextClassName={stateTextClassName}
      onSelectCandidate={(candidate) => {
        if (
          isCandidateMember(candidate.id) ||
          memberBusyId === `add:${candidate.id}`
        ) {
          return;
        }
        onAddMember(candidate);
      }}
      renderAction={(candidate) => {
        const alreadyIn = isCandidateMember(candidate.id);
        return (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={alreadyIn || memberBusyId === `add:${candidate.id}`}
            data-testid={getAddButtonTestId?.(candidate)}
            onClick={() => onAddMember(candidate)}
            className={actionButtonClassName}
          >
            <UserPlus className="h-3 w-3" />
            {alreadyIn ? '已在名单' : '添加'}
          </Button>
        );
      }}
    />
  );
}

export interface ModerationListMemberRowProps {
  member: ModerationListMemberItem;
  onOpenUser: (userId: string) => void;
  canRemove?: boolean;
  removing?: boolean;
  onRemove?: (member: ModerationListMemberItem) => void;
  showBio?: boolean;
  rowTestId?: string;
  removeButtonTestId?: string;
  rowClassName?: string;
  profileButtonClassName?: string;
  nicknameClassName?: string;
  removeButtonClassName?: string;
  removeIconClassName?: string;
}

export function ModerationListMemberRow({
  member,
  onOpenUser,
  canRemove = false,
  removing = false,
  onRemove,
  showBio = false,
  rowTestId,
  removeButtonTestId,
  rowClassName = 'flex items-center justify-between gap-2 rounded-lg border border-line-subtle bg-surface-subtle px-2.5 py-1.5',
  profileButtonClassName = 'flex min-w-0 items-center gap-2 text-left hover:underline',
  nicknameClassName = 'truncate text-xs font-medium text-ink-primary',
  removeButtonClassName = 'h-6 px-2 text-[11px] text-danger-fg hover:bg-danger-bg',
  removeIconClassName = 'h-3 w-3',
}: ModerationListMemberRowProps) {
  return (
    <li data-testid={rowTestId} className={rowClassName}>
      <button
        type="button"
        onClick={() => onOpenUser(member.id)}
        className={profileButtonClassName}
      >
        <AvatarBadge
          nickname={member.nickname}
          seed={member.avatarSeed}
          avatarUrl={member.avatarUrl}
          size="sm"
        />
        {showBio ? (
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <span className={nicknameClassName}>{member.nickname}</span>
              {member.isOfficial && (
                <OfficialBadge label={member.officialBadge} />
              )}
            </div>
            {member.bio && (
              <p className="truncate text-[11px] text-ink-muted">
                {member.bio}
              </p>
            )}
          </div>
        ) : (
          <>
            <span className={nicknameClassName}>{member.nickname}</span>
            {member.isOfficial && (
              <OfficialBadge label={member.officialBadge} />
            )}
          </>
        )}
      </button>

      {canRemove && onRemove && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={removing}
          data-testid={removeButtonTestId}
          onClick={() => onRemove(member)}
          className={removeButtonClassName}
        >
          <UserMinus className={removeIconClassName} />
          移除
        </Button>
      )}
    </li>
  );
}
