// 종이게임 60fps 플레이 엔진 (모바일 손가락 드래그 + 벽 슬라이딩 서브스텝 충돌)

import {
  PAPER_W, PAPER_H, MARGIN_L, MARGIN_R, MARGIN_T, MARGIN_B,
  drawPaperBase, drawWall, drawObstacleTrack, drawObstacle,
  drawStartFlag, drawBoss, drawPlayer, drawParticles, getObstaclePos
} from './sketch.js?v=1.2';
import { sfx } from './sfx.js';

const PLAYER_WALL_R = 13.5;
const PLAYER_HIT_R = 10.5;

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
  constructor(canvas, { onHud, onHit, onClear } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.onHud = onHud || (() => {});
    this.onHit = onHit || (() => {});
    this.onClear = onClear || (() => {});

    this.map = null;
    this.rafId = 0;
    this.running = false;
    this.cleared = false;

    this.time = 0;
    this.lastFrame = 0;
    this.elapsedMs = 0;
    this.tries = 1;

    this.player = { x: 60, y: 520, vx: 0, vy: 0 };
    this.hurtTimer = 0;
    this.graceTimer = 0;

    this.dragging = false;
    this.activePointerId = null;
    this.lastPtr = null;
    this.pendingDx = 0;
    this.pendingDy = 0;
    this.hasMovedOnce = false;

    this.trail = [];
    this.particles = [];
    this.shake = 0;

    this._bindInput();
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

  _bindInput() {
    const c = this.canvas;

    this._onDown = (e) => {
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
      this.onHud({ tries: this.tries, elapsedMs: this.elapsedMs, started: true });
    };

    this._onMove = (e) => {
      if (!this.dragging || e.pointerId !== this.activePointerId || !this.running || this.cleared) return;
      e.preventDefault();
      const p = this._toPaperCoords(e.clientX, e.clientY);
      if (this.lastPtr) {
        this.pendingDx += p.x - this.lastPtr.x;
        this.pendingDy += p.y - this.lastPtr.y;
      }
      this.lastPtr = p;
    };

    this._onUp = (e) => {
      if (e.pointerId !== this.activePointerId) return;
      this.dragging = false;
      this.activePointerId = null;
      this.lastPtr = null;
      this.pendingDx = 0;
      this.pendingDy = 0;
    };

    c.addEventListener('pointerdown', this._onDown, { passive: false });
    c.addEventListener('pointermove', this._onMove, { passive: false });
    c.addEventListener('pointerup', this._onUp);
    c.addEventListener('pointercancel', this._onUp);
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
    this.shake = 0;
    this._resetPlayer(false);
    this._resizeCanvas();
    this.onHud({ tries: this.tries, elapsedMs: 0, started: false });
  }

  restartAll() {
    if (!this.map) return;
    this.tries = 1;
    this.elapsedMs = 0;
    this.cleared = false;
    this.particles = [];
    this.trail = [];
    this._resetPlayer(false);
    this.onHud({ tries: this.tries, elapsedMs: 0, started: this.hasMovedOnce });
    sfx.tap();
  }

  _resetPlayer(fromHit) {
    const st = (this.map && this.map.start) || { x: 60, y: 520 };
    this.player.x = clamp(st.x, MARGIN_L + PLAYER_WALL_R, MARGIN_R - PLAYER_WALL_R);
    this.player.y = clamp(st.y, MARGIN_T + PLAYER_WALL_R, MARGIN_B - PLAYER_WALL_R);
    this.player.vx = 0;
    this.player.vy = 0;
    this.pendingDx = 0;
    this.pendingDy = 0;
    if (fromHit) {
      this.dragging = false;
      this.activePointerId = null;
      this.lastPtr = null;
      this.hurtTimer = 0.45;
      this.graceTimer = 0.25;
      this.trail = [];
    } else {
      this.hurtTimer = 0;
      this.graceTimer = 0.2;
    }
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.lastFrame = performance.now();
    const tick = (now) => {
      if (!this.running) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrame) / 1000));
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
    const colors = type === 'bomb'
      ? ['#ff7a45', '#ffca28', '#3f352e', '#d83b2d']
      : type === 'clear'
        ? ['#ffca28', '#ff7a45', '#6fae2c', '#4f95d9', '#ff8fa8']
        : ['#e65a44', '#ffca28', '#fbf3dd'];
    const count = type === 'clear' ? 42 : type === 'bomb' ? 22 : 14;
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const spd = type === 'clear' ? 75 + Math.random() * 170 : 50 + Math.random() * 120;
      this.particles.push({
        x, y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - (type === 'clear' ? 60 : 15),
        r: type === 'clear' ? 4.5 + Math.random() * 3.5 : 3.5 + Math.random() * 4,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 10,
        color: colors[i % colors.length],
        shape: type === 'clear' ? 'confetti' : type === 'spike' ? 'star' : 'dot',
        life: type === 'clear' ? 1.2 + Math.random() * 0.6 : 0.42 + Math.random() * 0.2,
        maxLife: type === 'clear' ? 1.6 : 0.55
      });
    }
  }

  _moveSubstepped(dx, dy) {
    const walls = this.map.walls || [];
    const dist = Math.hypot(dx, dy);
    if (dist < 0.001) {
      this.player.vx *= 0.7;
      this.player.vy *= 0.7;
      return;
    }
    // 1프레임 최대 이동량 제한 (빠른 스와이프도 부드럽고 안전하게)
    const maxStepDist = 64;
    const scale = dist > maxStepDist ? maxStepDist / dist : 1;
    const tx = dx * scale;
    const ty = dy * scale;
    const steps = Math.max(1, Math.ceil(Math.hypot(tx, ty) / 3));
    const sx = tx / steps;
    const sy = ty / steps;

    const prevX = this.player.x;
    const prevY = this.player.y;

    for (let i = 0; i < steps; i++) {
      // X축 이동 후 벽 충돌 확인
      const nx = clamp(this.player.x + sx, MARGIN_L + PLAYER_WALL_R, MARGIN_R - PLAYER_WALL_R);
      let hitX = false;
      for (const w of walls) {
        if (circleRectOverlap(nx, this.player.y, PLAYER_WALL_R, w)) {
          hitX = true;
          break;
        }
      }
      if (!hitX) this.player.x = nx;

      // Y축 이동 후 벽 충돌 확인
      const ny = clamp(this.player.y + sy, MARGIN_T + PLAYER_WALL_R, MARGIN_B - PLAYER_WALL_R);
      let hitY = false;
      for (const w of walls) {
        if (circleRectOverlap(this.player.x, ny, PLAYER_WALL_R, w)) {
          hitY = true;
          break;
        }
      }
      if (!hitY) this.player.y = ny;

      // 매 서브스텝마다 장애물/보스 판정 (뚫고 지나가기 방지)
      if (this._checkHazardsAndBoss()) return;
    }

    this.player.vx = this.player.x - prevX;
    this.player.vy = this.player.y - prevY;

    if (Math.hypot(this.player.vx, this.player.vy) > 1.2) {
      this.trail.push({ x: this.player.x, y: this.player.y, life: 0.42 });
      if (this.trail.length > 26) this.trail.shift();
    }
  }

  _checkHazardsAndBoss() {
    if (!this.map || this.cleared) return false;

    // 4층 보스 몸통 터치 체크
    const boss = this.map.boss;
    if (boss) {
      const br = (boss.r || 28) * 0.96;
      const d = Math.hypot(this.player.x - boss.x, this.player.y - boss.y);
      if (d <= PLAYER_WALL_R + br) {
        this.cleared = true;
        this.dragging = false;
        this.activePointerId = null;
        sfx.clear();
        if (navigator.vibrate) navigator.vibrate([30, 40, 60]);
        this._spawnBurst(boss.x, boss.y, 'clear');
        this.onClear({ elapsedMs: this.elapsedMs, tries: this.tries });
        return true;
      }
    }

    // 무적(리스폰 직후 아주 짧은 보호)
    if (this.graceTimer > 0) return false;

    // 가시·폭탄·움직이는 장애물 충돌 체크
    for (const obs of this.map.obstacles || []) {
      const pos = getObstaclePos(obs, this.time);
      const hitR = (obs.size || 17) * (obs.type === 'spike' ? 0.66 : 0.76);
      const d = Math.hypot(this.player.x - pos.x, this.player.y - pos.y);
      if (d < PLAYER_HIT_R + hitR) {
        this.tries += 1;
        this.shake = obs.type === 'bomb' ? 10 : 6;
        this._spawnBurst(this.player.x, this.player.y, obs.type === 'bomb' ? 'bomb' : 'spike');
        if (obs.type === 'bomb') sfx.hitBomb();
        else sfx.hitSpike();
        if (navigator.vibrate) navigator.vibrate(obs.type === 'bomb' ? 65 : 35);
        this.onHit(obs.type);
        this._resetPlayer(true);
        this.onHud({ tries: this.tries, elapsedMs: this.elapsedMs, started: this.hasMovedOnce });
        return true;
      }
    }
    return false;
  }

  _update(dt) {
    if (!this.map) return;
    this.time += dt;
    if (this.hurtTimer > 0) this.hurtTimer = Math.max(0, this.hurtTimer - dt);
    if (this.graceTimer > 0) this.graceTimer = Math.max(0, this.graceTimer - dt);
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 28);

    if (!this.cleared) {
      if (this.hasMovedOnce) {
        this.elapsedMs += dt * 1000;
      }
      const dx = this.pendingDx;
      const dy = this.pendingDy;
      this.pendingDx = 0;
      this.pendingDy = 0;
      this._moveSubstepped(dx, dy);
      if (!this.cleared) {
        this._checkHazardsAndBoss();
      }
      this.onHud({ tries: this.tries, elapsedMs: this.elapsedMs, started: this.hasMovedOnce });
    }

    // 연필 트레일 감쇠
    for (let i = this.trail.length - 1; i >= 0; i--) {
      this.trail[i].life -= dt;
      if (this.trail[i].life <= 0) this.trail.splice(i, 1);
    }

    // 파티클 업데이트
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += (p.shape === 'confetti' ? 210 : 90) * dt;
      p.rot += p.vrot * dt;
    }
  }

  _render() {
    if (!this.map) return;
    const ctx = this.ctx;
    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    if (this.shake > 0.2) {
      ctx.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
    }

    drawPaperBase(ctx, { showGrid: false });

    // 층 / 벽
    (this.map.walls || []).forEach((w, i) => drawWall(ctx, w, i, false));

    // 움직임 궤적 점선
    (this.map.obstacles || []).forEach((o) => drawObstacleTrack(ctx, o, false));

    // 시작점 깃발
    if (this.map.start) drawStartFlag(ctx, this.map.start, false);

    // 연필 이동 흔적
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

    // 장애물
    (this.map.obstacles || []).forEach((o) => drawObstacle(ctx, o, this.time, { editorMode: false }));

    // 4층 보스 (플레이어가 4층에 들어오면 강조 링)
    if (this.map.boss) {
      drawBoss(ctx, this.map.boss, this.time, { highlight: this.player.y < 165 });
    }

    // 주인공 캐릭터
    drawPlayer(ctx, this.player.x, this.player.y, this.time, {
      dragging: this.dragging,
      hurt: this.hurtTimer,
      vx: this.player.vx
    });

    // 파티클
    drawParticles(ctx, this.particles);

    ctx.restore();
  }
}
