import type {
  ExecutionContext,
  ScheduledController,
} from '@cloudflare/workers-types';
import type { Bindings } from '../types';
import { runExpiredPollNotificationsBatch } from './polls';
import { runPostCleanupBatch } from './post-cleanup';
import { runScheduledPostsBatch } from './scheduled-posts';
import { runTrendsSync } from './trends';

export const SCHEDULED_POSTS_CRON = '*/5 * * * *';
export const POST_CLEANUP_CRON = '0 * * * *';

export interface ScheduledCronDeps {
  runTrends?: typeof runTrendsSync;
  runScheduledPosts?: typeof runScheduledPostsBatch;
  runExpiredPollNotifications?: typeof runExpiredPollNotificationsBatch;
  runPostCleanup?: typeof runPostCleanupBatch;
}

export function dispatchScheduledCron(
  controller: Pick<ScheduledController, 'cron' | 'scheduledTime'>,
  env: Bindings,
  ctx: Pick<ExecutionContext, 'waitUntil'>,
  deps?: ScheduledCronDeps,
): void {
  const scheduledNow = controller.scheduledTime
    ? new Date(controller.scheduledTime)
    : new Date();

  if (controller.cron === SCHEDULED_POSTS_CRON) {
    const runPosts = deps?.runScheduledPosts ?? runScheduledPostsBatch;
    const runExpiredPolls =
      deps?.runExpiredPollNotifications ?? runExpiredPollNotificationsBatch;
    ctx.waitUntil(
      runPosts(env, {
        now: scheduledNow,
        executionCtx: ctx as ExecutionContext,
      }).catch((err) => {
        console.error('Scheduled posts batch publish failed:', err);
      }),
    );
    ctx.waitUntil(
      runExpiredPolls(env, {
        now: scheduledNow,
        executionCtx: ctx as ExecutionContext,
      }).catch((err) => {
        console.error(
          'Scheduled expired poll notifications batch failed:',
          err,
        );
      }),
    );
    return;
  }

  if (controller.cron === POST_CLEANUP_CRON) {
    const runCleanup = deps?.runPostCleanup ?? runPostCleanupBatch;
    ctx.waitUntil(
      runCleanup(env, {
        now: scheduledNow,
        executionCtx: ctx as ExecutionContext,
      }).catch((err) => {
        console.error('Scheduled post cleanup batch failed:', err);
      }),
    );
    return;
  }

  const runTrends = deps?.runTrends ?? runTrendsSync;
  ctx.waitUntil(
    runTrends(env.DB, {
      triggerSource: 'cron',
      now: scheduledNow,
    }).catch((err) => {
      console.error('Scheduled trends sync failed:', err);
    }),
  );
}
