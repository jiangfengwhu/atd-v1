import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  getLoginAlertEmailStatusMeta,
  LoginHistoryAlertEmailBadge,
} from '@/components/AccountSecurityDialog';
import { NewDeviceSecurityBanner } from '@/components/NewDeviceSecurityBanner';
import { NotificationListItem } from '@/components/NotificationsView';
import type {
  NotificationItem,
  UnacknowledgedNewDeviceAlert,
} from '@/lib/apiTypes';

function makeAlert(
  overrides: Partial<UnacknowledgedNewDeviceAlert> = {},
): UnacknowledgedNewDeviceAlert {
  return {
    id: 'hist-alert-1',
    sessionId: 'sess-new-1',
    deviceLabel: 'Safari · iOS',
    clientType: 'mobile',
    authMethod: 'email_otp',
    status: 'active',
    isCurrent: false,
    alertEmailStatus: 'skipped_unconfigured',
    createdAt: '2027-01-02T03:04:05.000Z',
    ...overrides,
  };
}

function makeSecurityNotification(
  overrides: Partial<NotificationItem> = {},
): NotificationItem {
  return {
    id: 'notif-sec-1',
    type: 'security_new_device_login',
    isRead: false,
    contentPreview:
      '新设备「Safari · iOS」通过邮箱验证码登录（2027/01/02 11:04:05 (UTC+8)），如非本人请立即前往账号与安全中心核查下线。',
    createdAt: '2027-01-02T03:04:05.000Z',
    actor: {
      id: 'user-1',
      nickname: '测试用户',
      avatarSeed: 'seed-1',
      avatarUrl: '',
    },
    post: null,
    commentId: null,
    ...overrides,
  };
}

describe('New-device security alerts UI components', () => {
  it('renders NewDeviceSecurityBanner with desensitized summary, actions, and multi-alert count', () => {
    const emptyHtml = renderToStaticMarkup(
      React.createElement(NewDeviceSecurityBanner, {
        alerts: [],
        onInspect: () => {},
        onAcknowledge: () => {},
      }),
    );
    assert.equal(emptyHtml, '');

    const singleHtml = renderToStaticMarkup(
      React.createElement(NewDeviceSecurityBanner, {
        alerts: [makeAlert()],
        onInspect: () => {},
        onAcknowledge: () => {},
      }),
    );
    assert.match(singleHtml, /data-testid="new-device-security-banner"/);
    assert.match(singleHtml, /role="alert"/);
    assert.match(singleHtml, /新设备登录提醒/);
    assert.match(singleHtml, /Safari · iOS/);
    assert.match(singleHtml, /邮箱验证码/);
    assert.match(singleHtml, /前往核查/);
    assert.match(singleHtml, /确认是本人/);
    assert.doesNotMatch(singleHtml, /data-testid="new-device-banner-count"/);

    const multiHtml = renderToStaticMarkup(
      React.createElement(NewDeviceSecurityBanner, {
        alerts: [
          makeAlert({ id: 'a1', deviceLabel: 'Firefox · Linux' }),
          makeAlert({ id: 'a2', deviceLabel: 'Safari · iOS' }),
        ],
        acknowledging: true,
        onInspect: () => {},
        onAcknowledge: () => {},
      }),
    );
    assert.match(multiHtml, /共 2 次待确认/);
    assert.match(multiHtml, /Firefox · Linux/);
    assert.match(multiHtml, /disabled=""/);
  });

  it('explicitly renders all login history alertEmailStatus states without swallowing errors', () => {
    assert.equal(getLoginAlertEmailStatusMeta('sent')?.label, '已发邮件提醒');
    assert.equal(
      getLoginAlertEmailStatusMeta('failed')?.label,
      '邮件提醒发送失败',
    );
    assert.equal(
      getLoginAlertEmailStatusMeta('skipped_unconfigured')?.label,
      '未配置邮件服务（仅站内提醒）',
    );
    assert.equal(
      getLoginAlertEmailStatusMeta('skipped_disabled')?.label,
      '已关闭邮件提醒',
    );
    assert.equal(
      getLoginAlertEmailStatusMeta('pending')?.label,
      '邮件提醒发送中',
    );
    assert.equal(getLoginAlertEmailStatusMeta('not_needed'), null);

    const cases: Array<{
      status: 'sent' | 'failed' | 'skipped_unconfigured' | 'skipped_disabled';
      expectedLabel: string;
    }> = [
      { status: 'sent', expectedLabel: '已发邮件提醒' },
      { status: 'failed', expectedLabel: '邮件提醒发送失败' },
      {
        status: 'skipped_unconfigured',
        expectedLabel: '未配置邮件服务（仅站内提醒）',
      },
      { status: 'skipped_disabled', expectedLabel: '已关闭邮件提醒' },
    ];

    for (const c of cases) {
      const html = renderToStaticMarkup(
        React.createElement(LoginHistoryAlertEmailBadge, {
          isNewDevice: true,
          status: c.status,
        }),
      );
      assert.match(html, /data-testid="login-history-alert-email-status"/);
      assert.ok(
        html.includes(`data-alert-email-status="${c.status}"`),
        `expected status attr ${c.status}`,
      );
      assert.ok(
        html.includes(c.expectedLabel),
        `expected label ${c.expectedLabel} in ${html}`,
      );
    }

    // Non-new-device entries should not show an email alert badge
    const nonNewDeviceHtml = renderToStaticMarkup(
      React.createElement(LoginHistoryAlertEmailBadge, {
        isNewDevice: false,
        status: 'failed',
      }),
    );
    assert.equal(nonNewDeviceHtml, '');
  });

  it('renders security_new_device_login notification card in NotificationsView without deleted-post warning', () => {
    const html = renderToStaticMarkup(
      React.createElement(NotificationListItem, {
        item: makeSecurityNotification(),
        itemKey: 'single:notif-sec-1',
        isOwnPoll: false,
        isFilteredView: false,
        isExpanded: false,
        clearingFiltered: false,
        isMutingThread: false,
        onOpenNotification: () => {},
        onToggleExpandGroup: () => {},
        onMarkSingleRead: async () => true,
        onOpenUserProfile: () => {},
        onMuteThread: () => {},
        onFetchGroupActorsPage: () => {},
        onApproveFiltered: () => {},
        onDismissFiltered: () => {},
        onFollowRequestDecision: () => {},
      }),
    );

    assert.match(html, /账号安全提醒/);
    assert.match(html, /检测到新设备登录/);
    assert.match(html, /data-testid="notification-security-new-device-card"/);
    assert.match(html, /Safari · iOS/);
    assert.match(html, /点击直达「账号与安全」核查活跃设备与近期登录历史/);
    assert.doesNotMatch(html, /data-deleted-post="true"/);
  });
});
