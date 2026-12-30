import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import {
  computeAnnouncementStatus,
  validateAnnouncementPayload,
} from '@shared/site-announcements';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { SiteAnnouncementBanner } from '@/components/SiteAnnouncementBanner';
import type { SiteAnnouncementItem } from '@/lib/announcementsApi';
import {
  addGuestDismissedAnnouncementId,
  filterVisibleAnnouncements,
  GUEST_DISMISSED_ANNOUNCEMENTS_STORAGE_KEY,
  getGuestDismissedAnnouncementIds,
  normalizeAnnouncementPlainText,
} from '@/lib/siteAnnouncementStorage';

class MemoryStorage implements Storage {
  private store = new Map<string, string>();
  get length(): number {
    return this.store.size;
  }
  clear(): void {
    this.store.clear();
  }
  getItem(key: string): string | null {
    return this.store.has(key) ? (this.store.get(key) ?? null) : null;
  }
  key(index: number): string | null {
    return Array.from(this.store.keys())[index] ?? null;
  }
  removeItem(key: string): void {
    this.store.delete(key);
  }
  setItem(key: string, value: string): void {
    this.store.set(key, String(value));
  }
}

const originalWindow = globalThis.window;

describe('Site announcements shared validation, guest storage, and banner UI', () => {
  let storage: MemoryStorage;

  beforeEach(() => {
    storage = new MemoryStorage();
    Object.defineProperty(globalThis, 'window', {
      value: { localStorage: storage },
      configurable: true,
      writable: true,
    });
  });

  afterEach(() => {
    Object.defineProperty(globalThis, 'window', {
      value: originalWindow,
      configurable: true,
      writable: true,
    });
  });

  it('validates announcement payloads and computes schedule statuses accurately', () => {
    const emptyRes = validateAnnouncementPayload({ content: '   ' });
    assert.equal(emptyRes.ok, false);
    if (!emptyRes.ok) {
      assert.match(emptyRes.error, /正文不能为空/);
    }

    const badWindow = validateAnnouncementPayload({
      content: '维护通知',
      startsAt: '2027-05-01T12:00:00Z',
      endsAt: '2027-05-01T11:59:59Z',
    });
    assert.equal(badWindow.ok, false);
    if (!badWindow.ok) {
      assert.match(badWindow.error, /结束时间必须晚于开始时间/);
    }

    const valid = validateAnnouncementPayload({
      title: '  系统升级  ',
      content: '  今晚升级维护  ',
      tone: 'warning',
      startsAt: '2027-05-01T10:00:00Z',
      endsAt: '2027-05-01T12:00:00Z',
      isPublished: true,
    });
    assert.equal(valid.ok, true);
    if (valid.ok) {
      assert.equal(valid.data.title, '系统升级');
      assert.equal(valid.data.content, '今晚升级维护');
      assert.equal(valid.data.tone, 'warning');
    }

    const nowMs = Date.parse('2027-05-01T11:00:00Z');
    assert.equal(
      computeAnnouncementStatus(
        {
          isPublished: false,
          startsAt: null,
          endsAt: null,
        },
        nowMs,
      ),
      'draft',
    );
    assert.equal(
      computeAnnouncementStatus(
        {
          isPublished: true,
          startsAt: '2027-05-01T12:00:00Z',
          endsAt: null,
        },
        nowMs,
      ),
      'scheduled',
    );
    assert.equal(
      computeAnnouncementStatus(
        {
          isPublished: true,
          startsAt: '2027-05-01T09:00:00Z',
          endsAt: '2027-05-01T10:00:00Z',
        },
        nowMs,
      ),
      'expired',
    );
    assert.equal(
      computeAnnouncementStatus(
        {
          isPublished: true,
          startsAt: '2027-05-01T10:00:00Z',
          endsAt: '2027-05-01T12:00:00Z',
        },
        nowMs,
      ),
      'active',
    );
  });

  it('persists guest dismissed IDs in localStorage and filters visible announcements per auth mode', () => {
    const items: SiteAnnouncementItem[] = [
      {
        id: 'ann-1',
        title: '公告一',
        content: '第一条内容',
        tone: 'info',
        startsAt: null,
        endsAt: null,
        createdAt: '2027-05-01T10:00:00Z',
        updatedAt: '2027-05-01T10:00:00Z',
        dismissed: false,
      },
      {
        id: 'ann-2',
        title: '公告二',
        content: '第二条内容',
        tone: 'warning',
        startsAt: null,
        endsAt: null,
        createdAt: '2027-05-01T09:00:00Z',
        updatedAt: '2027-05-01T09:00:00Z',
        dismissed: true,
      },
    ];

    assert.deepEqual(getGuestDismissedAnnouncementIds(), []);
    addGuestDismissedAnnouncementId('ann-1');
    addGuestDismissedAnnouncementId('ann-1');
    assert.deepEqual(getGuestDismissedAnnouncementIds(), ['ann-1']);
    assert.equal(
      storage.getItem(GUEST_DISMISSED_ANNOUNCEMENTS_STORAGE_KEY),
      JSON.stringify(['ann-1']),
    );

    const guestVisible = filterVisibleAnnouncements(items, {
      isAuthenticated: false,
      guestDismissedIds: getGuestDismissedAnnouncementIds(),
    });
    assert.deepEqual(
      guestVisible.map((a) => a.id),
      ['ann-2'],
    );

    const authVisible = filterVisibleAnnouncements(items, {
      isAuthenticated: true,
      guestDismissedIds: ['ann-1'],
    });
    assert.deepEqual(
      authVisible.map((a) => a.id),
      ['ann-1'],
    );

    assert.equal(
      normalizeAnnouncementPlainText('  第一行\r\n第二行  '),
      '第一行\n第二行',
    );
  });

  it('renders SiteAnnouncementBanner with XSS-safe plain text, multi-announcement pager, and clean collapse on empty', () => {
    const emptyMarkup = renderToStaticMarkup(
      React.createElement(SiteAnnouncementBanner, { announcements: [] }),
    );
    assert.equal(emptyMarkup, '');

    const xssPayload = '<script>alert("xss")</script>\n<img src=x onerror=1>';
    const items: SiteAnnouncementItem[] = [
      {
        id: 'ann-xss',
        title: '<b>安全测试</b>',
        content: xssPayload,
        tone: 'warning',
        startsAt: null,
        endsAt: null,
        createdAt: '2027-05-01T10:00:00Z',
        updatedAt: '2027-05-01T10:00:00Z',
        dismissed: false,
      },
      {
        id: 'ann-second',
        title: '第二条公告',
        content: '正常正文',
        tone: 'info',
        startsAt: null,
        endsAt: null,
        createdAt: '2027-05-01T09:00:00Z',
        updatedAt: '2027-05-01T09:00:00Z',
        dismissed: false,
      },
    ];

    const html = renderToStaticMarkup(
      React.createElement(SiteAnnouncementBanner, {
        announcements: items,
        onDismiss: () => {},
      }),
    );

    // Must not inject raw HTML tags
    assert.equal(html.includes('<script>'), false);
    assert.equal(html.includes('<img '), false);
    assert.equal(html.includes('<b>安全测试</b>'), false);
    assert.ok(
      html.includes('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;'),
    );
    // Multi-announcement pager & dismiss button present
    assert.ok(html.includes('data-testid="site-announcement-pager"'));
    assert.ok(html.includes('1 / 2'));
    assert.ok(html.includes('data-testid="site-announcement-dismiss"'));

    // Preview mode hides dismiss button
    const previewHtml = renderToStaticMarkup(
      React.createElement(SiteAnnouncementBanner, {
        announcements: [items[0]],
        previewMode: true,
        onDismiss: () => {},
      }),
    );
    assert.equal(
      previewHtml.includes('data-testid="site-announcement-dismiss"'),
      false,
    );
  });
});
