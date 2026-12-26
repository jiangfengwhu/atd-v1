import {
  Clock,
  Loader2,
  Lock,
  UserCheck,
  UserMinus,
  UserPlus,
} from 'lucide-react';
import type * as React from 'react';
import { Button, type ButtonProps } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export interface FollowActionButtonTestIds {
  following?: string;
  requested?: string;
  requestFollow?: string;
  follow?: string;
}

export interface FollowActionButtonProps {
  isFollowing: boolean;
  isRequested?: boolean;
  isPrivate?: boolean;
  followsYou?: boolean;
  pending?: boolean;
  disabled?: boolean;
  unfollowedVariant?: 'default' | 'gradient';
  showPendingSpinner?: boolean;
  stopKeyDownPropagation?: boolean;
  requestedLabel?: string;
  allowPrivateFollowBackLabel?: boolean;
  dataTestId?: string;
  testIdMap?: FollowActionButtonTestIds;
  size?: ButtonProps['size'];
  className?: string;
  iconClassName?: string;
  onClick?: React.MouseEventHandler<HTMLButtonElement>;
  onKeyDown?: React.KeyboardEventHandler<HTMLButtonElement>;
}

export function FollowActionButton({
  isFollowing,
  isRequested = false,
  isPrivate = false,
  followsYou = false,
  pending = false,
  disabled = false,
  unfollowedVariant = 'default',
  showPendingSpinner = true,
  stopKeyDownPropagation = true,
  requestedLabel = '已申请',
  allowPrivateFollowBackLabel = true,
  dataTestId,
  testIdMap,
  size = 'sm',
  className,
  iconClassName = 'h-3 w-3',
  onClick,
  onKeyDown,
}: FollowActionButtonProps) {
  const resolvedRequested = Boolean(!isFollowing && isRequested);
  const showSpinner = Boolean(pending && showPendingSpinner);
  const resolvedTestId =
    dataTestId ??
    (isFollowing
      ? testIdMap?.following
      : resolvedRequested
        ? testIdMap?.requested
        : isPrivate
          ? testIdMap?.requestFollow
          : testIdMap?.follow);

  const handleKeyDown: React.KeyboardEventHandler<HTMLButtonElement> = (e) => {
    if (stopKeyDownPropagation) {
      e.stopPropagation();
    }
    onKeyDown?.(e);
  };

  const labelContent = isFollowing ? (
    <span className="inline-grid items-center justify-items-center">
      <span className="follow-btn-following-default col-start-1 row-start-1 inline-flex items-center justify-center gap-1.5 transition-opacity duration-150">
        <UserCheck className={iconClassName} />
        已关注
      </span>
      <span
        aria-hidden="true"
        className="follow-btn-following-hover pointer-events-none col-start-1 row-start-1 inline-flex items-center justify-center gap-1.5 opacity-0 transition-opacity duration-150"
      >
        <UserMinus className={iconClassName} />
        取消关注
      </span>
    </span>
  ) : resolvedRequested ? (
    <span className="inline-flex items-center justify-center gap-1.5">
      <Clock className={iconClassName} />
      {requestedLabel}
    </span>
  ) : isPrivate ? (
    <span className="inline-flex items-center justify-center gap-1.5">
      <Lock className={iconClassName} />
      {allowPrivateFollowBackLabel && followsYou ? '申请回关' : '申请关注'}
    </span>
  ) : (
    <span className="inline-flex items-center justify-center gap-1.5">
      <UserPlus className={iconClassName} />
      {followsYou ? '回关' : '关注'}
    </span>
  );

  return (
    <Button
      type="button"
      size={size}
      variant={isFollowing || resolvedRequested ? 'outline' : unfollowedVariant}
      data-testid={resolvedTestId}
      aria-pressed={Boolean(isFollowing || resolvedRequested)}
      aria-busy={Boolean(pending)}
      title={resolvedRequested ? '点击撤回关注申请' : undefined}
      disabled={Boolean(pending || disabled)}
      onClick={onClick}
      onKeyDown={handleKeyDown}
      className={cn(
        'relative',
        isFollowing && 'follow-btn-following',
        className,
      )}
    >
      <span
        className={cn(
          'inline-flex items-center justify-center',
          showSpinner && 'opacity-0',
        )}
      >
        {labelContent}
      </span>
      {showSpinner && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex items-center justify-center"
        >
          <Loader2 className={cn(iconClassName, 'animate-spin')} />
        </span>
      )}
    </Button>
  );
}
