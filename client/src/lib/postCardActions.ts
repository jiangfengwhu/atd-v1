import type { PostItem } from '@/lib/api';

export interface PostCardAuthorAndSafetyCallbacks {
  onAddAuthorToList?: (author: PostItem['author']) => void;
  onToggleMuteThread?: (post: PostItem) => void;
  onHidePost?: (post: PostItem) => Promise<void> | void;
  onUnhidePost?: (post: PostItem) => Promise<void> | void;
  onMuteAuthor?: (author: PostItem['author']) => void;
  onBlockAuthor?: (author: PostItem['author']) => void;
  onReportPost?: (post: PostItem) => void;
  onEditPost?: (post: PostItem) => void;
  onDeleteAndRedraftPost?: (post: PostItem) => void;
  onDeletePost?: (post: PostItem) => void;
  onTogglePin?: (post: PostItem) => void;
  onViewHistory?: (post: PostItem) => void;
}

export function buildPostCardAuthorAndSafetyProps(
  callbacks: PostCardAuthorAndSafetyCallbacks,
): PostCardAuthorAndSafetyCallbacks {
  const props: PostCardAuthorAndSafetyCallbacks = {};
  if (callbacks.onAddAuthorToList) {
    props.onAddAuthorToList = callbacks.onAddAuthorToList;
  }
  if (callbacks.onToggleMuteThread) {
    props.onToggleMuteThread = callbacks.onToggleMuteThread;
  }
  if (callbacks.onHidePost) {
    props.onHidePost = callbacks.onHidePost;
  }
  if (callbacks.onUnhidePost) {
    props.onUnhidePost = callbacks.onUnhidePost;
  }
  if (callbacks.onMuteAuthor) {
    props.onMuteAuthor = callbacks.onMuteAuthor;
  }
  if (callbacks.onBlockAuthor) {
    props.onBlockAuthor = callbacks.onBlockAuthor;
  }
  if (callbacks.onReportPost) {
    props.onReportPost = callbacks.onReportPost;
  }
  if (callbacks.onEditPost) {
    props.onEditPost = callbacks.onEditPost;
  }
  if (callbacks.onDeleteAndRedraftPost) {
    props.onDeleteAndRedraftPost = callbacks.onDeleteAndRedraftPost;
  }
  if (callbacks.onDeletePost) {
    props.onDeletePost = callbacks.onDeletePost;
  }
  if (callbacks.onTogglePin) {
    props.onTogglePin = callbacks.onTogglePin;
  }
  if (callbacks.onViewHistory) {
    props.onViewHistory = callbacks.onViewHistory;
  }
  return props;
}
