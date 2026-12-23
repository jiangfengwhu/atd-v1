export function buildRetryImageUrl(url: string, retryCount: number): string {
  if (retryCount <= 0) {
    return url;
  }
  const trimmed = url.trim();
  if (!trimmed || trimmed.startsWith('data:') || trimmed.startsWith('blob:')) {
    return url;
  }
  const hashIndex = trimmed.indexOf('#');
  const base = hashIndex >= 0 ? trimmed.slice(0, hashIndex) : trimmed;
  const hash = hashIndex >= 0 ? trimmed.slice(hashIndex) : '';
  const separator = base.includes('?') ? '&' : '?';
  return `${base}${separator}_retry=${retryCount}${hash}`;
}
