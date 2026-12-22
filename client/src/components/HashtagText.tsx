import * as React from 'react';
import { OfficialBadge } from '@/components/OfficialBadge';
import { UserHoverCard } from '@/components/UserHoverCard';
import type { PostMentionItem } from '@/lib/api';
import { splitContentByHashtags } from '@/lib/hashtags';
import { buildMentionLookup, splitContentByMentions } from '@/lib/mentions';
import { getPerfHook } from '@/lib/perfHook';
import {
  buildTopicHref,
  buildUserHref,
  handleClientNavigation,
  isModifiedClick,
} from '@/lib/routes';
import { splitTextByUrls } from '@/lib/urlParser';

interface HashtagTextProps {
  content: string;
  mentions?: PostMentionItem[];
  onSelectTag?: (tag: string, e: React.MouseEvent) => void;
  onSelectMention?: (mention: PostMentionItem, e: React.MouseEvent) => void;
}

type ParsedTextNode =
  | { type: 'url'; key: string; value: string }
  | { type: 'tag'; key: string; value: string; raw: string }
  | { type: 'mention'; key: string; raw: string; mention: PostMentionItem }
  | { type: 'plain'; key: string; value: string };

export const HashtagText = React.memo(function HashtagText({
  content,
  mentions,
  onSelectTag,
  onSelectMention,
}: HashtagTextProps) {
  const parsedNodes = React.useMemo<ParsedTextNode[]>(() => {
    getPerfHook()?.onHashtagTextParse?.(content);
    const mentionLookup = buildMentionLookup(mentions);
    const nodes: ParsedTextNode[] = [];
    let partOffset = 0;

    for (const part of splitTextByUrls(content)) {
      const partStart = partOffset;
      partOffset += part.value.length;
      const partKey = `${part.type}-${partStart}-${part.value}`;

      if (part.type === 'url') {
        nodes.push({ type: 'url', key: partKey, value: part.value });
        continue;
      }

      let segOffset = 0;
      for (const seg of splitContentByHashtags(part.value)) {
        const segStart = segOffset;
        segOffset += seg.raw.length;
        const segKey = `${partKey}-${seg.type}-${segStart}-${seg.raw}`;

        if (seg.type === 'tag') {
          nodes.push({
            type: 'tag',
            key: segKey,
            value: seg.value,
            raw: seg.raw,
          });
          continue;
        }

        let mOffset = 0;
        for (const mSeg of splitContentByMentions(seg.value, mentionLookup)) {
          const mStart = mOffset;
          const text = mSeg.type === 'mention' ? mSeg.raw : mSeg.value;
          mOffset += text.length;

          if (mSeg.type === 'mention') {
            nodes.push({
              type: 'mention',
              key: `${segKey}-mention-${mSeg.mention.userId}-${mStart}`,
              raw: mSeg.raw,
              mention: mSeg.mention,
            });
          } else {
            nodes.push({
              type: 'plain',
              key: `${segKey}-plain-${mStart}-${mSeg.value}`,
              value: mSeg.value,
            });
          }
        }
      }
    }

    return nodes;
  }, [content, mentions]);

  return (
    <>
      {parsedNodes.map((node) => {
        if (node.type === 'url') {
          return (
            <a
              key={node.key}
              href={node.value}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="relative z-[1] inline break-all font-medium text-blue-600 underline decoration-blue-300 underline-offset-2 hover:text-blue-700 hover:decoration-blue-500 dark:text-blue-400 dark:decoration-blue-500/50 dark:hover:text-blue-300 dark:hover:decoration-blue-400"
            >
              {node.value}
            </a>
          );
        }

        if (node.type === 'tag') {
          return (
            <a
              key={node.key}
              href={buildTopicHref(node.value)}
              onClick={(e) => {
                e.stopPropagation();
                if (!onSelectTag) return;
                handleClientNavigation(e, () => onSelectTag(node.value, e));
              }}
              className="relative z-[1] inline font-medium text-blue-600 hover:text-blue-700 hover:underline focus:outline-none dark:text-blue-400 dark:hover:text-blue-300"
            >
              {node.raw}
            </a>
          );
        }

        if (node.type === 'mention') {
          return (
            <UserHoverCard
              key={node.key}
              userId={node.mention.userId}
              initialUser={{
                nickname: node.mention.nickname,
                isOfficial: node.mention.isOfficial,
                officialBadge: node.mention.officialBadge,
              }}
              onOpenProfile={(uid) => {
                if (onSelectMention) {
                  onSelectMention(node.mention, {
                    stopPropagation: () => {},
                  } as React.MouseEvent);
                } else if (uid) {
                  window.history.pushState(null, '', buildUserHref(uid));
                }
              }}
            >
              <a
                href={buildUserHref(node.mention.userId)}
                data-testid={
                  node.mention.isOfficial
                    ? 'mention-tag-official'
                    : 'mention-tag'
                }
                data-mention-user-id={node.mention.userId}
                onClick={(e) => {
                  e.stopPropagation();
                  if (!onSelectMention || isModifiedClick(e)) return;
                  e.preventDefault();
                  onSelectMention(node.mention, e);
                }}
                className={
                  node.mention.isOfficial
                    ? 'relative z-[1] inline-flex items-center justify-center gap-1 align-middle font-semibold text-indigo-600 transition-colors hover:text-indigo-700 hover:underline focus:outline-none dark:text-indigo-400 dark:hover:text-indigo-300'
                    : 'relative z-[1] inline-flex items-center justify-center align-middle font-semibold text-blue-600 transition-colors hover:text-blue-700 hover:underline focus:outline-none dark:text-sky-400 dark:hover:text-sky-300'
                }
              >
                <span>{node.raw}</span>
                {node.mention.isOfficial && (
                  <OfficialBadge
                    label={node.mention.officialBadge || '官方'}
                    size="sm"
                  />
                )}
              </a>
            </UserHoverCard>
          );
        }

        return <React.Fragment key={node.key}>{node.value}</React.Fragment>;
      })}
    </>
  );
});
