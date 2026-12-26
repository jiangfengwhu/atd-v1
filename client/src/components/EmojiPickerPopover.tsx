import { Smile } from 'lucide-react';
import * as React from 'react';
import { insertTextAtRange } from '@/lib/textInsertion';
import { cn } from '@/lib/utils';

const RECENT_EMOJIS_STORAGE_KEY = 'atd_composer_recent_emojis_v1';
const MAX_RECENT_EMOJIS = 16;
const GRID_COLUMNS = 8;

export interface EmojiCategory {
  id: 'frequent' | 'smileys' | 'gestures' | 'symbols' | 'nature';
  label: string;
  icon: string;
  emojis: readonly string[];
}

const DEFAULT_FREQUENT_EMOJIS: readonly string[] = [
  '😀',
  '😂',
  '🥰',
  '😎',
  '🤔',
  '😭',
  '👍',
  '👏',
  '🙏',
  '🔥',
  '✨',
  '🎉',
  '❤️',
  '💯',
  '🚀',
  '💡',
];

export const EMOJI_CATEGORIES: readonly EmojiCategory[] = [
  {
    id: 'frequent',
    label: '常用',
    icon: '⭐',
    emojis: DEFAULT_FREQUENT_EMOJIS,
  },
  {
    id: 'smileys',
    label: '表情',
    icon: '😀',
    emojis: [
      '😀',
      '😃',
      '😄',
      '😁',
      '😆',
      '😅',
      '😂',
      '🤣',
      '😊',
      '😇',
      '🙂',
      '😉',
      '😌',
      '😍',
      '🥰',
      '😘',
      '😋',
      '😛',
      '😜',
      '🤪',
      '🧐',
      '🤓',
      '😎',
      '🤩',
      '🥳',
      '😏',
      '😒',
      '😔',
      '😕',
      '🥺',
      '😢',
      '😭',
      '😤',
      '😠',
      '🤯',
      '😳',
      '😱',
      '🤔',
      '🤭',
      '😴',
    ],
  },
  {
    id: 'gestures',
    label: '手势',
    icon: '👍',
    emojis: [
      '👍',
      '👎',
      '👏',
      '🙌',
      '🤝',
      '🙏',
      '✌️',
      '🤞',
      '🤟',
      '👌',
      '👈',
      '👉',
      '👆',
      '👇',
      '☝️',
      '✋',
      '👋',
      '🤙',
      '💪',
      '✍️',
      '🫶',
      '🫡',
      '🫶',
      '👀',
    ].filter((item, idx, arr) => arr.indexOf(item) === idx),
  },
  {
    id: 'symbols',
    label: '符号',
    icon: '✨',
    emojis: [
      '❤️',
      '🧡',
      '💛',
      '💚',
      '💙',
      '💜',
      '🤍',
      '💔',
      '✨',
      '🔥',
      '💯',
      '🎉',
      '🎊',
      '⚡',
      '✅',
      '❌',
      '⚠️',
      '💬',
      '💭',
      '📌',
      '🔔',
      '🎵',
      '🎶',
      '🏆',
    ],
  },
  {
    id: 'nature',
    label: '自然与物品',
    icon: '🌿',
    emojis: [
      '🌸',
      '🌻',
      '🌹',
      '🍀',
      '🌿',
      '🌵',
      '🍁',
      '☀️',
      '⛅',
      '🌈',
      '❄️',
      '🌙',
      '⭐',
      '🌊',
      '🐶',
      '🐱',
      '🐼',
      '🦊',
      '☕',
      '🧋',
      '🍰',
      '🍕',
      '🍜',
      '🚀',
      '💻',
      '📱',
      '📷',
      '🎧',
      '📚',
      '📝',
      '💡',
      '🎯',
    ],
  },
];

function loadRecentEmojis(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(RECENT_EMOJIS_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is string => typeof item === 'string' && item.length > 0,
      )
      .slice(0, MAX_RECENT_EMOJIS);
  } catch {
    return [];
  }
}

function saveRecentEmoji(emoji: string, current: readonly string[]): string[] {
  const next = [emoji, ...current.filter((item) => item !== emoji)].slice(
    0,
    MAX_RECENT_EMOJIS,
  );
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(
        RECENT_EMOJIS_STORAGE_KEY,
        JSON.stringify(next),
      );
    } catch {
      // Ignore storage quota or private mode errors
    }
  }
  return next;
}

export interface EmojiPickerPopoverProps {
  value: string;
  onChange: (nextValue: string) => void;
  textareaRef: React.MutableRefObject<HTMLTextAreaElement | null>;
  maxLength?: number;
  disabled?: boolean;
  variant?: 'toolbar' | 'compact';
  buttonLabel?: string;
  testIdPrefix?: string;
  align?: 'left' | 'right';
  className?: string;
  buttonClassName?: string;
  onEmojiInserted?: (emoji: string) => void;
  defaultOpen?: boolean;
  initialSelection?: { start: number; end: number } | null;
}

export function EmojiPickerPopover({
  value,
  onChange,
  textareaRef,
  maxLength = 1000,
  disabled = false,
  variant = 'toolbar',
  buttonLabel = '表情',
  testIdPrefix = 'composer-emoji',
  align = 'left',
  className,
  buttonClassName,
  onEmojiInserted,
  defaultOpen = false,
  initialSelection = null,
}: EmojiPickerPopoverProps) {
  const [open, setOpen] = React.useState(defaultOpen);
  const [activeCategoryId, setActiveCategoryId] =
    React.useState<EmojiCategory['id']>('frequent');
  const [recentEmojis, setRecentEmojis] = React.useState<string[]>(() =>
    loadRecentEmojis(),
  );
  const [activeEmojiIndex, setActiveEmojiIndex] = React.useState(0);
  const [placement, setPlacement] = React.useState<'top' | 'bottom'>('bottom');
  const [horizontalShift, setHorizontalShift] = React.useState(0);

  const baseId = React.useId();
  const panelId = `${baseId}-tabpanel`;
  const getTabId = React.useCallback(
    (categoryId: EmojiCategory['id']) => `${baseId}-tab-${categoryId}`,
    [baseId],
  );

  const triggerRef = React.useRef<HTMLButtonElement | null>(null);
  const popoverRef = React.useRef<HTMLDivElement | null>(null);
  const tabButtonRefs = React.useRef<Array<HTMLButtonElement | null>>([]);
  const emojiButtonRefs = React.useRef<Array<HTMLButtonElement | null>>([]);
  const savedSelectionRef = React.useRef<{ start: number; end: number } | null>(
    initialSelection,
  );
  const capturedOnMouseDownRef = React.useRef(false);
  const wasOpenRef = React.useRef(false);
  const pendingCaretRef = React.useRef<number | null>(null);

  const activeCategoryEmojis = React.useMemo(() => {
    if (activeCategoryId === 'frequent') {
      const merged: string[] = [];
      const seen = new Set<string>();
      for (const item of [...recentEmojis, ...DEFAULT_FREQUENT_EMOJIS]) {
        if (!seen.has(item)) {
          seen.add(item);
          merged.push(item);
        }
      }
      return merged.slice(0, 24);
    }
    const found = EMOJI_CATEGORIES.find((cat) => cat.id === activeCategoryId);
    return found ? [...found.emojis] : [...DEFAULT_FREQUENT_EMOJIS];
  }, [activeCategoryId, recentEmojis]);

  React.useLayoutEffect(() => {
    void value;
    if (pendingCaretRef.current !== null && textareaRef.current) {
      const pos = pendingCaretRef.current;
      pendingCaretRef.current = null;
      textareaRef.current.focus();
      textareaRef.current.setSelectionRange(pos, pos);
    }
  }, [value, textareaRef]);

  const updatePosition = React.useCallback(() => {
    const triggerEl = triggerRef.current;
    if (!triggerEl) return;
    const rect = triggerEl.getBoundingClientRect();
    const estimatedHeight = Math.max(
      popoverRef.current?.offsetHeight ?? 0,
      260,
    );
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    const nextPlacement: 'top' | 'bottom' =
      spaceBelow < estimatedHeight + 12 && spaceAbove > spaceBelow
        ? 'top'
        : 'bottom';
    setPlacement((prev) => (prev === nextPlacement ? prev : nextPlacement));

    const popoverWidth = popoverRef.current?.offsetWidth ?? 316;
    const viewportPadding = 12;
    let nextShift = 0;
    if (align === 'right') {
      const projectedLeft = rect.right - popoverWidth;
      if (projectedLeft < viewportPadding) {
        nextShift = Math.ceil(viewportPadding - projectedLeft);
      }
    } else {
      const overflowRight =
        rect.left + popoverWidth - (window.innerWidth - viewportPadding);
      nextShift = overflowRight > 0 ? -Math.ceil(overflowRight) : 0;
      if (rect.left + nextShift < viewportPadding) {
        nextShift = Math.ceil(viewportPadding - rect.left);
      }
    }
    setHorizontalShift((prev) => (prev === nextShift ? prev : nextShift));
  }, [align]);

  React.useLayoutEffect(() => {
    if (!open) return;
    void activeCategoryId;
    updatePosition();
  }, [open, activeCategoryId, updatePosition]);

  const clearSavedSelection = React.useCallback(() => {
    savedSelectionRef.current = null;
    capturedOnMouseDownRef.current = false;
  }, []);

  const closeAndFocusTrigger = React.useCallback(() => {
    clearSavedSelection();
    setOpen(false);
    window.requestAnimationFrame(() => {
      triggerRef.current?.focus();
    });
  }, [clearSavedSelection]);

  React.useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        closeAndFocusTrigger();
      }
    };

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (popoverRef.current?.contains(target)) return;
      if (triggerRef.current?.contains(target)) return;
      clearSavedSelection();
      setOpen(false);
    };

    const handleViewportChange = () => {
      updatePosition();
    };

    window.addEventListener('keydown', handleKeyDown, true);
    document.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('resize', handleViewportChange);
    window.addEventListener('scroll', handleViewportChange, true);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
      document.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('resize', handleViewportChange);
      window.removeEventListener('scroll', handleViewportChange, true);
    };
  }, [open, closeAndFocusTrigger, clearSavedSelection, updatePosition]);

  React.useEffect(() => {
    if (!open) {
      wasOpenRef.current = false;
      clearSavedSelection();
      return;
    }
    if (!wasOpenRef.current) {
      wasOpenRef.current = true;
      setActiveEmojiIndex(0);
      const rafId = window.requestAnimationFrame(() => {
        emojiButtonRefs.current[0]?.focus();
      });
      return () => {
        window.cancelAnimationFrame(rafId);
      };
    }
  }, [open, clearSavedSelection]);

  React.useEffect(() => {
    void activeCategoryId;
    setActiveEmojiIndex(0);
    emojiButtonRefs.current.length = activeCategoryEmojis.length;
  }, [activeCategoryId, activeCategoryEmojis.length]);

  const captureTextareaSelection = React.useCallback(() => {
    const el = textareaRef.current;
    if (!el) {
      savedSelectionRef.current = { start: value.length, end: value.length };
      return;
    }
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? start;
    savedSelectionRef.current = { start, end };
  }, [textareaRef, value.length]);

  const handleToggle = React.useCallback(() => {
    if (disabled) return;
    if (!open) {
      if (!capturedOnMouseDownRef.current || !savedSelectionRef.current) {
        captureTextareaSelection();
      }
      capturedOnMouseDownRef.current = false;
      setOpen(true);
    } else {
      clearSavedSelection();
      setOpen(false);
    }
  }, [disabled, open, captureTextareaSelection, clearSavedSelection]);

  const handleSelectEmoji = React.useCallback(
    (emoji: string) => {
      const el = textareaRef.current;
      const selection = savedSelectionRef.current ?? {
        start: el?.selectionStart ?? value.length,
        end: el?.selectionEnd ?? value.length,
      };

      const { nextValue, nextCaret, inserted } = insertTextAtRange(
        value,
        selection.start,
        selection.end,
        emoji,
        maxLength,
        { atomicInsert: true },
      );

      clearSavedSelection();
      setOpen(false);

      if (inserted) {
        setRecentEmojis((prev) => saveRecentEmoji(emoji, prev));
        pendingCaretRef.current = nextCaret;
        onChange(nextValue);
        onEmojiInserted?.(emoji);
      } else if (el) {
        window.requestAnimationFrame(() => {
          el.focus();
          el.setSelectionRange(nextCaret, nextCaret);
        });
      }
    },
    [
      value,
      maxLength,
      onChange,
      onEmojiInserted,
      textareaRef,
      clearSavedSelection,
    ],
  );

  const handleTabListKeyDown = React.useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      const total = EMOJI_CATEGORIES.length;
      if (total === 0) return;
      const currentIdx = EMOJI_CATEGORIES.findIndex(
        (cat) => cat.id === activeCategoryId,
      );
      const safeCurrentIdx = Math.max(currentIdx, 0);

      let nextIndex: number | null = null;
      if (e.key === 'ArrowRight') {
        nextIndex = (safeCurrentIdx + 1) % total;
      } else if (e.key === 'ArrowLeft') {
        nextIndex = (safeCurrentIdx - 1 + total) % total;
      } else if (e.key === 'Home') {
        nextIndex = 0;
      } else if (e.key === 'End') {
        nextIndex = total - 1;
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveEmojiIndex(0);
        emojiButtonRefs.current[0]?.focus();
        return;
      }

      if (nextIndex !== null) {
        e.preventDefault();
        const nextCategory = EMOJI_CATEGORIES[nextIndex];
        if (nextCategory) {
          setActiveCategoryId(nextCategory.id);
          tabButtonRefs.current[nextIndex]?.focus();
        }
      }
    },
    [activeCategoryId],
  );

  const handleGridKeyDown = React.useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      const total = activeCategoryEmojis.length;
      if (total === 0) return;

      let nextIndex: number | null = null;
      if (e.key === 'ArrowRight') {
        nextIndex = (activeEmojiIndex + 1) % total;
      } else if (e.key === 'ArrowLeft') {
        nextIndex = (activeEmojiIndex - 1 + total) % total;
      } else if (e.key === 'ArrowDown') {
        nextIndex = Math.min(activeEmojiIndex + GRID_COLUMNS, total - 1);
      } else if (e.key === 'ArrowUp') {
        nextIndex = Math.max(activeEmojiIndex - GRID_COLUMNS, 0);
      } else if (e.key === 'Home') {
        nextIndex = 0;
      } else if (e.key === 'End') {
        nextIndex = total - 1;
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        const selected = activeCategoryEmojis[activeEmojiIndex];
        if (selected) {
          handleSelectEmoji(selected);
        }
        return;
      }

      if (nextIndex !== null) {
        e.preventDefault();
        setActiveEmojiIndex(nextIndex);
        emojiButtonRefs.current[nextIndex]?.focus();
      }
    },
    [activeCategoryEmojis, activeEmojiIndex, handleSelectEmoji],
  );

  return (
    <div className={cn('relative shrink-0', className)}>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        data-testid={`${testIdPrefix}-button`}
        aria-label="插入表情"
        aria-haspopup="dialog"
        aria-expanded={open}
        title="插入表情"
        onMouseDown={() => {
          if (!open) {
            captureTextareaSelection();
            capturedOnMouseDownRef.current = true;
          }
        }}
        onClick={handleToggle}
        className={cn(
          variant === 'toolbar'
            ? 'inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs font-medium transition active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 sm:h-8 sm:w-8'
            : 'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium transition-colors disabled:pointer-events-none disabled:opacity-50',
          variant === 'toolbar'
            ? open
              ? 'border-accent bg-accent-soft text-accent-text'
              : 'border-line-subtle bg-surface text-ink-primary hover:bg-surface-subtle'
            : open
              ? 'bg-accent-soft text-accent-text'
              : 'text-ink-secondary hover:bg-surface-muted hover:text-accent-text',
          buttonClassName,
        )}
      >
        <Smile className="h-3.5 w-3.5 shrink-0" />
        <span className={variant === 'toolbar' ? 'sr-only' : ''}>
          {buttonLabel}
        </span>
      </button>

      {open && (
        <div
          ref={popoverRef}
          role="dialog"
          aria-label="表情选择器"
          data-testid={`${testIdPrefix}-popover`}
          data-placement={placement}
          style={
            horizontalShift !== 0
              ? { transform: `translateX(${horizontalShift}px)` }
              : undefined
          }
          className={cn(
            'absolute z-40 w-[316px] max-w-[calc(100vw-24px)] overflow-hidden rounded-2xl border border-line-subtle bg-surface-elevated shadow-xl',
            align === 'right' ? 'right-0' : 'left-0',
            placement === 'top' ? 'bottom-full mb-2' : 'top-full mt-2',
          )}
        >
          <div
            role="tablist"
            aria-label="表情分类"
            onKeyDown={handleTabListKeyDown}
            className="flex items-center gap-0.5 border-b border-line-subtle bg-surface-subtle px-1.5 py-1.5"
          >
            {EMOJI_CATEGORIES.map((category, idx) => {
              const isSelected = category.id === activeCategoryId;
              return (
                <button
                  key={category.id}
                  ref={(node) => {
                    tabButtonRefs.current[idx] = node;
                  }}
                  id={getTabId(category.id)}
                  type="button"
                  role="tab"
                  tabIndex={isSelected ? 0 : -1}
                  aria-selected={isSelected}
                  aria-controls={panelId}
                  data-testid={`${testIdPrefix}-tab-${category.id}`}
                  onClick={() => setActiveCategoryId(category.id)}
                  className={cn(
                    'inline-flex flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-lg px-1.5 py-1 text-[11px] font-medium transition-colors',
                    isSelected
                      ? 'bg-surface text-accent-text shadow-sm'
                      : 'text-ink-muted hover:bg-surface/60 hover:text-ink-primary',
                  )}
                >
                  <span aria-hidden="true">{category.icon}</span>
                  <span className="sr-only sm:not-sr-only sm:inline">
                    {category.label === '自然与物品' ? '物品' : category.label}
                  </span>
                </button>
              );
            })}
          </div>

          <div
            id={panelId}
            role="tabpanel"
            aria-labelledby={getTabId(activeCategoryId)}
            onKeyDown={handleGridKeyDown}
            className="m-0 grid max-h-48 grid-cols-8 gap-0.5 overflow-y-auto border-0 p-2"
          >
            {activeCategoryEmojis.map((emoji, idx) => {
              const isActive = idx === activeEmojiIndex;
              return (
                <button
                  key={`${activeCategoryId}-${emoji}`}
                  ref={(node) => {
                    emojiButtonRefs.current[idx] = node;
                  }}
                  type="button"
                  tabIndex={isActive ? 0 : -1}
                  data-testid={`${testIdPrefix}-item-${emoji}`}
                  aria-label={`插入表情 ${emoji}`}
                  onFocus={() => setActiveEmojiIndex(idx)}
                  onMouseEnter={() => setActiveEmojiIndex(idx)}
                  onClick={() => handleSelectEmoji(emoji)}
                  className={cn(
                    'flex h-8 w-8 items-center justify-center rounded-lg text-lg leading-none transition-colors focus:outline-none focus:ring-2 focus:ring-accent/50',
                    isActive ? 'bg-accent-soft' : 'hover:bg-surface-subtle',
                  )}
                >
                  {emoji}
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between border-t border-line-subtle bg-surface-subtle px-3 py-1.5 text-[11px] text-ink-muted">
            <span>↑↓←→ 移动 · Enter 插入</span>
            <span>ESC 关闭</span>
          </div>
        </div>
      )}
    </div>
  );
}
