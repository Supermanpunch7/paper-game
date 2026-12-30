// 로컬 개발 및 E2E 테스트용 서버 (정적 파일 + /api/maps 서버리스 함수 동일 구동)

import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mapsHandler from '../api/maps.mjs';
import roomHandler from '../api/room.mjs';
import pushHandler from '../api/push.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PORT = Number(process.env.PORT) || 3456;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);

  if (url.pathname === '/api/maps') {
    return mapsHandler(req, res);
  }
  if (url.pathname === '/api/room') {
    return roomHandler(req, res);
  }
  if (url.pathname === '/api/push') {
    return pushHandler(req, res);
  }

  let relPath = decodeURIComponent(url.pathname);
  if (relPath === '/') relPath = '/index.html';
  const filePath = path.resolve(ROOT, '.' + relPath);
  if (!filePath.startsWith(ROOT)) {
    res.statusCode = 403;
    return res.end('Forbidden');
  }

  try {
    const stat = await fs.stat(filePath);
    const target = stat.isDirectory() ? path.join(filePath, 'index.html') : filePath;
    const ext = path.extname(target).toLowerCase();
    const content = await fs.readFile(target);
    res.statusCode = 200;
    res.setHeader('Content-Type', MIME[ext] || 'application/octet-stream');
    res.end(content);
  } catch {
    res.statusCode = 404;
    res.end('Not Found');
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`종이게임 로컬 서버 실행 중: http://localhost:${PORT}`);
});
