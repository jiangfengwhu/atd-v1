import * as React from 'react';
import { type NetworkBannerState, useNetworkStatus } from '@/lib/networkStatus';

interface InlineBannerProps {
  bannerState: Exclude<NetworkBannerState, 'hidden'>;
  dismiss: () => void;
}

function InlineNetworkStatusBannerFallback({
  bannerState,
  dismiss,
}: InlineBannerProps) {
  const isOffline = bannerState === 'offline';

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="network-status-banner"
      data-network-state={bannerState}
      className="pointer-events-none fixed inset-x-0 top-3 z-50 flex justify-center px-4"
    >
      <div
        className={`pointer-events-auto flex items-center gap-2 rounded-full border bg-surface px-4 py-2 text-xs font-medium text-ink-primary shadow-lg ${
          isOffline ? 'border-warning-border/80' : 'border-success-border/80'
        }`}
      >
        <span>{isOffline ? '当前处于离线状态' : '网络已恢复连接'}</span>
        <button
          type="button"
          onClick={dismiss}
          aria-label="关闭网络状态提示"
          className="ml-1 inline-flex h-5 w-5 items-center justify-center rounded-full text-ink-muted"
        >
          ×
        </button>
      </div>
    </div>
  );
}

const LazyNetworkStatusBannerView = React.lazy(() =>
  import('./NetworkStatusBannerView')
    .then((m) => ({ default: m.NetworkStatusBannerView }))
    .catch(() => ({ default: InlineNetworkStatusBannerFallback })),
);

export function NetworkStatusBanner() {
  const { bannerState, dismiss } = useNetworkStatus();

  if (bannerState === 'hidden') {
    return null;
  }

  return (
    <React.Suspense
      fallback={
        <InlineNetworkStatusBannerFallback
          bannerState={bannerState}
          dismiss={dismiss}
        />
      }
    >
      <LazyNetworkStatusBannerView
        bannerState={bannerState}
        dismiss={dismiss}
      />
    </React.Suspense>
  );
}
