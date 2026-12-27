import { Loader2, Pencil } from 'lucide-react';
import * as React from 'react';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { PostEditorForm } from '@/components/PostEditorForm';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { PostItem, UserProfile } from '@/lib/api';
import { getPost } from '@/lib/feedApi';

export interface EditPostDialogProps {
  open: boolean;
  post: PostItem | null;
  currentUser?: UserProfile | null;
  onOpenChange: (open: boolean) => void;
  onSaved: (updated: PostItem) => void;
}

export function EditPostDialog({
  open,
  post,
  currentUser = null,
  onOpenChange,
  onSaved,
}: EditPostDialogProps) {
  const [busy, setBusy] = React.useState(false);
  const [isDirty, setIsDirty] = React.useState(false);
  const [discardConfirmOpen, setDiscardConfirmOpen] = React.useState(false);
  const [fullPost, setFullPost] = React.useState<PostItem | null>(null);
  const [loadingFull, setLoadingFull] = React.useState(false);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const requestIdRef = React.useRef(0);
  const loadedFullPostIdRef = React.useRef<string | null>(null);

  const needsFullFetch = Boolean(open && post?.contentTruncated);

  const loadFullPost = React.useCallback((postId: string) => {
    const reqId = ++requestIdRef.current;
    loadedFullPostIdRef.current = null;
    setFullPost(null);
    setLoadingFull(true);
    setLoadError(null);

    getPost(postId)
      .then((res) => {
        if (requestIdRef.current !== reqId) return;
        loadedFullPostIdRef.current = res.post.id;
        setFullPost(res.post);
        setLoadingFull(false);
      })
      .catch((err) => {
        if (requestIdRef.current !== reqId) return;
        setLoadError(
          err instanceof Error ? err.message : '加载完整动态内容失败，请重试',
        );
        setLoadingFull(false);
      });
  }, []);

  React.useEffect(() => {
    if (!open || !post) {
      requestIdRef.current += 1;
      loadedFullPostIdRef.current = null;
      setFullPost(null);
      setLoadingFull(false);
      setLoadError(null);
      setBusy(false);
      setIsDirty(false);
      setDiscardConfirmOpen(false);
      return;
    }

    if (!post.contentTruncated) {
      requestIdRef.current += 1;
      loadedFullPostIdRef.current = post.id;
      setFullPost(post);
      setLoadingFull(false);
      setLoadError(null);
      return;
    }

    if (loadedFullPostIdRef.current === post.id) {
      return;
    }

    loadFullPost(post.id);

    return () => {
      requestIdRef.current += 1;
    };
  }, [open, post, loadFullPost]);

  React.useEffect(() => {
    if (!open || (!isDirty && !busy)) return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [open, isDirty, busy]);

  const requestClose = React.useCallback(() => {
    if (busy) return;
    if (isDirty) {
      setDiscardConfirmOpen(true);
      return;
    }
    onOpenChange(false);
  }, [busy, isDirty, onOpenChange]);

  const handleOpenChange = React.useCallback(
    (nextOpen: boolean) => {
      if (!nextOpen) {
        requestClose();
        return;
      }
      onOpenChange(true);
    },
    [requestClose, onOpenChange],
  );

  const handleConfirmDiscard = React.useCallback(() => {
    setDiscardConfirmOpen(false);
    setIsDirty(false);
    onOpenChange(false);
  }, [onOpenChange]);

  const resolvedPost = needsFullFetch ? fullPost : post;
  const headerSlot = (
    <DialogHeader className="space-y-1 pr-6">
      <DialogTitle className="flex items-center gap-2">
        <Pencil className="h-4 w-4 text-accent-text" />
        编辑动态
      </DialogTitle>
      <DialogDescription>
        修改后将保留原有评论、点赞与收藏，并公开记录编辑历史。
      </DialogDescription>
    </DialogHeader>
  );

  return (
    <>
      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent
          data-testid="edit-post-dialog"
          hideClose={busy}
          mobileLayout="top"
          className="sm:max-w-xl"
          onPointerDownOutside={(event) => {
            if (busy || discardConfirmOpen) {
              event.preventDefault();
              return;
            }
            if (isDirty) {
              event.preventDefault();
              setDiscardConfirmOpen(true);
            }
          }}
          onEscapeKeyDown={(event) => {
            if (busy || discardConfirmOpen) {
              event.preventDefault();
              return;
            }
            if (isDirty) {
              event.preventDefault();
              setDiscardConfirmOpen(true);
            }
          }}
        >
          {loadingFull ? (
            <div className="space-y-4">
              {headerSlot}
              <div
                data-testid="edit-post-loading-full"
                className="flex flex-col items-center justify-center gap-2 py-10 text-sm text-ink-muted"
              >
                <Loader2 className="h-5 w-5 animate-spin text-accent-text" />
                <span>正在加载完整动态内容…</span>
              </div>
            </div>
          ) : loadError ? (
            <div className="space-y-4">
              {headerSlot}
              <Banner variant="danger">{loadError}</Banner>
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => handleOpenChange(false)}
                >
                  取消
                </Button>
                <Button
                  type="button"
                  onClick={() => {
                    if (post) loadFullPost(post.id);
                  }}
                >
                  重试加载
                </Button>
              </div>
            </div>
          ) : (
            resolvedPost && (
              <PostEditorForm
                key={resolvedPost.id}
                post={resolvedPost}
                currentUser={currentUser}
                onBusyChange={setBusy}
                onDirtyChange={setIsDirty}
                onCancel={requestClose}
                onSaved={(updated) => {
                  setDiscardConfirmOpen(false);
                  setIsDirty(false);
                  onSaved(updated);
                  onOpenChange(false);
                }}
                formTestId="edit-post-dialog-form"
                contentTestId="edit-post-content"
                submitTestId="edit-post-submit"
                headerSlot={headerSlot}
              />
            )
          )}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={discardConfirmOpen}
        onOpenChange={setDiscardConfirmOpen}
        testId="edit-post-discard-dialog"
        title="放弃未保存的修改？"
        description="你对这条动态所做的修改尚未保存，关闭后将丢失当前未保存的内容与待上传配图。"
        cancelLabel="继续编辑"
        confirmLabel="放弃修改"
        variant="destructive"
        onConfirm={handleConfirmDiscard}
      />
    </>
  );
}
