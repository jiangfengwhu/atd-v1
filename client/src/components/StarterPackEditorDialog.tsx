import * as Dialog from '@radix-ui/react-dialog';
import { Loader2, Search, Sparkles, UserPlus, Users, X } from 'lucide-react';
import * as React from 'react';
import { AvatarBadge } from '@/components/AvatarBadge';
import { OfficialBadge } from '@/components/OfficialBadge';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  ApiError,
  api,
  type MentionCandidateItem,
  type UserStarterPackItem,
  type UserStarterPackMember,
} from '@/lib/api';

const MAX_TITLE_LENGTH = 50;
const MAX_DESCRIPTION_LENGTH = 200;
const MAX_MEMBERS = 50;

interface SelectedMemberSummary {
  id: string;
  nickname: string;
  avatarSeed: string;
  avatarUrl: string;
  bio?: string;
  isOfficial?: boolean;
  officialBadge?: string;
}

export interface StarterPackEditorDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingPack?: UserStarterPackItem | null;
  initialMembers?: UserStarterPackMember[];
  onSaved: (
    pack: UserStarterPackItem,
    members: UserStarterPackMember[],
  ) => void;
}

export function StarterPackEditorDialog({
  open,
  onOpenChange,
  editingPack,
  initialMembers,
  onSaved,
}: StarterPackEditorDialogProps) {
  const isEdit = Boolean(editingPack);
  const [title, setTitle] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [selectedMembers, setSelectedMembers] = React.useState<
    SelectedMemberSummary[]
  >([]);
  const [loadingMembers, setLoadingMembers] = React.useState(false);

  const [searchQuery, setSearchQuery] = React.useState('');
  const [searchResults, setSearchResults] = React.useState<
    MentionCandidateItem[]
  >([]);
  const [searching, setSearching] = React.useState(false);
  const searchSeqRef = React.useRef(0);

  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open) return;
    setError(null);
    setSearchQuery('');
    setSearchResults([]);
    if (editingPack) {
      setTitle(editingPack.title);
      setDescription(editingPack.description ?? '');
      if (initialMembers) {
        setSelectedMembers(
          initialMembers.map((m) => ({
            id: m.id,
            nickname: m.nickname,
            avatarSeed: m.avatarSeed,
            avatarUrl: m.avatarUrl,
            bio: m.bio,
            isOfficial: m.isOfficial,
            officialBadge: m.officialBadge,
          })),
        );
        setLoadingMembers(false);
      } else {
        setLoadingMembers(true);
        void api
          .getUserStarterPack(editingPack.id)
          .then((res) => {
            setSelectedMembers(
              res.members.map((m) => ({
                id: m.id,
                nickname: m.nickname,
                avatarSeed: m.avatarSeed,
                avatarUrl: m.avatarUrl,
                bio: m.bio,
                isOfficial: m.isOfficial,
                officialBadge: m.officialBadge,
              })),
            );
          })
          .catch((err) => {
            setError(
              err instanceof ApiError ? err.message : '加载关注包成员失败',
            );
          })
          .finally(() => {
            setLoadingMembers(false);
          });
      }
    } else {
      setTitle('');
      setDescription('');
      setSelectedMembers([]);
      setLoadingMembers(false);
    }
  }, [open, editingPack, initialMembers]);

  React.useEffect(() => {
    if (!open) return;
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      searchSeqRef.current += 1;
      setSearchResults([]);
      setSearching(false);
      return;
    }
    const seq = ++searchSeqRef.current;
    setSearching(true);
    const timer = window.setTimeout(() => {
      void api
        .searchMentionCandidates(trimmed, 8)
        .then((res) => {
          if (searchSeqRef.current !== seq) return;
          setSearchResults(res.users);
        })
        .catch(() => {
          if (searchSeqRef.current !== seq) return;
          setSearchResults([]);
        })
        .finally(() => {
          if (searchSeqRef.current === seq) {
            setSearching(false);
          }
        });
    }, 200);
    return () => window.clearTimeout(timer);
  }, [open, searchQuery]);

  const selectedIdSet = React.useMemo(
    () => new Set(selectedMembers.map((m) => m.id)),
    [selectedMembers],
  );

  const handleAddCandidate = (candidate: MentionCandidateItem) => {
    setError(null);
    if (selectedIdSet.has(candidate.id)) return;
    if (selectedMembers.length >= MAX_MEMBERS) {
      setError(`单个关注包最多包含 ${MAX_MEMBERS} 位成员`);
      return;
    }
    setSelectedMembers((prev) => [
      ...prev,
      {
        id: candidate.id,
        nickname: candidate.nickname,
        avatarSeed: candidate.avatarSeed,
        avatarUrl: candidate.avatarUrl,
        bio: candidate.bio,
        isOfficial: candidate.isOfficial,
        officialBadge: candidate.officialBadge,
      },
    ]);
  };

  const handleRemoveMember = (memberId: string) => {
    setError(null);
    setSelectedMembers((prev) => prev.filter((m) => m.id !== memberId));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || loadingMembers) return;
    const trimmedTitle = title.trim();
    const trimmedDesc = description.trim();
    if (!trimmedTitle) {
      setError('请填写关注包标题');
      return;
    }
    if (Array.from(trimmedTitle).length > MAX_TITLE_LENGTH) {
      setError(`关注包标题不能超过 ${MAX_TITLE_LENGTH} 个字符`);
      return;
    }
    if (Array.from(trimmedDesc).length > MAX_DESCRIPTION_LENGTH) {
      setError(`关注包简介不能超过 ${MAX_DESCRIPTION_LENGTH} 个字符`);
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const memberUserIds = selectedMembers.map((m) => m.id);
      const res = editingPack
        ? await api.updateUserStarterPack(editingPack.id, {
            title: trimmedTitle,
            description: trimmedDesc,
            memberUserIds,
          })
        : await api.createUserStarterPack({
            title: trimmedTitle,
            description: trimmedDesc,
            memberUserIds,
          });
      onSaved(res.pack, res.members);
      onOpenChange(false);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : isEdit
            ? '保存关注包失败，请重试'
            : '创建关注包失败，请重试',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-overlay/50 backdrop-blur-[2px]" />
        <Dialog.Content
          aria-describedby="starter-pack-editor-desc"
          className="fixed left-1/2 top-1/2 z-50 flex max-h-[88vh] w-[min(92vw,34rem)] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-3xl border border-line-subtle bg-surface shadow-2xl focus:outline-none"
        >
          <div className="flex items-center justify-between border-b border-line-subtle px-5 py-4">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-accent-soft text-accent">
                <Sparkles className="h-4 w-4" />
              </div>
              <div>
                <Dialog.Title className="text-base font-bold text-ink-primary">
                  {isEdit ? '编辑关注包' : '新建关注包'}
                </Dialog.Title>
                <p
                  id="starter-pack-editor-desc"
                  className="text-xs text-ink-muted"
                >
                  整理你推荐的创作者列表，生成公开链接供他人一键全部关注
                </p>
              </div>
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label="关闭弹窗"
                className="flex h-8 w-8 items-center justify-center rounded-full text-ink-muted transition hover:bg-surface-muted hover:text-ink-primary"
              >
                <X className="h-4 w-4" />
              </button>
            </Dialog.Close>
          </div>

          <form
            onSubmit={handleSubmit}
            className="flex min-h-0 flex-1 flex-col overflow-hidden"
          >
            <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
              {error && <Banner variant="danger">{error}</Banner>}

              <div className="space-y-1.5">
                <label
                  htmlFor="starter-pack-title-input"
                  className="flex items-center justify-between text-xs font-semibold text-ink-secondary"
                >
                  <span>关注包标题 *</span>
                  <span className="font-normal text-ink-muted tabular-nums">
                    {Array.from(title.trim()).length}/{MAX_TITLE_LENGTH}
                  </span>
                </label>
                <Input
                  id="starter-pack-title-input"
                  data-testid="starter-pack-title-input"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="例如：独立开发者必关注清单"
                  maxLength={MAX_TITLE_LENGTH + 10}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="starter-pack-desc-input"
                  className="flex items-center justify-between text-xs font-semibold text-ink-secondary"
                >
                  <span>简介（可选）</span>
                  <span className="font-normal text-ink-muted tabular-nums">
                    {Array.from(description.trim()).length}/
                    {MAX_DESCRIPTION_LENGTH}
                  </span>
                </label>
                <textarea
                  id="starter-pack-desc-input"
                  data-testid="starter-pack-desc-input"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={3}
                  placeholder="向访客介绍这个关注包的主题和推荐理由..."
                  className="w-full resize-none rounded-xl border border-line-subtle bg-surface px-3 py-2 text-sm text-ink-primary placeholder:text-ink-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-secondary">
                    <Users className="h-3.5 w-3.5" />
                    推荐成员
                  </span>
                  <span className="text-xs text-ink-muted tabular-nums">
                    {selectedMembers.length}/{MAX_MEMBERS}
                  </span>
                </div>

                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
                  <Input
                    data-testid="starter-pack-member-search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="搜索用户昵称添加成员..."
                    className="pl-9"
                  />
                </div>

                {searchQuery.trim() && (
                  <div className="max-h-44 overflow-y-auto rounded-2xl border border-line-subtle bg-surface-subtle/60 p-1.5">
                    {searching ? (
                      <div className="flex items-center justify-center gap-2 py-4 text-xs text-ink-muted">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span>搜索中...</span>
                      </div>
                    ) : searchResults.length === 0 ? (
                      <p className="py-4 text-center text-xs text-ink-muted">
                        未找到匹配的用户
                      </p>
                    ) : (
                      <div className="space-y-1">
                        {searchResults.map((candidate) => {
                          const alreadyAdded = selectedIdSet.has(candidate.id);
                          return (
                            <div
                              key={candidate.id}
                              className="flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 hover:bg-surface"
                            >
                              <div className="flex min-w-0 items-center gap-2.5">
                                <AvatarBadge
                                  seed={candidate.avatarSeed}
                                  nickname={candidate.nickname}
                                  avatarUrl={candidate.avatarUrl}
                                  size="sm"
                                />
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1">
                                    <span className="truncate text-sm font-medium text-ink-primary">
                                      {candidate.nickname}
                                    </span>
                                    {candidate.isOfficial && (
                                      <OfficialBadge
                                        label={candidate.officialBadge}
                                        size="sm"
                                      />
                                    )}
                                  </div>
                                  {candidate.bio && (
                                    <p className="truncate text-xs text-ink-muted">
                                      {candidate.bio}
                                    </p>
                                  )}
                                </div>
                              </div>
                              <Button
                                type="button"
                                size="sm"
                                variant={alreadyAdded ? 'outline' : 'default'}
                                disabled={
                                  alreadyAdded ||
                                  selectedMembers.length >= MAX_MEMBERS
                                }
                                onClick={() => handleAddCandidate(candidate)}
                                data-testid={`starter-pack-add-member-${candidate.id}`}
                                className="shrink-0"
                              >
                                <UserPlus className="mr-1 h-3.5 w-3.5" />
                                {alreadyAdded ? '已添加' : '添加'}
                              </Button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {loadingMembers ? (
                  <div className="flex items-center justify-center gap-2 rounded-2xl border border-line-subtle py-6 text-xs text-ink-muted">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>加载已有成员...</span>
                  </div>
                ) : selectedMembers.length === 0 ? (
                  <p className="rounded-2xl border border-dashed border-line-subtle px-4 py-5 text-center text-xs text-ink-muted">
                    暂未添加成员，可在上方搜索昵称添加（最多 {MAX_MEMBERS} 人）
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2 rounded-2xl border border-line-subtle bg-surface-subtle/40 p-2.5">
                    {selectedMembers.map((member) => (
                      <span
                        key={member.id}
                        data-testid={`starter-pack-selected-member-${member.id}`}
                        className="inline-flex items-center gap-1.5 rounded-full border border-line-subtle bg-surface py-1 pl-1.5 pr-2 text-xs font-medium text-ink-primary shadow-xs"
                      >
                        <AvatarBadge
                          seed={member.avatarSeed}
                          nickname={member.nickname}
                          avatarUrl={member.avatarUrl}
                          size="sm"
                        />
                        <span className="max-w-[10rem] truncate">
                          {member.nickname}
                        </span>
                        <button
                          type="button"
                          aria-label={`移除 ${member.nickname}`}
                          onClick={() => handleRemoveMember(member.id)}
                          className="ml-0.5 flex h-4 w-4 items-center justify-center rounded-full text-ink-muted transition hover:bg-surface-muted hover:text-danger-fg"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-line-subtle px-5 py-3.5">
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                disabled={submitting}
              >
                取消
              </Button>
              <Button
                type="submit"
                disabled={submitting || loadingMembers || !title.trim()}
                data-testid="starter-pack-submit-btn"
              >
                {submitting && (
                  <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                )}
                {isEdit ? '保存修改' : '创建关注包'}
              </Button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
