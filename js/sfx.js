// Web Audio API 아날로그 배경음(BGM) 시퀀서 + 종이/연필 효과음(SFX)
// 외부 MP3 없이 즉각 재생, 모바일 첫 터치 자동 잠금 해제, 백그라운드 자동 일시정지

const KEY_MUTE = 'paper_game_mute';

// 마림바/오르골풍 따뜻한 음계 (Hz)
const NOTE = {
  C3: 130.81, D3: 146.83, E3: 164.81, F3: 174.61, G3: 196.00, A3: 220.00, B3: 246.94,
  C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392.00, A4: 440.00, B4: 493.88,
  C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880.00
};

// 로비/에디터 배경음: 따뜻한 문방구·방과후 오르골 멜로디 (16스텝 루프)
const BGM_LOBBY = {
  stepMs: 270,
  melody: [
    'E5', null, 'G5', 'E5', 'D5', null, 'C5', null,
    'D5', 'E5', 'G5', null, 'E5', null, 'D5', null,
    'C5', null, 'E5', 'G5', 'A5', null, 'G5', 'E5',
    'D5', null, 'E5', 'D5', 'C5', null, null, null
  ],
  bass: [
    'C3', null, null, null, 'G3', null, null, null,
    'A3', null, null, null, 'G3', null, null, null,
    'F3', null, null, null, 'C3', null, null, null,
    'G3', null, null, null, 'C3', null, null, null
  ]
};

// 플레이 배경음: 경쾌하고 두근두근한 모험 리듬 (32스텝 루프)
const BGM_PLAY = {
  stepMs: 195,
  melody: [
    'C5', 'E5', 'G5', null, 'E5', 'G5', 'A5', null,
    'G5', 'E5', 'D5', 'E5', 'C5', null, null, null,
    'F5', 'A5', 'G5', 'E5', 'D5', 'F5', 'E5', 'C5',
    'D5', 'E5', 'G5', 'E5', 'D5', null, 'G4', null
  ],
  bass: [
    'C3', null, 'G3', null, 'C3', null, 'G3', null,
    'A3', null, 'E3', null, 'A3', null, 'G3', null,
    'F3', null, 'C3', null, 'D3', null, 'G3', null,
    'G3', null, 'D3', null, 'G3', 'A3', 'B3', null
  ],
  hat: [
    1, 0, 1, 0, 1, 0, 1, 1,
    1, 0, 1, 0, 1, 0, 1, 0,
    1, 0, 1, 0, 1, 0, 1, 1,
    1, 0, 1, 0, 1, 1, 1, 0
  ]
};

class SoundFX {
  constructor() {
    this.ctx = null;
    this.muted = localStorage.getItem(KEY_MUTE) === '1';
    this.bgmMode = 'lobby';
    this.bgmStep = 0;
    this.bgmTimer = 0;
    this.unlocked = false;

    this._bindUnlockAndVisibility();
  }

  _bindUnlockAndVisibility() {
    const unlock = () => {
      if (this.unlocked) return;
      this.unlocked = true;
      if (!this.muted) {
        this._ensure();
        this._startBgmLoop();
      }
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this._stopBgmLoop();
      } else if (this.unlocked && !this.muted) {
        this._ensure();
        this._startBgmLoop();
      }
    });
  }

  _ensure() {
    if (this.muted) return null;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  isMuted() {
    return this.muted;
  }

  toggleMute() {
    this.muted = !this.muted;
    localStorage.setItem(KEY_MUTE, this.muted ? '1' : '0');
    if (this.muted) {
      this._stopBgmLoop();
    } else {
      this.unlocked = true;
      this._ensure();
      this._startBgmLoop();
      this.tap();
    }
    return this.muted;
  }

  setBgmMode(mode) {
    const next = mode === 'play' ? 'play' : 'lobby';
    if (this.bgmMode === next) return;
    this.bgmMode = next;
    this.bgmStep = 0;
    if (this.unlocked && !this.muted && !document.hidden) {
      this._stopBgmLoop();
      this._startBgmLoop();
    }
  }

  _stopBgmLoop() {
    if (this.bgmTimer) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = 0;
    }
  }

  _startBgmLoop() {
    if (this.muted || document.hidden || this.bgmTimer) return;
    const track = this.bgmMode === 'play' ? BGM_PLAY : BGM_LOBBY;
    this._tickBgm(track);
    this.bgmTimer = setInterval(() => {
      if (this.muted || document.hidden) {
        this._stopBgmLoop();
        return;
      }
      const curTrack = this.bgmMode === 'play' ? BGM_PLAY : BGM_LOBBY;
      this._tickBgm(curTrack);
    }, track.stepMs);
  }

  _tickBgm(track) {
    const ctx = this._ensure();
    if (!ctx || ctx.state !== 'running') return;
    const len = track.melody.length;
    const idx = this.bgmStep % len;
    this.bgmStep = (this.bgmStep + 1) % len;
    const now = ctx.currentTime;

    const mNote = track.melody[idx];
    if (mNote && NOTE[mNote]) {
      // 따뜻한 마림바/실로폰 멜로디
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(NOTE[mNote], now);
      const dur = this.bgmMode === 'play' ? 0.17 : 0.28;
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(this.bgmMode === 'play' ? 0.055 : 0.048, now + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0008, now + dur);
      osc.connect(g).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    }

    const bNote = track.bass[idx];
    if (bNote && NOTE[bNote]) {
      // 부드러운 통기타/우드베이스 플럭
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(NOTE[bNote], now);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.05, now + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0008, now + 0.26);
      osc.connect(g).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.28);
    }

    if (track.hat && track.hat[idx]) {
      // 아주 연한 브러시 하이햇 리듬 (종이 스치는 느낌)
      const bufLen = Math.floor(ctx.sampleRate * 0.025);
      const buf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < bufLen; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / bufLen);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const f = ctx.createBiquadFilter();
      f.type = 'highpass';
      f.frequency.setValueAtTime(5200, now);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.022, now);
      g.gain.exponentialRampToValueAtTime(0.0008, now + 0.024);
      src.connect(f).connect(g).connect(ctx.destination);
      src.start(now);
    }
  }

  _tone(type, f1, f2, dur, vol = 0.14, delay = 0) {
    const ctx = this._ensure();
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f1, t);
    if (f2 !== f1) osc.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.01);
  }

  tap() { this._tone('triangle', 520, 260, 0.05, 0.11); }
  place() { this._tone('sine', 340, 640, 0.075, 0.11); }
  jump() { this._tone('triangle', 260, 620, 0.13, 0.15); }
  spring() { this._tone('sine', 220, 920, 0.22, 0.17); }
  emote() {
    this._tone('sine', 620, 880, 0.07, 0.13, 0);
    this._tone('sine', 880, 1060, 0.08, 0.12, 0.055);
  }
  bell() {
    this._tone('sine', 1046.5, 1046.5, 0.14, 0.14, 0);
    this._tone('sine', 1318.5, 1318.5, 0.22, 0.13, 0.09);
  }
  coin() {
    this._tone('triangle', 880, 880, 0.07, 0.13, 0);
    this._tone('triangle', 1320, 1320, 0.12, 0.14, 0.06);
  }
  portal() {
    this._tone('sine', 420, 980, 0.14, 0.13, 0);
    this._tone('sine', 980, 520, 0.12, 0.1, 0.1);
  }
  shoot() { this._tone('square', 300, 120, 0.06, 0.065); }
  checkpoint() {
    this._tone('triangle', 523, 523, 0.09, 0.14, 0);
    this._tone('triangle', 784, 784, 0.14, 0.15, 0.08);
  }
  unlock() {
    this._tone('triangle', 660, 660, 0.07, 0.14, 0);
    this._tone('triangle', 990, 1180, 0.15, 0.15, 0.06);
  }
  shield() {
    this._tone('sine', 500, 750, 0.11, 0.13, 0);
    this._tone('sine', 750, 1000, 0.13, 0.13, 0.07);
  }
  shieldBreak() { this._tone('sawtooth', 520, 190, 0.16, 0.13); }
  aiMagic() {
    [523, 659, 784, 1046].forEach((f, i) => this._tone('sine', f, f * 1.03, 0.1, 0.11, i * 0.045));
  }

  erase() {
    const ctx = this._ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * 0.09);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(1100, now);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.12, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    src.connect(f).connect(g).connect(ctx.destination);
    src.start(now);
  }

  hitSpike() {
    const ctx = this._ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(135, now + 0.19);
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(1400, now);
    g.gain.setValueAtTime(0.15, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.21);
    osc.connect(f).connect(g).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.22);
  }

  hitBomb() {
    const ctx = this._ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    this._tone('triangle', 190, 45, 0.24, 0.26);
    const len = Math.floor(ctx.sampleRate * 0.22);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.8);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(950, now);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.2, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    src.connect(f).connect(ng).connect(ctx.destination);
    src.start(now);
  }

  skillPop() {
    // 오징어땅콩 빨간 점 톡! 터지며 밀어내는 쾌감 효과음
    this._tone('sine', 560, 1180, 0.09, 0.18, 0);
    this._tone('triangle', 260, 76, 0.18, 0.22, 0.02);
    this._tone('sine', 784, 1046.5, 0.14, 0.14, 0.06);
  }

  pushBump() {
    this._tone('triangle', 240, 110, 0.11, 0.19, 0);
    this._tone('sine', 420, 560, 0.07, 0.11, 0.02);
  }

  fireworkPop() {
    // 폭죽 팡! 반짝이는 고음 + 부드러운 폭발음
    if (this.muted) return;
    const ctx = this._ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    this._tone('sine', 340, 960, 0.08, 0.11, 0);
    this._tone('triangle', 190, 58, 0.18, 0.18, 0.05);
    [1046.5, 1318.5, 1567.98].forEach((f, i) => {
      this._tone('sine', f, f * 1.08, 0.14, 0.08, 0.06 + i * 0.03);
    });
    const len = Math.floor(ctx.sampleRate * 0.16);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.8);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(1600, now + 0.04);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.14, now + 0.04);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    src.connect(f).connect(ng).connect(ctx.destination);
    src.start(now + 0.04);
  }

  clear() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((f, i) => this._tone('triangle', f, f, i === 4 ? 0.42 : 0.16, 0.18, i * 0.08));
    this.fireworkPop();
  }
}

export const sfx = new SoundFX();
