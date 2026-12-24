import type {
  ExecutionContext,
  ScheduledController,
} from '@cloudflare/workers-types';
import type { Bindings } from '../types';
import { runScheduledPostsBatch } from './scheduled-posts';
import { runTrendsSync } from './trends';

export const SCHEDULED_POSTS_CRON = '*/5 * * * *';
export const TRENDS_SYNC_CRON = '0 */4 * * *';

export interface ScheduledCronDeps {
  runTrends?: typeof runTrendsSync;
  runScheduledPosts?: typeof runScheduledPostsBatch;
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
    ctx.waitUntil(
      runPosts(env, {
        now: scheduledNow,
        executionCtx: ctx as ExecutionContext,
      }).catch((err) => {
        console.error('Scheduled posts batch publish failed:', err);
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
