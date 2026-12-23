import * as React from 'react';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import {
  type ComposerUnsavedMediaState,
  PostComposer,
} from '@/components/PostComposer';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { PostItem, UserProfile } from '@/lib/api';

interface ComposeDialogProps {
  open: boolean;
  currentUser?: UserProfile | null;
  quotedPost?: PostItem | null;
  initialTag?: string | null;
  onOpenChange: (open: boolean) => void;
  onCreated: (post: PostItem) => void;
}

const INITIAL_MEDIA_STATE: ComposerUnsavedMediaState = {
  hasLocalImage: false,
  compressingImage: false,
  cropOpen: false,
};

export function ComposeDialog({
  open,
  currentUser,
  quotedPost = null,
  initialTag = null,
  onOpenChange,
  onCreated,
}: ComposeDialogProps) {
  const [unsavedMedia, setUnsavedMedia] =
    React.useState<ComposerUnsavedMediaState>(INITIAL_MEDIA_STATE);
  const [discardConfirmOpen, setDiscardConfirmOpen] = React.useState(false);

  React.useEffect(() => {
    if (!open) {
      setDiscardConfirmOpen(false);
      setUnsavedMedia(INITIAL_MEDIA_STATE);
    }
  }, [open]);

  const hasUnsavedMedia =
    unsavedMedia.hasLocalImage || unsavedMedia.compressingImage;
  const shouldGuardClose = hasUnsavedMedia && !unsavedMedia.cropOpen;

  const requestClose = React.useCallback(() => {
    if (shouldGuardClose) {
      setDiscardConfirmOpen(true);
      return;
    }
    onOpenChange(false);
  }, [shouldGuardClose, onOpenChange]);

  const handleDialogOpenChange = React.useCallback(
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
    onOpenChange(false);
  }, [onOpenChange]);

  return (
    <>
      <Dialog open={open} onOpenChange={handleDialogOpenChange}>
        <DialogContent
          className="w-[calc(100vw-2rem)] max-w-xl max-h-[90vh] overflow-y-auto"
          onPointerDownOutside={(event) => {
            if (discardConfirmOpen) {
              event.preventDefault();
              return;
            }
            if (shouldGuardClose) {
              event.preventDefault();
              setDiscardConfirmOpen(true);
            }
          }}
          onEscapeKeyDown={(event) => {
            if (discardConfirmOpen) {
              event.preventDefault();
              return;
            }
            if (shouldGuardClose) {
              event.preventDefault();
              setDiscardConfirmOpen(true);
            }
          }}
        >
          <DialogHeader>
            <DialogTitle className="text-lg">
              {quotedPost ? '引用转发' : '发布动态'}
            </DialogTitle>
            <DialogDescription>
              {quotedPost
                ? '写下你的观点或补充说明，原动态将以只读卡片内嵌在正文下方。'
                : '输入正文即可发布，通过 #话题 自动标记主题，支持点击选择、拖拽或粘贴图片，粘贴外链自动识别。'}
            </DialogDescription>
          </DialogHeader>

          <div className="mt-3">
            <PostComposer
              currentUser={currentUser}
              quotedPost={quotedPost}
              initialTag={quotedPost ? undefined : initialTag}
              autoFocus
              placeholder={
                quotedPost
                  ? '写下你对这条动态的看法或补充，支持 #话题 和 @提及...'
                  : undefined
              }
              submitLabel={quotedPost ? '发布引用' : '立即发布'}
              onCancel={requestClose}
              onUnsavedMediaChange={setUnsavedMedia}
              onCreated={(post) => {
                setDiscardConfirmOpen(false);
                onCreated(post);
                onOpenChange(false);
              }}
            />
          </div>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={discardConfirmOpen}
        onOpenChange={setDiscardConfirmOpen}
        testId="compose-discard-media-dialog"
        title="放弃当前未上传配图？"
        description={
          unsavedMedia.compressingImage
            ? '图片仍在自动压缩中，关闭弹窗将中止压缩并放弃当前配图；已输入的正文草稿仍会自动保留。'
            : '已选择的本地图片无法自动保存到草稿，关闭弹窗将放弃当前配图；已输入的正文草稿仍会自动保留。'
        }
        cancelLabel="继续编辑"
        confirmLabel="放弃配图并关闭"
        variant="destructive"
        onConfirm={handleConfirmDiscard}
      />
    </>
  );
}
