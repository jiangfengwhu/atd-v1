/**
 * Determine whether a browser runtime error is known third-party or benign noise
 * (browser extensions, ResizeObserver loop warnings, cross-origin "Script error.").
 */
export function isClientNoiseError(message: string, stack = ''): boolean {
  const combined = `${message} ${stack}`.toLowerCase();
  return (
    combined.includes('chrome-extension://') ||
    combined.includes('moz-extension://') ||
    combined.includes('safari-extension://') ||
    combined.includes('resizeobserver loop') ||
    combined.includes('script error.')
  );
}
