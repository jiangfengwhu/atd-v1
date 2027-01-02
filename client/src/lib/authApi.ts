import { requestJson } from '@/lib/apiClient';
import type {
  AccountClosedResponse,
  AccountSummary,
  ActiveSessionItem,
  AuthVerifySuccessResponse,
  LoginHistoryResponse,
  OtpSendResponse,
  RecoveryCodesRegenerateResponse,
  TotpDisableResponse,
  TotpEnableResponse,
  TotpSetupResponse,
  TwoFactorStatusResponse,
  UnacknowledgedNewDeviceAlertsResponse,
  UserProfile,
  VerifyCodeResponse,
} from '@/lib/apiTypes';

export const me = () =>
  requestJson<{ authenticated: boolean; user: UserProfile | null }>(
    '/api/auth/me',
  );

export const sendCode = (email: string) =>
  requestJson<{
    ok: true;
    expiresInSeconds: number;
    deliveryMode: 'resend' | 'dev_fallback';
    devCode?: string;
  }>('/api/auth/send-code', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });

export const verifyCode = (payload: {
  email: string;
  code: string;
  nickname?: string;
}) =>
  requestJson<VerifyCodeResponse>('/api/auth/verify-code', {
    method: 'POST',
    body: JSON.stringify(payload),
  });

export const verifyTwoFactor = (payload: {
  challengeToken: string;
  code?: string;
  recoveryCode?: string;
}) =>
  requestJson<AuthVerifySuccessResponse>('/api/auth/verify-2fa', {
    method: 'POST',
    body: JSON.stringify(payload),
  });

export const getTwoFactorStatus = () =>
  requestJson<TwoFactorStatusResponse>('/api/auth/2fa/status');

export const setupTotp = () =>
  requestJson<TotpSetupResponse>('/api/auth/2fa/totp/setup', {
    method: 'POST',
  });

export const enableTotp = (payload: { code: string }) =>
  requestJson<TotpEnableResponse>('/api/auth/2fa/totp/enable', {
    method: 'POST',
    body: JSON.stringify(payload),
  });

export const regenerateRecoveryCodes = (payload: { code: string }) =>
  requestJson<RecoveryCodesRegenerateResponse>(
    '/api/auth/2fa/recovery-codes/regenerate',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );

export const disableTotp = (payload: {
  code?: string;
  recoveryCode?: string;
}) =>
  requestJson<TotpDisableResponse>('/api/auth/2fa/totp/disable', {
    method: 'POST',
    body: JSON.stringify(payload),
  });

export const logout = (payload?: { userId?: string; all?: boolean }) =>
  requestJson<{
    ok: true;
    activeUser: UserProfile | null;
    accounts: AccountSummary[];
  }>('/api/auth/logout', {
    method: 'POST',
    ...(payload ? { body: JSON.stringify(payload) } : {}),
  });

export const listAccounts = () =>
  requestJson<{ activeUserId: string | null; accounts: AccountSummary[] }>(
    '/api/auth/accounts',
  );

export const switchAccount = (userId: string) =>
  requestJson<{ ok: true; user: UserProfile; accounts: AccountSummary[] }>(
    '/api/auth/switch',
    {
      method: 'POST',
      body: JSON.stringify({ userId }),
    },
  );

export const listSessions = () =>
  requestJson<{ sessions: ActiveSessionItem[] }>('/api/auth/sessions');

export const revokeSession = (sessionId: string) =>
  requestJson<{ ok: true; revokedSessionId: string }>(
    `/api/auth/sessions/${encodeURIComponent(sessionId)}`,
    { method: 'DELETE' },
  );

export const revokeOtherSessions = () =>
  requestJson<{ ok: true; revokedCount: number }>(
    '/api/auth/sessions/revoke-others',
    { method: 'POST' },
  );

export const listLoginHistory = () =>
  requestJson<LoginHistoryResponse>('/api/auth/login-history');

export const listNewDeviceAlerts = () =>
  requestJson<UnacknowledgedNewDeviceAlertsResponse>(
    '/api/auth/security/new-device-alerts',
  );

export const acknowledgeNewDeviceAlerts = (payload?: { id?: string }) =>
  requestJson<{
    ok: true;
    acknowledgedCount: number;
    acknowledgedAt: string;
  }>('/api/auth/security/new-device-alerts/acknowledge', {
    method: 'POST',
    body: JSON.stringify(payload ?? {}),
  });

export const updateSecurityPreferences = (payload: {
  loginAlertNewDeviceEmail: boolean;
}) =>
  requestJson<{ ok: true; loginAlertNewDeviceEmail: boolean }>(
    '/api/auth/security/preferences',
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    },
  );

export const sendChangeEmailCurrentCode = () =>
  requestJson<OtpSendResponse>('/api/auth/email/send-current-code', {
    method: 'POST',
  });

export const sendChangeEmailNewCode = (payload: {
  newEmail: string;
  currentCode: string;
}) =>
  requestJson<OtpSendResponse>('/api/auth/email/send-new-code', {
    method: 'POST',
    body: JSON.stringify(payload),
  });

export const confirmChangeEmail = (payload: {
  newEmail: string;
  currentCode: string;
  newCode: string;
  totpCode?: string;
  recoveryCode?: string;
}) =>
  requestJson<{
    ok: true;
    user: UserProfile;
    revokedOtherSessionsCount: number;
  }>('/api/auth/email/confirm', {
    method: 'POST',
    body: JSON.stringify(payload),
  });

export const deactivateAccount = () =>
  requestJson<AccountClosedResponse>('/api/auth/deactivate', {
    method: 'POST',
  });

export const sendDeleteAccountCode = () =>
  requestJson<OtpSendResponse>('/api/auth/delete/send-code', {
    method: 'POST',
  });

export const confirmDeleteAccount = (payload: {
  code: string;
  confirmAcknowledge: boolean;
  totpCode?: string;
  recoveryCode?: string;
}) =>
  requestJson<AccountClosedResponse>('/api/auth/delete/confirm', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
