// Minimal Web Push Service Worker (no offline page caching)

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

function resolveSafeTargetUrl(rawUrl) {
  try {
    const resolved = new URL(
      typeof rawUrl === 'string' && rawUrl.trim() ? rawUrl : '/notifications',
      self.location.origin,
    );
    if (resolved.origin !== self.location.origin) {
      return `${self.location.origin}/notifications`;
    }
    return resolved.href;
  } catch {
    return `${self.location.origin}/notifications`;
  }
}

self.addEventListener('push', (event) => {
  let payload = {
    title: '新消息提醒',
    body: '点击查看最新动态',
    icon: '/og-default.png',
    tag: 'atd-notification',
    url: '/notifications',
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      if (parsed && typeof parsed === 'object') {
        payload = {
          title:
            typeof parsed.title === 'string' && parsed.title.trim()
              ? parsed.title
              : payload.title,
          body: typeof parsed.body === 'string' ? parsed.body : payload.body,
          icon:
            typeof parsed.icon === 'string' && parsed.icon.trim()
              ? parsed.icon
              : payload.icon,
          tag:
            typeof parsed.tag === 'string' && parsed.tag.trim()
              ? parsed.tag
              : payload.tag,
          url:
            typeof parsed.url === 'string' && parsed.url.trim()
              ? parsed.url
              : payload.url,
        };
      }
    } catch {
      const text = event.data.text();
      if (text) {
        payload.body = text;
      }
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: payload.icon,
      badge: '/og-default.png',
      tag: payload.tag,
      renotify: true,
      data: {
        url: resolveSafeTargetUrl(payload.url),
      },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = resolveSafeTargetUrl(event.notification?.data?.url);

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((windowClients) => {
        for (const client of windowClients) {
          if (client.url === targetUrl && 'focus' in client) {
            return client.focus();
          }
        }
        for (const client of windowClients) {
          if (
            client.url.startsWith(self.location.origin) &&
            'focus' in client
          ) {
            return client.focus().then((focused) => {
              if (focused && 'navigate' in focused) {
                return focused.navigate(targetUrl).catch(() => focused);
              }
              return focused;
            });
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
        return undefined;
      }),
  );
});
