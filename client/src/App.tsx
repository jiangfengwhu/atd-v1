import * as React from 'react';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { NetworkStatusBanner } from '@/components/NetworkStatusBanner';
import { ToastProvider } from '@/components/ui/toast-context';

const AdminPage = React.lazy(() =>
  import('@/pages/AdminPage').then((m) => ({ default: m.AdminPage })),
);
const CommunityPage = React.lazy(() =>
  import('@/pages/CommunityPage').then((m) => ({ default: m.CommunityPage })),
);

function isAdminPath(pathname: string): boolean {
  return pathname === '/admin' || pathname === '/admin/';
}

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

  React.useEffect(() => {
    const onPopState = () => setPathname(window.location.pathname);
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  return (
    <>
      <NetworkStatusBanner />
      <ErrorBoundary variant="page" resetKeys={[pathname]}>
        <ToastProvider>
          <React.Suspense fallback={<RouteFallback />}>
            {isAdminPath(pathname) ? <AdminPage /> : <CommunityPage />}
          </React.Suspense>
        </ToastProvider>
      </ErrorBoundary>
    </>
  );
}

export default App;
