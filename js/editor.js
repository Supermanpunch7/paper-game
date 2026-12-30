// A4 4층 종이게임 맵 에디터 (터치·마우스 배치, 이동, 패턴 편집)

import {
  PAPER_W, PAPER_H, MARGIN_L, MARGIN_R, MARGIN_T, MARGIN_B,
  drawPaperBase, drawWall, drawObstacleTrack, drawObstacle,
  drawStartFlag, drawBoss
} from './sketch.js';
import { sfx } from './sfx.js';

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function snap(v, step = 4) {
  return Math.round(v / step) * step;
}

let uidSeq = 1;
function nextId(prefix) {
  uidSeq += 1;
  return `${prefix}${Date.now().toString(36).slice(-4)}${uidSeq}`;
}

export class MapEditor {
  constructor(canvas, { onSelectChange, onTip } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.onSelectChange = onSelectChange || (() => {});
    this.onTip = onTip || (() => {});

    this.map = null;
    this.tool = 'select';
    this.selected = null; // { kind: 'wall'|'obs'|'start'|'boss', id?: string }
    this.dragging = false;
    this.dragOffset = { x: 0, y: 0 };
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

  load(map) {
    this.map = JSON.parse(JSON.stringify(map));
    if (!this.map.walls) this.map.walls = [];
    if (!this.map.obstacles) this.map.obstacles = [];
    if (!this.map.start) this.map.start = { x: 356, y: 514 };
    if (!this.map.boss) this.map.boss = { x: 356, y: 86, r: 28 };
    this.selected = null;
    this._resizeCanvas();
    this.onSelectChange(null);
  }

  getMap() {
    return JSON.parse(JSON.stringify(this.map));
  }

  setTool(tool) {
    this.tool = tool;
    const tips = {
      select: '요소를 탭해 선택하거나 끌어 옮기세요',
      wall: '종이를 탭하면 층·벽이 놓여요 (가로↔세로 전환 가능)',
      spike: '종이를 탭해 가시를 놓으세요',
      bomb: '종이를 탭해 폭탄을 놓으세요',
      mover: '종이를 탭해 움직이는 장애물을 놓으세요',
      start: '종이를 탭해 1층 시작점 위치를 옮기세요',
      boss: '종이를 탭해 보스 위치를 옮기세요',
      erase: '지울 장애물이나 층을 탭하세요'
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
    Object.assign(sel.item, patch);
    // 움직임 패턴을 켰는데 범위가 0이면 기본 범위 부여
    if (sel.kind === 'obs' && sel.item.pattern !== 'none' && (!sel.item.range || sel.item.range < 16)) {
      sel.item.range = sel.item.pattern === 'rot' ? 42 : 60;
    }
    this.onSelectChange(sel);
  }

  flipSelectedWall() {
    const sel = this.getSelectedItem();
    if (!sel || sel.kind !== 'wall') return;
    const w = sel.item;
    const cx = w.x + w.w / 2;
    const cy = w.y + w.h / 2;
    const oldW = w.w;
    w.w = w.h;
    w.h = oldW;
    w.x = clamp(snap(cx - w.w / 2), MARGIN_L, MARGIN_R - w.w);
    w.y = clamp(snap(cy - w.h / 2), MARGIN_T, MARGIN_B - w.h);
    sfx.tap();
    this.onSelectChange(sel);
  }

  adjustSelectedWallLength(delta) {
    const sel = this.getSelectedItem();
    if (!sel || sel.kind !== 'wall') return;
    const w = sel.item;
    if (w.w >= w.h) {
      w.w = clamp(w.w + delta, 36, MARGIN_R - MARGIN_L);
      w.x = clamp(w.x, MARGIN_L, MARGIN_R - w.w);
    } else {
      w.h = clamp(w.h + delta, 36, MARGIN_B - MARGIN_T);
      w.y = clamp(w.y, MARGIN_T, MARGIN_B - w.h);
    }
    sfx.tap();
    this.onSelectChange(sel);
  }

  rotateSelectedSpike() {
    const sel = this.getSelectedItem();
    if (!sel || sel.kind !== 'obs' || sel.item.type !== 'spike') return;
    sel.item.dir = ((sel.item.dir || 0) + 1) % 4;
    sfx.tap();
    this.onSelectChange(sel);
  }

  duplicateSelected() {
    const sel = this.getSelectedItem();
    if (!sel) return;
    if (sel.kind === 'obs') {
      if (this.map.obstacles.length >= 28) {
        this.onTip('장애물은 최대 28개까지 놓을 수 있어요');
        return;
      }
      const copy = {
        ...sel.item,
        id: nextId('o'),
        x: clamp(sel.item.x + 26, MARGIN_L + 20, MARGIN_R - 20),
        y: clamp(sel.item.y + 18, MARGIN_T + 20, MARGIN_B - 20)
      };
      this.map.obstacles.push(copy);
      this.selected = { kind: 'obs', id: copy.id };
      sfx.place();
      this.onSelectChange(this.getSelectedItem());
    } else if (sel.kind === 'wall') {
      if (this.map.walls.length >= 24) {
        this.onTip('층·벽은 최대 24개까지 놓을 수 있어요');
        return;
      }
      const copy = {
        ...sel.item,
        id: nextId('w'),
        x: clamp(sel.item.x + 16, MARGIN_L, MARGIN_R - sel.item.w),
        y: clamp(sel.item.y + 24, MARGIN_T, MARGIN_B - sel.item.h)
      };
      this.map.walls.push(copy);
      this.selected = { kind: 'wall', id: copy.id };
      sfx.place();
      this.onSelectChange(this.getSelectedItem());
    }
  }

  deleteSelected() {
    const sel = this.getSelectedItem();
    if (!sel) return;
    if (sel.kind === 'obs') {
      this.map.obstacles = this.map.obstacles.filter((o) => o.id !== sel.item.id);
      sfx.erase();
      this.clearSelection();
    } else if (sel.kind === 'wall') {
      this.map.walls = this.map.walls.filter((w) => w.id !== sel.item.id);
      sfx.erase();
      this.clearSelection();
    } else {
      this.onTip('시작점과 보스는 지울 수 없고 위치만 옮길 수 있어요');
    }
  }

  _hitTest(x, y) {
    // 우선순위: 장애물 > 시작점 > 보스 > 층·벽
    for (let i = this.map.obstacles.length - 1; i >= 0; i--) {
      const o = this.map.obstacles[i];
      if (Math.hypot(x - o.x, y - o.y) <= (o.size || 17) + 12) {
        return { kind: 'obs', id: o.id, cx: o.x, cy: o.y };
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
          this.map.obstacles = this.map.obstacles.filter((o) => o.id !== hit.id);
          sfx.erase();
          this.clearSelection();
        } else if (hit && hit.kind === 'wall') {
          this.map.walls = this.map.walls.filter((w) => w.id !== hit.id);
          sfx.erase();
          this.clearSelection();
        } else if (hit) {
          this.onTip('시작점과 보스는 위치 이동만 가능해요');
        }
        return;
      }

      if (this.tool === 'start') {
        this.map.start.x = clamp(snap(p.x), MARGIN_L + 22, MARGIN_R - 22);
        this.map.start.y = clamp(snap(p.y), MARGIN_T + 22, MARGIN_B - 22);
        this.selected = { kind: 'start' };
        this.dragging = true;
        this.dragOffset = { x: 0, y: 0 };
        sfx.place();
        this.onSelectChange(this.getSelectedItem());
        return;
      }

      if (this.tool === 'boss') {
        this.map.boss.x = clamp(snap(p.x), MARGIN_L + 32, MARGIN_R - 32);
        this.map.boss.y = clamp(snap(p.y), MARGIN_T + 34, MARGIN_B - 34);
        this.selected = { kind: 'boss' };
        this.dragging = true;
        this.dragOffset = { x: 0, y: 0 };
        sfx.place();
        this.onSelectChange(this.getSelectedItem());
        return;
      }

      if (this.tool === 'wall') {
        if (this.map.walls.length >= 24) {
          this.onTip('층·벽은 최대 24개까지 놓을 수 있어요');
          return;
        }
        const w = 120;
        const h = 12;
        const nw = {
          id: nextId('w'),
          x: clamp(snap(p.x - w / 2), MARGIN_L, MARGIN_R - w),
          y: clamp(snap(p.y - h / 2), MARGIN_T, MARGIN_B - h),
          w,
          h
        };
        this.map.walls.push(nw);
        this.selected = { kind: 'wall', id: nw.id };
        this.dragging = true;
        this.dragOffset = { x: nw.x - p.x, y: nw.y - p.y };
        sfx.place();
        this.onSelectChange(this.getSelectedItem());
        return;
      }

      if (this.tool === 'spike' || this.tool === 'bomb' || this.tool === 'mover') {
        if (this.map.obstacles.length >= 28) {
          this.onTip('장애물은 최대 28개까지 놓을 수 있어요');
          return;
        }
        const isMover = this.tool === 'mover';
        const no = {
          id: nextId('o'),
          type: this.tool,
          x: clamp(snap(p.x), MARGIN_L + 20, MARGIN_R - 20),
          y: clamp(snap(p.y), MARGIN_T + 20, MARGIN_B - 20),
          size: isMover ? 18 : 17,
          pattern: isMover ? 'h' : 'none',
          range: isMover ? 64 : 0,
          speed: 1.8,
          phase: 0,
          dir: 0
        };
        this.map.obstacles.push(no);
        this.selected = { kind: 'obs', id: no.id };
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
        this.dragOffset = { x: hit.cx - p.x, y: hit.cy - p.y };
        sfx.tap();
        this.onSelectChange(this.getSelectedItem());
      } else {
        this.clearSelection();
      }
    }, { passive: false });

    c.addEventListener('pointermove', (e) => {
      if (!this.dragging || e.pointerId !== this.activePointerId || !this.selected) return;
      e.preventDefault();
      const p = this._toPaperCoords(e.clientX, e.clientY);
      const sel = this.getSelectedItem();
      if (!sel) return;

      if (sel.kind === 'obs') {
        sel.item.x = clamp(snap(p.x + this.dragOffset.x), MARGIN_L + 20, MARGIN_R - 20);
        sel.item.y = clamp(snap(p.y + this.dragOffset.y), MARGIN_T + 20, MARGIN_B - 20);
      } else if (sel.kind === 'wall') {
        sel.item.x = clamp(snap(p.x + this.dragOffset.x), MARGIN_L, MARGIN_R - sel.item.w);
        sel.item.y = clamp(snap(p.y + this.dragOffset.y), MARGIN_T, MARGIN_B - sel.item.h);
      } else if (sel.kind === 'start') {
        sel.item.x = clamp(snap(p.x + this.dragOffset.x), MARGIN_L + 22, MARGIN_R - 22);
        sel.item.y = clamp(snap(p.y + this.dragOffset.y), MARGIN_T + 22, MARGIN_B - 22);
      } else if (sel.kind === 'boss') {
        sel.item.x = clamp(snap(p.x + this.dragOffset.x), MARGIN_L + 32, MARGIN_R - 32);
        sel.item.y = clamp(snap(p.y + this.dragOffset.y), MARGIN_T + 34, MARGIN_B - 34);
      }
    }, { passive: false });

    const endDrag = (e) => {
      if (e.pointerId !== this.activePointerId) return;
      this.dragging = false;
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
    this.activePointerId = null;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
  }

  _render() {
    if (!this.map) return;
    const ctx = this.ctx;
    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    drawPaperBase(ctx, { showGrid: true });

    const sel = this.selected;

    // 층 / 벽
    this.map.walls.forEach((w, i) => {
      const isSel = sel && sel.kind === 'wall' && sel.id === w.id;
      drawWall(ctx, w, i, isSel);
    });

    // 움직임 궤적
    this.map.obstacles.forEach((o) => {
      const isSel = sel && sel.kind === 'obs' && sel.id === o.id;
      drawObstacleTrack(ctx, o, isSel);
    });

    // 시작점
    drawStartFlag(ctx, this.map.start, sel && sel.kind === 'start');

    // 장애물 (에디터 모드: 고정 위치 + 움직임 미리보기 고스트)
    this.map.obstacles.forEach((o) => {
      const isSel = sel && sel.kind === 'obs' && sel.id === o.id;
      drawObstacle(ctx, o, this.time, { selected: isSel, editorMode: true });
    });

    // 보스
    drawBoss(ctx, this.map.boss, this.time, { selected: sel && sel.kind === 'boss' });

    ctx.restore();
  }
}
