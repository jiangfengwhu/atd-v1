import { Loader2, Smile } from 'lucide-react';
import * as React from 'react';
import type { EmojiPickerPopoverProps } from '@/components/EmojiPickerPopover';
import {
  getLazyMenuErrorMessage,
  LazyMenuBoundary,
} from '@/components/LazyBoundaries';
import { useToast } from '@/components/ui/toast-context';
import { cn } from '@/lib/utils';

const loadEmojiPickerPopover = () => import('@/components/EmojiPickerPopover');

const LazyEmojiPickerPopoverInner = React.lazy(() =>
  loadEmojiPickerPopover().then((m) => ({ default: m.EmojiPickerPopover })),
);

export type LazyEmojiPickerPopoverProps = Omit<
  EmojiPickerPopoverProps,
  'defaultOpen' | 'initialSelection'
>;

export function LazyEmojiPickerPopover(props: LazyEmojiPickerPopoverProps) {
  const {
    value,
    textareaRef,
    disabled = false,
    variant = 'toolbar',
    buttonLabel = '表情',
    testIdPrefix = 'composer-emoji',
    className,
    buttonClassName,
  } = props;
  const [activated, setActivated] = React.useState(false);
  const initialSelectionRef = React.useRef<{
    start: number;
    end: number;
  } | null>(null);
  const { showToast } = useToast();

  const captureInitialSelection = React.useCallback(() => {
    const el = textareaRef.current;
    if (!el) {
      initialSelectionRef.current = {
        start: value.length,
        end: value.length,
      };
      return;
    }
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? start;
    initialSelectionRef.current = { start, end };
  }, [textareaRef, value.length]);

  const baseButtonClassName = cn(
    variant === 'toolbar'
      ? 'inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs font-medium transition active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 sm:h-8 sm:w-8 border-line-subtle bg-surface text-ink-primary hover:bg-surface-subtle'
      : 'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium transition-colors disabled:pointer-events-none disabled:opacity-50 text-ink-secondary hover:bg-surface-muted hover:text-accent-text',
    buttonClassName,
  );

  const idleButton = (
    <div className={cn('relative shrink-0', className)}>
      <button
        type="button"
        disabled={disabled}
        data-testid={`${testIdPrefix}-button`}
        aria-label="插入表情"
        aria-haspopup="dialog"
        aria-expanded={false}
        title="插入表情"
        onPointerEnter={() => {
          void loadEmojiPickerPopover().catch(() => {});
        }}
        onFocus={() => {
          void loadEmojiPickerPopover().catch(() => {});
        }}
        onMouseDown={() => {
          if (!disabled) {
            captureInitialSelection();
          }
        }}
        onClick={() => {
          if (disabled) return;
          if (!initialSelectionRef.current) {
            captureInitialSelection();
          }
          setActivated(true);
        }}
        className={baseButtonClassName}
      >
        <Smile className="h-3.5 w-3.5 shrink-0" />
        <span className={variant === 'toolbar' ? 'sr-only' : ''}>
          {buttonLabel}
        </span>
      </button>
    </div>
  );

  const loadingButton = (
    <div className={cn('relative shrink-0', className)}>
      <button
        type="button"
        disabled
        aria-busy="true"
        data-testid={`${testIdPrefix}-button`}
        aria-label="插入表情"
        aria-haspopup="dialog"
        aria-expanded={false}
        title="插入表情"
        className={cn(baseButtonClassName, 'cursor-wait opacity-80')}
      >
        <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
        <span className={variant === 'toolbar' ? 'sr-only' : ''}>
          {buttonLabel}
        </span>
      </button>
    </div>
  );

  if (!activated) {
    return idleButton;
  }

  return (
    <LazyMenuBoundary
      fallback={idleButton}
      onError={(_error, chunkError) => {
        setActivated(false);
        initialSelectionRef.current = null;
        showToast(getLazyMenuErrorMessage(chunkError), { variant: 'error' });
      }}
    >
      <React.Suspense fallback={loadingButton}>
        <LazyEmojiPickerPopoverInner
          {...props}
          defaultOpen
          initialSelection={initialSelectionRef.current}
        />
      </React.Suspense>
    </LazyMenuBoundary>
  );
}
