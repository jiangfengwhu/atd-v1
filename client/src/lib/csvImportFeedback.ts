import type { ToastVariant } from '@/components/ui/toast';
import type {
  CsvImportExecuteResponse,
  CsvImportMode,
  CsvImportPreviewResponse,
} from '@/lib/exportApi';
import {
  emitSafetySync,
  type SafetyBulkImportCategory,
  type SafetySyncEvent,
} from '@/lib/safetySync';

export type CsvImportOutcome = 'success' | 'partial' | 'failed';

export interface CsvImportFeedback {
  outcome: CsvImportOutcome;
  effectiveChanges: number;
  titleText: string;
  toastVariant: Extract<ToastVariant, 'success' | 'warning' | 'error'>;
  toastMessage: string;
}

export function getEffectivePreviewChanges(
  summary: CsvImportPreviewResponse['summary'],
  mode: CsvImportMode,
): number {
  return (
    summary.toAdd +
    summary.toUpdate +
    summary.toRequest +
    (mode === 'overwrite' ? summary.toRemove : 0)
  );
}

export function getEffectiveImportChanges(
  summary: CsvImportExecuteResponse['summary'],
): number {
  return (
    summary.imported + summary.updated + summary.requested + summary.removed
  );
}

export function isSafetyBulkImportCategory(
  category: string,
): category is SafetyBulkImportCategory {
  return (
    category === 'blocks' || category === 'mutes' || category === 'muted_words'
  );
}

export function emitSafetySyncForCsvImport(
  result: Pick<CsvImportExecuteResponse, 'category' | 'summary'>,
  userId = '',
): SafetySyncEvent | null {
  if (getEffectiveImportChanges(result.summary) <= 0) {
    return null;
  }
  if (!isSafetyBulkImportCategory(result.category)) {
    return null;
  }
  return emitSafetySync({
    userId,
    action: 'safety_bulk_import',
    category: result.category,
  });
}

export function resolveCsvImportFeedback(
  title: string,
  result: Pick<CsvImportExecuteResponse, 'summary'>,
): CsvImportFeedback {
  const { summary } = result;
  const effectiveChanges = getEffectiveImportChanges(summary);

  if (summary.failed > 0 && effectiveChanges === 0) {
    return {
      outcome: 'failed',
      effectiveChanges,
      titleText: '导入失败',
      toastVariant: 'error',
      toastMessage: `「${title}」导入失败：生效 0 条，跳过 ${summary.skipped} 条，失败 ${summary.failed} 条`,
    };
  }

  if (summary.failed > 0) {
    return {
      outcome: 'partial',
      effectiveChanges,
      titleText: '部分导入完成',
      toastVariant: 'warning',
      toastMessage: `「${title}」部分导入完成：生效 ${effectiveChanges} 条，跳过 ${summary.skipped} 条，失败 ${summary.failed} 条`,
    };
  }

  if (effectiveChanges === 0) {
    return {
      outcome: 'partial',
      effectiveChanges,
      titleText: '未产生有效变更',
      toastVariant: 'warning',
      toastMessage: `「${title}」未产生有效变更：跳过 ${summary.skipped} 条`,
    };
  }

  return {
    outcome: 'success',
    effectiveChanges,
    titleText: '导入已完成',
    toastVariant: 'success',
    toastMessage: `「${title}」导入完成：生效 ${effectiveChanges} 条，跳过 ${summary.skipped} 条`,
  };
}
