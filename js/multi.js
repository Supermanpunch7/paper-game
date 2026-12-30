// 종이게임 멀티플레이 방 클라이언트 (초간단 초대 + 실시간 위치 동기화 + 손그림 이모티콘 전용)
// Vercel /api/room 연동 + 정적 호스팅(GitHub Pages) BroadcastChannel 자동 폴백

const KEY_PID = 'paper_game_pid_v1';
const KEY_NAME = 'paper_game_nick_v1';
const KEY_COLOR = 'paper_game_color_v1';

const PEER_COLORS = ['#ff7a45', '#4f95d9', '#6fae2c', '#a855f7', '#ec4899', '#eab308', '#14b8a6'];

function getOrCreatePid() {
  let id = '';
  try { id = sessionStorage.getItem(KEY_PID) || ''; } catch {}
  if (!id) {
    id = 'p' + Date.now().toString(36).slice(-5) + Math.random().toString(36).slice(2, 6);
    try { sessionStorage.setItem(KEY_PID, id); } catch {}
  }
  return id;
}

export function getPlayerName() {
  try {
    const saved = localStorage.getItem(KEY_NAME);
    if (saved) return saved;
  } catch {}
  return `연필${Math.floor(10 + Math.random() * 89)}`;
}

export function setPlayerName(name) {
  const clean = String(name || '').trim().slice(0, 12);
  if (!clean) return;
  try { localStorage.setItem(KEY_NAME, clean); } catch {}
}

export function getPlayerColor() {
  try {
    const saved = localStorage.getItem(KEY_COLOR);
    if (saved) return saved;
  } catch {}
  const col = PEER_COLORS[Math.floor(Math.random() * PEER_COLORS.length)];
  try { localStorage.setItem(KEY_COLOR, col); } catch {}
  return col;
}

export class RoomClient {
  constructor({ onPeers, onStatus, onPeerEmote } = {}) {
    this.pid = getOrCreatePid();
    this.name = getPlayerName();
    this.color = getPlayerColor();
    this.onPeers = onPeers || (() => {});
    this.onStatus = onStatus || (() => {});
    this.onPeerEmote = onPeerEmote || (() => {});

    this.code = '';
    this.map = null;
    this.online = false;
    this.persistent = false;
    this.timer = 0;
    this.syncing = false;

    this.pendingEmote = '';
    this.myEmote = '';
    this.myEmoteAt = 0;

    this.peers = [];
    this.seenEmoteAt = new Map();
    this.lastPos = { x: 54, y: 590, cleared: false };
    this.bc = null;
    this.bcPeers = new Map();
  }

  setProfile(name) {
    const clean = String(name || '').trim().slice(0, 12);
    if (!clean) return;
    this.name = clean;
    setPlayerName(clean);
  }

  updateMyState(x, y, cleared) {
    this.lastPos = { x: Math.round(x), y: Math.round(y), cleared: Boolean(cleared) };
  }

  getMyEmote() {
    if (this.myEmote && Date.now() - this.myEmoteAt < 3800) return this.myEmote;
    return '';
  }

  sendEmote(emoteId) {
    if (!emoteId) return;
    this.myEmote = emoteId;
    this.myEmoteAt = Date.now();
    this.pendingEmote = emoteId;

    if (this.bc) {
      this.bc.postMessage({
        type: 'emote',
        code: this.code,
        pid: this.pid,
        name: this.name,
        emote: emoteId,
        at: this.myEmoteAt
      });
    }
    if (this.code && this.online) {
      this._syncNow();
    }
  }

  async createRoom(map) {
    this.leave();
    this.map = map;
    let code = String(Math.floor(1000 + Math.random() * 9000));
    try {
      const res = await fetch('./api/room?action=create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mapId: map.id || '', map })
      });
      if (res.ok && (res.headers.get('content-type') || '').includes('json')) {
        const data = await res.json();
        if (data.code) code = data.code;
        this.online = true;
        this.persistent = Boolean(data.persistent);
      } else {
        this.online = false;
      }
    } catch {
      this.online = false;
    }
    this._startRoom(code, map);
    return { code: this.code, online: this.online, persistent: this.persistent };
  }

  async fetchRoomInfo(code) {
    const clean = String(code || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!clean) return null;
    try {
      const res = await fetch(`./api/room?code=${encodeURIComponent(clean)}`);
      this.online = (res.headers.get('content-type') || '').includes('json');
      if (!res.ok || !this.online) return null;
      return await res.json();
    } catch {
      this.online = false;
      return null;
    }
  }

  async joinRoom(code, map) {
    this.leave();
    const clean = String(code || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!clean) return;
    this.map = map;
    await this.fetchRoomInfo(clean);
    this._startRoom(clean, map);
  }

  _startRoom(code, map) {
    this.code = code;
    this.map = map;
    this.peers = [];
    this.bcPeers.clear();
    this.seenEmoteAt.clear();

    if (typeof BroadcastChannel !== 'undefined') {
      this.bc = new BroadcastChannel(`paper_game_room_${code}`);
      this.bc.onmessage = (ev) => {
        const d = ev.data;
        if (!d || d.code !== this.code) return;
        if (d.type === 'pos' && d.peer && d.peer.pid !== this.pid) {
          this.bcPeers.set(d.peer.pid, { ...d.peer, at: Date.now() });
          if (!this.online) this._emitLocalPeers();
        } else if (d.type === 'emote' && d.pid !== this.pid) {
          const cur = this.bcPeers.get(d.pid);
          if (cur) {
            cur.emote = d.emote;
            cur.emoteAt = d.at || Date.now();
          }
          if (!this.online) {
            this.onPeerEmote(d.name || '친구', d.emote);
            this._emitLocalPeers();
          }
        }
      };
    }

    this.onStatus({ active: true, code: this.code, count: 1, online: this.online, peers: [] });
    this._syncNow();
    this.timer = setInterval(() => this._syncNow(), 420);
  }

  _emitLocalPeers() {
    const now = Date.now();
    const others = [];
    for (const [pid, p] of this.bcPeers.entries()) {
      if (now - p.at > 8000) {
        this.bcPeers.delete(pid);
      } else {
        const emote = p.emote && p.emoteAt && now - p.emoteAt < 3800 ? p.emote : '';
        others.push({ ...p, emote });
      }
    }
    this.peers = others;
    this.onPeers(others);
    this.onStatus({ active: true, code: this.code, count: others.length + 1, online: this.online, peers: others });
  }

  async _syncNow() {
    if (!this.code) return;

    if (this.bc) {
      this.bc.postMessage({
        type: 'pos',
        code: this.code,
        peer: {
          pid: this.pid,
          name: this.name,
          color: this.color,
          x: this.lastPos.x,
          y: this.lastPos.y,
          cleared: this.lastPos.cleared,
          emote: this.getMyEmote(),
          emoteAt: this.myEmoteAt
        }
      });
    }

    if (!this.online) {
      this._emitLocalPeers();
      return;
    }

    if (this.syncing) return;
    this.syncing = true;
    const code = this.code;
    const emoteToSend = this.pendingEmote;
    this.pendingEmote = '';
    try {
      const res = await fetch('./api/room?action=sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: this.code,
          pid: this.pid,
          name: this.name,
          color: this.color,
          x: this.lastPos.x,
          y: this.lastPos.y,
          cleared: this.lastPos.cleared,
          emote: emoteToSend,
          mapId: this.map ? this.map.id : '',
          map: this.map || undefined
        })
      });
      if (!res.ok) return;
      const data = await res.json();
      if (this.code !== code) return; // 기다리는 사이 방에서 나감
      this.persistent = Boolean(data.persistent);
      const allPeers = Array.isArray(data.peers) ? data.peers : [];
      const others = allPeers.filter((p) => p.pid !== this.pid);
      for (const p of others) {
        if (p.emote && p.emoteAt && p.emoteAt !== this.seenEmoteAt.get(p.pid)) {
          this.seenEmoteAt.set(p.pid, p.emoteAt);
          this.onPeerEmote(p.name, p.emote);
        }
      }
      this.peers = others;
      this.onPeers(others);
      this.onStatus({ active: true, code: this.code, count: others.length + 1, online: true, peers: others });
    } catch {
      if (this.code === code) this._emitLocalPeers();
    } finally {
      this.syncing = false;
    }
  }

  leave() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = 0;
    }
    if (this.code && this.online) {
      fetch('./api/room?action=leave', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: this.code, pid: this.pid })
      }).catch(() => {});
    }
    if (this.bc) {
      try { this.bc.close(); } catch {}
      this.bc = null;
    }
    this.code = '';
    this.online = false;
    this.peers = [];
    this.bcPeers.clear();
    this.seenEmoteAt.clear();
    this.onPeers([]);
    this.onStatus({ active: false, code: '', count: 1, online: false, peers: [] });
  }
}
