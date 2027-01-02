import {
  type LabelPreferenceAction,
  type MediaDisplayMode,
  POST_SELF_LABEL_DEFINITIONS,
} from '@shared/display-preferences';
import {
  AlertTriangle,
  Eye,
  EyeOff,
  Repeat2,
  ShieldAlert,
  Tag,
  UserMinus,
} from 'lucide-react';
import {
  PreferenceCardShell,
  PreferenceOptionCardGroup,
  type PreferenceOptionCardItem,
  PreferenceSwitchRow,
} from '@/components/PreferenceCardPrimitives';
import { useOptimisticPreferences } from '@/hooks/useOptimisticPreferences';
import type { UserProfile } from '@/lib/api';
import {
  type DisplayPreferences,
  setCachedDisplayPreferences,
  useDisplayPreferences,
} from '@/lib/displayPreferences';
import { updateDisplayPreferences } from '@/lib/userApi';
import { cn } from '@/lib/utils';

export interface DisplayPreferencesCardProps {
  user: UserProfile | null;
  onDisplayPreferencesUpdated?: (prefs: DisplayPreferences) => void;
  onPendingChange?: (pending: boolean) => void;
  onNotify?: (message: string, tone?: 'info' | 'success' | 'error') => void;
}

const MEDIA_DISPLAY_OPTIONS: ReadonlyArray<
  PreferenceOptionCardItem<MediaDisplayMode>
> = [
  {
    value: 'hide_sensitive',
    label: '隐藏敏感媒体（默认）',
    description: '仅对作者标记为敏感的配图进行模糊遮罩，点击后可单条查看。',
    icon: ShieldAlert,
  },
  {
    value: 'show_all',
    label: '始终显示全部媒体',
    description: '直接展示全部动态配图，不再对敏感媒体施加默认模糊遮罩。',
    icon: Eye,
  },
  {
    value: 'hide_all',
    label: '始终隐藏全部媒体',
    description: '默认模糊所有动态与引用配图，适合公共场所或专注阅读场景。',
    icon: EyeOff,
  },
];

const MEDIA_DISPLAY_TOAST_LABELS: Record<MediaDisplayMode, string> = {
  hide_sensitive: '隐藏敏感媒体',
  show_all: '始终显示全部媒体',
  hide_all: '始终隐藏全部媒体',
};

const LABEL_ACTION_OPTIONS: ReadonlyArray<{
  value: LabelPreferenceAction;
  label: string;
}> = [
  { value: 'show', label: '显示' },
  { value: 'warn', label: '警告' },
  { value: 'hide', label: '隐藏' },
];

const LABEL_ACTION_TOAST_LABELS: Record<LabelPreferenceAction, string> = {
  show: '直接显示',
  warn: '警告遮罩',
  hide: '完全隐藏',
};

export function DisplayPreferencesCard({
  user,
  onDisplayPreferencesUpdated,
  onPendingChange,
  onNotify,
}: DisplayPreferencesCardProps) {
  const syncedPrefs = useDisplayPreferences(user);
  const { prefs, saving, error, commitUpdate } =
    useOptimisticPreferences<DisplayPreferences>({
      syncedPrefs,
      save: async (payload) => {
        const res = await updateDisplayPreferences(payload);
        return {
          alwaysExpandCw: res.alwaysExpandCw,
          mediaDisplayMode: res.mediaDisplayMode,
          confirmBeforeUnfollow: res.confirmBeforeUnfollow,
          confirmBeforeRepost: res.confirmBeforeRepost,
          labelPreferences: res.labelPreferences,
        };
      },
      syncCache: (nextPrefs) => {
        if (user) {
          setCachedDisplayPreferences(nextPrefs, user.id);
        }
      },
      onUpdated: onDisplayPreferencesUpdated,
      onPendingChange,
      onNotify,
      fallbackErrorMessage: '更新内容展示偏好失败，请稍后重试',
    });

  if (!user) return null;

  return (
    <PreferenceCardShell
      title="内容与媒体展示偏好"
      testId="display-preferences-card"
      error={error}
    >
      <PreferenceOptionCardGroup
        title="敏感媒体展示策略"
        description="设置将云端同步并在信息流、帖子详情、引用卡片与个人主页媒体墙统一生效。"
        ariaLabel="敏感媒体展示策略"
        groupTestId="media-display-mode-group"
        testIdPrefix="media-display-mode"
        options={MEDIA_DISPLAY_OPTIONS}
        value={prefs.mediaDisplayMode}
        disabled={saving}
        onChange={(nextMode) => {
          void commitUpdate(
            { mediaDisplayMode: nextMode },
            (next) =>
              `敏感媒体展示策略已切换为「${MEDIA_DISPLAY_TOAST_LABELS[next.mediaDisplayMode]}」`,
          );
        }}
      />

      <div
        data-testid="label-preferences-section"
        className="space-y-3 border-t border-line-subtle pt-4"
      >
        <div className="flex items-start gap-2.5">
          <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-warning-bg text-warning-fg">
            <Tag className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1 space-y-0.5">
            <h4 className="text-sm font-semibold text-ink-primary">
              分类内容展示偏好
            </h4>
            <p className="text-xs leading-relaxed text-ink-muted">
              针对作者主动标注的内容分类分别设置直接显示、警告遮罩或隐藏。多标签同时命中时按最严格策略（隐藏
              &gt; 警告 &gt; 显示）生效。
            </p>
          </div>
        </div>

        <div className="space-y-2">
          {POST_SELF_LABEL_DEFINITIONS.map((def) => {
            const currentAction = prefs.labelPreferences[def.key];
            return (
              <div
                key={def.key}
                data-testid={`label-pref-row-${def.key}`}
                className="flex flex-col gap-2 rounded-xl border border-line-subtle bg-surface-subtle/50 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3"
              >
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-semibold text-ink-primary">
                      {def.label}
                    </span>
                    {def.isMediaSensitive && (
                      <span className="rounded-full bg-surface-muted px-1.5 py-0.5 text-[10px] font-medium text-ink-muted">
                        含媒体敏感
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] leading-relaxed text-ink-muted">
                    {def.description}
                  </p>
                </div>

                <fieldset
                  aria-label={`${def.label}展示偏好`}
                  data-testid={`label-pref-group-${def.key}`}
                  className="m-0 inline-flex shrink-0 items-center rounded-lg border border-line-subtle bg-surface p-0.5"
                >
                  {LABEL_ACTION_OPTIONS.map((opt) => {
                    const selected = currentAction === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        aria-pressed={selected}
                        data-testid={`label-pref-${def.key}-${opt.value}`}
                        disabled={saving}
                        onClick={() => {
                          if (selected) return;
                          const nextLabelPrefs = {
                            ...prefs.labelPreferences,
                            [def.key]: opt.value,
                          };
                          void commitUpdate(
                            { labelPreferences: nextLabelPrefs },
                            (next) =>
                              `「${def.label}」已设为${LABEL_ACTION_TOAST_LABELS[next.labelPreferences[def.key]]}`,
                          );
                        }}
                        className={cn(
                          'rounded-md px-2.5 py-1 text-xs font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-50',
                          selected
                            ? opt.value === 'hide'
                              ? 'bg-danger-bg text-danger-fg shadow-sm'
                              : opt.value === 'warn'
                                ? 'bg-warning-bg text-warning-fg shadow-sm'
                                : 'bg-accent text-accent-foreground shadow-sm'
                            : 'text-ink-secondary hover:bg-surface-muted hover:text-ink-primary',
                        )}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </fieldset>
              </div>
            );
          })}
        </div>
      </div>

      <PreferenceSwitchRow
        icon={AlertTriangle}
        iconTone="warning"
        title="始终展开内容警告（CW）"
        description="开启后，带内容警告的动态、串联与引用卡片默认展开正文，仍可手动收起单条动态；屏蔽词折叠不受此开关影响。"
        checked={prefs.alwaysExpandCw}
        disabled={saving}
        saving={saving}
        ariaLabel="始终展开内容警告"
        testId="always-expand-cw-switch"
        withTopDivider
        onCheckedChange={() => {
          void commitUpdate(
            { alwaysExpandCw: !prefs.alwaysExpandCw },
            (next) =>
              next.alwaysExpandCw
                ? '已开启「始终展开内容警告」'
                : '已关闭「始终展开内容警告」',
          );
        }}
      />

      <PreferenceSwitchRow
        icon={UserMinus}
        iconTone="warning"
        title="取消关注前弹窗确认"
        description="开启后，点击已关注用户的「取消关注」按钮前会弹出确认对话框，避免误触清空推荐、隐藏转发或发帖订阅等偏好；关闭则恢复立即取消关注。"
        checked={prefs.confirmBeforeUnfollow}
        disabled={saving}
        saving={saving}
        ariaLabel="取消关注前弹窗确认"
        testId="confirm-before-unfollow-switch"
        withTopDivider
        onCheckedChange={() => {
          void commitUpdate(
            { confirmBeforeUnfollow: !prefs.confirmBeforeUnfollow },
            (next) =>
              next.confirmBeforeUnfollow
                ? '已开启「取消关注前弹窗确认」'
                : '已关闭「取消关注前弹窗确认」',
          );
        }}
      />

      <PreferenceSwitchRow
        icon={Repeat2}
        iconTone="accent"
        title="转发动态前弹窗确认"
        description="开启后，点击「一键转发」前会弹出确认对话框，避免误触扩散；取消转发与会进入编辑器的引用转发不受影响，关闭则恢复立即转发。"
        checked={prefs.confirmBeforeRepost}
        disabled={saving}
        saving={saving}
        ariaLabel="转发动态前弹窗确认"
        testId="confirm-before-repost-switch"
        withTopDivider
        onCheckedChange={() => {
          void commitUpdate(
            { confirmBeforeRepost: !prefs.confirmBeforeRepost },
            (next) =>
              next.confirmBeforeRepost
                ? '已开启「转发动态前弹窗确认」'
                : '已关闭「转发动态前弹窗确认」',
          );
        }}
      />
    </PreferenceCardShell>
  );
}
