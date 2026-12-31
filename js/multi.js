// 종이게임 실시간 멀티플레이 방 클라이언트 (v2.17)
// - 4자리 숫자 방 코드만으로 서로 다른 폰(SKT/KT/LGU+/Wi-Fi) 즉시 실시간 연결!
// - 방장 최대 인원 제한 설정 (2~7명) + 정원 초과 자동 차단
// - 모든 접속 친구 실시간 위치 보간·이모티콘·밀기·특기 파동 동기화
// - 3중 전송 계층:
//   1) MQTT 3.1.1 over WSS 3-브로커 풀메시 (GitHub Pages 정적 호스팅에서도 100% 실시간 동작)
//   2) Vercel /api/room (Vercel 배포·로컬 서버 환경 병행 지원)
//   3) BroadcastChannel (같은 기기 탭 간 오프라인 폴백)

import { encodeMapToParam, decodeMapFromParam, sanitizeMap } from './store.js?v=2.17';

const KEY_PID = 'paper_game_pid_v1';
const KEY_NAME = 'paper_game_nick_v1';
const KEY_COLOR = 'paper_game_color_v1';

const PEER_COLORS = ['#ff7a45', '#4f95d9', '#6fae2c', '#a855f7', '#ec4899', '#eab308', '#14b8a6'];

const MQTT_BROKERS = [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt',
  'wss://mqtt.eclipseprojects.io:443/mqtt'
];
const MQTT_NS = 'pgame_sp7/v3';
const MAX_MESH = MQTT_BROKERS.length;
const PEER_TTL_MS = 12000;
const RETAIN_MAX_AGE_MS = 30 * 60 * 1000; // 30분 이상 지난 유령 방 정보 무시

export const MIN_ROOM_PLAYERS = 2;
export const MAX_ROOM_PLAYERS = 7;

export function clampMaxPlayers(v) {
  const n = Math.round(Number(v) || MAX_ROOM_PLAYERS);
  return Math.max(MIN_ROOM_PLAYERS, Math.min(MAX_ROOM_PLAYERS, n));
}

const EMPTY_BYTES = new Uint8Array(0);
const PINGREQ_PKT = new Uint8Array([0xc0, 0x00]);
const DISCONNECT_PKT = new Uint8Array([0xe0, 0x00]);
const enc = new TextEncoder();
const dec = new TextDecoder();

function encodeRemLen(n) {
  const out = [];
  do {
    let d = n % 128;
    n = Math.floor(n / 128);
    if (n > 0) d |= 0x80;
    out.push(d);
  } while (n > 0);
  return out;
}

function encodeStr(s) {
  const b = enc.encode(s);
  const out = new Uint8Array(2 + b.length);
  out[0] = (b.length >> 8) & 0xff;
  out[1] = b.length & 0xff;
  out.set(b, 2);
  return out;
}

function concatBytes(...arrays) {
  let total = 0;
  for (let i = 0; i < arrays.length; i++) total += arrays[i].length;
  const out = new Uint8Array(total);
  let off = 0;
  for (let i = 0; i < arrays.length; i++) {
    out.set(arrays[i], off);
    off += arrays[i].length;
  }
  return out;
}

function buildPacket(headerByte, body) {
  const rem = new Uint8Array(encodeRemLen(body.length));
  return concatBytes(new Uint8Array([headerByte]), rem, body);
}

function buildConnect(clientId) {
  const vh = new Uint8Array([0x00, 0x04, 0x4d, 0x51, 0x54, 0x54, 0x04, 0x02, 0x00, 0x1e]);
  return buildPacket(0x10, concatBytes(vh, encodeStr(clientId)));
}

function buildSubscribe(packetId, topic) {
  const pid = new Uint8Array([(packetId >> 8) & 0xff, packetId & 0xff]);
  return buildPacket(0x82, concatBytes(pid, encodeStr(topic), new Uint8Array([0x00])));
}

function buildPublish(topic, text, retain = false) {
  const header = retain ? 0x31 : 0x30;
  const payload = text ? enc.encode(text) : EMPTY_BYTES;
  return buildPacket(header, concatBytes(encodeStr(topic), payload));
}

class MiniMqtt {
  constructor(url) {
    this.url = url;
    this.ws = null;
    this.rx = EMPTY_BYTES;
    this.packetId = 1;
    this.pingTimer = null;
    this.closed = false;
    this.ready = false;
    this.lastRxAt = 0;
    this.onPacket = () => {};
    this.onClose = () => {};
  }

  isOpen() {
    return !this.closed && this.ready && !!this.ws && this.ws.readyState === WebSocket.OPEN;
  }

  connect(timeoutMs = 3800) {
    return new Promise((resolve, reject) => {
      let settled = false;
      const done = (ok, err) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (ok) {
          this.ready = true;
          resolve(this);
        } else {
          this.close();
          reject(err || new Error('timeout'));
        }
      };
      const timer = setTimeout(() => done(false, new Error('timeout')), timeoutMs);

      try {
        this.ws = new WebSocket(this.url, 'mqtt');
      } catch (e) {
        done(false, e);
        return;
      }
      this.ws.binaryType = 'arraybuffer';

      this.ws.onopen = () => {
        if (this.closed || !this.ws) return;
        this.lastRxAt = Date.now();
        const cid = 'pg_' + Math.random().toString(36).slice(2, 10) + '_' + (Date.now() % 100000);
        try {
          this.ws.send(buildConnect(cid));
        } catch (e) {
          done(false, e);
        }
      };

      this.ws.onmessage = (ev) => {
        if (this.closed) return;
        this.lastRxAt = Date.now();
        const chunk = new Uint8Array(ev.data);
        this.rx = this.rx.length === 0 ? chunk : concatBytes(this.rx, chunk);
        this._drain((type, topic, payload) => {
          if (type === 2) {
            if (payload === 0) {
              this.pingTimer = setInterval(() => {
                if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
                if (Date.now() - this.lastRxAt > 24000) {
                  const cb = this.onClose;
                  this.close();
                  cb();
                  return;
                }
                try { this.ws.send(PINGREQ_PKT); } catch {}
              }, 11000);
              done(true);
            } else {
              done(false, new Error('connack_' + payload));
            }
          } else if (type === 3) {
            this.onPacket(topic, payload);
          }
        });
      };

      this.ws.onerror = () => done(false, new Error('ws_error'));
      this.ws.onclose = () => {
        this.ready = false;
        clearInterval(this.pingTimer);
        this.pingTimer = null;
        if (!settled) done(false, new Error('ws_closed'));
        else if (!this.closed) {
          this.closed = true;
          this.onClose();
        }
      };
    });
  }

  _drain(cb) {
    while (this.rx.length >= 2) {
      const header = this.rx[0];
      const type = header >> 4;
      let mult = 1;
      let remLen = 0;
      let pos = 1;
      let complete = false;
      while (pos < this.rx.length) {
        const byte = this.rx[pos++];
        remLen += (byte & 0x7f) * mult;
        if ((byte & 0x80) === 0) {
          complete = true;
          break;
        }
        mult *= 128;
        if (mult > 128 * 128 * 128) {
          this.rx = EMPTY_BYTES;
          return;
        }
      }
      const end = pos + remLen;
      if (!complete || this.rx.length < end) return;
      const body = this.rx.subarray(pos, end);
      this.rx = this.rx.length === end ? EMPTY_BYTES : this.rx.slice(end);

      if (type === 2 && body.length >= 2) {
        cb(2, '', body[1]);
      } else if (type === 3 && body.length >= 2) {
        const qos = (header >> 1) & 3;
        const tLen = (body[0] << 8) | body[1];
        if (2 + tLen > body.length) continue;
        const topic = dec.decode(body.subarray(2, 2 + tLen));
        const pStart = 2 + tLen + (qos > 0 ? 2 : 0);
        if (pStart > body.length) continue;
        const payload = dec.decode(body.subarray(pStart));
        cb(3, topic, payload);
      }
    }
  }

  subscribe(topic) {
    if (!this.isOpen()) return;
    const pid = (this.packetId = (this.packetId % 65000) + 1);
    try { this.ws.send(buildSubscribe(pid, topic)); } catch {}
  }

  publish(topic, text, retain = false) {
    if (!this.isOpen()) return;
    if (this.ws.bufferedAmount > 64 * 1024) return;
    try { this.ws.send(buildPublish(topic, text, retain)); } catch {}
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    this.ready = false;
    clearInterval(this.pingTimer);
    this.pingTimer = null;
    if (this.ws) {
      try {
        if (this.ws.readyState === WebSocket.OPEN) this.ws.send(DISCONNECT_PKT);
      } catch {}
      try { this.ws.close(); } catch {}
      this.ws = null;
    }
  }
}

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

function normalizeCode(raw) {
  return String(raw || '').trim().toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 6);
}

function packMapMeta(map, hostPid, maxPlayers, count = 1) {
  if (!map) return null;
  const meta = {
    t: 'map',
    mapId: map.id || '',
    title: map.title || '종이게임',
    hostPid,
    maxPlayers: clampMaxPlayers(maxPlayers),
    count: Math.max(1, Number(count) || 1),
    at: Date.now()
  };
  if (!map.seed) {
    meta.d = encodeMapToParam(map);
  }
  return meta;
}

export class RoomClient {
  constructor({ onPeers, onStatus, onPeerEmote, onRoomMap, onFull, onPushed, onPeerSkill, onBossState, getMyState } = {}) {
    this.pid = getOrCreatePid();
    this.name = getPlayerName();
    this.color = getPlayerColor();
    this.onPeers = onPeers || (() => {});
    this.onStatus = onStatus || (() => {});
    this.onPeerEmote = onPeerEmote || (() => {});
    this.onRoomMap = onRoomMap || (() => {});
    this.onFull = onFull || (() => {});
    this.onPushed = onPushed || (() => {});
    this.onPeerSkill = onPeerSkill || (() => {});
    this.onBossState = onBossState || (() => {});
    this.getMyState = getMyState || null;

    this.code = '';
    this.map = null;
    this.isHost = false;
    this.maxPlayers = MAX_ROOM_PLAYERS;
    this.hasSyncedMap = false;

    this.apiAvailable = null;
    this.mqttOnline = false;
    this.online = false;
    this.connecting = false;
    this.persistent = false;

    this.timer = 0;
    this.reconnectTimer = 0;
    this.msgSeq = 1;
    this.seenMids = new Map();

    this.pendingEmote = '';
    this.myEmote = '';
    this.myEmoteAt = 0;

    this.peers = [];
    this.peerMap = new Map();
    this.seenEmoteAt = new Map();
    this.lastPos = { x: 54, y: 590, cleared: false };
    this.lastSentPosKey = '';
    this.lastSentAt = 0;

    this.bossState = null;
    this.pendingBossState = null;

    this.bc = null;
    this.mqttConns = [];
    this._probeStash = null;
  }

  _roomTopic(code) {
    return `${MQTT_NS}/r/${code}`;
  }

  _mapTopic(code) {
    return `${MQTT_NS}/m/${code}`;
  }

  _bossTopic(code) {
    return `${MQTT_NS}/b/${code}`;
  }

  // 레이드 보스 HP·격파 권위자 판정: 방장이 최우선, 방장이 없으면 모든 피어가 동일한 최소 PID로 자동 합의
  isBossAuthority() {
    if (!this.code) return true;
    if (this.isHost) return true;
    for (const p of this.peerMap.values()) {
      if (p.isHost) return false;
    }
    for (const pid of this.peerMap.keys()) {
      if (pid < this.pid) return false;
    }
    return true;
  }

  _initBossForMap(map, initialHp = null) {
    const winRule = (map && map.winRule) || 'boss';
    const maxHp = map && map.boss && winRule !== 'survive' && winRule !== 'kill'
      ? Math.max(1, Number(map.boss.hp) || 1)
      : 1;
    if (!map || maxHp <= 1) {
      this.bossState = null;
      return;
    }
    const startHp = initialHp !== null && Number.isFinite(Number(initialHp))
      ? Math.max(0, Math.min(maxHp, Math.round(Number(initialHp) * 10) / 10))
      : maxHp;
    this.bossState = {
      mapId: map.id || '',
      gen: 1,
      seq: 0,
      maxHp,
      hp: startHp,
      dead: startHp <= 0,
      killerName: '',
      at: Date.now()
    };
    if (this.pendingBossState && this.pendingBossState.mapId === this.bossState.mapId) {
      const buf = this.pendingBossState;
      this.pendingBossState = null;
      this._applyIncomingBossState(buf);
    }
  }

  syncBossMap(map) {
    this.map = map;
    this._initBossForMap(map);
    if (this.bossState) {
      this.onBossState({ ...this.bossState, reset: false });
      if (this.code && this.isBossAuthority()) {
        this._broadcastBossState({ reset: false });
      }
    }
  }

  _broadcastBossState({ hitBy = '', x = null, y = null, reset = false, byName = '' } = {}) {
    if (!this.code || !this.bossState) return;
    const payload = {
      t: 'boss_state',
      mid: this._nextMid(),
      code: this.code,
      pid: this.pid,
      mapId: this.bossState.mapId,
      gen: this.bossState.gen,
      seq: this.bossState.seq,
      maxHp: this.bossState.maxHp,
      hp: this.bossState.hp,
      dead: this.bossState.dead,
      killerName: this.bossState.killerName || '',
      hitBy: hitBy || '',
      byName: byName || '',
      x: x !== null && x !== undefined ? Math.round(Number(x)) : null,
      y: y !== null && y !== undefined ? Math.round(Number(y)) : null,
      reset: Boolean(reset),
      at: Date.now()
    };
    if (this.bc) {
      try { this.bc.postMessage(payload); } catch {}
    }
    this._mqttPublish(this._roomTopic(this.code), payload, false);
    this._mqttPublish(this._bossTopic(this.code), payload, true);
    if (this.apiAvailable === true) {
      this._tryApi('./api/room?action=event', {
        method: 'POST',
        body: JSON.stringify({ code: this.code, event: payload })
      }, 1200).catch(() => {});
    }
  }

  _applyAuthoritativeBossDamage({ dmg, x, y, byName }) {
    if (!this.bossState || this.bossState.dead) return;
    const d = Math.max(0.1, Math.min(25, Number(dmg) || 0));
    const nextHp = Math.max(0, Math.round((this.bossState.hp - d) * 10) / 10);
    this.bossState.hp = nextHp;
    this.bossState.seq = (this.bossState.seq || 0) + 1;
    this.bossState.at = Date.now();
    if (nextHp <= 0) {
      this.bossState.hp = 0;
      this.bossState.dead = true;
      this.bossState.killerName = String(byName || this.name || '친구').slice(0, 12);
    }
    this._broadcastBossState({ hitBy: byName || this.name, x, y, reset: false });
    this.onBossState({ ...this.bossState, hitBy: byName || this.name, x, y, reset: false });
  }

  _applyIncomingBossState(msg) {
    if (!msg || typeof msg !== 'object') return;
    const mapId = String(msg.mapId || '');
    const curMapId = this.map ? (this.map.id || '') : '';
    if (mapId && curMapId && mapId !== curMapId) {
      // 아직 맵이 동기화되기 전 도착한 보스 상태는 버퍼링
      this.pendingBossState = msg;
      return;
    }
    const maxHp = Math.max(1, Number(msg.maxHp) || (this.bossState ? this.bossState.maxHp : 1));
    const gen = Math.max(1, Number(msg.gen) || 1);
    const seq = Math.max(0, Number(msg.seq) || 0);
    const hp = Math.max(0, Math.min(maxHp, Math.round((Number(msg.hp) || 0) * 10) / 10));
    const dead = Boolean(msg.dead || hp <= 0);

    const cur = this.bossState;
    const isNewGen = Boolean(cur && gen > (cur.gen || 1));
    const accept = !cur
      || isNewGen
      || (gen === (cur.gen || 1) && (
        seq > (cur.seq || 0)
        || (dead && !cur.dead)
        || hp < (cur.hp ?? maxHp)
      ));
    if (!accept) return;

    this.bossState = {
      mapId: mapId || curMapId,
      gen,
      seq,
      maxHp,
      hp: dead ? 0 : hp,
      dead,
      killerName: String(msg.killerName || (cur ? cur.killerName : '') || '').slice(0, 12),
      at: Date.now()
    };
    this.onBossState({
      ...this.bossState,
      hitBy: String(msg.hitBy || '').slice(0, 12),
      byName: String(msg.byName || '').slice(0, 12),
      x: msg.x !== null && msg.x !== undefined ? Number(msg.x) : null,
      y: msg.y !== null && msg.y !== undefined ? Number(msg.y) : null,
      reset: Boolean(isNewGen || msg.reset)
    });
  }

  reportBossDamage({ dmg, x, y, maxHp, curHp } = {}) {
    if (!this.code) return false;
    const safeDmg = Math.max(0.5, Math.min(25, Math.round((Number(dmg) || 0) * 10) / 10));
    if (!this.bossState && Number(maxHp) > 0) {
      this.bossState = {
        mapId: this.map ? (this.map.id || '') : '',
        gen: 1,
        seq: 0,
        maxHp: Math.max(1, Number(maxHp)),
        hp: Math.max(0, Number(curHp !== undefined ? curHp : maxHp)),
        dead: false,
        killerName: '',
        at: Date.now()
      };
    }
    if (!this.bossState) return false;
    if (this.bossState.dead) return true;
    if (this.isBossAuthority()) {
      this._applyAuthoritativeBossDamage({ dmg: safeDmg, x, y, byName: this.name });
      return true;
    }
    const payload = {
      t: 'boss_dmg',
      mid: this._nextMid(),
      code: this.code,
      pid: this.pid,
      name: this.name,
      mapId: this.bossState.mapId,
      gen: this.bossState.gen,
      dmg: safeDmg,
      x: Math.round(Number(x) || 0),
      y: Math.round(Number(y) || 0)
    };
    if (this.bc) {
      try { this.bc.postMessage(payload); } catch {}
    }
    this._mqttPublish(this._roomTopic(this.code), payload, false);
    if (this.apiAvailable === true) {
      this._tryApi('./api/room?action=event', {
        method: 'POST',
        body: JSON.stringify({ code: this.code, event: payload })
      }, 1200).catch(() => {});
    }
    return true;
  }

  resetRaidBoss() {
    if (!this.code || !this.bossState) return;
    const nextGen = (this.bossState.gen || 1) + 1;
    this.bossState = {
      ...this.bossState,
      gen: nextGen,
      seq: 0,
      hp: this.bossState.maxHp,
      dead: false,
      killerName: '',
      at: Date.now()
    };
    this._broadcastBossState({ reset: true, byName: this.name });
    this.onBossState({ ...this.bossState, reset: true, byName: this.name });
  }

  _nextMid() {
    this.msgSeq = (this.msgSeq + 1) % 1000000;
    return `${this.pid}_${this.msgSeq}`;
  }

  _isDupMid(mid) {
    if (!mid) return false;
    const now = Date.now();
    if (this.seenMids.has(mid)) return true;
    this.seenMids.set(mid, now);
    if (this.seenMids.size > 300) {
      for (const [k, ts] of this.seenMids.entries()) {
        if (now - ts > 15000) this.seenMids.delete(k);
        if (this.seenMids.size <= 180) break;
      }
    }
    return false;
  }

  setProfile(name) {
    const clean = String(name || '').trim().slice(0, 12);
    if (!clean) return;
    this.name = clean;
    setPlayerName(clean);
    if (this.code) this._broadcastPos(true);
  }

  // 방장이 방 최대 인원(2~7명)을 실시간 조정
  setMaxPlayers(n) {
    const next = clampMaxPlayers(n);
    if (!this.isHost && this.code) return this.maxPlayers;
    this.maxPlayers = next;
    if (this.code) {
      this._publishMapAnnouncement(true);
      const meta = {
        t: 'meta',
        mid: this._nextMid(),
        code: this.code,
        hostPid: this.pid,
        maxPlayers: this.maxPlayers
      };
      if (this.bc) {
        try { this.bc.postMessage(meta); } catch {}
      }
      this._mqttPublish(this._roomTopic(this.code), meta, false);
      if (this.apiAvailable === true) this._apiSyncNow();
      this._emitStatus();
    }
    return this.maxPlayers;
  }

  updateMyState(x, y, cleared) {
    this.lastPos = { x: Math.round(x), y: Math.round(y), cleared: Boolean(cleared) };
  }

  getMyEmote() {
    if (this.myEmote && Date.now() - this.myEmoteAt < 3800) return this.myEmote;
    return '';
  }

  sendPush({ targetPid, vx, vy, kind = 'bump' } = {}) {
    if (!this.code || !targetPid) return;
    const payload = {
      t: 'push',
      mid: this._nextMid(),
      code: this.code,
      pid: this.pid,
      byName: this.name,
      targetPid,
      vx: Math.round(Number(vx) || 0),
      vy: Math.round(Number(vy) || 0),
      kind: kind === 'skill' ? 'skill' : 'bump'
    };
    if (this.bc) {
      try { this.bc.postMessage(payload); } catch {}
    }
    this._mqttPublish(this._roomTopic(this.code), payload, false);
    if (this.apiAvailable === true) {
      this._tryApi('./api/room?action=event', {
        method: 'POST',
        body: JSON.stringify({ code: this.code, event: payload })
      }, 1200).catch(() => {});
    }
  }

  sendSkill({ x, y } = {}) {
    if (!this.code) return;
    const payload = {
      t: 'skill',
      mid: this._nextMid(),
      code: this.code,
      pid: this.pid,
      name: this.name,
      color: this.color,
      x: Math.round(Number(x) || this.lastPos.x),
      y: Math.round(Number(y) || this.lastPos.y)
    };
    if (this.bc) {
      try { this.bc.postMessage(payload); } catch {}
    }
    this._mqttPublish(this._roomTopic(this.code), payload, false);
    if (this.apiAvailable === true) {
      this._tryApi('./api/room?action=event', {
        method: 'POST',
        body: JSON.stringify({ code: this.code, event: payload })
      }, 1200).catch(() => {});
    }
  }

  sendEmote(emoteId) {
    if (!emoteId) return;
    this.myEmote = emoteId;
    this.myEmoteAt = Date.now();
    this.pendingEmote = emoteId;

    const payload = {
      t: 'emote',
      mid: this._nextMid(),
      code: this.code,
      pid: this.pid,
      name: this.name,
      color: this.color,
      emote: emoteId,
      at: this.myEmoteAt
    };

    if (this.bc) {
      try { this.bc.postMessage(payload); } catch {}
    }
    if (this.code) {
      this._mqttPublish(this._roomTopic(this.code), payload, false);
    }
    if (this.code && this.apiAvailable === true) {
      this._apiSyncNow();
    }
  }

  async _tryApi(path, options, timeoutMs = 1500) {
    if (this.apiAvailable === false) return null;
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const t = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : 0;
    try {
      const res = await fetch(path, {
        ...options,
        signal: ctrl ? ctrl.signal : undefined,
        headers: { 'Content-Type': 'application/json', ...(options && options.headers) }
      });
      if (res.status === 409) {
        this.apiAvailable = true;
        const body = await res.json().catch(() => ({}));
        return { ...body, _status: 409 };
      }
      if (!res.ok || !(res.headers.get('content-type') || '').includes('json')) {
        if (res.status === 404 || res.status === 405) this.apiAvailable = false;
        return null;
      }
      this.apiAvailable = true;
      return await res.json();
    } catch {
      return null;
    } finally {
      clearTimeout(t);
    }
  }

  _mqttPublish(topic, obj, retain = false) {
    const text = obj === '' ? '' : JSON.stringify(obj);
    for (const c of this.mqttConns) {
      if (c.isOpen()) c.publish(topic, text, retain);
    }
  }

  _connectBrokerPool(code, onMsg) {
    const active = [];
    let closedPool = false;

    const attach = (conn) => {
      if (closedPool || active.length >= MAX_MESH) {
        conn.close();
        return false;
      }
      active.push(conn);
      conn.onPacket = (topic, payload) => {
        if (!closedPool) onMsg(topic, payload, conn);
      };
      conn.subscribe(this._roomTopic(code));
      conn.subscribe(this._mapTopic(code));
      conn.subscribe(this._bossTopic(code));
      return true;
    };

    const promises = MQTT_BROKERS.map((url) => {
      const conn = new MiniMqtt(url);
      return conn.connect(3800)
        .then(() => (attach(conn) ? conn : null))
        .catch(() => null);
    });

    return {
      active,
      firstReady: new Promise((resolve) => {
        let done = false;
        let left = promises.length;
        promises.forEach((p) => {
          p.then((c) => {
            left -= 1;
            if (!done && c) {
              done = true;
              resolve(c);
            } else if (!done && left === 0) {
              resolve(null);
            }
          });
        });
      }),
      allSettled: Promise.all(promises),
      abort: () => {
        closedPool = true;
        active.forEach((c) => c.close());
        active.length = 0;
      }
    };
  }

  _clearProbeStash() {
    if (this._probeStash) {
      this._probeStash.conns.forEach((c) => c.close());
      this._probeStash = null;
    }
  }

  // 4자리 숫자로 방 정보·현재 인원·최대 인원 탐색 (Vercel API + MQTT + 같은 기기 BroadcastChannel 동시 탐색!)
  async fetchRoomInfo(rawCode, { waitMs = 2200 } = {}) {
    const code = normalizeCode(rawCode);
    if (!code) return null;
    this._clearProbeStash();

    const apiPromise = this._tryApi(`./api/room?code=${encodeURIComponent(code)}`, {}, 1200);

    // 같은 기기 탭 간 BroadcastChannel 탐색도 병행
    const bcPromise = new Promise((resolve) => {
      if (typeof BroadcastChannel === 'undefined') return resolve(null);
      let done = false;
      const ch = new BroadcastChannel(`paper_game_room_${code}`);
      const seenPids = new Set();
      let found = null;
      const finish = (val) => {
        if (done) return;
        done = true;
        clearTimeout(t);
        try { ch.close(); } catch {}
        resolve(val);
      };
      ch.onmessage = (ev) => {
        const msg = ev.data;
        if (!msg || msg.pid === this.pid || msg.hostPid === this.pid) return;
        if (msg.t === 'pos' && msg.peer && msg.peer.pid) seenPids.add(msg.peer.pid);
        if (msg.t === 'map') {
          if (msg.hostPid) seenPids.add(msg.hostPid);
          found = {
            code,
            mapId: msg.mapId || '',
            d: msg.d || '',
            title: msg.title || '',
            maxPlayers: clampMaxPlayers(msg.maxPlayers),
            count: Math.max(Number(msg.count) || 1, seenPids.size),
            hasHost: true,
            via: 'local'
          };
          found.full = found.count >= found.maxPlayers;
          setTimeout(() => finish(found), 160);
        } else if (msg.t === 'full' && msg.targetPid === this.pid) {
          finish({
            code,
            full: true,
            maxPlayers: clampMaxPlayers(msg.maxPlayers),
            count: Number(msg.count) || clampMaxPlayers(msg.maxPlayers),
            hasHost: true,
            via: 'local'
          });
        }
      };
      try {
        ch.postMessage({ t: 'hello', mid: this._nextMid(), code, pid: this.pid, name: this.name, needMap: true });
      } catch {}
      const t = setTimeout(() => finish(found), 420);
    });

    const mqttPromise = new Promise((resolve) => {
      let resolved = false;
      let bestInfo = null;
      let settleTimer = 0;
      let hardTimer = 0;
      const livePids = new Set();
      const initialPeers = new Map();

      const buildResult = () => {
        if (!bestInfo) return null;
        const maxPlayers = clampMaxPlayers(bestInfo.maxPlayers);
        const count = Math.max(bestInfo.count || 0, livePids.size);
        return {
          ...bestInfo,
          maxPlayers,
          count,
          full: Boolean(bestInfo.full) || (livePids.size > 0 && count >= maxPlayers),
          initialPeers: Array.from(initialPeers.values())
        };
      };

      const finish = (explicit) => {
        if (resolved) return;
        resolved = true;
        clearTimeout(settleTimer);
        clearTimeout(hardTimer);
        if (pool.active.length) {
          this._probeStash = { code, conns: pool.active.slice(), initialPeers: Array.from(initialPeers.values()) };
        }
        resolve(explicit !== undefined ? explicit : buildResult());
      };

      const onMsg = (topic, payload) => {
        if (!payload) return;
        let msg;
        try { msg = JSON.parse(payload); } catch { return; }
        if (!msg || msg.pid === this.pid || msg.hostPid === this.pid) return;

        if (msg.t === 'full' && msg.targetPid === this.pid) {
          finish({
            code,
            full: true,
            maxPlayers: clampMaxPlayers(msg.maxPlayers),
            count: Number(msg.count) || clampMaxPlayers(msg.maxPlayers),
            hasHost: true,
            via: 'mqtt'
          });
          return;
        }

        if (topic === this._mapTopic(code) && msg.t === 'map') {
          if (msg.at && Date.now() - msg.at > RETAIN_MAX_AGE_MS) return;
          bestInfo = {
            code,
            mapId: msg.mapId || '',
            d: msg.d || '',
            title: msg.title || '',
            maxPlayers: clampMaxPlayers(msg.maxPlayers),
            count: Number(msg.count) || 0,
            hasHost: true,
            via: 'mqtt'
          };
          // 라이브 방장/피어 응답을 420ms 기다려 실제 접속 인원과 최신 맵을 정확히 수집
          if (!settleTimer) settleTimer = setTimeout(() => finish(), 420);
          return;
        }

        if (topic === this._roomTopic(code)) {
          if (msg.t === 'pos' && msg.peer && msg.peer.pid) {
            livePids.add(msg.peer.pid);
            initialPeers.set(msg.peer.pid, { ...msg.peer, at: Date.now() });
            if (!bestInfo && msg.mapId) {
              bestInfo = {
                code,
                mapId: msg.mapId,
                d: '',
                maxPlayers: clampMaxPlayers(msg.maxPlayers),
                count: livePids.size,
                hasHost: true,
                via: 'mqtt'
              };
            }
            if (bestInfo && !settleTimer) settleTimer = setTimeout(() => finish(), 420);
          } else if (msg.t === 'map') {
            if (msg.hostPid) livePids.add(msg.hostPid);
            bestInfo = {
              code,
              mapId: msg.mapId || '',
              d: msg.d || '',
              title: msg.title || '',
              maxPlayers: clampMaxPlayers(msg.maxPlayers),
              count: Math.max(Number(msg.count) || 1, livePids.size),
              hasHost: true,
              via: 'mqtt'
            };
            clearTimeout(settleTimer);
            settleTimer = setTimeout(() => finish(), 320);
          }
        }
      };

      const pool = this._connectBrokerPool(code, onMsg);
      pool.firstReady.then((conn) => {
        if (!conn) {
          finish(null);
          return;
        }
        const hello = JSON.stringify({
          t: 'hello',
          mid: this._nextMid(),
          code,
          pid: this.pid,
          name: this.name,
          needMap: true,
          probe: true
        });
        conn.publish(this._roomTopic(code), hello, false);
        pool.allSettled.then(() => {
          if (resolved) return;
          for (const c of pool.active) {
            if (c !== conn && c.isOpen()) c.publish(this._roomTopic(code), hello, false);
          }
        });
        hardTimer = setTimeout(() => finish(), waitMs);
      });
    });

    const [apiInfo, bcInfo, mqttInfo] = await Promise.all([apiPromise, bcPromise, mqttPromise]);

    if (mqttInfo && (mqttInfo.full || mqttInfo.mapId || mqttInfo.d)) return mqttInfo;
    if (bcInfo && (bcInfo.full || bcInfo.mapId || bcInfo.d)) return bcInfo;
    if (apiInfo && (apiInfo.map || apiInfo.mapId)) {
      const maxPlayers = clampMaxPlayers(apiInfo.maxPlayers);
      const count = Array.isArray(apiInfo.peers) ? apiInfo.peers.filter((p) => p.pid !== this.pid).length : 0;
      return {
        ...apiInfo,
        maxPlayers,
        count,
        full: count >= maxPlayers,
        hasHost: true,
        via: 'api'
      };
    }
    return mqttInfo || bcInfo || apiInfo || null;
  }

  async createRoom(map, { maxPlayers = MAX_ROOM_PLAYERS, preferredCode = '', initialBossHp = null } = {}) {
    this.leave();
    this.map = map;
    this.isHost = true;
    this.maxPlayers = clampMaxPlayers(maxPlayers);
    this.hasSyncedMap = true;

    let code = normalizeCode(preferredCode) || String(Math.floor(1000 + Math.random() * 9000));
    const apiRes = await this._tryApi('./api/room?action=create', {
      method: 'POST',
      body: JSON.stringify({ code, mapId: map.id || '', map, maxPlayers: this.maxPlayers })
    }, 1200);
    if (apiRes && apiRes.code) {
      code = apiRes.code;
      this.persistent = Boolean(apiRes.persistent);
    }

    this._startRoom(code, map, { isHost: true, maxPlayers: this.maxPlayers, initialBossHp });
    return { code: this.code, online: this.online, persistent: this.persistent, maxPlayers: this.maxPlayers };
  }

  async joinRoom(rawCode, map, { hasHostMap = true, maxPlayers = MAX_ROOM_PLAYERS } = {}) {
    const code = normalizeCode(rawCode);
    if (!code) return;
    const stash = this._probeStash && this._probeStash.code === code ? this._probeStash : null;
    this._probeStash = null;
    this.leave();
    this._probeStash = stash;

    this.map = map;
    this.isHost = false;
    this.maxPlayers = clampMaxPlayers(maxPlayers);
    this.hasSyncedMap = hasHostMap;
    this._startRoom(code, map, { isHost: false, maxPlayers: this.maxPlayers });
  }

  _startRoom(code, map, { isHost = false, maxPlayers = MAX_ROOM_PLAYERS, initialBossHp = null } = {}) {
    this.code = code;
    this.map = map;
    this.isHost = isHost;
    this.maxPlayers = clampMaxPlayers(maxPlayers);
    this.peers = [];
    this.peerMap.clear();
    this.seenEmoteAt.clear();
    this.seenMids.clear();
    this.lastSentPosKey = '';
    this.mqttOnline = false;
    this.connecting = true;
    this.online = this.apiAvailable === true;
    this._initBossForMap(map, isHost ? initialBossHp : null);

    if (typeof BroadcastChannel !== 'undefined') {
      this.bc = new BroadcastChannel(`paper_game_room_${code}`);
      this.bc.onmessage = (ev) => {
        this._handleIncoming(this._roomTopic(code), ev.data);
      };
      if (!isHost) {
        try {
          this.bc.postMessage({
            t: 'hello',
            mid: this._nextMid(),
            code,
            pid: this.pid,
            name: this.name,
            needMap: !this.hasSyncedMap
          });
        } catch {}
      }
    }

    if (this._probeStash && this._probeStash.code === code && this._probeStash.conns.length) {
      const reused = this._probeStash.conns.filter((c) => c.isOpen());
      const seedPeers = this._probeStash.initialPeers || [];
      this._probeStash = null;
      const now = Date.now();
      for (const sp of seedPeers) {
        if (sp && sp.pid && sp.pid !== this.pid) this.peerMap.set(sp.pid, { ...sp, at: now });
      }
      if (reused.length) {
        this._attachLiveMqtt(code, reused);
      } else {
        this._openLiveMqtt(code);
      }
    } else {
      this._clearProbeStash();
      this._openLiveMqtt(code);
    }

    this._pruneAndEmitPeers();
    this._broadcastPos(true);
    if (isHost && this.bossState) this._broadcastBossState({ reset: false });
    if (this.apiAvailable === true) this._apiSyncNow();

    this.timer = setInterval(() => {
      if (!this.code) return;
      this._broadcastPos(false);
      this._pruneAndEmitPeers();
      if (this.apiAvailable === true) this._apiSyncNow();
    }, 160);
  }

  _attachLiveMqtt(code, conns) {
    this.mqttConns = conns;
    this.mqttOnline = conns.some((c) => c.isOpen());
    this.online = this.mqttOnline || this.apiAvailable === true;
    this.connecting = false;

    for (const c of conns) {
      c.onPacket = (topic, payload) => {
        if (!payload) return;
        try { this._handleIncoming(topic, JSON.parse(payload)); } catch {}
      };
      c.onClose = () => this._onMqttDrop(code);
      c.subscribe(this._roomTopic(code));
      c.subscribe(this._mapTopic(code));
      c.subscribe(this._bossTopic(code));
    }

    this._onMqttReady(code);
  }

  _openLiveMqtt(code) {
    const myCode = code;
    const onMsg = (topic, payload) => {
      if (!payload || this.code !== myCode) return;
      try { this._handleIncoming(topic, JSON.parse(payload)); } catch {}
    };
    const pool = this._connectBrokerPool(myCode, onMsg);
    pool.firstReady.then((first) => {
      if (this.code !== myCode) {
        pool.abort();
        return;
      }
      this.connecting = false;
      if (!first) {
        this.mqttOnline = false;
        this.online = this.apiAvailable === true;
        this._emitStatus();
        this._scheduleReconnect(myCode);
        return;
      }
      this.mqttConns = pool.active;
      for (const c of pool.active) c.onClose = () => this._onMqttDrop(myCode);
      this.mqttOnline = true;
      this.online = true;
      this._onMqttReady(myCode);

      pool.allSettled.then(() => {
        if (this.code !== myCode) {
          pool.abort();
          return;
        }
        for (const c of pool.active) c.onClose = () => this._onMqttDrop(myCode);
        this.mqttConns = pool.active;
        if (this.isHost) {
          this._publishMapAnnouncement(true);
          if (this.bossState) this._broadcastBossState({ reset: false });
        } else {
          this._broadcastPos(true);
        }
      });
    });
  }

  _onMqttReady(code) {
    if (this.code !== code) return;
    if (this.isHost) {
      this._publishMapAnnouncement(true);
      if (this.bossState) this._broadcastBossState({ reset: false });
    } else {
      this._mqttPublish(this._roomTopic(code), {
        t: 'hello',
        mid: this._nextMid(),
        code,
        pid: this.pid,
        name: this.name,
        needMap: !this.hasSyncedMap
      }, false);
    }
    this._broadcastPos(true);
    this._emitStatus();
  }

  _onMqttDrop(code) {
    if (this.code !== code) return;
    this.mqttConns = this.mqttConns.filter((c) => c.isOpen());
    if (this.mqttConns.length === 0) {
      this.mqttOnline = false;
      this.online = this.apiAvailable === true;
      this._emitStatus();
      this._scheduleReconnect(code);
    }
  }

  _scheduleReconnect(code) {
    clearTimeout(this.reconnectTimer);
    this.reconnectTimer = setTimeout(() => {
      if (this.code === code && this.mqttConns.length === 0) {
        this._openLiveMqtt(code);
      }
    }, 2000);
  }

  _publishMapAnnouncement(retain = false) {
    if (!this.code || !this.map) return;
    const count = 1 + this.peerMap.size;
    const meta = packMapMeta(this.map, this.pid, this.maxPlayers, count);
    if (!meta) return;
    meta.mid = this._nextMid();
    if (this.bc) {
      try { this.bc.postMessage(meta); } catch {}
    }
    if (retain) {
      this._mqttPublish(this._mapTopic(this.code), meta, true);
    }
    this._mqttPublish(this._roomTopic(this.code), meta, false);
  }

  _handleIncoming(topic, msg) {
    if (!msg || typeof msg !== 'object') return;
    if (msg.pid === this.pid || msg.hostPid === this.pid) return;
    if (msg.mid && this._isDupMid(msg.mid)) return;

    const now = Date.now();

    if (msg.t === 'full' && msg.targetPid === this.pid) {
      const code = this.code;
      const maxPlayers = clampMaxPlayers(msg.maxPlayers || this.maxPlayers);
      const count = Number(msg.count) || maxPlayers;
      this.leave();
      this.onFull({ code, maxPlayers, count });
      return;
    }

    if (msg.t === 'meta' && msg.maxPlayers) {
      this.maxPlayers = clampMaxPlayers(msg.maxPlayers);
      this._emitStatus();
      return;
    }

    if (msg.t === 'hello') {
      const curCount = 1 + this.peerMap.size;
      const alreadyIn = msg.pid && this.peerMap.has(msg.pid);
      if (this.isHost && !alreadyIn && curCount >= this.maxPlayers) {
        const fullMsg = {
          t: 'full',
          mid: this._nextMid(),
          code: this.code,
          targetPid: msg.pid,
          maxPlayers: this.maxPlayers,
          count: curCount
        };
        if (this.bc) {
          try { this.bc.postMessage(fullMsg); } catch {}
        }
        this._mqttPublish(this._roomTopic(this.code), fullMsg, false);
        return;
      }
      // 방에 자리가 있으면 내 위치와 맵·보스 상태를 즉시 회신해 모두 서로 보이게!
      this._broadcastPos(true);
      if (this.map && (this.isHost || msg.needMap)) {
        this._publishMapAnnouncement(this.isHost);
      }
      if (this.isBossAuthority() && this.bossState) {
        this._broadcastBossState({ reset: false });
      }
      return;
    }

    if (msg.t === 'map') {
      if (topic === this._mapTopic(this.code) && msg.at && now - msg.at > RETAIN_MAX_AGE_MS) return;
      if (msg.maxPlayers) this.maxPlayers = clampMaxPlayers(msg.maxPlayers);
      if (!this.isHost && !this.hasSyncedMap) {
        this.hasSyncedMap = true;
        this.onRoomMap({
          mapId: msg.mapId || '',
          d: msg.d || '',
          maxPlayers: this.maxPlayers,
          map: msg.d ? decodeMapFromParam(msg.d) : null
        });
      }
      this._emitStatus();
      return;
    }

    if (msg.t === 'leave' && msg.pid) {
      this.peerMap.delete(msg.pid);
      this._pruneAndEmitPeers();
      if (this.isHost) this._publishMapAnnouncement(true);
      return;
    }

    if (msg.t === 'pos' && msg.peer && msg.peer.pid && msg.peer.pid !== this.pid) {
      const p = msg.peer;
      const isNew = !this.peerMap.has(p.pid);
      // 방장이 정원 초과 신규 입장자를 감지하면 즉시 차단 통지
      if (this.isHost && isNew && 1 + this.peerMap.size >= this.maxPlayers) {
        const fullMsg = {
          t: 'full',
          mid: this._nextMid(),
          code: this.code,
          targetPid: p.pid,
          maxPlayers: this.maxPlayers,
          count: 1 + this.peerMap.size
        };
        if (this.bc) {
          try { this.bc.postMessage(fullMsg); } catch {}
        }
        this._mqttPublish(this._roomTopic(this.code), fullMsg, false);
        return;
      }

      if (msg.maxPlayers && !this.isHost) {
        this.maxPlayers = clampMaxPlayers(msg.maxPlayers);
      }

      const prev = this.peerMap.get(p.pid);
      const next = {
        pid: p.pid,
        name: String(p.name || '친구').slice(0, 12),
        color: p.color || '#ff7a45',
        isHost: Boolean(p.isHost),
        x: Number(p.x) || 54,
        y: Number(p.y) || 590,
        cleared: Boolean(p.cleared),
        emote: p.emote || (prev && prev.emoteAt && now - prev.emoteAt < 3800 ? prev.emote : ''),
        emoteAt: p.emote ? (p.emoteAt || now) : (prev ? prev.emoteAt : 0),
        at: now
      };
      this.peerMap.set(p.pid, next);
      if (next.emote && next.emoteAt && next.emoteAt !== this.seenEmoteAt.get(p.pid)) {
        this.seenEmoteAt.set(p.pid, next.emoteAt);
        this.onPeerEmote(next.name, next.emote);
      }
      this._pruneAndEmitPeers();
      if (isNew) {
        // 새 친구를 처음 발견하면 내 위치·보스 상태도 즉시 되돌려줘서 쌍방 바로 동기화!
        this._broadcastPos(true);
        if (this.isHost) this._publishMapAnnouncement(true);
        if (this.isBossAuthority() && this.bossState) this._broadcastBossState({ reset: false });
      }
      return;
    }

    if (msg.t === 'boss_dmg') {
      if (!this.isBossAuthority() || !this.bossState || this.bossState.dead) return;
      if (msg.mapId && this.bossState.mapId && msg.mapId !== this.bossState.mapId) return;
      if ((Number(msg.gen) || 1) !== (this.bossState.gen || 1)) return;
      this._applyAuthoritativeBossDamage({
        dmg: Number(msg.dmg) || 0,
        x: msg.x !== undefined ? Number(msg.x) : null,
        y: msg.y !== undefined ? Number(msg.y) : null,
        byName: String(msg.name || '친구').slice(0, 12)
      });
      return;
    }

    if (msg.t === 'boss_state') {
      if (topic === this._bossTopic(this.code) && msg.at && now - msg.at > RETAIN_MAX_AGE_MS) return;
      this._applyIncomingBossState(msg);
      return;
    }

    if (msg.t === 'push' && msg.targetPid === this.pid) {
      this.onPushed({
        vx: Number(msg.vx) || 0,
        vy: Number(msg.vy) || 0,
        byName: String(msg.byName || '친구').slice(0, 12),
        kind: msg.kind === 'skill' ? 'skill' : 'bump'
      });
      return;
    }

    if (msg.t === 'skill') {
      this.onPeerSkill({
        pid: msg.pid,
        name: String(msg.name || '친구').slice(0, 12),
        color: msg.color || '#ff4d8d',
        x: Number(msg.x),
        y: Number(msg.y)
      });
      return;
    }

    if (msg.t === 'emote' && msg.pid && msg.pid !== this.pid && msg.emote) {
      const cur = this.peerMap.get(msg.pid) || {
        pid: msg.pid,
        name: msg.name || '친구',
        color: msg.color || '#ff7a45',
        isHost: false,
        x: 54,
        y: 590,
        cleared: false
      };
      cur.emote = msg.emote;
      cur.emoteAt = msg.at || now;
      cur.at = now;
      this.peerMap.set(msg.pid, cur);
      if (cur.emoteAt !== this.seenEmoteAt.get(msg.pid)) {
        this.seenEmoteAt.set(msg.pid, cur.emoteAt);
        this.onPeerEmote(cur.name || '친구', msg.emote);
      }
      this._pruneAndEmitPeers();
    }
  }

  _broadcastPos(force = false) {
    if (!this.code) return;
    if (this.getMyState) {
      const live = this.getMyState();
      if (live) this.updateMyState(live.x, live.y, live.cleared);
    }
    const now = Date.now();
    const key = `${this.lastPos.x},${this.lastPos.y},${this.lastPos.cleared ? 1 : 0},${this.getMyEmote()}`;
    if (!force && key === this.lastSentPosKey && now - this.lastSentAt < 1200) return;
    this.lastSentPosKey = key;
    this.lastSentAt = now;

    const payload = {
      t: 'pos',
      mid: this._nextMid(),
      code: this.code,
      mapId: this.map ? this.map.id : '',
      maxPlayers: this.isHost ? this.maxPlayers : undefined,
      peer: {
        pid: this.pid,
        name: this.name,
        color: this.color,
        isHost: this.isHost,
        x: this.lastPos.x,
        y: this.lastPos.y,
        cleared: this.lastPos.cleared,
        emote: this.getMyEmote(),
        emoteAt: this.myEmoteAt
      }
    };

    if (this.bc) {
      try { this.bc.postMessage(payload); } catch {}
    }
    this._mqttPublish(this._roomTopic(this.code), payload, false);
  }

  _pruneAndEmitPeers() {
    const now = Date.now();
    const others = [];
    for (const [pid, p] of this.peerMap.entries()) {
      if (now - p.at > PEER_TTL_MS) {
        this.peerMap.delete(pid);
      } else {
        const emote = p.emote && p.emoteAt && now - p.emoteAt < 3800 ? p.emote : '';
        others.push({ ...p, emote });
      }
    }
    this.peers = others;
    this.onPeers(others);
    this._emitStatus();
  }

  _emitStatus() {
    this.onStatus({
      active: Boolean(this.code),
      code: this.code,
      count: this.peers.length + 1,
      maxPlayers: this.maxPlayers,
      isHost: this.isHost,
      isBossAuth: this.isBossAuthority(),
      online: this.online,
      connecting: this.connecting,
      via: this.mqttOnline ? 'mqtt' : this.apiAvailable === true ? 'api' : 'local',
      peers: this.peers
    });
  }

  async _apiSyncNow() {
    if (!this.code || this.apiAvailable !== true) return;
    const emoteToSend = this.pendingEmote;
    this.pendingEmote = '';
    const data = await this._tryApi('./api/room?action=sync', {
      method: 'POST',
      body: JSON.stringify({
        code: this.code,
        pid: this.pid,
        name: this.name,
        color: this.color,
        isHost: this.isHost,
        x: this.lastPos.x,
        y: this.lastPos.y,
        cleared: this.lastPos.cleared,
        emote: emoteToSend,
        maxPlayers: this.isHost ? this.maxPlayers : undefined,
        mapId: this.map ? this.map.id : '',
        map: this.map || undefined
      })
    }, 1500);
    if (!data) return;
    if (data._status === 409 || data.error === 'room_full') {
      const code = this.code;
      const maxPlayers = clampMaxPlayers(data.maxPlayers || this.maxPlayers);
      this.leave();
      this.onFull({ code, maxPlayers, count: data.count || maxPlayers });
      return;
    }
    this.persistent = Boolean(data.persistent);
    if (data.maxPlayers && !this.isHost) this.maxPlayers = clampMaxPlayers(data.maxPlayers);
    const allPeers = Array.isArray(data.peers) ? data.peers : [];
    const now = Date.now();
    for (const p of allPeers) {
      if (!p.pid || p.pid === this.pid) continue;
      this.peerMap.set(p.pid, { ...p, at: now });
      if (p.emote && p.emoteAt && p.emoteAt !== this.seenEmoteAt.get(p.pid)) {
        this.seenEmoteAt.set(p.pid, p.emoteAt);
        this.onPeerEmote(p.name, p.emote);
      }
    }
    if (Array.isArray(data.events)) {
      for (const ev of data.events) {
        this._handleIncoming(this._roomTopic(this.code), ev);
      }
    }
    if (data.boss) {
      this._applyIncomingBossState(data.boss);
    }
    this._pruneAndEmitPeers();
  }

  leave() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = 0;
    }
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = 0;
    }
    if (this.code) {
      const bye = { t: 'leave', mid: this._nextMid(), code: this.code, pid: this.pid };
      if (this.bc) {
        try { this.bc.postMessage(bye); } catch {}
      }
      this._mqttPublish(this._roomTopic(this.code), bye, false);
      if (this.isHost && this.peers.length === 0) {
        this._mqttPublish(this._mapTopic(this.code), '', true);
        this._mqttPublish(this._bossTopic(this.code), '', true);
      }
      if (this.apiAvailable === true) {
        fetch('./api/room?action=leave', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code: this.code, pid: this.pid })
        }).catch(() => {});
      }
    }
    for (const c of this.mqttConns) c.close();
    this.mqttConns = [];
    this._clearProbeStash();

    if (this.bc) {
      try { this.bc.close(); } catch {}
      this.bc = null;
    }
    this.code = '';
    this.isHost = false;
    this.maxPlayers = MAX_ROOM_PLAYERS;
    this.hasSyncedMap = false;
    this.mqttOnline = false;
    this.online = false;
    this.connecting = false;
    this.peers = [];
    this.peerMap.clear();
    this.seenEmoteAt.clear();
    this.bossState = null;
    this.pendingBossState = null;
    this.onPeers([]);
    this._emitStatus();
  }
}

export function resolveRoomMap(info, knownMaps = []) {
  if (!info) return null;
  if (info.map && typeof info.map === 'object') return sanitizeMap(info.map);
  if (info.d) {
    const decoded = decodeMapFromParam(info.d);
    if (decoded) return decoded;
  }
  if (info.mapId) {
    const found = knownMaps.find((m) => m.id === info.mapId);
    if (found) return JSON.parse(JSON.stringify(found));
  }
  return null;
}
