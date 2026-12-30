import type {
  SiteAnnouncementStatus,
  SiteAnnouncementTone,
} from '@shared/site-announcements';
import { requestJson, UPLOAD_REQUEST_TIMEOUT_MS } from '@/lib/apiClient';
import type {
  CommentItem,
  FeedbackTicketStatus,
  FeedbackTicketSummary,
  ReportReasonCategory,
  ReportStatus,
  ReportTargetType,
} from '@/lib/apiTypes';

export interface AdminReportItem {
  id: string;
  targetType: ReportTargetType;
  targetId: string;
  reasonCategory: ReportReasonCategory;
  reasonLabel: string;
  details: string;
  contentSnapshot: string;
  snapshot: Record<string, unknown> | null;
  status: ReportStatus;
  statusLabel: string;
  resolutionNote: string;
  handledAt: string | null;
  createdAt: string;
  updatedAt: string;
  targetExists: boolean;
  reporter: {
    id: string;
    nickname: string;
    email: string;
  };
  targetAuthor: {
    id: string;
    nickname: string;
    email: string;
  };
}

export type TrendGeo = 'US' | 'TW' | 'HK' | 'JP' | 'SG' | 'GB';
export type TrendFilterMode = 'tech_only' | 'balanced' | 'all';

export interface AdminTrendConfig {
  enabled: boolean;
  geo: TrendGeo;
  maxPostsPerRun: number;
  filterMode: TrendFilterMode;
  dedupWindowHours: number;
  updatedAt: string;
}

export interface AdminTrendRunItem {
  id: string;
  triggerSource: 'cron' | 'manual';
  geo: string;
  status: 'running' | 'success' | 'skipped' | 'failed';
  fetchedCount: number;
  matchedCount: number;
  publishedCount: number;
  updatedCount: number;
  errorMessage: string;
  startedAt: string;
  finishedAt: string | null;
}

export interface AdminTrendTopicItem {
  id: string;
  trendKey: string;
  geo: string;
  rawTitle: string;
  normalizedTag: string;
  approxTraffic: string;
  approxTrafficNum: number;
  relevanceScore: number;
  sourceAttribution: string;
  status: string;
  postId: string | null;
  firstSeenAt: string;
  lastSeenAt: string;
}

export interface AdminTrendPipelineHealth {
  totalPublishedPosts: number;
  latestPublishedAt: string | null;
  isStaleOver6h: boolean;
  missingCoverCount: number;
  missingLanguageCount: number;
}

export interface AdminTrendsStatusResponse {
  config: AdminTrendConfig;
  recentRuns: AdminTrendRunItem[];
  recentTopics: AdminTrendTopicItem[];
  stats: {
    totalRuns: number;
    totalPublished: number;
    lastRunAt: string | null;
    lastRunStatus: string | null;
  };
  pipelineHealth: AdminTrendPipelineHealth;
}

export interface AdminSettings {
  hasResendApiKey: boolean;
  resendApiKeyMasked: string;
  resendFromEmail: string;
  siteName: string;
  stats: {
    usersCount: number;
    postsCount: number;
    commentsCount: number;
  };
  updatedAt: string;
}

export interface AdminPostItem {
  id: string;
  content: string;
  contentPreview: string;
  imageUrl: string;
  likesCount: number;
  commentsCount: number;
  createdAt: string;
  author: {
    id: string;
    nickname: string;
    email: string;
  };
}

export interface AdminFeedbackTicketItem extends FeedbackTicketSummary {
  content: string;
  post: {
    id: string;
    content: string;
    contentPreview: string;
    commentsCount: number;
    createdAt: string;
  };
  author: {
    id: string;
    nickname: string;
    email: string;
  };
}

export interface AdminSiteAnnouncementItem {
  id: string;
  title: string;
  content: string;
  tone: SiteAnnouncementTone;
  startsAt: string | null;
  endsAt: string | null;
  isPublished: boolean;
  status: SiteAnnouncementStatus;
  dismissalsCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface AdminSiteAnnouncementCounts {
  all: number;
  active: number;
  scheduled: number;
  expired: number;
  draft: number;
}

export interface AdminSiteAnnouncementPayload {
  title?: string;
  content: string;
  tone?: SiteAnnouncementTone;
  startsAt?: string | null;
  endsAt?: string | null;
  isPublished?: boolean;
  resetDismissals?: boolean;
}

export const adminMe = () =>
  requestJson<{
    authenticated: boolean;
    mustChangeDefaultPassword?: boolean;
  }>('/api/admin/me');

export const adminApi = {
  adminMe,

  adminLogin: (password: string) =>
    requestJson<{ ok: true; mustChangeDefaultPassword: boolean }>(
      '/api/admin/login',
      {
        method: 'POST',
        body: JSON.stringify({ password }),
      },
    ),

  adminLogout: () =>
    requestJson<{ ok: true }>('/api/admin/logout', { method: 'POST' }),

  adminChangePassword: (currentPassword: string, newPassword: string) =>
    requestJson<{ ok: true }>('/api/admin/password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    }),

  adminGetSettings: () => requestJson<AdminSettings>('/api/admin/settings'),

  adminSaveSettings: (payload: {
    resendApiKey?: string;
    resendFromEmail?: string;
    siteName?: string;
  }) =>
    requestJson<{
      ok: true;
      hasResendApiKey: boolean;
      resendApiKeyMasked: string;
      resendFromEmail: string;
      siteName: string;
    }>('/api/admin/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  adminListPosts: (params?: {
    q?: string;
    limit?: number;
    offset?: number;
  }) => {
    const sp = new URLSearchParams();
    if (params?.q?.trim()) sp.set('q', params.q.trim());
    if (params?.limit !== undefined) sp.set('limit', String(params.limit));
    if (params?.offset !== undefined) sp.set('offset', String(params.offset));
    const qs = sp.toString();
    return requestJson<{
      posts: AdminPostItem[];
      total: number;
      hasMore: boolean;
    }>(`/api/admin/posts${qs ? `?${qs}` : ''}`);
  },

  adminDeletePost: (id: string) =>
    requestJson<{ ok: true }>(`/api/admin/posts/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  adminListFeedbackTickets: (status?: FeedbackTicketStatus | 'all') => {
    const qs =
      status && status !== 'all' ? `?status=${encodeURIComponent(status)}` : '';
    return requestJson<{ tickets: AdminFeedbackTicketItem[] }>(
      `/api/admin/feedback-tickets${qs}`,
    );
  },

  adminReplyFeedbackTicket: (
    ticketId: string,
    payload: { status: FeedbackTicketStatus; content: string },
  ) =>
    requestJson<{
      ok: true;
      ticket: FeedbackTicketSummary;
      comment: CommentItem & { postId: string };
    }>(`/api/admin/feedback-tickets/${encodeURIComponent(ticketId)}/reply`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  adminGetTrendsStatus: () =>
    requestJson<AdminTrendsStatusResponse>('/api/admin/trends/status'),

  adminUpdateTrendsConfig: (payload: {
    enabled?: boolean;
    geo?: TrendGeo;
    maxPostsPerRun?: number;
    filterMode?: TrendFilterMode;
    dedupWindowHours?: number;
  }) =>
    requestJson<{ ok: true; config: AdminTrendConfig }>(
      '/api/admin/trends/config',
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      },
    ),

  adminTriggerTrendsSync: (payload?: {
    geo?: TrendGeo;
    maxPostsPerRun?: number;
    filterMode?: TrendFilterMode;
    publishTemplates?: boolean;
  }) =>
    requestJson<{
      ok: true;
      run: AdminTrendRunItem;
      publishedPostIds: string[];
    }>('/api/admin/trends/sync', {
      method: 'POST',
      body: JSON.stringify(payload ?? {}),
      timeoutMs: UPLOAD_REQUEST_TIMEOUT_MS,
    }),

  adminListReports: (params?: {
    status?: 'all' | ReportStatus;
    targetType?: 'all' | ReportTargetType;
    limit?: number;
    offset?: number;
  }) => {
    const sp = new URLSearchParams();
    if (params?.status && params.status !== 'all') {
      sp.set('status', params.status);
    }
    if (params?.targetType && params.targetType !== 'all') {
      sp.set('targetType', params.targetType);
    }
    if (params?.limit !== undefined) sp.set('limit', String(params.limit));
    if (params?.offset !== undefined) sp.set('offset', String(params.offset));
    const qs = sp.toString();
    return requestJson<{
      reports: AdminReportItem[];
      total: number;
      counts: { pending: number; resolved: number; dismissed: number };
    }>(`/api/admin/reports${qs ? `?${qs}` : ''}`);
  },

  adminHandleReport: (
    reportId: string,
    payload: {
      status?: ReportStatus;
      resolutionNote?: string;
      deleteTarget?: boolean;
    },
  ) =>
    requestJson<{
      ok: true;
      deletedTarget: boolean;
      report: {
        id: string;
        targetType: ReportTargetType;
        targetId: string;
        status: ReportStatus;
        statusLabel: string;
        resolutionNote: string;
        handledAt: string | null;
        updatedAt: string;
      };
    }>(`/api/admin/reports/${encodeURIComponent(reportId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  adminListAnnouncements: (status?: 'all' | SiteAnnouncementStatus) => {
    const qs =
      status && status !== 'all' ? `?status=${encodeURIComponent(status)}` : '';
    return requestJson<{
      announcements: AdminSiteAnnouncementItem[];
      counts: AdminSiteAnnouncementCounts;
    }>(`/api/admin/announcements${qs}`);
  },

  adminCreateAnnouncement: (payload: AdminSiteAnnouncementPayload) =>
    requestJson<{
      ok: true;
      announcement: AdminSiteAnnouncementItem;
    }>('/api/admin/announcements', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  adminUpdateAnnouncement: (
    id: string,
    payload: AdminSiteAnnouncementPayload,
  ) =>
    requestJson<{
      ok: true;
      announcement: AdminSiteAnnouncementItem;
    }>(`/api/admin/announcements/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  adminDeleteAnnouncement: (id: string) =>
    requestJson<{ ok: true }>(
      `/api/admin/announcements/${encodeURIComponent(id)}`,
      {
        method: 'DELETE',
      },
    ),
};
