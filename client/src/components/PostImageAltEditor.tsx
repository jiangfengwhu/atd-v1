import { AlertCircle } from 'lucide-react';
import * as React from 'react';
import { Textarea } from '@/components/ui/input';
import { MAX_IMAGE_ALT_LENGTH } from '@/lib/mediaUploadQueue';
import { cn } from '@/lib/utils';

export interface PostImageAltEditorProps {
  inputId: string;
  label: string;
  value: string;
  onChange: (nextValue: string) => void;
  onDone: () => void;
  disabled?: boolean;
  required?: boolean;
  autoFocus?: boolean;
  errorMessage?: string | null;
  editorTestId?: string;
  charCountTestId?: string;
  textareaTestId?: string;
  clearButtonTestId?: string;
  doneButtonTestId?: string;
}

export function PostImageAltEditor({
  inputId,
  label,
  value,
  onChange,
  onDone,
  disabled = false,
  required = false,
  autoFocus = true,
  errorMessage = null,
  editorTestId,
  charCountTestId,
  textareaTestId,
  clearButtonTestId,
  doneButtonTestId,
}: PostImageAltEditorProps) {
  const textareaRef = React.useRef<HTMLTextAreaElement | null>(null);
  const hasError = Boolean(errorMessage);

  React.useEffect(() => {
    void inputId;
    void errorMessage;
    if (!autoFocus || disabled) return;
    const rafId = window.requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (!el) return;
      el.focus();
      const len = el.value.length;
      el.setSelectionRange(len, len);
    });
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [autoFocus, disabled, inputId, errorMessage]);

  return (
    <div
      data-testid={editorTestId}
      className={cn(
        'space-y-2 rounded-xl border bg-surface-subtle p-3 transition-colors',
        hasError ? 'border-danger-border' : 'border-line-strong',
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <label
          htmlFor={inputId}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-primary"
        >
          <span>{label}</span>
          {required && (
            <span className="rounded-full bg-warning-bg px-1.5 py-0.5 text-[10px] font-semibold text-warning-fg">
              必填
            </span>
          )}
        </label>
        <span
          data-testid={charCountTestId}
          className="text-[11px] text-ink-muted tabular-nums"
        >
          {value.length}/{MAX_IMAGE_ALT_LENGTH}
        </span>
      </div>
      <Textarea
        ref={textareaRef}
        id={inputId}
        data-testid={textareaTestId}
        value={value}
        onChange={(e) =>
          onChange(e.target.value.slice(0, MAX_IMAGE_ALT_LENGTH))
        }
        maxLength={MAX_IMAGE_ALT_LENGTH}
        rows={2}
        disabled={disabled}
        aria-required={required || undefined}
        aria-invalid={hasError || undefined}
        placeholder={
          required
            ? '已开启强制 Alt 文本，请为屏幕阅读器与图片加载失败场景描述这张图片的关键内容（必填，最多 1000 字）...'
            : '为屏幕阅读器与图片加载失败场景描述这张图片的关键内容（选填，最多 1000 字）...'
        }
        className={cn(
          'resize-none bg-surface text-xs leading-relaxed',
          hasError ? 'border-danger-border' : 'border-line-subtle',
        )}
      />
      {errorMessage && (
        <p
          role="alert"
          data-testid={editorTestId ? `${editorTestId}-error` : undefined}
          className="flex items-start gap-1.5 text-[11px] font-medium text-danger-fg"
        >
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{errorMessage}</span>
        </p>
      )}
      <div className="flex items-center justify-end gap-2">
        {value.length > 0 && (
          <button
            type="button"
            data-testid={clearButtonTestId}
            onClick={() => onChange('')}
            className="rounded-full px-2.5 py-1 text-[11px] font-medium text-ink-secondary transition hover:bg-surface-muted hover:text-ink-primary"
          >
            清空
          </button>
        )}
        <button
          type="button"
          data-testid={doneButtonTestId}
          onClick={onDone}
          className="rounded-full bg-accent px-3 py-1 text-[11px] font-semibold text-accent-foreground transition hover:opacity-95"
        >
          完成
        </button>
      </div>
    </div>
  );
}
