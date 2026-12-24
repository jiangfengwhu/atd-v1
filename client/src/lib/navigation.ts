export const APP_NAVIGATE_EVENT = 'app:navigate';

export function navigateToPath(
  path: string,
  options?: { replace?: boolean },
): void {
  if (typeof window === 'undefined') return;
  const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  if (current !== path) {
    if (options?.replace) {
      window.history.replaceState(null, '', path);
    } else {
      window.history.pushState(null, '', path);
    }
  }
  window.dispatchEvent(new CustomEvent(APP_NAVIGATE_EVENT, { detail: path }));
}
