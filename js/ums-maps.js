// 스타크래프트 전설의 유즈맵 인기 10종 (종이게임 스튜디오 기본 탑재)
// 모두 에디터에서 열어 구조를 보거나 똑같이 변형·제작 가능!

export const UMS_MAPS = [
  {
    id: 'ums-01',
    title: '[유즈맵] 무한 러쉬 입구막기',
    author: '스타전설',
    diff: '디펜스',
    ums: true,
    seed: true,
    paper: 'white',
    mode: 'drag',
    winRule: 'survive',
    surviveSec: 25,
    canShoot: true,
    buildTower: true,
    plays: 245,
    createdAt: 1735600100000,
    start: { x: 195, y: 460 },
    boss: { x: 326, y: 80, r: 28, hp: 1, pattern: 'none', range: 0, speed: 1.4 },
    walls: [
      // 입구 막기 병목 성벽
      { id: 'w1', x: 10, y: 310, w: 135, h: 16, kind: 'solid' },
      { id: 'w2', x: 245, y: 310, w: 135, h: 16, kind: 'solid' }
    ],
    obstacles: [],
    gimmicks: [
      { id: 'g1', type: 'spawner', x: 96, y: 74, size: 20, speed: 2.0, dir: 0, phase: 0 },
      { id: 'g2', type: 'spawner', x: 294, y: 74, size: 20, speed: 1.8, dir: 1, phase: 1.2 },
      { id: 'g3', type: 'base', x: 195, y: 590, size: 24 },
      { id: 'g4', type: 'ally', x: 136, y: 348, size: 16, pair: 0 },
      { id: 'g5', type: 'ally', x: 254, y: 348, size: 16, pair: 3 },
      { id: 'g6', type: 'shield', x: 54, y: 470, size: 16 }
    ]
  },
  {
    id: 'ums-02',
    title: '[유즈맵] 랜덤 타워 디펜스',
    author: '랜타디장인',
    diff: '타워디펜스',
    ums: true,
    seed: true,
    paper: 'grid',
    mode: 'drag',
    winRule: 'kill',
    killGoal: 18,
    canShoot: true,
    buildTower: true,
    plays: 232,
    createdAt: 1735600200000,
    start: { x: 195, y: 335 },
    boss: { x: 326, y: 80, r: 28, hp: 1, pattern: 'none', range: 0, speed: 1.4 },
    walls: [
      { id: 'w1', x: 10, y: 205, w: 270, h: 12, kind: 'solid' },
      { id: 'w2', x: 110, y: 410, w: 270, h: 12, kind: 'solid' }
    ],
    obstacles: [],
    gimmicks: [
      { id: 'g1', type: 'spawner', x: 56, y: 86, size: 20, speed: 2.2, dir: 0, phase: 0 },
      { id: 'g2', type: 'base', x: 326, y: 575, size: 24 },
      { id: 'g3', type: 'ally', x: 195, y: 165, size: 16, pair: 1 },
      { id: 'g4', type: 'coin', x: 315, y: 295, size: 15 },
      { id: 'g5', type: 'coin', x: 70, y: 510, size: 15 }
    ]
  },
  {
    id: 'ums-03',
    title: '[유즈맵] 바운드 폭탄피하기',
    author: '바운드고수',
    diff: '타이밍',
    ums: true,
    seed: true,
    paper: 'cream',
    mode: 'drag',
    winRule: 'boss',
    plays: 218,
    createdAt: 1735600300000,
    start: { x: 54, y: 594 },
    boss: { x: 328, y: 74, r: 28, hp: 1, pattern: 'none', range: 0, speed: 1.4 },
    walls: [
      { id: 'w1', x: 10, y: 486, w: 286, h: 12, kind: 'solid' },
      { id: 'w2', x: 94, y: 326, w: 286, h: 12, kind: 'solid' },
      { id: 'w3', x: 10, y: 168, w: 286, h: 12, kind: 'solid' }
    ],
    obstacles: [],
    gimmicks: [
      // 1층 리듬 폭발칸
      { id: 'g1', type: 'pulse', x: 150, y: 574, w: 66, h: 98, speed: 2.0, phase: 0 },
      { id: 'g2', type: 'pulse', x: 224, y: 574, w: 66, h: 98, speed: 2.0, phase: 0.7 },
      { id: 'g3', type: 'pulse', x: 300, y: 574, w: 66, h: 98, speed: 2.0, phase: 1.4 },
      // 2층 리듬 폭발칸
      { id: 'g4', type: 'pulse', x: 295, y: 406, w: 68, h: 98, speed: 2.2, phase: 0.4 },
      { id: 'g5', type: 'pulse', x: 215, y: 406, w: 68, h: 98, speed: 2.2, phase: 1.1 },
      { id: 'g6', type: 'pulse', x: 135, y: 406, w: 68, h: 98, speed: 2.2, phase: 1.8 },
      { id: 'g7', type: 'checkpoint', x: 52, y: 406, size: 16 },
      // 3층 리듬 폭발칸
      { id: 'g8', type: 'pulse', x: 148, y: 248, w: 68, h: 98, speed: 2.4, phase: 0 },
      { id: 'g9', type: 'pulse', x: 228, y: 248, w: 68, h: 98, speed: 2.4, phase: 0.8 },
      { id: 'g10', type: 'pulse', x: 308, y: 248, w: 68, h: 98, speed: 2.4, phase: 1.6 },
      // 4층 보스 앞
      { id: 'g11', type: 'pulse', x: 225, y: 88, w: 72, h: 108, speed: 2.3, phase: 0.5 }
    ]
  },
  {
    id: 'ums-04',
    title: '[유즈맵] 보스 레이드 달리기',
    author: '레이드대장',
    diff: '보스레이드',
    ums: true,
    seed: true,
    paper: 'white',
    mode: 'drag',
    winRule: 'boss',
    canShoot: true,
    buildTower: true,
    plays: 206,
    createdAt: 1735600400000,
    start: { x: 54, y: 598 },
    boss: { x: 195, y: 92, r: 34, hp: 35, pattern: 'h', range: 90, speed: 1.5 },
    walls: [
      { id: 'w1', x: 10, y: 510, w: 280, h: 12, kind: 'solid' },
      { id: 'w2', x: 100, y: 375, w: 280, h: 12, kind: 'solid' }
    ],
    obstacles: [
      { id: 'o1', type: 'mover', x: 195, y: 580, size: 16, pattern: 'h', range: 82, speed: 2.1, phase: 0, dir: 0 },
      { id: 'o2', type: 'bomb', x: 220, y: 444, size: 16, pattern: 'v', range: 40, speed: 2.2, phase: 0.8, dir: 0 }
    ],
    gimmicks: [
      { id: 'g1', type: 'checkpoint', x: 56, y: 318, size: 16 },
      { id: 'g2', type: 'shield', x: 330, y: 318, size: 16 },
      { id: 'g3', type: 'coin', x: 195, y: 444, size: 15 },
      { id: 'g4', type: 'coin', x: 332, y: 580, size: 15 },
      { id: 'g5', type: 'ally', x: 195, y: 318, size: 16, pair: 2 }
    ]
  },
  {
    id: 'ums-05',
    title: '[유즈맵] 저글링 스피드 달리기',
    author: '질주본능',
    diff: '레이스',
    ums: true,
    seed: true,
    paper: 'mint',
    mode: 'drag',
    winRule: 'boss',
    plays: 198,
    createdAt: 1735600500000,
    start: { x: 54, y: 594 },
    boss: { x: 328, y: 74, r: 28, hp: 1, pattern: 'none', range: 0, speed: 1.4 },
    walls: [
      { id: 'w1', x: 10, y: 492, w: 284, h: 12, kind: 'solid' },
      { id: 'w2', x: 96, y: 336, w: 284, h: 12, kind: 'solid' },
      { id: 'w3', x: 10, y: 180, w: 284, h: 12, kind: 'solid' }
    ],
    obstacles: [
      { id: 'o1', type: 'mover', x: 180, y: 572, size: 16, pattern: 'v', range: 44, speed: 2.5, phase: 0, dir: 0 },
      { id: 'o2', type: 'mover', x: 255, y: 416, size: 16, pattern: 'v', range: 44, speed: 2.6, phase: 1.4, dir: 0 },
      { id: 'o3', type: 'bomb', x: 195, y: 258, size: 16, pattern: 'rot', range: 46, speed: 2.5, phase: 0, dir: 0 },
      { id: 'o4', type: 'spike', x: 195, y: 96, size: 16, pattern: 'v', range: 46, speed: 2.6, phase: 0.7, dir: 0 }
    ],
    gimmicks: [
      { id: 'g1', type: 'boost', x: 120, y: 574, dir: 1, size: 17 },
      { id: 'g2', type: 'boost', x: 334, y: 534, dir: 0, size: 17 },
      { id: 'g3', type: 'boost', x: 175, y: 416, dir: 3, size: 17 },
      { id: 'g4', type: 'checkpoint', x: 54, y: 396, size: 16 },
      { id: 'g5', type: 'portal', x: 330, y: 258, pair: 0, size: 17 },
      { id: 'g6', type: 'portal', x: 56, y: 96, pair: 0, size: 17 },
      { id: 'g7', type: 'boost', x: 125, y: 96, dir: 1, size: 17 }
    ]
  },
  {
    id: 'ums-06',
    title: '[유즈맵] 좀비 서바이벌 20초',
    author: '생존왕',
    diff: '좀비생존',
    ums: true,
    seed: true,
    paper: 'chalk',
    mode: 'drag',
    winRule: 'survive',
    surviveSec: 20,
    canShoot: false,
    plays: 190,
    createdAt: 1735600600000,
    start: { x: 195, y: 335 },
    boss: { x: 326, y: 80, r: 28, hp: 1, pattern: 'none', range: 0, speed: 1.4 },
    walls: [
      { id: 'w1', x: 96, y: 215, w: 60, h: 16, kind: 'solid' },
      { id: 'w2', x: 234, y: 215, w: 60, h: 16, kind: 'solid' },
      { id: 'w3', x: 96, y: 445, w: 60, h: 16, kind: 'solid' },
      { id: 'w4', x: 234, y: 445, w: 60, h: 16, kind: 'solid' }
    ],
    obstacles: [],
    gimmicks: [
      { id: 'g1', type: 'spawner', x: 46, y: 66, size: 18, speed: 1.7, dir: 0, phase: 0 },
      { id: 'g2', type: 'spawner', x: 344, y: 66, size: 18, speed: 1.6, dir: 0, phase: 1.2 },
      { id: 'g3', type: 'spawner', x: 46, y: 600, size: 18, speed: 1.6, dir: 1, phase: 2.0 },
      { id: 'g4', type: 'spawner', x: 344, y: 600, size: 18, speed: 1.7, dir: 0, phase: 0.6 },
      { id: 'g5', type: 'portal', x: 56, y: 335, pair: 0, size: 17 },
      { id: 'g6', type: 'portal', x: 334, y: 335, pair: 0, size: 17 },
      { id: 'g7', type: 'shield', x: 195, y: 140, size: 16 },
      { id: 'g8', type: 'shield', x: 195, y: 530, size: 16 }
    ]
  },
  {
    id: 'ums-07',
    title: '[유즈맵] 마린 컨트롤 카이팅',
    author: '벌처컨트롤',
    diff: '컨트롤',
    ums: true,
    seed: true,
    paper: 'sky',
    mode: 'drag',
    winRule: 'kill',
    killGoal: 15,
    canShoot: true,
    buildTower: false,
    plays: 184,
    createdAt: 1735600700000,
    start: { x: 195, y: 520 },
    boss: { x: 326, y: 80, r: 28, hp: 1, pattern: 'none', range: 0, speed: 1.4 },
    walls: [
      { id: 'w1', x: 155, y: 330, w: 80, h: 16, kind: 'solid' }
    ],
    obstacles: [
      { id: 'o1', type: 'turret', x: 44, y: 335, size: 16, pattern: 'none', range: 0, speed: 1.5, phase: 0, dir: 1 },
      { id: 'o2', type: 'turret', x: 346, y: 335, size: 16, pattern: 'none', range: 0, speed: 1.5, phase: 1.4, dir: 3 }
    ],
    gimmicks: [
      { id: 'g1', type: 'spawner', x: 96, y: 78, size: 19, speed: 2.0, dir: 0, phase: 0 },
      { id: 'g2', type: 'spawner', x: 294, y: 78, size: 19, speed: 2.0, dir: 1, phase: 1.0 },
      { id: 'g3', type: 'shield', x: 64, y: 560, size: 16 },
      { id: 'g4', type: 'shield', x: 326, y: 560, size: 16 }
    ]
  },
  {
    id: 'ums-08',
    title: '[유즈맵] 감옥 탈출 열쇠 미로',
    author: '탈옥마스터',
    diff: '방탈출',
    ums: true,
    seed: true,
    paper: 'lined',
    mode: 'drag',
    winRule: 'boss',
    plays: 176,
    createdAt: 1735600800000,
    start: { x: 54, y: 594 },
    boss: { x: 330, y: 76, r: 28, hp: 1, pattern: 'none', range: 0, speed: 1.4 },
    walls: [
      { id: 'w1', x: 10, y: 500, w: 265, h: 12, kind: 'solid' },
      { id: 'w2', x: 115, y: 356, w: 265, h: 12, kind: 'solid' },
      { id: 'w3', x: 115, y: 210, w: 265, h: 12, kind: 'solid' },
      { id: 'w4', x: 246, y: 10, w: 12, h: 132, kind: 'solid' },
      { id: 'w5', x: 150, y: 512, w: 12, h: 72, kind: 'solid' }
    ],
    obstacles: [
      { id: 'o1', type: 'mover', x: 240, y: 585, size: 15, pattern: 'h', range: 64, speed: 2.2, phase: 0, dir: 0 },
      { id: 'o2', type: 'bomb', x: 210, y: 428, size: 16, pattern: 'patrol', range: 54, speed: 2.1, phase: 0, dir: 0 },
      { id: 'o3', type: 'mover', x: 165, y: 282, size: 16, pattern: 'h', range: 84, speed: 2.3, phase: 1.0, dir: 0 },
      { id: 'o4', type: 'turret', x: 46, y: 80, size: 16, pattern: 'none', range: 0, speed: 1.6, phase: 0, dir: 1 }
    ],
    gimmicks: [
      { id: 'g1', type: 'key', x: 54, y: 145, size: 17 },
      { id: 'g2', type: 'door', x: 252, y: 176, w: 22, h: 64, size: 22 },
      { id: 'g3', type: 'checkpoint', x: 332, y: 428, size: 16 },
      { id: 'g4', type: 'shield', x: 54, y: 428, size: 16 }
    ]
  },
  {
    id: 'ums-09',
    title: '[유즈맵] 혈압 마라톤 정밀길',
    author: '혈압상승',
    diff: '극한컨트롤',
    ums: true,
    seed: true,
    paper: 'pink',
    mode: 'drag',
    winRule: 'boss',
    plays: 170,
    createdAt: 1735600900000,
    start: { x: 52, y: 598 },
    boss: { x: 330, y: 74, r: 26, hp: 1, pattern: 'none', range: 0, speed: 1.4 },
    walls: [
      { id: 'w1', x: 10, y: 530, w: 300, h: 12, kind: 'solid' },
      { id: 'w2', x: 80, y: 424, w: 300, h: 12, kind: 'solid' },
      { id: 'w3', x: 10, y: 318, w: 300, h: 12, kind: 'solid' },
      { id: 'w4', x: 80, y: 212, w: 300, h: 12, kind: 'solid' },
      { id: 'w5', x: 10, y: 122, w: 270, h: 12, kind: 'solid' }
    ],
    obstacles: [
      { id: 'o1', type: 'spike', x: 150, y: 636, size: 15, pattern: 'none', range: 0, speed: 1.6, phase: 0, dir: 0 },
      { id: 'o2', type: 'spike', x: 245, y: 554, size: 15, pattern: 'none', range: 0, speed: 1.6, phase: 0, dir: 2 },
      { id: 'o3', type: 'mover', x: 210, y: 476, size: 15, pattern: 'h', range: 90, speed: 2.5, phase: 0, dir: 0 },
      { id: 'o4', type: 'bomb', x: 190, y: 372, size: 15, pattern: 'v', range: 26, speed: 2.6, phase: 0.7, dir: 0 },
      { id: 'o5', type: 'mover', x: 215, y: 265, size: 15, pattern: 'rot', range: 32, speed: 2.8, phase: 0, dir: 0 },
      { id: 'o6', type: 'spike', x: 170, y: 168, size: 14, pattern: 'h', range: 75, speed: 2.5, phase: 1.2, dir: 0 }
    ],
    gimmicks: [
      { id: 'g1', type: 'checkpoint', x: 46, y: 372, size: 16 },
      { id: 'g2', type: 'pulse', x: 210, y: 66, w: 66, h: 90, speed: 2.2, phase: 0 }
    ]
  },
  {
    id: 'ums-10',
    title: '[유즈맵] 영웅 키우기 대격전',
    author: '영웅전설',
    diff: '영웅키우기',
    ums: true,
    seed: true,
    paper: 'yellow',
    mode: 'drag',
    winRule: 'boss',
    canShoot: true,
    buildTower: true,
    plays: 214,
    createdAt: 1735601000000,
    start: { x: 195, y: 540 },
    boss: { x: 195, y: 98, r: 36, hp: 50, pattern: 'h', range: 105, speed: 1.6 },
    walls: [
      { id: 'w1', x: 86, y: 360, w: 68, h: 14, kind: 'solid' },
      { id: 'w2', x: 236, y: 360, w: 68, h: 14, kind: 'solid' }
    ],
    obstacles: [],
    gimmicks: [
      { id: 'g1', type: 'spawner', x: 46, y: 225, size: 19, speed: 1.8, dir: 0, phase: 0 },
      { id: 'g2', type: 'spawner', x: 344, y: 225, size: 19, speed: 1.8, dir: 1, phase: 1.1 },
      { id: 'g3', type: 'ally', x: 120, y: 392, size: 16, pair: 0 },
      { id: 'g4', type: 'ally', x: 270, y: 392, size: 16, pair: 3 },
      { id: 'g5', type: 'shield', x: 195, y: 420, size: 16 },
      { id: 'g6', type: 'coin', x: 64, y: 480, size: 15 },
      { id: 'g7', type: 'coin', x: 326, y: 480, size: 15 }
    ]
  }
];
