import { Loader2, RefreshCw, RotateCw, WifiOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { RealtimeConnectionStatus } from '@/lib/realtime';
import { cn } from '@/lib/utils';

export interface MessagesConnectionBannerProps {
  connectionStatus: RealtimeConnectionStatus;
  hasActivePeer: boolean;
  onReconnectNow: () => void;
  onRefreshMessages: () => void;
}

export function MessagesConnectionBanner({
  connectionStatus,
  hasActivePeer,
  onReconnectNow,
  onRefreshMessages,
}: MessagesConnectionBannerProps) {
  if (connectionStatus === 'connected' || connectionStatus === 'connecting') {
    return null;
  }

  const isOffline = connectionStatus === 'offline';
  const isReconnecting = connectionStatus === 'reconnecting';

  const statusMessage = isOffline
    ? '当前网络已离线，等待网络恢复后将自动重连'
    : isReconnecting
      ? '实时连接已断开，正在尝试重新连接...'
      : '实时连接已断开，新消息可能无法自动同步';

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="messages-reconnecting-banner"
      data-connection-status={connectionStatus}
      className={cn(
        'flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-xs font-medium',
        isOffline
          ? 'border-danger-border bg-danger-bg text-danger-fg'
          : 'border-warning-border bg-warning-bg text-warning-fg',
        hasActivePeer && 'mx-3 mt-2 md:mx-0 md:mt-0',
      )}
    >
      <div className="flex min-w-0 items-center gap-2">
        {isReconnecting ? (
          <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
        ) : (
          <WifiOff className="h-3.5 w-3.5 shrink-0" />
        )}
        <span>{statusMessage}</span>
      </div>
      {!isOffline && (
        <div className="flex shrink-0 items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            data-testid="messages-reconnect-now-button"
            onClick={onReconnectNow}
            className="h-7 gap-1 rounded-lg border-warning-border bg-surface/80 px-2.5 text-[11px] font-medium text-ink-primary hover:bg-surface"
          >
            <RotateCw className="h-3 w-3" />
            立即重连
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            data-testid="messages-refresh-now-button"
            onClick={onRefreshMessages}
            className="h-7 gap-1 rounded-lg border-warning-border bg-surface/80 px-2.5 text-[11px] font-medium text-ink-primary hover:bg-surface"
          >
            <RefreshCw className="h-3 w-3" />
            刷新消息
          </Button>
        </div>
      )}
    </div>
  );
}
