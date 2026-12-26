import * as React from 'react';
import { HashtagPopover } from '@/components/HashtagPopover';
import { LazyMenuBoundary } from '@/components/LazyBoundaries';
import { MentionPopover } from '@/components/MentionPopover';
import { OfficialBadge } from '@/components/OfficialBadge';
import {
  type ComboboxAriaProps,
  useDualAutocompleteTriggers,
} from '@/hooks/useDualAutocompleteTriggers';
import type { MentionCandidateItem } from '@/lib/apiTypes';
import { searchMentionCandidates } from '@/lib/userApi';
import { cn } from '@/lib/utils';

const loadUserHoverCard = () => import('@/components/UserHoverCard');

const LazyUserHoverCard = React.lazy(() =>
  loadUserHoverCard().then((m) => ({
    default: m.UserHoverCard,
  })),
);

function LazyComposerUserHoverCard({
  userId,
  initialUser,
  children,
}: {
  userId: string;
  initialUser: MentionCandidateItem;
  children: React.ReactNode;
}) {
  const [activated, setActivated] = React.useState(false);
  const triggerRef = React.useRef<HTMLSpanElement | null>(null);
  const pendingTriggerRef = React.useRef<'hover' | 'focus' | null>(null);

  React.useEffect(() => {
    const el = triggerRef.current;
    if (!el || activated) return;

    const handlePointerEnter = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      pendingTriggerRef.current = 'hover';
      setActivated(true);
    };

    const handleFocusIn = () => {
      pendingTriggerRef.current = 'focus';
      setActivated(true);
    };

    el.addEventListener('pointerenter', handlePointerEnter);
    el.addEventListener('focusin', handleFocusIn);
    return () => {
      el.removeEventListener('pointerenter', handlePointerEnter);
      el.removeEventListener('focusin', handleFocusIn);
    };
  }, [activated]);

  const idleSpan = (
    <span ref={triggerRef} className="inline-flex items-center align-middle">
      {children}
    </span>
  );

  if (!activated) {
    return idleSpan;
  }

  return (
    <LazyMenuBoundary
      fallback={idleSpan}
      onError={() => {
        setActivated(false);
        pendingTriggerRef.current = null;
      }}
    >
      <React.Suspense fallback={idleSpan}>
        <LazyUserHoverCard
          userId={userId}
          initialUser={initialUser}
          initialOpenTriggerRef={pendingTriggerRef}
        >
          {children}
        </LazyUserHoverCard>
      </React.Suspense>
    </LazyMenuBoundary>
  );
}

export function ComposerMentionPreview({
  resolvedMentionsInEditor,
  hasOfficialMentionInEditor,
}: {
  resolvedMentionsInEditor: MentionCandidateItem[];
  hasOfficialMentionInEditor: boolean;
}) {
  if (resolvedMentionsInEditor.length === 0) return null;
  return (
    <div
      data-testid="composer-mention-preview"
      className="flex flex-wrap items-center gap-1.5"
    >
      <span className="text-[11px] font-medium text-ink-muted">提及预览：</span>
      {resolvedMentionsInEditor.map((item) => (
        <LazyComposerUserHoverCard
          key={item.id}
          userId={item.id}
          initialUser={item}
        >
          <button
            type="button"
            data-testid="composer-mention-chip"
            data-mention-user-id={item.id}
            className={cn(
              'inline-flex cursor-pointer items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold transition',
              item.isOfficial
                ? 'border-mention-border bg-mention-bg text-mention-fg hover:opacity-90'
                : 'border-info-border bg-info-bg text-info-fg hover:opacity-90',
            )}
          >
            <span>@{item.nickname}</span>
            {item.isOfficial && <OfficialBadge label={item.officialBadge} />}
          </button>
        </LazyComposerUserHoverCard>
      ))}
      {hasOfficialMentionInEditor && (
        <span
          data-testid="composer-feedback-hint"
          className="inline-flex items-center rounded-full border border-success-border bg-success-bg px-2 py-0.5 text-[11px] font-semibold text-success-fg"
        >
          发布后将自动创建反馈工单
        </span>
      )}
    </div>
  );
}

export interface ComposerAutocompleteBridge {
  syncTriggers: (nextValue: string, caretPos: number | null) => void;
  handleKeyDown: (e: React.KeyboardEvent<HTMLTextAreaElement>) => void;
  handleKeyUp: (e: React.KeyboardEvent<HTMLTextAreaElement>) => void;
  handleClick: (e: React.MouseEvent<HTMLTextAreaElement>) => void;
  handleBlur: () => void;
  handleCompositionStart: () => void;
  handleCompositionEnd: (
    e: React.CompositionEvent<HTMLTextAreaElement>,
  ) => void;
  resetMentionState: () => void;
  resetHashtagState: () => void;
}

export interface ComposerAutocompleteControllerProps {
  value: string;
  onChange: (nextValue: string) => void;
  textareaRef: React.MutableRefObject<HTMLTextAreaElement | null>;
  maxLength?: number;
  hashtagDisabled?: boolean;
  idPrefix: string;
  onMentionInserted: (candidate: MentionCandidateItem) => void;
  onSubmitShortcut: () => void;
  bridgeRef: React.MutableRefObject<ComposerAutocompleteBridge | null>;
  onComboboxAriaPropsChange: (props: ComboboxAriaProps) => void;
  mentionTokensInContent: string[];
  resolvedMentionLookup: Map<string, MentionCandidateItem>;
  checkedMentionTokensRef: React.MutableRefObject<Set<string>>;
  onResolvedMentions: (
    found: Array<{ lower: string; candidate: MentionCandidateItem }>,
  ) => void;
}

export function ComposerAutocompleteController({
  value,
  onChange,
  textareaRef,
  maxLength = 5000,
  hashtagDisabled = false,
  idPrefix,
  onMentionInserted,
  onSubmitShortcut,
  bridgeRef,
  onComboboxAriaPropsChange,
  mentionTokensInContent,
  resolvedMentionLookup,
  checkedMentionTokensRef,
  onResolvedMentions,
}: ComposerAutocompleteControllerProps) {
  const {
    syncTriggers,
    comboboxAriaProps,
    handleKeyDown,
    handleKeyUp,
    handleClick,
    handleBlur,
    handleCompositionStart,
    handleCompositionEnd,
    resetMentionState,
    resetHashtagState,
    mentionPopoverProps,
    hashtagPopoverProps,
  } = useDualAutocompleteTriggers({
    value,
    onChange,
    textareaRef,
    maxLength,
    hashtagDisabled,
    idPrefix,
    onMentionInserted,
    onSubmitShortcut,
  });

  bridgeRef.current = {
    syncTriggers,
    handleKeyDown,
    handleKeyUp,
    handleClick,
    handleBlur,
    handleCompositionStart,
    handleCompositionEnd,
    resetMentionState,
    resetHashtagState,
  };

  React.useEffect(() => {
    return () => {
      bridgeRef.current = null;
    };
  }, [bridgeRef]);

  // Sync triggers immediately on initial lazy mount if textarea is focused
  const didInitialSyncRef = React.useRef(false);
  React.useEffect(() => {
    if (didInitialSyncRef.current) return;
    didInitialSyncRef.current = true;
    const el = textareaRef.current;
    if (el && document.activeElement === el) {
      syncTriggers(el.value, el.selectionStart);
    }
  }, [syncTriggers, textareaRef]);

  const ariaExpanded = comboboxAriaProps['aria-expanded'];
  const ariaControls = comboboxAriaProps['aria-controls'];
  const ariaActivedescendant = comboboxAriaProps['aria-activedescendant'];

  React.useEffect(() => {
    onComboboxAriaPropsChange({
      role: 'combobox',
      'aria-expanded': ariaExpanded,
      'aria-controls': ariaControls,
      'aria-autocomplete': 'list',
      'aria-activedescendant': ariaActivedescendant,
    });
  }, [
    ariaExpanded,
    ariaControls,
    ariaActivedescendant,
    onComboboxAriaPropsChange,
  ]);

  // Resolve @mention tokens in content via fine-grained userApi
  React.useEffect(() => {
    const missing = mentionTokensInContent.filter((tok) => {
      const lower = tok.toLowerCase();
      return (
        !resolvedMentionLookup.has(lower) &&
        !checkedMentionTokensRef.current.has(lower)
      );
    });
    if (missing.length === 0) return;

    let cancelled = false;
    const timer = window.setTimeout(() => {
      Promise.all(
        missing.map(async (tok) => {
          const lower = tok.toLowerCase();
          checkedMentionTokensRef.current.add(lower);
          try {
            const res = await searchMentionCandidates(tok, 8);
            const exact =
              res.users.find(
                (u) =>
                  u.nickname.toLowerCase() === lower ||
                  (u.handle && u.handle.toLowerCase() === lower),
              ) ?? null;
            return { lower, candidate: exact };
          } catch {
            return { lower, candidate: null };
          }
        }),
      ).then((results) => {
        if (cancelled) return;
        const found = results.filter(
          (r): r is { lower: string; candidate: MentionCandidateItem } =>
            Boolean(r.candidate),
        );
        if (found.length === 0) return;
        onResolvedMentions(found);
      });
    }, 100);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    mentionTokensInContent,
    resolvedMentionLookup,
    checkedMentionTokensRef,
    onResolvedMentions,
  ]);

  return (
    <>
      <MentionPopover
        {...mentionPopoverProps}
        className="right-0 max-w-none"
        emptyText="未找到匹配用户，可直接发布保留文本"
      />

      <HashtagPopover {...hashtagPopoverProps} className="right-0 max-w-none" />
    </>
  );
}
