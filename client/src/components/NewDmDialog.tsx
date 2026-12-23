import { ChevronRight, Loader2, Lock, Search, Users, X } from 'lucide-react';
import * as React from 'react';
import { AvatarBadge } from '@/components/AvatarBadge';
import { OfficialBadge } from '@/components/OfficialBadge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { ApiError, api, type ShareRecipientItem } from '@/lib/api';
import { cn } from '@/lib/utils';

interface NewDmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelectUser: (userId: string) => void;
}

function getRelationshipTag(user: ShareRecipientItem): string | null {
  if (user.hasConversation) return '最近私信';
  if (user.isMutualFollow) return '互相关注';
  if (user.isFollowing) return '已关注';
  if (user.isFollower) return '关注了我';
  return null;
}

export function NewDmDialog({
  open,
  onOpenChange,
  onSelectUser,
}: NewDmDialogProps) {
  const [searchQuery, setSearchQuery] = React.useState('');
  const [recipients, setRecipients] = React.useState<ShareRecipientItem[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const searchInputRef = React.useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    if (!open) {
      setSearchQuery('');
      setLoadError(null);
    }
  }, [open]);

  const fetchRecipients = React.useCallback(async (q: string) => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await api.listShareRecipients(q, 15);
      setRecipients(res.recipients);
    } catch (err) {
      setLoadError(err instanceof ApiError ? err.message : '加载用户列表失败');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    if (!open) return;
    const trimmed = searchQuery.trim();
    const delay = trimmed ? 160 : 0;
    const timer = window.setTimeout(() => {
      void fetchRecipients(trimmed);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [open, searchQuery, fetchRecipients]);

  const handleSelect = (candidate: ShareRecipientItem) => {
    if (candidate.canMessage === false) return;
    onOpenChange(false);
    onSelectUser(candidate.id);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        data-testid="new-dm-dialog"
        className="max-w-lg p-5 sm:p-6"
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          searchInputRef.current?.focus();
        }}
      >
        <DialogHeader>
          <DialogTitle>发起私信</DialogTitle>
          <DialogDescription>
            搜索社区成员昵称或从最近联系人中选择，直接进入一对一私信对话
          </DialogDescription>
        </DialogHeader>

        <div className="mt-4 space-y-3">
          {/* Search Input */}
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
            <Input
              ref={searchInputRef}
              data-testid="new-dm-search-input"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="输入用户昵称搜索..."
              maxLength={30}
              className="h-9 rounded-xl pl-9 pr-8 text-xs"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="清空搜索"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink-primary"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Candidate List */}
          <div
            data-testid="new-dm-recipient-list"
            className="max-h-72 overflow-y-auto rounded-2xl border border-line-subtle bg-surface"
          >
            {loading ? (
              <div className="flex h-40 items-center justify-center">
                <Loader2 className="h-5 w-5 animate-spin text-accent-text" />
              </div>
            ) : loadError ? (
              <div className="flex h-40 flex-col items-center justify-center gap-2 px-4 text-center">
                <p className="text-xs text-danger-fg">{loadError}</p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void fetchRecipients(searchQuery.trim())}
                  className="h-7 text-xs"
                >
                  重试
                </Button>
              </div>
            ) : recipients.length === 0 ? (
              <div className="flex h-40 flex-col items-center justify-center gap-1.5 px-4 text-center">
                <Users className="h-6 w-6 text-ink-muted/60" />
                <p className="text-xs font-medium text-ink-muted">
                  {searchQuery.trim()
                    ? '未找到匹配昵称的用户'
                    : '暂无可私信的社区用户'}
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-line-subtle">
                {recipients.map((candidate) => {
                  const canMessage = candidate.canMessage !== false;
                  const relTag = getRelationshipTag(candidate);
                  return (
                    <li key={candidate.id}>
                      <button
                        type="button"
                        data-testid={`new-dm-candidate-${candidate.id}`}
                        disabled={!canMessage}
                        onClick={() => handleSelect(candidate)}
                        className={cn(
                          'flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition',
                          canMessage
                            ? 'hover:bg-surface-muted/60'
                            : 'cursor-not-allowed bg-surface-subtle/60 opacity-65',
                        )}
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <AvatarBadge
                            nickname={candidate.nickname}
                            seed={candidate.avatarSeed}
                            avatarUrl={candidate.avatarUrl}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="truncate text-xs font-semibold text-ink-primary">
                                {candidate.nickname}
                              </span>
                              {candidate.isOfficial && (
                                <OfficialBadge
                                  label={candidate.officialBadge}
                                />
                              )}
                              {relTag && (
                                <span className="rounded-full bg-surface-muted px-2 py-0.5 text-[10px] font-medium text-ink-secondary">
                                  {relTag}
                                </span>
                              )}
                              {!canMessage && (
                                <span className="inline-flex items-center gap-0.5 rounded-full border border-warning-border/70 bg-warning-bg px-2 py-0.5 text-[10px] font-medium text-warning-fg">
                                  <Lock className="h-2.5 w-2.5" />
                                  暂不接收私信
                                </span>
                              )}
                            </div>
                            <p className="truncate text-[11px] text-ink-muted">
                              {!canMessage
                                ? candidate.dmBlockedReason ||
                                  '对方暂不接收私信'
                                : candidate.bio || '点击发起私信对话'}
                            </p>
                          </div>
                        </div>
                        {canMessage ? (
                          <ChevronRight className="h-4 w-4 shrink-0 text-ink-muted" />
                        ) : (
                          <Lock className="h-3.5 w-3.5 shrink-0 text-ink-muted" />
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
