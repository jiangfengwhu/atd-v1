import { PostComposer } from '@/components/PostComposer';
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
  onOpenChange: (open: boolean) => void;
  onCreated: (post: PostItem) => void;
}

export function ComposeDialog({
  open,
  currentUser,
  quotedPost = null,
  onOpenChange,
  onCreated,
}: ComposeDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[calc(100vw-2rem)] max-w-xl max-h-[90vh] overflow-y-auto">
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
            autoFocus
            placeholder={
              quotedPost
                ? '写下你对这条动态的看法或补充，支持 #话题 和 @提及...'
                : undefined
            }
            submitLabel={quotedPost ? '发布引用' : '立即发布'}
            onCancel={() => onOpenChange(false)}
            onCreated={(post) => {
              onCreated(post);
              onOpenChange(false);
            }}
          />
        </div>
      </DialogContent>
    </Dialog>
  );
}
