// 종이게임 웹 푸시 구독 & 알림 발송 API (Vercel Serverless Function)

import Redis from 'ioredis';
import { newKeys, pushSite, pushTo } from './_push.mjs';

const env = process.env;
const PRE = /^(preview|development)$/.test(env.VERCEL_ENV || '') ? 'pg-test:push:' : 'pg:push:';
const REST_URL = (env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL || '').replace(/\/$/, '');
const REST_TOKEN = env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN || '';
const REDIS_URL = env.REDIS_URL || env.KV_URL || '';

let redisClient = null;
if (!REST_URL && REDIS_URL) {
  redisClient = new Redis(REDIS_URL, {
    keyPrefix: PRE,
    maxRetriesPerRequest: 2,
    connectTimeout: 5000,
    commandTimeout: 5000
  });
  redisClient.on('error', (err) => console.error('paper-game push redis:', err.message));
}

let memVapid = null;
const memSubs = new Map();

function hasPersistentDb() {
  return Boolean((REST_URL && REST_TOKEN) || redisClient);
}

async function restCmd(...parts) {
  const res = await fetch(REST_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${REST_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(parts)
  });
  if (!res.ok) throw new Error(`Upstash HTTP ${res.status}`);
  const data = await res.json();
  if (data.error) throw new Error(data.error);
  return data.result;
}

async function getOrCreateVapid() {
  if (REST_URL && REST_TOKEN) {
    const raw = await restCmd('GET', `${PRE}vapid`);
    if (raw) return JSON.parse(raw);
    const keys = newKeys();
    await restCmd('SET', `${PRE}vapid`, JSON.stringify(keys));
    return keys;
  }
  if (redisClient) {
    const raw = await redisClient.get('vapid');
    if (raw) return JSON.parse(raw);
    const keys = newKeys();
    await redisClient.set('vapid', JSON.stringify(keys));
    return keys;
  }
  if (!memVapid) memVapid = newKeys();
  return memVapid;
}

async function saveSub(pid, sub) {
  const payload = JSON.stringify(sub);
  if (REST_URL && REST_TOKEN) {
    await restCmd('HSET', `${PRE}subs`, pid, payload);
    return;
  }
  if (redisClient) {
    await redisClient.hset('subs', pid, payload);
    return;
  }
  memSubs.set(pid, sub);
}

async function getSub(pid) {
  if (REST_URL && REST_TOKEN) {
    const raw = await restCmd('HGET', `${PRE}subs`, pid);
    return raw ? JSON.parse(raw) : null;
  }
  if (redisClient) {
    const raw = await redisClient.hget('subs', pid);
    return raw ? JSON.parse(raw) : null;
  }
  return memSubs.get(pid) || null;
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
    if (total > 32 * 1024) throw new Error('Payload too large');
    chunks.push(chunk);
  }
  const str = Buffer.concat(chunks).toString('utf8');
  return str ? JSON.parse(str) : {};
}

export default async function handler(req, res) {
  try {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const action = (url.searchParams.get('action') || '').trim();
    const persistent = hasPersistentDb();
    const vapid = await getOrCreateVapid();

    if (req.method === 'GET') {
      return sendJson(res, 200, { publicKey: vapid.pub, persistent });
    }

    if (req.method === 'POST') {
      const body = await readBody(req);
      const pid = String(body.pid || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24);

      if (action === 'subscribe') {
        const sub = body.sub;
        if (!pid || !sub || !pushSite(sub.endpoint) || !sub.keys || !sub.keys.p256dh || !sub.keys.auth) {
          return sendJson(res, 400, { error: 'invalid_subscription' });
        }
        await saveSub(pid, { endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth });
        return sendJson(res, 200, { ok: true, persistent });
      }

      if (action === 'send') {
        const targetPid = String(body.to || pid).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24);
        const sub = await getSub(targetPid);
        if (!sub) return sendJson(res, 404, { error: 'not_subscribed', persistent });
        const payload = JSON.stringify({
          title: String(body.title || '종이게임').slice(0, 32),
          body: String(body.body || '새로운 소식이 도착했어요!').slice(0, 90),
          url: String(body.url || './').slice(0, 400),
          tag: String(body.tag || 'paper-game').slice(0, 24)
        });
        const status = await pushTo(sub, payload, vapid);
        return sendJson(res, 200, { ok: status >= 200 && status < 300, status, persistent });
      }

      return sendJson(res, 400, { error: 'unknown_action' });
    }

    return sendJson(res, 405, { error: 'method_not_allowed' });
  } catch (err) {
    console.error('api/push error:', err);
    return sendJson(res, 500, { error: 'server_error', persistent: false });
  }
}
