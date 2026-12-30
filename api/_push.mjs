// 웹 푸시(RFC 8291 암호화 + RFC 8292 VAPID 서명) — 오징어땅콩/소리재 동일 무의존성 구현
import { createCipheriv, createECDH, createHmac, createPrivateKey, randomBytes, sign } from 'node:crypto';

const b64 = (x) => Buffer.from(x).toString('base64url');
const mac = (key, ...x) => {
  const h = createHmac('sha256', key);
  x.forEach((v) => h.update(v));
  return h.digest();
};
const SITES = [
  /^fcm\.googleapis\.com$/,
  /^updates\.push\.services\.mozilla\.com$/,
  /\.push\.apple\.com$/,
  /\.notify\.windows\.com$/
];

export function pushSite(url) {
  if (typeof url !== 'string' || url.length > 700) return false;
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && !u.port && !u.username && SITES.some((r) => r.test(u.hostname));
  } catch {
    return false;
  }
}

export function newKeys() {
  const e = createECDH('prime256v1');
  const pub = e.generateKeys();
  return {
    pub: b64(pub),
    d: b64(Buffer.concat([Buffer.alloc(32), e.getPrivateKey()]).subarray(-32))
  };
}

export function seal(text, p256dh, auth, salt = randomBytes(16), priv = null) {
  const e = createECDH('prime256v1');
  if (priv) e.setPrivateKey(priv);
  else e.generateKeys();
  const mine = e.getPublicKey();
  const theirs = Buffer.from(p256dh, 'base64url');
  const ikm = mac(mac(Buffer.from(auth, 'base64url'), e.computeSecret(theirs)), 'WebPush: info\0', theirs, mine, Buffer.from([1]));
  const prk = mac(salt, ikm);
  const key = mac(prk, 'Content-Encoding: aes128gcm\0', Buffer.from([1])).subarray(0, 16);
  const nonce = mac(prk, 'Content-Encoding: nonce\0', Buffer.from([1])).subarray(0, 12);
  const c = createCipheriv('aes-128-gcm', key, nonce);
  return Buffer.concat([salt, Buffer.from([0, 0, 16, 0, mine.length]), mine, c.update(text), c.update(Buffer.from([2])), c.final(), c.getAuthTag()]);
}

export function pass(endpoint, keys) {
  const pub = Buffer.from(keys.pub, 'base64url');
  const key = createPrivateKey({
    format: 'jwk',
    key: { kty: 'EC', crv: 'P-256', d: keys.d, x: b64(pub.subarray(1, 33)), y: b64(pub.subarray(33)) }
  });
  const body = `${b64('{"typ":"JWT","alg":"ES256"}')}.${b64(JSON.stringify({
    aud: new URL(endpoint).origin,
    exp: Math.floor(Date.now() / 1000) + 12 * 3600,
    sub: 'https://supermanpunch7.github.io/paper-game/'
  }))}`;
  return `vapid t=${body}.${b64(sign('sha256', body, { key, dsaEncoding: 'ieee-p1363' }))}, k=${keys.pub}`;
}

export async function pushTo(sub, text, keys) {
  if (!sub || !pushSite(sub.endpoint)) return 410;
  try {
    const r = await fetch(sub.endpoint, {
      method: 'POST',
      redirect: 'manual',
      signal: AbortSignal.timeout(4000),
      headers: {
        authorization: pass(sub.endpoint, keys),
        'content-encoding': 'aes128gcm',
        'content-type': 'application/octet-stream',
        ttl: '180',
        urgency: 'high'
      },
      body: seal(text, sub.p256dh, sub.auth)
    });
    return r.status;
  } catch {
    return 0;
  }
}
