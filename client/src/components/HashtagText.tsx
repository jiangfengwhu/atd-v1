import * as React from 'react';
import { OfficialBadge } from '@/components/OfficialBadge';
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

const LazyUserHoverCard = React.lazy(() =>
  import('@/components/UserHoverCard').then((m) => ({
    default: m.UserHoverCard,
  })),
);

const FOCUS_LAZY_ACTIVATE_DELAY_MS = 120;

function isFinePointerDevice(): boolean {
  if (
    typeof window === 'undefined' ||
    typeof window.matchMedia !== 'function'
  ) {
    return true;
  }
  return window.matchMedia('(hover: hover) and (pointer: fine)').matches;
}

interface MentionHoverWrapperProps {
  mention: PostMentionItem;
  onSelectMention?: (mention: PostMentionItem, e: React.MouseEvent) => void;
  children: React.ReactNode;
}

function MentionHoverWrapper({
  mention,
  onSelectMention,
  children,
}: MentionHoverWrapperProps) {
  const [activated, setActivated] = React.useState(false);
  const triggerRef = React.useRef<HTMLSpanElement | null>(null);
  const activatingRef = React.useRef(false);
  const pendingTriggerRef = React.useRef<'hover' | 'focus' | null>(null);
  const focusTimerRef = React.useRef<number | null>(null);
  const lastPointerDownAtRef = React.useRef<number>(0);

  const clearFocusTimer = React.useCallback(() => {
    if (focusTimerRef.current !== null) {
      window.clearTimeout(focusTimerRef.current);
      focusTimerRef.current = null;
    }
  }, []);

  React.useEffect(() => {
    const el = triggerRef.current;
    if (!el) return;

    const handlePointerEnter = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || !isFinePointerDevice()) return;
      clearFocusTimer();
      activatingRef.current = true;
      pendingTriggerRef.current = 'hover';
      setActivated(true);
    };

    const handlePointerLeave = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      if (pendingTriggerRef.current === 'hover') {
        pendingTriggerRef.current = null;
      }
    };

    const handlePointerDown = () => {
      lastPointerDownAtRef.current = Date.now();
      clearFocusTimer();
      pendingTriggerRef.current = null;
    };

    const handleFocusIn = () => {
      if (!isFinePointerDevice()) return;
      if (Date.now() - lastPointerDownAtRef.current < 300) return;
      clearFocusTimer();
      focusTimerRef.current = window.setTimeout(() => {
        focusTimerRef.current = null;
        activatingRef.current = true;
        pendingTriggerRef.current = 'focus';
        setActivated(true);
      }, FOCUS_LAZY_ACTIVATE_DELAY_MS);
    };

    const handleFocusOut = (e: FocusEvent) => {
      clearFocusTimer();
      if (activatingRef.current && !e.relatedTarget) {
        return;
      }
      if (pendingTriggerRef.current === 'focus') {
        pendingTriggerRef.current = null;
      }
    };

    el.addEventListener('pointerenter', handlePointerEnter);
    el.addEventListener('pointerleave', handlePointerLeave);
    el.addEventListener('pointerdown', handlePointerDown);
    el.addEventListener('focusin', handleFocusIn);
    el.addEventListener('focusout', handleFocusOut);
    return () => {
      clearFocusTimer();
      el.removeEventListener('pointerenter', handlePointerEnter);
      el.removeEventListener('pointerleave', handlePointerLeave);
      el.removeEventListener('pointerdown', handlePointerDown);
      el.removeEventListener('focusin', handleFocusIn);
      el.removeEventListener('focusout', handleFocusOut);
    };
  }, [clearFocusTimer]);

  const idleSpan = (
    <span ref={triggerRef} className="inline-flex items-center align-middle">
      {children}
    </span>
  );

  if (!activated) {
    return idleSpan;
  }

  return (
    <React.Suspense fallback={idleSpan}>
      <LazyUserHoverCard
        userId={mention.userId}
        initialUser={{
          nickname: mention.nickname,
          isOfficial: mention.isOfficial,
          officialBadge: mention.officialBadge,
        }}
        initialOpenTriggerRef={pendingTriggerRef}
        onOpenProfile={(uid) => {
          if (onSelectMention) {
            onSelectMention(mention, {
              stopPropagation: () => {},
            } as React.MouseEvent);
          } else if (uid) {
            window.history.pushState(null, '', buildUserHref(uid));
          }
        }}
      >
        {children}
      </LazyUserHoverCard>
    </React.Suspense>
  );
}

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
  getPerfHook()?.onHashtagTextRender?.(content);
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
              rel="ugc nofollow noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="relative z-[1] inline break-all font-medium text-accent-text underline decoration-accent/40 underline-offset-2 hover:underline hover:decoration-accent"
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
              className="relative z-[1] inline rounded-sm font-medium text-accent-text hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              {node.raw}
            </a>
          );
        }

        if (node.type === 'mention') {
          return (
            <MentionHoverWrapper
              key={node.key}
              mention={node.mention}
              onSelectMention={onSelectMention}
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
                    ? 'relative z-[1] inline-flex items-center justify-center gap-1 rounded-sm align-middle font-semibold text-mention-fg transition-colors hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-accent'
                    : 'relative z-[1] inline-flex items-center justify-center rounded-sm align-middle font-semibold text-accent-text transition-colors hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-accent'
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
            </MentionHoverWrapper>
          );
        }

        return <React.Fragment key={node.key}>{node.value}</React.Fragment>;
      })}
    </>
  );
});
