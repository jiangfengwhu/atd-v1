import { BotBadge } from '@/components/BotBadge';
import { OfficialBadge } from '@/components/OfficialBadge';
import { cn } from '@/lib/utils';

export type IdentityBadgeSize = 'sm' | 'md' | 'lg';

export interface UserIdentityBadgesProps {
  isOfficial?: boolean;
  officialBadge?: string;
  isBot?: boolean;
  size?: IdentityBadgeSize;
  officialSize?: IdentityBadgeSize;
  botSize?: IdentityBadgeSize;
  className?: string;
}

export function UserIdentityBadges({
  isOfficial,
  officialBadge,
  isBot,
  size = 'sm',
  officialSize,
  botSize,
  className,
}: UserIdentityBadgesProps) {
  if (!isOfficial && !isBot) {
    return null;
  }

  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1 align-middle',
        className,
      )}
    >
      {isOfficial && (
        <OfficialBadge label={officialBadge} size={officialSize ?? size} />
      )}
      {isBot && <BotBadge size={botSize ?? size} />}
    </span>
  );
}
