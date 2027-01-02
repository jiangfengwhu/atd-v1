import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PostEditorForm } from '@/components/PostEditorForm';
import type { PostItem } from '@/lib/api';

function makePost(overrides: Partial<PostItem> = {}): PostItem {
  return {
    id: overrides.id ?? 'post-edit-self-labels-1',
    content: overrides.content ?? '测试动态正文',
    imageUrl: overrides.imageUrl ?? '/api/uploads/img_sample1',
    images: overrides.images ?? [
      { url: '/api/uploads/img_sample1', alt: '示例配图' },
    ],
    tags: overrides.tags ?? [],
    mentions: overrides.mentions ?? [],
    createdAt: overrides.createdAt ?? '2026-12-23T00:00:00.000Z',
    updatedAt: overrides.updatedAt ?? '2026-12-23T00:00:00.000Z',
    editedAt: overrides.editedAt ?? null,
    replyPolicy: overrides.replyPolicy ?? 'everyone',
    quotePolicy: overrides.quotePolicy ?? 'everyone',
    language: overrides.language ?? 'zh',
    canReply: overrides.canReply ?? true,
    viewsCount: overrides.viewsCount ?? 12,
    likesCount: overrides.likesCount ?? 1,
    bookmarksCount: overrides.bookmarksCount ?? 0,
    commentsCount: overrides.commentsCount ?? 0,
    sharesCount: overrides.sharesCount ?? 0,
    repostsCount: overrides.repostsCount ?? 0,
    quotesCount: overrides.quotesCount ?? 0,
    likedByMe: overrides.likedByMe ?? false,
    bookmarkedByMe: overrides.bookmarkedByMe ?? false,
    repostedByMe: overrides.repostedByMe ?? false,
    quotedPost: overrides.quotedPost ?? null,
    isPinned: overrides.isPinned ?? false,
    isThreadMuted: overrides.isThreadMuted ?? false,
    contentWarning: overrides.contentWarning ?? '',
    selfLabels: overrides.selfLabels ?? [],
    isSensitive: overrides.isSensitive ?? false,
    poll: overrides.poll ?? null,
    author: overrides.author ?? {
      id: 'author-1',
      nickname: '测试作者',
      avatarSeed: 'seed-1',
      avatarUrl: undefined,
      isOfficial: false,
    },
    ...overrides,
  };
}

describe('PostEditorForm selfLabels and sensitive media linkage', () => {
  it('renders all 4 self-label chips and preserves edit-post-cw-input and unlocked sensitive checkbox for spoiler-only posts', () => {
    const html = renderToStaticMarkup(
      React.createElement(PostEditorForm, {
        post: makePost({
          selfLabels: ['spoiler'],
          contentWarning: '剧情剧透',
          isSensitive: false,
        }),
        onSaved: () => {},
        onCancel: () => {},
      }),
    );

    assert.ok(html.includes('data-testid="edit-post-cw-panel"'));
    assert.ok(html.includes('data-testid="edit-post-self-labels-group"'));
    assert.ok(html.includes('data-testid="edit-post-self-label-spoiler"'));
    assert.ok(html.includes('data-testid="edit-post-self-label-nudity"'));
    assert.ok(html.includes('data-testid="edit-post-self-label-sexual"'));
    assert.ok(
      html.includes('data-testid="edit-post-self-label-graphic_media"'),
    );
    assert.ok(html.includes('data-testid="edit-post-cw-input"'));
    assert.ok(html.includes('已选 1 项'));
    assert.match(
      html,
      /data-testid="edit-post-self-label-spoiler"[^>]*aria-pressed="true"|aria-pressed="true"[^>]*data-testid="edit-post-self-label-spoiler"/,
    );

    // Sensitive checkbox is visible and unlocked when only non-media label (spoiler) is selected
    const checkboxMatch = html.match(
      /<input[^>]*data-testid="edit-post-sensitive-checkbox"[^>]*>/,
    );
    assert.ok(checkboxMatch, 'expected sensitive checkbox to be rendered');
    assert.ok(
      !/\sdisabled(?:=""|\s|\/|>)/.test(checkboxMatch[0]),
      'sensitive checkbox should remain unlocked without media-sensitive labels',
    );
    assert.ok(
      !html.includes('data-testid="edit-post-sensitive-lock-hint"'),
      'lock hint should not be shown without media-sensitive labels',
    );
  });

  it('auto-checks, disables, and displays lock hint on sensitive checkbox when media-sensitive selfLabel is present', () => {
    const html = renderToStaticMarkup(
      React.createElement(PostEditorForm, {
        post: makePost({
          selfLabels: ['graphic_media'],
          isSensitive: false,
        }),
        onSaved: () => {},
        onCancel: () => {},
      }),
    );

    const checkboxMatch = html.match(
      /<input[^>]*data-testid="edit-post-sensitive-checkbox"[^>]*>/,
    );
    assert.ok(checkboxMatch, 'expected sensitive checkbox to be rendered');
    assert.ok(
      /\schecked(?:=""|\s|\/|>)/.test(checkboxMatch[0]),
      'sensitive checkbox should be auto-checked when graphic_media is selected',
    );
    assert.ok(
      /\sdisabled(?:=""|\s|\/|>)/.test(checkboxMatch[0]),
      'sensitive checkbox should be disabled when graphic_media is selected',
    );
    assert.ok(
      html.includes('data-testid="edit-post-sensitive-lock-hint"'),
      'expected inline lock hint to be rendered',
    );
    assert.ok(
      html.includes(
        '已选媒体敏感标签时将自动启用敏感图片遮罩，移除相关标签后可取消',
      ),
    );
  });

  it('disables media-sensitive self-labels and hides sensitive checkbox on poll posts while keeping spoiler enabled', () => {
    const html = renderToStaticMarkup(
      React.createElement(PostEditorForm, {
        post: makePost({
          images: [],
          imageUrl: '',
          selfLabels: [],
          isSensitive: false,
          poll: {
            id: 'poll-1',
            multiple: false,
            expiresAt: '2026-12-30T00:00:00.000Z',
            expired: false,
            votesCount: 3,
            votersCount: 3,
            voted: false,
            ownOptionIds: [],
            options: [
              { id: 'opt-1', position: 0, label: '选项 A', votesCount: 2 },
              { id: 'opt-2', position: 1, label: '选项 B', votesCount: 1 },
            ],
          },
        }),
        onSaved: () => {},
        onCancel: () => {},
      }),
    );

    const spoilerBtn = html.match(
      /<button[^>]*data-testid="edit-post-self-label-spoiler"[^>]*>/,
    );
    assert.ok(spoilerBtn, 'expected spoiler chip to be rendered');
    assert.ok(
      !/\sdisabled(?:=""|\s|\/|>)/.test(spoilerBtn[0]),
      'spoiler chip should remain enabled on poll posts',
    );

    for (const label of ['nudity', 'sexual', 'graphic_media']) {
      const btn = html.match(
        new RegExp(
          `<button[^>]*data-testid="edit-post-self-label-${label}"[^>]*>`,
        ),
      );
      assert.ok(btn, `expected ${label} chip to be rendered`);
      assert.ok(
        /\sdisabled(?:=""|\s|\/|>)/.test(btn[0]),
        `${label} chip should be disabled on poll posts`,
      );
    }

    assert.ok(
      !html.includes('data-testid="edit-post-sensitive-checkbox"'),
      'sensitive checkbox should not be rendered on poll posts',
    );
  });
});
