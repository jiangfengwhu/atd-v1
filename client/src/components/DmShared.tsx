import * as React from 'react';
import type { ConversationItem } from '@/lib/api';
import { splitTextByKeywords } from '@/lib/dm-state';
import { cn } from '@/lib/utils';

export const EMPTY_HIGHLIGHT_TERMS: readonly string[] = Object.freeze([]);

export function formatConversationPreview(
  lastMessage: ConversationItem['lastMessage'],
  currentUserId: string,
): string {
  if (lastMessage.recalledAt) {
    return lastMessage.senderId === currentUserId
      ? '你撤回了一条消息'
      : '对方撤回了一条消息';
  }
  if (lastMessage.sharedPostId) {
    const trimmed = lastMessage.content.trim();
    return trimmed ? `[分享了动态] ${trimmed}` : '[分享了动态]';
  }
  if ((lastMessage.imagesCount ?? 0) > 0) {
    const trimmed = lastMessage.content.trim();
    return trimmed ? `[图片] ${trimmed}` : '[图片]';
  }
  return lastMessage.content;
}

export const HighlightedText = React.memo(function HighlightedText({
  text,
  terms,
  markClassName,
}: {
  text: string;
  terms: readonly string[];
  markClassName?: string;
}) {
  if (!terms.length || !text) {
    return <>{text}</>;
  }
  const segments = splitTextByKeywords(text, terms);
  return (
    <>
      {segments.map((seg) =>
        seg.matched ? (
          <mark
            key={seg.start}
            className={cn(
              'rounded bg-warning-bg px-0.5 font-semibold text-ink-primary',
              markClassName,
            )}
          >
            {seg.text}
          </mark>
        ) : (
          <React.Fragment key={seg.start}>{seg.text}</React.Fragment>
        ),
      )}
    </>
  );
});
