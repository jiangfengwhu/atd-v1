import {
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  FileText,
  Key,
  Loader2,
  Lock,
  LogOut,
  MessageSquare,
  Moon,
  RefreshCw,
  Send,
  ShieldAlert,
  Sun,
  Ticket,
  Trash2,
  TrendingUp,
  Users,
} from 'lucide-react';
import * as React from 'react';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import {
  TICKET_STATUS_META,
  TicketStatusBadge,
} from '@/components/TicketStatusBadge';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/input';
import { useTheme } from '@/hooks/useTheme';
import {
  type AdminFeedbackTicketItem,
  type AdminPostItem,
  type AdminSettings,
  type AdminTrendsStatusResponse,
  ApiError,
  api,
  type FeedbackTicketStatus,
  type TrendFilterMode,
  type TrendGeo,
} from '@/lib/api';
import { cn, formatRelativeTime } from '@/lib/utils';

const TICKET_REPLY_TEMPLATES: Partial<Record<FeedbackTicketStatus, string>> = {
  confirmed: '已确认收到你的反馈，我们已将此需求纳入评估与排期队列！',
  in_progress: '该反馈正在研发处理中，有新进展会第一时间在此同步。',
  launched: '好消息！你反馈的功能/体验优化现已正式上线，欢迎前往体验。',
  closed: '感谢你的反馈，该工单已归档关闭。',
};

export function AdminPage() {
  const { resolvedTheme, toggleTheme } = useTheme();
  const [checking, setChecking] = React.useState(true);
  const [authenticated, setAuthenticated] = React.useState(false);
  const [mustChangeDefault, setMustChangeDefault] = React.useState(false);

  // Login form
  const [loginPassword, setLoginPassword] = React.useState('');
  const [loggingIn, setLoggingIn] = React.useState(false);
  const [loginError, setLoginError] = React.useState<string | null>(null);

  // Settings form
  const [settings, setSettings] = React.useState<AdminSettings | null>(null);
  const [resendApiKey, setResendApiKey] = React.useState('');
  const [resendFromEmail, setResendFromEmail] = React.useState('');
  const [siteName, setSiteName] = React.useState('');
  const [savingSettings, setSavingSettings] = React.useState(false);
  const [settingsMsg, setSettingsMsg] = React.useState<string | null>(null);
  const [settingsErr, setSettingsErr] = React.useState<string | null>(null);

  // Password form
  const [currentPassword, setCurrentPassword] = React.useState('');
  const [newPassword, setNewPassword] = React.useState('');
  const [confirmPassword, setConfirmPassword] = React.useState('');
  const [savingPwd, setSavingPwd] = React.useState(false);
  const [pwdMsg, setPwdMsg] = React.useState<string | null>(null);
  const [pwdErr, setPwdErr] = React.useState<string | null>(null);

  // Posts moderation
  const [posts, setPosts] = React.useState<AdminPostItem[]>([]);
  const [deletingId, setDeletingId] = React.useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<AdminPostItem | null>(
    null,
  );
  const [deleteError, setDeleteError] = React.useState<string | null>(null);

  // Feedback tickets
  const [tickets, setTickets] = React.useState<AdminFeedbackTicketItem[]>([]);
  const [ticketFilter, setTicketFilter] = React.useState<
    'all' | FeedbackTicketStatus
  >('all');
  const [ticketStatusDrafts, setTicketStatusDrafts] = React.useState<
    Record<string, FeedbackTicketStatus>
  >({});
  const [ticketReplyDrafts, setTicketReplyDrafts] = React.useState<
    Record<string, string>
  >({});
  const [replyingTicketId, setReplyingTicketId] = React.useState<string | null>(
    null,
  );
  const [ticketMsg, setTicketMsg] = React.useState<string | null>(null);
  const [ticketErr, setTicketErr] = React.useState<string | null>(null);

  // Google Trends auto-collection panel
  const [trendsStatus, setTrendsStatus] =
    React.useState<AdminTrendsStatusResponse | null>(null);
  const [trendEnabled, setTrendEnabled] = React.useState(true);
  const [trendGeo, setTrendGeo] = React.useState<TrendGeo>('US');
  const [trendMaxPosts, setTrendMaxPosts] = React.useState(3);
  const [trendFilterMode, setTrendFilterMode] =
    React.useState<TrendFilterMode>('tech_only');
  const [savingTrendsConfig, setSavingTrendsConfig] = React.useState(false);
  const [syncingTrends, setSyncingTrends] = React.useState(false);
  const [trendsMsg, setTrendsMsg] = React.useState<string | null>(null);
  const [trendsErr, setTrendsErr] = React.useState<string | null>(null);

  const loadDashboard = React.useCallback(async () => {
    const [cfg, postRes, ticketRes, trendsRes] = await Promise.all([
      api.adminGetSettings(),
      api.adminListPosts(),
      api.adminListFeedbackTickets(),
      api.adminGetTrendsStatus(),
    ]);
    setSettings(cfg);
    setResendFromEmail(cfg.resendFromEmail);
    setSiteName(cfg.siteName);
    setPosts(postRes.posts);
    setTickets(ticketRes.tickets);
    setTrendsStatus(trendsRes);
    setTrendEnabled(trendsRes.config.enabled);
    setTrendGeo(trendsRes.config.geo);
    setTrendMaxPosts(trendsRes.config.maxPostsPerRun);
    setTrendFilterMode(trendsRes.config.filterMode);
  }, []);

  React.useEffect(() => {
    document.title = '系统管理后台';
    api
      .adminMe()
      .then(async (res) => {
        if (res.authenticated) {
          setAuthenticated(true);
          setMustChangeDefault(Boolean(res.mustChangeDefaultPassword));
          await loadDashboard();
        }
      })
      .catch(() => {})
      .finally(() => setChecking(false));
  }, [loadDashboard]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setLoggingIn(true);
    try {
      const res = await api.adminLogin(loginPassword);
      setAuthenticated(true);
      setMustChangeDefault(res.mustChangeDefaultPassword);
      setLoginPassword('');
      await loadDashboard();
    } catch (err) {
      setLoginError(err instanceof ApiError ? err.message : '登录失败');
    } finally {
      setLoggingIn(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSettingsMsg(null);
    setSettingsErr(null);
    setSavingSettings(true);
    try {
      const payload: {
        resendApiKey?: string;
        resendFromEmail?: string;
        siteName?: string;
      } = {
        resendFromEmail: resendFromEmail.trim(),
        siteName: siteName.trim(),
      };
      if (resendApiKey.trim()) {
        payload.resendApiKey = resendApiKey.trim();
      }
      const res = await api.adminSaveSettings(payload);
      setResendApiKey('');
      setSettings((prev) =>
        prev
          ? {
              ...prev,
              hasResendApiKey: res.hasResendApiKey,
              resendApiKeyMasked: res.resendApiKeyMasked,
              resendFromEmail: res.resendFromEmail,
              siteName: res.siteName,
            }
          : prev,
      );
      setSettingsMsg('配置已保存并即时生效');
    } catch (err) {
      setSettingsErr(err instanceof ApiError ? err.message : '保存配置失败');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleClearResendKey = async () => {
    setSettingsMsg(null);
    setSettingsErr(null);
    setSavingSettings(true);
    try {
      const res = await api.adminSaveSettings({ resendApiKey: '' });
      setSettings((prev) =>
        prev
          ? {
              ...prev,
              hasResendApiKey: res.hasResendApiKey,
              resendApiKeyMasked: res.resendApiKeyMasked,
            }
          : prev,
      );
      setSettingsMsg('已清空 Resend API Key');
    } catch (err) {
      setSettingsErr(err instanceof ApiError ? err.message : '清空失败');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwdMsg(null);
    setPwdErr(null);
    if (newPassword.length < 6) {
      setPwdErr('新密码至少需要 6 个字符');
      return;
    }
    if (confirmPassword && newPassword !== confirmPassword) {
      setPwdErr('两次输入的新密码不一致');
      return;
    }
    setSavingPwd(true);
    try {
      await api.adminChangePassword(currentPassword, newPassword);
      setMustChangeDefault(newPassword === 'admin');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPwdMsg('管理员密码修改成功');
    } catch (err) {
      setPwdErr(err instanceof ApiError ? err.message : '修改密码失败');
    } finally {
      setSavingPwd(false);
    }
  };

  const handleConfirmDeletePost = async () => {
    if (!deleteTarget || deletingId) return;
    const id = deleteTarget.id;
    setDeletingId(id);
    setDeleteError(null);
    try {
      await api.adminDeletePost(id);
      setPosts((prev) => prev.filter((p) => p.id !== id));
      setSettings((prev) =>
        prev
          ? {
              ...prev,
              stats: {
                ...prev.stats,
                postsCount: Math.max(0, prev.stats.postsCount - 1),
              },
            }
          : prev,
      );
      setDeleteTarget(null);
    } catch (err) {
      setDeleteError(
        err instanceof ApiError ? err.message : '下架删除失败，请稍后重试',
      );
    } finally {
      setDeletingId(null);
    }
  };

  const handleLogout = async () => {
    await api.adminLogout().catch(() => {});
    setAuthenticated(false);
    setSettings(null);
    setPosts([]);
    setTickets([]);
    setDeleteTarget(null);
    setDeleteError(null);
    setTrendsStatus(null);
  };

  const handleSaveTrendsConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setTrendsMsg(null);
    setTrendsErr(null);
    setSavingTrendsConfig(true);
    try {
      const res = await api.adminUpdateTrendsConfig({
        enabled: trendEnabled,
        geo: trendGeo,
        maxPostsPerRun: trendMaxPosts,
        filterMode: trendFilterMode,
      });
      setTrendsStatus((prev) =>
        prev ? { ...prev, config: res.config } : prev,
      );
      setTrendsMsg('热点采集配置已保存并即时生效');
    } catch (err) {
      setTrendsErr(err instanceof ApiError ? err.message : '保存趋势配置失败');
    } finally {
      setSavingTrendsConfig(false);
    }
  };

  const handleManualTrendsSync = async () => {
    setTrendsMsg(null);
    setTrendsErr(null);
    setSyncingTrends(true);
    try {
      const res = await api.adminTriggerTrendsSync({
        geo: trendGeo,
        maxPostsPerRun: trendMaxPosts,
        filterMode: trendFilterMode,
      });
      setTrendsMsg(
        `同步完成：抓取 ${res.run.fetchedCount} 条，命中 ${res.run.matchedCount} 条，新发帖 ${res.run.publishedCount} 篇，更新 ${res.run.updatedCount} 条`,
      );
      await loadDashboard();
    } catch (err) {
      setTrendsErr(err instanceof ApiError ? err.message : '手动同步失败');
      api
        .adminGetTrendsStatus()
        .then((fresh) => setTrendsStatus(fresh))
        .catch(() => {});
    } finally {
      setSyncingTrends(false);
    }
  };

  const getTicketTargetStatus = (
    ticket: AdminFeedbackTicketItem,
  ): FeedbackTicketStatus => {
    const existing = ticketStatusDrafts[ticket.id];
    if (existing) return existing;
    return ticket.status === 'pending' ? 'confirmed' : 'launched';
  };

  const handleSelectTicketStatus = (
    ticketId: string,
    nextStatus: FeedbackTicketStatus,
  ) => {
    setTicketStatusDrafts((prev) => ({ ...prev, [ticketId]: nextStatus }));
    setTicketReplyDrafts((prev) => {
      const current = (prev[ticketId] || '').trim();
      const isTemplate = Object.values(TICKET_REPLY_TEMPLATES).includes(
        current,
      );
      if (!current || isTemplate) {
        return {
          ...prev,
          [ticketId]: TICKET_REPLY_TEMPLATES[nextStatus] ?? '',
        };
      }
      return prev;
    });
  };

  const handleReplyTicket = async (ticket: AdminFeedbackTicketItem) => {
    const targetStatus = getTicketTargetStatus(ticket);
    const replyContent = (
      ticketReplyDrafts[ticket.id] ??
      TICKET_REPLY_TEMPLATES[targetStatus] ??
      ''
    ).trim();

    if (!replyContent) {
      setTicketErr('请输入工单回复内容');
      return;
    }

    setReplyingTicketId(ticket.id);
    setTicketErr(null);
    setTicketMsg(null);
    try {
      const res = await api.adminReplyFeedbackTicket(ticket.id, {
        status: targetStatus,
        content: replyContent,
      });
      setTickets((prev) =>
        prev.map((item) =>
          item.id === ticket.id
            ? {
                ...item,
                ...res.ticket,
                post: {
                  ...item.post,
                  commentsCount: item.post.commentsCount + 1,
                },
              }
            : item,
        ),
      );
      setTicketReplyDrafts((prev) => ({ ...prev, [ticket.id]: '' }));
      setTicketMsg(
        `工单已更新为「${res.ticket.statusLabel}」并在原帖下发表官方回复`,
      );
    } catch (err) {
      setTicketErr(err instanceof ApiError ? err.message : '回复工单失败');
    } finally {
      setReplyingTicketId(null);
    }
  };

  const filteredTickets =
    ticketFilter === 'all'
      ? tickets
      : tickets.filter((t) => t.status === ticketFilter);

  if (checking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-zinc-950 text-zinc-400">
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>
    );
  }

  if (!authenticated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-zinc-950 px-4">
        <div className="w-full max-w-sm rounded-3xl border border-zinc-800 bg-zinc-900/90 p-7 shadow-2xl">
          <div className="mb-5 flex h-11 w-11 items-center justify-center rounded-2xl bg-zinc-800 text-blue-400">
            <Lock className="h-5 w-5" />
          </div>
          <h1 className="text-xl font-bold text-white">管理控制台</h1>
          <p className="mt-1 text-xs text-zinc-400">
            请输入管理员密码以配置 Resend 邮件密钥与社区内容。
          </p>

          <form onSubmit={handleLogin} className="mt-6 space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="admin-password"
                className="text-xs font-medium text-zinc-300"
              >
                管理员密码
              </label>
              <Input
                id="admin-password"
                type="password"
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="请输入管理员密码"
                className="border-zinc-700 bg-zinc-950 text-white placeholder:text-zinc-500"
              />
            </div>

            {loginError && (
              <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-400">
                {loginError}
              </div>
            )}

            <Button
              type="submit"
              disabled={loggingIn}
              className="h-10 w-full rounded-xl bg-white text-zinc-900 hover:bg-zinc-200"
            >
              {loggingIn ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              进入后台
            </Button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900 dark:bg-[#0B1120] dark:text-slate-100">
      <header className="border-b border-zinc-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-zinc-900 text-white dark:bg-blue-600">
              <Lock className="h-4 w-4" />
            </span>
            <div>
              <h1 className="text-base font-bold text-zinc-900 dark:text-slate-100">
                社区管理后台
              </h1>
              <p className="text-xs text-zinc-500 dark:text-slate-400">
                Resend 邮件配置 · 安全改密 · 内容治理
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              data-testid="admin-theme-toggle"
              onClick={toggleTheme}
              aria-label={
                resolvedTheme === 'dark' ? '切换至浅色模式' : '切换至深色模式'
              }
              className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
            >
              {resolvedTheme === 'dark' ? (
                <Sun className="h-4 w-4 text-amber-400" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                window.location.href = '/';
              }}
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              返回社区
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleLogout}
            >
              <LogOut className="h-3.5 w-3.5" />
              退出
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6">
        {mustChangeDefault && (
          <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-amber-900">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div className="text-xs leading-relaxed">
              <p className="font-bold text-sm">
                安全提醒：当前仍在使用默认初始密码 admin
              </p>
              <p className="mt-0.5 text-amber-800">
                为防止后台被未授权访问，请尽快在下方「修改管理员密码」卡片中设置高强度密码。
              </p>
            </div>
          </div>
        )}

        {/* Stats */}
        {settings && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between text-xs font-medium text-zinc-500 dark:text-slate-400">
                <span>注册用户</span>
                <Users className="h-4 w-4 text-zinc-400" />
              </div>
              <p className="mt-2 text-2xl font-extrabold">
                {settings.stats.usersCount}
              </p>
            </div>
            <div className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between text-xs font-medium text-zinc-500 dark:text-slate-400">
                <span>图文帖子</span>
                <FileText className="h-4 w-4 text-zinc-400" />
              </div>
              <p className="mt-2 text-2xl font-extrabold">
                {settings.stats.postsCount}
              </p>
            </div>
            <div className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between text-xs font-medium text-zinc-500 dark:text-slate-400">
                <span>互动评论</span>
                <MessageSquare className="h-4 w-4 text-zinc-400" />
              </div>
              <p className="mt-2 text-2xl font-extrabold">
                {settings.stats.commentsCount}
              </p>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Resend & Site Settings */}
          <section className="rounded-2xl border border-zinc-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Key className="h-4 w-4 text-blue-600" />
                <h2 className="text-base font-bold">Resend 邮件与站点配置</h2>
              </div>
              {settings?.hasResendApiKey && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                  <CheckCircle2 className="h-3 w-3" />
                  已配置 ({settings.resendApiKeyMasked})
                </span>
              )}
            </div>

            <form onSubmit={handleSaveSettings} className="space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="resend-api-key"
                  className="text-xs font-semibold text-zinc-700"
                >
                  Resend API Key
                </label>
                <Input
                  id="resend-api-key"
                  type="password"
                  value={resendApiKey}
                  onChange={(e) => setResendApiKey(e.target.value)}
                  placeholder="re_...（留空则保持当前配置）"
                />
                {settings?.hasResendApiKey && (
                  <div className="flex items-center justify-between text-[11px] text-zinc-500">
                    <span>当前脱敏密钥：{settings.resendApiKeyMasked}</span>
                    <button
                      type="button"
                      onClick={handleClearResendKey}
                      className="text-red-500 hover:underline"
                    >
                      清空密钥
                    </button>
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="resend-from-email"
                  className="text-xs font-semibold text-zinc-700"
                >
                  发件人邮箱（From Email）
                </label>
                <Input
                  id="resend-from-email"
                  value={resendFromEmail}
                  onChange={(e) => setResendFromEmail(e.target.value)}
                  placeholder="onboarding@resend.dev"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="site-name"
                  className="text-xs font-semibold text-zinc-700"
                >
                  社区名称
                </label>
                <Input
                  id="site-name"
                  value={siteName}
                  onChange={(e) => setSiteName(e.target.value)}
                  placeholder="dev社区"
                />
              </div>

              {settingsMsg && (
                <p className="rounded-xl bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700">
                  {settingsMsg}
                </p>
              )}
              {settingsErr && (
                <p className="rounded-xl bg-red-50 px-3 py-2 text-xs font-medium text-red-600">
                  {settingsErr}
                </p>
              )}

              <Button
                type="submit"
                disabled={savingSettings}
                className="w-full rounded-xl"
              >
                {savingSettings && <Loader2 className="h-4 w-4 animate-spin" />}
                保存配置
              </Button>
            </form>
          </section>

          {/* Change Admin Password */}
          <section className="rounded-2xl border border-zinc-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-4 flex items-center gap-2">
              <Lock className="h-4 w-4 text-indigo-500" />
              <h2 className="text-base font-bold">修改管理员密码</h2>
            </div>

            <form onSubmit={handleChangePassword} className="space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="cur-pwd"
                  className="text-xs font-semibold text-zinc-700"
                >
                  当前密码
                </label>
                <Input
                  id="cur-pwd"
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="输入当前管理员密码"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="new-pwd"
                  className="text-xs font-semibold text-zinc-700"
                >
                  新密码（至少 6 位）
                </label>
                <Input
                  id="new-pwd"
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="输入新密码"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="confirm-pwd"
                  className="text-xs font-semibold text-zinc-700"
                >
                  确认新密码
                </label>
                <Input
                  id="confirm-pwd"
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="再次输入新密码"
                />
              </div>

              {pwdMsg && (
                <p className="rounded-xl bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700">
                  {pwdMsg}
                </p>
              )}
              {pwdErr && (
                <p className="rounded-xl bg-red-50 px-3 py-2 text-xs font-medium text-red-600">
                  {pwdErr}
                </p>
              )}

              <Button
                type="submit"
                variant="outline"
                disabled={savingPwd}
                className="w-full rounded-xl"
              >
                {savingPwd && <Loader2 className="h-4 w-4 animate-spin" />}
                更新管理员密码
              </Button>
            </form>
          </section>
        </div>

        {/* Google Trends Auto-Post Control Panel */}
        <section
          data-testid="admin-trends-section"
          className="rounded-2xl border border-zinc-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-emerald-600" />
              <h2 className="text-base font-bold">
                Google Trends 热点自动采集与发帖（@热点观察）
              </h2>
              <span
                className={cn(
                  'rounded-full px-2.5 py-0.5 text-[11px] font-semibold',
                  trendEnabled
                    ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                    : 'bg-zinc-100 text-zinc-600 dark:bg-slate-800 dark:text-slate-300',
                )}
              >
                {trendEnabled ? '定时采集已开启' : '定时采集已暂停'}
              </span>
            </div>

            <Button
              type="button"
              size="sm"
              disabled={syncingTrends}
              data-testid="trends-manual-sync-btn"
              onClick={handleManualTrendsSync}
              className="rounded-xl"
            >
              {syncingTrends ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              立即同步一次
            </Button>
          </div>

          <form
            onSubmit={handleSaveTrendsConfig}
            className="grid grid-cols-1 gap-4 rounded-xl border border-zinc-100 bg-zinc-50/70 p-4 sm:grid-cols-2 lg:grid-cols-5 dark:border-slate-800 dark:bg-slate-800/40"
          >
            <div className="space-y-1.5">
              <span className="text-xs font-semibold text-zinc-700 dark:text-slate-300">
                Cron 自动发帖
              </span>
              <button
                type="button"
                data-testid="trends-enabled-toggle"
                onClick={() => setTrendEnabled((prev) => !prev)}
                className={cn(
                  'flex h-9 w-full items-center justify-center rounded-xl border text-xs font-semibold transition',
                  trendEnabled
                    ? 'border-emerald-600 bg-emerald-600 text-white'
                    : 'border-zinc-300 bg-white text-zinc-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300',
                )}
              >
                {trendEnabled ? '已开启（每 4 小时）' : '已暂停'}
              </button>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="trends-geo"
                className="text-xs font-semibold text-zinc-700 dark:text-slate-300"
              >
                目标地区
              </label>
              <select
                id="trends-geo"
                data-testid="trends-geo-select"
                value={trendGeo}
                onChange={(e) => setTrendGeo(e.target.value as TrendGeo)}
                className="h-9 w-full rounded-xl border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                <option value="US">美国 (US)</option>
                <option value="TW">中国台湾 (TW)</option>
                <option value="HK">中国香港 (HK)</option>
                <option value="JP">日本 (JP)</option>
                <option value="SG">新加坡 (SG)</option>
                <option value="GB">英国 (GB)</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="trends-max-posts"
                className="text-xs font-semibold text-zinc-700 dark:text-slate-300"
              >
                单次发帖上限 (1-10)
              </label>
              <Input
                id="trends-max-posts"
                data-testid="trends-max-posts-input"
                type="number"
                min={1}
                max={10}
                value={trendMaxPosts}
                onChange={(e) => {
                  const next = Number.parseInt(e.target.value, 10);
                  setTrendMaxPosts(
                    Number.isFinite(next) ? Math.max(1, Math.min(10, next)) : 3,
                  );
                }}
                className="h-9"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="trends-filter-mode"
                className="text-xs font-semibold text-zinc-700 dark:text-slate-300"
              >
                关键词过滤策略
              </label>
              <select
                id="trends-filter-mode"
                data-testid="trends-filter-mode-select"
                value={trendFilterMode}
                onChange={(e) =>
                  setTrendFilterMode(e.target.value as TrendFilterMode)
                }
                className="h-9 w-full rounded-xl border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                <option value="tech_only">仅开发者/科技热点</option>
                <option value="balanced">科技优先 + 高热度均衡</option>
                <option value="all">全部热点（排除黑名单）</option>
              </select>
            </div>

            <div className="flex items-end">
              <Button
                type="submit"
                variant="outline"
                disabled={savingTrendsConfig}
                data-testid="trends-save-config-btn"
                className="h-9 w-full rounded-xl"
              >
                {savingTrendsConfig && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                )}
                保存趋势配置
              </Button>
            </div>
          </form>

          {trendsMsg && (
            <p className="mt-3 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700">
              {trendsMsg}
            </p>
          )}
          {trendsErr && (
            <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-xs font-medium text-red-600">
              {trendsErr}
            </p>
          )}

          {trendsStatus && (
            <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div>
                <div className="mb-2 flex items-center justify-between text-xs font-semibold text-zinc-600 dark:text-slate-300">
                  <span>最近同步批次日志 ({trendsStatus.stats.totalRuns})</span>
                  <span>累计发帖 {trendsStatus.stats.totalPublished} 篇</span>
                </div>
                {trendsStatus.recentRuns.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-zinc-200 py-6 text-center text-xs text-zinc-400 dark:border-slate-700">
                    暂无同步记录，可点击右上角「立即同步一次」或等待 Cron 触发
                  </p>
                ) : (
                  <div
                    data-testid="trends-runs-list"
                    className="space-y-2 max-h-64 overflow-y-auto pr-1"
                  >
                    {trendsStatus.recentRuns.map((run) => (
                      <div
                        key={run.id}
                        className="rounded-xl border border-zinc-200/80 bg-zinc-50/50 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-800/40"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={cn(
                                'rounded-full px-2 py-0.5 text-[10px] font-semibold',
                                run.status === 'success' &&
                                  'bg-emerald-100 text-emerald-700',
                                run.status === 'failed' &&
                                  'bg-red-100 text-red-700',
                                run.status === 'skipped' &&
                                  'bg-zinc-200 text-zinc-700',
                                run.status === 'running' &&
                                  'bg-blue-100 text-blue-700',
                              )}
                            >
                              {run.status === 'success'
                                ? '成功'
                                : run.status === 'failed'
                                  ? '失败'
                                  : run.status === 'skipped'
                                    ? '已跳过'
                                    : '执行中'}
                            </span>
                            <span className="font-semibold text-zinc-800 dark:text-slate-200">
                              {run.triggerSource === 'cron' ? '定时' : '手动'} ·{' '}
                              {run.geo}
                            </span>
                          </div>
                          <span className="text-[11px] text-zinc-400">
                            {formatRelativeTime(run.startedAt)}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] text-zinc-500 dark:text-slate-400">
                          抓取 {run.fetchedCount} · 命中 {run.matchedCount} ·
                          发帖 {run.publishedCount} · 更新 {run.updatedCount}
                        </p>
                        {run.errorMessage && (
                          <p className="mt-1 text-[11px] text-red-500 break-all">
                            {run.errorMessage}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between text-xs font-semibold text-zinc-600 dark:text-slate-300">
                  <span>最近追踪趋势词</span>
                  <span>去重窗口 {trendsStatus.config.dedupWindowHours}h</span>
                </div>
                {trendsStatus.recentTopics.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-zinc-200 py-6 text-center text-xs text-zinc-400 dark:border-slate-700">
                    暂无趋势词快照
                  </p>
                ) : (
                  <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                    {trendsStatus.recentTopics.map((topic) => (
                      <div
                        key={topic.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-zinc-200/80 bg-zinc-50/50 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-800/40"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-zinc-800 dark:text-slate-100">
                            {topic.rawTitle}{' '}
                            <span className="font-normal text-zinc-400">
                              #{topic.normalizedTag}
                            </span>
                          </p>
                          <p className="text-[11px] text-zinc-500 dark:text-slate-400">
                            {topic.geo} · 热度 {topic.approxTraffic || 'N/A'} ·
                            状态 {topic.status}
                          </p>
                        </div>
                        {topic.postId && (
                          <a
                            href={`/posts/${encodeURIComponent(topic.postId)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-blue-600 hover:underline dark:text-blue-400"
                          >
                            查看帖子
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </section>

        {/* Feedback Tickets Management */}
        <section
          data-testid="admin-feedback-tickets-section"
          className="rounded-2xl border border-zinc-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Ticket className="h-4 w-4 text-blue-600" />
              <h2 className="text-base font-bold">反馈工单管理（@官方反馈）</h2>
              <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-xs font-semibold text-zinc-600">
                {tickets.length}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  'all',
                  'pending',
                  'confirmed',
                  'in_progress',
                  'launched',
                  'closed',
                ] as const
              ).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setTicketFilter(st)}
                  className={cn(
                    'rounded-full px-3 py-1 text-xs font-semibold transition',
                    ticketFilter === st
                      ? 'bg-zinc-900 text-white'
                      : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200',
                  )}
                >
                  {st === 'all' ? '全部' : TICKET_STATUS_META[st].label}
                </button>
              ))}
            </div>
          </div>

          {ticketMsg && (
            <p className="mb-4 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700">
              {ticketMsg}
            </p>
          )}
          {ticketErr && (
            <p className="mb-4 rounded-xl bg-red-50 px-3 py-2 text-xs font-medium text-red-600">
              {ticketErr}
            </p>
          )}

          {filteredTickets.length === 0 ? (
            <p className="py-8 text-center text-xs text-zinc-400">
              暂无匹配的反馈工单
            </p>
          ) : (
            <div className="space-y-4">
              {filteredTickets.map((ticket) => {
                const targetStatus = getTicketTargetStatus(ticket);
                const draftText =
                  ticketReplyDrafts[ticket.id] ??
                  TICKET_REPLY_TEMPLATES[targetStatus] ??
                  '';
                const isSubmitting = replyingTicketId === ticket.id;

                return (
                  <div
                    key={ticket.id}
                    data-testid={`admin-ticket-${ticket.id}`}
                    className="rounded-2xl border border-zinc-200/90 bg-zinc-50/50 p-4 space-y-3 dark:border-slate-800 dark:bg-slate-800/50"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <TicketStatusBadge status={ticket.status} prefix="" />
                        <span className="text-xs font-semibold text-zinc-800 dark:text-slate-100">
                          {ticket.author.nickname}
                        </span>
                        <span className="text-[11px] text-zinc-400">
                          ({ticket.author.email})
                        </span>
                        <span className="text-[11px] text-zinc-400">
                          · {formatRelativeTime(ticket.createdAt)}
                        </span>
                      </div>

                      <a
                        href={`/posts/${encodeURIComponent(ticket.postId)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400"
                      >
                        查看原帖 ({ticket.post.commentsCount} 评论)
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>

                    <p className="rounded-xl border border-zinc-200/70 bg-white px-3.5 py-2.5 text-sm text-slate-800 whitespace-pre-wrap dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                      {ticket.post.content}
                    </p>

                    {ticket.statusNote && (
                      <p className="text-xs text-slate-500">
                        最新官方答复：
                        <span className="text-slate-700">
                          {ticket.statusNote}
                        </span>
                      </p>
                    )}

                    <div className="flex flex-col gap-2.5 pt-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-semibold text-zinc-600 mr-1">
                          流转至状态：
                        </span>
                        {(
                          [
                            'confirmed',
                            'in_progress',
                            'launched',
                            'closed',
                          ] as const
                        ).map((st) => (
                          <button
                            key={st}
                            type="button"
                            data-testid={`ticket-status-btn-${ticket.id}-${st}`}
                            onClick={() =>
                              handleSelectTicketStatus(ticket.id, st)
                            }
                            className={cn(
                              'rounded-full border px-3 py-1 text-xs font-semibold transition',
                              targetStatus === st
                                ? 'border-blue-600 bg-blue-600 text-white'
                                : 'border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-100',
                            )}
                          >
                            {TICKET_STATUS_META[st].label}
                          </button>
                        ))}
                      </div>

                      <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                        <Textarea
                          rows={2}
                          value={draftText}
                          onChange={(e) =>
                            setTicketReplyDrafts((prev) => ({
                              ...prev,
                              [ticket.id]: e.target.value,
                            }))
                          }
                          placeholder="输入官方回复内容，将同步评论到原帖下并通知反馈者..."
                          className="min-h-[64px] flex-1 bg-white text-xs"
                        />
                        <Button
                          type="button"
                          size="sm"
                          disabled={isSubmitting || !draftText.trim()}
                          data-testid={`ticket-reply-submit-${ticket.id}`}
                          onClick={() => handleReplyTicket(ticket)}
                          className="h-9 shrink-0 rounded-xl px-4"
                        >
                          {isSubmitting ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Send className="h-3.5 w-3.5" />
                          )}
                          确认并回复原帖
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Posts Moderation */}
        <section className="rounded-2xl border border-zinc-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="mb-4 text-base font-bold">
            内容管理（最新 50 条图文）
          </h2>
          {posts.length === 0 ? (
            <p className="py-8 text-center text-xs text-zinc-400">
              暂无社区图文
            </p>
          ) : (
            <div className="divide-y divide-zinc-100 dark:divide-slate-800">
              {posts.map((post) => (
                <div
                  key={post.id}
                  className="flex items-center justify-between gap-4 py-3.5 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {post.contentPreview || post.content}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                      {post.author.nickname} ({post.author.email}) ·{' '}
                      {formatRelativeTime(post.createdAt)} · 点赞{' '}
                      {post.likesCount} · 评论 {post.commentsCount}
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={deletingId === post.id}
                    onClick={() => {
                      setDeleteError(null);
                      setDeleteTarget(post);
                    }}
                    className="shrink-0 text-red-500 hover:bg-red-50 hover:text-red-600 dark:text-red-400 dark:hover:bg-red-950/60"
                  >
                    {deletingId === post.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="h-3.5 w-3.5" />
                    )}
                    下架删除
                  </Button>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!deletingId && !open) {
            setDeleteTarget(null);
            setDeleteError(null);
          }
        }}
        title="确认下架并删除该动态？"
        description="下架删除后将永久移除该动态及其全部评论与互动数据，此操作无法撤销。"
        confirmLabel="确认下架删除"
        cancelLabel="取消"
        variant="destructive"
        loading={Boolean(deletingId)}
        error={deleteError}
        onConfirm={handleConfirmDeletePost}
        testId="admin-delete-post-confirm-dialog"
      >
        {deleteTarget && (
          <div className="rounded-2xl border border-slate-200/80 bg-slate-50/90 p-3.5 text-xs dark:border-slate-700/80 dark:bg-slate-800/70">
            <div className="flex items-center justify-between gap-2 text-slate-500 dark:text-slate-400">
              <span className="truncate font-semibold text-slate-800 dark:text-slate-100">
                作者：{deleteTarget.author.nickname}
              </span>
              <span className="shrink-0">
                {deleteTarget.commentsCount} 条评论
              </span>
            </div>
            <p className="mt-1.5 line-clamp-3 whitespace-pre-wrap text-slate-600 dark:text-slate-300">
              {deleteTarget.contentPreview || deleteTarget.content}
            </p>
          </div>
        )}
      </ConfirmDialog>
    </div>
  );
}
