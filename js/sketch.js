// A4 종이 질감 & 연필 손그림 2D 렌더러 (오징어땅콩 따뜻한 아날로그 그래픽 톤)

export const PAPER_W = 420;
export const PAPER_H = 594;
export const MARGIN_L = 16;
export const MARGIN_R = 404;
export const MARGIN_T = 18;
export const MARGIN_B = 576;
export const FLOOR_YS = [436, 297, 158]; // 1-2층, 2-3층, 3-4층 경계선

const INK = '#2b1a14';
const PENCIL = '#3f3028';

// 결정적 의사난수 (매 프레임 떨리지 않고 진짜 연필선 질감 유지)
function hashNum(seed) {
  let s = (seed * 2654435761) >>> 0;
  s = ((s ^ (s >>> 16)) * 2246822519) >>> 0;
  s = ((s ^ (s >>> 13)) * 3266489917) >>> 0;
  return ((s ^ (s >>> 16)) >>> 0) / 4294967296;
}

function jitter(seed, amp = 1.2) {
  return (hashNum(seed) - 0.5) * 2 * amp;
}

// 연필 느낌 2중 직선
export function sketchLine(ctx, x1, y1, x2, y2, seed = 1, width = 2.4, color = INK) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  const segs = Math.max(2, Math.min(14, Math.ceil(len / 36)));

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (let pass = 0; pass < 2; pass++) {
    ctx.beginPath();
    ctx.strokeStyle = pass === 0 ? color : 'rgba(63, 48, 40, 0.42)';
    ctx.lineWidth = pass === 0 ? width : Math.max(1, width * 0.55);
    const amp = pass === 0 ? 1.0 : 1.7;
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

// A4 종이 질감 오프스크린 캐시
let cachedPaper = null;
function getPaperTexture() {
  if (cachedPaper) return cachedPaper;
  const scale = 2;
  const c = document.createElement('canvas');
  c.width = PAPER_W * scale;
  c.height = PAPER_H * scale;
  const ctx = c.getContext('2d');
  ctx.scale(scale, scale);

  // 따뜻한 크림 A4 용지 바탕
  const grad = ctx.createRadialGradient(PAPER_W * 0.48, PAPER_H * 0.45, 40, PAPER_W * 0.5, PAPER_H * 0.5, 420);
  grad.addColorStop(0, '#fbf5e6');
  grad.addColorStop(0.72, '#f6edd9');
  grad.addColorStop(1, '#ecdfc2');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, PAPER_W, PAPER_H);

  // 미세한 종이 펄프 섬유 & 점
  for (let i = 0; i < 650; i++) {
    const x = hashNum(i * 17 + 3) * PAPER_W;
    const y = hashNum(i * 31 + 7) * PAPER_H;
    const r = 0.4 + hashNum(i * 43 + 11) * 1.1;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(130, 96, 58, 0.08)' : 'rgba(255, 255, 255, 0.28)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(148, 114, 74, 0.065)';
  ctx.lineWidth = 0.8;
  for (let i = 0; i < 110; i++) {
    const x = hashNum(i * 61 + 5) * PAPER_W;
    const y = hashNum(i * 73 + 9) * PAPER_H;
    const ang = hashNum(i * 89 + 2) * Math.PI * 2;
    const len = 4 + hashNum(i * 97 + 4) * 9;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }

  // 어릴 적 A4 용지를 4등분으로 접었던 은은한 접힘 자국
  for (const fy of FLOOR_YS) {
    ctx.fillStyle = 'rgba(120, 88, 52, 0.06)';
    ctx.fillRect(0, fy - 1.5, PAPER_W, 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.fillRect(0, fy + 0.5, PAPER_W, 1.5);
  }
  // 세로 중앙 약한 접힘선
  ctx.fillStyle = 'rgba(120, 88, 52, 0.035)';
  ctx.fillRect(PAPER_W / 2 - 1, 0, 1.5, PAPER_H);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.fillRect(PAPER_W / 2 + 0.5, 0, 1.5, PAPER_H);

  // 연필 외곽 테두리
  sketchLine(ctx, MARGIN_L, MARGIN_T, MARGIN_R, MARGIN_T, 11, 2.8, INK);
  sketchLine(ctx, MARGIN_R, MARGIN_T, MARGIN_R, MARGIN_B, 22, 2.8, INK);
  sketchLine(ctx, MARGIN_R, MARGIN_B, MARGIN_L, MARGIN_B, 33, 2.8, INK);
  sketchLine(ctx, MARGIN_L, MARGIN_B, MARGIN_L, MARGIN_T, 44, 2.8, INK);

  // 1F ~ 4F 연필 손글씨 층 표시
  const labels = [
    { txt: '1F', y: 558 },
    { txt: '2F', y: 418 },
    { txt: '3F', y: 279 },
    { txt: '4F', y: 140 }
  ];
  ctx.save();
  ctx.font = '900 13px "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
  ctx.fillStyle = 'rgba(92, 67, 51, 0.52)';
  for (const lb of labels) {
    ctx.fillText(lb.txt, MARGIN_L + 6, lb.y);
  }
  // 4층 보스 구역 살짝 연필 메모
  ctx.font = '800 11px "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
  ctx.fillStyle = 'rgba(180, 62, 42, 0.45)';
  ctx.fillText('BOSS ZONE', MARGIN_R - 72, MARGIN_T + 16);
  ctx.restore();

  cachedPaper = c;
  return c;
}

export function drawPaperBase(ctx, { showGrid = false } = {}) {
  ctx.drawImage(getPaperTexture(), 0, 0, PAPER_W, PAPER_H);

  if (showGrid) {
    ctx.save();
    ctx.strokeStyle = 'rgba(95, 130, 175, 0.14)';
    ctx.lineWidth = 1;
    for (let x = MARGIN_L + 20; x < MARGIN_R; x += 20) {
      ctx.beginPath();
      ctx.moveTo(x, MARGIN_T);
      ctx.lineTo(x, MARGIN_B);
      ctx.stroke();
    }
    for (let y = MARGIN_T + 20; y < MARGIN_B; y += 20) {
      ctx.beginPath();
      ctx.moveTo(MARGIN_L, y);
      ctx.lineTo(MARGIN_R, y);
      ctx.stroke();
    }
    // 4층 가이드 점선
    ctx.setLineDash([5, 5]);
    ctx.strokeStyle = 'rgba(180, 110, 48, 0.34)';
    ctx.lineWidth = 1.4;
    for (const fy of FLOOR_YS) {
      ctx.beginPath();
      ctx.moveTo(MARGIN_L, fy);
      ctx.lineTo(MARGIN_R, fy);
      ctx.stroke();
    }
    ctx.restore();
  }
}

// 연필로 그린 층 바닥 / 벽
export function drawWall(ctx, wall, idx = 1, selected = false) {
  const { x, y, w, h } = wall;
  const seed = (idx + 1) * 137 + Math.round(x * 3 + y * 7);

  ctx.save();
  // 따뜻한 종이/연필 음영 채움
  ctx.fillStyle = selected ? '#ffe28a' : '#e2cfa9';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 3);
  ctx.fill();

  // 연필 빗금 해칭
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x + 1, y + 1, Math.max(0, w - 2), Math.max(0, h - 2), 2);
  ctx.clip();
  ctx.strokeStyle = selected ? 'rgba(195, 115, 20, 0.45)' : 'rgba(63, 48, 40, 0.32)';
  ctx.lineWidth = 1.3;
  const span = w + h;
  for (let d = -h; d < span; d += 9) {
    ctx.beginPath();
    ctx.moveTo(x + d, y + h);
    ctx.lineTo(x + d + h * 0.9, y);
    ctx.stroke();
  }
  ctx.restore();

  // 연필 이중 외곽선
  sketchLine(ctx, x, y, x + w, y, seed + 1, 2.4, INK);
  sketchLine(ctx, x + w, y, x + w, y + h, seed + 2, 2.2, INK);
  sketchLine(ctx, x + w, y + h, x, y + h, seed + 3, 2.4, INK);
  sketchLine(ctx, x, y + h, x, y, seed + 4, 2.2, INK);

  if (selected) {
    ctx.strokeStyle = '#d83b2d';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 3]);
    ctx.strokeRect(x - 4, y - 4, w + 8, h + 8);
  }
  ctx.restore();
}

// 장애물 현재 위치 계산
export function getObstaclePos(obs, t) {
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
  return { x: obs.x, y: obs.y };
}

// 연필 점선 움직임 궤적
export function drawObstacleTrack(ctx, obs, selected = false) {
  const pat = obs.pattern || 'none';
  const range = Number(obs.range) || 0;
  if (pat === 'none' || range <= 0) return;

  ctx.save();
  ctx.setLineDash([4, 4]);
  ctx.strokeStyle = selected ? 'rgba(216, 59, 45, 0.72)' : 'rgba(72, 52, 38, 0.30)';
  ctx.lineWidth = selected ? 2 : 1.5;

  if (pat === 'h') {
    ctx.beginPath();
    ctx.moveTo(obs.x - range, obs.y);
    ctx.lineTo(obs.x + range, obs.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = ctx.strokeStyle;
    ctx.beginPath();
    ctx.arc(obs.x - range, obs.y, 2.6, 0, Math.PI * 2);
    ctx.arc(obs.x + range, obs.y, 2.6, 0, Math.PI * 2);
    ctx.fill();
  } else if (pat === 'v') {
    ctx.beginPath();
    ctx.moveTo(obs.x, obs.y - range);
    ctx.lineTo(obs.x, obs.y + range);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = ctx.strokeStyle;
    ctx.beginPath();
    ctx.arc(obs.x, obs.y - range, 2.6, 0, Math.PI * 2);
    ctx.arc(obs.x, obs.y + range, 2.6, 0, Math.PI * 2);
    ctx.fill();
  } else if (pat === 'rot') {
    ctx.beginPath();
    ctx.arc(obs.x, obs.y, range, 0, Math.PI * 2);
    ctx.stroke();
    // 회전 중심 연필 X 표시
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(obs.x - 4, obs.y - 4);
    ctx.lineTo(obs.x + 4, obs.y + 4);
    ctx.moveTo(obs.x + 4, obs.y - 4);
    ctx.lineTo(obs.x - 4, obs.y + 4);
    ctx.stroke();
  }
  ctx.restore();
}

// 가시 / 폭탄 / 움직이는 톱니 그리기
export function drawObstacle(ctx, obs, t, { selected = false, editorMode = false } = {}) {
  const pos = editorMode ? { x: obs.x, y: obs.y } : getObstaclePos(obs, t);
  const s = obs.size || 17;

  ctx.save();
  ctx.translate(pos.x, pos.y);

  if (obs.type === 'spike') {
    const dir = (obs.dir || 0) * (Math.PI / 2);
    ctx.rotate(dir);
    // 3개 연필 가시 뭉치
    const w = s * 1.15;
    const h = s * 1.05;
    ctx.fillStyle = '#e65a44';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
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

    // 연필 밑줄 받침
    ctx.beginPath();
    ctx.moveTo(-w - 2, h * 0.6);
    ctx.lineTo(w + 2, h * 0.6);
    ctx.lineWidth = 3;
    ctx.stroke();
  } else if (obs.type === 'bomb') {
    const r = s * 0.86;
    const pulse = 1 + Math.sin(t * 7 + (obs.phase || 0)) * 0.04;
    ctx.scale(pulse, pulse);

    // 폭탄 몸통
    ctx.fillStyle = '#3f352e';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 2, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 종이 위 연필 하이라이트
    ctx.fillStyle = '#fbf3dd';
    ctx.beginPath();
    ctx.ellipse(-r * 0.34, -r * 0.16, r * 0.24, r * 0.16, -0.5, 0, Math.PI * 2);
    ctx.fill();

    // 심지 뚜껑 & 심지
    ctx.fillStyle = '#c9a66b';
    ctx.fillRect(-4, -r - 2, 8, 5);
    ctx.strokeRect(-4, -r - 2, 8, 5);
    ctx.beginPath();
    ctx.moveTo(0, -r - 2);
    ctx.quadraticCurveTo(6, -r - 9, 11, -r - 5);
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // 타닥타닥 불꽃
    const sp = 0.8 + Math.sin(t * 18 + (obs.phase || 0)) * 0.35;
    ctx.save();
    ctx.translate(11, -r - 5);
    ctx.scale(sp, sp);
    ctx.fillStyle = '#ffca28';
    ctx.strokeStyle = '#d83b2d';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const ang = (i * Math.PI) / 4;
      const rr = i % 2 === 0 ? 6 : 2.5;
      if (i === 0) ctx.moveTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
      else ctx.lineTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  } else {
    // mover: 회전 가시톱니 + 귀여운 심술눈 (오징어땅콩 감성)
    const r = s * 0.96;
    const spin = editorMode ? 0 : t * 3.4;

    ctx.save();
    ctx.rotate(spin);
    ctx.fillStyle = '#ff9f43';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    const teeth = 8;
    for (let i = 0; i < teeth * 2; i++) {
      const ang = (i * Math.PI) / teeth;
      const rr = i % 2 === 0 ? r * 1.12 : r * 0.72;
      if (i === 0) ctx.moveTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
      else ctx.lineTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // 가운데 얼굴 원
    ctx.fillStyle = '#fff5dc';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.56, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 심술 눈
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(-3.5, 0.5, 1.8, 0, Math.PI * 2);
    ctx.arc(3.5, 0.5, 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-6, -3);
    ctx.lineTo(-1.5, -1.5);
    ctx.moveTo(6, -3);
    ctx.lineTo(1.5, -1.5);
    ctx.lineWidth = 1.6;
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

  // 에디터에서 움직임 패턴 미리보기 고스트
  if (editorMode && obs.pattern && obs.pattern !== 'none' && obs.range > 0) {
    const ghost = getObstaclePos(obs, t);
    ctx.save();
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = '#d83b2d';
    ctx.beginPath();
    ctx.arc(ghost.x, ghost.y, Math.max(5, s * 0.45), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

// 1층 시작점 깃발
export function drawStartFlag(ctx, start, selected = false) {
  ctx.save();
  ctx.translate(start.x, start.y);

  // 바닥 연필 원
  ctx.fillStyle = 'rgba(111, 174, 44, 0.24)';
  ctx.strokeStyle = '#4c7c19';
  ctx.lineWidth = 1.8;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.arc(0, 0, 19, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.setLineDash([]);

  // 작은 초록 깃발 (캐릭터 뒤쪽에 아기자기하게)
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
  ctx.fillStyle = '#3f6814';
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

// 4층 맨 오른쪽 형표 종이 보스
export function drawBoss(ctx, boss, t, { selected = false, highlight = false } = {}) {
  const r = boss.r || 28;
  const breath = 1 + Math.sin(t * 3.8) * 0.04;
  const sway = Math.sin(t * 2.5) * 0.05;

  ctx.save();
  ctx.translate(boss.x, boss.y);

  // 4층 도달 시 보스 몸통 안내 원
  if (highlight) {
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

  // 종이 그림자
  ctx.fillStyle = 'rgba(43, 26, 20, 0.14)';
  ctx.beginPath();
  ctx.ellipse(2, r + 3, r * 0.9, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.rotate(sway);
  ctx.scale(breath, 2 - breath);

  // 팔 흔들기
  const armY = Math.sin(t * 5) * 4;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-r + 2, 2);
  ctx.lineTo(-r - 9, -4 + armY);
  ctx.moveTo(r - 2, 2);
  ctx.lineTo(r + 9, -4 - armY);
  ctx.stroke();
  ctx.strokeStyle = '#ff7a45';
  ctx.lineWidth = 2.4;
  ctx.stroke();

  // 몸통 (오징어땅콩 톤 둥근 손그림 괴물)
  ctx.fillStyle = '#ff7a45';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.8;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.roundRect(-r, -r * 0.85, r * 2, r * 1.75, 13);
  ctx.fill();
  ctx.stroke();

  // 배 무늬
  ctx.fillStyle = '#ffe5b4';
  ctx.beginPath();
  ctx.ellipse(0, r * 0.36, r * 0.56, r * 0.36, 0, 0, Math.PI * 2);
  ctx.fill();

  // 노란 종이 왕관
  ctx.fillStyle = '#ffca28';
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

  // 눈 & 장난스런 눈썹
  ctx.fillStyle = '#fff9eb';
  ctx.beginPath();
  ctx.arc(-9, -4, 5.5, 0, Math.PI * 2);
  ctx.arc(9, -4, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(-8.5, -3.5, 2.7, 0, Math.PI * 2);
  ctx.arc(8.5, -3.5, 2.7, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(-15, -11);
  ctx.lineTo(-4, -8);
  ctx.moveTo(15, -11);
  ctx.lineTo(4, -8);
  ctx.lineWidth = 2.6;
  ctx.stroke();

  // 장난꾸러기 입 & 송곳니
  ctx.fillStyle = '#8b1e14';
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

  // 보스 라벨
  ctx.save();
  ctx.font = '900 10.5px "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
  ctx.fillStyle = '#a3281d';
  ctx.textAlign = 'center';
  ctx.fillText('보스', boss.x, boss.y + r + 15);

  if (selected) {
    ctx.strokeStyle = '#d83b2d';
    ctx.lineWidth = 2.4;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.arc(boss.x, boss.y, r + 9, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

// 동생 주인공 종이인형 캐릭터
export function drawPlayer(ctx, x, y, t, { dragging = false, hurt = 0, vx = 0 } = {}) {
  ctx.save();
  ctx.translate(x, y);

  if (hurt > 0 && Math.floor(hurt * 24) % 2 === 0) {
    ctx.globalAlpha = 0.45;
  }

  // 손가락으로 들면 살짝 뜨는 종이 그림자
  const lift = dragging ? 4 : 0;
  ctx.fillStyle = dragging ? 'rgba(43, 26, 20, 0.24)' : 'rgba(43, 26, 20, 0.14)';
  ctx.beginPath();
  ctx.ellipse(2, 13 + lift * 0.6, dragging ? 13 : 11, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.translate(0, -lift);
  const tilt = Math.max(-0.22, Math.min(0.22, vx * 0.025));
  ctx.rotate(tilt);

  // 오려낸 종이 테두리 느낌 (흰/크림 테두리)
  ctx.fillStyle = '#fff9ec';
  ctx.strokeStyle = 'rgba(43, 26, 20, 0.25)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(0, -1, 15.5, 0, Math.PI * 2);
  ctx.fill();

  // 작은 파랑 색연필 몸통
  ctx.fillStyle = '#4f95d9';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.4;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.roundRect(-8.5, 3, 17, 10, 5);
  ctx.fill();
  ctx.stroke();

  // 머리 (따뜻한 살구색 크레용)
  ctx.fillStyle = '#ffe2bc';
  ctx.beginPath();
  ctx.arc(0, -4, 10.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // 노란 종이 모자 / 머리띠
  ctx.fillStyle = '#ffca28';
  ctx.beginPath();
  ctx.arc(0, -7, 10.2, Math.PI * 1.05, Math.PI * 1.95);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 반짝이는 눈 (오징어땅콩 캐릭터 스타일)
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

  // 볼터치 & 미소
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

  // 드래그 중 부드러운 손잡이 링
  if (dragging) {
    ctx.strokeStyle = 'rgba(79, 149, 217, 0.65)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 18 + Math.sin(t * 10) * 1.2, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}

// 연필 자국 & 폭발/클리어 파티클
export function drawParticles(ctx, particles) {
  for (const p of particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot || 0);
    if (p.shape === 'confetti') {
      ctx.fillStyle = p.color;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1;
      ctx.fillRect(-p.r, -p.r * 0.6, p.r * 2, p.r * 1.2);
      ctx.strokeRect(-p.r, -p.r * 0.6, p.r * 2, p.r * 1.2);
    } else if (p.shape === 'star') {
      ctx.fillStyle = p.color;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.4;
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

// 목록 카드용 미니 A4 미리보기 렌더러
export function renderThumbnail(canvas, map) {
  const tw = 210;
  const th = 260;
  canvas.width = tw;
  canvas.height = th;
  const ctx = canvas.getContext('2d');
  ctx.save();
  const sx = tw / PAPER_W;
  const sy = th / PAPER_H;
  ctx.scale(sx, sy);

  drawPaperBase(ctx, { showGrid: false });
  (map.walls || []).forEach((w, i) => drawWall(ctx, w, i, false));
  (map.obstacles || []).forEach((o) => drawObstacleTrack(ctx, o, false));
  if (map.start) drawStartFlag(ctx, map.start, false);
  (map.obstacles || []).forEach((o) => drawObstacle(ctx, o, 0.4, { editorMode: false }));
  if (map.boss) drawBoss(ctx, map.boss, 0.4, { highlight: false });

  ctx.restore();
}
