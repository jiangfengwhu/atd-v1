import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { DmConversationList } from '@/components/DmConversationList';
import { DmRecipientList } from '@/components/DmRecipientList';
import { QuotedPostCard } from '@/components/QuotedPostCard';
import { UserIdentityBadges } from '@/components/UserIdentityBadges';
import type {
  ConversationItem,
  QuotedPostSummary,
  ShareRecipientItem,
} from '@/lib/api';

describe('UserIdentityBadges unified component', () => {
  it('renders nothing when neither isOfficial nor isBot is true', () => {
    const html = renderToStaticMarkup(
      React.createElement(UserIdentityBadges, {
        isOfficial: false,
        isBot: false,
      }),
    );
    assert.equal(html, '');
  });

  it('renders OfficialBadge before BotBadge with preserved accessibility label and shrink-0 layout', () => {
    const html = renderToStaticMarkup(
      React.createElement(UserIdentityBadges, {
        isOfficial: true,
        officialBadge: '官方认证',
        isBot: true,
        size: 'sm',
      }),
    );

    const officialIdx = html.indexOf('data-testid="official-badge"');
    const botIdx = html.indexOf('data-testid="bot-badge"');
    assert.ok(officialIdx > -1, 'Expected official-badge');
    assert.ok(botIdx > -1, 'Expected bot-badge');
    assert.ok(
      officialIdx < botIdx,
      'OfficialBadge must render before BotBadge',
    );
    assert.ok(
      html.includes('aria-label="自动化账号（机器人）"'),
      'BotBadge accessible label must remain 自动化账号（机器人）',
    );
    assert.ok(
      html.includes('shrink-0'),
      'Identity badges wrapper must not shrink in flex rows',
    );
  });

  it('supports distinct officialSize and botSize props', () => {
    const html = renderToStaticMarkup(
      React.createElement(UserIdentityBadges, {
        isOfficial: true,
        officialBadge: '官方',
        isBot: true,
        officialSize: 'lg',
        botSize: 'md',
      }),
    );
    assert.ok(html.includes('h-5 w-5'), 'OfficialBadge should use lg size');
    assert.ok(
      html.includes('px-2 py-0.5 text-xs'),
      'BotBadge should use md size',
    );
  });
});

describe('QuotedPostCard, DmConversationList, and DmRecipientList BotBadge rendering', () => {
  it('renders BotBadge in QuotedPostCard for bot authors and omits it for human authors', () => {
    const botAuthor = {
      id: 'bot-1',
      nickname: '很长很长很长很长的自动播报机器人昵称测试',
      avatarSeed: 'seed-bot',
      avatarUrl: '',
      isOfficial: true,
      officialBadge: '官方',
      isBot: true,
    };
    const baseQuote: QuotedPostSummary = {
      id: 'q-1',
      unavailable: false,
      content: '引用内容测试',
      imageUrl: '',
      images: [],
      tags: [],
      contentWarning: '',
      isSensitive: false,
      visibility: 'public',
      author: botAuthor,
      createdAt: '2026-07-01T10:00:00.000Z',
      editedAt: null,
    };

    const botHtml = renderToStaticMarkup(
      React.createElement(QuotedPostCard, {
        quotedPost: baseQuote,
        interactive: false,
      }),
    );
    assert.ok(botHtml.includes('data-testid="official-badge"'));
    assert.ok(botHtml.includes('data-testid="bot-badge"'));
    assert.ok(
      botHtml.includes('min-w-0 truncate'),
      'Author nickname must retain min-w-0 truncate alongside both badges',
    );

    const humanHtml = renderToStaticMarkup(
      React.createElement(QuotedPostCard, {
        quotedPost: {
          ...baseQuote,
          author: { ...botAuthor, isOfficial: false, isBot: false },
        },
        interactive: false,
      }),
    );
    assert.equal(humanHtml.includes('data-testid="bot-badge"'), false);
  });

  it('renders BotBadge in DmConversationList for bot peers and omits it for human peers', () => {
    const conversations: ConversationItem[] = [
      {
        peer: {
          id: 'peer-bot',
          nickname: '天气播报机器人',
          avatarSeed: 'seed-1',
          avatarUrl: '',
          bio: '自动播报',
          isBot: true,
        },
        lastMessage: {
          id: 'm1',
          senderId: 'peer-bot',
          content: '今日晴',
          createdAt: '2026-07-01T10:00:00.000Z',
        },
        unreadCount: 1,
      },
      {
        peer: {
          id: 'peer-human',
          nickname: '普通好友',
          avatarSeed: 'seed-2',
          avatarUrl: '',
          bio: '',
        },
        lastMessage: {
          id: 'm2',
          senderId: 'peer-human',
          content: '晚上好',
          createdAt: '2026-07-01T09:00:00.000Z',
        },
        unreadCount: 0,
      },
    ];

    const html = renderToStaticMarkup(
      React.createElement(DmConversationList, {
        conversations,
        currentUserId: 'me',
        activePeerId: null,
        hasMoreConversations: false,
        loadingMoreConversations: false,
        loadMoreError: null,
        onSelectPeer: () => {},
        onLoadMoreConversations: () => {},
      }),
    );
    const botBadgeMatches = html.match(/data-testid="bot-badge"/g) ?? [];
    assert.equal(
      botBadgeMatches.length,
      1,
      'Only the bot peer should render a BotBadge in the conversation list',
    );
  });

  it('renders BotBadge in DmRecipientList for bot recipients and omits it for human recipients', () => {
    const recipients: ShareRecipientItem[] = [
      {
        id: 'rec-bot',
        nickname: '通知助手',
        avatarSeed: 'seed-b',
        avatarUrl: '',
        bio: '自动推送',
        isOfficial: true,
        officialBadge: '官方',
        isBot: true,
        isFollowing: true,
        isFollower: true,
        isMutualFollow: true,
        hasConversation: true,
        canMessage: true,
      },
      {
        id: 'rec-human',
        nickname: '社区同学',
        avatarSeed: 'seed-h',
        avatarUrl: '',
        bio: '人类用户',
        isOfficial: false,
        isFollowing: false,
        isFollower: false,
        isMutualFollow: false,
        hasConversation: false,
        canMessage: true,
      },
    ];

    const html = renderToStaticMarkup(
      React.createElement(DmRecipientList, {
        searchQuery: '',
        onSearchQueryChange: () => {},
        recipients,
        loading: false,
        loadError: null,
        onRetry: () => {},
        onSelectRecipient: () => {},
      }),
    );
    const botBadgeMatches = html.match(/data-testid="bot-badge"/g) ?? [];
    assert.equal(
      botBadgeMatches.length,
      1,
      'Only the bot recipient should render a BotBadge',
    );
    assert.ok(html.includes('data-testid="official-badge"'));
  });
});
