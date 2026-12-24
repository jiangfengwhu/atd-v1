import {
  MAX_PROFILE_LINK_LABEL_LENGTH,
  MAX_PROFILE_LINK_URL_LENGTH,
  MAX_PROFILE_LINKS,
  sanitizeProfileLinks,
} from '@shared/profile-links';
import {
  ArrowDown,
  ArrowUp,
  Camera,
  ImagePlus,
  Link2,
  Loader2,
  Plus,
  ShieldCheck,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import * as React from 'react';
import type { AccountSecurityTab } from '@/components/AccountSecurityDialog';
import { AvatarBadge } from '@/components/AvatarBadge';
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
import { ApiError, api, type UserProfile } from '@/lib/api';

const ImageCropDialog = React.lazy(() =>
  import('@/components/ImageCropDialog').then((m) => ({
    default: m.ImageCropDialog,
  })),
);

interface EditableLinkRow {
  key: string;
  label: string;
  url: string;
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

interface ProfileDialogProps {
  open: boolean;
  user: UserProfile | null;
  onOpenChange: (open: boolean) => void;
  onUpdated: (user: UserProfile) => void;
  onOpenAccountSecurity?: (tab?: AccountSecurityTab) => void;
}

export function ProfileDialog({
  open,
  user,
  onOpenChange,
  onUpdated,
  onOpenAccountSecurity,
}: ProfileDialogProps) {
  const [nickname, setNickname] = React.useState(user?.nickname ?? '');
  const [bio, setBio] = React.useState(user?.bio ?? '');
  const [avatarUrl, setAvatarUrl] = React.useState(user?.avatarUrl ?? '');
  const [bannerUrl, setBannerUrl] = React.useState(user?.bannerUrl ?? '');
  const [bannerLoadFailed, setBannerLoadFailed] = React.useState(false);
  const [links, setLinks] = React.useState<EditableLinkRow[]>(() =>
    (user?.links ?? []).map((item) => ({
      key: createLinkRowKey(),
      label: item.label,
      url: item.url,
    })),
  );
  const [cropSrc, setCropSrc] = React.useState<string | null>(null);
  const [cropMode, setCropMode] = React.useState<'avatar' | 'banner'>('avatar');
  const [cropFileName, setCropFileName] = React.useState('avatar.png');
  const [uploadingAvatar, setUploadingAvatar] = React.useState(false);
  const [uploadingBanner, setUploadingBanner] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open && user) {
      setNickname(user.nickname);
      setBio(user.bio ?? '');
      setAvatarUrl(user.avatarUrl ?? '');
      setBannerUrl(user.bannerUrl ?? '');
      setBannerLoadFailed(false);
      setLinks(
        (user.links ?? []).map((item) => ({
          key: createLinkRowKey(),
          label: item.label,
          url: item.url,
        })),
      );
      setError(null);
    }
  }, [open, user]);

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
      const uploaded = await api.uploadImage(croppedFile);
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
      { key: createLinkRowKey(), label: '', url: '' },
    ]);
    setError(null);
  };

  const handleUpdateLink = (
    key: string,
    field: 'label' | 'url',
    value: string,
  ) => {
    setLinks((prev) =>
      prev.map((row) => (row.key === key ? { ...row, [field]: value } : row)),
    );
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
      nonEmptyLinks.map((item) => ({ label: item.label, url: item.url })),
    );
    if (!sanitized.ok) {
      setError(sanitized.error);
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const res = await api.updateProfile({
        nickname: trimmedNick,
        bio: trimmedBio,
        avatarUrl,
        bannerUrl,
        links: sanitized.links,
      });
      onUpdated(res.user);
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '修改失败');
    } finally {
      setSaving(false);
    }
  };

  const busy = saving || uploadingAvatar || uploadingBanner;

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <SettingsDialogContent
          data-testid="profile-dialog"
          className="sm:max-w-lg"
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
                  onClick={() => {
                    onOpenChange(false);
                    onOpenAccountSecurity('email');
                  }}
                  className="inline-flex items-center gap-1 rounded-full border border-line-strong bg-surface-muted px-2.5 py-0.5 text-[11px] font-semibold text-ink-primary transition hover:bg-surface"
                >
                  <ShieldCheck className="h-3 w-3 text-accent-text" />
                  账号与安全
                </button>
              )}
            </DialogDescription>
          </DialogHeader>

          <SettingsDialogBody className="mt-4">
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

              {/* Structured External Links */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <Link2 className="h-3.5 w-3.5 text-ink-muted" />
                    <span className="text-xs font-semibold text-ink-secondary">
                      外部链接
                    </span>
                    <span className="text-[11px] text-ink-muted tabular-nums">
                      {links.length}/{MAX_PROFILE_LINKS}
                    </span>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    data-testid="profile-dialog-add-link"
                    onClick={handleAddLink}
                    disabled={links.length >= MAX_PROFILE_LINKS}
                    className="h-7 gap-1 px-2.5 text-xs"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    添加链接
                  </Button>
                </div>

                {links.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-line-subtle bg-surface-subtle px-3 py-2.5 text-xs text-ink-muted">
                    可添加最多 {MAX_PROFILE_LINKS}{' '}
                    个常用外链（如博客、GitHub、作品集），按顺序展示在个人主页。
                  </p>
                ) : (
                  <div className="space-y-2" data-testid="profile-dialog-links">
                    {links.map((row, index) => (
                      <div
                        key={row.key}
                        className="rounded-xl border border-line-subtle bg-surface-subtle p-2.5 space-y-2"
                      >
                        <div className="flex items-center gap-2">
                          <Input
                            value={row.label}
                            onChange={(e) =>
                              handleUpdateLink(row.key, 'label', e.target.value)
                            }
                            maxLength={MAX_PROFILE_LINK_LABEL_LENGTH}
                            placeholder="名称（如 GitHub、个人博客）"
                            aria-label={`外部链接 ${index + 1} 名称`}
                            className="h-8 flex-1 text-xs"
                          />
                          <div className="flex items-center gap-0.5 shrink-0">
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              aria-label={`上移链接 ${index + 1}`}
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
                              aria-label={`下移链接 ${index + 1}`}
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
                              aria-label={`删除链接 ${index + 1}`}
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
                          maxLength={MAX_PROFILE_LINK_URL_LENGTH}
                          placeholder="https://example.com"
                          aria-label={`外部链接 ${index + 1} 地址`}
                          className="h-8 text-xs"
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {error && (
                <p className="text-xs text-danger-fg" role="alert">
                  {error}
                </p>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => onOpenChange(false)}
                >
                  取消
                </Button>
                <Button type="submit" disabled={busy}>
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  保存资料
                </Button>
              </div>
            </form>
          </SettingsDialogBody>
        </SettingsDialogContent>
      </Dialog>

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
