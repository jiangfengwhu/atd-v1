import { Loader2, MoreHorizontal, Repeat2, Share2 } from 'lucide-react';
import * as React from 'react';
import {
  getLazyMenuErrorMessage,
  LazyMenuBoundary,
} from '@/components/LazyBoundaries';
import type { RepostMenuProps } from '@/components/RepostMenu';
import type { SafetyActionMenuProps } from '@/components/SafetyActionMenu';
import type { SharePostMenuProps } from '@/components/SharePostMenu';
import type { ShowToastFn } from '@/components/ui/toast';
import { cn } from '@/lib/utils';

const loadRepostMenu = () => import('@/components/RepostMenu');
const loadSharePostMenu = () => import('@/components/SharePostMenu');
const loadSafetyActionMenu = () => import('@/components/SafetyActionMenu');

const LazyRepostMenuComponent = React.lazy(() =>
  loadRepostMenu().then((m) => ({ default: m.RepostMenu })),
);
const LazySharePostMenuComponent = React.lazy(() =>
  loadSharePostMenu().then((m) => ({ default: m.SharePostMenu })),
);
const LazySafetyActionMenuComponent = React.lazy(() =>
  loadSafetyActionMenu().then((m) => ({ default: m.SafetyActionMenu })),
);

interface LazyActionMenuShellProps {
  ariaLabel: string;
  buttonClassName: string;
  title?: string;
  testId?: string;
  resetKeys?: ReadonlyArray<unknown>;
  onToast?: ShowToastFn;
  preload: () => Promise<unknown>;
  idleContent: React.ReactNode;
  loadingContent: React.ReactNode;
  renderMenu: () => React.ReactNode;
}

function LazyActionMenuShell({
  ariaLabel,
  buttonClassName,
  title,
  testId,
  resetKeys,
  onToast,
  preload,
  idleContent,
  loadingContent,
  renderMenu,
}: LazyActionMenuShellProps) {
  const [activated, setActivated] = React.useState(false);

  const handlePreload = () => {
    void preload().catch(() => {});
  };

  const idleButton = (
    <div className="relative inline-flex">
      <button
        type="button"
        data-testid={testId}
        aria-label={ariaLabel}
        aria-haspopup="menu"
        aria-expanded={false}
        title={title}
        onPointerEnter={handlePreload}
        onFocus={handlePreload}
        onClick={(e) => {
          e.stopPropagation();
          setActivated(true);
        }}
        className={buttonClassName}
      >
        {idleContent}
      </button>
    </div>
  );

  const loadingButton = (
    <div className="relative inline-flex">
      <button
        type="button"
        disabled
        aria-busy="true"
        data-testid={testId}
        aria-label={ariaLabel}
        aria-haspopup="menu"
        aria-expanded={false}
        title={title}
        onClick={(e) => e.stopPropagation()}
        className={cn(buttonClassName, 'cursor-wait opacity-80')}
      >
        {loadingContent}
      </button>
    </div>
  );

  if (!activated) {
    return idleButton;
  }

  return (
    <LazyMenuBoundary
      fallback={idleButton}
      resetKeys={resetKeys}
      onError={(_error, chunkError) => {
        setActivated(false);
        onToast?.(getLazyMenuErrorMessage(chunkError), 'error');
      }}
    >
      <React.Suspense fallback={loadingButton}>{renderMenu()}</React.Suspense>
    </LazyMenuBoundary>
  );
}

export type LazyRepostMenuProps = RepostMenuProps & {
  onToast?: ShowToastFn;
};

export function LazyRepostMenu(props: LazyRepostMenuProps) {
  const { onToast, ...menuProps } = props;
  const { post, triggerVariant = 'card' } = menuProps;
  const reposted = Boolean(post.repostedByMe);
  const isFollowersOnly = post.visibility === 'followers';
  const totalCount = (post.repostsCount ?? 0) + (post.quotesCount ?? 0);
  const ariaLabel = isFollowersOnly
    ? '仅关注者动态（不可转发，仅限仅关注者引用）'
    : reposted
      ? '已转发，打开转发菜单'
      : '转发';
  const buttonTitle = isFollowersOnly
    ? '仅关注者动态不支持转发，且不可公开引用'
    : (post.quoteDisabledReason ?? undefined);
  const buttonClassName = cn(
    triggerVariant === 'detail'
      ? 'inline-flex h-8 items-center gap-1.5 rounded-full border border-line-strong bg-surface px-3 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-muted hover:text-ink-primary'
      : 'relative z-[1] inline-flex items-center gap-1.5 rounded-full px-2 py-1 transition-colors',
    isFollowersOnly
      ? 'text-ink-muted hover:bg-surface-subtle hover:text-ink-secondary'
      : reposted
        ? triggerVariant === 'detail'
          ? 'border-success-border bg-success-bg font-semibold text-success-fg hover:bg-success-bg/80'
          : 'bg-success-bg font-semibold text-success-fg'
        : triggerVariant === 'detail'
          ? ''
          : 'hover:bg-success-bg hover:text-success-fg',
  );
  const iconClassName = triggerVariant === 'detail' ? 'h-3.5 w-3.5' : 'h-4 w-4';

  return (
    <LazyActionMenuShell
      ariaLabel={ariaLabel}
      buttonClassName={buttonClassName}
      title={buttonTitle}
      testId={`repost-trigger-${post.id}`}
      resetKeys={[post.id]}
      onToast={onToast}
      preload={loadRepostMenu}
      idleContent={
        <>
          <Repeat2 className={iconClassName} />
          <span className="tabular-nums">{totalCount}</span>
        </>
      }
      loadingContent={
        <>
          <Loader2 className={cn(iconClassName, 'animate-spin')} />
          <span className="tabular-nums">{totalCount}</span>
        </>
      }
      renderMenu={() => <LazyRepostMenuComponent {...menuProps} defaultOpen />}
    />
  );
}

export type LazySharePostMenuProps = SharePostMenuProps;

export function LazySharePostMenu(props: LazySharePostMenuProps) {
  const { post, triggerVariant = 'card', onToast } = props;
  const buttonClassName = cn(
    triggerVariant === 'detail'
      ? 'inline-flex h-8 items-center gap-1 rounded-full border border-line-strong bg-surface px-2.5 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-muted hover:text-ink-primary'
      : 'relative z-[1] inline-flex items-center gap-1.5 rounded-full px-2 py-1 transition-colors hover:bg-info-bg hover:text-info-fg',
  );
  const iconClassName = triggerVariant === 'detail' ? 'h-3.5 w-3.5' : 'h-4 w-4';

  return (
    <LazyActionMenuShell
      ariaLabel="分享"
      buttonClassName={buttonClassName}
      resetKeys={[post.id]}
      onToast={onToast}
      preload={loadSharePostMenu}
      idleContent={
        <>
          <Share2 className={iconClassName} />
          <span className="tabular-nums">{post.sharesCount ?? 0}</span>
        </>
      }
      loadingContent={
        <>
          <Loader2 className={cn(iconClassName, 'animate-spin')} />
          <span className="tabular-nums">{post.sharesCount ?? 0}</span>
        </>
      }
      renderMenu={() => <LazySharePostMenuComponent {...props} defaultOpen />}
    />
  );
}

export type LazySafetyActionMenuProps = SafetyActionMenuProps & {
  onToast?: ShowToastFn;
};

export function LazySafetyActionMenu(props: LazySafetyActionMenuProps) {
  const { onToast, ...menuProps } = props;
  const { ariaLabel = '更多操作', triggerTestId, triggerClassName } = menuProps;
  const buttonClassName = cn(
    'relative z-[1] inline-flex items-center justify-center rounded-full p-1.5 text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink-primary',
    triggerClassName,
  );

  return (
    <LazyActionMenuShell
      ariaLabel={ariaLabel}
      buttonClassName={buttonClassName}
      testId={triggerTestId}
      onToast={onToast}
      preload={loadSafetyActionMenu}
      idleContent={<MoreHorizontal className="h-4 w-4" />}
      loadingContent={<Loader2 className="h-4 w-4 animate-spin" />}
      renderMenu={() => (
        <LazySafetyActionMenuComponent {...menuProps} defaultOpen />
      )}
    />
  );
}
