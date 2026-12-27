import { Compass } from 'lucide-react';
import type * as React from 'react';
import { Button, buttonVariants } from '@/components/ui/button';
import { handleClientNavigation } from '@/lib/routes';
import { cn } from '@/lib/utils';

export interface NotFoundAction {
  label: string;
  onClick: () => void;
  href?: string;
  variant?: 'default' | 'gradient' | 'outline' | 'ghost';
  icon?: React.ReactNode;
  testId?: string;
}

export interface NotFoundViewProps {
  title?: string;
  description?: string;
  currentPath?: string;
  density?: 'page' | 'panel';
  primaryAction?: NotFoundAction;
  secondaryActions?: readonly NotFoundAction[];
  testId?: string;
}

function NotFoundActionControl({
  action,
  size,
}: {
  action: NotFoundAction;
  size: 'default' | 'sm';
}) {
  const variant = action.variant ?? 'outline';
  if (action.href) {
    return (
      <a
        href={action.href}
        data-testid={action.testId}
        onClick={(e) => handleClientNavigation(e, action.onClick)}
        className={cn(buttonVariants({ variant, size }), 'gap-1.5')}
      >
        {action.icon}
        <span>{action.label}</span>
      </a>
    );
  }
  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      data-testid={action.testId}
      onClick={action.onClick}
      className="gap-1.5"
    >
      {action.icon}
      <span>{action.label}</span>
    </Button>
  );
}

export function NotFoundView({
  title = '页面未找到',
  description = '你访问的链接可能已失效、被移除，或路径拼写有误。',
  currentPath,
  density = 'page',
  primaryAction,
  secondaryActions = [],
  testId = 'not-found-view',
}: NotFoundViewProps) {
  const isPanel = density === 'panel';
  const buttonSize = isPanel ? 'sm' : 'default';
  const trimmedPath = currentPath?.trim();

  return (
    <section
      data-testid={testId}
      aria-labelledby="not-found-heading"
      className={cn(
        'flex flex-col items-center justify-center text-center',
        isPanel
          ? 'py-10 px-4 sm:py-12 sm:px-6'
          : 'rounded-2xl border border-line-subtle bg-surface px-6 py-16 shadow-card sm:px-10 sm:py-20',
      )}
    >
      <div
        className={cn(
          'flex items-center justify-center rounded-2xl bg-accent-soft text-accent-text',
          isPanel ? 'h-12 w-12' : 'h-14 w-14',
        )}
        aria-hidden="true"
      >
        <Compass className={cn(isPanel ? 'h-6 w-6' : 'h-7 w-7')} />
      </div>

      <span className="mt-4 inline-flex items-center rounded-full border border-line-subtle bg-surface-subtle px-2.5 py-0.5 font-mono text-xs font-semibold text-ink-muted">
        404
      </span>

      <h2
        id="not-found-heading"
        data-testid={`${testId}-title`}
        className={cn(
          'mt-3 font-bold text-ink-primary',
          isPanel ? 'text-lg' : 'text-xl sm:text-2xl',
        )}
      >
        {title}
      </h2>

      <p
        className={cn(
          'mt-2 max-w-md leading-relaxed text-ink-secondary',
          isPanel ? 'text-xs sm:text-sm' : 'text-sm',
        )}
      >
        {description}
      </p>

      {trimmedPath && (
        <div
          data-testid={`${testId}-path`}
          className="mt-4 max-w-full overflow-x-auto rounded-xl border border-line-subtle bg-surface-subtle px-3 py-1.5 font-mono text-xs text-ink-muted"
        >
          <span className="select-all break-all">{trimmedPath}</span>
        </div>
      )}

      {(primaryAction || secondaryActions.length > 0) && (
        <div
          className={cn(
            'flex flex-wrap items-center justify-center gap-2.5',
            isPanel ? 'mt-5' : 'mt-7',
          )}
        >
          {primaryAction && (
            <NotFoundActionControl
              action={{
                ...primaryAction,
                variant: primaryAction.variant ?? 'gradient',
              }}
              size={buttonSize}
            />
          )}
          {secondaryActions.map((action) => (
            <NotFoundActionControl
              key={action.testId ?? action.label}
              action={action}
              size={buttonSize}
            />
          ))}
        </div>
      )}
    </section>
  );
}
