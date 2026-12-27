import type { LucideIcon } from 'lucide-react';
import type * as React from 'react';
import { Banner } from '@/components/ui/banner';
import { Switch } from '@/components/ui/Switch';
import { cn } from '@/lib/utils';

export interface PreferenceCardShellProps {
  title: string;
  testId?: string;
  error?: string | null;
  children: React.ReactNode;
}

export function PreferenceCardShell({
  title,
  testId,
  error,
  children,
}: PreferenceCardShellProps) {
  return (
    <div
      data-testid={testId}
      className="space-y-4 rounded-2xl border border-line-subtle bg-surface p-4"
    >
      <div className="space-y-0.5">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
          {title}
        </p>
      </div>

      {children}

      {error && <Banner variant="danger">{error}</Banner>}
    </div>
  );
}

export interface PreferenceOptionCardItem<T extends string> {
  value: T;
  label: string;
  description: string;
  icon: LucideIcon;
}

export interface PreferenceOptionCardGroupProps<T extends string> {
  title: string;
  description: string;
  ariaLabel?: string;
  groupTestId?: string;
  testIdPrefix: string;
  options: ReadonlyArray<PreferenceOptionCardItem<T>>;
  value: T;
  disabled?: boolean;
  withTopDivider?: boolean;
  columns?: 2 | 3 | 4;
  onChange: (nextValue: T) => void;
}

const OPTION_GROUP_GRID_CLASSES: Record<2 | 3 | 4, string> = {
  2: 'grid-cols-1 sm:grid-cols-2',
  3: 'grid-cols-1 sm:grid-cols-3',
  4: 'grid-cols-2 sm:grid-cols-4',
};

export function PreferenceOptionCardGroup<T extends string>({
  title,
  description,
  ariaLabel,
  groupTestId,
  testIdPrefix,
  options,
  value,
  disabled = false,
  withTopDivider = false,
  columns = 3,
  onChange,
}: PreferenceOptionCardGroupProps<T>) {
  return (
    <div
      className={cn(
        'space-y-2.5',
        withTopDivider && 'border-t border-line-subtle pt-3.5',
      )}
    >
      <div className="space-y-0.5">
        <h3 className="text-sm font-bold text-ink-primary">{title}</h3>
        <p className="text-xs leading-relaxed text-ink-muted">{description}</p>
      </div>

      <fieldset
        aria-label={ariaLabel ?? title}
        data-testid={groupTestId}
        className={cn('grid gap-2', OPTION_GROUP_GRID_CLASSES[columns])}
      >
        {options.map((option) => {
          const Icon = option.icon;
          const selected = value === option.value;
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={selected}
              disabled={disabled}
              data-testid={`${testIdPrefix}-${option.value}`}
              onClick={() => {
                if (disabled || selected) return;
                onChange(option.value);
              }}
              className={cn(
                'flex flex-col items-start gap-1.5 rounded-xl border p-3 text-left transition focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-60',
                selected
                  ? 'border-accent bg-accent-soft/50 text-ink-primary shadow-sm'
                  : 'border-line-subtle bg-surface-subtle/40 text-ink-secondary hover:border-line-strong hover:bg-surface-muted/60',
              )}
            >
              <div className="flex items-center gap-2">
                <span
                  className={cn(
                    'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg',
                    selected
                      ? 'bg-accent text-white'
                      : 'bg-surface-muted text-ink-muted',
                  )}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <span className="text-xs font-bold text-ink-primary">
                  {option.label}
                </span>
              </div>
              <p className="text-[11px] leading-relaxed text-ink-muted">
                {option.description}
              </p>
            </button>
          );
        })}
      </fieldset>
    </div>
  );
}

export type PreferenceIconTone = 'accent' | 'warning';

const ICON_TONE_CLASSES: Record<PreferenceIconTone, string> = {
  accent: 'bg-accent-soft text-accent-text',
  warning: 'bg-warning-bg text-warning-fg',
};

export interface PreferenceSwitchRowProps {
  icon: LucideIcon;
  iconTone?: PreferenceIconTone;
  title: string;
  description: string;
  checked: boolean;
  disabled?: boolean;
  saving?: boolean;
  ariaLabel?: string;
  testId?: string;
  withTopDivider?: boolean;
  onCheckedChange: (checked: boolean) => void;
}

export function PreferenceSwitchRow({
  icon: Icon,
  iconTone = 'accent',
  title,
  description,
  checked,
  disabled = false,
  saving = false,
  ariaLabel,
  testId,
  withTopDivider = false,
  onCheckedChange,
}: PreferenceSwitchRowProps) {
  return (
    <div
      className={cn(
        'flex items-center justify-between gap-3',
        withTopDivider && 'border-t border-line-subtle pt-3.5',
      )}
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <div
          className={cn(
            'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl',
            ICON_TONE_CLASSES[iconTone],
          )}
        >
          <Icon className="h-4 w-4" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <h3 className="text-sm font-bold text-ink-primary">{title}</h3>
          <p className="text-xs leading-relaxed text-ink-muted">
            {description}
          </p>
        </div>
      </div>
      <Switch
        checked={checked}
        disabled={disabled}
        saving={saving}
        aria-label={ariaLabel ?? title}
        data-testid={testId}
        onCheckedChange={onCheckedChange}
      />
    </div>
  );
}
