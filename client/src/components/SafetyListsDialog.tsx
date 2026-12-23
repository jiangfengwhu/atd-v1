import * as Tabs from '@radix-ui/react-tabs';
import { Ban, Loader2, Shield, VolumeX } from 'lucide-react';
import * as React from 'react';
import { AvatarBadge } from '@/components/AvatarBadge';
import { OfficialBadge } from '@/components/OfficialBadge';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  ApiError,
  api,
  type BlockedUserItem,
  type MutedUserItem,
} from '@/lib/api';
import { emitSafetySync } from '@/lib/safetySync';
import { cn, formatRelativeTime } from '@/lib/utils';

interface SafetyListsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onOpenUser?: (userId: string) => void;
  onChanged?: (message: string) => void;
}

export function SafetyListsDialog({
  open,
  onOpenChange,
  onOpenUser,
  onChanged,
}: SafetyListsDialogProps) {
  const [tab, setTab] = React.useState<'blocks' | 'mutes'>('blocks');
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [blocks, setBlocks] = React.useState<BlockedUserItem[]>([]);
  const [mutes, setMutes] = React.useState<MutedUserItem[]>([]);
  const [busyId, setBusyId] = React.useState<string | null>(null);

  const loadLists = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [blocksRes, mutesRes] = await Promise.all([
        api.listBlockedUsers(),
        api.listMutedUsers(),
      ]);
      setBlocks(blocksRes.users);
      setMutes(mutesRes.users);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载名单失败');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    if (open) {
      void loadLists();
    }
  }, [open, loadLists]);

  const handleUnblock = async (user: BlockedUserItem) => {
    if (busyId) return;
    setBusyId(user.id);
    setError(null);
    try {
      await api.unblockUser(user.id);
      setBlocks((prev) => prev.filter((item) => item.id !== user.id));
      emitSafetySync({
        userId: user.id,
        action: 'unblock',
        nickname: user.nickname,
      });
      onChanged?.(`已解除对 ${user.nickname} 的拉黑`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '解除拉黑失败');
    } finally {
      setBusyId(null);
    }
  };

  const handleUnmute = async (user: MutedUserItem) => {
    if (busyId) return;
    setBusyId(user.id);
    setError(null);
    try {
      await api.unmuteUser(user.id);
      setMutes((prev) => prev.filter((item) => item.id !== user.id));
      emitSafetySync({
        userId: user.id,
        action: 'unmute',
        nickname: user.nickname,
      });
      onChanged?.(`已取消屏蔽 ${user.nickname}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '取消屏蔽失败');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-testid="safety-lists-dialog" className="max-w-lg p-6">
        <div className="space-y-4">
          <div className="flex items-start gap-3 pr-6">
            <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-accent-soft text-accent-text">
              <Shield className="h-5 w-5" />
            </div>
            <DialogHeader className="min-w-0 flex-1 space-y-1">
              <DialogTitle>隐私与安全名单</DialogTitle>
              <DialogDescription>
                随时查看并管理已拉黑或已屏蔽的用户。
              </DialogDescription>
            </DialogHeader>
          </div>

          <Tabs.Root
            value={tab}
            onValueChange={(v) => setTab(v as 'blocks' | 'mutes')}
            className="space-y-3"
          >
            <Tabs.List className="grid grid-cols-2 gap-1.5 rounded-xl border border-line-subtle bg-surface-subtle p-1">
              <Tabs.Trigger
                value="blocks"
                data-testid="safety-tab-blocks"
                className={cn(
                  'inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition',
                  'data-[state=active]:bg-surface data-[state=active]:text-ink-primary data-[state=active]:shadow-sm',
                  'data-[state=inactive]:text-ink-secondary',
                )}
              >
                <Ban className="h-3.5 w-3.5" />
                拉黑名单 ({blocks.length})
              </Tabs.Trigger>
              <Tabs.Trigger
                value="mutes"
                data-testid="safety-tab-mutes"
                className={cn(
                  'inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition',
                  'data-[state=active]:bg-surface data-[state=active]:text-ink-primary data-[state=active]:shadow-sm',
                  'data-[state=inactive]:text-ink-secondary',
                )}
              >
                <VolumeX className="h-3.5 w-3.5" />
                屏蔽名单 ({mutes.length})
              </Tabs.Trigger>
            </Tabs.List>

            {error && <Banner variant="danger">{error}</Banner>}

            {loading ? (
              <div className="flex items-center justify-center py-10">
                <Loader2 className="h-5 w-5 animate-spin text-accent" />
              </div>
            ) : (
              <>
                <Tabs.Content
                  value="blocks"
                  className="max-h-80 overflow-y-auto"
                >
                  {blocks.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-line-strong py-10 text-center text-xs text-ink-muted">
                      当前没有拉黑任何用户
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {blocks.map((u) => (
                        <li
                          key={u.id}
                          className="flex items-center justify-between gap-3 rounded-xl border border-line-subtle bg-surface-subtle px-3.5 py-2.5"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              onOpenChange(false);
                              onOpenUser?.(u.id);
                            }}
                            className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                          >
                            <AvatarBadge
                              nickname={u.nickname}
                              seed={u.avatarSeed}
                              avatarUrl={u.avatarUrl}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <p className="truncate text-xs font-bold text-ink-primary">
                                {u.nickname}
                              </p>
                              <p className="text-[11px] text-ink-muted">
                                拉黑于 {formatRelativeTime(u.blockedAt)}
                              </p>
                            </div>
                          </button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={busyId === u.id}
                            onClick={() => handleUnblock(u)}
                            className="h-7 shrink-0 px-2.5 text-xs"
                          >
                            {busyId === u.id ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              '解除拉黑'
                            )}
                          </Button>
                        </li>
                      ))}
                    </ul>
                  )}
                </Tabs.Content>

                <Tabs.Content
                  value="mutes"
                  className="max-h-80 overflow-y-auto"
                >
                  {mutes.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-line-strong py-10 text-center text-xs text-ink-muted">
                      当前没有屏蔽任何用户
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {mutes.map((u) => (
                        <li
                          key={u.id}
                          className="flex items-center justify-between gap-3 rounded-xl border border-line-subtle bg-surface-subtle px-3.5 py-2.5"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              onOpenChange(false);
                              onOpenUser?.(u.id);
                            }}
                            className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                          >
                            <AvatarBadge
                              nickname={u.nickname}
                              seed={u.avatarSeed}
                              avatarUrl={u.avatarUrl}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <p className="truncate text-xs font-bold text-ink-primary">
                                  {u.nickname}
                                </p>
                                {u.isOfficial && (
                                  <OfficialBadge label={u.officialBadge} />
                                )}
                              </div>
                              <p className="text-[11px] text-ink-muted">
                                {u.muteNotifications
                                  ? '已静音通知'
                                  : '保留通知'}
                                {u.expiresAt
                                  ? ` · 到期 ${new Date(u.expiresAt).toLocaleDateString('zh-CN')}`
                                  : ' · 永久'}
                              </p>
                            </div>
                          </button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={busyId === u.id}
                            onClick={() => handleUnmute(u)}
                            className="h-7 shrink-0 px-2.5 text-xs"
                          >
                            {busyId === u.id ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              '解除屏蔽'
                            )}
                          </Button>
                        </li>
                      ))}
                    </ul>
                  )}
                </Tabs.Content>
              </>
            )}
          </Tabs.Root>
        </div>
      </DialogContent>
    </Dialog>
  );
}
