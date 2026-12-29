import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { ProfileLinkVerifyFailureCode } from '@shared/profile-links';
import {
  buildPostSaveUnverifiedNotice,
  buildVerifySummaryNotice,
  getFailedAddedOrModifiedLinks,
  getProfileLinkFailureDiagnostic,
  mergeVerificationDiagnosticsMap,
  mergeVerifiedLinksIntoDraft,
  syncSavedLinksPreservingKeys,
} from '@/lib/profileLinkDiagnostics';

describe('profileLinkDiagnostics Chinese messages and summary notices', () => {
  it('produces distinct Chinese diagnostic titles and suggestions for all 7 failure codes', () => {
    const cases: Array<{
      code: ProfileLinkVerifyFailureCode;
      httpStatus?: number;
      expectedTitleFragment: string;
    }> = [
      {
        code: 'blocked_or_unsupported_url',
        expectedTitleFragment: '安全策略限制',
      },
      { code: 'dns_error', expectedTitleFragment: 'DNS' },
      { code: 'timeout', expectedTitleFragment: '超时' },
      { code: 'redirect_error', expectedTitleFragment: '重定向' },
      {
        code: 'http_error',
        httpStatus: 403,
        expectedTitleFragment: 'HTTP 403',
      },
      {
        code: 'http_error',
        httpStatus: 500,
        expectedTitleFragment: 'HTTP 500',
      },
      { code: 'non_html', expectedTitleFragment: 'HTML' },
      { code: 'missing_rel_me', expectedTitleFragment: 'rel="me"' },
    ];

    const seenTitles = new Set<string>();
    for (const tc of cases) {
      const diag = getProfileLinkFailureDiagnostic(tc.code, tc.httpStatus);
      assert.ok(
        diag.title.includes(tc.expectedTitleFragment),
        `Expected "${diag.title}" to include "${tc.expectedTitleFragment}"`,
      );
      assert.ok(
        diag.suggestion.length >= 10,
        `Expected non-empty suggestion for ${tc.code}`,
      );
      seenTitles.add(diag.title);
    }
    assert.equal(seenTitles.size, cases.length);
  });

  it('builds accurate summary notices without hardcoding missing rel="me" when verified === 0', () => {
    const zeroNotice = buildVerifySummaryNotice({
      total: 2,
      verified: 0,
      unverified: 2,
    });
    assert.ok(zeroNotice);
    assert.equal(zeroNotice.tone, 'warning');
    assert.equal(zeroNotice.message.includes('rel="me"'), false);
    assert.ok(zeroNotice.message.includes('0/2'));

    const partialNotice = buildVerifySummaryNotice({
      total: 3,
      verified: 1,
      unverified: 2,
    });
    assert.ok(partialNotice);
    assert.equal(partialNotice.tone, 'warning');
    assert.ok(partialNotice.message.includes('1/3'));
    assert.ok(partialNotice.message.includes('2 条未通过'));

    const allOkNotice = buildVerifySummaryNotice({
      total: 2,
      verified: 2,
      unverified: 0,
    });
    assert.ok(allOkNotice);
    assert.equal(allOkNotice.tone, 'success');
    assert.ok(allOkNotice.message.includes('全部 2 条'));

    assert.equal(
      buildVerifySummaryNotice({ total: 0, verified: 0, unverified: 0 }),
      null,
    );

    const postSave = buildPostSaveUnverifiedNotice(1, 1, 2);
    assert.equal(postSave.tone, 'warning');
    assert.ok(postSave.message.includes('个人资料已保存'));
    assert.ok(postSave.message.includes('1 条新增或修改的外链未通过'));
  });
});

describe('profileLinkDiagnostics draft preservation and post-save detection', () => {
  it('merges verifiedAt only into matching unchanged saved rows while preserving all unsaved drafts', () => {
    const draftRows = [
      {
        key: 'row-1',
        label: '博客（编辑中标题）',
        url: 'https://blog.example.com/',
        savedUrl: 'https://blog.example.com/',
        verifiedAt: undefined,
      },
      {
        key: 'row-2',
        label: 'GitHub',
        url: 'https://github.com/alice-draft',
        savedUrl: 'https://github.com/alice',
        verifiedAt: '2026-06-01T00:00:00.000Z',
      },
      {
        key: 'row-3',
        label: '未保存的新链接',
        url: 'https://draft.example.com',
      },
    ];

    const merged = mergeVerifiedLinksIntoDraft(draftRows, [
      {
        label: '旧博客名',
        url: 'https://blog.example.com/',
        verifiedAt: '2026-07-01T12:00:00.000Z',
      },
      {
        label: 'GitHub',
        url: 'https://github.com/alice',
        verifiedAt: undefined,
      },
    ]);

    assert.equal(merged.length, 3);
    // Saved unchanged row gets updated verifiedAt while keeping edited label draft
    assert.equal(merged[0].key, 'row-1');
    assert.equal(merged[0].label, '博客（编辑中标题）');
    assert.equal(merged[0].verifiedAt, '2026-07-01T12:00:00.000Z');
    // Row with edited URL draft is untouched
    assert.equal(merged[1].url, 'https://github.com/alice-draft');
    assert.equal(merged[1].verifiedAt, '2026-06-01T00:00:00.000Z');
    // Unsaved new row is completely preserved
    assert.deepEqual(merged[2], draftRows[2]);
  });

  it('identifies failed newly added or modified links while ignoring unchanged previously unverified links', () => {
    const prevSaved = [
      { label: 'Old Unverified', url: 'https://old.example.com/' },
    ];
    // Case 1: Only bio changed, links unchanged -> should not stay open
    const unchangedFailures = getFailedAddedOrModifiedLinks(
      prevSaved,
      prevSaved,
      [
        {
          url: 'https://old.example.com/',
          verified: false,
          checked: false,
        },
      ],
    );
    assert.equal(unchangedFailures.length, 0);

    // Case 2: Added new link that fails with HTTP 403 -> should stay open
    const nextSaved = [
      { label: 'Old Unverified', url: 'https://old.example.com/' },
      { label: 'New Blocked', url: 'https://blocked.example.com/' },
    ];
    const newFailures = getFailedAddedOrModifiedLinks(prevSaved, nextSaved, [
      {
        url: 'https://old.example.com/',
        verified: false,
        checked: false,
      },
      {
        url: 'https://blocked.example.com/',
        verified: false,
        checked: true,
        failureCode: 'http_error',
        httpStatus: 403,
      },
    ]);
    assert.equal(newFailures.length, 1);
    assert.equal(newFailures[0].failureCode, 'http_error');
    assert.equal(newFailures[0].httpStatus, 403);

    // Case 3: Added new link that passes verification -> should auto-close
    const allPassed = getFailedAddedOrModifiedLinks(prevSaved, nextSaved, [
      {
        url: 'https://old.example.com/',
        verified: false,
        checked: false,
      },
      {
        url: 'https://blocked.example.com/',
        verified: true,
        verifiedAt: '2026-07-01T12:00:00.000Z',
        checked: true,
      },
    ]);
    assert.equal(allPassed.length, 0);

    // Case 4: Added new link pending async verification (checked: false, no failureCode) -> should not report failure
    const pendingAsync = getFailedAddedOrModifiedLinks(prevSaved, nextSaved, [
      {
        url: 'https://old.example.com/',
        verified: false,
        checked: false,
      },
      {
        url: 'https://blocked.example.com/',
        verified: false,
        checked: false,
      },
    ]);
    assert.equal(pendingAsync.length, 0);
  });

  it('merges diagnostics map and clears resolved entries while syncing saved link keys', () => {
    const initial = mergeVerificationDiagnosticsMap({}, [
      {
        url: 'https://blog.example.com/',
        verified: false,
        checked: true,
        failureCode: 'timeout',
      },
    ]);
    assert.equal(initial['https://blog.example.com/']?.failureCode, 'timeout');

    const cleared = mergeVerificationDiagnosticsMap(initial, [
      {
        url: 'https://blog.example.com/',
        verified: true,
        verifiedAt: '2026-07-01T12:00:00.000Z',
        checked: true,
      },
    ]);
    assert.equal(cleared['https://blog.example.com/'], undefined);

    const synced = syncSavedLinksPreservingKeys(
      [{ key: 'k1', label: 'Blog', url: 'blog.example.com' }],
      [
        {
          label: 'Blog',
          url: 'https://blog.example.com/',
          verifiedAt: '2026-07-01T12:00:00.000Z',
        },
      ],
      () => 'k-new',
    );
    assert.equal(synced[0].key, 'k1');
    assert.equal(synced[0].savedUrl, 'https://blog.example.com/');
    assert.equal(synced[0].verifiedAt, '2026-07-01T12:00:00.000Z');
  });

  it('preserves row keys for plain-text fields and never flags them as failed verification items', () => {
    const synced = syncSavedLinksPreservingKeys(
      [
        { key: 'text-1', label: '所在地', url: '上海', type: 'text' },
        {
          key: 'text-2',
          label: '示例链接文本',
          url: 'https://example.com',
          type: 'text',
        },
        {
          key: 'url-1',
          label: 'GitHub',
          url: 'github.com/alice',
          type: 'url',
        },
      ],
      [
        { label: '所在地', url: '上海', type: 'text' },
        { label: '示例链接文本', url: 'https://example.com', type: 'text' },
        { label: 'GitHub', url: 'https://github.com/alice' },
      ],
      () => 'k-new',
    );
    assert.equal(synced[0].key, 'text-1');
    assert.equal(synced[0].type, 'text');
    assert.equal(synced[0].typeLocked, true);
    assert.equal(synced[0].savedType, 'text');
    assert.equal(synced[0].verifiedAt, undefined);
    assert.equal(synced[1].key, 'text-2');
    assert.equal(synced[1].type, 'text');
    assert.equal(synced[1].savedType, 'text');
    assert.equal(synced[2].key, 'url-1');
    assert.equal(synced[2].type, 'url');
    assert.equal(synced[2].savedType, 'url');

    const failed = getFailedAddedOrModifiedLinks(
      [],
      [
        { label: '技术栈', url: 'Node.js', type: 'text' },
        { label: '示例', url: 'https://example.com', type: 'text' },
      ],
      [],
    );
    assert.equal(failed.length, 0);

    // Switching an existing saved URL row to plain text should prevent merging verifiedAt
    const mergedAfterTypeSwitch = mergeVerifiedLinksIntoDraft(
      [
        {
          key: 'row-url',
          label: '示例',
          url: 'https://blog.example.com/',
          type: 'text',
          savedUrl: 'https://blog.example.com/',
          savedType: 'url',
          verifiedAt: undefined,
        },
      ],
      [
        {
          label: '示例',
          url: 'https://blog.example.com/',
          verifiedAt: '2026-07-01T12:00:00.000Z',
        },
      ],
    );
    assert.equal(mergedAfterTypeSwitch[0].verifiedAt, undefined);
  });
});
