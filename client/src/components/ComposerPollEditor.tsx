import { BarChart3, Plus, Trash2, X } from 'lucide-react';
import * as React from 'react';
import { Switch } from '@/components/ui/Switch';
import type { CreatePollPayload } from '@/lib/apiTypes';
import { cn } from '@/lib/utils';

export const MIN_POLL_OPTIONS = 2;
export const MAX_POLL_OPTIONS = 4;
export const MAX_POLL_OPTION_LENGTH = 50;

const POLL_DURATION_OPTIONS: Array<{
  label: string;
  seconds: CreatePollPayload['durationSeconds'];
}> = [
  { label: '1 小时', seconds: 3600 },
  { label: '24 小时', seconds: 86400 },
  { label: '3 天', seconds: 259200 },
  { label: '7 天', seconds: 604800 },
];

export interface ComposerPollOptionItem {
  id: string;
  label: string;
}

export interface ComposerPollEditorProps {
  pollOptions: ComposerPollOptionItem[];
  pollMultiple: boolean;
  pollHideTotals: boolean;
  pollDurationSeconds: CreatePollPayload['durationSeconds'];
  autoImageUrl: string;
  submitting: boolean;
  onRemovePoll: () => void;
  onRestoreAutoImage: () => void;
  onChangeOption: (optionId: string, value: string) => void;
  onRemoveOption: (optionId: string) => void;
  onAddOption: () => void;
  onToggleMultiple: () => void;
  onToggleHideTotals: () => void;
  onChangeDuration: (duration: CreatePollPayload['durationSeconds']) => void;
}

export function ComposerPollEditor({
  pollOptions,
  pollMultiple,
  pollHideTotals,
  pollDurationSeconds,
  autoImageUrl,
  submitting,
  onRemovePoll,
  onRestoreAutoImage,
  onChangeOption,
  onRemoveOption,
  onAddOption,
  onToggleMultiple,
  onToggleHideTotals,
  onChangeDuration,
}: ComposerPollEditorProps) {
  const multipleSwitchId = React.useId();
  const hideTotalsSwitchId = React.useId();

  return (
    <div
      data-testid="composer-poll-panel"
      className="space-y-3 rounded-2xl border border-line-subtle bg-surface-subtle/70 p-3.5"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-ink-primary">
          <BarChart3 className="h-3.5 w-3.5 text-accent" />
          <span>发起投票</span>
          <span className="font-normal text-ink-muted">
            ({pollOptions.length}/{MAX_POLL_OPTIONS} 项)
          </span>
        </div>
        <button
          type="button"
          data-testid="composer-poll-remove-button"
          onClick={onRemovePoll}
          disabled={submitting}
          className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium text-ink-muted transition hover:bg-danger-bg hover:text-danger-fg disabled:opacity-50"
        >
          <Trash2 className="h-3 w-3" />
          <span>移除投票</span>
        </button>
      </div>

      {autoImageUrl && (
        <div
          role="status"
          aria-live="polite"
          data-testid="composer-poll-auto-image-notice"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-warning-border bg-warning-bg px-3 py-2 text-xs text-warning-fg"
        >
          <span className="leading-relaxed">
            自动识别的封面图片与投票互斥，已停用图片外链预览；发布时将仅创建投票，正文中的链接文本仍会保留。
          </span>
          <button
            type="button"
            data-testid="composer-poll-restore-auto-image-btn"
            disabled={submitting}
            onClick={onRestoreAutoImage}
            className="shrink-0 rounded-full border border-current/30 bg-surface px-2.5 py-0.5 text-[11px] font-semibold text-warning-fg transition hover:bg-warning-bg disabled:opacity-50"
          >
            改为保留图片
          </button>
        </div>
      )}

      <div className="space-y-2">
        {pollOptions.map((opt, idx) => (
          <div key={opt.id} className="flex items-center gap-2">
            <div className="relative flex-1">
              <input
                type="text"
                value={opt.label}
                maxLength={MAX_POLL_OPTION_LENGTH}
                disabled={submitting}
                data-testid={`composer-poll-option-${idx}`}
                aria-label={`投票选项 ${idx + 1}`}
                placeholder={`选项 ${idx + 1}`}
                onChange={(e) => onChangeOption(opt.id, e.target.value)}
                className="w-full rounded-xl border border-line-subtle bg-surface py-1.5 pl-3 pr-12 text-xs text-ink-primary placeholder:text-ink-muted focus:border-accent focus:outline-none sm:text-[13px]"
              />
              <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] tabular-nums text-ink-muted">
                {opt.label.length}/{MAX_POLL_OPTION_LENGTH}
              </span>
            </div>
            {pollOptions.length > MIN_POLL_OPTIONS && (
              <button
                type="button"
                disabled={submitting}
                aria-label={`删除选项 ${idx + 1}`}
                data-testid={`composer-poll-option-remove-${idx}`}
                onClick={() => onRemoveOption(opt.id)}
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-line-subtle bg-surface text-ink-muted transition hover:bg-danger-bg hover:text-danger-fg disabled:opacity-50"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
        <div className="flex flex-wrap items-center gap-2">
          {pollOptions.length < MAX_POLL_OPTIONS && (
            <button
              type="button"
              disabled={submitting}
              data-testid="composer-poll-add-option-button"
              onClick={onAddOption}
              className="inline-flex items-center gap-1 rounded-full border border-line-subtle bg-surface px-2.5 py-1 text-[11px] font-medium text-ink-primary transition hover:bg-surface-muted disabled:opacity-50"
            >
              <Plus className="h-3 w-3" />
              <span>添加选项</span>
            </button>
          )}

          <div className="inline-flex items-center gap-1.5">
            <Switch
              id={multipleSwitchId}
              size="sm"
              checked={pollMultiple}
              disabled={submitting}
              data-testid="composer-poll-multiple-toggle"
              aria-label="允许多选"
              onCheckedChange={() => onToggleMultiple()}
            />
            <label
              htmlFor={multipleSwitchId}
              className={cn(
                'cursor-pointer select-none text-[11px] font-medium transition',
                pollMultiple ? 'text-accent-text' : 'text-ink-secondary',
                submitting && 'cursor-not-allowed opacity-50',
              )}
            >
              {pollMultiple ? '多选模式' : '单选模式'}
            </label>
          </div>

          <div className="inline-flex items-center gap-1.5">
            <Switch
              id={hideTotalsSwitchId}
              size="sm"
              checked={pollHideTotals}
              disabled={submitting}
              data-testid="composer-poll-hide-totals-toggle"
              aria-label="截止前隐藏票数"
              onCheckedChange={() => onToggleHideTotals()}
            />
            <label
              htmlFor={hideTotalsSwitchId}
              className={cn(
                'cursor-pointer select-none text-[11px] font-medium transition',
                pollHideTotals ? 'text-accent-text' : 'text-ink-secondary',
                submitting && 'cursor-not-allowed opacity-50',
              )}
            >
              截止前隐藏票数
            </label>
          </div>
        </div>

        <label className="inline-flex items-center gap-1.5 text-[11px] text-ink-muted">
          <span>截止时长</span>
          <select
            value={pollDurationSeconds}
            disabled={submitting}
            data-testid="composer-poll-duration-select"
            aria-label="投票截止时长"
            onChange={(e) =>
              onChangeDuration(
                Number(e.target.value) as CreatePollPayload['durationSeconds'],
              )
            }
            className="rounded-lg border border-line-subtle bg-surface px-2 py-1 text-[11px] font-medium text-ink-primary focus:border-accent focus:outline-none"
          >
            {POLL_DURATION_OPTIONS.map((item) => (
              <option key={item.seconds} value={item.seconds}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
      </div>
    </div>
  );
}
