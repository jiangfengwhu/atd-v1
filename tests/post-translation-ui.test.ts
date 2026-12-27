import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PostCard } from '@/components/PostCard';
import { ThreadSiblingPostBody } from '@/components/PostDetailView';
import type { PostItem } from '@/lib/api';
import { ApiError } from '@/lib/apiClient';
import {
  detectDominantTextScript,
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

  it('uses lightweight script heuristics for unlabeled posts without adding noise to native posts', () => {
    // Dominant script detection
    assert.equal(
      detectDominantTextScript('Hello world from Cloudflare'),
      'latin',
    );
    assert.equal(detectDominantTextScript('日本語のテスト投稿です'), 'kana');
    assert.equal(detectDominantTextScript('日本語のテスト投稿'), 'kana');
    assert.equal(
      detectDominantTextScript('안녕하세요 오늘 날씨가 좋네요'),
      'hangul',
    );
    assert.equal(detectDominantTextScript('Привет мир, это тест'), 'cyrillic');
    assert.equal(
      detectDominantTextScript('مرحبا بالعالم هذا اختبار'),
      'arabic',
    );
    assert.equal(
      detectDominantTextScript(
        '推荐一个开源工具 React Router v7，支持 SSR 和 TypeScript',
      ),
      'han',
    );
    assert.equal(
      detectDominantTextScript(
        'https://example.com #Cloudflare @alice 12345 🎉',
      ),
      null,
    );

    // Unlabeled foreign posts should offer translation for zh-preferred users
    assert.equal(
      shouldOfferPostTranslation(
        null,
        ['zh'],
        'zh',
        'Hello world from #Cloudflare and @alice',
      ),
      true,
    );
    assert.equal(
      shouldOfferPostTranslation(null, ['zh'], 'zh', '日本語のテスト投稿'),
      true,
    );
    assert.equal(
      shouldOfferPostTranslation(null, ['zh'], 'zh', '안녕하세요 반갑습니다'),
      true,
    );
    assert.equal(
      shouldOfferPostTranslation(null, ['zh'], 'zh', 'Привет мир, новости дня'),
      true,
    );
    assert.equal(
      shouldOfferPostTranslation(null, ['zh'], 'zh', 'مرحبا بالعالم'),
      true,
    );

    // Unlabeled native Chinese posts (including tech posts with English terms) should NOT offer translation
    assert.equal(
      shouldOfferPostTranslation(
        null,
        ['zh'],
        'zh',
        '今天天气真不错，适合出门散步',
      ),
      false,
    );
    assert.equal(
      shouldOfferPostTranslation(
        null,
        ['zh'],
        'zh',
        '推荐一个开源工具 React Router v7，支持 SSR 和 TypeScript',
      ),
      false,
    );

    // Multi-language preference suppresses matching scripts
    assert.equal(
      shouldOfferPostTranslation(
        null,
        ['zh', 'en'],
        'zh',
        'Hello world from Cloudflare',
      ),
      false,
    );
    assert.equal(
      shouldOfferPostTranslation(
        null,
        ['zh', 'en'],
        'zh',
        '日本語のテスト投稿',
      ),
      true,
    );

    // Fallback to UI language when preferredLanguages is empty
    assert.equal(
      shouldOfferPostTranslation(null, [], 'en', '今天天气真不错'),
      true,
    );
    assert.equal(
      shouldOfferPostTranslation(null, [], 'en', 'Hello world from Cloudflare'),
      false,
    );

    // URL / hashtag / mention / number / short-token only content does not offer translation
    assert.equal(
      shouldOfferPostTranslation(
        null,
        ['zh'],
        'zh',
        'https://example.com/docs #AI @dev_team 2026!',
      ),
      false,
    );
    assert.equal(shouldOfferPostTranslation(null, ['zh'], 'zh', 'OK'), false);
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

  it('renders translate button for unlabeled foreign-script post without language badge', () => {
    const html = renderToStaticMarkup(
      React.createElement(PostCard, {
        post: createSamplePost({
          language: null,
          content: 'Hello world from #Cloudflare and @alice',
        }),
        preferredLanguages: ['zh'],
        onOpen: () => {},
        onToggleLike: () => {},
      }),
    );

    assert.doesNotMatch(html, /data-testid="post-language-badge"/);
    assert.match(html, /data-testid="post-card-meta-bar"/);
    assert.match(html, /data-testid="post-translate-btn"/);
    assert.match(html, /line-clamp-5/);
  });

  it('does not render translate button for unlabeled native Chinese post', () => {
    const html = renderToStaticMarkup(
      React.createElement(PostCard, {
        post: createSamplePost({
          language: null,
          content: '今天试用了 React 和 TypeScript，开发体验很顺畅！',
        }),
        preferredLanguages: ['zh'],
        onOpen: () => {},
        onToggleLike: () => {},
      }),
    );

    assert.doesNotMatch(html, /data-testid="post-language-badge"/);
    assert.doesNotMatch(html, /data-testid="post-translate-btn"/);
  });
});

describe('ThreadSiblingPostBody translation entry visibility', () => {
  it('renders translate button for labeled and unlabeled foreign sibling posts', () => {
    const labeledHtml = renderToStaticMarkup(
      React.createElement(ThreadSiblingPostBody, {
        item: createSamplePost({
          id: 'thread_parent_1',
          language: 'ja',
          content: 'これはスレッドの最初の投稿です',
        }),
        preferredLanguages: ['zh'],
      }),
    );
    assert.match(labeledHtml, /data-testid="thread-sibling-language-badge"/);
    assert.match(labeledHtml, /data-testid="thread-sibling-translate-btn"/);
    assert.match(labeledHtml, />翻译</);

    const unlabeledHtml = renderToStaticMarkup(
      React.createElement(ThreadSiblingPostBody, {
        item: createSamplePost({
          id: 'thread_child_1',
          language: null,
          content: 'Follow-up post in English without explicit language tag',
        }),
        preferredLanguages: ['zh'],
      }),
    );
    assert.doesNotMatch(
      unlabeledHtml,
      /data-testid="thread-sibling-language-badge"/,
    );
    assert.match(unlabeledHtml, /data-testid="thread-sibling-translate-btn"/);
  });

  it('hides translate button for native-language sibling posts', () => {
    const html = renderToStaticMarkup(
      React.createElement(ThreadSiblingPostBody, {
        item: createSamplePost({
          id: 'thread_zh_1',
          language: null,
          content: '这是串联帖的中文补充说明',
        }),
        preferredLanguages: ['zh'],
      }),
    );
    assert.doesNotMatch(html, /data-testid="thread-sibling-translate-btn"/);
  });
});
