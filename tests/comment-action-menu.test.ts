import assert from 'node:assert/strict';
import test from 'node:test';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { CommentActionMenu } from '@/components/post-detail/CommentActionMenu';

test('CommentActionMenu returns empty markup when no secondary actions are available', () => {
  const html = renderToStaticMarkup(
    React.createElement(CommentActionMenu, {
      targetKind: 'comment',
      targetId: 'cm-empty',
    }),
  );
  assert.equal(html, '');
});

test('CommentActionMenu renders only trigger button when closed without mounting menu DOM', () => {
  const html = renderToStaticMarkup(
    React.createElement(CommentActionMenu, {
      targetKind: 'comment',
      targetId: 'cm-1',
      onEdit: () => {},
      onDelete: () => {},
    }),
  );

  assert.match(html, /data-testid="comment-actions-menu-trigger-cm-1"/);
  assert.match(html, /aria-label="更多评论操作"/);
  assert.match(html, /aria-haspopup="menu"/);
  assert.match(html, /aria-expanded="false"/);
  assert.match(html, /min-h-\[32px\]/);
  assert.match(html, /min-w-\[32px\]/);
  assert.doesNotMatch(html, /role="menu"/);
  assert.doesNotMatch(html, /edit-comment-btn-cm-1/);
});

test('CommentActionMenu renders grouped items, separator, danger styles, and semantic attributes when open', () => {
  const html = renderToStaticMarkup(
    React.createElement(CommentActionMenu, {
      targetKind: 'comment',
      targetId: 'cm-2',
      defaultOpen: true,
      onEdit: () => {},
      onReport: () => {},
      onHide: () => {},
      onDelete: () => {},
    }),
  );

  assert.match(html, /aria-expanded="true"/);
  assert.match(html, /role="menu"/);
  assert.match(html, /data-testid="comment-actions-menu-cm-2"/);
  assert.match(html, /data-testid="edit-comment-btn-cm-2"/);
  assert.match(html, /<hr\b/);
  assert.match(html, /data-testid="report-comment-btn-cm-2"/);
  assert.match(html, /aria-label="举报评论"/);
  assert.match(html, /data-testid="hide-comment-btn-cm-2"/);
  assert.match(html, /aria-label="隐藏评论"/);
  assert.match(html, /data-testid="delete-comment-btn-cm-2"/);
  assert.match(html, /min-h-\[36px\]/);
  assert.match(html, /text-danger-fg/);
});

test('CommentActionMenu omits separator when only moderation actions are present on a reply', () => {
  const html = renderToStaticMarkup(
    React.createElement(CommentActionMenu, {
      targetKind: 'reply',
      targetId: 'rp-9',
      defaultOpen: true,
      onReport: () => {},
      onHide: () => {},
      onDelete: () => {},
    }),
  );

  assert.match(html, /data-testid="reply-actions-menu-trigger-rp-9"/);
  assert.match(html, /aria-label="更多回复操作"/);
  assert.match(html, /data-testid="report-reply-btn-rp-9"/);
  assert.match(html, /aria-label="举报回复"/);
  assert.match(html, /data-testid="hide-reply-btn-rp-9"/);
  assert.match(html, /aria-label="隐藏回复"/);
  assert.match(html, /data-testid="delete-reply-btn-rp-9"/);
  assert.doesNotMatch(html, /<hr\b/);
});
