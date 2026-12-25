import { Clock, Loader2, Lock, UserCheck, UserPlus } from 'lucide-react';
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

  return (
    <Button
      type="button"
      size={size}
      variant={isFollowing || resolvedRequested ? 'outline' : unfollowedVariant}
      data-testid={resolvedTestId}
      title={resolvedRequested ? '点击撤回关注申请' : undefined}
      disabled={Boolean(pending || disabled)}
      onClick={onClick}
      onKeyDown={handleKeyDown}
      className={className}
    >
      {pending && showPendingSpinner ? (
        <Loader2 className={cn(iconClassName, 'animate-spin')} />
      ) : isFollowing ? (
        <>
          <UserCheck className={iconClassName} />
          已关注
        </>
      ) : resolvedRequested ? (
        <>
          <Clock className={iconClassName} />
          {requestedLabel}
        </>
      ) : isPrivate ? (
        <>
          <Lock className={iconClassName} />
          {allowPrivateFollowBackLabel && followsYou ? '申请回关' : '申请关注'}
        </>
      ) : (
        <>
          <UserPlus className={iconClassName} />
          {followsYou ? '回关' : '关注'}
        </>
      )}
    </Button>
  );
}
