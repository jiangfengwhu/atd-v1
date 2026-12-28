import { CANONICAL_PILLAR_TOPICS } from '@shared/topic-taxonomy';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  Hash,
  Loader2,
  Sparkles,
  UserCheck,
  Users,
} from 'lucide-react';
import * as React from 'react';
import { AvatarBadge } from '@/components/AvatarBadge';
import { DialogLoadingFallback } from '@/components/ResilienceFallbacks';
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
import { ApiError, uploadImage } from '@/lib/apiClient';
import { followTopic, getDiscoverTopics } from '@/lib/feedApi';
import { updateProfile } from '@/lib/userApi';
import { cn } from '@/lib/utils';

const ImageCropDialog = React.lazy(() =>
  import('@/components/ImageCropDialog').then((m) => ({
    default: m.ImageCropDialog,
  })),
);

export type OnboardingStep = 1 | 2 | 3;

export interface OnboardingTopicCandidate {
  tag: string;
  postsCount?: number;
}

const MIN_DISCOVER_TOPICS = 6;
const MAX_ONBOARDING_TOPICS = 12;

export function resolveOnboardingInitialStep(
  entrySource: 'signup' | 'discover',
  initialStep: OnboardingStep,
): OnboardingStep {
  return entrySource === 'discover' ? 3 : initialStep;
}

export function buildOnboardingTopicCandidates(
  discoverTopics: ReadonlyArray<OnboardingTopicCandidate>,
  minCount = MIN_DISCOVER_TOPICS,
  maxCount = MAX_ONBOARDING_TOPICS,
): OnboardingTopicCandidate[] {
  const seen = new Set<string>();
  const result: OnboardingTopicCandidate[] = [];

  for (const item of discoverTopics) {
    const cleaned = item.tag.trim().replace(/^#+/, '').trim();
    const key = cleaned.toLowerCase();
    if (!cleaned || seen.has(key)) continue;
    seen.add(key);
    result.push({
      tag: cleaned,
      postsCount: item.postsCount,
    });
    if (result.length >= maxCount) {
      return result;
    }
  }

  if (result.length < minCount) {
    for (const pillar of CANONICAL_PILLAR_TOPICS) {
      const cleaned = pillar.trim().replace(/^#+/, '').trim();
      const key = cleaned.toLowerCase();
      if (!cleaned || seen.has(key)) continue;
      seen.add(key);
      result.push({ tag: cleaned });
      if (result.length >= maxCount) {
        break;
      }
    }
  }

  return result;
}

export interface PersistOnboardingAvatarDeps {
  uploadImage: (file: File) => Promise<{ url: string }>;
  updateProfile: (payload: {
    avatarUrl: string;
  }) => Promise<{ ok: true; user: UserProfile }>;
}

export type PersistOnboardingAvatarOutcome =
  | { ok: true; user: UserProfile; avatarUrl: string }
  | {
      ok: false;
      stage: 'upload' | 'save';
      error: string;
      uploadedUrl?: string;
    };

export async function uploadAndPersistOnboardingAvatar(
  croppedFile: File,
  deps: PersistOnboardingAvatarDeps = { uploadImage, updateProfile },
): Promise<PersistOnboardingAvatarOutcome> {
  let uploadedUrl = '';
  try {
    const uploaded = await deps.uploadImage(croppedFile);
    uploadedUrl = uploaded.url;
  } catch (err) {
    return {
      ok: false,
      stage: 'upload',
      error:
        err instanceof ApiError
          ? err.message
          : '头像上传失败，你可重试或直接跳过此步',
    };
  }

  try {
    const res = await deps.updateProfile({ avatarUrl: uploadedUrl });
    return {
      ok: true,
      user: res.user,
      avatarUrl: res.user.avatarUrl || uploadedUrl,
    };
  } catch (err) {
    return {
      ok: false,
      stage: 'save',
      uploadedUrl,
      error:
        err instanceof ApiError
          ? `头像已上传，但保存失败：${err.message}`
          : '头像已上传，但保存失败，请点击重试或重新上传',
    };
  }
}

export interface TopicFollowBatchOutcome {
  followedTags: string[];
  nextFollowedTopics: string[];
  nextSelectedTopics: string[];
  failedTopics: string[];
  shouldAdvance: boolean;
}

export async function submitOnboardingTopicsBatch(options: {
  selectedTopics: ReadonlyArray<string>;
  alreadyFollowedTopics: ReadonlyArray<string>;
  followTopicFn?: (tag: string) => Promise<{ tag?: string }>;
}): Promise<TopicFollowBatchOutcome> {
  const followedSet = new Set(options.alreadyFollowedTopics);
  const pendingTopics = options.selectedTopics.filter(
    (tag) => !followedSet.has(tag),
  );
  if (pendingTopics.length === 0) {
    return {
      followedTags: [],
      nextFollowedTopics: Array.from(followedSet),
      nextSelectedTopics: [],
      failedTopics: [],
      shouldAdvance: true,
    };
  }

  const followFn = options.followTopicFn ?? followTopic;
  const results = await Promise.allSettled(
    pendingTopics.map((tag) => followFn(tag)),
  );

  const followedTags: string[] = [];
  const succeededRequestedSet = new Set<string>();
  const failedTopics: string[] = [];

  results.forEach((result, index) => {
    const requestedTag = pendingTopics[index];
    if (result.status === 'fulfilled') {
      const canonicalTag = result.value.tag || requestedTag;
      followedTags.push(canonicalTag);
      succeededRequestedSet.add(requestedTag);
      followedSet.add(requestedTag);
      if (canonicalTag) {
        followedSet.add(canonicalTag);
      }
    } else {
      failedTopics.push(requestedTag);
    }
  });

  const nextSelectedTopics = pendingTopics.filter(
    (tag) => !succeededRequestedSet.has(tag),
  );

  return {
    followedTags,
    nextFollowedTopics: Array.from(followedSet),
    nextSelectedTopics,
    failedTopics,
    shouldAdvance: !(followedTags.length === 0 && failedTopics.length > 0),
  };
}

interface OnboardingWizardDialogProps {
  open: boolean;
  user: UserProfile | null;
  initialStep?: OnboardingStep;
  entrySource?: 'signup' | 'discover';
  onOpenChange: (open: boolean) => void;
  onProfileUpdated: (user: UserProfile) => void;
  onTopicsFollowed?: (followedTags: string[]) => void;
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
  onTopicsFollowed,
  onCompleted,
  onToast,
}: OnboardingWizardDialogProps) {
  const effectiveInitialStep: OnboardingStep = resolveOnboardingInitialStep(
    entrySource,
    initialStep,
  );
  const [step, setStep] = React.useState<OnboardingStep>(effectiveInitialStep);
  const [nickname, setNickname] = React.useState(user?.nickname ?? '');
  const [bio, setBio] = React.useState(user?.bio ?? '');
  const [avatarUrl, setAvatarUrl] = React.useState(user?.avatarUrl ?? '');
  const [cropSrc, setCropSrc] = React.useState<string | null>(null);
  const [cropFileName, setCropFileName] = React.useState('avatar.png');
  const [uploadingAvatar, setUploadingAvatar] = React.useState(false);
  const [avatarSaved, setAvatarSaved] = React.useState(false);
  const [pendingAvatarUrl, setPendingAvatarUrl] = React.useState<string | null>(
    null,
  );
  const [savingProfile, setSavingProfile] = React.useState(false);
  const [profileError, setProfileError] = React.useState<string | null>(null);

  const [topicCandidates, setTopicCandidates] = React.useState<
    OnboardingTopicCandidate[]
  >([]);
  const [topicsLoading, setTopicsLoading] = React.useState(false);
  const [topicsFallbackNotice, setTopicsFallbackNotice] = React.useState(false);
  const [selectedTopics, setSelectedTopics] = React.useState<string[]>([]);
  const [followedTopics, setFollowedTopics] = React.useState<string[]>([]);
  const [failedTopics, setFailedTopics] = React.useState<string[]>([]);
  const [topicSubmitError, setTopicSubmitError] = React.useState<string | null>(
    null,
  );
  const [submittingTopics, setSubmittingTopics] = React.useState(false);
  const topicsLoadedRef = React.useRef(false);
  const wasOpenRef = React.useRef(false);

  const followedTopicSet = React.useMemo(
    () => new Set(followedTopics),
    [followedTopics],
  );

  React.useEffect(() => {
    if (open && !wasOpenRef.current && user) {
      setStep(effectiveInitialStep);
      setNickname(user.nickname);
      setBio(user.bio ?? '');
      setAvatarUrl(user.avatarUrl ?? '');
      setAvatarSaved(false);
      setPendingAvatarUrl(null);
      setProfileError(null);
      setSelectedTopics([]);
      setFollowedTopics([]);
      setFailedTopics([]);
      setTopicSubmitError(null);
      setTopicsFallbackNotice(false);
      topicsLoadedRef.current = false;
    } else if (!open && wasOpenRef.current) {
      setCropSrc(null);
    }
    wasOpenRef.current = open;
  }, [open, user, effectiveInitialStep]);

  React.useEffect(() => {
    return () => {
      if (cropSrc) {
        URL.revokeObjectURL(cropSrc);
      }
    };
  }, [cropSrc]);

  React.useEffect(() => {
    if (!open || step !== 2 || topicsLoadedRef.current) {
      return;
    }
    let cancelled = false;
    setTopicsLoading(true);
    setTopicsFallbackNotice(false);

    void getDiscoverTopics(MAX_ONBOARDING_TOPICS)
      .then((res) => {
        if (cancelled) return;
        const rawTopics = Array.isArray(res.topics) ? res.topics : [];
        const merged = buildOnboardingTopicCandidates(rawTopics);
        setTopicCandidates(merged);
        topicsLoadedRef.current = true;
      })
      .catch(() => {
        if (cancelled) return;
        setTopicCandidates(buildOnboardingTopicCandidates([]));
        setTopicsFallbackNotice(true);
        topicsLoadedRef.current = true;
      })
      .finally(() => {
        if (!cancelled) {
          setTopicsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [open, step]);

  const handleSelectAvatarFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setProfileError(null);
    setAvatarSaved(false);
    setPendingAvatarUrl(null);
    if (cropSrc) {
      URL.revokeObjectURL(cropSrc);
    }
    setCropFileName(file.name || 'avatar.png');
    setCropSrc(URL.createObjectURL(file));
    e.target.value = '';
  };

  const handleCloseCropDialog = () => {
    if (cropSrc) {
      URL.revokeObjectURL(cropSrc);
    }
    setCropSrc(null);
  };

  const handleRetryPersistAvatar = async (targetUrl: string) => {
    setUploadingAvatar(true);
    setProfileError(null);
    try {
      const res = await updateProfile({ avatarUrl: targetUrl });
      setAvatarUrl(res.user.avatarUrl || targetUrl);
      setPendingAvatarUrl(null);
      setAvatarSaved(true);
      onProfileUpdated(res.user);
      onToast?.('头像已保存', 'success');
    } catch (err) {
      setAvatarSaved(false);
      setProfileError(
        err instanceof ApiError
          ? `头像已上传，但保存失败：${err.message}`
          : '头像已上传，但保存失败，请点击重试或重新上传',
      );
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleCroppedAvatar = async (croppedFile: File) => {
    setUploadingAvatar(true);
    setProfileError(null);
    setAvatarSaved(false);
    setPendingAvatarUrl(null);
    try {
      const outcome = await uploadAndPersistOnboardingAvatar(croppedFile);
      if (outcome.ok) {
        setAvatarUrl(outcome.avatarUrl);
        setAvatarSaved(true);
        setPendingAvatarUrl(null);
        onProfileUpdated(outcome.user);
        onToast?.('头像已保存', 'success');
      } else {
        setAvatarSaved(false);
        if (outcome.stage === 'save' && outcome.uploadedUrl) {
          setPendingAvatarUrl(outcome.uploadedUrl);
        }
        setProfileError(outcome.error);
      }
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSaveProfileAndNext = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || uploadingAvatar) return;
    const trimmedNick = nickname.trim();
    const trimmedBio = bio.trim();
    const trimmedAvatarUrl = avatarUrl.trim();
    if (trimmedNick.length < 1 || trimmedNick.length > 30) {
      setProfileError('昵称长度需在 1 到 30 个字符之间');
      return;
    }
    if (trimmedBio.length > 200) {
      setProfileError('个人简介不能超过 200 个字符');
      return;
    }

    const avatarChanged = trimmedAvatarUrl !== (user.avatarUrl ?? '');
    const unchanged =
      trimmedNick === user.nickname &&
      trimmedBio === (user.bio ?? '') &&
      !avatarChanged;
    if (unchanged) {
      setStep(2);
      return;
    }

    setSavingProfile(true);
    setProfileError(null);
    try {
      const payload: {
        nickname: string;
        bio: string;
        avatarUrl?: string;
      } = {
        nickname: trimmedNick,
        bio: trimmedBio,
      };
      if (avatarChanged) {
        payload.avatarUrl = trimmedAvatarUrl;
      }
      const res = await updateProfile(payload);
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

  const handleToggleTopic = (tag: string) => {
    if (followedTopicSet.has(tag)) {
      return;
    }
    setSelectedTopics((prev) =>
      prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag],
    );
    setFailedTopics((prev) => prev.filter((item) => item !== tag));
    setTopicSubmitError(null);
  };

  const handleFollowTopicsAndNext = async () => {
    if (submittingTopics) return;
    const pendingTopics = selectedTopics.filter(
      (tag) => !followedTopicSet.has(tag),
    );
    if (pendingTopics.length === 0) {
      setTopicSubmitError(null);
      setStep(3);
      return;
    }

    setSubmittingTopics(true);
    setTopicSubmitError(null);
    try {
      const outcome = await submitOnboardingTopicsBatch({
        selectedTopics: pendingTopics,
        alreadyFollowedTopics: followedTopics,
      });

      setFollowedTopics(outcome.nextFollowedTopics);
      setSelectedTopics(outcome.nextSelectedTopics);
      setFailedTopics(outcome.failedTopics);

      if (outcome.followedTags.length > 0) {
        onTopicsFollowed?.(outcome.followedTags);
      }

      if (outcome.followedTags.length > 0 && outcome.failedTopics.length > 0) {
        setTopicSubmitError(
          `有 ${outcome.failedTopics.length} 个话题关注失败（${outcome.failedTopics.join('、')}），可重试或直接跳过`,
        );
        onToast?.(
          `已关注 ${outcome.followedTags.length} 个话题，${outcome.failedTopics.length} 个话题关注失败`,
          'info',
        );
      } else if (outcome.followedTags.length > 0) {
        setTopicSubmitError(null);
        onToast?.(
          `已关注 ${outcome.followedTags.length} 个兴趣话题`,
          'success',
        );
      } else if (outcome.failedTopics.length > 0) {
        setTopicSubmitError(
          `有 ${outcome.failedTopics.length} 个话题关注失败，请重试或点击「跳过此步」继续`,
        );
        onToast?.(
          `有 ${outcome.failedTopics.length} 个话题关注失败，请重试或跳过此步`,
          'error',
        );
      }

      if (outcome.shouldAdvance) {
        setStep(3);
      }
    } finally {
      setSubmittingTopics(false);
    }
  };

  const handleSkipAll = () => {
    onOpenChange(false);
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent
          data-testid="onboarding-wizard-dialog"
          className={cn(
            'max-h-dvh-90',
            step === 3 ? 'max-w-2xl' : step === 2 ? 'max-w-xl' : 'max-w-md',
          )}
        >
          <DialogHeader>
            <div className="mb-2 flex items-center justify-between pr-8">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-2.5 py-1 text-[11px] font-bold text-accent-text">
                <Sparkles className="h-3.5 w-3.5" />
                <span>
                  {entrySource === 'discover'
                    ? '话题入门包'
                    : `新用户引导 · 第 ${step}/3 步`}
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
              ) : step === 2 ? (
                <>
                  <Hash className="h-5 w-5 text-accent-text" />
                  <span>选择你感兴趣的社区话题</span>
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
                ? '设置头像、昵称与简介，方便社区朋友认识你（也可稍后在个人主页修改）。'
                : step === 2
                  ? '多选感兴趣的话题标签，系统会自动同步到你的已关注话题，帮助你更快发现好内容。'
                  : '按感兴趣的话题打包关注创作者，立刻点亮你的「我的关注」时间线。'}
            </DialogDescription>
          </DialogHeader>

          {/* Step progress bar */}
          {entrySource === 'signup' && (
            <div className="mt-3 grid grid-cols-3 gap-2">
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
              <div
                className={cn(
                  'h-1.5 rounded-full transition',
                  step >= 3 ? 'bg-accent' : 'bg-surface-muted',
                )}
              />
            </div>
          )}

          {step === 1 ? (
            <form
              onSubmit={handleSaveProfileAndNext}
              className="mt-4 space-y-4"
            >
              <div className="space-y-2 rounded-2xl border border-line-subtle bg-surface-subtle/60 p-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <AvatarBadge
                      nickname={nickname || user?.nickname || 'U'}
                      seed={user?.avatarSeed || 'seed'}
                      avatarUrl={avatarUrl || user?.avatarUrl}
                      size="lg"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-ink-primary">
                        {nickname.trim() || user?.nickname || '社区旅人'}
                      </p>
                      <p className="truncate text-xs text-ink-muted">
                        {user?.email}
                      </p>
                      {avatarSaved && (
                        <p
                          data-testid="onboarding-avatar-saved-notice"
                          className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-semibold text-success-fg"
                        >
                          <Check className="h-3 w-3 shrink-0" />
                          <span>头像已保存</span>
                        </p>
                      )}
                    </div>
                  </div>
                  <label
                    data-testid="onboarding-avatar-upload-btn"
                    className={cn(
                      'inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-line-strong bg-surface px-3 py-1.5 text-xs font-semibold text-ink-secondary shadow-sm transition hover:bg-surface-muted hover:text-ink-primary',
                      (uploadingAvatar || savingProfile) &&
                        'pointer-events-none opacity-60',
                    )}
                  >
                    {uploadingAvatar ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Camera className="h-3.5 w-3.5" />
                    )}
                    <span>
                      {uploadingAvatar
                        ? '上传中...'
                        : avatarUrl
                          ? '更换头像'
                          : '上传头像'}
                    </span>
                    <input
                      type="file"
                      data-testid="onboarding-avatar-input"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      onChange={handleSelectAvatarFile}
                      disabled={uploadingAvatar || savingProfile}
                      className="sr-only"
                    />
                  </label>
                </div>
                <p className="text-[11px] leading-relaxed text-ink-muted">
                  提示：上传自定义头像可避免触发部分用户的「无头像通知过滤」规则，让你的评论与互动更容易被对方看到。
                </p>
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

              {profileError && (
                <Banner
                  variant="danger"
                  action={
                    pendingAvatarUrl ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        data-testid="onboarding-avatar-retry-btn"
                        disabled={uploadingAvatar || savingProfile}
                        onClick={() =>
                          void handleRetryPersistAvatar(pendingAvatarUrl)
                        }
                      >
                        重试保存
                      </Button>
                    ) : undefined
                  }
                >
                  {profileError}
                </Banner>
              )}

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
                  disabled={savingProfile || uploadingAvatar}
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
          ) : step === 2 ? (
            <div
              className="mt-4 space-y-4"
              data-testid="onboarding-step2-panel"
            >
              {topicsFallbackNotice && (
                <Banner variant="info">
                  热门话题加载较慢，已为你展示社区推荐话题，可直接勾选关注。
                </Banner>
              )}

              {topicSubmitError && (
                <Banner
                  variant="danger"
                  data-testid="onboarding-topics-error"
                  action={
                    selectedTopics.length > 0 ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        data-testid="onboarding-topics-retry-btn"
                        disabled={submittingTopics}
                        onClick={() => void handleFollowTopicsAndNext()}
                      >
                        重试
                      </Button>
                    ) : undefined
                  }
                >
                  {topicSubmitError}
                </Banner>
              )}

              {topicsLoading ? (
                <div
                  className="grid grid-cols-2 gap-2 sm:grid-cols-3"
                  data-testid="onboarding-topics-loading"
                >
                  {['s1', 's2', 's3', 's4', 's5', 's6'].map((skeletonKey) => (
                    <div
                      key={skeletonKey}
                      className="h-10 animate-pulse rounded-xl bg-surface-muted"
                    />
                  ))}
                </div>
              ) : (
                <div
                  className="flex flex-wrap gap-2"
                  data-testid="onboarding-topics-grid"
                >
                  {topicCandidates.map((item) => {
                    const isFollowed = followedTopicSet.has(item.tag);
                    const isSelected =
                      !isFollowed && selectedTopics.includes(item.tag);
                    const isFailed =
                      !isFollowed && failedTopics.includes(item.tag);
                    return (
                      <button
                        key={item.tag}
                        type="button"
                        aria-pressed={isFollowed || isSelected}
                        data-followed={isFollowed ? 'true' : undefined}
                        data-failed={isFailed ? 'true' : undefined}
                        data-testid={`onboarding-topic-chip-${item.tag}`}
                        disabled={submittingTopics || isFollowed}
                        onClick={() => handleToggleTopic(item.tag)}
                        className={cn(
                          'inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition',
                          isFollowed
                            ? 'cursor-default border-success-border/60 bg-success-bg/75 text-success-fg'
                            : isSelected
                              ? isFailed
                                ? 'border-danger-border bg-accent text-accent-foreground shadow-sm ring-1 ring-danger-border/60'
                                : 'border-accent bg-accent text-accent-foreground shadow-sm'
                              : 'border-line-strong bg-surface text-ink-secondary hover:border-accent/50 hover:bg-surface-subtle hover:text-ink-primary',
                        )}
                      >
                        {isFollowed || isSelected ? (
                          <Check className="h-3.5 w-3.5 shrink-0" />
                        ) : (
                          <Hash className="h-3.5 w-3.5 shrink-0 opacity-70" />
                        )}
                        <span>{item.tag}</span>
                        {isFollowed ? (
                          <span className="text-[10px] font-medium opacity-85">
                            已关注
                          </span>
                        ) : (
                          typeof item.postsCount === 'number' &&
                          item.postsCount > 0 && (
                            <span
                              className={cn(
                                'text-[10px] tabular-nums',
                                isSelected
                                  ? 'text-accent-foreground/80'
                                  : 'text-ink-muted',
                              )}
                            >
                              {item.postsCount}
                            </span>
                          )
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              <p className="text-xs text-ink-muted">
                {selectedTopics.length > 0
                  ? `已选择 ${selectedTopics.length} 个兴趣话题${followedTopics.length > 0 ? `（已关注 ${followedTopics.length} 个）` : ''}，点击下方按钮即可批量关注。`
                  : followedTopics.length > 0
                    ? `已关注 ${followedTopics.length} 个兴趣话题，可继续选择其他话题或直接进入下一步。`
                    : '至少选择 1 个感兴趣的话题，或点击「跳过此步」直接浏览入门包。'}
              </p>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line-subtle pt-3">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  data-testid="onboarding-step2-back-btn"
                  disabled={submittingTopics}
                  onClick={() => setStep(1)}
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  {initialStep === 2 ? '完善个人名片' : '返回上一步'}
                </Button>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    data-testid="onboarding-step2-skip-btn"
                    disabled={submittingTopics}
                    onClick={() => setStep(3)}
                  >
                    跳过此步
                  </Button>
                  <Button
                    type="button"
                    variant="gradient"
                    size="sm"
                    data-testid="onboarding-step2-next-btn"
                    disabled={
                      submittingTopics ||
                      (selectedTopics.length === 0 &&
                        followedTopics.length === 0)
                    }
                    onClick={handleFollowTopicsAndNext}
                  >
                    {submittingTopics ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        关注中...
                      </>
                    ) : selectedTopics.length === 0 &&
                      followedTopics.length > 0 ? (
                      <>
                        继续下一步
                        <ArrowRight className="h-4 w-4" />
                      </>
                    ) : (
                      <>
                        {failedTopics.length > 0 && topicSubmitError
                          ? '重试关注所选'
                          : '关注所选并下一步'}
                        {selectedTopics.length > 0
                          ? ` (${selectedTopics.length})`
                          : ''}
                        <ArrowRight className="h-4 w-4" />
                      </>
                    )}
                  </Button>
                </div>
              </div>
            </div>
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
                    data-testid="onboarding-step3-back-btn"
                    onClick={() => setStep(2)}
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    返回上一步
                  </Button>
                ) : (
                  <span />
                )}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  data-testid="onboarding-step3-skip-btn"
                  onClick={handleSkipAll}
                >
                  {entrySource === 'discover' ? '关闭' : '暂不关注，进入社区'}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {Boolean(cropSrc) && (
        <React.Suspense fallback={<DialogLoadingFallback />}>
          <ImageCropDialog
            open={Boolean(cropSrc)}
            imageSrc={cropSrc}
            mode="avatar"
            fileName={cropFileName}
            onClose={handleCloseCropDialog}
            onConfirm={handleCroppedAvatar}
          />
        </React.Suspense>
      )}
    </>
  );
}
