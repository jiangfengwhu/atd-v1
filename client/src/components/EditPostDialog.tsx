import { Pencil } from 'lucide-react';
import * as React from 'react';
import { PostEditorForm } from '@/components/PostEditorForm';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { PostItem } from '@/lib/api';

export interface EditPostDialogProps {
  open: boolean;
  post: PostItem | null;
  onOpenChange: (open: boolean) => void;
  onSaved: (updated: PostItem) => void;
}

export function EditPostDialog({
  open,
  post,
  onOpenChange,
  onSaved,
}: EditPostDialogProps) {
  const [busy, setBusy] = React.useState(false);

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && busy) return;
    onOpenChange(nextOpen);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        data-testid="edit-post-dialog"
        hideClose={busy}
        className="max-w-xl max-h-[90vh] overflow-y-auto p-6"
      >
        {post && (
          <PostEditorForm
            post={post}
            onBusyChange={setBusy}
            onCancel={() => handleOpenChange(false)}
            onSaved={(updated) => {
              onSaved(updated);
              onOpenChange(false);
            }}
            formTestId="edit-post-dialog-form"
            contentTestId="edit-post-content"
            submitTestId="edit-post-submit"
            headerSlot={
              <DialogHeader className="space-y-1 pr-6">
                <DialogTitle className="flex items-center gap-2">
                  <Pencil className="h-4 w-4 text-accent-text" />
                  编辑动态
                </DialogTitle>
                <DialogDescription>
                  修改后将保留原有评论、点赞与收藏，并公开记录编辑历史。
                </DialogDescription>
              </DialogHeader>
            }
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
