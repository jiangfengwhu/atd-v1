export interface BackgroundContext {
  readonly executionCtx: {
    waitUntil(promise: Promise<unknown>): void;
  };
}

export interface BackgroundOptions {
  awaitFallback?: boolean;
}

/**
 * Schedule non-critical async work to run after the HTTP response is sent.
 * Uses Cloudflare Workers' `executionCtx.waitUntil` when available and falls
 * back safely in test environments where `executionCtx` is unavailable.
 * All synchronous and asynchronous errors are caught and logged so background
 * failures never trigger unhandled promise rejections.
 */
export function runInBackground(
  c: BackgroundContext,
  task: () => Promise<unknown>,
  label = 'background-task',
  options?: BackgroundOptions,
): Promise<unknown> | undefined {
  const safePromise = Promise.resolve()
    .then(task)
    .catch((err) => {
      console.error(`[background:${label}] task failed:`, err);
    });

  let executionCtx: { waitUntil(promise: Promise<unknown>): void } | undefined;
  try {
    executionCtx = c.executionCtx;
  } catch {
    // executionCtx unavailable in unit-test environments without a 3rd fetch arg
  }

  if (executionCtx && typeof executionCtx.waitUntil === 'function') {
    executionCtx.waitUntil(safePromise);
    return undefined;
  }

  return options?.awaitFallback ? safePromise : undefined;
}
