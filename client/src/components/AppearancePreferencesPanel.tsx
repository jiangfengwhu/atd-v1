import { Monitor, Moon, Sun } from 'lucide-react';
import * as React from 'react';
import { AccessibilityPreferencesCard } from '@/components/AccessibilityPreferencesCard';
import { DisplayPreferencesCard } from '@/components/DisplayPreferencesCard';
import {
  PreferenceCardShell,
  PreferenceOptionCardGroup,
  type PreferenceOptionCardItem,
} from '@/components/PreferenceCardPrimitives';
import type { ShowToastFn } from '@/components/ui/toast';
import type { ResolvedTheme, ThemeMode } from '@/hooks/useTheme';
import type { AccessibilityPreferences } from '@/lib/accessibilityPreferences';
import type { UserProfile } from '@/lib/api';
import type { DisplayPreferences } from '@/lib/displayPreferences';

const THEME_MODE_OPTIONS: ReadonlyArray<PreferenceOptionCardItem<ThemeMode>> = [
  {
    value: 'light',
    label: '浅色模式',
    description: '明亮清爽的浅色界面，适合日间或光线充足环境阅读。',
    icon: Sun,
  },
  {
    value: 'dark',
    label: '深色模式',
    description: '低眩光深色配色，减轻夜间与弱光环境下的视觉疲劳。',
    icon: Moon,
  },
  {
    value: 'system',
    label: '跟随系统',
    description: '自动同步操作系统的深浅色外观设置，随系统时段实时切换。',
    icon: Monitor,
  },
];

const THEME_MODE_LABELS: Record<ThemeMode, string> = {
  light: '浅色模式',
  dark: '深色模式',
  system: '跟随系统',
};

export interface AppearancePreferencesPanelProps {
  user: UserProfile;
  theme: ThemeMode;
  resolvedTheme: ResolvedTheme;
  setTheme: (next: ThemeMode) => void;
  onDisplayPreferencesUpdated?: (prefs: DisplayPreferences) => void;
  onAccessibilityUpdated?: (prefs: AccessibilityPreferences) => void;
  onPendingAutoSaveChange?: (pending: boolean) => void;
  onToast?: ShowToastFn;
}

export function AppearancePreferencesPanel({
  user,
  theme,
  resolvedTheme,
  setTheme,
  onDisplayPreferencesUpdated,
  onAccessibilityUpdated,
  onPendingAutoSaveChange,
  onToast,
}: AppearancePreferencesPanelProps) {
  const [displayPending, setDisplayPending] = React.useState(false);
  const [accessibilityPending, setAccessibilityPending] = React.useState(false);

  React.useEffect(() => {
    onPendingAutoSaveChange?.(displayPending || accessibilityPending);
  }, [displayPending, accessibilityPending, onPendingAutoSaveChange]);

  React.useEffect(() => {
    return () => {
      onPendingAutoSaveChange?.(false);
    };
  }, [onPendingAutoSaveChange]);

  return (
    <div className="space-y-6" data-testid="appearance-preferences-panel">
      <section className="space-y-3">
        <PreferenceCardShell title="主题外观" testId="appearance-theme-card">
          <PreferenceOptionCardGroup
            title="界面配色主题"
            description={`与页面顶栏主题开关保持实时同步，当前生效：${resolvedTheme === 'dark' ? '深色' : '浅色'}。`}
            ariaLabel="界面配色主题"
            groupTestId="appearance-theme-mode-group"
            testIdPrefix="appearance-theme-mode"
            options={THEME_MODE_OPTIONS}
            value={theme}
            onChange={(nextMode) => {
              setTheme(nextMode);
              onToast?.(
                `主题外观已切换为「${THEME_MODE_LABELS[nextMode]}」`,
                'success',
              );
            }}
          />
        </PreferenceCardShell>
      </section>

      <section className="space-y-3">
        <DisplayPreferencesCard
          user={user}
          onDisplayPreferencesUpdated={onDisplayPreferencesUpdated}
          onPendingChange={setDisplayPending}
          onNotify={(msg, tone = 'info') => onToast?.(msg, tone)}
        />
      </section>

      <section className="space-y-3">
        <AccessibilityPreferencesCard
          user={user}
          onAccessibilityUpdated={onAccessibilityUpdated}
          onPendingChange={setAccessibilityPending}
          onNotify={(msg, tone = 'info') => onToast?.(msg, tone)}
        />
      </section>
    </div>
  );
}
