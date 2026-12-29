import type * as React from 'react';
import { cn } from '@/lib/utils';

const SKELETON_PULSE = 'animate-pulse motion-reduce:animate-none';
const DEFAULT_POST_HEIGHTS = [120, 156, 112] as const;

export interface PostCardSkeletonListProps
  extends React.HTMLAttributes<HTMLDivElement> {
  count?: number;
  heights?: readonly number[];
  label?: string;
  'data-testid'?: string;
}

export function PostCardSkeletonList({
  count = 3,
  heights,
  label = '正在加载动态...',
  className,
  ...props
}: PostCardSkeletonListProps) {
  const resolvedItems =
    heights && heights.length > 0
      ? heights.map((height, order) => ({
          id: `post-skeleton-h-${order}-${height}`,
          height,
        }))
      : Array.from({ length: Math.max(1, count) }, (_, order) => {
          const height =
            DEFAULT_POST_HEIGHTS[order % DEFAULT_POST_HEIGHTS.length];
          return {
            id: `post-skeleton-c-${order}-${height}`,
            height,
          };
        });

  return (
    <div
      role="status"
      aria-busy="true"
      className={cn('space-y-2.5', className)}
      {...props}
    >
      <span className="sr-only">{label}</span>
      {resolvedItems.map((item) => (
        <div
          key={item.id}
          aria-hidden="true"
          className="overflow-hidden rounded-2xl border border-line-subtle bg-surface p-4 shadow-card"
        >
          <div className="flex items-center gap-3">
            <div
              className={cn(
                'h-8 w-8 shrink-0 rounded-full bg-surface-muted',
                SKELETON_PULSE,
              )}
            />
            <div className="flex-1 space-y-1.5">
              <div
                className={cn(
                  'h-3.5 w-28 rounded bg-surface-muted',
                  SKELETON_PULSE,
                )}
              />
              <div
                className={cn(
                  'h-2.5 w-20 rounded bg-surface-subtle',
                  SKELETON_PULSE,
                )}
              />
            </div>
          </div>
          <div
            className={cn(
              'mt-3 h-3.5 w-3/4 rounded bg-surface-muted',
              SKELETON_PULSE,
            )}
          />
          <div
            className={cn(
              'mt-3 w-full rounded-xl bg-surface-subtle',
              SKELETON_PULSE,
            )}
            style={{ height: `${item.height}px` }}
          />
        </div>
      ))}
    </div>
  );
}

export interface PostDetailSkeletonProps
  extends React.HTMLAttributes<HTMLDivElement> {
  label?: string;
  'data-testid'?: string;
}

export function PostDetailSkeleton({
  label = '正在加载动态详情...',
  className,
  ...props
}: PostDetailSkeletonProps) {
  return (
    <div
      role="status"
      aria-busy="true"
      className={cn('space-y-4', className)}
      {...props}
    >
      <span className="sr-only">{label}</span>
      <div
        aria-hidden="true"
        className="overflow-hidden rounded-2xl border border-line-subtle bg-surface p-5 shadow-card"
      >
        <div className="flex items-center gap-3">
          <div
            className={cn(
              'h-10 w-10 shrink-0 rounded-full bg-surface-muted',
              SKELETON_PULSE,
            )}
          />
          <div className="flex-1 space-y-2">
            <div
              className={cn(
                'h-4 w-36 rounded bg-surface-muted',
                SKELETON_PULSE,
              )}
            />
            <div
              className={cn(
                'h-3 w-24 rounded bg-surface-subtle',
                SKELETON_PULSE,
              )}
            />
          </div>
        </div>

        <div className="mt-4 space-y-2.5">
          <div
            className={cn(
              'h-4 w-full rounded bg-surface-muted',
              SKELETON_PULSE,
            )}
          />
          <div
            className={cn(
              'h-4 w-11/12 rounded bg-surface-muted',
              SKELETON_PULSE,
            )}
          />
          <div
            className={cn('h-4 w-2/3 rounded bg-surface-muted', SKELETON_PULSE)}
          />
        </div>

        <div
          className={cn(
            'mt-4 h-44 w-full rounded-xl bg-surface-subtle',
            SKELETON_PULSE,
          )}
        />

        <div className="mt-4 flex items-center gap-4 border-t border-line-subtle pt-3.5">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={`detail-action-skeleton-${idx}`}
              className={cn(
                'h-6 w-14 rounded-full bg-surface-muted',
                SKELETON_PULSE,
              )}
            />
          ))}
        </div>
      </div>

      <div
        aria-hidden="true"
        className="space-y-3 rounded-2xl border border-line-subtle bg-surface p-5 shadow-card"
      >
        <div
          className={cn('h-4 w-24 rounded bg-surface-muted', SKELETON_PULSE)}
        />
        {[0, 1].map((idx) => (
          <div
            key={`detail-comment-skeleton-${idx}`}
            className="flex items-start gap-3 border-t border-line-subtle pt-3 first:border-t-0 first:pt-0"
          >
            <div
              className={cn(
                'h-8 w-8 shrink-0 rounded-full bg-surface-muted',
                SKELETON_PULSE,
              )}
            />
            <div className="flex-1 space-y-2">
              <div
                className={cn(
                  'h-3.5 w-28 rounded bg-surface-muted',
                  SKELETON_PULSE,
                )}
              />
              <div
                className={cn(
                  'h-3 w-5/6 rounded bg-surface-subtle',
                  SKELETON_PULSE,
                )}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export interface NotificationListSkeletonProps
  extends React.HTMLAttributes<HTMLDivElement> {
  count?: number;
  label?: string;
  'data-testid'?: string;
}

export function NotificationListSkeleton({
  count = 5,
  label = '正在加载通知...',
  className,
  ...props
}: NotificationListSkeletonProps) {
  const rows = Array.from({ length: Math.max(1, count) }, (_, idx) => idx);

  return (
    <div
      role="status"
      aria-busy="true"
      className={cn('space-y-2.5', className)}
      {...props}
    >
      <span className="sr-only">{label}</span>
      {rows.map((idx) => (
        <div
          key={`notification-skeleton-${idx}`}
          aria-hidden="true"
          className="rounded-2xl border border-line-subtle bg-surface p-4 shadow-card"
        >
          <div className="flex items-start gap-3">
            <div
              className={cn(
                'h-9 w-9 shrink-0 rounded-full bg-surface-muted',
                SKELETON_PULSE,
              )}
            />
            <div className="min-w-0 flex-1 space-y-2">
              <div
                className={cn(
                  'h-3.5 w-3/4 rounded bg-surface-muted',
                  SKELETON_PULSE,
                )}
              />
              <div
                className={cn(
                  'h-3 w-1/2 rounded bg-surface-subtle',
                  SKELETON_PULSE,
                )}
              />
              <div
                className={cn(
                  'h-2.5 w-20 rounded bg-surface-subtle',
                  SKELETON_PULSE,
                )}
              />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export interface ListCardSkeletonProps
  extends React.HTMLAttributes<HTMLDivElement> {
  count?: number;
  variant?: 'card' | 'detail';
  label?: string;
  'data-testid'?: string;
}

export function ListCardSkeleton({
  count = 3,
  variant = 'card',
  label = '正在加载列表...',
  className,
  ...props
}: ListCardSkeletonProps) {
  const rows = Array.from({ length: Math.max(1, count) }, (_, idx) => idx);

  return (
    <div
      role="status"
      aria-busy="true"
      className={cn('space-y-3', className)}
      {...props}
    >
      <span className="sr-only">{label}</span>
      {variant === 'detail' && (
        <div
          aria-hidden="true"
          className="rounded-2xl border border-line-subtle bg-surface p-5 shadow-card"
        >
          <div className="flex items-start gap-3">
            <div
              className={cn(
                'h-11 w-11 shrink-0 rounded-2xl bg-surface-muted',
                SKELETON_PULSE,
              )}
            />
            <div className="min-w-0 flex-1 space-y-2">
              <div
                className={cn(
                  'h-5 w-48 rounded bg-surface-muted',
                  SKELETON_PULSE,
                )}
              />
              <div
                className={cn(
                  'h-3.5 w-3/4 rounded bg-surface-subtle',
                  SKELETON_PULSE,
                )}
              />
              <div className="flex items-center gap-3 pt-1">
                <div
                  className={cn(
                    'h-3 w-20 rounded bg-surface-subtle',
                    SKELETON_PULSE,
                  )}
                />
                <div
                  className={cn(
                    'h-3 w-24 rounded bg-surface-subtle',
                    SKELETON_PULSE,
                  )}
                />
              </div>
            </div>
          </div>
        </div>
      )}
      {rows.map((idx) => (
        <div
          key={`list-card-skeleton-${idx}`}
          aria-hidden="true"
          className="rounded-2xl border border-line-subtle bg-surface p-4 shadow-card"
        >
          <div className="flex items-center gap-3">
            <div
              className={cn(
                'h-9 w-9 shrink-0 rounded-full bg-surface-muted',
                SKELETON_PULSE,
              )}
            />
            <div className="min-w-0 flex-1 space-y-2">
              <div
                className={cn(
                  'h-3.5 w-36 rounded bg-surface-muted',
                  SKELETON_PULSE,
                )}
              />
              <div
                className={cn(
                  'h-3 w-56 max-w-full rounded bg-surface-subtle',
                  SKELETON_PULSE,
                )}
              />
            </div>
            <div
              className={cn(
                'hidden h-7 w-16 shrink-0 rounded-full bg-surface-muted sm:block',
                SKELETON_PULSE,
              )}
            />
          </div>
        </div>
      ))}
    </div>
  );
}
