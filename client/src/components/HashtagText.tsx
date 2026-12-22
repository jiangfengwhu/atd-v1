import * as React from 'react';
import { OfficialBadge } from '@/components/OfficialBadge';
import { UserHoverCard } from '@/components/UserHoverCard';
import type { PostMentionItem } from '@/lib/api';
import { splitContentByHashtags } from '@/lib/hashtags';
import { splitContentByMentions } from '@/lib/mentions';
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

export function HashtagText({
  content,
  mentions,
  onSelectTag,
  onSelectMention,
}: HashtagTextProps) {
  const keyedParts = React.useMemo(() => {
    let offset = 0;
    return splitTextByUrls(content).map((part) => {
      const start = offset;
      offset += part.value.length;
      return { part, key: `${part.type}-${start}-${part.value}` };
    });
  }, [content]);

  return (
    <>
      {keyedParts.map(({ part, key: partKey }) => {
        if (part.type === 'url') {
          return (
            <a
              key={partKey}
              href={part.value}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="relative z-[1] inline break-all font-medium text-blue-600 underline decoration-blue-300 underline-offset-2 hover:text-blue-700 hover:decoration-blue-500 dark:text-blue-400 dark:decoration-blue-500/50 dark:hover:text-blue-300 dark:hover:decoration-blue-400"
            >
              {part.value}
            </a>
          );
        }

        let segOffset = 0;
        const segments = splitContentByHashtags(part.value).map((seg) => {
          const start = segOffset;
          segOffset += seg.raw.length;
          return { seg, key: `${partKey}-${seg.type}-${start}-${seg.raw}` };
        });

        return (
          <React.Fragment key={partKey}>
            {segments.map(({ seg, key: segKey }) => {
              if (seg.type === 'tag') {
                return (
                  <a
                    key={segKey}
                    href={buildTopicHref(seg.value)}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!onSelectTag) return;
                      handleClientNavigation(e, () =>
                        onSelectTag(seg.value, e),
                      );
                    }}
                    className="relative z-[1] inline font-medium text-blue-600 hover:text-blue-700 hover:underline focus:outline-none dark:text-blue-400 dark:hover:text-blue-300"
                  >
                    {seg.raw}
                  </a>
                );
              }

              let mOffset = 0;
              const mentionSegments = splitContentByMentions(
                seg.value,
                mentions,
              ).map((mSeg) => {
                const start = mOffset;
                const text = mSeg.type === 'mention' ? mSeg.raw : mSeg.value;
                mOffset += text.length;
                const key =
                  mSeg.type === 'mention'
                    ? `${segKey}-mention-${mSeg.mention.userId}-${start}`
                    : `${segKey}-plain-${start}-${mSeg.value}`;
                return { mSeg, key };
              });

              return (
                <React.Fragment key={segKey}>
                  {mentionSegments.map(({ mSeg, key: mKey }) =>
                    mSeg.type === 'mention' ? (
                      <UserHoverCard
                        key={mKey}
                        userId={mSeg.mention.userId}
                        initialUser={{
                          nickname: mSeg.mention.nickname,
                          isOfficial: mSeg.mention.isOfficial,
                          officialBadge: mSeg.mention.officialBadge,
                        }}
                        onOpenProfile={(uid) => {
                          if (onSelectMention) {
                            onSelectMention(mSeg.mention, {
                              stopPropagation: () => {},
                            } as React.MouseEvent);
                          } else if (uid) {
                            window.history.pushState(
                              null,
                              '',
                              buildUserHref(uid),
                            );
                          }
                        }}
                      >
                        <a
                          href={buildUserHref(mSeg.mention.userId)}
                          data-testid={
                            mSeg.mention.isOfficial
                              ? 'mention-tag-official'
                              : 'mention-tag'
                          }
                          data-mention-user-id={mSeg.mention.userId}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (!onSelectMention || isModifiedClick(e)) return;
                            e.preventDefault();
                            onSelectMention(mSeg.mention, e);
                          }}
                          className={
                            mSeg.mention.isOfficial
                              ? 'relative z-[1] inline-flex items-center justify-center gap-1 align-middle font-semibold text-indigo-600 transition-colors hover:text-indigo-700 hover:underline focus:outline-none dark:text-indigo-400 dark:hover:text-indigo-300'
                              : 'relative z-[1] inline-flex items-center justify-center align-middle font-semibold text-blue-600 transition-colors hover:text-blue-700 hover:underline focus:outline-none dark:text-sky-400 dark:hover:text-sky-300'
                          }
                        >
                          <span>{mSeg.raw}</span>
                          {mSeg.mention.isOfficial && (
                            <OfficialBadge
                              label={mSeg.mention.officialBadge || '官方'}
                              size="sm"
                            />
                          )}
                        </a>
                      </UserHoverCard>
                    ) : (
                      <React.Fragment key={mKey}>{mSeg.value}</React.Fragment>
                    ),
                  )}
                </React.Fragment>
              );
            })}
          </React.Fragment>
        );
      })}
    </>
  );
}
