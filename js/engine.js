// 종이게임 유니티/로블록스급 2D 게임 엔진
// - 3가지 물리 모드: 자유 끌기(drag) / 중력 점프(jump) / 우주 무중력(space)
// - 3가지 승리 규칙: 보스 터치(boss) / 코인 모두 모으기(coins) / 시간 버티기(survive)
// - 기믹: 대포·탄알, 포탈, 스프링, 코인, 열쇠·잠긴문, 체크포인트, 바람패드, 방패, 움직이는/얼음/탄성/사라지는 발판

import {
  PAPER_W, PAPER_H, MARGIN_L, MARGIN_R, MARGIN_T, MARGIN_B,
  drawPaperBase, drawWall, getWallRect, isWallSolidAt,
  drawObstacleTrack, drawObstacle, drawBullet, drawGimmick,
  drawStartFlag, drawBoss, drawPlayer, drawParticles, getObstaclePos,
  drawPeerAvatar, drawSpeechBubble
} from './sketch.js?v=2.0';
import { sfx } from './sfx.js?v=2.2';

const PLAYER_WALL_R = 13;
const PLAYER_HIT_R = 10;

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function circleRectOverlap(cx, cy, r, rect) {
  const nx = clamp(cx, rect.x, rect.x + rect.w);
  const ny = clamp(cy, rect.y, rect.y + rect.h);
  const dx = cx - nx;
  const dy = cy - ny;
  return dx * dx + dy * dy < r * r;
}

export class GameEngine {
  constructor(canvas, { onHud, onHit, onBanner, onClear } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.onHud = onHud || (() => {});
    this.onHit = onHit || (() => {});
    this.onBanner = onBanner || (() => {});
    this.onClear = onClear || (() => {});

    this.map = null;
    this.rafId = 0;
    this.running = false;
    this.cleared = false;

    this.time = 0;
    this.lastFrame = 0;
    this.elapsedMs = 0;
    this.tries = 1;

    this.player = { x: 58, y: 580, vx: 0, vy: 0, onGround: false, coyote: 0 };
    this.spawn = { x: 58, y: 580 };
    this.hasShield = false;
    this.unlockedDoors = false;
    this.collectedIds = new Set();
    this.activeCheckpointId = null;
    this.portalCd = 0;
    this.springActiveId = null;
    this.springAnim = 0;

    this.hurtTimer = 0;
    this.graceTimer = 0;
    this.shake = 0;

    // 포인터(터치/마우스) + 점프 모드 입력 상태
    this.dragging = false;
    this.activePointerId = null;
    this.lastPtr = null;
    this.pendingDx = 0;
    this.pendingDy = 0;
    this.hasMovedOnce = false;
    this.pad = { left: false, right: false, jump: false };
    this.jumpQueued = false;

    // 동적 런타임 상태 (추격 장애물, 대포 쿨다운, 총알, 보스 위치)
    this.followPos = new Map();
    this.turretCd = new Map();
    this.bullets = [];
    this.prevWallRects = new Map();

    this.trail = [];
    this.particles = [];
    this.peers = [];
    this.myEmote = '';
    this.myEmoteAt = 0;

    this._bindInput();
  }

  setPeers(peers) {
    this.peers = Array.isArray(peers) ? peers : [];
  }

  setMyEmote(emoteId) {
    this.myEmote = emoteId || '';
    this.myEmoteAt = emoteId ? Date.now() : 0;
  }

  getPlayerState() {
    return { x: this.player.x, y: this.player.y, cleared: this.cleared };
  }

  _resizeCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.round(PAPER_W * dpr);
    const targetH = Math.round(PAPER_H * dpr);
    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }
    this.dpr = dpr;
  }

  _toPaperCoords(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return { x: 0, y: 0 };
    return {
      x: ((clientX - rect.left) / rect.width) * PAPER_W,
      y: ((clientY - rect.top) / rect.height) * PAPER_H
    };
  }

  setPadInput(key, pressed) {
    if (key === 'jump' && pressed) {
      this.jumpQueued = true;
      this.hasMovedOnce = true;
    }
    if (pressed) this.hasMovedOnce = true;
    this.pad[key] = pressed;
  }

  _bindInput() {
    const c = this.canvas;

    c.addEventListener('pointerdown', (e) => {
      if (!this.running || this.cleared) return;
      e.preventDefault();
      if (this.activePointerId !== null) return;
      this.activePointerId = e.pointerId;
      try { c.setPointerCapture(e.pointerId); } catch {}
      const p = this._toPaperCoords(e.clientX, e.clientY);
      this.dragging = true;
      this.lastPtr = p;
      this.pendingDx = 0;
      this.pendingDy = 0;
      this.hasMovedOnce = true;

      // 점프 모드에서는 종이 위쪽을 탭해도 점프!
      if (this.map && this.map.mode === 'jump' && p.y < this.player.y - 25) {
        this.jumpQueued = true;
      }
      this._emitHud();
    }, { passive: false });

    c.addEventListener('pointermove', (e) => {
      if (!this.dragging || e.pointerId !== this.activePointerId || !this.running || this.cleared) return;
      e.preventDefault();
      const p = this._toPaperCoords(e.clientX, e.clientY);
      if (this.lastPtr) {
        const dx = p.x - this.lastPtr.x;
        const dy = p.y - this.lastPtr.y;
        this.pendingDx += dx;
        this.pendingDy += dy;
        if (this.map && this.map.mode === 'jump' && dy < -14) {
          this.jumpQueued = true;
        }
      }
      this.lastPtr = p;
    }, { passive: false });

    const onUp = (e) => {
      if (e.pointerId !== this.activePointerId) return;
      this.dragging = false;
      this.activePointerId = null;
      this.lastPtr = null;
      this.pendingDx = 0;
      this.pendingDy = 0;
    };
    c.addEventListener('pointerup', onUp);
    c.addEventListener('pointercancel', onUp);

    // 데스크톱 키보드 지원 (방향키 / WASD / 스페이스)
    window.addEventListener('keydown', (e) => {
      if (!this.running || this.cleared) return;
      if (['ArrowLeft', 'a', 'A'].includes(e.key)) { this.pad.left = true; this.hasMovedOnce = true; }
      if (['ArrowRight', 'd', 'D'].includes(e.key)) { this.pad.right = true; this.hasMovedOnce = true; }
      if (['ArrowUp', 'w', 'W', ' '].includes(e.key)) {
        if (this.map && this.map.mode === 'jump') this.jumpQueued = true;
        this.pad.up = true;
        this.hasMovedOnce = true;
      }
      if (['ArrowDown', 's', 'S'].includes(e.key)) { this.pad.down = true; this.hasMovedOnce = true; }
    });
    window.addEventListener('keyup', (e) => {
      if (['ArrowLeft', 'a', 'A'].includes(e.key)) this.pad.left = false;
      if (['ArrowRight', 'd', 'D'].includes(e.key)) this.pad.right = false;
      if (['ArrowUp', 'w', 'W', ' '].includes(e.key)) this.pad.up = false;
      if (['ArrowDown', 's', 'S'].includes(e.key)) this.pad.down = false;
    });
  }

  load(map) {
    this.map = map;
    this.tries = 1;
    this.elapsedMs = 0;
    this.time = 0;
    this.cleared = false;
    this.hasMovedOnce = false;
    this.particles = [];
    this.trail = [];
    this.bullets = [];
    this.shake = 0;
    this.collectedIds = new Set();
    this.unlockedDoors = false;
    this.activeCheckpointId = null;
    this.hasShield = false;
    this.portalCd = 0;
    this.pad = { left: false, right: false, up: false, down: false, jump: false };
    this.jumpQueued = false;

    const st = (map && map.start) || { x: 54, y: 590 };
    this.spawn = { x: st.x, y: st.y };
    this._resetRuntimeEntities();
    this._resetPlayer(false);
    this._resizeCanvas();
    this._emitHud();
  }

  restartAll() {
    if (!this.map) return;
    this.load(this.map);
    sfx.tap();
  }

  _resetRuntimeEntities() {
    this.followPos.clear();
    this.turretCd.clear();
    this.bullets = [];
    this.prevWallRects.clear();
    for (const o of (this.map && this.map.obstacles) || []) {
      if (o.pattern === 'follow') this.followPos.set(o.id, { x: o.x, y: o.y });
      if (o.type === 'turret') this.turretCd.set(o.id, 0.8 + (o.phase || 0) * 0.25);
    }
    for (const w of (this.map && this.map.walls) || []) {
      this.prevWallRects.set(w.id, getWallRect(w, this.time));
    }
  }

  _resetPlayer(fromHit) {
    this.player.x = clamp(this.spawn.x, MARGIN_L + PLAYER_WALL_R, MARGIN_R - PLAYER_WALL_R);
    this.player.y = clamp(this.spawn.y, MARGIN_T + PLAYER_WALL_R, MARGIN_B - PLAYER_WALL_R);
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.onGround = false;
    this.player.coyote = 0;
    this.pendingDx = 0;
    this.pendingDy = 0;
    this.bullets = [];
    // 추격 장애물 원위치
    for (const o of (this.map && this.map.obstacles) || []) {
      if (o.pattern === 'follow') this.followPos.set(o.id, { x: o.x, y: o.y });
    }
    if (fromHit) {
      this.dragging = false;
      this.activePointerId = null;
      this.lastPtr = null;
      this.hurtTimer = 0.45;
      this.graceTimer = 0.4;
      this.trail = [];
      if (this.map && this.map.winRule === 'survive') {
        this.elapsedMs = 0;
      }
    } else {
      this.hurtTimer = 0;
      this.graceTimer = 0.25;
    }
  }

  _getCoinCounts() {
    const coins = ((this.map && this.map.gimmicks) || []).filter((g) => g.type === 'coin');
    const got = coins.filter((c) => this.collectedIds.has(c.id)).length;
    return { got, total: coins.length };
  }

  _emitHud() {
    const coins = this._getCoinCounts();
    const winRule = (this.map && this.map.winRule) || 'boss';
    const surviveSec = Number(this.map && this.map.surviveSec) || 15;
    this.onHud({
      tries: this.tries,
      elapsedMs: this.elapsedMs,
      started: this.hasMovedOnce,
      coinsGot: coins.got,
      coinsTotal: coins.total,
      hasShield: this.hasShield,
      winRule,
      surviveLeft: Math.max(0, surviveSec - this.elapsedMs / 1000)
    });
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.lastFrame = performance.now();
    const tick = (now) => {
      if (!this.running) return;
      const dt = Math.min(0.04, Math.max(0.001, (now - this.lastFrame) / 1000));
      this.lastFrame = now;
      this._update(dt);
      this._render();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  stop() {
    this.running = false;
    this.dragging = false;
    this.activePointerId = null;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
  }

  _spawnBurst(x, y, type) {
    const palette = {
      bomb: ['#ff7a45', '#ffca28', '#3f352e', '#d83b2d'],
      clear: ['#ffca28', '#ff7a45', '#6fae2c', '#4f95d9', '#ff8fa8'],
      coin: ['#ffd43b', '#fff5b8', '#ff9f43'],
      portal: ['#3b9eff', '#ff8c38', '#a259ff'],
      shield: ['#38bdf8', '#bae6fd', '#ffffff'],
      spike: ['#e65a44', '#ffca28', '#fbf3dd']
    };
    const colors = palette[type] || palette.spike;
    const count = type === 'clear' ? 44 : type === 'bomb' ? 22 : 13;
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const spd = type === 'clear' ? 80 + Math.random() * 175 : 45 + Math.random() * 110;
      this.particles.push({
        x, y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - (type === 'clear' ? 65 : 12),
        r: type === 'clear' ? 4.5 + Math.random() * 3.5 : 3 + Math.random() * 3.8,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 10,
        color: colors[i % colors.length],
        shape: type === 'clear' ? 'confetti' : type === 'coin' || type === 'spike' ? 'star' : 'dot',
        life: type === 'clear' ? 1.2 + Math.random() * 0.6 : 0.4 + Math.random() * 0.22,
        maxLife: type === 'clear' ? 1.6 : 0.55
      });
    }
  }

  // 현재 활성 충돌 벽 목록 (일반/특수 벽 + 잠긴 문)
  _getActiveSolids() {
    const list = [];
    for (const w of this.map.walls || []) {
      if (!isWallSolidAt(w, this.time)) continue;
      const r = getWallRect(w, this.time);
      list.push({ id: w.id, x: r.x, y: r.y, w: r.w, h: r.h, kind: w.kind || 'solid' });
    }
    if (!this.unlockedDoors) {
      for (const g of this.map.gimmicks || []) {
        if (g.type === 'door') {
          const dw = g.w || 26;
          const dh = g.h || 54;
          list.push({ id: g.id, x: g.x - dw / 2, y: g.y - dh / 2, w: dw, h: dh, kind: 'door' });
        }
      }
    }
    return list;
  }

  _triggerClear() {
    if (this.cleared) return;
    this.cleared = true;
    this.dragging = false;
    this.activePointerId = null;
    sfx.clear();
    if (navigator.vibrate) navigator.vibrate([30, 40, 60]);
    this._spawnBurst(this.player.x, this.player.y, 'clear');
    this.onClear({ elapsedMs: this.elapsedMs, tries: this.tries });
  }

  _triggerHit(type) {
    if (this.graceTimer > 0 || this.cleared) return false;
    if (this.hasShield) {
      this.hasShield = false;
      this.graceTimer = 0.9;
      this.hurtTimer = 0.5;
      this.shake = 5;
      sfx.shieldBreak();
      this._spawnBurst(this.player.x, this.player.y, 'shield');
      this.onBanner('방패가 막아줬어요!');
      this._emitHud();
      return false;
    }
    this.tries += 1;
    this.shake = type === 'bomb' ? 10 : 6;
    this._spawnBurst(this.player.x, this.player.y, type === 'bomb' ? 'bomb' : 'spike');
    if (type === 'bomb') sfx.hitBomb();
    else sfx.hitSpike();
    if (navigator.vibrate) navigator.vibrate(type === 'bomb' ? 65 : 35);
    this.onHit(type);
    this._resetPlayer(true);
    this._emitHud();
    return true;
  }

  _moveSubstepped(dx, dy, solids, mode) {
    const dist = Math.hypot(dx, dy);
    if (dist < 0.001) return;
    const maxDist = mode === 'drag' ? 64 : 40;
    const sc = dist > maxDist ? maxDist / dist : 1;
    const tx = dx * sc;
    const ty = dy * sc;
    const steps = Math.max(1, Math.ceil(Math.hypot(tx, ty) / 3));
    const sx = tx / steps;
    const sy = ty / steps;

    let hitWallKind = null;
    for (let i = 0; i < steps; i++) {
      // X
      const nx = clamp(this.player.x + sx, MARGIN_L + PLAYER_WALL_R, MARGIN_R - PLAYER_WALL_R);
      let blockedX = false;
      for (const s of solids) {
        if (circleRectOverlap(nx, this.player.y, PLAYER_WALL_R, s)) {
          blockedX = true;
          hitWallKind = s.kind;
          break;
        }
      }
      if (!blockedX) {
        this.player.x = nx;
      } else if (mode === 'space') {
        this.player.vx *= -0.78;
      } else if (mode === 'jump') {
        this.player.vx = 0;
      }

      // Y
      const ny = clamp(this.player.y + sy, MARGIN_T + PLAYER_WALL_R, MARGIN_B - PLAYER_WALL_R);
      let blockedY = false;
      let landedSolid = null;
      for (const s of solids) {
        if (circleRectOverlap(this.player.x, ny, PLAYER_WALL_R, s)) {
          blockedY = true;
          hitWallKind = s.kind;
          if (sy > 0) landedSolid = s;
          break;
        }
      }
      if (!blockedY) {
        this.player.y = ny;
        if (ny >= MARGIN_B - PLAYER_WALL_R - 0.1 && sy >= 0) {
          this.player.onGround = true;
          this.player.vy = 0;
        }
      } else {
        if (mode === 'jump') {
          if (sy > 0) {
            if (landedSolid && landedSolid.kind === 'bounce') {
              this.player.vy = -520;
              this.player.onGround = false;
              sfx.spring();
            } else {
              this.player.vy = 0;
              this.player.onGround = true;
              this._standingWallId = landedSolid ? landedSolid.id : null;
              this._standingWallKind = landedSolid ? landedSolid.kind : 'solid';
            }
          } else if (sy < 0) {
            this.player.vy = 0;
          }
        } else if (mode === 'space') {
          this.player.vy *= hitWallKind === 'bounce' ? -1.12 : -0.78;
        }
      }

      if (this._checkGimmicksAndHazards()) return;
    }
  }

  _getBossPos() {
    const boss = this.map.boss;
    if (!boss) return null;
    if (boss.pattern && boss.pattern !== 'none') {
      return getObstaclePos(boss, this.time);
    }
    return { x: boss.x, y: boss.y };
  }

  _checkGimmicksAndHazards() {
    if (!this.map || this.cleared) return false;
    const winRule = this.map.winRule || 'boss';

    // 1. 기믹 체크 (코인, 열쇠, 체크포인트, 방패, 포탈, 스프링, 바람)
    for (const g of this.map.gimmicks || []) {
      if (this.collectedIds.has(g.id)) continue;
      const d = Math.hypot(this.player.x - g.x, this.player.y - g.y);

      if (g.type === 'coin' && d < PLAYER_WALL_R + 13) {
        this.collectedIds.add(g.id);
        sfx.coin();
        this._spawnBurst(g.x, g.y, 'coin');
        this._emitHud();
        const c = this._getCoinCounts();
        if (winRule === 'coins' && c.total > 0 && c.got >= c.total) {
          this._triggerClear();
          return true;
        }
      } else if (g.type === 'key' && d < PLAYER_WALL_R + 15) {
        this.collectedIds.add(g.id);
        this.unlockedDoors = true;
        sfx.unlock();
        this._spawnBurst(g.x, g.y, 'coin');
        this.onBanner('열쇠 획득! 잠긴 문이 열렸어요');
      } else if (g.type === 'shield' && d < PLAYER_WALL_R + 14) {
        this.collectedIds.add(g.id);
        this.hasShield = true;
        sfx.shield();
        this._spawnBurst(g.x, g.y, 'shield');
        this.onBanner('보호 방패 장착!');
        this._emitHud();
      } else if (g.type === 'checkpoint' && d < PLAYER_WALL_R + 16 && this.activeCheckpointId !== g.id) {
        this.activeCheckpointId = g.id;
        this.spawn = { x: g.x, y: g.y };
        sfx.checkpoint();
        this._spawnBurst(g.x, g.y, 'shield');
        this.onBanner('체크포인트 저장!');
      } else if (g.type === 'portal' && this.portalCd <= 0 && d < PLAYER_WALL_R + 14) {
        const pair = g.pair || 0;
        const mates = (this.map.gimmicks || []).filter((m) => m.type === 'portal' && (m.pair || 0) === pair && m.id !== g.id);
        if (mates.length > 0) {
          const dst = mates[0];
          this.player.x = clamp(dst.x, MARGIN_L + PLAYER_WALL_R, MARGIN_R - PLAYER_WALL_R);
          this.player.y = clamp(dst.y, MARGIN_T + PLAYER_WALL_R, MARGIN_B - PLAYER_WALL_R);
          this.portalCd = 0.6;
          this.pendingDx = 0;
          this.pendingDy = 0;
          sfx.portal();
          this._spawnBurst(g.x, g.y, 'portal');
          this._spawnBurst(dst.x, dst.y, 'portal');
        }
      } else if (g.type === 'spring' && d < PLAYER_WALL_R + 15 && this.springAnim <= 0) {
        this.springActiveId = g.id;
        this.springAnim = 0.22;
        sfx.spring();
        if (this.map.mode === 'jump') {
          this.player.vy = -590;
          this.player.onGround = false;
        } else if (this.map.mode === 'space') {
          this.player.vy = -340;
        } else {
          this.pendingDy -= 95;
        }
      } else if (g.type === 'boost' && d < PLAYER_WALL_R + 16) {
        const dir = g.dir || 0;
        const bx = dir === 1 ? 1 : dir === 3 ? -1 : 0;
        const by = dir === 2 ? 1 : dir === 0 ? -1 : 0;
        if (this.map.mode === 'drag') {
          this.player.x = clamp(this.player.x + bx * 5.2, MARGIN_L + PLAYER_WALL_R, MARGIN_R - PLAYER_WALL_R);
          this.player.y = clamp(this.player.y + by * 5.2, MARGIN_T + PLAYER_WALL_R, MARGIN_B - PLAYER_WALL_R);
        } else {
          this.player.vx += bx * 32;
          this.player.vy += by * 32;
        }
      }
    }

    // 2. 보스 클리어 체크
    if (winRule === 'boss' || (winRule === 'coins' && this._getCoinCounts().total === 0)) {
      const boss = this.map.boss;
      if (boss) {
        const bp = this._getBossPos();
        const br = (boss.r || 28) * 0.96;
        if (Math.hypot(this.player.x - bp.x, this.player.y - bp.y) <= PLAYER_WALL_R + br) {
          this._triggerClear();
          return true;
        }
      }
    }

    if (this.graceTimer > 0) return false;

    // 3. 장애물 충돌 체크
    for (const obs of this.map.obstacles || []) {
      const pos = getObstaclePos(obs, this.time, this.followPos.get(obs.id));
      const hitR = (obs.size || 17) * (obs.type === 'spike' ? 0.64 : obs.type === 'turret' ? 0.72 : 0.75);
      if (Math.hypot(this.player.x - pos.x, this.player.y - pos.y) < PLAYER_HIT_R + hitR) {
        return this._triggerHit(obs.type);
      }
    }

    // 4. 대포 총알 충돌 체크
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      if (Math.hypot(this.player.x - b.x, this.player.y - b.y) < PLAYER_HIT_R + (b.r || 6)) {
        this.bullets.splice(i, 1);
        return this._triggerHit('bomb');
      }
    }

    return false;
  }

  _updateTurretsAndFollowers(dt, solids) {
    for (const obs of this.map.obstacles || []) {
      // 추격 패턴 장애물
      if (obs.pattern === 'follow') {
        const cur = this.followPos.get(obs.id) || { x: obs.x, y: obs.y };
        const range = Math.max(48, obs.range || 90);
        const dp = Math.hypot(this.player.x - cur.x, this.player.y - cur.y);
        const spd = Math.abs(Number(obs.speed) || 1.8) * 34;
        if (dp < range * 1.4 && dp > 1) {
          cur.x += ((this.player.x - cur.x) / dp) * spd * dt;
          cur.y += ((this.player.y - cur.y) / dp) * spd * dt;
        } else {
          const dh = Math.hypot(obs.x - cur.x, obs.y - cur.y);
          if (dh > 1) {
            cur.x += ((obs.x - cur.x) / dh) * spd * 0.6 * dt;
            cur.y += ((obs.y - cur.y) / dh) * spd * 0.6 * dt;
          }
        }
        cur.x = clamp(cur.x, MARGIN_L + 12, MARGIN_R - 12);
        cur.y = clamp(cur.y, MARGIN_T + 12, MARGIN_B - 12);
        this.followPos.set(obs.id, cur);
      }

      // 대포 발사
      if (obs.type === 'turret') {
        let cd = (this.turretCd.get(obs.id) ?? 1.0) - dt;
        if (cd <= 0) {
          const pos = getObstaclePos(obs, this.time, this.followPos.get(obs.id));
          const ang = obs.pattern === 'follow'
            ? Math.atan2(this.player.y - pos.y, this.player.x - pos.x)
            : ((obs.dir || 0) * Math.PI / 2 - Math.PI / 2);
          const bSpd = 125 + Math.abs(Number(obs.speed) || 1.8) * 35;
          this.bullets.push({
            x: pos.x + Math.cos(ang) * ((obs.size || 17) + 6),
            y: pos.y + Math.sin(ang) * ((obs.size || 17) + 6),
            vx: Math.cos(ang) * bSpd,
            vy: Math.sin(ang) * bSpd,
            r: 5.5,
            life: 4.5
          });
          sfx.shoot();
          cd = Math.max(0.55, 2.3 - Math.abs(Number(obs.speed) || 1.8) * 0.32);
        }
        this.turretCd.set(obs.id, cd);
      }
    }

    // 탄알 이동 및 벽 충돌 소멸
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.life -= dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.life <= 0 || b.x < MARGIN_L || b.x > MARGIN_R || b.y < MARGIN_T || b.y > MARGIN_B) {
        this.bullets.splice(i, 1);
        continue;
      }
      let hitSolid = false;
      for (const s of solids) {
        if (circleRectOverlap(b.x, b.y, b.r, s)) {
          hitSolid = true;
          break;
        }
      }
      if (hitSolid) this.bullets.splice(i, 1);
    }
  }

  _update(dt) {
    if (!this.map) return;
    this.time += dt;
    if (this.hurtTimer > 0) this.hurtTimer = Math.max(0, this.hurtTimer - dt);
    if (this.graceTimer > 0) this.graceTimer = Math.max(0, this.graceTimer - dt);
    if (this.portalCd > 0) this.portalCd = Math.max(0, this.portalCd - dt);
    if (this.springAnim > 0) this.springAnim = Math.max(0, this.springAnim - dt);
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 28);

    const solids = this._getActiveSolids();
    const mode = this.map.mode || 'drag';

    if (!this.cleared) {
      if (this.hasMovedOnce) {
        this.elapsedMs += dt * 1000;
        if (this.map.winRule === 'survive') {
          const goal = Number(this.map.surviveSec) || 15;
          if (this.elapsedMs / 1000 >= goal) {
            this._triggerClear();
          }
        }
      }

      this._updateTurretsAndFollowers(dt, solids);

      if (mode === 'drag') {
        let dx = this.pendingDx;
        let dy = this.pendingDy;
        this.pendingDx = 0;
        this.pendingDy = 0;
        // 키보드 보조
        const kspd = 240 * dt;
        if (this.pad.left) dx -= kspd;
        if (this.pad.right) dx += kspd;
        if (this.pad.up) dy -= kspd;
        if (this.pad.down) dy += kspd;

        const px = this.player.x;
        const py = this.player.y;
        this._moveSubstepped(dx, dy, solids, 'drag');
        this.player.vx = this.player.x - px;
        this.player.vy = this.player.y - py;
      } else if (mode === 'jump') {
        // 움직이는 발판 탑승 보정
        if (this.player.onGround && this._standingWallId) {
          const w = (this.map.walls || []).find((it) => it.id === this._standingWallId);
          const prev = this.prevWallRects.get(this._standingWallId);
          if (w && prev) {
            const cur = getWallRect(w, this.time);
            this.player.x = clamp(this.player.x + (cur.x - prev.x), MARGIN_L + PLAYER_WALL_R, MARGIN_R - PLAYER_WALL_R);
            this.player.y = clamp(this.player.y + (cur.y - prev.y), MARGIN_T + PLAYER_WALL_R, MARGIN_B - PLAYER_WALL_R);
          }
        }

        const dir = (this.pad.right ? 1 : 0) - (this.pad.left ? 1 : 0);
        const dragBoost = this.pendingDx * 14;
        this.pendingDx = 0;
        this.pendingDy = 0;
        const isIce = this.player.onGround && this._standingWallKind === 'ice';
        const accel = isIce ? 0.1 : 0.35;
        const targetVx = dir * 215 + clamp(dragBoost, -230, 230);
        this.player.vx += (targetVx - this.player.vx) * accel;

        if (this.player.onGround) this.player.coyote = 0.11;
        else this.player.coyote = Math.max(0, this.player.coyote - dt);

        if (this.jumpQueued && this.player.coyote > 0) {
          this.player.vy = -445;
          this.player.onGround = false;
          this.player.coyote = 0;
          this._standingWallId = null;
          sfx.jump();
        }
        this.jumpQueued = false;

        this.player.vy = Math.min(640, this.player.vy + 1060 * dt);
        this.player.onGround = false;
        this._standingWallId = null;
        this._moveSubstepped(this.player.vx * dt, this.player.vy * dt, solids, 'jump');
      } else {
        // 우주 무중력 관성 모드
        const thrustX = this.pendingDx * 16 + ((this.pad.right ? 1 : 0) - (this.pad.left ? 1 : 0)) * 420 * dt;
        const thrustY = this.pendingDy * 16 + ((this.pad.down ? 1 : 0) - (this.pad.up ? 1 : 0)) * 420 * dt;
        this.pendingDx = 0;
        this.pendingDy = 0;
        this.player.vx = clamp((this.player.vx + thrustX) * 0.975, -340, 340);
        this.player.vy = clamp((this.player.vy + thrustY) * 0.975, -340, 340);
        this._moveSubstepped(this.player.vx * dt, this.player.vy * dt, solids, 'space');
      }

      if (!this.cleared) {
        this._checkGimmicksAndHazards();
      }

      if (Math.hypot(this.player.vx, this.player.vy) > 1.3) {
        this.trail.push({ x: this.player.x, y: this.player.y, life: 0.36 });
        if (this.trail.length > 22) this.trail.shift();
      }

      this._emitHud();
    }

    // 움직이는 발판 이전 위치 저장
    for (const w of this.map.walls || []) {
      this.prevWallRects.set(w.id, getWallRect(w, this.time));
    }

    for (let i = this.trail.length - 1; i >= 0; i--) {
      this.trail[i].life -= dt;
      if (this.trail[i].life <= 0) this.trail.splice(i, 1);
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += (p.shape === 'confetti' ? 210 : 85) * dt;
      p.rot += p.vrot * dt;
    }
  }

  _render() {
    if (!this.map) return;
    const ctx = this.ctx;
    const themeId = this.map.paper || 'white';
    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    if (this.shake > 0.2) {
      ctx.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
    }

    drawPaperBase(ctx, { themeId, showGrid: false });

    // 벽 & 발판
    (this.map.walls || []).forEach((w, i) => {
      drawWall(ctx, w, i, { themeId, t: this.time, editorMode: false });
    });

    // 장애물 궤적 점선
    (this.map.obstacles || []).forEach((o) => drawObstacleTrack(ctx, o, { themeId }));

    // 기믹 (포탈, 스프링, 코인, 열쇠, 문, 체크포인트, 바람, 방패)
    (this.map.gimmicks || []).forEach((g) => {
      if (g.type === 'door' && this.unlockedDoors) return;
      drawGimmick(ctx, g, this.time, {
        themeId,
        collected: this.collectedIds.has(g.id),
        active: (g.type === 'checkpoint' && this.activeCheckpointId === g.id)
          || (g.type === 'spring' && this.springActiveId === g.id && this.springAnim > 0)
      });
    });

    // 시작점
    if (this.map.start) drawStartFlag(ctx, this.map.start, false, themeId);

    // 연필 흔적
    if (this.trail.length > 1) {
      ctx.save();
      ctx.lineCap = 'round';
      for (let i = 1; i < this.trail.length; i++) {
        const a = this.trail[i - 1];
        const b = this.trail[i];
        ctx.strokeStyle = `rgba(79, 149, 217, ${Math.max(0, a.life) * 0.55})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 장애물 + 대포
    (this.map.obstacles || []).forEach((o) => {
      const rp = this.followPos.get(o.id) || null;
      let aimAngle = null;
      if (o.type === 'turret' && o.pattern === 'follow') {
        const pos = getObstaclePos(o, this.time, rp);
        aimAngle = Math.atan2(this.player.y - pos.y, this.player.x - pos.x);
      }
      drawObstacle(ctx, o, this.time, { themeId, editorMode: false, runtimePos: rp, aimAngle });
    });

    // 대포 총알
    for (const b of this.bullets) drawBullet(ctx, b, themeId);

    // 보스
    const winRule = this.map.winRule || 'boss';
    if (this.map.boss && winRule !== 'survive') {
      const bp = this._getBossPos();
      const nearBoss = Math.hypot(this.player.x - bp.x, this.player.y - bp.y) < 150;
      drawBoss(ctx, this.map.boss, this.time, { themeId, highlight: nearBoss, posOverride: bp });
    }

    // 함께 접속한 친구들
    for (const peer of this.peers) {
      drawPeerAvatar(ctx, peer, this.time, themeId);
    }

    // 주인공
    drawPlayer(ctx, this.player.x, this.player.y, this.time, {
      dragging: this.dragging,
      hurt: this.hurtTimer,
      vx: this.player.vx,
      hasShield: this.hasShield,
      themeId
    });

    // 내 말풍선 이모티콘
    if (this.myEmote && Date.now() - this.myEmoteAt < 3800) {
      drawSpeechBubble(ctx, this.player.x, this.player.y, this.myEmote, this.time);
    }

    drawParticles(ctx, this.particles);

    ctx.restore();
  }
}
