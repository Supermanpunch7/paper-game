// 종이게임 스튜디오 맵 에디터 (실행 취소 Undo, 자유 벽 그리기, 기믹·대포·포탈·특수발판, 종이색·규칙)

import {
  PAPER_W, PAPER_H, MARGIN_L, MARGIN_R, MARGIN_T, MARGIN_B,
  drawPaperBase, drawWall, drawObstacleTrack, drawObstacle, drawGimmick,
  drawStartFlag, drawBoss
} from './sketch.js?v=2.8';
import { createFourFloorWalls } from './maps-seed.js?v=2.8';
import { sfx } from './sfx.js?v=2.8';

const MAX_WALLS = 120;
const MAX_OBS = 120;
const MAX_GIMMICKS = 120;
const MAX_UNDO = 30;

const OBS_TOOLS = new Set(['spike', 'bomb', 'mover', 'turret']);
const GIMMICK_TOOLS = new Set([
  'portal', 'spring', 'coin', 'key', 'door', 'checkpoint', 'boost', 'shield',
  'spawner', 'base', 'ally', 'pulse'
]);

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function snap(v, step = 2) {
  return Math.round(v / step) * step;
}

let uidSeq = 1;
function nextId(prefix) {
  uidSeq += 1;
  return `${prefix}${Date.now().toString(36).slice(-4)}${uidSeq}`;
}

export class MapEditor {
  constructor(canvas, { onSelectChange, onTip, onUndoChange } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.onSelectChange = onSelectChange || (() => {});
    this.onTip = onTip || (() => {});
    this.onUndoChange = onUndoChange || (() => {});

    this.map = null;
    this.undoStack = [];
    this.tool = 'select';
    this.selected = null; // { kind: 'wall'|'obs'|'gimmick'|'start'|'boss', id?: string }
    this.dragging = false;
    this.dragOffset = { x: 0, y: 0 };
    this.dragChanged = false;
    this.wallDraft = null;
    this.activePointerId = null;

    this.running = false;
    this.rafId = 0;
    this.time = 0;
    this.lastFrame = 0;

    this._bindInput();
  }

  _resizeCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.round(PAPER_W * dpr);
    const h = Math.round(PAPER_H * dpr);
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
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

  _pushUndo() {
    if (!this.map) return;
    this.undoStack.push(JSON.stringify(this.map));
    if (this.undoStack.length > MAX_UNDO) this.undoStack.shift();
    this.onUndoChange(this.undoStack.length > 0);
  }

  undo() {
    if (!this.undoStack.length) return;
    const savedId = this.map && this.map.id;
    this.map = JSON.parse(this.undoStack.pop());
    // 저장한 뒤 되돌려도 같은 맵으로 이어서 저장
    if (!this.map.id && savedId) this.map.id = savedId;
    this.selected = null;
    sfx.tap();
    this.onSelectChange(null);
    this.onUndoChange(this.undoStack.length > 0);
    this.onTip('직전 상태로 되돌렸어요');
  }

  load(map, { resetUndo = true } = {}) {
    this.map = JSON.parse(JSON.stringify(map));
    if (!this.map.walls) this.map.walls = [];
    if (!this.map.obstacles) this.map.obstacles = [];
    if (!this.map.gimmicks) this.map.gimmicks = [];
    if (!this.map.paper) this.map.paper = 'white';
    if (!this.map.mode) this.map.mode = 'drag';
    if (!this.map.winRule) this.map.winRule = 'boss';
    if (!this.map.surviveSec) this.map.surviveSec = 15;
    if (!this.map.killGoal) this.map.killGoal = 15;
    if (!this.map.start) this.map.start = { x: 54, y: 590 };
    if (!this.map.boss) this.map.boss = { x: 326, y: 80, r: 28, hp: 1, pattern: 'none', range: 0, speed: 1.4 };
    if (!this.map.boss.hp) this.map.boss.hp = 1;
    if (resetUndo) {
      this.undoStack = [];
      this.onUndoChange(false);
    }
    this.selected = null;
    this.wallDraft = null;
    this._resizeCanvas();
    this.onSelectChange(null);
  }

  replaceMapWithUndo(newMap) {
    this._pushUndo();
    this.load(newMap, { resetUndo: false });
  }

  getMap() {
    return JSON.parse(JSON.stringify(this.map));
  }

  setPaper(themeId) {
    if (!this.map) return;
    this._pushUndo();
    this.map.paper = themeId;
    sfx.tap();
  }

  setRules(patch) {
    if (!this.map) return;
    this._pushUndo();
    Object.assign(this.map, patch);
    sfx.tap();
  }

  applyFourFloorPreset() {
    if (!this.map) return;
    this._pushUndo();
    this.map.walls = createFourFloorWalls();
    this.selected = null;
    sfx.place();
    this.onSelectChange(null);
    this.onTip('4층 기본 틀을 깔았어요!');
  }

  clearAllElements() {
    if (!this.map) return;
    this._pushUndo();
    this.map.walls = [];
    this.map.obstacles = [];
    this.map.gimmicks = [];
    this.selected = null;
    sfx.erase();
    this.onSelectChange(null);
    this.onTip('종이를 깨끗이 비웠어요!');
  }

  setTool(tool) {
    this.tool = tool;
    this.wallDraft = null;
    const tips = {
      select: '요소를 탭해 선택·속성 편집하거나 끌어 옮기세요',
      wall: '종이를 쭉 끌어 바닥·벽·블록을 자유롭게 그리세요',
      spike: '종이 어디든 탭해 가시를 놓으세요',
      bomb: '종이 어디든 탭해 폭탄을 놓으세요',
      mover: '종이 어디든 탭해 움직이는 톱니를 놓으세요',
      turret: '종이 어디든 탭해 총알을 쏘는 대포를 놓으세요',
      portal: '포탈 2개를 놓으면 순간이동으로 연결돼요',
      spring: '닿으면 높게 튕겨 올리는 스프링 점프대',
      coin: '별 코인을 놓으세요 (코인 모으기 규칙에 활용)',
      key: '잠긴 문을 여는 황금 열쇠를 놓으세요',
      door: '열쇠를 먹기 전까지 길을 막는 자물쇠 문',
      checkpoint: '죽어도 여기서 다시 시작하는 세이브 깃발',
      boost: '화살표 방향으로 휙 밀어주는 바람 패드',
      shield: '장애물을 1번 막아주는 보호 방패',
      spawner: '무한 적 러쉬를 소환하는 유즈맵 소환 포탈 (선택 후 빠른/중갑 변경)',
      base: '적 러쉬로부터 지켜야 할 아군 기지(넥서스)',
      ally: '적을 자동 사격하는 아군 포탑 (선택 후 일반/연사/산탄/빙결 변경)',
      pulse: '바운드 리듬 폭발칸 — 경고 후 펑! (선택 후 타이밍 조절)',
      start: '캐릭터 시작 위치를 종이 어디든 옮기세요',
      boss: '보스 위치를 종이 어디든 옮기세요 (선택 후 레이드 HP 설정 가능)',
      erase: '지울 요소를 탭하세요'
    };
    this.onTip(tips[tool] || '');
    if (tool !== 'select') {
      this.selected = null;
      this.onSelectChange(null);
    }
  }

  getSelectedItem() {
    if (!this.selected || !this.map) return null;
    if (this.selected.kind === 'obs') {
      const item = this.map.obstacles.find((o) => o.id === this.selected.id);
      return item ? { kind: 'obs', item } : null;
    }
    if (this.selected.kind === 'wall') {
      const item = this.map.walls.find((w) => w.id === this.selected.id);
      return item ? { kind: 'wall', item } : null;
    }
    if (this.selected.kind === 'gimmick') {
      const item = this.map.gimmicks.find((g) => g.id === this.selected.id);
      return item ? { kind: 'gimmick', item } : null;
    }
    if (this.selected.kind === 'start') return { kind: 'start', item: this.map.start };
    if (this.selected.kind === 'boss') return { kind: 'boss', item: this.map.boss };
    return null;
  }

  clearSelection() {
    this.selected = null;
    this.onSelectChange(null);
  }

  updateSelected(patch) {
    const sel = this.getSelectedItem();
    if (!sel) return;
    this._pushUndo();
    Object.assign(sel.item, patch);
    if ((sel.kind === 'obs' || sel.kind === 'wall' || sel.kind === 'boss')
      && sel.item.pattern && sel.item.pattern !== 'none' && sel.item.pattern !== 'follow'
      && (!sel.item.range || sel.item.range < 12)) {
      sel.item.range = sel.item.pattern === 'rot' ? 42 : 56;
    }
    this.onSelectChange(sel);
  }

  flipSelectedWall() {
    const sel = this.getSelectedItem();
    if (!sel) return;
    this._pushUndo();
    if (sel.kind === 'wall') {
      const w = sel.item;
      const cx = w.x + w.w / 2;
      const cy = w.y + w.h / 2;
      const oldW = w.w;
      w.w = clamp(w.h, 8, MARGIN_R - MARGIN_L);
      w.h = clamp(oldW, 8, MARGIN_B - MARGIN_T);
      w.x = clamp(snap(cx - w.w / 2), MARGIN_L, MARGIN_R - w.w);
      w.y = clamp(snap(cy - w.h / 2), MARGIN_T, MARGIN_B - w.h);
    } else if (sel.kind === 'gimmick' && sel.item.type === 'door') {
      const g = sel.item;
      const oldW = g.w || 26;
      g.w = g.h || 54;
      g.h = oldW;
    }
    sfx.tap();
    this.onSelectChange(sel);
  }

  adjustSelectedWallDim(axis, delta) {
    const sel = this.getSelectedItem();
    if (!sel || sel.kind !== 'wall') return;
    this._pushUndo();
    const w = sel.item;
    if (axis === 'w') {
      w.w = clamp(w.w + delta, 10, MARGIN_R - MARGIN_L);
      w.x = clamp(w.x, MARGIN_L, MARGIN_R - w.w);
    } else {
      w.h = clamp(w.h + delta, 10, MARGIN_B - MARGIN_T);
      w.y = clamp(w.y, MARGIN_T, MARGIN_B - w.h);
    }
    sfx.tap();
    this.onSelectChange(sel);
  }

  adjustSelectedSize(delta) {
    const sel = this.getSelectedItem();
    if (!sel) return;
    this._pushUndo();
    if (sel.kind === 'obs') {
      sel.item.size = clamp((sel.item.size || 17) + delta, 10, 44);
    } else if (sel.kind === 'boss') {
      sel.item.r = clamp((sel.item.r || 28) + delta, 16, 48);
    }
    sfx.tap();
    this.onSelectChange(sel);
  }

  reverseSelectedMotion() {
    const sel = this.getSelectedItem();
    if (!sel || (sel.kind !== 'obs' && sel.kind !== 'wall' && sel.kind !== 'boss')) return;
    this._pushUndo();
    sel.item.speed = -(Number(sel.item.speed) || 1.8);
    sfx.tap();
    this.onSelectChange(sel);
  }

  cycleBossHp() {
    const sel = this.getSelectedItem();
    if (!sel || sel.kind !== 'boss') return;
    this._pushUndo();
    const steps = [1, 20, 35, 50, 80];
    const cur = sel.item.hp || 1;
    const idx = steps.findIndex((v) => v > cur);
    const next = idx === -1 ? steps[0] : steps[idx];
    sel.item.hp = next;
    if (next > 1) this.map.canShoot = true;
    sfx.tap();
    this.onSelectChange(sel);
  }

  rotateSelectedDir() {
    const sel = this.getSelectedItem();
    if (!sel) return;
    this._pushUndo();
    if (sel.kind === 'obs' && (sel.item.type === 'spike' || sel.item.type === 'turret')) {
      sel.item.dir = ((sel.item.dir || 0) + 1) % 4;
    } else if (sel.kind === 'gimmick' && sel.item.type === 'boost') {
      sel.item.dir = ((sel.item.dir || 0) + 1) % 4;
    } else if (sel.kind === 'gimmick' && sel.item.type === 'portal') {
      sel.item.pair = ((sel.item.pair || 0) + 1) % 3;
    } else if (sel.kind === 'gimmick' && sel.item.type === 'ally') {
      sel.item.pair = ((sel.item.pair || 0) + 1) % 4;
    } else if (sel.kind === 'gimmick' && sel.item.type === 'spawner') {
      sel.item.dir = ((sel.item.dir || 0) + 1) % 2;
    } else if (sel.kind === 'gimmick' && sel.item.type === 'pulse') {
      sel.item.phase = Number((((sel.item.phase || 0) + 0.6) % 2.4).toFixed(1));
    } else if (sel.kind === 'gimmick' && sel.item.type === 'door') {
      const oldW = sel.item.w || 26;
      sel.item.w = sel.item.h || 54;
      sel.item.h = oldW;
    }
    sfx.tap();
    this.onSelectChange(sel);
  }

  duplicateSelected() {
    const sel = this.getSelectedItem();
    if (!sel) return;
    if (sel.kind === 'obs') {
      if (this.map.obstacles.length >= MAX_OBS) return this.onTip(`장애물은 최대 ${MAX_OBS}개까지 가능해요`);
      this._pushUndo();
      const copy = {
        ...sel.item,
        id: nextId('o'),
        x: clamp(sel.item.x + 22, MARGIN_L + 10, MARGIN_R - 10),
        y: clamp(sel.item.y + 18, MARGIN_T + 10, MARGIN_B - 10)
      };
      this.map.obstacles.push(copy);
      this.selected = { kind: 'obs', id: copy.id };
    } else if (sel.kind === 'wall') {
      if (this.map.walls.length >= MAX_WALLS) return this.onTip(`벽은 최대 ${MAX_WALLS}개까지 가능해요`);
      this._pushUndo();
      const copy = {
        ...sel.item,
        id: nextId('w'),
        x: clamp(sel.item.x + 14, MARGIN_L, MARGIN_R - sel.item.w),
        y: clamp(sel.item.y + 20, MARGIN_T, MARGIN_B - sel.item.h)
      };
      this.map.walls.push(copy);
      this.selected = { kind: 'wall', id: copy.id };
    } else if (sel.kind === 'gimmick') {
      if (this.map.gimmicks.length >= MAX_GIMMICKS) return this.onTip(`기믹은 최대 ${MAX_GIMMICKS}개까지 가능해요`);
      this._pushUndo();
      const copy = {
        ...sel.item,
        id: nextId('g'),
        x: clamp(sel.item.x + 24, MARGIN_L + 12, MARGIN_R - 12),
        y: clamp(sel.item.y + 20, MARGIN_T + 12, MARGIN_B - 12)
      };
      this.map.gimmicks.push(copy);
      this.selected = { kind: 'gimmick', id: copy.id };
    } else {
      return;
    }
    sfx.place();
    this.onSelectChange(this.getSelectedItem());
  }

  deleteSelected() {
    const sel = this.getSelectedItem();
    if (!sel) return;
    if (sel.kind === 'obs') {
      this._pushUndo();
      this.map.obstacles = this.map.obstacles.filter((o) => o.id !== sel.item.id);
      sfx.erase();
      this.clearSelection();
    } else if (sel.kind === 'wall') {
      this._pushUndo();
      this.map.walls = this.map.walls.filter((w) => w.id !== sel.item.id);
      sfx.erase();
      this.clearSelection();
    } else if (sel.kind === 'gimmick') {
      this._pushUndo();
      this.map.gimmicks = this.map.gimmicks.filter((g) => g.id !== sel.item.id);
      sfx.erase();
      this.clearSelection();
    } else {
      this.onTip('시작점과 보스는 위치 이동만 가능해요');
    }
  }

  _hitTest(x, y) {
    for (let i = this.map.obstacles.length - 1; i >= 0; i--) {
      const o = this.map.obstacles[i];
      if (Math.hypot(x - o.x, y - o.y) <= (o.size || 17) + 12) {
        return { kind: 'obs', id: o.id, cx: o.x, cy: o.y };
      }
    }
    for (let i = this.map.gimmicks.length - 1; i >= 0; i--) {
      const g = this.map.gimmicks[i];
      if (g.type === 'door' || g.type === 'pulse') {
        const hw = (g.w || (g.type === 'pulse' ? 62 : 26)) / 2 + 8;
        const hh = (g.h || (g.type === 'pulse' ? 62 : 54)) / 2 + 8;
        if (Math.abs(x - g.x) <= hw && Math.abs(y - g.y) <= hh) {
          return { kind: 'gimmick', id: g.id, cx: g.x, cy: g.y };
        }
      } else if (Math.hypot(x - g.x, y - g.y) <= (g.size || 18) + 12) {
        return { kind: 'gimmick', id: g.id, cx: g.x, cy: g.y };
      }
    }
    if (Math.hypot(x - this.map.start.x, y - this.map.start.y) <= 24) {
      return { kind: 'start', cx: this.map.start.x, cy: this.map.start.y };
    }
    if (Math.hypot(x - this.map.boss.x, y - this.map.boss.y) <= (this.map.boss.r || 28) + 8) {
      return { kind: 'boss', cx: this.map.boss.x, cy: this.map.boss.y };
    }
    for (let i = this.map.walls.length - 1; i >= 0; i--) {
      const w = this.map.walls[i];
      if (x >= w.x - 10 && x <= w.x + w.w + 10 && y >= w.y - 10 && y <= w.y + w.h + 10) {
        return { kind: 'wall', id: w.id, cx: w.x, cy: w.y };
      }
    }
    return null;
  }

  _computeDraftWallRect() {
    if (!this.wallDraft) return null;
    const { sx, sy, ex, ey } = this.wallDraft;
    const dx = Math.abs(ex - sx);
    const dy = Math.abs(ey - sy);

    if (dx < 14 && dy < 14) {
      const w = 96;
      const h = 12;
      return {
        x: clamp(snap(sx - w / 2), MARGIN_L, MARGIN_R - w),
        y: clamp(snap(sy - h / 2), MARGIN_T, MARGIN_B - h),
        w,
        h
      };
    }

    let x1 = Math.min(sx, ex);
    let y1 = Math.min(sy, ey);
    let w = dx;
    let h = dy;
    if (h < 18 && w >= 20) {
      h = 12;
      y1 = (sy + ey) / 2 - 6;
    } else if (w < 18 && h >= 20) {
      w = 12;
      x1 = (sx + ex) / 2 - 6;
    }
    w = clamp(snap(w), 12, MARGIN_R - MARGIN_L);
    h = clamp(snap(h), 12, MARGIN_B - MARGIN_T);
    const x = clamp(snap(x1), MARGIN_L, MARGIN_R - w);
    const y = clamp(snap(y1), MARGIN_T, MARGIN_B - h);
    return { x, y, w, h };
  }

  _bindInput() {
    const c = this.canvas;

    c.addEventListener('pointerdown', (e) => {
      if (!this.running || !this.map) return;
      e.preventDefault();
      if (this.activePointerId !== null) return;
      this.activePointerId = e.pointerId;
      try { c.setPointerCapture(e.pointerId); } catch {}
      const p = this._toPaperCoords(e.clientX, e.clientY);

      if (this.tool === 'erase') {
        const hit = this._hitTest(p.x, p.y);
        if (hit && hit.kind === 'obs') {
          this._pushUndo();
          this.map.obstacles = this.map.obstacles.filter((o) => o.id !== hit.id);
          sfx.erase();
          this.clearSelection();
        } else if (hit && hit.kind === 'wall') {
          this._pushUndo();
          this.map.walls = this.map.walls.filter((w) => w.id !== hit.id);
          sfx.erase();
          this.clearSelection();
        } else if (hit && hit.kind === 'gimmick') {
          this._pushUndo();
          this.map.gimmicks = this.map.gimmicks.filter((g) => g.id !== hit.id);
          sfx.erase();
          this.clearSelection();
        } else if (hit) {
          this.onTip('시작점과 보스는 위치 이동만 가능해요');
        }
        return;
      }

      if (this.tool === 'start') {
        this._pushUndo();
        this.map.start.x = clamp(snap(p.x), MARGIN_L + 10, MARGIN_R - 10);
        this.map.start.y = clamp(snap(p.y), MARGIN_T + 10, MARGIN_B - 10);
        this.selected = { kind: 'start' };
        this.dragging = true;
        this.dragOffset = { x: 0, y: 0 };
        sfx.place();
        this.onSelectChange(this.getSelectedItem());
        return;
      }

      if (this.tool === 'boss') {
        this._pushUndo();
        this.map.boss.x = clamp(snap(p.x), MARGIN_L + 16, MARGIN_R - 16);
        this.map.boss.y = clamp(snap(p.y), MARGIN_T + 16, MARGIN_B - 16);
        this.selected = { kind: 'boss' };
        this.dragging = true;
        this.dragOffset = { x: 0, y: 0 };
        sfx.place();
        this.onSelectChange(this.getSelectedItem());
        return;
      }

      if (this.tool === 'wall') {
        if (this.map.walls.length >= MAX_WALLS) return this.onTip(`벽은 최대 ${MAX_WALLS}개까지 놓을 수 있어요`);
        const sx = clamp(p.x, MARGIN_L, MARGIN_R);
        const sy = clamp(p.y, MARGIN_T, MARGIN_B);
        this.wallDraft = { sx, sy, ex: sx, ey: sy };
        return;
      }

      if (OBS_TOOLS.has(this.tool)) {
        if (this.map.obstacles.length >= MAX_OBS) return this.onTip(`장애물은 최대 ${MAX_OBS}개까지 놓을 수 있어요`);
        this._pushUndo();
        const isMover = this.tool === 'mover';
        const no = {
          id: nextId('o'),
          type: this.tool,
          x: clamp(snap(p.x), MARGIN_L + 10, MARGIN_R - 10),
          y: clamp(snap(p.y), MARGIN_T + 10, MARGIN_B - 10),
          size: isMover ? 18 : 17,
          pattern: isMover ? 'h' : 'none',
          range: isMover ? 60 : 0,
          speed: 1.8,
          phase: 0,
          dir: this.tool === 'turret' ? 1 : 0
        };
        this.map.obstacles.push(no);
        this.selected = { kind: 'obs', id: no.id };
        this.dragging = true;
        this.dragOffset = { x: 0, y: 0 };
        sfx.place();
        this.onSelectChange(this.getSelectedItem());
        return;
      }

      if (GIMMICK_TOOLS.has(this.tool)) {
        if (this.map.gimmicks.length >= MAX_GIMMICKS) return this.onTip(`기믹은 최대 ${MAX_GIMMICKS}개까지 놓을 수 있어요`);
        this._pushUndo();
        // 포탈은 2개마다 자동으로 A->B->C 짝 지정
        let pair = 0;
        if (this.tool === 'portal') {
          const cnt = this.map.gimmicks.filter((g) => g.type === 'portal').length;
          pair = Math.floor(cnt / 2) % 3;
        }
        const ng = {
          id: nextId('g'),
          type: this.tool,
          x: clamp(snap(p.x), MARGIN_L + 14, MARGIN_R - 14),
          y: clamp(snap(p.y), MARGIN_T + 14, MARGIN_B - 14),
          size: this.tool === 'base' ? 24 : this.tool === 'spawner' ? 20 : this.tool === 'ally' ? 16 : 17,
          pair,
          dir: 0,
          w: this.tool === 'door' ? 24 : this.tool === 'pulse' ? 62 : undefined,
          h: this.tool === 'door' ? 56 : this.tool === 'pulse' ? 62 : undefined,
          speed: this.tool === 'spawner' ? 1.8 : this.tool === 'pulse' ? 2.0 : undefined,
          phase: (this.tool === 'spawner' || this.tool === 'pulse') ? 0 : undefined
        };
        if (this.tool === 'spawner' || this.tool === 'ally') {
          this.map.canShoot = true;
        }
        this.map.gimmicks.push(ng);
        this.selected = { kind: 'gimmick', id: ng.id };
        this.dragging = true;
        this.dragOffset = { x: 0, y: 0 };
        sfx.place();
        this.onSelectChange(this.getSelectedItem());
        return;
      }

      // select 모드
      const hit = this._hitTest(p.x, p.y);
      if (hit) {
        this.selected = { kind: hit.kind, id: hit.id };
        this.dragging = true;
        this.dragChanged = false;
        this.dragOffset = { x: hit.cx - p.x, y: hit.cy - p.y };
        sfx.tap();
        this.onSelectChange(this.getSelectedItem());
      } else {
        this.clearSelection();
      }
    }, { passive: false });

    c.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.activePointerId) return;
      e.preventDefault();
      const p = this._toPaperCoords(e.clientX, e.clientY);

      if (this.wallDraft) {
        this.wallDraft.ex = clamp(p.x, MARGIN_L, MARGIN_R);
        this.wallDraft.ey = clamp(p.y, MARGIN_T, MARGIN_B);
        return;
      }

      if (!this.dragging || !this.selected) return;
      const sel = this.getSelectedItem();
      if (!sel) return;

      if (!this.dragChanged && this.tool === 'select') {
        this._pushUndo();
        this.dragChanged = true;
      }

      if (sel.kind === 'obs' || sel.kind === 'gimmick') {
        sel.item.x = clamp(snap(p.x + this.dragOffset.x), MARGIN_L + 10, MARGIN_R - 10);
        sel.item.y = clamp(snap(p.y + this.dragOffset.y), MARGIN_T + 10, MARGIN_B - 10);
      } else if (sel.kind === 'wall') {
        sel.item.x = clamp(snap(p.x + this.dragOffset.x), MARGIN_L, MARGIN_R - sel.item.w);
        sel.item.y = clamp(snap(p.y + this.dragOffset.y), MARGIN_T, MARGIN_B - sel.item.h);
      } else if (sel.kind === 'start') {
        sel.item.x = clamp(snap(p.x + this.dragOffset.x), MARGIN_L + 10, MARGIN_R - 10);
        sel.item.y = clamp(snap(p.y + this.dragOffset.y), MARGIN_T + 10, MARGIN_B - 10);
      } else if (sel.kind === 'boss') {
        sel.item.x = clamp(snap(p.x + this.dragOffset.x), MARGIN_L + 16, MARGIN_R - 16);
        sel.item.y = clamp(snap(p.y + this.dragOffset.y), MARGIN_T + 16, MARGIN_B - 16);
      }
    }, { passive: false });

    const endDrag = (e) => {
      if (e.pointerId !== this.activePointerId) return;
      if (this.wallDraft) {
        const rect = this._computeDraftWallRect();
        this.wallDraft = null;
        if (rect) {
          this._pushUndo();
          const nw = { id: nextId('w'), kind: 'solid', pattern: 'none', range: 0, speed: 1.6, ...rect };
          this.map.walls.push(nw);
          this.selected = { kind: 'wall', id: nw.id };
          sfx.place();
          this.onSelectChange(this.getSelectedItem());
        }
      }
      this.dragging = false;
      this.dragChanged = false;
      this.activePointerId = null;
    };
    c.addEventListener('pointerup', endDrag);
    c.addEventListener('pointercancel', endDrag);
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.lastFrame = performance.now();
    const tick = (now) => {
      if (!this.running) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrame) / 1000));
      this.lastFrame = now;
      this.time += dt;
      this._render();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  stop() {
    this.running = false;
    this.dragging = false;
    this.wallDraft = null;
    this.activePointerId = null;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
  }

  _render() {
    if (!this.map) return;
    const ctx = this.ctx;
    const themeId = this.map.paper || 'white';
    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    drawPaperBase(ctx, { themeId, showGrid: true });

    const sel = this.selected;

    // 바운드 폭발칸은 벽 아래 바닥층에 그림
    this.map.gimmicks.forEach((g) => {
      if (g.type !== 'pulse') return;
      const isSel = sel && sel.kind === 'gimmick' && sel.id === g.id;
      drawGimmick(ctx, g, this.time, { selected: isSel, themeId });
    });

    this.map.walls.forEach((w, i) => {
      const isSel = sel && sel.kind === 'wall' && sel.id === w.id;
      drawWall(ctx, w, i, { selected: isSel, themeId, t: this.time, editorMode: true });
    });

    if (this.wallDraft) {
      const preview = this._computeDraftWallRect();
      if (preview) {
        ctx.save();
        ctx.globalAlpha = 0.72;
        drawWall(ctx, { ...preview, kind: 'solid' }, 99, { selected: true, themeId, editorMode: true });
        ctx.restore();
      }
    }

    this.map.obstacles.forEach((o) => {
      const isSel = sel && sel.kind === 'obs' && sel.id === o.id;
      drawObstacleTrack(ctx, o, { selected: isSel, themeId });
    });

    this.map.gimmicks.forEach((g) => {
      if (g.type === 'pulse') return;
      const isSel = sel && sel.kind === 'gimmick' && sel.id === g.id;
      drawGimmick(ctx, g, this.time, { selected: isSel, themeId });
    });

    drawStartFlag(ctx, this.map.start, sel && sel.kind === 'start', themeId);

    this.map.obstacles.forEach((o) => {
      const isSel = sel && sel.kind === 'obs' && sel.id === o.id;
      drawObstacle(ctx, o, this.time, { selected: isSel, editorMode: true, themeId });
    });

    if (this.map.boss) {
      if (this.map.boss.pattern && this.map.boss.pattern !== 'none') {
        drawObstacleTrack(ctx, this.map.boss, { selected: sel && sel.kind === 'boss', themeId });
      }
      drawBoss(ctx, this.map.boss, this.time, { selected: sel && sel.kind === 'boss', themeId });
    }

    ctx.restore();
  }
}
