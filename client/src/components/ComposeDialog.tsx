import * as React from 'react';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import {
  type AppendToThreadContext,
  type ComposerCloseGuardState,
  type ComposerDraftActions,
  PostComposer,
  type ThreadAppendResult,
} from '@/components/PostComposer';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { PostItem, UserProfile } from '@/lib/api';
import type { PostRedraftPayload } from '@/lib/postRedraft';

interface ComposeDialogProps {
  open: boolean;
  currentUser?: UserProfile | null;
  quotedPost?: PostItem | null;
  appendToThread?: AppendToThreadContext | null;
  initialTag?: string | null;
  redraftPayload?: PostRedraftPayload | null;
  onRedraftPayloadConsumed?: () => void;
  onOpenChange: (open: boolean) => void;
  onCreated: (post: PostItem) => void;
  onThreadAppended?: (result: ThreadAppendResult) => void;
}

const INITIAL_GUARD_STATE: ComposerCloseGuardState = {
  hasLocalImage: false,
  compressingImage: false,
  cropOpen: false,
  hasDraftChanges: false,
  hasTextContent: false,
  hasPollConfig: false,
  hasContentWarning: false,
  hasSensitiveFlag: false,
  hasNonDefaultVisibility: false,
  hasNonDefaultReplyPolicy: false,
  hasNonDefaultQuotePolicy: false,
  draftSaveFailed: false,
};

function buildUnsavedItemsSummary(state: ComposerCloseGuardState): string {
  const parts: string[] = [];
  if (state.hasTextContent) parts.push('正文内容');
  if (state.hasPollConfig) parts.push('投票配置');
  if (state.hasContentWarning) parts.push('内容警告');
  if (state.hasSensitiveFlag) parts.push('敏感图片标记');
  if (state.hasNonDefaultVisibility) parts.push('可见范围设置');
  if (state.hasNonDefaultReplyPolicy) parts.push('评论权限设置');
  if (state.hasNonDefaultQuotePolicy) parts.push('引用权限设置');
  return parts.length > 0 ? parts.join('、') : '发帖配置';
}

export function ComposeDialog({
  open,
  currentUser,
  quotedPost = null,
  appendToThread = null,
  initialTag = null,
  redraftPayload = null,
  onRedraftPayloadConsumed,
  onOpenChange,
  onCreated,
  onThreadAppended,
}: ComposeDialogProps) {
  const [guardState, setGuardState] =
    React.useState<ComposerCloseGuardState>(INITIAL_GUARD_STATE);
  const [discardConfirmOpen, setDiscardConfirmOpen] = React.useState(false);
  const [flushFailedOnClose, setFlushFailedOnClose] = React.useState(false);
  const draftActionsRef = React.useRef<ComposerDraftActions | null>(null);

  React.useEffect(() => {
    if (!open) {
      setDiscardConfirmOpen(false);
      setFlushFailedOnClose(false);
      setGuardState(INITIAL_GUARD_STATE);
    }
  }, [open]);

  const hasUnsavedMedia =
    guardState.hasLocalImage || guardState.compressingImage;
  const hasUnsavedDraftFailure =
    (guardState.draftSaveFailed || flushFailedOnClose) &&
    guardState.hasDraftChanges;
  const shouldGuardClose =
    (hasUnsavedMedia || hasUnsavedDraftFailure) && !guardState.cropOpen;

  const requestClose = React.useCallback(() => {
    if (shouldGuardClose) {
      setDiscardConfirmOpen(true);
      return;
    }
    if (guardState.hasDraftChanges && !guardState.cropOpen) {
      const flushed = draftActionsRef.current?.flushDraft() ?? true;
      if (!flushed) {
        setFlushFailedOnClose(true);
        setDiscardConfirmOpen(true);
        return;
      }
    }
    onOpenChange(false);
  }, [
    shouldGuardClose,
    guardState.hasDraftChanges,
    guardState.cropOpen,
    onOpenChange,
  ]);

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
    if (
      hasUnsavedMedia &&
      guardState.hasDraftChanges &&
      !hasUnsavedDraftFailure
    ) {
      draftActionsRef.current?.flushDraft();
    }
    setDiscardConfirmOpen(false);
    setFlushFailedOnClose(false);
    onOpenChange(false);
  }, [
    hasUnsavedMedia,
    guardState.hasDraftChanges,
    hasUnsavedDraftFailure,
    onOpenChange,
  ]);

  const unsavedSummary = buildUnsavedItemsSummary(guardState);
  const confirmTitle = hasUnsavedMedia
    ? '放弃当前未上传配图？'
    : '草稿未能自动保存，确定关闭？';
  const confirmDescription = hasUnsavedMedia
    ? hasUnsavedDraftFailure
      ? `关闭弹窗将放弃当前本地配图，且由于浏览器存储受限，已填写的${unsavedSummary}也无法自动保存并会丢失。`
      : guardState.compressingImage
        ? '图片仍在自动压缩中，关闭弹窗将中止压缩并放弃当前配图；已输入的正文及投票、警告等草稿配置仍会自动保留。'
        : '已选择的本地图片无法自动保存到草稿，关闭弹窗将放弃当前配图；已输入的正文及投票、警告等草稿配置仍会自动保留。'
    : `当前浏览器存储受限，草稿未能自动保存。关闭弹窗将丢失已填写的${unsavedSummary}。`;
  const confirmButtonLabel = hasUnsavedMedia
    ? '放弃配图并关闭'
    : '放弃内容并关闭';

  return (
    <>
      <Dialog open={open} onOpenChange={handleDialogOpenChange}>
        <DialogContent
          mobileLayout="top"
          className="sm:max-w-xl"
          onPointerDownOutside={(event) => {
            if (discardConfirmOpen) {
              event.preventDefault();
              return;
            }
            if (shouldGuardClose) {
              event.preventDefault();
              setDiscardConfirmOpen(true);
              return;
            }
            if (guardState.hasDraftChanges && !guardState.cropOpen) {
              const flushed = draftActionsRef.current?.flushDraft() ?? true;
              if (!flushed) {
                event.preventDefault();
                setFlushFailedOnClose(true);
                setDiscardConfirmOpen(true);
              }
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
              return;
            }
            if (guardState.hasDraftChanges && !guardState.cropOpen) {
              const flushed = draftActionsRef.current?.flushDraft() ?? true;
              if (!flushed) {
                event.preventDefault();
                setFlushFailedOnClose(true);
                setDiscardConfirmOpen(true);
              }
            }
          }}
        >
          <DialogHeader>
            <DialogTitle className="text-lg">
              {appendToThread
                ? '续写串联动态'
                : quotedPost
                  ? '引用转发'
                  : redraftPayload
                    ? '重新编辑动态'
                    : '发布动态'}
            </DialogTitle>
            <DialogDescription>
              {appendToThread
                ? '将新动态按序追加到当前串联末尾，自动继承原主帖的可见范围与互动权限。'
                : quotedPost
                  ? '写下你的观点或补充说明，原动态将以只读卡片内嵌在正文下方。'
                  : redraftPayload
                    ? '已自动回填原动态的正文、配图、投票与发布设置，可修改可见范围或帖型后重新发布。'
                    : '输入正文即可发布，通过 #话题 自动标记主题，支持点击选择、拖拽或粘贴图片，粘贴外链自动识别。'}
            </DialogDescription>
          </DialogHeader>

          <div className="mt-3">
            <PostComposer
              currentUser={currentUser}
              quotedPost={appendToThread ? null : quotedPost}
              appendToThread={appendToThread}
              initialTag={
                appendToThread || quotedPost || redraftPayload
                  ? undefined
                  : initialTag
              }
              redraftPayload={appendToThread ? null : redraftPayload}
              onRedraftPayloadConsumed={onRedraftPayloadConsumed}
              autoFocus
              placeholder={
                appendToThread
                  ? '续写下一条串联动态，可点击「串联」一次追加多条，或开启「自动编号」...'
                  : quotedPost
                    ? '写下你对这条动态的看法或补充，支持 #话题 和 @提及...'
                    : undefined
              }
              submitLabel={
                appendToThread
                  ? '追加到串联'
                  : quotedPost
                    ? '发布引用'
                    : '立即发布'
              }
              onCancel={requestClose}
              onUnsavedMediaChange={setGuardState}
              draftActionsRef={draftActionsRef}
              onThreadAppended={onThreadAppended}
              onCreated={(post) => {
                setDiscardConfirmOpen(false);
                setFlushFailedOnClose(false);
                onCreated(post);
                onOpenChange(false);
              }}
            />
          </div>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={discardConfirmOpen}
        onOpenChange={(nextOpen) => {
          setDiscardConfirmOpen(nextOpen);
          if (!nextOpen) {
            setFlushFailedOnClose(false);
          }
        }}
        testId="compose-discard-media-dialog"
        title={confirmTitle}
        description={confirmDescription}
        cancelLabel="继续编辑"
        confirmLabel={confirmButtonLabel}
        variant="destructive"
        onConfirm={handleConfirmDiscard}
      />
    </>
  );
}
