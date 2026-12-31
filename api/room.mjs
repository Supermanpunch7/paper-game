// 종이게임 멀티플레이 방 & 실시간 채팅/말풍선 API (Vercel Serverless Function)
// Upstash REST / Redis / 인메모리 Graceful Fallback 모두 지원

import { randomInt } from 'node:crypto';
import Redis from 'ioredis';

const env = process.env;
const PRE = /^(preview|development)$/.test(env.VERCEL_ENV || '') ? 'pg-test:room:' : 'pg:room:';
const REST_URL = (env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL || '').replace(/\/$/, '');
const REST_TOKEN = env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN || '';
const REDIS_URL = env.REDIS_URL || env.KV_URL || '';

const ROOM_TTL_SEC = 7200; // 2시간
const PEER_STALE_MS = 12000; // 12초 무응답 시 퇴장 처리
const MAX_CHAT = 24;

let redisClient = null;
if (!REST_URL && REDIS_URL) {
  redisClient = new Redis(REDIS_URL, {
    keyPrefix: PRE,
    maxRetriesPerRequest: 2,
    connectTimeout: 5000,
    commandTimeout: 5000
  });
  redisClient.on('error', (err) => console.error('paper-game room redis:', err.message));
}

const memRooms = new Map();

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

async function getRoom(code) {
  if (REST_URL && REST_TOKEN) {
    const raw = await restCmd('GET', `${PRE}${code}`);
    return raw ? JSON.parse(raw) : null;
  }
  if (redisClient) {
    const raw = await redisClient.get(code);
    return raw ? JSON.parse(raw) : null;
  }
  const r = memRooms.get(code);
  if (!r) return null;
  if (Date.now() - r.updatedAt > ROOM_TTL_SEC * 1000) {
    memRooms.delete(code);
    return null;
  }
  return r;
}

async function saveRoom(room) {
  room.updatedAt = Date.now();
  const payload = JSON.stringify(room);
  if (REST_URL && REST_TOKEN) {
    await restCmd('SET', `${PRE}${room.code}`, payload, 'EX', ROOM_TTL_SEC);
    return;
  }
  if (redisClient) {
    await redisClient.set(room.code, payload, 'EX', ROOM_TTL_SEC);
    return;
  }
  memRooms.set(room.code, room);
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
    if (total > 96 * 1024) throw new Error('Payload too large');
    chunks.push(chunk);
  }
  const str = Buffer.concat(chunks).toString('utf8');
  return str ? JSON.parse(str) : {};
}

const ALLOWED_EMOTES = new Set(['hi', 'lol', 'omg', 'go', 'good', 'win']);
const MIN_PLAYERS = 2;
const MAX_PLAYERS = 7;

function clampMaxPlayers(v) {
  const n = Math.round(Number(v) || MAX_PLAYERS);
  return Math.max(MIN_PLAYERS, Math.min(MAX_PLAYERS, n));
}

function cleanCode(raw) {
  const s = String(raw || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  return s.length >= 4 && s.length <= 8 ? s : '';
}

function prunePeers(room, now) {
  const next = {};
  for (const [pid, peer] of Object.entries(room.peers || {})) {
    if (now - (peer.at || 0) <= PEER_STALE_MS) {
      if (peer.emoteAt && now - peer.emoteAt > 4200) {
        peer.emote = '';
      }
      next[pid] = peer;
    }
  }
  room.peers = next;
}

export default async function handler(req, res) {
  try {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const action = (url.searchParams.get('action') || '').trim();
    const codeParam = cleanCode(url.searchParams.get('code') || '');
    const persistent = hasPersistentDb();
    const now = Date.now();

    if (req.method === 'GET') {
      if (!codeParam) return sendJson(res, 400, { error: 'missing_code', persistent });
      const room = await getRoom(codeParam);
      if (!room) return sendJson(res, 404, { error: 'room_not_found', persistent });
      prunePeers(room, now);
      return sendJson(res, 200, {
        code: room.code,
        map: room.map || null,
        mapId: room.mapId || '',
        maxPlayers: clampMaxPlayers(room.maxPlayers),
        peers: Object.values(room.peers),
        boss: room.boss || null,
        persistent
      });
    }

    if (req.method === 'POST') {
      const body = await readBody(req);

      if (action === 'create') {
        let code = cleanCode(body.code) || String(randomInt(1000, 9999));
        for (let i = 0; i < 6; i++) {
          const exists = await getRoom(code);
          if (!exists) break;
          code = String(randomInt(1000, 9999));
        }
        const maxPlayers = clampMaxPlayers(body.maxPlayers);
        const room = {
          code,
          mapId: String(body.mapId || '').slice(0, 32),
          map: body.map && typeof body.map === 'object' ? body.map : null,
          maxPlayers,
          peers: {},
          boss: null,
          createdAt: now,
          updatedAt: now
        };
        await saveRoom(room);
        return sendJson(res, 200, { code: room.code, maxPlayers, persistent });
      }

      if (action === 'sync') {
        const code = cleanCode(body.code || codeParam);
        if (!code) return sendJson(res, 400, { error: 'invalid_code', persistent });

        let room = await getRoom(code);
        if (!room) {
          room = {
            code,
            mapId: String(body.mapId || '').slice(0, 32),
            map: body.map && typeof body.map === 'object' ? body.map : null,
            maxPlayers: clampMaxPlayers(body.maxPlayers),
            peers: {},
            boss: null,
            createdAt: now,
            updatedAt: now
          };
        } else {
          if (!room.map && body.map && typeof body.map === 'object') {
            room.map = body.map;
            room.mapId = String(body.mapId || room.mapId || '').slice(0, 32);
          }
          if (body.maxPlayers !== undefined) {
            room.maxPlayers = clampMaxPlayers(body.maxPlayers);
          }
        }

        prunePeers(room, now);
        const maxPlayers = clampMaxPlayers(room.maxPlayers);
        room.maxPlayers = maxPlayers;

        const pid = String(body.pid || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24);
        if (pid) {
          const existingCount = Object.keys(room.peers).length;
          if (!room.peers[pid] && existingCount >= maxPlayers) {
            return sendJson(res, 409, {
              error: 'room_full',
              maxPlayers,
              count: existingCount,
              persistent
            });
          }
          const prev = room.peers[pid] || {};
          const emoteId = ALLOWED_EMOTES.has(body.emote) ? body.emote : '';
          const name = String(body.name || prev.name || '연필친구').trim().slice(0, 12) || '연필친구';
          const color = /^#[0-9a-fA-F]{6}$/.test(body.color || '') ? body.color : (prev.color || '#ff7a45');

          room.peers[pid] = {
            pid,
            name,
            color,
            isHost: body.isHost !== undefined ? Boolean(body.isHost) : Boolean(prev.isHost),
            x: Math.round(Number(body.x) || 54),
            y: Math.round(Number(body.y) || 590),
            cleared: Boolean(body.cleared),
            emote: emoteId || (prev.emoteAt && now - prev.emoteAt < 4200 ? prev.emote : ''),
            emoteAt: emoteId ? now : (prev.emoteAt || 0),
            at: now
          };
        }

        await saveRoom(room);
        const recentEvents = Array.isArray(room.events)
          ? room.events.filter((ev) => now - (ev.at || 0) <= 5000)
          : [];
        return sendJson(res, 200, {
          code: room.code,
          maxPlayers,
          peers: Object.values(room.peers),
          events: recentEvents,
          boss: room.boss || null,
          persistent
        });
      }

      if (action === 'event') {
        const code = cleanCode(body.code || codeParam);
        const ev = body.event;
        if (!code || !ev || typeof ev !== 'object') return sendJson(res, 400, { error: 'invalid_event' });
        if (!['push', 'skill', 'boss_dmg', 'boss_state'].includes(ev.t)) {
          return sendJson(res, 400, { error: 'unsupported_event' });
        }
        const room = await getRoom(code);
        if (!room) return sendJson(res, 404, { error: 'room_not_found' });
        if (ev.t === 'boss_state') {
          const cur = room.boss;
          const nextGen = Math.max(1, Number(ev.gen) || 1);
          const nextSeq = Math.max(0, Number(ev.seq) || 0);
          const nextMax = Math.max(1, Number(ev.maxHp) || 1);
          const nextHp = Math.max(0, Math.min(nextMax, Math.round((Number(ev.hp) || 0) * 10) / 10));
          const nextDead = Boolean(ev.dead || nextHp <= 0);
          const accept = !cur
            || cur.mapId !== String(ev.mapId || '')
            || nextGen > (cur.gen || 1)
            || (nextGen === (cur.gen || 1) && (nextSeq > (cur.seq || 0) || (nextDead && !cur.dead) || nextHp < (cur.hp ?? nextMax)));
          if (accept) {
            room.boss = {
              t: 'boss_state',
              mapId: String(ev.mapId || '').slice(0, 32),
              gen: nextGen,
              seq: nextSeq,
              maxHp: nextMax,
              hp: nextDead ? 0 : nextHp,
              dead: nextDead,
              killerName: String(ev.killerName || '').slice(0, 12),
              at: now
            };
          }
        }
        const list = Array.isArray(room.events) ? room.events.filter((x) => now - (x.at || 0) <= 6000) : [];
        list.push({ ...ev, at: now });
        room.events = list.slice(-32);
        await saveRoom(room);
        return sendJson(res, 200, { ok: true, boss: room.boss || null });
      }

      if (action === 'leave') {
        const code = cleanCode(body.code || codeParam);
        const pid = String(body.pid || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24);
        if (code && pid) {
          const room = await getRoom(code);
          if (room && room.peers && room.peers[pid]) {
            delete room.peers[pid];
            await saveRoom(room);
          }
        }
        return sendJson(res, 200, { ok: true });
      }

      return sendJson(res, 400, { error: 'unknown_action' });
    }

    return sendJson(res, 405, { error: 'method_not_allowed' });
  } catch (err) {
    console.error('api/room error:', err);
    return sendJson(res, 500, { error: 'server_error', persistent: false });
  }
}
