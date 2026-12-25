import * as Tabs from '@radix-ui/react-tabs';
import {
  Check,
  Copy,
  Edit3,
  ExternalLink,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import * as React from 'react';
import { AvatarBadge } from '@/components/AvatarBadge';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import type { ShowToastFn } from '@/components/ui/toast';
import {
  ApiError,
  api,
  type UserStarterPackItem,
  type UserStarterPackMember,
} from '@/lib/api';
import { buildStarterPackHref, handleClientNavigation } from '@/lib/routes';

const StarterPackEditorDialog = React.lazy(() =>
  import('@/components/StarterPackEditorDialog').then((m) => ({
    default: m.StarterPackEditorDialog,
  })),
);

async function copyShareUrl(packId: string): Promise<boolean> {
  const url = `${window.location.origin}${buildStarterPackHref(packId)}`;
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(url);
      return true;
    } catch {
      // Fallback below
    }
  }
  if (typeof document !== 'undefined') {
    const textarea = document.createElement('textarea');
    textarea.value = url;
    textarea.setAttribute('readonly', 'true');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    try {
      const ok = document.execCommand('copy');
      document.body.removeChild(textarea);
      return ok;
    } catch {
      document.body.removeChild(textarea);
      return false;
    }
  }
  return false;
}

export interface ProfileStarterPacksTabProps {
  profileUserId: string;
  isSelf: boolean;
  refreshKey?: number;
  onOpenStarterPack: (packId: string) => void;
  onCountChanged?: (count: number) => void;
  onToast?: ShowToastFn;
}

export function ProfileStarterPacksTab({
  profileUserId,
  isSelf,
  refreshKey = 0,
  onOpenStarterPack,
  onCountChanged,
  onToast,
}: ProfileStarterPacksTabProps) {
  const [packs, setPacks] = React.useState<UserStarterPackItem[]>([]);
  const [maxPacksPerUser, setMaxPacksPerUser] = React.useState(20);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [editorOpen, setEditorOpen] = React.useState(false);
  const [editingPack, setEditingPack] =
    React.useState<UserStarterPackItem | null>(null);
  const [deleteTarget, setDeleteTarget] =
    React.useState<UserStarterPackItem | null>(null);
  const [deletingId, setDeletingId] = React.useState<string | null>(null);
  const [deleteError, setDeleteError] = React.useState<string | null>(null);
  const [copiedId, setCopiedId] = React.useState<string | null>(null);

  const onCountChangedRef = React.useRef(onCountChanged);
  onCountChangedRef.current = onCountChanged;

  const loadPacks = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.listUserStarterPacks(profileUserId);
      setPacks(res.packs);
      setMaxPacksPerUser(res.maxPacksPerUser);
      onCountChangedRef.current?.(res.packs.length);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : '加载关注包列表失败，请重试',
      );
    } finally {
      setLoading(false);
    }
  }, [profileUserId]);

  React.useEffect(() => {
    void refreshKey;
    void loadPacks();
  }, [loadPacks, refreshKey]);

  const handleSaved = (
    savedPack: UserStarterPackItem,
    savedMembers: UserStarterPackMember[],
  ) => {
    const withPreview: UserStarterPackItem = {
      ...savedPack,
      previewMembers: savedMembers.slice(0, 5).map((m) => ({
        id: m.id,
        nickname: m.nickname,
        avatarSeed: m.avatarSeed,
        avatarUrl: m.avatarUrl,
      })),
    };
    setPacks((prev) => {
      const exists = prev.some((p) => p.id === withPreview.id);
      const next = exists
        ? prev.map((p) => (p.id === withPreview.id ? withPreview : p))
        : [withPreview, ...prev];
      onCountChanged?.(next.length);
      return next;
    });
    onToast?.(editingPack ? '关注包已更新' : '关注包已创建', 'success');
  };

  const handleOpenDeleteDialog = (pack: UserStarterPackItem) => {
    if (deletingId) return;
    setDeleteError(null);
    setDeleteTarget(pack);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deletingId) return;
    const target = deleteTarget;
    setDeletingId(target.id);
    setDeleteError(null);
    try {
      await api.deleteUserStarterPack(target.id);
      setPacks((prev) => {
        const next = prev.filter((p) => p.id !== target.id);
        onCountChanged?.(next.length);
        return next;
      });
      setDeleteTarget(null);
      onToast?.('关注包已删除', 'success');
    } catch (err) {
      const msg =
        err instanceof ApiError ? err.message : '删除关注包失败，请重试';
      setDeleteError(msg);
      onToast?.(msg, 'error');
    } finally {
      setDeletingId(null);
    }
  };

  const handleCopyLink = async (packId: string) => {
    const ok = await copyShareUrl(packId);
    if (ok) {
      setCopiedId(packId);
      onToast?.('已复制关注包分享链接', 'success');
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === packId ? null : prev));
      }, 2000);
    } else {
      onToast?.('复制链接失败，请进入详情页复制地址栏', 'error');
    }
  };

  return (
    <Tabs.Content
      value="starter-packs"
      data-testid="profile-starter-packs-panel"
      className="space-y-4 outline-none"
    >
      {isSelf && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line-subtle bg-surface px-4 py-3 shadow-card">
          <div>
            <p className="text-sm font-bold text-ink-primary">我的公开关注包</p>
            <p className="text-xs text-ink-muted tabular-nums">
              已创建 {packs.length} / {maxPacksPerUser} 个 ·
              支持生成公开链接一键分享
            </p>
          </div>
          <Button
            type="button"
            size="sm"
            disabled={packs.length >= maxPacksPerUser}
            onClick={() => {
              setEditingPack(null);
              setEditorOpen(true);
            }}
            data-testid="create-starter-pack-btn"
          >
            <Plus className="mr-1.5 h-4 w-4" />
            新建关注包
          </Button>
        </div>
      )}

      {loading ? (
        <div className="flex h-44 items-center justify-center rounded-2xl border border-line-subtle bg-surface">
          <Loader2 className="h-6 w-6 animate-spin text-accent" />
        </div>
      ) : error ? (
        <Banner
          variant="danger"
          className="flex flex-col items-center justify-center rounded-3xl bg-surface py-10 text-center"
        >
          <p className="text-sm text-danger-fg">{error}</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void loadPacks()}
            className="mt-3"
          >
            重新加载
          </Button>
        </Banner>
      ) : packs.length === 0 ? (
        <div
          data-testid="profile-starter-packs-empty"
          className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-line-strong bg-surface/80 px-6 py-12 text-center"
        >
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-accent-soft text-accent">
            <Sparkles className="h-5 w-5" />
          </div>
          <p className="mt-3 text-sm font-semibold text-ink-primary">
            {isSelf ? '还没有创建关注包' : '该用户还没有创建公开关注包'}
          </p>
          <p className="mt-1 max-w-sm text-xs text-ink-muted">
            {isSelf
              ? '把你推荐的同好创作者整理成一个关注包，分享给新朋友一键关注整个圈层。'
              : '当对方创建并公开推荐关注包后，会展示在这里。'}
          </p>
          {isSelf && (
            <Button
              type="button"
              size="sm"
              className="mt-4"
              onClick={() => {
                setEditingPack(null);
                setEditorOpen(true);
              }}
            >
              <Plus className="mr-1.5 h-4 w-4" />
              创建第一个关注包
            </Button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3">
          {packs.map((pack) => {
            const href = buildStarterPackHref(pack.id);
            const isCopied = copiedId === pack.id;
            const isDeleting = deletingId === pack.id;
            const previewMembers = pack.previewMembers ?? [];
            return (
              <article
                key={pack.id}
                data-testid={`starter-pack-card-${pack.id}`}
                className="rounded-2xl border border-line-subtle bg-surface p-4 shadow-card transition hover:border-line-strong"
              >
                <div className="flex items-start justify-between gap-3">
                  <a
                    href={href}
                    onClick={(e) =>
                      handleClientNavigation(e, () =>
                        onOpenStarterPack(pack.id),
                      )
                    }
                    className="min-w-0 flex-1 group"
                  >
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-semibold text-accent">
                        <Sparkles className="h-3 w-3" />
                        关注包
                      </span>
                      <span className="inline-flex items-center gap-1 text-xs text-ink-muted tabular-nums">
                        <Users className="h-3.5 w-3.5" />
                        {pack.membersCount} 位成员
                      </span>
                    </div>
                    <h3 className="mt-2 truncate text-base font-bold text-ink-primary group-hover:text-accent">
                      {pack.title}
                    </h3>
                    {pack.description && (
                      <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-ink-secondary">
                        {pack.description}
                      </p>
                    )}
                  </a>

                  <a
                    href={href}
                    onClick={(e) =>
                      handleClientNavigation(e, () =>
                        onOpenStarterPack(pack.id),
                      )
                    }
                    className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-line-subtle px-2.5 py-1.5 text-xs font-semibold text-ink-secondary transition hover:border-accent/40 hover:text-accent"
                  >
                    <span>查看</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>

                {previewMembers.length > 0 && (
                  <div className="mt-3 flex items-center gap-2">
                    <div className="flex -space-x-2">
                      {previewMembers.map((member) => (
                        <div
                          key={member.id}
                          title={member.nickname}
                          className="rounded-full ring-2 ring-surface"
                        >
                          <AvatarBadge
                            seed={member.avatarSeed}
                            nickname={member.nickname}
                            avatarUrl={member.avatarUrl}
                            size="sm"
                          />
                        </div>
                      ))}
                    </div>
                    <span className="truncate text-xs text-ink-muted">
                      {previewMembers.map((m) => m.nickname).join('、')}
                      {pack.membersCount > previewMembers.length
                        ? ` 等 ${pack.membersCount} 人`
                        : ''}
                    </span>
                  </div>
                )}

                <div className="mt-3.5 flex flex-wrap items-center gap-2 border-t border-line-subtle/70 pt-3">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void handleCopyLink(pack.id)}
                    data-testid={`profile-starter-pack-copy-${pack.id}`}
                  >
                    {isCopied ? (
                      <Check className="mr-1.5 h-3.5 w-3.5 text-success-fg" />
                    ) : (
                      <Copy className="mr-1.5 h-3.5 w-3.5" />
                    )}
                    {isCopied ? '已复制链接' : '复制链接'}
                  </Button>

                  {isSelf && (
                    <>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setEditingPack(pack);
                          setEditorOpen(true);
                        }}
                        data-testid={`profile-starter-pack-edit-${pack.id}`}
                      >
                        <Edit3 className="mr-1.5 h-3.5 w-3.5" />
                        编辑
                      </Button>

                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={isDeleting}
                        onClick={() => handleOpenDeleteDialog(pack)}
                        data-testid={`profile-starter-pack-delete-${pack.id}`}
                        className="ml-auto text-ink-muted hover:text-danger-fg"
                      >
                        {isDeleting ? (
                          <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="mr-1 h-3.5 w-3.5" />
                        )}
                        删除
                      </Button>
                    </>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {editorOpen && (
        <React.Suspense fallback={null}>
          <StarterPackEditorDialog
            open={editorOpen}
            onOpenChange={setEditorOpen}
            editingPack={editingPack}
            onSaved={handleSaved}
          />
        </React.Suspense>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(nextOpen) => {
          if (!nextOpen && deletingId !== null) return;
          if (!nextOpen) {
            setDeleteTarget(null);
            setDeleteError(null);
          }
        }}
        title={`删除关注包「${deleteTarget?.title ?? ''}」？`}
        description="删除后分享链接将失效，且无法恢复。"
        confirmLabel="确认删除"
        variant="destructive"
        loading={deletingId !== null}
        error={deleteError}
        onConfirm={handleConfirmDelete}
        testId="profile-starter-pack-delete-confirm-dialog"
      />
    </Tabs.Content>
  );
}
