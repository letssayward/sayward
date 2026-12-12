/* SAYWARD v7.0.25 - network-only PWA, push notification and click routing.
   DO NOT cache the application shell, Supabase data or MP3 files. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('push', event => {
  let msg = {};
  try { msg = event.data ? event.data.json() : {}; } catch (_) { msg = {body: event.data?.text() || ''}; }
  const target = new URL(msg.url || './', self.registration.scope);
  if (target.origin !== self.location.origin || !target.pathname.startsWith(new URL(self.registration.scope).pathname)) return;
  event.waitUntil(self.registration.showNotification(msg.title || 'SAYWARD 영어 학습', {
    body: msg.body || '오늘의 영어 훈련을 시작하세요.',
    icon: './icon-192.png', badge: './icon-192.png', tag: msg.tag || 'sayward-study',
    renotify: true, data: {url: target.href},
  }));
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  const url = event.notification.data?.url || new URL('./', self.registration.scope).href;
  event.waitUntil((async () => {
    const clients = await self.clients.matchAll({type:'window',includeUncontrolled:true});
    for (const client of clients) {
      try { if (new URL(client.url).origin === new URL(url).origin) { await client.navigate(url); await client.focus(); return; } } catch(_){}
    }
    await self.clients.openWindow(url);
  })());
});
