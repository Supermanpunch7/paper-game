// 기본 모험 맵 10개 + 에디터 기본 4층 템플릿
// 모든 맵은 1층 왼쪽(x: 58, y: 514)에서 출발해 4층 맨 오른쪽 보스 몸통에 닿으면 클리어하도록 설계됨.

// 레이아웃 A: 1F 왼쪽 출발 → 1F 오른쪽 통로 → 2F 가운데 통로 → 3F 왼쪽 통로 → 4F 오른쪽 보스
const LAYOUT_A_WALLS = () => [
  // 1-2층 경계 (오른쪽 x=324..404 통로)
  { id: 'w1', x: 16, y: 432, w: 308, h: 12 },
  // 2-3층 경계 (가운데 x=170..250 통로)
  { id: 'w2a', x: 16, y: 293, w: 154, h: 12 },
  { id: 'w2b', x: 250, y: 293, w: 154, h: 12 },
  // 3-4층 경계 (왼쪽 x=16..96 통로)
  { id: 'w3', x: 96, y: 154, w: 308, h: 12 }
];

// 레이아웃 B: 1F 왼쪽 출발 → 1F 가운데 통로 → 2F 오른쪽 통로 → 3F 왼쪽 통로 → 4F 오른쪽 보스
const LAYOUT_B_WALLS = () => [
  // 1-2층 경계 (가운데 x=170..250 통로)
  { id: 'w1a', x: 16, y: 432, w: 154, h: 12 },
  { id: 'w1b', x: 250, y: 432, w: 154, h: 12 },
  // 2-3층 경계 (오른쪽 x=324..404 통로)
  { id: 'w2', x: 16, y: 293, w: 308, h: 12 },
  // 3-4층 경계 (왼쪽 x=16..96 통로)
  { id: 'w3', x: 96, y: 154, w: 308, h: 12 }
];

// 레이아웃 C: 1F 왼쪽 출발 → 1F 오른쪽 통로 → 2F 왼쪽 통로 → 3F 가운데 통로 → 4F 오른쪽 보스
const LAYOUT_C_WALLS = () => [
  // 1-2층 경계 (오른쪽 x=324..404 통로)
  { id: 'w1', x: 16, y: 432, w: 308, h: 12 },
  // 2-3층 경계 (왼쪽 x=16..96 통로)
  { id: 'w2', x: 96, y: 293, w: 308, h: 12 },
  // 3-4층 경계 (가운데 x=170..250 통로)
  { id: 'w3a', x: 16, y: 154, w: 154, h: 12 },
  { id: 'w3b', x: 250, y: 154, w: 154, h: 12 }
];

export function createBlankEditorMap() {
  return {
    id: '',
    title: '내 종이 모험',
    author: '',
    diff: '커스텀',
    createdAt: Date.now(),
    plays: 0,
    start: { x: 58, y: 514 },
    boss: { x: 356, y: 86, r: 28 },
    walls: LAYOUT_A_WALLS(),
    obstacles: [
      { id: 'o1', type: 'spike', x: 210, y: 562, size: 17, pattern: 'none', range: 0, speed: 1.8, phase: 0, dir: 0 },
      { id: 'o2', type: 'mover', x: 210, y: 88, size: 18, pattern: 'h', range: 70, speed: 1.8, phase: 0, dir: 0 }
    ]
  };
}

export const SEED_MAPS = [
  {
    id: 'seed-01',
    title: '1교시 몸풀기',
    author: '우리형',
    diff: '입문',
    seed: true,
    plays: 148,
    createdAt: 1735516800000,
    start: { x: 58, y: 514 },
    boss: { x: 356, y: 86, r: 28 },
    walls: LAYOUT_A_WALLS(),
    obstacles: [
      { id: 'o1', type: 'spike', x: 210, y: 562, size: 17, pattern: 'none', range: 0, speed: 1.6, phase: 0, dir: 0 },
      { id: 'o2', type: 'spike', x: 295, y: 418, size: 17, pattern: 'none', range: 0, speed: 1.6, phase: 0, dir: 0 },
      { id: 'o3', type: 'bomb', x: 140, y: 224, size: 17, pattern: 'v', range: 34, speed: 1.4, phase: 0, dir: 0 },
      { id: 'o4', type: 'spike', x: 220, y: 140, size: 17, pattern: 'none', range: 0, speed: 1.6, phase: 0, dir: 0 }
    ]
  },
  {
    id: 'seed-02',
    title: '형의 연필 함정',
    author: '우리형',
    diff: '초급',
    seed: true,
    plays: 124,
    createdAt: 1735516900000,
    start: { x: 58, y: 514 },
    boss: { x: 356, y: 86, r: 28 },
    walls: LAYOUT_B_WALLS(),
    obstacles: [
      { id: 'o1', type: 'bomb', x: 155, y: 506, size: 17, pattern: 'v', range: 36, speed: 1.8, phase: 0, dir: 0 },
      { id: 'o2', type: 'spike', x: 270, y: 418, size: 16, pattern: 'none', range: 0, speed: 1.6, phase: 0, dir: 0 },
      { id: 'o3', type: 'bomb', x: 265, y: 364, size: 17, pattern: 'h', range: 64, speed: 1.7, phase: 1.2, dir: 0 },
      { id: 'o4', type: 'mover', x: 215, y: 224, size: 18, pattern: 'h', range: 78, speed: 2.0, phase: 0, dir: 0 },
      { id: 'o5', type: 'bomb', x: 230, y: 88, size: 17, pattern: 'v', range: 42, speed: 1.9, phase: 0.6, dir: 0 }
    ]
  },
  {
    id: 'seed-03',
    title: '지우개 가루 폭풍',
    author: '앞자리짝꿍',
    diff: '초급',
    seed: true,
    plays: 112,
    createdAt: 1735517000000,
    start: { x: 58, y: 514 },
    boss: { x: 356, y: 86, r: 28 },
    walls: LAYOUT_B_WALLS(),
    obstacles: [
      { id: 'o1', type: 'spike', x: 145, y: 510, size: 16, pattern: 'v', range: 38, speed: 2.0, phase: 0, dir: 0 },
      { id: 'o2', type: 'spike', x: 280, y: 510, size: 16, pattern: 'v', range: 38, speed: 2.0, phase: 3.14, dir: 2 },
      { id: 'o3', type: 'mover', x: 150, y: 366, size: 17, pattern: 'v', range: 44, speed: 2.1, phase: 0, dir: 0 },
      { id: 'o4', type: 'mover', x: 265, y: 366, size: 17, pattern: 'v', range: 44, speed: 2.1, phase: 3.14, dir: 0 },
      { id: 'o5', type: 'spike', x: 210, y: 224, size: 16, pattern: 'v', range: 42, speed: 2.3, phase: 1.5, dir: 0 },
      { id: 'o6', type: 'bomb', x: 225, y: 90, size: 17, pattern: 'v', range: 44, speed: 2.2, phase: 0, dir: 0 }
    ]
  },
  {
    id: 'seed-04',
    title: '빙글빙글 컴퍼스',
    author: '수학부장',
    diff: '중급',
    seed: true,
    plays: 136,
    createdAt: 1735517100000,
    start: { x: 58, y: 514 },
    boss: { x: 356, y: 86, r: 28 },
    walls: LAYOUT_A_WALLS(),
    obstacles: [
      { id: 'o1', type: 'mover', x: 220, y: 508, size: 17, pattern: 'rot', range: 44, speed: 1.9, phase: 0, dir: 0 },
      { id: 'o2', type: 'bomb', x: 285, y: 366, size: 17, pattern: 'rot', range: 42, speed: -2.0, phase: 0, dir: 0 },
      { id: 'o3', type: 'bomb', x: 285, y: 366, size: 17, pattern: 'rot', range: 42, speed: -2.0, phase: 3.14, dir: 0 },
      { id: 'o4', type: 'mover', x: 145, y: 224, size: 17, pattern: 'rot', range: 42, speed: 2.2, phase: 0.8, dir: 0 },
      { id: 'o5', type: 'spike', x: 225, y: 88, size: 16, pattern: 'rot', range: 38, speed: 2.3, phase: 0, dir: 0 }
    ]
  },
  {
    id: 'seed-05',
    title: '지그재그 방과후',
    author: '연필대장',
    diff: '중급',
    seed: true,
    plays: 98,
    createdAt: 1735517200000,
    start: { x: 58, y: 514 },
    boss: { x: 356, y: 86, r: 28 },
    walls: [
      ...LAYOUT_C_WALLS(),
      { id: 'w4', x: 190, y: 492, w: 12, h: 84 },
      { id: 'w5', x: 220, y: 305, w: 12, h: 78 },
      { id: 'w6', x: 118, y: 210, w: 12, h: 83 }
    ],
    obstacles: [
      { id: 'o1', type: 'spike', x: 265, y: 562, size: 16, pattern: 'none', range: 0, speed: 1.6, phase: 0, dir: 0 },
      { id: 'o2', type: 'bomb', x: 145, y: 472, size: 16, pattern: 'h', range: 34, speed: 2.1, phase: 0, dir: 0 },
      { id: 'o3', type: 'mover', x: 292, y: 366, size: 17, pattern: 'v', range: 38, speed: 2.0, phase: 0, dir: 0 },
      { id: 'o4', type: 'bomb', x: 148, y: 372, size: 16, pattern: 'h', range: 44, speed: 2.2, phase: 1.1, dir: 0 },
      { id: 'o5', type: 'mover', x: 165, y: 224, size: 17, pattern: 'v', range: 40, speed: 2.1, phase: 0, dir: 0 },
      { id: 'o6', type: 'bomb', x: 268, y: 88, size: 17, pattern: 'v', range: 44, speed: 2.3, phase: 0, dir: 0 },
      { id: 'o7', type: 'spike', x: 298, y: 140, size: 16, pattern: 'none', range: 0, speed: 1.6, phase: 0, dir: 0 }
    ]
  },
  {
    id: 'seed-06',
    title: '폭탄 시계탑',
    author: '문방구사장',
    diff: '중급',
    seed: true,
    plays: 89,
    createdAt: 1735517300000,
    start: { x: 58, y: 514 },
    boss: { x: 356, y: 86, r: 28 },
    walls: LAYOUT_C_WALLS(),
    obstacles: [
      { id: 'o1', type: 'bomb', x: 180, y: 506, size: 16, pattern: 'rot', range: 38, speed: 2.1, phase: 0, dir: 0 },
      { id: 'o2', type: 'bomb', x: 285, y: 506, size: 16, pattern: 'rot', range: 38, speed: -2.1, phase: 1.5, dir: 0 },
      { id: 'o3', type: 'mover', x: 210, y: 365, size: 18, pattern: 'h', range: 105, speed: 2.1, phase: 0, dir: 0 },
      { id: 'o4', type: 'spike', x: 145, y: 280, size: 16, pattern: 'none', range: 0, speed: 1.6, phase: 0, dir: 0 },
      { id: 'o5', type: 'bomb', x: 165, y: 224, size: 17, pattern: 'rot', range: 42, speed: 2.3, phase: 0, dir: 0 },
      { id: 'o6', type: 'mover', x: 270, y: 88, size: 17, pattern: 'v', range: 44, speed: 2.4, phase: 0, dir: 0 }
    ]
  },
  {
    id: 'seed-07',
    title: '문방구 골목 대탈출',
    author: '딱지왕',
    diff: '상급',
    seed: true,
    plays: 104,
    createdAt: 1735517400000,
    start: { x: 58, y: 514 },
    boss: { x: 356, y: 86, r: 28 },
    walls: [
      { id: 'w1a', x: 16, y: 432, w: 124, h: 12 },
      { id: 'w1b', x: 204, y: 432, w: 120, h: 12 },
      { id: 'w2a', x: 16, y: 293, w: 140, h: 12 },
      { id: 'w2b', x: 224, y: 293, w: 104, h: 12 },
      { id: 'w3', x: 96, y: 154, w: 308, h: 12 }
    ],
    obstacles: [
      { id: 'o1', type: 'spike', x: 172, y: 432, size: 16, pattern: 'none', range: 0, speed: 1.6, phase: 0, dir: 0 },
      { id: 'o2', type: 'mover', x: 235, y: 506, size: 17, pattern: 'h', range: 85, speed: 2.4, phase: 0, dir: 0 },
      { id: 'o3', type: 'bomb', x: 190, y: 365, size: 17, pattern: 'v', range: 46, speed: 2.5, phase: 0, dir: 0 },
      { id: 'o4', type: 'mover', x: 295, y: 365, size: 17, pattern: 'h', range: 52, speed: 2.4, phase: 1.5, dir: 0 },
      { id: 'o5', type: 'bomb', x: 245, y: 224, size: 17, pattern: 'rot', range: 46, speed: 2.5, phase: 0, dir: 0 },
      { id: 'o6', type: 'spike', x: 160, y: 92, size: 16, pattern: 'v', range: 44, speed: 2.6, phase: 0, dir: 0 },
      { id: 'o7', type: 'bomb', x: 255, y: 92, size: 16, pattern: 'v', range: 44, speed: 2.6, phase: 3.14, dir: 0 }
    ]
  },
  {
    id: 'seed-08',
    title: '형 몰래 4층까지',
    author: '막내동생',
    diff: '상급',
    seed: true,
    plays: 82,
    createdAt: 1735517500000,
    start: { x: 58, y: 514 },
    boss: { x: 356, y: 86, r: 28 },
    walls: LAYOUT_A_WALLS(),
    obstacles: [
      { id: 'o1', type: 'mover', x: 230, y: 478, size: 16, pattern: 'h', range: 95, speed: 2.7, phase: 0, dir: 0 },
      { id: 'o2', type: 'mover', x: 230, y: 540, size: 16, pattern: 'h', range: 95, speed: 2.7, phase: 3.14, dir: 0 },
      { id: 'o3', type: 'bomb', x: 285, y: 365, size: 17, pattern: 'v', range: 46, speed: 2.6, phase: 0, dir: 0 },
      { id: 'o4', type: 'bomb', x: 135, y: 365, size: 17, pattern: 'v', range: 46, speed: 2.6, phase: 2.1, dir: 0 },
      { id: 'o5', type: 'mover', x: 160, y: 224, size: 18, pattern: 'h', range: 95, speed: 2.9, phase: 0.7, dir: 0 },
      { id: 'o6', type: 'spike', x: 180, y: 140, size: 16, pattern: 'none', range: 0, speed: 1.8, phase: 0, dir: 0 },
      { id: 'o7', type: 'bomb', x: 245, y: 86, size: 17, pattern: 'rot', range: 42, speed: 2.7, phase: 0, dir: 0 }
    ]
  },
  {
    id: 'seed-09',
    title: '회전목마 지뢰밭',
    author: '공책요정',
    diff: '고수',
    seed: true,
    plays: 76,
    createdAt: 1735517600000,
    start: { x: 58, y: 514 },
    boss: { x: 356, y: 86, r: 28 },
    walls: LAYOUT_B_WALLS(),
    obstacles: [
      { id: 'o1', type: 'spike', x: 195, y: 506, size: 15, pattern: 'rot', range: 42, speed: 2.5, phase: 0, dir: 0 },
      { id: 'o2', type: 'spike', x: 195, y: 506, size: 15, pattern: 'rot', range: 42, speed: 2.5, phase: 3.14, dir: 2 },
      { id: 'o3', type: 'mover', x: 165, y: 366, size: 16, pattern: 'rot', range: 42, speed: -2.6, phase: 0, dir: 0 },
      { id: 'o4', type: 'bomb', x: 275, y: 366, size: 16, pattern: 'rot', range: 42, speed: 2.6, phase: 1.5, dir: 0 },
      { id: 'o5', type: 'mover', x: 215, y: 224, size: 17, pattern: 'rot', range: 48, speed: 2.8, phase: 0, dir: 0 },
      { id: 'o6', type: 'bomb', x: 215, y: 224, size: 16, pattern: 'rot', range: 48, speed: 2.8, phase: 3.14, dir: 0 },
      { id: 'o7', type: 'bomb', x: 235, y: 88, size: 16, pattern: 'rot', range: 44, speed: -2.8, phase: 0, dir: 0 },
      { id: 'o8', type: 'spike', x: 155, y: 88, size: 15, pattern: 'v', range: 42, speed: 2.5, phase: 0.9, dir: 0 }
    ]
  },
  {
    id: 'seed-10',
    title: '전설의 A4 최종보스',
    author: '전교1등화가',
    diff: '고수',
    seed: true,
    plays: 94,
    createdAt: 1735517700000,
    start: { x: 58, y: 514 },
    boss: { x: 356, y: 86, r: 28 },
    walls: [
      ...LAYOUT_A_WALLS(),
      { id: 'w4', x: 196, y: 18, w: 12, h: 66 }
    ],
    obstacles: [
      { id: 'o1', type: 'mover', x: 225, y: 506, size: 17, pattern: 'h', range: 92, speed: 2.8, phase: 0, dir: 0 },
      { id: 'o2', type: 'spike', x: 295, y: 562, size: 16, pattern: 'none', range: 0, speed: 1.8, phase: 0, dir: 0 },
      { id: 'o3', type: 'bomb', x: 290, y: 365, size: 16, pattern: 'rot', range: 44, speed: 2.7, phase: 0, dir: 0 },
      { id: 'o4', type: 'mover', x: 145, y: 365, size: 16, pattern: 'v', range: 48, speed: 2.9, phase: 1.2, dir: 0 },
      { id: 'o5', type: 'bomb', x: 245, y: 224, size: 16, pattern: 'h', range: 78, speed: 2.9, phase: 0, dir: 0 },
      { id: 'o6', type: 'spike', x: 145, y: 224, size: 16, pattern: 'v', range: 45, speed: 2.7, phase: 2.0, dir: 0 },
      { id: 'o7', type: 'mover', x: 145, y: 100, size: 16, pattern: 'v', range: 36, speed: 2.6, phase: 0, dir: 0 },
      { id: 'o8', type: 'bomb', x: 270, y: 88, size: 16, pattern: 'rot', range: 44, speed: -2.9, phase: 0, dir: 0 }
    ]
  }
];
