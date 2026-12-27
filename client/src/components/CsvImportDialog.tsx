import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Copy,
  Download,
  FileSpreadsheet,
  Loader2,
  Upload,
} from 'lucide-react';
import * as React from 'react';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  SettingsDialogBody,
  SettingsDialogContent,
} from '@/components/ui/dialog';
import type { ToastVariant } from '@/components/ui/toast';
import { ApiError } from '@/lib/apiClient';
import {
  getEffectivePreviewChanges,
  resolveCsvImportFeedback,
} from '@/lib/csvImportFeedback';
import {
  buildImportIssuesCsv,
  type CsvImportExecuteResponse,
  type CsvImportMode,
  type CsvImportPreviewResponse,
  type ExportCsvCategory,
  ExportRateLimitError,
  formatExportCooldown,
  importCategoryCsv,
  MAX_IMPORT_CSV_BYTES,
  previewCategoryCsvImport,
  triggerBrowserDownload,
} from '@/lib/exportApi';
import { cn } from '@/lib/utils';

export interface CsvImportDialogProps {
  open: boolean;
  category: ExportCsvCategory | null;
  title: string;
  onOpenChange: (open: boolean) => void;
  onImported?: (result: CsvImportExecuteResponse) => void;
  onToast?: (message: string, variant?: ToastVariant) => void;
}

const CATEGORY_HINTS: Record<ExportCsvCategory, string> = {
  follows:
    '支持表头：user_id（必需）、nickname、bio、followed_at。私密账号将自动发送关注申请。',
  blocks:
    '支持表头：user_id（必需）、nickname、blocked_at。官方账号不可拉黑，拉黑时将自动清理双向关注关系。',
  mutes:
    '支持表头：user_id（必需）、nickname、mute_notifications、expires_at、muted_at。已过期项将自动跳过。',
  muted_words:
    '支持表头：keyword（必需）、target、actor_scope、mute_notifications、expires_at。最多保留 50 条生效规则。',
  lists:
    '支持表头：list_name（必需）、list_description、member_user_id。最多 20 个列表，单列表最多 200 名成员。',
};

export function CsvImportDialog({
  open,
  category,
  title,
  onOpenChange,
  onImported,
  onToast,
}: CsvImportDialogProps) {
  const [selectedFile, setSelectedFile] = React.useState<File | null>(null);
  const [mode, setMode] = React.useState<CsvImportMode>('merge');
  const [overwriteConfirmed, setOverwriteConfirmed] = React.useState(false);
  const [previewLoading, setPreviewLoading] = React.useState(false);
  const [preview, setPreview] = React.useState<CsvImportPreviewResponse | null>(
    null,
  );
  const [executing, setExecuting] = React.useState(false);
  const [result, setResult] = React.useState<CsvImportExecuteResponse | null>(
    null,
  );
  const [error, setError] = React.useState<string | null>(null);
  const [copiedReport, setCopiedReport] = React.useState(false);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const resetState = React.useCallback(() => {
    setSelectedFile(null);
    setMode('merge');
    setOverwriteConfirmed(false);
    setPreviewLoading(false);
    setPreview(null);
    setExecuting(false);
    setResult(null);
    setError(null);
    setCopiedReport(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }, []);

  React.useEffect(() => {
    if (!open) {
      resetState();
    }
  }, [open, resetState]);

  const runPreview = React.useCallback(
    async (
      targetCategory: ExportCsvCategory,
      file: File,
      nextMode: CsvImportMode,
    ) => {
      setPreviewLoading(true);
      setError(null);
      setResult(null);
      setPreview(null);
      setOverwriteConfirmed(false);
      try {
        const nextPreview = await previewCategoryCsvImport(
          targetCategory,
          file,
          nextMode,
        );
        setPreview(nextPreview);
      } catch (err) {
        if (err instanceof ExportRateLimitError) {
          const waitText = err.retryAfterSeconds
            ? `，请 ${formatExportCooldown(err.retryAfterSeconds)} 后再试`
            : '';
          setError(`${err.message}${waitText}`);
        } else {
          setError(
            err instanceof ApiError
              ? err.message
              : '预检 CSV 文件失败，请检查文件格式后重试',
          );
        }
      } finally {
        setPreviewLoading(false);
      }
    },
    [],
  );

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    if (!file || !category) return;

    if (file.size > MAX_IMPORT_CSV_BYTES) {
      setSelectedFile(null);
      setPreview(null);
      setResult(null);
      setError('CSV 文件大小不能超过 1 MiB，请拆分后再导入');
      return;
    }

    setSelectedFile(file);
    void runPreview(category, file, mode);
  };

  const handleModeChange = (nextMode: CsvImportMode) => {
    if (nextMode === mode) return;
    setMode(nextMode);
    setOverwriteConfirmed(false);
    if (selectedFile && category) {
      void runPreview(category, selectedFile, nextMode);
    }
  };

  const effectivePreviewChanges = preview
    ? getEffectivePreviewChanges(preview.summary, mode)
    : 0;
  const hasEffectivePreviewChanges = effectivePreviewChanges > 0;

  const handleExecuteImport = async () => {
    if (
      !category ||
      !selectedFile ||
      !preview ||
      !hasEffectivePreviewChanges ||
      executing
    ) {
      return;
    }
    if (mode === 'overwrite' && !overwriteConfirmed) return;

    setExecuting(true);
    setError(null);
    try {
      const execResult = await importCategoryCsv(category, selectedFile, mode);
      setResult(execResult);
      onImported?.(execResult);
      const feedback = resolveCsvImportFeedback(title, execResult);
      onToast?.(feedback.toastMessage, feedback.toastVariant);
    } catch (err) {
      if (err instanceof ExportRateLimitError) {
        const waitText = err.retryAfterSeconds
          ? `，请 ${formatExportCooldown(err.retryAfterSeconds)} 后再试`
          : '';
        setError(`${err.message}${waitText}`);
      } else {
        setError(
          err instanceof ApiError
            ? err.message
            : `导入「${title}」失败，请稍后重试`,
        );
      }
    } finally {
      setExecuting(false);
    }
  };

  const activeIssues = result ? result.issues : (preview?.issues ?? []);

  const handleCopyIssuesReport = async () => {
    if (activeIssues.length === 0) return;
    const text = activeIssues
      .map(
        (issue) =>
          `第 ${issue.lineNumber} 行 [${issue.kind === 'failed' ? '失败' : '跳过'}] ${issue.identifier}：${issue.reason}`,
      )
      .join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedReport(true);
      onToast?.('已复制异常明细报告', 'success');
      setTimeout(() => setCopiedReport(false), 2000);
    } catch {
      onToast?.('复制失败，请尝试下载报告', 'error');
    }
  };

  const handleDownloadIssuesReport = () => {
    if (!category || activeIssues.length === 0) return;
    const csv = buildImportIssuesCsv(activeIssues);
    const blob = new Blob([csv], { type: 'text/csv; charset=utf-8' });
    triggerBrowserDownload(blob, `atd-${category}-import-issues.csv`);
  };

  const canConfirmImport =
    Boolean(preview) &&
    hasEffectivePreviewChanges &&
    !previewLoading &&
    !executing &&
    !result &&
    (mode === 'merge' || overwriteConfirmed);

  const resultFeedback = result
    ? resolveCsvImportFeedback(title, result)
    : null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <SettingsDialogContent
        data-testid="csv-import-dialog"
        className="sm:max-w-xl"
      >
        <div className="flex shrink-0 items-start gap-3 pr-8">
          <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-accent-soft text-accent-text">
            <Upload className="h-5 w-5" />
          </div>
          <DialogHeader className="min-w-0 flex-1 space-y-1">
            <DialogTitle>导入「{title}」CSV</DialogTitle>
            <DialogDescription>
              {category ? CATEGORY_HINTS[category] : '选择 CSV 文件并预检变更'}
            </DialogDescription>
          </DialogHeader>
        </div>

        <SettingsDialogBody className="mt-4 space-y-4">
          {error && (
            <Banner variant="danger" data-testid="csv-import-error">
              {error}
            </Banner>
          )}

          {/* Mode Selection */}
          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-ink-primary">导入模式</p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                data-testid="csv-import-mode-merge"
                disabled={previewLoading || executing}
                onClick={() => handleModeChange('merge')}
                className={cn(
                  'rounded-xl border px-3 py-2.5 text-left transition',
                  mode === 'merge'
                    ? 'border-accent bg-accent-soft/60 text-ink-primary ring-1 ring-accent/30'
                    : 'border-line-subtle bg-surface-subtle text-ink-secondary hover:border-line-strong',
                )}
              >
                <p className="text-xs font-semibold text-ink-primary">
                  合并（保留现有）
                </p>
                <p className="mt-0.5 text-[11px] text-ink-muted">
                  保留当前已有记录，仅新增或更新 CSV 中的有效项
                </p>
              </button>

              <button
                type="button"
                data-testid="csv-import-mode-overwrite"
                disabled={previewLoading || executing}
                onClick={() => handleModeChange('overwrite')}
                className={cn(
                  'rounded-xl border px-3 py-2.5 text-left transition',
                  mode === 'overwrite'
                    ? 'border-danger-border bg-danger-bg/60 text-ink-primary ring-1 ring-danger-border'
                    : 'border-line-subtle bg-surface-subtle text-ink-secondary hover:border-line-strong',
                )}
              >
                <p className="text-xs font-semibold text-ink-primary">
                  覆盖（替换为文件内容）
                </p>
                <p className="mt-0.5 text-[11px] text-ink-muted">
                  移除未在 CSV 中出现的现有记录，需二次确认
                </p>
              </button>
            </div>
          </div>

          {/* File Picker */}
          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-ink-primary">
              选择 CSV 文件
            </p>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-line-strong bg-surface-subtle px-3.5 py-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <FileSpreadsheet className="h-4 w-4 shrink-0 text-accent-text" />
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium text-ink-primary">
                    {selectedFile
                      ? selectedFile.name
                      : '请选择 .csv 文件（≤ 1 MiB，最多 2000 行）'}
                  </p>
                  {selectedFile && (
                    <p className="text-[11px] text-ink-muted">
                      {(selectedFile.size / 1024).toFixed(1)} KB
                    </p>
                  )}
                </div>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,text/csv"
                data-testid="csv-import-file-input"
                onChange={handleFileChange}
                className="sr-only"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={previewLoading || executing}
                onClick={() => fileInputRef.current?.click()}
                className="h-8 shrink-0 px-3 text-xs"
              >
                <Upload className="h-3.5 w-3.5" />
                {selectedFile ? '重新选择' : '选择文件'}
              </Button>
            </div>
          </div>

          {/* Loading Preview */}
          {previewLoading && (
            <div
              data-testid="csv-import-preview-loading"
              className="flex items-center gap-2 rounded-xl border border-line-subtle bg-surface-subtle px-3.5 py-3 text-xs text-ink-secondary"
            >
              <Loader2 className="h-4 w-4 animate-spin text-accent" />
              正在解析 CSV 并执行安全预检...
            </div>
          )}

          {/* Preview Summary */}
          {preview && !result && (
            <section
              data-testid="csv-import-preview-panel"
              className="space-y-3 rounded-2xl border border-line-subtle bg-surface-subtle p-3.5"
            >
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-bold text-ink-primary">
                  预检变更摘要
                </h4>
                <span className="text-[11px] text-ink-muted">
                  共解析 {preview.summary.totalRows} 行数据
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <div className="rounded-xl border border-line-subtle bg-surface px-2.5 py-2">
                  <p className="text-[11px] text-ink-muted">预计新增/更新</p>
                  <p
                    data-testid="csv-preview-to-add"
                    className="mt-0.5 text-sm font-bold text-success-fg"
                  >
                    {preview.summary.toAdd + preview.summary.toUpdate}
                  </p>
                </div>

                {preview.summary.toRequest > 0 && (
                  <div className="rounded-xl border border-line-subtle bg-surface px-2.5 py-2">
                    <p className="text-[11px] text-ink-muted">私密关注申请</p>
                    <p
                      data-testid="csv-preview-to-request"
                      className="mt-0.5 text-sm font-bold text-accent-text"
                    >
                      {preview.summary.toRequest}
                    </p>
                  </div>
                )}

                <div className="rounded-xl border border-line-subtle bg-surface px-2.5 py-2">
                  <p className="text-[11px] text-ink-muted">将跳过</p>
                  <p
                    data-testid="csv-preview-to-skip"
                    className="mt-0.5 text-sm font-bold text-ink-secondary"
                  >
                    {preview.summary.toSkip}
                  </p>
                </div>

                <div className="rounded-xl border border-line-subtle bg-surface px-2.5 py-2">
                  <p className="text-[11px] text-ink-muted">异常/失败</p>
                  <p
                    data-testid="csv-preview-to-fail"
                    className="mt-0.5 text-sm font-bold text-danger-fg"
                  >
                    {preview.summary.toFail}
                  </p>
                </div>

                {mode === 'overwrite' && (
                  <div className="rounded-xl border border-danger-border/60 bg-danger-bg/40 px-2.5 py-2">
                    <p className="text-[11px] text-danger-fg">将移除现有</p>
                    <p
                      data-testid="csv-preview-to-remove"
                      className="mt-0.5 text-sm font-bold text-danger-fg"
                    >
                      {preview.summary.toRemove}
                    </p>
                  </div>
                )}
              </div>

              {!hasEffectivePreviewChanges && (
                <div
                  data-testid="csv-import-no-changes-notice"
                  className="flex items-start gap-2 rounded-xl border border-warning-border bg-warning-bg/70 px-3 py-2.5 text-xs text-warning-fg"
                >
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span className="leading-relaxed">
                    {preview.summary.toFail > 0
                      ? '没有可执行的有效变更：文件中所有数据行均校验失败或已被跳过，请查看下方异常明细并修正后重新上传。'
                      : mode === 'overwrite'
                        ? '没有可执行的有效变更：文件内容与当前记录一致，无需新增、更新或移除任何项。'
                        : '没有可执行的有效变更：文件中有效记录均已存在并被跳过，无需重复导入。'}
                  </span>
                </div>
              )}

              {mode === 'overwrite' && (
                <label
                  data-testid="csv-overwrite-confirm-box"
                  className="flex cursor-pointer items-start gap-2 rounded-xl border border-danger-border bg-danger-bg/50 px-3 py-2.5 text-xs text-ink-primary"
                >
                  <input
                    type="checkbox"
                    data-testid="csv-overwrite-confirm-checkbox"
                    checked={overwriteConfirmed}
                    onChange={(e) => setOverwriteConfirmed(e.target.checked)}
                    className="mt-0.5 h-3.5 w-3.5 rounded border-line-strong accent-danger-fg"
                  />
                  <span className="leading-relaxed">
                    <AlertTriangle className="mr-1 inline h-3.5 w-3.5 text-danger-fg" />
                    我已核对预检结果，确认以覆盖模式执行导入（将移除{' '}
                    <strong>{preview.summary.toRemove}</strong> 项未在 CSV
                    中的现有记录）。
                  </span>
                </label>
              )}
            </section>
          )}

          {/* Execution Result */}
          {result && resultFeedback && (
            <section
              data-testid="csv-import-result-panel"
              data-import-outcome={resultFeedback.outcome}
              className={cn(
                'space-y-2.5 rounded-2xl border p-3.5 text-xs text-ink-primary',
                resultFeedback.outcome === 'failed'
                  ? 'border-danger-border bg-danger-bg'
                  : resultFeedback.outcome === 'partial'
                    ? 'border-warning-border bg-warning-bg'
                    : 'border-success-border bg-success-bg',
              )}
            >
              <div
                className={cn(
                  'flex items-center gap-1.5 font-semibold',
                  resultFeedback.outcome === 'failed'
                    ? 'text-danger-fg'
                    : resultFeedback.outcome === 'partial'
                      ? 'text-warning-fg'
                      : 'text-success-fg',
                )}
              >
                {resultFeedback.outcome === 'failed' ? (
                  <AlertCircle className="h-4 w-4 shrink-0" />
                ) : resultFeedback.outcome === 'partial' ? (
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                ) : (
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                )}
                <span>{resultFeedback.titleText}</span>
              </div>
              <p className="leading-relaxed text-ink-secondary">
                共处理 {result.summary.totalRows} 行：新增{' '}
                <strong>{result.summary.imported}</strong> 条
                {result.summary.updated > 0
                  ? `、更新 ${result.summary.updated} 条`
                  : ''}
                {result.summary.requested > 0
                  ? `、发送私密关注申请 ${result.summary.requested} 条`
                  : ''}
                、跳过 <strong>{result.summary.skipped}</strong> 条、失败{' '}
                <strong>{result.summary.failed}</strong> 条
                {result.summary.removed > 0
                  ? `、覆盖移除 ${result.summary.removed} 条`
                  : ''}
                。
              </p>
            </section>
          )}

          {/* Issues Detail List */}
          {activeIssues.length > 0 && (
            <section
              data-testid="csv-import-issues-panel"
              className="space-y-2 rounded-2xl border border-line-subtle bg-surface-subtle p-3.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-xs font-bold text-ink-primary">
                  跳过与失败行明细（{activeIssues.length} 条）
                </h4>
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    data-testid="csv-import-copy-report-btn"
                    onClick={() => void handleCopyIssuesReport()}
                    className="h-7 px-2 text-[11px]"
                  >
                    <Copy className="h-3 w-3" />
                    {copiedReport ? '已复制' : '复制报告'}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    data-testid="csv-import-download-report-btn"
                    onClick={handleDownloadIssuesReport}
                    className="h-7 px-2 text-[11px]"
                  >
                    <Download className="h-3 w-3" />
                    下载报告
                  </Button>
                </div>
              </div>

              <div className="max-h-44 space-y-1.5 overflow-y-auto pr-1">
                {activeIssues.slice(0, 100).map((issue) => (
                  <div
                    key={`${issue.lineNumber}-${issue.kind}-${issue.identifier}-${issue.reason}`}
                    className="flex items-start justify-between gap-2 rounded-lg border border-line-subtle bg-surface px-2.5 py-1.5 text-[11px]"
                  >
                    <div className="min-w-0 flex-1">
                      <span className="font-mono text-ink-muted">
                        第 {issue.lineNumber} 行
                      </span>{' '}
                      <span
                        className={cn(
                          'inline-block rounded px-1 py-0.5 text-[10px] font-semibold',
                          issue.kind === 'failed'
                            ? 'bg-danger-bg text-danger-fg'
                            : 'bg-surface-subtle text-ink-secondary',
                        )}
                      >
                        {issue.kind === 'failed' ? '失败' : '跳过'}
                      </span>{' '}
                      <span className="font-medium text-ink-primary">
                        {issue.identifier}
                      </span>
                      <p className="mt-0.5 text-ink-secondary">
                        {issue.reason}
                      </p>
                    </div>
                  </div>
                ))}
                {activeIssues.length > 100 && (
                  <p className="text-center text-[11px] text-ink-muted">
                    仅展示前 100 条明细，完整内容请点击上方「下载报告」
                  </p>
                )}
              </div>
            </section>
          )}

          {/* Footer Actions */}
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line-subtle pt-3">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={executing}
              onClick={() => onOpenChange(false)}
              className="h-9 px-3.5 text-xs"
            >
              {result ? '完成并关闭' : '取消'}
            </Button>

            {!result && (
              <Button
                type="button"
                variant={mode === 'overwrite' ? 'destructive' : 'gradient'}
                size="sm"
                data-testid="csv-import-confirm-btn"
                disabled={!canConfirmImport}
                onClick={() => void handleExecuteImport()}
                className="h-9 px-4 text-xs"
              >
                {executing ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    正在导入...
                  </>
                ) : mode === 'overwrite' ? (
                  <>
                    <Upload className="h-3.5 w-3.5" />
                    确认覆盖导入
                  </>
                ) : (
                  <>
                    <Upload className="h-3.5 w-3.5" />
                    确认合并导入
                  </>
                )}
              </Button>
            )}
          </div>
        </SettingsDialogBody>
      </SettingsDialogContent>
    </Dialog>
  );
}
