// 종이게임 유니티/로블록스/스타 유즈맵급 2D 통합 게임 엔진
// - 물리 3종: 자유 끌기(drag) / 중력 점프(jump) / 우주 무중력(space)
// - 승리 규칙 4종: 보스 터치·격파(boss) / 코인 수집(coins) / 생존 버티기(survive) / 목표 처치(kill)
// - 스타 유즈맵 엔진: 적 소환기(spawner), 아군 기지(base), 아군 포탑(ally), 랜덤 타워 소환, 영웅 강화, 자동 사격 카이팅, 레이드 보스 HP, 바운드 폭발칸(pulse)

import {
  PAPER_W, PAPER_H, MARGIN_L, MARGIN_R, MARGIN_T, MARGIN_B,
  drawPaperBase, drawWall, getWallRect, isWallSolidAt,
  drawObstacleTrack, drawObstacle, drawBullet, drawGimmick,
  drawStartFlag, drawBoss, drawPlayer, drawSkillRing, drawParticles, getObstaclePos,
  drawPeerAvatar, drawSpeechBubble, drawEnemy, drawHeroShot
} from './sketch.js?v=2.18';
import { sfx } from './sfx.js?v=2.18';

const PLAYER_WALL_R = 13;
const PLAYER_HIT_R = 10;
// 물리는 항상 1초에 60번 계산 (120Hz 폰에서도 속도가 같도록)
const STEP = 1 / 60;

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
  constructor(canvas, { onHud, onHit, onBanner, onClear, onPushPeer, onSkill, onBossDamage, onRaidReset } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.onHud = onHud || (() => {});
    this.onHit = onHit || (() => {});
    this.onBanner = onBanner || (() => {});
    this.onClear = onClear || (() => {});
    this.onPushPeer = onPushPeer || (() => {});
    this.onSkill = onSkill || (() => {});
    this.onBossDamage = onBossDamage || (() => {});
    this.onRaidReset = onRaidReset || (() => {});

    this.map = null;
    this.rafId = 0;
    this.running = false;
    this.isPaused = () => false;
    this.acc = 0;
    this.cleared = false;

    this.time = 0;
    this.lastFrame = 0;
    this.elapsedMs = 0;
    this.tries = 1;

    this.player = { x: 54, y: 590, vx: 0, vy: 0, onGround: false, coyote: 0 };
    this.spawn = { x: 54, y: 590 };
    this.hasShield = false;
    this.unlockedDoors = false;
    this.collectedIds = new Set();
    this.activeCheckpointId = null;
    this.portalCd = 0;
    this.portalLockId = null;
    this.boostedNow = false;
    this.springActiveId = null;
    this.springAnim = 0;

    this.hurtTimer = 0;
    this.graceTimer = 0;
    this.shake = 0;

    // 입력 (캐릭터 터치 시 손가락 위쪽으로 떠서 가림 방지 + 더블탭/더블클릭 특기!)
    this.dragging = false;
    this.dragMode = 'delta';
    this.activePointerId = null;
    this.lastPtr = null;
    this.ptrDownPos = null;
    this.ptrDownAt = 0;
    this.ptrMovedDist = 0;
    this.lastTapAt = 0;
    this.lastTapPos = null;
    this.pendingDx = 0;
    this.pendingDy = 0;
    this.hasMovedOnce = false;
    this.pad = { left: false, right: false, up: false, down: false, jump: false };
    this.jumpQueued = false;

    // 오징어땅콩식 특기(분홍 테두리 + 빨간 점 터뜨리기) & 친구 밀기 물리
    this.myName = '';
    this.skillMaxCd = 4.0;
    this.skillCd = 0;
    this.knockVx = 0;
    this.knockVy = 0;
    this.skillRings = [];
    this.floatTexts = [];
    this.pushCd = new Map();

    // 동적 전투·유즈맵 런타임 상태
    this.followPos = new Map();
    this.turretCd = new Map();
    this.spawnerCd = new Map();
    this.allyCd = new Map();
    this.allyAim = new Map();
    this.bullets = [];
    this.heroShots = [];
    this.enemies = [];
    this.runtimeAllies = [];
    this.prevWallRects = new Map();

    this.baseHp = 10;
    this.baseMaxHp = 10;
    this.bossMaxHp = 1;
    this.bossHp = 1;
    this.bossDead = false;
    this.bossHitFlash = 0;
    this.bossGen = 1;
    this.bossKiller = '';
    this.isMultiRoom = false;
    this.isBossAuth = true;
    this.bossShotCd = 2.0;
    this.heroShotCd = 0;
    this.heroLv = 1;
    this.gold = 0;
    this.kills = 0;

    this.trail = [];
    this.particles = [];
    this.peers = [];
    this.myEmote = '';
    this.myEmoteAt = 0;

    this._bindInput();
  }

  setMyProfile(name) {
    this.myName = String(name || '').trim().slice(0, 12);
  }
  setMultiRoom(active, isBossAuth = true) {
    this.isMultiRoom = Boolean(active);
    this.isBossAuth = Boolean(isBossAuth);
  }
  setPeers(peers) { this.peers = Array.isArray(peers) ? peers : []; }
  setMyEmote(emoteId) { this.myEmote = emoteId || ''; this.myEmoteAt = emoteId ? Date.now() : 0; }
  getPlayerState() { return { x: this.player.x, y: this.player.y, cleared: this.cleared }; }

  isRaidBossMap() {
    return Boolean(this.map && this.map.boss && this._bossIsGoal());
  }

  _resolveBossMaxHp(map) {
    if (!map || !map.boss) return 1;
    const raw = Number(map.boss.hp) || 1;
    return raw > 1 ? raw : 6;
  }

  // 멀티플레이 방에서 동기화된 보스 HP·격파 상태 반영 (모든 플레이어가 정확히 같은 에너지와 죽는 순간을 공유!)
  applySyncedBossState(st) {
    if (!st || !this.isRaidBossMap()) return;
    if (st.mapId && this.map.id && st.mapId !== this.map.id) return;

    const maxHp = Math.max(1, Number(st.maxHp) || this.bossMaxHp || 1);
    this.bossMaxHp = maxHp;

    if (st.reset && (Number(st.gen) || 1) > this.bossGen) {
      this.bossGen = Number(st.gen) || (this.bossGen + 1);
      this.bossHp = maxHp;
      this.bossDead = false;
      this.bossHitFlash = 0;
      this.bossKiller = '';
      if (this.cleared) {
        this.cleared = false;
        this.elapsedMs = 0;
        this.tries = 1;
        this.bullets = [];
        this.heroShots = [];
        this.enemies = [];
        this._resetPlayer(false);
        this.onRaidReset();
      }
      this.onBanner(st.byName ? `${st.byName}님이 레이드를 다시 시작했어요!` : '보스 레이드 재시작!');
      this._emitHud();
      return;
    }

    if (Number(st.gen) && Number(st.gen) > this.bossGen) {
      this.bossGen = Number(st.gen);
    }

    const nextHp = clamp(Number(st.hp) || 0, 0, maxHp);
    if (nextHp < this.bossHp) {
      this.bossHitFlash = 0.14;
      const bp = this._getBossPos();
      const sx = st.x !== null && st.x !== undefined ? st.x : (bp ? bp.x : this.player.x);
      const sy = st.y !== null && st.y !== undefined ? st.y : (bp ? bp.y : this.player.y);
      this._spawnBurst(sx, sy, 'coin');
    }
    this.bossHp = nextHp;

    if ((st.dead || nextHp <= 0) && !this.bossDead) {
      this.bossHp = 0;
      this.bossDead = true;
      this.bossKiller = String(st.killerName || '');
      this._finishRaidBoss(this.bossKiller);
      return;
    }
    this._emitHud();
  }

  _finishRaidBoss(killerName = '') {
    this.bossHp = 0;
    this.bossDead = true;
    this.bossKiller = String(killerName || '');
    this.bullets = [];
    this.heroShots = [];
    this.shake = 9;
    const bp = this._getBossPos();
    if (bp) {
      this._spawnBurst(bp.x, bp.y, 'bomb');
      this._spawnBurst(bp.x, bp.y, 'clear');
      this.skillRings.push({ x: bp.x, y: bp.y, r0: 14, r1: 118, life: 0.45, maxLife: 0.45, color: '#ffca28', fill: '#ff7a45', lw: 6 });
      this.skillRings.push({ x: bp.x, y: bp.y, r0: 8, r1: 86, life: 0.36, maxLife: 0.36, color: '#ff4d8d', lw: 4 });
    }
    this.onBanner(killerName ? `${killerName}님의 결정타! 보스 격파!` : '보스 격파! 레이드 클리어!');
    this._emitHud();
    this._triggerClear({ killerName });
  }

  // 오징어땅콩 특기: 분홍 테두리 빨간 점이 톡! 터지며 주변 친구·적·총알을 강력하게 밀어냄 (+ 레이드 보스 타격)
  triggerSkill() {
    if (!this.map || !this.running || this.cleared) return false;
    if (this.skillCd > 0) {
      this.onBanner(`특기 충전 중 (${Math.ceil(this.skillCd)}초)`);
      return false;
    }

    this.skillCd = this.skillMaxCd;
    this.hasMovedOnce = true;
    this.shake = 5.5;
    sfx.skillPop();
    try { if (navigator.vibrate) navigator.vibrate(24); } catch {}

    const px = this.player.x;
    const py = this.player.y;
    const radius = 122;

    this.skillRings.push({ x: px + 14, y: py - 14, r0: 4, r1: 32, life: 0.24, maxLife: 0.24, color: '#ff1e42', lw: 4.5 });
    this.skillRings.push({ x: px, y: py, r0: 14, r1: radius, life: 0.38, maxLife: 0.38, color: '#ff4d8d', fill: '#ff7aa8', lw: 6 });
    this.skillRings.push({ x: px, y: py, r0: 10, r1: radius * 0.78, life: 0.32, maxLife: 0.32, color: '#ffca28', lw: 4 });
    this._spawnSkillBurst(px + 14, py - 14, 10);
    this._spawnSkillBurst(px, py, 16);

    let pushedFriends = 0;
    for (const peer of this.peers) {
      const dx = peer.x - px;
      const dy = peer.y - py;
      const d = Math.hypot(dx, dy);
      if (d <= radius) {
        const ux = d > 0.5 ? dx / d : Math.cos(Math.random() * Math.PI * 2);
        const uy = d > 0.5 ? dy / d : Math.sin(Math.random() * Math.PI * 2);
        const power = 320 * (1 - (d / radius) * 0.35);
        this.onPushPeer({ targetPid: peer.pid, vx: ux * power, vy: uy * power, kind: 'skill' });
        if (this.peerDrawPos && this.peerDrawPos.has(peer.pid)) {
          const dp = this.peerDrawPos.get(peer.pid);
          dp.x = clamp(dp.x + ux * 26, MARGIN_L + 16, MARGIN_R - 16);
          dp.y = clamp(dp.y + uy * 26, MARGIN_T + 16, MARGIN_B - 16);
        }
        pushedFriends += 1;
      }
    }

    for (const e of this.enemies) {
      const dx = e.x - px;
      const dy = e.y - py;
      const d = Math.hypot(dx, dy);
      if (d <= radius) {
        const ux = d > 0.5 ? dx / d : 0;
        const uy = d > 0.5 ? dy / d : -1;
        e.x = clamp(e.x + ux * 46, MARGIN_L + 14, MARGIN_R - 14);
        e.y = clamp(e.y + uy * 46, MARGIN_T + 14, MARGIN_B - 14);
        e.slow = Math.max(e.slow || 0, 1.4);
      }
    }
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      if (Math.hypot(this.bullets[i].x - px, this.bullets[i].y - py) <= radius) {
        this._spawnSkillBurst(this.bullets[i].x, this.bullets[i].y, 4);
        this.bullets.splice(i, 1);
      }
    }

    // 레이드 보스가 파동 범위 안에 있으면 특기 타격 (멀티플레이 동기화 포함)
    if (this.isRaidBossMap() && !this.bossDead && this.bossHp > 0) {
      const bp = this._getBossPos();
      const br = (this.map.boss.r || 28);
      if (bp && Math.hypot(bp.x - px, bp.y - py) <= radius + br) {
        this.bossHitFlash = 0.16;
        this._spawnBurst(bp.x, bp.y, 'coin');
        this.floatTexts.push({ x: bp.x, y: bp.y - br - 8, text: '-4 팡!', color: '#ff3b6b', life: 0.85, maxLife: 0.85 });
        const dmg = 4;
        const handled = this.isMultiRoom
          ? this.onBossDamage({ dmg, x: bp.x, y: bp.y, maxHp: this.bossMaxHp, curHp: this.bossHp })
          : false;
        if (!handled) {
          this.bossHp = Math.max(0, Math.round((this.bossHp - dmg) * 10) / 10);
          if (this.bossHp <= 0) this._finishRaidBoss(this.myName || '');
        }
      }
    }

    this.onSkill({ x: px, y: py });
    if (!this.cleared) {
      this.onBanner(pushedFriends > 0 ? `특기 팡! ${pushedFriends}명 밀치기!` : '특기 팡! 밀기 파동!');
    }
    this._emitHud();
    return true;
  }

  applyRemotePush({ vx = 0, vy = 0, byName = '친구', kind = 'bump' } = {}) {
    if (!this.map || !this.running || this.cleared) return;
    this.knockVx = clamp(this.knockVx + (Number(vx) || 0), -380, 380);
    this.knockVy = clamp(this.knockVy + (Number(vy) || 0), -380, 380);
    this.hasMovedOnce = true;
    this.shake = kind === 'skill' ? 5.0 : 3.0;
    if (kind === 'skill') {
      sfx.skillPop();
      this.skillRings.push({ x: this.player.x, y: this.player.y, r0: 10, r1: 52, life: 0.28, maxLife: 0.28, color: '#ff4d8d', lw: 4 });
      this._spawnSkillBurst(this.player.x, this.player.y, 10);
      this.onBanner(`${byName}님의 특기 밀기!`);
    } else {
      sfx.pushBump();
      this.skillRings.push({ x: this.player.x, y: this.player.y, r0: 8, r1: 36, life: 0.22, maxLife: 0.22, color: '#ffca28', lw: 3.5 });
      this._spawnBurst(this.player.x, this.player.y, 'coin');
      this.onBanner(`${byName}님이 밀었어요!`);
    }
    try { if (navigator.vibrate) navigator.vibrate(18); } catch {}
  }

  spawnRemoteSkill({ x, y } = {}) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    sfx.skillPop();
    this.skillRings.push({ x, y, r0: 14, r1: 118, life: 0.36, maxLife: 0.36, color: '#ff4d8d', fill: '#ff7aa8', lw: 5.5 });
    this.skillRings.push({ x, y, r0: 10, r1: 86, life: 0.30, maxLife: 0.30, color: '#ffca28', lw: 3.5 });
    this._spawnSkillBurst(x, y, 12);
  }

  _spawnSkillBurst(x, y, count = 12) {
    const colors = ['#ff1e42', '#ff4d8d', '#ff85b3', '#ffca28', '#ffffff'];
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + Math.random() * 0.45;
      const spd = 75 + Math.random() * 155;
      const life = 0.28 + Math.random() * 0.28;
      this.particles.push({
        x, y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 15,
        life, maxLife: life,
        color: colors[i % colors.length],
        size: 3.5 + Math.random() * 3.5,
        shape: i % 3 === 0 ? 'confetti' : 'dot',
        rot: Math.random() * 6,
        vrot: (Math.random() - 0.5) * 14
      });
    }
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
    if (key === 'jump' && pressed) { this.jumpQueued = true; this.hasMovedOnce = true; }
    if (pressed) this.hasMovedOnce = true;
    this.pad[key] = pressed;
  }

  // 인게임 랜덤 타워 소환 (스타 랜덤 타워 디펜스!)
  summonRandomTower() {
    if (!this.map || this.cleared) return false;
    const cost = 10;
    if (this.gold < cost) {
      this.onBanner(`골드 부족! (${this.gold}/${cost}G)`);
      return false;
    }
    if (this.runtimeAllies.length >= 16) {
      this.onBanner('포탑은 최대 16개까지 설치할 수 있어요!');
      return false;
    }
    this.gold -= cost;
    this.hasMovedOnce = true;
    const pair = Math.floor(Math.random() * 4);
    const names = ['일반 연필포탑', '황금 연사포탑', '보라 3갈래포탑', '하늘 빙결포탑'];
    const id = `rt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
    this.runtimeAllies.push({
      id,
      type: 'ally',
      x: clamp(this.player.x, MARGIN_L + 22, MARGIN_R - 22),
      y: clamp(this.player.y, MARGIN_T + 22, MARGIN_B - 22),
      pair,
      size: 16
    });
    this.allyCd.set(id, 0.2);
    sfx.place();
    this._spawnBurst(this.player.x, this.player.y, 'coin');
    this.onBanner(`${names[pair]} 소환!`);
    this._emitHud();
    return true;
  }

  // 인게임 영웅 강화 (스타 영웅 키우기!)
  upgradeHero() {
    if (!this.map || this.cleared) return false;
    if (this.heroLv >= 4) {
      this.onBanner('이미 최고 레벨(Lv.4)이에요!');
      return false;
    }
    const cost = 12 + (this.heroLv - 1) * 6;
    if (this.gold < cost) {
      this.onBanner(`골드 부족! (${this.gold}/${cost}G)`);
      return false;
    }
    this.gold -= cost;
    this.heroLv += 1;
    this.hasMovedOnce = true;
    sfx.unlock();
    this._spawnBurst(this.player.x, this.player.y, 'clear');
    const desc = ['', '', '연사력 UP!', '2갈래 연필탄!', '3갈래 최강 영웅!'][this.heroLv];
    this.onBanner(`영웅 Lv.${this.heroLv}! ${desc}`);
    this._emitHud();
    return true;
  }

  _bindInput() {
    const c = this.canvas;
    const FINGER_LIFT_Y = 44;

    c.addEventListener('pointerdown', (e) => {
      if (!this.running || this.cleared) return;
      e.preventDefault();
      if (this.activePointerId !== null) return;
      const p = this._toPaperCoords(e.clientX, e.clientY);
      const now = performance.now();

      // 더블탭 / 더블클릭 → 분홍 테두리 빨간 점이 팡! 터지며 특기 발동!
      if (
        this.lastTapAt > 0
        && now - this.lastTapAt <= 380
        && this.lastTapPos
        && Math.hypot(p.x - this.lastTapPos.x, p.y - this.lastTapPos.y) <= 88
      ) {
        this.lastTapAt = 0;
        this.lastTapPos = null;
        this.triggerSkill();
        return;
      }

      this.activePointerId = e.pointerId;
      try { c.setPointerCapture(e.pointerId); } catch {}
      this.dragging = true;
      // 캐릭터 근처를 터치하면 손가락 위쪽(44px)으로 둥실 붙어 손가락에 가리지 않고 이동!
      const nearChar = Math.hypot(p.x - this.player.x, p.y - this.player.y) <= 68;
      this.dragMode = nearChar ? 'lift' : 'delta';
      this.lastPtr = p;
      this.ptrDownPos = p;
      this.ptrDownAt = now;
      this.ptrMovedDist = 0;
      this.pendingDx = 0;
      this.pendingDy = 0;
      this.hasMovedOnce = true;
      if (this.map && this.map.mode === 'jump' && p.y < this.player.y - 25) this.jumpQueued = true;
      this._emitHud();
    }, { passive: false });

    c.addEventListener('pointermove', (e) => {
      if (!this.dragging || e.pointerId !== this.activePointerId || !this.running || this.cleared) return;
      e.preventDefault();
      const p = this._toPaperCoords(e.clientX, e.clientY);
      if (this.lastPtr) {
        const dx = p.x - this.lastPtr.x;
        const dy = p.y - this.lastPtr.y;
        this.ptrMovedDist += Math.hypot(dx, dy);
        if (this.dragMode !== 'lift') {
          this.pendingDx += dx;
          this.pendingDy += dy;
        }
        if (this.map && this.map.mode === 'jump' && dy < -14) this.jumpQueued = true;
      }
      this.lastPtr = p;
    }, { passive: false });

    const onUp = (e) => {
      if (e.pointerId !== this.activePointerId) return;
      const now = performance.now();
      if (
        e.type === 'pointerup'
        && this.ptrDownPos
        && this.ptrMovedDist < 18
        && now - this.ptrDownAt < 300
      ) {
        this.lastTapAt = now;
        this.lastTapPos = this.ptrDownPos;
      } else {
        this.lastTapAt = 0;
        this.lastTapPos = null;
      }
      this.dragging = false;
      this.dragMode = 'delta';
      this.activePointerId = null;
      this.lastPtr = null;
      this.ptrDownPos = null;
      this.pendingDx = 0;
      this.pendingDy = 0;
    };
    c.addEventListener('pointerup', onUp);
    c.addEventListener('pointercancel', onUp);

    window.addEventListener('keydown', (e) => {
      if (!this.running || this.cleared || this.isPaused()) return;
      if (e.target && e.target.closest && e.target.closest('input, textarea')) return;
      // 스페이스가 방금 누른 버튼을 다시 누르거나 화면을 밀지 않도록
      if (e.key === ' ' || e.key.startsWith('Arrow')) {
        e.preventDefault();
        if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
      }
      if (e.key === ' ' && (!this.map || this.map.mode !== 'jump')) {
        this.triggerSkill();
        return;
      }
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
    window.addEventListener('blur', () => {
      this.pad = { left: false, right: false, up: false, down: false, jump: false };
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
    this.skillRings = [];
    this.trail = [];
    this.bullets = [];
    this.heroShots = [];
    this.enemies = [];
    this.runtimeAllies = [];
    this.shake = 0;
    this.skillCd = 0;
    this.knockVx = 0;
    this.knockVy = 0;
    this.pushCd.clear();
    this.collectedIds = new Set();
    this.unlockedDoors = false;
    this.activeCheckpointId = null;
    this.hasShield = false;
    this.portalCd = 0;
    this.portalLockId = null;
    this.acc = 0;
    this.pad = { left: false, right: false, up: false, down: false, jump: false };
    this.jumpQueued = false;

    this.baseMaxHp = 10;
    this.baseHp = this.baseMaxHp;
    this.bossMaxHp = this._resolveBossMaxHp(map);
    this.bossHp = this.bossMaxHp;
    this.bossDead = false;
    this.bossHitFlash = 0;
    this.bossBumpCd = 0;
    this.floatTexts = [];
    this.bossGen = 1;
    this.bossKiller = '';
    this.bossShotCd = 1.6;
    this.heroShotCd = 0.2;
    this.heroLv = 1;
    this.gold = map && map.buildTower ? 15 : 0;
    this.kills = 0;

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

  // 멀티플레이 레이드 진행 중 재시작 시 방의 공유 보스 HP는 유지하고 내 캐릭터만 초기화
  restartKeepBoss() {
    if (!this.map) return;
    const saved = {
      bossHp: this.bossHp,
      bossMaxHp: this.bossMaxHp,
      bossDead: this.bossDead,
      bossGen: this.bossGen,
      bossKiller: this.bossKiller
    };
    this.load(this.map);
    this.bossHp = saved.bossHp;
    this.bossMaxHp = saved.bossMaxHp;
    this.bossDead = saved.bossDead;
    this.bossGen = saved.bossGen;
    this.bossKiller = saved.bossKiller;
    this._emitHud();
    sfx.tap();
  }

  _resetRuntimeEntities() {
    this.followPos.clear();
    this.turretCd.clear();
    this.spawnerCd.clear();
    this.allyCd.clear();
    this.allyAim.clear();
    this.bullets = [];
    this.heroShots = [];
    this.enemies = [];
    this.prevWallRects.clear();

    for (const o of (this.map && this.map.obstacles) || []) {
      if (o.pattern === 'follow') this.followPos.set(o.id, { x: o.x, y: o.y });
      if (o.type === 'turret') this.turretCd.set(o.id, 0.8 + (o.phase || 0) * 0.25);
    }
    for (const g of (this.map && this.map.gimmicks) || []) {
      if (g.type === 'spawner') this.spawnerCd.set(g.id, 0.6 + (g.phase || 0) * 0.3);
      if (g.type === 'ally') this.allyCd.set(g.id, 0.3);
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
    for (const o of (this.map && this.map.obstacles) || []) {
      if (o.pattern === 'follow') this.followPos.set(o.id, { x: o.x, y: o.y });
    }
    if (fromHit) {
      this.dragging = false;
      this.activePointerId = null;
      this.lastPtr = null;
      this.hurtTimer = 0.45;
      this.graceTimer = 0.5;
      this.trail = [];
      if (this.map && this.map.winRule === 'survive' && !this._hasBase()) {
        this.elapsedMs = 0;
        this.enemies = [];
      }
    } else {
      this.hurtTimer = 0;
      this.graceTimer = 0.25;
    }
  }

  _hasBase() {
    return ((this.map && this.map.gimmicks) || []).some((g) => g.type === 'base');
  }

  _canHeroShoot() {
    if (!this.map) return false;
    return Boolean(this.map.canShoot || this.map.buildTower || this.map.winRule === 'kill' || (this.map.boss && Number(this.map.boss.hp) > 1));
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
    const killGoal = Number(this.map && this.map.killGoal) || 15;
    const isRaid = this.isRaidBossMap();
    this.onHud({
      tries: this.tries,
      elapsedMs: this.elapsedMs,
      started: this.hasMovedOnce,
      coinsGot: coins.got,
      coinsTotal: coins.total,
      hasShield: this.hasShield,
      winRule,
      surviveLeft: Math.max(0, surviveSec - this.elapsedMs / 1000),
      kills: this.kills,
      killGoal,
      gold: this.gold,
      heroLv: this.heroLv,
      buildTower: Boolean(this.map && this.map.buildTower),
      baseHp: this._hasBase() ? this.baseHp : null,
      bossHp: isRaid ? this.bossHp : null,
      bossMaxHp: isRaid ? this.bossMaxHp : null,
      skillReady: this.skillCd <= 0,
      skillCd: this.skillCd,
      skillRatio: clamp(1 - this.skillCd / this.skillMaxCd, 0, 1)
    });
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.lastFrame = performance.now();
    const tick = (now) => {
      if (!this.running) return;
      const dt = Math.max(0, (now - this.lastFrame) / 1000);
      this.lastFrame = now;
      if (this.isPaused()) this._dropInput();
      else this._advance(dt);
      this._render();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  _advance(dt) {
    // 60Hz 화면의 미세한 흔들림은 정확히 한 스텝으로 맞춰 끊김을 막음
    this.acc += Math.abs(dt - STEP) < 0.003 ? STEP : Math.min(dt, 0.1);
    while (this.acc >= STEP - 1e-6) {
      this.acc -= STEP;
      this._update(STEP);
    }
  }

  _dropInput() {
    this.dragging = false;
    this.activePointerId = null;
    this.lastPtr = null;
    this.pendingDx = 0;
    this.pendingDy = 0;
    this.jumpQueued = false;
    this.pad = { left: false, right: false, up: false, down: false, jump: false };
  }

  stop() {
    this.running = false;
    this.dragging = false;
    this.activePointerId = null;
    if (this.rafId) { cancelAnimationFrame(this.rafId); this.rafId = 0; }
  }

  _spawnBurst(x, y, type) {
    const palette = {
      bomb: ['#ff7a45', '#ffca28', '#3f352e', '#d83b2d'],
      clear: ['#ffca28', '#ff7a45', '#6fae2c', '#4f95d9', '#ff8fa8'],
      coin: ['#ffd43b', '#fff5b8', '#ff9f43'],
      portal: ['#3b9eff', '#ff8c38', '#a259ff'],
      shield: ['#38bdf8', '#bae6fd', '#ffffff'],
      enemy: ['#ef4444', '#a855f7', '#ffca28'],
      spike: ['#e65a44', '#ffca28', '#fbf3dd']
    };
    const colors = palette[type] || palette.spike;
    const count = type === 'clear' ? 44 : type === 'bomb' ? 20 : 10;
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const spd = type === 'clear' ? 80 + Math.random() * 175 : 42 + Math.random() * 98;
      this.particles.push({
        x, y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - (type === 'clear' ? 65 : 10),
        r: type === 'clear' ? 4.5 + Math.random() * 3.5 : 2.8 + Math.random() * 3.4,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 10,
        color: colors[i % colors.length],
        shape: type === 'clear' ? 'confetti' : type === 'coin' || type === 'spike' ? 'star' : 'dot',
        life: type === 'clear' ? 1.2 + Math.random() * 0.6 : 0.36 + Math.random() * 0.2,
        maxLife: type === 'clear' ? 1.6 : 0.5
      });
    }
  }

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

  _triggerClear({ killerName = '' } = {}) {
    if (this.cleared) return;
    this.cleared = true;
    this.dragging = false;
    this.activePointerId = null;
    sfx.clear();
    if (navigator.vibrate) navigator.vibrate([30, 40, 60]);
    this._spawnBurst(this.player.x, this.player.y, 'clear');
    this.onClear({ elapsedMs: this.elapsedMs, tries: this.tries, killerName });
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
    const boom = ['bomb', 'pulse', 'bullet', 'boss'].includes(type);
    this.tries += 1;
    this.shake = boom ? 10 : 6;
    this._spawnBurst(this.player.x, this.player.y, boom ? 'bomb' : 'spike');
    if (boom) sfx.hitBomb();
    else sfx.hitSpike();
    if (navigator.vibrate) navigator.vibrate(boom ? 65 : 35);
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
      const nx = clamp(this.player.x + sx, MARGIN_L + PLAYER_WALL_R, MARGIN_R - PLAYER_WALL_R);
      let blockedX = false;
      for (const s of solids) {
        if (circleRectOverlap(nx, this.player.y, PLAYER_WALL_R, s)) {
          blockedX = true; hitWallKind = s.kind; break;
        }
      }
      if (!blockedX) this.player.x = nx;
      else if (mode === 'space') this.player.vx *= -0.78;
      else if (mode === 'jump') this.player.vx = 0;

      const ny = clamp(this.player.y + sy, MARGIN_T + PLAYER_WALL_R, MARGIN_B - PLAYER_WALL_R);
      let blockedY = false;
      let landedSolid = null;
      for (const s of solids) {
        if (circleRectOverlap(this.player.x, ny, PLAYER_WALL_R, s)) {
          blockedY = true; hitWallKind = s.kind;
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
              this.player.vy = -520; this.player.onGround = false; sfx.spring();
            } else {
              this.player.vy = 0; this.player.onGround = true;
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

  _hitsSolid(x, y, solids) {
    return solids.some((s) => circleRectOverlap(x, y, PLAYER_WALL_R, s));
  }

  // 벽을 뚫지 않고 살짝 밀기 (바람 패드)
  _nudge(dx, dy) {
    const solids = this._getActiveSolids();
    for (let i = 0; i < 2; i++) {
      const nx = clamp(this.player.x + dx / 2, MARGIN_L + PLAYER_WALL_R, MARGIN_R - PLAYER_WALL_R);
      const ny = clamp(this.player.y + dy / 2, MARGIN_T + PLAYER_WALL_R, MARGIN_B - PLAYER_WALL_R);
      if (!this._hitsSolid(nx, this.player.y, solids)) this.player.x = nx;
      if (!this._hitsSolid(this.player.x, ny, solids)) this.player.y = ny;
    }
  }

  // 움직이는 벽·다시 나타난 벽과 겹치면 가장 가까운 빈 곳으로 빼내기
  _unstick(solids) {
    const { x, y } = this.player;
    if (!this._hitsSolid(x, y, solids)) return;
    for (let r = 1; r <= 120; r += r < 12 ? 1 : 3) {
      for (let i = 0; i < 16; i++) {
        const ang = -Math.PI / 2 + (i * Math.PI) / 8;
        const nx = x + Math.cos(ang) * r;
        const ny = y + Math.sin(ang) * r;
        if (nx < MARGIN_L + PLAYER_WALL_R || nx > MARGIN_R - PLAYER_WALL_R) continue;
        if (ny < MARGIN_T + PLAYER_WALL_R || ny > MARGIN_B - PLAYER_WALL_R) continue;
        if (this._hitsSolid(nx, ny, solids)) continue;
        this.player.x = nx;
        this.player.y = ny;
        return;
      }
    }
  }

  // 보스가 실제로 목표인 맵인지 (코인 규칙인데 코인이 없으면 보스가 목표)
  _bossIsGoal() {
    const rule = this.map.winRule || 'boss';
    return Boolean(this.map.boss) && (rule === 'boss' || (rule === 'coins' && this._getCoinCounts().total === 0));
  }

  _getBossPos() {
    const boss = this.map.boss;
    if (!boss) return null;
    if (boss.pattern && boss.pattern !== 'none') {
      const t = this.isMultiRoom && Number(boss.hp) > 1
        ? ((Date.now() % 86400000) / 1000)
        : this.time;
      return getObstaclePos(boss, t);
    }
    return { x: boss.x, y: boss.y };
  }

  _checkGimmicksAndHazards() {
    if (!this.map || this.cleared) return false;
    const winRule = this.map.winRule || 'boss';

    // 1. 기믹 체크
    for (const g of this.map.gimmicks || []) {
      if (this.collectedIds.has(g.id)) continue;
      const d = Math.hypot(this.player.x - g.x, this.player.y - g.y);

      if (g.type === 'pulse' && this.graceTimer <= 0) {
        const w = g.w || 58;
        const h = g.h || 58;
        const period = Math.max(1.4, 3.6 - (Number(g.speed) || 1.8) * 0.45);
        const cyc = ((this.time + (Number(g.phase) || 0)) % period + period) % period;
        if (cyc / period >= 0.78 && Math.abs(this.player.x - g.x) < w / 2 - 4 && Math.abs(this.player.y - g.y) < h / 2 - 4) {
          return this._triggerHit('pulse');
        }
      } else if (g.type === 'coin' && d < PLAYER_WALL_R + 17) {
        this.collectedIds.add(g.id);
        this.gold += 5;
        sfx.coin();
        this._spawnBurst(g.x, g.y, 'coin');
        this.floatTexts.push({ x: g.x, y: g.y - 10, text: '+별!', color: '#f59e0b', life: 0.72, maxLife: 0.72 });
        this._emitHud();
        const c = this._getCoinCounts();
        if (winRule === 'coins' && c.total > 0 && c.got >= c.total) {
          this._triggerClear();
          return true;
        }
      } else if (g.type === 'key' && d < PLAYER_WALL_R + 19) {
        this.collectedIds.add(g.id);
        this.unlockedDoors = true;
        sfx.unlock();
        this._spawnBurst(g.x, g.y, 'coin');
        this.floatTexts.push({ x: g.x, y: g.y - 10, text: '열쇠!', color: '#eab308', life: 0.85, maxLife: 0.85 });
        this.onBanner('열쇠 획득! 잠긴 문이 열렸어요');
      } else if (g.type === 'shield' && d < PLAYER_WALL_R + 18) {
        this.collectedIds.add(g.id);
        this.hasShield = true;
        sfx.shield();
        this._spawnBurst(g.x, g.y, 'shield');
        this.floatTexts.push({ x: g.x, y: g.y - 10, text: '방패!', color: '#2563eb', life: 0.85, maxLife: 0.85 });
        this.onBanner('보호 방패 장착!');
        this._emitHud();
      } else if (g.type === 'checkpoint' && d < PLAYER_WALL_R + 20 && this.activeCheckpointId !== g.id) {
        this.activeCheckpointId = g.id;
        this.spawn = { x: g.x, y: g.y };
        sfx.checkpoint();
        this._spawnBurst(g.x, g.y, 'shield');
        this.floatTexts.push({ x: g.x, y: g.y - 14, text: '세이브!', color: '#16a34a', life: 0.9, maxLife: 0.9 });
        this.onBanner('체크포인트 저장!');
      } else if (g.type === 'portal' && this.portalLockId === g.id) {
        // 도착한 포탈은 한 번 벗어나야 다시 작동 (왔다 갔다 반복 방지)
        if (d > PLAYER_WALL_R + 18) this.portalLockId = null;
      } else if (g.type === 'portal' && this.portalCd <= 0 && d < PLAYER_WALL_R + 14) {
        const pair = g.pair || 0;
        const mates = (this.map.gimmicks || []).filter((m) => m.type === 'portal' && (m.pair || 0) === pair && m.id !== g.id);
        if (mates.length > 0) {
          const dst = mates[0];
          this.player.x = clamp(dst.x, MARGIN_L + PLAYER_WALL_R, MARGIN_R - PLAYER_WALL_R);
          this.player.y = clamp(dst.y, MARGIN_T + PLAYER_WALL_R, MARGIN_B - PLAYER_WALL_R);
          this.portalCd = 0.6;
          this.portalLockId = dst.id;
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
        if (this.map.mode === 'jump') { this.player.vy = -590; this.player.onGround = false; }
        else if (this.map.mode === 'space') { this.player.vy = -340; }
        else { this.pendingDy -= 95; }
      } else if (g.type === 'boost' && d < PLAYER_WALL_R + 16 && !this.boostedNow) {
        this.boostedNow = true;
        const dir = g.dir || 0;
        const bx = dir === 1 ? 1 : dir === 3 ? -1 : 0;
        const by = dir === 2 ? 1 : dir === 0 ? -1 : 0;
        if (this.map.mode === 'drag') {
          this._nudge(bx * 5.6, by * 5.6);
        } else {
          this.player.vx += bx * 64;
          this.player.vy += by * 64;
        }
      }
    }

    // 2. 보스 접촉 판정 — 모든 게임에서 보스를 밀어내며 싸워 HP를 0으로 빼면 승리!
    const boss = this.map.boss;
    if (this._bossIsGoal() && !this.bossDead && this.bossHp > 0) {
      const bp = this._getBossPos();
      const br = (boss.r || 28) * 0.94;
      const dx = this.player.x - bp.x;
      const dy = this.player.y - bp.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= PLAYER_WALL_R + br) {
        const ux = dist > 0.5 ? dx / dist : 0;
        const uy = dist > 0.5 ? dy / dist : 1;
        const pushDist = PLAYER_WALL_R + br + 5;
        this.player.x = clamp(bp.x + ux * pushDist, MARGIN_L + PLAYER_WALL_R, MARGIN_R - PLAYER_WALL_R);
        this.player.y = clamp(bp.y + uy * pushDist, MARGIN_T + PLAYER_WALL_R, MARGIN_B - PLAYER_WALL_R);
        this.knockVx = clamp(ux * 235, -320, 320);
        this.knockVy = clamp(uy * 235, -320, 320);
        this.pendingDx = 0;
        this.pendingDy = 0;

        if ((this.bossBumpCd || 0) <= 0) {
          this.bossBumpCd = 0.26;
          this.bossHitFlash = 0.16;
          this.shake = 5.5;
          sfx.pushBump();
          const cx = bp.x + ux * br;
          const cy = bp.y + uy * br;
          this.skillRings.push({ x: cx, y: cy, r0: 6, r1: 42, life: 0.24, maxLife: 0.24, color: '#ffca28', fill: '#ff7a45', lw: 4.5 });
          this._spawnBurst(cx, cy, 'coin');
          this.floatTexts.push({ x: cx, y: cy - 16, text: '-3 쿵!', color: '#ea580c', life: 0.85, maxLife: 0.85 });
          const dmg = 3;
          const handled = this.isMultiRoom
            ? this.onBossDamage({ dmg, x: cx, y: cy, maxHp: this.bossMaxHp, curHp: this.bossHp })
            : false;
          if (!handled) {
            this.bossHp = Math.max(0, Math.round((this.bossHp - dmg) * 10) / 10);
            if (this.bossHp <= 0) {
              this._finishRaidBoss(this.myName || '');
              return true;
            }
            this.onBanner(`밀기 타격! -${dmg} (보스 HP ${Math.ceil(this.bossHp)}/${this.bossMaxHp})`);
            this._emitHud();
          }
        }
        return false;
      }
    }

    if (this.graceTimer > 0) return false;

    // 3. 장애물 충돌
    for (const obs of this.map.obstacles || []) {
      const pos = getObstaclePos(obs, this.time, this.followPos.get(obs.id));
      const hitR = (obs.size || 17) * (obs.type === 'spike' ? 0.64 : obs.type === 'turret' ? 0.72 : 0.75);
      if (Math.hypot(this.player.x - pos.x, this.player.y - pos.y) < PLAYER_HIT_R + hitR) {
        return this._triggerHit(obs.type);
      }
    }

    // 4. 소환된 적 충돌
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (Math.hypot(this.player.x - e.x, this.player.y - e.y) < PLAYER_HIT_R + (e.r || 12) * 0.85) {
        return this._triggerHit('enemy');
      }
    }

    // 5. 적 대포/보스 총알 충돌
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      if (Math.hypot(this.player.x - b.x, this.player.y - b.y) < PLAYER_HIT_R + (b.r || 6)) {
        this.bullets.splice(i, 1);
        return this._triggerHit('bullet');
      }
    }

    return false;
  }

  _findNearestTarget(x, y, maxRange) {
    let best = null;
    let bestD = maxRange;
    for (const e of this.enemies) {
      const d = Math.hypot(e.x - x, e.y - y);
      if (d < bestD) { bestD = d; best = { kind: 'enemy', ref: e, x: e.x, y: e.y }; }
    }
    const boss = this.map.boss;
    if (boss && Number(boss.hp) > 1 && this.bossHp > 0 && this._bossIsGoal()) {
      const bp = this._getBossPos();
      const d = Math.hypot(bp.x - x, bp.y - y);
      if (d < bestD) { bestD = d; best = { kind: 'boss', ref: boss, x: bp.x, y: bp.y }; }
    }
    return best;
  }

  _fireHeroShot(x, y, ang, { dmg = 1, slow = false, pierce = false, spd = 330, fromMapAlly = false } = {}) {
    this.heroShots.push({ x, y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, dmg, slow, pierce, fromMapAlly, r: 4.8, life: 1.5 });
  }

  _updateUmsCombat(dt, solids) {
    const base = (this.map.gimmicks || []).find((g) => g.type === 'base') || null;
    const spawners = (this.map.gimmicks || []).filter((g) => g.type === 'spawner');
    const mapAllyIds = new Set((this.map.gimmicks || []).filter((g) => g.type === 'ally').map((g) => g.id));
    const allAllies = [
      ...(this.map.gimmicks || []).filter((g) => g.type === 'ally'),
      ...this.runtimeAllies
    ];

    // 1. 적 소환기
    if (this.hasMovedOnce || base) {
      for (const sp of spawners) {
        let cd = (this.spawnerCd.get(sp.id) ?? 1.0) - dt;
        if (cd <= 0) {
          if (this.enemies.length < 26) {
            const isTank = (sp.dir || 0) % 2 === 1 || Math.random() < 0.22;
            const hp = isTank ? 5 : 2;
            const spd = (isTank ? 48 : 74) * (0.7 + (Number(sp.speed) || 1.8) * 0.2);
            this.enemies.push({
              id: `e-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
              x: sp.x + (Math.random() - 0.5) * 14,
              y: sp.y + (Math.random() - 0.5) * 14,
              r: isTank ? 14 : 11,
              hp,
              maxHp: hp,
              spd,
              kind: isTank ? 'tank' : 'fast',
              slow: 0,
              steerDir: Math.random() > 0.5 ? 1 : -1
            });
          }
          cd = Math.max(0.65, 2.35 - (Number(sp.speed) || 1.8) * 0.35);
        }
        this.spawnerCd.set(sp.id, cd);
      }
    }

    // 2. 적 이동 (기지가 있으면 기지로 진격, 없으면 플레이어 추격)
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (e.slow > 0) e.slow = Math.max(0, e.slow - dt);
      const tgt = base ? { x: base.x, y: base.y } : { x: this.player.x, y: this.player.y };
      const dx = tgt.x - e.x;
      const dy = tgt.y - e.y;
      const dist = Math.hypot(dx, dy) || 1;
      const curSpd = e.spd * (e.slow > 0 ? 0.45 : 1) * dt;
      const vx = (dx / dist) * curSpd;
      const vy = (dy / dist) * curSpd;

      const nx = clamp(e.x + vx, MARGIN_L + e.r, MARGIN_R - e.r);
      const ny = clamp(e.y + vy, MARGIN_T + e.r, MARGIN_B - e.r);
      let hitX = false;
      let hitY = false;
      for (const s of solids) {
        if (circleRectOverlap(nx, e.y, e.r, s)) hitX = true;
        if (circleRectOverlap(e.x, ny, e.r, s)) hitY = true;
      }
      if (!hitX) e.x = nx;
      if (!hitY) e.y = ny;
      // 벽에 막히면 통로 방향으로 미끄러짐 (타워 디펜스 통로 우회!)
      if (hitY && !hitX) {
        const slideX = clamp(e.x + e.steerDir * curSpd * 1.15, MARGIN_L + e.r, MARGIN_R - e.r);
        let blocked = false;
        for (const s of solids) if (circleRectOverlap(slideX, e.y, e.r, s)) { blocked = true; break; }
        if (!blocked && slideX !== e.x) e.x = slideX;
        else e.steerDir *= -1;
      } else if (hitX && !hitY) {
        e.y = clamp(e.y + (dy >= 0 ? 1 : -1) * curSpd, MARGIN_T + e.r, MARGIN_B - e.r);
      }

      // 아군 기지 피격 체크
      if (base && Math.hypot(e.x - base.x, e.y - base.y) < e.r + 22) {
        this.enemies.splice(i, 1);
        this.baseHp = Math.max(0, this.baseHp - 1);
        this.shake = 7;
        sfx.hitBomb();
        this._spawnBurst(base.x, base.y, 'bomb');
        if (this.baseHp <= 0) {
          this.tries += 1;
          this.onBanner('기지가 무너졌어요! 다시 도전!');
          this.baseHp = this.baseMaxHp;
          this.enemies = [];
          this.elapsedMs = 0;
          this.kills = 0;
          this._resetPlayer(true);
        }
        this._emitHud();
      }
    }

    // 3. 영웅 자동 사격 (컨트롤·디펜스·보스 레이드)
    if (this._canHeroShoot()) {
      this.heroShotCd -= dt;
      if (this.heroShotCd <= 0) {
        const t = this._findNearestTarget(this.player.x, this.player.y, 215);
        if (t) {
          const ang = Math.atan2(t.y - this.player.y, t.x - this.player.x);
          const dmg = this.heroLv === 1 ? 1 : this.heroLv === 2 ? 1.4 : this.heroLv === 3 ? 1.6 : 2.0;
          if (this.heroLv >= 4) {
            this._fireHeroShot(this.player.x, this.player.y, ang - 0.18, { dmg });
            this._fireHeroShot(this.player.x, this.player.y, ang, { dmg });
            this._fireHeroShot(this.player.x, this.player.y, ang + 0.18, { dmg });
          } else if (this.heroLv === 3) {
            this._fireHeroShot(this.player.x, this.player.y, ang - 0.1, { dmg });
            this._fireHeroShot(this.player.x, this.player.y, ang + 0.1, { dmg });
          } else {
            this._fireHeroShot(this.player.x, this.player.y, ang, { dmg });
          }
          sfx.shoot();
          this.heroShotCd = this.heroLv >= 2 ? 0.28 : 0.4;
        }
      }
    }

    // 4. 아군 포탑 자동 사격 (맵 고정 포탑은 멀티플레이에서 권위자만 데미지 집계해 중복 타격 방지)
    for (const ally of allAllies) {
      let cd = (this.allyCd.get(ally.id) ?? 0.3) - dt;
      const t = this._findNearestTarget(ally.x, ally.y, 200);
      if (t) {
        const ang = Math.atan2(t.y - ally.y, t.x - ally.x);
        this.allyAim.set(ally.id, ang);
        if (cd <= 0) {
          const fromMapAlly = mapAllyIds.has(ally.id);
          const tier = (ally.pair || 0) % 4;
          if (tier === 2) {
            this._fireHeroShot(ally.x, ally.y, ang - 0.2, { dmg: 1.1, pierce: true, fromMapAlly });
            this._fireHeroShot(ally.x, ally.y, ang, { dmg: 1.1, pierce: true, fromMapAlly });
            this._fireHeroShot(ally.x, ally.y, ang + 0.2, { dmg: 1.1, pierce: true, fromMapAlly });
            cd = 0.72;
          } else if (tier === 3) {
            this._fireHeroShot(ally.x, ally.y, ang, { dmg: 1.1, slow: true, fromMapAlly });
            cd = 0.52;
          } else if (tier === 1) {
            this._fireHeroShot(ally.x, ally.y, ang, { dmg: 1.0, fromMapAlly });
            cd = 0.28;
          } else {
            this._fireHeroShot(ally.x, ally.y, ang, { dmg: 1.4, fromMapAlly });
            cd = 0.52;
          }
        }
      }
      this.allyCd.set(ally.id, cd);
    }

    // 5. 레이드 보스 탄막 발사 (HP > 1이고 살아있을 때)
    const boss = this.map.boss;
    if (boss && Number(boss.hp) > 1 && !this.bossDead && this.bossHp > 0 && this.hasMovedOnce && this._bossIsGoal()) {
      this.bossShotCd -= dt;
      if (this.bossShotCd <= 0) {
        const bp = this._getBossPos();
        const baseAng = Math.atan2(this.player.y - bp.y, this.player.x - bp.x);
        [-0.3, 0, 0.3].forEach((off) => {
          this.bullets.push({
            x: bp.x, y: bp.y,
            vx: Math.cos(baseAng + off) * 145,
            vy: Math.sin(baseAng + off) * 145,
            r: 5.5, life: 4
          });
        });
        this.bossShotCd = 2.2;
      }
    }

    // 6. 아군 연필탄 이동 & 명중 판정
    for (let i = this.heroShots.length - 1; i >= 0; i--) {
      const b = this.heroShots[i];
      b.life -= dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.life <= 0 || b.x < MARGIN_L || b.x > MARGIN_R || b.y < MARGIN_T || b.y > MARGIN_B) {
        this.heroShots.splice(i, 1);
        continue;
      }

      let hit = false;
      // 적 명중
      for (let j = this.enemies.length - 1; j >= 0; j--) {
        const e = this.enemies[j];
        if (Math.hypot(b.x - e.x, b.y - e.y) < e.r + b.r) {
          e.hp -= b.dmg;
          if (b.slow) e.slow = 2.2;
          hit = true;
          if (e.hp <= 0) {
            this.enemies.splice(j, 1);
            this.kills += 1;
            this.gold += e.kind === 'tank' ? 6 : 4;
            this._spawnBurst(e.x, e.y, 'enemy');
            if ((this.map.winRule || 'boss') === 'kill' && this.kills >= (Number(this.map.killGoal) || 15)) {
              this._triggerClear();
            }
            this._emitHud();
          }
          break;
        }
      }
      // 보스 명중 (멀티플레이 방에서는 권위자가 단일 HP·격파 순간을 확정 방송!)
      if (!hit && boss && !this.bossDead && this.bossHp > 0 && this._bossIsGoal()) {
        const bp = this._getBossPos();
        if (Math.hypot(b.x - bp.x, b.y - bp.y) < (boss.r || 28) + b.r) {
          hit = true;
          this.bossHitFlash = 0.14;
          this._spawnBurst(b.x, b.y, 'coin');
          const handled = this.isMultiRoom
            ? ((!b.fromMapAlly || this.isBossAuth)
              ? this.onBossDamage({ dmg: b.dmg, x: b.x, y: b.y, maxHp: this.bossMaxHp, curHp: this.bossHp })
              : true)
            : false;
          if (!handled) {
            this.bossHp = Math.max(0, Math.round((this.bossHp - b.dmg) * 10) / 10);
            if (this.bossHp <= 0) {
              this._finishRaidBoss(this.myName || '');
            } else {
              this._emitHud();
            }
          }
        }
      }
      if (hit) this.heroShots.splice(i, 1);
    }
  }

  _updateTurretsAndFollowers(dt, solids) {
    for (const obs of this.map.obstacles || []) {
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
        if (circleRectOverlap(b.x, b.y, b.r, s)) { hitSolid = true; break; }
      }
      if (hitSolid) this.bullets.splice(i, 1);
    }
  }

  _updatePeerPush(dt) {
    if (!this.hasMovedOnce || !this.peers.length) return;
    const mode = (this.map && this.map.mode) || 'drag';
    const mvx = mode === 'drag' ? this.player.vx / dt : this.player.vx;
    const mvy = mode === 'drag' ? this.player.vy / dt : this.player.vy;
    const mspd = Math.hypot(mvx, mvy);
    if (mspd < 28) return;

    const now = performance.now();
    for (const peer of this.peers) {
      const dx = peer.x - this.player.x;
      const dy = peer.y - this.player.y;
      const d = Math.hypot(dx, dy);
      if (d < 30 && d > 0.5) {
        const ux = dx / d;
        const uy = dy / d;
        if (mvx * ux + mvy * uy <= 16) continue;
        if (now - (this.pushCd.get(peer.pid) || 0) < 460) continue;
        this.pushCd.set(peer.pid, now);
        const power = clamp(155 + mspd * 0.35, 165, 250);
        this.onPushPeer({ targetPid: peer.pid, vx: ux * power, vy: uy * power, kind: 'bump' });
        if (this.peerDrawPos && this.peerDrawPos.has(peer.pid)) {
          const dp = this.peerDrawPos.get(peer.pid);
          dp.x = clamp(dp.x + ux * 18, MARGIN_L + 16, MARGIN_R - 16);
          dp.y = clamp(dp.y + uy * 18, MARGIN_T + 16, MARGIN_B - 16);
        }
        this.knockVx -= ux * 36;
        this.knockVy -= uy * 36;
        sfx.pushBump();
        this.skillRings.push({
          x: (this.player.x + peer.x) * 0.5,
          y: (this.player.y + peer.y) * 0.5,
          r0: 4, r1: 28, life: 0.2, maxLife: 0.2, color: '#ffca28', lw: 3.5
        });
        this._spawnBurst((this.player.x + peer.x) * 0.5, (this.player.y + peer.y) * 0.5, 'coin');
      }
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
    if (this.skillCd > 0) this.skillCd = Math.max(0, this.skillCd - dt);
    if (this.bossHitFlash > 0) this.bossHitFlash = Math.max(0, this.bossHitFlash - dt);
    if (this.bossBumpCd > 0) this.bossBumpCd = Math.max(0, this.bossBumpCd - dt);
    for (let i = this.floatTexts.length - 1; i >= 0; i--) {
      this.floatTexts[i].life -= dt;
      this.floatTexts[i].y -= dt * 36;
      if (this.floatTexts[i].life <= 0) this.floatTexts.splice(i, 1);
    }

    const solids = this._getActiveSolids();
    const mode = this.map.mode || 'drag';
    this.boostedNow = false;

    if (!this.cleared) {
      if (this.hasMovedOnce || this._hasBase()) {
        this.elapsedMs += dt * 1000;
        if (this.map.winRule === 'survive') {
          const goal = Number(this.map.surviveSec) || 15;
          if (this.elapsedMs / 1000 >= goal) this._triggerClear();
        }
      }

      this._updateTurretsAndFollowers(dt, solids);
      this._updateUmsCombat(dt, solids);
      this._unstick(solids);

      if (mode === 'drag') {
        let dx = this.pendingDx;
        let dy = this.pendingDy;
        this.pendingDx = 0;
        this.pendingDy = 0;
        if (this.dragging && this.dragMode === 'lift' && this.lastPtr) {
          const targetX = clamp(this.lastPtr.x, MARGIN_L + PLAYER_WALL_R, MARGIN_R - PLAYER_WALL_R);
          const targetY = clamp(this.lastPtr.y - 44, MARGIN_T + PLAYER_WALL_R, MARGIN_B - PLAYER_WALL_R);
          dx += (targetX - this.player.x) * 0.42;
          dy += (targetY - this.player.y) * 0.42;
        }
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
          this.player.vy = -460; this.player.onGround = false; this.player.coyote = 0; this._standingWallId = null; sfx.jump();
        }
        this.jumpQueued = false;
        this.player.vy = Math.min(640, this.player.vy + 1060 * dt);
        this.player.onGround = false;
        this._standingWallId = null;
        this._moveSubstepped(this.player.vx * dt, this.player.vy * dt, solids, 'jump');
      } else {
        const thrustX = this.pendingDx * 16 + ((this.pad.right ? 1 : 0) - (this.pad.left ? 1 : 0)) * 420 * dt;
        const thrustY = this.pendingDy * 16 + ((this.pad.down ? 1 : 0) - (this.pad.up ? 1 : 0)) * 420 * dt;
        this.pendingDx = 0;
        this.pendingDy = 0;
        this.player.vx = clamp((this.player.vx + thrustX) * 0.975, -340, 340);
        this.player.vy = clamp((this.player.vy + thrustY) * 0.975, -340, 340);
        this._moveSubstepped(this.player.vx * dt, this.player.vy * dt, solids, 'space');
      }

      // 친구에게 밀린 반동 물리 적용 (벽 충돌 안전 처리)
      if (Math.hypot(this.knockVx, this.knockVy) > 4) {
        this._moveSubstepped(this.knockVx * dt, this.knockVy * dt, solids, 'drag');
        const damp = Math.pow(0.035, dt);
        this.knockVx *= damp;
        this.knockVy *= damp;
      } else {
        this.knockVx = 0;
        this.knockVy = 0;
      }

      // 가까이 간 친구 밀기 판정
      this._updatePeerPush(dt);

      if (!this.cleared) this._checkGimmicksAndHazards();

      if (Math.hypot(this.player.vx, this.player.vy) > 1.3) {
        this.trail.push({ x: this.player.x, y: this.player.y, life: 0.36 });
        if (this.trail.length > 22) this.trail.shift();
      }
      this._emitHud();
    }

    for (const w of this.map.walls || []) this.prevWallRects.set(w.id, getWallRect(w, this.time));
    for (let i = this.trail.length - 1; i >= 0; i--) {
      this.trail[i].life -= dt;
      if (this.trail[i].life <= 0) this.trail.splice(i, 1);
    }
    for (let i = this.skillRings.length - 1; i >= 0; i--) {
      this.skillRings[i].life -= dt;
      if (this.skillRings[i].life <= 0) this.skillRings.splice(i, 1);
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) { this.particles.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt;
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

    // 바운드 폭발칸은 바닥 레이어에 먼저 그림
    (this.map.gimmicks || []).filter((g) => g.type === 'pulse').forEach((g) => {
      drawGimmick(ctx, g, this.time, { themeId });
    });

    (this.map.walls || []).forEach((w, i) => {
      drawWall(ctx, w, i, { themeId, t: this.time, editorMode: false });
    });

    (this.map.obstacles || []).forEach((o) => drawObstacleTrack(ctx, o, { themeId }));

    // 기믹 (폭발칸 제외) + 인게임 설치 아군 포탑
    const allGimmicks = [
      ...(this.map.gimmicks || []).filter((g) => g.type !== 'pulse'),
      ...this.runtimeAllies
    ];
    allGimmicks.forEach((g) => {
      if (g.type === 'door' && this.unlockedDoors) return;
      const extra = g.type === 'base'
        ? { ...g, curHp: this.baseHp, maxHp: this.baseMaxHp }
        : g.type === 'ally'
          ? { ...g, aim: this.allyAim.get(g.id) ?? -Math.PI / 2 }
          : g;
      drawGimmick(ctx, extra, this.time, {
        themeId,
        collected: this.collectedIds.has(g.id),
        active: (g.type === 'checkpoint' && this.activeCheckpointId === g.id)
          || (g.type === 'spring' && this.springActiveId === g.id && this.springAnim > 0)
      });
    });

    if (this.map.start) drawStartFlag(ctx, this.map.start, false, themeId);

    if (this.trail.length > 1) {
      ctx.save();
      ctx.lineCap = 'round';
      for (let i = 1; i < this.trail.length; i++) {
        const a = this.trail[i - 1];
        const b = this.trail[i];
        ctx.strokeStyle = `rgba(79, 149, 217, ${Math.max(0, a.life) * 0.55})`;
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
      ctx.restore();
    }

    (this.map.obstacles || []).forEach((o) => {
      const rp = this.followPos.get(o.id) || null;
      let aimAngle = null;
      if (o.type === 'turret' && o.pattern === 'follow') {
        const pos = getObstaclePos(o, this.time, rp);
        aimAngle = Math.atan2(this.player.y - pos.y, this.player.x - pos.x);
      }
      drawObstacle(ctx, o, this.time, { themeId, editorMode: false, runtimePos: rp, aimAngle });
    });

    // 적 유닛
    for (const e of this.enemies) drawEnemy(ctx, e, this.time, themeId);

    // 적 총알 & 아군 연필탄
    for (const b of this.bullets) drawBullet(ctx, b, themeId);
    for (const b of this.heroShots) drawHeroShot(ctx, b);

    // 보스
    const winRule = this.map.winRule || 'boss';
    if (this.map.boss && winRule !== 'survive' && winRule !== 'kill') {
      const bp = this._getBossPos();
      const nearBoss = Math.hypot(this.player.x - bp.x, this.player.y - bp.y) < 150;
      const bossDraw = { ...this.map.boss, hp: this.bossMaxHp, curHp: this.bossHp, hitFlash: this.bossHitFlash, dead: this.bossDead };
      drawBoss(ctx, bossDraw, this.time, { themeId, highlight: nearBoss, posOverride: bp });
      if (nearBoss && !this.bossDead && this.bossHp > 0 && !this.cleared) {
        const bob = Math.sin(this.time * 9) * 3;
        const br = this.map.boss.r || 28;
        ctx.save();
        ctx.font = '900 13px "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const px = bp.x;
        const py = bp.y - br - 40 + bob;
        ctx.fillStyle = '#ffca28';
        ctx.strokeStyle = '#241e1a';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.roundRect(px - 28, py - 12, 56, 24, 12);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#241e1a';
        ctx.fillText('밀어!', px, py + 0.5);
        ctx.restore();
      }
    }

    // 특기 충격파 & 밀기 링 이펙트
    for (const ring of this.skillRings) drawSkillRing(ctx, ring);

    // 팝업 텍스트 (-3 쿵!, -4 팡!, +별!, 세이브!)
    for (const ft of this.floatTexts) {
      const alpha = Math.max(0, Math.min(1, ft.life / (ft.maxLife * 0.45)));
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = '900 16px "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#ffffff';
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }

    // 함께 접속한 친구들 (최대 6명 친구 전원 부드러운 보간 + 출발선 겹침 방지 간격!)
    if (!this.peerDrawPos) this.peerDrawPos = new Map();
    const activePids = new Set();
    const peerBubbles = [];
    this.peers.forEach((peer, idx) => {
      activePids.add(peer.pid);
      let dp = this.peerDrawPos.get(peer.pid);
      if (!dp) {
        dp = { x: peer.x, y: peer.y };
        this.peerDrawPos.set(peer.pid, dp);
      } else {
        dp.x += (peer.x - dp.x) * 0.34;
        dp.y += (peer.y - dp.y) * 0.34;
      }
      let drawX = dp.x;
      let drawY = dp.y;
      if (Math.hypot(drawX - this.player.x, drawY - this.player.y) < 16) {
        const offsets = [
          [22, -2], [-22, -2], [18, -22], [-18, -22], [36, -14], [-36, -14]
        ];
        const [ox, oy] = offsets[idx % offsets.length];
        drawX = Math.max(22, Math.min(PAPER_W - 22, dp.x + ox));
        drawY = Math.max(24, Math.min(PAPER_H - 24, dp.y + oy));
      }
      drawPeerAvatar(ctx, { ...peer, x: drawX, y: drawY, emote: '' }, this.time, themeId);
      if (peer.emote) peerBubbles.push({ x: drawX, y: drawY, emote: peer.emote });
    });
    for (const pid of this.peerDrawPos.keys()) {
      if (!activePids.has(pid)) this.peerDrawPos.delete(pid);
    }

    // 손가락 위쪽 떠서 이동 중일 때, 손가락 위치와 캐릭터를 잇는 은은한 점선·터치 링
    if (this.dragging && this.dragMode === 'lift' && this.lastPtr && !this.cleared) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 77, 141, 0.48)';
      ctx.lineWidth = 2;
      ctx.setLineDash([3, 4]);
      ctx.beginPath();
      ctx.moveTo(this.lastPtr.x, this.lastPtr.y);
      ctx.lineTo(this.player.x, this.player.y + 12);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(255, 122, 168, 0.22)';
      ctx.strokeStyle = 'rgba(255, 77, 141, 0.55)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(this.lastPtr.x, this.lastPtr.y, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 주인공 (내 이름표 + 오징어땅콩식 분홍 테두리 게이지 & 빨간 점!)
    drawPlayer(ctx, this.player.x, this.player.y, this.time, {
      dragging: this.dragging,
      hurt: this.hurtTimer,
      vx: this.player.vx,
      hasShield: this.hasShield,
      themeId,
      name: this.myName,
      skillRatio: clamp(1 - this.skillCd / this.skillMaxCd, 0, 1),
      skillReady: this.skillCd <= 0
    });

    // 친구 말풍선은 모든 캐릭터 위에 또렷하게 표시
    for (const b of peerBubbles) {
      drawSpeechBubble(ctx, b.x, b.y, b.emote, this.time);
    }
    if (this.myEmote && Date.now() - this.myEmoteAt < 3800) {
      drawSpeechBubble(ctx, this.player.x, this.player.y, this.myEmote, this.time);
    }

    drawParticles(ctx, this.particles);

    ctx.restore();
  }
}
