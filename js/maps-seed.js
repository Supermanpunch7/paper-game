// 모바일 풀스크린(390x660) 기본 모험 맵 10개 + 백지 에디터 템플릿
// 기본 종이는 깨끗한 흰 종이(white), 다양한 종이 색과 물리·기믹(점프 오비, 포탈, 대포, 열쇠/문, 코인, 생존, 우주)까지 체험 가능!

import { UMS_MAPS } from './ums-maps.js?v=2.17';

export function createFourFloorWalls() {
  return [
    { id: 'w1', x: 10, y: 492, w: 286, h: 12, kind: 'solid' },
    { id: 'w2a', x: 10, y: 336, w: 140, h: 12, kind: 'solid' },
    { id: 'w2b', x: 236, y: 336, w: 144, h: 12, kind: 'solid' },
    { id: 'w3', x: 94, y: 180, w: 286, h: 12, kind: 'solid' }
  ];
}

export function createBlankEditorMap() {
  return {
    id: '',
    title: '내 종이 게임',
    author: '',
    diff: '커스텀',
    paper: 'white',
    mode: 'drag',
    winRule: 'boss',
    surviveSec: 15,
    killGoal: 15,
    canShoot: false,
    buildTower: false,
    createdAt: Date.now(),
    plays: 0,
    start: { x: 54, y: 590 },
    boss: { x: 326, y: 80, r: 28, hp: 1, pattern: 'none', range: 0, speed: 1.4 },
    walls: [],
    obstacles: [],
    gimmicks: []
  };
}

export const FEATURED_MAPS = [
  {
    id: 'ojingeo-01',
    title: '오징어 땅콩 만세통 돌격',
    author: '오징어땅콩 공식',
    diff: '인기 1위',
    featured: true,
    externalUrl: 'https://ojingeo-ttangkong.vercel.app',
    seed: true,
    paper: 'cream',
    mode: 'drag',
    winRule: 'boss',
    plays: 777,
    createdAt: 1735700000000,
    start: { x: 54, y: 602 },
    boss: { x: 195, y: 74, r: 28, hp: 1, pattern: 'h', range: 46, speed: 1.5 },
    walls: [
      // 아래쪽 문 (바깥마당 -> 오징어 몸통 입구)
      { id: 'sq-b1', x: 38, y: 540, w: 120, h: 12, kind: 'solid' },
      { id: 'sq-b2', x: 232, y: 540, w: 120, h: 12, kind: 'solid' },
      // 오징어 몸통 양옆 분필선
      { id: 'sq-l', x: 38, y: 274, w: 12, h: 278, kind: 'solid' },
      { id: 'sq-r', x: 340, y: 274, w: 12, h: 278, kind: 'solid' },
      // 오징어 골목 (좁은 목)
      { id: 'sq-n1', x: 38, y: 268, w: 124, h: 12, kind: 'solid' },
      { id: 'sq-n2', x: 228, y: 268, w: 124, h: 12, kind: 'solid' },
      { id: 'sq-nc1', x: 150, y: 212, w: 12, h: 68, kind: 'solid' },
      { id: 'sq-nc2', x: 228, y: 212, w: 12, h: 68, kind: 'solid' },
      // 오징어 머리 삼각형 울타리
      { id: 'sq-h1', x: 54, y: 204, w: 108, h: 12, kind: 'solid' },
      { id: 'sq-h2', x: 228, y: 204, w: 108, h: 12, kind: 'solid' },
      { id: 'sq-h3', x: 64, y: 128, w: 56, h: 12, kind: 'bounce' },
      { id: 'sq-h4', x: 270, y: 128, w: 56, h: 12, kind: 'bounce' }
    ],
    obstacles: [
      // 오징어 몸통 수비수들
      { id: 'sq-o1', type: 'mover', x: 195, y: 472, size: 17, pattern: 'h', range: 96, speed: 1.9, phase: 0, dir: 0 },
      { id: 'sq-o2', type: 'bomb', x: 195, y: 392, size: 17, pattern: 'rot', range: 52, speed: 2.0, phase: 0.4, dir: 0 },
      { id: 'sq-o3', type: 'mover', x: 195, y: 318, size: 16, pattern: 'h', range: 92, speed: -2.2, phase: 1.1, dir: 0 },
      // 오징어 머리 만세통 최종 수비수
      { id: 'sq-o4', type: 'spike', x: 195, y: 134, size: 15, pattern: 'h', range: 58, speed: 2.3, phase: 0, dir: 0 }
    ],
    gimmicks: [
      // 오징어 몸통 안 딱지(코인) + 바람(밀어내기)
      { id: 'sq-g1', type: 'boost', x: 195, y: 508, dir: 0, size: 17 },
      { id: 'sq-g2', type: 'coin', x: 90, y: 432, size: 15 },
      { id: 'sq-g3', type: 'coin', x: 300, y: 356, size: 15 },
      // 오징어 골목 통과 보상: 빨간 망토 방패 + 세이브 깃발
      { id: 'sq-g4', type: 'shield', x: 195, y: 184, size: 17 },
      { id: 'sq-g5', type: 'checkpoint', x: 118, y: 174, size: 16 }
    ]
  }
];

export const CLASSIC_MAPS = [
  {
    id: 'seed-01',
    title: '1교시 흰종이 몸풀기',
    author: '우리형',
    diff: '입문',
    paper: 'white',
    mode: 'drag',
    winRule: 'boss',
    seed: true,
    plays: 162,
    createdAt: 1735516800000,
    start: { x: 54, y: 590 },
    boss: { x: 326, y: 80, r: 28, pattern: 'none', range: 0, speed: 1.4 },
    walls: createFourFloorWalls(),
    obstacles: [
      { id: 'o1', type: 'spike', x: 200, y: 636, size: 17, pattern: 'none', range: 0, speed: 1.6, phase: 0, dir: 0 },
      { id: 'o2', type: 'spike', x: 278, y: 478, size: 16, pattern: 'none', range: 0, speed: 1.6, phase: 0, dir: 0 },
      { id: 'o3', type: 'bomb', x: 145, y: 258, size: 17, pattern: 'v', range: 38, speed: 1.5, phase: 0, dir: 0 },
      { id: 'o4', type: 'mover', x: 205, y: 92, size: 17, pattern: 'v', range: 38, speed: 1.6, phase: 0, dir: 0 }
    ],
    gimmicks: [
      { id: 'g1', type: 'checkpoint', x: 332, y: 416, size: 16 },
      { id: 'g2', type: 'coin', x: 195, y: 336, size: 15 }
    ]
  },
  {
    id: 'seed-02',
    title: '하늘 스프링 점프 오비',
    author: '오비장인',
    diff: '점프·초급',
    paper: 'sky',
    mode: 'jump',
    winRule: 'boss',
    seed: true,
    plays: 154,
    createdAt: 1735516900000,
    start: { x: 54, y: 604 },
    boss: { x: 326, y: 84, r: 28, pattern: 'none', range: 0, speed: 1.4 },
    walls: [
      { id: 'w1', x: 10, y: 628, w: 145, h: 14, kind: 'solid' },
      { id: 'w2', x: 196, y: 556, w: 120, h: 14, kind: 'solid' },
      { id: 'w3', x: 64, y: 476, w: 120, h: 14, kind: 'bounce' },
      { id: 'w4', x: 215, y: 384, w: 120, h: 14, kind: 'solid', pattern: 'h', range: 32, speed: 1.3 },
      { id: 'w5', x: 56, y: 294, w: 126, h: 14, kind: 'ice' },
      { id: 'w6', x: 205, y: 210, w: 118, h: 14, kind: 'solid' },
      { id: 'w7', x: 228, y: 126, w: 142, h: 14, kind: 'solid' }
    ],
    obstacles: [
      { id: 'o1', type: 'mover', x: 190, y: 335, size: 16, pattern: 'h', range: 64, speed: 1.7, phase: 0, dir: 0 },
      { id: 'o2', type: 'bomb', x: 155, y: 168, size: 16, pattern: 'v', range: 34, speed: 1.8, phase: 0.8, dir: 0 }
    ],
    gimmicks: [
      { id: 'g1', type: 'spring', x: 124, y: 616, size: 16 },
      { id: 'g2', type: 'checkpoint', x: 118, y: 278, size: 16 },
      { id: 'g3', type: 'coin', x: 256, y: 526, size: 15 },
      { id: 'g4', type: 'coin', x: 264, y: 180, size: 15 }
    ]
  },
  {
    id: 'seed-03',
    title: '포탈 순간이동 대작전',
    author: '마법연필',
    diff: '초급',
    paper: 'white',
    mode: 'drag',
    winRule: 'boss',
    seed: true,
    plays: 143,
    createdAt: 1735517000000,
    start: { x: 54, y: 590 },
    boss: { x: 326, y: 80, r: 28, pattern: 'none', range: 0, speed: 1.4 },
    walls: [
      { id: 'w1', x: 10, y: 450, w: 370, h: 12, kind: 'solid' },
      { id: 'w2', x: 10, y: 225, w: 370, h: 12, kind: 'solid' }
    ],
    obstacles: [
      { id: 'o1', type: 'bomb', x: 195, y: 550, size: 17, pattern: 'v', range: 52, speed: 2.0, phase: 0, dir: 0 },
      { id: 'o2', type: 'mover', x: 195, y: 338, size: 18, pattern: 'rot', range: 54, speed: 2.1, phase: 0, dir: 0 },
      { id: 'o3', type: 'spike', x: 195, y: 118, size: 16, pattern: 'v', range: 52, speed: 2.1, phase: 1.2, dir: 0 }
    ],
    gimmicks: [
      { id: 'g1', type: 'portal', x: 332, y: 552, pair: 0, size: 18 },
      { id: 'g2', type: 'portal', x: 58, y: 338, pair: 0, size: 18 },
      { id: 'g3', type: 'portal', x: 332, y: 338, pair: 1, size: 18 },
      { id: 'g4', type: 'portal', x: 58, y: 118, pair: 1, size: 18 },
      { id: 'g5', type: 'shield', x: 132, y: 338, size: 16 }
    ]
  },
  {
    id: 'seed-04',
    title: '칠판 15초 대포 생존',
    author: '탄막고수',
    diff: '생존·중급',
    paper: 'chalk',
    mode: 'drag',
    winRule: 'survive',
    surviveSec: 15,
    seed: true,
    plays: 139,
    createdAt: 1735517100000,
    start: { x: 195, y: 340 },
    boss: { x: 326, y: 80, r: 28, pattern: 'none', range: 0, speed: 1.4 },
    walls: [
      { id: 'w1', x: 100, y: 235, w: 58, h: 12, kind: 'solid' },
      { id: 'w2', x: 232, y: 445, w: 58, h: 12, kind: 'solid' }
    ],
    obstacles: [
      { id: 'o1', type: 'turret', x: 42, y: 74, size: 17, pattern: 'follow', range: 0, speed: 1.6, phase: 0, dir: 1 },
      { id: 'o2', type: 'turret', x: 348, y: 74, size: 17, pattern: 'follow', range: 0, speed: 1.6, phase: 1.5, dir: 3 },
      { id: 'o3', type: 'turret', x: 42, y: 586, size: 17, pattern: 'none', range: 0, speed: 1.8, phase: 0.7, dir: 1 },
      { id: 'o4', type: 'turret', x: 348, y: 586, size: 17, pattern: 'none', range: 0, speed: 1.8, phase: 2.1, dir: 3 },
      { id: 'o5', type: 'mover', x: 195, y: 150, size: 16, pattern: 'h', range: 105, speed: 2.0, phase: 0, dir: 0 },
      { id: 'o6', type: 'bomb', x: 195, y: 525, size: 16, pattern: 'h', range: 105, speed: 2.0, phase: 2.0, dir: 0 }
    ],
    gimmicks: [
      { id: 'g1', type: 'shield', x: 82, y: 340, size: 16 },
      { id: 'g2', type: 'shield', x: 308, y: 340, size: 16 }
    ]
  },
  {
    id: 'seed-05',
    title: '황금열쇠 방탈출 미로',
    author: '탐정연필',
    diff: '중급',
    paper: 'cream',
    mode: 'drag',
    winRule: 'boss',
    seed: true,
    plays: 128,
    createdAt: 1735517200000,
    start: { x: 54, y: 590 },
    boss: { x: 326, y: 80, r: 28, pattern: 'none', range: 0, speed: 1.4 },
    walls: [
      { id: 'w1', x: 10, y: 495, w: 286, h: 12, kind: 'solid' },
      { id: 'w2', x: 94, y: 348, w: 286, h: 12, kind: 'solid' },
      { id: 'w3', x: 94, y: 205, w: 286, h: 12, kind: 'solid' },
      { id: 'w4', x: 248, y: 10, w: 12, h: 130, kind: 'solid' }
    ],
    obstacles: [
      { id: 'o1', type: 'mover', x: 195, y: 568, size: 16, pattern: 'h', range: 82, speed: 2.0, phase: 0, dir: 0 },
      { id: 'o2', type: 'bomb', x: 195, y: 424, size: 16, pattern: 'patrol', range: 52, speed: 2.1, phase: 0, dir: 0 },
      { id: 'o3', type: 'mover', x: 185, y: 278, size: 16, pattern: 'v', range: 44, speed: 2.2, phase: 1.0, dir: 0 },
      { id: 'o4', type: 'turret', x: 46, y: 76, size: 16, pattern: 'none', range: 0, speed: 1.6, phase: 0, dir: 1 }
    ],
    gimmicks: [
      { id: 'g1', type: 'key', x: 56, y: 276, size: 17 },
      { id: 'g2', type: 'door', x: 254, y: 172, w: 22, h: 64, size: 22 },
      { id: 'g3', type: 'checkpoint', x: 332, y: 422, size: 16 }
    ]
  },
  {
    id: 'seed-06',
    title: '모눈종이 별코인 6개',
    author: '수학부장',
    diff: '코인·중급',
    paper: 'grid',
    mode: 'drag',
    winRule: 'coins',
    seed: true,
    plays: 118,
    createdAt: 1735517300000,
    start: { x: 54, y: 590 },
    boss: { x: 326, y: 80, r: 28, pattern: 'none', range: 0, speed: 1.4 },
    walls: [
      { id: 'w1', x: 96, y: 455, w: 198, h: 12, kind: 'solid' },
      { id: 'w2', x: 96, y: 215, w: 198, h: 12, kind: 'solid' },
      { id: 'w3', x: 190, y: 280, w: 12, h: 115, kind: 'solid' }
    ],
    obstacles: [
      { id: 'o1', type: 'mover', x: 195, y: 566, size: 16, pattern: 'h', range: 86, speed: 2.1, phase: 0, dir: 0 },
      { id: 'o2', type: 'bomb', x: 124, y: 338, size: 16, pattern: 'rot', range: 44, speed: 2.0, phase: 0, dir: 0 },
      { id: 'o3', type: 'bomb', x: 268, y: 338, size: 16, pattern: 'rot', range: 44, speed: -2.0, phase: 1.5, dir: 0 },
      { id: 'o4', type: 'mover', x: 195, y: 140, size: 16, pattern: 'h', range: 110, speed: 2.2, phase: 0.5, dir: 0 }
    ],
    gimmicks: [
      { id: 'g1', type: 'coin', x: 330, y: 580, size: 15 },
      { id: 'g2', type: 'coin', x: 58, y: 338, size: 15 },
      { id: 'g3', type: 'coin', x: 332, y: 338, size: 15 },
      { id: 'g4', type: 'coin', x: 58, y: 92, size: 15 },
      { id: 'g5', type: 'coin', x: 195, y: 92, size: 15 },
      { id: 'g6', type: 'coin', x: 330, y: 92, size: 15 },
      { id: 'g7', type: 'boost', x: 332, y: 495, dir: 0, size: 17 }
    ]
  },
  {
    id: 'seed-07',
    title: '우주 무중력 칠판여행',
    author: '우주비행사',
    diff: '우주·중급',
    paper: 'chalk',
    mode: 'space',
    winRule: 'boss',
    seed: true,
    plays: 109,
    createdAt: 1735517400000,
    start: { x: 56, y: 588 },
    boss: { x: 320, y: 84, r: 28, pattern: 'h', range: 42, speed: 1.4 },
    walls: [
      { id: 'w1', x: 10, y: 460, w: 250, h: 14, kind: 'bounce' },
      { id: 'w2', x: 130, y: 310, w: 250, h: 14, kind: 'bounce' },
      { id: 'w3', x: 10, y: 170, w: 240, h: 14, kind: 'ice' }
    ],
    obstacles: [
      { id: 'o1', type: 'bomb', x: 195, y: 540, size: 17, pattern: 'rot', range: 46, speed: 1.9, phase: 0, dir: 0 },
      { id: 'o2', type: 'mover', x: 195, y: 240, size: 17, pattern: 'h', range: 90, speed: 2.0, phase: 1.1, dir: 0 },
      { id: 'o3', type: 'turret', x: 52, y: 92, size: 16, pattern: 'none', range: 0, speed: 1.5, phase: 0, dir: 1 }
    ],
    gimmicks: [
      { id: 'g1', type: 'boost', x: 324, y: 536, dir: 0, size: 17 },
      { id: 'g2', type: 'shield', x: 195, y: 386, size: 16 }
    ]
  },
  {
    id: 'seed-08',
    title: '줄노트 추격 유령톱니',
    author: '앞자리짝꿍',
    diff: '상급',
    paper: 'lined',
    mode: 'drag',
    winRule: 'boss',
    seed: true,
    plays: 97,
    createdAt: 1735517500000,
    start: { x: 54, y: 590 },
    boss: { x: 326, y: 80, r: 28, pattern: 'none', range: 0, speed: 1.4 },
    walls: createFourFloorWalls(),
    obstacles: [
      { id: 'o1', type: 'mover', x: 215, y: 566, size: 17, pattern: 'follow', range: 95, speed: 1.9, phase: 0, dir: 0 },
      { id: 'o2', type: 'bomb', x: 285, y: 416, size: 16, pattern: 'v', range: 48, speed: 2.4, phase: 0, dir: 0 },
      { id: 'o3', type: 'mover', x: 145, y: 260, size: 17, pattern: 'follow', range: 95, speed: 2.1, phase: 0, dir: 0 },
      { id: 'o4', type: 'turret', x: 342, y: 258, size: 16, pattern: 'none', range: 0, speed: 1.9, phase: 0, dir: 3 },
      { id: 'o5', type: 'bomb', x: 225, y: 92, size: 16, pattern: 'rot', range: 42, speed: 2.4, phase: 0, dir: 0 }
    ],
    gimmicks: [
      { id: 'g1', type: 'shield', x: 332, y: 566, size: 16 },
      { id: 'g2', type: 'checkpoint', x: 195, y: 312, size: 16 }
    ]
  },
  {
    id: 'seed-09',
    title: '분홍 색종이 사라지는 오비',
    author: '색종이달인',
    diff: '점프·상급',
    paper: 'pink',
    mode: 'jump',
    winRule: 'boss',
    seed: true,
    plays: 88,
    createdAt: 1735517600000,
    start: { x: 54, y: 604 },
    boss: { x: 326, y: 82, r: 28, pattern: 'none', range: 0, speed: 1.4 },
    walls: [
      { id: 'w1', x: 10, y: 628, w: 132, h: 14, kind: 'solid' },
      { id: 'w2', x: 185, y: 558, w: 112, h: 14, kind: 'vanish', phase: 0 },
      { id: 'w3', x: 64, y: 478, w: 112, h: 14, kind: 'solid' },
      { id: 'w4', x: 215, y: 398, w: 112, h: 14, kind: 'vanish', phase: 1.2 },
      { id: 'w5', x: 60, y: 312, w: 116, h: 14, kind: 'bounce' },
      { id: 'w6', x: 205, y: 210, w: 115, h: 14, kind: 'solid', pattern: 'h', range: 36, speed: 1.8 },
      { id: 'w7', x: 224, y: 124, w: 146, h: 14, kind: 'solid' }
    ],
    obstacles: [
      { id: 'o1', type: 'spike', x: 242, y: 544, size: 14, pattern: 'none', range: 0, speed: 1.6, phase: 0, dir: 0 },
      { id: 'o2', type: 'mover', x: 195, y: 345, size: 16, pattern: 'h', range: 82, speed: 2.3, phase: 0, dir: 0 },
      { id: 'o3', type: 'turret', x: 42, y: 146, size: 16, pattern: 'none', range: 0, speed: 1.7, phase: 0, dir: 1 }
    ],
    gimmicks: [
      { id: 'g1', type: 'checkpoint', x: 115, y: 462, size: 16 },
      { id: 'g2', type: 'shield', x: 115, y: 286, size: 16 }
    ]
  },
  {
    id: 'seed-10',
    title: '전설의 최종보스 종합던전',
    author: '전교1등화가',
    diff: '고수',
    paper: 'yellow',
    mode: 'drag',
    winRule: 'boss',
    seed: true,
    plays: 105,
    createdAt: 1735517700000,
    start: { x: 54, y: 590 },
    boss: { x: 318, y: 84, r: 28, pattern: 'v', range: 26, speed: 1.8 },
    walls: [
      ...createFourFloorWalls(),
      { id: 'w4', x: 224, y: 10, w: 12, h: 106, kind: 'solid' }
    ],
    obstacles: [
      { id: 'o1', type: 'mover', x: 205, y: 570, size: 16, pattern: 'h', range: 90, speed: 2.6, phase: 0, dir: 0 },
      { id: 'o2', type: 'bomb', x: 278, y: 416, size: 16, pattern: 'rot', range: 44, speed: 2.6, phase: 0, dir: 0 },
      { id: 'o3', type: 'mover', x: 125, y: 416, size: 16, pattern: 'v', range: 46, speed: 2.7, phase: 1.1, dir: 0 },
      { id: 'o4', type: 'turret', x: 342, y: 258, size: 16, pattern: 'follow', range: 0, speed: 2.0, phase: 0, dir: 3 },
      { id: 'o5', type: 'bomb', x: 155, y: 258, size: 16, pattern: 'rot', range: 44, speed: -2.6, phase: 0, dir: 0 },
      { id: 'o6', type: 'spike', x: 155, y: 95, size: 15, pattern: 'v', range: 46, speed: 2.6, phase: 0, dir: 0 }
    ],
    gimmicks: [
      { id: 'g1', type: 'checkpoint', x: 332, y: 416, size: 16 },
      { id: 'g2', type: 'key', x: 54, y: 416, size: 16 },
      { id: 'g3', type: 'door', x: 230, y: 146, w: 22, h: 64, size: 22 },
      { id: 'g4', type: 'shield', x: 270, y: 258, size: 16 }
    ]
  }
];

export const SEED_MAPS = [...FEATURED_MAPS, ...UMS_MAPS, ...CLASSIC_MAPS];
