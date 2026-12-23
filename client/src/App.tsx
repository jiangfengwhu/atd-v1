import * as React from 'react';
import { ToastProvider } from '@/components/ui/toast';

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
    <ToastProvider>
      <React.Suspense fallback={<RouteFallback />}>
        {isAdminPath(pathname) ? <AdminPage /> : <CommunityPage />}
      </React.Suspense>
    </ToastProvider>
  );
}

export default App;
