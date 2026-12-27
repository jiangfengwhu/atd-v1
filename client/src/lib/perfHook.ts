export interface AtdPerfHook {
  onCommunityPageRender?: () => void;
  onDiscoverSidebarRender?: () => void;
  onDiscoverCardsRender?: () => void;
  onProfileViewRender?: (userId: string, hidden: boolean) => void;
  onPostCardRender?: (postId: string) => void;
  onPostDetailRender?: (postId: string) => void;
  onCommentItemRender?: (commentId: string) => void;
  onReplyItemRender?: (replyId: string, commentId: string) => void;
  onThreadSiblingPostBodyRender?: (postId: string) => void;
  onHashtagTextRender?: (content: string) => void;
  onHashtagTextParse?: (content: string) => void;
  onPostPollCardRender?: (postId: string) => void;
  onPostImagesGridRender?: () => void;
  onRelatedPostsListRender?: () => void;
  onMessagesViewRender?: () => void;
  onMessageComposerRender?: () => void;
  onPostComposerRender?: () => void;
  onDmSidebarSearchRender?: () => void;
  onDmThreadSearchRender?: () => void;
  onConversationListRender?: () => void;
  onConversationItemRender?: (peerId: string) => void;
  onMessageListRender?: () => void;
  onMessageItemRender?: (messageId: string) => void;
}

declare global {
  interface Window {
    __ATD_PERF_HOOK__?: AtdPerfHook;
  }
}

export function getPerfHook(): AtdPerfHook | undefined {
  return (globalThis as { __ATD_PERF_HOOK__?: AtdPerfHook }).__ATD_PERF_HOOK__;
}
