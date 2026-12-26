import {
  BellMinus,
  BookmarkCheck,
  Check,
  Copy,
  Edit3,
  ExternalLink,
  EyeOff,
  Globe,
  Link2,
  Lock,
} from 'lucide-react';
import * as React from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { UserListItem } from '@/lib/api';
import { copyTextToClipboard } from '@/lib/clipboard';
import { buildCuratedListHref, handleClientNavigation } from '@/lib/routes';
import {
  getUserListRepliesPolicyShortLabel,
  normalizeClientUserListVisibility,
} from '@/lib/userListPolicy';

export interface ActivePrivateListBannerProps {
  activeList: UserListItem | null;
  currentUserId?: string | null;
  onEditList: () => void;
  onClearList: () => void;
  onOpenDetail?: (listId: string) => void;
  onUnsubscribeList?: (listId: string) => void;
  onCopyShareLink?: (listId: string) => void;
}

export function ActivePrivateListBanner({
  activeList,
  currentUserId,
  onEditList,
  onClearList,
  onOpenDetail,
  onUnsubscribeList,
  onCopyShareLink,
}: ActivePrivateListBannerProps) {
  const [copied, setCopied] = React.useState(false);

  const isSubscribedExternal = Boolean(
    activeList &&
      (activeList.isOwner === false ||
        (currentUserId && activeList.ownerId !== currentUserId)),
  );
  const visibility = normalizeClientUserListVisibility(activeList?.visibility);

  const badgeInfo = isSubscribedExternal
    ? {
        icon: BookmarkCheck,
        label: '已订阅列表',
        testId: 'active-list-subscribed-badge',
      }
    : visibility === 'public'
      ? {
          icon: Globe,
          label: '公开列表',
          testId: 'active-list-public-badge',
        }
      : visibility === 'unlisted'
        ? {
            icon: Link2,
            label: '仅链接可见',
            testId: 'active-list-unlisted-badge',
          }
        : {
            icon: Lock,
            label: '私密列表',
            testId: 'active-list-private-badge',
          };

  const BadgeIcon = badgeInfo.icon;

  const handleCopy = async () => {
    if (!activeList) return;
    if (onCopyShareLink) {
      onCopyShareLink(activeList.id);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
      return;
    }
    const url = `${window.location.origin}${buildCuratedListHref(activeList.id)}`;
    const ok = await copyTextToClipboard(url);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div
      data-testid="active-list-banner"
      className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-accent/30 bg-accent-soft/30 px-4 py-3 shadow-card"
    >
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span
            data-testid={badgeInfo.testId}
            className="inline-flex items-center gap-1 rounded-full bg-accent/15 px-2 py-0.5 text-[11px] font-semibold text-accent-text"
          >
            <BadgeIcon className="h-3 w-3" />
            {badgeInfo.label}
          </span>
          {!isSubscribedExternal && activeList?.isExclusive && (
            <Badge
              variant="warning"
              data-testid="active-list-exclusive-badge"
              className="px-2"
            >
              <EyeOff className="h-3 w-3" />
              独占
            </Badge>
          )}
          <h2 className="truncate text-sm font-bold text-ink-primary">
            {activeList?.name ?? '自定义列表'}
          </h2>
          {activeList && (
            <span className="text-xs text-ink-secondary">
              · {activeList.membersCount} 位成员
            </span>
          )}
          {isSubscribedExternal && activeList?.owner?.nickname && (
            <span className="text-xs text-ink-muted">
              · 由 {activeList.owner.nickname} 策展
            </span>
          )}
          {activeList && (
            <span
              data-testid="active-list-replies-policy-badge"
              className="inline-flex items-center rounded-full border border-line-subtle bg-surface/80 px-2 py-0.5 text-[11px] font-medium text-ink-secondary"
            >
              {getUserListRepliesPolicyShortLabel(activeList.repliesPolicy)}
            </span>
          )}
        </div>
        {activeList?.description && (
          <p className="mt-1 text-xs text-ink-secondary">
            {activeList.description}
          </p>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {activeList && visibility !== 'private' && onOpenDetail && (
          <a
            href={buildCuratedListHref(activeList.id)}
            data-testid="active-list-detail-link"
            onClick={(e) =>
              handleClientNavigation(e, () => onOpenDetail(activeList.id))
            }
            className="inline-flex h-8 items-center gap-1 rounded-xl border border-line-strong bg-surface px-2.5 text-xs font-semibold text-ink-secondary transition hover:border-accent/40 hover:text-ink-primary"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            详情页
          </a>
        )}
        {activeList && visibility !== 'private' && !isSubscribedExternal && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            data-testid="active-list-copy-link-btn"
            onClick={() => void handleCopy()}
            className="h-8 px-2.5 text-xs"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-success-fg" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            {copied ? '已复制' : '复制链接'}
          </Button>
        )}
        {isSubscribedExternal && activeList && onUnsubscribeList ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            data-testid="active-list-unsubscribe-btn"
            onClick={() => onUnsubscribeList(activeList.id)}
            className="h-8 px-2.5 text-xs text-ink-secondary hover:border-danger-border hover:text-danger-fg"
          >
            <BellMinus className="h-3.5 w-3.5" />
            取消订阅
          </Button>
        ) : (
          <Button
            type="button"
            variant="outline"
            size="sm"
            data-testid="active-list-edit-btn"
            onClick={onEditList}
            className="h-8 px-2.5 text-xs"
          >
            <Edit3 className="h-3.5 w-3.5" />
            编辑列表
          </Button>
        )}
        <Button
          type="button"
          variant="outline"
          size="sm"
          data-testid="active-list-back-btn"
          onClick={onClearList}
          className="h-8 px-2.5 text-xs"
        >
          返回全部
        </Button>
      </div>
    </div>
  );
}
