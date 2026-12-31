// 종이게임 스튜디오 메인 컨트롤러 (맵 목록 / 플레이 / 스튜디오 에디터 / 종이색 / 규칙 / AI 자동 배치 / 공유)

import { createBlankEditorMap } from './maps-seed.js?v=2.11';
import { renderThumbnail, PAPER_THEMES, getTheme, EMOTE_LIST } from './sketch.js?v=2.11';
import { GameEngine } from './engine.js?v=2.11';
import { MapEditor } from './editor.js?v=2.11';
import { generateAiMap, aiAutoPopulate } from './ai-builder.js?v=2.11';
import { RoomClient, resolveRoomMap, MAX_ROOM_PLAYERS } from './multi.js?v=2.11';
import { NotifyCenter } from './notify.js?v=2.11';
import { sfx } from './sfx.js?v=2.11';
import {
  fetchAllMaps, loadMapFromUrl, publishMap, recordPlay, sanitizeMap,
  buildShareUrl, getMyMapIds, getSavedAuthor, setSavedAuthor,
  saveDraft, loadDraft, clearDraft
} from './store.js?v=2.11';

const $ = (id) => document.getElementById(id);

const MODE_LABEL = { drag: '끌기', jump: '점프', space: '우주' };
const RULE_LABEL = { boss: '보스', coins: '코인', survive: '생존', kill: '처치' };

const state = {
  view: 'list',
  sort: 'popular',
  maps: [],
  currentMap: null,
  testingFromEditor: false,
  editorDraft: null,
  lastSharedMap: null,
  lastShareUrl: '',
  roomStatus: {
    active: false, code: '', count: 1, maxPlayers: MAX_ROOM_PLAYERS,
    isHost: false, online: false, connecting: false, via: 'local', peers: []
  },
  knownPeerIds: new Set(),
  notifBarUrl: ''
};

let toastTimer = 0;
let bannerTimer = 0;
let notifBarTimer = 0;

function showToast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 2400);
}

function showNotifBar(item) {
  const bar = $('notif-bar');
  $('notif-bar-title').textContent = item.title || '종이게임';
  $('notif-bar-msg').textContent = item.body || '';
  state.notifBarUrl = item.url || '';
  bar.classList.remove('hidden');
  sfx.bell();
  clearTimeout(notifBarTimer);
  notifBarTimer = setTimeout(() => bar.classList.add('hidden'), 4200);
}

function showPlayBanner(msg) {
  const el = $('play-banner');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => el.classList.add('hidden'), 850);
}

function syncSoundUi() {
  const muted = sfx.isMuted();
  const icon = muted ? '#ic-mute' : '#ic-sound';
  const useList = $('btn-sound-list').querySelector('use');
  if (useList) useList.setAttribute('href', icon);
  const usePlay = $('btn-sound-play').querySelector('use');
  if (usePlay) usePlay.setAttribute('href', icon);
  $('btn-sound-play').setAttribute('aria-label', muted ? '소리 꺼짐 (눌러서 켜기)' : '소리 켜짐 (눌러서 끄기)');
}

function applyStagePaperBg(areaEl, themeId) {
  const theme = getTheme(themeId || 'white');
  areaEl.style.setProperty('--stage-bg', theme.bg2);
}

// 저장 안 한 그림을 기기에 보관
function keepDraft() {
  if (state.view !== 'editor' || !editor.map || !editor.undoStack.length || state.draftSaved) return;
  const m = editor.getMap();
  m.title = $('ed-title').value.trim() || '내 종이 게임';
  saveDraft(m);
}

function goList() {
  roomAutoSeq += 1;
  stopClearCelebration();
  if (window.location.search) window.history.replaceState(window.history.state, '', window.location.pathname);
  switchView('list');
  return refreshList();
}

// 화면의 뒤로 버튼도 폰의 뒤로가기와 같은 길로 (기록이 쌓이지 않도록)
function leaveToList() {
  if (window.history.state && window.history.state.pg === 'in') window.history.back();
  else goList();
}

window.addEventListener('popstate', () => {
  if (state.view === 'list') return;
  const stay = () => window.history.pushState({ pg: 'in' }, '');
  const modal = document.querySelector('.modal:not(.hidden)');
  if (modal && modal.id !== 'modal-clear') {
    modal.classList.add('hidden');
    stay();
    return;
  }
  if (modal) modal.classList.add('hidden');
  if (state.view === 'play' && state.testingFromEditor) {
    state.testingFromEditor = false;
    switchView('editor');
    stay();
    return;
  }
  goList();
});

function switchView(next) {
  keepDraft();
  if (next !== 'list' && !(window.history.state && window.history.state.pg === 'in')) {
    window.history.pushState({ pg: 'in' }, '');
  }
  state.view = next;
  ['list', 'play', 'editor'].forEach((v) => {
    $(`view-${v}`).classList.toggle('active', v === next);
  });
  if (next === 'play') {
    editor.stop();
    engine.start();
    sfx.setBgmMode('play');
  } else if (next === 'editor') {
    engine.stop();
    room.leave();
    editor.start();
    sfx.setBgmMode('lobby');
  } else {
    engine.stop();
    room.leave();
    editor.stop();
    sfx.setBgmMode('lobby');
  }
}

// ================= 멀티플레이 방 & 알림바 =================
const room = new RoomClient({
  onPeers: (peers) => {
    engine.setPeers(peers);
    for (const p of peers) {
      if (!state.knownPeerIds.has(p.pid)) {
        state.knownPeerIds.add(p.pid);
        notify.pushLocal({
          title: `방 ${room.code} 친구 입장!`,
          body: `${p.name || '친구'}님이 같이 놀러 들어왔어요`,
          tag: 'room-join'
        });
      }
    }
    if (peers.length === 0) state.knownPeerIds.clear();
  },
  onPeerEmote: (name, emoteId) => {
    sfx.emote();
    const em = EMOTE_LIST.find((e) => e.id === emoteId);
    notify.pushLocal({
      title: `${name || '친구'}의 이모티콘`,
      body: `"${em ? em.label : emoteId}" 이모티콘을 보냈어요!`,
      tag: 'room-emote'
    });
  },
  onRoomMap: (info) => {
    const resolved = resolveRoomMap(info, state.maps);
    if (!resolved) return;
    if (!state.currentMap || state.currentMap.id !== resolved.id) {
      openPlay(resolved, { fromEditor: false, keepRoom: true });
      room.syncBossMap(resolved);
      showToast(`방장의 맵 "${resolved.title}"(으)로 맞췄어요!`);
    }
  },
  onFull: ({ code, maxPlayers }) => {
    showToast(`방 ${code} 정원(${maxPlayers}명)이 가득 차서 입장할 수 없어요!`);
  },
  onPushed: (ev) => {
    engine.applyRemotePush(ev);
  },
  onPeerSkill: (ev) => {
    engine.spawnRemoteSkill(ev);
  },
  onBossState: (st) => {
    engine.applySyncedBossState(st);
  },
  onStatus: (st) => {
    state.roomStatus = st;
    if (typeof engine !== 'undefined' && engine && engine.setMultiRoom) {
      engine.setMultiRoom(Boolean(st.active), Boolean(st.isBossAuth));
    }
    syncRoomUi();
  }
});

const notify = new NotifyCenter({
  pid: room.pid,
  onBar: (item) => showNotifBar(item),
  onUnread: (n) => $('notify-dot').classList.toggle('hidden', n <= 0),
  onInstallReady: () => syncNotifyModalUi(),
  onOpenUrl: (url) => {
    if (url && url !== window.location.href) window.location.href = url;
  }
});

function syncNotifyModalUi() {
  const on = notify.isEnabled();
  const perm = notify.getPermission();
  $('notify-status-txt').textContent = on
    ? '폰 알림바: 켜짐 (활성)'
    : perm === 'denied'
      ? '폰 알림바: 브라우저에서 차단됨'
      : '폰 알림바: 꺼짐';
  $('btn-notify-toggle').textContent = on ? '알림 끄기' : '알림 켜기';

  const installBtn = $('btn-install-app');
  if (notify.isStandalone()) {
    installBtn.textContent = '이미 앱으로 설치되어 있어요';
    installBtn.disabled = true;
  } else {
    installBtn.disabled = false;
    installBtn.textContent = notify.canInstall() ? '홈 화면에 앱 바로 설치' : '홈 화면에 앱 설치 안내';
  }

  const listEl = $('notify-list');
  const items = notify.getItems();
  listEl.innerHTML = '';
  if (!items.length) {
    listEl.innerHTML = '<div class="notif-item"><b>알림 내역 없음</b><span>친구 초대나 이모티콘이 오면 여기에 쌓여요.</span></div>';
    return;
  }
  items.slice(0, 8).forEach((it) => {
    const row = document.createElement('div');
    row.className = 'notif-item';
    const b = document.createElement('b');
    b.textContent = it.title;
    const s = document.createElement('span');
    s.textContent = it.body;
    row.append(b, s);
    listEl.appendChild(row);
  });
}

function buildInviteUrl(code, map) {
  const baseUrl = buildShareUrl(map, { forceCompact: !room.persistent });
  const sep = baseUrl.includes('?') ? '&' : '?';
  return `${baseUrl}${sep}r=${encodeURIComponent(code)}`;
}

function syncRoomUi() {
  const st = state.roomStatus;
  const maxP = st.maxPlayers || MAX_ROOM_PLAYERS;
  const btn = $('btn-play-invite');
  if (st.active && st.code) {
    btn.innerHTML = `<span class="room-pill-lbl">방</span><b class="room-pill-num">${st.code}</b><span class="room-pill-cnt">${st.count}/${maxP}</span>`;
    btn.classList.add('in-room');
  } else {
    btn.textContent = '방 번호';
    btn.classList.remove('in-room');
  }

  if (!$('modal-invite').classList.contains('hidden')) {
    $('invite-room-code').textContent = st.code || '----';
    if (st.code && state.currentMap) {
      $('invite-url-input').value = buildInviteUrl(st.code, state.currentMap);
    }

    const limitLabel = $('invite-limit-label');
    if (limitLabel) {
      limitLabel.textContent = st.isHost
        ? `최대 인원 제한 (방장 설정 · 현재 ${st.count}/${maxP}명)`
        : `최대 인원 제한 (현재 ${st.count}/${maxP}명 · 방장만 변경)`;
    }
    const maxGroup = $('invite-max-players');
    if (maxGroup) {
      maxGroup.querySelectorAll('button').forEach((b) => {
        const val = Number(b.dataset.val);
        b.classList.toggle('active', val === maxP);
        b.disabled = !st.isHost || val < st.count;
      });
    }

    $('invite-mode-note').textContent = st.online
      ? '실시간 서버 연결됨! 친구 폰에서 숫자 4자리만 눌러 접속하면 다 같이 보여요.'
      : st.connecting
        ? '실시간 방 서버에 연결하는 중...'
        : '네트워크를 확인하는 중이에요. 연결되면 다른 폰에서도 숫자 4자리로 바로 입장돼요.';

    const listEl = $('invite-peer-list');
    listEl.innerHTML = '';
    const meChip = document.createElement('span');
    meChip.className = 'peer-chip';
    const fill = (chip, color, name) => {
      const dot = document.createElement('i');
      dot.className = 'peer-dot';
      dot.style.background = color;
      chip.append(dot, name);
    };
    fill(meChip, room.color, `${room.name} (${st.isHost ? '나·방장' : '나'})`);
    listEl.appendChild(meChip);
    for (const p of st.peers || []) {
      const ch = document.createElement('span');
      ch.className = 'peer-chip';
      fill(ch, p.color || '#ff7a45', p.name || '친구');
      listEl.appendChild(ch);
    }
  }
}

// ================= 클리어 화려한 색종이·폭죽 축하 연출 =================
const CLEAR_COLORS = ['#ffca28', '#ff4d8d', '#38bdf8', '#6fae2c', '#ff7a45', '#a855f7', '#fde047', '#fb7185', '#4ade80'];
let clearFxRaf = 0;
let clearFxRunning = false;

function stopClearCelebration() {
  clearFxRunning = false;
  if (clearFxRaf) {
    cancelAnimationFrame(clearFxRaf);
    clearFxRaf = 0;
  }
  const cvs = $('clear-fx-canvas');
  if (cvs) {
    const ctx = cvs.getContext('2d');
    if (ctx) ctx.clearRect(0, 0, cvs.width, cvs.height);
  }
}

function startClearCelebration() {
  stopClearCelebration();
  const cvs = $('clear-fx-canvas');
  const modal = $('modal-clear');
  if (!cvs || !modal) return;
  const ctx = cvs.getContext('2d');
  if (!ctx) return;

  const rect = modal.getBoundingClientRect();
  const W = Math.max(320, Math.round(rect.width || window.innerWidth));
  const H = Math.max(480, Math.round(rect.height || window.innerHeight));
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  cvs.width = Math.round(W * dpr);
  cvs.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const confetti = [];
  const sparks = [];
  const rings = [];

  const spawnConfettiBatch = (count, fromSides = false) => {
    for (let i = 0; i < count; i++) {
      const side = fromSides ? (i % 2 === 0 ? 0 : 1) : -1;
      confetti.push({
        x: fromSides ? (side === 0 ? -8 : W + 8) : Math.random() * W,
        y: fromSides ? H * (0.28 + Math.random() * 0.36) : -20 - Math.random() * H * 0.65,
        vx: fromSides ? (side === 0 ? 1 : -1) * (120 + Math.random() * 210) : (Math.random() - 0.5) * 95,
        vy: fromSides ? -(150 + Math.random() * 210) : 70 + Math.random() * 130,
        w: 7 + Math.random() * 7,
        h: 5 + Math.random() * 6,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 9,
        flip: Math.random() * Math.PI * 2,
        vflip: 5 + Math.random() * 7,
        sway: Math.random() * Math.PI * 2,
        color: CLEAR_COLORS[Math.floor(Math.random() * CLEAR_COLORS.length)],
        shape: Math.random() < 0.22 ? 'star' : Math.random() < 0.3 ? 'ribbon' : 'paper'
      });
    }
  };

  const spawnFirework = (fx, fy, playSfx = false) => {
    const baseColor = CLEAR_COLORS[Math.floor(Math.random() * CLEAR_COLORS.length)];
    const altColor = CLEAR_COLORS[Math.floor(Math.random() * CLEAR_COLORS.length)];
    rings.push({ x: fx, y: fy, r: 8, maxR: 78 + Math.random() * 34, life: 0.48, maxLife: 0.48, color: baseColor });
    const n = 36 + Math.floor(Math.random() * 14);
    for (let i = 0; i < n; i++) {
      const ang = (Math.PI * 2 * i) / n + (Math.random() - 0.5) * 0.14;
      const spd = 75 + Math.random() * 165;
      sparks.push({
        x: fx,
        y: fy,
        px: fx,
        py: fy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        r: 2.2 + Math.random() * 2.6,
        color: i % 3 === 0 ? '#fff9db' : (i % 2 === 0 ? baseColor : altColor),
        life: 0.72 + Math.random() * 0.48,
        maxLife: 1.2
      });
    }
    if (playSfx) sfx.fireworkPop();
  };

  // 시작과 동시에 양옆 색종이 대포 + 하늘 폭죽 3연발!
  spawnConfettiBatch(95, false);
  spawnConfettiBatch(55, true);
  spawnFirework(W * 0.26, H * 0.22, false);
  setTimeout(() => { if (clearFxRunning) spawnFirework(W * 0.74, H * 0.18, true); }, 240);
  setTimeout(() => { if (clearFxRunning) spawnFirework(W * 0.5, H * 0.28, true); }, 520);

  clearFxRunning = true;
  let last = performance.now();
  let fwTimer = 0.85;

  const drawStar = (x, y, r) => {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (Math.PI * i) / 5 - Math.PI / 2;
      const rr = i % 2 === 0 ? r : r * 0.45;
      if (i === 0) ctx.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
      else ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fill();
  };

  const loop = (now) => {
    if (!clearFxRunning) return;
    const dt = Math.min(0.05, Math.max(0.004, (now - last) / 1000));
    last = now;

    ctx.clearRect(0, 0, W, H);

    // 주기적으로 하늘 폭죽 발사 & 색종이 보충
    fwTimer -= dt;
    if (fwTimer <= 0) {
      spawnFirework(W * (0.16 + Math.random() * 0.68), H * (0.11 + Math.random() * 0.34), true);
      if (confetti.length < 135) spawnConfettiBatch(18, false);
      fwTimer = 0.68 + Math.random() * 0.42;
    }

    // 폭죽 충격파 링
    for (let i = rings.length - 1; i >= 0; i--) {
      const rg = rings[i];
      rg.life -= dt;
      if (rg.life <= 0) { rings.splice(i, 1); continue; }
      const p = 1 - rg.life / rg.maxLife;
      ctx.save();
      ctx.globalAlpha = (1 - p) * 0.72;
      ctx.strokeStyle = rg.color;
      ctx.lineWidth = 4 * (1 - p) + 1;
      ctx.beginPath();
      ctx.arc(rg.x, rg.y, rg.r + (rg.maxR - rg.r) * p, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 폭죽 불꽃 꼬리
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.life -= dt;
      if (s.life <= 0) { sparks.splice(i, 1); continue; }
      s.px = s.x;
      s.py = s.y;
      s.vx *= Math.pow(0.28, dt);
      s.vy = s.vy * Math.pow(0.32, dt) + 130 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      const a = Math.max(0, Math.min(1, s.life / 0.55));
      ctx.save();
      ctx.globalAlpha = a;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.r * 1.15;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(s.px, s.py);
      ctx.lineTo(s.x, s.y);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r * 0.55, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 팔랑팔랑 날리는 색종이들
    for (let i = confetti.length - 1; i >= 0; i--) {
      const c = confetti[i];
      c.sway += dt * 3.4;
      c.rot += c.vrot * dt;
      c.flip += c.vflip * dt;
      c.vx *= Math.pow(0.45, dt);
      c.vy = Math.min(165, c.vy + 145 * dt);
      c.x += (c.vx + Math.sin(c.sway) * 32) * dt;
      c.y += c.vy * dt;
      if (c.y > H + 26) {
        c.y = -18 - Math.random() * 40;
        c.x = Math.random() * W;
        c.vy = 60 + Math.random() * 90;
        c.vx = (Math.random() - 0.5) * 40;
      }
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.rot);
      ctx.scale(Math.max(0.18, Math.abs(Math.cos(c.flip))), 1);
      ctx.fillStyle = c.color;
      ctx.strokeStyle = 'rgba(43,26,20,0.45)';
      ctx.lineWidth = 1;
      if (c.shape === 'star') {
        drawStar(0, 0, c.w * 0.72);
      } else if (c.shape === 'ribbon') {
        ctx.fillRect(-c.w * 0.7, -c.h * 0.3, c.w * 1.4, c.h * 0.6);
      } else {
        ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
        ctx.strokeRect(-c.w / 2, -c.h / 2, c.w, c.h);
      }
      ctx.restore();
    }

    clearFxRaf = requestAnimationFrame(loop);
  };
  clearFxRaf = requestAnimationFrame(loop);
}

// ================= 플레이 엔진 =================
const engine = new GameEngine($('play-canvas'), {
  onHud: ({
    tries, elapsedMs, started, coinsGot, coinsTotal, hasShield, winRule, surviveLeft,
    kills = 0, killGoal = 15, gold = 0, heroLv = 1, buildTower = false, baseHp = null,
    bossHp = null, bossMaxHp = null
  }) => {
    const ps = engine.getPlayerState();
    room.updateMyState(ps.x, ps.y, ps.cleared);

    $('play-tries').textContent = String(tries);
    $('play-time').textContent = winRule === 'survive'
      ? `남은 ${surviveLeft.toFixed(1)}초`
      : `${(elapsedMs / 1000).toFixed(1)}초`;
    $('play-hint').classList.toggle('fade', started);

    const extra = $('play-extra');
    const bits = [];
    if (bossMaxHp !== null && bossMaxHp > 1) bits.push(`HP ${Math.ceil(Math.max(0, bossHp || 0))}/${bossMaxHp}`);
    if (winRule === 'kill') bits.push(`처치 ${kills}/${killGoal}`);
    else if (kills > 0) bits.push(`${kills}킬`);
    if (baseHp !== null) bits.push(`기지 ${baseHp}`);
    if (coinsTotal > 0) bits.push(`★ ${coinsGot}/${coinsTotal}`);
    if (hasShield) bits.push('방패');
    if (bits.length) {
      extra.textContent = bits.join(' · ');
      extra.classList.remove('hidden');
    } else {
      extra.classList.add('hidden');
    }

    if (buildTower) {
      $('ums-gold-pill').textContent = `★ ${gold}G`;
      const towerBtn = $('btn-ums-tower');
      towerBtn.disabled = gold < 10;
      const upgBtn = $('btn-ums-upgrade');
      if (heroLv >= 4) {
        upgBtn.textContent = '영웅 MAX Lv.4';
        upgBtn.disabled = true;
      } else {
        const cost = 12 + (heroLv - 1) * 6;
        upgBtn.textContent = `영웅 Lv.${heroLv}→${heroLv + 1} (${cost}G)`;
        upgBtn.disabled = gold < cost;
      }
    }
  },
  onPushPeer: (ev) => room.sendPush(ev),
  onSkill: (ev) => room.sendSkill(ev),
  onBossDamage: (ev) => room.reportBossDamage(ev),
  onRaidReset: () => {
    stopClearCelebration();
    $('modal-clear').classList.add('hidden');
  },
  onHit: (type) => {
    showPlayBanner(
      type === 'bomb' ? '펑! 폭탄이다!'
        : type === 'mover' ? '앗! 톱니에 걸렸다!'
          : type === 'pulse' ? '펑! 바운드 폭발!'
            : type === 'enemy' ? '적 러쉬에 당했다!'
              : type === 'bullet' ? '으악! 총알에 맞았다!'
                : type === 'turret' ? '쿵! 대포에 부딪혔다!'
                  : type === 'boss' ? '보스에게 부딪혔다!'
                    : '아야! 가시다!'
    );
  },
  onBanner: (msg) => showPlayBanner(msg),
  onClear: ({ elapsedMs, tries, killerName = '' }) => {
    engine.setMyEmote('win');
    room.sendEmote('win');
    if (state.testingFromEditor) {
      showPlayBanner('테스트 클리어!');
      setTimeout(() => showToast(`테스트 클리어! (${(elapsedMs / 1000).toFixed(1)}초)`), 220);
      return;
    }
    const winRule = (state.currentMap && state.currentMap.winRule) || 'boss';
    const isRaid = state.currentMap && state.currentMap.boss && (state.currentMap.boss.hp || 1) > 1;
    $('clear-ribbon-txt').textContent = winRule === 'survive'
      ? '방어·생존 성공!'
      : winRule === 'kill'
        ? '목표 처치 달성!'
        : winRule === 'coins'
          ? '모든 코인 수집!'
          : isRaid
            ? (killerName && room.code ? `${killerName} 결정타!` : '레이드 보스 토벌!')
            : '만세! 클리어!';
    $('clear-heading').textContent = isRaid ? '보스 격파!' : '만세! 성공!';
    $('clear-map-name').textContent = state.currentMap ? state.currentMap.title : '';
    $('clear-time').textContent = `${(elapsedMs / 1000).toFixed(1)}초`;
    $('clear-tries').textContent = `${tries}회`;
    $('modal-clear').classList.remove('hidden');
    startClearCelebration();
  }
});
engine.setMyProfile(room.name);
room.getMyState = () => engine.getPlayerState();

engine.isPaused = () => Boolean(document.querySelector('.modal:not(.hidden):not(#modal-clear)'));

// ================= 스튜디오 에디터 =================
const editor = new MapEditor($('ed-canvas'), {
  onTip: (txt) => { $('ed-tip').textContent = txt; },
  onSelectChange: (sel) => renderPropsBar(sel),
  onUndoChange: (canUndo) => {
    state.draftSaved = false;
    $('btn-ed-undo').disabled = !canUndo;
  }
});

function syncStudioMetaUi() {
  const m = editor.map;
  if (!m) return;
  const theme = getTheme(m.paper || 'white');
  $('paper-dot').style.background = theme.swatch;
  applyStagePaperBg($('ed-stage-area'), m.paper || 'white');
  $('rule-badge').textContent = `${MODE_LABEL[m.mode || 'drag']}·${RULE_LABEL[m.winRule || 'boss']}`;
}

function renderPropsBar(sel) {
  const bar = $('ed-props');
  if (!sel || sel.kind === 'start') {
    bar.classList.add('hidden');
    return;
  }
  bar.classList.remove('hidden');

  const hideAll = () => {
    $('prop-pattern-row').classList.add('hidden');
    $('prop-motion-row').classList.add('hidden');
    $('prop-wall-row').classList.add('hidden');
    $('prop-wall-dim-row').classList.add('hidden');
    $('prop-size-wrap').classList.add('hidden');
    $('prop-rotate').classList.add('hidden');
    $('prop-boss-hp').classList.add('hidden');
    $('prop-dup').classList.remove('hidden');
    $('prop-del').classList.remove('hidden');
  };
  hideAll();

  if (sel.kind === 'obs' || sel.kind === 'boss') {
    const o = sel.item;
    $('prop-pattern-row').classList.remove('hidden');
    const pat = o.pattern || 'none';
    $('prop-motion-row').classList.toggle('hidden', pat === 'none');
    $('prop-size-wrap').classList.remove('hidden');
    $('prop-size-val').textContent = String(Math.round(sel.kind === 'boss' ? (o.r || 28) : (o.size || 17)));

    if (sel.kind === 'obs' && (o.type === 'spike' || o.type === 'turret')) {
      $('prop-rotate').textContent = '방향 돌리기';
      $('prop-rotate').classList.remove('hidden');
    }
    if (sel.kind === 'boss') {
      const hp = o.hp || 1;
      $('prop-boss-hp').textContent = hp > 1 ? `레이드 HP ${hp}` : '보스 HP: 1(터치)';
      $('prop-boss-hp').classList.remove('hidden');
      $('prop-dup').classList.add('hidden');
      $('prop-del').classList.add('hidden');
    }

    $('prop-pattern').querySelectorAll('button').forEach((b) => {
      b.classList.toggle('active', b.dataset.val === pat);
    });
    const spd = Math.abs(Number(o.speed) || 1.8);
    const spdKey = spd < 1.4 ? '1.0' : spd < 2.4 ? '1.8' : spd < 3.6 ? '2.9' : '4.4';
    $('prop-speed').querySelectorAll('button').forEach((b) => {
      b.classList.toggle('active', b.dataset.val === spdKey);
    });
    $('prop-range-val').textContent = String(Math.round(o.range || 0));
  } else if (sel.kind === 'wall') {
    const w = sel.item;
    $('prop-wall-row').classList.remove('hidden');
    $('prop-wall-dim-row').classList.remove('hidden');
    $('prop-wall-kind').querySelectorAll('button').forEach((b) => {
      b.classList.toggle('active', b.dataset.val === (w.kind || 'solid'));
    });
    $('prop-wall-move').querySelectorAll('button').forEach((b) => {
      b.classList.toggle('active', b.dataset.val === (w.pattern || 'none'));
    });
    $('prop-w-val').textContent = String(Math.round(w.w));
    $('prop-h-val').textContent = String(Math.round(w.h));
  } else if (sel.kind === 'gimmick') {
    const g = sel.item;
    if (g.type === 'portal') {
      $('prop-rotate').textContent = `포탈 짝 (${['A', 'B', 'C'][(g.pair || 0) % 3]})`;
      $('prop-rotate').classList.remove('hidden');
    } else if (g.type === 'ally') {
      $('prop-rotate').textContent = `포탑 (${['일반', '연사', '산탄', '빙결'][(g.pair || 0) % 4]})`;
      $('prop-rotate').classList.remove('hidden');
    } else if (g.type === 'spawner') {
      $('prop-rotate').textContent = `적 유형 (${(g.dir || 0) % 2 === 1 ? '중갑병' : '빠른병'})`;
      $('prop-rotate').classList.remove('hidden');
    } else if (g.type === 'pulse') {
      $('prop-rotate').textContent = `타이밍 +${(g.phase || 0).toFixed(1)}초`;
      $('prop-rotate').classList.remove('hidden');
    } else if (g.type === 'boost' || g.type === 'door') {
      $('prop-rotate').textContent = '방향 돌리기';
      $('prop-rotate').classList.remove('hidden');
    }
  }
}

// ================= 맵 목록 =================
function getFilteredMaps() {
  const myIds = getMyMapIds();
  let list = [...state.maps];
  if (state.sort === 'mine') list = list.filter((m) => myIds.has(m.id));
  else if (state.sort === 'ums') list = list.filter((m) => m.ums || m.buildTower || m.winRule === 'kill');
  if (state.sort === 'recent') list.sort((a, b) => (b.createdAt - a.createdAt) || (b.plays - a.plays));
  else list.sort((a, b) => (b.plays - a.plays) || (b.createdAt - a.createdAt));
  return list;
}

async function refreshList() {
  state.maps = await fetchAllMaps();
  renderMapList();
}

function renderMapList() {
  const grid = $('map-grid');
  const list = getFilteredMaps();
  $('map-count-pill').textContent = `${list.length}개`;
  grid.innerHTML = '';

  if (list.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    empty.innerHTML = `
      <p>아직 만든 내 맵이 없어요!</p>
      <button type="button" class="btn yellow" id="btn-empty-create">첫 종이게임 만들기</button>
    `;
    grid.appendChild(empty);
    empty.querySelector('#btn-empty-create').addEventListener('click', () => openEditor(null));
    return;
  }

  list.forEach((map, idx) => {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'map-card' + (map.featured ? ' is-featured' : '');
    card.dataset.mapId = map.id;

    const thumbWrap = document.createElement('div');
    thumbWrap.className = 'card-thumb-wrap';
    const cv = document.createElement('canvas');
    renderThumbnail(cv, map);
    thumbWrap.appendChild(cv);

    if (state.sort === 'popular' && idx < 3) {
      const rank = document.createElement('span');
      rank.className = 'card-rank' + (idx === 0 ? ' rank-1' : '');
      rank.textContent = idx === 0 ? '★ 1위' : `${idx + 1}위`;
      thumbWrap.appendChild(rank);
    }

    const diff = document.createElement('span');
    diff.className = 'card-diff';
    diff.textContent = map.diff || MODE_LABEL[map.mode || 'drag'];
    thumbWrap.appendChild(diff);

    const title = document.createElement('div');
    title.className = 'card-title';
    title.textContent = map.title;

    const sub = document.createElement('div');
    sub.className = 'card-sub';
    const author = document.createElement('span');
    author.className = 'card-author';
    author.textContent = map.author || '기본 맵';
    const plays = document.createElement('span');
    plays.className = 'card-plays';
    plays.textContent = `${map.plays}회`;
    sub.append(author, plays);

    card.append(thumbWrap, title, sub);
    card.addEventListener('click', () => {
      sfx.tap();
      openPlay(map, { fromEditor: false });
    });
    grid.appendChild(card);
  });
}

let roomAutoSeq = 0;

// ================= 플레이 화면 =================
async function openPlay(map, { fromEditor = false, keepRoom = false, autoCreateRoom = true } = {}) {
  const mySeq = ++roomAutoSeq;
  stopClearCelebration();
  // 다른 맵으로 넘어가면 이전 맵의 방에서는 나옴 (방장 맵 동기화 시에는 방 유지)
  if (!keepRoom && room.code && (!room.map || room.map.id !== map.id)) room.leave();
  state.currentMap = map;
  state.testingFromEditor = fromEditor;

  $('modal-clear').classList.add('hidden');
  $('play-title').textContent = fromEditor ? `[테스트] ${map.title}` : map.title;
  $('play-author').textContent = fromEditor ? '편집 중' : (map.author || '기본 맵');
  $('play-hint').classList.remove('fade');

  const mode = map.mode || 'drag';
  const winRule = map.winRule || 'boss';
  const isRaid = map.boss && (map.boss.hp || 1) > 1;
  $('jump-pad').classList.toggle('hidden', mode !== 'jump');
  $('ums-bar').classList.toggle('hidden', !map.buildTower);

  if (map.id === 'ojingeo-01') {
    $('play-hint').textContent = '캐릭터를 터치해 손가락 위로 끌고, 톡톡(더블탭)하면 특기!';
  } else if (map.buildTower) {
    $('play-hint').textContent = '자동 사격으로 골드를 모아 아래 [랜덤 포탑]·[영웅 강화]를 눌러보세요!';
  } else if (winRule === 'kill') {
    $('play-hint').textContent = `자동 사격으로 피하며 적 ${map.killGoal || 15}마리를 처치하세요!`;
  } else if (isRaid) {
    $('play-hint').textContent = '보스 탄막을 피하며 자동 사격 · 톡톡(더블탭)으로 특기 타격!';
  } else if (mode === 'jump') {
    $('play-hint').textContent = '아래 ◀ ▶ 점프 버튼으로 발판을 밟아 올라가세요!';
  } else if (mode === 'space') {
    $('play-hint').textContent = '밀어내면 관성으로 미끄러져요! 톡톡(더블탭)하면 특기!';
  } else if (winRule === 'survive') {
    $('play-hint').textContent = `${map.surviveSec || 15}초 동안 피해서 버티세요!`;
  } else if (winRule === 'coins') {
    $('play-hint').textContent = '종이 위 모든 별 코인을 모으세요!';
  } else {
    $('play-hint').textContent = '캐릭터를 터치해 손가락 위로 끌고, 톡톡(더블탭)하면 특기!';
  }

  applyStagePaperBg($('play-stage-area'), map.paper || 'white');
  $('btn-play-return-edit').classList.toggle('hidden', !fromEditor);

  const isMine = !fromEditor && !map.seed && getMyMapIds().has(map.id);
  $('btn-play-edit').classList.toggle('hidden', !isMine);
  $('btn-play-share').classList.toggle('hidden', fromEditor);

  engine.load(map);
  switchView('play');

  // 게임 시작 시 방 위에 고유 4자리 방 번호를 항상 띄워 친구가 바로 보고 들어올 수 있게 자동 방 생성!
  if (!fromEditor && autoCreateRoom && !room.code) {
    $('btn-play-invite').textContent = '방 생성중...';
    room.createRoom(map, {
      maxPlayers: room.maxPlayers || MAX_ROOM_PLAYERS,
      initialBossHp: engine.isRaidBossMap() ? engine.bossHp : null
    }).then(() => {
      if (mySeq !== roomAutoSeq || state.view !== 'play') return;
      syncRoomUi();
    }).catch(() => {});
  }

  if (!fromEditor && map.id) {
    map.plays = (map.plays || 0) + 1;
    recordPlay(map.id).catch(() => {});
  }
}

// ================= 에디터 열기 =================
function openEditor(existingMap) {
  const kept = loadDraft(existingMap && existingMap.id);
  const draft = kept || (existingMap ? JSON.parse(JSON.stringify(existingMap)) : createBlankEditorMap());
  state.editorDraft = draft;
  $('ed-title').value = draft.title || '내 종이 게임';
  editor.load(draft);
  syncStudioMetaUi();
  selectDockCat('basic');
  selectTool('wall');
  switchView('editor');
  if (kept) showToast('그리던 맵을 이어서 열었어요!');
}

function selectDockCat(cat) {
  document.querySelectorAll('.dock-cat').forEach((b) => {
    b.classList.toggle('active', b.dataset.cat === cat);
  });
  document.querySelectorAll('[data-cat-panel]').forEach((p) => {
    p.classList.toggle('hidden', p.dataset.catPanel !== cat);
  });
}

function selectTool(tool, opts) {
  editor.setTool(tool, opts);
  document.querySelectorAll('.tool-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tool === tool);
  });
}

// ================= 종이색 / 규칙 / AI / 공유 모달 =================
function renderPaperSwatches() {
  const grid = $('paper-grid');
  const cur = (editor.map && editor.map.paper) || 'white';
  grid.innerHTML = '';
  Object.values(PAPER_THEMES).forEach((t) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'swatch-btn' + (t.id === cur ? ' active' : '');
    btn.dataset.paperId = t.id;
    btn.innerHTML = `<span class="swatch-preview" style="background:${t.swatch}"></span><span>${t.name}</span>`;
    btn.addEventListener('click', () => {
      editor.setPaper(t.id);
      syncStudioMetaUi();
      $('modal-paper').classList.add('hidden');
      showToast(`종이를 "${t.name}"(으)로 바꿨어요!`);
    });
    grid.appendChild(btn);
  });
}

function openRulesModal() {
  const m = editor.map;
  if (!m) return;
  const mode = m.mode || 'drag';
  const winRule = m.winRule || 'boss';
  const sec = String(m.surviveSec || 15);
  const kill = String(m.killGoal || 15);
  $('rule-mode').querySelectorAll('button').forEach((b) => b.classList.toggle('active', b.dataset.val === mode));
  $('rule-win').querySelectorAll('button').forEach((b) => b.classList.toggle('active', b.dataset.val === winRule));
  $('rule-survive-wrap').classList.toggle('hidden', winRule !== 'survive');
  $('rule-survive-sec').querySelectorAll('button').forEach((b) => b.classList.toggle('active', b.dataset.val === sec));
  $('rule-kill-wrap').classList.toggle('hidden', winRule !== 'kill');
  $('rule-kill-goal').querySelectorAll('button').forEach((b) => b.classList.toggle('active', b.dataset.val === kill));
  const shootBtn = $('btn-rule-shoot');
  shootBtn.classList.toggle('active', Boolean(m.canShoot));
  shootBtn.textContent = `영웅 자동사격: ${m.canShoot ? 'ON' : 'OFF'}`;
  const towerBtn = $('btn-rule-tower');
  towerBtn.classList.toggle('active', Boolean(m.buildTower));
  towerBtn.textContent = `랜덤타워·강화: ${m.buildTower ? 'ON' : 'OFF'}`;
  $('modal-rules').classList.remove('hidden');
}

function openShareModalForExisting(map) {
  const url = buildShareUrl(map);
  state.lastSharedMap = map;
  state.lastShareUrl = url;
  $('share-heading').textContent = '친구에게 공유하기';
  $('share-desc').textContent = '이 링크를 열면 친구가 바로 이 맵을 플레이해요.';
  $('share-author-wrap').classList.add('hidden');
  $('share-link-wrap').classList.remove('hidden');
  $('share-url-input').value = url;
  $('share-storage-note').textContent = '링크를 복사해서 카톡·문자로 보내보세요!';
  $('btn-share-play-now').classList.add('hidden');
  $('modal-share').classList.remove('hidden');
}

// 규칙에 꼭 필요한 요소가 빠져 절대 깰 수 없는 맵인지 확인
function unwinnableReason(m) {
  if (m.winRule === 'kill' && !(m.gimmicks || []).some((g) => g.type === 'spawner')) {
    return '적 소환기가 없어서 깰 수 없어요! 유즈맵 탭에서 놓아주세요';
  }
  return '';
}

function openPublishModalFromEditor() {
  const title = $('ed-title').value.trim() || '내 종이 게임';
  const draft = editor.getMap();
  draft.title = title;
  state.editorDraft = draft;
  const warn = unwinnableReason(draft);
  if (warn) {
    showToast(warn);
    return;
  }

  $('share-heading').textContent = '내 맵 저장하고 공유하기';
  $('share-desc').textContent = '저장하면 목록에 올라가고 공유 링크가 바로 생겨요.';
  $('share-author-input').value = getSavedAuthor();
  $('share-author-wrap').classList.remove('hidden');
  $('share-link-wrap').classList.add('hidden');
  $('modal-share').classList.remove('hidden');
}

async function copyShareLink() {
  const url = $('share-url-input').value;
  if (!url) return;
  try {
    if (navigator.share && /Mobi|Android|iPhone/i.test(navigator.userAgent)) {
      await navigator.share({
        title: `종이게임 — ${state.lastSharedMap?.title || '내 종이 게임'}`,
        text: '내가 만든 종이게임 깰 수 있어?',
        url
      });
      return;
    }
  } catch {}
  try {
    await navigator.clipboard.writeText(url);
    showToast('공유 링크를 복사했어요!');
  } catch {
    $('share-url-input').select();
    document.execCommand('copy');
    showToast('공유 링크를 복사했어요!');
  }
}

// ================= 이벤트 바인딩 =================
function bindPadBtn(id, key) {
  const btn = $(id);
  const down = (e) => {
    e.preventDefault();
    btn.classList.add('pressed');
    engine.setPadInput(key, true);
  };
  const up = (e) => {
    e.preventDefault();
    btn.classList.remove('pressed');
    engine.setPadInput(key, false);
  };
  btn.addEventListener('pointerdown', down, { passive: false });
  btn.addEventListener('pointerup', up);
  btn.addEventListener('pointercancel', up);
  btn.addEventListener('pointerleave', up);
}

function bindEvents() {
  const toggleSfx = () => { sfx.toggleMute(); syncSoundUi(); };
  $('btn-sound-list').addEventListener('click', toggleSfx);
  $('btn-sound-play').addEventListener('click', toggleSfx);

  $('btn-ums-tower').addEventListener('click', () => {
    engine.summonRandomTower();
  });
  $('btn-ums-upgrade').addEventListener('click', () => {
    engine.upgradeHero();
  });

  bindPadBtn('pad-left', 'left');
  bindPadBtn('pad-right', 'right');
  bindPadBtn('pad-jump', 'jump');

  document.querySelectorAll('.tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      sfx.tap();
      state.sort = tab.dataset.sort;
      document.querySelectorAll('.tab').forEach((t) => {
        const active = t === tab;
        t.classList.toggle('active', active);
        t.setAttribute('aria-selected', String(active));
      });
      renderMapList();
    });
  });

  $('btn-new-map').addEventListener('click', () => { sfx.tap(); openEditor(null); });

  $('btn-play-back').addEventListener('click', async () => {
    sfx.tap();
    if (state.testingFromEditor) {
      state.testingFromEditor = false;
      switchView('editor');
      return;
    }
    leaveToList();
  });
  $('btn-play-return-edit').addEventListener('click', () => {
    sfx.tap();
    state.testingFromEditor = false;
    switchView('editor');
  });
  const handleRetry = (fromClearModal = false) => {
    if (fromClearModal) {
      stopClearCelebration();
      $('modal-clear').classList.add('hidden');
    }
    if (room.code && engine.isRaidBossMap()) {
      if (engine.bossDead || engine.cleared || fromClearModal) {
        room.resetRaidBoss();
        return;
      }
      engine.restartKeepBoss();
      return;
    }
    engine.restartAll();
  };
  $('btn-play-retry').addEventListener('click', () => handleRetry(false));
  $('btn-play-share').addEventListener('click', () => { if (state.currentMap) { sfx.tap(); openShareModalForExisting(state.currentMap); } });
  $('btn-play-edit').addEventListener('click', () => { if (state.currentMap) { sfx.tap(); openEditor(state.currentMap); } });

  $('btn-clear-retry').addEventListener('click', () => { sfx.tap(); handleRetry(true); });
  $('btn-clear-list').addEventListener('click', async () => {
    sfx.tap();
    stopClearCelebration();
    $('modal-clear').classList.add('hidden');
    leaveToList();
  });

  // 에디터 상단 & 스튜디오 바
  $('btn-ed-back').addEventListener('click', async () => { sfx.tap(); leaveToList(); });
  $('btn-ed-test').addEventListener('click', () => {
    sfx.tap();
    const draft = editor.getMap();
    draft.title = $('ed-title').value.trim() || '내 종이 게임';
    state.editorDraft = draft;
    const warn = unwinnableReason(draft);
    openPlay(draft, { fromEditor: true });
    if (warn) showToast(warn);
  });
  $('btn-ed-save').addEventListener('click', () => { sfx.tap(); openPublishModalFromEditor(); });

  $('btn-ed-undo').addEventListener('click', () => { editor.undo(); syncStudioMetaUi(); });
  $('btn-ed-paper').addEventListener('click', () => { sfx.tap(); renderPaperSwatches(); $('modal-paper').classList.remove('hidden'); });
  $('btn-paper-close').addEventListener('click', () => $('modal-paper').classList.add('hidden'));

  $('btn-ed-rules').addEventListener('click', () => { sfx.tap(); openRulesModal(); });
  $('btn-rules-close').addEventListener('click', () => $('modal-rules').classList.add('hidden'));
  $('btn-ed-4floor').addEventListener('click', () => { editor.applyFourFloorPreset(); $('modal-rules').classList.add('hidden'); });
  $('btn-ed-clear').addEventListener('click', () => { editor.clearAllElements(); $('modal-rules').classList.add('hidden'); });

  $('rule-mode').querySelectorAll('button').forEach((b) => {
    b.addEventListener('click', () => {
      editor.setRules({ mode: b.dataset.val });
      $('rule-mode').querySelectorAll('button').forEach((x) => x.classList.toggle('active', x === b));
      syncStudioMetaUi();
    });
  });
  $('rule-win').querySelectorAll('button').forEach((b) => {
    b.addEventListener('click', () => {
      const val = b.dataset.val;
      const patch = { winRule: val };
      if (val === 'kill') patch.canShoot = true;
      editor.setRules(patch);
      $('rule-win').querySelectorAll('button').forEach((x) => x.classList.toggle('active', x === b));
      $('rule-survive-wrap').classList.toggle('hidden', val !== 'survive');
      $('rule-kill-wrap').classList.toggle('hidden', val !== 'kill');
      if (val === 'kill') {
        $('btn-rule-shoot').classList.add('active');
        $('btn-rule-shoot').textContent = '영웅 자동사격: ON';
      }
      syncStudioMetaUi();
    });
  });
  $('rule-survive-sec').querySelectorAll('button').forEach((b) => {
    b.addEventListener('click', () => {
      editor.setRules({ surviveSec: Number(b.dataset.val) });
      $('rule-survive-sec').querySelectorAll('button').forEach((x) => x.classList.toggle('active', x === b));
    });
  });
  $('rule-kill-goal').querySelectorAll('button').forEach((b) => {
    b.addEventListener('click', () => {
      editor.setRules({ killGoal: Number(b.dataset.val) });
      $('rule-kill-goal').querySelectorAll('button').forEach((x) => x.classList.toggle('active', x === b));
    });
  });
  $('btn-rule-shoot').addEventListener('click', () => {
    const next = !(editor.map && editor.map.canShoot);
    editor.setRules({ canShoot: next });
    $('btn-rule-shoot').classList.toggle('active', next);
    $('btn-rule-shoot').textContent = `영웅 자동사격: ${next ? 'ON' : 'OFF'}`;
  });
  $('btn-rule-tower').addEventListener('click', () => {
    const next = !(editor.map && editor.map.buildTower);
    const patch = { buildTower: next };
    if (next) patch.canShoot = true;
    editor.setRules(patch);
    $('btn-rule-tower').classList.toggle('active', next);
    $('btn-rule-tower').textContent = `랜덤타워·강화: ${next ? 'ON' : 'OFF'}`;
    if (next) {
      $('btn-rule-shoot').classList.add('active');
      $('btn-rule-shoot').textContent = '영웅 자동사격: ON';
    }
  });

  // AI 자동 배치 모달
  $('btn-ed-ai').addEventListener('click', () => { sfx.tap(); $('modal-ai').classList.remove('hidden'); });
  $('btn-ai-close').addEventListener('click', () => $('modal-ai').classList.add('hidden'));
  document.querySelectorAll('.ai-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      sfx.tap();
      $('ai-prompt-input').value = chip.dataset.prompt || '';
    });
  });
  $('btn-ai-generate').addEventListener('click', () => {
    const prompt = $('ai-prompt-input').value.trim();
    const curPaper = (editor.map && editor.map.paper) || 'white';
    const next = generateAiMap(prompt, curPaper);
    editor.replaceMapWithUndo(next);
    $('ed-title').value = next.title;
    syncStudioMetaUi();
    sfx.aiMagic();
    $('modal-ai').classList.add('hidden');
    showToast(`AI가 "${next.title}" 맵을 설계했어요!`);
  });
  $('btn-ai-populate').addEventListener('click', () => {
    const prompt = $('ai-prompt-input').value.trim();
    const { map, added } = aiAutoPopulate(editor.getMap(), prompt);
    editor.replaceMapWithUndo(map);
    syncStudioMetaUi();
    sfx.aiMagic();
    $('modal-ai').classList.add('hidden');
    showToast(added > 0 ? `AI가 빈 곳에 요소 ${added}개를 자동 배치했어요!` : '빈 공간이 부족해요!');
  });

  // 도구 카테고리 & 도구 선택 + 독에서 종이로 바로 드래그 배치
  document.querySelectorAll('.dock-cat').forEach((btn) => {
    btn.addEventListener('click', () => { sfx.tap(); selectDockCat(btn.dataset.cat); });
  });

  const dragGhost = $('ed-drag-ghost');
  let suppressToolClickUntil = 0;

  document.querySelectorAll('.tool-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (performance.now() < suppressToolClickUntil) return;
      sfx.tap();
      selectTool(btn.dataset.tool);
    });

    btn.addEventListener('pointerdown', (e) => {
      const tool = btn.dataset.tool;
      if (!tool || tool === 'erase') return;
      if (e.button && e.button !== 0) return;

      const startX = e.clientX;
      const startY = e.clientY;
      const pointerId = e.pointerId;
      const liftY = e.pointerType === 'touch' ? 38 : 0;
      let active = false;

      const onMove = (me) => {
        if (me.pointerId !== pointerId) return;
        const dx = me.clientX - startX;
        const dy = me.clientY - startY;

        if (!active) {
          // 가로로 스와이프하면 독 가로 스크롤을 방해하지 않음
          if (Math.abs(dx) > 14 && Math.abs(dx) > Math.abs(dy) * 1.2) {
            cleanup();
            return;
          }
          if (dy < -12 && Math.abs(dy) >= Math.abs(dx) * 0.75) {
            active = true;
            if (dragGhost) {
              dragGhost.innerHTML = btn.innerHTML;
              dragGhost.classList.remove('hidden');
            }
          } else {
            return;
          }
        }

        me.preventDefault();
        const dropY = me.clientY - liftY;
        if (dragGhost) {
          dragGhost.style.left = `${me.clientX}px`;
          dragGhost.style.top = `${dropY - 8}px`;
        }
        const over = editor.setDropPreview(tool, me.clientX, dropY);
        if (dragGhost) dragGhost.style.opacity = over ? '0.86' : '1';
      };

      const finish = (ue) => {
        if (ue.pointerId !== pointerId) return;
        cleanup();
        if (dragGhost) {
          dragGhost.classList.add('hidden');
          dragGhost.style.opacity = '1';
        }
        if (active) {
          suppressToolClickUntil = performance.now() + 280;
          const dropY = ue.clientY - liftY;
          if (ue.type === 'pointerup' && editor.placeToolAtClient(tool, ue.clientX, dropY)) {
            selectTool(tool, { keepSelection: true });
          } else {
            editor.clearDropPreview();
          }
        }
      };

      const cleanup = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', finish);
        window.removeEventListener('pointercancel', finish);
      };

      window.addEventListener('pointermove', onMove, { passive: false });
      window.addEventListener('pointerup', finish);
      window.addEventListener('pointercancel', finish);
    });
  });

  // 속성 바
  $('prop-pattern').querySelectorAll('button').forEach((btn) => {
    btn.addEventListener('click', () => { sfx.tap(); editor.updateSelected({ pattern: btn.dataset.val }); });
  });
  $('prop-speed').querySelectorAll('button').forEach((btn) => {
    btn.addEventListener('click', () => {
      sfx.tap();
      const sel = editor.getSelectedItem();
      const sign = sel && Number(sel.item.speed) < 0 ? -1 : 1;
      editor.updateSelected({ speed: Number(btn.dataset.val) * sign });
    });
  });
  $('prop-wall-kind').querySelectorAll('button').forEach((btn) => {
    btn.addEventListener('click', () => { sfx.tap(); editor.updateSelected({ kind: btn.dataset.val }); });
  });
  $('prop-wall-move').querySelectorAll('button').forEach((btn) => {
    btn.addEventListener('click', () => { sfx.tap(); editor.updateSelected({ pattern: btn.dataset.val }); });
  });
  $('prop-size-dec').addEventListener('click', () => editor.adjustSelectedSize(-3));
  $('prop-size-inc').addEventListener('click', () => editor.adjustSelectedSize(3));
  $('prop-reverse').addEventListener('click', () => editor.reverseSelectedMotion());
  $('prop-range-dec').addEventListener('click', () => {
    const sel = editor.getSelectedItem();
    if (!sel) return;
    sfx.tap();
    editor.updateSelected({ range: Math.max(12, (sel.item.range || 40) - 16) });
  });
  $('prop-range-inc').addEventListener('click', () => {
    const sel = editor.getSelectedItem();
    if (!sel) return;
    sfx.tap();
    editor.updateSelected({ range: Math.min(220, (sel.item.range || 40) + 16) });
  });
  $('prop-w-dec').addEventListener('click', () => editor.adjustSelectedWallDim('w', -20));
  $('prop-w-inc').addEventListener('click', () => editor.adjustSelectedWallDim('w', 20));
  $('prop-h-dec').addEventListener('click', () => editor.adjustSelectedWallDim('h', -20));
  $('prop-h-inc').addEventListener('click', () => editor.adjustSelectedWallDim('h', 20));
  $('prop-wall-flip').addEventListener('click', () => editor.flipSelectedWall());
  $('prop-boss-hp').addEventListener('click', () => editor.cycleBossHp());
  $('prop-rotate').addEventListener('click', () => editor.rotateSelectedDir());
  $('prop-dup').addEventListener('click', () => editor.duplicateSelected());
  $('prop-del').addEventListener('click', () => editor.deleteSelected());
  $('prop-done').addEventListener('click', () => editor.clearSelection());

  // 공유 모달
  $('btn-confirm-publish').addEventListener('click', async () => {
    const btn = $('btn-confirm-publish');
    btn.disabled = true;
    btn.textContent = '저장하는 중...';
    try {
      const author = $('share-author-input').value.trim() || '익명 연필';
      setSavedAuthor(author);
      const draft = state.editorDraft || editor.getMap();
      draft.title = $('ed-title').value.trim() || '내 종이 게임';
      draft.author = author;

      const { map, shareUrl, persistent } = await publishMap(draft);
      state.lastSharedMap = map;
      state.lastShareUrl = shareUrl;
      state.editorDraft = map;
      clearDraft(draft.id);
      clearDraft(map.id);
      editor.load(map, { resetUndo: false });
      state.draftSaved = true;
      syncStudioMetaUi();

      $('share-author-wrap').classList.add('hidden');
      $('share-link-wrap').classList.remove('hidden');
      $('share-url-input').value = shareUrl;
      $('btn-share-play-now').classList.remove('hidden');
      $('share-storage-note').textContent = persistent
        ? '공용 서버에 저장됐어요! 인기순 목록에도 바로 올라갑니다.'
        : '종이색·물리·기믹까지 링크에 모두 담겨 친구가 바로 플레이할 수 있어요.';
      sfx.clear();
      await refreshList();
    } catch {
      showToast('저장 중 오류가 났어요. 다시 눌러주세요.');
    } finally {
      btn.disabled = false;
      btn.textContent = '저장하고 공유 링크 만들기';
    }
  });
  $('btn-copy-link').addEventListener('click', copyShareLink);
  $('btn-share-play-now').addEventListener('click', () => {
    $('modal-share').classList.add('hidden');
    if (state.lastSharedMap) openPlay(state.lastSharedMap, { fromEditor: false });
  });
  $('btn-share-close').addEventListener('click', () => $('modal-share').classList.add('hidden'));

  // 원터치 이모티콘 전송 (텍스트 채팅 없음)
  document.querySelectorAll('.emote-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.emote;
      if (!id) return;
      sfx.emote();
      engine.setMyEmote(id);
      room.sendEmote(id);
    });
  });

  // 알림 · 알림바 · 앱 설치 모달
  $('btn-notify').addEventListener('click', () => {
    sfx.tap();
    notify.markAllRead();
    syncNotifyModalUi();
    $('modal-notify').classList.remove('hidden');
  });
  $('btn-notify-close').addEventListener('click', () => $('modal-notify').classList.add('hidden'));

  $('btn-notify-toggle').addEventListener('click', async () => {
    const res = await notify.togglePermission();
    syncNotifyModalUi();
    if (!res.ok) {
      showToast(res.reason || '알림 권한을 확인해 주세요');
      return;
    }
    if (res.enabled) {
      await notify.pushLocal({
        title: '종이게임 알림 켜짐!',
        body: '이제 친구 초대와 이모티콘 소식을 알림바로 받아요.',
        tag: 'notify-on',
        forceOs: true
      });
    } else {
      showToast('폰 알림바 알림을 껐어요');
    }
  });

  $('btn-notify-test').addEventListener('click', async () => {
    if (!notify.isEnabled()) {
      const res = await notify.togglePermission();
      syncNotifyModalUi();
      if (!res.ok) {
        showToast(res.reason || '먼저 알림 권한을 허용해 주세요!');
        return;
      }
    }
    await notify.pushLocal({
      title: '종이게임 알림바 테스트',
      body: '오징어땅콩·소리재처럼 알림바가 잘 작동해요!',
      tag: 'notify-test',
      forceOs: true
    });
    syncNotifyModalUi();
  });

  $('btn-install-app').addEventListener('click', async () => {
    sfx.tap();
    if (notify.canInstall()) {
      const res = await notify.promptInstall();
      syncNotifyModalUi();
      if (res && res.outcome === 'accepted') showToast('홈 화면에 종이게임을 설치하고 있어요!');
    } else {
      showToast('브라우저 우측 상단 ⋮ 메뉴 → "앱 설치"를 눌러주세요!');
    }
  });

  $('notif-bar').addEventListener('click', () => {
    $('notif-bar').classList.add('hidden');
    if (state.notifBarUrl && state.notifBarUrl !== window.location.href) {
      window.location.href = state.notifBarUrl;
    }
  });

  // 친구 초대 / 같이하기 방 모달 (5세도 쉬운 숫자패드 기본, 설정은 1탭 펼치기)
  const openInviteModal = async () => {
    if (!state.currentMap) return;
    sfx.tap();
    $('invite-nick-input').value = room.name;
    $('invite-join-input').value = '';
    $('invite-more-panel').classList.add('hidden');
    $('btn-invite-more').setAttribute('aria-expanded', 'false');
    $('modal-invite').classList.remove('hidden');
    if (!room.code) {
      $('invite-room-code').textContent = '생성중';
      await room.createRoom(state.currentMap, {
        maxPlayers: room.maxPlayers || MAX_ROOM_PLAYERS,
        initialBossHp: engine.isRaidBossMap() ? engine.bossHp : null
      });
    }
    syncRoomUi();
  };
  $('btn-play-invite').addEventListener('click', openInviteModal);

  $('btn-invite-more').addEventListener('click', () => {
    sfx.tap();
    const panel = $('invite-more-panel');
    const open = panel.classList.toggle('hidden') === false;
    $('btn-invite-more').setAttribute('aria-expanded', String(open));
  });

  // 큼직한 1~9·0·⌫ 숫자 키패드 공통 연결 (친구초대 모달 & 방입장 모달 모두 지원)
  document.querySelectorAll('.numpad-grid[data-numpad-for]').forEach((grid) => {
    const input = $(grid.dataset.numpadFor);
    if (!input) return;
    grid.querySelectorAll('.numpad-key[data-digit], .numpad-key[data-act]').forEach((keyBtn) => {
      keyBtn.addEventListener('click', () => {
        sfx.tap();
        const cur = String(input.value || '').replace(/[^0-9]/g, '').slice(0, 4);
        if (keyBtn.dataset.act === 'bs') {
          input.value = cur.slice(0, -1);
          return;
        }
        const digit = keyBtn.dataset.digit;
        if (digit !== undefined && cur.length < 4) {
          input.value = cur + digit;
        }
      });
    });
  });
  $('btn-invite-clear-num').addEventListener('click', () => { sfx.tap(); $('invite-join-input').value = ''; });
  $('btn-join-clear-num').addEventListener('click', () => { sfx.tap(); $('join-code-input').value = ''; });

  $('invite-nick-input').addEventListener('change', (e) => {
    room.setProfile(e.target.value);
    engine.setMyProfile(room.name);
    syncRoomUi();
    showToast(`닉네임을 "${room.name}"(으)로 바꿨어요!`);
  });

  // 방장 최대 인원 제한 설정 (2~7명)
  $('invite-max-players').querySelectorAll('button').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!room.isHost) {
        showToast('방 만든 사람(방장)만 인원 제한을 바꿀 수 있어요!');
        return;
      }
      const val = Number(btn.dataset.val);
      const curCount = (state.roomStatus && state.roomStatus.count) || 1;
      if (val < curCount) {
        showToast(`현재 ${curCount}명이 있어서 그보다 작게 줄일 수 없어요!`);
        return;
      }
      sfx.tap();
      const applied = room.setMaxPlayers(val);
      syncRoomUi();
      showToast(`방 최대 인원을 ${applied}명으로 설정했어요!`);
    });
  });

  $('btn-copy-code').addEventListener('click', async () => {
    const code = room.code;
    if (!code) return;
    sfx.tap();
    try {
      await navigator.clipboard.writeText(code);
      showToast(`방 번호 ${code} 복사 완료! 친구에게 숫자만 알려주세요`);
    } catch {
      showToast(`방 번호는 ${code} 이에요!`);
    }
  });

  const joinByRoomCode = async (rawCode, triggerBtn, closeModalIds = ['modal-join', 'modal-invite']) => {
    const code = String(rawCode || '').trim().toUpperCase().replace(/[^0-9A-Z]/g, '');
    if (code.length < 4) {
      showToast('4자리 방 번호를 입력해 주세요!');
      return;
    }
    const prevText = triggerBtn ? triggerBtn.textContent : '';
    if (triggerBtn) {
      triggerBtn.disabled = true;
      triggerBtn.textContent = '연결 중...';
    }
    try {
      const info = await room.fetchRoomInfo(code, { waitMs: 2200 });
      if (info && info.full) {
        showToast(`방 ${code} 정원이 가득 찼어요! (${info.count}/${info.maxPlayers}명)`);
        return;
      }
      const resolved = resolveRoomMap(info, state.maps);
      const hasHostMap = Boolean(resolved);
      const targetMap = resolved || state.currentMap || state.maps[0];
      if (!targetMap) {
        showToast('맵을 불러오지 못했어요. 다시 시도해 주세요!');
        return;
      }
      const maxPlayers = (info && info.maxPlayers) || MAX_ROOM_PLAYERS;
      closeModalIds.forEach((id) => $(id).classList.add('hidden'));
      await openPlay(targetMap, { fromEditor: false, keepRoom: false, autoCreateRoom: false });
      await room.joinRoom(code, targetMap, { hasHostMap, maxPlayers });
      showToast(
        hasHostMap
          ? `방 ${code} 입장 완료! 친구들과 같은 종이에서 바로 만나요`
          : `방 ${code}에 입장했어요! 친구도 ${code}을 치면 다 같이 모여요`
      );
    } finally {
      if (triggerBtn) {
        triggerBtn.disabled = false;
        triggerBtn.textContent = prevText;
      }
    }
  };

  $('btn-invite-join-go').addEventListener('click', () => {
    sfx.tap();
    joinByRoomCode($('invite-join-input').value, $('btn-invite-join-go'));
  });
  $('invite-join-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      joinByRoomCode($('invite-join-input').value, $('btn-invite-join-go'));
    }
  });

  const copyInviteLink = async (useNative = false) => {
    const url = $('invite-url-input').value;
    if (!url) return;
    if (useNative && navigator.share) {
      try {
        await navigator.share({
          title: `종이게임 같이하자! (방 ${room.code})`,
          text: `"${state.currentMap?.title || '종이게임'}" 같이 플레이해요! 방 번호: ${room.code}`,
          url
        });
        return;
      } catch {}
    }
    try {
      await navigator.clipboard.writeText(url);
      showToast('초대 링크를 복사했어요! 친구에게 보내보세요');
    } catch {
      $('invite-url-input').select();
      document.execCommand('copy');
      showToast('초대 링크를 복사했어요!');
    }
  };
  $('btn-copy-invite').addEventListener('click', () => copyInviteLink(false));
  $('btn-invite-share-native').addEventListener('click', () => copyInviteLink(true));
  $('btn-invite-leave').addEventListener('click', () => {
    room.leave();
    $('modal-invite').classList.add('hidden');
    showToast('같이하기 방에서 나왔어요');
  });
  $('btn-invite-close').addEventListener('click', () => $('modal-invite').classList.add('hidden'));

  // 방 코드로 바로 입장
  $('btn-join-room').addEventListener('click', () => {
    sfx.tap();
    $('join-code-input').value = '';
    $('modal-join').classList.remove('hidden');
  });
  $('btn-join-close').addEventListener('click', () => $('modal-join').classList.add('hidden'));
  $('btn-join-confirm').addEventListener('click', () => {
    sfx.tap();
    joinByRoomCode($('join-code-input').value, $('btn-join-confirm'));
  });
  $('join-code-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      joinByRoomCode($('join-code-input').value, $('btn-join-confirm'));
    }
  });

  // 모달 바깥 클릭 닫기
  ['modal-share', 'modal-paper', 'modal-rules', 'modal-ai', 'modal-invite', 'modal-join', 'modal-notify'].forEach((id) => {
    $(id).addEventListener('click', (e) => {
      if (e.target === $(id)) $(id).classList.add('hidden');
    });
  });
}

async function boot() {
  // 버전은 이 파일을 불러온 주소(?v=)에서 읽어 항상 실제 실행 중인 버전을 표시
  const version = new URL(import.meta.url).searchParams.get('v') || '';
  document.querySelectorAll('.app-version').forEach((el) => { el.textContent = version ? `v${version}` : ''; });
  document.addEventListener('visibilitychange', () => { if (document.hidden) keepDraft(); });
  window.addEventListener('pagehide', keepDraft);
  syncSoundUi();
  bindEvents();
  const params = new URLSearchParams(window.location.search);
  const roomCode = (params.get('r') || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');

  let sharedMap = await loadMapFromUrl();
  await refreshList();

  let hasHostMap = Boolean(sharedMap);
  let roomMaxPlayers = MAX_ROOM_PLAYERS;
  let roomFull = false;
  let roomCount = 0;

  if (roomCode) {
    const info = await room.fetchRoomInfo(roomCode, { waitMs: 2200 });
    if (info && info.full) {
      roomFull = true;
      roomMaxPlayers = info.maxPlayers || MAX_ROOM_PLAYERS;
      roomCount = info.count || roomMaxPlayers;
    } else if (info) {
      roomMaxPlayers = info.maxPlayers || MAX_ROOM_PLAYERS;
      if (!sharedMap) {
        const resolved = resolveRoomMap(info, state.maps);
        if (resolved) {
          sharedMap = resolved;
          hasHostMap = true;
        }
      }
    }
    if (!sharedMap && !roomFull && state.maps[0]) {
      sharedMap = state.maps[0];
    }
  }

  if (sharedMap) {
    await openPlay(sharedMap, { fromEditor: false, autoCreateRoom: !(roomCode && !roomFull) });
    if (roomCode) {
      if (roomFull) {
        showToast(`방 ${roomCode} 정원이 가득 찼어요! (${roomCount}/${roomMaxPlayers}명) 혼자 플레이할 수 있어요`);
      } else {
        await room.joinRoom(roomCode, sharedMap, { hasHostMap, maxPlayers: roomMaxPlayers });
        showToast(`방 ${roomCode}에 입장했어요! 친구들과 같이 플레이해요`);
      }
    } else {
      showToast(`"${sharedMap.title}" 공유 맵을 불러왔어요!`);
    }
  } else {
    switchView('list');
    if (roomFull) {
      showToast(`방 ${roomCode} 정원이 가득 찼어요! (${roomCount}/${roomMaxPlayers}명)`);
    }
  }
}

boot();
