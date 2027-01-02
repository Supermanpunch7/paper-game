// 맵 저장소 + v2 공유 링크 인코딩/디코딩(v1 하위호환) + Vercel API & Graceful Fallback

import { SEED_MAPS } from './maps-seed.js?v=2.19';

const KEY_USER_MAPS = 'paper_game_user_maps_v2';
const KEY_LOCAL_PLAYS = 'paper_game_local_plays_v1';
const KEY_MY_IDS = 'paper_game_my_ids_v1';
const KEY_AUTHOR = 'paper_game_author_v1';

const OBS_TYPES = ['spike', 'bomb', 'mover', 'turret'];
const PATS = ['none', 'h', 'v', 'rot', 'patrol', 'follow'];
const WALL_KINDS = ['solid', 'bounce', 'ice', 'vanish'];
const GIMMICK_TYPES = [
  'portal', 'spring', 'coin', 'key', 'door', 'checkpoint', 'boost', 'shield',
  'spawner', 'base', 'ally', 'pulse'
];
const PAPERS = ['white', 'cream', 'grid', 'lined', 'pink', 'sky', 'mint', 'yellow', 'chalk'];
const MODES = ['drag', 'jump', 'space'];
const RULES = ['boss', 'coins', 'survive', 'kill'];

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

function shortHash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

// v2 컴팩트 공유 포맷 (?d=...) — 종이색·물리·규칙·특수벽·기믹·유즈맵 모두 포함
export function encodeMapToParam(map) {
  const packed = [
    2,
    String(map.title || '내 종이 게임').slice(0, 22),
    String(map.author || '익명 연필').slice(0, 14),
    Math.max(0, PAPERS.indexOf(map.paper || 'white')),
    Math.max(0, MODES.indexOf(map.mode || 'drag')),
    Math.max(0, RULES.indexOf(map.winRule || 'boss')),
    Math.round(map.surviveSec || 15),
    [Math.round(map.start.x), Math.round(map.start.y)],
    [
      Math.round(map.boss.x),
      Math.round(map.boss.y),
      Math.round(map.boss.r || 28),
      Math.max(0, PATS.indexOf(map.boss.pattern || 'none')),
      Math.round(map.boss.range || 0),
      Math.round((Number(map.boss.speed) || 1.4) * 10),
      Math.round(map.boss.hp || 1)
    ],
    (map.walls || []).slice(0, 120).map((w) => [
      Math.round(w.x), Math.round(w.y), Math.round(w.w), Math.round(w.h),
      Math.max(0, WALL_KINDS.indexOf(w.kind || 'solid')),
      Math.max(0, PATS.indexOf(w.pattern || 'none')),
      Math.round(w.range || 0),
      Math.round((Number(w.speed) || 1.6) * 10),
      Math.round((Number(w.phase) || 0) * 10)
    ]),
    (map.obstacles || []).slice(0, 120).map((o) => [
      Math.max(0, OBS_TYPES.indexOf(o.type)),
      Math.round(o.x),
      Math.round(o.y),
      Math.max(0, PATS.indexOf(o.pattern || 'none')),
      Math.round(o.range || 0),
      Math.round((Number(o.speed) || 1.8) * 10),
      Math.round(o.dir || 0),
      Math.round(o.size || 17),
      Math.round((Number(o.phase) || 0) * 10)
    ]),
    (map.gimmicks || []).slice(0, 120).map((g) => [
      Math.max(0, GIMMICK_TYPES.indexOf(g.type)),
      Math.round(g.x),
      Math.round(g.y),
      Math.round(g.pair || 0),
      Math.round(g.dir || 0),
      Math.round(g.w || 0),
      Math.round(g.h || 0),
      Math.round((Number(g.speed) || 0) * 10),
      Math.round((Number(g.phase) || 0) * 10)
    ]),
    [
      Math.round(map.killGoal || 15),
      map.canShoot ? 1 : 0,
      map.buildTower ? 1 : 0
    ]
  ];
  return toBase64Url(JSON.stringify(packed));
}

export function decodeMapFromParam(param) {
  try {
    const arr = JSON.parse(fromBase64Url(param));
    if (!Array.isArray(arr)) return null;
    const id = 's-' + shortHash(param);

    // v1 하위 호환
    if (arr[0] === 1) {
      const [, title, author, st, bs, wallsRaw, obsRaw] = arr;
      return sanitizeMap({
        id, title, author, diff: '공유맵', paper: 'white', mode: 'drag', winRule: 'boss',
        start: { x: st[0], y: st[1] },
        boss: { x: bs[0], y: bs[1], r: bs[2] || 28, hp: 1 },
        walls: (wallsRaw || []).map((w, i) => ({ id: 'w' + i, x: w[0], y: w[1], w: w[2], h: w[3] })),
        obstacles: (obsRaw || []).map((o, i) => ({
          id: 'o' + i, type: OBS_TYPES[o[0]] || 'spike', x: o[1], y: o[2],
          pattern: PATS[o[3]] || 'none', range: o[4] || 0, speed: (o[5] || 18) / 10,
          dir: o[6] || 0, size: o[7] || 17, phase: (o[8] || 0) / 10
        })),
        gimmicks: []
      });
    }

    if (arr[0] !== 2) return null;
    const [, title, author, paperIdx, modeIdx, ruleIdx, surviveSec, st, bs, wallsRaw, obsRaw, gimRaw, extraRaw] = arr;
    const extra = Array.isArray(extraRaw) ? extraRaw : [];
    return sanitizeMap({
      id,
      title,
      author,
      diff: '공유맵',
      paper: PAPERS[paperIdx] || 'white',
      mode: MODES[modeIdx] || 'drag',
      winRule: RULES[ruleIdx] || 'boss',
      surviveSec: surviveSec || 15,
      killGoal: extra[0] || 15,
      canShoot: Boolean(extra[1]),
      buildTower: Boolean(extra[2]),
      plays: 0,
      createdAt: Date.now(),
      start: { x: st[0], y: st[1] },
      boss: {
        x: bs[0], y: bs[1], r: bs[2] || 28,
        pattern: PATS[bs[3]] || 'none', range: bs[4] || 0, speed: (bs[5] || 14) / 10,
        hp: bs[6] || 1
      },
      walls: (wallsRaw || []).map((w, i) => ({
        id: 'w' + i, x: w[0], y: w[1], w: w[2], h: w[3],
        kind: WALL_KINDS[w[4]] || 'solid',
        pattern: PATS[w[5]] || 'none',
        range: w[6] || 0,
        speed: (w[7] || 16) / 10,
        phase: (w[8] || 0) / 10
      })),
      obstacles: (obsRaw || []).map((o, i) => ({
        id: 'o' + i,
        type: OBS_TYPES[o[0]] || 'spike',
        x: o[1], y: o[2],
        pattern: PATS[o[3]] || 'none',
        range: o[4] || 0,
        speed: (o[5] || 18) / 10,
        dir: o[6] || 0,
        size: o[7] || 17,
        phase: (o[8] || 0) / 10
      })),
      gimmicks: (gimRaw || []).map((g, i) => ({
        id: 'g' + i,
        type: GIMMICK_TYPES[g[0]] || 'coin',
        x: g[1], y: g[2],
        pair: g[3] || 0,
        dir: g[4] || 0,
        w: g[5] || undefined,
        h: g[6] || undefined,
        speed: g[7] ? g[7] / 10 : undefined,
        phase: g[8] ? g[8] / 10 : undefined,
        size: g[0] === 9 ? 24 : g[0] === 8 ? 20 : 17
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
      x: clamp(w.x, 10, 372),
      y: clamp(w.y, 10, 642),
      w: clamp(w.w, 8, 370),
      h: clamp(w.h, 8, 640),
      kind: WALL_KINDS.includes(w.kind) ? w.kind : 'solid',
      pattern: ['none', 'h', 'v'].includes(w.pattern) ? w.pattern : 'none',
      range: clamp(w.range || 0, 0, 220),
      speed: clamp(w.speed || 1.6, -6, 6) || 1.6,
      phase: Number(w.phase) || 0
    }))
    : [];

  const obstacles = Array.isArray(raw.obstacles)
    ? raw.obstacles.slice(0, 120).map((o, i) => ({
      id: String(o.id || 'o' + i),
      type: OBS_TYPES.includes(o.type) ? o.type : 'spike',
      x: clamp(o.x, 16, 374),
      y: clamp(o.y, 16, 644),
      size: clamp(o.size || 17, 10, 46),
      pattern: PATS.includes(o.pattern) ? o.pattern : 'none',
      range: clamp(o.range || 0, 0, 220),
      speed: clamp(o.speed || 1.8, -6, 6) || 1.8,
      phase: Number(o.phase) || 0,
      dir: Math.abs(Math.round(Number(o.dir) || 0)) % 4
    }))
    : [];

  const gimmicks = Array.isArray(raw.gimmicks)
    ? raw.gimmicks.slice(0, 120).map((g, i) => ({
      id: String(g.id || 'g' + i),
      type: GIMMICK_TYPES.includes(g.type) ? g.type : 'coin',
      x: clamp(g.x, 18, 372),
      y: clamp(g.y, 18, 642),
      size: clamp(g.size || 17, 12, 34),
      pair: Math.abs(Math.round(Number(g.pair) || 0)) % 4,
      dir: Math.abs(Math.round(Number(g.dir) || 0)) % 4,
      w: g.w ? clamp(g.w, 12, 160) : undefined,
      h: g.h ? clamp(g.h, 12, 160) : undefined,
      speed: g.speed ? clamp(g.speed, 0.4, 6) : undefined,
      phase: g.phase !== undefined ? clamp(g.phase, -20, 20) : undefined
    }))
    : [];

  const st = raw.start || { x: 54, y: 590 };
  const bs = raw.boss || { x: 326, y: 80, r: 28, hp: 1 };

  return {
    id: String(raw.id || ''),
    title: String(raw.title || '내 종이 게임').trim().slice(0, 22) || '내 종이 게임',
    author: String(raw.author || '익명 연필').trim().slice(0, 14) || '익명 연필',
    diff: String(raw.diff || (raw.seed ? '기본' : '유저맵')),
    paper: PAPERS.includes(raw.paper) ? raw.paper : 'white',
    mode: MODES.includes(raw.mode) ? raw.mode : 'drag',
    winRule: RULES.includes(raw.winRule) ? raw.winRule : 'boss',
    surviveSec: clamp(raw.surviveSec || 15, 5, 120),
    killGoal: clamp(raw.killGoal || 15, 3, 100),
    canShoot: Boolean(raw.canShoot),
    buildTower: Boolean(raw.buildTower),
    ums: Boolean(raw.ums),
    featured: Boolean(raw.featured),
    externalUrl: typeof raw.externalUrl === 'string' && raw.externalUrl.startsWith('https://') ? raw.externalUrl : undefined,
    seed: Boolean(raw.seed),
    plays: Math.max(0, Math.round(Number(raw.plays) || 0)),
    createdAt: Number(raw.createdAt) || Date.now(),
    start: { x: clamp(st.x, 20, 370), y: clamp(st.y, 20, 640) },
    boss: {
      x: clamp(bs.x, 24, 366),
      y: clamp(bs.y, 24, 636),
      r: clamp(bs.r || 28, 16, 48),
      hp: clamp(bs.hp || 1, 1, 200),
      pattern: PATS.includes(bs.pattern) ? bs.pattern : 'none',
      range: clamp(bs.range || 0, 0, 180),
      speed: clamp(bs.speed || 1.4, -6, 6) || 1.4
    },
    walls,
    obstacles,
    gimmicks
  };
}

// ===== 그리던 맵 임시 보관 (저장 안 하고 나가거나 앱이 꺼져도 이어 그리기) =====
const KEY_DRAFTS = 'paper_game_drafts_v1';

export function saveDraft(map) {
  const drafts = readJson(KEY_DRAFTS, {});
  drafts[map.id || 'new'] = { at: Date.now(), map };
  const keep = Object.entries(drafts).sort((a, b) => b[1].at - a[1].at).slice(0, 10);
  writeJson(KEY_DRAFTS, Object.fromEntries(keep));
}

export function loadDraft(id) {
  const d = readJson(KEY_DRAFTS, {})[id || 'new'];
  return d && d.map ? { ...sanitizeMap(d.map), author: String(d.map.author || '') } : null;
}

export function clearDraft(id) {
  const drafts = readJson(KEY_DRAFTS, {});
  delete drafts[id || 'new'];
  writeJson(KEY_DRAFTS, drafts);
}

let serverAvailable = null;
let serverPersistent = false;

async function apiFetch(path, options) {
  if (serverAvailable === false) return null;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;
  try {
    const res = await fetch(path, {
      ...options,
      headers: { 'Content-Type': 'application/json', ...(options && options.headers) }
    });
    if (!res.ok) {
      // 서버가 JSON으로 답한 404는 "그 맵이 없음"일 뿐, 서버가 없는 것은 아님
      const isApi = (res.headers.get('content-type') || '').includes('application/json');
      if (!isApi && (res.status === 404 || res.status === 405)) serverAvailable = false;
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
    // 잠깐 끊긴 것일 수 있으니 다음에 다시 시도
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

export async function fetchAllMaps() {
  const localPlays = getLocalPlayDeltas();
  const byId = new Map();

  for (const sm of SEED_MAPS) {
    byId.set(sm.id, {
      ...JSON.parse(JSON.stringify(sm)),
      plays: sm.plays + (localPlays[sm.id] || 0)
    });
  }

  for (const lm of getLocalUserMaps()) {
    byId.set(lm.id, {
      ...lm,
      plays: Math.max(lm.plays, localPlays[lm.id] || 0)
    });
  }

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
        if (existing) clean.plays = Math.max(clean.plays, existing.plays);
        byId.set(clean.id, clean);
      }
    }
  }

  return Array.from(byId.values());
}

export async function loadMapFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const d = params.get('d');
  const m = params.get('m');

  if (m) {
    const seed = SEED_MAPS.find((s) => s.id === m);
    if (seed) {
      const localPlays = getLocalPlayDeltas();
      return { ...JSON.parse(JSON.stringify(seed)), plays: seed.plays + (localPlays[seed.id] || 0) };
    }
    const data = await apiFetch(`./api/maps?id=${encodeURIComponent(m)}`);
    if (data && data.map) {
      const clean = sanitizeMap(data.map);
      saveLocalUserMap(clean);
      return clean;
    }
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

export function buildShareUrl(map, { forceCompact = false } = {}) {
  const base = `${window.location.origin}${window.location.pathname}`;
  if (map.seed) return `${base}?m=${encodeURIComponent(map.id)}`;
  if (!forceCompact && serverPersistent && map.id && !map.id.startsWith('s-')) {
    return `${base}?m=${encodeURIComponent(map.id)}`;
  }
  const encoded = encodeMapToParam(map);
  if (map.id && serverAvailable) return `${base}?m=${encodeURIComponent(map.id)}&d=${encoded}`;
  return `${base}?d=${encoded}`;
}

export async function publishMap(rawMap) {
  const clean = sanitizeMap(rawMap);
  clean.seed = false;
  clean.diff = clean.buildTower
    ? '디펜스'
    : clean.winRule === 'kill'
      ? '처치맵'
      : clean.mode === 'jump'
        ? '점프맵'
        : clean.winRule === 'survive'
          ? '생존맵'
          : clean.winRule === 'coins'
            ? '코인맵'
            : '유저맵';
  clean.createdAt = Date.now();
  if (!clean.id || /^(seed|ums|ojingeo)-/.test(clean.id)) {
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

export async function recordPlay(mapId) {
  if (!mapId) return;
  addLocalPlayDelta(mapId);
  await apiFetch(`./api/maps?action=play&id=${encodeURIComponent(mapId)}`, {
    method: 'POST',
    body: JSON.stringify({ id: mapId })
  });
}
