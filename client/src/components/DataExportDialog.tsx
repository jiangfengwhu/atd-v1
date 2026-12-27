import {
  Ban,
  CheckCircle2,
  Clock,
  Download,
  FileJson,
  FileSpreadsheet,
  Hash,
  List,
  Loader2,
  ShieldCheck,
  Upload,
  Users,
  VolumeX,
} from 'lucide-react';
import * as React from 'react';
import { CsvImportDialog } from '@/components/CsvImportDialog';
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
import { emitSafetySyncForCsvImport } from '@/lib/csvImportFeedback';
import {
  downloadCategoryCsv,
  downloadFullArchive,
  type ExportCsvCategory,
  ExportRateLimitError,
  type ExportStatusResponse,
  type FullArchiveDownloadResult,
  formatExportCooldown,
  formatExportDateTime,
  getExportStatus,
} from '@/lib/exportApi';

export interface DataExportPanelProps {
  active: boolean;
  onToast?: (message: string, variant?: ToastVariant) => void;
}

export interface DataExportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onToast?: (message: string, variant?: ToastVariant) => void;
}

const CSV_EXPORT_ITEMS: Array<{
  category: ExportCsvCategory;
  title: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    category: 'follows',
    title: '关注名单',
    description: '导出全部已关注用户的 ID、昵称、简介与关注时间',
    icon: Users,
  },
  {
    category: 'blocks',
    title: '拉黑名单',
    description: '导出全部已拉黑用户及拉黑时间，支持跨平台整理',
    icon: Ban,
  },
  {
    category: 'mutes',
    title: '屏蔽名单',
    description: '导出已屏蔽用户、到期时间及通知屏蔽设置',
    icon: VolumeX,
  },
  {
    category: 'muted_words',
    title: '屏蔽词规则',
    description: '导出关键词与话题屏蔽规则、生效范围与过期时间',
    icon: Hash,
  },
  {
    category: 'lists',
    title: '自定义列表',
    description: '导出所有自定义列表及其成员清单',
    icon: List,
  },
];

export function DataExportPanel({ active, onToast }: DataExportPanelProps) {
  const [statusLoading, setStatusLoading] = React.useState(false);
  const [status, setStatus] = React.useState<ExportStatusResponse | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [downloadingJson, setDownloadingJson] = React.useState(false);
  const [downloadingCsv, setDownloadingCsv] =
    React.useState<ExportCsvCategory | null>(null);
  const [importTarget, setImportTarget] = React.useState<{
    category: ExportCsvCategory;
    title: string;
  } | null>(null);
  const [lastArchiveResult, setLastArchiveResult] =
    React.useState<FullArchiveDownloadResult | null>(null);

  const loadStatus = React.useCallback(async () => {
    setStatusLoading(true);
    setError(null);
    try {
      const nextStatus = await getExportStatus();
      setStatus(nextStatus);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : '加载导出状态失败，请稍后重试',
      );
    } finally {
      setStatusLoading(false);
    }
  }, []);

  React.useEffect(() => {
    if (active) {
      setLastArchiveResult(null);
      void loadStatus();
    }
  }, [active, loadStatus]);

  const fullJsonInCooldown = Boolean(status && !status.fullJson.available);
  const fullJsonCooldownText = status?.fullJson.retryAfterSeconds
    ? formatExportCooldown(status.fullJson.retryAfterSeconds)
    : '';

  const handleDownloadFullJson = async () => {
    if (downloadingJson || fullJsonInCooldown) return;
    setDownloadingJson(true);
    setError(null);
    try {
      const result = await downloadFullArchive();
      setLastArchiveResult(result);
      onToast?.(`已下载完整数据存档 ${result.filename}`);
      await loadStatus();
    } catch (err) {
      if (err instanceof ExportRateLimitError) {
        const waitText = err.retryAfterSeconds
          ? `，请在 ${formatExportCooldown(err.retryAfterSeconds)} 后重试`
          : '';
        setError(`${err.message}${waitText}`);
        setStatus((prev) =>
          prev
            ? {
                ...prev,
                fullJson: {
                  ...prev.fullJson,
                  available: false,
                  retryAfterSeconds: err.retryAfterSeconds,
                  nextAvailableAt: err.nextAvailableAt,
                },
              }
            : prev,
        );
      } else {
        setError(
          err instanceof ApiError
            ? err.message
            : '生成完整数据存档失败，请稍后重试',
        );
      }
    } finally {
      setDownloadingJson(false);
    }
  };

  const handleDownloadCsv = async (
    category: ExportCsvCategory,
    title: string,
  ) => {
    if (downloadingCsv) return;
    setDownloadingCsv(category);
    setError(null);
    try {
      const result = await downloadCategoryCsv(category);
      const countMsg =
        result.recordCount > 0
          ? `（共 ${result.recordCount} 条记录）`
          : '（当前无记录，已导出表头）';
      onToast?.(`已导出「${title}」CSV${countMsg}`);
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
            : `导出「${title}」CSV 失败，请稍后重试`,
        );
      }
    } finally {
      setDownloadingCsv(null);
    }
  };

  return (
    <div className="space-y-5">
      {error && (
        <Banner variant="danger" data-testid="data-export-error">
          {error}
        </Banner>
      )}

      {/* Full JSON Archive Section */}
      <section className="rounded-2xl border border-line-subtle bg-surface-subtle p-4">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-surface text-accent-text shadow-sm ring-1 ring-line-subtle">
            <FileJson className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1 space-y-2">
            <div>
              <h3 className="text-sm font-bold text-ink-primary">
                完整个人数据存档（JSON）
              </h3>
              <p className="mt-0.5 text-xs leading-relaxed text-ink-secondary">
                包含个人资料与偏好设置、全部动态与编辑历史、评论与回复、收藏/点赞/转发、关注与粉丝、自定义列表，以及拉黑/屏蔽与屏蔽词规则。
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-ink-muted">
              <span className="inline-flex items-center gap-1">
                <ShieldCheck className="h-3.5 w-3.5 text-accent-text" />
                不含登录令牌、验证码或他人私信全文
              </span>
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" />每{' '}
                {status
                  ? formatExportCooldown(status.fullJson.cooldownSeconds)
                  : '24 小时'}{' '}
                可导出一次
              </span>
            </div>

            {statusLoading && !status ? (
              <div className="flex items-center gap-2 py-2 text-xs text-ink-muted">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" />
                正在检查导出冷却状态...
              </div>
            ) : fullJsonInCooldown ? (
              <div
                data-testid="full-json-cooldown-notice"
                className="rounded-xl border border-info-border bg-accent-soft/60 px-3 py-2 text-xs text-ink-primary"
              >
                <p className="font-semibold">
                  全量存档冷却中，距离下次可导出还剩 {fullJsonCooldownText}
                </p>
                {status?.fullJson.nextAvailableAt && (
                  <p className="mt-0.5 text-[11px] text-ink-secondary">
                    下次可导出时间：
                    {formatExportDateTime(status.fullJson.nextAvailableAt)}
                    （冷却期间仍可随时导出下方分项 CSV 名单）
                  </p>
                )}
              </div>
            ) : null}

            {lastArchiveResult && (
              <div
                data-testid="full-json-export-summary"
                className="rounded-xl border border-success-border bg-success-bg px-3 py-2.5 text-xs text-ink-primary"
              >
                <div className="flex items-center gap-1.5 font-semibold text-success-fg">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>已完成导出：{lastArchiveResult.filename}</span>
                </div>
                {lastArchiveResult.summary && (
                  <p className="mt-1 text-[11px] leading-relaxed text-ink-secondary">
                    包含动态 {lastArchiveResult.summary.posts} 条、编辑历史{' '}
                    {lastArchiveResult.summary.postEditHistory} 条、评论与回复{' '}
                    {lastArchiveResult.summary.comments +
                      lastArchiveResult.summary.commentReplies}{' '}
                    条、收藏 {lastArchiveResult.summary.bookmarks} 条、关注{' '}
                    {lastArchiveResult.summary.follows} 人、粉丝{' '}
                    {lastArchiveResult.summary.followers} 人、安全名单与规则{' '}
                    {lastArchiveResult.summary.blocks +
                      lastArchiveResult.summary.mutes +
                      lastArchiveResult.summary.mutedWords}{' '}
                    条。
                  </p>
                )}
                {lastArchiveResult.truncated && (
                  <p className="mt-1 text-[11px] font-medium text-warning-fg">
                    提示：部分分类数据量超过单次安全保护上限，已在 JSON
                    元信息中标注 truncated 标志。
                  </p>
                )}
                {lastArchiveResult.nextAvailableAt && (
                  <p className="mt-1 text-[11px] text-ink-muted">
                    下次全量存档可导出时间：
                    {formatExportDateTime(lastArchiveResult.nextAvailableAt)}
                  </p>
                )}
              </div>
            )}

            <div className="pt-1">
              <Button
                type="button"
                variant="gradient"
                size="sm"
                data-testid="export-full-json-btn"
                disabled={
                  downloadingJson || fullJsonInCooldown || statusLoading
                }
                onClick={() => void handleDownloadFullJson()}
                className="h-9 px-4"
              >
                {downloadingJson ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    正在生成完整存档...
                  </>
                ) : fullJsonInCooldown ? (
                  <>
                    <Clock className="h-3.5 w-3.5" />
                    冷却中（剩余 {fullJsonCooldownText}）
                  </>
                ) : (
                  <>
                    <Download className="h-3.5 w-3.5" />
                    下载完整数据存档（JSON）
                  </>
                )}
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* Per-Category CSV Section */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="h-4 w-4 text-accent-text" />
            <h3 className="text-sm font-bold text-ink-primary">
              分项名单导出与导入（CSV）
            </h3>
          </div>
          <span className="text-[11px] text-ink-muted">
            UTF-8 BOM · 兼容 Excel / 迁移工具
          </span>
        </div>

        <div className="space-y-2">
          {CSV_EXPORT_ITEMS.map((item) => {
            const Icon = item.icon;
            const isBusy = downloadingCsv === item.category;
            return (
              <div
                key={item.category}
                className="flex items-center justify-between gap-3 rounded-xl border border-line-subtle bg-surface-subtle px-3.5 py-2.5"
              >
                <div className="flex min-w-0 items-start gap-2.5">
                  <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface text-ink-secondary ring-1 ring-line-subtle">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-ink-primary">
                      {item.title}
                    </p>
                    <p className="mt-0.5 text-[11px] text-ink-muted">
                      {item.description}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    data-testid={`import-csv-${item.category}-btn`}
                    disabled={downloadingCsv !== null}
                    onClick={() =>
                      setImportTarget({
                        category: item.category,
                        title: item.title,
                      })
                    }
                    className="h-8 shrink-0 px-2.5 text-xs"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    导入 CSV
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    data-testid={`export-csv-${item.category}-btn`}
                    disabled={downloadingCsv !== null}
                    onClick={() =>
                      void handleDownloadCsv(item.category, item.title)
                    }
                    className="h-8 shrink-0 px-2.5 text-xs"
                  >
                    {isBusy ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        导出中
                      </>
                    ) : (
                      <>
                        <Download className="h-3.5 w-3.5" />
                        导出 CSV
                      </>
                    )}
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <CsvImportDialog
        open={importTarget !== null}
        category={importTarget?.category ?? null}
        title={importTarget?.title ?? ''}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            setImportTarget(null);
          }
        }}
        onImported={(res) => {
          emitSafetySyncForCsvImport(res);
        }}
        onToast={onToast}
      />
    </div>
  );
}

export function DataExportDialog({
  open,
  onOpenChange,
  onToast,
}: DataExportDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <SettingsDialogContent
        data-testid="data-export-dialog"
        className="sm:max-w-xl"
      >
        <div className="flex shrink-0 items-start gap-3 pr-8">
          <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-accent-soft text-accent-text">
            <Download className="h-5 w-5" />
          </div>
          <DialogHeader className="min-w-0 flex-1 space-y-1">
            <DialogTitle>数据导出与备份</DialogTitle>
            <DialogDescription>
              随时下载您的完整个人数据存档（JSON）或分项社交与安全名单（CSV），方便本地备份与跨平台迁移。
            </DialogDescription>
          </DialogHeader>
        </div>

        <SettingsDialogBody className="mt-5">
          <DataExportPanel active={open} onToast={onToast} />
        </SettingsDialogBody>
      </SettingsDialogContent>
    </Dialog>
  );
}
