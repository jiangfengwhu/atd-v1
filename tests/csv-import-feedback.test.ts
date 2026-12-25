import assert from 'node:assert/strict';
import test from 'node:test';
import {
  emitSafetySyncForCsvImport,
  getEffectiveImportChanges,
  getEffectivePreviewChanges,
  isSafetyBulkImportCategory,
  resolveCsvImportFeedback,
} from '../client/src/lib/csvImportFeedback';
import {
  type SafetySyncEvent,
  subscribeSafetySync,
} from '../client/src/lib/safetySync';

test('getEffectivePreviewChanges: counts merge vs overwrite changes accurately', () => {
  const zeroMergeSummary = {
    totalRows: 3,
    toAdd: 0,
    toUpdate: 0,
    toRequest: 0,
    toSkip: 2,
    toFail: 1,
    toRemove: 4,
  };

  assert.equal(getEffectivePreviewChanges(zeroMergeSummary, 'merge'), 0);
  assert.equal(getEffectivePreviewChanges(zeroMergeSummary, 'overwrite'), 4);

  const zeroOverwriteSummary = {
    totalRows: 2,
    toAdd: 0,
    toUpdate: 0,
    toRequest: 0,
    toSkip: 2,
    toFail: 0,
    toRemove: 0,
  };

  assert.equal(getEffectivePreviewChanges(zeroOverwriteSummary, 'merge'), 0);
  assert.equal(
    getEffectivePreviewChanges(zeroOverwriteSummary, 'overwrite'),
    0,
  );

  const mixedSummary = {
    totalRows: 6,
    toAdd: 1,
    toUpdate: 2,
    toRequest: 1,
    toSkip: 1,
    toFail: 1,
    toRemove: 3,
  };

  assert.equal(getEffectivePreviewChanges(mixedSummary, 'merge'), 4);
  assert.equal(getEffectivePreviewChanges(mixedSummary, 'overwrite'), 7);
});

test('emitSafetySyncForCsvImport: broadcasts only for safety categories with effective changes > 0', () => {
  assert.equal(isSafetyBulkImportCategory('blocks'), true);
  assert.equal(isSafetyBulkImportCategory('mutes'), true);
  assert.equal(isSafetyBulkImportCategory('muted_words'), true);
  assert.equal(isSafetyBulkImportCategory('follows'), false);
  assert.equal(isSafetyBulkImportCategory('lists'), false);

  const received: SafetySyncEvent[] = [];
  const unsub = subscribeSafetySync((event) => received.push(event));

  try {
    // Zero effective changes (all failed / skipped) must NOT broadcast
    const noOp = emitSafetySyncForCsvImport({
      category: 'blocks',
      summary: {
        totalRows: 2,
        imported: 0,
        updated: 0,
        requested: 0,
        skipped: 1,
        failed: 1,
        removed: 0,
      },
    });
    assert.equal(noOp, null);
    assert.equal(received.length, 0);

    // Non-safety categories must NOT broadcast
    const followsRes = emitSafetySyncForCsvImport({
      category: 'follows',
      summary: {
        totalRows: 2,
        imported: 2,
        updated: 0,
        requested: 0,
        skipped: 0,
        failed: 0,
        removed: 0,
      },
    });
    assert.equal(followsRes, null);
    assert.equal(received.length, 0);

    // blocks / mutes / muted_words with effective changes > 0 MUST broadcast
    const blocksEvt = emitSafetySyncForCsvImport(
      {
        category: 'blocks',
        summary: {
          totalRows: 1,
          imported: 1,
          updated: 0,
          requested: 0,
          skipped: 0,
          failed: 0,
          removed: 0,
        },
      },
      'user-1',
    );
    const mutesEvt = emitSafetySyncForCsvImport(
      {
        category: 'mutes',
        summary: {
          totalRows: 1,
          imported: 0,
          updated: 1,
          requested: 0,
          skipped: 0,
          failed: 0,
          removed: 0,
        },
      },
      'user-1',
    );
    const wordsOverwriteRemoveEvt = emitSafetySyncForCsvImport(
      {
        category: 'muted_words',
        summary: {
          totalRows: 0,
          imported: 0,
          updated: 0,
          requested: 0,
          skipped: 0,
          failed: 0,
          removed: 2,
        },
      },
      'user-1',
    );

    assert.ok(blocksEvt && mutesEvt && wordsOverwriteRemoveEvt);
    assert.deepEqual(
      received.map((e) => ({
        userId: e.userId,
        action: e.action,
        category: e.category,
      })),
      [
        { userId: 'user-1', action: 'safety_bulk_import', category: 'blocks' },
        { userId: 'user-1', action: 'safety_bulk_import', category: 'mutes' },
        {
          userId: 'user-1',
          action: 'safety_bulk_import',
          category: 'muted_words',
        },
      ],
    );
  } finally {
    unsub();
  }
});

test('resolveCsvImportFeedback: classifies success, partial warning, and total failure states', () => {
  const successFeedback = resolveCsvImportFeedback('拉黑名单', {
    summary: {
      totalRows: 3,
      imported: 2,
      updated: 0,
      requested: 0,
      skipped: 1,
      failed: 0,
      removed: 0,
    },
  });
  assert.equal(successFeedback.outcome, 'success');
  assert.equal(successFeedback.effectiveChanges, 2);
  assert.equal(successFeedback.titleText, '导入已完成');
  assert.equal(successFeedback.toastVariant, 'success');
  assert.match(successFeedback.toastMessage, /导入完成：生效 2 条，跳过 1 条/);

  const partialFeedback = resolveCsvImportFeedback('拉黑名单', {
    summary: {
      totalRows: 4,
      imported: 1,
      updated: 1,
      requested: 0,
      skipped: 1,
      failed: 1,
      removed: 0,
    },
  });
  assert.equal(partialFeedback.outcome, 'partial');
  assert.equal(partialFeedback.effectiveChanges, 2);
  assert.equal(partialFeedback.titleText, '部分导入完成');
  assert.equal(partialFeedback.toastVariant, 'warning');
  assert.match(
    partialFeedback.toastMessage,
    /部分导入完成：生效 2 条，跳过 1 条，失败 1 条/,
  );

  const failedFeedback = resolveCsvImportFeedback('拉黑名单', {
    summary: {
      totalRows: 2,
      imported: 0,
      updated: 0,
      requested: 0,
      skipped: 0,
      failed: 2,
      removed: 0,
    },
  });
  assert.equal(failedFeedback.outcome, 'failed');
  assert.equal(failedFeedback.effectiveChanges, 0);
  assert.equal(failedFeedback.titleText, '导入失败');
  assert.equal(failedFeedback.toastVariant, 'error');
  assert.match(
    failedFeedback.toastMessage,
    /导入失败：生效 0 条，跳过 0 条，失败 2 条/,
  );

  const zeroChangeFeedback = resolveCsvImportFeedback('屏蔽名单', {
    summary: {
      totalRows: 2,
      imported: 0,
      updated: 0,
      requested: 0,
      skipped: 2,
      failed: 0,
      removed: 0,
    },
  });
  assert.equal(
    getEffectiveImportChanges({
      totalRows: 2,
      imported: 0,
      updated: 0,
      requested: 0,
      skipped: 2,
      failed: 0,
      removed: 0,
    }),
    0,
  );
  assert.equal(zeroChangeFeedback.outcome, 'partial');
  assert.equal(zeroChangeFeedback.toastVariant, 'warning');
});
