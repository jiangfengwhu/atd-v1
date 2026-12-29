import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { UserProfile } from '@/lib/apiTypes';
import {
  createProfileEditorBaseline,
  getProfileEditorDirtyState,
  type ProfileEditorDraft,
} from '@/lib/profileEditorState';

function makeUser(overrides: Partial<UserProfile> = {}): UserProfile {
  return {
    id: overrides.id ?? 'user-1',
    email: overrides.email ?? 'alice@example.com',
    nickname: overrides.nickname ?? '测试用户',
    avatarSeed: overrides.avatarSeed ?? 'seed-1',
    avatarUrl: overrides.avatarUrl,
    bannerUrl: overrides.bannerUrl,
    bio: overrides.bio,
    links: overrides.links,
    isOfficial: overrides.isOfficial ?? false,
    createdAt: overrides.createdAt ?? '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function makeCleanDraft(
  user: UserProfile,
  overrides: Partial<ProfileEditorDraft> = {},
): ProfileEditorDraft {
  return {
    nickname: user.nickname,
    bio: user.bio ?? '',
    avatarUrl: user.avatarUrl ?? '',
    bannerUrl: user.bannerUrl ?? '',
    links: (user.links ?? []).map((item) => ({
      label: item.label,
      url: item.url,
    })),
    ...overrides,
  };
}

describe('profileEditorState dirty detection and normalization', () => {
  it('treats null, undefined, and empty strings as equivalent without false dirty state', () => {
    const user = makeUser({
      bio: undefined,
      avatarUrl: undefined,
      bannerUrl: undefined,
      links: undefined,
    });
    const draft = makeCleanDraft(user, {
      bio: '',
      avatarUrl: '',
      bannerUrl: '',
      links: [],
    });

    assert.deepEqual(getProfileEditorDirtyState(user, draft), {
      isDirty: false,
      hasMediaChanges: false,
    });

    // Also handles null-like runtime values gracefully
    const userWithNulls = {
      nickname: '测试用户',
      bio: null as unknown as undefined,
      avatarUrl: null as unknown as undefined,
      bannerUrl: null as unknown as undefined,
      links: undefined,
    };
    assert.deepEqual(getProfileEditorDirtyState(userWithNulls, draft), {
      isDirty: false,
      hasMediaChanges: false,
    });

    // Unauthenticated / null user is never dirty
    assert.deepEqual(getProfileEditorDirtyState(null, draft), {
      isDirty: false,
      hasMediaChanges: false,
    });
  });

  it('detects text, media, and link changes and clears when reverted to baseline', () => {
    const user = makeUser({
      nickname: '原昵称',
      bio: '原始简介',
      avatarUrl: '/api/uploads/avatar-1.png',
      bannerUrl: '/api/uploads/banner-1.png',
      links: [
        { label: '博客', url: 'https://blog.example.com/' },
        { label: 'GitHub', url: 'https://github.com/tester' },
      ],
    });
    const cleanDraft = makeCleanDraft(user);

    assert.deepEqual(getProfileEditorDirtyState(user, cleanDraft), {
      isDirty: false,
      hasMediaChanges: false,
    });

    // Nickname change
    assert.deepEqual(
      getProfileEditorDirtyState(user, { ...cleanDraft, nickname: '新昵称' }),
      { isDirty: true, hasMediaChanges: false },
    );

    // Bio change
    assert.deepEqual(
      getProfileEditorDirtyState(user, { ...cleanDraft, bio: '修改后的简介' }),
      { isDirty: true, hasMediaChanges: false },
    );

    // Avatar upload change
    assert.deepEqual(
      getProfileEditorDirtyState(user, {
        ...cleanDraft,
        avatarUrl: '/api/uploads/avatar-new.png',
      }),
      { isDirty: true, hasMediaChanges: true },
    );

    // Banner removal change
    assert.deepEqual(
      getProfileEditorDirtyState(user, { ...cleanDraft, bannerUrl: '' }),
      { isDirty: true, hasMediaChanges: true },
    );

    // Link label change
    assert.deepEqual(
      getProfileEditorDirtyState(user, {
        ...cleanDraft,
        links: [
          { label: '技术博客', url: 'https://blog.example.com/' },
          { label: 'GitHub', url: 'https://github.com/tester' },
        ],
      }),
      { isDirty: true, hasMediaChanges: false },
    );

    // Link reorder
    assert.deepEqual(
      getProfileEditorDirtyState(user, {
        ...cleanDraft,
        links: [cleanDraft.links[1], cleanDraft.links[0]],
      }),
      { isDirty: true, hasMediaChanges: false },
    );

    // Link removal
    assert.deepEqual(
      getProfileEditorDirtyState(user, {
        ...cleanDraft,
        links: [cleanDraft.links[0]],
      }),
      { isDirty: true, hasMediaChanges: false },
    );

    // Invalid / partial new link draft still counts as dirty
    assert.deepEqual(
      getProfileEditorDirtyState(user, {
        ...cleanDraft,
        links: [...cleanDraft.links, { label: '', url: 'not-a-valid-url' }],
      }),
      { isDirty: true, hasMediaChanges: false },
    );
  });

  it('ignores completely empty unsaved link rows and normalizes equivalent URLs', () => {
    const user = makeUser({
      links: [{ label: '博客', url: 'https://blog.example.com/' }],
    });
    const baseline = createProfileEditorBaseline(user);
    assert.deepEqual(baseline.links, [
      { label: '博客', url: 'https://blog.example.com/' },
    ]);

    // Adding an empty link row should not mark form dirty
    assert.deepEqual(
      getProfileEditorDirtyState(
        user,
        makeCleanDraft(user, {
          links: [
            { label: '博客', url: 'blog.example.com' },
            { label: '   ', url: '   ' },
          ],
        }),
      ),
      { isDirty: false, hasMediaChanges: false },
    );

    // Typing only label in the new row marks form dirty
    assert.deepEqual(
      getProfileEditorDirtyState(
        user,
        makeCleanDraft(user, {
          links: [
            { label: '博客', url: 'https://blog.example.com/' },
            { label: '作品集', url: '' },
          ],
        }),
      ),
      { isDirty: true, hasMediaChanges: false },
    );
  });

  it('does not treat link verification timestamp updates as dirty changes', () => {
    const initialUser = makeUser({
      links: [{ label: '博客', url: 'https://blog.example.com/' }],
    });
    const verifiedUser = makeUser({
      links: [
        {
          label: '博客',
          url: 'https://blog.example.com/',
          verifiedAt: '2026-07-01T12:00:00.000Z',
        },
      ],
    });

    // Clean form stays clean after verifiedAt is populated
    assert.deepEqual(
      getProfileEditorDirtyState(verifiedUser, makeCleanDraft(initialUser)),
      { isDirty: false, hasMediaChanges: false },
    );

    // Dirty form with unsaved bio stays dirty after verifiedAt is populated
    assert.deepEqual(
      getProfileEditorDirtyState(
        verifiedUser,
        makeCleanDraft(initialUser, { bio: '未保存草稿' }),
      ),
      { isDirty: true, hasMediaChanges: false },
    );
  });

  it('tracks isBot toggle changes in dirty state without falsely flagging unchanged drafts', () => {
    const user = makeUser({ isBot: false });
    const cleanDraft = makeCleanDraft(user, { isBot: false });

    assert.deepEqual(getProfileEditorDirtyState(user, cleanDraft), {
      isDirty: false,
      hasMediaChanges: false,
    });

    assert.deepEqual(
      getProfileEditorDirtyState(user, { ...cleanDraft, isBot: true }),
      {
        isDirty: true,
        hasMediaChanges: false,
      },
    );

    const botUser = makeUser({ isBot: true });
    assert.deepEqual(
      getProfileEditorDirtyState(
        botUser,
        makeCleanDraft(botUser, { isBot: true }),
      ),
      {
        isDirty: false,
        hasMediaChanges: false,
      },
    );
  });

  it('detects explicit field type switches and preserves dot-containing plain-text fields without URL coercion', () => {
    const user = makeUser({
      links: [
        { label: '技术栈', url: 'Node.js', type: 'text' },
        { label: '博客', url: 'https://blog.example.com/' },
      ],
    });
    const cleanDraft = makeCleanDraft(user, {
      links: [
        { label: '技术栈', url: 'Node.js', type: 'text' },
        { label: '博客', url: 'https://blog.example.com/', type: 'url' },
      ],
    });

    assert.deepEqual(getProfileEditorDirtyState(user, cleanDraft), {
      isDirty: false,
      hasMediaChanges: false,
    });

    // Switching saved URL row to plain text marks form dirty
    assert.deepEqual(
      getProfileEditorDirtyState(user, {
        ...cleanDraft,
        links: [
          { label: '技术栈', url: 'Node.js', type: 'text' },
          { label: '博客', url: 'https://blog.example.com/', type: 'text' },
        ],
      }),
      {
        isDirty: true,
        hasMediaChanges: false,
      },
    );

    // Switching saved plain-text dot value to URL marks form dirty
    assert.deepEqual(
      getProfileEditorDirtyState(user, {
        ...cleanDraft,
        links: [
          { label: '技术栈', url: 'Node.js', type: 'url' },
          { label: '博客', url: 'https://blog.example.com/', type: 'url' },
        ],
      }),
      {
        isDirty: true,
        hasMediaChanges: false,
      },
    );
  });
});
