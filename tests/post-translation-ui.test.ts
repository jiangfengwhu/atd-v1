import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PostCard } from '@/components/PostCard';
import type { PostItem } from '@/lib/api';
import { ApiError } from '@/lib/apiClient';
import {
  extractTranslationErrorMessage,
  formatTranslationAttribution,
  getTranslationTargetBcp47,
  resolveClientTranslationTargetLang,
  shouldOfferPostTranslation,
} from '@/lib/postTranslation';

function createSamplePost(overrides?: Partial<PostItem>): PostItem {
  return {
    id: 'post_tr_ui_1',
    content: 'Hello world from #Cloudflare and @alice',
    imageUrl: '',
    images: [],
    tags: ['Cloudflare'],
    language: 'en',
    visibility: 'public',
    replyPolicy: 'everyone',
    quotePolicy: 'everyone',
    likesCount: 3,
    commentsCount: 1,
    repostsCount: 0,
    bookmarksCount: 0,
    sharesCount: 0,
    viewsCount: 10,
    likedByMe: false,
    bookmarkedByMe: false,
    repostedByMe: false,
    createdAt: '2026-06-15T10:00:00.000Z',
    updatedAt: '2026-06-15T10:00:00.000Z',
    author: {
      id: 'user_author_1',
      nickname: 'Alice',
      avatarSeed: 'alice',
    },
    ...overrides,
  };
}

describe('client/src/lib/postTranslation helpers', () => {
  it('offers translation only when post.language differs from preferredLanguages or UI language', () => {
    assert.equal(shouldOfferPostTranslation(null, ['zh'], 'zh'), false);
    assert.equal(shouldOfferPostTranslation(undefined, ['zh'], 'zh'), false);
    assert.equal(shouldOfferPostTranslation('zh', ['zh'], 'zh'), false);
    assert.equal(shouldOfferPostTranslation('en', ['zh', 'en'], 'zh'), false);
    assert.equal(shouldOfferPostTranslation('ja', ['zh', 'en'], 'zh'), true);
    // Without preferredLanguages, falls back to UI language
    assert.equal(shouldOfferPostTranslation('zh', [], 'zh'), false);
    assert.equal(shouldOfferPostTranslation('en', [], 'zh'), true);
    assert.equal(shouldOfferPostTranslation('zh', [], 'en'), true);
  });

  it('resolves target language, BCP-47 lang attribute, attribution text, and 503 error message', () => {
    assert.equal(resolveClientTranslationTargetLang(['ja', 'zh'], 'zh'), 'ja');
    assert.equal(resolveClientTranslationTargetLang([], 'zh'), 'zh');
    assert.equal(getTranslationTargetBcp47('zh'), 'zh-CN');
    assert.equal(getTranslationTargetBcp47('en'), 'en');
    assert.equal(
      formatTranslationAttribution({
        sourceLang: 'en',
        providerLabel: 'Cloudflare Workers AI',
      }),
      '已从英语翻译 · Cloudflare Workers AI',
    );
    assert.equal(
      extractTranslationErrorMessage(
        new ApiError(503, '翻译服务暂未配置，请稍后再试'),
      ),
      '翻译服务暂未配置，请稍后再试',
    );
  });
});

describe('PostCard inline translation button visibility', () => {
  it('renders translate button next to language badge when post language differs from preferredLanguages', () => {
    const html = renderToStaticMarkup(
      React.createElement(PostCard, {
        post: createSamplePost({ language: 'en' }),
        preferredLanguages: ['zh'],
        onOpen: () => {},
        onToggleLike: () => {},
      }),
    );

    assert.match(html, /data-testid="post-language-badge"/);
    assert.match(html, /data-testid="post-translate-btn"/);
    assert.match(html, /aria-pressed="false"/);
    assert.match(html, /aria-label="将英语动态翻译为中文"/);
    assert.match(html, />翻译</);
  });

  it('does not render redundant translate button when post language matches preferredLanguages', () => {
    const html = renderToStaticMarkup(
      React.createElement(PostCard, {
        post: createSamplePost({ language: 'zh', content: '你好世界' }),
        preferredLanguages: ['zh'],
        onOpen: () => {},
        onToggleLike: () => {},
      }),
    );

    assert.match(html, /data-testid="post-language-badge"/);
    assert.doesNotMatch(html, /data-testid="post-translate-btn"/);
  });

  it('does not render translate button when post has no language tag', () => {
    const html = renderToStaticMarkup(
      React.createElement(PostCard, {
        post: createSamplePost({ language: null }),
        preferredLanguages: ['zh'],
        onOpen: () => {},
        onToggleLike: () => {},
      }),
    );

    assert.doesNotMatch(html, /data-testid="post-language-badge"/);
    assert.doesNotMatch(html, /data-testid="post-translate-btn"/);
  });
});
