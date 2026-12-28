import { Home, Lock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { handleClientNavigation } from '@/lib/routes';
import { cn } from '@/lib/utils';

export interface LoggedOutRestrictedCardProps {
  title: string;
  description: string;
  onLogin: () => void;
  onGoHome?: () => void;
  loginButtonLabel?: string;
  homeLinkLabel?: string;
  testId?: string;
  loginButtonTestId?: string;
  homeLinkTestId?: string;
  dataErrorKind?: string;
  className?: string;
}

export function LoggedOutRestrictedCard({
  title,
  description,
  onLogin,
  onGoHome,
  loginButtonLabel = '立即登录',
  homeLinkLabel = '返回社区首页',
  testId,
  loginButtonTestId,
  homeLinkTestId,
  dataErrorKind,
  className,
}: LoggedOutRestrictedCardProps) {
  return (
    <section
      data-testid={testId}
      data-error-kind={dataErrorKind}
      className={cn(
        'flex flex-col items-center justify-center rounded-2xl border border-line-subtle bg-surface px-6 py-16 text-center shadow-card space-y-4',
        className,
      )}
    >
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-soft text-accent-text">
        <Lock className="h-5 w-5" aria-hidden="true" />
      </div>
      <div className="space-y-1.5">
        <h1 className="text-lg font-bold text-ink-primary">{title}</h1>
        <p className="max-w-sm text-sm text-ink-secondary">{description}</p>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2.5">
        <Button
          type="button"
          size="sm"
          data-testid={loginButtonTestId}
          onClick={onLogin}
          className="h-9 rounded-full px-5 text-xs font-semibold"
        >
          {loginButtonLabel}
        </Button>
        <a
          href="/"
          data-testid={homeLinkTestId}
          onClick={
            onGoHome ? (e) => handleClientNavigation(e, onGoHome) : undefined
          }
          className="inline-flex h-9 items-center justify-center gap-1.5 rounded-full border border-line-subtle bg-surface px-5 text-xs font-semibold text-ink-secondary transition-colors hover:bg-surface-subtle hover:text-ink-primary"
        >
          <Home className="h-3.5 w-3.5" aria-hidden="true" />
          {homeLinkLabel}
        </a>
      </div>
    </section>
  );
}
