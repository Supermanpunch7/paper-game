// 모바일 풀스크린 종이 질감 & 연필·색연필 손그림 2D 렌더러
// 기본 흰 종이 + 9가지 종이 테마 + 로블록스/유니티급 2D 기믹/오브젝트 전부 지원

export const PAPER_W = 390;
export const PAPER_H = 660;
export const MARGIN_L = 10;
export const MARGIN_R = 380;
export const MARGIN_T = 10;
export const MARGIN_B = 650;

export const PAPER_THEMES = {
  white: {
    id: 'white', name: '흰 종이', swatch: '#ffffff',
    bg0: '#ffffff', bg1: '#faf9f5', bg2: '#f1efe8',
    ink: '#241e1a', wall: '#ebe7dc', wallHatch: 'rgba(60,52,44,0.22)',
    speck: 'rgba(120,112,102,0.06)', fold: 'rgba(120,112,102,0.055)', dark: false
  },
  cream: {
    id: 'cream', name: '공책 크림', swatch: '#f8f0dc',
    bg0: '#fbf5e6', bg1: '#f5ebd4', bg2: '#eadbc0',
    ink: '#2b1a14', wall: '#e2cfa9', wallHatch: 'rgba(63,48,40,0.3)',
    speck: 'rgba(130,96,58,0.08)', fold: 'rgba(120,88,52,0.06)', dark: false
  },
  grid: {
    id: 'grid', name: '모눈종이', swatch: '#edf6ff',
    bg0: '#fcfdff', bg1: '#f5faff', bg2: '#ebf3fc',
    ink: '#202b3c', wall: '#d6e5f5', wallHatch: 'rgba(42,74,114,0.26)',
    speck: 'rgba(80,115,155,0.05)', fold: 'rgba(70,110,160,0.06)', pattern: 'grid', dark: false
  },
  lined: {
    id: 'lined', name: '줄노트', swatch: '#fffef2',
    bg0: '#fffefb', bg1: '#fbf9ef', bg2: '#f3efe0',
    ink: '#262320', wall: '#e7e1d1', wallHatch: 'rgba(60,54,46,0.26)',
    speck: 'rgba(120,108,90,0.06)', fold: 'rgba(120,108,90,0.05)', pattern: 'lined', dark: false
  },
  pink: {
    id: 'pink', name: '분홍 색종이', swatch: '#ffe5eb',
    bg0: '#fff4f6', bg1: '#fee9ee', bg2: '#fadce3',
    ink: '#3a1f27', wall: '#f6cad4', wallHatch: 'rgba(120,46,66,0.24)',
    speck: 'rgba(155,70,92,0.07)', fold: 'rgba(155,70,92,0.05)', dark: false
  },
  sky: {
    id: 'sky', name: '하늘 색종이', swatch: '#dff1ff',
    bg0: '#f3faff', bg1: '#e7f4ff', bg2: '#d8ecfc',
    ink: '#1d2d3e', wall: '#c7e0f7', wallHatch: 'rgba(38,76,112,0.24)',
    speck: 'rgba(55,105,150,0.06)', fold: 'rgba(55,105,150,0.05)', dark: false
  },
  mint: {
    id: 'mint', name: '연두 색종이', swatch: '#e2f7de',
    bg0: '#f4fcf2', bg1: '#e9f8e6', bg2: '#dbf2d7',
    ink: '#1f3321', wall: '#c9e8c3', wallHatch: 'rgba(42,92,46,0.25)',
    speck: 'rgba(60,120,66,0.06)', fold: 'rgba(60,120,66,0.05)', dark: false
  },
  yellow: {
    id: 'yellow', name: '노랑 도화지', swatch: '#fff2b8',
    bg0: '#fffce8', bg1: '#fdf5d2', bg2: '#f6e9b5',
    ink: '#332612', wall: '#edd98f', wallHatch: 'rgba(105,78,24,0.26)',
    speck: 'rgba(135,100,32,0.07)', fold: 'rgba(135,100,32,0.05)', dark: false
  },
  chalk: {
    id: 'chalk', name: '칠판 분필', swatch: '#283d31',
    bg0: '#2b4034', bg1: '#24372c', bg2: '#1b2b22',
    ink: '#f5f8f3', wall: '#415e4d', wallHatch: 'rgba(245,248,243,0.28)',
    speck: 'rgba(255,255,255,0.07)', fold: 'rgba(255,255,255,0.05)', dark: true
  }
};

export function getTheme(id) {
  return PAPER_THEMES[id] || PAPER_THEMES.white;
}

function hashNum(seed) {
  let s = (seed * 2654435761) >>> 0;
  s = ((s ^ (s >>> 16)) * 2246822519) >>> 0;
  s = ((s ^ (s >>> 13)) * 3266489917) >>> 0;
  return ((s ^ (s >>> 16)) >>> 0) / 4294967296;
}

function jitter(seed, amp = 1.1) {
  return (hashNum(seed) - 0.5) * 2 * amp;
}

export function sketchLine(ctx, x1, y1, x2, y2, seed = 1, width = 2.3, color = '#241e1a', dark = false) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  const segs = Math.max(2, Math.min(14, Math.ceil(len / 36)));

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (let pass = 0; pass < 2; pass++) {
    ctx.beginPath();
    ctx.strokeStyle = pass === 0
      ? color
      : dark ? 'rgba(245, 248, 243, 0.36)' : 'rgba(63, 48, 40, 0.36)';
    ctx.lineWidth = pass === 0 ? width : Math.max(1, width * 0.52);
    const amp = pass === 0 ? 0.9 : 1.5;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const edgeScale = i === 0 || i === segs ? 0.35 : 1;
      const px = x1 + dx * t + jitter(seed + pass * 97 + i * 13, amp * edgeScale);
      const py = y1 + dy * t + jitter(seed + pass * 131 + i * 29, amp * edgeScale);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }
  ctx.restore();
}

const paperCache = new Map();

function getPaperTexture(themeId = 'white') {
  const theme = getTheme(themeId);
  if (paperCache.has(theme.id)) return paperCache.get(theme.id);

  const scale = 2;
  const c = document.createElement('canvas');
  c.width = PAPER_W * scale;
  c.height = PAPER_H * scale;
  const ctx = c.getContext('2d');
  ctx.scale(scale, scale);

  const grad = ctx.createRadialGradient(PAPER_W * 0.48, PAPER_H * 0.45, 30, PAPER_W * 0.5, PAPER_H * 0.5, 440);
  grad.addColorStop(0, theme.bg0);
  grad.addColorStop(0.75, theme.bg1);
  grad.addColorStop(1, theme.bg2);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, PAPER_W, PAPER_H);

  // 모눈종이 / 줄노트 무늬
  if (theme.pattern === 'grid') {
    ctx.strokeStyle = 'rgba(105, 160, 215, 0.22)';
    ctx.lineWidth = 0.9;
    for (let x = MARGIN_L; x <= MARGIN_R; x += 20) {
      ctx.beginPath(); ctx.moveTo(x, MARGIN_T); ctx.lineTo(x, MARGIN_B); ctx.stroke();
    }
    for (let y = MARGIN_T; y <= MARGIN_B; y += 20) {
      ctx.beginPath(); ctx.moveTo(MARGIN_L, y); ctx.lineTo(MARGIN_R, y); ctx.stroke();
    }
  } else if (theme.pattern === 'lined') {
    ctx.strokeStyle = 'rgba(110, 155, 210, 0.24)';
    ctx.lineWidth = 1;
    for (let y = MARGIN_T + 26; y < MARGIN_B; y += 26) {
      ctx.beginPath(); ctx.moveTo(MARGIN_L, y); ctx.lineTo(MARGIN_R, y); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(220, 95, 95, 0.28)';
    ctx.beginPath(); ctx.moveTo(MARGIN_L + 36, MARGIN_T); ctx.lineTo(MARGIN_L + 36, MARGIN_B); ctx.stroke();
  }

  // 미세한 종이 섬유/분필 질감
  for (let i = 0; i < 520; i++) {
    const x = hashNum(i * 17 + 3) * PAPER_W;
    const y = hashNum(i * 31 + 7) * PAPER_H;
    const r = 0.4 + hashNum(i * 43 + 11) * 1.0;
    ctx.fillStyle = theme.speck;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // 은은한 종이 접힘 자국
  ctx.fillStyle = theme.fold;
  ctx.fillRect(0, PAPER_H * 0.5 - 1, PAPER_W, 1.5);
  ctx.fillRect(PAPER_W * 0.5 - 1, 0, 1.5, PAPER_H);

  // 연필 외곽선
  sketchLine(ctx, MARGIN_L, MARGIN_T, MARGIN_R, MARGIN_T, 11, 2.4, theme.ink, theme.dark);
  sketchLine(ctx, MARGIN_R, MARGIN_T, MARGIN_R, MARGIN_B, 22, 2.4, theme.ink, theme.dark);
  sketchLine(ctx, MARGIN_R, MARGIN_B, MARGIN_L, MARGIN_B, 33, 2.4, theme.ink, theme.dark);
  sketchLine(ctx, MARGIN_L, MARGIN_B, MARGIN_L, MARGIN_T, 44, 2.4, theme.ink, theme.dark);

  paperCache.set(theme.id, c);
  return c;
}

export function drawPaperBase(ctx, { themeId = 'white', showGrid = false } = {}) {
  const theme = getTheme(themeId);
  ctx.drawImage(getPaperTexture(theme.id), 0, 0, PAPER_W, PAPER_H);

  if (showGrid && theme.pattern !== 'grid') {
    ctx.save();
    ctx.strokeStyle = theme.dark ? 'rgba(255,255,255,0.09)' : 'rgba(95, 130, 175, 0.13)';
    ctx.lineWidth = 1;
    for (let x = MARGIN_L + 20; x < MARGIN_R; x += 20) {
      ctx.beginPath(); ctx.moveTo(x, MARGIN_T); ctx.lineTo(x, MARGIN_B); ctx.stroke();
    }
    for (let y = MARGIN_T + 20; y < MARGIN_B; y += 20) {
      ctx.beginPath(); ctx.moveTo(MARGIN_L, y); ctx.lineTo(MARGIN_R, y); ctx.stroke();
    }
    ctx.restore();
  }
}

// 벽 현재 위치 계산 (움직이는 발판 지원!)
export function getWallRect(wall, t) {
  const pat = wall.pattern || 'none';
  const range = Number(wall.range) || 0;
  const speed = Number(wall.speed) || 1.6;
  const phase = Number(wall.phase) || 0;
  let x = wall.x;
  let y = wall.y;
  if (pat === 'h' && range > 0) x += Math.sin(t * speed + phase) * range;
  else if (pat === 'v' && range > 0) y += Math.sin(t * speed + phase) * range;
  return { x, y, w: wall.w, h: wall.h };
}

export function isWallSolidAt(wall, t) {
  if (wall.kind !== 'vanish') return true;
  // 2.4초 켜짐 / 1.4초 사라짐
  const cycle = (t + (Number(wall.phase) || 0)) % 3.8;
  return cycle < 2.4;
}

export function drawWall(ctx, wall, idx = 1, { selected = false, themeId = 'white', t = 0, editorMode = false } = {}) {
  const theme = getTheme(themeId);
  const rect = editorMode ? wall : getWallRect(wall, t);
  const { x, y, w, h } = rect;
  const seed = (idx + 1) * 137 + Math.round(wall.x * 3 + wall.y * 7);
  const solid = editorMode ? true : isWallSolidAt(wall, t);
  const kind = wall.kind || 'solid';

  ctx.save();
  if (kind === 'vanish' && !solid) {
    ctx.globalAlpha = 0.25;
  } else if (kind === 'vanish' && !editorMode) {
    const cycle = (t + (Number(wall.phase) || 0)) % 3.8;
    if (cycle > 1.85 && Math.floor(t * 14) % 2 === 0) ctx.globalAlpha = 0.55;
  }

  // 움직이는 발판 궤적
  if ((wall.pattern === 'h' || wall.pattern === 'v') && (wall.range || 0) > 0) {
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = theme.dark ? 'rgba(255,255,255,0.28)' : 'rgba(65, 52, 42, 0.26)';
    ctx.lineWidth = 1.4;
    const cx = wall.x + wall.w / 2;
    const cy = wall.y + wall.h / 2;
    ctx.beginPath();
    if (wall.pattern === 'h') {
      ctx.moveTo(cx - wall.range, cy);
      ctx.lineTo(cx + wall.range, cy);
    } else {
      ctx.moveTo(cx, cy - wall.range);
      ctx.lineTo(cx, cy + wall.range);
    }
    ctx.stroke();
    ctx.restore();
  }

  const fillMap = {
    solid: theme.wall,
    bounce: '#b9eb9b',
    ice: '#c6ecff',
    vanish: '#f7d9c4'
  };
  ctx.fillStyle = selected ? '#ffe28a' : (fillMap[kind] || theme.wall);
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 3);
  ctx.fill();

  // 연필 빗금 해칭
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x + 1, y + 1, Math.max(0, w - 2), Math.max(0, h - 2), 2);
  ctx.clip();
  ctx.strokeStyle = selected
    ? 'rgba(195, 115, 20, 0.48)'
    : kind === 'ice'
      ? 'rgba(255,255,255,0.7)'
      : theme.wallHatch;
  ctx.lineWidth = kind === 'ice' ? 2 : 1.3;
  const span = w + h;
  for (let d = -h; d < span; d += 9) {
    ctx.beginPath();
    ctx.moveTo(x + d, y + h);
    ctx.lineTo(x + d + h * 0.9, y);
    ctx.stroke();
  }
  ctx.restore();

  if (kind === 'vanish') {
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = theme.ink;
    ctx.lineWidth = 2.2;
    ctx.strokeRect(x, y, w, h);
    ctx.setLineDash([]);
  } else {
    sketchLine(ctx, x, y, x + w, y, seed + 1, 2.2, theme.ink, theme.dark);
    sketchLine(ctx, x + w, y, x + w, y + h, seed + 2, 2.0, theme.ink, theme.dark);
    sketchLine(ctx, x + w, y + h, x, y + h, seed + 3, 2.2, theme.ink, theme.dark);
    sketchLine(ctx, x, y + h, x, y, seed + 4, 2.0, theme.ink, theme.dark);
  }

  if (selected) {
    ctx.strokeStyle = '#d83b2d';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 3]);
    ctx.strokeRect(x - 4, y - 4, w + 8, h + 8);
  }
  ctx.restore();
}

// 장애물 현재 위치 계산 (고정 / 좌우 / 상하 / 회전 / 순찰)
export function getObstaclePos(obs, t, runtimePos = null) {
  if (runtimePos && obs.pattern === 'follow') return runtimePos;
  const pat = obs.pattern || 'none';
  const range = Number(obs.range) || 0;
  const speed = Number(obs.speed) || 1.8;
  const phase = Number(obs.phase) || 0;
  if (pat === 'h' && range > 0) {
    return { x: obs.x + Math.sin(t * speed + phase) * range, y: obs.y };
  }
  if (pat === 'v' && range > 0) {
    return { x: obs.x, y: obs.y + Math.sin(t * speed + phase) * range };
  }
  if (pat === 'rot' && range > 0) {
    return {
      x: obs.x + Math.cos(t * speed + phase) * range,
      y: obs.y + Math.sin(t * speed + phase) * range
    };
  }
  if (pat === 'patrol' && range > 0) {
    const p = ((t * Math.abs(speed) * 0.25 + phase) % 4 + 4) % 4;
    const seg = Math.floor(p);
    const f = p - seg;
    const r = range * 0.8;
    const corners = [
      { x: obs.x - r, y: obs.y - r * 0.6 },
      { x: obs.x + r, y: obs.y - r * 0.6 },
      { x: obs.x + r, y: obs.y + r * 0.6 },
      { x: obs.x - r, y: obs.y + r * 0.6 }
    ];
    const a = corners[seg];
    const b = corners[(seg + 1) % 4];
    return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
  }
  return { x: obs.x, y: obs.y };
}

export function drawObstacleTrack(ctx, obs, { selected = false, themeId = 'white' } = {}) {
  const pat = obs.pattern || 'none';
  const range = Number(obs.range) || 0;
  if (pat === 'none' || (pat !== 'follow' && range <= 0)) return;
  const theme = getTheme(themeId);

  ctx.save();
  ctx.setLineDash([4, 4]);
  ctx.strokeStyle = selected
    ? 'rgba(216, 59, 45, 0.78)'
    : theme.dark ? 'rgba(255,255,255,0.28)' : 'rgba(72, 52, 38, 0.28)';
  ctx.lineWidth = selected ? 2 : 1.4;

  if (pat === 'h') {
    ctx.beginPath(); ctx.moveTo(obs.x - range, obs.y); ctx.lineTo(obs.x + range, obs.y); ctx.stroke();
  } else if (pat === 'v') {
    ctx.beginPath(); ctx.moveTo(obs.x, obs.y - range); ctx.lineTo(obs.x, obs.y + range); ctx.stroke();
  } else if (pat === 'rot') {
    ctx.beginPath(); ctx.arc(obs.x, obs.y, range, 0, Math.PI * 2); ctx.stroke();
  } else if (pat === 'patrol') {
    const r = range * 0.8;
    ctx.strokeRect(obs.x - r, obs.y - r * 0.6, r * 2, r * 1.2);
  } else if (pat === 'follow') {
    ctx.beginPath(); ctx.arc(obs.x, obs.y, Math.max(36, range || 65), 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();
}

export function drawObstacle(ctx, obs, t, { selected = false, editorMode = false, themeId = 'white', runtimePos = null, aimAngle = null } = {}) {
  const theme = getTheme(themeId);
  const INK = theme.dark ? '#f5f8f3' : '#241e1a';
  const pos = editorMode ? { x: obs.x, y: obs.y } : getObstaclePos(obs, t, runtimePos);
  const s = obs.size || 17;

  ctx.save();
  ctx.translate(pos.x, pos.y);

  if (obs.type === 'spike') {
    ctx.rotate((obs.dir || 0) * (Math.PI / 2));
    const w = s * 1.12;
    const h = s * 1.02;
    ctx.fillStyle = '#e65a44';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.3;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-w, h * 0.55);
    ctx.lineTo(-w * 0.62, -h * 0.85);
    ctx.lineTo(-w * 0.22, h * 0.4);
    ctx.lineTo(0, -h);
    ctx.lineTo(w * 0.22, h * 0.4);
    ctx.lineTo(w * 0.62, -h * 0.85);
    ctx.lineTo(w, h * 0.55);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (obs.type === 'bomb') {
    const r = s * 0.86;
    const pulse = 1 + Math.sin(t * 7 + (obs.phase || 0)) * 0.04;
    ctx.scale(pulse, pulse);

    ctx.fillStyle = theme.dark ? '#23201e' : '#3f352e';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, 2, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fff9ec';
    ctx.beginPath();
    ctx.ellipse(-r * 0.34, -r * 0.16, r * 0.24, r * 0.16, -0.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#c9a66b';
    ctx.fillRect(-4, -r - 2, 8, 5);
    ctx.strokeRect(-4, -r - 2, 8, 5);
    ctx.beginPath();
    ctx.moveTo(0, -r - 2);
    ctx.quadraticCurveTo(6, -r - 9, 11, -r - 5);
    ctx.lineWidth = 2.1;
    ctx.stroke();

    const sp = 0.8 + Math.sin(t * 18 + (obs.phase || 0)) * 0.35;
    ctx.save();
    ctx.translate(11, -r - 5);
    ctx.scale(sp, sp);
    ctx.fillStyle = '#ffca28';
    ctx.strokeStyle = '#d83b2d';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const ang = (i * Math.PI) / 4;
      const rr = i % 2 === 0 ? 5.8 : 2.4;
      if (i === 0) ctx.moveTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
      else ctx.lineTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  } else if (obs.type === 'turret') {
    const r = s * 0.92;
    const ang = aimAngle !== null ? aimAngle : ((obs.dir || 0) * Math.PI / 2 - Math.PI / 2);
    // 포신
    ctx.save();
    ctx.rotate(ang);
    ctx.fillStyle = '#5c544e';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.3;
    ctx.beginPath();
    ctx.roundRect(2, -5.5, r + 9, 11, 3);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // 대포 몸통
    ctx.fillStyle = '#7b685a';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.88, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 조준 표시 (추격 패턴이면 빨간 렌즈)
    ctx.fillStyle = obs.pattern === 'follow' ? '#ff5252' : '#ffca28';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.34, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    // mover 톱니
    const r = s * 0.95;
    ctx.save();
    ctx.rotate(editorMode ? 0 : t * 3.4);
    ctx.fillStyle = obs.pattern === 'follow' ? '#ff5c72' : '#ff9f43';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.3;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    const teeth = 8;
    for (let i = 0; i < teeth * 2; i++) {
      const ang = (i * Math.PI) / teeth;
      const rr = i % 2 === 0 ? r * 1.1 : r * 0.72;
      if (i === 0) ctx.moveTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
      else ctx.lineTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = '#fff9ec';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.55, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#241e1a';
    ctx.beginPath();
    ctx.arc(-3.2, 0.5, 1.7, 0, Math.PI * 2);
    ctx.arc(3.2, 0.5, 1.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-5.5, -2.8); ctx.lineTo(-1.4, -1.4);
    ctx.moveTo(5.5, -2.8); ctx.lineTo(1.4, -1.4);
    ctx.strokeStyle = '#241e1a';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  if (selected) {
    ctx.strokeStyle = '#d83b2d';
    ctx.lineWidth = 2.2;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.arc(0, 0, s + 8, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  if (editorMode && obs.pattern && obs.pattern !== 'none' && obs.pattern !== 'follow' && obs.range > 0) {
    const ghost = getObstaclePos(obs, t);
    ctx.save();
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = '#d83b2d';
    ctx.beginPath();
    ctx.arc(ghost.x, ghost.y, Math.max(5, s * 0.42), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

export function drawBullet(ctx, b, themeId = 'white') {
  const theme = getTheme(themeId);
  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.fillStyle = '#ff6b35';
  ctx.strokeStyle = theme.dark ? '#f5f8f3' : '#241e1a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, b.r || 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ffea80';
  ctx.beginPath();
  ctx.arc(-1.5, -1.5, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// 로블록스/유니티 기믹 오브젝트 그리기
const PORTAL_COLORS = ['#3b9eff', '#ff8c38', '#a259ff'];

export function drawGimmick(ctx, g, t, { selected = false, themeId = 'white', collected = false, active = false } = {}) {
  if (collected) return;
  const theme = getTheme(themeId);
  const INK = theme.dark ? '#f5f8f3' : '#241e1a';
  const s = g.size || 18;

  ctx.save();
  ctx.translate(g.x, g.y);

  if (g.type === 'portal') {
    const col = PORTAL_COLORS[(g.pair || 0) % PORTAL_COLORS.length];
    ctx.save();
    ctx.rotate(t * 2.6);
    ctx.fillStyle = col;
    ctx.globalAlpha = 0.24;
    ctx.beginPath(); ctx.arc(0, 0, s, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = col;
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let a = 0; a < Math.PI * 3.4; a += 0.25) {
      const rr = (a / (Math.PI * 3.4)) * s;
      const px = Math.cos(a) * rr;
      const py = Math.sin(a) * rr;
      if (a === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 0, s, 0, Math.PI * 2); ctx.stroke();
    ctx.font = '900 10px sans-serif';
    ctx.fillStyle = INK;
    ctx.textAlign = 'center';
    ctx.fillText(['A', 'B', 'C'][(g.pair || 0) % 3], 0, 3.5);
  } else if (g.type === 'spring') {
    const bounce = active ? 0.65 : 1;
    ctx.scale(1, bounce);
    // 지그재그 스프링
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-11, 10); ctx.lineTo(11, 5); ctx.lineTo(-11, 0); ctx.lineTo(11, -5);
    ctx.stroke();
    // 상단 패드
    ctx.fillStyle = '#ffca28';
    ctx.beginPath();
    ctx.roundRect(-15, -12, 30, 8, 3);
    ctx.fill();
    ctx.stroke();
    // 바닥
    ctx.beginPath(); ctx.moveTo(-14, 11); ctx.lineTo(14, 11); ctx.stroke();
  } else if (g.type === 'coin') {
    const bob = Math.sin(t * 4.5 + g.x * 0.05) * 2.5;
    ctx.translate(0, bob);
    ctx.fillStyle = '#ffd43b';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const ang = -Math.PI / 2 + (i * Math.PI) / 5;
      const rr = i % 2 === 0 ? 13 : 6;
      if (i === 0) ctx.moveTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
      else ctx.lineTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (g.type === 'key') {
    const bob = Math.sin(t * 4 + g.y * 0.04) * 2.5;
    ctx.translate(0, bob);
    ctx.strokeStyle = INK;
    ctx.fillStyle = '#ffca28';
    ctx.lineWidth = 2.3;
    ctx.beginPath(); ctx.arc(-6, 0, 7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = theme.bg0;
    ctx.beginPath(); ctx.arc(-6, 0, 2.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(1, 0); ctx.lineTo(14, 0);
    ctx.moveTo(10, 0); ctx.lineTo(10, 5);
    ctx.moveTo(14, 0); ctx.lineTo(14, 6);
    ctx.stroke();
  } else if (g.type === 'door') {
    const w = g.w || 26;
    const h = g.h || 54;
    ctx.fillStyle = '#d49a4a';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.roundRect(-w / 2, -h / 2, w, h, 4);
    ctx.fill();
    ctx.stroke();
    // 자물쇠
    ctx.fillStyle = '#ffca28';
    ctx.beginPath(); ctx.roundRect(-7, -2, 14, 11, 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, -2, 5, Math.PI, 0); ctx.stroke();
  } else if (g.type === 'checkpoint') {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-8, 14); ctx.lineTo(-8, -15); ctx.stroke();
    ctx.fillStyle = active ? '#4f95d9' : '#c9d6e2';
    ctx.beginPath();
    ctx.moveTo(-8, -15);
    ctx.lineTo(12, -9 + (active ? Math.sin(t * 8) * 2 : 0));
    ctx.lineTo(-8, -2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.font = '900 9px sans-serif';
    ctx.fillStyle = active ? '#2c6eb5' : INK;
    ctx.textAlign = 'center';
    ctx.fillText(active ? '저장됨' : '세이브', 0, 25);
  } else if (g.type === 'boost') {
    ctx.rotate((g.dir || 0) * (Math.PI / 2));
    ctx.fillStyle = 'rgba(79, 195, 247, 0.25)';
    ctx.strokeStyle = '#2980b9';
    ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.roundRect(-16, -16, 32, 32, 7); ctx.fill(); ctx.stroke();
    // 2중 화살표 (기본 위쪽)
    const shift = (t * 20) % 8;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let k = -1; k <= 0; k++) {
      const yy = 6 + k * 9 - shift * 0.6;
      ctx.beginPath();
      ctx.moveTo(-7, yy + 4); ctx.lineTo(0, yy - 3); ctx.lineTo(7, yy + 4);
      ctx.stroke();
    }
  } else if (g.type === 'shield') {
    const bob = Math.sin(t * 4.5) * 2;
    ctx.translate(0, bob);
    ctx.fillStyle = '#5bc0eb';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.3;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(0, -13);
    ctx.lineTo(12, -8);
    ctx.lineTo(10, 4);
    ctx.quadraticCurveTo(0, 14, 0, 14);
    ctx.quadraticCurveTo(0, 14, -10, 4);
    ctx.lineTo(-12, -8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(-3, -4, 2.5, 0, Math.PI * 2); ctx.fill();
  } else if (g.type === 'spawner') {
    // 적 소환기 (스타 유즈맵 무한 러쉬 해처리/게이트웨이 느낌)
    ctx.save();
    ctx.rotate(-t * 2.2);
    ctx.fillStyle = '#8b5cf6';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      const rr = i % 2 === 0 ? s * 1.08 : s * 0.78;
      if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
      else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = '#3b0764';
    ctx.beginPath(); ctx.arc(0, 0, s * 0.52, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ff5c72';
    ctx.beginPath(); ctx.arc(0, 0, s * 0.24 + Math.sin(t * 7) * 1.4, 0, Math.PI * 2); ctx.fill();
    ctx.font = '900 9px sans-serif';
    ctx.fillStyle = theme.dark ? '#e9d5ff' : '#581c87';
    ctx.textAlign = 'center';
    ctx.fillText('소환기', 0, s + 12);
  } else if (g.type === 'base') {
    // 아군 기지 / 넥서스 (디펜스 목표)
    const r = Math.max(20, s);
    ctx.fillStyle = '#3b9eff';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.lineTo(r * 0.92, -r * 0.32);
    ctx.lineTo(r * 0.72, r * 0.86);
    ctx.lineTo(-r * 0.72, r * 0.86);
    ctx.lineTo(-r * 0.92, -r * 0.32);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#e0f2fe';
    ctx.beginPath(); ctx.arc(0, 0, r * 0.38, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    // 기지 HP 바
    const maxHp = g.maxHp || 10;
    const curHp = typeof g.curHp === 'number' ? g.curHp : maxHp;
    const bw = 40;
    ctx.fillStyle = '#241e1a';
    ctx.fillRect(-bw / 2 - 1, -r - 12, bw + 2, 7);
    ctx.fillStyle = curHp <= maxHp * 0.3 ? '#ef4444' : '#4ade80';
    ctx.fillRect(-bw / 2, -r - 11, bw * Math.max(0, curHp / maxHp), 5);
    ctx.font = '900 9.5px sans-serif';
    ctx.fillStyle = theme.dark ? '#bae6fd' : '#1e40af';
    ctx.textAlign = 'center';
    ctx.fillText(`기지 ${curHp}`, 0, r + 13);
  } else if (g.type === 'ally') {
    // 아군 포탑 (pair: 0 일반 초록, 1 연사 노랑, 2 산탄 보라, 3 빙결 하늘)
    const tierCols = ['#6fae2c', '#ffca28', '#a855f7', '#38bdf8'];
    const col = tierCols[(g.pair || 0) % 4];
    const r = 15;
    ctx.fillStyle = col;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.3;
    ctx.beginPath(); ctx.roundRect(-r, -r, r * 2, r * 2, 6); ctx.fill(); ctx.stroke();
    ctx.save();
    ctx.rotate(g.aim || -Math.PI / 2);
    ctx.fillStyle = '#fffdf7';
    ctx.beginPath(); ctx.roundRect(0, -4, r + 7, 8, 2.5); ctx.fill(); ctx.stroke();
    ctx.restore();
    ctx.fillStyle = '#fffdf7';
    ctx.beginPath(); ctx.arc(0, 0, 5.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  } else if (g.type === 'pulse') {
    // 스타 바운드(폭탄피하기) 주기 폭발칸
    const w = g.w || 58;
    const h = g.h || 58;
    const period = Math.max(1.4, 3.6 - (Number(g.speed) || 1.8) * 0.45);
    const cyc = ((t + (Number(g.phase) || 0)) % period + period) % period;
    const frac = cyc / period;
    // 0~0.56 안전, 0.56~0.78 노랑 경고, 0.78~1.0 빨강 폭발!
    const state = frac >= 0.78 ? 'boom' : frac >= 0.56 ? 'warn' : 'safe';
    if (state === 'boom') {
      ctx.fillStyle = 'rgba(230, 59, 45, 0.78)';
      ctx.strokeStyle = '#8b1e14';
      ctx.lineWidth = 2.8;
    } else if (state === 'warn') {
      ctx.fillStyle = 'rgba(255, 202, 40, 0.55)';
      ctx.strokeStyle = '#b45309';
      ctx.lineWidth = 2.2;
    } else {
      ctx.fillStyle = theme.dark ? 'rgba(255,255,255,0.08)' : 'rgba(180, 140, 90, 0.14)';
      ctx.strokeStyle = theme.dark ? 'rgba(255,255,255,0.3)' : 'rgba(92, 67, 51, 0.35)';
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.6;
    }
    ctx.beginPath();
    ctx.roundRect(-w / 2, -h / 2, w, h, 7);
    ctx.fill();
    ctx.stroke();
    ctx.setLineDash([]);
    if (state === 'boom') {
      ctx.font = '900 13px sans-serif';
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'center';
      ctx.fillText('펑!', 0, 5);
    } else if (state === 'warn') {
      ctx.font = '900 13px sans-serif';
      ctx.fillStyle = '#78350f';
      ctx.textAlign = 'center';
      ctx.fillText('!', 0, 5);
    }
  }

  if (selected) {
    ctx.strokeStyle = '#d83b2d';
    ctx.lineWidth = 2.2;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(s, 20) + 6, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawStartFlag(ctx, start, selected = false, themeId = 'white') {
  const theme = getTheme(themeId);
  const INK = theme.dark ? '#f5f8f3' : '#241e1a';
  ctx.save();
  ctx.translate(start.x, start.y);

  ctx.fillStyle = 'rgba(111, 174, 44, 0.22)';
  ctx.strokeStyle = '#569420';
  ctx.lineWidth = 1.8;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.arc(0, 0, 19, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-12, 12);
  ctx.lineTo(-12, -16);
  ctx.stroke();

  ctx.fillStyle = '#6fae2c';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-12, -16);
  ctx.lineTo(5, -10);
  ctx.lineTo(-12, -4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.font = '900 10px "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
  ctx.fillStyle = theme.dark ? '#a9e66f' : '#3f6814';
  ctx.textAlign = 'center';
  ctx.fillText('출발', 0, 26);

  if (selected) {
    ctx.strokeStyle = '#d83b2d';
    ctx.lineWidth = 2.2;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.arc(0, 0, 25, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawBoss(ctx, boss, t, { selected = false, highlight = false, themeId = 'white', posOverride = null } = {}) {
  const theme = getTheme(themeId);
  const INK = theme.dark ? '#f5f8f3' : '#241e1a';
  const bx = posOverride ? posOverride.x : boss.x;
  const by = posOverride ? posOverride.y : boss.y;
  const r = boss.r || 28;
  const breath = 1 + Math.sin(t * 3.8) * 0.04;
  const sway = Math.sin(t * 2.5) * 0.05;

  const maxHp = Number(boss.hp) || 1;
  const curHp = typeof boss.curHp === 'number' ? boss.curHp : maxHp;
  const isDead = Boolean(boss.dead || (maxHp > 1 && curHp <= 0));
  const hitFlash = Number(boss.hitFlash) || 0;

  ctx.save();
  ctx.translate(bx, by);

  if (highlight && !isDead) {
    const pulse = 1 + Math.sin(t * 6) * 0.08;
    ctx.save();
    ctx.scale(pulse, pulse);
    ctx.strokeStyle = 'rgba(216, 59, 45, 0.55)';
    ctx.lineWidth = 2.2;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.arc(0, 0, r + 9, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  ctx.fillStyle = 'rgba(43, 26, 20, 0.14)';
  ctx.beginPath();
  ctx.ellipse(2, r + 3, r * 0.9, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  if (isDead) {
    ctx.globalAlpha = 0.55;
    ctx.rotate(0.28);
    ctx.scale(1.06, 0.86);
  } else {
    ctx.rotate(sway);
    ctx.scale(breath, 2 - breath);
  }

  const armY = isDead ? 6 : Math.sin(t * 5) * 4;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-r + 2, 2); ctx.lineTo(-r - 9, -4 + armY);
  ctx.moveTo(r - 2, 2); ctx.lineTo(r + 9, -4 - armY);
  ctx.stroke();
  ctx.strokeStyle = isDead ? '#a3978e' : hitFlash > 0 ? '#fff5c0' : '#ff7a45';
  ctx.lineWidth = 2.4;
  ctx.stroke();

  ctx.fillStyle = isDead ? '#b5a89f' : hitFlash > 0 ? '#ffe082' : '#ff7a45';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.6;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.roundRect(-r, -r * 0.85, r * 2, r * 1.75, 13);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = isDead ? '#e5ddd5' : '#ffe5b4';
  ctx.beginPath();
  ctx.ellipse(0, r * 0.36, r * 0.56, r * 0.36, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = isDead ? '#d4b86a' : '#ffca28';
  ctx.beginPath();
  ctx.moveTo(-14, -r * 0.82);
  ctx.lineTo(-18, -r - 12);
  ctx.lineTo(-6, -r - 3);
  ctx.lineTo(0, -r - 15);
  ctx.lineTo(6, -r - 3);
  ctx.lineTo(18, -r - 12);
  ctx.lineTo(14, -r * 0.82);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (isDead) {
    // 격파 시 X자 눈
    ctx.strokeStyle = '#241e1a';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-13, -8); ctx.lineTo(-5, 0);
    ctx.moveTo(-5, -8); ctx.lineTo(-13, 0);
    ctx.moveTo(5, -8); ctx.lineTo(13, 0);
    ctx.moveTo(13, -8); ctx.lineTo(5, 0);
    ctx.stroke();
  } else {
    ctx.fillStyle = '#fff9eb';
    ctx.beginPath();
    ctx.arc(-9, -4, 5.5, 0, Math.PI * 2);
    ctx.arc(9, -4, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#241e1a';
    ctx.beginPath();
    ctx.arc(-8.5, -3.5, 2.7, 0, Math.PI * 2);
    ctx.arc(8.5, -3.5, 2.7, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#241e1a';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-15, -11); ctx.lineTo(-4, -8);
    ctx.moveTo(15, -11); ctx.lineTo(4, -8);
    ctx.stroke();
  }

  ctx.fillStyle = '#8b1e14';
  ctx.strokeStyle = INK;
  ctx.beginPath();
  ctx.roundRect(-10, 5, 20, 8, 4);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#fff9eb';
  ctx.beginPath();
  ctx.moveTo(-7, 5); ctx.lineTo(-4.5, 10); ctx.lineTo(-2, 5);
  ctx.moveTo(2, 5); ctx.lineTo(4.5, 10); ctx.lineTo(7, 5);
  ctx.fill();

  ctx.restore();

  ctx.save();
  ctx.font = '900 10.5px "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
  ctx.fillStyle = theme.dark ? '#ffab8a' : '#a3281d';
  ctx.textAlign = 'center';
  if (maxHp > 1) {
    const bw = Math.max(52, r * 2.0);
    const ratio = Math.max(0, Math.min(1, curHp / maxHp));
    ctx.fillStyle = '#241e1a';
    ctx.fillRect(bx - bw / 2 - 1, by - r - 24, bw + 2, 8);
    ctx.fillStyle = hitFlash > 0 ? '#fde047' : ratio <= 0.25 ? '#f97316' : '#ef4444';
    ctx.fillRect(bx - bw / 2, by - r - 23, bw * ratio, 6);
    ctx.fillStyle = isDead ? '#6fae2c' : (theme.dark ? '#ffab8a' : '#a3281d');
    ctx.fillText(isDead ? '보스 격파!' : `보스 HP ${Math.ceil(curHp)}/${maxHp}`, bx, by + r + 15);
  } else {
    ctx.fillText('보스', bx, by + r + 15);
  }

  if (selected) {
    ctx.strokeStyle = '#d83b2d';
    ctx.lineWidth = 2.4;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.arc(bx, by, r + 9, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

// 유즈맵 돌격 적 유닛 (빠른 저글링풍 빨강 / 튼튼한 질럿풍 보라)
export function drawEnemy(ctx, e, t, themeId = 'white') {
  const theme = getTheme(themeId);
  const INK = theme.dark ? '#f5f8f3' : '#241e1a';
  const r = e.r || 12;
  const wob = Math.sin(t * 14 + e.x * 0.1) * 0.14;
  ctx.save();
  ctx.translate(e.x, e.y);
  ctx.rotate(wob);
  ctx.fillStyle = e.slow > 0 ? '#67e8f9' : e.kind === 'tank' ? '#9333ea' : '#ef4444';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.1;
  ctx.beginPath();
  ctx.roundRect(-r, -r * 0.85, r * 2, r * 1.7, 6);
  ctx.fill();
  ctx.stroke();

  // 작은 뿔 & 성난 눈
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(-r * 0.35, -1, 2.5, 0, Math.PI * 2); ctx.arc(r * 0.35, -1, 2.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#241e1a';
  ctx.beginPath(); ctx.arc(-r * 0.35, -1, 1.3, 0, Math.PI * 2); ctx.arc(r * 0.35, -1, 1.3, 0, Math.PI * 2); ctx.fill();

  if (e.maxHp > 1 && e.hp < e.maxHp) {
    const bw = r * 2;
    ctx.fillStyle = '#241e1a';
    ctx.fillRect(-bw / 2, -r - 7, bw, 4);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(-bw / 2, -r - 7, bw * Math.max(0, e.hp / e.maxHp), 4);
  }
  ctx.restore();
}

// 아군 영웅/포탑 연필탄
export function drawHeroShot(ctx, b) {
  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.fillStyle = b.slow ? '#38bdf8' : b.pierce ? '#a855f7' : '#3b82f6';
  ctx.strokeStyle = '#241e1a';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(0, 0, b.r || 4.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function drawPlayer(ctx, x, y, t, {
  dragging = false, hurt = 0, vx = 0, hasShield = false, themeId = 'white',
  name = '', skillRatio = 1, skillReady = false
} = {}) {
  const theme = getTheme(themeId);
  const INK = '#241e1a';
  ctx.save();
  ctx.translate(x, y);

  if (hurt > 0 && Math.floor(hurt * 24) % 2 === 0) ctx.globalAlpha = 0.45;

  const lift = dragging ? 4 : 0;
  ctx.fillStyle = dragging ? 'rgba(43, 26, 20, 0.24)' : 'rgba(43, 26, 20, 0.14)';
  ctx.beginPath();
  ctx.ellipse(2, 13 + lift * 0.6, dragging ? 13 : 11, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(0, -lift);

  // 오징어땅콩식 특기 분홍 테두리 게이지 (몸을 감싼 분홍 선이 차오르고, 다 차면 빨간 점이 뜸!)
  const ringR = skillReady ? 18.6 + Math.sin(t * 9) * 1.0 : 18.2;
  ctx.strokeStyle = 'rgba(255, 92, 147, 0.22)';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.arc(0, -1, ringR, 0, Math.PI * 2);
  ctx.stroke();

  if (skillRatio > 0.01) {
    if (skillReady) {
      ctx.strokeStyle = 'rgba(255, 77, 141, 0.30)';
      ctx.lineWidth = 6.5;
      ctx.beginPath();
      ctx.arc(0, -1, ringR, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.strokeStyle = skillReady ? '#ff4d8d' : '#ff7aa8';
    ctx.lineWidth = 3.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, -1, ringR, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, skillRatio));
    ctx.stroke();
  }

  const tilt = Math.max(-0.22, Math.min(0.22, vx * 0.025));
  ctx.rotate(tilt);

  ctx.fillStyle = theme.dark ? '#f5f8f3' : '#fffdf7';
  ctx.strokeStyle = 'rgba(43, 26, 20, 0.22)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(0, -1, 15.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#4f95d9';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.3;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.roundRect(-8.5, 3, 17, 10, 5);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#ffe2bc';
  ctx.beginPath();
  ctx.arc(0, -4, 10.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#ffca28';
  ctx.beginPath();
  ctx.arc(0, -7, 10.1, Math.PI * 1.05, Math.PI * 1.95);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.ellipse(-3.8, -3.5, 1.9, 2.5, 0, 0, Math.PI * 2);
  ctx.ellipse(3.8, -3.5, 1.9, 2.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(-3.2, -4.4, 0.85, 0, Math.PI * 2);
  ctx.arc(4.4, -4.4, 0.85, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(255, 96, 86, 0.5)';
  ctx.beginPath();
  ctx.ellipse(-6.8, -0.8, 2.3, 1.4, 0, 0, Math.PI * 2);
  ctx.ellipse(6.8, -0.8, 2.3, 1.4, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(0, -1, 2.8, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();

  if (hasShield) {
    ctx.strokeStyle = '#38bdf8';
    ctx.fillStyle = 'rgba(56, 189, 248, 0.18)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, 0, 21.5 + Math.sin(t * 7) * 1.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();

  // 특기 준비 완료 시 분홍 테두리 우상단에 톡 누를 빨간 점!
  if (skillReady) {
    const pulse = Math.sin(t * 11) * 0.9;
    const dx = 14;
    const dy = -14 - lift;
    ctx.fillStyle = 'rgba(255, 30, 66, 0.28)';
    ctx.beginPath();
    ctx.arc(dx, dy, 8.8 + pulse, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ff1e42';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(dx, dy, 5.6 + pulse * 0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(dx - 1.7, dy - 1.7, 1.7, 0, Math.PI * 2);
    ctx.fill();
  }

  // 내 이름표 (황금 테두리로 친구와 구분되게 또렷하게 표시)
  const label = String(name || '').trim().slice(0, 10);
  if (label) {
    ctx.globalAlpha = 1;
    ctx.font = '900 9.5px "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
    ctx.textAlign = 'center';
    const tw = Math.min(76, ctx.measureText(label).width + 10);
    const ty = 15 - lift * 0.35;
    ctx.fillStyle = theme.dark ? 'rgba(255, 249, 223, 0.95)' : 'rgba(36, 30, 26, 0.88)';
    ctx.strokeStyle = '#ffca28';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(-tw / 2, ty, tw, 13.5, 5.5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = theme.dark ? '#241e1a' : '#ffefc0';
    ctx.fillText(label, 0, ty + 10);
  }

  ctx.restore();
}

export function drawSkillRing(ctx, ring) {
  const prog = 1 - Math.max(0, ring.life / ring.maxLife);
  const r = ring.r0 + (ring.r1 - ring.r0) * (1 - Math.pow(1 - prog, 2.4));
  const alpha = Math.max(0, (1 - prog) * 0.92);
  ctx.save();
  ctx.translate(ring.x, ring.y);
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = ring.color || '#ff4d8d';
  ctx.lineWidth = Math.max(1.5, (ring.lw || 5) * (1 - prog * 0.65));
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();
  if (ring.fill) {
    ctx.fillStyle = ring.fill;
    ctx.globalAlpha = alpha * 0.22;
    ctx.fill();
  }
  ctx.restore();
}

export function drawParticles(ctx, particles) {
  for (const p of particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot || 0);
    if (p.shape === 'confetti') {
      ctx.fillStyle = p.color;
      ctx.strokeStyle = '#241e1a';
      ctx.lineWidth = 1;
      ctx.fillRect(-p.r, -p.r * 0.6, p.r * 2, p.r * 1.2);
      ctx.strokeRect(-p.r, -p.r * 0.6, p.r * 2, p.r * 1.2);
    } else if (p.shape === 'star') {
      ctx.fillStyle = p.color;
      ctx.strokeStyle = '#241e1a';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const ang = (i * Math.PI) / 5;
        const rr = i % 2 === 0 ? p.r : p.r * 0.45;
        if (i === 0) ctx.moveTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
        else ctx.lineTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(0, 0, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

export function renderThumbnail(canvas, map) {
  const tw = 195;
  const th = 270;
  canvas.width = tw;
  canvas.height = th;
  const ctx = canvas.getContext('2d');
  const themeId = map.paper || 'white';
  ctx.save();
  ctx.scale(tw / PAPER_W, th / PAPER_H);

  drawPaperBase(ctx, { themeId, showGrid: false });
  (map.walls || []).forEach((w, i) => drawWall(ctx, w, i, { themeId, t: 0.4 }));
  (map.gimmicks || []).forEach((g) => drawGimmick(ctx, g, 0.4, { themeId }));
  (map.obstacles || []).forEach((o) => drawObstacleTrack(ctx, o, { themeId }));
  if (map.start) drawStartFlag(ctx, map.start, false, themeId);
  (map.obstacles || []).forEach((o) => drawObstacle(ctx, o, 0.4, { themeId, editorMode: false }));
  if (map.boss && (map.winRule || 'boss') !== 'survive') {
    drawBoss(ctx, map.boss, 0.4, { themeId, highlight: false });
  }
  ctx.restore();
}

// 손그림 말풍선 이모티콘 6종 (오징어땅콩 감성 — 텍스트 채팅 없음)
export const EMOTE_LIST = [
  { id: 'hi', label: '안녕!' },
  { id: 'lol', label: 'ㅋㅋ' },
  { id: 'omg', label: '으악!' },
  { id: 'go', label: '가자!' },
  { id: 'good', label: '최고!' },
  { id: 'win', label: '클리어!' }
];

export function drawSpeechBubble(ctx, x, y, emoteId, t = 0) {
  const item = EMOTE_LIST.find((e) => e.id === emoteId);
  if (!item) return;

  const bx = Math.max(46, Math.min(PAPER_W - 46, x));
  const by = Math.max(36, y - 34 + Math.sin(t * 7) * 1.8);
  const w = 64;
  const h = 28;

  ctx.save();
  ctx.translate(bx, by);

  // 말풍선 몸통 + 꼬리
  ctx.fillStyle = '#fffdf7';
  ctx.strokeStyle = '#241e1a';
  ctx.lineWidth = 2.2;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h / 2, w, h, 11);
  ctx.fill();
  ctx.stroke();

  // 꼬리
  ctx.beginPath();
  ctx.moveTo(-5, h / 2 - 1);
  ctx.lineTo(0, h / 2 + 6);
  ctx.lineTo(5, h / 2 - 1);
  ctx.closePath();
  ctx.fillStyle = '#fffdf7';
  ctx.fill();
  ctx.stroke();
  ctx.fillRect(-4, h / 2 - 3, 8, 3);

  // 왼쪽 손그림 아이콘
  ctx.save();
  ctx.translate(-17, 0);
  if (emoteId === 'hi') {
    ctx.fillStyle = '#ffca28';
    ctx.beginPath(); ctx.arc(0, 0, 8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#241e1a';
    ctx.beginPath(); ctx.arc(-2.6, -1.5, 1.3, 0, Math.PI * 2); ctx.arc(2.6, -1.5, 1.3, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(0, 1, 3.2, 0.1 * Math.PI, 0.9 * Math.PI); ctx.lineWidth = 1.6; ctx.stroke();
  } else if (emoteId === 'lol') {
    ctx.fillStyle = '#ffd43b';
    ctx.beginPath(); ctx.arc(0, 0, 8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-4, -2); ctx.lineTo(-1.5, -1); ctx.lineTo(-4, 0);
    ctx.moveTo(4, -2); ctx.lineTo(1.5, -1); ctx.lineTo(4, 0);
    ctx.stroke();
    ctx.fillStyle = '#d83b2d';
    ctx.beginPath(); ctx.arc(0, 2.2, 3.2, 0, Math.PI); ctx.fill(); ctx.stroke();
  } else if (emoteId === 'omg') {
    ctx.fillStyle = '#bae6fd';
    ctx.beginPath(); ctx.arc(0, 0, 8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#241e1a';
    ctx.beginPath(); ctx.arc(-2.6, -2, 1.4, 0, Math.PI * 2); ctx.arc(2.6, -2, 1.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#d83b2d';
    ctx.beginPath(); ctx.ellipse(0, 2.8, 2.2, 3, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  } else if (emoteId === 'go') {
    ctx.fillStyle = '#ff7a45';
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const rr = i % 2 === 0 ? 8.5 : 4;
      if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
      else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.closePath(); ctx.fill(); ctx.stroke();
  } else if (emoteId === 'good') {
    ctx.fillStyle = '#ff6b8b';
    ctx.beginPath();
    ctx.moveTo(0, 7);
    ctx.bezierCurveTo(-10, 1, -9, -8, -4, -7);
    ctx.bezierCurveTo(-1, -6.5, 0, -3.5, 0, -3.5);
    ctx.bezierCurveTo(0, -3.5, 1, -6.5, 4, -7);
    ctx.bezierCurveTo(9, -8, 10, 1, 0, 7);
    ctx.fill(); ctx.stroke();
  } else {
    // win 왕관
    ctx.fillStyle = '#ffca28';
    ctx.beginPath();
    ctx.moveTo(-7, 5); ctx.lineTo(-8, -4); ctx.lineTo(-3, 0); ctx.lineTo(0, -6); ctx.lineTo(3, 0); ctx.lineTo(8, -4); ctx.lineTo(7, 5);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  ctx.restore();

  // 짧은 텍스트 라벨
  ctx.font = '900 10.5px "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
  ctx.fillStyle = '#241e1a';
  ctx.textAlign = 'left';
  ctx.fillText(item.label, -4, 3.5);

  ctx.restore();
}

// 함께 접속한 친구 캐릭터 (반투명 + 고유 색연필 색상 + 닉네임 + 말풍선)
export function drawPeerAvatar(ctx, peer, t, themeId = 'white') {
  const theme = getTheme(themeId);
  const INK = '#241e1a';
  const color = peer.color || '#ff7a45';

  ctx.save();
  ctx.translate(peer.x, peer.y);
  ctx.globalAlpha = 0.88;

  // 종이 테두리
  ctx.fillStyle = '#fffdf7';
  ctx.beginPath();
  ctx.arc(0, -1, 14, 0, Math.PI * 2);
  ctx.fill();

  // 몸통 (친구 고유 색)
  ctx.fillStyle = color;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-8, 3, 16, 9, 4.5);
  ctx.fill();
  ctx.stroke();

  // 머리
  ctx.fillStyle = '#ffe5c4';
  ctx.beginPath();
  ctx.arc(0, -4, 9.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // 모자 (친구 고유 색)
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(0, -6.5, 9.4, Math.PI * 1.05, Math.PI * 1.95);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 눈
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(-3.2, -3.5, 1.6, 0, Math.PI * 2);
  ctx.arc(3.2, -3.5, 1.6, 0, Math.PI * 2);
  ctx.fill();

  // 클리어 왕관
  if (peer.cleared) {
    ctx.fillStyle = '#ffca28';
    ctx.beginPath();
    ctx.moveTo(-6, -15); ctx.lineTo(-7, -21); ctx.lineTo(-2, -18); ctx.lineTo(0, -23); ctx.lineTo(2, -18); ctx.lineTo(7, -21); ctx.lineTo(6, -15);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // 닉네임 태그
  ctx.globalAlpha = 1;
  ctx.font = '800 9.5px "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
  ctx.textAlign = 'center';
  const name = String(peer.name || '친구').slice(0, 10);
  const tw = Math.min(72, ctx.measureText(name).width + 8);
  ctx.fillStyle = theme.dark ? 'rgba(255,255,255,0.88)' : 'rgba(36,30,26,0.78)';
  ctx.beginPath();
  ctx.roundRect(-tw / 2, 14, tw, 13, 5);
  ctx.fill();
  ctx.fillStyle = theme.dark ? '#241e1a' : '#ffffff';
  ctx.fillText(name, 0, 23.5);

  ctx.restore();

  if (peer.emote) {
    drawSpeechBubble(ctx, peer.x, peer.y, peer.emote, t);
  }
}

