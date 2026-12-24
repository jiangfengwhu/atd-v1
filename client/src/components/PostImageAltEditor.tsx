import { Textarea } from '@/components/ui/input';
import { MAX_IMAGE_ALT_LENGTH } from '@/lib/mediaUploadQueue';

export interface PostImageAltEditorProps {
  inputId: string;
  label: string;
  value: string;
  onChange: (nextValue: string) => void;
  onDone: () => void;
  disabled?: boolean;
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
  editorTestId,
  charCountTestId,
  textareaTestId,
  clearButtonTestId,
  doneButtonTestId,
}: PostImageAltEditorProps) {
  return (
    <div
      data-testid={editorTestId}
      className="space-y-2 rounded-xl border border-line-strong bg-surface-subtle p-3"
    >
      <div className="flex items-center justify-between gap-2">
        <label
          htmlFor={inputId}
          className="text-xs font-semibold text-ink-primary"
        >
          {label}
        </label>
        <span
          data-testid={charCountTestId}
          className="text-[11px] text-ink-muted tabular-nums"
        >
          {value.length}/{MAX_IMAGE_ALT_LENGTH}
        </span>
      </div>
      <Textarea
        id={inputId}
        data-testid={textareaTestId}
        value={value}
        onChange={(e) =>
          onChange(e.target.value.slice(0, MAX_IMAGE_ALT_LENGTH))
        }
        maxLength={MAX_IMAGE_ALT_LENGTH}
        rows={2}
        disabled={disabled}
        placeholder="为屏幕阅读器与图片加载失败场景描述这张图片的关键内容（选填，最多 1000 字）..."
        className="resize-none border-line-subtle bg-surface text-xs leading-relaxed"
      />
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
