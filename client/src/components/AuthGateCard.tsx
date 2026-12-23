import type * as React from 'react';
import { Button } from '@/components/ui/button';

export interface AuthGateCardProps {
  icon: React.ReactNode;
  title: string;
  description: string;
  onLogin: () => void;
  loginLabel?: string;
  secondaryAction?: {
    label: string;
    onClick: () => void;
  };
}

export function AuthGateCard({
  icon,
  title,
  description,
  onLogin,
  loginLabel = '立即登录',
  secondaryAction,
}: AuthGateCardProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-line-strong bg-surface/80 py-20 px-6 text-center">
      {icon}
      <h2 className="mt-4 text-lg font-bold text-ink-primary">{title}</h2>
      <p className="mt-1 text-xs text-ink-secondary">{description}</p>
      {secondaryAction ? (
        <div className="mt-5 flex items-center gap-2">
          <Button variant="gradient" onClick={onLogin}>
            {loginLabel}
          </Button>
          <Button variant="outline" onClick={secondaryAction.onClick}>
            {secondaryAction.label}
          </Button>
        </div>
      ) : (
        <Button variant="gradient" className="mt-5" onClick={onLogin}>
          {loginLabel}
        </Button>
      )}
    </div>
  );
}
