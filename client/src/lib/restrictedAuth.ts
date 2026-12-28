import { ApiError } from '@/lib/apiClient';

export function isLoggedOutRestrictedError(err: unknown): err is ApiError {
  return (
    err instanceof ApiError &&
    err.status === 403 &&
    Boolean(err.data?.requiresAuth || err.data?.restrictedForLoggedOut)
  );
}

export function getLoggedOutRestrictedMessage(
  err: unknown,
  fallback: string,
): string {
  if (err instanceof ApiError && err.message.trim().length > 0) {
    return err.message.trim();
  }
  return fallback;
}
