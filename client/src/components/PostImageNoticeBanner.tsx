import { X } from 'lucide-react';

export interface PostImageNoticeBannerProps {
  notice: string;
  onDismiss: () => void;
  testId?: string;
}

export function PostImageNoticeBanner({
  notice,
  onDismiss,
  testId,
}: PostImageNoticeBannerProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      data-testid={testId}
      className="flex items-center justify-between gap-2 rounded-xl border border-warning-border bg-warning-bg px-3 py-2 text-xs font-medium text-warning-fg"
    >
      <span>{notice}</span>
      <button
        type="button"
        aria-label="关闭提示"
        onClick={onDismiss}
        className="rounded-full p-0.5 transition hover:bg-black/10"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
