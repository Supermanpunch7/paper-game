// AI 자동 맵 생성기 & 빈 공간 스마트 자동 배치기
// 한국어 프롬프트와 프리셋을 분석해 플레이 가능한 게임 구조·물리·기믹·장애물을 자동 설계

import { PAPER_W, PAPER_H, MARGIN_L, MARGIN_R, MARGIN_T, MARGIN_B } from './sketch.js?v=2.13';

let aiSeq = 1;
const nid = (p) => `${p}a${Date.now().toString(36).slice(-4)}${aiSeq++}`;
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function parseIntent(prompt = '', fallbackPaper = 'white') {
  const s = String(prompt || '').trim();
  const has = (...words) => words.some((w) => s.includes(w));

  let genre = 'adventure';
  if (has('디펜스', '입구', '막기', '타워', '러쉬', '질럿')) genre = 'defense';
  else if (has('바운드', '폭탄피하기', '폭발칸', '타이밍')) genre = 'bound';
  else if (has('레이드', '영웅', '보스전', '키우기')) genre = 'raid';
  else if (has('컨트롤', '카이팅', '마린', '처치')) genre = 'kite';
  else if (has('좀비', '술래')) genre = 'zombie';
  else if (has('점프', '오비', '마리오', '발판', '플랫포머')) genre = 'obby';
  else if (has('생존', '버티기', '탄막', '피하기', '슈팅', '총알')) genre = 'survive';
  else if (has('우주', '무중력', '아이스', '얼음', '미끄럼')) genre = 'space';
  else if (has('미로', '탈출', '열쇠', '방탈출', '잠긴')) genre = 'escape';
  else if (has('코인', '별', '모으기', '수집')) genre = 'coins';

  let difficulty = 'normal';
  if (has('쉬운', '쉬움', '입문', '초보', '간단')) difficulty = 'easy';
  else if (has('어려', '지옥', '매운', '극악', '하드', '미친')) difficulty = 'hard';

  let paper = fallbackPaper || 'white';
  if (has('칠판', '분필', '검은', '우주', '좀비')) paper = 'chalk';
  else if (has('모눈', '수학', '공학', '타워')) paper = 'grid';
  else if (has('줄노트', '공책', '노트')) paper = 'lined';
  else if (has('분홍', '핑크', '딸기')) paper = 'pink';
  else if (has('하늘', '파랑', '바다', '얼음')) paper = 'sky';
  else if (has('연두', '초록', '숲')) paper = 'mint';
  else if (has('노랑', '노란', '도화지')) paper = 'yellow';
  else if (has('크림', '옛날', '아날로그', '바운드')) paper = 'cream';
  else if (has('흰', '백지', '화이트')) paper = 'white';

  return {
    raw: s,
    genre,
    difficulty,
    paper,
    wantPortal: has('포탈', '워프', '순간이동'),
    wantTurret: has('대포', '총알', '레이저', '탄막', '슈팅'),
    wantSpring: has('스프링', '점프대', '통통'),
    wantFollow: has('추격', '따라오', '유도', '귀신'),
    wantRot: has('회전', '빙글', '시계'),
    wantBomb: has('폭탄', '지뢰'),
    wantSpike: has('가시', '함정'),
    wantShield: has('방패', '보호막', '하트')
  };
}

function pointBlocked(x, y, walls, start, boss, pad = 26) {
  if (start && Math.hypot(x - start.x, y - start.y) < 76) return true;
  if (boss && Math.hypot(x - boss.x, y - boss.y) < 62) return true;
  for (const w of walls || []) {
    if (x > w.x - pad && x < w.x + w.w + pad && y > w.y - pad && y < w.y + w.h + pad) return true;
  }
  return false;
}

function speedFor(diff) {
  if (diff === 'easy') return 1.3;
  if (diff === 'hard') return 2.8;
  return 1.9;
}

// 1) AI 전체 맵 자동 생성
export function generateAiMap(prompt = '', currentPaper = 'white') {
  const intent = parseIntent(prompt, currentPaper);
  const spd = speedFor(intent.difficulty);
  const walls = [];
  const obstacles = [];
  const gimmicks = [];

  const map = {
    id: '',
    title: intent.raw ? intent.raw.slice(0, 18) : '',
    author: 'AI 설계사',
    diff: intent.difficulty === 'easy' ? 'AI 쉬움' : intent.difficulty === 'hard' ? 'AI 매운맛' : 'AI 보통',
    paper: intent.paper,
    mode: 'drag',
    winRule: 'boss',
    surviveSec: 15,
    killGoal: 15,
    canShoot: false,
    buildTower: false,
    createdAt: Date.now(),
    plays: 0,
    start: { x: 54, y: 590 },
    boss: { x: 332, y: 78, r: 28, hp: 1, pattern: 'none', range: 0, speed: 1.4 },
    walls,
    obstacles,
    gimmicks
  };

  if (intent.genre === 'defense') {
    map.title = map.title || pick(['AI 무한 러쉬 디펜스', 'AI 랜덤 타워 입구막기']);
    map.winRule = Math.random() > 0.5 ? 'survive' : 'kill';
    map.surviveSec = 25;
    map.killGoal = 18;
    map.canShoot = true;
    map.buildTower = true;
    map.start = { x: 195, y: 450 };
    map.boss = { x: 195, y: 74, r: 24, hp: 1, pattern: 'none', range: 0, speed: 1.4 };
    walls.push({ id: nid('w'), x: 10, y: 310, w: 132, h: 14, kind: 'solid' });
    walls.push({ id: nid('w'), x: 248, y: 310, w: 132, h: 14, kind: 'solid' });
    gimmicks.push({ id: nid('g'), type: 'spawner', x: 78, y: 74, size: 20, speed: spd, dir: 0, phase: 0 });
    gimmicks.push({ id: nid('g'), type: 'spawner', x: 312, y: 74, size: 20, speed: spd, dir: 1, phase: 1.1 });
    gimmicks.push({ id: nid('g'), type: 'base', x: 195, y: 585, size: 24 });
    gimmicks.push({ id: nid('g'), type: 'ally', x: 138, y: 348, size: 16, pair: 0 });
    gimmicks.push({ id: nid('g'), type: 'ally', x: 252, y: 348, size: 16, pair: 3 });
    return map;
  }

  if (intent.genre === 'bound') {
    map.title = map.title || pick(['AI 바운드 폭탄피하기', 'AI 리듬 폭발길']);
    walls.push({ id: nid('w'), x: 10, y: 486, w: 284, h: 12, kind: 'solid' });
    walls.push({ id: nid('w'), x: 96, y: 326, w: 284, h: 12, kind: 'solid' });
    walls.push({ id: nid('w'), x: 10, y: 168, w: 284, h: 12, kind: 'solid' });
    [150, 224, 298].forEach((x, i) => gimmicks.push({ id: nid('g'), type: 'pulse', x, y: 574, w: 66, h: 96, speed: spd + 0.2, phase: i * 0.7 }));
    [292, 214, 136].forEach((x, i) => gimmicks.push({ id: nid('g'), type: 'pulse', x, y: 406, w: 66, h: 96, speed: spd + 0.3, phase: i * 0.7 + 0.4 }));
    [150, 226, 302].forEach((x, i) => gimmicks.push({ id: nid('g'), type: 'pulse', x, y: 248, w: 66, h: 96, speed: spd + 0.4, phase: i * 0.75 }));
    gimmicks.push({ id: nid('g'), type: 'checkpoint', x: 52, y: 406, size: 16 });
    return map;
  }

  if (intent.genre === 'raid') {
    map.title = map.title || pick(['AI 보스 레이드 결전', 'AI 영웅 키우기 보스전']);
    map.canShoot = true;
    map.buildTower = true;
    map.start = { x: 195, y: 550 };
    map.boss = { x: 195, y: 98, r: 34, hp: intent.difficulty === 'hard' ? 55 : 35, pattern: 'h', range: 95, speed: 1.6 };
    walls.push({ id: nid('w'), x: 86, y: 360, w: 68, h: 14, kind: 'solid' });
    walls.push({ id: nid('w'), x: 236, y: 360, w: 68, h: 14, kind: 'solid' });
    gimmicks.push({ id: nid('g'), type: 'spawner', x: 48, y: 220, size: 18, speed: spd * 0.9, dir: 0, phase: 0 });
    gimmicks.push({ id: nid('g'), type: 'spawner', x: 342, y: 220, size: 18, speed: spd * 0.9, dir: 1, phase: 1.2 });
    gimmicks.push({ id: nid('g'), type: 'ally', x: 195, y: 410, size: 16, pair: 2 });
    gimmicks.push({ id: nid('g'), type: 'shield', x: 64, y: 520, size: 16 });
    return map;
  }

  if (intent.genre === 'kite' || intent.genre === 'zombie') {
    const isKite = intent.genre === 'kite';
    map.title = map.title || (isKite ? 'AI 마린 컨트롤 카이팅' : 'AI 좀비 서바이벌');
    map.winRule = isKite ? 'kill' : 'survive';
    map.killGoal = 15;
    map.surviveSec = 20;
    map.canShoot = isKite;
    map.start = { x: 195, y: 340 };
    walls.push({ id: nid('w'), x: 100, y: 230, w: 62, h: 14, kind: 'solid' });
    walls.push({ id: nid('w'), x: 228, y: 440, w: 62, h: 14, kind: 'solid' });
    gimmicks.push({ id: nid('g'), type: 'spawner', x: 48, y: 74, size: 18, speed: spd, dir: 0, phase: 0 });
    gimmicks.push({ id: nid('g'), type: 'spawner', x: 342, y: 74, size: 18, speed: spd, dir: 1, phase: 1.0 });
    gimmicks.push({ id: nid('g'), type: 'spawner', x: 195, y: 590, size: 18, speed: spd * 0.9, dir: 0, phase: 1.8 });
    gimmicks.push({ id: nid('g'), type: 'shield', x: 70, y: 340, size: 16 });
    gimmicks.push({ id: nid('g'), type: 'portal', x: 56, y: 520, pair: 0, size: 17 });
    gimmicks.push({ id: nid('g'), type: 'portal', x: 334, y: 155, pair: 0, size: 17 });
    return map;
  }

  if (intent.genre === 'obby') {
    // 로블록스 점프 오비 타워!
    map.mode = 'jump';
    map.title = map.title || pick(['AI 하늘 오비 타워', 'AI 스프링 점프길', 'AI 구름 오비']);
    map.start = { x: 56, y: 604 };
    map.boss = { x: 328, y: 84, r: 28, pattern: 'none', range: 0, speed: 1.4 };

    // 1층 바닥부터 지그재그 발판 6단 (점프 높이 ~95px 이내로 확실히 도달 가능!)
    const plats = [
      { x: 14, y: 626, w: 135, h: 14, kind: 'solid' },
      { x: 190, y: 556, w: 120, h: 14, kind: 'solid' },
      { x: 64, y: 478, w: 124, h: 14, kind: Math.random() > 0.5 ? 'ice' : 'solid' },
      { x: 215, y: 400, w: 118, h: 14, kind: 'solid', pattern: 'h', range: 36, speed: spd * 0.7 },
      { x: 52, y: 318, w: 126, h: 14, kind: intent.difficulty === 'hard' ? 'vanish' : 'bounce' },
      { x: 200, y: 234, w: 122, h: 14, kind: 'solid' },
      { x: 60, y: 156, w: 115, h: 14, kind: 'solid' },
      { x: 225, y: 124, w: 145, h: 14, kind: 'solid' }
    ];
    plats.forEach((p) => walls.push({ id: nid('w'), ...p }));

    // 스프링 & 체크포인트 & 코인
    gimmicks.push({ id: nid('g'), type: 'spring', x: 120, y: 614, size: 16 });
    gimmicks.push({ id: nid('g'), type: 'checkpoint', x: 118, y: 462, size: 16 });
    gimmicks.push({ id: nid('g'), type: 'coin', x: 250, y: 526, size: 15 });
    gimmicks.push({ id: nid('g'), type: 'coin', x: 264, y: 204, size: 15 });
    gimmicks.push({ id: nid('g'), type: 'coin', x: 114, y: 126, size: 15 });
    if (intent.wantPortal) {
      gimmicks.push({ id: nid('g'), type: 'portal', x: 292, y: 526, pair: 0, size: 17 });
      gimmicks.push({ id: nid('g'), type: 'portal', x: 95, y: 288, pair: 0, size: 17 });
    }

    // 발판 사이 장애물
    obstacles.push({ id: nid('o'), type: 'mover', x: 195, y: 356, size: 16, pattern: 'h', range: 68, speed: spd, phase: 0, dir: 0 });
    obstacles.push({ id: nid('o'), type: 'bomb', x: 175, y: 194, size: 16, pattern: 'v', range: 36, speed: spd, phase: 1, dir: 0 });
    if (intent.wantTurret || intent.difficulty === 'hard') {
      obstacles.push({ id: nid('o'), type: 'turret', x: 350, y: 310, size: 16, pattern: 'none', range: 0, speed: spd * 0.85, phase: 0, dir: 3 });
    }
  } else if (intent.genre === 'survive') {
    // 15초 탄막 생존 경기장!
    map.mode = 'drag';
    map.winRule = 'survive';
    map.surviveSec = intent.difficulty === 'easy' ? 12 : intent.difficulty === 'hard' ? 20 : 15;
    map.title = map.title || pick(['AI 15초 탄막 생존', 'AI 대포 폭격 피하기', 'AI 폭탄 소나기']);
    map.start = { x: 195, y: 340 };

    // 엄폐용 작은 벽 2개
    walls.push({ id: nid('w'), x: 105, y: 230, w: 60, h: 12, kind: 'solid' });
    walls.push({ id: nid('w'), x: 225, y: 440, w: 60, h: 12, kind: 'solid' });

    // 사방 대포 + 회전 톱니
    obstacles.push({ id: nid('o'), type: 'turret', x: 42, y: 74, size: 17, pattern: 'follow', range: 0, speed: spd * 0.85, phase: 0, dir: 1 });
    obstacles.push({ id: nid('o'), type: 'turret', x: 348, y: 74, size: 17, pattern: 'follow', range: 0, speed: spd * 0.85, phase: 1.5, dir: 3 });
    obstacles.push({ id: nid('o'), type: 'turret', x: 42, y: 590, size: 17, pattern: 'none', range: 0, speed: spd * 0.9, phase: 0.7, dir: 1 });
    obstacles.push({ id: nid('o'), type: 'turret', x: 348, y: 590, size: 17, pattern: 'none', range: 0, speed: spd * 0.9, phase: 2.1, dir: 3 });
    obstacles.push({ id: nid('o'), type: 'mover', x: 195, y: 150, size: 16, pattern: 'h', range: 110, speed: spd, phase: 0, dir: 0 });
    obstacles.push({ id: nid('o'), type: 'bomb', x: 195, y: 525, size: 16, pattern: 'h', range: 110, speed: spd, phase: 2.2, dir: 0 });
    if (intent.difficulty !== 'easy') {
      obstacles.push({ id: nid('o'), type: 'mover', x: 195, y: 340, size: 15, pattern: 'rot', range: 118, speed: spd * 0.9, phase: 0, dir: 0 });
    }

    gimmicks.push({ id: nid('g'), type: 'shield', x: 86, y: 340, size: 16 });
    gimmicks.push({ id: nid('g'), type: 'shield', x: 304, y: 340, size: 16 });
    gimmicks.push({ id: nid('g'), type: 'portal', x: 64, y: 155, pair: 0, size: 17 });
    gimmicks.push({ id: nid('g'), type: 'portal', x: 326, y: 510, pair: 0, size: 17 });
  } else if (intent.genre === 'space') {
    // 우주 무중력 관성 게임!
    map.mode = 'space';
    map.paper = intent.paper === 'white' ? 'chalk' : intent.paper;
    map.title = map.title || pick(['AI 우주 무중력 탈출', 'AI 빙판 우주선', 'AI 은하 포탈 여행']);
    map.start = { x: 58, y: 588 };
    map.boss = { x: 324, y: 84, r: 28, pattern: 'h', range: 45, speed: 1.4 };

    walls.push({ id: nid('w'), x: 10, y: 460, w: 250, h: 14, kind: 'bounce' });
    walls.push({ id: nid('w'), x: 130, y: 310, w: 250, h: 14, kind: 'bounce' });
    walls.push({ id: nid('w'), x: 10, y: 170, w: 240, h: 14, kind: 'ice' });

    gimmicks.push({ id: nid('g'), type: 'boost', x: 324, y: 540, dir: 0, size: 17 });
    gimmicks.push({ id: nid('g'), type: 'portal', x: 64, y: 390, pair: 0, size: 17 });
    gimmicks.push({ id: nid('g'), type: 'portal', x: 320, y: 240, pair: 0, size: 17 });
    gimmicks.push({ id: nid('g'), type: 'shield', x: 195, y: 390, size: 16 });

    obstacles.push({ id: nid('o'), type: 'bomb', x: 195, y: 540, size: 17, pattern: 'rot', range: 46, speed: spd, phase: 0, dir: 0 });
    obstacles.push({ id: nid('o'), type: 'mover', x: 195, y: 240, size: 17, pattern: 'h', range: 95, speed: spd, phase: 1.1, dir: 0 });
    obstacles.push({ id: nid('o'), type: 'turret', x: 54, y: 95, size: 16, pattern: 'none', range: 0, speed: spd * 0.85, phase: 0, dir: 1 });
  } else if (intent.genre === 'escape') {
    // 열쇠·자물쇠 문 방탈출 미로!
    map.mode = 'drag';
    map.title = map.title || pick(['AI 황금열쇠 방탈출', 'AI 비밀문 미로', 'AI 자물쇠 던전']);
    map.start = { x: 54, y: 590 };
    map.boss = { x: 328, y: 80, r: 28, pattern: 'none', range: 0, speed: 1.4 };

    walls.push({ id: nid('w'), x: 10, y: 495, w: 285, h: 12, kind: 'solid' });
    walls.push({ id: nid('w'), x: 95, y: 350, w: 285, h: 12, kind: 'solid' });
    walls.push({ id: nid('w'), x: 95, y: 210, w: 285, h: 12, kind: 'solid' });
    // 보스 방 세로 벽 + 자물쇠 문
    walls.push({ id: nid('w'), x: 248, y: 10, w: 12, h: 132, kind: 'solid' });
    gimmicks.push({ id: nid('g'), type: 'door', x: 254, y: 176, w: 22, h: 62, size: 22 });
    // 열쇠는 3층 왼쪽 깊숙한 곳에!
    gimmicks.push({ id: nid('g'), type: 'key', x: 58, y: 278, size: 17 });
    gimmicks.push({ id: nid('g'), type: 'checkpoint', x: 332, y: 424, size: 16 });
    gimmicks.push({ id: nid('g'), type: 'shield', x: 58, y: 424, size: 16 });

    obstacles.push({ id: nid('o'), type: 'mover', x: 195, y: 565, size: 16, pattern: 'h', range: 82, speed: spd, phase: 0, dir: 0 });
    obstacles.push({ id: nid('o'), type: 'bomb', x: 195, y: 424, size: 16, pattern: 'patrol', range: 52, speed: spd, phase: 0, dir: 0 });
    obstacles.push({ id: nid('o'), type: 'mover', x: 185, y: 280, size: 16, pattern: intent.wantFollow ? 'follow' : 'v', range: 46, speed: spd, phase: 1.2, dir: 0 });
    obstacles.push({ id: nid('o'), type: 'turret', x: 50, y: 76, size: 16, pattern: 'none', range: 0, speed: spd * 0.8, phase: 0, dir: 1 });
  } else if (intent.genre === 'coins') {
    // 별·코인 수집 아케이드!
    map.mode = 'drag';
    map.winRule = 'coins';
    map.title = map.title || pick(['AI 별코인 대작전', 'AI 황금별 수집가', 'AI 보물찾기 종이']);
    map.start = { x: 56, y: 590 };

    walls.push({ id: nid('w'), x: 96, y: 460, w: 198, h: 12, kind: 'solid' });
    walls.push({ id: nid('w'), x: 96, y: 210, w: 198, h: 12, kind: 'solid' });
    walls.push({ id: nid('w'), x: 190, y: 280, w: 12, h: 115, kind: 'solid' });

    const coinSpots = [
      [330, 580], [60, 340], [330, 340], [60, 95], [195, 95], [330, 95]
    ];
    coinSpots.forEach(([cx, cy]) => gimmicks.push({ id: nid('g'), type: 'coin', x: cx, y: cy, size: 15 }));
    gimmicks.push({ id: nid('g'), type: 'portal', x: 330, y: 520, pair: 0, size: 17 });
    gimmicks.push({ id: nid('g'), type: 'portal', x: 60, y: 155, pair: 0, size: 17 });
    gimmicks.push({ id: nid('g'), type: 'shield', x: 195, y: 530, size: 16 });

    obstacles.push({ id: nid('o'), type: 'mover', x: 195, y: 575, size: 16, pattern: 'h', range: 85, speed: spd, phase: 0, dir: 0 });
    obstacles.push({ id: nid('o'), type: 'bomb', x: 125, y: 340, size: 16, pattern: 'rot', range: 44, speed: spd, phase: 0, dir: 0 });
    obstacles.push({ id: nid('o'), type: 'bomb', x: 268, y: 340, size: 16, pattern: 'rot', range: 44, speed: -spd, phase: 1.5, dir: 0 });
    obstacles.push({ id: nid('o'), type: 'mover', x: 195, y: 150, size: 16, pattern: 'h', range: 110, speed: spd * 1.05, phase: 0.6, dir: 0 });
  } else {
    // 다채로운 멀티층 어드벤처 (기본 AI 생성)
    map.mode = 'drag';
    map.title = map.title || pick(['AI 비밀 4층 모험', 'AI 연필 던전', 'AI 보스 대격돌', 'AI 포탈 어드벤처']);
    map.start = { x: 54, y: 590 };
    map.boss = {
      x: 326, y: 80, r: 28,
      pattern: intent.difficulty === 'hard' ? 'v' : 'none',
      range: intent.difficulty === 'hard' ? 28 : 0,
      speed: 1.7
    };

    const y1 = 492, y2 = 338, y3 = 184;
    walls.push({ id: nid('w'), x: 10, y: y1, w: 286, h: 12, kind: 'solid' });
    walls.push({ id: nid('w'), x: 10, y: y2, w: 140, h: 12, kind: 'solid' });
    walls.push({ id: nid('w'), x: 236, y: y2, w: 144, h: 12, kind: 'solid' });
    walls.push({ id: nid('w'), x: 94, y: y3, w: 286, h: 12, kind: 'solid' });

    const hazardPool = [];
    if (intent.wantSpike) hazardPool.push('spike', 'spike');
    if (intent.wantBomb) hazardPool.push('bomb', 'bomb');
    if (intent.wantTurret) hazardPool.push('turret');
    if (!hazardPool.length) hazardPool.push('spike', 'bomb', 'mover');

    const patPool = intent.wantRot
      ? ['rot', 'rot', 'h']
      : intent.wantFollow
        ? ['follow', 'h', 'v']
        : ['h', 'v', 'rot', 'patrol'];

    const zones = [
      { x: 205, y: 572, pat: pick(patPool), range: 52 },
      { x: 265, y: 416, pat: pick(patPool), range: 46 },
      { x: 135, y: 416, pat: 'v', range: 42 },
      { x: 155, y: 262, pat: pick(patPool), range: 48 },
      { x: 210, y: 98, pat: pick(patPool), range: 44 }
    ];
    const count = intent.difficulty === 'easy' ? 4 : intent.difficulty === 'hard' ? 5 : 5;
    zones.slice(0, count).forEach((z, idx) => {
      const type = pick(hazardPool);
      obstacles.push({
        id: nid('o'),
        type,
        x: z.x,
        y: z.y,
        size: 16,
        pattern: type === 'turret' ? (intent.wantFollow ? 'follow' : 'none') : z.pat,
        range: type === 'turret' ? 0 : z.range,
        speed: spd * (idx % 2 === 0 ? 1 : -1),
        phase: idx * 0.9,
        dir: idx % 4
      });
    });

    // 기믹 자동 조합
    gimmicks.push({ id: nid('g'), type: 'checkpoint', x: 334, y: 416, size: 16 });
    if (intent.wantPortal || Math.random() > 0.45) {
      gimmicks.push({ id: nid('g'), type: 'portal', x: 336, y: 572, pair: 0, size: 17 });
      gimmicks.push({ id: nid('g'), type: 'portal', x: 56, y: 416, pair: 0, size: 17 });
    }
    if (intent.wantShield || intent.difficulty !== 'hard') {
      gimmicks.push({ id: nid('g'), type: 'shield', x: 280, y: 262, size: 16 });
    }
    gimmicks.push({ id: nid('g'), type: 'coin', x: 195, y: 338, size: 15 });
    gimmicks.push({ id: nid('g'), type: 'coin', x: 54, y: 96, size: 15 });
  }

  return map;
}

// 2) 기존 맵 유지 + 빈 공간에 AI 스마트 자동 배치 (+추가)
export function aiAutoPopulate(existingMap, prompt = '') {
  const map = JSON.parse(JSON.stringify(existingMap));
  map.walls = map.walls || [];
  map.obstacles = map.obstacles || [];
  map.gimmicks = map.gimmicks || [];

  const intent = parseIntent(prompt, map.paper || 'white');
  const spd = speedFor(intent.difficulty);
  if (prompt && intent.paper !== (map.paper || 'white')) {
    map.paper = intent.paper;
  }

  const placedPoints = [
    ...map.obstacles.map((o) => ({ x: o.x, y: o.y })),
    ...map.gimmicks.map((g) => ({ x: g.x, y: g.y }))
  ];

  const findOpenSpot = () => {
    for (let attempt = 0; attempt < 45; attempt++) {
      const x = Math.round(rand(MARGIN_L + 34, MARGIN_R - 34));
      const y = Math.round(rand(MARGIN_T + 38, MARGIN_B - 38));
      if (pointBlocked(x, y, map.walls, map.start, map.boss, 28)) continue;
      const tooClose = placedPoints.some((p) => Math.hypot(p.x - x, p.y - y) < 54);
      if (tooClose) continue;
      placedPoints.push({ x, y });
      return { x, y };
    }
    return null;
  };

  // 장애물 3~5개 자동 배치
  const obsCount = intent.difficulty === 'easy' ? 3 : intent.difficulty === 'hard' ? 5 : 4;
  const types = intent.wantTurret
    ? ['turret', 'bomb', 'mover']
    : intent.wantBomb
      ? ['bomb', 'bomb', 'mover']
      : intent.wantSpike
        ? ['spike', 'spike', 'mover']
        : ['spike', 'bomb', 'mover', 'turret'];
  const pats = intent.wantRot
    ? ['rot', 'h']
    : intent.wantFollow
      ? ['follow', 'h']
      : ['h', 'v', 'rot', 'none'];

  let added = 0;
  for (let i = 0; i < obsCount && map.obstacles.length < 120; i++) {
    const pt = findOpenSpot();
    if (!pt) break;
    const type = pick(types);
    const pat = type === 'turret' ? (intent.wantFollow ? 'follow' : 'none') : pick(pats);
    map.obstacles.push({
      id: nid('o'),
      type,
      x: pt.x,
      y: pt.y,
      size: 16,
      pattern: pat,
      range: pat === 'none' || pat === 'follow' ? 0 : Math.round(rand(34, 62)),
      speed: spd,
      phase: Number(rand(0, 6).toFixed(1)),
      dir: Math.floor(Math.random() * 4)
    });
    added++;
  }

  // 기믹 2~3개 자동 배치 (포탈 쌍 or 코인/스프링/방패)
  if (intent.wantPortal) {
    const p1 = findOpenSpot();
    const p2 = findOpenSpot();
    if (p1 && p2) {
      map.gimmicks.push({ id: nid('g'), type: 'portal', x: p1.x, y: p1.y, pair: 0, size: 17 });
      map.gimmicks.push({ id: nid('g'), type: 'portal', x: p2.x, y: p2.y, pair: 0, size: 17 });
      added += 2;
    }
  } else {
    const gTypes = intent.wantSpring ? ['spring', 'coin'] : ['coin', 'shield', 'boost'];
    for (let i = 0; i < 2; i++) {
      const pt = findOpenSpot();
      if (!pt) break;
      map.gimmicks.push({
        id: nid('g'),
        type: pick(gTypes),
        x: pt.x,
        y: pt.y,
        size: 16,
        dir: Math.floor(Math.random() * 4)
      });
      added++;
    }
  }

  return { map, added };
}
