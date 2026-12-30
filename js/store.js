// 맵 저장소 + 공유 링크 인코딩/디코딩 + Vercel API & Graceful Fallback

import { SEED_MAPS } from './maps-seed.js?v=1.2';

const KEY_USER_MAPS = 'paper_game_user_maps_v1';
const KEY_LOCAL_PLAYS = 'paper_game_local_plays_v1';
const KEY_MY_IDS = 'paper_game_my_ids_v1';
const KEY_AUTHOR = 'paper_game_author_v1';

const TYPES = ['spike', 'bomb', 'mover'];
const PATS = ['none', 'h', 'v', 'rot'];

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, val) {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch {}
}

export function getSavedAuthor() {
  return localStorage.getItem(KEY_AUTHOR) || '';
}

export function setSavedAuthor(name) {
  try {
    localStorage.setItem(KEY_AUTHOR, String(name || '').trim().slice(0, 14));
  } catch {}
}

export function getMyMapIds() {
  return new Set(readJson(KEY_MY_IDS, []));
}

function markMine(id) {
  const arr = readJson(KEY_MY_IDS, []);
  if (!arr.includes(id)) {
    arr.unshift(id);
    writeJson(KEY_MY_IDS, arr.slice(0, 100));
  }
}

// URL 안전 Base64 인코딩/디코딩 (UTF-8 한글 지원)
function toBase64Url(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(b64) {
  let s = b64.replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  const bin = atob(s);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

// 컴팩트 공유 포맷 인코딩 (?d=...)
export function encodeMapToParam(map) {
  const packed = [
    1,
    String(map.title || '종이 모험').slice(0, 22),
    String(map.author || '익명 연필').slice(0, 14),
    [Math.round(map.start.x), Math.round(map.start.y)],
    [Math.round(map.boss.x), Math.round(map.boss.y), Math.round(map.boss.r || 28)],
    (map.walls || []).slice(0, 120).map((w) => [
      Math.round(w.x), Math.round(w.y), Math.round(w.w), Math.round(w.h)
    ]),
    (map.obstacles || []).slice(0, 120).map((o) => [
      Math.max(0, TYPES.indexOf(o.type)),
      Math.round(o.x),
      Math.round(o.y),
      Math.max(0, PATS.indexOf(o.pattern || 'none')),
      Math.round(o.range || 0),
      Math.round((Number(o.speed) || 1.8) * 10),
      Math.round(o.dir || 0),
      Math.round(o.size || 17),
      Math.round((Number(o.phase) || 0) * 10)
    ])
  ];
  return toBase64Url(JSON.stringify(packed));
}

function shortHash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

export function decodeMapFromParam(param) {
  try {
    const arr = JSON.parse(fromBase64Url(param));
    if (!Array.isArray(arr) || arr[0] !== 1) return null;
    const [, title, author, st, bs, wallsRaw, obsRaw] = arr;
    const id = 's-' + shortHash(param);
    return sanitizeMap({
      id,
      title,
      author,
      diff: '공유맵',
      plays: 0,
      createdAt: Date.now(),
      start: { x: st[0], y: st[1] },
      boss: { x: bs[0], y: bs[1], r: bs[2] || 28 },
      walls: (wallsRaw || []).map((w, i) => ({
        id: 'w' + i, x: w[0], y: w[1], w: w[2], h: w[3]
      })),
      obstacles: (obsRaw || []).map((o, i) => ({
        id: 'o' + i,
        type: TYPES[o[0]] || 'spike',
        x: o[1],
        y: o[2],
        pattern: PATS[o[3]] || 'none',
        range: o[4] || 0,
        speed: (o[5] || 18) / 10,
        dir: o[6] || 0,
        size: o[7] || 17,
        phase: (o[8] || 0) / 10
      }))
    });
  } catch {
    return null;
  }
}

export function sanitizeMap(raw) {
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, Number(v) || 0));
  const walls = Array.isArray(raw.walls)
    ? raw.walls.slice(0, 120).map((w, i) => ({
      id: String(w.id || 'w' + i),
      x: clamp(w.x, 16, 396),
      y: clamp(w.y, 18, 568),
      w: clamp(w.w, 8, 388),
      h: clamp(w.h, 8, 558)
    }))
    : [];

  const obstacles = Array.isArray(raw.obstacles)
    ? raw.obstacles.slice(0, 120).map((o, i) => ({
      id: String(o.id || 'o' + i),
      type: TYPES.includes(o.type) ? o.type : 'spike',
      x: clamp(o.x, 20, 400),
      y: clamp(o.y, 22, 572),
      size: clamp(o.size || 17, 10, 46),
      pattern: PATS.includes(o.pattern) ? o.pattern : 'none',
      range: clamp(o.range || 0, 0, 220),
      speed: clamp(o.speed || 1.8, -6, 6) || 1.8,
      phase: Number(o.phase) || 0,
      dir: Math.abs(Math.round(Number(o.dir) || 0)) % 4
    }))
    : [];

  const st = raw.start || { x: 58, y: 514 };
  const bs = raw.boss || { x: 356, y: 86, r: 28 };

  return {
    id: String(raw.id || ''),
    title: String(raw.title || '내 종이 게임').trim().slice(0, 22) || '내 종이 게임',
    author: String(raw.author || '익명 연필').trim().slice(0, 14) || '익명 연필',
    diff: String(raw.diff || (raw.seed ? '기본' : '유저맵')),
    seed: Boolean(raw.seed),
    plays: Math.max(0, Math.round(Number(raw.plays) || 0)),
    createdAt: Number(raw.createdAt) || Date.now(),
    start: { x: clamp(st.x, 24, 396), y: clamp(st.y, 26, 568) },
    boss: { x: clamp(bs.x, 28, 392), y: clamp(bs.y, 30, 564), r: clamp(bs.r || 28, 16, 48) },
    walls,
    obstacles
  };
}

let serverAvailable = null; // null: 미확인, true: 서버 사용 가능, false: 정적 호스팅 폴백
let serverPersistent = false;

async function apiFetch(path, options) {
  if (serverAvailable === false) return null;
  try {
    const res = await fetch(path, {
      ...options,
      headers: { 'Content-Type': 'application/json', ...(options && options.headers) }
    });
    if (!res.ok) {
      if (res.status === 404 || res.status === 405) serverAvailable = false;
      return null;
    }
    const ct = res.headers.get('content-type') || '';
    if (!ct.includes('application/json')) {
      serverAvailable = false;
      return null;
    }
    serverAvailable = true;
    return await res.json();
  } catch {
    serverAvailable = false;
    return null;
  }
}

function getLocalUserMaps() {
  return readJson(KEY_USER_MAPS, []).map(sanitizeMap);
}

function saveLocalUserMap(map) {
  const list = getLocalUserMaps().filter((m) => m.id !== map.id);
  list.unshift(map);
  writeJson(KEY_USER_MAPS, list.slice(0, 80));
}

function getLocalPlayDeltas() {
  return readJson(KEY_LOCAL_PLAYS, {});
}

function addLocalPlayDelta(id) {
  const deltas = getLocalPlayDeltas();
  deltas[id] = (deltas[id] || 0) + 1;
  writeJson(KEY_LOCAL_PLAYS, deltas);
  return deltas[id];
}

// 전체 맵 목록 불러오기 (서버 맵 + 로컬 맵 + 기본 맵 10개 병합)
export async function fetchAllMaps() {
  const localPlays = getLocalPlayDeltas();
  const byId = new Map();

  // 1. 기본 맵 10개
  for (const sm of SEED_MAPS) {
    byId.set(sm.id, {
      ...JSON.parse(JSON.stringify(sm)),
      plays: sm.plays + (localPlays[sm.id] || 0)
    });
  }

  // 2. 로컬 저장 맵
  for (const lm of getLocalUserMaps()) {
    byId.set(lm.id, {
      ...lm,
      plays: Math.max(lm.plays, localPlays[lm.id] || 0)
    });
  }

  // 3. 서버 맵 (Vercel API + Redis)
  const data = await apiFetch('./api/maps');
  if (data) {
    serverPersistent = Boolean(data.persistent);
    if (data.seedPlays && typeof data.seedPlays === 'object') {
      for (const [id, extra] of Object.entries(data.seedPlays)) {
        const cur = byId.get(id);
        if (cur && cur.seed) {
          const base = SEED_MAPS.find((s) => s.id === id)?.plays || 0;
          cur.plays = Math.max(cur.plays, base + (Number(extra) || 0));
        }
      }
    }
    if (Array.isArray(data.maps)) {
      for (const rm of data.maps) {
        const clean = sanitizeMap(rm);
        const existing = byId.get(clean.id);
        if (existing) {
          clean.plays = Math.max(clean.plays, existing.plays);
        }
        byId.set(clean.id, clean);
      }
    }
  }

  return Array.from(byId.values());
}

// URL 파라미터(?m= 또는 ?d=)로 공유된 맵 바로 열기
export async function loadMapFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const d = params.get('d');
  const m = params.get('m');

  if (m) {
    // 1) 기본 맵 확인
    const seed = SEED_MAPS.find((s) => s.id === m);
    if (seed) {
      const localPlays = getLocalPlayDeltas();
      return { ...JSON.parse(JSON.stringify(seed)), plays: seed.plays + (localPlays[seed.id] || 0) };
    }
    // 2) 서버 조회
    const data = await apiFetch(`./api/maps?id=${encodeURIComponent(m)}`);
    if (data && data.map) {
      const clean = sanitizeMap(data.map);
      saveLocalUserMap(clean);
      return clean;
    }
    // 3) 로컬 저장 맵 확인
    const local = getLocalUserMaps().find((item) => item.id === m);
    if (local) return local;
  }

  if (d) {
    const decoded = decodeMapFromParam(d);
    if (decoded) {
      saveLocalUserMap(decoded);
      return decoded;
    }
  }

  return null;
}

// 공유 URL 생성 (서버 영구 저장 시 짧은 ?m= 링크, 정적/폴백 시 ?d= 자급자족 링크)
export function buildShareUrl(map, { forceCompact = false } = {}) {
  const base = `${window.location.origin}${window.location.pathname}`;
  if (map.seed) {
    return `${base}?m=${encodeURIComponent(map.id)}`;
  }
  if (!forceCompact && serverPersistent && map.id && !map.id.startsWith('s-')) {
    return `${base}?m=${encodeURIComponent(map.id)}`;
  }
  const encoded = encodeMapToParam(map);
  if (map.id && serverAvailable) {
    return `${base}?m=${encodeURIComponent(map.id)}&d=${encoded}`;
  }
  return `${base}?d=${encoded}`;
}

// 맵 저장 및 게시
export async function publishMap(rawMap) {
  const clean = sanitizeMap(rawMap);
  clean.seed = false;
  clean.diff = '유저맵';
  clean.createdAt = Date.now();
  if (!clean.id || clean.id.startsWith('seed-')) {
    clean.id = 'm-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  let persistent = false;
  const res = await apiFetch('./api/maps', {
    method: 'POST',
    body: JSON.stringify({ map: clean })
  });

  let finalMap = clean;
  if (res && res.map) {
    finalMap = sanitizeMap(res.map);
    persistent = Boolean(res.persistent);
    serverPersistent = persistent;
  }

  saveLocalUserMap(finalMap);
  markMine(finalMap.id);

  const shareUrl = buildShareUrl(finalMap, { forceCompact: !persistent });
  return { map: finalMap, shareUrl, persistent };
}

// 플레이 횟수 기록 (인기순 반영)
export async function recordPlay(mapId) {
  if (!mapId) return;
  addLocalPlayDelta(mapId);
  await apiFetch(`./api/maps?action=play&id=${encodeURIComponent(mapId)}`, {
    method: 'POST',
    body: JSON.stringify({ id: mapId })
  });
}
