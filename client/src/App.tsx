import * as React from 'react';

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
      className="flex min-h-screen items-center justify-center bg-[#F8FAFC] dark:bg-[#0B1120]"
    >
      <div className="h-6 w-6 animate-spin rounded-full border-2 border-slate-300 border-t-slate-700 dark:border-slate-700 dark:border-t-slate-200" />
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
    <React.Suspense fallback={<RouteFallback />}>
      {isAdminPath(pathname) ? <AdminPage /> : <CommunityPage />}
    </React.Suspense>
  );
}

export default App;
