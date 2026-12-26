import {
  Check,
  Copy,
  Download,
  Loader2,
  Lock,
  QrCode,
  Share2,
} from 'lucide-react';
import * as React from 'react';
import { AvatarBadge } from '@/components/AvatarBadge';
import { OfficialBadge } from '@/components/OfficialBadge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { ShowToastFn } from '@/components/ui/toast';
import type { PublicUserProfile } from '@/lib/apiTypes';
import { copyTextToClipboard } from '@/lib/clipboard';
import {
  buildProfileCardFilename,
  buildProfileShareUrl,
  buildQrSvgPath,
  executeProfileNativeShare,
  exportProfileQrCardBlob,
  formatProfileHandleLabel,
  generateQrMatrix,
  PROFILE_QR_CARD_THEMES,
  type ProfileQrCardTheme,
  triggerBlobDownload,
  truncateProfileCardBio,
} from '@/lib/profileQrCard';
import { cn } from '@/lib/utils';

export interface ProfileQrShareDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  profile: PublicUserProfile;
  onToast?: ShowToastFn;
}

const THEME_OPTIONS: readonly ProfileQrCardTheme[] = [
  'light',
  'dark',
  'gradient',
];

export function ProfileQrShareDialog({
  open,
  onOpenChange,
  profile,
  onToast,
}: ProfileQrShareDialogProps) {
  const [theme, setTheme] = React.useState<ProfileQrCardTheme>('light');
  const [copied, setCopied] = React.useState(false);
  const [downloading, setDownloading] = React.useState(false);
  const [sharing, setSharing] = React.useState(false);
  const copiedTimerRef = React.useRef<number | null>(null);
  const mountedRef = React.useRef(true);

  React.useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current);
        copiedTimerRef.current = null;
      }
    };
  }, []);

  const shareUrl = React.useMemo(
    () => buildProfileShareUrl(profile.id),
    [profile.id],
  );

  const qrData = React.useMemo(() => {
    const matrix = generateQrMatrix(shareUrl);
    return {
      matrix,
      viewBoxSize: matrix.size + matrix.quietZone * 2,
      path: buildQrSvgPath(matrix),
    };
  }, [shareUrl]);

  const handleLabel = React.useMemo(
    () => formatProfileHandleLabel(profile),
    [profile],
  );

  const bioPreview = React.useMemo(
    () => truncateProfileCardBio(profile.bio, 72),
    [profile.bio],
  );

  const displayUrl = React.useMemo(
    () => shareUrl.replace(/^https?:\/\//i, ''),
    [shareUrl],
  );

  const markCopied = React.useCallback(() => {
    if (!mountedRef.current) return;
    setCopied(true);
    if (copiedTimerRef.current !== null) {
      window.clearTimeout(copiedTimerRef.current);
    }
    copiedTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current) {
        setCopied(false);
      }
      copiedTimerRef.current = null;
    }, 2000);
  }, []);

  const handleCopyLink = React.useCallback(async () => {
    const ok = await copyTextToClipboard(shareUrl);
    if (ok) {
      markCopied();
      onToast?.('已复制主页链接', 'success');
    } else {
      onToast?.('复制链接失败，请检查浏览器剪贴板权限后重试', 'error');
    }
  }, [markCopied, onToast, shareUrl]);

  const handleDownloadPng = React.useCallback(async () => {
    if (downloading) return;
    setDownloading(true);
    try {
      const blob = await exportProfileQrCardBlob(profile, { theme });
      triggerBlobDownload(blob, buildProfileCardFilename(profile));
      onToast?.('已保存主页二维码名片', 'success');
    } catch {
      onToast?.('导出名片图片失败，请稍后重试', 'error');
    } finally {
      if (mountedRef.current) {
        setDownloading(false);
      }
    }
  }, [downloading, onToast, profile, theme]);

  const handleNativeShare = React.useCallback(async () => {
    if (sharing) return;
    setSharing(true);
    try {
      const nativeShare =
        typeof navigator !== 'undefined' &&
        typeof navigator.share === 'function'
          ? (data: ShareData) => navigator.share(data)
          : null;
      const canShare =
        typeof navigator !== 'undefined' &&
        typeof navigator.canShare === 'function'
          ? (data: ShareData) => navigator.canShare(data)
          : null;

      const result = await executeProfileNativeShare({
        profile,
        shareUrl,
        createCardBlob: () => exportProfileQrCardBlob(profile, { theme }),
        nativeShare,
        canShare,
        copyText: (text) => copyTextToClipboard(text),
      });

      if (result.status === 'shared') {
        onToast?.('已完成分享', 'success');
      } else if (result.status === 'fallback_copied') {
        markCopied();
        onToast?.('已复制主页链接，可粘贴分享给其他应用', 'success');
      } else if (result.status === 'failed') {
        onToast?.('分享失败，无法写入剪贴板，请检查浏览器权限后重试', 'error');
      }
    } finally {
      if (mountedRef.current) {
        setSharing(false);
      }
    }
  }, [markCopied, onToast, profile, shareUrl, sharing, theme]);

  const themeConfig = PROFILE_QR_CARD_THEMES[theme];
  const cardSurfaceStyle: React.CSSProperties = {
    backgroundImage: `linear-gradient(135deg, ${themeConfig.cardBgStart}, ${themeConfig.cardBgEnd})`,
    borderColor: themeConfig.cardBorder,
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        data-testid="profile-qr-share-dialog"
        mobileLayout="drawer"
        className="sm:max-w-md"
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <QrCode className="h-5 w-5 text-accent-text" />
            <span>分享主页二维码</span>
          </DialogTitle>
          <DialogDescription>
            扫描二维码即可直达个人主页，也可保存名片图片或复制链接分享。
          </DialogDescription>
        </DialogHeader>

        <div className="mt-4 space-y-4">
          {/* 配色切换 */}
          <fieldset
            aria-label="选择名片配色"
            className="m-0 grid grid-cols-3 gap-2 border-0 p-0"
          >
            {THEME_OPTIONS.map((option) => {
              const cfg = PROFILE_QR_CARD_THEMES[option];
              const active = theme === option;
              return (
                <button
                  key={option}
                  type="button"
                  data-testid={`profile-qr-theme-${option}`}
                  aria-pressed={active}
                  onClick={() => setTheme(option)}
                  className={cn(
                    'flex items-center justify-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition',
                    active
                      ? 'border-accent bg-accent-soft text-accent-text shadow-sm'
                      : 'border-line-subtle bg-surface-subtle text-ink-secondary hover:bg-surface-muted hover:text-ink-primary',
                  )}
                >
                  <span
                    aria-hidden="true"
                    className="h-3 w-3 shrink-0 rounded-full border border-black/15"
                    style={{
                      backgroundImage: `linear-gradient(135deg, ${cfg.cardBgStart}, ${cfg.cardBgEnd})`,
                    }}
                  />
                  <span>{cfg.label}</span>
                </button>
              );
            })}
          </fieldset>

          {/* 名片预览 */}
          <div
            data-testid="profile-qr-card-preview"
            data-theme={theme}
            style={cardSurfaceStyle}
            className="mx-auto flex flex-col items-center rounded-3xl border px-5 py-6 text-center shadow-lg transition-all"
          >
            <AvatarBadge
              nickname={profile.nickname}
              seed={profile.avatarSeed}
              avatarUrl={profile.avatarUrl}
              size="lg"
              loading="eager"
              className="h-14 w-14 text-lg ring-2 ring-white/40"
            />

            <div className="mt-3 flex max-w-full items-center justify-center gap-1.5">
              <h3
                className="truncate text-lg font-bold tracking-tight"
                style={{ color: themeConfig.titleColor }}
              >
                {profile.nickname}
              </h3>
              {profile.isOfficial && (
                <OfficialBadge
                  label={profile.officialBadge || '官方'}
                  size="md"
                  className={theme === 'gradient' ? 'text-white' : undefined}
                />
              )}
            </div>

            <p
              className="mt-0.5 max-w-full truncate text-xs font-medium"
              style={{ color: themeConfig.subtitleColor }}
            >
              {handleLabel}
            </p>

            {bioPreview && (
              <p
                className="mt-2 line-clamp-2 max-w-[18rem] text-xs leading-relaxed"
                style={{ color: themeConfig.bioColor }}
              >
                {bioPreview}
              </p>
            )}

            {profile.isPrivate && (
              <div
                data-testid="profile-qr-private-hint"
                style={{
                  backgroundColor: themeConfig.noticeBg,
                  color: themeConfig.noticeText,
                }}
                className="mt-2.5 inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-medium"
              >
                <Lock className="h-3 w-3 shrink-0" />
                <span>私密账号，扫码后需申请关注</span>
              </div>
            )}

            <div
              style={{
                backgroundColor: themeConfig.qrBoxBg,
                borderColor: themeConfig.qrBoxBorder,
              }}
              className="mt-4 rounded-2xl border p-3 shadow-sm"
            >
              <svg
                data-testid="profile-qr-svg"
                role="img"
                aria-label={`${profile.nickname}的个人主页二维码`}
                viewBox={`0 0 ${qrData.viewBoxSize} ${qrData.viewBoxSize}`}
                shapeRendering="crispEdges"
                className="h-44 w-44"
              >
                <rect
                  width={qrData.viewBoxSize}
                  height={qrData.viewBoxSize}
                  fill={themeConfig.qrBackground}
                />
                <path d={qrData.path} fill={themeConfig.qrForeground} />
              </svg>
            </div>

            <p
              className="mt-3 text-xs font-semibold"
              style={{ color: themeConfig.footerColor }}
            >
              扫码访问个人主页
            </p>
            <p
              data-testid="profile-qr-share-url"
              className="mt-0.5 max-w-full truncate font-mono text-[11px]"
              style={{ color: themeConfig.urlColor }}
            >
              {displayUrl}
            </p>
          </div>

          {/* 主操作区 */}
          <div className="grid grid-cols-3 gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              data-testid="profile-qr-copy-link-btn"
              onClick={() => void handleCopyLink()}
              className="h-10 gap-1.5"
            >
              {copied ? (
                <Check className="h-4 w-4 text-success-fg" />
              ) : (
                <Copy className="h-4 w-4" />
              )}
              <span>{copied ? '已复制' : '复制链接'}</span>
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              data-testid="profile-qr-download-btn"
              disabled={downloading}
              onClick={() => void handleDownloadPng()}
              className="h-10 gap-1.5"
            >
              {downloading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              <span>{downloading ? '生成中...' : '保存图片'}</span>
            </Button>

            <Button
              type="button"
              variant="gradient"
              size="sm"
              data-testid="profile-qr-native-share-btn"
              disabled={sharing}
              onClick={() => void handleNativeShare()}
              className="h-10 gap-1.5"
            >
              {sharing ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Share2 className="h-4 w-4" />
              )}
              <span>系统分享</span>
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
