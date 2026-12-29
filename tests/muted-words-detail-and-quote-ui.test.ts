import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PostCard } from '@/components/PostCard';
import { PostContentWarningGate } from '@/components/PostMetaPrimitives';
import { QuotedPostCard } from '@/components/QuotedPostCard';
import type { PostItem, QuotedPostSummary } from '@/lib/api';

function makeFilteredQuotedPost(
  overrides: Partial<QuotedPostSummary> = {},
): QuotedPostSummary {
  return {
    id: 'quoted-warn-1',
    unavailable: false,
    content: '这是一段包含剧透关键词的引用动态正文内容',
    imageUrl: 'https://example.com/spoiler-thumb.jpg',
    images: [
      {
        url: 'https://example.com/spoiler-thumb.jpg',
        alt: '剧透配图说明',
      },
    ],
    tags: ['剧透'],
    contentWarning: '',
    isSensitive: false,
    visibility: 'public',
    filteredBy: [
      {
        ruleId: 'rule-warn-1',
        keyword: '剧透',
        action: 'warn',
      },
    ],
    author: {
      id: 'author-quoted',
      nickname: '被引用作者',
      avatarSeed: 'seed-quoted',
      avatarUrl: '',
      isOfficial: false,
    },
    createdAt: '2026-12-25T08:00:00.000Z',
    editedAt: null,
    ...overrides,
  };
}

function makeFilteredPostItem(overrides: Partial<PostItem> = {}): PostItem {
  return {
    id: 'post-warn-1',
    content: '主贴正文包含剧透信息不应直接暴露',
    imageUrl: 'https://example.com/post-spoiler.jpg',
    images: [
      {
        url: 'https://example.com/post-spoiler.jpg',
        alt: '主贴剧透配图',
      },
    ],
    tags: ['剧透'],
    mentions: [],
    createdAt: '2026-12-25T09:00:00.000Z',
    updatedAt: '2026-12-25T09:00:00.000Z',
    editedAt: null,
    replyPolicy: 'everyone',
    canReply: true,
    viewsCount: 0,
    likesCount: 0,
    bookmarksCount: 0,
    commentsCount: 0,
    sharesCount: 0,
    repostsCount: 0,
    quotesCount: 0,
    likedByMe: false,
    bookmarkedByMe: false,
    repostedByMe: false,
    quotedPost: null,
    isPinned: false,
    isSensitive: false,
    poll: null,
    filteredBy: [
      {
        ruleId: 'rule-warn-1',
        keyword: '剧透',
        action: 'warn',
      },
    ],
    author: {
      id: 'author-main',
      nickname: '发帖作者',
      avatarSeed: 'seed-main',
      avatarUrl: '',
      isOfficial: false,
    },
    ...overrides,
  };
}

describe('QuotedPostCard muted word warning and inline expand toggle', () => {
  it('renders muted word warning banner with inline expand button and hides quoted content and thumbnail by default', () => {
    const html = renderToStaticMarkup(
      React.createElement(QuotedPostCard, {
        quotedPost: makeFilteredQuotedPost(),
        interactive: true,
        onOpenPost: () => {},
      }),
    );

    assert.ok(html.includes('data-testid="quoted-post-card"'));
    assert.ok(html.includes('data-testid="quoted-post-muted-word-warning"'));
    assert.ok(html.includes('屏蔽词折叠：'));
    assert.ok(html.includes('已命中屏蔽词「剧透」'));
    assert.ok(html.includes('data-testid="quoted-post-muted-word-toggle"'));
    assert.ok(html.includes('aria-expanded="false"'));
    assert.ok(html.includes('展开'));
    assert.equal(
      html.includes('这是一段包含剧透关键词的引用动态正文内容'),
      false,
      'quoted body text must be hidden before expanding',
    );
    assert.equal(
      html.includes('https://example.com/spoiler-thumb.jpg'),
      false,
      'quoted thumbnail must be hidden before expanding',
    );
  });

  it('omits inline expand toggle in non-interactive preview mode while keeping content collapsed', () => {
    const html = renderToStaticMarkup(
      React.createElement(QuotedPostCard, {
        quotedPost: makeFilteredQuotedPost(),
        interactive: false,
      }),
    );

    assert.ok(html.includes('data-testid="quoted-post-muted-word-warning"'));
    assert.equal(
      html.includes('data-testid="quoted-post-muted-word-toggle"'),
      false,
    );
    assert.equal(
      html.includes('这是一段包含剧透关键词的引用动态正文内容'),
      false,
    );
  });

  it('renders quoted body and thumbnail normally when filteredBy is absent', () => {
    const html = renderToStaticMarkup(
      React.createElement(QuotedPostCard, {
        quotedPost: makeFilteredQuotedPost({ filteredBy: undefined }),
        interactive: true,
        onOpenPost: () => {},
      }),
    );

    assert.equal(
      html.includes('data-testid="quoted-post-muted-word-warning"'),
      false,
    );
    assert.ok(html.includes('这是一段包含剧透关键词的引用动态正文内容'));
    assert.ok(html.includes('https://example.com/spoiler-thumb.jpg'));
  });
});

describe('PostCard muted word warning alignment', () => {
  it('collapses body and images under muted-word-warning-banner when filteredBy is present', () => {
    const html = renderToStaticMarkup(
      React.createElement(PostCard, {
        post: makeFilteredPostItem(),
        onOpen: () => {},
        onToggleLike: () => {},
      }),
    );

    assert.ok(html.includes('data-testid="muted-word-warning-banner"'));
    assert.ok(html.includes('data-testid="muted-word-warning-toggle"'));
    assert.ok(html.includes('已命中屏蔽词「剧透」'));
    assert.equal(
      html.includes('主贴正文包含剧透信息不应直接暴露'),
      false,
      'post body must stay collapsed by default',
    );
    assert.equal(
      html.includes('https://example.com/post-spoiler.jpg'),
      false,
      'post images must stay collapsed by default',
    );
  });
});

describe('PostContentWarningGate two-stage folding order', () => {
  it('hides author content warning and body until muted word gate is expanded, then gates body behind author CW', () => {
    const stage1Html = renderToStaticMarkup(
      React.createElement(
        PostContentWarningGate,
        {
          hasMutedWordWarning: true,
          mutedWordWarningText: '已命中屏蔽词「剧透」',
          mutedWordExpanded: false,
          onToggleMutedWord: () => {},
          hasContentWarning: true,
          contentWarning: '剧情关键转折警告',
          contentWarningExpanded: false,
          onToggleContentWarning: () => {},
        },
        React.createElement('p', null, '双层折叠后的真实正文内容'),
      ),
    );

    assert.ok(stage1Html.includes('data-testid="muted-word-warning-banner"'));
    assert.ok(stage1Html.includes('data-testid="muted-word-warning-text"'));
    assert.ok(stage1Html.includes('data-testid="muted-word-warning-toggle"'));
    assert.equal(
      stage1Html.includes('data-testid="content-warning-banner"'),
      false,
      'author CW banner must stay hidden before muted-word gate is expanded',
    );
    assert.equal(
      stage1Html.includes('双层折叠后的真实正文内容'),
      false,
      'body must stay hidden while muted-word gate is collapsed',
    );

    const stage2Html = renderToStaticMarkup(
      React.createElement(
        PostContentWarningGate,
        {
          hasMutedWordWarning: true,
          mutedWordWarningText: '已命中屏蔽词「剧透」',
          mutedWordExpanded: true,
          onToggleMutedWord: () => {},
          hasContentWarning: true,
          contentWarning: '剧情关键转折警告',
          contentWarningExpanded: false,
          onToggleContentWarning: () => {},
        },
        React.createElement('p', null, '双层折叠后的真实正文内容'),
      ),
    );

    assert.ok(stage2Html.includes('data-testid="muted-word-warning-banner"'));
    assert.ok(stage2Html.includes('data-testid="content-warning-banner"'));
    assert.ok(stage2Html.includes('剧情关键转折警告'));
    assert.equal(
      stage2Html.includes('双层折叠后的真实正文内容'),
      false,
      'body must stay hidden while author CW gate is still collapsed',
    );

    const stage3Html = renderToStaticMarkup(
      React.createElement(
        PostContentWarningGate,
        {
          hasMutedWordWarning: true,
          mutedWordWarningText: '已命中屏蔽词「剧透」',
          mutedWordExpanded: true,
          onToggleMutedWord: () => {},
          hasContentWarning: true,
          contentWarning: '剧情关键转折警告',
          contentWarningExpanded: true,
          onToggleContentWarning: () => {},
        },
        React.createElement('p', null, '双层折叠后的真实正文内容'),
      ),
    );

    assert.ok(stage3Html.includes('data-testid="muted-word-warning-banner"'));
    assert.ok(stage3Html.includes('data-testid="content-warning-banner"'));
    assert.ok(stage3Html.includes('双层折叠后的真实正文内容'));
  });
});
