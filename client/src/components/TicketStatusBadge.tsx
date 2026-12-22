import { Badge, type BadgeProps } from '@/components/ui/badge';
import type { FeedbackTicketStatus } from '@/lib/api';
import { cn } from '@/lib/utils';

export const TICKET_STATUS_META: Record<
  FeedbackTicketStatus,
  {
    label: string;
    variant: NonNullable<BadgeProps['variant']>;
    dotClass: string;
  }
> = {
  pending: {
    label: '待处理',
    variant: 'warning',
    dotClass: 'bg-warning',
  },
  confirmed: {
    label: '已确认',
    variant: 'info',
    dotClass: 'bg-info',
  },
  in_progress: {
    label: '处理中',
    variant: 'mention',
    dotClass: 'bg-mention',
  },
  launched: {
    label: '已上线',
    variant: 'success',
    dotClass: 'bg-success',
  },
  closed: {
    label: '已关闭',
    variant: 'neutral',
    dotClass: 'bg-ink-muted',
  },
};

interface TicketStatusBadgeProps {
  status: FeedbackTicketStatus;
  prefix?: string;
  testId?: string;
  className?: string;
}

export function TicketStatusBadge({
  status,
  prefix = '反馈工单 · ',
  testId = 'post-ticket-status',
  className,
}: TicketStatusBadgeProps) {
  const meta = TICKET_STATUS_META[status] ?? TICKET_STATUS_META.pending;
  return (
    <Badge
      variant={meta.variant}
      data-testid={testId}
      data-ticket-status={status}
      className={cn('gap-1.5 px-2', className)}
    >
      <span className={cn('h-1.5 w-1.5 rounded-full', meta.dotClass)} />
      <span>
        {prefix}
        {meta.label}
      </span>
    </Badge>
  );
}
