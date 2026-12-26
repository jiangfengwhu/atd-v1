import {
  normalizeProfileLinkUrl,
  type ProfileLink,
} from '@shared/profile-links';
import type { UserProfile } from '@/lib/apiTypes';
import type { EditableProfileLinkRow } from '@/lib/profileLinkDiagnostics';

export interface NormalizedProfileLink {
  label: string;
  url: string;
}

export interface ProfileEditorBaseline {
  nickname: string;
  bio: string;
  avatarUrl: string;
  bannerUrl: string;
  links: NormalizedProfileLink[];
}

export interface ProfileEditorDraft {
  nickname: string;
  bio: string;
  avatarUrl: string;
  bannerUrl: string;
  links: ReadonlyArray<Pick<EditableProfileLinkRow, 'label' | 'url'>>;
}

export interface ProfileDirtyState {
  isDirty: boolean;
  hasMediaChanges: boolean;
}

function normalizeOptionalString(value: string | null | undefined): string {
  return (value ?? '').trim();
}

export function normalizeEditableProfileLinks(
  links: ReadonlyArray<Pick<ProfileLink, 'label' | 'url'>>,
): NormalizedProfileLink[] {
  const result: NormalizedProfileLink[] = [];
  for (const item of links) {
    const label = item.label.trim();
    const rawUrl = item.url.trim();
    if (!label && !rawUrl) {
      continue;
    }
    const normalizedUrl = rawUrl ? normalizeProfileLinkUrl(rawUrl) : null;
    result.push({
      label,
      url: normalizedUrl?.ok ? normalizedUrl.url : rawUrl,
    });
  }
  return result;
}

export function createProfileEditorBaseline(
  user: Pick<
    UserProfile,
    'nickname' | 'bio' | 'avatarUrl' | 'bannerUrl' | 'links'
  > | null,
): ProfileEditorBaseline {
  return {
    nickname: normalizeOptionalString(user?.nickname),
    bio: normalizeOptionalString(user?.bio),
    avatarUrl: normalizeOptionalString(user?.avatarUrl),
    bannerUrl: normalizeOptionalString(user?.bannerUrl),
    links: normalizeEditableProfileLinks(user?.links ?? []),
  };
}

function areNormalizedLinksEqual(
  a: readonly NormalizedProfileLink[],
  b: readonly NormalizedProfileLink[],
): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i].label !== b[i].label || a[i].url !== b[i].url) {
      return false;
    }
  }
  return true;
}

export function getProfileEditorDirtyState(
  user: Pick<
    UserProfile,
    'nickname' | 'bio' | 'avatarUrl' | 'bannerUrl' | 'links'
  > | null,
  draft: ProfileEditorDraft,
): ProfileDirtyState {
  if (!user) {
    return { isDirty: false, hasMediaChanges: false };
  }

  const baseline = createProfileEditorBaseline(user);
  const draftNickname = normalizeOptionalString(draft.nickname);
  const draftBio = normalizeOptionalString(draft.bio);
  const draftAvatarUrl = normalizeOptionalString(draft.avatarUrl);
  const draftBannerUrl = normalizeOptionalString(draft.bannerUrl);
  const draftLinks = normalizeEditableProfileLinks(draft.links);

  const hasMediaChanges =
    draftAvatarUrl !== baseline.avatarUrl ||
    draftBannerUrl !== baseline.bannerUrl;

  const isDirty =
    hasMediaChanges ||
    draftNickname !== baseline.nickname ||
    draftBio !== baseline.bio ||
    !areNormalizedLinksEqual(draftLinks, baseline.links);

  return { isDirty, hasMediaChanges };
}
