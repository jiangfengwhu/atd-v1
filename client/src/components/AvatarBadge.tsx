import * as React from 'react';
import { cn, getAvatarGradient } from '@/lib/utils';

interface AvatarBadgeProps {
  nickname: string;
  seed: string;
  avatarUrl?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  loading?: 'lazy' | 'eager';
  className?: string;
}

const AVATAR_SIZE_PX: Record<NonNullable<AvatarBadgeProps['size']>, number> = {
  sm: 24,
  md: 32,
  lg: 40,
  xl: 80,
};

export function AvatarBadge({
  nickname,
  seed,
  avatarUrl,
  size = 'sm',
  loading = 'lazy',
  className,
}: AvatarBadgeProps) {
  const [imgError, setImgError] = React.useState(false);

  React.useEffect(() => {
    void avatarUrl;
    setImgError(false);
  }, [avatarUrl]);

  const initial = (nickname || 'U').trim().charAt(0).toUpperCase();
  const sizePx = AVATAR_SIZE_PX[size];
  const sizeClass =
    size === 'xl'
      ? 'h-20 w-20 text-2xl'
      : size === 'lg'
        ? 'h-10 w-10 text-sm'
        : size === 'md'
          ? 'h-8 w-8 text-xs'
          : 'h-6 w-6 text-[11px]';

  if (avatarUrl && !imgError) {
    return (
      <span
        className={cn(
          'inline-flex shrink-0 overflow-hidden rounded-full bg-surface-muted shadow-sm ring-1 ring-line-subtle',
          sizeClass,
          className,
        )}
      >
        <img
          src={avatarUrl}
          alt={nickname}
          width={sizePx}
          height={sizePx}
          loading={loading}
          decoding="async"
          onError={() => setImgError(true)}
          className="h-full w-full object-cover"
        />
      </span>
    );
  }

  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br font-bold text-white shadow-sm',
        getAvatarGradient(seed || nickname),
        sizeClass,
        className,
      )}
      aria-hidden="true"
    >
      {initial}
    </span>
  );
}
