import * as React from 'react';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { NetworkStatusBanner } from '@/components/NetworkStatusBanner';
import { ToastProvider } from '@/components/ui/toast-context';
import {
  applyBootAccessibilityAttributes,
  startAccessibilityBootSync,
} from '@/lib/accessibilityBoot';
import { APP_NAVIGATE_EVENT } from '@/lib/navigation';
import { matchSecondaryViewRoute } from '@/lib/secondaryViewRouteMatch';

function isAdminPath(pathname: string): boolean {
  return pathname === '/admin' || pathname === '/admin/';
}

function isSettingsPath(pathname: string): boolean {
  return pathname === '/settings' || pathname.startsWith('/settings/');
}

let communityPagePromise: Promise<{
  default: typeof import('@/pages/CommunityPage').CommunityPage;
}> | null = null;

function loadCommunityPage() {
  if (!communityPagePromise) {
    communityPagePromise = import('@/pages/CommunityPage')
      .then((m) => ({ default: m.CommunityPage }))
      .catch((err) => {
        communityPagePromise = null;
        throw err;
      });
  }
  return communityPagePromise;
}

if (typeof window !== 'undefined') {
  applyBootAccessibilityAttributes();
}

if (
  typeof window !== 'undefined' &&
  !isAdminPath(window.location.pathname) &&
  !isSettingsPath(window.location.pathname)
) {
  void loadCommunityPage().catch(() => {});
  const initialPathname = window.location.pathname;
  if (matchSecondaryViewRoute(initialPathname)) {
    void import('@/lib/secondaryViewRegistry')
      .then((m) => m.preloadSecondaryViewForPath(initialPathname))
      .catch(() => {});
  }
}

const CommunityPage = React.lazy(loadCommunityPage);
const AdminPage = React.lazy(() =>
  import('@/pages/AdminPage').then((m) => ({ default: m.AdminPage })),
);
const SettingsPage = React.lazy(() =>
  import('@/pages/SettingsPage').then((m) => ({ default: m.SettingsPage })),
);

function RouteFallback() {
  return (
    <div
      role="status"
      aria-busy="true"
      className="flex min-h-screen items-center justify-center bg-canvas"
    >
      <div className="h-6 w-6 animate-spin rounded-full border-2 border-line-strong border-t-ink-primary" />
    </div>
  );
}

export function App() {
  const [pathname, setPathname] = React.useState(
    () => window.location.pathname,
  );

  React.useEffect(() => startAccessibilityBootSync(), []);

  React.useEffect(() => {
    const syncPath = () => setPathname(window.location.pathname);
    window.addEventListener('popstate', syncPath);
    window.addEventListener(APP_NAVIGATE_EVENT, syncPath);
    return () => {
      window.removeEventListener('popstate', syncPath);
      window.removeEventListener(APP_NAVIGATE_EVENT, syncPath);
    };
  }, []);

  return (
    <>
      <NetworkStatusBanner />
      <ErrorBoundary variant="page" resetKeys={[pathname]}>
        <ToastProvider>
          <React.Suspense fallback={<RouteFallback />}>
            {isAdminPath(pathname) ? (
              <AdminPage />
            ) : isSettingsPath(pathname) ? (
              <SettingsPage pathname={pathname} />
            ) : (
              <CommunityPage />
            )}
          </React.Suspense>
        </ToastProvider>
      </ErrorBoundary>
    </>
  );
}
