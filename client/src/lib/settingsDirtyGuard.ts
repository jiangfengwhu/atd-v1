import type { SettingsSectionId } from '@/lib/settingsRoutes';

export type SettingsDirtyGuardKind =
  'profile' | 'security_recovery' | 'pending_autosave' | 'unsaved_form';

export interface SettingsSectionDirtyState {
  dirty: boolean;
  busy?: boolean;
  kind?: SettingsDirtyGuardKind;
}

export type SettingsDirtyRegistry = Partial<
  Record<SettingsSectionId, SettingsSectionDirtyState>
>;

export interface SettingsDiscardDialogCopy {
  testId: string;
  title: string;
  description: string;
  cancelLabel: string;
  confirmLabel: string;
}

export type SettingsNavigationGuardDecision =
  | { action: 'allow' }
  | { action: 'block_busy' }
  | {
      action: 'confirm_discard';
      section: SettingsSectionId;
      kind: SettingsDirtyGuardKind;
      dialog: SettingsDiscardDialogCopy;
    };

export function getSettingsDiscardDialogCopy(
  kind: SettingsDirtyGuardKind,
): SettingsDiscardDialogCopy {
  switch (kind) {
    case 'security_recovery':
      return {
        testId: 'settings-security-recovery-discard-dialog',
        title: '尚未备份一次性备用恢复码',
        description:
          '尚未复制或下载恢复码，离开安全中心后将无法再次查看这些一次性备用恢复码。建议先返回保存。',
        cancelLabel: '返回保存',
        confirmLabel: '仍要离开',
      };
    case 'pending_autosave':
      return {
        testId: 'settings-unsaved-discard-dialog',
        title: '设置正在保存中，确定离开？',
        description:
          '当前分区仍有尚未同步至服务端的设置更改，立即离开可能导致修改未能落盘。建议稍候片刻待自动保存完成。',
        cancelLabel: '留在此页',
        confirmLabel: '仍要离开',
      };
    case 'unsaved_form':
      return {
        testId: 'settings-unsaved-discard-dialog',
        title: '放弃未保存的设置更改？',
        description:
          '当前分区存在尚未保存的修改，离开当前页面后这些更改将被丢弃。',
        cancelLabel: '继续编辑',
        confirmLabel: '放弃更改',
      };
    default:
      return {
        testId: 'settings-profile-discard-dialog',
        title: '放弃未保存的个人资料更改？',
        description:
          '你对个人资料所做的修改（含已上传待保存的头像或封面）尚未保存，离开当前页面后这些更改将被丢弃。',
        cancelLabel: '继续编辑',
        confirmLabel: '放弃更改',
      };
  }
}

export function resolveSettingsNavigationGuard(
  activeSection: SettingsSectionId | null,
  registry: SettingsDirtyRegistry,
): SettingsNavigationGuardDecision {
  if (!activeSection) {
    return { action: 'allow' };
  }
  const entry = registry[activeSection];
  if (!entry) {
    return { action: 'allow' };
  }
  if (entry.busy) {
    return { action: 'block_busy' };
  }
  if (entry.dirty) {
    const kind: SettingsDirtyGuardKind =
      entry.kind ??
      (activeSection === 'profile'
        ? 'profile'
        : activeSection === 'security'
          ? 'security_recovery'
          : 'pending_autosave');
    return {
      action: 'confirm_discard',
      section: activeSection,
      kind,
      dialog: getSettingsDiscardDialogCopy(kind),
    };
  }
  return { action: 'allow' };
}

export function shouldPromptBeforeUnload(
  activeSection: SettingsSectionId | null,
  registry: SettingsDirtyRegistry,
): boolean {
  const decision = resolveSettingsNavigationGuard(activeSection, registry);
  return decision.action !== 'allow';
}
