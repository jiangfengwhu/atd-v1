import {
  hasExplicitProfileUrlPrefix,
  inferDefaultProfileFieldType,
  isProfileLinkUrlItem,
  MAX_PROFILE_FIELD_VALUE_LENGTH,
  MAX_PROFILE_LINK_LABEL_LENGTH,
  MAX_PROFILE_LINKS,
  normalizeProfileLinkUrl,
  type ProfileFieldType,
  type ProfileLink,
  sanitizeProfileLinks,
} from '@shared/profile-links';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Bot,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  ImagePlus,
  Link2,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import * as React from 'react';
import type { AccountSecurityTab } from '@/components/AccountSecurityDialog';
import { AvatarBadge } from '@/components/AvatarBadge';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { FeaturedTagsManager } from '@/components/FeaturedTagsManager';
import { Badge } from '@/components/ui/badge';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  SettingsDialogBody,
  SettingsDialogContent,
} from '@/components/ui/dialog';
import { Input, Textarea } from '@/components/ui/input';
import type { ProfileLinkVerificationResult, UserProfile } from '@/lib/api';
import { ApiError, uploadImage } from '@/lib/apiClient';
import { getProfileEditorDirtyState } from '@/lib/profileEditorState';
import {
  buildPostSaveUnverifiedNotice,
  buildVerifySummaryNotice,
  type EditableProfileLinkRow,
  getFailedAddedOrModifiedLinks,
  getNormalizedProfileLinkKey,
  getProfileLinkFailureDiagnostic,
  isEditableLinkRowUnchanged,
  mergeVerificationDiagnosticsMap,
  mergeVerifiedLinksIntoDraft,
  type ProfileLinkNoticeState,
  syncSavedLinksPreservingKeys,
} from '@/lib/profileLinkDiagnostics';
import { updateProfile, verifyProfileLinks } from '@/lib/userApi';

const ImageCropDialog = React.lazy(() =>
  import('@/components/ImageCropDialog').then((m) => ({
    default: m.ImageCropDialog,
  })),
);

type EditableLinkRow = EditableProfileLinkRow;

function formatVerifiedAtShort(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function createLinkRowKey(): string {
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.randomUUID === 'function'
  ) {
    return crypto.randomUUID();
  }
  return `link-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function mapSavedLinkToEditableRow(item: ProfileLink): EditableLinkRow {
  const isUrl = isProfileLinkUrlItem(item);
  const resolvedType: ProfileFieldType = isUrl ? 'url' : 'text';
  return {
    key: createLinkRowKey(),
    label: item.label,
    url: item.url,
    type: resolvedType,
    typeLocked: true,
    savedUrl: item.url,
    savedType: resolvedType,
    verifiedAt: isUrl ? item.verifiedAt : undefined,
  };
}

export interface ProfileSettingsPanelProps {
  active: boolean;
  user: UserProfile | null;
  onUpdated: (user: UserProfile) => void;
  onLinksVerified?: (user: UserProfile) => void;
  onDirtyChange?: (dirty: boolean) => void;
  onBusyChange?: (busy: boolean) => void;
  onCancel?: () => void;
  onSaved?: (user: UserProfile) => void;
}

interface ProfileDialogProps {
  open: boolean;
  user: UserProfile | null;
  onOpenChange: (open: boolean) => void;
  onUpdated: (user: UserProfile) => void;
  onLinksVerified?: (user: UserProfile) => void;
  onOpenAccountSecurity?: (tab?: AccountSecurityTab) => void;
}

type PendingProfileDialogAction =
  { type: 'close' } | { type: 'account-security'; tab: AccountSecurityTab };

export function ProfileSettingsPanel({
  active,
  user,
  onUpdated,
  onLinksVerified,
  onDirtyChange,
  onBusyChange,
  onCancel,
  onSaved,
}: ProfileSettingsPanelProps) {
  const [nickname, setNickname] = React.useState(user?.nickname ?? '');
  const [bio, setBio] = React.useState(user?.bio ?? '');
  const [avatarUrl, setAvatarUrl] = React.useState(user?.avatarUrl ?? '');
  const [bannerUrl, setBannerUrl] = React.useState(user?.bannerUrl ?? '');
  const [bannerLoadFailed, setBannerLoadFailed] = React.useState(false);
  const [isBot, setIsBot] = React.useState(Boolean(user?.isBot));
  const [links, setLinks] = React.useState<EditableLinkRow[]>(() =>
    (user?.links ?? []).map(mapSavedLinkToEditableRow),
  );
  const [cropSrc, setCropSrc] = React.useState<string | null>(null);
  const [cropMode, setCropMode] = React.useState<'avatar' | 'banner'>('avatar');
  const [cropFileName, setCropFileName] = React.useState('avatar.png');
  const [uploadingAvatar, setUploadingAvatar] = React.useState(false);
  const [uploadingBanner, setUploadingBanner] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [verifyingLinks, setVerifyingLinks] = React.useState(false);
  const [verifyNotice, setVerifyNotice] =
    React.useState<ProfileLinkNoticeState | null>(null);
  const [diagnosticsByUrl, setDiagnosticsByUrl] = React.useState<
    Record<string, ProfileLinkVerificationResult>
  >({});
  const [postSavePendingClose, setPostSavePendingClose] = React.useState(false);
  const [copiedRelMe, setCopiedRelMe] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const lastSyncedRef = React.useRef<{
    active: boolean;
    userId: string | null;
  }>({
    active: false,
    userId: null,
  });

  React.useEffect(() => {
    if (!active) {
      lastSyncedRef.current = { active: false, userId: null };
      setVerifyNotice(null);
      setDiagnosticsByUrl({});
      setPostSavePendingClose(false);
      setCopiedRelMe(false);
      return;
    }

    if (!user) return;

    const shouldReset =
      !lastSyncedRef.current.active || lastSyncedRef.current.userId !== user.id;
    if (!shouldReset) return;

    lastSyncedRef.current = { active: true, userId: user.id };
    setNickname(user.nickname);
    setBio(user.bio ?? '');
    setAvatarUrl(user.avatarUrl ?? '');
    setBannerUrl(user.bannerUrl ?? '');
    setBannerLoadFailed(false);
    setIsBot(Boolean(user.isBot));
    setLinks((user.links ?? []).map(mapSavedLinkToEditableRow));
    setVerifyNotice(null);
    setDiagnosticsByUrl({});
    setPostSavePendingClose(false);
    setError(null);
  }, [active, user]);

  React.useEffect(() => {
    return () => {
      if (cropSrc) URL.revokeObjectURL(cropSrc);
    };
  }, [cropSrc]);

  const handleSelectImageFile = (
    target: 'avatar' | 'banner',
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    if (cropSrc) URL.revokeObjectURL(cropSrc);
    setCropMode(target);
    setCropFileName(
      file.name || (target === 'banner' ? 'banner.png' : 'avatar.png'),
    );
    setCropSrc(URL.createObjectURL(file));
    e.target.value = '';
  };

  const handleCroppedImage = async (croppedFile: File) => {
    const target = cropMode;
    if (target === 'banner') {
      setUploadingBanner(true);
    } else {
      setUploadingAvatar(true);
    }
    setError(null);
    try {
      const uploaded = await uploadImage(croppedFile);
      if (target === 'banner') {
        setBannerUrl(uploaded.url);
        setBannerLoadFailed(false);
      } else {
        setAvatarUrl(uploaded.url);
      }
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : target === 'banner'
            ? '封面上传失败'
            : '头像上传失败',
      );
    } finally {
      if (target === 'banner') {
        setUploadingBanner(false);
      } else {
        setUploadingAvatar(false);
      }
    }
  };

  const handleAddLink = () => {
    if (links.length >= MAX_PROFILE_LINKS) return;
    setLinks((prev) => [
      ...prev,
      {
        key: createLinkRowKey(),
        label: '',
        url: '',
        type: 'text',
        typeLocked: false,
      },
    ]);
    setError(null);
  };

  const handleUpdateLink = (
    key: string,
    field: 'label' | 'url',
    value: string,
  ) => {
    setLinks((prev) =>
      prev.map((row) => {
        if (row.key !== key) return row;
        if (field === 'url' && !row.typeLocked) {
          return {
            ...row,
            url: value,
            type: hasExplicitProfileUrlPrefix(value) ? 'url' : 'text',
          };
        }
        return { ...row, [field]: value };
      }),
    );
  };

  const handleUpdateLinkType = (key: string, nextType: ProfileFieldType) => {
    setLinks((prev) =>
      prev.map((row) =>
        row.key === key ? { ...row, type: nextType, typeLocked: true } : row,
      ),
    );
    setError(null);
  };

  const handleMoveLink = (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= links.length) return;
    setLinks((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(targetIndex, 0, moved);
      return next;
    });
  };

  const handleRemoveLink = (key: string) => {
    setLinks((prev) => prev.filter((row) => row.key !== key));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isDirty || busy) return;
    const trimmedNick = nickname.trim();
    const trimmedBio = bio.trim();
    if (trimmedNick.length < 1 || trimmedNick.length > 30) {
      setError('昵称长度需在 1 到 30 个字符之间');
      return;
    }
    if (trimmedBio.length > 200) {
      setError('个人简介不能超过 200 个字符');
      return;
    }

    const nonEmptyLinks = links.filter(
      (item) => item.label.trim() !== '' || item.url.trim() !== '',
    );
    const sanitized = sanitizeProfileLinks(
      nonEmptyLinks.map((item) => ({
        label: item.label,
        url: item.url,
        type: item.type ?? inferDefaultProfileFieldType(item.url),
      })),
    );
    if (!sanitized.ok) {
      setError(sanitized.error);
      return;
    }

    const prevSavedLinks = user?.links ?? [];
    setSaving(true);
    setError(null);
    try {
      const res = await updateProfile({
        nickname: trimmedNick,
        bio: trimmedBio,
        avatarUrl,
        bannerUrl,
        links: sanitized.links,
        isBot,
      });
      const savedLinks = res.user.links ?? [];
      setNickname(res.user.nickname);
      setBio(res.user.bio ?? '');
      setAvatarUrl(res.user.avatarUrl ?? '');
      setBannerUrl(res.user.bannerUrl ?? '');
      setBannerLoadFailed(false);
      setIsBot(Boolean(res.user.isBot));
      setLinks((prev) =>
        syncSavedLinksPreservingKeys(prev, savedLinks, createLinkRowKey),
      );
      setDiagnosticsByUrl((prev) =>
        mergeVerificationDiagnosticsMap(prev, res.verificationResults),
      );

      const failedNewOrModified = getFailedAddedOrModifiedLinks(
        prevSavedLinks,
        savedLinks,
        res.verificationResults,
      );
      onUpdated(res.user);

      if (failedNewOrModified.length > 0) {
        const savedUrlCount = savedLinks.filter((item) =>
          isProfileLinkUrlItem(item),
        ).length;
        const verifiedCount =
          res.summary?.verified ??
          savedLinks.filter(
            (item) => isProfileLinkUrlItem(item) && Boolean(item.verifiedAt),
          ).length;
        setVerifyNotice(
          buildPostSaveUnverifiedNotice(
            failedNewOrModified.length,
            verifiedCount,
            res.summary?.total ?? savedUrlCount,
          ),
        );
        setPostSavePendingClose(true);
      } else {
        setPostSavePendingClose(false);
        setVerifyNotice(
          res.summary && res.summary.total > 0 && res.summary.unverified === 0
            ? buildVerifySummaryNotice(res.summary)
            : null,
        );
        onSaved?.(res.user);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '修改失败');
    } finally {
      setSaving(false);
    }
  };

  const handleVerifyLinks = async () => {
    const savedUrlCount = (user?.links ?? []).filter((item) =>
      isProfileLinkUrlItem(item),
    ).length;
    if (verifyingLinks || saving || savedUrlCount === 0) return;
    setVerifyingLinks(true);
    setError(null);
    setVerifyNotice(null);
    try {
      const res = await verifyProfileLinks();
      (onLinksVerified ?? onUpdated)(res.user);
      setLinks((prev) =>
        mergeVerifiedLinksIntoDraft(prev, res.user.links ?? []),
      );
      setDiagnosticsByUrl((prev) =>
        mergeVerificationDiagnosticsMap(prev, res.verificationResults),
      );
      setVerifyNotice(buildVerifySummaryNotice(res.summary));
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : '外链验证失败，请稍后重试',
      );
    } finally {
      setVerifyingLinks(false);
    }
  };

  const profileOrigin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : '';
  const relMeProfileUrl = user?.id
    ? `${profileOrigin}/users/${encodeURIComponent(user.id)}`
    : '';
  const relMeSnippet = relMeProfileUrl
    ? `<a rel="me" href="${relMeProfileUrl}">${user?.nickname || '我的主页'}</a>`
    : '';

  const handleCopyRelMeSnippet = async () => {
    if (!relMeSnippet) return;
    try {
      await navigator.clipboard.writeText(relMeSnippet);
      setCopiedRelMe(true);
      window.setTimeout(() => setCopiedRelMe(false), 2000);
    } catch {
      setError('复制失败，请手动选中代码复制');
    }
  };

  const hasSavedLinks = (user?.links ?? []).some((item) =>
    isProfileLinkUrlItem(item),
  );
  const busy = saving || uploadingAvatar || uploadingBanner || verifyingLinks;
  const { isDirty, hasMediaChanges } = React.useMemo(
    () =>
      getProfileEditorDirtyState(user, {
        nickname,
        bio,
        avatarUrl,
        bannerUrl,
        links,
        isBot,
      }),
    [user, nickname, bio, avatarUrl, bannerUrl, links, isBot],
  );

  React.useEffect(() => {
    onDirtyChange?.(active && isDirty);
    return () => {
      onDirtyChange?.(false);
    };
  }, [active, isDirty, onDirtyChange]);

  React.useEffect(() => {
    onBusyChange?.(active && busy);
    return () => {
      onBusyChange?.(false);
    };
  }, [active, busy, onBusyChange]);

  React.useEffect(() => {
    if (!active || (!isDirty && !busy)) return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [active, isDirty, busy]);

  const handleDiscardChanges = () => {
    if (!user || busy) return;
    setNickname(user.nickname);
    setBio(user.bio ?? '');
    setAvatarUrl(user.avatarUrl ?? '');
    setBannerUrl(user.bannerUrl ?? '');
    setBannerLoadFailed(false);
    setIsBot(Boolean(user.isBot));
    setLinks((user.links ?? []).map(mapSavedLinkToEditableRow));
    setPostSavePendingClose(false);
    setError(null);
  };

  return (
    <>
      <form onSubmit={handleSave} className="space-y-4">
        {/* Banner Preview & Controls */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-ink-secondary">
              主页封面（3:1）
            </span>
            <div className="flex items-center gap-2">
              <label
                data-testid="profile-dialog-banner-upload"
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-line-strong bg-surface px-3 py-1 text-xs font-semibold text-ink-secondary shadow-sm transition hover:bg-surface-muted hover:text-ink-primary"
              >
                {uploadingBanner ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ImagePlus className="h-3.5 w-3.5" />
                )}
                <span>
                  {uploadingBanner
                    ? '上传中...'
                    : bannerUrl
                      ? '更换封面'
                      : '上传封面'}
                </span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  onChange={(e) => handleSelectImageFile('banner', e)}
                  disabled={uploadingBanner}
                  className="sr-only"
                />
              </label>
              {bannerUrl && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  data-testid="profile-dialog-banner-remove"
                  onClick={() => {
                    setBannerUrl('');
                    setBannerLoadFailed(false);
                  }}
                  disabled={uploadingBanner}
                  className="h-7 px-2.5 text-xs text-danger-fg hover:text-danger-fg"
                >
                  <X className="h-3.5 w-3.5" />
                  移除封面
                </Button>
              )}
            </div>
          </div>
          <div className="relative aspect-[3/1] w-full overflow-hidden rounded-xl border border-line-subtle bg-gradient-to-r from-surface-muted via-accent-soft to-surface-muted">
            {bannerUrl && !bannerLoadFailed ? (
              <img
                src={bannerUrl}
                alt="主页封面预览"
                className="h-full w-full object-cover"
                onError={() => setBannerLoadFailed(true)}
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-xs text-ink-muted">
                默认渐变封面 · 建议 1500×500（3:1），不超过 2MB
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-4">
          <AvatarBadge
            nickname={nickname || user?.nickname || 'U'}
            seed={user?.avatarSeed || 'seed'}
            avatarUrl={avatarUrl}
            size="xl"
          />
          <div className="space-y-1.5">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-line-strong bg-surface px-3.5 py-1.5 text-xs font-semibold text-ink-secondary shadow-sm transition hover:bg-surface-muted hover:text-ink-primary">
              {uploadingAvatar ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Camera className="h-3.5 w-3.5" />
              )}
              <span>{uploadingAvatar ? '上传中...' : '更换头像'}</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                onChange={(e) => handleSelectImageFile('avatar', e)}
                disabled={uploadingAvatar}
                className="sr-only"
              />
            </label>
            <p className="text-[11px] text-ink-muted">
              支持裁剪为圆形头像，大小不超过 2MB
            </p>
          </div>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="profile-nickname"
            className="text-xs font-semibold text-ink-secondary"
          >
            展示昵称
          </label>
          <Input
            id="profile-nickname"
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
            maxLength={30}
            placeholder="输入新昵称"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="profile-bio"
            className="text-xs font-semibold text-ink-secondary"
          >
            个人简介
          </label>
          <Textarea
            id="profile-bio"
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            maxLength={200}
            rows={3}
            placeholder="写一句自我介绍、兴趣爱好或生活签名..."
            className="min-h-[84px]"
          />
          <p className="text-right text-[11px] text-ink-muted">
            {bio.trim().length}/200
          </p>
        </div>

        {/* Automated Bot Account Toggle */}
        <div className="rounded-xl border border-line-subtle bg-surface-subtle p-3">
          <label
            htmlFor="profile-is-bot"
            className="flex cursor-pointer items-start justify-between gap-3"
          >
            <div className="min-w-0 space-y-0.5">
              <div className="flex items-center gap-1.5">
                <Bot className="h-3.5 w-3.5 shrink-0 text-ink-muted" />
                <span className="text-xs font-semibold text-ink-primary">
                  这是一个自动化（机器人）账号
                </span>
              </div>
              <p className="text-[11px] leading-relaxed text-ink-muted">
                开启后将在个人主页、动态流、悬浮名片和搜索结果昵称旁显示「机器人」徽章，帮助社区成员识别自动化发布的账号。
              </p>
            </div>
            <input
              id="profile-is-bot"
              type="checkbox"
              data-testid="profile-dialog-is-bot-toggle"
              checked={isBot}
              onChange={(e) => setIsBot(e.target.checked)}
              disabled={busy}
              className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer rounded border-line-strong accent-accent"
            />
          </label>
        </div>

        {/* Custom Profile Fields (Mixed Plain Text & External Links) */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Link2 className="h-3.5 w-3.5 text-ink-muted" />
              <span className="text-xs font-semibold text-ink-secondary">
                自定义资料字段
              </span>
              <span className="text-[11px] text-ink-muted tabular-nums">
                {links.length}/{MAX_PROFILE_LINKS}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              {hasSavedLinks && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  data-testid="profile-dialog-verify-links"
                  onClick={() => {
                    void handleVerifyLinks();
                  }}
                  disabled={busy}
                  className="h-7 gap-1 px-2.5 text-xs"
                >
                  {verifyingLinks ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="h-3.5 w-3.5" />
                  )}
                  {verifyingLinks ? '验证中...' : '重新验证'}
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                variant="outline"
                data-testid="profile-dialog-add-link"
                onClick={handleAddLink}
                disabled={links.length >= MAX_PROFILE_LINKS || busy}
                className="h-7 gap-1 px-2.5 text-xs"
              >
                <Plus className="h-3.5 w-3.5" />
                添加字段
              </Button>
            </div>
          </div>

          {verifyNotice && (
            <Banner
              variant={verifyNotice.tone === 'success' ? 'success' : 'warning'}
              data-testid="profile-dialog-verify-notice"
              className="rounded-lg px-2.5 py-1.5 text-[11px] font-normal leading-relaxed"
            >
              {verifyNotice.message}
            </Banner>
          )}

          {links.length === 0 ? (
            <p className="rounded-xl border border-dashed border-line-subtle bg-surface-subtle px-3 py-2.5 text-xs text-ink-muted">
              可添加最多 {MAX_PROFILE_LINKS}{' '}
              组自定义资料字段（支持所在地、代词、技术栈等纯文本，或博客、GitHub
              等 http/https 外链），按顺序展示在个人主页。
            </p>
          ) : (
            <div className="space-y-2" data-testid="profile-dialog-links">
              {links.map((row, index) => {
                const trimmedVal = row.url.trim();
                const rowType: ProfileFieldType =
                  row.type ?? inferDefaultProfileFieldType(trimmedVal);
                const isPlainTextType = rowType === 'text';
                const urlCheck =
                  !isPlainTextType && trimmedVal.length > 0
                    ? normalizeProfileLinkUrl(trimmedVal)
                    : null;
                const isValidUrlValue = Boolean(urlCheck?.ok);
                const urlUnchanged = isEditableLinkRowUnchanged(row);
                const isVerified =
                  isValidUrlValue && urlUnchanged && Boolean(row.verifiedAt);
                const savedUrlKey = row.savedUrl
                  ? getNormalizedProfileLinkKey(row.savedUrl)
                  : null;
                const rowDiagnosticResult =
                  isValidUrlValue && urlUnchanged && !isVerified && savedUrlKey
                    ? diagnosticsByUrl[savedUrlKey]
                    : undefined;
                const diagnostic = rowDiagnosticResult?.failureCode
                  ? getProfileLinkFailureDiagnostic(
                      rowDiagnosticResult.failureCode,
                      rowDiagnosticResult.httpStatus,
                    )
                  : null;
                return (
                  <div
                    key={row.key}
                    className={
                      diagnostic
                        ? 'rounded-xl border border-warning-border/60 bg-surface-subtle p-2.5 space-y-2'
                        : 'rounded-xl border border-line-subtle bg-surface-subtle p-2.5 space-y-2'
                    }
                  >
                    <div className="flex items-center gap-2">
                      <Input
                        value={row.label}
                        onChange={(e) =>
                          handleUpdateLink(row.key, 'label', e.target.value)
                        }
                        maxLength={MAX_PROFILE_LINK_LABEL_LENGTH}
                        placeholder="标签（如 所在地、技术栈、GitHub）"
                        aria-label={`自定义字段 ${index + 1} 标签`}
                        className="h-8 flex-1 text-xs"
                      />
                      <div className="flex items-center gap-0.5 shrink-0">
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          aria-label={`上移字段 ${index + 1}`}
                          disabled={index === 0}
                          onClick={() => handleMoveLink(index, -1)}
                          className="h-7 w-7 text-ink-muted hover:text-ink-primary"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          aria-label={`下移字段 ${index + 1}`}
                          disabled={index === links.length - 1}
                          onClick={() => handleMoveLink(index, 1)}
                          className="h-7 w-7 text-ink-muted hover:text-ink-primary"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          aria-label={`删除字段 ${index + 1}`}
                          onClick={() => handleRemoveLink(row.key)}
                          className="h-7 w-7 text-ink-muted hover:text-danger-fg"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                    <Input
                      value={row.url}
                      onChange={(e) =>
                        handleUpdateLink(row.key, 'url', e.target.value)
                      }
                      maxLength={MAX_PROFILE_FIELD_VALUE_LENGTH}
                      placeholder={
                        isPlainTextType
                          ? '纯文本内容（如 上海 / Node.js / v2.0）'
                          : '外链地址（如 https://example.com 或 github.com/alice）'
                      }
                      aria-label={`自定义字段 ${index + 1} 内容`}
                      className="h-8 text-xs"
                    />
                    <div className="space-y-1.5 text-[11px]">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div
                          data-testid={`profile-dialog-link-type-${index}`}
                          className="inline-flex items-center rounded-full border border-line-subtle bg-surface p-0.5"
                        >
                          <button
                            type="button"
                            data-testid={`profile-dialog-link-type-text-${index}`}
                            aria-label={`字段 ${index + 1} 设为纯文本`}
                            aria-pressed={isPlainTextType}
                            disabled={busy}
                            onClick={() =>
                              handleUpdateLinkType(row.key, 'text')
                            }
                            className={
                              isPlainTextType
                                ? 'rounded-full bg-accent px-2 py-0.5 text-[11px] font-medium text-accent-foreground transition'
                                : 'rounded-full px-2 py-0.5 text-[11px] text-ink-muted transition hover:text-ink-primary'
                            }
                          >
                            纯文本
                          </button>
                          <button
                            type="button"
                            data-testid={`profile-dialog-link-type-url-${index}`}
                            aria-label={`字段 ${index + 1} 设为外链`}
                            aria-pressed={!isPlainTextType}
                            disabled={busy}
                            onClick={() => handleUpdateLinkType(row.key, 'url')}
                            className={
                              !isPlainTextType
                                ? 'rounded-full bg-accent px-2 py-0.5 text-[11px] font-medium text-accent-foreground transition'
                                : 'rounded-full px-2 py-0.5 text-[11px] text-ink-muted transition hover:text-ink-primary'
                            }
                          >
                            外链
                          </button>
                        </div>
                        {isPlainTextType ? (
                          <span
                            data-testid={`profile-dialog-link-status-${index}`}
                            className="inline-flex items-center rounded-full border border-line-subtle bg-surface px-2 py-0.5 text-ink-muted"
                          >
                            纯文本字段
                          </span>
                        ) : trimmedVal.length === 0 ? (
                          <span
                            data-testid={`profile-dialog-link-status-${index}`}
                            className="inline-flex items-center rounded-full border border-line-subtle bg-surface px-2 py-0.5 text-ink-muted"
                          >
                            请输入外链地址
                          </span>
                        ) : !isValidUrlValue ? (
                          <Badge
                            variant="warning"
                            data-testid={`profile-dialog-link-status-${index}`}
                            className="px-2 font-medium"
                          >
                            <AlertCircle className="h-3 w-3 shrink-0" />
                            外链格式无效
                          </Badge>
                        ) : isVerified && row.verifiedAt ? (
                          <Badge
                            variant="success"
                            data-testid={`profile-dialog-link-status-${index}`}
                            title={`验证于 ${formatVerifiedAtShort(row.verifiedAt)}`}
                            className="px-2 font-medium"
                          >
                            <CheckCircle2 className="h-3 w-3 shrink-0" />
                            已验证
                          </Badge>
                        ) : urlUnchanged && diagnostic ? (
                          <Badge
                            variant="warning"
                            data-testid={`profile-dialog-link-status-${index}`}
                            className="px-2 font-medium"
                          >
                            <AlertCircle className="h-3 w-3 shrink-0" />
                            {diagnostic.title}
                          </Badge>
                        ) : urlUnchanged ? (
                          <span
                            data-testid={`profile-dialog-link-status-${index}`}
                            className="inline-flex items-center rounded-full border border-line-subtle bg-surface px-2 py-0.5 text-ink-muted"
                          >
                            未验证
                          </span>
                        ) : (
                          <span
                            data-testid={`profile-dialog-link-status-${index}`}
                            className="inline-flex items-center rounded-full border border-line-subtle bg-surface px-2 py-0.5 text-ink-muted"
                          >
                            保存后自动校验
                          </span>
                        )}
                      </div>
                      {diagnostic && (
                        <Banner
                          variant="warning"
                          role="status"
                          data-testid={`profile-dialog-link-diagnostic-${index}`}
                          className="rounded-lg px-2.5 py-1.5 text-[11px] font-normal leading-relaxed"
                        >
                          {diagnostic.suggestion}
                        </Banner>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {relMeSnippet && (
            <div
              data-testid="profile-dialog-rel-me-guide"
              className="rounded-xl border border-line-subtle bg-surface-subtle p-2.5 space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-ink-secondary">
                  外链归属验证（rel=&quot;me&quot;）
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  data-testid="profile-dialog-copy-rel-me"
                  onClick={() => {
                    void handleCopyRelMeSnippet();
                  }}
                  className="h-6 gap-1 px-2 text-[11px] text-ink-secondary hover:text-ink-primary"
                >
                  {copiedRelMe ? (
                    <>
                      <Check className="h-3 w-3 text-success-fg" />
                      已复制
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      复制代码
                    </>
                  )}
                </Button>
              </div>
              <p className="text-[11px] leading-relaxed text-ink-muted">
                在目标网页中加入以下回链代码，保存资料或点击「重新验证」即可点亮绿色已验证徽章：
              </p>
              <code className="block overflow-x-auto rounded-lg border border-line-subtle bg-surface px-2.5 py-1.5 font-mono text-[11px] text-ink-primary select-all">
                {relMeSnippet}
              </code>
            </div>
          )}
        </div>

        <FeaturedTagsManager
          active={active && Boolean(user)}
          userId={user?.id}
        />

        {error && (
          <p className="text-xs text-danger-fg" role="alert">
            {error}
          </p>
        )}

        {isDirty && (
          <Banner
            variant="warning"
            data-testid="profile-unsaved-notice"
            role="status"
            aria-live="polite"
            className="flex items-start gap-2 px-3 py-2 font-normal leading-relaxed"
          >
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              {hasMediaChanges
                ? '你有未保存的个人资料更改（含已上传待保存的头像或封面），点击「保存资料」后才会生效。'
                : '你有未保存的个人资料更改，点击「保存资料」后才会生效。'}
            </span>
          </Banner>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
          {isDirty && (
            <Button
              type="button"
              variant="outline"
              data-testid="profile-dialog-discard-changes"
              disabled={busy}
              onClick={handleDiscardChanges}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              放弃更改
            </Button>
          )}
          {onCancel && (
            <Button
              type="button"
              variant={postSavePendingClose ? 'outline' : 'ghost'}
              data-testid={
                postSavePendingClose
                  ? 'profile-dialog-close-after-save'
                  : 'profile-dialog-cancel'
              }
              disabled={busy}
              onClick={onCancel}
            >
              {postSavePendingClose ? '关闭' : '取消'}
            </Button>
          )}
          <Button
            type="submit"
            data-testid="profile-dialog-save"
            disabled={!isDirty || busy}
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            保存资料
          </Button>
        </div>
      </form>

      {Boolean(cropSrc) && (
        <React.Suspense fallback={null}>
          <ImageCropDialog
            open={Boolean(cropSrc)}
            imageSrc={cropSrc}
            mode={cropMode}
            fileName={cropFileName}
            onClose={() => {
              if (cropSrc) URL.revokeObjectURL(cropSrc);
              setCropSrc(null);
            }}
            onConfirm={handleCroppedImage}
          />
        </React.Suspense>
      )}
    </>
  );
}

export function ProfileDialog({
  open,
  user,
  onOpenChange,
  onUpdated,
  onLinksVerified,
  onOpenAccountSecurity,
}: ProfileDialogProps) {
  const [isDirty, setIsDirty] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [pendingAction, setPendingAction] =
    React.useState<PendingProfileDialogAction | null>(null);

  React.useEffect(() => {
    if (!open) {
      setIsDirty(false);
      setBusy(false);
      setPendingAction(null);
    }
  }, [open]);

  const requestAction = React.useCallback(
    (action: PendingProfileDialogAction) => {
      if (busy) return;
      if (isDirty) {
        setPendingAction(action);
        return;
      }
      onOpenChange(false);
      if (action.type === 'account-security') {
        onOpenAccountSecurity?.(action.tab);
      }
    },
    [busy, isDirty, onOpenChange, onOpenAccountSecurity],
  );

  const handleOpenChange = React.useCallback(
    (nextOpen: boolean) => {
      if (!nextOpen) {
        requestAction({ type: 'close' });
        return;
      }
      onOpenChange(true);
    },
    [requestAction, onOpenChange],
  );

  const handleConfirmDiscard = React.useCallback(() => {
    const action = pendingAction;
    setPendingAction(null);
    setIsDirty(false);
    onOpenChange(false);
    if (action?.type === 'account-security') {
      onOpenAccountSecurity?.(action.tab);
    }
  }, [pendingAction, onOpenChange, onOpenAccountSecurity]);

  return (
    <>
      <Dialog open={open} onOpenChange={handleOpenChange}>
        <SettingsDialogContent
          data-testid="profile-dialog"
          hideClose={busy}
          className="sm:max-w-lg"
          onPointerDownOutside={(event) => {
            if (busy || pendingAction !== null) {
              event.preventDefault();
              return;
            }
            if (isDirty) {
              event.preventDefault();
              setPendingAction({ type: 'close' });
            }
          }}
          onEscapeKeyDown={(event) => {
            if (busy || pendingAction !== null) {
              event.preventDefault();
              return;
            }
            if (isDirty) {
              event.preventDefault();
              setPendingAction({ type: 'close' });
            }
          }}
        >
          <DialogHeader className="shrink-0 pr-8">
            <div className="mb-1 inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-accent text-accent-foreground">
              <UserCheck className="h-5 w-5" />
            </div>
            <DialogTitle>个人资料设置</DialogTitle>
            <DialogDescription className="flex flex-wrap items-center justify-between gap-2">
              <span className="truncate">{user?.email}</span>
              {onOpenAccountSecurity && (
                <button
                  type="button"
                  data-testid="profile-dialog-account-security-btn"
                  disabled={busy}
                  onClick={() => {
                    requestAction({ type: 'account-security', tab: 'email' });
                  }}
                  className="inline-flex items-center gap-1 rounded-full border border-line-strong bg-surface-muted px-2.5 py-0.5 text-[11px] font-semibold text-ink-primary transition hover:bg-surface disabled:pointer-events-none disabled:opacity-50"
                >
                  <ShieldCheck className="h-3 w-3 text-accent-text" />
                  账号与安全
                </button>
              )}
            </DialogDescription>
          </DialogHeader>

          <SettingsDialogBody className="mt-4">
            <ProfileSettingsPanel
              active={open}
              user={user}
              onUpdated={onUpdated}
              onLinksVerified={onLinksVerified ?? onUpdated}
              onDirtyChange={setIsDirty}
              onBusyChange={setBusy}
              onCancel={() => requestAction({ type: 'close' })}
              onSaved={() => {
                setPendingAction(null);
                setIsDirty(false);
                onOpenChange(false);
              }}
            />
          </SettingsDialogBody>
        </SettingsDialogContent>
      </Dialog>

      <ConfirmDialog
        open={pendingAction !== null}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            setPendingAction(null);
          }
        }}
        testId="profile-dialog-discard-confirm"
        title="放弃未保存的个人资料更改？"
        description={
          pendingAction?.type === 'account-security'
            ? '你对个人资料所做的修改（含已上传待保存的头像或封面）尚未保存，前往「账号与安全」后当前更改将被丢弃。'
            : '你对个人资料所做的修改（含已上传待保存的头像或封面）尚未保存，关闭弹窗后当前更改将被丢弃。'
        }
        cancelLabel="继续编辑"
        confirmLabel="放弃更改"
        variant="destructive"
        onConfirm={handleConfirmDiscard}
      />
    </>
  );
}
