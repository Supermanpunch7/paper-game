// Web Audio API 아날로그 종이/연필 효과음 합성기

const KEY_MUTE = 'paper_game_mute';

class SoundFX {
  constructor() {
    this.ctx = null;
    this.muted = localStorage.getItem(KEY_MUTE) === '1';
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
    if (!this.muted) this.tap();
    return this.muted;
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
  jump() { this._tone('triangle', 260, 620, 0.13, 0.14); }
  spring() { this._tone('sine', 220, 920, 0.22, 0.17); }
  coin() {
    this._tone('triangle', 880, 880, 0.07, 0.13, 0);
    this._tone('triangle', 1320, 1320, 0.12, 0.14, 0.06);
  }
  portal() {
    this._tone('sine', 420, 980, 0.14, 0.13, 0);
    this._tone('sine', 980, 520, 0.12, 0.1, 0.1);
  }
  shoot() { this._tone('square', 300, 120, 0.06, 0.07); }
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

  clear() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => this._tone('triangle', f, f, i === 3 ? 0.34 : 0.15, 0.17, i * 0.085));
  }
}

export const sfx = new SoundFX();
