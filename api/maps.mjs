// 종이게임 맵 저장 및 인기순 플레이 집계 API (Vercel Serverless Function)
// 지원 스토리지:
// 1) Upstash / Vercel KV REST (KV_REST_API_URL + KV_REST_API_TOKEN 또는 UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN)
// 2) Redis URL (REDIS_URL 또는 KV_URL) via ioredis
// 3) 환경변수 미설정 시 Graceful Fallback (인메모리 스토어 + persistent: false)

import { randomBytes } from 'node:crypto';
import Redis from 'ioredis';

const env = process.env;
const PRE = /^(preview|development)$/.test(env.VERCEL_ENV || '') ? 'pg-test:' : 'pg:';
const REST_URL = (env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL || '').replace(/\/$/, '');
const REST_TOKEN = env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN || '';
const REDIS_URL = env.REDIS_URL || env.KV_URL || '';

const TYPES = ['spike', 'bomb', 'mover', 'turret'];
const PATS = ['none', 'h', 'v', 'rot', 'patrol', 'follow'];
const WALL_KINDS = ['solid', 'bounce', 'ice', 'vanish'];
const GIMMICK_TYPES = [
  'portal', 'spring', 'coin', 'key', 'door', 'checkpoint', 'boost', 'shield',
  'spawner', 'base', 'ally', 'pulse'
];
const PAPERS = ['white', 'cream', 'grid', 'lined', 'pink', 'sky', 'mint', 'yellow', 'chalk'];
const MODES = ['drag', 'jump', 'space'];
const RULES = ['boss', 'coins', 'survive', 'kill'];

let redisClient = null;
if (!REST_URL && REDIS_URL) {
  redisClient = new Redis(REDIS_URL, {
    keyPrefix: PRE,
    maxRetriesPerRequest: 2,
    connectTimeout: 5000,
    commandTimeout: 5000
  });
  redisClient.on('error', (err) => console.error('paper-game redis:', err.message));
}

// 인메모리 폴백 (로컬 개발서버 및 Redis 미연결 프리뷰)
const memMaps = new Map();
const memPlays = new Map();

function hasPersistentDb() {
  return Boolean((REST_URL && REST_TOKEN) || redisClient);
}

async function restCmd(...parts) {
  const res = await fetch(REST_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${REST_TOKEN}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(parts)
  });
  if (!res.ok) throw new Error(`Upstash HTTP ${res.status}`);
  const data = await res.json();
  if (data.error) throw new Error(data.error);
  return data.result;
}

async function dbGetMap(id) {
  if (REST_URL && REST_TOKEN) {
    const raw = await restCmd('HGET', `${PRE}maps`, id);
    return raw ? JSON.parse(raw) : null;
  }
  if (redisClient) {
    const raw = await redisClient.hget('maps', id);
    return raw ? JSON.parse(raw) : null;
  }
  return memMaps.get(id) || null;
}

async function dbSaveMap(map) {
  const payload = JSON.stringify(map);
  if (REST_URL && REST_TOKEN) {
    await restCmd('HSET', `${PRE}maps`, map.id, payload);
    return;
  }
  if (redisClient) {
    await redisClient.hset('maps', map.id, payload);
    return;
  }
  memMaps.set(map.id, map);
}

async function dbListAll() {
  if (REST_URL && REST_TOKEN) {
    const [mapsArr, playsArr] = await Promise.all([
      restCmd('HGETALL', `${PRE}maps`),
      restCmd('HGETALL', `${PRE}plays`)
    ]);
    const maps = [];
    if (Array.isArray(mapsArr)) {
      for (let i = 0; i < mapsArr.length; i += 2) {
        try { maps.push(JSON.parse(mapsArr[i + 1])); } catch {}
      }
    }
    const plays = {};
    if (Array.isArray(playsArr)) {
      for (let i = 0; i < playsArr.length; i += 2) {
        plays[playsArr[i]] = Number(playsArr[i + 1]) || 0;
      }
    }
    return { maps, plays };
  }
  if (redisClient) {
    const [mapsObj, playsObj] = await Promise.all([
      redisClient.hgetall('maps'),
      redisClient.hgetall('plays')
    ]);
    const maps = [];
    for (const raw of Object.values(mapsObj || {})) {
      try { maps.push(JSON.parse(raw)); } catch {}
    }
    const plays = {};
    for (const [k, v] of Object.entries(playsObj || {})) {
      plays[k] = Number(v) || 0;
    }
    return { maps, plays };
  }
  return {
    maps: Array.from(memMaps.values()),
    plays: Object.fromEntries(memPlays.entries())
  };
}

async function dbIncrPlay(id) {
  if (REST_URL && REST_TOKEN) {
    return Number(await restCmd('HINCRBY', `${PRE}plays`, id, 1)) || 1;
  }
  if (redisClient) {
    return Number(await redisClient.hincrby('plays', id, 1)) || 1;
  }
  const next = (memPlays.get(id) || 0) + 1;
  memPlays.set(id, next);
  return next;
}

function sanitizeMap(raw) {
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, Number(v) || 0));
  const walls = Array.isArray(raw.walls)
    ? raw.walls.slice(0, 120).map((w, i) => ({
      id: String(w.id || 'w' + i).slice(0, 20),
      x: clamp(w.x, 10, 372),
      y: clamp(w.y, 10, 642),
      w: clamp(w.w, 8, 370),
      h: clamp(w.h, 8, 640),
      kind: WALL_KINDS.includes(w.kind) ? w.kind : 'solid',
      pattern: ['none', 'h', 'v'].includes(w.pattern) ? w.pattern : 'none',
      range: clamp(w.range || 0, 0, 220),
      speed: clamp(w.speed || 1.6, -6, 6) || 1.6,
      phase: clamp(w.phase || 0, -20, 20)
    }))
    : [];

  const obstacles = Array.isArray(raw.obstacles)
    ? raw.obstacles.slice(0, 120).map((o, i) => ({
      id: String(o.id || 'o' + i).slice(0, 20),
      type: TYPES.includes(o.type) ? o.type : 'spike',
      x: clamp(o.x, 16, 374),
      y: clamp(o.y, 16, 644),
      size: clamp(o.size || 17, 10, 46),
      pattern: PATS.includes(o.pattern) ? o.pattern : 'none',
      range: clamp(o.range || 0, 0, 220),
      speed: clamp(o.speed || 1.8, -6, 6) || 1.8,
      phase: clamp(o.phase || 0, -20, 20),
      dir: Math.abs(Math.round(Number(o.dir) || 0)) % 4
    }))
    : [];

  const gimmicks = Array.isArray(raw.gimmicks)
    ? raw.gimmicks.slice(0, 120).map((g, i) => ({
      id: String(g.id || 'g' + i).slice(0, 20),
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
  const cleanId = typeof raw.id === 'string' && /^[a-zA-Z0-9_-]{4,28}$/.test(raw.id) && !/^(seed|ums|ojingeo)-/.test(raw.id)
    ? raw.id
    : 'm-' + randomBytes(4).toString('hex');

  return {
    id: cleanId,
    title: String(raw.title || '내 종이 게임').trim().slice(0, 22) || '내 종이 게임',
    author: String(raw.author || '익명 연필').trim().slice(0, 14) || '익명 연필',
    diff: String(raw.diff || '유저맵').slice(0, 12),
    paper: PAPERS.includes(raw.paper) ? raw.paper : 'white',
    mode: MODES.includes(raw.mode) ? raw.mode : 'drag',
    winRule: RULES.includes(raw.winRule) ? raw.winRule : 'boss',
    surviveSec: clamp(raw.surviveSec || 15, 5, 120),
    killGoal: clamp(raw.killGoal || 15, 3, 100),
    canShoot: Boolean(raw.canShoot),
    buildTower: Boolean(raw.buildTower),
    seed: false,
    plays: 0,
    createdAt: Date.now(),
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

function sendJson(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

async function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > 64 * 1024) throw new Error('Payload too large');
    chunks.push(chunk);
  }
  const str = Buffer.concat(chunks).toString('utf8');
  return str ? JSON.parse(str) : {};
}

export default async function handler(req, res) {
  try {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const id = (url.searchParams.get('id') || '').trim();
    const action = (url.searchParams.get('action') || '').trim();
    const persistent = hasPersistentDb();

    if (req.method === 'GET') {
      if (id) {
        const map = await dbGetMap(id);
        if (!map) return sendJson(res, 404, { error: 'not_found', persistent });
        const { plays } = await dbListAll();
        map.plays = Math.max(map.plays || 0, plays[id] || 0);
        return sendJson(res, 200, { map, persistent });
      }
      const { maps, plays } = await dbListAll();
      const seedPlays = {};
      for (const [k, v] of Object.entries(plays)) {
        if (/^(seed|ums|ojingeo)-/.test(k)) seedPlays[k] = v;
      }
      const merged = maps.map((m) => ({
        ...m,
        plays: Math.max(m.plays || 0, plays[m.id] || 0)
      }));
      merged.sort((a, b) => (b.plays - a.plays) || (b.createdAt - a.createdAt));
      return sendJson(res, 200, { maps: merged.slice(0, 120), seedPlays, persistent });
    }

    if (req.method === 'POST') {
      const body = await readBody(req);
      if (action === 'play') {
        const targetId = id || String(body.id || '').trim();
        if (!/^[a-zA-Z0-9_-]{3,32}$/.test(targetId)) {
          return sendJson(res, 400, { error: 'invalid_id' });
        }
        const plays = await dbIncrPlay(targetId);
        return sendJson(res, 200, { id: targetId, plays, persistent });
      }

      if (!body || !body.map || typeof body.map !== 'object') {
        return sendJson(res, 400, { error: 'invalid_map' });
      }
      const clean = sanitizeMap(body.map);
      await dbSaveMap(clean);
      return sendJson(res, 200, { map: clean, persistent });
    }

    return sendJson(res, 405, { error: 'method_not_allowed' });
  } catch (err) {
    console.error('api/maps error:', err);
    return sendJson(res, 500, { error: 'server_error', persistent: false });
  }
}
