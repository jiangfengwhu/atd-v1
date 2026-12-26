import * as Tabs from '@radix-ui/react-tabs';
import {
  Check,
  Copy,
  ExternalLink,
  Globe,
  List,
  Loader2,
  Settings,
  Users,
} from 'lucide-react';
import * as React from 'react';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import type { ShowToastFn } from '@/components/ui/toast';
import { ApiError, api, type UserListItem } from '@/lib/api';
import { copyTextToClipboard } from '@/lib/clipboard';
import { buildCuratedListHref, handleClientNavigation } from '@/lib/routes';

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
  const [copiedId, setCopiedId] = React.useState<string | null>(null);

  const onCountChangedRef = React.useRef(onCountChanged);
  onCountChangedRef.current = onCountChanged;

  const loadLists = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.listPublicUserLists(profileUserId);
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

  const handleCopyLink = async (listId: string) => {
    const url = `${window.location.origin}${buildCuratedListHref(listId)}`;
    const ok = await copyTextToClipboard(url);
    if (ok) {
      setCopiedId(listId);
      onToast?.('已复制列表分享链接', 'success');
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === listId ? null : prev));
      }, 2000);
    } else {
      onToast?.('复制链接失败，请进入详情页复制地址栏', 'error');
    }
  };

  return (
    <Tabs.Content
      value="lists"
      data-testid="profile-lists-panel"
      className="space-y-4 outline-none"
    >
      {isSelf && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line-subtle bg-surface px-4 py-3 shadow-card">
          <div>
            <p className="text-sm font-bold text-ink-primary">我的公开列表</p>
            <p className="text-xs text-ink-muted tabular-nums">
              已公开 {lists.length} 个列表 · 私密与仅链接可见列表不会展示在主页
            </p>
          </div>
          {onManageOwnLists && (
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
          )}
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
            onClick={() => void loadLists()}
            className="mt-3"
          >
            重新加载
          </Button>
        </Banner>
      ) : lists.length === 0 ? (
        <div
          data-testid="profile-lists-empty"
          className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-line-strong bg-surface/80 px-6 py-12 text-center"
        >
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-accent-soft text-accent">
            <List className="h-5 w-5" />
          </div>
          <p className="mt-3 text-sm font-semibold text-ink-primary">
            {isSelf ? '还没有公开的策展列表' : '该用户还没有公开列表'}
          </p>
          <p className="mt-1 max-w-sm text-xs text-ink-muted">
            {isSelf
              ? '将自己整理的创作者列表设为「公开」，即可展示在个人主页并让社区成员一键订阅置顶。'
              : '当对方将策展列表设为公开后，会展示在这里。'}
          </p>
          {isSelf && onManageOwnLists && (
            <Button
              type="button"
              size="sm"
              className="mt-4"
              onClick={onManageOwnLists}
            >
              <Settings className="mr-1.5 h-4 w-4" />
              前往管理列表
            </Button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3">
          {lists.map((item) => {
            const href = buildCuratedListHref(item.id);
            const isCopied = copiedId === item.id;
            return (
              <article
                key={item.id}
                data-testid={`profile-list-card-${item.id}`}
                className="rounded-2xl border border-line-subtle bg-surface p-4 shadow-card transition hover:border-line-strong"
              >
                <div className="flex items-start justify-between gap-3">
                  <a
                    href={href}
                    onClick={(e) =>
                      handleClientNavigation(e, () =>
                        onOpenCuratedList(item.id),
                      )
                    }
                    className="min-w-0 flex-1 group"
                  >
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
                    <h3 className="mt-2 truncate text-base font-bold text-ink-primary group-hover:text-accent">
                      {item.name}
                    </h3>
                    {item.description && (
                      <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-ink-secondary">
                        {item.description}
                      </p>
                    )}
                  </a>

                  <a
                    href={href}
                    onClick={(e) =>
                      handleClientNavigation(e, () =>
                        onOpenCuratedList(item.id),
                      )
                    }
                    className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-line-subtle px-2.5 py-1.5 text-xs font-semibold text-ink-secondary transition hover:border-accent/40 hover:text-accent"
                  >
                    <span>查看</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>

                <div className="mt-3.5 flex flex-wrap items-center gap-2 border-t border-line-subtle/70 pt-3">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void handleCopyLink(item.id)}
                    data-testid={`profile-list-copy-${item.id}`}
                  >
                    {isCopied ? (
                      <Check className="mr-1.5 h-3.5 w-3.5 text-success-fg" />
                    ) : (
                      <Copy className="mr-1.5 h-3.5 w-3.5" />
                    )}
                    {isCopied ? '已复制链接' : '复制链接'}
                  </Button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </Tabs.Content>
  );
}
