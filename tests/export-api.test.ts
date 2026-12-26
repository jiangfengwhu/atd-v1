import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { ApiError } from '../client/src/lib/apiClient';
import {
  type CsvImportExecuteResponse,
  type CsvImportPreviewResponse,
  downloadCategoryCsv,
  downloadFullArchive,
  ExportRateLimitError,
  importCategoryCsv,
  previewCategoryCsvImport,
} from '../client/src/lib/exportApi';

interface MockAnchor {
  href: string;
  download: string;
  rel: string;
  style: { display: string };
  clicked: boolean;
  click: () => void;
}

interface DownloadCapture {
  blob: Blob;
  url: string;
  anchor: MockAnchor;
  appended: boolean;
  removed: boolean;
}

describe('exportApi client helpers: error/rate-limit parsing, CSV import, and export downloads', () => {
  const originalFetch = globalThis.fetch;
  const originalDocument = globalThis.document;
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;
  const originalSetTimeout = globalThis.setTimeout;

  let downloads: DownloadCapture[] = [];
  let revokedUrls: string[] = [];

  beforeEach(() => {
    downloads = [];
    revokedUrls = [];
    let urlCounter = 0;

    URL.createObjectURL = (blob: Blob | MediaSource) => {
      urlCounter += 1;
      const url = `blob:mock-${urlCounter}`;
      downloads.push({
        blob: blob as Blob,
        url,
        anchor: {
          href: '',
          download: '',
          rel: '',
          style: { display: '' },
          clicked: false,
          click() {
            this.clicked = true;
          },
        },
        appended: false,
        removed: false,
      });
      return url;
    };

    URL.revokeObjectURL = (url: string) => {
      revokedUrls.push(url);
    };

    Object.defineProperty(globalThis, 'setTimeout', {
      value: (fn: (...args: unknown[]) => void) => {
        fn();
        return 0;
      },
      configurable: true,
      writable: true,
    });

    Object.defineProperty(globalThis, 'document', {
      value: {
        createElement: (tag: string) => {
          assert.equal(tag, 'a');
          const current = downloads[downloads.length - 1];
          assert.ok(current, 'expected createObjectURL before createElement');
          return current.anchor;
        },
        body: {
          appendChild: (node: MockAnchor) => {
            const current = downloads.find((item) => item.anchor === node);
            if (current) current.appended = true;
            return node;
          },
          removeChild: (node: MockAnchor) => {
            const current = downloads.find((item) => item.anchor === node);
            if (current) current.removed = true;
            return node;
          },
        },
      },
      configurable: true,
      writable: true,
    });
  });

  afterEach(() => {
    Object.defineProperty(globalThis, 'fetch', {
      value: originalFetch,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, 'document', {
      value: originalDocument,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, 'setTimeout', {
      value: originalSetTimeout,
      configurable: true,
      writable: true,
    });
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
  });

  it('parses 429 JSON rate-limit responses and Retry-After header fallback for export endpoints', async () => {
    Object.defineProperty(globalThis, 'fetch', {
      value: async () =>
        new Response(
          JSON.stringify({
            error: '导出过于频繁，请稍后再试',
            retryAfterSeconds: 180,
            nextAvailableAt: '2026-12-26T12:00:00.000Z',
          }),
          {
            status: 429,
            headers: {
              'Content-Type': 'application/json',
              'Retry-After': '999',
            },
          },
        ),
      configurable: true,
      writable: true,
    });

    await assert.rejects(
      () => downloadFullArchive(),
      (err: unknown) => {
        assert.ok(err instanceof ExportRateLimitError);
        assert.ok(err instanceof ApiError);
        assert.equal(err.status, 429);
        assert.equal(err.message, '导出过于频繁，请稍后再试');
        assert.equal(err.retryAfterSeconds, 180);
        assert.equal(err.nextAvailableAt, '2026-12-26T12:00:00.000Z');
        return true;
      },
    );

    Object.defineProperty(globalThis, 'fetch', {
      value: async () =>
        new Response('Too Many Requests', {
          status: 429,
          headers: { 'Retry-After': '45' },
        }),
      configurable: true,
      writable: true,
    });

    await assert.rejects(
      () => downloadCategoryCsv('blocks'),
      (err: unknown) => {
        assert.ok(err instanceof ExportRateLimitError);
        assert.equal(err.status, 429);
        assert.equal(err.message, '导出失败 (429)');
        assert.equal(err.retryAfterSeconds, 45);
        assert.equal(err.nextAvailableAt, null);
        return true;
      },
    );
  });

  it('parses 429 rate-limit and non-429 fallback prefixes distinctly for export vs import', async () => {
    const file = new File(['user_id\nu1\n'], 'blocks.csv', {
      type: 'text/csv',
    });

    // Import 429 with non-JSON body falls back to '导入失败 (429)' and Retry-After header
    Object.defineProperty(globalThis, 'fetch', {
      value: async () =>
        new Response('rate limited', {
          status: 429,
          headers: { 'Retry-After': '30' },
        }),
      configurable: true,
      writable: true,
    });

    await assert.rejects(
      () => previewCategoryCsvImport('blocks', file),
      (err: unknown) => {
        assert.ok(err instanceof ExportRateLimitError);
        assert.equal(err.status, 429);
        assert.equal(err.message, '导入失败 (429)');
        assert.equal(err.retryAfterSeconds, 30);
        assert.equal(err.nextAvailableAt, null);
        return true;
      },
    );

    // Export non-429 non-JSON error uses '导出失败' prefix
    Object.defineProperty(globalThis, 'fetch', {
      value: async () => new Response('Internal Error', { status: 500 }),
      configurable: true,
      writable: true,
    });

    await assert.rejects(
      () => downloadFullArchive(),
      (err: unknown) => {
        assert.ok(err instanceof ApiError);
        assert.equal(err instanceof ExportRateLimitError, false);
        assert.equal(err.status, 500);
        assert.equal(err.message, '导出失败 (500)');
        return true;
      },
    );

    // Import non-429 non-JSON error uses '导入失败' prefix
    Object.defineProperty(globalThis, 'fetch', {
      value: async () => new Response('Bad Gateway', { status: 502 }),
      configurable: true,
      writable: true,
    });

    await assert.rejects(
      () => importCategoryCsv('mutes', file, 'overwrite'),
      (err: unknown) => {
        assert.ok(err instanceof ApiError);
        assert.equal(err instanceof ExportRateLimitError, false);
        assert.equal(err.status, 502);
        assert.equal(err.message, '导入失败 (502)');
        return true;
      },
    );

    // Import JSON error payload overrides default prefix
    Object.defineProperty(globalThis, 'fetch', {
      value: async () =>
        new Response(JSON.stringify({ error: 'CSV 表头缺失 user_id' }), {
          status: 400,
          headers: { 'Content-Type': 'application/json' },
        }),
      configurable: true,
      writable: true,
    });

    await assert.rejects(
      () => previewCategoryCsvImport('follows', file),
      (err: unknown) => {
        assert.ok(err instanceof ApiError);
        assert.equal(err.status, 400);
        assert.equal(err.message, 'CSV 表头缺失 user_id');
        return true;
      },
    );
  });

  it('uploads FormData with expected paths and mode defaults for previewCategoryCsvImport and importCategoryCsv', async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    const previewPayload: CsvImportPreviewResponse = {
      category: 'muted_words',
      mode: 'merge',
      headers: ['keyword'],
      summary: {
        totalRows: 2,
        toAdd: 2,
        toUpdate: 0,
        toRequest: 0,
        toSkip: 0,
        toFail: 0,
        toRemove: 0,
      },
      issues: [],
      canApply: true,
    };
    const executePayload: CsvImportExecuteResponse = {
      category: 'muted_words',
      mode: 'overwrite',
      summary: {
        totalRows: 2,
        imported: 2,
        updated: 0,
        requested: 0,
        skipped: 0,
        failed: 0,
        removed: 1,
      },
      issues: [],
      importedAt: '2026-12-26T08:00:00.000Z',
    };

    Object.defineProperty(globalThis, 'fetch', {
      value: async (url: string, init?: RequestInit) => {
        calls.push({ url, init });
        const payload = url.endsWith('/preview')
          ? previewPayload
          : executePayload;
        return new Response(JSON.stringify(payload), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      },
      configurable: true,
      writable: true,
    });

    const csvFile = new File(['keyword\nspam\n'], 'muted_words.csv', {
      type: 'text/csv',
    });

    // Default mode should be 'merge'
    const previewResult = await previewCategoryCsvImport(
      'muted_words',
      csvFile,
    );
    assert.deepEqual(previewResult, previewPayload);

    // Explicit overwrite mode
    const importResult = await importCategoryCsv(
      'muted_words',
      csvFile,
      'overwrite',
    );
    assert.deepEqual(importResult, executePayload);

    assert.equal(calls.length, 2);

    assert.equal(calls[0].url, '/api/imports/csv/muted_words/preview');
    assert.equal(calls[0].init?.method, 'POST');
    assert.equal(calls[0].init?.credentials, 'same-origin');
    assert.ok(calls[0].init?.body instanceof FormData);
    assert.equal(calls[0].init.body.get('mode'), 'merge');
    const previewFile = calls[0].init.body.get('file');
    assert.ok(previewFile instanceof File);
    assert.equal(previewFile.name, 'muted_words.csv');

    assert.equal(calls[1].url, '/api/imports/csv/muted_words');
    assert.equal(calls[1].init?.method, 'POST');
    assert.equal(calls[1].init?.credentials, 'same-origin');
    assert.ok(calls[1].init?.body instanceof FormData);
    assert.equal(calls[1].init.body.get('mode'), 'overwrite');
    const executeFile = calls[1].init.body.get('file');
    assert.ok(executeFile instanceof File);
    assert.equal(executeFile.name, 'muted_words.csv');
  });

  it('downloads full archive JSON, parses Content-Disposition filename, and falls back gracefully on invalid JSON summary', async () => {
    const validArchive = {
      exportedAt: '2026-12-26T09:00:00.000Z',
      schemaVersion: '2.0',
      truncated: true,
      summary: {
        posts: 3,
        postEditHistory: 1,
        comments: 4,
        commentReplies: 2,
        bookmarks: 5,
        likes: 6,
        reposts: 1,
        follows: 2,
        followers: 3,
        lists: 1,
        listMembers: 2,
        blocks: 0,
        mutes: 1,
        mutedWords: 2,
        totalRecords: 33,
        truncatedCategories: ['posts'],
      },
    };

    const requests: Array<{ url: string; init?: RequestInit }> = [];
    Object.defineProperty(globalThis, 'fetch', {
      value: async (url: string, init?: RequestInit) => {
        requests.push({ url, init });
        return new Response(JSON.stringify(validArchive), {
          status: 200,
          headers: {
            'Content-Type': 'application/json',
            'Content-Disposition':
              "attachment; filename*=UTF-8''atd-archive-2026%E5%B9%B4.json",
            'X-Export-Schema-Version': '1.0',
            'X-Export-Truncated': 'false',
            'X-Export-Next-Available-At': '2026-12-27T09:00:00.000Z',
          },
        });
      },
      configurable: true,
      writable: true,
    });

    const result = await downloadFullArchive();
    assert.equal(requests[0].url, '/api/exports/archive');
    assert.equal(requests[0].init?.method, 'GET');
    assert.equal(requests[0].init?.credentials, 'same-origin');

    assert.equal(result.filename, 'atd-archive-2026年.json');
    assert.equal(result.exportedAt, '2026-12-26T09:00:00.000Z');
    assert.equal(result.schemaVersion, '2.0');
    assert.equal(result.truncated, true);
    assert.equal(result.nextAvailableAt, '2026-12-27T09:00:00.000Z');
    assert.deepEqual(result.summary, validArchive.summary);

    assert.equal(downloads.length, 1);
    assert.equal(downloads[0].blob.type, 'application/json; charset=utf-8');
    assert.equal(downloads[0].anchor.download, 'atd-archive-2026年.json');
    assert.equal(downloads[0].anchor.clicked, true);
    assert.equal(downloads[0].appended, true);
    assert.equal(downloads[0].removed, true);
    assert.deepEqual(revokedUrls, ['blob:mock-1']);

    // Invalid JSON body must still trigger download and fall back to response headers
    Object.defineProperty(globalThis, 'fetch', {
      value: async () =>
        new Response('{not-valid-json', {
          status: 200,
          headers: {
            'X-Export-Schema-Version': '1.5',
            'X-Export-Truncated': 'true',
            'X-Export-Next-Available-At': '2026-12-28T00:00:00.000Z',
          },
        }),
      configurable: true,
      writable: true,
    });

    const fallbackResult = await downloadFullArchive();
    assert.equal(fallbackResult.filename, 'atd-personal-archive.json');
    assert.equal(fallbackResult.schemaVersion, '1.5');
    assert.equal(fallbackResult.truncated, true);
    assert.equal(fallbackResult.nextAvailableAt, '2026-12-28T00:00:00.000Z');
    assert.equal(fallbackResult.summary, null);
    assert.equal(downloads.length, 2);
    assert.equal(downloads[1].anchor.download, 'atd-personal-archive.json');
    assert.equal(downloads[1].anchor.clicked, true);
    assert.equal(await downloads[1].blob.text(), '{not-valid-json');
  });

  it('downloads category CSV with filename header parsing and record count metadata', async () => {
    const requests: Array<{ url: string; init?: RequestInit }> = [];
    Object.defineProperty(globalThis, 'fetch', {
      value: async (url: string, init?: RequestInit) => {
        requests.push({ url, init });
        return new Response('user_id,nickname\nu1,Alice\n', {
          status: 200,
          headers: {
            'Content-Type': 'text/csv; charset=utf-8',
            'Content-Disposition':
              'attachment; filename="atd-follows-2026.csv"',
            'X-Export-Record-Count': '12',
            'X-Export-Truncated': 'true',
          },
        });
      },
      configurable: true,
      writable: true,
    });

    const result = await downloadCategoryCsv('follows');
    assert.equal(requests[0].url, '/api/exports/csv/follows');
    assert.equal(requests[0].init?.method, 'GET');
    assert.equal(requests[0].init?.credentials, 'same-origin');

    assert.deepEqual(result, {
      category: 'follows',
      filename: 'atd-follows-2026.csv',
      recordCount: 12,
      truncated: true,
    });
    assert.equal(downloads.length, 1);
    assert.equal(downloads[0].anchor.download, 'atd-follows-2026.csv');
    assert.equal(downloads[0].anchor.clicked, true);
    assert.equal(
      await downloads[0].blob.text(),
      'user_id,nickname\nu1,Alice\n',
    );

    // Fallback filename and invalid/missing record count header
    Object.defineProperty(globalThis, 'fetch', {
      value: async () =>
        new Response('keyword\ntest\n', {
          status: 200,
          headers: {
            'Content-Type': 'text/csv',
            'X-Export-Record-Count': 'not-a-number',
          },
        }),
      configurable: true,
      writable: true,
    });

    const fallbackCsv = await downloadCategoryCsv('muted_words');
    assert.deepEqual(fallbackCsv, {
      category: 'muted_words',
      filename: 'atd-muted_words.csv',
      recordCount: 0,
      truncated: false,
    });
    assert.equal(downloads.length, 2);
    assert.equal(downloads[1].anchor.download, 'atd-muted_words.csv');
  });
});
