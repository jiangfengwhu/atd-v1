import { Globe, List, Settings, Users } from 'lucide-react';
import * as React from 'react';
import {
  ProfileCollectionCardShell,
  ProfileCollectionTabShell,
  useCopyShareLink,
} from '@/components/ProfileCollectionTabShell';
import { Button } from '@/components/ui/button';
import type { ShowToastFn } from '@/components/ui/toast';
import type { UserListItem } from '@/lib/api';
import { ApiError } from '@/lib/apiClient';
import { listPublicUserLists } from '@/lib/feedApi';
import { buildCuratedListHref } from '@/lib/routes';

export interface ProfileListsTabProps {
  profileUserId: string;
  isSelf: boolean;
  refreshKey?: number;
  onOpenCuratedList: (listId: string) => void;
  onManageOwnLists?: () => void;
  onCountChanged?: (count: number) => void;
  onToast?: ShowToastFn;
}

export function ProfileListsTab({
  profileUserId,
  isSelf,
  refreshKey = 0,
  onOpenCuratedList,
  onManageOwnLists,
  onCountChanged,
  onToast,
}: ProfileListsTabProps) {
  const [lists, setLists] = React.useState<UserListItem[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const onCountChangedRef = React.useRef(onCountChanged);
  onCountChangedRef.current = onCountChanged;

  const { copiedId, copyLink } = useCopyShareLink({
    buildHref: buildCuratedListHref,
    successMessage: '已复制列表分享链接',
    onToast,
  });

  const loadLists = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await listPublicUserLists(profileUserId);
      setLists(res.lists);
      onCountChangedRef.current?.(res.lists.length);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : '加载公开列表失败，请重试',
      );
    } finally {
      setLoading(false);
    }
  }, [profileUserId]);

  React.useEffect(() => {
    void refreshKey;
    void loadLists();
  }, [loadLists, refreshKey]);

  return (
    <ProfileCollectionTabShell
      panelTestId="profile-lists-panel"
      showOverviewBar={isSelf}
      overviewTitle="我的公开列表"
      overviewSubtitle={`已公开 ${lists.length} 个列表 · 私密与仅链接可见列表不会展示在主页`}
      overviewAction={
        onManageOwnLists && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={onManageOwnLists}
            data-testid="profile-manage-lists-btn"
          >
            <Settings className="mr-1.5 h-3.5 w-3.5" />
            管理列表
          </Button>
        )
      }
      loading={loading}
      loadingLabel="正在加载公开列表..."
      error={error}
      onRetry={() => void loadLists()}
      isEmpty={lists.length === 0}
      emptyTestId="profile-lists-empty"
      emptyIcon={<List className="h-5 w-5" />}
      emptyTitle={isSelf ? '还没有公开的策展列表' : '该用户还没有公开列表'}
      emptyDescription={
        isSelf
          ? '将自己整理的创作者列表设为「公开」，即可展示在个人主页并让社区成员一键订阅置顶。'
          : '当对方将策展列表设为公开后，会展示在这里。'
      }
      emptyAction={
        isSelf &&
        onManageOwnLists && (
          <Button
            type="button"
            size="sm"
            className="mt-4"
            onClick={onManageOwnLists}
          >
            <Settings className="mr-1.5 h-4 w-4" />
            前往管理列表
          </Button>
        )
      }
    >
      {lists.map((item) => (
        <ProfileCollectionCardShell
          key={item.id}
          testId={`profile-list-card-${item.id}`}
          href={buildCuratedListHref(item.id)}
          onOpen={() => onOpenCuratedList(item.id)}
          meta={
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-semibold text-accent-text">
                <Globe className="h-3 w-3" />
                公开列表
              </span>
              <span className="inline-flex items-center gap-1 text-xs text-ink-muted tabular-nums">
                <Users className="h-3.5 w-3.5" />
                {item.membersCount} 位成员
              </span>
              <span className="text-xs text-ink-muted tabular-nums">
                · {item.subscribersCount ?? 0} 人订阅
              </span>
            </div>
          }
          title={item.name}
          description={item.description}
          isCopied={copiedId === item.id}
          onCopyLink={() => void copyLink(item.id)}
          copyButtonTestId={`profile-list-copy-${item.id}`}
        />
      ))}
    </ProfileCollectionTabShell>
  );
}
