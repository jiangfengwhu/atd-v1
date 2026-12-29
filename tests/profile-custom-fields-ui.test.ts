import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  hasExplicitProfileUrlPrefix,
  inferDefaultProfileFieldType,
  type ProfileLink,
} from '@shared/profile-links';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  ProfileCustomFields,
  ProfilePlainTextFieldPill,
} from '@/components/ProfileCustomFields';
import { ProfileSettingsPanel } from '@/components/ProfileDialog';
import type { UserProfile } from '@/lib/apiTypes';

function makeUser(links: ProfileLink[]): UserProfile {
  return {
    id: 'user-profile-fields-test',
    email: 'dev@example.com',
    nickname: '全栈开发者',
    avatarSeed: 'seed-dev',
    bio: '专注于 Node.js 与 Vue.js 开发',
    links,
    isOfficial: false,
    isBot: false,
    createdAt: '2026-06-01T00:00:00.000Z',
  };
}

describe('ProfileDialog explicit field type controls', () => {
  it('infers default field type strictly from http://, https://, or www. prefixes', () => {
    assert.equal(hasExplicitProfileUrlPrefix('Node.js'), false);
    assert.equal(hasExplicitProfileUrlPrefix('Vue.js'), false);
    assert.equal(hasExplicitProfileUrlPrefix('Next.js'), false);
    assert.equal(hasExplicitProfileUrlPrefix('v2.0'), false);
    assert.equal(hasExplicitProfileUrlPrefix('github.com/alice'), false);
    assert.equal(hasExplicitProfileUrlPrefix('https://example.com'), true);
    assert.equal(hasExplicitProfileUrlPrefix('http://example.com'), true);
    assert.equal(hasExplicitProfileUrlPrefix('www.example.com'), true);

    assert.equal(inferDefaultProfileFieldType('Node.js'), 'text');
    assert.equal(inferDefaultProfileFieldType('Vue.js'), 'text');
    assert.equal(inferDefaultProfileFieldType('v2.0'), 'text');
    assert.equal(inferDefaultProfileFieldType('github.com/alice'), 'text');
    assert.equal(inferDefaultProfileFieldType('https://example.com'), 'url');
    assert.equal(inferDefaultProfileFieldType('http://example.com'), 'url');
    assert.equal(inferDefaultProfileFieldType('www.example.com'), 'url');
  });

  it('renders explicit 纯文本/外链 toggles and status badges for dot-containing text and verified URLs', () => {
    const user = makeUser([
      { label: '技术栈', url: 'Node.js', type: 'text' },
      { label: '框架', url: 'Vue.js', type: 'text' },
      {
        label: '个人博客',
        url: 'https://blog.example.com/',
        verifiedAt: '2026-07-01T12:00:00.000Z',
      },
      {
        label: '示例文本',
        url: 'https://example.com/demo',
        type: 'text',
      },
    ]);

    const html = renderToStaticMarkup(
      React.createElement(ProfileSettingsPanel, {
        active: true,
        user,
        onUpdated: () => {},
      }),
    );

    // All 4 rows render explicit 纯文本 / 外链 segmented toggles
    assert.ok(html.includes('data-testid="profile-dialog-link-type-0"'));
    assert.ok(html.includes('data-testid="profile-dialog-link-type-text-0"'));
    assert.ok(html.includes('data-testid="profile-dialog-link-type-url-0"'));
    assert.ok(html.includes('data-testid="profile-dialog-link-type-2"'));
    assert.ok(html.includes('data-testid="profile-dialog-link-type-3"'));

    // Row 0 (Node.js) is plain text with aria-pressed="true" on text button and 纯文本字段 status
    assert.match(
      html,
      /data-testid="profile-dialog-link-type-text-0"[^>]*aria-pressed="true"/,
    );
    assert.match(
      html,
      /data-testid="profile-dialog-link-type-url-0"[^>]*aria-pressed="false"/,
    );
    assert.match(
      html,
      /data-testid="profile-dialog-link-status-0"[^>]*>纯文本字段</,
    );

    // Row 2 (verified https URL) is URL with aria-pressed="true" on url button and 已验证 status
    assert.match(
      html,
      /data-testid="profile-dialog-link-type-text-2"[^>]*aria-pressed="false"/,
    );
    assert.match(
      html,
      /data-testid="profile-dialog-link-type-url-2"[^>]*aria-pressed="true"/,
    );
    assert.match(
      html,
      /data-testid="profile-dialog-link-status-2"[\s\S]*?已验证/,
    );

    // Row 3 (explicit text containing https://) stays plain text
    assert.match(
      html,
      /data-testid="profile-dialog-link-type-text-3"[^>]*aria-pressed="true"/,
    );
    assert.match(
      html,
      /data-testid="profile-dialog-link-status-3"[^>]*>纯文本字段</,
    );
  });
});

describe('ProfileView ProfileCustomFields plain-text pills and expand/collapse', () => {
  it('renders dot-containing plain-text fields as profile-custom-field-text buttons instead of <a> links', () => {
    const html = renderToStaticMarkup(
      React.createElement(ProfileCustomFields, {
        links: [
          { label: '技术栈', url: 'Node.js', type: 'text' },
          { label: '版本', url: 'v2.0', type: 'text' },
          { label: '示例', url: 'https://example.com', type: 'text' },
          {
            label: 'GitHub',
            url: 'https://github.com/alice',
            verifiedAt: '2026-07-01T12:00:00.000Z',
          },
        ],
      }),
    );

    assert.ok(html.includes('data-testid="profile-links-list"'));

    // 3 plain-text buttons and 1 external <a> link
    const textButtons = html.match(/data-testid="profile-custom-field-text"/g);
    assert.equal(textButtons?.length, 3);
    const anchors = html.match(/<a /g);
    assert.equal(anchors?.length, 1);

    assert.ok(html.includes('技术栈'));
    assert.ok(html.includes('Node.js'));
    assert.ok(html.includes('v2.0'));
    assert.ok(!html.includes('href="https://node.js/"'));
    assert.ok(html.includes('href="https://github.com/alice"'));
    assert.ok(html.includes('data-verified="true"'));
  });

  it('supports collapsed and expanded states on ProfilePlainTextFieldPill while preserving title tooltip', () => {
    const longValue =
      'TypeScript / Node.js / Vue.js / Cloudflare Workers / D1 / 分布式系统架构设计与性能优化实践';

    const collapsedHtml = renderToStaticMarkup(
      React.createElement(ProfilePlainTextFieldPill, {
        label: '技术栈',
        value: longValue,
        defaultExpanded: false,
      }),
    );
    assert.ok(
      collapsedHtml.includes('data-testid="profile-custom-field-text"'),
    );
    assert.ok(collapsedHtml.includes('data-expanded="false"'));
    assert.ok(collapsedHtml.includes('aria-expanded="false"'));
    assert.ok(collapsedHtml.includes(`title="技术栈：${longValue}"`));
    assert.ok(collapsedHtml.includes('max-w-[240px] truncate'));

    const expandedHtml = renderToStaticMarkup(
      React.createElement(ProfilePlainTextFieldPill, {
        label: '技术栈',
        value: longValue,
        defaultExpanded: true,
      }),
    );
    assert.ok(expandedHtml.includes('data-expanded="true"'));
    assert.ok(expandedHtml.includes('aria-expanded="true"'));
    assert.ok(expandedHtml.includes(`title="技术栈：${longValue}"`));
    assert.ok(expandedHtml.includes('break-words whitespace-pre-wrap'));
    assert.ok(!expandedHtml.includes('max-w-[240px] truncate'));
  });
});
