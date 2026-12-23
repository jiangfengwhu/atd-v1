import { Check, Monitor, Moon, Sun } from 'lucide-react';
import * as React from 'react';
import type { ResolvedTheme, ThemeMode } from '@/hooks/useTheme';
import { cn } from '@/lib/utils';

const THEME_OPTIONS: ReadonlyArray<{
  mode: ThemeMode;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  { mode: 'light', label: '浅色', Icon: Sun },
  { mode: 'dark', label: '深色', Icon: Moon },
  { mode: 'system', label: '跟随系统', Icon: Monitor },
];

const THEME_LABEL_MAP: Record<ThemeMode, string> = {
  light: '浅色',
  dark: '深色',
  system: '跟随系统',
};

export interface ThemeSwitcherProps {
  theme: ThemeMode;
  resolvedTheme: ResolvedTheme;
  setTheme: (next: ThemeMode) => void;
  testId: string;
  variant?: 'segmented' | 'menu';
  align?: 'left' | 'right';
  className?: string;
}

export function ThemeSwitcher({
  theme,
  resolvedTheme,
  setTheme,
  testId,
  variant = 'segmented',
  align = 'right',
  className,
}: ThemeSwitcherProps) {
  const [open, setOpen] = React.useState(false);
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const triggerRef = React.useRef<HTMLButtonElement | null>(null);

  React.useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  if (variant === 'segmented') {
    return (
      <fieldset
        aria-label="主题模式"
        data-testid={testId}
        data-theme-mode={theme}
        className={cn(
          'inline-flex shrink-0 items-center rounded-full border border-line-subtle bg-surface-subtle p-0.5 shadow-card',
          className,
        )}
      >
        {THEME_OPTIONS.map(({ mode, label, Icon }) => {
          const active = theme === mode;
          return (
            <button
              key={mode}
              type="button"
              aria-pressed={active}
              aria-label={`切换至${label}模式`}
              title={label}
              data-testid={`${testId}-${mode}`}
              onClick={() => setTheme(mode)}
              className={cn(
                'flex h-7 w-7 items-center justify-center rounded-full transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                active
                  ? 'bg-surface text-ink-primary shadow-sm ring-1 ring-line-subtle'
                  : 'text-ink-muted hover:text-ink-primary',
              )}
            >
              <Icon
                className={cn(
                  'h-3.5 w-3.5',
                  active && mode === 'light' && 'text-warning',
                  active && mode === 'dark' && 'text-accent-text',
                  active && mode === 'system' && 'text-accent-text',
                )}
              />
            </button>
          );
        })}
      </fieldset>
    );
  }

  const TriggerIcon =
    theme === 'system' ? Monitor : resolvedTheme === 'dark' ? Moon : Sun;

  return (
    <div ref={containerRef} className={cn('relative shrink-0', className)}>
      <button
        ref={triggerRef}
        type="button"
        data-testid={testId}
        data-theme-mode={theme}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`主题设置（当前：${THEME_LABEL_MAP[theme]}）`}
        title={`主题：${THEME_LABEL_MAP[theme]}`}
        onClick={() => setOpen((prev) => !prev)}
        className="flex h-8 w-8 items-center justify-center rounded-full border border-line-subtle bg-surface-subtle text-ink-secondary shadow-card transition hover:border-line-strong hover:text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        <TriggerIcon
          className={cn(
            'h-4 w-4',
            theme === 'light' && 'text-warning',
            theme === 'dark' && 'text-accent-text',
          )}
        />
      </button>

      {open && (
        <div
          role="menu"
          aria-label="选择主题模式"
          data-testid={`${testId}-menu`}
          className={cn(
            'absolute top-full z-50 mt-1.5 w-36 rounded-2xl border border-line-subtle bg-surface-elevated p-1 text-ink-primary shadow-lg',
            align === 'left' ? 'left-0' : 'right-0',
          )}
        >
          {THEME_OPTIONS.map(({ mode, label, Icon }) => {
            const active = theme === mode;
            return (
              <button
                key={mode}
                type="button"
                role="menuitemradio"
                aria-checked={active}
                data-testid={`${testId}-${mode}`}
                onClick={() => {
                  setTheme(mode);
                  setOpen(false);
                }}
                className={cn(
                  'flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                  active
                    ? 'bg-accent-soft text-accent-text'
                    : 'text-ink-secondary hover:bg-surface-muted hover:text-ink-primary',
                )}
              >
                <span className="flex items-center gap-2">
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span>{label}</span>
                </span>
                {active && <Check className="h-3.5 w-3.5 shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
