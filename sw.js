// 종이게임 PWA Service Worker — 앱 설치 + 폰 알림바(Web Push & 로컬 알림) + 배지 + Network-First 자동 최신화
const APP_BUILD = 'v2.10';
const CACHE_NAME = `paper-game-cache-${APP_BUILD}`;
const PRECACHE = [
  './',
  './index.html',
  './manifest.webmanifest?v=2.10',
  './icon-192.png?v=2.10',
  './icon-512.png?v=2.10',
  './badge-96.png?v=2.10'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE).catch(() => {}))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.includes('/api/')) return;

  // Network-First: 온라인이면 항상 최신 파일을 받고, 오프라인일 때 캐시 사용
  event.respondWith(
    fetch(req, { cache: 'no-cache' })
      .then((res) => {
        if (res && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req).then((hit) => hit || caches.match('./index.html')))
  );
});

const getWindows = () => self.clients.matchAll({ type: 'window', includeUncontrolled: true });

async function showOsNotification({ title, body, url, tag }) {
  if (self.navigator && self.navigator.setAppBadge) {
    self.navigator.setAppBadge(1).catch(() => {});
  }
  await self.registration.showNotification(title || '종이게임', {
    body: body || '새로운 소식이 도착했어요!',
    icon: './icon-192.png?v=2.10',
    badge: './badge-96.png?v=2.10',
    tag: tag || 'paper-game',
    renotify: true,
    vibrate: [80, 50, 80],
    data: { url: url || './' },
    actions: [
      { action: 'open', title: '열어보기' },
      { action: 'close', title: '닫기' }
    ]
  });
}

// ── 웹 푸시 수신 (오징어땅콩·소리재 방식) ──
self.addEventListener('push', (event) => {
  event.waitUntil((async () => {
    let data = {};
    try { data = event.data ? event.data.json() : {}; } catch {
      data = { title: '종이게임', body: event.data ? event.data.text() : '새로운 알림이 왔어요!' };
    }
    const visible = (await getWindows()).filter((c) => c.visibilityState === 'visible');
    if (visible.length) {
      visible.forEach((c) => c.postMessage({ pg: 'push', ...data }));
      return;
    }
    await showOsNotification(data);
  })());
});

// ── 앱에서 요청한 폰 알림바 표시 (안드로이드 Chrome 지원) ──
self.addEventListener('message', (event) => {
  const d = event.data;
  if (!d) return;
  if (d.pg === 'notify') {
    event.waitUntil(showOsNotification(d));
  } else if (d.pg === 'clearBadge') {
    if (self.navigator && self.navigator.clearAppBadge) {
      self.navigator.clearAppBadge().catch(() => {});
    }
  }
});

// ── 알림바 클릭 시 해당 방/게임으로 바로 이동 ──
self.addEventListener('notificationclick', (event) => {
  const targetUrl = (event.notification.data && event.notification.data.url) || './';
  event.notification.close();
  if (self.navigator && self.navigator.clearAppBadge) {
    self.navigator.clearAppBadge().catch(() => {});
  }
  if (event.action === 'close') return;

  event.waitUntil((async () => {
    const wins = await getWindows();
    if (wins.length) {
      const win = wins[0];
      await win.focus().catch(() => {});
      win.postMessage({ pg: 'open', url: targetUrl });
    } else {
      await self.clients.openWindow(targetUrl);
    }
  })());
});
