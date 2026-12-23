import * as React from 'react';

export type NetworkBannerState = 'hidden' | 'offline' | 'reconnected';

export interface NetworkStatusSnapshot {
  isOnline: boolean;
  bannerState: NetworkBannerState;
}

const RECONNECTED_AUTO_HIDE_MS = 3_500;

type Listener = () => void;

class NetworkStatusStore {
  private isOnline: boolean =
    typeof navigator !== 'undefined' ? navigator.onLine !== false : true;
  private bannerState: NetworkBannerState = this.isOnline
    ? 'hidden'
    : 'offline';
  private snapshot: NetworkStatusSnapshot = {
    isOnline: this.isOnline,
    bannerState: this.bannerState,
  };
  private listeners = new Set<Listener>();
  private bound = false;
  private autoHideTimer: number | null = null;

  private emit() {
    this.snapshot = {
      isOnline: this.isOnline,
      bannerState: this.bannerState,
    };
    for (const listener of this.listeners) {
      try {
        listener();
      } catch (err) {
        console.error('NetworkStatusStore listener error:', err);
      }
    }
  }

  private clearAutoHideTimer() {
    if (this.autoHideTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.autoHideTimer);
      this.autoHideTimer = null;
    }
  }

  private handleOffline = () => {
    this.clearAutoHideTimer();
    this.isOnline = false;
    this.bannerState = 'offline';
    this.emit();
  };

  private handleOnline = () => {
    const wasOffline = !this.isOnline || this.bannerState === 'offline';
    this.clearAutoHideTimer();
    this.isOnline = true;
    if (wasOffline) {
      this.bannerState = 'reconnected';
      this.emit();
      if (typeof window !== 'undefined') {
        this.autoHideTimer = window.setTimeout(() => {
          this.autoHideTimer = null;
          if (this.isOnline && this.bannerState === 'reconnected') {
            this.bannerState = 'hidden';
            this.emit();
          }
        }, RECONNECTED_AUTO_HIDE_MS);
      }
    } else if (this.bannerState !== 'hidden') {
      this.bannerState = 'hidden';
      this.emit();
    }
  };

  private ensureBound() {
    if (
      this.bound ||
      typeof window === 'undefined' ||
      typeof window.addEventListener !== 'function'
    ) {
      return;
    }
    this.bound = true;
    window.addEventListener('online', this.handleOnline);
    window.addEventListener('offline', this.handleOffline);
  }

  getSnapshot = (): NetworkStatusSnapshot => {
    this.ensureBound();
    return this.snapshot;
  };

  subscribe = (listener: Listener): (() => void) => {
    this.ensureBound();
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  dismiss = () => {
    this.clearAutoHideTimer();
    if (this.bannerState !== 'hidden') {
      this.bannerState = 'hidden';
      this.emit();
    }
  };
}

export const networkStatusStore = new NetworkStatusStore();

export function useNetworkStatus(): NetworkStatusSnapshot & {
  dismiss: () => void;
} {
  const snapshot = React.useSyncExternalStore(
    networkStatusStore.subscribe,
    networkStatusStore.getSnapshot,
    networkStatusStore.getSnapshot,
  );
  return {
    ...snapshot,
    dismiss: networkStatusStore.dismiss,
  };
}
