// 종이게임 메인 앱 컨트롤러 (맵 목록 / 플레이 / 에디터 / 공유 링크)

import { createBlankEditorMap } from './maps-seed.js?v=1.2';
import { renderThumbnail } from './sketch.js?v=1.2';
import { GameEngine } from './engine.js?v=1.2';
import { MapEditor } from './editor.js?v=1.2';
import { sfx } from './sfx.js';
import {
  fetchAllMaps, loadMapFromUrl, publishMap, recordPlay,
  buildShareUrl, getMyMapIds, getSavedAuthor, setSavedAuthor
} from './store.js?v=1.2';

const $ = (id) => document.getElementById(id);

const state = {
  view: 'list',
  sort: 'popular',
  maps: [],
  currentMap: null,
  testingFromEditor: false,
  editorDraft: null,
  lastSharedMap: null,
  lastShareUrl: ''
};

let toastTimer = 0;
let bannerTimer = 0;

function showToast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 2200);
}

function showPlayBanner(msg) {
  const el = $('play-banner');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => el.classList.add('hidden'), 750);
}

function syncSoundUi() {
  const muted = sfx.isMuted();
  const useEl = $('btn-sound-list').querySelector('use');
  if (useEl) useEl.setAttribute('href', muted ? '#ic-mute' : '#ic-sound');
  $('btn-sound-play').textContent = muted ? '소리 OFF' : '소리 ON';
}

function switchView(next) {
  state.view = next;
  ['list', 'play', 'editor'].forEach((v) => {
    $(`view-${v}`).classList.toggle('active', v === next);
  });
  if (next === 'play') {
    editor.stop();
    engine.start();
  } else if (next === 'editor') {
    engine.stop();
    editor.start();
  } else {
    engine.stop();
    editor.stop();
  }
}

// ================= 플레이 엔진 초기화 =================
const engine = new GameEngine($('play-canvas'), {
  onHud: ({ tries, elapsedMs, started }) => {
    $('play-tries').textContent = String(tries);
    $('play-time').textContent = `${(elapsedMs / 1000).toFixed(1)}초`;
    $('play-hint').classList.toggle('fade', started);
  },
  onHit: (type) => {
    showPlayBanner(type === 'bomb' ? '펑! 폭탄이다!' : type === 'mover' ? '앗! 톱니에 걸렸다!' : '아야! 가시다!');
  },
  onClear: ({ elapsedMs, tries }) => {
    if (state.testingFromEditor) {
      showPlayBanner('테스트 클리어!');
      setTimeout(() => {
        showToast(`테스트 클리어! (${(elapsedMs / 1000).toFixed(1)}초)`);
      }, 250);
      return;
    }
    $('clear-map-name').textContent = state.currentMap ? state.currentMap.title : '';
    $('clear-time').textContent = `${(elapsedMs / 1000).toFixed(1)}초`;
    $('clear-tries').textContent = `${tries}회`;
    $('modal-clear').classList.remove('hidden');
  }
});

// ================= 맵 에디터 초기화 =================
const editor = new MapEditor($('ed-canvas'), {
  onTip: (txt) => {
    $('ed-tip').textContent = txt;
  },
  onSelectChange: (sel) => {
    renderPropsBar(sel);
  }
});

function renderPropsBar(sel) {
  const bar = $('ed-props');
  if (!sel || sel.kind === 'start') {
    bar.classList.add('hidden');
    return;
  }
  bar.classList.remove('hidden');

  if (sel.kind === 'obs') {
    const o = sel.item;
    $('prop-pattern-row').classList.remove('hidden');
    $('prop-motion-row').classList.toggle('hidden', (o.pattern || 'none') === 'none');
    $('prop-wall-row').classList.add('hidden');
    $('prop-boss-row').classList.add('hidden');
    $('prop-rotate').classList.toggle('hidden', o.type !== 'spike');
    $('prop-dup').classList.remove('hidden');
    $('prop-del').classList.remove('hidden');

    $('prop-pattern').querySelectorAll('button').forEach((b) => {
      b.classList.toggle('active', b.dataset.val === (o.pattern || 'none'));
    });

    const spd = Math.abs(Number(o.speed) || 1.8);
    const spdKey = spd < 1.4 ? '1.0' : spd < 2.4 ? '1.8' : spd < 3.6 ? '2.9' : '4.4';
    $('prop-speed').querySelectorAll('button').forEach((b) => {
      b.classList.toggle('active', b.dataset.val === spdKey);
    });
    $('prop-size-val').textContent = String(Math.round(o.size || 17));
    $('prop-range-val').textContent = String(Math.round(o.range || 0));
  } else if (sel.kind === 'wall') {
    const w = sel.item;
    $('prop-pattern-row').classList.add('hidden');
    $('prop-motion-row').classList.add('hidden');
    $('prop-wall-row').classList.remove('hidden');
    $('prop-boss-row').classList.add('hidden');
    $('prop-rotate').classList.add('hidden');
    $('prop-dup').classList.remove('hidden');
    $('prop-del').classList.remove('hidden');
    $('prop-w-val').textContent = String(Math.round(w.w));
    $('prop-h-val').textContent = String(Math.round(w.h));
  } else if (sel.kind === 'boss') {
    const b = sel.item;
    $('prop-pattern-row').classList.add('hidden');
    $('prop-motion-row').classList.add('hidden');
    $('prop-wall-row').classList.add('hidden');
    $('prop-boss-row').classList.remove('hidden');
    $('prop-rotate').classList.add('hidden');
    $('prop-dup').classList.add('hidden');
    $('prop-del').classList.add('hidden');
    $('prop-boss-val').textContent = String(Math.round(b.r || 28));
  }
}

// ================= 맵 목록 렌더링 =================
function getFilteredMaps() {
  const myIds = getMyMapIds();
  let list = [...state.maps];
  if (state.sort === 'mine') {
    list = list.filter((m) => myIds.has(m.id));
  }
  if (state.sort === 'recent') {
    list.sort((a, b) => (b.createdAt - a.createdAt) || (b.plays - a.plays));
  } else {
    // 기본: 인기순 (많이 플레이된 맵이 위!)
    list.sort((a, b) => (b.plays - a.plays) || (b.createdAt - a.createdAt));
  }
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
    card.className = 'map-card';
    card.dataset.mapId = map.id;

    const thumbWrap = document.createElement('div');
    thumbWrap.className = 'card-thumb-wrap';
    const cv = document.createElement('canvas');
    renderThumbnail(cv, map);
    thumbWrap.appendChild(cv);

    if (state.sort === 'popular' && idx < 3) {
      const rank = document.createElement('span');
      rank.className = 'card-rank';
      rank.textContent = `${idx + 1}위`;
      thumbWrap.appendChild(rank);
    }

    const diff = document.createElement('span');
    diff.className = 'card-diff';
    diff.textContent = map.diff || '모험';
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

// ================= 플레이 열기 =================
async function openPlay(map, { fromEditor = false } = {}) {
  state.currentMap = map;
  state.testingFromEditor = fromEditor;

  $('modal-clear').classList.add('hidden');
  $('play-title').textContent = fromEditor ? `[테스트] ${map.title}` : map.title;
  $('play-author').textContent = fromEditor ? '편집 중' : (map.author || '기본 맵');
  $('play-hint').classList.remove('fade');
  $('btn-play-return-edit').classList.toggle('hidden', !fromEditor);

  const isMine = !fromEditor && !map.seed && getMyMapIds().has(map.id);
  $('btn-play-edit').classList.toggle('hidden', !isMine);
  $('btn-play-share').classList.toggle('hidden', fromEditor);

  engine.load(map);
  switchView('play');

  if (!fromEditor && map.id) {
    // URL 갱신(공유 친화적) & 플레이 수 +1
    map.plays = (map.plays || 0) + 1;
    recordPlay(map.id).catch(() => {});
  }
}

// ================= 에디터 열기 =================
function openEditor(existingMap) {
  const draft = existingMap ? JSON.parse(JSON.stringify(existingMap)) : createBlankEditorMap();
  state.editorDraft = draft;
  $('ed-title').value = draft.title || '내 종이 모험';
  editor.load(draft);
  selectTool('select');
  switchView('editor');
}

function selectTool(tool) {
  editor.setTool(tool);
  document.querySelectorAll('.tool-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tool === tool);
  });
}

// ================= 공유 모달 =================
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

function openPublishModalFromEditor() {
  const title = $('ed-title').value.trim() || '내 종이 모험';
  const draft = editor.getMap();
  draft.title = title;
  state.editorDraft = draft;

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
        title: `종이게임 — ${state.lastSharedMap?.title || '4층 모험'}`,
        text: '내가 만든 종이게임 4층 보스까지 깰 수 있어?',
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

// ================= 이벤트 연결 =================
function bindEvents() {
  // 소리 토글
  const toggleSfx = () => {
    sfx.toggleMute();
    syncSoundUi();
  };
  $('btn-sound-list').addEventListener('click', toggleSfx);
  $('btn-sound-play').addEventListener('click', toggleSfx);

  // 목록 탭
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

  $('btn-new-map').addEventListener('click', () => {
    sfx.tap();
    openEditor(null);
  });

  // 플레이 화면 버튼
  $('btn-play-back').addEventListener('click', async () => {
    sfx.tap();
    if (state.testingFromEditor) {
      state.testingFromEditor = false;
      switchView('editor');
      return;
    }
    // 공유 링크에서 들어왔을 때 URL 정리
    if (window.location.search) {
      window.history.replaceState({}, '', window.location.pathname);
    }
    switchView('list');
    await refreshList();
  });

  $('btn-play-return-edit').addEventListener('click', () => {
    sfx.tap();
    state.testingFromEditor = false;
    switchView('editor');
  });

  $('btn-play-retry').addEventListener('click', () => engine.restartAll());
  $('btn-play-share').addEventListener('click', () => {
    if (!state.currentMap) return;
    sfx.tap();
    openShareModalForExisting(state.currentMap);
  });
  $('btn-play-edit').addEventListener('click', () => {
    if (!state.currentMap) return;
    sfx.tap();
    openEditor(state.currentMap);
  });

  // 클리어 모달 버튼
  $('btn-clear-retry').addEventListener('click', () => {
    $('modal-clear').classList.add('hidden');
    engine.restartAll();
  });
  $('btn-clear-share').addEventListener('click', () => {
    $('modal-clear').classList.add('hidden');
    if (state.currentMap) openShareModalForExisting(state.currentMap);
  });
  $('btn-clear-list').addEventListener('click', async () => {
    $('modal-clear').classList.add('hidden');
    if (window.location.search) {
      window.history.replaceState({}, '', window.location.pathname);
    }
    switchView('list');
    await refreshList();
  });
  $('btn-clear-next').addEventListener('click', () => {
    $('modal-clear').classList.add('hidden');
    const list = getFilteredMaps();
    const idx = list.findIndex((m) => state.currentMap && m.id === state.currentMap.id);
    const next = list[(idx + 1) % list.length] || list[0];
    if (next) openPlay(next, { fromEditor: false });
  });

  // 에디터 상단 & 보조 버튼
  $('btn-ed-back').addEventListener('click', async () => {
    sfx.tap();
    switchView('list');
    await refreshList();
  });
  $('btn-ed-4floor').addEventListener('click', () => editor.applyFourFloorPreset());
  $('btn-ed-clear').addEventListener('click', () => editor.clearAllElements());
  $('btn-ed-test').addEventListener('click', () => {
    sfx.tap();
    const draft = editor.getMap();
    draft.title = $('ed-title').value.trim() || '내 종이 게임';
    state.editorDraft = draft;
    openPlay(draft, { fromEditor: true });
  });
  $('btn-ed-save').addEventListener('click', () => {
    sfx.tap();
    openPublishModalFromEditor();
  });

  // 에디터 하단 도구 팔레트
  document.querySelectorAll('.tool-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      sfx.tap();
      selectTool(btn.dataset.tool);
    });
  });

  // 속성 바 이벤트
  $('prop-pattern').querySelectorAll('button').forEach((btn) => {
    btn.addEventListener('click', () => {
      sfx.tap();
      editor.updateSelected({ pattern: btn.dataset.val });
    });
  });
  $('prop-speed').querySelectorAll('button').forEach((btn) => {
    btn.addEventListener('click', () => {
      sfx.tap();
      const sel = editor.getSelectedItem();
      const sign = sel && sel.kind === 'obs' && Number(sel.item.speed) < 0 ? -1 : 1;
      editor.updateSelected({ speed: Number(btn.dataset.val) * sign });
    });
  });
  $('prop-size-dec').addEventListener('click', () => editor.adjustSelectedSize(-3));
  $('prop-size-inc').addEventListener('click', () => editor.adjustSelectedSize(3));
  $('prop-reverse').addEventListener('click', () => editor.reverseSelectedMotion());
  $('prop-range-dec').addEventListener('click', () => {
    const sel = editor.getSelectedItem();
    if (!sel || sel.kind !== 'obs') return;
    sfx.tap();
    editor.updateSelected({ range: Math.max(12, (sel.item.range || 40) - 16) });
  });
  $('prop-range-inc').addEventListener('click', () => {
    const sel = editor.getSelectedItem();
    if (!sel || sel.kind !== 'obs') return;
    sfx.tap();
    editor.updateSelected({ range: Math.min(220, (sel.item.range || 40) + 16) });
  });
  $('prop-w-dec').addEventListener('click', () => editor.adjustSelectedWallDim('w', -20));
  $('prop-w-inc').addEventListener('click', () => editor.adjustSelectedWallDim('w', 20));
  $('prop-h-dec').addEventListener('click', () => editor.adjustSelectedWallDim('h', -20));
  $('prop-h-inc').addEventListener('click', () => editor.adjustSelectedWallDim('h', 20));
  $('prop-wall-flip').addEventListener('click', () => editor.flipSelectedWall());
  $('prop-boss-dec').addEventListener('click', () => editor.adjustSelectedSize(-4));
  $('prop-boss-inc').addEventListener('click', () => editor.adjustSelectedSize(4));
  $('prop-rotate').addEventListener('click', () => editor.rotateSelectedSpike());
  $('prop-dup').addEventListener('click', () => editor.duplicateSelected());
  $('prop-del').addEventListener('click', () => editor.deleteSelected());
  $('prop-done').addEventListener('click', () => editor.clearSelection());

  // 공유 모달 이벤트
  $('btn-confirm-publish').addEventListener('click', async () => {
    const btn = $('btn-confirm-publish');
    btn.disabled = true;
    btn.textContent = '저장하는 중...';
    try {
      const author = $('share-author-input').value.trim() || '익명 연필';
      setSavedAuthor(author);
      const draft = state.editorDraft || editor.getMap();
      draft.title = $('ed-title').value.trim() || '내 종이 모험';
      draft.author = author;

      const { map, shareUrl, persistent } = await publishMap(draft);
      state.lastSharedMap = map;
      state.lastShareUrl = shareUrl;
      state.editorDraft = map;
      editor.load(map);

      $('share-author-wrap').classList.add('hidden');
      $('share-link-wrap').classList.remove('hidden');
      $('share-url-input').value = shareUrl;
      $('btn-share-play-now').classList.remove('hidden');
      $('share-storage-note').textContent = persistent
        ? '공용 서버에 저장됐어요! 인기순 목록에도 바로 올라갑니다.'
        : '공유 링크에 맵 정보가 통째로 담겨, 친구가 링크를 열면 어디서든 바로 플레이할 수 있어요.';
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
    if (state.lastSharedMap) {
      openPlay(state.lastSharedMap, { fromEditor: false });
    }
  });
  $('btn-share-close').addEventListener('click', () => {
    $('modal-share').classList.add('hidden');
  });

  // 모달 바깥 배경 클릭 닫기
  $('modal-share').addEventListener('click', (e) => {
    if (e.target === $('modal-share')) $('modal-share').classList.add('hidden');
  });
}

// ================= 부팅 =================
async function boot() {
  syncSoundUi();
  bindEvents();

  // 공유 링크(?m= 또는 ?d=)로 들어오면 바로 그 맵 플레이 시작!
  const sharedMap = await loadMapFromUrl();
  await refreshList();

  if (sharedMap) {
    openPlay(sharedMap, { fromEditor: false });
    showToast(`"${sharedMap.title}" 공유 맵을 불러왔어요!`);
  } else {
    switchView('list');
  }
}

boot();
