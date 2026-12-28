export interface AuthPromptContext {
  title: string;
  description?: string;
}

export type RequireAuthHandler = (
  action?: () => void,
  context?: AuthPromptContext,
) => void;

export const DEFAULT_LOGIN_DIALOG_COPY = {
  title: '邮箱验证码登录',
  description: '无需记住密码，输入邮箱获取 6 位一次性验证码即可加入社区。',
} as const;

export const DEFAULT_ADD_ACCOUNT_DIALOG_COPY = {
  title: '添加其他账号',
  description: '验证另一个邮箱账号，即可在同一浏览器中随时一键切换身份。',
} as const;

export const DEFAULT_CONTEXT_LOGIN_DESCRIPTION =
  '完成邮箱验证码登录后，将继续完成你刚才的操作。';

export const AUTH_PROMPT_CONTEXTS = {
  like: {
    title: '登录后继续点赞',
    description: '完成登录后将自动为你点赞该动态，无需再次点击。',
  },
  bookmark: {
    title: '登录后继续收藏',
    description: '完成登录后将自动为你收藏该动态，方便随时回顾。',
  },
  repost: {
    title: '登录后继续转发',
    description: '完成登录后将自动为你转发该动态。',
  },
  follow: {
    title: '登录后继续关注',
    description: '完成登录后将自动关注该作者并更新关注状态。',
  },
  followAllRecommended: {
    title: '登录后一键关注推荐作者',
    description: '完成登录后将自动关注当前推荐的作者。',
  },
  pollVoteSingle: {
    title: '登录后自动提交投票',
    description: '完成登录后将自动为你提交所选投票选项并展示投票结果。',
  },
  pollSelectMultiple: {
    title: '登录后继续参与投票',
    description: '完成登录后将保留你刚才勾选的选项，可继续选择或点击提交。',
  },
  pollSubmitMultiple: {
    title: '登录后提交投票',
    description: '完成登录后将自动为你提交当前已勾选的投票选项。',
  },
  topicFollow: {
    title: '登录后继续关注话题',
    description: '完成登录后将自动关注该话题。',
  },
  muteThread: {
    title: '登录后继续静音对话',
    description: '完成登录后将自动静音此对话通知。',
  },
  comment: {
    title: '登录后继续发表评论',
    description: '完成登录后即可参与该动态的评论与互动。',
  },
  reply: {
    title: '登录后继续回复评论',
    description: '完成登录后将自动打开回复输入框。',
  },
  commentSortFollowing: {
    title: '登录后按关注优先查看评论',
    description: '完成登录后将自动切换为优先展示已关注作者的评论。',
  },
  safetyAction: {
    title: '登录后继续当前操作',
    description: '完成登录后将自动继续刚才的安全或管理操作。',
  },
  restrictedProfile: {
    title: '登录后查看用户主页',
    description:
      '该用户已设置对未登录访客隐藏主页与动态，完成登录后即可查看完整内容。',
  },
  restrictedPost: {
    title: '登录后查看动态详情',
    description:
      '该动态作者已设置对未登录访客隐藏内容，完成登录后即可查看完整动态与评论。',
  },
  restrictedStarterPack: {
    title: '登录后查看关注包',
    description:
      '该关注包创建者已设置对未登录访客隐藏内容，完成登录后即可查看完整关注包与成员。',
  },
  restrictedList: {
    title: '登录后查看精选列表',
    description:
      '该列表创建者已设置对未登录访客隐藏内容，完成登录后即可查看列表动态与成员。',
  },
  restrictedQuotedPost: {
    title: '登录后查看引用动态',
    description:
      '被引用的动态作者已设置对未登录访客隐藏内容，完成登录后即可查看完整引用动态。',
  },
} as const satisfies Record<string, AuthPromptContext>;

export interface ResolvedAuthDialogCopy {
  title: string;
  description: string;
  hasContext: boolean;
}

export function resolveAuthDialogCopy(
  mode: 'login' | 'add',
  promptContext?: AuthPromptContext | null,
): ResolvedAuthDialogCopy {
  if (mode === 'add') {
    return {
      title: DEFAULT_ADD_ACCOUNT_DIALOG_COPY.title,
      description: DEFAULT_ADD_ACCOUNT_DIALOG_COPY.description,
      hasContext: false,
    };
  }

  const trimmedTitle = promptContext?.title?.trim();
  const trimmedDescription = promptContext?.description?.trim();

  if (trimmedTitle || trimmedDescription) {
    return {
      title: trimmedTitle || DEFAULT_LOGIN_DIALOG_COPY.title,
      description: trimmedDescription || DEFAULT_CONTEXT_LOGIN_DESCRIPTION,
      hasContext: true,
    };
  }

  return {
    title: DEFAULT_LOGIN_DIALOG_COPY.title,
    description: DEFAULT_LOGIN_DIALOG_COPY.description,
    hasContext: false,
  };
}
