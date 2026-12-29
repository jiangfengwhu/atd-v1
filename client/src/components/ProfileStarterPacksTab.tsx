import { Edit3, Loader2, Plus, Sparkles, Trash2, Users } from 'lucide-react';
import * as React from 'react';
import { AvatarBadge } from '@/components/AvatarBadge';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import {
  ProfileCollectionCardShell,
  ProfileCollectionTabShell,
  useCopyShareLink,
} from '@/components/ProfileCollectionTabShell';
import { Button } from '@/components/ui/button';
import type { ShowToastFn } from '@/components/ui/toast';
import type { UserStarterPackItem, UserStarterPackMember } from '@/lib/api';
import { ApiError } from '@/lib/apiClient';
import { deleteUserStarterPack, listUserStarterPacks } from '@/lib/feedApi';
import { buildStarterPackHref } from '@/lib/routes';

const StarterPackEditorDialog = React.lazy(() =>
  import('@/components/StarterPackEditorDialog').then((m) => ({
    default: m.StarterPackEditorDialog,
  })),
);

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

  const onCountChangedRef = React.useRef(onCountChanged);
  onCountChangedRef.current = onCountChanged;

  const { copiedId, copyLink } = useCopyShareLink({
    buildHref: buildStarterPackHref,
    successMessage: '已复制关注包分享链接',
    onToast,
  });

  const loadPacks = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await listUserStarterPacks(profileUserId);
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
      await deleteUserStarterPack(target.id);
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

  return (
    <ProfileCollectionTabShell
      panelTestId="profile-starter-packs-panel"
      showOverviewBar={isSelf}
      overviewTitle="我的公开关注包"
      overviewSubtitle={`已创建 ${packs.length} / ${maxPacksPerUser} 个 · 支持生成公开链接一键分享`}
      overviewAction={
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
      }
      loading={loading}
      loadingLabel="正在加载新手包..."
      error={error}
      onRetry={() => void loadPacks()}
      isEmpty={packs.length === 0}
      emptyTestId="profile-starter-packs-empty"
      emptyIcon={<Sparkles className="h-5 w-5" />}
      emptyTitle={isSelf ? '还没有创建关注包' : '该用户还没有创建公开关注包'}
      emptyDescription={
        isSelf
          ? '把你推荐的同好创作者整理成一个关注包，分享给新朋友一键关注整个圈层。'
          : '当对方创建并公开推荐关注包后，会展示在这里。'
      }
      emptyAction={
        isSelf && (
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
        )
      }
      afterContent={
        <>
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
        </>
      }
    >
      {packs.map((pack) => {
        const isDeleting = deletingId === pack.id;
        const previewMembers = pack.previewMembers ?? [];
        return (
          <ProfileCollectionCardShell
            key={pack.id}
            testId={`starter-pack-card-${pack.id}`}
            href={buildStarterPackHref(pack.id)}
            onOpen={() => onOpenStarterPack(pack.id)}
            meta={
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
            }
            title={pack.title}
            description={pack.description}
            body={
              previewMembers.length > 0 && (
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
              )
            }
            isCopied={copiedId === pack.id}
            onCopyLink={() => void copyLink(pack.id)}
            copyButtonTestId={`profile-starter-pack-copy-${pack.id}`}
            extraActions={
              isSelf && (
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
              )
            }
          />
        );
      })}
    </ProfileCollectionTabShell>
  );
}
