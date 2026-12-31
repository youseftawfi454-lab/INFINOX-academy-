/* INFINOX Trading Academy — Background Web Push Service Worker (One-Way Alerts) */
const SAFE_PATH_REGEX = /^\/(?!\/)[a-zA-Z0-9/_-]{1,250}$/;
const DEFAULT_ICON = '/images/infinox-q-hero.webp';

self.addEventListener('push', (event) => {
  let data = {};
  if (event.data) {
    try {
      data = event.data.json();
    } catch {
      try {
        data = { body: event.data.text() };
      } catch {
        data = {};
      }
    }
  }

  const title =
    typeof data.title === 'string' && data.title.trim().length > 0
      ? data.title.trim().slice(0, 140)
      : 'أكاديمية INFINOX التعليمية';

  const body =
    typeof data.body === 'string' && data.body.trim().length > 0
      ? data.body.trim().slice(0, 320)
      : 'لديك إشعار جديد في بوابة الأكاديمية.';

  const rawPath = typeof data.actionPath === 'string' ? data.actionPath.trim() : '';
  const safePath = SAFE_PATH_REGEX.test(rawPath) ? rawPath : '/ar/clients/notifications';
  const tag =
    typeof data.tag === 'string' && data.tag.trim().length > 0
      ? data.tag.trim().slice(0, 80)
      : 'infinox-academy-notification';

  const options = {
    body,
    icon: DEFAULT_ICON,
    badge: DEFAULT_ICON,
    tag,
    renotify: true,
    dir: 'rtl',
    lang: 'ar',
    data: {
      actionPath: safePath,
    },
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const rawPath = event.notification.data && event.notification.data.actionPath;
  const safePath =
    typeof rawPath === 'string' && SAFE_PATH_REGEX.test(rawPath)
      ? rawPath
      : '/ar/clients/notifications';
  const targetUrl = new URL(safePath, self.location.origin).href;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if (client.url.startsWith(self.location.origin) && 'focus' in client) {
          client.navigate(targetUrl).catch(() => undefined);
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    }),
  );
});
