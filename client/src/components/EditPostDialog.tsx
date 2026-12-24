import { Loader2, Pencil } from 'lucide-react';
import * as React from 'react';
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
import { api, type PostItem, type UserProfile } from '@/lib/api';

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
  const [fullPost, setFullPost] = React.useState<PostItem | null>(null);
  const [loadingFull, setLoadingFull] = React.useState(false);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const requestIdRef = React.useRef(0);

  const needsFullFetch = Boolean(open && post?.contentTruncated);

  const loadFullPost = React.useCallback((postId: string) => {
    const reqId = ++requestIdRef.current;
    setFullPost(null);
    setLoadingFull(true);
    setLoadError(null);

    api
      .getPost(postId)
      .then((res) => {
        if (requestIdRef.current !== reqId) return;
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
      setFullPost(null);
      setLoadingFull(false);
      setLoadError(null);
      return;
    }

    if (!post.contentTruncated) {
      requestIdRef.current += 1;
      setFullPost(post);
      setLoadingFull(false);
      setLoadError(null);
      return;
    }

    loadFullPost(post.id);

    return () => {
      requestIdRef.current += 1;
    };
  }, [open, post, loadFullPost]);

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && busy) return;
    onOpenChange(nextOpen);
  };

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
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        data-testid="edit-post-dialog"
        hideClose={busy}
        mobileLayout="top"
        className="sm:max-w-xl"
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
              onCancel={() => handleOpenChange(false)}
              onSaved={(updated) => {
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
  );
}
