import { Check, Loader2, Send, X } from 'lucide-react';
import * as React from 'react';
import { AvatarBadge } from '@/components/AvatarBadge';
import { DmRecipientList } from '@/components/DmRecipientList';
import { UserIdentityBadges } from '@/components/UserIdentityBadges';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { ShowToastFn } from '@/components/ui/toast';
import { useDmRecipientSearch } from '@/hooks/useDmRecipientSearch';
import type { PostItem, ShareRecipientItem } from '@/lib/api';
import { ApiError } from '@/lib/apiClient';
import { sharePostViaDm } from '@/lib/dmApi';
import { cn } from '@/lib/utils';

const MAX_RECIPIENTS = 10;

interface ShareViaDmDialogProps {
  post: PostItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onShared: (postId: string, sharesCount: number, sentCount: number) => void;
  onToast?: ShowToastFn;
}

export function ShareViaDmDialog({
  post,
  open,
  onOpenChange,
  onShared,
  onToast,
}: ShareViaDmDialogProps) {
  const isDialogOpen = open && Boolean(post);
  const searchInputRef = React.useRef<HTMLInputElement | null>(null);
  const { searchQuery, setSearchQuery, recipients, loading, loadError, retry } =
    useDmRecipientSearch({ open: isDialogOpen });
  const [selectedUsers, setSelectedUsers] = React.useState<
    ShareRecipientItem[]
  >([]);
  const [note, setNote] = React.useState('');
  const [sending, setSending] = React.useState(false);
  const [submitError, setSubmitError] = React.useState<string | null>(null);

  React.useEffect(() => {
    void post?.id;
    if (!open) {
      setSelectedUsers([]);
      setNote('');
      setSubmitError(null);
    }
  }, [open, post?.id]);

  const selectedIds = React.useMemo(
    () => new Set(selectedUsers.map((u) => u.id)),
    [selectedUsers],
  );

  const toggleRecipient = (candidate: ShareRecipientItem) => {
    setSubmitError(null);
    if (candidate.canMessage === false) {
      return;
    }
    if (selectedIds.has(candidate.id)) {
      setSelectedUsers((prev) => prev.filter((u) => u.id !== candidate.id));
      return;
    }
    if (selectedUsers.length >= MAX_RECIPIENTS) {
      setSubmitError(`单次最多可选择 ${MAX_RECIPIENTS} 位好友`);
      return;
    }
    setSelectedUsers((prev) => [...prev, candidate]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!post || selectedUsers.length === 0 || sending) return;

    setSending(true);
    setSubmitError(null);
    try {
      const res = await sharePostViaDm(post.id, {
        recipientIds: selectedUsers.map((u) => u.id),
        note: note.trim(),
      });
      onShared(post.id, res.sharesCount, res.sentCount);
      onToast?.(
        res.sentCount > 1
          ? `已私信分享给 ${res.sentCount} 位好友`
          : `已私信分享给 ${selectedUsers[0].nickname}`,
      );
      onOpenChange(false);
    } catch (err) {
      setSubmitError(
        err instanceof ApiError ? err.message : '发送私信分享失败',
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <Dialog open={isDialogOpen} onOpenChange={onOpenChange}>
      <DialogContent
        mobileLayout="top"
        className="sm:max-w-lg"
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          searchInputRef.current?.focus();
        }}
      >
        <DialogHeader>
          <DialogTitle>通过私信分享动态</DialogTitle>
          <DialogDescription>
            选择站内好友（最多 {MAX_RECIPIENTS} 位），将这条动态发送到私信对话
          </DialogDescription>
        </DialogHeader>

        {post && (
          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            {/* Shared Post Preview */}
            <div className="flex items-start gap-3 rounded-2xl border border-line-subtle bg-surface-subtle p-3">
              <AvatarBadge
                nickname={post.author.nickname}
                seed={post.author.avatarSeed}
                avatarUrl={post.author.avatarUrl}
                size="sm"
                className="mt-0.5 shrink-0"
              />
              <div className="min-w-0 flex-1">
                <div className="flex min-w-0 items-center gap-1.5">
                  <span className="min-w-0 truncate text-xs font-bold text-ink-primary">
                    {post.author.nickname}
                  </span>
                  <UserIdentityBadges
                    isOfficial={post.author.isOfficial}
                    officialBadge={post.author.officialBadge}
                    isBot={post.author.isBot}
                    size="sm"
                  />
                </div>
                <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-ink-secondary">
                  {post.content}
                </p>
              </div>
              {(post.images?.[0]?.url || post.imageUrl) && (
                <img
                  src={post.images?.[0]?.url || post.imageUrl || ''}
                  alt="动态缩略图"
                  className="h-12 w-12 shrink-0 rounded-lg border border-line-subtle object-cover"
                />
              )}
            </div>

            {/* Selected Recipient Chips */}
            {selectedUsers.length > 0 && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-semibold text-ink-muted">
                  <span>
                    已选好友 ({selectedUsers.length}/{MAX_RECIPIENTS})
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedUsers([])}
                    className="text-accent-text hover:underline"
                  >
                    清空
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {selectedUsers.map((u) => (
                    <span
                      key={u.id}
                      className="inline-flex items-center gap-1 rounded-full border border-info-border/50 bg-info-bg/80 px-2.5 py-1 text-xs font-semibold text-info-fg"
                    >
                      <span className="max-w-[120px] truncate">
                        {u.nickname}
                      </span>
                      <button
                        type="button"
                        aria-label={`移除 ${u.nickname}`}
                        onClick={() => toggleRecipient(u)}
                        className="rounded-full p-0.5 hover:bg-info/15"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            )}

            <DmRecipientList
              className="space-y-4"
              searchInputRef={searchInputRef}
              searchQuery={searchQuery}
              onSearchQueryChange={setSearchQuery}
              recipients={recipients}
              loading={loading}
              loadError={loadError}
              onRetry={retry}
              onSelectRecipient={toggleRecipient}
              searchPlaceholder="搜索好友或社区用户昵称..."
              defaultBioText="点击选择该用户"
              listClassName="max-h-52"
              stateContainerClassName="h-36"
              isRecipientSelected={(candidate) => selectedIds.has(candidate.id)}
              renderTrailing={(_candidate, { isSelected }) => (
                <span
                  className={cn(
                    'flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition',
                    isSelected
                      ? 'border-accent bg-accent text-accent-foreground'
                      : 'border-line-strong bg-surface',
                  )}
                >
                  {isSelected && <Check className="h-3 w-3" />}
                </span>
              )}
            />

            {/* Optional Note */}
            <div className="space-y-1">
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="给好友捎句话或附言（选填）..."
                maxLength={1000}
                rows={2}
                className="w-full resize-none rounded-xl border border-line-strong bg-surface-subtle px-3 py-2 text-xs text-ink-primary placeholder:text-ink-muted focus:border-accent focus:bg-surface focus:outline-none focus:ring-2 focus:ring-accent/20"
              />
              {note.length > 0 && (
                <div className="text-right text-[10px] text-ink-muted">
                  {note.length}/1000
                </div>
              )}
            </div>

            {submitError && <Banner variant="danger">{submitError}</Banner>}

            <div className="flex items-center justify-end gap-2 pt-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onOpenChange(false)}
                disabled={sending}
              >
                取消
              </Button>
              <Button
                type="submit"
                variant="gradient"
                size="sm"
                disabled={sending || selectedUsers.length === 0}
                className="min-w-[92px]"
              >
                {sending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                {selectedUsers.length > 0
                  ? `发送 (${selectedUsers.length})`
                  : '发送'}
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
