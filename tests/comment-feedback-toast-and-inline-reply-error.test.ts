import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { InlineReplyComposer } from '@/components/post-detail/InlineReplyComposer';
import { ToastProvider } from '@/components/ui/toast-context';

function renderInlineReplyComposer(
  props: React.ComponentProps<typeof InlineReplyComposer>,
): string {
  return renderToStaticMarkup(
    React.createElement(
      ToastProvider,
      null,
      React.createElement(InlineReplyComposer, props),
    ),
  );
}

function extractHandlerBlock(source: string, handlerName: string): string {
  const start = source.indexOf(`const ${handlerName} =`);
  assert.notEqual(start, -1, `Expected to find ${handlerName} in source`);
  const nextConst = source.indexOf('\n  const ', start + 20);
  return nextConst === -1
    ? source.slice(start)
    : source.slice(start, nextConst);
}

describe('InlineReplyComposer inline error alert rendering', () => {
  it('renders role="alert" and data-testid="reply-submit-error" above the action bar when error is provided', () => {
    const html = renderInlineReplyComposer({
      replyToNickname: '测试用户',
      submitting: false,
      error: '网络波动，发表回复失败',
      onCancel: () => {},
      onSubmitReply: async () => false,
    });

    assert.match(
      html,
      /<p[^>]*role="alert"[^>]*data-testid="reply-submit-error"[^>]*>网络波动，发表回复失败<\/p>/,
    );
    const errorIndex = html.indexOf('data-testid="reply-submit-error"');
    const actionBarIndex = html.indexOf('data-testid="reply-image-upload-btn"');
    assert.ok(errorIndex !== -1, 'Expected inline reply error element');
    assert.ok(actionBarIndex !== -1, 'Expected reply action bar');
    assert.ok(
      errorIndex < actionBarIndex,
      'Expected inline reply error to render above the action bar',
    );
  });

  it('does not render reply-submit-error when error is null or undefined', () => {
    const htmlUndefined = renderInlineReplyComposer({
      replyToNickname: '测试用户',
      submitting: false,
      onCancel: () => {},
      onSubmitReply: async () => true,
    });
    const htmlNull = renderInlineReplyComposer({
      replyToNickname: '测试用户',
      submitting: false,
      error: null,
      onCancel: () => {},
      onSubmitReply: async () => true,
    });

    assert.equal(
      htmlUndefined.includes('data-testid="reply-submit-error"'),
      false,
    );
    assert.equal(htmlNull.includes('data-testid="reply-submit-error"'), false);
  });

  it('preserves draft text and attachments when onSubmitReply returns false and clears error on text change', () => {
    const composerPath = path.resolve(
      process.cwd(),
      'client/src/components/post-detail/InlineReplyComposer.tsx',
    );
    const source = fs.readFileSync(composerPath, 'utf8');

    // Draft and attachments are only reset when succeeded === true
    assert.match(
      source,
      /const succeeded = await onSubmitReply\([\s\S]*?if \(succeeded\) \{\s*setReplyText\(''\);\s*resetAttachments\(\);\s*\}/,
    );

    // Modifying text clears the inline error when present
    assert.match(
      source,
      /const handleReplyTextChange = React\.useCallback\(\s*\(nextText: string\) => \{\s*setReplyText\(nextText\);\s*if \(error\) \{\s*onClearError\?\.\(\);\s*\}/,
    );
  });
});

describe('PostDetailView comment/reply error toast and replyError wiring', () => {
  const postDetailPath = path.resolve(
    process.cwd(),
    'client/src/components/PostDetailView.tsx',
  );
  const source = fs.readFileSync(postDetailPath, 'utf8');

  const handlersWithToastOnFailure = [
    'runOptimisticLikeToggle',
    'handleHideComment',
    'handleUnhideComment',
    'handleHideReply',
    'handleUnhideReply',
  ];

  for (const handlerName of handlersWithToastOnFailure) {
    it(`${handlerName} triggers error toast in catch branch after stale-post guard`, () => {
      const block = extractHandlerBlock(source, handlerName);
      const catchIndex = block.indexOf('} catch (err) {');
      assert.notEqual(catchIndex, -1, `${handlerName} should have catch block`);
      const catchBlock = block.slice(catchIndex);

      const guardIndex = catchBlock.indexOf(
        'if (activePostIdRef.current !== requestPostId) return;',
      );
      const actionErrorIndex = catchBlock.indexOf('setActionError(message);');
      const toastErrorIndex = catchBlock.indexOf(
        "onToastRef.current?.(message, 'error');",
      );

      assert.notEqual(
        guardIndex,
        -1,
        `${handlerName} catch must preserve activePostIdRef guard`,
      );
      assert.notEqual(
        actionErrorIndex,
        -1,
        `${handlerName} catch must keep setActionError`,
      );
      assert.notEqual(
        toastErrorIndex,
        -1,
        `${handlerName} catch must trigger error toast`,
      );
      assert.ok(
        guardIndex < toastErrorIndex,
        `${handlerName} must guard stale post before firing error toast`,
      );
    });
  }

  it('handleToggleCommentLike and handleToggleReplyLike delegate to runOptimisticLikeToggle with independent sets and fallback messages', () => {
    const commentLikeBlock = extractHandlerBlock(
      source,
      'handleToggleCommentLike',
    );
    const replyLikeBlock = extractHandlerBlock(source, 'handleToggleReplyLike');

    assert.ok(
      commentLikeBlock.includes('runOptimisticLikeToggle({'),
      'handleToggleCommentLike should delegate to runOptimisticLikeToggle',
    );
    assert.ok(
      commentLikeBlock.includes('inFlightIdsRef: likingCommentIdsRef'),
      'handleToggleCommentLike should use likingCommentIdsRef',
    );
    assert.ok(
      commentLikeBlock.includes('setInFlightIds: setLikingCommentIds'),
      'handleToggleCommentLike should use setLikingCommentIds',
    );
    assert.ok(
      commentLikeBlock.includes(
        "fallbackErrorMessage: '点赞评论失败，请稍后重试'",
      ),
      'handleToggleCommentLike should preserve comment like fallback error message',
    );

    assert.ok(
      replyLikeBlock.includes('runOptimisticLikeToggle({'),
      'handleToggleReplyLike should delegate to runOptimisticLikeToggle',
    );
    assert.ok(
      replyLikeBlock.includes('inFlightIdsRef: likingReplyIdsRef'),
      'handleToggleReplyLike should use likingReplyIdsRef',
    );
    assert.ok(
      replyLikeBlock.includes('setInFlightIds: setLikingReplyIds'),
      'handleToggleReplyLike should use setLikingReplyIds',
    );
    assert.ok(
      replyLikeBlock.includes(
        "fallbackErrorMessage: '点赞回复失败，请稍后重试'",
      ),
      'handleToggleReplyLike should preserve reply like fallback error message',
    );
  });

  it('submitReply sets replyError and fires error toast on failure, clears on resubmit/open/cancel, and guards stale posts', () => {
    const submitBlock = extractHandlerBlock(source, 'submitReply');
    const tryIndex = submitBlock.indexOf('try {');
    const catchIndex = submitBlock.indexOf('} catch (err) {');
    assert.notEqual(tryIndex, -1);
    assert.notEqual(catchIndex, -1);

    const beforeTry = submitBlock.slice(0, tryIndex);
    assert.ok(
      beforeTry.includes('setReplyError(null);'),
      'submitReply should clear replyError before submitting',
    );

    const catchBlock = submitBlock.slice(catchIndex);
    const guardIndex = catchBlock.indexOf(
      'if (activePostIdRef.current !== requestPostId) return false;',
    );
    const setReplyErrorIndex = catchBlock.indexOf('setReplyError(message);');
    const toastIndex = catchBlock.indexOf(
      "onToastRef.current?.(message, 'error');",
    );
    const returnFalseIndex = catchBlock.indexOf('return false;', toastIndex);

    assert.notEqual(guardIndex, -1);
    assert.notEqual(setReplyErrorIndex, -1);
    assert.notEqual(toastIndex, -1);
    assert.notEqual(returnFalseIndex, -1);
    assert.ok(guardIndex < setReplyErrorIndex);
    assert.ok(guardIndex < toastIndex);

    // Cleared on target switch and cancel
    const openBlock = extractHandlerBlock(source, 'handleOpenReply');
    const cancelBlock = extractHandlerBlock(source, 'handleCancelReply');
    const closeReplyBlock = extractHandlerBlock(
      source,
      'closeReplyImmediately',
    );
    assert.ok(
      openBlock.includes('setReplyError(null);'),
      'handleOpenReply should clear replyError',
    );
    assert.ok(
      cancelBlock.includes('closeReplyImmediately') &&
        closeReplyBlock.includes('setReplyError(null);'),
      'handleCancelReply should clear replyError via closeReplyImmediately',
    );

    // Passed down to LazyInlineReplyComposer
    assert.match(
      source,
      /<LazyInlineReplyComposer[\s\S]*?error=\{replyError\}[\s\S]*?onClearError=\{onClearReplyError\}/,
    );
  });
});
