import { AtSign, Loader2 } from 'lucide-react';
import * as React from 'react';
import { AvatarBadge } from '@/components/AvatarBadge';
import { OfficialBadge } from '@/components/OfficialBadge';
import { useMentionAutocomplete } from '@/hooks/useMentionAutocomplete';
import type { MentionCandidateItem } from '@/lib/api';
import { cn } from '@/lib/utils';

export interface MentionTextareaProps {
  id?: string;
  value: string;
  onChange: (nextValue: string) => void;
  onSubmitShortcut?: () => void;
  onMentionInserted?: (candidate: MentionCandidateItem) => void;
  placeholder?: string;
  maxLength?: number;
  rows?: number;
  minHeight?: number;
  maxHeight?: number;
  disabled?: boolean;
  autoFocus?: boolean;
  ariaLabel?: string;
  className?: string;
  textareaClassName?: string;
  popoverClassName?: string;
  testId?: string;
  textareaRef?: React.MutableRefObject<HTMLTextAreaElement | null>;
}

export function MentionTextarea({
  id,
  value,
  onChange,
  onSubmitShortcut,
  onMentionInserted,
  placeholder,
  maxLength = 1000,
  rows = 2,
  minHeight = 64,
  maxHeight = 220,
  disabled = false,
  autoFocus = false,
  ariaLabel,
  className,
  textareaClassName,
  popoverClassName,
  testId,
  textareaRef: externalRef,
}: MentionTextareaProps) {
  const internalRef = React.useRef<HTMLTextAreaElement | null>(null);
  const textareaRef = externalRef ?? internalRef;

  const adjustHeight = React.useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const nextHeight = Math.max(
      minHeight,
      Math.min(el.scrollHeight, maxHeight),
    );
    el.style.height = `${nextHeight}px`;
    el.style.overflowY = el.scrollHeight > maxHeight ? 'auto' : 'hidden';
  }, [textareaRef, minHeight, maxHeight]);

  React.useLayoutEffect(() => {
    void value;
    adjustHeight();
  }, [value, adjustHeight]);

  React.useEffect(() => {
    if (autoFocus && textareaRef.current) {
      textareaRef.current.focus();
    }
  }, [autoFocus, textareaRef]);

  const {
    mentionTrigger,
    mentionCandidates,
    mentionLoading,
    activeMentionIndex,
    setActiveMentionIndex,
    syncMentionTrigger,
    insertMention,
    handleKeyDown,
    handleKeyUp,
    handleClick,
    handleBlur,
  } = useMentionAutocomplete({
    value,
    onChange,
    textareaRef,
    maxLength,
    disabled,
    onMentionInserted,
    onSubmitShortcut,
  });

  return (
    <div className={cn('relative w-full', className)}>
      <textarea
        ref={textareaRef}
        id={id}
        data-testid={testId}
        aria-label={ariaLabel}
        value={value}
        rows={rows}
        maxLength={maxLength}
        disabled={disabled}
        placeholder={placeholder}
        onChange={(e) => {
          const nextVal = e.target.value;
          onChange(nextVal);
          syncMentionTrigger(nextVal, e.target.selectionStart);
        }}
        onKeyDown={handleKeyDown}
        onKeyUp={handleKeyUp}
        onClick={handleClick}
        onBlur={handleBlur}
        style={{ minHeight: `${minHeight}px`, maxHeight: `${maxHeight}px` }}
        className={cn(
          'w-full resize-none bg-transparent text-sm leading-relaxed text-ink-primary placeholder:text-ink-muted focus:outline-none disabled:cursor-not-allowed disabled:opacity-50',
          textareaClassName,
        )}
      />

      {mentionTrigger !== null && (
        <div
          role="listbox"
          aria-label="提及用户列表"
          data-testid="mention-popover"
          className={cn(
            'absolute left-0 top-full z-30 mt-2 w-full max-w-[300px] overflow-hidden rounded-2xl border border-line-subtle bg-surface-elevated shadow-xl',
            popoverClassName,
          )}
        >
          <div className="max-h-56 overflow-y-auto p-1.5">
            {mentionLoading && mentionCandidates.length === 0 ? (
              <div className="flex items-center gap-2 px-3 py-2.5 text-xs text-ink-muted">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" />
                <span>正在匹配用户...</span>
              </div>
            ) : mentionCandidates.length === 0 ? (
              <div className="px-3 py-2.5 text-xs text-ink-muted">
                未找到匹配用户，可直接发送保留文本
              </div>
            ) : (
              <div className="space-y-0.5">
                {mentionCandidates.map((candidate, idx) => {
                  const isActive = idx === activeMentionIndex;
                  return (
                    <button
                      key={candidate.id}
                      type="button"
                      role="option"
                      aria-selected={isActive}
                      data-testid={`mention-option-${candidate.id}`}
                      onMouseDown={(e) => e.preventDefault()}
                      onMouseEnter={() => setActiveMentionIndex(idx)}
                      onClick={() => insertMention(candidate)}
                      className={cn(
                        'flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors',
                        isActive
                          ? 'bg-accent-soft text-ink-primary'
                          : candidate.isOfficial
                            ? 'bg-accent-soft/50 text-ink-primary hover:bg-accent-soft'
                            : 'text-ink-secondary hover:bg-surface-subtle hover:text-ink-primary',
                      )}
                    >
                      <AvatarBadge
                        nickname={candidate.nickname}
                        seed={candidate.avatarSeed}
                        avatarUrl={candidate.avatarUrl}
                        size="sm"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-xs font-bold text-ink-primary">
                            {candidate.nickname}
                          </span>
                          {candidate.isOfficial && (
                            <OfficialBadge label={candidate.officialBadge} />
                          )}
                        </div>
                        <p className="truncate text-[11px] text-ink-muted">
                          {candidate.bio ||
                            `@${candidate.handle || candidate.nickname}`}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex items-center justify-between border-t border-line-subtle bg-surface-subtle px-3 py-1.5 text-[11px] text-ink-muted">
            <span className="inline-flex items-center gap-1">
              <AtSign className="h-3 w-3 text-accent-text" />
              ↑↓ 选择 · Enter 插入
            </span>
            <span>ESC 关闭</span>
          </div>
        </div>
      )}
    </div>
  );
}
