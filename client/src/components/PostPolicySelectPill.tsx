import { AtSign, Globe, Lock, Quote, UserCheck, Users } from 'lucide-react';
import type { QuotePolicy, ReplyPolicy } from '@/lib/api';
import { QUOTE_POLICY_OPTIONS } from '@/lib/quotePolicy';
import { REPLY_POLICY_OPTIONS } from '@/lib/replyPolicy';
import { cn } from '@/lib/utils';

type PostPolicySelectVariant = 'pill' | 'field';

interface PostPolicySelectBaseProps {
  disabled?: boolean;
  testId: string;
  ariaLabel?: string;
  variant?: PostPolicySelectVariant;
  className?: string;
}

export type PostPolicySelectPillProps =
  | (PostPolicySelectBaseProps & {
      kind: 'reply';
      value: ReplyPolicy;
      onChange: (next: ReplyPolicy) => void;
    })
  | (PostPolicySelectBaseProps & {
      kind: 'quote';
      value: QuotePolicy;
      onChange: (next: QuotePolicy) => void;
    });

function getLabelToneClassName(
  props: PostPolicySelectPillProps,
  variant: PostPolicySelectVariant,
): string {
  if (props.kind === 'reply') {
    if (variant === 'pill') {
      return 'border-line-subtle';
    }
    if (props.value === 'none') {
      return 'border-warning-border bg-warning-bg/50 text-warning-fg';
    }
    if (props.value !== 'everyone') {
      return 'border-accent/40 bg-accent-soft/40 text-accent-text';
    }
    return 'border-line-subtle hover:bg-surface-subtle/60';
  }

  if (variant === 'pill') {
    if (props.value === 'followers') {
      return 'border-accent/40 bg-accent-soft/50 text-accent-text';
    }
    if (props.value === 'nobody') {
      return 'border-warning-border bg-warning-bg/60 text-warning-fg';
    }
    return 'border-line-subtle';
  }

  if (props.value === 'followers') {
    return 'border-accent/40 bg-accent-soft/40 text-accent-text';
  }
  if (props.value === 'nobody') {
    return 'border-warning-border bg-warning-bg/50 text-warning-fg';
  }
  return 'border-line-subtle hover:bg-surface-subtle/60';
}

function renderPolicyIcon(props: PostPolicySelectPillProps) {
  if (props.kind === 'reply') {
    if (props.value === 'everyone') {
      return (
        <Globe className="mr-1.5 h-3.5 w-3.5 shrink-0 text-ink-secondary" />
      );
    }
    if (props.value === 'following') {
      return <UserCheck className="mr-1.5 h-3.5 w-3.5 shrink-0 text-accent" />;
    }
    if (props.value === 'mentioned') {
      return <AtSign className="mr-1.5 h-3.5 w-3.5 shrink-0 text-accent" />;
    }
    return <Lock className="mr-1.5 h-3.5 w-3.5 shrink-0 text-warning-fg" />;
  }

  if (props.value === 'everyone') {
    return <Quote className="mr-1.5 h-3.5 w-3.5 shrink-0 text-ink-secondary" />;
  }
  if (props.value === 'followers') {
    return <Users className="mr-1.5 h-3.5 w-3.5 shrink-0 text-accent" />;
  }
  return <Lock className="mr-1.5 h-3.5 w-3.5 shrink-0 text-warning-fg" />;
}

export function PostPolicySelectPill(props: PostPolicySelectPillProps) {
  const { disabled = false, testId, variant = 'pill', className } = props;
  const ariaLabel =
    props.ariaLabel ?? (props.kind === 'reply' ? '评论权限' : '引用权限');

  const labelBaseClassName =
    variant === 'field'
      ? 'relative flex w-full items-center rounded-xl border bg-surface px-2.5 py-2 text-xs font-medium text-ink-primary transition focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/20'
      : 'relative inline-flex shrink-0 items-center rounded-full border bg-surface pl-2.5 pr-2 py-1.5 text-xs font-medium text-ink-primary transition hover:bg-surface-subtle focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/20';

  const selectClassName =
    variant === 'field'
      ? 'w-full cursor-pointer bg-transparent text-xs font-medium text-ink-primary focus:outline-none disabled:cursor-not-allowed disabled:opacity-50'
      : 'cursor-pointer bg-transparent pr-1 text-xs font-medium text-ink-primary focus:outline-none disabled:cursor-not-allowed disabled:opacity-50';

  const options =
    props.kind === 'reply' ? REPLY_POLICY_OPTIONS : QUOTE_POLICY_OPTIONS;

  return (
    <label
      className={cn(
        labelBaseClassName,
        getLabelToneClassName(props, variant),
        className,
      )}
    >
      {renderPolicyIcon(props)}
      <select
        aria-label={ariaLabel}
        data-testid={testId}
        value={props.value}
        onChange={(e) => {
          if (props.kind === 'reply') {
            props.onChange(e.target.value as ReplyPolicy);
          } else {
            props.onChange(e.target.value as QuotePolicy);
          }
        }}
        disabled={disabled}
        className={selectClassName}
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </label>
  );
}
