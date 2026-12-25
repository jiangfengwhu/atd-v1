import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  requestPollAuthContinuation,
  selectPollOptionId,
} from '@/components/PostPollCard';
import {
  executeFollowToggle,
  type UseFollowToggleOptions,
} from '@/hooks/useFollowToggle';
import {
  createAuthGuardedRepostHandler,
  createAuthGuardedToggleHandler,
  type UsePostActionsOptions,
} from '@/hooks/usePostActions';
import type { UserProfile } from '@/lib/api';
import {
  AUTH_PROMPT_CONTEXTS,
  type AuthPromptContext,
  DEFAULT_ADD_ACCOUNT_DIALOG_COPY,
  DEFAULT_CONTEXT_LOGIN_DESCRIPTION,
  DEFAULT_LOGIN_DIALOG_COPY,
  resolveAuthDialogCopy,
} from '@/lib/authPrompt';

const MOCK_USER: UserProfile = {
  id: 'user-1',
  email: 'user1@example.com',
  nickname: '测试用户',
  avatarSeed: 'seed-1',
  avatarUrl: '',
  bio: '',
  isOfficial: false,
  isPrivate: false,
  createdAt: '2026-06-15T12:00:00.000Z',
};

function collectTsFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectTsFiles(fullPath));
    } else if (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) {
      results.push(fullPath);
    }
  }
  return results;
}

describe('resolveAuthDialogCopy', () => {
  it('returns default copy for login mode without context', () => {
    assert.deepEqual(resolveAuthDialogCopy('login'), {
      title: DEFAULT_LOGIN_DIALOG_COPY.title,
      description: DEFAULT_LOGIN_DIALOG_COPY.description,
      hasContext: false,
    });
    assert.deepEqual(resolveAuthDialogCopy('login', null), {
      title: DEFAULT_LOGIN_DIALOG_COPY.title,
      description: DEFAULT_LOGIN_DIALOG_COPY.description,
      hasContext: false,
    });
  });

  it('returns contextual copy for login mode when promptContext is provided', () => {
    assert.deepEqual(
      resolveAuthDialogCopy('login', AUTH_PROMPT_CONTEXTS.like),
      {
        title: AUTH_PROMPT_CONTEXTS.like.title,
        description: AUTH_PROMPT_CONTEXTS.like.description,
        hasContext: true,
      },
    );

    assert.deepEqual(
      resolveAuthDialogCopy('login', { title: '登录后继续操作' }),
      {
        title: '登录后继续操作',
        description: DEFAULT_CONTEXT_LOGIN_DESCRIPTION,
        hasContext: true,
      },
    );
  });

  it('always preserves add-account copy in add mode even if promptContext is passed', () => {
    assert.deepEqual(
      resolveAuthDialogCopy('add', AUTH_PROMPT_CONTEXTS.follow),
      {
        title: DEFAULT_ADD_ACCOUNT_DIALOG_COPY.title,
        description: DEFAULT_ADD_ACCOUNT_DIALOG_COPY.description,
        hasContext: false,
      },
    );
  });
});

describe('usePostActions auth continuation', () => {
  it('passes continuation closure and like/bookmark context, and executes after login without stale currentUser block', async () => {
    let capturedAction: (() => void) | undefined;
    let capturedContext: AuthPromptContext | undefined;
    let likeApiCalls = 0;
    let optimisticCalls = 0;
    const toggledResults: Array<{
      postId: string;
      liked: boolean;
      likesCount: number;
    }> = [];

    const optionsRef = {
      current: {
        currentUser: null,
        onRequireAuth: (action?: () => void, context?: AuthPromptContext) => {
          capturedAction = action;
          capturedContext = context;
        },
        onLikeOptimistic: () => {
          optimisticCalls += 1;
          return undefined;
        },
        onLikeToggled: (postId, result) => {
          toggledResults.push({ postId, ...result });
        },
      } satisfies UsePostActionsOptions,
    };
    const inFlightRef = { current: new Set<string>() };

    const handleLike = createAuthGuardedToggleHandler({
      inFlightRef,
      optionsRef,
      onOptimistic: (opts, postId) => opts.onLikeOptimistic?.(postId),
      request: async () => {
        likeApiCalls += 1;
        return { liked: true, likesCount: 4 };
      },
      onSuccess: (opts, postId, res) => {
        opts.onLikeToggled?.(postId, res);
      },
      fallbackErrorMessage: '点赞失败，请稍后重试',
      authPromptContext: AUTH_PROMPT_CONTEXTS.like,
    });

    await handleLike('post-1');
    assert.equal(likeApiCalls, 0);
    assert.equal(optimisticCalls, 0);
    assert.deepEqual(capturedContext, AUTH_PROMPT_CONTEXTS.like);
    assert.equal(typeof capturedAction, 'function');

    // Simulate AuthDialog onSuccess firing immediately before React re-renders currentUser
    capturedAction?.();
    await new Promise((resolve) => setTimeout(resolve, 0));

    assert.equal(likeApiCalls, 1);
    assert.equal(optimisticCalls, 1);
    assert.deepEqual(toggledResults, [
      { postId: 'post-1', liked: true, likesCount: 4 },
    ]);
    assert.equal(inFlightRef.current.size, 0);
  });

  it('passes continuation closure and repost context, and executes repost after login', async () => {
    let capturedAction: (() => void) | undefined;
    let capturedContext: AuthPromptContext | undefined;
    let repostApiCalls = 0;
    const optimisticCalls: Array<{
      postId: string;
      currentlyReposted: boolean;
    }> = [];
    const toggledResults: Array<{
      postId: string;
      reposted: boolean;
      repostsCount: number;
      quotesCount: number;
    }> = [];

    const optionsRef: { current: UsePostActionsOptions } = {
      current: {
        currentUser: null,
        onRequireAuth: (action?: () => void, context?: AuthPromptContext) => {
          capturedAction = action;
          capturedContext = context;
        },
        onRepostOptimistic: (postId, currentlyReposted) => {
          optimisticCalls.push({ postId, currentlyReposted });
          return undefined;
        },
        onRepostToggled: (postId, result) => {
          toggledResults.push({ postId, ...result });
        },
      },
    };
    const inFlightRef = { current: new Set<string>() };

    const handleRepost = createAuthGuardedRepostHandler({
      inFlightRef,
      optionsRef,
      repostPost: async () => {
        repostApiCalls += 1;
        return { reposted: true, repostsCount: 2, quotesCount: 0 };
      },
      unrepostPost: async () => {
        throw new Error('unrepostPost should not be called');
      },
    });

    await handleRepost('post-9', false);
    assert.equal(repostApiCalls, 0);
    assert.deepEqual(capturedContext, AUTH_PROMPT_CONTEXTS.repost);
    assert.equal(typeof capturedAction, 'function');

    // Update optionsRef to simulate logged-in user and invoke continuation
    optionsRef.current = { ...optionsRef.current, currentUser: MOCK_USER };
    capturedAction?.();
    await new Promise((resolve) => setTimeout(resolve, 0));

    assert.equal(repostApiCalls, 1);
    assert.deepEqual(optimisticCalls, [
      { postId: 'post-9', currentlyReposted: false },
    ]);
    assert.deepEqual(toggledResults, [
      { postId: 'post-9', reposted: true, repostsCount: 2, quotesCount: 0 },
    ]);
    assert.equal(inFlightRef.current.size, 0);
  });
});

describe('executeFollowToggle auth continuation', () => {
  it('passes follow continuation closure and prompt context when guest clicks follow', async () => {
    let capturedAction: (() => void) | undefined;
    let capturedContext: AuthPromptContext | undefined;
    let apiCalls = 0;
    let optimisticCalls = 0;
    const invalidated: string[] = [];
    const toasts: string[] = [];
    const inFlight = new Set<string>();

    let latestOptions: UseFollowToggleOptions = {
      currentUser: null,
      onRequireAuth: (action?: () => void, context?: AuthPromptContext) => {
        capturedAction = action;
        capturedContext = context;
      },
      onToast: (message) => {
        toasts.push(message);
      },
    };

    let successFollowing: boolean | null = null;
    await executeFollowToggle(
      {
        targetId: 'author-42',
        prevFollowing: false,
        prevRequested: false,
        onOptimistic: () => {
          optimisticCalls += 1;
        },
        onSuccess: (res) => {
          successFollowing = res.following;
        },
      },
      latestOptions,
      inFlight,
      undefined,
      {
        getLatestOptions: () => latestOptions,
        invalidateHoverCardCache: (id) => {
          if (id) invalidated.push(id);
        },
        toggleFollowApi: async () => {
          apiCalls += 1;
          return {
            ok: true,
            following: true,
            followersCount: 10,
            followingCount: 3,
          };
        },
      },
    );

    assert.equal(apiCalls, 0);
    assert.equal(optimisticCalls, 0);
    assert.deepEqual(capturedContext, AUTH_PROMPT_CONTEXTS.follow);
    assert.equal(typeof capturedAction, 'function');

    // Simulate login completion and run continuation closure
    latestOptions = { ...latestOptions, currentUser: MOCK_USER };
    capturedAction?.();
    await new Promise((resolve) => setTimeout(resolve, 0));

    assert.equal(apiCalls, 1);
    assert.equal(optimisticCalls, 1);
    assert.equal(successFollowing, true);
    assert.deepEqual(invalidated, ['author-42']);
    assert.deepEqual(toasts, []);
    assert.equal(inFlight.size, 0);
  });
});

describe('PostPollCard auth continuation helpers', () => {
  it('passes single-vote continuation and pollVoteSingle context', () => {
    let capturedAction: (() => void) | undefined;
    let capturedContext: AuthPromptContext | undefined;
    let voted = false;

    requestPollAuthContinuation({
      mode: 'single-vote',
      onRequireAuth: (action, context) => {
        capturedAction = action;
        capturedContext = context;
      },
      onContinue: () => {
        voted = true;
      },
    });

    assert.deepEqual(capturedContext, AUTH_PROMPT_CONTEXTS.pollVoteSingle);
    assert.equal(voted, false);
    capturedAction?.();
    assert.equal(voted, true);
  });

  it('passes multi-select continuation and retains selected option idempotently', () => {
    let capturedAction: (() => void) | undefined;
    let capturedContext: AuthPromptContext | undefined;
    let selectedIds: string[] = [];

    requestPollAuthContinuation({
      mode: 'multi-select',
      onRequireAuth: (action, context) => {
        capturedAction = action;
        capturedContext = context;
      },
      onContinue: () => {
        selectedIds = selectPollOptionId(selectedIds, 'opt-2');
      },
    });

    assert.deepEqual(capturedContext, AUTH_PROMPT_CONTEXTS.pollSelectMultiple);
    assert.deepEqual(selectedIds, []);
    capturedAction?.();
    assert.deepEqual(selectedIds, ['opt-2']);
    // Idempotent if called again for same option
    assert.deepEqual(selectPollOptionId(selectedIds, 'opt-2'), ['opt-2']);
  });

  it('falls back to toast when onRequireAuth is not provided', () => {
    const toasts: string[] = [];
    requestPollAuthContinuation({
      mode: 'single-vote',
      onToast: (msg) => toasts.push(msg),
      onContinue: () => {
        throw new Error('should not continue without auth handler');
      },
    });
    assert.deepEqual(toasts, ['请先登录后再参与投票']);
  });
});

describe('auth callback contract integrity', () => {
  it('has no zero-argument onRequireAuth signatures or parameter-dropping wrappers in client/src', () => {
    const clientSrcDir = path.resolve(process.cwd(), 'client/src');
    const files = collectTsFiles(clientSrcDir);
    const forbiddenPatterns = [
      /onRequireAuth\??\s*:\s*\(\)\s*=>\s*void/,
      /\bhandleRequireAuth\b/,
      /\bhandleProfileRequireAuth\b/,
      /\bonHandleRequireAuth\b/,
    ];

    const violations: string[] = [];
    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      for (const pattern of forbiddenPatterns) {
        if (pattern.test(content)) {
          violations.push(
            `${path.relative(process.cwd(), file)} matched ${pattern}`,
          );
        }
      }
    }

    assert.deepEqual(violations, []);
  });
});
