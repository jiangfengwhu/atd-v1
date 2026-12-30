import {
  SITE_ANNOUNCEMENT_CONTENT_MAX_LENGTH,
  SITE_ANNOUNCEMENT_STATUS_LABELS,
  SITE_ANNOUNCEMENT_TITLE_MAX_LENGTH,
  SITE_ANNOUNCEMENT_TONE_LABELS,
  SITE_ANNOUNCEMENT_TONES,
  type SiteAnnouncementStatus,
  type SiteAnnouncementTone,
} from '@shared/site-announcements';
import {
  CalendarClock,
  CheckCircle2,
  Eye,
  Loader2,
  Megaphone,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import * as React from 'react';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { SiteAnnouncementBanner } from '@/components/SiteAnnouncementBanner';
import { Badge } from '@/components/ui/badge';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/input';
import { useToast } from '@/components/ui/toast';
import {
  type AdminSiteAnnouncementCounts,
  type AdminSiteAnnouncementItem,
  adminApi,
} from '@/lib/adminApi';
import { ApiError } from '@/lib/apiClient';
import { cn } from '@/lib/utils';

type StatusFilter = 'all' | SiteAnnouncementStatus;

const STATUS_FILTER_OPTIONS: ReadonlyArray<{
  key: StatusFilter;
  label: string;
}> = [
  { key: 'all', label: '全部' },
  { key: 'active', label: '生效中' },
  { key: 'scheduled', label: '待生效' },
  { key: 'expired', label: '已过期' },
  { key: 'draft', label: '草稿' },
];

const STATUS_BADGE_VARIANT: Record<
  SiteAnnouncementStatus,
  'success' | 'info' | 'warning' | 'neutral'
> = {
  active: 'success',
  scheduled: 'info',
  expired: 'neutral',
  draft: 'warning',
};

const TONE_BADGE_VARIANT: Record<
  SiteAnnouncementTone,
  'info' | 'warning' | 'success' | 'danger'
> = {
  info: 'info',
  warning: 'warning',
  success: 'success',
  danger: 'danger',
};

function isoToLocalDateTimeInput(iso: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function localDateTimeInputToIso(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString();
}

function formatScheduleTime(iso: string | null, fallback: string): string {
  if (!iso) return fallback;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('zh-CN', { hour12: false });
}

export interface AdminAnnouncementsPanelProps {
  announcements: AdminSiteAnnouncementItem[];
  counts: AdminSiteAnnouncementCounts;
  statusFilter: StatusFilter;
  loading: boolean;
  loadError: string | null;
  onFilterChange: (nextStatus: StatusFilter) => void;
  onReload: (status?: StatusFilter) => Promise<void>;
}

export function AdminAnnouncementsPanel({
  announcements,
  counts,
  statusFilter,
  loading,
  loadError,
  onFilterChange,
  onReload,
}: AdminAnnouncementsPanelProps) {
  const { showToast } = useToast();

  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [title, setTitle] = React.useState('');
  const [content, setContent] = React.useState('');
  const [tone, setTone] = React.useState<SiteAnnouncementTone>('info');
  const [startsAtLocal, setStartsAtLocal] = React.useState('');
  const [endsAtLocal, setEndsAtLocal] = React.useState('');
  const [isPublished, setIsPublished] = React.useState(true);
  const [resetDismissals, setResetDismissals] = React.useState(false);

  const [saving, setSaving] = React.useState(false);
  const [formErr, setFormErr] = React.useState<string | null>(null);
  const [togglingId, setTogglingId] = React.useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] =
    React.useState<AdminSiteAnnouncementItem | null>(null);
  const [deleting, setDeleting] = React.useState(false);
  const [deleteErr, setDeleteErr] = React.useState<string | null>(null);

  const resetForm = React.useCallback(() => {
    setEditingId(null);
    setTitle('');
    setContent('');
    setTone('info');
    setStartsAtLocal('');
    setEndsAtLocal('');
    setIsPublished(true);
    setResetDismissals(false);
    setFormErr(null);
  }, []);

  const handleStartEdit = React.useCallback(
    (item: AdminSiteAnnouncementItem) => {
      setEditingId(item.id);
      setTitle(item.title);
      setContent(item.content);
      setTone(item.tone);
      setStartsAtLocal(isoToLocalDateTimeInput(item.startsAt));
      setEndsAtLocal(isoToLocalDateTimeInput(item.endsAt));
      setIsPublished(item.isPublished);
      setResetDismissals(false);
      setFormErr(null);
    },
    [],
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormErr(null);

    const trimmedTitle = title.trim();
    const trimmedContent = content.trim();

    if (trimmedTitle.length > SITE_ANNOUNCEMENT_TITLE_MAX_LENGTH) {
      setFormErr(
        `公告标题长度不能超过 ${SITE_ANNOUNCEMENT_TITLE_MAX_LENGTH} 个字符`,
      );
      return;
    }
    if (!trimmedContent) {
      setFormErr('公告正文不能为空');
      return;
    }
    if (trimmedContent.length > SITE_ANNOUNCEMENT_CONTENT_MAX_LENGTH) {
      setFormErr(
        `公告正文长度不能超过 ${SITE_ANNOUNCEMENT_CONTENT_MAX_LENGTH} 个字符`,
      );
      return;
    }

    const startsAtIso = localDateTimeInputToIso(startsAtLocal);
    const endsAtIso = localDateTimeInputToIso(endsAtLocal);

    if (startsAtLocal.trim() && !startsAtIso) {
      setFormErr('生效开始时间格式无效');
      return;
    }
    if (endsAtLocal.trim() && !endsAtIso) {
      setFormErr('生效结束时间格式无效');
      return;
    }
    if (
      startsAtIso &&
      endsAtIso &&
      Date.parse(endsAtIso) <= Date.parse(startsAtIso)
    ) {
      setFormErr('结束时间必须晚于开始时间');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        title: trimmedTitle,
        content: trimmedContent,
        tone,
        startsAt: startsAtIso,
        endsAt: endsAtIso,
        isPublished,
        ...(editingId ? { resetDismissals } : {}),
      };

      if (editingId) {
        await adminApi.adminUpdateAnnouncement(editingId, payload);
        showToast('全站公告已更新', 'success');
      } else {
        await adminApi.adminCreateAnnouncement(payload);
        showToast(isPublished ? '全站公告已发布' : '公告草稿已保存', 'success');
      }
      resetForm();
      await onReload(statusFilter);
    } catch (err) {
      setFormErr(
        err instanceof ApiError ? err.message : '保存公告失败，请稍后重试',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePublished = async (item: AdminSiteAnnouncementItem) => {
    if (togglingId) return;
    setTogglingId(item.id);
    try {
      await adminApi.adminUpdateAnnouncement(item.id, {
        title: item.title,
        content: item.content,
        tone: item.tone,
        startsAt: item.startsAt,
        endsAt: item.endsAt,
        isPublished: !item.isPublished,
      });
      showToast(
        item.isPublished ? '公告已下线转为草稿' : '公告已重新发布',
        'success',
      );
      await onReload(statusFilter);
    } catch (err) {
      showToast(
        err instanceof ApiError ? err.message : '更新公告状态失败',
        'error',
      );
    } finally {
      setTogglingId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    setDeleteErr(null);
    try {
      await adminApi.adminDeleteAnnouncement(deleteTarget.id);
      if (editingId === deleteTarget.id) {
        resetForm();
      }
      setDeleteTarget(null);
      showToast('公告已删除', 'success');
      await onReload(statusFilter);
    } catch (err) {
      setDeleteErr(
        err instanceof ApiError ? err.message : '删除公告失败，请稍后重试',
      );
    } finally {
      setDeleting(false);
    }
  };

  const previewAnnouncement = React.useMemo(
    () => ({
      id: editingId ?? 'preview',
      title: title.trim(),
      content:
        content.trim() ||
        '在此输入公告正文后，上方将实时预览社区主页横幅样式。',
      tone,
      startsAt: localDateTimeInputToIso(startsAtLocal),
      endsAt: localDateTimeInputToIso(endsAtLocal),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      dismissed: false,
    }),
    [content, editingId, endsAtLocal, startsAtLocal, title, tone],
  );

  return (
    <div
      data-testid="admin-announcements-section"
      className="grid grid-cols-1 gap-6 xl:grid-cols-12"
    >
      {/* Left: Editor & Live Preview */}
      <section className="space-y-5 rounded-2xl border border-line-subtle bg-surface p-6 xl:col-span-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Megaphone className="h-5 w-5 text-accent" />
            <h2 className="text-base font-bold text-ink-primary">
              {editingId ? '编辑全站公告' : '发布全站公告'}
            </h2>
          </div>
          {editingId && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={resetForm}
              data-testid="admin-announcement-cancel-edit"
            >
              取消编辑
            </Button>
          )}
        </div>

        <form
          onSubmit={handleSubmit}
          className="space-y-4"
          data-testid="admin-announcement-form"
        >
          <div>
            <label
              htmlFor="admin-announcement-title"
              className="mb-1 block text-xs font-semibold text-ink-secondary"
            >
              公告标题（可选，最多 {SITE_ANNOUNCEMENT_TITLE_MAX_LENGTH} 字）
            </label>
            <Input
              id="admin-announcement-title"
              data-testid="admin-announcement-title-input"
              value={title}
              maxLength={SITE_ANNOUNCEMENT_TITLE_MAX_LENGTH}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="例如：本周六凌晨停机维护通知"
            />
          </div>

          <div>
            <span className="mb-1.5 block text-xs font-semibold text-ink-secondary">
              提醒级别
            </span>
            <div className="grid grid-cols-4 gap-2">
              {SITE_ANNOUNCEMENT_TONES.map((toneKey) => {
                const selected = tone === toneKey;
                return (
                  <button
                    key={toneKey}
                    type="button"
                    data-testid={`admin-announcement-tone-${toneKey}`}
                    aria-pressed={selected}
                    onClick={() => setTone(toneKey)}
                    className={cn(
                      'rounded-xl border px-2.5 py-2 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                      selected
                        ? 'border-accent bg-accent-soft text-accent-text'
                        : 'border-line-subtle bg-surface-muted/60 text-ink-secondary hover:bg-surface-muted hover:text-ink-primary',
                    )}
                  >
                    {SITE_ANNOUNCEMENT_TONE_LABELS[toneKey]}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <label
                htmlFor="admin-announcement-content"
                className="text-xs font-semibold text-ink-secondary"
              >
                公告正文（必填，纯文本安全换行展示）
              </label>
              <span className="text-[11px] tabular-nums text-ink-tertiary">
                {content.trim().length} / {SITE_ANNOUNCEMENT_CONTENT_MAX_LENGTH}
              </span>
            </div>
            <Textarea
              id="admin-announcement-content"
              data-testid="admin-announcement-content-input"
              rows={4}
              value={content}
              maxLength={SITE_ANNOUNCEMENT_CONTENT_MAX_LENGTH}
              onChange={(e) => setContent(e.target.value)}
              placeholder="请输入公告正文，支持多行换行展示，不支持原始 HTML..."
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <div className="mb-1 flex items-center justify-between">
                <label
                  htmlFor="admin-announcement-starts-at"
                  className="text-xs font-semibold text-ink-secondary"
                >
                  生效开始时间（可选）
                </label>
                {startsAtLocal && (
                  <button
                    type="button"
                    onClick={() => setStartsAtLocal('')}
                    className="text-[11px] text-ink-tertiary hover:text-ink-primary"
                  >
                    清空
                  </button>
                )}
              </div>
              <Input
                id="admin-announcement-starts-at"
                data-testid="admin-announcement-starts-at-input"
                type="datetime-local"
                value={startsAtLocal}
                onChange={(e) => setStartsAtLocal(e.target.value)}
              />
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between">
                <label
                  htmlFor="admin-announcement-ends-at"
                  className="text-xs font-semibold text-ink-secondary"
                >
                  生效结束时间（可选）
                </label>
                {endsAtLocal && (
                  <button
                    type="button"
                    onClick={() => setEndsAtLocal('')}
                    className="text-[11px] text-ink-tertiary hover:text-ink-primary"
                  >
                    清空
                  </button>
                )}
              </div>
              <Input
                id="admin-announcement-ends-at"
                data-testid="admin-announcement-ends-at-input"
                type="datetime-local"
                value={endsAtLocal}
                onChange={(e) => setEndsAtLocal(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-2 rounded-xl border border-line-subtle bg-surface-muted/50 px-3.5 py-3">
            <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-ink-primary">
              <input
                type="checkbox"
                data-testid="admin-announcement-published-checkbox"
                checked={isPublished}
                onChange={(e) => setIsPublished(e.target.checked)}
                className="h-4 w-4 rounded border-line-strong text-accent focus:ring-accent"
              />
              <span>启用发布（取消勾选则保存为草稿，不在前台展示）</span>
            </label>

            {editingId && (
              <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-ink-secondary">
                <input
                  type="checkbox"
                  data-testid="admin-announcement-reset-dismissals-checkbox"
                  checked={resetDismissals}
                  onChange={(e) => setResetDismissals(e.target.checked)}
                  className="h-4 w-4 rounded border-line-strong text-accent focus:ring-accent"
                />
                <span>重置已读关闭记录（让已关闭的用户重新收到提醒）</span>
              </label>
            )}
          </div>

          {/* Live Preview */}
          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-ink-secondary">
              <Eye className="h-3.5 w-3.5" />
              <span>横幅实时预览</span>
            </div>
            <SiteAnnouncementBanner
              announcements={[previewAnnouncement]}
              previewMode
              className="mb-0"
            />
          </div>

          {formErr && (
            <Banner
              variant="danger"
              onDismiss={() => setFormErr(null)}
              data-testid="admin-announcement-form-error"
            >
              {formErr}
            </Banner>
          )}

          <div className="flex items-center justify-end gap-2">
            {editingId && (
              <Button type="button" variant="outline" onClick={resetForm}>
                放弃修改
              </Button>
            )}
            <Button
              type="submit"
              disabled={saving}
              data-testid="admin-announcement-submit"
            >
              {saving ? (
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
              ) : editingId ? (
                <CheckCircle2 className="mr-1.5 h-4 w-4" />
              ) : (
                <Plus className="mr-1.5 h-4 w-4" />
              )}
              {editingId ? '保存修改' : isPublished ? '发布公告' : '保存草稿'}
            </Button>
          </div>
        </form>
      </section>

      {/* Right: Announcement List & Status Filter */}
      <section className="space-y-4 rounded-2xl border border-line-subtle bg-surface p-6 xl:col-span-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-ink-primary">公告列表</h2>
            <p className="mt-0.5 text-xs text-ink-tertiary">
              生效窗口期内的已发布公告将自动展示在社区主页信息流顶部。
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={loading}
            onClick={() => void onReload(statusFilter)}
            data-testid="admin-announcements-refresh"
          >
            <RefreshCw
              className={cn('mr-1.5 h-3.5 w-3.5', loading && 'animate-spin')}
            />
            刷新
          </Button>
        </div>

        {/* Status filter pills */}
        <fieldset
          className="flex flex-wrap items-center gap-1.5 border-0 p-0"
          aria-label="按公告状态筛选"
          data-testid="admin-announcements-status-filters"
        >
          {STATUS_FILTER_OPTIONS.map(({ key, label }) => {
            const active = statusFilter === key;
            const count = counts[key];
            return (
              <button
                key={key}
                type="button"
                data-testid={`admin-announcement-filter-${key}`}
                aria-pressed={active}
                onClick={() => onFilterChange(key)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                  active
                    ? 'bg-accent text-accent-foreground'
                    : 'bg-surface-muted text-ink-secondary hover:bg-surface-muted/80 hover:text-ink-primary',
                )}
              >
                <span>{label}</span>
                <span
                  className={cn(
                    'rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none tabular-nums',
                    active
                      ? 'bg-white/20 text-accent-foreground'
                      : 'bg-surface text-ink-tertiary',
                  )}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </fieldset>

        {loadError && (
          <Banner variant="danger" data-testid="admin-announcements-load-error">
            {loadError}
          </Banner>
        )}

        {loading && announcements.length === 0 ? (
          <div className="flex items-center justify-center gap-2 py-12 text-xs text-ink-tertiary">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>正在加载公告列表...</span>
          </div>
        ) : announcements.length === 0 ? (
          <div
            data-testid="admin-announcements-empty"
            className="rounded-xl border border-dashed border-line-subtle bg-surface-muted/30 px-4 py-10 text-center text-xs text-ink-tertiary"
          >
            当前筛选条件下暂无全站公告。
          </div>
        ) : (
          <div className="space-y-3" data-testid="admin-announcements-list">
            {announcements.map((item) => {
              const isEditingThis = editingId === item.id;
              return (
                <article
                  key={item.id}
                  data-testid={`admin-announcement-item-${item.id}`}
                  className={cn(
                    'rounded-xl border p-4 transition',
                    isEditingThis
                      ? 'border-accent bg-accent-soft/20'
                      : 'border-line-subtle bg-surface-muted/30',
                  )}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant={STATUS_BADGE_VARIANT[item.status]}>
                        {SITE_ANNOUNCEMENT_STATUS_LABELS[item.status]}
                      </Badge>
                      <Badge variant={TONE_BADGE_VARIANT[item.tone]}>
                        {SITE_ANNOUNCEMENT_TONE_LABELS[item.tone]}
                      </Badge>
                      {item.title && (
                        <h3 className="text-sm font-bold text-ink-primary">
                          {item.title}
                        </h3>
                      )}
                    </div>
                    <span className="text-[11px] tabular-nums text-ink-tertiary">
                      已读关闭 {item.dismissalsCount} 人
                    </span>
                  </div>

                  <p className="mt-2 whitespace-pre-wrap break-words text-xs leading-relaxed text-ink-secondary">
                    {item.content}
                  </p>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line-subtle/70 pt-2.5 text-[11px] text-ink-tertiary">
                    <div className="inline-flex flex-wrap items-center gap-1.5">
                      <CalendarClock className="h-3.5 w-3.5 shrink-0" />
                      <span>
                        {formatScheduleTime(item.startsAt, '立即生效')} ~{' '}
                        {formatScheduleTime(item.endsAt, '长期有效')}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={togglingId === item.id}
                        onClick={() => void handleTogglePublished(item)}
                        data-testid={`admin-announcement-toggle-${item.id}`}
                      >
                        {togglingId === item.id ? (
                          <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                        ) : null}
                        {item.isPublished ? '下线' : '发布'}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => handleStartEdit(item)}
                        data-testid={`admin-announcement-edit-${item.id}`}
                      >
                        <Pencil className="mr-1 h-3 w-3" />
                        编辑
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="text-danger hover:bg-danger-bg/60 hover:text-danger-fg"
                        onClick={() => {
                          setDeleteErr(null);
                          setDeleteTarget(item);
                        }}
                        data-testid={`admin-announcement-delete-${item.id}`}
                      >
                        <Trash2 className="mr-1 h-3 w-3" />
                        删除
                      </Button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open && !deleting) {
            setDeleteTarget(null);
            setDeleteErr(null);
          }
        }}
        title="确认删除该全站公告？"
        description={
          deleteTarget
            ? `删除后公告「${deleteTarget.title || deleteTarget.content.slice(0, 24)}」及其用户已读记录将被永久清除，无法恢复。`
            : ''
        }
        confirmLabel="确认删除"
        variant="destructive"
        loading={deleting}
        error={deleteErr}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
}
