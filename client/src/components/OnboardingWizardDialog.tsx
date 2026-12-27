import {
  ArrowLeft,
  ArrowRight,
  Loader2,
  Sparkles,
  UserCheck,
  Users,
} from 'lucide-react';
import * as React from 'react';
import { AvatarBadge } from '@/components/AvatarBadge';
import { StarterPackSelector } from '@/components/StarterPackSelector';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input, Textarea } from '@/components/ui/input';
import type { ShowToastFn } from '@/components/ui/toast';
import type { UserProfile } from '@/lib/api';
import { ApiError } from '@/lib/apiClient';
import { updateProfile } from '@/lib/userApi';
import { cn } from '@/lib/utils';

interface OnboardingWizardDialogProps {
  open: boolean;
  user: UserProfile | null;
  initialStep?: 1 | 2;
  entrySource?: 'signup' | 'discover';
  onOpenChange: (open: boolean) => void;
  onProfileUpdated: (user: UserProfile) => void;
  onCompleted: (options: {
    followedCount: number;
    alreadyFollowingCount?: number;
    skippedCount?: number;
    switchToFollowing?: boolean;
  }) => void;
  onToast?: ShowToastFn;
}

export function OnboardingWizardDialog({
  open,
  user,
  initialStep = 1,
  entrySource = 'signup',
  onOpenChange,
  onProfileUpdated,
  onCompleted,
  onToast,
}: OnboardingWizardDialogProps) {
  const effectiveInitialStep: 1 | 2 =
    entrySource === 'discover' ? 2 : initialStep;
  const [step, setStep] = React.useState<1 | 2>(effectiveInitialStep);
  const [nickname, setNickname] = React.useState(user?.nickname ?? '');
  const [bio, setBio] = React.useState(user?.bio ?? '');
  const [savingProfile, setSavingProfile] = React.useState(false);
  const [profileError, setProfileError] = React.useState<string | null>(null);
  const wasOpenRef = React.useRef(false);

  React.useEffect(() => {
    if (open && !wasOpenRef.current && user) {
      setStep(effectiveInitialStep);
      setNickname(user.nickname);
      setBio(user.bio ?? '');
      setProfileError(null);
    }
    wasOpenRef.current = open;
  }, [open, user, effectiveInitialStep]);

  const handleSaveProfileAndNext = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const trimmedNick = nickname.trim();
    const trimmedBio = bio.trim();
    if (trimmedNick.length < 1 || trimmedNick.length > 30) {
      setProfileError('昵称长度需在 1 到 30 个字符之间');
      return;
    }
    if (trimmedBio.length > 200) {
      setProfileError('个人简介不能超过 200 个字符');
      return;
    }

    const unchanged =
      trimmedNick === user.nickname && trimmedBio === (user.bio ?? '');
    if (unchanged) {
      setStep(2);
      return;
    }

    setSavingProfile(true);
    setProfileError(null);
    try {
      const res = await updateProfile({
        nickname: trimmedNick,
        bio: trimmedBio,
      });
      onProfileUpdated(res.user);
      setStep(2);
    } catch (err) {
      setProfileError(
        err instanceof ApiError ? err.message : '保存资料失败，请稍后重试',
      );
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSkipAll = () => {
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        data-testid="onboarding-wizard-dialog"
        className={cn('max-h-dvh-90', step === 2 ? 'max-w-2xl' : 'max-w-md')}
      >
        <DialogHeader>
          <div className="mb-2 flex items-center justify-between pr-8">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-2.5 py-1 text-[11px] font-bold text-accent-text">
              <Sparkles className="h-3.5 w-3.5" />
              <span>
                {entrySource === 'discover'
                  ? '话题入门包'
                  : `新用户引导 · 第 ${step}/2 步`}
              </span>
            </div>
            {entrySource === 'signup' && (
              <button
                type="button"
                data-testid="onboarding-skip-all-btn"
                onClick={handleSkipAll}
                className="text-xs font-semibold text-ink-muted transition hover:text-ink-primary"
              >
                跳过引导
              </button>
            )}
          </div>

          <DialogTitle className="flex items-center gap-2 text-lg">
            {step === 1 ? (
              <>
                <UserCheck className="h-5 w-5 text-accent-text" />
                <span>欢迎加入社区，先完善个人名片</span>
              </>
            ) : (
              <>
                <Users className="h-5 w-5 text-accent-text" />
                <span>选择话题入门包，一键关注活跃创作者</span>
              </>
            )}
          </DialogTitle>
          <DialogDescription>
            {step === 1
              ? '设置一个容易记住的昵称与简介，方便社区朋友认识你（也可稍后在个人主页修改）。'
              : '按感兴趣的话题打包关注创作者，立刻点亮你的「我的关注」时间线。'}
          </DialogDescription>
        </DialogHeader>

        {/* Step progress bar */}
        {entrySource === 'signup' && (
          <div className="mt-3 grid grid-cols-2 gap-2">
            <div
              className={cn(
                'h-1.5 rounded-full transition',
                step >= 1 ? 'bg-accent' : 'bg-surface-muted',
              )}
            />
            <div
              className={cn(
                'h-1.5 rounded-full transition',
                step >= 2 ? 'bg-accent' : 'bg-surface-muted',
              )}
            />
          </div>
        )}

        {step === 1 ? (
          <form onSubmit={handleSaveProfileAndNext} className="mt-4 space-y-4">
            <div className="flex items-center gap-3 rounded-2xl border border-line-subtle bg-surface-subtle/60 p-3">
              <AvatarBadge
                nickname={nickname || user?.nickname || 'U'}
                seed={user?.avatarSeed || 'seed'}
                avatarUrl={user?.avatarUrl}
                size="lg"
              />
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-ink-primary">
                  {nickname.trim() || user?.nickname || '社区旅人'}
                </p>
                <p className="truncate text-xs text-ink-muted">{user?.email}</p>
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="onboarding-nickname"
                className="text-xs font-semibold text-ink-secondary"
              >
                展示昵称
              </label>
              <Input
                id="onboarding-nickname"
                type="text"
                maxLength={30}
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="输入你的社区昵称"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="onboarding-bio"
                  className="text-xs font-semibold text-ink-secondary"
                >
                  个人简介{' '}
                  <span className="font-normal text-ink-muted">（可选）</span>
                </label>
                <span className="text-[11px] text-ink-muted tabular-nums">
                  {bio.trim().length}/200
                </span>
              </div>
              <Textarea
                id="onboarding-bio"
                rows={3}
                maxLength={200}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="介绍一下你的技术栈、兴趣话题或正在折腾的项目..."
              />
            </div>

            {profileError && <Banner variant="danger">{profileError}</Banner>}

            <div className="flex items-center justify-between gap-2 pt-1">
              <Button
                type="button"
                variant="outline"
                data-testid="onboarding-step1-skip-btn"
                onClick={() => setStep(2)}
                disabled={savingProfile}
              >
                跳过此步
              </Button>
              <Button
                type="submit"
                variant="gradient"
                data-testid="onboarding-step1-next-btn"
                disabled={savingProfile}
              >
                {savingProfile ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    保存中...
                  </>
                ) : (
                  <>
                    保存并下一步
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </Button>
            </div>
          </form>
        ) : (
          <div className="mt-4 space-y-4">
            <StarterPackSelector
              mode="wizard"
              onToast={onToast}
              onFollowed={(res) => {
                if (res.followedCount <= 0) {
                  return;
                }
                onOpenChange(false);
                onCompleted({
                  followedCount: res.followedCount,
                  alreadyFollowingCount:
                    res.alreadyFollowingUserIds?.length ?? 0,
                  skippedCount: res.skippedUserIds?.length ?? 0,
                  switchToFollowing: true,
                });
              }}
            />

            <div className="flex items-center justify-between border-t border-line-subtle pt-3">
              {entrySource === 'signup' ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  data-testid="onboarding-step2-back-btn"
                  onClick={() => setStep(1)}
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  {initialStep === 2 ? '完善个人名片' : '返回上一步'}
                </Button>
              ) : (
                <span />
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                data-testid="onboarding-step2-skip-btn"
                onClick={handleSkipAll}
              >
                {entrySource === 'discover' ? '关闭' : '暂不关注，进入社区'}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
