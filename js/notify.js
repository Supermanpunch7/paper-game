// 종이게임 알림·알림바·앱 설치 통합 매니저 (오징어땅콩·소리재 방식)

const KEY_NOTIFS = 'paper_game_notifs_v1';
const KEY_NOTIFY_ON = 'paper_game_notify_on_v1';

// 설치·테스트 같은 확인용 알림은 잠깐 보여주기만 하고 내역에는 쌓지 않음
const isSystem = (it) => /^종이게임 (설치 완료|알림바 테스트|알림 켜짐)/.test(it.title || '');

// 같은 내용은 가장 최근 것 하나만 남김
function tidy(list) {
  const seen = new Set();
  return list.filter((it) => {
    const key = `${it.title}|${it.body}`;
    if (isSystem(it) || seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, 20);
}

function readNotifs() {
  try {
    const raw = localStorage.getItem(KEY_NOTIFS);
    return raw ? tidy(JSON.parse(raw)) : [];
  } catch {
    return [];
  }
}

function saveNotifs(list) {
  try {
    localStorage.setItem(KEY_NOTIFS, JSON.stringify(list.slice(0, 20)));
  } catch {}
}

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

export class NotifyCenter {
  constructor({ pid, onBar, onUnread, onInstallReady, onOpenUrl } = {}) {
    this.pid = pid || '';
    this.onBar = onBar || (() => {});
    this.onUnread = onUnread || (() => {});
    this.onInstallReady = onInstallReady || (() => {});
    this.onOpenUrl = onOpenUrl || (() => {});

    this.swReg = null;
    this.deferredPrompt = null;
    this.enabled = localStorage.getItem(KEY_NOTIFY_ON) !== '0';
    this.items = readNotifs();
    this.unread = 0;

    this._init();
  }

  _init() {
    // PWA 원터치 설치 프롬프트 감지
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      this.deferredPrompt = e;
      this.onInstallReady(true);
    });
    window.addEventListener('appinstalled', () => {
      this.deferredPrompt = null;
      this.onInstallReady(false);
      this.pushLocal({
        title: '종이게임 설치 완료!',
        body: '이제 홈 화면에서 앱처럼 바로 실행할 수 있어요.',
        forceOs: false
      });
    });

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.ready.then((reg) => {
        this.swReg = reg;
        if (this.getPermission() === 'granted' && this.enabled) {
          this._subscribeWebPush().catch(() => {});
        }
      }).catch(() => {});

      navigator.serviceWorker.addEventListener('message', (ev) => {
        const d = ev.data;
        if (!d) return;
        if (d.pg === 'push') {
          this.pushLocal({ title: d.title || '종이게임', body: d.body || '새 알림이 도착했어요!', url: d.url });
        } else if (d.pg === 'open' && d.url) {
          this.onOpenUrl(d.url);
        }
      });
    }

    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && this.swReg && this.swReg.active) {
        this.swReg.active.postMessage({ pg: 'clearBadge' });
      }
    });
  }

  canInstall() {
    return Boolean(this.deferredPrompt);
  }

  isStandalone() {
    return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  }

  async promptInstall() {
    if (!this.deferredPrompt) return { outcome: 'unavailable' };
    this.deferredPrompt.prompt();
    const res = await this.deferredPrompt.userChoice;
    this.deferredPrompt = null;
    this.onInstallReady(false);
    return res;
  }

  getPermission() {
    if (typeof Notification === 'undefined') return 'unsupported';
    return Notification.permission;
  }

  isEnabled() {
    return this.enabled && this.getPermission() === 'granted';
  }

  async togglePermission() {
    if (typeof Notification === 'undefined') {
      return { ok: false, reason: '이 브라우저는 폰 알림바를 지원하지 않아요.' };
    }
    if (this.isEnabled()) {
      this.enabled = false;
      localStorage.setItem(KEY_NOTIFY_ON, '0');
      return { ok: true, enabled: false };
    }
    let perm = Notification.permission;
    if (perm !== 'granted') {
      perm = await Notification.requestPermission();
    }
    if (perm !== 'granted') {
      return { ok: false, reason: '브라우저 설정에서 알림 권한을 허용해 주세요.' };
    }
    this.enabled = true;
    localStorage.setItem(KEY_NOTIFY_ON, '1');
    await this._subscribeWebPush().catch(() => {});
    return { ok: true, enabled: true };
  }

  async _subscribeWebPush() {
    if (!this.swReg || !this.swReg.pushManager) return;
    try {
      const res = await fetch('./api/push');
      if (!res.ok || !(res.headers.get('content-type') || '').includes('json')) return;
      const { publicKey } = await res.json();
      if (!publicKey) return;
      let sub = await this.swReg.pushManager.getSubscription();
      if (!sub) {
        sub = await this.swReg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(publicKey)
        });
      }
      await fetch('./api/push?action=subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pid: this.pid, sub: sub.toJSON() })
      });
    } catch {}
  }

  markAllRead() {
    this.unread = 0;
    this.onUnread(0);
    if (navigator.clearAppBadge) navigator.clearAppBadge().catch(() => {});
  }

  getItems() {
    return this.items;
  }

  async pushLocal({ title = '종이게임', body = '', url = '', tag = 'paper-game', forceOs = false } = {}) {
    if (!body) return;
    const item = {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
      title,
      body,
      url,
      at: Date.now()
    };
    if (!isSystem(item)) {
      this.items = tidy([item, ...this.items]);
      saveNotifs(this.items);
      this.unread += 1;
      this.onUnread(this.unread);
    }

    // 1. 인앱 상단 알림바 표시
    this.onBar(item);

    // 2. 안드로이드/OS 상단 알림바 표시 (권한 허용 + 테스트이거나 백그라운드일 때)
    if (this.isEnabled() && (forceOs || document.hidden)) {
      try {
        const reg = this.swReg || (await navigator.serviceWorker?.ready);
        if (reg && reg.showNotification) {
          await reg.showNotification(title, {
            body,
            icon: './icon-192.png?v=2.13',
            badge: './badge-96.png?v=2.13',
            tag,
            renotify: true,
            vibrate: [80, 50, 80],
            data: { url: url || window.location.href }
          });
        } else if (reg && reg.active) {
          reg.active.postMessage({ pg: 'notify', title, body, url: url || window.location.href, tag });
        }
      } catch {}
    }
  }
}
